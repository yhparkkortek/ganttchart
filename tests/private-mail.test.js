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
const K = window._qaMaskSecret, hid = t => !/zz9q!77|77778888/.test(K(t)) && /가림/.test(K(t));
['파일 비밀번호 : zz9q!77 입니다', '비번 77778888', '아이디/비번 77778888', 'PW: zz9q!77', 'Password zz9q!77', '비밀번호는 zz9q!77'].forEach(s => T(hid(s), '가림: ' + K(s)));
['password reset 안내', '비밀번호를 바꿔 주세요', 'PW 단자 확인', '비밀번호 분실 시 문의', '화분 PWM 77778888'].forEach(s => T(K(s) === s, '그대로: ' + K(s)));
for (const [f, re] of [['14a-ai-mail-analysis-1', /_qaMaskSecret\(prompt\)/g], ['142-qa-claude-agent', /_qaMaskSecret\(v\)/g]]) T((fs.readFileSync(path.join(__dirname, '../js/' + f + '.js'), 'utf8').match(re) || []).length === (f[2] === 'a' ? 2 : 1), '내보내는 길에서 가림 ' + f);
['아이디/비번: pot01 / zz9q!77', 'ID/PW : pot01 / zz9q!77', 'ID / PASSWORD: pot01, zz9q!77', '아이디/비번 pot01 zz9q!77'].forEach(s => T(hid(s), '뒤의 비밀번호까지 가림: ' + K(s)));
T(!/1234567/.test(K('씨앗 990101-1234567 끝')) && ['ID/PW 변경 안내', '화분 991301-1234567', '흙 990101-5234567', '계정/비번 문의는 나래에게'].every(x => K(x) === x), '주민번호 모양만 가리고 보통 말은 그대로');
// 💳 16자리 카드번호 — 내보낼 때와 목록 표에서(번호는 지어낸 것)
const C16 = ['9876', '1111', '2222', '3333'], CK = window._maskCardNo; T([' ', '-', '\u00a0'].every(g => !CK('화분값 카드 ' + C16.join(g) + ' 입니다').includes('2222')) && !K('카드번호: ' + C16.join('')).includes('2222'), '카드번호 가림'); T(['화분 2027 0104 2027 0111', '묶음 987611112222333344', '전화 010-9876-1111', '번호 ' + C16.join('')].every(x => CK(x) === x), '날짜·전화·긴 번호는 그대로'); T(/_maskCardNo\(html\)/.test(fs.readFileSync(path.join(__dirname, '../js/04h-core-app-upload-utils-3.js'), 'utf8')), '메일 목록 표에서도 가림');
localStorage.v = '1'; T(!P('급여 명세서'), '끄기');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
