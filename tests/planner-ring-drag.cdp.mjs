// 🖱 상황판 순환 고리 줄(#pb-ring) 끌어서 옮기기 — 진짜 마우스 입력(CDP).  실행: node tests/planner-ring-drag.cdp.mjs (크롬 필요)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), prof = mkdtempSync(join(tmpdir(), 'pbring-')), PORT = 9400 + Math.floor(Math.random() * 400);
const url = pathToFileURL(join(here, 'planner-board.html')).href + '?shot=ring&w=1366';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--window-size=1400,940', '--user-data-dir=' + prof, '--remote-debugging-port=' + PORT, url], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null;
    for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page' && /planner-board/.test(x.url)); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {};
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(function(){ var W=document.getElementById('f').contentWindow, D=W.document; return (${x}); })()`, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
    for (let i = 0; i < 700 && (await send('Runtime.evaluate', { expression: "document.getElementById('out') && document.getElementById('out').style.display", returnByValue: true })).result.value !== 'none'; i++) await sleep(300);
    const box = () => ev("(function(){var r=D.getElementById('pb-ring').getBoundingClientRect(); return {l:Math.round(r.left),t:Math.round(r.top),w:r.width,h:r.height,b:Math.round(r.bottom),r:Math.round(r.right)};})()");
    const of = async (s) => { const r = await ev(`(function(){var r=D.querySelector('#pb-ring ${s}').getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2];})()`); return { x: r[0], y: r[1] }; };
    const on = () => ev("(D.getElementById('pb-ring')||{getAttribute:function(){return ''}}).getAttribute('data-at')");
    const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
    const drag = async (s, dx, dy) => { const p = await of(s); await mouse('mousePressed', p.x, p.y); for (let i = 1; i <= 4; i++) { await mouse('mouseMoved', p.x + dx * i / 4, p.y + dy * i / 4); await sleep(12); } await mouse('mouseReleased', p.x + dx, p.y + dy); await sleep(400); };
    await sleep(1500);
    await ev("(function(){var o=D.getElementById('calendar-bg-overlay'); if(o) o.style.display='none'; W.localStorage.removeItem('gantt_pb_ring_off_v1');})()");   // 앞 시험이 띄워 둔 달력 배경
    // 상세 창이 열려 있으면 끌어도 그 밑으로 안 들어간다
    const dl = await ev("(W._projDetail.isOpen() ? D.getElementById('pjd-box').getBoundingClientRect().left : 0)");
    if (dl) { await drag('.pb-ring-g', 900, 0); const z = await box(); chk(z.r <= dl + 1, `열린 상세 창 밑으로 안 들어감 — ${z.r} / 창 ${Math.round(dl)}`); } else chk(false, '상세 창이 다시 열려 있어야 함');
    await ev("(function(){W._projDetail.close(); W.localStorage.removeItem('gantt_pb_ring_off_v1');})()"); await sleep(500);
    const a = await box(), st = await on();
    await drag('.pb-ring-g', -150, -200);
    let b = await box();
    chk(Math.abs(b.l - a.l + 150) <= 2 && Math.abs(b.t - a.t + 200) <= 2, `손잡이를 잡고 끌면 그만큼 옮겨짐 — ${a.l},${a.t} → ${b.l},${b.t}`);
    await drag('[data-ring="mine"]', 80, 40);
    let c = await box();
    chk(Math.abs(c.l - b.l - 80) <= 2 && await on() === st, '버튼을 잡고 끌어도 옮겨지기만 하고 화면은 안 바뀜 — ' + await on());
    const vp = await ev('[W.innerWidth, W.innerHeight]'), g = await of('.pb-ring-g');
    await drag('.pb-ring-g', vp[0] - 4 - g.x, vp[1] - 4 - g.y);
    c = await box();
    const tb = await ev("Math.round(D.getElementById('modal-taskbar').getBoundingClientRect().top)");
    const mr = await ev("Math.round(D.getElementById('app-main').getBoundingClientRect().right)");
    chk(c.r === Math.min(vp[0], mr) - 4 && Math.abs(c.b - tb + 4) <= 1, `화면 밖·하단 작업표시줄 밑으로 안 들어감 — 오른쪽 ${c.r}/${vp[0]} 아래 ${c.b}/${tb}`);
    await drag('.pb-ring-g', -500, -300); b = await box();
    const p = await of('[data-ring="mine"]'); await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y); await sleep(1500);
    c = await box();
    chk(await on() === 'mine', '그냥 누르면 그 화면으로 — ' + await on());
    chk(b.t !== a.t, '되돌리기 전엔 옮긴 자리');
    await ev("(function(){var r=D.querySelector('#planner-board-page .pb-row.pb-picked, #planner-board-page .pb-row.ui-picked'); if(r) r.scrollIntoView({block:'center'});})()"); await sleep(500);
    const q = await of('.pb-ring-g');
    for (const n of [1, 2]) { await mouse('mousePressed', q.x, q.y, { clickCount: n }); await mouse('mouseReleased', q.x, q.y, { clickCount: n }); }
    await sleep(300); c = await box();
    const nr = await ev("(function(){var r=D.querySelector('#planner-board-page .pb-row.pb-picked, #planner-board-page .pb-row.ui-picked'); r=r&&r.getBoundingClientRect(); return r?[Math.round(r.top),Math.round(r.bottom)]:[0,0];})()");
    chk(c.t >= nr[0] - 2 && c.t <= nr[1] + 2 && !(await ev("W.localStorage.getItem('gantt_pb_ring_off_v1')")), '두 번 누르면 원래 자리(그 업무 줄 옆) — ' + c.t + ' / 줄 ' + nr);
    ws.close();
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
console.log(pass + '/' + (pass + fail));
ch.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 크롬이 아직 쥐고 있다 */ }
process.exit(fail ? 1 : 0);
