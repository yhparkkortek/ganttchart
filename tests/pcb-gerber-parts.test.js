// 🔩 거버만 있는 보드의 부품 번호(js/120) · 🔌 3D 커넥터 모양(js/121) — 전부 합성 자료. 실행: node tests/pcb-gerber-parts.test.js
const vm = require('vm'), fs = require('fs'), path = require('path'), noop = () => {};
const c = { console, setTimeout: noop, localStorage: { getItem: () => null }, document: { addEventListener: noop, getElementById: () => null, querySelectorAll: () => [], querySelector: () => null }, TextDecoder }; c.window = c; vm.createContext(c);
for (const f of ['97-dxf-view', '115-pcb-viewer', '120-pcb-gerber-parts', '121-pcb-connector-3d']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/' + f + '.js'), 'utf8'), c);
let pass = 0, fail = 0; const ok = (v, m) => { v ? pass++ : fail++; if (!v) console.log('FAIL', m); };

// ── 합성 거버(PADS 꼴 — 정의는 %ADD015, 고를 땐 D15) ──
const n = v => Math.round(v * 1e5);
const gerber = (items) => {   // items: {pad:[x,y,w,h]} | {line:[[x,y]…], w}
  const ap = {}, out = []; let no = 11;
  const D = k => ap[k] || (ap[k] = no++);
  items.forEach(i => { if (i.pad) { out.push('G54D' + D('R,' + i.pad[2] + 'X' + i.pad[3]) + '*', 'X' + n(i.pad[0]) + 'Y' + n(i.pad[1]) + 'D03*'); } else { out.push('G54D' + D('C,' + (i.w || 0.1)) + '*'); i.line.forEach((q, j) => out.push((j ? 'G01' : '') + 'X' + n(q[0]) + 'Y' + n(q[1]) + (j ? 'D01*' : 'D02*'))); } });
  return ['%MOMM*%', '%FSLAX35Y35*%'].concat(Object.keys(ap).map(k => '%ADD0' + ap[k] + k + '*%'), ['%LPD*%'], out, ['M02*']).join('\n');
};
const text = (s, x, y, h, rot, mir, font) => {   // 획 글꼴로 글자 쓰기
  const r = rot * Math.PI / 180, out = []; let u = 0;
  [...s].forEach(ch => { let w = 0; (font || c.PCB_STROKE_FONT)[ch].split('|').forEach(l => { out.push({ line: l.split(' ').map(q => { const [a, b] = q.split(',').map(Number); w = Math.max(w, a); const px = (u + a / 20) * h * (mir ? -1 : 1), py = b / 20 * h; return [x + px * Math.cos(r) - py * Math.sin(r), y + px * Math.sin(r) + py * Math.cos(r)]; }) }); }); u += w / 20 + 0.3; });
  return out;
};
const box = (x, y, w, h) => ({ line: [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2], [x - w / 2, y - h / 2]] });
const chip = (x, y) => [{ pad: [x - 0.75, y, 0.8, 0.9] }, { pad: [x + 0.75, y, 0.8, 0.9] }];
const OX = 100, OY = 50;   // 거버 원점 ≠ 엑셀 원점
const P = { R12: [10, 10], C305: [16, 10], R7: [10, 16], L41: [16, 16.5], C88: [23, 11], D6: [30, 18] }, pads = [], silk = [];
Object.entries(P).forEach(([r, [x, y]], i) => { pads.push(...chip(x + OX, y + OY)); silk.push(box(x + OX, y + OY, 2.8, 1.5), ...text(r, x + OX - 1, y + OY + 1.1, 0.9, 0)); });
const U = [40, 12]; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) pads.push({ pad: [U[0] + OX + (i - 1.5) * 1.27, U[1] + OY + s * 2.7, 0.6, 1.5] });
silk.push(box(U[0] + OX, U[1] + OY, 5, 3.4), ...text('U21', U[0] + OX - 3.2, U[1] + OY - 1, 0.9, 90));
silk.push(...text('KORTEK', 130, 75, 2, 0), box(125, 65, 60, 40));   // 로고 글자·판 테두리는 부품이 아니다
const bpads = [...chip(120, 70)], bsilk = [box(120, 70, 2.8, 1.5), ...text('R99', 121, 71.2, 0.9, 0, true)];
const files = { 'TM.pho': gerber(silk), 'TS.pho': gerber(pads), 'TP.pho': gerber(pads), 'BM.pho': gerber(bsilk), 'BS.pho': gerber(bpads), 'BP.pho': gerber(bpads) };
const items = () => Object.entries(files).map(([name, t]) => ({ name, u8: new TextEncoder().encode(t) }));

