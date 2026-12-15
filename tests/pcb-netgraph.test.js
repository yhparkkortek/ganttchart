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
// ── 그림: 앞뒤 단계 · 펼치기 · 전체 연결도
const V = (t, o) => ctx._pcbNetView(info, t, o || {}), refsIn = s => new Set([...s.matchAll(/data-ng-ref="([^"]+)"/g)].map(m => m[1]));
const v1 = V({ ref: 'U1' }, { depth: 1 });
ok(/data-ng-ref="R1"/.test(v1.svg) && /data-ng-net="GND"/.test(v1.svg) && !/NaN|undefined/.test(v1.svg), 'SVG 에 누를 자리 · 빈 값 없음');
const chain = { nets: { A: { pins: ['U1.1', 'R1.1'] }, B: { pins: ['R1.2', 'C1.1', 'U2.1'] }, C: { pins: ['C1.2', 'U3.1'] }, D: { pins: ['U2.2', 'U3.2'] }, E: { pins: ['U1.2', 'U1.3', 'U2.3', 'U3.3'] } }, parts: {} };
const cv = (d, exp) => ctx._pcbNetView(chain, { ref: 'U1' }, { depth: d, exp });
ok(!cv(1).refs.C1 && cv(2).refs.C1 && /data-ng-ref="C1"/.test(cv(2).svg), '2단계 = R1 건너편 C1·U2');
ok(/data-ng-exp="A\/R1"/.test(cv(1).svg) && cv(1, { 'A/R1': true }).refs.C1, '＋ 를 누른 곳만 한 단계 더');
ok(!cv(2).nets.D && cv(1, { 'E/U2': true }).nets.D, '핀 많은 부품은 ＋ 로만 펼침');
ok((cv(3).svg.match(/data-ng-net="B"/g) || []).length === 2, '넷 하나는 한 번만 펼친다(선 1 + 이름 1)');
const big = { nets: {}, parts: {} }; for (let i = 1; i <= 120; i++) big.nets['N' + i] = { pins: ['U' + (i % 7 + 1) + '.' + i, 'R' + i + '.1'] };
for (let i = 1; i <= 119; i++) big.nets['N' + (i + 1)].pins.push('R' + i + '.2');
big.nets.GND = { pins: Array.from({ length: 30 }, (_, i) => 'C' + i + '.2') }; big.nets['3V3'] = { pins: Array.from({ length: 30 }, (_, i) => 'C' + i + '.1').concat('TP1.1') }; big.nets.Z = { pins: ['R120.2', 'R121.1'] };
const apart = (bs) => bs.every((a, i) => bs.every((b, j) => j <= i || a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]));
for (const [nm, inf] of [['합성 큰 보드', big], ['작은 보드', info], ['사슬', chain]]) {
    const w = ctx._pcbNetWhole(inf, {}), want = new Set(Object.values(inf.nets).flatMap(x => x.pins.map(p => p.split('.')[0]))), got = refsIn(w.svg), nn = new Set([...w.svg.matchAll(/data-ng-net="([^"]+)"/g)].map(m => m[1]));
    ok([...want].every(r => got.has(r)) && w.nParts === want.size, nm + ' 전체 연결도: 모든 부품이 나온다 ' + got.size + '/' + want.size);
    ok(Object.keys(inf.nets).filter(x => inf.nets[x].pins.length > 1).every(x => nn.has(x)) && !/NaN|undefined/.test(w.svg), nm + ' 전체 연결도: 모든 넷이 나온다');
    const bs = [...w.svg.matchAll(/class="ng-blk" transform="translate\((\d+) (\d+)\)"><rect class="ng-bg" x="-8" y="-8" width="(\d+)" height="(\d+)"/g)].map(m => m.slice(1).map(Number));
    ok(bs.length === w.nBlocks && apart(bs), nm + ' 전체 연결도: 덩이끼리 안 겹침 ' + bs.length);
}
for (const [t, o] of [[{ ref: 'U1' }, { depth: 3 }], [{ net: 'GND' }, {}]]) {
    const v = V(t, o), L = +v.svg.match(/translate\((\d+)/)[1], bx = [...v.svg.matchAll(/<g class="ng-p[^>]*>.*?<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/gs)].map(m => m.slice(1).map(Number));
    ok(bx.length && bx.every(b => b[0] + L >= 0 && b[0] + L + b[2] <= v.w) && apart(bx), '상자가 폭 안 · 서로 안 겹침 ' + bx.length);
}
const evil = ctx._pcbNetView({ nets: { 'A<b>"': { pins: ['R1.1', 'R<2.1'] } } }, { ref: 'R1' }, {}).svg;
ok(!/<b>/.test(evil) && !/R<2/.test(evil), '파일에서 온 글자는 escape');
// ── 회로도 PDF 글자 → 자리
const ws = ctx._pcbSchWords({ items: [{ str: 'U1 SCL', width: 60, transform: [10, 0, 0, 10, 100, 700] }, { str: 'R1', width: 12, transform: [0, 10, -10, 0, 50, 100] }, { str: ' ', width: 3, transform: [1, 0, 0, 1, 0, 0] }] }, { transform: [1, 0, 0, -1, 0, 800] });
ok(ws.length === 3 && Math.abs(ws[0].x - 100) < .1 && Math.abs(ws[1].x - 130) < .1 && ws[1].y > 90 && ws[1].y + ws[1].h < 103, 'PDF 글자 한 조각을 낱말로 · 위아래 뒤집기');
ok(ws[2].h > ws[2].w && ws[2].y + ws[2].h <= 700.1, '세로 글자는 세로 상자');
const sv = ctx._pcbSchView(info, [{ w: 800, h: 600, words: ws }, { w: 800, h: 600, words: [{ t: 'u2', x: 1, y: 2, w: 5, h: 5 }, { t: 'HELLO', x: 1, y: 2, w: 5, h: 5 }] }]);
ok(sv.nRef === 3 && sv.nets.SCL && /data-ng-ref="U2"/.test(sv.svg) && !/HELLO/.test(sv.svg) && sv.h === 1200 + ctx.PCB_NETGRAPH.schGap, '보드에 있는 부품·넷만 · 쪽은 아래로 · 대소문자 무시');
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
