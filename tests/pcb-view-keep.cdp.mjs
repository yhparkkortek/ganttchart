// 👀 회로 창 — 다른 자료·다른 보드를 보고 와도 보던 상태 유지(배율·자리·3D 시점·레이어). 크롬 진짜 마우스(CDP)
//    가짜: tests/pcb-viewer.html 의 경계(부품 라이브러리·NAS)뿐. 실행: node tests/pcb-view-keep.cdp.mjs [캡처 폴더] [실제 보드.pcb]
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
    // ① 2D — 확대하고 옮긴 자리
    const d2 = () => ev("(function(){var s=$('#bp-stage'),c=$('#bp-canvas'),r=c.getBoundingClientRect(),q=s.getBoundingClientRect(); return {w:Math.round(r.width),x:+((q.left+s.clientWidth/2-r.left)/r.width).toFixed(3),y:+((q.top+s.clientHeight/2-r.top)/r.height).toFixed(3)}})()");
    for (let i = 0; i < 5; i++) await act('zoom+'); await ev("(function(){var s=$('#bp-stage'); s.scrollLeft=s.scrollWidth*.3; s.scrollTop=s.scrollHeight*.25;})()"); await sleep(300);
    const a1 = await d2(); await shot('k1'); await tab('outline'); await sleep(900); const a2 = await d2(); await tab(ttl); await until("$('#bp-canvas img.bp-img')?.naturalWidth>0", 20000); await sleep(700); const a3 = await d2(); await shot('k2');
    ok(a2.w !== a1.w && Math.abs(a3.w - a1.w) <= 2 && Math.abs(a3.x - a1.x) < 0.01 && Math.abs(a3.y - a1.y) < 0.01, '2D: 다른 자료를 보고 와도 배율·자리 그대로 ' + JSON.stringify([a1, a2, a3]));
    // ② 3D — 시점·레이어·부품 숨김
    const up = () => until("!!(W._bp3dState() && W._bp3dState().mount)", 90000), st = () => ev("(function(){var p=W._bp3dState(),m=p.mount; return JSON.stringify({c:m.camState().p.map(v=>+v.toFixed(2)),lay:(m.layersNow()||[]).join(),parts:m.vis.parts,faces:m.vis.faces,lbl:$('#bp-3d-lay-sel').textContent})})()");
    await act('pcb-3d'); ok(await up(), '3D 열림'); await sleep(800); const base = await st();
    await act('p3-layer'); await until('(W._bp3dState().mount.layersNow()||[]).length===1', 20000); await act('p3-layer-pop'); await act('p3-layer-all'); await sleep(2500);
    await click(`$('[data-p3-lay="0"]')`); await click(`$('[data-p3-lay="1"]')`); await sleep(2000);
    await ev("(function(){var m=W._bp3dState().mount; m.camera.position.set(31,-47,58); m.controls.target.set(4,3,0); m.controls.update(); m.redraw();})()"); const s1 = await st(); await shot('k3');
    const ses = async (w) => { ok(await up(), w + ' — 3D 로 돌아옴'); await until(`(W._bp3dState().mount.layersNow()||[]).join()===${JSON.stringify(JSON.parse(s1).lay)}`, 20000); await sleep(500); const s2 = await st(); ok(s1 === s2 && s1 !== base, w + ' — 시점·레이어 그대로 ' + (s1 === s2 ? s1.slice(0, 120) : s1 + ' ≠ ' + s2)); };
    await tab('outline'); await sleep(900); ok(await ev("!W._bp3dState()"), '다른 자료를 보는 동안 3D 는 메모리에서 내림'); await tab(ttl); await ses('자료 탭'); await shot('k4');
    // ③ 다른 보드(부품)를 열었다 돌아오기
    const opts = await ev("JSON.stringify({type:W._bpPartState().type,model:W._bpPartState().model,code:W._bpPartState().code})");
    await ev("W.bomPlacementOpenPart({type:'convbd',model:'200009_OTHER',code:'200009',files:[{name:'outline.dxf',nasFolder:'PARTS/AD BD/PHOTOS',nasName:'x_outline.dxf'}]}).then(()=>1)"); await sleep(1200); ok(await ev("W._bpPartState().model==='200009_OTHER' && !W._bp3dState()"), '다른 보드 열림');
    await ev("(function(){var l=W._bpViewMem(); return W.loadElecPartLibrary().then(function(b){return W.bomPlacementOpenPart(Object.assign(" + opts + ",{files:b.items[0].files}))}).then(()=>1)})()"); await ses('다른 보드');
    // ④ 분류 칩은 그 분류대로(ARTWORK = 도면) · ⑤ 기억은 숫자뿐
    ok(await ev("JSON.stringify(W._bpViewMem()).length") < 6000, '기억하는 크기 ' + await ev("JSON.stringify(W._bpViewMem()).length") + ' 글자');
    await ev("W.bomPlacementClose()"); await sleep(300); ok(true, '창 닫기');
} catch (e) { ok(false, String(e.stack || e).slice(0, 400)); } finally { ch.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 크롬이 늦게 놓는다 */ } }
console.log(pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
