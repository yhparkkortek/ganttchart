// 🤖 gas/Code.gs 의 Claude(Anthropic) 분기 — 진짜 doPost 를 node vm 으로 돌리고 가짜는 UrlFetchApp·ContentService·Logger(GAS 경계)뿐.
//   node tests/gas-claude.test.js
// 확인: 요청 주소·헤더(x-api-key, anthropic-version)·본문(temperature 없음, 이미지 블록), 생각 블록 빼고 text 만, 오류 글 [HTTP n] 모양.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'gas', 'Code.gs'), 'utf8');
let out = 0, fail = 0;
const ok = (c, m, x) => { out++; if (!c) fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || x === undefined ? '' : ' → ' + JSON.stringify(x))); };

function run(params, reply) {
  const seen = [];
  const ctx = {
    Logger: { log() {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType: () => ({ body: JSON.parse(s) }) }) },
    UrlFetchApp: { fetch(url, opt) { seen.push({ url, opt, payload: JSON.parse(opt.payload) }); const r = reply(seen[seen.length - 1]); return { getResponseCode: () => r.code, getContentText: () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) }; } },
  };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  const res = ctx.doPost({ postData: { contents: JSON.stringify(params) } }).body;
  return { res, seen };
}

// 1 성공
let { res, seen } = run({ provider: 'claude', userApiKey: 'sk-ant-X', model: 'claude-sonnet-5-5', prompt: '안녕' },
  () => ({ code: 200, body: { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '반갑' }, { type: 'text', text: '습니다' }], stop_reason: 'end_turn' } }));
ok(seen.length === 1 && seen[0].url === 'https://api.anthropic.com/v1/messages', 'Messages API 주소');
ok(seen[0].opt.headers['x-api-key'] === 'sk-ant-X' && seen[0].opt.headers['anthropic-version'] === '2023-06-01' && !seen[0].opt.headers.Authorization, '헤더 x-api-key·anthropic-version', seen[0].opt.headers);
ok(seen[0].payload.model === 'claude-sonnet-5-5' && seen[0].payload.max_tokens > 0 && !('temperature' in seen[0].payload) && !('thinking' in seen[0].payload), '본문: 모델·max_tokens, temperature·thinking 없음', seen[0].payload);
ok(seen[0].payload.messages[0].role === 'user' && seen[0].payload.messages[0].content.slice(-1)[0].text === '안녕', '사용자 메시지');
ok(res.status === 'success' && res.result.candidates[0].content.parts[0].text === '반갑습니다' && res.result.candidates[0].finishReason === 'end_turn', '생각 블록 빼고 text 만 Gemini 모양으로', res);

// 2 모델 없으면 Haiku 5.5, 이미지
({ res, seen } = run({ provider: 'claude', userApiKey: 'k', prompt: 'p', imageParts: [{ mimeType: 'image/png', data: 'AAA' }] }, () => ({ code: 200, body: { content: [{ type: 'text', text: 't' }], stop_reason: 'end_turn' } })));
ok(seen[0].payload.model === 'claude-haiku-5-5', '모델 기본값 Haiku 5.5');
ok(seen[0].payload.messages[0].content[0].type === 'image' && seen[0].payload.messages[0].content[0].source.media_type === 'image/png' && seen[0].payload.messages[0].content[0].source.data === 'AAA', '이미지는 base64 image 블록');

// 3 오류 모양 — 프런트 정규식이 읽는 [HTTP n] 문구
const errBody = (type, message) => ({ type: 'error', error: { type, message } });
const cases = [[401, 'authentication_error', 'invalid x-api-key'], [429, 'rate_limit_error', 'Number of request tokens has exceeded your per-minute rate limit'], [529, 'overloaded_error', 'Overloaded'], [400, 'invalid_request_error', 'model: not found']];
for (const [code, t, m] of cases) {
  ({ res } = run({ provider: 'claude', userApiKey: 'k', model: 'claude-haiku-5-5', prompt: 'p' }, () => ({ code, body: errBody(t, m) })));
  ok(res.status === 'error' && res.message.indexOf('[HTTP ' + code + '] ' + m) >= 0, code + ' → "[HTTP ' + code + '] ' + m + '"', res.message);
}
({ res } = run({ provider: 'claude', userApiKey: 'k', prompt: 'p' }, () => ({ code: 502, body: '<html>bad gateway</html>' })));
ok(res.status === 'error' && /\[HTTP 502\] Claude 통신 오류/.test(res.message), 'JSON 아닌 응답도 코드와 함께', res.message);
// 4 거절·빈 응답 → 오류(프런트가 다음 후보로)
({ res } = run({ provider: 'claude', userApiKey: 'k', prompt: 'p' }, () => ({ code: 200, body: { content: [], stop_reason: 'refusal' } })));
ok(res.status === 'error' && /빈 응답 \(stop_reason=refusal\)/.test(res.message), '거절은 빈 응답 오류', res.message);
// 5 다른 제공사는 그대로
({ seen } = run({ provider: 'groq', userApiKey: 'g', prompt: 'p' }, () => ({ code: 200, body: { choices: [{ message: { content: 'x' }, finish_reason: 'stop' }] } })));
ok(seen[0].url.indexOf('groq.com') > 0, 'Groq 는 예전 경로 그대로');

console.log((out - fail) + '/' + out);
process.exit(fail ? 1 : 0);
