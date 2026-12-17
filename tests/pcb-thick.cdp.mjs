// 📐 판 총 두께 — BOM → 도면 글자 → 1.6, 사람이 고르면 그 값(이 보드에 저장). 크롬(CDP)
//    가짜: tests/pcb-viewer.html 의 경계(부품 라이브러리·NAS)뿐. 실행: node tests/pcb-thick.cdp.mjs [캡처 폴더] [실제 보드.pcb] [도면의 두께]
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const [shots, pcb] = process.argv.slice(2);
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
    const N = pcb ? 'real.pcb' : 'board.asc', ttl = N.replace(/\..*/, '');
    const click = async (s) => { const p = await ev(`(function(){var e=${s}; if(!e) return null; e.scrollIntoView({block:'nearest'}); var r=e.getBoundingClientRect(),o=f.getBoundingClientRect(); return {x:o.left+r.left+r.width/2,y:o.top+r.top+r.height/2}})()`); if (!p) { ok(false, '누를 곳이 없음 ' + s); return; } for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await sleep(400); };
    const act = (a) => click(`$('#bp-right [data-bp-act="${a}"]')`), tab = (t, n) => click(`[...D.querySelectorAll('#bp-right [data-bp-sheet]')].filter(b=>b.querySelector('.t').textContent==='${t}')[${n || 0}]`);
    await send('Page.enable');
    if (pcb) await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__extra=' + JSON.stringify({ 'x_real.pcb': readFileSync(pcb).toString('base64') }) + ';' });
    await send('Page.navigate', { url: pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=' + N + '&ng=@none&full=1' });
    ok(await until("!!W._bpPcbInfo && !!W._bpPcbInfo() && !!W._bpPcbInfo().parts", 120000), '도면이 열림');
    await ev("(function(){var s=D.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; D.head.appendChild(s);})()"); await sleep(800);
    if (await ev("!!$('#bp-split') && W.getComputedStyle($('#bp-split')).display!=='none' && $('#bp-right [data-bp-act=\"netgraph\"]')?.style.background.includes('rgb')")) await act('netgraph');
    const T = () => ev("(function(){var b=W._bp3dState().mount.board,s=$('[data-pd-thick]'); return {th:b.th,src:b.thSrc,txt:s?s.selectedOptions[0].textContent:'',cam:W._bp3dState().mount.camState().p.map(v=>Math.round(v)).join()}})()");
    const mounted = () => until("!!(W._bp3dState() && W._bp3dState().mount)", 90000);
    const pick = async (v) => { await ev("(function(){var m=W._bp3dState(); m.old=1; var s=$('[data-pd-thick]'); s.value=" + JSON.stringify(v) + "; s.dispatchEvent(new W.Event('change',{bubbles:true}));})()"); await until("W._bp3dState() && !W._bp3dState().old && !!W._bp3dState().mount && !!$('[data-pd-thick]')", 60000); await sleep(400); };
    await act('pcb-3d'); await mounted(); await act('p3-dims'); await sleep(500); const want = pcb ? +process.argv[4] : 1.6;
    let a = await T(); ok(a.th === want && a.src === (pcb ? 'dwg' : 'def') && a.txt.includes('자동'), (pcb ? '도면 글자에서 ' : '도면에도 없으면 ') + JSON.stringify(a)); await shot('th1');
    await ev("(function(){var m=W._bp3dState().mount; m.camera.position.set(31,-47,58); m.controls.update(); m.redraw();})()"); const c0 = (await T()).cam;
    await pick('1.2'); a = await T(); ok(a.th === 1.2 && a.src === 'user' && /직접 고름/.test(a.txt) && a.cam === c0, '고르면 그 두께로 다시 세우고 보던 시점 그대로 ' + JSON.stringify(a)); await shot('th2');
    ok(await ev("W._bpPartState().pl.sheets.some(s=>s.thick===1.2)"), '이 보드에 저장'); ok(/× 1\.2T/.test(await ev("JSON.stringify(W._pcbDimsAoa(W._bp3dState().mount))")), '치수표도 1.2T');
    ok(await ev("W._pcbStepFull('T',W._bp3dState().mount).then(r=>/PCB 1\\.2T/.test(r.text))"), 'STEP 도 1.2T');
    await ev("(W.prompt=()=>'1,55 mm',1)"); await pick('?'); a = await T(); ok(a.th === 1.55, '직접 입력 ' + a.th); await ev("(W.prompt=()=>'99',1)"); await ev("(function(){var s=$('[data-pd-thick]'); s.value='?'; s.dispatchEvent(new W.Event('change',{bubbles:true}));})()"); ok((await T()).th === 1.55, '말이 안 되는 값은 안 받는다');
    await pick(''); a = await T(); ok(a.th === want && !(await ev("W._bpPartState().pl.sheets.some(s=>'thick' in s)")), '자동으로 되돌리기 ' + a.th);
    await ev("(function(){W._bpPartState().pl.bom={material:'1',hierarchyOk:true,rows:[{IDNRK:'900001',OJTXP:'PCB MAIN>X,V02,FR-4,4L,0.8T,10X10',_level:1,MENGE:'1',MMEIN:'EA',WGBEZ60:'회로자재/BARE PCB'}]}; W.__o=W._bp3dState(); W.__o.old=1; return 1})()"); await tab('outline'); await sleep(600); await tab(ttl); await mounted(); await until("!!$('[data-pd-thick]')", 10000); await sleep(400);
    a = await T(); ok(a.th === 0.8 && a.src === 'bom', 'BOM 에 있으면 BOM 먼저 ' + JSON.stringify(a)); if (pcb) ok(await ev("/두께가 다릅니다/.test($('#bp-3d-dims').textContent)"), 'BOM 과 도면이 다르면 알린다'); await shot('th3');
} catch (e) { ok(false, String(e.stack || e).slice(0, 400)); } finally { ch.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 크롬이 늦게 놓는다 */ } }
console.log(pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
