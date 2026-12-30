// [분리됨] 원본: js/15-mail-attachment-tab.js 의 1429~3071행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 메일 서버 탭 기능 1/2
// =========================================================
// 🌐 메일 서버 탭 기능
// =========================================================

const MS_SERVER_URL = 'http://127.0.0.1:5000';
window._msResults   = [];
window._msCurrentIdx = -1;

// 🆕 [2026-11-02, 사용자 제보 "IMAP 안 쓰고 POP3 쓰는데?"] 이 계정은 IMAP을 아예 안 쓰기로
//    되어 있는데도 매번 IMAP 인증을 먼저 시도했다 — 거부 문구가 백엔드의 권한거부 목록
//    (permission/denied/...)에 없는 변형으로 오면 그대로 "계정/비밀번호를 확인해주세요" 오류
//    토스트가 떴다. 알람 설정의 "POP3만 사용" 체크를 켜두면 IMAP 시도 자체를 건너뛴다.
window._msShouldForcePop3 = function() {
    try { return !!((window.loadAlarmSettings ? window.loadAlarmSettings() : {}).smtp || {}).forcePop3; }
    catch (e) { return false; }
};

// 🔽 필터 조건 접기/펴기 — 자주 안 쓰는 영역이라 기본 접힘(2026-10-07)
window.toggleMsFilter = function() {
    const body = document.getElementById('ms-filter-body');
    const arrow = document.getElementById('ms-filter-arrow');
    if (!body || !arrow) return;
    const open = body.style.display !== 'none';
    body.style.display = open ? 'none' : 'block';
    arrow.textContent = open ? '▼' : '▲';
};

// 💡 [메일 자동처리 ①] 자동수집 전용 큐 영속성 — 새로고침해도 검토 대기 목록 유지
const MS_QUEUE_STORAGE_KEY     = 'ms_pending_queue';
const MS_LAST_AUTO_FETCH_KEY   = 'ms_last_auto_fetch_at';

// 💡 [2026-09-21 버그수정] 이 목록은 unshift로 "최신이 앞"인데 예전엔 slice(-300)(=뒤쪽=가장 오래된 300건)을 저장해서,
//    300건이 넘으면 새로 온 메일이 저장에서 빠지고 오래된 것만 남았다. 또 이미 등록 완료된 메일도 본문 전체를 계속 들고 있어
//    브라우저 저장소(약 5MB)의 절반(2.4MB)을 이 큐 하나가 차지했다("업무 보관함 저장 공간이 가득" 경고의 실제 원인).
//    → 최신 300건을 앞에서부터 남기고, 등록 완료(registered) 건은 본문을 1500자로 줄이며(중복 수신 방지에는 fileName만 필요),
//    전체가 예산(약 1.2MB)을 넘으면 가장 오래된 것부터 뺀다. 미등록(검토 대기) 건의 본문은 그대로 보존.
// 🧹 [2026-11-30 실측 — 토스트 "브라우저 저장 공간 94%"] 이 큐가 1,193KB 로 가장 컸다. 처리 끝난 메일 대부분은
//    registered 가 아니라 **project 표시만** 달린다(자동배치·보관함행 — 15c 분석 때 r.project 를 채운다), 그래서
//    '등록 완료' 줄이기에 안 걸리고 본문 8,000자를 통째로 들고 예산(1.2MB)까지 찼다. 본문은 보관함 카드·NAS .eml 에 있다.
//    → 처리 끝남 = registered **또는** project, 본문은 doneBodyMax 자, 예산도 줄인다(수치는 데이터).
//    (같은 날 2차, 사용자 "메일 대기열도 더 줄여줘") 처리 끝난 건은 본문을 **두 번** 들고 있었다 — r.body 는 줄였지만
//    r.mailRaw.body2000(원문 보기용, 최대 8,000자)이 통째로 남아 예산 500KB 를 그대로 채웠다 → 둘 다 줄이고 예산도 낮춘다.
//    원문은 보관함 카드·프로젝트 행의 mailRaw·NAS .eml 에 있다(_mbFullBody). 검토 대기(처리 안 된) 건은 그대로 보존.
window.MS_QUEUE_SLIM_POLICY = window.MS_QUEUE_SLIM_POLICY || { maxItems: 300, doneBodyMax: 300, budgetKB: 250 };
window.MS_AUTO_CATCHUP_DAYS = (window.MS_AUTO_CATCHUP_DAYS != null) ? window.MS_AUTO_CATCHUP_DAYS : 0;   // 자동수집이 따라잡는 최대 기간(일) — 0 = 제한 없음(기본, 2026-12-03 사용자 결정: 쉬었던 PC 도 그 사이 메일을 놓치지 않게 — 중복 분석은 보관함·팀 기록 확인이 막는다)
window.MS_QUEUE_SAME_BODY = '=body';
window._msQueueRestoreBody = function(list) {
    (list || []).forEach(function(r) { if (r && r.mailRaw && r.mailRaw.body2000 === window.MS_QUEUE_SAME_BODY) r.mailRaw.body2000 = r.body || ''; });
    return list;
};
window._msSlimQueue = function(list, opts) {
    opts = opts || {};
    const P = window.MS_QUEUE_SLIM_POLICY;
    const maxItems = opts.maxItems || P.maxItems, bodyMax = opts.bodyMax || P.doneBodyMax, budget = opts.budget || P.budgetKB * 1024;
    const isDone = function(r) { return !!(r && (r.registered || r.project)); };
    const cut = function(t) { return (typeof t === 'string' && t.length > bodyMax) ? t.slice(0, bodyMax) + ' …(처리 끝난 메일 — 원문은 보관함 카드·.eml)' : t; };
    let out = (list || []).slice(0, maxItems).map(function(r) {
        const done = isDone(r);
        const o = Object.assign({}, r);
        if (done) o.body = cut(r.body);
        const mr = r.mailRaw;
        if (mr && typeof mr.body2000 === 'string' && mr.body2000) {
            const raw = done ? cut(mr.body2000) : mr.body2000;
            // 원문 보기용 사본이 본문과 같으면 저장 땐 한 번만 쓴다 — 불러올 때 _msQueueRestoreBody 가 다시 채운다
            o.mailRaw = Object.assign({}, mr, { body2000: raw === o.body ? window.MS_QUEUE_SAME_BODY : raw });
        }
        return o;
    });
    const sizes = out.map(function(r) { return JSON.stringify(r).length + 1; });
    let total = sizes.reduce(function(a, b) { return a + b; }, 2);
    while (total > budget && out.length > 30) {   // 등록 완료 건 중 가장 오래된 것부터, 없으면 맨 뒤(가장 오래된 검토 대기 건)
        let di = -1;
        for (let i = out.length - 1; i >= 0; i--) { if (isDone(out[i])) { di = i; break; } }
        if (di < 0) di = out.length - 1;
        total -= sizes[di]; out.splice(di, 1); sizes.splice(di, 1);
    }
    const json = JSON.stringify(out);
    return { list: out, json: json };
};
window._msSaveQueueToStorage = function() {
    try {
        localStorage.setItem(MS_QUEUE_STORAGE_KEY, window._msSlimQueue(window._msResults || []).json);
    } catch(e) { console.warn('큐 저장 실패:', e); }
    if (window._msUnmatchedToInboxSoon) window._msUnmatchedToInboxSoon();
};

// 📥 [2026-11-25 사용자 결정 "미분류를 보관함으로 합쳐줘"] 어느 프로젝트에도 걸리지 않은(후보 0개) 메일도
//    업무 보관함의 '대기' 카드로 보낸다 — 예전엔 이 PC 브라우저 안의 '미분류' 목록(ms_pending_queue)에만 남아
//    ① 사람이 두 곳을 봐야 했고 ② 다른 PC·팀원에게 안 보였고 ③ 재판정·새 프로젝트 버튼을 두 벌 만들어야 했다.
//    보관함엔 후보 없는 대기 카드(사유 "매칭된 프로젝트가 없습니다" · [➕ 새 Proj 생성] · [📤 다른 Proj] · 🗑)가 이미 있다.
//    입구는 큐 저장(_msSaveQueueToStorage) **한 곳** — 자동 수집·수동 분석·재분석 어느 길로 들어와도 저장은 여기를 지난다.
//    · AI 분석에 실패한 건(task 없음)은 카드로 만들 업무가 없어 미분류에 남긴다(🔄 재분석이 거기 있다).
//    · 옮긴 건 r.project 에 표시를 남겨 미분류 목록·재판정에서 빠진다 — 보관함에서 지워도 다시 안 들어간다.
window.MS_UNMATCHED_TO_INBOX = window.MS_UNMATCHED_TO_INBOX || { enabled: true, offKey: 'gantt_unmatched_to_inbox_off', delayMs: 2500 };
window._msUnmatchedToInbox = function() {
    const P = window.MS_UNMATCHED_TO_INBOX;
    if (!P.enabled || localStorage.getItem(P.offKey) === '1') return 0;
    if (!window.TaskInbox || !Array.isArray(window._msResults)) return 0;
    // 🗄️ 보관함을 NAS 에서 불러오기 전이면 중복 검사가 비어 있다 — 조금 뒤에 다시
    if (window.TaskInbox.isReady && !window.TaskInbox.isReady()) { setTimeout(function() { try { window._msUnmatchedToInbox(); } catch (e) { /* 다음 저장 때 */ } }, 10000); return 0; }
    const rows = window._msResults.filter(function(r) { return r && !r.project && !r.registered && r.task; });
    if (!rows.length) return 0;
    const _en = window._currentLang === 'en';
    let n = 0;
    rows.forEach(function(r) {
        const mailLike = { key: r.key || '', fileName: r.fileName || '' };
        if (!window._msMailAlreadyInInbox(mailLike)) {
            const mailRawObj = { subject: r.subject, sender: r.sender, to: r.to, cc: r.cc, date: r.date,
                body2000: r.body || r.body2000 || '', fileName: r.fileName, key: r.key || '', refs: r.refs || [] };
            window.TaskInbox.add(r.task, {
                source: _en ? '📭 Unclassified (no project)' : '📭 미분류(프로젝트 없음)',
                mailRaw: mailRawObj,
                matchedProject: { status: 'ambiguous', candidates: [], extraCandidates: [], confidence: '',
                    matchBasis: r.matchReason || (_en ? 'No project matched' : '어느 프로젝트에도 걸리지 않음'),
                    ambiguousReason: 'no_project' },
                alarmWorthy: false
            });
            n++;
        }
        r.project = _en ? '📥 Task Inbox (no project)' : '📥 보관함(프로젝트 없음)';
    });
    try { localStorage.setItem(MS_QUEUE_STORAGE_KEY, window._msSlimQueue(window._msResults).json); } catch (e) { /* 다음 저장 때 */ }
    if (n) {
        console.info('[미분류→보관함] ' + n + '건을 업무 보관함 대기 카드로 옮겼습니다');
        if (typeof window.renderTaskInbox === 'function') { try { window.renderTaskInbox(); } catch (e) { /* 화면 없음 */ } }
        if (window.TaskInbox.syncNow) { try { window.TaskInbox.syncNow(); } catch (e) { /* 다음 동기화 */ } }
    }
    if (typeof msRenderList === 'function') { try { msRenderList(window._msResults); } catch (e) { /* 화면 없음 */ } }
    if (window._msRefreshQueueBadges) window._msRefreshQueueBadges();
    return n;
};
let _msU2iTimer = null;
window._msUnmatchedToInboxSoon = function() {
    if (_msU2iTimer) clearTimeout(_msU2iTimer);
    _msU2iTimer = setTimeout(function() { _msU2iTimer = null; try { window._msUnmatchedToInbox(); } catch (e) { console.warn('[미분류→보관함] 실패:', e.message); } },
        (window.MS_UNMATCHED_TO_INBOX && window.MS_UNMATCHED_TO_INBOX.delayMs) || 2500);
};

window._msLoadQueueFromStorage = function() {
    try {
        const raw = localStorage.getItem(MS_QUEUE_STORAGE_KEY);
        if (!raw) return;
        const saved = window._msQueueRestoreBody(JSON.parse(raw));
        if (Array.isArray(saved) && saved.length) {
            window._msResults = saved;
            // 🧹 옛 규칙으로 저장된 큰 큐를 열자마자 한 번 줄여 둔다(다음 저장을 기다리면 그 사이 다른 저장이 실패한다)
            try { const _sl = window._msSlimQueue(saved).json; if (_sl.length < raw.length) localStorage.setItem(MS_QUEUE_STORAGE_KEY, _sl); } catch (e) { /* 다음 저장 때 */ }
            if (typeof msRenderList === 'function') msRenderList(window._msResults);
            // 📥 쌓여 있던 미분류도 보관함으로 — 보관함이 NAS 에서 들어올 시간을 준다(중복 검사가 보관함 목록을 본다)
            setTimeout(function() { try { window._msUnmatchedToInbox && window._msUnmatchedToInbox(); } catch (e) { console.warn('[미분류→보관함] 실패:', e.message); } }, 15000);
        }
    } catch(e) { console.warn('큐 복원 실패:', e); }
};

// ─── 메일 서버 계정 상태 표시 + 초기값 세팅 ────────────────────
// 💡 [2026-08-31] POP3(메일 수신, 이 탭)와 SMTP(메일 발송, 알람 설정) 계정을 실제로 테스트해보니
//    같은 메일 계정(예: yhpark@kortek.co.kr)으로 둘 다 로그인된다 — 회사 메일함 하나를 프로토콜만
//    다르게 접근하는 구조라 당연한 결과. 그래서 여기서 따로 아이디/비번을 입력·저장받지 않고,
//    알람 설정(⚙️ 알람 설정 → 📧 이메일 알람 → 🖥️ 이메일 서버 설정)에 저장된 계정을 그대로 재사용한다.
window._msRefreshServerAccountStatus = function() {
    const el = document.getElementById('ms-account-status-text');
    if (!el) return;
    const _en = window._currentLang === 'en';
    const smtp = (window.loadAlarmSettings ? window.loadAlarmSettings() : {}).smtp || {};
    if (smtp.user && smtp.pass) {
        el.textContent = _en ? `✅ Mail account: ${smtp.user}` : `✅ 메일 계정: ${smtp.user}`;
        el.style.color = '#27ae60';
    } else {
        el.textContent = _en ? '⚠️ No mail account configured — set it up with the button on the right.' : '⚠️ 메일 계정이 설정되지 않았습니다 — 오른쪽 버튼으로 먼저 설정해주세요.';
        el.style.color = '#e67e22';
    }
};

// 알람 설정 모달을 열고 "📧 이메일 알람" 섹션을 강제로 펼쳐서 보여줌 (이미 펼쳐져 있어도 그대로 유지)
window.msOpenEmailServerSettings = function() {
    // 🔀 [2026-12-09] 메일 서버 칸은 '로그인·저장소·알람 설정' 창의 그룹웨어·이메일 구역으로 옮겨졌다
    if (window.openSapLoginSettings) { window.openSapLoginSettings('saplogin-sec-gw'); return; }
    if (window.openAlarmSettings) window.openAlarmSettings();
};

    (function() {
    // 날짜 기본값: 오늘 기준
    const today = new Date();
    const week  = new Date(today);
    const fmt   = d => d.toISOString().split('T')[0];
    const sd = document.getElementById('ms-start-date');
    const ed = document.getElementById('ms-end-date');
    if (sd) sd.value = fmt(today);
    if (ed) ed.value = fmt(today);
})();

// ─── 메일 가져오기 ───────────────────────────────────────
window.msFetchMail = async function() {
    // 💡 아이디/비번은 더 이상 이 탭에서 따로 입력받지 않고, 알람 설정(이메일 서버 설정)의 SMTP
    //    계정을 그대로 재사용한다 — 같은 메일 계정이 POP3(수신)/SMTP(발송) 둘 다에 로그인됨을 확인함.
    const _c = window._msCredentials();
    const userid   = _c.user;
    const password = _c.pass;
    // 🆕 [2026-11-04] 수신 서버 주소는 발송(SMTP) 주소와 **다른 칸**이다 — 사내에서도 두 장비가
    //    갈라져 있어(보내는 쪽만 465/25, 받는 쪽만 993/995/110/143) 발송 주소를 수신에 물려주면
    //    연결 거부가 반복됐다. 비우면 백엔드 기본 수신 서버를 쓴다.
    const recvHost = (smtp.recvHost || '').trim();
    const startDate = document.getElementById('ms-start-date').value;
    const endDate   = document.getElementById('ms-end-date').value;

    if (!userid || !password) {
        alert(window._t('먼저 이메일 서버 계정을 설정해주세요 (⚙️ 이메일 서버 설정 버튼).', 'Please set up your email server account first (⚙️ Email Server Settings button).'));
        window.msOpenEmailServerSettings();
        return;
    }
    if (!startDate || !endDate) { alert(window._t('날짜를 선택해주세요.', 'Please select a date.')); return; }

    // UI 초기화
    window._msAnalyzeCancelled = false;
    const _msEn0 = window._currentLang === 'en';
    document.getElementById('ms-status').textContent   = _msEn0 ? '📡 Connecting to server...' : '📡 서버에 연결 중...';
    document.getElementById('ms-progress').style.display = 'block';
    document.getElementById('ms-result-list').innerHTML = ''; document.getElementById('ms-list-header').style.display = 'none';
    document.getElementById('ms-batch-btn').style.display = 'none';
    document.getElementById('ms-batch-inbox-btn').style.display = 'none';
    document.getElementById('ms-prog-bar').style.width = '10%';
    document.getElementById('ms-prog-text').textContent = _msEn0 ? 'Fetching mails...' : '메일 가져오는 중...';

    try {
        // 1단계: 메일 수집
        const res = await fetch(`${MS_SERVER_URL}/fetch-mail`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
            mailUser:     userid,
            mailPw:       password,
            startDate,
            endDate,
            keyword:      document.getElementById('ms-keyword')?.value?.trim() || '',
            keywordFrom:  document.getElementById('ms-keyword-from')?.value?.trim() || '',
            keywordBody:  document.getElementById('ms-keyword-body')?.value?.trim() || '',
            maxCount:     500,
            protocol:     window._msShouldForcePop3() ? 'pop3' : '',
            recvHost:     recvHost
            })
        });
        const data = await res.json();

        if (data.status !== 'success') {
            // ⚠️ 사람이 직접 누른 것이라 **수동은 막지 않는다.** 다만 서버가 거부했다면
            //    배경 자동수집은 멈춘다 — 1분마다 같은 거부를 반복하는 게 계정 잠금의 길이다.
            if (data.auth) window._msSetAuthBlock(String(data.message || ''));
            throw new Error(data.message);
        }

        document.getElementById('ms-prog-bar').style.width  = '30%';
        document.getElementById('ms-prog-text').textContent = _msEn0 ? `${data.count} collected — AI analyzing...` : `${data.count}개 수집 완료 — AI 분석 중...`;
        document.getElementById('ms-status').textContent    = _msEn0 ? `✅ ${data.count} mails collected` : `✅ ${data.count}개 메일 수집 완료`;
        document.getElementById('ms-result-count').textContent = data.count;

        if (data.data) window._msTrimMailBodies(data.data);
        // 💡 건별로 채워나갈 배열 (중단하더라도 여기까지 담긴 내용은 그대로 표시됨)
        window._msResults = [];
        document.getElementById('ms-list-header').style.display = 'block'; // 0개부터 바로 보여줌

        // 2단계: AI 분석 전 API 키 확인
        const apiKey = window.getActiveAiKey();
        if (!apiKey) {
            document.getElementById('ms-status').textContent = _msEn0 ? '✅ Mails collected (AI analysis skipped — API key not set)' : '✅ 메일 수집 완료 (AI 분석 생략 — API 키 미설정)';
            document.getElementById('ms-progress').style.display = 'none';
            document.getElementById('ms-list-header').style.display = 'block';
            document.getElementById('ms-batch-btn').style.display = 'block';
            document.getElementById('ms-batch-inbox-btn').style.display = 'block';
            // 수집된 메일을 분석 없이 목록에 표시 (AI 없이도 키워드 매칭 배지는 표시)
            const projectListNoAi = await window._msLoadProjectIndex();
            window._msResults = data.data.map((mail, i) => {
                const matched = window._msMatchProjects(mail, projectListNoAi);
                const projectTag = matched.length === 0 ? null
                    : matched.length === 1 ? { status: 'matched', candidates: matched }
                    : { status: 'ambiguous', candidates: matched };
                return {
                    idx: i, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [],
                    subject: mail.subject, sender: mail.sender, date: mail.date,
                    body: mail.body, project: window._msProjectTagLabel(projectTag), task: null,
                    _projectTag: projectTag,
                    selected: false, registered: false, error: 'API키 미설정'
                };
            });
            if (window._msRefreshQueueBadges) window._msRefreshQueueBadges(); // 💡 미분류 배지 갱신
            msRenderList(window._msResults);
            return;
        }

        // 💡 [매칭/점수 통일화] 자동틱과 동일하게, 분석 루프 시작 전 프로젝트 인덱스·우선순위 설정을 1회 로드
        // 💡 [2026-08-29 신규] "완료" 표시된 프로젝트는 여기서 미리 걸러서(_msFilterCandidateProjects),
        //    아래 candidatesForAI(AI 직접매칭 후보)에도, 키워드 배지 표시용 _msMatchProjects 호출에도
        //    처음부터 안 들어가게 한다.
        const projectList    = window._msFilterCandidateProjects(await window._msLoadProjectIndex());
        const priorityConfig = await window.loadPriorityConfig();

        // 2단계: 각 메일 AI 분석 (파일첨부 탭과 동일 로직) — 1건씩 완료될 때마다 화면 갱신
        for (let i = 0; i < data.data.length; i++) {
            if (window._msAnalyzeCancelled) {
                document.getElementById('ms-prog-text').textContent = _msEn0 ? `⏹ Stopped (${i}/${data.data.length} analyzed)` : `⏹ 중단됨 (${i}/${data.data.length}건 분석 완료)`;
                break;
            }

            const mail = data.data[i];
            document.getElementById('ms-prog-bar').style.width =
                `${30 + Math.round((i / data.data.length) * 65)}%`;
            document.getElementById('ms-prog-text').textContent =
                (_msEn0 ? `AI analyzing... ${i+1}/${data.data.length} — ${mail.subject.substring(0,20)}` : `AI 분석 중... ${i+1}/${data.data.length} — ${mail.subject.substring(0,20)}`);

            let item;
            try {
                // 💡 [AI 직접 매칭] 키워드 사전매칭 없이, 활성 프로젝트 전체를 후보로 AI에게 넘겨 판단시킴
                const candidatesForAI = projectList.length ? projectList : null;

                const task = await msCallGemini(apiKey, {
                    subject: mail.subject,
                    sender:  mail.sender,
                    to:      mail.to,   // 💡 [2026-09-06 신규] 본문에 "수신:" 줄이 없을 때의 폴백 근거
                    cc:      mail.cc,
                    date:    mail.date,
                    body:    mail.body,
                    fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [], reply: mail.reply || ''
                }, candidatesForAI, null);

                // 💡 AI가 반환한 매칭신뢰도/주매칭프로젝트번호로 최종 확정 (mf/자동틱과 동일 공용 헬퍼)
                const projectTag = window._msResolveAiProjectMatch(task, candidatesForAI);

                // 💡 [매칭/점수 통일화] 규칙점수(직급/외부/긴급키워드/수신방식/중요도) + AI점수(마감임박도/업무영향도) 합산
                const scoreResult = task ? window._msComputeTotalScore(mail, task, priorityConfig) : null;

                item = {
                    idx: i, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [],
                    subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date,
                    body: mail.body,
                    // 💡 [2026-08-24 버그 수정] 이 필드가 없어서 "⚡ 선택항목 연속등록"(AR.batchInsert)이
                    //    r.mailRaw를 못 찾고 엉뚱한(직접입력 탭 전용) window._mailParsedRaw로 대체하려다
                    //    실패 → Gantt에 꽂힌 행에 _mailRaw가 안 남아 "📧 원문 보기" 버튼이 사라졌었다.
                    // 🐛 [2026-09-12 버그수정] to/cc(실제 수신자/참조 주소)를 여기서부터 버리고 있었음 —
                    //    "메일 원문 보기"에 수신자가 안 뜨고, 발송/알람 등 나중에 실제 주소가 필요한
                    //    기능도 이 mailRaw를 거치는 한 영영 못 구했다. 원본 헤더 그대로 보존.
                    mailRaw: { subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date, body2000: mail.body, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [], attachments: mail.attachments || [] },
                    project: window._msProjectTagLabel(projectTag), task,
                    _projectTag: projectTag,
                    _score: scoreResult ? scoreResult.total : null,
                    _scoreGrade: scoreResult ? window._msScoreGrade(scoreResult.total, priorityConfig.cutline) : null,
                    _scoreBreakdown: scoreResult ? scoreResult.breakdown : null,
                    _alarmWorthy: !!(scoreResult && priorityConfig && scoreResult.total >= priorityConfig.cutline),
                    selected: !!task,
                    registered: false,
                    error: !task ? 'AI분석실패' : null,
                    matchReason: (task && task['매칭근거']) || '' // 💡 [2026-09-01 신규] "왜 이 프로젝트로(또는 미분류로) 판단했는지" AI 근거 — 미분류 큐에서 노출
                };
            } catch(e) {
                item = {
                    idx: i, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [],
                    subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date,
                    body: mail.body,
                    mailRaw: { subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date, body2000: mail.body, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [], attachments: mail.attachments || [] },
                    project: null, task: null,
                    selected: false, registered: false, error: e.message
                };
            }

            // 💡 1건 끝날 때마다 바로 목록에 반영 (진행상황 실시간 확인)
            // 💡 [최신 항목 상단 표시]
            window._msResults.unshift(item);
            const analyzedSoFar = window._msResults.filter(r => r.task).length;
            document.getElementById('ms-analyzed-count').textContent = analyzedSoFar;
            msRenderList(window._msResults);

            // 💡 [완전자동] mail_mode='full'이면 TaskInbox 대기 없이 바로 Gantt 등록 시도
            window._msTryFullAutoRegister(item,
                { subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date, body2000: mail.body, fileName: mail.fileName },
                () => msRenderList(window._msResults));

            if (i < data.data.length - 1 && !window._msAnalyzeCancelled) await new Promise(r => setTimeout(r, 4000));
        }

        document.getElementById('ms-prog-bar').style.width  = '100%';
        document.getElementById('ms-prog-text').textContent = window._msAnalyzeCancelled ? (_msEn0 ? '⏹ Stopped (results so far shown below)' : '⏹ 중단됨 (아래는 여기까지 분석된 내용)') : (_msEn0 ? 'Analysis complete!' : '분석 완료!');
        document.getElementById('ms-progress').style.display = 'none';
        document.getElementById('ms-list-header').style.display = 'block';
        document.getElementById('ms-batch-btn').style.display   = 'block';
        document.getElementById('ms-batch-inbox-btn').style.display = 'block';
        if (window._msRefreshQueueBadges) window._msRefreshQueueBadges(); // 💡 미분류 배지 갱신

    } catch(e) {
        document.getElementById('ms-status').textContent = (_msEn0 ? `❌ Error: ${e.message}` : `❌ 오류: ${e.message}`);
        document.getElementById('ms-progress').style.display = 'none';
        // 💡 오류가 나도, 그 전까지 수집/분석된 내용이 있으면 화면에 표시
        if (window._msResults && window._msResults.length) {
            document.getElementById('ms-list-header').style.display = 'block';
            document.getElementById('ms-batch-btn').style.display   = 'block';
            document.getElementById('ms-batch-inbox-btn').style.display = 'block';
            msRenderList(window._msResults);
            if (window._msRefreshQueueBadges) window._msRefreshQueueBadges(); // 💡 미분류 배지 갱신
        }
    }
};

// ─── [메일 자동처리 ②] Stage 0 룰 필터 — AI 호출 전 걸러내기 ──
// 💡 [2026-08-20] 하드코딩 상수는 "최초 기본값"으로만 쓰고, 실제 판정은 localStorage에 저장된
//    규칙(사용자가 📬 미분류/신규발신자 UI에서 추가·삭제 가능)을 우선 사용하도록 변경.
const MS_AUTO_SUBJECT_KW_DEFAULT = [
    'automatic reply', 'auto reply', 'auto-reply', 'out of office',
    '부재중', '자동회신', '[광고]', '[ad]', 'unsubscribe', 'do not reply'
];
const MS_NOREPLY_PATTERNS_DEFAULT = ['noreply', 'no-reply', 'donotreply', 'mailer-daemon', 'postmaster'];
const MS_NEW_SENDER_QUEUE_KEY = 'ms_new_sender_queue';
const MS_DISCARD_QUEUE_KEY = 'ms_discard_queue';
const MS_FILTER_RULES_KEY = 'ms_filter_rules';

