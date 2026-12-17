// 🧬 FFC 커넥터 — 품번으로 간격·방향·종류, 같은 계열 판정(js/121·134) — node tests/pcb-ffc-family.test.js   (가짜 없음, 화면 안 씀)
'use strict';
global.window = {}; global.document = { addEventListener() {} }; global.localStorage = { getItem: () => null };
['121-pcb-connector-3d', '134-pcb-wafer-vary'].forEach(f => require('../js/' + f + '.js'));
const W = window, res = [], ok = (c, m) => res.push([!!c, m]);
const S = (d) => W._pcbConnSpec({}, { desc: d }), F = (a, b, same) => W._pcbSameFamily(S(a), S(b), same), J = 'CON>S,FFC,05002HR-H30J05,30P1FR,050';
ok(S(J).kind === 'ffc' && S(J).pitch === .5 && S(J).right, '05002HR — 0.5 옆꽂이 FFC');
ok(S('CON>S,NOR,10022HS-12C,12P1MS').kind === 'ffc' && S('CON>S,NOR,10022HS-12C,12P1MS').pitch === 1, '내역에 FFC·간격이 없어도 10022HS = 1.0 FFC');
const nm = (v) => W._pcbConnSpec({ val: v, foot: '', pins: 12 }, null);
ok(nm('J_10003HR-12L').pitch === 1 && nm('J_12511HR-12RSK').pitch === 1.25 && nm('J_05005HS-H12J1').right === false, 'BOM 이 없을 때 — 품번으로');
ok(F('CON>S,FFC,05002HR-30J05(G),30P1MR,050', J, true), 'H(무할로겐)·(G)·암수 표기가 달라도 같은 부품');
ok(F('CON>S,FFC,05002HR-H40J05,40P1FR,050', J), '핀 수만 다른 같은 계열');
ok(!F('CON>S,FFC,05002HR-H30G5,30P1FR,050', J, true), '뒤 글자(모양)가 다르면 다른 부품');
ok(F('CON>S,FFC,05002HR-H96G4,96P1FR,050', 'CON>S,FFC,05002HR-H80G4,80P1FR,050'), '60핀이 넘는 것도');
ok(!F('CON>D,NOR,SMW200-04,4P1MS,200', 'CON>D,NOR,SMW200-04,4P1FS,200', true), '하네스 커넥터는 암수를 그대로 가린다');
ok(S('CON>S,FFC,0.5K-AS-30PWB,30P1FR,050').pitch === .5 && nm('J_0.5K-AS-30PWB').kind === 'ffc' && F('CON>S,FFC,0.5K-AS-24PWB,24P1FR,050', 'CON>S,FFC,0.5K-AS-30PWB,30P1FR,050'), 'HDGC 0.5K-AS — 품번 앞 숫자와 안 섞이고 같은 계열');
const bad = res.filter(r => !r[0]); bad.forEach(r => console.log('FAIL ' + r[1])); console.log((res.length - bad.length) + '/' + res.length + (bad.length ? ' 실패' : ' OK')); process.exit(bad.length ? 1 : 0);
