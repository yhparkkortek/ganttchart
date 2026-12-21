// 📐 회로 3D 측정(js/115) — 판 외곽 모서리에 붙는지, 치수를 끌어 바깥으로 옮기는지(보조선·화살표·숫자), 지우기. 크롬 진짜 마우스(CDP).
//    실행: node tests/pcb-measure.cdp.mjs                 합성 보드(65 × 35 mm)
//          node tests/pcb-measure.cdp.mjs <보드.asc> [캡처 폴더]   실제 자료(저장소에 넣지 않는다)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const board=process.argv[2]||'', shots=process.argv[3]||'', here=dirname(fileURLToPath(import.meta.url)), PORT=9400+Math.floor(Math.random()*400);
const synth = () => '!PADS-POWERPCB-V9.0-METRIC! DESIGN DATABASE ASCII FILE 1.0\n*PCB* GENERAL\n\nUNITS 1\n\n*PARTDECAL* ITEMS\n\nR1005 M 0 0 1 2 2 0 0\nCLOSED 5 0.1 26 -1\n-1 -0.5\n1 -0.5\n1 0.5\n-1 0.5\n-1 -0.5\nT-0.45 0 -0.45 0 1\nT0.45 0 0.45 0 2\nPAD 0 3\n-2 0.6 R\n-1 0 R\n0 0 R\n\n*PARTTYPE* ITEMS\n\nR1005 R1005 UND 0 0 0 0 Y\n\n*PART* ITEMS\n\nR1 R1005@R1005 30 18 0 U N 0 -1 0 -1 0\n\n*ROUTE*\n\n*SIGNAL* N1\nR1.1 R1.2\n\n*LINES* LINES ITEMS\n\nBRD BOARD 0 0 1 5\nCLOSED 5 0.1 0\n0 0\n65 0\n65 35\n0 35\n0 0\n\n*END*\n';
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
 ok(await until("document.getElementById('out').style.display==='none' && !!W._bpPcbInfo()",120000),'보드 읽기');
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
 // 모서리 바깥 6px 를 눌러도 판 모서리에 붙는가 → 가로
 await click(info.c00[0]-6,info.c00[1]+6); await click(info.c10[0]+6,info.c10[1]+6);
 const d1=await ev(`return M().measDims()`); console.log(JSON.stringify(d1.map(d=>[d.d,d.lab])));
 ok(d1.length===1 && Math.abs(d1[0].d-info.W)<0.05, '가로 '+(d1[0]&&d1[0].lab)+' (판 '+info.W.toFixed(2)+')');
 // 세로 — 아래 모서리, 위 모서리
 await click(info.c00[0]-5,info.c00[1]+5); await click(info.c01[0]-5,info.c01[1]-5);
 const d2=await ev(`return M().measDims()`);
 ok(d2.length===2 && Math.abs(d2[1].d-info.H)<0.05, '세로 '+(d2[1]&&d2[1].lab)+' (판 '+info.H.toFixed(2)+')');
 // 숫자 끌기 — 가로 치수를 아래로 60px
 const lr=await ev(`var r=M().measDims()[0], l=[...D.querySelectorAll('#bp-3d-body div')].filter(e=>e.title&&/끌면/.test(e.title))[0], q=l.getBoundingClientRect(), fr=document.getElementById('f').getBoundingClientRect(); return [fr.left+q.left+q.width/2, fr.top+q.top+q.height/2]`);
 await mouse('mouseMoved',lr[0],lr[1]); await mouse('mousePressed',lr[0],lr[1],1);
 for(let k=1;k<=6;k++){ await mouse('mouseMoved',lr[0],lr[1]+k*4,1); await sleep(30); }
 await mouse('mouseReleased',lr[0],lr[1]+24); await sleep(300);
 const d3=await ev(`return M().measDims()`);
 ok(d3[0].off>1 && Math.abs(d3[0].d-info.W)<0.05, '끌어서 바깥으로 — 띄운 거리 '+d3[0].off.toFixed(2)+' mm, 값 그대로');
 ok(Math.abs(d3[0].a[2]-d3[0].b[2])<1e-6, '판 면 위');
 // 세로 치수는 치수선(화면)을 잡고 왼쪽으로
 const sv=d3[1]; const fr=await ev(`var c=M().renderer.domElement.getBoundingClientRect(), fr=document.getElementById('f').getBoundingClientRect(); return [fr.left+c.left, fr.top+c.top]`);
 const mx=fr[0]+(sv.s1[0]+sv.s2[0])/2, my=fr[1]+(sv.s1[1]+sv.s2[1])/2+20;
 await mouse('mouseMoved',mx,my); await mouse('mousePressed',mx,my,1); for(let k=1;k<=5;k++){ await mouse('mouseMoved',mx-k*10,my,1); await sleep(30);} await mouse('mouseReleased',mx-50,my); await sleep(300);
 const d4=await ev(`return M().measDims()`);
 ok(d4.length===2 && d4[1].off>1, '세로 치수선 끌기 — 띄운 거리 '+d4[1].off.toFixed(2)+' (점 추가 안 됨)');
 // 끈 다음 누름이 무시되지 않는가 — 변 가운데(바깥 4px) 한 점
 await click(info.mid[0],info.mid[1]+4); await click(info.c10[0]+5,info.c10[1]+5); const d5=await ev(`return M().measDims()`); ok(d5.length===3 && Math.abs(d5[2].a[1]-d5[2].b[1])<1e-6 && Math.abs(d5[2].d-info.W/2)<0.5, '끈 다음 누름도 받음 · 변 위에 붙음(바깥 4px 를 눌러도) '+(d5[2]&&d5[2].lab));
 await shot('meas_top');
 await ev(`M().view('iso'); return 1`); await sleep(600); await shot('meas_iso');
 // 오른쪽 클릭으로 지우기
 await ev(`var l=[...D.querySelectorAll('#bp-3d-body div')].filter(e=>e.title&&/끌면/.test(e.title))[0]; l.dispatchEvent(new W.MouseEvent('contextmenu',{bubbles:true,cancelable:true})); return 1`);
 ok((await ev(`return M().measDims().length`))===2, '오른쪽 클릭 = 지우기');
 await ev(`D.querySelector('[data-bp-act="p3-meas"]').click(); return 1`);
 ok((await ev(`return M().measDims().length + D.querySelectorAll('#bp-3d-body div[title*="끌면"]').length`))===0,'측정 끄면 치수 사라짐');
}catch(e){fail++; console.log('FAIL 실행 오류 — '+(e&&e.message||e));}
console.log(pass+'/'+(pass+fail)); ch.kill(); process.exit(fail?1:0);
