// [분리됨] 원본: js/04-core-app.js 의 203~1181행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 구글 드라이브 연동 로직
// =========================================================
    // 🛠️ 구글 드라이브 연동 로직 (인증 토큰 배달 사고 및 먹통 해결 버전)
    // =========================================================
    window.gapiLoaded = function() { gapi.load('client', window.intializeGapiClient); }
    if (window._gapiReady) window.gapiLoaded(); // 스크립트가 이 정의보다 먼저 로드 완료된 경우 즉시 실행

    window.intializeGapiClient = async function() {
        await gapi.client.init({ apiKey: API_KEY, discoveryDocs: ['https://www.googleapis.com/discovery/v1/apis/drive/v3/rest'] });
        gapiInited = true;
        // 🐛 [2026-09-12 버그 수정] "처음 로그인 직후 프로젝트 목록은 뜨는데 파일을 열면 401(인증 세션
        //    만료)"의 실제 원인 — gapi.client.init()은 이미 gapi.client.setToken()으로 심어둔 OAuth
        //    토큰을 지워버릴 수 있다(구글 라이브러리 자체의 알려진 동작). 첫 로그인처럼 네트워크가 느려
        //    gapi.client.drive가 늦게 준비되면, 05-drive-sync-optimize.js의 로그인 재시도 루프가
        //    (05-drive-sync-optimize.js:82~84) 이 함수를 한 번 더 호출하는데, 이 두 번째 init()이
        //    로그인 성공 처리(gapi.client.setToken)보다 "늦게" 끝나버리면 방금 심은 토큰이 사라진다.
        //    그 직후 파일 목록 조회(gapi.client.drive.files.list)는 이미 성공적으로 끝나 화면에 보이지만,
        //    잠시 뒤 사용자가 프로젝트를 열 때(files.get)는 토큰이 사라진 채라 401이 났던 것.
        //    이미 로그인해서 토큰을 알고 있으면(window.googleAccessToken) init() 직후 즉시 재적용해
        //    이 레이스로 인한 토큰 유실을 막는다.
        if (window.googleAccessToken) {
            try { gapi.client.setToken({ access_token: window.googleAccessToken }); } catch (e) {}
        }
    }
    
    window.gisLoaded = function() {
        tokenClient = google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPES, callback: '' });
        gisInited = true;
    }
    // 🐛 [2026-08-31 버그 수정] 바로 위 gapiLoaded와 달리 이 gisLoaded 정의에는 "스크립트가 이 정의보다
    //    먼저 로드 완료된 경우 즉시 실행" catch-up 체크가 빠져 있었다 — 구글 gsi/client 스크립트가
    //    이 줄에 도달하기 전에 이미 로드를 마치면(문서 최상단의 스텁 gisLoaded가 대신 호출되어
    //    window._gisReady만 true로 기록되고 tokenClient는 여태 안 만들어진 상태), 이 실제 정의로
    //    덮어써도 아무도 다시 호출해주지 않아 tokenClient가 계속 비어있었다 — "구글 로그인 버튼을
    //    눌러도 반응이 없다(⏳ 준비 중 알림만 뜸)"는 간헐적 증상의 실제 원인. (아래쪽 12500행대 부근의
    //    두 번째 gisLoaded 재정의에는 이 체크가 있어서 그쪽이 대신 만회해줄 때만 우연히 정상 동작했음 —
    //    타이밍에 따라 그마저도 못 만회하면 로그인이 완전히 막혔다.)
    if (window._gisReady) window.gisLoaded(); // 스크립트가 이 정의보다 먼저 로드 완료된 경우 즉시 실행

    // 💡 [2026-08-25 신규] 상단 어디서든 눈에 띄는 연결 상태 표시등. Drive 연동 성공/끊김이 있을 때마다
    //    호출해서 갱신한다 — 저장 실패로 401을 맞기 전까지는 끊긴 줄 몰랐던("헛수고") 문제를 줄이기 위함.
    window._updateDriveConnBadge = function() {
        const el = document.getElementById('drive-conn-badge');
        if (!el) return;
        const _en = window._currentLang === 'en';
        if (window.isDriveConnected) {
            el.textContent = '🟢';
            el.title = _en ? 'Google Drive connected' : '구글 드라이브 연결됨';
            el.style.cursor = 'default';
            el.onclick = null;
        } else {
            el.textContent = '🔴';
            el.title = _en ? 'Google Drive disconnected — click to reconnect' : '구글 드라이브 연결 끊김 — 클릭해서 재연동';
            el.style.cursor = 'pointer';
            el.onclick = function() { window.handleAuthClick(); };
        }
        // 💡 아직 한 번도 연동을 시도한 적 없는 최초 상태(currentUserName 없음)에서는 굳이 "끊김"으로
        //    붉게 표시하지 않는다 — 로그인 전인 것과 "로그인했다가 끊긴 것"은 사용자에게 다른 의미이므로.
        el.style.display = (window.isDriveConnected || window._driveWasEverConnected) ? 'inline-flex' : 'none';
    };

    // 💡 [2026-08-25 신규] 저장 401/무토큰, 조용한 토큰 갱신 실패 등 "연결이 끊겼다"고 판단되는 모든
    //    지점에서 공통으로 호출하는 단일 진입점. 상태 갱신 + 토스트 + (설정돼 있으면) 본인 텔레그램 알림까지
    //    한 번에 처리해서, 사람이 저장을 시도해보고 나서야("헛수고") 끊김을 알게 되는 일을 줄인다.
    window._driveDisconnectNotified = false;
    // 💡 [2026-08-25 신규] 연결이 끊긴 동안 작업이 메모리(globalData 등)에만 있으면, 그 상태에서 브라우저
    //    탭이 강제로 닫히거나 죽으면(beforeunload 경고를 무시하고 닫는 경우 포함) 그대로 유실된다.
    //    끊김이 감지될 때마다 지금 화면 내용을 localStorage에 스냅샷으로 남겨, 다음에 이 프로젝트를 다시
    //    열 때 "저장 안 된 로컬 백업이 있다"고 알아채고 복원을 제안할 수 있게 한다.
    window._LOCAL_BACKUP_PREFIX = 'gantt_local_backup_';
    window._saveLocalBackup = function(reason) {
        try {
            if (!window._hasUnsavedChangesNow || !window._hasUnsavedChangesNow()) return; // 바뀐 게 없으면 백업할 필요 없음
            if (typeof globalData === 'undefined' || !globalData) return;
            const key = window._LOCAL_BACKUP_PREFIX + (window.currentDriveFileId || 'new');
            const serializedGlobalData = globalData.map(function(row) {
                const obj = { data: Array.from(row) };
                for (const k in row) { if (k.startsWith('_')) obj[k] = row[k]; }
                return obj;
            });
            const payload = {
                savedAt: new Date().toISOString(),
                reason: reason || '',
                fileId: window.currentDriveFileId || null,
                fileName: window.currentDriveFileName || '',
                changeLogsCount: window.changeLogs ? window.changeLogs.length : 0,
                data: {
                    globalData: serializedGlobalData,
                    changeLogs: window.changeLogs,
                    colIdx: (typeof colIdx !== 'undefined') ? colIdx : null,
                    filterColumns: (typeof filterColumns !== 'undefined') ? filterColumns : null,
                    projectMeta: window.projectMeta || {},
                    tabData: window.collectTabData ? window.collectTabData() : (window.tabData || {}),
                    distributions: window.projectDistributions || [],
                    scheduleBaselines: window._scheduleBaselinesForSave ? window._scheduleBaselinesForSave() : (window._scheduleBaselines || [])
                }
            };
            localStorage.setItem(key, JSON.stringify(payload));
            console.info('[로컬 백업] 저장됨 (' + (reason || '') + '):', key);
        } catch (e) {
            console.warn('[로컬 백업] 저장 실패(용량 초과 등 — 무시하고 진행):', e.message);
        }
    };
    window._clearLocalBackup = function(fileId) {
        try { localStorage.removeItem(window._LOCAL_BACKUP_PREFIX + (fileId || 'new')); } catch (e) {}
    };
    // 프로젝트를 열었을 때, 그 파일에 대한 로컬 백업이 방금 받아온 원격 내용보다 "앞서 있으면"(더 많은
    // changeLogs) 복원을 제안 — 연결이 끊긴 동안 저장 못 하고 남겨졌던 변경사항일 가능성이 높음.
    window._checkLocalBackupOnOpen = function(fileId, remoteChangeLogsCount) {
        try {
            const key = window._LOCAL_BACKUP_PREFIX + fileId;
            const raw = localStorage.getItem(key);
            if (!raw) return;
            const backup = JSON.parse(raw);
            if (!backup || !backup.data || (backup.changeLogsCount || 0) <= (remoteChangeLogsCount || 0)) {
                localStorage.removeItem(key); // 이미 반영됐거나 원격보다 오래된 백업 — 정리
                return;
            }
            const _en = window._currentLang === 'en';
            const when = backup.savedAt ? new Date(backup.savedAt).toLocaleString() : '';
            const restore = confirm(_en
                ? `A local backup of unsaved changes for "${backup.fileName || fileId}" was found (saved on this browser at ${when} — likely because Google Drive was disconnected at that time).\n\nRestore it now? (Review it, then save normally.)`
                : `"${backup.fileName || fileId}" 프로젝트의 저장되지 않은 로컬 백업이 이 브라우저에 남아있습니다 (저장 시각: ${when} — 당시 구글 드라이브 연결이 끊겼을 가능성이 있습니다).\n\n지금 복원할까요? (복원 후 내용을 확인하고 직접 저장해주세요)`);
            if (restore) {
                window._applyLocalBackupData(backup.data);
                if (window.showToast) window.showToast(_en ? '📥 Local backup restored — please review and save.' : '📥 로컬 백업을 복원했습니다 — 확인 후 저장해주세요.', 'info', 8000);
            } else {
                localStorage.removeItem(key); // 복원 안 하기로 했으면 더는 물어보지 않게 정리
            }
        } catch (e) { console.warn('[로컬 백업] 복원 확인 실패:', e.message); }
    };
    window._applyLocalBackupData = function(data) {
        globalData = (data.globalData || []).map(function(obj) {
            const row = obj.data;
            for (const k in obj) { if (k !== 'data') row[k] = obj[k]; }
            return row;
        });
        window.changeLogs = data.changeLogs || window.changeLogs;
        window._nonGanttDirty = true; // 복원 직후는 아직 저장 전 상태이므로 "안 저장한 변경사항"으로 취급
        if (data.colIdx) colIdx = data.colIdx;
        if (data.filterColumns) filterColumns = data.filterColumns;
        window.projectMeta = data.projectMeta || window.projectMeta;
        window.tabData = data.tabData || window.tabData;
        window.projectDistributions = data.distributions || window.projectDistributions;
        if (data.scheduleBaselines && data.scheduleBaselines.length) window._scheduleBaselines = data.scheduleBaselines;
        if (window.mcNormalizeAfterLoad) window.mcNormalizeAfterLoad();
        else if (window.populateTabData) window.populateTabData();
        // ⚡ [2026-10-28] populateTabData()는 mcNormalizeAfterLoad() 끝에서 이미 부른다 — 여기서 또 부르면 Summary·BOM·자재·주소록 탭을 매번 두 번 그렸다(시트 전환 실측 최대 457ms 중 절반).
        window.recalculateSchedules();
        // ✅ [AI 학습 Phase 1] 재배치 대기 알림 — 이 프로젝트로 재배치 요청이 와 있으면 배너 표시
        if (window._checkReassignQueueOnLoad) window._checkReassignQueueOnLoad();
    };

    window._handleDriveDisconnected = function(reason) {
        const wasConnected = window.isDriveConnected;
        window.isDriveConnected = false;
        window._updateDriveConnBadge();
        // 💡 [2026-08-28 버그 수정] "연결이 끊겼는데도 상단이 계속 초록색으로 표시된다"는 지적 — 위
        //    drive-conn-badge(🔴/🟢 점)는 여기서 같이 갱신되지만, 바로 옆 auth_button("🟢 사용자이름"
        //    드롭다운 행)은 로그인 성공 시에만 "🟢 이름"으로 바뀌고 끊겼을 때 되돌리는 코드가 여태
        //    없었다 — 그래서 배지는 빨간불이어도 이 버튼만 계속 초록색 이름으로 남아 혼란을 줬다.
        //    더 나아가 다른 코드(6650줄)가 "로그인 여부"를 이 버튼 텍스트에 '🟢'이 있는지로 판정하고
        //    있어서, 안 되돌리면 그 판정까지 같이 낡은 상태를 참으로 잘못 본다 — 여기서 같이 되돌린다.
        const authBtn = document.getElementById('auth_button');
        if (authBtn) {
            const _enBtn = window._currentLang === 'en';
            authBtn.innerText = _enBtn ? '🔴 Reconnect needed (click)' : '🔴 재연동 필요 (클릭)';
            authBtn.style.borderColor = '#e03131';
            authBtn.style.color = '#e03131';
            authBtn.disabled = false;
        }
        window._saveLocalBackup('drive-disconnected:' + (reason || ''));
        if (!wasConnected && window._driveDisconnectNotified) return; // 이미 끊긴 상태에서 또 감지된 건 중복 알림 생략
        window._driveDisconnectNotified = true;
        const _en = window._currentLang === 'en';
        if (window.showToast) {
            window.showToast(_en
                ? '🔴 Google Drive connection lost. Please reconnect from the top menu.'
                : '🔴 구글 드라이브 연결이 끊어졌습니다. 상단 메뉴에서 재연동해 주세요.', 'error', 8000);
        }
        console.warn('[구글 인증] 연결 끊김 감지:', reason);
        // 💡 본인 텔레그램 알림 — 주소록에 내 이름으로 등록된 텔레그램 ID가 있고, 로컬 백엔드(kortek_backend)가
        //    켜져 있을 때만 실제 전송됨. 둘 중 하나라도 없으면 sendTelegramAlarm이 조용히 실패하므로 그냥 무시.
        try {
            const me = window._addrFindByName ? window._addrFindByName(window.currentUserName || '') : null;
            if (me && me.telegramId && window.sendTelegramAlarm) {
                window.sendTelegramAlarm(
                    `🔴 [Gantt Chart] 구글 드라이브 연결이 끊어졌습니다.\n다시 로그인해 주세요. (사유: ${reason || '알 수 없음'})`,
                    { chatId: me.telegramId }
                );
            }
        } catch (e) { /* 텔레그램 알림 실패는 무시 — 화면 표시/토스트가 주 경로 */ }
    };

    window._silentRefreshTimer = null;
    // 💡 [2026-08-28 개선] "연결이 끊겼는데도 45분 동안 상단이 계속 초록색"이라는 지적에 대한 후속 조치 —
    //    저장을 시도해야만 즉시 감지되던 것과 별개로, 아무 조작 없이 조용히 끊긴 경우를 얼마나 빨리
    //    잡아낼지는 순전히 이 주기에 달려있었다. 45분 → 12분으로 줄여 최대 지연을 크게 단축하되,
    //    한 번 실패했다고 바로 "끊김"으로 단정하지 않고 연속 2회(24분 이내) 실패해야만 끊김 처리한다
    //    (아래 _silentRefreshFailCount) — 순간적인 네트워크 hiccup이나 서드파티 쿠키 차단 등으로 어쩌다
    //    한 번 조용한 갱신이 스치듯 실패하는 오탐까지 "연결 끊김" 토스트·텔레그램 알림으로 이어지는 걸
    //    막기 위함(주기를 짧게 줄일수록 이런 우연한 1회성 실패를 만날 기회도 그만큼 늘어나므로 필수적인 안전장치).
    window._silentRefreshFailCount = 0;
    window.startSilentTokenRefresh = function() {
        if (window._silentRefreshTimer) return;
        window._silentRefreshTimer = setInterval(() => {
            if (!tokenClient || !window.isDriveConnected) return;
            // 💡 [2026-08-25] 예전엔 여기서도 handleAuthClick이 마지막으로 심어둔 callback을 그대로 재사용해서,
            //    조용한 갱신 성공 시에도 "로그인 성공" 전체 처리(프로젝트 목록 재조회 등 무거운 부수효과)가
            //    배경에서 통째로 다시 실행되고 있었다. 조용한 갱신 전용 콜백으로 토큰만 갈아끼우고,
            //    실패하면(=브라우저 세션 만료 등으로 prompt:''가 실패) 연결 끊김으로 간주해 사람이 알 수 있게 표시한다.
            tokenClient.callback = (resp) => {
                if (resp.error !== undefined) {
                    window._silentRefreshFailCount++;
                    console.warn(`[구글 인증] 조용한 토큰 갱신 실패 (${window._silentRefreshFailCount}회 연속):`, resp.error);
                    if (window._silentRefreshFailCount >= 2) {
                        window._handleDriveDisconnected('silent-refresh-failed:' + resp.error);
                    }
                    return;
                }
                window._silentRefreshFailCount = 0; // 성공하면 연속 실패 카운트 리셋
                gapi.client.setToken(resp);
                window.googleAccessToken = resp.access_token;
                console.info('[구글 인증] 조용한 토큰 갱신 성공');
            };
            // 💡 [2026-08-31] 브라우저에 구글 계정이 여러 개 로그인돼 있으면 hint 없는 조용한 요청은
            //    "계정 선택" 창을 띄운 채 사용자 입력을 기다리며 안 닫힌다 — 이게 상단 배지는 초록색
            //    (아직 연결 끊김 판정 전)인데 팝업만 계속 떠 있던 증상의 실제 원인. 로그인 성공 시
            //    기억해둔 이메일을 hint로 넘겨 계정을 미리 지정해서 이 창 자체가 뜨지 않게 한다.
            const _emailHint = window.currentUserEmail || (function() { try { return localStorage.getItem('gantt_google_email_hint') || ''; } catch(e) { return ''; } })();
            // [2026-10-02] prompt: '' → 'none': '' 는 구글이 필요시 OAuth 창을 순간 열었다 닫는 implicit
            //   flow 동작으로 화면이 깜박이는 원인. 'none'은 UI 없이 즉시 성공 또는 에러 반환만 한다.
            //   hint 없으면 계정 특정 불가이므로 그냥 skip (연결 중엔 항상 hint 있음).
            if (!_emailHint) return;
            tokenClient.requestAccessToken({ prompt: 'none', hint: _emailHint });
        }, 50 * 60 * 1000); // 12분→50분: 구글 토큰 유효기간 60분, 불필요한 빈도 줄여 깜박임 최소화
    }

    window.handleAuthClick = function() {
        if (!tokenClient) {
            alert(window._t("⏳ 구글 인증 모듈을 준비 중입니다. 1~2초 뒤에 다시 클릭해 주세요.\n(지속적으로 안 될 경우 Ctrl+F5를 눌러주세요)", "⏳ Preparing the Google auth module. Please click again in 1-2 seconds.\n(If this persists, try Ctrl+F5)"));
            return;
        }

        const authBtn = document.getElementById('auth_button');
        if (authBtn) {
            authBtn.innerText = window._currentLang === 'en' ? "🔄 Connecting..." : "🔄 연동 진행 중...";
            authBtn.disabled = true;
        }

        tokenClient.callback = async (resp) => {
            if (resp.error !== undefined) { 
                console.error("구글 인증 실패:", resp.error);
                if (authBtn) {
                    authBtn.innerText = window._currentLang === 'en' ? "🔵 Connect Google Drive" : "🔵 구글 드라이브 연동하기";
                    authBtn.disabled = false;
                }
                return; 
            }
            
            // 💡 [🔑 핵심 해결] 획득한 토큰을 GAPI 엔진과 브라우저 전역 공간에 확실하게 주입합니다!
            gapi.client.setToken(resp);
            window.googleAccessToken = resp.access_token;
            window.isDriveConnected = true;
            window._driveWasEverConnected = true;
            window._driveDisconnectNotified = false; // 💡 재연동 성공 — 다음에 또 끊기면 다시 알림 가능하도록 리셋
            window._silentRefreshFailCount = 0; // 💡 재연동 성공 — 연속 실패 카운트도 같이 리셋
            window._updateDriveConnBadge();
            window.startSilentTokenRefresh();

            // 💡 드라이브 연동 성공 시 팀 공용 AI 프롬프트 자동 동기화
            if (typeof window.loadPromptFromDrive === 'function') window.loadPromptFromDrive();
            if (typeof window.loadProjectSummaryPromptFromDrive === 'function') window.loadProjectSummaryPromptFromDrive();
            if (typeof window.loadGanttQaPromptFromDrive === 'function') window.loadGanttQaPromptFromDrive();
            if (typeof window.loadHolidaysFromDrive === 'function') window.loadHolidaysFromDrive();
            // 💡 비밀번호 변경 감지 + Telegram 설정 자동 동기화
            setTimeout(() => { if (typeof window.checkPasswordSync === 'function') window.checkPasswordSync(); }, 1500);
            // 💡 [2026-09-15 신규] 로컬 백엔드(kortek_backend.py) 구버전 감지 — 아래 checkBackendUpdate 참고
            setTimeout(() => { if (typeof window.checkBackendUpdate === 'function') window.checkBackendUpdate(); }, 2000);

            try {
                let aboutResp = await gapi.client.drive.about.get({fields: 'user'});
                window.currentUserName = aboutResp.result.user.displayName || "알 수 없는 사용자";
                window.showToast(window._currentLang === 'en' ? `🎉 Google Drive connected! Welcome, ${window.currentUserName}!` : `🎉 구글 드라이브 연동 완료! 반갑습니다, ${window.currentUserName}님!`);
                if (authBtn) authBtn.innerText = `🟢 ${window.currentUserName}`;
                if (window.TaskInbox && window.TaskInbox.loadFromDrive) window.TaskInbox.loadFromDrive(); // 💡 개인 보관함 드라이브 복원
                if (window.AddressBook && window.AddressBook.loadFromDrive) {
                    window.tabData = window.tabData || {};
                    window.tabData.addressBook = window.AddressBook.load(); // 로컬 캐시 즉시 반영
                    window.AddressBook.loadFromDrive().then(function(list) {
                        if (list) { window.tabData.addressBook = list; if (window.renderAddressTable) window.renderAddressTable(); }
                    }); // 💡 공용 주소록 드라이브 최신본 복원
                }
            } catch(e) {
                console.error("사용자 정보 추출 실패, 공용 모드로 진입:", e);
                window.currentUserName = "익명 사용자";
                window.showToast(window._currentLang === 'en' ? '✅ Google Drive connected! Synced with shared team folder.' : '✅ 구글 드라이브 연동 완료! 팀 공용 폴더와 동기화됩니다.');
                if (authBtn) authBtn.innerText = "🟢 공용 드라이브 연동됨";
            }
            
            if (authBtn) authBtn.disabled = true;
            document.getElementById('drive_save_btn').disabled = false;
            document.getElementById('drive_load_btn').disabled = false;
            const bkBtn1 = document.getElementById('backup_restore_btn'); if (bkBtn1) bkBtn1.disabled = false;
            
            // 연동 성공 직후 프로젝트 리스트 팝업 자동 동기화
            setTimeout(() => {
                if (typeof window.loadFromGoogleDrive === 'function') {
                    window.loadFromGoogleDrive();
                }
            }, 600);
        };
        tokenClient.requestAccessToken({prompt: 'consent'});
    }

    // ── 로컬 백엔드(kortek_backend.py) 자동 업데이트 (2026-09-15 신규, 2026-09-16 확장) ──
    // 배경: 이 앱은 GitHub Pages(정적 프런트) + 각자 PC의 로컬 백엔드(127.0.0.1:5000) 구조라,
    // kortek_backend.py/sap_bridge_32.py 등이 바뀔 때마다 사람이 kortek_backend.zip을 다시 받아
    // 기존 폴더에 수동으로 덮어써야 했다 — 이 절차를 잊으면 그 PC는 계속 구버전 백엔드로 남는다.
    // `/self-check-update`(kortek_backend.py 참고 — 버전 번호 대신 매번 실제 파일 바이트를
    // 직접 비교하므로 버전 올리는 걸 깜빡할 위험이 없음)로 다른 게 있는지 물어보고, 다르면
    // 배너로 알려서 사용자가 누르면 로컬 백엔드가 스스로 파일을 받아 자기 자신을 덮어쓰고
    // (`/self-update`) **이제는 자동으로 재시작까지 시도한다**(2026-09-16, 아래 참고).
    // ⚠️⚠️ [2026-09-16 버그수정] 원래 이 체크는 "구글 로그인 성공 직후"에만 호출됐는데, SAP
    // 디버깅 중 실제로 겪은 사고 — 이미 로그인된 상태로 켜둔 PC(시작프로그램으로 자동 실행,
    // 조용한 토큰 갱신 `startSilentTokenRefresh`만 도는 상태)는 다시 로그인 버튼을 누를 일이
    // 없어 이 체크가 평생 한 번도 안 돌았다. 그 결과 구버전 백엔드가 새 SAP 엔드포인트 요청에
    // HTML 404를 돌려줘 "Unexpected token JSON" 오류로 이어졌다(값이 잘못된 줄 알고 계속
    // 사업자등록번호를 고쳐본 사고). **수정**: 이 체크는 Google 로그인과 무관하게 로컬
    // 백엔드에만 묻는 순수 조회라 — 페이지 로드 시 항상 한 번 실행하도록 아래에서 호출한다
    // (로그인 성공 직후 호출도 남겨둠 — 중복 호출이지만 가벼운 조회라 무해, 로그인 흐름 자체
    // 에서 곧바로 갱신되는지도 계속 확인 가능).
    window.checkBackendUpdate = async function() {
        try {
            const res = await fetch('http://127.0.0.1:5000/self-check-update', { signal: AbortSignal.timeout(4000) });
            if (!res.ok) return;
            const data = await res.json();
            if (data && data.outdated) window._showBackendUpdateBanner(data.changedFiles || []);
        } catch (e) {
            // 백엔드 미실행/네트워크 오류 — 조용히 무시
        }
    };
    // 페이지를 열 때마다(로그인 여부 무관) 한 번 확인 — 다른 팀원이 바로 배너를 보게 하는 게
    // 목적이므로 로그인 이벤트를 타지 않고 그냥 로드 후 3초 뒤 실행한다.
    setTimeout(() => { if (typeof window.checkBackendUpdate === 'function') window.checkBackendUpdate(); }, 3000);

    window._showBackendUpdateBanner = function(changedFiles) {
        if (document.getElementById('backend-update-banner')) return; // 이미 떠있음(중복 방지)
        const _en = window._currentLang === 'en';
        const el = document.createElement('div');
        el.id = 'backend-update-banner';
        el.style.cssText = 'position:fixed; top:12px; left:50%; transform:translateX(-50%); z-index:999998; ' +
            'display:flex; align-items:center; gap:10px; padding:10px 16px; background:#fff8e6; ' +
            'border:1px solid #ffe08a; border-radius:8px; color:#7a5210; font-size:12px; font-weight:bold; ' +
            'box-shadow:0 4px 14px rgba(0,0,0,0.18); max-width:92vw; flex-wrap:wrap;';
        el.innerHTML =
            '<span>🔄 ' + (_en ? 'A local backend update is available.' : '로컬 백엔드(kortek_backend) 업데이트가 있습니다.') + '</span>' +
            '<button id="backend-update-apply-btn" style="padding:4px 12px; background:#f0ad4e; color:#fff; border:none; border-radius:5px; font-size:11.5px; font-weight:bold; cursor:pointer;">' + (_en ? 'Update now' : '지금 업데이트') + '</button>' +
            '<button id="backend-update-dismiss-btn" style="padding:4px 10px; background:transparent; color:#7a5210; border:1px solid #ffe08a; border-radius:5px; font-size:11.5px; cursor:pointer;">' + (_en ? 'Later' : '나중에') + '</button>';
        document.body.appendChild(el);
        document.getElementById('backend-update-apply-btn').onclick = window._applyBackendUpdate;
        document.getElementById('backend-update-dismiss-btn').onclick = function() { el.remove(); };
    };

    // 🔄 [2026-09-16 신규] 자동 재시작 확인 — `/self-update`가 `restarting:true`를 반환하면
    // 백엔드 프로세스는 응답을 보낸 직후 스스로 종료하고 새 프로세스가 뜨는 중이다(포트가
    // 짧게 비어있는 구간이 생긴다). 정확한 시점을 알 수 없으므로 `/health`를 짧은 간격으로
    // 반복 조회해 "다시 응답하기 시작하는" 시점을 확인한다 — 응답이 오면 성공, `maxWaitMs`
    // 안에 안 오면 자동 재시작이 실패했을 가능성이 높다고 보고 수동 안내로 폴백한다.
    window._pollBackendHealthUntilUp = async function(maxWaitMs, intervalMs) {
        const deadline = Date.now() + maxWaitMs;
        while (Date.now() < deadline) {
            await new Promise(function(r) { setTimeout(r, intervalMs); });
            try {
                const res = await fetch('http://127.0.0.1:5000/health', { signal: AbortSignal.timeout(2000) });
                if (res.ok) return true;
            } catch (e) { /* 아직 안 뜸 — 계속 재시도 */ }
        }
        return false;
    };

    window._applyBackendUpdate = async function() {
        const _en = window._currentLang === 'en';
        const btn = document.getElementById('backend-update-apply-btn');
        if (btn) { btn.disabled = true; btn.textContent = _en ? 'Updating...' : '업데이트 중...'; }
        try {
            const res = await fetch('http://127.0.0.1:5000/self-update', { method: 'POST', signal: AbortSignal.timeout(25000) });
            const data = await res.json();
            const banner = document.getElementById('backend-update-banner');
            if (banner) banner.remove();
            if (!data || !data.ok) {
                window.showToast(_en ? '⚠️ Some backend files failed to update.' : '⚠️ 백엔드 업데이트 중 일부 파일을 받지 못했습니다.', 'warning', 6000);
                return;
            }
            if (!data.restarting) {
                // ⚠️ [2026-09-16 신규] 파일은 갱신됐지만 자동 재시작을 시도하지 않았거나(예: 새로
                // 받은 파일이 없었던 경우) 재시작 프로세스 기동 자체가 실패한 경우 — 기존처럼
                // 수동 재시작 안내로 폴백한다(errors에 재시작 실패 사유가 같이 실려올 수 있음).
                window.showToast(_en
                    ? '✅ Backend files updated. Please close the backend console window and run kortek_backend.bat again to apply it.'
                    : '✅ 백엔드 파일이 업데이트되었습니다. 반영하려면 백엔드 콘솔 창을 닫고 kortek_backend.bat을 다시 실행해 주세요.',
                    'success', 8000);
                return;
            }
            window.showToast(_en ? '🔄 Restarting the backend automatically...' : '🔄 백엔드를 자동으로 재시작하는 중입니다...', 'info', 6000);
            const up = await window._pollBackendHealthUntilUp(15000, 1200);
            if (up) {
                window.showToast(_en
                    ? '✅ Backend restarted automatically and is up to date.'
                    : '✅ 백엔드가 자동으로 재시작되어 최신 버전이 적용됐습니다.',
                    'success', 6000);
            } else {
                // 자동 재시작을 시도는 했으나(새 콘솔 창이 떴을 수도 있음) 15초 안에 확인이
                // 안 됨 — 새 프로세스가 못 뜬 것일 수도, 단순히 느린 것일 수도 있으니 안전하게
                // 수동 확인/재시작으로 안내한다(무한정 조용히 기다리게 두지 않음).
                window.showToast(_en
                    ? '⚠️ Could not confirm the automatic restart within 15s — please check for a new backend console window, or close it and run kortek_backend.bat manually.'
                    : '⚠️ 자동 재시작을 15초 안에 확인하지 못했습니다 — 새로 뜬 백엔드 콘솔 창이 있는지 확인하시거나, 직접 콘솔을 닫고 kortek_backend.bat을 다시 실행해 주세요.',
                    'warning', 9000);
            }
        } catch (e) {
            console.warn('[백엔드 자동업데이트] 실패:', e);
            const banner = document.getElementById('backend-update-banner');
            if (banner) banner.remove();
            window.showToast(_en ? '⚠️ Backend update failed (check backend connection).' : '⚠️ 백엔드 업데이트에 실패했습니다(백엔드 연결 확인).', 'warning', 5000);
        }
    };

    // ── Drive 쿼리 헬퍼 ─────────────────────────────────────────────────────────
    // Google Drive API v3는 'in ancestors' 를 지원하지 않음 — 'in parents' 만 유효.
    // 팀 하위 폴더까지 탐색하려면 직속 자식 폴더 ID 를 먼저 구한 뒤 OR 조건으로 묶어야 한다.

    // 💡 [2026-09-03 성능 개선] _childFolderCache를 localStorage에 영속화 (30분 TTL).
    //    팀 폴더 도입 이후 로그인 직후 _getChildFolderIds API 호출이 추가되어 파일 목록까지
    //    체감 대기 시간이 ~400ms 늘었다. localStorage에 저장해두면 재방문 시 이 API 호출을
    //    건너뛰어 대기 시간이 사라진다. 팀 폴더 구조는 자주 바뀌지 않으므로 30분 TTL은 안전하다.
    var _childFolderCache = {}; // { parentId: { ids, ts } }  — 메모리 캐시 (30분 TTL)
    var _FOLDER_CACHE_KEY = 'gantt_folder_cache_v1';
    var _FOLDER_CACHE_TTL = 30 * 60 * 1000; // 30분
    try {
        var _persisted = JSON.parse(localStorage.getItem(_FOLDER_CACHE_KEY) || '{}');
        var _now = Date.now();
        Object.keys(_persisted).forEach(function(k) {
            if (_now - _persisted[k].ts < _FOLDER_CACHE_TTL) _childFolderCache[k] = _persisted[k];
        });
    } catch(e) {}

    /**
     * parentId 바로 아래 자식 폴더 ID 목록 반환.
     * excludeNames 배열에 이름이 있는 폴더는 제외 (예: 'Backups', 'App_Config').
     */
    window._getChildFolderIds = async function(parentId, excludeNames) {
        var cached = _childFolderCache[parentId];
        if (cached && Date.now() - cached.ts < _FOLDER_CACHE_TTL) {
            return excludeNames ? cached.ids.filter(function(o) { return !excludeNames.includes(o.name); }).map(function(o) { return o.id; })
                                : cached.ids.map(function(o) { return o.id; });
        }
        try {
            var res = await gapi.client.drive.files.list({
                q: `mimeType='application/vnd.google-apps.folder' and '${parentId}' in parents and trashed=false`,
                fields: 'files(id, name)', corpora: 'allDrives', includeItemsFromAllDrives: true, supportsAllDrives: true
            });
            var items = (res.result.files || []).map(function(f) { return { id: f.id, name: f.name }; });
            _childFolderCache[parentId] = { ids: items, ts: Date.now() };
            // localStorage에 영속화 — 다음 페이지 로드 시 API 호출 없이 바로 사용
            try { localStorage.setItem(_FOLDER_CACHE_KEY, JSON.stringify(_childFolderCache)); } catch(e) {}
            return excludeNames ? items.filter(function(o) { return !excludeNames.includes(o.name); }).map(function(o) { return o.id; })
                                : items.map(function(o) { return o.id; });
        } catch(e) {
            // ⚠️ [2026-11-21] 빈 배열로 삼키면 `_buildParentsQuery` 가 루트만 묻게 되어 **그 호출의 목록에서 팀 폴더가 조용히
            //    빠진다**(백엔드 일시 500 한 번으로). 동작은 그대로 두되(호출자가 배열을 기대한다) 조용히 넘기지 않는다.
            console.warn('[폴더 목록] 자식 폴더 조회 실패 — 이번 목록엔 팀 폴더가 빠질 수 있습니다:', parentId, e && e.message);
            try { window._issueLog && window._issueLog({ domain: 'storage', kind: 'child_folders_failed', route: 'files.list', result: { parentId: parentId, errorRaw: String(e && e.message || e) } }); } catch (e2) { /* 무시 */ }
            return [];
        }
    };
    // 팀 폴더 구조가 실제로 바뀐 경우(폴더 추가/이름 변경) 수동으로 캐시를 무효화하는 함수.
    window._clearFolderCache = function() {
        _childFolderCache = {};
        try { localStorage.removeItem(_FOLDER_CACHE_KEY); } catch(e) {}
        console.info('[폴더 캐시] 초기화됨 — 다음 파일 목록 조회 시 Drive API로 재조회');
    };

    /**
     * parentId + 그 직속 자식 폴더(팀 폴더)들을 포함하는 Drive `in parents` OR 쿼리 조각 반환.
     * excludeNames: 'Backups', 'App_Config' 같이 포함하지 않을 폴더 이름 목록.
     */
    window._buildParentsQuery = async function(parentId, excludeNames) {
        var subIds = await window._getChildFolderIds(parentId, excludeNames);
        var allIds = [parentId].concat(subIds);
        return allIds.map(function(id) { return `'${id}' in parents`; }).join(' or ');
    };

    window.findSaveFile = async function(dynamicFileName) {
        try {
            var parentsQ = await window._buildParentsQuery(SHARED_FOLDER_ID, ['Backups', 'App_Config']);
            let response = await gapi.client.drive.files.list({
                q: `name='${dynamicFileName}' and trashed=false and (${parentsQ})`,
                fields: 'files(id, name)', corpora: 'allDrives', includeItemsFromAllDrives: true, supportsAllDrives: true
            });
            return response.result.files && response.result.files.length > 0 ? response.result.files[0].id : null;
        } catch (err) { console.error("클라우드 파일 검색 실패:", err); return null; }
    }

    // 💡 "프로젝트 선택": 현재 프로젝트를 먼저 저장한 뒤에만 다른 프로젝트 목록을 연다 (미저장 유실 방지)
    window.selectProject = async function() {
        if (!window.isDriveConnected) {
            // ⚠️ 모드마다 가는 곳이 다르다 — NAS 모드에서 "드라이브 연동하기를 누르세요"는
            //    **있지도 않은 버튼**을 가리키는 안내다(js/04a `_storeConnectHint`).
            alert('🔒 ' + (window._storeConnectHint ? window._storeConnectHint()
                  : window._t('먼저 연결해주세요.', 'Please connect first.')));
            return;
        }
        window.closeAllTopbarMenus();
        const _en = window._currentLang === 'en';
        // 💡 [2026-08-25] 예전엔 저장할 데이터가 조금이라도 있으면(_hasUnsavedProjectData) 무조건
        //    조용히 자동저장부터 했다 — 이미 저장된 상태라도 매번 실제로 Drive에 다시 쓰는 낭비였고,
        //    사용자가 "저장할지 말지"를 고를 기회도 없었다. 이제는 실제로 "안 저장한 변경사항"이
        //    있을 때만(_hasUnsavedChangesNow) 3지선다 모달로 물어보고, 변경사항이 없으면 그냥 바로 이동한다.
        if (window._hasUnsavedChangesNow && window._hasUnsavedChangesNow()) {
            const choice = await window._showSaveChoiceModal(window.currentDriveFileName, 'open');
            if (choice === 'cancel') return;
            if (choice === 'save') {
                // 💡 [2026-10-27, 체감속도 개선] 예전엔 여기서 저장 완료(9~15초)까지 기다려야 목록이 열렸다.
                //    목록을 여는 건 지금 시트를 전환하는 게 아니라 "다른 창을 하나 더 띄우는" 것뿐이라
                //    (globalData 등 현재 화면 전역은 안 바뀜) switchToSheetWithSave 같은 onSafeToSwitch
                //    장치 없이도 안전하다 — 저장 버튼과 똑같이 로컬 우선 + 백그라운드로 보내고 목록은
                //    곧바로 연다. 실패 시 안내는 _saveToGoogleDriveOptimistic/saveToGoogleDrive 내부가
                //    토스트 + 로컬 백업으로 이미 처리하므로 여기서 따로 "그래도 열까요?" confirm 불필요.
                if (window._saveToGoogleDriveOptimistic) {
                    window._saveToGoogleDriveOptimistic({ suppressAlert: true });
                } else {
                    window.saveToGoogleDrive({ suppressAlert: true });
                }
            }
            // choice === 'discard' → 저장 없이 그대로 목록을 엶
        }
        const _t1 = performance.now();
        window.loadFromGoogleDrive().then(function() {
            console.info(`[프로젝트 열기 계측] 목록 조회(loadFromGoogleDrive): ${Math.round(performance.now() - _t1)}ms`);
        });
    }

    // 💡 상단바 현재 프로젝트 파일명 표시 갱신 — 로드된 파일이 없으면 아예 숨김
    // 💾 [2026-10-20] "💾 프로젝트 저장 : <파일명>" 형태. 이 칩은 이제 **저장 버튼**이라
    //    무엇을 하는 버튼인지 글자로 보여준다(예전엔 📜 + 파일명뿐이라 눌러야 알 수 있었다).
    //    확장자(.json)는 떼고 파일명만 — 사람이 쓰는 이름은 거기까지다.
    //    ⚠️ 언어가 바뀌면 다시 불러야 한다 — toggleLang() 끝에서 호출한다(js/04j).
    window.updateCurrentFileLabel = function() {
        const el  = document.getElementById('current-project-filename');
        const sep = document.getElementById('current-file-sep');
        if (!el) return;
        if (window.currentDriveFileName) {
            const bare = String(window.currentDriveFileName).replace(/\.json$/i, '');
            // 🎨 [2026-11-30] 아이콘은 Tabler 선 아이콘(device-floppy) — 파일명은 글자 노드로(이름에 < & 가 있어도 안전)
            el.textContent = window._t('프로젝트 저장', 'Save Project') + ' : ' + bare;
            el.insertAdjacentHTML('afterbegin', (window._tbIconHtml ? window._tbIconHtml('device-floppy') : '💾') + ' ');
            el.style.display = 'inline-flex';
            if (sep) sep.style.display = 'block';
        } else {
            el.style.display = 'none';
            if (sep) sep.style.display = 'none';
        }
    };

    // 💡 [공용화] 팀 공용 폴더의 "실제 프로젝트 파일" 목록만 걸러서 반환 — 공유설정/인덱스/백업류
    //    (project_index.json·PriorityScore_Shared.json 등)는 프로젝트가 아니므로 제외.
    //    loadFromGoogleDrive(열기)와 deleteProjectFlow(삭제) 양쪽에서 같은 필터 기준을 공유한다.
    window._listProjectFiles = async function() {
        // 💡 [2026-09-03 성능 개선] 팀 폴더 도입 후 발생한 파일 목록 조회 지연 해결.
        //
        //    기존 방식(OR 쿼리): Drive API에 10개 폴더를 하나의 OR 조건으로 묶어 전달
        //      files.list(q: "'ROOT' in parents or 'team1' in parents or ... or 'team9' in parents")
        //    → Drive는 OR 조건을 내부적으로 순차 처리 → 폴더 수만큼 선형으로 느려짐
        //      9팀 폴더 기준 약 1,200~2,500ms 소요 (팀 폴더 추가 전 대비 약 10배)
        //
        //    새 방식(병렬 쿼리): 폴더마다 files.list를 Promise.all로 동시 실행
        //      → 각 쿼리는 단일 폴더 조건이라 Drive가 즉시 처리
        //      → 네트워크 왕복 1회분의 시간 안에 모든 폴더 결과를 합산 → 약 300~600ms로 단축
        //      _getChildFolderIds 결과는 이미 localStorage 캐시 → 추가 API 호출 없음
        var childIds = await window._getChildFolderIds(SHARED_FOLDER_ID, window.APP_NON_PROJECT_FOLDERS); // 📁 목록은 js/04a 한 곳 — 여기서 직접 적지 말 것
        var allFolderIds = [SHARED_FOLDER_ID].concat(childIds);
        var _fileQ = `mimeType='application/json' and trashed=false`;
        var _listOpts = { fields: 'files(id, name, modifiedTime, appProperties)', corpora: 'allDrives', includeItemsFromAllDrives: true, supportsAllDrives: true };

        var responses = await Promise.all(allFolderIds.map(function(folderId) {
            return gapi.client.drive.files.list(Object.assign({}, _listOpts, {
                q: _fileQ + ` and '${folderId}' in parents`,
                orderBy: 'modifiedTime desc'
            }));
        }));

        // 결과 병합 + 중복 제거(같은 파일이 두 폴더에 걸쳐 나올 수 있는 엣지케이스 방어)
        var seenIds = {};
        var allFiles = [];
        responses.forEach(function(resp) {
            (resp.result.files || []).forEach(function(f) {
                if (!seenIds[f.id]) { seenIds[f.id] = true; allFiles.push(f); }
            });
        });
        // 각 폴더 결과를 합쳤으므로 수정시간 내림차순 재정렬
        allFiles.sort(function(a, b) { return (b.modifiedTime || '') > (a.modifiedTime || '') ? 1 : -1; });

        var _abExclude = window.AddressBook ? window.AddressBook.FILE_NAME : 'AddressBook_Shared.json';
        return allFiles.filter(function(f) {
            return !f.name.startsWith('백업_')
                && !f.name.startsWith('TaskInbox_')
                && f.name !== PROMPT_DRIVE_FILENAME
                && f.name !== HOLIDAY_DRIVE_FILENAME
                && f.name !== PRIORITY_CONFIG_FILENAME
                && f.name !== PROJECT_INDEX_FILENAME
                && f.name !== MS_FILTER_RULES_DRIVE_FILENAME
                && f.name !== _abExclude;
        });
    };

    window.loadFromGoogleDrive = async function() {
        const _ldEn = window._currentLang === 'en';
        try {
            // 💡 [팀 그룹핑] 파일 목록 + project_index(팀 정보) 병렬 로드 — 직렬보다 빠르고 추가 지연 없음
            const [files, indexProjects] = await Promise.all([
                window._listProjectFiles(),
                window._loadProjectIndexForModal ? window._loadProjectIndexForModal().catch(function() { return []; }) : Promise.resolve([])
            ]);
            if ((!files || files.length === 0) && window._nasDenied && Object.keys(window._nasDenied).length) {
                window._storageBanner('storage-nas-denied-banner', '#fdecea', '#e05c4a', '#a3281c', _ldEn ? 'This account has no permission to read the project folder — ask the NAS administrator for read access.' : '🔒 로그인은 됐지만 이 계정은 <b>프로젝트 폴더를 읽을 권한이 없습니다</b> — NAS 관리자에게 앱 폴더의 읽기 권한을 요청해 주세요.', []);
                return;
            }
            if (!files || files.length === 0) {
                window.showToast(_ldEn ? "No project files found in the shared team folder." : "팀 공용 폴더에 저장된 간트차트 프로젝트 파일이 없습니다.", 'error');
                return;
            }
            window.closeAllTopbarMenus(); // ✅ 드라이브 파일 목록 팝업 뜨기 전, 열려있던 파일 드롭다운 자동 닫기
            window.showDriveFileModal(files, 'open', indexProjects);
            window.showToast(_ldEn ? "✅ Project list loaded. Please select a file." : "✅ 공용 프로젝트 목록을 불러왔습니다. 화면에서 파일을 선택해 주세요.");
        } catch (err) { alert(_ldEn ? "Failed to load list: insufficient permissions or invalid folder ID." : "목록 호출 실패: 권한이 없거나 폴더 ID가 잘못되었습니다."); }
    }

    // 💡 [2026-08-25 신규] "🗑️ 프로젝트 삭제" — 구글 드라이브에서 프로젝트 파일을 지워도
    //    project_index.json(메일 자동매칭용 인덱스)엔 그 항목이 유령처럼 계속 남아있던 문제 해결.
    //    같은 목록 모달을 'delete' 모드로 열어서, 여기서 지우면 ①드라이브 파일 휴지통 이동
    //    ②project_index.json 항목 제거 ③열려있던 시트 탭 정리까지 한 번에 처리한다.
    window.deleteProjectFlow = async function() {
        const _en = window._currentLang === 'en';
        if (!window.isDriveConnected) {
            alert('🔒 ' + (window._storeConnectHint ? window._storeConnectHint(_en)
                  : (_en ? 'Please connect first.' : '먼저 연결해주세요.')));
            return;
        }
        window.closeAllTopbarMenus();
        try {
            // 💡 [팀 그룹핑] 파일 목록 + project_index 병렬 로드
            const [files, indexProjects] = await Promise.all([
                window._listProjectFiles(),
                window._loadProjectIndexForModal ? window._loadProjectIndexForModal().catch(function() { return []; }) : Promise.resolve([])
            ]);
            if (!files || files.length === 0) {
                window.showToast(_en ? "No project files found in the shared team folder." : "팀 공용 폴더에 저장된 간트차트 프로젝트 파일이 없습니다.", 'error');
                return;
            }
            window.showDriveFileModal(files, 'delete', indexProjects);
        } catch (err) {
            alert((_en ? "Failed to load list: " : "목록 호출 실패: ") + err.message);
        }
    };

    // project_index.json에서 특정 프로젝트 항목만 제거 (드라이브에서 파일을 지운 뒤, 메일 자동매칭
    // 후보 목록에 유령으로 남지 않도록 함께 정리). 인덱스 파일 자체가 없으면 지울 것도 없으니 통과.
    window._removeProjectIndexEntry = async function(driveFileId) {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return false;
            const indexFileId = await window.findProjectIndexFile(token);
            if (!indexFileId) return true;
            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${indexFileId}?alt=media&supportsAllDrives=true`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const loaded = await res.json();
            if (!loaded || !Array.isArray(loaded.projects)) return true;
            const before = loaded.projects.length;
            loaded.projects = loaded.projects.filter(function(p) { return p.drive_file_id !== driveFileId; });
            if (loaded.projects.length === before) return true; // 원래 인덱스에 없었음
            await fetch(`https://www.googleapis.com/upload/drive/v3/files/${indexFileId}?uploadType=media&supportsAllDrives=true`, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify(loaded)
            });
            return true;
        } catch (err) { console.warn('project_index.json 항목 제거 실패:', err.message); return false; }
    };

    // 실제 삭제 실행 — ①관리자 비밀번호 확인 ②최종 confirm(삭제 대상 파일명 표시) ③드라이브 휴지통 이동
    // ④project_index.json 정리 ⑤열려있는 시트 탭 정리, 순서로 진행. 완전삭제가 아니라 "휴지통 이동"이라
    // 구글 드라이브 휴지통에서 30일 내 복구는 가능함(실수 대비 최소 안전장치).
    //
    // 💡 [2026-09-03 UX 개선] 기존 "파일명 직접 타이핑 → 비밀번호" 순서를 뒤집어 "비밀번호 → 확인" 으로.
    //    구 방식에서 첫 번째 창(파일명 입력)을 비밀번호 창으로 오해해 비밀번호를 입력하면
    //    "파일명이 일치하지 않습니다" 오류가 연속으로 발생 → 삭제를 아예 못 하는 문제가 있었음.
    //    비밀번호가 이미 진짜 보안 관문이므로 파일명 타이핑은 불필요하게 복잡하기만 했다.
    //    이제는 ①비밀번호(먼저, 사용자가 기대하는 순서) → ②confirm으로 삭제 대상 명시 → ③실행.
    window._confirmDeleteProjectFile = async function(file) {
        const _en = window._currentLang === 'en';
        // ① 비밀번호 먼저 — 사용자가 기대하는 첫 번째 관문
        if (!verifyAdminPassword(_en
            ? '🔒 Enter the admin password to delete this project.\n(case-insensitive)'
            : '🔒 프로젝트를 삭제하려면 관리자 비밀번호를 입력하세요.\n(대/소문자 구분 없음)')) {
            alert(_en ? '❌ Authentication failed. Deletion cancelled.' : '❌ 비밀번호 인증 실패. 삭제가 취소되었습니다.');
            return;
        }
        // ② 최종 confirm — 삭제 대상 파일명을 명시하여 실수 방지 (타이핑 불필요)
        // 🗑️ [2026-11-21] 저장소별 문구 — NAS 는 어댑터가 `Trash/` 폴더로 옮긴다(영구 삭제 아님), Drive 는 휴지통(30일)
        const _isNas = window._storageMode && window._storageMode() === 'nas';
        const ok = confirm(_en
            ? `⚠️ Delete this project?\n\n📜 ${file.name}\n\n` + (_isNas ? 'The file will be moved to the NAS "Trash" folder (backups in Backups/ stay as they are).' : 'The file will be moved to Google Drive Trash (recoverable for 30 days).')
            : `⚠️ 이 프로젝트를 삭제할까요?\n\n📜 ${file.name}\n\n` + (_isNas ? 'NAS 의 "Trash" 폴더로 옮깁니다 (Backups 의 백업은 그대로 남습니다).' : '구글 드라이브 휴지통으로 이동합니다 (30일 내 복구 가능).'));
        if (!ok) return;
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) { alert(_en ? '🔒 Auth token lost. Please reconnect Google Drive.' : '🔒 구글 인증 토큰을 확보하지 못했습니다. 연동 버튼을 다시 클릭해 주세요.'); return; }

            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}?supportsAllDrives=true`, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ trashed: true })
            });
            if (!res.ok) {
                const errBody = await res.json().catch(function() { return {}; });
                throw new Error((errBody.error && errBody.error.message) || ('HTTP ' + res.status));
            }

            // 🐛 [2026-10-07 버그 수정] 실제 파일은 이 시점에 이미 삭제됐는데, 화면(모달 목록)에서
            //    그 줄이 사라지는 건 아래 인덱스 정리+전체 재조회까지 끝난 뒤였다 — 네트워크 왕복
            //    2~3번만큼 "실제 삭제"와 "화면 반영" 사이에 체감 지연이 있었음. 실제 삭제가 확정된
            //    지금 바로 해당 줄만 지워서 즉시 반영한다(아래 정리 작업은 그대로 이어서 진행).
            const _delRow = document.querySelector('#drive-file-list [data-file-id="' + file.id + '"]');
            if (_delRow) _delRow.remove();

            await window._removeProjectIndexEntry(file.id);

            // 지금 열려있는 시트 중 이 파일과 연결된 탭이 있으면 정리(이미 지운 파일이라 저장하지 않고 그냥 닫음)
            const openIdx = window._sheets ? window._sheets.findIndex(function(s) { return s.fileId === file.id; }) : -1;
            if (openIdx !== -1) {
                const wasActive = window._sheets[openIdx].key === window._activeSheetKey;
                window._sheets.splice(openIdx, 1);
                if (wasActive) {
                    if (window._sheets.length) {
                        const next = window._sheets[Math.min(openIdx, window._sheets.length - 1)];
                        window._activeSheetKey = next.key;
                        window._restoreSheetSnapshot(next.snapshot);
                    } else {
                        window._activeSheetKey = null;
                        window._resetToBlankNoConfirm(true);
                    }
                } else {
                    window.renderSheetTabsBar();
                }
            }

            if (window.showToast) window.showToast(_en ? `🗑️ Deleted: ${file.name}` : `🗑️ 삭제 완료: ${file.name}`, 'info');

            // 같은 모달에서 이어서 다른 프로젝트도 지울 수 있도록 목록을 새로고침 (캐시된 인덱스 재사용)
            const remaining = await window._listProjectFiles();
            if (remaining.length) window.showDriveFileModal(remaining, 'delete', window._piModalCache || []); else window.closeDriveModal();
        } catch (err) {
            alert((_en ? 'Delete failed: ' : '삭제 실패: ') + err.message);
        }
    };

    // 💡 백업 폴더(Drive) 찾기/생성 — SHARED_FOLDER_ID 안에 "Backups" 폴더가 없으면 새로 만듦
    window.getOrCreateBackupFolder = async function(token) {
        if (window._backupFolderId) return window._backupFolderId;
        const q = `mimeType='application/vnd.google-apps.folder' and name='Backups' and trashed=false and '${SHARED_FOLDER_ID}' in parents`;
        const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)&orderBy=modifiedTime%20desc`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const listData = await listRes.json();
        if (listData.files && listData.files.length > 0) {
            window._backupFolderId = listData.files[0].id;
            return window._backupFolderId;
        }
        const createRes = await fetch(`https://www.googleapis.com/drive/v3/files?supportsAllDrives=true`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Backups', mimeType: 'application/vnd.google-apps.folder', parents: [SHARED_FOLDER_ID] })
        });
        const created = await createRes.json();
        window._backupFolderId = created.id;
        return window._backupFolderId;
    };

    // 💡 [팀별 백업 폴더] Backups/ 안에 팀명 서브폴더를 찾거나 생성.
    //    구조: SHARED_FOLDER_ID/Backups/개발N팀/백업_*.json
    window._backupTeamFolderCache = window._backupTeamFolderCache || {};
    window._getOrCreateBackupTeamFolder = async function(token, teamName) {
        if (window._backupTeamFolderCache[teamName]) return window._backupTeamFolderCache[teamName];
        const backupFolderId = await window.getOrCreateBackupFolder(token);
        if (!backupFolderId) return backupFolderId;
        const q = `mimeType='application/vnd.google-apps.folder' and name='${teamName}' and trashed=false and '${backupFolderId}' in parents`;
        const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const listData = await listRes.json();
        if (listData.files && listData.files.length > 0) {
            window._backupTeamFolderCache[teamName] = listData.files[0].id;
            return window._backupTeamFolderCache[teamName];
        }
        const createRes = await fetch(`https://www.googleapis.com/drive/v3/files?supportsAllDrives=true`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: teamName, mimeType: 'application/vnd.google-apps.folder', parents: [backupFolderId] })
        });
        const created = await createRes.json();
        window._backupTeamFolderCache[teamName] = created.id;
        return window._backupTeamFolderCache[teamName];
    };

    // ═══════════════════════════════════════════════════════════
    // 📁 [Drive 폴더 정리] 공용 폴더 루트에 흩어져 있던 설정/백업류 파일을 하위 폴더로 정리.
    //    프로젝트 *.json 파일은 지금처럼 그대로 루트에 둔다(파일 탐색기에서 바로 보이게).
    //    - _App_Config/     : AddressBook_Shared.json, PriorityScore_Shared.json, Holidays_Shared.json,
    //                         AI_Prompt_Shared.json, project_index.json, MailFilterRules_Shared.json
    //    - TaskInbox_Backups/ : TaskInbox_<이름>.json (개인별 업무 보관함 백업)
    //    - Backups/ (기존 유지) : mail_secure.enc, telegram_secure.enc, gantt_pw_sync.json
    // ═══════════════════════════════════════════════════════════
    window._namedFolderIdCache = window._namedFolderIdCache || {};
    // 💡 getOrCreateBackupFolder와 동일한 find-or-create 패턴의 범용 버전 — 폴더 이름만 바꿔가며 재사용
    // 💡 [버그 수정] 실사용 중 Drive 연동 직후 주소록/우선순위점수/휴일/AI프롬프트/프로젝트인덱스/필터규칙
    //    등 여러 기능이 거의 동시에 각자 "_App_Config 폴더 있나? 없으면 만들기"를 시도하면서, 아직 아무도
    //    생성을 못 끝낸 그 찰나(수백ms)에 서로 "없다"고 판단해 같은 이름의 폴더를 중복 생성하는 사고가
    //    실제로 발생함(_App_Config 폴더가 2개 생김). 이미 진행 중인 생성 작업이 있으면 새로 조회/생성하지
    //    않고 그 결과를 그대로 기다리게 해서(in-flight 프라미스 공유) 경합을 없앤다.
    window._namedFolderPromiseCache = window._namedFolderPromiseCache || {};
    window._getOrCreateNamedFolder = function(token, folderName) {
        if (window._namedFolderIdCache[folderName]) return Promise.resolve(window._namedFolderIdCache[folderName]);
        if (window._namedFolderPromiseCache[folderName]) return window._namedFolderPromiseCache[folderName];

        const p = (async () => {
            const q = `mimeType='application/vnd.google-apps.folder' and name='${folderName}' and trashed=false and '${SHARED_FOLDER_ID}' in parents`;
            const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)&orderBy=modifiedTime%20desc`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const listData = await listRes.json();
            if (listData.files && listData.files.length > 0) {
                window._namedFolderIdCache[folderName] = listData.files[0].id;
                return window._namedFolderIdCache[folderName];
            }
            const createRes = await fetch(`https://www.googleapis.com/drive/v3/files?supportsAllDrives=true`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: folderName, mimeType: 'application/vnd.google-apps.folder', parents: [SHARED_FOLDER_ID] })
            });
            const created = await createRes.json();
            window._namedFolderIdCache[folderName] = created.id;
            return window._namedFolderIdCache[folderName];
        })();

        window._namedFolderPromiseCache[folderName] = p;
        p.finally(() => { delete window._namedFolderPromiseCache[folderName]; });
        return p;
    };
    window.getOrCreateConfigFolder    = function(token) { return window._getOrCreateNamedFolder(token, 'App_Config'); };
    window.getOrCreateTaskInboxFolder = function(token) { return window._getOrCreateNamedFolder(token, 'TaskInbox_Backups'); };
    // 💡 [팀 폴더] 팀명으로 Drive 하위 폴더를 가져오거나 생성. _getOrCreateNamedFolder와 동일하나 의도를 명시.
    window.getOrCreateTeamFolder = function(token, teamName) { return window._getOrCreateNamedFolder(token, teamName); };

    // 💡 [팀 폴더 이동] Drive 파일을 해당 팀 폴더로 이동(아직 팀 폴더에 없을 때만). 저장 자체를 막지 않도록
    //    fire-and-forget으로 호출하며, 실패해도 console.warn만 남긴다.
    //
    // 💡 [2026-09-03 성능] 세션 캐시(_teamPlacedFiles)로 중복 parents 조회 제거.
    //    파일이 팀 폴더로 이미 이동됐다고 확인된 뒤에는 같은 세션에서 매 저장마다
    //    files.get?fields=parents API를 다시 호출할 이유가 없다 — 폴더 위치가 앱 밖에서
    //    바뀌는 경우는 극히 드물고, 바뀌어도 다음 세션(새로고침)에서 자동 감지된다.
    //    캐시 형태: { fileId: teamFolderId }  — 세션 내 메모리 only.
    window._teamPlacedFiles = window._teamPlacedFiles || {};
    window._moveFileToTeamFolder = async function(token, fileId, teamName) {
        if (!token || !fileId || !teamName) return;
        try {
            const teamFolderId = await window._getOrCreateNamedFolder(token, teamName);
            if (!teamFolderId) return;
            // 세션 캐시 히트: 이미 이 세션에서 이 파일이 팀 폴더에 있음을 확인한 경우 → API 호출 없이 바로 종료
            if (window._teamPlacedFiles[fileId] === teamFolderId) return;
            // 현재 파일 위치 조회
            const metaRes = await fetch(
                `https://www.googleapis.com/drive/v3/files/${fileId}?fields=parents&supportsAllDrives=true`,
                { headers: { 'Authorization': `Bearer ${token}` } }
            );
            const meta = await metaRes.json();
            const currentParents = meta.parents || [];
            if (currentParents.includes(teamFolderId)) {
                window._teamPlacedFiles[fileId] = teamFolderId; // 이미 팀 폴더 안에 있음 → 캐시에 기록
                return;
            }
            const removeParents = currentParents.join(',');
            const patchUrl = `https://www.googleapis.com/drive/v3/files/${fileId}`
                + `?addParents=${encodeURIComponent(teamFolderId)}`
                + `&removeParents=${encodeURIComponent(removeParents)}`
                + `&supportsAllDrives=true&fields=id`;
            await fetch(patchUrl, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: '{}'
            });
            window._teamPlacedFiles[fileId] = teamFolderId; // 이동 성공 → 캐시에 기록
            console.info(`[팀 폴더] 이동 완료: ${fileId} → ${teamName}`);
        } catch(e) {
            console.warn('[팀 폴더] 파일 이동 실패 (저장 자체는 정상 완료):', e);
        }
    };

    // 💡 [마이그레이션 포함 조회] 이미 팀이 루트에 저장해둔 기존 설정 파일을 "새로 만든 것처럼" 못 찾아서
    //    빈 기본값으로 초기화되는 사고를 막기 위해: 새 하위 폴더에서 먼저 찾고, 없으면 예전 위치(루트)에서
    //    찾아 그 파일을 하위 폴더로 실제로 옮긴다(복제가 아니라 이동 — 되돌리기 쉬움, 데이터 유실 없음).
    // 💡 [2026-10-07 — 중복 파일 예방/자가치유] Drive는 같은 이름 파일 생성을 막는 잠금이 없어서
    //    (두 세션이 "없음 확인 → 생성"을 거의 동시에 하면 둘 다 성공 — 실제로
    //    ElecPartLib_ADBD_Shared.json이 2개 생긴 사고로 확인됨), "안 생기게 완전히 막기"는
    //    불가능하다. 대신 "생겨도 다음에 누가 열 때 바로 자동으로 합쳐지게" 한다 — 이름이 같은
    //    파일이 여러 개 발견되면 최신 파일을 기준으로(mergeCfg가 있으면 내용까지 병합해서) 그
    //    파일에 다시 저장하고, 나머지는 휴지통(복구 가능)으로 치운다.
    window._mergeDuplicateDriveFiles = async function(token, files, mergeCfg) {
        const newest = files[0];
        try {
            if (mergeCfg) {
                const contents = await Promise.all(files.map(function(f) {
                    return fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    }).then(function(r) { return r.json(); }).catch(function() { return null; });
                }));
                const merged = mergeCfg.merge(contents);
                if (merged !== null && merged !== undefined) {
                    await fetch(`https://www.googleapis.com/upload/drive/v3/files/${newest.id}?uploadType=media&supportsAllDrives=true`, {
                        method: 'PATCH', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(merged)
                    });
                }
            }
            // 나머지 중복은 휴지통으로(영구삭제 아님 — Drive에서 30일 내 복구 가능)
            await Promise.all(files.slice(1).map(function(f) {
                return fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?supportsAllDrives=true`, {
                    method: 'PATCH', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true })
                }).catch(function() {});
            }));
            console.warn(`⚠️ [Drive 중복 파일 자동정리] "${newest.name}" 동일 이름 ${files.length}개 → 1개로 정리(나머지는 휴지통, 복구 가능)`, files);
        } catch (e) { console.warn('중복 파일 정리 실패(일단 최신본만 사용):', e.message); }
        return newest.id;
    };

    window._findOrMigrateFile = async function(token, fileName, targetFolderId) {
        return window._findOrMigrateFile2(token, fileName, targetFolderId, null);
    };
    window._findOrMigrateFile2 = async function(token, fileName, targetFolderId, mergeCfg) {
        const qSub = `name='${fileName}' and trashed=false and '${targetFolderId}' in parents`;
        const subRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qSub)}&orderBy=modifiedTime%20desc&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,modifiedTime)`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const subData = await subRes.json();
        if (subData.files && subData.files.length > 0) {
            if (subData.files.length > 1) return window._mergeDuplicateDriveFiles(token, subData.files, mergeCfg);
            return subData.files[0].id;
        }

        const qRoot = `name='${fileName}' and trashed=false and '${SHARED_FOLDER_ID}' in parents`;
        const rootRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qRoot)}&orderBy=modifiedTime%20desc&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,modifiedTime)`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const rootData = await rootRes.json();
        if (!rootData.files || !rootData.files.length) return null; // 어디에도 없음 — 신규 파일

        const oldId = rootData.files.length > 1
            ? await window._mergeDuplicateDriveFiles(token, rootData.files, mergeCfg)
            : rootData.files[0].id;
        try {
            await fetch(`https://www.googleapis.com/drive/v3/files/${oldId}?addParents=${targetFolderId}&removeParents=${SHARED_FOLDER_ID}&supportsAllDrives=true`, {
                method: 'PATCH', headers: { 'Authorization': `Bearer ${token}` }
            });
            console.info(`💡 [Drive 폴더 정리] "${fileName}"을(를) 루트에서 하위 폴더로 이동했습니다.`);
        } catch (e) { console.warn('Drive 파일 폴더 이동 실패(루트에 그대로 둠):', fileName, e.message); }
        return oldId;
    };

    // 💡 저장 시마다 드라이브 Backups 폴더에 타임스탬프 백업 파일 생성 + 7일 지난 백업 자동 삭제
    //    ⚡ [2026-10-28] sourceFileId(방금 저장한 원본 파일)를 주면 브라우저에서 같은 내용을 한 번 더
    //    올리지 않고 Drive 서버 안에서 복사한다(files.copy) — 큰 프로젝트는 원본이 ~10MB라 저장할 때마다
    //    업로드 대역폭이 두 배였다. 복사가 실패하면 예전처럼 saveData를 직접 올린다.
    window.backupToDrive = async function(saveData, baseName, sourceFileId) {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return;
            // 💡 [팀별 백업] pm.팀이 설정돼 있으면 Backups/팀명/ 서브폴더에, 없으면 Backups/ 루트에 저장
            const _backupTeam = ((saveData && saveData.projectMeta) || window.projectMeta || {}).팀 || ''; // 그 저장의 팀 — 이미 다른 탭일 수 있다
            const folderId = (_backupTeam && window._getOrCreateBackupTeamFolder)
                ? await window._getOrCreateBackupTeamFolder(token, _backupTeam)
                : await window.getOrCreateBackupFolder(token);

            const now = new Date();
            const ts = now.getFullYear() + String(now.getMonth()+1).padStart(2,'0') + String(now.getDate()).padStart(2,'0')
                + '_' + String(now.getHours()).padStart(2,'0') + String(now.getMinutes()).padStart(2,'0');
            const backupName = '백업_' + (baseName || 'GanttChart').replace(/\.json$/i, '') + '_' + ts + '.json';

            const boundary = 'backup_boundary';
            // 💡 [2026-08-30 신규] 복원 목록에서도 저장된 테마 색을 바로 보여주기 위해 appProperties에 같이 태움.
            const metadata = { name: backupName, mimeType: 'application/json', parents: [folderId], appProperties: { themeColor: (saveData && saveData.tabData && saveData.tabData.themeColor) || '' } };
            let _copied = false;
            if (sourceFileId) {
                try {
                    const _cpRes = await fetch(`https://www.googleapis.com/drive/v3/files/${sourceFileId}/copy?supportsAllDrives=true&fields=id`, {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify(metadata)
                    });
                    _copied = _cpRes.ok;
                    if (!_copied) console.warn('[백업] Drive 서버 복사 실패(HTTP ' + _cpRes.status + ') — 직접 업로드로 대체');
                } catch (e) { console.warn('[백업] Drive 서버 복사 예외 — 직접 업로드로 대체:', e.message || e); }
            }
            if (!_copied) {
                const body = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
                    + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(saveData)
                    + "\r\n--" + boundary + "--";

                await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': `multipart/related; boundary="${boundary}"` },
                    body: body
                });
            }

            // 💡 오래된 백업 자동 정리
            const listQ = `'${folderId}' in parents and trashed=false`;
            const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(listQ)}&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name,createdTime)`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const listData = await listRes.json();
            // 🧷 [2026-12-15] 48시간이 지나면 마지막 하나까지 지워서, 섞인 파일을 며칠 뒤 발견했을 때 되돌릴 것이 없었다 →
            //    하루 하나(14일)·프로젝트마다 최근 3개는 남긴다(js/119 `_backupExpired`, 수치 SAVE_GUARD.backup). 백업 파일이 아닌 것은 안 건드린다.
            const oldFiles = window._backupExpired ? window._backupExpired(listData.files, Date.now()) : [];
            for (const f of oldFiles) {
                await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?supportsAllDrives=true`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
            }
        } catch (err) { alert(window._t("목록 호출 실패: 권한이 없거나 폴더 ID가 잘못되었습니다.", "Failed to fetch the list: no permission, or the folder ID is invalid.")); }
    }

    // ─── 🤖 팀 공용 AI 프롬프트 — 드라이브에 JSON으로 저장/동기화 ───
    const PROMPT_DRIVE_FILENAME = 'AI_Prompt_Shared.json';

    window.findPromptDriveFile = async function(token) {
        const folderId = await window.getOrCreateConfigFolder(token);
        return window._findOrMigrateFile(token, PROMPT_DRIVE_FILENAME, folderId);
    };

    // 💡 드라이브에서 최신 팀 공용 프롬프트를 받아와 localStorage에 반영 (미연동이면 조용히 종료)
    window.loadPromptFromDrive = async function() {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return null;

            // 💡 [2026-08-24 버그 수정] "AI 개선 채택"을 드라이브 미연동 상태(또는 업로드 실패)로 했다면
            //    로컬에 아직 드라이브로 못 올라간 변경이 남아있을 수 있음 — 이 상태에서 그냥 드라이브
            //    최신본을 받아와 덮어쓰면 방금 채택한 변경이 조용히 사라진다. 대기 중인 로컬 변경이
            //    있으면 "받아오기" 대신 그 변경을 먼저 드라이브로 "올려주기"로 전환.
            if (localStorage.getItem('gantt_mail_prompt_pending_push') === '1') {
                const pendingText = localStorage.getItem('gantt_mail_prompt');
                if (pendingText && window.savePromptToDrive) {
                    const pushed = await window.savePromptToDrive(pendingText);
                    if (pushed) localStorage.removeItem('gantt_mail_prompt_pending_push');
                }
                return pendingText; // 성공/실패 어느 쪽이든, 아직 못 올렸을 수 있으니 로컬 변경을 보존하고 그대로 반환
            }

            const fileId = await window.findPromptDriveFile(token);
            if (!fileId) return null;

            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data && data.prompt) {
                localStorage.setItem('gantt_mail_prompt', data.prompt);
                window._promptDriveMeta = { updatedBy: data.updatedBy || '', updatedAt: data.updatedAt || '' };
                return data.prompt;
            }
            return null;
        } catch (err) { console.error('프롬프트 드라이브 로드 실패:', err); return null; }
    };

    // 💡 현재 프롬프트를 드라이브 공용 파일로 업로드 (여러 사람이 이어서 발전시킬 수 있도록)
    window.savePromptToDrive = async function(text) {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return false;

            const fileId = await window.findPromptDriveFile(token);
            const payload = {
                prompt: text,
                updatedBy: window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음',
                updatedAt: new Date().toLocaleString('ko-KR'),
                version: (window._promptVersion || 1)  // 💡 버전 번호 (채택 시 증가)
            };

            // 💡 [버그 수정] fetch()는 HTTP 오류 응답에도 예외 없이 resolve된다 — res.ok를 확인하지 않으면
            //    업로드 실패를 "성공"으로 착각해 pending_push 플래그가 잘못 해제되고, 다음 드라이브
            //    재연결 시 옛 버전이 로컬 편집을 덮어써버림 (AI 프로젝트 요약 프롬프트에서 발견된 것과
            //    동일한 패턴의 버그 — 그쪽을 고치며 함께 수정).
            let res;
            if (fileId) {
                res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&supportsAllDrives=true`, {
                    method: 'PATCH',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            } else {
                const folderId = await window.getOrCreateConfigFolder(token);
                const boundary = 'prompt_boundary';
                const metadata = { name: PROMPT_DRIVE_FILENAME, mimeType: 'application/json', parents: [folderId] };
                const body = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
                    + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(payload)
                    + "\r\n--" + boundary + "--";
                res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': `multipart/related; boundary="${boundary}"` },
                    body: body
                });
            }
            if (!res.ok) throw new Error(`Drive 업로드 HTTP ${res.status}`);
            return true;
        } catch (err) { console.error('프롬프트 드라이브 저장 실패:', err); return false; }
    };

    // ─── 🤖 [2026-08-24 신규] AI 프로젝트 요약 프롬프트 — 위 메일분석 프롬프트와 완전히 동일한 패턴을
    //    그대로 복제한 "별도" 파일. AI_Prompt_Shared.json 안에 필드 하나 추가하는 방법도 가능했지만,
    //    그러면 updatedBy/updatedAt/version이 서로 다른 두 프롬프트의 이력을 한 필드로 뭉뚱그려서
    //    "누가 언제 뭘 고쳤는지"가 헷갈리게 됨 — 이 코드베이스가 이미 AddressBook/PriorityScore/
    //    MailFilterRules처럼 "파일 하나 = 관심사 하나" 원칙을 따르고 있어서, 그 관례를 그대로 따름 ───
    const PROJECT_SUMMARY_PROMPT_DRIVE_FILENAME = 'AI_ProjectSummary_Prompt_Shared.json';

    window.findProjectSummaryPromptDriveFile = async function(token) {
        const folderId = await window.getOrCreateConfigFolder(token);
        return window._findOrMigrateFile(token, PROJECT_SUMMARY_PROMPT_DRIVE_FILENAME, folderId);
    };

    // 💡 드라이브에서 최신 팀 공용 프롬프트를 받아와 localStorage에 반영 (미연동이면 조용히 종료)
    window.loadProjectSummaryPromptFromDrive = async function() {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return null;

            // 💡 [2026-08-24 버그 수정] "AI 개선 채택"을 드라이브 미연동 상태(또는 업로드 실패)로 했다면
            //    로컬에 아직 드라이브로 못 올라간 변경이 남아있을 수 있음 — 이 상태에서 그냥 드라이브
            //    최신본을 받아와 덮어쓰면 방금 채택한 변경이 조용히 사라진다. 대기 중인 로컬 변경이
            //    있으면 "받아오기" 대신 그 변경을 먼저 드라이브로 "올려주기"로 전환.
            if (localStorage.getItem('gantt_project_summary_prompt_pending_push') === '1') {
                const pendingText = localStorage.getItem('gantt_project_summary_prompt');
                if (pendingText && window.saveProjectSummaryPromptToDrive) {
                    const pushed = await window.saveProjectSummaryPromptToDrive(pendingText);
                    if (pushed) localStorage.removeItem('gantt_project_summary_prompt_pending_push');
                }
                return pendingText; // 성공/실패 어느 쪽이든, 아직 못 올렸을 수 있으니 로컬 변경을 보존하고 그대로 반환
            }

            const fileId = await window.findProjectSummaryPromptDriveFile(token);
            if (!fileId) return null;

            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data && data.prompt) {
                localStorage.setItem('gantt_project_summary_prompt', data.prompt);
                window._projectSummaryPromptDriveMeta = { updatedBy: data.updatedBy || '', updatedAt: data.updatedAt || '' };
                return data.prompt;
            }
            return null;
        } catch (err) { console.error('AI 요약 프롬프트 드라이브 로드 실패:', err); return null; }
    };

    // 💡 현재 프롬프트를 드라이브 공용 파일로 업로드 (여러 사람이 이어서 발전시킬 수 있도록)
    window.saveProjectSummaryPromptToDrive = async function(text) {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return false;

            const fileId = await window.findProjectSummaryPromptDriveFile(token);
            const payload = {
                prompt: text,
                updatedBy: window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음',
                updatedAt: new Date().toLocaleString('ko-KR'),
                version: (window._projectSummaryPromptVersion || 1)
            };

            // 💡 [버그 수정] fetch()는 401/403/404 등 HTTP 오류 응답에도 정상적으로 resolve되고 예외를
            //    던지지 않는다 — 아래에서 res.ok를 확인하지 않으면 업로드가 실제로는 실패했는데도
            //    이 함수가 true를 반환해서 "드라이브 저장 완료" 상태(pending_push 플래그 해제)로
            //    잘못 표시된다. 그러면 다음번 loadProjectSummaryPromptFromDrive() 호출(드라이브
            //    재연결 시 자동 실행됨) 때 옛 드라이브 버전을 그대로 받아와 방금 편집한 로컬 프롬프트를
            //    조용히 덮어써버려 "프롬프트를 수정해도 분석에 반영이 안 되는" 증상으로 이어졌음.
            let res;
            if (fileId) {
                res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&supportsAllDrives=true`, {
                    method: 'PATCH',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            } else {
                const folderId = await window.getOrCreateConfigFolder(token);
                const boundary = 'proj_summary_prompt_boundary';
                const metadata = { name: PROJECT_SUMMARY_PROMPT_DRIVE_FILENAME, mimeType: 'application/json', parents: [folderId] };
                const body = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
                    + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(payload)
                    + "\r\n--" + boundary + "--";
                res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': `multipart/related; boundary="${boundary}"` },
                    body: body
                });
            }
            if (!res.ok) throw new Error(`Drive 업로드 HTTP ${res.status}`);
            return true;
        } catch (err) { console.error('AI 요약 프롬프트 드라이브 저장 실패:', err); return false; }
    };

    // ─── 💬 [2026-08-31 신규] AI 문답 프롬프트 — 드라이브에 JSON으로 저장/동기화 ───
    //    기존엔 소스 코드(_buildGanttQaPrompt)에 통째로 하드코딩되어 있어 문구 하나 고치려면 코드를
    //    수정·배포해야 했다. AI 업무분석/AI 프로젝트 요약과 완전히 동일한 패턴(팀 공용 Drive JSON +
    //    localStorage 캐시)으로 옮겨서, 코드 수정 없이 앱 화면에서 프롬프트를 조정하고 팀과 공유할 수 있게 함.
    const GANTT_QA_PROMPT_DRIVE_FILENAME = 'AI_QA_Prompt_Shared.json';

    window.findGanttQaPromptDriveFile = async function(token) {
        const folderId = await window.getOrCreateConfigFolder(token);
        return window._findOrMigrateFile(token, GANTT_QA_PROMPT_DRIVE_FILENAME, folderId);
    };

    // 💡 드라이브에서 최신 팀 공용 프롬프트를 받아와 localStorage에 반영 (미연동이면 조용히 종료)
    window.loadGanttQaPromptFromDrive = async function() {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return null;

            // 💡 위 두 프롬프트와 동일한 안전장치 — 아직 드라이브로 못 올린 로컬 변경이 있으면
            //    "받아오기" 대신 그 변경을 먼저 드라이브로 "올려주기"로 전환.
            if (localStorage.getItem('gantt_qa_prompt_pending_push') === '1') {
                const pendingText = localStorage.getItem('gantt_qa_prompt');
                if (pendingText && window.saveGanttQaPromptToDrive) {
                    const pushed = await window.saveGanttQaPromptToDrive(pendingText);
                    if (pushed) localStorage.removeItem('gantt_qa_prompt_pending_push');
                }
                return pendingText;
            }

            const fileId = await window.findGanttQaPromptDriveFile(token);
            if (!fileId) return null;

            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (data && data.prompt) {
                localStorage.setItem('gantt_qa_prompt', data.prompt);
                window._ganttQaPromptDriveMeta = { updatedBy: data.updatedBy || '', updatedAt: data.updatedAt || '' };
                return data.prompt;
            }
            return null;
        } catch (err) { console.error('AI 문답 프롬프트 드라이브 로드 실패:', err); return null; }
    };

    // 💡 현재 프롬프트를 드라이브 공용 파일로 업로드 (여러 사람이 이어서 발전시킬 수 있도록)
    window.saveGanttQaPromptToDrive = async function(text) {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return false;

            const fileId = await window.findGanttQaPromptDriveFile(token);
            const payload = {
                prompt: text,
                updatedBy: window.currentUserName || localStorage.getItem('gantt_local_user') || '알 수 없음',
                updatedAt: new Date().toLocaleString('ko-KR'),
                version: (window._ganttQaPromptVersion || 1)
            };

            let res;
            if (fileId) {
                res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&supportsAllDrives=true`, {
                    method: 'PATCH',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
            } else {
                const folderId = await window.getOrCreateConfigFolder(token);
                const boundary = 'qa_prompt_boundary';
                const metadata = { name: GANTT_QA_PROMPT_DRIVE_FILENAME, mimeType: 'application/json', parents: [folderId] };
                const body = "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(metadata)
                    + "\r\n--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + JSON.stringify(payload)
                    + "\r\n--" + boundary + "--";
                res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': `multipart/related; boundary="${boundary}"` },
                    body: body
                });
            }
            if (!res.ok) throw new Error(`Drive 업로드 HTTP ${res.status}`);
            return true;
        } catch (err) { console.error('AI 문답 프롬프트 드라이브 저장 실패:', err); return false; }
    };

    // ─── 🗓️ 팀 공용 휴일 목록 — 드라이브에 JSON으로 저장/동기화 ───
    const HOLIDAY_DRIVE_FILENAME = 'Holidays_Shared.json';

    window.findHolidayDriveFile = async function(token) {
        const folderId = await window.getOrCreateConfigFolder(token);
        return window._findOrMigrateFile2(token, HOLIDAY_DRIVE_FILENAME, folderId, {
            merge: function(contents) {
                const seen = new Set(); const out = [];
                contents.forEach(function(list) {
                    (Array.isArray(list) ? list : []).forEach(function(h) {
                        const key = (h && h.date) + '|' + (h && (h.endDate || h.date));
                        if (h && h.date && !seen.has(key)) { seen.add(key); out.push(h); }
                    });
                });
                return out;
            }
        });
    };

    // 💡 드라이브에서 팀 공용 휴일 목록을 받아와 로컬 캐시(localStorage)에 반영 (미연동이면 조용히 종료)
    window.loadHolidaysFromDrive = async function() {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return null;

            const fileId = await window.findHolidayDriveFile(token);
            if (!fileId) return null;

            const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (Array.isArray(data)) {
                localStorage.setItem('gantt_custom_holidays', JSON.stringify(data));
                if (window.renderCustomHolidayList) window.renderCustomHolidayList();
                return data;
            }
            return null;
        } catch (err) { console.error('휴일 목록 드라이브 로드 실패:', err); return null; }
    };

    // 💡 현재 휴일 목록을 드라이브 공용 파일로 업로드 (여러 사람이 등록/삭제한 내용을 공유)
    window.saveHolidaysToDrive = async function(list) {
        try {
            const tokenObj = gapi.client.getToken();
            const token = (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken;
            if (!token) return false;

            const fileId = await window.findHolidayDriveFile(token);
            const body = JSON.stringify(list);

            if (fileId) {
                await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&supportsAllDrives=true`, {
                    method: 'PATCH',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: body
                });
            } else {
                const folderId = await window.getOrCreateConfigFolder(token);
                const boundary = 'holiday_boundary';
                const metadata = { name: HOLIDAY_DRIVE_FILENAME, mimeType: 'application/json', parents: [folderId] };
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
        } catch (err) { console.error('휴일 목록 드라이브 저장 실패:', err); return false; }
    };

