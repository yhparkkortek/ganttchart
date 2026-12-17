// 🧭 부품 3D 자동 맞춤(js/131) — 합성 커넥터를 24방향으로 돌려 놓아도 같은 자리로 맞추는가. 실행: node tests/pcb-3d-fit.test.js
global.window = {}; global.document = { addEventListener() {} };
const path = require('path'); ['124-pcb-part-models', '131-pcb-3d-fit'].forEach(f => require(path.join(__dirname, '..', 'js', f + '.js')));
const W = window; let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const box = (x0, y0, z0, x1, y1, z1) => ({ pos: [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1], idx: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] });
const pin = (x, y, z0, z1, w = 0.25) => box(x - w, y - w, z0, x + w, y + w, z1);
// 옆꽂이 4핀(뚫는 핀, 몸통은 앞으로) · 표면 실장 5핀 + 고정 다리 · 받침 다리가 있는 2줄
const P4 = [-3, -1, 1, 3].map(x => [x, 0, true]), P5 = [-2.5, -1.25, 0, 1.25, 2.5].map(x => [x, -2, false]).concat([[-5, 2, false], [5, 2, false]]), P6 = [-2, 0, 2].flatMap(x => [[x, -1, true], [x, 1, true]]);
const Z7 = [-3, -2, -1, 0, 1, 2, 3].map((x, i) => [x, i % 2 ? 1.25 : -1.25, true]), Z8 = [-4.5, -3.2, -1.9, -0.6, 0.7, 2, 3.3, 4.6].map((x, i) => [x - 0.05, i % 2 ? 3 : -3, false]), D9 = [-4, -2, 0, 2, 4].map(x => [x, 1.42, true]).concat([-3, -1, 1, 3].map(x => [x, -1.42, true]));
// D-SUB: 몸통은 판 위 1.3mm, 판에 닿는 것은 얇은 앞판뿐. 핀 옆에 모형의 부스러기가 떠 있고 뒷줄은 패드와 0.4mm 어긋난다
const D = y => [box(-8, -4, 1.3, 8, 2, 12), box(-15, -10.2, 0, 15, -9.8, 12), box(-5, -9.8, 4, 5, -4, 10), ...D9.map(p => pin(p[0], p[1] > 0 ? p[1] : y, -3.9, 1.5)), ...D9.map(p => [p[0], p[1] > 0 ? p[1] + 0.25 : y - 0.25]).map(p => box(p[0] - 0.2, p[1] - 0.05, -0.5, p[0] + 0.2, p[1] + 0.05, 0.9))];
// U.FL: 다리 셋이 몸통 바닥과 같은 높이에서 한 덩어리 — 외곽선을 세운 기둥 하나
const prism = (o, z0, z1) => { const n = o.length, pos = [0, 0, z0, 0, 0, z1], idx = []; o.forEach(p => pos.push(p[0], p[1], z0, p[0], p[1], z1)); for (let i = 0; i < n; i++) { const a = 2 + i * 2, b = 2 + (i + 1) % n * 2; idx.push(0, b, a, 1, a + 1, b + 1, a, b, b + 1, a, b + 1, a + 1); } return { pos, idx }; };
const UF = [[-0.3, -1.55], [0.3, -1.55], [0.3, -1.3], [1.3, -1.3], [1.3, -0.9], [1.5, -0.9], [1.5, 0.9], [1.3, 0.9], [1.3, 1.3], [-1.3, 1.3], [-1.3, 0.9], [-1.5, 0.9], [-1.5, -0.9], [-1.3, -0.9], [-1.3, -1.3], [-0.3, -1.3]];
const PU = [[1.475, 0.475, 1.05, 2.2], [0, -1.05, 1, 1.05], [-1.475, 0.475, 1.05, 2.2]].map(p => [p[0], p[1], false, 0, p]);
// FFC: 핀 4개는 따로 보이고, 양옆 고정 다리는 몸통 바닥과 한 덩어리라 안 보인다
const F6 = [-1.5, -0.5, 0.5, 1.5].map(x => [x, 1.8, false, 0, [x, 1.8, 0.61, 2]]).concat([-4.49, 4.49].map(x => [x, -1, false, 0, [x, -1, 2.68, 3.6]]));
const C = {
    '옆꽂이 4핀': { pads: P4, ctr: [0, 3], z: 0, m: [box(-5, 0.5, 0, 5, 6, 5), ...P4.map(p => pin(p[0], 0, -3, 2)), ...P4.map(p => box(p[0] - 0.25, 0, 2, p[0] + 0.25, 5, 2.5))] },
    '표면 실장 5핀': { pads: P5, ctr: [0, 0.5], z: 0, m: [box(-5, -1, 0.1, 5, 3, 4), ...P5.slice(0, 5).map(p => box(p[0] - 0.15, -2.6, 0, p[0] + 0.15, -0.8, 0.2)), ...P5.slice(5).map(p => box(p[0] - 0.6, 1, 0, p[0] + 0.6, 3, 0.2))] },
    '받침 있는 2줄': { pads: P6, ctr: [0, 0.8], z: 0, m: [box(-4, -2, 0.8, 4, 3.6, 8), box(-3.8, 2.8, 0, -3, 3.4, 0.9), box(3, 2.8, 0, 3.8, 3.4, 0.9), ...P6.map(p => pin(p[0], p[1], -2.8, 1))] },
    '지그재그 한 줄': { pads: Z7, ctr: [0, 1.5], z: 0, m: [box(-4, -2, 0, 4, 5, 6), ...Z7.map(p => pin(p[0], p[1], -3, 1, 0.2))] },
    '지그재그 두 줄·긴 다리': { pads: Z8, ctr: [0, 0.9], z: 0, m: [box(-6, -2.6, 0.5, 6, 4.4, 6), ...Z8.map(p => p[1] > 0 ? box(p[0] - 0.25, -2.4, 0, p[0] + 0.25, 3.6, 0.3) : box(p[0] - 0.25, -3.6, 0, p[0] + 0.25, 2.4, 0.3)), ...Z8.map(p => box(p[0] - 0.25, -0.5, 0.2, p[0] + 0.25, 0.5, 1))] },
    'D-SUB 9핀(얇은 앞판이 받침)': { pads: D9, ctr: [0, -4], z: 0, m: D(-1) },
    'U.FL(다리가 몸통과 한 덩어리)': { pads: PU, z: 0, m: [prism(UF, 0, 0.35), box(-1, -1, 0.35, 1, 1, 1.25)] },
    'FFC 4핀(고정 다리가 몸통에 붙음, 외형 모름)': { tol: 0.5, pads: F6, z: 0, m: [box(-5.9, -4.6, 0, 5.9, 0.7, 2.5), ...F6.slice(0, 4).map(p => box(p[0] - 0.1, 0.8, 0, p[0] + 0.1, 1.94, 0.25))] }
};
for (const [name, c] of Object.entries(C)) {
    let bad = 0, worst = 0, unsure = 0;
    for (let x = 0; x < 4; x++) for (const y of [0, 1, 3]) for (let z = 0; z < 4; z++) {
        const M = W._pcbM3dRot([x, y, z]), o = [7, -4, 11], meshes = c.m.map(b => { const p = new Float32Array(b.pos.length); for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] = M[k][0] * b.pos[i] + M[k][1] * b.pos[i + 1] + M[k][2] * b.pos[i + 2] + o[k]; return { pos: p, idx: b.idx }; });
        const r = W._pcbPinFit({ meshes }, c.pads, { ctr: c.ctr }); if (!r) { bad++; continue; } if (!r.sure) unsure++;
        const F = W._pcbM3dFit(W._pcbM3dBox({ meshes }), r.q), s = F.t.map((v, i) => v + r.off[i]); let e = 0;   // 제자리로 돌아왔나
        c.m.forEach((b, j) => { for (let i = 0; i < b.pos.length; i += 3) { const p = meshes[j].pos, q = [0, 1, 2].map(k => F.M[k][0] * p[i] + F.M[k][1] * p[i + 1] + F.M[k][2] * p[i + 2] + s[k]); e = Math.max(e, Math.abs(Math.abs(q[0]) - Math.abs(b.pos[i])), Math.abs(q[1] - b.pos[i + 1]), Math.abs(q[2] - b.pos[i + 2])); } });
        worst = Math.max(worst, e); if (e > (c.tol || 0.35)) bad++;
    }
    ok(!bad, `${name} — 48가지로 돌려 놓아도 제자리(가장 어긋난 것 ${worst.toFixed(2)}mm, 확인 필요 ${unsure})`);
}
const c = C['옆꽂이 4핀'], r0 = W._pcbPinFit({ meshes: c.m.map(b => ({ pos: Float32Array.from(b.pos), idx: b.idx })) }, c.pads, {});
ok(r0 && !r0.sure && r0.alts.length >= 2, '외형을 모르면 앞뒤를 장담하지 않고 다른 방향을 같이 준다');
ok(W._pcbPinFit({ meshes: [{ pos: Float32Array.from(c.m[0].pos), idx: c.m[0].idx }] }, c.pads, {}) === null, '핀이 없는 모형은 맞췄다고 하지 않는다');
ok(W._pcbPinFit({ meshes: c.m.map(b => ({ pos: Float32Array.from(b.pos), idx: b.idx })) }, [[-4.5, 0], [-1.5, 0], [1.5, 0], [4.5, 0]], {}) === null, '핀 간격이 다른 패드(3mm)에는 안 맞는다고 한다');
const HD = [0, 1, 2].flatMap(r => [-4, -2, 0, 2, 4].map(x => [x + (r % 2) - 0.5, -r * 1.98, true])), hd = W._pcbPinFit({ meshes: [box(-7, -9, 0, 7, 2, 9), ...HD.map(p => pin(p[0], p[1] / 1.98 * 2.54, -3, 1, 0.15))].map(b => ({ pos: Float32Array.from(b.pos), idx: b.idx })) }, HD, { ctr: [0, -3.5] });
ok(!hd || !hd.sure, '줄 간격이 다른 파일(2.54 ↔ 1.98)은 확신하지 않는다');
// 📦 다리가 없는 작은 부품 — 돌려 놓아도 크기·자리가 맞고, 어느 쪽으로 놓아도 같은 모양이면 묻지 않는다
const turn = (ms, q) => { const M = W._pcbM3dRot(q); return ms.map(b => { const p = new Float32Array(b.pos.length); for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] = M[k][0] * b.pos[i] + M[k][1] * b.pos[i + 1] + M[k][2] * b.pos[i + 2] + [7, -4, 11][k]; return { pos: p, idx: b.idx, color: b.color }; }); };
const small = (ms, pads, want, sure, opt) => { for (let x = 0; x < 4; x++) for (const y of [0, 1, 3]) for (let z = 0; z < 4; z++) { const meshes = turn(ms, [x, y, z]), r = W._pcbPinFit({ meshes }, pads, opt || {}); if (!r || r.sure !== sure) return [x, y, z, r && r.sure].join(); const F = W._pcbM3dFit(W._pcbM3dBox({ meshes }), r.q), g = [...F.size, ...r.off]; if (want.some((v, i) => Math.abs(g[i] - v) > 0.12)) return [x, y, z, g.map(v => v.toFixed(2))].join(); } return ''; };
const s2 = (x, w, h) => [-x, x].map(v => [v, 0, false, 0, [v, 0, w, h]]), s4 = [[-1.1, -0.8], [1.1, -0.8], [1.1, 0.8], [-1.1, 0.8]].map(p => [p[0], p[1], false, 0, [p[0], p[1], 1.4, 1.2]]);
let e = small([box(-1.6, -1.25, 0, 1.6, 1.25, 0.65)], s4, [3.2, 2.5, 0.65, 0, 0, 0], true); ok(!e, '수정 진동자(다리 없는 상자) — 48가지로 돌려 놓아도 눕혀서 가운데, 안 묻는다 ' + e);
e = small([box(-3, -3, 0, 3, 3, 2.5)], s2(2.75, 1.5, 2.2), [6, 6, 2.5, 0, 0, 0], true); ok(!e, '코일(패드 2개) — 옆으로 세우지 않는다 ' + e);
e = small([box(-0.8, -0.4, 0, 0.8, 0.4, 0.5), { ...box(0.5, -0.4, 0.5, 0.7, 0.4, 0.52), color: [1, 0, 0] }], s2(0.8, 0.9, 1), [1.6, 0.8, 0.52, 0, 0, 0], false); ok(!e, '극 표시가 있는 칩 — 자리는 맞고 방향은 물어본다 ' + e);
e = small([box(-3.8, -0.3, 0, -1, 0.3, 0.2), box(1, -0.3, 0, 3.8, 0.3, 0.2), box(-3.3, -3.3, 0.15, 3.3, 3.3, 1), box(-2.9, -2.9, 1, 2.9, 2.9, 8)], s2(2.7, 3, 1.6), [7.6, 6.6, 8, 0, 0, 0], true); ok(!e, '전해 콘덴서(가는 리드 위의 받침) — 눕히지 않는다 ' + e);
// 📡 무선 모듈 — 단자가 판 바닥과 같은 높이. 한쪽은 안테나라 패드가 없고 실드는 패드 쪽에 있다
const RX = [...[-7, 7].flatMap(x => [-9, -7.5, -6, -4.5, -3, -1.5].map(y => [x, y])), ...[-4, -2, 0, 2, 4].map(x => [x, -10])], RP = RX.map(p => [p[0], p[1], false, 0, [p[0], p[1], 1.5, 0.9]]), pcb = box(-8, -11, 0, 8, 11, 0.8), can = box(-7, -10, 0.8, 7, 4, 3);
e = small([pcb, can, ...RX.map(p => box(p[0] - 0.4, p[1] - 0.4, 0, p[0] + 0.4, p[1] + 0.4, 0.85))], RP, [16, 22, 3, 0, 0, 0], true); ok(!e, '무선 모듈(따로 붙은 단자) — 안테나 쪽까지 맞다 ' + e);
// 한 덩어리로 합쳐진 STEP — 면마다 꼭짓점이 따로다. 바닥 면 하나하나가 단자
const faces = b => { const pos = [], idx = []; b.idx.forEach((v, i) => { if (i % 6 === 0) { const f = {}; for (let k = 0; k < 6; k++) { const a = b.idx[i + k]; if (f[a] === undefined) { f[a] = pos.length / 3; pos.push(...b.pos.slice(a * 3, a * 3 + 3)); } idx.push(f[a]); } } }); return { pos, idx }; };
const one = [pcb, ...RX.map(p => box(p[0] - 0.4, p[1] - 0.4, 0, p[0] + 0.4, p[1] + 0.4, 0.85)), can].map(faces).reduce((a, b) => { const n = a.pos.length / 3; return { pos: a.pos.concat(b.pos), idx: a.idx.concat(b.idx.map(v => v + n)) }; }, { pos: [], idx: [] });
e = small([one], RP, [16, 22, 3, 0, 0, 0], true); ok(!e, '무선 모듈(한 덩어리 STEP) ' + e);
e = small([pcb, can], RP, [16, 22, 3, 0, 0, 0], true, { ctr: [0, 0], size: [16, 22] }); ok(!e, '무선 모듈(단자를 안 그린 모형) — 실드가 선 쪽으로 안테나를 가린다 ' + e);
// ♨️ 전력 IC — 바닥 패드 하나를 땜 조각 넷·구리·비아 여섯으로 그린 풋프린트
const PX = [-1.95, 1.95].flatMap(x => [-1, -0.6, -0.2, 0.2, 0.6, 1].map(y => [x, y])), sq = (x, y, w, h, t = false) => [x, y, t, 0, [x, y, w, h]], PI = [...PX.map(p => sq(p[0], p[1], 0.85, 0.2)), ...PX.map(p => sq(p[0] * 1.15, p[1], 0.2, 0.2)), sq(0, 0, 2.6, 1.95), ...[-0.65, 0.65].flatMap(x => [-0.49, 0.49].map(y => sq(x, y, 1.3, 0.97))), ...[-0.9, 0, 0.9].flatMap(x => [-0.5, 0.5].map(y => sq(x, y, 0.6, 0.6, true)))];
const ic = [box(-2, -1.5, 0.02, 2, 1.5, 0.8), box(-1.3, -0.97, 0, 1.3, 0.97, 0.1), ...PX.map(p => box(p[0] - 0.2, p[1] - 0.1, 0, p[0] + 0.1, p[1] + 0.1, 0.2))];
const gi = (q => { const meshes = turn(ic, q), r = W._pcbPinFit({ meshes }, PI, {}); return r && { r, s: W._pcbM3dFit(W._pcbM3dBox({ meshes }), r.q).size }; }), bi = []; for (let x = 0; x < 4; x++) for (const y of [0, 1, 3]) for (let z = 0; z < 4; z++) { const g = gi([x, y, z]); if (!g || g.s[2] > 0.81 || g.s[0] < g.s[1] || Math.hypot(...g.r.off) > 0.2) bi.push([x, y, z, g && g.s + '/' + g.r.off]); }
ok(!bi.length, '전력 IC(패드 12개 + 잘게 나눈 방열 패드·비아) — 48가지 모두 눕혀서 제자리 ' + (bi[0] || ''));
// ① 1번 핀 — 앞뒤(네 방향)가 똑같은 칩은 윗면의 점으로 고른다. want = 모형이 원래 놓여 있던 자세 그대로인가
const dot = (x, y, z, r, c) => { const N = 16, pos = [x, y, z], idx = []; for (let i = 0; i < N; i++) { pos.push(x + r * Math.cos(i / N * 2 * Math.PI), y + r * Math.sin(i / N * 2 * Math.PI), z); idx.push(0, 1 + i, 1 + (i + 1) % N); } return { pos, idx, color: c }; };
const poses = (ms, pads, opt, f) => { for (let x = 0; x < 4; x++) for (const y of [0, 1, 3]) for (let z = 0; z < 4; z++) { const q = [x, y, z], meshes = turn(ms, q), r = W._pcbPinFit({ meshes }, pads, opt); if (!r) return q + ' 없음'; const A = W._pcbM3dRot(r.q), B = W._pcbM3dRot(q), tr = [0, 1, 2].reduce((a, i) => a + [0, 1, 2].reduce((b, k) => b + A[i][k] * B[k][i], 0), 0); const m = f(r, tr > 2.9); if (m) return q + ' ' + m; } return ''; };
const S8 = [-1, 1].flatMap(sx => [-1.9, -0.63, 0.63, 1.9].map(y => [sx * 2.7, y])), SP = S8.map(p => sq(p[0], p[1], 1.5, 0.6)), so8 = [box(-1.95, -2.45, 0.1, 1.95, 2.45, 1.6), dot(-1.3, 1.8, 1.61, 0.25, [1, 1, 1]), ...S8.map(p => box(p[0] - 0.4, p[1] - 0.2, 0, p[0] + 0.4, p[1] + 0.2, 0.2))];
e = poses(so8, SP, { pin1: [-2.7, 1.9] }, (r, same) => !same ? '방향 틀림' : !r.sure || r.pin1 !== true ? '확신 못 함' : ''); ok(!e, '8핀 IC — 1번 핀 점이 1번 패드 쪽으로 ' + e);
e = poses(so8, SP, {}, r => r.sure || r.pin1 !== false ? '안 물어봄' : ''); ok(!e, '1번 패드를 모르면(거버만 있는 보드) 앞뒤를 묻는다 ' + e);
const Q = [-1, 0, 1].flatMap(v => [[-1.9, v], [1.9, v], [v, -1.9], [v, 1.9]]), qfn = [box(-2, -2, 0.02, 2, 2, 0.8), dot(-1.4, 1.4, 0.81, 0.2, [1, 1, 1]), ...Q.map(p => box(p[0] - 0.15, p[1] - 0.15, 0, p[0] + 0.15, p[1] + 0.15, 0.1))];
e = poses(qfn, Q.map(p => sq(p[0], p[1], 0.5, 0.5)), { pin1: [-1.9, 1] }, (r, same) => !same ? '방향 틀림' : !r.sure ? '확신 못 함' : ''); ok(!e, '네 변이 같은 QFN — 네 방향 가운데 하나로 ' + e);
// ⊖ 극 — 모형의 띠·검은 표시·딴 모서리를 보드의 ＋− 패드 쪽으로. 다이오드 띠 = 캐소드, 캔의 검은 표시 = −, 탄탈 띠 = ＋
const col = (b, c) => ({ ...b, color: c }), D2 = s2(2, 2, 1.8), sma = [col(box(-2.2, -1.3, 0.1, 2.2, 1.3, 2.2), [0, 0, 0]), col(box(-1.9, -1.1, 2.2, -1.4, 1.1, 2.21), [1, 1, 1]), ...[-1, 1].map(v => col(box(v * 2.5 - 0.5, -0.7, 0, v * 2.5 + 0.5, 0.7, 0.2), [0.8, 0.8, 0.8]))];
const L2 = [-2, 0], R2 = [2, 0], good = (r, same) => !same ? '극 틀림' : !r.sure || r.pole !== true ? '확신 못 함' : '';
e = poses(sma, D2, { pole: { kind: 'diode', plus: R2, minus: L2, sure: true } }, good); ok(!e, '다이오드 — 띠가 캐소드 패드 쪽 ' + e);
e = poses(sma, D2, { pole: { kind: 'tant', plus: L2, minus: R2, sure: true } }, good); ok(!e, '탄탈 — 같은 띠라도 ＋ 쪽 ' + e);
e = poses(sma, D2, { pole: { kind: 'diode', plus: null, minus: null, sure: false } }, r => r.sure || r.pole !== false ? '안 물어봄' : ''); ok(!e, '보드에서 캐소드를 모르면 묻는다 ' + e);
e = poses([sma[0], sma[2], sma[3]], D2, { pole: { kind: 'diode', plus: R2, minus: L2, sure: true } }, r => r.sure ? '안 물어봄' : ''); ok(!e, '띠가 없는 모형은 극을 확신하지 않는다 ' + e);
const rim = (f, z0, z1, c) => { const N = 48, o = [...Array(N)].map((_, i) => [3 * Math.cos(i / N * 2 * Math.PI), 3 * Math.sin(i / N * 2 * Math.PI)]).filter(f); return col(prism(o, z0, z1), c); }, base = col(prism([[-3.2, -2.2], [-2.2, -3.2], [3.2, -3.2], [3.2, 3.2], [-2.2, 3.2], [-3.2, 2.2]], 0.1, 1), [0, 0, 0]), leg = [-1, 1].map(v => col(box(v * 2.8 - 1, -0.4, 0, v * 2.8 + 1, 0.4, 0.15), [0.8, 0.8, 0.8])), CP = s2(2.8, 3, 1.6), pc = { kind: 'cap', plus: [-2.8, 0], minus: [2.8, 0], sure: true };
e = poses([base, ...leg, rim(() => true, 1, 5.4, [0.8, 0.8, 0.8]), rim(p => p[0] > 1.5, 5.4, 5.42, [0, 0, 0])], CP, { pole: pc }, good); ok(!e, '전해 콘덴서 — 검은 표시가 − 쪽 ' + e);
e = poses([base, ...leg, rim(() => true, 1, 5.4, [0, 0, 0])].map(b => ({ pos: b.pos, idx: b.idx })), CP, { pole: pc }, good); ok(!e, '색이 없는 모형 — 받침의 딴 모서리가 ＋ 쪽 ' + e);
// 보드에서 극 읽기 — 다이오드의 1번은 풋프린트마다 다르다
const nets = (a, b) => ({ pins: { 1: { x: 0, y: 0, net: a }, 2: { x: 1, y: 0, net: b } } }), pl = (d, kind, info) => { const r = W._pcbPoleOf(Object.keys(info).map(ref => ({ ref, desc: d, name: '', kind })), info); return r && [r.kind, r.plus, r.minus, r.sure].join(); };
ok(pl('DIODE>SS14', '다이오드', { D1: nets('N1', 'GND') }) === 'diode,2,1,true' && pl('DIODE>SS14', '다이오드', { D1: nets('NETGND', 'N1'), D2: nets('N3', 'N4') }) === 'diode,1,2,true', '다이오드 — GND 에 물린 핀이 애노드(옆 부품에서 배운다)');
ok(pl('DIODE>SS14', '다이오드', { D1: nets('N1', 'N2') }) === 'diode,,,false' && pl('CAP>S,POL,100uF', '커패시터', { C1: nets('+12V', 'GND') }) === 'cap,1,2,true' && pl('CAP>D,ELE,22UF', '전해 커패시터', { C1: nets('N1', 'N2') }) === 'cap,1,2,false', '네트로 못 정하면 확신하지 않는다 · 콘덴서는 GND 가 −');
ok(pl('MLCC>105,16', '커패시터', { C1: nets('+5V', 'GND') }) === null, '극이 없는 콘덴서는 손대지 않는다');
ok(pl('LED>RED', 'LED', { D1: nets('GND', 'N') }) === 'led,2,1,true' && pl('LED>RED', 'LED', { D1: nets('N', '+3.3V') }) === 'led,2,1,true' && pl('LED>RED', 'LED', { D1: nets('N1', 'N2') }) === 'led,1,2,false', 'LED — GND 는 −, 전원 네트는 ＋, 둘 다 없으면 1번 = ＋(묻는다)');
// 💡 LED — 칩형은 바닥 화살표의 꼭짓점이, 리드형은 테두리가 깎인 쪽이 캐소드. 색 띠만 있으면 고르되 묻는다
const led = (plus, minus, sure = true) => ({ pole: { kind: 'led', plus, minus, sure } }), DL = s2(1.4, 1.1, 1.3), chip = [col(box(-1.6, -0.75, 0.02, 1.6, 0.75, 0.5), [1, 1, 1]), col(box(-1, -0.75, 0.5, 1, 0.75, 1.1), [0.9, 0.9, 0.6]), ...[-1, 1].map(v => col(box(v * 1.4 - 0.25, -0.75, 0, v * 1.4 + 0.25, 0.75, 0.1), [0.8, 0.7, 0.1]))];
const tri = { pos: [-0.4, -0.4, 0, -0.4, 0.4, 0, 0.4, 0, 0], idx: [0, 1, 2], color: [0, 0.5, 0] };
e = poses([...chip, tri], DL, led([-1.4, 0], [1.4, 0]), good); ok(!e, '칩 LED — 바닥 화살표가 캐소드 패드 쪽 ' + e);
e = poses([...chip, col(box(0.7, -0.7, 1.1, 0.9, 0.7, 1.11), [0, 0.5, 0])], DL, led([-1.4, 0], [1.4, 0]), r => r.sure || r.pole !== true ? '안 물어봄' : ''); ok(!e, '칩 LED — 색 띠만 있으면 고르되 묻는다 ' + e);
e = poses(chip, DL, led([-1.4, 0], [1.4, 0]), r => r.sure ? '안 물어봄' : ''); ok(!e, '표시가 없는 칩 LED 는 확신하지 않는다 ' + e);
const T2 = [[-1.27, 0, true], [1.27, 0, true]], dome = prism([...Array(48)].map((_, i) => [2.9 * Math.cos(i / 48 * 2 * Math.PI), 2.9 * Math.sin(i / 48 * 2 * Math.PI)]).map(p => [Math.max(p[0], -2.3), p[1]]), 0, 8.6), tht = [dome, ...T2.map(p => pin(p[0], 0, -3, 0.5))];
e = poses(tht, T2, led([1.27, 0], [-1.27, 0]), good); ok(!e, '리드형 LED — 테두리가 깎인 쪽이 캐소드 ' + e);
e = poses(tht, T2, led([1.27, 0], [-1.27, 0], false), r => r.sure || r.pole !== true ? '안 물어봄' : ''); ok(!e, '보드의 ＋ 가 관례로 짐작한 것이면 묻는다 ' + e);
// 💡 핀이 셋 이상인 LED — 네 발은 깎인 모서리가 GND, 꽂는 것은 테두리가 깎인 쪽이 1번
const nt = a => ({ pins: Object.fromEntries(a.map((net, i) => [i + 1, { x: i, y: 0, net }])) }), lf = (a, thru, d = 'LED>RGB') => { const r = W._pcbLedOf([{ ref: 'D1', desc: d, name: '', kind: 'LED' }], { D1: nt(a) }, thru); return r && r.pin + ',' + r.sure; };
ok(lf(['+5V', 'DO', 'GND', 'DI']) === '3,true' && lf(['GND', 'DI', 'VDD', 'DO']) === '1,true' && lf(['R', 'G', 'B', '+5V']) === '1,false' && lf(['DO', 'DI', '+5V', 'NC', 'VDD', 'GND']) === '1,true' && lf(['R', 'GND', 'G', 'B'], true) === '1,true' && lf(['R', 'G', 'GND', 'B'], true) === '1,false' && lf(['N', 'GND']) === null, '핀 3개 이상 LED — 모서리가 가리킬 핀(제어칩 내장은 GND, 공통만 있으면 묻는다)');
const cutBox = (x, y, z0, z1, c) => prism([[-x, -y], [x - c, -y], [x, c - y], [x, y], [-x, y]], z0, z1), LP = [[-2.45, 1.6], [-2.45, -1.6], [2.45, -1.6], [2.45, 1.6]], plcc = c => [box(-2.5, -2.5, 0.1, 2.5, 2.5, 1.2), cutBox(2.5, 2.5, 1.2, 1.6, c), ...LP.map(p => box(p[0] - 0.4, p[1] - 0.5, 0, p[0] + 0.25, p[1] + 0.5, 0.6))], LQ = LP.map(p => sq(p[0], p[1], 1.5, 1));
e = poses(plcc(1), LQ, { led: { at: LP[2], sure: true } }, (r, same) => !same ? '방향 틀림' : !r.sure || r.led !== true ? '확신 못 함' : ''); ok(!e, 'RGB LED 네 발 — 깎인 모서리가 GND 패드 쪽 ' + e);
e = poses(plcc(1), LQ, { led: { at: LP[2], sure: false } }, (r, same) => !same ? '방향 틀림' : r.sure ? '안 물어봄' : ''); ok(!e, '관례로 짐작한 것이면 고르되 묻는다 ' + e);
const T4 = [-1.905, -0.635, 0.635, 1.905].map(x => [x, 0, true]);
e = poses([dome, ...T4.map(p => pin(p[0], 0, -3, 0.5, 0.2))], T4, { led: { at: [-1.905, 0], sure: true } }, (r, same) => !same ? '방향 틀림' : !r.sure ? '확신 못 함' : ''); ok(!e, '꽂는 네 발 RGB — 테두리가 깎인 쪽이 1번 ' + e);
// 🕳 뒤집어 다는 LED — 다리가 몸통 중간 높이, 몸통은 보드 구멍 속으로. 깎인 다리가 GND
const RL = [[-2.72, 0.75], [-2.72, -0.75], [2.72, -0.75], [2.72, 0.75]], RQ = RL.map(p => sq(p[0], p[1], 1.35, 0.82)), rev = [box(-1.6, -1.4, -0.84, 1.6, 1.4, 0), box(-1.5, -1.3, 0, 1.5, 1.3, 0.94), ...RL.filter((p, i) => i !== 2).map(p => box(Math.min(p[0] * 1.08, Math.sign(p[0]) * 1.6), p[1] - 0.34, 0, Math.max(p[0] * 1.08, Math.sign(p[0]) * 1.6), p[1] + 0.34, 0.15)), prism([[1.6, -1.09], [2.6, -1.09], [2.94, -0.75], [2.94, -0.41], [1.6, -0.41]], 0, 0.15)];
e = poses(rev, RQ, { led: { at: RL[2], sure: true } }, (r, same) => !same ? '방향 틀림' : !r.sure || !r.sunk ? '확신 못 함' : Math.abs(r.off[2] + 0.84) > 0.02 ? '높이 ' + r.off[2] : ''); ok(!e, '뒤집어 다는 LED — 깎인 다리가 GND, 다리 아랫면이 판 면 ' + e);
e = poses(rev, RQ, {}, r => r.sure ? '안 물어봄' : ''); ok(!e, '구멍에 들어가는 부품은 LED 표시로 못 정하면 묻는다 ' + e);
// 🕳 핀 2개짜리 뒤집어 다는 LED — ① 칩형: 두 패드 사이에 빛 구멍이 있으면 렌즈를 아래로, 극은 그대로 ② 중간 다리형: 오목한 면이 아래, 깎인 모서리가 캐소드
const tr3 = r => [0, 1, 2].map(i => W._pcbM3dRot(r.q)[i]), poseUD = (ms, pads, opt, f) => { for (let x = 0; x < 4; x++) for (const y of [0, 1, 3]) for (let z = 0; z < 4; z++) { const q = [x, y, z], r = W._pcbPinFit({ meshes: turn(ms, q) }, pads, opt); if (!r) return q + ' 없음'; const A = tr3(r), B = W._pcbM3dRot(q), C = [0, 1, 2].map(i => [0, 1, 2].map(j => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j])); const m = f(r, C); if (m) return q + ' ' + m; } return ''; };
const down = (r, C) => C[2][2] > -0.9 ? '렌즈가 위' : C[0][0] < 0.9 ? '극 틀림' : !r.sure ? '확신 못 함' : Math.abs(r.off[2] + 0.6) > 0.02 ? '높이 ' + r.off[2] : '';
e = poseUD([...chip, tri], DL, { ...led([-1.4, 0], [1.4, 0]), hole: true }, down); ok(!e, '뒤집어 다는 2핀 칩 LED — 렌즈는 구멍 속, 극 맞음, 단자 면이 판 면 ' + e);
e = poseUD([...chip, tri], DL, { ...led([-1.4, 0], [1.4, 0]), hole: 'name' }, (r, C) => C[2][2] > -0.9 ? '렌즈가 위' : r.sure ? '안 물어봄' : ''); ok(!e, '구멍 자료 없이 이름으로만 알면 뒤집되 묻는다 ' + e);
const cup = [box(-1.5, -1.4, -0.8, -1, 1.4, 0), box(1, -1.4, -0.8, 1.5, 1.4, 0), box(-1, -1.4, -0.8, 1, -1, 0), box(-1, 1, -0.8, 1, 1.4, 0)], G2 = s2(2.4, 1.4, 1.2), rv2 = [...cup, box(-1.5, -1.4, 0, 1.5, 1.4, 0.8), box(-2.9, -0.5, 0, -1.5, 0.5, 0.15), prism([[1.5, -0.5], [2.5, -0.5], [2.9, -0.1], [2.9, 0.5], [1.5, 0.5]], 0, 0.15)];
e = poseUD(rv2, G2, { ...led([-2.4, 0], [2.4, 0]), hole: true }, (r, C) => C[2][2] < 0.9 ? '빛 나오는 면이 위' : C[0][0] < 0.9 ? '극 틀림' : !r.sure ? '확신 못 함' : Math.abs(r.off[2] + 0.8) > 0.02 ? '높이 ' + r.off[2] : ''); ok(!e, '중간 다리 2핀 — 오목한 면이 아래, 깎인 다리가 캐소드 ' + e);
e = poseUD([box(-1.5, -1.4, -0.8, 1.5, 1.4, 0), ...rv2.slice(4)], G2, { ...led([-2.4, 0], [2.4, 0]), hole: true }, r => r.sure ? '안 물어봄' : ''); ok(!e, '빛이 나오는 면을 모르면 묻는다 ' + e);
// 📏 굽은 다리 — 높이는 다리의 가장 낮은 곳으로(위쪽 단면이 패드 가운데에 더 가까워도)
const bent = S8.map(p => [Math.sign(p[0]), p[1]]).map(([d, y]) => ({ pos: [2.35, 0.2, 2.5, 0.05, 3, 0, 3, 0.2, 2.6, 0.25, 2.55, 0.6, 2.35, 0.6].reduce((o, v, i, A) => i % 2 ? o : o.concat([[d * v, y - 0.2, A[i + 1]], [d * v, y + 0.2, A[i + 1]]]), []).flat(), idx: [0, 1, 2, 3, 4, 5, 6].flatMap(i => { const a = i * 2, b = (i + 1) % 7 * 2; return [a, b, b + 1, a, b + 1, a + 1]; }).concat([1, 2, 3, 4, 5].flatMap(i => [0, i * 2, i * 2 + 2, 1, i * 2 + 3, i * 2 + 1])) }));
{ const r = W._pcbPinFit({ meshes: [box(-1.9, -2.4, 0.15, 1.9, 2.4, 1.6), ...bent] }, S8.map(p => sq(Math.sign(p[0]) * 2.475, p[1], 1.95, 0.6)), {}); ok(r && Math.abs(r.off[2]) < 0.06 && r.hit === 1, '굽은 다리 IC — 판에 묻히지 않는다 ' + (r && r.off)); }
// 🔌 신호 다리가 고정 다리보다 0.2 떠 있고 몸통 받침 넷이 먼저 닿는 커넥터(연호 12505WR 모양) — 앱의 구멍 없는 패드는 null 로 온다
const WX = [-1.875, -0.625, 0.625, 1.875], WP = h => [...WX.map(x => [x, -1.45, h, 0, [x, -1.45, 0.8, 1.6]]), ...[-4.425, 4.425].map(x => [x, 1.45, h, 0, [x, 1.45, 2.1, 3]])];
const wr = [box(-4.9, -1.55, 0.25, 4.9, 2.65, 3.4), ...[-3.5, 2.5].flatMap(x => [-1.55, 1.4].map(y => box(x, y, 0, x + 1, y + 1.25, 0.3))), ...[-4.34, 3.9].map(x => box(x, -0.2, 0, x + 0.44, 2.45, 0.5)), ...WX.map(x => box(x - 0.15, -2.65, 0.2, x + 0.15, -1.4, 0.6))];
[false, null].forEach(h => { const r = W._pcbPinFit({ meshes: wr }, WP(h), { ctr: [0, 0.35], size: [11.05, 5.3] }); ok(r && String(r.q) === '0,0,0' && r.sure && r.hit === 1 && Math.abs(r.off[2]) < 0.03, '신호 다리가 뜬 커넥터 — 안 뒤집히고 안 묻힌다(구멍 값 ' + h + ') ' + (r && JSON.stringify([r.q, r.off, r.sure]))); });
// 면마다 색이 다른 한 덩어리 → 색마다 나눈다
const fs1 = W._pcbFaceSplit({ meshes: [{ pos: Float32Array.from(sma[0].pos), nrm: null, idx: Uint32Array.from(sma[0].idx), color: [0, 0, 0], faces: [[0, 9, [0, 0, 0]], [10, 11, [1, 1, 1]]] }] }); ok(fs1.meshes.length === 2 && fs1.meshes[1].idx.length === 6 && fs1.meshes[1].pos.length === 12 && fs1.meshes[1].color[0] === 1, '면 색 나누기');
console.log(`${pass}/${pass + fail} ${fail ? 'FAIL' : 'OK'}`); process.exit(fail ? 1 : 0);
