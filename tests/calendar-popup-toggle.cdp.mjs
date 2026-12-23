// 📅 캘린더에서 연 창 — 같은 날짜·노트·업무를 다시 누르면 닫히고, [← 돌아가기]로 캘린더의 누른 자리에 돌아온다(진짜 앱·진짜 마우스, 가상 자료 — studio).
//    실행: node tests/calendar-popup-toggle.cdp.mjs [캡처 폴더 절대 경로]
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const shot = process.argv[2], S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'caltgl-')) });
let pass = 0, fail = 0; const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const click = async (p) => { for (const type of ['mousePressed', 'mouseReleased']) await S.cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await sleep(500); };
const at = (js) => S.ev(`(()=>{const e=${js};if(!e)return null;const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
const open = () => S.ev(`(()=>{const m=document.getElementById('cal-day-popup-modal');if(!m.offsetWidth)return '';const r=m.getBoundingClientRect(),h=document.elementFromPoint(r.left+100,r.top+20);return (m.contains(h)?'':'뒤 ')+document.getElementById('cal-day-popup-title').textContent})()`);
const marks = () => S.ev(`[...document.querySelectorAll('.cal-day-open')].map(e=>e.dataset.calDay).join()`);
const cell = (d) => `[...document.querySelectorAll('.cal-day-cell[data-cal-day="${d}"]')].find(e=>!e.classList.contains('cal-other-month')).querySelector('.cal-day-num')`;
let D1 = '', D2 = '', note = '';   // 노트가 있는 날 · 업무가 있는 다른 날 — 시험 자료의 날짜는 오늘 기준이라 화면에서 읽는다
const pic = async (n) => { if (shot) writeFileSync(join(shot, n + '.png'), Buffer.from((await S.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
try {
    await S.cdp('Emulation.setDeviceMetricsOverride', { width: 2000, height: 1056, deviceScaleFactor: 1, mobile: false });
    await S.load(); await S.openDemo(); await sleep(1500);
    await S.ev(`(()=>{localStorage.removeItem('gantt_modal_pos_v1');switchTab('planner');switchTab('calendar');return 1})()`); await sleep(2000);
    [D1, D2] = await S.ev(`(()=>{const a=[...new Set([...document.querySelectorAll('.cal-note-chip')].map(e=>e.closest('.cal-day-cell').dataset.calDay))].sort();return [a[0],a[1]]})()`);
    note = `[...document.querySelectorAll('.cal-note-chip')].find(e=>e.closest('[data-cal-day="${D1}"]'))`; const R1 = new RegExp(D1), R2 = new RegExp(D2);
    await click(await at(note)); let a = await open();
    chk(R1.test(a) && !/^뒤/.test(a) && await marks() === D1, `노트를 누르면 열리고 그 날 칸에 표시 — "${a}" / ${await marks()}`); await pic('back');
    await click(await at(note)); chk(await open() === '' && await marks() === '', '같은 노트를 다시 누르면 닫히고 표시도 사라짐');
    await click(await at(cell(D1))); a = await open(); await click(await at(note));
    chk(R1.test(a) && await open() === '', '날짜로 연 것을 그 날 노트로 눌러도 닫힘(같은 날)');
    await click(await at(note)); await click(await at(cell(D2))); chk(R2.test(await open()) && await marks() === D2, '다른 날을 누르면 닫히지 않고 그 날로 바뀜');
    // 창 안에서 업무 상세로 들어가도 같은 날을 다시 누르면 닫힘
    await click(await at(`document.querySelector('#cal-day-popup-body .cal-day-popup-item')`)); a = await open(); await click(await at(cell(D2)));
    chk(!/업무 \(/.test(a) && await open() === '', `창 안에서 상세("${a}")를 보다가 그 날을 다시 눌러도 닫힘`);
    // 돌아가기
    await click(await at(note)); const b = await at(`document.querySelector('#cal-day-popup-modal [data-nav-back]')`), m = await S.ev(`(()=>{const r=document.getElementById('cal-day-popup-modal').getBoundingClientRect();return [r.right,r.top]})()`);
    chk(b && m[0] - b[0] < 160 && b[1] - m[1] < 50, '돌아가기는 창 제목 줄 오른쪽'); await click(b);
    chk(await open() === '' && await S.ev(`${cell(D1)}.closest('.cal-day-cell').style.boxShadow.includes('inset')`), '돌아가기 = 닫히고 누른 날이 깜박임');
    // ✕ 로 닫은 뒤엔 한 번에 다시 열림
    await click(await at(note)); await S.ev(`(()=>{closeCalDayPopup();return 1})()`); await sleep(200); await click(await at(note)); chk(R1.test(await open()), '✕ 로 닫은 뒤 한 번 누르면 바로 열림');
    // 뒤에 가려져 있으면 닫지 않고 앞으로
    await S.ev(`(()=>{const p=document.getElementById('pv-box').getBoundingClientRect(),m=document.getElementById('cal-day-popup-modal');m.style.left=(p.left+200)+'px';bringModalToFront('pv-modal');return 1})()`);
    await click(await at(note)); chk(/^2026/.test(await open()), `가려진 창은 닫지 않고 앞으로 — "${await open()}"`);
    await click(await at(note)); chk(await open() === '', '앞에 있을 때 누르면 닫힘');
    // 간트 업무 칩
    const chip = `[...document.querySelectorAll('.cal-event-chip')].find(e=>/calSelectEvent/.test(e.getAttribute('onclick'))&&!e.closest('.cal-other-month'))`;
    await S.ev(`(()=>{window._gwState.mode='gantt';window.calRender();return 1})()`); await sleep(600);   // 시험용 앱은 '그룹웨어 일정' 보기로 켜져 있다
    if (await at(chip)) {
        await S.ev(`(()=>{${chip}.scrollIntoView({block:'center'});return 1})()`); await sleep(300);
        await click(await at(chip)); a = await open(); const p2 = await at(`document.querySelector('.cal-event-chip.cal-selected')`); await click(p2); chk(!!a && await open() === '', `간트 업무도 다시 누르면 닫힘 — "${a}"`);
        await click(p2); await S.ev(`(()=>{closeCalDayPopup();return 1})()`); await sleep(200); await click(await at(`document.querySelector('.cal-event-chip.cal-selected')`)); chk(!!(await open()), '간트 업무 ✕ 뒤에도 한 번에 열림');
    } else chk(false, '간트 업무 칩을 못 찾음');
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
console.log(pass + '/' + (pass + fail)); await S.close(); process.exit(fail ? 1 : 0);