// 🐛 [2026-10-21 버그수정, 실측 진단] 사내 시스템이 보내는 알림은 발신 주소에 noreply가 들어가도
//    실제 업무다 — 폐기 큐 실측에서 jira_noreply@kortek.co.kr의 "[JIRA 알림] (GABJO-6) Base,
//    Cover 내측 절단면 날카로움"(설계 결함 리포트)이 noreply 규칙에 걸려 조용히 폐기되고 있었다.
//    Stage0 검사 순서가 ①제목 → ②noreply → ③차단도메인 → ④화이트리스트라, 사내 도메인이어도
//    ②에서 끊겨 ④까지 가보지도 못한다. → 이 목록의 도메인은 ②만 면제한다(①·③은 그대로 적용).
//    ⚠️ 사내 도메인을 코드에 박지 않는다 — 팀원마다 계정이 다르고 법인도 여럿(kortek.vn 등)이라
//    하드코딩하면 다른 PC에서 같은 사고가 또 난다. 저장된 메일 계정에서 유도하고, 사용자가
//    📬 필터 설정에서 추가·삭제할 수 있게 규칙 데이터로 둔다.
// 🔑🔑 [2026-11-04 근본원인] **메일 계정의 출처는 여기 하나뿐이다.**
//   2026-08-31(5c776a7)에 메일 서버 탭의 로그인 입력칸을 없애고 알람 설정의 계정으로
//   통합하면서 `ms_saved_userid`/`ms_saved_pw` 를 **쓰는 코드만 지우고 읽는 코드는 셋이나
//   남겼다.** 그 뒤로:
//     · 그 전에 저장해 둔 PC → 백그라운드 자동수집이 **그때 비밀번호로 영원히** 로그인 시도
//       → 비밀번호를 바꾼 뒤부터 `-ERR invalid user or password` 가 **1분마다** 반복
//         (수동 수집은 새 계정을 쓰므로 멀쩡 → "에러가 바꿔가며 난다"의 정체)
//     · 저장한 적 없는 PC → 자동수집이 **조용히 건너뛰어** 아예 안 돈다
//     · 사내 도메인 noreply 면제도 빈 배열이 돼 사내 알림이 걸러진다
//   ⚠️ 계정을 읽는 새 코드는 **반드시 이 함수**를 쓸 것. localStorage 를 직접 읽지 말 것.
window._msCredentials = function () {
    const smtp = (window.loadAlarmSettings ? window.loadAlarmSettings() : {}).smtp || {};
    const user = String(smtp.user || '').trim();
    const pass = String(smtp.pass || '');
    return { user: user, pass: pass, ok: !!(user && pass),
             recvHost: String(smtp.recvHost || '').trim(),
             forcePop3: !!smtp.forcePop3 };
};

// 🧹 죽은 저장소를 지운다 — 남겨두면 "어느 비밀번호로 로그인했는지" 알 수 없게 만든다.
//    (2026-08-31 이후로 **쓰는 코드가 없다** — 값이 있다면 그때 이전의 낡은 비밀번호다)
(function _msPurgeDeadCreds() {
    try {
        if (localStorage.getItem('ms_saved_pw') || localStorage.getItem('ms_saved_userid')) {
            console.warn('[메일] 2026-08-31 이전의 낡은 계정 저장소(ms_saved_*)를 지웁니다 — '
                       + '자동수집이 그 옛 비밀번호로 로그인하고 있었습니다.');
            localStorage.removeItem('ms_saved_pw');
            localStorage.removeItem('ms_saved_userid');
        }
    } catch (e) { /* localStorage 가 막힌 환경 */ }
})();

// 🔒 인증 실패 잠금 — 메일 서버도 실패가 쌓이면 계정이 잠긴다(SAP·그룹웨어·NAS 와 같은 규칙).
//    그런데 자동수집만 **1분마다 무한 재시도**하고 있었다. 한 번 거부당하면 사람이 설정을
//    다시 저장할 때까지 멈춘다. 푸는 곳은 알람 설정 저장(`saveSmtpConfig`) 한 곳.
window.MS_AUTH_BLOCK_KEY = 'ms_auth_block_v1';
window.MS_IMAP_UID_KEY = 'ms_imap_uid_v1';   // 📬 [2026-12-11] 자동수집이 끝까지 처리한 IMAP UID {user, host, uv, uid}
window._msAuthBlock = function () {
    try { return JSON.parse(localStorage.getItem(window.MS_AUTH_BLOCK_KEY) || 'null'); }
    catch (e) { return null; }
};
window._msSetAuthBlock = function (why) {
    try {
        localStorage.setItem(window.MS_AUTH_BLOCK_KEY,
            JSON.stringify({ why: String(why || ''), at: new Date().toISOString() }));
    } catch (e) { /* ignore */ }
};
window._msClearAuthBlock = function () {
    try { localStorage.removeItem(window.MS_AUTH_BLOCK_KEY); } catch (e) { /* ignore */ }
};

window._msDefaultNoreplyExemptDomains = function() {
    const own = (window._msCredentials().user || '').split('@')[1];
    return own ? [own.toLowerCase()] : [];
};

// 💡 관리 가능한 필터 규칙 4종: 제목 키워드 차단 / 발신자 패턴 차단(noreply류) /
//    발신자 도메인 완전차단 / noreply 면제 도메인(사내 시스템 알림 보호)
window._msGetFilterRules = function() {
    try {
        const saved = JSON.parse(localStorage.getItem(MS_FILTER_RULES_KEY) || 'null');
        if (saved && Array.isArray(saved.subjectKeywords) && Array.isArray(saved.noreplyPatterns) && Array.isArray(saved.blockedDomains)) {
            // 💡 기존 저장본에는 이 필드가 없다 — 읽을 때 기본값으로 채운다(저장은 하지 않음, 멱등)
            if (!Array.isArray(saved.noreplyExemptDomains)) saved.noreplyExemptDomains = window._msDefaultNoreplyExemptDomains();
            return saved;
        }
    } catch(e) {}
    return {
        subjectKeywords: MS_AUTO_SUBJECT_KW_DEFAULT.slice(),
        noreplyPatterns: MS_NOREPLY_PATTERNS_DEFAULT.slice(),
        blockedDomains: [],
        noreplyExemptDomains: window._msDefaultNoreplyExemptDomains()
    };
};
window._msSaveFilterRules = function(rules) {
    localStorage.setItem(MS_FILTER_RULES_KEY, JSON.stringify(rules));
    window._msScheduleFilterRulesDriveSync(rules); // 💡 회사/집 등 다른 PC에서도 같은 규칙이 적용되도록 팀 공용 Drive에도 반영
};
// 💡 [자동 등록] 검토 큐(폐기/신규발신자)에서 "이 조건으로 앞으로도 자동 걸러줘" 클릭 시 호출 —
//    type: 'subjectKeywords'|'noreplyPatterns'|'blockedDomains'
window._msAddFilterRule = function(type, value) {
    const v = String(value || '').trim();
    if (!v) return false;
    const rules = window._msGetFilterRules();
    const listLower = rules[type].map(x => x.toLowerCase());
    if (listLower.includes(v.toLowerCase())) return false; // 중복
    rules[type].push(v);
    window._msSaveFilterRules(rules);
    return true;
};

// ═══════════════════════════════════════════════════════════
// ☁️ [자동폐기 필터 규칙 — 팀 공용 Drive 동기화]
//    이전엔 localStorage에만 저장돼 "회사 PC에서 차단 도메인 등록해도 집 PC엔 없음" 문제가 있었음.
//    AddressBook과 동일한 패턴: localStorage를 빠른 로컬 캐시로 계속 쓰되(동기 호출부 변경 불필요),
//    저장할 때마다 디바운스로 Drive에도 올리고, Drive 연동 시점에 팀 최신본과 로컬을 합쳐서 복원.
// ═══════════════════════════════════════════════════════════
const MS_FILTER_RULES_DRIVE_FILENAME = 'MailFilterRules_Shared.json';
window._msFilterRulesDriveFileId = null;
window._msFilterRulesSyncTimer = null;

window._msScheduleFilterRulesDriveSync = function(rules) {
    if (window._msFilterRulesSyncTimer) clearTimeout(window._msFilterRulesSyncTimer);
    window._msFilterRulesSyncTimer = setTimeout(function() { window._msSyncFilterRulesToDrive(rules); }, 3000);
};

window._msSyncFilterRulesToDrive = async function(rules) {
    try {
        const tokenObj = (window.gapi && gapi.client) ? gapi.client.getToken() : null;
        const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
        if (!token) return; // 비로그인: localStorage 단독 동작 (다음 Drive 연동 시 자동 병합됨)
        const folderId = await window.getOrCreateConfigFolder(token);
        if (!window._msFilterRulesDriveFileId) window._msFilterRulesDriveFileId = await window._findOrMigrateFile(token, MS_FILTER_RULES_DRIVE_FILENAME, folderId);
        const boundary = 'ms_filter_rules_boundary';
        const metadata = { name: MS_FILTER_RULES_DRIVE_FILENAME, mimeType: 'application/json' };
        if (!window._msFilterRulesDriveFileId) metadata.parents = [folderId];
        const body = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
                   + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(rules)
                   + "\r\n--" + boundary + "--";
        const url = 'https://www.googleapis.com/upload/drive/v3/files' + (window._msFilterRulesDriveFileId ? '/' + window._msFilterRulesDriveFileId : '') + '?uploadType=multipart&supportsAllDrives=true';
        const resp = await fetch(url, { method: window._msFilterRulesDriveFileId ? 'PATCH' : 'POST', headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'multipart/related; boundary="' + boundary + '"' }, body: body });
        const file = await resp.json();
        if (file && file.id) window._msFilterRulesDriveFileId = file.id;
    } catch(e) { console.warn('자동폐기 필터 규칙 Drive 동기화 실패:', e.message); }
};

// 💡 Drive 연동 후 호출 — 팀 공용 규칙과 로컬 규칙을 합집합으로 병합해 로컬 캐시 갱신
//    (다른 PC에서 등록한 규칙도 반영되고, 이 PC에서만 등록했던 규칙도 유실되지 않음)
window.loadFilterRulesFromDrive = async function() {
    try {
        const tokenObj = (window.gapi && gapi.client) ? gapi.client.getToken() : null;
        const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
        if (!token) return null;
        const folderId = await window.getOrCreateConfigFolder(token);
        if (!window._msFilterRulesDriveFileId) window._msFilterRulesDriveFileId = await window._findOrMigrateFile(token, MS_FILTER_RULES_DRIVE_FILENAME, folderId);
        if (!window._msFilterRulesDriveFileId) return null;
        const response = await gapi.client.drive.files.get({ fileId: window._msFilterRulesDriveFileId, alt: 'media', supportsAllDrives: true });
        const remote = response.result;
        if (!remote || !Array.isArray(remote.subjectKeywords)) return null;

        const local = window._msGetFilterRules();
        const mergeUnique = function(a, b) {
            const seen = new Set(a.map(function(x) { return x.toLowerCase(); }));
            const out = a.slice();
            b.forEach(function(x) { if (!seen.has(x.toLowerCase())) { seen.add(x.toLowerCase()); out.push(x); } });
            return out;
        };
        const merged = {
            subjectKeywords: mergeUnique(remote.subjectKeywords || [], local.subjectKeywords || []),
            noreplyPatterns: mergeUnique(remote.noreplyPatterns || [], local.noreplyPatterns || []),
            blockedDomains:  mergeUnique(remote.blockedDomains  || [], local.blockedDomains  || []),
            // 💡 [2026-10-21] noreply 면제 도메인도 팀 공용으로 공유 — 사내 법인 도메인은 모두가 같으니
            //    한 사람이 추가하면 다른 PC에서도 JIRA/SAP 알림이 같이 살아난다.
            noreplyExemptDomains: mergeUnique(remote.noreplyExemptDomains || [], local.noreplyExemptDomains || [])
        };
        localStorage.setItem(MS_FILTER_RULES_KEY, JSON.stringify(merged)); // 💡 직접 저장 — _msSaveFilterRules를 쓰면 다시 Drive 업로드가 예약되어 불필요한 왕복이 생김
        return merged;
    } catch(e) { console.warn('자동폐기 필터 규칙 Drive 조회 실패:', e.message); return null; }
};

window._msParseSenderEmail = function(senderStr) {
    const m = String(senderStr || '').match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    return m ? m[0].toLowerCase() : '';
};

// 💡 [버그 수정] 예전엔 "지금 열려있는 시트"의 tabData.addressBook(프로젝트 파일에 박혀있는
//    스냅샷 — 마지막 저장 시점 이후로 갱신 안 됨)만 봐서, 다른 프로젝트/최근에 주소록에 추가된
//    사람의 도메인이 반영 안 돼 "신규발신자"로 오탐되는 경우가 많았음. 주소록은 프로젝트와
//    무관한 공용 단일 소스(window.AddressBook)이므로 그걸 기준으로 삼는다.
window._msGetWhitelistDomains = function() {
    const ab = (window.AddressBook && window.AddressBook.load) ? window.AddressBook.load() : ((window.tabData || {}).addressBook || []);
    const domains = new Set();
    ab.forEach(p => {
        const email = (p.email || '').toLowerCase();
        const at = email.indexOf('@');
        if (at !== -1) domains.add(email.slice(at + 1));
    });
    return domains;
};

// 반환: {action:'discard'|'new_sender'|'pass', reason:string}
window._msStage0Filter = function(mail) {
    // 🧑‍💼 [2026-11-24] 자동 알림(인사 시스템 승인·연차 안내, Outlook 일정 갱신)은 AI 분석 **전에** 버린다 — 판정은 js/14b
    //    _mailIsAutoNotice 한 곳(데이터 MAIL_AUTO_NOTICE_*). 예전엔 배치 직전에만 봐서 AI 한도를 쓰고, 인사 알림은 아예 못 걸렀다.
    if (window._mailIsAutoNotice && window._mailIsAutoNotice({ subject: mail.subject, body2000: mail.body })) {
        return { action: 'discard', reason: 'auto_notice' };
    }
    // 🔒 인사·급여 같은 개인 메일은 제목도 본문도 AI 에 보내지 않는다(낱말은 js/04a PRIV_SJ)
    if (window._isPrivMail && window._isPrivMail(mail.subject)) return { action: 'discard', reason: 'private' };
    const rules = window._msGetFilterRules();
    const subject = (mail.subject || '').toLowerCase();
    for (const kw of rules.subjectKeywords) {
        if (subject.includes(kw.toLowerCase())) return { action: 'discard', reason: 'subject_kw:' + kw };
    }

    const fromEmail = window._msParseSenderEmail(mail.sender);
    const domain = fromEmail.split('@')[1] || '';

    // 🐛 [2026-10-21] noreply 패턴보다 "면제 도메인"을 먼저 본다 — 사내 시스템 알림(JIRA/SAP/
    //    그룹웨어/전자결재)은 발신 주소가 noreply여도 내용이 실제 업무다. _msDefaultNoreplyExemptDomains
    //    주석 참고. 면제는 noreply 검사에만 적용되고, 아래 차단 도메인·위 제목 키워드는 그대로 걸린다.
    const noreplyExempt = (rules.noreplyExemptDomains || []).some(d => String(d).toLowerCase() === domain);
    if (!noreplyExempt) {
        for (const p of rules.noreplyPatterns) {
            if (fromEmail.includes(p.toLowerCase())) return { action: 'discard', reason: 'noreply:' + p };
        }
    }

    // 💡 [신규] 사용자가 직접 등록한 도메인 완전차단 목록 — 신규발신자 검토 후 "이 도메인 영구차단" 클릭으로 쌓임
    if (domain && rules.blockedDomains.some(d => d.toLowerCase() === domain)) {
        return { action: 'discard', reason: 'blocked_domain:' + domain };
    }

    const whitelist = window._msGetWhitelistDomains();
    // 💡 whitelist가 비어있을 때(주소록 미입력 또는 tabData 로딩 타이밍 이슈)도
    //    "통과"가 아니라 "신규발신자 보류"로 처리 — 안전한 기본값(fail-safe)
    if (!domain || !whitelist.has(domain)) {
        return { action: 'new_sender', reason: whitelist.size === 0 ? 'whitelist_empty' : 'unknown_domain:' + domain };
    }

    return { action: 'pass', reason: 'ok' };
};

window._msSaveNewSenderQueue = function(list) {
    try {
        const existing = JSON.parse(localStorage.getItem(MS_NEW_SENDER_QUEUE_KEY) || '[]');
        // 💡 [2026-08-24 방어선] fileName 기준으로 이미 있는 건 건너뛴다 — 호출부의 중복제거가 뚫려도
        //    여기서 한 번 더 막아서 같은 메일이 큐에 여러 번 쌓이는 사고를 방지.
        const existingNames = new Set(existing.map(r => r.fileName));
        const freshOnly = list.filter(function(r) { return !existingNames.has(r.fileName); });
        // 💡 [최신 항목 상단 표시] 새로 들어온 걸 앞에 두고, 200건 넘으면 뒤(오래된 것)부터 잘라냄
        const merged = freshOnly.concat(existing).slice(0, 200);
        localStorage.setItem(MS_NEW_SENDER_QUEUE_KEY, JSON.stringify(merged));
    } catch(e) { console.warn('신규 발신자 큐 저장 실패:', e); }
};

// 💡 [신규] Stage0에서 'discard'(자동폐기) 판정된 메일도 조용히 버리지 않고 로그로 남겨서
//    나중에 "혹시 잘못 걸러진 게 있는지" 검토할 수 있게 함 (기존엔 카운트만 하고 내용은 사라졌음)
window._msSaveDiscardQueue = function(list) {
    try {
        const existing = JSON.parse(localStorage.getItem(MS_DISCARD_QUEUE_KEY) || '[]');
        // 💡 [2026-08-24 방어선] fileName 기준으로 이미 있는 건 건너뛴다 — 백엔드가 날짜 단위로만 필터링해서
        //    같은 날 안에서 자동틱이 돌 때마다 이미 폐기한 메일을 다시 만나 또 쌓는 사고가 있었음(원인은
        //    _autoMailFetchTick의 중복확인 범위를 넓혀 고쳤지만, 여기서도 한 번 더 막아 이중 방어).
        const existingNames = new Set(existing.map(r => r.fileName));
        const freshOnly = list.filter(function(r) { return !existingNames.has(r.fileName); });
        // 🧹 [2026-11-30] 폐기 목록은 "잘못 걸러졌나" 훑어보는 용도라 본문 앞부분이면 된다(실측 254KB — 광고 본문 통째)
        const _cut = function(r) { return (r && typeof r.body === 'string' && r.body.length > 300) ? Object.assign({}, r, { body: r.body.slice(0, 300) + ' …' }) : r; };
        const merged = freshOnly.concat(existing).slice(0, 200).map(_cut);
        localStorage.setItem(MS_DISCARD_QUEUE_KEY, JSON.stringify(merged));
    } catch(e) { console.warn('자동폐기 큐 저장 실패:', e); }
};

// ─── [메일 자동처리 ③] Stage 1 프로젝트 매칭 — project_index.json 대조 ──
const PROJECT_INDEX_FETCH_CACHE_MS = 5 * 60 * 1000; // 5분 캐시 — 자동틱마다 매번 Drive 조회 안 하도록
window._projectIndexCache = { data: null, at: 0 };

