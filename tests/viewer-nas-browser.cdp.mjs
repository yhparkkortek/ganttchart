// 📁 (2026-12-23) 회로·기구뷰어의 NAS 탐색기·저장 위치 — 진짜 앱을 헤드리스 크롬에(저장소 drive, 가짜는 백엔드 fetch·저장·confirm 경계).
// 실행: BASE=http://localhost:8934 node tests/viewer-nas-browser.cdp.mjs   (SHOT=폴더 면 화면 저장)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8934', port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'vnb-')), '--window-size=1440,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, pass = 0, fail = 0; const wait = new Map();
const chk = (c, l, x) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' — ' + JSON.stringify(x))); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: '(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)); const $=s=>document.querySelector(s);' + e + '})()', returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
const click = async sel => {   // 진짜 마우스 — 그 자리에 실제로 그 단추가 있어야 눌린다
  const p = await ev(`const e=${sel}; if(!e) return null; e.scrollIntoView({block:'nearest'}); const r=e.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2, t=document.elementFromPoint(x,y); return {x,y,hit:!!t&&(t===e||e.contains(t))}`);
  if (!p || !p.hit) { chk(false, '누를 수 있는 자리: ' + sel, p); return; }
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await sleep(500);
};
const shot = async n => { if (process.env.SHOT) writeFileSync(join(process.env.SHOT, n + '.png'), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64')); };
const row = n => `[...document.querySelectorAll('#ds-pick-body .ds-row')].find(r=>r.dataset.name===${JSON.stringify(n)})`;
const dd = n => `[...document.querySelectorAll('#pick-dd-pop [data-pick-dd]')][${n}]`;
try {
  let t; for (let i = 0; i < 40 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_storage_backend','drive');` });
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(1500);
  for (let i = 0; i < 80 && !(await ev(`return document.readyState==='complete' && !!window._bomPlacementInternals && !!window._dsOpenExplorer`)); i++) await sleep(500);
  await sleep(4000);
  await ev(`document.querySelectorAll('[id^="app-user"]').forEach(e=>{if(getComputedStyle(e).position==='fixed')e.style.display='none'}); window.saveToGoogleDrive=async()=>{};
    window.__open=[]; window.__del=[]; window.__asks=[]; window.confirm=m=>{__asks.push(m);return true}; window._dgUploadBlob=async()=>({ok:true,name:'x'}); window._dsDelete=async(f,n)=>{__del.push(f+'/'+n)}; window._dsOpenNative=async(f,n)=>{__open.push('native:'+f+'/'+n);return true};
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.__clip=s}},configurable:true});
    const FS={'PARTS/AD BD/PHOTOS':['a.pdf','top.gbr','bot.gbr','hole.drl','note.hwp'],'PARTS/AD BD':[],'PARTS':[],'DOCUMENT':['z.pdf']}, DIR={'PARTS/AD BD':['PHOTOS'],'PARTS':['AD BD']};
    const J=o=>new Response(JSON.stringify(o),{status:200,headers:{'Content-Type':'application/json'}}), of=window.fetch;
    window.fetch=async(u,o)=>{u=String(u&&u.url||u); if(!u.includes('127.0.0.1:5000')) return of(u,o); const q=new URL(u).searchParams;
      if(u.includes('/doc/config')) return J({ok:true,configured:true,reachable:true,root:'\\\\\\\\srv\\\\share\\\\lib\\\\',folders:['PARTS']});
      if(u.includes('/doc/list')){const f=q.get('folder'); return J(FS[f]?{ok:true,files:FS[f].map((n,i)=>({name:n,size:100+i,mtime:'2026-01-01'})),dirs:(DIR[f]||[]).map(n=>({name:n}))}:{ok:true,files:[],dirs:[],missing:true});}
      if(u.includes('/open-folder')){__open.push(JSON.parse(o.body).path);return J({ok:true});}
      if(u.includes('/doc/get')) return new Response('',{status:404}); return J({});};
    window.loadElecPartLibrary=async()=>({items:[{model:'100001_BD',files:[],images:[]}]});
    await bomPlacementOpenPart({type:'adbd',model:'100001_BD',files:[]}); await W(500);`);
  let r = await ev(`return {folder:_bpPartState&&true, txt:$('#bp-right').innerText, nas:document.querySelectorAll('#bp-right [data-bp-act="nas"]').length}`);
  chk(r.nas === 2 && /올리면 저장되는 곳: PARTS ▸ .+ ▸ PHOTOS/.test(r.txt), '빈 회로뷰어: 📁 NAS 단추 + 저장되는 곳', r);
  const pf = (/저장되는 곳: (.+)/.exec(r.txt) || [])[1].split(' ▸ ').join('/'); chk(pf === 'PARTS/AD BD/PHOTOS', '저장 폴더', pf); await shot('1-empty');
  await click(`$('#bp-right [data-bp-act="nas"]')`);
  r = await ev(`const z=$('#ds-pick-box').getBoundingClientRect(); return {tabs:[...document.querySelectorAll('#ds-pick-tabs .ds-tab')].map(e=>e.dataset.f), rows:[...document.querySelectorAll('#ds-pick-body .ds-row')].map(e=>e.dataset.name), title:$('#ds-pick-title').textContent}`);
  chk(r.rows.length === 5 && r.tabs.join() === 'PARTS/AD BD/PHOTOS,PARTS/AD BD,PARTS,DOCUMENT', '탐색기가 뷰어 앞에 그 폴더로 열림', r); await shot('2-browser');
  await click(`$('#ds-pick-copy')`); chk(await ev(`return __clip`) === '\\\\srv\\share\\lib\\PARTS\\AD BD\\PHOTOS', '📋 폴더 전체 경로 복사', await ev(`return __clip`));
  await click(`$('#ds-pick-explorer')`); chk((await ev(`return __open`)).at(-1) === '\\\\srv\\share\\lib\\PARTS\\AD BD\\PHOTOS', '📁 윈도우 탐색기로 폴더', await ev(`return __open`));
  await click(row('a.pdf'));
  r = await ev(`const s=_bomPlacementInternals.data().sheets; return {n:s.length, f:s[0]&&s[0].file, shut:$('#ds-pick-modal').style.display, path:($('#bp-right [data-bp-act="nas-path"]')||{}).title, t:($('#bp-right [data-bp-act="nas-path"]')||{}).innerText}`);
  chk(r.n === 1 && r.f.name === 'a.pdf' && r.f.folder === pf && r.f.size === 100 && r.shut === 'none', '파일을 누르면 다시 안 올리고 자료로 등록', r);
  chk(/PARTS\/AD BD\/PHOTOS\/a\.pdf/.test(r.path || '') && /PARTS ▸ AD BD ▸ PHOTOS/.test(r.t), '자료 줄에 저장 위치', r); await shot('3-path');
  await click(`$('#bp-right [data-bp-act="nas-path"]')`); await click(dd(1));
  chk((await ev(`return __open`)).at(-1) === '\\\\srv\\share\\lib\\PARTS\\AD BD\\PHOTOS\\a.pdf', '저장 위치 ▸ 윈도우 탐색기 = 그 파일', await ev(`return __open`));
  await click(`$('#bp-right [data-bp-act="nas-path"]')`); await click(dd(2)); chk(/PHOTOS\\a\.pdf$/.test(await ev(`return __clip`)), '저장 위치 ▸ 전체 경로 복사');
  await click(`$('#bp-right [data-bp-act="nas-path"]')`); await click(dd(0)); await click(row('a.pdf'));
  chk(await ev(`return _bomPlacementInternals.data().sheets.length`) === 1, '이미 등록된 파일은 또 만들지 않음');
  await click(`$('#bp-right [data-bp-act="nas"]')`); await click(row('note.hwp'));
  chk(await ev(`return _bomPlacementInternals.data().sheets.length`) === 1, '볼 수 없는 형식은 등록하지 않고 연결 프로그램으로');
  await click(`$('#bp-right [data-bp-act="nas"]')`); await click(row('top.gbr'));
  r = await ev(`const s=_bomPlacementInternals.data().sheets.at(-1); return {t:s.title,k:s.kind,g:(s.group||[]).map(f=>f.name),ask:__asks.at(-1)}`);
  chk(r.k === 'pcb' && r.g.sort().join() === 'bot.gbr,hole.drl' && /2개 더/.test(r.ask), '거버 층 하나를 고르면 같은 폴더 층을 한 장으로', r);
  await ev(`const s=_bomPlacementInternals.data().sheets.find(x=>x.file.name==='a.pdf'); $('#bp-right .bp-tab-del[data-sid="'+s.id+'"]').click(); await W(600);`);
  r = await ev(`return {n:_bomPlacementInternals.data().sheets.length, del:__del, ask:__asks.at(-1)}`);
  chk(r.n === 1 && !r.del.length && /남깁니다/.test(r.ask), 'NAS 에서 고른 자료는 지워도 NAS 파일은 남김', r);
  await ev(`await _dsOpenExplorer('DOCUMENT/NEW/BOM 부품배치','x.pdf')`); chk((await ev(`return __open`)).at(-1) === '\\\\srv\\share\\lib\\DOCUMENT', '없는 폴더는 있는 위 폴더로', await ev(`return __open`));
  // 기구뷰어(2026-12-23 "기구뷰어도") — 기구 부품 · BOM 부품배치 두 길 모두 같은 단추로 등록까지
  await ev(`await bomPlacementOpenPart({type:'cat_METAL',model:'100002_BRACKET',files:[]}); await W(500);`);
  chk(/기구뷰어/.test(await ev(`return $('#bomplace-box').innerText`)) && /저장되는 곳: PARTS ▸ METAL ▸ PHOTOS/.test(await ev(`return $('#bp-right').innerText`)), '기구 부품: 저장되는 곳');
  const mech = async (l) => { await click(`$('#bp-right [data-bp-act="nas"]')`); await click(`[...document.querySelectorAll('#ds-pick-tabs .ds-tab')].find(e=>e.dataset.f==='DOCUMENT')`); await click(row('z.pdf'));
    const q = await ev(`const s=_bomPlacementInternals.data().sheets.at(-1); return {f:s&&s.file, p:($('#bp-right [data-bp-act="nas-path"]')||{}).innerText}`); chk(q.f && q.f.folder === 'DOCUMENT' && q.f.name === 'z.pdf' && /DOCUMENT/.test(q.p), l, q); };
  await mech('기구 부품: NAS 에서 골라 등록 + 저장 위치');
  await ev(`bomPlacementClose&&bomPlacementClose(); switchTab('bom'); await W(400); $('#bom-place-btn').click(); await W(600);`);
  await mech('BOM 부품배치: NAS 에서 골라 등록 + 저장 위치'); await shot('4-mech');
} catch (e) { chk(false, '하네스 예외', String(e && e.stack || e)); }
console.log(pass + '/' + (pass + fail)); ws && ws.close(); ch.kill(); process.exit(fail ? 1 : 0);
