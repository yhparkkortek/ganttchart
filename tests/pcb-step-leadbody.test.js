// 🦵 규격 모형이 없는 IC(QFP) — 3D 의 다리·몸체(js/129 _pcbLeadBody)가 📦 STEP 에도 같이 들어가는지 · node tests/pcb-step-leadbody.test.js [나올.step]
//   가짜는 3D 화면(mount) 경계 하나 — 다리 만들기·STEP 쓰기는 진짜 코드. 나온 파일은 python -I tests/test_pcb_step.py 나올.step
const W = global.window = global; global.document = { addEventListener() {}, getElementById: () => null };
global.localStorage = { getItem: () => null, setItem() {} };
require('../js/122-pcb-dims.js'); require('../js/129-pcb-std3d.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
// 0.5mm 간격 QFP 4변 × 20핀 = 80핀, 가운데 (30,20), 패드 끝 ±7
const pins = {}; let k = 1; const pit = 0.5, half = 7;
for (let s = 0; s < 4; s++) for (let i = 0; i < 20; i++) { const t = (i - 9.5) * pit; const xy = [[-half, -t], [t, -half], [half, t], [-t, half]][s]; pins[String(k++)] = { x: 30 + xy[0], y: 20 + xy[1] }; }
const mk = (side) => {
    const p = { ref: 'U1', mx: 30, my: 20, side };
    const md = W._pcbLeadBody({ pins }, p, 1.4);
    const m = { board: { bbox: [0, 0, 60, 40], th: 1.6, outline: [[0, 0], [60, 0], [60, 40], [0, 40]] }, bigHoles: () => [],
        std: { U1: { name: '', md, a: 0, part: { mx: 30, my: 20, side } } },
        list: () => [{ ref: 'U1', code: '100001', name: 'QFP80', key: 'U1', src: 'est', h: 1.4, color: '#212529', x: 30, y: 20, sx: 14, sy: 14, rot: 0, side }] };
    return { md, r: W._pcbStepOfMount('T', m, '') };
};
const a = mk('t');
ok(a.md && a.md.boxes && a.md.boxes.length === 1 + 80 * 3, '다리 상자 = 몸체 1 + 핀 80 × 3 조각 (' + (a.md && a.md.boxes.length) + ')');
ok(a.r.solids === 1 + 1 + 240, 'STEP 솔리드 = 판 + 몸체 + 다리 240 (' + a.r.solids + ')');
ok((a.r.text.match(/ lead \d+/g) || []).length === 240 && /U1 100001 QFP80 \[PADS H1\.4\]/.test(a.r.text), '이름: 몸체·다리');
ok(!/NaN|undefined/.test(a.r.text), 'NaN 없음');
// 다리 끝은 패드 줄 바깥(±7.25) 가까이, 몸체는 그 안 — 판 위(1.6)부터
const zs = [...a.r.text.matchAll(/CARTESIAN_POINT\('',\(([-\d.]+),([-\d.]+),([-\d.]+)\)\)/g)].map(x => x.slice(1).map(Number));
const xs = zs.map(q => q[0]), z = zs.map(q => q[2]);
ok(Math.min(...xs) <= 30 - 7.2 + 0.01 && Math.max(...xs) >= 30 + 7.2 - 0.01, '다리가 패드 끝까지');
ok(Math.min(...z) >= 0 - 1e-6 && Math.max(...z) <= 1.6 + 1.4 + 1e-6, '윗면 부품 높이 = 판 위 1.4');
const b = mk('b'), zb = [...b.r.text.matchAll(/CARTESIAN_POINT\('',\(([-\d.]+),([-\d.]+),([-\d.]+)\)\)/g)].map(x => +x[3]);
ok(b.r.solids === 242 && Math.min(...zb) >= -1.4 - 1e-6 && !/NaN/.test(b.r.text), '아랫면 부품은 판 아래로');
const s = W._pcbStepOfMount('T', { board: a.r && { bbox: [0, 0, 60, 40], th: 1.6, outline: [[0, 0], [60, 0], [60, 40], [0, 40]] }, bigHoles: () => [], std: {}, list: () => [{ ref: 'U1', code: '', name: '', key: 'U1', src: 'est', h: 1.4, color: '#212529', x: 30, y: 20, sx: 14, sy: 14, rot: 0, side: 't' }] }, '');
ok(s.solids === 2, '다리 모형이 없으면 예전처럼 상자 하나');
const c = W._pcbStepOfMount('T', { board: { bbox: [0, 0, 60, 40], th: 1.6, outline: [[0, 0], [60, 0], [60, 40], [0, 40]] }, bigHoles: () => [], std: { U1: { name: '', md: a.md, part: { mx: 30, my: 20, side: 't' } } }, list: () => [{ ref: 'U1', code: '', name: '', key: 'U1', src: 'est', h: 1.4, color: '#212529', x: 30, y: 20, sx: 14, sy: 14, rot: 0, side: 't' }] }, 'src');
ok(c.solids === 2, '치수 출처 보기(src)는 예전처럼 상자');
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], a.r.text);
console.log((n - bad) + '/' + n + (bad ? ' FAIL' : ' OK')); process.exit(bad ? 1 : 0);
