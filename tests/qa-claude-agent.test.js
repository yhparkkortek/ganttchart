// 🧠 Claude 에이전트(js/142) 점검 — 진짜 루프를 돌리고, 가짜는 경계 둘뿐: Claude SDK 클라이언트 · 도구 실행(_qaRunTool).
//    가짜 Claude 는 호출 **순서가 아니라 내용**으로 분기한다(마지막 메시지에 tool_result 가 있는지·질문 글자).
//    실제 유료 호출 0회. 사용: node tests/qa-claude-agent.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const noop = function () {}, store = { ai_provider: 'claude', claude_api_key: 'sk-test' };
const w = { setTimeout: setTimeout, setInterval: () => 0, console: { log: noop, warn: noop, info: noop, error: noop },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    _t: k => k, getActiveAiProvider: () => store.ai_provider, _aiProviderPreferredModel: p => (p === 'gemini' ? 'gemini-3.5-flash' : 'claude-sonnet-5-5'),
    AI_PROVIDERS: { claude: { keyName: 'claude_api_key' }, gemini: { keyName: 'gemini_api_key' } } };
w.window = w;
const ran = [], issues = [];
w._issueLog = (k, d) => issues.push(k);
w.QA_TOOLS = [
    { id: 'qa_task_search', mode: 'read', title: '간트 업무 찾기', desc: '업무 이름으로', params: [{ name: 'q', type: 'string', required: true }, { name: 'limit', type: 'int' }] },
    { id: 'gw_mail', mode: 'read', title: '메일', desc: '그룹웨어 메일', requires: 'gw', params: [{ name: 'box', type: 'string', enum: ['inbox', 'sent'] }] }
];
w.QA_WRITE_TOOLS = [{ id: 'gw_mail_send', mode: 'write', title: '메일 발송', desc: '초안', params: [{ name: 'to', type: 'text' }] }];
w.QA_ROW_CHIPS = { qa_task_search: 1 };
w._qaToolById = id => w.QA_TOOLS.find(t => t.id === id) || null;
w._qaWriteToolById = id => w.QA_WRITE_TOOLS.find(t => t.id === id) || null;
w._qaRunTool = async (id, a) => { ran.push(id); return { ok: true, id: id, args: a, count: 1, rows: [{ n: 'OQC #G12' }] }; };
w._qaToolResultsText = s => s.map(x => '[' + x.id + '] ' + (x.ok ? JSON.stringify(x.rows || x.message) : '실패: ' + x.message)).join('\n');
w._qaMakeWriteDraft = (id, a, c) => ({ id: id, args: a, known: c && c._resolved });
w._qaWriteDraftText = d => '✍️ 초안: ' + d.id;
w._qaToolStepPrompt = () => '[오늘] 2026-12-22(월)\n이번 주 …\n판단 지침:\n- 규칙 하나(3번 형식)';
w._gwEnsureLogin = async () => ({ ok: false, message: '그룹웨어 로그인 실패' });
let resolved = 0; w._qaFollowupResolve = q => { resolved++; return { direct: '_qaX' }; }; w._qaFollowupResolve._planner = 1;
let origCalled = 0; w._qaToolLoop = async () => { origCalled++; return { reply: '예전 길' }; };
const reqs = [];
function fakeClient(script) {
    const create = async req => {
        reqs.push(req);
        const last = req.messages[req.messages.length - 1], q = req.messages[0].content;
        const hasRes = Array.isArray(last.content) && last.content.some(b => b.type === 'tool_result');
        return script(q, hasRes, last, req);
    };
    return { messages: { create }, beta: { messages: { create } } };
}
vm.createContext(w);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '142-qa-claude-agent.js'), 'utf8'), w);
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('❌', m); } else console.log('✅', m); };
(async () => {
    // ① 조회 → 결과 보고 답
    w._qaClaudeAgentClient = fakeClient((q, hasRes, last) => hasRes
        ? { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'OQC 는 #G12 입니다.' }], usage: {} }
        : { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'qa_task_search', input: { q: 'OQC' } }], usage: {} });
    let r = await w._qaToolLoop('NIMBUSA OQC 일정 분석해줘', {});
    ok(r && /#G12/.test(r.reply) && /Claude 에이전트/.test(r.reply), '조회 후 답 + 표시: ' + (r && r.reply || '').slice(0, 60));
    ok(ran.join() === 'qa_task_search' && origCalled === 0, '도구 1회 실행·예전 길 안 탐');
    ok(r.calls.length === 1 && r.calls[0].rows, 'calls 에 행 실림(칩 표)');
    const t = reqs[0].tools; ok(t.length === 3 && t[0].input_schema.properties.limit.type === 'integer' && t[1].input_schema.properties.box.enum, '도구 스키마 변환');
    ok(/\[실행/.test(t[2].description), '쓰기 도구는 [실행] 표시');
    ok(!/3번 형식/.test(reqs[0].system) && /판단 지침/.test(reqs[0].system), '판단 지침 빌려 씀');
    ok(Array.isArray(reqs[1].messages[1].content) && reqs[1].messages[1].content[0].type === 'tool_use', '응답 내용 통째로 되돌림(thinking·tool_use 블록 그대로)');
    ok(reqs[0].betas && reqs[0].fallbacks === 'default', 'Sonnet 은 fallbacks');
    ok(['이번 달 계획 세워줘', '이번 주 계획 세워줘', '다음 주 업무 계획 짜줘'].every(q => w.QA_CLAUDE_AGENT.synthRule.test(q)) && !w.QA_CLAUDE_AGENT.synthRule.test('이번 주 계획 보여줘'), '계획을 세워 달라는 말은 규칙이 먼저 받는다');
    ok(w._qaPlanTidy9('1. [받을 것 · 기한 지남] 화분\n2. [문제] 과 흙\n3. [카드 · 막힘 25일째] 씨앗 [이름]') === '1. 화분\n2. 흙\n3. 씨앗 [이름]', '계획에 새는 꼬리표를 뗀다');
    { const O = t => w._qaOursFix9(t, 'Red Clay = 구름 · Blue Sky = 바람'); ok(O('고객(Red Clay)께 보낸다') === '고객께 보낸다' && O('Red Clay 가 화분을 보냈다') === '구름(Red Clay) 가 화분을 보냈다' && O('Dear Red Clay,') === 'Dear Red Clay,' && O('구름 책임(Red Clay)') === '구름 책임(Red Clay)' && O('Green Leaf 님') === 'Green Leaf 님', '우리 직원을 고객이라고 적지 않는다'); }
    { const F = w._qaFeeFix9, src = '화분 보관료 발생을 막기 위해 옮겨 달라'; ok(F('보관료가 쌓이고 있어 급하다', src) === '보관료가 나올 수 있어 급하다' && F('보관료 발생 중', src) === '보관료 발생 우려' && F('보관료가 쌓이고 있어 급하다', src + ' 보관료가 청구됨') === '보관료가 쌓이고 있어 급하다' && F('보관료가 쌓이고 있다', '흙 이야기') === '보관료가 쌓이고 있다', '나지 않은 비용을 났다고 쓰지 않는다'); }
    // ①-2 재료를 다 준 계획: Haiku 만 생각을 끄고, 글자 한도에 걸리면 한 번만 다시
    { const pm = w._aiProviderPreferredModel, end = t => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: t }], usage: {} }), run = async (m, q, f) => { reqs.length = 0; w._aiProviderPreferredModel = () => m; w._qaClaudeAgentClient = fakeClient(f); return w._qaToolLoop(q, {}); };
      await run('claude-haiku-5-5', '계획 기간은 1/1 ~ 1/31. 화분 계획 분석', () => end('화분에 물 주기')); ok(reqs[0].thinking && reqs[0].thinking.type === 'disabled' && reqs[0].output_config.effort === 'low', 'Haiku 계획은 생각 끔');
      await run('claude-haiku-5-5', '화분 일정 분석해줘', () => end('화분에 물 주기')); ok(!reqs[0].thinking, '다른 질문은 그대로');
      await run('claude-haiku-5-5', '화분 자재 확인 분석 [재료는 여기까지 다 읽었다 — 바로 써라]', () => end('화분에 물 주기')); ok(!reqs[0].thinking && reqs[0].output_config.effort === 'low', '자재 확인은 짧게 생각하되 끄지 않는다');
      await run('claude-sonnet-5-6', '계획 기간은 1/1 ~ 1/31. 화분 계획 분석', () => end('화분에 물 주기')); ok(!reqs[0].thinking, 'Sonnet 은 생각을 끌 수 없다');
      let n = 0; const c = await run('claude-haiku-5-5', '화분 일정 분석해줘', () => (n++ ? end('화분에 물 주기 끝까지') : { stop_reason: 'max_tokens', content: [{ type: 'text', text: '화분에 물' }], usage: {} })); ok(n === 2 && /끝까지/.test(c.reply), '잘린 답은 한 번 더');
      const d = await run('claude-haiku-5-5', '화분 일정 분석해줘', () => ({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '첫 줄\n둘째 줄 반' }], usage: {} })); ok(reqs.length === 2 && /끊겼습니다/.test(d.reply) && !/둘째 줄 반/.test(d.reply), '또 잘리면 밝힌다');
      w._aiProviderPreferredModel = pm; reqs.length = 0; ran.length = 0; }
    // ② 로그인 실패 — 게이트 한 번, 도구 안 돌림
    ran.length = 0; reqs.length = 0;
    w._qaClaudeAgentClient = fakeClient((q, hasRes, last) => hasRes
        ? { stop_reason: 'end_turn', content: [{ type: 'text', text: (last.content[0].is_error ? '그룹웨어는 못 봤습니다' : '?') }], usage: {} }
        : { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'gw_mail', input: {} }, { type: 'tool_use', id: 'b', name: 'gw_mail', input: { box: 'sent' } }], usage: {} });
    r = await w._qaToolLoop('메일 확인', {});
    ok(/못 봤/.test(r.reply) && ran.length === 0, '로그인 실패면 그 시스템 안 돌림');
    ok(reqs[1].messages[2].content.length === 2, '결과 둘을 한 메시지로');
    // ③ 쓰기 → 초안만
    w._qaClaudeAgentClient = fakeClient(() => ({ stop_reason: 'tool_use', content: [{ type: 'text', text: '보낼게요' }, { type: 'tool_use', id: 'w', name: 'gw_mail_send', input: { to: 'a@b' } }], usage: {} }));
    r = await w._qaToolLoop('메일 보내줘', {});
    ok(r.draft && r.draft.id === 'gw_mail_send' && /초안/.test(r.reply), '실행 도구는 초안만');
    r = await w._qaAgentLoop('답장 써줘', { provider: 'claude', evidence: '보낸 사람: <Buyer@client.example>' }); ok(r.draft && r.draft.known['buyer@client.example'], '앱이 준 자료의 주소는 아는 주소');
    ok(/끝줄 약속/.test(w._qaPrevFull9('메일 써줘 — 바로 앞 답의 내용으로 쓴다', [{ role: 'ai', text: '가'.repeat(3000) + ' 끝줄 약속\n\n_🧠 꼬리' }, { role: 'user', text: 'x' }])) && !/꼬리/.test(w._qaPrevFull9('바로 앞 답', [{ role: 'ai', text: '가'.repeat(100) + '\n\n_🧠 꼬리' }])) && w._qaPrevFull9('그냥 질문', [{ role: 'ai', text: '가'.repeat(100) }]) === '', '앞 답 전문을 자료로');
    // ④ 상한 — 끝없이 도구를 부르면 마지막 턴은 tool_choice none
    reqs.length = 0;
    w._qaClaudeAgentClient = fakeClient((q, h, l, req) => req.tool_choice.type === 'none'
        ? { stop_reason: 'end_turn', content: [{ type: 'text', text: '여기까지' }], usage: {} }
        : { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'x' + reqs.length, name: 'qa_task_search', input: { q: 'a' } }], usage: {} });
    r = await w._qaToolLoop('계속', {});
    ok(/여기까지/.test(r.reply) && reqs.length === w.QA_CLAUDE_AGENT.maxTurns, '턴 상한에서 답으로 마무리 (' + reqs.length + ')');
    // ⑤ 실패 → 예전 길
    w._qaClaudeAgentClient = fakeClient(() => { throw new Error('CORS'); });
    r = await w._qaToolLoop('아무거나', {});
    ok(r.reply === '예전 길' && issues.indexOf('qa-claude-agent-fail') >= 0, '실패하면 예전 길 + 이슈 기록');
    // ⑥ 무료 제공사면 손 안 댐
    origCalled = 0; reqs.length = 0; store.ai_provider = 'gemini';
    r = await w._qaToolLoop('아무거나', {});
    ok(origCalled === 1 && reqs.length === 0, 'Claude 를 안 고르면 예전 길(유료 호출 0)');
    store.ai_provider = 'claude'; store.gantt_qa_agent_off = '1'; origCalled = 0;
    await w._qaToolLoop('x', {}); ok(origCalled === 1, '끄기 스위치');
    // ⑦ 판단을 묻는 질문은 바로 답하기를 건너뜀(Claude 사용자만)
    delete store.gantt_qa_agent_off; resolved = 0;
    ok(w._qaFollowupResolve('BASALTON 패널 대체품 비교표 만들고 추천해줘') === null && resolved === 0, '판단 질문은 바로 답하기 건너뜀');
    ok(w._qaFollowupResolve('NIMBUSA OQC 언제야').direct === '_qaX' && resolved === 1, '단순 조회는 그대로 코드 길');
    w._qaFollowupResolve('이번 달 계획 세워줘'); ok(resolved === 2 && w._qaFollowupResolve('이번 달 계획 세워줘') === null, '달 계획만 정해 둔 지시를 먼저 본다(지시가 없으면 예전대로)');
    ok(w._qaFollowupResolve._planner === 1, '붙은 표시 유지');
    store.ai_provider = 'gemini'; ok(w._qaFollowupResolve('원인 후보 제안해줘').direct === '_qaX', '무료 제공사면 건너뛰지 않음');
    // ⑧ Gemini 어댑터 — 가짜는 fetch 경계(내용으로 분기: 마지막 contents 에 functionResponse 가 있나)
    const gbodies = [];
    w.fetch = async (url, o) => { const b = JSON.parse(o.body); gbodies.push({ url, b, h: o.headers });
        const lastC = b.contents[b.contents.length - 1], hasRes = (lastC.parts || []).some(p => p.functionResponse);
        const cand = hasRes ? { content: { role: 'model', parts: [{ text: 'Gemini 답 #G12' }] } }
            : { content: { role: 'model', parts: [{ functionCall: { name: 'qa_task_search', args: { q: 'OQC' } }, thoughtSignature: 'sig' }] } };
        return { ok: true, status: 200, json: async () => ({ candidates: [cand], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10 } }) }; };
    store.gemini_api_key = 'AIza-test'; store.ai_provider = 'gemini'; ran.length = 0;
    origCalled = 0; r = await w._qaToolLoop('OQC 일정 분석', {});
    ok(origCalled === 1 && gbodies.length === 0, 'Gemini 는 스위치 없으면 예전 길');
    store.gantt_qa_agent_gemini = '1'; r = await w._qaToolLoop('OQC 일정 분석', {});
    ok(/Gemini 답/.test(r.reply) && /Gemini 에이전트/.test(r.reply) && ran.join() === 'qa_task_search', 'Gemini 에이전트 한 바퀴');
    const fd = gbodies[0].b.tools[0].functionDeclarations;
    ok(fd.find(f => f.name === 'qa_task_search').parameters && gbodies[0].h['x-goog-api-key'] === 'AIza-test' && /gemini-3\.5-flash:generateContent/.test(gbodies[0].url), 'Gemini 요청 모양');
    ok(gbodies[1].b.contents[1].parts[0].thoughtSignature === 'sig' && gbodies[1].b.contents[2].parts[0].functionResponse.name === 'qa_task_search', 'thoughtSignature 그대로·결과 되돌림');
    // ⑨ 비교 — 두 쪽 모두
    delete store.gantt_qa_agent_gemini; store.ai_provider = 'claude';
    w._qaClaudeAgentClient = fakeClient((q, hasRes) => hasRes ? { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Claude 답' }], usage: { input_tokens: 50, output_tokens: 5 } }
        : { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'c1', name: 'qa_task_search', input: { q: 'x' } }], usage: { input_tokens: 40, output_tokens: 4 } });
    const md = await w._qaAgentCompare('OQC 비교');
    ok(/\| 결과 \| ✅ 답함 \| ✅ 답함 \|/.test(md) && /### Claude 답/.test(md) && /### Gemini 답/.test(md) && /판단 횟수 \| 2번 \| 2번/.test(md), '비교 표 + 두 답');
    gbodies.length = 0; const md3 = await w._qaAgentCompare('OQC 비교', { gemini: 'gemini-3.1-pro-preview' });
    ok(/gemini-3\.1-pro-preview:generateContent/.test(gbodies[0].url) && /\| 모델 \| claude-sonnet-5-5 \| gemini-3\.1-pro-preview \|/.test(md3), '비교에서만 모델 바꾸기');
    const re = w.QA_AGENT_COMPARE.re; ok(re.exec('에이전트 비교 pro sonnet: 질문')[1].trim() === 'pro sonnet' && 'x 에이전트 비교: 질문'.replace(re,'') !== '질문' && '에이전트 비교: 질문'.replace(re,'') === '질문', '비교 명령 읽기');
    delete store.gemini_api_key; const md2 = await w._qaAgentCompare('x');
    ok(/키 없음/.test(md2), '키 없으면 그 칸에 이유');
    // ⑩ 코드 답 위 Haiku 요약 — 가짜는 SDK 경계, 판정·감싸기·근거 검사는 진짜
    store.ai_provider = 'claude'; store.claude_api_key = 'sk-test'; delete store.gantt_qa_agent_off;
    const LONG = '📊 NIMBUSA OQC 업무\n| 업무 | 날짜 |\n|---|---|\n| OQC 1차 | 2026-05-28 |\n| OQC 2차 | 2026-09-14 |\n' + '설명 '.repeat(80);
    let inner = 0; w._qaX = async q => { inner++; return LONG; };
    w._qaOuter = async q => { const t = await w._qaX(q); return t; };
    let sumText = '**OQC 는 두 번, 마지막은 2026-09-14**\n- 1차 2026-05-28';
    const preq = [];
    w._qaClaudeAgentClient = { messages: { create: async req => { preq.push(req); return { stop_reason: 'end_turn', content: [{ type: 'text', text: sumText }], usage: {} }; } }, beta: { messages: { create: async () => { throw new Error('x'); } } } };
    w._qaFollowupResolve = q => ({ direct: '_qaX' }); delete w._qaFollowupResolve._claudeSynth;
    // 감싸기 설치(설치기는 5초마다 — 시험에선 직접): 원래 판정기를 새로 넣고 한 번 부른다
    const src142 = fs.readFileSync(path.join(__dirname, '..', 'js', '142-qa-claude-agent.js'), 'utf8');
    vm.runInContext(src142, w);
    const rr = w._qaFollowupResolve('NIMBUSA OQC 언제야');
    ok(rr.direct === '_qaX' && w._qaX._polish === 1, '판정 이름은 그대로, 답 함수만 감쌈');
    let out = await w._qaX('NIMBUSA OQC 언제야');
    ok(/^🧠 \*\*OQC/.test(out) && out.indexOf('| OQC 1차 |') > 0 && /Haiku|claude/.test(out), '요약 + 코드 답 그대로 아래에: ' + out.slice(0, 40));
    ok(preq[0].messages[0].content.indexOf('[앱 자료]') >= 0 && !preq[0].tools, '도구 없이 결과만 넘김');
    sumText = '**OQC 는 세 번, 마지막은 2026-11-30**'; out = await w._qaX('NIMBUSA OQC 언제야');
    ok(out === LONG, '원문에 없는 날짜가 든 요약은 버림');
    sumText = '**OQC 2회**'; w._qaFollowupResolve('x2'); preq.length = 0;
    w._qaFollowupResolve = q => ({ direct: '_qaOuter' }); delete w._qaFollowupResolve._claudeSynth; vm.runInContext(src142, w); w._qaFollowupResolve('q');
    out = await w._qaOuter('q'); ok(preq.length === 1 && (out.match(/🧠/g) || []).length === 2, '안에서 부른 답 함수에는 안 붙임(한 번만)');
    w._qaX._polish && (inner = 0); const SH = '짧은 답'; w._qaShort = async () => SH; w._qaFollowupResolve = q => ({ direct: '_qaShort' }); delete w._qaFollowupResolve._claudeSynth; vm.runInContext(src142, w); w._qaFollowupResolve('q'); preq.length = 0;
    ok((await w._qaShort('q')) === SH && preq.length === 0, '짧은 답은 그대로(호출 0)');
    store.ai_provider = 'gemini'; preq.length = 0; ok((await w._qaX('q')) === LONG && preq.length === 0, '무료 제공사면 요약 안 함');
    store.ai_provider = 'claude'; store.gantt_qa_polish_off = '1'; ok((await w._qaX('q')) === LONG, '끄기 스위치');
    // ⑪ 프로젝트 근거 묶음으로 깊은 답 — 가짜는 SDK 와 앱 자료 읽기 경계
    delete store.gantt_qa_polish_off;
    const F = w._qaDeepFacts('메일 2026-12-23 09:39 회의 / 마감 10/16 / 270EA / #G24 GABJQ-4 / 0.5mm');
    ok(w._qaDeepLineOk('- 12/23 회의, 10월 16일 마감, 270EA (#G24, GABJQ-4) 0.5mm', F), '날짜 모양이 달라도 근거로 인정');
    ok(!w._qaDeepLineOk('- 12/24 회의', F) && !w._qaDeepLineOk('- 280EA', F) && !w._qaDeepLineOk('- #G25', F) && !w._qaDeepLineOk('- GABJQ-5', F), '없는 날짜·수량·번호는 거름');
    const gd = w._qaDeepGround('**결론 270EA**\n**지금 상태**\n- 12/24 거짓\n**다음에 할 일**\n1. 회의', '270EA 12/23'); ok(gd.cut === 1 && !/지금 상태/.test(gd.text) && /다음에 할 일/.test(gd.text), '거짓 줄과 빈 소제목만 뺌');
    ok(w._qaIsAsking('어느 프로젝트를 물으시는 건가요?** 번호로 답해 주세요') && !w._qaIsAsking('막힌 일 3건'), '되묻는 답 알아보기');
    ok(w._qaDeepQ('TBX 75 지금 상황 어때') && !w._qaDeepQ('TBX 이번 달 메일 몇 통') && !w._qaDeepQ('BASALTON 멤버 이메일'), '깊은 답을 쓸 질문만');
    const mkRow = (nm, lv, ct, st) => { const r = [1, '', '2026-12-01', '2026-12-30', '', st || '진행', nm, ct || '']; r._level = lv; r._origT1 = nm; return r; };
    const CI = { start: 2, plan: 3, status: 5, wbs: 6, content: 7 };
    w._mailContentParse = c => ({ isMail: /\[핵심내용\]/.test(c), from: 'A', to: 'B', core: (/\[핵심내용\]([^\[]*)/.exec(c) || [])[1] || '', todo: '', issue: '' });
    w._qaProjMentioned = async () => ({ entries: [1, 2, 3].map(n => ({ file_name: 'COSMIC_C' + n + '.json' })) });
    w._qaSourcesFor = async () => ({ srcs: [1, 2, 3].map(n => ({ file: 'COSMIC_C' + n + '.json', label: 'C' + n, ci: CI, meta: { 프로젝트담당자: 'PM' + n }, gd: [mkRow('일 ' + n, 1, n === 2 ? '[핵심내용]사출 패임 원인은 도면' : '[핵심내용]다른 일')] })) });
    const pk = await w._qaDeepPack('COSMIC 사출 패임 어떻게 되고 있어'); ok(/프로젝트 COSMIC_C2 /.test(pk) && !/프로젝트 COSMIC_C1 /.test(pk) && /원인은 도면/.test(pk), '이름이 여럿이면 물은 말이 있는 프로젝트만');
    ok((await w._qaDeepPack('COSMIC 상황 어때')) === '', '고를 말도 최근 메일도 없으면 묶음을 안 만듦');
    ok(/^\*\*앱 자료로/.test(w._qaDeepGround('**99일 늦음**\n- 270EA\n- 12/23 회의\n- 확인', '270EA 12/23').text) && w._qaDeepGround('**99일 늦음**\n- 12/29', '270EA').text === '', '결론만 걸리면 나머지를 살리고, 남는 게 없으면 버림');
    preq.length = 0; sumText = '**원인은 도면이다**\n- 270EA 거짓'; w._qaUserAsked = null; w._qaDX = async () => LONG; w._qaFollowupResolve = q => ({ direct: '_qaDX' }); delete w._qaFollowupResolve._claudeSynth; vm.runInContext(src142, w); w._qaFollowupResolve('q');
    out = await w._qaDX('COSMIC 사출 패임 원인이 뭐야'); ok(/^🧠 \*\*원인은 도면/.test(out) && !/270EA/.test(out) && /1줄은 뺐/.test(out) && preq.length === 1, '깊은 답: 근거 없는 줄은 빼고 코드 답은 아래에');
    // ⑫ 코드가 못 찾은 답은 에이전트가 한 번 더 · 바로 앞 답을 길게 기억
    delete store.gantt_qa_polish_off; w._qaNF = async () => '🔩 저장된 BOM 에 "터치" 이 든 부품이 없다'; w._ganttQaHistory = [{ role: 'user', text: '앞 질문' }, { role: 'ai', text: '바로앞답 ' + 'ㄱ'.repeat(600) + '끝표시' }]; w._qaUserAsked = null; reqs.length = 0;
    w._qaClaudeAgentClient = fakeClient(() => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '메일에 EETI 로 나온다' }], usage: {} }));
    w._qaFollowupResolve = q => ({ direct: '_qaNF' }); delete w._qaFollowupResolve._claudeSynth; vm.runInContext(src142, w); w._qaFollowupResolve('q');
    out = await w._qaNF('27 UHD 터치 업체 누구'); ok(/^메일에 EETI/.test(out) && /부품이 없다/.test(out), '못 찾은 답 → 다시 찾은 답 + 원래 답');
    ok(/바로 앞 답\): 바로앞답/.test(reqs[0].system) && /끝표시/.test(reqs[0].system) && /여기엔 없었다/.test(reqs[0].system), '앞 답을 길게, 어디를 이미 봤는지 알려 줌');
    reqs.length = 0; out = await w._qaNF('27 UHD 터치 메일 몇 통'); ok(reqs.length === 0, '건수를 묻는 말은 0이 답이라 그대로');
    // ⑬ 아무것도 못 본 답(메일 0건)은 다시 찾고, 누가 정해야 하나는 깊은 답으로
    ok(w._qaNotFound('ZITRO 고객이 불만 말한 적 있어', '😟 불만 메일 — 0건\n고객이 보낸 요청 메일 0건을 봤지만 그런 말이 적힌 것은 없습니다.'), '메일 0건을 봤다는 답은 다시 찾는다');
    ok(!w._qaNotFound('TBX 메일 몇 통', '메일 0건'), '몇 통은 0이 답');
    ok(w.QA_DEEP.re.test('TBX 75 LED 대체 결정 누가 해줘야 해') && w.QA_DEEP.re.test('고객 클레임으로 번질 만한 거 있어'), '누가 해줘야·클레임은 깊은 답');
    // ⑭ 정리·깊은 답 AI 에 오늘 날짜를 준다
    ok(/^\[오늘\] \d{4}-\d{2}-\d{2}\([일월화수목금토]\)/.test(w._qaTodayLine()) && (src142.match(/window\._qaTodayLine\(\) \+/g) || []).length >= 5, '오늘 날짜를 요약·깊은 답·검사에 넣음');
    // ⑮ 부품 번호가 든 안내 메일 부탁이면 쓰는 프로젝트를 먼저 준다
    ok(w._qaPartNotice9('AB270QUM-N50 단종 건으로 고객한테 보낼 안내 메일 써줘') && !w._qaPartNotice9('샘플 안내 메일 써줘') && !w._qaPartNotice9('AB270QUM-N50 가격 얼마야'), '단종 안내 메일은 쓰는 프로젝트부터');
    w._qaPartUse9 = async function () { return '쓰는곳-표시'; }; reqs.length = 0; try { await w._qaToolLoop('AB270QUM-N50 단종 건으로 고객한테 보낼 안내 메일 써줘', {}); } catch (e) { }
    ok(reqs[0] && /쓰는곳-표시/.test(JSON.stringify(reqs[0].system)), '그 프로젝트가 AI 에게 넘어감');
    ok(/최근 2건 안에는 없다/.test(w._qaCapNote9({ args: { limit: 2 }, rows: [1, 2] })) && !w._qaCapNote9({ args: { limit: 5 }, rows: [1, 2] }) && !w._qaCapNote9({ args: {}, rows: [1] }), '상한만큼 꽉 찬 조회는 없다고 단정하지 않게 적어 줌');
    ok(/꼭 확인/.test(w._qaSentClaim9('자료는 12/22에 이미 공유드렸습니다.')) && /꼭 확인/.test(w._qaSentClaim9('We have already shared the tulip drawing.')) && !w._qaSentClaim9('확인 후 공유드리겠습니다.'), '이미 보냈다는 말에 확인 안내');
    { const P = '99' + '0001', Q = '99' + '0011', Q2 = '99' + '0014', M = '99' + '0013', gd = [Object.assign(['화분 ' + P], { _mailRaw: { body2000: '화분' } }), ['흙 ' + M], ['씨앗'], Object.assign(['거름'], { _mailRaw: { body2000: 'ㄱ'.repeat(1950) } })], F = x => w._qaGFix9(x, gd); gd.push(Object.assign(['모래'], { _mailRaw: { bodyRef: 1, body2000: 'ㄱ', full: 'ㄱㄱ 다른 말' } }), Object.assign(['자갈'], { _mailRaw: { bodyRef: 1, body2000: 'ㄱ', full: 'ㄱㄱ ' + Q } })); w._mbFullBody = async b => b.full || '';
      { const a = await F('- ' + Q + ' 승인원 (#G0)'), b = await F('- ' + Q + ' (#G4)'); ok(!/#G/.test(a) && /1개는 뺐/.test(a) && !/#G/.test(b), '품번이 없는 행 번호는 뗀다(잘린 메일은 전문을 읽고)'); }
      for (const x of ['- ' + Q + ' (#G5)', '- ' + P + ' 승인원 (#G0)', '- ' + Q + '~' + Q2 + ' 승인원 (#G1)', '- 화분 (#G2)', '- ' + Q + ' (#G3)', '- ' + P + ' 뒤 씨앗 (#G0, #G2)', '- 261229 씨앗 (#G2)', '- ' + Q + ' 자재, 일정 줄 (#G2)', '- $' + '150' + ',000 씨앗 (#G2)']) ok((await F(x)) === x, '그대로 둔다: ' + x); }
    { const o = w._qaIsReplyAsk, C = w.QA_INBOX9; w._qaIsReplyAsk = q => /답장|회신/.test(q); w.QA_INBOX9 = { auto: /^(admin|no-?reply)@|antispam|\[시간연차/i, ad: /신간/ };
      const M = [{ from: '관리자 <admin@example.com>', subject: '안내' }, { from: 'antispamnoreply', subject: '리포트' }, { from: 'postmaster', subject: 'Delivery failure' }, { from: '홍길동', subject: '화분 문의' }, { from: '흙 (JIRA)', subject: '[JIRA 알림] 물' }];
      const st = () => ({ ok: true, id: 'gw_mail', count: 5, rows: M.slice(), data: { mails: M.slice(), count: 5 } });
      const a = w._qaReplyList9('회신 초안 만들어줘', st()), b = w._qaReplyList9('메일 보여줘', st());
      ok(a.rows.length === 3 && a.data.mails.length === 3 && a.count === 3 && /Delivery/.test(a.rows[0].subject), '답장할 목록에서 자동 알림을 뺀다(못 간 메일 알림·JIRA 는 남긴다)'); ok(b.rows.length === 5, '그냥 목록이면 그대로');
      const D = '초안입니다\n안녕하십니까', P = s => w._qaPreviewOnly9('두 번째 거 답장 써줘', D, s, '');
      ok(/^⚠️/.test(P([{ ok: true, id: 'gw_mail', count: 3 }])) && P([{ ok: true, id: 'gw_mail', count: 3 }, { ok: true, id: 'qa_mail_context', count: 1 }]) === D && /^⚠️/.test(P([])) && w._qaPreviewOnly9('#G12 답장 써줘', D, [], '') === D, '미리보기만 읽고 쓴 답장이면 맨 앞에 알린다'); { const G = '1) 화분\n번호로 골라 주시면 초안을 만들겠습니다.'; ok(w._qaPreviewOnly9('답장 써줘', G, [{ ok: true, id: 'gw_mail', count: 3 }], '') === G, '고르라고 묻는 답에는 경고를 붙이지 않는다'); } w._qaIsReplyAsk = o; w.QA_INBOX9 = C; }
    { const x = await w._qaReportMiss9('이관하려면 뭐가 남았어?', '- 흙 결과 없음. ⛔ 코드 판정. 담당 확인\n- 물 〔부탁받은 분 나무꽃 책임〕'); ok(!/코드 판정|〔/.test(x) && /담당 확인/.test(x) && /\(부탁받은 분 나무꽃 책임\)/.test(x), '재료의 꼬리표는 답에서 정리한다: ' + x); }
    ok(w._qaAskMark9('흙 다 들어왔어') === '흙 다 들어왔어?' && w._qaAskMark9('흙 다 들어왔어 — 화분만') === '흙 다 들어왔어? — 화분만' && w._qaAskMark9('흙 다 들어왔대') === '흙 다 들어왔대' && w._qaAskMark9('흙 왔어?') === '흙 왔어?', '묻는 말에는 물음표를 붙여 넘긴다');
    ok(/묻는 말/.test(w._qaAskNote9('흙 다 들어왔어')) && w._qaAskNote9('화분 심었다고 적어') === '', '요약에도 묻는 말이라고 알림');
    { const A = w._qaAskOnly9; ok(['흙 주문한 거 온실에 들어왔어', '화분 다 됐어?', '씨앗 보냈나'].every(A) && !['화분 심기 끝났어 한 일로 바꿔줘', '#G12 끝났어', '3번 됐어', '화분 심었다고 적어', '물 주기 닫아줘', '화분 다 심었대'].some(A), '묻는 말에는 업무 상태를 바꾸는 도구를 주지 않는다'); }
    console.log(fail ? '실패 ' + fail : '통과');
    process.exit(fail ? 1 : 0);
})();
