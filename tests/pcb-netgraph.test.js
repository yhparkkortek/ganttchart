// 🔗 js/117 연결도 계산 검사 — `node tests/pcb-netgraph.test.js`. 진짜 js/117·js/115 소스, 합성 넷.
const fs = require('fs'), path = require('path'), vm = require('vm');
const noop = () => {}, doc = { addEventListener: noop, getElementById: () => null, querySelectorAll: () => [], createElement: () => ({ style: {} }), head: { appendChild: noop }, body: { appendChild: noop } };
const ctx = { console, setTimeout: noop, requestAnimationFrame: noop, localStorage: { getItem: () => null, setItem: noop }, document: doc, TextDecoder };
ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['js/97-dxf-view.js', 'js/115-pcb-viewer.js', 'js/117-pcb-netgraph.js', 'tests/pcb-viewer-fixtures.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const gnd = ['U1.8', 'U2.4', ...Array.from({ length: 20 }, (_, i) => 'C' + (i + 1) + '.2')];
const info = { nets: {
    SCL: { pins: ['U1.1', 'U2.6', 'R1.2'] }, SDA: { pins: ['U1.2', 'U2.5', 'R2.2'] }, '3V3': { pins: ['U1.3', 'U1.4', 'R1.1', 'R2.1', 'C1.1', 'C2.1', 'C3.1'] },
    GND: { pins: gnd }, VOUT: { pins: ['U1.5', 'L1.1'] }, '+5V': { pins: ['U1.10', 'C4.1'] }, BUS: { pins: ['U1.7', ...Array.from({ length: 9 }, (_, i) => 'J' + (i + 1) + '.1')] }, ONE: { pins: ['U1.6'] }
}, parts: { U1: { val: 'MCU', pins: { 1: {}, 9: {} } }, R1: { val: '10K' }, X9: { pins: { 1: {} } } } };
const bom = { U1: { code: '200001', desc: 'MCU IC' }, R1: { code: '200002', desc: 'RES' } };
const g = ctx._pcbNetGraph(info, { ref: 'U1' }, { bomOf: r => bom[r] || null, bomKnown: true }), row = n => g.rows.find(r => r.net === n);
ok(g.kind === 'part' && g.rows.length === 8, '넷 8줄');
ok(row('SCL').nbs.map(o => o.ref).join() === 'U2,R1', '이웃: 핀 많은 부품 먼저');
ok(row('SCL').nbs[1].far === '3V3' && !row('SCL').nbs[0].far, '핀 2개 부품은 건너편 넷(R1 → 3V3)');
ok(row('3V3').pins.join() === '3,4' && row('3V3').rail, '같은 넷의 핀은 한 줄 · 전원 접힘');
ok(row('GND').rail && row('GND').more === 21 && !row('GND').nbs.length, 'GND 접힘(부품 21)');
ok(!row('+5V').rail && row('+5V').nbs[0].ref === 'C4', '이름이 전원이라도 핀이 적으면 펼침');
ok(['3.3V_AVDD', '+12V', 'AGND', 'VCC', '1P8V'].every(n => ctx.PCB_NETGRAPH.railRe.test(n)) && !['I2C_SCL', 'RESETS', 'BL_PWM', 'V_SYNC'].some(n => ctx.PCB_NETGRAPH.railRe.test(n)), '전원 이름 판정');
ok(row('BUS').nbs.length === 6 && row('BUS').more === 3, '넷당 6개 + 외 3');
ok(row('ONE').nbs.length === 0 && row('ONE').more === 0, '이어진 부품 없는 넷');
ok(g.rows.slice(-2).every(r => r.rail), '접은 넷은 맨 아래');
ok(g.nc.join() === '9', '넷 없는 핀 = 9');
ok(g.me.code === '200001' && row('SCL').nbs[0].noBom && !row('SCL').nbs[1].noBom, 'BOM 코드 · BOM 에 없음 표시');
ok(!ctx._pcbNetGraph(info, { ref: 'U1' }, {}).rows[0].nbs[0].noBom, 'BOM 을 모르면 없다고 말하지 않음');
const n = ctx._pcbNetGraph(info, { net: 'GND' }, {});
ok(n.nParts === 22 && n.nPins === 22 && n.hidden === 0, '넷 보기: 붙은 부품 전부');
ok(ctx._pcbNetGraph(info, { ref: 'X9' }, {}).rows.length === 0 && ctx._pcbNetGraph(info, { ref: 'ZZ' }, {}) === null && ctx._pcbNetGraph(info, { net: 'ZZ' }, {}) === null, '넷 없는 부품·모르는 이름');
ok(!ctx._pcbNetGraphOk({ nets: null }) && !ctx._pcbNetGraphOk({ nets: { A: { pins: ['R1.1'] } } }) && ctx._pcbNetGraphOk(info), '넷 정보 없는 자료(거버만)는 연결도 없음');
const svg = ctx._pcbNetGraphSvg(g, 900, 'SCL');
ok(/data-ng-ref="R1"/.test(svg) && /data-ng-net="GND"/.test(svg) && !/NaN|undefined/.test(svg), 'SVG 에 누를 자리 · 빈 값 없음');
// 글자·상자가 폭 안에
ok([...svg.matchAll(/<rect x="([\d.-]+)"[^>]*? width="([\d.]+)"/g)].every(m => +m[1] >= 0 && +m[1] + +m[2] <= 900), '상자가 폭 안');
const evil = ctx._pcbNetGraphSvg(ctx._pcbNetGraph({ nets: { 'A<b>"': { pins: ['R1.1', 'R<2.1'] } } }, { ref: 'R1' }, {}), 900);
ok(!/<b>/.test(evil) && !/R<2/.test(evil), '파일에서 온 글자는 escape');
(async () => {   // 진짜 파서를 지난 자료
    const F = ctx.PCB_FIX, u = k => ({ name: k, u8: Buffer.from(F[k]) });
    const a = (await ctx._pcbSheetToDxfLike([u('board.asc')])).pcb;
    ok(ctx._pcbNetGraphOk(a) && ctx._pcbNetGraph(a, { ref: 'U1' }, {}).rows[0].nbs[0].ref === 'R1', 'PADS ASCII → U1—NET1—R1');
    const z = (await ctx._pcbSheetToDxfLike([u('board-F_Cu.gbr'), u('TEST.NET')])).pcb, zg = ctx._pcbNetGraph(z, { ref: 'R1' }, {});
    ok(zg.me.val === '10K' && zg.rows.length === 2, '거버 + 넷리스트(좌표 파일 없음) → 값·넷');
    const b = (await ctx._pcbSheetToDxfLike([u('board-F_Cu.gbr')])).pcb;
    ok(!ctx._pcbNetGraphOk(b), '거버만 있으면 연결도 안 줌(동박 연결은 근사라)');
    console.log(pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' OK')); process.exit(fail ? 1 : 0);
})();
