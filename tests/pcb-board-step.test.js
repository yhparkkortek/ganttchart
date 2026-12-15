// 🧩 보드 조립 STEP → 부품 3D(js/125) 계산 — node tests/pcb-board-step.test.js [나올.step]   (가짜 없음 · 조립 STEP 은 js/122·124 가 만든 합성)
'use strict';
global.window = {};
['121-pcb-connector-3d', '122-pcb-dims', '123-pcb-dims-approval', '124-pcb-part-models', '125-pcb-board-step'].forEach(f => require('../js/' + f + '.js'));
const W = window, res = [], ok = (c, m) => res.push([!!c, m]), near = (a, b, e) => a.every((v, i) => Math.abs(v - b[i]) < (e || 1e-3));
const plate = (n, w, h) => W._pcbStepOfMount(n, { board: { outline: [[0, 0], [w, 0], [w, h], [0, h]], bbox: [0, 0, w, h], th: 1.6 }, bigHoles: () => [], list: () => [] }).text;
const A = [0, 0, 1], X = [1, 0, 0], Z0 = [0, 0, 0], body = plate('BODY', 12, 6);
const nest = (nm, o, x) => ({ text: W._pcbStepMerge(nm, [{ text: body, at: [{ name: 'SOLID', o: o, x: x || X, z: A }] }]), at: [{ name: nm, o: Z0, x: X, z: A }] });   // Altium — 번호 마디는 원점, 자리는 그 안에
const asmTxt = W._pcbStepMerge('BOARD', [{ text: plate('PCB', 100, 50), at: [{ name: 'PCB', o: Z0, x: X, z: A }] }, { text: body, at: [{ name: 'U1PCA100-X-7', o: [10, 5, 1.6], x: X, z: A }, { name: 'J1', o: [70, 20, 1.6], x: [0, 1, 0], z: A }] }, nest('J2', [30, 40, 1.6]), nest('D4', [80, 45, 1.6])]);
const asm = W._pcbAsmRead(asmTxt), f = W._pcbAsmFind(asm, ['J1', 'J2', 'D4', 'U1', 'U10', 'R1']);
ok(Object.keys(f).sort().join() === 'D4,J1,J2,U1', '설치 번호로 찾음(번호 뒤 보드 이름 포함 · U10 은 없음) ' + Object.keys(f));
ok(near(f.J1.A, [70, 20, 1.6]) && near(f.J2.A, [30, 40, 1.6]), '자리 — 안쪽 마디에 적힌 것까지 내려가 읽음');
// 도면은 조립을 90° 돌려 (200, 10) 옮긴 좌표 — 실크로 읽은 D4 만 12mm 틀림
const M = (o) => [-o[1] + 200, o[0] + 10], part = (r, dir, side) => { const p = M(f[r].A); return { ref: r, ax: p[0], ay: p[1], x: p[0], y: p[1], adir: dir || [0, 1], side: side || 't' }; };
const parts = { J1: part('J1', [-1, 0]), J2: part('J2'), U1: part('U1'), D4: part('D4') }; parts.D4.ax += 12;
const al = W._pcbAsmAlign(f, parts, 1.6);
ok(al && Math.abs(al.c) < 1e-9 && Math.abs(al.s - 1) < 1e-9 && near([al.dx, al.dy], [200, 10]), '90° 돌아간 도면과 맞춤');
ok(al.err('J1') < 0.01 && al.err('D4') > 10, '근사로 읽은 부품은 어긋난 만큼 알려 줌');
ok(!W._pcbAsmAlign(f, { J1: { ax: 5, ay: 5, side: 't' }, J2: { ax: 90, ay: 7, side: 't' }, U1: { ax: 33, ay: 80, side: 't' }, D4: { ax: 1, ay: 60, side: 't' } }, 1.6), '다른 보드면 맞추지 않음');
const bb = [0, 0, 0, 12, 6, 1.6], placed = (r) => {   // 등록한 방향·자리로 다시 놓았을 때 모서리가 조립의 그 자리로 돌아오는가
    const ps = W._pcbAsmPose(f[r], parts[r], al, r === 'J2' ? [30, 40, 1.6, 42, 46, 3.2] : bb), p = parts[r], g = W._pcbM3dPlace({ x: p.ax, y: p.ay, dir: p.adir, side: p.side }, 1.6); const s = ps.size, at = [0, 1, 2].map(i => g.o[i] + g.R[i][0] * ps.off[0] + g.R[i][1] * ps.off[1] + g.R[i][2] * ps.off[2]); return { ps, at, s };
};
const u = placed('U1'), j = placed('J1'); ok(u.ps.q.join() !== j.ps.q.join() || parts.U1.adir.join() !== parts.J1.adir.join(), '방향은 조립의 회전에서 — U1 ' + u.ps.q + ' · J1 ' + j.ps.q);
ok(near(u.s.slice().sort(), [1.6, 12, 6].sort()) && Math.abs(u.ps.off[2]) < 0.01 && Math.abs(j.ps.off[2]) < 0.01, '판 면에 앉음');
// 떼어 내기
const cut = W._pcbAsmCut(asm, f.J2.child), def = {}; cut.replace(/^#(\d+)=/gm, (x, n) => { def[n] = (def[n] || 0) + 1; });
ok(cut.length < asmTxt.length / 2 && (cut.split(/'(?:[^']|'')*'/).join('').match(/#\d+/g) || []).every(r => def[r.slice(1)]), '부품 하나만 떼고 없는 번호를 안 가리킴');
ok(!/'PCB'/.test(cut) && (cut.match(/=MANIFOLD_SOLID_BREP/g) || []).length === 1, '판·다른 부품은 안 딸려 옴');
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], cut);
// 🔎 제조사 페이지
const pn = (d) => W._pcbApvItem('1', d, null).pn, st = (d) => { const s = W._pcb3dSite(pn(d)); return s && s.name; };
ok(st('CON>S,HDR,TSM-106-02-L-SH-A,6P1MR,254,LNW') === 'Samtec' && W._pcb3dSite('TSM-106-02-L-SH-A').url === 'https://www.samtec.com/products/tsm-106-02-l-sh-a', 'Samtec — 품번 페이지');
ok(st('CON>S,NOR,5023520300,3P1MR,200,LNW') === 'Molex' && /5023520300$/.test(W._pcb3dSite('5023520300').url), 'Molex — 숫자뿐인 품번도 읽음');
ok(st('DIODE TVS>S,5.7/6V,250PF,824031815,2P') === 'Würth', '숫자 9자리 74·82… 는 Würth');
ok(st('CON>D,NOR,SMW200-05,5P1MS,200') === '연호' && /3dcontentcentral.*arg=12505WR&/.test(W._pcb3dSite('12505WR-12').url), '연호 — 3D ContentCentral 에서 계열 이름으로');
ok(st('RES>S,10K,1%,1005') !== 'Samtec' && W._pcb3dSite('') === null, '품번이 없으면 안 냄');
const bad = res.filter(r => !r[0]); bad.forEach(r => console.log('FAIL ' + r[1])); console.log((res.length - bad.length) + '/' + res.length + (bad.length ? ' 실패' : ' OK')); process.exit(bad.length ? 1 : 0);
