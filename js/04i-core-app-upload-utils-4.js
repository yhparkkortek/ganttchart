// [분리됨] 원본: js/04-core-app.js 의 8434~9662행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 파일 업로드 및 유틸리티 로직 4/5
    window.setAiMailMaxLen = function(v) {
        localStorage.setItem('gantt_ai_mail_maxlen', String(v));
    };

    // 💡 [2026-08-31 신규] "AI 요약이 오늘 위주로만 요약하고 21일치를 안 본다"는 지적 — 실제 원인은
    //    _buildProjectSummaryData의 임박 마감 목록이 diffDays<=7로, 지연 목록은 기간 제한 없이(지연일수
    //    큰 순) 하드코딩돼 있어서, 프롬프트 문구가 "±21일"이라 안내해도 정작 AI에게 전달되는 데이터
    //    자체가 그 범위를 담고 있지 않았던 것. 하드코딩 대신 사용자가 조절 가능한 설정값으로 뺌
    //    (지연/임박 양쪽에 동일하게 적용 — ±기간이라는 개념이 자연스럽게 대칭이 되도록).
    window._AI_SUMMARY_RANGE_DAYS_DEFAULT = 21;
    window.getAiSummaryRangeDays = function() {
        const v = parseInt(localStorage.getItem('gantt_ai_summary_range_days'), 10);
        return (v && v >= 1) ? v : window._AI_SUMMARY_RANGE_DAYS_DEFAULT;
    };
    window.setAiSummaryRangeDays = function(v) {
        localStorage.setItem('gantt_ai_summary_range_days', String(v));
    };

    // 💡 [2026-08-31 신규] "검색 범위(며칠치를 볼지)"와 "임박 마감(그중 특히 급한 것)"은 서로 다른
    //    개념이라는 지적 — 위 rangeDays 하나로 퉁치면 범위를 넓힐수록(예: 21일) "D-21도 임박"이라고
    //    부르는 셈이 되어 어색함. 별도의 "임박(긴급) 기준"을 둬서, 예정 마감 목록(rangeDays 범위 내)
    //    중에서도 이 기준 이내인 건만 🔴로 따로 표시하도록 분리.
    window._AI_URGENT_DAYS_DEFAULT = 7;
    window.getAiUrgentDays = function() {
        const v = parseInt(localStorage.getItem('gantt_ai_urgent_days'), 10);
        return (v && v >= 1) ? v : window._AI_URGENT_DAYS_DEFAULT;
    };
    window.setAiUrgentDays = function(v) {
        localStorage.setItem('gantt_ai_urgent_days', String(v));
    };

    // 💡 [2026-09-07 신규] "AI 학습 로그(오매칭 신고·AI 근거문의·재분석힌트 등)를 토픽 프로파일
    //    생성에 반영"(26-topic-profile.js _generateTopicProfile 참고)의 범위 설정 — 학습 로그가
    //    쌓일수록(프로젝트당 최대 200건 캡) 오래된 것도 섞여 들어갈 수 있어, "최근 N일 이내"만
    //    쓰도록 기간을 두고, 프롬프트가 너무 길어지지 않도록 긍정/부정 각각 최대 건수도 별도로 둔다.
    window._TOPIC_LEARNING_DAYS_DEFAULT = 45;
    window.getTopicLearningDays = function() {
        const v = parseInt(localStorage.getItem('gantt_topic_learning_days'), 10);
        return (v && v >= 1) ? v : window._TOPIC_LEARNING_DAYS_DEFAULT;
    };
    window.setTopicLearningDays = function(v) {
        localStorage.setItem('gantt_topic_learning_days', String(v));
    };
    window._TOPIC_LEARNING_COUNT_DEFAULT = 15;
    window.getTopicLearningCount = function() {
        const v = parseInt(localStorage.getItem('gantt_topic_learning_count'), 10);
        return (v && v >= 1) ? v : window._TOPIC_LEARNING_COUNT_DEFAULT;
    };
    window.setTopicLearningCount = function(v) {
        localStorage.setItem('gantt_topic_learning_count', String(v));
    };

    // 💡 [2026-09-07 신규] "Request too large ... tokens per minute (TPM): Limit 8000, Requested
    //    65649" — Groq 무료 등급처럼 요청 1건의 크기(토큰 수) 자체에 낮은 상한이 걸린 제공사에서는,
    //    업무가 많은 프로젝트에서 AI 요약/AI 문답을 실행하면 한 번에 보내는 프롬프트가 그 상한을
    //    넘어 매번 실패한다(Gemini 일일 quota처럼 "기다리면 풀리는" 문제가 아니라, 요청 자체를
    //    줄여야만 해결됨). 기존엔 "몇 건까지 담을지"가 하드코딩(_buildGanttQaContext MAX_TASKS=300,
    //    _buildOtherProjectQaContext MAX_OTHER_TASKS=200)이라 사용자가 직접 조절할 방법이 없었음 —
    //    설정으로 빼서, 크기 제한이 낮은 제공사를 쓸 때 직접 줄일 수 있게 한다.
    window._AI_QA_MAX_TASKS_DEFAULT = 300;
    window.getAiQaMaxTasks = function() {
        const v = parseInt(localStorage.getItem('gantt_ai_qa_max_tasks'), 10);
        return (v && v >= 10) ? v : window._AI_QA_MAX_TASKS_DEFAULT;
    };
    window.setAiQaMaxTasks = function(v) {
        localStorage.setItem('gantt_ai_qa_max_tasks', String(v));
    };
    window._AI_QA_MAX_OTHER_TASKS_DEFAULT = 200;
    window.getAiQaMaxOtherTasks = function() {
        const v = parseInt(localStorage.getItem('gantt_ai_qa_max_other_tasks'), 10);
        return (v && v >= 10) ? v : window._AI_QA_MAX_OTHER_TASKS_DEFAULT;
    };
    window.setAiQaMaxOtherTasks = function(v) {
        localStorage.setItem('gantt_ai_qa_max_other_tasks', String(v));
    };

    // 💡 [2026-08-28 개편] "AI 도구 → 설정"에서 흩어져 있던 AI 관련 설정을 한 곳으로 모음 —
    //    ① AI 모델 선택(원래 AI 업무분석 팝업에 있던 AI 선택/모델/API 키를 이리로 이동)
    //    ② AI 글자 수 설정(기존 메일 분석/요약·문답 최대 글자 수)
    //    "메일 자동배치 설정"과 동일한 펼치기/접기 아코디언 구조(window._toggleAlarmSection 재사용)로
    //    만들어서, 나중에 설정 항목이 늘어나도 그룹만 추가하면 되게 함.
    // 💡 [2026-09-12 i18n] "AI 분석 설정" 모달 5개 그룹 전체가 언어 전환 대응이 아예 없었음
    // (사용자가 직접 하위 그룹까지 상세 점검 요청해서 발견 — "📉 AI 요청 크기 제한" 그룹만 예전에
    // 부분적으로 04j-core-app-upload-utils-5.js의 toggleLang()에 등록돼 있었고, 나머지 4개 그룹은
    // 전혀 없었음). Mail Auto-Placement Settings와 동일한 패턴 — id 기반 일괄 갱신 함수를 모달과
    // 같은 파일에 두고, ①toggleLang() ②이 모달을 열 때마다(영문 모드에서 처음 여는 경우 포함) 호출.
    // 📊 [2026-09-22 신규] 오늘 AI 사용량(모델별·기능별) — js/14a의 _aiUsageSummaryText 원장을 그대로 보여준다
    window._aiUsageRenderSettings = function() {
        const el = document.getElementById('ai-usage-today');
        if (el && window._aiUsageSummaryText) el.textContent = window._aiUsageSummaryText();
    };
    // 🧪 [2026-09-22 신규] 제공사 연결 테스트 버튼 — 실제 로직은 js/14a의 _aiTestProviders
    window._aiRunProviderTest = async function() {
        const out = document.getElementById('ai-provider-test-result');
        const btn = document.getElementById('ai-provider-test-btn');
        if (!out || !window._aiTestProviders) return;
        out.style.display = 'block';
        out.textContent = '⏳ ' + window._t('키를 저장한 제공사마다 짧은 요청을 보내는 중...', 'Sending a short request to each provider with a saved key...');
        if (btn) btn.disabled = true;
        try {
            const lines = await window._aiTestProviders(function(ls) { out.textContent = ls.join('\n') + '\n⏳ ...'; });
            out.textContent = lines.join('\n');
        } catch (e) {
            out.textContent = '❌ ' + (e.message || e);
        } finally {
            if (btn) btn.disabled = false;
            window._aiUsageRenderSettings();
        }
    };
    window._aiSettingsRefreshLang = function() {
        const _en = window._currentLang === 'en';
        const idTexts = {
            'ai-set-sec-model-label':   { ko:'🤖 AI 모델 선택',                       en:'🤖 AI Model Selection' },
            'ai-usage-today-label':     { ko:'📊 오늘 AI 사용량',                     en:'📊 AI usage today' },
            'ai-usage-today-refresh-btn': { ko:'🔄 새로고침',                          en:'🔄 Refresh' },
            'ai-provider-test-btn':     { ko:'🧪 제공사 연결 테스트',                 en:'🧪 Test providers' },
            'ai-provider-groq':         { ko:'Groq — 오픈모델 무료 호스팅',           en:'Groq — free hosting for open models' },
            'ai-provider-mistral':      { ko:'Mistral (프랑스 AI, 무료)',             en:'Mistral (French AI, free)' },
            'ai-provider-glm':          { ko:'GLM (Zhipu AI, 중국·무료 보고됨)',       en:'GLM (Zhipu AI, China — free reported)' },
            'ai-provider-openai':       { ko:'OpenAI (GPT, 유료·카드등록 필요)',      en:'OpenAI (GPT, paid — card required)' },
            'ai-set-sec-tavily-label':  { ko:'🔍 실시간 웹검색 (선택, Tavily)',       en:'🔍 Live web search (optional, Tavily)' },
            'ai-set-tavily-notice':     { ko:'💡 입력창 위 🏷 분류에서 "💡 추론"을 고른 질문(날씨 등 실시간 정보가 필요한 질문)에만 쓰입니다. 비워두면 이 기능 없이 예전처럼 동작합니다. 키 발급은 월 1,000회까지 무료(카드 등록 불필요)로 알려져 있습니다.',
                                          en:'💡 Only used for questions classified as "💡 General" in the 🏷 Type box above the input (ones needing live info, like weather). Leave it blank to keep working as before, without this feature. Signup is reported to be free up to 1,000 requests/month, no card required.' },
            'ai-set-sec-maxlen-label':  { ko:'🔢 AI 글자 수 설정',                    en:'🔢 AI Character Limits' },
            'ai-mail-maxlen-label':     { ko:'AI 업무 분석(메일) 최대 글자 수',       en:'AI Task Analysis (mail) — Max characters' },
            'ai-mail-maxlen-desc':      { ko:'🤖 AI 업무 분석이 메일 본문을 AI(Gemini)에게 보낼 때 최대 몇 자까지 보낼지 정합니다. 너무 짧으면 본문 뒷부분 내용이 잘려서 분석이 부실해지고, 너무 길면 토큰 사용량이 늘고 분석 시간이 느려지거나 실패할 수 있습니다.',
                                          en:'Sets the max characters of the mail body sent to the AI (Gemini) for task analysis. Too short truncates the later part of the body and weakens the analysis; too long increases token usage and can slow down or fail the analysis.' },
            'ai-mail-maxlen-hint':      { ko:'권장값: 2000자 (기본값)',               en:'Recommended: 2000 characters (default)' },
            'ai-content-maxlen-label':  { ko:'AI 요약·문답 최대 글자 수 (업무 상세내용/답변)', en:'AI Summary/Q&A — Max characters (task details/answers)' },
            'ai-content-maxlen-desc':   { ko:'🤖 AI 요약 · 💬 AI 문답이 각 업무의 "상세내용"/"답변" 필드를 읽을 때 최대 몇 자까지 참고할지 정합니다. 너무 짧으면 세부 내용(수치·번호 등)이 잘려서 답변이 부실해지고, 너무 길면 업무가 많을 때 응답이 느려지거나 실패할 수 있습니다.',
                                          en:'Sets the max characters of each task\'s "Details"/"Answer" field that AI Summary/Q&A reads. Too short truncates details (numbers, IDs, etc.) and weakens answers; too long can slow down or fail responses on projects with many tasks.' },
            'ai-content-maxlen-hint':   { ko:'권장값: 500자 (기본값)',                en:'Recommended: 500 characters (default)' },
            'ai-set-sec-range-label':   { ko:'📅 AI 요약 기간 설정',                  en:'📅 AI Summary Date Range' },
            'ai-summary-range-days-label': { ko:'🔍 검색 범위 (오늘 기준 ±일)',       en:'🔍 Search Range (± days from today)' },
            'ai-summary-range-days-desc': { ko:'🤖 AI 요약이 "지연 업무"/"예정 마감" 목록을 뽑을 때, 오늘 날짜 기준으로 며칠 이내 업무까지 담을지 정합니다. 값을 늘리면 더 먼 미래의 예정 마감과 더 오래된 지연 업무까지 AI에게 전달되어 요약이 길어지고, 줄이면 당장 가까운 업무 위주로만 짧게 요약됩니다.',
                                          en:'Sets how many days from today AI Summary looks when pulling "delayed"/"upcoming deadline" tasks. A larger value includes farther-future deadlines and older delays (longer summary); a smaller value keeps the summary short and focused on near-term tasks.' },
            'ai-summary-range-days-hint': { ko:'권장값: 21일 (기본값) — "검색 범위"는 얼마나 넓게 훑어볼지를 정할 뿐, 급한 정도와는 무관합니다.',
                                             en:'Recommended: 21 days (default) — "search range" only controls how wide a window to scan, unrelated to urgency.' },
            'ai-summary-urgent-days-label': { ko:'🚨 임박(긴급) 마감 기준 (D-며칠 이내)', en:'🚨 Urgent Deadline Threshold (D-days)' },
            'ai-summary-urgent-days-desc': { ko:'🔍 검색 범위 안에 있는 예정 마감 중에서도, 이 기준 이내로 남은 것만 "🔴 임박"으로 따로 표시해 AI가 우선적으로 다루게 합니다. 검색 범위보다 항상 같거나 좁아야 의미가 있습니다(예: 검색 범위 21일 중 D-7 이내만 임박 표시).',
                                             en:'Among the upcoming deadlines within the search range, only those within this threshold are flagged "🔴 Urgent" so the AI prioritizes them. This should always be equal to or narrower than the search range (e.g. only D-7 or closer is "urgent" within a 21-day search range).' },
            'ai-summary-urgent-days-hint': { ko:'권장값: 7일 (기본값)',               en:'Recommended: 7 days (default)' },
            'ai-set-sec-learning-label': { ko:'📚 학습 로그 반영 범위',               en:'📚 Learning Log Coverage' },
            'ai-topic-learning-desc':   { ko:'🧠 토픽 프로파일을 생성할 때, 오매칭 신고·[📋 추출사유] AI 근거문의·미분류 재분석 힌트로 쌓인 학습 로그(사람 또는 AI가 검토를 마친 확정적 판단만 기록됨)를 keywords 추출에 함께 참고합니다. 아래 두 값으로 "얼마나 오래된 것까지, 몇 건까지" 반영할지 정할 수 있습니다.',
                                          en:'When generating a topic profile, keyword extraction also references the learning log accumulated from mismatch reports, [📋 Extraction reason] AI queries, and unclassified re-analysis hints (only confirmed judgments reviewed by a person or the AI are recorded). The two settings below control "how old, how many" of those to include.' },
            'ai-topic-learning-days-label': { ko:'🗓 최근 며칠 이내 기록만 반영',      en:'🗓 Only include records from the last N days' },
            'ai-topic-learning-days-hint': { ko:'권장값: 45일 (기본값) — 값을 줄이면 오래된(철 지난) 기록이 새 프로파일에 섞여 들어가는 것을 막을 수 있습니다.',
                                              en:'Recommended: 45 days (default) — lowering this prevents stale, outdated records from mixing into a new profile.' },
            'ai-topic-learning-count-label': { ko:'🔢 최대 건수 (긍정·부정 사례 각각)', en:'🔢 Max count (positive/negative cases, each)' },
            'ai-topic-learning-count-hint': { ko:'권장값: 15건 (기본값) — "이 프로젝트로 확인된 사례"와 "이 프로젝트가 아니었던 사례"에 각각 적용됩니다. 너무 크면 프롬프트가 길어져 응답이 느려지거나 실패할 수 있습니다.',
                                               en:'Recommended: 15 (default) — applies separately to "confirmed as this project" and "confirmed as not this project" cases. Too high lengthens the prompt and can slow down or fail responses.' },
            'ai-set-sec-retry-label':   { ko:'🔄 저신뢰도 자동 재분석',                 en:'🔄 Auto Re-analysis (Low Confidence)' },
            'ai-retry-auto-desc':       { ko:'🤖 AI 업무 분석으로 등록된 업무 중 신뢰도가 "상"이 아닌 것이 생기면(오매칭 신고·재분석 힌트 등으로 학습 로그가 갱신될 때마다), 그 업무들을 AI로 다시 분석해 정확도를 높일 수 있습니다.',
                                          en:'When a task registered via AI mail analysis gets a confidence below "High" (e.g. after a mismatch report or re-analysis hint updates the learning log), it can be re-analyzed by AI to improve accuracy.' },
            'ai-retry-auto-checkbox-label': { ko:'자동으로 즉시 재분석 실행 (끄면 모았다가 아래에서 한 번에 처리)', en:'Run re-analysis automatically and immediately (turn off to batch them below instead)' },
            'ai-retry-auto-hint':       { ko:'기본값: 켜짐 — 켜두면 배너 없이 조용히 처리되고 결과만 토스트로 알려줍니다.',
                                          en:'Default: on — when on, it runs quietly with no popup and only a toast reports the result.' },
            'ai-retry-run-now-btn':     { ko:'🔄 지금 일괄 재분석', en:'🔄 Re-analyze all now' },
            'ai-set-save-btn':  { ko:'저장', en:'Save' },
            'ai-set-close-btn': { ko:'닫기', en:'Close' },
        };
        Object.entries(idTexts).forEach(([id, t]) => {
            const el = document.getElementById(id);
            if (el) el.textContent = _en ? t.en : t.ko;
        });
        const resetBtns = ['ai-mail-maxlen-reset-btn','ai-content-maxlen-reset-btn','ai-summary-range-days-reset-btn','ai-summary-urgent-days-reset-btn','ai-topic-learning-days-reset-btn','ai-topic-learning-count-reset-btn'];
        resetBtns.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.textContent = _en ? '🔄 Reset' : '🔄 기본값';
        });
        // 💡 대기 건수 표시는 매번 새로 그리는(멱등) 동적 문구라 idTexts 정적 맵으로는 못 다룸 —
        // 언어 전환 시에도 다시 맞춰주도록 여기서 같이 호출.
        if (window._aiRetryRefreshPendingCount) window._aiRetryRefreshPendingCount();
        if (window._aiUsageRenderSettings) window._aiUsageRenderSettings();
        // 💡 ai-set-sec-reqsize 라벨 자체는 04j-core-app-upload-utils-5.js의 toggleLang() 안
        // _reqsizeTexts가 이미 갱신하지만, 그 화살표(-arrow)는 어디에도 없었어서 여기서 같이 처리.
        ['ai-set-sec-model','ai-set-sec-tavily','ai-set-sec-maxlen','ai-set-sec-reqsize','ai-set-sec-range','ai-set-sec-learning','ai-set-sec-retry'].forEach(sid => {
            const sec   = document.getElementById(sid);
            const arrow = document.getElementById(sid + '-arrow');
            if (!sec || !arrow) return;
            const open = sec.style.display !== 'none';
            arrow.textContent = open ? (_en ? '▼ Collapse' : '▼ 접기') : (_en ? '▶ Expand' : '▶ 펼치기');
        });
        const _clearKeyBtn = document.querySelector('[data-i18n-title="clear-api-key"]');
        if (_clearKeyBtn) _clearKeyBtn.title = _en ? 'Delete API Key' : 'API 키 삭제';
    };

    // 💡 [2026-09-14 신규] "🔄 저신뢰도 자동 재분석" 그룹의 대기 건수 표시 — 모달을 열 때,
    //    그리고 _alRunRetry(js/25-ai-learning.js) 실행이 끝날 때마다(모달이 열려 있다면) 호출됨.
    //    모달이 아직 안 만들어졌거나 닫혀 있어도 안전하게 no-op.
    window._aiRetryRefreshPendingCount = function() {
        var el = document.getElementById('ai-retry-pending-count');
        if (!el) return;
        var n = window._alCollectLowConfidenceRows ? window._alCollectLowConfidenceRows().length : 0;
        var _en = window._currentLang === 'en';
        el.innerHTML = _en
            ? 'Pending low-confidence tasks: <b>' + n + '</b>'
            : '대기 중인 저신뢰도 업무: <b>' + n + '건</b>';
    };

    window.openAiToolsSettingsModal = function() {
        let modal = document.getElementById('ai-tools-settings-modal');
        if (!modal) {
            const _en = window._currentLang === 'en';
            modal = document.createElement('div');
            modal.id = 'ai-tools-settings-modal';
            modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9160; pointer-events:none; background:none;';
            modal.innerHTML = `
            <div id="ai-tools-settings-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:88vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:340px; min-height:300px;">
                <div id="ai-tools-settings-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2; flex-shrink:0;">
                    <span>⚙️ <span id="ai-tools-settings-title">${_en ? 'AI Analysis Settings' : 'AI 분석 설정'}</span></span>
                    <button onclick="document.getElementById('ai-tools-settings-modal').style.display='none'" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
                </div>
                <div style="overflow-y:auto; flex:1; min-height:0; padding:14px 18px; display:flex; flex-direction:column; gap:10px;">
                    <!-- 🐛 [2026-09-22 버그수정, 사용자 제보] 아래 각 "그룹" 박스는 이 column flex 컨테이너의
                         자식인데 flex-shrink:0이 없었다 — 박스에 border:1px solid #e0e0e0; overflow:hidden;이
                         있으면 CSS 플렉스박스 규격상 자동 최소 높이(auto min-height)가 0으로 취급돼서, 모달을
                         작게 리사이즈하면 오버플로해서 스크롤되는 대신 내용이 실제로 짜부라져(그룹 텍스트가
                         안 보일 만큼) 렌더링됐다. 각 그룹에 flex-shrink:0을 줘서 항상 원래 크기를 유지하고,
                         넘치는 만큼은 이 컨테이너의 overflow-y:auto가 스크롤로 보여주게 한다. -->

                    <!-- ══ 그룹1: AI 모델 선택 (기본 접힘) — 원래 AI 업무분석 팝업에 있던 것을 이동 ══ -->
                    <div style="border:1px solid #e0e0e0; border-radius:6px; overflow:hidden; flex-shrink:0;">
                        <div onclick="window._toggleAlarmSection('ai-set-sec-model')"
                             style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:#f0f4f8; cursor:pointer; user-select:none; transition:background .15s;" onmouseover="this.style.background='#e4eaf1'" onmouseout="this.style.background='#f0f4f8'">
                            <span id="ai-set-sec-model-label" style="font-size:12.5px; font-weight:bold; color:#2c5f8a;">🤖 AI 모델 선택</span>
                            <span id="ai-set-sec-model-arrow" style="font-size:11px; color:#888;">▶ 펼치기</span>
                        </div>
                        <div id="ai-set-sec-model" style="display:none; padding:12px 14px; border-top:1px solid #e8e8e8;">
                            <div style="font-size:11px; color:#2c5f8a; font-weight:bold; margin-bottom:6px; display:flex; align-items:center; gap:6px;">
                                <span id="mail-ai-section-label" style="white-space:nowrap; width:70px; flex-shrink:0; display:inline-block;">🤖 AI 선택</span>
                                <select id="mail-ai-provider" onchange="window.onAiProviderChange()"
                                        style="flex:1; min-width:0; padding:4px 6px; border:1px solid #ddd; border-radius:4px; font-size:12px;">
                                    <option value="gemini">Gemini (Google)</option>
                                    <option value="groq" data-i18n="ai-provider-groq">Groq — 오픈모델 무료 호스팅</option>
                                    <option value="mistral" data-i18n="ai-provider-mistral">Mistral (프랑스 AI, 무료)</option>
                                    <option value="openrouter" data-i18n="ai-provider-openrouter">OpenRouter (무료모델 20개+, Llama4 포함)</option>
                                    <option value="glm" data-i18n="ai-provider-glm">GLM (Zhipu AI, 중국·무료 보고됨)</option>
                                    <option value="openai" data-i18n="ai-provider-openai">OpenAI (GPT, 유료·카드등록 필요)</option>
                                </select>
                            </div>
                            <div style="font-size:11px; color:#2c5f8a; font-weight:bold; margin-bottom:6px; display:flex; align-items:center; gap:6px;">
                                <span id="mail-ai-model-label" style="white-space:nowrap; width:70px; flex-shrink:0; display:inline-block;">🔧 모델 선택</span>
                                <select id="mail-ai-model" onchange="window.onAiModelChange()"
                                        style="flex:1; min-width:0; padding:4px 6px; border:1px solid #ddd; border-radius:4px; font-size:12px;">
                                </select>
                            </div>
                            <div id="mail-model-guide" style="display:none; font-size:10px; color:#555; background:#fffbe6; border:1px solid #ffe066; border-radius:4px; padding:5px 8px; margin-bottom:4px; line-height:1.5;"></div>
                            <div style="font-size:11px; color:#2c5f8a; font-weight:bold; margin-bottom:4px; display:flex; align-items:center; justify-content:space-between; gap:6px;">
                                <span id="mail-key-label">🔑 Gemini API</span>
                                <div style="display:flex; gap:4px;">
                                    <button id="mail-cache-clear-btn" onclick="window.clearGeminiCache()"
                                            onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';"
                                            title="같은 메일을 다시 분석해도 캐시된 예전 결과가 아니라 새로 계산하게 함" data-en-title="Re-analyzing the same mail computes fresh results instead of using the cached ones"
                                            style="height:26px; padding:0 8px; font-size:11px; font-weight:bold; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:4px; cursor:pointer; white-space:nowrap; box-sizing:border-box; transition:background .15s, border-color .15s;">
                                        🗑️ 캐시 초기화
                                    </button>
                                    <button id="mail-key-link-btn" onclick="window.open('https://aistudio.google.com/apikey', '_blank')"
                                            onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';"
                                            title=""
                                            style="height:26px; padding:0 8px; font-size:11px; font-weight:bold; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:4px; cursor:pointer; white-space:nowrap; box-sizing:border-box; transition:background .15s, border-color .15s;">
                                        🔗 발급받기
                                    </button>
                                </div>
                            </div>
                            <div id="mail-key-guide" style="display:none;"></div>
                            <div style="display:flex; gap:4px;">
                                <input id="mail-gemini-key" type="password" placeholder="AIza..."
                                    style="flex:1; min-width:0; box-sizing:border-box; height:26px; padding:0 8px; border:1px solid #ddd; border-radius:4px; font-size:12px;">
                                <button id="mail-key-save-btn" onclick="window.saveGeminiKey()"
                                        onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';"
                                        title="API 키 저장" data-en-title="Save API key" data-en="💾 Save"
                                        style="height:26px; padding:0 10px; font-size:11px; font-weight:bold; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:4px; cursor:pointer; white-space:nowrap; box-sizing:border-box; transition:background .15s, border-color .15s;">
                                    💾 저장
                                </button>
                                <button onclick="window.clearGeminiKey()"
                                        onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';"
                                        title="API 키 삭제" data-en-title="Delete API key" data-i18n-title="clear-api-key"
                                        style="height:26px; padding:0 8px; font-size:11px; background:#fbe4e2; color:#b1432f; border:1px solid #eeb0ac; border-radius:4px; cursor:pointer; box-sizing:border-box; transition:background .15s, border-color .15s;">
                                    🗑️
                                </button>
                            </div>
                            <div id="mail-key-status" style="font-size:11px; margin-top:3px; color:#28a745;"></div>
                        </div>
                    </div>

                    <!-- ══ 그룹1.5: 🔍 실시간 웹검색(선택, Tavily) — [2026-11-17 사용자 요청] LLM 자체
                         그라운딩은 전부 유료라 확인됐다(docs/ai-qa.md) — 검색은 Tavily(월 1,000회
                         무료, 카드 불필요)로 직접 하고 결과 텍스트만 프롬프트에 붙여 기존 무료 LLM한테
                         넘긴다(RAG). "추론" 모드일 때만 쓰임 — 키가 없으면 이 기능 없이 예전처럼 동작 ══ -->
                    <div style="border:1px solid #e0e0e0; border-radius:6px; overflow:hidden; flex-shrink:0;">
                        <div onclick="window._toggleAlarmSection('ai-set-sec-tavily')"
                             style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:#f0f4f8; cursor:pointer; user-select:none; transition:background .15s;" onmouseover="this.style.background='#e4eaf1'" onmouseout="this.style.background='#f0f4f8'">
                            <span id="ai-set-sec-tavily-label" style="font-size:12.5px; font-weight:bold; color:#2c5f8a;">🔍 실시간 웹검색 (선택, Tavily)</span>
                            <span id="ai-set-sec-tavily-arrow" style="font-size:11px; color:#888;">▶ 펼치기</span>
                        </div>
                        <div id="ai-set-sec-tavily" style="display:none; padding:12px 14px; border-top:1px solid #e8e8e8;">
                            <div id="ai-set-tavily-notice" style="font-size:11px; color:#555; background:#fff8e6; border:1px solid #ffe066; border-radius:6px; padding:8px 10px; margin-bottom:10px; line-height:1.6;">
                                💡 입력창 위 🏷 분류에서 "💡 추론"을 고른 질문(날씨 등 실시간 정보가 필요한 질문)에만 쓰입니다. 비워두면 이 기능 없이 예전처럼 동작합니다. 키 발급은 월 1,000회까지 무료(카드 등록 불필요)로 알려져 있습니다.
                            </div>
                            <div style="font-size:11px; color:#2c5f8a; font-weight:bold; margin-bottom:4px; display:flex; align-items:center; justify-content:space-between; gap:6px;">
                                <span>🔑 Tavily API</span>
                                <button id="tavily-key-link-btn" onclick="window.open('https://app.tavily.com/home', '_blank')"
                                        onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';"
                                        title="① app.tavily.com 접속 → 계정 가입/로그인 → ② API Keys 메뉴에서 키 복사 → ③ 아래 입력란에 붙여넣고 저장" data-en-title="① Go to app.tavily.com → sign up/log in → ② copy a key from API Keys → ③ paste it below and save" data-en="🔗 Get Key"
                                        style="height:26px; padding:0 8px; font-size:11px; font-weight:bold; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:4px; cursor:pointer; white-space:nowrap; box-sizing:border-box; transition:background .15s, border-color .15s;">
                                    🔗 발급받기
                                </button>
                            </div>
                            <div style="display:flex; gap:4px;">
                                <input id="tavily-api-key" type="password" placeholder="tvly-로 시작하는 Tavily API 키" data-en-ph="Tavily API key starting with tvly-"
                                    style="flex:1; min-width:0; box-sizing:border-box; height:26px; padding:0 8px; border:1px solid #ddd; border-radius:4px; font-size:12px;">
                                <button onclick="window.saveTavilyKey()"
                                        onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';"
                                        title="API 키 저장" data-en-title="Save API key" data-en="💾 Save"
                                        style="height:26px; padding:0 10px; font-size:11px; font-weight:bold; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:4px; cursor:pointer; white-space:nowrap; box-sizing:border-box; transition:background .15s, border-color .15s;">
                                    💾 저장
                                </button>
                                <button onclick="window.clearTavilyKey()"
                                        onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';"
                                        title="API 키 삭제" data-en-title="Delete API key"
                                        style="height:26px; padding:0 8px; font-size:11px; background:#fbe4e2; color:#b1432f; border:1px solid #eeb0ac; border-radius:4px; cursor:pointer; box-sizing:border-box; transition:background .15s, border-color .15s;">
                                    🗑️
                                </button>
                            </div>
                            <div id="tavily-key-status" style="font-size:11px; margin-top:3px; color:#888;"></div>
                        </div>
                    </div>

                    <!-- ══ 그룹2: AI 글자 수 설정 (기본 접힘) — 기존 메일분석/요약·문답 최대 글자 수 통합 ══ -->
                    <div style="border:1px solid #e0e0e0; border-radius:6px; overflow:hidden; flex-shrink:0;">
                        <div onclick="window._toggleAlarmSection('ai-set-sec-maxlen')"
                             style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:#f0f4f8; cursor:pointer; user-select:none; transition:background .15s;" onmouseover="this.style.background='#e4eaf1'" onmouseout="this.style.background='#f0f4f8'">
                            <span id="ai-set-sec-maxlen-label" style="font-size:12.5px; font-weight:bold; color:#2c5f8a;">🔢 AI 글자 수 설정</span>
                            <span id="ai-set-sec-maxlen-arrow" style="font-size:11px; color:#888;">▶ 펼치기</span>
                        </div>
                        <div id="ai-set-sec-maxlen" style="display:none; padding:12px 14px; border-top:1px solid #e8e8e8;">
                            <label id="ai-mail-maxlen-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">AI 업무 분석(메일) 최대 글자 수</label>
                            <div id="ai-mail-maxlen-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">🤖 AI 업무 분석이 메일 본문을 AI(Gemini)에게 보낼 때 최대 몇 자까지 보낼지 정합니다. 너무 짧으면 본문 뒷부분 내용이 잘려서 분석이 부실해지고, 너무 길면 토큰 사용량이 늘고 분석 시간이 느려지거나 실패할 수 있습니다.</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-mail-maxlen-input" type="number" min="500" max="5000" step="100" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-mail-maxlen-reset-btn" onclick="document.getElementById('ai-mail-maxlen-input').value=window._AI_MAIL_MAXLEN_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-mail-maxlen-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 2000자 (기본값)</div>
                            <div style="border-top:1px solid #eee; margin:16px 0;"></div>
                            <label id="ai-content-maxlen-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">AI 요약·문답 최대 글자 수 (업무 상세내용/답변)</label>
                            <div id="ai-content-maxlen-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">🤖 AI 요약 · 💬 AI 문답이 각 업무의 "상세내용"/"답변" 필드를 읽을 때 최대 몇 자까지 참고할지 정합니다. 너무 짧으면 세부 내용(수치·번호 등)이 잘려서 답변이 부실해지고, 너무 길면 업무가 많을 때 응답이 느려지거나 실패할 수 있습니다.</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-content-maxlen-input" type="number" min="100" max="3000" step="50" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-content-maxlen-reset-btn" onclick="document.getElementById('ai-content-maxlen-input').value=window._AI_CONTENT_MAXLEN_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-content-maxlen-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 500자 (기본값)</div>
                        </div>
                    </div>

                    <!-- ══ 그룹2.5: 📉 AI 요청 크기 제한 (무료 등급 대응, 기본 접힘, 신규) —
                         "Request too large ... tokens per minute" 같은 오류는 quota(하루/분당 횟수)와
                         달리 기다려도 안 풀리고 요청 자체를 줄여야만 해결되므로, 그 레버(참고 업무
                         건수)와 무료 등급별 제약 안내를 한곳에 모음 ══ -->
                    <div style="border:1px solid #e0e0e0; border-radius:6px; overflow:hidden; flex-shrink:0;">
                        <div onclick="window._toggleAlarmSection('ai-set-sec-reqsize')"
                             style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:#f0f4f8; cursor:pointer; user-select:none; transition:background .15s;" onmouseover="this.style.background='#e4eaf1'" onmouseout="this.style.background='#f0f4f8'">
                            <span id="ai-set-sec-reqsize-label" style="font-size:12.5px; font-weight:bold; color:#2c5f8a;">📉 AI 요청 크기 제한 (무료 등급 대응)</span>
                            <span id="ai-set-sec-reqsize-arrow" style="font-size:11px; color:#888;">▶ 펼치기</span>
                        </div>
                        <div id="ai-set-sec-reqsize" style="display:none; padding:12px 14px; border-top:1px solid #e8e8e8;">
                            <div id="ai-set-reqsize-notice" style="font-size:11px; color:#555; background:#fff8e6; border:1px solid #ffe066; border-radius:6px; padding:8px 10px; margin-bottom:12px; line-height:1.6;">
                                ⚠️ <b>무료 등급 제약 안내</b> — AI 제공사마다 무료로 쓸 수 있는 범위가 다르고 수시로 바뀔 수 있어, 정확한 수치는 각 콘솔에서 확인하는 게 가장 정확합니다. 알려진 제약 종류는 크게 두 가지입니다:<br>
                                · <b>횟수형(quota)</b> — 하루/분당 몇 번까지만 요청 가능(예: Gemini). 한도에 걸리면 시간이 지나야 풀립니다.<br>
                                · <b>크기형(TPM 등)</b> — 요청 1건의 토큰 수 자체에 상한(예: Groq 무료 등급). 업무가 많은 프로젝트에서 AI 요약·문답을 돌리면 프롬프트가 이 상한을 넘어 <b>기다려도 계속 실패</b>합니다 — 아래 값을 줄이거나 다른 제공사로 바꿔야 풀립니다.<br>
                                · OpenAI는 무료 등급이 아예 없습니다(카드 등록 필요).
                            </div>
                            <label id="ai-qa-max-tasks-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">💬 AI 문답 최대 참고 업무 건수</label>
                            <div id="ai-qa-max-tasks-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">AI 문답이 현재 프로젝트 업무 목록을 프롬프트에 담을 때 최대 몇 건까지 포함할지 정합니다. 업무가 많은 프로젝트에서 "요청 크기 초과" 오류가 나면 이 값을 줄여보세요(초과분은 건수만 알리고 생략됩니다).</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-qa-max-tasks-input" type="number" min="10" max="1000" step="10" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-qa-max-tasks-reset-btn" onclick="document.getElementById('ai-qa-max-tasks-input').value=window._AI_QA_MAX_TASKS_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-qa-max-tasks-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 300건 (기본값) — Groq 등 크기 제한이 낮은 제공사라면 50~100건대로 줄이는 걸 권장합니다.</div>
                            <div style="border-top:1px solid #eee; margin:16px 0;"></div>
                            <label id="ai-qa-max-other-tasks-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">🌐 다른 프로젝트 조회 시 최대 업무 건수</label>
                            <div id="ai-qa-max-other-tasks-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">AI 문답에서 "질문 대상"으로 다른 프로젝트를 골랐을 때(또는 AI가 스스로 다른 프로젝트를 조회할 때), 그 프로젝트의 업무 목록을 몇 건까지 포함할지 정합니다.</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-qa-max-other-tasks-input" type="number" min="10" max="1000" step="10" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-qa-max-other-tasks-reset-btn" onclick="document.getElementById('ai-qa-max-other-tasks-input').value=window._AI_QA_MAX_OTHER_TASKS_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-qa-max-other-tasks-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 200건 (기본값)</div>
                            <div style="border-top:1px solid #eee; margin:16px 0;"></div>
                            <label id="ai-sap-maxlen-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">🏭 SAP 조회 결과 최대 글자 수</label>
                            <div id="ai-sap-maxlen-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">AI 문답이 "SAP" 언급 시 조회해온 화면 데이터(BOM/ZMM009/사용처 등)를 프롬프트에 담을 때 최대 몇 자까지 포함할지 정합니다. BOM 전개나 다중 자재 조회처럼 결과가 크면 이 값이 커서 Groq 등 무료 등급의 요청 크기 한도를 넘기기 쉬우니, "Request too large"류 오류가 자주 나면 줄여보세요.</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-sap-maxlen-input" type="number" min="500" max="30000" step="500" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-sap-maxlen-reset-btn" onclick="document.getElementById('ai-sap-maxlen-input').value=window._AI_SAP_MAXLEN_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-sap-maxlen-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 6,000자 (기본값) — Groq처럼 크기 제한이 낮은 제공사라면 2,000~3,000자대로 줄이는 걸 권장합니다.</div>
                            <div style="border-top:1px solid #eee; margin:16px 0;"></div>
                            <label id="ai-cooldown-min-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">⏳ 제공사 할당량 소진 시 재시도 대기(쿨다운)</label>
                            <div id="ai-cooldown-min-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">한 제공사(Gemini/Groq/Mistral)의 무료 후보 모델을 전부 시도했는데 할당량 등으로 다 막히면, 이 시간 동안은 그 제공사를 건너뛰고 바로 다음 제공사로 넘어갑니다(0번 낭비 호출). 시간이 지나면 자동으로 다시 한 번 시도해서 할당량이 풀렸는지 확인합니다 — 너무 짧으면 낭비 호출이 늘고, 너무 길면 할당량이 풀린 걸 늦게 알아챕니다.</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-cooldown-min-input" type="number" min="0" max="180" step="5" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-cooldown-min-reset-btn" onclick="document.getElementById('ai-cooldown-min-input').value=window._AI_PROVIDER_COOLDOWN_MIN_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-cooldown-min-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 20분 (기본값) — 0으로 저장하면 쿨다운 기능이 꺼지고, 지금 막혀있던 제공사도 즉시 풀립니다.</div>
                            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:12px;">
                                <span id="ai-usage-today-label" style="font-size:12.5px; font-weight:bold; color:#333;">📊 오늘 AI 사용량</span>
                                <span style="display:flex; gap:6px;">
                                <button id="ai-provider-test-btn" onclick="window._aiRunProviderTest()" onmouseover="this.style.background='#cfe6fa';" onmouseout="this.style.background='#e8f4fd';" style="padding:4px 10px; border:1px solid #a5c8f0; background:#e8f4fd; color:#1a4f7a; border-radius:4px; cursor:pointer; font-size:11.5px; font-weight:bold; transition:background .15s;">🧪 제공사 연결 테스트</button>
                                <button id="ai-usage-today-refresh-btn" onclick="window._aiUsageRenderSettings()" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="padding:4px 10px; border:1px solid #ccc; background:#f8f9fa; border-radius:4px; cursor:pointer; font-size:11.5px; transition:background .15s;">🔄 새로고침</button>
                                </span>
                            </div>
                            <pre id="ai-provider-test-result" style="display:none; margin:6px 0 0; padding:8px 10px; background:#fffdf5; border:1px solid #f0e2b6; border-radius:6px; font-size:11px; color:#444; white-space:pre-wrap; line-height:1.5; font-family:inherit;"></pre>
                            <pre id="ai-usage-today" style="margin:6px 0 0; padding:8px 10px; background:#f7f9fb; border:1px solid #e3e8ee; border-radius:6px; font-size:11px; color:#444; white-space:pre-wrap; line-height:1.5; font-family:inherit;"></pre>
                            <div style="border-top:1px solid #eee; margin:16px 0;"></div>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; margin-bottom:4px;">
                                <input id="ai-cross-fallback-checkbox" type="checkbox" style="cursor:pointer; width:16px; height:16px; flex-shrink:0;">
                                <span id="ai-cross-fallback-checkbox-label" style="font-size:12.5px; font-weight:bold; color:#333;">🔀 다른 제공사로 자동 전환 (교차 폴백)</span>
                            </label>
                            <div id="ai-cross-fallback-desc" style="font-size:11px; color:#888; line-height:1.5;">활성 제공사(예: Gemini)가 무료 한도로 막히면 Groq/Mistral 등 키를 저장해둔 다른 제공사로 자동으로 넘어갑니다. 기본값: 켜짐 — 끄면 활성 제공사만 쓰고, 그게 막히면 다른 제공사로 넘어가지 않고 바로 실패 메시지를 보여줍니다(원인이 폴백 자체에 있는지 확인하고 싶을 때 꺼보세요).</div>
                        </div>
                    </div>

                    <!-- ══ 그룹3: AI 요약 기간 설정 (기본 접힘) — "검색 범위"(며칠치를 볼지)와 "임박(긴급)
                         기준"(그중 특히 급한 것)은 서로 다른 개념이라 두 값을 분리해서 둠 ══ -->
                    <div style="border:1px solid #e0e0e0; border-radius:6px; overflow:hidden; flex-shrink:0;">
                        <div onclick="window._toggleAlarmSection('ai-set-sec-range')"
                             style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:#f0f4f8; cursor:pointer; user-select:none; transition:background .15s;" onmouseover="this.style.background='#e4eaf1'" onmouseout="this.style.background='#f0f4f8'">
                            <span id="ai-set-sec-range-label" style="font-size:12.5px; font-weight:bold; color:#2c5f8a;">📅 AI 요약 기간 설정</span>
                            <span id="ai-set-sec-range-arrow" style="font-size:11px; color:#888;">▶ 펼치기</span>
                        </div>
                        <div id="ai-set-sec-range" style="display:none; padding:12px 14px; border-top:1px solid #e8e8e8;">
                            <label id="ai-summary-range-days-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">🔍 검색 범위 (오늘 기준 ±일)</label>
                            <div id="ai-summary-range-days-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">🤖 AI 요약이 "지연 업무"/"예정 마감" 목록을 뽑을 때, 오늘 날짜 기준으로 며칠 이내 업무까지 담을지 정합니다. 값을 늘리면 더 먼 미래의 예정 마감과 더 오래된 지연 업무까지 AI에게 전달되어 요약이 길어지고, 줄이면 당장 가까운 업무 위주로만 짧게 요약됩니다.</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-summary-range-days-input" type="number" min="1" max="90" step="1" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-summary-range-days-reset-btn" onclick="document.getElementById('ai-summary-range-days-input').value=window._AI_SUMMARY_RANGE_DAYS_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-summary-range-days-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 21일 (기본값) — "검색 범위"는 얼마나 넓게 훑어볼지를 정할 뿐, 급한 정도와는 무관합니다.</div>
                            <div style="border-top:1px solid #eee; margin:16px 0;"></div>
                            <label id="ai-summary-urgent-days-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">🚨 임박(긴급) 마감 기준 (D-며칠 이내)</label>
                            <div id="ai-summary-urgent-days-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">🔍 검색 범위 안에 있는 예정 마감 중에서도, 이 기준 이내로 남은 것만 "🔴 임박"으로 따로 표시해 AI가 우선적으로 다루게 합니다. 검색 범위보다 항상 같거나 좁아야 의미가 있습니다(예: 검색 범위 21일 중 D-7 이내만 임박 표시).</div>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-summary-urgent-days-input" type="number" min="1" max="90" step="1" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-summary-urgent-days-reset-btn" onclick="document.getElementById('ai-summary-urgent-days-input').value=window._AI_URGENT_DAYS_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-summary-urgent-days-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 7일 (기본값)</div>
                        </div>
                    </div>

                    <!-- ══ 그룹4: 학습 로그 반영 범위 (기본 접힘, 신규) — 오매칭 신고·AI 근거문의·
                         재분석힌트 등이 토픽 프로파일 생성에 얼마나 반영될지 조절 ══ -->
                    <div style="border:1px solid #e0e0e0; border-radius:6px; overflow:hidden; flex-shrink:0;">
                        <div onclick="window._toggleAlarmSection('ai-set-sec-learning')"
                             style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:#f0f4f8; cursor:pointer; user-select:none; transition:background .15s;" onmouseover="this.style.background='#e4eaf1'" onmouseout="this.style.background='#f0f4f8'">
                            <span id="ai-set-sec-learning-label" style="font-size:12.5px; font-weight:bold; color:#2c5f8a;">📚 학습 로그 반영 범위</span>
                            <span id="ai-set-sec-learning-arrow" style="font-size:11px; color:#888;">▶ 펼치기</span>
                        </div>
                        <div id="ai-set-sec-learning" style="display:none; padding:12px 14px; border-top:1px solid #e8e8e8;">
                            <div id="ai-topic-learning-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">🧠 토픽 프로파일을 생성할 때, 오매칭 신고·[📋 추출사유] AI 근거문의·미분류 재분석 힌트로 쌓인 학습 로그(사람 또는 AI가 검토를 마친 확정적 판단만 기록됨)를 keywords 추출에 함께 참고합니다. 아래 두 값으로 "얼마나 오래된 것까지, 몇 건까지" 반영할지 정할 수 있습니다.</div>
                            <label id="ai-topic-learning-days-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">🗓 최근 며칠 이내 기록만 반영</label>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-topic-learning-days-input" type="number" min="1" max="365" step="1" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-topic-learning-days-reset-btn" onclick="document.getElementById('ai-topic-learning-days-input').value=window._TOPIC_LEARNING_DAYS_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-topic-learning-days-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 45일 (기본값) — 값을 줄이면 오래된(철 지난) 기록이 새 프로파일에 섞여 들어가는 것을 막을 수 있습니다.</div>
                            <div style="border-top:1px solid #eee; margin:16px 0;"></div>
                            <label id="ai-topic-learning-count-label" style="display:block; font-size:12.5px; font-weight:bold; color:#333; margin-bottom:6px;">🔢 최대 건수 (긍정·부정 사례 각각)</label>
                            <div style="display:flex; gap:8px; align-items:center;">
                                <input id="ai-topic-learning-count-input" type="number" min="1" max="50" step="1" style="flex:1; min-width:0; padding:8px 10px; border:1px solid #ccc; border-radius:6px; font-size:13px; box-sizing:border-box;">
                                <button id="ai-topic-learning-count-reset-btn" onclick="document.getElementById('ai-topic-learning-count-input').value=window._TOPIC_LEARNING_COUNT_DEFAULT;" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="flex-shrink:0; padding:8px 12px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 기본값</button>
                            </div>
                            <div id="ai-topic-learning-count-hint" style="font-size:10.5px; color:#aaa; margin-top:4px;">권장값: 15건 (기본값) — "이 프로젝트로 확인된 사례"와 "이 프로젝트가 아니었던 사례"에 각각 적용됩니다. 너무 크면 프롬프트가 길어져 응답이 느려지거나 실패할 수 있습니다.</div>
                        </div>
                    </div>

                    <!-- ══ 그룹5: 🔄 저신뢰도 자동 재분석 (기본 접힘, 신규 2026-09-14) — Phase 4
                         재시도 엔진(_alTriggerRetry, js/25-ai-learning.js)의 실행 방식 선택.
                         on: 배너 없이 즉시 자동 재분석. off: 조용히 대기시켰다가 아래 버튼으로 일괄 처리 ══ -->
                    <div style="border:1px solid #e0e0e0; border-radius:6px; overflow:hidden; flex-shrink:0;">
                        <div onclick="window._toggleAlarmSection('ai-set-sec-retry')"
                             style="display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:#f0f4f8; cursor:pointer; user-select:none; transition:background .15s;" onmouseover="this.style.background='#e4eaf1'" onmouseout="this.style.background='#f0f4f8'">
                            <span id="ai-set-sec-retry-label" style="font-size:12.5px; font-weight:bold; color:#2c5f8a;">🔄 저신뢰도 자동 재분석</span>
                            <span id="ai-set-sec-retry-arrow" style="font-size:11px; color:#888;">▶ 펼치기</span>
                        </div>
                        <div id="ai-set-sec-retry" style="display:none; padding:12px 14px; border-top:1px solid #e8e8e8;">
                            <div id="ai-retry-auto-desc" style="font-size:11px; color:#888; margin-bottom:10px; line-height:1.5;">🤖 AI 업무 분석으로 등록된 업무 중 신뢰도가 "상"이 아닌 것이 생기면(오매칭 신고·재분석 힌트 등으로 학습 로그가 갱신될 때마다), 그 업무들을 AI로 다시 분석해 정확도를 높일 수 있습니다.</div>
                            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; margin-bottom:4px;">
                                <input id="ai-retry-auto-checkbox" type="checkbox" style="cursor:pointer; width:16px; height:16px; flex-shrink:0;">
                                <span id="ai-retry-auto-checkbox-label" style="font-size:12.5px; font-weight:bold; color:#333;">자동으로 즉시 재분석 실행 (끄면 모았다가 아래에서 한 번에 처리)</span>
                            </label>
                            <div id="ai-retry-auto-hint" style="font-size:10.5px; color:#aaa; margin-bottom:12px;">기본값: 켜짐 — 켜두면 배너 없이 조용히 처리되고 결과만 토스트로 알려줍니다.</div>
                            <div style="border-top:1px solid #eee; margin:12px 0;"></div>
                            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                                <span id="ai-retry-pending-count" style="font-size:12px; color:#555;"></span>
                                <button id="ai-retry-run-now-btn" onclick="window._alRunPendingRetryNow()" onmouseover="this.style.background='#ffd766';" onmouseout="this.style.background='#ffe082';" style="padding:7px 14px; background:#ffe082; color:#4a3500; border:1px solid #ffc107; border-radius:6px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap; transition:background .15s;">🔄 지금 일괄 재분석</button>
                            </div>
                        </div>
                    </div>

                </div>
                <div style="padding:10px 16px; border-top:1px solid #eee; display:flex; justify-content:flex-end; gap:8px; flex-shrink:0;">
                    <button id="ai-set-save-btn" onclick="window.saveAiToolsSettings()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="padding:6px 18px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:4px; cursor:pointer; font-size:13px; font-weight:bold; transition:background .15s, border-color .15s;">저장</button>
                    <button id="ai-set-close-btn" onclick="document.getElementById('ai-tools-settings-modal').style.display='none'" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="padding:6px 14px; border:1px solid #ccc; background:#f8f9fa; border-radius:4px; cursor:pointer; font-size:12.5px; transition:background .15s;">닫기</button>
                </div>
            </div>`;
            document.body.appendChild(modal);
            window._makeDraggable('ai-tools-settings-box', 'ai-tools-settings-drag');
            window._bindClickToFront('ai-tools-settings-modal');
        }
        document.getElementById('ai-mail-maxlen-input').value = window.getAiMailMaxLen();
        document.getElementById('ai-content-maxlen-input').value = window.getAiContentMaxLen();
        document.getElementById('ai-qa-max-tasks-input').value = window.getAiQaMaxTasks();
        document.getElementById('ai-qa-max-other-tasks-input').value = window.getAiQaMaxOtherTasks();
        document.getElementById('ai-sap-maxlen-input').value = window.getAiSapMaxLen();
        document.getElementById('ai-cooldown-min-input').value = window.getAiProviderCooldownMin();
        document.getElementById('ai-cross-fallback-checkbox').checked = window.getAiCrossProviderFallbackEnabled();
        window._aiUsageRenderSettings();
        document.getElementById('ai-summary-range-days-input').value = window.getAiSummaryRangeDays();
        document.getElementById('ai-summary-urgent-days-input').value = window.getAiUrgentDays();
        document.getElementById('ai-topic-learning-days-input').value = window.getTopicLearningDays();
        document.getElementById('ai-topic-learning-count-input').value = window.getTopicLearningCount();
        document.getElementById('ai-retry-auto-checkbox').checked = window.getAiRetryAutoEnabled();
        window._aiRetryRefreshPendingCount();
        // 💡 이 모달로 옮겨온 mail-ai-provider/mail-ai-model/mail-gemini-key 등은 원래 AI 업무분석
        //    팝업이 열릴 때만 채워지던 값들이라, 여기서도 열릴 때마다 새로 채워줘야 함.
        if (window.refreshAiKeyPanel) window.refreshAiKeyPanel();
        if (window.refreshAiModelDropdown) window.refreshAiModelDropdown();
        if (window._refreshTavilyKeyPanel) window._refreshTavilyKeyPanel();
        // 💡 처음 여는 순간이 영문 모드일 수도 있으므로(모달 뼈대는 항상 한글로 그려짐), 열 때마다
        // 현재 언어로 다시 맞춰준다 — toggleLang()이 나중에 또 호출해도 안전(멱등).
        window._aiSettingsRefreshLang();
        modal.style.display = 'block';
        window.bringModalToFront('ai-tools-settings-modal');
    };

    window.saveAiToolsSettings = function() {
        const mailInput = document.getElementById('ai-mail-maxlen-input');
        let mv = parseInt(mailInput.value, 10);
        if (!mv || mv < 500) mv = 500;
        if (mv > 5000) mv = 5000;
        mailInput.value = mv;
        window.setAiMailMaxLen(mv);

        const input = document.getElementById('ai-content-maxlen-input');
        let v = parseInt(input.value, 10);
        if (!v || v < 100) v = 100;
        if (v > 3000) v = 3000;
        input.value = v;
        window.setAiContentMaxLen(v);

        const qaMaxTasksInput = document.getElementById('ai-qa-max-tasks-input');
        let qmt = parseInt(qaMaxTasksInput.value, 10);
        if (!qmt || qmt < 10) qmt = 10;
        if (qmt > 1000) qmt = 1000;
        qaMaxTasksInput.value = qmt;
        window.setAiQaMaxTasks(qmt);

        const qaMaxOtherInput = document.getElementById('ai-qa-max-other-tasks-input');
        let qmo = parseInt(qaMaxOtherInput.value, 10);
        if (!qmo || qmo < 10) qmo = 10;
        if (qmo > 1000) qmo = 1000;
        qaMaxOtherInput.value = qmo;
        window.setAiQaMaxOtherTasks(qmo);

        const sapMaxLenInput = document.getElementById('ai-sap-maxlen-input');
        let sml = parseInt(sapMaxLenInput.value, 10);
        if (!sml || sml < 500) sml = 500;
        if (sml > 30000) sml = 30000;
        sapMaxLenInput.value = sml;
        window.setAiSapMaxLen(sml);

        // 💡 [2026-09-22 신규, 사용자 요청] 0 = 쿨다운 기능 자체를 끔(min=1 강제 안 함). 0으로
        //    저장하면 지금 이미 쿨다운 중인 제공사들도 즉시 풀어준다 — 설정만 바꾸고 실제
        //    상태(`_aiProviderCooldownUntil`)는 안 바뀌면 "0으로 했는데 왜 아직도 막혀있냐"는
        //    혼란이 생기므로, 저장 시점에 바로 반영.
        const cooldownMinInput = document.getElementById('ai-cooldown-min-input');
        let cdm = parseInt(cooldownMinInput.value, 10);
        if (isNaN(cdm) || cdm < 0) cdm = window._AI_PROVIDER_COOLDOWN_MIN_DEFAULT;
        if (cdm > 180) cdm = 180;
        cooldownMinInput.value = cdm;
        window.setAiProviderCooldownMin(cdm);
        if (cdm === 0) {
            window._aiProviderCooldownUntil = {};
            try { localStorage.removeItem('ai_provider_cooldown_v1'); } catch (e) { /* ignore */ }
            if (window.showToast) window.showToast(window._t('⏳ 쿨다운을 껐습니다 — 지금 막혀있던 제공사도 모두 즉시 다시 시도 대상이 됩니다.', '⏳ Cooldown disabled — providers currently in cooldown will be retried immediately.'), 'info');
        }

        window.setAiCrossProviderFallbackEnabled(document.getElementById('ai-cross-fallback-checkbox').checked);

        const rangeInput = document.getElementById('ai-summary-range-days-input');
        let rd = parseInt(rangeInput.value, 10);
        if (!rd || rd < 1) rd = 1;
        if (rd > 90) rd = 90;
        rangeInput.value = rd;
        window.setAiSummaryRangeDays(rd);

        // 💡 "임박 기준"은 개념상 "검색 범위"보다 넓으면 의미가 없음(범위 밖은 애초에 예정 마감
        //    목록에 들어오지도 않으므로) — 범위를 넘으면 자동으로 범위값까지 줄여줌.
        const urgentInput = document.getElementById('ai-summary-urgent-days-input');
        let ud = parseInt(urgentInput.value, 10);
        if (!ud || ud < 1) ud = 1;
        if (ud > rd) ud = rd;
        urgentInput.value = ud;
        window.setAiUrgentDays(ud);

        const learnDaysInput = document.getElementById('ai-topic-learning-days-input');
        let ld = parseInt(learnDaysInput.value, 10);
        if (!ld || ld < 1) ld = 1;
        if (ld > 365) ld = 365;
        learnDaysInput.value = ld;
        window.setTopicLearningDays(ld);

        const learnCountInput = document.getElementById('ai-topic-learning-count-input');
        let lc = parseInt(learnCountInput.value, 10);
        if (!lc || lc < 1) lc = 1;
        if (lc > 50) lc = 50;
        learnCountInput.value = lc;
        window.setTopicLearningCount(lc);

        var retryAutoOn = document.getElementById('ai-retry-auto-checkbox').checked;
        window.setAiRetryAutoEnabled(retryAutoOn);

        if (window.showToast) window.showToast(window._t(
            '✅ 설정을 저장했습니다. (메일 분석 최대 ' + mv + '자 · 업무 상세내용 최대 ' + v + '자 · AI 문답 참고 업무 최대 ' + qmt + '/' + qmo + '건 · 검색 범위 ±' + rd + '일 · 임박 기준 D-' + ud + ' · 학습 로그 반영 최근 ' + ld + '일/' + lc + '건 · 저신뢰도 자동 재분석 ' + (retryAutoOn ? '켜짐' : '꺼짐') + ')',
            '✅ Settings saved. (Mail analysis max ' + mv + ' chars · Task detail max ' + v + ' chars · AI Q&A max ' + qmt + '/' + qmo + ' tasks · Search range ±' + rd + ' days · Urgent threshold D-' + ud + ' · Learning log covers last ' + ld + ' days/' + lc + ' entries · Auto re-analysis ' + (retryAutoOn ? 'on' : 'off') + ')'
        ), 'info');
    };

    // 🤖 [2026-08-27] "AI 요약"/"AI 문답"/"AI 분석 설정"은 상단 메뉴 "🤖 AI 도구"(및 "⚙️ 설정")로
    //    이동 배치됨 — window.openAiProjectSummaryModal() / window.openGanttQaModal() /
    //    window.openAiToolsSettingsModal()을 각 버튼이 직접 호출.

    function logChange(rowIndex, colIndex, oldVal, newVal, reason) {
        if (!globalData || globalData.length === 0) return;
        let colName = colIndex === -1 ? "행 조작" : (globalData[0][colIndex] || `Col ${colIndex}`);
        // 🚨 [2026-11-30 재발 수정] No. 칸 값을 **데이터에서 먼저** 구한다 — 예전엔 DOM 의
        //    `.no-td` 를 먼저 보고 못 찾을 때만 데이터로 갔는데, 가상 스크롤(2026-11-05)로
        //    화면 밖 행은 `<tr data-lazy>` 빈 자리표시라 `.no-td` 자체가 없다. 그러면 `tr` 은
        //    있는데 `noTd` 가 없어 **두 분기 다 안 타고** rowName 이 그냥 rowIndex 로 남았다 —
        //    그 상태로 일반 칸(상태·핵심내용 등, 스킵 목록에 없는 colName)을 편집하면 일일보고
        //    자동 적립(js/59 `byNo` 조회)이 그 인덱스를 **엉뚱한 행의 No. 값**으로 오인해
        //    "아무것도 안 했는데 간트 업무가 자동으로 담긴다"가 재발한다(처음 몇 개 No.=작은
        //    정수인 행이 걸리기 쉽다). 데이터 쪽 No. 가 더 믿을 만하므로 그걸 우선한다.
        let noVal = (colIdx && colIdx.no != null && colIdx.no !== -1 && globalData[rowIndex])
            ? String(globalData[rowIndex][colIdx.no] == null ? '' : globalData[rowIndex][colIdx.no]).trim() : '';
        if (!noVal) {
            let tr = document.querySelector(`tr[data-row-index="${rowIndex}"]`);
            if (tr) {
                let noTd = tr.querySelector('.no-td');
                if (noTd) {
                    let span = noTd.querySelector('.row-num-span');
                    if (span && span.textContent) noVal = span.textContent.trim();
                    else if (noTd.textContent) noVal = noTd.textContent.replace(/➕|➖|◀|▶/g, '').trim();
                }
            }
        }
        let rowName = noVal || rowIndex;

        window.changeLogs.push({
            time: new Date().toLocaleString('ko-KR'), userName: window.currentUserName || "비로그인 (로컬)", rowName: rowName, colName: colName, oldVal: oldVal, newVal: newVal, reason: reason || '',
            // ⚠️ No. 를 못 구해 인덱스로 때운 기록 — js/59 일일보고 자동 적립은 이 표시가 있으면
            //    (colName 과 무관하게) byNo 조회를 건너뛴다.
            rowNameIsIndex: !noVal
        });
    }

    // ✅ [공용] 선택적 사유 입력 — 비워두면 "사유 미기재"로 자동 기록.
    //    Gantt(changeLogs)뿐 아니라 M.C Table 등 다른 이력 페이지에서도 동일하게 재사용.
    //    취소(Cancel) 시 null 반환 → 호출부는 작업 자체를 중단하도록 처리할 것.
    window.promptOptionalReason = function(actionLabel) {
        const input = prompt(window._t(`📝 ${actionLabel} 사유를 입력해주세요.\n(선택 입력 — 비워두고 확인을 누르면 "사유 미기재"로 기록됩니다)`, `📝 Enter a reason for ${actionLabel}.\n(Optional — leave blank and press OK to record "no reason given")`), '');
        if (input === null) return null;
        const trimmed = input.trim();
        return trimmed ? trimmed : '사유 미기재';
    };


    // 💡 Gantt 변경 이력 — M.C Table과 동일하게 표 하단 펼침 박스 형태로 표시
    window.ganttToggleHistoryBox = function() {
        const body = document.getElementById('gantt-history-body');
        const icon = document.getElementById('gantt-history-toggle-icon');
        if (!body) return;
        const isOpen = body.style.display !== 'none';
        body.style.display = isOpen ? 'none' : 'block';
        if (icon) icon.textContent = isOpen ? '▶' : '▼';
        if (!isOpen && window.showHistoryModal) {
            // 💡 기존 showHistoryModal()의 렌더링 로직을 그대로 재사용하되, 모달을 띄우지 않고 박스 안의 #history-content만 채움
            window.showHistoryModal();
        }
    };


    // ═══════════════════════════════════════════════════════════════════════
    // 📜 [공용] 수정이력 구간 삭제 — 화면마다 따로 있던 7벌을 하나로 (2026-11-04)
    //
    //   · 왜: Gantt·Summary·Customer SPEC·M.C·Address·Panel Compare·PARTS 일곱 군데에
    //     똑같은 함수가 300줄에 걸쳐 복사돼 있었다. 날짜 파서(parseKoDateTime)만 7벌이라,
    //     한 곳을 고쳐도 나머지 6곳은 그대로 남는 구조였다.
    //   · 차이는 네 가지뿐이다 — 어느 입력칸(prefix) / 어느 로그 배열(logs) /
    //     어떤 표를 다시 그리나(rerender) / 뭐라고 부르나(label). 그 넷만
    //     HISTORY_SCOPES(데이터)에 적고 엔진 하나가 돌게 했다.
    //   · ⚠️ gantt 범위는 예전부터 changeLogs 와 tabData.mcChangeLog 둘 다 지운다 —
    //     동작을 바꾸지 않고 그대로 옮겨놨다(logs 가 두 개인 이유).
    //   · 검증: tests/history-delete.browser.js (7범위 전부, 진짜 함수를 부른다)
    // ═══════════════════════════════════════════════════════════════════════

    /** "2026. 6. 28. 오후 3:24:00" 형식(toLocaleString('ko-KR'))의 시각 문자열 → ts (못 읽으면 null) */
    window._histParseKoDateTime = function(str) {
        const m = String(str).match(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(오전|오후)\s*(\d{1,2}):(\d{1,2}):(\d{1,2})/);
        if (!m) return null;
        let h = parseInt(m[5], 10);
        if (m[4] === '오후' && h < 12) h += 12;
        if (m[4] === '오전' && h === 12) h = 0;
        return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), h, parseInt(m[6], 10), parseInt(m[7], 10)).getTime();
    };

    /** tabData 의 배열 하나를 가리키는 읽기/쓰기 짝 */
    function _tabLog(key) {
        return {
            get: function() { return window.tabData ? window.tabData[key] : null; },
            set: function(v) { if (window.tabData) window.tabData[key] = v; }
        };
    }

    // 📋 데이터 — 새 이력 화면은 여기 한 줄만 추가하면 된다.
    window.HISTORY_SCOPES = {
        gantt: {
            prefix: 'history-del-',
            label: '기록',
            logs: [
                { get: function() { return window.changeLogs; }, set: function(v) { window.changeLogs = v; } },
                _tabLog('mcChangeLog')
            ],
            rerender: function() { if (window.showHistoryModal) window.showHistoryModal(); }
        },
        sum: {
            prefix: 'sum-history-del-', label: 'Summary 수정이력',
            logs: [_tabLog('sumChangeLog')],
            rerender: function() { if (window.sumRenderHistoryTable) window.sumRenderHistoryTable(); }
        },
        bs: {
            prefix: 'bs-history-del-', label: 'Customer SPEC 수정이력',
            logs: [_tabLog('bsChangeLog')],
            rerender: function() { if (window.bsRenderHistoryTable) window.bsRenderHistoryTable(); }
        },
        mc: {
            prefix: 'mc-history-del-', label: '견적 수정이력',
            logs: [_tabLog('mcChangeLog')],
            rerender: function() { if (window.mcRenderHistoryTable) window.mcRenderHistoryTable(); }
        },
        addr: {
            prefix: 'addr-history-del-', label: '주소록 수정이력',
            logs: [_tabLog('addressChangeLog')],
            rerender: function() { if (window.addrRenderHistoryTable) window.addrRenderHistoryTable(); }
        },
        pc: {
            prefix: 'pc-history-del-', label: 'Panel Compare 수정이력',
            logs: [_tabLog('panelCompareChangeLog')],
            rerender: function() { if (window.pcRenderHistoryTable) window.pcRenderHistoryTable(); }
        },
        // PARTS 비교표는 구분(type)마다 따로 — 범위를 인자로 만든다.
        ep: function(type) {
            return {
                prefix: 'ep-' + type + '-history-del-', label: '수정이력',
                logs: [{
                    get: function() {
                        const all = window.tabData && window.tabData.elecCompareChangeLog;
                        return all ? all[type] : null;
                    },
                    set: function(v) {
                        if (window.tabData && window.tabData.elecCompareChangeLog) window.tabData.elecCompareChangeLog[type] = v;
                    }
                }],
                rerender: function() { if (window.epRenderHistoryTable) window.epRenderHistoryTable(type); }
            };
        }
    };

    /**
     * 수정이력 구간 삭제 엔진 — 비밀번호 확인 → 날짜 검사 → 확인창 → 삭제 → 다시 그리기.
     * @param {string} scopeKey HISTORY_SCOPES 의 키
     * @param {*} arg 범위가 함수일 때 넘길 인자(PARTS 의 type)
     */
    window.deleteHistoryByScope = function(scopeKey, arg) {
        let scope = window.HISTORY_SCOPES[scopeKey];
        if (typeof scope === 'function') scope = scope(arg);
        if (!scope) { console.error('[history] 모르는 이력 범위:', scopeKey); return; }

        const pwEl = document.getElementById(scope.prefix + 'pw');
        const pw = pwEl ? pwEl.value : '';
        const say = function(m) { if (window.bmAlertModal) window.bmAlertModal(m); else alert(m); };
        if (!adminPwMatches(pw)) { say(adminPwGateFailMessage()); return; }

        const fromStr = (document.getElementById(scope.prefix + 'from') || {}).value;
        const toStr = (document.getElementById(scope.prefix + 'to') || {}).value;
        if (!fromStr || !toStr) { say(window._t('시작일과 종료일을 모두 선택해주세요.', 'Please select both a start date and an end date.')); return; }
        const fromTs = new Date(fromStr + 'T00:00:00').getTime();
        const toTs = new Date(toStr + 'T23:59:59').getTime();
        if (fromTs > toTs) { say(window._t('시작일이 종료일보다 늦을 수 없습니다.', 'The start date cannot be later than the end date.')); return; }

        const inRange = function(log) {
            const ts = window._histParseKoDateTime(log && log.time);
            return ts !== null && ts >= fromTs && ts <= toTs;
        };

        const doDelete = function() {
            let removedCount = 0;
            scope.logs.forEach(function(slot) {
                const arr = slot.get();
                if (!arr || !arr.length) return;
                const before = arr.length;
                const kept = arr.filter(function(log) { return !inRange(log); });
                slot.set(kept);
                removedCount += before - kept.length;
            });
            if (pwEl) pwEl.value = '';
            if (scope.rerender) scope.rerender();
            say(removedCount + '건의 ' + scope.label + '을 삭제했습니다.');
        };

        const confirmMsg = window._t(fromStr + ' ~ ' + toStr + ' 구간의 ' + scope.label + '을 삭제하시겠습니까? (되돌릴 수 없습니다)', 'Delete ' + scope.label + ' from ' + fromStr + ' to ' + toStr + '? (cannot be undone)');
        if (window.bmConfirmModal) window.bmConfirmModal(confirmMsg, doDelete);
        else if (confirm(confirmMsg)) doDelete();
    };

    // ↓ 화면마다 붙어 있는 onclick 은 그대로 — 이름만 엔진으로 넘긴다.
    window.deleteHistoryByDateRange = function() { return window.deleteHistoryByScope('gantt'); };


    window.showHistoryModal = function() {
        let content = document.getElementById('history-content');
        if (!window.changeLogs || window.changeLogs.length === 0) {
            content.innerHTML = '<div style="padding:10px; color:#999;">' + window._t('수정 이력이 없습니다.', 'No change history.') + '</div>';
        } else {
            // 🐛 [2026-08-30 버그 수정] 원래 이 선언이 아래 템플릿 문자열 "안"에 들어가 있었다
            // (`<tr>` 다음 줄). 문자열 안이라 실제로 실행되지 않으므로 _hisEn은 선언된 적이 없고,
            // 바로 다음 줄의 ${_hisEn ? ...}에서 ReferenceError가 나서 — 변경 이력이 1건이라도
            // 있으면 Gantt "변경 이력 확인" 내용이 통째로 안 그려졌다(빈 이력일 때만 정상 동작).
            const _hisEn = window._currentLang === 'en';
            let html = `
                <table class="history-table">
                    <thead>
                        <tr>
                            <th style="width:13%;">${_hisEn ? 'Date/Time' : '변경 일시'}</th>
                            <th style="width:10%;">${_hisEn ? 'Editor' : '수정자'}</th>
                            <th style="width:8%;">${_hisEn ? 'No (Row)' : 'No (행)'}</th>
                            <th style="width:11%;">${_hisEn ? 'Changed Field' : '변경 항목'}</th>
                            <th style="width:21%;">${_hisEn ? 'Before (Old)' : '변경 전 (Old)'}</th>
                            <th style="width:21%;">${_hisEn ? 'After (New)' : '변경 후 (New)'}</th>
                            <th style="width:16%;">${_hisEn ? 'Reason' : '사유'}</th>
                        </tr>
                    </thead>
                    <tbody>
            `;
            let reversedLogs = [...window.changeLogs].reverse();
            reversedLogs.forEach(log => {
                html += `
                    <tr>
                        <td style="color:#6c757d; font-size:11px;">${log.time}</td>
                        <td style="font-weight:bold; color:#0056b3;">${escapeHtml(log.userName || (_hisEn ? "Unknown" : "알 수 없음"))}</td>
                        <td style="font-weight:bold;">${escapeHtml(log.rowName)}</td>
                        <td><span class="badge" style="background:#e7f1ff; color:#0056b3;">${escapeHtml(log.colName)}</span></td>
                        <td class="val-old">${escapeHtml(log.oldVal || "-")}</td>
                        <td class="val-new">${escapeHtml(log.newVal || "-")}</td>
                        <td style="color:#6c757d; font-size:11px;">${escapeHtml(log.reason || "-")}</td>
                    </tr>
                `;
            });
            html += '</tbody></table>';
            content.innerHTML = html;
        }
    };

    // 💡 [2026-11-04] #history-overlay 모달은 지웠다(같은 id를 쓰는 펼침 박스에 가려 열려도 동작
    //    할 수 없었고, 여는 코드도 없었다 — kortek_pm.html의 주석 참고). 이름만 남겨 두는 이유는
    //    예전 onclick이나 외부 호출이 남아 있어도 터지지 않게 하기 위함이다.
    window.closeHistoryModal = function(e) {
        const ov = document.getElementById('history-overlay');
        if (!ov) return;
        if (e && e.target !== ov) return;
        ov.style.display = 'none';
    };

    window.toggleRowActions = function(td, rowIndex) {
    let popup = document.getElementById('row-action-popup');
    if (!popup) {
        popup = document.createElement('div');
        popup.id = 'row-action-popup';
        popup.className = 'row-action-popup';
        popup.innerHTML = `
           <div style="display:grid; grid-template-columns:repeat(3,33px); grid-template-rows:repeat(2,33px) 28px; gap:4px; align-items:center; justify-items:center; user-select:none; -webkit-user-select:none;">

            <span id="rap-up"    class="rap-btn" title="위로 이동"><i class="ti ti-chevron-up"></i></span>
            <span id="rap-left"  class="rap-btn" title="WBS 레벨 올리기"><i class="ti ti-chevron-left"></i></span>
            <span id="rap-right" class="rap-btn" title="WBS 레벨 내리기"><i class="ti ti-chevron-right"></i></span>
            <span id="rap-dn"    class="rap-btn" title="아래로 이동"><i class="ti ti-chevron-down"></i></span>
            <span id="rap-add"   class="rap-btn rap-btn-add" title="행 추가"><i class="ti ti-plus"></i></span>
            <span id="rap-del"   class="rap-btn rap-btn-danger" title="행 삭제"><i class="ti ti-minus"></i></span>
            <span id="rap-group" class="rap-btn rap-btn-group" title="선택한 업무들을 새 상위 그룹으로 묶기 (2개 이상 선택 시)" style="grid-column: span 3; width:100%; height:28px; font-size:11px; font-weight:bold; gap:4px;"><i class="ti ti-folder-plus" style="font-size:14px;"></i>그룹으로 묶기</span>
            <!-- ✅ [2026-11-09] 선택한 행 일괄 완료 — 다중 선택은 이미 있었는데 상태만 못 바꿨다.
                 (실측: 리프 2,272행 중 '완료' 80행 = 3.5%. 한 행씩 드롭다운 여는 길밖에 없었다) -->
            <span id="rap-done" class="rap-btn" title="선택한 업무(하위 포함)를 '완료' 로 — 되돌리기는 Ctrl+Z · 상태 칸을 더블클릭해도 같습니다" style="grid-column: span 3; width:100%; height:28px; font-size:11px; font-weight:bold; gap:4px; color:#1f7a3d; white-space:nowrap;">✅ 선택한 행 완료로</span>
            <!-- 🎯 [2026-12-03 사용자 요청] 고른 행(그룹 행이면 그 아래 업무 전부)을 이슈 카드로 — 간트 구조는 안 바꾼다 -->
            <span id="rap-card" class="rap-btn" title="선택한 업무로 이슈 카드 만들기 · 기존 카드에 넣기 (그룹 행은 그 아래 업무 전부, 간트는 안 바뀜)" style="grid-column: span 3; width:100%; height:28px; font-size:11px; font-weight:bold; gap:4px;"><i class="ti ti-target"></i> 이슈 카드</span>

        </div>`;
        document.body.appendChild(popup);
        _makeFloatingPopupDraggable(popup);

        // 외부 클릭 시 닫기
        document.addEventListener('click', function(e) {
        if (!popup.contains(e.target) && !e.target.closest('.no-td')
            && !e.target.closest('#confirm-delete-modal')
            && !e.target.closest('#confirm-level0-modal')) {
            popup.style.display = 'none';
            window.clearRowHighlight();
        }
    });
    }

    // 현재 팝업이 같은 행이면 닫기
    if (popup.style.display === 'block' && popup.dataset.rowIndex === String(rowIndex)) {
        popup.style.display = 'none';
        window.clearRowHighlight();
        return;
    }

    popup.dataset.rowIndex = rowIndex;
    window.highlightRow(rowIndex);

    // 버튼 이벤트 재등록
    let actions = {
        'rap-up':    () => {
            if (window._selectedRows && window._selectedRows.size >= 2) { const ni = window.moveSelectedRows(-1); if (ni != null) rowIndex = ni; }
            else { const ni = window.moveRow(rowIndex, -1); if (ni != null) rowIndex = ni; window._selectedRows = new Set(); }
            popup.dataset.rowIndex = rowIndex; window.paintRowSelection(); window.highlightRow(rowIndex);
        },
        'rap-dn':    () => {
            if (window._selectedRows && window._selectedRows.size >= 2) { const ni = window.moveSelectedRows(+1); if (ni != null) rowIndex = ni; }
            else { const ni = window.moveRow(rowIndex, +1); if (ni != null) rowIndex = ni; window._selectedRows = new Set(); }
            popup.dataset.rowIndex = rowIndex; window.paintRowSelection(); window.highlightRow(rowIndex);
        },
        // 🐛 [2026-10-19] 이 'rap-del' 키가 이 객체 안에 **두 번** 있었다(여기 + 'rap-add' 뒤).
        //    JS 객체 리터럴은 뒤가 이기므로 **이 핸들러가 통째로 죽어 있었다**(커밋 훅의
        //    oxlint no-dupe-keys가 잡아냄). 뒤 버전에는 아래 _selectedRows 초기화가 없어서,
        //    단일 행을 삭제한 뒤 낡은 다중 선택 Set이 남았다. 이웃 'rap-up'/'rap-dn'은 단일
        //    행 분기에서 똑같이 초기화하므로, 일관된 이 버전만 남기고 뒤 중복을 지웠다.
        //    ⚠️ _selectedRows는 배열 인덱스가 아니라 **행 객체 참조 Set**이다(배경 재렌더로
        //       인덱스가 어긋나므로). 새 Set으로 비우는 것 외에 직접 조작하지 말 것.
        'rap-del':   () => {
            if (window._selectedRows && window._selectedRows.size >= 2) { window.deleteSelectedRows(); popup.style.display='none'; window.clearRowHighlight(); return; }
            window._selectedRows = new Set();
            window.deleteRow(rowIndex); setTimeout(() => { if(document.querySelector(`tr[data-row-index="${rowIndex}"]`)) { popup.dataset.rowIndex = rowIndex; window.highlightRow(rowIndex); } else { popup.style.display='none'; window.clearRowHighlight(); } }, 20);
        },
        'rap-left':  () => {
            if (window._selectedRows && window._selectedRows.size > 1) { window.changeSelectedRowsLevel(-1); }
            else { window.changeRowLevel(rowIndex, -1); }
            popup.dataset.rowIndex = rowIndex; window.paintRowSelection(); window.highlightRow(rowIndex);
        },
        'rap-right': () => {
            if (window._selectedRows && window._selectedRows.size > 1) { window.changeSelectedRowsLevel(+1); }
            else { window.changeRowLevel(rowIndex, +1); }
            popup.dataset.rowIndex = rowIndex; window.paintRowSelection(); window.highlightRow(rowIndex);
        },
        'rap-add':   () => { window.addRow(rowIndex); rowIndex++; popup.dataset.rowIndex = rowIndex; window.highlightRow(rowIndex); },
        // ✅ 선택이 없으면 **지금 이 행** 하나를 완료로(메뉴를 연 그 행이 뜻하는 바다).
        //    ⚠️ 되돌리기 지점은 `setSelectedRowsStatus` 가 **바꾼 뒤** 스스로 찍는다(js/04j 주석).
        'rap-done':  () => {
            const sel = window._selectedRows;
            if (sel && sel.size > 0) {
                window.setSelectedRowsStatus('완료');
            } else if (colIdx.status !== -1) {
                window._selectedRows = new Set([rowIndex]);
                window.setSelectedRowsStatus('완료');
                window._selectedRows = new Set();
                window.paintRowSelection();
            }
            popup.style.display = 'none';
            window.clearRowHighlight();
        },
        'rap-group': () => {
            const ok = window.groupSelectedRows && window.groupSelectedRows();
            if (ok) { popup.style.display = 'none'; window.clearRowHighlight(); }
        },
        // 🎯 메뉴를 연 이 행 + 그 뒤에 Shift/Ctrl 로 고른 행들 — 고르기 창은 js/88 이 띄운다.
        //    메뉴는 일반 클릭으로만 열려서, Ctrl 로만 더 고르면 선택 목록에 이 행이 빠져 있다.
        'rap-card': (e) => {
            if (!window.wbFromGanttRows) return;
            if (e) e.stopPropagation();   // 이 클릭이 '창 밖 클릭' 으로 닫히지 않게
            const sel = window._selectedRows;
            const idxs = [...new Set([rowIndex, ...(sel || [])])].sort((a, b) => a - b);
            popup.style.display = 'none';
            window.clearRowHighlight();
            window.wbFromGanttRows(idxs, { ev: e });
        },
    };
    Object.entries(actions).forEach(([id, fn]) => {
        let btn = document.getElementById(id);
        let newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);
        document.getElementById(id).addEventListener('click', fn);
    });

    // 📌 상하좌우+- 는 WBS(레벨/순서) 관련 기능이므로, No 셀이 아니라 같은 행의 WBS 셀 옆에 뜨도록 앵커
    const wbsCellForPopup = td.closest('tr') ? td.closest('tr').querySelector('.wbs-cell') : null;
    let rect = (wbsCellForPopup || td).getBoundingClientRect();
    popup.style.display = 'block';
    // 💡 [2026-09-14 신규] 키보드로 열었을 때(js/26-gantt-search.js의 _kbEnterCell)는 이 팝업을
    //    visibility:hidden으로 숨겨두는데(마우스용 버튼 UI 없이 셀 포커스 박스만으로 조작), 그
    //    상태가 남아있으면 나중에 "같은 행"을 마우스로 클릭해도 안 보이는 사고가 난다 — 여기서
    //    열릴 때마다 항상 보이는 상태로 재설정.
    popup.style.visibility = '';
    let popupW = popup.offsetWidth;
    let popupH = popup.offsetHeight;
    let top = rect.top + window.scrollY;
    // 💡 업무명 텍스트에 더 가깝게 — 버튼 크기(33px)의 2배만큼 기존 위치보다 왼쪽(안쪽)으로 당김
    const RAP_BTN_SIZE = 33;
    let left = rect.right + window.scrollX + 5 - (RAP_BTN_SIZE * 2);

    // 화면 밖으로 나가면 왼쪽에 표시
    if (left + popupW > window.innerWidth) left = rect.left + window.scrollX - popupW - 5;
    // 아래로 넘치면 위로 올림
    if (top + popupH > window.innerHeight + window.scrollY) top = rect.bottom + window.scrollY - popupH;

    popup.style.top = top + 'px';
    popup.style.left = left + 'px';
};

    window.addRow = function(index) {
        if (index <= 0) { alert(window._t("최상단 행에는 추가할 수 없습니다.", "Cannot add above the top row.")); return; }
        if (document.getElementById('calendar-popup')) document.getElementById('calendar-popup').style.display = 'none';
        
        let parentRow = globalData[index]; let newRow = new Array(globalData[0].length).fill("");
        newRow._level = parentRow._level; if (colIdx.status !== -1) newRow[colIdx.status] = parentRow[colIdx.status] || "진행";
        
        for(let i=0; i<globalData[0].length; i++) {
            if ([colIdx.no, colIdx.bogo, colIdx.start, colIdx.plan, colIdx.period, colIdx.dur1, colIdx.dur2, colIdx.dur3, colIdx.dur4, colIdx.chart, colIdx.content, colIdx.answer, colIdx.devStage, colIdx.taskType1, colIdx.taskType2, colIdx.taskType3, colIdx.taskType4].includes(i)) continue;
            newRow[i] = parentRow[i] || "";
        }

        newRow._origDev = ""; newRow._origT1 = ""; newRow._origT2 = ""; newRow._origT3 = ""; newRow._origT4 = "";
        let newTaskName = "새로운 업무";

        if (newRow._level === 0) newRow._origDev = newTaskName; else if (newRow._level === 1) newRow._origT1 = newTaskName; else if (newRow._level === 2) newRow._origT2 = newTaskName; else if (newRow._level === 3) newRow._origT3 = newTaskName; else if (newRow._level === 4) newRow._origT4 = newTaskName;
        
        newRow._explicitStartTs = null; newRow._explicitPlanTs = null; newRow._finalDuration = 1;
        if (colIdx.period !== -1) newRow[colIdx.period] = "1";
        if (newRow._level === 1 && colIdx.dur1 !== -1) newRow[colIdx.dur1] = "1";
        if (newRow._level === 2 && colIdx.dur2 !== -1) newRow[colIdx.dur2] = "1";
        if (newRow._level === 3 && colIdx.dur3 !== -1) newRow[colIdx.dur3] = "1";
        if (newRow._level === 4 && colIdx.dur4 !== -1) newRow[colIdx.dur4] = "1";

        globalData.splice(index + 1, 0, newRow); 
        logChange(index + 1, -1, "없음", "행 추가됨");
        window.recalculateSchedules();
    };

    window.changeRowLevel = function(index, direction) {
        if (document.getElementById('calendar-popup')) document.getElementById('calendar-popup').style.display = 'none';
        let row = globalData[index]; if (!row) return;

        let oldLevel = row._level;
        let newLevel = Math.max(0, Math.min(4, oldLevel + direction));
        if (newLevel === oldLevel) return;

        let taskTxt = "";
        if (oldLevel === 0) taskTxt = row._origDev; else if (oldLevel === 1) taskTxt = row._origT1; else if (oldLevel === 2) taskTxt = row._origT2; else if (oldLevel === 3) taskTxt = row._origT3; else if (oldLevel === 4) taskTxt = row._origT4;
        taskTxt = (taskTxt || "").toString().trim() || "새로운 업무";

        let processChange = function() {
            row._level = newLevel;
            row._origDev = ""; row._origT1 = ""; row._origT2 = ""; row._origT3 = ""; row._origT4 = "";
            if (newLevel === 0) row._origDev = taskTxt; else if (newLevel === 1) row._origT1 = taskTxt; else if (newLevel === 2) row._origT2 = taskTxt; else if (newLevel === 3) row._origT3 = taskTxt; else if (newLevel === 4) row._origT4 = taskTxt;
            
            let currentDur = row._finalDuration || 1;
            if (colIdx.dur1 !== -1) row[colIdx.dur1] = (newLevel === 1) ? currentDur.toString() : "";
            if (colIdx.dur2 !== -1) row[colIdx.dur2] = (newLevel === 2) ? currentDur.toString() : "";
            if (colIdx.dur3 !== -1) row[colIdx.dur3] = (newLevel === 3) ? currentDur.toString() : "";
            if (colIdx.dur4 !== -1) row[colIdx.dur4] = (newLevel === 4) ? currentDur.toString() : "";

            let levelLabels = ["대분류(0)", "소요1(1)", "소요2(2)", "소요3(3)", "소요4(4)"];
            logChange(index, -1, `계층 변경`, `${levelLabels[oldLevel]} → ${levelLabels[newLevel]}`);
            window.recalculateSchedules();
        };

        if (newLevel === 0 && oldLevel > 0) {
            let modal = document.getElementById('confirm-level0-modal');
            if (!modal) {
                modal = document.createElement('div'); modal.id = 'confirm-level0-modal';
                // 💡 [2026-09-06] 사용자 확인 후 "배경조작 허용"으로 결정 — 이 앱 표준 패턴(오버레이
                //    pointer-events:none, 박스만 pointer-events:all)으로 통일. 단, 이 확인창이 뜬
                //    동안 배경에서 같은 행이 삭제/이동되면 아래 "이동" 클릭이 옛 인덱스를 참조할 수
                //    있다는 점은 감수하기로 함(사용자 승인).
                modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:none;pointer-events:none;display:flex;align-items:center;justify-content:center;';
                modal.innerHTML = `
                    <div style="pointer-events:all;background:#fff;border-radius:10px;padding:28px 32px;min-width:320px;box-shadow:0 8px 32px rgba(0,0,0,0.18);text-align:center;">
                        <div style="font-size:20px;margin-bottom:8px;">⚠️ 최상위 레벨 이동</div>
                        <div style="font-size:14px;color:#495057;margin-bottom:20px;">해당 업무를 대분류(개발단계)로 이동하시겠습니까?<br><span style="color:#e03131;font-size:12px;">이동 시 기존 필터 기준이 변경될 수 있습니다.</span></div>
                        <div style="display:flex;gap:12px;justify-content:center;">
                            <button id="confirm-level0-ok" onmouseover="this.style.background='var(--ui-accent-line, #a3d9e0)'; this.style.borderColor='var(--ui-accent, #00707d)';" onmouseout="this.style.background='var(--ui-accent-bg, #e0f5f7)'; this.style.borderColor='var(--ui-accent-line, #a3d9e0)';" style="padding:9px 28px;background:var(--ui-accent-bg, #e0f5f7);color:var(--ui-accent, #00707d);border:1px solid var(--ui-accent-line, #a3d9e0);border-radius:7px;font-size:14px;font-weight:700;cursor:pointer;transition:background .15s, border-color .15s;">이동</button>
                            <button id="confirm-level0-cancel" onmouseover="this.style.background='#ced4da';" onmouseout="this.style.background='#dee2e6';" style="padding:9px 28px;background:#dee2e6;color:#333;border:none;border-radius:7px;font-size:14px;cursor:pointer;transition:background .15s;">취소</button>
                        </div></div>`;
                document.body.appendChild(modal);
            }
            modal.style.display = 'flex';
            // 💡 [2026-09-14 신규] 키보드 지원 — wbs-menu에서 ←(레벨 올리기)를 반복하다 대분류(0)에
            //    닿으면 이 확인창이 뜬다. js/26-gantt-search.js의 공통 확인모달 핸들러(_CONFIRM_MODALS)가
            //    ←/→(버튼 전환)·Enter(포커스된 버튼 실행)·Esc(취소)를 대신 처리하도록 모드 전환.
            var _rapPopupBg2 = document.getElementById('row-action-popup');
            if (_rapPopupBg2) _rapPopupBg2.style.display = 'none';
            if (window._ganttSetKbMode) window._ganttSetKbMode('confirm-level0');
            let okBtn = document.getElementById('confirm-level0-ok'); let cancelBtn = document.getElementById('confirm-level0-cancel');
            let newOk = okBtn.cloneNode(true); okBtn.parentNode.replaceChild(newOk, okBtn);
            let newCancel = cancelBtn.cloneNode(true); cancelBtn.parentNode.replaceChild(newCancel, cancelBtn);
            document.getElementById('confirm-level0-cancel').focus(); // 기본 포커스: 취소(안전)
            document.getElementById('confirm-level0-ok').addEventListener('click', function() {
                modal.style.display = 'none'; processChange();
                if (window._ganttSetKbMode) window._ganttSetKbMode(null);
                if (window._ganttReanchorRow) window._ganttReanchorRow(index); // 레벨만 바뀌고 위치는 그대로
            });
            document.getElementById('confirm-level0-cancel').addEventListener('click', function() {
                modal.style.display = 'none';
                if (window._ganttSetKbMode) window._ganttSetKbMode(null);
                if (window._ganttReanchorRow) window._ganttReanchorRow(index);
            });
        } else { processChange(); }
    };

    window.deleteRow = function(index) {
        if (document.getElementById('calendar-popup')) document.getElementById('calendar-popup').style.display = 'none';

        // ✅ [AI 학습 Phase 1] AI가 자동 등록한 업무면 오매칭/재배치 피드백 팝업 표시
        //    피드백 팝업이 직접 행 삭제까지 처리하므로 여기서 바로 return.
        if (globalData[index] && globalData[index]._aiRegistered && window._showAiDeleteFeedback) {
            window._showAiDeleteFeedback(index);
            return;
        }

        let tr = document.querySelector(`tr[data-row-index="${index}"]`); let rowName = index;
        if (tr) {
            let noTd = tr.querySelector('.no-td');
            if (noTd) {
                let span = noTd.querySelector('.row-num-span');
                rowName = span && span.textContent ? span.textContent.trim() : noTd.textContent.replace(/➕|➖|◀|▶/g, '').trim();
            }
        }

        let modal = document.getElementById('confirm-delete-modal');
        if (!modal) {
            modal = document.createElement('div'); modal.id = 'confirm-delete-modal';
            // 💡 [2026-09-06] 사용자 확인 후 "배경조작 허용"으로 결정(위 confirm-level0-modal과 동일 근거).
            modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:none;pointer-events:none;display:flex;align-items:center;justify-content:center;';
            modal.innerHTML = `
                <div style="pointer-events:all;background:#fff;border-radius:10px;padding:28px 32px;min-width:320px;box-shadow:0 8px 32px rgba(0,0,0,0.18);text-align:center;">
                    <div style="font-size:20px;margin-bottom:8px;">🗑️ 행 삭제</div>
                    <div id="confirm-delete-msg" style="font-size:14px;color:#495057;margin-bottom:20px;"></div>
                    <div style="display:flex;gap:12px;justify-content:center;">
                        <button id="confirm-delete-ok" onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';" style="padding:9px 28px;background:#fbe4e2;color:#b1432f;border:1px solid #eeb0ac;border-radius:7px;font-size:14px;font-weight:700;cursor:pointer;transition:background .15s, border-color .15s;">삭제</button>
                        <button id="confirm-delete-cancel" onmouseover="this.style.background='#ced4da';" onmouseout="this.style.background='#dee2e6';" style="padding:9px 28px;background:#dee2e6;color:#333;border:none;border-radius:7px;font-size:14px;cursor:pointer;transition:background .15s;">취소</button>
                    </div></div>`;
            document.body.appendChild(modal);
        }
        document.getElementById('confirm-delete-msg').textContent = `${rowName}번 행(업무)을 삭제하시겠습니까?`;
        modal.style.display = 'flex';

        // 💡 [2026-09-14 신규] 키보드 지원 — 이 모달이 떠있는 동안은 js/26-gantt-search.js의 전역
        //    셀 탐색 키 핸들러가 대신 ←/→(버튼 전환)·Enter(포커스된 버튼 실행)·Esc(취소)를 처리한다
        //    (window._ganttSetKbMode). 상하좌우+- 팝업이 배경에 열려있었다면(키보드로 '-'/Delete를
        //    눌러 여기로 온 경우) 같이 닫아 상태가 꼬이지 않게 한다.
        var _rapPopupBg = document.getElementById('row-action-popup');
        if (_rapPopupBg) _rapPopupBg.style.display = 'none';
        if (window._ganttSetKbMode) window._ganttSetKbMode('confirm-delete');

        let okBtn = document.getElementById('confirm-delete-ok'); let cancelBtn = document.getElementById('confirm-delete-cancel');
        let newOk = okBtn.cloneNode(true); okBtn.parentNode.replaceChild(newOk, okBtn);
        let newCancel = cancelBtn.cloneNode(true); cancelBtn.parentNode.replaceChild(newCancel, cancelBtn);
        // 기본 포커스는 "취소"(안전한 기본값) — Enter를 눌러도 곧바로 삭제되지 않는다.
        document.getElementById('confirm-delete-cancel').focus();
        document.getElementById('confirm-delete-ok').addEventListener('click', function() {
            modal.style.display = 'none'; let deleted = globalData.splice(index, 1); let taskName = "알 수 없는 업무";
            if (deleted[0]) {
                let l = deleted[0]._level; taskName = (l===0?deleted[0]._origDev:(l===1?deleted[0]._origT1:(l===2?deleted[0]._origT2:(l===3?deleted[0]._origT3:deleted[0]._origT4)))) || "빈 업무";
            }
            window.changeLogs.push({ time: new Date().toLocaleString('ko-KR'), userName: window.currentUserName || "비로그인", rowName: rowName, colName: "행 조작", rowNameIsIndex: (typeof rowName === 'number'), oldVal: taskName, newVal: "삭제됨" });
            window.recalculateSchedules();
            // 💡 삭제 확정 후 "이동 대기" 상태로 복귀 — 삭제된 자리엔 다음 행이 당겨오므로 같은
            //    인덱스(단, 마지막 행이었으면 그만큼 줄어든 마지막 인덱스)로 셀 포커스를 되돌린다.
            if (window._ganttSetKbMode) window._ganttSetKbMode(null);
            if (window._ganttReanchorRow) window._ganttReanchorRow(Math.min(index, globalData.length - 1));
        });
        document.getElementById('confirm-delete-cancel').addEventListener('click', function() {
            modal.style.display = 'none';
            // 💡 취소해도 "이동 대기" 상태로 복귀 — 삭제 안 됐으니 원래 그 행 그대로.
            if (window._ganttSetKbMode) window._ganttSetKbMode(null);
            if (window._ganttReanchorRow) window._ganttReanchorRow(index);
        });
    };

   window.moveRow = function(index, direction) {
        if (document.getElementById('calendar-popup')) document.getElementById('calendar-popup').style.display = 'none';
        window.getSelection().removeAllRanges();
        const rows = globalData;
        const cur = rows[index];
        if (!cur) return;
        const lvOf = (r) => (r && typeof r._level === 'number') ? r._level : 4;
        const L = lvOf(cur);
        let e = index;
        for (let j = index + 1; j < rows.length; j++) { if (lvOf(rows[j]) > L) e = j; else break; }
        let newStart;
        if (direction < 0) {
            if (index <= 1) return;
            let h = -1;
            for (let j = index - 1; j >= 1; j--) { const lv = lvOf(rows[j]); if (lv > L) continue; h = j; break; }
            if (h === -1) h = 1;
            const b = rows.splice(index, e - index + 1);
            rows.splice(h, 0, ...b);
            newStart = h;
        } else {
            if (e >= rows.length - 1) return;
            const nextStart = e + 1;
            const nl = lvOf(rows[nextStart]);
            let ne = nextStart;
            for (let j = nextStart + 1; j < rows.length; j++) { if (lvOf(rows[j]) > nl) ne = j; else break; }
            const nextLen = ne - nextStart + 1;
            const b = rows.splice(index, e - index + 1);
            rows.splice(index + nextLen, 0, ...b);
            newStart = index + nextLen;
        }
        logChange(index, -1, '행 이동', `${direction > 0 ? '아래' : '위'}로 이동 (하위 포함)`);

        // 🐛 [2026-09-08 버그수정] AI 문답이 "N칸 이동해줘"를 한 번에 여러 스텝(_aiAssistMoveRow, 아래
        //    window._aiBulkRowMove 참고)으로 처리할 때, 스텝마다 이 함수가 매번 recalculateSchedules()
        //    (전체 일정 재계산 + 다시 그리기)를 동기적으로 돌리면 최대 50번이 한 호출 스택 안에서 연달아
        //    실행되어 화면이 몇 초간 "먹통"처럼 멈춰 보이는 문제가 있었다 — bulk 이동 중에는 매 스텝의
        //    재계산을 건너뛰고, 다 옮긴 뒤 딱 한 번만 재계산하도록 호출부(_aiAssistMoveRow)에 위임한다.
        //    (마우스로 한 칸씩 누르는 평소 사용에는 영향 없음 — 그때는 이 플래그가 항상 false)
        if (window._aiBulkRowMove) return newStart;

        // 🔧 연속 이동 감지 debounce — 500ms 이내 재클릭이 감지되면 "연속 이동 중"으로 판정.
        //    recalculateSchedules 내부의 토스트를 억제하고, 연속이 끝난 후 한 번만 표시한다.
        //    첫 클릭은 빠르게 토스트가 표시되고, 이후 연속 클릭 구간은 마지막에 한 번만 표시됨.
        const _now = Date.now();
        const _isRapid = window._lastRowMoveTime && (_now - window._lastRowMoveTime < 500);
        window._lastRowMoveTime = _now;
        if (_isRapid) {
            // 연속 이동 중: 토스트 억제 플래그 유지 + debounce 타이머 리셋
            window._rowMoving = true;
            clearTimeout(window._rowMoveToastTimer);
            window._rowMoveToastTimer = setTimeout(function() {
                window._rowMoving = false;
                if (window.showToast) window.showToast(window._currentLang === 'en' ? "✅ Schedule updated." : "✅ 일정이 업데이트 되었습니다.");
            }, 500);
        } else {
            // 첫 이동 또는 간격이 충분히 벌어진 이동: 토스트 억제 없이 즉시 표시
            window._rowMoving = false;
            clearTimeout(window._rowMoveToastTimer);
            window._rowMoveToastTimer = null;
        }

        window.recalculateSchedules();
        return newStart;
    };

    // 🖱️ [2026-10-28 신규, 사용자 요청] 업무 행을 마우스로 끌어다 순서 바꾸기 — 1차 범위는 **같은
    //    WBS 레벨 안에서만**(다른 레벨로 끌어다 놓는 재부모화는 다음 단계로 분리). moveRow/
    //    moveSelectedRows의 "블록(행+하위 전부) 통째 추출 → 재삽입" 패턴을 그대로 재사용하되,
    //    ±1칸이 아니라 마우스로 놓은 자리까지 한 번에 계산한다.
    //    ⚠️ 이벤트는 renderTable()이 매번 행을 통째로 새로 그리기 전에 한 번만, document에
    //    위임(delegation)한다 — 행마다 리스너를 달면 다시 그릴 때마다 또 달아줘야 하는데, 네이티브
    //    드래그는 draggable 엘리먼트(.row-drag-handle, js/04j No.열)에서 시작된 dragstart가 그대로
    //    버블링되므로 위임이 문제없이 동작한다. 이미 있는 pin(📌)/WBS 토글 화살표와 같은 "작은 전용
    //    손잡이" 원칙(히트존을 셀 전체가 아니라 좁게 잡아 글자수정/선택 등 기존 동작과 안 겹치게).
    (function() {
        let _dragSrcIndices = null;   // 드래그 시작 시점 소스 행 인덱스(선택된 행 여러 개 포함 가능)
        let _dragLevel = null;        // 드래그 중인 블록의 레벨 — 같은 레벨만 유효한 드롭 대상
        let _lastOverTr = null, _lastOverCls = null; // 불필요한 classList 재계산 방지

        const _lvOf = (r) => (r && typeof r._level === 'number') ? r._level : 4;

        function _clearDropHighlight() {
            if (_lastOverTr) _lastOverTr.classList.remove('gantt-drop-before', 'gantt-drop-after', 'gantt-drop-invalid');
            _lastOverTr = null; _lastOverCls = null;
        }
        // moveSelectedRows와 동일한 "선택 행 + 각자의 하위 전부" 확장
        function _expandBlocks(indices) {
            const rows = globalData; const expanded = new Set();
            indices.forEach(function(idx) {
                const L = _lvOf(rows[idx]); expanded.add(idx);
                for (let j = idx + 1; j < rows.length; j++) { if (_lvOf(rows[j]) > L) expanded.add(j); else break; }
            });
            return Array.from(expanded).sort((a, b) => a - b);
        }
        // target 위치에서 draggedLevel과 같은 레벨의 경계(조상/자기 자신)를 찾는다. target이 더
        // 깊으면(하위 항목 위에 드롭) 그 조상까지 거슬러 올라가고, 더 얕으면(상위 그룹 위) 무효(null).
        function _findAnchor(targetIdx, draggedLevel) {
            const rows = globalData; let anchor = targetIdx;
            while (anchor > 0 && _lvOf(rows[anchor]) > draggedLevel) anchor--;
            if (_lvOf(rows[anchor]) !== draggedLevel) return null;
            let anchorEnd = anchor;
            for (let j = anchor + 1; j < rows.length; j++) { if (_lvOf(rows[j]) > draggedLevel) anchorEnd = j; else break; }
            return { anchor: anchor, anchorEnd: anchorEnd };
        }
        // 🐛 [2026-10-28 버그 수정 3차, 실사용 제보 "그래도 느림 / 직접 해봤어?"] 네이티브 HTML5
        //    드래그(dragstart/dragover/drop)를 완전히 버리고 마우스 이벤트(mousedown/mousemove/
        //    mouseup)로 직접 구현한다. 1·2차 수정(rAF 스로틀, 같은 행이면 재계산 생략)은 전부
        //    JS 핸들러 쪽만 고친 것이었는데, 네이티브 드래그는 그 핸들러 바깥에서 **브라우저 자체가**
        //    드래그 고스트 이미지 생성·커서 합성 등을 계속 돌린다 — 이건 JS에서 전혀 손댈 수 없는
        //    비용이라 1·2차 수정으로는 원천적으로 못 줄였다(합성 DragEvent로 시뮬레이션한 이전 검증은
        //    이 비용 자체가 빠진 반쪽짜리 테스트였음 — 실제 브라우저 드래그를 직접 켜본 적이 없었다).
        //    마우스 이벤트는 순수하게 이 코드가 전부 제어하므로 그런 숨은 비용이 없다.
        let _pendingSrcIdx = null, _dragActive = false, _downX = 0, _downY = 0;
        const DRAG_THRESHOLD = 4; // px — 손잡이를 살짝 누르기만 해도 드래그가 시작되는 것 방지

        function _beginDrag(idx) {
            const sel = window._selectedRows;
            const srcIndices = (sel && sel.size >= 2 && sel.has(idx)) ? Array.from(sel) : [idx];
            const expanded = _expandBlocks(srcIndices);
            const level = _lvOf(globalData[expanded[0]]);
            // 선택된 행들이 서로 다른 레벨이면(예: L1과 L3을 같이 선택) 드래그는 포기 — 어느 레벨 기준
            // 으로 맞춰야 할지 애매해서 1차 범위(같은 레벨만) 밖. 기존 화살표 버튼은 그대로 쓸 수 있음.
            const sameLevel = srcIndices.every((i) => _lvOf(globalData[i]) === level);
            if (!sameLevel) {
                if (window.showToast) window.showToast(window._t(
                    '⚠️ 서로 다른 레벨이 섞여 있으면 드래그 이동을 지원하지 않습니다 — 화살표 버튼을 이용해주세요.',
                    '⚠️ Drag reorder is not supported when the selection mixes levels — use the move buttons instead.'
                ), 'warning');
                return false;
            }
            _dragSrcIndices = expanded; _dragLevel = level;
            document.body.classList.add('gantt-row-drag-active'); // 커서·텍스트선택 차단(styles.css)
            _dragSrcIndices.forEach(function(i) {
                const r = document.querySelector('#table-body tr[data-row-index="' + i + '"]');
                if (r) r.classList.add('gantt-row-dragging');
            });
            return true;
        }

        function _endDrag(doMove, finalTr, finalClientY) {
            document.body.classList.remove('gantt-row-drag-active');
            if (_dragSrcIndices) {
                _dragSrcIndices.forEach(function(i) {
                    const r = document.querySelector('#table-body tr[data-row-index="' + i + '"]');
                    if (r) r.classList.remove('gantt-row-dragging');
                });
            }
            _clearDropHighlight();
            const srcIndices = _dragSrcIndices, draggedLevel = _dragLevel;
            _dragSrcIndices = null; _dragLevel = null;

            if (!doMove || !finalTr) return;
            const idx = parseInt(finalTr.dataset.rowIndex, 10);
            if (isNaN(idx)) return;
            const rect = finalTr.getBoundingClientRect(); // 끝에 1회만 — 핫패스 아님
            const before = (finalClientY - rect.top) < rect.height / 2;
            const anchorInfo = _findAnchor(idx, draggedLevel);
            if (!anchorInfo) return; // 유효하지 않은 자리 — 아무 것도 안 함
            const moved = window._dragReorderRows(srcIndices, anchorInfo, before);
            if (moved) window.recalculateSchedules();
        }

        // 1·2차 수정에서 확인된 핵심 — 레이아웃 읽기(getBoundingClientRect)는 **커서가 가리키는
        // 행이 바뀔 때만** 하고, requestAnimationFrame으로 초당 최대 60번까지만 처리한다. 이번엔
        // 네이티브 드래그 자체의 숨은 비용이 없으니 이 두 가지만으로 충분히 가벼워야 정상이다.
        let _rafPending = false, _pendingY = 0, _pendingTarget = null;
        function _processMoveFrame() {
            _rafPending = false;
            if (!_dragSrcIndices || !_pendingTarget) return;
            const tr = _pendingTarget.closest ? _pendingTarget.closest('tr[data-row-index]') : null;
            if (!tr) { _clearDropHighlight(); return; }
            if (tr === _lastOverTr) return; // 같은 행 안 — 레이아웃 재계산·DOM 쓰기 자체를 건너뜀
            const idx = parseInt(tr.dataset.rowIndex, 10);
            if (isNaN(idx)) { _clearDropHighlight(); return; }

            const rect = tr.getBoundingClientRect(); // 이 행에 처음 들어온 프레임에서만 1회
            const before = (_pendingY - rect.top) < rect.height / 2;
            const anchorInfo = _findAnchor(idx, _dragLevel);
            const cls = anchorInfo ? (before ? 'gantt-drop-before' : 'gantt-drop-after') : 'gantt-drop-invalid';
            _clearDropHighlight();
            tr.classList.add(cls);
            _lastOverTr = tr; _lastOverCls = cls;
        }

        document.addEventListener('mousedown', function(ev) {
            if (ev.button !== 0) return; // 좌클릭만
            const handle = ev.target.closest && ev.target.closest('.row-drag-handle');
            if (!handle) return;
            const tr = handle.closest('tr[data-row-index]');
            const idx = tr ? parseInt(tr.dataset.rowIndex, 10) : NaN;
            if (isNaN(idx) || !globalData[idx]) return;
            ev.preventDefault(); // 텍스트 선택 등 기본 동작 방지
            _pendingSrcIdx = idx; _downX = ev.clientX; _downY = ev.clientY; _dragActive = false;
        });

        document.addEventListener('mousemove', function(ev) {
            if (_pendingSrcIdx === null) return;
            if (!_dragActive) {
                if (Math.abs(ev.clientX - _downX) < DRAG_THRESHOLD && Math.abs(ev.clientY - _downY) < DRAG_THRESHOLD) return;
                _dragActive = _beginDrag(_pendingSrcIdx);
                if (!_dragActive) { _pendingSrcIdx = null; return; }
            }
            _pendingY = ev.clientY; _pendingTarget = ev.target;
            if (_rafPending) return;
            _rafPending = true;
            requestAnimationFrame(_processMoveFrame);
        });

        document.addEventListener('mouseup', function(ev) {
            if (_pendingSrcIdx === null) return;
            if (_dragActive) {
                const tr = ev.target && ev.target.closest ? ev.target.closest('tr[data-row-index]') : null;
                _endDrag(true, tr, ev.clientY);
            }
            _pendingSrcIdx = null; _dragActive = false;
        });
    })();

    // 실제 재배치 수행 — 추출한 블록(들)을 anchor(같은 레벨) 앞/뒤로 재삽입. moveSelectedRows와 같은
    // "추출 → 인덱스 보정 → 재삽입" 패턴이지만, 목표가 ±1이 아니라 드롭한 임의의 anchor라는 점만 다름.
    window._dragReorderRows = function(selIdx, anchorInfo, before) {
        const rows = globalData;
        let insertAt = before ? anchorInfo.anchor : anchorInfo.anchorEnd + 1;

        // 제자리 드롭(이동 없음) 감지 — selIdx가 연속 구간이고 insertAt이 그 구간의 시작/끝과 같으면
        // 실제로는 아무것도 안 바뀐다. 분산된 다중 선택(비연속)은 이 지름길을 안 타고 아래 일반 로직으로.
        const isContiguous = selIdx.every((v, k) => k === 0 || v === selIdx[k - 1] + 1);
        if (isContiguous && (insertAt === selIdx[0] || insertAt === selIdx[selIdx.length - 1] + 1)) return false;

        const picked = selIdx.map((i) => rows[i]);
        for (let k = selIdx.length - 1; k >= 0; k--) rows.splice(selIdx[k], 1);
        insertAt -= selIdx.filter((i) => i < insertAt).length;
        rows.splice(insertAt, 0, ...picked);

        if (window._selectedRows && window._selectedRows.size >= 2) {
            const newSel = new Set();
            for (let k = 0; k < picked.length; k++) newSel.add(insertAt + k);
            window._selectedRows = newSel;
            if (window.paintRowSelection) window.paintRowSelection();
        }
        logChange(insertAt, -1, '행 이동', (selIdx.length > 1 ? `${selIdx.length}개 ` : '') + '드래그로 위치 이동(하위 포함)');
        return true;
    };

    // ─── 시작일 기준 정렬 (WBS 계층 유지) ──────────────────────────
    // 🐛 [2026-09-13 버그수정] "하위 그룹(T1~T3 등, 자식이 있는 행)이 있으면 날짜순 정렬이 안 먹힌다"는
    //    제보 — 원인은 그룹행의 _calcStartTs가 "그 그룹 안 실제 업무들 중 가장 이른 날짜"가 아니라,
    //    자식이 있는 행은 절대 Forced로 고정되지 않고(04d-core-app-gantt-core.js applyDatesToRow 참고)
    //    매번 "이전 형제가 끝난 자리"를 그대로 이어받는 값이었다는 것 — 즉 정렬 실행 "이전" 배열 순서가
    //    낳은 결과값을 다시 정렬 기준으로 쓰는 셈이라, 그룹행 기준 정렬은 사실상 아무 정보도 없는
    //    순환 참조였다(리프 업무 — 자식 없는 행 — 는 대부분 메일분석 시 _startForced로 고정되어 자기
    //    실제 날짜를 갖고 있어서 문제가 덜 드러났음). 이제 자식이 있는 행은 "그 하위에 실제로 존재하는
    //    가장 이른 날짜"를 재귀적으로 구해 그것을 정렬 기준으로 쓴다.
    window.sortRowsByStartDate = function() {
        if (!globalData || globalData.length <= 2) { alert(window._t('정렬할 데이터가 없습니다.', 'No data to sort.')); return; }

        // 🔒 [2026-10-27, 실사용 제보 대응] "날짜는 그대로 두고 순서만 정리"라는 안내와 달리, 아직
        //    "🔓 자동" 모드인(한 번도 고정된 적 없거나 사람이 일부러 자동으로 돌려둔) 리프 행은 이 뒤
        //    recalculateSchedules()에서 "바로 앞 형제가 끝난 다음날"로 다시 사슬 계산되는데, 정렬이
        //    그 "바로 앞 형제"를 바꿔버려 화면에 보이던 날짜가 실제로 밀리는 게 실측으로 확인됐다.
        //    정렬 직전에 지금 화면에 보이는 계산값을 그대로 셀에 적어 넣고 고정시켜서, 재계산이
        //    돌아도 전과 똑같은 날짜가 나오게 만든다 — "순서만 바뀌고 날짜는 안 바뀐다"를 말 그대로
        //    지키게 하는 조치. (이후 그 행을 수동으로 다시 "🔓 자동"으로 돌리면 평소처럼 사슬 계산된다.)
        let _wasFrozenCount = 0;
        for (let i = 1; i < globalData.length; i++) {
            const row = globalData[i]; if (!row) continue;
            const lv = (typeof row._level === 'number') ? row._level : 4;
            const next = globalData[i + 1];
            const isLeaf = !(next && (typeof next._level === 'number' ? next._level : 4) > lv);
            if (!isLeaf || (row._startForced && row._planForced) || typeof row._calcStartTs !== 'number') continue;
            if (colIdx.start !== -1) row[colIdx.start] = formatTsToYMD(row._calcStartTs);
            if (colIdx.plan !== -1 && typeof row._calcPlanTs === 'number') row[colIdx.plan] = formatTsToYMD(row._calcPlanTs);
            row._startForced = true; row._planForced = true;
            _wasFrozenCount++;
        }

        const header = globalData[0];
        const rows   = globalData.slice(1);

        // 정렬 키: 계산된 시작일(_calcStartTs). 날짜 없는 행은 맨 뒤로.
        const startTs = (row) => (row && typeof row._calcStartTs === 'number') ? row._calcStartTs : Infinity;

        // 1) _level 기반 트리 구성 (부모 = 바로 위의 더 낮은 레벨 행)
        const roots = [];
        const stack = [];
        for (const row of rows) {
            const node = { row, children: [] };
            const lv = (typeof row._level === 'number') ? row._level : 4;
            while (stack.length && stack[stack.length - 1].level >= lv) stack.pop();
            if (stack.length === 0) roots.push(node);
            else stack[stack.length - 1].node.children.push(node);
            stack.push({ node, level: lv });
        }

        // 💡 리프(자식 없음) 노드는 자기 자신의 _calcStartTs를 그대로 쓰고, 그룹(자식 있음) 노드는
        //    하위 전체에서 가장 이른 날짜를 재귀적으로 구해서 쓴다 — 그룹행 자신의 _calcStartTs(=이전
        //    정렬 결과의 부산물)는 더 이상 정렬 기준으로 쓰지 않는다. 같은 서브트리를 여러 번 훑지
        //    않도록 노드에 결과를 캐싱(_sortKey)한다.
        const effectiveTs = (node) => {
            if (node._sortKey !== undefined) return node._sortKey;
            let key;
            if (!node.children.length) {
                key = startTs(node.row);
            } else {
                key = Infinity;
                for (const c of node.children) { const t = effectiveTs(c); if (t < key) key = t; }
                if (key === Infinity) key = startTs(node.row); // 자식도 전부 날짜 없으면 자기 값으로 폴백
            }
            node._sortKey = key;
            return key;
        };

        // 2) 형제끼리 시작일 오름차순 정렬 (재귀)
        const sortNodes = (nodes) => {
            nodes.sort((a, b) => effectiveTs(a) - effectiveTs(b));
            for (const n of nodes) sortNodes(n.children);
        };
        sortNodes(roots);

        // 3) 평탄화하여 globalData 재구성
        const out = [];
        const flatten = (nodes) => { for (const n of nodes) { out.push(n.row); flatten(n.children); } };
        flatten(roots);

        globalData = [header, ...out];
        logChange(0, -1, '날짜 정렬', '시작일 기준 정렬' + (_wasFrozenCount ? ` (자동 모드 ${_wasFrozenCount}건 고정)` : ''));
        window.recalculateSchedules();
        if (_wasFrozenCount && window.showToast) {
            const _en = window._currentLang === 'en';
            window.showToast(_en
                ? `📌 Fixed ${_wasFrozenCount} auto-mode task date(s) in place so the reorder wouldn't shift them.`
                : `📌 정렬로 날짜가 밀리지 않도록 자동 모드 업무 ${_wasFrozenCount}건의 날짜를 고정했습니다.`, 'info');
        }
    };

    // ─── 🔀 [부분 정렬] 지정한 인덱스 구간(fromIdx~toIdx)만 시작일 기준으로 재정렬 ───
    //     "선택 구간 재계산" 직후, 영향받은 구간만 순서를 정리할 때 사용. 구간 밖은 절대 건드리지 않음.
    window._sortSubRangeByStartDate = function(fromIdx, toIdx) {
        if (!globalData || fromIdx == null || toIdx == null || fromIdx > toIdx) return;
        fromIdx = Math.max(1, fromIdx); toIdx = Math.min(globalData.length - 1, toIdx);
        if (fromIdx > toIdx) return;

        const slice = globalData.slice(fromIdx, toIdx + 1);
        const startTs = (row) => (row && typeof row._calcStartTs === 'number') ? row._calcStartTs : Infinity;

        const roots = [];
        const stack = [];
        for (const row of slice) {
            const node = { row, children: [] };
            const lv = (typeof row._level === 'number') ? row._level : 4;
            while (stack.length && stack[stack.length - 1].level >= lv) stack.pop();
            if (stack.length === 0) roots.push(node);
            else stack[stack.length - 1].node.children.push(node);
            stack.push({ node, level: lv });
        }
        // 💡 [2026-09-13] 위 window.sortRowsByStartDate와 동일한 이유로, 자식이 있는 행은 자기
        //    _calcStartTs(=이전 순서의 부산물) 대신 하위에서 가장 이른 실제 날짜로 정렬한다.
        const effectiveTs = (node) => {
            if (node._sortKey !== undefined) return node._sortKey;
            let key;
            if (!node.children.length) {
                key = startTs(node.row);
            } else {
                key = Infinity;
                for (const c of node.children) { const t = effectiveTs(c); if (t < key) key = t; }
                if (key === Infinity) key = startTs(node.row);
            }
            node._sortKey = key;
            return key;
        };
        const sortNodes = (nodes) => {
            nodes.sort((a, b) => effectiveTs(a) - effectiveTs(b));
            for (const n of nodes) sortNodes(n.children);
        };
        sortNodes(roots);

        const out = [];
        const flatten = (nodes) => { for (const n of nodes) { out.push(n.row); flatten(n.children); } };
        flatten(roots);

        for (let i = 0; i < out.length; i++) globalData[fromIdx + i] = out[i];
    };

    window.currentCalendarTarget = null; window.currentCalendarTs = null; window.currentViewYear = null; window.currentViewMonth = null; window.currentCalendarRow = null; window.currentCalendarCol = null;

    window.showCalendar = function(btn, ts, rowIndex, colIndex) {
        window.currentCalendarTarget = btn; window.currentCalendarTs = Number(ts); window.currentCalendarRow = rowIndex; window.currentCalendarCol = colIndex;
        // 💡 통합 캘린더 — 이전에 열려있던 다른 모드(메일분석/범용 input)의 잔여 플래그를 항상 초기화
        window.currentCalendarMailField = null;
        window.currentCalendarGenericInput = null;
        let d = new Date(window.currentCalendarTs);
        window.currentViewYear = d.getFullYear(); window.currentViewMonth = d.getMonth();
        window.calendarFixedPos = null; renderCalendar(false);
    };

    // 💡 업무 추가(직접입력/파일첨부/메일서버) AI분석 결과의 시작일·완료일 달력 진입점
    //    selectDateFromCalendar()의 currentCalendarMailField 분기와 짝을 이루는 함수
    window.showMailCalendar = function(el, ts, fieldKey) {
        window.showCalendar(el, ts, null, null);
        window.currentCalendarMailField = fieldKey; // showCalendar가 초기화한 뒤 다시 지정
    };

    // 💡 [통합 캘린더] 앱 전체의 <input type="date"> 필드를 이 하나의 팝업으로 통일
    //    input에 readonly를 걸고(네이티브 달력 차단) 클릭 시 이 함수를 호출하도록 연결하면
    //    선택한 날짜가 자동으로 그 input의 value에 채워지고 change/input 이벤트도 함께 발생함
    window.showGenericCalendar = function(inputEl) {
        if (!inputEl) return;
        let ts = inputEl.value ? new Date(inputEl.value).getTime() : Date.now();
        if (isNaN(ts)) ts = Date.now();
        window.showCalendar(inputEl, ts, null, null);
        window.currentCalendarGenericInput = inputEl; // showCalendar가 초기화한 뒤 다시 지정
    };

    // 💡 [2026-08-30 신규] Summary 마일스톤 날짜칸을 기본 readonly(한 번 클릭 = 달력 팝업)로 바꾸면서,
    // "직접 타이핑도 하고 싶을 때"를 위해 더블클릭하면 잠깐 readonly를 풀고 포커스를 준다 — 입력을
    // 끝내고 포커스를 벗어나면(blur) 다시 readonly로 돌아가 항상 "클릭=달력"이 기본 동작이 되게 한다.
    window._msEnableDirectEdit = function(el) {
        if (!el) return;
        el.removeAttribute('readonly');
        el.focus();
        el.select();
        const reReadonly = function() {
            el.setAttribute('readonly', 'readonly');
            el.removeEventListener('blur', reReadonly);
        };
        el.addEventListener('blur', reReadonly);
    };

    // 💡 [2026-08-30 신규] 개발기간(일) 자동 계산 — 계획/실적 각각 "기획Start ~ PRA" 사이 날짜 차이를
    // 계산해서 표 오른쪽 열에 보여준다. 이전엔 사용자가 숫자를 직접 타이핑했는데, 이미 표에 있는
    // 날짜로부터 계산 가능한 값을 또 손으로 넣게 하면 표와 어긋날 위험(오차/깜빡함)이 있어 자동 계산으로 전환.
    window._sumDevDaysBetween = function(startStr, endStr) {
        if (!startStr || !endStr) return null;
        const s = new Date(startStr), e = new Date(endStr);
        if (isNaN(s.getTime()) || isNaN(e.getTime())) return null;
        const days = Math.round((e.getTime() - s.getTime()) / 86400000);
        return days >= 0 ? days : null;
    };
    window._sumDevDaysUnitLabels = {
        day:   { ko: '소요(일)',   en: 'Days' },
        week:  { ko: '소요(주)',   en: 'Weeks' },
        month: { ko: '소요(개월)', en: 'Months' }
    };
    window._sumDevDaysUnit = (function() {
        try { return localStorage.getItem('gantt_sum_devdays_unit') || 'day'; } catch (e) { return 'day'; }
    })();
    // 💡 개월은 달력상 "몇 월 며칠"까지 정확히 세지 않고, 이해하기 쉬운 근사치(1개월=30일)로 단순 환산한다
    //    — 대략적인 개발기간 감을 잡는 용도라 정밀한 캘린더 개월 계산까지는 필요 없다고 판단.
    window._sumFormatDevDays = function(days) {
        if (days === null || days === undefined) return '-';
        const _en = window._currentLang === 'en';
        const unit = window._sumDevDaysUnit;
        if (unit === 'week') return Math.round(days / 7) + (_en ? 'w' : '주');
        if (unit === 'month') return Math.round(days / 30) + (_en ? 'mo' : '개월');
        return days + (_en ? 'd' : '일');
    };
    window.sumToggleDevDaysUnit = function(ev) {
        if (ev) ev.stopPropagation();
        const order = ['day', 'week', 'month'];
        const idx = order.indexOf(window._sumDevDaysUnit);
        window._sumDevDaysUnit = order[(idx + 1) % order.length];
        try { localStorage.setItem('gantt_sum_devdays_unit', window._sumDevDaysUnit); } catch (e) {}
        window.sumRecalcDevDays();
    };
    window.sumRecalcDevDays = function() {
        const labelEl = document.getElementById('sum-devdays-unit-label');
        if (labelEl) {
            const _en = window._currentLang === 'en';
            const lbl = window._sumDevDaysUnitLabels[window._sumDevDaysUnit] || window._sumDevDaysUnitLabels.day;
            labelEl.textContent = (_en ? lbl.en : lbl.ko) + ' 🔄';
        }
        const planStart = document.querySelector('#sum-milestone-body [data-stage="기획Start"][data-field="date"]');
        const planEnd = document.querySelector('#sum-milestone-body [data-stage="PRA"][data-field="date"]');
        const actualStart = document.querySelector('#sum-milestone-body-actual [data-stage="기획Start"][data-field="actualDate"]');
        const actualEnd = document.querySelector('#sum-milestone-body-actual [data-stage="PRA"][data-field="actualDate"]');
        const planDays = window._sumDevDaysBetween(planStart && planStart.value, planEnd && planEnd.value);
        const actualDays = window._sumDevDaysBetween(actualStart && actualStart.value, actualEnd && actualEnd.value);
        const planTd = document.getElementById('sum-devdays-plan');
        const actualTd = document.getElementById('sum-devdays-actual');
        if (planTd) planTd.textContent = window._sumFormatDevDays(planDays);
        if (actualTd) actualTd.textContent = window._sumFormatDevDays(actualDays);
    };
    // 💡 계획/실적 날짜칸 18개 중 어느 것을 고치든(달력 선택 = input 이벤트 발생, 더블클릭 직접입력 모두
    // 포함) 한 곳에서 감시해서 다시 계산 — 18곳에 각각 이벤트를 붙이는 대신 이벤트 위임으로 한 번에 처리.
    document.addEventListener('input', function(e) {
        if (e.target && e.target.closest && e.target.closest('#sum-milestone-body, #sum-milestone-body-actual')) {
            window.sumRecalcDevDays();
        }
    });

    window.changeCalendarMonth = function(e, deltaMonth, deltaYear) {
        if (e) e.stopPropagation();
        let d = new Date(window.currentViewYear + deltaYear, window.currentViewMonth + deltaMonth, 1);
        window.currentViewYear = d.getFullYear(); window.currentViewMonth = d.getMonth();
        renderCalendar(true);
    };

   window.selectDateFromCalendar = function(y, m, d) {
        let str = y + "-" + String(m+1).padStart(2, '0') + "-" + String(d).padStart(2, '0');

        // ✅ [통합 캘린더] 범용 input 모드인 경우 — 그 input에 값만 채우고 change/input 이벤트 발생
        if (window.currentCalendarGenericInput) {
            const el = window.currentCalendarGenericInput;
            window.currentCalendarGenericInput = null;
            el.value = str;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            document.getElementById('calendar-popup').style.display = 'none';
            var _calOvlG = document.getElementById('calendar-bg-overlay'); if (_calOvlG) _calOvlG.remove();
            return;
        }

        // ✅ 메일 분석 팝업창용 달력인 경우 (중요 수정)
        if (window.currentCalendarMailField) {
            const fieldKey = window.currentCalendarMailField;
            window._mailAnalyzedResult[fieldKey] = str;
            window.currentCalendarMailField = null;

            const spanEl = document.getElementById(`mail-date-${fieldKey}`);
            if (spanEl) spanEl.innerHTML = `<span style="color:#0056b3; font-weight:bold;">${str}</span>`;

            const warnEl = spanEl ? spanEl.closest('td') : null;
            if (warnEl) {
                const warnDiv = warnEl.querySelector('div[style*="e67e22"]');
                if (warnDiv) warnDiv.remove();
            }

            // 시작일 선택 시 완료일 자동 설정 (시작일 + 3일)
            if (fieldKey === '시작일') {
                const planDate = new Date(new Date(str).getTime() + 1 * 24 * 60 * 60 * 1000);
                const planStr = planDate.getFullYear() + '-' + String(planDate.getMonth()+1).padStart(2,'0') + '-' + String(planDate.getDate()).padStart(2,'0');
                window._mailAnalyzedResult['완료일'] = planStr;
                const planSpan = document.getElementById('mail-date-완료일');
                if (planSpan) planSpan.innerHTML = `<span style="color:#0056b3; font-weight:bold;">${planStr}</span>`;
            }

            document.getElementById('calendar-popup').style.display = 'none';
            var _calOvl = document.getElementById('calendar-bg-overlay'); if (_calOvl) _calOvl.remove();
            window.autoSetInsertPosition(str);
            return;
        }
    
        if (window.currentCalendarRow !== undefined && window.currentCalendarCol !== undefined && window.currentCalendarRow !== null) {
            let r = window.currentCalendarRow; let c = window.currentCalendarCol;
            let selectedTs = new Date(y, m, d).setHours(0,0,0,0);

            let oldVal = globalData[r][c] || "";
            logChange(r, c, oldVal, str);
            globalData[r][c] = str;
            if (c === colIdx.start) {
                globalData[r]._startForced = true; globalData[r]._planForced = false;
                if (colIdx.plan !== -1) {
                    // 💡 완료일을 무조건 비우면 기간 정보가 없는 행은 완료일=시작일로 붕괴됨.
                    //    변경 전 소요일(근무일 기준)을 구해서 새 시작일에 그대로 이어붙여 완료일도 같이 밀리게 함.
                    const oldStartTs = globalData[r]._calcStartTs; const oldPlanTs = globalData[r]._calcPlanTs;
                    const oldDur = (oldStartTs && oldPlanTs) ? countWorkingDays(oldStartTs, oldPlanTs) : 0;
                    if (oldDur > 0) {
                        const newPlanTs = addWorkingDays(selectedTs, oldDur - 1);
                        const pd = new Date(newPlanTs);
                        globalData[r][colIdx.plan] = pd.getFullYear() + '-' + String(pd.getMonth()+1).padStart(2,'0') + '-' + String(pd.getDate()).padStart(2,'0');
                    } else {
                        globalData[r][colIdx.plan] = ""; // 💡 소요일 정보가 아예 없던 행(신규 행 등)은 기존처럼 자동계산에 맡김
                    }
                }
            }
            if (c === colIdx.plan)  { globalData[r]._planForced = true; globalData[r]._startForced = false; if (colIdx.dur1 !== -1) globalData[r][colIdx.dur1] = ""; if (colIdx.dur2 !== -1) globalData[r][colIdx.dur2] = ""; if (colIdx.dur3 !== -1) globalData[r][colIdx.dur3] = ""; if (colIdx.dur4 !== -1) globalData[r][colIdx.dur4] = ""; if (colIdx.period !== -1) globalData[r][colIdx.period] = ""; }

            document.getElementById('calendar-popup').style.display = 'none';
            var _calOvl = document.getElementById('calendar-bg-overlay'); if (_calOvl) _calOvl.remove();
            window.recalculateSchedules();
        }
    };

    window.renderCalendar = function(keepPos) {
        let popup = document.getElementById('calendar-popup');
        if (!popup) { popup = document.createElement('div'); popup.id = 'calendar-popup'; popup.className = 'calendar-popup'; document.body.appendChild(popup); }

        let year = window.currentViewYear; let month = window.currentViewMonth;
        let targetDate = new Date(window.currentCalendarTs);
        let targetY = targetDate.getFullYear(); let targetM = targetDate.getMonth(); let targetD = targetDate.getDate();

        let firstDay = new Date(year, month, 1).getDay(); let daysInMonth = new Date(year, month + 1, 0).getDate(); let prevDays = new Date(year, month, 0).getDate();

        let html = `
            <div class="cal-header">
                <div><span class="cal-nav" onclick="changeCalendarMonth(event, 0, -1)" title="이전 년도">⏪</span><span class="cal-nav" onclick="changeCalendarMonth(event, -1, 0)" title="이전 달">◀</span></div>
                <span style="margin: 0 10px;">${year}년 ${month + 1}월</span>
                <div style="display:flex; align-items:center;"><span class="cal-nav" onclick="changeCalendarMonth(event, 1, 0)" title="다음 달">▶</span><span class="cal-nav" onclick="changeCalendarMonth(event, 0, 1)" title="다음 년도">⏩</span><span class="cal-close" onclick="event.stopPropagation(); document.getElementById('calendar-popup').style.display='none'; var o=document.getElementById('calendar-bg-overlay'); if(o) o.remove();" title="닫기">✖</span></div>
            </div>
            <div class="cal-grid"><div class="cal-day" style="color:#e03131;">일</div><div class="cal-day">월</div><div class="cal-day">화</div><div class="cal-day">수</div><div class="cal-day">목</div><div class="cal-day">금</div><div class="cal-day" style="color:#0056b3;">토</div>
        `;

        let cellCount = 0;
        for (let i = firstDay - 1; i >= 0; i--) { html += `<div class="cal-date dim">${prevDays - i}</div>`; cellCount++; }
        for (let i = 1; i <= daysInMonth; i++) {
            let isTarget = (year === targetY && month === targetM && i === targetD) ? 'active' : '';
            let isSunday = (cellCount % 7 === 0) ? 'color:#e03131;' : ''; let isSaturday = (cellCount % 7 === 6) ? 'color:#0056b3;' : '';
            // 💡 [통합 캘린더] 공휴일 표시 — 평일이어도 공휴일이면 일요일과 같은 빨간색 + 아래 점(●) 표시
            let dateStr = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(i).padStart(2, '0');
            let isHol = (window.isHoliday && window.isHoliday(dateStr));
            let holStyle = isHol ? 'color:#e03131;' : '';
            let holDot = isHol ? '<span style="display:block; font-size:8px; line-height:1; margin-top:1px;">●</span>' : '';
            html += `<div class="cal-date ${isTarget}" style="${isTarget ? '' : (holStyle || isSunday + isSaturday)}" onclick="selectDateFromCalendar(${year}, ${month}, ${i})" title="${isHol ? '공휴일' : ''}">${i}${holDot}</div>`;
            cellCount++;
        }
        let nextDay = 1; while (cellCount % 7 !== 0) { html += `<div class="cal-date dim">${nextDay++}</div>`; cellCount++; } html += `</div>`;

        popup.innerHTML = html; popup.style.display = 'block';

        // 배경 클릭 시 달력 닫기 — 오버레이 방식
        let calOvl = document.getElementById('calendar-bg-overlay');
        if (!calOvl) {
            calOvl = document.createElement('div');
            calOvl.id = 'calendar-bg-overlay';
            calOvl.style.cssText = 'position:fixed; inset:0; z-index:999999; background:transparent; cursor:default;';
            calOvl.addEventListener('click', function() {
                popup.style.display = 'none';
                calOvl.remove();
            });
            document.body.appendChild(calOvl);
        }
        // popup은 오버레이 위에 떠야 함
        popup.style.zIndex = '1000000';

        if (!keepPos && window.currentCalendarTarget) {
            let rect = window.currentCalendarTarget.getBoundingClientRect();
            popup.style.top = '0px'; popup.style.left = '0px'; 
            let popupH = popup.offsetHeight; let topPos = rect.bottom + window.scrollY + 5;
            if (rect.bottom + popupH + 15 > window.innerHeight) topPos = Math.max(window.scrollY + 5, rect.top + window.scrollY - popupH - 5);
            let leftPos = Math.min(rect.left + window.scrollX, window.innerWidth - popup.offsetWidth - 20);
            window.calendarFixedPos = { top: topPos, left: leftPos };
        }
        if (window.calendarFixedPos) { popup.style.top  = window.calendarFixedPos.top  + 'px'; popup.style.left = window.calendarFixedPos.left + 'px'; }
    };

    // 💡 [버그 수정] 달력을 "여는" click과 "바깥 클릭이라 닫는" 이 리스너가 같은 이벤트 버블링 한 번에
    //    같이 실행됐다. showGenericCalendar(input)로 여는 경우(input의 onclick → 통합 캘린더 오픈)
    //    이 click 이벤트가 그대로 document까지 버블링되는데, 그 트리거였던 input 자신은 .date-clickable
    //    클래스가 없어(그건 메인 Gantt 표 셀 전용) "바깥 클릭"으로 오인되어 열리자마자 곧바로 닫혔다 —
    //    즉 팝업이 화면에 그려지기도 전에 block→none으로 바뀌어 "달력이 아예 안 뜨는" 것처럼 보였다.
    //    (Summary 마일스톤 날짜칸뿐 아니라 히스토리 삭제범위·공휴일 등록 등 showGenericCalendar를 쓰는
    //    모든 기존 필드가 똑같이 영향받고 있었음 — 재현 테스트로 확인)
    //    지금 막 이 팝업을 연 그 input(currentCalendarGenericInput) 클릭은 "바깥 클릭"에서 제외한다.
    document.addEventListener('click', function(e) {
        const popup = document.getElementById('calendar-popup');
        if (popup && popup.style.display === 'block') {
            // 💡 트리거가 input 자신인 경우(showGenericCalendar(this))뿐 아니라, Summary 마일스톤 날짜칸의
            //    "📅 아이콘"처럼 별도 요소를 눌러 여는 경우도 있다 — 그 아이콘(.ms-cal-btn) 클릭도 함께 제외.
            const isCalendarTriggerInput = window.currentCalendarGenericInput && e.target === window.currentCalendarGenericInput;
            const isCalendarTriggerIcon = e.target.closest && e.target.closest('.ms-cal-btn');
            if (!popup.contains(e.target) && !e.target.closest('.date-clickable') && !isCalendarTriggerInput && !isCalendarTriggerIcon) popup.style.display = 'none';
        }
        if (!e.target.closest('.no-td')) document.querySelectorAll('.row-actions.show').forEach(el => el.classList.remove('show'));
    });

    function escapeHtml(unsafe) { if (!unsafe) return ""; return unsafe.toString().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;"); }

    // 💡 [2026-08-27] boldBrackets 매개변수 추가 — "업무 상세내용"만 [대괄호] Bold 처리를 끄기 위함.
    //    기본값 true로 기존 호출부(답변/기타 텍스트/번역 결과 등)는 전부 그대로 동작함.
    function linkifyAndEscape(text, boldBrackets) {
        if (boldBrackets === undefined) boldBrackets = true;
        if (!text) return ""; let safeText = escapeHtml(text);
        const emailPattern = /([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9._-]+)/gim; safeText = safeText.replace(emailPattern, '<a href="mailto:$1" style="color:var(--ui-accent, #00707d); text-decoration:underline;">$1</a>');
        const urlPattern = /(\b(https?|ftp):\/\/[-A-Z0-9+&@#\/%?=~_|!:,.;]*[-A-Z0-9+&@#\/%=~_|])/gim; safeText = safeText.replace(urlPattern, '<a href="$1" target="_blank" style="text-decoration: none; display: inline-block; margin-left: 2px; font-size:11px;" title="$1">⬇️</a>');
        const pseudoUrlPattern = /(^|[^\/a-zA-Z0-9])(www\.[\S]+(\b|$))/gim; safeText = safeText.replace(pseudoUrlPattern, '$1<a href="http://$2" target="_blank" style="text-decoration: none; display: inline-block; margin-left: 2px; font-size:11px;" title="$2">⬇️</a>');
        safeText = safeText.replace(/\r/g, '');
        safeText = safeText.replace(/(\n[ \t]*){2,}/g, '\n'); // 💡 줄바꿈 사이의 공백까지 포함하여 압축
        // ✅ [추가할 코드] 2칸 이상 연속된 공백(스페이스)을 1칸으로 압축
        safeText = safeText.replace(/ {2,}/g, ' ');
        // ✅ [대괄호 단어] Bold 처리 (boldBrackets=false면 건너뜀)
        if (boldBrackets) safeText = safeText.replace(/(\[[^\]]+\])/g, '<b>$1</b>');
        return safeText.replace(/\n/g, '<br>');
    }  // ← 이 닫는 괄호가 빠져있음

    function injectMailRawBtn(html, row, rowIndex) {
        // 💡 [2026-08-28 버그 수정] 예전엔 `if (!row._mailRaw) return html;`로 함수 맨 앞에서 막아서,
        //    _mailRaw가 안 남은(원문 백업 이전에 등록됐거나 어떤 이유로 유실된) 과거 메일분석 업무는
        //    "AI 분석 날짜로 복원" 버튼까지 통째로 안 보였다 — "항상 노출하기로 했다"던 지난 수정이 이
        //    가드 때문에 실제로는 과거 업무에 적용이 안 되고 있었음. "원문 보기"는 원문 자체가 없으면
        //    보여줄 게 없어 _mailRaw가 있을 때만 노출하되, "AI 분석 날짜로 복원"은 _mailRaw 없이도
        //    _aiOrigStart/_aiOrigPlan 백업이나 상세내용에서 추출한 날짜만으로 동작 가능하므로 그 중
        //    하나라도 있으면 노출한다.
        const hasMailRaw = !!row._mailRaw;
        const canRestoreDate = !!(row._aiOrigStart || row._aiOrigPlan || window._extractAiOrigStartFromContent(row));
        if (!hasMailRaw && !canRestoreDate) return html;

        const _en = window._currentLang === 'en';
        let btn = '';
        if (hasMailRaw) {
            btn += `<button class="detail-inline-action-btn" onclick="window.showGanttMailRaw(${rowIndex}); event.stopPropagation();" style="font-size:11px; padding:2px 8px; margin-left:6px; background:#e7f3ff; color:#1971c2; border:1px solid #a5c8f0; border-radius:5px; cursor:pointer; vertical-align:middle;">📧 ${_en ? 'View Mail Source' : '원문 보기'}</button>`;
        }
        if (canRestoreDate) {
            // 💡 [2026-08-24 신규] 백업(_aiOrigStart/_aiOrigPlan)이 없으면 window.restoreAiTaskDate()가
            //    "상세내용" 첫 줄에 항상 같이 적히는 [업무유형][발신자→수신자] YYYY-MM-DD 형식에서
            //    시작일을 추출해 대신 복원한다(완료일은 이 형식에 없어 과거 업무는 복원 대상 제외).
            //    (Ctrl/Shift+클릭 시 다중 선택된 행 전부 일괄 복원 — window.restoreAiTaskDate 참고)
            btn += `<button class="detail-inline-action-btn" onclick="window.restoreAiTaskDate(${rowIndex}, event); event.stopPropagation();" title="${_en ? 'Restore to the start/end date AI originally extracted from the mail (falls back to the date embedded in the detail text for older tasks without a backup). Ctrl/Shift+click to apply to all currently selected rows.' : '시작일/완료일을 메일 분석 당시 AI가 뽑았던 원본 날짜로 되돌립니다 (백업이 없는 과거 업무는 상세내용에 적힌 날짜에서 시작일만 추출해 복원). Ctrl(⌘) 또는 Shift를 누른 채 클릭하면 지금 선택된 행 전부에 한 번에 적용됩니다.'}" style="font-size:11px; padding:2px 8px; margin-left:${hasMailRaw ? '4' : '6'}px; background:#fff3e0; color:#b85c00; border:1px solid #ffcc80; border-radius:5px; cursor:pointer; vertical-align:middle;">📅 ${_en ? 'Restore AI Date' : 'AI 분석 날짜로 복원'}</button>`;
        }
        if (!btn) return html;

        // 💡 [2026-08-27 버그 수정] "업무 상세내용"의 [대괄호] Bold 처리를 껐더니(linkifyAndEscape의
        //    boldBrackets=false) [출처]가 더 이상 <b>[출처]</b>로 안 나와서, <b> 태그를 필수로 찾던 이
        //    정규식이 매치를 못 해 버튼이 통째로 안 그려지고 있었다. <b> 요구조건은 제거했고, 그마저도
        //    [출처] 자체가 없는(더 옛날 형식) 콘텐츠는 정규식이 아예 매치 안 되어 조용히 무시됐었으므로,
        //    그 경우엔 그냥 맨 끝에 버튼을 붙인다(위치만 다를 뿐 항상 노출은 보장).
        if (/\[출처\]/.test(html)) {
            return html.replace(/(\[출처\](?:<\/b>)?[\s\S]*?)(<br>|$)/, function(m, p1, p2) { return p1 + btn + p2; });
        }
        return html + btn;
    }

    // ⚡ [2026-12-02 메일 자동 배치 멈춤] 일정 계산이 행마다 이 함수를 두 번 부르고, 메일 배치는 메일 한 건마다 그 프로젝트 행
    //    1,100개를 다시 계산한다 — 저장 막은 브라우저 실측으로 계산 시간의 절반이 여기(날짜 객체 만들기)였다. 같은 칸 글자는
    //    같은 답이므로 글자 → 결과를 기억한다. 답이 '오늘'에 기대는 경우(연도 없는 MM/DD, 2010년 이전 → 올해)가 있어
    //    **자정이 지나면 통째로 버린다**. 돌려줄 땐 새 객체(부르는 쪽이 고쳐도 남이 안 본다).
    var _pdvMemo = new Map(), _pdvUntil = 0;
    function parseDateValue(value) {
        if (value === "" || value === null || value === undefined) return null;
        if (typeof value !== 'string' && typeof value !== 'number') return null;
        const now = Date.now();
        if (now >= _pdvUntil) { _pdvMemo = new Map(); const n = new Date(now); _pdvUntil = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime(); }
        const key = typeof value === 'number' ? 'n' + value : value;
        let hit = _pdvMemo.get(key);
        if (hit === undefined) {
            const r = parseDateValueNow(value);
            hit = r ? r.ts : null;
            if (_pdvMemo.size >= 50000) _pdvMemo.clear();
            _pdvMemo.set(key, hit);
        }
        return hit === null ? null : { ts: hit };
    }
    function parseDateValueNow(value) {
        let y, m, d;
        if (typeof value === 'number') {
            const date = new Date((value - 25569) * 86400 * 1000); y = date.getUTCFullYear(); m = date.getUTCMonth(); d = date.getUTCDate();
        } else if (typeof value === 'string') {
            let str = value.trim(); let matchMMDD = str.match(/^(\d{1,2})[-/.](\d{1,2})$/);
            if (matchMMDD) { y = new Date().getFullYear(); m = parseInt(matchMMDD[1], 10) - 1; d = parseInt(matchMMDD[2], 10); } 
            else {
                let match = str.match(/^(\d{2,4})[-/.](\d{1,2})[-/.](\d{1,2})/);
                if (match) { y = parseInt(match[1], 10); if (y < 100) y += 2000; m = parseInt(match[2], 10) - 1; d = parseInt(match[3], 10); } else return null;
            }
        } else return null;
        if (y < 2010) y = new Date().getFullYear(); if (y < 2000 || y > 2100) return null; 
        let dt = new Date(y, m, d); dt.setHours(0,0,0,0); return { ts: dt.getTime() };
    }

    function formatTableDate(ts) {
        if (!ts) return ""; let d = new Date(ts); if (isNaN(d.getTime())) return "";
        const mmdd = String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0');
        // 💡 연도 표시가 없으면 연말~연초에 걸친 일정에서 어느 날짜가 더 빠른지 헷갈림 —
        //    작은 글씨(2자리 연도)로 옆에 붙여서 표는 여전히 빽빽하지 않게 유지
        const yy = String(d.getFullYear()).slice(-2);
        return mmdd + `<span style="font-size:9px; color:#999; margin-left:1px;">'${yy}</span>`;
    }

    function formatTsToYMD(ts) {
        if (!ts) return ""; let d = new Date(ts);
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, '0') + "-" + String(d.getDate()).padStart(2, '0');
    }

    function getDurationDays(val) {
        if (val === undefined || val === null || val.toString().trim() === '') return null;
        let match = val.toString().trim().match(/^(\d+)(일|days)?$/i);
        if (match) { let days = parseInt(match[1], 10); if (days < 10000) return days; } return null;
    }

    function checkStrikeThrough(worksheet, r, c) {
        try {
            if (c === -1 || c === undefined) return false;
            let cellAddress = XLSX.utils.encode_cell({r: r, c: c}); let cell = worksheet[cellAddress];
            if (!cell) return false;
            if (cell.s && cell.s.font && cell.s.font.strike) return true;
            if (cell.r && Array.isArray(cell.r) && cell.r.some(run => run.s && run.s.strike)) return true;
            if (cell.h && typeof cell.h === 'string' && (cell.h.includes('<s') || cell.h.includes('strike') || cell.h.includes('line-through'))) return true;
        } catch (e) { } return false;
    }

    // 💡 [버그 수정] 헤더로 "전체 펼치기"를 켜둔 상태인지 재렌더링을 넘나들며 기억하는 플래그.
    //    renderTable()이 매번 여기 값을 보고 펼침 class를 다시 적용한다(위 renderTable 참고).
    window._allDetailExpanded = false;

    // 💡 [2026-08-24 재도입] 개별 셀 클릭 = 그 셀만 접기/펼치기, 헤더 클릭 = 전체 접기/펼치기(기준 재정립).
    //    예전 버전(제거 전)의 진짜 문제는 "개별 클릭 자체"가 아니라 두 가지였다:
    //    ① 셀을 하나 클릭하면 이전에 펼쳐져 있던 "다른" 셀들이 전부 자동으로 접혔음(한 번에 하나만
    //       펼침 유지) — 여러 행을 나란히 펼쳐두고 비교하고 싶을 때 불편했다.
    //    ② 개별 클릭이 window._allDetailExpanded(전체 펼치기 플래그)를 무조건 false로 되돌려서,
    //       "전체 펼치기"를 켜둔 상태에서 셀 하나만 눌러도 다른 모든 행이 통째로 접혀버렸다.
    //    이번엔 개별 토글이 "그 셀 하나만" 건드리고 다른 셀·전체 플래그는 전혀 손대지 않는다 —
    //    헤더와 개별 셀은 완전히 독립된 두 개의 스위치. 추가로, 텍스트를 드래그해서 선택하려던
    //    클릭(=드래그 후 선택 영역이 남아있는 클릭)은 토글에서 제외해 "읽으려고 클릭했는데 접힌다"는
    //    구버전의 원래 불편함도 같이 없앤다.
    window.toggleDetailExpand = function(td, event, rowIndex, cellIndex) {
        if (event) event.stopPropagation();
        // 💡 [2026-08-24 버그 수정] 위 stopPropagation 때문에 document의 "바깥 클릭 시 팝업 닫기"
        //    리스너(toggleRowActions 안)가 이 클릭을 못 보게 됨 — 그래서 WBS 상하좌우+- 팝업을 열어둔
        //    채로 상세내용 셀을 클릭하면 팝업이 안 닫히는 사고가 있었다(재도입 때 이 처리가 누락됨).
        //    여기서 직접 닫아줘서 다른 곳 클릭했을 때와 동일하게 동작하도록 한다.
        const wbsPopup = document.getElementById('row-action-popup');
        if (wbsPopup && wbsPopup.style.display !== 'none') { wbsPopup.style.display = 'none'; window.clearRowHighlight(); }
        const sel = window.getSelection();
        if (sel && sel.toString().length > 0 && td.contains(sel.anchorNode)) return; // 텍스트 선택 중이면 펼치기/접기 토글은 생략
        const nowExpanded = td.classList.toggle('detail-td-expanded');
        // 💡 [2026-08-25 버그 수정] 개별 셀 펼침은 DOM class에만 있어서, WBS 상하좌우+-(행 이동/레벨
        //    변경/추가/삭제)가 recalculateSchedules()→renderTable()로 tbody를 통째로 새로 그릴 때마다
        //    사라졌다("전체 펼치기"만 window._allDetailExpanded로 재렌더링에도 살아남았음). 행 객체
        //    (globalData[rowIndex])에도 같이 저장해서, 재렌더링 후에도 이 셀은 계속 펼쳐진 채로 나오게 한다.
        if (typeof globalData !== 'undefined' && globalData[rowIndex]) {
            const row = globalData[rowIndex];
            row._expandedDetailCols = row._expandedDetailCols || {};
            if (nowExpanded) row._expandedDetailCols[cellIndex] = true; else delete row._expandedDetailCols[cellIndex];
        }
    };
    // 상세내용 헤더 클릭 — 전체 펼치기/접기 토글 (개별 셀 상태와 무관하게 항상 "전부"를 한 방향으로 맞춤)
    window.toggleAllDetailExpand = function(th, event) {
        if (event) event.stopPropagation();
        const allDetail = document.querySelectorAll('td.detail-td');
        const arrow = document.getElementById('detail-th-arrow');
        if (window._allDetailExpanded) {
            allDetail.forEach(el => el.classList.remove('detail-td-expanded'));
            if (arrow) arrow.textContent = '▼';
            window._allDetailExpanded = false;
            // 💡 "전체 접기"는 개별로 펼쳐뒀던 셀의 기억(row._expandedDetailCols)도 같이 지운다 —
            //    안 지우면 다른 행을 이동시키는 등 다음 재렌더링 때 그 셀들만 도로 펼쳐져서 혼란스러움.
            if (typeof globalData !== 'undefined') globalData.forEach(function(r) { if (r) r._expandedDetailCols = {}; });
        } else {
            allDetail.forEach(el => el.classList.add('detail-td-expanded'));
            if (arrow) arrow.textContent = '▲';
            window._allDetailExpanded = true;
        }
    };

    window.makeEditable = function(td) {
        if(td.getAttribute('contenteditable') === 'true') return;
        // 💡 [2026-08-24] 편집 시작 전 "개별 클릭으로 이미 펼쳐둔 상태였는지"를 기억해둔다 — 안 그러면
        //    편집 끝나고 blurCell에서 무조건 접어버려서, 일부러 펼쳐놓고 고치던 칸이 편집 후 도로 접혀버림.
        td.dataset._wasExpanded = td.classList.contains('detail-td-expanded') ? '1' : '0';
        td.classList.add('detail-td-expanded'); // 💡 편집 중엔 접혀서 잘리지 않도록 자동으로 펼침
        td.dataset.displayHtml = td.innerHTML; td.setAttribute('contenteditable', 'true');
        let raw = td.getAttribute('data-raw'); if (raw) td.innerText = decodeURIComponent(raw); else td.innerText = "";
        td.focus(); let range = document.createRange(); let sel = window.getSelection(); range.selectNodeContents(td); sel.removeAllRanges(); sel.addRange(range);

        // ⌨️ Enter = 편집 완료(저장), Shift+Enter = 줄바꿈 삽입
        td.onkeydown = function(ev) {
            if (ev.key === 'Enter') {
                if (ev.shiftKey) {
                    ev.preventDefault();
                    document.execCommand('insertText', false, '\n');
                } else {
                    ev.preventDefault();
                    td.blur();
                }
            }
        };
    };

    window.blurCell = function(td, rowIndex, colIndex) {
        td.removeAttribute('contenteditable');
        // 💡 편집 종료 시 기본 높이로 복귀 — 단, "전체 펼치기" 모드 중이었거나(_allDetailExpanded),
        //    편집 시작 전에 이미 개별 클릭으로 펼쳐둔 칸이었다면(_wasExpanded) 접지 않고 그대로 유지.
        if (!window._allDetailExpanded && td.dataset._wasExpanded !== '1') td.classList.remove('detail-td-expanded');
        delete td.dataset._wasExpanded;
        let newText = td.innerText.trim(); let rawAttr = td.getAttribute('data-raw'); let oldText = rawAttr ? decodeURIComponent(rawAttr).trim() : "";
        
        if (newText !== oldText) {
            logChange(rowIndex, colIndex, oldText, newText); globalData[rowIndex][colIndex] = newText; let row = globalData[rowIndex];
            
            if (colIndex === colIdx.devStage) row._origDev = newText;
            if (colIndex === colIdx.taskType1) row._origT1 = newText;
            if (colIndex === colIdx.taskType2) row._origT2 = newText;
            if (colIndex === colIdx.taskType3) row._origT3 = newText;
            if (colIndex === colIdx.taskType4) row._origT4 = newText;
            // 💡 단일 "개발업무(WBS)" 열 모드: 레벨로 어느 필드를 수정한 것인지 판단
            if (colIndex === colIdx.wbs && colIdx.devStage === -1) {
                if (row._level === 0) row._origDev = newText;
                else if (row._level === 1) row._origT1 = newText;
                else if (row._level === 2) row._origT2 = newText;
                else if (row._level === 3) row._origT3 = newText;
                else row._origT4 = newText;
            }
            
            if (colIndex === colIdx.plan) {
                if (colIdx.period !== -1) globalData[rowIndex][colIdx.period] = "";
                if (colIdx.dur1 !== -1) globalData[rowIndex][colIdx.dur1] = "";
                if (colIdx.dur2 !== -1) globalData[rowIndex][colIdx.dur2] = "";
                if (colIdx.dur3 !== -1) globalData[rowIndex][colIdx.dur3] = "";
                if (colIdx.dur4 !== -1) globalData[rowIndex][colIdx.dur4] = "";
                globalData[rowIndex]._planForced = true; globalData[rowIndex]._startForced = false; 
            }
            if (colIndex === colIdx.start) {
                globalData[rowIndex]._startForced = true; globalData[rowIndex]._planForced = false;
                if (colIdx.plan !== -1) globalData[rowIndex][colIdx.plan] = "";
            }
            if (colIndex === colIdx.period || colIndex === colIdx.dur1 || colIndex === colIdx.dur2 || colIndex === colIdx.dur3 || colIndex === colIdx.dur4) {
                globalData[rowIndex]._planForced = false; if (colIdx.plan !== -1) globalData[rowIndex][colIdx.plan] = "";
                // 💡 편집한 칸이 실제로 반영되도록, 같은 행의 다른 레벨별 숨겨진 소요일 칸(dur1~4)도 함께 비움
                //    (레벨별 dur 칸이 화면의 period 칸보다 우선순위가 높아 남아있으면 편집이 무시됨)
                if (colIdx.dur1 !== -1 && colIndex !== colIdx.dur1) globalData[rowIndex][colIdx.dur1] = "";
                if (colIdx.dur2 !== -1 && colIndex !== colIdx.dur2) globalData[rowIndex][colIdx.dur2] = "";
                if (colIdx.dur3 !== -1 && colIndex !== colIdx.dur3) globalData[rowIndex][colIdx.dur3] = "";
                if (colIdx.dur4 !== -1 && colIndex !== colIdx.dur4) globalData[rowIndex][colIdx.dur4] = "";
            }

            td.setAttribute('data-raw', encodeURIComponent(newText));
            
            if ([colIdx.start, colIdx.plan, colIdx.period, colIdx.dur1, colIdx.dur2, colIdx.dur3, colIdx.dur4, colIdx.devStage, colIdx.taskType1, colIdx.taskType2, colIdx.taskType3, colIdx.taskType4, colIdx.wbs].includes(colIndex)) {
                window.recalculateSchedules();
            } else { renderTable(globalData); applyFilters(); window.pushUndoSnapshot(); }
        } else { td.innerHTML = td.dataset.displayHtml || oldText; }
   };  // ← blurCell 끝

    window.updateStatus = function(select, rowIndex, colIndex) {
        const newVal = select.value;
        const oldVal = decodeURIComponent(select.closest('td').getAttribute('data-raw') || '');
        if (newVal !== oldVal) {
            // 💡 [2026-10-28 버그 수정, "상태 설정 느림" 실사용 신고] renderTable() 전체 재생성(최대
            //    1000행) 대신 실제로 바뀐 행(클릭한 행 + 하위)만 패치 — js/04j _patchStatusRowDom 참고.
            const affected = window.applyStatusToChildren(rowIndex, colIndex, newVal); // 하위 행도 함께 변경
            affected.forEach(i => window._patchStatusRowDom(i));
            applyFilters();
            window.pushUndoSnapshot();
        }
    };

