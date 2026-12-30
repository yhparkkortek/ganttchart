/* 지난 기안의 번호·날짜·제품 번호를 새 기안에 물려주지 않는가 — node tests/approval-stale.test.js */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/47-approval-compose.js'), 'utf8');
const a = src.indexOf('    window.APV_STALE ='), b = src.indexOf('    var _apvCodes =');
const window = {}; new Function('window', src.slice(a, b))(window); const S = window._apvStale;
let ok = 0, bad = 0; const T = (c, n) => { if (c) ok++; else { bad++; console.log('❌ ' + n); } };
T(/번호/.test(S('ECO NO', 'ECO2601ZZ01', [])) && /번호/.test(S('ECR 번호', 'R-12', [])) && /번호/.test(S('관련 문서', 'RD9-2601-001', [])), '지난 번호');
T(/날짜/.test(S('요구 시행일', '2026-01-18', [])) && /날짜/.test(S('기간', '2026.01.18 ~ 2026.01.20', [])) && /날짜/.test(S('희망일', '26/1/18(월)', [])), '지난 날짜');
T(/제품/.test(S('적용 제품', '화분 590001', ['590002'])) && !S('적용 제품', '화분 590001', ['590001']), '다른 제품의 번호만');
T(!S('비고', '흙 3봉', []) && !S('구분', '양산', []) && !S('제품', '화분', []) && !S('변경 내용', '2026-01-18 회의에서 정함', []) && !S('수량', '590001', []) && !S('x', '', []), '그대로 두어도 되는 값');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
