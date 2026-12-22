// 📅 캘린더를 오른쪽 창으로 열어 둔 채 캘린더 업무를 누르면 내용 창이 캘린더 왼쪽에 뜨는지 — 진짜 앱·진짜 마우스(CDP), 가상 자료(촬영기 studio — 바깥으로 안 나간다).
//    실행: node tests/calendar-popup-beside.cdp.mjs [캡처 폴더 절대 경로]
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const shot = process.argv[2]; let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
async function run(w, h) {
const S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'calbeside-')) });
const rect = (id) => S.ev(`(()=>{const e=document.getElementById('${id}');if(!e||!e.offsetWidth)return null;const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)})()`);
// 창 한가운데를 눌렀을 때 정말 그 창이 맞는가(뒤에 깔리지 않았나)
const onTop = (id) => S.ev(`(()=>{const e=document.getElementById('${id}');const r=e.getBoundingClientRect();return [0.2,0.5,0.8].every(k=>{const h=document.elementFromPoint(r.left+r.width*k,r.top+20);return !!h&&e.contains(h)})})()`);
const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await S.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await sleep(500); };
const chips = () => S.ev(`(()=>{const p=document.getElementById('pv-box').getBoundingClientRect();return [...document.querySelectorAll('#pv-box .cal-event-chip')].map(e=>{const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,e.textContent.trim(),((e.closest('.cal-day-cell')||{}).getAttribute&&e.closest('.cal-day-cell').getAttribute('onclick'))||'']}).filter(c=>c[1]>p.top+130&&c[1]<p.bottom-20)})()`);
const title = () => S.ev(`document.getElementById('cal-day-popup-title').textContent`);
const pic = async (n) => { if (shot) writeFileSync(join(shot, n + '.png'), Buffer.from((await S.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
const openCal = async () => { await S.ev(`(()=>{const o=document.getElementById('cal-day-popup-overlay');if(o)o.style.display='none';switchTab('planner');switchTab('calendar');return 1})()`); await sleep(1500); };
try {
        await S.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
        await S.load(); await S.openDemo(); await sleep(2500);
        await S.ev(`(()=>{localStorage.removeItem('gantt_modal_pos_v1');document.querySelectorAll('#app-user-gate').forEach(e=>e.style.display='none');return 1})()`);
        await openCal();
        const cal = await rect('pv-box'); let list = await chips();
        chk(cal && list.length >= 2, `${w}: 캘린더 창이 오른쪽에 열리고 업무가 보임 — ${JSON.stringify(cal)}, ${list.length}개`);
        await click(list[0][0], list[0][1]);
        let p = await rect('cal-day-popup-modal'); const t1 = await title();
        chk(p && p[2] <= cal[0] && await onTop('cal-day-popup-modal'), `${w}: 업무를 누르면 캘린더 왼쪽에 — ${JSON.stringify(p)} "${t1}"`);
        chk(JSON.stringify(await rect('pv-box')) === JSON.stringify(cal), `${w}: 캘린더 창은 그대로`);
        await pic(w + '-1');
        const other = list.find((c) => c[3] !== list[0][3]);
        await click(other[0], other[1]);
        p = await rect('cal-day-popup-modal');
        chk(p[2] <= cal[0] && await onTop('cal-day-popup-modal') && (await title()) !== t1, `${w}: 다른 업무를 누르면 같은 자리에서 내용만 바뀜 — "${await title()}"`);
        // 기억해 둔 자리가 캘린더를 덮는 자리여도(캘린더 창 위로 옮겨 둔 적이 있을 때)
        await S.ev(`(()=>{document.getElementById('cal-day-popup-overlay').style.display='none';localStorage.setItem('gantt_modal_pos_v1',JSON.stringify({'cal-day-popup-modal':{l:${cal[0] + 100},t:200,w:500,h:400,at:1}}));return 1})()`); await sleep(300);
        await click(list[0][0], list[0][1]); p = await rect('cal-day-popup-modal');
        chk(p[2] <= cal[0] && await onTop('cal-day-popup-modal'), `${w}: 옛 기억 자리가 캘린더 위여도 왼쪽에 — ${JSON.stringify(p)}`);
        // 이미 캘린더 뒤에 깔린 창(전에 겪던 모습) → 다시 누르면 왼쪽 앞으로
        await S.ev(`(()=>{const m=document.getElementById('cal-day-popup-modal');m.style.left='${cal[0] + 100}px';m.style.width='500px';bringModalToFront('pv-modal');return 1})()`); await sleep(200);
        await click(other[0], other[1]); p = await rect('cal-day-popup-modal');
        chk(p[2] <= cal[0] && await onTop('cal-day-popup-modal'), `${w}: 캘린더 뒤에 깔려 있던 창도 왼쪽 앞으로 — ${JSON.stringify(p)}`);
        // 메일 원문도 캘린더를 안 덮는다
        await S.ev(`(()=>{localStorage.removeItem('gantt_modal_pos_v1');showMailRawModal({subject:'시험',body2000:'본문',sender:'a',date:'2026-12-14'});return 1})()`); await sleep(600);
        p = await rect('inbox-mailraw-box');
        chk(p && p[2] <= cal[0] && await onTop('inbox-mailraw-box'), `${w}: 메일 원문도 왼쪽에 — ${JSON.stringify(p)}`);
        // 날짜 창의 [노트 쓰기]도 캘린더 왼쪽
        await S.ev(`(()=>{document.getElementById('inbox-mailraw-modal').style.display='none';return 1})()`); await click(list[0][0], list[0][1]); await sleep(700);
        const wb = await S.ev(`(()=>{const r=document.querySelector('#cal-day-popup-body [data-note-write]').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
        await click(wb[0], wb[1]); await sleep(2500); p = await rect('daily-box'); await pic(w + '-note');
        const wide = cal[0] - 245 >= 600;   // 왼쪽이 좁으면(표가 눌린다) 예전처럼 오른쪽
        chk(p && (wide ? p[2] <= cal[0] : p[2] > w - 40) && p[2] - p[0] >= 540 && await onTop('daily-box'), `${w}: [노트 쓰기] 창은 ${wide ? '왼쪽' : '좁아서 오른쪽'}에 — ${JSON.stringify(p)}`);
        await S.ev(`(()=>{dailyCloseModal();return 1})()`); await sleep(300);
        // 캘린더 창이 없으면 예전처럼 오른쪽
        await S.ev(`(()=>{document.getElementById('inbox-mailraw-modal').style.display='none';document.getElementById('cal-day-popup-overlay').style.display='none';switchTab('gantt');return 1})()`); await sleep(800);
        await S.ev(`(()=>{showMailRawModal({subject:'시험',body2000:'본문'});return 1})()`); await sleep(600);
        p = await rect('inbox-mailraw-box'); chk(p && p[2] > w - 40, `${w}: 캘린더가 없으면 예전처럼 오른쪽 — ${JSON.stringify(p)}`);
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
await S.close();
}
await Promise.all([run(2000, 1056), run(1366, 768)]);   // 화면 크기마다 따로 띄운 크롬
console.log(pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
