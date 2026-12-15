// 🔁 [2026-12-09 사용자 요청 "새로고침해도 작업하던 위치에서 시작 — 작업하던 프로젝트도 열어 줘"]
//    이어서 시작하기 — 새로고침·브라우저를 다시 열면 열어 두었던 프로젝트(시트들)를 다시 열고,
//    보던 탭·스크롤 위치로 되돌린다. 탭 자체는 원래 js/23 이 되살린다(gantt_active_tab).
//
//    기억: 이 PC localStorage `gantt_resume_v1` — 페이지를 떠날 때(pagehide·탭 숨김)와 20초마다.
//      { at, user, active:{fileId,fileName}, sheets:[{fileId,fileName}], tab, scroll:{id:[top,left]} }
//    되살리기: 저장소 연결(isDriveConnected) + executeLoadFile 이 준비되면
//      ① 다른 시트를 먼저 열고 ② 보던 프로젝트를 마지막에 열어 그게 앞에 오게 ③ 보던 탭으로
//      ④ 스크롤은 그려지는 시간을 봐서 몇 번 나눠 맞춘다.
//    ⚠️ 그동안 '프로젝트 불러오기' 자동 창(js/57)은 안 띄운다 — 못 열면 그때 띄운다.
//    ⚠️ 다른 계정으로 로그인했으면 안 연다(남의 프로젝트를 여는 셈) · 기억이 14일 넘었으면 안 연다.
//    ⚠️ 프로젝트 데이터는 안 건드린다 — 여는 길은 사람이 목록에서 누르는 것과 같은 executeLoadFile.
//    끄기: localStorage.gantt_resume_off = '1'
(function () {
    'use strict';
    var KEY = 'gantt_resume_v1';
    var POLICY = window.SESSION_RESUME = window.SESSION_RESUME || {
        maxAgeDays: 14,      // 이보다 오래된 기억은 안 쓴다
        maxSheets: 6,        // 다시 여는 시트 수 상한(파일마다 내려받는다)
        waitMs: 90000,       // 저장소 연결을 기다리는 한도
        scrollTries: [400, 1200, 2500, 4500]
    };
    function off() { try { return localStorage.getItem('gantt_resume_off') === '1'; } catch (e) { return true; } }
    function who() { return String(window._appUserKey || window._nasAccount || ''); }
    function activeTab() { var p = document.querySelector('.tab-panel.active'); return p ? p.id.replace(/^tab-/, '') : ''; }
    function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }

    // ── 기억하기 ────────────────────────────────────────────────
    var _restoring = false;   // 되살리는 동안은 기억을 덮지 않는다(반쯤 연 상태가 기억되면 다음엔 덜 연다)
    function scrollMap() {
        var m = {};
        var roots = [document.querySelector('.tab-panel.active'), document.getElementById('table-container')];
        roots.forEach(function (root) {
            if (!root) return;
            var list = [root].concat(Array.prototype.slice.call(root.querySelectorAll('[id]')));
            list.forEach(function (el) {
                if (!el.id || m[el.id]) return;
                if ((el.scrollTop || 0) > 0 || (el.scrollLeft || 0) > 0) m[el.id] = [el.scrollTop, el.scrollLeft];
            });
        });
        var se = document.scrollingElement;
        if (se && (se.scrollTop > 0)) m['@doc'] = [se.scrollTop, se.scrollLeft];
        return m;
    }
    function save() {
        if (off() || _restoring) return;
        try {
            var fid = window.currentDriveFileId;
            var rec = { at: Date.now(), user: who(), tab: activeTab(), scroll: scrollMap(), active: null, sheets: [], order: [] };
            if (fid) {
                rec.active = { fileId: fid, fileName: window.currentDriveFileName || '' };
                rec.order = (window._sheets || []).map(function (s) { return s && s.fileId; }).filter(Boolean);   // 탭 순서(끌어서 바꾼 것 포함)
                (window._sheets || []).forEach(function (s) {
                    if (s && s.fileId && s.fileId !== fid && !rec.sheets.some(function (x) { return x.fileId === s.fileId; })) rec.sheets.push({ fileId: s.fileId, fileName: s.fileName || '' });
                });
            }
            localStorage.setItem(KEY, JSON.stringify(rec));
        } catch (e) { /* 저장 공간이 차도 앱은 그대로 */ }
    }
    window.addEventListener('pagehide', save);
    window.addEventListener('beforeunload', save);
    document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });
    setInterval(function () { if (!document.hidden) save(); }, 20000);

    // ── 되살리기 ────────────────────────────────────────────────
    var rec = off() ? null : read();
    var usable = !!(rec && rec.active && rec.active.fileId
        && (Date.now() - (rec.at || 0)) < POLICY.maxAgeDays * 86400000);
    if (!usable) return;
    _restoring = true;
    window._projectListAutoOpened = true;      // js/57 의 목록 자동 창은 잠시 미룬다
    window._sessionResumePending = true;

    function applyScroll(map) {
        Object.keys(map || {}).forEach(function (id) {
            var v = map[id];
            var el = id === '@doc' ? document.scrollingElement : document.getElementById(id);
            if (!el || !v) return;
            try {
                if (Math.abs(el.scrollTop - v[0]) > 2) el.scrollTop = v[0];
                if (Math.abs(el.scrollLeft - v[1]) > 2) el.scrollLeft = v[1];
            } catch (e) {}
        });
    }
    function giveUp(openList) {
        _restoring = false;
        window._sessionResumePending = false;
        if (openList && !window.currentDriveFileId && typeof window.loadFromGoogleDrive === 'function') {
            try { window.loadFromGoogleDrive(); } catch (e) {}
        }
    }
    async function run() {
        // 다른 계정이면 열지 않는다(계정은 로그인이 끝나야 안다)
        var me = who();
        if (rec.user && me && rec.user !== me) { giveUp(true); return; }
        try {
            var others = (rec.sheets || []).slice(0, Math.max(0, POLICY.maxSheets - 1));
            for (var i = 0; i < others.length; i++) {
                try { await window.executeLoadFile(others[i].fileId, others[i].fileName, true); } catch (e) { console.warn('[이어서 시작] 시트 열기 실패', others[i].fileName, e); }
            }
            await window.executeLoadFile(rec.active.fileId, rec.active.fileName, true);
        } catch (e) { console.warn('[이어서 시작] 프로젝트 열기 실패', e); }
        // 보던 프로젝트를 마지막에 열므로 그대로 두면 늘 맨 뒤로 간다 — 기억한 탭 순서로 되돌린다
        if (rec.order && rec.order.length > 1 && window._reorderSheets) { try { window._reorderSheets(rec.order, 'fileId'); } catch (e) {} }
        if (window.currentDriveFileId !== rec.active.fileId) {
            // 못 열었으면(지워졌거나 권한·이름이 바뀜) 예전처럼 목록을 띄운다
            if (window._issueLog) { try { window._issueLog({ domain: 'app', kind: 'session_resume_fail', result: { ok: false, errorRaw: '이어서 열기 실패: ' + (rec.active.fileName || rec.active.fileId) } }); } catch (e) {} }
            giveUp(true);
            return;
        }
        if (rec.tab && activeTab() !== rec.tab && document.getElementById('tab-' + rec.tab) && typeof window.switchTab === 'function') {
            try { window.switchTab(rec.tab); } catch (e) {}
        }
        POLICY.scrollTries.forEach(function (ms) { setTimeout(function () { applyScroll(rec.scroll); }, ms); });
        setTimeout(function () { _restoring = false; window._sessionResumePending = false; save(); },
            POLICY.scrollTries[POLICY.scrollTries.length - 1] + 300);
        if (window.showToast) window.showToast((window._currentLang === 'en' ? '🔁 Resumed: ' : '🔁 이어서 열기: ') + (rec.active.fileName || ''), 'info');
    }
    var t0 = Date.now();
    (function wait() {
        if (window.currentDriveFileId) { giveUp(false); return; }   // 다른 길(텔레그램 다리 등)이 이미 열었다
        var ready = window.isDriveConnected && typeof window.executeLoadFile === 'function'
            && window.gapi && gapi.client && gapi.client.drive && gapi.client.drive.files;
        // 계정 이름은 로그인 뒤에 붙는다 — 기억에 계정이 적혀 있으면 조금 더 기다려 대조한다
        if (ready && (who() || !rec.user || Date.now() - t0 > 8000)) { run(); return; }
        if (Date.now() - t0 > POLICY.waitMs) { giveUp(!!window.isDriveConnected); return; }
        setTimeout(wait, 400);
    })();
})();
