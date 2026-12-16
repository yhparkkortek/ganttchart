/* ============================================================================
   🤖📱 js/60-telegram-qa-bridge.js — 텔레그램 ↔ AI 문답 다리 (2026-11-08, 사용자 요청)

   "텔레그램에서 문의·명령을 하면 AI 문답창에도 결과가 보이고, 텔레그램으로도 결과를 받는다."

   구조(백엔드 `_tg_ai_handle` 주석과 한 쌍):
     폰  ──/ai 질문──▶ 텔레그램 ──▶ 담당 PC 백엔드(getUpdates)
                                     └▶ NAS  App_Config/TelegramAI/<key>__<id>.json   (접수)
     이 파일(열린 앱) ── 15초마다 목록 ──▶ 내 key 의 요청을 집어
                      ── 먼저 지우고(선점) ── `sendGanttQaMessage()` 로 **진짜 AI 문답 경로** 실행
                      ── 새로 생긴 말풍선을 모아 ──▶ 텔레그램 회신(`_qaTelegramSendText`)
                      ── 2분마다 `online__<key>.json` 을 찍어 "앱이 켜져 있다" 를 알린다

   ⚠️ AI 문답을 **베끼지 않는다.** 입력창에 넣고 `sendGanttQaMessage()` 를 부른다 —
      로컬 명령·SAP·그룹웨어·도구 루프·라우터가 전부 그 한 입구 뒤에 있다(js/33 도
      같은 방식으로 감싼다). 그래서 앱에서 되는 질문은 텔레그램에서도 그대로 된다.
   ⚠️ **쓰기(확인 버튼)는 폰에서 못 누른다** — 그런 답엔 "PC 에서 버튼을 눌러 달라" 를
      덧붙인다. 텔레그램은 조회·질문 통로다(초안→사람 확인 1회 원칙은 그대로).
   ⚠️ 요청은 **먼저 지우고 답한다**(선점) — 같은 사람이 탭을 둘 열어 두면 둘이 같은 질문에
      답한다. 지우기 실패면 답하지 않는다(다음 바퀴에 다시).
   ⚠️ 사람이 치던 입력은 **되돌려 놓는다**. 사람이 보내는 중(`_ganttQaSending`)이면 기다린다.
   ⚠️ 저장소 길(`window.nasAppFile`)이 없으면(드라이브 모드·휴대폰) 아무것도 안 한다.
   ⚠️ 수치·문구는 `TG_QA_BRIDGE`(데이터). 끄기: localStorage `gantt_tgqa_off='1'`.

   📥 (같은 날 5차, ai-expansion-review §3-1 ②) **폰에서 대기 메일 배분**
     이 파일이 2분마다 `pending__<key>.json` 에 보관함 **대기**(후보 있는 것만)를 올려 두면,
     백엔드가 `/배분` 에 그 목록을 inline 버튼으로 보여 주고, 버튼 답(callback)을 같은 큐에
     `action:'place'` 요청으로 떨어뜨린다 → 이 파일이 `TG_QA_ACTIONS.place` 로 **기존 배치
     함수**(`_msAutoRegisterToProject`, PC 보관함 [📤] 와 같은 길)를 부르고 결과를 되보낸다.
     ⚠️ 고르는 건 사람, 실행은 기존 함수, AI 는 없다. 후보 id 가 지금 후보와 다르면 **안 한다**.
   📔 (①) `/ai 오늘 보고 초안` 은 js/63 의 문답 로컬 명령이 답한다 — 이 파일은 그 답의 두
      번째 말풍선(`tgSeparate`)을 **따로 한 통**으로 보낼 뿐이다.

   검증: node tests/telegram-qa-bridge.test.js (가짜는 NAS·텔레그램 발송·sendGanttQaMessage 경계만)
         브라우저: tests/telegram-qa-bridge.browser.js (진짜 앱에서 요청 파일을 떨어뜨려 본다)
   ============================================================================ */
