// 🧵 업무를 말로 이어 시킬 때 끊기던 곳 — node tests/qa-task-chain.test.js. 진짜 js/109·52, 앞 답과 초안은 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const src = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), s109 = src('109-qa-followup.js');
const a = s109.indexOf('(function taskChain9() {'), blk = s109.slice(a, s109.indexOf('\n})();', a) + 6);
let base = null; const w = { console, _ganttQaHistory: [], _qaPendingWrite: null, _qaFollowupResolve: () => base }; w.window = w; vm.createContext(w); vm.runInContext(blk, w);
const say = t => { w._ganttQaHistory = [{ role: 'user', text: 'q' }, { role: 'ai', text: t }]; }, R = q => w._qaFollowupResolve(q);
say('**할 일**\n- **가나다**: 도면을 월요일까지\n  - 덧붙임\n- **라마바**: 견적 확인\n\n💡 같이 보면 좋은 것'); let r = R('2번 사람한테 확인 메일 써줘');
T(r && /라마바/.test(r.q) && !/2번/.test(r.q) && /확인 메일 써줘/.test(r.q), '점 목록도 번호로 부른다'); T(!R('5번 사람한테 메일 써줘'), '없는 줄은 지어내지 않는다');
say('1. 첫 줄\n- 덧줄\n2. #G77 **제품 하나** · 12/1\n   - 조립 틈 들뜸'); T(!R('2번 자세히 알려줘'), '번호 목록이면 하던 길 그대로');
r = R('2번이랑 같은 문제가 있었던 제품 찾아줘'); T(r && /조립 틈 들뜸/.test(r.q) && !/#G77/.test(r.q) && /원인과 대책/.test(r.q), '같은 문제는 그 줄의 현상으로 찾는다');
r = R('그 건 담당자한테 대책 요청 메일 써줘'); T(r && /^담당자한테 대책 요청 메일 써줘/.test(r.q) && /조립 틈 들뜸/.test(r.q) && !/\d번/.test(r.q), "'그 건' 은 방금 고른 줄");
w._qaPendingWrite = { at: Date.now(), tool: { id: 'gw_mail_send' }, args: { to: 'a@x.example', subject: '제목', body: '본문' } };
r = R('받는 사람은 첫 번째 메일 보낸 분으로 해줘'); T(r && /^메일 초안 고치기/.test(r.q) && /a@x\.example/.test(r.q) && R(r.q) === null, '기다리는 초안을 고친다');
T(!R('받는 사람이 누구야?'), '묻는 말은 고치기가 아니다'); w._qaPendingWrite = null; T(!R('받는 사람은 첫 번째 메일 보낸 분으로 해줘') , '초안이 없으면 안 건드린다');
r = R('최근에 도착한 시험 성적서 통과했는지 알려줘'); T(r && r.direct === '_qaMailTopic9', '성적서는 45일 메일에서'); base = { direct: 'x' }; T(R('오늘 할 일').direct === 'x', '다른 답은 그대로');
const d = { console, _qaKwSeqHit: () => true, APPROVAL_DOC_TYPES: [{ form: '의뢰서', kw: ['의뢰서'] }], localStorage: { getItem: () => null } }; d.window = d; vm.createContext(d); const s52 = src('52-approval-doctypes.js'), i = s52.indexOf('window._qaIsReplyAsk'); vm.runInContext(s52.slice(i, s52.indexOf('\n', i)), d);
T(d._qaIsReplyAsk('"제작 의뢰서 상신 요청" 메일에 답장 써줘') && d._qaIsReplyAsk('2번에 회신 메일 작성해줘') && !d._qaIsReplyAsk('의뢰서 기안 작성해줘') && !d._qaIsReplyAsk('회신 온 메일 보여줘'), '답장 부탁과 기안 부탁을 가른다');
console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
