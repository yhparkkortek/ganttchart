// ✅ Sample Report 점검표(SPL Check sheet) — 시트 한 장 = 종이 한 쪽인가. 진짜 앱·진짜 인쇄(printToPDF), 가짜는 저장 함수뿐.
// 실행: node tests/doc-checksheet-page.cdp.mjs   (서버 BASE, 기본 http://localhost:8934 · DUMP=폴더 이면 PDF·화면 그림을 남긴다)
//  종이마다 어느 시트가 찍혔는지는 pdf 글이 아니라, 시트 하나만 남기고 인쇄해 쪽 수를 세어 확인한다.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.BASE || 'http://localhost:8934', DUMP = process.env.DUMP || '';
const port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'cs-')), '--window-size=1700,1300', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0, ws, id = 0; const wait = new Map();
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
const print = async name => {
  const r = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true }), b = Buffer.from(r.result.data, 'base64');
  if (DUMP && name) writeFileSync(join(DUMP, name + '.pdf'), b);
  return (b.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
};
const shot = async (name, sel) => {
  if (!DUMP) return;
  await ev(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:'start'}); 1`); await sleep(400);
  writeFileSync(join(DUMP, name + '.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
};
try {
  let list;
  for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.length) break; } catch (e) {} await sleep(200); }
  ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.enable');
  await send('Page.navigate', { url: BASE + '/tests/' }); await sleep(500);
  await ev(`localStorage.setItem('gantt_storage_backend','drive'); 1`);
  await send('Page.navigate', { url: BASE + '/kortek_pm.html?cs=1' });
  for (let i = 0; i < 60; i++) { await sleep(500); try { if (await ev('typeof window._docPick === "function" && typeof window._docPrintPreview === "function" && !!window.DOC_CHECK_SHEETS')) break; } catch (e) {} }
  await ev(`(function(){ window.collectTabData=function(){}; window._markNonGanttDirty=function(){}; window.saveToGoogleDrive=function(){};
    window.projectMeta={'고객사':'ACME','프로젝트명':'TEST32','KTKPN':'123456','KTK모델명':'KT32-TEST'}; window.tabData={documents:{},summary:{milestones:{}}};
    window.resClearAll && window.resClearAll();
    [].concat.apply([],(window.RESOLUTION_CATALOG||[]).map(function(g){return g.list;})).slice(0,${+(process.env.RES || 12)}).forEach(function(n){ window.resSetPort(window.resKeyOf(n), n, 'HDMI', true); });
    window.switchTab('document'); window._docPick('sample-report'); var st=document.createElement('style'); st.textContent='#app-user-gate{display:none!important}'; document.head.appendChild(st); return 1; })()`);
  await sleep(2500); await ev(`window._docRender(); window._docPrintPreview(false); 1`); await sleep(800);
  const sheets = await ev(`window.DOC_CHECK_SHEETS.map(s => s.key)`);
  // 화면 종이 — 시트마다 제 종이 하나, A4 비율 그대로(길이가 늘어나지 않음)
  const scr = await ev(`[...document.querySelectorAll('#doc-page-body [data-pf-key]')].map(function(e){ var w=e.closest('.doc-sheet'); if(!w) return {k:e.getAttribute('data-pf-key'),none:1};
    var r=w.getBoundingClientRect(); return {k:e.getAttribute('data-pf-key'), n:w.querySelectorAll('.doc-sec').length, ratio:+(r.height/r.width).toFixed(3), label:w.getAttribute('data-sheet-label'), row:+(w.querySelector('.doc-chkt tr:nth-child(4)').getBoundingClientRect().height).toFixed(1)}; })`);
  scr.forEach(x => { console.log('     ', JSON.stringify(x)); chk(!x.none && x.n === 1 && Math.abs(x.ratio - 297 / 210) < 0.02, `화면: ${x.k} = 종이 한 장`); });
  { const n = await ev(`document.querySelectorAll('[data-doc-chk^="chk|SAMPLE CHECK SHEET(펌웨어) 3|res:"]').length / 8`); chk(n >= Math.min(+(process.env.RES || 12), 40), `고른 해상도가 점검표에 ${n}줄`); }
  await shot('screen', '[data-pf-key="SAMPLE CHECK SHEET(하드웨어) 1"]');
  // 인쇄 배치에서 내역 글이 잘리지 않는가(사본은 beforeprint 가 만들므로 그때 잰다)
  await ev(`window.__cut=null; window.matchMedia('print').addEventListener('change', function(m){ if(m.matches && !window.__cut) window.__cut=[...document.querySelectorAll('#tab-print-area .doc-chkt input[data-doc-text]')].filter(function(i){return i.scrollWidth>i.clientWidth+1;}).map(function(i){return i.value;}); }); 1`);
  const all = await print('all');
  { const cut = await ev(`JSON.stringify(window.__cut)`); chk(cut === '[]', '인쇄에서 잘린 내역 없음 — ' + cut); }
  await ev(`window._docPrintPreview(true); 1`); await sleep(900);
  const pv = await ev(`(function(){var m=document.querySelector('#doc-page-body .doc-pf-bar').textContent.match(/(\\d+)쪽/); return m?+m[1]:-1;})()`);
  chk(pv === all, `쪽 보기 ${pv}쪽 = 실제 인쇄 ${all}쪽`);
  await ev(`window._docPrintPreview(false); 1`); await sleep(400);
  // 시트를 하나씩 접어 가며 인쇄 — 접을 때마다 정확히 한 쪽씩 줄어야 시트 하나가 한 쪽이다
  let before = all;
  for (const k of sheets.slice(1)) {
    await ev(`window._docState.chkSheetState=window._docState.chkSheetState||{}; window._docState.chkSheetState[${JSON.stringify(k)}]='collapsed'; window._docRender(); 1`); await sleep(500);
    const n = await print(''); chk(before - n === 1, `인쇄: ${k} = ${before - n}쪽`); before = n;
  }
} catch (e) { fail++; console.log('FAIL 예외 ' + (e && e.stack || e)); }
finally { console.log(`\n${pass}/${pass + fail}`); try { ws && ws.close(); } catch (e) {} ch.kill(); process.exit(fail ? 1 : 0); }
