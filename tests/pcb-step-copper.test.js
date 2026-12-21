// 🟩 STEP 배선·실크 면(js/122 sheet·pholes) — node tests/pcb-step-copper.test.js [나올.step]   (가짜 없음 — 윤곽 따라가기는 브라우저 캔버스라 tests/pcb-viewer.html 이 본다)
//   나온 파일은 OpenCascade 로: python -I tests/test_pcb_step.py 나올.step (면 모델은 솔리드 수에 안 셈)
const W = global.window = global; global.document = { addEventListener() {}, getElementById: () => null };
require('../js/122-pcb-dims.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
const t = W._pcbStep('T', [
    { name: 'PCB', rgb: [0.1, 0.4, 0.1], pts: sq(0, 0, 20), holes: [{ x: 5, y: 5, r: 0.4 }], z0: 0, z1: 1.6 },
    { name: 'TRACE T', rgb: [0.3, 0.6, 0.3], sheet: true, pts: sq(2, 2, 6), pholes: [sq(4, 4, 2).reverse()], z0: 1.6, z1: 1.635 },
    { name: 'TRACE B', rgb: [0.3, 0.6, 0.3], sheet: true, down: true, pts: sq(2, 2, 6), z0: -0.035, z1: 0 }]);
ok((t.match(/MANIFOLD_SOLID_BREP/g) || []).length === 1 && (t.match(/SHELL_BASED_SURFACE_MODEL/g) || []).length === 2, '판은 솔리드, 동박은 면 두 장');
ok((t.match(/MANIFOLD_SURFACE_SHAPE_REPRESENTATION/g) || []).length === 1 && /SHAPE_REPRESENTATION_RELATIONSHIP/.test(t), '면 모델이 판과 이어짐');
ok((t.match(/FACE_BOUND\(/g) || []).length >= 2, '동박 면의 구멍(안쪽 고리)');
ok(/,\(0\.,0\.,-1\.\)\)/.test(t) && !/NaN|undefined/.test(t), '아랫면 동박은 아래를 본다');
ok((t.match(/STYLED_ITEM/g) || []).length === 3, '색 3개');
const t2 = W._pcbStep('T', [{ name: 'PCB', pts: sq(0, 0, 10), z0: 0, z1: 1.6 }]); ok(!/SURFACE_SHAPE|RELATIONSHIP/.test(t2), '면이 없으면 예전과 같은 STEP');
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], t);
console.log((n - bad) + '/' + n + (bad ? ' FAIL' : ' OK')); process.exit(bad ? 1 : 0);
