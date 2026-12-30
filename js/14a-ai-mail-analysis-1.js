// [분리됨] 원본: js/14-ai-mail-analysis.js 의 1~772행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 메일 분석 → 간트차트 자동 추가 (Gemini AI) 1/2
// =========================================================
// 📧 메일 분석 → 간트차트 자동 추가 (Gemini AI)
// =========================================================

// 🧩 [2026-12-07] 기본 프롬프트 틀 만들기를 따로 뺐다 — 예전엔 페이지를 열 때 하단 카드가 이 창을 열고 바로 접으면서
//    부수적으로 만들어졌는데, 그 카드를 없애서(부품배치 카드로 교체) 시작할 때 js/19 가 이것만 따로 부른다.
window._ensureDefaultPromptTemplate = function() {
    if (!window._defaultPromptTemplate) {
    // 🐛 [2026-10-07 버그 수정] mailDate 인자가 빠져 있어서(undefined) "메일 발송일" 줄도
    //    "오늘 날짜" 줄과 똑같이 실제 날짜 문자열로 렌더링됐고, 아래 .replace()는 문자열 치환이라
    //    맨 처음 1개(오늘 날짜 줄)만 ${todayStr}로 되돌리고 "메일 발송일" 줄은 그 날짜가 그대로
    //    박혀버렸다 — 이 템플릿을 누군가 저장하면 그 날짜가 영구 고정되어, 이후 모든 메일 분석이
    //    실제 메일 날짜와 무관하게 그 날짜를 "메일 발송일"로 받는 사고로 이어짐. 다른 인자들과
    //    동일하게 '${mailDate}' 플레이스홀더 문자열을 그대로 넘겨서 제대로 보존되게 한다.
    window._defaultPromptTemplate = window._msBuildDefaultPrompt('${projectAssignee}', '${projectCustomer}', '${projectModel}', '${projectInch}', '${mailText}', '${mailDate}').replace(new Date().toISOString().split('T')[0], '${todayStr}');
    }
};

window.showMailAnalyzer = function() {
    // API 키 로드 (선택된 AI 제공사 기준)
    window.refreshAiKeyPanel();

    // 위치 선택 드롭다운 채우기
        window.populateInsertPosition();
    // ✅ 기본 프롬프트 미리 설정
    // 💡 [버그 수정] getSystemPrompt()가 아니라 _msBuildDefaultPrompt()를 직접 호출 — localStorage에
    //    저장된(오염됐을 수 있는) 프롬프트를 거치지 않고 항상 진짜 코드 기본값을 담도록 함
    window._ensureDefaultPromptTemplate();

    // 초기화
    document.getElementById('mail-content-input').value = '';
    document.getElementById('mail-result-section').style.display = 'none';
    document.getElementById('mail-error').style.display = 'none';
    document.getElementById('mail-analyzer-overlay').style.display = 'flex';
    window.bringModalToFront('mail-analyzer-overlay');
    // Phase 6: 토픽 프로파일 배지 갱신
    if (window._refreshTopicProfileBadge) window._refreshTopicProfileBadge();

    // 💡 새로 열 때는 "AI 분석" 버튼이 다시 전체 폭 단일 버튼으로 시작
    const analyzeBtn = document.getElementById('mail-analyze-btn');
    if (analyzeBtn) {
        analyzeBtn.disabled = false;
        analyzeBtn.innerHTML = window._currentLang === 'en' ? '🤖 AI Analyze' : '🤖 AI 분석';
        analyzeBtn.style.background = '#e8f4fd';
        analyzeBtn.style.borderColor = '#a5c8f0';
    }
    const loadingDiv = document.getElementById('mail-loading');
    if (loadingDiv) loadingDiv.style.display = 'none';
};
// 🐛 [2026-09-07 버그수정 — AI 문답과 동일 패턴] 페이지 로드 시 자동으로 최소화되는 4개 모달 중
//    하나(19-shared-modal-drag.js DEFAULTS) — 프로젝트 로드가 끝나기 전에 한 번 열려서
//    populateInsertPosition()의 "위치 선택" 드롭다운이 globalData 없이 "맨 마지막에 추가"
//    옵션 하나만 채운 채 최소화된다. 이후 프로젝트를 열어도, 타스크바 칩으로 "복원"만 하면
//    다시 채우지 않아 실제 업무 위치들이 계속 안 보였음. showMailAnalyzer() 전체를 다시 부르면
//    입력 중이던 메일 본문/분석 결과가 지워지므로(위 "초기화" 부분), 안전한(비파괴적) 부분만
//    골라 복원 훅에 등록 — 위치 드롭다운 + API 키 패널(로컬 설정 반영, 마찬가지로 무해함).
window._modalRefreshOnRestore = window._modalRefreshOnRestore || {};
window._modalRefreshOnRestore['mail-analyzer-modal'] = function() {
    if (window.populateInsertPosition) window.populateInsertPosition();
    if (window.refreshAiKeyPanel) window.refreshAiKeyPanel();
};

// 💡 텍스트박스에 다시 타이핑 시작하면, 이전 분석 결과 표시(✅완료/⚠️실패)로 남아있던
//    AI 분석 버튼을 원래 상태로 되돌림 (한 번만 등록되도록 플래그로 방지)
if (!window._mailInputListenerBound) {
    window._mailInputListenerBound = true;
    document.addEventListener('input', (e) => {
        if (e.target && e.target.id === 'mail-content-input') {
            const btn = document.getElementById('mail-analyze-btn');
            if (btn && !btn.disabled) {
                btn.innerHTML = window._currentLang === 'en' ? '🤖 AI Analyze' : '🤖 AI 분석';
                btn.style.background = '#e8f4fd';
                btn.style.borderColor = '#a5c8f0';
            }
        }
    });
}

window.closeMailAnalyzer = function(e) {
    if (e) return; // 배경 클릭 무시, X 버튼으로만 닫기
    document.getElementById('mail-analyzer-overlay').style.display = 'none';
};

// ─── 🔑 [2026-12-16 사용자 요청] 한 제공사에 API 키 여러 개 — 한도가 차면 같은 모델을 다음 키로 ───
//    저장: 첫 키는 예전 그대로 `<제공사>_api_key`(이 이름을 직접 읽는 곳이 여럿이라 안 바꾼다), 나머지는 `<제공사>_api_key_more`(JSON 배열).
//    소진·쿨다운은 키마다 따로 센다 — 원장(exhausted)의 열쇠가 '제공사:모델#키지문'. 지문은 되돌릴 수 없는 짧은 해시라 키 글자는 기록에 안 남는다.
//    키가 하나면 예전 동작 그대로다(키별 쿨다운은 키가 둘 이상일 때만 건다).
window._AI_KEY_STATE_KEY = 'gantt_ai_key_state_v1'; // { 지문: {day, ok, fail, badUntil, badMsg, cool:{모델: 시각}} }
window.AI_MULTI_KEY_POLICY = window.AI_MULTI_KEY_POLICY || { badKeyMin: 60, monthRecheckHour: 24, minuteCoolSec: 60, maxCoolSec: 86400, maxKeys: 10 };
window._aiKeyFp = function(key) {
    let h = 0x811c9dc5; const s = String(key || '');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36);
};
// 🔍 [2026-12-16 사용자 요청] 웹검색(Tavily) 키도 같은 목록을 쓴다 — LLM 이 아니라 AI_PROVIDERS 에는 안 넣는다(모델 선택·폴백에 섞인다)
window.AI_EXTRA_KEYS = window.AI_EXTRA_KEYS || { tavily: { label: 'Tavily', keyName: 'tavily_api_key', model: 'search', input: 'tavily-api-key', status: 'tavily-key-status', list: 'tavily-key-list' } };
window._aiKeyCfg = function(pk) { return window.AI_PROVIDERS[pk] || window.AI_EXTRA_KEYS[pk] || null; };
window._aiKeyUi = function(pk) { const x = window.AI_EXTRA_KEYS[pk]; return x || { input: 'mail-gemini-key', status: 'mail-key-status', list: 'mail-key-list', model: window.getActiveAiModel() }; };
window._aiKeyPanelRefresh = function(pk) { if (window.AI_EXTRA_KEYS[pk]) window._refreshTavilyKeyPanel(); else window.refreshAiKeyPanel(); };
window._aiKeysOf = function(pk) {
    const cfg = window._aiKeyCfg(pk); if (!cfg) return [];
    let more = [];
    try { more = JSON.parse(localStorage.getItem(cfg.keyName + '_more') || '[]'); } catch (e) { more = []; }
    return [localStorage.getItem(cfg.keyName)].concat(Array.isArray(more) ? more : [])
        .filter(function(k, i, a) { return k && typeof k === 'string' && a.indexOf(k) === i; });
};
window._aiKeysSave = function(pk, keys) {
    const cfg = window._aiKeyCfg(pk); if (!cfg) return;
    if (keys.length) localStorage.setItem(cfg.keyName, keys[0]); else localStorage.removeItem(cfg.keyName);
    if (keys.length > 1) localStorage.setItem(cfg.keyName + '_more', JSON.stringify(keys.slice(1))); else localStorage.removeItem(cfg.keyName + '_more');
    const st = window._aiKeyState();   // 지운 키의 상태는 같이 버린다
    const alive = {}; Object.keys(window.AI_PROVIDERS).concat(Object.keys(window.AI_EXTRA_KEYS)).forEach(function(p) { window._aiKeysOf(p).forEach(function(k) { alive[window._aiKeyFp(k)] = 1; }); });
    Object.keys(st).forEach(function(fp) { if (!alive[fp]) delete st[fp]; });
    window._aiKeyStateSave(st);
    window._aiClearProviderCooldown(pk);   // 새 키는 바로 써 볼 수 있어야 한다
};
window._aiKeyMask = function(k) { k = String(k || ''); return k.length > 12 ? k.slice(0, 4) + '••••' + k.slice(-4) : '••••' + k.slice(-2); };
window._aiKeyState = function() {
    try { return JSON.parse(localStorage.getItem(window._AI_KEY_STATE_KEY) || '{}') || {}; } catch (e) { return {}; }
};
window._aiKeyStateSave = function(st) { try { localStorage.setItem(window._AI_KEY_STATE_KEY, JSON.stringify(st)); } catch (e) { /* 기록 실패가 호출을 막지 않게 */ } };
window._aiKeyStateEdit = function(key, fn) {
    const st = window._aiKeyState(), fp = window._aiKeyFp(key), day = window._aiPacificDayKey();
    const e = st[fp] = st[fp] || {};
    if (e.day !== day) { e.day = day; e.ok = 0; e.fail = 0; }
    fn(e); window._aiKeyStateSave(st);
};
/** 오류 글의 "try again in 1h2m3.4s" → 초(없으면 null) */
window._aiRetryAfterSec = function(msg) {
    const m = /(?:retry|try again) in\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?!s))?\s*(?:([\d.]+)\s*s)?/i.exec(String(msg || ''));
    if (!m || !(m[1] || m[2] || m[3])) return null;
    return Math.ceil((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0));
};
/** 이 키로 이 모델을 지금 못 쓰는 이유 — {kind:'bad'|'day'|'minute', until} 또는 null. 쿨다운 설정 0(끔)이면 늘 null */
window._aiKeyBlock = function(pk, model, key) {
    if (!window.getAiProviderCooldownMin()) return null;
    const fp = window._aiKeyFp(key), now = Date.now(), e = window._aiKeyState()[fp] || {};
    if (e.badUntil > now) return { kind: 'bad', until: e.badUntil };
    if (e.monthUntil > now) return { kind: 'month', until: e.monthUntil };
    const ex = window._aiUsageLoad().exhausted[pk + ':' + model + '#' + fp];
    if (ex > now) return { kind: 'day', until: ex };
    const c = e.cool && e.cool[model];
    return c > now ? { kind: 'minute', until: c } : null;
};
/** 모델 하나의 일일 소진이 풀리는 시각 — 모든 키가 소진됐을 때만(하나라도 쓸 수 있으면 0). 키 오류인 키는 셈에서 뺀다 */
window._aiModelFreeAt = function(pk, model) {
    const ex = window._aiUsageLoad().exhausted, pm = pk + ':' + model, now = Date.now(), st = window._aiKeyState();
    let fps = window._aiKeysOf(pk).map(window._aiKeyFp);
    const good = fps.filter(function(f) { return !(st[f] && st[f].badUntil > now); });
    if (good.length) fps = good;
    if (!fps.length) return ex[pm] > now ? ex[pm] : 0;
    const u = fps.map(function(f) { return ex[pm + '#' + f] || 0; });
    return u.every(function(t) { return t > now; }) ? Math.min.apply(null, u) : 0;
};

window.saveGeminiKey = function() { window._aiKeyAddFromInput(window.AI_PROVIDERS[window.getActiveAiProvider()] ? window.getActiveAiProvider() : 'gemini'); };
window._aiKeyAddFromInput = function(pk) {
    const ui = window._aiKeyUi(pk), inp = document.getElementById(ui.input), status = document.getElementById(ui.status);
    const add = inp.value.split(/[\s,;]+/).filter(Boolean);   // 여러 개를 한 번에 붙여넣어도 된다
    if (!add.length) { alert(window._t('API 키를 입력해주세요.', 'Please enter the API key.')); return; }
    const keys = window._aiKeysOf(pk), fresh = add.filter(function(k, i) { return keys.indexOf(k) < 0 && add.indexOf(k) === i; });
    const room = Math.max(0, window.AI_MULTI_KEY_POLICY.maxKeys - keys.length), put = fresh.slice(0, room);
    add.filter(function(k) { return keys.indexOf(k) >= 0; }).forEach(function(k) { window._aiKeyStateEdit(k, function(e) { delete e.badUntil; delete e.monthUntil; delete e.cool; }); }); // 다시 넣은 키는 바로 다시 시도
    window._aiKeysSave(pk, keys.concat(put));
    inp.value = '';
    window._aiKeyPanelRefresh(pk);
    const full = fresh.length > put.length;
    status.textContent = full ? window._t('⚠️ 키는 ' + window.AI_MULTI_KEY_POLICY.maxKeys + '개까지 등록할 수 있습니다.', '⚠️ Up to ' + window.AI_MULTI_KEY_POLICY.maxKeys + ' keys.')
        : put.length ? window._t('✅ 키를 저장했습니다 — 모두 ' + (keys.length + put.length) + '개', '✅ Saved — ' + (keys.length + put.length) + ' key(s)')
        : window._t('ℹ️ 이미 등록된 키입니다.', 'ℹ️ This key is already saved.');
    status.style.color = full ? '#e67e22' : put.length ? '#28a745' : '#555';
};

// 지금 제공사의 키를 모두 지운다(키 하나씩은 목록의 번호를 눌러 −)
window.clearGeminiKey = function() {
    window._aiKeysSave(window.getActiveAiProvider(), []);
    document.getElementById('mail-gemini-key').value = '';
    window.refreshAiKeyPanel();
};

