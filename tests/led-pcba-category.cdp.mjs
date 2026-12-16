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
const shot = async n => { await ev(`document.querySelectorAll('[id^="app-user"]').forEach(e=>{if(getComputedStyle(e).position==='fixed')e.style.display='none'})`); if (process.env.SHOT) writeFileSync(join(process.env.SHOT, n + '.png'), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64')); };
try {
  let t; for (let i = 0; i < 40 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.enable');
  // 저장된 메뉴 순서(LED PCBA 가 없던 때, 사람이 AD BD 를 맨 앞으로 옮긴 PC)
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_storage_backend','drive'); localStorage.setItem('gantt_elecview_order_v1', JSON.stringify(['adbd','panel','convbd','cat_BLU','cat_ETC']));` });
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(1500);
  for (let i = 0; i < 80 && !(await ev(`return document.readyState==='complete' && typeof _pcpEnsureView==='function'`)); i++) await sleep(500);   // 스크립트를 다 받을 때까지
  await sleep(5000);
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
  chk(s.mag === 2 && s.reg, '돋보기·＋ 단추 · 구분 등록됨', s); await shot('summary');
  const p = await ev(`switchTab('elecparts'); await new Promise(r=>setTimeout(r,500)); _switchElecView('cat_LED_PCBA'); for(let i=0;i<40&&document.querySelectorAll('#elec-view-cat_LED_PCBA tr').length<6;i++) await new Promise(r=>setTimeout(r,400));
    const v=document.getElementById('elec-view-cat_LED_PCBA'), h=document.getElementById('eh-cat_LED_PCBA-btns'), ids=[...v.querySelectorAll('[id]')].map(e=>e.id);
    const ord=_ddReorder.order('gantt_elecview_order_v1',_getElecDropdownOptions(),o=>o.key).map(o=>o.label), sb=document.getElementById('sb-sub');
    const b=h.querySelector('[data-pcbv-hdr]');
    return {disp:getComputedStyle(v).display,dup:ids.length-new Set(ids).size,rows:v.querySelectorAll('tr').length,ord,nas:_elecNasFolder('cat_LED_PCBA'),vb:h.querySelectorAll('[data-pcbv-hdr]').length,click:!!(b&&b.onclick),sb:sb?sb.innerText:''}`);
  chk(p.disp !== 'none' && p.rows > 5 && p.dup === 0, '비교표가 그려짐(겹친 id 없음)', p);
  chk(p.ord[0] === 'AD BD' && p.ord[p.ord.indexOf('CONV') + 1] === 'LED PCBA', '메뉴 순서를 바꿔 둔 PC 에서도 CONV 바로 아래', p.ord);
  chk(p.nas === 'PARTS/LED PCBA', 'NAS 폴더', p.nas);
  chk(p.vb === 1 && p.click, 'PCB 뷰어 단추 하나, 누를 수 있음', p);
  const f = await ev(`const v=document.getElementById('elec-view-cat_LED_PCBA'); for(let i=0;i<40&&!v.innerText.includes('LED Quantity');i++) await new Promise(r=>setTimeout(r,400)); const o=_getElecDropdownOptions().find(x=>x.key==='cat_LED_PCBA');
    let pr=''; try{ pr=String(_epBuildExtractPrompt('cat_LED_PCBA','x')) }catch(e){ pr='ERR '+e.message }
    return {txt:v.innerText,generic:o.generic,pr}`);
  chk(['LED Quantity', 'LED Driver IC (Model/Qty)', 'PCB Code', 'Control Interface', 'Pin map'].every(x => f.txt.includes(x)) && !f.txt.includes('Key Spec') && !f.generic, '전용 항목으로 그려지고 "기본항목" 꼬리표가 없음', f);
  chk(f.pr.includes('LED Driver IC (Model/Qty)') && f.pr.includes('Customer P/N'), 'AI 추출 요청에도 그 항목이 들어감', f.pr.slice(0, 300));
  const k = await ev(`_switchElecView('tspglass'); await new Promise(r=>setTimeout(r,800)); const b=[...document.querySelectorAll('#eh-tspglass-btns [data-pcbv-hdr]')]; return {n:b.length,t:b[0]&&b[0].textContent,c:!!(b[0]&&b[0].onclick)}`);
  chk(k.n === 1 && /도면뷰어/.test(k.t) && k.c, '기구 구분엔 도면뷰어 단추 하나(누를 수 있음)', k);
  await ev(`_switchElecView('cat_LED_PCBA'); await new Promise(r=>setTimeout(r,800))`); await shot('parts');
  // ── 여러 줄(같은 날 "LED PCBA 줄에 4종 다 적을 수 있게") — 진짜 칸에 적고 change 를 보낸다
  const IN = `const led=()=>[...document.querySelectorAll('#sum-materials-rows-a-0 tr')].filter(t=>/^LED PCBA/.test(t.cells[0].innerText.trim()));
    const put=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}))}; const pn=t=>t.querySelector('[data-field="ktkPn"]');`;
  const m = await ev(`window.__lib={items:['303407','303408','303409','303410'].map((c,i)=>({model:c+'_L'+i,specs:{'Item Code':c,'Part Name':'L'+i},connectors:[],images:[]}))};
    (window._epLibCache=window._epLibCache||{}).cat_LED_PCBA=window.__lib; window.loadElecPartLibrary=async t=>t==='cat_LED_PCBA'?window.__lib:{items:[]};
    tabData.elecCompare={}; tabData.projectModels=[{unitId:'TPR',materials:[{category:'CONVERTER',ktkPn:'300001',description:'C'},{category:'BLU',ktkPn:'300002',description:'B'},{category:'MY',ktkPn:'300005',description:'M'}]}];
    tabData.projectMaterials=[]; populateTabData(); switchTab('summary'); await new Promise(r=>setTimeout(r,800)); ${IN}
    put(pn(led()[0]),'303407, 303408 303409'); await new Promise(r=>setTimeout(r,200)); const three=led().map(t=>pn(t).value);
    led()[0].querySelector('button[title="이 구분 한 줄 더"]').click(); await new Promise(r=>setTimeout(r,200)); const four=led().length;
    const emptySaved=collectMaterialRows(false,0).filter(r=>r.category==='LED PCBA').length;
    put(pn(led()[3]),'303410'); await new Promise(r=>setTimeout(r,1500)); collectTabData();
    const saved=JSON.parse(JSON.stringify(tabData.projectModels[0].materials)); populateTabData(); await new Promise(r=>setTimeout(r,500));
    const L=[...document.querySelectorAll('#sum-materials-rows-a-0 tr')].map(t=>t.cells[0].innerText.trim()+':'+pn(t).value);
    led()[0].scrollIntoView({block:'center'});
    return {three,four,emptySaved,L,other:saved.filter(r=>r.ktkPn&&r.category!=='LED PCBA').map(r=>r.category+':'+r.ktkPn).join(),sel:(tabData.elecCompare.cat_LED_PCBA||{}).selectedModels,doc:(_dgCollect().materials||[]).filter(x=>x.cat==='LED PCBA').map(x=>x.pn)}`);
  chk(m.three.join() === '303407,303408,303409', '한 칸에 코드 셋을 이어 적으면 세 줄로', m);
  chk(m.four === 4 && m.emptySaved === 3, '＋ 로 한 줄 더 · 빈 줄은 저장 안 됨', m);
  chk(m.L.slice(5).join() === 'CONVERTER:300001,LED PCBA:303407,LED PCBA:303408,LED PCBA:303409,LED PCBA:303410', '저장했다 다시 열어도 CONVERTER 아래 네 줄', m.L);
  chk(m.other === 'CONVERTER:300001,BLU:300002,MY:300005', '다른 구분 값은 그대로', m.other);
  chk((m.sel || []).length === 4, '주요부품 비교표에 네 열 자동 등록', m.sel);
  chk(m.doc.join() === '303407,303408,303409,303410', '문서의 주요 자재에도 네 줄', m.doc); await shot('multi');
  const d = await ev(`${IN} led()[1].querySelector('button[title="이 행 삭제"]').click(); await new Promise(r=>setTimeout(r,200)); return led().map(t=>pn(t).value)`);
  chk(d.join() === '303407,303409,303410', '가운데 줄만 지워짐', d);
  // 반대 방향 — 비교표에 새로 넣은 부품을 "한 줄 더 넣기"
  const r = await ev(`window._mpsAskForKey('cat_LED_PCBA','303408_L1'); await new Promise(r=>setTimeout(r,600)); const s=document.querySelector('#mps-ask-box select'); const o=s?[...s.options].map(x=>x.textContent):[]; s.value='fill';
    document.querySelector('#mps-ask-box [data-mps-act="apply"]').click(); await new Promise(r=>setTimeout(r,500)); ${IN} return {o,v:led().map(t=>pn(t).value)}`);
  chk(r.o.includes('한 줄 더 넣기') && r.v.slice().sort().join() === '303407,303408,303409,303410', '비교표에서 넣으면 바꾸지 않고 한 줄 더', r);
  await ev(`switchTab('elecparts'); _switchElecView('cat_LED_PCBA'); await new Promise(r=>setTimeout(r,2000));`); await shot('multiparts');
  // ＋ 추가 창으로 네 열 넣기
  const g = await ev(`tabData.elecCompare={cat_LED_PCBA:{selectedModels:[],autoSeeded:[],notes:{}}}; tabData.projectModels[0].materials=[]; populateTabData(); await renderElecCompareTab('cat_LED_PCBA'); await new Promise(r=>setTimeout(r,500));
    for(let i=0;i<4;i++){ await elecCompareOpenAddModal('cat_LED_PCBA'); await new Promise(r=>setTimeout(r,700)); const b=[...document.querySelectorAll('#ep-add-box tr')].find(t=>t.innerText.includes(window.__lib.items[i].specs['Item Code'])); const btn=b&&[...b.querySelectorAll('td')].find(x=>/추가/.test(x.textContent)); if(btn)btn.click(); await new Promise(r=>setTimeout(r,900)); const c=document.querySelector('#mps-ask-box [data-mps-act="cancel"]'); if(c)c.click(); await new Promise(r=>setTimeout(r,200)); }
    return tabData.elecCompare.cat_LED_PCBA.selectedModels`);
  chk(g.length === 4, '추가 창에서 넣어도 네 열', g);
  // METAL·MOLD 도 여러 줄(오른쪽 표)
  const mm = await ev(`window.__lib2={items:[]}; tabData.elecCompare={}; tabData.projectModels=[{unitId:'TPR',materials:[{category:'POWER',ktkPn:'300010'},{category:'METAL',ktkPn:'300011',description:'Base'},{category:'DIE CAST',ktkPn:'300012'},{category:'ETC',ktkPn:'300013'}]}];
    tabData.projectMaterials=[]; populateTabData(); switchTab('summary'); await new Promise(r=>setTimeout(r,800));
    const R=()=>[...document.querySelectorAll('#sum-materials-rows-b-0 tr')], of=c=>R().filter(t=>t.cells[0].innerText.trim()===c), pn=t=>t.querySelector('[data-field="ktkPn"]'), put=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}))};
    put(pn(of('METAL')[0]),'300011 400001 400002'); await new Promise(r=>setTimeout(r,200)); put(pn(of('MOLD')[0]),'500001,500002'); await new Promise(r=>setTimeout(r,1500));
    collectTabData(); populateTabData(); await new Promise(r=>setTimeout(r,500)); of('METAL')[0].scrollIntoView({block:'center'});
    return {R:R().map(t=>t.cells[0].innerText.trim()+':'+pn(t).value),desc:of('METAL').map(t=>t.querySelector('[data-field="description"]').value),one:document.querySelectorAll('#sum-materials-rows-b-0 button[title="이 구분 한 줄 더"]').length,sel:['cat_METAL','cat_MOLD'].map(k=>((tabData.elecCompare[k]||{}).selectedModels||[]).length)}`);
  chk(mm.R.join() === 'BLU:,POWER:300010,METAL:300011,METAL:400001,METAL:400002,MOLD:500001,MOLD:500002,DIE CAST:300012,PACKING:,ETC:300013', 'METAL 세 줄·MOLD 두 줄, 저장 뒤에도 자리 그대로', mm.R);
  chk(mm.desc[0] === 'Base' && mm.one === 5, '첫 줄 설명 유지 · 오른쪽 표 ＋ 다섯(METAL·MOLD·DIE CAST·PACKING·ETC)', mm);
  chk(mm.sel.join() === '3,2', '주요부품 METAL·MOLD 비교표에도 자동 등록', mm.sel); await shot('metal');
  const et = await ev(`const R=()=>[...document.querySelectorAll('#sum-materials-rows-b-0 tr')], of=c=>R().filter(t=>t.cells[0].innerText.trim()===c), pn=t=>t.querySelector('[data-field="ktkPn"]'), put=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}))};
    put(pn(of('DIE CAST')[0]),'300012 600001'); await new Promise(r=>setTimeout(r,200)); put(pn(of('PACKING')[0]),'700001 700002'); await new Promise(r=>setTimeout(r,200)); put(pn(of('ETC')[0]),'300013 800001 800002'); await new Promise(r=>setTimeout(r,200));
    addMaterialRow(0); await new Promise(r=>setTimeout(r,200)); const c=[...document.querySelectorAll('[id^="sum-materials-rows-"][id$="-0"] input[type=text][data-field="category"]')][0]; c.value='MY'; pn(c.closest('tr')).value='900001'; await new Promise(r=>setTimeout(r,1200));
    collectTabData(); populateTabData(); await new Promise(r=>setTimeout(r,500)); const name=t=>t.cells[0].innerText.trim()||t.cells[0].querySelector('input').value; of('ETC')[0].scrollIntoView({block:'center'});
    const L=[...document.querySelectorAll('#sum-materials-rows-a-0 tr')].map(t=>name(t)+':'+pn(t).value), A=R().map(t=>name(t)+':'+pn(t).value);
    of('ETC')[1].querySelector('button[title="이 행 삭제"]').click(); await new Promise(r=>setTimeout(r,200)); return {L,A,etc:of('ETC').map(t=>pn(t).value)}`);
  chk(et.A.join() === 'BLU:,POWER:300010,METAL:300011,METAL:400001,METAL:400002,MOLD:500001,MOLD:500002,DIE CAST:300012,DIE CAST:600001,PACKING:700001,PACKING:700002,ETC:300013,ETC:800001,ETC:800002' && et.L[7] === 'MY:900001', 'DIE CAST·PACKING·ETC 여러 줄, ETC 는 맨 아래, 직접 추가한 구분도 유지', et);
  chk(et.etc.join() === '300013,800002', 'ETC 가운데 줄만 지워짐', et.etc); await shot('etc');
} catch (e) { fail++; console.log('FAIL', e.message); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
