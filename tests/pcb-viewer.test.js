// 🔌 js/115 파서 숫자 검사 — `node tests/pcb-viewer.test.js`. 진짜 js/115·js/97 소스를 그대로 읽어 돌린다(가짜는 DOM 몇 개뿐).
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const noop = function () {};
const doc = { addEventListener: noop, getElementById: () => null, querySelectorAll: () => [], createElement: () => ({ style: {} }), head: { appendChild: noop }, body: { appendChild: noop } };
const ctx = { console, setTimeout: noop, requestAnimationFrame: noop, localStorage: { getItem: () => null, setItem: noop }, document: doc, TextDecoder };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['js/97-dxf-view.js', 'js/115-pcb-viewer.js', 'tests/pcb-viewer-fixtures.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);
const F = ctx.PCB_FIX;

// 거버 — 윗면 동박
const top = ctx._pcbParseGerber(F['board-F_Cu.gbr']);
ok(top.fn === 'Copper,L1,Top', 'X2 FileFunction 읽음');
const paths = top.prims.filter(p => p.t === 'path'), flashes = top.prims.filter(p => p.t === 'flash'), fills = top.prims.filter(p => p.t === 'fill');
ok(paths.length === 1, '선 한 줄로 묶임 (' + paths.length + ')');
const pp = paths[0].pts;
ok(near(pp[0][0], 0) && near(pp[1][0], 20) && near(pp[2][1], 10), '좌표 3.5 형식(앞 0 생략) → mm');
const end = pp[pp.length - 1];
ok(near(end[0], 10, 1e-6) && near(end[1], 20, 1e-6), 'G03 원호 끝점 (10,20)');
const mid = pp[2 + Math.floor((pp.length - 3) / 2)];
ok(near(Math.hypot(mid[0] - 10, mid[1] - 10), 10, 1e-6), '원호 위 점은 중심(10,10)에서 반지름 10');
ok(near(paths[0].w, 0.25), '선 굵기 = 원 조리개 지름');
ok(flashes.length === 4, '플래시 4개 (' + flashes.length + ')');
ok(flashes[0].a.t === 'R' && near(flashes[0].a.p[0], 1.5), '사각 조리개 1.5×1.0');
ok(flashes[1].a.t === 'M' && flashes[1].a._sh && flashes[1].a._sh.length === 1, '매크로(21 중심 사각) 모양 하나');
const ms = flashes[1].a._sh[0].pts, mx = ms.map(q => q[0]);
ok(near(Math.max(...mx) - Math.min(...mx), 2), '매크로 $1=2 → 폭 2mm');
ok(flashes[2].a.t === 'O', '타원 조리개');
ok(flashes[3].clear === true, 'LPC 뒤 플래시는 지우기');
ok(fills.length === 1 && fills[0].pts.length >= 5, '영역(G36/G37) 하나');
ok(near(top.bbox[0], -0.125) && near(top.bbox[2], 35), 'bbox 가로 (' + top.bbox + ')');

// 인치 2.4
const bot = ctx._pcbParseGerber(F['board.gbl']);
const bp = bot.prims[0].pts;
ok(near(bp[1][0], 25.4) && near(bp[1][1], 12.7), '인치 → mm (25.4, 12.7)');
ok(near(bot.prims[0].w, 0.254), '인치 조리개 지름 → mm');

// 드릴
const dr = ctx._pcbParseDrill(F['board.drl']);
ok(dr.prims.length === 4, '드릴 구멍 3 + 슬롯 1 (' + dr.prims.length + ')');
ok(near(dr.prims[0].a.p[0], 0.8) && near(dr.prims[2].a.p[0], 3), '공구 지름 T1 0.8 / T2 3.0');
ok(dr.prims[3].t === 'path' && near(dr.prims[3].pts[1][0], 10), 'G85 슬롯 끝 X10');
const dr2 = ctx._pcbParseDrill(['M48', 'INCH,LZ', 'T1C0.0320', '%', 'T1', 'X010000Y005000', 'M30'].join('\n'));
ok(near(dr2.prims[0].x, 25.4) && near(dr2.prims[0].y, 12.7), 'Excellon INCH,LZ 2.4 → mm');

// PADS
const pads = ctx._pcbParsePads(F['board.asc']);
const keys = pads.layers.map(l => l.key);
ok(keys.indexOf('board') >= 0 && keys.indexOf('l1') >= 0 && keys.indexOf('via') >= 0 && keys.indexOf('rft') >= 0 && keys.indexOf('text') >= 0, 'PADS 레이어: ' + keys.join(','));
const brd = pads.layers.find(l => l.key === 'board').prims[0];
ok(brd.pts.length === 5 && near(brd.pts[1][0], 2000 * 0.0254), '보드 외곽 닫힘·MILS→mm');
ok(pads.layers.find(l => l.key === 'rft').prims.filter(p => p.t === 'text').map(p => p.txt).join() === 'U1,R1', '부품 이름 U1,R1');
ok(pads.layers.find(l => l.key === 'l1').prims.length === 2, '레이어1 배선 두 구간(비아에서 나뉨)');
ok(pads.layers.find(l => l.key === 'text').prims[0].txt === 'KORTEK TEST', 'TEXT 글자');
let threw = false; try { ctx._pcbParsePads('hello'); } catch (e) { threw = true; } ok(threw, 'PADS 아닌 글은 오류');
threw = false; try { ctx._pcbParseGerber('just text'); } catch (e) { threw = true; } ok(threw, '거버 아닌 글은 오류');

// PADS 부품(데칼)·패드·핀→넷
const pu1 = pads.parts.U1, pr1 = pads.parts.R1;
ok(pu1 && pu1.decal === 'SOIC8' && pr1 && pr1.decal === 'R0603', '부품 → 데칼 (@ 형식)');
ok(near(pu1.pins['1'].x, 450 * 0.0254) && near(pu1.pins['1'].y, 500 * 0.0254), 'U1 핀1 자리 (450,500 mil)');
ok(near(pr1.pins['2'].x, 1500 * 0.0254, 1e-6) && near(pr1.pins['2'].y, 530 * 0.0254, 1e-6), 'R1 90° 돌린 핀2 자리 (1500,530 mil)');
ok(pu1.pins['1'].net === 'NET1' && pr1.pins['2'].net === 'NET1', '핀 → 넷 (ROUTE 핀쌍)');
ok(near(pr1.pins['2'].b[0], 38.1, 1e-6) && near(pr1.pins['2'].b[2], 20 * 0.0254, 1e-6), '핀마다 패드 크기 b=[가운데, 폭, 깊이](3D 자동 맞춤 js/131)');
const pdt = pads.layers.find(l => l.key === 'pdt');
ok(pdt && pdt.prims.length === 4 && pdt.prims.some(p => p.t === 'fill' && p.ref === 'R1'), '패드 4개(R1 은 사각 S)');
ok(pads.layers.find(l => l.key === 'l1').prims.every(p => p.net === 'NET1'), '배선에 넷 이름');

// 사내 PADS 드릴(머리 없음)
const nc = ctx._pcbParseDrill(F['nc.drl']);
ok(nc.unit === 'in', '머리 없는 드릴 → 공구 지름으로 인치');
ok(near(nc.prims[0].x, 25.4) && near(nc.prims[0].y, 12.7), 'LZ 2.4: X010000 = 1.0 in');
ok(near(nc.prims[1].x, 50.8) && near(nc.prims[1].y, 12.7), 'LZ: 뒤 0 생략 X02 = 2.0 in');
ok(near(nc.prims[0].a.p[0], 0.25, 1e-3) && near(nc.prims[2].a.p[0], 0.9, 1e-3), '공구 T1 .00984in = 0.25mm');

// Pick & Place · 넷리스트
const pnp = ctx._pcbParsePnp(F['Pick Place for TEST.csv']);
ok(near(pnp.parts.R1.x, 5, 1e-4) && near(pnp.parts.R1.y, 5, 1e-4) && pnp.parts.R1.ori === 90, 'Pick Place mil → mm (R1 5,5)');
ok(pnp.parts.U1.side === 'bottom' && pnp.parts.U1.foot === 'SO8', 'Pick Place 면·풋프린트');
const nl = ctx._pcbParseNetlist(F['TEST.NET']);
ok(nl.nets.GND.pins.join() === 'R1.2,U1.4' && nl.comps.U1.val === 'MCU', 'Protel 넷리스트 핀·부품');

// 거버 동박 연결(근사) — 같은 층에서 이어진 것끼리, 드릴이 층을 잇는다
const L1 = { copper: true, kind: 'tcu', prims: [
    { t: 'path', pts: [[0, 0], [10, 0]], w: 0.3 }, { t: 'flash', x: 10, y: 0, a: { t: 'C', p: [1] } },
    { t: 'path', pts: [[20, 0], [30, 0]], w: 0.3 } ] };
const L2 = { copper: true, kind: 'bcu', prims: [ { t: 'path', pts: [[10, 0], [10, 10]], w: 0.3 }, { t: 'path', pts: [[30, 0], [30, 5]], w: 0.3 } ] };
const LD = { kind: 'drill', prims: [ { t: 'flash', x: 10, y: 0, a: { t: 'C', p: [0.4] }, hole: true } ] };
ctx._pcbConnectivity([L1, L2, LD]);
ok(L1.prims[0].net === L1.prims[1].net, '선 끝 패드 = 같은 동박');
ok(L1.prims[0].net !== L1.prims[2].net, '떨어진 선은 다른 동박');
ok(L2.prims[0].net === L1.prims[0].net && LD.prims[0].net === L1.prims[0].net, '도금 구멍이 윗면·아랫면을 잇는다');
ok(L2.prims[1].net !== L1.prims[2].net, '구멍 없는 층끼리는 안 이어짐');

// js/94 용 결과(js/97 DXF 와 같은 모양) + 고르기
(async () => {
    // 옛 사내 PADS 거버 이름(날짜 꼬리) — art01 윗면 · 가장 큰 번호 아랫면 · sst/ssb 실크 · sm 마스크 · dd 드릴 도면 · adt 조립도
    const gb = F['board-F_Cu.gbr'].replace(/%TF[^%]*%/g, '');
    const old = await ctx._pcbSheetToDxfLike(['art01.pho', 'art02.pho', 'art04.pho', 'sst0126.pho', 'ssb0229.pho', 'sm0228.pho', 'dd0124.pho', 'adt27.pho'].map(n => ({ name: n, u8: Buffer.from(gb) })));
    const nm = old.layers.map(l => l.name).join(' | ');
    // 외곽 없는 옛 PADS 거버 → 외곽 추정 · 드릴 원점 맞춤 · 마스크 면 · 실물 보기 자료
    const op = await ctx._pcbSheetToDxfLike(['art02.pho', 'sm0228.pho', 'drl01.drl'].map(n => ({ name: n, u8: Buffer.from(F[n]) })));
    const on = op.layers.map(l => l.name).join(' | ');
    ok(/외곽\(추정\) · art02\.pho, sm0228\.pho/.test(on), '판 테두리 → 외곽(추정) (' + on + ')');
    const ost = op.pcb.stack || [], odr = ost.find(s => s.type === 'drill'), oo = ost.find(s => s.type === 'outline');
    ok(oo && /X10000000Y20000000D02/.test(oo.gerber), '실물 보기에 외곽 거버를 넘김');
    ok(odr && /X15\.0000Y25\.0000/.test(odr.gerber) && /X35\.0000Y25\.0000/.test(odr.gerber) && /\(판 모서리 원점/.test(on), '드릴을 판 모서리(10,20)만큼 옮김 — 패드 자리');
    ok(/아랫면 솔더마스크 · sm0228\.pho/.test(on) && (ost.find(s => s.filename === 'sm0228.pho') || {}).side === 'bottom', '면 없는 마스크는 동박 면(아랫면)');
    const inch = (n) => F[n].replace('%MOMM*%', '%MOIN*%').replace('C,0.1*', 'C,0.004*').replace('C,1.5*', 'C,0.06*');
    const oi = await ctx._pcbSheetToDxfLike([{ name: 'art02.pho', u8: Buffer.from(inch('art02.pho')) }, { name: 'sm0228.pho', u8: Buffer.from(inch('sm0228.pho')) }, { name: 'drl01.drl', u8: Buffer.from(F['drl01.drl']) }]);
    const ois = oi.pcb.stack || [];
    ok(/%MOIN\*%/.test((ois.find(s => s.type === 'outline') || {}).gerber || '') && /^M48\nINCH/.test((ois.find(s => s.type === 'drill') || {}).gerber || ''), '인치 거버면 만든 외곽·드릴도 인치(tracespace 는 단위를 안 맞춘다)');
    // 옛 사내·업체 출력 이름(실측 NAS 1.GAME 12개 보드)
    const G0 = F['board-F_Cu.gbr'].replace(/%TF[^%]*%/g, '');
    const named = async (names) => { const o = await ctx._pcbSheetToDxfLike(names.map(n => ({ name: n, u8: Buffer.from(G0) }))); return o.layers.map(l => l.name).join(' | '); };
    const kn = await named(['KEYCO.GBR', 'KEYSO.GBR', 'KEYSCC.GBR', 'KEYSMS.GBR', 'MAY07GND.GBR', 'KEYDR.GBR']);
    ok(/윗면 동박 · KEYCO/.test(kn) && /아랫면 동박 · KEYSO/.test(kn) && /윗면 실크 · KEYSCC/.test(kn) && /아랫면 솔더마스크 · KEYSMS/.test(kn) && /안쪽 동박 · MAY07GND/.test(kn) && /드릴 도면 · KEYDR/.test(kn), 'KEY 접미식 이름 (' + kn + ')');
    const nn = await named(['art001.pho', 'art002.pho', 'sm001021.pho', 'sm002028.pho', 'smd001023.pho', 'dd001024.pho']);
    ok(/윗면 솔더마스크 · sm001021/.test(nn) && /아랫면 솔더마스크 · sm002028/.test(nn) && /윗면 페이스트 · smd001023/.test(nn) && /드릴 도면 · dd001024/.test(nn), 'PADS 번호식 마스크·페이스트 면 (' + nn + ')');
    const fn = await named(['02inn.gbr', 'x_rout.gbr', 'metal-t.pho', 'top.gbr']);
    ok(/안쪽 동박 · 02inn/.test(fn) && /외곽 · x_rout/.test(fn) && /윗면 페이스트 · metal-t/.test(fn), '업체 출력 inn·rout·metal (' + fn + ')');
    const fewFl = G0.replace(/D03\*/g, 'D02*');   // 플래시 없는 cs/ss = 실크, 많으면 동박
    const csS = await ctx._pcbSheetToDxfLike([{ name: 'CS.GBR', u8: Buffer.from(fewFl) }, { name: 'CP.GBR', u8: Buffer.from(G0) }, { name: 'CM.GBR', u8: Buffer.from(G0) }, { name: 'SM.GBR', u8: Buffer.from(G0) }]);
    const cn = csS.layers.map(l => l.name).join(' | ');
    ok(/윗면 실크 · CS/.test(cn) && /윗면 동박 · CP/.test(cn) && /윗면 솔더마스크 · CM/.test(cn) && /아랫면 솔더마스크 · SM/.test(cn), 'CAM350 두 글자(CS 실크·CP 동박·SM 은 CM 이 있으면 아랫면) (' + cn + ')');
    const many = 'G04*\n%FSLAX33Y33*%\n%MOMM*%\n%ADD10C,1*%\nD10*\n' + Array.from({ length: 25 }, (_, i) => 'X' + (i * 2000) + 'Y0D03*').join('\n') + '\nM02*';
    const fp = await ctx._pcbSheetToDxfLike([{ name: 'cs.gbr', u8: Buffer.from(many) }, { name: 'cs-cov.gbr', u8: Buffer.from(G0) }]);
    ok(/윗면 동박 · cs\.gbr/.test(fp.layers.map(l => l.name).join()) && /윗면 솔더마스크 · cs-cov/.test(fp.layers.map(l => l.name).join()), 'FPCB: 패드 많은 cs = 동박, cs-cov = 마스크');
    // 패드 투표로 드릴 원점 맞춤(판 모서리 원점이 아닐 때)
    const padG = 'G04*\n%FSLAX33Y33*%\n%MOMM*%\n%ADD10C,1.5*%\n%ADD11C,0.1*%\nD11*\nX0Y0D02*\nX100000Y0D01*\nX100000Y50000D01*\nX0Y50000D01*\nX0Y0D01*\nD10*\n' + [[10, 10], [20, 10], [30, 25], [70, 40], [80, 12], [55, 33]].map(q => 'X' + q[0] * 1000 + 'Y' + q[1] * 1000 + 'D03*').join('\n') + '\nM02*';
    const offDr = 'M48\nMETRIC\nT1C0.8\n%\nT1\n' + [[10, 10], [20, 10], [30, 25], [70, 40], [80, 12], [55, 33]].map(q => 'X' + (q[0] + 37.5).toFixed(3) + 'Y' + (q[1] - 21.25).toFixed(3)).join('\n') + '\nM30';
    const va = await ctx._pcbSheetToDxfLike([{ name: 'art01.pho', u8: Buffer.from(padG) }, { name: 'nc.drl', u8: Buffer.from(offDr) }]);
    const vh = va.pcb.hits.filter(h => h.p.hole);
    ok(/패드에 맞춰 옮김/.test(va.layers.map(l => l.name).join()) && vh.length === 6 && vh.every(h => [[10, 10], [20, 10], [30, 25], [70, 40], [80, 12], [55, 33]].some(q => Math.hypot(q[0] - h.p.x, q[1] - h.p.y) < 0.05)), '드릴이 다른 원점이면 패드 투표로 옮김');
    // 외곽 추정 = 동박을 거의 다 감싸는 가장 작은 닫힌 선(작은 사각형·큰 패널 틀이 아니라)
    const ring = (x0, y0, x1, y1) => 'X' + x0 * 1000 + 'Y' + y0 * 1000 + 'D02*\nX' + x1 * 1000 + 'Y' + y0 * 1000 + 'D01*\nX' + x1 * 1000 + 'Y' + y1 * 1000 + 'D01*\nX' + x0 * 1000 + 'Y' + y1 * 1000 + 'D01*\nX' + x0 * 1000 + 'Y' + y0 * 1000 + 'D01*';
    const og = 'G04*\n%FSLAX33Y33*%\n%MOMM*%\n%ADD11C,0.1*%\n%ADD10C,1*%\nD11*\n' + ring(0, 0, 200, 150) + '\n' + ring(20, 20, 120, 70) + '\n' + ring(30, 30, 34, 34) + '\nD10*\n' + Array.from({ length: 30 }, (_, i) => 'X' + (25000 + i * 3000) + 'Y' + (25000 + (i % 7) * 6000) + 'D03*').join('\n') + '\nM02*';
    const oo2 = await ctx._pcbSheetToDxfLike([{ name: 'art01.pho', u8: Buffer.from(og) }]);
    ok(oo2.pcb.board && Math.abs(oo2.pcb.board[0] - 20) < 0.2 && Math.abs(oo2.pcb.board[2] - 120) < 0.2, '외곽 추정 = 동박을 감싸는 가장 작은 선(100×50) — ' + JSON.stringify(oo2.pcb.board));
    // 그림(비트맵) 연결 = 선 연결과 같은 묶음
    const mkL = () => [{ copper: true, kind: 'tcu', prims: [{ t: 'path', pts: [[0, 0], [10, 0]], w: 0.3 }, { t: 'flash', x: 10, y: 0, a: { t: 'C', p: [1] } }, { t: 'path', pts: [[20, 0], [30, 0]], w: 0.3 }, { t: 'fill', pts: [[40, -2], [50, -2], [50, 2], [40, 2], [40, -2]] }, { t: 'path', pts: [[30, 0], [41, 0]], w: 0.2 }], bbox: [0, -2, 50, 2] },
        { copper: true, kind: 'bcu', prims: [{ t: 'path', pts: [[10, 0], [10, 10]], w: 0.3 }], bbox: [9.8, -0.2, 10.2, 10.2] }, { kind: 'drill', prims: [{ t: 'flash', x: 10, y: 0, a: { t: 'C', p: [0.4] }, hole: true }] }];
    const sig = (ls) => { const P = ls[0].prims, Q = ls[1].prims; return [P[0].net === P[1].net, P[0].net !== P[2].net, P[2].net === P[3].net, P[3].net === P[4].net, Q[0].net === P[0].net].join(); };
    const v1 = mkL(); ctx._pcbConnectivity(v1); ctx.PCB_VIEWER.rasterFrom = 1; const v2 = mkL(); const rs = ctx._pcbConnectivity(v2); delete ctx.PCB_VIEWER.rasterFrom;
    ok(rs.raster && sig(v1) === 'true,true,true,true,true' && sig(v2) === sig(v1), '비트맵 연결 = 선 연결 (' + sig(v1) + ' / ' + sig(v2) + ')');
    // 옛 Altium 좌표 파일(빈칸 맞춤·'Mid X' 머리·TB 칸·값마다 mm) — 실측 IGT
    const oldPnp = ['Designator Footprint               Mid X         Mid Y         Ref X         Ref Y         Pad X         Pad Y TB      Rotation Comment', '',
        'C288       CAPC2012X12-2N        180.8mm        52.1mm       180.8mm        52.1mm       180.8mm      53.075mm  T        270.00 CAP', 'R100       RESC1005X04-2N        180.1mm          46mm       180.1mm          46mm     179.525mm          46mm  B        360.00 RES'].join('\r\n');
    const op2 = ctx._pcbParsePnp(oldPnp);
    ok(op2.parts.C288 && op2.parts.C288.x === 180.8 && op2.parts.C288.side === 'top' && op2.parts.R100.side === 'bottom' && op2.parts.R100.y === 46 && op2.parts.R100.foot === 'RESC1005X04-2N', '옛 Altium 좌표 파일 ' + JSON.stringify(op2.parts.R100));
    const g3 = await ctx._pcbSheetToDxfLike([{ name: 'board-F_Cu.gbr', u8: Buffer.from(F['board-F_Cu.gbr']) }, { name: 'board.gko', u8: Buffer.from(F['board.gko']) }, { name: 'Pick Place for X.txt', u8: Buffer.from(oldPnp) }]);
    ok(g3.pcb.parts && Object.keys(g3.pcb.parts).length === 2, '옛 좌표 파일이 묶음에 들어감');
    // 🧊 3D 모형 재료
    const m3p = ctx._pcb3dModel(await ctx._pcbSheetToDxfLike([{ name: 'board.asc', u8: Buffer.from(F['board.asc']) }]));
    const gcut = '%FSLAX46Y46*%\n%MOMM*%\n%ADD10C,0.100000*%\nD10*\n' + [[0, 0, 30, 20], [9, 9, 10.8, 11.4]].map(r => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]], [r[0], r[1]]].map((q, i) => 'X' + Math.round(q[0] * 1e6) + 'Y' + Math.round(q[1] * 1e6) + (i ? 'D01*' : 'D02*')).join('\n')).join('\n') + '\nM02*\n';
    const m3c = ctx._pcb3dModel(await ctx._pcbSheetToDxfLike([{ name: 'board-F_Cu.gbr', u8: Buffer.from(F['board-F_Cu.gbr']) }, { name: 'board.gko', u8: Buffer.from(gcut) }]));
    ok(m3c.cuts.length === 1 && Math.abs(m3c.cuts[0].x - 9.9) < 0.01 && Math.abs(m3c.cuts[0].y - 10.2) < 0.01 && Math.abs(m3c.cuts[0].d - 1.8) < 0.01, '외곽 안쪽의 네모 구멍(뒤집어 다는 LED 의 빛 구멍) ' + JSON.stringify(m3c.cuts));
    const u1 = m3p.parts.find(p => p.ref === 'U1'), r1 = m3p.parts.find(p => p.ref === 'R1');
    ok(m3p.outline.length === 4 && m3p.bbox[2] > 50 && u1 && Math.abs(u1.w - 5.334) < 0.01 && r1 && r1.side === 't', 'PADS 3D: 판 외곽 고리 + 데칼 크기 상자 ' + JSON.stringify(u1));
    const m3g = ctx._pcb3dModel(g3);
    ok(m3g.outline.length >= 4 && m3g.parts.find(p => p.ref === 'R100').side === 'b' && Math.abs(m3g.parts.find(p => p.ref === 'R100').w - 1) < 1e-9, '거버+좌표 3D: 아랫면 · 풋프린트 1005 = 1×0.5 mm');
    ok(ctx._pcb3dKindOf({ ref: 'C288', foot: 'CAPC2012' }, null).label === '커패시터' && ctx._pcb3dKindOf({ ref: 'J3', foot: '' }, null).label === '커넥터' && ctx._pcb3dKindOf({ ref: 'X9', foot: '' }, { desc: 'ALUMINUM ELEC CAP 470uF', grp: '' }).h === 10, '높이 규칙: 풋프린트·부품 번호·BOM 내역');
    // 실제 PADS VX 파일 모양(실측 3장): 데칼마다 단위(M = mm, I = mil)·소수점·핀 이름, 아랫면 회전, 원호, BOARD 보다 작은 진짜 판
    const vx = ['!PADS-POWERPCB-V10.0-METRIC! DESIGN DATABASE ASCII FILE 1.0', '*LINES*      LINES ITEMS', 'DRW1 BOARD 0 0 1 0', 'CLOSED 5 0.2 0 0', '-50 -50', '200 -50', '200 200', '-50 200', '-50 -50',
        'DRW2 LINES 0 0 1 0', 'CLOSED 6 0.2 0 7', '0 2', '0 48 1800 -900 0 46 4 50', '2 50', '100 50', '100 0', '0 2', '*PARTDECAL*  ITEMS',
        'C1608 M 406.4 406.4 1 2 1 0 0', 'CLOSED 5 0.127 0 0', '-1.5 0.7', '1.5 0.7', '1.5 -0.7', '-1.5 -0.7', '-1.5 0.7', 'T-0.7874 0 -0.7874 0 1', 'T0.7874 0 0.7874 0 2', 'PAD 0 1', '-2 1.0 S',
        'BGA I 0 0 0 1 1 0 0', 'T100 0 100 0 A7', 'PAD 0 1', '-2 20 R', '*PARTTYPE*   ITEMS', 'CAP C1608 UND  0   0   0     0 Y', '*PART*       ITEMS',
        'C1 CAP 20 20 90.000 U N 0 -1 0 -1 2', 'C2 CAP 40 20 90.000 U M 0 -1 0 -1 2', 'U1 BGA 60 20 0 U N 0 -1 0 -1 2', 'C3 CAP 80 20 0 U N 0 -1 0 -1 2', 'C4 CAP 80 30 0 U N 0 -1 0 -1 2', 'C5 CAP 80 40 0 U N 0 -1 0 -1 2',
        '*ROUTE*', '*SIGNAL* N1 0 0', 'U1.A7 C1.1', '*END*'].join('\r\n');
    const vp = ctx._pcbParsePads(vx), near = (p, x, y) => Math.hypot(p.x - x, p.y - y) < 0.01;
    ok(vp.partsNoDecal === 0 && near(vp.parts.C1.pins['1'], 20, 19.2126), 'PADS mm 데칼(소수점) ' + JSON.stringify(vp.parts.C1.pins['1']));
    ok(near(vp.parts.C2.pins['1'], 40, 20.7874 - 1.5748 * 1) || near(vp.parts.C2.pins['1'], 40, 19.2126), '아랫면 90° = 뒤집고 반대로 돌림(1번이 바뀌지 않음) ' + JSON.stringify(vp.parts.C2.pins['1']));
    ok(near(vp.parts.U1.pins.A7, 62.54, 20) && vp.parts.U1.pins.A7.net === 'N1', 'mil 데칼이 mm 파일에 섞임 + 핀 이름 A7 → 넷');
    ok(vp.layers.find(l => l.key === 'd7').prims[0].pts.length > 8, '원호 모서리를 잘게 그림');
    const vm3 = ctx._pcb3dModel(await ctx._pcbSheetToDxfLike([{ name: 'v.asc', u8: Buffer.from(vx) }]));
    ok(Math.abs(vm3.bbox[2] - vm3.bbox[0] - 100) < 0.5, 'BOARD(250×250 틀) 대신 부품을 감싸는 100×50 선이 판 ' + JSON.stringify(vm3.bbox));
    ok(ctx._pcb3dKindOf({ ref: 'M12', pins: 1 }, null).h < 0.1, '핀 하나 = 시험점·구멍(납작하게)');
    // 동박 면(POUR) — 채워진 모양·빈 곳·열 분리 선·안 채운 면, 원호 배선(CW 줄 = 원 중심)
    const pv = ctx._pcbParsePads(['!PADS-POWERPCB-V10.0-METRIC! X', '*ROUTE*', '*SIGNAL* USB 0 0', 'A.1 B.1', '0 -20 1 0.2 1280', '10 -20 1 0.2 256', '10 -25 1 0.2 5632 CW', '15 -25 1 0.2 256', '15 -40 65 0.2 768', '',
        '*POUR*       POUR ITEMS', 'P1 POUROUT 0 0 1 32 P1 GND', 'POLY 5 0 0.2 1', '0 0', '50 0', '50 30', '0 30', '0 0', '', 'H1 HATOUT 0 0 1 0 P1', 'POLY 6 1 0.2 1', '0 0', '50 0', '50 25', '45 25 0 900', '45 30', '0 30', '0 0', '',
        'V1 VOIDOUT 0 0 1 128 H1', 'CIRCLE 2 0 0.2 1', '8 10', '12 10', '', 'T1 PADTHERM 10 10 2 0 P1 0 0', 'SEG 2 0 0.3 1', '0 1', '0 3', 'SEG 2 0 0 1', '0 0', '0 0', '', 'P2 POUROUT 0 0 1 32 P2 V5', 'POLY 5 0 0.2 2', '0 0', '9 0', '9 9', '0 9', '0 0', '', '*END*'].join('\n'));
    const pl1 = pv.layers.find(l => l.key === 'p1').prims, pf = pl1.find(p => p.pour);
    ok(pf && pf.net === 'GND' && pf.holes.length === 1 && pf.pts.some(q => Math.hypot(q[0] - 45, q[1] - 25) < 5.01 && q[0] > 46 && q[1] > 26), '동박 면: 넷 · 빈 곳 1 · 둥근 모서리');
    ok(pl1.filter(p => !p.pour).length === 1 && pl1.find(p => !p.pour).w === 0.3, '열 분리 선은 폭 있는 것만');
    ok(pv.layers.find(l => l.key === 'p2').prims.length === 1 && !pv.layers.find(l => l.key === 'p2').prims[0].pour && Object.keys(pv.skipped).some(k => /채우지 않고/.test(k)), '안 채운 면 = 범위 선 + 알림');
    const tr = pv.layers.find(l => l.key === 'l1').prims.flatMap(p => p.pts);
    ok(!tr.some(q => Math.hypot(q[0] - 10, q[1] + 25) < 1) && tr.some(q => Math.hypot(q[0] - 13.5, q[1] + 21.5) < 0.8), '원호 배선: 중심을 지나지 않고 둥글게');
    const ps = await ctx._pcbSheetToDxfLike([{ name: 'p.asc', u8: Buffer.from(F['board.asc'].replace(/\*END\*[^]*$/, '') + '\n*POUR*\nP1 POUROUT 0 0 1 32 P1 GND\nPOLY 5 0 10 1\n0 0\n2000 0\n2000 1000\n0 1000\n0 0\nH1 HATOUT 0 0 1 0 P1\nPOLY 5 0 10 1\n0 0\n2000 0\n2000 1000\n0 1000\n0 0\n*END*') }]);
    ok(ps.layers[0].role === 'pour' && !ps.layers[0].off && /data-pour="1"/.test(ps.svg), '면은 맨 아래 레이어 · 윗면은 기본 켬');
    const pk = ctx._pcbPick(ps.pcb, 12.7, 12.7, 0.5), pk2 = ctx._pcbPick(ps.pcb, 45, 3, 0.5);
    ok(pk && pk.ref === 'U1' || pk && pk.net !== 'GND' || pk && pk.pin, '면 위의 패드·부품이 먼저 골라진다 ' + JSON.stringify(pk)); ok(pk2 && pk2.net === 'GND', '빈 자리의 면을 누르면 그 넷 ' + JSON.stringify(pk2));
    const nx = await ctx._pcbSheetToDxfLike(['board-F_Cu.gbr', 'board.gbl', 'board.gko', 'board.drl'].map(n => ({ name: n, u8: Buffer.from(F[n]) })));
    ok(!nx.layers.some(l => /추정|원점/.test(l.name)), '외곽 있는 거버는 그대로(추정·옮김 없음)');
    // 다른 CAD 이름 규칙(tracespace whats-that-gerber 표, MIT) — LAYER_KINDS 가 못 가린 것만
    const cad = { 'board.stc': '윗면 솔더마스크', 'board.plc': '윗면 실크', 'board.sol': '아랫면 동박', 'board.ly2': '안쪽 동박', 'board.dim': '외곽',
        'board.smb': '아랫면 솔더마스크', 'board.sst': '윗면 실크', 'board.spt': '윗면 페이스트', 'board.in3': '안쪽 동박',
        'proj_copper_bottom.gbr': '아랫면 동박', 'proj_soldermask_top.gbr': '윗면 솔더마스크', 'proj.topsilk.gbr': '윗면 실크', 'board.bottompaste.gbr': '아랫면 페이스트',
        'proj.boardoutline.ger': '외곽', 'proj-Mechanical 1.gbr': '외곽', 'board.GTL': '윗면 동박', 'board.GKO': '외곽' };
    const cr = await ctx._pcbSheetToDxfLike(Object.keys(cad).map(n => ({ name: n, u8: Buffer.from(gb) })));
    const bad = Object.keys(cad).filter(n => !cr.layers.some(l => l.name === cad[n] + ' · ' + n));
    ok(!bad.length, '다른 CAD 거버 이름 ' + Object.keys(cad).length + '종 분류' + (bad.length ? ' — 틀림: ' + bad.map(n => n + '→' + (cr.layers.find(l => l.name.endsWith(' · ' + n)) || {}).name).join(', ') : ''));
    ok(/윗면 동박 · art01/.test(nm) && /아랫면 동박 · art04/.test(nm) && /안쪽 동박 · art02/.test(nm), '옛 PADS art 번호 → 윗면·안쪽·아랫면 (' + nm + ')');
    ok(/윗면 실크 · sst0126/.test(nm) && /아랫면 실크 · ssb0229/.test(nm) && /솔더마스크 · sm0228/.test(nm) && /드릴 도면 · dd0124/.test(nm) && /조립도 · adt27/.test(nm), '옛 PADS 실크·마스크·드릴 도면·조립도');
    const res = await ctx._pcbSheetToDxfLike([{ name: 'board.asc', u8: Buffer.from(F['board.asc']) }]);
    ok(/<svg/.test(res.svg) && /data-l="0"/.test(res.svg) && /data-n="NET1"/.test(res.svg) && /data-r="U1"/.test(res.svg), 'SVG: 레이어 묶음·넷·부품 표시');
    ok(res.geo && res.geo.units === 'mm' && res.snap.length > 10 && res.layers.length >= 5 && res.texts.some(t => t.t === 'U1'), '치수·찾기용 snap·layers·texts');
    ok(!/NaN/.test(res.svg), 'SVG 에 NaN 없음');
    const pin = ctx._pcbPick(res.pcb, 450 * 0.0254, 500 * 0.0254, 0.2, {});
    ok(pin && pin.net === 'NET1' && pin.ref === 'U1' && pin.pin === '1', '패드 누르기 → 넷·부품·핀');
    const body = ctx._pcbPick(res.pcb, 500 * 0.0254, 597 * 0.0254, 0.2, {});
    ok(body && body.ref === 'U1' && !body.net, '외형 누르기 → 부품');
    ok(/data-n="NET1"/.test(ctx._pcbHlCss({ net: 'NET1', refs: [] })) && /data-r="R1"/.test(ctx._pcbHlCss({ net: '', refs: ['R1'] })), '하이라이트 CSS');
    const g = await ctx._pcbSheetToDxfLike(['board-F_Cu.gbr', 'board.gbl', 'board.gko', 'board.drl', 'Pick Place for TEST.csv', 'TEST.NET'].map(n => ({ name: n, u8: Buffer.from(F[n]) })));
    ok(g.layers.length === 6 && g.pcb.parts && g.pcb.parts.R1 && g.pcb.nets.GND, '거버 묶음 + 좌표 파일 + 넷리스트 (' + g.layers.map(l => l.name).join(' | ') + ')');
    ok(g.pcb.parts.R1.pins['2'].net === 'GND', '좌표 부품에 넷리스트 핀');
    let thr = ''; try { await ctx._pcbSheetToDxfLike([{ name: 'x.pcb', u8: ctx.PCB_FIX_BIN() }]); } catch (e) { thr = e.message; }
    ok(/연결 프로그램|Native/.test(thr), '이진 원본은 이유와 함께 오류');
    // 🔗 거버 동박 묶기 — 지우기(LPC)·음화 면·비스듬한 패드 (2026-12-16, 실제 보드의 ODB 넷리스트 66개와 맞춘 규칙)
{
    const H = ['%FSLAX33Y33*%', '%MOMM*%', '%ADD10C,0.3*%', '%ADD11C,1*%', '%ADD12R,4X0.6*%', '%ADD13C,2*%'], xy = (x, y, d) => `X${x * 1000}Y${y * 1000}D0${d}*`, box = (a, b, c, e) => ['G36*', xy(a, b, 2), 'G01' + xy(c, b, 1), xy(c, e, 1), xy(a, e, 1), xy(a, b, 1), 'G37*'];
    const P = (neg, ...b) => { const r = ctx._pcbParseGerber([...H, ...(neg ? ['%TF.FilePolarity,Negative*%'] : []), '%LPD*%', ...b, 'M02*'].join('\n')); return { prims: r.prims, bbox: r.bbox, copper: true, neg: r.neg }; };
    // 윗면: 면(0..40) − 틈(9..31 × 9..15) 안에 배선 A(10,12)→(30,12) · 면에 닿은 구멍 (5,30) / 안쪽: 음화 면 — A 구멍(20,12) 둘레는 비우고 (5,30) 은 그대로 / 아랫면: 배선 G(5,30)→(20,30), A(20,12)→(30,12)
    const top = P(false, ...box(0, 0, 40, 40), '%LPC*%', ...box(9, 9, 31, 15), '%LPD*%', 'D10*', xy(10, 12, 2), 'G01' + xy(30, 12, 1), 'D12*', xy(20, 12, 3));
    const inn = P(true, 'D10*', xy(0, 0, 2), 'G01' + xy(40, 0, 1), xy(40, 40, 1), xy(0, 40, 1), xy(0, 0, 1), 'D13*', xy(20, 12, 3));
    const bot = P(false, 'D10*', xy(5, 30, 2), 'G01' + xy(20, 30, 1), 'D11*', xy(35, 35, 3), 'D10*', xy(20, 12, 2), 'G01' + xy(30, 12, 1));
    const hole = (x, y) => ({ t: 'flash', x, y, a: { t: 'C', p: [0.4] }, hole: true }), dr = { kind: 'drill', prims: [hole(20, 12), hole(5, 30), hole(35, 35)] };
    ok(inn.neg === true && !top.neg, '음화(FilePolarity,Negative) 알아봄');
    const con = ctx._pcbConnectivity([top, inn, bot, dr]), pour = top.prims[0].net, A = top.prims[2].net;
    ok(con.raster && A && pour && A !== pour, '틈으로 나뉜 배선과 면은 다른 넷');
    ok(bot.prims[2].net === A && bot.prims[0].net === pour, '구멍으로 아랫면과 이어짐 · 음화 면의 빈 자리는 안 이어짐');
    ok(bot.prims[1].net === pour, '음화 면이 떨어진 두 구멍을 잇는다');
    ok(inn.plane && inn.plane.lab.indexOf(+pour.slice(1)) >= 0 && inn.plane.lab.indexOf(+A.slice(1)) < 0, '음화 면 그림(3D 용)에 그 넷');
    const info = { hits: [], clears: [] }; top.prims.forEach(p => p.clear ? info.clears.push({ p, li: 0, at: info.hits.length }) : info.hits.push({ p, li: 0, l: 'top' }));
    ok(ctx._pcbPick(info, 11, 14, 0.2) === null, '지운 자리는 안 골라짐'); ok(ctx._pcbPick(info, 35, 5, 0.2).net === pour && ctx._pcbPick(info, 11, 12, 0.2).net === A, '면·배선 고르기');
    ok(ctx._pcbPick({ hits: [{ p: Object.assign({}, top.prims[3], { net: 'pad' }), li: 0 }] }, 20, 13.2, 0.2) === null, '긴 네모 패드를 원으로 보지 않음');
}
console.log(pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' OK'));
    process.exit(fail ? 1 : 0);
})();
