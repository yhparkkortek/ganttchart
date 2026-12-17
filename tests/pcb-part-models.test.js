// 🧊 부품 3D 등록(js/124) 계산 + 전해 콘덴서 모양 — node tests/pcb-part-models.test.js [나올.step]   (가짜 없음 · STEP 은 js/122 가 만든 것끼리 합친다)
'use strict';
global.window = {};
['121-pcb-connector-3d', '122-pcb-dims', '124-pcb-part-models'].forEach(f => require('../js/' + f + '.js'));
const W = window, res = [], ok = (c, m) => res.push([!!c, m]), near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
const bb = [40, -3, 4, 52.4, 2.6 - 3, 10];   // 폭 12.4 · 높이가 Y(2.6) · 깊이가 Z(6)
const q = W._pcbM3dGuess(bb, [12.4, 6, 2.6]), f = W._pcbM3dFit(bb, q);
ok(near(f.size, [12.4, 6, 2.6]), 'Y 가 위인 파일 → 눕혀서 12.4×6×2.6 (q ' + q + ')');
ok(near(W._pcbM3dFit(bb, W._pcbM3dGuess(bb, [6, 12.4, 2.6])).size, [6, 12.4, 2.6]), '도면에서 세로로 긴 부품이면 세로로');
const at = (a, p) => { const g = W._pcbM3dPlace(a, 0.8); return g.R.map((r, i) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + g.o[i]); };
ok(near(at({ x: 10, y: 20, dir: [0, 1], side: 't' }, [1, 2, 3]), [11, 22, 3.8]), '윗면 — 오른쪽·앞·위');
ok(near(at({ x: 10, y: 20, dir: [-1, 0], side: 't' }, [1, 2, 3]), [8, 21, 3.8]), '왼쪽을 보는 부품');
const R = W._pcbM3dPlace({ x: 0, y: 0, dir: [0, 1], side: 'b' }, 0.8).R, det = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) - R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0]) + R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
ok(Math.abs(det - 1) < 1e-9 && R[2][2] === -1, '아랫면은 거울이 아니라 뒤집기');
// 전해 콘덴서
const d = (s) => W._pcbDimOf({ foot: '' }, { code: '1', desc: s, grp: '' });
let a = d('CAP>S,POL,100uF,7V,7VS100MB6,20%,5.0X5.9'), b = d('CAP>D,ELE,22UF,100V,AAA100VB22M,20%,8X11.5');
ok(a.can === 'smd' && a.l === 5.3 && a.h === 5.9, '표면실장 전해 — 받침 5.3 · 높이 5.9'); ok(b.can === 'radial' && b.l === 8, '리드형 전해 — 지름 8');
const sh = W._pcbCapShape({ type: 'smd', dia: 5 }, 5.3, 5.3, 5.9); ok(sh.some(o => o.z && o.z[2] === 2.5 && o.z[4] === 5.9) && sh.some(o => o.b), '캔(원기둥) + 네모 받침');
// 🛏 눕혀 단 콘덴서 — 리드가 구멍 위에서 꺾여 판을 지난다
const li = W._pcbCapShape({ type: 'lie', dia: 8, len: 11.5, th: 1.6, pads: [[-1.75, -7], [1.75, -7]] }, 8, 18, 8), ld = li.filter(o => o.t);
ok(ld.length === 2 && ld.every((o, i) => { const e = o.t[o.t.length - 1]; return o.t[0][2] === 4 && e[0] === (i ? 1.75 : -1.75) && e[1] === -7 && e[2] < -1.6; }), '리드 끝 = 패드 구멍, 판 밑까지');
ok(ld.every(o => o.t.every((p, i) => !i || (p[2] <= o.t[i - 1][2] + 1e-9 && p[1] <= o.t[i - 1][1] + 1e-9))) && li.find(o => o.r).r[3] > -7 + 1, '되돌아가지 않고 몸통이 구멍을 안 덮음');
const near2 = W._pcbCapShape({ type: 'lie', dia: 8, len: 17, th: 1.6, pads: [[-1.75, -7], [1.75, -7]] }, 8, 18, 8); ok(near2.find(o => o.r).r[3] >= -7 + 1, '몸통이 구멍까지 오면 물러난다');
ok(!/NaN|undefined/.test(JSON.stringify(W._pcbCapShape({ type: 'lie', dia: 8, len: 11.5 }, 8, 18, 8))), '패드를 모르면 규격 간격으로');
// STEP 합치기
const mount = (parts, w, h) => ({ board: { outline: [[0, 0], [w, 0], [w, h], [0, h]], bbox: [0, 0, w, h], th: 1.6 }, bigHoles: () => [], list: () => parts });
const P = (o) => Object.assign({ mark: false, ghost: false, src: 'bom', side: 't', rot: 0, name: 'C', code: '1', color: '#222222', dir: [0, 1] }, o);
const caps = [P({ ref: 'C1', x: 10, y: 10, w: 5.3, d: 5.3, sizeL: 5.3, sizeW: 5.3, h: 5.9, shape: sh }), P({ ref: 'C2', x: 25, y: 10, w: 8, d: 20, sizeL: 20, sizeW: 8, h: 8, dir: [1, 0], shape: W._pcbCapShape({ type: 'lie', dia: 8, len: 16 }, 8, 20, 8) })];
const board = W._pcbStepOfMount('A', mount(caps, 50, 30)).text, part = W._pcbStepOfMount("한글 O'B", mount([], 12, 6)).text;
ok(!/NaN|undefined/.test(board), '캔 모양 STEP 에 빈 값 없음');
const ids = W._pcbStepParse(board); ok(ids.length > 100 && W._pcbStepParse("DATA;/* x;#9=Y; */\n#1=A('a;''#2',#3);\n#3=B\n();ENDSEC;").length === 2, '글자 안의 ; 와 주석을 건너뜀');
const m = W._pcbStepMerge('합', [{ text: board, at: [{ name: 'PCB', o: [0, 0, 0], x: [1, 0, 0], z: [0, 0, 1] }] }, { text: part, at: [{ name: 'J1', o: [30, 5, 1.6], x: [0, 1, 0], z: [0, 0, 1] }, { name: 'J2', o: [5, 25, 0], x: [1, 0, 0], z: [0, 0, -1] }] }]);
const def = {}; m.replace(/^#(\d+)=/gm, (x, n) => { def[n] = (def[n] || 0) + 1; });
ok(Object.values(def).every(n => n === 1) && (m.split(/'(?:[^']|'')*'/).join('').match(/#\d+/g) || []).every(r => def[r.slice(1)]), '번호가 겹치지 않고 없는 번호를 안 가리킴');
ok((m.match(/=NEXT_ASSEMBLY/g) || []).length === 3, '판 1 + 부품 2곳');
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], m);
const bad = res.filter(r => !r[0]); bad.forEach(r => console.log('FAIL ' + r[1])); console.log((res.length - bad.length) + '/' + res.length + (bad.length ? ' 실패' : ' OK')); process.exit(bad.length ? 1 : 0);
