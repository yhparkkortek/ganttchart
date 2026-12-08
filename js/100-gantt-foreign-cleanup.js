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
                   pinned: '핀셋', human_placed: '사람이 배치', has_children: '하위 있음', no_subject: '제목 없음', self_not_in_index: '이 프로젝트가 색인에 없음', no_project: '열린 프로젝트 없음', no_file: '저장된 파일 아님' };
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
    (function wrapQa(tries) {
        var orig = window.sendGanttQaMessage;
        if (typeof orig !== 'function' || orig._gfcWrapped) { if (tries > 0 && typeof orig !== 'function') setTimeout(function () { wrapQa(tries - 1); }, 500); return; }
        window.sendGanttQaMessage = async function () {
            var input = document.getElementById('gantt-qa-input');
            var q = input ? input.value.trim() : '';
            if (!q || !C.qaPreview.test(q)) return orig.apply(this, arguments);
            var H = window._ganttQaHistory = window._ganttQaHistory || [];
            if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
            input.value = '';
            H.push({ role: 'user', text: q });
            var text;
            try { text = previewText(await window.ganttForeignCleanup({ dryRun: true, force: true })); }
            catch (e) { text = '⚠️ ' + T('미리보기 실패: ', 'Preview failed: ') + (e && e.message); }
            H.push({ role: 'ai', text: text, route: { cls: 'project', local: true } });
            if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
            if (input) input.focus();
        };
        window.sendGanttQaMessage._gfcWrapped = true;
        ['_gdWrapped', '_psWrapped', '_ddWrapped'].forEach(function (k) { if (orig[k]) window.sendGanttQaMessage[k] = orig[k]; });
    })(40);
})();
