/* 개인 메일 제목은 걸리고 업무 메일은 안 걸리는가 — node tests/private-mail.test.js */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/04a-core-app-globals.js'), 'utf8');
const window = { fetch: null }, localStorage = { v: null, getItem() { return this.v; } };
new Function('window', 'localStorage', src.slice(src.indexOf('window.PRIV_SJ = ')))(window, localStorage); const P = window._isPrivMail;
let ok = 0, bad = 0; const T = (c, n) => { if (c) ok++; else { bad++; console.log('❌ ' + n); } };
['올해 인사평가 안내', '급여 명세서', '성과급 지급 안내', '법인 카드 사용 내역', '연봉 계약'].forEach(s => T(P(s), s));
['화분 신뢰성 시험 결과', '씨앗 샘플 평가 요청', '흙 납기 회신', '카드 리더 시험', ''].forEach(s => T(!P(s), s));
window.TaskInbox = { load: () => [{ mailRaw: { subject: '상반기 성과급 명세서' } }, { mailRaw: { subject: '화분 도면' } }, { task: 1 }] };
T(window._qaCards().length === 2 && window.TaskInbox.load().length === 3, '문답이 읽는 보관함 카드에서만 빠지고 보관함 자체는 그대로');
// 문답 파일은 보관함을 바로 읽지 않는다 — 새 답을 더할 때 빠뜨리지 않게
for (const f of ['99-qa-gantt-dates', '109-qa-followup', '41-qa-write-tools', '149-pm-list-mail']) { const x = fs.readFileSync(path.join(__dirname, '../js/' + f + '.js'), 'utf8').replace(/_qaCards \? \w+\._qaCards\(\) : \w+\.TaskInbox\.load\(\)/g, ''); T(!/TaskInbox\.load\(\)/.test(x), f + ' 는 보관함을 _qaCards 로 읽는다'); }
T(P('화분 건', '나래님만 알고 계세요') && !P('화분 건', '이 부품만 알루미늄입니다'), '본문에 혼자만 알라고 적은 글');
localStorage.v = '1'; T(!P('급여 명세서'), '끄기');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