window._msLoadProjectIndex = async function() {
    const now = Date.now();
    if (window._projectIndexCache.data && (now - window._projectIndexCache.at) < PROJECT_INDEX_FETCH_CACHE_MS) {
        return window._projectIndexCache.data;
    }
    try {
        const tokenObj = gapi.client.getToken();
        const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
        if (!token || !window.findProjectIndexFile) return [];
        const indexFileId = await window.findProjectIndexFile(token);
        if (!indexFileId) return [];
        const res = await fetch(`https://www.googleapis.com/drive/v3/files/${indexFileId}?alt=media&supportsAllDrives=true`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        const projects = (data && Array.isArray(data.projects)) ? data.projects : [];

        // 💡 [2026-08-27] 드라이브에서 프로젝트 파일이 삭제됐는데(앱의 "🗑️ 프로젝트 삭제"를 거치지
        //    않고 드라이브에서 직접 지웠거나, 이 정리 기능이 생기기 전에 지워진 경우) project_index.json
        //    엔 항목이 유령으로 남아있어서, 존재하지 않는 프로젝트로 메일이 계속 자동배치되는 문제가
        //    있었다. 실제 공용 폴더의 프로젝트 파일 목록과 대조해서, 더 이상 없는 파일을 가리키는
        //    항목은 후보에서 제외하고(당장 오배치를 막음) project_index.json에도 정리된 목록을 다시
        //    저장해서(유령 항목 영구 제거) 다음부터는 이 필터링 자체가 필요 없게 만든다.
        let validProjects = projects;
        try {
            const realFiles = await window._listProjectFiles();
            const validIds = new Set(realFiles.map(function(f) { return f.id; }));
            // 🛡️ [2026-11-09] **목록이 비면 아무것도 지우지 않는다.** 여기서 지우는 건 영구다 —
            //    권한 거부·네트워크로 목록이 통째로 비어 온 한 번이 색인 전체를 날린다.
            //    "없다"와 "못 봤다"는 다른 사실이다.
            if (!realFiles.length) throw new Error('프로젝트 목록이 비어 왔습니다 — 유령 정리를 건너뜁니다');
            // 🛡️🛡️ [2026-11-09] 유령 판정을 **id 같음**이 아니라 **지금 있는 파일로 풀리는가**로 바꿨다.
            //    왜: 이사 때 생긴 별칭 때문에 한 경로에 Drive id 가 둘 걸린 프로젝트가 있는데,
            //    목록은 그중 **하나만** 내놓는다. 게다가 그 '하나'가 이름이 바뀌는 순간 뒤바뀌어서
            //    (js/57 `remapIdPath` 가 `adoptIdMap` 과 반대 규칙이었다 — 2026-11-09 수정),
            //    멀쩡한 항목이 유령으로 보이고 **영구 삭제**됐다. 그 프로젝트는 목록에서
            //    담당자·팀·색이 빈 "미지정"이 된다(실측: OBSIDIAN 이 두 번 당했다).
            const liveRels = new Set();
            if (window._storageRelOfId) {
                realFiles.forEach(function(f) {
                    const rel = window._storageRelOfId(f.id);
                    if (rel) liveRels.add(rel);
                });
            }
            const liveNames = new Set(realFiles.map(function(f) { return f.name; }));
            const stillThere = function(p) {
                if (validIds.has(p.drive_file_id)) return true;
                // 📍 경로로 풀리면 산다(id 승자가 바뀌어도 안전)
                if (window._storageRelOfId && liveRels.size) {
                    const rel = window._storageRelOfId(p.drive_file_id);
                    if (rel && liveRels.has(rel)) return true;
                }
                // 🏷 이름이 그대로 있으면 산다 — 지도가 아직 안 옮겨졌을 뿐일 수 있다
                if (p.file_name && liveNames.has(p.file_name)) return true;
                return false;
            };
            const ghostEntries = projects.filter(function(p) { return !p || !stillThere(p); });
            // ⚠️ 남기는 쪽도 **같은 판정**을 써야 한다 — 한쪽만 고치면 "유령은 아닌데 목록에선 빠지는"
            //    항목이 생겨서 결국 똑같이 지워진다.
            let kept = projects.filter(function(p) { return p && stillThere(p); });
            // 🧹 [2026-11-09] **같은 파일을 가리키는 항목이 둘이면 하나만 남긴다.**
            //    위에서 유령 판정을 느슨하게(경로로 풀리면 산다) 바꾼 대가다 — 한 경로에 Drive id 가
            //    둘인 프로젝트는, 저장할 때마다 **그때 목록이 내놓은 id** 로 upsert 되므로
            //    (`updateProjectIndexEntry`) 승자가 바뀌면 항목이 하나 더 생긴다. 그대로 두면
            //    메일 매칭 후보에 같은 프로젝트가 두 번 올라간다. **live id 를 가진 쪽이 이긴다.**
            const dupDropped = [];
            if (window._storageRelOfId) {
                const seen = new Map();
                kept.forEach(function(p) {
                    const rel = window._storageRelOfId(p.drive_file_id);
                    if (!rel) return;
                    const prev = seen.get(rel);
                    if (!prev) { seen.set(rel, p); return; }
                    const win = validIds.has(p.drive_file_id) ? p : prev;
                    const lose = (win === p) ? prev : p;
                    seen.set(rel, win);
                    dupDropped.push(lose);
                });
                if (dupDropped.length) kept = kept.filter(function(p) { return dupDropped.indexOf(p) === -1; });
            }
            // 🛑🛑 [2026-11-09] **유령 판정으로 색인을 지우지 않는다 — 메모리에서만 거른다.**
            //
            //  이 블록의 목적은 "없는 프로젝트로 메일이 자동배치되는 것"을 막는 거였고,
            //  그건 **돌려주는 목록에서 빼는 것만으로 이미 달성된다**. 파일에 되쓰는 건
            //  "다음부터 이 거르기가 필요 없게" 하려던 **최적화**였을 뿐인데, 그 최적화가
            //  실제로 한 일은 **남의 프로젝트 꼬리표를 영구히 날리는 것**이었다.
            //
            //  왜 위험하냐 — 이 판정은 **모든 PC 의 모든 탭**에서 5분마다 돈다. 그중 하나만
            //  ① 옛 코드를 쓰거나 ② 목록을 덜 받아 왔거나 ③ id 승자를 다르게 들고 있으면,
            //  그 한 번이 **팀 전체의 색인에서 항목을 지운다**. 실측(2026-11-09): 14:27~15:55
            //  사이에 `1__PqvJa3H`(김시윤)·`1xKwoKPW7n`(POLED) 두 항목이 사라졌는데,
            //  그때 지도·파일은 **둘 다 멀쩡했다**(두 id 모두 살아있는 파일로 풀렸다).
            //  즉 지운 쪽은 이 PC 가 아니라 **아직 새로고침 안 한 다른 클라이언트**였다.
            //  지우는 쪽은 한 번이면 되고, 되살리는 쪽은 사람이 매번 손으로 해야 한다 —
            //  **비대칭이 이렇게 크면 그 자동 삭제는 둘 자리가 아니다.**
            //
            //  진짜 유령(드라이브에서 직접 지운 프로젝트)은 앱의 `🗑️ 프로젝트 삭제` 가
            //  `_removeProjectIndexEntry`(js/04b)로 **그 id 하나만** 지운다 — 그게 올바른 자리다.
            if (ghostEntries.length || dupDropped.length) {
                validProjects = kept;          // ← 이번 매칭에서만 뺀다(파일은 안 건드린다)
                if (ghostEntries.length) console.warn('project_index.json 에서 지금 파일을 못 찾은 항목 '
                    + ghostEntries.length + '건 — **이번 매칭에서만 빼고 파일은 그대로 둡니다**:',
                    ghostEntries.map(function(p) { return p && p.file_name; }));
                if (dupDropped.length) console.warn('같은 파일을 가리키는 중복 항목 ' + dupDropped.length
                    + '건 — 이번 매칭에서만 하나로 봅니다:',
                    dupDropped.map(function(p) { return p && p.file_name; }));
            }
            // 🩹 [2026-11-09] **반대 방향도 본다 — 살아 있는 파일인데 항목이 없으면 되살린다.**
            //    위 블록은 "없는 파일의 항목"을 걸러내고, 이건 "항목 없는 파일"을 되살린다.
            //    막는 쪽(이 파일·백엔드 가드)은 **그 PC 가 최신이어야** 듣는데, 실측으로 낡은
            //    PC 한 대가 계속 지웠다(2026-11-09 17:34). 고치는 쪽은 남의 PC 를 안 기다린다.
            //    기다리지 않는다(fire-and-forget) — 이번 매칭은 `kept` 로 그대로 진행한다.
            window._indexSnapshotRemember && window._indexSnapshotRemember(projects);
            if (window._projectMixCheck) { try { window._projectMixCheck(kept); } catch (e) { /* 감지 실패는 무시 */ } } // 🧷 개요가 같은 두 파일(js/119)
            if (window._indexSelfHeal) {
                window._indexSelfHeal(realFiles, kept).catch(function(e) {
                    console.warn('[색인 복구] 호출 실패:', e && e.message);
                });
            }
        } catch (e) { console.warn('project_index.json 유효성 검증 실패 — 원본 목록 그대로 사용:', e.message); }

        // 💡 [2026-09-06] 실사용 데이터 확인 결과 — Summary 탭에 인치를 채운 뒤 저장(buildProjectIndexEntry의
        //    파일명 폴백 포함)해야만 project_index.json의 inch가 갱신되는데, 그 프로젝트를 다시 저장하기
        //    전까지는 예전에 저장된 빈 inch("")가 그대로 남아있다(SHUFFLER 3.0"/4.3", POLED 등 대부분 해당 —
        //    STELLAR32만 우연히 Summary 탭에 인치를 채워놔서 비어있지 않았을 뿐). 그 결과 매칭 프롬프트
        //    (_msBuildProjectMatchSection)의 "(N인치)" 표시와 토픽 프로파일 뷰어 카드 제목 양쪽 다 인치가
        //    안 보여서, 모델명이 같은 형제 프로젝트를 구분할 근거가 사라진다. 원본 저장을 기다리지 않고
        //    "읽는 시점"에 즉석으로 파일명에서 보정해서, 재저장 전에도 항상 정확히 표시/매칭되게 한다.
        if (window._inchFromFileName) {
            validProjects.forEach(function(p) {
                if (p && !p.inch) p.inch = window._inchFromFileName(p.file_name) || '';
            });
        }

        window._projectIndexCache = { data: validProjects, at: now };
        return validProjects;
    } catch(e) { console.warn('project_index.json 로드 실패:', e); return []; }
};

// 메일 제목+본문과 각 프로젝트 keywords 배열 대조 → 매칭된 프로젝트 배열 반환 (0개/1개/N개)
// 💡 3자 미만 키워드(예: 인치값 "32" 단독)는 오탐 위험이 커서 매칭 대상에서 제외
const MS_MIN_KEYWORD_LEN = 3;

// 대소문자·앞뒤공백만 관대하게 비교 (완전히 다른 이름/오타는 여기서 못 잡음 — Summary 탭 안내문으로 예방)
window._msNamesMatch = function(a, b) {
    return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
};

// 💡 [2026-08-20][AI 직접 매칭 v3] 예전엔 키워드 사전매칭으로 프로젝트를 먼저 좁혀놓고 AI에겐
//    후보가 2개 이상일 때만 판단을 맡겼음 — project_index.json 키워드 목록이 실제 업무 언어를
//    못 따라가면(노후화) AI가 좋은 배경정보 없이 시작하는 구조적 병목이었음.
//    → 키워드 사전 게이트를 없애고, 활성 프로젝트 전체(보통 20~30개 수준, 프롬프트에 다 넣어도
//      토큰 부담 적음)를 매번 AI에게 후보로 주고 AI가 직접 판단(+신뢰도)하게 통일.
//    최종 판정은 window._msResolveAiProjectMatch(task, candidatesForAI)에서 신뢰도 기준으로 확정.
// 💡 [B안 통일화] 어디서 호출하든(자동/일괄/단건) 동일한 로직으로 AI 프롬프트에 넣을 후보 목록을 결정하는 공용 함수
window._msResolveMatchAndContext = async function(mail) {
    // 💡 [2026-08-29 신규] 파일첨부/직접입력 탭(mfCallGemini 경유)도 여기 하나만 거쳐가므로, "완료"
    //    표시된 프로젝트 제외를 여기서 한 번만 적용하면 이 경로 전체(파일첨부+직접입력)에 다 적용된다.
    const projectList = window._msFilterCandidateProjects(await window._msLoadProjectIndex());
    const candidatesForAI = projectList.length ? projectList : null;
    // 💡 사전에 확정된 매칭이 없으므로 배경정보(contextOverride)도 항상 null —
    //    AI가 후보 목록을 보고 스스로 판단한 뒤, 결과(매칭신뢰도)로 사후 확정한다.
    return { projectTag: null, candidatesForAI, contextOverride: null };
};

// 💡 AI가 반환한 매칭신뢰도/주매칭프로젝트번호로 최종 projectTag를 확정하는 공용 헬퍼.
//    신뢰도 "상"만 자동배치급 matched로 승격하고, 그 외(중/하)는 사람 확인이 필요한 ambiguous로 남긴다.
//    (ms/mf/자동틱 3곳의 중복 로직을 여기로 통일 — 한 곳만 고치면 전체에 적용됨)
// 💡 [복수 프로젝트 매칭] 주매칭이 "상"으로 확정된 경우에만, AI가 별도로 확신한 추가 프로젝트를
//    extraCandidates로 함께 반환한다. 주매칭 자체가 불확실(중/하)하면 그 위에 추가매칭을 얹지 않고
//    무시한다(불확실한 기준 위에 더 쌓지 않기 위한 안전장치). 폭주 방지를 위해 최대 2개까지만 허용.
// ⭐ [2026-09-23 신규] 메일 1건의 업무를 자동으로 넣을 수 있는 프로젝트 수 상한(주매칭 포함).
//    추가매칭(서로 다른 독립 용건)·복수매칭(하나의 공통 이슈) 둘 다 이 숫자 하나를 쓴다.
//    넘으면 자동배치하지 않고 보관함 '대기'로 남겨 사람이 고르게 한다(과배분 방지선).
window.MAX_AUTO_PLACE_TARGETS = window.MAX_AUTO_PLACE_TARGETS || 5;

window._msResolveAiProjectMatch = function(task, candidatesForAI) {
    if (!task || !candidatesForAI || !candidatesForAI.length) return null;
    const conf = task['매칭신뢰도'];
    const pickedIdx = parseInt(task['주매칭프로젝트번호'], 10);
    // 💡 [2026-09-09 신규] AI가 매 건마다 반환하는 "매칭근거"(왜 이 신뢰도/후보를 골랐는지 1~2문장)를
    //    지금까진 confidence 판정에만 쓰고 버렸다 — 그래서 업무 보관함에서 "왜 하필 이 건이 대기(중/하
    //    신뢰도)인지" 사람이 알 방법이 없었다("관리번호 불일치라 신뢰도를 낮췄다" 같은 구체적 이유가
    //    이미 AI 응답에 있는데도 화면엔 후보 이름만 보임). projectTag에 함께 실어 TaskInbox 카드까지
    //    전달되게 한다(호출부: TaskInbox.add(task, {matchedProject: projectTag, ...})).
    const matchBasis = task['매칭근거'] || '';

    // 💡 [2026-09-07 신규 — 복수 프로젝트 공통 이슈] 주매칭을 0(단일 프로젝트로 못 좁힘)으로 두고도,
    //    AI가 "복수매칭후보목록"에 "같은 제품군 여러 모델처럼 공통으로 해당될 법한 후보"를 넓게
    //    짚어줬다면 그 후보 전부를 candidates로 살려 ambiguous 상태로 넘긴다 — 예전엔 pickedIdx가
    //    0이면 바로 아래에서 그냥 버려져(null 반환) "AMUSNET 3종 공통 이슈" 같은 메일이 후보를 하나도
    //    못 건진 채 미분류로 떨어졌다. 사람이 업무 보관함에서 후보들을 보고 체크박스로 골라 여러
    //    프로젝트에 한 번에 배분할 수 있게(다중 배분 UI 참고), 여기서는 정확히 하나로 좁히기보다
    //    관련 있을 법한 후보를 넓게 유지하는 쪽을 우선한다.
    if ((!pickedIdx || !conf) && Array.isArray(task['복수매칭후보목록']) && task['복수매칭후보목록'].length) {
        const multi = [];
        const seenMulti = new Set();
        task['복수매칭후보목록'].forEach(function(n) {
            const idx = parseInt(n, 10);
            if (idx >= 1 && idx <= candidatesForAI.length && !seenMulti.has(idx)) {
                seenMulti.add(idx);
                multi.push(candidatesForAI[idx - 1]);
            }
        });
        if (multi.length) {
            // ⭐ [2026-09-23 정책변경] 예전엔 공통이슈(복수 후보)를 신뢰도와 무관하게 무조건 ambiguous로
            //    내려보내 보관함 '대기'에만 쌓았다 — 그러면서 표시용 confidence엔 '상'이 그대로 실려
            //    "신뢰도가 상인데 왜 대기지?"의 가장 흔한 원인이었고, 실제로도 "AMUSNET 3종 공통 이슈"처럼
            //    사람이 보면 그냥 전부에 배분할 건을 매번 손으로 다시 누르고 있었다.
            //    → AI가 "상"으로 확신한 공통이슈는 matched로 승격해 후보 전부에 자동배치한다
            //    (첫 번째를 주매칭, 나머지를 extraCandidates로 — 이후 경로는 추가매칭과 완전히 동일).
            //    단, AI가 넓게 짚을수록 과배분 위험이 커지므로 window.MAX_AUTO_PLACE_TARGETS를 넘으면
            //    승격하지 않고 예전처럼 사람이 고르도록 대기(ambiguous)로 남긴다.
            if (conf === '상' && multi.length <= window.MAX_AUTO_PLACE_TARGETS) {
                return { status: 'matched', candidates: [multi[0]], extraCandidates: multi.slice(1),
                         multi: true, multiCount: multi.length, matchBasis: matchBasis, confidence: conf };
            }
            return { status: 'ambiguous', candidates: multi, extraCandidates: [], multi: true,
                     multiCount: multi.length, matchBasis: matchBasis, confidence: conf || '',
                     ambiguousReason: (conf === '상' ? 'multi_over_cap' : 'multi_low_conf') };
        }
    }

    if (!conf || !pickedIdx) return null;
    const picked = (pickedIdx >= 1 && pickedIdx <= candidatesForAI.length) ? candidatesForAI[pickedIdx - 1] : null;
    if (!picked) return null;

    let extraCandidates = [];
    if (conf === '상' && Array.isArray(task['추가매칭프로젝트번호목록'])) {
        const seen = new Set([pickedIdx]);
        task['추가매칭프로젝트번호목록'].forEach(function(n) {
            // ⭐ [2026-09-23] 상한을 공통 상수(window.MAX_AUTO_PLACE_TARGETS)로 통일 — 예전엔 여기만 총 3개 고정이었다
            if (extraCandidates.length >= window.MAX_AUTO_PLACE_TARGETS - 1) return;
            const idx = parseInt(n, 10);
            if (idx >= 1 && idx <= candidatesForAI.length && !seen.has(idx)) {
                seen.add(idx);
                extraCandidates.push(candidatesForAI[idx - 1]);
            }
        });
    }

    return conf === '상'
        ? { status: 'matched', candidates: [picked], extraCandidates: extraCandidates, matchBasis: matchBasis, confidence: conf }
        : { status: 'ambiguous', candidates: [picked], extraCandidates: [], matchBasis: matchBasis, confidence: conf };
};

// 💡 [매칭/점수 통일화] projectTag({status,candidates}) → 리스트 배지에 쓸 표시용 문자열
window._msProjectTagLabel = function(projectTag) {
    if (!projectTag) return null;
    if (projectTag.status === 'matched') {
        const c = projectTag.candidates[0];
        const name = c.model || c.customer || '매칭됨';
        const extra = (projectTag.extraCandidates && projectTag.extraCandidates.length)
            ? ` (+${projectTag.extraCandidates.length}개 프로젝트 추가매칭)` : '';
        return name + (c.inch ? ` (${c.inch}인치)` : '') + extra;
    }
    return `❓후보 ${projectTag.candidates.length}개`;
};

// 💡 점수 등급 이모지 — 자동틱과 동일 기준(커트라인 이상 🔴 / 60% 이상 🟡 / 미만 ⚪)
window._msScoreGrade = function(total, cutline) {
    return total >= cutline ? '🔴' : (total >= cutline * 0.6 ? '🟡' : '⚪');
};

// 💡 [업무 담당구분] AI가 메일 분석 시 판정한 담당구분(예: "LCM")을 Summary 탭에 이미 등록된
//    프로젝트 멤버 필드로 매핑해서 실제 담당자 이름/이메일을 찾아준다.
//    - 고정 구분(PM/기구/HW/FW/BLU/TSP/LCM/Slimming/Cutting/Tooling)은 projectMeta 필드로 바로 매핑
//    - 자유 구분(영업/CS/FA 등)은 Summary "프로젝트 멤버-3(자유추가)"에서 역할명에 해당 키워드가
//      포함된 행을 찾아 사용 (자유추가는 역할명이 사람마다 다르게 입력되므로 키워드 포함 매칭)
window._MS_CATEGORY_FIELD_MAP = {
    'PM':       { name: '프로젝트담당자', email: '프로젝트담당자이메일' },
    '기구':     { name: '기구담당자',     email: '기구담당자이메일' },
    'HW':       { name: 'HW담당자',       email: 'HW담당자이메일' },
    'FW':       { name: 'FW담당자',       email: 'FW담당자이메일' },
    'BLU':      { name: 'Module담당자',   email: 'Module담당자이메일' },
    'TSP':      { name: 'TSP담당자',      email: 'TSP담당자이메일' },
    'LCM':      { name: 'LCM담당자',      email: 'LCM담당자이메일' },
    'Slimming': { name: 'Slimming담당자', email: 'Slimming담당자이메일' },
    'Cutting':  { name: 'Cutting담당자',  email: 'Cutting담당자이메일' },
    'Tooling':  { name: 'Tooling담당자',  email: 'Tooling담당자이메일' }
};
// 💡 [2026-08-25] "담당구분"이 이제 "HW, FW"처럼 콤마로 구분된 복수 값일 수 있음(메일 하나에
//    실질적으로 두 영역이 걸친 경우만 AI가 최대 2개까지 기재 — 프롬프트에서 엄격히 제한).
//    배지/담당자 표시는 여전히 "대표 담당자 한 명"이 필요하므로, 앞에서부터 순서대로 실제 등록된
//    담당자를 찾아 맨 처음 매칭되는 값을 대표로 반환한다(전부 미등록이면 null).
// 🐛 [2026-11-17 버그수정, 사용자 제보] 지금까지 pm/members3를 무조건 window.projectMeta/
// window.tabData에서만 읽어서, "다른(지금 안 열려있는) 프로젝트"로 업무를 배치하는 헤드리스
// 경로(_msAutoRegisterToProject·distSendTaskToTargets·inboxDistExecute)에서 이 함수를 그대로
// 쓰면 지금 화면에 열려있는 엉뚱한 프로젝트의 담당자 매핑이 적용됐다(배치 자체는 대상 프로젝트에
// 정상적으로 되지만, 담당자만 조용히 뒤바뀜 — 오류 없이 넘어가는 종류의 버그). pmOverride/
// members3Override를 주면 그 프로젝트 기준으로 풀고, 생략하면 기존처럼 현재 열린 프로젝트
// 기준(호환 유지).
window._msResolveCategoryAssignee = function(category, pmOverride, members3Override) {
    const raw = (category || '').toString().trim();
    if (!raw || raw === '미분류') return null;
    const parts = raw.split(',').map(function(s) { return s.trim(); }).filter(Boolean);
    const pm = pmOverride || window.projectMeta || {};
    const members3 = members3Override || (window.tabData && window.tabData.projectMembers3) || [];
    for (let i = 0; i < parts.length; i++) {
        const cat = parts[i];
        const fixed = window._MS_CATEGORY_FIELD_MAP[cat];
        if (fixed) {
            const name = (pm[fixed.name] || '').toString().trim();
            if (name) return { category: cat, name: name, email: (pm[fixed.email] || '').toString().trim() };
        }
        // 자유추가 멤버(프로젝트 멤버-3)에서 역할명 키워드로 검색
        const hit = members3.find(function(m) { return m && m.role && m.role.indexOf(cat) !== -1 && m.name; });
        if (hit) return { category: cat, name: hit.name.toString().trim(), email: (hit.email || '').toString().trim() };
    }
    return null;
};

window._msFilterMyProjects = function(projectList) {
    const me = window.currentUserName || '';
    const mine = projectList.filter(p => window._msNamesMatch(p.assignee, me));
    if (mine.length === 0) {
        console.warn(`⚠️ [메일 자동처리] 담당자 필터 결과 0건 — currentUserName("${me}")과 일치하는 프로젝트 없음. ` +
            `Summary 탭 "프로젝트 담당자" 입력값 확인 필요. (전체 등록 프로젝트: ${projectList.length}개)`);
    }
    return mine;
};

// 💡 [버그B 수정] 키워드를 공백 기준 토큰으로 쪼개서, 순서 상관없이 토큰이 전부 들어있으면 매칭
//    예: 키워드 "4.3\" Shuffler" ↔ 본문 "Shuffler Display 4.3\"" → 어순 달라도 매칭됨
window._msKeywordMatches = function(haystack, kw) {
    const tokens = String(kw).toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) return false;
    return tokens.every(t => haystack.includes(t));
};

// 💡 [2026-08-29 신규] "완료"로 표시된 프로젝트를 메일 매칭 후보에서 빼는 공용 필터 — 키워드 사전매칭
//    (_msMatchProjects, 바로 아래)과 AI 직접매칭(완전자동 tick / 파일첨부·메일서버 배치분석이 candidatesForAI를
//    만드는 지점, msCallGemini 호출 직전) 양쪽에서 공용으로 쓴다. 한 곳만 고치면 다른 경로가 여전히 완료
//    프로젝트를 후보로 넘겨서 오매칭이 재발할 수 있으므로, 매칭 후보 목록을 만드는 모든 지점에서 이 함수를
//    거치게 한다. [설정 → 메일 자동배치 설정 → 수집설정 → "완료 프로젝트도 수집 대상에 포함"]을 켜면 그대로 통과.
window._msFilterCandidateProjects = function(projectList) {
    const includeCompleted = !!(window.getMailAutoCollectCompleted && window.getMailAutoCollectCompleted());
    return includeCompleted ? (projectList || []) : (projectList || []).filter(function(p) { return !p.completed; });
};

window._msMatchProjects = function(mail, projectList) {
    const haystack = ((mail.subject || '') + ' ' + (mail.body || '')).toLowerCase();
    // 💡 [버그A 수정] 담당자 필터를 여기서 제거 — 전체 프로젝트 대상으로 후보를 추림.
    //    "내 프로젝트가 아니면 후보에서 빠지는" 문제를 근본적으로 없앰.
    //    자동배치(완전자동) 시점에만 "내 담당인지"를 별도로 체크함(_autoMailFetchTick 참고)

    // 1차: 키워드 매칭 + 프로젝트별 매칭된 키워드 중 가장 긴(구체적인) 것 기록
    const scored = window._msFilterCandidateProjects(projectList)
        .map(p => {
            const matched = (p.keywords || []).filter(kw =>
                kw && String(kw).length >= MS_MIN_KEYWORD_LEN && window._msKeywordMatches(haystack, kw)
            );
            const maxLen = matched.reduce((m, kw) => Math.max(m, String(kw).length), 0);
            return { project: p, matched, maxLen };
        })
        .filter(s => s.matched.length > 0);

    if (scored.length <= 1) return scored.map(s => s.project);

    // 💡 [구체적 키워드 우선] 여러 프로젝트가 후보에 걸렸을 때, 가장 긴(구체적) 키워드로 매칭된
    //    후보만 남기고, 짧은/공용 키워드만 걸린 후보는 제외 — "SHUFFLER"(공용) 때문에
    //    "SHUFFLER 4.3"(구체적)까지 같이 ambiguous 되던 문제 해결
    const globalMax = Math.max(...scored.map(s => s.maxLen));
    const filtered = scored.filter(s => s.maxLen === globalMax);
    return filtered.map(s => s.project);
};

// ─── [메일 자동처리 ④] 우선순위 점수 — 규칙(직급/외부고객/긴급키워드/커스텀키워드/수신방식/중요도헤더) + AI(마감임박도/업무영향도) ──
const MS_INTERNAL_DOMAIN = 'kortek.co.kr';
const MS_CUSTOM_KEYWORD_SCORE = 7;

window._msFindSenderTitle = function(senderStr) {
    const email = window._msParseSenderEmail(senderStr);
    const ab = (window.tabData || {}).addressBook || [];
    const found = ab.find(p => (p.email || '').toLowerCase() === email);
    return found ? (found.title || found.직함 || '') : '';
};

window._msComputeRuleScore = function(mail, priorityConfig) {
    let score = 0;
    const breakdown = {};

    const title = window._msFindSenderTitle(mail.sender);
    if (title && priorityConfig.titleScores[title]) {
        breakdown.title = priorityConfig.titleScores[title];
        score += breakdown.title;
    }

    const fromEmail = window._msParseSenderEmail(mail.sender);
    const domain = fromEmail.split('@')[1] || '';
    if (domain && domain !== MS_INTERNAL_DOMAIN) {
        breakdown.external = priorityConfig.externalCustomerScore;
        score += breakdown.external;
    }

    const haystack = ((mail.subject || '') + ' ' + (mail.body || '')).toLowerCase();
    let urgentScore = 0;
    (priorityConfig.urgentKeywords || []).forEach(kw => {
        if (kw.word && haystack.includes(String(kw.word).toLowerCase())) urgentScore += (kw.score || 0);
    });
    if (urgentScore) { breakdown.urgentKeywords = urgentScore; score += urgentScore; }

    if (mail.isToMe) { breakdown.recipient = priorityConfig.toMeScore; score += priorityConfig.toMeScore; }
    else if (mail.isCcMe) { breakdown.recipient = priorityConfig.ccMeScore; score += priorityConfig.ccMeScore; }

    if (mail.importance) { breakdown.importanceHeader = priorityConfig.importanceHighScore; score += priorityConfig.importanceHighScore; }

    return { score, breakdown };
};

window._msComputeTotalScore = function(mail, task, priorityConfig) {
    const rule = window._msComputeRuleScore(mail, priorityConfig);
    const deadline = task && task.마감일임박도 ? parseInt(task.마감일임박도, 10) || 0 : 0;
    const impact = task && task.업무영향도 ? parseInt(task.업무영향도, 10) || 0 : 0;
    const total = Math.max(0, Math.min(100, rule.score + deadline + impact));
    return { total, breakdown: Object.assign({}, rule.breakdown, { deadline, impact }) };
};

// ─── [완전자동] 커트라인 이상 → Gantt 자동배치 + 알림 자동설정 ──
//    기존 "다른 프로젝트로 전송"(inboxDistExecute) 로직을 헤드리스로 재구성 — DOM 의존 없음
// ⭐ [2026-09-23 성능] 현재 열린 프로젝트에 연달아 배치될 때 재계산·저장을 묶는 코얼레서.
//    자동배치 1건의 진짜 비용은 행 삽입이 아니라 그 뒤에 따라오는 두 가지다:
//      · recalculateSchedules() → 끝에서 pushUndoSnapshot()이 globalData 전체를 딥카피(최대 50개 보관)
//      · saveToGoogleDrive()    → 프로젝트 파일 통째 업로드
//    메일 자동수집 틱은 메일마다 이 함수를 fire-and-forget으로 부르므로, 한 번에 여러 통이 매칭되면
//    그 횟수만큼 정지가 반복된다(사용자 제보: "몇 분마다 몇 초씩 멈춘다").
//    → 먼저 예약된 마무리가 있으면 거기에 "합류"만 하고(타이머를 리셋하지 않는다 — 리셋하면
//      4초 간격으로 들어오는 호출 때문에 영영 안 끝난다), 창이 닫힐 때 한 번만 재계산+저장한다.
//    사람이 직접 누른 단건 전송은 기다리게 하면 안 되므로 호출부에서 {coalesce:false}로 즉시 저장한다.
window.MS_FINALIZE_COALESCE_MS = window.MS_FINALIZE_COALESCE_MS || 10000;

window._msRunCurrentProjectFinalize = async function() {
    try {
        window.recalculateSchedules();
        // recalculateSchedules는 내부에서 setTimeout으로 실제 계산을 미룬다 — 저장 전에 한 틱
        // 양보해 계산이 끝난 상태를 저장하고, 그 사이에 UI도 한 번 숨을 쉬게 한다.
        await new Promise(function(r) { setTimeout(r, 300); });
        if (window._tpCheckAutoRegen) window._tpCheckAutoRegen();
        const saved = await window.saveToGoogleDrive({ suppressAlert: true });
        if (!saved) {
            console.warn('[메일 자동처리] 묶음 저장이 막힘:', window._lastSaveBlockReason || 'unknown');
            if (window._saveLocalBackup) {
                window._saveLocalBackup('mail-auto-register-save-blocked: ' + String(window._lastSaveBlockReason || 'unknown').slice(0, 80));
            }
        }
        return !!saved;
    } catch (e) {
        console.warn('[메일 자동처리] 묶음 마무리 실패:', e.message);
        return false;
    }
};

window._msScheduleCurrentProjectFinalize = function() {
    if (window._msFinalizeTimer) return; // 이미 예약됨 — 이번 건도 그 회차에 같이 저장된다
    window._msFinalizeTimer = setTimeout(function() {
        window._msFinalizeTimer = null;
        window._msRunCurrentProjectFinalize();
    }, window.MS_FINALIZE_COALESCE_MS);
};

// 💡 예약된 마무리를 지금 당장 실행 — 일괄 작업이 끝난 직후, 탭이 숨겨질 때처럼
//    "더 기다릴 이유가 없는" 시점에 호출한다(저장 안 된 채로 창이 닫히는 것 방지).
window._msFlushCurrentProjectFinalize = async function() {
    if (!window._msFinalizeTimer) return null;
    clearTimeout(window._msFinalizeTimer);
    window._msFinalizeTimer = null;
    return await window._msRunCurrentProjectFinalize();
};
document.addEventListener('visibilitychange', function() {
    if (document.visibilityState === 'hidden') window._msFlushCurrentProjectFinalize();
});

// ⭐ [2026-09-23 성능] opts.deferRefresh — 지금 열려있는 프로젝트에 여러 건을 연속으로 넣을 때
//    한 건마다 recalculateSchedules()(→ globalData 전체 딥카피 Undo 스냅샷, 최대 50개 보관)와
//    saveToGoogleDrive()(프로젝트 통째 업로드)가 돌아 화면이 통째로 멈추는 문제가 있었다
//    (사용자 제보: "다른 기능을 쓸 수 없을 정도로 무거움"). true면 행 삽입만 하고
//    재계산·렌더·저장은 호출부가 마지막에 "한 번"만 하도록 단단히 미룬다.
// ⚡ [2026-11-30] 열려 있지 않은 프로젝트에 넣는 배치 — **같은 파일은 묶어서 한 번 받아 한 번 쓴다.**
//    시작 측정기(js/85) 첫 실측: 메일 자동수집이 _msAutoRegisterToProject 를 6분에 59번 불렀고, 건마다
//    그 프로젝트 파일 전체(STELLAR32 5.8MB)를 받아 풀고 → 행 하나 넣고 → 통째로 다시 올렸다(올리기 36회 합계 696초,
//    여러 개가 동시에 — 백엔드 CPU 최대 215%). 같은 파일을 동시에 고쳐 쓰면 나중 것이 앞 것을 덮을 수도 있었다
//    (충돌 검사 → 다시 받기로 겨우 막았다).
//    → 파일마다 줄을 세운다: 짧게(MS_HEADLESS_BATCH_MS) 모은 뒤 한 번 받고, 모인 건을 **차례대로** 넣고, 한 번 올린다.
//      그 파일에 쓰는 중에 온 건은 다음 묶음으로(같은 파일을 동시에 쓰지 않는다). 사람이 누른 건(coalesce:false)은 안 기다린다.
//    각 건을 넣는 방식은 예전 한 건 경로와 같다 — 넣기 전마다 날짜 재계산·중복 검사를 그 묶음에서 방금 넣은 행까지 보고 한다
//    (예전엔 파일을 다시 받아서 보던 것). 파일 여러 개를 동시에 쓰는 수는 MS_HEADLESS_MAX_PARALLEL 로 막는다.
//    집계: window._msHlStats (calls = 부른 수, uploads = 실제 올린 수). 검증 tests/headless-batch.browser.js
window.MS_HEADLESS_BATCH_MS = window.MS_HEADLESS_BATCH_MS || 2500;
window.MS_HEADLESS_MAX_PARALLEL = window.MS_HEADLESS_MAX_PARALLEL || 2;
window.MS_HEADLESS_MAX_JOBS = window.MS_HEADLESS_MAX_JOBS || 40;   // 한 묶음 상한(넘으면 다음 묶음)
window._msHlQueues = window._msHlQueues || {};
window._msHlStats = window._msHlStats || { calls: 0, batches: 0, uploads: 0, maxBatch: 0 };
(function () {
    let running = 0;
    const waiters = [];
    function acquire() { if (running < window.MS_HEADLESS_MAX_PARALLEL) { running++; return Promise.resolve(); } return new Promise(function (r) { waiters.push(r); }); }
    function release() { const w = waiters.shift(); if (w) w(); else running = Math.max(0, running - 1); }
    function schedule(fid, q) {
        if (q.timer || q.busy || !q.pending.length) return;
        const urgent = q.pending.some(function (j) { return j.opts && j.opts.coalesce === false; });
        q.timer = setTimeout(function () { q.timer = null; flush(fid, q); }, urgent ? 0 : window.MS_HEADLESS_BATCH_MS);
    }
    async function flush(fid, q) {
        if (q.busy || !q.pending.length) return;
        q.busy = true;
        const jobs = q.pending.splice(0, window.MS_HEADLESS_MAX_JOBS);
        await acquire();
        let results;
        try { results = await window._msHeadlessWriteBatch(fid, jobs); }
        catch (e) { results = jobs.map(function () { return { ok: false, reason: (e && e.message) || String(e) }; }); }
        finally { release(); }
        jobs.forEach(function (j, i) { try { j.resolve(results[i] || { ok: false, reason: 'no_result' }); } catch (e) { /* 무시 */ } });
        q.busy = false;
        schedule(fid, q);
    }
    window._msHeadlessEnqueue = function (fid, job) {
        window._msHlStats.calls++;
        const q = window._msHlQueues[fid] || (window._msHlQueues[fid] = { pending: [], timer: null, busy: false });
        return new Promise(function (resolve) {
            job.resolve = resolve;
            q.pending.push(job);
            // 사람이 누른 건이 이미 걸린 타이머 뒤에서 기다리지 않게 — 급한 건이 오면 타이머를 지금으로 당긴다
            if (q.timer && job.opts && job.opts.coalesce === false) { clearTimeout(q.timer); q.timer = null; }
            schedule(fid, q);
        });
    };
})();

