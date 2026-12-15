// 🔆 (2026-12-15) 주요자재·주요부품 구분 LED PCBA(CONVERTER 아래) — 진짜 앱을 헤드리스 크롬에 띄워 본다(저장소 drive, NAS 안 붙음, 가짜는 라이브러리 읽기 하나).
// 실행: node tests/led-pcba-category.cdp.mjs   (정적 서버 필요 — BASE, 기본 http://localhost:8934 · SHOT=폴더 면 화면 저장)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8934', port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'led-')), '--window-size=1440,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, pass = 0, fail = 0; const wait = new Map();
const chk = (c, l, x) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' — ' + JSON.stringify(x))); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: '(async()=>{' + e + '})()', returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
const shot = async n => { if (process.env.SHOT) writeFileSync(join(process.env.SHOT, n + '.png'), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64')); };
try {
  let t; for (let i = 0; i < 40 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.enable');
  // 저장된 메뉴 순서(LED PCBA 가 없던 때, 사람이 AD BD 를 맨 앞으로 옮긴 PC)
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_storage_backend','drive'); localStorage.setItem('gantt_elecview_order_v1', JSON.stringify(['adbd','panel','convbd','cat_BLU','cat_ETC']));` });
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(9000);
  await ev(`document.querySelectorAll('[id^="app-user"]').forEach(e=>{if(getComputedStyle(e).position==='fixed')e.style.display='none'});
    window.saveToGoogleDrive=async()=>{}; window.loadElecPartLibrary=async()=>({parts:[]});
    tabData.projectModels=[{unitId:'',materials:[['PANEL','303222'],['CONVERTER','300001'],['BLU','300002'],['LED PCBA','300003'],['ETC','300004'],['MY','300005']].map(a=>({category:a[0],ktkPn:a[1],description:'D '+a[1],cost:'',useForAnalysis:false}))}];
    tabData.projectMaterials=[]; populateTabData(); switchTab('summary'); await new Promise(r=>setTimeout(r,800));`);
  const s = await ev(`const g=x=>[...document.querySelectorAll('#sum-materials-rows-'+x+'-0 tr')].map(t=>(t.cells[0].innerText.trim()||t.cells[0].querySelector('input').value));
    const led=[...document.querySelectorAll('#sum-materials-rows-a-0 tr')].find(t=>/LED PCBA/.test(t.cells[0].innerText)); if(led) led.scrollIntoView({block:'center'});
    return {L:g('a'),R:g('b'),rows:collectMaterialRows(false,0).filter(r=>r.ktkPn).map(r=>r.category+':'+r.ktkPn),mag:led?led.querySelectorAll('button').length:-1,reg:!!ELEC_PART_TYPES.cat_LED_PCBA}`);
  chk(s.L.indexOf('LED PCBA') === s.L.indexOf('CONVERTER') + 1, 'Summary 주요자재: CONVERTER 바로 아래', s);
  chk(s.L.concat(s.R).filter(x => x === 'LED PCBA').length === 1, '손으로 넣어 둔 LED PCBA 줄은 고정 줄로 합쳐짐(한 줄)', s);
  chk(s.rows.join() === 'PANEL:303222,CONVERTER:300001,LED PCBA:300003,BLU:300002,ETC:300004,MY:300005', '옛 프로젝트의 다른 구분 값이 안 밀림', s.rows);
  chk(s.mag === 1 && s.reg, '돋보기 단추 · 구분 등록됨', s); await shot('summary');
  const p = await ev(`switchTab('elecparts'); await new Promise(r=>setTimeout(r,500)); _switchElecView('cat_LED_PCBA'); await new Promise(r=>setTimeout(r,1500));
    const v=document.getElementById('elec-view-cat_LED_PCBA'), h=document.getElementById('eh-cat_LED_PCBA-btns'), ids=[...v.querySelectorAll('[id]')].map(e=>e.id);
    const ord=_ddReorder.order('gantt_elecview_order_v1',_getElecDropdownOptions(),o=>o.key).map(o=>o.label), sb=document.getElementById('sb-sub');
    const b=h.querySelector('[data-pcbv-hdr]');
    return {disp:getComputedStyle(v).display,dup:ids.length-new Set(ids).size,rows:v.querySelectorAll('tr').length,ord,nas:_elecNasFolder('cat_LED_PCBA'),vb:h.querySelectorAll('[data-pcbv-hdr]').length,click:!!(b&&b.onclick),sb:sb?sb.innerText:''}`);
  chk(p.disp !== 'none' && p.rows > 5 && p.dup === 0, '비교표가 그려짐(겹친 id 없음)', p);
  chk(p.ord[0] === 'AD BD' && p.ord[p.ord.indexOf('CONV') + 1] === 'LED PCBA', '메뉴 순서를 바꿔 둔 PC 에서도 CONV 바로 아래', p.ord);
  chk(p.nas === 'PARTS/LED PCBA', 'NAS 폴더', p.nas);
  chk(p.vb === 1 && p.click, '도면뷰어 단추 하나, 누를 수 있음', p);
  const f = await ev(`const v=document.getElementById('elec-view-cat_LED_PCBA'); const o=_getElecDropdownOptions().find(x=>x.key==='cat_LED_PCBA');
    let pr=''; try{ pr=String(_epBuildExtractPrompt('cat_LED_PCBA','x')) }catch(e){ pr='ERR '+e.message }
    return {txt:v.innerText,generic:o.generic,pr}`);
  chk(['LED Quantity', 'LED Driver IC (Model/Qty)', 'PCB Code', 'Control Interface', 'Pin map'].every(x => f.txt.includes(x)) && !f.txt.includes('Key Spec') && !f.generic, '전용 항목으로 그려지고 "기본항목" 꼬리표가 없음', f);
  chk(f.pr.includes('LED Driver IC (Model/Qty)') && f.pr.includes('Customer P/N'), 'AI 추출 요청에도 그 항목이 들어감', f.pr.slice(0, 300));
  const k = await ev(`_switchElecView('tspglass'); await new Promise(r=>setTimeout(r,800)); return document.querySelectorAll('#eh-tspglass-btns [data-pcbv-hdr]').length`);
  chk(k === 0, '보드가 아닌 구분엔 죽은 도면뷰어 단추가 안 생김', k);
  await ev(`_switchElecView('cat_LED_PCBA'); await new Promise(r=>setTimeout(r,800))`); await shot('parts');
} catch (e) { fail++; console.log('FAIL', e.message); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
