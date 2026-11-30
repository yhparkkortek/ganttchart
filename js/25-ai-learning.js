/* ================================================================
   25-ai-learning.js
   AI 학습 데이터 관리 — 오매칭/재배치 피드백 저장, 삭제 피드백 팝업
   ================================================================
   · window._writeLearningEntry(projectKey, entry)    학습 데이터 기록
   · window._alGetEntries(projectKey)                 학습 데이터 조회
   · window._alGetEntriesForSave(projectKey)          저장 시 직렬화용 항목 배열 반환
   · window._alMergeFromDrive(driveEntries, key)      Drive 로드 후 병합
   · window._showAiDeleteFeedback(index)              AI 업무 삭제 피드백 팝업
   · window._getPendingReassignQueue()                재배치 대기 큐 조회 (로드 시 호출)
   · window._checkReassignQueueOnLoad()               프로젝트 로드 시 재배치 알림
*/

// ─── 1. 학습 데이터 저장 (localStorage ↔ Drive 동기화, Phase 3) ───────────────

(function() {
    var _AL_KEY  = 'gantt_ai_learning_v1';
    var _RQ_KEY  = 'gantt_ai_reassign_queue_v1';
    // [2026-10-02] 현재 열린 프로젝트 외 다른 프로젝트에 귀속된 학습 데이터 보류 큐
    //   어느 프로젝트 저장 시마다 _alFlushPending(token)이 이 큐를 소진 → 각 Drive 파일에 headless PATCH
    var _PQ_KEY  = 'gantt_ai_learning_pending_v1';

    function _getStore() {
        try { return JSON.parse(localStorage.getItem(_AL_KEY)) || {}; } catch(e) { return {}; }
    }
    // 🧹 [2026-11-30 실측 488KB — 브라우저 저장소 94% 토스트] 열어 본 모든 프로젝트의 학습 기록을 200건씩 무기한 들고 있었다.
    //    원본은 프로젝트 파일(saveData.aiLearning, 200건)이고, 아직 못 올린 건 보류 큐(_PQ_KEY)에 따로 있다.
    //    → 지금 열린 프로젝트는 그대로(저장 때 이 배열이 파일로 간다 — 줄이면 파일 기록이 준다),
    //      다른 프로젝트는 최근 otherKeep 건, 프로젝트 수는 최근 maxProjects 개만 이 PC 에 남긴다. 열면 파일에서 다시 합쳐진다.
    window.AI_LEARNING_LOCAL_POLICY = window.AI_LEARNING_LOCAL_POLICY || { otherKeep: 40, maxProjects: 15 };
    function _slimStore(store) {
        var P = window.AI_LEARNING_LOCAL_POLICY, cur = window.currentDriveFileId || window.currentDriveFileName || '';
        var keys = Object.keys(store || {}).filter(function(k) { return Array.isArray(store[k]); });
        var lastTs = function(k) { var a = store[k]; return (a && a[0] && a[0].ts) || ''; };
        keys.sort(function(a, b) { return lastTs(b) > lastTs(a) ? 1 : -1; });
        var out = {};
        keys.forEach(function(k, i) {
            if (k === cur) { out[k] = store[k]; return; }
            if (i >= P.maxProjects) return;
            out[k] = store[k].slice(0, P.otherKeep);
        });
        return out;
    }
    window._alSlimStore = _slimStore;
    function _saveStore(store) {
        try { localStorage.setItem(_AL_KEY, JSON.stringify(_slimStore(store))); } catch(e) {}
    }
    // 옛 규칙으로 쌓인 것을 한 번 줄여 둔다(프로젝트가 열리기 전이라 '지금 프로젝트' 없음 — 그 프로젝트는 열 때 파일에서 다시 합쳐진다)
    setTimeout(function() { try { var raw = localStorage.getItem(_AL_KEY); if (raw && raw.length > 100 * 1024) _saveStore(JSON.parse(raw)); } catch(e) {} }, 30000);
    function _getPQ() {
        try { return JSON.parse(localStorage.getItem(_PQ_KEY)) || []; } catch(e) { return []; }
    }
    function _savePQ(arr) {
        try { localStorage.setItem(_PQ_KEY, JSON.stringify(arr.slice(0, 300))); } catch(e) {}
    }

    /** 프로젝트 키별 학습 항목 배열 반환 (최신순, 최대 200개) */
    window._alGetEntries = function(projectKey) {
        if (!projectKey) return [];
        return _getStore()[projectKey] || [];
    };

    /**
     * 학습 데이터 1건 기록
     * @param {string} projectKey  window.currentDriveFileName 등 프로젝트 식별자
     * @param {object} entry       { type, reason, taskName, confidence, matchedProjectName, ... }
     */
    window._writeLearningEntry = function(projectKey, entry) {
        if (!projectKey || !entry) return;
        var currentKey = window.currentDriveFileId || window.currentDriveFileName || '';
        // [2026-10-02] __unclassified__: 현재 열린 프로젝트로 귀속 — 다음 저장 시 Drive 반영 보장
        var effectiveKey = (projectKey === '__unclassified__')
            ? (currentKey || '__unclassified__') : projectKey;
        var store = _getStore();
        if (!store[effectiveKey]) store[effectiveKey] = [];
        entry.id = entry.id || (Date.now() + '_' + Math.random().toString(36).slice(2, 7));
        entry.ts = entry.ts || new Date().toISOString();
        store[effectiveKey].unshift(entry);                        // 최신순 prepend
        if (store[effectiveKey].length > 200) store[effectiveKey] = store[effectiveKey].slice(0, 200);
        _saveStore(store);
        console.log('[AI학습] 기록 완료:', entry.type, '/', effectiveKey, '/', entry.taskName);
        // [2026-10-02] 현재 프로젝트와 다른 fileId에 귀속 → 보류 큐에 추가, 다음 저장 때 headless PATCH
        if (effectiveKey && effectiveKey !== currentKey && effectiveKey !== '__unclassified__') {
            var pq = _getPQ();
            // 중복 방지: 같은 id가 이미 있으면 추가하지 않음
            if (!pq.some(function(p) { return p.entry && p.entry.id === entry.id; })) {
                pq.unshift({ projectKey: effectiveKey, entry: entry });
                _savePQ(pq);
                console.log('[AI학습 pending] 큐 추가:', effectiveKey, '현재 보류:', pq.length, '건');
            }
        }
        // Phase 4: 학습 갱신 시 저신뢰도 큐 재분석 트리거
        _alTriggerRetry();
    };

    // ─── Phase 4: 재시도 엔진 — 저신뢰도(중/하/미분류) AI 업무 자동 재분석 ────────

    // 💡 [2026-09-14 신규] "🔄 저신뢰도 자동 재분석" on/off — ⚙️ AI 분석 설정 모달에서 조절.
    //    on(기본): 배너로 물어보지 않고 즉시 자동 재분석 후 결과만 토스트로 알림.
    //    off: 즉시 실행하지 않고 조용히 대기시켜서, 나중에 그 설정 그룹의
    //    "🔄 지금 일괄 재분석" 버튼으로 한 번에 몰아서 처리할 수 있게 함(1건 갱신마다 끼어들지 않음).
    // ⏸ [2026-11-21 사용자 결정] 기본 **꺼짐** — 재시도 엔진(`_alRunRetry`)은 프롬프트만 다시 만들고 판정·재배치
    //    없이 행의 신뢰도 글자만 바꾼다(실측). AI 호출만 쓰고 결과가 배분에 안 닿는다. 켜기: ⚙️ AI 분석 설정 체크박스.
    window._AI_RETRY_AUTO_DEFAULT = false;
    window.getAiRetryAutoEnabled = function() {
        var v = localStorage.getItem('gantt_ai_retry_auto');
        if (v === null) return window._AI_RETRY_AUTO_DEFAULT;
        return v === '1';
    };
    window.setAiRetryAutoEnabled = function(on) {
        localStorage.setItem('gantt_ai_retry_auto', on ? '1' : '0');
    };

    // 🐛🐛 [2026-09-22 실사용 버그수정, 사용자 지적 "SAP 말고 다른 이유가 있는 것 같다"] 위
    //    `_writeLearningEntry`가 (👍👎🚩 피드백, 업무보관함 전송, 오매칭 삭제 사유 등) **어떤
    //    학습 이벤트든 하나라도 기록될 때마다** 매번 `_alTriggerRetry()`를 불렀고, 그건 매번
    //    프로젝트 전체를 다시 훑어 **누적된 저신뢰도 업무 전부**를 재시도 대기열로 잡아 AI로
    //    돌렸다(기본 켜짐, 배너 없이 조용히) — 디바운스가 전혀 없어서, 저신뢰도 업무가 예를
    //    들어 15건 쌓여 있으면 피드백 한 번 줄 때마다(같은 세션에서 여러 번 주면 그때마다
    //    또!) AI 호출이 15번씩 추가로 발생했다. "간단한 질문도 리밋이 걸린다"는 제보의
    //    실제 원인 중 하나로 보임 — 사람이 의식적으로 요청한 적 없는 AI 호출이 일상적인
    //    피드백/보관함 조작만으로 계속 쌓이고 있었던 것. **수정**: 마지막 자동 재시도 실행
    //    이후 일정 시간(기본 10분) 안에는 또 자동 트리거되지 않도록 쿨다운을 둔다 — "지금
    //    일괄 재분석" 수동 버튼(`_alRunPendingRetryNow`)은 쿨다운과 무관하게 항상 즉시 실행.
    var _AL_RETRY_COOLDOWN_MS = 10 * 60 * 1000;
    // 🐛🐛 [2026-09-22 실사용 버그수정] 위 쿨다운 시각이 메모리 변수라 F5(새로고침)만 해도 0으로 초기화돼
    //    새로고침 직후 첫 학습 이벤트에서 저신뢰도 업무 전부가 다시 AI로 재분석됐다 — localStorage에 보존.
    //    또한 신뢰도가 "중"에 머무는 업무는 매 트리거마다 영원히 재시도됐으므로, 자동 재분석은 업무당 1회만
    //    (row._aiRetryCount — `_` 필드라 Drive 저장에도 실림). 수동 "지금 일괄 재분석"은 전부 대상.
    //    할당량 초과가 나오면 남은 업무를 계속 두드리지 않고 즉시 중단한다.
    var _AL_RETRY_LAST_AT_KEY = 'gantt_ai_retry_last_auto_at';
    var _alLastAutoRetryAt = (function() { try { return parseInt(localStorage.getItem(_AL_RETRY_LAST_AT_KEY) || '0', 10) || 0; } catch (e) { return 0; } })();
    function _alSetLastAutoRetryAt(ts) {
        _alLastAutoRetryAt = ts;
        try { localStorage.setItem(_AL_RETRY_LAST_AT_KEY, String(ts)); } catch (e) { /* ignore */ }
    }

    /** globalData에서 AI 등록 + 저신뢰도(중/하/미분류) 행만 뽑아 배열로 반환 (배너/설정 패널 공용) */
    window._alCollectLowConfidenceRows = function(opts) {
        var excludeRetried = !!(opts && opts.excludeRetried);
        var lowRows = [];
        if (typeof globalData === 'undefined' || !globalData || globalData.length <= 1) return lowRows;
        for (var i = 1; i < globalData.length; i++) {
            var row = globalData[i];
            if (!row || !row._aiRegistered) continue;
            var conf = row._aiConfidence || '';
            if (conf === '상') continue; // 상은 이미 확정
            if (excludeRetried && (row._aiRetryCount || 0) >= 1) continue; // 자동 재분석은 업무당 1회만
            lowRows.push({ idx: i, taskName: row._origT3 || row._origT2 || row._origT1 || row._origT4 || row._origDev || '업무', conf: conf, snippet: row._aiSourceSnippet || '' });
        }
        return lowRows;
    };

    /**
     * globalData에서 AI 등록 + 저신뢰도 행을 스캔하여, 설정에 따라 즉시 재분석하거나
     * 조용히 대기시킨다. _writeLearningEntry 호출 직후 자동으로 실행됨.
     */
    function _alTriggerRetry() {
        var lowRows = window._alCollectLowConfidenceRows({ excludeRetried: true });
        if (!lowRows.length) return;
        if (window.getAiRetryAutoEnabled()) {
            // 💡 위 쿨다운 설명 참고 — 같은 저신뢰도 잔더미를 짧은 시간 안에 피드백 여러 번
            //    받을 때마다 매번 통째로 재시도하지 않도록 마지막 자동 실행 이후 최소 간격을 둔다.
            var _sinceLast = Date.now() - _alLastAutoRetryAt;
            if (_sinceLast < _AL_RETRY_COOLDOWN_MS) {
                console.info('[재시도 엔진] 쿨다운 중(' + Math.ceil((_AL_RETRY_COOLDOWN_MS - _sinceLast) / 60000) + '분 남음) — 자동 재시도 건너뜀. "🔄 지금 일괄 재분석" 버튼으로 즉시 실행 가능.');
                return;
            }
            _alSetLastAutoRetryAt(Date.now());
            _alRunRetry(lowRows); // 배너 없이 즉시 실행 — 결과는 _alRunRetry 내부 토스트로만 알림
        }
        // off일 때는 여기서 아무것도 하지 않음 — "🔄 저신뢰도 자동 재분석" 설정 그룹의
        // "지금 일괄 재분석" 버튼(window._alRunPendingRetryNow)으로 나중에 몰아서 처리
    }

    /** ⚙️ AI 분석 설정 모달의 "🔄 지금 일괄 재분석" 버튼 — 현재 대기 중인 저신뢰도 행을 즉시 재분석 */
    window._alRunPendingRetryNow = function() {
        var lowRows = window._alCollectLowConfidenceRows();
        if (!lowRows.length) {
            _showToast(window._t('저신뢰도로 대기 중인 업무가 없습니다', 'No low-confidence tasks are pending'));
            return;
        }
        _alSetLastAutoRetryAt(Date.now()); // 수동 실행도 쿨다운 시계를 갱신 — 직후 자동 트리거가 같은 걸 또 돌리지 않게
        _alRunRetry(lowRows);
    };

    /**
     * 저신뢰도 행을 AI로 재분석하여 신뢰도가 올라오면 row._aiConfidence를 갱신한다.
     * snippet(_aiSourceSnippet)이 있는 행만 재분석 가능.
     */
    window._alRunRetry = async function(lowRows) {
        var apiKey = window.getActiveAiKey && window.getActiveAiKey();
        if (!apiKey) { _showToast(window._t('⚠️ AI API 키를 먼저 설정해주세요', '⚠️ Please set up the AI API key first')); return; }

        var rows = (lowRows || []).filter(function(r) { return r.snippet && r.snippet.length > 10; });
        if (!rows.length) { _showToast(window._t('재분석할 수 있는 업무(원문 있음)가 없습니다', 'No tasks available to re-analyze (need original mail text)')); return; }

        _showToast(window._t('🔄 저신뢰도 ' + rows.length + '건 재분석 중...', '🔄 Re-analyzing ' + rows.length + ' low-confidence task(s)...'), 6000);

        // 💡 [무료 API 절약] 건당 2000ms 딜레이 — 무료 Gemini 한도 준수 (메일 분석의 4000ms 기준 완화)
        var _RETRY_DELAY_MS = 2000;
        var improved = 0, marked = 0, stoppedAt = -1;
        for (var ri = 0; ri < rows.length; ri++) {
            var item = rows[ri];
            // 첫 번째 건은 딜레이 없이 바로, 이후 건부터 딜레이
            if (ri > 0) await new Promise(function(res) { setTimeout(res, _RETRY_DELAY_MS); });
            try {
                var candidatesForAI = null;
                if (window._msLoadProjectIndex && window._msFilterCandidateProjects) {
                    candidatesForAI = window._msFilterCandidateProjects(await window._msLoadProjectIndex()) || null;
                }
                var _retrySnippet = item.snippet.substring(0, 2000);
                var prompt = window.getSystemPrompt
                    ? window.getSystemPrompt('', '', '', '', _retrySnippet, null)
                    : _retrySnippet;
                // 💡 [버그 수정 2026-09-06] _msBuildProjectMatchSection이 실제로 정의된 적이 없어서(15c-mail-server-tab-2.js
                //    참고) 이 조건이 항상 false로 빠져 재시도가 후보 목록 없이 돌아갔다 — 함수 정의 후 두 번째
                //    인자(mailText)를 반드시 같이 넘겨야 "키워드 사전매칭/관리번호" 하이브리드 힌트가 계산된다.
                if (candidatesForAI && candidatesForAI.length && window._msBuildProjectMatchSection) {
                    prompt += window._msBuildProjectMatchSection(candidatesForAI, _retrySnippet, null);
                }
                var result = await window.callAiBackend(apiKey, prompt, { isCancelled: function() { return false; }, feature: '저신뢰도 자동 재분석' });
                if (!result || !result.ok) {
                    var _em = (result && result.error && result.error.message) || '';
                    if ((window._AI_QUOTA_EXCEEDED_RE && window._AI_QUOTA_EXCEEDED_RE.test(_em)) || /쿨다운|cooldown|한도 소진|quota used up/i.test(_em)) {
                        stoppedAt = ri; // 할당량 문제 — 남은 업무는 다음 기회로(시도 표시도 안 함)
                        break;
                    }
                }
                var _mrow = typeof globalData !== 'undefined' && globalData[item.idx];
                if (_mrow && _mrow._aiRegistered) { _mrow._aiRetryCount = (_mrow._aiRetryCount || 0) + 1; marked++; }
                if (!result || !result.ok) continue;
                var text = (result.data && result.data.result && result.data.result.candidates &&
                            result.data.result.candidates[0] &&
                            result.data.result.candidates[0].content &&
                            result.data.result.candidates[0].content.parts &&
                            result.data.result.candidates[0].content.parts[0].text) || '';
                var parsed = window.parseGeminiTask ? window.parseGeminiTask(text) : null;
                if (!parsed) continue;
                var newConf = parsed['매칭신뢰도'] || parsed['_aiMeta']?.confidence || '';
                var row = typeof globalData !== 'undefined' && globalData[item.idx];
                if (row && row._aiRegistered && newConf && newConf !== item.conf) {
                    row._aiConfidence = newConf;
                    improved++;
                    console.info('[재시도 엔진] 신뢰도 갱신:', item.taskName, item.conf, '→', newConf);
                }
            } catch(e) { console.warn('[재시도 엔진] 실패:', item.taskName, e); }
        }
        if (marked > 0) window._nonGanttDirty = true; // 재시도 횟수(_aiRetryCount)도 자동저장되도록
        if (stoppedAt >= 0) {
            _showToast(window._t('⏸️ AI 할당량 초과로 저신뢰도 재분석 중단 (' + (rows.length - stoppedAt) + '건 남음)', '⏸️ Low-confidence re-analysis paused — AI quota exceeded (' + (rows.length - stoppedAt) + ' left)'), 6000);
            if (improved > 0 && window.recalculateSchedules) window.recalculateSchedules();
            if (window._aiRetryRefreshPendingCount) window._aiRetryRefreshPendingCount();
            return;
        }
        if (improved > 0) {
            if (window.recalculateSchedules) window.recalculateSchedules();
            _showToast(window._t('✅ ' + improved + '건 신뢰도 갱신 완료', '✅ Updated confidence for ' + improved + ' task(s)'));
        } else {
            _showToast(window._t('재분석 완료 — 신뢰도 변경 없음', 'Re-analysis complete — no confidence change'));
        }
        // ⚙️ AI 분석 설정 모달이 열려 있으면 "대기 중" 건수를 갱신 (닫혀 있으면 조용히 no-op)
        if (window._aiRetryRefreshPendingCount) window._aiRetryRefreshPendingCount();
    };

    // ─── 재배치 큐 ──────────────────────────────────────────────────────────

    function _saveReassignQueue(queue) {
        try { localStorage.setItem(_RQ_KEY, JSON.stringify(queue)); } catch(e) {}
    }

    window._getPendingReassignQueue = function() {
        try { return JSON.parse(localStorage.getItem(_RQ_KEY)) || []; } catch(e) { return []; }
    };

    /** 재배치 큐에서 현재 프로젝트로 온 항목 추출 (로드 시 호출) */
    window._popReassignQueueForProject = function(targetProjectId) {
        if (!targetProjectId) return [];
        var queue = window._getPendingReassignQueue();
        var mine = queue.filter(function(q) { return q.targetProjectId === targetProjectId && q.status === 'pending'; });
        if (!mine.length) return [];
        // 꺼낸 항목은 processed로 표시
        mine.forEach(function(q) { q.status = 'processed'; });
        _saveReassignQueue(queue);
        return mine;
    };

    function _pushReassignQueue(entry) {
        var queue = window._getPendingReassignQueue();
        queue.push(entry);
        _saveReassignQueue(queue);
    }

    // ─── 2. 실제 행 삭제 (changeLogs 기록 포함) ─────────────────────────────

    function _doDeleteRow(index, row, taskName) {
        var deleted = globalData.splice(index, 1);
        var name = taskName || '알 수 없는 업무';
        window.changeLogs.push({
            time: new Date().toLocaleString('ko-KR'),
            userName: window.currentUserName || '비로그인',
            rowName: index, colName: '행 조작', rowNameIsIndex: true,
            oldVal: name, newVal: '삭제됨(AI피드백)'
        });
        window.recalculateSchedules();
    }

    // ─── 3. AI 등록 업무 삭제 피드백 팝업 ───────────────────────────────────

    /**
     * AI가 등록한 업무 삭제 시 이유+재배치 피드백을 받는 팝업.
     * deleteRow()에서 row._aiRegistered===true 인 경우 이 함수로 분기됨.
     * @param {number} index  globalData 인덱스
     */
    window._showAiDeleteFeedback = async function(index) {
        var row = globalData[index];
        if (!row) return;
        var l = row._level;
        var taskName = (l===0 ? row._origDev : l===1 ? row._origT1 : l===2 ? row._origT2 : l===3 ? row._origT3 : row._origT4) || '업무';

        // 프로젝트 목록 로드 (재배치 드롭다운용)
        var projectList = [];
        try {
            if (window._msLoadProjectIndex) {
                var idx = await window._msLoadProjectIndex();
                projectList = (idx || []).filter(function(p) { return p && !p.completed; });
            }
        } catch(e) { /* 로드 실패 시 빈 목록으로 진행 */ }

        // 기존 팝업 제거
        var existing = document.getElementById('ai-delete-feedback-modal');
        if (existing) existing.remove();

        var modal = document.createElement('div');
        modal.id = 'ai-delete-feedback-modal';
        // 💡 [2026-09-06] 사용자 확인 후 "배경조작 허용"으로 결정 — 이 팝업이 뜬 동안 배경에서
        //    같은 행이 삭제/이동되면 "그냥 삭제"/"학습+삭제" 클릭이 옛 인덱스를 참조할 수 있다는
        //    점은 감수하기로 함(사용자 승인). 배경 클릭으로 안 닫히는 기존 동작(아래 "의도적으로
        //    닫기 막음")은 그대로 유지 — 버튼으로만 닫힘.
        modal.style.cssText = 'position:fixed;inset:0;z-index:100000;background:none;pointer-events:none;display:flex;align-items:center;justify-content:center;';

        var confBadge = row._aiConfidence === '상' ? '🟢 상' :
                        row._aiConfidence === '중' ? '🟡 중' :
                        row._aiConfidence === '하' ? '🔴 하' : '';
        var regDate = row._aiRegisteredAt ? new Date(row._aiRegisteredAt).toLocaleDateString('ko-KR') : '';
        var basisHtml = row._aiMatchBasis
            ? '<div style="color:#666;font-size:11px;margin-top:6px;border-top:1px solid #e9ecef;padding-top:6px;line-height:1.5;">📎 ' + _esc(row._aiMatchBasis) + '</div>'
            : '';

        // 현재 프로젝트를 제외한 재배치 후보 목록
        var curId = window.currentDriveFileId || '';
        var curName = window.currentDriveFileName || '';
        var optionsHtml = '<option value="">-- 선택 안 함 (학습만 기록) --</option>';
        if (projectList.length) {
            projectList.forEach(function(p) {
                var pid = p.drive_file_id || p.file_name || '';
                if (pid === curId || p.file_name === curName) return; // 현재 프로젝트 제외
                var label = _esc(p.file_name || '알 수 없음') + (p.inch ? ' (' + _esc(p.inch) + '인치)' : '');
                optionsHtml += '<option value="' + _esc(pid) + '">' + label + '</option>';
            });
        } else {
            optionsHtml += '<option value="" disabled>(프로젝트 목록 로드 실패)</option>';
        }

        modal.innerHTML =
            '<div style="pointer-events:all;background:#fff;border-radius:14px;padding:28px 32px;min-width:380px;max-width:500px;' +
            'box-shadow:0 10px 44px rgba(0,0,0,0.22);font-family:sans-serif;max-height:90vh;overflow-y:auto;">' +
              '<div style="font-size:18px;font-weight:700;margin-bottom:4px;">🤖 AI 등록 업무 삭제</div>' +
              '<div style="font-size:12px;color:#888;margin-bottom:14px;">이유를 알려주시면 다음 분석 정확도가 높아집니다.</div>' +
              '<div style="background:#f8f9fa;border-radius:8px;padding:12px 14px;margin-bottom:16px;font-size:13px;">' +
                '<div style="font-weight:600;margin-bottom:4px;">' + _esc(taskName) + '</div>' +
                '<div style="color:#888;font-size:11px;">' +
                  (confBadge ? '신뢰도: ' + confBadge + '&nbsp;&nbsp;' : '') +
                  (regDate ? 'AI 등록일: ' + regDate : '') +
                '</div>' +
                basisHtml +
              '</div>' +
              '<div style="font-size:13px;font-weight:600;margin-bottom:10px;">삭제 이유</div>' +
              '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:16px;">' +
                '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;">' +
                  '<input type="radio" name="ai-del-reason" value="오매칭"> ❌ 오매칭 — 이 프로젝트 업무가 아님</label>' +
                '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;">' +
                  '<input type="radio" name="ai-del-reason" value="중복"> ♻️ 중복 — 이미 등록된 업무</label>' +
                '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;">' +
                  '<input type="radio" name="ai-del-reason" value="불필요"> 🚫 불필요 — 등록할 필요 없는 내용</label>' +
                '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;">' +
                  '<input type="radio" name="ai-del-reason" value="기타"> 💬 기타</label>' +
              '</div>' +
              '<div id="ai-del-reassign-area" style="display:none;background:#eef3ff;border-radius:8px;padding:12px 14px;margin-bottom:16px;">' +
                '<div style="font-size:13px;font-weight:600;margin-bottom:8px;">🔀 올바른 프로젝트로 재배치</div>' +
                '<select id="ai-del-target-project" style="width:100%;padding:7px 10px;border-radius:6px;' +
                'border:1px solid #b8c8f0;font-size:13px;background:#fff;">' + optionsHtml + '</select>' +
                '<div style="font-size:11px;color:#6c757d;margin-top:6px;">' +
                  '선택 시: 해당 프로젝트를 열면 수신 대기 알림이 표시됩니다' +
                '</div>' +
              '</div>' +
              '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:4px;">' +
                '<button id="ai-del-cancel-btn" style="padding:9px 20px;background:#dee2e6;color:#333;border:none;border-radius:7px;font-size:13px;cursor:pointer;">취소</button>' +
                '<button id="ai-del-plain-btn" style="padding:9px 18px;background:#f8f9fa;color:#495057;border:1px solid #ced4da;border-radius:7px;font-size:13px;cursor:pointer;">그냥 삭제</button>' +
                '<button id="ai-del-learn-btn" style="padding:9px 20px;background:#d63384;color:#fff;border:none;border-radius:7px;font-size:14px;font-weight:700;cursor:pointer;">📚 학습+삭제</button>' +
              '</div>' +
            '</div>';

        document.body.appendChild(modal);

        // 오매칭 선택 → 재배치 영역 토글
        modal.querySelectorAll('input[name="ai-del-reason"]').forEach(function(radio) {
            radio.addEventListener('change', function() {
                document.getElementById('ai-del-reassign-area').style.display =
                    this.value === '오매칭' ? '' : 'none';
            });
        });

        function closeModal() { modal.remove(); }

        document.getElementById('ai-del-cancel-btn').addEventListener('click', closeModal);

        // 그냥 삭제 (학습 없이)
        document.getElementById('ai-del-plain-btn').addEventListener('click', function() {
            closeModal();
            _doDeleteRow(index, row, taskName);
        });

        // 학습 + 삭제
        document.getElementById('ai-del-learn-btn').addEventListener('click', function() {
            var reasonEl = modal.querySelector('input[name="ai-del-reason"]:checked');
            var reason = reasonEl ? reasonEl.value : '';
            var targetProjectVal = document.getElementById('ai-del-target-project').value || '';
            var targetProject = projectList.find(function(p) {
                return (p.drive_file_id || p.file_name || '') === targetProjectVal;
            }) || null;

            // ① 학습 데이터 기록
            // 💡 [버그 수정 2026-09-06] fileId 우선 → fileName 우선을 뒤집었던 걸 되돌림. 26-topic-profile.js/
            //    27-topic-contamination.js는 처음부터 "fileId 우선"(팀 폴더 구조에서 파일명 충돌 방지)인데
            //    여기만 fileName을 먼저 봐서, 학습 기록과 오염 진단/저장(Drive aiLearning 직렬화)이 서로 다른
            //    키를 보게 되는 사고가 실제로 확인됨(같은 프로젝트인데 fileId 키 130건 vs fileName 키 1건으로
            //    쪼개짐 → 저장 시 fileName 키만 반영돼 나머지 130건이 Drive에 영영 안 실림). 아래 4곳
            //    (25-ai-learning.js 나머지 2곳, 26-gantt-search.js, 04c-core-app-mail-pipeline.js 2곳) 전부
            //    동일하게 fileId 우선으로 통일.
            var projectKey = window.currentDriveFileId || window.currentDriveFileName || '__unknown__';
            window._writeLearningEntry(projectKey, {
                type: reason === '오매칭' ? 'negative_match' :
                      reason === '중복'   ? 'duplicate' :
                      reason === '불필요' ? 'irrelevant' : 'other',
                reason: reason,
                taskName: taskName,
                confidence: row._aiConfidence || '',
                matchedProjectId: row._aiMatchedProjectId || '',
                matchedProjectName: row._aiMatchedProjectName || projectKey,
                matchBasis: row._aiMatchBasis || '',
                matchKeywords: row._aiMatchKeywords || [],
                sourceSnippet: row._aiSourceSnippet || '',
                registeredAt: row._aiRegisteredAt || '',
                correctProjectId: (reason === '오매칭' && targetProjectVal) ? targetProjectVal : '',
                correctProjectName: (reason === '오매칭' && targetProject) ? (targetProject.file_name || '') : ''
            });

            // ② 재배치 큐에 추가 (오매칭 + 프로젝트 선택됨)
            if (reason === '오매칭' && targetProjectVal) {
                // 💡 [버그 수정 2026-09-07] 사용자 제보 — "타 프로젝트 오매칭 재배치 건인데 원문보기
                //    버튼도 없고 내용도 엉망"(AI 업무 보관함에서 확인). 원인 둘:
                //    ① 상세내용에 row._aiSourceSnippet(=제목+본문 앞 150자, 매칭근거 기록용 짧은
                //       증거 문자열일 뿐)을 그대로 꽂아넣고 있었음 — 전달 메일처럼 본문 맨 앞이
                //       "보낸사람/보낸날짜/받는사람" 헤더 블록인 경우, 150자가 전부 헤더로만 채워져
                //       실제 내용이 하나도 안 보이는 "엉망"인 상태가 됨. 원래 행에 저장돼있는 실제
                //       상세내용 컬럼(row[colIdx.content] — buildMailTaskRow가 원본 그대로 넣어둔 값)을
                //       대신 쓴다.
                //    ② mailRaw를 아예 안 넘겨서 TaskInbox.add()가 mailRaw:null로 저장 → 카드에 "📧 원문
                //       보기" 버튼 자체가 안 뜸(showInboxMailRaw는 it.mailRaw가 있어야만 노출됨). 행이
                //       원래 갖고 있던 row._mailRaw(원문 원본, buildMailTaskRow가 등록 시점에 저장해둔
                //       것)를 큐 항목에 같이 실어서, 재배치 후에도 원문을 그대로 볼 수 있게 한다.
                var _realContent = (typeof colIdx !== 'undefined' && colIdx.content !== -1 && row[colIdx.content])
                    ? row[colIdx.content] : (row._aiSourceSnippet || '');
                _pushReassignQueue({
                    id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
                    ts: new Date().toISOString(),
                    targetProjectId: targetProjectVal,
                    targetProjectName: targetProject ? (targetProject.file_name || targetProjectVal) : targetProjectVal,
                    mailRaw: row._mailRaw || null,
                    taskData: {
                        업무명: taskName.replace(/\s*＊AI📧\s*$/, '').trim(),
                        상세내용: _realContent,
                        시작일: row._aiOrigStart || '',
                        완료일: row._aiOrigPlan  || '',
                        wbs레벨: row._level != null ? String(row._level) : '3',
                        _aiMeta: {
                            confidence: '재배치',
                            matchBasis: '오매칭 삭제 후 수동 재배치',
                            keywords: row._aiMatchKeywords || [],
                            snippet: row._aiSourceSnippet || ''
                        }
                    },
                    status: 'pending'
                });
                _showToast(window._t(
                    '📚 학습 기록 완료 — ' + (targetProject ? targetProject.file_name : targetProjectVal) + '을 열면 수신 알림이 표시됩니다',
                    '📚 Learning recorded — a notification will show when you open ' + (targetProject ? targetProject.file_name : targetProjectVal)
                ));
            } else {
                _showToast(window._t('📚 학습 데이터가 기록됐습니다', '📚 Learning data recorded'));
            }

            closeModal();
            _doDeleteRow(index, row, taskName);
        });

        // 팝업 배경 클릭으로 닫기 방지 (실수 방지)
        modal.addEventListener('click', function(e) {
            if (e.target === modal) { /* 의도적으로 닫기 막음 */ }
        });
    };

    // ─── 4. 재배치 큐 알림 (프로젝트 로드 시 호출) ──────────────────────────

    /**
     * 현재 프로젝트 ID로 대기 중인 재배치 항목이 있으면 알림 배너를 표시한다.
     * 04b-core-app-drive-sync.js의 프로젝트 로드 완료 이벤트 또는 renderGantt 직후에 연결.
     */
    window._checkReassignQueueOnLoad = function() {
        var curId = window.currentDriveFileId || '';
        var curName = window.currentDriveFileName || '';
        if (!curId && !curName) return;

        var queue = window._getPendingReassignQueue();
        var mine = queue.filter(function(q) {
            return q.status === 'pending' &&
                   (q.targetProjectId === curId || q.targetProjectId === curName);
        });
        if (!mine.length) return;

        // 처리됨으로 마킹
        mine.forEach(function(q) { q.status = 'notified'; });
        _saveReassignQueue(queue);

        // 알림 배너
        var banner = document.createElement('div');
        banner.style.cssText =
            'position:fixed;top:56px;left:50%;transform:translateX(-50%);z-index:99000;' +
            'background:#1a73e8;color:#fff;padding:10px 22px;border-radius:10px;' +
            'font-size:13px;font-weight:600;box-shadow:0 4px 16px rgba(0,0,0,0.2);' +
            'cursor:pointer;display:flex;gap:10px;align-items:center;';
        banner.innerHTML =
            '📬 오매칭으로 삭제된 업무 <b>' + mine.length + '건</b>이 재배치 대기 중입니다' +
            '<button style="background:#fff;color:#1a73e8;border:none;border-radius:5px;' +
            'padding:3px 10px;font-size:12px;font-weight:700;cursor:pointer;">확인</button>';
        document.body.appendChild(banner);

        banner.querySelector('button').addEventListener('click', function() {
            banner.remove();
            if (window._openReassignInbox) window._openReassignInbox(mine);
            else _applyReassignedTasks(mine);
        });
        setTimeout(function() { if (banner.parentNode) banner.remove(); }, 12000);
    };

    /**
     * "📬 재배치 대기" 알림 배너의 [확인] 클릭 시 호출됨(_checkReassignQueueOnLoad 참고).
     * 💡 [버그 수정 2026-09-06] 사용자 제보: "다른 프로젝트를 열었을 때 AI 업무 보관함 모달이
     *    안 열림 / 상단 AI 도구로 들어가면 열림". 원인 확인 — 이 함수(window._openReassignInbox)가
     *    처음부터 정의된 적이 없었다(_checkReassignQueueOnLoad에서 `if (window._openReassignInbox)`로
     *    존재 여부만 체크하고 있어서 에러 없이 조용히 `else _applyReassignedTasks(mine)` 폴백으로
     *    빠졌음). 그 결과 다른 프로젝트를 열어 재배치 알림 배너가 뜨고 [확인]을 눌러도, 보관함
     *    모달은 전혀 안 열리고 업무가 Gantt 맨 끝에 조용히 꽂히기만 했다 — "AI 도구" 메뉴로 직접
     *    열면 되는 이유는 그건 이 버그와 무관하게 openTaskInbox()를 곧장 호출하는 별개 경로이기 때문.
     *    → 재배치 업무를 즉시 Gantt에 꽂는 대신 업무 보관함(TaskInbox)에 "대기"로 담아, 사용자가
     *    L0 구간 등을 직접 확인하고 배치할 수 있도록 모달을 바로 열어준다.
     */
    window._openReassignInbox = function(items) {
        (items || []).forEach(function(item) {
            if (!item.taskData) return;
            // 💡 [버그 수정 2026-09-07] item.mailRaw(위 "학습+삭제" 핸들러가 row._mailRaw를 실어 보냄)를
            //    안 넘기고 있어서, 재배치된 업무 카드에 "📧 원문 보기" 버튼이 아예 안 뜨는 문제가 있었음.
            window.TaskInbox.add(item.taskData, {
                source: '🔀 오매칭 재배치' + (item.targetProjectName ? '(' + item.targetProjectName + ')' : ''),
                mailRaw: item.mailRaw || null,
                matchedProject: item.targetProjectId
                    ? { status: 'matched', candidates: [{ drive_file_id: item.targetProjectId, file_name: item.targetProjectName || '' }] }
                    : null
            });
        });
        if (window.openTaskInbox) window.openTaskInbox();
    };

    /** 재배치 업무를 현재 프로젝트 globalData에 바로 삽입 (위 _openReassignInbox가 없을 때의 폴백) */
    function _applyReassignedTasks(items) {
        if (!items || !items.length) return;
        var added = 0;
        items.forEach(function(item) {
            if (!item.taskData) return;
            try {
                // 💡 [버그 수정 2026-09-07] buildMailTaskRow의 4번째 인자는 mailRaw 객체({subject,sender,
                //    date,body2000})인데 상세내용 문자열을 잘못 넘기고 있었음 — row._mailRaw가 문자열이
                //    되어버려 "원문 보기"를 열면 깨진 화면이 됨(이 폴백 경로도 위와 동일하게 수정).
                var built = window.buildMailTaskRow(item.taskData, undefined, undefined, item.mailRaw || null);
                if (!built || !built.row) return;
                globalData.push(built.row);
                added++;
                window.changeLogs.push({
                    time: new Date().toLocaleString('ko-KR'),
                    userName: window.currentUserName || '비로그인',
                    rowName: globalData.length, colName: '행 조작', rowNameIsIndex: true,
                    oldVal: '없음', newVal: '재배치: ' + built.taskName
                });
            } catch(e) { console.warn('[재배치] 삽입 실패:', e); }
        });
        if (added > 0) {
            window.recalculateSchedules();
            _showToast(window._t('✅ 재배치 업무 ' + added + '건이 추가됐습니다', '✅ Added ' + added + ' re-assigned task(s)'));
        }
    }

    // ─── 유틸 ────────────────────────────────────────────────────────────────

    function _saveReassignQueue(queue) {
        try { localStorage.setItem(_RQ_KEY, JSON.stringify(queue)); } catch(e) {}
    }

    function _esc(s) {
        if (!s) return '';
        return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function _showToast(msg, ms) {
        ms = ms || 2800;
        // 전역 토스트가 있으면 재사용, 없으면 생성
        var el = document.getElementById('gantt-ai-toast');
        if (!el) {
            el = document.createElement('div');
            el.id = 'gantt-ai-toast';
            el.style.cssText =
                'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);' +
                'background:#323232;color:#fff;padding:10px 22px;border-radius:24px;' +
                'font-size:13px;z-index:200000;pointer-events:none;' +
                'transition:opacity .3s;opacity:0;';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.style.opacity = '1';
        clearTimeout(el._tt);
        el._tt = setTimeout(function() { el.style.opacity = '0'; }, ms);
    }

    // 전역 노출 (다른 파일에서 사용 가능하게)
    window._showAiToast = _showToast;

    // ─── Phase 3: Drive 동기화 헬퍼 ─────────────────────────────────────────

    /**
     * 저장 시 호출 — 현재 프로젝트의 학습 항목 배열을 반환하여 saveData.aiLearning에 담음.
     * Drive JSON에 포함되어 다음 로드 시 팀원과 공유됨.
     */
    window._alGetEntriesForSave = function(projectKey) {
        // 💡 [버그 수정 2026-09-06] fileId 우선으로 통일 (위 "학습+삭제" 핸들러 주석 참고)
        var key = projectKey || window.currentDriveFileId || window.currentDriveFileName || '';
        return window._alGetEntries(key);
    };

    /**
     * 프로젝트 로드 시 호출 — Drive에서 받아온 항목을 localStorage와 병합.
     * id 기준으로 중복 제거 후 최신 ts 우선, 최대 200건 유지.
     * @param {Array}  driveEntries  saveData.aiLearning (Drive에서 받은 항목 배열)
     * @param {string} projectKey   로드된 프로젝트의 fileId 권장(window.currentDriveFileId 설정 전에 호출하면 직접 전달) — fileName은 팀 폴더 간 충돌 위험이 있어 비권장
     */
    window._alMergeFromDrive = function(driveEntries, projectKey) {
        if (!driveEntries || !driveEntries.length) return;
        // 💡 [버그 수정 2026-09-06] fileId 우선으로 통일 (위 "학습+삭제" 핸들러 주석 참고)
        var key = projectKey || window.currentDriveFileId || window.currentDriveFileName || '';
        if (!key) return;

        var local = _getStore()[key] || [];

        // id 기준 union — 같은 id면 ts가 더 최신인 쪽 채택
        var byId = {};
        local.forEach(function(e) { if (e && e.id) byId[e.id] = e; });
        driveEntries.forEach(function(e) {
            if (!e || !e.id) return;
            var existing = byId[e.id];
            if (!existing || ((e.ts || '') > (existing.ts || ''))) byId[e.id] = e;
        });

        // ts 내림차순 정렬, 최대 200건
        var merged = Object.values(byId).sort(function(a, b) {
            return (b.ts || '') > (a.ts || '') ? 1 : -1;
        }).slice(0, 200);

        var store = _getStore();
        store[key] = merged;
        _saveStore(store);
        console.log('[AI학습 Phase 3] Drive 병합 완료:', merged.length, '건 /', key,
                    '(Drive:', driveEntries.length, '+ Local:', local.length, ')');
    };

    // [2026-10-02] Phase 3 확장 — 어느 프로젝트 저장 직후 호출, 보류 큐 소진.
    //   현재 프로젝트(이미 saveData.aiLearning에 포함)는 건너뛰고,
    //   나머지 projectKey별로 Drive 파일 GET → aiLearning 병합 → PATCH.
    //   실패 항목은 큐에 남아 다음 저장 때 재시도.
    window._alFlushPending = async function(token) {
        if (!token) return;
        var pq = _getPQ();
        if (!pq.length) return;

        var currentKey = window.currentDriveFileId || window.currentDriveFileName || '';

        // 현재 프로젝트에 해당하는 항목은 saveData.aiLearning에 이미 포함됨 → pending에서 제거
        var currentItems = pq.filter(function(p) { return p.projectKey === currentKey; });
        if (currentItems.length) {
            var curIds = new Set(currentItems.map(function(p) { return p.entry && p.entry.id; }));
            pq = pq.filter(function(p) { return !curIds.has(p.entry && p.entry.id); });
            _savePQ(pq);
        }

        // 나머지: 다른 프로젝트 fileId별 그룹
        var groups = {};
        pq.forEach(function(p) {
            if (!p.projectKey || p.projectKey === '__unclassified__') return;
            if (!groups[p.projectKey]) groups[p.projectKey] = [];
            groups[p.projectKey].push(p.entry);
        });
        if (!Object.keys(groups).length) return;

        var flushedEntryIds = [];

        for (var fileId in groups) {
            try {
                // 1. Drive 파일 GET (전체 JSON)
                var getRes = await fetch(
                    'https://www.googleapis.com/drive/v3/files/' + fileId + '?alt=media&supportsAllDrives=true',
                    { headers: { Authorization: 'Bearer ' + token } }
                );
                if (!getRes.ok) {
                    console.warn('[AI학습 flush] GET 실패 (다음 저장 때 재시도):', fileId, getRes.status);
                    continue;
                }
                var driveJson = await getRes.json();

                // 2. aiLearning 병합 (id 중복 제거)
                var existing = driveJson.aiLearning || [];
                var existingIds = new Set(existing.map(function(e) { return e.id; }));
                var newEntries = groups[fileId].filter(function(e) { return e && !existingIds.has(e.id); });
                if (!newEntries.length) {
                    // 이미 Drive에 있음 → pending에서만 제거
                    groups[fileId].forEach(function(e) { if (e && e.id) flushedEntryIds.push(e.id); });
                    continue;
                }
                driveJson.aiLearning = newEntries.concat(existing).slice(0, 200);

                // 3. Drive PATCH (aiLearning만 업데이트하지만 전체 JSON을 올려야 함)
                var patchRes = await fetch(
                    'https://www.googleapis.com/upload/drive/v3/files/' + fileId +
                        '?uploadType=media&supportsAllDrives=true',
                    {
                        method: 'PATCH',
                        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                        body: JSON.stringify(driveJson)
                    }
                );
                if (patchRes.ok) {
                    groups[fileId].forEach(function(e) { if (e && e.id) flushedEntryIds.push(e.id); });
                    console.log('[AI학습 flush] 완료:', fileId, '+' + newEntries.length + '건 →',
                        driveJson.projects ? driveJson.projects[0] && (driveJson.projects[0]['모델명'] || fileId) : fileId);
                } else {
                    console.warn('[AI학습 flush] PATCH 실패 (다음 저장 때 재시도):', fileId, patchRes.status);
                }
            } catch(e) {
                console.warn('[AI학습 flush] 오류 (다음 저장 때 재시도):', fileId, e.message);
            }
        }

        // 성공한 항목 pending에서 제거
        if (flushedEntryIds.length) {
            var flushedSet = new Set(flushedEntryIds);
            _savePQ(_getPQ().filter(function(p) {
                return !flushedSet.has(p.entry && p.entry.id);
            }));
            console.log('[AI학습 flush] 보류 큐 소진:', flushedEntryIds.length, '건. 잔여:',
                _getPQ().length, '건');
        }
    };
})();
