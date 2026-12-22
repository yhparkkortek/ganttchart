// 🔝 여닫는 단추(일일 노트 화면의 👥 명단·🔔 알림 확인·📊 엑셀) — 진짜 마우스로: 열기 → 다시 누르면 닫힘 → 열기 → 화면을 눌러 뒤로 보냄 → 누르면 닫지 않고 앞으로.
//    실행: node tests/modal-toggle-covered.cdp.mjs   (진짜 앱, 가상 자료 — studio)
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'tgl-')) });
let pass = 0, fail = 0; const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const click = async ([x, y]) => { for (const type of ['mousePressed', 'mouseReleased']) await S.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await sleep(900); };
const state = (id) => S.ev(`(()=>{const b=document.getElementById('${id}');if(!b||!b.offsetWidth)return '닫힘';const r=b.getBoundingClientRect(),h=document.elementFromPoint(r.left+80,r.top+18);return b.contains(h)?'앞':'뒤'})()`);
await S.load(); await S.openDemo(); await sleep(1500);
await S.ev(`(()=>{switchTab('planner');switchTab('daily');return 1})()`); await sleep(2500);
for (const [name, fn, id] of [['명단', 'dailyToggleRoster', 'daily-roster-box'], ['알림 확인', 'dailyToggleNotify', 'daily-notify-box'], ['엑셀', 'dailyToggleExport', 'daily-xlsx-box']]) {
    // 단추·빈 자리 = 창에 안 덮이는 왼쪽. 단추가 접혀 있으면 같은 함수를 부르는 시험 단추를 그 화면 안에 놓는다
    await S.ev(`(()=>{document.getElementById('zz-t')?.remove();const p=document.getElementById('pv-box'),b=document.createElement('button');b.id='zz-t';b.textContent='${name}';b.style.cssText='position:absolute;left:14px;top:60px;z-index:5;width:60px;height:24px';b.onclick=()=>${fn}();p.appendChild(b);return 1})()`);
    const at = await S.ev(`(()=>{const r=document.getElementById('zz-t').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`);
    const empty = await S.ev(`(()=>{const r=document.getElementById('pv-box').getBoundingClientRect();return [r.left+40,r.bottom-30]})()`), seq = [];
    await click(at); seq.push(await state(id)); await click(at); seq.push(await state(id)); await click(at); seq.push(await state(id));
    // 이제 노트 왼쪽에 열리므로(tests/daily-beside) 사람이 노트 위로 옮겨 둔 경우를 만든다
    await S.ev(`(()=>{const b=document.getElementById('${id}'),r=document.getElementById('pv-box').getBoundingClientRect();b.style.left=(r.left+150)+'px';return 1})()`);
    await click(empty); seq.push(await state(id)); await click(at); seq.push(await state(id)); await click(at); seq.push(await state(id));
    chk(seq.join() === '앞,닫힘,앞,뒤,앞,닫힘', `${name}: 열기·닫기·열기·화면 누름·단추·단추 → ${seq.join(' ')}`);
}
console.log(pass + '/' + (pass + fail)); await S.close(); process.exit(fail ? 1 : 0);
