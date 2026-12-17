// 🗂 (2026-12-16) 주요부품 메뉴 묶음(회로·기구·기타) + 기구·기타 부품의 기구뷰어 — 진짜 앱을 헤드리스 크롬에(저장소 drive, 가짜는 라이브러리 읽기·NAS 경계).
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
  chk(Object.keys(g).join() === '회로 (HW) - 뷰어,기구 (ME) - 뷰어,기타 (ETC)', '사이드바: 회로·기구·기타 세 묶음이 이 순서로', g);
  chk(g['회로 (HW) - 뷰어'].slice().sort().join() === ['panel', 'cat_SLIM_CUT', 'tspglass', 'touchctrl', 'adbd', 'convbd', 'cat_LED_PCBA', 'cat_POWER'].sort().join(), '회로 여덟 구분', g);
  chk(g['기구 (ME) - 뷰어'].slice().sort().join() === ['cat_BLU', 'cat_METAL', 'cat_MOLD', 'cat_DIE_CAST', 'cat_PACKING'].sort().join(), '기구 다섯 구분', g);
  chk(g['기타 (ETC)'].join() === 'cat_ETC,cat_MY_PART', '기타 = ETC + 사람이 더한 구분', g);
  chk(g['회로 (HW) - 뷰어'][0] === 'panel' && g['회로 (HW) - 뷰어'].indexOf('adbd') < g['회로 (HW) - 뷰어'].indexOf('cat_POWER'), '끌어서 바꾼 순서는 묶음 안에서 유지', g);
  chk(JSON.stringify(m.dd) === JSON.stringify(m.sb), '헤더 드롭다운도 같은 묶음', m.dd); await shot('menu');
  const tg = await ev(`return [document.getElementById('sb-sub').textContent, document.getElementById('elec-view-dropdown').textContent].map(t=>[(t.match(/준비중/g)||[]).length,/기본항목/.test(t)])`);
  chk(tg[0][0] === 9 && tg[1][0] === 9 && !tg[0][1] && !tg[1][1], 'SPEC 항목표가 아직 없는 구분 꼬리표 = 준비중(두 메뉴)', tg);
  // 다른 묶음으로 끌어 놓으면 제 묶음으로
  const dr = await ev(`document.getElementById('elec-view-dropdown').style.display='none'; const b=document.getElementById('sb-sub'), a=b.querySelector('[data-sub-id="cat_ETC"]'), to=b.querySelector('[data-sub-id="panel"]'); const D=(el,t,y)=>el.dispatchEvent(Object.assign(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:new DataTransfer(),clientY:y||0})));
    const y=to.getBoundingClientRect().top+2; D(a,'dragstart'); D(to,'dragover',y); D(to,'drop',y); D(a,'dragend'); await W(150); ${G} return G(document.getElementById('sb-sub'),'.sb-sub-grp','.sb-sub-item')`);
  chk(dr['기타 (ETC)'] && dr['기타 (ETC)'].includes('cat_ETC') && !dr['회로 (HW) - 뷰어'].includes('cat_ETC'), '다른 묶음에 놓으면 제 묶음으로 되돌아감', dr);
  const btn = await ev(`const o={}; for(const k of _getElecMenuOptions().map(x=>x.key)){_switchElecView(k); await W(120); const b=[...document.querySelectorAll('#eh-'+k+'-btns [data-pcbv-hdr]')]; o[k]=b.length+':'+(b[0]?b[0].textContent.replace(/[^가-힣A-Z ]/g,'').trim():'')} return o`);
  const pcb = ['touchctrl', 'adbd', 'convbd', 'cat_LED_PCBA', 'cat_POWER'];
  chk(Object.keys(btn).length === 15 && Object.keys(btn).every(k => btn[k] === (pcb.includes(k) ? '1:회로뷰어' : '1:기구뷰어')), '단추: 회로 다섯은 회로뷰어, 나머지는 기구뷰어(하나씩)', btn);
  // PANEL — 비교표 엔진이 다른 구분
  const ST = `const R=()=>({p:(p=>p&&{type:p.type,mech:p.mech,code:p.code,folder:p.folder,sheets:p.pl.sheets.map(s=>s.kind+':'+s.cat+':'+s.title)})(_bpPartState()),title:document.getElementById('bomplace-title').innerText,cats:[...document.querySelectorAll('#bp-right [data-bp-cat-f]')].map(b=>b.getAttribute('data-bp-cat-f')).join(),left:getComputedStyle(document.getElementById('bp-left')).display,acts:[...document.querySelectorAll('#bp-right [data-bp-act]')].map(b=>b.getAttribute('data-bp-act'))});`;
  const pn = await ev(`_switchElecView('panel'); await W(300); document.querySelector('#eh-panel-btns [data-pcbv-hdr]').click(); await W(900); ${ST} return R()`);
  chk(pn.p && pn.p.type === 'panel' && pn.p.mech && pn.p.folder === 'PARTS/PANEL' && pn.p.code === '133015', 'PANEL 기구뷰어가 열림', pn);
  chk(pn.p.sheets.join() === 'pdf:drawing:A043FAN01.0_spec', 'NAS 사양서(PDF)가 저절로 들어옴', pn.p);
  chk(/기구뷰어/.test(pn.title) && pn.cats === 'all,photo,drawing,explode,model3d,cad2d,etc' && pn.left === 'none', '기구 분류 칩 · BOM 없으면 왼쪽 목록 숨김', pn);
  // METAL — 여러 개면 고르기, DXF 를 그린다
  const mt = await ev(`bomPlacementClose(); _switchElecView('cat_METAL'); for(let i=0;i<30&&!((_epRenderedEntries||{}).cat_METAL||[]).length;i++)await W(200); document.querySelector('#eh-cat_METAL-btns [data-pcbv-hdr]').click(); await W(200);
    const pop=document.getElementById('pick-dd-pop'), rows=[...pop.querySelectorAll('div')].filter(d=>d.children.length<4&&/BRACKET/.test(d.textContent)); rows[rows.length-1].click(); await W(1800); ${ST} return Object.assign(R(),{svg:!!document.querySelector('#bp-right img, #bp-right svg')})`);
  chk(mt.p && mt.p.sheets.join() === 'dxf:cad2d:133500_BRACKET' && mt.svg, 'METAL — DXF 를 2D 로 그림', mt);
  chk(['measure', 'angle', 'area', 'layers', 'cad-print'].every(a => mt.acts.includes(a)) && !mt.acts.includes('tools'), '치수·각도·면적·레이어·인쇄가 펼쳐진 채(회로용 접기 없음)', mt.acts); await shot('metal');
  const pk = await ev(`document.querySelector('#bomplace-title [data-bp-act="part-pick"]').click(); await W(500); const t=document.getElementById('pick-dd-pop').innerText; document.body.click(); return t`);
  chk(/A043FAN01/.test(pk) && /BRACKET/.test(pk) && /FOAM/.test(pk) && !/303411|SMPS/.test(pk), '제목에서 다른 기구·기타 부품만 고르기(보드는 안 섞임)', pk);
  const pw = await ev(`bomPlacementClose(); _switchElecView('cat_POWER'); for(let i=0;i<30&&!((_epRenderedEntries||{}).cat_POWER||[]).length;i++)await W(200); document.querySelector('#eh-cat_POWER-btns [data-pcbv-hdr]').click(); await W(900); ${ST} return R()`);
  chk(pw.p && !pw.p.mech && /회로뷰어/.test(pw.title) && pw.cats === 'all,sch,art,gerber,model3d,photo,etc', 'POWER — 회로 분류의 회로뷰어', pw);
  const sv = await ev(`await W(1800); return __puts`);
  chk(sv.some(x => x === 'PARTS/METAL/DRAWING VIEW|133500_BRACKET.json') && !sv.some(x => /BOARD VIEW/.test(x)), '저장은 PARTS/<구분>/DRAWING VIEW(회로 BOARD VIEW 와 따로)', sv);
  const bm = await ev(`bomPlacementOpen(); await W(400); ${ST} return R()`);
  chk(!bm.p && /기구뷰어/.test(bm.title), 'BOM 부품배치는 그대로', bm);
  // ── 2026-12-17: 묶음 제목·하단 바로가기로 뷰어 열기
  const V = `const V=()=>({mode:bomPlacementMode(),tab:(document.querySelector('.tab-panel.active')||{}).id,title:document.getElementById('bomplace-title').innerText,hi:[...document.querySelectorAll('#sb-sub .grp-viewer.active')].map(x=>x.textContent).join(),up:['bomplace','pcbv'].map(k=>k+(document.querySelector('#mtl-'+k+' .ti-chevron-down')?'▼':'▲')).join()});`;
  const ord = await ev(`const ids=[...document.getElementById('modal-taskbar').children].map(c=>c.getAttribute('data-mt-id')); return {ids, txt:[...document.getElementById('modal-taskbar').children].map(c=>c.querySelector('.mtc-label').textContent)}`);
  const ix = k => ord.ids.findIndex(x => x.includes(k));
  chk(ix('bomplace') >= 0 && ix('pcbv') === ix('bomplace') + 1 && ix('task-inbox') === ix('pcbv') + 1 && ord.txt.includes('기구뷰어') && ord.txt.includes('회로뷰어'), '하단: 기구뷰어 → 회로뷰어 → AI 업무 보관함', ord);
  chk(ix('psummary') < 0, '하단에 프로젝트 리뷰 없음', ord);
  const h1 = await ev(`bomPlacementClose(); switchTab('elecparts'); await W(500); if(!document.querySelector('#sb-sub .sb-sub-grp'))_sbSubToggle('elecparts'); await W(200); document.querySelector('#sb-sub [data-grp-viewer="pcb"]').click(); await W(1200); ${V} return V()`);
  chk(h1.mode === 'pcb' && h1.tab === 'tab-elecparts' && /회로뷰어/.test(h1.title) && /회로/.test(h1.hi) && h1.up === 'bomplace▲,pcbv▼', '사이드바 회로 (HW) - 뷰어 → 회로뷰어(그 자리에서)', h1); await shot('side-circuit');
  const h2 = await ev(`document.querySelector('#sb-sub [data-grp-viewer="mech"]').click(); await W(900); ${V} return V()`);
  chk(h2.mode === 'mech' && h2.tab === 'tab-elecparts' && /기구뷰어/.test(h2.title) && h2.up === 'bomplace▼,pcbv▲', '기구 (ME) - 뷰어 → 기구뷰어(그 자리에서), 회로 창에서 바로 바뀜', h2); await shot('side-mech');
  const h3 = await ev(`document.getElementById('mtl-pcbv').click(); await W(1500); ${V} const a=V(); document.getElementById('mtl-pcbv').click(); await W(600); const b=V(); document.getElementById('mtl-bomplace').click(); await W(600); const c=V(); document.getElementById('mtl-bomplace').click(); await W(600); return {a,b,c,d:V()}`);
  chk(h3.a.mode === 'pcb' && h3.b.mode === '' && h3.c.mode === 'mech' && h3.d.mode === '', '하단 칩: 누르면 열리고 다시 누르면 닫힘', h3);
  const h5 = await ev(`tabData.bomByUnit=Object.assign({},tabData.bomByUnit,{[mcActiveUnit||'']:{material:'500001',rows:[{_level:1,IDNRK:'133500',OJTXP:'BRACKET',MENGE:'1',MEINS:'EA'}],hierarchyOk:true}}); switchTab('gantt'); await W(300); document.getElementById('mtl-bomplace').click(); await W(900); ${V} const a=V(), r=document.getElementById('bomplace-box').getBoundingClientRect(); const it=document.querySelector('#bp-list [data-bp-item]'), code=it&&it.getAttribute('data-bp-item'); if(code)bomPlacementJump(code); await W(400); const b=V(); switchTab('summary'); await W(500); const c=V(); switchTab('gantt'); await W(500); const d=V(); bomPlacementClose(); return {a,b,c:c.mode,d:d.mode,code,right:Math.round(innerWidth-r.right),left:Math.round(r.left/innerWidth*100)}`);
  chk(h5.a.mode === 'mech' && h5.a.tab === 'tab-gantt' && h5.right < 60 && h5.left > 30, '간트에서 열어도 BOM 으로 안 넘어가고 오른쪽에 붙음', h5);
  chk(h5.code && h5.b.tab === 'tab-gantt' && h5.b.mode === 'mech', '창 안에서 코드를 눌러도 보던 페이지 그대로', h5);
  chk(h5.c === '' && h5.d === 'mech', '페이지를 떠나면 숨고 돌아오면 다시', h5);
  const h4 = await ev(`window.currentDriveFileId='t1'; await bomPlacementOpenPart({type:'cat_POWER',model:'140001_SMPS',code:'140001',files:[]}); bomPlacementClose(); switchTab('gantt'); await W(300); await pcbViewerToggle(); const m=_bpPartState().model; bomPlacementClose(); const el=tabData.elecCompare; tabData.elecCompare={}; const bb=tabData.bomByUnit; tabData.bomByUnit={}; const n=await pcbViewerToggle(); tabData.elecCompare=el; tabData.bomByUnit=bb; window.currentDriveFileId=''; return {m,n,mode:bomPlacementMode()}`);
  chk(h4.m === '140001_SMPS' && h4.n === null && h4.mode === '', '마지막에 본 보드부터 · 보드가 없으면 열지 않고 알림', h4);
  // ── '개요 주요자재에도 넣을까요?' 창
  const q = await ev(`switchTab('elecparts'); tabData.projectModels=[{unitId:'MVD',materials:[{category:'METAL',ktkPn:'133501',description:'COVER'}]},{unitId:'TVD',materials:[]}]; _mpsAskForKey('cat_METAL','133500_BRACKET'); for(let i=0;i<20&&!document.getElementById('mps-ask-box');i++)await W(150); await W(700);
    const b=document.getElementById('mps-ask-box'), x=[...b.querySelectorAll('button')].filter(e=>e.title==='닫기')[0], B=b.getBoundingClientRect(), X=x.getBoundingClientRect(), f=[...b.querySelectorAll('[data-mps-act]')].slice(-2).map(e=>Math.round(e.getBoundingClientRect().height)); return {gap:Math.round(B.right-X.right),w:Math.round(B.width),f,bg:getComputedStyle(b.parentElement).backgroundColor,col:getComputedStyle(x).color,col2:getComputedStyle([...document.querySelectorAll('#bomplace-drag button')].pop()).color}`);
  chk(q.gap >= 14 && q.gap <= 22 && q.f[0] === q.f[1] && q.bg === 'rgba(0, 0, 0, 0)' && q.col === q.col2, '주요자재 창: ✕ 는 오른쪽 끝 · 아래 단추 높이 같음 · 배경 어둡게 안 함', q); await shot('ask');
  const q2 = await ev(`document.querySelector('#mps-ask-box .modal-min-btn').click(); await W(300); const L=()=>[...document.querySelectorAll('#modal-taskbar .mtc-label')].map(e=>e.textContent); const a=L(); const chip=document.querySelector('#modal-taskbar [data-mt-id="mps-ask-box"]'); chip.click(); await W(300); document.querySelector('#mps-ask-box [data-mps-act="apply"]').click(); await W(500); return {a,after:!!document.querySelector('#modal-taskbar [data-mt-id="mps-ask-box"]'),box:!!document.getElementById('mps-ask-box')}`);
  chk(q2.a.some(t => /주요자재에도/.test(t)) && !q2.a.some(t => /mps-ask/.test(t)), '최소화 칩 이름 = 창 제목(내부 이름 아님)', q2);
  chk(!q2.after && !q2.box, '답하면 창도 칩도 사라짐', q2);
  // ── 자재 보관함 칩은 늘 맨 위
  const ct = await ev(`const K=Object.keys(localStorage); const c0=document.getElementById('matcart-chipbar'); let bar=c0; if(!bar){ localStorage.setItem('matcart_chip_pos_v1',JSON.stringify({left:600,top:innerHeight-36})); _mcAdd('133500','X'); await W(200); bar=document.getElementById('matcart-chipbar'); } if(!bar) return {no:2}; await pcbViewerToggle(); await W(800); const r=bar.getBoundingClientRect(); const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return {hit:!!bar.contains(hit),z:getComputedStyle(bar).zIndex,who:hit&&(hit.id||hit.className)}`);
  chk(ct.hit, '자재 보관함 칩 — 하단 바 위에 겹쳐도 눌림(맨 위)', ct); await shot('cart');
} catch (e) { fail++; console.log('FAIL 실행 오류 — ' + e.message); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