// 한 묶음 쓰기: 받기 1회 → 건마다 넣기(예전 한 건 경로와 같은 순서) → 충돌 검사 → 올리기 1회.
// 충돌(그 사이 다른 쪽이 파일을 고침)이면 예전처럼 **한 번만** 처음부터 다시 받는다.
window._msHeadlessWriteBatch = async function (driveFileId, jobs, attempt) {
    attempt = attempt || 0;
    const tokenObj = gapi.client.getToken();
    const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
    if (!token) return jobs.map(function () { return { ok: false, reason: 'no_token' }; });
    window._msHlStats.batches++;
    if (jobs.length > window._msHlStats.maxBatch) window._msHlStats.maxBatch = jobs.length;

    const metaResp    = await gapi.client.drive.files.get({ fileId: driveFileId, fields: 'modifiedTime', supportsAllDrives: true });
    const contentResp = await gapi.client.drive.files.get({ fileId: driveFileId, alt: 'media', supportsAllDrives: true });
    const saveData = contentResp.result;
    if (!saveData || !saveData.globalData || !saveData.colIdx) return jobs.map(function () { return { ok: false, reason: 'bad_structure' }; });

    const rows = saveData.globalData.map(function(obj) {
        let row = obj.data;
        for (let k in obj) { if (k !== 'data') row[k] = obj[k]; }
        return row;
    });
    saveData.distributions = saveData.distributions || [];
    saveData.changeLogs = saveData.changeLogs || [];

    const results = [];
    let inserted = 0, wantRegen = false, metaChanged = false;
    // ⚡ [2026-12-02 앱 실측 19:27] 받기 → 건마다 넣기 → 문자열 만들기가 **한 덩어리**로 돌아 메일 자동 배치 중 2.3초 프레임·6.7초 멈춤이
    //    났다(넣기 한 건 = 그 프로젝트 1,100행 일정 다시 계산). 건 사이에 화면에 차례를 넘긴다 — rows·saveData 는 이 함수 것이라
    //    그 사이 아무도 안 건드리고, 같은 파일은 줄(busy)이 동시에 안 쓴다. 타이머가 아니라 메시지로 넘긴다
    //    (창이 뒤에 있으면 setTimeout 은 1초 이상으로 늘어진다).
    const _yield = function () { return new Promise(function (r) { try { const ch = new MessageChannel(); ch.port1.onmessage = function () { r(); }; ch.port2.postMessage(0); } catch (e) { r(); } }); };
    for (const j of jobs) {
        await _yield();
        try {
            const task = j.task, mailRaw = j.mailRaw;
            // 🏷 [2026-12-03] 사람이 배치하면서 고른 키워드 — 이 프로젝트의 메일키워드 칸에 같은 쓰기로 싣는다(행이 이미 있어도)
            if (j.opts && j.opts.addKeywords && j.opts.addKeywords.length) {
                saveData.projectMeta = saveData.projectMeta || {};
                if (window._msMergeMailKeywords(saveData.projectMeta, j.opts.addKeywords)) metaChanged = true;
            }
            // 넣기 전마다 다시 계산 — 이 묶음에서 방금 넣은 행까지 보고 자리를 정한다(예전엔 파일을 다시 받아서 보던 것)
            window.computeCalcDatesForRows(rows.slice(1), saveData.colIdx);
            const l0s = window.buildL0SectionInfo(rows, saveData.colIdx);
            const chosenL0 = window.pickL0SectionByDate(l0s, task['시작일'] || '') || '__END__';
            const built = window.buildMailTaskRow(task, rows, saveData.colIdx, mailRaw,
                { projectMeta: saveData.projectMeta, members3: (saveData.tabData && saveData.tabData.projectMembers3) || [] });
            if (!built.row) { results.push({ ok: true, label: window._t('이미 배치됨', 'already placed'), alreadyPlaced: true }); continue; }
            if (j.setAlarm) built.row._알림 = true; // 💡 커트라인 이상일 때만 자동알람(D-7/3/1) 대상으로 설정
            const posInfo = window.computeL0InsertPos(rows, saveData.colIdx, chosenL0, task['시작일'], true, mailRaw && mailRaw.date);
            const pos = posInfo.pos;
            if (chosenL0 !== '__END__' && saveData.colIdx.devStage !== -1) built.row[saveData.colIdx.devStage] = chosenL0;
            rows.splice(pos, 0, built.row);

            const nowIso = new Date().toISOString();
            const userName = window.currentUserName || '비로그인 (로컬)';
            const distUid = 'd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
            saveData.distributions.push({
                uid: distUid, inboxUid: j.uid,
                task: JSON.parse(JSON.stringify(task)),
                taskName: built.taskName, targetL0: chosenL0,
                insertedAt: nowIso, by: userName, source: '메일자동처리(커트라인)', processed: false,
                mailRaw: mailRaw || null // 🐛 [2026-09-12] 다른 팀원 세션의 자동 병합 경로도 "원문 보기"를 살리도록 원장에 보존
            });
            saveData.changeLogs.push({
                time: new Date().toLocaleString('ko-KR'), userName: userName,
                rowName: pos, colName: '행 조작', rowNameIsIndex: true, oldVal: '없음',
                newVal: `메일 자동처리(커트라인)로 자동 배치: ${built.taskName}`
            });
            inserted++;
            if (!(j.opts && j.opts.noTopicRegen)) wantRegen = true;
            results.push({ ok: true, label: posInfo.previewLabel, targetL0: chosenL0 });
        } catch (e) {
            results.push({ ok: false, reason: (e && e.message) || String(e) });
        }
    }
    if (!inserted && !metaChanged) return results; // 넣은 게 없으면 올리지 않는다(이미 배치됨·실패만 — 키워드만 바뀌었으면 올린다)

    // ✅ [A: 토픽 자동갱신 - 헤드리스] — 묶음당 한 번. 기본은 끔(MAIL_ROUTING_POLICY.headlessTopicRegen, 2026-11-23:
    //    배치 한 건이 AI 재생성에 몇 분씩 묶였다). 일괄 처리(opts.noTopicRegen)만 모인 묶음은 건너뛴다.
    const _hlRegen = !!(window.MAIL_ROUTING_POLICY && window.MAIL_ROUTING_POLICY.headlessTopicRegen);
    if (window._tpMaybeAutoRegen && wantRegen && _hlRegen) {
        try {
            const _tpProfile = await window._tpMaybeAutoRegen(driveFileId, rows, saveData.colIdx, saveData.projectMeta || {});
            if (_tpProfile) saveData.topicProfile = _tpProfile;
        } catch (_tpErr) { console.warn('[토픽 자동갱신] 헤드리스 갱신 실패(무시):', _tpErr); }
    }

    await _yield();
    saveData.globalData = rows.map(function(row) {
        let o = { data: Array.from(row) };
        for (let k in row) { if (k.startsWith('_')) o[k] = row[k]; }
        return o;
    });

    // 💡 충돌 검사 — PATCH 직전 재확인, 충돌 시 1회만 처음부터 다시
    const checkResp = await gapi.client.drive.files.get({ fileId: driveFileId, fields: 'modifiedTime', supportsAllDrives: true });
    if (checkResp.result.modifiedTime !== metaResp.result.modifiedTime) {
        if (attempt >= 1) return results.map(function (r) { return (r.ok && !r.alreadyPlaced) ? { ok: false, reason: 'conflict_retry_exhausted' } : r; });
        return await window._msHeadlessWriteBatch(driveFileId, jobs, attempt + 1);
    }

    const boundary = 'ms_auto_register_boundary';
    // 🧾 [2026-11-23] 다른 프로젝트 파일에 **내용만** 쓴다 — 이름(name)은 보내지 않는다(옛 이름으로 파일이 둘로 갈라졌다, LNW_SHUFFLER_04.3).
    const metadata = { mimeType: 'application/json' };
    const body = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
               + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(saveData)
               + "\r\n--" + boundary + "--";
    window._msHlStats.uploads++;
    const resp = await fetch('https://www.googleapis.com/upload/drive/v3/files/' + driveFileId + '?uploadType=multipart&supportsAllDrives=true', {
        method: 'PATCH',
        headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'multipart/related; boundary="' + boundary + '"' },
        body: body
    });
    const file = await resp.json().catch(function () { return null; });
    if (resp.ok && file && file.id) return results;
    return results.map(function (r) { return (r.ok && !r.alreadyPlaced) ? { ok: false, reason: 'upload_failed' } : r; });
};

window._msAutoRegisterToProject = async function(uid, task, driveFileId, fileName, mailRaw, attempt, setAlarm, opts) {
    opts = opts || {};
    try {
        // 💡 지금 브라우저에 열려있는 바로 그 프로젝트면, Drive 직접쓰기 대신 화면(globalData)에 바로 꽂고
        //    즉시 저장 — 헤드리스로 Drive만 건드리면 화면이 예전 상태로 남아있다가, 사용자가 저장할 때
        //    방금 자동배치한 내용이 통째로 덮어써져서 사라지는 심각한 문제가 생김
        if (driveFileId === window.currentDriveFileId && globalData && globalData.length) {
            try {
                // ⭐ [2026-09-23] 중복 삽입 방지 — 저장이 한 번 실패해 '대기'로 남은 건을 재시도할 때
                //    같은 메일이 두 번 꽂힐 수 있었다. 상세내용의 [출처] 태그는 메일 1통당 고유하므로
                //    그걸로 이미 들어있는지 확인하고, 있으면 성공으로 간주해 상태만 정리하게 한다.
                const _detail = String(task['상세내용'] || '');
                const _tagIx = _detail.indexOf('[출처]');
                const _srcTag = _tagIx === -1 ? '' : _detail.slice(_tagIx).split(String.fromCharCode(10))[0].trim();
                if (_srcTag && colIdx && colIdx.content !== -1) {
                    for (let _i = 1; _i < globalData.length; _i++) {
                        const _r = globalData[_i];
                        if (_r && String(_r[colIdx.content] || '').indexOf(_srcTag) !== -1) {
                            console.info('[자동배치] 이미 같은 메일이 배치돼 있어 건너뜀:', _srcTag.slice(0, 60));
                            return { ok: true, label: window._t('이미 배치됨', 'already placed'), alreadyPlaced: true };
                        }
                    }
                }
                const l0s = window.buildL0SectionInfo(globalData, colIdx);
                const chosenL0 = window.pickL0SectionByDate(l0s, task['시작일'] || '') || '__END__';
                const built = window.buildMailTaskRow(task, undefined, undefined, mailRaw);
                if (!built.row) return { ok: true, label: window._t('이미 배치됨', 'already placed'), alreadyPlaced: true };
                if (setAlarm) built.row._알림 = true;
                const posInfo = window.computeL0InsertPos(globalData, colIdx, chosenL0, task['시작일'], true, mailRaw && mailRaw.date);
                const pos = posInfo.pos;
                if (chosenL0 !== '__END__' && colIdx.devStage !== -1) built.row[colIdx.devStage] = chosenL0;
                globalData.splice(pos, 0, built.row);
                logChange(pos, -1, "없음", `메일 자동처리(완전자동)로 배치: ${built.taskName}`);
                // ⭐ [2026-09-23 성능] 여러 건을 연속 배치하는 중이면 여기서 재계산·저장을 하지 않고
                //    호출부가 마지막에 한 번만 하게 한다(스냅샷·업로드가 N배로 누적되는 것을 막음).
                if (opts.deferRefresh) return { ok: true, label: posInfo.previewLabel, targetL0: chosenL0, deferred: true };
                // ⭐ [2026-09-23 성능] 호출부가 직접 묶지 않는 경로(메일 자동수집 틱 등)는 여기서
                //    코얼레싱해 준다 — 연달아 들어오는 배치들을 한 번의 재계산+저장으로 모은다.
                //    행은 이미 globalData에 들어갔으므로 화면에는 다음 재계산 때 반영되고,
                //    저장이 막히면 로컬 백업 + 콘솔 경고를 남긴다(조용히 삼키지 않음).
                if (opts.coalesce !== false) {
                    window._msScheduleCurrentProjectFinalize();
                    return { ok: true, label: posInfo.previewLabel, targetL0: chosenL0, pendingSave: true };
                }
                window.recalculateSchedules();
                if (window.renderGantt) window.renderGantt();
                // ✅ [A: 토픽 자동갱신] AI 업무 5개 추가마다 현재 프로젝트 프로파일 백그라운드 재생성
                if (window._tpCheckAutoRegen) window._tpCheckAutoRegen();
                // 🐛 [2026-09-11 버그 수정] 완전자동 모드에서 메일이 여러 통 연달아 매칭되면 이 함수가
                //    메일 한 통마다(수십 초 간격) 호출되는데, suppressAlert 없이 saveToGoogleDrive()를
                //    부르는 바람에 Summary 필수 항목(모델명 등)을 수정 중이라 잠깐 비어 있으면 메일이
                //    매칭될 때마다 "필수 정보를 입력하세요" alert이 반복해서 튀어나왔다. 헤드리스 자동
                //    처리 경로이므로 alert 대신 조용히 넘어가고(작업 자체는 이미 globalData에 반영됨 —
                //    다음 저장 때 같이 저장됨), 막힌 경우에만 로컬 백업으로 안전장치를 남긴다.
                const _saveOk = await window.saveToGoogleDrive({ suppressAlert: true }); // 💡 화면에 즉시 반영 + 곧바로 Drive 저장까지
                // 💡 백업 사유는 실제 차단 사유(window._lastSaveBlockReason — 필수정보 누락일 수도, 네트워크/
                //    인증 실패일 수도 있음)를 그대로 남겨서 나중에 로컬 백업만 보고도 원인을 알 수 있게 함.
                if (!_saveOk && window._saveLocalBackup) {
                    window._saveLocalBackup('mail-auto-register-save-blocked: ' + String(window._lastSaveBlockReason || 'unknown').slice(0, 80));
                }
                return { ok: true, label: posInfo.previewLabel, targetL0: chosenL0 };
            } catch (e) { return { ok: false, reason: 'current_project_insert_failed: ' + e.message }; }
        }

        const tokenObj = gapi.client.getToken();
        const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
        if (!token) return { ok: false, reason: 'no_token' };
        // ⚡ [2026-11-30] 같은 파일로 가는 배치는 묶어서 **한 번 받아 한 번 쓴다** — _msHeadlessEnqueue 참고.
        //    결과는 예전처럼 이 호출 한 건의 것만 돌려준다(부르는 쪽 계약 그대로).
        return await window._msHeadlessEnqueue(driveFileId, { uid: uid, task: task, mailRaw: mailRaw, setAlarm: setAlarm, opts: opts, fileName: fileName });
    } catch (e) { return { ok: false, reason: e.message }; }
};

// 🏷 [2026-12-03 사용자 요청 "사람이 특정 프로젝트로 수동 배치할 때 키워드를 같이 보내 등록"] 보관함 카드에서 사람이 고른
//    단어(js/14c _tiKwSel)를 그 카드가 배치되는 프로젝트의 메일키워드로 등록한다 — 사람이 고른 배치가 곧 승인이다(학습은 사람 승인 후).
//    ① 다른 프로젝트: 행을 넣는 같은 쓰기에 projectMeta.메일키워드를 싣는다(_msHeadlessWriteBatch, opts.addKeywords)
//    ② 열린 프로젝트·색인: _msAppendProjectKeyword(색인 항목 + 열린 시트의 메일키워드) — 색인만 쓰면 그 프로젝트를
//       다음에 저장할 때 메일키워드 칸으로 색인이 다시 만들어져 사라지므로 ①이 필요하다.
//    배치가 실패하면 고른 단어는 카드에 남는다(다시 배치할 때 같이 간다).
window._msMergeMailKeywords = function(pm, kws) {
    if (!pm || !kws || !kws.length) return false;
    const cur = window._parseMailKeywords ? window._parseMailKeywords(pm.메일키워드) : String(pm.메일키워드 || '').split(',').map(function(x) { return x.trim(); }).filter(Boolean);
    let changed = false;
    kws.forEach(function(k) {
        k = String(k || '').trim();
        if (k && !cur.some(function(c) { return String(c).toLowerCase() === k.toLowerCase(); })) { cur.push(k); changed = true; }
    });
    if (changed) pm.메일키워드 = cur.join(', ');
    return changed;
};
(function () {
    const core = window._msAutoRegisterToProject;
    window._msAutoRegisterToProject = async function(uid, task, driveFileId, fileName, mailRaw, attempt, setAlarm, opts) {
        const kws = (uid && window._tiKwPeek) ? window._tiKwPeek(uid) : [];
        if (kws.length) opts = Object.assign({}, opts || {}, { addKeywords: kws });
        const r = await core.call(this, uid, task, driveFileId, fileName, mailRaw, attempt, setAlarm, opts);
        if (kws.length && r && r.ok) {
            if (window._tiKwClear) window._tiKwClear(uid);
            let n = 0;
            for (const k of kws) { try { if (await window._msAppendProjectKeyword(driveFileId, k)) n++; } catch (e) { /* 아래에서 알린다 */ } }
            if (window.showToast) window.showToast(n === kws.length
                ? window._t('🏷 키워드 등록: ' + kws.join(', ') + ' → ' + (fileName || ''), '🏷 Keywords added: ' + kws.join(', ') + ' → ' + (fileName || ''))
                : window._t('⚠️ 키워드 ' + kws.length + '개 중 ' + n + '개만 색인에 등록됐습니다(프로젝트 파일엔 들어감) — 다음 저장 때 반영됩니다',
                            '⚠️ Only ' + n + ' of ' + kws.length + ' keywords reached the index (saved in the project file) — applied on next save'), n === kws.length ? 'success' : 'warning', 5000);
        }
        return r;
    };
})();

// 💡 [복수 프로젝트 매칭] 같은 메일 업무를 여러 프로젝트에 각각 등록할 때 공용으로 쓰는 헬퍼.
//    "한 uid가 여러 프로젝트를 가리키는" 구조 변경 대신, 프로젝트마다 독립된 TaskInbox 항목(uid)을 만들어
//    각자 상태/이력을 따로 추적한다(기존 "uid=1건=1프로젝트" 설계를 그대로 유지). targets[0]이 주매칭, 나머지가
//    AI가 "상" 신뢰도로 확신한 추가매칭(최대 2개, _msResolveAiProjectMatch에서 이미 캡 걸림).
//    onEachDone(target, result, idx)는 대상 하나가 끝날 때마다(성공/실패 무관) 호출됨.
// 🧠 [2026-11-21 메모리] 수신 본문은 메모리 큐(_msResults)·보관함(mailRaw.body2000)에 **통째로** 머물렀다
//    (실측 보관함 항목 1건 mailRaw 13.5KB, 큐는 저장할 때만 1,500자로 줄였다). AI 가 보는 길이는 기본 2,000자
//    (`gantt_ai_mail_maxlen`, 사람이 올릴 수 있다)라 그 2배+여유를 두고 받는 즉시 잘라 둔다. 전문은 NAS .eml 에 있다.
window.MS_BODY_KEEP_CHARS = window.MS_BODY_KEEP_CHARS || 8000;
window._msTrimMailBodies = function(list) {
    const keep = Math.max(window.MS_BODY_KEEP_CHARS, (window.getAiMailMaxLen ? window.getAiMailMaxLen() : 2000) * 2);
    (list || []).forEach(function(m) {
        if (m && typeof m.body === 'string' && m.body.length > keep) m.body = m.body.slice(0, keep) + '\n…(이하 생략 — 원문은 .eml)';
    });
    return list;
};
// 🔑 [2026-11-21] "이 메일이 이미 보관함에 있나" — 네 곳에 복사돼 있던 fileName 비교를 한 곳으로.
//    열쇠(key)가 양쪽에 있으면 열쇠로, 아니면 fileName 으로(옛 항목·옛 백엔드 호환).
window._msMailAlreadyInInbox = function(mailLike) {
    if (!window.TaskInbox || !mailLike) return false;
    const key = mailLike.key || '';
    const fn = mailLike.fileName || '';
    // 🪶 [2026-11-30] 처리 끝난 지 오래돼 보관함에서 뺀 카드도 메일 열쇠는 남아 있다(js/14c _compactDone) — 다시 넣지 않는다
    if (window.TaskInbox.hasDoneKey && window.TaskInbox.hasDoneKey(key, fn)) return true;
    // ⚡ [2026-11-30 시작 측정] 메일마다 보관함 전체(1.8~5MB)를 JSON.parse 했다 — 앱을 켜고 1초 안에 150~220번,
    //    합 2.7~5초 화면 멈춤. 열쇠 목록을 한 번 만들어 두고 **보관함이 바뀌면 버린다**(save 를 감싼 판 · 다른 탭은
    //    storage 이벤트 · 그래도 놓친 쓰기를 위해 3초 수명). 판정 규칙은 위 그대로: 열쇠가 양쪽에 있으면 열쇠로, 아니면 fileName.
    const ix = window._msInboxMailIndex();
    if (key && ix.keys.has(key)) return true;
    return !!fn && ix.noKeyNames.has(fn) || (!key && !!fn && ix.names.has(fn));
};
window._msInboxMailIndex = function() {
    const TI = window.TaskInbox;
    if (!TI._mailIxWrapped && typeof TI.save === 'function') {
        const orig = TI.save;
        TI.save = function() { window._msInboxMailIx = null; try { return orig.apply(this, arguments); } finally { window._msInboxMailIx = null; } };
        TI._mailIxWrapped = true;
        window.addEventListener('storage', function(e) { if (!e.key || e.key === TI.KEY) window._msInboxMailIx = null; });
    }
    const c = window._msInboxMailIx;
    if (c && (Date.now() - c.at) < 3000) return c;
    // keys: 열쇠 있는 카드의 열쇠 · names: 모든 카드의 fileName · noKeyNames: 열쇠 **없는** 카드의 fileName
    const ix = { at: Date.now(), keys: new Set(), names: new Set(), noKeyNames: new Set() };
    TI.load().forEach(function(it) {
        const mr = it && it.mailRaw; if (!mr) return;
        if (mr.key) ix.keys.add(mr.key);
        if (mr.fileName) { ix.names.add(mr.fileName); if (!mr.key) ix.noKeyNames.add(mr.fileName); }
    });
    window._msInboxMailIx = ix;
    return ix;
};
// 🧭 [2026-11-21] 보관함에 새로 넣은 항목을 **같은 규칙**으로 바로 배치한다 — 일괄재분석·단건재분석 경로가
//    "상" 이어도 자동배치하지 않아 대기 97건 중 87건이 거기서 나왔다(실측). 자동틱과 같은 조건(완전자동 모드·
//    matched·날짜 확정)이면 배치하고, 아니면 대기로 남긴다. 반환: 'placed'|'pending'|'failed'.
window._msAutoPlaceNewInboxItem = async function(task, projectTag, mailRawObj, howLabel) {
    const newUid = window.TaskInbox.load()[0].uid; // add()는 unshift라 맨 앞이 방금 추가한 항목
    if (!(window.isAutoRegisterEnabled && window.isAutoRegisterEnabled())) return 'pending';
    if (!projectTag || projectTag.status !== 'matched') return 'pending';
    const target = projectTag.candidates && projectTag.candidates[0];
    if (!target || !target.drive_file_id) return 'pending';
    const hasValidDate = !String(task['시작일'] || '').includes('날짜확인필요') && !String(task['완료일'] || '').includes('날짜확인필요');
    if (!hasValidDate) return 'pending';
    try {
        const result = await window._msAutoRegisterToProject(newUid, task, target.drive_file_id, target.file_name, mailRawObj, 0, false, { coalesce: false });
        if (result && result.ok) {
            window.TaskInbox.setStatus(newUid, '자동배치됨', { type: howLabel || '메일자동배치', target: target.file_name, at: new Date().toISOString() });
            return 'placed';
        }
        if (window._ibMarkAutoPlaceFail) window._ibMarkAutoPlaceFail(newUid, (result && result.reason) || 'unknown');
        return 'failed';
    } catch (e) {
        if (window._ibMarkAutoPlaceFail) window._ibMarkAutoPlaceFail(newUid, e.message);
        return 'failed';
    }
};

window._msRegisterToProjectTargets = function(targets, task, mailRawObj, sourceLabel, alarmWorthy, historyType, onEachDone) {
    targets.forEach(function(target, idx) {
        if (!target || !target.drive_file_id) { if (onEachDone) onEachDone(target, { ok: false, reason: 'no_drive_file_id' }, idx); return; }
        const isExtra = idx > 0;
        window.TaskInbox.add(task, {
            source: isExtra ? `${sourceLabel} [추가매칭: ${target.model || target.customer || target.file_name}]` : sourceLabel,
            mailRaw: mailRawObj,
            matchedProject: { status: 'matched', candidates: [target] },
            alarmWorthy: !!alarmWorthy
        });
        const newUid = window.TaskInbox.load()[0].uid; // add()는 unshift라 항상 맨 앞이 방금 추가한 항목
        window._msAutoRegisterToProject(newUid, task, target.drive_file_id, target.file_name, mailRawObj, 0, !!alarmWorthy)
            .then(function(result) {
                if (result.ok) {
                    window.TaskInbox.setStatus(newUid, '자동배치됨', { type: historyType, target: target.file_name, at: new Date().toISOString() });
                    // ✅ [토픽 신호] 배치 성공 → 해당 프로젝트의 topicKeywords Drive 갱신 (30초 디바운스)
                    //    PC가 꺼져도 Drive에 남아있어 다른 사용자도 혜택을 받음
                    if (window._tpAppendMailSignal) window._tpAppendMailSignal(target.drive_file_id, task, mailRawObj);
                } else {
                    // ⭐ [2026-09-23] 예전엔 여기서 warn 한 줄만 남기고 끝이라 다시 시도되는 일이 없었다 —
                    //    실패를 항목에 기록해 두면 유휴 스윕(_ibAutoPlaceSweep)이 백오프 간격으로 재시도한다.
                    if (window._ibMarkAutoPlaceFail) window._ibMarkAutoPlaceFail(newUid, result.reason);
                    console.warn('[메일 자동처리] 자동배치 실패, TaskInbox 대기 상태로 유지(재시도 예약):', result.reason);
                }
                if (onEachDone) onEachDone(target, result, idx);
            });
    });
};

// 💡 [완전자동] mail_mode='full'이면 메일서버/파일첨부 탭(수동 분석)도 자동틱과 동일 기준으로
//    TaskInbox 대기 없이 바로 Gantt에 등록 — 매칭 확정(단일후보) + 내 담당 + 날짜확정일 때만.
//    (그 외엔 기존처럼 TaskInbox '대기'로 쌓여서, 사람이 [✅매칭전송]/[📤다른 프로젝트]로 직접 처리)
//    💡 [복수 프로젝트 매칭] AI가 "상" 신뢰도로 확신한 추가 프로젝트가 있으면(item._projectTag.extraCandidates)
//    같은 업무를 그 프로젝트들에도 각각 독립적으로 등록한다(최대 총 3개 프로젝트).
//    반환: true면 완전자동 처리를 "시도"함(성공여부는 비동기), false면 조건 미충족으로 건너뜀
window._msTryFullAutoRegister = function(item, mailRawObj, onDone) {
    const taskName = (item && item.task && item.task['업무명']) || '(제목없음)';
    const skip = function(reason) { console.info(`[메일 완전자동] 건너뜀 (${reason}): "${taskName}"`); return false; };

    if (!(window.isAutoRegisterEnabled && window.isAutoRegisterEnabled())) return skip('완전자동 모드 아님');
    if (!item || !item.task) return skip('AI 분석 결과 없음');
    if (!item._projectTag || item._projectTag.status !== 'matched') return skip(`매칭 미확정(status=${item._projectTag ? item._projectTag.status : '없음'})`);
    const primary = (item._projectTag.candidates || [])[0];
    if (!primary || !primary.drive_file_id) return skip('매칭 후보에 drive_file_id 없음');
    const hasValidDate = !String(item.task['시작일'] || '').includes('날짜확인필요')
        && !String(item.task['완료일'] || '').includes('날짜확인필요');
    if (!hasValidDate) return skip('날짜확인필요 상태');
    // 💡 [정책 변경] 완전자동은 "내 담당" 여부와 무관하게, 매칭이 단일 확정되면 그 프로젝트로 바로 배치한다.
    //    TaskInbox(업무 보관함)는 매칭 자체가 안 된(프로젝트 미등록/미분류) 업무만 남기는 용도로 좁힌다.

    const extraTargets = (item._projectTag.extraCandidates || []).filter(function(t) { return t && t.drive_file_id; });
    const targets = [primary].concat(extraTargets);
    console.info(`[메일 완전자동] 등록 시도: "${taskName}" → ${targets.map(function(t) { return t.file_name; }).join(', ')}`);
    const srcLabel = `${item._scoreGrade || ''}${item._score != null ? item._score + '점 ' : ''}메일분석(${item.project || primary.model || ''})`;

    let doneCount = 0;
    window._msRegisterToProjectTargets(targets, item.task, mailRawObj, srcLabel, item._alarmWorthy, '메일완전자동', function(target, result) {
        doneCount++;
        const multiSuffix = targets.length > 1 ? window._t(` (${doneCount}/${targets.length}개 프로젝트)`, ` (${doneCount}/${targets.length} projects)`) : '';
        if (result.ok) {
            if (window.showToast) window.showToast(window._t(
                `🎯 "${taskName}" 완전자동 배치 완료 → ${target.file_name}${multiSuffix} (${result.label || ''})`,
                `🎯 "${taskName}" auto-placed → ${target.file_name}${multiSuffix} (${result.label || ''})`
            ), 'info');
        } else {
            if (window.showToast) window.showToast(window._t(
                `⚠️ "${taskName}" → ${target ? target.file_name : '?'} 완전자동 등록 실패 (${result.reason || '알 수 없는 오류'}) — 보관함에서 [✅매칭전송]으로 직접 처리해주세요.`,
                `⚠️ "${taskName}" → ${target ? target.file_name : '?'} auto-registration failed (${result.reason || 'unknown error'}) — please handle it manually from the Inbox with [✅ Send matched].`
            ), 'error');
        }
        if (doneCount === targets.length) {
            item.registered = true;
            item.selected = false;
            if (onDone) onDone();
        }
    });
    return true;
};

