/* ════════════════════════════════════════════════════════════════════
   Phase 10 — SAP·구매오더·AI 문답 이슈 수집기 (2026-09-21)
   설계: docs/phase10-issue-learning-design.md

   하는 일
   1) window.fetch 래퍼 — 로컬 백엔드(127.0.0.1:5000)의 /sap-*, /po-* 호출만 골라, 요청 상관 id(_rid
      쿼리 파라미터 — 커스텀 헤더는 백엔드 CORS Allow-Headers가 Content-Type뿐이라 쓰면 구버전 백엔드가 깨짐)를
      붙이고, "백엔드가 못 보는 실패"(네트워크 오류/타임아웃, JSON이 아닌 응답=구버전·꺼진 백엔드)만 기록한다.
      백엔드가 본 실패/느림/레이아웃 미적용은 백엔드가 issue_events.jsonl에 직접 기록한다.
   2) 사용자 반응 — 👎(기존 피드백 래핑), 🚩 신고(신규), 재질문, 전역 인터럽트.
   3) localStorage 아웃박스 + 백엔드 우편함(/issue-drain)을 합쳐 Drive `Backups/SAP_Issues/`의
      사용자·월별 샤드(issues_<이름>_<YYYYMM>.json)에 올린다(이벤트 id로 중복 제거).

   원칙: 수집 코드는 본 기능을 절대 방해하지 않는다 — 전 구간 try/catch, 래퍼는 원래 fetch 결과를
   그대로 돌려준다. 즉시 끄기: localStorage.setItem('gantt_issue_collect_off','1')
   ════════════════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    var OFF_KEY = 'gantt_issue_collect_off';
    var OUTBOX_KEY = 'gantt_issue_outbox_v1';
    var OUTBOX_MAX = 300;
    var FLUSH_DELAY_MS = 30000;
    var FLUSH_INTERVAL_MS = 10 * 60 * 1000;
    // ⚡ [2026-11-30] 자동 올리기는 이 간격보다 자주 안 한다 — 올릴 때마다 그달 기록 파일 전체(실측 1.4MB, 3,000건)를
    //    받아 합치고 통째로 다시 쓰는데, 이벤트마다 30초 뒤 예약 + 창을 숨길 때마다 올려서 시작 측정(js/85) 22분에 15번(≈20MB) 썼다.
    //    기록은 아웃박스(localStorage)·백엔드 우편함에 남아 있으니 늦춰도 잃지 않는다. 사람이 🚩 신고한 건(force)·
    //    아웃박스가 많이 찬 경우(OUTBOX_MAX 의 2/3)는 기다리지 않는다.
    var FLUSH_MIN_GAP_MS = 5 * 60 * 1000;
    var _lastFlushAt = 0;
    var SHARD_MAX_EVENTS = 3000;
    var API = 'http://127.0.0.1:5000';
    var SAP_URL_RE = /^https?:\/\/(127\.0\.0\.1|localhost):5000\/(sap|po)-/;

    function off() { try { return localStorage.getItem(OFF_KEY) === '1'; } catch (e) { return false; } }

    // ── 마스킹 (백엔드 _issue_mask와 동일 규칙) ────────────────────────
    window._issueMask = function (text, limit) {
        try {
            var t = String(text == null ? '' : text);
            t = t.replace(/\b\d{3}-\d{2}-\d{5}\b/g, '#biz');   // 하이픈 형태만 — 하이픈 없는 10자리(COM 오류코드 등)는 아래 5자리↑ 규칙이 '#'로 처리
            t = t.replace(/\d{5,}/g, '#');
            t = t.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '#mail');
            t = t.replace(/([A-Za-z]:[\\/]Users[\\/])[^\\/\s"']+/gi, '$1<user>');
            return t.slice(0, limit || 400);
        } catch (e) { return ''; }
    };
    window._issueNorm = function (text) {
        var t = window._issueMask(text, 300);
        t = t.replace(/"[^"]*"/g, '"?"').replace(/'[^']*'/g, "'?'");
        return t.replace(/\s+/g, ' ').trim().slice(0, 120);
    };

    // ── 사용자/환경 ────────────────────────────────────────────────────
    function userName() {
        // getActiveUserName()은 미로그인 시 prompt()를 띄우므로 쓰지 않는다.
        var n = window.currentUserName;
        if (n && n !== '비로그인 (로컬)' && n !== '익명 사용자') return String(n);
        try { var l = localStorage.getItem('gantt_local_user'); if (l) return l + ' (PC)'; } catch (e) { /* ignore */ }
        return '익명';
    }
    function safeUser(name) { return String(name || '익명').replace(/\s*\(PC\)\s*$/, '').replace(/[^0-9A-Za-z가-힣_\-]/g, '_').slice(0, 30) || '익명'; }
    function pageVersion() {
        try {
            var el = document.querySelector('script[src*="30-issue-collector"]');
            var m = el && /[?&]v=([^&]+)/.exec(el.getAttribute('src') || '');
            return m ? m[1] : '';
        } catch (e) { return ''; }
    }
    function newId() { return 'ev_' + Date.now().toString(16) + '_' + Math.random().toString(16).slice(2, 6); }
    // 💡 [2026-10-28, 사용자 요청] 수동 버그 기록의 "자동 분류"용 — 지금 보고 있는 탭을 사람이 고르지
    //    않아도 자동으로 붙인다. js/23 switchTab()이 남기는 DOM class(가장 정확, 숨은 모달 탭 포함)를
    //    우선 보고, 없으면 같은 곳이 남기는 localStorage로 대체.
    function currentTab() {
        try {
            var el = document.querySelector('.tab-panel.active');
            if (el && el.id) return el.id.replace(/^tab-/, '');
            return localStorage.getItem('gantt_active_tab') || '';
        } catch (e) { return ''; }
    }
    function getToken() {
        try {
            var tokenObj = window.gapi && gapi.client && gapi.client.getToken && gapi.client.getToken();
            return (tokenObj ? tokenObj.access_token : null) || window.googleAccessToken || null;
        } catch (e) { return null; }
    }

    // ── 아웃박스 ───────────────────────────────────────────────────────
    // 'AI 문답이 못 했다/엉뚱했다' 신호(데이터) — 매일 점검(docs/issue-inbox.md)이 사람 기록과 함께 본다.
    var AI_FAIL_KINDS = { sap_unsupported: 1, sap_needs_arg: 1, chain_unsupported: 1, qa_tool_fail: 1, reask: 1, user_thumbs_down: 1, route_wrong: 1, reroute: 1 };
    var AI_FAIL_CHAT_MSGS = 6;              // 그 질문 앞뒤 몇 개만(자동 신호는 수가 많다)
    var AI_FAIL_CHAT_REFRESH_MS = 8000;     // 답변이 붙을 시간 — 업로드(FLUSH_DELAY_MS 30초)보다 짧게
    function readOutbox() { try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]') || []; } catch (e) { return []; } }
    function writeOutbox(arr) {
        var a = arr.slice(-OUTBOX_MAX);
        try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(a)); return; } catch (e) { /* 용량 초과 — 아래에서 대화부터 덜어낸다 */ }
        // 💬 [2026-12-04] 대화(chat)를 실은 뒤로 한 건이 수 KB 다 — 저장 공간이 차면 새 기록까지 통째로 잃는다.
        //    오래된 것부터 대화만 떼어 다시 시도한다(사람이 남긴 메모·질문은 남는다).
        try {
            for (var i = 0; i < a.length; i++) {
                if (a[i] && a[i].chat) { a[i].chat = undefined; a[i].chatDropped = 1; }
                if (i % 20 === 19 || i === a.length - 1) {
                    try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(a)); return; } catch (e2) { /* 더 덜어낸다 */ }
                }
            }
        } catch (e3) { /* 그래도 안 되면 포기 — 예전과 같다 */ }
    }

    var _flushTimer = null;
    var _flushForce = false;   // 사람이 신고한 예약이 뒤 예약에 덮여 늦어지지 않게 — 한 번 force 면 그 예약이 끝날 때까지 force
    function scheduleFlush(delay, force) {
        if (force) _flushForce = true;
        clearTimeout(_flushTimer);
        _flushTimer = setTimeout(function () { _flushTimer = null; var f = _flushForce; _flushForce = false; flush(f); }, delay || FLUSH_DELAY_MS);
    }

    /** 이벤트 기록 진입점. 기본 필드를 채우고 마스킹한 뒤 아웃박스에 쌓는다. */
    window._issueLog = function (evt) {
        try {
            if (off()) return null;
            var e = evt || {};
            e.id = e.id || newId();
            e.v = 1;
            e.ts = e.ts || new Date().toISOString();
            e.user = e.user || userName();
            e.env = Object.assign({ page: pageVersion() }, e.env || {});
            if (e.result) {
                if (e.result.errorRaw != null) e.result.errorRaw = window._issueMask(e.result.errorRaw);
                if (e.result.errorNorm == null && e.result.errorRaw != null) e.result.errorNorm = window._issueNorm(e.result.errorRaw);
            }
            if (e.user_note) e.user_note = window._issueMask(e.user_note, 200);
            if (e.question) e.question = window._issueMask(e.question, 200);   // qa_tool_fail 은 마스킹 없이 오던 칸
            // 💬 [2026-12-04 사용자 요청 "AI 문답에서 해봤는데 안 되거나 엉뚱하면 기록이 남아서 기능 구현·버그 수정"]
            //    'AI 가 못 했다' 신호에는 그때의 대화를 짧게 싣는다(질문 160자만으론 무엇을 원했고 AI 가 뭐라 했는지
            //    모른다). 기록 순간엔 답변이 아직 없을 수 있어 몇 초 뒤 아직 안 올라갔으면 대화를 다시 찍는다.
            var autoChat = AI_FAIL_KINDS[e.kind] && !e.chat;
            if (autoChat) e.chat = window._issueChatSnapshot({ maxMsgs: AI_FAIL_CHAT_MSGS });
            var ob = readOutbox(); ob.push(e); writeOutbox(ob);
            if (autoChat) {
                setTimeout(function () {
                    try {
                        var o = readOutbox(), hit = false;
                        for (var k = 0; k < o.length; k++) if (o[k].id === e.id) { o[k].chat = window._issueChatSnapshot({ maxMsgs: AI_FAIL_CHAT_MSGS }); hit = true; }
                        if (hit) writeOutbox(o);
                    } catch (er) { /* ignore */ }
                }, AI_FAIL_CHAT_REFRESH_MS);
            }
            scheduleFlush();
            return e.id;
        } catch (err) { return null; }
    };

    // ── ① fetch 래퍼 ──────────────────────────────────────────────────
    window._issueRecentSap = window._issueRecentSap || [];   // {rid, route, ts} — 🚩 신고가 최근 SAP 호출을 자동 첨부
    var _origFetch = window.fetch ? window.fetch.bind(window) : null;
    window._issueRawFetch = _origFetch;                        // 테스트에서 Drive/백엔드 모킹용 이음새
    function _raw() { return window._issueRawFetch || _origFetch; }
    if (_origFetch && !window._issueFetchWrapped) {
        window._issueFetchWrapped = true;
        window.fetch = function (input, init) {
            var url = (typeof input === 'string') ? input : '';
            if (!url || off() || !SAP_URL_RE.test(url)) return _raw()(input, init);
            var rid, t0, route;
            try {
                rid = 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
                t0 = Date.now();
                route = url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
                var ring = window._issueRecentSap; ring.push({ rid: rid, route: route, ts: t0 });
                if (ring.length > 20) ring.shift();
                url = url + (url.indexOf('?') >= 0 ? '&' : '?') + '_rid=' + rid;
            } catch (e) { return _raw()(input, init); }
            var p = _raw()(url, init);
            return p.then(function (res) {
                try {
                    var ct = (res.headers && res.headers.get('content-type')) || '';
                    if (ct.indexOf('json') < 0) {
                        // HTML 등 — 이 라우트가 없는 구버전 백엔드이거나 백엔드 앞단 오류. 백엔드 훅이 없는 버전은 스스로 못 남긴다.
                        window._issueLog({ domain: route.indexOf('/po-') === 0 ? 'po' : 'sap', kind: 'fe_stale_backend', rid: rid, route: route,
                            result: { ok: false, http: res.status, durMs: Date.now() - t0, errorRaw: 'JSON 아닌 응답(' + (ct || 'content-type 없음') + ') — 구버전/이상 백엔드 의심' } });
                    }
                } catch (e) { /* 수집 실패는 무시 */ }
                return res;
            }, function (err) {
                try {
                    var aborted = err && (err.name === 'AbortError' || /abort|timeout/i.test(String(err.message || '')));
                    window._issueLog({ domain: route.indexOf('/po-') === 0 ? 'po' : 'sap', kind: 'fe_network_fail', rid: rid, route: route,
                        result: { ok: false, http: 0, durMs: Date.now() - t0, errorRaw: aborted ? 'AbortError(타임아웃)' : String((err && err.message) || err) } });
                } catch (e) { /* ignore */ }
                throw err;
            });
        };
    }

    // ── ③ Drive 업로드 ─────────────────────────────────────────────────
    var _folderPromise = null;
    function getIssueFolder(token) {
        if (_folderPromise) return _folderPromise;
        _folderPromise = (async function () {
            var backupsId = await window.getOrCreateBackupFolder(token);
            var q = "mimeType='application/vnd.google-apps.folder' and name='SAP_Issues' and trashed=false and '" + backupsId + "' in parents";
            var res = await _raw()('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id)', { headers: { Authorization: 'Bearer ' + token } });
            var data = await res.json();
            if (data.files && data.files.length) return data.files[0].id;
            var cr = await _raw()('https://www.googleapis.com/drive/v3/files?supportsAllDrives=true', {
                method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: 'SAP_Issues', mimeType: 'application/vnd.google-apps.folder', parents: [backupsId] })
            });
            var created = await cr.json();
            if (!created.id) throw new Error('SAP_Issues 폴더 생성 실패');
            return created.id;
        })();
        _folderPromise.catch(function () { _folderPromise = null; }); // 실패하면 다음 기회에 재시도
        return _folderPromise;
    }
    window._issueGetFolder = getIssueFolder;

    async function uploadShard(token, folderId, ym, events) {
        var fname = 'issues_' + safeUser(events[0].user) + '_' + ym + '.json';
        var q = "name='" + fname + "' and trashed=false and '" + folderId + "' in parents";
        var lr = await _raw()('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent(q) + '&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id)', { headers: { Authorization: 'Bearer ' + token } });
        var ld = await lr.json();
        var fileId = ld.files && ld.files.length ? ld.files[0].id : null;
        var existing = [];
        if (fileId) {
            var gr = await _raw()('https://www.googleapis.com/drive/v3/files/' + fileId + '?alt=media&supportsAllDrives=true', { headers: { Authorization: 'Bearer ' + token } });
            if (gr.ok) { try { existing = await gr.json(); } catch (e) { existing = []; } }
            if (!Array.isArray(existing)) existing = [];
        }
        var seen = {}; existing.forEach(function (e) { if (e && e.id) seen[e.id] = 1; });
        var merged = existing.concat(events.filter(function (e) { return e && e.id && !seen[e.id]; }));
        if (merged.length > SHARD_MAX_EVENTS) merged = merged.slice(-SHARD_MAX_EVENTS);
        var payload = JSON.stringify(merged);
        var r;
        if (fileId) {
            r = await _raw()('https://www.googleapis.com/upload/drive/v3/files/' + fileId + '?uploadType=media&supportsAllDrives=true', {
                method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: payload });
        } else {
            var boundary = 'issue' + Date.now();
            var body = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
                JSON.stringify({ name: fname, parents: [folderId], mimeType: 'application/json' }) +
                '\r\n--' + boundary + '\r\nContent-Type: application/json\r\n\r\n' + payload + '\r\n--' + boundary + '--';
            r = await _raw()('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true', {
                method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'multipart/related; boundary=' + boundary }, body: body });
        }
        if (!r.ok) throw new Error('샤드 업로드 실패 HTTP ' + r.status);
    }

    var _flushing = false;
    async function flush(force) {
        if (_flushing || off()) return;
        if (force !== true && Date.now() - _lastFlushAt < FLUSH_MIN_GAP_MS && readOutbox().length < Math.floor(OUTBOX_MAX * 2 / 3)) {
            // 너무 이르다 — 간격이 찰 때 한 번 하도록 다시 예약만(이미 더 이른 예약이 있으면 그대로 둔다)
            if (!_flushTimer) scheduleFlush(FLUSH_MIN_GAP_MS - (Date.now() - _lastFlushAt) + 1000);
            return;
        }
        _flushing = true;
        _lastFlushAt = Date.now();
        try {
            var token = getToken();
            if (!token) return;                       // 로그인 전 — 아웃박스에 보관, 다음 기회에
            var drained = null;
            try {                                     // 백엔드 우편함(없거나 구버전이면 조용히 건너뜀)
                var dr = await _raw()(API + '/issue-drain?max=200');
                if (dr.ok && (dr.headers.get('content-type') || '').indexOf('json') >= 0) drained = await dr.json();
            } catch (e) { /* 백엔드 꺼짐 */ }
            var backendEvents = (drained && drained.ok && drained.events) || [];
            var outbox = readOutbox();
            var all = backendEvents.concat(outbox);
            if (!all.length) return;
            var me = userName();
            all.forEach(function (e) { if (!e.user) e.user = me; });
            var byMonth = {};
            all.forEach(function (e) { var ym = String(e.ts || '').slice(0, 7).replace('-', '') || 'unknown'; (byMonth[ym] = byMonth[ym] || []).push(e); });
            var folderId = await getIssueFolder(token);
            var months = Object.keys(byMonth);
            for (var i = 0; i < months.length; i++) await uploadShard(token, folderId, months[i], byMonth[months[i]]);
            // 전부 성공한 뒤에만 정리 — 실패하면 아웃박스/우편함이 그대로 남아 다음에 재전송(id로 중복 제거)
            var sent = {}; outbox.forEach(function (e) { sent[e.id] = 1; });
            writeOutbox(readOutbox().filter(function (e) { return !sent[e.id]; }));
            if (drained && drained.ok && backendEvents.length) {
                try { await _raw()(API + '/issue-ack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cursor: drained.next }) }); } catch (e) { /* 다음에 재전송 */ }
            }
            console.log('[이슈 수집] Drive 업로드 완료:', all.length + '건');
        } catch (e) {
            console.warn('[이슈 수집] 업로드 실패(무시, 다음에 재시도):', e);
        } finally { _flushing = false; }
    }
    window._issueFlushNow = function () { return flush(true); };
    window._issueStatus = function () {
        return { off: off(), outbox: readOutbox().length, hasToken: !!getToken(), recentSap: (window._issueRecentSap || []).length };
    };

    // ── ② 사용자 반응 ──────────────────────────────────────────────────
    function questionOf(uid) {
        try {
            var h = window._ganttQaHistory || [];
            var i = -1;
            for (var k = 0; k < h.length; k++) { if (h[k].uid === uid) { i = k; break; } }
            if (i < 0) return '';
            if (h[i].question) return h[i].question;
            for (var j = i - 1; j >= 0; j--) { if (h[j].role === 'user') return h[j].text || ''; }
        } catch (e) { /* ignore */ }
        return '';
    }
    function recentRids(minutes) {
        var cut = Date.now() - (minutes || 10) * 60000;
        return (window._issueRecentSap || []).filter(function (x) { return x.ts >= cut; }).map(function (x) { return x.rid; });
    }
    var LEARN_KINDS = { sap_feature_request: 1, feature_request: 1, chain_unsupported: 1, route_wrong: 1, sap_unsupported: 1, reroute: 1 };   // Phase 11 — 리포트의 "SAP 학습 적립"이 다루는 종류
    function msgOf(uid) {
        try { var h = window._ganttQaHistory || []; for (var k = 0; k < h.length; k++) { if (h[k].uid === uid) return h[k]; } } catch (e) { /* ignore */ }
        return null;
    }
    /** AI 문답 반응 이벤트. 질문은 마스킹한 앞 160자. 사람이 🚩 로 남긴 것만 x.chat(대화 전체, _issueChatSnapshot)을 싣는다 — 2026-12-04 사용자 결정. */
    window._issueLogQa = function (kind, extra) {
        try {
            var x = extra || {};
            var rids = recentRids(10);
            var q = x.question != null ? x.question : (x.uid ? questionOf(x.uid) : '');
            var params = { q: window._issueMask(q, 160), qLen: String(q || '').length, rids: rids, activeDraft: x.activeDraft || undefined };
            if (x.cat) params.cat = x.cat;
            var msg = x.uid ? msgOf(x.uid) : null;
            if (msg && msg.route) params.routeCls = msg.route.cls;
            if (LEARN_KINDS[kind]) {   // 같은 종류의 요청끼리 묶고(sig) 기존 SAP 기능과의 유사도(caps)를 남긴다 — 학습 적립용
                params.sig = window._qaIntentSig ? window._qaIntentSig(params.q) : '';
                var _capFn = (kind === 'feature_request') ? window._qaMatchAppCapabilities : window._qaMatchCapabilities;   // SAP 외 요청은 앱 기능 카탈로그와 비교
                params.caps = _capFn ? _capFn(q).slice(0, 3) : [];
                if ((kind === 'feature_request' || kind === 'sap_feature_request') && window._qaSigFor) params.sig = window._qaSigFor(params.q, params.caps);   // 사람 이름·자재번호에 흔들리지 않는 시그니처
            }
            return window._issueLog({
                domain: (kind === 'sap_feature_request' || rids.length) ? 'sap' : 'qa', kind: kind, rid: rids.length ? rids[rids.length - 1] : '', route: '',
                params: params, user_note: x.note || undefined, chat: x.chat || undefined
            });
        } catch (e) { return null; }
    };

    // 💡 [2026-10-28 신규, 사용자 요청] "SAP/AI 답변에 한정되지 않는" 독립형 버그 기록. _issueLogQa와
    //    달리 uid(특정 답변)가 전혀 필요 없다 — 지금 이 순간 겪고 있는 문제를 자유 텍스트로 즉시 남긴다.
    //    "자동 분류"는 새 로직을 만들지 않고 기존 결정론 군집(_issueCluster의 sigOf)을 그대로 태운다:
    //    ① note를 result.errorRaw로 넣으면 _issueLog가 항상 하던 마스킹+정규화(errorNorm)가 그대로
    //       적용돼 "비슷한 문구"끼리 자동으로 같은 시그니처로 묶이고, ② route에 "tab:<현재 탭>"을 넣어
    //       "같은 화면에서 난 문제"끼리도 함께 묶인다 — 둘 다 신고 때 사람이 고를 필요가 없다.
    // 💬 [2026-12-04 사용자 결정 "채팅창 정보가 모두 기록되어야"] 사람이 🐛/🚩 로 남기는 기록에는 AI 문답
    //    대화(질문 **과 답변**)를 같이 싣는다. 예전엔 "답변 본문은 저장하지 않음(사내 기밀 정책 미확정)" 이라
    //    한 줄 메모만 남아, 나중에 "일일보고 정리 못함" 이 무엇을 시켰고 AI 가 뭐라고 했는지 알 수 없었다.
    //    사람이 [기록]을 누른 건 대화 전체(maxMsgs), 'AI 가 못 했다' 자동 신호(AI_FAIL_KINDS)는 앞뒤 몇 개만
    //    (opts.maxMsgs·글자 상한 autoCharsPerMsg — 자동 신호는 수가 많아 월 샤드가 커지지 않게).
    //    숫자 5자리↑·이메일은 _issueMask 로 가린다(팀 공용 NAS 폴더라서 — 다른 기록과 같은 규칙).
    //    상한은 데이터(ISSUE_CHAT_POLICY) — 월 샤드 파일이 통째로 올라가므로 무한정 싣지 않는다.
    window.ISSUE_CHAT_POLICY = window.ISSUE_CHAT_POLICY || { maxMsgs: 40, maxCharsPerMsg: 3000, maxTotalChars: 60000, autoCharsPerMsg: 1200 };
    function htmlToText(html) {
        try {   // DOMParser 는 스크립트·onerror 를 실행하지 않는다(innerHTML 과 달리)
            // 표 칸·줄이 붙어 읽히지 않게(칩 표 답변이 많다) 칸은 ' | ', 줄·문단은 줄바꿈으로
            var src = String(html).replace(/<\/t[dh]>/gi, ' | </td>').replace(/<\/(tr|p|div|li|h\d)>|<br\s*\/?>/gi, '\n$&');
            var d = new DOMParser().parseFromString(src, 'text/html');
            return (d.body ? d.body.textContent : '') || '';
        } catch (e) { return ''; }
    }
    window._issueChatSnapshot = function (opts) {
        try {
            var P = window.ISSUE_CHAT_POLICY, h = window._ganttQaHistory || [], out = [], total = 0;
            var maxMsgs = (opts && opts.maxMsgs) || P.maxMsgs, perMsg = (opts && opts.maxMsgs) ? P.autoCharsPerMsg : P.maxCharsPerMsg;
            for (var i = h.length - 1; i >= 0 && out.length < maxMsgs; i--) {
                var m = h[i];
                if (!m || m.pending) continue;
                var t = m.text != null && String(m.text).trim() ? String(m.text) : (m.rawHtml ? htmlToText(m.rawHtml) : '');
                t = t.replace(/\n{3,}/g, '\n\n').trim();
                if (!t) continue;
                t = window._issueMask(t, perMsg);
                if (total + t.length > P.maxTotalChars) break;
                total += t.length;
                out.unshift({ r: m.role === 'user' ? 'u' : 'a', t: t, err: m.error ? 1 : undefined });
            }
            return out;
        } catch (e) { return []; }
    };

    window._issueLogBugReport = function (note, extra) {
        try {
            var x = extra || {};
            var tab = x.tab || currentTab();
            var rids = recentRids(10);
            return window._issueLog({
                domain: 'app', kind: 'bug_report', rid: rids.length ? rids[rids.length - 1] : '', route: tab ? ('tab:' + tab) : '',
                params: { tab: tab, rids: rids },
                result: { ok: false, errorRaw: note || '(내용 없음)' },
                chat: x.chat || undefined
            });
        } catch (e) { return null; }
    };

    function wrapWhenReady(name, wrapper, tries) {
        try {
            if (typeof window[name] === 'function') { window[name] = wrapper(window[name]); return; }
        } catch (e) { return; }
        if ((tries || 0) < 20) setTimeout(function () { wrapWhenReady(name, wrapper, (tries || 0) + 1); }, 500);
    }
    // 👎 — 기존 피드백 저장은 그대로 두고 수집만 덧붙임
    wrapWhenReady('saveGanttQaFeedback', function (orig) {
        return function (uid, rating) {
            try { if (rating === 'bad') window._issueLogQa('user_thumbs_down', { uid: uid }); } catch (e) { /* ignore */ }
            return orig.apply(this, arguments);
        };
    });
    // 재질문 — 기존 감지 결과를 그대로 반환하고 수집만 덧붙임
    wrapWhenReady('_ganttQaCheckReaskPattern', function (orig) {
        return function (question) {
            var r = orig.apply(this, arguments);
            // 🧭 [2026-12-14] 답 아래 분류 칩으로 다시 받은 것(js/33 _qaRerouteMark)은 사람이 되풀이한 게 아니다 — 'reroute' 가 따로 남는다
            var rm = window._qaRerouteMark, isReroute = !!(rm && Date.now() - rm.at < 15000);
            try { if (r && r.uid && !isReroute) window._issueLogQa('reask', { question: question }); } catch (e) { /* ignore */ }
            return r;
        };
    });
    // 전역 인터럽트 — 04h가 draft를 비우기 직전에 호출(그 시점엔 어느 단계였는지 아직 남아있음)
    window._issueLogInterrupt = function () {
        try {
            var names = ['_ganttQaPoDraft', '_ganttQaBomDraft', '_ganttQaApprovalDraft', '_ganttQaSapDocClarify', '_ganttQaPendingChoiceDropdown', '_ganttQaPendingConfirmButtons'];
            var active = names.filter(function (n) { return !!window[n]; }).map(function (n) {
                var d = window[n]; return n.replace(/^_ganttQa/, '') + (d && d.stage ? ':' + d.stage : '');
            });
            window._issueLogQa('interrupt', { question: '', activeDraft: active.join(',') });
        } catch (e) { /* ignore */ }
    };

    // ── 🚩 신고 모달 ───────────────────────────────────────────────────
    window._issueOpenReport = function (uid) {
        try {
            var t = window._t || function (ko) { return ko; };
            var modal = document.getElementById('issue-report-modal');
            if (!modal) {
                modal = document.createElement('div');
                modal.id = 'issue-report-modal';
                modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9350; pointer-events:none; background:none;'; // 투명 래퍼 — 배경 조작/복사·붙여넣기 가능(모달 컨벤션)
                modal.innerHTML =
                    '<div id="issue-report-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:20vh; left:calc(50vw - min(220px,46vw)); background:#fff; border-radius:10px; width:min(440px,92vw); box-shadow:0 8px 30px rgba(0,0,0,0.25); overflow:hidden; font-family:inherit;">' +
                    '<div id="issue-report-handle" style="padding:13px 18px; border-bottom:1px solid #ffe08a; font-weight:bold; font-size:14px; background:#fff8e6; color:#7a5210; display:flex; justify-content:space-between; align-items:center; cursor:grab; user-select:none;">' +
                    '<span id="issue-report-title"></span>' +
                    '<button onclick="event.stopPropagation(); document.getElementById(\'issue-report-modal\').style.display=\'none\'" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>' +
                    '<div style="padding:16px 18px;">' +
                    '<div id="issue-report-hint" style="font-size:12px; color:#666; margin-bottom:8px; line-height:1.5;"></div>' +
                    '<select id="issue-report-cat" style="width:100%; box-sizing:border-box; padding:6px 8px; margin-bottom:8px; border:1px solid #ddd; border-radius:6px; font-size:12.5px;"></select>' +
                    '<textarea id="issue-report-note" rows="3" maxlength="200" style="width:100%; box-sizing:border-box; padding:8px; border:1px solid #ddd; border-radius:6px; font-size:13px; resize:vertical;"></textarea>' +
                    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:12px;">' +
                    '<button id="issue-report-cancel" style="padding:7px 16px; background:#f8f9fa; color:#666; border:1px solid #ccc; border-radius:6px; font-size:12.5px; cursor:pointer;"></button>' +
                    '<button id="issue-report-submit" style="padding:7px 16px; background:#fff8e6; color:#7a5210; border:1px solid #ffe08a; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer;"></button>' +
                    '</div></div></div>';
                document.body.appendChild(modal);
                if (window._makeDraggable) { try { window._makeDraggable('issue-report-box', 'issue-report-handle'); } catch (e) { /* ignore */ } }
            }
            // 💡 [2026-10-28] uid가 있으면(AI 답변 옆 🚩) 그 답변 전용 분류를 먼저 보여주고, uid가 없으면
            //    (AI 문답 창 🐛 "지금 바로 기록" 버튼) 특정 답변을 가리킬 수 없으니 그 두 항목은 뺀다.
            //    공통으로 🐛 일반 버그 항목을 추가 — 예전엔 "SAP 기능요청/SAP 외 연결요청"뿐이라 평범한
            //    버그(화면 깨짐·계산 오류 등)를 적을 칸이 없었다.
            document.getElementById('issue-report-title').textContent = uid ? t('🚩 문제 신고', '🚩 Report a problem') : t('🐛 버그/문제 기록', '🐛 Log a bug/problem');
            document.getElementById('issue-report-hint').textContent = uid
                ? t('어떤 점이 문제였나요? 짧게 적어주세요(선택). 지금 AI 문답 대화(질문·답변)도 같이 기록됩니다. 자재번호 등 숫자·이메일은 저장 전에 자동으로 가려집니다.',
                    'What went wrong? A short note is enough (optional). The current AI chat (questions and answers) is recorded too. Long numbers and emails are masked before saving.')
                : t('지금 보고 있는 화면(탭)과 AI 문답 대화(질문·답변)가 자동으로 같이 기록됩니다. 숫자·이메일은 저장 전에 자동으로 가려집니다.',
                    'The current screen (tab) and the AI chat (questions and answers) are recorded automatically. Long numbers/emails are masked before saving.');
            document.getElementById('issue-report-note').value = '';
            var catEl = document.getElementById('issue-report-cat'), noteEl = document.getElementById('issue-report-note');
            var bugOpt = '<option value="bug">' + t('🐛 버그/오류 (화면이 깨짐·계산이 틀림·반응 없음 등)', '🐛 Bug/problem (broken display, wrong calculation, unresponsive, etc.)') + '</option>';
            var featureOpts = '<option value="feature">' + t('🏭 SAP에서 이것도 해줬으면 (새 기능 요청)', '🏭 Please add this SAP capability (feature request)') + '</option>' +
                '<option value="app">' + t('🧩 새 기능 / 연결 요청 (예: 조회 결과를 메일·프로젝트·Gantt로 연결)', '🧩 New feature / linking request (e.g. send lookup results by email, register to a project/Gantt)') + '</option>';
            catEl.innerHTML = (uid
                ? '<option value="flag">' + t('이 답변이 틀렸거나 이상함', 'This answer was wrong or odd') + '</option>' +
                  '<option value="route">' + t('질문을 잘못 이해함 (SAP/프로젝트/추론 분류)', 'Misunderstood the question type (SAP/project/general)') + '</option>'
                : '') + bugOpt + featureOpts;
            var setPh = function () { noteEl.placeholder = catEl.value === 'app' ? t('어떤 기능을 어떻게 연결하고 싶은지 적어주세요 — 예: SAP 조회 결과를 엑셀로 만들어 담당자에게 메일 발송, 조회한 자재를 Gantt 업무로 등록', 'What feature or link do you want? e.g. email the lookup Excel to a teammate, register looked-up materials as Gantt tasks') : catEl.value === 'feature' ? t('어느 화면(tcode)에서 어떻게 하시는지 적어주세요 — 예: MB51에서 자재번호로 이동내역 조회', 'Which screen (tcode) and steps? e.g. MB51 material movements by material') : catEl.value === 'bug' ? t('무엇을 하다가, 어떤 화면에서, 무슨 문제가 있었는지 적어주세요', 'What were you doing, on which screen, and what went wrong?') : ''; };
            catEl.onchange = setPh; setPh();
            document.getElementById('issue-report-cancel').textContent = t('취소', 'Cancel');
            document.getElementById('issue-report-submit').textContent = uid ? t('신고', 'Report') : t('기록', 'Log it');
            document.getElementById('issue-report-cancel').onclick = function () { modal.style.display = 'none'; };
            document.getElementById('issue-report-submit').onclick = function () {
                var note = document.getElementById('issue-report-note').value || '';
                var cat = catEl.value;
                // 💡 [2026-12-04] 버그·기능 요청은 내용이 곧 기록의 전부다 — 실측 9건 중 2건(기능 요청)이
                //    빈 칸으로 저장돼 무엇을 원했는지 영영 알 수 없었다. 답변 신고(flag/route)는 답변 자체가
                //    맥락이라 그대로 선택 사항으로 둔다.
                if (!note.trim() && (cat === 'bug' || cat === 'feature' || cat === 'app')) {
                    noteEl.style.borderColor = '#d32f2f';
                    noteEl.focus();
                    if (window.showToast) window.showToast(t('내용을 적어주세요 — 빈 기록은 나중에 무엇이었는지 알 수 없습니다.', 'Please describe it — an empty entry cannot be acted on later.'), 'warning');
                    return;
                }
                noteEl.style.borderColor = '#ddd';
                modal.style.display = 'none';
                if (cat === 'bug') {
                    window._issueLogBugReport(note, { tab: currentTab(), chat: window._issueChatSnapshot() });
                } else {
                    var kindMap = { flag: 'user_flag', route: 'route_wrong', feature: 'sap_feature_request', app: 'feature_request' };
                    window._issueLogQa(kindMap[cat] || 'user_flag', { uid: uid, note: note, cat: cat, chat: window._issueChatSnapshot() });
                }
                scheduleFlush(3000, true);   // 사람이 신고한 건은 간격과 무관하게 바로
                if (window.showToast) window.showToast(t('✅ 기록되었습니다. 팀 이슈 리포트에 반영됩니다.', '✅ Logged. It will appear in the team issue report.'), 'info');
            };
            modal.style.display = 'block';
            if (window.bringModalToFront) window.bringModalToFront('issue-report-modal');
        } catch (e) { console.warn('[이슈 신고] 모달 열기 실패:', e); }
    };

    // ── 시작: 로드 30초 뒤 + 10분마다 업로드 시도, 탭이 숨겨질 때 한 번 더 ──
    setTimeout(flush, FLUSH_DELAY_MS);
    setInterval(flush, FLUSH_INTERVAL_MS);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
})();
