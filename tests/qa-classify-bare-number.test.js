// 🔢 js/33 _qaClassify — 자재번호만 보낸 질문은 SAP 로 확정되는가(2026-12-11 자동 신호 묶음).
// 실행: node tests/qa-classify-bare-number.test.js   (진짜 js/33 소스를 vm 에서, 가짜는 window 경계뿐)
const fs = require('fs'), path = require('path'), vm = require('vm');
const win = { QA_TOOL_PREFETCH: [], _qaMatchCapabilities: () => [] };
win.window = win;
const ctx = vm.createContext(Object.assign(win, { console, document: { getElementById: () => null, addEventListener() {} }, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() {} } }));
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '33-qa-router.js'), 'utf8'), ctx);
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; } else { fail++; console.log('❌', m); } }
const C = (q, hay) => win._qaClassify(q, hay == null ? '' : hay);
let r = C('654321');            ok(r.cls === 'sap' && r.confident, '번호만 → sap 확정 ' + JSON.stringify(r.scores));
r = C('654321', 'xx 654321 yy'); ok(r.cls === 'sap' && r.confident, '프로젝트 데이터에 있는 번호도 sap 확정 ' + JSON.stringify(r.scores));
r = C(' 654321, 123456 ');      ok(r.cls === 'sap' && r.confident, '번호 여럿 → sap 확정');
r = C('654321 재고');           ok(!(r.reasons.sap || []).some(x => /번호만/.test(x)), '말이 붙으면 "번호만" 신호 없음');
r = C('20261211');              ok(!(r.reasons.sap || []).some(x => /번호만/.test(x)), '날짜 8자리는 아님');
r = C('#G1234');                ok(!(r.reasons.sap || []).some(x => /번호만/.test(x)), '#G 행 번호는 아님');
r = C('STELLAR 지연 업무');     ok(r.cls !== 'sap', '프로젝트 질문은 그대로');
console.log(`${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