/** 등록된 키 목록 — 번호를 누르면 ↑↓＋− (앱 공용 행 조작 팝업) */
window._aiKeyListRender = function(which) {
    const pk = which || window.getActiveAiProvider(), ui = window._aiKeyUi(pk), box = document.getElementById(ui.list); if (!box) return;
    const keys = window._aiKeysOf(pk), model = ui.model, st = window._aiKeyState(), day = window._aiPacificDayKey();
    const T = window._t, left = function(u) { const s = Math.ceil((u - Date.now()) / 1000); return s < 120 ? T(s + '초', s + 's') : T(Math.ceil(s / 60) + '분', Math.ceil(s / 60) + ' min'); };
    const cur = keys.findIndex(function(k) { return !window._aiKeyBlock(pk, model, k); });
    box.innerHTML = keys.map(function(k, i) {
        const b = window._aiKeyBlock(pk, model, k), e = st[window._aiKeyFp(k)] || {}, today = e.day === day ? e : {};
        const s = b && b.kind === 'day' ? [T('⛔ 오늘 한도 소진 · ', '⛔ Daily quota used · ') + window._aiResetTimeLabel(b.until) + T(' 풀림', ''), '#c92a2a']
            : b && b.kind === 'month' ? [T('⛔ 이번 달 한도 소진 · ', '⛔ Monthly quota used · ') + window._aiResetTimeLabel(b.until) + T(' 다시 확인', ' recheck'), '#c92a2a']
            : b && b.kind === 'bad' ? [T('⚠️ 키 오류 · ' + left(b.until) + ' 뒤 다시 시도', '⚠️ Key rejected · retry in ' + left(b.until)), '#c92a2a']
            : b ? [T('⏳ 잠깐 한도 · ' + left(b.until) + ' 뒤', '⏳ Rate limited · ' + left(b.until)), '#e67e22']
            : i === cur ? [T('✅ 사용 중', '✅ In use'), '#28a745'] : [T('대기', 'Standby'), '#888'];
        return '<div class="ai-key-row" style="display:flex; align-items:center; gap:6px; padding:3px 0; border-bottom:1px solid var(--ui-cell-line, #e0e0e0); font-size:11.5px;">'
            + '<span data-rowops="1" data-ai-key-no="' + i + '" onclick="window._aiKeyOps(this,' + i + ',\'' + pk + '\')" title="' + T('누르면 순서 바꾸기(↑↓)·추가(＋)·삭제(−)', 'Click to move / add / delete') + '" style="width:24px; text-align:center; color:#888; cursor:pointer; flex-shrink:0;">' + (i + 1) + '</span>'
            + '<span style="font-family:Consolas,monospace; color:#333; flex-shrink:0;">' + window._aiKeyMask(k).replace(/[<>&"]/g, '') + '</span>'
            + '<span style="color:' + s[1] + '; flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + s[0] + (b && b.kind === 'bad' && e.badMsg ? ' — ' + String(e.badMsg).replace(/[<>&"]/g, '') : '') + '">' + s[0] + '</span>'
            + '<span style="color:#888; flex-shrink:0;">' + T('오늘 ', 'Today ') + (today.ok || 0) + (today.fail ? T(' · 실패 ', ' · fail ') + today.fail : '') + '</span></div>';
    }).join('');
};
window._aiKeyOpsOf = function(i, pk) {
    const ui = window._aiKeyUi(pk), keys = window._aiKeysOf(pk);
    const move = function(d) { return function() {
        const a = window._aiKeysOf(pk), t = a[i]; a[i] = a[i + d]; a[i + d] = t; window._aiKeysSave(pk, a); window._aiKeyPanelRefresh(pk);
        return document.querySelector('#' + ui.list + ' [data-ai-key-no="' + (i + d) + '"]'); };   // 팝업이 옮긴 줄을 따라간다
    };
    return {
        refresh: function(cell) { return window._aiKeyOpsOf(+cell.getAttribute('data-ai-key-no'), pk); },
        up: i > 0 ? move(-1) : null, down: i < keys.length - 1 ? move(1) : null,
        add: function() { const inp = document.getElementById(ui.input); if (inp) inp.focus(); },
        del: function() {
            if (!confirm(window._t('이 API 키를 목록에서 지울까요?\n', 'Remove this API key?\n') + window._aiKeyMask(keys[i]))) return;
            window._aiKeysSave(pk, window._aiKeysOf(pk).filter(function(k) { return k !== keys[i]; })); window._aiKeyPanelRefresh(pk);
        }
    };
};
window._aiKeyOps = function(el, i, pk) { if (window._rowOpsOpen && window._aiKeysOf(pk)[i]) window._rowOpsOpen(el, window._aiKeyOpsOf(i, pk)); };

// ─── 🔍 [2026-11-17 사용자 요청] 실시간 웹검색(Tavily) — LLM 자체 그라운딩은 전부 유료로
//    확인됐다(docs/ai-qa.md) — 검색은 우리가 직접 하고(월 1,000회 무료, 카드 불필요로 알려짐)
//    결과 텍스트만 프롬프트에 붙여 기존 무료 LLM한테 넘긴다(RAG, 기존 SAP 컨텍스트를 프롬프트에
//    붙이는 방식과 동일) — AI_PROVIDERS 와 분리된 독립 키(검색 전용, LLM 아님). ───
window.saveTavilyKey = function() { window._aiKeyAddFromInput('tavily'); };
window.clearTavilyKey = function() { window._aiKeysSave('tavily', []); window._refreshTavilyKeyPanel(); }; // 전부 지우기(하나씩은 목록 번호 ▸ −)
window._refreshTavilyKeyPanel = function() {
    const input = document.getElementById('tavily-api-key');
    const status = document.getElementById('tavily-key-status');
    const n = window._aiKeysOf('tavily').length, _en = window._currentLang === 'en';
    if (input) {
        input.value = '';
        input.placeholder = n ? window._t('다른 키 추가 (한도가 차면 자동으로 넘어감)', 'Add another key (used when a limit is hit)') : window._t('tvly-로 시작하는 Tavily API 키', 'Tavily API key starting with tvly-');
    }
    if (status) {
        if (n) { status.textContent = _en ? `✅ ${n} key(s) saved` : `✅ 키 ${n}개 저장됨`; status.style.color = '#28a745'; }
        else { status.textContent = _en ? '(optional — leave blank to skip)' : '(선택 — 비워두면 안 씀)'; status.style.color = '#888'; }
    }
    window._aiKeyListRender('tavily');
};
// 추론 모드 질문을 Tavily로 검색해 {ok, results:[{title,url,content}]} 또는 {ok:false, error} 반환.
// gas/Code.gs의 같은 GAS_URL을 그대로 쓴다(action 필드로 AI 생성과 분기) — 새 배포/새 URL 불필요.
// 🔑 [2026-12-16] 키가 여럿이면 막힌 키(한도·거절)만 건너뛰고 다음 키로. 검색어 문제·통신 오류는 키를 바꿔도 같으니 바로 실패로 돌려준다.
//    Tavily 오류 번호: 429 잠깐 한도 · 432/433 요금제(월) 한도 · 401/403 거절된 키. 월 한도는 풀리는 때를 안 알려 줘 하루 한 번만 다시 확인한다.
window._aiTavilySearch = async function(query) {
    const pk = 'tavily', keys = window._aiKeysOf(pk), multi = keys.length > 1, P = window.AI_MULTI_KEY_POLICY;
    if (!keys.length) return { ok: false, error: 'no_key' };
    // 키가 하나면 예전처럼 늘 보낸다. 여럿인데 모두 막혀 있으면 가장 먼저 풀릴 키로 한 번은 보내 본다
    let use = keys.filter(function(k) { return !multi || !window._aiKeyBlock(pk, 'search', k); });
    if (!use.length) use = keys.slice().sort(function(a, b) { return window._aiKeyBlock(pk, 'search', a).until - window._aiKeyBlock(pk, 'search', b).until; }).slice(0, 1);
    let err = 'search_failed';
    for (const key of use) {
        try {
            const res = await fetch(window._aiGasUrl(), {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({ action: 'tavilySearch', tavilyKey: key, query: query })
            });
            const data = await res.json();
            if (data.status === 'success') {
                window._aiKeyStateEdit(key, function(e) { e.ok++; delete e.badUntil; delete e.badMsg; delete e.monthUntil; delete e.cool; });
                if (multi) window._aiKeySwitchNotice(pk, keys, key);
                return { ok: true, results: data.results || [] };
            }
            err = data.message || 'search_failed';
        } catch (e) { return { ok: false, error: e.message }; }
        const month = /HTTP 43[23]\b|plan.{0,20}limit|usage limit/i.test(err), rate = !month && /HTTP 429\b|rate.?limit|excessive requests/i.test(err);
        const bad = !month && !rate && /HTTP 40[13]\b|invalid api key|unauthorized/i.test(err);
        window._aiKeyStateEdit(key, function(e) {
            e.fail++;
            if (month) e.monthUntil = Date.now() + P.monthRecheckHour * 3600000;
            else if (rate) { e.cool = e.cool || {}; e.cool.search = Date.now() + (window._aiRetryAfterSec(err) || P.minuteCoolSec) * 1000; }
            else if (bad) { e.badUntil = Date.now() + P.badKeyMin * 60000; e.badMsg = String(err).split('\n')[0].slice(0, 120); }
        });
        if (!month && !rate && !bad) break;
    }
    return { ok: false, error: err };
};

// ─── 🤖 AI 제공사 설정 (Gemini / Groq / Mistral) ───
window.AI_PROVIDERS = {
    gemini:  { label: 'Gemini (Google)',  keyName: 'gemini_api_key',  defaultModel: 'gemini-3.5-flash-lite',
               placeholder: 'AIza...', guideUrl: 'https://aistudio.google.com/apikey',
               guideText: '① aistudio.google.com 접속 → 구글 계정 로그인\n② 좌측 메뉴 [Get API key] → [Create API key] 클릭\n③ 생성된 키(AIza로 시작)를 복사 → 아래 입력란에 붙여넣고 저장\n※ 무료 발급 가능 (카드 등록 불필요)',
               guideTextEn: '① Go to aistudio.google.com → Sign in with Google\n② Left menu [Get API key] → [Create API key]\n③ Copy the key (starts with AIza) → paste below and save\n※ Free, no card required',
               // 💡 [2026-08-20] gemini-2.5-flash-lite가 "신규 사용자"에게 차단되는 게 확인되어(기존 사용자만 유예)
               //    3.x 세대로 전면 교체. 무료 등급 RPM/일일 한도 숫자는 구버전 값을 그대로 옮긴 추정치이므로
               //    실제 한도가 다르면 aistudio.google.com에서 재확인 필요.
               // 💡 [2026-09-22] gemini-2.5-pro도 같은 이유("no longer available to new users")로 차단됨 확인
               //    (구글 에러 메시지가 직접 models/gemini-3.1-pro-preview로 교체하라고 안내) → 교체.
               models: [
                   { id: 'gemini-3.5-flash-lite',  label: 'Gemini 3.5 Flash Lite', tier: 'free',         note: '🟢 무료 · 가장 빠름' },
                   { id: 'gemini-3.5-flash',       label: 'Gemini 3.5 Flash',      tier: 'free_limited', note: '🟡 무료(제한) · 균형' },
                   { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro',        tier: 'paid',         note: '🔴 유료 · 최고 품질' },
               ]},
    groq:    { label: 'Groq (오픈모델 무료 호스팅)',    keyName: 'groq_api_key',    defaultModel: 'openai/gpt-oss-120b',
               placeholder: 'gsk_로 시작하는 Groq API 키', guideUrl: 'https://console.groq.com/keys',
               guideText: '💡 Groq는 오픈소스 모델을 무료로 호스팅하는 플랫폼입니다.\n   키 1개로 아래 모든 모델 사용 가능\n\n① console.groq.com 접속 → 이메일 또는 구글 계정으로 로그인\n② 좌측 메뉴 [API Keys] → [Create API Key] 클릭\n③ 생성된 키(gsk_로 시작)를 복사 → 아래 입력란에 붙여넣고 저장\n※ 무료 발급 가능 (카드 등록 불필요)',
               guideTextEn: '💡 Groq is a platform that hosts open-source models for free.\n   One key covers all models below.\n\n① Go to console.groq.com → Sign in with email or Google\n② Left menu [API Keys] → [Create API Key]\n③ Copy the key (starts with gsk_) → paste below and save\n※ Free, no card required',
               // 💡 [2026-08-20] 기존 llama-3.3-70b-versatile / llama-4-maverick / deepseek-r1-distill-llama-70b가
               //    Groq 공식 지원 모델 목록(console.groq.com/docs/models)에서 전부 빠짐(사용중단) → 현재 목록으로 교체.
               //    Groq 모델 라인업은 자주 바뀌므로 또 실패하면 위 문서에서 최신 model ID 재확인 필요.
               // 💡 [2026-09-22] groq/compound가 이 계정에는 "does not exist or you do not have access to it"로
               //    매번 100% 실패(베타/권한 제한 추정, 일시적 quota 문제 아님) 확인 → 후보에서 제거.
               //    매 폴백 시도마다 반드시 실패하는 후보를 하나씩 거치며 시간을 낭비하고 있었음.
               models: [
                   { id: 'meta-llama/llama-4-maverick-17b-128e-instruct', label: 'Llama 4 Maverick (Meta)',  tier: 'free', note: '🟢 무료 · 범용 고품질 추천' },
                   { id: 'meta-llama/llama-4-scout-17b-16e-instruct',    label: 'Llama 4 Scout (Meta, 경량)', tier: 'free', note: '🟢 무료 · 빠름' },
                   { id: 'openai/gpt-oss-120b',  label: 'GPT-OSS 120B (OpenAI 오픈모델)', tier: 'free', note: '🟢 무료 · 범용' },
                   { id: 'openai/gpt-oss-20b',   label: 'GPT-OSS 20B (경량)',              tier: 'free', note: '🟢 무료 · 초경량' },
               ]},
    mistral: { label: 'Mistral (프랑스 AI)',  keyName: 'mistral_api_key', defaultModel: 'mistral-small-latest',
               placeholder: '(Mistral API 키)', guideUrl: 'https://console.mistral.ai/api-keys',
               guideText: '① console.mistral.ai 접속 → 계정 로그인\n② 좌측 메뉴 [API Keys] → [Create new key] 클릭\n③ 생성된 키를 복사 → 아래 입력란에 붙여넣고 저장\n※ Experiment 요금제 무료 (카드 등록 불필요)',
               guideTextEn: '① Go to console.mistral.ai → Sign in\n② Left menu [API Keys] → [Create new key]\n③ Copy the key → paste below and save\n※ Free under Experiment plan, no card required',
               models: [
                   { id: 'mistral-small-latest', label: 'Mistral Small', tier: 'free', note: '🟢 무료 · 속도 우선' },
                   { id: 'mistral-large-latest', label: 'Mistral Large', tier: 'paid', note: '🔴 유료 · 품질 우선' },
               ]},
    openrouter: { label: 'OpenRouter (무료모델 20개+)', keyName: 'openrouter_api_key', defaultModel: 'deepseek/deepseek-r1:free',
               placeholder: 'sk-or-로 시작하는 OpenRouter API 키', guideUrl: 'https://openrouter.ai/keys',
               guideText: '💡 OpenRouter는 무료 모델 20개 이상을 단 하나의 키로 쓸 수 있는 허브입니다.\n   Gemini/Groq/Mistral 키가 없어도 바로 사용 가능\n\n① openrouter.ai 접속 → 구글/깃허브 계정으로 로그인\n② 우측 상단 이름 → [Keys] 메뉴 → [Create Key] 클릭\n③ 생성된 키(sk-or-로 시작)를 복사 → 아래 입력란에 붙여넣고 저장\n※ 무료 발급 가능 (카드 등록 불필요, 무료 모델은 결제 없이 사용)',
               guideTextEn: '💡 OpenRouter is a hub for 20+ free models under one key.\n\n① Go to openrouter.ai → sign in with Google or GitHub\n② Top-right name → [Keys] → [Create Key]\n③ Copy the key (starts with sk-or-) → paste below and save\n※ Free, no card required for free models',
               // 💡 무료 모델은 ID 뒤에 :free 접미어. openrouter.ai/models?q=free 에서 최신 목록 확인.
               //    일일 50회(크레딧 $10 이상 보유 시 1000회) 제한. 모델 로테이션이 잦으므로 빈 응답 시 다른 모델로 바꿀 것.
               models: [
                   { id: 'deepseek/deepseek-r1:free',           label: 'DeepSeek R1 (추론특화)',         tier: 'free', note: '🟢 무료 · 추론·분석 강점' },
                   { id: 'meta-llama/llama-4-maverick:free',    label: 'Llama 4 Maverick (Meta)',        tier: 'free', note: '🟢 무료 · 범용 고품질' },
                   { id: 'meta-llama/llama-4-scout:free',       label: 'Llama 4 Scout (Meta, 경량)',     tier: 'free', note: '🟢 무료 · 빠름' },
                   { id: 'google/gemini-2.5-flash:free',        label: 'Gemini 2.5 Flash (경량 무료판)', tier: 'free', note: '🟢 무료 · OpenRouter 경유' },
                   { id: 'nvidia/llama-3.1-nemotron-nano-8b-v1:free', label: 'Nemotron Nano 8B (NVIDIA)', tier: 'free', note: '🟢 무료 · 초경량' },
               ]},
    // 💡 [2026-11-17 사용자 요청] "중국 쪽 무료 AI도 조사해서 추가" — 조사 결과 DeepSeek/Qwen은
    //    무료가 1회성(체험 크레딧·90일 한도)이라 "매일 쓰는 용도"엔 안 맞고, GLM(Zhipu/Z.ai)의
    //    Flash 계열만 기간·횟수 제한 없는 상시 무료로 여러 출처에서 확인됨 + OpenAI 호환
    //    엔드포인트라 Groq/Mistral과 똑같은 방식으로 붙일 수 있음(gas/Code.gs callOpenAiCompatible_
    //    재사용). ⚠️ 웹검색 기능은 여기도 건당 $0.01 과금(무료 아님) — 추가 목적은 "일반 채팅용
    //    무료 한도 하나 더"이지 날씨 같은 실시간 질문 해결이 아니다.
    glm:     { label: 'GLM (Zhipu AI, 중국)',  keyName: 'glm_api_key', defaultModel: 'glm-4.5-flash',
               placeholder: '(Z.ai API 키)', guideUrl: 'https://z.ai/manage-apikey/apikey-list',
               guideText: '💡 GLM(智谱/Z.ai)은 Flash 계열 모델을 상시 무료로 제공한다고 알려져 있습니다(기간·횟수 제한 없음 — 단 동시 요청 1개 제한, 공식 조건은 수시로 바뀔 수 있어 가입 시 다시 확인 필요).\n\n① z.ai/model-api 접속 → 계정 가입/로그인\n② z.ai/manage-apikey/apikey-list 에서 [Create API Key] 클릭\n③ 생성된 키를 복사 → 아래 입력란에 붙여넣고 저장\n※ 가입 자체는 무료지만 결제수단 등록을 요구할 수 있다는 보고도 있음(출처마다 다름) — 안내 화면에서 직접 확인하세요.',
               guideTextEn: '💡 GLM (Zhipu/Z.ai) reportedly offers its Flash models free with no time/count limit (max 1 concurrent request — official terms can change, re-check at signup).\n\n① Go to z.ai/model-api → sign up or sign in\n② On z.ai/manage-apikey/apikey-list click [Create API Key]\n③ Copy the key → paste below and save\n※ Signup itself is free, but some reports say a payment method may be requested — check the signup screen yourself.',
               models: [
                   { id: 'glm-4.5-flash', label: 'GLM-4.5 Flash', tier: 'free', note: '🟢 무료(보고됨) · 상시' },
                   { id: 'glm-4.7-flash', label: 'GLM-4.7 Flash', tier: 'free', note: '🟢 무료(보고됨) · 신모델' },
               ]},
    openai:  { label: 'OpenAI (GPT)',  keyName: 'openai_api_key', defaultModel: 'gpt-5.6-luna',
               placeholder: 'sk-로 시작하는 OpenAI API 키', guideUrl: 'https://platform.openai.com/api-keys',
               // 💡 다른 3곳(Gemini/Groq/Mistral)과 달리 OpenAI는 무료 등급이 없음 — 반드시 결제수단(카드) 등록 필요.
               guideText: '⚠️ 다른 AI와 달리 무료 등급이 없습니다 — 카드 등록(결제수단 연결) 후 사용량만큼 과금됩니다.\n\n① platform.openai.com/api-keys 접속 → OpenAI 계정 로그인(없으면 가입)\n② 좌측 메뉴 [Billing]에서 카드 등록 (결제수단 미등록 시 키가 있어도 호출 실패)\n③ [+ Create new secret key] 클릭 → 생성된 키(sk-로 시작)를 복사\n④ 아래 입력란에 붙여넣고 저장\n※ 신규 가입 시 소액 무료 크레딧이 한시적으로 제공될 수 있으나, 소진 후에는 카드로 과금됩니다.',
               guideTextEn: '⚠️ Unlike the other providers, OpenAI has no free tier — you must add a payment method; usage is billed.\n\n① Go to platform.openai.com/api-keys → Sign in (or sign up)\n② Left menu [Billing] → add a card (calls fail without a payment method, even with a valid key)\n③ Click [+ Create new secret key] → copy the key (starts with sk-)\n④ Paste below and save\n※ New accounts may get a small temporary free credit, but billing applies afterward.',
               models: [
                   { id: 'gpt-5.6-luna',  label: 'GPT-5.6 Luna',  tier: 'paid', note: '🟡 저비용 · 대량처리용' },
                   { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra', tier: 'paid', note: '🟠 균형 · 비용대비 성능' },
                   { id: 'gpt-5.6-sol',   label: 'GPT-5.6 Sol',   tier: 'paid', note: '🔴 최고 품질 · 고비용' },
               ]},
    // 🤖 [2026-12-21 사용자 요청 "클로드 api 도 사용가능하게"] Claude(Anthropic) — 무료 등급이 없어 OpenAI 처럼 자동 폴백 목록(_AI_FREE_FALLBACK_PROVIDER_ORDER)엔
    //    안 넣는다(사람이 고르지 않았는데 돈이 나가면 안 된다). 호출은 다른 제공사와 같은 GAS 프록시(gas/Code.gs callAnthropic_).
    //    모델 id·가격은 claude-api 공식 표(2026-11-03 기준, 입력/출력 $/1M 토큰): Haiku 5.5 $0.10/$0.50 · Sonnet 5.5 $2/$10 · Opus 5.5 $4/$20.
    //    셋 다 tier:'paid' 라 자동 모델 전환 후보에서 빠진다 — 한도가 차면 같은 모델의 다음 키, 그다음 '실패'(다른 제공사로는 교차 폴백 규칙대로).
    claude:  { label: 'Claude (Anthropic)',  keyName: 'claude_api_key', defaultModel: 'claude-haiku-5-5',
               placeholder: 'sk-ant-로 시작하는 Claude API 키', guideUrl: 'https://console.anthropic.com/settings/keys',
               guideText: '⚠️ 무료 등급이 없습니다 — 크레딧을 충전(결제수단 등록)한 뒤 사용량만큼 과금됩니다.\n\n① console.anthropic.com 접속 → 계정 로그인(없으면 가입)\n② [Settings → Billing]에서 크레딧 충전\n③ [Settings → API Keys] → [Create Key] 클릭 → 생성된 키(sk-ant-로 시작)를 복사\n④ 아래 입력란에 붙여넣고 저장\n※ claude.ai 구독(Pro 등)과는 별개의 계정·요금입니다.',
               guideTextEn: '⚠️ No free tier — add credits (payment method) first; usage is billed.\n\n① Go to console.anthropic.com → Sign in (or sign up)\n② [Settings → Billing] → add credits\n③ [Settings → API Keys] → [Create Key] → copy the key (starts with sk-ant-)\n④ Paste below and save\n※ Separate from a claude.ai subscription.',
               models: [
                   { id: 'claude-haiku-5-5',  label: 'Claude Haiku 5.5',  tier: 'paid', note: '🟡 유료 · 저비용 · 빠름' },
                   { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', tier: 'paid', note: '🟠 유료 · 균형' },
                   { id: 'claude-opus-5-5',   label: 'Claude Opus 5.5',   tier: 'paid', note: '🔴 유료 · 최고 품질' },
               ]}
};

window.getActiveAiProvider = function() {
    return localStorage.getItem('ai_provider') || 'gemini';
};
window.getActiveAiKey = function() {
    const cfg = window.AI_PROVIDERS[window._aiEffectiveProvider()] || window.AI_PROVIDERS.gemini;
    return localStorage.getItem(cfg.keyName);
};
// 🔀 [2026-12-16 사용자 신고 "키가 3개인데 자동 전환 못 하나"] 고른 제공사에 키가 하나도 없으면(실측: Groq 로 골라 두고 키는 Gemini 만 2개) '키 없음' 으로 끝나
//    등록된 다른 키를 안 썼다 → 키가 있는 무료 제공사를 대신 쓴다. 설정의 선택값(getActiveAiProvider)은 안 바꾼다. 다른 제공사 자동 전환을 꺼 두면 예전 그대로.
window._aiEffectiveProvider = function() {
    const p = window.getActiveAiProvider(), has = function(k) { const c = window.AI_PROVIDERS[k]; return !!(c && localStorage.getItem(c.keyName)); };
    if (has(p) || !window.getAiCrossProviderFallbackEnabled()) return p;
    return window._AI_FREE_FALLBACK_PROVIDER_ORDER.find(has) || p;
};
// 💡 [2026-08-20] 예전에 저장해둔 모델 선택값이 그 사이 제공사 쪽에서 사용중단된 경우를 대비한 목록.
//    getActiveAiModel()이 이 목록에 걸리면 저장값을 무시하고 현재 defaultModel로 자동 교체(+localStorage 갱신)해서,
//    "예전에 한 번 저장해둔 사용자"가 계속 같은 오류를 겪는 걸 막는다.
window._AI_DEPRECATED_MODEL_IDS = [
    'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro',
    'llama-3.3-70b-versatile', 'llama-4-maverick', 'deepseek-r1-distill-llama-70b',
    'groq/compound'
];
// 🐛 [2026-09-22 실사용 버그수정] 활성 제공사가 아닐 때(자동 전환·🧪 연결 테스트)는 사람이 그 제공사에 골라둔 모델을
//    무시하고 항상 defaultModel을 썼다 — Mistral을 활성으로 Large를 골라두면 분석은 되는데, Gemini 활성 상태의 폴백/테스트는
//    Small로 가서 429("Mistral은 되는데 테스트는 실패")가 났다. 그 제공사에 저장된 선택(ai_model_<provider>)을 우선한다.
window._aiProviderPreferredModel = function(providerKey) {
    if (providerKey === window.getActiveAiProvider()) return window.getActiveAiModel();
    const cfg = window.AI_PROVIDERS[providerKey] || window.AI_PROVIDERS.gemini;
    const saved = localStorage.getItem('ai_model_' + providerKey);
    const valid = saved && window._AI_DEPRECATED_MODEL_IDS.indexOf(saved) === -1 && (cfg.models || []).some(function(m) { return m.id === saved; });
    return valid ? saved : cfg.defaultModel;
};
window.getActiveAiModel = function() {
    const provider = window.getActiveAiProvider();
    const cfg = window.AI_PROVIDERS[provider] || window.AI_PROVIDERS.gemini;
    const saved = localStorage.getItem('ai_model_' + provider);
    if (saved && window._AI_DEPRECATED_MODEL_IDS.indexOf(saved) !== -1) {
        console.warn(`[AI 모델] 저장된 모델("${saved}")이 사용중단되어 기본값("${cfg.defaultModel}")으로 자동 교체합니다.`);
        localStorage.setItem('ai_model_' + provider, cfg.defaultModel);
        return cfg.defaultModel;
    }
    return saved || cfg.defaultModel;
};

// 💡 [2026-08-20] [자동 모델 페일오버] AI 제공사가 예고 없이 특정 모델을 사용중단시켜도
//    AI 분석 기능 전체가 죽지 않도록 하는 공용 네트워크 호출 헬퍼. 붙여넣기분석/AI프롬프트개선/
//    메일자동처리(ms) 3곳이 전부 이걸 거친다 — 한 곳만 고치면 전체에 적용됨.
//    - "모델이 사용중단/존재하지 않음" 유형 에러를 감지하면, 3초 대기 재시도 없이 같은 provider의
//      다음 후보 모델로 즉시 전환해서 재시도한다.
//    - 전환해서 성공하면 그 모델을 localStorage에 새 기본값으로 저장 — 다음 호출부터는 바로 그 모델 사용
//      (사람이 코드를 고치기 전까지 매번 실패→전환을 반복하지 않도록 자가치유).
//    - 그 외 에러(키 오류/네트워크 일시 오류 등)는 같은 모델로 기존처럼 짧게 재시도.
window._AI_MODEL_DEPRECATED_RE = /does not exist|no longer available|decommissioned|not found|deprecated/i;
// 🐛 [2026-09-07] "새 API 키를 발급받아도 quota exceeded가 그대로"라는 문의 대응.
//    무료 등급 일일/분당 한도(quota)는 API 키 문자열이 아니라 그 키가 속한 구글 클라우드 "프로젝트" 단위로
//    집계된다 — 같은 구글 계정으로 aistudio.google.com에서 키만 새로 발급하면 대부분 기존 기본 프로젝트를
//    그대로 재사용하므로, 키를 바꿔도 한도가 초기화되지 않는다. 이 패턴을 감지해 ①같은 provider의 다른
//    모델로 자동 전환을 시도하고(모델별로 별도 한도인 경우가 많음) ②그래도 다 막히면 원인과 대응법을
//    에러 메시지에 덧붙여 사용자가 "왜 새 키를 받아도 안 되는지" 바로 알 수 있게 한다.
window._AI_QUOTA_EXCEEDED_RE = /quota exceeded|exceeded your current quota|rate.?limit|429|resource_exhausted/i;
window._AI_QUOTA_HINT = '\n\n💡 무료 등급의 요청 한도(quota)는 API 키 문자열이 아니라 그 키가 속한 구글 클라우드 "프로젝트" 단위로 관리됩니다. 같은 구글 계정으로 키를 새로 발급해도 보통 기존 프로젝트를 그대로 재사용해서 한도가 초기화되지 않습니다.\n→ ① 몇 시간 뒤(태평양시간 자정 리셋) 다시 시도 ② aistudio.google.com에서 키 발급 시 "새 프로젝트"를 선택 ③ ⚙️ 설정에서 AI 제공사를 Groq/Mistral로 임시 전환 ④ 유료 결제 등급으로 전환';
// 🐛 [2026-09-22] "Quota exceeded... Please retry in 50.8s" 처럼 구글이 응답에 재시도 대기시간을
//    직접 알려줄 때가 있는데, 이건 "하루치 한도가 다 소진돼 몇 시간 기다려야 하는" RPD(일일) 한도가
//    아니라 "분당 요청수(RPM)" 한도라 아주 짧게(대개 1분 이내) 기다리면 바로 풀린다. 그런데도 위
//    _AI_QUOTA_HINT는 항상 "몇 시간 뒤(태평양시간 자정 리셋)"이라고만 안내해서, 실제로는 1분도 안
//    걸려 풀릴 상황을 사용자가 "오늘 하루 종일 막혔다"로 오해하게 만들고 있었다(실사용 제보로 확인).
//    응답에 재시도 대기시간이 짧게(3분 이내) 찍혀 있으면 그 초 단위 그대로 안내하도록 분기한다.
// errMessage에 구글이 알려준 "Please retry in Ns" 같은 짧은(3분 이내) 재시도 대기시간이 있으면
// 그 초 단위 숫자를 반환하고, 없거나 너무 길면(=RPM성이 아니라 일/시간 단위 한도로 추정) null.
window._aiExtractRetrySeconds = function(errMessage) {
    const m = /(?:retry|try again) in\s*([\d.]+)\s*s/i.exec(errMessage || '');
    if (!m) return null;
    const sec = Math.ceil(parseFloat(m[1]));
    return (sec > 0 && sec <= 180) ? sec : null;
};
window._aiBuildQuotaHint = function(errMessage, quotaKind, providerKey) {
    // 💡 [2026-09-22] Groq/Mistral의 429에 구글 전용 안내("구글 클라우드 프로젝트", "aistudio")가 붙던 문제 — 제공사별 안내
    // 🤖 [2026-12-21] 유료 제공사(OpenAI·Claude)엔 '무료 등급' 안내가 틀리다 — 계정 등급의 속도 제한이거나 크레딧 부족
    if (providerKey && (window._AI_PAID_PROVIDERS || []).indexOf(providerKey) >= 0) {
        const label = ((window.AI_PROVIDERS[providerKey] || {}).label || providerKey).split(' (')[0];
        return window._t(
            '\n\n💡 ' + label + '의 요청 속도/사용량 제한(429)입니다. 유료 계정도 사용 등급별로 분당 요청·토큰 수 한도가 있고, 크레딧이 떨어져도 막힙니다.\n→ ① 1분쯤 뒤 재시도 ② 콘솔에서 크레딧 잔액·사용 등급 확인 ③ 무료 제공사(Gemini/Groq) 키도 저장해 두면 자동으로 넘어갑니다',
            '\n\n💡 ' + label + ' rate/usage limit (429). Paid accounts also have per-minute request/token limits by usage tier, and calls stop when credits run out.\n→ ① retry in about a minute ② check credit balance and usage tier in the console ③ save a free provider key (Gemini/Groq) for automatic fallback');
    }
    if (providerKey && providerKey !== 'gemini') {
        const label = ((window.AI_PROVIDERS[providerKey] || {}).label || providerKey).split(' (')[0];
        return window._t(
            '\n\n💡 ' + label + '의 요청 속도/사용량 제한(429)입니다. 무료 등급은 초당·분당 요청 수와 토큰 수 제한이 낮아(Mistral 무료는 대략 초당 1회 수준) 큰 요청이나 연속 요청에서 자주 걸립니다. 보통 잠시 후 다시 시도하면 됩니다.\n→ ① 1분쯤 뒤 재시도 ② 다른 제공사(Gemini/Groq) 키도 저장해 두면 자동으로 넘어갑니다 ③ ⚙️ AI 분석 설정 → 🧪 제공사 연결 테스트로 상태 확인',
            '\n\n💡 ' + label + ' rate/usage limit (429). Free tiers have low per-second/per-minute request and token limits, so large or back-to-back requests hit them often. Usually retrying shortly works.\n→ ① retry in about a minute ② save a key for another provider (Gemini/Groq) for automatic fallback ③ ⚙️ AI Settings → 🧪 Test providers');
    }
    // 💡 [2026-09-22] 일일 한도로 판정된 경우(_aiClassifyQuotaError) — "30초 뒤 재시도" 안내가 틀린 경우였다.
    if (quotaKind === 'day') {
        const resetAt = window._aiNextPacificMidnight();
        return window._t(
            '\n\n💡 이건 분당 제한이 아니라 이 모델의 "하루 무료 한도"가 소진된 것입니다(최근 1분간 보낸 요청이 한도보다 적은데도 막혔으므로 분당 제한일 수 없음). 구글이 붙여주는 "Please retry in N초"는 일일 한도일 때도 붙어서 믿으면 안 됩니다.\n→ 리셋: ' + window._aiResetTimeLabel(resetAt) + ' (태평양시간 자정) — 그때까지 이 모델은 자동으로 호출하지 않습니다.\n→ 급하면 ⚙️ 설정에서 Groq/Mistral로 전환하거나 유료 등급으로 전환\n\n',
            '\n\n💡 This is not a per-minute limit — this model\'s free DAILY quota is used up (fewer requests than the limit were sent in the last minute, so it cannot be per-minute). Google adds "Please retry in Ns" even for daily limits.\n→ Resets at ' + window._aiResetTimeLabel(resetAt) + ' (Pacific midnight) — this model will be skipped until then.\n→ If urgent, switch to Groq/Mistral in ⚙️ Settings or upgrade to a paid tier.\n\n'
        ) + window._aiUsageSummaryText();
    }
    const sec = window._aiExtractRetrySeconds(errMessage);
    if (sec != null && quotaKind !== 'unknown') {
        return '\n\n💡 이건 "오늘 하루치 한도 소진"이 아니라 분당 요청 수(RPM) 제한입니다 — 짧은 시간에 요청이 몰려서 잠깐 걸린 것뿐이라 약 ' + sec + '초 후 재시도하면 바로 다시 됩니다.\n→ 계속 이 메시지만 반복된다면 ① 짧은 간격으로 여러 번 재시도하지 말고 위 대기시간만큼만 기다렸다 한 번만 시도 ② 메일 자동분석/자동수집이 백그라운드에서 같이 돌고 있지 않은지 확인 ③ 그래도 반복되면 유료 결제 등급으로 전환';
    }
    return window._AI_QUOTA_HINT;
};
// 🐛 [2026-09-07] "Request too large ... tokens per minute (TPM): Limit 8000, Requested 65649"
//    — Groq 무료 등급처럼 "요청 1건의 크기(토큰 수)" 자체에 낮은 상한이 걸린 제공사에서는, 업무가
//    많은 프로젝트에서 AI 요약/AI 문답을 실행하면 한 번에 보내는 프롬프트가 그 상한을 넘어 매번
//    실패한다 — 위 quota(하루/분당 "횟수") 문제와 달리 시간을 둬도 소용없고, 요청 자체를 줄여야
//    해결됨. ⚙️ AI 분석 설정에 새로 생긴 "최대 참고 업무 건수" 설정으로 유도한다.
// 🐛 [2026-09-22 실사용 버그수정] "Request Entity Too Large"(표준 HTTP 413 문구 — 모델별 상세
//    설명 없이 훨씬 더 큰 페이로드가 Groq 쪽 앞단(로드밸런서 등)에서 거부될 때 나옴)가 기존
//    "request too large"(중간에 "Entity" 없음, Groq가 모델별로 주는 상세 TPM 초과 메시지)와
//    안 걸려서 isTooLarge=false → skipRemainingRetries 안 걸리고 allCandidatesFailed도 안 남아
//    쿨다운 등록 자체가 안 되고 있었다 — 그 결과 이 실패 유형만 겪은 제공사는 매번 계속
//    두드려져서 "쿨다운을 도입했는데도 여전히 너무 빨리 소진된다"는 제보로 이어짐.
window._AI_REQUEST_TOO_LARGE_RE = /요청이 너무 큼|request too large|request entity too large|payload too large|\b413\b|tokens per minute|context length exceeded|maximum context length|too many tokens|context_length_exceeded/i;
window._AI_REQUEST_TOO_LARGE_HINT = '\n\n💡 무료 등급은 보통 "요청 1건의 토큰 수" 자체에도 낮은 상한이 걸려 있습니다(예: Groq 무료 등급의 분당 토큰(TPM) 한도). 업무가 많은 프로젝트에서 AI 요약/AI 문답을 실행하면 한 번에 보내는 프롬프트가 그 상한을 넘어버려서, 시간을 두고 재시도해도 소용없고 요청 크기 자체를 줄여야 합니다.\n→ ① ⚙️ AI 분석 설정 → 📉 요청 크기 제한에서 "최대 참고 업무 건수"·"최대 글자 수"를 줄이기 ② 요청 크기 제한이 더 넉넉한 제공사(Gemini 등)로 임시 전환 ③ 유료 등급으로 전환';
// 🐛 [2026-09-10] "⚠️ 오류: Error: Internal error encountered." 문의 대응. 이건 구글 Gemini API
//    자체의 일시적 5xx 백엔드 오류라 우리 프롬프트/코드와 무관하게 터질 수 있는데, 기존엔 이 패턴이
//    위 세 정규식(deprecated/quota/too-large) 어디에도 안 걸려서 "다른 이유로 실패한 것"으로 취급 —
//    같은 모델로 짧게 2번만 재시도하고 바로 실패 처리했다(= 다른 모델로는 안 넘어감). 하지만 이 오류는
//    "그 모델 인스턴스의 일시적 문제"에 가까워서 다른 모델(또는 다른 provider 후보)로 바꾸면 성공할
//    가능성이 실제로 있으므로, deprecated/quota/too-large와 동일하게 "이 모델은 포기하고 바로 다음
//    후보 모델로 전환"하도록 편입시킨다.
// 🤖 [2026-12-21] Claude 의 529(Overloaded, 서버 과부하)도 같은 성격 — 그 모델은 두고 다음 후보로
window._AI_INTERNAL_ERROR_RE = /internal error|internal server error|\b500\b.*internal|internal_error|\b529\b|overloaded/i;
window._AI_INTERNAL_ERROR_HINT = '\n\n💡 이 메시지는 구글 Gemini API 쪽의 일시적 서버 오류입니다(우리 앱의 설정 문제가 아님). 대부분 몇 초~몇 분 뒤 재시도하면 해결됩니다.\n→ ① 같은 요청을 다시 시도 ② 계속되면 ⚙️ 설정에서 AI 모델을 다른 걸로 바꾸거나 Groq/Mistral 등 다른 제공사로 임시 전환';

// 💡 [2026-09-22 신규, 사용자 요청] 전역 호출 간격 — 메일 자동분석(여러 건 연속 AI 호출)과 AI 문답을
//    동시에 쓰면 짧은 시간에 요청이 몰려서, 무료 등급의 분당 요청 한도(RPM)를 실제 필요한 것보다
//    빨리 태워버린다("모델 자동전환을 손보기 전에 애초에 한도 자체를 덜 건드리자"는 사용자 판단).
//    callAiBackend가 모든 AI 기능(메일분석/AI문답/AI요약 등)의 공용 진입점이라 여기 한 곳에만
//    넣으면 앱 전체에 적용된다. Promise 체인으로 직렬화해서 "동시에 여러 호출이 몰려도" 실제
//    네트워크 호출 시작 시각 사이에 최소 간격을 보장하며 순서대로(먼저 온 순) 내보낸다.
// 🐛 [2026-09-22] 실사용 로그에서 "limit: 20"(gemini-3.5-flash 분당 요청수, RPM) 초과가 확인됨 —
//    20 RPM은 평균 3000ms 간격이 한계인데 기존 2500ms 간격은 여유가 전혀 없어(최대 24회/분) 쉽게
//    넘었다. 후보 모델 재시도·메일 자동분석 등 여러 호출이 겹칠 때를 감안해 여유를 두고 3500ms로 상향.
//    ⚠️ [2026-09-22 정정] 위 "limit: 20 = RPM" 해석은 틀렸을 가능성이 높다 — 3500ms 간격이면 1분에 최대
//    17회라 20회 분당 한도에 걸릴 수가 없는데도 계속 걸렸다 → 실제로는 "하루 20회" 일일 한도. 판정은
//    아래 _aiClassifyQuotaError가 결정론적으로 한다. 이 간격 자체는 분당 한도 보호용으로 그대로 둔다.
window._AI_MIN_CALL_GAP_MS = 3500;
window._aiCallQueueTail = window._aiCallQueueTail || Promise.resolve();
window._aiThrottleGate = function() {
    const p = window._aiCallQueueTail.then(function() {
        const elapsed = Date.now() - (window._aiLastCallStartedAt || 0);
        const remain = window._AI_MIN_CALL_GAP_MS - elapsed;
        if (remain > 0) return new Promise(function(r) { setTimeout(r, remain); });
    }).then(function() {
        window._aiLastCallStartedAt = Date.now();
    });
    window._aiCallQueueTail = p.catch(function() { /* 실패해도 다음 대기자는 막지 않음 */ });
    return p;
};

// 💡 [2026-09-22 신규, 사용자 요청] 한 제공사(provider) 안에서 후보 모델을 순서대로 시도하는 부분을
//    별도 함수로 뽑아냈다 — callAiBackend가 활성 제공사뿐 아니라 "그 제공사가 완전히 막혔을 때
//    다른 무료 제공사로" 넘어가는 로직을 아래에서 추가하는데, 그때도 완전히 같은 시도 로직을
//    그대로 재사용하기 위함(새 재시도/판정 코드를 두 벌 만들지 않음). 동작 자체는 예전
//    callAiBackend 본문 그대로 — 순서만 함수로 옮겼다.
async function _aiTryProviderCandidates(providerKey, apiKey, prompt, opts, GAS_URL) {
    const cfg = window.AI_PROVIDERS[providerKey] || window.AI_PROVIDERS.gemini;
    // 활성 제공사면 사람이 고른(또는 예전에 자동전환된) 모델을 1순위로, 아니면 그 제공사의 기본 무료 모델부터.
    const activeModel = opts.model || window._aiProviderPreferredModel(providerKey);   // opts.model — 부르는 쪽이 모델을 정할 때(어려운 문답만 Claude Sonnet, js/109 2026-12-21)
    // 시도 순서: 활성 모델 → 나머지 후보 모델(같은 provider, 중복 제거). 유료(tier:'paid') 모델은
    // 자동전환 후보에서 제외 — 무료 등급 키로는 애초에 호출이 안 돼서(실사용 확인: gemini-3.1-pro가
    // 무료 등급 한도 "limit: 0"으로 거부됨) 자동전환 후보에 넣어봐야 매번 헛되이 한 번 더 실패할 뿐.
    // 사람이 설정에서 유료 모델을 직접 골랐을 때(그 경우 activeModel 자체가 유료)는 최초 시도만 존중.
    const candidates = [activeModel].concat((cfg.models || []).filter(m => m.tier !== 'paid').map(m => m.id).filter(id => id !== activeModel));

    const maxRetryPerModel = opts.maxRetryPerModel || 2;
    const retryDelayMs = opts.retryDelayMs != null ? opts.retryDelayMs : 3000;
    let lastErr = null;
    // 🔑 [2026-12-16] 키가 여럿이면 같은 모델을 키만 바꿔 먼저 다 써 보고, 모든 키가 막힌 뒤에 다음 모델로. 저장 안 된 키를 직접 넘기면(시험) 그 키 하나만
    const _saved = window._aiKeysOf(providerKey);
    const keys = (!opts.onlyThisKey && _saved.indexOf(apiKey) >= 0) ? _saved : [apiKey];
    const multi = keys.length > 1, badNow = {};
    let minuteErr = null; // 잠깐 막힌 키가 있으면 마지막 안내는 '오늘 소진' 이 아니라 이것

    for (let ci = 0; ci < candidates.length; ci++) {
        const model = candidates[ci];
        let skipRemainingRetries = false; // 모델 사용중단 또는 할당량 초과 — 같은 모델로 더 재시도해도 소용없음
        // 💡 [2026-09-22] 오늘 일일 한도가 이미 소진된 모델은 호출하지 않고 다음 후보로(낭비 호출 0)
        const blocks = keys.map(function(k) { return window._aiKeyBlock(providerKey, model, k); });
        // 키 오류뿐이면 그래도 한 번은 보내 본다(그래야 왜 안 되는지 글이 나온다)
        let usable = keys.filter(function(k, i) { return !badNow[k] && !(blocks[i] && (blocks[i].kind !== 'bad')) && !(multi && blocks[i]); });
        if (!usable.length && blocks.every(function(b) { return b && b.kind === 'bad'; })) usable = keys.filter(function(k) { return !badNow[k]; });
        const soon = blocks.filter(function(b) { return b && b.kind === 'minute'; }).map(function(b) { return b.until; });
        if (!usable.length && soon.length) {
            const sec = Math.max(1, Math.ceil((Math.min.apply(null, soon) - Date.now()) / 1000));
            lastErr = minuteErr = new Error(window._t(`${model}: 등록된 키가 모두 잠깐 한도(rate limit)에 걸림 — retry in ${sec}s`, `${model}: all saved keys are rate limited — retry in ${sec}s`));
            lastErr._quotaKind = 'minute';
            continue;
        }
        if (!usable.length) {
            const days = blocks.filter(function(b) { return b && b.kind === 'day'; }).map(function(b) { return b.until; });
            if (!days.length) return { ok: false, error: lastErr || new Error(window._t('등록된 키가 모두 거절되었습니다', 'All saved keys were rejected')) };
            const until = Math.min.apply(null, days);
            lastErr = new Error(window._t(`${model}: 오늘 무료 한도 소진 — ${window._aiResetTimeLabel(until)} 리셋까지 건너뜀`, `${model}: daily free quota used up — skipped until ${window._aiResetTimeLabel(until)}`));
            lastErr._quotaKind = 'day';
            continue;
        }
        let _big = window._aiPromptTooLargeFor(providerKey, model, (prompt || '').length);
        let promptUse = prompt;
        if (_big && window.AI_COMPACT_POLICY.enabled && opts.compact !== false && localStorage.getItem('gantt_ai_compact_off') !== '1') {
            // 🐛 [2026-12-15 실측] 여기서 _qaLoopQuestion(도구 루프가 마지막으로 받은 질문)을 빌려 쓰다가, 루프를 안 지난 "자재 132472 …" 를 **앞 질문**("UL 성적서 …") 기준으로
            //    줄여 엉뚱한 답이 나왔다 → 지금 질문은 부르는 쪽이 opts.question 으로 넘긴다. 없으면 프롬프트 끝부분.
            const target = Math.floor(_big.cap * window.AI_COMPACT_POLICY.budget * (_big.cpt || 1.8));
            // 부르는 쪽이 작은 판을 만들어 주면(도구 루프) 그것 — 일반 줄이기는 도구 부르는 법까지 잘라 먹었다
            const small = (opts.smallPrompt && opts.smallPrompt(target)) || window._aiCompactPrompt(prompt, target, opts.question);
            if (small.length <= target * 1.05) { console.warn('[AI 요청 줄이기] ' + providerKey + ':' + model + ' ' + (prompt || '').length + '자 → ' + small.length + '자'); promptUse = small; _big = null; }
        }
        if (_big) {
            lastErr = new Error(window._t(`${model}: 요청이 너무 큼(예상 ${_big.est.toLocaleString()} 토큰 > 요청당 한도 ${_big.cap.toLocaleString()}) — 호출 없이 건너뜀`, `${model}: request too large (est. ${_big.est.toLocaleString()} tokens > per-request cap ${_big.cap.toLocaleString()}) — skipped without calling`));
            continue;
        }
        for (let ki = 0; ki < usable.length; ki++) {
        const useKey = usable[ki], hasNextKey = ki < usable.length - 1;
        let nextKey = false; // 이 키만 막혔다 — 같은 모델을 다음 키로
        for (let attempt = 1; attempt <= maxRetryPerModel; attempt++) {
            if (opts.isCancelled && opts.isCancelled()) return { ok: false, error: new Error('사용자가 중단함') };
            await window._aiThrottleGate();
            if (opts.isCancelled && opts.isCancelled()) return { ok: false, error: new Error('사용자가 중단함') };
            window._aiUsageRecordAttempt(providerKey, model, undefined, null, useKey);
            try {
                const res = await fetch(GAS_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain' },
                    body: JSON.stringify({ userApiKey: useKey, prompt: promptUse, provider: providerKey, model, imageParts: opts.imageParts || null, search: !!opts.webSearch })
                });
                const data = await res.json();
                if (data.status !== 'success') throw new Error(data.message || '구글 서버 응답 오류');
                // 💡 [2026-09-22] 호출부 20여 곳이 전부 Gemini 형식(result.candidates[0].content.parts[0].text)으로 답을 꺼낸다 —
                //    Groq/Mistral(OpenAI 호환 choices 형식)으로 온 응답도 여기서 Gemini 형식을 덧붙여 통일한다(호출부 수정 불필요).
                // 🧹 [2026-12-15 실측] GPT-OSS(Groq) 는 답에 "【1†source】" 같은 내부 인용 표시를 섞는다 — 사람에게 뜻 없는 글자라 지운다(Gemini 형식으로 덮어 호출부 전부에 적용)
                let _txt = window._aiExtractText(data);
                if (_txt && /【[^】]{0,40}(†|조회|qa_|gw_|jira_)[^】]{0,40}】/.test(_txt)) { _txt = _txt.replace(/\s?【[^】]{0,40}(†|조회|qa_|gw_|jira_)[^】]{0,40}】/g, ''); data.result = Object.assign({}, (data.result && typeof data.result === 'object') ? data.result : {}, { candidates: [{ content: { parts: [{ text: _txt }] } }] }); }
                if (_txt && promptUse !== prompt && opts.question) {
                    const _bad = window._aiUngrounded(_txt, prompt, opts.question);
                    if (_bad.length) {
                        console.warn('[AI 근거 검사] ' + model + ' 답에 자료에 없는 것: ' + _bad.join(', '));
                        return { ok: false, error: new Error(window._t(
                            `이 답은 보여 주지 않았습니다 — 지금 쓰는 무료 모델(${model})이 자료에 없는 내용(${_bad.slice(0, 4).join(', ')})을 만들어 냈습니다. 질문을 좁혀(업무 이름·번호·기간) 다시 묻거나, ⚙️ AI 분석 설정에서 Gemini 로 바꿔 주세요.`,
                            `Answer withheld — the free model (${model}) produced items not found in the data (${_bad.slice(0, 4).join(', ')}). Narrow the question or switch to Gemini.`)) };
                    }
                    if (!/\[\[\s*(TOOL|WRITE)/.test(_txt)) {   // 도구 호출 글은 사람이 안 본다 — 날짜 계산이 들어 있어 빼면 안 된다
                        const _dl = window._aiDropUngroundedLines(_txt, prompt, opts.question);
                        if (_dl.cut.length) {
                            console.warn('[AI 근거 검사] 자료에 없는 줄 뺌: ' + _dl.cut.join(' / '));
                            _txt = (_dl.text || window._t('앱 자료에서 확인 못 했습니다.', 'Could not confirm this from the app data.')) + '\n\n' + window._t(`_(작은 모델이 자료에 없는 날짜·인용을 적은 ${_dl.cut.length}줄은 뺐습니다)_`, `_(${_dl.cut.length} line(s) with dates/quotes not found in the data were removed)_`);
                            data.result = Object.assign({}, (data.result && typeof data.result === 'object') ? data.result : {}, { candidates: [{ content: { parts: [{ text: _txt }] } }] });
                        }
                    }
                }
                if (_txt && !(data.result && data.result.candidates)) {
                    data.result = Object.assign({}, (data.result && typeof data.result === 'object') ? data.result : {}, { candidates: [{ content: { parts: [{ text: _txt }] } }] });
                }
                window._aiUsageRecordAttempt(providerKey, model, true, null, useKey);
                if (multi) window._aiKeySwitchNotice(providerKey, keys, useKey);
                if (!_txt) window._aiUsageRecordAttempt(providerKey, model, false, window._t('성공 응답이지만 답변 텍스트가 비어 있음(응답 형식 확인 필요): ', 'success but empty text: ') + JSON.stringify(data).slice(0, 120));
                if (model !== activeModel) {
                    console.warn(`[AI 모델 자동전환] "${activeModel}" 실패 → "${model}"로 전환 성공. 기본값을 갱신합니다.`);
                    localStorage.setItem('ai_model_' + providerKey, model);
                    if (window.showToast) {
                        window.showToast(window._t(`⚠️ AI 모델("${activeModel}")이 사용 중단되어 "${model}"로 자동 전환했습니다.`, `⚠️ AI model "${activeModel}" is unavailable — automatically switched to "${model}".`));
                    }
                }
                return { ok: true, data, modelUsed: model, providerUsed: providerKey, switched: model !== activeModel, keyIndex: keys.indexOf(useKey) };
            } catch (err) {
                lastErr = err;
                window._aiUsageRecordAttempt(providerKey, model, false, err.message, useKey);
                const isDeprecated = window._AI_MODEL_DEPRECATED_RE.test(err.message || '');
                const isQuota = window._AI_QUOTA_EXCEEDED_RE.test(err.message || '');
                if (isQuota) {
                    err._quotaKind = window._aiClassifyQuotaError(providerKey, model, err.message, useKey);
                    console.warn(`[AI 할당량] ${providerKey}:${model} 초과 — 판정: ${err._quotaKind === 'day' ? '일일 한도(리셋까지 이 모델 건너뜀)' : err._quotaKind === 'minute' ? '분당 한도' : '불명'}`);
                }
                const isTooLarge = window._AI_REQUEST_TOO_LARGE_RE.test(err.message || '');
                if (isTooLarge) window._aiLearnSizeLimit(providerKey, model, err.message, (prompt || '').length);
                const isInternal = window._AI_INTERNAL_ERROR_RE.test(err.message || '');
                const isKeyBad = /HTTP 40[13]\b|invalid api key|api key not valid|unauthorized|permission denied/i.test(err.message || '');
                if (multi && isKeyBad && !isQuota) {
                    badNow[useKey] = 1;
                    window._aiKeyStateEdit(useKey, function(e) { e.badUntil = Date.now() + window.AI_MULTI_KEY_POLICY.badKeyMin * 60000; e.badMsg = String(err.message || '').split('\n')[0].slice(0, 120); });
                    if (hasNextKey) { nextKey = true; break; }
                }
                // "요청이 너무 큼" 은 어느 키로 보내도 같다 — 단 Groq 분당 토큰 한도(try again in …)는 키마다 따로라 다음 키로
                if (multi && isQuota && (!isTooLarge || (/try again in/i.test(err.message || '') && !/request too large/i.test(err.message || '')))) {
                    const _ra = window._aiRetryAfterSec(err.message), _P = window.AI_MULTI_KEY_POLICY;
                    const _cool = err._quotaKind === 'day' ? Math.max(_ra || 0, window.getAiProviderCooldownMin() * 60) : _ra != null ? _ra + 2 : _P.minuteCoolSec;
                    window._aiKeyStateEdit(useKey, function(e) { e.cool = e.cool || {}; e.cool[model] = Date.now() + Math.min(_P.maxCoolSec, _cool) * 1000; });
                    if (err._quotaKind !== 'day') minuteErr = err;
                    if (hasNextKey) { console.warn(`[AI 키 전환] ${providerKey}:${model} — ${keys.indexOf(useKey) + 1}번 키 한도 → 다음 키`); skipRemainingRetries = true; nextKey = true; break; }
                }
                // 💡 [2026-09-22] gas/Code.gs가 답변 텍스트가 비면 "빈 응답 (finish_reason=…)" 오류를 준다 — 그 모델 사정이므로 다음 후보로
                const isEmpty = /빈 응답|empty response/i.test(err.message || '');
                // ⏳ [2026-12-15 실측] Groq 분당 토큰 한도는 "try again in 9.44s" 처럼 기다릴 시간을 알려 준다 — 짧으면 한 번만 기다렸다 같은 모델로
                const _waitM = isQuota && !isTooLarge && /per minute|TPM|RPM/i.test(err.message || '') && /try again in\s+([\d.]+)s/i.exec(err.message || '');
                if (_waitM && +_waitM[1] <= window.AI_COMPACT_POLICY.maxWaitSec && !opts._waitedOnce) {
                    opts._waitedOnce = true;
                    await new Promise(r => setTimeout(r, Math.ceil(+_waitM[1] * 1000) + 500));
                    attempt--; continue;
                }
                if (isDeprecated || isQuota || isTooLarge || isInternal || isEmpty) { skipRemainingRetries = true; break; } // 바로 다음 후보 모델로
                // 💡 [2026-09-22] 키 오류(401/403)는 몇 번을 다시 보내도 같다 — 재시도 없이 즉시 실패(다른 제공사 폴백은 그대로)
                if (isKeyBad) break;
                if (attempt < maxRetryPerModel && !(opts.isCancelled && opts.isCancelled())) {
                    await new Promise(r => setTimeout(r, retryDelayMs));
                }
            }
        }
        if (!nextKey) break;
        }
        // 💡 모델 자체가 죽거나(사용중단) 한도가 찬 게 아니라 키 오류/네트워크 등 다른 이유로 실패했다면,
        //    다른 모델로 바꿔봐야 소용없으므로 후보를 계속 순회하지 않고 여기서 바로 실패 처리
        if (!skipRemainingRetries) return { ok: false, error: lastErr || new Error('알 수 없는 오류') };
    }
    // 이 제공사의 후보 모델을 전부 시도했는데 전부 막힘(할당량/사용중단/요청크기/일시오류 등) —
    // 호출부(callAiBackend)가 이 신호로 "다른 제공사로 넘어갈지" 판단한다.
    return { ok: false, error: (multi && minuteErr) || lastErr || new Error('알 수 없는 오류'), allCandidatesFailed: true };
}

// 💡 [2026-09-22 신규, 사용자 요청] 다른 무료 제공사로 자동 폴백 — 활성 제공사(예: Gemini)의 무료
//    후보를 전부 시도했는데 다 막혔을 때(할당량 등), 사람이 이미 키를 저장해둔 다른 "무료" 제공사가
//    있으면 이번 요청만 그쪽으로 대신 처리한다. OpenAI는 무료 등급이 없는(카드 필요) 제공사라 이
//    자동목록에서 뺀다 — 사람이 명시적으로 선택 안 했는데 자동으로 돈이 나가는 제공사로 넘어가면
//    안 되므로(다른 곳은 전부 "무료" 등급이 실제로 있는 곳들). 활성 제공사가 이미 이 목록에 있으면
//    그건 이미 1차 시도로 끝났으므로 자동으로 건너뛴다.
window._AI_FREE_FALLBACK_PROVIDER_ORDER = ['gemini', 'groq', 'mistral', 'openrouter', 'glm'];
// 유료 제공사(무료 등급 없음) — 자동 폴백엔 안 넣고, 🧪 연결 테스트는 활성일 때만
window._AI_PAID_PROVIDERS = ['openai', 'claude'];
// 💡 [2026-09-22 신규, 사용자 요청 "자동전환을 막아도 같은 현상인지 보고 싶다"] 교차 제공사
//    폴백 자체를 끌 수 있게 함 — Groq/Mistral 쪽이 원인인지, 폴백 로직 자체가 원인인지 구분하는
//    진단 목적. 기본 켜짐(기존 동작 유지), ⚙️ AI 도구 설정에서 끄면 활성 제공사(예: Gemini)만
//    쓰고 그게 막히면(할당량 등) 다른 제공사로 넘어가지 않고 바로 실패 메시지를 보여준다.
window.getAiCrossProviderFallbackEnabled = function() {
    var v = localStorage.getItem('gantt_ai_cross_provider_fallback');
    return v === null ? true : v === '1';
};
window.setAiCrossProviderFallbackEnabled = function(on) {
    localStorage.setItem('gantt_ai_cross_provider_fallback', on ? '1' : '0');
};

// 🐛🐛 [2026-09-22 실사용 버그수정, 사용자 지적] 위 교차 제공사 폴백이 오히려 quota 소모를
//    가속시키고 있었다 — Gemini가 (일일 한도라) 하루 종일 막혀 있으면, AI 호출 "1번"마다
//    매번 Gemini 후보 전부(최대 3) + Groq 후보 전부(최대 3) + Mistral(1)까지 **다시** 두드려서,
//    폴백 추가 전엔 Gemini만 실패하고 끝났을 일이 이제는 매번 Groq/Mistral 몫까지 같이
//    태워버리고 있었다("Groq/Mistral도 최근에 안 되기 시작했다"는 제보의 실제 원인 — 이
//    폴백 기능이 오늘 새로 추가되면서 생긴 회귀). 한 제공사가 "완전히 막힘"(할당량 등,
//    allCandidatesFailed)으로 확인되면 짧은 쿨다운 동안은 그 제공사를 아예 건드리지 않고
//    건너뛴다 — 쿨다운이 지나면 자연히 다시 한 번 시도해서 할당량 리셋을 스스로 감지한다.
// 💡 [2026-09-22 신규, 사용자 요청 "쿨다운도 설정 가능하게"] 20분은 그동안 하드코딩 고정값이었다 —
//    다른 크기 설정들(AI 글자 수, SAP 조회 결과 최대 글자 수 등)과 같은 패턴으로 localStorage
//    기반 설정값으로 뺀다(⚙️ AI 도구 설정 → 📉 AI 요청 크기 제한).
window._AI_PROVIDER_COOLDOWN_MIN_DEFAULT = 20;
// 💡 [2026-09-22 신규, 사용자 요청 "0으로 하면 풀리게"] 0 = 쿨다운 기능 자체를 끔(매번 모든
//    제공사를 다시 시도 — 폴백 도입 이전의 원래 동작으로 되돌아감). parseInt("0")은 falsy라
//    `v && v>=1`식 판정으로는 0을 "설정 안 됨"과 구분 못 해 기본값(20)으로 되돌아가버리므로,
//    저장된 문자열이 있는지부터 명시적으로 확인한다.
window.getAiProviderCooldownMin = function() {
    const raw = localStorage.getItem('gantt_ai_provider_cooldown_min');
    if (raw === null || raw === '') return window._AI_PROVIDER_COOLDOWN_MIN_DEFAULT;
    const v = parseInt(raw, 10);
    return (isNaN(v) || v < 0) ? window._AI_PROVIDER_COOLDOWN_MIN_DEFAULT : v;
};
window.setAiProviderCooldownMin = function(v) {
    localStorage.setItem('gantt_ai_provider_cooldown_min', String(v));
};
window._aiProviderCooldownUntil = (function() {
    try { return JSON.parse(localStorage.getItem('ai_provider_cooldown_v1') || '{}'); } catch (e) { return {}; }
})();
// 🐛 [2026-09-22 실사용 버그수정, 사용자 지적 "고민도 안 하는 것 같음"] 할당량 초과 에러에 구글이
//    "Please retry in 6.5s" 처럼 짧은 대기시간을 직접 알려주는 경우(=RPM성, 위 _aiExtractRetrySeconds
//    참고)에도 무조건 고정 설정값(기본 20분) 만큼 쿨다운을 걸어버리고 있었다 — 실제로는 몇 초~1분
//    안에 풀리는 제한인데, 그 이후 같은 제공사로 오는 모든 호출(AI 요약 등)이 최대 20분간 API를
//    아예 호출조차 안 하고 즉시 "쿨다운 중" 메시지만 반환해서 "실제로 시도해보지도 않는다"는
//    체감으로 이어졌다. 짧은 재시도 대기시간이 있으면 그 시간(+5초 여유)만큼만 쿨다운을 걸고,
//    없을 때만(=하루치 등 더 오래 걸릴 것으로 추정) 기존 설정값을 그대로 쓴다.
window._aiMarkProviderCooldown = function(providerKey, err) {
    const minutes = window.getAiProviderCooldownMin();
    if (!minutes) return; // 0분 = 쿨다운 사용 안 함 — 등록하지 않음(매번 다시 시도)
    // 💡 [2026-09-22] 요청 크기 초과는 "이 프롬프트만" 못 보내는 것이지 제공사가 막힌 게 아니다 — 쿨다운을 걸면
    //    큰 AI 문답 하나 때문에 작은 메일 분석까지 20분간 그 제공사로 못 간다. 크기는 _aiPromptTooLargeFor가 따로 거른다.
    if (err && window._AI_REQUEST_TOO_LARGE_RE.test(err.message || '')) return;
    // 💡 [2026-09-22] 이 제공사의 무료 후보 모델이 전부 "일일 한도 소진"(아래 _aiClassifyQuotaError)이면
    //    짧은 재시도 대기시간과 무관하게 가장 이른 리셋 시각(태평양시간 자정)까지 건너뛴다.
    const usage = window._aiUsageLoad && window._aiUsageLoad();
    if (usage) {
        const untils = window._aiProviderFreeCandidates(providerKey).map(function(m) { return window._aiModelFreeAt(providerKey, m); });
        if (untils.length && untils.every(function(u) { return u > Date.now(); })) {
            window._aiProviderCooldownUntil[providerKey] = Math.min.apply(null, untils);
            try { localStorage.setItem('ai_provider_cooldown_v1', JSON.stringify(window._aiProviderCooldownUntil)); } catch (e) { /* ignore */ }
            return;
        }
    }
    // 일부 모델만 일일 소진이면 그 모델은 _aiModelExhausted가 따로 건너뛰므로, 제공사 쿨다운은 기존처럼 짧게
    const shortSec = window._aiExtractRetrySeconds(err && err.message);
    // 🐛 [2026-10-21 실사용 버그수정, 사용자 사용량 원장 제보] **원장에 이미 `kind:'minute'`이 적혀 있는데
    //    쿨다운 계산이 그걸 안 보고 있었다.** 실제 사례: gemini-3.5-flash-lite 는 그날 136회 성공한 뒤
    //    `limit:15, kind:"minute"`(분당 한도)에 걸렸는데, 이 429에 `retry in Xs`가 없어서 아래 shortSec 이
    //    null → gemini 라는 이유로 **20분 전체 차단**이 걸렸다("19분간 재시도를 건너뜁니다").
    //    분당 한도는 1분이면 풀리므로 60초만 막으면 된다. 일일 소진은 위에서 이미 걸러졌고,
    //    `_quotaKind === 'day'`로 들어온 건은 그대로 설정값을 쓴다.
    const minuteKind = (function() {
        if (!usage || (err && err._quotaKind === 'day')) return false;
        return window._aiProviderFreeCandidates(providerKey).some(function(m) {
            const pm = providerKey + ':' + m;
            // 일일 소진된 모델은 판단 근거에서 뺀다 — 그 모델은 어차피 _aiModelExhausted가 막는다
            if (window._aiModelFreeAt(providerKey, m)) return false;
            return (usage.limits[pm] || {}).kind === 'minute';
        });
    })();
    // 💡 [2026-09-22] Groq/Mistral의 429는 대개 초당·분당 제한(대기시간 표기 없음) — 20분씩 막으면 활성 제공사로 쓸 때 사실상 먹통
    const ms = (shortSec != null) ? (shortSec + 5) * 1000
        : (err && err._quotaKind === 'day') ? minutes * 60 * 1000
        : (minuteKind || providerKey !== 'gemini') ? Math.min(60, minutes * 60) * 1000
        : minutes * 60 * 1000;
    window._aiProviderCooldownUntil[providerKey] = Date.now() + ms;
    try { localStorage.setItem('ai_provider_cooldown_v1', JSON.stringify(window._aiProviderCooldownUntil)); } catch (e) { /* ignore */ }
};
window._aiClearProviderCooldown = function(providerKey) {
    if (!(providerKey in window._aiProviderCooldownUntil)) return;
    delete window._aiProviderCooldownUntil[providerKey];
    try { localStorage.setItem('ai_provider_cooldown_v1', JSON.stringify(window._aiProviderCooldownUntil)); } catch (e) { /* ignore */ }
};
window._aiProviderInCooldown = function(providerKey) {
    const until = window._aiProviderCooldownUntil[providerKey];
    return !!(until && Date.now() < until);
};

// 🐛🐛 [2026-09-22 실사용 버그수정, 사용자 요청 "우리가 놓치는 무언가"] 구글은 분당 한도(RPM)와
//    일일 한도(RPD) 초과를 **같은 metric 이름**(generate_content_free_tier_requests)으로 알려주고,
//    일일 한도가 다 찼을 때도 "Please retry in 29s" 같은 짧은 대기시간을 붙인다. 그런데 위
//    _aiExtractRetrySeconds/_aiMarkProviderCooldown은 "짧은 대기시간 = 분당 한도"로 단정해서, 실제로는
//    "하루 20회" 무료 한도가 소진된 상황(limit: 20)을 "30초면 풀린다"고 안내하고 쿨다운도 34초만 걸었다
//    → 한도가 이미 끝난 날에도 34초마다 Gemini 후보 전부 + Groq + Mistral을 계속 두드리고 있었다.
//    **판정 원칙(결정론)**: 에러의 "limit: N"과 이 브라우저가 최근 60초간 그 모델에 실제로 보낸 요청
//    수를 비교한다 — N회보다 적게 보냈는데 걸렸다면 분당 한도일 수 없으므로 일일 한도로 본다.
//    (구글이 quotaId에 PerDay/PerMinute를 직접 실어주면 그걸 우선.) 일일 한도로 판정된 모델은 다음
//    태평양시간 자정(구글 리셋 시각)까지 아예 호출하지 않는다.
// 📊 [2026-09-22 신규] 동시에 "오늘 어떤 기능이 AI를 몇 번 불렀는지" 원장을 남긴다(학습 우선 원칙의
//    "신호를 남기는가") — 다음에 한도가 빨리 소진되면 코드 재조사 없이 이 기록부터 보면 된다.
//    ⚙️ AI 도구 설정의 쿨다운 항목 아래와 할당량 오류 메시지에 요약이 표시된다.
window._AI_USAGE_KEY = 'gantt_ai_usage_v1';
window._AI_USAGE_KEEP_DAYS = 7;
window._aiPacificDayKey = function(ts) {
    const d = new Date(ts || Date.now());
    try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    } catch (e) { return d.toISOString().slice(0, 10); }
};
/** 다음 태평양시간 자정(구글 무료 등급 일일 한도 리셋 시각)의 epoch ms */
window._aiNextPacificMidnight = function() {
    const now = Date.now();
    try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(now));
        const g = function(t) { return parseInt((parts.find(function(p) { return p.type === t; }) || {}).value || '0', 10); };
        const elapsedMs = ((g('hour') % 24) * 3600 + g('minute') * 60 + g('second')) * 1000;
        return now - elapsedMs + 86400000;
    } catch (e) { return now + 6 * 3600000; }
};
window._aiUsageLoad = function() {
    let s;
    try { s = JSON.parse(localStorage.getItem(window._AI_USAGE_KEY) || '{}'); } catch (e) { s = {}; }
    s.days = s.days || {}; s.limits = s.limits || {}; s.exhausted = s.exhausted || {};
    return s;
};
window._aiUsageSave = function(s) {
    const keys = Object.keys(s.days).sort();
    while (keys.length > window._AI_USAGE_KEEP_DAYS) delete s.days[keys.shift()];
    Object.keys(s.exhausted).forEach(function(k) { if (s.exhausted[k] < Date.now()) delete s.exhausted[k]; });
    try { localStorage.setItem(window._AI_USAGE_KEY, JSON.stringify(s)); } catch (e) { /* 저장 실패해도 AI 호출은 계속 */ }
};
/** 호출부 식별 — opts.feature가 없으면 콜스택에서 "함수명(파일)"을 뽑는다(호출부 수정 없이 자동 분류). */
// [2026-12-15 실측] 사용량 원장 기능별 수가 'w (85-startup-profiler): 59' 로 잡혔다 — 시작 측정기가 함수를 감싸 콜스택 맨 위에 끼기 때문.
//   감싸기만 하는 파일은 건너뛴다(데이터)
window.AI_FEATURE_SKIP_FILES = window.AI_FEATURE_SKIP_FILES || ['14a-ai-mail-analysis-1', '85-startup-profiler', '64-qa-route-log'];
window._aiDetectFeature = function(stack) {
    const lines = String(stack || '').split('\n');
    for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (!/\/js\//.test(l)) continue;
        if ((window.AI_FEATURE_SKIP_FILES || []).some(function (f) { return l.indexOf('/js/' + f + '.js') >= 0; })) continue;
        const file = (/\/js\/([\w.-]+?)\.js/.exec(l) || [])[1] || '?';
        const fn = (/at\s+(?:async\s+)?([\w.$]+)\s+\(/.exec(l) || [])[1];
        return fn ? fn.replace(/^window\./, '') + ' (' + file + ')' : file;
    }
    return '?';
};
window._aiUsageRecordRequest = function(feature) {
    const s = window._aiUsageLoad(), day = window._aiPacificDayKey();
    const d = s.days[day] = s.days[day] || { models: {}, features: {} };
    d.features[feature] = (d.features[feature] || 0) + 1;
    window._aiUsageSave(s);
};
window._aiRecentAttemptTs = window._aiRecentAttemptTs || {}; // 'provider:model' → [최근 요청 시각] (분당 판정용, 메모리)
window._aiUsageRecordAttempt = function(providerKey, model, ok, errMsg, key) {
    const pm = providerKey + ':' + model, pmk = pm + (key ? '#' + window._aiKeyFp(key) : ''); // 한도는 키마다라 최근 요청 수도 키마다 센다
    const arr = window._aiRecentAttemptTs[pmk] = (window._aiRecentAttemptTs[pmk] || []).filter(function(t) { return Date.now() - t < 60000; });
    if (ok === undefined) { arr.push(Date.now()); return; }
    const s = window._aiUsageLoad(), day = window._aiPacificDayKey();
    const d = s.days[day] = s.days[day] || { models: {}, features: {} };
    const m = d.models[pm] = d.models[pm] || { ok: 0, fail: 0 };
    if (ok) m.ok++; else m.fail++;
    // 💡 [2026-09-22] "Groq/Mistral이 먹통"처럼 폴백 제공사가 왜 실패하는지 화면에서 바로 보이도록 마지막 실패 사유 보존
    if (!ok && errMsg) { m.lastError = String(errMsg).replace(/^Error:\s*/, '').split('\n')[0].slice(0, 160); m.lastErrorAt = new Date().toISOString(); }
    if (ok) m.lastOkAt = new Date().toISOString();
    window._aiUsageSave(s);
    if (key) window._aiKeyStateEdit(key, function(e) { if (ok) { e.ok++; delete e.badUntil; delete e.badMsg; } else e.fail++; });
};
/** AI 응답에서 답변 텍스트 추출 — Gemini(candidates) / OpenAI 호환(Groq·Mistral의 choices) / 평문 모두 대응 */
window._aiExtractText = function(data) {
    if (!data) return '';
    const r = data.result !== undefined ? data.result : data;
    try {
        if (typeof r === 'string') return r;
        if (r && r.candidates && r.candidates[0] && r.candidates[0].content && r.candidates[0].content.parts) {
            return r.candidates[0].content.parts.map(function(p) { return (p && p.text) || ''; }).join('');
        }
        if (r && r.choices && r.choices[0]) {
            const c = r.choices[0];
            const mc = c.message && c.message.content;
            if (typeof mc === 'string') return mc;
            if (Array.isArray(mc)) return mc.map(function(p) { return (p && p.text) || ''; }).join('');
            if (typeof c.text === 'string') return c.text;
        }
        if (r && typeof r.text === 'string') return r.text;
        if (typeof data.text === 'string') return data.text;
    } catch (e) { /* 아래 빈 문자열 */ }
    return '';
};
window._aiGasUrl = function() {
    return localStorage.getItem('gas_server_url') ||
        'https://script.google.com/macros/s/AKfycbzB1f7lKdYRmJM5Iu38qUVGKat_51ggZR3_4aOsITjiqBuXN1wBAzixNp1CmgO_eJICfg/exec';
};
// 💡 [2026-09-22 신규] 요청 크기 학습 — Groq 무료 등급은 "Limit 8000, Requested 65649"처럼 요청 1건 토큰 상한을
//    알려준다. 그 숫자와 당시 프롬프트 글자 수로 "글자당 토큰 비율"까지 원장에 학습해 두고, 다음부터는 같은
//    모델에 상한을 넘을 게 뻔한 프롬프트(AI 문답 전체 프로젝트 등)를 보내지 않고 바로 다음 후보로 넘긴다
//    (예전엔 매번 실제로 보내서 실패 → 폴백 시간만 늘어나 "Groq는 먹통"으로 보였다).
window._aiLearnSizeLimit = function(providerKey, model, msg, promptLen) {
    const m = /limit\s*:?\s*(\d+)\s*,\s*requested\s*:?\s*(\d+)/i.exec(String(msg || ''));
    if (!m || !promptLen) return;
    const s = window._aiUsageLoad(), pm = providerKey + ':' + model;
    s.limits[pm] = Object.assign({}, s.limits[pm] || {}, { tpm: parseInt(m[1], 10), charsPerToken: promptLen / parseInt(m[2], 10), seenAt: new Date().toISOString() });
    window._aiUsageSave(s);
};
/** 학습된 토큰 상한을 넘을 게 확실하면 {est, cap}, 아니면 null (5% 여유) */
window._aiPromptTooLargeFor = function(providerKey, model, promptLen) {
    const lim = window._aiUsageLoad().limits[providerKey + ':' + model];
    if (!lim || !lim.tpm || !lim.charsPerToken) return null;
    const est = Math.round(promptLen / lim.charsPerToken);
    return est > lim.tpm * 0.95 ? { est: est, cap: lim.tpm, cpt: lim.charsPerToken } : null;
};
// ✂️ [2026-12-15 사용자 요청 "그록용 작은 문답 프롬프트"] 요청당 토큰 상한이 작은 제공사(Groq 무료 8,000)에 맞게 프롬프트를 줄인다.
//    건너뛰던 것을 줄여서 보낸다 — 앞(역할·지시)과 끝(질문)은 남기고, 가운데 자료·규칙은 질문 낱말과 겹치는 줄만 원래 순서대로.
//    수치는 데이터(AI_COMPACT_POLICY). 질문은 opts.question → 프롬프트 끝부분 순서로 얻는다.
window.AI_COMPACT_POLICY = window.AI_COMPACT_POLICY || { budget: 0.5, head: 0.22, tail: 0.18, minScore: 1, enabled: true, maxWaitSec: 25, maxCoolWaitSec: 35 };
window._aiCompactPrompt = function(prompt, maxChars, qHint) {
    const P = window.AI_COMPACT_POLICY;
    prompt = String(prompt || '');
    if (prompt.length <= maxChars) return prompt;
    const note = '※ (요청 크기 한도 때문에 자료는 질문과 관련된 줄만 남겼습니다 — 자료에 없는 것은 "앱 자료에서 확인 못 함" 이라고 답하고 지어내지 마라)\n';
    // 로컬 도구 결과는 줄바꿈이 '\\n' 글자인 한 줄짜리 JSON — 안 펴면 600자에서 통째로 잘린다(답 단계에서 자료가 있는데 "없다" 고 했다, 2026-12-15 실측)
    const lines = []; prompt.split('\n').forEach(function(l) { if (l.length > 1200 && l.indexOf('\\n') >= 0) l.split('\\n').forEach(function(x) { lines.push(x); }); else lines.push(l); });
    const headMax = Math.floor(maxChars * P.head), tailMax = Math.floor(maxChars * P.tail);
    let hi = 0, hLen = 0; while (hi < lines.length && hLen + lines[hi].length + 1 <= headMax) { hLen += lines[hi].length + 1; hi++; }
    let ti = lines.length, tLen = 0; while (ti > hi && tLen + lines[ti - 1].length + 1 <= tailMax) { ti--; tLen += lines[ti].length + 1; }
    const hint = String(qHint || lines.slice(ti).join(' ')).toLowerCase();
    const STOP = /^(그리고|하지만|있어|있나|알려|알려줘|보여|보여줘|해줘|정리|요약|뭐야|어떻게|이번|지난|다음|프로젝트|업무|관련|내용|확인|질문|답|the|and|for|with|what|this)$/;
    const kws = []; (hint.match(/[가-힣]{2,}|[a-z][a-z0-9._-]{1,}|\d{2,}/g) || []).forEach(function(w) { w = w.replace(/(은|는|이|가|을|를|의|에|에서|로|으로|과|와|도|만|중)$/, ''); if (w.length >= 2 && !STOP.test(w) && kws.indexOf(w) < 0) kws.push(w); });
    const budget = maxChars - hLen - tLen - note.length - 40;
    const mid = [];
    // 흔한 낱말(프로젝트 이름처럼 거의 모든 줄에 있는 것)보다 드문 낱말("성적서")이 든 줄을 먼저 — 똑같이 세었더니 짧기만 한 엉뚱한 줄이 자리를 채웠다(실측)
    const lows = lines.map(function(l) { return l.toLowerCase(); });
    const wt = kws.map(function(k) { let n = 0; for (let i = hi; i < ti; i++) if (lows[i].indexOf(k) >= 0) n++; return n ? Math.log(1 + (ti - hi) / n) : 0; });
    for (let i = hi; i < ti; i++) {
        const l = lines[i], ll = lows[i];
        let sc = 0, hits = 0; kws.forEach(function(k, x) { if (ll.indexOf(k) >= 0) { sc += wt[x]; hits++; } });
        if (hits >= P.minScore) mid.push({ i: i, sc: sc, len: l.length + 1 });
    }
    mid.sort(function(a, b) { return (b.sc - a.sc) || (a.len - b.len); });
    const keep = {}; let used = 0;
    // 질문이 가운데 있는 프롬프트(도구 루프 — 질문 뒤에 규칙이 이어진다)도 있다 — 질문 줄과 앞뒤 2줄은 늘 남긴다
    const qs = String(qHint || '').trim().slice(0, 20);
    if (qs) for (let i = hi; i < ti; i++) { if (lines[i].indexOf(qs) >= 0) { for (let j = Math.max(hi, i - 2); j <= Math.min(ti - 1, i + 2); j++) { if (!keep[j]) { keep[j] = 1; used += Math.min(lines[j].length + 1, 600); } } } }
    for (let k = 0; k < mid.length; k++) { const m = mid[k], ln = Math.min(m.len, 600); if (keep[m.i] || used + ln > budget) continue; keep[m.i] = 1; used += ln; }
    const out = [note].concat(lines.slice(0, hi));
    let skipped = 0;
    for (let i = hi; i < ti; i++) { if (keep[i]) { if (skipped) { out.push('…'); skipped = 0; } out.push(lines[i].length > 600 ? lines[i].slice(0, 600) + '…' : lines[i]); } else skipped++; }
    if (skipped) out.push('…');
    // 질문을 맨 끝에 한 번 더 — 줄인 글에서 질문을 못 찾고 인사말·영어로 답했다(실측)
    return out.concat(lines.slice(ti)).join('\n') + (qHint ? '\n\n[지금 질문 — 이 질문에만, 한국어로 답하라. 위에서 정한 답 형식(JSON 등)이 있으면 그대로 지켜라]\n' + String(qHint).slice(0, 500) : '');
};
// 🛑 [2026-12-15 실측] 줄인 프롬프트를 받은 작은 모델이 없는 사람(홍길동·이영희)·없는 이슈(GABKJ-42)·없는 마감을 지어냈다 — 지어낸 답은 오류보다 나쁘다.
//    답에 나온 이슈 번호·#G·6~7자리 코드·담당자 이름이 **원래(줄이기 전) 프롬프트**에 없으면 그 답은 쓰지 않는다. 예시용 이름은 질문에 없으면 늘 거절.
window.AI_DUMMY_NAMES = window.AI_DUMMY_NAMES || ['홍길동', '김철수', '이영희', '김민수', '김영희', '박영수', '이철수', 'John Doe', 'Jane Doe'];
window._aiUngrounded = function(answer, fullPrompt, question) {
    const hy = function(s) { return String(s || '').replace(/[\u2010-\u2015\u2212]/g, '-'); };   // 모델이 특수 하이픈(‑)을 써서 번호 비교가 빗나간다
    const a = hy(answer), src = hy(fullPrompt) + ' ' + hy(question), q = String(question || ''), bad = [];
    const push = function(x) { if (bad.indexOf(x) < 0) bad.push(x); };
    window.AI_DUMMY_NAMES.forEach(function(n) { if (a.indexOf(n) >= 0 && q.indexOf(n) < 0) push(n); });
    (a.match(/\b[A-Z]{4,6}-\d{1,4}\b|#G\d+/g) || []).forEach(function(k) { if (src.indexOf(k) < 0) push(k); });
    (a.match(/(^|[^\d.,-])\d{6,7}(?![\d.,-])/g) || []).forEach(function(k) { const n = k.replace(/\D/g, ''); if (src.indexOf(n) < 0) push(n); });
    const re = /(?:담당자?|검토자|승인자|작성자|요청자)\s*(?:[:：]|\*\*)\s*\**([가-힣]{3})(?![가-힣])/g; let m;
    while ((m = re.exec(a))) if (src.indexOf(m[1]) < 0 && !/미지정|없음/.test(m[1])) push(m[1]);
    return bad;
};
// ✂️ 진짜 이슈에 가짜 속성(우선순위 Highest · 12/13 댓글)을 붙인 줄이 번호 검사를 통과했다(실측) — 연월일·따옴표 인용·우선순위가 원래 자료에 없으면 그 줄만 뺀다
window._aiDropUngroundedLines = function(answer, fullPrompt, question) {
    const hy = function(s) { return String(s || '').replace(/[\u2010-\u2015\u2212]/g, '-'); };
    const src = hy(fullPrompt) + ' ' + hy(question), flat = src.replace(/[\s*_`▶•]+/g, ''), cut = [];
    const okDate = function(y, m, d) { const p = function(n) { return ('0' + (+n)).slice(-2); }; return [y + '-' + p(m) + '-' + p(d), y + '.' + p(m) + '.' + p(d), y + '/' + p(m) + '/' + p(d)].some(function(x) { return src.indexOf(x) >= 0; }) || new RegExp('(^|[^\\d])0?' + (+m) + '/0?' + (+d) + '([^\\d]|$)').test(src); };
    // 맞는 문장 끝에 모델이 지어 붙인 출처 꼬리표("#G 2027-12-15")만 틀린 때가 있다 — 줄을 지우지 말고 꼬리표만 뗀다(휴무 공지 답이 통째로 사라졌다, 실측)
    const out = String(answer || '').split('\n').map(function(l) {
        return l.replace(/[\s·,(]*#G[\s·:]*((?:20)?\d\d)[-./\u2010-\u2015](\d{1,2})[-./\u2010-\u2015](\d{1,2})\)?\s*$/, function(all, y, m, d) { return okDate(y.length === 2 ? '20' + y : y, m, d) ? all : ''; });
    }).filter(function(l) {
        const h = hy(l); let bad = false, m;
        const rd = /(20\d\d)[-./](\d{1,2})[-./](\d{1,2})/g; while ((m = rd.exec(h))) if (!okDate(m[1], m[2], m[3])) bad = true;
        const rq = /[“"「']([^”"」'\n]{8,})[”"」']/g; while ((m = rq.exec(h))) if (/[가-힣]/.test(m[1]) && flat.indexOf(m[1].replace(/[\s*_`▶•]+/g, '').replace(/[.…]+$/, '')) < 0 && !/💡|물어|질문/.test(h)) bad = true;
        (h.match(/\b(Highest|Blocker|Critical|Major|Minor|Trivial)\b/g) || []).forEach(function(w) { if (!new RegExp('\\b' + w + '\\b').test(src)) bad = true; });
        if (bad) cut.push(l.trim()); return !bad;
    });
    return { text: out.join('\n').trim(), cut: cut };
};
/** 할당량 오류 → 'day' | 'minute' | 'unknown' (위 판정 원칙 참고). 관측된 한도는 원장(limits)에 학습 저장. */
window._aiClassifyQuotaError = function(providerKey, model, msg, key) {
    msg = String(msg || '');
    const pmk = providerKey + ':' + model + (key ? '#' + window._aiKeyFp(key) : '');
    let kind = 'unknown';
    const lim = /limit:\s*(\d+)/i.exec(msg);
    if (/PerDay/i.test(msg)) kind = 'day';
    else if (/PerMinute/i.test(msg)) kind = 'minute';
    else if (lim && /requests/i.test(msg)) {
        const limit = parseInt(lim[1], 10);
        const recent = (window._aiRecentAttemptTs[pmk] || []).filter(function(t) { return Date.now() - t < 60000; }).length;
        kind = (limit === 0 || recent < limit) ? 'day' : 'minute';
    } else if (lim) kind = 'minute'; // 토큰 수(TPM) 등 요청 횟수가 아닌 분당 한도
    if (lim) {
        const s = window._aiUsageLoad();
        s.limits[providerKey + ':' + model] = Object.assign({}, s.limits[providerKey + ':' + model] || {}, { limit: parseInt(lim[1], 10), kind: kind, seenAt: new Date().toISOString() });
        if (kind === 'day') s.exhausted[pmk] = window._aiNextPacificMidnight();
        window._aiUsageSave(s);
    }
    return kind;
};
/** 오늘(태평양시간 기준) 일일 한도가 등록된 모든 키에서 소진된 모델인지 — 쿨다운 설정 0(끔)이면 항상 false */
window._aiModelExhausted = function(providerKey, model) {
    return !!(window.getAiProviderCooldownMin() && window._aiModelFreeAt(providerKey, model));
};
/** 쓰는 키가 바뀌었을 때만 한 번 알린다 */
window._aiLastKeyIdx = window._aiLastKeyIdx || {};
window._aiKeySwitchNotice = function(pk, keys, key) {
    const i = keys.indexOf(key), prev = window._aiLastKeyIdx[pk] || 0;
    window._aiLastKeyIdx[pk] = i;
    if (i <= prev || !window.showToast) return;
    const label = ((window._aiKeyCfg(pk) || {}).label || pk).split(' (')[0];
    window.showToast(window._t(`🔑 ${label} ${prev + 1}번 키 한도가 차서 ${i + 1}번 키로 바꿨습니다.`, `🔑 ${label}: key ${prev + 1} hit its limit — now using key ${i + 1}.`), 'info');
};
window._aiProviderFreeCandidates = function(providerKey) {
    const cfg = window.AI_PROVIDERS[providerKey] || window.AI_PROVIDERS.gemini;
    const active = window._aiProviderPreferredModel(providerKey);
    return [active].concat((cfg.models || []).filter(function(m) { return m.tier !== 'paid'; }).map(function(m) { return m.id; }).filter(function(id) { return id !== active; }));
};
window._aiResetTimeLabel = function(ts) {
    const d = new Date(ts);
    return d.toLocaleString(window._currentLang === 'en' ? 'en-US' : 'ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};
/** 오늘 사용량 요약 문구(모델별 성공/실패 + 관측 한도, 기능별 호출 수 상위 6개) */
window._aiUsageSummaryText = function() {
    const s = window._aiUsageLoad(), d = s.days[window._aiPacificDayKey()];
    if (!d) return window._t('오늘(태평양시간 기준) AI 호출 기록 없음', 'No AI calls recorded today (Pacific time)');
    const models = Object.keys(d.models).map(function(pm) {
        const m = d.models[pm], lim = s.limits[pm];
        const ex = window._aiModelFreeAt(pm.split(':')[0], pm.split(':').slice(1).join(':')) ? ' ⛔' : '';
        return '  · ' + pm.split(':').slice(1).join(':') + ': ' + window._t('성공 ', 'ok ') + m.ok + ' / ' + window._t('실패 ', 'fail ') + m.fail +
            (lim && lim.limit != null ? window._t(' (관측 한도 ' + lim.limit + (lim.kind === 'day' ? '/일' : lim.kind === 'minute' ? '/분' : '') + ')', ' (observed limit ' + lim.limit + (lim.kind === 'day' ? '/day' : lim.kind === 'minute' ? '/min' : '') + ')') : '') +
            (lim && lim.tpm ? window._t(' (요청당 토큰 한도 ' + lim.tpm + ')', ' (per-request token cap ' + lim.tpm + ')') : '') + ex +
            (m.lastError && (!m.lastOkAt || m.lastOkAt < m.lastErrorAt) ? '\n      ↳ ' + window._t('마지막 실패: ', 'last error: ') + m.lastError : '');
    });
    const feats = Object.keys(d.features).sort(function(a, b) { return d.features[b] - d.features[a]; }).slice(0, 6)
        .map(function(f) { return '  · ' + f + ': ' + d.features[f]; });
    return window._t('📊 오늘(태평양시간 기준) AI 사용량', '📊 AI usage today (Pacific time)') + '\n' +
        window._t('[모델별]', '[By model]') + '\n' + (models.join('\n') || '  -') + '\n' +
        window._t('[기능별 요청 수]', '[Requests by feature]') + '\n' + (feats.join('\n') || '  -');
};

// 🧪 [2026-09-22 신규, 사용자 제보 "Groq/Mistral 등록했는데 먹통"] 키를 저장해둔 제공사마다 아주 짧은 요청을 1회씩
//    보내서 실제로 되는지·안 되면 왜인지를 한 화면에 보여준다(추측 대신 확인). 성공한 제공사는 남아있던 쿨다운도 해제.
//    OpenAI는 유료라 활성 제공사일 때만 시험한다. 결과 줄 배열을 반환(UI는 js/04i의 _aiRunProviderTest).
// 🧪 [2026-12-14 사용자 결정 "A안 Groq로"] 평가셋 리플레이(js/110)처럼 **메일 분석 한도를 안 쓰려고 제공사를 골라** 부를 때 —
//    그 제공사 키가 없으면 실패로 돌려준다(다른 제공사로 넘어가지 않는다: 넘어가면 Gemini 하루 20회를 몰래 쓴다)
window._aiCallProvider = async function(pk, prompt, opts) {
    // [2026-12-28 실측] 글을 자르다 이모지가 반쪽만 남으면 요청이 통째로 400 으로 거절된다
    if (typeof prompt === 'string' && prompt.toWellFormed) prompt = prompt.toWellFormed();
    if (typeof prompt === 'string' && window._qaMaskSecret) prompt = window._qaMaskSecret(prompt);   // 🔒 메일에 적힌 비밀번호는 내보내지 않는다(js/04a)
    const cfg = window.AI_PROVIDERS && window.AI_PROVIDERS[pk];
    const key = cfg && localStorage.getItem(cfg.keyName);
    if (!key) return { ok: false, error: new Error(window._t((cfg ? cfg.label.split(' (')[0] : pk) + ' 키가 없습니다 — [AI 도구 → 설정 → AI 분석 설정]에서 등록해 주세요.', 'No ' + pk + ' key saved.')) };
    try { window._aiUsageRecordRequest((opts && opts.feature) || ('🧪 ' + pk)); } catch (e) { /* 기록 실패는 무시 */ }
    try { return await _aiTryProviderCandidates(pk, key, prompt, Object.assign({ maxRetryPerModel: 1 }, opts || {}), window._aiGasUrl()); }
    catch (e) { return { ok: false, error: e }; }
};
window._aiTestProviders = async function(onProgress) {
    const lines = [], GAS_URL = window._aiGasUrl(), active = window.getActiveAiProvider();
    const order = window._AI_FREE_FALLBACK_PROVIDER_ORDER.concat(window._AI_PAID_PROVIDERS.indexOf(active) >= 0 ? [active] : []);
    for (const pk of order) {
        const cfg = window.AI_PROVIDERS[pk];
        const key = cfg && localStorage.getItem(cfg.keyName);
        const label = cfg ? cfg.label.split(' (')[0] : pk;
        if (!key) { lines.push('⚪ ' + label + ': ' + window._t('키 없음(미등록)', 'no key saved')); if (onProgress) onProgress(lines); continue; }
        const tKeys = window._aiKeysOf(pk), label0 = label;
        for (let ti = 0; ti < tKeys.length; ti++) {
        const label = label0 + (tKeys.length > 1 ? window._t(' ' + (ti + 1) + '번 키', ' key ' + (ti + 1)) : '');
        window._aiUsageRecordRequest('🧪 ' + window._t('연결 테스트', 'connection test'));
        const t0 = Date.now();
        let r;
        try { r = await _aiTryProviderCandidates(pk, tKeys[ti], 'Reply with exactly one word: OK', { maxRetryPerModel: 1, onlyThisKey: true }, GAS_URL); }
        catch (e) { r = { ok: false, error: e }; }
        const sec = ((Date.now() - t0) / 1000).toFixed(1);
        if (r.ok) {
            const txt = window._aiExtractText(r.data).trim();
            window._aiClearProviderCooldown(pk);
            lines.push((txt ? '✅ ' : '⚠️ ') + label + ' · ' + r.modelUsed + ' — ' +
                (txt ? window._t('정상 (', 'OK (') + sec + window._t('초) 응답: "', 's) reply: "') + txt.slice(0, 20) + '"'
                     : window._t('성공 응답인데 답변 텍스트가 비어 있음 → GAS 응답 형식 확인 필요: ', 'success but empty text → check GAS response format: ') + JSON.stringify(r.data).slice(0, 160)));
        } else {
            lines.push('❌ ' + label + ' — ' + String((r.error && r.error.message) || r.error || '?').replace(/^Error:\s*/, '').split('\n')[0].slice(0, 200));
        }
        if (onProgress) onProgress(lines);
        }
    }
    if (window._aiKeyListRender) window._aiKeyListRender(); // 시험 결과(오늘 횟수·한도)를 키 목록에도
    return lines;
};

window.callAiBackend = async function(apiKey, prompt, opts) {
    opts = opts || {}; if (typeof prompt === 'string' && window._qaMaskSecret) prompt = window._qaMaskSecret(prompt);
    // 고른 제공사에 키가 없어 대신 받은 키면 그 키의 제공사로 보낸다(저장 안 된 키를 시험으로 넘긴 경우는 고른 제공사 그대로)
    const _eff = window._aiEffectiveProvider();
    const provider = (apiKey && localStorage.getItem((window.AI_PROVIDERS[_eff] || {}).keyName || '') === apiKey) ? _eff : window.getActiveAiProvider();
    const GAS_URL = window._aiGasUrl();

    // 💡 [2026-09-22 신규, 사용자 제보] "Groq/Mistral 키도 등록했는데 전부 안 됨"처럼 폴백까지 다
    //    실패하면, 예전엔 "마지막으로 시도한 제공사"의 에러만 보여줘서 "그 앞에 Groq는 시도되긴
    //    했는지, 됐다면 왜 실패했는지"를 전혀 알 수 없었다 — 시도한 제공사마다 결과를 전부 남겨서
    //    최종 실패 메시지에 요약으로 붙인다(원인 진단에 필요한 신호를 조용히 버리지 않는다는 원칙).
    // 📊 기능별 요청 수 원장 — opts.feature가 없으면 콜스택에서 호출 함수·파일을 자동 추출
    try { window._aiUsageRecordRequest(opts.feature || window._aiDetectFeature(new Error().stack)); } catch (e) { /* 기록 실패는 무시 */ }
    const attempts = [];
    let primaryResult;
    // ⏳ [2026-12-15 실측] 무료 Groq 는 분당 토큰 한도라 질문 하나(판단+답 = 2회)로도 잠깐 막힌다 — 짧게 남았고 대신 쓸 제공사가 없으면 실패시키지 말고 기다린다
    //    (배경 작업은 기다리지 않게 질문을 넘긴 호출만 — 문답)
    if (opts.question && window._aiProviderInCooldown(provider)) {
        const leftMs = window._aiProviderCooldownUntil[provider] - Date.now();
        const other = window._AI_FREE_FALLBACK_PROVIDER_ORDER.some(function(p) { const c = window.AI_PROVIDERS[p]; return p !== provider && c && localStorage.getItem(c.keyName) && !window._aiProviderInCooldown(p); });
        if (!other && leftMs <= window.AI_COMPACT_POLICY.maxCoolWaitSec * 1000) await new Promise(function(r) { setTimeout(r, leftMs + 300); });
    }
    if (window._aiProviderInCooldown(provider)) {
        const remainMs = window._aiProviderCooldownUntil[provider] - Date.now();
        const remainLabel = remainMs <= 180000
            ? window._t(`${Math.ceil(remainMs / 1000)}초`, `${Math.ceil(remainMs / 1000)}s`)
            : remainMs > 3 * 3600000
                ? window._t(`${window._aiResetTimeLabel(window._aiProviderCooldownUntil[provider])}(일일 한도 리셋)까지`, `until ${window._aiResetTimeLabel(window._aiProviderCooldownUntil[provider])} (daily reset)`)
                : window._t(`${Math.ceil(remainMs / 60000)}분`, `${Math.ceil(remainMs / 60000)}min`);
        const cdErr = new Error(remainMs > 3 * 3600000
            ? window._t(`(쿨다운 중 — 오늘 무료 한도 소진이 확인돼 ${remainLabel} 호출하지 않습니다)`, `(In cooldown — daily free quota used up, not calling ${remainLabel})`)
            : window._t(`(쿨다운 중 — 최근 할당량 소진이 확인돼 ${remainLabel}간 재시도를 건너뜁니다)`,
                `(In cooldown — quota was recently exhausted, skipping retries for ${remainLabel} more)`));
        if (remainMs > 3 * 3600000) cdErr._quotaKind = 'day'; // 아래 최종 안내에서 일일 한도 설명 + 오늘 사용량 요약을 붙이도록
        primaryResult = { ok: false, allCandidatesFailed: true, error: cdErr };
    } else {
        primaryResult = await _aiTryProviderCandidates(provider, apiKey, prompt, opts, GAS_URL);
        if (primaryResult.ok) { window._aiClearProviderCooldown(provider); return primaryResult; }
        if (primaryResult.allCandidatesFailed) window._aiMarkProviderCooldown(provider, primaryResult.error);
    }
    attempts.push({ provider, error: primaryResult.error });

    let lastErr = primaryResult.error, lastErrProvider = provider;
    // 활성 제공사의 후보를 전부 시도했는데 전부 막힌 경우에만(키 오류 등 다른 이유면 다른 제공사도
    // 소용없으므로 시도 안 함) 저장된 키가 있는 다른 무료 제공사로 순서대로 넘어가본다 — 단, 이
    // 폴백 자체를 설정에서 껐으면(진단 목적 등) 시도하지 않고 바로 실패 처리.
    if (primaryResult.allCandidatesFailed && window.getAiCrossProviderFallbackEnabled() && !(opts.isCancelled && opts.isCancelled())) {
        for (const fbProvider of window._AI_FREE_FALLBACK_PROVIDER_ORDER) {
            if (fbProvider === provider) continue; // 이미 1차로 시도함
            const fbCfg = window.AI_PROVIDERS[fbProvider];
            const fbKey = fbCfg && localStorage.getItem(fbCfg.keyName);
            if (!fbKey) continue; // 그 제공사 키를 저장해둔 적이 없으면 시도할 수 없음 — 조용히 건너뜀
            if (window._aiProviderInCooldown(fbProvider)) {
                attempts.push({ provider: fbProvider, error: new Error(window._t('(쿨다운 중)', '(in cooldown)')) });
                continue;
            }
            const fbResult = await _aiTryProviderCandidates(fbProvider, fbKey, prompt, opts, GAS_URL);
            if (fbResult.ok) {
                window._aiClearProviderCooldown(fbProvider);
                console.warn(`[AI 제공사 자동전환] "${provider}" 무료 한도 소진 → "${fbProvider}"로 이번 요청만 대신 처리`);
                if (window.showToast) {
                    const fromLabel = (window.AI_PROVIDERS[provider] || {}).label || provider;
                    window.showToast(window._t(
                        `⚠️ ${fromLabel} 무료 한도를 모두 소진해 이번 요청만 ${fbCfg.label}(으)로 대신 처리했습니다.`,
                        `⚠️ ${fromLabel}'s free quota is exhausted — this request was handled via ${fbCfg.label} instead.`
                    ));
                }
                return Object.assign({}, fbResult, { crossProviderFallback: true, originalProvider: provider });
            }
            if (fbResult.allCandidatesFailed) window._aiMarkProviderCooldown(fbProvider, fbResult.error);
            attempts.push({ provider: fbProvider, error: fbResult.error });
            if (fbResult.error) { lastErr = fbResult.error; lastErrProvider = fbProvider; } // 마지막으로 실패한 제공사의 에러를 최종 메시지로
        }
    }
    // 활성 제공사 + (저장된 키가 있는) 모든 무료 폴백 제공사까지 다 막힘 — 마지막 에러가 할당량
    // 초과/요청 크기 초과/내부 일시오류라면 원인·대응법을 메시지에 덧붙여준다.
    if (lastErr && (window._AI_QUOTA_EXCEEDED_RE.test(lastErr.message || '') || lastErr._quotaKind === 'day')) {
        const quotaHint = window._aiBuildQuotaHint(lastErr.message, lastErr._quotaKind, lastErrProvider);
        if (lastErr.message.indexOf(quotaHint) === -1) lastErr = new Error(lastErr.message + quotaHint);
    } else if (lastErr && window._AI_REQUEST_TOO_LARGE_RE.test(lastErr.message || '') && lastErr.message.indexOf(window._AI_REQUEST_TOO_LARGE_HINT) === -1) {
        lastErr = new Error(lastErr.message + window._AI_REQUEST_TOO_LARGE_HINT);
    } else if (lastErr && window._AI_INTERNAL_ERROR_RE.test(lastErr.message || '') && lastErr.message.indexOf(window._AI_INTERNAL_ERROR_HINT) === -1) {
        lastErr = new Error(lastErr.message + window._AI_INTERNAL_ERROR_HINT);
    }
    // 💡 [2026-09-22] 다른 제공사로 아예 안 넘어간 경우 그 이유를 한 줄로 — "키를 다 등록했는데 왜 한 곳만 시도했지?" 방지
    if (attempts.length === 1 && lastErr && primaryResult.allCandidatesFailed) {
        const others = window._AI_FREE_FALLBACK_PROVIDER_ORDER.filter(function(p) { return p !== provider; });
        const withKey = others.filter(function(p) { const c = window.AI_PROVIDERS[p]; return c && localStorage.getItem(c.keyName); });
        const why = !window.getAiCrossProviderFallbackEnabled()
            ? window._t('교차 폴백이 꺼져 있음(⚙️ AI 분석 설정 → 🔀 다른 제공사로 자동 전환)', 'cross-provider fallback is off')
            : !withKey.length ? window._t('다른 제공사(' + others.join('/') + ') 키가 이 브라우저에 저장돼 있지 않음', 'no key saved for other providers (' + others.join('/') + ')')
            : '';
        if (why) lastErr = new Error(lastErr.message + '\n\n🔀 ' + window._t('다른 제공사로 자동 전환 안 됨: ', 'No automatic switch: ') + why);
    }
    // 폴백까지 시도했는데도(제공사 2곳 이상) 다 실패했으면, 제공사별 결과를 요약해 덧붙인다 —
    // 단일 제공사만 시도된 일반적인 실패는 기존처럼 그 에러 하나만 보여줘 화면이 불필요하게 안 길어짐.
    if (attempts.length > 1 && lastErr) {
        const summary = attempts.map(function(a) {
            const label = (window.AI_PROVIDERS[a.provider] || {}).label || a.provider;
            const firstLine = (a.error && a.error.message ? String(a.error.message) : '알 수 없는 오류').split('\n')[0];
            return `• ${label}: ${firstLine}`;
        }).join('\n');
        lastErr = new Error(lastErr.message + '\n\n📋 ' + window._t('시도한 제공사별 결과:', 'Result per provider tried:') + '\n' + summary);
    }
    return { ok: false, error: lastErr || new Error('알 수 없는 오류') };
};

window.onAiProviderChange = function() {
    const sel = document.getElementById('mail-ai-provider');
    if (!sel) return;
    localStorage.setItem('ai_provider', sel.value);
    window.refreshAiKeyPanel();
    window.refreshAiModelDropdown();
    // 모델 행 표시 보장 (provider 변경 시 숨겨진 경우 대비)
    const modelRow = document.getElementById('mail-ai-model-row');
    if (modelRow) modelRow.style.display = 'flex';
};

window.refreshAiModelDropdown = function() {
    const provider = window.getActiveAiProvider();
    const cfg = window.AI_PROVIDERS[provider] || window.AI_PROVIDERS.gemini;
    const modelSel = document.getElementById('mail-ai-model');
    if (!modelSel) return;
    const savedModel = window.getActiveAiModel(); // 💡 사용중단 모델 자동교체 로직을 타도록 직접 localStorage 대신 이 헬퍼 사용
    modelSel.innerHTML = cfg.models.map(m =>
        `<option value="${m.id}" ${m.id === savedModel ? 'selected' : ''}>${m.label} — ${m.note}</option>`
    ).join('');
};

// 모델별 추가 안내 (Groq 전용 — OpenAI 오픈모델(gpt-oss)은 Groq API 키로 사용)
window._MODEL_GUIDE = {
    'openai/gpt-oss-120b': { ko: '💡 Groq API 키로 사용합니다. OpenAI가 공개한 오픈소스 모델로 별도 발급 불필요 — Groq 키 하나로 이용 가능합니다.', en: '💡 Uses your Groq API key. An open-weight model released by OpenAI — no separate key needed.' },
    'openai/gpt-oss-20b':   { ko: '💡 Groq API 키로 사용합니다. 120B의 경량 버전으로 속도가 더 빠릅니다 — Groq 키 하나로 이용 가능합니다.', en: '💡 Uses your Groq API key. A lighter, faster variant of the 120B model.' },
};

window.onAiModelChange = function() {
    const provider = window.getActiveAiProvider();
    const modelSel = document.getElementById('mail-ai-model');
    if (!modelSel) return;
    localStorage.setItem('ai_model_' + provider, modelSel.value);

    // 모델별 추가 안내 표시
    const guideEl = document.getElementById('mail-model-guide');
    if (guideEl) {
        const g = window._MODEL_GUIDE[modelSel.value];
        if (g) {
            guideEl.textContent = (window._currentLang === 'en' && g.en) ? g.en : g.ko;
            guideEl.style.display = 'block';
        } else {
            guideEl.style.display = 'none';
        }
    }
};

window.refreshAiKeyPanel = function() {
    const provider = window.getActiveAiProvider();
    const cfg = window.AI_PROVIDERS[provider] || window.AI_PROVIDERS.gemini;
    const sel = document.getElementById('mail-ai-provider');
    if (sel) sel.value = provider;

    const labelEl = document.getElementById('mail-key-label');
    if (labelEl) labelEl.textContent = `🔑 ${cfg.label.split(' ')[0]} API`;
    const guideEl = document.getElementById('mail-key-guide');
    if (guideEl) guideEl.style.display = 'none';
    const linkBtn = document.getElementById('mail-key-link-btn');
    if (linkBtn) {
        linkBtn.setAttribute('onclick', `window.open('${cfg.guideUrl}', '_blank')`);
        linkBtn.title = (window._currentLang === 'en' && cfg.guideTextEn) ? cfg.guideTextEn : cfg.guideText;
    }

    const keyInput = document.getElementById('mail-gemini-key');
    const keyStatus = document.getElementById('mail-key-status');
    if (keyInput) {
        // 🔑 저장된 키는 아래 목록에 — 이 칸은 '추가' 칸이라 비워 둔다
        const _has = window._aiKeysOf(provider).length;
        keyInput.placeholder = _has ? window._t('다른 키 추가 (한도가 차면 자동으로 넘어감)', 'Add another key (used when a limit is hit)') : cfg.placeholder;
        keyInput.value = '';
    }
    if (keyStatus) {
        const _n = window._aiKeysOf(provider).length;
        const _ksEn = window._currentLang === 'en';
        if (_n) { keyStatus.textContent = _ksEn ? `✅ ${_n} key(s) saved` : `✅ 키 ${_n}개 저장됨`; keyStatus.style.color = '#28a745'; }
        else { keyStatus.textContent = _ksEn ? '⚠️ Please enter your API key' : '⚠️ API 키를 입력해주세요'; keyStatus.style.color = '#e67e22'; }
    }
    window._aiKeyListRender();
};

window.populateInsertPosition = function() {
    const select = document.getElementById('mail-insert-position');
    const base = '<option value="-1">' + (window._currentLang === 'en' ? 'Append at end' : '맨 마지막에 추가') + '</option>';
    if (!globalData || globalData.length <= 1) { select.innerHTML = base; return; }

    // 💡 [2026-10-26 성능 수정] select.innerHTML += 를 루프 안에서 반복 호출하면 매번 전체
    //    HTML을 다시 파싱/렌더링해 O(n²)이 되고, 간트 행이 많은 프로젝트에서는 목록 항목을
    //    클릭할 때마다(mailShowRightDetail → populateInsertPosition) 수 초~"응답 없음"까지
    //    걸렸다. 문자열을 배열에 모아 마지막에 innerHTML을 한 번만 설정하도록 변경.
    const parts = [base];
    for (let i = 1; i < globalData.length; i++) {
        let row = globalData[i]; if (!row) continue;
        let level = row._level || 0;
        let taskName = "";
        if (level === 0) taskName = row._origDev || "";
        else if (level === 1) taskName = row._origT1 || "";
        else if (level === 2) taskName = row._origT2 || "";
        else if (level === 3) taskName = row._origT3 || "";
        else if (level === 4) taskName = row._origT4 || "";
        if (!taskName) taskName = `행 ${i}`;

        // ✅ 레벨별 들여쓰기 + 특수문자
        let indent = '\u00A0'.repeat(level * 4);
        let prefix = level === 0 ? '■ ' : (row._isLastChild ? '└ ' : '├ ');
        let levelBadge = `[L${level}]`;

        parts.push(`<option value="${i}">${i}행 ${indent}${prefix}${levelBadge} ${taskName}</option>`);
    }
    select.innerHTML = parts.join('');
};

window.analyzeMailContent = async function() {
    const apiKey = window.getActiveAiKey();
    if (!apiKey) { alert(window._t('먼저 [🤖 AI 도구 → ⚙️ 설정 → AI 분석 설정]에서 AI API 키를 입력하고 저장해주세요.', 'Please enter and save your AI API key in [🤖 AI Tools → ⚙️ Settings → AI Analysis Settings] first.')); return; }

    const mailText = document.getElementById('mail-content-input').value.trim();
    if (!mailText) { alert(window._t('메일 내용을 입력해주세요.', 'Please enter the mail content.')); return; }

    const analyzeBtn = document.getElementById('mail-analyze-btn');
    const loadingDiv = document.getElementById('mail-loading');
    // 💡 두 버튼 모두 flex:1 + min-width:0 (정적 스타일)로 1:1 균등분배되므로
    //    여기서 width를 강제로 덮어쓰지 않음 (예전 2:1 calc 분할은 제거)
    analyzeBtn.style.width = '';
    loadingDiv.style.display = 'block';
    loadingDiv.style.width = '';
    document.getElementById('mail-result-section').style.display = 'none';
    document.getElementById('mail-error').style.display = 'none';

    // 💡 파일첨부 탭 개별 버튼과 동일한 스타일: 버튼 자체가 진행 상태를 표시
    analyzeBtn.disabled = true;
    analyzeBtn.innerHTML = window._currentLang === 'en' ? '⏳ Analyzing...' : '⏳ 분석중...';
    analyzeBtn.style.background = '#6c86a3';
    analyzeBtn.style.borderColor = '#6c86a3';

    // ✅ 프로젝트 정보 — 기존 엑셀 행 스캔은 폴백으로 유지, 우선은 Stage1 매칭 결과 사용
    let projectAssignee = "";
    let projectCustomer = "";
    let projectModel = "";
    let projectInch = "";
    if (globalData && globalData.length > 1) {
        for (let i = 1; i < globalData.length; i++) {
            let r = globalData[i]; if (!r) continue;
            if (!projectAssignee && colIdx.assignee !== -1 && r[colIdx.assignee]) projectAssignee = r[colIdx.assignee].toString().trim();
            if (!projectCustomer && colIdx.customer !== -1 && r[colIdx.customer]) projectCustomer = r[colIdx.customer].toString().trim();
            if (!projectModel && colIdx.model !== -1 && r[colIdx.model]) projectModel = r[colIdx.model].toString().trim();
            if (!projectInch && colIdx.inch !== -1 && r[colIdx.inch]) projectInch = r[colIdx.inch].toString().trim();
            if (projectAssignee && projectCustomer && projectModel && projectInch) break;
        }
    }

    // 💡 파일 첨부 탭과 동일하게, Gemini로 보내는 본문은 최대 글자 수로 제한 (응답 잘림/실패 방지)
    //    [2026-08-27] 하드코딩된 2000자를 "⚙️ 설정 → AI 분석 설정"에서 조절 가능하도록 변경
    const mailTextForPrompt = mailText.substring(0, window.getAiMailMaxLen());

    // 💡 [B안 통일화] Stage1 매칭으로 실제 어느 프로젝트 얘기인지 확인 → 단일 확정되면 그 프로젝트 정보로 덮어씀
    //    (매칭 안 되면 위에서 구한 현재 프로젝트 정보를 그대로 폴백으로 사용 — 최종 등록은 사람이 직접 프로젝트 골라서 하므로
    //     여기선 AI 배경정보 정확도만 개선하는 목적)
    try {
        const { contextOverride } = await window._msResolveMatchAndContext({ subject: '', body: mailTextForPrompt });
        if (contextOverride) {
            if (contextOverride.model) projectModel = contextOverride.model;
            if (contextOverride.customer) projectCustomer = contextOverride.customer;
            if (contextOverride.assignee) projectAssignee = contextOverride.assignee;
            if (contextOverride.inch) projectInch = contextOverride.inch;
        }
    } catch (e) { console.warn('붙여넣기 분석 - 프로젝트 매칭 실패, 기존 방식으로 폴백:', e.message); }

    const prompt = window.getSystemPrompt(projectAssignee, projectCustomer, projectModel, projectInch, mailTextForPrompt, null);

    // ✅ 공용 헬퍼(모델 사용중단 자동 페일오버 포함)로 구글 앱스 스크립트(GAS)에 전송
    let lastErr = null;
    let parsed = null;

    window._mailAnalyzeCancelled = false;
    const callResult = await window.callAiBackend(apiKey, prompt, { isCancelled: () => window._mailAnalyzeCancelled });
    if (callResult.ok) {
        const text = callResult.data.result?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        parsed = window.parseGeminiTask(text);
        if (!parsed) lastErr = new Error('JSON 형식을 찾을 수 없습니다.');
    } else {
        lastErr = callResult.error;
    }

    analyzeBtn.disabled = false;
    // 💡 성공/실패 모두 2:1 분리 레이아웃을 유지 (버튼 하나로 다시 합쳐지지 않음)

    if (!parsed) {
        analyzeBtn.innerHTML = window._currentLang === 'en' ? '⚠️ Failed (Retry)' : '⚠️ 실패(재시도)';
        analyzeBtn.style.background = '#fbe4e2';
        analyzeBtn.style.borderColor = '#eeb0ac';
        analyzeBtn.style.color = '#b1432f';
        const errDiv = document.getElementById('mail-error');
        errDiv.style.display = 'block';
        errDiv.textContent = '❌ 분석 실패: ' + (lastErr ? lastErr.message : '알 수 없는 오류') + ' (재시도 후에도 실패)';
        return;
    }

    analyzeBtn.innerHTML = window._currentLang === 'en' ? '✅ Re-Analyze' : '✅ AI 재분석';
    analyzeBtn.style.background = '#e8f4fd';
    analyzeBtn.style.borderColor = '#a5c8f0';
    analyzeBtn.style.color = '#1a4f7a';

    window._mailAnalyzedResult = parsed;
    window._aiResultSnapshot = JSON.parse(JSON.stringify(parsed)); // 💡 AI 원본 스냅샷 (수정 감지용)
    // 💡 파일첨부/메일서버와 동일하게: 자동으로 오른쪽 패널 열지 않고, 목록에만 추가
    //    (미리보기는 목록에서 항목을 클릭했을 때만 표시됨)
    const mailInput = document.getElementById('mail-content-input');
    const mailTextDisplay = mailInput ? mailInput.value : '';
    // 🔧 Bug 3 수정: 직접입력 분석도 _mailParsedRaw 를 설정해야
    //    pasteAddResult → r.mailRaw 가 null 이 아닌 실제 원문을 보존할 수 있음
    //    (메일서버 탭은 15c 에서, 파일첨부 탭은 15a mailShowRightDetail 에서 각각 설정함)
    window._mailParsedRaw = { subject: '', sender: '', date: '', body2000: mailTextDisplay.substring(0, 2000) };
    pasteAddResult(parsed, mailTextDisplay);
};

// ─── 직접입력 분석 강제 중단/초기화 ─────────────────────────
window.mailResetAnalysis = function() {
    window._mailAnalyzeCancelled = true;
    // 💡 2:1 분리 레이아웃은 유지, 라벨/색상만 초기 상태로
    const analyzeBtn = document.getElementById('mail-analyze-btn');
    analyzeBtn.disabled = false;
    analyzeBtn.innerHTML = window._currentLang === 'en' ? '🤖 AI Analyze' : '🤖 AI 분석';
    analyzeBtn.style.background = '#e8f4fd';
    analyzeBtn.style.borderColor = '#a5c8f0';
    const errDiv = document.getElementById('mail-error');
    errDiv.style.display = 'block';
    errDiv.textContent = '⏹ 분석을 중단하고 초기 상태로 되돌렸습니다.';
};

window.renderMailResult = function(result) {
    // 💡 [핵심 수정] 데이터가 들어오는 즉시 WBS 레벨을 강제로 4로 세팅합니다.
    if (result) {
        result['wbs레벨'] = 4;
    }
    if (window._mailAnalyzedResult) {
        window._mailAnalyzedResult['wbs레벨'] = 4;
    }

    const _isEn = window._currentLang === 'en';
    const fields = [
        { key: '업무명',   label: _isEn ? '📌 Task Name' : '📌 업무명' },
        { key: '시작일',   label: _isEn ? '📅 Start Date' : '📅 시작일' },
        { key: '완료일',   label: _isEn ? '📅 Due Date' : '📅 완료일' },
        { key: '상태',     label: _isEn ? '🔖 Status' : '🔖 상태',     type: 'select',
          options: ['진행','대기','완료','보류'],
          optLabels: { '진행': _isEn ? 'On going' : '진행', '대기': _isEn ? 'Pending' : '대기', '완료': _isEn ? 'Done' : '완료', '보류': _isEn ? 'On Hold' : '보류' } },
        { key: '개발단계', label: _isEn ? '🏗️ Dev Phase' : '🏗️ 개발단계', type: 'select',
          options: ['','RFI','RFQ','NRE','AWARD','KICK-OFF','DESIGN','SAMPLE','EVT','ES','DVT','PVT','FAI','PP','SOP','MP','EC','RMA','EOL'] },
        { key: '상세내용', label: _isEn ? '📝 Details' : '📝 상세내용' },
    ];

    let html = '<table style="width:100%; border-collapse:collapse; font-size:13px;">';
    fields.forEach(f => {
        // 날짜 확인 필요 여부 체크
        const needsCheck = (result[f.key] || '').includes('날짜확인필요');
        const warnStyle = needsCheck ? 'background:#fff3cd; border:1px solid #ffc107; border-radius:4px;' : '';
        const isDateField = (f.key === '시작일' || f.key === '완료일');
        const dateVal = result[f.key] || '';
        const dateParsed = isDateField ? parseDateValue(dateVal) : null;
        const dateTsArg = dateParsed ? dateParsed.ts : new Date().setHours(0,0,0,0);
        const displayDate = (isDateField && dateVal && !dateVal.includes('날짜확인필요'))
            ? dateVal
            : `<span style="color:#e67e22; font-weight:bold;">📅 ${_isEn ? 'Please select a date' : '날짜를 선택해주세요'}</span>`;

        // 💡 여기가 핵심 수정 부분입니다.
        let inputType = isDateField
            ? `<div style="display:flex; align-items:center; gap:8px; ${warnStyle} padding:2px 4px; border-radius:4px;">
                <span class="date-clickable" id="mail-date-${f.key}" 
                    style="cursor:pointer; font-size:13px; font-weight:bold; color:#0056b3; user-select:none; -webkit-user-select:none;"
                    onclick="window.showMailCalendar(this, ${dateTsArg}, '${f.key}')">
                    ${displayDate}
                </span>
               </div>`
            : f.type === 'select'
                ? `<select data-field="${f.key}" style="width:100%; border:1px solid #ced4da; border-radius:4px; padding:5px; font-size:13px; box-sizing:border-box;" 
                   onchange="window._mailAnalyzedResult['${f.key}'] = this.value">
                    ${f.options.map(o => `<option value="${o}" ${result[f.key]===o?'selected':''}>${(f.optLabels ? f.optLabels[o] : o) || (_isEn ? '(Unspecified)' : '(미지정)')}</option>`).join('')}
                   </select>`
                : f.key === '상세내용' 
                    ? `<textarea data-field="${f.key}" style="width:100%; border:1px solid #ced4da; border-radius:4px; padding:5px; font-size:13px; min-height:100px; box-sizing:border-box; resize:vertical;" 
                       onchange="window._mailAnalyzedResult['${f.key}'] = this.value">${escapeHtml(result[f.key] || '')}</textarea>`
                    : `<input type="text" value="${escapeHtml(result[f.key] || '')}" data-field="${f.key}" 
                       style="width:100%; border:1px solid #ced4da; border-radius:4px; padding:5px; font-size:13px; box-sizing:border-box;" 
                       onchange="window._mailAnalyzedResult['${f.key}'] = this.value">`;

        html += `<tr>
            <td style="padding:7px 10px; background:#f8f9fa; border:1px solid #dee2e6; font-weight:bold; width:128px; white-space:nowrap;">${f.label}</td>
            <td style="padding:7px 10px; border:1px solid #dee2e6;">${inputType}</td>
        </tr>`;
    });

    // ✅ WBS 레벨 선택
    // 💡 [2026-08-20] 예전엔 값이 없으면 무조건 4로 강제 고정했었음 — AI의 판단 기준이 약해서
    //    어차피 3/4에 몰리는데, 그마저도 여기서 한 번 더 4로 덮어써서 사실상 항상 L4였음.
    //    → "업무명이 표에 이미 있는 L1~L3 제목과 같으면 L4(하위 붙이기), 완전히 새 제목이면
    //    L3(새 세부업무)"로 실제 데이터 기반 추정으로 교체. 단, 사용자가 드롭다운에서 직접
    //    고른 값(_wbsLevelUserSet)이거나 AI가 0~2(대분류~소분류2)로 판단한 경우는 그대로 존중.
    let currentLevel = result['wbs레벨'];
    const _wbsUserSet = !!result['_wbsLevelUserSet'];
    if (!_wbsUserSet && (currentLevel === undefined || currentLevel === null || currentLevel === '' || currentLevel >= 3)) {
        currentLevel = window._msGuessWbsLevel ? window._msGuessWbsLevel(result['업무명'], globalData) : 4;
        window._mailAnalyzedResult['wbs레벨'] = currentLevel; // 데이터에도 즉시 반영 (사용자가 안 건드리면 이 값으로 등록됨)
    }

    let levelOptions = [0,1,2,3,4].map(n => 
        `<option value="${n}" ${currentLevel == n ? 'selected' : ''}>Level ${n} ${_isEn ? ['(Category)','(Sub 1)','(Sub 2)','(Detail Task)','(Sub-task)'][n] : ['(대분류)','(소분류1)','(소분류2)','(세부업무)','(하위업무)'][n]}</option>`
    ).join('');
    
    html += `<tr>
        <td style="padding:7px 10px; background:#f8f9fa; border:1px solid #dee2e6; font-weight:bold; width:128px; white-space:nowrap;">${_isEn ? '📊 WBS Level' : '📊 WBS 레벨'}</td>
        <td style="padding:7px 10px; border:1px solid #dee2e6;">
            <select style="width:100%; border:1px solid #ced4da; border-radius:4px; padding:4px; font-size:13px; box-sizing:border-box;" 
                onchange="window._mailAnalyzedResult['wbs레벨'] = parseInt(this.value); window._mailAnalyzedResult['_wbsLevelUserSet'] = true;">
                ${levelOptions}
            </select>
        </td>
    </tr>`;
    const _fbEn = window._currentLang === 'en';
    html += `<tr>
        <td colspan="2" style="padding:8px 10px; border:1px solid #dee2e6; background:#f8f9fa;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:11px; color:#888;">${_fbEn ? 'Was this analysis helpful?' : 'AI 분석 결과가 도움이 되었나요?'}</span>
                <div>
                    <button onclick="window.saveFeedbackLog('good')" id="fb-good-btn"
                        onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';"
                        style="font-size:12px; padding:3px 12px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:5px; font-weight:bold; cursor:pointer; margin-right:4px; transition:background .15s, border-color .15s;">
                        👍 ${_fbEn ? 'Good' : '좋음'}
                    </button>
                    <button onclick="window.saveFeedbackLog('bad')" id="fb-bad-btn"
                        onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';"
                        style="font-size:12px; padding:3px 12px; border:1px solid #eeb0ac; background:#fbe4e2; color:#b1432f; border-radius:5px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">
                        👎 ${_fbEn ? 'Bad' : '나쁨'}
                    </button>
                </div>
            </div>
            <div id="fb-improve-trigger-row" style="display:none; margin-top:8px; text-align:right;">
                <button onclick="window.openImproveCommentModal()"
                    onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';"
                    style="font-size:12px; padding:5px 14px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:5px; cursor:pointer; font-weight:bold; transition:background .15s, border-color .15s;">
                    💡 ${_fbEn ? 'Leave feedback and request AI improvement' : '의견 남기고 AI 개선 요청'}
                </button>
            </div>
        </td>
    </tr>`;
    html += '</table>';

    document.getElementById('mail-result-table').innerHTML = html;
    document.getElementById('mail-result-section').style.display = 'block';

    const hasDate = result['시작일'] && !result['시작일'].includes('날짜확인필요');

    if (hasDate && (!result['완료일'] || result['완료일'].includes('날짜확인필요'))) {
        const planDate = new Date(new Date(result['시작일']).getTime() + 1 * 24 * 60 * 60 * 1000);
        const planStr = planDate.getFullYear() + '-' + String(planDate.getMonth()+1).padStart(2,'0') + '-' + String(planDate.getDate()).padStart(2,'0');
        result['완료일'] = planStr;
        window._mailAnalyzedResult['완료일'] = planStr;
        const planSpan = document.getElementById('mail-date-완료일');
        if (planSpan) {
            planSpan.innerHTML = `<span style="color:#0056b3; font-weight:bold;">${planStr}</span>`;
            // 자동 날짜 설정 시 경고 배경 제거
            const planDiv = planSpan.closest('div');
            if (planDiv) { planDiv.style.background = ''; planDiv.style.border = ''; }
        }
    }

    window.autoSetInsertPosition(result['시작일'], hasDate);
};

    window.autoSetInsertPosition = function(startDateStr, showAlert) {
        window.populateInsertPosition();
        
        const select = document.getElementById('mail-insert-position');
        if (globalData.length <= 1) { select.value = '-1'; return; }

        // 1순위: 분석된 시작일 / 2순위: 오늘 날짜
        const todayStr = new Date().toISOString().split('T')[0];
        const effectiveStr = (startDateStr && !startDateStr.includes('날짜확인필요'))
            ? startDateStr : todayStr;

        const startTs = parseDateValue(effectiveStr) ? parseDateValue(effectiveStr).ts : null;
        if (!startTs) { select.value = '-1'; return; }
    
        let bestIndex = -1;
        for (let i = 1; i < globalData.length; i++) {
            let row = globalData[i]; if (!row) continue;
            // 🔧 [버그수정] _calcStartTs 우선, 없으면 셀 값에서 직접 파싱
            // (Drive 불러온 직후·신규 행 등 recalculateSchedules 전엔 _calcStartTs가 미세팅 상태)
            let rowStartTs = row._calcStartTs;
            if (!rowStartTs && colIdx.start !== -1 && row[colIdx.start]) {
                const _p = parseDateValue(row[colIdx.start]);
                if (_p) rowStartTs = _p.ts;
            }
            if (rowStartTs && rowStartTs > startTs) {
                bestIndex = i - 1;
                break;
            }
        }

        select.value = bestIndex !== -1 ? String(bestIndex) : '-1';
    };

window.editPrompt = async function() {
    let modal = document.getElementById('prompt-edit-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'prompt-edit-modal';
        // 💡 [2026-08-27] 원래는 부모 컨테이너를 display:flex로 만들어 가운데 정렬했었는데, resize:both를
        //    쓰려면 다른 모달들처럼 박스 자체에 top:50%/left:50%/transform으로 직접 중앙 정렬하는 게
        //    더 안전함(크기 조절 중 static-position 재계산에 기대는 방식보다 확실함) — 표준 패턴으로 통일.
        modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:99999; background:none; pointer-events:none;';
        modal.innerHTML = `
            <div id="prompt-edit-modal-box" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:85vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.2); resize:both; overflow:hidden; min-width:360px; min-height:400px;">
                <div id="prompt-drag-handle" style="padding:13px 18px;border-bottom:1px solid #a5c8f0;font-weight:bold;font-size:14px;background:#e7f3ff;color:#1971c2;border-radius:10px 10px 0 0;display:flex;justify-content:space-between;align-items:center;cursor:grab;">
                    <span id="prompt-modal-title">✏️ AI 업무 분석 — 프롬프트 편집</span>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <button id="prompt-history-btn" onclick="event.stopPropagation(); window.showPromptLogs()" onmouseover="this.style.background='#cfe6fa';" onmouseout="this.style.background='#e8f4fd';" title="지금까지의 변경 이력 보기 · 이전 버전으로 복원" data-en-title="View change history · restore an earlier version" style="background:#e8f4fd; border:none; border-radius:6px; color:#1a4f7a; font-size:11px; font-weight:bold; cursor:pointer; padding:0 10px; height:28px; white-space:nowrap; transition:background .15s;">🕒 이력</button>
                        <button onclick="document.getElementById('prompt-edit-modal').style.display='none'"
                            style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px;
                                   color:var(--modal-icon-text); font-size:16px; cursor:pointer;
                                   width:28px; height:28px; padding:0; line-height:1; flex-shrink:0;
                                   display:flex; align-items:center; justify-content:center; transition:0.15s;"
                            onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';"
                            onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';"
                            title="닫기" data-en-title="Close">✕</button>
                    </div>
                </div>
                <div id="prompt-edit-notice" style="margin:10px 18px 0; padding:8px 12px; font-size:11px; color:#495057; background:#eef3f8; border-radius:6px; line-height:1.5;">
                    <span id="prompt-notice-default">💡 현재 사용 중인 프롬프트입니다. 수정하려면 관리자 비밀번호가 필요합니다.</span>
                </div>
                <div id="prompt-edit-meta" style="padding:4px 18px 0; font-size:10.5px; color:#aaa;"></div>
                <div style="padding:10px 18px; flex:1; overflow:hidden; display:flex; flex-direction:column;">
                    <textarea id="prompt-edit-textarea" readonly style="flex:1;width:100%;font-size:13px;font-family:Consolas,'D2Coding','Courier New',monospace,'Malgun Gothic';border:1px solid #ced4da;border-radius:6px;padding:10px;box-sizing:border-box;resize:none;line-height:1.5;background:#f8f9fa;color:#555;"></textarea>
                    <input id="prompt-save-memo" type="text" maxlength="40" placeholder="${window._currentLang === 'en' ? '💬 Memo for this save (optional, e.g. Added priority score field v1)' : '💬 이번 저장 메모 (선택, 예: 우선순위 점수 필드 추가 v1)'}"
                        style="display:none; width:100%; margin-top:8px; padding:7px 10px; border:1px solid #ced4da; border-radius:6px; font-size:12px; box-sizing:border-box; flex-shrink:0;">
                </div>
                <div style="padding:10px 16px; border-top:1px solid #eee; display:flex; gap:8px; flex-wrap:wrap;">
                    <button id="prompt-unlock-btn" onclick="window.unlockPrompt()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" title="비밀번호 필요" data-en-title="Password required" style="flex:1; min-width:120px; padding:8px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔒 수정하기</button>
                    <button id="prompt-save-btn" onclick="window.savePrompt()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="flex:1; min-width:120px; padding:8px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; display:none; transition:background .15s, border-color .15s;">저장</button>
                    <button id="prompt-reset-btn" onclick="window.resetPrompt()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="flex:1; min-width:120px; padding:8px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; display:none; transition:background .15s, border-color .15s;">🔄 기본값으로 초기화</button>
                    <button id="prompt-ai-improve-btn" onclick="window.triggerPromptImprove('batch')" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" title="쌓인 👎 피드백 케이스를 모아 한번에 프롬프트 개선" data-en-title="Improve the prompt at once from the collected 👎 feedback cases" style="flex:1; min-width:120px; padding:8px 14px; background:#fbead9; color:#a85d0a; border:1px solid #edbf85; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🤖 일괄개선</button>
                </div>
            </div>`;
        document.body.appendChild(modal);
        window._makeDraggable('prompt-edit-modal-box', 'prompt-drag-handle');
    }

    modal.style.display = 'block';
    if (window.bringModalToFront) window.bringModalToFront(modal.id);   // 이미 열려 다른 창 뒤에 있어도 앞으로

    // 💡 언어 전환 시 버튼 텍스트 즉시 반영
    const _pEn = window._currentLang === 'en';
    const _pTexts = {
        'prompt-modal-title':  _pEn ? '✏️ AI Work Analysis — Prompt Edit' : '✏️ AI 업무 분석 — 프롬프트 편집',
        'prompt-unlock-btn':   _pEn ? '🔒 Edit'                      : '🔒 수정하기',
        'prompt-save-btn':     _pEn ? '💾 Save'                      : '💾 저장',
        'prompt-reset-btn':    _pEn ? '🔄 Reset to Default'          : '🔄 기본값으로 초기화',
        'prompt-history-btn':  _pEn ? '🕒 History'                   : '🕒 이력',
        'prompt-ai-improve-btn': _pEn ? '🤖 Batch Improve'           : '🤖 일괄개선',
    };
    Object.entries(_pTexts).forEach(([id, txt]) => { const el = document.getElementById(id); if (el) el.textContent = txt; });

    const notice = document.getElementById('prompt-edit-notice');

    // ✅ 드라이브 연동 시 열 때마다 팀 공용 최신 프롬프트로 동기화
    if (window.isDriveConnected) {
        if (notice) notice.textContent = '🔄 팀 공용 프롬프트를 불러오는 중...';
        await window.loadPromptFromDrive();
    }

    // ✅ 현재 프롬프트 표시 (동기화 후 저장된 것 or 기본값)
    const savedPrompt = localStorage.getItem('gantt_mail_prompt');
    document.getElementById('prompt-edit-textarea').value = savedPrompt || window._defaultPromptTemplate || '';

    // 💡 "마지막 수정: 누가 · 언제" — AI 프로젝트 요약 프롬프트 편집창과 동일한 메타 정보 표시
    const _pMeta = window._promptDriveMeta;
    const _pMetaEl = document.getElementById('prompt-edit-meta');
    if (_pMetaEl) _pMetaEl.textContent = (_pMeta && _pMeta.updatedBy) ? `마지막 수정: ${_pMeta.updatedBy} · ${_pMeta.updatedAt}` : '';

    // ✅ 잠금 상태로 초기화 (배너 색상도 함께 원복 — 직전에 🔒 수정하기로 파란 배너로 바뀐 채 남아있을 수 있음)
    document.getElementById('prompt-edit-textarea').readOnly = true;
    document.getElementById('prompt-edit-textarea').style.background = '#f8f9fa';
    document.getElementById('prompt-edit-textarea').style.color = '#555';
    document.getElementById('prompt-unlock-btn').style.display = 'block';
    document.getElementById('prompt-save-btn').style.display = 'none';
    document.getElementById('prompt-reset-btn').style.display = 'none';
    const _pnEn = window._currentLang === 'en';
    document.getElementById('prompt-edit-notice').style.background = '#eef3f8';
    document.getElementById('prompt-edit-notice').style.color = '#495057';
    document.getElementById('prompt-edit-notice').textContent = window.isDriveConnected
        ? (_pnEn ? '💡 This is the shared team prompt (Drive). Admin password required to edit.' : '💡 팀 공용(드라이브) 프롬프트입니다. 수정하려면 관리자 비밀번호가 필요합니다.')
        : (_pnEn ? '⚠️ Google Drive not connected — saved locally only, not shared with team. Admin password required to edit.' : '⚠️ 구글 드라이브 미연동 상태 — 이 PC에만 저장되며 팀과 공유되지 않습니다. 수정하려면 관리자 비밀번호가 필요합니다.');
};

window.unlockPrompt = function() {
    const success = verifyAdminPassword(window._t('🔒 프롬프트 수정을 위해 관리자 비밀번호를 입력하세요.\n(대/소문자 구분 없음)', '🔒 Enter the admin password to edit the prompt.\n(case-insensitive)'));
    if (!success) { alert(window._t('❌ 비밀번호 인증 실패. 프롬프트 수정이 취소되었습니다.', '❌ Authentication failed. Edit cancelled.')); return; }

    document.getElementById('prompt-edit-textarea').readOnly = false;
    document.getElementById('prompt-edit-textarea').style.background = '#fffde7';
    document.getElementById('prompt-edit-textarea').style.color = '#333';
    document.getElementById('prompt-unlock-btn').style.display = 'none';
    document.getElementById('prompt-save-btn').style.display = 'block';
    const memoEl = document.getElementById('prompt-save-memo');
    if (memoEl) memoEl.style.display = 'block';
    document.getElementById('prompt-reset-btn').style.display = 'block';
    document.getElementById('prompt-edit-notice').textContent = window._currentLang === 'en'
        ? '✏️ Edit freely. Keep variables like ${mailText}, ${projectAssignee} as-is.'
        : '✏️ 프롬프트를 자유롭게 수정하세요. ${mailText}, ${projectAssignee} 등 변수는 그대로 유지하세요.';
    document.getElementById('prompt-edit-notice').style.color = '#0056b3';
    document.getElementById('prompt-edit-notice').style.background = '#e7f1ff';
};

// 💡 전체 텍스트 버전 스냅샷 저장 (복원용) — 최대 20개, 초과분은 오래된 것부터 삭제
window.savePromptVersionSnapshot = function(promptText, note) {
    window._promptVersion = (window._promptVersion || 1);
    let versions = JSON.parse(localStorage.getItem('gantt_prompt_versions') || '[]');
    versions.push({
        version: window._promptVersion,
        time: new Date().toLocaleString('ko-KR'),
        userName: (window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음') + (note ? ' (' + note + ')' : ''),
        prompt: promptText
    });
    if (versions.length > 20) versions = versions.slice(-20);
    localStorage.setItem('gantt_prompt_versions', JSON.stringify(versions));
};

window.savePrompt = async function() {
    const text = document.getElementById('prompt-edit-textarea').value.trim();
    if (!text) { alert(window._t('프롬프트가 비어있습니다.', 'The prompt is empty.')); return; }

    // ✅ 변경 이력 저장
    const oldPrompt = localStorage.getItem('gantt_mail_prompt') || window._defaultPromptTemplate || '';
    if (oldPrompt !== text) {
        let promptLogs = JSON.parse(localStorage.getItem('gantt_prompt_logs') || '[]');
        promptLogs.push({
            time: new Date().toLocaleString('ko-KR'),
            userName: window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음',
            oldPrompt: oldPrompt.substring(0, 200) + (oldPrompt.length > 200 ? '...' : ''),
            newPrompt: text.substring(0, 200) + (text.length > 200 ? '...' : '')
        });
        // 최대 20개 유지
        if (promptLogs.length > 20) promptLogs = promptLogs.slice(-20);
        localStorage.setItem('gantt_prompt_logs', JSON.stringify(promptLogs));

        // 💡 버전 증가 + 전체 텍스트 스냅샷 저장 (복원 가능하도록)
        window._promptVersion = (window._promptVersion || 1) + 1;
        localStorage.setItem('gantt_prompt_version', String(window._promptVersion));
        const memoEl = document.getElementById('prompt-save-memo');
        const memo = memoEl && memoEl.value.trim() ? ': ' + memoEl.value.trim() : '';
        window.savePromptVersionSnapshot(text, '수동 저장 v' + window._promptVersion + memo);
        if (memoEl) memoEl.value = ''; // 다음 저장을 위해 비워둠
    }

    localStorage.setItem('gantt_mail_prompt', text);
    document.getElementById('prompt-edit-modal').style.display = 'none';

    // ✅ 드라이브 연동 시 팀 공용 파일에도 업로드
    if (window.isDriveConnected) {
        const ok = await window.savePromptToDrive(text);
        window.showToast(ok ? window._t('✅ 프롬프트가 저장되고, 팀 공용(드라이브)에도 반영되었습니다.', '✅ Prompt saved and synced to the shared team copy (Drive).')
                  : window._t('⚠️ 로컬에는 저장됐지만 드라이브 업로드에 실패했습니다. (콘솔 로그 확인)', '⚠️ Saved locally, but uploading to Drive failed. (check console log)'), (ok ? 'success' : 'warning'), 5000);
    } else {
        window.showToast(window._t('✅ 프롬프트가 이 PC에 저장되었습니다.\n⚠️ 드라이브 미연동 상태라 팀과 공유되지는 않습니다.', '✅ Prompt saved on this PC.\n⚠️ Drive is not connected, so it is not shared with the team.'), 'warning', 6000);
    }
};

window.resetPrompt = function() {
    // 💡 리셋도 되돌릴 수 있도록, 리셋 전 현재 프롬프트를 스냅샷으로 남김
    const current = localStorage.getItem('gantt_mail_prompt');
    if (current) window.savePromptVersionSnapshot(current, '기본값 초기화 전 백업');

    localStorage.removeItem('gantt_mail_prompt');
    document.getElementById('prompt-edit-textarea').value = window._defaultPromptTemplate || '';
    window.showToast(window._t('✅ 기본 프롬프트로 초기화되었습니다.\n(초기화 전 프롬프트는 "변경 이력"에서 복원할 수 있습니다)', '✅ Reset to the default prompt.\n(The prompt from before the reset can be restored from "Change History")'), 'success', 6000);
};

// ── Phase 7: 다중 프로젝트 동시 등록 ─────────────────────────────────────

/**
 * 오른쪽 패널(mailShowRightDetail)이 열릴 때 "다른 프로젝트로 배분" 영역을 초기화.
 * projectList를 비동기로 로드해 드롭다운을 채운다.
 */
window._initMultiProjectArea = async function() {
    var area = document.getElementById('mail-multi-project-area');
    var sel  = document.getElementById('mail-multi-target-project');
    if (!area || !sel) return;

    // 현재 프로젝트 제외
    var curId   = window.currentDriveFileId   || '';
    var curName = window.currentDriveFileName || '';

    sel.innerHTML = ''; // 💡 [2026-09-04] multiple select — placeholder 없이 바로 목록
    area.style.display = '';

    try {
        var idx = window._msLoadProjectIndex ? await window._msLoadProjectIndex() : [];
        var list = (idx || []).filter(function(p) { return p && !p.completed; });
        list.forEach(function(p) {
            var pid = p.drive_file_id || p.file_name || '';
            if (pid === curId || p.file_name === curName) return; // 현재 프로젝트 제외
            var opt = document.createElement('option');
            opt.value = pid;
            opt.textContent = (p.file_name || '').replace(/\.json$/i, '') +
                              (p.inch ? ' (' + p.inch + '인치)' : '');
            sel.appendChild(opt);
        });
    } catch(e) {
        var opt = document.createElement('option');
        opt.value = '';
        opt.textContent = '(프로젝트 목록 로드 실패)';
        opt.disabled = true;
        sel.appendChild(opt);
    }
};

/**
 * "📤 배분" 버튼 클릭 — 현재 분석 결과를 선택한 프로젝트의 재배치 큐에 넣는다.
 * 대상 프로젝트를 열면 수신 알림이 표시됨.
 */
window.mailDistributeToProject = async function() {
    var sel = document.getElementById('mail-multi-target-project');
    if (!sel) { alert(window._t('배분 영역을 찾을 수 없습니다.', 'Could not find the distribution area.')); return; }

    // 💡 [2026-09-04] 다중 선택 지원 — 선택된 모든 옵션 처리
    var selected = Array.from(sel.options).filter(function(o) { return o.selected && o.value; });
    if (!selected.length) { alert(window._t('대상 프로젝트를 1개 이상 선택해주세요.\n(Ctrl+클릭으로 여러 개 선택 가능)', 'Please select at least one target project.\n(Ctrl+click to select multiple)')); return; }

    var task = window._mailAnalyzedResult;
    if (!task) { alert(window._t('배분할 분석 결과가 없습니다.', 'No analysis result to distribute.')); return; }

    var taskName = (task['업무명'] || '새업무').replace(/\s*＊AI📧\s*$/, '').trim();
    var succeededNames = [];

    for (var _i = 0; _i < selected.length; _i++) {
        var targetId   = selected[_i].value;
        var targetName = selected[_i].textContent;

        // 재배치 큐에 추가 (25-ai-learning.js의 _pushReassignQueue와 동일 구조)
        var queueItem = {
            id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            ts: new Date().toISOString(),
            targetProjectId: targetId,
            targetProjectName: targetName,
            taskData: {
                업무명: taskName,
                상세내용: task['상세내용'] || '',
                시작일: task['시작일'] || '',
                완료일: task['완료일'] || '',
                상태: window._mailAiStatus ? window._mailAiStatus(task['상태']) : '진행', // 🚫 AI 상태 무시(js/04a)
                개발단계: task['개발단계'] || '',
                담당구분: task['담당구분'] || '',
                wbs레벨: task['wbs레벨'] != null ? String(task['wbs레벨']) : '3',
                _aiMeta: {
                    confidence: (task['_aiMeta'] && task['_aiMeta'].confidence) || task['매칭신뢰도'] || '',
                    matchBasis: '다중 프로젝트 배분 (Phase 7)',
                    keywords: [],
                    snippet: (task['상세내용'] || '').substring(0, 150)
                }
            },
            // 🐛 [2026-09-12 버그수정] mailRaw를 안 담아서, 이 배분 큐를 나중에 25-ai-learning.js가
            //    소비할 때(_openReassignInbox/_applyReassignedTasks) "원문 보기" 버튼이 없는 행이 됐음
            mailRaw: window._mailParsedRaw || null,
            status: 'pending'
        };

        try {
            var queue = [];
            try { queue = JSON.parse(localStorage.getItem('gantt_ai_reassign_queue_v1') || '[]'); } catch(e) {}
            queue.push(queueItem);
            localStorage.setItem('gantt_ai_reassign_queue_v1', JSON.stringify(queue));
            succeededNames.push(targetName);
        } catch(e) {
            alert(window._t('큐 저장 실패 (', 'Failed to save queue (') + targetName + '): ' + e.message);
        }
    }

    if (succeededNames.length && window.showToast) {
        var msg = succeededNames.length === 1
            ? '📤 "' + taskName + '" → ' + succeededNames[0] + ' 배분 완료 — 해당 프로젝트를 열면 알림이 표시됩니다'
            : '📤 "' + taskName + '" → ' + succeededNames.length + '개 프로젝트 배분 완료 — 각 프로젝트를 열면 알림이 표시됩니다';
        window.showToast(msg);
    }

    // 배분 후 선택 초기화
    Array.from(sel.options).forEach(function(o) { o.selected = false; });
};

// ── 💡 [Phase2/3] 프롬프트 피드백 로그 ──────────────────────────────
const _PF_KEY = 'gantt_prompt_feedback';
window._promptVersion = parseInt(localStorage.getItem('gantt_prompt_version') || '1', 10);
window._lastFeedbackUid = null; // 방금 저장한 fb 항목 uid (개선 요청 시 코멘트 채워넣을 대상)

