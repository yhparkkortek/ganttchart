// 🖱 프로젝트 시트 탭 끌어서 순서 바꾸기(js/04c·19b) + 새로고침 뒤 순서 되살리기(js/106) — 크롬 진짜 마우스·끌기 입력(CDP).
//    진짜: 앱 전체·탭 그리기·공용 끌기·이어 열기. 가짜: 시트 전환·닫기 기록, 파일 열기(executeLoadFile)와 저장소 연결 표시.
//    실행: node tests/sheet-tab-drag.cdp.mjs   (크롬 필요, NAS·백엔드 불필요)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), prof = mkdtempSync(join(tmpdir(), 'shtab-')), PORT = 9400 + Math.floor(Math.random() * 400);
const url = pathToFileURL(join(here, '..', 'kortek_pm.html')).href;
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--window-size=1400,900', '--user-data-dir=' + prof, '--remote-debugging-port=' + PORT, url], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null;
    for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page' && /kortek_pm/.test(x.url)); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0, dragData = null; const wait = {};
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Input.dragIntercepted') dragData = d.params.data; if (d.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true }); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
    await send('Page.enable'); await send('Input.setInterceptDrags', { enabled: true });
    const ready = async () => { for (let i = 0; i < 100 && !(await ev("document.readyState==='complete' && !!(window.renderSheetTabsBar && window._ddReorder)")); i++) await sleep(200); await sleep(3000);
        await ev("(function(){var s=document.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; document.head.appendChild(s);})()"); };
    await ready();
    await ev(`(function(){ window._calls=[]; window.switchToSheetWithSave=function(k){_calls.push('sw '+k);}; window.closeSheet=function(k){_calls.push('cl '+k);};
        window._sheets=['A','B','C'].map(function(n){return {key:'k'+n,fileId:'f'+n,fileName:'TEST_'+n,snapshot:{tabData:{}}};}); window._activeSheetKey='kA'; window.currentDriveFileId='fA'; window.currentDriveFileName='TEST_A'; renderSheetTabsBar(); })()`);
    // 로그인 창처럼 탭 위를 덮는 것이 있으면 시험 동안만 치운다
    await ev("(function(){for(var i=0;i<8;i++){var b=document.querySelector('[data-sheet-key]').getBoundingClientRect(),e=document.elementFromPoint(b.left+30,b.top+10); if(!e||e.closest('#sheet-tabs-bar'))break; while(e.parentElement&&e.parentElement!==document.body)e=e.parentElement; e.style.setProperty('display','none','important');}})()");
    const order = () => ev("[].map.call(document.querySelectorAll('[data-sheet-key]'),function(e){return e.dataset.sheetKey.slice(1)}).join('')+'|'+_sheets.map(function(s){return s.key.slice(1)}).join('')");
    const at = (k, f) => ev(`(function(){var r=document.querySelector('[data-sheet-key="k${k}"]').getBoundingClientRect(); return {x:r.left+r.width*${f},y:r.top+r.height/2};})()`);
    const mouse = (type, p) => send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    const drag = async (from, to, f, mid) => {
        dragData = null; const a = await at(from, .3), b = await at(to, f);
        await mouse('mousePressed', a); await mouse('mouseMoved', { x: a.x + 5, y: a.y }); await mouse('mouseMoved', { x: a.x + 12, y: a.y }); await sleep(150);
        if (!dragData) { await mouse('mouseReleased', a); return false; }
        await send('Input.dispatchDragEvent', { type: 'dragEnter', ...b, data: dragData }); await send('Input.dispatchDragEvent', { type: 'dragOver', ...b, data: dragData });
        if (mid) await mid();
        await send('Input.dispatchDragEvent', { type: 'drop', ...b, data: dragData }); await mouse('mouseReleased', b); await sleep(250); return true;
    };
    chk(await order() === 'ABC|ABC', '처음 순서 — ' + await order());
    chk(await drag('A', 'C', .8) && await order() === 'BCA|BCA', '첫 탭을 맨 뒤로 — ' + await order());
    chk(await drag('A', 'B', .2) && await order() === 'ABC|ABC', '맨 뒤 탭을 맨 앞으로 — ' + await order());
    await drag('C', 'A', .2, () => ev('renderSheetTabsBar()'));
    chk(await order() === 'CAB|CAB', '끄는 중에 앱이 탭 줄을 다시 그려도 안 깨짐 — ' + await order());
    chk(await ev("_calls.length===0 && _activeSheetKey==='kA' && !_sheetTabDragging"), '끌기만으로 시트가 바뀌거나 닫히지 않음 — ' + await ev('_calls.join()'));
    let p = await at('B', .3); await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(100);
    p = await ev("(function(){var r=document.querySelector('[data-sheet-key=\"kB\"] > span:last-child').getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};})()"); await mouse('mousePressed', p); await mouse('mouseReleased', p); await sleep(100);
    chk(await ev('_calls.join()') === 'sw kB,cl kB', '누르기 = 전환, ✕ = 닫기 그대로 — ' + await ev('_calls.join()'));
    // 새로고침 → js/106 이 다른 시트 먼저, 보던 시트를 마지막에 연다
    await send('Page.reload'); await sleep(1500); await ready();
    chk(await ev("JSON.parse(localStorage.getItem('gantt_resume_v1')).order.join()") === 'fC,fA,fB', '새로고침 때 탭 순서를 기억 — ' + await ev("JSON.parse(localStorage.getItem('gantt_resume_v1')).order.join()"));
    await ev(`(function(){ window.executeLoadFile=async function(f,n){ _sheets.push({key:'k'+f.slice(1),fileId:f,fileName:n,snapshot:{tabData:{}}}); _activeSheetKey='k'+f.slice(1); currentDriveFileId=f; renderSheetTabsBar(); };
        window.gapi=window.gapi||{}; gapi.client=gapi.client||{}; gapi.client.drive={files:{}}; window.isDriveConnected=true; })()`);
    for (let i = 0; i < 60 && (await ev('_sheets.length')) < 3; i++) await sleep(250); await sleep(400);
    chk(await order() === 'CAB|CAB' && await ev("currentDriveFileId==='fA'"), '다시 열린 뒤에도 같은 순서·보던 시트 그대로 — ' + await order());
    ws.close();
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
console.log(pass + '/' + (pass + fail));
ch.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 크롬이 아직 쥐고 있다 */ }
process.exit(fail ? 1 : 0);
