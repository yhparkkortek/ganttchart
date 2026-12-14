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
ok(keys.indexOf('board') >= 0 && keys.indexOf('l1') >= 0 && keys.indexOf('via') >= 0 && keys.indexOf('parts') >= 0 && keys.indexOf('text') >= 0, 'PADS 레이어: ' + keys.join(','));
const brd = pads.layers.find(l => l.key === 'board').prims[0];
ok(brd.pts.length === 5 && near(brd.pts[1][0], 2000 * 0.0254), '보드 외곽 닫힘·MILS→mm');
ok(pads.layers.find(l => l.key === 'parts').prims.map(p => p.txt).join() === 'U1,R1', '부품 이름 U1,R1');
ok(pads.layers.find(l => l.key === 'l1').prims.length === 1, '레이어1 배선 한 구간');
ok(pads.layers.find(l => l.key === 'text').prims[0].txt === 'KORTEK TEST', 'TEXT 글자');
let threw = false; try { ctx._pcbParsePads('hello'); } catch (e) { threw = true; } ok(threw, 'PADS 아닌 글은 오류');
threw = false; try { ctx._pcbParseGerber('just text'); } catch (e) { threw = true; } ok(threw, '거버 아닌 글은 오류');

// SVG 만들기
const s = ctx._pcbBuildSvg([{ name: 'a', color: '#f00', prims: top.prims, bbox: top.bbox }]);
ok(/<svg/.test(s.svg) && /data-l="0"/.test(s.svg) && /class="pcbv-clear"/.test(s.svg) && s.w > 0, 'SVG: 레이어 묶음·지우기 표시');
ok(!/NaN/.test(s.svg), 'SVG 에 NaN 없음');

console.log(pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' OK'));
process.exit(fail ? 1 : 0);
