// 🖱 프로젝트 현황 일정 막대 — 진짜 마우스 입력(CDP)으로 끌기·휠·누르기.
//    합성 이벤트 시험(project-status-timeline.html)은 "끌고 놓을 때 브라우저가 만드는 click" 을 흉내만 낸다 — 그래서 끌 때마다 카드가 접히던 것을 못 잡았다.
//    실행: node tests/project-status-drag.cdp.mjs   (크롬 필요, NAS·백엔드 불필요)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), prof = mkdtempSync(join(tmpdir(), 'pjdrag-')), PORT = 9400 + Math.floor(Math.random() * 400);
const url = pathToFileURL(join(here, 'project-status-timeline.html')).href + '?shot=own&w=1366';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--window-size=1400,940', '--user-data-dir=' + prof, '--remote-debugging-port=' + PORT, url], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null;
    for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page' && /project-status-timeline/.test(x.url)); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {};
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(function(){ var W=document.getElementById('f').contentWindow, D=W.document; return (${x}); })()`, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
    for (let i = 0; i < 160 && (await send('Runtime.evaluate', { expression: "document.getElementById('out') && document.getElementById('out').style.display", returnByValue: true })).result.value !== 'none'; i++) await sleep(300);
    if (!(await ev("!!W.__pjRepaint"))) throw new Error((await send("Runtime.evaluate", { expression: "document.getElementById('out').textContent", returnByValue: true })).result.value.slice(0, 900));
    await sleep(3500); await ev('W.__pjRepaint()'); await sleep(300);   // 앱이 늦게 그리는 자기 화면(NAS 없음)이 지나간 뒤 시험 자료로
    const N = 'LNW_ALPHA_27.0', q = (s) => `D.querySelector('.pj-tl-row[data-pj="${N}"] ${s}')`;
    const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
    const at = async (s) => { const r = await ev(`(function(){var r=${q(s)}.getBoundingClientRect(); return [r.left+r.width/2, r.top+Math.min(22,r.height/2), r.width];})()`); return { x: r[0], y: r[1], w: r[2] }; };
    const isOpen = () => ev("!!D.querySelector('.pj-tl-detail')"), today = () => ev(`(${q('.pj-tl-today')}||{style:{}}).style.left`);
    const drag = async (dx, steps, gap) => { const p = await at('.pj-tl-track'); await mouse('mousePressed', p.x, p.y); for (let i = 1; i <= steps; i++) { await mouse('mouseMoved', p.x + dx * i / steps, p.y); if (gap) await sleep(gap); } await mouse('mouseReleased', p.x + dx, p.y); await sleep(250); };

    let a = await today(); await drag(-120, 10, 16);
    chk(a !== await today() && !(await isOpen()), `접힌 줄을 120px 끌면 움직이기만 하고 펼쳐지지 않음 — ${a} → ${await today()}`);
    await drag(-60, 3, 0);
    chk(!(await isOpen()), '빠르게 끌어도 펼쳐지지 않음');
    await drag(3, 1, 0);
    chk(!(await isOpen()), '살짝(3px)만 움직이고 놓아도 펼쳐지지 않음');
    const n = await at('.pj-tl-name'); await mouse('mousePressed', n.x, n.y); await mouse('mouseReleased', n.x, n.y); await sleep(300);
    chk(await isOpen(), '이름을 누르면 펼쳐짐');
    a = await today(); await drag(90, 8, 16);
    chk(a !== await today() && await isOpen(), '펼친 채로 끌어도 접히지 않음');
    await drag(0, 1, 0);
    chk(await isOpen(), '막대를 그냥 눌러도 접히지 않음');
    const sd = await at('.pj-tl-side'); await mouse('mousePressed', sd.x, sd.y); await mouse('mouseReleased', sd.x, sd.y); await sleep(300);
    chk(!(await isOpen()), '오른쪽 % 칸을 누르면 접힘');
    ws.close();
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
console.log(pass + '/' + (pass + fail));
ch.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 크롬이 아직 쥐고 있다 */ }
process.exit(fail ? 1 : 0);
