// 🗣 열린 기안 창의 칸을 말로 채우기 — node tests/approval-voice.test.js. 진짜 js/104, 가짜는 창의 입력칸뿐(칸 이름은 지어낸 것)
const fs = require('fs'), path = require('path');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const s = fs.readFileSync(path.join(__dirname, '../js/104-approval-learn.js'), 'utf8'), a = s.indexOf('    window.APV_VOICE = '), b = s.indexOf('    function boot() { wrapCompose();');
const rows = [['제목', '화분 시험'], ['화분 수', '2개'], ['시험 기간', '2025-10-05 ~ 2025-10-20'], ['화분 크기', '10'], ['비고', ''], ['담당', '나무꽃'], ['물주기 (1차)', 'x']].map(x => ({ label: x[0], srcValue: x[1], value: x[0] === '담당' ? '나무꽃' : '', isSubject: x[0] === '제목' }));
const E = {}, ev = []; rows.forEach((r, i) => { E['apv-v-' + i] = { value: r.value, dispatchEvent: e => ev.push(i + e.type) }; });
const w = { _apvPending: { form: '화분 시험 의뢰서', rows } }, doc = { getElementById: id => E[id] || null };
new Function('window', 'document', 'Event', s.slice(a, b))(w, doc, function (t) { this.type = t; });
const now = new Date(2026, 11, 28).getTime(), P = q => w._apvVoiceParse(q, rows, now), S = q => P(q).set.map(x => x.label + '=' + x.v).join('|');
T(S('화분 수는 3대, 시험 기간은 1/11~1/29 로 넣어줘') === '화분 수=3대|시험 기간=2027-01-11~2027-01-29', '두 칸을 한 마디로, 날짜는 원본 모양으로: ' + S('화분 수는 3대, 시험 기간은 1/11~1/29 로 넣어줘'));
T(S('화분수 5개로 바꿔줘') === '화분 수=5개' && S('비고에 물을 자주 줄 것 이라고 적어줘') === '비고=물을 자주 줄 것', '띄어쓰기가 달라도, 조사가 달라도: ' + S('비고에 물을 자주 줄 것 이라고 적어줘'));
T(S('기간은 1월 5일부터 1월 9일까지로 해줘') === '시험 기간=2027-01-05 ~ 2027-01-09', '줄여 부른 칸은 하나뿐일 때: ' + S('기간은 1월 5일부터 1월 9일까지로 해줘'));
const am = P('화분은 7로 넣어줘'); T(!am.set.length && am.ask.length === 1 && am.ask[0].labels.length === 2, '여러 칸에 맞으면 넣지 않고 되묻는다'); T(P('뚜껑은 파랑으로 넣어줘').miss[0] === '뚜껑' && !P('뚜껑은 파랑으로 넣어줘').set.length, '없는 칸은 없다고');
T(S('담당 비워줘') === '담당=' && S('물주기 1차는 월요일로 넣어줘') === '물주기 (1차)=월요일', '비우기 · 괄호가 든 칸: ' + S('물주기 1차는 월요일로 넣어줘'));
T(w._apvVoiceKind('화분 수는 3대로 넣어줘') === 'fill' && w._apvVoiceKind('비어 있는 칸 뭐 남았어?') === 'left' && !w._apvVoiceKind('담당자한테 메일 써줘') && !w._apvVoiceKind('오늘 할 일 알려줘') && !w._apvVoiceKind('#G5 상태 완료로 바꿔줘') && !w._apvVoiceKind('고객 사양 빈 칸 뭐 있어?'), '기안 말만 받는다');
// [2026-12-28] 틀리게 넣던 말들 — 확실한 것만 넣는다
rows.push(...[['환경 시험', 'x'], ['시험 목적', 'x'], ['포장 강도', '☐'], ['일반 성능', '☑'], ['의뢰자 (회로, 기구 포함)', 'x']].map(x => ({ label: x[0], srcValue: x[1], value: 'x' }))); rows.slice(7).forEach((r, i) => { E['apv-v-' + (7 + i)] = { value: 'x', dispatchEvent() { } }; });
T(S('비고에 "크기는 변경 없음, 시험 기간은 협의" 라고 적어줘') === '비고=크기는 변경 없음, 시험 기간은 협의' && S('비고에 크기는 그대로, 시험 기간은 협의 라고 적어줘') === '비고=크기는 그대로, 시험 기간은 협의', '한 값 안의 칸 이름은 값이다: ' + S('비고에 크기는 그대로, 시험 기간은 협의 라고 적어줘'));
T(S('시험 목적에 환경 시험 추가 확인 넣어줘') === '시험 목적=환경 시험 추가 확인', '이어진 말 속의 칸 이름: ' + S('시험 목적에 환경 시험 추가 확인 넣어줘'));
T(!P('비고에 오타 지워줘').set.length && P('비고에 오타 지워줘').odd[0] === '비고' && S('비고 지워줘') === '비고=', '일부를 지우라는 말에 칸을 통째로 비우지 않는다');
T(P('일반 성능이랑 포장 강도 체크로 넣어줘').box.length === 2 && !P('일반 성능이랑 포장 강도 체크로 넣어줘').set.length && P('포장 강도 체크해줘').box[0] === '포장 강도' && w._apvVoiceKind('포장 강도 체크해줘') === 'fill', '체크 칸에 글자를 넣지 않는다');
T(P('시험 기간은 다음 주 월요일부터 2주로 넣어줘').date[0] === '시험 기간' && !P('시험 기간은 다음 주 월요일부터 2주로 넣어줘').set.length, '날짜로 못 바꾸면 되묻는다');
T(S('의뢰자는 나무꽃, 바람들 으로 넣어줘') === '의뢰자 (회로, 기구 포함)=나무꽃, 바람들' && S('비고는 유로 넣어줘') === '비고=유로' && S('화분 수 5로 바꿔줘') === '화분 수=5', '쉼표가 든 값 · 로 끝나는 말: ' + S('의뢰자는 나무꽃, 바람들 으로 넣어줘'));
T(P('비고에 물 자주 추가해줘').set[0].add && S('화분 수 3대, 비고 없음 으로 넣어줘') === '화분 수=3대|비고=없음', '덧붙이기 · 조사 없는 말: ' + S('화분 수 3대, 비고 없음 으로 넣어줘'));
(async () => {
    const r = await w._qaApvVoice('화분 수는 3대로 넣어줘'); T(E['apv-v-1'].value === '3대' && ev.join() === '1input,1change' && /\(빈칸\) → \*\*3대\*\*/.test(r) && /시험 기간/.test(r) && !/\n- 담당/.test(r) && /임시저장은 하지 않았습니다/.test(r), '입력칸에 넣고, 남은 빈 칸을 알리고, 저장은 안 함');
    const l = await w._qaApvVoice('비어 있는 칸 뭐 남았어?'); T(/비어 있는 칸 4개/.test(l) && !/사양/.test(l), '기안의 빈 칸만: ' + l.split('\n')[0]);
    w._apvPending = null; T(!w._apvVoiceKind('화분 수는 3대로 넣어줘') && await w._qaApvVoice('x') === null, '창이 없으면 안 건드린다');
    console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
})();