// ─── [메일 자동처리 ①] 자동 수집 틱 — 저장된 계정으로 백그라운드 수집, 기존 큐에 append만 ──
window._autoMailFetchTick = async function() {
    // 💡 [중복 메일 버그 수정] 메일 1건당 AI 분석에 4초+ 걸려 신규 메일이 많으면 한 틱 실행 시간이
    //    스케줄러 점검 주기(60초, _startMailAutoScheduler)보다 길어질 수 있음. 마지막 수집시각(MS_LAST_AUTO_FETCH_KEY)은
    //    틱이 "끝날 때"만 갱신되므로, 이전 틱이 아직 안 끝난 상태에서 스케줄러가 또 틱을 실행시키면
    //    두 틱이 같은 신규 메일을 각자 중복 없다고 판단해 미분류 큐(_msResults)에 동시에 쌓는다.
    //    → 재진입 가드로 이전 틱이 실행 중이면 새 틱을 건너뛴다.
    // 🐛🐛 [2026-10-22, 사용자 제보 "자동 메일 수집이 안 된다"] 아래 조건들은 그동안 **조용히**
    //    return 해서, 안 되는 이유를 사람도 나중의 나도 알 수 없었다(백엔드는 멀쩡한데 수집만 안 됨).
    //    → 건너뛴 이유를 남긴다. 같은 이유가 반복될 땐 한 번만 적는다(콘솔 도배 방지).
    //    `window._msAutoSkip` 에 마지막 상태가 남으므로 콘솔에서 바로 확인할 수 있다.
    const _skip = function (why, detail) {
        window._msAutoSkip = { why: why, detail: detail || '', at: new Date().toISOString() };
        if (window._msAutoSkipLast !== why) {
            window._msAutoSkipLast = why;
            console.info('[메일 자동수집] 건너뜀 — ' + why + (detail ? ' (' + detail + ')' : ''));
            if (window._issueLog) {
                try {
                    window._issueLog({ domain: 'mail', kind: 'auto_fetch_skipped', route: 'auto-tick',
                                       result: { errorRaw: why }, env: { detail: String(detail || '') } });
                } catch (e) { /* 기록 실패가 수집을 막지는 않는다 */ }
            }
        }
        return undefined;
    };
    if (window._msAutoTickRunning) return _skip('이전 수집이 아직 진행 중');
    // 🐛 [2026-09-22 버그수정, 사용자 제보] "🔴 메일 자동배치 OFF"로 꺼놔도 이 백그라운드 틱은
    //    mail_mode를 전혀 확인하지 않아서 계속 POP3 조회 + 메일마다 AI 분석을 돌리고 있었다 —
    //    페이지를 열어만 둬도(로그인 정보 저장돼 있으면) 사람이 "오늘 쓴 적 없는데" AI 할당량이
    //    소진되는 원인 중 하나였음. OFF일 땐 조회 자체를 시작하지 않는다(등록 방식만 다르게
    //    하려던 mail_mode를 실제로 완전히 존중하도록 통일).
    if (window.isMailAutoProcessEnabled && !window.isMailAutoProcessEnabled()) {
        return _skip('메일 자동배치가 꺼져 있음(🔴 OFF)', 'mail_mode=' + (localStorage.getItem('mail_mode') || '(기본 full)'));
    }
    // 🗄️ [2026-11-30] 보관함 본체가 NAS 로 옮겨져, 불러오기 전엔 이 탭의 보관함이 비어 있다 — 그때 수집하면
    //    "이미 보관함에 있는 메일"을 몰라 같은 카드를 또 만든다. 불러올 때까지(보통 몇 초) 기다린다.
    if (window.TaskInbox && window.TaskInbox.isReady && !window.TaskInbox.isReady()) {
        return _skip('업무 보관함을 NAS 에서 아직 불러오는 중');
    }
    window._msAutoTickRunning = true;
    // 📬 [2026-12-11 사용자 요청 "보내기/받기 수동 버튼"] 진행 상황과 마지막 결과를 남긴다 — 보관함의 📬 받기 칩이
    //    "받는 중 → 분석 중 3/7" 을 보여 주고, 끝나면 몇 통이 들어왔는지 알린다(js/14c _tiFetchNow).
    const _res = window._msAutoLastResult = { at: Date.now(), done: false, fetched: 0, fresh: 0, analyzed: 0, inInbox: 0, team: 0, discard: 0, newSender: 0 };
    window._msAutoSetProgress('fetch');
    try {
    // 🔑 [2026-11-04] 수동 수집과 **같은 계정**을 쓴다. 예전엔 여기만 2026-08-31 에 죽은
    //    `ms_saved_*` 를 읽어서, 그때 저장해 둔 낡은 비밀번호로 1분마다 로그인하고 있었다.
    const _cred = window._msCredentials();
    const savedUser = _cred.user;
    const password = _cred.pass;
    if (!_cred.ok) {
        return _skip('메일 계정이 설정돼 있지 않음', '알람 설정 ▸ 이메일 서버 설정에서 계정·비밀번호를 저장하세요');
    }
    // 🔒 한 번 거부당했으면 사람이 설정을 다시 저장할 때까지 **더 두드리지 않는다**(계정 잠금).
    const _blk = window._msAuthBlock();
    if (_blk) {
        return _skip('메일 로그인이 거부되어 자동수집을 멈춤', (_blk.why || '') + ' — 알람 설정에서 계정을 다시 저장하면 다시 시도합니다');
    }
    window._msAutoSkip = null; window._msAutoSkipLast = '';   // 여기까지 왔으면 정상 진행

    // 마지막 자동수집 시각 이후 ~ 오늘까지 (없으면 오늘 하루만)
    const lastAt = localStorage.getItem(MS_LAST_AUTO_FETCH_KEY);
    const fmt = d => d.toISOString().split('T')[0];
    // ⏪ [2026-12-03 사용자 제보 "9·10·11월 지난 메일을 왜 또 분석·배치하나"] 며칠 앱을 안 연 PC 는 마지막 수집일부터
    //    오늘까지를 **통째로** 받아 메일마다 AI 분석을 돌렸다(실측: 장영익 PC 가 11-25~12-02 메일 153통을 한 번에).
    //    자동수집이 따라잡는 기간은 MS_AUTO_CATCHUP_DAYS(데이터)까지만 — 그보다 오래된 메일은 메일 서버 탭에서
    //    기간을 지정해 사람이 받는다(건너뛴 사실은 토스트로 한 번 알린다).
    const _catch = Math.max(0, Number(window.MS_AUTO_CATCHUP_DAYS) || 0);
    const _floor = new Date(Date.now() - _catch * 86400000);
    let startDate = lastAt ? fmt(new Date(lastAt)) : fmt(new Date());
    if (_catch && startDate < fmt(_floor)) {
        const _skipFrom = startDate;
        startDate = fmt(_floor);
        console.warn('[메일 자동수집] 마지막 수집(' + _skipFrom + ')이 오래돼 ' + startDate + ' 부터만 받습니다');
        if (window.showToast) window.showToast('⏪ ' + window._t(
            '마지막 자동수집(' + _skipFrom + ')이 오래돼 최근 ' + _catch + '일(' + startDate + '~) 메일만 받습니다 — 그 전 메일은 메일 서버 탭에서 기간을 지정해 받으세요.',
            'Last auto-collection (' + _skipFrom + ') is old — fetching only the last ' + _catch + ' days (' + startDate + '~). Fetch older mail from the Mail Server tab.'), 'info', 10000);
    }
    const endDate    = fmt(new Date());
    // 📬 [2026-12-11 사용자 요청 "새 메일만 받기"] 지난번에 끝까지 처리한 IMAP UID — 그보다 새 메일만 받는다(백엔드 _fetch_mail_imap).
    //    같은 계정·같은 받는 서버일 때만 쓰고, 기억은 이 틱이 **끝까지 처리했을 때만** 바꾼다(finally). 옛 백엔드는 이 값을 무시한다.
    const _recvHost = ((window.loadAlarmSettings ? window.loadAlarmSettings() : {}).smtp || {}).recvHost || '';
    let _uidMem = null;
    try { _uidMem = JSON.parse(localStorage.getItem(window.MS_IMAP_UID_KEY) || 'null'); } catch (e) { _uidMem = null; }
    if (!_uidMem || _uidMem.user !== savedUser || (_uidMem.host || '') !== _recvHost) _uidMem = null;

    try {
        const res = await fetch(`${MS_SERVER_URL}/fetch-mail`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                mailUser: savedUser, mailPw: password,
                startDate, endDate,
                keyword: '', keywordFrom: '', keywordBody: '',
                maxCount: 500,
                protocol: window._msShouldForcePop3() ? 'pop3' : '',
                recvHost: _recvHost,
                sinceUid: _uidMem ? _uidMem.uid : null,
                uidValidity: _uidMem ? _uidMem.uv : null
            })
        });
        const data = await res.json();
        // 🐛🐛 [2026-10-22 실사용 버그수정] 백엔드가 **오류**를 돌려줘도 "새 메일 없음"과 똑같이
        //    취급해 마지막 수집 시각만 갱신하고 끝냈다. 그래서 IMAP 권한 오류로 한 건도 못 받는
        //    동안에도 화면상 "방금 수집함"으로 보였고, 사람은 **아무 신호도 받지 못했다**.
        //    → 오류는 시각을 갱신하지 않고(다음 틱에서 같은 구간 재시도) 사유를 드러낸다.
        if (data.status !== 'success') {
            const _why = (data && data.message) ? String(data.message) : '메일 수집 실패(사유 미상)';
            // ⚠️ 인증 거부는 **다음 틱에 또 하면 안 된다** — 서버가 실패를 세고 있을 수 있다.
            //    문구가 아니라 백엔드가 준 `auth` 플래그로 판단한다(문구는 바뀐다).
            if (data && data.auth) {
                window._msSetAuthBlock(_why);
                if (window.showToast) {
                    window.showToast('⛔ ' + window._t(
                        '메일 로그인이 거부되어 자동수집을 멈췄습니다 — 알람 설정 ▸ 이메일 서버 설정에서 계정을 확인하고 다시 저장해주세요.',
                        'Mail login was rejected; auto-collection stopped — check the account in Alarm Settings and save again.'),
                        'warning', 12000);
                }
            }
            window._msAutoSkip = { why: _why, detail: 'backend', at: new Date().toISOString() };
            console.warn('[메일 자동수집] 백엔드 오류:', _why);
            if (window._issueLog) {
                try {
                    window._issueLog({ domain: 'mail', kind: 'auto_fetch_error', route: '/fetch-mail',
                                       result: { errorRaw: _why } });
                } catch (e) { /* 기록 실패가 흐름을 막지 않게 */ }
            }
            if (window.showToast) window.showToast('⚠️ ' + _why, 'error');
            return;
        }
        // 📡 어느 경로로 받았는지 남긴다 — IMAP이 막혀 POP3로 넘어간 것을 사람이 알 수 있어야 한다.
        if (data.proto) {
            window._msAutoProto = { proto: data.proto, fallback: data.fallback || null, at: new Date().toISOString() };
            if (data.fallback) console.info('[메일 자동수집] POP3로 폴백:', data.fallback);
        }
        _res.fetched = (data.data || []).length;
        // 🔎 [2026-12-15 사용자 제보 "다른 사용자는 받기를 눌러도 방금 온 메일을 못 가져온다"] 서버가 준 가장 최근 메일을
        //    남긴다 — 그게 기다리던 메일이 아니면 메일함(INBOX)에 아직 없는 것이다(웹메일 규칙이 하위 폴더로 옮기면 IMAP·POP3 둘 다 못 본다).
        try {
            let _lt = null;
            (data.data || []).forEach(m => { if (m && m.date && (!_lt || String(m.date) > String(_lt.date))) _lt = m; });
            _res.latest = _lt ? { date: String(_lt.date), subject: String(_lt.subject || ''), sender: String(_lt.sender || '') } : null;
            _res.proto = data.proto || '';
        } catch (e) { _res.latest = null; }
        if (data.uidValidity && data.maxUid != null) {
            _res.uidNext = { user: savedUser, host: _recvHost, uv: String(data.uidValidity), uid: Number(data.maxUid) || 0 };
            _res.uidFiltered = !!data.uidFiltered;
        }
        if (!data.data || !data.data.length) {
            localStorage.setItem(MS_LAST_AUTO_FETCH_KEY, new Date().toISOString());
            _res.done = true;
            return;
        }
        window._msTrimMailBodies(data.data);

        // 💡 [2026-08-24 버그 수정] fileName 기준 중복 제거 — 백엔드 /fetch-mail이 날짜(day) 단위로만
        //    필터링해서(시:분:초 없음), 하루 안에서는 자동틱이 돌 때마다 그날 메일 전체를 매번 다시
        //    받아온다. 이전엔 _msResults(매칭/미분류 큐)만 "이미 처리함" 판정 기준으로 써서, 폐기(discard)나
        //    신규발신자(new_sender)로 분류된 메일은 여기 안 들어가므로 다음 틱에서 "처음 보는 메일"로
        //    오인돼 Stage0 필터를 다시 타고 또 폐기 큐에 쌓이는 사고가 있었음(같은 메일이 규칙에 반복해서
        //    걸리며 계속 늘어남). 세 큐(미분류/매칭·폐기·신규발신자) 전부를 "이미 처리한 메일" 판정에 포함한다.
        window._msResults = window._msResults || [];
        const discardedNames = (JSON.parse(localStorage.getItem(MS_DISCARD_QUEUE_KEY) || '[]')).map(r => r.fileName);
        const newSenderNames = (JSON.parse(localStorage.getItem(MS_NEW_SENDER_QUEUE_KEY) || '[]')).map(r => r.fileName);
        // 🔑 [2026-11-21] 열쇠(key)가 있으면 열쇠로 가른다 — fileName(날짜+제목 20자)은 같은 날 같은
        //    스레드 답장이 전부 같은 이름이라(실측 8.5% 충돌) 두 번째 메일이 여기서 조용히 버려졌다.
        //    열쇠가 없는 옛 항목·옛 백엔드는 예전처럼 fileName 으로.
        const existingKeys = new Set([
            ...window._msResults.map(r => r.key).filter(Boolean),
            ...(JSON.parse(localStorage.getItem(MS_DISCARD_QUEUE_KEY) || '[]')).map(r => r.key).filter(Boolean),
            ...(JSON.parse(localStorage.getItem(MS_NEW_SENDER_QUEUE_KEY) || '[]')).map(r => r.key).filter(Boolean)
        ]);
        const existingNames = new Set([
            ...window._msResults.map(r => r.fileName),
            ...discardedNames,
            ...newSenderNames
        ]);
        let dedupedMails = data.data.filter(m => m.key ? !existingKeys.has(m.key) : !existingNames.has(m.fileName));
        // 👥 [2026-12-03 사용자 결정] AI 분석 **전에** 두 가지를 더 거른다 — 예전엔 분석이 끝난 뒤에야 보관함을 봤고,
        //    팀원이 이미 배치한 메일은 아예 안 봤다(실측: 같은 메일 123장을 두 사람 PC 가 각자 AI 분석).
        //    ① 내 보관함에 이미 있는 메일(대기열은 오래된 처리 건부터 덜어 내므로 거기 없을 수 있다)
        //    ② 팀 배치 기록에 누가 이미 배치한 메일(js/74 mailRouteTeamPlaced) — 프로젝트 파일엔 이미 들어가 있다.
        //       기록을 못 읽으면 거르지 않는다(놓치는 쪽보다 두 번 분석하는 쪽이 낫다).
        const _inInbox = dedupedMails.filter(m => window._msMailAlreadyInInbox(m));
        dedupedMails = dedupedMails.filter(m => _inInbox.indexOf(m) === -1);
        let _teamPlaced = {};
        try { if (window.mailRouteTeamPlaced) _teamPlaced = await window.mailRouteTeamPlaced(dedupedMails.map(m => m.key).filter(Boolean)); } catch (e) { _teamPlaced = {}; }
        const _byTeam = dedupedMails.filter(m => m.key && _teamPlaced[m.key]);
        dedupedMails = dedupedMails.filter(m => _byTeam.indexOf(m) === -1);
        if (_inInbox.length || _byTeam.length) {
            window._msTeamSkipped = { at: new Date().toISOString(), inbox: _inInbox.length, team: _byTeam.length,
                                      list: _byTeam.slice(0, 50).map(m => ({ subject: m.subject, by: _teamPlaced[m.key].by, file: _teamPlaced[m.key].fname })) };
            console.info('[메일 자동수집] AI 분석 건너뜀 — 내 보관함에 있음 ' + _inInbox.length + '건 · 팀원이 이미 배치 ' + _byTeam.length + '건 (window._msTeamSkipped)');
        }
        _res.inInbox = _inInbox.length; _res.team = _byTeam.length;
        // 누가 먼저 배치했는지 — 받기 결과에 "팀원 배치 N(이름)" 으로 보여 준다(조용히 '이미 받은 메일'에 섞이지 않게)
        _res.teamBy = {};
        _byTeam.forEach(m => { const _b = (_teamPlaced[m.key] && _teamPlaced[m.key].by) || '?'; _res.teamBy[_b] = (_res.teamBy[_b] || 0) + 1; });
        _res.teamList = _byTeam.slice(0, 5).map(m => ({ subject: String(m.subject || ''), date: String(m.date || ''), by: (_teamPlaced[m.key] && _teamPlaced[m.key].by) || '', file: (_teamPlaced[m.key] && _teamPlaced[m.key].fname) || '' }));
        if (!dedupedMails.length) {
            localStorage.setItem(MS_LAST_AUTO_FETCH_KEY, new Date().toISOString());
            _res.done = true;
            return;
        }

        // 💡 [메일 자동처리 ②] Stage 0 필터 — discard(폐기)/new_sender(보류)/pass(AI분석 진행)
        const newMails = [];
        const newSenderBatch = [];
        const discardBatch = []; // 💡 [신규] 폐기도 카운트만 하지 않고 로그로 남겨 검토 가능하게 함
        dedupedMails.forEach(mail => {
            const verdict = window._msStage0Filter(mail);
            if (verdict.action === 'discard') { discardBatch.push(Object.assign({ filteredReason: verdict.reason }, mail)); return; }
            if (verdict.action === 'new_sender') {
                newSenderBatch.push(Object.assign({ filteredReason: verdict.reason }, mail));
                return;
            }
            newMails.push(mail);
        });
        if (newSenderBatch.length) window._msSaveNewSenderQueue(newSenderBatch);
        if (discardBatch.length) window._msSaveDiscardQueue(discardBatch);
        const discardCount = discardBatch.length;
        _res.discard = discardCount; _res.newSender = newSenderBatch.length; _res.fresh = newMails.length;

        if (!newMails.length) {
            localStorage.setItem(MS_LAST_AUTO_FETCH_KEY, new Date().toISOString());
            _res.done = true;
            if ((discardCount || newSenderBatch.length) && window.showToast) {
                window.showToast(window._currentLang === 'en'
                    ? `🧹 Filtered out: ${discardCount} discarded, ${newSenderBatch.length} new-sender held`
                    : `🧹 필터링: 폐기 ${discardCount}건, 신규발신자 보류 ${newSenderBatch.length}건`, 'info');
            }
            return;
        }

        const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
        // 💡 [2026-08-29 신규] "완료" 표시된 프로젝트는 완전자동 매칭 후보에서도 미리 제외
        //    (_msFilterCandidateProjects — 설정에서 끄면 그대로 통과).
        const projectList = window._msFilterCandidateProjects(await window._msLoadProjectIndex()); // 💡 Stage 1: 매칭용 인덱스 1회 로드
        const priorityConfig = await window.loadPriorityConfig(); // 💡 [④] 우선순위 점수 설정 로드
        let addedCount = 0;
        window._msAutoSetProgress('analyze', 0, newMails.length);

        for (const mail of newMails) {
            // 💡 [AI 직접 매칭] 키워드 사전매칭 없이, 활성 프로젝트 전체를 후보로 AI에게 넘겨 판단시킴
            const candidatesForAI = projectList.length ? projectList : null;

            let item;
            if (!apiKey) {
                item = {
                    idx: window._msResults.length, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [],
                    subject: mail.subject, sender: mail.sender, date: mail.date, body: mail.body,
                    project: null, _projectTag: null,
                    task: null, selected: false, registered: false, error: 'API키 미설정'
                };
            } else {
                try {
                    const task = await msCallGemini(apiKey, {
                        subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date,
                        body: mail.body, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [], reply: mail.reply || ''
                    }, candidatesForAI, null);

                    // 💡 AI가 반환한 매칭신뢰도/주매칭프로젝트번호로 최종 확정 (ms/mf와 동일 공용 헬퍼)
                    const resolvedProjectTag = window._msResolveAiProjectMatch(task, candidatesForAI);
                    if (resolvedProjectTag && resolvedProjectTag.status === 'matched') {
                        console.log(`[메일 자동처리] AI 맥락판단으로 프로젝트 확정: "${mail.subject.substring(0,30)}" → ${resolvedProjectTag.candidates[0].model} (신뢰도 상)`);
                    }

                    item = {
                        idx: window._msResults.length, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [],
                        subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date, body: mail.body,
                        project: window._msProjectTagLabel(resolvedProjectTag), _projectTag: resolvedProjectTag,
                        task, selected: !!task, registered: false,
                        error: !task ? 'AI분석실패' : null,
                        matchReason: (task && task['매칭근거']) || '' // 💡 [2026-09-01 신규] "왜 이 프로젝트로(또는 미분류로) 판단했는지" AI 근거 — 미분류 큐에서 노출
                    };
                } catch(e) {
                    item = {
                        idx: window._msResults.length, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [],
                        subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date, body: mail.body,
                        project: null, _projectTag: null,
                        task: null, selected: false, registered: false, error: e.message
                    };
                }
                await new Promise(r => setTimeout(r, 4000)); // 기존 수동 흐름과 동일한 API 호출 간격
            }

            // 💡 [메일 자동처리] 프로젝트가 매칭됐고 AI 추출까지 성공한 건만 개인 TaskInbox로 자동 이동
            //    (미분류는 프로젝트를 모르니 보관함에 넣지 않고 로컬 큐에만 남김 — 검토 큐 UI에서 노출 예정)
            //    💡 fileName 기준 중복 체크 — 큐가 초기화돼도(캐시삭제 등) 같은 메일이 보관함에 재등록되지 않도록
            const finalProjectTag = item._projectTag;
            if (item.task && finalProjectTag && window.TaskInbox) {
                if (!window._msMailAlreadyInInbox(mail)) {
                    // 💡 [④] 우선순위 점수 계산 — 라벨 맨 앞에 등급 표시
                    const scoreResult = window._msComputeTotalScore(mail, item.task, priorityConfig);
                    const grade = scoreResult.total >= priorityConfig.cutline ? '🔴' : (scoreResult.total >= priorityConfig.cutline * 0.6 ? '🟡' : '⚪');
                    const candidateNames = finalProjectTag.candidates.map(function(c) { return c.model || c.customer; }).join(', ');
                    const sourceLabel = finalProjectTag.status === 'ambiguous'
                        ? `${grade}${scoreResult.total}점 메일자동분석(AI판단 후보: ${candidateNames})`
                        : `${grade}${scoreResult.total}점 메일자동분석(${candidateNames})`;
                    const mailRawObj = { subject: mail.subject, sender: mail.sender, to: mail.to, cc: mail.cc, date: mail.date, body2000: mail.body, fileName: mail.fileName, key: mail.key || '', refs: mail.refs || [] };
                    window.TaskInbox.add(item.task, {
                        source: sourceLabel, mailRaw: mailRawObj,
                        matchedProject: finalProjectTag,
                        alarmWorthy: scoreResult.total >= priorityConfig.cutline
                    });
                    const newUid = window.TaskInbox.load()[0].uid; // add()는 unshift라 항상 맨 앞이 방금 추가한 항목

                    // 💡 [완전자동] 매칭 확정(단일 후보) + 날짜 확정 → 무조건 배치. 커트라인 이상이면 추가로 알림도 켬
                    const hasValidDate = !String(item.task['시작일'] || '').includes('날짜확인필요')
                        && !String(item.task['완료일'] || '').includes('날짜확인필요');
                    const setAlarm = scoreResult.total >= priorityConfig.cutline; // 💡 배치는 무조건, 알림만 커트라인으로 결정
                    // 💡 [정책 변경] "내 담당" 여부와 무관하게, 매칭이 단일 확정되면 완전자동으로 그 프로젝트에 바로 배치한다.
                    //    TaskInbox(업무 보관함)는 매칭 자체가 안 된(프로젝트 미등록/미분류) 업무만 남기는 용도로 좁힌다.
                    if (window.isAutoRegisterEnabled && window.isAutoRegisterEnabled()
                        && finalProjectTag.status === 'matched' && hasValidDate) {
                        const target = finalProjectTag.candidates[0];
                        window._msAutoRegisterToProject(newUid, item.task, target.drive_file_id, target.file_name, mailRawObj, 0, setAlarm)
                            .then(function(result) {
                                if (result.ok) {
                                    window.TaskInbox.setStatus(newUid, '자동배치됨', {
                                        type: '메일자동처리(커트라인)', target: target.file_name, at: new Date().toISOString()
                                    });
                                    if (window.showToast) {
                                        window.showToast(window._t(
                                            `🎯 "${item.task['업무명']}" 자동배치 완료 → ${target.file_name} (${result.label})`,
                                            `🎯 "${item.task['업무명']}" auto-placed → ${target.file_name} (${result.label})`
                                        ), 'info');
                                    }
                                } else {
                                    if (window._ibMarkAutoPlaceFail) window._ibMarkAutoPlaceFail(newUid, result.reason); // ⭐ [2026-09-23] 유휴 스윕이 재시도하도록 실패 기록
                                    console.warn('[메일 자동처리] 자동배치 실패, TaskInbox 대기 상태 유지(재시도 예약):', result.reason);
                                }
                            });
                    }

                    // 💡 [복수 프로젝트 매칭] AI가 "상" 신뢰도로 추가 확신한 프로젝트가 있으면(최대 2개, 캡은
                    //    _msResolveAiProjectMatch에서 이미 걸림) 그 프로젝트들에도 같은 업무를 독립된 TaskInbox
                    //    항목으로 추가한다 — 항상 "대기"로는 추가해서 사람이 확인할 수 있게 하고, 완전자동
                    //    조건까지 충족하면 주매칭과 동일하게 바로 그 프로젝트 파일에도 등록까지 진행한다.
                    const extraTargets = (finalProjectTag.status === 'matched' ? (finalProjectTag.extraCandidates || []) : [])
                        .filter(function(t) { return t && t.drive_file_id; });
                    if (extraTargets.length) {
                        const fullAuto = !!(window.isAutoRegisterEnabled && window.isAutoRegisterEnabled() && hasValidDate);
                        window._msRegisterToProjectTargets(
                            fullAuto ? extraTargets : [], // 💡 완전자동이 아니면 자동등록은 안 하고, 아래에서 대기 항목만 추가
                            item.task, mailRawObj, sourceLabel, setAlarm, '메일자동처리(커트라인,추가매칭)',
                            function(target, result) {
                                if (window.showToast) {
                                    window.showToast(result.ok
                                        ? window._t(`🎯 "${item.task['업무명']}" 추가매칭 자동배치 완료 → ${target.file_name} (${result.label || ''})`, `🎯 "${item.task['업무명']}" extra match auto-placed → ${target.file_name} (${result.label || ''})`)
                                        : window._t(`⚠️ "${item.task['업무명']}" 추가매칭 등록 실패 → ${target ? target.file_name : '?'} (${result.reason || ''})`, `⚠️ "${item.task['업무명']}" extra match failed → ${target ? target.file_name : '?'} (${result.reason || ''})`), result.ok ? 'info' : 'error');
                                }
                            }
                        );
                        if (!fullAuto) {
                            // ⭐ [2026-09-23] '반자동' 모드를 없앴으므로 여기로 오는 건 = 날짜 미확정(날짜확인필요) 건뿐이다.
                            //    자동등록 없이 "대기"로만 추가 — 사람이 날짜를 고쳐 보관함에서 [✅매칭전송]으로 처리
                            extraTargets.forEach(function(target) {
                                window.TaskInbox.add(item.task, {
                                    source: `${sourceLabel} [추가매칭: ${target.model || target.customer || target.file_name}]`,
                                    mailRaw: mailRawObj,
                                    matchedProject: { status: 'matched', candidates: [target] },
                                    alarmWorthy: setAlarm
                                });
                            });
                        }
                    }
                }
            }

            window._msResults.unshift(item); // 💡 [최신 항목 상단 표시]
            addedCount++;
            _res.analyzed = addedCount;
            window._msAutoSetProgress('analyze', addedCount, newMails.length);
        }

        window._msSaveQueueToStorage();
        if (typeof msRenderList === 'function') msRenderList(window._msResults);
        if (window._msRefreshQueueBadges) window._msRefreshQueueBadges(); // 💡 [B/C] 배지 숫자 갱신
        localStorage.setItem(MS_LAST_AUTO_FETCH_KEY, new Date().toISOString());
        _res.done = true;

        if (addedCount > 0 && window.showToast) {
            const filterNote = (discardCount || newSenderBatch.length)
                ? (window._currentLang === 'en'
                    ? ` (filtered: ${discardCount} discarded, ${newSenderBatch.length} new-sender)`
                    : ` (필터링: 폐기 ${discardCount} / 신규발신자 ${newSenderBatch.length})`)
                : '';
            window.showToast(window._currentLang === 'en'
                ? `📬 ${addedCount} new mail(s) auto-collected — pending review${filterNote}`
                : `📬 신규 메일 ${addedCount}건 자동수집·분석 완료 — 검토 대기${filterNote}`, 'info');
        }
    } catch(e) {
        console.warn('[메일 자동처리] 자동 수집 실패:', e.message);
        // 실패해도 last_fetch_at은 갱신하지 않음 → 다음 틱에서 같은 구간 재시도
    }
    } finally {
        window._msAutoTickRunning = false; // 다음 스케줄러 틱이 다시 실행될 수 있도록 항상 해제
        window._msAutoSetProgress(null);
        // 📬 끝까지 처리한 틱만 "여기까지 받았다"를 기억한다 — 중간에 실패하면 다음 틱이 같은 범위를 다시 받는다
        if (_res.done && _res.uidNext) { try { localStorage.setItem(window.MS_IMAP_UID_KEY, JSON.stringify(_res.uidNext)); } catch (e) { /* 공간 부족이어도 수집은 계속 — 다음에 오늘 전체를 받을 뿐 */ } }
    }
};

