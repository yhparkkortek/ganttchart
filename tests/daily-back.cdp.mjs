// ↩ 일일 노트 쓰기·열람 창의 [← 돌아가기] — 연 자리(목록 줄 · 캘린더 날짜 창 · 상황판)로 돌아오는지. 진짜 앱·진짜 마우스, 가상 자료(studio).
//    실행: node tests/daily-back.cdp.mjs [캡처 폴더 절대 경로]
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const shot = process.argv[2], S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'dback-')) });
let pass = 0, fail = 0; const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const click = async (p, n = 1) => { if (!p) throw new Error('누를 곳이 없다'); for (let k = 1; k <= n; k++) for (const type of ['mousePressed', 'mouseReleased']) await S.cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: k }); await sleep(1300); };
const at = (js) => S.ev(`(()=>{const e=${js};if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+Math.min(r.height/2,14)]})()`);
const shown = (id) => S.ev(`(()=>{const e=document.getElementById('${id}');return !!(e&&e.offsetWidth)})()`);
const back = (id) => at(`document.querySelector('#${id} [data-note-back]')`);
const lit = () => S.ev(`[...document.querySelectorAll('#app-main *, #pv-modal *')].filter(e=>/inset/.test(e.style.boxShadow)).map(e=>(e.getAttribute('ondblclick')||e.dataset.calDay||e.textContent||'').slice(0,60)).join(' | ')`);
const pic = async (n) => { if (shot) writeFileSync(join(shot, n + '.png'), Buffer.from((await S.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
try {
    await S.cdp('Emulation.setDeviceMetricsOverride', { width: 2000, height: 1056, deviceScaleFactor: 1, mobile: false });
    await S.load(); await S.openDemo(); await sleep(1500);
    await S.ev(`(()=>{localStorage.removeItem('gantt_modal_pos_v1');switchTab('planner');switchTab('daily');return 1})()`); await sleep(2500);
    const dbl = await S.ev(`(document.querySelector('#tab-daily tr[ondblclick]')||{getAttribute(){return ''}}).getAttribute('ondblclick')`), DAY = (dbl.match(/\d{4}-\d\d-\d\d/) || [''])[0], RE = new RegExp(DAY || 'x');
    chk(!!DAY, `목록에 노트가 있음 — ${DAY}`);
    const row = `[...document.querySelectorAll('#tab-daily tr[ondblclick]')].find(e=>e.getAttribute('ondblclick').includes('${DAY}'))`;
    // 내 줄 더블클릭 → 쓰기
    await click(await at(`${row}.cells[2]`), 2); let b = await back('daily-box'), m = await S.ev(`(()=>{const r=document.getElementById('daily-box').getBoundingClientRect();return [r.left,r.bottom]})()`);
    chk(await shown('daily-box') && b && b[0] - m[0] < 120 && m[1] - b[1] < 60, '쓰기 창 왼쪽 아래에 돌아가기'); await pic('dback-write');
    await S.ev(`(()=>{dailyRenderTab();return 1})()`); await sleep(1200);   // 목록이 다시 그려져도
    await click(await back('daily-box')); let l = await lit();
    chk(!(await shown('daily-box')) && RE.test(l), `목록이 다시 그려진 뒤에도 누른 줄로 — ${l}`); await sleep(1700);
    // 이름 → 열람 → 고치기 → 돌아가기 = 처음 연 줄
    await click(await at(`${row}.querySelector('span[onclick*=dailyOpenView]')`)); chk(await shown('daily-view-box') && !!(await back('daily-view-box')), '열람 창에도 돌아가기'); await pic('dback-view');
    await click(await at(`document.querySelector('#daily-view-box button[onclick*="dailyOpenModal"]')`)); chk(await shown('daily-box') && !(await shown('daily-view-box')), '열람 → 고치기');
    await click(await back('daily-box')); l = await lit(); chk(!(await shown('daily-box')) && RE.test(l), `고치기에서 돌아가면 처음 연 줄 — ${l}`); await sleep(1700);
    await click(await at(`${row}.querySelector('span[onclick*=dailyOpenView]')`)); await click(await back('daily-view-box')); l = await lit(); chk(!(await shown('daily-view-box')) && RE.test(l), '열람에서 돌아가기');
    // 캘린더 날짜 창 → 노트 쓰기 → 돌아가기 = 그 날짜 창
    await S.ev(`(()=>{switchTab('calendar');return 1})()`); await sleep(1500);
    await click(await at(`[...document.querySelectorAll('.cal-day-cell[data-cal-day="${DAY}"]')].find(e=>!e.classList.contains('cal-other-month')).querySelector('.cal-day-num')`));
    await click(await at(`document.querySelector('#cal-day-popup-body [data-note-write]')`)); chk(await shown('daily-box') && !(await shown('cal-day-popup-modal')), '캘린더 날짜 창에서 노트 쓰기');
    await click(await back('daily-box')); chk(!(await shown('daily-box')) && await shown('cal-day-popup-modal') && RE.test(await S.ev(`document.getElementById('cal-day-popup-title').textContent`)), '돌아가면 그 날짜 창');
    // 상황판 [내 노트 쓰기]
    await S.ev(`(()=>{closeCalDayPopup();switchTab('planner');return 1})()`); await sleep(1500);
    await click(await at(`document.querySelector('#tab-planner [onclick*="_pboardWrite"]')`)); chk(await shown('daily-box'), '상황판에서 노트 쓰기'); await click(await back('daily-box'));
    chk(!(await shown('daily-box')) && /노트 쓰기/.test(await lit()), `상황판의 누른 단추로 — ${await lit()}`); await sleep(1700);
    // 하단 바 칩 — 돌아가도 하단 바가 창 뒤로 안 간다
    const z = `getComputedStyle(document.getElementById('modal-taskbar')).zIndex`, z0 = await S.ev(z);
    await click(await at(`[...document.querySelectorAll('#modal-taskbar *')].filter(e=>/일일 노트/.test(e.textContent)).pop()`)); chk(await shown('daily-box'), '하단 칩으로 열기'); await click(await back('daily-box'));
    chk(!(await shown('daily-box')) && await S.ev(z) === z0, `닫히고 하단 바 높이 그대로 — ${z0} → ${await S.ev(z)}`);
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
console.log(pass + '/' + (pass + fail)); await S.close(); process.exit(fail ? 1 : 0);
