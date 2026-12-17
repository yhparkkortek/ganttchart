// 📐 (2026-12-17) 기구뷰어 2D — PDF·사진 도면에서 기준 맞추기 → 치수·지름·면적·각도, 회전, 휠 확대(js/94). 진짜 앱 + 진짜 마우스, 그림은 합성.
// 실행: node tests/bom-2d-flat.cdp.mjs   (BASE 기본 http://localhost:8934 · SHOT=폴더)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8934', port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'b2f-')), '--window-size=1920,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, pass = 0, fail = 0; const wait = new Map(), errs = [];
const chk = (c, l, x) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' — ' + JSON.stringify(x))); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: '(async()=>{const W=n=>new Promise(r=>setTimeout(r,n)),I=_bomPlacementInternals,S=()=>I.activeSheet();' + e + '})()', returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
const shot = async n => { if (process.env.SHOT) writeFileSync(join(process.env.SHOT, n + '.png'), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64')); };
const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, ...o });
const A = async (fx, fy) => { const [x, y] = await ev(`const p=I.imgClient(document.querySelector('#bp-canvas img.bp-img'),${fx},${fy}); return [p.x,p.y]`); await mouse('mouseMoved', x, y, { button: 'none' }); await sleep(60); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await sleep(250); };
const act = a => ev(`document.querySelector('#bp-right [data-bp-act="${a}"]').click(); await W(350)`);
const near = (a, b, e) => Math.abs(a - b) < (e || 0.6);
try {
  let t; for (let i = 0; i < 40 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(d.params.exceptionDetails).slice(0, 300)); };
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_storage_backend','drive');` });
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(1500);
  for (let i = 0; i < 80; i++) { const r = await send('Runtime.evaluate', { expression: `document.readyState==='complete' && !!window._bomPlacementInternals && !!window.bomPlacementToggle`, returnByValue: true }); if (r.result.result.value) break; await sleep(500); }
  await sleep(4500);
  // 1000×600 그림 = 실제 500×300 mm 도면(1px = 0.5mm)
  await ev(`setInterval(()=>document.querySelectorAll('[id^="app-user"]').forEach(e=>{if(getComputedStyle(e).position==='fixed')e.style.display='none'}),200); window.saveToGoogleDrive=async()=>{}; window._markNonGanttDirty=()=>{}; window.__p=[]; window.prompt=m=>{__p.push(m);return window.__ans};
    const c=document.createElement('canvas');c.width=1000;c.height=600;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1000,600);x.strokeRect(100,100,800,400);x.beginPath();x.arc(300,300,100,0,7);x.stroke();
    const b=await new Promise(r=>c.toBlob(r)); window._dgUploadBlob=async(f,n,bl)=>({ok:true,name:n,size:bl.size}); const f0=window.fetch; window.fetch=(u,o)=>String(u&&u.url||u).includes('/doc/get')?Promise.resolve(new Response(b,{status:200})):f0(u,o);
    tabData.bomByUnit={'':{material:'999001',hierarchyOk:true,notes:{},locations:{},_collapsed:{},rows:[{_level:1,IDNRK:'111111',OJTXP:'PLATE',MENGE:'1',MMEIN:'EA'}]}}; tabData.bomPlacementByUnit={};
    switchTab('gantt'); bomPlacementOpen(); await W(500); const dt=new DataTransfer(); dt.items.add(new File([b],'plate.png',{type:'image/png'})); await I.addFiles([...dt.files],{}); for(let i=0;i<30;i++){await W(300);const im=document.querySelector('#bp-canvas img.bp-img');if(im&&im.naturalWidth)break;} await W(500);`);
  let r = await ev(`return {k:S().kind,bar:document.getElementById('bp-flatbar').innerText,sbar:!!document.getElementById('bp-sbar')}`);
  chk(r.k === 'image' && /치수[\s\S]*각도[\s\S]*지름[\s\S]*면적[\s\S]*기준 맞추기/.test(r.bar) && !r.sbar, '사진 도면에도 치수 도구 줄', r);
  await act('measure'); r = await ev(`return {m:I.state.meas.mode,t:document.getElementById('bp-flatbar').innerText}`); chk(r.m === 'cal' && /두 점을 차례로/.test(r.t), '기준이 없으면 기준부터', r);
  await ev(`window.__ans='abc'`); await A(0.1, 1 / 6); await A(0.9, 1 / 6); chk(await ev(`return !S().cal && __p.length===1`), '숫자가 아니면 안 바뀜');
  await ev(`window.__ans='400'`); await A(0.1, 1 / 6); await A(0.9, 1 / 6); r = await ev(`return {c:S().cal,m:I.state.meas.mode,on:I.state.meas.on}`); chk(near(r.c[1], 0.5, 0.005) && r.m === 'dist' && r.on, '가로 400 mm 로 기준 → 바로 치수 재기로', r);
  await A(0.1, 1 / 6); await A(0.1, 5 / 6); r = await ev(`return document.querySelector('#bp-meas [data-bm-len]').innerText`); chk(near(parseFloat(r), 200, 1) && /mm/.test(r), '세로 200 mm', r);
  await act('radius'); await A(0.4, 0.5); await A(0.3, 0.5 - 100 / 600); await A(0.2, 0.5); r = await ev(`return document.querySelector('#bp-meas [data-bm-rad]').innerText`); chk(near(+r.match(/Ø ([\d.]+)/)[1], 100, 1), '원 세 점 = Ø100', r);
  await act('angle'); await A(0.1, 1 / 6); await A(0.9, 1 / 6); await A(0.1, 5 / 6); r = await ev(`return document.querySelector('#bp-meas [data-bm-ang]').innerText`); chk(near(parseFloat(r.slice(2)), 90, 0.5), '각도 90°', r);
  await act('area'); for (const p of [[0.1, 1 / 6], [0.9, 1 / 6], [0.9, 5 / 6], [0.1, 5 / 6]]) await A(...p); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', windowsVirtualKeyCode: 13 }); await sleep(400);
  r = await ev(`return document.querySelector('#bp-meas [data-bm-area]').innerText`); chk(near(parseFloat(r.slice(2)), 80000, 500), '면적 80000 mm²', r); await act('area'); await shot('flat');
  r = await ev(`return {s:getComputedStyle(document.getElementById('bp-sbar')).display,t:document.getElementById('bp-sbar').innerText}`); chk(r.s !== 'none' && /mm/.test(r.t), '기준을 맞추면 축척 막대도', r);
  await act('rot-r'); r = await ev(`const p=I.imgClient(document.querySelector('#bp-canvas img.bp-img'),0.1,1/6),q=I.imgClient(document.querySelector('#bp-canvas img.bp-img'),0.1,5/6); return {rot:S().rot,dx:Math.abs(p.x-q.x),dy:Math.abs(p.y-q.y)}`); chk(r.rot === 90 && r.dx > 50 && r.dy < 2, '돌려 보기', r);
  await act('measure'); await A(0.1, 5 / 6); await A(0.9, 5 / 6); r = await ev(`return [...document.querySelectorAll('#bp-meas [data-bm-len]')].pop().innerText`); chk(near(parseFloat(r), 400, 1.5), '돌린 채 재도 400 mm', r); await shot('rot'); await act('measure'); await act('rot-l');
  const z = await ev(`const r=document.getElementById('bp-stage').getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2,I.state.zoom,I.state.fitZoom]`);
  await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: z[0], y: z[1], deltaX: 0, deltaY: -120 }); await sleep(400); r = await ev(`return {z:I.state.zoom,fit:I.state.fit}`); chk(!r.fit && r.z > z[3], '휠만으로 확대', { z, r });
  r = await ev(`const n=S().meas.length; document.querySelector('#bp-meas [data-bm-del="0"]').click(); await W(300); const a=S().meas.length; I.undo(); await W(300); return [n,a,S().meas.length]`); chk(r[0] === 5 && r[1] === 4 && r[2] === 5, '하나 지우기 · 되돌리기', r);
  await act('meas-clear'); chk(await ev(`return !S().meas && !!S().cal`), '모두 지워도 기준은 남음'); chk(!errs.length, '화면 오류 없음', errs.slice(0, 2));
} catch (e) { fail++; console.log('FAIL 예외 — ' + e.message); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
