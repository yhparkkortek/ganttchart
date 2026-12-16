// 🔓 PADS 원본(.pcb)을 PADS 없이 앱 화면에서 열기(js/133 → js/94·115·117·127). 진짜: 앱 전체·해석기·도면·3D. 가짜: tests/pcb-viewer.html 의 경계뿐.
//    실행: node tests/pads-bin.cdp.mjs <보드.pcb> [캡처 폴더]   실제 보드는 저장소에 넣지 않는다(구조 시험은 tests/pads-bin.test.js)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const [pcb, shots] = process.argv.slice(2); if (!pcb) { console.log('보드 파일을 주세요'); process.exit(2); }
const here = dirname(fileURLToPath(import.meta.url)), prof = mkdtempSync(join(tmpdir(), 'pbn-')), PORT = 9400 + Math.floor(Math.random() * 400);
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--window-size=1500,950', '--user-data-dir=' + prof, '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {}; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s); return (${x});})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
    const until = async (x, ms) => { const e = Date.now() + ms; while (Date.now() < e) { try { if (await ev(x)) return true; } catch { /* 다시 */ } await sleep(200); } return false; };
    const shot = async (n) => { if (!shots) return; const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(shots, n + '.png'), Buffer.from(r.data, 'base64')); };
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__extra=' + JSON.stringify({ 'x_real.pcb': readFileSync(pcb).toString('base64') }) + ';' });
    await send('Page.navigate', { url: pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=real.pcb&ng=@none&full=1' });
    ok(await until("!!W._bpPcbInfo && !!W._bpPcbInfo() && !!W._bpPcbInfo().parts", 120000), '도면이 열림');
    const i = JSON.parse(await ev("JSON.stringify({n:Object.keys(W._bpPcbInfo().parts).length,nets:Object.keys(W._bpPcbInfo().nets).length,last:W._padsBinLast||null})"));
    ok(i.last && i.last.lost === 0, 'PADS 변환이 아니라 앱이 직접 읽음 ' + JSON.stringify(i)); ok(i.n > 0 && i.nets > 0, '부품 ' + i.n + ' · 넷 ' + i.nets);
    await ev("(function(){var s=D.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; D.head.appendChild(s);})()");
    await until("$('#bp-canvas img.bp-img').naturalWidth>0", 30000); await sleep(600); await shot('pb-2d');
    ok(await ev("!!$('#bp-right [data-bp-act=\"netgraph\"]')"), '연결도 단추 있음');
    const b = await ev("(function(){var x=$('#bp-right [data-bp-act=\"pcb-3d\"]'); if(x) x.click(); return !!x;})()");
    ok(b && await until("!!(W._bp3dState() && W._bp3dState().mount)", 90000), '3D 열림'); await sleep(2500); await shot('pb-3d');
} catch (e) { ok(false, String(e.stack || e).slice(0, 400)); } finally { ch.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 크롬이 늦게 놓는다 */ } }
console.log(pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
