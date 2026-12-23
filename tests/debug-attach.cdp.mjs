// 📎 Sample Report 디버깅 내역 — 문제 발생·발생 요인·해결 방법 칸의 글 + 참고 자료. 진짜 앱·진짜 키보드·인쇄, 가짜는 NAS 올리기·원본저장 요청·저장 함수.
// 실행: node tests/debug-attach.cdp.mjs   (서버 BASE, 기본 http://localhost:8934 · DUMP=폴더 이면 PDF·화면 그림을 남긴다)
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
  // ⚠️ 원본저장 결과를 진짜 백엔드(/file/save-open)가 받아 사람 Word 로 열었다(2026-12-23 실측) — 내려받기·연결 프로그램 열기를 막는다
  await send('Page.setDownloadBehavior', { behavior: 'deny' });
  await send('Page.navigate', { url: BASE + '/tests/' }); await sleep(500);
  await ev(`localStorage.setItem('gantt_storage_backend','drive'); localStorage.setItem('gantt_save_native_off','1'); 1`);
  await send('Page.navigate', { url: BASE + '/kortek_pm.html?cs=1' });
  for (let i = 0; i < 60; i++) { await sleep(500); try { if (await ev('typeof window._docPick === "function" && typeof window._docPrintPreview === "function" && !!window.DOC_CHECK_SHEETS')) break; } catch (e) {} }
  await ev(`(function(){ window.collectTabData=function(){}; window._markNonGanttDirty=function(){}; window.saveToGoogleDrive=function(){};
    window.projectMeta={'고객사':'ACME','프로젝트명':'TEST32','KTKPN':'123456','KTK모델명':'KT32-TEST'}; window.tabData={documents:{},summary:{milestones:{}}};
    window.switchTab('document'); window._docPick('sample-report'); var st=document.createElement('style'); st.textContent='#app-user-gate{display:none!important}'; document.head.appendChild(st); return 1; })()`);
  await sleep(2500); await ev(`window._docRender(); window._docPrintPreview(false); 1`); await sleep(800);
  await ev(`(function(){ window.__up=[]; window.__post=null; window.confirm=function(){return true;};
    window._dgUploadBlob=async function(folder,name,f){ window.__up.push(name); return {ok:true,name:name,size:f.size}; };
    var of=window.fetch; window.fetch=function(u,o){ if(String(u).indexOf('/doc/sample-report-docx')>=0){ window.__post=o.body; return Promise.resolve(new Response(new Blob(['x']))); }
      if(String(u).indexOf('/doc/delete')>=0) return Promise.resolve(new Response('{"ok":true}')); return of.apply(this,arguments); };
    window.__png=function(w,h,c){ var v=document.createElement('canvas'); v.width=w; v.height=h; var g=v.getContext('2d'); g.fillStyle=c; g.fillRect(0,0,w,h); g.fillStyle='#fff'; g.font='40px sans-serif'; g.fillText('REF',30,60);
      return new Promise(function(r){ v.toBlob(function(b){ r(new File([b],'ref.png',{type:'image/png'})); }); }); }; return 1; })()`);
  const KEYS = ['att_dbg_problem', 'att_dbg_cause', 'att_dbg_fix'], LABS = ['문제 발생', '발생 요인', '해결 방법'];
  const cells = await ev(`${JSON.stringify(LABS)}.map(function(k){ var t=document.querySelector('#doc-page-body textarea[data-doc-key="'+k+'"]'); var td=t&&t.closest('td'); var z=td&&td.querySelector('[data-doc-att]');
    return (t?'글':'-')+'/'+(z?z.getAttribute('data-doc-att'):'-')+'/'+(td&&/쪽 추가/.test(td.textContent)?'쪽추가':''); })`);
  chk(cells.join() === KEYS.map(k => '글/' + k + '/').join(), '세 칸 모두 여러 줄 글 + 첨부 칸 — ' + cells.join(' '));
  // 글: 진짜 키보드로 두 줄 적기
  await ev(`(function(){var t=document.querySelector('#doc-page-body textarea[data-doc-key="문제 발생"]'); t.scrollIntoView({block:'center'}); t.focus(); return 1;})()`);
  await send('Input.insertText', { text: '화면이 깜박인다\n전원 재투입 후 재현' }); await sleep(200);
  const F = `(window._docDataOf('sample-report').fields||{})`, A = `(window._docDataOf('sample-report').att||{})`;
  chk(await ev(`${F}['문제 발생']`) === '화면이 깜박인다\n전원 재투입 후 재현', '두 줄 글이 저장된다');
  // Ctrl+V: 발생 요인 글 칸을 누르고 붙여넣으면 그 칸으로 · 끌어놓기: 문제 발생 칸
  const at = await ev(`(function(){var r=document.querySelector('#doc-page-body textarea[data-doc-key="발생 요인"]').getBoundingClientRect(); return {x:r.left+30,y:r.top+10};})()`);
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
  await ev(`(async function(){ var dt=new DataTransfer(); dt.items.add(await window.__png(600,300,'#1971c2')); document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true})); return 1; })()`); await sleep(700);
  await ev(`(async function(){ var dt=new DataTransfer(); dt.items.add(await window.__png(400,900,'#2f9e44')); dt.items.add(new File(['log'],'log.zip')); document.querySelector('[data-doc-att="att_dbg_problem"]').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true})); return 1; })()`); await sleep(900);
  chk(await ev(`${JSON.stringify(KEYS)}.map(function(k){return (${A}[k]||[]).length;}).join()`) === '2,1,0', '끌어놓기는 문제 발생, 붙여넣기는 발생 요인 칸에 들어간다');
  chk(await ev(`document.querySelectorAll('[data-doc-att="att_dbg_problem"] img').length === 1 && ${F}['문제 발생'].length > 5 && /전원/.test(document.querySelector('textarea[data-doc-key="문제 발생"]').value)`), '첨부 뒤에도 글이 그대로이고 그림이 보인다');
  await ev(`${A}['att_dbg_cause'][0].wpct = 50; window._docRender(); 1`); await sleep(500);
  chk(/📎 ref\.png/.test(await ev(`JSON.stringify(window._docToAoa('sample-report'))`)), '엑셀 DATA 에 첨부 이름이 들어간다');
  await shot('debug', 'textarea[data-doc-key="문제 발생"]');
  const real = await print('debug');
  await ev(`window._docPrintPreview(true); 1`); await sleep(900);
  const pv = await ev(`(function(){var m=document.querySelector('#doc-page-body .doc-pf-bar').textContent.match(/(\\d+)쪽/); return m?+m[1]:-1;})()`);
  chk(pv === real, `쪽 보기 ${pv}쪽 = 실제 인쇄 ${real}쪽`);
  await ev(`window._docPrintPreview(false); window._docSaveDocx(); 1`);
  for (let i = 0; i < 40 && !(await ev(`!!window.__post`)); i++) await sleep(200);
  const post = await ev(`window.__post`), cf = JSON.parse(post || '{}').cellFiles || {};
  chk(cf.att_dbg_problem && cf.att_dbg_problem.photos.length === 1 && cf.att_dbg_problem.names.join() === 'ref.png,log.zip' && cf.att_dbg_cause.pct[0] === 50, '원본저장에 그림·크기·이름을 싣는다');
  if (DUMP) writeFileSync(join(DUMP, 'post.json'), post || '');
} catch (e) { fail++; console.log('FAIL 예외 ' + (e && e.stack || e)); }
finally { console.log(`\n${pass}/${pass + fail}`); try { ws && ws.close(); } catch (e) {} ch.kill(); process.exit(fail ? 1 : 0); }
