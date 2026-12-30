// 🏥 의료비 신청서 — 붙여 넣은 표 읽기(js/111 _insaMedParse). 지어낸 이름만 쓴다.  node tests/insa-medical.test.js
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '../js/111-insa-guide.js'), 'utf8');
global.window = {};
const i = s.indexOf('window._insaMedParse = '), j = s.indexOf('\n    };', i);
eval(s.slice(i, j + 7));
const P = window._insaMedParse; let n = 0, ok = 0; const T = (c, m) => { n++; if (c) ok++; else console.log('실패:', m); };
const tsv = '의료비 신청서 작성해줘\n\nNo\t구분\t치료대상자\t치료시작일자\t치료종료일자\t치료장소\t진료과목\t본인부담금\n1\t자녀\t나래\t2030-03-04\t2030-03-05\t달빛 의원\t피부과\t6,900\n2\t본인\t달구\t2030-03-06\t2030-03-06\t별빛약국\t약국\t100\n합계\t\t\t\t\t\t\t7,000';
let r = P(tsv);
T(r.rows.length === 2 && !r.bad.length && r.sum === 7000, '탭 표와 합계');
T(r.rows[0].place === '달빛 의원' && r.rows[0].item === '피부과' && r.rows[0].end === '2030-03-05' && r.rows[0].cost === 6900, '띄어 쓴 병원 이름');
r = P('배우자 가람 2030.3.4 별빛의원 내과 12,000원'); T(r.rows.length === 1 && r.rows[0].end === '2030-03-04' && r.rows[0].item === '내과', '종료일이 없으면 시작일');
r = P('| 1 | 본인 | 달구 | 2030-03-06 | 2030-03-06 | 별빛약국 | 약국 | 100 |'); T(r.rows.length === 1 && r.rows[0].place === '별빛약국', '막대로 나눈 표');
r = P('1\t자녀\t나래\t2030-03-04\t2030-03-04\t\t피부과\t6,900'); T(!r.rows.length && r.bad.length === 1, '빈 칸이 있는 줄은 알린다');
r = P('자녀 나래 2030-03-04 2030-03-04 달빛 의원 정형 외과 100'); T(!r.rows.length && r.bad.length === 1, '띄어쓰기로는 병원과 과목을 못 나누는 줄');
T(!P('의료비 신청서 작성해줘').rows.length && !P('의료비 신청서 작성해줘').bad.length, '표가 없는 말');
console.log(ok + '/' + n); process.exit(ok === n ? 0 : 1);