(function () {
    'use strict';

    window.TG_QA_BRIDGE = window.TG_QA_BRIDGE || {
        dir: 'App_Config/TelegramAI',               // 백엔드 TG_AI_QUEUE_DIR 와 같아야 한다
        answersDir: 'App_Config/TelegramAI/answers', // reply:'file' 요청의 답(폰이 아니라 스크립트·다른 도구용)
        pollMs: 15000,
        bootDelayMs: 8000,                           // 부팅 직후 NAS 신원·프로젝트가 자리 잡을 시간
        heartbeatMs: 120000,                         // 백엔드 TG_AI_ONLINE_STALE_SEC(300) 보다 짧게
        maxAgeMin: 120,                              // 이보다 오래된 요청은 답하지 않고 사유만 보낸다
        settleStepMs: 500,
        settleMaxMs: 180000,                         // SAP 조회·도구 루프가 길 수 있다(실측 BOM 20초)
        settleQuietMs: 1500,                         // 마지막 말풍선 뒤 이만큼 조용하면 끝난 것으로
        maxAnswerChars: 12000,                       // 텔레그램 4,096자 × 3 메시지쯤
        pendingMax: 8,                               // 폰에 올리는 대기 메일 상한(백엔드 TG_DIST.max 가 한 번에 보여 주는 수는 따로)
        pendingMaxCands: 4,                          // 항목당 후보 버튼 상한
        offKey: 'gantt_tgqa_off'
    };
    var C = window.TG_QA_BRIDGE;
    C.reload = C.reload || { graceMs: 4000, stepMs: 1000, idleMs: 3000, maxWaitMs: 180000, stuckMs: 15000 };   // 명령줄 새로고침 — 저장·입력이 끝나기를 기다리는 한도
    var TAB_ID = Math.random().toString(36).slice(2, 8), LOADED_AT = new Date().toISOString();

    // 📂 새로고침 뒤 다시 열 시트(지금 보던 것을 맨 뒤 — 마지막에 열린 것이 앞에 보인다)
    function rememberOpenSheets() {
        try {
            var act = window._activeSheetKey, list = (window._sheets || []).filter(function (sh) { return sh && sh.fileId; });
            list.sort(function (a, b) { return (a.key === act) - (b.key === act); });
            var files = list.map(function (sh) { return { id: sh.fileId, name: sh.fileName }; });
            if (!files.length && window.currentDriveFileId) files = [{ id: window.currentDriveFileId, name: window.currentDriveFileName }];
            if (files.length) sessionStorage.setItem('gantt_reload_reopen', JSON.stringify({ at: Date.now(), files: files }));
        } catch (e) { /* 다시 열기 실패는 사람이 목록에서 연다 */ }
    }

    // 🗂 다른 탭이 원격 새로고침을 받으면 이 탭도 따라 새로고침한다(저장 안 한 변경이 없을 때만 — 있으면 남긴다)
    try {
        new BroadcastChannel('gantt_tgqa_reload').onmessage = function (ev) {
            if (!ev || !ev.data || ev.data.from === TAB_ID) return;
            if (window._qaBotTab) return;   // 🤖 디버깅 전용 탭은 사람 탭의 새로고침을 따라가지 않는다
            if (window._hasUnsavedChangesNow && window._hasUnsavedChangesNow()) return;
            window._reloadVerifiedClean = true;
            setTimeout(function () {
                if (window._hasUnsavedChangesNow && window._hasUnsavedChangesNow()) { window._reloadVerifiedClean = false; return; }
                rememberOpenSheets();
                try { var u = new URL(location.href); u.searchParams.set('r', String(Date.now())); location.replace(u.toString()); }
                catch (e) { location.reload(); }
            }, 1500 + Math.floor(Math.random() * 2000));
        };
    } catch (e) { /* BroadcastChannel 없는 브라우저 — 이 탭만 */ }

    function T(ko, en) { return window._t ? window._t(ko, en) : ko; }
    function ready() { return !!window.nasAppFile; }
    function isOff() { try { return localStorage.getItem(C.offKey) === '1'; } catch (e) { return false; } }
    function myKey() { return window._dailyMyKey ? window._dailyMyKey() : ''; }
    async function ensureKey() {
        if (window.dailyEnsureIdentity) { try { return await window.dailyEnsureIdentity(); } catch (e) { /* 아래 */ } }
        return myKey();
    }
    function hist() { window._ganttQaHistory = window._ganttQaHistory || []; return window._ganttQaHistory; }
    function render() { if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } } }
    function note(text, extra) {
        var m = Object.assign({ role: 'ai', tgResult: true, text: text }, extra || {});
        hist().push(m); render(); return m;
    }
    function issue(kind, params) {
        try { if (window._issueLog) window._issueLog({ domain: 'tgqa', kind: kind, rid: '', route: '', params: params || {} }); } catch (e) { /* 수집 실패 무시 */ }
    }
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    /** ⏱ [2026-12-16 실측] NAS 요청 하나가 답 없이 매달리면 바퀴가 '처리 중' 으로 굳어 그 뒤 질문을 하나도 안 받았다(새로고침 전까지) → 시간을 넘기면 그 바퀴만 포기한다 */
    function lim(p, ms, what) { var t; return Promise.race([p, new Promise(function (_, no) { t = setTimeout(function () { no(new Error(what + ' ' + Math.round(ms / 1000) + '초 안에 답이 없습니다')); }, ms); })]).then(function (v) { clearTimeout(t); return v; }, function (e) { clearTimeout(t); throw e; }); }
    var NET_MS = 30000;

    /** 요청 파일 이름 → {key, id}. 신호 파일(online__*)·답 폴더는 요청이 아니다. */
    function parseName(name) {
        var m = /^([a-z0-9._-]+)__([A-Za-z0-9._-]+)\.json$/.exec(String(name || ''));
        if (!m || m[1] === 'online' || m[1] === 'onlinebot' || m[1] === 'pending') return null;
        return { key: m[1], id: m[2] };
    }
    window._tgqaParseName = parseName;

    // ── 💓 "앱이 켜져 있다" 신호 ───────────────────────────────────────────────
    var _lastHb = 0;
    async function heartbeat(key) {
        if (Date.now() - _lastHb < C.heartbeatMs) return;
        try {
            // 🤖 디버깅 전용 탭은 따로 신호(onlinebot__) — 사람 탭의 '앱이 켜져 있다' 를 가리지 않는다
            await window.nasAppFile.put(C.dir + (window._qaBotTab ? '/onlinebot__' : '/online__') + key + '.json',
                { key: key, at: new Date().toISOString(), project: window.currentDriveFileName || '', tab: TAB_ID, bot: !!window._qaBotTab });
            _lastHb = Date.now();
        } catch (e) {
            console.warn('[텔레그램AI] 온라인 신호 쓰기 실패:', e.message);
        }
        if (window._qaBotTab) return;   // 대기 메일 목록(폰 /배분)은 사람 탭이 올린다
        try { await window._tgqaWritePending(key); }
        catch (e) { console.warn('[텔레그램AI] 대기 목록 쓰기 실패:', e.message); }
    }

    // ── 📥 보관함 대기 목록 → NAS (백엔드 `/배분` 이 읽는다) ───────────────────
    function cut(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
    function candLabel(c) {
        return ([c.model, c.inch ? c.inch + '"' : ''].filter(Boolean).join(' ')) || c.customer || String(c.file_name || '').replace(/\.json$/i, '');
    }
    /** 보관함 **대기** 중 후보(drive_file_id)가 있는 것만. 폰에 보여 줄 만큼만 자른다(제목·발신·후보). */
    function pendingItems() {
        var TI = window.TaskInbox;
        if (!TI || typeof TI.load !== 'function') return null;
        var list; try { list = TI.load() || []; } catch (e) { return null; }
        var waiting = list.filter(function (it) { return it && it.status === '대기'; });
        var items = [];
        waiting.forEach(function (it) {
            var mp = it.matchedProject || {};
            var cands = (mp.candidates || []).filter(function (c) { return c && c.drive_file_id; });
            if (!cands.length) return;
            var raw = it.mailRaw || {}, t = it.task || {};
            items.push({
                uid: it.uid,
                subject: cut(raw.subject || t['업무명'] || '', 120),
                from: cut(raw.sender || raw.from || '', 60),
                date: cut(raw.date || it.addedAt || '', 16),
                task: cut(t['업무명'] || '', 80),
                basis: cut(mp.matchBasis || it.source || '', 160),
                conf: mp.confidence || '', status: mp.status || '',
                cands: cands.slice(0, C.pendingMaxCands).map(function (c) {
                    return { id: c.drive_file_id, name: c.file_name || '', label: cut(candLabel(c), 40) };
                })
            });
        });
        var uncl = 0;
        try { (window._msResults || []).forEach(function (r) { if (r && r.task && !r.project && !r._projectTag) uncl++; }); } catch (e) { /* 큐 없음 */ }
        return { items: items.slice(0, C.pendingMax), counts: { waiting: waiting.length, withCands: items.length, unclassified: uncl } };
    }
    window._tgqaPendingItems = pendingItems;
    window._tgqaWritePending = async function (key) {
        var p = pendingItems();
        if (!p) return { skipped: 'no-inbox' };
        await window.nasAppFile.put(C.dir + '/pending__' + key + '.json',
            Object.assign({ key: key, at: new Date().toISOString(), project: window.currentDriveFileName || '' }, p));
        return { ok: true, n: p.items.length, counts: p.counts };
    };

    // ── 🎛 앱 동작(action) — 폰 버튼이 고른 것을 **기존 함수**로 실행한다 ─────────
    window.TG_QA_ACTIONS = window.TG_QA_ACTIONS || {};
    /** 보관함 대기 항목을 고른 후보 프로젝트로 — PC 보관함 [📤 AI 후보로 전송] 과 같은 길. */
    /** 🔄 [2026-12-07 사용자 위임 "새로고침도 직접해"] 밖(tools/ask-app-ai.py --reload)에서 이 앱을 새로고침한다.
     *  배포한 새 코드로 앱 AI 를 다시 확인할 때 쓴다. ⚠️ 저장 안 한 변경이 있으면 **새로고침하지 않고** 그렇다고 답한다
     *  (`_hasUnsavedChangesNow`, js/04c — 시트 닫기·프로젝트 바꾸기와 같은 기준). 텔레그램이 아니라 PC 의 명령줄(via:'cli')에서만 받는다.
     *  답을 먼저 써야 하므로 실제 새로고침은 몇 초 뒤에. */
    window.TG_QA_ACTIONS.reload = async function (req) {
        if (req.via !== 'cli') return '⚠️ ' + T('새로고침은 PC 명령줄에서만 받습니다.', 'Reload is accepted only from the PC command line.');
        // 🔁 [2026-12-15 사용자 요청 "새로고침이 안 되는 원인 고쳐줘"] 예전엔 4초 기다리는 사이 변경이 하나라도 생기면 그만두고 **앱 대화창에만** 적었다 —
        //    요청한 쪽엔 "4초 뒤 새로고침합니다" 만 가서 된 줄 알았다(작업 중인 탭에서 3번 다 실패). → 그만두지 않고 저장되기를 기다렸다가 하고,
        //    실제로 됐는지(새 페이지가 떴는지)·못 했으면 왜인지를 answers/<id>__reload.json 으로 알린다.
        if (_reloading) return '⚠️ ' + T('이미 새로고침을 기다리고 있습니다.', 'A reload is already pending.');
        _reloading = true;
        var R = C.reload, first = reloadHold(), t0 = Date.now(), last = first;
        var stop = function (why) {
            _reloading = false; window._reloadVerifiedClean = false;
            try { sessionStorage.removeItem('gantt_reload_report'); sessionStorage.removeItem('gantt_reload_reopen'); } catch (e) { /* 없음 */ }
            note('⚠️ ' + why); issue('reload_failed', { id: req.id, why: why }); reloadResult(req.id, false, why);
        };
        var go = function (retry) {
            window._reloadVerifiedClean = true;      // 이탈 확인창을 건너뛴다(뜨면 페이지가 멈춘다) — 아래 beforeunload
            // 🗂 [2026-12-07 실측] 앱 탭이 둘이면 이 요청은 한 탭만 받고, 남은 옛 탭이 그 뒤 질문을 계속 옛 코드로 답했다 —
            //    같은 브라우저의 다른 앱 탭에도 알린다(그 탭도 저장 안 한 변경이 없을 때만 따른다).
            if (!window._qaBotTab && !retry) { try { new BroadcastChannel('gantt_tgqa_reload').postMessage({ from: TAB_ID, at: Date.now() }); } catch (e) {} }
            // 📂 열려 있던 프로젝트(시트들)를 새로고침 뒤 다시 연다 — 안 하면 '프로젝트 불러오기' 창만 뜬 빈 앱이 된다(실측).
            rememberOpenSheets();
            try { sessionStorage.setItem('gantt_reload_report', JSON.stringify({ id: req.id, from: TAB_ID, at: Date.now(), waited: Date.now() - t0 })); } catch (e) { /* 결과 알림만 못 한다 */ }
            // ⚠️ [2026-12-07 실측] GitHub Pages 가 html 을 max-age=600 으로 준다 — 그냥 reload() 는 10분 안엔 **캐시된 옛 html**
            //    (옛 ?v=)을 다시 써서 배포한 새 JS 가 안 들어왔다(새로고침 뒤 고친 답 4개가 그대로 틀림). 주소에 새 값을 붙여 html 부터 새로 받는다.
            try {
                var u = new URL(location.href);
                u.searchParams.set('r', String(Date.now()));
                if (retry) location.href = u.toString(); else location.replace(u.toString());
            } catch (e) { (window._appUserReload || function () { location.reload(); })(); }
            setTimeout(function () {   // 여기까지 살아 있으면 페이지가 안 바뀐 것
                if (!retry) { go(true); return; }
                stop(T('새로고침을 두 번 시도했지만 페이지가 바뀌지 않았습니다 — F5 를 눌러 주세요.', 'The page did not change after two reload attempts — press F5.'));
            }, R.stuckMs);
        };
        (function wait() {
            var why = reloadHold(); if (why) last = why;
            if (Date.now() - t0 < R.graceMs) { setTimeout(wait, 500); return; }
            if (!why) { go(false); return; }
            if (Date.now() - t0 > R.maxWaitMs) { stop(T(Math.round(R.maxWaitMs / 60000) + '분을 기다렸지만 새로고침하지 못했습니다 — ', 'Gave up waiting to reload — ') + last); return; }
            setTimeout(wait, R.stepMs);
        })();
        note('🔄 ' + T('명령줄 요청으로 새로고침합니다 — 입력이 멈추고 저장이 끝나면.', 'Reloading once input stops and changes are saved (command-line request).'));
        return '🔄 ' + (first ? first + T(' — 끝나면 새로고침합니다.', ' — will reload after that.') : T('곧 새로고침합니다.', 'Reloading shortly.'));
    };
    var _reloading = false;
    // 지금 새로고침하면 안 되는 이유(없으면 '') — 저장 안 한 변경 · 저장 중 · 사람이 방금 입력함
    function reloadHold() {
        if (window._hasUnsavedChangesNow && window._hasUnsavedChangesNow()) return T('저장 안 한 변경이 있습니다', 'Unsaved changes');
        // 다른 시트(멀티시트 배경)도 — js/09 beforeunload 와 같은 기준
        var bg = (window._sheets || []).filter(function (sh) {
            if (!sh || sh.key === window._activeSheetKey || !sh.snapshot) return false;
            return ((sh.snapshot.changeLogs || []).length) > (sh.snapshot.lastSavedLogCount || 0);
        })[0];
        if (bg) return T('다른 시트(' + (bg.fileName || '새 프로젝트') + ')에 저장 안 한 변경이 있습니다', 'Another sheet has unsaved changes');
        var as = window._autosaveState ? window._autosaveState() : null;
        if ((window._saveCriticalSections && window._saveCriticalSections.size) || (as && as.inFlight)) return T('저장하는 중입니다', 'Saving');
        if (as && Date.now() - as.lastInputAt < C.reload.idleMs && document.visibilityState === 'visible') return T('사람이 작업 중입니다', 'The user is working');
        return '';
    }
    async function reloadResult(id, ok, text) {
        if (!id) return;
        var _sv = (document.querySelector('script[src*="94-bom-placement.js"]') || {}).src || '';
        try { await window.nasAppFile.put(C.answersDir + '/' + String(id) + '__reload.json', { id: id, ok: ok, text: text, at: new Date().toISOString(), by: { tab: TAB_ID, loadedAt: LOADED_AT, page: location.search, js: (_sv.split('?v=')[1] || '') } }); }
        catch (e) { console.warn('[tgqa] 새로고침 결과를 남기지 못함', e && e.message); }
    }
    // 새로고침을 확인한 뒤엔 어떤 코드가 건 이탈 확인창도 띄우지 않는다(capture 라 먼저 불린다 · 이 파일의 새로고침일 때만)
    if (window.addEventListener) window.addEventListener('beforeunload', function (e) { if (window._reloadVerifiedClean && e.stopImmediatePropagation) e.stopImmediatePropagation(); }, true);
    // ✅ 새 페이지가 떴다 — 요청한 쪽에 알린다
    (function reportReload() {
        var rp = null; try { rp = JSON.parse(sessionStorage.getItem('gantt_reload_report') || 'null'); sessionStorage.removeItem('gantt_reload_report'); } catch (e) { rp = null; }
        if (!rp || !rp.id || Date.now() - (rp.at || 0) > 300000) return;
        var n = 0; (function wait() {
            if (ready() && document.readyState === 'complete') { reloadResult(rp.id, true, T('새로고침했습니다', 'Reloaded') + (rp.waited > 8000 ? T(' (저장·입력이 끝나기를 ' + Math.round(rp.waited / 1000) + '초 기다림)', ' (waited ' + Math.round(rp.waited / 1000) + 's)') : '')); return; }
            if (++n < 240) setTimeout(wait, 500);
        })();
    })();
    // 📂 명령줄 새로고침 뒤 — 적어 둔 프로젝트를 다시 연다(같은 탭 sessionStorage, 2분 안의 것만, 한 번만).
    (function reopenAfterReload() {
        var raw = null;
        try { raw = JSON.parse(sessionStorage.getItem('gantt_reload_reopen') || 'null'); sessionStorage.removeItem('gantt_reload_reopen'); } catch (e) { raw = null; }
        if (!raw || !raw.files || !raw.files.length || Date.now() - (raw.at || 0) > 120000) return;
        window._projectListAutoOpened = true;     // js/57 의 '프로젝트 불러오기' 자동 창을 띄우지 않는다
        var tries = 0;
        (function wait() {
            if (window.isDriveConnected && typeof window.executeLoadFile === 'function') {
                (async function () {
                    for (var i = 0; i < raw.files.length; i++) {
                        try { await window.executeLoadFile(raw.files[i].id, raw.files[i].name, true); }
                        catch (e) { console.warn('[tgqa] 새로고침 뒤 다시 열기 실패', raw.files[i].name, e && e.message); }
                    }
                    note('📂 ' + T('새로고침 전에 열려 있던 프로젝트를 다시 열었습니다: ', 'Reopened projects after reload: ') + raw.files.map(function (f) { return String(f.name || '').replace(/\.json$/i, ''); }).join(', '));
                })();
                return;
            }
            if (++tries < 120) setTimeout(wait, 500);
        })();
    })();

    /** 📂 명령줄에서 프로젝트 열기(tools/ask-app-ai.py --open "STELLAR32") — 색인에서 이름이 **하나만** 맞을 때만 연다.
     *  지금 프로젝트에 저장 안 한 변경이 있으면 열지 않는다(열기가 시트를 바꾼다). via:'cli' 만. */
    window.TG_QA_ACTIONS.open = async function (req) {
        if (req.via !== 'cli') return '⚠️ ' + T('프로젝트 열기는 PC 명령줄에서만 받습니다.', 'Open is accepted only from the PC command line.');
        if (window._hasUnsavedChangesNow && window._hasUnsavedChangesNow()) return '⚠️ ' + T('저장 안 한 변경이 있어 열지 않았습니다.', 'Unsaved changes — not opened.');
        var q = String(req.file || '').trim().toUpperCase();
        if (!q || !window._msLoadProjectIndex || typeof window.executeLoadFile !== 'function') return '⚠️ ' + T('열 프로젝트 이름이 없습니다.', 'No project name.');
        var idx = await window._msLoadProjectIndex();
        var m = (idx || []).filter(function (e) { return String((e.file_name || '') + ' ' + (e.model || '')).toUpperCase().indexOf(q) >= 0; });
        if (m.length !== 1) return '⚠️ ' + T('"' + req.file + '" 에 맞는 프로젝트가 ' + m.length + '개입니다 — ', '"' + req.file + '" matched ' + m.length + ' projects — ')
            + m.slice(0, 8).map(function (e) { return e.file_name; }).join(', ');
        await window.executeLoadFile(m[0].drive_file_id, m[0].file_name, true);
        return '📂 ' + T('열었습니다: ', 'Opened: ') + m[0].file_name;
    };

    window.TG_QA_ACTIONS.place = async function (req) {
        var TI = window.TaskInbox;
        if (!TI || typeof TI.load !== 'function') return '⚠️ ' + T('업무 보관함이 없습니다', 'Task Inbox is not loaded');
        var it = (TI.load() || []).filter(function (x) { return x && x.uid === req.uid; })[0];
        if (!it) return '⚠️ ' + T('그 메일은 보관함에 없습니다(이미 처리됐거나 지워졌습니다) — /배분 으로 목록을 다시 받아 주세요.',
                                 'That mail is no longer in the inbox (already handled or removed) — send /배분 again for a fresh list.');
        if (it.status !== '대기') return 'ℹ️ ' + T('이미 "' + it.status + '" 상태입니다 — 다시 배치하지 않았습니다.', 'Already "' + it.status + '" — not placed again.');
        var cands = ((it.matchedProject || {}).candidates || []);
        var want = req.cand && req.cand.id;
        var target = cands.filter(function (c) { return c && c.drive_file_id && c.drive_file_id === want; })[0];
        if (!target) return '⚠️ ' + T('고른 프로젝트가 지금 후보에 없습니다(후보가 바뀌었습니다) — PC 앱의 업무 보관함에서 배치해 주세요.',
                                     'The chosen project is not among the current candidates — place it from the app\'s Task Inbox.');
        if (window._ibRepairDatesFromMail) { try { window._ibRepairDatesFromMail(it); } catch (e) { /* 보수 실패는 아래 검사로 */ } }
        var t = it.task || {};
        if (String(t['시작일'] || '').indexOf('날짜확인필요') >= 0 || String(t['완료일'] || '').indexOf('날짜확인필요') >= 0) {
            return '⚠️ ' + T('시작일/완료일이 미확정(날짜확인필요)이라 폰에서는 배치하지 않습니다 — PC 메일 분석 화면에서 날짜를 확정해 주세요.',
                             'Start/end date is unconfirmed, so it is not placed from the phone — confirm the dates in the app first.');
        }
        if (typeof window._msAutoRegisterToProject !== 'function') return '⚠️ ' + T('배치 함수가 로드되지 않았습니다', 'placement function not loaded');
        var name = t['업무명'] || T('새 업무', 'task'), tname = candLabel(target) || target.file_name;
        var stamp = new Date().toISOString();
        TI.setStatus(req.uid, '전송 중', { type: '📱 텔레그램 배분', target: target.file_name, at: stamp });
        if (window.renderTaskInbox) { try { window.renderTaskInbox(); } catch (e) { /* 화면 없음 */ } }
        note('📱 ' + T('텔레그램에서 배분 지시: ', 'Placement chosen on Telegram: ') + '"' + name + '" → ' + tname);
        var result;
        try { result = await window._msAutoRegisterToProject(req.uid, it.task, target.drive_file_id, target.file_name, it.mailRaw, 0, !!it.alarmWorthy, { coalesce: false }); }
        catch (e) { result = { ok: false, reason: e.message }; }
        if (result && result.ok) {
            TI.setStatus(req.uid, '배치됨', { type: '📱 텔레그램 배분', target: target.file_name, at: new Date().toISOString() });
            if (window.renderTaskInbox) { try { window.renderTaskInbox(); } catch (e) { /* 화면 없음 */ } }
            return '✅ "' + name + '" → ' + tname + ' ' + T('배치 완료', 'placed') + (result.label ? ' (' + result.label + ')' : '');
        }
        TI.setStatus(req.uid, '대기', { type: '전송실패', reason: (result && result.reason) || '', at: new Date().toISOString() });
        if (window.renderTaskInbox) { try { window.renderTaskInbox(); } catch (e) { /* 화면 없음 */ } }
        issue('place_failed', { uid: req.uid, err: (result && result.reason) || '' });
        return '❌ ' + T('배치 실패: ', 'Placement failed: ') + ((result && result.reason) || T('알 수 없는 오류', 'unknown error'))
             + ' — ' + T('PC 앱 업무 보관함에서 다시 시도해 주세요.', 'retry from the app\'s Task Inbox.');
    };

    // ── 🙋 AI 문답 한 바퀴 — **사람이 지나는 입구**(sendGanttQaMessage) 그대로 ─────
    async function waitIdle() {
        var until = Date.now() + C.settleMaxMs;
        while (Date.now() < until) {
            var H = hist();
            var pend = H.length && H[H.length - 1] && H[H.length - 1].pending;
            if (!window._ganttQaSending && !pend) return true;
            await sleep(C.settleStepMs);
        }
        return false;
    }

    /** n 번째 이후 말풍선이 더 안 생기고 pending 도 없을 때까지. */
    async function settle(n) {
        var start = Date.now(), lastLen = -1, quietSince = Date.now();
        while (Date.now() - start < C.settleMaxMs) {
            var H = hist(), after = H.slice(n);
            var pend = window._ganttQaSending || after.some(function (m) { return m && m.pending; });
            if (H.length !== lastLen) { lastLen = H.length; quietSince = Date.now(); }
            var hasAi = after.some(function (m) { return m && m.role === 'ai' && !m.pending && !m.tgResult; });
            if (!pend && hasAi && Date.now() - quietSince >= C.settleQuietMs) return true;
            // 아무 답도 안 생긴 채 조용하면(질문이 삼켜졌다) 그만 기다린다
            if (!pend && !hasAi && Date.now() - quietSince >= C.settleQuietMs * 4) return false;
            await sleep(C.settleStepMs);
        }
        return false;
    }

    function htmlTableText(html) {
        try {
            var d = new DOMParser().parseFromString(html, 'text/html'), out = [];
            d.querySelectorAll('table').forEach(function (tb) {
                var rows = tb.querySelectorAll('tr'), n = 0;
                rows.forEach(function (tr) {
                    if (n >= 30) return;
                    var cells = [].map.call(tr.children, function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); }).filter(function (c) { return c; });
                    if (cells.length) { out.push((tr.querySelector('th') ? '▸ ' : '- ') + cells.join(' | ')); n++; }
                });
                if (rows.length > 30) out.push('… ' + T('외 ' + (rows.length - 30) + '줄(PC 앱 AI 문답창에 전부 있습니다)', (rows.length - 30) + ' more rows'));
            });
            return out.join('\n');
        } catch (e) { return ''; }
    }
    /** n 번째 이후의 답 말풍선을 텔레그램 메시지로. 칩 표는 `tgText`(마크다운) 를 쓴다.
     *  `tgSeparate` 말풍선(복사용 글 등)은 **따로 한 통**이 된다 — `messages` 순서대로 보낸다. */
    function collect(n) {
        var H = hist(), groups = [[]], needConfirm = false, rawOnly = false, count = 0, tables = [];
        for (var i = n; i < H.length; i++) {
            var m = H[i];
            if (!m || m.role !== 'ai' || m.pending || m.tgResult) continue;
            if (m.confirmButtonsId) needConfirm = true;
            var t = m.rawHtml ? String(m.tgText || '') : String(m.text || '');
            // [2026-12-11 실측] "131769 사용처 알려줘" — 행 클릭 칩 표는 tgText 가 없어 "PC 앱에서 볼 수 있습니다" 한 줄만 갔다. 표를 글로 옮긴다(앞 30줄)
            if (m.rawHtml && !t.trim()) { var tt = htmlTableText(String(m.text || '')); if (tt) tables.push(tt); }
            if (!t.trim()) { if (m.rawHtml) rawOnly = true; continue; }
            count++;
            if (m.tgSeparate) { groups.push([t]); groups.push([]); }
            else groups[groups.length - 1].push(t);
        }
        // 표만 있는 답이면 표를 글로 보낸다 — 글 답이 따로 있으면 같은 내용을 두 번 보내게 되니 '표가 더 있다' 안내만
        if (tables.length && !count) { groups[groups.length - 1].push(tables.join('\n\n')); count++; rawOnly = false; }
        var messages = groups.map(function (g) { return g.join('\n\n'); }).filter(function (s) { return s.trim(); });
        var text = messages.join('\n\n');
        if (text.length > C.maxAnswerChars) {
            text = text.slice(0, C.maxAnswerChars) + '\n…\n' + T('(길어서 잘랐습니다 — 전문은 PC 앱의 AI 문답창에 있습니다)',
                                                                   '(truncated — the full answer is in the app\'s AI Q&A window)');
            messages = [text];
        }
        if (needConfirm || rawOnly) {
            // [2026-12-07] 표만 그린 말풍선(결재함 칩 표 등)은 '확인 필요' 가 아니다 — 확인 단계로 오해했다.
            var warn = needConfirm
                ? '⚠️ ' + T('확인·선택이 필요한 단계입니다 — PC 앱의 AI 문답창에서 버튼을 눌러 주세요.',
                            'This step needs a confirmation/choice — press the button in the app\'s AI Q&A window.')
                : '📋 ' + T('표로 된 결과가 더 있습니다 — PC 앱의 AI 문답창에서 볼 수 있습니다.',
                            'There is also a table result — see the app\'s AI Q&A window.');
            text += (text ? '\n\n' : '') + warn;
            if (messages.length) messages[messages.length - 1] += '\n\n' + warn; else messages = [warn];
        }
        if (!text.trim()) { text = T('(답변이 비어 있습니다 — PC 앱의 AI 문답창을 확인해 주세요)', '(empty answer — check the app\'s AI Q&A window)'); messages = [text]; }
        return { text: text, messages: messages, needConfirm: needConfirm, count: count };
    }
    window._tgqaCollect = collect;

    window._tgqaAsk = async function (req) {
        if (typeof window.sendGanttQaMessage !== 'function') throw new Error('sendGanttQaMessage 미로드');
        var modal = document.getElementById('gantt-qa-modal');
        if ((!modal || modal.style.display === 'none') && window.openGanttQaModal) window.openGanttQaModal();
        var input = document.getElementById('gantt-qa-input');
        if (!input) throw new Error('gantt-qa-input 없음');
        if (!await waitIdle()) throw new Error(T('AI 문답이 다른 작업으로 바쁩니다', 'AI Q&A is busy'));
        note('📱 ' + T('텔레그램에서 온 질문입니다 — 답은 텔레그램으로도 보냅니다.', 'Question from Telegram — the answer also goes back to Telegram.')
             + (req.name ? ' (' + req.name + ')' : ''));
        var keep = input.value, n = hist().length;
        input.value = String(req.text || '');
        // 🔔 입구가 말풍선 대신 `alert()`/토스트로만 말하고 끝나는 길이 있다(실측: AI 키 없음 →
        //    alert 한 번, 말풍선 0개). 폰에는 그게 안 보이므로 **가로채서 답에 싣는다**.
        //    사람 화면엔 원래대로 토스트를 띄워 준다(alert 는 폰 질문 중엔 막는다 — 모달이 떠서
        //    앱이 멈추면 다음 요청까지 막힌다).
        var alerts = [], toasts = [], origAlert = window.alert, origToast = window.showToast;
        window.alert = function (m) { alerts.push(String(m == null ? '' : m)); };
        window.showToast = function (m, k) { toasts.push({ m: String(m == null ? '' : m), k: k }); if (origToast) { try { return origToast.apply(this, arguments); } catch (e) { /* 화면 없음 */ } } };
        window._tgqaRemote = true;   // 폰·명령줄 질문 — 화면을 바꾸는 명령(프로젝트 열기, js/126)은 안 한다
        try {
            await window.sendGanttQaMessage();
            await settle(n);
        } finally {
            window._tgqaRemote = false;
            window.alert = origAlert; window.showToast = origToast;
            // 사람이 치던 글을 되돌린다 — 우리가 넣은 질문이 남아 있거나 비었을 때만
            if (input.value === '' || input.value === String(req.text || '')) input.value = keep;
        }
        var ans = collect(n);
        var notes = alerts.slice();
        if (!ans.count) notes = notes.concat(toasts.filter(function (t) { return t.k === 'error' || t.k === 'warn' || t.k === 'warning' || !t.k; }).map(function (t) { return t.m; }));
        notes = notes.filter(function (s, i, a) { return s.trim() && a.indexOf(s) === i; }).slice(0, 4);
        if (notes.length) {
            var tail = notes.map(function (s) { return 'ℹ️ ' + T('앱 알림: ', 'App notice: ') + s; }).join('\n');
            ans.text = ans.count ? ans.text + '\n\n' + tail : tail;
            ans.messages = ans.count ? ans.messages.slice(0, -1).concat([ans.messages[ans.messages.length - 1] + '\n\n' + tail]) : [tail];
            ans.notices = notes;
            note(tail);
        }
        return ans;
    };

    // ── 📤 회신 — 텔레그램(기본) 또는 파일(reply:'file', 스크립트·다른 도구용) ──
    async function reply(req, ans) {
        if (typeof ans === 'string') ans = { text: ans, messages: [ans] };
        var text = ans.text, messages = (ans.messages && ans.messages.length) ? ans.messages : [text];
        if (req.reply === 'file') {
            var rel = C.answersDir + '/' + String(req.id) + '.json';
            // 🔎 [2026-12-07] 어느 탭·어느 판 코드가 답했는지 — 새로고침 뒤에도 옛 코드 답이 섞여 나와 원인을 못 가렸다
            var _sv = (document.querySelector('script[src*="40-qa-tool-router.js"]') || {}).src || '';
            await lim(window.nasAppFile.put(rel, { id: req.id, key: req.key, question: req.text, text: text, messages: messages, at: new Date().toISOString(),
                                               by: { tab: TAB_ID, page: location.origin + location.pathname + location.search, loadedAt: LOADED_AT, qaJs: (_sv.split('?v=')[1] || '') } }), NET_MS, '답 쓰기');
            note('📄 ' + T('답을 파일로 남겼습니다', 'Answer written to file') + ' (' + rel + ')');
            return { ok: true, file: rel };
        }
        var r = null, total = 0, chars = 0;
        for (var i = 0; i < messages.length; i++) {
            var msg = window._mdToTelegramText ? window._mdToTelegramText(messages[i]) : messages[i];
            chars += msg.length;
            r = await window._qaTelegramSendText(msg, req.chatId);
            if (!r || !r.ok) break;
            total += r.total || 1;
        }
        if (r && r.ok) {
            note('✅ ' + T('텔레그램으로 회신했습니다', 'Replied on Telegram') + ' (' + chars + T('자', ' chars') + (total > 1 ? ', ' + total + T('개 메시지', ' messages') : '') + ')');
        } else {
            note('⚠️ ' + T('텔레그램 회신 실패: ', 'Telegram reply failed: ') + ((r && r.errDesc) || ''), { error: true });
            issue('reply_failed', { id: req.id, err: (r && r.errDesc) || '' });
        }
        return r;
    }

    // ── 🧾 요청 하나 처리 — 읽고 → 지우고(선점) → 묻고 → 되보낸다 ───────────────
    window._tgqaProcess = async function (name) {
        var rel = C.dir + '/' + name, req;
        try { req = await lim(window.nasAppFile.get(rel, { json: true }), NET_MS, '요청 읽기'); }
        catch (e) { console.warn('[텔레그램AI] 요청 읽기 실패:', e.message); return { skipped: 'read' }; }
        if (!req || (!req.text && !req.action)) return { skipped: 'empty' };
        // 🔑 [2026-12-08 실측] 같은 계정의 다른 탭(AI 키가 없는 시험 탭)이 질문을 먼저 집어 "AI 키를 넣어 주세요" 로 끝냈다.
        //    AI 키가 없는 탭은 질문을 바로 집지 않고 keylessWaitSec 동안 키 있는 탭에 양보한다(그 뒤에도 남아 있으면 집는다 — 탭이 하나뿐일 때).
        // 🎯 [2026-12-09] 탭을 지정한 요청(tools/ask-app-ai.py --tab)은 그 탭만 — 1분 지나도 남아 있으면(그 탭이 닫힘) 아무 탭이나
        var ageS0 = (Date.now() - Date.parse(req.at || '')) / 1000;
        // 🤖 [2026-12-10] 디버깅 요청(ask-app-ai.py 기본 bot:true)은 디버깅 전용 탭(?qabot=1)만, 그 탭은 디버깅 요청만 — 사람 탭에 안 끼어든다(기다려도 넘기지 않는다)
        if (!!req.bot !== !!window._qaBotTab) return { skipped: req.bot ? 'bot-only' : 'human-only' };
        if (req.tab && req.tab !== TAB_ID && isFinite(ageS0) && ageS0 < 60) return { skipped: 'other-tab' };
        // 새로고침도 키 없는 탭(옛 시험 탭)이 먼저 집어 정작 쓰는 탭이 안 바뀌었다 — 질문과 같이 양보
        if ((req.text && !req.action || req.action === 'reload') && !req.tab && typeof window.getActiveAiKey === 'function') {
            var hasKey = false; try { hasKey = !!window.getActiveAiKey(); } catch (e) { hasKey = false; }
            var waitSec = C.keylessWaitSec == null ? 45 : C.keylessWaitSec;
            var ageSec = (Date.now() - Date.parse(req.at || '')) / 1000;
            if (!hasKey && isFinite(ageSec) && ageSec < waitSec) return { skipped: 'keyless-yield' };
        }
        try { await lim(window.nasAppFile.del(rel), NET_MS, '요청 선점'); }
        catch (e) { console.warn('[텔레그램AI] 선점(삭제) 실패 — 답하지 않습니다:', e.message); return { skipped: 'claim' }; }
        var ageMin = (Date.now() - Date.parse(req.at || '')) / 60000;
        if (isFinite(ageMin) && ageMin > C.maxAgeMin) {
            await reply(req, '⏰ ' + T('질문이 ' + Math.round(ageMin / 60) + '시간 전 것이라 처리하지 않았습니다 — 다시 보내 주세요.',
                                        'That question is ' + Math.round(ageMin / 60) + 'h old, so it was not processed — please send it again.'));
            return { skipped: 'expired' };
        }
        var ans;
        if (req.action) {
            // 🎛 폰 버튼이 고른 동작 — 레지스트리에 있는 것만, 결과 한 줄을 되보낸다
            var fn = window.TG_QA_ACTIONS && window.TG_QA_ACTIONS[req.action];
            if (typeof fn !== 'function') {
                ans = { text: '⚠️ ' + T('앱이 모르는 동작입니다: ', 'Unknown action: ') + req.action, count: 0 };
            } else {
                try { ans = { text: String(await fn(req)), count: 1 }; }
                catch (e) { issue('action_failed', { id: req.id, action: req.action, err: e.message }); ans = { text: '⚠️ ' + T('동작 실패: ', 'Action failed: ') + e.message, count: 0 }; }
            }
            if (req.action === 'place') { try { await window._tgqaWritePending(req.key); } catch (e) { /* 다음 신호 때 */ } }
        } else {
            try { ans = await window._tgqaAsk(req); }
            catch (e) {
                issue('ask_failed', { id: req.id, err: e.message });
                ans = { text: '⚠️ ' + T('앱에서 질문을 처리하지 못했습니다: ', 'The app could not process the question: ') + e.message, count: 0 };
            }
        }
        var r = await reply(req, ans);
        return { ok: !!(r && r.ok), answer: ans, req: req };
    };

    // ── ⏱ 바퀴 — 내 key 의 요청만, 이름순으로 하나씩 ───────────────────────────
    var _busy = false, _seen = {};
    window._tgqaPollTick = async function () {
        if (_busy || isOff() || !ready()) return { skipped: _busy ? 'busy' : (isOff() ? 'off' : 'no-storage') };
        var key = await ensureKey();
        if (!key) return { skipped: 'no-key' };
        _busy = true;
        var done = [];
        try {
            try { await lim(heartbeat(key), NET_MS, '신호'); } catch (eH) { console.warn('[텔레그램AI]', eH.message); }
            var items = await lim(window.nasAppFile.list(C.dir), NET_MS, '목록');
            var mine = (items || []).map(function (it) { return { name: it && it.name, p: parseName(it && it.name) }; })
                .filter(function (x) { return x.p && x.p.key === key && !_seen[x.name]; })
                .sort(function (a, b) { return a.name < b.name ? -1 : 1; });
            for (var i = 0; i < mine.length; i++) {
                _seen[mine[i].name] = 1;
                var pr = await window._tgqaProcess(mine[i].name);
                // 🐛 [2026-12-16 실측] 잠깐 양보한 요청까지 '본 것' 으로 적어 두어, AI 키 없는 탭 하나만 열려 있으면 질문이 영영 남았다 → 양보·읽기 실패는 다음 바퀴에 다시 본다
                if (pr && /^(keyless-yield|other-tab|read)$/.test(pr.skipped || '')) delete _seen[mine[i].name];
                done.push(pr);
            }
        } catch (e) {
            console.warn('[텔레그램AI] 바퀴 건너뜀:', e.message);
        } finally {
            _busy = false;
        }
        return { key: key, done: done };
    };

    var _timer = null;
    window._tgqaStart = function () {
        if (_timer) return;
        _timer = setInterval(function () { window._tgqaPollTick(); }, C.pollMs);
    };
    window._tgqaStop = function () { if (_timer) { clearInterval(_timer); _timer = null; } };

    if (typeof setTimeout === 'function' && !window._tgqaNoAutoStart) {
        setTimeout(function () { window._tgqaStart(); window._tgqaPollTick(); }, C.bootDelayMs);
    }

    // 🧹 저장소 의사(js/34)에 킬스위치 키를 알린다 — 새 localStorage 키는 레지스트리에 적는 규칙
    try {
        if (window.STORAGE_REGISTRY && !window.STORAGE_REGISTRY.some(function (r) { return r.key === C.offKey; })) {
            window.STORAGE_REGISTRY.push({ key: C.offKey, label: '텔레그램 AI 다리 끄기 스위치', labelEn: 'Telegram AI bridge kill switch', cls: 'setting', strategy: { type: 'keep' } });
        }
    } catch (e) { /* 레지스트리 없음 */ }
})();

