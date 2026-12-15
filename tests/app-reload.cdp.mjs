// 🔁 명령줄 새로고침(js/60 TG_QA_ACTIONS.reload) — 작업 중인 탭에서도 되고, 안 되면 이유가 요청한 쪽에 가는지. 실행: node tests/app-reload.cdp.mjs
//    진짜: 앱 전체·페이지 이동·이탈 확인창. 가짜: NAS 파일(브라우저 저장 공간에 두는 nasAppFile).
import { spawn } from 'node:child_process'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, extname, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const root=join(dirname(fileURLToPath(import.meta.url)),'..'), PORT=9400+Math.floor(Math.random()*400), HP=PORT+1000, sleep=ms=>new Promise(r=>setTimeout(r,ms));
http.createServer(async(q,s)=>{try{const p=decodeURIComponent(q.url.split('?')[0]);const b=await readFile(join(root,p));s.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(p)]||'application/octet-stream');s.setHeader('cache-control','max-age=600');s.end(b);}catch{s.statusCode=404;s.end();}}).listen(HP);
const ch=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--window-size=1400,900','--user-data-dir='+mkdtempSync(join(tmpdir(),'rl-')),'--remote-debugging-port='+PORT,'about:blank'],{stdio:'ignore'});
let t;for(let i=0;i<60&&!t;i++){await sleep(300);try{t=(await(await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(x=>x.type==='page')}catch{}}
let dialogs=0;const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const w={};ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.method==='Page.javascriptDialogOpening'){dialogs++;send('Page.handleJavaScriptDialog',{accept:false});}if(w[d.id]){w[d.id](d.result||d);delete w[d.id];}};
const send=(method,params={})=>new Promise(r=>{w[++id]=r;ws.send(JSON.stringify({id,method,params}))});const ev=async x=>{const r=await Promise.race([send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true}),sleep(15000).then(()=>({result:{value:'<멈춤>'}}))]);return r.exceptionDetails?JSON.stringify(r.exceptionDetails).slice(0,300):r.result.value};

let pass=0,fail=0;const ok=(c,l)=>{c?pass++:fail++;console.log((c?'ok   ':'FAIL ')+l)};
await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const K='__nas/';const f={put:async(r,o)=>{localStorage.setItem(K+r,JSON.stringify(o));return{ok:true}},get:async r=>JSON.parse(localStorage.getItem(K+r)),del:async r=>localStorage.removeItem(K+r),list:async()=>[]};Object.defineProperty(window,'nasAppFile',{get:()=>f,set(){},configurable:true});})()`});
const boot=async()=>{for(let i=0;i<80;i++){try{if(await ev("document.readyState==='complete'&&!!(window.TG_QA_ACTIONS&&TG_QA_ACTIONS.reload&&window._autosaveState)")===true)break}catch{}await sleep(250)}await sleep(1500)};
await send('Page.navigate',{url:`http://127.0.0.1:${HP}/kortek_pm.html`});await boot();
const click=async()=>{for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x:700,y:780,button:'left',clickCount:1})};
const res=async(id,ms)=>{const e=Date.now()+ms;while(Date.now()<e){const r=await ev(`localStorage.getItem('__nas/App_Config/TelegramAI/answers/${id}__reload.json')`);if(typeof r==='string'&&r[0]==='{')return JSON.parse(r);await sleep(300)}return null};
const run=async(id,js)=>{dialogs=0;await ev('window.__m=1;'+(js||'')+';1');return ev(`TG_QA_ACTIONS.reload({via:'cli',id:'${id}'})`)}, gone=()=>ev('window.__m===undefined');
await run('a');let r=await res('a',20000);ok(r&&r.ok&&await gone(),'깨끗한 탭 → 새로고침 + 결과 알림: '+(r&&r.text));await boot();
await run('b',"setTimeout(()=>{_markNonGanttDirty()},1500);setTimeout(()=>{window._nonGanttDirty=false},9000)");await sleep(7000);ok(!(await gone()),'기다리는 사이 변경이 생기면 — 저장 전엔 새로고침 안 함');r=await res('b',20000);ok(r&&r.ok&&await gone(),'저장되면 이어서 새로고침: '+(r&&r.text));await boot();
const msg=await run('c',"_markNonGanttDirty();setTimeout(()=>{window._nonGanttDirty=false},6000)");ok(/저장 안 한 변경/.test(msg),'이미 변경이 있으면 이유를 답에: '+msg);r=await res('c',20000);ok(r&&r.ok&&await gone(),'그 변경이 저장되면 새로고침');await boot();
await click();await run('d',"window.addEventListener('beforeunload',e=>{e.preventDefault();e.returnValue=''})");r=await res('d',25000);ok(r&&r.ok&&dialogs===0&&await gone(),'다른 코드가 이탈 확인창을 걸어도 새로고침(확인창 '+dialogs+'번)');await boot();
await run('e',"TG_QA_BRIDGE.reload.maxWaitMs=6000;_markNonGanttDirty()");r=await res('e',20000);ok(r&&!r.ok&&/저장 안 한 변경/.test(r.text)&&!(await gone()),'끝까지 저장 안 되면 안 하고 이유를 알림: '+(r&&r.text));
ok(await ev("window._reloadVerifiedClean===false"),'그만둔 뒤엔 평소 이탈 확인창이 다시 살아 있음');
console.log(pass+'/'+(pass+fail)+(fail?' FAIL':' OK'));ch.kill();process.exit(fail?1:0);
