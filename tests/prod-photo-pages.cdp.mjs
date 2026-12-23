// ➕ (2026-12-23) 프로젝트 개요 제품 사진(·고객 도면·LED BAR 도면) 쪽 추가 — 진짜 앱을 헤드리스 크롬에.
// 저장소 drive, 가짜는 백엔드(5000 전부 가로챔)·올리기·저장·confirm 경계. 서버도 스스로 띄운다.
// 실행: node tests/prod-photo-pages.cdp.mjs   (SHOT=폴더 면 화면 저장)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
const ROOT = join(import.meta.dirname, '..'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const srv = createServer((q, r) => { try { const p = decodeURIComponent(q.url.split('?')[0]); const b = readFileSync(join(ROOT, p)); r.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:' + srv.address().port, port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'ppp-')), '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, pass = 0, fail = 0; const wait = new Map();
const chk = (c, l, x) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' — ' + JSON.stringify(x))); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: '(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)); const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];' + e + '})()', returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval'); return r.result.result.value; };
const click = async sel => {   // 진짜 마우스 — 그 자리에 실제로 그 단추가 있어야 눌린다
  const p = await ev(`const e=${sel}; if(!e) return null; e.scrollIntoView({block:'center'}); await W(100); const r=e.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2, t=document.elementFromPoint(x,y); return {x,y,hit:!!t&&(t===e||e.contains(t))}`);
  if (!p || !p.hit) { chk(false, '누를 수 있는 자리: ' + sel, p); return; }
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await sleep(400);
};
const shot = async n => { if (process.env.SHOT) writeFileSync(join(process.env.SHOT, n + '.png'), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64')); };
const btn = (box, t, n = 0) => `$$('${box} button').filter(b=>b.textContent.includes('${t}'))[${n}]`;
// 3쪽 PDF — 쪽마다 크기가 다르다(2쪽만 세로 1:2) → 몇 쪽이 그려졌는지 모양으로 안다
const PDF = (() => {
  const o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R 4 0 R 5 0 R]/Count 3>>', ...[[300, 100], [100, 200], [300, 300]].map(z => `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${z.join(' ')}]>>`)];
  let b = '%PDF-1.4\n'; const at = o.map((x, i) => { const p = b.length; b += `${i + 1} 0 obj${x}endobj\n`; return p; }); const xr = b.length;
  b += `xref\n0 6\n0000000000 65535 f \n` + at.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`;
  return Buffer.from(b, 'latin1').toString('base64');
})();
let pdfGets = 0;
const PNG = readFileSync(join(ROOT, 'assets/kortek-logo.png')).toString('base64');
try {
  let t; for (let i = 0; i < 120 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { wait.get(d.id)(d); wait.delete(d.id); }
    else if (d.method === 'Fetch.requestPaused') {
      const img = d.params.request.url.includes('/doc/get'), pdf = img && /\.pdf/.test(d.params.request.url); if (pdf) pdfGets++;
      send('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: img ? 200 : 404, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: pdf ? 'application/pdf' : img ? 'image/png' : 'application/json' }], body: pdf ? PDF : img ? PNG : 'e30=' });
    }
  };
  await send('Page.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*://127.0.0.1:5000/*' }, { urlPattern: '*://localhost:5000/*' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_storage_backend','drive'); localStorage.setItem('gantt_resume_off','1');` });
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(1500);
  for (let i = 0; i < 80 && !(await ev(`return document.readyState==='complete' && !!window._prodPhotoSync && !!window.switchTab`)); i++) await sleep(500);
  await sleep(4000);
  await ev(`$$('[id^="app-user"]').forEach(e=>{if(getComputedStyle(e).position==='fixed')e.style.display='none'});
    window.saveToGoogleDrive=async()=>{}; window.__asks=[]; window.confirm=m=>{__asks.push(m);return true};
    window._dgUploadBlob=async(f,n,b)=>({ok:true,name:n,size:b.size});
    window.__dt=n=>{const b=Uint8Array.from(atob('${PNG}'),c=>c.charCodeAt(0)); const dt=new DataTransfer(); dt.items.add(new File([b],n,{type:'image/png'})); return dt;};
    window.__paste=async n=>{document.body.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:__dt(n)})); await new Promise(r=>setTimeout(r,700));};
    window.__drop=async(z,n)=>{z.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:__dt(n)})); await new Promise(r=>setTimeout(r,700));};
    switchTab('summary'); await W(500); _renderProductImageSlots();`);
  const B = '#sum-prod-att', zones = `$$('${B} [data-doc-att]')`, per = `${zones}.map(z=>z.querySelectorAll('[data-pm-size]').length)`;
  const mir = `(tabData.productImages||[]).filter(Boolean).map(e=>(/p\\d/.exec(e.nasName)||[e.nasName])[0])`, titles = `$$('${B} .pm-page-t').map(e=>e.textContent)`;
  let r;
  await ev(`await __drop(${zones}[0],'p1.png')`);
  await click(btn(B, '쪽 추가'));
  r = await ev(`return {n:${zones}.length, t:${titles}, del:$$('${B} button').filter(b=>b.textContent.includes('이 쪽 빼기')).length}`);
  chk(r.n === 2 && r.t.join() === '제품 사진 (2)' && r.del === 1, '쪽 추가 → 바로 아래 제품 사진 (2) 칸', r); await shot('1-added');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
  await ev(`await __paste('p2.png')`);
  r = await ev(`return ${per}`); chk(r.join() === '1,1', 'Ctrl+V 는 방금 더한 빈 쪽으로', r);
  r = await ev(`return ${mir}`); chk(r.join() === 'p1,p2', 'PPT·엑셀용 목록에 두 쪽 다, 차례대로', r);
  await click(btn(B, '쪽 추가', 1));
  await ev(`await __drop(${zones}[2],'p3.png')`);
  r = await ev(`return {t:${titles}, n:${per}, tip:${btn(B, '쪽 추가', 2)}.title}`);
  chk(r.t.join() === '제품 사진 (2),제품 사진 (3)' && r.n.join() === '1,1,1' && r.tip.includes('제품 사진 (4)') && !r.tip.includes('(2)'), '한 쪽 더 → (3), 끌어다 놓기', r); await shot('2-three');
  await ev(`window.__lb=null; const o=window._openImageLightbox; window._openImageLightbox=function(a,i){__lb=[i,a.length]; if(window.__real) return o.apply(this,arguments);};`);
  await click(`$$('${B} [data-pm-size] > img')[1]`);
  r = await ev(`return __lb`); chk(r && r.join() === '1,3', '2쪽 사진을 누르면 크게 보기 3장 중 두 번째', r);
  r = await ev(`const s=JSON.stringify(tabData); window.tabData=tabData=JSON.parse(s); _renderProductImageSlots(); return ${per}`);
  chk(r.join() === '1,1,1', '저장 모양으로 돌렸다 열어도 세 쪽 그대로', r);
  await click(btn(B, '이 쪽 빼기'));
  r = await ev(`_renderProductImageSlots(); _renderProductImageSlots(); return {t:${titles}, asks:__asks.length, n:${per}, m:${mir}}`);
  chk(r.t.join() === '제품 사진 (2)' && r.asks === 1 && r.n.join() === '1,1' && r.m.join() === 'p1,p3', '2쪽 빼기 → 한 번 묻고, 뺀 사진은 되살아나지 않음', r);
  // 👁 다른 칸 파일 쓰기 — 목록 줄에 마우스를 올리면 미리보기
  await ev(`tabData.documents['cust-drawing']={att:{att_cust_drawing:[{name:'d.pdf',orig:'d.pdf',folder:'F',type:'application/pdf',pages:'2',at:'x'},{name:'pic.png',orig:'pic.png',folder:'F',type:'image/png',at:'x'},{name:'z.hwp',orig:'z.hwp',folder:'F',type:'',at:'x'}]}};`);
  await click(btn(B, '다른 칸 파일 쓰기'));
  const over = async (n, ms) => {
    const p = await ev(`const r=$$('${B} [data-pm-peek]').find(e=>e.textContent.includes('${n}')); r.scrollIntoView({block:'center'}); await W(60); const b=r.getBoundingClientRect(); return {x:b.left+60,y:b.top+b.height/2}`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p }); await sleep(ms);
  };
  const pk = `const e=$('#pm-peek'), i=e&&e.querySelector('img'), b=e&&e.getBoundingClientRect(); return {on:!!e&&getComputedStyle(e).display!=='none', w:i?i.naturalWidth:0, h:i?i.naturalHeight:0, t:e?e.textContent:'', inside:!!b&&b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight}`;
  { // 자리를 먼저 재고 연달아 지나간다(재는 시간이 끼면 '머문 것' 이 된다)
    const at = await ev(`const f=n=>$$('${B} [data-pm-peek]').find(e=>e.textContent.includes(n)); f('d.pdf').scrollIntoView({block:'center'}); await W(100); return ['d.pdf','z.hwp'].map(n=>{const b=f(n).getBoundingClientRect(); return {x:b.left+60,y:b.top+b.height/2}})`);
    await Promise.all(at.map(p => send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p }))); await sleep(900);
  }
  r = await ev(pk); chk(r.on && r.t.includes('미리보기가 없는') && pdfGets === 0, '스쳐 지나간 PDF 는 안 받고, 못 보는 형식은 그렇다고 알림', { r, pdfGets });
  await over('pic.png', 900); r = await ev(pk); chk(r.on && r.w > 0 && r.inside, '그림 줄 → 그림 미리보기', r);
  await over('d.pdf', 2500); r = await ev(pk);
  chk(r.on && Math.abs(r.h - r.w * 2) < 3 && r.t.includes('2쪽 / 전체 3쪽') && r.inside, 'PDF 줄 → 그 칸에서 고른 2쪽', r); await shot('5-peek');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 }); await sleep(150);
  r = await ev(pk); chk(!r.on, '마우스를 떼면 사라짐', r);
  await over('d.pdf', 500); await click(`$$('${B} [data-pm-peek]').find(e=>e.textContent.includes('d.pdf'))`);
  r = Object.assign(await ev(pk), { n: await ev(`return tabData.documents['prod-photo'].att.att_prod_photo.map(a=>a.name).join()`) });
  chk(!r.on && /d\.pdf$/.test(r.n) && pdfGets === 1, '누르면 그 파일이 붙고 미리보기는 닫힘 · PDF 는 한 번만 받음', { r, pdfGets });
  await ev(`switchTab('briefspec'); await W(500); _bsCustDrawingRender();`);
  await click(btn('#bs-cust-drawing', '쪽 추가'));
  r = await ev(`return $$('#bs-cust-drawing [data-doc-att]').length`); chk(r === 2, '고객 도면도 쪽 추가가 보임', r);
  await ev(`ledBarSpecOpen(); await W(500);`);
  await click(btn('#ledbar-draw', '쪽 추가'));
  r = await ev(`return $$('#ledbar-draw [data-doc-att]').length`); chk(r === 2, 'LED BAR 도면도 쪽 추가가 보임', r); await shot('4-led');
} catch (e) { fail++; console.log('FAIL 실행 오류', e.stack); }
console.log(`\n${pass}/${pass + fail}`); ch.kill(); srv.close(); process.exit(fail ? 1 : 0);
