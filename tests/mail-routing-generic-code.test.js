// '49inch'·'32tpr' 처럼 크기+종류뿐인 단서는 그 프로젝트의 고객사가 같이 있을 때만 센다. 진짜 js/74, 후보는 합성. node tests/mail-routing-generic-code.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const st = {}, w = { localStorage: { getItem: k => (k in st ? st[k] : null), setItem(k, v) { st[k] = String(v); }, removeItem(k) { delete st[k]; } }, console: { log() {}, warn() {}, info() {}, error() {} },
    setTimeout: () => 0, setInterval: () => 0, addEventListener() {}, _t: k => k, document: { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] } };
w.window = w; vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '74-mail-routing.js'), 'utf8'), vm.createContext(w));
const P = (id, model, customer, keywords, inch) => ({ drive_file_id: id, file_name: id + '.json', model, customer, keywords: keywords || [], inch: inch || '' });
const C = [P('a', 'ALPHAWAVE', 'ACME>ALPHAWAVE', ['49inch', '502901']), P('b', 'ZULUTONE', 'ZETA>ZULUTONE', ['502902']), P('c', 'BRAVOCAST', 'ACME>BRAVOCAST', ['502903'])];
const J = (subject, body) => w.mailRouteJudge({ subject, body: body || '', sender: '', refs: [] }, C, null); let ok = 0, bad = 0;
const T = (c, m) => { if (c) ok++; else { bad++; console.log('❌ ' + m); } };
let j = J('[Zulutone 49inch] 생산 확인'); T(j.decision === 'auto' && j.target.drive_file_id === 'b', '다른 고객의 49inch 가 충돌을 만들지 않음: ' + j.decision + ':' + j.basis);
j = J('ACME 49inch 샘플 요청'); T(j.decision === 'auto' && j.target.drive_file_id === 'a', '고객사가 같이 있으면 그 단서로 배치: ' + j.decision + ':' + j.basis);
j = J('49inch 견적 문의'); T(j.decision !== 'auto', '49inch 뿐이면 배치하지 않음: ' + j.decision + ':' + j.basis);
let n = w.mailRouteNamedIn({ subject: '생산일정 확인', body: '502901 / 502902 / 502903 일정', sender: '', refs: [] }, C); T(n.length === 3, '관리번호가 적힌 세 곳: ' + n.length);
T(J('생산일정 확인', '502901 / 502902 / 502903 일정').decision !== 'auto', '본문에 여럿 적힌 것은 자동으로 뿌리지 않음');
n = w.mailRouteNamedIn({ subject: '49inch 자료', body: '', sender: '', refs: [] }, C); T(n.length === 0, '흔한 말은 적힌 곳이 아님');
const sig = w._mailRouteCandSig(C); C[1].keywords.push('새말'); T(sig !== w._mailRouteCandSig(C), '프로젝트 키워드가 바뀌면 다시 본다');
const D = [P('k', 'KILO75', 'KILO', [], '75'), P('m', 'MIKE>MVD-C(49)', 'MIKE>MIKELIMA', ['MIKELIMA'])];
const K = s => w.mailRouteJudge({ subject: s, body: '', sender: '', refs: [] }, D, null);
T(K('KILO>32TPR 전환 요청').decision === 'wait', '32TPR 은 75 인치 프로젝트로 안 감'); T(K('MIKE>MIKELIMA>BTN(15.6) 등록').decision === 'wait', 'BTN(15.6) 은 49 인치 프로젝트로 안 감');
T(K('KILO 75 점검').decision === 'auto', '크기가 없으면 그대로 배치');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
