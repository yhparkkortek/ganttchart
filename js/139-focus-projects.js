// ⭐ [2026-12-18 사용자 요청] 중점 관리 프로젝트
//    ① 프로젝트 불러오기 창의 프로젝트 줄마다 체크 칸 — 켜면 "중점 관리" (사람마다, 이 PC 에 기억)
//    ② PM 이름(·팀 '전체 열기')을 누르면 "전체 N개 / 중점 M개" 중 무엇을 열지 묻는다
//       (그 묶음에 중점 프로젝트가 하나도 없거나 전부 중점이면 예전처럼 확인만)
//    ③ 앱을 처음 열 때(브라우저·탭을 새로 띄움) 중점 프로젝트를 묻지 않고 연다.
//       - 새로고침은 '처음'이 아니다 — 이 탭의 sessionStorage 표시로 가른다(새로고침엔 남고 탭을 닫으면 사라짐).
//         새로고침은 js/106 '이어서 시작'만 한다(일부러 닫은 시트가 새로고침마다 다시 열리지 않게).
//       - 이어서 시작(js/106)이 있으면 그게 끝난 뒤, 아직 안 열린 중점 프로젝트만 더 열고 보던 시트로 돌아간다.
//       - 이어서 시작할 기록이 없으면 '프로젝트 불러오기' 창 대신 중점 프로젝트를 연다.
//    그 뒤 사람이 여는 것은 예전과 똑같다(이 파일은 열기 경로를 바꾸지 않는다 — executeLoadFile 그대로).
//    저장: localStorage `gantt_focus_projects_v1` = { <계정>: [{id, name, at}] }  (이 PC 사본)
//          + NAS `App_Config/FocusProjects/<계정>.json` = { list, savedAt }  (2026-12-18 사용자 요청 — 다른 PC 에서도 같게)
//          고친 시각(`gantt_focus_projects_at_v1` = {계정: ms})이 늦은 쪽이 이긴다 — 쓰는 사람은 한 명(본인)이라 합치지 않는다.
//          NAS 를 못 읽으면 이 PC 사본으로 그대로 돈다(못 읽었는데 빈 목록으로 덮어쓰지 않는다).
//    끄기(시작 때 자동 열기만): localStorage.gantt_focus_autoopen_off = '1'
(function () {
    'use strict';
    var KEY = 'gantt_focus_projects_v1';
    var SKEY = 'gantt_focus_session_v1';
    var POLICY = window.FOCUS_PROJECTS = window.FOCUS_PROJECTS || {
        maxAutoOpen: 8,     // 시작 때 자동으로 여는 상한(파일마다 내려받는다)
        waitMs: 120000      // 저장소 연결·이어서 시작을 기다리는 한도
    };
    function en() { return window._currentLang === 'en'; }
    function who() { return String(window._appUserKey || window._nasAccount || ''); }
    function readAll() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
    function writeAll(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
    function listOf(acct) { var o = readAll(); var l = o[acct == null ? who() : acct]; return Array.isArray(l) ? l : []; }
    var AKEY = 'gantt_focus_projects_at_v1';
    function atOf(acct) { try { return +((JSON.parse(localStorage.getItem(AKEY) || '{}') || {})[acct] || 0); } catch (e) { return 0; } }
    function setAt(acct, t) { try { var m = JSON.parse(localStorage.getItem(AKEY) || '{}') || {}; m[acct] = t; localStorage.setItem(AKEY, JSON.stringify(m)); } catch (e) {} }

    // ── NAS 사본 ─────────────────────────────────────────────
    function nasOk() { return !!(window.nasAppFile && window._storageMode && window._storageMode() === 'nas' && who()); }
    function relOf(acct) { return 'App_Config/FocusProjects/' + String(acct).replace(/[^A-Za-z0-9._-]/g, '_') + '.json'; }
    var _putTimer = null;
    function pushSoon() {
        if (!nasOk()) return;
        clearTimeout(_putTimer);
        var a = who();
        _putTimer = setTimeout(function () {
            window.nasAppFile.put(relOf(a), { account: a, list: listOf(a), savedAt: atOf(a) })
                .catch(function (e) { console.warn('[중점 관리] NAS 저장 실패 — 이 PC 에는 남아 있다', e); });
        }, 1200);
    }
    /** NAS 와 맞춘다 — 늦게 고친 쪽이 이긴다. 결과: 'nas'(NAS 것을 받음)·'pushed'·'same'·'skip'·'fail' */
    window._focusSync = async function () {
        if (!nasOk()) return 'skip';
        var a = who(), d;
        try { d = await window.nasAppFile.get(relOf(a), { json: true }); }
        catch (e) { console.warn('[중점 관리] NAS 읽기 실패 — 이 PC 사본으로', e); return 'fail'; }
        var localAt = atOf(a);
        var nasAt = d ? +(d.savedAt || 0) : 0;
        if (d && Array.isArray(d.list) && nasAt > localAt) {
            var o = readAll(); o[a] = d.list; writeAll(o); setAt(a, nasAt);
            return 'nas';
        }
        if (localAt > nasAt || (!d && listOf(a).length)) {
            if (!localAt) setAt(a, Date.now());
            try { await window.nasAppFile.put(relOf(a), { account: a, list: listOf(a), savedAt: atOf(a) }); return 'pushed'; }
            catch (e) { console.warn('[중점 관리] NAS 저장 실패', e); return 'fail'; }
        }
        return 'same';
    };

    window._focusList = function () { return listOf().slice(); };
    window._focusHas = function (file) {
        if (!file) return false;
        return listOf().some(function (x) { return x.id === file.id || (x.name && x.name === file.name); });
    };
    window._focusSet = function (file, on) {
        if (!file || !file.id) return;
        var o = readAll(), a = who();
        var l = (o[a] || []).filter(function (x) { return x.id !== file.id && !(x.name && x.name === file.name); });
        if (on) l.push({ id: file.id, name: file.name || '', at: Date.now() });
        o[a] = l; writeAll(o);
        setAt(a, Date.now());
        pushSoon();
    };

    /** 체크 칸 html 대신 요소를 만든다(파일 줄 맨 앞) — js/04c _makeFileRow 가 부른다 */
    window._focusCheckEl = function (file, onChange) {
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'focus-proj-cb';
        cb.checked = window._focusHas(file);
        cb.title = en() ? 'Focus project — opened automatically when the app starts' : '중점 관리 — 앱을 처음 열 때 자동으로 엽니다';
        cb.style.cssText = 'width:14px; height:14px; margin:0 8px 0 0; flex-shrink:0; cursor:pointer;';
        cb.onclick = function (e) { e.stopPropagation(); };
        cb.onchange = function (e) {
            e.stopPropagation();
            window._focusSet(file, cb.checked);
            if (onChange) onChange(cb.checked);
        };
        return cb;
    };

    /** 전체/중점 고르기 — Promise('all'|'focus'|null) */
    window._focusAskOpen = function (title, nAll, nFocus) {
        return new Promise(function (resolve) {
            var ov = document.createElement('div');
            ov.id = 'focus-ask-overlay';
            ov.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,.25); display:flex; align-items:center; justify-content:center; z-index:2147483000;';
            var box = document.createElement('div');
            box.style.cssText = 'background:#fff; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.25); min-width:320px; max-width:440px; overflow:hidden; font-size:13px;';
            var btn = 'height:31px; padding:0 14px; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; ';
            box.innerHTML =
                '<div style="padding:13px 18px; background:var(--modal-hdr-bg,#e0f5f7); color:var(--modal-hdr-text,#00707d); font-weight:bold; border-bottom:1px solid var(--modal-hdr-line,#b2dfe4);">' +
                    (en() ? '📂 Open projects' : '📂 프로젝트 열기') + '</div>' +
                '<div style="padding:16px 18px; color:#333; line-height:1.6;">' + title + '<br>' +
                    (en() ? 'Open all, or only focus projects?' : '전체를 열까요, 중점 관리 프로젝트만 열까요?') + '</div>' +
                '<div style="display:flex; gap:6px; justify-content:flex-end; padding:0 18px 16px;">' +
                    '<button data-k="focus" style="' + btn + 'background:var(--ui-accent,#00707d); color:#fff; border:1px solid var(--ui-accent,#00707d);">' +
                        (en() ? '⭐ Focus ' + nFocus : '⭐ 중점 ' + nFocus + '개') + '</button>' +
                    '<button data-k="all" style="' + btn + 'background:#fff; color:var(--ui-accent,#00707d); border:1px solid var(--ui-accent,#00707d);">' +
                        (en() ? 'All ' + nAll : '전체 ' + nAll + '개') + '</button>' +
                    '<button data-k="" style="' + btn + 'background:#fff; color:#666; border:1px solid #ced4da;">' + (en() ? 'Cancel' : '취소') + '</button>' +
                '</div>';
            ov.appendChild(box);
            function done(v) { document.removeEventListener('keydown', onKey, true); ov.remove(); resolve(v || null); }
            function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); done(null); } else if (e.key === 'Enter') { e.preventDefault(); done('focus'); } }
            ov.onclick = function (e) { if (e.target === ov) done(null); };
            box.querySelectorAll('button').forEach(function (b) { b.onclick = function () { done(b.getAttribute('data-k')); }; });
            document.addEventListener('keydown', onKey, true);
            document.body.appendChild(ov);
            setTimeout(function () { try { box.querySelector('button').focus(); } catch (e) {} }, 0);
        });
    };

    /** PM·팀 묶음 열기에서 무엇을 열지 — 파일 배열 또는 null(취소) */
    window._focusPickFiles = async function (label, files) {
        var foc = files.filter(window._focusHas);
        if (foc.length && foc.length < files.length) {
            var k = await window._focusAskOpen('[' + label + '] ' + (en() ? files.length + ' project(s) · ' + foc.length + ' focus' : '프로젝트 ' + files.length + '개 · 중점 ' + foc.length + '개'), files.length, foc.length);
            if (!k) return null;
            return k === 'focus' ? foc : files;
        }
        if (!confirm(en() ? 'Open all ' + files.length + ' project(s) for [' + label + ']?' : '[' + label + '] 프로젝트 ' + files.length + '개를 전부 새 시트로 여시겠습니까?')) return null;
        return files;
    };

    // ── ③ 처음 열 때 자동으로 열기 ─────────────────────────────
    var first = true;
    try { first = !sessionStorage.getItem(SKEY); sessionStorage.setItem(SKEY, '1'); } catch (e) {}
    var off = false;
    try { off = localStorage.getItem('gantt_focus_autoopen_off') === '1'; } catch (e) {}
    var qabot = /[?&]qabot=1/.test(location.search);
    if (!first || off || qabot) return;
    var any = readAll();
    var anyLocal = Object.keys(any).some(function (k) { return Array.isArray(any[k]) && any[k].length; });
    // NAS 모드면 이 PC 에 기록이 없어도 NAS 에 있을 수 있다(새 PC) — 계정을 알 때까지 목록 창을 미룬다
    var nasMode = !!(window._storageMode && window._storageMode() === 'nas');
    if (!anyLocal && !nasMode) return;
    var resumed = !!window._sessionResumePending;   // js/106 은 이 파일보다 먼저 로드된다
    window._projectListAutoOpened = true;           // 목록 자동 창 대신 중점 프로젝트를 연다

    async function run() {
        try { await window._focusSync(); } catch (e) {}
        var mine = listOf();
        var openIds = {};
        (window._sheets || []).forEach(function (s) { if (s && s.fileId) openIds[s.fileId] = 1; });
        var todo = mine.filter(function (x) { return x.id && !openIds[x.id]; }).slice(0, POLICY.maxAutoOpen);
        if (!mine.length) {
            if (!resumed && !window.currentDriveFileId && typeof window.loadFromGoogleDrive === 'function') { try { window.loadFromGoogleDrive(); } catch (e) {} }
            return;
        }
        if (!todo.length) return;
        var backKey = window._activeSheetKey || null;
        var ok = 0, fail = [];
        for (var i = 0; i < todo.length; i++) {
            try { await window.executeLoadFile(todo[i].id, todo[i].name, true); ok++; }
            catch (e) { fail.push(todo[i].name || todo[i].id); console.warn('[중점 관리] 열기 실패', todo[i].name, e); }
        }
        // 이어서 시작으로 보던 시트가 있으면 그리로 돌아간다(중점 프로젝트는 뒤에 붙인다)
        if (resumed && backKey && window._activeSheetKey !== backKey && window.switchToSheetWithSave) {
            try { await window.switchToSheetWithSave(backKey, true); } catch (e) {}
        }
        if (window.showToast && ok) window.showToast((en() ? '⭐ Opened focus projects: ' : '⭐ 중점 관리 프로젝트 열기: ') + ok + (en() ? '' : '개'), 'info');
        if (fail.length && window._issueLog) { try { window._issueLog({ domain: 'app', kind: 'focus_open_fail', result: { ok: false, errorRaw: '중점 프로젝트 열기 실패: ' + fail.join(', ') } }); } catch (e) {} }
    }
    var t0 = Date.now();
    (function wait() {
        var ready = window.isDriveConnected && typeof window.executeLoadFile === 'function'
            && window.gapi && gapi.client && gapi.client.drive && gapi.client.drive.files;
        // 계정은 로그인 뒤에 붙는다 · 이어서 시작(js/106)이 끝나기를 기다린다
        if (ready && !window._sessionResumePending && (who() || Date.now() - t0 > 8000)) { run(); return; }
        if (Date.now() - t0 > POLICY.waitMs) return;
        setTimeout(wait, 400);
    })();
})();
