// 📐 회로 3D 측정(js/115) — 판 외곽 모서리에 붙는지, 치수를 끌어 바깥으로 옮기는지(보조선·화살표·숫자), 지우기,
//    높이(Z)·X·Y·부품·간격·지름·각도. 크롬 진짜 마우스(CDP).
//    실행: node tests/pcb-measure.cdp.mjs                 합성 보드(65 × 35 mm)
//          node tests/pcb-measure.cdp.mjs <보드.asc> [캡처 폴더]   실제 자료(저장소에 넣지 않는다)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const board=process.argv[2]||'', shots=process.argv[3]||'', here=dirname(fileURLToPath(import.meta.url)), PORT=9400+Math.floor(Math.random()*400);
const synth = () => '!PADS-POWERPCB-V9.0-METRIC! DESIGN DATABASE ASCII FILE 1.0\n*PCB* GENERAL\n\nUNITS 1\n\n*PARTDECAL* ITEMS\n\nR1005 M 0 0 1 2 2 0 0\nCLOSED 5 0.1 26 -1\n-1 -0.5\n1 -0.5\n1 0.5\n-1 0.5\n-1 -0.5\nT-0.45 0 -0.45 0 1\nT0.45 0 0.45 0 2\nPAD 0 3\n-2 0.6 R\n-1 0 R\n0 0 R\n\nSW6 M 0 0 1 2 2 0 0\nCLOSED 5 0.1 26 -1\n-3 -3\n3 -3\n3 3\n-3 3\n-3 -3\nT-2 0 -2 0 1\nT2 0 2 0 2\nPAD 0 3\n-2 2.4 R 1.5\n-1 2.4 R\n0 2.4 R\n\n*PARTTYPE* ITEMS\n\nR1005 R1005 UND 0 0 0 0 Y\n\nSW6 SW6 UND 0 0 0 0 Y\n\n*PART* ITEMS\n\nR1 R1005@R1005 30 18 0 U N 0 -1 0 -1 0\n\nSW1 SW6@SW6 45 10 0 U N 0 -1 0 -1 0\n\nSW2 SW6@SW6 55 10 0 U N 0 -1 0 -1 0\n\n*ROUTE*\n\n*SIGNAL* N1\nR1.1 R1.2\n\n*LINES* LINES ITEMS\n\nBRD BOARD 0 0 1 5\nCLOSED 5 0.1 0\n0 0\n65 0\n65 35\n0 35\n0 0\n\n*END*\n';
const extra={'x_real.asc':Buffer.from(board?readFileSync(board):synth()).toString('base64')};
const ch=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--use-angle=swiftshader','--enable-unsafe-swiftshader','--allow-file-access-from-files','--window-size=1500,950','--user-data-dir='+mkdtempSync(join(tmpdir(),'meas-')),'--remote-debugging-port='+PORT,'about:blank'],{stdio:'ignore'});
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms)); let pass=0,fail=0; const ok=(c,l)=>{c?pass++:fail++; console.log((c?'ok   ':'FAIL ')+l);};
try{
 let t=null; for(let i=0;i<60&&!t;i++){await sleep(300); try{t=(await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(x=>x.type==='page');}catch{}}
 const ws=new WebSocket(t.webSocketDebuggerUrl); await new Promise(r=>{ws.onopen=r;});
 let id=0; const wait={}; ws.onmessage=(m)=>{const d=JSON.parse(m.data); if(wait[d.id]){wait[d.id](d.result||d); delete wait[d.id];}};
 const send=(method,params={})=>new Promise(r=>{wait[++id]=r; ws.send(JSON.stringify({id,method,params}));});
 const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:`(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s),M=()=>W._bp3dState().mount; ${x}})()`,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw new Error(x.slice(0,150)+' → '+JSON.stringify(r.exceptionDetails.exception||r.exceptionDetails).slice(0,400)); return r.result.value;};
 const until=async(x,ms=20000)=>{const e=Date.now()+ms; while(Date.now()<e){try{if(await ev('return '+x)) return true;}catch{} await sleep(200);} return false;};
 const shot=async(n)=>{if(!shots) return; const r=await send('Page.captureScreenshot',{format:'png'}); writeFileSync(join(shots,n+'.png'),Buffer.from(r.data,'base64'));};
 const mouse=async(type,x,y,buttons)=>send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'&&!buttons?'none':'left',buttons:buttons||0,clickCount:type==='mouseMoved'?0:1});
 const click=async(x,y)=>{await mouse('mouseMoved',x,y); await mouse('mousePressed',x,y,1); await mouse('mouseReleased',x,y); await sleep(150);};
 await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument',{source:'window.__extra='+JSON.stringify(extra)+';'});
 await send('Page.navigate',{url:pathToFileURL(join(here,'pcb-viewer.html')).href+'?shot=real.asc&full=1'});
 ok(await until("document.getElementById('out').style.display==='none' && !!W._bpPcbInfo()",120000),"보드 읽기");
 await ev(`var s=D.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; D.head.appendChild(s); return 1`);
 await ev(`$('#bp-right [data-bp-act="pcb-3d"]').click()`); ok(await until("!!(W._bp3dState() && W._bp3dState().mount)",90000),'3D');
 await sleep(1500);
 ok(await ev(`var b=D.querySelector('[data-bp-act="p3-meas"]'); return b && /측정/.test(b.textContent)`), '단추 이름 측정');
 await ev(`D.querySelector('[data-bp-act="p3-meas"]').click(); M().view('top'); return 1`); await sleep(800);
 // 판 외곽 bbox 모서리 화면 자리(iframe 기준 + iframe 위치)
 const info=await ev(`var m=M(), b=m.board.bbox, O=m.board.outline, xs=O.map(q=>q[0]), ys=O.map(q=>q[1]), x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys), cx=(b[0]+b[2])/2, cy=(b[1]+b[3])/2, th=m.board.th, cv=m.renderer.domElement.getBoundingClientRect(), fr=document.getElementById('f').getBoundingClientRect();
   var P=(x,y)=>{ var v=new (m.camera.position.constructor)(x-cx,y-cy,th/2).project(m.camera); return [fr.left+cv.left+(v.x+1)/2*cv.width, fr.top+cv.top+(1-v.y)/2*cv.height]; };
   return {W:x1-x0,H:y1-y0,n:O.length,c00:P(x0,y0),c10:P(x1,y0),c01:P(x0,y1),mid:P((x0+x1)/2,y0)}`);
 console.log(JSON.stringify(info));
 const sq=!board||await ev(`var O=M().board.outline,b=O.reduce((a,q)=>[Math.min(a[0],q[0]),Math.min(a[1],q[1])],[1e9,1e9]); return O.some(q=>Math.hypot(q[0]-b[0],q[1]-b[1])<0.01)`); // 둥근 모서리 보드는 귀퉁이 점이 없어 전체 길이 비교를 건너뛴다
 // 모서리 바깥 6px 를 눌러도 판 모서리에 붙는가 → 가로
 await click(info.c00[0]-6,info.c00[1]+6); await click(info.c10[0]+6,info.c10[1]+6);
 const d1=await ev(`return M().measDims()`); console.log(JSON.stringify(d1.map(d=>[d.d,d.lab])));
 ok(d1.length===1 && (!sq||Math.abs(d1[0].d-info.W)<0.05), '가로 '+(d1[0]&&d1[0].lab)+' (판 '+info.W.toFixed(2)+')');
 // 세로 — 아래 모서리, 위 모서리
 await click(info.c00[0]-5,info.c00[1]+5); await click(info.c01[0]-5,info.c01[1]-5);
 const d2=await ev(`return M().measDims()`);
 ok(d2.length===2 && (!sq||Math.abs(d2[1].d-info.H)<0.05), '세로 '+(d2[1]&&d2[1].lab)+' (판 '+info.H.toFixed(2)+')');
 // 숫자 끌기 — 가로 치수를 아래로 60px
 const lr=await ev(`var r=M().measDims()[0], l=[...D.querySelectorAll('#bp-3d-body div')].filter(e=>e.title&&/끌면/.test(e.title))[0], q=l.getBoundingClientRect(), fr=document.getElementById('f').getBoundingClientRect(); return [fr.left+q.left+q.width/2, fr.top+q.top+q.height/2]`);
 await mouse('mouseMoved',lr[0],lr[1]); await mouse('mousePressed',lr[0],lr[1],1);
 for(let k=1;k<=6;k++){ await mouse('mouseMoved',lr[0],lr[1]+k*4,1); await sleep(30); }
 await mouse('mouseReleased',lr[0],lr[1]+24); await sleep(300);
 const d3=await ev(`return M().measDims()`);
 ok(d3[0].off>1 && Math.abs(d3[0].d-d1[0].d)<0.01, '끌어서 바깥으로 — 띄운 거리 '+d3[0].off.toFixed(2)+' mm, 값 그대로');
 ok(Math.abs(d3[0].a[2]-d3[0].b[2])<1e-6, '판 면 위');
 // 세로 치수는 치수선(화면)을 잡고 왼쪽으로
 const sv=d3[1]; const fr=await ev(`var c=M().renderer.domElement.getBoundingClientRect(), fr=document.getElementById('f').getBoundingClientRect(); return [fr.left+c.left, fr.top+c.top]`);
 const mx=fr[0]+(sv.s1[0]+sv.s2[0])/2, my=fr[1]+(sv.s1[1]+sv.s2[1])/2+20;
 await mouse('mouseMoved',mx,my); await mouse('mousePressed',mx,my,1); for(let k=1;k<=5;k++){ await mouse('mouseMoved',mx-k*10,my,1); await sleep(30);} await mouse('mouseReleased',mx-50,my); await sleep(300);
 const d4=await ev(`return M().measDims()`);
 ok(d4.length===2 && d4[1].off>1, '세로 치수선 끌기 — 띄운 거리 '+d4[1].off.toFixed(2)+' (점 추가 안 됨)');
 // 끈 다음 누름이 무시되지 않는가 — 변 가운데(바깥 4px) 한 점
 await click(info.mid[0],info.mid[1]+4); await click(info.c10[0]+5,info.c10[1]+5); const d5=await ev(`return M().measDims()`); ok(d5.length===3 && (!sq||Math.abs(d5[2].a[1]-d5[2].b[1])<1e-6 && Math.abs(d5[2].d-info.W/2)<0.5), '끈 다음 누름도 받음 · 변 위에 붙음(바깥 4px 를 눌러도) '+(d5[2]&&d5[2].lab));
 await shot('meas_top');
 await ev(`M().view('iso'); return 1`); await sleep(600); await shot('meas_iso');
 // 오른쪽 클릭으로 지우기
 await ev(`var l=[...D.querySelectorAll('#bp-3d-body div')].filter(e=>e.title&&/끌면/.test(e.title))[0]; l.dispatchEvent(new W.MouseEvent('contextmenu',{bubbles:true,cancelable:true})); return 1`);
 ok((await ev(`return M().measDims().length`))===2, '오른쪽 클릭 = 지우기');
 // ── 종류별 측정
 const mode=(k)=>ev(`D.querySelector('#bp-3d-meas [data-meas="${k}"]').click(); return 1`), dims=()=>ev(`return M().measDims()`), txt=()=>ev(`return D.querySelector('[data-meas-say]').textContent`);
 const S3=(x,y,z)=>ev(`var m=M(), b=m.board.bbox, cv=m.renderer.domElement.getBoundingClientRect(), fr=document.getElementById('f').getBoundingClientRect(); m.camera.updateMatrixWorld(); var v=new (m.camera.position.constructor)(${x}-(b[0]+b[2])/2,${y}-(b[1]+b[3])/2,${z}).project(m.camera); return [fr.left+cv.left+(v.x+1)/2*cv.width, fr.top+cv.top+(1-v.y)/2*cv.height]`);
 const part=(ref)=>ev(`var m=M(), b=m.board.bbox, o=m.meshes.find(q=>q.userData.part.ref==='${ref}'); if(!o) return null; o.updateMatrixWorld(true); var g=o.geometry.attributes.position, V=o.position.constructor, r=[1e9,-1e9,1e9,-1e9,1e9,-1e9]; for(var i=0;i<g.count;i++){var v=new V().fromBufferAttribute(g,i).applyMatrix4(o.matrixWorld); [v.x+(b[0]+b[2])/2,v.y+(b[1]+b[3])/2,v.z].forEach((q,k)=>{r[k*2]=Math.min(r[k*2],q); r[k*2+1]=Math.max(r[k*2+1],q);});} return r`);
 const cam=(x,y,z,k)=>ev(`var m=M(), b=m.board.bbox, T=m.controls?m.controls.target:null, V=m.camera.position.constructor, c=new V(${x}-(b[0]+b[2])/2,${y}-(b[1]+b[3])/2,${z}); m.camera.position.copy(c).add(new V(${k[0]},${k[1]},${k[2]})); if(T) T.copy(c); m.camera.lookAt(c); if(m.controls) m.controls.update(); m.redraw(); return !!m.controls`);
 const refs=await ev(`return M().meshes.filter(m=>!m.userData.mark).map(m=>m.userData.part.ref)`), A=process.env.PART||(board?refs.find(r=>/^SW/.test(r))||refs[0]:'SW1'), a=await part(A), th=await ev(`return M().board.th`), ax=(a[0]+a[1])/2, ay=(a[2]+a[3])/2; console.log(A,JSON.stringify(a.map(v=>+v.toFixed(2))),'판',th);
 await mode('clear'); await mode('z'); const dist=Math.max(a[1]-a[0],a[3]-a[2],a[5]-a[4],6)*6;
 // 앞쪽 판 변이 보이게 낮은 앞 시점 — 부품 윗면 → 판 아랫면
 ok(await cam(ax,(a[2]+0)/2,0,[dist*0.25,-dist*1.2,dist*0.35]),'시점 옮기기'); await sleep(500);
 const O=await ev(`return M().board.outline`), yb=(()=>{let y=1e9; for(let i=0;i<O.length;i++){const p=O[i],q=O[(i+1)%O.length]; if((p[0]-ax)*(q[0]-ax)<=0&&p[0]!==q[0]) y=Math.min(y,p[1]+(q[1]-p[1])*(ax-p[0])/(q[0]-p[0]));} return y;})();
 await click(...await S3(ax,ay,a[5])); await click(...await S3(ax,yb,-th/2)); let q=await dims(); const real=a[5]+th/2;
 ok(q.length===1&&Math.abs(q[0].d-real)<0.03&&/^H /.test(q[0].lab),'높이 Z — 부품 윗면 → 판 아랫면 '+(q[0]&&q[0].lab)+' (실제 '+real.toFixed(2)+')'); await shot('meas_z');
 if(q[0]){ const c=await ev(`var c=M().renderer.domElement.getBoundingClientRect(), fr=document.getElementById('f').getBoundingClientRect(); return [fr.left+c.left, fr.top+c.top]`), hx=c[0]+(q[0].s1[0]*3+q[0].s2[0])/4, hy=c[1]+(q[0].s1[1]*3+q[0].s2[1])/4;
  await mouse('mouseMoved',hx,hy); await mouse('mousePressed',hx,hy,1); for(let k=1;k<=6;k++){ await mouse('mouseMoved',hx+k*15,hy,1); await sleep(30);} await mouse('mouseReleased',hx+90,hy); await sleep(300); const q2=await dims();
  ok(q2.length===1&&q2[0].off>0.5&&Math.abs(q2[0].d-real)<0.03,'높이 치수 끌어서 바깥으로 — '+q2[0].off.toFixed(2)+' mm, 값 그대로'); await shot('meas_z_off'); }
 await mode('clear'); await mode('part'); await click(...await S3(ax,ay,a[5])); q=await dims(); const lw=q.slice(0,2).map(v=>v.d).sort((x,y)=>x-y), rw=[a[1]-a[0],a[3]-a[2]].sort((x,y)=>x-y), h1=Math.abs(a[5]-th/2);
 ok(q.length===3&&(board||Math.abs(lw[0]-rw[0])<0.02&&Math.abs(lw[1]-rw[1])<0.02)&&Math.abs(q[2].d-h1)<0.02,'부품 — '+await txt()); await shot('meas_part');
 await mode('clear'); await click(...await S3(ax+(a[1]-a[0])/2+1,yb+0.6,th/2)); q=await dims(); ok(q.length===3&&Math.abs(q[2].d-th)<0.02,'판 누르기 — '+await txt());
 if(!board){
  await mode('clear'); await ev(`M().view('top'); return 1`); await sleep(500); const b=await part('SW2');
  await mode('gap'); await click(...await S3(ax,ay,a[5])); await click(...await S3((b[0]+b[1])/2,(b[2]+b[3])/2,b[5])); q=await dims(); ok(q.length===1&&Math.abs(q[0].d-(b[0]-a[1]))<0.02,'부품 간격 — '+await txt());
  await click(...await S3(ax,ay,a[5])); await click(...await S3(20,8,th/2)); q=await dims(); ok(q.length===2&&Math.abs(q[1].d-a[2])<0.02,'부품 ↔ 판 외곽 — '+await txt());
  await mode('clear'); await mode('x'); await click(info.c00[0],info.c00[1]); const top=await S3(65,35,th/2); await click(...top); await mode('y'); await click(...await S3(0,0,th/2)); await click(...top); q=await dims(); ok(q.length===2&&Math.abs(q[0].d-65)<0.02&&Math.abs(q[1].d-35)<0.02,'X·Y 만 — '+q.map(v=>v.lab).join(' / '));
  await mode('clear'); await mode('ang'); await click(...await S3(0,0,th/2)); await click(...await S3(65,0,th/2)); await click(...top); q=await dims(); ok(q.length===1&&Math.abs(q[0].d-Math.atan2(35,65)*180/Math.PI)<0.05,'각도 — '+await txt());
  await mode('clear'); await mode('dia'); await ev(`M().meshes.forEach(m=>m.visible=true); return 1`); for(const p of [[65,0],[65,35],[0,35]]) await click(...await S3(p[0],p[1],th/2)); q=await dims(); ok(q.length===1&&Math.abs(q[0].d-Math.hypot(65,35))<0.05,'지름(세 점) — '+await txt()); await shot('meas_dia');
  await click(...await S3(0,0,th/2)); await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27}); await sleep(200); ok(await ev(`return !!W._bp3dState()`)&&/둥근 모서리/.test(await txt()),'Esc = 찍던 점만 취소');
 } else {
  await mode('clear'); await mode('dia'); const hs=await ev(`return M().board.holes||[]`); console.log('구멍',hs.length);
 }
 await ev(`D.querySelector('[data-bp-act="p3-meas"]').click(); return 1`);
 ok((await ev(`return M().measDims().length + D.querySelectorAll('#bp-3d-body div[title*="끌면"]').length`))===0,'측정 끄면 치수 사라짐');
}catch(e){fail++; console.log('FAIL 실행 오류 — '+(e&&e.message||e));}
console.log(pass+'/'+(pass+fail)); ch.kill(); process.exit(fail?1:0);