(async () => {
  const g = c._pcbParseGerber(files['TS.pho']);
  ok(Math.abs(g.prims[0].a.p[0] - 0.8) < 1e-6 && !g.skipped['D?'], '조리개 번호 앞 0(%ADD015 ↔ D15)');
  // ① 실크만
  const r = await c._pcbSheetToDxfLike(items()), p = r.pcb.parts || {};
  const want = [...Object.keys(P), 'U21', 'R99'];
  ok(want.every(k => p[k]) && Object.keys(p).length === want.length, '실크 번호 전부, 로고는 아님 — ' + Object.keys(p).join(' '));
  ok(r.pcb.partsSrc.src === 'silk', '출처 = 실크');
  ok(Object.entries(P).every(([k, [x, y]]) => p[k] && Math.hypot(p[k].x - x - OX, p[k].y - y - OY) < 0.1), '번호 → 칩 자리');
  ok(p.U21 && p.U21.npin === 8 && Math.hypot(p.U21.x - 140, p.U21.y - 62) < 0.1, '세로 글자·외형 밖 다리 8개 = U21');
  ok(p.R99 && p.R99.side === 'bottom', '뒤집힌 아랫면 글자');
  ok(r.pcb.hits.some(h => h.p.ref === 'U21') && r.pcb.model3d.parts.some(q => q.ref === 'U21' && q.pins === 8), '고르기·3D 에 들어감');
  ok(c._pcbPick(r.pcb, 140, 62, 0.2).ref === 'U21', '몸체 안쪽을 눌러도 그 부품');
  ok(!/data-r="U21"[^>]*Z" stroke="none"/.test(r.svg), '안쪽 채움은 안 그린다');
  // ①-2 Altium 글꼴 LED 보드(전부 아랫면) — 외형 없는 6핀 LED · 세로로 붙은 칩 · 고정 패드 커넥터 · 실크에 그린 판 외곽
  {
    const F = c.PCB_STROKE_FONT_ALTIUM, T = (s, x, y) => text(s, x, y, 0.8, 0, true, F), pd = [], sk = [box(80, 20, 160, 40)], at = {};
    for (let i = 0; i < 6; i++) { const x = 15 + i * 25, y = 35; at['LED' + (i + 1)] = [x, y, 6]; for (const s of [-1, 1]) for (const k of [-1, 0, 1]) pd.push({ pad: [x + s * 1.8, y + k * 0.9, 1.1, 0.5] }); sk.push(...T('LED' + (i + 1), x + 2, y - 3.6), { line: [[x - 1.5, y + 1.7], [x + 1.5, y + 1.7]] }); }
    ['R23', 'C12', 'R9', 'C78'].forEach((r, i) => { const x = 60, y = 10 + i * 3.4; at[r] = [x, y, 2]; for (const s of [-1, 1]) pd.push({ pad: [x, y + s * 0.9, 1.5, 1.2] }); sk.push(...T(r, x - 1.6, y - 0.4), { line: [[x - 0.9, y - 0.15], [x - 0.9, y + 0.15]] }, { line: [[x + 0.9, y - 0.15], [x + 0.9, y + 0.15]] }); });
    at.J1 = [120, 12, 5]; for (const k of [-1, 0, 1]) pd.push({ pad: [120 + k * 2, 10, 1, 3] }); for (const s of [-1, 1]) pd.push({ pad: [120 + s * 4.6, 15, 1.6, 3.4] }); sk.push(...T('J1', 113, 9));
    at.J2 = [157, 20, 8]; for (const s of [-1, 1]) pd.push({ pad: [157, 20 + s * 5, 1.9, 1.9] }); for (let k = 0; k < 6; k++) pd.push({ pad: [151, 20 + (k - 2.5) * 2.54, 3, 1.3] }); sk.push(box(157, 20, 2.5, 15.2), ...T('J2', 158, 9.5));
    const z = await c._pcbSheetToDxfLike(Object.entries({ 'A.GBO': gerber(sk), 'A.GBS': gerber(pd), 'A.GBL': gerber(pd) }).map(([name, t]) => ({ name, u8: new TextEncoder().encode(t) }))), q = z.pcb.parts || {};
    ok(Object.keys(at).every(k => q[k] && q[k].side === 'bottom') && Object.keys(q).length === Object.keys(at).length, 'Altium 글꼴 — ' + Object.keys(q).join(' '));
    ok([1, 2, 3, 4, 5, 6].every(i => q['LED' + i] && q['LED' + i].npin === 6 && Math.hypot(q['LED' + i].x - at['LED' + i][0], q['LED' + i].y - 35) < 0.1), '외형 없는 LED = 마주 보는 3개씩 6핀');
    ok(['R23', 'C12', 'R9', 'C78'].every(r => q[r] && q[r].npin === 2 && Math.abs(q[r].y - at[r][1]) < 0.1), '세로로 붙은 칩 — 옆 칩의 패드와 안 섞임');
    ok(q.J1 && q.J1.npin === 5 && Math.abs(q.J1.x - 120) < 0.1, '커넥터 다리 3 + 고정 패드 2');
    ok(q.J2 && q.J2.npin === 8 && Math.abs(q.J2.x - 157) < 0.1 && q.J2.pinC && Math.abs(q.J2.pinC[0] - 151) < 0.1, '가장자리 핀 헤더 — 몸체는 외형, 다리는 옆의 줄');
    ok(Object.values(q).every(v => !v.box || v.box[2] - v.box[0] < 20), '판 외곽선이 부품 몸체가 되지 않음');
  }
  // ② 좌표 엑셀(가짜는 XLSX 라이브러리 하나)
  const rows = [[' Excal-Part List'], [], ['PartType', 'RefDes', 'PartDecal', 'Pins', 'Layer', 'Orient.', 'X', 'Y', 'SMD'], ...Object.entries(P).map(([k, [x, y]]) => ['R1608', k, 'R1608', 2, 'Top', 0, x, y, 'Yes']), ['IC8', 'U21', 'SO8', 8, 'Top', 0, 40, 12, 'Yes'], ['R1608', 'R99', 'R1608', 2, 'Bottom', 0, 20, 20, 'Yes']];
  let use = rows; c.XLSX = { read: () => ({ SheetNames: ['S'], Sheets: { S: 1 } }), utils: { sheet_to_json: () => use } };
  const X = { name: 'TEST_좌표_230612.xlsx', u8: new Uint8Array([0x50, 0x4b, 3, 4]) };
  const x = await c._pcbSheetToDxfLike(items().concat(X)), q = x.pcb.parts;
  ok(x.pcb.partsSrc.src === 'xls' && x.pcb.partsSrc.hit === 7 && x.pcb.partsSrc.of === 7, '엑셀이 실크보다 먼저 · 2핀 전부 패드와 맞음 — ' + JSON.stringify(x.pcb.partsSrc));
  ok(Math.hypot(q.R12.x - 110, q.R12.y - 60) < 0.01 && Math.hypot(q.U21.x - 140, q.U21.y - 62) < 0.01, '다른 원점을 패드에 맞춰 옮김');
  ok(q.U21.pads === 8 && Math.abs(q.U21.box[3] - q.U21.box[1] - 6.9) < 0.05, 'U21 이 제 패드 8개만');
  use = rows.map((z, i) => i > 2 ? [...z.slice(0, 6), i * 7.3, (i * i) % 19, 'Yes'] : z);
  const bad = await c._pcbSheetToDxfLike(items().concat(X));
  ok(bad.pcb.partsSrc.src === 'silk' && /안 맞아/.test(bad.pcb.partsSrc.note), '다른 보드의 엑셀은 안 쓰고 실크로');
  use = [['이름', '전화']]; ok((await c._pcbSheetToDxfLike(items().concat(X))).pcb.partsSrc.src === 'silk', '좌표 표가 아닌 엑셀은 건너뜀');
  // ③ 커넥터 규격
  const S = (d, part) => c._pcbConnSpec(part || {}, d ? { desc: d } : null);
  let s = S('CON>D,NOR,SMW200-05,5P1MS,200'); ok(s.pins === 5 && s.pitch === 2 && !s.right && s.kind === 'wafer', 'SMW200-05 = 5핀 2.00 세움');
  s = S('CON>D,NOR,SMAW420-06,6P2MR,420'); ok(s.pins === 6 && s.rows === 2 && s.pitch === 4.2 && s.right, 'SMAW420-06 = 2열 4.20 옆꽂이');
  s = S('CON>S,FFC,FH28D-30S-0.5SH(05),30P1FR,05='); ok(s.kind === 'ffc' && s.pitch === 0.5, '내역이 잘려도 품번으로 간격');
  ok(S('CON>S,NOR,FW05002-51,51P1FR,050').kind === 'ffc' && S('CON>S,HDR,TSM-106-02-L-SH-A,6P1MR,254,L=').kind === 'hdr', 'FFC·핀 헤더');
  ok([['JACK HDMI>S,A,AN,HD22', 'hdmi'], ['JACK DP>S,N,AN,62U', 'dp'], ['JACK DVI>D,I,DU,AN', 'dvi'], ['JACK RJ45>D,-,AN', 'rj45'], ['JACK DIN>D,4P,AN', 'din'], ['JACK USB>D,2,B,AN,KUSB02', 'usbb'], ['JACK USB>M,3,C,SR,U4191', 'usbc']].every(([d, k]) => S(d).jack === k), '잭 종류 7가지');
  ok(S('', { val: 'DP_CONN_SINK', foot: 'HDMI-R-S162U' }).jack === 'dp' && S('', { val: '12507WR-30L', pins: 32 }).pins === 30 && S('', { val: 'TP_HOLE' }) === null, 'BOM 이 없으면 부품 이름으로');
  ok(c._pcb3dKindOf({ ref: 'U22', pins: 200 }, { desc: 'IC_SCALR>S,RTD2556QR,HDMI/RGB/DP', grp: '회로자재/IC-VIDEO' }).label === 'IC' && c._pcb3dKindOf({ ref: 'J4', pins: 4 }, { desc: 'CON>D,NOR', grp: '회로자재/CONNECTOR' }).label === '커넥터', '내역에 HDMI 가 있는 스케일러는 IC');
  const bb = [0, 0, 100, 60];
  let pl = c._pcbConnPlace({ x: 50, y: 5, w: 16, d: 12 }, S('JACK HDMI>S,A,AN'), bb); ok(pl.dir.join() === '0,-1', 'HDMI 는 가까운 아래 가장자리 쪽');
  pl = c._pcbConnPlace({ x: 50, y: 30, w: 14, d: 8, pinC: [50, 27.5] }, S('CON>D,NOR,SMAW200-05,5P1MR,200'), bb); ok(pl.dir.join() === '0,1', '핀이 뒤쪽 → 반대쪽이 바깥(가장자리보다 먼저)');
  for (const d of ['CON>D,NOR,SMW200-05,5P1MS,200', 'CON>S,NOR,FW05002-51,51P1FR,050', 'CON>S,HDR,SSM-106,6P1FR,254', 'JACK DVI>D,I', 'JACK RJ45>D,-', 'JACK DIN>D,4P', 'JACK HDMI>S,A']) {
    const sp = S(d), z = c._pcbConnPlace({ x: 50, y: 5, w: 20, d: 12, padsOnly: true }, sp, bb), sh = c._pcbConnShape(sp, z);
    const T = { BufferGeometry: function () { this.a = {}; this.g = []; this.addGroup = (...v) => this.g.push(v); this.setAttribute = (k, v) => this.a[k] = v; }, Float32BufferAttribute: function (a) { this.a = a; } };
    const top = c._pcbConnGeo(T, sh, z.dir, 't'), bot = c._pcbConnGeo(T, sh, z.dir, 'b');
    const norm = o => { const a = o.geo.a.position.a, N = o.geo.a.normal.a; for (let i = 0; i < a.length; i += 9) { const u = [0, 1, 2].map(k => a[i + 3 + k] - a[i + k]), v = [0, 1, 2].map(k => a[i + 6 + k] - a[i + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = x[0] * N[i] + x[1] * N[i + 1] + x[2] * N[i + 2]; if (dot < -1e-9) return false; } return a.every(isFinite); };
    ok(sh.length > 3 && norm(top) && norm(bot), '모양 조각·면 방향(윗면·아랫면) — ' + d);
    ok(Math.min(...top.geo.a.position.a.filter((_, i) => i % 3 === 2)) >= -1e-9 && Math.max(...bot.geo.a.position.a.filter((_, i) => i % 3 === 2)) <= 1e-9, '윗면은 위로, 아랫면은 아래로 — ' + d);
  }
  // 옆꽂이가 보는 쪽 — 신호 패드 3 + 고정 패드 2(판 가장자리가 반대쪽이 더 가까워도 패드가 이긴다)
  const mp = [[1, 9, 1.2, 3.2], [3, 9, 1.2, 3.2], [5, 9, 1.2, 3.2], [-1.5, 3.5, 1.8, 5.4], [7.5, 3.5, 1.8, 5.4]], mo = c._pcbConnMouth(mp);
  ok(String(mo) === '0,-1' && c._pcbConnMouth(mp.slice(0, 3)) === null && String(c._pcbConnMouth(mp.map(p => [p[1], p[0], p[3], p[2]]))) === '-1,0', '고정 패드가 있는 쪽이 앞 ' + mo);
  const pm = c._pcbConnPlace({ x: 3, y: 6, w: 10.8, d: 9.8, padsOnly: true, mouth: mo }, { kind: 'wafer', pins: 3, rows: 1, right: true, pitch: 2 }, [-50, -60, 60, 10]); ok(String(pm.dir) === '0,-1', '3D 방향도 그쪽');
  // 거버와 같이 온 ODB++ 부품 좌표 — 실크 번호가 떨어져 있어도 정확한 자리(SOT-223 한 개 + 칩 셋, 인치)
  const I = v => (v / 25.4).toFixed(6), cmp = (r, x, y, rot, pins) => 'CMP 1 ' + [I(x), I(y), rot, 'N', r, 'VAL-' + r].join(' ') + ' ;0=1\nPRP Value \'\'\n' + pins.map((p, i) => 'TOP ' + i + ' ' + I(p[0]) + ' ' + I(p[1]) + ' ' + rot + ' N 0 0 ' + (i + 1)).join('\n') + '\n#\n';
  const sot = [[30, 22], [30, 24.3], [30, 26.6], [36, 24.3]], chips = [[10, 10], [14, 10], [18, 10]];
  const gbr = gerber(sot.map((p, i) => ({ pad: [p[0], p[1], 2.2, i === 3 ? 3.5 : 1.2] })).concat(...chips.map(p => [{ pad: [p[0] - 0.8, p[1], 0.8, 0.9] }, { pad: [p[0] + 0.8, p[1], 0.8, 0.9] }])));
  const odb = 'UNITS=INCH\n@0 .comp_height\n' + cmp('U1', 33, 24.3, 90, sot) + chips.map((p, i) => cmp('C' + (i + 1), p[0], p[1], 0, [[p[0] - 0.8, p[1]], [p[0] + 0.8, p[1]]])).join('');
  ok(c._pcbIsOdb(odb) && !c._pcbIsOdb(gbr) && !c._pcbIsOdb('CMP 1 2 3'), 'ODB++ 부품 파일 알아보기');
  const od = c._pcbParseOdb(odb, 'ODB/odb/steps/pcb/layers/comp_+_top/components'); ok(od.n === 4 && od.side === 'top' && od.parts.U1.ori === 270 && Math.abs(od.parts.U1.x - 33) < 0.001, '인치 → mm · 회전은 시계 방향 → 반대로 ' + od.parts.U1.ori);
  let lay = null; const keepP = c._pcbGerberParts; c._pcbGerberParts = (l, s, o) => { lay = l; return keepP(l, s, o); }; const enc = new TextEncoder();
  const r3 = await c._pcbSheetToDxfLike([{ name: 'a.gtl', u8: enc.encode(gbr) }, { name: 'components', u8: enc.encode(odb) }]), pa = r3.pcb.parts; c._pcbGerberParts = keepP;
  ok(r3.pcb.partsSrc.src === 'odb' && pa.U1.padList.length === 4 && pa.C2.padList.length === 2 && pa.U1.side === 'top', '핀마다 거버 패드를 찾음(방열판 포함) · 면은 패드가 맞는 쪽');
  const far = c._pcbGerberParts(lay, [], [c._pcbParseOdb(odb.replace(/TOP (\d+) ([\d.]+)/g, (m, a, x) => 'TOP ' + a + ' ' + (+x + 3)), '')]); ok(!far || far.src !== 'odb', '다른 보드의 ODB 좌표는 쓰지 않음');
  console.log(pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' OK'));
  process.exit(fail ? 1 : 0);
})();