// 📬 [2026-12-11] 자동수집 진행 상황 — 보관함 헤더 받기 버튼(.ti-fetch) 글자만 바꾼다(보관함 전체를 다시 그리지 않는다).
window._msAutoSetProgress = function(phase, done, total) {
    window._msAutoProgress = phase ? { phase: phase, done: done || 0, total: total || 0, at: Date.now() } : null;
    const lbl = window._tiFetchLabel ? window._tiFetchLabel() : null;
    if (lbl == null) return;
    document.querySelectorAll('.ti-fetch').forEach(function(el) {
        const lab = el.querySelector('.ti-fetch-lab');
        if (lab) lab.textContent = lbl; else el.textContent = lbl;
        el.style.cursor = phase ? 'wait' : 'pointer';
        el.style.opacity = phase ? '.75' : '';
    });
};

// ─── [메일 자동처리 B/C] 미분류·신규발신자 배지 갱신 + 읽기전용 검토 모달 ──
window._msRefreshQueueBadges = function() {
    const unmatchedCount = (window._msResults || []).filter(r => !r.project).length;
    const newSenderCount = (JSON.parse(localStorage.getItem(MS_NEW_SENDER_QUEUE_KEY) || '[]')).length;
    const discardedCount = (JSON.parse(localStorage.getItem(MS_DISCARD_QUEUE_KEY) || '[]')).length;
    // 💡 [버그 수정] 이 배지들이 화면에 2벌(⚙️ 설정 모달 + 📥 업무 보관함 모달) 존재하는데
    //    id가 중복돼서 하나만 갱신되고 있었음 — 두 번째 사본은 "-2" 접미사로 분리해서 같이 갱신
    ['ms-unmatched-count', 'ms-unmatched-count-2'].forEach(id => {
        const el = document.getElementById(id); if (el) el.textContent = unmatchedCount;
    });
    ['ms-newsender-count', 'ms-newsender-count-2'].forEach(id => {
        const el = document.getElementById(id); if (el) el.textContent = newSenderCount;
    });
    ['ms-discarded-count', 'ms-discarded-count-2'].forEach(id => {
        const el = document.getElementById(id); if (el) el.textContent = discardedCount;
    });
};

// 🤖 [2026-10-27 신규] AI 문답 "미분류 메일 몇 건이야?" — 자주 쓰는 질문 시드(js/04h)에만 있고
//    실제 처리기가 없어서, AI가 엉뚱하게 그룹웨어 안읽은 메일 수(완전히 다른 숫자)로 답하던
//    문제를 실측으로 잡았다. "미분류"는 이 앱 자체 개념(업무 보관함 대기 큐 중 프로젝트 매칭이
//    안 된 것 — _msRefreshQueueBadges 와 정확히 같은 기준)이라 그룹웨어/SAP 어디에도 없다.
//    window._msResults 는 DOMContentLoaded 때 localStorage(ms_pending_queue)에서 항상 로드되므로
//    메일 서버 탭을 안 열어도 값이 있다. QA_TOOLS 에 local 도구로 등록(js/40, network 안 탐).
window._qaUnclassifiedMailStatus = function() {
    const all = window._msResults || [];
    const unmatched = all.filter(r => !r.project);
    const newSenderCount = (JSON.parse(localStorage.getItem(MS_NEW_SENDER_QUEUE_KEY) || '[]')).length;
    const discardedCount = (JSON.parse(localStorage.getItem(MS_DISCARD_QUEUE_KEY) || '[]')).length;
    return {
        unclassifiedCount: unmatched.length,
        newSenderCount: newSenderCount,
        discardedCount: discardedCount,
        totalQueueCount: all.length,
        mails: unmatched.slice(0, 20).map(r => ({
            fileName: r.fileName, subject: r.subject || '', sender: r.sender || '', date: r.date || ''
        }))
    };
};

const _msQEsc = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// 💡 [2026-09-06 신규] 미분류/신규발신자/자동폐기 큐 상단에 붙는 집계 요약 — 사용자 피드백:
//    "미분류 업무가 너무 많고 대기도 너무 많아서 뭐가 문제인지 분석 조차도 분별이 힘든 상황"
//    → 카드를 하나씩 읽지 않고도 발신 도메인·미분류 사유 패턴이 상위 몇 개에 몰려있는지 한눈에 보이게 함.
// 💡 [2026-09-06 개선] "필터 버튼 아니냐"는 피드백 — 실제로 AI 업무 보관함 요약과 같은 클릭 필터로
//    동작하게 함. window._msQueueFilter = { kind:'domain'|'reason', value } 를 window._msApplyQueueFilter가
//    아래 목록에 적용하고, 요약 자체는 항상 전체(rows) 기준으로 그려서 다른 칩으로 바로 갈아탈 수 있게 유지.
window._msQueueFilter = window._msQueueFilter || null;
window._msSetQueueFilter = function(kind, value) {
    if (window._msQueueFilter && window._msQueueFilter.kind === kind && window._msQueueFilter.value === value) {
        window._msQueueFilter = null; // 같은 칩 다시 클릭 → 토글 해제
    } else {
        window._msQueueFilter = { kind: kind, value: value };
    }
    window._msRenderQueueModal(window._msQueueCurrentType);
};
window._msClearQueueFilter = function() {
    window._msQueueFilter = null;
    window._msRenderQueueModal(window._msQueueCurrentType);
};
/** 사유 칩 값 계산 — 요약 집계와 필터 적용 양쪽에서 동일 규칙을 써야 하므로 공용 함수로 뺌 */
window._msQueueReasonBucket = function(r) {
    const s = (r.matchReason || '').trim();
    return s ? s.slice(0, 34) + (s.length > 34 ? '…' : '') : window._t('(근거없음/구버전분석 — 🔄 재분석하면 근거 표시됨)', '(no evidence / old analysis — 🔄 re-analyze to show it)');
};
/** 도메인 칩 값 계산 — 위와 동일한 이유로 공용 함수 */
window._msQueueDomain = function(r) {
    const m = (r.sender || '').match(/@([\w.-]+)/);
    return m ? m[1] : window._t('(파싱안됨)', '(unparsed)');
};
/** 현재 필터를 rows에 적용해서 아래 목록에 실제로 보여줄 부분집합을 반환 */
window._msApplyQueueFilter = function(rows) {
    const f = window._msQueueFilter;
    if (!f) return rows;
    if (f.kind === 'domain') return rows.filter(r => window._msQueueDomain(r) === f.value);
    if (f.kind === 'reason') return rows.filter(r => window._msQueueReasonBucket(r) === f.value);
    return rows;
};
window._msBuildQueueSummaryHtml = function(type, rows) {
    if (!rows || !rows.length) return '';
    function topCount(arr, keyFn, limit) {
        const m = {};
        arr.forEach(x => { const k = keyFn(x) || '(없음)'; m[k] = (m[k] || 0) + 1; });
        return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, limit || 5);
    }
    const filter = window._msQueueFilter;
    function chip(label, count, kind) {
        const active = filter && filter.kind === kind && filter.value === label;
        return `<span class="ms-queue-chip" data-kind="${_msQEsc(kind)}" data-value="${_msQEsc(label)}" ` +
            `title="${window._t('클릭하면 아래 목록을 이 항목만 보여줍니다', 'Click to show only this item in the list below')}" ` +
            `style="display:inline-block;background:#eef3ff;color:#1a4f7a;border-radius:10px;padding:2px 8px;margin:2px 4px 2px 0;` +
            `font-size:11px;white-space:nowrap;cursor:pointer;${active ? 'outline:2px solid #1a4f7a;' : ''}">${_msQEsc(label)} <b>${count}</b></span>`;
    }
    const domainTop = topCount(rows, r => window._msQueueDomain(r), 5);
    const dates = rows.map(r => (r.date || '').slice(0, 10)).filter(Boolean).sort();
    const dateRange = dates.length ? `${dates[0]} ~ ${dates[dates.length - 1]}` : '';

    let reasonHtml = '';
    if (type === 'unmatched') {
        // 💡 매칭근거 앞부분 34자로 뭉뚱그려 dedup — 완전히 같은 문장은 드물어도 "메일 본문에 XX 언급"류
        //    패턴이 반복되면 상위에 잡혀서, 사유 없이 뭉뚱그려진 문구인지/특정 프로젝트가 등록 안 된 건지 등을
        //    카드를 일일이 열어보지 않고도 짐작할 수 있게 해줌.
        const reasonTop = topCount(rows, r => window._msQueueReasonBucket(r), 6);
        reasonHtml = reasonTop.length
            ? `<div style="margin-top:6px;"><b>${window._t('사유 상위:', 'Top reasons:')}</b><br>${reasonTop.map(e => chip(e[0], e[1], 'reason')).join('')}</div>`
            : '';
        // 📥 [2026-11-25] 후보 0개 메일은 이제 업무 보관함 대기 카드로 간다 — 여기 남는 건 AI 분석에 실패한 건뿐
        reasonHtml += `<div style="margin-top:6px;color:#1971c2;">📥 ${window._currentLang === 'en'
            ? 'Mails with no matching project now go to the Task Inbox as pending cards — only failed AI analyses stay here (🔄 re-analyze).'
            : '어느 프로젝트에도 안 걸린 메일은 이제 업무 보관함의 대기 카드로 갑니다 — 여기엔 AI 분석에 실패한 건만 남습니다(🔄 재분석).'}</div>`;
    }

    let filterHtml = '';
    if (filter) {
        filterHtml = `<div style="margin-top:8px;"><span style="font-size:11px;color:#1971c2;font-weight:bold;">🔍 필터링 중: ${_msQEsc(filter.value)}</span></div>`;
    }

    // 💡 [2026-10-26 신규] "여긴 뭐고 언제 지워지나"를 매번 물어보지 않도록 안내 — 호버로만 보임(ℹ️).
    //    docs/doc-store.md "staging 정리(GC)는 기간이 아니라 큐 연동" 절 요약.
    const _gcInfoKo = 'ℹ️ 📁 저장 위치 안내\n\n' +
        '이 목록의 메일 원본(.eml)은 Google Drive가 아니라 사내 NAS 공유의 MAIL/_staging 폴더에 보관됩니다.\n\n' +
        '· 프로젝트에 배치되면 그 프로젝트 폴더로 옮겨져 영구 보관됩니다.\n' +
        '· 여기(또는 업무 보관함 등 다른 대기 큐)에 남아있는 한 기간과 상관없이 계속 보관됩니다.\n' +
        '· 60일이 지나고 모든 대기 큐에서도 사라진 것만 정리 대상이 됩니다 — 60일은 "최후 방어선"일 뿐,\n' +
        '  자동으로 매일 돌지는 않고 필요 시 수동으로 실행합니다.';
    const _gcInfo = window._currentLang === 'en'
        ? 'ℹ️ 📁 Where the originals are kept\n\n' +
          'The original mails (.eml) in this list are kept in the MAIL/_staging folder on the company NAS share, not Google Drive.\n\n' +
          '· Once placed in a project they move to that project folder and are kept for good.\n' +
          '· While they stay here (or in another waiting queue such as the task inbox) they are kept regardless of age.\n' +
          '· Only those older than 60 days and gone from every waiting queue are cleaned up — 60 days is just a last line of defense;\n' +
          '  it does not run daily but manually when needed.'
        : _gcInfoKo;
    return `<div id="ms-queue-summary-inner" style="padding:10px 14px;background:#f8faff;border-bottom:1px solid #e3ecfa;font-size:11.5px;color:#333;">` +
        `<div><span class="ms-queue-clear-filter" title="${window._t('클릭하면 전체보기(필터 해제)', 'Click to show all (clear filter)')}" style="cursor:pointer;text-decoration:underline dotted;"><b>${window._t('총 ' + rows.length + '건', 'Total ' + rows.length)}</b></span>${dateRange ? ' · ' + _msQEsc(dateRange) : ''}` +
        ` <span title="${_msQEsc(_gcInfo)}" style="cursor:help;color:#888;font-size:11px;">ℹ️ ${window._t('원본 보관 안내', 'Where originals are kept')}</span></div>` +
        (domainTop.length ? `<div style="margin-top:6px;"><b>${window._t('발신 도메인:', 'Sender domains:')}</b> ${domainTop.map(e => chip(e[0], e[1], 'domain')).join('')}</div>` : '') +
        reasonHtml +
        filterHtml +
        `</div>`;
};

// 💡 타입별 데이터 소스 — 'unmatched'는 세션큐+로컬스토리지, 'newsender'/'discarded'는 로컬스토리지 전용
window._msQueueGetRows = function(type) {
    if (type === 'unmatched') {
        return (window._msResults || []).filter(r => !r.project);
    }
    if (type === 'discarded') {
        return JSON.parse(localStorage.getItem(MS_DISCARD_QUEUE_KEY) || '[]');
    }
    return JSON.parse(localStorage.getItem(MS_NEW_SENDER_QUEUE_KEY) || '[]');
};

window._msQueueDeleteOne = function(type, fileName) {
    if (type === 'unmatched') {
        window._msResults = (window._msResults || []).filter(r => r.fileName !== fileName);
        window._msSaveQueueToStorage();
    } else {
        const key = type === 'discarded' ? MS_DISCARD_QUEUE_KEY : MS_NEW_SENDER_QUEUE_KEY;
        const list = JSON.parse(localStorage.getItem(key) || '[]').filter(r => r.fileName !== fileName);
        localStorage.setItem(key, JSON.stringify(list));
    }
};

window._msQueueDeleteAll = function(type) {
    if (type === 'unmatched') {
        window._msResults = (window._msResults || []).filter(r => r.project); // 미분류만 제거, 매칭된 건 유지
        window._msSaveQueueToStorage();
    } else {
        localStorage.setItem(type === 'discarded' ? MS_DISCARD_QUEUE_KEY : MS_NEW_SENDER_QUEUE_KEY, '[]');
    }
};

// 💡 filteredReason(예: 'subject_kw:[광고]', 'unknown_domain:xxx.com')을 사람이 읽을 문구로 변환
// 💡 [2026-09-01 개선] 'unmatched'는 예전엔 "신뢰도 낮음/해당없음"이라는 뭉뚱그린 고정 문구만 보여줘서,
//    사용자가 "왜" 미분류됐는지 실제 근거를 알 수 없었음 — AI가 매칭 판단 시 함께 만든 실제 근거
//    (r.matchReason, msCallGemini 프롬프트의 "매칭근거" 필드)가 있으면 그걸 그대로 보여주고,
//    옛날에 분석돼서 이 필드가 없는 항목만 예전 고정 문구로 폴백한다.
window._msQueueRowHint = function(type, r) {
    const reason = r.filteredReason || '';
    if (reason.startsWith('subject_kw:')) return `제목 키워드 "${reason.slice(11)}" 규칙에 걸려 자동폐기됨`;
    if (reason.startsWith('noreply:')) return `발신자 패턴 "${reason.slice(8)}" 규칙에 걸려 자동폐기됨`;
    if (reason.startsWith('blocked_domain:')) return `차단 등록된 도메인(${reason.slice(15)})이라 자동폐기됨`;
    if (reason.startsWith('unknown_domain:')) return `주소록에 없는 발신자 도메인(${reason.slice(15)}) — 정상 거래처면 주소록에 추가 필요`;
    if (reason === 'whitelist_empty') return '주소록이 비어있어 전부 신규발신자로 분류됨';
    if (type === 'unmatched') {
        var base = r.matchReason || window._t('등록된 프로젝트 후보 중 AI가 확신 있게 고르지 못함(신뢰도 낮음/해당없음) — 이 메일은 옛날 버전 분석이라 상세 근거가 없습니다. 🔄 재분석 요청으로 다시 분석하면 근거가 표시됩니다.', 'The AI could not confidently pick one of the registered projects (low confidence / none) — this mail was analyzed by an old version, so there is no detailed evidence. Request a 🔄 re-analysis to see it.');
        // 💡 [2026-10-22] AI가 못 고른 진짜 이유가 "그 프로젝트가 앱에 아직 없어서"인 경우가 많다.
        //    사내 프로젝트 사전(js/49, 사용자가 엑셀로 관리하던 목록)에서 결정론으로만 찾아 덧붙인다.
        //    ⚠️ 제안일 뿐 자동 배정이 아니다 — 등록 안 된 곳에 꽂을 수는 없다.
        try {
            var hit = window._ppMatchText
                ? window._ppMatchText((r.subject || '') + ' ' + (r.body || '')) : null;
            if (hit) base += '\n🏷 사내 목록에 "' + hit.project.name + '"이(가) 있습니다 — 앱에 아직 등록되지 않은 프로젝트일 수 있습니다 (근거: ' + hit.why.join(', ') + ')';
        } catch (e) { /* 사전이 없으면 기존 문구만 */ }
        return base;
    }
    return '';
};

// 💡 [2026-08-25 신규] 큐 종류(type) → 모달 헤더 문구. 예전엔 호출부(msShowUnmatchedModal 등)가
//    한글 문자열을 직접 넘겨서 영문 모드로 전환해도 이 헤더만 한글로 남아있었다 — type만 넘기면
//    현재 언어에 맞는 제목을 여기서 고르도록 바꿔서, 언어 전환 시에도 다시 열면 바로 맞는 언어로 나온다.
window._msQueueTypeLabel = function(type) {
    const _en = window._currentLang === 'en';
    if (type === 'unmatched') return _en ? '📭 Unclassified Mail' : '📭 미분류 메일';
    if (type === 'newsender') return _en ? '👤 New Sender Mail' : '👤 신규발신자 메일';
    if (type === 'discarded') return _en ? '🗑️ Auto-discarded Mail' : '🗑️ 자동폐기 메일';
    return '';
};

window._msRenderQueueModal = function(type) {
    const _msQEn = window._currentLang === 'en';
    // 💡 [2026-09-06 신규] 다른 큐(미분류→신규발신자 등)로 전환하면 이전 필터는 의미가 없으니 초기화.
    //    같은 타입으로 다시 그리는 경우(삭제/재분석 등 액션 후 재렌더)는 필터를 유지해야 하므로
    //    "타입이 바뀌었을 때만" 초기화한다.
    if (window._msQueueCurrentType && window._msQueueCurrentType !== type) window._msQueueFilter = null;
    const title = window._msQueueTypeLabel(type);
    const allRows = window._msQueueGetRows(type);
    const rows = window._msApplyQueueFilter(allRows); // 필터가 적용된, 실제로 카드로 그릴 목록

    window._msQueueRows = rows; // 💡 "원문 보기" 클릭 시 참조용 (onclick 문자열에 본문을 직접 못 넣으니 인덱스로 조회)
    const bodyHtml = rows.length
        ? rows.map((r, i) => {
            // 💡 [자동 등록] 신규발신자 큐에서만 "이 도메인 영구차단" 버튼 제공 — 검토 후 확정된 스팸이면
            //    한 번의 클릭으로 자동폐기 필터 규칙에 등록(다음부터는 조용히 걸러짐, AI 호출도 안 됨)
            const domain = (window._msParseSenderEmail(r.sender) || '').split('@')[1] || '';
            // 💡 [2026-08-24 버그 수정] 이 사각 아이콘 버튼들이 flex-centering 없이 UA 기본 정렬에만
            //    의존하고 있어서(width/height만 지정) 📧/🚫 아이콘이 중앙이 아니라 오른쪽으로 치우쳐
            //    보였음(🗑️는 우연히 괜찮아 보였을 뿐). display:inline-flex + align/justify-content:center로
            //    명시 중앙정렬하면 셋 다 동일하게 정중앙에 옴 — 실측(getBoundingClientRect)으로 좌우
            //    여백이 거의 동일해지는 것까지 확인함.
            const ruleBtn = (type === 'newsender' && domain)
                ? `<button class="ms-queue-rule-btn" data-idx="${i}" data-domain="${_msQEsc(domain)}"
                        onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';"
                        title="이 발신자 도메인을 자동폐기 규칙에 영구 등록" style="display:inline-flex; align-items:center; justify-content:center; background:#fbead9; border:1px solid #edbf85; color:#a85d0a; border-radius:6px; width:26px; height:26px; padding:0; cursor:pointer; font-size:12px; transition:background .15s, border-color .15s;">🚫</button>`
                : '';
            // 💡 [2026-09-01 신규] 미분류 메일 전용 — 위 💡 근거를 읽어보고, 사람이 판단한 의견(힌트)을 남겨서
            //    AI에게 그 메일 하나만 다시 판단시킴(_msQueueReanalyze). 근거 없이 "그냥 다시 해봐"도 가능.
            // 🆕 [2026-11-25 사용자 결정] 사내 목록(js/49)에 있는데 앱엔 없는 프로젝트 — 그 자리에서 새 프로젝트 마법사.
            //    AI 0회(사전 값으로 채운다). 만드는 건 사람(마법사·관리자 비밀번호), 만들고 나면 미분류를 결정론으로 다시 본다.
            let _npHit = null;
            if (type === 'unmatched' && window._ppMatchText) {
                try { _npHit = window._ppMatchText((r.subject || '') + ' ' + (r.body || '')); } catch (e) { _npHit = null; }
            }
            const newProjBtn = _npHit
                ? `<button class="ms-queue-newproj-btn" data-filename="${_msQEsc(r.fileName)}"
                        onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';"
                        title="${_msQEsc(window._t('사내 목록의 “' + _npHit.project.name + '”(으)로 새 프로젝트 만들기', 'Create a new project from “' + _npHit.project.name + '” in the in-house list'))}" style="display:inline-flex; align-items:center; justify-content:center; background:#e6f6ea; border:1px solid #a8dab8; color:#1f7a3d; border-radius:6px; width:26px; height:26px; padding:0; cursor:pointer; font-size:12px; transition:background .15s, border-color .15s;">➕</button>`
                : '';
            const reanalyzeBtn = (type === 'unmatched')
                ? `<button class="ms-queue-reanalyze-btn" data-filename="${_msQEsc(r.fileName)}"
                        onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';"
                        title="${window._t('사용자 의견을 참고해서 프로젝트 매칭 재분석 요청', 'Request project re-matching using your note')}" style="display:inline-flex; align-items:center; justify-content:center; background:#e6f6ea; border:1px solid #a8dab8; color:#1f7a3d; border-radius:6px; width:26px; height:26px; padding:0; cursor:pointer; font-size:12px; transition:background .15s, border-color .15s;">🔄</button>`
                : '';
            // 🐛 [2026-10-21 버그수정, 실측 진단] 신규발신자·폐기 큐는 편도(one-way)였다 — 행 버튼이
            //    📧보기/🚫차단/🗑️삭제뿐이라, 잘못 걸러진 메일을 AI로 보낼 방법이 아예 없었다
            //    (실측: 보류 67 + 폐기 112 = 179건이 분석기 앞에 도달조차 못 함. 같은 기간 분석된 건
            //    142건이니 걸러진 쪽이 더 많았다). 유일한 출구인 "주소록 일괄추가"(_msAddToAddressBook)도
            //    발신자를 주소록에 넣고 큐에서 지우기만 할 뿐 분석은 하지 않으며, ms_last_auto_fetch_at이
            //    이미 지나가 재수집도 안 되므로 과거 메일은 그대로 증발했다.
            //    → 큐 항목에 본문(r.body)이 이미 저장돼 있으니 재수집 없이 그 자리에서 분석할 수 있다.
            const analyzeBtn = (type !== 'unmatched')
                ? `<button class="ms-queue-analyze-btn" data-filename="${_msQEsc(r.fileName)}"
                        onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';"
                        title="잘못 걸러진 메일 — 지금 AI로 분석해서 프로젝트 매칭 시도" style="display:inline-flex; align-items:center; justify-content:center; background:#e6f6ea; border:1px solid #a8dab8; color:#1f7a3d; border-radius:6px; width:26px; height:26px; padding:0; cursor:pointer; font-size:12px; transition:background .15s, border-color .15s;">✅</button>`
                : '';
            return `
            <div style="padding:8px 10px; border-bottom:1px solid #eee; display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div style="min-width:0; flex:1;">
                    <div style="font-size:12px; font-weight:bold; overflow-wrap:break-word;">${_msQEsc(r.subject)}</div>
                    <div style="font-size:11px; color:#777; margin-top:2px;">${_msQEsc(r.sender)} · ${_msQEsc(r.date)}</div>
                    <div style="font-size:11px; color:#e67e22; margin-top:2px;">💡 ${window._msQueueRowHint(type, r)}</div>
                </div>
                <div style="flex-shrink:0; display:flex; gap:4px;">
                    <button class="ms-queue-view-btn" data-idx="${i}"
                        onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';"
                        title="${window._t('원문 보기', 'View original')}" style="display:inline-flex; align-items:center; justify-content:center; background:#e8f4fd; border:1px solid #a5c8f0; color:#1a4f7a; border-radius:6px; width:26px; height:26px; padding:0; cursor:pointer; font-size:12px; transition:background .15s, border-color .15s;">📧</button>
                    ${analyzeBtn}
                    ${ruleBtn}
                    ${newProjBtn}
                    ${reanalyzeBtn}
                    <button class="ms-queue-del-btn" data-filename="${_msQEsc(r.fileName)}"
                        onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';"
                        title="${window._t('삭제', 'Delete')}" style="display:inline-flex; align-items:center; justify-content:center; background:#fbe4e2; border:1px solid #eeb0ac; color:#b1432f; border-radius:6px; width:26px; height:26px; padding:0; cursor:pointer; font-size:12px; transition:background .15s, border-color .15s;">🗑️</button>
                </div>
            </div>`;
        }).join('')
        : '<div style="padding:24px; text-align:center; color:#999; font-size:12px;">' +
          (window._msQueueFilter
              ? (_msQEn ? 'No items match the current filter.' : '이 필터에 해당하는 항목이 없습니다')
              : (_msQEn ? 'No pending items.' : '대기 중인 항목이 없습니다')) + '</div>';

    let modal = document.getElementById('ms-queue-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'ms-queue-modal';
        modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9100; pointer-events:none; background:none;';
        modal.innerHTML = `
        <div id="ms-queue-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:80vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:320px; min-height:200px;">
            <div id="ms-queue-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2;">
                <span id="ms-queue-title">📭 미분류 메일</span>
                <button onclick="document.getElementById('ms-queue-modal').style.display='none'" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
            </div>
            <div id="ms-queue-summary" style="flex-shrink:0;"></div>
            <div id="ms-queue-body" style="overflow-y:auto; flex:1; background:#fafafa;"></div>
            <div style="padding:10px 16px; border-top:1px solid #eee; display:flex; gap:8px;">
                <button id="ms-queue-suggest-btn" onclick="window._msQueueSuggestClick()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="flex:1; padding:7px 10px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;"></button>
                <button id="ms-queue-reanalyze-all-btn" onclick="window._msQueueBulkClick()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="display:none; flex:1; padding:7px 10px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">🔄 전체 재분석</button>
                <button id="ms-queue-clear-all-btn" onclick="window._msQueueClearAll()" onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';" style="flex:1; padding:7px 14px; background:#fbe4e2; color:#b1432f; border:1px solid #eeb0ac; border-radius:6px; font-size:12px; cursor:pointer; transition:background .15s, border-color .15s;"></button>
                <!-- 🚫 [2026-11-23 사용자 요청] "자동폐기 필터 열어줘" — 큐 모달에서 바로 그 설정 섹션으로 간다 -->
                <button id="ms-queue-filter-btn" onclick="window.openMailAutoConfigModal({openFilter:true})" title="자동폐기 필터 설정 열기" data-en-title="Open auto-discard filter settings" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="flex:0 0 auto; padding:7px 10px; background:#f8f9fa; color:#555; border:1px solid #ccc; border-radius:6px; font-size:12px; cursor:pointer; transition:background .15s;">🚫 자동폐기 필터</button>
            </div>
        </div>`;
        document.body.appendChild(modal);
        window._makeDraggable('ms-queue-box', 'ms-queue-drag');
        window._bindClickToFront('ms-queue-modal');
        // 💡 삭제 버튼은 이벤트 위임으로 처리 — data-filename 속성 사용, onclick 문자열 조립 안 함(따옴표 깨짐 방지)
        document.getElementById('ms-queue-body').addEventListener('click', function(e) {
            const delBtn = e.target.closest('.ms-queue-del-btn');
            if (delBtn) {
                const filename = delBtn.dataset.filename;
                // 🗑️📝 [2026-11-23 사용자 요청] 미분류 메일 삭제 시 "자동폐기 키워드로도 등록할지" 물어본다 —
                //    신규발신자 큐의 🚫(도메인 차단)과 달리, 미분류는 발신 도메인이 보통 사내(kortek.co.kr)
                //    라 도메인 차단이 안 맞는다 — 제목 키워드가 맞는 규칙이다. Cancel/빈칸이어도 삭제는 그대로 진행.
                if (window._msQueueCurrentType === 'unmatched') {
                    const r = (window._msQueueRows || []).filter(function (x) { return x.fileName === filename; })[0];
                    const kw = window.prompt(window._t(
                        '이 메일을 삭제합니다. 제목에서 앞으로도 자동폐기할 키워드가 있으면 입력하세요(비우면 삭제만 합니다).',
                        'Deleting this mail. Enter a subject keyword to auto-discard going forward (leave blank to just delete).'
                    ), r ? r.subject : '');
                    const v = (kw || '').trim();
                    if (v) {
                        const added = window._msAddFilterRule('subjectKeywords', v);
                        if (window.showToast) window.showToast(added
                            ? window._t('✅ "' + v + '" 자동폐기 키워드로 등록됨', '✅ "' + v + '" registered as an auto-discard keyword')
                            : window._t('이미 등록된 키워드입니다', 'Already registered'), 'info');
                    }
                }
                window._msQueueRemoveRow(window._msQueueCurrentType, filename);
                return;
            }
            const viewBtn = e.target.closest('.ms-queue-view-btn');
            if (viewBtn) {
                const r = window._msQueueRows && window._msQueueRows[Number(viewBtn.dataset.idx)];
                if (r && window.showMailRawModal) window.showMailRawModal({ subject: r.subject, sender: r.sender, to: r.to, cc: r.cc, date: r.date, body2000: r.body, fileName: r.fileName });
                return;
            }
            // 💡 [2026-09-01 신규] "🔄 재분석 요청" — 미분류 사유를 읽고 사용자 의견(선택)을 남긴 뒤 그 메일만 다시 판단
            const newProjBtn = e.target.closest('.ms-queue-newproj-btn');
            if (newProjBtn) { window._msQueueNewProject(newProjBtn.dataset.filename); return; }
            const reanalyzeBtn = e.target.closest('.ms-queue-reanalyze-btn');
            if (reanalyzeBtn) { window._msOpenReanalyzeHintModal(reanalyzeBtn.dataset.filename); return; }
            // 💡 [2026-10-21 신규] "✅ 지금 AI 분석" — 신규발신자/폐기 큐에서 걸러진 메일을 분석기로 되돌린다
            const analyzeNowBtn = e.target.closest('.ms-queue-analyze-btn');
            if (analyzeNowBtn) { window._msQueueAnalyzeNow(window._msQueueCurrentType, analyzeNowBtn.dataset.filename); return; }
            // 💡 [자동 등록] 신규발신자 검토 중 "이 도메인 영구차단" — 필터 규칙에 추가 + 큐에서도 제거
            const ruleBtn = e.target.closest('.ms-queue-rule-btn');
            if (ruleBtn) {
                const domain = ruleBtn.dataset.domain;
                if (!domain) return;
                if (!confirm(window._t(`"${domain}" 도메인을 자동폐기 규칙에 영구 등록할까요?\n앞으로 이 도메인에서 오는 메일은 AI 분석 없이 조용히 폐기됩니다.`, `Permanently add "${domain}" to the auto-discard rules?\nMail from this domain will be quietly discarded without AI analysis.`))) return;
                window._msAddFilterRule('blockedDomains', domain);
                const r = window._msQueueRows && window._msQueueRows[Number(ruleBtn.dataset.idx)];
                if (r) window._msQueueRemoveRow(window._msQueueCurrentType, r.fileName);
                if (window.showToast) window.showToast(window._t(`🚫 "${domain}" 도메인 자동폐기 규칙에 등록됨`, `🚫 "${domain}" registered to the auto-discard domain rule`), 'info');
            }
        });
        // 💡 [2026-09-06 신규] 요약 칩(발신 도메인/사유 상위) 클릭 필터 — AI 업무 보관함 요약과 동일한 방식
        document.getElementById('ms-queue-summary').addEventListener('click', function(e) {
            if (e.target.closest('.ms-queue-clear-filter')) { window._msClearQueueFilter(); return; }
            const chipEl = e.target.closest('.ms-queue-chip');
            if (chipEl) window._msSetQueueFilter(chipEl.dataset.kind, chipEl.dataset.value);
        });
    }

    window._msQueueCurrentType = type;
    document.getElementById('ms-queue-title').textContent = title + (_msQEn ? ' (' + rows.length + ')' : ' (' + rows.length + '건)');
    // 💡 요약은 항상 전체(allRows) 기준으로 그린다 — 필터가 걸려 있어도 다른 칩으로 바로 갈아탈 수 있어야 함
    document.getElementById('ms-queue-summary').innerHTML = window._msBuildQueueSummaryHtml(type, allRows);
    document.getElementById('ms-queue-body').innerHTML = bodyHtml;
    const suggestBtn = document.getElementById('ms-queue-suggest-btn');
    if (suggestBtn) {
        // 💡 '자동폐기' 큐는 제안 기능이 없으므로(이미 규칙에 걸려서 폐기된 것) 버튼 자체를 숨김
        suggestBtn.style.display = type === 'discarded' ? 'none' : '';
        suggestBtn.textContent = type === 'unmatched'
            ? (_msQEn ? '🔑 Suggest Keywords' : '🔑 키워드 제안')
            : (_msQEn ? '📇 Suggest Contacts' : '📇 주소록 제안');
    }
    const clearAllBtn = document.getElementById('ms-queue-clear-all-btn');
    if (clearAllBtn) clearAllBtn.textContent = _msQEn ? '🗑️ Clear All' : '🗑️ 일괄삭제';
    const filterBtn = document.getElementById('ms-queue-filter-btn');
    if (filterBtn) filterBtn.textContent = _msQEn ? '🚫 Auto-discard Filters' : '🚫 자동폐기 필터';
    const reanalyzeAllBtn = document.getElementById('ms-queue-reanalyze-all-btn');
    if (reanalyzeAllBtn) {
        // 💡 [2026-10-21] 신규발신자·폐기 큐에서도 쓴다 — 걸러진 메일을 한꺼번에 분석기로 되돌리는 경로.
        //    문구를 구분하는 이유: 미분류는 "이미 분석했는데 못 맞춘 것"이고, 나머지 둘은 "분석조차 안 한 것"이다.
        reanalyzeAllBtn.style.display = rows.length ? '' : 'none';
        reanalyzeAllBtn.textContent = type === 'unmatched'
            ? (_msQEn ? `🔄 Reanalyze All (${rows.length})` : `🔄 전체 재분석 (${rows.length}건)`)
            : (_msQEn ? `✅ Analyze All (${rows.length})`   : `✅ 전체 분석 (${rows.length}건)`);
    }
    modal.style.display = 'block';
    window.bringModalToFront('ms-queue-modal'); // 💡 열 때 즉시 맨 앞으로 (클릭 안 해도)
};

