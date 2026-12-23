// ✂📏 (2026-12-17) 기구뷰어 3D — 단면·치수 재기·보기(js/137). 진짜 앱 + 진짜 마우스, 크기를 아는 합성 모델(상자 100×60×20 · 원통 Ø30 · 30° 쐐기).
// 실행: node tests/bom-3d-tools.cdp.mjs   (BASE 기본 http://localhost:8934 · SHOT=폴더 · STEP=진짜 .stp 경로를 주면 그 파일로도 연다)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const BASE = process.env.BASE || 'http://localhost:8934', port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'b3t-')), '--window-size=1920,1000', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, pass = 0, fail = 0; const wait = new Map();
const chk = (c, l, x) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' — ' + JSON.stringify(x))); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: '(async()=>{const W=n=>new Promise(r=>setTimeout(r,n));' + e + '})()', returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception || r.result.exceptionDetails).slice(0, 600)); return r.result.result.value; };
const shot = async n => { if (process.env.SHOT) writeFileSync(join(process.env.SHOT, n + '.png'), Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64')); };
const mouse = (type, x, y, button = 'left', buttons = 0, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: 1, ...extra });
const click = async (x, y, b = 'left') => { await mouse('mouseMoved', x, y, 'none'); await sleep(170); await mouse('mousePressed', x, y, b, b === 'left' ? 1 : 2); await mouse('mouseReleased', x, y, b); await sleep(200); };
const VV = `const vs=_bp3dInternals.views; const v=vs[Object.keys(vs).find(k=>vs[k].host.isConnected)];`;
// 부품 key 안 좌표 → 화면
const at = p => ev(`${VV} v.camera.updateMatrixWorld(); const q=new v.THREE.Vector3(${p.join()}).project(v.camera), r=v.renderer.domElement.getBoundingClientRect(); return [r.left+(q.x+1)/2*r.width, r.top+(1-q.y)/2*r.height]`);
const btn = a => ev(`${VV} v.host.querySelector('[data-b3="${a}"],[data-b3t="${a}"]').click(); await W(350)`);
const cam = (d, up) => ev(`${VV} const T=v.THREE,c=v.controls.target,L=v.camera.position.distanceTo(c); v.controls.upright(); v.camera.position.copy(c).add(new T.Vector3(${d.join()}).normalize().multiplyScalar(L)); v.controls.update(); await W(250)`);
const last = () => ev(`${VV} const m=(v.sheet.meas3||[]).slice(-1)[0]; if(!m) return null; const c=_b3t.calc(m); return {t:c.t,v:c.v,nm:c.nm,k:m.f.map(f=>f.k).join()}`);
const near = (a, b, e = 0.02) => a != null && Math.abs(a - b) < e;
try {
  let t; for (let i = 0; i < 40 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  const errs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(d.params.exceptionDetails).slice(0, 300)); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_storage_backend','drive');` });
  await send('Page.navigate', { url: BASE + '/kortek_pm.html' }); await sleep(1500);
  for (let i = 0; i < 80 && !(await ev(`return document.readyState==='complete' && !!window._b3t && !!window._bp3dInternals && !!window.bomPlacementToggle`)); i++) await sleep(500);
  await sleep(4500);
  await ev(`setInterval(()=>document.querySelectorAll('[id^="app-user"]').forEach(e=>{if(getComputedStyle(e).position==='fixed')e.style.display='none'}),200); window.saveToGoogleDrive=async()=>{}; _markNonGanttDirty=()=>{};
    // 면마다 꼭짓점을 따로 가진 모델(STEP 읽은 것과 같은 모양)
    const mesh=(name,faces)=>{const pos=[],idx=[];faces.forEach(f=>{const b=pos.length/3;f.v.forEach(p=>pos.push(...p));f.t.forEach(i=>idx.push(b+i));});return {name,pos:new Float32Array(pos),nrm:null,idx:new Uint32Array(idx)}};
    const prism=(poly,z0,z1)=>{const n=poly.length,F=[],fan=r=>{const t=[];for(let i=1;i<n-1;i++)t.push(...(r?[0,i+1,i]:[0,i,i+1]));return t};F.push({v:poly.map(p=>[p[0],p[1],z1]),t:fan(0)},{v:poly.map(p=>[p[0],p[1],z0]),t:fan(1)});for(let i=0;i<n;i++){const a=poly[i],b=poly[(i+1)%n];F.push({v:[[a[0],a[1],z0],[b[0],b[1],z0],[b[0],b[1],z1],[a[0],a[1],z1]],t:[0,1,2,0,2,3]})}return F};
    const cyl=(cx,cy,r,z0,z1,N=48)=>{const c=[...Array(N)].map((_,i)=>[cx+r*Math.cos(i/N*2*Math.PI),cy+r*Math.sin(i/N*2*Math.PI)]);const F=prism(c,z0,z1).slice(0,2);const v=[],t=[];for(let i=0;i<=N;i++){const p=c[i%N];v.push([p[0],p[1],z0],[p[0],p[1],z1])}for(let i=0;i<N;i++)t.push(2*i,2*i+2,2*i+3,2*i,2*i+3,2*i+1);F.push({v,t});return F};
    const M=[mesh('PLATE',prism([[0,0],[100,0],[100,60],[0,60]],0,20)),mesh('PIN',cyl(30,30,15,20,60)),mesh('WEDGE',prism([[60,10],[90,10],[60,10+30*Math.tan(Math.PI/6)]],20,40))];
    window.__box={meshes:M,root:{name:'ASM',meshes:[],children:M.map((m,i)=>({name:m.name,meshes:[i],children:[]}))}};
    tabData.bomByUnit={'':{material:'999001',hierarchyOk:true,notes:{},locations:{},_collapsed:{},rows:[{_level:1,IDNRK:'111111',OJTXP:'PLATE',MENGE:'1',MMEIN:'EA'}]}};
    const f={folder:'X',name:'box.stp',size:10}; tabData.bomPlacementByUnit={'':{sheets:[{id:'s1',kind:'step',cat:'model3d',title:'box',file:f}],active:'s1'}};
    _bp3dInternals.models[_bomPlacementInternals.fkey(f)]=__box; switchTab('gantt'); bomPlacementOpen(); for(let i=0;i<60;i++){await W(500);const v=_bp3dInternals.views.s1;if(v&&v.ready)break;} await W(1200);`);
  const r0 = await ev(`${VV} return {ready:v.ready,err:v.err,n:v.parts.length,bar:[...v.host.querySelectorAll('[data-b3]')].map(b=>b.dataset.b3).join()}`);
  chk(r0.ready && r0.n === 3 && /views,section,measure/.test(r0.bar), '3D 가 열리고 보기·단면·재기 단추가 있음', r0);
  // ── 재기
  await btn('fit'); await cam([0.5, -0.8, 1.1]); await btn('measure'); await sleep(300);
  const A = async p => click(...await at(p));
  await A([0, 0, 20]); await A([100, 0, 20]); let m = await last();
  chk(m && m.k === 'pt,pt' && near(m.v, 100), '꼭짓점–꼭짓점 100 mm', m); await shot('meas1');
  await A([80, 0, 10]); const pn = await ev(`${VV} return v.host.querySelector('.b3t-panel').innerText`);
  chk(/PLATE/.test(pn) && /100\.00 × 60\.00 × 20\.00 mm/.test(pn) && /120\.00 cm³/.test(pn), '고른 면 정보 — 부품 이름·크기·부피', pn);
  await btn('meas-esc');
  const p1 = await at([42, 30 - 9, 60]); await A([15 + 30 - 7, 22, 60]); await A([50, 8, 20]); m = await last();
  chk(m && m.k === 'plane,plane' && near(m.v, 40), '면–면(핀 윗면 ↔ 판 윗면) 40 mm', m);
  await A([50, 0, 20]); let s1 = await ev(`${VV} const s=v.meas.sel; return s&&{k:s.k,t:v.host.querySelector('.b3t-panel').innerText}`);
  chk(s1 && s1.k === 'line' && /100\.00 mm/.test(s1.t), '모서리 하나 = 길이', s1);
  await btn('meas-keep'); m = await last(); chk(m && m.k === 'line' && near(m.v, 100), '📌 하나 값 남기기', m);
  await A([30 + 15 * Math.cos(-Math.PI / 4), 30 + 15 * Math.sin(-Math.PI / 4), 60]); s1 = await ev(`${VV} const s=v.meas.sel; return s&&{k:s.k,r:s.r,sw:s.sw,c:s.c}`);
  chk(s1 && s1.k === 'arc' && near(s1.r, 15) && near(s1.sw, 6.283, 0.01) && near(s1.c[0], 30) && near(s1.c[1], 30), '원 모서리 = Ø30, 중심까지 정확', s1);
  await A([0, 0, 20]); m = await last(); chk(m && near(m.v, Math.hypot(30, 30, 40)), '원 중심 ↔ 꼭짓점', m);
  await A([30 + 15 * Math.cos(-1.2), 30 + 15 * Math.sin(-1.2), 42]); s1 = await ev(`${VV} const s=v.meas.sel; return s&&{k:s.k,r:s.r,n:s.n}`);
  chk(s1 && s1.k === 'cyl' && near(s1.r, 15) && near(Math.abs(s1.n[2]), 1), '원통 면 = Ø30', s1); await shot('meas2');
  await A([70, 0, 8]); m = await last(); chk(m && m.k === 'cyl,plane' && near(m.v, 30), '원통 축 ↔ 앞면 30 mm', m);
  await cam([1, 0.7, 1.1]); await A([100, 30, 8]); await A([75, 10 + 15 * Math.tan(Math.PI / 6), 30]); m = await last();
  chk(m && m.k === 'plane,plane' && near(m.v, 60, 0.05), '기운 면 각도 60°', m);
  const n0 = await ev(`${VV} return v.sheet.meas3.length`); await ev(`_bomPlacementInternals.undo(); await W(400)`); const n1 = await ev(`${VV} return (v.sheet.meas3||[]).length`);
  chk(n1 === n0 - 1, '되돌리기로 마지막 치수가 사라짐', [n0, n1]);
  await ev(`${VV} v.explode=1; const e=v.host.querySelector('[data-b3ex]'); e.value=100; e.dispatchEvent(new Event('input',{bubbles:true})); await W(400)`);
  m = await ev(`${VV} return _b3t.calc(v.sheet.meas3[1]).v`); chk(near(m, 40), '분해해도 값은 조립 상태 그대로', m); await shot('explode');
  // ── 도면 치수(2026-12-23) — 끌어서 바깥으로 · X·Y·Z · 부품 크기 · 오른쪽 클릭 지우기
  await btn('reset'); await sleep(300); await btn('meas-clear'); await btn('fit'); await cam([0.5, -0.8, 1.1]);
  const D = () => ev(`${VV} const r=v.renderer.domElement.getBoundingClientRect(); return _b3t.dimsAt(v).map(h=>({x:r.left+h.c.x,y:r.top+h.c.y,o:h.o,ax:h.ax}))`), pull = async (q, dx, dy) => { await mouse('mouseMoved', q.x, q.y, 'none'); await sleep(150); await mouse('mousePressed', q.x, q.y, 'left', 1); for (let k = 1; k <= 6; k++) { await mouse('mouseMoved', q.x + dx * k / 6, q.y + dy * k / 6, 'left', 1); await sleep(40); } await mouse('mouseReleased', q.x + dx, q.y + dy); await sleep(300); };
  await A([0, 0, 20]); await A([100, 0, 20]); const cp0 = await ev(`${VV} return v.camera.position.toArray().join()`); await pull((await D())[0], 0, 70); let g = await ev(`${VV} const m=v.sheet.meas3[0]; return {n:v.sheet.meas3.length,o:m.o,v:_b3t.calc(m).v,cam:v.camera.position.toArray().join(),keys:Object.keys(m).join()}`);
  chk(g.n === 1 && g.o && Math.abs(g.o[0]) < 0.01 && Math.hypot(...g.o) > 3 && near(g.v, 100) && g.cam === cp0, '치수선을 끌면 바깥으로(값·시점 그대로)', g); chk(g.keys === 'f,o', '저장되는 것은 치수와 띄운 거리뿐', g.keys); await shot('dim-off');
  await btn('mode-z'); await A([40, 24, 60]); await A([90, 0, 0]); m = await last(); g = await ev(`${VV} return v.sheet.meas3.slice(-1)[0].ax`); chk(g === 'z' && near(m.v, 60), 'Z 방향만 — 핀 윗면 ↔ 판 아랫면 60 mm', m); await shot('dim-z');
  await btn('mode-x'); await A([0, 0, 20]); await A([100, 60, 20]); m = await last(); chk(near(m.v, 100), 'X 방향만', m); await btn('mode-y'); await A([0, 0, 20]); await A([100, 60, 20]); m = await last(); chk(near(m.v, 60), 'Y 방향만', m);
  await btn('meas-clear'); await btn('mode-part'); await A([80, 45, 20]); g = await ev(`${VV} return (v.sheet.meas3||[]).map(m=>m.ax+_b3t.calc(m).v)`); chk(g.join() === 'x100,y60,z20', '부품 한 번에 가로·세로·높이', g); await shot('dim-part');
  const q0 = (await D())[2]; await click(q0.x, q0.y, 'right'); g = await ev(`${VV} return {n:v.sheet.meas3.length,vis:v.parts.every(p=>p.visible)}`); chk(g.n === 2 && g.vis, '치수 오른쪽 클릭 = 그 치수만 지우기(부품은 안 숨김)', g);
  await btn('meas-clear'); await btn('mode-'); await A([30 + 15 * Math.cos(-Math.PI / 4), 30 + 15 * Math.sin(-Math.PI / 4), 60]); await btn('meas-keep'); await pull((await D())[0], 60, -20); g = await ev(`${VV} const m=v.sheet.meas3[0]; return {k:m.f[0].k,o:m.o,v:_b3t.calc(m).v}`); chk(g.k === 'arc' && near(g.v, 30) && Math.abs(g.o[2]) < 0.01, '지름 치수도 끌어서 옮기기', g); await shot('dim-dia');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await sleep(200);
  chk(await ev(`${VV} return !v.meas.on && bomPlacementIsOpen()`), 'Esc = 재기만 끔(창은 그대로)');
  // ── 단면
  await cam([0.6, -1, 0.5]); await btn('section'); await sleep(300); await btn('sec-Y'); await sleep(400);
  const px = `const px=(p)=>{const g=v.renderer.domElement,c=document.createElement('canvas');c.width=g.width;c.height=g.height;_b3t.draw(v);const x=c.getContext('2d');x.drawImage(g,0,0);v.camera.updateMatrixWorld();const q=new v.THREE.Vector3(...p).project(v.camera);const d=x.getImageData(Math.round((q.x+1)/2*c.width)-4,Math.round((1-q.y)/2*c.height)-4,9,9).data;let r=0,b=0;for(let i=0;i<d.length;i+=4){r+=d[i];b+=d[i+2]}return Math.round((r-b)/81)};`;
  let s = await ev(`${VV} ${px} return {d:v.sec.d,flip:v.sec.flip,cut:px([80,30,10]),pin:px([30,30,40]),gap:px([60,30,45]),seg:Object.keys(v.sec.by).length}`);
  chk(near(s.d, 30) && s.cut > 25 && s.pin > 25 && Math.abs(s.gap) < 25, '단면 Y=30 — 판·핀 속이 빗금으로 차고 빈 곳은 안 참', s); chk(s.seg === 2, '잘린 부품 2개의 윤곽선(쐐기는 안 잘림)', s); await shot('sec');
  const pk = await ev(`${VV} const r=v.renderer.domElement.getBoundingClientRect(); return _b3t.calc({f:[_b3t.pickFeat(v,{clientX:${(await at([80, 30, 10]))[0]},clientY:${(await at([80, 30, 10]))[1]}})]}).nm`);
  chk(/단면/.test(pk), '잘린 속을 누르면 단면으로 잡힘(잘려 나간 앞면이 아님)', pk);
  await btn('measure'); await A([0, 30, 0]); await A([100, 30, 20]); m = await last(); chk(m && near(m.v, Math.hypot(100, 20)), '단면 위 꼭짓점끼리 재기', m);
  await A([15, 30, 45]); s1 = await ev(`${VV} const x=v.meas.sel; return x&&{k:x.k,l:x.b&&Math.hypot(...x.a.map((q,i)=>q-x.b[i]))}`); chk(s1 && s1.k === 'line' && near(s1.l, 40), '단면 윤곽선 길이 40', s1); await shot('secmeas'); await btn('measure');
  s = await ev(`${VV} const r=v.host.querySelector('[data-b3tsl]'); r.value=0.1*1000; r.dispatchEvent(new Event('input',{bubbles:true})); await W(300); const d=v.sec.d; const n=v.host.querySelector('[data-b3tsd]'); n.value='50'; n.dispatchEvent(new Event('change',{bubbles:true})); await W(300); return {d,e:v.sec.d,seg:Object.keys(v.sec.by).length}`);
  chk(near(s.d, 6) && s.e === 50 && s.seg === 1, '막대·숫자로 자리 옮기기', s);
  const y0 = await ev(`${VV} return v.sec.plane.normal.y`); await btn('sec-flip'); s = await ev(`${VV} return v.sec.plane.normal.y`); chk(s === -y0, '반대쪽', [y0, s]);
  await btn('sec-X'); await btn('sec-Z'); await btn('sec-view'); chk(await ev(`${VV} return v.sec.axis==='view' && Object.keys(v.sec.by).length>0`), '화면 방향으로 자르기'); await shot('secview');
  await btn('sec-off'); await cam([0.5, -0.8, 1.1]); await btn('section'); await btn('sec-off'); await ev(`${VV} v.sec.pick=false`); await btn('section'); await btn('sec-face'); await ev(`${VV} v.sec.plane.constant=1e6`); await A([38, 22, 60]); s = await ev(`${VV} return {a:v.sec.axis,n:v.sec.n,d:v.sec.d}`);
  chk(s.a === 'face' && near(s.n[2], 1) && near(s.d, 60), '면 고르기로 자르기', s); await btn('sec-off');
  chk(await ev(`${VV} return v.host.querySelector('.b3t-panel').style.display==='none' && v.renderer.clippingPlanes.length===0`), '끄면 원래대로');
  // ── 보기
  const menu = async l => { await ev(`${VV} v.host.querySelector('[data-b3="views"]').click(); await W(200); [...document.querySelectorAll('#pick-dd-pop [data-pick-dd]')].find(d=>d.innerText.includes('${l}')).click(); await W(400)`); };
  s = {}; for (const k of ['front', 'back', 'top', 'bottom', 'left', 'right']) { await btn(k); s[k] = await ev(`${VV} return v.camera.position.clone().sub(v.controls.target).normalize().toArray().map(x=>Math.round(x)+0).join()`); }
  chk(JSON.stringify(s) === JSON.stringify({ front: '0,0,1', back: '0,0,-1', top: '0,1,0', bottom: '0,-1,0', left: '-1,0,0', right: '1,0,0' }), '여섯 방향 단추(전면·후면·위·아래·왼쪽·오른쪽)', s);
  await btn('iso'); await menu('평행 투영'); s = await ev(`${VV} v.camera.updateMatrixWorld(); const P=(p)=>{const q=new v.THREE.Vector3(...p).project(v.camera);return [q.x*v.camera.aspect,q.y]},L=(a,b)=>Math.hypot(P(a)[0]-P(b)[0],P(a)[1]-P(b)[1]); return {o:v.ortho,r:L([0,0,0],[100,0,0])/L([0,60,20],[100,60,20]),pct:v.camera.far>v.camera.near}`);
  chk(s.o && near(s.r, 1, 0.02), '평행 투영 — 앞뒤 모서리 길이가 같게 보임', s); await shot('ortho');
  await btn('fit'); await btn('measure'); await A([100, 60, 20]); await ev(`await W(100)`); s1 = await ev(`${VV} return v.meas.sel&&v.meas.sel.k`); chk(s1 === 'pt', '평행 투영에서도 재기', s1); await btn('measure'); await menu('평행 투영');
  await ev(`${VV} v.sel=v.parts[1].userData.grp; _bp3dRepaint(v.sheet)`); await menu('고른 부품만'); chk(await ev(`${VV} return v.parts.filter(p=>p.visible).map(p=>p.userData.name).join()`) === 'PIN', '고른 부품만 보기'); await btn('showall'); await btn('fit');
  // 오른쪽 끌기 = 이동(부품이 안 사라짐), 오른쪽 클릭 = 숨기기
  const c0 = await at([50, 30, 20]); await mouse('mouseMoved', c0[0], c0[1], 'none'); await mouse('mousePressed', c0[0], c0[1], 'right', 2); await mouse('mouseMoved', c0[0] + 40, c0[1] + 10, 'right', 2); await mouse('mouseReleased', c0[0] + 40, c0[1] + 10, 'right'); await sleep(300);
  chk(await ev(`${VV} return v.parts.every(p=>p.visible)`), '오른쪽으로 끌어 옮겨도 부품이 안 사라짐'); await click(...await at([50, 45, 20]), 'right');
  chk(await ev(`${VV} return v.parts.filter(p=>!p.visible).length`) === 1, '오른쪽 클릭 = 숨기기 그대로');
  await btn('showall'); await click(...await at([80, 45, 20])); chk(await ev(`${VV} return !!v.sel`), '재기를 끄면 예전처럼 부품 고르기');
  // ── 진짜 STEP
  if (process.env.STEP) {
    const b64 = readFileSync(process.env.STEP).toString('base64'); await ev(`window.__b=[]`); for (let i = 0; i < b64.length; i += 4e6) await ev(`__b.push(${JSON.stringify(b64.slice(i, i + 4e6))})`);
    const rs = await ev(`const s=atob(__b.join('')),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i); const f={folder:'X',name:'real.stp',size:u.length}; _bp3dSeed(_bomPlacementInternals.fkey(f),u.buffer); window._dgUploadBlob=async(a,n,b)=>({ok:true,name:n,size:b.size});
      tabData.bomPlacementByUnit['']={sheets:[{id:'s2',kind:'step',cat:'model3d',title:'real',file:f}],active:'s2'}; bomPlacementRender(); for(let i=0;i<150;i++){await W(1000);const v=_bp3dInternals.views.s2;if(v&&(v.ready||v.err))break;} await W(3000); const v=_bp3dInternals.views.s2; return {ready:v.ready,err:v.err,n:v.parts&&v.parts.length,size:v.box&&v.box.getSize(new v.THREE.Vector3()).toArray().map(x=>+x.toFixed(1))}`);
    chk(rs.ready, '진짜 STEP 열기', rs); console.log('     ' + JSON.stringify(rs)); await btn('section'); await sleep(600);
    const ts = await ev(`${VV} const t0=performance.now(); v.sec.sig=''; _b3t.draw(v); const a=performance.now()-t0; const r=v.renderer.domElement.getBoundingClientRect(); const K={}; let t1=performance.now(),n=0; for(let y=0.3;y<0.75;y+=0.05)for(let x=0.2;x<0.85;x+=0.05){const f=_b3t.pickFeat(v,{clientX:r.left+r.width*x,clientY:r.top+r.height*y});n++;K[f?f.k:'-']=(K[f?f.k:'-']||0)+1} return {draw:Math.round(a),pick:Math.round((performance.now()-t1)/n),K,seg:Object.keys(v.sec.by).length}`);
    console.log('     ' + JSON.stringify(ts)); chk(ts.seg > 0, '진짜 STEP 단면', ts); await shot('real');
  }
  chk(!errs.length, '화면 오류 없음', errs.slice(0, 3));
} catch (e) { fail++; console.log('FAIL 예외 — ' + e.message); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
