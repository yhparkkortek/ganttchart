// 📘 문답 교훈 노트(js/145) — 가짜는 경계 셋(NAS 파일·AI 호출·문답 원래 입구), 나머지는 진짜. node tests/qa-lessons.test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), noop = () => { };
const nas = {}, inp = { value: '' }, H = []; let ai = null, asked = 0;
const w = { console, setTimeout: (f, ms) => (ms > 5000 ? 0 : setTimeout(f, 0)), localStorage: { getItem: () => null }, document: { getElementById: () => inp }, _ganttQaHistory: H, _renderGanttQaMessages: noop, _appUserKey: 'hong',
    nasAppFile: { list: async f => Object.keys(nas).filter(k => k.startsWith(f + '/')).map(k => ({ name: k.split('/').pop() })), get: async k => nas[k] ? JSON.parse(nas[k]) : null, put: async (k, v) => { nas[k] = JSON.stringify(v); } },
    getActiveAiKey: () => 'k', callAiBackend: async () => ai === null ? { ok: false } : { ok: true, t: ai }, _extractGanttQaAiText: r => r.t,
    _ganttQaShowConfirmButtons: (t, b) => { H.push({ role: 'ai', confirmButtonsId: 'x', text: t, b }); } };
w.window = w; w.sendGanttQaMessage = async () => { asked++; H.push({ role: 'user', text: inp.value }); H.push({ role: 'ai', text: '답: ' + inp.value }); inp.value = ''; }; w.sendGanttQaMessage._deepQ = 1;
vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '145-qa-lessons.js'), 'utf8'), w);
let bad = 0; const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; }, say = async q => { inp.value = q; await w.sendGanttQaMessage(); return H[H.length - 1]; }, file = 'App_Config/QaLessons/hong.json';
(async () => {
    ok(w.sendGanttQaMessage._lesson && w.sendGanttQaMessage._deepQ, '입구를 감싸고 표시를 물려받음');
    await say('KASCADA 멈춘 이유'); ai = '{"t":"KASCADA DUAL 은 고객이 보류한 프로젝트다","kw":["KASCADA","없던말"]}';
    let r = await say('아니야, 그건 고객이 보류한 프로젝트야'); ok(asked === 2 && r.confirmButtonsId && /배워 둘까요/.test(r.text) && /KASCADA/.test(r.text) && !/없던말/.test(r.text), '바로잡으면 답은 그대로 하고 배울지 물음(지어낸 낱말은 뺌)');
    ok(!nas[file], '누르기 전엔 저장 안 함'); r = await say('배워'); ok(nas[file] && JSON.parse(nas[file]).items.length === 1 && asked === 2, '승인하면 저장(질문으로 안 넘어감)');
    ok(/보류/.test(await w._qaLessonsText('KASCADA 지금 어때')) && (await w._qaLessonsText('NIMBUSA 어때')) === '', '맞는 질문에만 들어감');
    ai = '{"t":"단가는 999원","kw":[]}'; r = await say('배워: 단가는 우리 팀이 정하지 않는다'); ok(!/999/.test(r.text) && /정하지 않는다/.test(r.text), '없던 숫자를 만들면 사람 말 그대로');
    await say('배우지 마'); ok(JSON.parse(nas[file]).items.length === 1, '거절하면 안 배움');
    r = await say('배운 것 보여줘'); ok(/\| 1 \| KASCADA/.test(r.text), '목록'); nas['App_Config/QaLessons/kim.json'] = JSON.stringify({ items: [{ id: 'z', t: '남의 교훈', kw: [], at: '2099-01-01' }] });
    await say('배운 것 보여줘'); r = await say('배운 것 1번 지워줘'); ok(/kim/.test(r.text) && JSON.parse(nas['App_Config/QaLessons/kim.json']).items.length === 1, '남이 가르친 것은 못 지움');
    r = await say('배운 것 2번 지워줘'); ok(JSON.parse(nas[file]).items.length === 0, '내 것은 지움');
    const n = H.length; await say('아니야'); ok(H.length === n + 2, '"아니야" 한마디엔 안 물음'); await say('이번 주 마감 뭐야'); ok(!H[H.length - 1].confirmButtonsId, '보통 질문엔 안 물음');
    const g = w.nasAppFile.get; w.nasAppFile.get = async () => { throw new Error('읽기 실패'); }; ai = null; await say('배워: 읽기 실패 때는 저장하지 않는다'); r = await say('응'); ok(/저장하지 못했습니다/.test(r.text) && JSON.parse(nas[file]).items.length === 0, '못 읽으면 덮어쓰지 않음'); w.nasAppFile.get = g;
    console.log(bad ? '실패 ' + bad : '통과'); process.exit(bad ? 1 : 0);
})();
