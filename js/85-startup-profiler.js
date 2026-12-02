// ⏱ [2026-11-30] 시작 직후 측정기 — "앱을 켜면 메일 분석·배치 때문에 1~5분 동안 아무것도 못 한다"
//    (사용자 제보) 의 원인을 추측이 아니라 숫자로 가리기 위한 기록기. **동작을 바꾸지 않는다** — 재기만 한다.
//
//    무엇을 재나 (앱을 연 뒤 STARTUP_PROFILE.minutes 분 동안만, 그 뒤엔 손을 뗀다)
//      ① 화면 멈춤 — 100ms 마다 깨는 타이머가 늦게 깬 만큼 = 그동안 화면 스레드가 막혀 있던 시간.
//         (longtask 관찰자는 이 앱에서 30초짜리 엉터리 값을 준 적이 있어 쓰지 않는다 — CLAUDE.md)
//         멈춤마다 "그때 돌고 있던 작업"과 "방금 끝난 무거운 동기 작업"을 같이 적는다(범인 지목).
//      ② 작업별 시간 — 시작 때 도는 배경 작업(메일 수집·배치·본문 옮기기·재판정·일일보고 훑기…)을
//         window 함수 경계에서 감싸 횟수·동기 구간(첫 await 전까지)·전체 걸린 시간을 센다.
//      ③ 큰 JSON — 200KB 넘는 JSON.parse/stringify 는 그 자체로 화면을 막는다. 크기·시간·당시 작업.
//      ④ 네트워크 — 1초 넘게 걸린 fetch (주소는 경로만, 쿼리·토큰은 안 적는다).
//      ⑤ 메모리 — JS 힙 사용량(크롬) 2초마다. 여러 벌의 프로젝트 사본이 동시에 올라가는지 본다.
//      ⑥ 백엔드 CPU — 로컬 백엔드 `/perf/self` 의 프로세스 CPU 초를 5초마다 → 사용률(%).
//         재시작 전 백엔드면 404 라 '모름' 으로 남긴다(브라우저 문제인지 파이썬 문제인지 가르는 칸).
//
//    결과: 콘솔 `window._startupProfile()`(지금까지) · 끝나면 콘솔에 요약 + localStorage(최근 5회)
//          + NAS `App_Config/StartupProfile/<계정>__<날짜_시각>.json`(NAS 모드에서 계정을 알 때만).
//    끄기: localStorage.gantt_startup_prof_off = '1'
//    ⚠️ 감싸는 건 window.X 로 부르는 호출만 잡힌다 — 모듈 안에서 지역 함수로 부르는 것은 ①③④ 로만 보인다.
(function () {
    'use strict';
    try { if (localStorage.getItem('gantt_startup_prof_off') === '1') return; } catch (e) { /* 저장소 못 읽어도 잰다 */ }
    if (window._startupProfile) return; // 두 번 로드 방지

    var P = window.STARTUP_PROFILE = Object.assign({
        minutes: 6,          // 앱을 연 뒤 몇 분 동안 재나
        probeMs: 100,        // 멈춤 탐침 간격
        lagMs: 200,          // 이만큼 늦게 깨면 "멈춤" 으로 적는다
        bigJsonChars: 200000,// 이보다 큰 JSON 만 잰다(작은 것은 재는 비용이 더 크다)
        slowFetchMs: 1000,   // 이보다 오래 걸린 fetch 만 적는다
        heapEveryMs: 2000,
        backendEveryMs: 5000,
        keepRuns: 1,         // 이 PC 브라우저 저장 공간엔 마지막 1회만(2026-11-30 사용자 요청 — 5회가 190KB). 지난 기록은 NAS App_Config/StartupProfile
        maxEvents: 300,      // 목록마다 상한(넘으면 세기만 한다)
        laterMs: 1000,       // 6분 뒤엔 이보다 긴 프레임만 적는다(①-3)
        laterGapMs: 900000,  // 6분 뒤 기록을 NAS 에 올리는 최소 간격(15분)
        // 감쌀 작업 — 이름만 적는다(정의가 없으면 건너뛴다, 늦게 정의되면 30초 동안 다시 찾는다)
        jobs: [
            // 메일 수집·분석·배치
            '_autoMailFetchTick', 'msCallGemini', 'callAiBackend', '_msAutoPlaceNewInboxItem',
            '_msAutoRegisterToProject', 'distSendTaskToTargets', '_msRunCurrentProjectFinalize',
            '_msLoadProjectIndex', 'updateProjectIndexEntry', '_tpMaybeAutoRegen', '_tpCheckAutoRegen',
            // 보관함·재판정·근거
            '_ibAutoPlaceSweep', '_tiRejudgeNow', 'mailRouteRejudgePending', 'mailRouteRejudgeUnmatched',
            'mailEvidenceSweep', 'mailRouteJudge', 'mailRoutePreJudge', '_msResolveAiProjectMatch', '_msBuildProjectMatchSection', 'getSystemPrompt',
            '_msHeadlessWriteBatch',
            // 다른 시작 작업
            '_mbOffloadSweep', '_mbOffloadAllProjects', 'dailyScanMyProjects', 'dailyScanOtherProjects',
            'approvalIntakeRun', '_pcSweep', '_storageDoctorCheck', '_listProjectFiles',
            // 화면 쪽 무거운 것
            'executeLoadFile', 'saveToGoogleDrive', 'recalculateSchedules', 'pushUndoSnapshot',
            'renderTable', 'applyFilters',
            // 다른 프로젝트 훑기 안쪽(2026-11-30 3차 측정: 첫 30초 멈춤 대부분이 dailyScanMyProjects 진행 중이었다)
            '_deserializeGlobalDataForMerge', '_mailContentParse', '_psScan', '_psCollectFacts', 'dailyLoadRoster', '_msMailAlreadyInInbox', '_renderAiProjectSummaryBody', '_dailyRenderCands',
            // 사실 모으기 안쪽(4차: 앱에선 STELLAR32 한 번에 2.65초, 같은 파일을 하네스로는 0.09초 — 앱에서만 느린 함수를 찾는다)
            '_psFactDate', '_extractMailSenderReceiver', '_mailContentOwnerFrom', '_addrFindByName', '_addrStripTitleSuffix', '_addrSplitNames', '_dailyCatAssignee', '_normalizeWbsDiscipline', 'wrExtractIssue',
            // 저장 경로 안쪽(2026-12-02: 저장 중 2.8초 멈춤이 '방금 끝난 것 없음' 으로만 남았다) + 탭 다시 그리기
            '_saveToGoogleDriveRaw', 'collectTabData', 'mergeRemoteDistributions', 'backupToDrive', '_captureMergeBaseline', '_pcCacheCurrentProject', '_saveLocalBackup',
            'populateTabData', '_docRender', 'calRender', 'renderAlarmTab', 'showWeeklyReport'
        ]
    }, window.STARTUP_PROFILE || {});
    // 지난 기록이 keepRuns 보다 많이 남아 있으면 지금 바로 줄인다(다음 측정이 끝날 때까지 6분을 기다리지 않게)
    try {
        var _old = localStorage.getItem('gantt_startup_prof_v1');
        if (_old) { var _h = JSON.parse(_old); if (Array.isArray(_h) && _h.length > P.keepRuns) localStorage.setItem('gantt_startup_prof_v1', JSON.stringify(_h.slice(-P.keepRuns))); }
    } catch (e) { /* 줄이기 실패는 무시 — 다음 측정이 끝날 때 다시 줄인다 */ }

    var now = function () { return performance.now(); };
    var sec = function (t) { return Math.round(t / 100) / 10; }; // 페이지 연 시점부터 초(소수 1자리)
    var endAt = P.minutes * 60000;

    var S = {
        v: 1, startedAt: new Date().toISOString(), done: false,
        jobs: {},          // 이름 → {n, syncMs, syncMax, wallMs, wallMax, err, firstAt, lastAt}
        lags: [], lagCount: 0, lagTotalMs: 0, lagMaxMs: 0,
        json: [], jsonTotalMs: 0, jsonCount: 0,
        fetches: [], fetchSlowCount: 0,
        heap: [], backend: [], backendState: 'unknown', loaf: [], loafOn: false,
        wrapped: [], missing: []
    };
    var active = Object.create(null);       // 지금 돌고 있는(아직 안 끝난) 작업 이름 → 개수
    var recentSync = [];                    // 최근 끝난 동기 구간 {name, end, ms} — 멈춤 범인 지목용

    function activeNames() { return Object.keys(active).filter(function (k) { return active[k] > 0; }); }
    function noteSync(name, ms) {
        if (ms < 20) return;
        recentSync.push({ name: name, end: now(), ms: Math.round(ms) });
        if (recentSync.length > 60) recentSync.shift();
    }
    function push(list, item) { if (list.length < P.maxEvents) list.push(item); }

    // ── ② 작업 감싸기 ──────────────────────────────────────────────────────
    function stat(name) {
        return S.jobs[name] || (S.jobs[name] = { n: 0, syncMs: 0, syncMax: 0, wallMs: 0, wallMax: 0, err: 0, firstAt: null, lastAt: null, running: 0 });
    }
    function wrap(name) {
        var f = window[name];
        if (typeof f !== 'function') return false;
        if (f.__sprof) return true;
        var w = function () {
            if (S.done) return f.apply(this, arguments);
            var st = stat(name), t = now();
            st.n++; if (st.firstAt == null) st.firstAt = sec(t); st.lastAt = sec(t);
            active[name] = (active[name] || 0) + 1; st.running++;
            var settled = false;
            function leave(isErr) {
                if (settled) return; settled = true;
                var wall = now() - t;
                st.wallMs += wall; if (wall > st.wallMax) st.wallMax = wall;
                if (isErr) st.err++;
                active[name] = Math.max(0, (active[name] || 1) - 1); st.running = Math.max(0, st.running - 1);
            }
            var r;
            try { r = f.apply(this, arguments); }
            catch (e) { var s0 = now() - t; st.syncMs += s0; if (s0 > st.syncMax) st.syncMax = s0; noteSync(name, s0); leave(true); throw e; }
            var syncMs = now() - t;
            st.syncMs += syncMs; if (syncMs > st.syncMax) st.syncMax = syncMs; noteSync(name, syncMs);
            if (r && typeof r.then === 'function') {
                r.then(function () { leave(false); }, function () { leave(true); });
            } else leave(false);
            return r;
        };
        try { Object.keys(f).forEach(function (k) { w[k] = f[k]; }); } catch (e) { /* 붙은 속성 복사 실패는 무시 */ }
        w.__sprof = true; w.__sprofOrig = f;
        window[name] = w;
        S.wrapped.push(name);
        return true;
    }
    function wrapAll() {
        var miss = [];
        P.jobs.forEach(function (n) { if (!wrap(n)) miss.push(n); });
        S.missing = miss;
        return miss.length;
    }
    wrapAll();
    // 늦게 정의되는 함수(다른 파일의 IIFE·로그인 뒤 정의)를 위해 30초 동안 1초마다 다시 본다
    (function retry(k) { if (k > 30 || !S.missing.length || S.done) return; setTimeout(function () { wrapAll(); retry(k + 1); }, 1000); })(0);

    // ── ③ 큰 JSON ──────────────────────────────────────────────────────────
    var _parse = JSON.parse, _stringify = JSON.stringify;
    function noteJson(kind, chars, ms) {
        S.jsonCount++; S.jsonTotalMs += ms; noteSync(kind, ms);
        // 시간이 짧아도 적는다 — "큰 파일을 몇 번 풀고 묶었나" 자체가 단서다(같은 파일을 메일마다 다시 받는지)
        push(S.json,{ at: sec(now()), kind: kind, kb: Math.round(chars / 1024), ms: Math.round(ms), active: activeNames() });
    }
    JSON.parse = function (s, rev) {
        if (S.done || typeof s !== 'string' || s.length < P.bigJsonChars) return _parse.apply(JSON, arguments);
        var t = now(), r = _parse.apply(JSON, arguments);
        noteJson('JSON.parse', s.length, now() - t);
        return r;
    };
    JSON.stringify = function (v, rep, sp) {
        if (S.done) return _stringify.apply(JSON, arguments);
        var t = now(), r = _stringify.apply(JSON, arguments), ms = now() - t;
        if (typeof r === 'string' && r.length >= P.bigJsonChars) noteJson('JSON.stringify', r.length, ms);
        return r;
    };

    // ── ④ 느린 fetch ───────────────────────────────────────────────────────
    var _fetch = window.fetch;
    function shortUrl(u) {
        try {
            var url = new URL(String(u && u.url ? u.url : u), location.href);
            var p = url.pathname;
            // 드라이브 파일 id·긴 꼬리는 줄인다(무엇을 불렀는지 종류만 보이면 된다)
            p = p.replace(/\/files\/[^/]+/, '/files/…');
            var rel = url.searchParams.get('rel'); // NAS 앱 경로는 무엇을 읽었는지가 중요하다(경로만, 계정·토큰 없음)
            return url.host.replace(/^www\./, '') + p + (rel ? ' rel=' + rel.slice(0, 80) : '');
        } catch (e) { return String(u).slice(0, 80); }
    }
    window.fetch = function (input, init) {
        if (S.done) return _fetch.apply(this, arguments);
        var t = now(), act = activeNames();
        var method = (init && init.method) || (input && input.method) || 'GET';
        var p = _fetch.apply(this, arguments);
        p.then(function (res) {
            var ms = now() - t;
            if (ms < P.slowFetchMs) return;
            S.fetchSlowCount++;
            var len = res && res.headers ? res.headers.get('content-length') : null;
            push(S.fetches, { at: sec(t), ms: Math.round(ms), method: method, url: shortUrl(input), status: res ? res.status : 0, kb: len ? Math.round(len / 1024) : null, active: act });
        }, function () {
            var ms = now() - t;
            if (ms >= P.slowFetchMs) { S.fetchSlowCount++; push(S.fetches, { at: sec(t), ms: Math.round(ms), method: method, url: shortUrl(input), status: 'error', active: act }); }
        });
        return p;
    };

    // ── ① 멈춤 탐침 ────────────────────────────────────────────────────────
    var last = now();
    var probe = setInterval(function () {
        var t = now(), lag = t - last - P.probeMs;
        last = t;
        if (t > endAt) { finish('time'); return; }
        if (document.hidden || lag < P.lagMs) return; // 숨은 탭은 브라우저가 타이머를 1초로 늦춘다 — 멈춤이 아니다
        S.lagCount++; S.lagTotalMs += lag; if (lag > S.lagMaxMs) S.lagMaxMs = lag;
        var from = t - lag - P.probeMs - 50;
        var culprits = recentSync.filter(function (x) { return x.end >= from; })
            .sort(function (a, b) { return b.ms - a.ms; }).slice(0, 4)
            .map(function (x) { return x.name + ' ' + x.ms + 'ms'; });
        push(S.lags, { at: sec(t), ms: Math.round(lag), running: activeNames(), justRan: culprits });
    }, P.probeMs);

    // ── ①-2 긴 프레임(LoAF) — 멈춤을 "어느 파일의 어느 함수"가 냈는지 브라우저가 직접 알려 준다 ─────────
    //    [2026-12-02] 탐침(①)은 멈춘 시간만 알고, 범인은 감싼 함수(②)일 때만 보였다 — 저장 중 2.8초·Document 탭 5.2초 같은
    //    멈춤이 '돌던 작업 없음·방금 끝난 것 없음' 으로만 남았다. long-animation-frame 은 프레임마다 스크립트별
    //    (파일·함수·부른 쪽·강제 레이아웃) 시간을 준다. 크롬 123+ 만 — 없으면 조용히 빠진다(나머지 측정은 그대로).
    var loafAgg = {};   // '파일:함수|부른쪽' → {n, ms, max}
    try {
        if (window.PerformanceObserver && (PerformanceObserver.supportedEntryTypes || []).indexOf('long-animation-frame') !== -1) {
            var shortSrc = function (u) { u = String(u || ''); var m = /\/(js\/[^/?#]+|[^/?#]+\.(?:js|html))(?:[?#]|$)/.exec(u); return m ? m[1] : (u ? u.slice(-40) : ''); };
            new PerformanceObserver(function (list) {
                if (S.done) { laterNote(list.getEntries()); return; }
                list.getEntries().forEach(function (e) {
                    if (e.duration < P.lagMs) return;
                    var scripts = (e.scripts || []).slice().sort(function (a, b) { return b.duration - a.duration; });
                    var top = scripts.slice(0, 4).map(function (sc) {
                        // 이름 없는 함수(window.x = function…)가 많아 글자 위치(sourceCharPosition)를 같이 적는다 — 파일을 열어 그 자리를 찾으면 된다
                        var who = shortSrc(sc.sourceURL) + ':' + (sc.sourceFunctionName || '?') + '@' + (sc.sourceCharPosition >= 0 ? sc.sourceCharPosition : '?');
                        var key = who + ' | ' + String(sc.invoker || '').slice(0, 60);
                        var a2 = loafAgg[key] || (loafAgg[key] = { n: 0, ms: 0, max: 0 });
                        a2.n++; a2.ms += sc.duration; if (sc.duration > a2.max) a2.max = sc.duration;
                        return { fn: who, inv: String(sc.invoker || '').slice(0, 60), invT: sc.invokerType || '', ms: Math.round(sc.duration), layout: Math.round(sc.forcedStyleAndLayoutDuration || 0) };
                    });
                    push(S.loaf, { at: sec(e.startTime), ms: Math.round(e.duration), block: Math.round(e.blockingDuration || 0), render: Math.round(e.renderStart ? (e.startTime + e.duration - e.renderStart) : 0), active: activeNames(), scripts: top });
                });
            }).observe({ type: 'long-animation-frame', buffered: false });
            S.loafOn = true;
        }
    } catch (e) { S.loafOn = false; }

    // ── ①-3 6분이 지난 뒤에도 — 1초 넘는 프레임만 계속 적는다 ───────────────────────────────
    //    [2026-12-02 신고 "프로젝트 저장·메일 매칭 때 마우스가 느려지고 타자가 안 쳐진다"] 저장·메일 매칭은 시작 6분 밖에서도 난다.
    //    측정기 본체는 6분 뒤 손을 떼지만(감싼 함수는 그대로 통과), 긴 프레임 관찰만은 남겨 **1초 넘게 막힌 프레임**을
    //    파일·함수·글자 위치와 함께 모은다. 그런 프레임이 생기면 1분 뒤 NAS 에 한 부(`<계정>__long_<시각>.json`), 15분에 한 번까지.
    //    지금까지 모은 것: window._longFrames(). 끄기는 측정기와 같다(gantt_startup_prof_off).
    var L = { list: [], flushedAt: 0, timer: null, total: 0 };
    function laterNote(entries) {
        entries.forEach(function (e) {
            if (e.duration < (P.laterMs || 1000)) return;
            L.total++;
            var scripts = (e.scripts || []).slice().sort(function (a, b) { return b.duration - a.duration; }).slice(0, 5).map(function (sc) {
                return { fn: shortSrc(sc.sourceURL) + ':' + (sc.sourceFunctionName || '?') + '@' + (sc.sourceCharPosition >= 0 ? sc.sourceCharPosition : '?'),
                         inv: String(sc.invoker || '').slice(0, 60), ms: Math.round(sc.duration), layout: Math.round(sc.forcedStyleAndLayoutDuration || 0) };
            });
            if (L.list.length < 200) L.list.push({ when: new Date(performance.timeOrigin + e.startTime).toISOString(), ms: Math.round(e.duration),
                tab: (function () { try { return localStorage.getItem('gantt_active_tab'); } catch (x) { return null; } })(), scripts: scripts });
        });
        if (L.list.length && !L.timer) {
            var wait = Math.max(60000, (P.laterGapMs || 900000) - (Date.now() - L.flushedAt));
            L.timer = setTimeout(laterFlush, wait);
        }
    }
    function laterFlush() {
        L.timer = null;
        if (!L.list.length) return;
        var key = acctKey();
        if (!(key && window.nasAppFile && window._storageMode && window._storageMode() === 'nas')) return;
        var out = { v: 1, kind: 'long-frames', 버전: report().버전, 모은수: L.list.length, 전체수: L.total, 프레임: L.list };
        L.list = []; L.flushedAt = Date.now();
        window.nasAppFile.put('App_Config/StartupProfile/' + key + '__long_' + stamp() + '.json', _stringify(out, null, 1))
            .catch(function (e2) { console.warn('[시작 측정] 긴 프레임 기록 NAS 저장 실패(무시):', e2 && e2.message); });
    }
    window._longFrames = function () { return { 모은수: L.list.length, 전체수: L.total, 프레임: L.list.slice() }; };

    // ── ⑤ 메모리 ──────────────────────────────────────────────────────────
    var heapT = setInterval(function () {
        if (S.done) return;
        var m = performance.memory;
        if (!m) return;
        S.heap.push([sec(now()), Math.round(m.usedJSHeapSize / 1048576)]);
    }, P.heapEveryMs);

    // ── ⑥ 백엔드 CPU ──────────────────────────────────────────────────────
    var prevCpu = null;
    var beT = setInterval(function () {
        if (S.done || S.backendState === 'absent') return;
        _fetch.call(window, 'http://127.0.0.1:5000/perf/self', { cache: 'no-store' }).then(function (r) {
            if (r.status === 404) { S.backendState = 'outdated'; return null; } // 재시작 전 백엔드
            return r.ok ? r.json() : null;
        }).then(function (j) {
            if (!j || typeof j.cpuSec !== 'number') return;
            S.backendState = 'ok';
            if (prevCpu) {
                var dWall = j.wall - prevCpu.wall, dCpu = j.cpuSec - prevCpu.cpuSec;
                if (dWall > 0) S.backend.push([sec(now()), Math.round(dCpu / dWall * 100), j.threads || null]);
            }
            prevCpu = j;
        }).catch(function () { S.backendState = 'absent'; });
    }, P.backendEveryMs);

    // ── 보고서 ─────────────────────────────────────────────────────────────
    function r1(x) { return Math.round(x); }
    function report() {
        var jobs = Object.keys(S.jobs).map(function (n) {
            var j = S.jobs[n];
            return { 작업: n, 횟수: j.n, '동기합ms': r1(j.syncMs), '동기최대ms': r1(j.syncMax), '전체합초': Math.round(j.wallMs / 100) / 10, '전체최대초': Math.round(j.wallMax / 100) / 10, 실패: j.err, '처음(초)': j.firstAt, '마지막(초)': j.lastAt, 진행중: j.running };
        }).sort(function (a, b) { return b['동기합ms'] - a['동기합ms'] || b['전체합초'] - a['전체합초']; });
        var heap = S.heap.map(function (h) { return h[1]; });
        var be = S.backend.map(function (b) { return b[1]; });
        // 30초 단위로 멈춘 시간 — "언제" 몰렸는지
        var buckets = {};
        S.lags.forEach(function (l) { var b = Math.floor(l.at / 30) * 30; buckets[b] = (buckets[b] || 0) + l.ms; });
        return {
            v: S.v, startedAt: S.startedAt, done: S.done, 측정분: P.minutes,
            경과초: sec(now()),
            요약: {
                '화면 멈춤 횟수': S.lagCount,
                '화면 멈춤 합계(초)': Math.round(S.lagTotalMs / 100) / 10,
                '가장 긴 멈춤(ms)': r1(S.lagMaxMs),
                '큰 JSON 처리 횟수': S.jsonCount,
                '큰 JSON 처리 합계(초)': Math.round(S.jsonTotalMs / 100) / 10,
                '1초 넘은 요청': S.fetchSlowCount,
                'JS 힙(MB) 시작/최대/끝': heap.length ? [heap[0], Math.max.apply(null, heap), heap[heap.length - 1]] : '모름',
                '백엔드 CPU%(평균/최대)': be.length ? [Math.round(be.reduce(function (a, b) { return a + b; }, 0) / be.length), Math.max.apply(null, be)] : ('모름 — ' + S.backendState),
                '30초 구간별 멈춘 ms': buckets
            },
            작업: jobs,
            // 긴 프레임 범인 — 스크립트(파일:함수 | 부른 쪽)별 합계, 큰 순
            긴프레임범인: Object.keys(loafAgg).map(function (k) { var a3 = loafAgg[k]; return { 누구: k, 횟수: a3.n, '합ms': r1(a3.ms), '최대ms': r1(a3.max) }; })
                .sort(function (a, b) { return b['합ms'] - a['합ms']; }).slice(0, 40),
            긴프레임: S.loaf, 긴프레임측정: S.loafOn,
            멈춤: S.lags, 큰JSON: S.json, 느린요청: S.fetches,
            힙: S.heap, 백엔드CPU: S.backend,
            감쌈: S.wrapped.length, 못찾음: S.missing,
            // 어느 코드가 돌았나 — 고친 뒤 측정이 정말 새 코드였는지 가린다(2026-11-30: 첫 재측정 셋이 전부 옛 코드였다)
            버전: (function () { var o = {}; try { document.querySelectorAll('script[src*="js/"]').forEach(function (s) { var m = /js\/(\d+[a-z]?)-[^?]*\?v=([^&]+)/.exec(s.getAttribute('src') || ''); if (m && /^(04c|14c|15b|15c|30|74|85)$/.test(m[1])) o[m[1]] = m[2]; }); } catch (e) { /* 무시 */ } return o; })(),
            묶음쓰기: window._msHlStats || null,
            판정준비: window._mailRouteTimingStats ? JSON.parse(_stringify(window._mailRouteTimingStats)) : null,
            환경: { 저장소: (window._storageMode ? window._storageMode() : '?'), 시작탭: localStorage.getItem('gantt_active_tab'), 훑기단계: (window._dailyScanTimings || []).slice(0, 120), 열린프로젝트행: (typeof globalData !== 'undefined' && globalData ? globalData.length : null), hw: navigator.hardwareConcurrency || null, 메모리GB: navigator.deviceMemory || null }
        };
    }
    window._startupProfile = report;

    function acctKey() {
        var k = window._appUserKey || window._nasAccount || '';
        return String(k).replace(/[^A-Za-z0-9._-]/g, '');
    }
    function stamp() {
        var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
        return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
    }

    function finish(why) {
        if (S.done) return;
        S.done = true;
        clearInterval(probe); clearInterval(heapT); clearInterval(beT);
        // 감싼 것은 그대로 둔다(S.done 이면 곧장 원래 함수로 넘긴다) — 되감다가 다른 파일이 그 뒤에 감싼 것을 지우면 안 된다
        var rep = report();
        rep.끝난이유 = why;
        try {
            console.info('⏱ [시작 측정] 끝 — 요약', rep.요약);
            if (console.table) console.table(rep.작업.slice(0, 15));
            console.info('⏱ 전체: window._startupProfile()  ·  지난 기록: window._startupProfileHistory()');
        } catch (e) { /* 콘솔 실패 무시 */ }
        try {
            var hist = _parse(localStorage.getItem('gantt_startup_prof_v1') || '[]');
            hist.push(rep);
            while (hist.length > P.keepRuns) hist.shift();
            var txt = _stringify(hist);
            if (txt.length > 1500000) txt = _stringify(hist.slice(-2)); // 저장소 가득 차지 않게
            localStorage.setItem('gantt_startup_prof_v1', txt);
        } catch (e) { console.warn('[시작 측정] 로컬 저장 실패:', e.message); }
        // NAS 에도 한 부 — 사람이 따로 복사해 보내지 않아도 나중에 볼 수 있게. 실패해도 조용히(측정이 앱을 막으면 안 된다)
        var key = acctKey();
        if (key && window.nasAppFile && window._storageMode && window._storageMode() === 'nas') {
            window.nasAppFile.put('App_Config/StartupProfile/' + key + '__' + stamp() + '.json', _stringify(rep, null, 1))
                .then(function () { console.info('⏱ [시작 측정] NAS 에 저장: App_Config/StartupProfile/' + key + '__' + stamp() + '.json'); })
                .catch(function (e) { console.warn('[시작 측정] NAS 저장 실패(무시):', e && e.message); });
        }
    }
    window._startupProfileStop = function () { finish('manual'); return report(); };
    window._startupProfileHistory = function () { try { return _parse(localStorage.getItem('gantt_startup_prof_v1') || '[]'); } catch (e) { return []; } };
    // 창을 닫을 때 끝까지 못 갔어도 그때까지 것을 로컬에 남긴다(NAS 쓰기는 닫히는 중엔 안 기다린다)
    window.addEventListener('pagehide', function () { if (!S.done) finish('pagehide'); });
})();
