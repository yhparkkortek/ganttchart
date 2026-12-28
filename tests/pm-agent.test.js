// 🧑‍💼 PM 업무 에이전트(js/146) — 말 알아듣기 · 자료에 없는 숫자 비우기 · 약속 빼기. 가짜는 window 뿐(이름·제품은 지어낸 것)
//   node tests/pm-agent.test.js
const fs = require('fs'), path = require('path');
const W = { localStorage: { getItem: () => null, setItem() { } } };
new Function('window', 'localStorage', 'setTimeout', 'document', fs.readFileSync(path.join(__dirname, '../js/146-pm-agent.js'), 'utf8'))(W, W.localStorage, () => { }, {});
let bad = 0; const ok = (n, c) => { console.log((c ? '  ok ' : '  FAIL ') + n); if (!c) bad++; };
const A = W.PM_AGENT, g = W._pmAgent;
['오늘 할 일 준비해줘', '내 일 대신 해줘', '오늘 할일 준비해줘', '할 일 좀 미리 준비해 둬', '내 할 일 대신 처리해줘', '오늘 업무 준비해줘'].forEach(q => ok('부르는 말: ' + q, A.ask.test(q)));
['오늘 할 일 뭐야', '오늘 할 일 알려줘', '내일 회의 준비해줘', '샘플 준비해줘', '내 일정 보여줘', '3번 준비해줘'].forEach(q => ok('다른 길: ' + q, !A.ask.test(q)));
const src = '12/10 시료 26매 요청. 일정 확인되면 조율 하도록 하겠습니다. 모델 AB315-N41';
ok('자료에 있는 날짜·수량은 그대로', g.ground('12/10 에 26매 요청한 AB315-N41 건입니다', src).t === '12/10 에 26매 요청한 AB315-N41 건입니다');
ok('없는 날짜는 비운다', /\[확인 필요: 날짜\]/.test(g.ground('1/15 까지 부탁드립니다', src).t));
ok('없는 수량은 비운다', /\[확인 필요: 숫자\]/.test(g.ground('48매 부탁드립니다', src).t));
ok('없는 약속은 뺀다', g.unpromise('검토 부탁드립니다. 바로 반영하겠습니다.', src) === '검토 부탁드립니다.');
ok('내가 적었던 약속은 둔다', /조율/.test(g.unpromise('일정을 조율하겠습니다.', src)));
ok('인사는 둔다', /감사/.test(g.unpromise('답변 주시면 감사하겠습니다.', src)));
const qs = g.questions('자료를 공유 드립니다. 견본을 먼저 받아봐야 할지…. 내용 확인 부탁 드립니다.');
ok('상대가 물은 말을 뽑는다', qs.length === 1 && /받아봐야 할지/.test(qs[0]));
ok('물은 말에 답이 없으면 빈칸을 맺음말 앞에', /받았습니다\.\n\[확인 필요: "견본을 먼저 받아봐야 할지[^\]]*\]\n감사합니다\.$/.test(g.holdQ('자료 잘 받았습니다.\n감사합니다.', qs)));
ok('물은 말이 없으면 그대로', g.holdQ('알겠습니다.', []) === '알겠습니다.');
ok('개발 일이 아닌 제목', ['급여 명세 안내', '송년 행사 참석', '사무용품 신청'].every(s => A.noise.test(s)));
ok('시험·샘플·단종은 개발 일', ['신뢰성 시험 의뢰', '시제품 출고 일정', '패널 EOL 안내'].every(s => A.work.some(w => w[1].test(s))));
console.log(bad ? '실패 ' + bad : '통과'); process.exit(bad ? 1 : 0);
