// 🧪 js/110 평가셋 리플레이 하네스 — 브라우저 콘솔(앱 탭)에 붙여넣고 `await __evalReplayTest()`
//  가짜는 AI 호출 경계 하나(window._aiCallProvider — 내용으로 분기, 순서에 안 기댐)와 confirm·alert·비밀번호 확인뿐.
//  채택은 끝까지 가지 않는다(비밀번호 확인을 false 로 막아 팀 공용 프롬프트를 덮어쓰지 않는다). 평가셋은 합성이고 끝나면 원래대로 되돌린다.
window.__evalReplayTest = async function () {
  const R = []; const ok = (c, m) => R.push((c ? 'PASS ' : 'FAIL ') + m);
  const KEY = 'gantt_prompt_feedback', bak = localStorage.getItem(KEY);
  const sv = { call: window._aiCallProvider, conf: window.confirm, alrt: window.alert, vap: window.verifyAdminPassword, gap: window.EVAL_REPLAY_POLICY.gapMs };
  try {
    ok(typeof window.replayEvalSet === 'function', '모듈 로드');
    const mk = (i, owner) => ({ uid: 'fbT' + i, date: '2026-12-1' + i, rating: i === 2 ? 'good' : 'bad', promptVersion: 3,
      mailRaw: { subject: 's' + i, date: '2026-12-10', body2000: 'CASE' + i + ' 메일 본문 패널 휘도 저하 확인 요청' },
      aiResult: {}, userResult: { '업무명': '패널 휘도 저하 확인', '개발단계': 'ES', '담당구분': owner, '완료일': '2026-12-20', '상세내용': '[핵심내용] 패널 휘도 저하 원인 확인 요청' } });
    localStorage.setItem(KEY, JSON.stringify([mk(1, 'HW'), mk(2, 'ME'), mk(3, 'FW')]));
    let calls = 0;
    window._aiCallProvider = async (pk, prompt) => { calls++;
      const m = /CASE(\d)/.exec(prompt), i = +(m && m[1]); const owner = ({ 1: 'HW', 2: 'ME', 3: 'FW' })[i];
      const bad = /OLDTPL/.test(prompt) && i === 3;      // 옛 프롬프트는 3번 케이스 담당을 틀림
      const t = JSON.stringify({ '업무명': '패널 휘도 저하 확인', '개발단계': 'ES', '담당구분': bad ? 'ME' : owner, '완료일': '2026-12-20', '상세내용': '[핵심내용] 패널 휘도 저하 원인 확인 요청 건', '상태': '진행' });
      return { ok: true, data: { result: { candidates: [{ content: { parts: [{ text: t }] } }] } }, modelUsed: 'stub' }; };
    window.EVAL_REPLAY_POLICY.gapMs = 0;
    window.showImprovePreviewModal('분석', 'NEWTPL ${mailText}', [], 'OLDTPL ${mailText}', false, []);
    const btn = [...document.querySelectorAll('#prompt-improve-modal button')].find(b => /최근 \d+건으로 비교/.test(b.textContent));
    ok(!!btn && !!document.getElementById('improve-eval-box'), '미리보기 창에 회귀 검증 칸·버튼');
    btn.click();
    for (let k = 0; k < 40 && !/통과/.test(document.getElementById('improve-eval-box').textContent); k++) await new Promise(r => setTimeout(r, 100));
    const txt = document.getElementById('improve-eval-box').textContent;
    ok(/지금 2\/3 → 새 3\/3/.test(txt), '통과율 비교 표시');
    ok(calls === 6, 'Groq 호출 수 = 케이스×2 (' + calls + ')');
    ok(!/더 나쁩니다/.test(txt), '좋아졌을 땐 경고 없음');
    document.getElementById('improve-prompt-textarea').value = 'OLDTPL ${mailText}';
    document.getElementById('prompt-improve-modal')._origPrompt = 'NEWTPL ${mailText}';
    btn.click();
    for (let k = 0; k < 40 && !/새 2\/3/.test(document.getElementById('improve-eval-box').textContent); k++) await new Promise(r => setTimeout(r, 100));
    ok(/더 나쁩니다/.test(document.getElementById('improve-eval-box').textContent), '나빠지면 빨간 경고');
    let asked = 0, pw = 0; window.confirm = () => { asked++; return false; }; window.verifyAdminPassword = () => { pw++; return false; }; window.alert = () => {};
    await window.applyImprovedPrompt();
    ok(asked === 1 && pw === 0, '채택 확인을 거절하면 채택 단계로 안 감');
    document.getElementById('improve-prompt-textarea').value = 'OLDTPL 고침 ${mailText}'; asked = 0;
    await window.applyImprovedPrompt();
    ok(asked === 1 && pw === 0, '비교 뒤 고친 판은 다시 물음');
    const sc = window._evalScoreCase(null, { '업무명': 'a' }); ok(!sc.pass && sc.n === 1, '결과 없음 = 실패');
    const sc2 = window._evalScoreCase({ '업무명': 'x' }, {}); ok(!sc2.pass && sc2.n === 0, '정답 빈 케이스는 통과로 안 셈');
    window._aiCallProvider = sv.call;
    const savedKey = localStorage.getItem('groq_api_key'); if (savedKey) localStorage.removeItem('groq_api_key');
    const rr = await window.replayEvalSet('X ${mailText}', {}); if (savedKey) localStorage.setItem('groq_api_key', savedKey);
    ok(!!rr.fatal && rr.total <= 1, 'Groq 키 없으면 바로 멈춤(다른 제공사로 안 넘어감)');
    // ── B안: 팀 공용 NAS(가짜 메모리 NAS — 경계 nasAppFile·_storageMode·_dailyMyKey 만 바꿈) ──
    const svN = { naf: window.nasAppFile, mode: window._storageMode, key: window._dailyMyKey };
    const mem = {};
    window.nasAppFile = { get: async (rel, o) => mem[rel] === undefined ? null : (o && o.json ? JSON.parse(mem[rel]) : mem[rel]),
      put: async (rel, body) => { mem[rel] = typeof body === 'string' ? body : JSON.stringify(body); return { ok: true }; },
      list: async (rel) => Object.keys(mem).filter(k => k.indexOf(rel + '/') === 0).map(k => ({ name: k.slice(rel.length + 1), isdir: false })) };
    window._storageMode = () => 'nas'; window._dailyMyKey = () => 'tester';
    try {
      const F = window.EVAL_SHARE_POLICY.folder;
      // ① 남의 파일이 있고, 내 NAS 파일엔 옛 케이스 2건 — 내 브라우저엔 새 1건만(저장 공간이 지워졌던 경우)
      mem[F + '/other.json'] = JSON.stringify({ account: 'other', cases: [mk(5, 'HW'), mk(6, 'ME')].map((c, i) => Object.assign(c, { uid: 'o' + i })) });
      mem[F + '/tester.json'] = JSON.stringify({ account: 'tester', cases: [mk(7, 'HW'), mk(8, 'FW')].map((c, i) => Object.assign(c, { uid: 'old' + i })) });
      localStorage.setItem(KEY, JSON.stringify([Object.assign(mk(9, 'ME'), { uid: 'new0' })]));
      const up = await window._evalShareUpload();
      const mine = JSON.parse(mem[F + '/tester.json']).cases;
      ok(up.ok && mine.length === 3, '올리기는 NAS 의 내 옛 케이스와 합침(덮어쓰지 않음) — ' + mine.length + '건');
      ok(JSON.parse(localStorage.getItem(KEY)).length === 3, '지워졌던 브라우저에 합친 것이 되살아남');
      ok(!mem[F + '/other.json'].includes('tester'), '남의 파일은 안 건드림');
      // ② 바뀐 게 없으면 다시 안 씀
      const before = mem[F + '/tester.json']; const up2 = await window._evalShareUpload();
      ok(up2.ok && up2.wrote === false && mem[F + '/tester.json'] === before, '바뀐 게 없으면 안 씀');
      // ③ 팀 케이스 합치기 — 2명, 5건
      const team = await window._evalCasesTeam(50);
      ok(team.fromTeam && team.people === 2 && team.cases.length === 5, '팀 평가셋 = 2명 5건 (' + team.people + '명 ' + team.cases.length + '건)');
      // ④ NAS 의 내 파일을 못 읽으면 쓰지 않는다
      window.nasAppFile.get = async () => { throw new Error('읽기 실패'); };
      const wrote = mem[F + '/tester.json']; const up3 = await window._evalShareUpload();
      ok(!up3.ok && mem[F + '/tester.json'] === wrote, '내 NAS 파일을 못 읽으면 쓰지 않음(덮어쓰기 방지)');
      // ⑤ 드라이브 모드면 팀 공유 안 함(브라우저 것만)
      window._storageMode = () => 'drive';
      const loc = await window._evalCasesTeam(50); ok(!loc.fromTeam, 'NAS 모드가 아니면 브라우저 것만');
    } finally { window.nasAppFile = svN.naf; window._storageMode = svN.mode; window._dailyMyKey = svN.key; if (window._evalTeamCacheReset) window._evalTeamCacheReset(); }
  } catch (e) { R.push('FAIL 예외 ' + e.message); }
  finally {
    window._aiCallProvider = sv.call; window.confirm = sv.conf; window.alert = sv.alrt; window.verifyAdminPassword = sv.vap; window.EVAL_REPLAY_POLICY.gapMs = sv.gap;
    if (bak === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, bak);
    const m = document.getElementById('prompt-improve-modal'); if (m) m.style.display = 'none';
  }
  console.log(R.join('\n')); return R.filter(x => x.indexOf('PASS') === 0).length + '/' + R.length;
};
