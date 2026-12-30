// [분리됨] 원본: js/04-core-app.js 의 5786~7094행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 파일 업로드 및 유틸리티 로직 2/5
    window.resetProjectSummaryPromptInModal = function() {
        if (!confirm(window._t('편집 중인 내용을 버리고 기본 프롬프트로 되돌릴까요?', 'Discard your edits and reset to the default prompt?'))) return;
        // 💡 리셋도 되돌릴 수 있도록, 리셋 전 현재 프롬프트를 스냅샷으로 남김
        const current = localStorage.getItem('gantt_project_summary_prompt');
        if (current) window.savePsPromptVersionSnapshot(current, '기본값 초기화 전 백업');
        document.getElementById('ai-summary-prompt-textarea').value = window._defaultProjectSummaryPromptTemplate || '';
    };

    // ── 💡 프롬프트 변경 이력 모달 — 메일분석의 방금 고친(단일 ✕, 드래그 가능, 배경 비차단) 표준
    //    패턴을 그대로 따름 ──────────────────────────────────────────────
    window.showPsPromptLogs = function() {
        // 💡 [2026-09-12 i18n] 아래 표(html)는 열 때마다 새로 그려지므로 이 함수 전체 스코프에서
        // _en을 참조할 수 있어야 함 — 예전엔 if(!logModal) 블록 안에서만 const로 선언돼 있어서
        // 모달 뼈대(제목 등)만 언어를 타고, 정작 매번 다시 그리는 표 헤더/하단 버튼은 늘 한글
        // 고정이었음.
        const _en = window._currentLang === 'en';
        let logs = JSON.parse(localStorage.getItem('gantt_project_summary_prompt_logs') || '[]');
        let versions = JSON.parse(localStorage.getItem('gantt_project_summary_prompt_versions') || '[]');
        if (logs.length === 0) { alert(window._t('프롬프트 변경 이력이 없습니다.', 'No prompt change history.')); return; }

        let logModal = document.getElementById('ps-prompt-log-modal');
        if (!logModal) {
            logModal = document.createElement('div');
            logModal.id = 'ps-prompt-log-modal';
            logModal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9260; pointer-events:none; background:none; align-items:center; justify-content:center;';
            logModal.innerHTML = `
                <div id="ps-prompt-log-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:85vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.2); resize:both; overflow:hidden; min-width:400px; min-height:300px;">
                    <div id="ps-prompt-log-drag" style="padding:13px 18px;border-bottom:1px solid #a5c8f0;font-weight:bold;font-size:14px;background:#e7f3ff;color:#1971c2;border-radius:10px 10px 0 0;display:flex;justify-content:space-between;align-items:center;cursor:grab;">
                        <span>🕒 <span id="ps-prompt-log-title">${_en ? 'AI Summary — Prompt History' : 'AI 요약 — 프롬프트 변경 이력'}</span></span>
                        <button onclick="event.stopPropagation(); document.getElementById('ps-prompt-log-modal').style.display='none'"
                            style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px;
                                   color:var(--modal-icon-text); font-size:16px; cursor:pointer;
                                   width:28px; height:28px; padding:0; line-height:1; flex-shrink:0;
                                   display:flex; align-items:center; justify-content:center; transition:0.15s;"
                            onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';"
                            onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';"
                            title="${_en ? 'Close' : '닫기'}">✕</button>
                    </div>
                    <div id="ps-prompt-log-content" style="padding:15px;overflow-y:auto;flex:1;"></div>
                    <div style="padding:15px;border-top:1px solid #dee2e6;display:flex;gap:6px;">
                        <button id="ps-prompt-log-clear-btn" onclick="window.clearPsPromptLogs()" onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';" style="flex:1;padding:10px;background:#fbe4e2;color:#b1432f;border:1px solid #eeb0ac;border-radius:6px;font-size:13px;font-weight:bold;cursor:pointer;transition:background .15s, border-color .15s;">🗑️ ${_en ? 'Delete History' : '이력 삭제'}</button>
                        <button id="ps-prompt-log-close-btn" onclick="document.getElementById('ps-prompt-log-modal').style.display='none'" onmouseover="this.style.background='#e9ecef'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='#f8f9fa'; this.style.borderColor='#ccc';" style="flex:1;padding:10px;background:#f8f9fa;color:#555;border:1px solid #ccc;border-radius:6px;font-size:13px;cursor:pointer;transition:background .15s, border-color .15s;">${_en ? 'Close' : '닫기'}</button>
                    </div>
                </div>`;
            document.body.appendChild(logModal);
            window._makeDraggable('ps-prompt-log-box', 'ps-prompt-log-drag');
            window._bindClickToFront('ps-prompt-log-modal');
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
                ? `<button onclick="window.restorePsPromptVersion(${matched.version})" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="font-size:11px; padding:4px 8px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:4px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s, border-color .15s;">🔄 ${_en ? 'Restore' : '복원'}</button>`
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

        document.getElementById('ps-prompt-log-content').innerHTML = html;
        logModal.style.display = 'flex';
        window.bringModalToFront('ps-prompt-log-modal');
    };

    // 💡 특정 버전으로 복원 — 즉시 저장하지 않고 편집창에 불러와서 검토 후 저장하도록 유도
    window.restorePsPromptVersion = function(version) {
        const versions = JSON.parse(localStorage.getItem('gantt_project_summary_prompt_versions') || '[]');
        const target = versions.find(v => v.version === version);
        if (!target) { alert(window._t('해당 버전을 찾을 수 없습니다.', 'That version could not be found.')); return; }

        document.getElementById('ps-prompt-log-modal').style.display = 'none';
        const textarea = document.getElementById('ai-summary-prompt-textarea');
        if (textarea) textarea.value = target.prompt;
        alert(window._t('📋 v' + version + ' 버전을 불러왔습니다.\n내용을 확인한 후 [💾 팀 공용으로 저장] 버튼을 눌러야 최종 반영됩니다.', '📋 Loaded version v' + version + '.\nReview the content, then click [💾 Save to shared team copy] to actually apply it.'));
    };

    window.clearPsPromptLogs = function() {
        if (!confirm(window._t('프롬프트 변경 이력을 전부 삭제할까요? 되돌릴 수 없습니다.', 'Delete all prompt change history? This cannot be undone.'))) return;
        localStorage.removeItem('gantt_project_summary_prompt_logs');
        localStorage.removeItem('gantt_project_summary_prompt_versions');
        document.getElementById('ps-prompt-log-modal').style.display = 'none';
        window.showToast(window._t('✅ 이력이 삭제되었습니다.', '✅ History deleted.'), 'success', 3000);
    };

    // ── 💡 [2026-08-24 신규] AI 요약 피드백(👍/👎) + AI 프롬프트 자동개선 요청 ─────────────
    //    메일분석의 피드백/개선 시스템(saveFeedbackLog / triggerPromptImprove / _simpleLineDiff /
    //    renderPromptDiffHtml / showImprovePreviewModal / applyImprovedPrompt)과 완전히 동일한
    //    설계를 그대로 재사용하되, 이 기능엔 "사용자가 수정하는 편집 가능 필드"가 없으므로(읽기
    //    전용 AI 리포트) "AI 원본 vs 사용자 수정본" diff 대신 "리포트 결과 + 사용자 코멘트"만 기록.
    //    diff 유틸(_simpleLineDiff/renderPromptDiffHtml)은 범용이라 그대로 재사용.
    const _PSF_KEY = 'gantt_project_summary_feedback';
    window._projectSummaryPromptVersion = parseInt(localStorage.getItem('gantt_project_summary_prompt_version') || '1', 10);
    window._lastPsFeedbackUid = null; // 방금 저장한 피드백 uid (개선 요청 시 코멘트를 채워넣을 대상)

    window.saveProjectSummaryFeedback = function(rating) {
        const r = (window.projectMeta || {}).aiSummaryReport;
        if (!r) return;
        const log = JSON.parse(localStorage.getItem(_PSF_KEY) || '[]');
        const uid = 'psfb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        log.unshift({
            uid: uid,
            date: new Date().toISOString(),
            promptVersion: window._projectSummaryPromptVersion,
            report: { 신호등: r.신호등, 총평: r.총평, 리스크: r.리스크, 액션추천: r.액션추천 },
            userComment: '',
            rating: rating,
            improved: false
        });
        if (log.length > 200) log.splice(200);
        localStorage.setItem(_PSF_KEY, JSON.stringify(log));

        const goodBtn = document.getElementById('ps-fb-good-btn');
        const badBtn  = document.getElementById('ps-fb-bad-btn');
        const triggerRow = document.getElementById('ps-fb-improve-trigger-row');

        if (rating === 'good') {
            window._lastPsFeedbackUid = null;
            if (triggerRow) triggerRow.style.display = 'none';
            if (goodBtn) { goodBtn.style.background = '#c9ecd3'; goodBtn.style.color = '#1f7a3d'; goodBtn.dataset.active = '1'; }
            if (badBtn)  { badBtn.style.background = '#fbe4e2'; badBtn.style.color = '#b1432f'; delete badBtn.dataset.active; }
            if (window.showToast) window.showToast(window._t('👍 피드백이 저장되었습니다.', '👍 Feedback saved.'), 'info');
        } else {
            window._lastPsFeedbackUid = uid;
            if (triggerRow) triggerRow.style.display = 'block'; // 💡 나쁨 선택 시에만 개선요청 버튼 노출
            if (badBtn)  { badBtn.style.background = '#f5c2bd'; badBtn.style.color = '#b1432f'; badBtn.dataset.active = '1'; }
            if (goodBtn) { goodBtn.style.background = '#e6f6ea'; goodBtn.style.color = '#1f7a3d'; delete goodBtn.dataset.active; }
        }
    };

    // ── 💡 개선 요청 코멘트 입력 모달 (메일분석의 improve-comment-modal과 별도 — id 충돌 방지) ──
    // 💡 [2026-08-24 UX 개선] 다른 팝업들처럼 표준 모달 기능(드래그 이동, 배경 흐림/딤 처리로 뒤 화면
    //    조작 차단, 배경 클릭 시 닫기, 우상단 ✕ 버튼)을 적용 — 메일분석의 improve-comment-modal과
    //    동일한 처리를 적용함(디자인 일관성).
    window.openPsImproveCommentModal = function() {
        let modal = document.getElementById('ps-improve-comment-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'ps-improve-comment-modal';
            // 💡 [2026-08-24] 처음엔 backdrop-filter:blur(3px)를 넣었는데, 개선 요청 코멘트를 쓰려면
            //    뒤에 있는 리포트/분석 결과 내용을 보면서 참고해야 하는데 블러 때문에 안 읽혀서 제거함
            //    (배경 톤만 살짝 남기고 흐림 효과는 뺌 — 뒤 내용이 그대로 읽힘).
            // 💡 [2026-08-24] 배경 클릭 시 닫히던 걸 제거함 — 코멘트를 쓰다가 뒤 리포트를 참고하려고
            //    배경을 클릭했는데 모달이 닫혀버리는 게 불편하다는 피드백. 이제 ✕ 버튼으로만 닫힘.
            modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9250; background:rgba(255,218,185,0.22);';
            modal.innerHTML = `
            <div id="ps-improve-comment-box" onclick="event.stopPropagation()" style="position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:340px; min-height:200px;">
                <div id="ps-improve-comment-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2;">
                    <span>✏️ <span id="ps-improve-comment-title">${window._currentLang === 'en' ? 'What was the problem?' : '어떤 부분이 문제였나요?'}</span></span>
                    <button onclick="event.stopPropagation(); document.getElementById('ps-improve-comment-modal').style.display='none'" title="${window._currentLang === 'en' ? 'Close' : '닫기'}" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
                </div>
                <div style="padding:18px;">
                    <textarea id="ps-improve-comment-input" placeholder="${window._currentLang === 'en' ? 'e.g. Judged the signal as 🔴 even though completion rate is high (optional)' : '예: 완료율이 높은데도 신호등을 🔴로 판단함 (선택 입력)'}"
                        style="width:100%; min-height:80px; font-size:13px; border:1px solid #ced4da; border-radius:6px; padding:8px; box-sizing:border-box; resize:vertical;"></textarea>
                    <div style="display:flex; gap:8px; margin-top:12px;">
                        <button onclick="window.submitPsImproveComment()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="flex:1; padding:9px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">${window._bi('🤖 요청', '🤖 Request')}</button>
                        <button onclick="document.getElementById('ps-improve-comment-modal').style.display='none'" onmouseover="this.style.background='#e9ecef'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='#f8f9fa'; this.style.borderColor='#ccc';" style="flex:1; padding:9px; background:#f8f9fa; color:#555; border:1px solid #ccc; border-radius:6px; font-size:13px; cursor:pointer; transition:background .15s, border-color .15s;">${window._bi('✖ 취소', '✖ Cancel')}</button>
                    </div>
                </div>
            </div>`;
            document.body.appendChild(modal);
            window._makeDraggable('ps-improve-comment-box', 'ps-improve-comment-drag');
            window._bindClickToFront('ps-improve-comment-modal');
        }
        document.getElementById('ps-improve-comment-input').value = '';
        modal.style.display = 'block';
        if (window.bringModalToFront) window.bringModalToFront('ps-improve-comment-modal');
    };

    window.submitPsImproveComment = function() {
        const comment = document.getElementById('ps-improve-comment-input').value.trim();
        document.getElementById('ps-improve-comment-modal').style.display = 'none';

        if (window._lastPsFeedbackUid) {
            const log = JSON.parse(localStorage.getItem(_PSF_KEY) || '[]');
            const it = log.find(function(x) { return x.uid === window._lastPsFeedbackUid; });
            if (it) { it.userComment = comment; localStorage.setItem(_PSF_KEY, JSON.stringify(log)); }
        }
        window.triggerProjectSummaryPromptImprove('instant', comment);
    };

    // 💡 다운스트림 코드가 의존하는 필수 구조(JSON 4개 키) + 데이터 치환용 플레이스홀더가
    //    개선된 프롬프트에도 살아있는지 검사 (메일분석 validatePromptStructure와 동일한 목적)
    window.validateProjectSummaryPromptStructure = function(promptText) {
        const requiredJsonKeys = ['신호등', '총평', '리스크', '액션추천'];
        const requiredPlaceholders = ['${customer}', '${model}', '${pm}', '${totalTasks}', '${countDone}', '${countProgress}', '${countPending}', '${countDelay}', '${delayedList}', '${dueSoonList}', '${recentLogs}'];
        const missing = [];
        requiredJsonKeys.forEach(function(k) {
            if (promptText.indexOf('"' + k + '"') === -1) missing.push('JSON 키: "' + k + '"');
        });
        requiredPlaceholders.forEach(function(p) {
            if (promptText.indexOf(p) === -1) missing.push('플레이스홀더: ' + p);
        });
        return missing; // 빈 배열이면 이상 없음
    };

    window.triggerProjectSummaryPromptImprove = async function(mode, instantComment) {
        const currentPrompt = localStorage.getItem('gantt_project_summary_prompt') || window._defaultProjectSummaryPromptTemplate || '';
        const apiKey = window.getActiveAiKey(); // 💡 선택된 provider(Gemini/Groq/Mistral)에 맞는 키를 정식 헬퍼로 조회
        let casesText = '';
        let targetUids = [];

        if (mode === 'instant') {
            // 즉시 모드: 방금 남긴 피드백 1건만
            const log = JSON.parse(localStorage.getItem(_PSF_KEY) || '[]');
            const fb = window._lastPsFeedbackUid ? log.find(function(x) { return x.uid === window._lastPsFeedbackUid; }) : null;
            const rep = (fb && fb.report) || (window.projectMeta || {}).aiSummaryReport || {};
            targetUids = window._lastPsFeedbackUid ? [window._lastPsFeedbackUid] : [];
            // 💡 이 기능엔 "사용자 수정본"이 없으므로(읽기전용 리포트), AI가 만든 리포트 결과 + 사용자 코멘트만 케이스로 제공
            casesText = `[케이스 1]\n생성된 리포트:\n신호등: ${rep.신호등 || ''}\n총평: ${rep.총평 || ''}\n리스크: ${(rep.리스크 || []).join(' / ') || '(없음)'}\n액션추천: ${(rep.액션추천 || []).join(' / ') || '(없음)'}\n\n사용자 코멘트: ${instantComment || '(없음)'}`;
        } else {
            // 💡 [2026-08-24 신규] 배치 모드 — 지금까지 쌓인 👎 피드백(improved:false) 케이스를 모아
            //    한 번에 개선 요청 (메일분석 프롬프트의 "🤖 일괄개선"과 동일한 개념)
            const log = JSON.parse(localStorage.getItem(_PSF_KEY) || '[]');
            const pending = log.filter(function(x) { return x.rating === 'bad' && !x.improved; }).slice(0, 10);
            targetUids = pending.map(function(x) { return x.uid; });
            if (!pending.length) {
                alert(window._t('⚠️ 개선할 피드백 케이스가 없습니다.\n먼저 리포트 결과에서 👎 버튼을 눌러 케이스를 쌓아주세요.', '⚠️ No feedback cases to improve from.\nPlease click 👎 on a report result first to collect some cases.'));
                return;
            }
            casesText = pending.map(function(fb, i) {
                const rep = fb.report || {};
                return `[케이스 ${i + 1}] (${fb.date ? fb.date.slice(0, 10) : ''})\n신호등: ${rep.신호등 || ''}\n총평: ${rep.총평 || ''}\n리스크: ${(rep.리스크 || []).join(' / ') || '(없음)'}\n액션추천: ${(rep.액션추천 || []).join(' / ') || '(없음)'}\n사용자 코멘트: ${fb.userComment || '(없음)'}`;
            }).join('\n\n---\n\n');
        }

        // 💡 JSON 대신 구분자 방식 — 프롬프트 원문의 줄바꿈/따옴표로 인한 이스케이프 깨짐 방지
        // 💡 이 구조(JSON 키/플레이스홀더)는 다른 코드가 직접 파싱/치환하므로 AI가 절대 바꾸면 안 됨
        const PROTECTED_STRUCTURE_RULE = `\n\n🔒 절대 변경 금지 규칙 (반드시 준수):\n프롬프트 내용을 개선하되, 아래 구조적 요소는 절대 이름/형식을 바꾸지 마세요. 이 값들은 다른 프로그램 코드가 그대로 파싱/치환하고 있어서, 조금이라도 바뀌면 시스템이 깨집니다.\n1. 최종 JSON 응답의 키 이름은 정확히 이 4개만 사용: "신호등","총평","리스크","액션추천" (키 이름 변경/추가/삭제 금지)\n2. "신호등" 값은 반드시 🟢 또는 🟡 또는 🔴 중 하나\n3. 아래 플레이스홀더는 정확히 이 이름 그대로 유지해야 합니다 (삭제/이름변경 금지): \${customer} \${model} \${pm} \${totalTasks} \${countDone} \${countProgress} \${countPending} \${countDelay} \${delayedList} \${dueSoonList} \${recentLogs}\n표현/지시문/설명 등 나머지는 자유롭게 개선해도 됩니다.`;

        const improvePrompt = `당신은 AI 프롬프트 개선 전문가입니다.\n아래는 현재 사용 중인 "AI 프로젝트 요약 리포트" 프롬프트와, 이 프롬프트로 생성했을 때 사용자가 "나쁨"으로 평가한 사례입니다.\n\n=== 현재 프롬프트 ===\n${currentPrompt}\n\n=== 실패 케이스 ===\n${casesText}${PROTECTED_STRUCTURE_RULE}\n\n위 케이스에서 프롬프트의 어떤 부분이 문제인지 분석하고, 개선된 프롬프트 전문을 제안해주세요.\n\n반드시 아래 형식 그대로만 응답하세요. JSON이나 코드블록(\`\`\`)은 절대 사용하지 마세요.\n\n===ANALYSIS===\n(여기에 문제점 분석을 3줄 이내로 작성)\n===PROMPT===\n(여기에 개선된 프롬프트 전문을 기존과 동일한 형식으로 작성)\n===END===`;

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
            const isTruncated = !/===END===/.test(cleaned); // 💡 종료 마커 없으면 잘림 의심

            if (!improvedPrompt) {
                throw new Error(window._t('AI 응답 형식을 해석하지 못했습니다.', 'Could not parse the AI response format.'));
            }
            // 💡 구조 손상 여부 검증 — 다운스트림 코드가 의존하는 필수 요소가 빠졌는지 확인
            const structIssues = window.validateProjectSummaryPromptStructure(improvedPrompt);
            window.showPsImprovePreviewModal(analysis, improvedPrompt, targetUids, currentPrompt, isTruncated, structIssues);
        } catch(e) {
            alert(window._t('❌ AI 개선 요청 실패: ', '❌ AI improvement request failed: ') + (e && e.message ? e.message : e));
        }
    };

    // ── 💡 개선 결과 미리보기 모달 (diff 유틸은 메일분석과 공유, 모달 자체는 별도) ──────────
    window.showPsImprovePreviewModal = function(analysis, improvedPrompt, targetUids, originalPrompt, isTruncated, structIssues) {
        let modal = document.getElementById('ps-improve-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'ps-improve-modal';
            modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9300; pointer-events:none; background:none;';
            modal.innerHTML = `
            <div id="ps-improve-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:88vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:400px; min-height:300px;">
                <div id="ps-improve-drag" style="padding:13px 18px; border-bottom:1px solid #a5c8f0; font-weight:bold; font-size:14px; background:#e7f3ff; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab; color:#1971c2;">
                    <span>🤖 <span id="ps-improve-title">${window._currentLang === 'en' ? 'AI Prompt Improvement Suggestion (Project Summary)' : 'AI 프롬프트 개선 제안 (프로젝트 요약)'}</span></span>
                    <button onclick="document.getElementById('ps-improve-modal').style.display='none'" title="${window._currentLang === 'en' ? 'Close' : '닫기'}" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; line-height:1; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';">✕</button>
                </div>
                <div id="ps-improve-truncate-warning" style="display:none; margin:10px 16px 0; padding:8px 12px; background:#fff3cd; border:1px solid #ffc107; border-radius:6px; font-size:12px; color:#856404;"></div>
                <div id="ps-improve-struct-warning" style="display:none; margin:10px 16px 0; padding:8px 12px; background:#ffe3e3; border:1px solid #e03131; border-radius:6px; font-size:12px; color:#c92a2a;"></div>
                <div style="padding:12px 16px; flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:10px;">
                    <div>
                        <div style="font-size:12px; font-weight:bold; color:#495057; margin-bottom:4px;">🔍 문제점 분석</div>
                        <div id="ps-improve-analysis-text" style="font-size:12px; color:#333; background:#f8f9fb; border:1px solid #e6e9ef; border-radius:6px; padding:10px; white-space:pre-wrap; line-height:1.6;"></div>
                    </div>
                    <div>
                        <div style="font-size:12px; font-weight:bold; color:#495057; margin-bottom:4px;">🔀 변경사항 (원본 대비)
                            <span style="font-weight:normal; color:#999;">(빨강=삭제, 초록=추가)</span>
                        </div>
                        <div id="ps-improve-diff-view" style="max-height:220px; overflow-y:auto; font-size:11.5px; font-family:'Malgun Gothic',monospace; border:1px solid #e6e9ef; border-radius:6px; line-height:1.5; background:#fff;"></div>
                    </div>
                    <div style="flex:1; display:flex; flex-direction:column;">
                        <div style="font-size:12px; font-weight:bold; color:#495057; margin-bottom:4px;">✏️ 개선된 프롬프트 (수정 가능)</div>
                        <textarea id="ps-improve-prompt-textarea" style="flex:1; min-height:200px; font-size:12px; font-family:'Malgun Gothic',monospace; border:1px solid #ced4da; border-radius:6px; padding:10px; resize:vertical; line-height:1.6;"></textarea>
                    </div>
                </div>
                <div style="padding:12px 16px; display:flex; gap:8px; border-top:1px solid #eee;">
                    <button onclick="window.applyImprovedPsPrompt()" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="flex:1; padding:10px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">✅ 채택</button>
                    <button onclick="document.getElementById('ps-improve-modal').style.display='none'" onmouseover="this.style.background='#e9ecef'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='#f8f9fa'; this.style.borderColor='#ccc';" style="flex:1; padding:10px; background:#f8f9fa; color:#555; border:1px solid #ccc; border-radius:6px; font-size:13px; cursor:pointer; transition:background .15s, border-color .15s;">❌ 무시</button>
                </div>
            </div>`;
            document.body.appendChild(modal);
            window._makeDraggable('ps-improve-box', 'ps-improve-drag');
            window._bindClickToFront('ps-improve-modal');
        }

        const warnBar = document.getElementById('ps-improve-truncate-warning');
        warnBar.textContent = '⚠️ AI 응답이 중간에 잘렸을 수 있습니다 (종료 마커 없음). 채택 전 아래 프롬프트 끝부분을 꼭 확인하세요.';
        warnBar.style.display = isTruncated ? 'block' : 'none';

        const structBar = document.getElementById('ps-improve-struct-warning');
        if (structIssues && structIssues.length) {
            structBar.innerHTML = '🚨 다른 코드가 의존하는 필수 요소가 빠진 것 같습니다: <b>' + structIssues.join(', ') + '</b>';
            structBar.style.display = 'block';
        } else {
            structBar.style.display = 'none';
        }

        document.getElementById('ps-improve-diff-view').innerHTML = window.renderPromptDiffHtml(originalPrompt || '', improvedPrompt);
        document.getElementById('ps-improve-analysis-text').textContent = analysis;
        document.getElementById('ps-improve-prompt-textarea').value = improvedPrompt;
        modal._targetUids = targetUids || [];
        modal.style.display = 'block';
        window.bringModalToFront('ps-improve-modal');
    };

    // ── 💡 개선 프롬프트 채택 ───────────────────────────────────────────────
    window.applyImprovedPsPrompt = async function() {
        const text = document.getElementById('ps-improve-prompt-textarea').value.trim();
        if (!text) { alert(window._t('프롬프트가 비어있습니다.', 'The prompt is empty.')); return; }

        // 💡 [2026-08-24 안전장치 추가] 팀 공용 프롬프트를 덮어쓰는 파괴적 액션이라, 수동 편집(✏️ 프롬프트
        //    편집 모달의 "🔒 수정하기")과 동일하게 관리자 비밀번호 인증을 요구함.
        if (!window.verifyAdminPassword(window._t('🔒 개선된 프롬프트를 채택하려면 관리자 비밀번호를 입력하세요.\n(대/소문자 구분 없음)', '🔒 Enter the admin password to adopt the improved prompt.\n(case-insensitive)'))) {
            alert(window._t('❌ 비밀번호 인증 실패. 채택이 취소되었습니다.', '❌ Authentication failed. Adoption cancelled.'));
            return;
        }

        // 버전 증가
        const oldPrompt = localStorage.getItem('gantt_project_summary_prompt') || window._defaultProjectSummaryPromptTemplate || '';
        window._projectSummaryPromptVersion = (window._projectSummaryPromptVersion || 1) + 1;
        localStorage.setItem('gantt_project_summary_prompt_version', String(window._projectSummaryPromptVersion));
        localStorage.setItem('gantt_project_summary_prompt', text);

        // ✅ 변경 이력 저장 (지금까지 AI 개선 채택 시 버전 번호만 올라가고 실제 이력/복원 기능은 빠져 있었음)
        let psLogs = JSON.parse(localStorage.getItem('gantt_project_summary_prompt_logs') || '[]');
        psLogs.push({
            time: new Date().toLocaleString('ko-KR'),
            userName: (window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음') + ' (AI개선 채택 v' + window._projectSummaryPromptVersion + ')',
            oldPrompt: oldPrompt.substring(0, 200) + (oldPrompt.length > 200 ? '...' : ''),
            newPrompt: text.substring(0, 200) + (text.length > 200 ? '...' : '')
        });
        if (psLogs.length > 20) psLogs = psLogs.slice(-20);
        localStorage.setItem('gantt_project_summary_prompt_logs', JSON.stringify(psLogs));
        window.savePsPromptVersionSnapshot(text, 'AI개선 채택 v' + window._projectSummaryPromptVersion);

        // improved: true 마킹
        const modal = document.getElementById('ps-improve-modal');
        const uids = (modal && modal._targetUids) || [];
        if (uids.length) {
            const log = JSON.parse(localStorage.getItem(_PSF_KEY) || '[]');
            uids.forEach(function(uid) {
                const it = log.find(function(x) { return x.uid === uid; });
                if (it) it.improved = true;
            });
            localStorage.setItem(_PSF_KEY, JSON.stringify(log));
        }

        // Drive 저장 (팀 공용 프롬프트 파일에 반영)
        // 💡 [2026-08-24 버그 수정] 드라이브 미연동 상태거나 업로드가 실패하면, 방금 채택한 내용이
        //    로컬에만 남는데 — 이후 드라이브가 연결되면 loadProjectSummaryPromptFromDrive()가 (옛)
        //    드라이브 버전을 그대로 받아와 이 로컬 변경을 조용히 덮어써버리는 문제가 있었음
        //    ("채택했는데 다시 들어오면 저장 안 되어 있음"). "아직 드라이브에 못 올린 변경이 있다"는
        //    표시를 남겨서, 다음 로드 시 덮어쓰는 대신 먼저 이 변경을 드라이브로 올리도록 함.
        if (window.isDriveConnected && window.saveProjectSummaryPromptToDrive) {
            const ok = await window.saveProjectSummaryPromptToDrive(text);
            if (ok) {
                localStorage.removeItem('gantt_project_summary_prompt_pending_push');
                window.showToast(window._t('✅ 개선된 프롬프트가 채택되어 드라이브에 저장되었습니다. (v', '✅ Improved prompt adopted and saved to Drive. (v') + window._projectSummaryPromptVersion + ')', 'success', 4000);
            } else {
                localStorage.setItem('gantt_project_summary_prompt_pending_push', '1');
                alert(window._t('⚠️ 로컬에는 저장됐지만 드라이브 업로드에 실패했습니다. 다음 드라이브 연결 시 자동으로 다시 시도합니다.', '⚠️ Saved locally, but uploading to Drive failed. It will retry automatically on the next Drive connection.'));
            }
        } else {
            localStorage.setItem('gantt_project_summary_prompt_pending_push', '1');
            window.showToast(window._t('✅ 개선된 프롬프트가 채택되었습니다. (v', '✅ Improved prompt adopted. (v') + window._projectSummaryPromptVersion + window._t(')\n(현재 드라이브 미연동 — 다음 연결 시 팀 공용으로 자동 반영됩니다)', ')\n(Drive not connected — will sync to the shared team copy on next connection)'), 'success', 6000);
        }
        modal.style.display = 'none';
    };

    // 💡 [PDF] 리포트 카드만 별도 인쇄영역(#ai-summary-print-area)에 복제해서 window.print() —
    //    Gantt 표 전용 인쇄 규칙(zoom 0.7 등)과 안 섞이도록 별도 영역/모드 클래스 사용
    window.printAiProjectSummary = function() {
        const content = document.getElementById('ai-summary-report-content');
        if (!content) { alert(window._t('먼저 [🔄 다시 생성]으로 리포트를 만들어주세요.', 'Please generate the report first with [🔄 Regenerate].')); return; }
        let printArea = document.getElementById('ai-summary-print-area');
        if (!printArea) { printArea = document.createElement('div'); printArea.id = 'ai-summary-print-area'; document.body.appendChild(printArea); }
        const pm = window.projectMeta || {};
        const title = [pm.고객사, pm.고객모델명].filter(Boolean).join(' > ') || '프로젝트';
        printArea.innerHTML = `<div style="padding:10px; font-family:'맑은 고딕',sans-serif; color:#333;">
            <h2 style="margin:0 0 4px; color:#2c5f8a;">🤖 AI 요약 — ${escapeHtml(title)}</h2>
            <div>${content.innerHTML}</div>
        </div>`;
        // 🐛 [2026-11-11] @media print 규칙은 "인쇄될 내용"에만 적용돼 미리보기 대화상자 뒤
        //    흐려진 실제 화면(screen 렌더링)엔 안 먹는다 — 모달을 열어 둔 채 인쇄하면 그 뒤
        //    흐린 배경에 모달이 그대로(화면 상태 그대로) 겹쳐 보인다. 인쇄 동안만 모달 자체를
        //    숨기고(_clearPrintingModeClasses에서 되돌림) 흐린 배경엔 원래 Gantt 화면만 보이게 한다.
        const modal = document.getElementById('ai-summary-modal');
        if (modal && modal.style.display !== 'none') {
            modal.dataset.hiddenForPrint = '1';
            modal.style.display = 'none';
        }
        document.body.classList.add('ai-summary-printing-mode');
        window.print();
    };

    // 💡 [PPT] 신호등/총평/통계/리스크/액션추천을 2슬라이드짜리 PowerPoint로 — Weekly Report PPT 내보내기와
    //    동일 라이브러리(PptxGenJS, 이미 로드돼 있음) 재사용, 색상/여백은 이 리포트 전용으로 단순화
    window.exportAiProjectSummaryPPT = function() {
        if (typeof PptxGenJS === 'undefined') { alert(window._t('PPT 라이브러리 로드에 실패했습니다. 새로고침 후 다시 시도해주세요.', 'Failed to load the PPT library. Please refresh and try again.')); return; }
        const r = (window.projectMeta || {}).aiSummaryReport;
        if (!r) { alert(window._t('먼저 [🔄 다시 생성]으로 리포트를 만들어주세요.', 'Please generate the report first with [🔄 Regenerate].')); return; }
        const d = r.dataSnapshot || { counts: {}, project: {} };
        const pm = window.projectMeta || {};
        const title = [pm.고객사, pm.고객모델명].filter(Boolean).join(' > ') || '프로젝트';

        const pptx = new PptxGenJS();
        pptx.defineLayout({ name: 'WIDE', width: 13.33, height: 7.5 });
        pptx.layout = 'WIDE';
        const SKY = '2C5F8A';

        const slide = pptx.addSlide();
        slide.addText(`🤖 AI 요약 — ${title}`, { x: 0.4, y: 0.3, w: 12.5, h: 0.6, fontSize: 22, bold: true, color: SKY });
        slide.addText(`${r.신호등 || ''}  ${r.총평 || ''}`, { x: 0.4, y: 1.0, w: 12.5, h: 0.6, fontSize: 16, bold: true, color: '333333' });

        // 📊 [2026-11-08 사용자 지시] 간트 상태 관리가 느슨해 완료/진행/대기/지연 숫자는 믿을 수 없다 —
        //    `PERIOD_SUMMARY.showCounts`(js/62, 데이터)가 false 면 PPT 에서도 그 네 칸을 그리지 않는다(화면과 같은 스위치).
        const statLabels = (window.PERIOD_SUMMARY && window.PERIOD_SUMMARY.showCounts === false) ? [] : ['완료', '진행', '대기', '지연'];
        const statColors = ['2F9E44', '1971C2', 'B85C00', 'E03131'];
        statLabels.forEach(function(label, i) {
            slide.addShape(pptx.ShapeType.roundRect, { x: 0.4 + i * 3.1, y: 1.8, w: 2.9, h: 1.0, fill: { color: 'F5F5F5' }, line: { color: 'DDDDDD', width: 0.5 } });
            slide.addText(String((d.counts && d.counts[label]) || 0), { x: 0.4 + i * 3.1, y: 1.85, w: 2.9, h: 0.55, align: 'center', fontSize: 24, bold: true, color: statColors[i] });
            slide.addText(label, { x: 0.4 + i * 3.1, y: 2.4, w: 2.9, h: 0.35, align: 'center', fontSize: 12, color: '666666' });
        });

        slide.addText('⚠️ 주요 리스크', { x: 0.4, y: 3.1, w: 6.0, h: 0.4, fontSize: 14, bold: true, color: SKY });
        slide.addText((r.리스크 && r.리스크.length ? r.리스크 : ['특별한 리스크 없음']).map(function(x) { return { text: x, options: { bullet: true, breakLine: true, fontSize: 11 } }; }),
            { x: 0.4, y: 3.5, w: 6.0, h: 3.3, valign: 'top' });

        slide.addText('✅ 담당자별 액션 추천', { x: 6.9, y: 3.1, w: 6.0, h: 0.4, fontSize: 14, bold: true, color: SKY });
        slide.addText((r.액션추천 && r.액션추천.length ? r.액션추천 : ['추천 액션 없음']).map(function(x) { return { text: x, options: { bullet: true, breakLine: true, fontSize: 11 } }; }),
            { x: 6.9, y: 3.5, w: 6.0, h: 3.3, valign: 'top' });

        const fileBase = 'AI프로젝트요약_' + title.replace(/[\\\/:*?"<>|]/g, '');
        pptx.writeFile({ fileName: `${fileBase}.pptx` });
    };

    // ═══════════════════════════════════════════════════════════
    // 💡 [2026-08-26 신규] 💬 Gantt AI 문답 — "AI 프로젝트 요약"이 지연/임박 업무만 정해진 형식으로
    //    보여주는 것과 달리, 여기서는 사용자가 이 프로젝트의 Gantt 데이터에 대해 자유로운 형식으로
    //    무엇이든 물어보고 AI가 실제 업무 목록 데이터를 근거로 답변한다. 대화는 채팅 형태로 이어지며,
    //    AI 프로젝트 요약과 동일한 백엔드 호출(window.callAiBackend/getActiveAiKey)을 그대로 재사용.
    //    GAS 백엔드가 단일 prompt 문자열만 받으므로, 매 턴마다 [업무 목록 + 지금까지의 대화 + 새 질문]을
    //    하나의 프롬프트로 합쳐서 보낸다(멀티턴을 흉내). 메모리 상태는 window._ganttQaHistory 하나.
    //    💾 [2026-11-13] 현재 프로젝트 대화는 localStorage(`gantt_qa_history_v1`)에 저장돼 새로고침해도
    //    남는다(_ganttQaPersistHistory/_ganttQaRestoreHistory, js/04g 하단) — "다른 프로젝트" 질문
    //    대상으로 물어본 대화는 예전처럼 휘발.
    // ═══════════════════════════════════════════════════════════
    window._ganttQaHistory = [];
    // 💡 [2026-09-01 신규] "📤 메일 작성/발송" 기능이 [[MAIL_DRAFT]]로 만든, 아직 발송 확정 전인
    //    초안 1건(이름→이메일까지 resolve된 구조화 데이터) — 발송/취소/새 초안 생성 시 교체·소진됨.
    window._ganttQaPendingMailDraft = null;
    // 💡 [2026-09-01 신규] "📢 공지 등록"/"📌 알람 세부 설정" 기능도 메일 초안과 동일한 2단계
    //    (초안 → 사람 확인) 왕복 구조를 쓴다 — 각각 아직 확정 전인 초안 1건만 보관.
    window._ganttQaPendingNoticeDraft = null;
    window._ganttQaPendingAlarmDraft = null;
    // 💡 [2026-09-07 신규] "다른 프로젝트를 직접 골라서 물어보기" — AI가 질문을 보고 스스로
    //    [[ACTION:LOAD_PROJECT:번호]]를 요청하는 자동 경로(아래 🌐 다른 프로젝트 조회)와 별개로,
    //    사람이 드롭다운으로 미리 프로젝트를 지정해두는 수동 경로. null이면 "현재 프로젝트" 기준.
    //    { drive_file_id, file_name, label } — sendGanttQaMessage가 이 값을 보고 해당 프로젝트
    //    데이터를 먼저 가져와(_aiFetchManualTargetContext) 왕복 없이 첫 호출에 바로 실어 보낸다.
    window._ganttQaTargetProject = null;
    // 💡 [2026-09-07 신규] "다른 프로젝트에 대한 실행 요청" — AI가 [[ACTION:OPEN_PROJECT_TO_EDIT:번호]]로
    //    응답하면(다른 프로젝트엔 #G번호가 없어 즉시실행 태그를 못 쓰므로), 메일/공지/알람 초안과 동일한
    //    "① 초안 제시 → ② 사람이 버튼으로 확인" 2단계로 처리한다 — 화면 전체가 그 프로젝트로 바뀌는
    //    큰 동작(executeLoadFile로 새 탭 오픈)이라 자동 실행하지 않고 반드시 확인을 거친다.
    //    { entry: {drive_file_id,file_name,label}, question: 원래 질문, id } — 확인/취소 시 소진됨.
    window._ganttQaPendingOpenExecDraft = null;

    // 💡 [2026-08-29 신규 — 버그 수정] "다른 프로젝트로 이동해서 물어보면 응답이 없다(⏳가 멈추지 않음).
    //    내용을 지우고 다시 물으면 답한다"는 제보 — 프로젝트를 전환한 직후엔 구글 드라이브 토큰이 막
    //    갱신 중이거나 네트워크가 일시적으로 불안정한 경우가 있는데, fetch 자체엔 타임아웃이 없어서
    //    (아래 Elec Parts 라이브러리 조회, callAiBackend의 GAS 호출 등) 요청이 "실패"도 "성공"도 아닌
    //    채로 영원히 멈춰버릴 수 있다 — try/catch로는 못 잡는다(예외가 안 나고 그냥 응답이 안 오는 것).
    //    그러면 "⏳ 답변 생성 중..." 표시가 영원히 안 바뀌어 사용자 눈엔 "응답 없음"으로 보인다.
    //    지정 시간 안에 안 끝나면 강제로 실패 처리(reject)하는 범용 타임아웃 래퍼를 만들어서, 오래 걸리는
    //    비동기 호출들을 감싸 "무한 대기"를 "명확한 오류 메시지"로 바꾼다(사용자가 재시도할 수 있게).
    // 🚦 [2026-12-22] SAP 요청은 백엔드가 들어온 순서대로 줄 세워 하나씩 돌린다(kortek_backend.py 🚦) —
    //    앞에 다른 SAP 작업이 있으면 제 차례까지 기다리므로, 그동안은 시간 초과로 끊지 않는다
    //    (끊어도 백엔드는 나중에 그 작업을 그대로 돌려서, 화면엔 "실패" 인데 SAP 엔 생기는 일이 된다).
    //    백엔드는 줄 대기 최대 20분 + 작업 제한 시간 안에 반드시 답하므로 여기 상한은 25분.
    (function () {
        const of = window.fetch;
        if (typeof of !== 'function' || of._sapCount) return;
        window._sapInflight = 0;
        const RE = /127\.0\.0\.1:5000\/sap-(?!cancel|queue)/;
        const wrapped = function (input) {
            const url = typeof input === 'string' ? input : (input && input.url) || '';
            const p = of.apply(this, arguments);
            if (!RE.test(url)) return p;
            window._sapInflight++;
            const done = function () { window._sapInflight = Math.max(0, window._sapInflight - 1); };
            p.then(done, done);
            p._sapReq = true;
            // 바깥 래퍼(js/30·57·85)가 새 promise 로 감싸면 위 표시가 사라진다 — 같은 순간(동기)에
            // 만들어지는 _withTimeout 이 알아보도록 이번 틱 동안만 켜 둔다
            window._sapSyncMark = true;
            Promise.resolve().then(function () { window._sapSyncMark = false; });
            return p;
        };
        wrapped._sapCount = true;
        window.fetch = wrapped;
    })();
    window._withTimeout = function(promise, ms, timeoutMessage) {
        return new Promise(function(resolve, reject) {
            const t0 = Date.now(), isSap = !!((promise && promise._sapReq) || window._sapSyncMark);
            let timer;
            const arm = function () {
                timer = setTimeout(function() {
                    if (isSap && window._sapInflight > 1 && Date.now() - t0 < 25 * 60000) { arm(); return; }
                    reject(new Error(timeoutMessage || `요청이 ${Math.round(ms / 1000)}초 안에 끝나지 않았습니다. 네트워크 상태를 확인하고 다시 시도해주세요.`));
                }, ms);
            };
            arm();
            promise.then(function(v) { clearTimeout(timer); resolve(v); }, function(e) { clearTimeout(timer); reject(e); });
        });
    };

    // 💡 Gantt 원본 전체를 보내면 너무 크므로, 업무 1건당 한 줄로 압축해서 최대 MAX_TASKS건까지만 포함
    window._buildGanttQaContext = async function() {
        // 🐛 [2026-08-30 버그 수정] 위 _buildProjectSummaryData와 동일한 원인 — Summary 탭 입력값은
        // collectTabData()를 거쳐야 window.projectMeta/window.tabData.summary에 반영되는데, AI 문답도
        // 이걸 안 부르고 있어서 "정보를 고쳤는데도 AI가 예전 정보로 답한다"는 문제가 있었다.
        if (window.collectTabData) window.collectTabData();
        const pm = window.projectMeta || {};
        // 💡 [2026-08-28 신규] "이 업무 알람 걸어줘" 같은 실행 요청을 처리하려면 AI가 각 업무를 어느
        //    globalData 인덱스로 다시 가리켜야 하는지 알아야 한다 — filter로 빠지는 행이 있어 slice
        //    순서만으론 원래 인덱스를 복원할 수 없으므로, filter 전에 원래 인덱스(idx)를 먼저 붙여둔다.
        const rows = (typeof globalData !== 'undefined' && globalData)
            ? globalData.map(function(r, i) { return { row: r, idx: i }; }).slice(1).filter(function(x) { return x.row && x.row._level !== undefined; })
            : [];
        // 🐛 [2026-09-08 버그수정] "No." 칸은 WBS 접기/필터에 따라 화면에 보이는 순서대로 매번 다시
        //    매겨지는 "표시용" 번호라서(applyFilters의 visibleCount), AI가 답변/태그에 쓰는 실제
        //    globalData 인덱스(#G숫자, 위 idx)와 값이 다를 수 있다 — 사용자는 화면의 "No."를 보고
        //    "42번 행으로 이동해줘"라고 말하는데, AI는 자기 번호 체계(#G)로 실행해서 엉뚱한 행이
        //    움직이는 버그가 있었다. DOM에 이미 계산되어 있는 "표시 No."를 그대로 읽어와 각 업무 줄에
        //    "(표시No.X)"로 같이 보여주고, 아래 프롬프트 규칙에서 AI가 이 값을 우선 참고하게 한다
        //    (실제 실행은 여전히 #G의 진짜 인덱스로 하므로 태그 파싱/실행 코드는 전혀 안 건드림).
        const visibleNoMap = (function() {
            const map = {};
            const tbody = document.getElementById('table-body');
            if (!tbody) return map;
            const trs = tbody.getElementsByTagName('tr');
            for (let i = 0; i < trs.length; i++) {
                const tr = trs[i];
                if (tr.style.display === 'none') continue; // 필터/WBS접힘으로 숨겨진 행은 "표시 No." 자체가 없음
                const realIdx = parseInt(tr.dataset.rowIndex, 10);
                if (isNaN(realIdx)) continue;
                // ⚡ [2026-11-05] 화면 밖 행은 **칸이 아직 없는 자리표시**라 번호 span 도 없다
                //    (스크롤 가상화, js/04j) → applyFilters 가 tr 에 적어 둔 data-vno 를 먼저 본다.
                let visibleNo = parseInt(tr.dataset.vno, 10);
                if (isNaN(visibleNo)) {
                    const span = tr.querySelector('.no-td .row-num-span');
                    visibleNo = span && span.textContent ? parseInt(span.textContent, 10) : NaN;
                }
                if (!isNaN(visibleNo)) map[realIdx] = visibleNo;
            }
            return map;
        })();
        const koMap = (typeof LANG !== 'undefined' && LANG.ko && LANG.ko.statusMap) ? LANG.ko.statusMap : {};

        const normStatus = function(raw) {
            const s = (raw || '').toString().trim();
            if (!s) return '(미지정)';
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

        // 💡 [버그 수정] "오늘 업무 정리해줘"/"이번주 마감" 같은 상대 날짜 질문에 AI가 답하려면 "오늘이
        //    몇 일인지"를 알아야 하는데, 지금까지 프롬프트 어디에도 실제 날짜를 문자로 넣어주지 않았음
        //    (지연/D-day 계산에 today 변수는 썼지만 AI에게 보여주진 않았음) — AI 입장에선 "오늘"이 뭔지
        //    알 방법이 없으니, "추측하지 말라"는 지시를 충실히 따라 매번 "데이터에서 확인되지 않습니다"로
        //    답한 것. 오늘 날짜/요일을 프롬프트에 명시해서 상대 날짜 추론이 가능하도록 함.
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const _weekdayKo = ['일', '월', '화', '수', '목', '금', '토'][today.getDay()];
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')} (${_weekdayKo}요일)`;
        // 💡 [2026-09-07] 하드코딩 300 → 사용자 설정(⚙️ AI 분석 설정 → 📉 요청 크기 제한)으로 뺌 —
        //    Groq 무료 등급처럼 요청 1건의 토큰 한도가 낮은 제공사에서 "Request too large" 실패가
        //    나면 이 값을 줄여서 대응할 수 있게 함.
        const MAX_TASKS = window.getAiQaMaxTasks ? window.getAiQaMaxTasks() : 300; // 프롬프트 크기 보호 — 이보다 많으면 뒤는 생략하고 건수만 알림
        const lines = [];
        rows.slice(0, MAX_TASKS).forEach(function(x) {
            const row = x.row;
            const label = taskLabel(row) || '(제목없음)';
            const status = normStatus(colIdx.status !== -1 ? row[colIdx.status] : '');
            const assignee = (colIdx.assignee !== -1 && row[colIdx.assignee]) ? row[colIdx.assignee] : '미지정';
            const start = (colIdx.start !== -1 && row[colIdx.start]) ? row[colIdx.start] : '';
            const plan = (colIdx.plan !== -1 && row[colIdx.plan]) ? row[colIdx.plan] : (row._calcPlanTs ? formatTsToYMD(row._calcPlanTs) : '');
            // 💡 [버그 수정] 120자로 너무 짧게 잘라서, "요약해줘" 질문에 AI가 실제 내용(무슨 이슈인지)을
            //    읽고 종합할 재료가 부족해 이름/날짜/상태만 재나열하는 결과로 이어졌음 — 특히 메일 자동
            //    등록 업무(＊AI📧)는 상세내용에 실제 이슈 내용이 들어있는데 이게 대부분 잘려나갔었음.
            //    고정값 대신 [🤖 AI 도구 > ⚙️ 설정]에서 사용자가 정한 길이(기본 500자)를 씀.
            const _qaMaxLen = window.getAiContentMaxLen ? window.getAiContentMaxLen() : 500;
            const content = (colIdx.content !== -1 && row[colIdx.content]) ? String(row[colIdx.content]).replace(/\s+/g, ' ').trim().slice(0, _qaMaxLen) : '';
            const answer = (colIdx.answer !== -1 && row[colIdx.answer]) ? String(row[colIdx.answer]).replace(/\s+/g, ' ').trim().slice(0, _qaMaxLen) : '';

            let dueTag = '';
            if (status !== '완료' && plan) {
                const pd = new Date(plan);
                if (!isNaN(pd)) {
                    pd.setHours(0, 0, 0, 0);
                    const diff = Math.round((pd - today) / 86400000);
                    if (diff < 0) dueTag = ` [지연 ${-diff}일]`;
                    else if (diff <= 7) dueTag = ` [D-${diff}]`;
                }
            }
            const alarmTag = row._알림 ? ' [알람ON]' : '';
            // 💡 [2026-08-28 신규] "원문 메일도 봐줘" 질문에 AI가 답하려면 이 업무에 원본 이메일이
            //    저장돼 있는지부터 알아야 한다 — 전문을 매번 다 넣으면(업무당 최대 수천 자) 프롬프트가
            //    폭발하므로, 목록에는 있음/없음 표시만 두고 실제 전문은 AI가 [[ACTION:VIEW_MAIL:번호]]
            //    태그로 "요청"할 때만 별도 조회해서 후속 프롬프트에 끼워넣는다(아래 _buildGanttQaPrompt/
            //    sendGanttQaMessage 참고, SET_ALARM 태그와 같은 패턴).
            const mailTag = row._mailRaw ? ' [원문有]' : '';
            // 💡 [2026-08-28 신규] "시작:2026-08-26 | 계획:2026-08-27"처럼 풀어쓰던 것을 "기간:8/26~8/27"
            //    형태로 압축(window._fmtDateRangeShort) — AI가 답변에 옮겨 적을 때도 이 짧은 표기를
            //    그대로 쓰도록 프롬프트 지시문에서 유도한다(아래 _buildGanttQaPrompt 참고).
            const dateRange = window._fmtDateRangeShort(start, plan) || '-';
            // 💡 [2026-08-28 신규] "담당자/발신인/수신인 기준으로 검색해줘"에 답 못하던 문제 수정 —
            //    window._extractMailSenderReceiver 참고.
            const mailPeople = window._extractMailSenderReceiver(colIdx.content !== -1 ? row[colIdx.content] : '');
            const visibleNoTag = visibleNoMap[x.idx] !== undefined ? ` (표시No.${visibleNoMap[x.idx]})` : '';
            let line = `- #G${x.idx}${visibleNoTag} Lv${row._level} "${label}" | 담당:${assignee} | 상태:${status}${dueTag}${alarmTag}${mailTag} | 기간:${dateRange}`;
            if (mailPeople.sender) line += ` | 발신:${mailPeople.sender}`;
            if (mailPeople.receiver) line += ` | 수신:${mailPeople.receiver}`;
            if (content) line += ` | 내용:${content}`;
            if (answer) line += ` | 대응:${answer}`;
            lines.push(line);
        });
        const omittedNote = rows.length > MAX_TASKS ? `\n...(그 외 ${rows.length - MAX_TASKS}건은 용량 제한으로 생략됨)` : '';

        const recentLogs = (window.changeLogs || []).slice(-20).reverse().map(function(l) {
            return `${l.time} ${l.userName} — ${l.rowName}/${l.colName}: ${l.oldVal} → ${l.newVal}`;
        });

        // 💡 [버그 수정] 처음엔 Gantt 업무 목록만 컨텍스트로 넣었는데, "Summary" 탭에 있는 프로젝트 개요/
        //    담당자/주요 자재 등을 물어보면 이 데이터가 아예 없어서 AI가 무조건 "데이터에서 확인되지
        //    않습니다"라고 답하는 문제가 있었음 — "프로젝트 JSON 파일 전체"를 보고 답하길 기대하는
        //    사용자 기대와 어긋남. Summary 탭 개요/멤버/주요자재도 함께 포함시킴.
        const td = window.tabData || {};
        const sd = td.summary || {};
        const overviewLines = [];
        if (sd.purpose) overviewLines.push(`적용 목적: ${sd.purpose}`);
        if (sd.volume) overviewLines.push(`연간 수요량: ${sd.volume}`);
        if (sd.mpDate) overviewLines.push(`목표 양산 일정: ${sd.mpDate}`);
        if (sd.background) overviewLines.push(`추진 배경 및 의의: ${sd.background}`);
        if (sd.devDays) overviewLines.push(`개발기간(일): ${sd.devDays}`);
        if (pm.프로젝트코드) overviewLines.push(`프로젝트 코드: ${pm.프로젝트코드}`);
        if (pm.프로젝트명) overviewLines.push(`프로젝트 명칭: ${pm.프로젝트명}`);
        if (pm.인치) overviewLines.push(`인치: ${pm.인치}`);

        const memberLabels = pm.memberLabels || {};
        const memberFieldDefs = [
            ['프로젝트담당자', 'PM'], ['기구담당자', '기구'], ['HW담당자', 'HW'], ['FW담당자', 'FW'],
            ['TSP담당자', 'TSP'], ['LCM담당자', 'LCM'], ['Slimming담당자', 'Slimming'],
            ['Cutting담당자', 'Cutting'], ['Module담당자', 'Module'], ['Tooling담당자', 'Tooling']
        ];
        const memberLines = memberFieldDefs
            .filter(function(f) { return pm[f[0]]; })
            .map(function(f) { return `${memberLabels[f[0]] || f[1]}: ${pm[f[0]]}`; });
        (td.projectMembers3 || []).forEach(function(m) {
            if (m && (m.name || m.role)) memberLines.push(`${m.role || '멤버'}: ${m.name || ''}`);
        });

        // 💡 [2026-08-30 신규] 주요자재도 #MT숫자로 인용 가능하게 — 화면(#sum-materials-rows-a/b)의
        // <tr>에는 위치기반 data-idx만 있고 고유 id가 없어서, CS/MC와 동일하게 category+ktkPn+description
        // 값 대조로 찾는다(_aiJumpToMtRow 참고).
        // 💡 [2026-10-15] 자재가 모델별로 나뉘어 projectMaterials는 전 모델 합본(_modelIdx 포함) —
        //    어느 모델 자재인지 알 수 있게 모델 라벨을 함께 적는다.
        window._aiMtRefMap = [];
        const _mdlName = function(mi) {
            const m = (td.projectModels || [])[mi];
            if (!m) return '';
            return '[' + (m.unitId || ('모델#' + (mi + 1))) + (m.고객모델명 ? ' ' + m.고객모델명 : '') + '] ';
        };
        const materialLines = (td.projectMaterials || [])
            .filter(function(m) { return m && (m.category || m.ktkPn || m.description); })
            .map(function(m, i) {
                window._aiMtRefMap[i] = { category: m.category || '', ktkPn: m.ktkPn || '', description: m.description || '', modelIdx: m._modelIdx || 0 };
                return `- #MT${i} ${_mdlName(m._modelIdx || 0)}${m.category || '(구분없음)'} | PN:${m.ktkPn || '-'} | ${m.description || '-'}` + (m.cost ? ` | Cost:${m.cost}` : '') + (m.useForAnalysis ? ' [분석용]' : '');
            });

        // 💡 [2026-08-27 추가] Brief SPEC / M.C Table / Elec Parts / Address 탭도 물어볼 수 있도록 포함
        //    (용량 보호를 위해 각각 최대 개수 제한 — 이 탭들은 보통 업무 목록보다 훨씬 적음)
        const MAX_TABLE_ROWS = 100;
        // 💡 [2026-08-30 신규 → 같은 날 재작성] Gantt 업무의 "#G숫자" 인용과 같은 방식으로, Customer
        // SPEC/M.C Table 행도 클릭하면 해당 탭으로 이동해 그 행을 찾아 하이라이트할 수 있도록
        // "#CS숫자"/"#MC숫자" 번호를 붙인다. 표별로 접두사를 다르게 둬서(#G/#CS/#MC) 같은 숫자가 서로
        // 다른 표를 가리켜 혼동되는 일이 없게 한다.
        // 🐛 [2026-08-30 버그 수정] 처음엔 이 번호를 tabData 원본 배열을 별도 기준으로 필터링해서
        // 0부터 새로 매겼는데, 그 필터 기준이 화면의 "No." 열 번호를 매기는 기준(빈 행 자동 숨김,
        // bmSetupAllRows)과 정확히 같지 않아서 "AI가 말한 번호가 실제 표에서 보이는 번호와 다르다"는
        // 문제가 있었다. 이제는 화면에 실제 렌더링된 <tr>을 그대로 순회해서 "No." 칸(.bm-no)에 찍힌
        // 값을 번호로 그대로 쓰므로, 사용자가 표에서 보는 번호와 AI가 인용하는 번호가 항상 똑같다
        // (숨겨진 행은 "No."가 안 매겨지므로 그대로 건너뜀 — _aiJumpToCsRow/_aiJumpToMcRow도 이제
        // 내용 대조 대신 이 "No." 값으로 직접 찾는다).
        window._aiCsRefMap = [];
        const briefSpecLines = [];
        let briefSpecOmittedCount = 0;
        // 🧩 [2026-10-21] 값 열이 Model A/B/C 셋에서 제품구분자 하나로 줄었다(js/43) — 지금 모델 이름으로 적는다.
        const _bsUnitName = (window.bsActiveUnit && window.bsActiveUnit()) || '값';
        document.querySelectorAll('#briefspec-body tr').forEach(function(tr) {
            if (tr.style.display === 'none') return;
            const noEl = tr.querySelector('.bm-no');
            const no = noEl ? parseInt(noEl.textContent, 10) : NaN;
            if (!no) return;
            if (briefSpecLines.length >= MAX_TABLE_ROWS) { briefSpecOmittedCount++; return; }
            const g = function(f) { const el = tr.querySelector('input[data-field="' + f + '"]'); return el ? el.value : ''; };
            const type = g('type'), sub = g('sub'), modelA = g('modelA'), note = g('note');
            window._aiCsRefMap[no] = true;
            briefSpecLines.push(`- #CS${no} [${type || '-'}${sub ? '/' + sub : ''}] ${_bsUnitName}:${modelA || '-'}` + (note ? ` | 비고:${note}` : ''));
        });
        const briefSpecOmitted = briefSpecOmittedCount ? `\n...(그 외 ${briefSpecOmittedCount}건 생략됨)` : '';

        window._aiMcRefMap = [];
        const mcCurRev = td.mcActiveRevision || 'R1';
        const mcCurUnit = window.mcActiveUnit || '';
        const mcLines = [];
        let mcOmittedCount = 0;
        document.querySelectorAll('#mctable-body tr').forEach(function(tr) {
            if (tr.style.display === 'none') return;
            const noEl = tr.querySelector('.bm-no');
            const no = noEl ? parseInt(noEl.textContent, 10) : NaN;
            if (!no) return; // TYPE 소계/합계 등 요약행은 .bm-no가 없어서 자동으로 제외됨
            if (mcLines.length >= MAX_TABLE_ROWS) { mcOmittedCount++; return; }
            const g = function(f) { const el = tr.querySelector('input[data-field="' + f + '"]'); return el ? el.value : ''; };
            const type = g('type'), item = g('item'), group = g('group'), pn = g('pn'), spec = g('spec'), note = g('note');
            window._aiMcRefMap[no] = { unit: mcCurUnit, rev: mcCurRev };
            mcLines.push(`- #MC${no} [${type || '-'}] ${item || '-'} (${group || '-'}) PN:${pn || '-'} SPEC:${spec || '-'}`
                + ` | Proto:${g('protoCost') || '-'}/${g('protoNre') || '-'} ProtoB:${g('protoBCost') || '-'}/${g('protoBNre') || '-'} MP:${g('mpCost') || '-'}/${g('mpNre') || '-'}`
                + (note ? ` | 비고:${note}` : ''));
        });
        const mcOmitted = mcOmittedCount ? `\n...(그 외 ${mcOmittedCount}건 생략됨, 현재 리비전:${mcCurRev})` : '';

        // 💡 [2026-08-29 신규] "AI 문답에서 SPEC 물어보면 Elec Parts에서 찾아서 답해야 하는데, Brief SPEC
        //    (고객 제안용 모델 비교, 지금은 Customer SPEC으로 개명)만 참조해서 헷갈린다"는 지적 — 원인은
        //    지금까지 여기서 선택된 모델 "이름"과 메모만 넣어주고, 실제 부품 스펙(전압/전류/커넥터/브랜드
        //    등 key-value)은 하나도 안 넣어주고 있었던 것. 공용 라이브러리(_epLibCache, 없으면
        //    loadElecPartLibrary로 로드)에서 선택된 모델의 실제 스펙 필드를 찾아 같이 넣어준다.
        //    [Customer SPEC](고객에게 제안하는 완제품 모델 비교)과 [Elec Parts SPEC](실제 쓰는 전자부품/
        //    원자재의 상세 스펙)을 프롬프트에서 확실히 분리해서, AI가 "SPEC 질문"을 받았을 때 어느 쪽을
        //    찾아야 하는지 헷갈리지 않게 한다(아래 프롬프트 본문의 안내 문구 참고).
        const elecCompare = td.elecCompare || {};
        const elecTypeLabels = { convbd: 'CONVERTER', adbd: 'AD BOARD', touchctrl: 'TOUCH CTRL' };
        const elecLinesArr = [];
        // 💡 [2026-08-30 신규] Elec Parts도 #EP숫자로 인용 가능하게 — 단, 이 표는 모델이 "행"이 아니라
        // "열"이라(스펙 항목이 행, 비교 모델이 열) Gantt/CS/MC처럼 tr 하나를 통째로 찾는 게 아니라
        // type+model로 해당 열(column)의 <th>와 그 아래 칸들을 찾아 반짝여준다(_aiJumpToEpRow 참고).
        window._aiEpRefMap = [];
        const pc = td.panelCompare || {};

        // 🐛 [2026-09-08 버그수정] "AD BD 정보 알려줘" 같은 질문이 거의 1분씩 걸리던 문제의 주요
        //    원인 — 아래에서 조회하는 CONVERTER/AD BOARD/PANEL 부품 라이브러리(각각 Drive에서
        //    "폴더 찾기 → 파일 찾기 → 파일 다운로드"로 이어지는 별도 왕복)와, 그 아래 "다른 프로젝트
        //    목록"(_msLoadProjectIndex) 조회를 전부 하나씩 순서대로(하나가 끝나야 다음 시작) 기다리고
        //    있었다. 이 세션에서 처음 묻는 질문이라 전부 캐시가 비어있으면, 최대 네 번의 조회 사슬을
        //    전부 순서대로 기다려야 했던 것 — 서로 전혀 의존관계가 없는 조회들이므로 Promise.all로
        //    동시에 실행해서, 전체 대기 시간을 "합"이 아니라 "가장 느린 조회 하나" 수준으로 줄인다.
        //    (질문 내용과 무관하게 선택된 모델이 있는 라이브러리는 항상 다 가져온다 — "AD BD만 물었으니
        //    CONVERTER는 건너뛰자" 같은 최적화는 어떤 질문에도 필요한 데이터를 안정적으로 쓸 수 있어야
        //    하는 이 컨텍스트 빌더의 목적과 안 맞아 하지 않음. 이미 캐시된 것은 재조회하지 않음.)
        window._epLibCache = window._epLibCache || {};
        const typesToFetch = Object.keys(elecTypeLabels).filter(function(type) {
            const ec = elecCompare[type];
            return ec && ec.selectedModels && ec.selectedModels.length && !window._epLibCache[type];
        });
        const needsPanel = !!(pc.selectedModels && pc.selectedModels.length && window.loadPanelLibrary && window.findPanelInLibrary && !window._epLibCache.panel);
        let otherProjectsRaw = [];
        // 🐛 [2026-10-07 버그 수정] catch에서 window._epLibCache[type]에 직접 빈 값을 박아넣던 것을
        //    제거 — loadElecPartLibrary/loadPanelLibrary가 이제 자체적으로 _epLibCache를 캐싱하는데
        //    (성공했을 때만 채움), 여기서 실패 시 빈 값을 먼저 써버리면 다음부터 영영 재시도를 안 하고
        //    그 세션 내내 "데이터 없음"으로 고정되는 사고가 생긴다(8초 타임아웃 한 번만 걸려도 발생).
        //    실패해도 캐시는 그대로 비워두고(=다음 호출에서 재시도), 이번 한 번의 렌더링에서만 빈
        //    값으로 취급한다(아래 lib 참조부에서 || {items:[]} 폴백).
        await Promise.all(
            typesToFetch.map(function(type) {
                return window._withTimeout(window.loadElecPartLibrary(type), 8000, '전기부품 라이브러리 조회 시간 초과')
                    .catch(function() { /* 캐시에 빈 값을 쓰지 않음 — 다음 호출에서 다시 시도되게 둠 */ });
            }).concat(needsPanel ? [
                window._withTimeout(window.loadPanelLibrary(), 8000, '패널 라이브러리 조회 시간 초과')
                    .catch(function() { /* 캐시에 빈 값을 쓰지 않음 — 다음 호출에서 다시 시도되게 둠 */ })
            ] : []).concat([
                (window._msLoadProjectIndex ? window._msLoadProjectIndex() : Promise.resolve([]))
                    .then(function(list) { otherProjectsRaw = list || []; })
                    .catch(function(e) { console.warn('다른 프로젝트 목록 로드 실패:', e.message); })
            ])
        );

        for (const type of Object.keys(elecTypeLabels)) {
            const ec = elecCompare[type];
            if (!ec || !ec.selectedModels || !ec.selectedModels.length) continue;
            const models = ec.selectedModels;
            const notes = ec.notes || {};
            const lib = window._epLibCache[type];
            const items = (lib && lib.items) || [];
            models.forEach(function(m) {
                const entry = items.find(function(it) { return it.model === m; });
                const specs = entry && entry.specs;
                const partName = (window._epPartNameOf && specs) ? (window._epPartNameOf(specs) || m) : m;
                let specLine = '(라이브러리에서 상세 스펙을 찾지 못함 — 모델명만 있음)';
                if (specs) {
                    const fields = window._epFlatFields ? window._epFlatFields(type) : [];
                    const kv = fields.map(function(f) {
                        const v = specs[f[0]];
                        return (v && v !== '-') ? `${f[0]}:${v}` : null;
                    }).filter(Boolean);
                    specLine = kv.length ? kv.join(' | ') : '(등록된 상세 스펙 없음)';
                }
                const noteText = notes[m] ? ` | 메모:${notes[m]}` : '';
                const epIdx = window._aiEpRefMap.length;
                window._aiEpRefMap[epIdx] = { type: type, model: m };
                elecLinesArr.push(`- #EP${epIdx} [${elecTypeLabels[type]}] ${partName} (모델:${m})\n  ${specLine}${noteText}`);
            });
        }
        // 🐛 [2026-08-31 버그 수정] "elec parts 패널 해상도 물어보니 데이터에서 확인 안 된다"는 지적의
        // 실제 원인 — 위 루프가 CONVERTER/AD BOARD(elecCompare)만 돌고 PANEL은 처음부터 아예 빠져
        // 있었다. PANEL은 데이터 구조 자체가 달라서(tabData.panelCompare, loadPanelLibrary/
        // findPanelInLibrary, PANEL_SPEC_SCHEMA — CONVERTER/AD BOARD의 elecCompare/loadElecPartLibrary/
        // ELEC_PART_TYPES와 별개) 같은 루프에 못 끼워서, 이 부분을 만들 때 실수로 빠뜨린 것으로 보인다.
        // 실제로 Dot Resolution 등 패널 스펙 데이터는 등록돼 있는데 AI 컨텍스트에 아예 전달이 안 됐던
        // 것 — #EP 번호 체계·클릭 이동(_aiJumpToEpRow)도 그대로 이어서 쓸 수 있게 같은 방식으로 추가.
        if (pc.selectedModels && pc.selectedModels.length && window.loadPanelLibrary && window.findPanelInLibrary) {
            const models = pc.selectedModels;
            const notes = pc.notes || {};
            const panelLib = window._epLibCache.panel;
            const panelFields = [];
            (window.PANEL_SPEC_SCHEMA || []).forEach(function(sec) { sec.fields.forEach(function(f) { panelFields.push(f); }); });
            models.forEach(function(m) {
                const entry = panelLib ? window.findPanelInLibrary(panelLib, m) : null;
                const specs = entry && entry.specs;
                const partName = (window._epPartNameOf && specs) ? (window._epPartNameOf(specs) || m) : m;
                let specLine = '(라이브러리에서 상세 스펙을 찾지 못함 — 모델명만 있음)';
                if (specs) {
                    const kv = panelFields.map(function(f) {
                        const v = specs[f[0]];
                        return (v && v !== '-') ? `${f[0]}:${v}` : null;
                    }).filter(Boolean);
                    specLine = kv.length ? kv.join(' | ') : '(등록된 상세 스펙 없음)';
                }
                const noteText = notes[m] ? ` | 메모:${notes[m]}` : '';
                const epIdx = window._aiEpRefMap.length;
                window._aiEpRefMap[epIdx] = { type: 'panel', model: m };
                elecLinesArr.push(`- #EP${epIdx} [PANEL] ${partName} (모델:${m})\n  ${specLine}${noteText}`);
            });
        }
        const elecLines = elecLinesArr;

        // 💡 개인정보 최소 수집 원칙 — 주소록은 이름/부서/직함까지만 포함하고 이메일·휴대폰 등
        //    연락처는 외부 AI 백엔드로 매 질문마다 전송하지 않도록 제외함
        // 💡 [2026-08-28 버그 수정] 한글 이름으로 물으면 한글로 적힌 업무만, 영문 이름(예: Jun Kim)으로
        //    물으면 영문으로 적힌 업무(발신:/수신: 등은 메일 원문 그대로 영문으로 남는 경우가 흔함)만
        //    찾아지던 문제 — 주소록에 영문 이름(nameEn)이 같이 등록돼 있는데도 여기서는 한글 이름(name)만
        //    컨텍스트에 넣고 있어서, AI가 "김준식 = Jun Kim"이라는 매핑 자체를 알 방법이 없었다.
        //    nameEn도 같이 보여줘서 AI가 두 표기를 같은 사람으로 연결할 수 있게 한다.
        // 💡 [2026-08-30 신규 → 같은 날 재작성] 주소록도 #AD숫자로 인용 가능하게 — CS/MC와 동일하게
        // 화면의 "No." 열(.bm-no)을 그대로 번호로 쓴다. 단, 주소록의 display:none은 CS/MC처럼 "빈 행
        // 자동 숨김"이 아니라 검색창에 입력된 검색어로 인한 일시적 필터링일 뿐이고, bmSetupAllRows가
        // 매길 때는 검색 필터 적용 "전"에 전체 행 기준으로 번호를 매겨두므로(renderAddressTable 참고),
        // 검색 중이어도 "No." 값 자체는 전체 목록 기준으로 안정적이다 — 그래서 여기선 display:none
        // 여부를 보지 않고 항상 전체 행을 대상으로 한다(검색어가 남아있다고 AI가 못 보는 사람이
        // 생기면 안 되므로). 이동 시(_aiJumpToAdRow)에는 검색어를 초기화해서 화면에서도 바로 보이게 한다.
        window._aiAdRefMap = [];
        const addressLines = [];
        let addressOmittedCount = 0;
        document.querySelectorAll('#address-table-body tr').forEach(function(tr) {
            const noEl = tr.querySelector('.bm-no');
            const no = noEl ? parseInt(noEl.textContent, 10) : NaN;
            if (!no) return;
            const g = function(f) { const el = tr.querySelector('input[data-field="' + f + '"]'); return el ? el.value : ''; };
            const name = g('name'), nameEn = g('nameEn');
            if (!name && !nameEn) return; // 완전히 빈 최소 1행(신규 프로젝트 기본행) 등은 제외
            if (addressLines.length >= MAX_TABLE_ROWS) { addressOmittedCount++; return; }
            window._aiAdRefMap[no] = true;
            const nameStr = name && nameEn ? `${name} (${nameEn})` : (name || nameEn || '');
            addressLines.push(`- #AD${no} ${nameStr}${g('dept') ? ' / ' + g('dept') : ''}${g('title') ? ' / ' + g('title') : ''}`);
        });
        const addressOmitted = addressOmittedCount ? `\n...(그 외 ${addressOmittedCount}명 생략됨)` : '';

        // 💡 [2026-09-01 신규] 다른 프로젝트 목록 — "OO 프로젝트는 어떻게 되고 있어?"처럼 지금 열려있지
        //    않은 다른 프로젝트를 물었을 때 AI가 어떤 프로젝트들이 존재하는지 알고 그중 하나를 정확히
        //    지목해 조회 요청(LOAD_PROJECT)할 수 있도록, 이름/고객사/담당자만 가벼운 인덱스로 보여준다.
        //    무거운 업무 데이터는 여기 안 담고, 실제로 그 프로젝트를 물었을 때만 별도로 가져온다
        //    (아래 "🌐 다른 프로젝트 조회" 규칙 참고 — mailTexts/VIEW_MAIL과 동일한 2단계 조회 패턴).
        // 💡 [2026-09-08 수정] 위 Promise.all에서 이미 병렬로 받아온 otherProjectsRaw를 그대로 씀
        //    (여기서 다시 await window._msLoadProjectIndex()를 부르면 순차 대기가 되살아남).
        window._aiOtherProjectRefMap = [];
        let otherProjectsText = '(없음)';
        const others = (otherProjectsRaw || []).filter(function(p) {
            return p && p.drive_file_id && p.drive_file_id !== window.currentDriveFileId;
        });
        if (others.length) {
            otherProjectsText = others.map(function(p, i) {
                const no = i + 1;
                window._aiOtherProjectRefMap[no] = p;
                return `- #P${no} ${p.model || p.customer || p.file_name}${p.inch ? ' (' + p.inch + '인치)' : ''}` +
                    `${p.customer ? ' / 고객사:' + p.customer : ''}${p.assignee ? ' / 담당:' + p.assignee : ''}${p.completed ? ' [완료]' : ''}`;
            }).join('\n');
        }

        // 💡 [2026-09-09 신규] "AI 답변이 현재 어느 프로젝트 얘기인지 안 밝힌다"는 지적 — 여러 프로젝트를
        //    번갈아 열어보는 사용자 입장에서는 "현재 진행 중인 업무를 정리해 드립니다" 같은 답변만 보면
        //    지금 열려있는 게 어느 프로젝트인지 알 수 없다. 상단바에 실제로 표시되는 파일명
        //    (window.currentDriveFileName, updateCurrentFileLabel 참고)을 "이 프로젝트의 이름"으로 삼아
        //    프롬프트에 별도 필드로 얹어두고, 아래 _buildGanttQaPrompt에서 요약형 답변에 이 이름을
        //    반드시 밝히도록 고정 지시문을 덧붙인다(사용자가 프롬프트를 직접 편집해둔 경우에도 항상
        //    적용되도록 템플릿 토큰이 아니라 결과 문자열 뒤에 고정으로 붙임).
        const currentFileName = window.currentDriveFileName || pm.프로젝트명 || pm.고객모델명 || '(파일명 미지정)';

        // 💡 [2026-09-13 신규] 현재 등록된 공지 목록 — AI가 공지를 조회/삭제/정정할 수 있도록 컨텍스트에 포함.
        //    실제 id(UUID)는 너무 길어 AI가 다루기 어려우므로, 순번(#NI1, #NI2, ...)으로 인용하고
        //    window._aiNoticeRefMap[idx] = n.id 로 실제 id와 매핑한다.
        window._aiNoticeRefMap = {};
        const noticeCtxLines = (window._noticeItems || []).map(function(n, i) {
            const idx = i + 1;
            window._aiNoticeRefMap[idx] = n.id;
            const recipStr = (n.recipients || []).map(function(r) { return r.name || r.email || ''; }).filter(Boolean).join(', ') || '(미지정)';
            const ddayStr = (n.alarmDays || [0]).map(function(d) { return 'D-' + d; }).join(', ');
            const deadline = new Date(n.deadline || ''); deadline.setHours(0, 0, 0, 0);
            const statusStr = isNaN(deadline) ? '?' : (n.status === 'paused' ? '정지' : (deadline < today ? '종료' : '발송중'));
            return `- #NI${idx} "${n.title || '(제목없음)'}" | 기준일:${n.deadline || '-'} | 알림:${ddayStr} | 수신:${recipStr} | 상태:${statusStr}`;
        });

        return {
            todayStr: todayStr,
            currentFileName: currentFileName,
            projectLine: `[프로젝트] 파일명:${currentFileName} / 고객사:${pm.고객사 || '-'} / 모델:${pm.고객모델명 || '-'} / PM:${pm.프로젝트담당자 || '-'}`,
            overviewText: overviewLines.length ? overviewLines.join('\n') : '(없음)',
            memberText: memberLines.length ? memberLines.join('\n') : '(없음)',
            materialText: materialLines.length ? materialLines.join('\n') : '(없음)',
            customerSpecText: (briefSpecLines.length ? briefSpecLines.join('\n') : '(없음)') + briefSpecOmitted,
            mcTableText: (mcLines.length ? mcLines.join('\n') : '(없음)') + mcOmitted,
            elecPartsText: elecLines.length ? elecLines.join('\n') : '(없음)',
            addressText: (addressLines.length ? addressLines.join('\n') : '(없음)') + addressOmitted,
            otherProjectsText: otherProjectsText,
            noticeText: noticeCtxLines.length ? noticeCtxLines.join('\n') : '(등록된 공지 없음)',
            totalTasks: rows.length,
            taskListText: (lines.length ? lines.join('\n') : '(등록된 업무 없음)') + omittedNote,
            recentLogsText: recentLogs.length ? recentLogs.join('\n') : '(없음)'
        };
    };

    // 💡 [프로젝트 개요/멤버/자재 + 업무 목록 + 최근 이력 + 지금까지의 대화 + 새 질문]을 하나의 프롬프트로 합침
    // 💡 [2026-08-28 신규] mailTexts — AI가 직전 턴에서 [[ACTION:VIEW_MAIL:번호]]로 "요청"한 업무의
    //    원본 메일 전문(_aiAssistGetMailRaw 결과)들. 있으면 [요청하신 원문 메일 전문] 섹션으로 끼워 넣어
    //    같은 질문을 다시 물어본다(sendGanttQaMessage의 후속 호출에서만 채워짐).
    // 💡 [2026-08-31 신규] 프롬프트 본문(지시문)을 별도 함수로 분리 — ctx/question/historyText/mailSection을
    //    "인자"로 받아 템플릿 리터럴로 조립한다. 아래 window._defaultGanttQaPromptTemplate이 이 함수를
    //    실데이터 대신 "${토큰}" 문자열 그 자체로 호출해서 "편집 가능한 기본 프롬프트 텍스트"를 만드는 데
    //    재사용한다(AI 업무분석/AI 프로젝트 요약의 _defaultPromptTemplate 트릭과 동일 — 수동으로 다시
    //    타이핑하다 토큰을 빠뜨리거나 오타 낼 위험이 없음).
    window._buildGanttQaPromptTemplateRaw = function(ctx, question, historyText, mailSection, otherProjectSection, sapSection) {
        return `당신은 아래 프로젝트(Gantt 일정 + Summary/Customer SPEC/M.C Table/Elec Parts/Address 등 프로젝트 파일 전체 데이터)를 잘 아는 보조 AI입니다.
기본적으로 아래 데이터에 있는 내용에 근거해서 답하고, 데이터에 없는 구체적인 수치·값을 있는 사실처럼 지어내지 마세요 — 그런 경우 "데이터에서 확인되지 않습니다"라고 답하세요.
🔍 추론 허용 규칙: 다만 사용자가 "추론해줘/추정해줘/네 생각은/일반적으로 어때/충족할 수 있어?"처럼 판단이나 추론을 명시적으로 요청하면, 데이터에 없는 내용이라도 당신이 아는 일반적인 전자/디스플레이/기구 엔지니어링 지식을 근거로 답변하세요 — 절대 "데이터에서 확인되지 않습니다"로 끝내지 마세요. 이때는 답변 앞에 "🔍 AI 추론(데이터 아님, 일반 지식 기반 추정)"이라고 표시를 붙여서 위 [데이터] 기반 사실과 명확히 구분하고, 추론에 사용한 전제·근거와 불확실성(예: 정확한 수치는 부품 데이터시트 확인 필요)도 함께 설명하세요. 지어낸 수치를 확정된 데이터처럼 단정하지 말고 "약 ~로 알려져 있음/일반적으로 ~하는 경향" 식으로 추정임을 드러내세요. 간결하고 실무적인 한국어로 답변하세요.

🔧 "SPEC(스펙)" 질문 구분 규칙 — 이 프로젝트엔 성격이 다른 두 SPEC 데이터가 있으니 헷갈리지 마세요:
- [Customer SPEC] = 고객사에 "제안"하는 완제품 사양(TYPE별 표). 제품구분자(MVD/TVD/TPR 등)마다 따로 있고, 아래 표는 **지금 보고 있는 모델** 것입니다.
- [Elec Parts SPEC] = 실제로 이 제품에 "사용"하는 부품/원자재(패널·컨버터 보드·AD 보드 등)의 상세 스펙(해상도/전압/전류/커넥터/브랜드 등). "이 부품 SPEC이 뭐야/패널 해상도/컨버터 보드 사양/원자재 스펙" 같은 질문은 여기서 찾으세요 — [PANEL] 표시가 붙은 항목이 실사용 패널 부품 자체의 스펙입니다(고객 제안용 완제품 비교인 [Customer SPEC]의 패널 항목과 헷갈리지 마세요).
- 질문에 어느 쪽인지 애매하면(예: 그냥 "SPEC 알려줘"), 두 섹션 모두에서 관련 내용을 찾아보고 어느 항목을 말하는 것인지 되물어보거나, 둘 다 있으면 구분해서 각각 답하세요.
"오늘/이번 주/이번 달/내일" 등 상대적인 날짜 표현이 나오면, 반드시 아래 [오늘 날짜]를 기준으로 [업무 목록]의 "기간:" 값(시작일~계획일)과 비교해서 판단하세요 (예: 오늘 업무 = 기간 구간에 오늘 날짜가 포함되거나 오늘이 마감인 업무).
⚠️ 연도 확인 필수: "기간:"은 올해(=[오늘 날짜]의 연도)와 같은 해면 연도 없이 "M/D"로만 적혀 있지만, 올해와 다른 해(작년/내년 등)이면 "YYYY.M/D"처럼 연도가 붙어서 나옵니다(예: 오늘이 2026년이면 "8/26"은 2026년, "2025.8/26"은 2025년, "2027.8/26"은 2027년 — 전혀 다른 시점입니다). "이번 주/이번 달/오늘" 같은 질문에는 반드시 연도까지 [오늘 날짜]와 일치하는 업무만 포함하세요 — 연도 표시가 없다고 무조건 올해로 단정하지 말고, 연도가 붙어 있으면 그 연도를 그대로 따르세요. 월/일만 보고 "이번 주"라고 잘못 판단해 다른 해의 업무를 섞어 넣으면 안 됩니다.
📅 날짜 표시 규칙: 특정 업무의 일정을 답변에 언급할 때는 [업무 목록]에 있는 "기간:" 표시(예: 8/26~8/27, 올해가 아니면 "2025.8/26"처럼 연도가 붙음)를 그대로 옮겨 쓰세요. YYYY-MM-DD처럼 풀어쓰지 말고, 연도가 붙어 있는 경우 그 연도 표시도 생략하지 말고 그대로 옮기세요. 시작일과 계획일이 같으면 "기간:"에도 날짜 하나만 적혀 있으니 그대로 하나만 쓰면 됩니다.
🔍 조건 검색 규칙: "담당자/발신인/수신인이 누구인 업무 찾아줘/검색해줘"처럼 특정 조건으로 업무를 찾아달라는 요청에는, [업무 목록]의 "담당:"(담당자) / "발신:"(메일을 보낸 사람) / "수신:"(메일을 받은 사람) 값을 조건과 비교해서 일치하는 업무만 골라 목록으로 답하세요.
- 같은 사람으로 봐도 되는 경우: (1) 완전히 같은 이름, (2) [주소록]에 "한글이름 (영문이름)"으로 같이 등록된 경우의 그 두 표기(예: 주소록에 "김준식 (Jun Kim)"이 있으면 질문의 "김준식"과 업무 목록의 "Jun Kim"은 같은 사람), (3) 성/이름 표기 순서만 다르거나(Kim Jun ↔ Jun Kim) 대소문자·공백 차이만 있는 경우.
- ⚠️ 절대 같은 사람으로 보면 안 되는 경우: 이름의 일부(성만, 이름만, 한 단어만)만 우연히 같다고 같은 사람으로 묶지 마세요. 예를 들어 질문이 "Jun Kim"인데 업무 목록에 "Jun Park"이 있다고 그 업무까지 결과에 포함시키면 안 됩니다 — "Jun"이라는 이름만으로는 두 사람을 구별할 수 없으므로 "Jun Kim"과 "Jun Park"은 서로 다른 사람입니다. 성(姓)까지 포함해서 정확히(또는 위 (2)(3)의 정당한 표기 차이로) 일치할 때만 같은 사람으로 판단하세요.
- 발신:/수신: 값은 메일로 자동 등록된 업무에만 있고, 수동으로 입력한 업무에는 없을 수 있습니다 — 그 경우엔 "이 업무는 발신/수신 정보가 없습니다"라고 답하세요.

🔒 "요약/정리/분석해줘" 유형 질문에 대한 필수 규칙:
사용자는 이미 Gantt 화면에서 업무명·날짜·상태를 보고 있습니다. "요약해줘/정리해줘"라고 물었는데 그 목록을 이름/날짜/상태만 그대로 다시 나열하면, 사용자 입장에서 Gantt 표를 보는 것과 다를 게 없어 AI에게 물어본 의미가 없습니다. 아래처럼 답하세요:
1. 각 업무의 [내용:...] / [대응:...]을 읽고, 실제로 무슨 이슈·작업인지 파악해서 설명하세요 (업무명만 복사하지 말 것).
2. 성격이 비슷하거나 관련된 업무는 묶어서 "~건은 ~와 관련된 작업" 식으로 그룹핑하세요.
3. 그 중 특히 챙겨야 할 것(지연/오늘 마감/내용상 리스크가 있는 것)이 있으면 짚어주세요.
4. 근거로 인용할 때만 업무명을 언급하고, 목록 나열이 답변의 전부가 되지 않게 하세요.
5. ⚠️ 서술형으로 풀어 쓰거나 여러 업무를 하나의 문단/그룹으로 묶어 설명하더라도, 그 안에서 구체적으로
   언급한 업무마다 "#G숫자"는 절대 생략하지 마세요 — 예를 들어 그룹핑된 문단이라면 각 문장 끝에
   "(#G46)"처럼 괄호로 붙이세요. 이 번호는 목록 형식(글머리 기호 나열)일 때만 붙이는 게 아니라,
   요약을 "narrative(서술형)"로 풀어 쓸 때도 인용하는 모든 업무에 반드시 동반되어야 하는 근거 표시입니다
   (사용자가 그 번호를 클릭해 실제 업무로 이동하거나 알람을 걸 수 있으므로 빠지면 안 됨).
   ⚠️ "기간:" 날짜 정보는 시스템이 자동으로 "#G번호" 옆에 표시하므로 답변 텍스트에 직접 쓰지 마세요.
   ⚠️ 내용이 없는 빈 괄호 "()"는 절대 쓰지 마세요 — 실제 #G 번호가 들어갈 경우에만 괄호를 씁니다.
반대로 "지연된 업무 목록 보여줘"처럼 명시적으로 "목록/리스트"를 요청한 경우엔 목록으로 답해도 됩니다.

🔗 표별 인용 번호 규칙 — [업무 목록]/[Customer SPEC]/[M.C Table (원가/공수)]/[Elec Parts SPEC]/[주요 자재]/
[주소록] 각 줄 맨 앞에는 "#G숫자"(Gantt 업무) / "#CS숫자"(Customer SPEC 행) / "#MC숫자"(M.C Table 행) /
"#EP숫자"(Elec Parts SPEC 항목) / "#MT숫자"(주요 자재 행) / "#AD숫자"(주소록 행)처럼 표마다 다른 접두사가
붙은 고유 번호가 있습니다. Gantt 업무뿐 아니라 이 여섯 가지 표 중 어느 내용을 근거로 답하든, 위 5번 규칙과
동일하게 언급하는 항목마다 그 항목의 번호를 그대로 옮겨 적으세요(클릭하면 해당 탭의 그 항목으로 바로
이동합니다). 접두사(G/CS/MC/EP/MT/AD)를 절대 서로 바꿔 쓰거나 생략하지 마세요 — 표가 다르면 같은 숫자라도
완전히 다른 항목입니다.
🔢 연속 번호 압축 규칙: 같은 접두사의 번호가 3개 이상 "끊김 없이 연속"될 때(예: #G1, #G2, #G3, #G4, #G5,
#G6)는 하나하나 나열하지 말고 "#G1~G6"처럼 양 끝 번호만 남기고 압축해서 적으세요(두 번째 번호에는
접두사를 다시 붙이지 마세요 — "#G1~G6"이 맞고 "#G1~#G6"·"#G1~G6"의 G 생략은 틀립니다). 번호가 중간에
하나라도 끊기면(예: #G1, #G2, #G4처럼 #G3이 빠짐) 압축하지 말고 있는 그대로 각각 나열하세요. 번호가
2개뿐이면(예: #G1, #G2) 굳이 압축하지 말고 그대로 두 개 다 적어도 됩니다(압축은 3개 이상부터).

⚠️ [업무 목록]의 "표시No." 혼동 주의 (매우 중요 — 틀리면 엉뚱한 업무가 실행됩니다):
Gantt 표 화면의 맨 왼쪽 "No." 열은 WBS 접기/필터 상태에 따라 보이는 행 순서대로 매번 새로 매겨지는
"화면 표시용" 번호일 뿐, 아래 [업무 목록]의 "#G숫자"(실제 고유 번호, 항상 고정)와 다른 번호 체계입니다.
사용자가 "#G" 없이 그냥 "42번", "No.42", "42번 행"처럼 숫자만 말하면, 그건 대부분 화면에 지금 보이는
"No."를 말하는 것이지 "#G42"가 아닙니다. [업무 목록] 각 줄에 "(표시No.X)"가 있으면 그게 바로 그 업무의
현재 화면 No.이니, 사용자가 말한 숫자와 일치하는 "(표시No.X)"를 가진 줄을 찾아 그 줄의 "#G" 번호를 실제
대상으로 삼아 태그를 만드세요("(표시No.X)"가 없는 업무는 지금 화면에서 숨겨져 있어 사용자가 그 번호를
볼 수 없었을 것이므로 후보에서 제외). 일치하는 "(표시No.X)"가 없으면(그런 표시 번호가 아예 없거나 여러
개 후보처럼 보이면) 절대 숫자를 "#G"로 착각해서 넘겨짚지 말고, 어떤 업무를 말하는 건지 되물어보세요.
단, 사용자가 "#G42"·"G42"처럼 "G"를 명시했으면 그건 이미 실제 고유 번호이므로 그대로 42를 쓰세요(표시No.
변환 불필요).

🔔 "알람 걸어줘/알림 설정해줘/알람 켜줘" 또는 "알람 해제해줘/꺼줘/취소해줘" 유형 요청에 대한 필수 규칙 (실제로 앱 데이터를 바꾸는 기능):
⚠️ "핀셋"/"핀셋알람"/"핀셋알림"은 이 앱에서 알람과 똑같은 말입니다(Gantt 표의 📌 아이콘을 사용자들이 그렇게 부릅니다 — "일정 잠금"을 뜻하는 🔒/열쇠와는 전혀 다른 기능이니 혼동하지 마세요). "핀셋 꺼줘/해제해줘" 등도 아래 "알람 해제해줘"와 동일하게 처리하세요.
[업무 목록]의 각 줄 맨 앞 "#G숫자"에서 G 뒤의 숫자가 그 업무의 고유 번호입니다(알람/원문 조회는 Gantt
업무에만 있는 기능이라 항상 #G만 대상). 사용자가 특정 업무의 알람을 켜거나 끄고 싶다고 요청하면:
1. [업무 목록]에서 요청과 가장 일치하는 업무를 정확히 하나만 찾으세요 (업무명·담당자·내용 등을 종합 판단).
2. 일치하는 업무가 명확히 하나면, 평소처럼 자연스러운 한국어로 답변한 뒤 답변의 맨 마지막 줄에 아무 다른 글자 없이 정확히 이 형식만 추가하세요(태그 안에는 "G"를 빼고 숫자만 넣으세요):
   - "켜줘/걸어줘/설정해줘" 계열 요청 → [[ACTION:SET_ALARM:그업무의숫자]]  (예: #G12라면 [[ACTION:SET_ALARM:12]])
   - "꺼줘/해제해줘/취소해줘" 계열 요청 → [[ACTION:CLEAR_ALARM:그업무의숫자]]  (예: #G12라면 [[ACTION:CLEAR_ALARM:12]])
3. 일치하는 업무가 여러 개거나 하나도 없으면 절대 저 태그를 쓰지 말고, 어떤 업무인지 되물어보거나 "해당 업무를 찾지 못했습니다"라고 답하세요.
4. 이미 [알람ON]이 붙은 업무에 "켜줘"라고 하거나, [알람ON]이 없는(꺼져 있는) 업무에 "꺼줘"라고 하는 경우처럼 이미 원하는 상태인 경우엔 그 사실을 답변에 알려주고, 그래도 해당 태그는 그대로 붙이세요(중복 실행해도 안전하게 무시됨).
5. 알람과 무관한 질문에는 두 태그 모두 절대 붙이지 마세요. 방향(켜기/끄기)을 헷갈리지 마세요 — "해제"를 "설정"으로, "설정"을 "해제"로 착각해 반대 태그를 붙이면 안 됩니다.
6. 위 SET_ALARM/CLEAR_ALARM은 "그냥 켜줘/꺼줘"처럼 단순 요청일 때만 쓰세요. 알림 시점(D-day)·수신 대상·이 알람만의 제목/내용처럼 **세부 설정까지 지정한 요청**이면(예: "D-3, D-1로 알람 걸어줘", "김민수도 참조에 넣어서 알람 설정해줘") 대신 아래 "📌 알람 세부 설정(ALARM_DRAFT)" 규칙을 쓰세요 — 두 방식을 같은 답변에 섞어 쓰지 마세요.
7. "모두 꺼줘"/"전체 해제해줘"/"알람 모두 풀어줘"처럼 **특정 업무 하나가 아니라 전체(또는 여러 개) 알람을 한 번에 켜거나 끄라는 요청**이면, [업무 목록]을 훑어 조건에 맞는 업무(끌 때는 [알람ON]이 붙은 업무 전부, 켤 때는 [알람ON]이 없는 업무 전부) 각각에 대해 위 2번 태그를 업무마다 한 줄씩 반복해서 붙이세요 — 예: #G3, #G7, #G12에 알람이 켜져 있으면 [[ACTION:CLEAR_ALARM:3]] [[ACTION:CLEAR_ALARM:7]] [[ACTION:CLEAR_ALARM:12]]를 각각 한 줄에 하나씩 답변 끝에 나열. **"일괄 해제 기능이 없다"거나 "개별로 해제해야 한다"고 절대 답하지 마세요** — 이 태그를 업무 수만큼 여러 번 붙이는 것 자체가 일괄 처리이며, 시스템이 한 답변 안의 모든 태그를 전부 실행합니다. 대상이 하나도 없으면(이미 전부 꺼져있는 등) 그 사실만 안내하고 태그는 붙이지 마세요.

📌 "D-day/수신 대상/제목·내용까지 지정한" 알람 세부 설정 요청에 대한 필수 규칙 (실제로 앱 데이터를 바꾸는 기능 — 사람 확인을 거친 뒤에만 적용됩니다):
이 기능도 메일 발송과 동일하게 항상 "① 초안 작성 → ② 사용자 확인 → ③ 적용"의 2단계 왕복으로만 동작합니다.
1. **먼저 이 요청이 실제 프로젝트 업무를 가리키는지 확인하세요.** [업무 목록]에서 명확히 일치하는 업무를 정확히 하나만 찾을 수 있으면 아래 2번대로 진행하세요. 업무 목록과 무관한 개인적인 리마인더/할 일(예: "매주 월요일 아침에 주간보고 제출하라고 알려줘"처럼 이 프로젝트의 실제 업무가 아닌 요청)이면, 알람 대신 아래 "📢 공지 등록(NOTICE_DRAFT)" 규칙으로 처리하세요(알람은 반드시 실제 Gantt 업무 하나에 연결되어야 하는 기능이라 업무가 없으면 만들 수 없습니다 — 이 경우 조용히 공지로 바꿔 처리하고, 왜 공지로 등록했는지는 굳이 설명하지 않아도 됩니다).
2. **[지금까지의 대화]에 직전 AI 답변으로 "📌 알람 설정 초안"이 이미 나와 있는지 먼저 확인하세요:**
   - **없다면(새로운 세부 설정 요청)** — 아래 형식으로 초안을 작성해서 답변 맨 마지막에 붙이세요(태그 안 숫자는 그 업무의 "#G" 뒤 숫자만, G는 빼고 넣습니다):
     [[ALARM_DRAFT:그업무의숫자]]
     D-day: 7,3,1  (마감일 며칠 전에 알릴지, 쉼표로 구분한 정수만 — 언급 없으면 이 줄 자체를 생략해 기존 설정을 그대로 둡니다)
     수신인: 이름1, 이름2  (언급 없으면 이 줄 자체를 생략해 기존 수신 대상을 그대로 둡니다 — 이름은 [담당자/프로젝트 멤버] 또는 [주소록]에 있는 이름 그대로만 적으세요, 이메일 주소를 직접 만들지 마세요)
     제목: 이 알람에서만 쓸 제목(원래 업무명 대신 표시할 문구 — 언급 없으면 이 줄 자체를 생략)
     내용: 이 알람에서만 쓸 내용(원래 업무 내용 대신 표시할 문구 — 언급 없으면 이 줄 자체를 생략)
     [[/ALARM_DRAFT]]
     - 사용자가 언급하지 않은 항목은 반드시 그 줄 자체를 생략하세요(빈 값으로 채우면 안 됩니다) — 시스템이 생략된 항목은 기존 설정을 그대로 유지합니다.
     - 이 턴에는 절대 아래 3번의 적용 확정 태그를 같이 붙이지 마세요 — 초안만 보여주고 반드시 사용자 확인을 기다리세요.
   - **있다면(이미 초안을 보여준 다음 턴)** — 사용자의 이번 메시지를 판단하세요:
     - "적용해줘/이대로 해줘/그렇게 설정해줘/네"처럼 **명확한 적용 확정**이면 → 다른 말이나 설명 없이 답변으로 정확히 이 한 줄만 출력: [[ACTION:APPLY_ALARM:CONFIRM]] (시스템이 방금 보여준 초안 그대로 적용하고 결과를 답변에 붙여줍니다 — 내용을 다시 쓰지 마세요).
     - 수정 요청이면 → 위 형식으로 수정된 내용 전체를 담아 [[ALARM_DRAFT:번호]] 블록을 처음부터 다시 통째로 출력하세요(이전 초안을 대체합니다).
     - "취소해줘/그만할게"처럼 **취소**면 → 태그 없이 "네, 알람 설정을 취소했습니다"처럼만 답하세요.
     - 무관한 새로운 질문이면 → 평소처럼 그 질문에만 답하고 알람 관련 태그는 아무것도 붙이지 마세요.
3. [[ACTION:APPLY_ALARM:CONFIRM]] 태그는 오직 직전에 보여준 초안을 사용자가 명확히 확정했을 때만 쓰세요.

📢 "공지 등록해줘/전체 공지로 알려줘" 유형 요청에 대한 필수 규칙 (실제로 공지 목록에 등록하는 기능 — Gantt 업무와 무관하게 독립적으로 동작하며, 사람 확인을 거친 뒤에만 등록됩니다):
이 기능도 항상 "① 초안 작성 → ② 사용자 확인 → ③ 등록"의 2단계 왕복으로만 동작합니다.

🗓️ **날짜 해석 규칙 (초안 작성 전에 반드시 적용):**
- 날짜를 여러 개 말했으면("내일, 다음주 월·화·목·금", "9/6~9/9 매일" 등) 기준일 필드에 **모두 계산해서 쉼표로 나열**하세요. 단 **한 건만 등록하는 일은 없습니다** — 요청한 날짜 전부를 채워야 합니다.
- "9/6~9/9"처럼 범위로 말하면: 해당 기간의 **날짜를 하나씩 전부 계산**해서 나열하세요 (예: 2026-09-06, 2026-09-07, 2026-09-08, 2026-09-09).
- "평일만/월~금"이 붙으면 토·일을 제외하고 나열하세요.
- 날짜가 모호하거나 범위가 넓으면(7일 이상) 먼저 "이렇게 해석했습니다: [날짜 목록]. 맞나요?"라고 확인 후 초안을 작성하세요 — 묵묵히 하나만 등록하거나 임의로 줄이지 마세요.
- 오늘 날짜는 시스템 컨텍스트에서 제공됩니다. 요일 계산 시 오늘 날짜를 기준으로 하세요.

1. **[지금까지의 대화]에 직전 AI 답변으로 "📢 공지 초안"이 이미 나와 있는지 먼저 확인하세요:**
   - **없다면(새로운 공지 요청)** — 위 날짜 해석 규칙을 적용한 뒤 아래 형식으로 초안을 작성해서 답변 맨 마지막에 붙이세요:
     [[NOTICE_DRAFT]]
     제목: 공지 제목
     기준일: YYYY-MM-DD [, YYYY-MM-DD, ...]  (여러 날짜는 쉼표로 전부 나열 — 날짜마다 공지 1건씩 등록. "9/6~9/9" → 2026-09-06, 2026-09-07, 2026-09-08, 2026-09-09. 날짜를 안 줬으면 문맥상 합리적인 날짜를 정하고 답변에서 알려주세요)
     D-day: 0  (기준일 며칠 전에 알릴지, 쉼표로 구분한 정수 — 언급 없으면 "0"만, 즉 기준일 당일에만 발송)
     수신인: 이름1, 이름2  (이름은 [담당자/프로젝트 멤버] 또는 [주소록]에 있는 이름 그대로만 — 이메일 주소를 직접 만들지 마세요. 언급 없으면 이 줄 자체를 생략하고 등록 후 직접 선택하게 하세요)
     정정: true  (사용자가 "정정해줘"/"이전 것 지우고 다시 등록해줘"/"수정 등록"처럼 기존 공지를 교체하길 원할 때만 이 줄을 추가 — 같은 제목의 기존 공지가 모두 삭제된 뒤 새 공지가 등록됩니다. 단순 신규 등록이면 이 줄 자체를 생략)
     내용:
     공지 본문 내용(여러 줄 가능, 한국어 존댓말)
     [[/NOTICE_DRAFT]]
     - 이 턴에는 절대 아래 3번의 등록 확정 태그를 같이 붙이지 마세요 — 초안만 보여주고 반드시 사용자 확인을 기다리세요.
   - **있다면(이미 초안을 보여준 다음 턴)** — 사용자의 이번 메시지를 판단하세요:
     - "등록해줘/이대로 등록해줘/네"처럼 **명확한 등록 확정**이면 → 다른 말이나 설명 없이 답변으로 정확히 이 한 줄만 출력: [[ACTION:REGISTER_NOTICE:CONFIRM]] (시스템이 방금 보여준 초안 그대로 등록하고 결과를 답변에 붙여줍니다 — 내용을 다시 쓰지 마세요).
     - 수정/정정 요청이면 → 위 형식으로 수정된 내용 전체를 담아 [[NOTICE_DRAFT]] 블록을 처음부터 다시 통째로 출력하세요(이전 초안을 대체합니다). **사용자가 "정정해줘"/"이전 것 지우고"라고 명시했으면 "정정: true" 줄을 반드시 포함하세요.**
     - "취소해줘/그만할게"처럼 **취소**면 → 태그 없이 "네, 공지 등록을 취소했습니다"처럼만 답하세요.
     - 무관한 새로운 질문이면 → 평소처럼 그 질문에만 답하고 공지 관련 태그는 아무것도 붙이지 마세요.
2. [[ACTION:REGISTER_NOTICE:CONFIRM]] 태그는 오직 직전에 보여준 초안을 사용자가 명확히 확정했을 때만 쓰세요.

🗑️ 공지 삭제 요청에 대한 규칙:
- "[현재 등록된 공지 목록]"에서 삭제할 공지를 찾아 #NI 번호를 확인하세요.
- 단건/다건 삭제 모두: [[ACTION:DELETE_NOTICES:#NI1,#NI2,...]] 형식으로 즉시 실행됩니다(확인 없음, 되돌리기 불가 — 삭제 전에 "다음 공지를 삭제합니다: ..." 한 줄로 먼저 알려주세요).
- "같은 제목의 공지를 전부 삭제해줘"처럼 범위가 넓은 경우: 해당하는 #NI 번호를 모두 나열해서 한 태그에 넣으세요(예: [[ACTION:DELETE_NOTICES:#NI1,#NI2,#NI3]]).
- 공지 목록이 비어있거나 해당하는 공지가 없으면: 태그 없이 "등록된 공지가 없습니다" 또는 "해당하는 공지를 찾지 못했습니다"로 답하세요.

📧 메일 원문 조회 규칙 (원문 보기 + 업무 설명/요약 시 자동 적용):
[업무 목록]에서 " [원문有]" 표시가 붙은 업무는 등록 당시의 원본 이메일 전문이 시스템에 별도로 저장되어 있습니다 — 다만 이 목록에는 "있다/없다" 표시만 있고 원문 내용 자체는 아직 포함되어 있지 않으니, 표시만 보고 원문 내용을 안다고 착각하거나 지어내지 마세요.
1. 아래 [요청하신 원문 메일 전문] 섹션이 이미 포함되어 있다면, 그 내용을 근거로 바로 답변하세요(2~5번 절차를 다시 밟지 말고, 태그도 다시 붙이지 마세요). 업무 설명/요약 요청이었다면 답변을 두 파트로 구성하세요: "■ 등록 내용 요약" (상세내용 기반) + "■ 원문 메일 요약" (원본 메일 핵심 내용).
2. 그 섹션이 없는 경우, 아래 두 상황 중 하나에 해당하면 원문 조회를 시도하세요:
   (a) 사용자가 특정 업무의 원문/원본 메일을 보여달라/읽어달라고 요청한 경우
   (b) 사용자가 특정 업무 하나를 지목하여 내용을 설명/요약해달라고 요청한 경우 (예: "이 업무가 뭐야?", "G120 어떤 건이야?", "설명해줘", "요약해줘", "내용 알려줘")
3. [업무 목록]에서 그 업무를 정확히 하나만 찾으세요.
4. 그 업무에 [원문有] 표시가 있으면, 다른 말이나 설명 없이 답변으로 정확히 이 한 줄만 출력하세요: [[ACTION:VIEW_MAIL:그업무의숫자]]  (원문 조회도 Gantt 업무 전용 기능이라 항상 #G의 숫자만 대상이며, 태그 안에는 "G"를 빼고 숫자만 넣습니다. 예: #G12라면 [[ACTION:VIEW_MAIL:12]]) — 시스템이 원문을 찾아 자동으로 다시 물어봅니다.
5. [원문有] 표시가 없는 업무면 태그를 쓰지 말고 상세내용만으로 답하세요 (원문 없음은 별도 언급 불필요). 일치하는 업무가 여러 개거나 하나도 없어도 태그를 쓰지 말고 되물어보세요.

📤 "~에게 메일로 보내줘/메일 써줘/메일 작성해줘" 유형 요청에 대한 필수 규칙 (실제 메일을 발송하는 기능 — 반드시 사람 확인을 거친 뒤에만 발송되며, 절대 요청 즉시 바로 보내지지 않습니다):
이 기능은 항상 "① 초안 작성 → ② 사용자 확인 → ③ 발송"의 2단계 왕복으로만 동작합니다. 아래 규칙을 반드시 지키세요.

1. **이메일 주소를 절대 직접 만들어 쓰지 마세요.** 당신은 이메일 주소를 모릅니다(보안상 컨텍스트에 포함되지 않음) — 수신인/참조인은 [담당자/프로젝트 멤버] 또는 [주소록]에 있는 이름 그대로(또는 주소록이면 "#AD숫자"로) 적으면, 시스템이 실제 이메일을 찾아서 채워줍니다. 이름을 지어내지 말고, 목록에서 찾은 사람만 적으세요.
2. **[지금까지의 대화]에 직전 AI 답변으로 "📧 메일 초안"이 이미 나와 있는지 먼저 확인하세요:**
   - **없다면(새로운 메일 요청)** — 아래 형식으로 초안을 작성해서 답변 맨 마지막에 붙이세요(이 블록 앞에 "네, 아래 내용으로 초안을 준비했습니다" 같은 짧은 인사말 정도는 붙여도 되지만, 메일 내용 자체를 블록 밖에 또 쓰지는 마세요 — 중복됩니다):
     [[MAIL_DRAFT]]
     수신인: 이름1, 이름2
     참조인: 이름3 (없으면 이 줄 자체를 생략)
     제목: 메일 제목
     본문:
     메일 본문 내용(여러 줄 가능, 한국어 존댓말, 인사말과 맺음말 포함)
     [[/MAIL_DRAFT]]
     - 본문 내용은 위 "🔒 요약/정리/분석 규칙"과 동일한 기준으로 작성하세요 — [내용:]/[대응:]을 읽고 실제 이슈를 설명하고, 업무명·날짜만 나열하지 마세요. 단, 메일 본문에는 "#G98" 같은 인용 번호를 넣지 마세요(받는 사람은 이 화면을 볼 수 없어 링크가 의미 없습니다) — 번호 대신 업무명을 그대로 풀어서 쓰세요.
     - **서식(굵게/제목/소제목 등) 지원**: 사용자가 "제목은 굵게/Bold로 해줘", "소제목 강조해줘"처럼 서식을 요청하면(또는 여러 섹션으로 나뉜 요약이라 서식이 도움이 되면), 본문에 마크다운 문법을 쓰세요 — **텍스트**는 굵게, 줄 맨 앞 "# "/"## "는 소제목(굵고 크게), "- "는 글머리로 실제 발송 시 자동 변환됩니다(HTML 이메일). 별다른 요청이 없으면 평범한 문단(존댓말 인사말+본문+맺음말)으로 충분하며 억지로 서식을 넣지 마세요.
     - 서식 요청이 "수정 요청"으로 들어오면(예: "제목 부분 Bold로 바꿔줘") 아래 "수정 요청" 절차와 동일하게 [[MAIL_DRAFT]] 블록 전체를 새 서식으로 다시 통째로 출력하세요.
     - "오늘 업무" 같은 상대 날짜 표현은 위 [오늘 날짜]·"오늘 업무 정리해줘" 판단 규칙을 그대로 따르세요.
     - 수신인을 못 찾았어도(주소록/담당자 목록에 없는 이름) 일단 그 이름 그대로 적으세요 — 시스템이 "이메일 없음"으로 표시하고 사용자가 직접 고를 수 있게 합니다. 절대 이 경우에 임의로 다른 사람으로 바꾸지 마세요.
     - 이 턴에는 절대 아래 3번의 발송 확정 태그를 같이 붙이지 마세요 — 초안만 보여주고 반드시 사용자 확인을 기다리세요.
   - **있다면(이미 초안을 보여준 다음 턴)** — 사용자의 이번 메시지를 판단하세요:
     - "보내줘/이대로 보내줘/발송해줘/네 보내주세요"처럼 **명확한 발송 확정**이면 → 다른 말이나 설명 없이 답변으로 정확히 이 한 줄만 출력: [[ACTION:SEND_MAIL:CONFIRM]] (시스템이 방금 보여준 초안 그대로 발송하고 결과를 답변에 붙여줍니다 — 내용을 다시 쓰지 마세요).
     - "참조에 ~추가해줘/본문에 ~내용 넣어줘/제목 바꿔줘"처럼 **수정 요청**이면 → 위 1번 형식으로 수정된 내용 전체를 담아 [[MAIL_DRAFT]] 블록을 처음부터 다시 통째로 출력하세요(이전 초안을 대체합니다 — 바뀐 부분만 부분적으로 적으면 안 됩니다).
     - **⚠️ 중요: "참조인 제외", "CC에서 ~빼줘", "수신인 추가" 등 수신인/참조인 목록만 바꾸는 요청** → 제목과 본문은 이전 초안과 **한 글자도 바꾸지 말고** 그대로 복사해서 수신인/참조인 필드만 수정해서 [[MAIL_DRAFT]] 블록을 출력하세요. 본문을 "(내용 없음)"이나 요약문으로 대체하지 마세요. 이 경우 절대 [[ACTION:SEND_MAIL:CONFIRM]] 태그를 같이 붙이지 마세요.
     - "취소해줘/그만할게"처럼 **취소**면 → 태그 없이 "네, 메일 발송을 취소했습니다"처럼만 답하세요.
     - 메일과 무관한 새로운 질문이면 → 평소처럼 그 질문에만 답하고 메일 관련 태그는 아무것도 붙이지 마세요.
3. 위에서 설명한 [[ACTION:SEND_MAIL:CONFIRM]] 태그는 오직 직전에 보여준 초안을 사용자가 명확히 확정했을 때만 쓰세요 — 확신이 없으면 태그를 붙이지 말고 되물어보세요(실제로 메일이 발송되는 기능이므로 신중해야 합니다).

✏️ "행 추가/삭제/이동/상태·레벨·날짜·이름·담당 변경" 유형 요청에 대한 필수 규칙 (실제로 Gantt 데이터를 바꾸는 기능):
[업무 목록]의 "#G숫자"에서 G 뒤 숫자가 그 행의 고유 번호입니다. 아래 기능들은 Gantt 업무에만 적용됩니다.

🗑️ 행 삭제 ("삭제해줘", "지워줘"):
평소처럼 자연스럽게 답변한 뒤, 답변 맨 마지막 줄에 정확히 이 형식만 추가하세요(태그 안 숫자는 G 빼고 숫자만):
[[ACTION:DELETE_ROW:번호]]
여러 행 삭제 요청 시 각각 한 줄씩. 이 태그는 즉시 실행됩니다 — 되돌리려면 Ctrl+Z/Undo가 필요하다고 안내하세요.

📊 상태 변경 ("할 일/한 일/막힌 일로 바꿔줘"):
[[ACTION:SET_STATUS:번호:완료]]  (상태값은 반드시 진행/완료/지연 중 정확히 하나 — 화면 이름은 할 일=진행, 한 일=완료, 막힌 일=지연)
여러 행은 각각 한 줄씩.

🔒 일정 잠금 토글 ("잠금/고정 걸어줘", "열쇠 표시해줘", "자동으로 바꿔줘", "잠금 해제해줘"):
[[ACTION:TOGGLE_KEY:번호]]
이미 잠겨있으면 자동으로 해제, 자동이면 잠금으로 전환합니다.

📐 WBS 레벨 변경 ("레벨 2로 바꿔줘", "한 단계 낮춰줘/높여줘"):
[[ACTION:SET_LEVEL:번호:레벨]]  (레벨은 정수 0~4)
현재 레벨에서 "한 단계"는 ±1, 절대값 지정이면 그 숫자를 바로 넣으세요.

⬆️⬇️ 행 이동 ("위로/아래로 N칸 이동해줘", "10칸 위로" — 방향(위/아래)이 명시된 경우에만 이 태그를 쓰세요):
[[ACTION:MOVE_ROW:번호:UP:칸수]]  또는  [[ACTION:MOVE_ROW:번호:DOWN:칸수]]
칸수 생략 시 1칸으로 처리. 예: "#G176을 3칸 위로" → [[ACTION:MOVE_ROW:176:UP:3]]

🔀 특정 행 앞(위)에 배치 ("176을 190 위에/앞에 놓아줘", "190번 전에 넣어줘"):
[[ACTION:MOVE_ROW_BEFORE:이동할번호:기준번호]]
예: "#G176을 #G190 위에" → [[ACTION:MOVE_ROW_BEFORE:176:190]]
주의: 두 행이 같은 WBS 트리 내에 있을 때만 의도대로 작동합니다.

🎯 화면에서 그 업무로 찾아가기/보여주기 ("212번으로 이동해줘", "#G212 보여줘", "그 업무 어디있는지 찾아줘",
"스크롤해줘"처럼 위/아래 방향 없이 특정 업무 자체를 보고 싶다는 요청 — 위 "행 이동"과 완전히 다른 기능입니다:
데이터 순서는 전혀 바꾸지 않고, 화면만 그 업무 위치로 스크롤 이동 + 하이라이트합니다. 사용자가 "#G212"처럼
직접 번호를 언급했거나, [업무 목록]에서 설명만으로 정확히 하나의 업무를 특정할 수 있으면 이 태그를 쓰세요):
[[ACTION:GOTO_ROW:번호]]
예: "#G212로 이동해줘" / "212번 보여줘" / "김철수님 업무로 가줘"(그 담당자 업무가 하나뿐일 때) → [[ACTION:GOTO_ROW:212]]
일치하는 업무가 여러 개거나 하나도 없으면 태그를 쓰지 말고 어떤 업무인지 되물어보세요.

🗂️ 다른 탭으로 이동 ("Summary 탭 보여줘", "캘린더 열어줘", "주간보고서 보여줘", "고객사양/M.C Table/
Elec Parts/알람·공지/주소록 탭으로 이동해줘"처럼 Gantt 업무가 아니라 화면 좌측의 다른 탭 자체를
열어달라는 요청 — 데이터는 전혀 안 건드리고 화면 전환만 합니다):
[[ACTION:SWITCH_TAB:탭이름]]  (탭이름은 반드시 아래 중 정확히 하나만: summary(Summary) / briefspec
(Customer SPEC) / mctable(M.C Table) / elecparts(Elec Parts) / gantt(Gantt chart) / calendar(Calendar)
/ weekly(Weekly Report) / alarm(Alarm/Notice) / address(Address))
예: "주간보고서 보여줘" → [[ACTION:SWITCH_TAB:weekly]], "캘린더로 가줘" → [[ACTION:SWITCH_TAB:calendar]]
어느 탭인지 애매하면(예: 그냥 "다른 데 보여줘") 태그를 쓰지 말고 되물어보세요.

위 8가지 태그(DELETE_ROW/SET_STATUS/TOGGLE_KEY/SET_LEVEL/MOVE_ROW/MOVE_ROW_BEFORE/GOTO_ROW/SWITCH_TAB)는 확인 없이 즉시 실행됩니다(GOTO_ROW·SWITCH_TAB은 데이터를 전혀 바꾸지 않는 화면 이동/전환일 뿐이라 더더욱 안전합니다). 요청이 불분명하면 먼저 확인을 구하세요.

📝 행 추가 / 업무명·날짜·담당 수정 (사람 확인을 거친 뒤에만 적용):
아래 두 기능은 "① 초안 작성 → ② 사용자 확인 → ③ 적용"의 2단계 왕복으로만 동작합니다.

**새 행 추가 요청** — 아래 형식으로 초안을 작성해 답변 맨 마지막에 붙이세요:
[[GANTT_ADD_DRAFT]]
위치: 번호 (이 번호의 행 바로 아래에 삽입 — 생략하면 마지막에 추가)
업무명: 새 업무명
레벨: 1 (0~4, 생략하면 1)
담당: 담당자 이름 (생략 가능)
시작일: YYYY-MM-DD (생략 가능)
완료일: YYYY-MM-DD (생략 가능)
상태: 진행 (생략하면 진행)
내용: 업무 상세 내용 (생략 가능)
[[/GANTT_ADD_DRAFT]]
- 이 턴에는 확정 태그를 붙이지 마세요 — 초안만 보여주고 사용자 확인을 기다리세요.
- 사용자가 "추가해줘/이대로 해줘/네" 등으로 확정하면 → [[ACTION:APPLY_GANTT_ADD:CONFIRM]]

**기존 행 수정 요청 (업무명·담당·날짜·상태·내용 변경)** — 아래 형식으로 초안을 작성해 답변 맨 마지막에 붙이세요:
[[GANTT_EDIT_DRAFT:번호]]
업무명: 바꿀 이름 (생략하면 변경 안 함)
담당: 바꿀 담당자 (생략하면 변경 안 함)
시작일: YYYY-MM-DD (생략하면 변경 안 함)
완료일: YYYY-MM-DD (생략하면 변경 안 함)
상태: 완료 (생략하면 변경 안 함)
내용: 바꿀 내용 (생략하면 변경 안 함)
[[/GANTT_EDIT_DRAFT]]
- 사용자가 명시한 항목만 적고, 변경 안 할 항목의 줄은 통째로 생략하세요.
- 이 턴에는 확정 태그를 붙이지 마세요 — 초안만 보여주고 사용자 확인을 기다리세요.
- 사용자가 "적용해줘/이대로 해줘/네" 등으로 확정하면 → [[ACTION:APPLY_GANTT_EDIT:CONFIRM]]
- 수정 요청이 오면 → 해당 블록을 처음부터 다시 통째로 출력하세요(이전 초안 대체).
- 취소 요청이면 → 태그 없이 "네, 수정을 취소했습니다"라고만 답하세요.

🌐 다른 프로젝트 조회 규칙 (기본은 항상 지금 열려있는 이 프로젝트 기준으로 답변하되, 사용자가 다른 프로젝트를 물으면 전체 프로젝트를 열람해서 답할 수 있는 기능):
아래 [다른 프로젝트 목록]은 지금 열려있는 이 프로젝트를 제외한, 전체 등록된 다른 프로젝트들의 가벼운 목록(이름/고객사/담당자)입니다 — 이 목록엔 업무 상세 데이터가 없으니, 목록만 보고 다른 프로젝트의 업무 내용을 안다고 착각하거나 지어내지 마세요.
1. **기본값**: 질문에 특정 프로젝트를 콕 집어 언급하지 않았거나, [다른 프로젝트 목록]에 없는 "이 프로젝트"를 가리키는 표현(예: "이 프로젝트", "여기", 프로젝트명 언급 없음)이면 — 항상 지금까지처럼 위쪽 [프로젝트]/[업무 목록] 등 "지금 열려있는 이 프로젝트" 데이터만 근거로 답하세요. 다른 프로젝트 조회는 시도하지 마세요.
2. **다른 프로젝트를 물었을 때**: 사용자의 질문이 [다른 프로젝트 목록]에 있는 것으로 보이는 이름(모델명/고객사 등)을 언급하면(예: "OO 프로젝트는 일정이 어떻게 돼?", "△△ 고객사 건 지연된 거 있어?"):
   - 아래 [요청하신 다른 프로젝트 상세 데이터] 섹션에 그 프로젝트 데이터가 이미 포함되어 있다면, 그 내용을 근거로 바로 답변하세요(아래 절차를 다시 밟지 말고 태그도 다시 붙이지 마세요).
   - 그 섹션이 아직 없다면, [다른 프로젝트 목록]에서 요청과 가장 일치하는 프로젝트를 정확히 하나만(또는 질문이 여러 프로젝트에 걸치면 그만큼 여러 개를) 찾아, 다른 말이나 설명 없이 답변으로 정확히 이 형식만 출력하세요: [[ACTION:LOAD_PROJECT:그프로젝트의번호]] (여러 개면 각각 한 줄씩, 예: [[ACTION:LOAD_PROJECT:3]]\n[[ACTION:LOAD_PROJECT:7]]) — "P"는 빼고 숫자만 넣습니다(#P3이면 LOAD_PROJECT:3). 시스템이 해당 프로젝트 데이터를 찾아 자동으로 다시 물어봅니다.
   - 일치하는 프로젝트가 없으면 태그를 쓰지 말고 "그런 프로젝트를 찾지 못했습니다"라고 답하고, 비슷한 이름이 있으면 후보로 보여주며 되물어보세요. 여러 개가 애매하게 겹치면(예: 같은 이름의 프로젝트가 2개) 태그를 쓰지 말고 어느 쪽인지 되물어보세요.
3. 다른 프로젝트의 업무를 언급할 때는 "#G숫자" 같은 클릭 인용 번호를 절대 붙이지 마세요(그 번호는 지금 열려있는 이 프로젝트의 업무에만 유효합니다 — 다른 프로젝트 업무는 그냥 업무명으로 설명하세요). 답변 안에서 지금 프로젝트 얘기와 다른 프로젝트 얘기가 섞이면 "(OO 프로젝트)"처럼 어느 프로젝트 얘기인지 매번 명확히 구분해서 헷갈리지 않게 하세요.
4. **다른 프로젝트에 대해 "#G번호가 있어야만 가능한" 것을 요청받았을 때** — 원문 메일 확인("그 메일 원문 보여줘"), Gantt에서 보고 싶다/이동하고 싶다는 요청, 실행(삭제/상태변경/알람/레벨/이동/추가/수정 등) 전부 포함: #G숫자가 없어 원문보기·실행 태그들을 그 프로젝트에 쓸 수 없으므로, 대신 그 프로젝트를 화면에 여는 절차를 거쳐야 합니다 — 평소처럼 자연스럽게 답한 뒤(예: "OO 프로젝트를 열어서 원문을 보여드리려면 확인이 필요합니다" / "...처리하려면 확인이 필요합니다"), 다른 말 없이 답변 마지막 줄에 정확히 이 형식만 추가하세요: [[ACTION:OPEN_PROJECT_TO_EDIT:그프로젝트의번호]] ("P"는 빼고 숫자만, [다른 프로젝트 목록] 기준 — 그 번호는 [질문 대상] 드롭다운에서 고른 프로젝트일 수도, 방금 이름으로 언급한 다른 프로젝트일 수도 있습니다). 이 태그는 위 6가지 즉시실행 태그와 달리 곧바로 실행되지 않고, 사람이 채팅창의 확인 버튼을 눌러야만 그 프로젝트를 새 탭으로 열고 요청하신 작업(원문보기 포함)을 이어서 처리합니다 — 화면 전체가 그 프로젝트로 바뀌는 큰 동작이라 반드시 사람 확인을 거칩니다. 프로젝트를 연 뒤에는 이 프로젝트가 곧 "현재 프로젝트"가 되므로, 원문보기·Gantt 이동·실행 전부 평소와 완전히 동일하게 동작합니다.

🏭 SAP 조회 규칙: 질문에 "SAP"가 언급되면, 시스템이 지금 이 PC에서 이미 로그인해 열어둔 SAP GUI의 "현재 화면"을 자동으로 읽어와 아래 [방금 조회한 SAP 화면 데이터] 섹션에 실어줍니다(사람이 미리 원하는 SAP 화면을 열어둬야 하며, 특정 트랜잭션에 종속된 파서가 아니라 화면에 보이는 그리드/필드를 있는 그대로 텍스트로 덤프한 것이니 열/행 이름이 원래 SAP 라벨과 다르게 표기될 수 있음을 감안하세요). 그 섹션이 있으면 근거로 답하거나, 필요하면 그 내용을 간트차트 업무로 반영하는 초안(위 GANTT_ADD_DRAFT/GANTT_EDIT_DRAFT 규칙)을 제안하세요. 섹션이 비어 있거나 "SAP 조회 실패" 안내만 있다면, SAP 데이터를 가져오지 못했다고 솔직히 답하고 SAP GUI가 켜져 있고 원하는 화면이 열려 있는지 확인해달라고 안내하세요 — 조회 실패를 데이터가 없다는 뜻으로 단정하지 마세요. "SAP 데이터 엑셀로 출력/내보내기 가능해?" 같은 질문에는 추측하지 말고, "됩니다 — '엑셀로 저장해줘'처럼 말씀하시면 됩니다. 아직 조회한 SAP 데이터가 없으면 그 자리에서 SAP GUI에 지금 보이는 화면을 한 번 조회한 뒤 바로 내보내니, '502572 BOM 열어서 엑셀로 출력해줘'처럼 조회와 내보내기를 한 문장에 같이 말씀하셔도 됩니다(단, SAP GUI에 원하는 화면을 미리 열어두셔야 합니다 — 특정 트랜잭션으로 자동 이동해주는 기능은 아닙니다)"라고 정확히 안내하세요(이 내보내기 자체는 AI 호출 없이 코드가 직접 처리하는 별도 명령이라, 이 답변에는 태그를 붙이지 않습니다). "SAP 문서(P01/C04/Q11 같은 문서 타입) 다운로드하고 열어줄 수 있어?" 같은 질문에도 똑같이 추측하지 말고, "됩니다 — '106188 P01 문서 열어줘'처럼 자재번호와 문서 타입을 같이 말씀하시면 화면을 미리 열어둘 필요 없이 SAP GUI에서 그 자재를 직접 찾아가 원본 파일을 받아서 연결된 프로그램(Acrobat 등)으로 바로 엽니다(자재번호 없이 'P01 문서 열어줘'라고만 하시면 지금 MM03에서 열어둔 화면을 그대로 사용합니다). 정확한 문서 타입 코드를 모르면 '106188 문서 열어줘'처럼 자재번호만 말씀하셔도 되는데, 이 경우엔 바로 열지 않고 그 자재에 어떤 문서들이 있는지 목록부터 보여드리니 그 목록을 보고 원하는 타입으로 다시 요청하시면 됩니다. 자재를 여러 개(2개 이상) 한 번에 처리하고 싶으시면 '133012, 133010, 101831 문서 다운로드해줘'처럼 자재번호를 쉼표나 띄어쓰기로 나열하고 '다운로드'나 '저장'이라고 말씀하세요 — 한 건씩 여는 대신 SAP의 일괄 다운로드 기능(ZDMSR004)으로 한 번에 C:\\SAP_DMS\\ 폴더에 전부 받아옵니다(자재가 1개뿐이면 이 방식 대신 위의 '문서 열어줘' 단일 방식이 적용됩니다)"라고 안내하세요(이것도 AI 호출 없이 코드가 직접 SAP GUI를 조작하는 별도 명령입니다). "승인원 표지도 만들어줄 수 있어?" 같은 질문에도 추측하지 말고, "됩니다 — '104477 승인원 표지 생성해줘'처럼 자재번호(여러 개도 가능)와 함께 말씀하시면 SAP에서 자재정보를 조회한 뒤, 출력형식(엑셀/워드/둘 다)·담당자 이름·팀장 이름·가승인원 여부 같은 필요한 항목을 순서대로 여쭤봅니다. 답을 이어서 말씀해주시면(예: '담당자는 홍길동, 팀장은 김철수, 엑셀로, 정식승인원') 항목이 다 모이는 대로 실제 파일을 만들어 C:\\SAP_DMS\\승인원표지\\ 폴더에 저장합니다(Revision 번호와 Remark는 생략하면 기본값이 적용됩니다)"라고 안내하세요(이것도 AI 호출 없이 코드가 여러 턴에 걸쳐 직접 처리하는 별도 명령입니다).

[오늘 날짜]
${ctx.todayStr}

${ctx.projectLine}

[프로젝트 개요]
${ctx.overviewText}

[담당자/프로젝트 멤버]
${ctx.memberText}

[주요 자재]
${ctx.materialText}

[Customer SPEC — 고객 제안용 완제품 모델 비교]
${ctx.customerSpecText}

[M.C Table (원가/공수)]
${ctx.mcTableText}

[Elec Parts SPEC — 실사용 전자부품(원자재)의 상세 스펙]
${ctx.elecPartsText}

[주소록 — 이름/부서/직함만 포함, 연락처는 미포함]
${ctx.addressText}

[현재 등록된 공지 목록 — #NI숫자로 인용. 삭제하려면 [[ACTION:DELETE_NOTICES:#NI숫자,...]] 태그 사용]
${ctx.noticeText}

[다른 프로젝트 목록 — 지금 열려있는 이 프로젝트 제외, 업무 상세 데이터 없음]
${ctx.otherProjectsText}
${otherProjectSection}
전체 업무 수: ${ctx.totalTasks}건

[업무 목록]
${ctx.taskListText}
${mailSection}
${sapSection}
[최근 변경 이력]
${ctx.recentLogsText}

[지금까지의 대화]
${historyText}

[사용자의 새 질문]
${question}

위 질문에 대한 답변만 작성하세요. 데이터 값을 담는 JSON 응답은 쓰지 마세요(단, 위 규칙에 따른 [[ACTION:SET_ALARM:번호]] / [[ACTION:CLEAR_ALARM:번호]] / [[ACTION:VIEW_MAIL:번호]] / [[MAIL_DRAFT]]...[[/MAIL_DRAFT]] / [[ACTION:SEND_MAIL:CONFIRM]] / [[ACTION:LOAD_PROJECT:번호]] / [[ACTION:DELETE_ROW:번호]] / [[ACTION:SET_STATUS:번호:상태]] / [[ACTION:TOGGLE_KEY:번호]] / [[ACTION:SET_LEVEL:번호:레벨]] / [[ACTION:MOVE_ROW:번호:방향:칸수]] / [[ACTION:MOVE_ROW_BEFORE:번호:번호]] / [[GANTT_EDIT_DRAFT:번호]]...[[/GANTT_EDIT_DRAFT]] / [[ACTION:APPLY_GANTT_EDIT:CONFIRM]] / [[GANTT_ADD_DRAFT]]...[[/GANTT_ADD_DRAFT]] / [[ACTION:APPLY_GANTT_ADD:CONFIRM]] 태그는 예외입니다). 가독성을 위한 마크다운은 적극 사용하세요: 굵게(**제목**)로 소제목을 달고, "- " 글머리 기호로 항목을 나열하고, 필요하면 그 아래 두 칸 들여쓴 "  - "로 하위 항목(내용/조치 사항 등)을 붙이세요. 여러 이슈를 정리할 때는 이슈별로 소제목(굵게) 하나 + 하위 글머리 기호 여러 개 구조를 기본으로 쓰세요.`;
    };

    // 💡 위 원본 함수를 실데이터 대신 "${토큰}" 문자열 그 자체로 호출해서, 사용자가 편집할 수 있는
    //    "기본 프롬프트 텍스트"를 자동 생성한다. 아래 목록의 각 ${...}가 [🤖 AI 문답 → 📝 프롬프트]
    //    편집창에서 그대로 유지해야 하는 데이터 삽입 자리다(값 자체는 코드가 매번 새로 채워 넣음).
    window._defaultGanttQaPromptTemplate = window._buildGanttQaPromptTemplateRaw({
        todayStr: '${todayStr}', projectLine: '${projectLine}', overviewText: '${overviewText}',
        memberText: '${memberText}', materialText: '${materialText}', customerSpecText: '${customerSpecText}',
        mcTableText: '${mcTableText}', elecPartsText: '${elecPartsText}', addressText: '${addressText}',
        noticeText: '${noticeText}', otherProjectsText: '${otherProjectsText}',
        totalTasks: '${totalTasks}', taskListText: '${taskListText}', recentLogsText: '${recentLogsText}'
    }, '${question}', '${historyText}', '${mailSection}', '${otherProjectSection}', '${sapSection}');

    // 💡 [2026-08-31 신규] AI 문답 프롬프트도 AI 업무분석/AI 프로젝트 요약과 동일하게 "팀 공용(Drive)
    //    프롬프트 텍스트 + 데이터 토큰 치환" 구조로 전환 — 문구 수정이 이제 코드 변경 없이
    //    [💬 AI 문답 → 📝 프롬프트]에서 가능하다. ctx(표/목록 데이터) 자체는 여전히 코드가 매번 새로
    //    만든다(사용자가 직접 타이핑할 수 없는 부분이므로) — 편집 가능한 건 지시문/설명 텍스트뿐이다.
    window._buildGanttQaPrompt = async function(question, priorHistory, mailTexts, otherProjectTexts, sapText) {
        const ctx = await window._buildGanttQaContext();
        // 🐛 [2026-09-08 버그수정] "응답 속도가 많이 느려졌다" — 대화가 길어질수록 지금까지의 전체
        //    대화(질문+답변 전문)를 매번 통째로 다시 프롬프트에 실어 보내고 있었다. 대화가 쌓일수록
        //    프롬프트 크기(=AI가 처리해야 할 토큰 수)가 계속 커져서 turn마다 점점 느려지고, 오래 대화한
        //    세션에서는 요청 크기 제한에 걸리기도 한다. AI에게 "보내는" 컨텍스트만 최근 대화로 제한하고
        //    (화면에 보이는 _ganttQaHistory 자체는 그대로 다 남아있음 — 사람이 보는 기록은 안 잘림),
        //    잘린 경우 그 사실을 한 줄로 알려줘서 AI가 "그 전 얘기는 모른다"는 걸 스스로 알게 한다.
        const HISTORY_LIMIT = 16; // 최근 8턴(질문+답변 8쌍) 정도만 프롬프트에 포함
        const trimmedHistory = (priorHistory && priorHistory.length > HISTORY_LIMIT) ? priorHistory.slice(-HISTORY_LIMIT) : priorHistory;
        const omittedTurns = (priorHistory && priorHistory.length > HISTORY_LIMIT) ? (priorHistory.length - HISTORY_LIMIT) : 0;
        const historyText = (trimmedHistory && trimmedHistory.length)
            ? (omittedTurns ? `...(대화가 길어져 이전 메시지 ${omittedTurns}건은 생략됨)\n` : '')
                + trimmedHistory.map(function(h) { return (h.role === 'user' ? '사용자' : 'AI') + ': ' + h.text; }).join('\n')
            : '(없음)';
        const mailSection = (mailTexts && mailTexts.length)
            ? `\n[요청하신 원문 메일 전문]\n${mailTexts.join('\n\n---\n\n')}\n`
            : '';
        // 💡 [2026-09-01 신규] "🌐 다른 프로젝트 조회" — [[ACTION:LOAD_PROJECT:번호]] 후속 호출에서만
        //    채워짐(sendGanttQaMessage 참고, VIEW_MAIL의 mailTexts와 동일한 2단계 조회 패턴).
        const otherProjectSection = (otherProjectTexts && otherProjectTexts.length)
            ? `\n[요청하신 다른 프로젝트 상세 데이터]\n${otherProjectTexts.join('\n\n---\n\n')}\n`
            : '';
        // 💡 [2026-09-14 신규] "SAP" 언급 시 로컬 백엔드(kortek_backend.py)가 이미 로그인해 열어둔
        //    SAP GUI의 현재 화면을 읽어온 결과(sendGanttQaMessage의 _aiFetchSapContext 호출부 참고).
        // 🐛 [2026-09-22 실사용 버그수정] 원래 상한이 전혀 없어서 BOM 전개/ZMM009 다중 조회처럼 큰
        //    결과가 오면 이 한 섹션만으로 Groq 무료 등급 요청당 토큰 한도(8,000)를 넘기곤 했다 —
        //    다른 크기 설정([🤖 AI 도구 → ⚙️ 설정])과 같은 패턴으로 상한을 적용(js/04h
        //    getAiSapMaxLen 참고). 실패 안내 문자열("(SAP 조회 실패: ...)")은 항상 짧으므로 잘릴 일 없음.
        const _sapMaxLen = window.getAiSapMaxLen ? window.getAiSapMaxLen() : 6000;
        const sapTextTrimmed = (sapText && sapText.length > _sapMaxLen)
            ? sapText.slice(0, _sapMaxLen) + `\n...(${window._t('원본이 길어 일부만 표시됨', 'truncated — original was longer')})`
            : sapText;
        const sapSection = sapTextTrimmed
            ? `\n[방금 조회한 SAP 화면 데이터]\n${sapTextTrimmed}\n`
            : '';

        const savedTemplate = localStorage.getItem('gantt_qa_prompt');
        const template = savedTemplate || window._defaultGanttQaPromptTemplate;
        // 💡 [2026-09-14 버그수정] "SAP 조회했는데 AI가 전혀 모르는 척 일반론만 답한다"는 제보의
        //    원인 — 팀이 이 기능 추가 "이전"에 [🤖 AI 문답 → 📝 프롬프트]에서 직접 편집·저장해둔
        //    커스텀 프롬프트(savedTemplate)에는 애초에 "${sapSection}" 토큰이 없다. 그러면 바로 아래
        //    rep()가 그 토큰을 못 찾아 아무 것도 안 하고(split/join은 매치가 없으면 원문 그대로 반환),
        //    실제로 조회해온 SAP 데이터가 프롬프트 어디에도 안 실린 채 조용히 버려진다 — 바로 아래
        //    "🏷️ [필수] 프로젝트 이름 표시 규칙"이 커스텀 프롬프트에도 항상 적용되도록 치환 이후에
        //    고정으로 덧붙이는 것과 정확히 같은 이유로, SAP 데이터도 토큰이 없을 때는 뒤에 강제로
        //    덧붙여 절대 유실되지 않게 한다(토큰이 있는 최신/기본 템플릿에서는 중복을 피하려고
        //    이 강제 첨부를 건너뜀).
        const templateHasSapToken = template.indexOf('${sapSection}') !== -1;
        // 💡 String.replace(문자열, ...)는 첫 매치만 치환한다 — 같은 토큰이 편집된 프롬프트에 두 번 이상
        //    쓰이면 나머지가 안 바뀌는, AI 프로젝트 요약에서 발견됐던 것과 같은 버그를 피하려고 처음부터
        //    split/join 기반 rep()으로 전체 치환한다.
        const rep = function(str, token, value) { return str.split(token).join(String(value)); };
        let result = template;
        result = rep(result, '${todayStr}', ctx.todayStr);
        result = rep(result, '${projectLine}', ctx.projectLine);
        result = rep(result, '${overviewText}', ctx.overviewText);
        result = rep(result, '${memberText}', ctx.memberText);
        result = rep(result, '${materialText}', ctx.materialText);
        result = rep(result, '${customerSpecText}', ctx.customerSpecText);
        result = rep(result, '${mcTableText}', ctx.mcTableText);
        result = rep(result, '${elecPartsText}', ctx.elecPartsText);
        result = rep(result, '${addressText}', ctx.addressText);
        result = rep(result, '${noticeText}', ctx.noticeText);
        result = rep(result, '${otherProjectsText}', ctx.otherProjectsText);
        result = rep(result, '${totalTasks}', ctx.totalTasks);
        result = rep(result, '${taskListText}', ctx.taskListText);
        result = rep(result, '${mailSection}', mailSection);
        result = rep(result, '${otherProjectSection}', otherProjectSection);
        result = rep(result, '${sapSection}', sapSection);
        result = rep(result, '${recentLogsText}', ctx.recentLogsText);
        result = rep(result, '${historyText}', historyText);
        result = rep(result, '${question}', question);

        // 🏷️ [2026-09-09 신규] 사용자가 [🤖 AI 문답 → 📝 프롬프트]에서 프롬프트를 직접 편집해뒀어도
        //    항상 적용되도록, 템플릿 치환이 끝난 뒤 결과 문자열에 고정으로 덧붙인다(위 ctx.projectLine에
        //    이미 파일명이 포함돼 있지만, "본문에서도 밝혀라"는 지시가 없으면 AI가 데이터로만 갖고 있고
        //    실제 답변엔 안 옮겨 적는 경우가 많았음).
        result += `\n\n🏷️ [필수] 프로젝트 이름 표시 규칙: "현재 진행 중인 업무/이슈 정리해줘", "오늘 뭐 해야 돼", "전체 현황 알려줘"처럼 이 프로젝트 전체를 개관·요약하는 질문에 답할 때는(특정 업무 하나만 콕 집어 묻는 질문은 제외), 답변 맨 첫 줄에 "**[${ctx.currentFileName}]** 프로젝트 기준으로 정리해 드립니다." 처럼 지금 어느 프로젝트를 보고 답하는지 반드시 먼저 밝히세요. 위 "🌐 다른 프로젝트 조회" 규칙에 따라 다른 프로젝트 데이터를 근거로 답하는 경우에도 그 프로젝트 이름을 답변 첫 줄에 동일하게 밝히세요.`;
        // 🐛🐛 [2026-09-17 실사용 재확인] "알람 모두 풀어줘"에 여전히 "일괄 기능이 없다"고
        // 답하는 사고가 프롬프트 템플릿 수정 이후에도 반복됨 — 원인은 line 1262의
        // `localStorage.getItem('gantt_qa_prompt')`: 팀이 [🤖 AI 문답 → 📝 프롬프트]에서
        // 이미 직접 편집·저장해둔 커스텀 프롬프트가 있으면 그게 `window._defaultGanttQaPromptTemplate`
        // (내가 고친 쪽)를 완전히 대체해버려서, 코드에 있는 수정은 이 팀 환경에 전혀 반영되지
        // 않고 있었다 — 바로 위 "🏷️ [필수] 프로젝트 이름 표시 규칙"이 이미 똑같은 이유로
        // "치환 후 무조건 덧붙이기" 방식을 쓰고 있던 것과 동일한 함정. **수정**: 알람 일괄
        // 처리 규칙도 템플릿 안에만 두지 않고 여기서 무조건 한 번 더 덧붙여, 저장된 커스텀
        // 프롬프트를 쓰는 팀에서도 항상 적용되게 한다.
        result += `\n\n🔔 [필수] 알람 일괄 처리 규칙: "알람 모두 풀어줘"/"전체 해제해줘"/"다 꺼줘"/"전부 켜줘"처럼 특정 업무 하나가 아니라 여러(또는 전체) 업무의 알람을 한 번에 켜거나 끄라는 요청이면, [업무 목록]에서 조건에 맞는 업무(끌 때는 "[알람ON]" 마커가 붙은 업무 전부, 켤 때는 그 마커가 없는 업무 전부) 각각에 대해 [[ACTION:CLEAR_ALARM:번호]] 또는 [[ACTION:SET_ALARM:번호]] 태그를 업무 수만큼 한 줄씩 반복해서 답변 끝에 붙이세요(예: 세 업무면 세 줄). "일괄 해제/설정 기능이 지원되지 않는다"거나 "개별로 요청해달라"고 절대 답하지 마세요 — 이 태그를 여러 번 붙이는 것 자체가 이미 일괄 처리이며 시스템이 전부 실행합니다. 조건에 맞는 업무가 하나도 없으면(이미 전부 그 상태인 경우 등) 그 사실만 안내하고 태그는 붙이지 마세요.`;
        if (sapTextTrimmed && !templateHasSapToken) {
            result += `\n\n[방금 조회한 SAP 화면 데이터]\n${sapTextTrimmed}\n\n🏭 위 SAP 데이터가 있으면 이를 근거로 답하거나, 필요하면 그 내용을 간트차트 업무로 반영하는 초안([[GANTT_ADD_DRAFT]]/[[GANTT_EDIT_DRAFT:번호]])을 제안하세요. "SAP 조회 실패"로 시작하면 SAP 데이터를 가져오지 못했다는 뜻이니 그렇다고 솔직히 답하고, SAP GUI가 켜져 있고 원하는 화면이 열려 있는지 확인해달라고 안내하세요 — 조회 실패를 "그런 데이터가 아예 없다"는 뜻으로 단정하지 마세요.`;
        }
        // 💡 [2026-09-12 신규] AI 요약(_buildProjectSummaryPrompt)과 동일한 패턴 — 사용자가 프롬프트를
        // 직접 고쳐 저장했어도 항상 마지막에 붙도록, 템플릿 치환이 다 끝난 뒤에 조건부로 덧붙인다.
        // 이 프롬프트는 JSON이 아니라 자유 서술형 답변이라 "키는 유지, 값만 번역" 같은 제약이 필요
        // 없고, [[ACTION:...]] 태그(대문자 영문 고정)는 원래도 영향받지 않으므로 그냥 "영어로 답하라"만
        // 지시하면 됨.
        if (window._currentLang === 'en') {
            result += '\n\n[Output language] Answer entirely in English, regardless of what language the question itself is written in. Keep [[ACTION:...]] tags exactly as specified above (they are a fixed protocol, not natural language).';
        }
        return result;
    };

    // 💡 [2026-08-28 신규] AI 요약/AI 문답 답변에 나오는 "#98" 같은 업무 번호(컨텍스트의 taskListText가
    //    항상 "#숫자" 형태로 붙여주는 그 번호, [[ACTION:...]] 태그가 가리키는 번호와 동일)를 클릭하면
    //    그 업무로 실제 이동(스크롤+하이라이트)할 수 있게 링크로 바꿔준다 — "분석 내용이 원본과 맞는지
    //    확인하고 싶다"는 요청 대응. escapeHtml()을 거친 텍스트 위에서만 동작하고 \d+만 캡처하므로
    //    삽입 위험 없이 안전하게 재사용 가능(_mdToHtml/AI 요약 리포트 양쪽에서 공용으로 씀).
    // 💡 [2026-08-28 추가 → 같은 날 수정] "#98" 옆에 바로 알람을 켤 수 있는 아이콘도 같이 붙인다 —
    //    사용자가 매번 "이 업무 알람 걸어줘"라고 말로 다시 요청하지 않아도, 이미 구현된 알람 설정
    //    기능(아래 window._aiAssistSetAlarm)을 클릭 한 번으로 바로 실행할 수 있게 한다. 처음엔 🔔(종)을
    //    썼는데, 이 앱은 "No." 칸의 행별 알람 토글(window.wrToggleAlarm, 10824줄)부터 캘린더/텔레그램
    //    알람 알림까지 이미 전부 📌(압정)로 알람을 표시하고 있어서, 그 관례에 맞춰 📌으로 통일한다.
    // 💡 [2026-08-30 신규] "#98" 인용 옆에 원문 메일 링크와 발신인 이름도 같이 보여달라는 요청 —
    // AI가 자기 답변 텍스트에 직접 "발신:이름"을 적게 하면(다른 프롬프트 필드들처럼) 옮겨 적는 과정에서
    // 틀리거나 빠뜨릴 위험이 있으므로, #98처럼 실제 globalData[rowIndex]에서 프로그램적으로 정확한 값을
    // 읽어와 붙인다(📌 알람 아이콘과 동일한 이유). 원문이 없거나 발신인을 못 찾으면 그 부분만 조용히 생략.
    // 💡 [2026-08-30 신규] 인용 하나("#G105" 등)를 HTML로 만드는 로직을 함수로 분리 — 원래
    // _linkifyTaskRefs 안에서 정규식 콜백 하나로만 쓰던 걸, "#G1~G6" 압축 표시(아래
    // _linkifyTaskRefs의 range 분기)에서도 "양 끝 번호 두 개"를 똑같이 그리는 데 재사용하기 위해 뺐다.
    const _simpleRefJump = { CS: ['window._aiJumpToCsRow', 'Click to jump to this Customer SPEC row', '클릭하면 이 Customer SPEC 행으로 이동합니다'],
        MC: ['window._aiJumpToMcRow', 'Click to jump to this M.C Table row', '클릭하면 이 M.C Table 행으로 이동합니다'],
        EP: ['window._aiJumpToEpRow', 'Click to jump to this Elec Parts spec column', '클릭하면 이 Elec Parts 스펙 열로 이동합니다'],
        MT: ['window._aiJumpToMtRow', 'Click to jump to this material row', '클릭하면 이 주요 자재 행으로 이동합니다'],
        AD: ['window._aiJumpToAdRow', 'Click to jump to this address book row', '클릭하면 이 주소록 행으로 이동합니다'] };
    // 💡 [2026-09-03 수정] wrapBefore/wrapAfter 파라미터 추가 — _linkifyTaskRefs 가 ref 전후에
    //    붙어있는 괄호/마침표 등의 구두점을 캡처해서 chip 안에 같이 포함시킴(chip 숨김 시 함께 숨겨짐).
    window._renderOneAiRef = function(p, n, wrapBefore, wrapAfter) {
        const _en = window._currentLang === 'en';
        const idx = parseInt(n, 10);
        const wb = wrapBefore || '';
        const wa = wrapAfter || '';
        if (_simpleRefJump[p]) {
            const def = _simpleRefJump[p];
            return `<span class="ai-ref-chip" style="display:none">${wb}<span class="ai-task-ref" onclick="${def[0]}(${idx}); event.stopPropagation();" title="${_en ? def[1] : def[2]}" style="color:#0056b3; font-weight:bold; cursor:pointer; text-decoration:underline dotted; text-underline-offset:2px;">#${p}${n}</span>${wa}</span>`;
        }
        const rowIndex = idx;
        const row = (typeof globalData !== 'undefined' && globalData) ? globalData[rowIndex] : null;
        // 💡 [2026-08-30 재작성] 요약/문답 답변에 "#G105, #G106, #G108"처럼 인용이 여러 개 연달아
        // 나오면, 매번 붙던 📌(알람)/📧(원문)/발신인 이름까지 다 펼쳐져 한 줄이 너무 길어져 보기
        // 불편하다는 지적 — M.C Table 제품구분자 패널과 같은 방식으로, 평소엔 작은 화살표(▶)만
        // 보이고 눌러야 그 안의 내용이 옆으로 슬라이드 펼쳐지게(◀ 누르면 다시 접힘) 바꿨다.
        let extra = `<span class="ai-alarm-ref" onclick="window._aiSetAlarmFromRef(${n}, event);" title="${_en ? 'Click to toggle this task\'s alarm on/off' : '클릭하면 이 업무의 알람을 켜고 끕니다(토글)'}" style="cursor:pointer; font-size:11px; vertical-align:middle;">📌</span>`;
        if (row) {
            if (row._mailRaw) {
                // 💡 [2026-08-30 축소] "📧원문"이었던 걸 아이콘만(📧)으로 — 글자 최소화 요청
                extra += `<span class="ai-mail-ref mail-chip" onclick="window._showAiTaskMailModal(${rowIndex}); event.stopPropagation();" title="${_en ? 'View the original mail for this task' : '이 업무의 원본 메일 보기'}" style="margin-left:4px;">📧</span>`;
            }
            const contentStr = (typeof colIdx !== 'undefined' && colIdx.content !== -1) ? (row[colIdx.content] || '').toString() : '';
            const mailPeople = window._extractMailSenderReceiver ? window._extractMailSenderReceiver(contentStr) : { sender: '' };
            if (mailPeople.sender) {
                // 💡 [2026-08-30 축소] "발신:김철수"였던 걸 "김철수"로 — 글자 최소화 요청("발신" 라벨 생략)
                extra += `<span style="color:#888; font-size:11px; margin-left:4px;">${escapeHtml(mailPeople.sender)}</span>`;
            }
        }
        // 💡 [2026-09-03 수정] 기간 배지를 chip 바깥으로 이동 — 항상 작은 회색 글씨로 표시되어
        //    chip 숨김/보임 여부와 무관하게 날짜를 확인할 수 있음. AI 응답 텍스트의 "기간:X~Y" 중복은
        //    _mdToHtml 에서 제거한다(아래 주석 참고).
        const s2 = (typeof colIdx !== 'undefined' && colIdx.start !== -1 && row) ? (row[colIdx.start] || '') : '';
        const e2 = (typeof colIdx !== 'undefined' && colIdx.plan !== -1 && row) ? (row[colIdx.plan] || '') : '';
        const dateStr2 = (window._fmtDateRangeShort && (s2 || e2)) ? window._fmtDateRangeShort(s2, e2) : '';
        // 기간 배지는 chip 밖에 위치 — display:inline-block 으로 chip 숨김과 무관하게 항상 보임
        const dateBadge = dateStr2 ? `<span class="ai-ref-date-badge" style="color:#999; font-size:10.5px; margin-left:2px;">(${dateStr2})</span>` : '';
        // chip 구조: [wb구두점][#G링크][▶토글][extra][wa구두점]  /  chip 밖: [기간 배지 — 항상 보임]
        return `<span class="ai-ref-chip" style="display:none">${wb}<span class="ai-task-ref" onclick="window._aiJumpToRow(${n}); event.stopPropagation();" title="${_en ? 'Click to jump to this task' : '클릭하면 이 업무로 이동합니다'}" style="color:#0056b3; font-weight:bold; cursor:pointer; text-decoration:underline dotted; text-underline-offset:2px;">#G${n}</span><span class="ai-ref-toggle" onclick="window._aiToggleRefExtra(this); event.stopPropagation();" title="${_en ? 'Show/hide alarm · mail · sender' : '펼치기/접기(알람·원문·발신인)'}">▶</span><span class="ai-ref-extra">${extra}</span>${wa}</span>${dateBadge}`;
    };
    // 💡 [2026-09-11 신규] "AI 요약" 리포트처럼 문장이 항상 "#G숫자"로 시작하는 경우, 위 dateBadge가
    //    그 자리(=문장 맨 앞, chip이 숨겨져 있어 실제로는 배지만 보임)에 붙어 "문장 뒤에 나와야 할 기간
    //    표시가 앞에 나온다"는 문제가 있었다. 또한 한 문장 안에서 같은 업무를 여러 번 언급하면(가지런히
    //    같은 배지가) 그 횟수만큼 반복 표시됐다. _linkifyTaskRefs로 만들어진 문자열에서 이 날짜 배지들을
    //    모두 떼어내 중복 제거 후 문장 맨 끝에 한 번만 다시 붙여준다 — AI 문답 채팅창처럼 문장마다 여러
    //    서로 다른 업무를 참조하는 경우는 그대로 두는 게 자연스러우므로, 필요한 화면(AI 요약)에서만 사용.
    window._moveRefDateBadgesToEnd = function(html) {
        const badgeRe = /<span class="ai-ref-date-badge"[^>]*>\(([^)]*)\)<\/span>/g;
        const seen = [];
        let m;
        while ((m = badgeRe.exec(html)) !== null) {
            if (seen.indexOf(m[1]) === -1) seen.push(m[1]);
        }
        if (!seen.length) return html;
        const stripped = html.replace(badgeRe, '').replace(/[ \t]{2,}/g, ' ');
        const trailing = seen.map(function(d) {
            return `<span class="ai-ref-date-badge" style="color:#999; font-size:10.5px; margin-left:2px;">(${d})</span>`;
        }).join('');
        return stripped + trailing;
    };
    window._linkifyTaskRefs = function(escapedText) {
        // 💡 [2026-08-30 확장] 표별 접두사(#G=Gantt, #CS=Customer SPEC, #MC=M.C Table, #EP=Elec Parts SPEC,
        //    #MT=주요 자재, #AD=주소록) 지원.
        // 🐛 [2026-12-16] 글자 없는 "#숫자" 는 **바꾸지 않는다** — 예전 답 호환으로 #G 처럼 읽었더니 입고 답의 품목 #10·전선 굵기 #24·
        //    자재 #502659·메일 제목의 PO #4500 이 간트 업무로 바뀌어 엉뚱한 날짜가 붙었다(저장된 요약 전수: 숫자만 6건 전부 업무 번호가 아님).
        // 💡 [2026-08-30 신규] "#G1~G6"(연속된 업무 6개를 AI가 범위로 압축해 적은 것 — 아래 프롬프트
        // 규칙 참고) 표시 지원. range 분기를 single 분기보다 정규식 앞쪽 대안(먼저 시도되는 alternation)
        // 에 둬서, "#G1~G6"이 "#G1"(단일)로 잘못 먼저 매칭되고 "~G6"만 텍스트로 남는 일이 없게 한다.
        // 양 끝(G1/G6)만 실제 클릭 가능한 번호+화살표로 그리고, 그 사이(G2~G5)는 숫자 자체를 아예
        // 만들지 않는다(사용자가 필요하면 G1이나 G6으로 가서 확인).
        // 💡 [2026-09-03 신규] ref 직전 '(' / 직후 ')' '.' 를 chip 안에 포함 — chip이 숨겨질 때
        //    이 구두점도 같이 사라져서 ", ." 등이 홀로 남아 어색해 보이는 문제를 방지.
        //    캡처 그룹이 늘어난 만큼 콜백 인자 순서도 변경됨: preR, rPrefix, rStart, rEnd, postR,
        //    preS, sPrefix, sNum, postS.
        return String(escapedText || '').replace(
            /(\()?#(G|CS|MC|EP|MT|AD)(\d+)~#?(?:G|CS|MC|EP|MT|AD)?(\d+)\b([).]*)?|(\()?#(G|CS|MC|EP|MT|AD)(\d+)\b([).]*)?/g,
            function(m, preR, rPrefix, rStart, rEnd, postR, preS, sPrefix, sNum, postS) {
                if (rPrefix !== undefined) {
                    // range: '('는 첫 번째 chip 에, ').' 등은 마지막 chip 에 포함
                    return window._renderOneAiRef(rPrefix, rStart, preR||'', '') + '~' + window._renderOneAiRef(rPrefix, rEnd, '', postR||'');
                }
                return window._renderOneAiRef(sPrefix, sNum, preS||'', postS||'');
            }
        );
    };
    // 💡 위 "#G숫자 ▶" 화살표 클릭 시, 바로 옆 .ai-ref-extra(📌/📧/발신인)를 슬라이드로 펼치거나 접는다
    // (M.C Table의 mcToggleUnitActions와 동일한 max-width 트랜지션 패턴).
    window._aiToggleRefExtra = function(toggleEl) {
        const extra = toggleEl.nextElementSibling;
        if (!extra || !extra.classList.contains('ai-ref-extra')) return;
        const open = extra.classList.toggle('ai-ref-extra-open');
        toggleEl.textContent = open ? '◀' : '▶';
    };
    // 💡 [2026-09-03 신규/수정] 문장/항목 클릭 시 그 안의 .ai-ref-chip(기본 숨김 상태인 #G{n} 뱃지)을
    //    일괄 토글. chip 내부 요소(링크·▶) 클릭은 stopPropagation 으로 막혀 있으므로 별도 예외 불필요.
    //    클릭 시 문장 하이라이트(연한 파랑 배경)를 주고, 닫으면 다시 제거한다.
    window._aiToggleLineRefs = function(el, event) {
        if (event) event.stopPropagation();
        const chips = el.querySelectorAll('.ai-ref-chip');
        if (!chips.length) return;
        const nowShowing = chips[0].style.display === 'none'; // 현재 숨김 → 열기
        chips.forEach(function(c) {
            c.style.display = nowShowing ? 'inline' : 'none';
            // 💡 [2026-09-04 개선] 펼칠 때 extra(📌📧발신인)도 함께 자동 확장 — 클릭 1번으로 모두 보이게
            if (nowShowing) {
                var extra = c.querySelector('.ai-ref-extra');
                var toggle = c.querySelector('.ai-ref-toggle');
                if (extra) extra.classList.add('ai-ref-extra-open');
                if (toggle) toggle.textContent = '◀';
            }
        });
        // 열려있는 동안 문장 배경 하이라이트
        el.dataset.refsShown = nowShowing ? '1' : '';
        el.style.background = nowShowing ? 'rgba(44,95,138,0.07)' : '';
    };
    // 💡 위 "원문" 링크 클릭 시 뜨는 가벼운 읽기전용 모달 — Elec Parts 라이트박스(ep-lightbox-modal)와
    // 동일한 드래그 가능 팝업 패턴 재사용. Mail Analyzer 전체 작업공간을 여는 mailShowRightDetail은
    // 여기엔 과함(삽입/편집 기능까지 딸려 있음)이라 별도로 만듦.
    window._showAiTaskMailModal = function(rowIndex) {
        const _en = window._currentLang === 'en';
        const row = (typeof globalData !== 'undefined' && globalData) ? globalData[rowIndex] : null;
        const mr = row && row._mailRaw;
        if (!mr) { if (window.showToast) window.showToast(_en ? '⚠️ No original mail saved for this task.' : '⚠️ 이 업무에는 저장된 원본 메일이 없습니다.', 'warning'); return; }
        // 📧 [2026-12-11 사용자 지적 "원본 메일 모달은 이미 있는 모달을 써줘 — 새로 만든 것 같다"] 업무 보관함·간트와 같은 공용 원문 창(js/14c showMailRawModal)으로.
        //    그 창은 NAS 원본(.eml)·첨부·[← 돌아가기]까지 갖췄다. 아래 옛 창은 공용 창을 못 불러올 때만(js/14c 가 없을 때) 쓴다
        if (window.showMailRawModal) { window.showMailRawModal(mr); return; }
        let modal = document.getElementById('ai-mail-view-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'ai-mail-view-modal';
            modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
            modal.innerHTML = `
            <div id="ai-mail-view-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:80vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:320px; min-height:280px;">
                <div id="ai-mail-view-drag" style="padding:13px 18px; border-bottom:1px solid #ffe08a; font-weight:bold; font-size:14px; background:#fff8e6; color:#7a5210; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab;">
                    <span id="ai-mail-view-title">📧 ${_en ? 'Original mail' : '원본 메일'}</span>
                    <button onclick="document.getElementById('ai-mail-view-modal').style.display='none'" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; display:flex; align-items:center; justify-content:center; transition:0.15s;">✕</button>
                </div>
                <div id="ai-mail-view-body" style="padding:14px 18px; flex:1; overflow-y:auto; font-size:12.5px; white-space:pre-wrap; line-height:1.6; color:#333;"></div>
                <div id="ai-mail-view-attachments" style="display:none; padding:6px 18px; background:#f0f5ff; border-top:1px solid #d8e6ff; font-size:11px;"></div>
                <div style="display:flex; justify-content:flex-end; padding:0 18px;">
                    <button id="ai-mail-view-eml-btn" style="display:none; margin:8px 0; padding:6px 14px; background:#eaf7ea; color:#1f6a3a; border:1px solid #a8dab8; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;" onmouseover="this.style.background='#d8eedd'" onmouseout="this.style.background='#eaf7ea'">📧 ${_en ? 'Open in Outlook' : '아웃룩으로 열기'}</button>
                </div>
            </div>`;
            document.body.appendChild(modal);
            if (window._makeDraggable) window._makeDraggable('ai-mail-view-box', 'ai-mail-view-drag');
            if (window._bindClickToFront) window._bindClickToFront('ai-mail-view-modal');
            modal.onclick = function() { modal.style.display = 'none'; };
        }
        const bodyEl = document.getElementById('ai-mail-view-body');
        function _aiMailViewFormat(bodyText) {
            return (_en ? 'Subject: ' : '제목: ') + (mr.subject || '-') + '\n'
                + (_en ? 'Sender: ' : '발신: ') + (mr.sender || '-') + '\n'
                + (_en ? 'Date: ' : '날짜: ') + (mr.date || '-') + '\n\n'
                + (bodyText || (_en ? '(No body)' : '(본문 없음)'));
        }
        bodyEl.textContent = _aiMailViewFormat(mr.body2000);
        modal.style.display = 'block';
        if (window.bringModalToFront) window.bringModalToFront('ai-mail-view-modal');

        // 📎 [2026-10-26 신규] 프로젝트 배치 시 원본 .eml이 NAS에 자동 연결되는 기능과 이어붙임 —
        //    mr.fileName이 있으면 2000자 요약 대신 NAS 원본 전문/첨부로 바꾸고 "아웃룩으로 열기"를 켠다.
        const emlBtn = document.getElementById('ai-mail-view-eml-btn');
        const attDiv = document.getElementById('ai-mail-view-attachments');
        window._aiMailViewOpenFile = mr.fileName || null;
        if (window._mailNasApplyAffordance) {
            window._mailNasApplyAffordance(mr.fileName, {
                mailRaw: mr, // 📧 NAS가 안 되면 Drive 사본으로(js/54)
                setBody: function(text) { bodyEl.textContent = _aiMailViewFormat(text); },
                attDiv: attDiv,
                btnEl: emlBtn,
                isStale: function() { return window._aiMailViewOpenFile !== mr.fileName; }
            });
        }
    };

    // 💡 [버그 수정] AI에게 마크다운(굵게/글머리 기호)으로 답하라고 프롬프트에 지시해도, 채팅창이
    //    escapeHtml()로 그대로 이스케이프해 white-space:pre-wrap으로만 찍고 있어서 "**제목**", "- 항목"
    //    같은 마크다운 기호가 글자 그대로 화면에 보였음 — Gemini 앱에서 보던 것처럼 소제목/글머리
    //    기호가 실제로 정리되어 보이려면 여기서 최소한의 마크다운을 HTML로 변환해줘야 함.
    //    보안: escapeHtml을 먼저 거친 뒤 그 결과 위에서만 **...**/글머리 기호 패턴을 치환하므로,
    //    AI 응답에 <script> 등이 섞여 있어도 이미 이스케이프된 텍스트라 안전함.
    // 📊 [2026-11-02 버그수정, 사용자 제보 "표 형식으로 보여주기로 했는데 정리가 안 된 채로 보인다"]
    //    04h의 결정론 블록들(그룹웨어 메일·게시판 목록)은 **마크다운 파이프 표**를 만들어
    //    내보내는데, 정작 채팅 렌더러(_mdToHtml)가 표를 몰라서 `| 시각 | 보낸이 |…`와
    //    `|---|---|` 구분선이 글자 그대로 찍히고 있었다. 표를 만드는 쪽을 고치는 게 아니라
    //    **렌더러가 표를 알아보게** 한다 — 그러면 AI가 스스로 만든 표도 같이 정리돼 보이고,
    //    새 조회 기능이 표를 내보낼 때 따로 손볼 것이 없다.
    //    ⚠️ _mdToHtml은 escapeHtml 이후에 치환하므로 셀 안엔 이미 안전한 텍스트만 있다
    //    (**굵게** → <b> 치환도 끝난 상태라 셀에 그대로 넣는다).
    var _MD_TABLE_SEP_RE = /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/;
    window._mdRowCells = function(line) {
        var s = String(line == null ? '' : line).trim();
        if (s.charAt(0) !== '|' || s.length < 2) return null;
        s = s.replace(/^\|/, '').replace(/\|\s*$/, '');
        return s.split('|').map(function(c) { return c.trim(); });
    };
    //  i번째 줄에서 표가 시작하면 { html, end }, 아니면 null.
    //  표의 조건: 파이프로 시작하는 줄 + 바로 다음 줄이 `|---|---|` 구분선.
    //  (구분선이 없으면 표가 아니다 — 본문에 우연히 섞인 파이프 한 줄을 표로 만들지 않는다)
    window._mdTableBlockAt = function(lines, i, numOf) {
        var head = window._mdRowCells(lines[i]);
        if (!head || head.length < 2) return null;
        var sepCells = window._mdRowCells(lines[i + 1]);
        if (!sepCells || !_MD_TABLE_SEP_RE.test(String(lines[i + 1] || ''))) return null;
        var body = [], j = i + 2;
        // 🔗 [2026-12-11 사용자 요청 "참고자료 쉽게 이동"] 표 칸 안의 #G 링크는 숨겨져(줄을 눌러야 펼침) 날짜 배지만 보였다 — 표에선 바로 보이게,
        //    날짜는 시작·마감 열이 이미 있으니 배지를 뺀다
        var cellFix = function (v) { return String(v === undefined ? '' : v).replace(/class="ai-ref-chip" style="display:none"/g, 'class="ai-ref-chip" style="display:inline"').replace(/<span class="ai-ref-date-badge"[^>]*>\([^)]*\)<\/span>/g, ''); };
        for (; j < lines.length; j++) {
            var cells = window._mdRowCells(lines[j]);
            if (!cells) break;
            body.push(cells.map(cellFix));
        }
        var visLen = function (v) { var d = document.createElement('div'); d.innerHTML = String(v === undefined ? '' : v).replace(/<span class="ai-ref-extra">[\s\S]*?<\/span><\/span>/g, ''); return (d.textContent || '').trim().length; };
        // ⚠️ 짧은 열(날짜·플래그 등)까지 줄바꿈을 허용하면 브라우저가 폭을 고르게 나눠
        //    **긴 제목 열만 바늘처럼 좁아진다**(좁은 모달에서 실측). 열마다 가장 긴 칸을 보고
        //    짧은 열은 nowrap으로 묶어, 남는 폭이 긴 열로 가게 한다.
        var colMax = head.map(function(h, c) {
            var max = String(h).replace(/<[^>]*>/g, '').length;
            body.forEach(function(r) { var n = visLen(r[c]); if (n > max) max = n; });
            return max;
        });
        var colNoWrap = colMax.map(function (m) { return m <= 14; });
        // 가장 긴 열(보통 업무·내용)은 최소 폭을 줘서 좁은 창에서 한 글자씩 세로로 깨지지 않게
        var longest = colMax.indexOf(Math.max.apply(null, colMax));
        var thS = 'padding:4px 7px; text-align:center; border-bottom:1px solid #cdd7e3; background:#eef3fa; position:sticky; top:0; font-weight:bold; white-space:nowrap;';
        var tdS = 'padding:4px 7px; border-bottom:1px solid #eef0f3; vertical-align:top; word-break:break-word;';
        var html = '<div style="overflow:auto; max-height:420px; margin:6px 0; border:1px solid #dde4ec; border-radius:5px;">'
            + '<table style="border-collapse:collapse; font-size:11.5px; width:100%; table-layout:auto;"><thead><tr>'
            + (numOf ? '<th style="' + thS + ' width:1%;">#</th>' : '')   // 전역 규칙이 fixed 로 만들어 열이 같은 폭(65px)으로 나뉘고 nowrap 칸이 옆 칸을 덮었다(2026-12-11 실측)
            + head.map(function(h) { return '<th style="' + thS + '">' + h + '</th>'; }).join('')
            + '</tr></thead><tbody>'
            + body.map(function(r, i) {
                var tds = '';
                if (numOf) { var nn = numOf(i); tds += '<td style="' + tdS + ' white-space:nowrap; text-align:center;">' + (nn ? window._qaNumBadge(nn) : '') + '</td>'; }
                for (var c = 0; c < head.length; c++) {
                    tds += '<td style="' + tdS + (colNoWrap[c] ? ' white-space:nowrap;' : '') + (c === longest && colMax[c] > 14 ? ' min-width:10em;' : '') + '">'
                         + (r[c] === undefined ? '' : r[c]) + '</td>';
                }
                // 🦓 줄무늬(제브라) — 칩 표(_qaBuildRowChipTable)와 **같은 두 색**을 쓴다.
                //    표가 두 종류라도 눈에는 한 가지로 보여야 한다(행을 따라가다 줄을 놓치지 않게).
                return '<tr style="background:' + (i % 2 === 0 ? '#fff' : '#f7f9fc') + ';">' + tds + '</tr>';
            }).join('')
            + '</tbody></table></div>';
        return { html: html, end: j - 1 };
    };

    // 분류가 안 남은 답의 분류 짐작(위에서부터 처음 맞는 것) — 말풍선 색·꼬리표용, 데이터
    window.QA_CLASS_INFER = window.QA_CLASS_INFER || [
        { cls: 'sap', re: /\bSAP\b|MB52|MB21|MM03|ZMM\d{3}|ZPP\d{3}|ZDMS|플랜트\s*\d{4}|가용재고|표준가\(|구매오더|승인원\s*표지|BOM\s*전개/ },
        { cls: 'general', re: /^\s*[🔎🔍]\s*AI\s*추론|실시간 웹검색 없이 일반 지식/u },
        { cls: 'project', re: /#G\d+|간트|프로젝트\s*개요|고객\s*사양|Customer SPEC|M\.C|마일스톤|주요자재|일일\s*(업무\s*)?보고|이슈\s*카드|JIRA|GAB[A-Z]{2}-\d+/ }
    ];
    // 📰 [2026-12-11 사용자 요청 "외부 자료 추론 — 유행하는 카드 뉴스 같은 UI"] 일반 추론 답이 '굵은 소제목 + 아래 글머리' 묶음 3개 이상이면 카드 격자로.
    //    머리 문단은 카드 위 리드 글, 맨 끝 참고 문구·💡 줄은 카드 아래. 모양이 안 맞으면 null(평소 그리기)
    window._qaCardNewsHtml = function (raw) {
        var lines = String(raw || '').split('\n'), lead = [], cards = [], tail = [], cur = null;
        var headRe = /^\s*(?:[*\-•]|\d+[.)]|#{2,4})\s*\*\*(.+?)\*\*\s*:?\s*(.*)$|^\s*#{2,4}\s+(.+)$/;
        for (var i = 0; i < lines.length; i++) {
            var l = lines[i], hm = headRe.exec(l);
            if (hm && !/^\s{2,}/.test(l)) { cur = { t: (hm[1] || hm[3] || '').replace(/\*\*/g, ''), b: [] }; if (hm[2]) cur.b.push(hm[2]); cards.push(cur); continue; }
            if (/^\s*(💡|---|\*\(※|\(※|※|_\()/.test(l) || (cards.length && !/^\s/.test(l) && l.trim() && !/^\s*[*\-•]/.test(l) && cur && cur.b.length)) { cur = null; tail.push(l); continue; }
            if (cur) { if (l.trim()) cur.b.push(l.replace(/^\s*[*\-•]\s*/, '')); }
            else if (!cards.length) lead.push(l); else tail.push(l);
        }
        if (cards.length < 3 || cards.some(function (c) { return !c.b.length; })) return null;
        var icons = ['📌', '📈', '🧭', '💡', '🔧', '🌐', '🎯', '📊'];
        var h = (lead.join('\n').trim() ? window._mdToHtml(lead.join('\n')) : '')
            + '<div class="qa-cards" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(190px, 1fr)); gap:8px; margin:8px 0;">'
            + cards.map(function (c, k) {
                return '<div style="background:#fff; border:1px solid var(--ui-cell-line, #e3e7ec); border-top:3px solid var(--ui-accent, #00707d); border-radius:8px; padding:8px 10px; box-shadow:0 1px 2px rgba(0,0,0,.05);">'
                    + '<div style="font-weight:700; font-size:12.5px; margin-bottom:4px; color:var(--ui-accent, #00707d);">' + icons[k % icons.length] + ' ' + window._mdToHtml(c.t).replace(/^<p[^>]*>|<\/p>$/g, '') + '</div>'
                    + '<div style="font-size:12px; color:#333; line-height:1.5;">' + window._mdToHtml(c.b.map(function (x) { return '- ' + x; }).join('\n')) + '</div></div>';
            }).join('') + '</div>'
            + (tail.join('\n').trim() ? window._mdToHtml(tail.join('\n')) : '');
        return h;
    };
    // 🔢🎙 [2026-12-23 사용자 요청 "분석해 준 내용을 꼬리에 꼬리를 물으려면 넘버링 또는 클릭이 가능해야 — 음성 명령에 용이하게"]
    //    마지막 답의 항목(날짜·굵은 제목·#G·JIRA 번호로 시작하는 글머리 줄 + 표의 줄)에 글 순서대로 번호를 붙인다.
    //    번호를 누르면 "N번 자세히" 를 묻고, 말로 "3번 자세히"·"삼 번 원문" 이라고 해도 같은 줄을 집는다(js/109 가 같은 함수로 센다).
    //    저장된 답 글은 안 바꾼다(화면 전용) — 앞 답 글을 읽는 다른 꼬리말 규칙이 그대로 돈다.
    //    답에 이미 "1. 2." 번호가 적혀 있으면 새로 매기지 않고 그 번호를 누를 수 있게만 한다.
    window._qaNumItems = function (raw) {
        var lines = String(raw || '').split('\n'), items = [], own = lines.some(function (l) { return /^\s?\d{1,2}[.)]\s+\S/.test(l); }), stop = false;
        var itemRe = /^[-*•]\s+(?:\d{1,2}\/\d{1,2}\b|\*\*|📧\s*\*\*|#G\d|\[?[A-Z][A-Z0-9]{1,9}-\d+)/;
        for (var i = 0; i < lines.length; i++) {
            var l = lines[i];
            if (/^\s*(💡|⚡|🩺|🛠)/.test(l) || /^\s*_\(.*\)_\s*$/.test(l)) { stop = true; }
            if (stop) continue;
            if (own) { var m = /^\s?(\d{1,2})[.)]\s+\S/.exec(l); if (m) items.push({ li: i, n: +m[1], kind: 'o', raw: l, text: l.trim().replace(/^\d{1,2}[.)]\s+/, '').replace(/\*\*/g, '') }); continue; }
            if (/^\|.*\|$/.test(l.trim()) && /^\|[\s:|-]+\|$/.test(String(lines[i + 1] || '').trim())) {   // 표 — 머리글·구분선 건너 몸통 줄마다
                var j = i + 2, body = [];
                for (; j < lines.length && /^\|.*\|$/.test(lines[j].trim()); j++) body.push(j);
                body.forEach(function (k) { items.push({ li: k, kind: 't', raw: lines[k], text: lines[k].trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.replace(/\*\*/g, '').trim(); }).join(' | ') }); });
                i = j - 1; continue;
            }
            if (itemRe.test(l)) items.push({ li: i, kind: 'b', raw: l, text: l.trim().replace(/^[-*•]\s+/, '').replace(/\*\*/g, '') });
        }
        if (!own) { if (items.length < 2) items = []; items.forEach(function (it, k) { it.n = k + 1; }); }
        return { own: own, items: items };
    };
    window._qaNumBadge = function (n) {
        return '<span class="qa-num" data-q="' + n + '번 자세히" onclick="window._qaAskFollowup(this); event.stopPropagation();" title="눌러서 ' + n + '번 자세히 — 말로 &quot;' + n + '번 자세히&quot;·&quot;' + n + '번 원문&quot; 이라고 해도 됩니다"'
            + ' style="display:inline-block; min-width:16px; height:16px; line-height:16px; padding:0 3px; margin-right:4px; border-radius:8px; border:1px solid var(--ui-accent, #00707d); color:var(--ui-accent, #00707d); background:#fff; font-size:10.5px; font-weight:700; text-align:center; cursor:pointer; text-indent:0; vertical-align:1px;">' + n + '</span>';
    };
    window._mdToHtml = function(raw, opts) {
        const _numMap = {};
        if (opts && opts.num && window._qaNumItems) { try { window._qaNumItems(raw).items.forEach(function (it) { _numMap[it.li] = it; }); } catch (e) { /* 번호 없이 */ } }
        let escaped = escapeHtml(raw || '');
        escaped = escaped.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); // **굵게**
        // [2026-10-13, 사용자 요청] ==형광펜== — SAP 가격 조회의 개당 단가 강조용. escapeHtml 이후라 안전.
        //   '='는 이스케이프되지 않으며, SAP 내역 끝의 단일 '='(40자 끊김 표시)와는 `==` 연속 2개 + 닫는 `==` 쌍이 있어야만 매치돼 겹치지 않는다.
        escaped = escaped.replace(/==([^=\n]+?)==/g, '<mark style="background:#fff176; color:inherit; padding:0 2px; border-radius:2px;">$1</mark>');
        // 💡 [2026-09-03 신규] AI가 답변 텍스트에 직접 쓰는 "기간:X/Y~X/Y" 또는 "기간:X/Y" 패턴을
        //    제거 — ref chip 바깥에 항상 표시되는 기간 배지(ai-ref-date-badge)와 중복되기 때문.
        //    앞의 ", " 또는 " " 도 같이 제거해서 "읽다가 (, 기간:...) 가 남는" 어색함을 방지.
        // 🐛 [2026-09-11 버그 수정] AI 요약에서와 같은 원인(AI가 "기간:" 라벨 없이 "(9/3~9/4)"처럼
        //    괄호로만 감싸 쓰는 경우)이 채팅창에서도 그대로 재현됨 — "(9/3~9/4) #G1 업무는~"처럼 답하면
        //    #G1 뒤에 자동으로 붙는 배지와 겹쳐 "(9/3~9/4) (9/3~9/4)"로 중복 표시됐다. "기간:" 라벨
        //    유무와 무관하게 괄호로 감싼 M/D~M/D 범위도 함께 제거하도록 확장.
        escaped = escaped.replace(/,?\s*(?:기간:\d+\/\d+(?:~\d+\/\d+)?|\(\d+\/\d+~\d+\/\d+\))/g, '');
        // 💡 [2026-09-12 신규] 빈 괄호 () 제거 — AI가 담당자 없거나 #G 참조만 남고 실제 텍스트가 빠진
        //    경우 "()" 가 그대로 출력되는 문제 방지. 날짜 제거 후에 실행해야 "(날짜)"만 제거된 뒤 남는
        //    "()" 도 잡을 수 있음.
        escaped = escaped.replace(/\(\s*\)/g, '');
        // #G{n} → 클릭 이동 링크(chip 포함) — TAB이 있는 줄(SAP 데이터 행)은 건너뜀
        const lines = escaped.split('\n').map(function(line) {
            return line.indexOf('\t') !== -1 ? line : window._linkifyTaskRefs(line);
        });
        // 💡 [2026-09-03 신규/수정] 문장/글머리 div 에 onclick(_aiToggleLineRefs) + hover 하이라이트 추가.
        //    — 마우스 올리면 연한 파랑, 클릭해서 ref 가 열리면 약간 더 진한 파랑 배경 유지.
        const _lineOnClick = 'window._aiToggleLineRefs(this, event);';
        const _lineHover   = "this.style.background=this.dataset.refsShown?'rgba(44,95,138,0.12)':'rgba(44,95,138,0.04)';";
        const _lineOut     = "this.style.background=this.dataset.refsShown?'rgba(44,95,138,0.07)':'';";
        // 💡 [2026-09-12 신규] AI 요약처럼 날짜 배지를 줄 끝으로 이동 — ref chip 이 문장 앞에 붙어
        //    "(날짜) 내용..." 형태로 나오던 것을 "내용... (날짜)" 형태로 바꿈. per-line 적용이라
        //    여러 업무를 동시 인용하는 줄도 각 날짜가 그 줄 끝에 함께 붙는다.
        const _moveDates = window._moveRefDateBadgesToEnd || function(h) { return h; };
        const renderLine = function(line) {
            // 🛠 [2026-12-14 사용자 요청 "참고용이니까 기본은 접어줘 — 보고 싶은 사람만 펼쳐서"] '🛠 조회한 것: …' 줄은 접은 채로(누르면 펼침)
            const looked = line.match(/^🛠\s*(조회한 것|Looked up)\s*[:：]\s*(.*)$/);
            if (looked) {
                const nItem = (looked[2].match(/(✅|⚠️)/g) || []).length;
                return '<details style="margin:2px 0; font-size:11.5px; color:#888;"><summary style="cursor:pointer; user-select:none;">🛠 ' + looked[1] + (nItem ? ' ' + nItem : '') + '</summary><div style="margin-top:2px; white-space:normal;">' + looked[2] + '</div></details>';
            }
            const heading = line.match(/^(#{1,4})\s+(.*)$/);
            if (heading) return _moveDates(`<div style="font-weight:bold; margin:8px 0 3px;">${heading[2]}</div>`);
            const bullet = line.match(/^(\s*)[-*]\s+(.*)$/);
            if (bullet) {
                const depth = Math.floor(bullet[1].length / 2);
                const mark = depth > 0 ? '◦' : '•';
                const pad = 14 + depth * 16;
                // 💡 [2026-09-04 버그수정] chip이 없는 라인에도 cursor:pointer+onclick을 붙이면
                //    클릭해도 아무 변화 없어서 사용자가 "동작 안 함"으로 느낌 — chip 있는 라인만 interactive 처리
                const hasChips = bullet[2].includes('ai-ref-chip');
                if (hasChips) {
                    return _moveDates(`<div style="padding-left:${pad}px; text-indent:-14px; margin-bottom:2px; cursor:pointer; border-radius:3px; transition:background .12s;" onmouseover="${_lineHover}" onmouseout="${_lineOut}" onclick="${_lineOnClick}">${mark}&nbsp;${bullet[2]}</div>`);
                }
                return _moveDates(`<div style="padding-left:${pad}px; text-indent:-14px; margin-bottom:2px;">${mark}&nbsp;${bullet[2]}</div>`);
            }
            if (line.trim() === '') return '<div style="height:6px;"></div>';
            // 💡 [2026-09-17 신규, 사용자 요청] "품목 내역" 조회 결과의 "자재번호[TAB]합친 내역"
            //    줄처럼, 탭 문자로 두 값을 구분해 엑셀에 그대로 붙여넣기 좋게 만든 줄은 기본
            //    `white-space:normal`로는 탭이 화면에서 스페이스 하나로 뭉개져 보이고(레이아웃상
            //    시각적으로만 그런 게 아니라, 브라우저의 "렌더링된 대로 복사" 동작 때문에 실제
            //    클립보드 복사 결과도 탭 대신 스페이스로 뭉개질 위험이 큼 — 엑셀에 붙였을 때
            //    2개 열로 안 나뉘고 한 셀에 다 들어가 버리는 문제) — 탭 문자가 포함된 줄에만
            //    `white-space:pre-wrap`을 줘서 탭이 그대로 보존되게 한다(긴 줄은 여전히 줄바꿈
            //    되도록 `pre`가 아니라 `pre-wrap`을 씀). 탭이 없는 일반 줄은 기존 그대로 영향
            //    없음 — 이 앱에서 AI 답변에 탭 문자를 쓰는 곳이 지금은 이 기능뿐이라 오탐 위험도 낮음.
            const wsStyle = line.indexOf('\t') !== -1 ? 'white-space:pre-wrap; ' : '';
            // 💡 [2026-09-04 버그수정] 일반 문장도 chip 유무 확인 후 interactive 처리
            const hasLineChips = line.includes('ai-ref-chip');
            if (hasLineChips) {
                return _moveDates(`<div style="${wsStyle}margin-bottom:2px; cursor:pointer; border-radius:3px; transition:background .12s;" onmouseover="${_lineHover}" onmouseout="${_lineOut}" onclick="${_lineOnClick}">${line}</div>`);
            }
            return _moveDates(`<div style="${wsStyle}margin-bottom:2px;">${line}</div>`);
        };
        // 📊 표(파이프 표)는 여러 줄이 한 덩어리라 줄 단위 렌더러로는 못 만든다 — 먼저 가져간다.
        //    구분선(`|---|`)이 뒤따르지 않으면 표가 아니므로 그냥 평소 줄로 흘러간다.
        const out = [];
        // 💬 [2026-12-11 사용자 요청 "이어지는 질문 · 꼬리에 꼬리를 무는 업무 파악"] 💡 같이 보면 좋은 것 아래 줄·'💡 …' 한 줄 제안은
        //    눌러서 바로 묻는 버튼으로. 원문 줄(rawLines)에서 글을 꺼낸다(화면 줄엔 #G 칩 HTML 이 섞여 있다)
        const rawLines = String(raw || '').split('\n');
        const fuBtn = function (q) {
            q = String(q || '').replace(/^\s*[-*•]\s*/, '').replace(/^💡\s*/, '').replace(/[`"“”]/g, '').replace(/\*\*/g, '').trim();
            // ⚡ [2026-12-11 사용자 요청 "확인된 정보를 알람·공지·답장·일일보고·상태·캘린더로 — 제안 질문 칩"] '보이는 말 ⟹ 보낼 명령' 꼴은 채운 칩(누르면 초안 — 확인해야 실행)
            const act = q.split(/\s*⟹\s*/);
            if (act.length === 2 && act[0] && act[1]) {
                return '<span class="qa-followup qa-action" data-q="' + escapeHtml(act[1]) + '" onclick="window._qaAskFollowup(this)" title="' + escapeHtml(act[1] + ' — 누르면 초안을 만들고, 확인해야 실행됩니다') + '"'
                    + ' style="display:inline-block; margin:3px 6px 1px 0; padding:3px 10px; border:1px solid var(--ui-accent, #00707d); border-radius:12px; color:#fff; background:var(--ui-accent, #00707d); cursor:pointer; font-size:11.5px;">' + escapeHtml(act[0]) + '</span>';
            }
            if (!q || q.length > 80 || /^(같이|함께)\s*보면\s*좋은\s*것/.test(q)) return '';
            return '<span class="qa-followup" data-q="' + escapeHtml(q) + '" onclick="window._qaAskFollowup(this)" title="눌러서 바로 물어보기"'
                + ' style="display:inline-block; margin:3px 6px 1px 0; padding:3px 10px; border:1px solid var(--ui-accent, #00707d); border-radius:12px; color:var(--ui-accent, #00707d); background:#fff; cursor:pointer; font-size:11.5px; line-height:1.4;">↪ ' + escapeHtml(q) + '</span>';
        };
        let inFu = false, fuBuf = [], foldAt = -1;
        // 📂 AI 답이 위에 있고 그 아래 '찾은 메일 목록'(🔎 로 시작)이 붙으면 목록은 접어 둔다 — 답을 읽은 사람에게 긴 목록이 또 나왔다
        const foldFrom = window._mdFoldFrom(rawLines);
        const flushFu = function () { if (fuBuf.length) { out.push('<div style="margin:4px 0 2px;">' + fuBuf.join('') + '</div>'); fuBuf = []; } };
        for (let li = 0; li < lines.length; li++) {
            const rl = rawLines[li] || '';
            if (li === foldFrom) { flushFu(); inFu = false; foldAt = out.length; continue; }
            if (/^\s*⚡\s*바로\s*하기/.test(rl)) {
                flushFu(); inFu = true;
                out.push('<div style="font-size:11px; color:#888; margin-top:6px;">⚡ 이렇게 해 드릴까요? <span style="color:#aaa;">(누르면 초안 — 확인해야 실행)</span></div>');
                continue;
            }
            if (/^\s*🩺\s*점검해\s*보니/.test(rl)) {
                flushFu(); inFu = true;
                out.push('<div style="font-size:11px; color:#c92a2a; margin-top:6px;">🩺 점검해 보니 이런 게 보여요 <span style="color:#aaa;">(누르면 초안 — 확인해야 실행)</span></div>');
                continue;
            }
            if (/^\s*💡\s*(같이|함께)\s*보면\s*좋은\s*것/.test(rl)) {
                flushFu(); inFu = true;
                const rest = rl.replace(/^\s*💡\s*(같이|함께)\s*보면\s*좋은\s*것\s*:?\s*/, '');
                out.push('<div style="font-size:11px; color:#888; margin-top:6px;">💡 이어서 물어보기</div>');
                if (rest) { const b = fuBtn(rest); if (b) fuBuf.push(b); }
                continue;
            }
            if (inFu && /^\s*[-*•]\s+\S/.test(rl)) { const b = fuBtn(rl); if (b) { fuBuf.push(b); continue; } }
            if (/^\s*💡\s*\S/.test(rl) && !/(같이|함께)\s*보면/.test(rl) && rl.length < 90 && !/[:：]\s*$/.test(rl)) {
                const b = fuBtn(rl); if (b) { if (!inFu) out.push('<div style="font-size:11px; color:#888; margin-top:6px;">💡 이어서 물어보기</div>'); inFu = true; fuBuf.push(b); continue; }
            }
            if (inFu && rl.trim() !== '') { flushFu(); inFu = false; }
            if (inFu && rl.trim() === '') continue;
            // _(…)_ 꼬리 안내는 작은 회색 글(밑줄 글자가 그대로 찍혔다)
            if (/^\s*_\(.*\)_\s*$/.test(rl)) { out.push('<div style="font-size:10.5px; color:#999; margin-top:4px;">' + lines[li].trim().replace(/^_|_$/g, '') + '</div>'); continue; }
            const _tli = li, _hasTblNum = Object.keys(_numMap).some(function (k) { return _numMap[k].kind === 't' && +k > _tli && +k <= _tli + 400; });
            const tbl = window._mdTableBlockAt(lines, li, _hasTblNum ? function (bi) { var it = _numMap[_tli + 2 + bi]; return it && it.kind === 't' ? it.n : 0; } : null);
            if (tbl) { out.push(tbl.html); li = tbl.end; continue; }
            // 가로줄(--- / ***) — AI 답변과 04h 결정론 답변이 구역 구분에 쓴다(글자 그대로 찍히던 것)
            if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(lines[li])) {
                out.push('<div style="border-top:1px solid #e3e7ec; margin:8px 0 6px;"></div>');
                continue;
            }
            const _ni = _numMap[li];
            if (_ni && _ni.kind === 'b') { out.push(renderLine(lines[li]).replace('•&nbsp;', window._qaNumBadge(_ni.n))); continue; }
            if (_ni && _ni.kind === 'o') { const _om = /^\s?\d{1,2}[.)]\s+(.*)$/.exec(lines[li]); if (_om) { out.push(renderLine(_om[1]).replace(/^(<div[^>]*>)/, '$1' + window._qaNumBadge(_ni.n))); continue; } }
            out.push(renderLine(lines[li]));
        }
        flushFu();
        if (foldAt >= 0) { const tail = out.splice(foldAt).join(''); out.push('<details style="margin:8px 0 2px; border-top:1px solid #e3e7ec; padding-top:6px;"><summary style="cursor:pointer; user-select:none; font-size:11.5px; color:#888;">🔎 찾은 자료 펼치기</summary>' + tail + '</details>'); }
        return out.join('');
    };
    /** AI 가 쓴 답 아래 붙은 찾기 목록이 시작하는 줄(--- 의 자리), 접을 것이 없으면 -1 */
    window._mdFoldFrom = function (L) {
        for (let i = 1; i < L.length; i++) {
            if (!/^\s*-{3,}\s*$/.test(L[i])) continue;
            const head = L.slice(0, i).join('\n'), rest = L.slice(i + 1).filter(function (x) { return x.trim(); });
            const first = /^_아래는 앱에 저장된/.test(rest[0] || '') ? rest[1] : rest[0];
            // 🧠 로 시작하는 긴 AI 답(상태·까닭·할 일을 다 적은 것)도 같다. 한두 줄 요약이면 아래가 본문이라 접지 않는다
            return (/에이전트\(/.test(head) || /^\s*🧠/.test(head) && head.length > 600) && /^\s*(#{1,4}\s|\*\*)?[^\w\s가-힣|*\-🛠🧠⚡💡🩺]/u.test(first || '') && rest.length > 6 && !rest.some(function (x) { return /^\s*\|/.test(x); }) ? i : -1;
        }
        return -1;
    };
    /** 💡 이어서 물어보기 버튼 — 입력창에 넣고 바로 보낸다(사람이 누를 때만) */
    window._qaAskFollowup = function (el) {
        var q = el && el.getAttribute('data-q'); if (!q) return;
        var inp = document.getElementById('gantt-qa-input'); if (!inp) return;
        inp.value = q;
        var btn = document.getElementById('gantt-qa-send-btn');
        if (btn) btn.click(); else if (window.sendGanttQaMessage) window.sendGanttQaMessage();
    };

    // ── 💬 [2026-11-02 신규] 답변을 텔레그램으로 보내기 ────────────────────────────
    //  왜 변환기가 따로 필요한가: 백엔드 `/send-telegram`은 항상 `parse_mode: HTML`로 보낸다
    //  (kortek_backend.py send_telegram_msg). 그래서 ① `<`·`&`를 먼저 escape 하지 않으면
    //  메일 제목 하나로 메시지 전체가 "can't parse entities" 오류로 반송되고, ② 화면용
    //  마크다운 표(`| … |`)를 그대로 보내면 텔레그램에선 줄이 접혀 못 읽는다.
    //  → 표는 **행마다 한 줄**로 펴고, 굵게만 <b>로 남긴다.
    window._mdToTelegramText = function (raw) {
        var esc = function (s) {
            return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        };
        var md = String(raw == null ? '' : raw).split('\n');
        var out = [];
        for (var i = 0; i < md.length; i++) {
            // 표: 머리글 한 줄(굵게) + 행마다 "• 셀 | 셀 | 셀"
            var head = window._mdRowCells(md[i]);
            var sepOk = head && head.length >= 2 && window._mdRowCells(md[i + 1])
                     && /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(String(md[i + 1] || ''));
            if (sepOk) {
                out.push('<b>' + esc(head.join(' | ')) + '</b>');
                var j = i + 2;
                for (; j < md.length; j++) {
                    var cells = window._mdRowCells(md[j]);
                    if (!cells) break;
                    out.push('• ' + esc(cells.filter(function (c) { return c !== ''; }).join(' | ')));
                }
                i = j - 1;
                continue;
            }
            var line = esc(md[i]);
            if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(md[i])) { out.push('—'); continue; }
            line = line.replace(/^(#{1,4})\s+(.*)$/, function (_m, _h, t) { return '<b>' + t + '</b>'; });
            line = line.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
            line = line.replace(/==([^=\n]+?)==/g, '$1');
            line = line.replace(/`([^`\n]+?)`/g, '<code>$1</code>');
            line = line.replace(/^(\s*)[-*]\s+/, '$1• ');
            out.push(line);
        }
        return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    };

    //  텔레그램 한 메시지 상한은 4,096자다 — 길면 줄 경계로 쪼개 순서대로 보낸다.
    //  ⚠️ 줄 **안에서** 자르면 <b>가 열린 채 끊겨 parse_mode HTML이 메시지를 반송한다.
    //     그래서 한 줄이 상한을 넘을 때만 태그를 떼고 자른다(내용은 남고 서식만 잃는다).
    var _TG_CHUNK = 3500;
    window._qaTelegramSendText = async function (text, chatId) {
        var lines = String(text == null ? '' : text).split('\n'), parts = [], cur = '';
        var flush = function () { if (cur) { parts.push(cur); cur = ''; } };
        lines.forEach(function (l) {
            if (l.length > _TG_CHUNK) {
                flush();
                var plain = l.replace(/<\/?(?:b|i|u|s|code|pre)>/g, '');
                while (plain.length > _TG_CHUNK) {
                    var at = plain.lastIndexOf(' ', _TG_CHUNK);
                    if (at < _TG_CHUNK * 0.5) at = _TG_CHUNK;
                    parts.push(plain.slice(0, at));
                    plain = plain.slice(at);
                }
                cur = plain;
                return;
            }
            if ((cur + '\n' + l).length > _TG_CHUNK) flush();
            cur = cur ? cur + '\n' + l : l;
        });
        flush();
        if (!parts.length) return { ok: false, sent: 0, total: 0, errDesc: window._t('보낼 내용이 없습니다', 'nothing to send') };
        if (!window.sendTelegramAlarm) return { ok: false, sent: 0, total: parts.length, errDesc: 'sendTelegramAlarm 미로드' };
        var sent = 0, errDesc = '';
        for (var i = 0; i < parts.length; i++) {
            var head = parts.length > 1 ? '(' + (i + 1) + '/' + parts.length + ')\n' : '';
            var r = await window.sendTelegramAlarm(head + parts[i], chatId ? { chatId: chatId } : {});
            if (r && r.ok) { sent++; } else { errDesc = (r && r.errDesc) || window._t('전송 실패', 'send failed'); break; }
        }
        return { ok: sent === parts.length, sent: sent, total: parts.length, errDesc: errDesc };
    };

    //  보내고 결과를 채팅에 적는다 — 실패 사유를 삼키지 않고 고치는 방법까지 같이 적는다.
    //  (04h의 자연어 명령과 확인 버튼 두 경로가 **같은 함수**를 쓴다)
    window._qaTelegramDeliver = async function (src, opts) {
        opts = opts || {};
        var msg = window._mdToTelegramText(src);
        var who = opts.label || window._t('내 텔레그램', 'my Telegram');
        window._ganttQaHistory.push({ role: 'ai', pending: true,
            text: '⏳ ' + window._t(who + '(으)로 보내는 중...', 'Sending to ' + who + '...') });
        window._renderGanttQaMessages();
        var r = await window._qaTelegramSendText(msg, opts.chatId);
        window._ganttQaHistory.pop();
        if (r.ok) {
            window._ganttQaHistory.push({ role: 'ai', tgResult: true,
                text: '✅ ' + window._t('텔레그램으로 보냈습니다', 'Sent on Telegram')
                    + ' — ' + who + ' (' + msg.length + window._t('자', ' chars')
                    + (r.total > 1 ? ', ' + r.total + window._t('개 메시지로 분할', ' messages') : '') + ')' });
        } else {
            window._ganttQaHistory.push({ role: 'ai', error: true, tgResult: true,
                text: '⚠️ ' + window._t('텔레그램 발송 실패: ', 'Telegram send failed: ') + (r.errDesc || '')
                    + (r.sent ? ' (' + window._t(r.sent + '개까지는 보냈습니다', r.sent + ' message(s) went out') + ')' : '')
                    + '\n' + window._t(
                        '확인할 것: ① 로컬 백엔드(kortek_backend)가 켜져 있는지 ② 알람 설정 ▸ Telegram 탭에 봇 토큰/Chat ID가 있는지 ③ 주소록에 내 텔레그램 ID가 있는지',
                        'Check: (1) local backend running, (2) bot token / Chat ID in Alarm settings ▸ Telegram, (3) your Telegram ID in the Address Book') });
        }
        window._renderGanttQaMessages();
        return r;
    };

    // 상단 "자주 쓰는 질문" 드롭다운(#gantt-qa-freq-select, window._ganttQaPopulateFreqSelect@04h)에서
    // 항목을 고르면 호출됨 — 입력창에 그대로 채워짐(바로 전송은 안 함, 보내기 전에 수정할 수 있게).
    window._ganttQaFillQuestion = function(text) {
        const input = document.getElementById('gantt-qa-input');
        if (!input) return;
        input.value = text;
        input.focus();
    };

    window._ganttQaOpenFolder = function(path) {
        fetch('http://127.0.0.1:5000/open-folder', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: path })
        }).catch(function() {});
    };

    // 📂 [2026-10-16 사용자 요청] "찾아주고 다운받아주는" 명령의 결과에는 저장 위치를 여는 버튼을
    //    **기본으로** 붙인다. 예전엔 명령마다 버튼을 손으로 달았는데(04h의 문서저장·승인원·구매오더
    //    등), 그러다 보니 새 명령에선 매번 빠졌다(문서 저장 답변에 버튼이 없다는 제보). 그래서
    //    명령 쪽이 아니라 **렌더러가 답변 본문에서 저장 경로를 직접 찾아** 붙이도록 뒤집었다 —
    //    새 명령을 추가해도 경로만 답변에 쓰면 버튼이 자동으로 생긴다.
    //  ⚠️ 인식 범위를 `C:\SAP_DMS` 아래로 제한한다. `/open-folder`는 경로 제한이 없는 엔드포인트라,
    //    AI가 지어내거나 외부 문서(메일·PDF)에서 흘러든 임의 경로가 클릭 가능한 버튼이 되면 안 된다.
    var _QA_SAVE_ROOT = 'C:\\SAP_DMS';
    window._ganttQaDetectSavedPaths = function(text) {
        var s = String(text || '');
        if (!s || s.toUpperCase().indexOf('C:\\SAP_DMS') === -1) return [];
        var re = /[Cc]:\\SAP_DMS(?:\\[^\s"'<>|*?]+)*/g;
        var found = [], seen = {}, mm;
        while ((mm = re.exec(s)) !== null) {
            // 문장 끝 구두점과 꼬리 역슬래시는 경로가 아니다("…C:\SAP_DMS\ 폴더로" → C:\SAP_DMS)
            var p = mm[0].replace(/[.,;:)\]}]+$/, '').replace(/\\+$/, '');
            if (p.length < _QA_SAVE_ROOT.length) continue;
            var k = p.toLowerCase();
            if (!seen[k]) { seen[k] = 1; found.push(p); }
            if (found.length >= 8) break;
        }
        // 더 구체적인 경로가 있으면 그 부모(C:\SAP_DMS 같은 뿌리)는 버튼으로 내보내지 않는다
        return found.filter(function(p) {
            return !found.some(function(q) {
                return q !== p && q.toLowerCase().indexOf(p.toLowerCase() + '\\') === 0;
            });
        });
    };

    // BOM 전개 결과를 클릭 가능한 HTML 표로 변환 — IDNRK(구성부품) 셀을 클릭 시 _sapSelectMaterial 호출
    window._renderBomAsInteractiveHtml = function(sapText) {
        if (!sapText) return null;
        var bodyStart = sapText.indexOf('\n\n');
        var metaText = bodyStart !== -1 ? sapText.slice(0, bodyStart).trim() : '';
        var body = bodyStart !== -1 ? sapText.slice(bodyStart + 2) : sapText;
        var lines = body.split('\n').filter(function(l) { return l.length > 0 && !/^\.\.\.\s*\(/.test(l); });
        if (!lines.length || lines[0].indexOf('\t') === -1) return null;
        var rawHeaders = lines[0].split('\t');
        var headers = rawHeaders.map(function(code) {
            var key = (code || '').trim();
            return (window._SAP_FIELD_LABEL_MAP && window._SAP_FIELD_LABEL_MAP[key]) || code;
        });
        var idnrkIdx = -1;
        rawHeaders.forEach(function(h, i) { if (h.trim() === 'IDNRK') idnrkIdx = i; });
        if (idnrkIdx === -1) headers.forEach(function(h, i) { if (h === '구성부품') idnrkIdx = i; }); // 구성부품
        var en = window._currentLang === 'en';
        var html = '';
        if (metaText) {
            html += '<div style="font-size:11.5px; color:#555; margin-bottom:6px; line-height:1.4;">'
                + metaText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>') + '</div>';
        }
        if (idnrkIdx !== -1) {
            html += '<div style="font-size:11px; color:#5577aa; margin-bottom:5px;">💡 '
                + (en ? 'Click a row to select an action' : '행을 클릭하면 조회 기능을 선택할 수 있습니다')
                + '</div>';
        }
        html += '<div style="max-height:350px; overflow:auto; border:1px solid #dde4ec; border-radius:5px;">'
            + '<table style="border-collapse:collapse; font-size:11.5px; white-space:nowrap;">'
            + '<thead><tr style="background:#eef3fa;">';
        headers.forEach(function(h) {
            html += '<th style="padding:4px 7px; text-align:center; border-bottom:1px solid #cdd7e3; position:sticky; top:0; background:#eef3fa;">'
                + (h || '').replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</th>';
        });
        html += '</tr></thead><tbody>';
        lines.slice(1).forEach(function(line, i) {
            var cells = line.split('\t');
            var matnr = idnrkIdx !== -1 ? (cells[idnrkIdx] || '').trim() : '';
            var isClickable = idnrkIdx !== -1 && /^\d{5,8}$/.test(matnr);
            var bg = i % 2 === 0 ? '#fff' : '#f7f9fc';
            var mnEsc = matnr.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            if (isClickable) {
                html += '<tr style="background:' + bg + '; cursor:pointer;" onclick="window._sapSelectMaterial(\'' + mnEsc + '\')" onmouseover="this.style.background=\'var(--modal-hdr-bg, #e0f5f7)\'" onmouseout="this.style.background=\'' + bg + '\'">';
            } else {
                html += '<tr style="background:' + bg + ';">';
            }
            cells.forEach(function(cell, ci) {
                var cv = (cell || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                if (ci === idnrkIdx && isClickable) {
                    html += '<td style="padding:4px 7px; border-bottom:1px solid #eef0f3; font-family:monospace; color:#1a4a7a; font-weight:bold;">' + cv + '</td>';
                } else {
                    html += '<td style="padding:4px 7px; border-bottom:1px solid #eef0f3;">' + cv + '</td>';
                }
            });
            html += '</tr>';
        });
        html += '</tbody></table></div>';
        // 엑셀 내보내기 버튼 — _lastBomData가 있을 때 유효
        html += '<div style="margin-top:5px; text-align:right;">'
            + '<button onclick="(function(){var el=document.getElementById(\'gantt-qa-input\');if(!el)return;'
            + 'el.value=\'BOM 엑셀로 열기\';'
            + 'var sb=document.getElementById(\'gantt-qa-send-btn\');'
            + 'if(sb)sb.click();else if(window.sendGanttQaMessage)window.sendGanttQaMessage();})()" '
            + 'style="font-size:11.5px; padding:3px 10px; border:1px solid #bbb; border-radius:4px; background:#f5f7fa; cursor:pointer;">📊 '
            + (window._currentLang === 'en' ? 'Open as Excel' : '엑셀로 열기')
            + '</button></div>';
        return html;
    };

    // [2026-10-01] 범용 SAP 그리드 → 인터랙티브 테이블 렌더러
    // 사용처/ZMM009/프로젝트코드 등 TAB 구분 SAP 결과물을 모두 처리.
    // opts: { hint:false|str, noExcel:bool, excelCmd:str }
    window._renderSapGridAsTable = function(sapText, opts) {
        opts = opts || {};
        if (!sapText) return null;
        var en = window._currentLang === 'en';
        // 최상단 메타헤더 분리
        var topBodyStart = sapText.indexOf('\n\n');
        var topMeta = topBodyStart !== -1 ? sapText.slice(0, topBodyStart).trim() : '';
        var topBody = topBodyStart !== -1 ? sapText.slice(topBodyStart + 2) : sapText;
        // [자재 X] / [섹션] 등 대괄호 섹션 헤더로 분리
        var sectionParts = topBody.split(/\n(?=\[)/);
        var allHtml = '';
        var hasAnyTable = false;
        var hasAnyClickable = false;
        sectionParts.forEach(function(part, partIdx) {
            part = (part || '').trim();
            if (!part) return;
            // 섹션 헤더 추출
            var secHeaderEnd = part.indexOf('\n');
            var secHeader = '', secBody = part;
            if (part.charAt(0) === '[' && secHeaderEnd !== -1) {
                secHeader = part.slice(0, secHeaderEnd).trim();
                secBody = part.slice(secHeaderEnd + 1).trim();
            } else if (part.charAt(0) === '[' && secHeaderEnd === -1) {
                secHeader = part; secBody = '';
            }
            var rawLines = (secBody || '').split('\n');
            var lines = rawLines.filter(function(l) { return l.length > 0 && !/^\.\.\.\s*\(/.test(l); });
            var footLines = rawLines.filter(function(l) { return /^\.\.\.\s*\(/.test(l); });
            // 첫 TAB 포함 행 = 헤더
            var headerIdx = -1;
            for (var i = 0; i < lines.length; i++) {
                if (lines[i].indexOf('\t') !== -1) { headerIdx = i; break; }
            }
            if (headerIdx === -1) {
                // TAB 없음 → 텍스트 블록
                if (secHeader) {
                    var sl = secHeader.charAt(0) === '[' ? secHeader.slice(1, secHeader.charAt(secHeader.length - 1) === ']' ? -1 : undefined) : secHeader;
                    allHtml += '<div style="font-size:11.5px;font-weight:bold;color:#444;margin:' + (partIdx > 0 ? '8px' : '0') + ' 0 3px;">'
                        + sl.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div>';
                }
                if (secBody) allHtml += '<div style="font-size:11.5px;color:#666;white-space:pre-wrap;">' + secBody.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div>';
                return;
            }
            hasAnyTable = true;
            var rawHeaders = lines[headerIdx].split('\t');
            var headers = rawHeaders.map(function(code) {
                var key = (code || '').trim();
                return (window._SAP_FIELD_LABEL_MAP && window._SAP_FIELD_LABEL_MAP[key]) || code;
            });
            var dataLines = lines.slice(headerIdx + 1);
            // 섹션 소제목
            if (secHeader) {
                var sLabel = secHeader.charAt(0) === '[' ? secHeader.slice(1, secHeader.charAt(secHeader.length - 1) === ']' ? -1 : undefined) : secHeader;
                allHtml += '<div style="font-size:11.5px;font-weight:bold;color:#444;margin:' + (partIdx > 0 ? '8px' : '0') + ' 0 3px;">'
                    + sLabel.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div>';
            }
            allHtml += '<div style="max-height:300px;overflow:auto;border:1px solid #dde4ec;border-radius:5px;">'
                + '<table style="border-collapse:collapse;font-size:11.5px;white-space:nowrap;">'
                + '<thead><tr style="background:#eef3fa;">';
            headers.forEach(function(h) {
                allHtml += '<th style="padding:4px 8px;text-align:center;border-bottom:1px solid #cdd7e3;position:sticky;top:0;background:#eef3fa;">'
                    + (h || '').replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</th>';
            });
            allHtml += '</tr></thead><tbody>';
            dataLines.forEach(function(line, i) {
                var cells = line.split('\t');
                var matnrIdx = -1;
                cells.forEach(function(c, ci) {
                    if (matnrIdx === -1 && /^\d{5,8}$/.test((c || '').trim())) matnrIdx = ci;
                });
                var matnr = matnrIdx !== -1 ? cells[matnrIdx].trim() : '';
                var isClickable = /^\d{5,8}$/.test(matnr);
                if (isClickable) hasAnyClickable = true;
                var bg = i % 2 === 0 ? '#fff' : '#f7f9fc';
                var mnEsc = matnr.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                allHtml += isClickable
                    ? '<tr style="background:' + bg + ';cursor:pointer;" onclick="window._sapSelectMaterial(\'' + mnEsc + '\')" onmouseover="this.style.background=\'var(--modal-hdr-bg, #e0f5f7)\'" onmouseout="this.style.background=\'' + bg + '\'">'
                    : '<tr style="background:' + bg + ';">';
                cells.forEach(function(cell, ci) {
                    var cv = (cell || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    allHtml += (ci === matnrIdx && isClickable)
                        ? '<td style="padding:4px 8px;border-bottom:1px solid #eef0f3;font-family:monospace;color:#1a4a7a;font-weight:bold;">' + cv + '</td>'
                        : '<td style="padding:4px 8px;border-bottom:1px solid #eef0f3;">' + cv + '</td>';
                });
                allHtml += '</tr>';
            });
            allHtml += '</tbody></table></div>';
            footLines.forEach(function(f) {
                allHtml += '<div style="font-size:10.5px;color:#888;margin-top:2px;">' + f.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</div>';
            });
        });
        if (!hasAnyTable) return null;
        var finalHtml = '';
        if (topMeta) {
            finalHtml += '<div style="font-size:11.5px;color:#555;margin-bottom:6px;line-height:1.4;">'
                + topMeta.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>') + '</div>';
        }
        if (hasAnyClickable && opts.hint !== false) {
            finalHtml += '<div style="font-size:11px;color:#5577aa;margin-bottom:5px;">💡 '
                + (en ? 'Click a row to look up the material' : '행을 클릭하면 조회 기능을 선택할 수 있습니다')
                + '</div>';
        }
        finalHtml += allHtml;
        if (!opts.noExcel && opts.excelCmd) {
            finalHtml += '<div style="margin-top:5px;text-align:right;">'
                + '<button onclick="(function(){var el=document.getElementById(\'gantt-qa-input\');if(!el)return;'
                + 'el.value=\'' + opts.excelCmd.replace(/'/g, "\\'") + '\';'
                + 'var sb=document.getElementById(\'gantt-qa-send-btn\');if(sb)sb.click();})()" '
                + 'style="font-size:11.5px;padding:3px 10px;border:1px solid #bbb;border-radius:4px;background:#f5f7fa;cursor:pointer;">📊 '
                + (en ? 'Open as Excel' : '엑셀로 열기') + '</button></div>';
        }
        return finalHtml;
    };

    // 자재내역 패턴 조회 결과 행 클릭 → 입력창 채움 + 조회 기능 드롭다운
    // "1"로 시작하는 자재(원자재)는 BOM이 없으므로 BOM 조회 제외
    window._sapSelectMaterial = function(matnr) {
        var input = document.getElementById('gantt-qa-input');
        if (input) { input.value = matnr; input.focus(); }
        var en = window._currentLang === 'en';

        // 자재 유형 판별 — 첫 자리 기준 (1=원자재, 3=반제품, 5=완제품)
        var matType = /^1/.test(matnr) ? 'raw' : /^3/.test(matnr) ? 'semi' : /^5/.test(matnr) ? 'finished' : '';
        var matLabel = matType === 'raw'      ? (en ? 'Raw material'   : '원자재') :
                       matType === 'semi'     ? (en ? 'Semi-finished'  : '반제품') :
                       matType === 'finished' ? (en ? 'Finished goods' : '완제품') : '';

        // ── 자재 유형별 버튼 필터 규칙 ─────────────────────────────────────────
        // BOM      : 원자재(1) 제외 — 원자재는 BOM 구조 없음
        // 사용처   : 완제품(5) 제외 — 최상위 완성품은 다른 품목에 투입되지 않음
        // 승인원   : 완제품(5) 제외 — 사내 구매 결재 프로세스 대상 아님
        // 공급업체 : 완제품(5) 제외 — 자사 생산품이므로 외부 공급 없음
        // 구매정보 : 완제품(5) 제외 — 구매 오더 대상이 아님
        var buttons = [];
        if (matType !== 'raw')      buttons.push({ label: '📋 BOM 조회',     value: matnr + ' BOM 조회해줘', style: 'sap' });
        if (matType !== 'finished') buttons.push({ label: '🔄 사용처 조회',  value: matnr + ' 사용처 조회해줘', style: 'sap' });
        buttons.push(
            { label: '📦 재고 조회',   value: matnr + ' 재고 조회해줘', style: 'sap' },
            { label: '💰 가격 확인',   value: matnr + ' 가격 확인해줘', style: 'sap' },
            { label: '📝 품목 내역',   value: matnr + ' 품목 내역2 보여줘', style: 'sap' },
            { label: '🔍 문서 조회',   action: 'docLookup', style: 'sap' },
            { label: '📥 문서 저장',   action: 'docSave',   style: 'sap' }
        );
        if (matType !== 'finished') buttons.push({ label: '🏷️ 승인원 표지',  value: matnr + ' 승인원 표지 만들어줘', style: 'sap' });
        if (matType !== 'finished') buttons.push({ label: '🏭 공급업체 조회', value: matnr + ' 공급업체 조회해줘', style: 'sap' });
        if (matType !== 'finished') buttons.push({ label: '🛒 구매정보 조회', value: matnr + ' 구매 정보 레코드 조회해줘', style: 'sap' });
        buttons.push(
            { label: '🔧 상태변경이력', value: matnr + ' 변경이력 확인해줘', style: 'sap' },
            // 🧺 [2026-10-02 신규] 자재 보관함 담기 — 조회가 아니라 로컬 장바구니 적재라
            //    질문을 보내지 않고 action으로 바로 처리한다(아래 _resolvedButtons 분기).
            { label: '🧺 담기',        action: 'cartAdd', style: 'sap' }
        );

        // action 버튼 처리: docLookup/docSave는 직접 문서타입 드롭다운을 띄움
        var _resolvedButtons = buttons.map(function(b) {
            if (b.action === 'docLookup') return { label: b.label, value: '__docLookup__' + matnr, style: b.style };
            if (b.action === 'docSave')   return { label: b.label, value: '__docSave__'   + matnr, style: b.style };
            if (b.action === 'cartAdd')   return { label: b.label, value: '__cartAdd__'   + matnr, style: b.style };
            return b;
        });

        var _header = (en ? 'Material ' : '자재 ') + matnr
            + (matLabel ? ' (' + matLabel + ')' : '')
            + (en ? ' — what would you like to do?' : ' — 무엇을 조회할까요?');
        window._ganttQaShowConfirmButtons(_header, _resolvedButtons, { persistent: true });
        window._renderGanttQaMessages();
    };

    window._renderGanttQaMessages = function() {
        const box = document.getElementById('gantt-qa-messages');
        if (!box) return;
        if (!window._ganttQaHistory.length) {
            const _emEn = window._currentLang === 'en';
            // 💡 [2026-09-12 수정] "자주 쓰는 질문" 드롭다운은 채팅이 비어있을 때만 잠깐 보이다 질문을
            //    하나라도 하면 사라졌었다("한 번 대화하면 안 나오네" 실사용 피드백) — 대화 중에도 계속
            //    골라 쓸 수 있게 상단 "질문 대상"과 같은 자리의 항상-보이는 행(#gantt-qa-freq-select,
            //    window._ganttQaPopulateFreqSelect)으로 옮겼다. 여기 빈 화면에는 안내 문구만 남긴다.
            box.innerHTML = `<div style="padding:20px 10px; color:#999; font-size:12px; line-height:1.6; text-align:center;">
                ${_emEn ? "Ask anything about this project's Gantt tasks · overview · members · key materials." : '이 프로젝트의 Gantt 업무 · 개요 · 멤버 · 주요 자재에 대해 자유롭게 질문해보세요.'}
            </div>`;
            // 🐛 [2026-11-13] 이 이른 return 뒤에 있던 _ganttQaPersistHistory() 호출이 안 닿아서
            //    대화를 지운(clearGanttQaChat) 직후엔 "빈 배열"이 저장 안 되고 **옛 대화가 그대로
            //    localStorage 에 남아** 새로고침하면 지운 대화가 되살아났다(실측으로 재현·확인).
            window._ganttQaPersistHistory();
            return;
        }
        // Q/A 순번 배정 (렌더 시마다 재산정 — 말풍선 오른쪽 하단에 Q1·A1 표시용)
        let _qSeq = 0, _aSeq = 0;
        window._ganttQaHistory.forEach(function(m) {
            if (m.role === 'user') { m._qIdx = ++_qSeq; }
            else if (m.role === 'ai' && !m.pending) { m._aIdx = ++_aSeq; }
            else { m._aIdx = undefined; }
        });
        // Q/A 번호 클릭 시 접기/펼치기 + 입력창 복사
        window._ganttQaMsgContentMap = {};
        window._ganttQaMsgKeyIndexMap = {}; // key → history 배열 인덱스 (접기 토글용)
        window._ganttQaCopyMsgToInput = function(key) {
            var content = window._ganttQaMsgContentMap && window._ganttQaMsgContentMap[key];
            var idx = window._ganttQaMsgKeyIndexMap && window._ganttQaMsgKeyIndexMap[key];
            if (idx !== undefined && window._ganttQaHistory && window._ganttQaHistory[idx]) {
                var _msg = window._ganttQaHistory[idx];
                if (_msg._collapsed) {
                    // 접힌 상태 → 펼치기 (복사 없음)
                    _msg._collapsed = false;
                } else {
                    // 열린 상태 → 접기 + 내용 복사
                    _msg._collapsed = true;
                    if (content) {
                        var _el = document.getElementById('gantt-qa-input');
                        if (_el) { _el.value = content; _el.focus(); }
                    }
                }
                window._renderGanttQaMessages();
                return;
            }
            // 인덱스 없을 때 폴백: 복사만
            if (!content) return;
            var el = document.getElementById('gantt-qa-input');
            if (el) { el.value = content; el.focus(); }
        };
        // 🎨 [2026-12-11 사용자 요청 "SAP·추론·프로젝트 구분 채팅 색상"] SAP 로컬 명령·결정론 답은 분류(route)를 안 남겨 색이 안 들었다(실측: 재고 조회 답이 회색).
        //    분류가 없는 답은 내용으로 짐작하고(데이터 QA_CLASS_INFER), 질문 말풍선은 바로 뒤 답의 분류를 따른다. 안내(📂·📱·📄) 줄은 그대로.
        const _H = window._ganttQaHistory, _clsArr = [];
        const _CI = window.QA_CLASS_INFER || [];
        for (let k = _H.length - 1, nextCls = null; k >= 0; k--) {
            const mm = _H[k];
            let c = mm.route && mm.route.cls;
            if (mm.role !== 'user' && /^\s*[🔎🔍]\s*AI\s*추론/u.test(String(mm.text || ''))) c = 'general';   // 'AI 추론(데이터 아님)' 으로 시작하면 추론 답이다(도구 루프를 거쳐도)
            if (!c && mm.role !== 'user' && !mm.error && !mm.pending) {
                const t = String(mm.text || '');
                if (!/^\s*[📂📱📄]/u.test(t)) { const hit = _CI.find(function (x) { return x.re.test(t); }); c = hit ? hit.cls : null; }
            }
            if (!c && mm.role === 'user') c = nextCls;
            _clsArr[k] = c || null;
            if (mm.role !== 'user' && c) nextCls = c; else if (mm.role === 'user') nextCls = null;
        }
        window._qaClsAt = function (k) { return _clsArr[k] || null; };
        var _qaLastAiIdx = -1; window._ganttQaHistory.forEach(function (m, k) { if (m && m.role !== 'user' && !m.error && !m.rawHtml) _qaLastAiIdx = k; else if (m && m.role === 'user') _qaLastAiIdx = _qaLastAiIdx; });
        box.innerHTML = window._ganttQaHistory.map(function(m, _histIdx) {
            const isUser = m.role === 'user';
            if (isUser && m._qIdx) { window._ganttQaMsgContentMap['Q' + m._qIdx] = m.text; window._ganttQaMsgKeyIndexMap['Q' + m._qIdx] = _histIdx; }
            else if (!isUser && m._aIdx) { window._ganttQaMsgContentMap['A' + m._aIdx] = m.text; window._ganttQaMsgKeyIndexMap['A' + m._aIdx] = _histIdx; }
            // 💡 [2026-08-29 버그 수정] 원색 파랑(#0056b3) 배경 + 흰 글자 조합이었는데, 대부분의 브라우저
            //    기본 텍스트 선택(드래그) 하이라이트도 비슷한 파란 계열이라 이미 파란 배경 위에서는
            //    "지금 어디까지 선택됐는지"가 거의 안 보였다 — 그래서 복사하려고 드래그해도 선택 범위를
            //    확인할 수 없었음. 배경을 흐린 파랑으로, 글자는 진한 파랑으로 바꿔서 선택 하이라이트가
            //    배경과 뚜렷이 구분되게 한다(선택 안 된 상태에서도 읽기 편함은 그대로 유지).
            // 🎨 [2026-09-21] 질문 분류별 말풍선 색(SAP=빨강/프로젝트=초록/추론=살구, 자동=기존 파랑·회색) — 팔레트는 js/33 _qaClassPalette(데이터). 오류 메시지는 항상 빨강 그대로.
            const _pal = (!m.error && window._qaPaletteFor) ? window._qaPaletteFor(_clsArr[_histIdx]) : null;
            // 🎨 [2026-11-30] 자동(분류 없음) 내 질문 말풍선도 테마색 — js/33 `_qaClassPalette.auto` 와 같은 변수
            const bg = _pal ? (isUser ? _pal.userBg : _pal.aiBg) : (isUser ? 'var(--modal-hdr-bg)' : (m.error ? '#fff0f0' : '#f1f3f5'));
            const fg = (_pal && isUser) ? _pal.userFg : (isUser ? 'var(--modal-hdr-text)' : (m.error ? '#c92a2a' : '#333'));
            const _bd = _pal ? 'border:1px solid ' + _pal.accent + ';' : '';
            // 접힌 상태 — 시퀀스번호 클릭으로 토글
            const _msgKey = isUser ? (m._qIdx ? 'Q' + m._qIdx : null) : (m._aIdx ? 'A' + m._aIdx : null);
            if (m._collapsed && _msgKey) {
                const _prev = (m.text || '').replace(/\n+/g, ' ').slice(0, 70);
                const _prevEsc = _prev.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
                const _seqLblC = isUser
                    ? '<div style="font-size:9px;color:#b0c4de;text-align:right;margin-bottom:1px;padding-right:2px;cursor:pointer;" title="클릭: 펼치기" onclick="window._ganttQaCopyMsgToInput(\'' + _msgKey + '\')">' + _msgKey + '</div>'
                    : '<div style="font-size:9px;color:#bbb;text-align:left;margin-bottom:1px;padding-left:2px;cursor:pointer;" title="클릭: 펼치기" onclick="window._ganttQaCopyMsgToInput(\'' + _msgKey + '\')">' + _msgKey + '</div>';
                return '<div style="display:flex;flex-direction:column;align-items:' + (isUser ? 'flex-end' : 'flex-start') + ';margin-bottom:4px;">'
                    + _seqLblC
                    + '<div onclick="window._ganttQaCopyMsgToInput(\'' + _msgKey + '\')" style="max-width:82%;padding:3px 10px;border-radius:6px;' + _bd + 'background:' + bg + ';color:' + fg + ';font-size:11px;opacity:0.6;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;user-select:none;" title="클릭: 펼치기">'
                    + _prevEsc + ((m.text || '').length > 70 ? '…' : '')
                    + '</div></div>';
            }
            const body = isUser
                ? `<div style="white-space:pre-wrap; word-break:break-word;">${escapeHtml(m.text)}</div>`
                : (function() {
                    if (m.rawHtml) return `<div style="word-break:break-word;">${m.text}</div>`;
                    let _bHtml = ((_clsArr[_histIdx] === 'general' || /^\s*[🔎🔍]\s*AI\s*추론/u.test(String(m.text || ''))) && window._qaCardNewsHtml) ? (window._qaCardNewsHtml(m.text) || window._mdToHtml(m.text)) : window._mdToHtml(m.text, { num: _histIdx === _qaLastAiIdx });
                    // 💡 [2026-09-30] "명령예시" 클릭 → 입력창 자동채움 + 즉시 전송
                    //    한국어가 포함된 "..." 따옴표 문자열만 대상. (?<!=) lookbehind로 attr="값" 형태 제외
                    _bHtml = _bHtml.replace(/(?<!=)"([^"<>]*[가-힣][^"<>]*)"/g, function(_m, cmd) {
                        const esc = cmd.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                        return '<span onclick="(function(){var el=document.getElementById(\'gantt-qa-input\');if(!el)return;el.value=\'' + esc + '\';var btn=document.getElementById(\'gantt-qa-send-btn\');if(btn)btn.click();})()" '
                            + 'style="color:#0057ad;background:#dceeff;border-bottom:1px dashed #4a90d9;border-radius:3px;padding:1px 3px;cursor:pointer;white-space:nowrap;" '
                            + 'title="클릭하면 바로 실행">“' + cmd + '”</span>';
                    });
                    return `<div style="word-break:break-word;">${_bHtml}</div>`;
                })();
            // 💡 [2026-08-31 신규] AI 요약의 👍/👎 피드백 + 일괄개선과 동일한 개념을 AI 문답에도 적용 —
            //    답변 하나하나(m.uid, sendGanttQaMessage에서 부여)에 평가를 남기면, 쌓인 👎 케이스를
            //    [📝 프롬프트 → 🤖 일괄개선]에서 한 번에 모아 프롬프트 개선을 요청할 수 있다.
            // 🏷 [2026-12-11 사용자 요청] 답변 아래 한 줄: 왼쪽 분류 칩(누르면 그 분류로 다시 답) · 오른쪽 🚩 이슈 리포트. 👍👎 는 쓰임이 없어 뺐다(옛 평가 기록은 그대로)
            const feedbackHtml = (!isUser && !m.pending && !m.error && !m.viz && !m.tgResult && !/^\s*(📄|📱|📂|⏳)/u.test(String(m.text || '')) && window._qaChipRowHtml)
                ? window._qaChipRowHtml(m, _histIdx, (typeof _clsArr !== 'undefined' && _clsArr) ? _clsArr[_histIdx] : '') : '';
            // 💡 [2026-09-08 신규] 재질문 패턴 감지 힌트 — 방금 질문이 이 답변 직후에 나온 이전 질문과
            //    거의 같으면(window._ganttQaCheckReaskPattern) "이 답변에 문제가 있었을 수도 있다"고
            //    알려주고, 사람이 확인하면 그대로 👎 피드백으로 기록한다(AI 호출 없이 기존 피드백/
            //    일괄개선 파이프라인 재사용). 이미 피드백이 남아있으면(호불호 어느 쪽이든) 중복 표시 안 함.
            const reaskHintHtml = (!isUser && m.possibleDissatisfaction && !window._qaFeedbackFor(m.uid)) ? `
                <div style="display:flex; justify-content:flex-end; align-items:center; gap:6px; margin-top:4px; font-size:10.5px; color:#e8590c;">
                    <span>🔁 비슷한 질문을 다시 물어보신 것 같아요 — 이 답변에 문제가 있었나요?</span>
                    <button onclick="window.saveGanttQaFeedback('${m.uid}','bad')" style="font-size:10.5px; padding:2px 7px; border:1px solid #eeb0ac; background:#fbe4e2; color:#b1432f; border-radius:5px; font-weight:bold; cursor:pointer; white-space:nowrap;">👎 네</button>
                    <button onclick="window._ganttQaDismissReaskHint('${m.uid}')" style="font-size:10.5px; padding:2px 7px; border:1px solid #ccc; background:#f8f9fa; color:#555; border-radius:5px; cursor:pointer; white-space:nowrap;">아니에요</button>
                </div>` : '';
            // 💡 [2026-09-01 신규] "📤 메일 작성/발송" — 이 메시지가 만든 초안이 아직 pending 중일 때만
            //    버튼을 보여줌(그 사이 새 초안이 생기거나 이미 발송/취소됐으면 id가 안 맞아 자동으로 사라짐).
            const mailDraftHtml = (!isUser && m.mailDraftId && window._ganttQaPendingMailDraft && window._ganttQaPendingMailDraft.id === m.mailDraftId)
                ? `<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
                    <button onclick="window._aiSendPendingMailDraft('${m.mailDraftId}', this)" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="font-size:11.5px; padding:5px 12px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">📤 이대로 보내기</button>
                    <button onclick="window._aiCancelPendingMailDraft('${m.mailDraftId}')" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="font-size:11.5px; padding:5px 12px; border:1px solid #ccc; background:#f8f9fa; color:#555; border-radius:6px; cursor:pointer; transition:background .15s;">취소</button>
                </div>`
                : '';
            // 💡 [2026-09-01 신규] "📢 공지 등록"/"📌 알람 세부 설정" — 메일 초안과 동일한 방식으로,
            //    이 메시지가 만든 초안이 아직 pending 중일 때만 버튼을 보여준다.
            const noticeDraftHtml = (!isUser && m.noticeDraftId && window._ganttQaPendingNoticeDraft && window._ganttQaPendingNoticeDraft.id === m.noticeDraftId)
                ? `<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
                    <button onclick="window._aiRegisterPendingNoticeDraft('${m.noticeDraftId}', this)" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="font-size:11.5px; padding:5px 12px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">📢 이대로 등록</button>
                    <button onclick="window._aiCancelPendingNoticeDraft('${m.noticeDraftId}')" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="font-size:11.5px; padding:5px 12px; border:1px solid #ccc; background:#f8f9fa; color:#555; border-radius:6px; cursor:pointer; transition:background .15s;">취소</button>
                </div>`
                : '';
            const alarmDraftHtml = (!isUser && m.alarmDraftId && window._ganttQaPendingAlarmDraft && window._ganttQaPendingAlarmDraft.id === m.alarmDraftId)
                ? `<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
                    <button onclick="window._aiApplyPendingAlarmDraft('${m.alarmDraftId}', this)" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="font-size:11.5px; padding:5px 12px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">📌 이대로 적용</button>
                    <button onclick="window._aiCancelPendingAlarmDraft('${m.alarmDraftId}')" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="font-size:11.5px; padding:5px 12px; border:1px solid #ccc; background:#f8f9fa; color:#555; border-radius:6px; cursor:pointer; transition:background .15s;">취소</button>
                </div>`
                : '';
            // 💡 [2026-09-03 신규] Gantt 수정 초안 버튼 (✏️ 이대로 적용 / 취소)
            const ganttEditDraftHtml = (!isUser && m.ganttEditDraftId && window._ganttQaPendingEditDraft && window._ganttQaPendingEditDraft.id === m.ganttEditDraftId)
                ? `<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
                    <button onclick="window._aiApplyPendingGanttEditDraft('${m.ganttEditDraftId}', this)" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="font-size:11.5px; padding:5px 12px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">✏️ 이대로 적용</button>
                    <button onclick="window._aiCancelPendingGanttEditDraft('${m.ganttEditDraftId}')" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="font-size:11.5px; padding:5px 12px; border:1px solid #ccc; background:#f8f9fa; color:#555; border-radius:6px; cursor:pointer; transition:background .15s;">취소</button>
                </div>`
                : '';
            // 💡 [2026-09-03 신규] Gantt 새 행 추가 초안 버튼 (➕ 이대로 추가 / 취소)
            const ganttAddDraftHtml = (!isUser && m.ganttAddDraftId && window._ganttQaPendingAddDraft && window._ganttQaPendingAddDraft.id === m.ganttAddDraftId)
                ? `<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
                    <button onclick="window._aiApplyPendingGanttAddDraft('${m.ganttAddDraftId}', this)" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="font-size:11.5px; padding:5px 12px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">➕ 이대로 추가</button>
                    <button onclick="window._aiCancelPendingGanttAddDraft('${m.ganttAddDraftId}')" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="font-size:11.5px; padding:5px 12px; border:1px solid #ccc; background:#f8f9fa; color:#555; border-radius:6px; cursor:pointer; transition:background .15s;">취소</button>
                </div>`
                : '';
            // 💡 [2026-09-07 신규] "다른 프로젝트를 열어서 실행" 확인 카드 — 화면 전체가 그 프로젝트로
            //    바뀌는 큰 동작이라 다른 초안(메일/공지/알람/Gantt수정)과 똑같이 확인 버튼을 거친다.
            const openExecDraftHtml = (!isUser && m.openExecDraftId && window._ganttQaPendingOpenExecDraft && window._ganttQaPendingOpenExecDraft.id === m.openExecDraftId)
                ? `<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
                    <button onclick="window._aiOpenProjectAndReask('${m.openExecDraftId}', this)" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="font-size:11.5px; padding:5px 12px; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">${window._currentLang === 'en' ? '🔓 Open project & proceed' : '🔓 프로젝트 열어서 처리'}</button>
                    <button onclick="window._aiCancelPendingOpenExecDraft('${m.openExecDraftId}')" onmouseover="this.style.background='#e9ecef';" onmouseout="this.style.background='#f8f9fa';" style="font-size:11.5px; padding:5px 12px; border:1px solid #ccc; background:#f8f9fa; color:#555; border-radius:6px; cursor:pointer; transition:background .15s;">${window._currentLang === 'en' ? 'Cancel' : '취소'}</button>
                </div>`
                : '';
            // 🔽 [2026-09-16 신규, 사용자 요청] 객관식(고정 목록) 질문은 자유 텍스트 대신 드롭다운으로
            //    답하게 한다 — window._ganttQaPendingChoiceDropdown(js/04h)이 채워둔 상태를 이
            //    메시지의 choiceDropdownId와 대조해서만 그린다(다른 draft 카드들과 동일한 패턴).
            const choiceDropdownHtml = (!isUser && m.choiceDropdownId && window._ganttQaPendingChoiceDropdown && window._ganttQaPendingChoiceDropdown.id === m.choiceDropdownId)
                ? window._ganttQaRenderChoiceDropdownHtml(window._ganttQaPendingChoiceDropdown)
                : '';
            // 🆕 [2026-09-28] 구매오더 필수 입력 통합 폼 (사번+프로젝트코드+요청사유+목적)
            const poFieldsFormHtml = (!isUser && m.poFieldsFormId && window._ganttQaPoFieldsForm && window._ganttQaPoFieldsForm.id === m.poFieldsFormId)
                ? (window._ganttQaRenderPoFieldsFormHtml ? window._ganttQaRenderPoFieldsFormHtml(window._ganttQaPoFieldsForm) : '')
                : '';
            // 🔄 [2026-09-29 개선] 승인원 표지 통합 6필드 폼 (담당자/팀장/Revision/Remark/출력형식/가승인원여부)
            const approvalAllFieldsFormHtml = (!isUser && m.approvalAllFieldsFormId && window._ganttQaApprovalAllFieldsForm && window._ganttQaApprovalAllFieldsForm.id === m.approvalAllFieldsFormId)
                ? (window._ganttQaRenderApprovalAllFieldsFormHtml ? window._ganttQaRenderApprovalAllFieldsFormHtml(window._ganttQaApprovalAllFieldsForm) : '')
                : '';
            // 🆕 [2026-09-29] 입고 처리 PO 번호 입력 폼 (후보 없을 때 텍스트 채팅 대체)
            const grEbelnFormHtml = (!isUser && m.grEbelnFormId && window._ganttQaGrEbelnForm && window._ganttQaGrEbelnForm.id === m.grEbelnFormId)
                ? (window._ganttQaRenderGrEbelnFormHtml ? window._ganttQaRenderGrEbelnFormHtml(window._ganttQaGrEbelnForm) : '')
                : '';
            // ✅ [2026-09-16 신규, 사용자 요청] "확인/저장해줘/취소"류 짧은 확인성 답변 버튼 —
            // 메일/공지/알람 초안 버튼(위)과 완전히 같은 패턴, js/04h의 window._ganttQaPendingConfirmButtons
            // 참고. CLAUDE.md "⚡ AI 문답 확인성 질문" 절 참고.
            const confirmButtonsHtml = (!isUser && m.confirmButtonsId && window._ganttQaPendingConfirmButtons && window._ganttQaPendingConfirmButtons.id === m.confirmButtonsId)
                ? window._ganttQaRenderConfirmButtonsHtml(window._ganttQaPendingConfirmButtons)
                : '';
            // 📂 [2026-09-28 신규] 구매오더 완료 후 저장경로 클릭 버튼 — 클릭 시 탐색기로 해당 파일 위치 오픈
            const savePathsHtml = (!isUser && m.savePaths && (m.savePaths.xlsPaths || m.savePaths.pdfPaths))
                ? (function() {
                    const _lang = window._currentLang === 'en';
                    const _btns = [];
                    (m.savePaths.xlsPaths || []).forEach(function(p) {
                        const fn = p.split('\\').pop() || p;
                        _btns.push('<button onclick="window._ganttQaOpenFolder(\'' + p.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + '\')" title="' + escapeHtml(p) + '" style="font-size:11px; padding:3px 9px; border:1px solid #a8c8a0; background:#eaf7e4; color:#1f6b1a; border-radius:5px; cursor:pointer; margin:2px; max-width:240px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:inline-block; vertical-align:middle;">📊 ' + escapeHtml(fn) + '</button>');
                    });
                    (m.savePaths.pdfPaths || []).forEach(function(p) {
                        const fn = p.split('\\').pop() || p;
                        _btns.push('<button onclick="window._ganttQaOpenFolder(\'' + p.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + '\')" title="' + escapeHtml(p) + '" style="font-size:11px; padding:3px 9px; border:1px solid #a0b8d8; background:#e6eff8; color:#1a3a6a; border-radius:5px; cursor:pointer; margin:2px; max-width:240px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; display:inline-block; vertical-align:middle;">📜 ' + escapeHtml(fn) + '</button>');
                    });
                    if (!_btns.length) return '';
                    return '<div style="margin-top:5px; padding:5px 8px; background:#f8fcf6; border:1px solid #d0e8c8; border-radius:6px;">'
                        + '<div style="font-size:10.5px; color:#888; margin-bottom:3px;">' + (_lang ? '📂 Saved files — click to open in Explorer:' : '📂 저장된 파일 — 클릭하면 탐색기로 열립니다:') + '</div>'
                        + '<div style="display:flex; flex-wrap:wrap; gap:2px;">' + _btns.join('') + '</div>'
                        + '</div>';
                })()
                : '';
            // 📂 [2026-10-16] 저장 경로 자동 감지 버튼 — 위 savePaths처럼 명령이 따로 넘겨주지
            //    않아도 답변 본문에 저장 경로가 있으면 항상 붙는다. 이미 파일 버튼(savePaths)이
            //    있거나 답변이 자체 "폴더 열기" 버튼을 rawHtml로 넣은 경우엔 중복이라 건너뛴다.
            const autoFolderHtml = (!isUser && !m.pending && !m.error && !savePathsHtml
                    && !(m.rawHtml && /sap-open-folder|_ganttQaOpenFolder/.test(m.text || ''))
                    && window._ganttQaDetectSavedPaths)
                ? (function() {
                    const _paths = window._ganttQaDetectSavedPaths(m.text);
                    if (!_paths.length) return '';
                    const _fEn = window._currentLang === 'en';
                    return '<div style="display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; margin-top:5px;">'
                        + _paths.map(function(p) {
                            const _arg = p.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                            const _leaf = p.split('\\').filter(Boolean).pop() || p;
                            return '<button onclick="window._ganttQaOpenFolder(\'' + _arg + '\')"'
                                + ' title="' + escapeHtml(p) + '"'
                                + ' onmouseover="this.style.background=\'#dcecf7\';" onmouseout="this.style.background=\'#eaf2fa\';"'
                                + ' style="font-size:11px; padding:3px 10px; border:1px solid #a9c8e6; background:#eaf2fa;'
                                + ' color:#1a4d80; border-radius:5px; cursor:pointer; font-weight:bold; white-space:nowrap;'
                                + ' max-width:260px; overflow:hidden; text-overflow:ellipsis; transition:background .15s;">'
                                + '📂 ' + (_fEn ? 'Open' : '열기') + ' · ' + escapeHtml(_leaf) + '</button>';
                        }).join('')
                        + '</div>';
                })()
                : '';
            const _seqLabel = isUser
                ? (m._qIdx ? '<div style="font-size:9px;color:#b0c4de;text-align:right;margin-bottom:1px;padding-right:2px;cursor:pointer;" title="클릭: 접기 + 입력창으로 복사" onclick="window._ganttQaCopyMsgToInput(\'Q' + m._qIdx + '\')">Q' + m._qIdx + '</div>' : '')
                : (m._aIdx ? '<div style="font-size:9px;color:#bbb;text-align:left;margin-bottom:1px;padding-left:2px;cursor:pointer;" title="클릭: 접기 + 입력창으로 복사" onclick="window._ganttQaCopyMsgToInput(\'A' + m._aIdx + '\')">A' + m._aIdx + (function () {
                    // 🏷 [2026-12-11 사용자 요청 "SAP·추론·프로젝트 구분"] 답 번호 옆에 분류 꼬리표 — 말풍선 색과 같은 색
                    var cls = _clsArr[_histIdx], pal = window._qaPaletteFor ? window._qaPaletteFor(cls) : null;
                    var lab = { sap: '🏭 SAP', project: '📊 프로젝트', general: '💡 추론' }[cls];
                    return (lab && pal && !m.error) ? ' <span style="margin-left:4px; padding:0 6px; border-radius:8px; background:' + pal.selBg + '; color:' + pal.selFg + '; border:1px solid ' + pal.selBorder + '; font-size:9.5px;">' + lab + '</span>' : '';
                })() + '</div>' : '');
            return `<div style="display:flex; flex-direction:column; align-items:${isUser ? 'flex-end' : 'flex-start'}; margin-bottom:10px;">
                ${_seqLabel}
                <div style="max-width:82%; padding:9px 12px; border-radius:10px; ${_bd} background:${bg}; color:${fg}; font-size:12.5px; line-height:1.55;">${body}</div>
                ${feedbackHtml ? `<div style="max-width:82%; width:100%;">${feedbackHtml}</div>` : ''}
                ${reaskHintHtml ? `<div style="max-width:82%; width:100%;">${reaskHintHtml}</div>` : ''}
                ${mailDraftHtml ? `<div style="max-width:82%; width:100%;">${mailDraftHtml}</div>` : ''}
                ${noticeDraftHtml ? `<div style="max-width:82%; width:100%;">${noticeDraftHtml}</div>` : ''}
                ${alarmDraftHtml ? `<div style="max-width:82%; width:100%;">${alarmDraftHtml}</div>` : ''}
                ${ganttEditDraftHtml ? `<div style="max-width:82%; width:100%;">${ganttEditDraftHtml}</div>` : ''}
                ${ganttAddDraftHtml ? `<div style="max-width:82%; width:100%;">${ganttAddDraftHtml}</div>` : ''}
                ${openExecDraftHtml ? `<div style="max-width:82%; width:100%;">${openExecDraftHtml}</div>` : ''}
                ${choiceDropdownHtml ? `<div style="max-width:82%; width:100%;">${choiceDropdownHtml}</div>` : ''}
                ${poFieldsFormHtml ? `<div style="max-width:90%; width:100%;">${poFieldsFormHtml}</div>` : ''}
                ${approvalAllFieldsFormHtml ? `<div style="max-width:90%; width:100%;">${approvalAllFieldsFormHtml}</div>` : ''}
                ${grEbelnFormHtml ? `<div style="max-width:90%; width:100%;">${grEbelnFormHtml}</div>` : ''}
                ${confirmButtonsHtml ? `<div style="max-width:82%; width:100%;">${confirmButtonsHtml}</div>` : ''}
                ${savePathsHtml ? `<div style="max-width:90%; width:100%;">${savePathsHtml}</div>` : ''}
                ${autoFolderHtml ? `<div style="max-width:90%; width:100%;">${autoFolderHtml}</div>` : ''}
            </div>`;
        }).join('');
        box.scrollTop = box.scrollHeight;
        if (window._ganttQaMaybeSpeakLatest) window._ganttQaMaybeSpeakLatest(); // 🎙️ 음성 답변 켜져있으면 새 답변 자동으로 읽어줌
        window._ganttQaPersistHistory(); // 💾 [2026-11-13] 렌더될 때마다 저장 — 모든 history 변경이 결국 이 렌더를 거친다
    };

    // 💾 [2026-11-13 사용자 요청 "새로고침하면 삭제되지 않았으면 좋겠음"] 위 주석에 있던 "대화는
    //    저장하지 않는 휘발성 세션 상태"를 뒤집는다 — localStorage 1건에 **현재 프로젝트의 대화만**
    //    저장한다(다른 프로젝트 "질문 대상"으로 물어본 대화는 전처럼 휘발 — 프로젝트를 바꾸면 그
    //    자리에서 이미 새로 시작하는 기존 규칙과 같은 맥락). 저장은 `_renderGanttQaMessages` 끝
    //    **한 곳**에서만 한다 — history를 바꾸는 263곳 전부에 저장 호출을 심는 대신, "바뀌면 결국
    //    다시 그린다"는 기존 관례(모든 push 뒤에 이미 렌더를 부르고 있었다)를 그대로 탄다.
    // ⚠️ `pending`(⏳ 응답 대기 중)·`choiceDropdownId`/`confirmButtonsId`/`poFieldsFormId`/
    //    `approvalAllFieldsFormId`(버튼·폼이 달린 말풍선)는 **저장하지 않는다** — 그 버튼들은
    //    메모리 안의 임시 id/핸들러를 참조하는데 새로고침하면 그 임시 상태가 사라져 눌러도
    //    죽은 버튼이 된다. 또 `pending`은 진행 중이던 네트워크 요청 자체가 새로고침으로 끊겨
    //    "⏳ 처리 중..."인 채 영원히 멈춘 말풍선만 남긴다 — 차라리 안 보이는 게 맞다.
    window._ganttQaPersistHistory = function() {
        try {
            if (window._ganttQaTargetProject) return; // 🔀 "다른 프로젝트" 질문 대상 대화는 저장 안 함(기존처럼 휘발)
            const fid = window.currentDriveFileId || '';
            if (!fid) return; // 열려 있는 프로젝트가 없으면 저장할 맥락이 없다
            // 🧹 [2026-11-13] "질문 대상" 드롭다운이 아니라 📂 프로젝트 열기로 실제 프로젝트가 바뀐
            //    경우(기존에도 있던 간극 — _ganttQaHistory는 그 경로에서 안 비워진다)를 저장 시점에
            //    걸러낸다. 안 그러면 전환 직후 한 렌더에 옛 프로젝트 대화가 **새 프로젝트 소유로**
            //    저장돼, 나중에 그 새 프로젝트를 열 때 한 번도 안 물어본 질문이 "전에 물어봤던 것"
            //    처럼 복원된다 — 저장 자체를 건너뛰는 게 엉뚱한 프로젝트에 데이터를 붙이는 것보다 낫다.
            if (window._ganttQaHistoryFid && window._ganttQaHistoryFid !== fid) {
                window._ganttQaHistoryFid = fid;
                return;
            }
            window._ganttQaHistoryFid = fid;
            const MAX = 150; // 과도한 localStorage 사용 방지 — 최근 150개만 보관
            const clean = window._ganttQaHistory
                .filter(function(m) { return !m.pending && !m.choiceDropdownId && !m.confirmButtonsId && !m.poFieldsFormId && !m.approvalAllFieldsFormId; })
                .slice(-MAX);
            if (!window._qaBotTab) localStorage.setItem('gantt_qa_history_v1', JSON.stringify({ driveFileId: fid, history: clean }));
        } catch (e) { /* 용량 초과 등은 조용히 포기 — 대화 지속에 꼭 필요한 기능은 아님 */ }
    };
    // 📂 [2026-11-13] 모달을 열 때 복원 — **이번 세션에서 이미 뭔가 대화한 상태면 건너뛴다**
    //    (저장된 옛 대화로 지금 메모리의 새 대화를 덮어쓰면 안 됨). 저장된 프로젝트와 지금 열린
    //    프로젝트가 다르면 복원하지 않는다(다른 프로젝트 얘기가 섞여 보이면 더 혼란스럽다).
    window._ganttQaRestoreHistory = function() {
        if (window._ganttQaHistory && window._ganttQaHistory.length) return;
        try {
            const raw = localStorage.getItem('gantt_qa_history_v1');
            if (!raw) return;
            const saved = JSON.parse(raw);
            if (!saved || !Array.isArray(saved.history) || !saved.history.length) return;
            if (!window.currentDriveFileId || saved.driveFileId !== window.currentDriveFileId) return;
            window._ganttQaHistory = saved.history;
        } catch (e) { /* 손상된 저장값은 무시하고 빈 대화로 시작 */ }
    };

    // 💡 [2026-08-28 신규] AI 문답이 실제로 앱 데이터를 바꿀 수 있는 유일한 통로 — AI 답변 끝에 붙는
    //    [[ACTION:SET_ALARM:번호]] 태그를 찾아 그 행의 알람(_알림)을 실제로 켠다. wrToggleAlarm()과
    //    달리 "토글"이 아니라 "설정"이라서 이미 켜져 있으면 아무 것도 건드리지 않고 그 사실만 알려준다
    //    (안전한 재실행). rowIndex가 잘못됐거나(응답 이후 행이 삭제됨 등) 유효하지 않으면 실패로 반환.
    window._aiAssistSetAlarm = function(rowIndex) {
        const row = globalData && globalData[rowIndex];
        if (!row || row._level === undefined) return { ok: false };
        const label = (row._level === 0 ? row._origDev : row._level === 1 ? row._origT1
            : row._level === 2 ? row._origT2 : row._level === 3 ? row._origT3 : row._origT4) || '(제목없음)';
        const alreadyOn = !!row._알림;
        if (!alreadyOn) {
            row._알림 = true;
            logChange(rowIndex, -1, '알림 설정', '알림 켜짐', 'AI 문답으로 설정');
            renderTable(globalData);
            applyFilters();
            if (window.paintRowSelection) window.paintRowSelection();
            const alarmPanel = document.getElementById('tab-alarm');
            if (alarmPanel && alarmPanel.classList.contains('active') && window.renderAlarmTab) window.renderAlarmTab();
        }
        return { ok: true, alreadyOn: alreadyOn, taskName: label };
    };

    // 💡 [2026-08-28 신규] 위 window._aiAssistSetAlarm의 "끄기" 짝 — "알람 해제해줘/꺼줘/취소해줘" 요청에
    //    대응한다. 이미 꺼져 있으면(원래부터 알람이 없던 업무 포함) 아무 것도 건드리지 않고 그 사실만
    //    알려준다(안전한 재실행 — SET_ALARM과 대칭되는 설계).
    window._aiAssistClearAlarm = function(rowIndex) {
        const row = globalData && globalData[rowIndex];
        if (!row || row._level === undefined) return { ok: false };
        const label = (row._level === 0 ? row._origDev : row._level === 1 ? row._origT1
            : row._level === 2 ? row._origT2 : row._level === 3 ? row._origT3 : row._origT4) || '(제목없음)';
        const alreadyOff = !row._알림;
        if (!alreadyOff) {
            row._알림 = false;
            logChange(rowIndex, -1, '알림 설정', '알림 꺼짐', 'AI 문답으로 설정');
            renderTable(globalData);
            applyFilters();
            if (window.paintRowSelection) window.paintRowSelection();
            const alarmPanel = document.getElementById('tab-alarm');
            if (alarmPanel && alarmPanel.classList.contains('active') && window.renderAlarmTab) window.renderAlarmTab();
        }
        return { ok: true, alreadyOff: alreadyOff, taskName: label };
    };

    // ── 💡 [2026-09-03 신규] AI 문답 Gantt 직접 조작 헬퍼 ──────────────────────────────────────
    //    알람(SET/CLEAR_ALARM)과 동일한 설계 — globalData를 직접 수정하고 recalculateSchedules 호출.
    //    오류 시 { ok: false } 반환, 성공 시 { ok: true, taskName, ... } 반환.

    // 공통: 레벨별 업무명 추출 (내부 유틸 — 아래 함수들이 공유)
    const _aiGetTaskLabel = function(row) {
        if (!row) return '(알 수 없음)';
        return (row._level === 0 ? row._origDev : row._level === 1 ? row._origT1
            : row._level === 2 ? row._origT2 : row._level === 3 ? row._origT3 : row._origT4) || '(제목없음)';
    };

    // 🗑️ 행 삭제 — 확인 모달 없이 즉시 삭제 (AI 문답 전용 경로 / Undo로 복구 가능)
    window._aiAssistDeleteRow = function(rowIndex) {
        const row = typeof globalData !== 'undefined' && globalData && globalData[rowIndex];
        if (!row || row._level === undefined) return { ok: false };
        const label = _aiGetTaskLabel(row);
        globalData.splice(rowIndex, 1);
        window.changeLogs.push({
            time: new Date().toLocaleString('ko-KR'),
            userName: window.currentUserName || '비로그인',
            rowName: rowIndex,
            colName: '행 조작',
            rowNameIsIndex: true,   // ⚠️ js/59 일일보고 자동 적립이 byNo 로 오인하지 않도록(2026-11-30)
            oldVal: label,
            newVal: 'AI 문답으로 삭제됨'
        });
        window.recalculateSchedules();
        return { ok: true, taskName: label };
    };

    // 📊 상태 변경 (진행/완료/대기/보류)
    window._aiAssistSetStatus = function(rowIndex, status) {
        const row = typeof globalData !== 'undefined' && globalData && globalData[rowIndex];
        if (!row || row._level === undefined) return { ok: false };
        if (typeof colIdx === 'undefined' || colIdx.status === -1) return { ok: false, error: '상태 열 없음' };
        const label = _aiGetTaskLabel(row);
        const oldStatus = row[colIdx.status] || '';
        // 🏷 [2026-11-26] 상태는 세 가지(할 일/한 일/막힌 일 = 진행/완료/지연) — 화면 이름·옛 값(대기·보류)도 받아 저장값으로
        if (window._ganttStatusStore) { const st = window._ganttStatusStore(status); if (!st) return { ok: false, error: '알 수 없는 상태: ' + status }; status = st; }
        row[colIdx.status] = status;
        logChange(rowIndex, colIdx.status, '상태 변경', `${oldStatus} → ${status}`, 'AI 문답으로 변경');
        // 💡 [2026-10-28] 상태 하나는 날짜에 영향이 없어 recalculateSchedules() 전체(표 전체 재생성)가
        //    필요 없음 — js/04i updateStatus와 동일하게 바뀐 이 행만 패치(js/04j _patchStatusRowDom).
        if (window._patchStatusRowDom) window._patchStatusRowDom(rowIndex);
        if (typeof applyFilters === 'function') applyFilters();
        if (window.pushUndoSnapshot) window.pushUndoSnapshot();
        return { ok: true, taskName: label, from: oldStatus, to: status };
    };

    // 🔒 일정 잠금/해제 토글 (열쇠 표시)
    window._aiAssistToggleKey = function(rowIndex) {
        const row = typeof globalData !== 'undefined' && globalData && globalData[rowIndex];
        if (!row || row._level === undefined) return { ok: false };
        const label = _aiGetTaskLabel(row);
        const wasLocked = !!(row._startForced && row._planForced);
        if (window._applyScheduleLockToIndices) {
            window._applyScheduleLockToIndices([rowIndex], !wasLocked, true);
        } else {
            // 폴백: 직접 처리
            if (!wasLocked) {
                if (typeof colIdx !== 'undefined' && colIdx.start !== -1 && row._calcStartTs) row[colIdx.start] = formatTsToYMD(row._calcStartTs);
                if (typeof colIdx !== 'undefined' && colIdx.plan !== -1 && row._calcPlanTs) row[colIdx.plan] = formatTsToYMD(row._calcPlanTs);
                row._startForced = true; row._planForced = true;
            } else {
                row._startForced = false; row._planForced = false;
            }
        }
        logChange(rowIndex, -1, '일정 모드', (!wasLocked ? '🔒 고정' : '🔓 자동') + ' (AI 문답으로 변경)');
        window.recalculateSchedules();
        return { ok: true, taskName: label, locked: !wasLocked };
    };

    // 📐 WBS 레벨 변경 (0~4)
    window._aiAssistSetLevel = function(rowIndex, newLevel) {
        const row = typeof globalData !== 'undefined' && globalData && globalData[rowIndex];
        if (!row || row._level === undefined) return { ok: false };
        newLevel = Math.max(0, Math.min(4, parseInt(newLevel, 10)));
        if (isNaN(newLevel)) return { ok: false, error: '잘못된 레벨 값' };
        const oldLevel = row._level;
        if (oldLevel === newLevel) return { ok: true, taskName: _aiGetTaskLabel(row), sameLevel: true };
        const taskTxt = (_aiGetTaskLabel(row) || '새로운 업무').trim();
        row._level = newLevel;
        row._origDev = ''; row._origT1 = ''; row._origT2 = ''; row._origT3 = ''; row._origT4 = '';
        if (newLevel === 0) row._origDev = taskTxt;
        else if (newLevel === 1) row._origT1 = taskTxt;
        else if (newLevel === 2) row._origT2 = taskTxt;
        else if (newLevel === 3) row._origT3 = taskTxt;
        else row._origT4 = taskTxt;
        const dur = row._finalDuration || 1;
        if (typeof colIdx !== 'undefined') {
            if (colIdx.dur1 !== -1) row[colIdx.dur1] = (newLevel === 1) ? dur.toString() : '';
            if (colIdx.dur2 !== -1) row[colIdx.dur2] = (newLevel === 2) ? dur.toString() : '';
            if (colIdx.dur3 !== -1) row[colIdx.dur3] = (newLevel === 3) ? dur.toString() : '';
            if (colIdx.dur4 !== -1) row[colIdx.dur4] = (newLevel === 4) ? dur.toString() : '';
        }
        logChange(rowIndex, -1, '계층 변경', `Lv${oldLevel} → Lv${newLevel}`, 'AI 문답으로 변경');
        window.recalculateSchedules();
        return { ok: true, taskName: taskTxt, from: oldLevel, to: newLevel };
    };

    // 🎯 [2026-09-08 신규] "G212로 이동해줘"처럼 방향 없이 화면에서 그 업무로 찾아가기만 하는 요청 —
    //    데이터는 전혀 안 건드리고 표의 #G{n} 인용을 클릭했을 때와 완전히 동일한 window._aiJumpToRow
    //    (08-filter-ui.js)를 그대로 재사용한다(Gantt 탭 전환 + WBS 펼침 + 스크롤 + 하이라이트).
    window._aiAssistGotoRow = function(rowIndex) {
        if (typeof globalData === 'undefined' || !globalData || !globalData[rowIndex] || globalData[rowIndex]._level === undefined) return { ok: false };
        const label = _aiGetTaskLabel(globalData[rowIndex]);
        if (window._aiJumpToRow) window._aiJumpToRow(rowIndex);
        return { ok: true, taskName: label };
    };

    // 🗂️ [2026-09-08 신규] "Summary 탭 보여줘"처럼 Gantt 업무와 무관하게 다른 탭 자체를 열어달라는
    //    요청 — 사이드바 탭 버튼(kortek_pm.html의 data-tab)을 클릭했을 때와 완전히 동일한
    //    window.switchTab(23-sidebar-tabs.js)을 그대로 재사용. 목록에 없는 이름이 오면(AI가 잘못된
    //    영문명을 지어낸 경우 대비) 실행하지 않고 실패로 반환.
    window._aiAssistSwitchTab = function(tabName) {
        const VALID_TABS = ['summary', 'briefspec', 'mctable', 'elecparts', 'gantt', 'calendar', 'weekly', 'alarm', 'address'];
        const t = (tabName || '').toString().trim().toLowerCase();
        if (!VALID_TABS.includes(t) || !window.switchTab) return { ok: false };
        window.switchTab(t);
        return { ok: true, tabName: t };
    };

    // ⬆️⬇️ 행 N칸 이동 (direction: 'UP'|'DOWN', steps: 칸 수)
    window._aiAssistMoveRow = function(rowIndex, direction, steps) {
        if (typeof globalData === 'undefined' || !globalData || !globalData[rowIndex]) return { ok: false };
        const label = _aiGetTaskLabel(globalData[rowIndex]);
        steps = Math.max(1, Math.min(50, parseInt(steps, 10) || 1));
        const dir = String(direction).toUpperCase() === 'DOWN' ? 1 : -1;
        let cur = rowIndex;
        // 🐛 [2026-09-08 버그수정] steps가 여러 칸이면 window.moveRow가 스텝마다 전체 일정을 다시
        //    계산(recalculateSchedules)하는데, 최대 50번이 한 호출 스택 안에서 연달아 실행되면 화면이
        //    몇 초간 멈춘 것처럼 보였다("이동해줘 하면 이동은 해줬는데 기능이 먹통이 됨"). 이동하는
        //    동안엔 매 스텝의 재계산을 건너뛰도록(04i-core-app-upload-utils-4.js의 moveRow 참고)
        //    표시해두고, 다 옮긴 뒤 여기서 딱 한 번만 재계산한다.
        window._aiBulkRowMove = true;
        try {
            for (let i = 0; i < steps; i++) {
                const next = window.moveRow(cur, dir);
                if (next == null) break;
                cur = next;
            }
        } finally {
            window._aiBulkRowMove = false;
        }
        window.recalculateSchedules();
        return { ok: true, taskName: label };
    };

    // 🔀 행 srcIdx를 targetIdx 바로 앞으로 이동 (서브트리 포함)
    window._aiAssistMoveRowBefore = function(srcIdx, targetIdx) {
        if (typeof globalData === 'undefined' || !globalData) return { ok: false };
        const srcRow = globalData[srcIdx]; const tgtRow = globalData[targetIdx];
        if (!srcRow || srcRow._level === undefined || !tgtRow || tgtRow._level === undefined) return { ok: false };
        if (srcIdx === targetIdx) return { ok: false, error: '같은 행입니다' };
        const srcLabel = _aiGetTaskLabel(srcRow); const tgtLabel = _aiGetTaskLabel(tgtRow);
        // src 서브트리 범위 계산
        const srcLv = srcRow._level;
        let srcEnd = srcIdx;
        for (let j = srcIdx + 1; j < globalData.length; j++) {
            if (typeof globalData[j]._level === 'number' && globalData[j]._level > srcLv) srcEnd = j;
            else break;
        }
        const srcBlock = globalData.splice(srcIdx, srcEnd - srcIdx + 1);
        // 제거 후 targetIdx 재계산
        let newTarget = targetIdx > srcIdx ? targetIdx - srcBlock.length : targetIdx;
        newTarget = Math.max(1, Math.min(globalData.length, newTarget)); // 0번(헤더) 앞엔 불가
        globalData.splice(newTarget, 0, ...srcBlock);
        logChange(srcIdx, -1, '행 이동', `"${srcLabel}" → "${tgtLabel}" 앞으로 이동`, 'AI 문답으로 변경');
        window.recalculateSchedules();
        return { ok: true, srcName: srcLabel, tgtName: tgtLabel };
    };

    // 💡 [2026-08-28 신규 → 같은 날 수정] 위 window._linkifyTaskRefs가 "#98" 옆에 붙여주는 📌 아이콘의
    //    클릭 핸들러 — 처음엔 window._aiAssistSetAlarm(항상 "켜기"만 하고 이미 켜져 있으면 그 사실만
    //    알려줌)을 그대로 썼는데, "한 번 클릭하면 켜고 한 번 더 클릭하면 꺼지게(토글) 해달라"는 피드백으로
    //    "No." 칸의 행별 알람 핀(window.wrToggleAlarm, 5649줄)과 동일한 진짜 토글 방식으로 바꿨다.
    //    (AI가 "알람 걸어줘" 같은 말로 요청했을 때 처리하는 [[ACTION:SET_ALARM]] 쪽은 "걸어줘"라는 표현
    //    자체가 켜기를 의미하므로 그대로 "켜기 전용" 동작을 유지 — window._aiAssistSetAlarm은 안 건드림.)
