// 👁 (2026-12-23) 주요부품(PARTS) 파일 — 비교표 Picture 칸의 파일 이름·NAS 사양서 목록에 마우스를 올리면 미리보기. 진짜 앱을 헤드리스 크롬에.
// 저장소 drive, 가짜는 백엔드(5000 전부 가로챔)·부품 라이브러리 읽기·저장 경계. 서버도 스스로 띄운다.
// 실행: node tests/parts-file-peek.cdp.mjs   (SHOT=폴더 면 화면 저장)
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
let pdfGets = 0; const office = [];
const PNG = readFileSync(join(ROOT, 'assets/kortek-logo.png')).toString('base64');
try {
  let t; for (let i = 0; i < 120 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { wait.get(d.id)(d); wait.delete(d.id); }
    else if (d.method === 'Fetch.requestPaused') {
      const img = d.params.request.url.includes('/doc/get'), pdf = img && /\.pdf/.test(d.params.request.url); if (pdf) pdfGets++;
      const L = d.params.request.url.includes('/doc/list') ? { ok: true, files: [['100001_spec.pdf', 900], ['100001_photo.png', 900], ['100001_top.gbr', 900], ['100001_big.pdf', 90 * 1048576], ['100001_a.docx', 900], ['100001_b.docx', 900], ['100001_c.docx', 900]].map(([name, size]) => ({ name, size, mtime: '2026-01-01' })), dirs: [] }
        : d.params.request.url.includes('/doc/config') ? { ok: true, configured: true, reachable: true, folders: ['PARTS'] } : null;
      if (L) { send('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'application/json' }], body: Buffer.from(JSON.stringify(L)).toString('base64') }); return; }
      if (d.params.request.url.includes('/doc/to-pdf')) {   // 느린 오피스 변환 흉내 — 1.5초
        office.push(/100001_(\w)\.docx/.exec(d.params.request.url)[1]);
        setTimeout(() => send('Fetch.fulfillRequest', { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'application/pdf' }], body: PDF }), 1500); return;
      }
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
    window.saveToGoogleDrive=async()=>{}; const U=n=>'http://127.0.0.1:5000/doc/get?folder=F&name='+n;
    window.loadElecPartLibrary=async()=>({items:[{model:'100001_BD',specs:{'Part Name':'BD'},images:[],files:[{name:'도면 원본.pdf',nasFolder:'F',nasName:'c1.pdf',type:'application/pdf',data:U('c1.pdf')},{name:'메모.hwp',nasFolder:'F',nasName:'c2.hwp',type:'',data:U('c2.hwp')}]}]});
    tabData.elecCompare={adbd:{selectedModels:['100001_BD'],notes:{}}}; switchTab('elecparts'); await W(500); window._switchElecView && _switchElecView('adbd'); await W(500); await renderElecCompareTab('adbd'); await W(1500);`);
  const T = '#ep-adbd-tbody', D = '#ds-pick-body';
  const over = async (sel, ms) => {
    const p = await ev(`const r=${sel}; if(!r) return null; r.scrollIntoView({block:'center'}); await W(80); const b=r.getBoundingClientRect(), x=b.left+Math.min(40,b.width/2), y=b.top+b.height/2, t=document.elementFromPoint(x,y); return {x,y,hit:!!t&&(t===r||r.contains(t))}`);
    if (!p || !p.hit) { chk(false, '마우스를 올릴 자리: ' + sel, p); return; }
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); await sleep(ms);
  };
  const off = async () => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 }); await sleep(200); };
  const pk = `const e=$('#pm-peek'), i=e&&e.querySelector('img'), b=e&&e.getBoundingClientRect(); return {on:!!e&&getComputedStyle(e).display!=='none', w:i?i.naturalWidth:0, h:i?i.naturalHeight:0, t:e?e.textContent:'', inside:!!b&&b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight, top:!!b&&+getComputedStyle(e).zIndex>+(getComputedStyle($('#ds-pick-modal')||document.body).zIndex||0)}`;
  let r;
  await over(`$$('${T} a').find(a=>a.textContent.includes('도면 원본.pdf'))`, 2500);
  r = await ev(pk); chk(r.on && Math.abs(r.w - r.h * 3) < 5 && r.t.includes('도면 원본.pdf · 1쪽 / 전체 3쪽') && r.inside, '비교표 Picture 칸 파일 이름 → 첫 쪽 미리보기', r); await shot('p1-cell');
  await off(); r = await ev(pk); chk(!r.on, '마우스를 떼면 사라짐', r);
  await over(`$$('${T} a').find(a=>a.textContent.includes('메모.hwp'))`, 700);
  r = await ev(pk); chk(!r.on, '볼 수 없는 형식(hwp)은 미리보기 없음', r); await off();
  await click(`$$('#ep-adbd-thead a').find(a=>a.textContent.includes('📜')||/개 — /.test(a.title||''))`);
  const row = n => `$$('${D} .ds-row').find(e=>e.dataset.name==='${n}')`;
  r = await ev(`return $$('${D} .ds-row').map(e=>e.dataset.name+(e.dataset.pmPeek?'+':'-')).sort().join()`);
  chk(r === '100001_a.docx+,100001_b.docx+,100001_big.pdf+,100001_c.docx+,100001_photo.png+,100001_spec.pdf+,100001_top.gbr-', '사양서 배지 → NAS 파일 목록, 볼 수 있는 형식에만', r);
  await over(row('100001_photo.png'), 900); r = await ev(pk); chk(r.on && r.w > 0 && r.inside && r.top, 'NAS 목록 그림 → 미리보기(창보다 앞)', r);
  await over(row('100001_spec.pdf'), 2500); r = await ev(pk); chk(r.on && Math.abs(r.w - r.h * 3) < 5 && r.t.includes('전체 3쪽') && r.inside, 'NAS 목록 PDF → 첫 쪽', r); await shot('p2-nas');
  r = await ev(`const a=$('#pm-peek').getBoundingClientRect(), b=${row('100001_spec.pdf')}.getBoundingClientRect(); return a.bottom<=b.top||a.top>=b.bottom||a.left>=b.right||a.right<=b.left`);
  chk(r, '미리보기가 그 줄(열기·삭제 단추)을 가리지 않음', r);
  await over(row('100001_spec.pdf') + `.querySelector('.ds-open')`, 500); r = await ev(pk); chk(!r.on, '단추 위에서는 미리보기가 비킴', r);
  const before = pdfGets; await over(row('100001_big.pdf'), 700); r = await ev(pk);
  chk(r.on && /큰 파일\(90MB\)/.test(r.t) && pdfGets === before, '아주 큰 파일은 받지 않고 알려 줌', { r, pdfGets, before });
  // 오피스 셋을 차례로 머물며 지나간다 — 변환은 첫 것과 마지막에 보고 있는 것만
  await over(row('100001_a.docx'), 900); await over(row('100001_b.docx'), 750); r = await ev(pk); const mid = r.t;
  await over(row('100001_c.docx'), 4500); r = await ev(pk);
  chk(office.join() === 'a,c' && mid.includes('다른 문서를 바꾸는 중') && r.t.includes('100001_c.docx'), '오피스 변환은 한 번에 하나, 지나간 것은 안 바꿈', { office, mid, r });
} catch (e) { fail++; console.log('FAIL 실행 오류', e.stack); }
console.log(`\n${pass}/${pass + fail}`); ch.kill(); srv.close(); process.exit(fail ? 1 : 0);
