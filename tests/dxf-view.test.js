// node tests/dxf-view.test.js — js/97 DXF → SVG 판독기 (합성 DXF, 고객 도면은 저장소에 안 넣는다)
const fs = require('fs'), vm = require('vm');
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../js/97-dxf-view.js', 'utf8'), ctx);
const f = ctx.window._dxfToSvg;
let ok = 0, bad = 0;
const t = (name, c) => { if (c) ok++; else { bad++; console.log('FAIL', name); } };
const D = (...a) => a.join('\n');
const sec = (name, body) => D('0', 'SECTION', '2', name, body, '0', 'ENDSEC');
const ents = sec('ENTITIES', D(
  '0', 'LINE', '8', '0', '10', '0', '20', '0', '11', '100', '21', '0',
  '0', 'LWPOLYLINE', '8', '0', '90', '3', '70', '1', '10', '0', '20', '10', '10', '50', '20', '10', '10', '50', '20', '40',
  '0', 'CIRCLE', '8', '0', '62', '1', '10', '80', '20', '30', '40', '5',
  '0', 'ARC', '8', '0', '10', '20', '20', '20', '40', '5', '50', '0', '51', '90',
  '0', 'TEXT', '8', '0', '10', '5', '20', '45', '40', '3', '1', 'A<B&',
  '0', 'INSERT', '8', '0', '2', 'BLK', '10', '200', '20', '0', '41', '2', '42', '2', '50', '90',
  '0', 'POLYLINE', '8', '0', '70', '0', '0', 'VERTEX', '10', '0', '20', '60', '0', 'VERTEX', '10', '10', '20', '60', '0', 'SEQEND',
  '0', 'HATCH', '8', '0'));
const blocks = sec('BLOCKS', D('0', 'BLOCK', '2', 'BLK', '10', '0', '20', '0', '0', 'LINE', '10', '0', '20', '0', '11', '10', '21', '0', '0', 'ENDBLK'));
const r = f(D(blocks, ents, '0', 'EOF'));
t('svg', /^<svg[^>]+viewBox/.test(r.svg));
t('count', r.n === 7);   // line·lwpoly·circle·arc·블록 안 line·polyline 6 + text 1
t('closed', (r.svg.match(/Z"/g) || []).length === 2);
t('red circle', r.svg.includes('stroke="#e03131"'));
t('text escaped', r.svg.includes('A&lt;B&amp;'));
t('hatch skipped', r.skipped.HATCH === 1);
// 블록 회전 90°·배율 2 → (200,0)~(200,20) 세로선이 들어가야 범위가 x 200 까지
t('extent from insert', r.w > r.h * 2.5);
// 📏 치수 재기용 변환값·스냅 점 + 단위($INSUNITS 4 = mm)
t('geo', r.geo && r.geo.w > 0 && r.geo.units === '' && r.snap.length > 10 && r.snap.length % 2 === 0);
const ru = f(D(sec('HEADER', D('9', '$INSUNITS', '70', '4')), sec('ENTITIES', D('0', 'LINE', '10', '0', '20', '0', '11', '10', '21', '0', '0', 'LEADER', '10', '0', '20', '5', '10', '3', '20', '8')), '0', 'EOF'));
t('units mm', ru.geo.units === 'mm');
const rl = f(D(sec('TABLES', D('0', 'TABLE', '2', 'LAYER', '0', 'LAYER', '2', 'A', '62', '1', '0', 'LAYER', '2', 'B', '62', '-5', '0', 'ENDTAB')),
  sec('BLOCKS', D('0', 'BLOCK', '2', 'BK', '10', '0', '20', '0', '0', 'LINE', '8', '0', '10', '0', '20', '0', '11', '1', '21', '0', '0', 'ENDBLK')),
  sec('ENTITIES', D('0', 'LINE', '8', 'A', '10', '0', '20', '0', '11', '10', '21', '0', '0', 'LINE', '8', 'B', '10', '0', '20', '5', '11', '10', '21', '5', '0', 'INSERT', '8', 'B', '2', 'BK', '10', '3', '20', '3')), '0', 'EOF'));
t('layers parsed', rl.layers.length === 2 && rl.layers[0].name === 'A' && rl.layers[0].color === '#e03131' && rl.layers[1].off === true && rl.layers[1].n === 2);
t('bylayer color + groups', rl.svg.includes('<g data-l="0"><path d="') && rl.svg.includes('stroke="#e03131"') && rl.svg.includes('/*LAYER-OFF*/'));
t('snap layers', rl.snapL.length === rl.snap.length / 2 && rl.snapL[0] === 0 && rl.snapL[2] === 1);
t('circles for radius', r.circles.length === 2 && r.circles.some(c => c.x === 80 && c.y === 30 && c.r === 5) && r.circles.some(c => c.arc));
t('leader drawn', ru.n === 2 && !ru.skipped.LEADER);
t('snap has line ends', Array.from(ru.snap).join(',').indexOf('0,0,10,0') === 0);
let thrown = false; try { f(D(sec('ENTITIES', D('0', 'HATCH')), '0', 'EOF')); } catch (e) { thrown = /그릴 선/.test(e.message); }
t('empty throws', thrown);
thrown = false; try { f('AutoCAD Binary DXF\r\n\x1a\x00'); } catch (e) { thrown = /이진/.test(e.message); }
t('binary throws', thrown);
// 🔩 부품 번호·자리 — 부품 하나 = 블록 하나, PART_TYPE 의 R1005 는 번호가 아니다
const pb = (nm, ref, type) => D('0', 'BLOCK', '2', nm, '10', '0', '20', '0', '0', 'LINE', '8', 'PADS', '10', '-1', '20', '-1', '11', '3', '21', '1', '0', 'TEXT', '8', 'PART_NAME_01', '10', '5', '20', '5', '40', '1', '1', ref, '0', 'TEXT', '8', 'PART_TYPE_01', '10', '0', '20', '0', '40', '1', '1', type, '0', 'ENDBLK');
const insD = (nm, x, y) => D('0', 'INSERT', '8', '0', '2', nm, '10', String(x), '20', String(y));
const rp = f(D(sec('BLOCKS', D(pb('P1', 'R103', 'R1005'), pb('P2', 'U302', 'SOIC8'))), sec('ENTITIES', D(insD('P1', 10, 20), insD('P2', 50, 20))), '0', 'EOF'));
t('parts', rp.pcb && Object.keys(rp.pcb.parts).sort().join() === 'R103,U302' && rp.pcb.parts.U302.type === 'SOIC8');
t('part centre = its own lines, not the label', rp.pcb.parts.R103.x === 11 && rp.pcb.parts.R103.y === 20);
t('pick', rp.pcb.pick(51, 20, 0.1).ref === 'U302' && rp.pcb.pick(30, 20, 0.1) === null);
t('data-r', (rp.svg.match(/data-r="R103"/g) || []).length === 2);
t('no parts in plain drawing', r.pcb === null);
const loose = []; for (let i = 1; i <= 8; i++) loose.push(D('0', 'TEXT', '8', 'X', '10', String(i * 5), '20', '0', '40', '1', '1', 'R' + i), D('0', 'TEXT', '8', 'X', '10', String(i * 5), '20', '9', '40', '1', '1', 'C' + i));
t('parts by shape when layer name is unknown', Object.keys(f(D(sec('ENTITIES', D(...loose)), '0', 'EOF')).pcb.parts).length === 16);
console.log(ok + '/' + (ok + bad));
process.exit(bad ? 1 : 0);
