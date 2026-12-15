// 📄 승인원 도면 치수(js/123) — node tests/pcb-dims-approval.test.js   (검산·쪽 고르기·저장 규칙. AI 답은 실측 도면을 사람이 읽은 값 모양)
'use strict';
global.window = {};
require('../js/122-pcb-dims.js'); require('../js/123-pcb-dims-approval.js');
const W = window, res = [], ok = (c, m) => res.push([!!c, m]);
const it = (d, p) => W._pcbApvItem('111111', d, p), v = x => ({ v: x, label: 'A' });
let a = it('CON>S,NOR,12505WR-12,12P1MR,125'); ok(a.base === '12505WR' && a.pins === 12 && a.right === true && a.pitch === 1.25, '품번·핀·방향·간격');
let b = it('CON>D,NOR,SMAW420-06,6P2MR,420'); ok(b.rows === 2 && b.base === 'SMAW420', '두 줄 커넥터');
ok(it('JACK DP>S,N,AN,62U020S-0N300CP207,19P,-= ,PCB,BLK').base === '62U020S' && it('SWC TACT>S,1102SB9,SR,4P,1C,12V/0.05A,B= LK,3.4x7.0').base === '1102SB9', '잭·스위치 품번');
const A = (o) => Object.assign({ page: 1, model: '12505WR-NN', right_angle: true, width: v(19.75), depth: v(4.2), height: v(3.4), table: [{ pins: 2, v: 7.25 }, { pins: 6, v: 12.25 }, { pins: 15, v: 23.5 }] }, o);
let c = W._pcbApvCheck(a, A()); ok(!c.bad.length && c.tabOk && c.l === 19.75, '맞는 답 → 통과(핀 수 표로 검산)');
c = W._pcbApvCheck(a, A({ width: v(18.5) })); ok(/표로 계산한 폭 19\.75/.test(c.bad.join()), '폭을 옆 줄(11핀)에서 읽으면 걸림');
c = W._pcbApvCheck(a, A({ model: '12505HS-NN' })); ok(/품번이 다름/.test(c.bad.join()), '짝 하우징 도면이면 걸림');
const sm = it('CON>D,NOR,SMW200-05,5P1MS,200');
c = W._pcbApvCheck(sm, { page: 1, model: 'SMAW200-NN', right_angle: true, width: v(11.95), depth: v(8.3), height: v(6), table: [] }); ok(/SMAW200-NN ↔ SMW200-05/.test(c.bad.join()) && /방향이 다름/.test(c.bad.join()), '한 글자 다른 제품(SMAW200 ↔ SMW200)은 안 씀');
c = W._pcbApvCheck(b, { page: 1, model: 'SMAW420-NN', right_angle: true, width: v(13.8), depth: v(12.8), height: v(11), table: [{ pins: 2, v: 5.4 }, { pins: 4, v: 9.6 }, { pins: 24, v: 51.6 }] }); ok(!c.bad.length && c.tabOk, '두 줄 표(핀 2개마다 4.2) 검산');
c = W._pcbApvCheck(a, A({ height: { v: null } })); ok(/높이/.test(c.bad.join()), '높이를 못 읽으면 안 씀');
c = W._pcbApvCheck(a, A({ width: v(197.5), table: [] })); ok(/핀 줄 길이와 안 맞음/.test(c.bad.join()), '소수점을 놓친 폭');
c = W._pcbApvCheck(it('CON>S,NOR,12505WR-12,12P1MR,125', { conn: true, along: 40 }), A({ table: [] })); ok(/외형 폭/.test(c.bad.join()), '보드 도면 외형과 크게 다르면 걸림');
c = W._pcbApvCheck(a, null); ok(c.bad.length, '빈 답');
// 쪽 점수 — 실측 값
const S = (paths, imgs, text, w, h) => W._pcbApvScore({ paths, imgs, text, w: w || 595, h: h || 842 }, a), dwg = S(2328, 0, '', 842, 595);
ok(dwg >= 4 && dwg > S(385, 3, 'Specification Approval Sheet 12505WR ' + 'x'.repeat(340)) && S(543, 0, 'R e l i a b i l i t y Test Report 12505WR ' + 'y'.repeat(2500)) < 4, '도면 > 표지 · 시험성적서는 빠짐');
ok(S(18, 9, '') < 4 && S(18, 9, '') > S(0, 1, ''), '스캔 쪽은 그림 목록으로 물어볼 후보');
(async () => {
    let store = { items: { '222222': { l: 5, w: 5, h: 5 } } };
    W.nasAppFile = { get: async () => JSON.parse(JSON.stringify(store)), put: async (r, o) => { store = o; } };
    const r = (o) => ({ item: a, ans: A(o), chk: W._pcbApvCheck(a, A(o)), doc: { name: 'x.pdf', page: 13 } }), dim = () => W._pcbDimOf({}, { code: '111111', desc: a.desc, grp: '' });
    await W._pcbApvStore(r()); let d = dim(); ok(d.src === 'apv' && d.h === 3.4 && d.l === 19.75 && d.xy === 'apv' && store.items['222222'].h === 5, "통과 → '승인원' 치수로 씀(확정 아님)");
    await W._pcbApvStore(r({ model: 'ZZ9999' })); d = dim(); ok(d.src === 'est' && d.h === null && store.items['111111'].read.h === 3.4 && store.items['111111'].bad.length, '검산에 걸리면 3D·STEP 에 안 쓰고 읽은 값·이유만 남김');
    await W._pcbDimsSave('111111', { l: 19.8, w: 4.3, h: 3.5 }); ok(dim().src === 'fix' && (await W._pcbApvStore(r())) === false && dim().h === 3.5, '사람이 확정한 값은 다시 읽어도 안 덮음');
    const bad = res.filter(x => !x[0]); bad.forEach(x => console.log('FAIL', x[1])); console.log((res.length - bad.length) + '/' + res.length + (bad.length ? ' FAIL' : ' OK')); process.exit(bad.length ? 1 : 0);
})();
