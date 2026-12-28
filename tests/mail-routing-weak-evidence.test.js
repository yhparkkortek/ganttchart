// 근거가 약한 배치는 사람을 기다린다(js/74 weakEvidence) — node tests/mail-routing-weak-evidence.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const st = {}, w = { localStorage: { getItem: k => (k in st ? st[k] : null), setItem(k, v) { st[k] = String(v); }, removeItem(k) { delete st[k]; } }, console: { log() { }, warn() { }, info() { }, error() { } }, setTimeout: () => 0, setInterval: () => 0, addEventListener() { }, _t: k => k, document: { getElementById: () => null, addEventListener() { }, querySelector: () => null, querySelectorAll: () => [] } };
w.window = w; vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/74-mail-routing.js'), 'utf8'), vm.createContext(w));
const C = [{ drive_file_id: 'a', file_name: 'HWABUN_ZINNIA_10.0.json', model: 'ZINNIA', customer: 'HWABUN>ZINNIA', keywords: ['ZINNIA', 'PN : 7771234-VAR REV A'] },
           { drive_file_id: 'b', file_name: 'SSIAT_MARIGOLD_20.0.json', model: 'MARIGOLD', customer: 'SSIAT>MARIGOLD', keywords: ['MARIGOLD'] }];
const J = (subject, body) => w.mailRouteJudge({ subject, body, sender: 'x@example.com', refs: [] }, C, null);
let ok = 0, bad = 0; const T = (c, m) => { c ? ok++ : (bad++, console.log('❌ ' + m)); };
const Q = s => '\nFrom: x\nSubject: ' + s + '\n지난번 ZINNIA 처럼 했습니다';
T(J('흙 방향 문의', '물 주기를 확인 부탁드립니다').decision !== 'auto', '단서 없으면 배치하지 않는다');
T(J('흙 방향 문의', 'ZINNIA 물 주기를 확인 부탁드립니다').decision === 'auto', '이번에 쓴 글에 이름이 있으면 배치');
T(J('흙 방향 문의', '확인 부탁드립니다' + Q('다른 화분 이야기')).basis === 'weak_evidence', '제목이 다른 옛 글에만 이름이 있으면 기다린다');
T(J('RE: 흙 방향 문의', '확인 부탁드립니다' + Q('흙 방향 문의')).decision === 'auto', '같은 제목으로 이어 온 답장은 배치');
T(J('jira issue 확인', 'ZINNIA │ ABCDE-1 │ 물\n다른 것 │ FGHIJ-2 │ 흙').basis === 'weak_evidence', '여러 제품이 든 이슈 목록은 기다린다');
C[1].keywords.push('50' + '9001'); const J2 = (s, b) => w.mailRouteJudge({ subject: s, body: b, sender: 'x@example.com', refs: [] }, C.map(c => Object.assign({}, c)), null);
{ const j = J2('ZINNIA 의뢰서', '제품 번호 50' + '9001 입니다'); T(j.basis === 'weak_evidence' && /MARIGOLD/.test(j.candidates[0].file_name), '본문 제품 번호가 다른 프로젝트 것이면 기다리고 그 프로젝트를 먼저 보인다'); }
T(J2('ZINNIA 의뢰서', '제품 번호 50' + '9002 입니다').decision === 'auto', '모르는 번호는 막지 않는다');
T(J('화분 규격 문서', '첨부: 화분 기준서 (Rev A).pdf').decision !== 'auto', 'Rev A 는 단서가 아니다');
console.log(ok + '/' + (ok + bad)); if (bad) process.exit(1);
