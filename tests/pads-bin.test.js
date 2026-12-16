// 🔓 js/133 PADS 원본(.pcb) 직접 읽기 — `node tests/pads-bin.test.js`
//   합성 파일(부품 둘 · 넷 하나 · 배선 · 비아 · 지운 흔적)을 여기서 만들어 진짜 js/133 → 진짜 js/115 로 읽는다. 실제 보드는 저장소에 안 넣는다.
//   실제 보드와 정답(PADS 가 내보낸 ASCII) 대조: `node tests/pads-bin.test.js <보드.pcb> <정답.asc|.txt>`
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..'), noop = () => {};
const doc = { addEventListener: noop, getElementById: () => null, querySelectorAll: () => [], createElement: () => ({ style: {} }), head: { appendChild: noop }, body: { appendChild: noop } };
const ctx = { console, setTimeout: noop, requestAnimationFrame: noop, localStorage: { getItem: () => null, setItem: noop }, document: doc, TextDecoder };
ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ['js/97-dxf-view.js', 'js/115-pcb-viewer.js', 'js/133-pads-bin.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const read = u => ctx._pcbParsePads(ctx._padsBinToAscii(u)), layer = (g, k) => (g.layers.find(l => l.key === k) || { prims: [] }).prims;

// ── 합성 파일
const S = 1.5e6, OX = -600 * S, OY = -500 * S, mm = v => Math.round(v * S), X = v => OX + mm(v), Y = v => OY + mm(v);
function build(ver, o) {
    o = o || {}; const wide = ver >= 0x2025, mid = ver >= 0x2022, size = { 4: wide ? 64 : mid ? 56 : 52, 5: mid ? 24 : 20, 10: wide ? 112 : 100, 11: wide ? 20 : 16, 12: 12, 13: 20, 14: wide ? 112 : 100, 15: mid ? 36 : 20, 16: 8, 17: wide ? 224 : 208, 21: mid ? 16 : 8, 22: wide ? 112 : 96, 23: wide ? 424 : 144, 24: 68, 26: 12, 59: wide ? 32 : 24, 60: wide ? 64 : 48, 62: wide ? 48 : 36, 64: 12 };
    const NS = wide ? 88 : 72, sec = {}, put = (s, f, txt) => { const b = Buffer.alloc(size[s]); for (const k in f) b.writeInt32LE(f[k] | 0, +k * 4); for (const k in txt || {}) b.write(txt[k], +k, 'latin1'); (sec[s] = sec[s] || []).push(b); };
    const pad = (sz, dr, code, flag) => { const c = mid ? 1 : 0; put(4, { 0: mm(sz), 1: mm(dr), [5 + c]: 0, [6 + c]: code << 8 | 0xFE | 1 << 16, [8 + c]: flag || 0 }); };
    pad(0.6, 0.3, 2); pad(1, 0, 3); pad(2, 1, 2, 2); put(5, {});   // 비아 · 사각 패드 · 구멍(도금 안 함)
    put(16, { 0: 0, 1: 0 }); put(16, { 0: 0, 1: 1 }); put(16, { 0: 2, 1: 2 });
    put(14, { 11: 0, 17: -1, 18: 0, 19: -1, 22: 1 }, { 0: 'STANDARDVIA' }); put(14, { 11: 1, 17: 0, 18: 2, 19: 0, 22: 2 }, { 0: 'R_TEST' });
    put(15, { 0: mm(-1), 1: 0 }); put(15, { 0: mm(1), 1: 0 });
    put(10, { 11: 0, 12: 0, 18: -1, 19: 0, 20: 0, 21: 0, 23: 1, 24: 2 }, { 0: 'X' }); put(10, { 11: X(0), 12: Y(0), 18: -1, 19: 1, 20: 2, 21: 0, 23: 1, 24: 1 }, { 0: 'OUTLINE' });
    put(11, { 0: mm(0.1), 1: 2, 2: 26 << 8 }); put(11, { 0: mm(0.1), 1: 5, 2: 1 });
    [[-1.5, -0.5], [1.5, -0.5], [0, 0], [30, 0], [30, 20], [0, 20], [0, 0]].forEach(q => put(12, { 0: mm(q[0]), 1: mm(q[1]), 2: -1 }));
    put(17, { 11: 0 }, { 0: 'OTHER' }); put(17, { 11: 2, 12: 0 }, { 0: 'DIODE' }); put(21, {}, { 0: 'A' }); put(21, {}, { 0: 'C' });
    put(22, { 4: X(10), 5: Y(10), 6: 0, 7: 0, 18: 0, 19: 1 }, { 0: 'R1' }); put(22, { 4: X(20), 5: Y(12), 6: 90 * 1.8e6, 7: 1, 18: 1, 19: 1 }, { 0: 'D1' });
    put(23, {}, { 32: 'GND' }); put(23, {}, { 32: 'SIG' }); put(24, { 6: 0, 7: 1, 8: 2, 9: 1, 12: -2 });
    const P = 0x10000000; [[0, 5000, 0], [P + 9000000, 200 * 36, 0], [P, 200 * NS, 0], [P + 8000000, 5600, 0], [P - 4096, 4096, 1]].forEach(q => put(26, { 0: q[0], 1: q[0] + q[1], 2: q[2] }));
    // 배선 점: R1.2(11,10) → (15,10) 비아 → D1.1 · 지운 점 둘. 아랫면 90° 부품(20,12)의 1번 = (20,11)
    const nd = (x, y, a, b, st) => put(60, { 0: X(x), 1: Y(y), 6: a, 7: b, 8: st });
    nd(11, 10, 0x16000000, 2, 0x101); nd(15, 10, 0x0E000000, 0x17000001, 0x102); nd(20, o.badPin ? 14 : 11, 0x16000001, 1, 0x101); nd(1, 1, 0, 0, 4); nd(2, 5, 0x0E000000, 0x17000000, 4);
    const sg = (a, b, l, t) => put(59, { 1: P + a * NS, 2: P + b * NS, 3: t == null ? 1 : t, 4: mm(0.1), 5: l }); sg(0, 1, 0); sg(1, 2, 3); sg(3, 4, 0); sg(0, 0, 65535, 0);
    const row = (p, q, r) => put(64, { 0: p, 1: q, 2: r });
    put(62, { 1: mm(0.2) / 4, 4: 0, 5: 1 }); row(Y(10), 0, 0); sec[64].pop(); row(X(11), Y(10), X(15));   // 1층: 가로 한 줄
    put(62, { 1: mm(0.25) / 4, 4: 0, 5: 2 }); row(X(15), Y(10), X(17)); row(X(18), Y(11), X(20));        // 4층: 사이가 45°
    const bufs = [], dir = [], gap = o.gap == null ? 137 : o.gap;
    const n3 = Buffer.alloc(2580); n3.writeInt32LE(OX, 48); n3.writeInt32LE(OY, 52);
    for (let s = 1; s < 74; s++) { const b = s === 1 ? Buffer.alloc(74 * 16) : s === 3 ? n3 : sec[s] ? Buffer.concat(sec[s]) : Buffer.alloc(0); dir[s] = [s === 1 ? 74 : s === 3 ? 1 : (sec[s] || []).length, b.length]; bufs.push(b); if (s === 49) bufs.push(Buffer.alloc(gap, 7)); }
    const out = Buffer.concat([Buffer.alloc(6), ...bufs, Buffer.alloc(300)]); out[1] = 0xFF; out.writeUInt16LE(ver, 2);
    for (let s = 1; s < 74; s++) { out.writeInt32LE(dir[s][0], 10 + 16 * s); out.writeInt32LE(dir[s][1], 14 + 16 * s); }
    return new Uint8Array(out);
}
for (const ver of [0x2019, 0x2020, 0x2022, 0x2025, 0x2027]) {
    const t = '0x' + ver.toString(16) + ' ', g = read(build(ver)), near = (a, b) => Math.abs(a - b) < 1e-3;
    ok(ctx._padsBinLast.shift === 137, t + '구역 49 뒤 밀린 길이를 찾는다 ' + ctx._padsBinLast.shift);
    ok(Object.keys(g.parts).join() === 'R1,D1' && g.parts.D1.side === 'bottom', t + '부품 둘 · 아랫면');
    ok(Object.keys(g.parts.D1.pins).join() === 'A,C', t + '핀 이름은 형식에서(A·C)');
    ok(g.parts.R1.pins['2'].net === 'SIG' && g.parts.D1.pins.A.net === 'SIG' && !g.parts.R1.pins['1'].net, t + '핀의 넷');
    ok(near(g.parts.D1.pins.A.x, 20) && near(g.parts.D1.pins.A.y, 11), t + '아랫면 90° 부품의 핀 자리');
    const l1 = layer(g, 'l1'), l4 = layer(g, 'l4');
    ok(l1.length === 1 && l1[0].net === 'SIG' && near(l1[0].w, 0.2), t + '1층 배선 하나(지운 배선은 안 그린다) ' + l1.length);
    ok(l4.length === 3 && near(l4[0].w, 0.25) && near(l4[1].pts[1][0], 18) && near(l4[1].pts[1][1], 11), t + '4층 배선 셋(사이 45°)');
    ok(layer(g, 'via').length === 1 && near(layer(g, 'via')[0].a.p[0], 0.6), t + '비아 하나 · 지름 0.6(지운 비아는 안 그린다)');
    ok(layer(g, 'board').length === 1, t + '보드 외곽'); ok(g.holes.length === 2 && g.holes.every(h => h.np && near(h.d, 1)), t + '구멍 · 도금 안 함');
}
const bad = (u, code, m) => { try { ctx._padsBinToAscii(u); ok(false, m + ' — 던져야 한다'); } catch (e) { ok(e.code === code || code === '*', m + ' ' + (e.code || e.message)); } };
bad(build(0x2030 & 0xffff), 'version', '모르는 저장 형식은 그리지 않는다');
bad(build(0x2020, { badPin: true }), '*', '핀 자리가 안 맞으면 그리지 않는다');
bad(build(0x2020).slice(0, 4000), '*', '잘린 파일은 그리지 않는다');

// ── 실제 보드(있을 때만)
const [bin, asc] = process.argv.slice(2);
if (bin && asc) {
    const A = read(new Uint8Array(fs.readFileSync(bin))), B = ctx._pcbParsePads(fs.readFileSync(asc, 'latin1').replace(/^[^!]*/, '')), r0 = Object.keys(B.parts)[0], dx = A.parts[r0].x - B.parts[r0].x, dy = A.parts[r0].y - B.parts[r0].y;
    let n = 0, p = 0, q = 0; for (const r in B.parts) for (const k in B.parts[r].pins) { n++; const a = (A.parts[r] || { pins: {} }).pins[k], b = B.parts[r].pins[k]; if (a && Math.hypot(a.x - b.x - dx, a.y - b.y - dy) < 0.02) p++; if (a && a.net === b.net) q++; }
    console.log('부품', Object.keys(A.parts).length + '/' + Object.keys(B.parts).length, '핀 자리', p + '/' + n, '핀 넷', q + '/' + n, JSON.stringify(ctx._padsBinLast)); ok(p === n && q === n, '실제 보드 = 정답');
}
console.log(pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' OK')); process.exit(fail ? 1 : 0);
