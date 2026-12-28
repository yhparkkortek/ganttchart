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
const E = [P('t4', 'TANGOLINE', 'ACME>TANGOLINE', ['502911'], '4.3'), P('t3', 'TANGOLINE', 'ACME>TANGOLINE', ['502912'], '3'), P('h7', 'HOTELVIEW75', 'ACME>HOTELVIEW', []), P('h2', 'HOTELVIEW 23.8 BTN', 'ACME>HOTELVIEW 23.8 BTN', []), P('h3', 'HOTELVIEW 32', 'ACME>HOTELVIEW 32', []), P('h4', 'HOTELVIEW 49', 'ACME>HOTELVIEW 49', []), P('z', 'YANKEEBOX', 'ZETA>YANKEEBOX', [], '43')];
const X = s => { const q = w.mailRouteJudge({ subject: s, body: '', sender: '', refs: [] }, E, null); return q.basis === 'name_size' ? q.target.drive_file_id : q.decision + ':' + q.basis; };   // 이 규칙이 나섰을 때만 id
T(X('ACME Tangolne 4.3" 보드 전원 확인') === 't4', '이름(한 글자 빠짐)+크기가 한 곳: ' + X('ACME Tangolne 4.3" 보드 전원 확인'));
T(X('ACME Hotelview V75 - Parts request') === 'h7', '크기 칸이 비어도 모델 이름의 크기로: ' + X('ACME Hotelview V75 - Parts request'));
T(X('ACME Tangoline E2 > E3 전환 2종, 3D 파일') !== 't3', 'E3·3D 의 3 은 크기가 아님');
T(/^wait/.test(X('ACME Hotelview 12/23 일정')), '날짜는 크기가 아님: ' + X('ACME Hotelview 12/23 일정')); T(X('ACME Hotelview V75 / ZETA 43 점검') !== 'h7', '다른 고객이 같이 적히면 안 함');
T(!/^(t4|h7)$/.test(X('ACME Tangoline 4.3 / Hotelview V75 라벨')), '제품 이름이 둘이면 안 함'); T(X('ACME Hotelview V75 502999 요청') !== 'h7', '모르는 관리번호가 있으면 안 함');
// 보드 이름은 약한 단서 — 고객·제품 단서가 있으면 그쪽, 보드 이름뿐이면 보드 프로젝트로
const words = w._mailRoutePartWords([{ specs: { 'Part Name': 'ORCHIDA-8LP' } }, { specs: { 'Part Name': 'PBA-AD>MARIGOLD-DP,R1' } }, { specs: {} }]); T(words.includes('orchida') && words.includes('marigold') && !words.includes('dp'), '라이브러리에서 보드 이름을 읽음: ' + words.join());
const F = [P('bd', 'Scaler ORCHIDA', 'ACME>Scaler ORCHIDA', ['ORCHIDA']), P('za', 'WHISKEY', 'ZETA>WHISKEY', ['502921'])], B = (s, b) => { const q = w.mailRouteJudge({ subject: s, body: b || '', sender: '', refs: [] }, F, null); return q.decision === 'auto' ? q.target.drive_file_id : q.decision; };
const old = B('ZETA Whiskey 펌웨어 확인', 'ORCHIDA 보드 적용'); st.gantt_part_names_v1 = JSON.stringify({ at: Date.now(), n: words });
const w2 = Object.assign({}, w); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '74-mail-routing.js'), 'utf8'), w);   // 이름표를 읽은 새 화면
T(B('ZETA Whiskey 펌웨어 확인', 'ORCHIDA 보드 적용') === 'za', '다른 고객 제품이 적혀 있으면 그 제품으로(전엔 ' + old + '): ' + B('ZETA Whiskey 펌웨어 확인', 'ORCHIDA 보드 적용'));
T(B('ORCHIDA-8LP 샘플 제작') === 'bd', '제목에 보드 이름뿐이면 예전처럼 보드 프로젝트로: ' + B('ORCHIDA-8LP 샘플 제작'));
T(B('ZETA 라벨 요청', 'ORCHIDA 보드 적용') !== 'bd', '본문의 보드 이름 하나로 다른 고객 메일을 끌고 가지 않음: ' + B('ZETA 라벨 요청', 'ORCHIDA 보드 적용'));
const E9 = [['p1', 'fA', '303777 재고 문의'], ['p2', 'fA', 'BOM(303777) 변경'], ['p3', 'fB', '[ECO] 303777 멀티 등록'], ['p4', 'fC', '1303777 다른 번호']].map(e => ({ type: 'placed', key: e[0], subj: e[2].replace(/\s/g, ''), s: e[2], fid: e[1] }));
const cs = w.mailRouteCodeSeen('RE: 303777 단종', E9); T(cs.length === 1 && cs[0].fid === 'fA' && cs[0].n === 2 && cs[0].of === 3, '같은 코드 메일이 많이 있는 곳: ' + JSON.stringify(cs));
T(!w.mailRouteCodeSeen('RE: 303777 단종', E9.concat({ type: 'correct', key: 'p1', fid: 'fA' }, { type: 'correct', key: 'p2', fid: 'fA' })).some(x => x.fid === 'fA') && !w.mailRouteCodeSeen('재고 문의', E9).length, '사람이 뺀 기록은 안 세고, 코드가 없으면 추천 없음');
const HY = [P('hy', 'HOTEL', 'ACME>HOTEL', ['AB-1 32"']), P('hz', 'INDIA', 'ACME>INDIA', ['INDIAX'])], H9 = (s, b) => { const q = w.mailRouteJudge({ subject: s, body: b || '', sender: '', refs: [] }, HY, null); return q.decision === 'auto' ? q.target.drive_file_id : q.decision; };
T(H9('ACME photo', 'AB-1 topper is ready') === 'hy', '크기가 붙은 키워드의 앞 이름: ' + H9('ACME photo', 'AB-1 topper is ready')); T(H9('ACME photo', 'AB-12 / AB 1 / XAB-1 / AB-1-2 ready') !== 'hy', '하이픈까지 그대로일 때만');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