window._msQueueSuggestClick = function() {
    if (window._msQueueCurrentType === 'unmatched') window._msShowKeywordSuggestModal();
    else window._msShowAddressSuggestModal();
};

window._msQueueRemoveRow = function(type, fileName) {
    window._msQueueDeleteOne(type, fileName);
    if (window._msRefreshQueueBadges) window._msRefreshQueueBadges();
    window._msRenderQueueModal(type);
};

// ═══════════════════════════════════════════════════════════════════
// 💡 [2026-10-21 신규] Stage 0 복귀 경로 — 걸러진 메일을 분석기로 되돌린다
//    위 analyzeBtn 주석의 "편도 큐" 문제 해결. 큐 항목(r)에 본문·헤더가 그대로 들어 있으므로
//    메일 서버를 다시 조회하지 않는다(과거 메일은 ms_last_auto_fetch_at이 지나 재수집 자체가 불가).
//    ⚠️ 분석 로직을 새로 짜지 않고 _msQueueReanalyze를 그대로 재사용한다 — 학습 로그 기록,
//    TaskInbox 등록, 우선순위 점수, mailRaw 보존이 전부 거기 이미 검증된 채로 붙어 있어서,
//    따로 구현하면 "원문 보기가 사라진다"류 사고(docs/mail-pipeline.md)를 또 만든다.
//    그래서 ① 큐에서 꺼내 _msResults에 미분석 상태로 올리고 ② 기존 재분석 함수를 호출한다.
// ═══════════════════════════════════════════════════════════════════
/** 걸러진 메일 1건을 _msResults로 승격 (분석은 하지 않음) — 성공 시 true */
window._msQueuePromoteToResults = function(type, fileName) {
    if (type === 'unmatched') return true; // 이미 _msResults에 있음
    const key = type === 'discarded' ? MS_DISCARD_QUEUE_KEY : MS_NEW_SENDER_QUEUE_KEY;
    let list;
    try { list = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return false; }
    const r = list.find(x => x.fileName === fileName);
    if (!r) return false;

    window._msResults = window._msResults || [];
    if (!window._msResults.some(x => x.fileName === fileName)) {
        window._msResults.unshift({
            idx: window._msResults.length, fileName: r.fileName,
            subject: r.subject, sender: r.sender, to: r.to, cc: r.cc, date: r.date, body: r.body,
            // 💡 mailRaw 필수 — 빠뜨리면 "📧 원문 보기"가 조용히 사라진다(docs/mail-pipeline.md)
            mailRaw: { subject: r.subject, sender: r.sender, to: r.to, cc: r.cc, date: r.date,
                       body2000: r.body, fileName: r.fileName, attachments: r.attachments || [] },
            project: null, _projectTag: null, task: null,
            selected: false, registered: false, error: null,
            // 💡 어디서 어떤 규칙에 걸렸다가 돌아온 건지 남긴다 — 규칙을 고칠 때의 근거가 된다
            _releasedFrom: type, _releasedReason: r.filteredReason || ''
        });
    }
    // 큐에서 제거 — _msResults에 올라갔으므로 자동수집 중복제거(existingNames)는 계속 유효하다
    localStorage.setItem(key, JSON.stringify(list.filter(x => x.fileName !== fileName)));
    return true;
};

/** 걸러진 메일 1건을 지금 AI로 분석 */
window._msQueueAnalyzeNow = async function(type, fileName) {
    const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
    if (!apiKey) {
        if (window.showToast) window.showToast(window._t('⚠️ AI API 키를 먼저 설정해주세요.', '⚠️ Please set up the AI API key first.'), 'error');
        return;
    }
    if (!window._msQueuePromoteToResults(type, fileName)) return;
    window._msSaveQueueToStorage();
    await window._msQueueReanalyze(fileName, null);
    if (window._msRefreshQueueBadges) window._msRefreshQueueBadges();
    window._msRenderQueueModal(window._msQueueCurrentType);
};

/** 현재 보이는 목록(필터 적용분) 전체를 순차 분석 — 무료 한도 보호를 위해 4초 간격 */
window._msQueueAnalyzeAll = async function(type) {
    const _en = window._currentLang === 'en';
    const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
    if (!apiKey) {
        if (window.showToast) window.showToast(window._t('⚠️ AI API 키를 먼저 설정해주세요.', '⚠️ Please set up the AI API key first.'), 'error');
        return;
    }
    const rows = (window._msQueueRows || []).slice();
    if (!rows.length) return;
    // 💡 확인창을 두는 이유: 건당 AI 1회 + 4초라 67건이면 4분 30초·67회다. 무료 한도(하루)를
    //    한 번에 태울 수 있어서, 보관함 수동 작업(확인창 없음 원칙)과 달리 여기선 먼저 묻는다.
    const mins = Math.ceil(rows.length * 4 / 60);
    if (!confirm(_en
        ? `Analyze ${rows.length} filtered mail(s) with AI now?\nAbout ${rows.length} API calls, roughly ${mins} min.`
        : `걸러진 메일 ${rows.length}건을 지금 AI로 분석할까요?\nAPI 호출 약 ${rows.length}회, 예상 ${mins}분 소요됩니다.`)) return;

    const btn = document.getElementById('ms-queue-reanalyze-all-btn');
    const origText = btn ? btn.textContent : '';
    let done = 0, matched = 0;
    try {
        for (let i = 0; i < rows.length; i++) {
            if (btn) btn.textContent = _en ? `⏳ ${i + 1}/${rows.length}` : `⏳ ${i + 1}/${rows.length}건`;
            if (!window._msQueuePromoteToResults(type, rows[i].fileName)) continue;
            await window._msQueueReanalyze(rows[i].fileName, null);
            done++;
            const _r = (window._msResults || []).find(x => x.fileName === rows[i].fileName);
            if (_r && _r.project) matched++;
            // 무료 티어 보호 — 기존 수동/자동 흐름과 동일한 4초 간격
            if (i < rows.length - 1) await new Promise(res => setTimeout(res, 4000));
        }
    } finally {
        window._msSaveQueueToStorage();
        if (window._msRefreshQueueBadges) window._msRefreshQueueBadges();
        window._msRenderQueueModal(window._msQueueCurrentType);
        if (btn) btn.textContent = origText;
        if (window.showToast) window.showToast(window._t(
            `✅ 복귀 분석 완료 — ${done}건 중 ${matched}건 프로젝트 매칭됨`,
            `✅ Re-analysis done — ${matched} of ${done} matched to a project`), 'info', 5000);
    }
};

/** 푸터 "전체 분석/재분석" 버튼 — 큐 종류에 따라 분기 */
window._msQueueBulkClick = function() {
    const type = window._msQueueCurrentType;
    if (type === 'unmatched') return window._msBulkReanalyzeUnmatched();
    return window._msQueueAnalyzeAll(type);
};

window._msQueueClearAll = function() {
    const type = window._msQueueCurrentType;
    const _msQEn = window._currentLang === 'en';
    if (!confirm(_msQEn ? 'Delete all pending items? This cannot be undone.' : '대기 중인 항목을 전부 삭제할까요? 되돌릴 수 없습니다.')) return;
    window._msQueueDeleteAll(type);
    if (window._msRefreshQueueBadges) window._msRefreshQueueBadges();
    window._msRenderQueueModal(type);
};

// ═══════════════════════════════════════════════════════════════════
// 💡 [2026-09-03 신규] 미분류 큐 전체 일괄 재분석
//    - 현재 큐의 미분류 메일 전부를 최신 토픽 프로파일+프로젝트 인덱스로 순차 재분석
//    - 토픽 프로파일 갱신 직후 자동 제안 or 큐 모달 하단 "🔄 전체 재분석" 버튼으로 수동 실행
//    ※ 토픽 학습 자체가 자동 재스캔을 일으키지 않음 — 이 함수 호출 시에만 재분석이 시작됨
// ═══════════════════════════════════════════════════════════════════
// opts.noConfirm = true : 토픽 프로파일 갱신 후 자동 호출 경로 — confirm/alert 없이 시작
// 💡 [2026-09-07 무료 API 절약] 토픽 프로파일이 자동 재생성될 때마다(26-topic-profile.js의
//    _tpCheckAutoRegen, +10업무·쿨다운10분 기준) 이 함수가 noConfirm:true로 무조건 자동 호출돼
//    "그 순간 미분류인 메일 전부"를 처음부터 다시 AI에 태웠다 — 새 프로파일이 나온다고 방금 전에도
//    실패한 미분류 메일이 갑자기 풀리는 경우는 드문데, 프로젝트가 여러 개 활발히 돌아가면 이 자동
//    재생성이 하루에도 여러 번 발생해서 "미분류 30건 × 매번 재분석"처럼 API 호출이 기하급수로
//    낭비됨(실제 사용자 제보: 무료 한도 초과 오류). 자동 호출(noConfirm)일 때만, 최근에 이미
//    재분석을 시도했는데도 여전히 미분류인 건은 건너뛴다 — r.reanalyzedAt은 ms_pending_queue에
//    저장돼 새로고침에도 살아남으므로, 세션이 끊겨도(쿨다운 변수가 초기화돼도) 계속 보호된다.
//    수동 [🔄 전체 재분석] 버튼(noConfirm:false)은 사용자가 명시적으로 원한 것이므로 그대로 전량 처리.
var MS_AUTO_REANALYZE_SKIP_MS = 60 * 60 * 1000; // 1시간 이내 재시도 이력 있으면 자동 흐름에서 스킵
window._msBulkReanalyzeUnmatched = async function(opts) {
    const _noConfirm = !!(opts && opts.noConfirm);
    let unmatched = (window._msResults || []).filter(r => !r.project);
    let skippedRecent = 0;
    if (_noConfirm) {
        const _now = Date.now();
        unmatched = unmatched.filter(function(r) {
            if (!r.reanalyzedAt) return true;
            const isRecent = (_now - new Date(r.reanalyzedAt).getTime()) < MS_AUTO_REANALYZE_SKIP_MS;
            if (isRecent) skippedRecent++;
            return !isRecent;
        });
    }
    if (!unmatched.length) {
        if (!_noConfirm && window.showToast) window.showToast(window._t('미분류 메일이 없습니다.', 'No unclassified mail.'), 'info');
        else if (skippedRecent && window.showToast) window.showToast(window._t('🔄 자동 재분석 — 전부 최근에 이미 시도한 건이라 건너뜁니다(' + skippedRecent + '건, API 절약).', '🔄 Auto re-analysis — skipped all (' + skippedRecent + ') as they were already tried recently, to save API calls.'), 'info', 4000);
        return;
    }

    const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
    if (!apiKey) {
        if (window.showToast) window.showToast(window._t('⚠️ AI API 키를 먼저 설정해주세요.', '⚠️ Please set up the AI API key first.'), 'error');
        return;
    }

    // 수동 버튼 클릭(noConfirm=false)일 때만 confirm — 자동 흐름에서는 생략
    if (!_noConfirm) {
        if (!confirm(window._t(`미분류 메일 ${unmatched.length}건을 최신 토픽 프로파일로 재분석합니다.\n시간이 걸릴 수 있습니다 (건당 약 3~5초) — 계속할까요?`, `Re-analyzing ${unmatched.length} unclassified mail(s) with the latest topic profile.\nThis may take a while (about 3-5 sec each) — continue?`))) return;
    }

    const btn = document.getElementById('ms-queue-reanalyze-all-btn');
    const origBtnText = btn ? btn.textContent : '';
    let matched = 0, failed = 0;

    try {
        // 프로젝트 인덱스·설정은 한 번만 로드 (5분 캐시 활용)
        const projectList     = await window._msLoadProjectIndex();
        const candidates      = window._msFilterCandidateProjects(projectList || []);
        const candidatesForAI = candidates.length ? candidates : null;

        if (!candidatesForAI) {
            if (window.showToast) window.showToast(window._t(
                '⚠️ 매칭 가능한 진행 중 프로젝트가 없습니다. project_index.json 및 완료 여부를 확인해주세요.',
                '⚠️ No in-progress projects available to match. Please check project_index.json and completion status.'
            ), 'error', 6000);
            return;
        }

        const priorityConfig = await window.loadPriorityConfig();

        for (let i = 0; i < unmatched.length; i++) {
            const r = unmatched[i];
            if (btn) btn.textContent = `⏳ ${i + 1}/${unmatched.length} 재분석 중...`;

            try {
                const task = await msCallGemini(apiKey,
                    { subject: r.subject, sender: r.sender, date: r.date, body: r.body, fileName: r.fileName },
                    candidatesForAI, null, null);

                const projectTag   = window._msResolveAiProjectMatch(task, candidatesForAI);
                const wasUnmatched = !r.project;
                r.task        = task || r.task;
                r.project     = window._msProjectTagLabel(projectTag);
                r._projectTag = projectTag;
                r.matchReason = (task && task['매칭근거']) || r.matchReason || '';
                r.error       = !task ? 'AI분석실패' : null;
                r.selected    = !!task;
                r.reanalyzedAt = new Date().toISOString();

                if (task && priorityConfig) {
                    const scoreResult = window._msComputeTotalScore(r, task, priorityConfig);
                    r._score          = scoreResult.total;
                    r._scoreGrade     = window._msScoreGrade(scoreResult.total, priorityConfig.cutline);
                    r._scoreBreakdown = scoreResult.breakdown;
                    r._alarmWorthy    = scoreResult.total >= priorityConfig.cutline;
                }

                if (wasUnmatched && projectTag && task && window.TaskInbox) {
                    if (!window._msMailAlreadyInInbox(r)) {
                        const grade          = r._scoreGrade || '⚪';
                        const candidateNames = projectTag.candidates.map(c => c.model || c.customer).join(', ');
                        const sourceLabel    = `${grade}${r._score || 0}점 메일자동분석(일괄재분석` +
                            (projectTag.status === 'ambiguous'
                                ? `, AI판단 후보: ${candidateNames})` : `, ${candidateNames})`);
                        const mailRawObj = { subject: r.subject, sender: r.sender, to: r.to, cc: r.cc, date: r.date, body2000: r.body, fileName: r.fileName, key: r.key || '' };
                        window.TaskInbox.add(task, { source: sourceLabel, mailRaw: mailRawObj, matchedProject: projectTag, alarmWorthy: !!r._alarmWorthy });
                        // 🧭 [2026-11-21] 예전엔 여기서 끝 — "상" 인데도 대기에 남았다. 자동틱과 같은 조건이면 바로 배치.
                        await window._msAutoPlaceNewInboxItem(task, projectTag, mailRawObj, '일괄재분석 배치');
                    }
                }

                if (r.project) matched++;
            } catch (e) {
                failed++;
                console.warn('[일괄재분석 오류]', r.fileName, e);
            }

            // API 과부하 방지: 무료 티어 15 RPM = 4초에 1회 허용
            // 이전 500ms(=120 RPM)는 무료 한도 8배 초과 → 4000ms로 조정
            if (i < unmatched.length - 1) await new Promise(res => setTimeout(res, 4000));
        }
    } finally {
        window._msSaveQueueToStorage();
        if (window._msRefreshQueueBadges) window._msRefreshQueueBadges();
        if (window._msQueueCurrentType === 'unmatched') window._msRenderQueueModal('unmatched');
        if (btn) btn.textContent = origBtnText;
        const remaining = (window._msResults || []).filter(r => !r.project).length;
        if (window.showToast) {
            window.showToast(window._t(
                `🔄 일괄 재분석 완료 — ${unmatched.length}건 중 ${matched}건 매칭됨` +
                (remaining ? `, ${remaining}건 여전히 미분류` : ', 모두 매칭됨! 🎉') +
                (failed ? ` (${failed}건 오류)` : ''),
                `🔄 Batch re-analysis done — ${matched}/${unmatched.length} matched` +
                (remaining ? `, ${remaining} still unclassified` : ', all matched! 🎉') +
                (failed ? ` (${failed} error(s))` : '')
            ), matched > 0 ? 'info' : 'warning', 6000);
        }
    }
};

// ═══════════════════════════════════════════════════════════════════
// 💡 [2026-09-01 신규] "📭 미분류 메일" 재분석 요청 — 왜 미분류됐는지(💡 근거, matchReason)를 사용자가
//    읽어보고, 자기 판단(예: "관리번호는 다르지만 실제로 이 프로젝트 맞음")을 남겨서 그 메일 1건만
//    다시 AI에게 판단시킨다. 힌트는 선택 입력 — 비워도 그냥 재시도로 동작한다(msCallGemini의 5번째
//    인자 userHint로 전달되어 프롬프트에서 최우선 근거로 취급됨. 위 msCallGemini 프롬프트 수정 참고).
window._msOpenReanalyzeHintModal = function(fileName) {
    const r = (window._msResults || []).find(x => x.fileName === fileName);
    if (!r) return;
    window._msReanalyzeTarget = fileName;
    let modal = document.getElementById('ms-reanalyze-modal');
    if (!modal) {
        const _en = window._currentLang === 'en';
        modal = document.createElement('div');
        modal.id = 'ms-reanalyze-modal';
        modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9260; pointer-events:none;';
        modal.innerHTML = `
        <div id="ms-reanalyze-box" onclick="event.stopPropagation()" style="position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:340px; min-height:220px; pointer-events:auto;">
            <div id="ms-reanalyze-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2;">
                <span>🔄 <span id="ms-reanalyze-title">${_en ? 'Project Match Re-analysis Request' : '프로젝트 매칭 재분석 요청'}</span></span>
                <button onclick="event.stopPropagation(); document.getElementById('ms-reanalyze-modal').style.display='none'" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
            </div>
            <div style="padding:18px;">
                <div id="ms-reanalyze-subject" style="font-size:12px; color:#555; margin-bottom:6px; overflow-wrap:break-word;"></div>
                <div id="ms-reanalyze-prev-reason" style="font-size:11.5px; color:#a85d0a; background:#fff8e6; border:1px solid #ffe08a; border-radius:6px; padding:8px 10px; margin-bottom:10px; display:none;"></div>
                <label style="font-size:11.5px; color:#888; display:block; margin-bottom:6px;">${window._bi('위 근거를 참고해서, 실제로 어느 프로젝트 건인지(또는 왜 미분류가 맞는지) 의견을 남겨주세요 — 선택 입력, 비워두면 힌트 없이 그냥 다시 판단합니다.', 'Using the evidence above, say which project this mail really belongs to (or why unclassified is right) — optional; leave it blank to just re-judge without a hint.')}</label>
                <div style="margin-bottom:6px;">
                    <button id="ms-proj-picker-btn" onclick="window._msToggleProjPicker()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="font-size:12px; padding:4px 12px; height:28px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:5px; cursor:pointer; font-weight:bold; transition:background .15s, border-color .15s;">${window._bi('📋 프로젝트 선택 ▾', '📋 Pick projects ▾')}</button>
                    <span id="ms-proj-picker-selected-summary" style="display:inline-block; margin-left:6px; font-size:11px; color:#1971c2; vertical-align:middle;"></span>
                    <div id="ms-proj-picker-list" style="display:none; margin-top:4px; border:1px solid #ced4da; border-radius:6px; max-height:160px; overflow-y:auto; background:#fff; font-size:12px; box-shadow:0 2px 8px rgba(0,0,0,0.08);"></div>
                    <div id="ms-proj-picker-hint" style="display:none; font-size:10.5px; color:#888; margin-top:2px;">${window._bi('💡 2개 이상 선택하면 AI 단일 매칭 없이 선택한 프로젝트 전부로 곧바로 배분됩니다.', '💡 Pick two or more and it goes straight to all of them without a single AI match.')}</div>
                </div>
                <textarea id="ms-reanalyze-hint" ${window._biPh('예: 관리번호는 다르지만 실제로는 STELLAR32 건 맞음 / 예: 회의록이라 여러 프로젝트가 섞여있어서 미분류가 맞음', 'e.g. Ref. number differs but it is actually STELLAR32 / e.g. It is a meeting note mixing multiple projects, so unclassified is correct')}
                    style="width:100%; min-height:70px; font-size:13px; border:1px solid #ced4da; border-radius:6px; padding:8px; box-sizing:border-box; resize:vertical;"></textarea>
                <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:12px;">
                    <button onclick="window._msSubmitReanalyze()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="padding:6px 18px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">${window._bi('재분석 요청', 'Request re-analysis')}</button>
                    <button onclick="document.getElementById('ms-reanalyze-modal').style.display='none'" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="padding:6px 14px; background:#f8f9fa; color:#555; border:1px solid #ccc; border-radius:6px; font-size:13px; cursor:pointer; transition:background .15s;">${window._bi('취소', 'Cancel')}</button>
                </div>
            </div>
        </div>`;
        document.body.appendChild(modal);
        window._makeDraggable('ms-reanalyze-box', 'ms-reanalyze-drag');
        window._bindClickToFront('ms-reanalyze-modal');
    }
    document.getElementById('ms-reanalyze-subject').textContent = '📧 ' + (r.subject || '(제목없음)');
    const prevReasonEl = document.getElementById('ms-reanalyze-prev-reason');
    if (r.matchReason) { prevReasonEl.style.display = 'block'; prevReasonEl.textContent = '💡 이전 판단 근거: ' + r.matchReason; }
    else { prevReasonEl.style.display = 'none'; }
    document.getElementById('ms-reanalyze-hint').value = '';
    // 💡 [다수 프로젝트 선택] 항목을 열 때마다 이전 메일에서 남은 선택을 초기화 — 서로 다른 메일 사이에
    //    선택 상태가 새어들면 엉뚱한 메일이 엉뚱한 프로젝트로 배분될 수 있어 반드시 비워야 한다.
    window._msReanalyzeSelectedProjects = {};
    const summaryEl = document.getElementById('ms-proj-picker-selected-summary');
    if (summaryEl) summaryEl.textContent = '';
    modal.style.display = 'block';
    window.bringModalToFront('ms-reanalyze-modal');
};

