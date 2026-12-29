// js/100-gantt-foreign-cleanup.js
// 🧹 [2026-12-08 사용자 요청 "다른 프로젝트 업무가 오배치되는데 (확실한)안정적으로 자동 삭제"]
//  열린 프로젝트의 메일 자동배치 행을 **지금 규칙의 결정론 판정기**(js/74 mailRouteJudge, AI 0회)로 다시 본다.
//  판정기가 **강한 근거**(고유 식별자 등, 데이터 GANTT_FOREIGN_CLEANUP.bases)로 "다른 프로젝트" 라고 하고,
//  이 프로젝트를 가리키는 단서는 하나도 없을 때만 —
//    ① 그 업무를 맞는 프로젝트로 **먼저 옮기고**(_msAutoRegisterToProject — 자동배치와 같은 길, 이미 있으면 '이미 배치됨')
//    ② 옮기기가 성공한 행만 여기서 뺀다. 옮기기가 실패하면 **그대로 둔다**(어느 프로젝트에도 없는 업무가 생기지 않게).
//  안 건드리는 것: 사람이 배치한 행(팀 배치 기록 how='human'·교정으로 이리 옮긴 것) · 사람이 상태를 바꾼 행 · 핀셋 켠 행 ·
//    하위 행이 있는 행 · 메일 원문(_mailRaw)이 없는 행(사람이 만든 행) · 판정이 대기·약한 근거인 행.
//  ⚠️ **지금 열린 프로젝트만** 고친다(다른 파일을 직접 고치면 그걸 열어 둔 앱이 되돌린다 — 2026-10-29). 프로젝트를 열고 10초 뒤 한 번.
//  되돌리기: Ctrl+Z(빠진 행이 돌아온다 — 옮긴 쪽에도 남아 있으니 둘 중 하나를 지울 것) · 기록: window.ganttForeignCleanupLog()
//  끄기: localStorage gantt_foreign_cleanup_off=1 또는 GANTT_FOREIGN_CLEANUP.enabled=false · 미리보기: await ganttForeignCleanup({dryRun:true})
(function () {
    'use strict';
    var T = function (ko, en) { return (window._t ? window._t(ko, en) : ko); };
    window.GANTT_FOREIGN_CLEANUP = window.GANTT_FOREIGN_CLEANUP || {
        enabled: true,
        // [2026-12-08 사용자 결정 "미리보기 먼저"] 프로젝트를 열 때 저절로 정리할지 — 미리보기로 후보를 확인한 뒤 켠다.
        //  끈 동안에도 미리보기(AI 문답 "다른 프로젝트 업무 미리보기")와 수동 실행은 된다.
        autoRun: false,
        // AI 문답 로컬 명령 — 미리보기(쓰기 없음). 어휘는 데이터
        qaPreview: /(다른\s*프로젝트\s*(업무|행)|오배치|잘못\s*(들어|배치)).*(미리\s*보기|점검|확인|찾아|보여|목록|뭐|있)/,
        qaMax: 40,
        offKey: 'gantt_foreign_cleanup_off',
        // 이 근거로 판정된 것만 "확실히 다른 프로젝트" 로 본다(subject_ 접두어는 떼고 비교).
        //  identifier = 다른 프로젝트 하나만의 고유 단서(모델·코드·고객모델명) · common_identifier = 공통 건이지만 관리번호가 한 프로젝트를 가리킴
        //  family_* · thread · customer_* · AI 근거는 넣지 않는다(형제·추정은 사람이 본다).
        bases: ['identifier', 'common_identifier'],
        // [2026-12-08 실측 — 첫 실행 76건 중 본문 근거 44건이 틀렸다] 본문엔 인용된 옛 메일·서명·참조 목록이 섞여
        //  'content'·'obsidiandigitalwheel' 같은 낱말로 STELLAR32 메일이 남의 프로젝트로 갔다. 그래서 **제목만** 보고 판정한다.
        subjectOnly: true,
        delayMs: 10000,       // 프로젝트를 열고 이만큼 뒤 — 자리 바로잡기(js/75, 4초)와 저장이 겹치지 않게
        maxPerRun: 30,        // 한 번에 옮기는 상한(그 이상은 다음에 열 때)
        logKey: 'gantt_foreign_cleanup_log_v1',
        logMax: 300
    };
    var C = window.GANTT_FOREIGN_CLEANUP;
    function off() {
        try { if (localStorage.getItem(C.offKey) === '1') return true; } catch (e) { /* 무시 */ }
        if (C.enabled === false) return true;
        try { if (localStorage.getItem((window.MAIL_ROUTING_POLICY || {}).offKey || 'gantt_mail_routing_off') === '1') return true; } catch (e2) { /* 무시 */ }
        return false;
    }
    function baseOf(b) { return String(b || '').replace(/^subject_/, ''); }
    function mailOf(row, ci) {
        var mr = row._mailRaw || {};
        if (C.subjectOnly !== false) return { subject: String(mr.subject || ''), sender: String(mr.sender || ''), body: '', refs: [] };
        var body = String(mr.body2000 || (ci.content !== -1 ? row[ci.content] : '') || '');
        if (window.APPROVAL_BODY_MARK && body.indexOf(window.APPROVAL_BODY_MARK) !== -1) body = body.slice(0, body.indexOf(window.APPROVAL_BODY_MARK));
        return { subject: String(mr.subject || ''), sender: String(mr.sender || ''), body: body, refs: mr.refs || [] };
    }
    function nameOf(row) {
        var v = '';
        ['_origT4', '_origT3', '_origT2', '_origT1', '_origDev'].some(function (f) { var x = String(row[f] || '').trim(); if (x) { v = x; return true; } return false; });
        return v.replace(/\s*＊AI📧\s*$/, '');
    }
    function taskOf(row, ci) {
        return {
            '업무명': nameOf(row) || String((row._mailRaw && row._mailRaw.subject) || T('새 업무', 'New task')),
            '상세내용': ci.content !== -1 ? String(row[ci.content] || '') : '',
            '시작일': row._aiOrigStart || (ci.start !== -1 ? row[ci.start] : '') || '',
            '완료일': row._aiOrigPlan || (ci.plan !== -1 ? row[ci.plan] : '') || '',
            '담당구분': row._담당구분 || '',
            '개발단계': '',
            'wbs레벨': row._level || 4,
            '_aiMeta': { confidence: row._aiConfidence || '', matchBasis: row._aiMatchBasis || '', keywords: row._aiMatchKeywords || [], snippet: row._aiSourceSnippet || '' }
        };
    }
    /** 사람이 이 프로젝트로 직접 보낸 메일인가 — 팀 배치 기록(js/74)에서 */
    function humanPlacedHere(mr, fid, routes) {
        var key = window.mailKeyOf ? window.mailKeyOf(mr) : '';
        var subj = String(mr.subject || '').slice(0, 200);
        return routes.some(function (e) {
            if (!e) return false;
            var same = (key && e.key === key) || (!key && subj && e.s === subj);
            if (!same) return false;
            return (e.type === 'placed' && e.how === 'human' && e.fid === fid) || (e.type === 'correct' && e.toFid === fid);
        });
    }
    /** 되돌리기(ganttForeignCleanupRestore)로 이 프로젝트에 다시 넣은 메일인가 — 다시 빼지 않는다 */
    function restoredHere(mr, fid) {
        var key = window.mailKeyOf ? window.mailKeyOf(mr) : '';
        return window.ganttForeignCleanupLog().some(function (l) { return l.restoredAt && l.fromFid === fid && ((key && l.key === key) || (!key && l.subject === String(mr.subject || '').slice(0, 200))); });
    }
    function sameFile(a, b) {
        if (!a || !b) return false;
        if (a === b) return true;
        var ra = window._storageRelOfId ? window._storageRelOfId(a) : '', rb = window._storageRelOfId ? window._storageRelOfId(b) : '';
        return !!(ra && ra === rb);
    }
    function logKeyOf(mr) { var k = window.mailKeyOf ? window.mailKeyOf(mr || {}) : ''; return k || ('s:' + String((mr && mr.subject) || '').slice(0, 200)); }
    function isLeaf(gd, i) { var n = gd[i + 1]; return !(n && typeof n._level === 'number' && typeof gd[i]._level === 'number' && n._level > gd[i]._level); }

    /** 판정만 — 지울 후보 목록. 쓰기는 안 한다. */
    async function findForeign(opts) {
        var res = { rows: [], looked: 0, skipped: {} };
        var skip = function (k) { res.skipped[k] = (res.skipped[k] || 0) + 1; };
        if (typeof globalData === 'undefined' || !globalData || globalData.length <= 2 || typeof colIdx === 'undefined' || !colIdx) { skip('no_project'); return res; }
        var fid = String(window.currentDriveFileId || '');
        if (!fid) { skip('no_file'); return res; }
        if (typeof window.mailRouteJudge !== 'function' || typeof window._msLoadProjectIndex !== 'function') { skip('no_judge'); return res; }
        var cands;
        try { cands = await window._msLoadProjectIndex(); if (window._msFilterCandidateProjects) cands = window._msFilterCandidateProjects(cands); } catch (e) { cands = []; }
        cands = (cands || []).filter(function (c) { return c && c.drive_file_id; });
        var me = cands.filter(function (c) { return c.drive_file_id === fid; })[0];
        if (!me) { skip('self_not_in_index'); return res; }   // 이 프로젝트가 후보에 없으면 "다른 곳" 을 판단할 수 없다
        var routes = window._mailRoutes ? window._mailRoutes() : [];
        var gd = globalData, ci = colIdx, BASES = {}; (C.bases || []).forEach(function (b) { BASES[b] = 1; });
        var fallback = (window.MAIL_AI_STATUS_POLICY && window.MAIL_AI_STATUS_POLICY.fallback) || '진행';
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row || !row._mailRaw || row._level === 0) continue;
            if (!(row._mailRaw.subject)) { skip('no_subject'); continue; }
            res.looked++;
            if (!isLeaf(gd, i)) { skip('has_children'); continue; }
            if (row._알림) { skip('pinned'); continue; }
            if (ci.status !== -1 && row[ci.status] && String(row[ci.status]) !== fallback) { skip('status_changed'); continue; }
            if (humanPlacedHere(row._mailRaw, fid, routes)) { skip('human_placed'); continue; }
            if (opts.onlyKeys) { if (!opts.onlyKeys[logKeyOf(row._mailRaw)]) { skip('not_selected'); continue; } }
            else if (restoredHere(row._mailRaw, fid)) { skip('restored'); continue; }
            var mail = mailOf(row, ci), j;
            try { j = window.mailRouteJudge(mail, cands, null); } catch (e) { skip('judge_error'); continue; }
            if (!j || j.decision !== 'auto' || !j.target) { skip('not_sure'); continue; }
            if (!BASES[baseOf(j.basis)]) { skip('weak_basis'); continue; }
            var targets = [j.target].concat(j.extra || []);
            if (targets.some(function (t) { return t.drive_file_id === fid; })) { skip('belongs_here'); continue; }
            // 이 프로젝트도 단서가 있는지 — 판정 대상을 빼고 다시 판정했을 때 이 프로젝트로 확정되면 '두 곳 다 언급' 이라 손대지 않는다
            var tIds = targets.map(function (t) { return t.drive_file_id; });
            var j2 = null;
            try { j2 = window.mailRouteJudge(mail, cands.filter(function (c) { return tIds.indexOf(c.drive_file_id) === -1; }), null); } catch (e) { j2 = null; }
            if (j2 && j2.decision === 'auto' && j2.target && j2.target.drive_file_id === fid) { skip('also_here'); continue; }
            if (j.target.drive_file_id === fid) { skip('belongs_here'); continue; }
            res.rows.push({ row: row, target: j.target, basis: j.basis, reason: j.reason || '', subject: mail.subject });
        }
        return res;
    }

    function logPush(items) {
        try {
            var L = JSON.parse(localStorage.getItem(C.logKey) || '[]');
            L = L.concat(items);
            if (L.length > C.logMax) L = L.slice(L.length - C.logMax);
            localStorage.setItem(C.logKey, JSON.stringify(L));
        } catch (e) { /* 꽉 참 — 기록 실패는 정리를 막지 않는다 */ }
    }
    window.ganttForeignCleanupLog = function () { try { return JSON.parse(localStorage.getItem(C.logKey) || '[]'); } catch (e) { return []; } };

    var _running = false;
    /** @returns {{looked, found, moved, removed, failed, skipped, dryRun, list}} */
    // 🚚 [2026-12-11 사용자 요청 "다른 프로젝트가 오매칭되어 자리를 잡고 있으면 어디서 어디로 이동할까요? 삭제할까요? 제안 칩"]
    //    AI 문답이 업무 한 줄(#G)을 보여 줄 때 같은 판정(강한 근거·사람 배치 제외·두 곳 다 언급 제외)을 그 줄 하나에만 돌린다 — 읽기만
    window._gfcVerdictForRow = async function (gi) {
        var row = (typeof globalData !== 'undefined' && globalData) ? globalData[gi] : null;
        if (!row || !row._mailRaw) return null;
        var keys = {}; keys[logKeyOf(row._mailRaw)] = 1;
        var f = await findForeign({ force: true, onlyKeys: keys });
        var hit = (f.rows || []).filter(function (x) { return x.row === row; })[0];
        (window._gfcVerdictCache = window._gfcVerdictCache || {})[gi] = hit ? { target: hit.target.file_name || hit.target.model || '', fid: hit.target.drive_file_id, basis: hit.basis, reason: hit.reason || '', key: logKeyOf(row._mailRaw) } : null;
        return hit ? { target: hit.target.file_name || hit.target.model || '', fid: hit.target.drive_file_id, basis: hit.basis, reason: hit.reason || '', key: logKeyOf(row._mailRaw) } : null;
    };
    window.ganttForeignCleanup = async function (opts) {
        opts = opts || {};
        var out = { looked: 0, found: 0, moved: 0, removed: 0, failed: 0, skipped: {}, dryRun: !!opts.dryRun, list: [] };
        if (off() && !opts.force) { out.skipped.off = 1; return out; }
        if (_running) { out.skipped.running = 1; return out; }
        _running = true;
        try {
            var fidAtStart = String(window.currentDriveFileId || '');
            var f = await findForeign(opts);
            out.looked = f.looked; out.skipped = f.skipped; out.found = f.rows.length;
            out.list = f.rows.map(function (x) { return { subject: x.subject, to: x.target.file_name || x.target.model || '', basis: x.basis, reason: x.reason }; });
            if (opts.dryRun || !f.rows.length) return out;
            if (typeof window._msAutoRegisterToProject !== 'function') { out.skipped.no_writer = 1; return out; }
            var todo = f.rows.slice(0, C.maxPerRun), done = [];
            // ① 맞는 프로젝트로 옮긴다 — 성공한 것만 ② 에서 뺀다
            await Promise.all(todo.map(function (x) {
                return window._msAutoRegisterToProject(null, taskOf(x.row, colIdx), x.target.drive_file_id, x.target.file_name, x.row._mailRaw, 0, false, {})
                    .then(function (r) { if (r && (r.ok || r.alreadyPlaced)) { done.push(x); out.moved++; } else out.failed++; })
                    .catch(function () { out.failed++; });
            }));
            // 옮기는 사이 사람이 다른 프로젝트를 열었으면 여기서 멈춘다(엉뚱한 표에서 빼지 않게)
            if (String(window.currentDriveFileId || '') !== fidAtStart) { out.skipped.project_changed = 1; return out; }
            if (!done.length) return out;
            var gd = globalData, stamp = new Date().toISOString(), logs = [];
            done.forEach(function (x) {
                var at = gd.indexOf(x.row);
                if (at > 0) {
                    gd.splice(at, 1); out.removed++;
                    logs.push({ at: stamp, fromFid: fidAtStart, fromName: (window.projectMeta && (window.projectMeta['프로젝트명'] || window.projectMeta['모델명'])) || '',
                                to: x.target.file_name || '', toFid: x.target.drive_file_id, subject: x.subject.slice(0, 200), basis: x.basis, reason: String(x.reason).slice(0, 200),
                                key: window.mailKeyOf ? window.mailKeyOf(x.row._mailRaw) : '' });
                }
            });
            if (!out.removed) return out;
            logPush(logs);
            var dest = {}; done.forEach(function (x) { var n = x.target.file_name || x.target.model || '?'; dest[n] = (dest[n] || 0) + 1; });
            var destTxt = Object.keys(dest).map(function (n) { return n + ' ' + dest[n] + T('건', ''); }).join(', ');
            var msgKo = '다른 프로젝트 업무 ' + out.removed + '건을 맞는 프로젝트(' + destTxt + ')로 옮기고 이 프로젝트에서 뺐습니다';
            try { if (typeof logChange === 'function') logChange(1, -1, '없음', msgKo); } catch (e) { /* 무시 */ }
            try { if (window.recalculateSchedules) window.recalculateSchedules(); } catch (e) { console.warn('[다른 프로젝트 업무 정리] 재계산 실패', e); }
            try { if (window.renderGantt) window.renderGantt(); } catch (e) { /* 다음 렌더 */ }
            var okSave = true;
            if (!opts.noSave && window.saveToGoogleDrive) {
                okSave = await window.saveToGoogleDrive({ suppressAlert: true });
                if (!okSave && window._saveLocalBackup) window._saveLocalBackup('foreign-cleanup-save-blocked');
            }
            out.saved = !!okSave;
            if (window.showToast && !opts.silent) {
                if (okSave) window.showToast(T('🧹 ' + msgKo + ' — 되돌리려면 Ctrl+Z',
                    '🧹 Moved ' + out.removed + ' tasks that belong to other projects (' + destTxt + ') and removed them here — Ctrl+Z to undo'), 'info', 9000);
                else window.showToast(T('⚠️ 화면에서는 뺐지만 저장되지 않았습니다 — 막힌 이유를 고친 뒤 저장하면 반영됩니다. (' + msgKo + ')',
                    '⚠️ Removed on screen but NOT saved — fix the blocker and save.'), 'error', 12000);
            }
            console.info('[다른 프로젝트 업무 정리]', JSON.stringify({ looked: out.looked, found: out.found, moved: out.moved, removed: out.removed, failed: out.failed, skipped: out.skipped }));
            return out;
        } finally { _running = false; }
    };

    // 프로젝트를 열 때(populateTabData) 한 번 — id 는 타이머가 울릴 때 읽는다(js/75 와 같은 이유: 열기가 id 를 나중에 바꾼다)
    (function hook() {
        var orig = window.populateTabData;
        if (typeof orig !== 'function') { setTimeout(hook, 500); return; }
        if (orig._gfcWrapped) return;
        var timer = null;
        window.populateTabData = function () {
            var r = orig.apply(this, arguments);
            if (!off() && C.autoRun) {
                if (timer) clearTimeout(timer);
                timer = setTimeout(function () {
                    timer = null;
                    if (!window.currentDriveFileId) return;
                    window.ganttForeignCleanup({}).catch(function (e) { console.warn('[다른 프로젝트 업무 정리] 실패:', e); });
                }, C.delayMs);
            }
            return r;
        };
        window.populateTabData._gfcWrapped = true;
    })();
    // 🔎 AI 문답 "다른 프로젝트 업무 미리보기" — 열린 프로젝트에서 정리 후보만 보여 준다(쓰기·AI 0회). 이미 정리한 기록도 같이.
    function previewText(res) {
        var L = [];
        var pn = (window.projectMeta && (window.projectMeta['프로젝트명'] || window.projectMeta['모델명'])) || String(window.currentDriveFileId || '');
        L.push('🧹 **' + T('다른 프로젝트 업무 미리보기', 'Other-project tasks preview') + '** — ' + pn + ' (' + T('지우지 않았습니다', 'nothing removed') + ')');
        L.push(T('메일 업무 ', 'Mail tasks ') + res.looked + T('건을 보고, 확실히 다른 프로젝트인 것 ', ' checked, certainly other project: ') + res.found + T('건', ''));
        if (res.found) {
            L.push('', '| # | ' + T('메일 제목', 'Subject') + ' | ' + T('옮길 곳', 'Move to') + ' | ' + T('근거', 'Reason') + ' |', '|---|---|---|---|');
            res.list.slice(0, C.qaMax).forEach(function (x, i) {
                var c = function (s) { return String(s || '').replace(/\|/g, '/').replace(/\s+/g, ' '); };
                L.push('| ' + (i + 1) + ' | ' + c(x.subject).slice(0, 80) + ' | ' + c(x.to) + ' | ' + c(x.reason).slice(0, 90) + ' |');
            });
            if (res.found > C.qaMax) L.push(T('…외 ', '… +') + (res.found - C.qaMax) + T('건', ''));
        }
        var SK = { not_sure: '판정 안 됨(대기)', weak_basis: '근거 약함(형제·추정)', belongs_here: '이 프로젝트 것', also_here: '이 프로젝트 단서도 있음', status_changed: '상태 바뀜',
                   pinned: '핀셋', restored: '되돌린 메일', human_placed: '사람이 배치', has_children: '하위 있음', no_subject: '제목 없음', self_not_in_index: '이 프로젝트가 색인에 없음', no_project: '열린 프로젝트 없음', no_file: '저장된 파일 아님' };
        var sk = Object.keys(res.skipped || {}).map(function (k) { return (SK[k] || k) + ' ' + res.skipped[k]; });
        if (sk.length) L.push('', T('손대지 않은 것: ', 'Left alone: ') + sk.join(' · '));
        var log = window.ganttForeignCleanupLog().filter(function (l) { return l.fromFid === String(window.currentDriveFileId || ''); });
        if (log.length) {
            // 이미 옮기고 뺀 것 — 전부 보여 준다(되돌릴지 사람이 정하게). 시각·제목·옮긴 곳·근거
            L.push('', T('ℹ️ 이 프로젝트에서 이미 정리한 기록 ', 'ℹ️ Already cleaned here: ') + log.length + T('건', ''), '', '| # | ' + T('시각', 'At') + ' | ' + T('메일 제목', 'Subject') + ' | ' + T('옮긴 곳', 'Moved to') + ' | ' + T('근거', 'Reason') + ' |', '|---|---|---|---|---|');
            var c2 = function (s) { return String(s || '').replace(/\|/g, '/').replace(/\s+/g, ' '); };
            log.forEach(function (l, i) { L.push('| ' + (i + 1) + ' | ' + String(l.at || '').slice(5, 16).replace('T', ' ') + ' | ' + c2(l.subject).slice(0, 70) + ' | ' + c2(l.to) + ' | ' + c2(l.reason).slice(0, 70) + ' |'); });
        }
        L.push('', C.autoRun ? T('자동 정리: 켜짐(프로젝트를 열 때)', 'Auto cleanup: ON') : T('자동 정리: 꺼짐 — 목록이 맞으면 켜 달라고 말씀해 주세요', 'Auto cleanup: OFF'));
        return L.join('\n');
    }
    // ↩ 되돌리기 — 이 프로젝트에서 정리한 행을 **정리 전 백업**에서 골라 다시 넣는다(2026-12-08 사용자 결정 "76건 전부 되돌리기").
    //  · 지금 열린 프로젝트만(다른 파일을 직접 고치지 않는다) · 백업은 이 파일의 `Backups/<팀>/백업_<이름>_YYYYMMDD_HHMM.json` 중
    //    첫 정리 **전** 가장 늦은 것(opts.backupRel 로 지정 가능) · 고르는 열쇠는 메일 열쇠(같은 메일의 업무가 여럿이라 열쇠마다 기록 건수만큼),
    //    지금 표에 같은 _rowUid 가 있으면 안 넣는다(멱등) · 자리는 백업에서 바로 앞이던 행 다음(없으면 그 앞, 끝까지 없으면 맨 끝)
    //  · 다른 프로젝트로 옮겨진 사본은 여기서 못 지운다(그 프로젝트를 열어야 한다) — 결과에 옮긴 곳별 건수를 돌려준다.
    function stampOf(name) { var m = /_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})\.json$/i.exec(name || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : 0; }
    /** 이 파일의 정리 전 백업 경로 — `Backups/<폴더>/백업_<이름>_YYYYMMDD_HHMM.json` 중 beforeTs 1분 전보다 이른 가장 늦은 것 */
    async function backupBefore(fid, beforeTs) {
        var fileRel = window._storageRelOfId ? window._storageRelOfId(fid) : '';
        if (!fileRel) return { reason: T('이 프로젝트 파일 경로를 모릅니다', 'unknown file path') };
        var parts = fileRel.split('/'), base = parts.pop().replace(/\.json$/i, ''), dir = 'Backups/' + parts.join('/');
        var items = await window.nasAppFile.list(dir);
        var pick = (items || []).map(function (it) { return String((it && (it.name || it.path)) || '').split('/').pop(); })
            .filter(function (n) { return n.indexOf('백업_' + base + '_') === 0 && stampOf(n) && stampOf(n) < beforeTs - 60000; })
            .sort(function (a, b) { return stampOf(b) - stampOf(a); })[0];
        return pick ? { rel: dir + '/' + pick } : { reason: T('정리 전 백업을 찾지 못했습니다(' + dir + ')', 'no backup before cleanup') };
    }
    function saveLog(all) { try { localStorage.setItem(C.logKey, JSON.stringify(all)); } catch (e) { /* 꽉 참 */ } }
    async function finish(msgKo, opts) {
        try { if (typeof logChange === 'function') logChange(1, -1, '없음', msgKo); } catch (e) { /* 무시 */ }
        try { if (window.recalculateSchedules) window.recalculateSchedules(); } catch (e) { console.warn('[다른 프로젝트 업무 정리] 재계산 실패', e); }
        try { if (window.renderGantt) window.renderGantt(); } catch (e) { /* 다음 렌더 */ }
        var okSave = true;
        if (!opts.noSave && window.saveToGoogleDrive) okSave = await window.saveToGoogleDrive({ suppressAlert: true });
        if (window.showToast && !opts.silent) window.showToast(okSave ? '🧹 ' + msgKo : T('⚠️ 화면에선 고쳤지만 저장되지 않았습니다 — 막힌 이유를 고친 뒤 저장하세요', '⚠️ Changed on screen but NOT saved'), okSave ? 'success' : 'error', 9000);
        return !!okSave;
    }

    /** 🧽 [2026-12-08 사용자 결정 "두 가지 다"] ① 옮겨 간 프로젝트에 남은 **틀린 사본** 지우기 — 지금 열린 프로젝트가 옮긴 곳(toFid)이고,
     *  되돌린(restoredAt) 정리 중 **본문 근거**(basis 가 subject_ 아닌 것 — 판정이 틀렸던 쪽)만. 같은 메일 열쇠의 행 가운데
     *  **정리 전 백업에 없던 행**(_rowUid)만 뺀다 — 그 프로젝트에 원래 있던 같은 메일 행은 안 건드린다. 백업이 없으면 아무것도 안 뺀다. */
    window.ganttForeignCleanupCopies = async function (opts) {
        opts = opts || {};
        var out = { ok: false, removed: 0, kept: 0, noUid: 0, entries: 0, backup: '', dryRun: !!opts.dryRun, list: [] };
        var fid = String(window.currentDriveFileId || '');
        if (!fid || typeof globalData === 'undefined' || !globalData || globalData.length < 2) { out.reason = T('열린 프로젝트가 없습니다', 'no open project'); return out; }
        var all = window.ganttForeignCleanupLog();
        var mine = all.filter(function (l) { return sameFile(l.toFid, fid) && l.restoredAt && !/^subject_/.test(String(l.basis || '')) && !l.copyRemovedAt; });
        out.entries = mine.length;
        if (!mine.length) { out.ok = true; out.reason = T('이 프로젝트에 지울 사본 기록이 없습니다', 'no copies recorded for this project'); return out; }
        if (!window.nasAppFile) { out.reason = T('NAS 저장소가 아닙니다', 'not NAS storage'); return out; }
        var times = mine.map(function (l) { return Date.parse(l.at) || 0; }).filter(Boolean);
        var first = Math.min.apply(null, times), last = Math.max.apply(null, times);
        var gd = globalData, drop = [];
        var need = {}; mine.forEach(function (l) { var k = l.key || ('s:' + l.subject); need[k] = (need[k] || 0) + 1; });
        var bk = opts.backupRel ? { rel: opts.backupRel } : await backupBefore(fid, first);
        if (bk.rel && !opts.useRoutes) {
            out.backup = bk.rel; out.mode = 'backup';
            var doc = await window.nasAppFile.get(bk.rel, { json: true });
            var bRows = doc && window._deserializeGlobalDataForMerge ? window._deserializeGlobalDataForMerge(doc.globalData) : null;
            if (!bRows || bRows.length < 2) { out.reason = T('백업을 읽지 못했습니다: ', 'cannot read backup: ') + bk.rel; return out; }
            var had = {}; bRows.forEach(function (r) { if (r && r._rowUid) had[r._rowUid] = 1; });
            for (var i = 1; i < gd.length; i++) {
                var r = gd[i]; if (!r || !r._mailRaw) continue;
                var k = logKeyOf(r._mailRaw);
                if (!need[k]) continue;
                if (!r._rowUid) { out.noUid++; continue; }                 // 언제 생긴 행인지 모르면 안 뺀다
                if (had[r._rowUid]) { out.kept++; continue; }               // 정리 전에도 있던 행 — 원래 이 프로젝트 것
                need[k]--; drop.push(r);
                out.list.push(String(r._mailRaw.subject || '').slice(0, 80));
            }
        } else {
            // 📒 [2026-12-08 실측 — 옮겨 간 15곳 중 13곳에 정리 전 백업이 없었다] 팀 배치 기록(js/74 MailRoutes)이 증거다:
            //  정리가 옮길 때 그 프로젝트에 같은 메일이 **없어서 새로 넣었을 때만** 'placed'(auto)가 적힌다(이미 있으면 '이미 배치됨' — 기록 없음).
            //  그래서 정리 시각(첫 기록 2분 전 ~ 마지막 기록 5분 뒤)에 이 파일·이 메일 열쇠로 적힌 placed 건수만큼만 뺀다(같은 열쇠 행 중 뒤쪽부터).
            var routes = window._mailRoutes ? window._mailRoutes() : [];
            if (!routes.length) { out.reason = (bk.reason || '') + T(' · 팀 배치 기록도 아직 못 읽었습니다(잠시 뒤 다시)', ' · team placement records not loaded yet'); return out; }
            out.mode = 'routes';
            var placed = {};
            routes.forEach(function (e) {
                if (!e || e.type !== 'placed' || e.how === 'human' || !sameFile(e.fid, fid)) return;
                var t = Date.parse(e.at || 0); if (!(t >= first - 120000 && t <= last + 300000)) return;
                var k2 = e.key || ('s:' + String(e.s || '').slice(0, 200)); placed[k2] = (placed[k2] || 0) + 1;
            });
            var byKey = {};
            for (var i2 = 1; i2 < gd.length; i2++) { var r2 = gd[i2]; if (!r2 || !r2._mailRaw) continue; var k3 = logKeyOf(r2._mailRaw); if (need[k3]) (byKey[k3] = byKey[k3] || []).push(r2); }
            Object.keys(need).forEach(function (k4) {
                var rowsK = byKey[k4] || [], n = Math.min(need[k4], placed[k4] || 0, rowsK.length);
                out.kept += rowsK.length - n;
                rowsK.slice(rowsK.length - n).forEach(function (r4) { drop.push(r4); out.list.push(String(r4._mailRaw.subject || '').slice(0, 80)); });
            });
            out.backup = T('(정리 전 백업 없음 — 팀 배치 기록으로 판단)', '(no backup — judged by team placement records)');
        }
        out.ok = true;
        if (opts.dryRun || !drop.length) { out.removed = drop.length; return out; }
        drop.forEach(function (r) { var at = gd.indexOf(r); if (at > 0) { gd.splice(at, 1); out.removed++; } });
        var stamp = new Date().toISOString();
        all.forEach(function (l) { if (mine.indexOf(l) !== -1) l.copyRemovedAt = stamp; });
        saveLog(all);
        out.saved = await finish('잘못 옮겨 온 다른 프로젝트 업무 ' + out.removed + '건을 뺐습니다(' + (out.mode === 'backup' ? '정리 전 백업 ' + bk.rel.split('/').pop() + ' 에 없던 행만' : '정리가 새로 넣었다고 팀 배치 기록에 남은 행만') + ')', opts);
        return out;
    };

    /** ② 제목 근거로 맞게 옮겼던 것(basis subject_*)을 되돌리기로 다시 넣었으니, 원래 프로젝트에서 **다시 뺀다**.
     *  같은 판정 경로(ganttForeignCleanup)를 그 메일들로만 좁혀 돈다 — 사람 배치·상태 변경·핀셋 등 안전장치는 그대로. 옮긴 곳엔 이미 있다(이미 배치됨). */
    window.ganttForeignCleanupRedo = async function (opts) {
        opts = opts || {};
        var fid = String(window.currentDriveFileId || '');
        var all = window.ganttForeignCleanupLog();
        var mine = all.filter(function (l) { return l.fromFid === fid && l.restoredAt && /^subject_/.test(String(l.basis || '')) && !l.recleanedAt; });
        if (!mine.length) return { found: 0, removed: 0, list: [], skipped: {}, reason: T('다시 정리할 제목 근거 기록이 없습니다', 'nothing to redo'), dryRun: !!opts.dryRun };
        var keys = {}; mine.forEach(function (l) { keys[l.key || ('s:' + l.subject)] = 1; });
        var res = await window.ganttForeignCleanup({ force: true, dryRun: !!opts.dryRun, silent: !!opts.silent, noSave: !!opts.noSave, onlyKeys: keys });
        if (!opts.dryRun && res.removed) {
            var stamp = new Date().toISOString(), fresh = window.ganttForeignCleanupLog();
            fresh.forEach(function (l) { if (l.fromFid === fid && l.restoredAt && /^subject_/.test(String(l.basis || '')) && !l.recleanedAt && keys[l.key || ('s:' + l.subject)]) l.recleanedAt = stamp; });
            saveLog(fresh);
        }
        res.entries = mine.length;
        return res;
    };

    window.ganttForeignCleanupRestore = async function (opts) {
        opts = opts || {};
        var out = { ok: false, restored: 0, already: 0, missing: 0, backup: '', moved: {} };
        var fid = String(window.currentDriveFileId || '');
        if (!fid || typeof globalData === 'undefined' || !globalData || globalData.length < 2) { out.reason = T('열린 프로젝트가 없습니다', 'no open project'); return out; }
        var all = window.ganttForeignCleanupLog();
        var mine = all.filter(function (l) { return l.fromFid === fid && !l.restoredAt; });
        if (!mine.length) { out.reason = T('이 프로젝트에서 되돌릴 정리 기록이 없습니다', 'nothing to restore here'); return out; }
        if (!window.nasAppFile) { out.reason = T('NAS 저장소가 아닙니다', 'not NAS storage'); return out; }
        var rel = opts.backupRel || '';
        if (!rel) {
            var fileRel = window._storageRelOfId ? window._storageRelOfId(fid) : '';
            if (!fileRel) { out.reason = T('이 프로젝트 파일 경로를 모릅니다', 'unknown file path'); return out; }
            var parts = fileRel.split('/'), base = parts.pop().replace(/\.json$/i, ''), dir = 'Backups/' + parts.join('/');
            var first = Math.min.apply(null, mine.map(function (l) { return Date.parse(l.at) || Infinity; }));
            var items = await window.nasAppFile.list(dir);
            var pick = (items || []).map(function (it) { return String((it && (it.name || it.path)) || '').split('/').pop(); })
                .filter(function (n) { return n.indexOf('백업_' + base + '_') === 0 && stampOf(n) && stampOf(n) < first - 60000; })
                .sort(function (a, b) { return stampOf(b) - stampOf(a); })[0];
            if (!pick) { out.reason = T('정리 전 백업을 찾지 못했습니다(' + dir + ')', 'no backup before cleanup'); return out; }
            rel = dir + '/' + pick;
        }
        out.backup = rel;
        var doc = await window.nasAppFile.get(rel, { json: true });
        var rows = doc && window._deserializeGlobalDataForMerge ? window._deserializeGlobalDataForMerge(doc.globalData) : null;
        if (!rows || rows.length < 2) { out.reason = T('백업을 읽지 못했습니다: ', 'cannot read backup: ') + rel; return out; }
        // 열 위치가 다르면 머리글 이름으로 맞춘다
        var curH = (globalData[0] || []).map(String), bakH = (rows[0] || []).map(String);
        var same = curH.length === bakH.length && curH.every(function (h, i) { return h === bakH[i]; });
        var remap = function (r) {
            if (same) return r;
            var n = curH.map(function (h) { var k = bakH.indexOf(h); return k === -1 ? '' : r[k]; });
            Object.keys(r).forEach(function (k) { if (k.charAt(0) === '_') n[k] = r[k]; });
            return n;
        };
        var gd = globalData, haveUid = {};
        gd.forEach(function (r) { if (r && r._rowUid) haveUid[r._rowUid] = 1; });
        var need = {}, byKeyLog = {};
        mine.forEach(function (l) { var k = l.key || ('s:' + l.subject); need[k] = (need[k] || 0) + 1; (byKeyLog[k] = byKeyLog[k] || []).push(l); });
        var put = [];
        for (var i = 1; i < rows.length; i++) {
            var r = rows[i]; if (!r || !r._mailRaw) continue;
            var k = (window.mailKeyOf ? window.mailKeyOf(r._mailRaw) : '');
            var kk = need[k] ? k : (need['s:' + String(r._mailRaw.subject || '').slice(0, 200)] ? 's:' + String(r._mailRaw.subject || '').slice(0, 200) : '');
            if (!kk || !need[kk]) continue;
            if (r._rowUid && haveUid[r._rowUid]) { out.already++; continue; }   // 같은 메일의 다른 업무(안 빠진 것) — 세지 않고 지나간다
            need[kk]--;
            put.push({ row: remap(r), bi: i });   // 앞 행은 넣을 때 찾는다(연달아 빠진 행은 앞서 되살린 행 다음으로)
        }
        Object.keys(need).forEach(function (k) { out.missing += Math.max(0, need[k]); });
        if (!put.length) { out.ok = true; out.reason = T('되돌릴 행이 이미 모두 있습니다', 'all already present'); return out; }
        if (opts.dryRun) { out.ok = true; out.restored = put.length; out.dryRun = true; return out; }
        put.forEach(function (x) {
            var at = gd.length, prev = null;
            for (var b = x.bi - 1; b >= 1; b--) { if (rows[b] && rows[b]._rowUid && haveUid[rows[b]._rowUid]) { prev = rows[b]._rowUid; break; } }
            if (prev) { for (var j = 1; j < gd.length; j++) { if (gd[j] && gd[j]._rowUid === prev) { at = j + 1; break; } } }
            gd.splice(at, 0, x.row);
            if (x.row._rowUid) haveUid[x.row._rowUid] = 1;
            out.restored++;
        });
        var stamp = new Date().toISOString();
        all.forEach(function (l) { if (l.fromFid === fid && !l.restoredAt) { l.restoredAt = stamp; out.moved[l.to] = (out.moved[l.to] || 0) + 1; } });
        try { localStorage.setItem(C.logKey, JSON.stringify(all)); } catch (e) { /* 꽉 참 */ }
        var msgKo = '다른 프로젝트 업무 정리를 되돌려 ' + out.restored + '건을 다시 넣었습니다(백업 ' + rel.split('/').pop() + ')';
        try { if (typeof logChange === 'function') logChange(1, -1, '없음', msgKo); } catch (e) { /* 무시 */ }
        try { if (window.recalculateSchedules) window.recalculateSchedules(); } catch (e) { console.warn('[정리 되돌리기] 재계산 실패', e); }
        try { if (window.renderGantt) window.renderGantt(); } catch (e) { /* 다음 렌더 */ }
        var okSave = true;
        if (!opts.noSave && window.saveToGoogleDrive) okSave = await window.saveToGoogleDrive({ suppressAlert: true });
        out.saved = !!okSave; out.ok = true;
        if (window.showToast && !opts.silent) window.showToast(okSave ? '↩ ' + msgKo : T('⚠️ 화면에선 되돌렸지만 저장되지 않았습니다 — 막힌 이유를 고친 뒤 저장하세요', '⚠️ Restored on screen but NOT saved'), okSave ? 'success' : 'error', 9000);
        return out;
    };
    function copiesText(r) {
        var pn = (window.projectMeta && (window.projectMeta['프로젝트명'] || window.projectMeta['모델명'])) || '';
        if (!r.ok) return '⚠️ ' + T('사본을 지우지 못했습니다: ', 'Could not remove copies: ') + (r.reason || '') + ' — ' + pn;
        var L = ['🧽 **' + T('잘못 옮겨 온 사본 지우기', 'Remove wrongly moved copies') + '**' + (r.dryRun ? T(' (미리보기)', ' (preview)') : '') + ' — ' + pn];
        if (r.reason) L.push(r.reason);
        if (r.backup) L.push(T('비교한 백업: ', 'Backup: ') + r.backup);
        L.push(T('기록 ', 'Records ') + r.entries + T('건 · ', ' · ') + (r.dryRun ? T('뺄 행 ', 'to remove ') : T('뺀 행 ', 'removed ')) + r.removed + T('건 · 원래 있던 행(안 뺌) ', ' · already there before (kept) ') + r.kept + T('건', '') + (r.noUid ? T(' · 생긴 때를 몰라 안 뺌 ', ' · unknown age (kept) ') + r.noUid : ''));
        if (r.saved === false) L.push(T('⚠️ 저장되지 않았습니다', '⚠️ Not saved'));
        (r.list || []).slice(0, 30).forEach(function (s, i) { L.push((i + 1) + '. ' + s); });
        return L.join('\n');
    }
    function redoText(r) {
        var L = ['🧹 **' + T('제목 근거 업무 다시 정리', 'Redo subject-based cleanup') + '**' + (r.dryRun ? T(' (미리보기 — 빼지 않았습니다)', ' (preview)') : '')];
        if (r.reason) L.push(r.reason);
        L.push(T('기록 ', 'Records ') + (r.entries || 0) + T('건 · 후보 ', ' · candidates ') + (r.found || 0) + T('건', '') + (r.dryRun ? '' : T(' · 옮김 확인 ', ' · moved ') + (r.moved || 0) + T(' · 뺌 ', ' · removed ') + (r.removed || 0) + (r.failed ? T(' · 실패(남김) ', ' · failed (kept) ') + r.failed : '')));
        if ((r.list || []).length) {
            L.push('', '| # | ' + T('메일 제목', 'Subject') + ' | ' + T('옮길 곳', 'To') + ' | ' + T('근거', 'Reason') + ' |', '|---|---|---|---|');
            r.list.forEach(function (x, i) { var c = function (s) { return String(s || '').replace(/\|/g, '/').replace(/\s+/g, ' '); }; L.push('| ' + (i + 1) + ' | ' + c(x.subject).slice(0, 80) + ' | ' + c(x.to) + ' | ' + c(x.reason).slice(0, 80) + ' |'); });
        }
        var sk = Object.keys(r.skipped || {}).filter(function (k) { return k !== 'not_selected'; }).map(function (k) { return k + ' ' + r.skipped[k]; });
        if (sk.length) L.push('', T('손대지 않은 것: ', 'Left alone: ') + sk.join(' · '));
        return L.join('\n');
    }
    function restoreText(r) {
        if (!r.ok) return '⚠️ ' + T('되돌리지 못했습니다: ', 'Could not restore: ') + (r.reason || '');
        var L = ['↩ **' + T('다른 프로젝트 업무 정리 되돌리기', 'Undo other-project cleanup') + '**' + (r.dryRun ? T(' (미리보기)', ' (preview)') : '')];
        L.push(T('백업: ', 'Backup: ') + (r.backup || '-'));
        L.push(T('다시 넣음 ', 'Restored ') + r.restored + T('건 · 같은 메일의 남아 있던 행 ', ' · rows of the same mail already there ') + r.already + T('건 · 백업에도 없음 ', ' · not in backup ') + r.missing + T('건', ''));
        if (r.saved === false) L.push(T('⚠️ 저장되지 않았습니다 — 막힌 이유를 고친 뒤 저장하세요', '⚠️ Not saved'));
        var mv = Object.keys(r.moved || {});
        if (mv.length) L.push('', T('옮겨 갔던 사본은 그 프로젝트에 남아 있습니다(열어서 지워야 합니다): ', 'Copies remain in: ') + mv.map(function (n) { return n + ' ' + r.moved[n]; }).join(', '));
        if (r.reason) L.push(r.reason);
        return L.join('\n');
    }
    C.qaCopies = C.qaCopies || /(잘못\s*옮긴|옮겨\s*간|잘못\s*들어온)\s*(업무\s*)?사본/;
    C.qaRedo = C.qaRedo || /(다른\s*프로젝트\s*업무|오배치)\s*(정리\s*)?다시\s*정리/;
    C.qaRestore = C.qaRestore || /(다른\s*프로젝트\s*(업무|행)|오배치)\s*(정리\s*)?(되돌|복구|복원|원래대로)/;
    (function wrapQa(tries) {
        var orig = window.sendGanttQaMessage;
        if (typeof orig !== 'function' || orig._gfcWrapped) { if (tries > 0 && typeof orig !== 'function') setTimeout(function () { wrapQa(tries - 1); }, 500); return; }
        window.sendGanttQaMessage = async function () {
            var input = document.getElementById('gantt-qa-input');
            var q = input ? input.value.trim() : '';
            var isCopies = q && C.qaCopies.test(q), isRedo = !isCopies && q && C.qaRedo.test(q);
            var isRestore = !isCopies && !isRedo && q && C.qaRestore.test(q);
            if (!q || (!isCopies && !isRedo && !isRestore && !C.qaPreview.test(q))) return orig.apply(this, arguments);
            var dry = /미리\s*보기|확인만/.test(q);
            var H = window._ganttQaHistory = window._ganttQaHistory || [];
            if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
            input.value = '';
            H.push({ role: 'user', text: q });
            var text;
            try { text = isCopies ? copiesText(await window.ganttForeignCleanupCopies({ dryRun: dry, silent: true }))
                       : isRedo ? redoText(await window.ganttForeignCleanupRedo({ dryRun: dry, silent: true }))
                       : isRestore ? restoreText(await window.ganttForeignCleanupRestore({ dryRun: /미리\s*보기|확인만/.test(q), silent: true })) : previewText(await window.ganttForeignCleanup({ dryRun: true, force: true })); }
            catch (e) { text = '⚠️ ' + T('미리보기 실패: ', 'Preview failed: ') + (e && e.message); }
            H.push({ role: 'ai', text: text, route: { cls: 'project', local: true } });
            if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
            if (input) input.focus();
        };
        Object.keys(orig).forEach(function (k) { if (!(k in window.sendGanttQaMessage)) window.sendGanttQaMessage[k] = orig[k]; });   // 앞 표시를 잃으면 뒤에 붙는 기능이 영영 기다린다
        window.sendGanttQaMessage._gfcWrapped = true;
        ['_gdWrapped', '_psWrapped', '_ddWrapped'].forEach(function (k) { if (orig[k]) window.sendGanttQaMessage[k] = orig[k]; });
    })(40);
})();
