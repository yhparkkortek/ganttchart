/* ============================================================================
   tests/mail-exclude-words.browser.js — 🚫 메일 제외 키워드 + 간트 검색 일괄 삭제 창 하네스 (2026-12-02)
   ----------------------------------------------------------------------------
   **빈 앱**(프로젝트 안 연 상태) 콘솔에 붙여넣고 `await __mailExcludeTest()`.
   · 1·2절: 판정기(js/74)·색인 항목(js/04c)을 진짜로 부른다 — 후보·메일은 합성.
   · 3절: 간트 검색 → 머리글 전체 선택 → [🗑️ 일괄 삭제] → 창(원인·단어) → [삭제] 를 **진짜 DOM 클릭**으로.
     globalData 를 합성 행으로 잠깐 바꾸고 끝나면 되돌린다. 가짜는 경계 셋: 저장(saveToGoogleDrive·_autoSave*),
     mailRouteCorrect(배분 기록 쓰기 — 호출만 센다), recalculateSchedules(렌더). 실제 프로젝트가 열려 있으면 거부한다.
   ============================================================================ */
window.__mailExcludeTest = async function (opts) {
    opts = opts || {};
    if (window.currentDriveFileId && !opts.force) { console.error('실제 프로젝트가 열려 있습니다 — 빈 앱에서 돌리세요'); return { pass: 0, fail: 1 }; }
    const out = []; let pass = 0, fail = 0;
    const ok = (c, msg, extra) => { if (c) { pass++; out.push('✅ ' + msg); } else { fail++; out.push('❌ ' + msg + (extra !== undefined ? ' — ' + JSON.stringify(extra).slice(0, 220) : '')); } };
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    const J = window.mailRouteJudge;

    // ── 1. 판정기 ─────────────────────────────────────────────────────────────
    const C = (id, model, customer, inch, kws, ex) => ({ drive_file_id: id, file_name: id + '.json', model, customer, inch, keywords: kws, excludeKeywords: ex || [], assignee: 'x', team: '개발3팀' });
    const base = () => [
        C('T1', '1641445-ALT1', 'LNW>STELLAR32', '32', ['STELLAR32', 'S32', 'MV315QHB-N41-A000']),
        C('S4', 'SHUFFLER', 'LNW>SHUFFLER', '4.3', ['SHUFFLER 4.3', '4.3" Shuffler', '1640994-ALT1']),
        C('K1', 'KGP-4', 'KONAMI>KGP-4', '55', ['KGP-4', 'C Curved'])
    ];
    const M = (subject, body) => ({ subject, body: body || '', sender: 'a@customer.com' });
    let cands = base(), j;
    j = J(M('STELLAR32 Proto B DFM 회신'), cands, null);
    ok(j.decision === 'auto' && j.target.drive_file_id === 'T1', '1-1 제외 단어 없으면 STELLAR32 → T1(기준)', j.basis);
    cands = base(); cands[0].excludeKeywords = ['Weekly'];
    j = J(M('STELLAR32 Weekly meeting minutes'), cands, null);
    ok(!(j.target && j.target.drive_file_id === 'T1') && j.excluded && j.excluded.T1, '1-2 T1 제외 단어 "Weekly" 가 제목에 있으면 T1 로 안 간다', { d: j.decision, t: j.target && j.target.drive_file_id, ex: j.excluded });
    j = J(M('STELLAR32 Weeklyreport'), cands, null);
    ok(j.decision === 'auto' && j.target.drive_file_id === 'T1', '1-3 낱말 경계 — "Weeklyreport" 안의 weekly 는 안 걸린다', j.basis);
    j = J(M('STELLAR32 sample', 'Re: weekly\n> quoted'), cands, null);
    ok(!(j.target && j.target.drive_file_id === 'T1'), '1-4 본문(답장 글이 없으면 본문)에 있어도 뺀다', j.target && j.target.drive_file_id);
    j = J(Object.assign(M('STELLAR32 sample', 'old quote: weekly'), { reply: 'Please check the sample.' }), cands, null);
    ok(j.decision === 'auto' && j.target.drive_file_id === 'T1', '1-5 답장 글(reply)이 있으면 인용된 본문은 안 본다', j.basis);
    cands = base(); cands[0].excludeKeywords = ['S32'];
    j = J(M('S32 cable sample'), cands, null);
    ok(!(j.decision === 'auto' && j.target && j.target.drive_file_id === 'T1'), '1-6 T1 키워드 S32 를 제외하면 "S32" 메일이 T1 으로 안 간다', j.basis);
    cands = base(); cands[0].excludeKeywords = ['shuffler'];
    const ai = { status: 'matched', candidates: [cands[0]], confidence: '상', matchBasis: 'ai', evidence: 'promote' };
    j = J(M('Shuffler 4.3 ESD 일정'), cands, ai);
    ok(!(j.target && j.target.drive_file_id === 'T1'), '1-7 AI 가 T1 을 골라도(근거 promote) 제외 단어가 있으면 T1 아님', { d: j.decision, t: j.target && j.target.drive_file_id });
    ok(j.target && j.target.drive_file_id === 'S4', '1-8 …그리고 맞는 프로젝트(S4)로는 그대로 간다', j.target && j.target.drive_file_id);
    const pre = window.mailRoutePreJudge(M('STELLAR32 Weekly minutes'), (function () { const c = base(); c[0].excludeKeywords = ['weekly']; return c; })());
    ok(!(pre && pre.target && pre.target.drive_file_id === 'T1'), '1-9 AI 전 사전 판정(mailRoutePreJudge)도 같은 규칙', pre && pre.target && pre.target.drive_file_id);

    // ── 2. 색인 항목 ──────────────────────────────────────────────────────────
    if (window.buildProjectIndexEntry) {
        const pm = { 고객사: 'LNW>STELLAR32', 모델명: 'STELLAR32', 메일키워드: 'S32, Shuffler, SL-1', 메일제외키워드: 'shuffler, 공지' };
        const e = window.buildProjectIndexEntry('fidX', 'X.json', pm, [], [], '', []);
        ok(Array.isArray(e.excludeKeywords) && e.excludeKeywords.join('|') === 'shuffler|공지', '2-1 색인 항목에 excludeKeywords', e.excludeKeywords);
        ok(e.keywords.indexOf('Shuffler') === -1 && e.keywords.indexOf('S32') !== -1, '2-2 매칭 키워드에서 같은 말(대소문자 무시)은 빠지고 나머지는 남는다', e.keywords);
    } else ok(false, '2 buildProjectIndexEntry 없음');

    // ── 3. 간트 검색 → 일괄 삭제 창 (진짜 클릭) ─────────────────────────────────
    //    빈 앱엔 열 정의·표가 없다 → 상세내용 열만 잠깐 정하고, 표는 행 번호만 가진 최소 tr 로 세운다
    //    (검색은 tbody 의 tr[data-row-index] 를 돌며 globalData 를 읽는다 — 판정·선택·창·삭제는 진짜 코드).
    const saved = { gd: window.globalData, pm: window.projectMeta, corr: window.mailRouteCorrect, recalc: window.recalculateSchedules, save: window.saveToGoogleDrive, render: window.renderTable, cc: colIdx.content };
    const tbodyEl = document.getElementById('table-body'); const tbodyOld = tbodyEl ? tbodyEl.innerHTML : '';
    if (colIdx.content === -1) colIdx.content = 5;
    const ci = colIdx;
    const corrCalls = [];
    try {
        window.saveToGoogleDrive = function () { return Promise.resolve(); };
        window.mailRouteCorrect = function (fid, mr, reason) { corrCalls.push({ fid, s: mr && mr.subject, reason }); return true; };
        window.recalculateSchedules = function () { /* 렌더 생략 — 빈 앱 */ };
        window.renderTable = function () { /* 렌더 생략 — 빈 앱 */ };
        window.projectMeta = { 메일제외키워드: 'oldword' };
        const exEl = document.getElementById('sum-mail-exclude'); const exOld = exEl ? exEl.value : null; if (exEl) exEl.value = 'oldword';
        const W = (ci.wbs != null ? ci.wbs : 1);
        const mk = (name, content, extra) => { const r = new Array(Math.max(12, (ci.content || 0) + 1)).fill(''); r._level = 1; r._origT1 = name; r[W] = name; if (ci.content != null) r[ci.content] = content || ''; return Object.assign(r, extra || {}); };
        const top = mk('GROUP', ''); top._level = 0; top._origDev = 'GROUP';
        const rows = [
            top,
            mk('ZEBRA 패널 일정 공유 ＊AI📧', '[출처] ZEBRA 패널 일정 [핵심내용] x', { _aiRegistered: true, _aiMatchBasis: '🧭 식별자 일치: zebrapanel, k99 · 🤖 ai', _mailRaw: { subject: 'ZEBRA 패널 일정', sender: 'a@x.com' } }),
            mk('ZEBRA 견적 회신 ＊AI📧', '[출처] ZEBRA 견적', { _aiRegistered: true, _aiMatchBasis: '🧭 식별자 일치: zebrapanel', _mailRaw: { subject: 'ZEBRA 견적', sender: 'b@x.com' } }),
            mk('ZEBRA 회의 메모', '사람이 적음'),
            mk('다른 업무 KEEP', '그대로')
        ];
        window.globalData = rows;
        if (tbodyEl) tbodyEl.innerHTML = rows.map((r, i) => '<tr data-row-index="' + i + '"><td class="no-td">' + (i + 1) + '</td><td>' + (r._origT1 || r._origDev) + '</td></tr>').join('');
        window.ganttSearchQuery('ZEBRA');
        await wait(150);
        window._ganttSearchToggleSelectAll(true);
        await wait(50);
        const bar = document.getElementById('gantt-ai-bulk-bar');
        ok(bar && bar.style.display === 'flex', '3-1 검색 후 전체 선택 → 일괄 처리 바가 뜬다', bar && bar.style.display);
        ok(!document.getElementById('gantt-ai-bulk-selall') && !document.getElementById('gantt-ai-bulk-dellearn') && !document.getElementById('gantt-ai-bulk-untag'), '3-2 전체 선택·오매칭 삭제+학습·AI 태그 해제 버튼은 없다');
        ok(!!document.getElementById('gantt-ai-bulk-del') && !!document.getElementById('gantt-ai-bulk-card'), '3-3 일괄 삭제·이슈 카드 버튼은 남아 있다');
        document.getElementById('gantt-ai-bulk-del').click();
        await wait(50);
        const ov = document.getElementById('gsdel-overlay');
        ok(ov && ov.style.display === 'flex', '3-4 [일괄 삭제] → 원인 창이 열린다(브라우저 confirm 아님)');
        const body = document.getElementById('gsdel-body');
        const txt = body ? body.innerText : '';
        ok(/식별자 일치: zebrapanel/.test(txt) && /2건/.test(txt), '3-5 원인이 묶여 보인다("식별자 일치: zebrapanel" 등)', txt.slice(0, 200));
        ok(/사람이 만든 업무/.test(txt), '3-6 메일 아닌 행은 "사람이 만든 업무"로', txt.slice(0, 300));
        const boxes = Array.from(body.querySelectorAll('[data-gsdel-w]'));
        const labelOf = (cb) => cb.parentElement.innerText;
        const zebraCb = boxes.find(cb => /^\s*ZEBRA/.test(labelOf(cb)));
        ok(zebraCb && zebraCb.checked, '3-7 검색어 ZEBRA 는 미리 체크', boxes.map(labelOf));
        const causeCb = boxes.find(cb => /zebrapanel/.test(labelOf(cb)));
        ok(causeCb && !causeCb.checked, '3-8 원인 단어(zebrapanel)는 체크 안 된 채 제안', boxes.map(labelOf));
        ok(/oldword/.test(txt), '3-9 이미 제외 중인 단어를 보여 준다');
        const corr = document.getElementById('gsdel-correct');
        ok(corr && corr.checked && /2건/.test(corr.parentElement.innerText), '3-10 메일 2건 "이 프로젝트 아님" 기록 체크(기본 켬)');
        document.getElementById('gsdel-extra').value = 'k99, x';
        document.getElementById('gsdel-go').click();
        await wait(80);
        ok(ov.style.display === 'none', '3-11 [삭제] 후 창이 닫힌다');
        const left = window.globalData.map(r => r._origT1 || r._origDev);
        ok(left.length === 2 && left.indexOf('다른 업무 KEEP') !== -1 && left.indexOf('GROUP') !== -1, '3-12 고른 3건만 지워지고 나머지는 남는다', left);
        ok(window.projectMeta.메일제외키워드 === 'oldword, ZEBRA, k99', '3-13 제외 단어 = 기존 + 체크한 것 + 직접 적은 것(2자 미만 버림)', window.projectMeta.메일제외키워드);
        if (exEl) ok(exEl.value === window.projectMeta.메일제외키워드, '3-14 Summary 칸도 같은 값(저장 때 칸을 다시 읽는다)', exEl.value);
        ok(corrCalls.length === 2 && corrCalls.every(c => c.reason === '간트 검색 일괄 삭제'), '3-15 메일 2건만 배분 기록에 "이 프로젝트 아님"', corrCalls);
        if (exEl) exEl.value = exOld;
    } catch (e) {
        ok(false, '3 예외: ' + (e && e.message));
    } finally {
        try { window.ganttSearchQuery(''); } catch (e) { /* 무시 */ }
        window.globalData = saved.gd; window.projectMeta = saved.pm; window.mailRouteCorrect = saved.corr; window.recalculateSchedules = saved.recalc; window.saveToGoogleDrive = saved.save; window.renderTable = saved.render;
        colIdx.content = saved.cc;
        if (tbodyEl) tbodyEl.innerHTML = tbodyOld;
    }
    console.log(out.join('\n'));
    console.log('결과: ' + pass + ' 통과 / ' + fail + ' 실패');
    return { pass, fail, out };
};
