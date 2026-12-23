// 🔌→🧊 회로뷰어에서 만든 보드 3D 가 기구뷰어에 자동으로 반영되는지(js/144) — 진짜 앱, 가짜는 NAS·부품 라이브러리 경계(tests/pcb-viewer.html)뿐.
//    실행: node tests/pcb-to-mech.cdp.mjs                       합성 보드(65 × 35 mm, 구멍·부품 비대칭)
//          node tests/pcb-to-mech.cdp.mjs <보드.asc> [캡처 폴더]   실제 자료(저장소에 넣지 않는다)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const board = process.argv[2] || '', shots = process.argv[3] || '', here = dirname(fileURLToPath(import.meta.url)), PORT = 9400 + Math.floor(Math.random() * 400);
const decal = (n, w, h) => `${n} M 0 0 1 2 2 0 0\nCLOSED 5 0.1 26 -1\n${-w} ${-h}\n${w} ${-h}\n${w} ${h}\n${-w} ${h}\n${-w} ${-h}\nT${-w * .8} 0 ${-w * .8} 0 1\nT${w * .8} 0 ${w * .8} 0 2\nPAD 0 3\n-2 0.6 R\n-1 0 R\n0 0 R\n`;
const synth = () => `!PADS-POWERPCB-V9.0-METRIC! DESIGN DATABASE ASCII FILE 1.0\n*PCB* GENERAL\n\nUNITS 1\n\n*PARTDECAL* ITEMS\n\n${decal('R1005', 1, .5)}\n${decal('CAPSMD10', 5, 5)}\n*PART* ITEMS\n\nR1 10K@R1005 10 10 0 U N 0 -1 0 -1 0\nR2 10K@R1005 20 10 0 U N 0 -1 0 -1 0\nC1 220UF@CAPSMD10 12 25 0 U N 0 -1 0 -1 0\nC2 220UF@CAPSMD10 40 25 0 U N 0 -1 0 -1 0\n\n*ROUTE*\n\n*SIGNAL* A 0 -2\nR1.1 R2.1\n*LINES*\nBRD BOARD 0 0 1 0\nCLOSED 5 0.1 0 -1\n0 0\n65 0\n65 35\n0 35\n0 0\n*END* OF ASCII OUTPUT FILE\n`;
const extra = { 'x_real.asc': Buffer.from(board ? readFileSync(board) : synth()).toString('base64') };
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--window-size=1500,950', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'bd3-')), '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
  let t = null; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
  let id = 0; const wait = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
  const send = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: `(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s),S=n=>new Promise(r=>setTimeout(r,n)),I=W&&W._bomPlacementInternals; ${x}})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(x.slice(0, 120) + ' → ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 500)); return r.result.value; };
  const until = async (x, ms = 20000) => { const e = Date.now() + ms; while (Date.now() < e) { try { if (await ev('return ' + x)) return true; } catch { /* 다시 */ } await sleep(200); } return false; };
  const shot = async n => { if (!shots) return; const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(shots, n + '.png'), Buffer.from(r.data, 'base64')); };
  await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__extra=' + JSON.stringify(extra) + ';' });
  await send('Page.navigate', { url: pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=real.asc&full=1' });
  ok(await until("document.getElementById('out').style.display==='none' && !!W._bpPcbInfo()", 120000), '보드 읽기');
  // NAS 경계 — 올린 것을 메모리에 두고 받기·목록에 그대로 돌려준다
  await ev(`var s=D.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; D.head.appendChild(s);
    W.__up=[]; W.__box={}; W.confirm=()=>true; W._dgUploadBlob=async(d,n,b)=>{W.__box[d+'|'+n]=b; W.__up.push(d+'/'+n); return {ok:true,name:n,size:b.size}};
    var rf=W.fetch; W.fetch=function(u){var m=/\\/doc\\/get\\?folder=([^&]*)&name=([^&]*)/.exec(String(u)); if(m){var k=decodeURIComponent(m[1])+'|'+decodeURIComponent(m[2]); if(W.__box[k]) return Promise.resolve(new W.Response(W.__box[k],{status:200}));} return rf.apply(this,arguments)};
    W._dsList=async d=>({files:Object.keys(W.__box).filter(k=>k.indexOf(d+'|')===0).map(k=>({name:k.slice(d.length+1)})),dirs:[]}); W.PCB_TO_MECH.checkMs=300; W.PCB_TO_MECH.waitMs=800; return 1`);
  await ev(`$('#bp-right [data-bp-act="pcb-3d"]').click()`); ok(await until('!!(W._bp3dState() && W._bp3dState().mount)', 90000), '회로 3D');
  ok(await until('W._bdLast && W._bdLast.ok', 60000), '아무것도 안 눌러도 올라감 ' + await ev('return JSON.stringify([W._bdLast,W.__up])'));
  const n0 = await ev('return W.__up.length'); await ev(`W._bdLast=null; W._bp3dState().mount.redo()`); ok(await until('W._bdLast', 30000) && await ev('return W._bdLast.same') && await ev('return W.__up.length') === n0, '모양이 그대로면 다시 안 올림');
  await shot('1-circuit');
  // 기구 조립 — 올린 보드를 돌리고 뒤집은 '단순 모양'(판 + 부품 상자)과 받침판·덮개. 정답 위치를 알고 있다
  await ev(`var U=W.Float32Array, mem=Object.values(W._bdInternals.mem)[0].model, key=Object.keys(W._bdInternals.mem)[0]; W.__key=key;
    // 정답: 보드 (x,y,z) → 조립 (X=z*-1+40, Y=y*?,…): 축 X 에 수직, 한 번 돌리고 뒤집음
    var T=W.__truth=(x,y,z)=>[40-z, 100+x, 200-y];   // 행렬식 = 회전(+1)
    var M=[],mesh=(name,pos,idx)=>{M.push({name:name,color:[.7,.7,.7],pos:new U(pos),nrm:null,idx:new W.Uint32Array(idx)})};
    var cat=(list)=>{var p=[],i=[]; list.forEach(m=>{var b=p.length/3; for(var k=0;k<m.pos.length;k+=3) p.push(...T(m.pos[k],m.pos[k+1],m.pos[k+2])); m.idx.forEach(q=>i.push(q+b));}); return [p,i]};
    var c=cat(mem.meshes); mesh('ADB_SIMPLE',c[0],c[1]);
    var box=(n,a,b)=>{var p=[],i=[],v=[[a[0],a[1],a[2]],[b[0],a[1],a[2]],[b[0],b[1],a[2]],[a[0],b[1],a[2]],[a[0],a[1],b[2]],[b[0],a[1],b[2]],[b[0],b[1],b[2]],[a[0],b[1],b[2]]];[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]].forEach(q=>{var o=p.length/3;q.forEach(k=>p.push(...v[k]));i.push(o,o+1,o+2,o,o+2,o+3)});mesh(n,p,i)};
    box('BASE',[60,0,50],[62,300,350]); box('COVER',[0,-60,60],[1.5,320,330]);
    W.__asm={ms:0,root:{name:'ASM',meshes:[],children:M.map((m,i)=>({name:m.name,meshes:[i],children:[]}))},meshes:M}; return 1`);
  const openMech = extraTd => ev(`var td=W.tabData; ${extraTd || ''} td.bomByUnit={'':{material:'999001',hierarchyOk:true,notes:{},locations:{},_collapsed:{},rows:[{_level:1,IDNRK:'111111',OJTXP:'BASE',MENGE:'1',MMEIN:'EA'},{_level:1,IDNRK:'100001',OJTXP:'AD BD',MENGE:'1',MMEIN:'EA'}]}};
    W.bomPlacementClose&&W.bomPlacementClose(); await S(200); var q={folder:'X',name:'asm.stp',size:10}; td.bomPlacementByUnit={'':{sheets:[{id:'a1',kind:'step',cat:'model3d',title:'asm',file:q,marks:[]}],active:'a1',skip:{}}}; W._bp3dInternals.models[I.fkey(q)]=W.__asm; W.bomPlacementOpen(); return 1`);
  await openMech(`td.projectModels=[];`);
  ok(await until("W._bp3dInternals.views.a1 && W._bp3dInternals.views.a1.ready", 60000), '기구뷰어 조립 3D');
  ok(await until("I.data().sheets.some(s=>s.board)", 20000), '보드 3D 가 자료로 저절로 들어옴 ' + await ev("return JSON.stringify(I.data().sheets.map(s=>s.title))"));
  ok(await until("(W._bp3dInternals.views.a1.bd||[]).length===1", 60000), '코드를 안 붙여도 조립도의 그 보드 자리를 찾음 ' + await ev("var v=W._bp3dInternals.views.a1; return JSON.stringify((v.bd||[]).map(b=>[b.g,b.o,b.sure,b.n,b.rs.map(r=>[r.o,+r.iou.toFixed(3),+r.hole.toFixed(2),+r.hgt.toFixed(3)])]))"));
  const err = () => ev(`var v=W._bp3dInternals.views.a1, p=v.parts.filter(p=>p.userData.bd0&&p.userData.own!=null)[0]; if(!p) return 999; var A=p.geometry.getAttribute('position').array, at=0, mx=0; Object.values(W._bdInternals.mem)[0].model.meshes.forEach(m=>{for(var k=0;k<m.pos.length;k+=3){var t=W.__truth(m.pos[k],m.pos[k+1],m.pos[k+2]); mx=Math.max(mx,Math.hypot(A[at]-t[0],A[at+1]-t[1],A[at+2]-t[2])); at+=3;}}); return mx`);
  const e1 = await err(); ok(e1 < 0.1, '자리·방향이 정답과 같음 — 가장 어긋난 점 ' + e1.toFixed(3) + ' mm'); await sleep(1200);
  await ev(`var v=W._bp3dInternals.views.a1,T=v.THREE,c=v.controls.target.clone(); v.parts[1].visible=v.parts[2].visible=false; v.controls.upright(); v.camera.position.copy(c).add(new T.Vector3(-220,90,120)); v.controls.update(); await S(600)`); await shot('2-mech');
  ok(await ev(`var v=W._bp3dInternals.views.a1; return v.parts.filter(p=>p.userData.bd0).length===1 && v.parts.length===3`), '받침판·덮개는 그대로');
  ok(await ev(`var v=W._bp3dInternals.views.a1; v.host.querySelector('[data-bd-a="on"]').click(); await S(400); var a=v.parts.every(p=>!p.userData.bd0), s=I.data().sheets[0].bdOff; v.host.querySelector('[data-bd-a="on"]').click(); await S(1200); return a&&s===1&&v.bd.length===1&&!I.data().sheets[0].bdOff`), '🔌 회로 3D 단추 — 원래 STEP 모양 ↔ 회로 3D');
  // 회로뷰어에서 바뀌면
  await ev(`var b=W._bdInternals.boards()[0], m=W._bdInternals.mem[b.key].model, md=JSON.parse(JSON.stringify(b.meta)); md.at=new Date(Date.now()+1000).toISOString(); md.sig='x'; var m2={ms:0,root:m.root,x:m.x,meshes:m.meshes.slice(0,2)}; W.__box['PARTS/BOARD 3D|'+b.key+'.step.mesh.gz']=await W._bp3dCodec.encode(m2,0); W.__box['PARTS/BOARD 3D|'+b.key+'.json']=new W.Blob([JSON.stringify(md)]); W.__n0=W._bp3dInternals.views.a1.parts[0].geometry.getAttribute('position').count; await S(600); I.renderAll(); return 1`);
  ok(await until('(function(){var v=W._bp3dInternals.views.a1; return v.bd.length===1 && v.parts[0].geometry.getAttribute("position").count<W.__n0})()', 20000), '회로 3D 가 바뀌면 조립도도 새 모양으로');
  ok(await ev(`var s=I.data().sheets.filter(s=>s.board)[0]; return s.file.at===W._bdInternals.boards()[0].meta.at`), '자료의 보드 3D 도 새것');
  ok(await ev(`var d=I.dataW(); d.sheets=d.sheets.filter(s=>!s.board); await S(500); I.renderAll(); await S(1200); return !I.data().sheets.some(s=>s.board)`), '사람이 지운 자료는 다시 안 들어옴');
  // 크기가 다른 판에 그 코드가 붙어 있으면
  await ev(`W.__asm.meshes[0].pos=W.__asm.meshes[0].pos.map((x,i)=>i%3===1?100+(x-100)*1.05:x); W._bp3dDrop('a1'); W.__toast=[]; var t0=W.showToast; W.showToast=function(m){W.__toast.push(m); return t0.apply(this,arguments)}; return 1`);
  await openMech(`setTimeout(()=>{},0);`); await ev(`I.data().sheets[0].parts={'0.0:0':{code:'100001',name:'x',inst:'0.0'}}; I.renderAll(); return 1`);
  ok(await until("W.__toast.some(m=>/달라 바꾸지 않았습니다/.test(m))", 30000) && await ev("return W._bp3dInternals.views.a1.bd.length===0"), '판 크기가 다르면 바꾸지 않고 알림 — ' + await ev("return W.__toast.filter(m=>/달라/.test(m))[0]||W.__toast.join('/')"));
} catch (e) { fail++; console.log('FAIL 실행 오류 — ' + (e && e.message || e)); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
