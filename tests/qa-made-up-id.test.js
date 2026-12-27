// 🔗 AI 가 지어낸 게시판 번호(1/1) 막기 — 진짜 js/40(도구·가드) + 진짜 js/142(에이전트 루프), 가짜는 fetch 와 AI 응답 둘뿐.
//    실행: node tests/qa-made-up-id.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
const store = { ai_provider: 'claude', claude_api_key: 'sk-test', gemini_api_key: 'k' };
let urls = [];
const w = { _t: k => k, localStorage: { getItem: k => (k in store ? store[k] : null), setItem() {}, removeItem() {} }, setInterval: () => 0,
    setTimeout, clearTimeout, URLSearchParams, encodeURIComponent, decodeURIComponent, console: { log() {}, warn() {}, info() {}, error() {} },
    getActiveAiProvider: () => store.ai_provider, _aiProviderPreferredModel: () => 'claude-haiku-5-5', AI_PROVIDERS: { claude: { keyName: 'claude_api_key' } },
    _gwEnsureLogin: async () => ({ ok: true }), _withTimeout: p => p, getActiveAiKey: () => 'k', _extractGanttQaAiText: x => x.t,
    fetch: async u => { urls.push(String(u)); return { status: 200, ok: true, json: async () => /recent/.test(u) ? { ok: true, posts: [{ id: 30459, boardId: 712, title: '휴무 안내' }] } : { ok: true, title: '휴무 안내', body: '본문' } }; } };
w.window = w; w.document = { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] };
vm.createContext(w); vm.runInContext(rd('40-qa-tool-router.js'), w);
const oldLoop = w._qaToolLoop; vm.runInContext(rd('142-qa-claude-agent.js'), w);
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '✅ ' : '❌ ') + m); };
const posts = () => urls.filter(u => /board\/post/.test(u));
// 가짜 Claude — 지금까지 받은 도구 결과를 보고 다음 수를 정한다. plan(결과 글 목록) → 부를 도구들 또는 null(답)
const seen = []; const claude = plan => { seen.length = 0; const create = async req => {
    const res = []; req.messages.forEach(m => Array.isArray(m.content) && m.content.forEach(b => b.type === 'tool_result' && res.push(b.content)));
    seen.length = 0; res.forEach(x => seen.push(x));
    const t = plan(res); return t ? { stop_reason: 'tool_use', content: t.map((x, i) => ({ type: 'tool_use', id: 't' + res.length + i, name: x[0], input: x[1] })), usage: {} } : { stop_reason: 'end_turn', content: [{ type: 'text', text: '끝' }], usage: {} }; };
    return { messages: { create }, beta: { messages: { create } } }; };
(async () => {
    w._qaClaudeAgentClient = claude(r => r.length ? null : [['gw_board_post', { boardId: 1, postId: 1 }]]);
    let r = await w._qaToolLoop('추론 적용해서 다시 봐줘', {});
    ok(posts().length === 0 && /지어내지 말고/.test(seen.join()), '에이전트: 지어낸 1/1 은 요청이 안 나가고 이유를 돌려준다');
    ok(/끝/.test(r.reply), '  그 뒤 답까지 간다');
    urls = []; w._qaClaudeAgentClient = claude(r => r.length === 0 ? [['gw_board', {}]] : r.length === 1 ? [['gw_board_post', { boardId: 712, postId: 30459 }]] : null);
    await w._qaToolLoop('휴무 공지 자세히 봐줘', {}); ok(posts().length === 1 && /postId=30459/.test(posts()[0]), '에이전트: 목록에서 본 번호는 그대로 읽는다');
    urls = []; w._qaClaudeAgentClient = claude(r => r.length ? null : [['gw_board_post', { boardId: 712, postId: 30459 }]]);
    await w._qaToolLoop('https://gw/app/board/712/post/30459 이 글 요약해줘', {}); ok(posts().length === 1, '에이전트: 사용자가 적은 번호는 받는다');
    // 예전 길(무료 제공사)
    const bot = (first) => { let done = false; w.callAiBackend = async () => { if (done) return { ok: true, t: '끝' }; done = true; return { ok: true, t: first }; }; };
    urls = []; bot('[[TOOL:gw_board_post {"boardId":1,"postId":1}]]'); r = await oldLoop('추론 적용해서 다시 봐줘', {});
    ok(posts().length === 0 && r && r.calls.some(c => c.id === 'gw_board_post' && !c.ok), '예전 길: 지어낸 번호를 막는다');
    urls = []; bot('[[TOOL:gw_board_post {"boardId":712,"postId":30459}]]'); await oldLoop('/board/712/post/30459 요약해줘', {});
    ok(posts().length === 1, '예전 길: 사용자가 적은 번호는 받는다');
    // 붙여 넣은 메일에 답장 부탁(2026-12-23 신호와 같은 모양, 내용은 합성)
    const pasted = '시료 소비전력 질문 메일이 왔는데 적절한 답변 메일 부탁해\n\n담당자분들\n1. 회로 영향 여부\n외부 출력 연결과 관련된 신호입니다.\n2. 전원 공급 사양\n확인 부탁드립니다.\n3. 케이블 미연결\n문제없겠죠?';
    ok(w._qaHardQ(pasted) !== '', '붙여 넣은 메일은 메일 검색이 아니라 AI 길로');
    console.log(fail ? '실패 ' + fail : '통과'); process.exit(fail ? 1 : 0);
})();