window._msSubmitReanalyze = async function() {
    const fileName = window._msReanalyzeTarget;
    const hint = (document.getElementById('ms-reanalyze-hint').value || '').trim();
    const selectedMap = window._msReanalyzeSelectedProjects || {};
    const selectedList = Object.keys(selectedMap).map(function(k) { return selectedMap[k]; });
    document.getElementById('ms-reanalyze-modal').style.display = 'none';

    // 💡 [다수 프로젝트 선택] 사람이 직접 2개 이상의 프로젝트를 콕 집었다면, AI의 단일 매칭 판단보다
    //    그 선택을 우선해서 전부에 곧바로 등록한다(AI는 업무 필드 정규화 용도로만 호출됨).
    //    0개나 1개만 선택했을 때는 기존 동작(힌트 기반 AI 단일 매칭)을 그대로 유지한다.
    if (selectedList.length >= 2) {
        const targets = selectedList
            .map(function(c) { return { id: c.drive_file_id, name: c.file_name }; })
            .filter(function(t) { return t.id && t.name; });
        if (!targets.length) { alert(window._t('선택한 프로젝트에 드라이브 파일 정보가 없어 전송할 수 없습니다.', 'Cannot send — the selected project has no Drive file info.')); return; }
        await window._msQueueReanalyzeMulti(fileName, hint, targets);
        return;
    }
    await window._msQueueReanalyze(fileName, hint);
};

// 💡 [2026-09-03 신규] 재분석 모달 "프로젝트 선택 ▾" 드롭다운 — Drive 프로젝트 목록을 로딩해서 보여주고
//    클릭 한 번으로 textarea 힌트 자동 채움 (직접 입력보다 빠르고 오타 없음)
window._msToggleProjPicker = async function() {
    const listEl = document.getElementById('ms-proj-picker-list');
    const btn    = document.getElementById('ms-proj-picker-btn');
    if (!listEl) return;

    // 이미 열려있으면 닫기
    if (listEl.style.display !== 'none') {
        listEl.style.display = 'none';
        if (btn) btn.textContent = '📋 프로젝트 선택 ▾';
        return;
    }

    listEl.style.display = 'block';
    listEl.innerHTML = '<div style="padding:10px; text-align:center; color:#888; font-size:12px;">⏳ 목록 로딩 중...</div>';
    if (btn) btn.textContent = '📋 프로젝트 선택 ▴';

    try {
        const projects   = await window._msLoadProjectIndex();
        const candidates = window._msFilterCandidateProjects(projects || []);
        window._msProjPickerCache = candidates; // _msToggleProjPickerItem/_msRenderProjPickerList에서 참조
        window._msRenderProjPickerList();
    } catch(e) {
        listEl.innerHTML = '<div style="padding:10px; text-align:center; color:#e03131; font-size:12px;">로딩 실패 — 드라이브 연동 상태 확인 필요</div>';
        console.warn('[재분석 프로젝트 선택]', e);
    }
};

// 💡 [다수 프로젝트 선택] 후보 목록 HTML을 (다시) 그린다 — 체크 토글 시마다 선택 상태(✅)를 갱신하기
//    위해 _msToggleProjPicker에서 분리. window._msReanalyzeSelectedProjects(선택된 후보 idx→객체 맵)를
//    기준으로 각 항목의 체크 표시를 그린다.
window._msRenderProjPickerList = function() {
    const listEl = document.getElementById('ms-proj-picker-list');
    if (!listEl) return;
    const candidates = window._msProjPickerCache || [];
    const selected = window._msReanalyzeSelectedProjects || {};

    if (!candidates.length) {
        listEl.innerHTML = '<div style="padding:10px; text-align:center; color:#aaa; font-size:12px;">등록된 프로젝트가 없습니다.</div>';
        return;
    }

    // 💡 [2026-09-03] 맨 위에 "새 프로젝트 AI 추출" 고정 항목 추가 (다중선택 대상 아님 — 단독 액션)
    const newProjItem = '<div onclick="window._msPickNewProject()"'
        + ' onmouseover="this.style.background=\'#e6f6ea\';" onmouseout="this.style.background=\'#f6fff8\';"'
        + ' style="padding:8px 12px; cursor:pointer; border-bottom:2px solid #a8dab8; background:#f6fff8; transition:background .1s;">'
        + '<span style="font-weight:bold; color:#1f7a3d; font-size:12.5px;">➕ 새 프로젝트 AI 추출 — 이 메일로 프로젝트 정보 자동 분석</span>'
        + '<div style="font-size:10.5px; color:#888; margin-top:2px;">Gemini가 메일 내용을 분석해 프로젝트 정보를 채워줍니다. 검토 후 등록하세요.</div>'
        + '</div>';

    listEl.innerHTML = newProjItem + candidates.map(function(c, i) {
        // 표시 레이블: 모델명+인치 (없으면 파일명), 부제: 고객사 · 담당자
        const label = [c.model, c.inch ? c.inch + '"' : ''].filter(Boolean).join(' ') || c.file_name || '(프로젝트)';
        const sub   = [c.customer, c.assignee ? '담당: ' + c.assignee : ''].filter(Boolean).join(' · ');
        const isSel = !!selected[i];
        return '<div onclick="window._msToggleProjPickerItem(' + i + ')"'
            + ' onmouseover="this.style.background=\'' + (isSel ? '#d0ebff' : '#e8f4fd') + '\';" onmouseout="this.style.background=\'' + (isSel ? '#d0ebff' : '#fff') + '\';"'
            + ' style="padding:7px 12px; cursor:pointer; border-bottom:1px solid #f0f0f0; transition:background .1s; line-height:1.4; background:' + (isSel ? '#d0ebff' : '#fff') + ';">'
            + '<span style="color:#1971c2; margin-right:2px;">' + (isSel ? '☑' : '☐') + '</span>'
            + '<span style="font-weight:bold; color:#1a4f7a;">' + escapeHtml(label) + '</span>'
            + (sub ? '&nbsp;<span style="font-size:11px; color:#888;">· ' + escapeHtml(sub) + '</span>' : '')
            + '</div>';
    }).join('');
};

// 💡 [다수 프로젝트 선택] 항목 클릭 시 체크박스처럼 토글(선택/해제) — 드롭다운은 열어둔 채로 여러 개를
//    이어서 고를 수 있게 한다(예전엔 클릭 즉시 닫히고 힌트가 덮어써지는 단일선택이었음).
window._msToggleProjPickerItem = function(idx) {
    const c = window._msProjPickerCache && window._msProjPickerCache[idx];
    if (!c) return;
    window._msReanalyzeSelectedProjects = window._msReanalyzeSelectedProjects || {};
    if (window._msReanalyzeSelectedProjects[idx]) delete window._msReanalyzeSelectedProjects[idx];
    else window._msReanalyzeSelectedProjects[idx] = c;

    window._msRenderProjPickerList();
    window._msSyncReanalyzeHintFromSelection();
};

// 선택된 프로젝트 목록 → textarea 힌트 자동 채움 + 상단 요약 갱신.
// 1개 선택: 예전과 동일한 단일 힌트 문구(하위호환). 2개 이상: 여러 프로젝트를 나열하는 문구로
// 바뀌지만, 실제 배분 대상은 이 텍스트가 아니라 _msReanalyzeSelectedProjects 자체를 그대로 쓴다
// (window._msSubmitReanalyze 참고) — 텍스트는 AI 힌트 겸 사용자에게 보여주는 확인용.
window._msSyncReanalyzeHintFromSelection = function() {
    const selected = window._msReanalyzeSelectedProjects || {};
    const list = Object.keys(selected).map(function(k) { return selected[k]; });
    const labelOf = function(c) { return [c.model, c.inch ? c.inch + '"' : ''].filter(Boolean).join(' ') || c.file_name || '해당 프로젝트'; };

    const summaryEl = document.getElementById('ms-proj-picker-selected-summary');
    const hintNoteEl = document.getElementById('ms-proj-picker-hint');
    if (summaryEl) summaryEl.textContent = list.length ? ('✅ ' + list.length + '개 선택됨: ' + list.map(labelOf).join(', ')) : '';
    if (hintNoteEl) hintNoteEl.style.display = list.length >= 2 ? 'block' : 'none';

    const ta = document.getElementById('ms-reanalyze-hint');
    if (!ta || !list.length) return;
    ta.value = list.length === 1
        ? ('이 메일은 ' + labelOf(list[0]) + (list[0].customer ? ' (' + list[0].customer + ')' : '') + ' 건임')
        : ('이 메일은 다음 프로젝트들에 공통으로 해당할 수 있음: ' + list.map(labelOf).join(', '));
    ta.focus();
};

// ─── 🆕 [2026-11-25] 미분류 줄의 ➕ — 사내 목록(js/49)에서 찾은 프로젝트로 마법사를 채워 연다(AI 0회).
//    보관함 새 프로젝트 제안(_tiNewProjectOpen, js/14c)과 같은 순서: 새 빈 시트 → 마법사, 첫 저장 성공 뒤 미분류 결정론 재판정.
window._msQueueNewProject = function(fileName) {
    const r = (window._msQueueRows || []).find(function(x) { return x && x.fileName === fileName; })
           || (window._msResults || []).find(function(x) { return x && x.fileName === fileName; });
    const hit = r && window._ppMatchText ? window._ppMatchText((r.subject || '') + ' ' + (r.body || '')) : null;
    if (!hit || !window._npwOpen) {
        if (window.showToast) window.showToast(window._t('사내 목록에서 이 메일의 프로젝트를 다시 찾지 못했습니다', 'Could not find this mail project in the in-house list'), 'warning');
        return;
    }
    const p = hit.project || {};
    const model = p.model || p.name || '';
    const prefill = { customer: p.customer || '', model: model, keywords: [model].filter(Boolean) };
    window._npwOnCreated = function() {
        if (window.mailRouteTeamCandsReset) window.mailRouteTeamCandsReset();
        window._projectIndexCache = { data: null, at: 0 };
        // 색인 갱신(저장 직후 백그라운드)이 끝날 틈을 준다 — 그 뒤 미분류를 지금 규칙으로 다시 본다(AI 없음)
        setTimeout(function() { if (window.mailRouteRejudgeUnmatched) window.mailRouteRejudgeUnmatched({ toast: true }); }, 4000);
    };
    if (window._openAsNewSheet) window._openAsNewSheet('new_' + Date.now(), null, null);
    if (window._resetToBlankNoConfirm) window._resetToBlankNoConfirm(true);
    window._npwOpen(prefill, 'MP(EC)');
};

// ─── 💡 [2026-09-03] "새 프로젝트 AI 추출" — 미분류 메일 재분석 모달에서 선택 시
//    1. 드롭다운 닫기
//    2. Gemini로 메일 내용 분석 → 프로젝트 필드 추출
//    3. 28-new-project-wizard.js의 _npwOpen으로 위자드 열기 (MP(EC) 상태, AI pre-fill)
window._msPickNewProject = async function() {
    // 드롭다운 닫기
    const listEl = document.getElementById('ms-proj-picker-list');
    const btn    = document.getElementById('ms-proj-picker-btn');
    if (listEl) listEl.style.display = 'none';
    if (btn) btn.textContent = '📋 프로젝트 선택 ▾';

    // 💡 [2026-09-04 버그 수정] 새 시트 분리 확인 — 현재 프로젝트를 덮어쓰지 않도록 사전 확인
    if (!confirm(window._t('이 메일로 새 프로젝트를 생성합니다.\n현재 프로젝트는 탭에 유지됩니다.\n\n계속하시겠습니까?', 'This will create a new project from this mail.\nThe current project stays open in its tab.\n\nContinue?'))) return;

    // 새 시트 생성 + 화면 초기화 (startNewProject와 동일 패턴)
    if (window._openAsNewSheet) window._openAsNewSheet('new_' + Date.now(), null, null);
    if (window._resetToBlankNoConfirm) window._resetToBlankNoConfirm(true);

    // 재분석 모달 닫기 (위자드가 별도 창으로 열림)
    var _reanalModal = document.getElementById('ms-reanalyze-modal');
    if (_reanalModal) _reanalModal.style.display = 'none';

    const fileName = window._msReanalyzeTarget;
    const r = (window._msResults || []).find(function(x) { return x.fileName === fileName; });
    if (!r) {
        if (window._npwOpen) window._npwOpen({}, 'MP(EC)');
        return;
    }

    // 로딩 표시
    if (btn) { btn.textContent = '⏳ AI 분석 중...'; btn.disabled = true; }
    try {
        let prefill = {};
        if (window._npwExtractFromMail) {
            prefill = await window._npwExtractFromMail(r);
        }
        if (btn) { btn.textContent = '📋 프로젝트 선택 ▾'; btn.disabled = false; }

        // 위자드 열기 (MP(EC) 상태 자동 설정)
        if (window._npwOpen) {
            window._npwOpen(prefill, 'MP(EC)');
        } else {
            alert(window._t('위자드 모듈이 로드되지 않았습니다. 페이지를 새로고침 후 다시 시도해주세요.', 'The wizard module failed to load. Please refresh the page and try again.'));
        }
    } catch (e) {
        if (btn) { btn.textContent = '📋 프로젝트 선택 ▾'; btn.disabled = false; }
        console.warn('[_msPickNewProject]', e);
        // 추출 실패 시 빈 위자드라도 열기
        if (window._npwOpen) window._npwOpen({}, 'MP(EC)');
    }
};

// 💡 미분류 메일 1건을 (선택적 사용자 힌트와 함께) 다시 분석해서 그 자리에서 결과를 갱신한다.
//    새로 매칭되면 다른 자동 경로(자동틱/배치분석)와 동일하게 업무 보관함(TaskInbox)에도 추가한다
//    (이미 보관함에 있으면 중복 추가하지 않음 — fileName 기준 대조, 기존 자동 경로와 동일 규칙).
window._msQueueReanalyze = async function(fileName, hint) {
    const r = (window._msResults || []).find(x => x.fileName === fileName);
    if (!r) return;
    const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
    if (!apiKey) { alert(window._t('먼저 [🤖 AI 도구 → ⚙️ 설정 → AI 분석 설정]에서 AI API 키를 입력하고 저장해주세요.', 'Please enter and save your AI API key in [🤖 AI Tools → ⚙️ Settings → AI Analysis Settings] first.')); return; }
    if (window.showToast) window.showToast(window._t('🔄 재분석 중... "' + (r.subject || '').substring(0, 24) + '"', '🔄 Re-analyzing... "' + (r.subject || '').substring(0, 24) + '"'), 'info');
    try {
        const candidateList = window._msFilterCandidateProjects(await window._msLoadProjectIndex());
        const candidatesForAI = candidateList.length ? candidateList : null;
        const task = await msCallGemini(apiKey, {
            subject: r.subject, sender: r.sender, date: r.date, body: r.body, fileName: r.fileName
        }, candidatesForAI, null, hint || null);

        const projectTag = window._msResolveAiProjectMatch(task, candidatesForAI);
        const wasUnmatched = !r.project;
        r.task = task;
        r.project = window._msProjectTagLabel(projectTag);
        r._projectTag = projectTag;
        r.matchReason = (task && task['매칭근거']) || '';
        r.error = !task ? 'AI분석실패' : null;
        r.selected = !!task;
        r.reanalyzedAt = new Date().toISOString();
        r.reanalyzeHint = hint || '';

        // 💡 [2026-09-06 신규 → 2026-09-07 보완] 사용자가 직접 입력한 힌트("이 메일은 실제로 STELLAR32
        //    건 맞음" 등)는 이 1회 재분석 호출의 프롬프트에만 쓰이고 끝나면 그냥 버려지고 있었음 —
        //    실제로는 사람이 직접 확인해준 정답에 가까운 데이터라, 학습 로그(오매칭 신고와 같은 저장소)에
        //    남기고, 그 프로젝트의 토픽 키워드에도 반영한다(_tpAppendMailSignal — 메일 자동배치 성공 시와
        //    동일한, 이미 검증된 파이프라인 재사용).
        //    💡 [2026-09-07 사용자 피드백] "중/하로 분류돼 대기로 남는 업무는 확정이 아니니 학습에 쓰면
        //    안 될 것 같다" — 전적으로 동의. status==='matched'(AI 신뢰도 '상')로 확정된 경우에만 기록
        //    한다. 힌트를 줬는데도 여전히 애매(ambiguous)하거나 미분류로 남았다면, 사람이 준 정보조차
        //    AI를 확신시키지 못한 것이므로 확정된 사실로 취급하지 않고 아예 기록하지 않는다.
        if (hint && window._writeLearningEntry && projectTag && projectTag.status === 'matched') {
            const _rc = projectTag.candidates[0];
            if (_rc && _rc.drive_file_id) {
                window._writeLearningEntry(_rc.drive_file_id, {
                    type: 'reanalyze_hint',
                    reason: '미분류 재분석 힌트(확정)',
                    taskName: (task && task['업무명']) || '',
                    confidence: (task && task['매칭신뢰도']) || '',
                    matchedProjectId: _rc.drive_file_id,
                    matchedProjectName: _rc.file_name || _rc.model || _rc.customer || '',
                    matchBasis: _rc.model || _rc.customer || '',
                    matchKeywords: _rc.keywords ? _rc.keywords.slice(0, 8) : [],
                    sourceSnippet: (r.body || '').slice(0, 300),
                    userHint: hint
                });
                if (window._tpAppendMailSignal) {
                    window._tpAppendMailSignal(_rc.drive_file_id, task, { subject: r.subject, sender: r.sender, date: r.date, body2000: r.body, fileName: r.fileName });
                }
            }
        }

        if (task) {
            const priorityConfig = await window.loadPriorityConfig();
            const scoreResult = window._msComputeTotalScore(r, task, priorityConfig);
            r._score = scoreResult.total;
            r._scoreGrade = window._msScoreGrade(scoreResult.total, priorityConfig.cutline);
            r._scoreBreakdown = scoreResult.breakdown;
            r._alarmWorthy = scoreResult.total >= priorityConfig.cutline;
        }

        if (wasUnmatched && projectTag && task && window.TaskInbox) {
            if (!window._msMailAlreadyInInbox(r)) {
                const grade = r._scoreGrade || '⚪';
                const candidateNames = projectTag.candidates.map(c => c.model || c.customer).join(', ');
                const sourceLabel = `${grade}${r._score || 0}점 메일자동분석(재분석` + (projectTag.status === 'ambiguous' ? `, AI판단 후보: ${candidateNames})` : `, ${candidateNames})`);
                const mailRawObj = { subject: r.subject, sender: r.sender, to: r.to, cc: r.cc, date: r.date, body2000: r.body, fileName: r.fileName, key: r.key || '' };
                window.TaskInbox.add(task, { source: sourceLabel, mailRaw: mailRawObj, matchedProject: projectTag, alarmWorthy: !!r._alarmWorthy });
                // 🧭 [2026-11-21] 재분석도 자동틱과 같은 조건이면 바로 배치(사람 힌트로 확정된 건을 또 기다리게 하지 않는다)
                await window._msAutoPlaceNewInboxItem(task, projectTag, mailRawObj, '재분석 배치');
            }
        }

        window._msSaveQueueToStorage();
        if (window._msRefreshQueueBadges) window._msRefreshQueueBadges();
        window._msRenderQueueModal('unmatched');
        if (window.showToast) {
            if (task && projectTag && projectTag.status === 'matched') {
                window.showToast(window._t(`✅ 재분석 완료 — "${window._msProjectTagLabel(projectTag)}"로 매칭되어 업무 보관함에 추가됨`, `✅ Re-analysis done — matched to "${window._msProjectTagLabel(projectTag)}" and added to the Task Inbox`), 'info');
            } else if (task) {
                window.showToast(window._t('🔄 재분석 완료 — 여전히 미분류입니다(근거를 다시 확인해보세요)', '🔄 Re-analysis done — still unclassified (please review the reasoning again)'), 'warning');
            } else {
                window.showToast(window._t('⚠️ 재분석 실패(AI 분석에 실패했습니다)', '⚠️ Re-analysis failed (AI analysis was unsuccessful)'), 'error');
            }
        }
    } catch (e) {
        if (window.showToast) window.showToast(window._t('⚠️ 재분석 중 오류: ' + e.message, '⚠️ Error during re-analysis: ' + e.message), 'error');
    }
};

// 💡 [다수 프로젝트 선택] 미분류 메일 1건을 사용자가 직접 고른 2개 이상의 프로젝트에 곧바로 배분한다.
//    위 window._msQueueReanalyze와 달리 AI 매칭신뢰도/주매칭프로젝트번호로 라우팅을 결정하지 않고,
//    AI(msCallGemini)는 업무 필드(제목/일정/상세내용) 정규화 용도로만 호출한다 — 사람이 명시적으로
//    여러 프로젝트를 콕 집었다는 신호가 AI의 단일 매칭 판단보다 확실하기 때문이다. 실제 Drive 배분은
//    14d-distribution-ledger.js의 공용 헬퍼(distSendTaskToTargets)를 그대로 재사용한다.
window._msQueueReanalyzeMulti = async function(fileName, hint, targets) {
    const r = (window._msResults || []).find(x => x.fileName === fileName);
    if (!r) return;
    const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
    if (!apiKey) { alert(window._t('먼저 [🤖 AI 도구 → ⚙️ 설정 → AI 분석 설정]에서 AI API 키를 입력하고 저장해주세요.', 'Please enter and save your AI API key in [🤖 AI Tools → ⚙️ Settings → AI Analysis Settings] first.')); return; }
    if (window.showToast) window.showToast(window._t('🔄 재분석 중... "' + (r.subject || '').substring(0, 24) + '"', '🔄 Re-analyzing... "' + (r.subject || '').substring(0, 24) + '"'), 'info');
    try {
        const candidateList = window._msFilterCandidateProjects(await window._msLoadProjectIndex());
        const candidatesForAI = candidateList.length ? candidateList : null;
        const task = await msCallGemini(apiKey, {
            subject: r.subject, sender: r.sender, date: r.date, body: r.body, fileName: r.fileName
        }, candidatesForAI, null, hint || null);

        r.task = task;
        r.reanalyzedAt = new Date().toISOString();
        r.reanalyzeHint = hint || '';

        if (!task) {
            r.error = 'AI분석실패';
            window._msSaveQueueToStorage();
            window._msRenderQueueModal('unmatched');
            if (window.showToast) window.showToast(window._t('⚠️ 재분석 실패(AI가 업무 정보를 추출하지 못했습니다)', '⚠️ Re-analysis failed (AI could not extract task information)'), 'error');
            return;
        }

        if (window.showToast) window.showToast(window._t('📤 ' + targets.length + '개 프로젝트로 전송 중...', '📤 Sending to ' + targets.length + ' project(s)...'), 'info');
        // 🐛 [2026-09-12 버그수정] mailRaw를 안 넘겨서 이 경로로 배분된 업무는 "원문 보기" 버튼이 사라졌음
        const mailRawObj = { subject: r.subject, sender: r.sender, to: r.to, cc: r.cc, date: r.date, body2000: r.body, fileName: r.fileName, key: r.key || '' };
        const result = await window.distSendTaskToTargets(task, targets, { source: '미분류 재분석(다중전송)', mailRaw: mailRawObj });

        r.error = null;
        if (result.okNames.length) {
            r.selected = true;
            r.project = result.okNames.length + '개 프로젝트로 직접 배분됨: ' + targets.map(function(t) { return t.name; }).join(', ');
            r.matchReason = '사용자가 직접 선택한 ' + targets.length + '개 프로젝트로 배분';
        }

        window._msSaveQueueToStorage();
        if (window._msRefreshQueueBadges) window._msRefreshQueueBadges();
        window._msRenderQueueModal('unmatched');

        let msg = '';
        if (result.okNames.length) msg += `🎉 ${result.okNames.length}개 프로젝트로 전송 완료!\n· ` + result.okNames.join('\n· ');
        if (result.failNames.length) msg += (msg ? '\n\n' : '') + `❌ ${result.failNames.length}건 실패\n· ` + result.failNames.join('\n· ');
        alert(msg || window._t('전송할 항목이 없습니다.', 'Nothing to send.'));
    } catch (e) {
        if (window.showToast) window.showToast(window._t('⚠️ 재분석 중 오류: ' + e.message, '⚠️ Error during re-analysis: ' + e.message), 'error');
    }
};

// ═══════════════════════════════════════════════════════════════════
// 💡 [미분류 → 키워드 제안] 지금 열려있는(멀티시트) 프로젝트들의 model/customer 조각이
//    미분류 메일 본문에 등장하는데 project_index.json의 keywords엔 없는 경우를 찾아서 제안.
//    실제 반영은 project_index.json의 해당 항목 keywords 배열에 append (승인 없이 자동으로
//    project_index.json 전체를 rebuild하지 않음 — Summary "메일키워드" 필드에도 함께 반영해서
//    나중에 그 프로젝트를 저장해도 유실되지 않게 함)
// ═══════════════════════════════════════════════════════════════════
// 💡 "모델코드처럼 보이는" 패턴을 뽑아내는 로컬 휴리스틱 (AI 호출 없음, 글자수 하한은 기존
//    매칭 로직과 동일하게 MS_MIN_KEYWORD_LEN=3 그대로 사용):
//    - 소수점 규격 표기 (4.3, 31.5, 32.0", 31.5MVD)
//    - 영문+숫자 조합 코드 (STELLAR32, S32, KTS320DPS01)
//    - 대문자 3자+ 제품라인명 (OBSIDIAN, SHUFFLER — 전부 대문자로만 쓰인 경우)
//    - Title Case 단어 (Obsidian, Shuffler처럼 첫 글자만 대문자인 실제 표기 — 흔한 인사말/상투어는
//      스톱워드로 제외). 예전엔 전부 대문자 패턴만 잡아서 "Obsidian"처럼 자주 쓰이는 실제 표기를 놓쳤음
// 💡 대소문자를 섞어 적든(Design/DESIGN) 상관없이 걸러지도록, 목록은 소문자로 저장하고 조회할 때도
//    소문자로 비교한다(예전엔 대소문자가 정확히 일치할 때만 걸러져서 "PROTO"는 막아도 "Proto"는
//    새고, 그 반대도 마찬가지인 허점이 있었음).
window._MS_KW_STOPWORDS = new Set([
    'Hi','Hello','Dear','Regards','Thanks','Thank','Please','Best','Kind','Sincerely',
    'From','Subject','Date','To','Cc','Re','Fwd','Fw','The','This','That','With','For',
    'And','Are','Was','Were','You','Your','We','Our','Team','Email','Mail','Meeting',
    'Update','Review','Request','Attached','File','Files','Report','Today','Tomorrow',
    'Yesterday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday',
    'January','February','March','April','May','June','July','August','September',
    'October','November','December','Project','Info','Information',
    'Sample','Samples','Regarding','Check','Spec','Specs','Sheet','Follow','Kindly',
    'Confirm','Details','Comments','Comment','Question','Questions','Issue','Issues',
    'Status','Progress','Schedule','Timeline','Reminder','Feedback','Action','Items',
    'Item','Result','Results','Summary','Overview','Note','Notes','Draft','Final',
    'Version','New','Old','Next','Last','First','Second','Week','Weekly','Monthly',
    // 💡 [노이즈 제거] 회사 서명란/주소 블록 — 거의 모든 메일 하단에 반복돼서 "매우 자주 등장하는
    //    키워드"처럼 보이지만 실제로는 특정 프로젝트와 아무 상관 없는 상투어
    'Kortek','Corp','Corporation','Venture','Town','Yeonsu','Incheon','Korea','Seoul','Songdo',
    'Tel','Fax','Phone','Mobile','Home','Website','Address','Center','Confidentiality',
    'Statement','Sent','Original','Message','Disclaimer','Copyright','Rights','Reserved',
    // 💡 직급/호칭 — 사람 이름과 함께 자주 등장하지만 프로젝트 식별과 무관
    'Manager','Senior','Director','Leader','Head','Engineer','Chief','President','Staff',
    'Sales','Marketing','Department','Division','Group','Representative','Executive',
    // 💡 개발단계(WBS L0) 용어 — 모든 프로젝트가 공통으로 쓰는 범용 단계명이라 특정 프로젝트를
    //    식별하지 못함 (getSystemPrompt의 개발단계 목록과 동일)
    'Proto','RFI','RFQ','NRE','Award','Kick','Off','Design','EVT','ES','DVT','PVT','FAI',
    'PP','SOP','MP','EC','RMA','EOL',
    // 💡 전자제품 업계 범용 스펙/부품 용어 — 특정 프로젝트가 아니라 업계 전체에서 공용으로 쓰임
    'Panel','Touch','Glass','Black','White','Blue','Red','Green','Yellow','Size','Type',
    'Price','Color','Gamut','Resolution','Frequency','Interface','Board','Cable','Bracket',
    'Cover','Base','Source','Contents','Model','Code','Vendor','Production','Technology',
    'Curved','Maker','Remark','Slim','Driving','Luminance','Contrast','Ratio','Application',
    'Expected','LED','PCB','BOM','CAD','USB','LCM','OSD','LGD','BOE','REV','Tool','Firmware',
    'Bezel','Scaler','Dir','Anthony'
].map(function(w) { return w.toLowerCase(); }));
// 💡 [노이즈 제거] 승인시스템 문서번호 패턴(예: OW-20260814-013, PE-20260818-038)처럼 날짜가 박힌
//    사무행정 문서 ID는 프로젝트 키워드가 아니라 그 자체로 걸러야 함
window._MS_DOC_ID_PATTERN = /^[A-Z]{1,3}-\d{8}-\d{2,4}$/;
window._MS_SUSPICIOUS_PATTERNS = [
    /\b\d{1,3}\.\d{1,2}\s*(?:"|인치|MVD)?/g,
    /\b[A-Z][A-Z0-9\-]{1,}[0-9]\b/g,
    /\b[A-Z]{3,}\b/g,
    /\b[A-Z][a-z]{2,}\b/g
];
