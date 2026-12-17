// 📏 회로 3D 치수(js/122) — node tests/pcb-dims.test.js   (가짜는 NAS 읽기·쓰기 둘. 내역은 사내 형식을 본뜬 합성)
'use strict';
global.window = {};
require('../js/122-pcb-dims.js');
const W = window, res = [], ok = (c, m) => res.push([!!c, m]);
const f = (s, g) => JSON.stringify(W._pcbDescDims(s, g));
const is = (s, o) => { const r = W._pcbDescDims(s, '') || {}; ok(Object.keys(o).every(k => r[k] === o[k]), s + ' → ' + f(s, '')); };
is('INDU>S,WIR,47UH,5A,AAA1580M-470,15X15X8', { l: 15, w: 15, h: 8 });
is('INDU>S,WIR,10uH,2.45A,AAA6045S100MT,6.= 0x6.0x4.5', { l: 6, w: 6, h: 4.5 });
is('INDU>S,WIR,22UH,3.6A,AAA1280T-220,12x1= 2x8.0', { l: 12, w: 12, h: 8 });
is('CAP>D,ELE,22UF,100V,AAA100VB22M,20%,8X1= 1.5,-40℃/105℃', { l: 8, h: 11.5, round: true });
is('CAP>S,POL,100uF,7V,7VS100MB6,20%,5.0X5.= 9,-55℃/105℃', { l: 5, h: 5.9, round: false });
is('X-TAL>S,12M,12pF,F2120,30ppm,4P,3.= 2x2.5.0.6T,AAA', { l: 3.2, w: 2.5, h: 0.6 });
is('X-TAL>S,14.31M,16pF,JY-16-14.3= 1818,30ppm,2P,11.4x4.7x4.2T,AAA', { l: 11.4, w: 4.7, h: 4.2 });
is('IC_TCH>B,CAP,80CH,E80,3.0/3.6V,289= P,BGA(14X14X1.06)', { l: 14, h: 1.06 });
is('RES>S,CHP,2012,0R,J,RC0805JR-070R,1/8W', { l: 2, w: 1.25, pkgH: 0.6 });
is('MLCC>105,16,1005,X5R,CC0402KRX5R7BB105', { l: 1, w: 0.5, pkgH: 0.55 });
is('PCB SUB>BD,V03A,FR-4,2L,1.6T,142X1= 16,2X2', { pcb: 1.6 });
is('PCB TCH>BD,V00,FR-4,4L,1.4T,14= 7X122,1X2', { pcb: 1.4 });
ok(W._pcbDescDims('CON>S,NOR,12507WR-06L,6P1MR,125', '') === null, '커넥터 숫자는 치수로 안 읽음');
const dim = (d, foot) => W._pcbDimOf({ foot: foot || '' }, { code: '111111', desc: d, grp: '' });
let d = dim('IC_LEDRV>S,4CH,MP1,10/350mA,55V= ,5/28V,16P,TSSOP16-EP'); ok(d.src === 'pkg' && d.h === 1.2, 'TSSOP 최대 1.2');
d = dim('IC_REG>S,STD,1CH,MP1,3A,0.8/14.4V,= 4.7/16V,6P,TSOT23-6'); ok(d.h === 1, 'TSOT23 은 SOT23 보다 먼저 1.0');
d = dim('TR>S,FET-N,150V/26A,20V,FDD,3P,T= O-252,AAA'); ok(d.h === 2.4, '이어진 내역의 TO-252 → 2.4');
d = dim('CON>S,NOR,12507WR-06L,6P1MR,125', 'CON_SOT23'); ok(d.src === 'est' && d.h === null, '커넥터는 높이를 지어내지 않음(어림)');
ok(W._pcbThickOf([{ desc: 'RES>S,CHP,1005' }, { desc: 'PCB SUB>A,FR-4,2L,1.2T,14=', desc2: '2X116' }]) === 1.2, '판 두께 = BOM');
// 📐 도면 글자의 총 두께
const TT = (...a) => W._pcbThickOfTexts(a.map(t => ({ t })));
ok(TT('R12', 'SIZE : 147 X 122 / 4L / 1.4T') === 1.4 && TT('PCB THICKNESS : 1.2mm') === 1.2 && TT('FR-4, 2L, 1T') === 1, '도면 글자에서 두께');
ok(TT('SW1 2T', 'J1', '1.6TX') === null, '두께가 아닌 글자는 안 읽는다'); ok(TT('SIZE : 10 X 10 / 4L / 1.6T', 'SIZE : 9 X 9 / 2L / 1.0T') === null, '서로 다르면 모르는 것으로');
// 🔎 설치지점 없는 BOM — 도면 부품 이름의 품번으로 자재 찾기(하나로 정해질 때만)
const L9 = [{ code: '111111', desc: 'JACK USB>M,3,C,SR,UX4191-24AB100A1,H,= 24P,PCB' }, { code: '222222', desc: 'DIODE TVS>S,SMAX12A-TR,2= P,DO-214AA-2,ST' }, { code: '333333', desc: 'DIODE>S,SMAX99Z-TR,DO-214AA-2,ST' }];
ok((W._pcbCodeByName('J_UX4191-24AB100A1', L9) || {}).code === '111111', '품번이 든 이름 → 그 자재');
ok(!W._pcbCodeByName('D_DO-214AA-2', L9), '포장 규격 이름으로는 안 잇는다'); ok(!W._pcbCodeByName('J_UX4191', L9), '품번이 다 안 맞으면 안 잇는다');
ok(!W._pcbCodeByName('J_UX4191-24AB100A1', L9.concat({ code: '444444', desc: 'JACK,UX4191-24AB100A1,BLK' })), '둘이 맞으면 추측하지 않는다');
(async () => {
    // 확정값 — 남이 넣은 값을 안 지우고, 못 읽으면 안 쓴다
    let store = { items: { '222222': { h: 3 } } }, fail = false, puts = 0;
    W.nasAppFile = { get: async () => { if (fail) throw new Error('x'); return JSON.parse(JSON.stringify(store)); }, put: async (r, o) => { puts++; store = o; } };
    W._appUserKey = 'tester';
    await W._pcbDimsSave('111111', { l: 10, w: 6, h: 4.6, f: 5 });
    ok(store.items['222222'].h === 3 && store.items['111111'].by === 'tester', '확정 저장 — 다른 사람 값 그대로');
    d = dim('CON>S,NOR,12507WR-06L,6P1MR,125'); ok(d.src === 'fix' && d.h === 4.6 && d.f === 5 && d.xy === 'fix', '확정값이 이긴다');
    fail = true; let threw = false; try { await W._pcbDimsSave('333333', { h: 1 }); } catch (e) { threw = true; } ok(threw && puts === 1, '읽기 실패면 안 씀'); fail = false;
    await W._pcbDimsSave('111111', null); ok(!store.items['111111'] && dim('CON>S,NOR,X,6P1MR,125').src === 'est', '↺ 되돌리기');
    // STEP — 글 모양(읽히는지는 OpenCascade 로 따로: tests/test_pcb_step.py)
    const m = { board: { bbox: [10, 20, 60, 50], outline: [[10, 20], [60, 20], [60, 50], [10, 50]], th: 1.6, thSrc: 'bom' }, bigHoles: () => [{ x: 15, y: 25, d: 3.5 }, { x: 55, y: 45, d: 3.5 }],
        list: () => [{ ref: 'L1', code: '1', name: 'COIL', src: 'bom', h: 8, side: 't', x: 35, y: 35, sx: 15, sy: 15, rot: 0.3 }, { ref: 'C1', code: '2', src: 'bom', h: 11.5, side: 't', x: 50, y: 28, sx: 8, sy: 8, rot: 0, round: true }, { ref: 'R1', src: 'pkg', h: 0.4, side: 'b', x: 20, y: 40, sx: 1, sy: 0.5, rot: 0 }, { ref: 'J9', src: 'est', h: 5, side: 't', x: 12, y: 40, sx: 5, sy: 8, rot: 0, ghost: true }, { ref: 'TP1', mark: true }] };
    const s = W._pcbStepOfMount("한글 BOARD'A", m);
    ok(s.solids === 4 && s.skip === 1 && s.holes === 2 && s.n.est === 0, 'STEP = 판 + 부품 3 · BOM 에 없는 것 빼고 · 시험점 빼고');
    ok((s.text.match(/MANIFOLD_SOLID_BREP/g) || []).length === 4 && /'L1 1 COIL \[BOM H8\]'/.test(s.text) && /PRODUCT\('BOARD''A'/.test(s.text) && !/[^\x00-\x7f]/.test(s.text) && !/NaN|undefined/.test(s.text), '솔리드 이름·따옴표·ASCII');
    const ids = new Set((s.text.match(/^#\d+/gm) || [])), refs = new Set((s.text.replace(/^#\d+=/gm, '').match(/#\d+/g) || [])); ok([...refs].every(r => ids.has(r)), 'STEP 참조가 모두 있음');
    if (process.argv[2]) require('fs').writeFileSync(process.argv[2], s.text);
    const a = W._pcbDimsAoa(m); ok(a[1][4] === 25 && a[1][8] === 8 && a.some(r => r[2] === 'Ø3.5' && r[4] === 5), '치수표 — 자리는 판 왼쪽 아래 기준 · 구멍');
    const bad = res.filter(r => !r[0]); bad.forEach(r => console.log('FAIL', r[1]));
    console.log((res.length - bad.length) + '/' + res.length + (bad.length ? ' FAIL' : ' OK')); process.exit(bad.length ? 1 : 0);
})();
