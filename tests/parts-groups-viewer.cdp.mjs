// 🗂 (2026-12-16) 주요부품 메뉴 묶음(회로·기구·기타) + 기구·기타 부품의 도면뷰어 — 진짜 앱을 헤드리스 크롬에(저장소 drive, 가짜는 라이브러리 읽기·NAS 경계).
// 실행: node tests/parts-groups-viewer.cdp.mjs   (BASE 기본 http://localhost:8934 · SHOT=폴더 면 화면 저장)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8934', port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'pgv-')), '--window-size=1440,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, pass = 0, fail = 0; const wait = new Map();
const chk = (c, l, x) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' — ' + JSON.stringify(x))); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: '(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));' + e + '})()', returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
const shot = async n => { if (process.env.SHOT) writeFileSync(join(process.env.SHOT, n + '.png'), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64')); };
try {
  let t; for (let i = 0; i < 40 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.enable');
  // 사람이 순서를 바꿔 둔 PC — BLU 가 회로 사이에, POWER 가 맨 끝에
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_storage_backend','drive'); localStorage.setItem('gantt_elecview_order_v1', JSON.stringify(['cat_ETC','panel','cat_BLU','adbd','convbd','cat_METAL','cat_POWER']));` });
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(1500);
  for (let i = 0; i < 80 && !(await ev(`return document.readyState==='complete' && typeof _pcpEnsureView==='function' && !!window.pcbViewerBoards`)); i++) await sleep(500);
  await sleep(4000);
  await ev(`document.querySelectorAll('[id^="app-user"]').forEach(e=>{if(getComputedStyle(e).position==='fixed')e.style.display='none'}); window.saveToGoogleDrive=async()=>{};
    window.__puts=[]; window._dsPut=async(f,file)=>{window.__puts.push(f+'|'+file.name);return {ok:true}};
    window._dsList=async f=>({files:f==='PARTS/PANEL'?[{name:'A043FAN01.0_spec.pdf',size:10,mtime:'2026'}]:f==='PARTS/METAL'?[{name:'133500_BRACKET.dxf',size:10,mtime:'2026'}]:[]});
    const DXF='0\\nSECTION\\n2\\nENTITIES\\n0\\nLINE\\n8\\n0\\n10\\n0\\n20\\n0\\n11\\n100\\n21\\n0\\n0\\nLINE\\n8\\n0\\n10\\n100\\n20\\n0\\n11\\n100\\n21\\n50\\n0\\nENDSEC\\n0\\nEOF\\n';
    const of=window.fetch; window.fetch=async(u,o)=>{u=String(u&&u.url||u); if(u.includes('/doc/get')) return u.includes('.dxf')?new Response(DXF):new Response('',{status:404}); if(u.includes('127.0.0.1:5000')) return new Response('{}',{status:404}); return of(u,o)};
    const P=m=>({model:m,specs:{'Item Code':(m.match(/^\\d{6}/)||['133015'])[0]},connectors:[],images:[],files:[]});
    window.loadPanelLibrary=async()=>({panels:[P('A043FAN01.0')]});
    const L={cat_METAL:['133500_BRACKET','133501_COVER'],cat_ETC:['105240_FOAM'],cat_POWER:['140001_SMPS'],adbd:['303411_AD']}; window.loadElecPartLibrary=async t=>({items:(L[t]||[]).map(P)});
    tabData.panelCompare={selectedModels:['A043FAN01.0'],notes:{},lastAutoSeed:null}; tabData.elecCompare={}; Object.keys(L).forEach(t=>tabData.elecCompare[t]={selectedModels:L[t].slice(),notes:{}});
    tabData.projectMaterials=[{category:'MY PART',ktkPn:'1'}];`);
  const G = `const G=(box,h,i)=>{const o={};let g='';[...box.children].forEach(e=>{if(e.matches(h))o[g=e.textContent.trim()]=[];else if(e.matches(i))(o[g]=o[g]||[]).push(e.getAttribute('data-sub-id')||e.getAttribute('data-dd-id'))});return o};`;
  const m = await ev(`switchTab('elecparts'); await W(700); if(!document.getElementById('sb-sub'))_sbSubToggle('elecparts'); await W(200); ${G}
    const sb=G(document.getElementById('sb-sub'),'.sb-sub-grp','.sb-sub-item'); _toggleElecViewDropdown(); const dd=G(document.getElementById('elec-view-dropdown'),'.dd-grp-head','[data-dd-id]'); return {sb,dd}`);
  const g = m.sb;
  chk(Object.keys(g).join() === '회로 (HW),기구 (ME),기타 (ETC)', '사이드바: 회로·기구·기타 세 묶음이 이 순서로', g);
  chk(g['회로 (HW)'].slice().sort().join() === ['panel', 'cat_SLIM_CUT', 'tspglass', 'touchctrl', 'adbd', 'convbd', 'cat_LED_PCBA', 'cat_POWER'].sort().join(), '회로 여덟 구분', g);
  chk(g['기구 (ME)'].slice().sort().join() === ['cat_BLU', 'cat_METAL', 'cat_MOLD', 'cat_DIE_CAST', 'cat_PACKING'].sort().join(), '기구 다섯 구분', g);
  chk(g['기타 (ETC)'].join() === 'cat_ETC,cat_MY_PART', '기타 = ETC + 사람이 더한 구분', g);
  chk(g['회로 (HW)'][0] === 'panel' && g['회로 (HW)'].indexOf('adbd') < g['회로 (HW)'].indexOf('cat_POWER'), '끌어서 바꾼 순서는 묶음 안에서 유지', g);
  chk(JSON.stringify(m.dd) === JSON.stringify(m.sb), '헤더 드롭다운도 같은 묶음', m.dd); await shot('menu');
  // 다른 묶음으로 끌어 놓으면 제 묶음으로
  const dr = await ev(`document.getElementById('elec-view-dropdown').style.display='none'; const b=document.getElementById('sb-sub'), a=b.querySelector('[data-sub-id="cat_ETC"]'), to=b.querySelector('[data-sub-id="panel"]'); const D=(el,t,y)=>el.dispatchEvent(Object.assign(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:new DataTransfer(),clientY:y||0})));
    const y=to.getBoundingClientRect().top+2; D(a,'dragstart'); D(to,'dragover',y); D(to,'drop',y); D(a,'dragend'); await W(150); ${G} return G(document.getElementById('sb-sub'),'.sb-sub-grp','.sb-sub-item')`);
  chk(dr['기타 (ETC)'] && dr['기타 (ETC)'].includes('cat_ETC') && !dr['회로 (HW)'].includes('cat_ETC'), '다른 묶음에 놓으면 제 묶음으로 되돌아감', dr);
  const btn = await ev(`const o={}; for(const k of _getElecMenuOptions().map(x=>x.key)){_switchElecView(k); await W(120); const b=[...document.querySelectorAll('#eh-'+k+'-btns [data-pcbv-hdr]')]; o[k]=b.length+':'+(b[0]?b[0].textContent.replace(/[^가-힣A-Z ]/g,'').trim():'')} return o`);
  const pcb = ['touchctrl', 'adbd', 'convbd', 'cat_LED_PCBA', 'cat_POWER'];
  chk(Object.keys(btn).length === 15 && Object.keys(btn).every(k => btn[k] === (pcb.includes(k) ? '1:PCB 뷰어' : '1:도면뷰어')), '단추: 회로 다섯은 PCB 뷰어, 나머지는 도면뷰어(하나씩)', btn);
  // PANEL — 비교표 엔진이 다른 구분
  const ST = `const R=()=>({p:(p=>p&&{type:p.type,mech:p.mech,code:p.code,folder:p.folder,sheets:p.pl.sheets.map(s=>s.kind+':'+s.cat+':'+s.title)})(_bpPartState()),title:document.getElementById('bomplace-title').innerText,cats:[...document.querySelectorAll('#bp-right [data-bp-cat-f]')].map(b=>b.getAttribute('data-bp-cat-f')).join(),left:getComputedStyle(document.getElementById('bp-left')).display,acts:[...document.querySelectorAll('#bp-right [data-bp-act]')].map(b=>b.getAttribute('data-bp-act'))});`;
  const pn = await ev(`_switchElecView('panel'); await W(300); document.querySelector('#eh-panel-btns [data-pcbv-hdr]').click(); await W(900); ${ST} return R()`);
  chk(pn.p && pn.p.type === 'panel' && pn.p.mech && pn.p.folder === 'PARTS/PANEL' && pn.p.code === '133015', 'PANEL 도면뷰어가 열림', pn);
  chk(pn.p.sheets.join() === 'pdf:drawing:A043FAN01.0_spec', 'NAS 사양서(PDF)가 저절로 들어옴', pn.p);
  chk(/도면뷰어/.test(pn.title) && pn.cats === 'all,photo,drawing,explode,model3d,cad2d,etc' && pn.left === 'none', '기구 분류 칩 · BOM 없으면 왼쪽 목록 숨김', pn);
  // METAL — 여러 개면 고르기, DXF 를 그린다
  const mt = await ev(`bomPlacementClose(); _switchElecView('cat_METAL'); for(let i=0;i<30&&!((_epRenderedEntries||{}).cat_METAL||[]).length;i++)await W(200); document.querySelector('#eh-cat_METAL-btns [data-pcbv-hdr]').click(); await W(200);
    const pop=document.getElementById('pick-dd-pop'), rows=[...pop.querySelectorAll('div')].filter(d=>d.children.length<4&&/BRACKET/.test(d.textContent)); rows[rows.length-1].click(); await W(1800); ${ST} return Object.assign(R(),{svg:!!document.querySelector('#bp-right img, #bp-right svg')})`);
  chk(mt.p && mt.p.sheets.join() === 'dxf:cad2d:133500_BRACKET' && mt.svg, 'METAL — DXF 를 2D 로 그림', mt);
  chk(['measure', 'angle', 'area', 'layers', 'cad-print'].every(a => mt.acts.includes(a)) && !mt.acts.includes('tools'), '치수·각도·면적·레이어·인쇄가 펼쳐진 채(회로용 접기 없음)', mt.acts); await shot('metal');
  const pk = await ev(`document.querySelector('#bomplace-title [data-bp-act="part-pick"]').click(); await W(500); const t=document.getElementById('pick-dd-pop').innerText; document.body.click(); return t`);
  chk(/A043FAN01/.test(pk) && /BRACKET/.test(pk) && /FOAM/.test(pk) && !/303411|SMPS/.test(pk), '제목에서 다른 기구·기타 부품만 고르기(보드는 안 섞임)', pk);
  const pw = await ev(`bomPlacementClose(); _switchElecView('cat_POWER'); for(let i=0;i<30&&!((_epRenderedEntries||{}).cat_POWER||[]).length;i++)await W(200); document.querySelector('#eh-cat_POWER-btns [data-pcbv-hdr]').click(); await W(900); ${ST} return R()`);
  chk(pw.p && !pw.p.mech && /PCB 뷰어/.test(pw.title) && pw.cats === 'all,sch,art,gerber,model3d,photo,etc', 'POWER — 회로 분류의 PCB 뷰어', pw);
  const sv = await ev(`await W(1800); return __puts`);
  chk(sv.some(x => x === 'PARTS/METAL/DRAWING VIEW|133500_BRACKET.json') && !sv.some(x => /BOARD VIEW/.test(x)), '저장은 PARTS/<구분>/DRAWING VIEW(회로 BOARD VIEW 와 따로)', sv);
  const bm = await ev(`bomPlacementOpen(); await W(400); ${ST} return R()`);
  chk(!bm.p && /부품배치\(도면뷰어\)/.test(bm.title), 'BOM 부품배치는 그대로', bm);
} catch (e) { fail++; console.log('FAIL 실행 오류 — ' + e.message); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
