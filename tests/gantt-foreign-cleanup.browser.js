/* ============================================================================
   tests/gantt-foreign-cleanup.browser.js — 🧹 다른 프로젝트 업무 자동 정리(js/100) 하네스 (2026-12-08)
   ----------------------------------------------------------------------------
   **빈 앱**(프로젝트 안 연 상태) 콘솔에 붙여넣고 `await __foreignCleanupTest()`.
   진짜로 도는 것: js/74 판정기(mailRouteJudge) · js/100 ganttForeignCleanup(후보 고르기·옮긴 뒤 빼기·기록).
   가짜는 경계만: 프로젝트 색인(_msLoadProjectIndex) · 다른 프로젝트 쓰기(_msAutoRegisterToProject — 호출만 셈) ·
     저장(saveToGoogleDrive) · 재계산/렌더 · 팀 배치 기록(_mailRoutes). 실제 프로젝트가 열려 있으면 거부한다.
   ⚠️ 스텁은 호출 **순서**가 아니라 **내용**(대상 fid·제목)으로 답한다.
   ============================================================================ */
window.__foreignCleanupTest = async function (opts) {
    opts = opts || {};
    if (window.currentDriveFileId && !opts.force) { console.error('실제 프로젝트가 열려 있습니다 — 빈 앱에서 돌리세요'); return { pass: 0, fail: 1 }; }
    const out = []; let pass = 0, fail = 0;
    const ok = (c, msg, extra) => { if (c) { pass++; out.push('✅ ' + msg); } else { fail++; out.push('❌ ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra).slice(0, 260) : '')); } };
    const C = (id, model, customer, inch, kws) => ({ drive_file_id: id, file_name: id + '.json', model, customer, inch, keywords: kws, excludeKeywords: [], assignee: 'x', team: '개발3팀' });
    const cands = [
        C('T1', '1641445-ALT1', 'LNW>STELLAR32', '32', ['STELLAR32', 'S32', 'MV315QHB-N41-A000']),
        C('S4', 'SHUFFLER', 'LNW>SHUFFLER', '4.3', ['SHUFFLER 4.3', '4.3" Shuffler', '1640994-ALT1']),
        C('K1', 'KGP-4', 'KONAMI>KGP-4', '55', ['KGP-4', 'C Curved'])
    ];
    const saved = { gd: window.globalData, ci: Object.assign({}, colIdx), fid: window.currentDriveFileId, pm: window.projectMeta,
        idx: window._msLoadProjectIndex, filt: window._msFilterCandidateProjects, reg: window._msAutoRegisterToProject, save: window.saveToGoogleDrive,
        recalc: window.recalculateSchedules, render: window.renderGantt, routes: window._mailRoutes, logc: window.logChange,
        logRaw: localStorage.getItem(window.GANTT_FOREIGN_CLEANUP.logKey) };
    const calls = []; let failFid = null, saves = 0, routes = [];
    window._msLoadProjectIndex = async () => cands;
    window._msFilterCandidateProjects = (x) => x;
    window._msAutoRegisterToProject = async (uid, task, fid, fname, mr) => { calls.push({ fid, subject: mr && mr.subject, name: task['업무명'] }); return fid === failFid ? { ok: false, reason: 'upload_failed' } : { ok: true }; };
    window.saveToGoogleDrive = async () => { saves++; return true; };
    window.recalculateSchedules = () => {}; window.renderGantt = () => {}; window.logChange = () => {};
    window._mailRoutes = () => routes;
    try {
        colIdx.content = 5; colIdx.status = 6; colIdx.start = 2; colIdx.plan = 3;
        const mk = (subject, extra) => { const r = ['', '', '2026-12-01', '2026-12-05', '', '[출처] ' + subject, '진행']; r._level = 4; r._origT4 = subject + ' ＊AI📧'; r._mailRaw = { subject, sender: 'a@customer.com', body2000: '', key: 'k_' + subject }; return Object.assign(r, extra || {}); };
        const head = ['h']; var l0 = ['PROTO']; l0._level = 0;
        const build = () => {
            const rows = {
                mine: mk('STELLAR32 Proto B DFM 회신'),
                other: mk('SHUFFLER 4.3 ESD 일정 공유'),
                konami: mk('KGP-4 C Curved 샘플 일정'),
                both: mk('STELLAR32 / SHUFFLER 4.3 공용 케이블'),
                vague: mk('샘플 일정 확인 부탁드립니다'),
                done: mk('SHUFFLER 4.3 완료 건'),
                pin: mk('SHUFFLER 4.3 핀셋 건', { _알림: true }),
                human: mk('SHUFFLER 4.3 사람이 놓은 건'),
                manual: (() => { const r = ['', '', '2026-12-01', '', '', 'SHUFFLER 4.3 손으로 적은 업무', '진행']; r._level = 4; return r; })()
            };
            rows.done[6] = '완료';
            window.globalData = [head, l0].concat(Object.values(rows));
            return rows;
        };
        window.currentDriveFileId = 'T1'; window.projectMeta = { 프로젝트명: 'STELLAR32' };
        routes = [{ type: 'placed', how: 'human', fid: 'T1', key: 'k_SHUFFLER 4.3 사람이 놓은 건', s: 'SHUFFLER 4.3 사람이 놓은 건' }];

        // 1. 미리보기 — 쓰기 없이 후보만
        let R = build();
        let res = await window.ganttForeignCleanup({ dryRun: true, force: true });
        const subs = res.list.map(x => x.subject).sort();
        ok(res.found === 2 && subs.join('|') === ['KGP-4 C Curved 샘플 일정', 'SHUFFLER 4.3 ESD 일정 공유'].sort().join('|'), '1-1 확실히 다른 프로젝트 2건만 후보(내 것·양쪽·애매·완료·핀셋·사람배치·손행 제외)', res.list);
        ok(calls.length === 0 && window.globalData.length === 11, '1-2 미리보기는 옮기지도 빼지도 않는다', { calls: calls.length, n: window.globalData.length });
        ok(res.skipped.status_changed === 1 && res.skipped.pinned === 1 && res.skipped.human_placed === 1, '1-3 완료·핀셋·사람 배치는 이유와 함께 건너뜀', res.skipped);
        ok((res.skipped.also_here || 0) + (res.skipped.not_sure || 0) + (res.skipped.belongs_here || 0) >= 3, '1-4 내 것·양쪽 언급·애매한 건은 손대지 않음', res.skipped);

        // 2. 실제 — 옮긴 뒤 빼기
        R = build(); calls.length = 0; saves = 0;
        res = await window.ganttForeignCleanup({ force: true, silent: true });
        ok(res.moved === 2 && res.removed === 2, '2-1 두 건을 옮기고 뺐다', res);
        ok(calls.some(c => c.fid === 'S4' && /ESD/.test(c.subject)) && calls.some(c => c.fid === 'K1'), '2-2 맞는 프로젝트(S4·K1)로 보냈다', calls);
        ok(calls.every(c => !/＊AI📧/.test(c.name)), '2-3 옮길 업무 이름에 ＊AI📧 꼬리를 두 번 붙이지 않는다', calls.map(c => c.name));
        ok(window.globalData.indexOf(R.other) === -1 && window.globalData.indexOf(R.konami) === -1, '2-4 그 두 행은 이 프로젝트에서 빠졌다');
        ok(['mine', 'both', 'vague', 'done', 'pin', 'human', 'manual'].every(k => window.globalData.indexOf(R[k]) !== -1), '2-5 나머지 행은 그대로');
        ok(saves === 1, '2-6 저장 한 번', saves);
        const log = window.ganttForeignCleanupLog().slice(-2);
        ok(log.length === 2 && log.every(l => l.fromFid === 'T1' && l.toFid && l.subject), '2-7 기록에 어디서→어디로·제목', log);

        // 3. 옮기기 실패면 빼지 않는다
        R = build(); calls.length = 0; failFid = 'S4';
        res = await window.ganttForeignCleanup({ force: true, silent: true });
        ok(res.failed === 1 && res.removed === 1 && window.globalData.indexOf(R.other) !== -1 && window.globalData.indexOf(R.konami) === -1, '3-1 S4 쓰기가 실패하면 그 행은 남고 K1 것만 빠진다', res);
        failFid = null;

        // 4. 끄기
        R = build(); calls.length = 0;
        localStorage.setItem(window.GANTT_FOREIGN_CLEANUP.offKey, '1');
        res = await window.ganttForeignCleanup({});
        localStorage.removeItem(window.GANTT_FOREIGN_CLEANUP.offKey);
        ok(res.skipped.off === 1 && calls.length === 0 && window.globalData.length === 11, '4-1 끄기 열쇠가 있으면 아무것도 안 한다', res.skipped);

        // 4-2. 제목만 본다 — 본문에만 다른 프로젝트 단서가 있으면 손대지 않는다(첫 실행 실측 사고)
        R = build(); calls.length = 0;
        const bodyOnly = mk('Weekly call minutes 회신'); bodyOnly._mailRaw.body2000 = '> quoted: SHUFFLER 4.3 ESD 일정 공유';
        window.globalData.push(bodyOnly);
        res = await window.ganttForeignCleanup({ dryRun: true, force: true });
        ok(!res.list.some(x => /Weekly/.test(x.subject)), '4-2 본문(인용)에만 다른 프로젝트 단서가 있는 메일은 후보가 아니다', res.list);

        // 5. 이 프로젝트가 색인에 없으면 판단하지 않는다
        R = build(); window.currentDriveFileId = 'ZZ';
        res = await window.ganttForeignCleanup({ force: true, silent: true });
        ok(res.skipped.self_not_in_index === 1 && res.removed === 0, '5-1 이 프로젝트가 후보에 없으면 손대지 않음', res.skipped);
        // 6. 되돌리기 — 정리 전 백업에서 빠진 행만 원래 자리에
        localStorage.removeItem(window.GANTT_FOREIGN_CLEANUP.logKey);
        window.currentDriveFileId = 'T1'; failFid = null;
        R = build();
        let uid = 0; window.globalData.forEach(r => { r._rowUid = 'u' + (uid++); });
        const before = window.globalData.slice();
        const ser = before.map(r => { const o = { data: Array.from(r) }; for (const k in r) if (k.charAt(0) === '_') o[k] = r[k]; return o; });
        const bakName = '백업_T1_20200101_0000.json';
        const savedNas = window.nasAppFile, savedRel = window._storageRelOfId;
        window._storageRelOfId = (id) => id === 'T1' ? '개발3팀/T1.json' : '';
        window.nasAppFile = { list: async (rel) => rel === 'Backups/개발3팀' ? [{ name: bakName }, { name: '백업_T1_29991231_2359.json' }] : [],
                              get: async (rel) => rel === 'Backups/개발3팀/' + bakName ? { globalData: ser } : null };
        try {
            res = await window.ganttForeignCleanup({ force: true, silent: true });
            ok(res.removed === 2, '6-1 정리로 2건 빠짐(준비)', res.removed);
            const afterClean = window.globalData.slice();
            let rr = await window.ganttForeignCleanupRestore({ dryRun: true, silent: true });
            ok(rr.ok && rr.restored === 2 && window.globalData.length === afterClean.length, '6-2 미리보기는 넣지 않고 2건이라고만', rr);
            ok(rr.backup === 'Backups/개발3팀/' + bakName, '6-3 정리 전 백업을 고른다(정리 뒤 시각 백업은 안 고름)', rr.backup);
            saves = 0;
            rr = await window.ganttForeignCleanupRestore({ silent: true });
            const uids = window.globalData.map(r => r._rowUid).join(',');
            ok(rr.restored === 2 && uids === before.map(r => r._rowUid).join(','), '6-4 두 행이 원래 자리로 돌아왔다(순서까지 같다)', uids);
            ok(window.globalData.indexOf(R.other) === -1 && window.globalData.some(r => r._rowUid === R.other._rowUid), '6-5 되살린 행은 백업의 행(새 객체)이다');
            ok(saves === 1 && rr.moved && Object.keys(rr.moved).length === 2, '6-6 저장 한 번 + 옮겨 간 곳 알려 줌', { saves, moved: rr.moved });
            rr = await window.ganttForeignCleanupRestore({ silent: true });
            ok(!rr.restored && window.globalData.length === before.length, '6-7 두 번 눌러도 더 넣지 않는다', rr);
            res = await window.ganttForeignCleanup({ dryRun: true, force: true });
            ok(res.found === 0 && res.skipped.restored === 2, '6-8 되살린 메일은 다시 정리 후보가 아니다', res.skipped);
            // 7. 다시 정리(제목 근거) — 되돌린 것 중 제목 근거만 다시 뺀다
            const L0 = window.ganttForeignCleanupLog();
            L0.forEach(l => { if (/ESD/.test(l.subject)) l.basis = 'subject_identifier'; else l.basis = 'identifier'; });
            localStorage.setItem(window.GANTT_FOREIGN_CLEANUP.logKey, JSON.stringify(L0));
            calls.length = 0;
            let rd = await window.ganttForeignCleanupRedo({ dryRun: true, silent: true });
            ok(rd.found === 1 && /ESD/.test(rd.list[0].subject) && calls.length === 0, '7-1 다시 정리 미리보기 — 제목 근거 1건만(본문 근거 KGP 는 아님)', rd.list);
            rd = await window.ganttForeignCleanupRedo({ silent: true });
            const RO = window.globalData.find(r => r._mailRaw && /ESD/.test(r._mailRaw.subject));
            ok(rd.removed === 1 && !RO && window.globalData.some(r => r._mailRaw && /KGP/.test(r._mailRaw.subject)), '7-2 다시 정리 — ESD 만 빠지고 KGP 는 남는다', rd);
            rd = await window.ganttForeignCleanupRedo({ dryRun: true, silent: true });
            ok(!rd.found, '7-3 한 번 하면 다시 안 잡힌다', rd);

            // 8. 사본 지우기 — 옮겨 간 프로젝트(K1)에서, 정리 전 백업에 없던 행만
            window.currentDriveFileId = 'K1';
            window._storageRelOfId = (id) => id === 'K1' ? '개발3팀/K1.json' : '';
            const kg = window.ganttForeignCleanupLog().filter(l => /KGP/.test(l.subject))[0];
            const old = mk('KGP-4 C Curved 샘플 일정'); old._rowUid = 'k_old';            // 원래부터 K1 에 있던 같은 메일 행
            const neu = mk('KGP-4 C Curved 샘플 일정'); neu._rowUid = 'k_new';            // 정리가 옮겨 넣은 사본
            const keep = mk('KGP-4 다른 메일'); keep._rowUid = 'k_keep';
            const kBak = [['h'], l0, old, keep].map(r => { const o = { data: Array.from(r) }; for (const k in r) if (k.charAt(0) === '_') o[k] = r[k]; return o; });
            window.globalData = [['h'], l0, old, keep, neu];
            window.nasAppFile = { list: async (rel) => rel === 'Backups/개발3팀' ? [{ name: '백업_K1_20200101_0000.json' }] : [],
                                  get: async (rel) => /백업_K1_20200101_0000/.test(rel) ? { globalData: kBak } : null };
            ok(kg && kg.toFid === 'K1', '8-0 준비 — KGP 기록이 K1 로 옮겼다고 적혀 있다', kg);
            let cp = await window.ganttForeignCleanupCopies({ dryRun: true, silent: true });
            ok(cp.ok && cp.removed === 1 && cp.kept === 1 && window.globalData.length === 5, '8-1 미리보기 — 새로 들어온 1건만, 원래 있던 행은 남김', cp);
            saves = 0;
            cp = await window.ganttForeignCleanupCopies({ silent: true });
            ok(cp.removed === 1 && window.globalData.indexOf(neu) === -1 && window.globalData.indexOf(old) !== -1 && window.globalData.indexOf(keep) !== -1 && saves === 1, '8-2 사본만 빠지고 저장 한 번', cp);
            cp = await window.ganttForeignCleanupCopies({ dryRun: true, silent: true });
            ok(cp.ok && !cp.removed && cp.entries === 0, '8-3 한 번 하면 다시 안 잡힌다', cp);
            window.globalData = [['h'], l0, old, keep, neu];
            const L1 = window.ganttForeignCleanupLog(); L1.forEach(l => delete l.copyRemovedAt); localStorage.setItem(window.GANTT_FOREIGN_CLEANUP.logKey, JSON.stringify(L1));
            window.nasAppFile = { list: async () => [], get: async () => null }; routes = [];
            cp = await window.ganttForeignCleanupCopies({ silent: true });
            ok(!cp.ok && window.globalData.length === 5, '8-4 정리 전 백업도 배치 기록도 없으면 아무것도 안 뺀다', cp);
            // 8-5 백업이 없으면 팀 배치 기록(정리 시각에 이 파일로 '새로 넣음')으로 — 기록 건수만큼만
            routes = [{ type: 'placed', how: 'auto', fid: 'K1', key: kg.key, at: kg.at, s: kg.subject }];
            cp = await window.ganttForeignCleanupCopies({ silent: true });
            ok(cp.ok && cp.mode === 'routes' && cp.removed === 1 && window.globalData.indexOf(neu) === -1 && window.globalData.indexOf(old) !== -1, '8-5 배치 기록 1건 → 같은 메일 행 중 뒤쪽 1건만 뺀다', cp);
            window.globalData = [['h'], l0, old, keep];
            const L2 = window.ganttForeignCleanupLog(); L2.forEach(l => delete l.copyRemovedAt); localStorage.setItem(window.GANTT_FOREIGN_CLEANUP.logKey, JSON.stringify(L2));
            routes = [{ type: 'placed', how: 'auto', fid: 'K1', key: kg.key, at: '2020-01-01T00:00:00Z', s: kg.subject }];
            cp = await window.ganttForeignCleanupCopies({ silent: true });
            ok(cp.removed === 0 && window.globalData.indexOf(old) !== -1, '8-6 정리 시각이 아닌 배치 기록은 증거가 아니다(원래 있던 행 남김)', cp);
        } finally { window.nasAppFile = savedNas; window._storageRelOfId = savedRel; }
    } catch (e) { ok(false, '예외: ' + (e && e.stack || e)); }
    finally {
        window.globalData = saved.gd; Object.assign(colIdx, saved.ci); window.currentDriveFileId = saved.fid; window.projectMeta = saved.pm;
        window._msLoadProjectIndex = saved.idx; window._msFilterCandidateProjects = saved.filt; window._msAutoRegisterToProject = saved.reg;
        window.saveToGoogleDrive = saved.save; window.recalculateSchedules = saved.recalc; window.renderGantt = saved.render;
        window._mailRoutes = saved.routes; window.logChange = saved.logc;
        if (saved.logRaw === null) localStorage.removeItem(window.GANTT_FOREIGN_CLEANUP.logKey); else localStorage.setItem(window.GANTT_FOREIGN_CLEANUP.logKey, saved.logRaw);
    }
    console.log(out.join('\n') + '\n' + pass + '/' + (pass + fail));
    return { pass, fail, out };
};
