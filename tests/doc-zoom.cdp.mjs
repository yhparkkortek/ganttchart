// 🔎🔄 js/107 문서 확대·축소 + 모든 문서의 구역 가로·세로 단추 — 진짜 앱·진짜 마우스 휠(CDP)·진짜 인쇄(PDF).
// 저장소는 'drive'(NAS 에 안 붙음), 저장 함수는 막음. 실행: node tests/doc-zoom.cdp.mjs [문서id …]  (서버 BASE, 기본 8934)
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8934', port = 9700 + Math.floor(Math.random() * 250);
const FORMS = process.argv.slice(2).length ? process.argv.slice(2) : ['model-spec', 'dev-proposal'];
const ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'dz-')), '--window-size=1500,950', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0, ws, id = 0; const wait = new Map();
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500)); return r.result.result.value; };
const pdf = async () => { const r = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
  const b = (Buffer.from(r.result.data, 'base64').toString('latin1').match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/g) || []).map(m => m.match(/([\d.]+)\s+([\d.]+)$/).slice(1).map(Number));
  return { n: b.length, land: b.filter(x => x[0] > x[1]).length }; };
setTimeout(() => { console.log(`FAIL 시간 초과(${pass}건까지 통과)`); ch.kill(); process.exit(1); }, 85000).unref();   // 크롬을 남기지 않는다
try {
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.length) break; } catch (e) {} await sleep(200); }
  ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.enable'); await send('Page.navigate', { url: BASE + '/tests/' }); await sleep(400);
  await ev(`localStorage.setItem('gantt_storage_backend','drive'); 1`);
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(1000);
  for (let i = 0; i < 100; i++) { if (await ev('typeof window._docPick === "function" && typeof window._docZoomSet === "function" && typeof window.switchTab === "function" && document.readyState === "complete"')) break; await sleep(300); }
  await sleep(1200);
  await ev(`window.collectTabData=function(){}; window._markNonGanttDirty=function(){window.__d=(window.__d||0)+1;}; var s=document.createElement('style'); s.textContent='#app-user-gate,#drive-file-modal{display:none!important}'; document.head.appendChild(s); window.switchTab('document'); 1`);
  const W = `(function(){var b=document.getElementById('doc-page-body'),t=b.querySelector('.doc-sheet')||b.querySelector('.doc-paper'),i=t.querySelector('.doc-in'),r=t.getBoundingClientRect();return {w:r.width,over:b.scrollWidth-b.clientWidth,cls:b.querySelector('.doc-paper').className,rows:t.querySelector('table')?t.querySelector('table').offsetHeight:0,bar:(document.querySelector('.doc-zoom-bar select')||{}).value,q:document.querySelector('.doc-zoom-bar select').selectedOptions[0].textContent};})()`;
  for (const F of FORMS) {
    await ev(`window._docPick(${JSON.stringify(F)}); 1`); await sleep(900);
    const p0 = await pdf(), a = await ev(W);
    chk(a.bar === '0', `[${F}] 처음은 창에 맞춤 — ${a.q}`);
    await ev(`window._docZoomSet(100); 1`); const h = await ev(W);
    await ev(`window._docZoomSet(150); 1`); await sleep(200); const b = await ev(W);
    chk(Math.abs(b.w / h.w - 1.5) < 0.02 && Math.abs(b.rows - h.rows) <= Math.max(4, h.rows * 0.05), `150% = 종이가 1.5배, 줄바꿈은 그대로 (${Math.round(h.w)} → ${Math.round(b.w)}px, 표 ${h.rows}/${b.rows})`);
    chk(b.over > 0, `창보다 크면 옆으로 굴러간다 (${b.over}px)`);
    const p1 = await pdf(); chk(p1.n === p0.n && p1.land === p0.land, `확대해도 인쇄는 그대로 ${p0.n}쪽(가로 ${p0.land})`);
    for (let k = 0, last = -1, same = 0; k < 20 && same < 3; k++) { const h2 = await ev(`document.getElementById('doc-page-body').scrollHeight`); same = h2 === last ? same + 1 : 0; last = h2; await sleep(250); }   // 늦게 그려지는 문서
    // 진짜 Ctrl+휠 — 마우스 아래 칸이 제자리
    const t = await ev(`(function(){var b=document.getElementById('doc-page-body');b.scrollTop=600;b.scrollLeft=60;var r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,e=document.elementFromPoint(x,y);window.__e=e;var q=e.getBoundingClientRect();window.__f=(y-q.top)/q.height;return {x:x,y:y};})()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: t.x, y: t.y, deltaX: 0, deltaY: -120, modifiers: 2 }); await sleep(500);
    const c = await ev(`(function(){var q=window.__e.getBoundingClientRect();return {off:Math.abs(q.top+window.__f*q.height-${t.y}),v:document.querySelector('.doc-zoom-bar select').value};})()`);
    chk(c.v === '175' && c.off < 3, `Ctrl+휠 → ${c.v}% · 마우스 자리 그대로 (어긋남 ${c.off.toFixed(1)}px)`);
    await ev(`window._docRender(); 1`); await sleep(300); chk((await ev(W)).bar === '175', '다시 그려도 배율 유지');
    await ev(`window._docZoomSet(0); 1`); const z = await ev(W); chk(Math.abs(z.w - a.w) < 2, '창에 맞춤으로 되돌리면 처음 폭');
    // 가로 단추
    const sec = await ev(`(function(){var b=[...document.querySelectorAll('#doc-page-body .doc-or-btn')].filter(function(x){return !x.classList.contains('on');});var k=b[Math.min(1,b.length-1)];if(!k)return '';var s=k.closest('.doc-sec');window.__k=window._docPrintSecKey(s);k.click();return window.__k;})()`); await sleep(400);
    const l = await ev(`(function(){var s=[...document.querySelectorAll('#doc-page-body .doc-sec')].find(function(x){return window._docPrintSecKey(x)===window.__k;});var w=s.closest('.doc-land-sheet'),p=document.querySelector('#doc-page-body .doc-port-sheet');return {land:!!w,r:w?w.getBoundingClientRect().width/(p?p.getBoundingClientRect().width:1):0};})()`);
    const p2 = await pdf();
    chk(!!sec && l.land && Math.abs(l.r - 297 / 210) < 0.02 && p2.land > p0.land, `'${sec}' 가로 단추 → 화면 가로 종이·인쇄 가로 ${p0.land}→${p2.land}쪽`);
    await ev(`(function(){var s=[...document.querySelectorAll('#doc-page-body .doc-sec')].find(function(x){return window._docPrintSecKey(x)===window.__k;});s.querySelector('.doc-or-btn').click();return 1;})()`); await sleep(300);
    const p3 = await pdf(), y = await ev(W); chk(p3.n === p0.n && p3.land === p0.land && y.cls.replace(/\s*doc-pf\S*/g, '') === a.cls, `다시 누르면 원래대로 (인쇄 ${p3.n}/${p0.n}쪽, 가로 ${p3.land}/${p0.land}, '${y.cls}'/'${a.cls}')`);
  }
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
finally { console.log(`\n${pass}/${pass + fail}`); try { ws.close(); } catch (e) {} ch.kill(); process.exit(fail ? 1 : 0); }
