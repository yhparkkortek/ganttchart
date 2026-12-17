// 🧬 핀보다 넓은 간격으로 되풀이되는 접지 스프링까지 고르게 늘리나(js/134) + 고정 패드 몇 개만 다른 호환 커넥터를 받나 — node tests/pcb-vary-spread.test.js
//    합성 모형(막대 몸체 · 0.5mm 핀 41개 · 4mm 간격 스프링 6개). 진짜 js/124·131·134 를 돌린다.
global.window = {}; global.document = { addEventListener() {} }; global.localStorage = { getItem: () => null };
for (const f of ['124-pcb-part-models', '131-pcb-3d-fit', '121-pcb-connector-3d', '134-pcb-wafer-vary']) require('../js/' + f + '.js');
const W = window; let pass = 0, n = 0; const ok = (c, l) => { n++; if (c) pass++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const box = (x0, y0, z0, x1, y1, z1) => { const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], q = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [0, 4, 7, 3]]; const pos = [], idx = []; q.forEach(f => [[0, 1, 2], [0, 2, 3]].forEach(t => t.forEach(i => { idx.push(idx.length); pos.push(...v[f[i]]); }))); return { color: [.8, .8, .8], pos: new Float32Array(pos), idx: new Uint32Array(idx) }; };
const K = 41, A = (K - 1) / 2 * .5, meshes = [box(-A - 4, -5, .1, A + 4, -1, 3)];
for (let i = 0; i < K; i++) meshes.push(box(-A + i * .5 - .1, -1.2, 0, -A + i * .5 + .1, .5, .3));
for (let i = 0; i < 6; i++) meshes.push(box(-10 + i * 4 - .3, -5.8, 0, -10 + i * 4 + .3, -4.8, .6));
const pads = (k, gap, extra) => [...Array(k)].map((_, i) => [(i - (k - 1) / 2) * .5, -.1, false, 0, [(i - (k - 1) / 2) * .5, -.1, .3, 1.3]]).concat([...Array(6)].map((_, i) => [(i - 2.5) * gap, -5.4, false, 0, [(i - 2.5) * gap, -5.4, 1.2, 1]]), extra || []);
const springs = (md) => md.meshes.filter((m, i) => i > K).map(m => { let lo = 1e9, hi = -1e9; for (let i = 0; i < m.pos.length; i += 3) { lo = Math.min(lo, m.pos[i]); hi = Math.max(hi, m.pos[i]); } return (lo + hi) / 2; });
const model = { meshes }, f41 = W._pcbPinFit(model, pads(41, 4), {}); ok(f41 && f41.hit === 1, '대표(41핀)가 제 자리에 맞음');
let tries = 0, v = W._pcbVaryModel(model, { pins: 51, rows: 1, pitch: .5, have: 41, accept: md => { tries++; const r = W._pcbPinFit(md, pads(51, 5), {}); return r && r.hit === 1; } });
ok(v && v.how === 'spread', '41 → 51: 고르게 늘린 것이 패드에 다 맞음 (시도 ' + tries + ')'); const s = v && springs(v.model), gaps = s ? s.slice(1).map((x, i) => +(x - s[i]).toFixed(2)) : [];
ok(String(gaps) === '5,5,5,5,5', '스프링 간격 5mm 다섯 — ' + gaps); const st = v && v.step('T'); ok(st && st.solids > 0 && !st.open, 'STEP 이 닫힌 입체 ' + (st && [st.solids, st.open]));
ok(W._pcbVaryModel(model, { pins: 51, rows: 1, pitch: .5, have: 41 }).how !== 'spread', '보드를 모르면 예전처럼 한 곳에서');
ok(W._pcbVaryModel(model, { pins: 51, rows: 1, pitch: .5, have: 41, accept: () => false }) === null, '아무것도 안 맞으면 만들지 않음');
// 모서리 고정 패드 2개가 더 있는 다른 회사 자리 — 받고, 신호 핀이 빠지면 안 받는다
const far = [[-15.5, -5.4, false, 0, [-15.5, -5.4, 1.2, 1]], [15.5, -5.4, false, 0, [15.5, -5.4, 1.2, 1]]], row = { refs: ['J1'], p: { desc: 'CON>S,NOR,FW05002-51,51P1FR,050' } };
const real = W._pcbM3dAuto; const run = (P) => { W._pcbM3dAuto = (m, r, md) => W._pcbPinFit(md, P, {}); const x = W._pcbVaryFor({}, row, model, 41, [0, 0, 0], null, false); W._pcbM3dAuto = real; return x; };
ok(!!run(pads(51, 5, far)), '고정 패드 2개가 달라도 신호 핀이 다 맞으면 만듦');
ok(!run(pads(51, 5).concat([[13, -.1, false, 0, [13, -.1, .3, 1.3]], [13.5, -.1, false, 0, [13.5, -.1, .3, 1.3]]])), '신호 핀 자리가 비면 안 만듦');
console.log(pass + '/' + n + (pass === n ? ' OK' : '')); process.exit(pass === n ? 0 : 1);
