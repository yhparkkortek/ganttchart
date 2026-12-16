// #G 번호 링크 시험 — node tests/qa-ref-link.cdp.mjs (진짜 앱·진짜 문답창, 가짜는 백엔드 응답뿐)
import path from 'node:path';
import { openStudio, sleep } from '../tools/video/studio.mjs';
let pass = 0, fail = 0; const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + n + (c ? '' : ' → ' + JSON.stringify(x))); };
const asked = [];
const S = await openStudio({ workDir: path.resolve('video-out/work/qa-ref'), routes: r => { if (/goods-receipt/.test(r)) asked.push(r); return r === '/po-goods-receipt-status' ? { ok: true, rowCount: 2, doneCount: 1, rows: [{ STATUS: '@5B@', EBELP: '10', MATNR: '770301', MAKTX: 'HN BTB>06,#24,YH', MENGE: '3', MEINS: 'EA' }, { STATUS: '', EBELP: '4', MATNR: '770401', MAKTX: 'CONVERTER', MENGE: '5', MEINS: 'EA' }] } : null; } });
try {
    await S.load(); await S.openDemo(); await sleep(2500);
    const L = t => S.ev(`_linkifyTaskRefs(${JSON.stringify(t)})`);
    for (const t of ['품목 #10', 'BTB>06,#24,YHH1', '자재 (#502659) 전환', 'PO #4 건', 'it&#39;s']) ok('그대로: ' + t, (await L(t)) === t, await L(t));
    ok('#G10 은 업무 링크', /_aiJumpToRow\(10\)/.test(await L('#G10 확인'))); ok('#G3~G5 범위', /_aiJumpToRow\(3\)[\s\S]*_aiJumpToRow\(5\)/.test(await L('#G3~G5')));
    await S.ev(`openGanttQaModal(); document.getElementById('gantt-qa-input').value = '4500012345 입고 확인해줘'; sendGanttQaMessage(); void 0`); await sleep(5000);
    const m = await S.ev(`(() => { const e = document.getElementById('gantt-qa-messages'); return { t: e.innerText, h: e.innerHTML }; })()`);
    ok('입고 답에 품목이 나온다', !!m && /품목 10 770301/.test(m.t) && /품목 4 770401/.test(m.t), m && m.t);
    ok('간트 날짜·링크가 붙지 않는다', !!m && !/ai-ref-date-badge|_aiJumpToRow/.test(m.h), m && m.t);
    ok('조회만 했다(입고 처리 요청 없음)', asked.length > 0 && asked.every(r => r === '/po-goods-receipt-status'), asked);
    await S.shot('video-out/work/qa-ref/shot.png');
} catch (e) { ok('끝까지 돎', false, e.message); } finally { await S.close(); }
console.log(`${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