// 🤖 [2026-12-10 사용자 지적 "여전히 내 작업 공간으로 개입"] 디버깅 전용 탭(?qabot=1)은 질문에 답하기만 한다 —
//    메일 자동수집(백엔드가 메일 서버에 붙는다)·결재 가져오기(그룹웨어 크롬 창을 띄운다) 같은 배경 작업은 돌리지 않는다.
//    다른 배경 작업의 끄기 스위치는 그 탭이 사는 브라우저(Claude 앱 창 — 사람 Chrome 과 저장 공간이 따로)에 켠다.
(function () {
    if (!window._qaBotTab) return;
    window.QA_BOT_QUIET = window.QA_BOT_QUIET || ['_autoMailFetchTick', 'approvalIntakeRun', '_ibAutoPlaceSweep', '_mbOffloadSweep', '_mbOffloadAllProjects'];
    function quiet() {
        window.QA_BOT_QUIET.forEach(function (n) {
            if (typeof window[n] === 'function' && !window[n]._qaBotQuiet) {
                var f = function () { console.log('[🤖 디버깅 탭] 배경 작업 건너뜀:', n); return Promise.resolve(null); };
                f._qaBotQuiet = true; window[n] = f;
            }
        });
    }
    quiet(); setTimeout(quiet, 3000); setTimeout(quiet, 15000);
})();
