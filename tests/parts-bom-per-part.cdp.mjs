// 🧱 (2026-12-17) 주요부품 — BOM 을 부품마다 저장 · 머리글에 모델 이름(TPR) · SPEC 칸 바로 수정. 진짜 앱을 헤드리스 크롬에(저장소 drive, 가짜는 공용 라이브러리 읽기·쓰기와 SAP fetch).
// 실행: node tests/parts-bom-per-part.cdp.mjs   (정적 서버 필요 — BASE, 기본 http://localhost:8934 · SHOT=폴더 면 화면 저장)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8934', port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'pbom-')), '--window-size=1920,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, pass = 0, fail = 0; const wait = new Map();
const chk = (c, l, x) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' — ' + JSON.stringify(x))); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: '(async()=>{' + e + '})()', returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails)); return r.result.result.value; };
const shot = async n => { if (process.env.SHOT) writeFileSync(join(process.env.SHOT, n + '.png'), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64')); };
const click = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
const key = async (k, code) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code, ...(k === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) }); };
// SPEC 칸을 진짜 마우스로 누르고 글자를 넣는다
const CELL = (t, m, f) => `[...document.querySelectorAll('td[data-sp-cell],td[data-sp-lock]')].find(e=>{const k=JSON.parse(e.getAttribute('data-sp-cell')||e.getAttribute('data-sp-lock'));return k[0]==='${t}'&&k[1].startsWith('${m}')&&k[2]==='${f}'})`;
const open = async (t, m, f) => { const p = await ev(`const e=${CELL(t, m, f)}; e.scrollIntoView({block:'center'}); await new Promise(r=>setTimeout(r,200)); const r=e.getBoundingClientRect(); return [r.left+r.width/2,r.top+r.height/2]`); await click(p[0], p[1]); await sleep(150); };
try {
  let t; for (let i = 0; i < 40 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_storage_backend','drive');` });
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(1500);
  for (let i = 0; i < 80 && !(await ev(`return document.readyState==='complete' && typeof _pcpEnsureView==='function'`)); i++) await sleep(500);
  await sleep(5000);
  await ev(`const hide=()=>document.querySelectorAll('[id^="app-user"]').forEach(e=>{if(getComputedStyle(e).position==='fixed')e.style.display='none'}); hide(); setInterval(hide,200);
    window.saveToGoogleDrive=async()=>{}; window.alert=m=>{window.__alert=m}; window.confirm=()=>true;
    // 공용 라이브러리 = 메모리 속 '서버' 한 벌. 읽기는 늘 복사본(진짜와 같은 캐시 규칙)
    window.__srv={cat_LED_PCBA:{items:['303407','303408','303409','303410'].map((c,i)=>({model:c+'_L'+i,specs:{'Item Code':c,'Part Name':'LEG2600'+(i+4),'LED Quantity':'10'},connectors:[{name:'J1'}],images:[]}))},
      adbd:{items:[{model:'502574_ADA',specs:{'Item Code':'502574','Part Name':'ADA'},connectors:[],images:[]}]}, panel:{panels:[{model:'303222_PNL',brand:'X',specs:{'Panel Brand':'X'}}]}};
    const cp=o=>JSON.parse(JSON.stringify(o)); window._epLibCache={}; window.__writes=0;
    window.loadElecPartLibrary=async t=>_epLibCache[t]||(_epLibCache[t]=cp(__srv[t]||{items:[]})); window.loadPanelLibrary=async()=>_epLibCache.panel||(_epLibCache.panel=cp(__srv.panel));
    window.upsertElecPartLibraryEntry=async(t,e)=>{__writes++; if(!window.__drop){const a=__srv[t].items; a[a.findIndex(x=>x.model===e.model)]=cp(e);} delete _epLibCache[t]; return true};
    window.upsertPanelLibraryEntry=async e=>{const a=__srv.panel.panels; a[a.findIndex(x=>x.model===e.model)]=cp(e); delete _epLibCache.panel; return true};
    const f0=window.fetch; window.__sap=[]; window.__gate=null;
    window.fetch=async(u,o)=>{u=String(u&&u.url||u); if(u.includes('/sap-bom?')){const m=u.match(/material=(\\d+)/)[1]; __sap.push(m); if(window.__gate) await window.__gate; return new Response(JSON.stringify({ok:true,source:'grid',text:'M'+m,layoutApplied:true}))} if(u.includes('127.0.0.1:5000')) return new Response('{}',{status:404}); return f0(u,o)};
    window._bomParseSapText=x=>({rows:[{_level:1,IDNRK:'9'+x.slice(2),OJTXP:'PART OF '+x,MENGE:'1',EBORT:'L1'}],cols:['EBORT'],parent:{IDNRK:x.slice(1),OJTXP:'TOP '+x},totals:{},hierarchyOk:true}); window._bomEnrichFromZmm009=async()=>({});
    tabData.projectModels=[{unitId:'MVD',materials:[]},{unitId:'TVD',materials:[]},{unitId:'TPR',materials:['303407','303408','303409','303410'].map(c=>({category:'LED PCBA',ktkPn:c,description:''}))}];
    tabData.projectMaterials=[]; tabData.elecCompare={cat_LED_PCBA:{selectedModels:['303407_L0','303408_L1','303409_L2','303410_L3'],notes:{}},adbd:{selectedModels:['502574_ADA'],notes:{}}};
    tabData.panelCompare={selectedModels:['303222_PNL'],notes:{}};
    // 옛 저장 모양(구분마다 하나)
    tabData.elecBomByType={cat_LED_PCBA:{material:'303408',rows:[{_level:1,IDNRK:'111111',OJTXP:'OLD'}],cols:['EBORT'],fetchedAt:'2026-12-01T00:00:00Z',notes:{'111111':'옛 비고'},locations:{},hierarchyOk:true},adbd:{material:'303412',rows:[{_level:1,IDNRK:'222222',OJTXP:'AD'}],cols:['EBORT'],fetchedAt:'2026-12-01T00:00:00Z',hierarchyOk:true}};
    delete tabData.elecBomPick; populateTabData(); switchTab('elecparts'); await new Promise(r=>setTimeout(r,500)); _switchElecView('cat_LED_PCBA');
    for(let i=0;i<40&&!document.querySelector('#ep-cat_LED_PCBA-thead [data-ep-remove]');i++) await new Promise(r=>setTimeout(r,200)); await new Promise(r=>setTimeout(r,800));`);
  // ── 머리글
  const h = await ev(`const th=[...document.querySelectorAll('#ep-cat_LED_PCBA-thead th')].slice(1,5); return th.map(x=>({u:[...x.querySelectorAll('[data-ep-unit]')].map(b=>b.textContent),h:x.offsetHeight,same:Math.abs(x.querySelector('span').getBoundingClientRect().top-(x.querySelector('[data-ep-unit]')||x).getBoundingClientRect().top)<8,gap:x.querySelector('[data-ep-remove]').getBoundingClientRect().bottom-x.querySelector('span').getBoundingClientRect().top-4}))`);
  chk(h.every(x => x.u.join() === 'TPR'), '배지가 #3 이 아니라 모델 이름 TPR', h);
  chk(h.every(x => x.same) && h.every(x => x.gap < 34), '이름과 배지가 한 줄 — 머리글 두 줄', h); await shot('head');
  // ── BOM
  const S = `const P=()=>[...document.querySelectorAll('#ep-bom-parts [data-bom-part]')].map(b=>b.textContent); const T=()=>document.getElementById('ep-bom-body').innerText; const W=n=>new Promise(r=>setTimeout(r,n));`;
  const b1 = await ev(`${S} _elecBomOpen('cat_LED_PCBA'); await W(500); return {P:P(),T:T(),mat:document.getElementById('ep-bom-material').value,keys:Object.keys(tabData.elecBomByType)}`);
  chk(b1.P.length === 4 && b1.mat === '303408' && /OLD/.test(b1.T), '부품 4개가 칩으로, 옛 BOM 은 그 부품(303408) 것으로 옮겨져 열림', b1);
  chk(b1.P.filter(x => /미조회/.test(x)).length === 3, '조회 안 한 3개는 미조회 표시', b1.P);
  const b2 = await ev(`${S} for(const c of ['303407','303409']){document.querySelector('[data-bom-part="'+c+'"]').click(); await W(100); document.getElementById('ep-bom-fetch-btn').click(); await W(400)}
    const last=T(); const r={}; for(const c of ['303407','303408','303409']){document.querySelector('[data-bom-part="'+c+'"]').click(); await W(100); r[c]=T()+'|'+document.getElementById('ep-bom-meta').innerText+'|'+document.getElementById('ep-bom-material').value}
    return {r,last,sap:__sap,n:_elecBomParts('cat_LED_PCBA').filter(p=>p.st).length,note:tabData.elecBomByType['cat_LED_PCBA@303408'].notes['111111']}`);
  chk(b2.n === 3 && /M303407/.test(b2.r['303407']) && /OLD/.test(b2.r['303408']) && /M303409/.test(b2.r['303409']), '부품마다 따로 저장되고 골라 볼 수 있음', b2);
  chk(b2.sap.join() === '303407,303409' && b2.note === '옛 비고', '고르기는 SAP 조회 없이 · 옛 비고 유지', b2); await shot('bom');
  const b3 = await ev(`${S} document.querySelector('[data-bom-part="303410"]').click(); await W(150); const empty={T:T(),meta:document.getElementById('ep-bom-meta').innerText};
    let go; __gate=new Promise(r=>go=r); document.getElementById('ep-bom-fetch-btn').click(); await W(100); document.querySelector('[data-bom-part="303407"]').click(); go(); await W(500); __gate=null;
    return {empty,T:T(),n:tabData.elecBomByType['cat_LED_PCBA@303410'].material,st:document.getElementById('ep-bom-status').innerText}`);
  chk(/아직 조회한/.test(b3.empty.T) && !b3.empty.meta.trim(), '조회 안 한 부품엔 앞 부품의 정보 줄이 안 남음', b3);
  chk(/M303407/.test(b3.T) && b3.n === '303410' && !b3.st, '받는 중에 다른 부품을 골라도 제자리에 저장', b3);
  const b4 = await ev(`${S} _elecBomClose(); _switchElecView('adbd'); await W(1200); _elecBomOpen('adbd'); await W(400); const a={P:P(),mat:document.getElementById('ep-bom-material').value};
    const x=document.querySelector('[data-bom-drop="303412"]'); x.click(); await W(200); const after=P(); _elecBomClose();
    const j=JSON.parse(JSON.stringify(tabData)); return {a,after,keys:Object.keys(j.elecBomByType).sort(),pick:j.elecBomPick}`);
  chk(b4.a.P.length === 2 && b4.a.mat === '303412' && b4.after.length === 1, '비교표에 없는 부품의 옛 BOM 도 보이고 ✕ 로 지움', b4);
  chk(b4.keys.join() === 'cat_LED_PCBA@303407,cat_LED_PCBA@303408,cat_LED_PCBA@303409,cat_LED_PCBA@303410', '저장 모양(부품마다 하나)', b4);
  // ── SPEC 칸 바로 수정(진짜 마우스·키보드)
  await ev(`_switchElecView('cat_LED_PCBA'); await new Promise(r=>setTimeout(r,1500)); __writes=0; tabData.elecCompareChangeLog={};`);
  const G = f => `const s=__srv.cat_LED_PCBA.items[0]; const c=${CELL('cat_LED_PCBA', '303407', f)};`;
  await open('cat_LED_PCBA', '303407', 'LED Quantity'); await shot('edit'); await send('Input.insertText', { text: '24' }); await key('Enter', 13); await sleep(600);
  let r = await ev(`${G('LED Quantity')} return {srv:s.specs['LED Quantity'],conn:s.connectors.length,cell:c.textContent,log:(tabData.elecCompareChangeLog.cat_LED_PCBA||[]).map(l=>l.oldVal+'>'+l.newVal),w:__writes}`);
  chk(r.srv === '24' && r.cell === '24' && r.conn === 1 && r.w === 1, '칸을 눌러 고치고 Enter → 공용 값에 저장(핀맵 등 다른 값은 그대로)', r);
  chk(r.log.join() === '10>24', '변경 이력에 옛 값이 남음', r);
  await open('cat_LED_PCBA', '303407', 'LED Quantity'); await send('Input.insertText', { text: '99' }); await key('Escape', 27); await sleep(300);
  await open('cat_LED_PCBA', '303407', 'LED Quantity'); await key('Enter', 13); await sleep(300);
  r = await ev(`${G('LED Quantity')} return {srv:s.specs['LED Quantity'],cell:c.textContent,w:__writes}`);
  chk(r.srv === '24' && r.cell === '24' && r.w === 1, 'Esc 는 취소 · 안 바꾸면 저장 안 함', r);
  await open('cat_LED_PCBA', '303407', 'LED Quantity'); await ev(`__srv.cat_LED_PCBA.items[0].specs['LED Quantity']='30'`); await send('Input.insertText', { text: '50' }); await key('Enter', 13); await sleep(600);
  r = await ev(`${G('LED Quantity')} return {srv:s.specs['LED Quantity'],cell:c.textContent,w:__writes}`);
  chk(r.srv === '30' && r.cell === '30' && r.w === 1, '그 사이 남이 바꾼 값은 안 덮고 최신 값을 보여 줌', r);
  await ev(`__drop=true`); await open('cat_LED_PCBA', '303407', 'LED Quantity'); await send('Input.insertText', { text: '60' }); await key('Enter', 13); await sleep(600);
  r = await ev(`${G('LED Quantity')} __drop=false; return {cell:c.textContent}`);
  chk(r.cell === '30', '쓰기가 안 먹었으면 저장됐다고 하지 않음', r);
  await open('cat_LED_PCBA', '303407', 'Part Name'); r = await ev(`return document.querySelectorAll('td[data-sp-cell] textarea,td[data-sp-lock] textarea').length`);
  chk(r === 0, 'Item Code·Part Name 은 여기서 안 열림(✏️ 창에서만)', r);
  // PANEL 도 같은 방식
  await ev(`_switchElecView('panel'); await new Promise(r=>setTimeout(r,1800));`);
  await open('panel', '303222', 'Panel Brand'); await send('Input.insertText', { text: 'LG' }); await key('Enter', 13); await sleep(600);
  r = await ev(`const p=__srv.panel.panels[0]; return {b:p.brand,s:p.specs['Panel Brand'],log:(tabData.panelCompareChangeLog||[]).length}`);
  chk(r.b === 'LG' && r.s === 'LG' && r.log > 0, 'PANEL 비교표도 같은 방식', r);
  const errs = await ev(`return window.__alert||''`); chk(!errs, '경고창 없음', errs);
} catch (e) { fail++; console.log('FAIL 예외 — ' + e.message); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
