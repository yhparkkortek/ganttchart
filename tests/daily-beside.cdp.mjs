// 📔 일일 노트를 오른쪽 창으로 열어 둔 채 거기서 여는 창(쓰기·열람·명단·알림 확인·엑셀·메일 원문)이 왼쪽에 뜨는지 — 진짜 앱·가상 자료(studio).
//    실행: node tests/daily-beside.cdp.mjs [캡처 폴더 절대 경로]
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const shot = process.argv[2]; let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
async function run(w, h) {
    const S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'dbeside-')) });
    const rect = (id) => S.ev(`(()=>{const e=document.getElementById('${id}');if(!e||!e.offsetWidth)return null;const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)})()`);
    const front = (id) => S.ev(`(()=>{const e=document.getElementById('${id}'),r=e.getBoundingClientRect();return [0.2,0.5,0.8].every(k=>{const x=document.elementFromPoint(r.left+r.width*k,r.top+20);return !!x&&e.contains(x)})})()`);
    // 창 안에서 옆으로 잘리는 표·칸이 있나(좁아서 못 쓰는 창을 왼쪽에 두지 않게)
    const over = (id) => S.ev(`(()=>{const b=document.getElementById('${id}');return Math.max(0,...[...b.querySelectorAll('table')].map(t=>{let p=t.parentElement;return Math.round(t.scrollWidth-p.clientWidth)}))})()`);
    try {
        await S.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
        await S.load(); await S.openDemo(); await sleep(1500);
        await S.ev(`(()=>{localStorage.removeItem('gantt_modal_pos_v1');switchTab('planner');switchTab('daily');return 1})()`); await sleep(2500);
        const pv = await rect('pv-box');
        for (const [name, box, open, close, min] of [
            ['쓰기', 'daily-box', "dailyOpenModal('2026-12-17')", 'dailyCloseModal()', 600], ['열람', 'daily-view-box', "dailyOpenView(_dailyMyKey(),'2026-12-17')", "document.getElementById('daily-view-modal').style.display='none'", 600],
            ['명단', 'daily-roster-box', 'dailyToggleRoster()', "document.getElementById('daily-roster-modal').style.display='none'", 600], ['알림 확인', 'daily-notify-box', 'dailyToggleNotify()', 'dailyCloseNotify()', 420],
            ['엑셀', 'daily-xlsx-box', 'dailyToggleExport()', 'dailyCloseExport()', 420], ['메일 원문', 'inbox-mailraw-box', "showMailRawModal({subject:'시험',body2000:'본문'})", "document.getElementById('inbox-mailraw-modal').style.display='none'", 420]]) {
            await S.ev(`(()=>{${open};return 1})()`); await sleep(1500);
            const p = await rect(box), left = pv[0] - 245 >= min;
            chk(p && await front(box) && (left ? p[2] <= pv[0] : p[2] > w - 40), `${w} ${name}: ${left ? '왼쪽' : '좁아서 오른쪽'} — 노트 ${JSON.stringify(pv)} 창 ${JSON.stringify(p)} 표 넘침 ${p ? await over(box) : ''}`);
            if (shot) writeFileSync(join(shot, `d${w}-${box}.png`), Buffer.from((await S.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
            await S.ev(`(()=>{${close};return 1})()`); await sleep(300);
        }
    } catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
    await S.close();
}
await Promise.all([run(2000, 1056), run(1366, 768)]);
console.log(pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
