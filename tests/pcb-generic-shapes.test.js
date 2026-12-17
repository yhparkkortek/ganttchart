// 🧲 인덕터·크리스탈 범용 모양(js/138) — node tests/pcb-generic-shapes.test.js [나올.step]   (가짜는 three.js 자리만)
const W = global.window = global; global.document = { addEventListener() {}, getElementById: () => null }; global.localStorage = { getItem: () => null, setItem() {} };
for (const f of ['121-pcb-connector-3d', '122-pcb-dims', '138-pcb-generic-shapes']) require('../js/' + f + '.js');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
const T = { BufferGeometry: function () { this.a = {}; this.addGroup = () => {}; this.setAttribute = (k, v) => { this.a[k] = v; }; }, Float32BufferAttribute: function (v) { this.v = v; } };
const two = (u, v) => [[-u, -v], [u, v]], C = [
    ['drum', { label: '트랜스·코일', desc: 'INDU>S,WIR,4.7uH,3A,SWXA6028S4R7,6.0x= 6.0x2.8', pads: two(2.4, 0) }, 6, 6, 2.8],
    ['mold', { label: '트랜스·코일', desc: 'INDU>S,WIR,10UH,4A,SMSA0620XX-100,6.6X7= X1.8', pads: two(0, 2.8) }, 6.6, 7, 1.8],
    ['wound', { label: '트랜스·코일', desc: 'INDU>S,WIR,2.2uH,LXH32,3.= 2X2.5X1.5', pads: two(1.3, 0) }, 3.2, 2.5, 1.5],
    ['multi', { label: '트랜스·코일', desc: 'COIL>S,CMC', pads: [[-2, -1], [2, -1], [2, 1], [-2, 1]] }, 5, 4, 3],
    ['smd', { label: '크리스털', desc: 'X-TAL>S,12M', pads: [[-1, -.8], [1, -.8], [1, .8], [-1, .8]] }, 3.2, 2.5, 0.6],
    ['can', { label: '크리스털', desc: 'X-TAL>S,14.31M', pads: two(0, 4.7) }, 4.7, 11.4, 4.2]];
const parts = [];
C.forEach(([t, c, sx, sy, h], i) => {
    const g = W._pcbGenShape(c, sx, sy, h); ok(g && g.type === t, t + ' 로 고른다 → ' + (g && g.type)); if (!g) return;
    for (const side of ['t', 'b']) {
        const p = W._pcbConnGeo(T, g.shape, [0, 1], side).geo.a, v = p.position.v, nr = p.normal.v, b = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]; let out = 0;
        ok(v.length > 300 && v.every(Number.isFinite) && v.length % 9 === 0, t + ' 삼각형'); v.forEach((x, k) => { b[k % 3] = Math.min(b[k % 3], x); b[k % 3 + 3] = Math.max(b[k % 3 + 3], x); });
        ok(Math.abs(b[3] - b[0] - sx) < 1 && Math.abs(b[4] - b[1] - sy) < 1 && Math.abs(Math.max(-b[2], b[5]) - h) < 0.02 && Math.min(Math.abs(b[2]), Math.abs(b[5])) < 0.01, t + ' 크기 ' + b.map(x => x.toFixed(2)));
        for (let k = 0; k < v.length; k += 9) { const a = [0, 1, 2].map(j => v[k + 3 + j] - v[k + j]), d = [0, 1, 2].map(j => v[k + 6 + j] - v[k + j]), x = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]]; if (x[0] * nr[k] + x[1] * nr[k + 1] + x[2] * nr[k + 2] < -1e-9) out++; }
        ok(!out, t + ' ' + side + ' 면이 바깥을 본다 ' + out);
    }
    parts.push({ ref: 'L' + i, code: '', name: t, src: 'bom', h, side: i % 2 ? 'b' : 't', x: 10 + i * 15, y: 12, sx, sy, rot: 0, color: '#888888', shape: g.shape, dir: [0, 1] });
});
ok(!W._pcbGenShape({ label: '트랜스·코일', desc: 'BEAD>S,60', pads: two(.7, 0) }, 3.2, 1.6, 1) && !W._pcbGenShape({ label: '트랜스·코일', desc: '', pads: two(.7, 0) }, 1.6, 0.8, 0.8) && !W._pcbGenShape({ label: 'IC', desc: '' }, 5, 5, 1), '비드·작은 칩·다른 부품은 그대로');
const D = (l, t, w, d) => { const r = W._pcbGenDims(l, t, w, d); return r ? [r.l, r.w, r.h].join() : ''; };
ok(D('트랜스·코일', 'L_SWXA6045S', 6.4, 6.4) === '6,6,4.5' && D('트랜스·코일', 'L_SMSA0620HC-100', 8, 6.65) === '6,6,2' && D('트랜스·코일', 'L_SFXB1280T', 12, 12) === '12,12,8', '품번의 크기'); ok(D('트랜스·코일', 'L_SWXA6045S', 12, 12) === '' && D('트랜스·코일', 'L_ABC1234', 4, 4) === '', '도면과 안 맞으면 안 쓴다');
ok(D('크리스털', '', 4, 2.5) === '3.2,2.5,0.7' && /^1[12]\./.test(D('크리스털', '', 15, 4.95)), '크리스탈 규격'); const dm = W._pcbDimOf({ kind3d: '크리스털', foot: 'Y', w: 4, d: 2.5 }, null); ok(dm.src === 'pkg' && dm.h === 0.7, '어림 → 규격');
const dk = W._pcbDimOf({ kind3d: '트랜스·코일', foot: 'L_SWXA6045S', w: 6, d: 6 }, { code: '1', desc: 'INDU>S,WIR,SWXA6045S,6.= 0x6.0x3.9' }); ok(dk.src === 'bom' && dk.h === 3.9, 'BOM 치수가 먼저');
const m = { board: { bbox: [0, 0, 100, 25], outline: [[0, 0], [100, 0], [100, 25], [0, 25]], th: 1.6 }, bigHoles: () => [], list: () => parts }, st = W._pcbStepOfMount('T', m); ok(st.solids > 15 && !/NaN|undefined/.test(st.text), 'STEP 조각 ' + st.solids);
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], st.text);
console.log((n - bad) + '/' + n + (bad ? ' FAIL' : ' OK')); process.exit(bad ? 1 : 0);
