// 🧲 부품 3D 쉽게 넣기(js/130) — 줄·3D 위에 놓기, 받기만 하면 등록, 사내에서 찾기, 폴더, 요청 글. 크롬(CDP)·진짜 앱·진짜 STEP(KiCad 공개 커넥터, 인터넷 필요)
//    가짜: tests/pcb-viewer.html 의 경계(부품 라이브러리·NAS) · /doc/dl3d·/doc/find3d(진짜는 tests/test_find3d_route.py) · 치수 저장(nasAppFile) · 확인창.
//    실행: node tests/pcb-3d-collect.cdp.mjs [캡처 폴더]
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const [shots] = process.argv.slice(2), board = '', here = dirname(fileURLToPath(import.meta.url)), PORT = 9400 + Math.floor(Math.random() * 400);
// 합성 보드 — 칩 저항 둘(위·아래), SOT-23, SOIC-8, 이름 없는 커넥터
const synth = () => {
    const decal = (n, pads, w, h) => `${n} M 0 0 1 ${pads.length} ${pads.length} 0 0\nCLOSED 5 0.1 26 -1\n${-w} ${-h}\n${w} ${-h}\n${w} ${h}\n${-w} ${h}\n${-w} ${-h}\n` + pads.map((p, i) => `T${p[0]} ${p[1]} ${p[0]} ${p[1]} ${i + 1}`).join('\n') + `\nPAD 0 3\n-2 ${pads[0][2] || 0.6} R${n === 'J_X04' ? ' 0.9' : ''}\n-1 0 R\n0 0 R\n`;
    const so = []; for (let i = 0; i < 8; i++) so.push([i < 4 ? -2.7 : 2.7, (i < 4 ? 1.905 - i * 1.27 : -1.905 + (i - 4) * 1.27)]);
    const D = { R1005: [[-0.45, 0], [0.45, 0]], SOT23: [[-1, 0.95], [-1, -0.95], [1, 0]], SOIC8: so, J_X04: [[-3, 0], [-1, 0], [1, 0], [3, 0]] };
    const P = [['R1', 'R1005', 10, 10, 90, 'N'], ['R2', 'R1005', 14, 10, 0, 'M'], ['Q1', 'SOT23', 20, 10, 270, 'N'], ['U1', 'SOIC8', 30, 12, 0, 'N'], ['J1', 'J_X04', 30, 25, 0, 'N'], ['J2', 'J_X04', 8, 22, 90, 'M']];
    const pins = P.flatMap(p => D[p[1]].map((_, i) => `${p[0]}.${i + 1}`));
    return '!PADS-POWERPCB-V9.0-METRIC! DESIGN DATABASE ASCII FILE 1.0\n*PCB* GENERAL\n\nUNITS 1\n\n*PARTDECAL* ITEMS\n\n' + Object.keys(D).map(k => decal(k, D[k], k === 'J_X04' ? 5 : 2.5, 2.5)).join('\n') + '\n*PARTTYPE* ITEMS\n\n' + Object.keys(D).map(k => `${k} ${k} UND 0 0 0 0 Y\n`).join('\n') + '\n*PART* ITEMS\n\n' + P.map(p => `${p[0]} ${p[1]}@${p[1]} ${p[2]} ${p[3]} ${p[4]} U ${p[5]} 0 -1 0 -1 0\n`).join('\n') + '\n*ROUTE*\n\n*SIGNAL* N1\n' + pins.slice(0, 2).join(' ') + '\n\n*LINES* LINES ITEMS\n\nBRD BOARD 0 0 1 5\nCLOSED 5 0.1 0\n0 0\n45 0\n45 35\n0 35\n0 0\n\n*END*\n';
};
const extra = { 'x_real.asc': Buffer.from(board ? readFileSync(board) : synth()).toString('base64') };
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--window-size=1500,950', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'std3d-')), '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {}; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s),$$=s=>[...D.querySelectorAll(s)],M=()=>W._bp3dState().mount; ${x}})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(x.slice(0, 200) + ' → ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 400)); return r.result.value; };
    const until = async (x, ms = 20000) => { const e = Date.now() + ms; while (Date.now() < e) { try { if (await ev('return ' + x)) return true; } catch { /* 다시 */ } await sleep(200); } return false; };
    const shot = async (n) => { if (!shots) return; const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(shots, n + '.png'), Buffer.from(r.data, 'base64')); };
    await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__extra=' + JSON.stringify(extra) + ';' });
    await send('Page.navigate', { url: pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=real.asc&ng=R1&full=1' });
    ok(await until("document.getElementById('out').style.display==='none' && !!W._bpPcbInfo() && !!W._bpPcbInfo().parts.J1", 120000), '보드 읽기');
    await ev(`if ($('#bp-ng')) $('#bp-right [data-bp-act="netgraph"]').click(); return 1`); await sleep(400);
    // BOM — 데칼마다 한 줄(가짜). 커넥터 하나는 크기를 모르는 내역
    const codes = await ev(`var s=D.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; D.head.appendChild(s);
        W._index=await (await fetch('../assets/pcb-std3d.json')).json(); var of=W.fetch; W.fetch=function(u,o){ if(String(u).indexOf('pcb-std3d.json')>=0) return Promise.resolve(new W.Response(JSON.stringify(W._index))); return of.apply(W,arguments); };
        var by={}, P=W._bpPcbInfo().parts; Object.keys(P).forEach(r=>{var p=P[r],k=p.decal||p.foot; if(/^(MH|FM|SCH)/.test(r)) return; (by[k]=by[k]||[]).push(r)});
        var n=100000,o={}, desc=k=>/^R/.test(k)?'RES>S,CHP,10K,'+(/\\d{4}/.exec(k)||[''])[0]+',5%':/CAN_5/.test(k)?'CAP>S,POL,100uF,5.0X5.2':/CAN_8/.test(k)?'CAP>D,ELE,220uF,35V,8X11.5':/^C\\d/.test(k)?'MLCC>105,16,'+k.slice(1):/^L_PBY/.test(k)?'BEAD>S,CHP,600,1608':/^LED/.test(k)?'LED>S,GRN,1608':/^J_(SM|200)/.test(k)?'CON>D,NOR,'+k.slice(2)+',4P1MS,200':/^J_X04/.test(k)?'CON>D,NOR,SMW200-04,4P1MS,200':/^J/.test(k)?'JACK X>'+k.slice(2):/^U|SOIC/.test(k)?'IC_X>S,'+k:/SOT|^Q|^D/.test(k)?'TR>S,'+k:k;
        var rows=Object.keys(by).map(k=>{n++; o[k]=String(n); return {_level:1,IDNRK:String(n),OJTXP:desc(k),EBORT:by[k].join(','),MNGKO:String(by[k].length),MENGE:String(by[k].length),MEINS:'EA',WGBEZ60:'회로자재/X'}});
        W._bpPartState().pl.bom={rows:rows,hierarchyOk:true,material:'303373',fetchedAt:'2026-12-16'}; D.querySelector('[data-bp-filter="all"]').click(); return o`);
    await ev(`$('#bp-right [data-bp-act="pcb-3d"]').click()`);
    ok(await until("!!(W._bp3dState() && W._bp3dState().mount)", 90000), '3D 열림');
    ok(await until("M().std && M().meshes.some(m=>m.userData.std)", 90000), '규격 모양이 저절로 들어옴'); await sleep(800);
    const sd = await ev(`var o={},x={}; M().meshes.forEach(m=>{var u=m.userData; if(u.mark)return; (u.std?o:x)[u.part.foot]=u.std||u.kind.label}); return {o,x,n:M().meshes.filter(m=>m.userData.std).length,all:M().meshes.filter(m=>!m.userData.mark).length,note:$('#bp-3d-note').textContent}`);
    console.log('     규격 ' + sd.n + '/' + sd.all + ' · ' + sd.note.slice(0, 70)); if (board) console.log(sd); await shot('1-std');
    // 🧲 넣는 길 — 가짜는 백엔드 두 라우트와 확인창뿐. 파일은 진짜 커넥터 STEP(KiCad JST, 공개)
    await ev(`W.__box={items:{}}; W.nasAppFile={get:async()=>JSON.parse(JSON.stringify(W.__box)),put:async(r,o)=>{W.__box=o},list:async()=>[]}; W.__cf=[]; W.confirm=t=>{W.__cf.push(t);return true}; W.PCB_3D_COLLECT.pollMs=300; W.PCB_3D_COLLECT.anyFocus=1; W.__open=[]; W.open=u=>{W.__open.push(u);return null};
        W.__step=await (await fetch('https://raw.githubusercontent.com/KiCad/kicad-packages3D/b8b3cfdfad88ba66f21002b3de51dc6f7d55ba5a/Connector_JST.3dshapes/JST_PH_S4B-PH-K_1x04_P2.00mm_Horizontal.step')).text();
        W.__dl=[]; W.__hits={}; var of2=W.fetch; W.fetch=function(u,o){ var s=String(u), J=d=>Promise.resolve(new W.Response(JSON.stringify(d)));
          if(s.indexOf('/doc/dl3d')>=0) return s.indexOf('name=')>=0?Promise.resolve(new W.Response(W.__step)):J({ok:true,files:W.__dl});
          if(s.indexOf('/doc/find3d')>=0) { W.__fq=W.__fq||s; return s.indexOf('rel=')>=0?Promise.resolve(new W.Response(W.__step)):J({ok:true,hits:W.__hits,scanned:7,nas:true}); } return of2.apply(W,arguments); }; return W.__step.length`);
    const jc = codes.J_X04, has = () => ev(`return !!(W._pcbDimsRows(M()).find(r=>r.p.code==='${jc}').p.fix||{}).m3d`), cf = () => ev('return W.__cf.length');
    const got = async () => { for (let i = 0; i < 60 && !(await has()); i++) await sleep(500); await sleep(400); return has(); };
    const forget = async () => { await ev(`await W._pcbDimsSave('${jc}', null, true); M().redo(); for (var i=0;i<2;i++) { if (i||$('[data-pd-list]')) $('#bp-3d [data-bp-act="p3-dims"]').click(); await new Promise(r=>setTimeout(r,200)); } return 1`); };
    const drop = (s, name, x, y) => ev(`var dt=new W.DataTransfer(); dt.items.add(new W.File([W.__step],'${name}')); var e=${s}, r=e.getBoundingClientRect(); e.dispatchEvent(new W.DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt,clientX:${x || 'r.left+9'},clientY:${y || 'r.top+9'}})); return 1`);
    await ev(`$('#bp-3d [data-bp-act="p3-dims"]').click(); return 1`); await sleep(400); ok(!(await has()), '처음엔 3D 없음'); await shot('1');
    // 🎨 진짜 워커로 읽은 다이오드 STEP — 한 덩어리지만 면 색(몸통·띠·다리)대로 나뉜다(극 표시를 읽는 근거, js/131 poleMark)
    const fc = await ev(`var b=await (await fetch('https://raw.githubusercontent.com/KiCad/kicad-packages3D/b8b3cfdfad88ba66f21002b3de51dc6f7d55ba5a/Diode_SMD.3dshapes/D_SMA.step')).arrayBuffer(), d=await W._bp3dParse(b,false); return { n:d.meshes.length, c:new Set(d.meshes.map(m=>String(m.color))).size, ok:d.meshes.every(m=>m.idx.every(i=>i<m.pos.length/3)&&(!m.nrm||m.nrm.length===m.pos.length)) }`);
    ok(fc.n === 3 && fc.c === 3 && fc.ok, '다이오드 STEP 의 면 색 나누기 ' + JSON.stringify(fc));
    const rowSel = `[...D.querySelectorAll('[data-pd-row]')].find(w=>w.textContent.indexOf('${jc}')>=0)`;
    // ④ 줄 위에 놓기 — 파일 이름은 품번과 무관
    await drop(rowSel, 'download (3).step'); ok(await got() && await cf() === 1, '치수 줄 위에 놓기 → 이름이 안 맞아도 그 부품에 등록'); await shot('2');
    // 🧭 자동 맞춤(js/131) — 핀이 판을 뚫고 패드 자리에, 몸통은 판 위에. 뒷면·90° 돌린 J2 도 같은 값으로 맞아야 한다
    const land = () => ev(`return ['J1','J2'].map(ref=>{ var m=M().meshes.find(m=>m.userData.part.ref===ref), P=m.geometry.attributes.position, v=M().camera.position.clone(), th=M().board.th/2, s=m.userData.part.side==='b'?-1:1, pins=Object.values(W._bpPcbInfo().parts[ref].pins), far=0, low=1e9, body=1e9; m.updateMatrix();
        var pts=[]; for(var i=0;i<P.count;i++){v.fromBufferAttribute(P,i).applyMatrix4(m.matrix); pts.push([v.x,v.y,v.z*s-th]); low=Math.min(low,v.z*s-th);} pins.forEach(p=>{var d=1e9; pts.forEach(q=>{if(q[2]<-1) d=Math.min(d,Math.hypot(q[0]-p.x,q[1]-p.y))}); far=Math.max(far,d)});
        return {ref,far:+far.toFixed(2),low:+low.toFixed(2)}; })`);
    const ld = await land(); ok(ld.every(x => x.far < 0.45 && x.low < -2 && x.low > -5), '방향·자리 자동 — 핀이 패드에 ' + JSON.stringify(ld));
    await ev(`${rowSel}.querySelector('[data-pd="m3d"]').click(); return 1`); await sleep(500);
    for (const b of ['[data-m3r="0"]', '[data-m3r="2"]']) { await ev(`$('${b}').click(); return 1`); await sleep(300); } const l2 = await land(); await ev(`$('[data-m3="auto"]').click(); return 1`); await sleep(800); const l3 = await land();
    ok(l2.some(x => x.far > 0.45) && l3.every((x, i) => x.far === ld[i].far), '[자동 맞춤] — 일부러 돌려도 제자리로 · ' + await ev(`return $('[data-m3auto]').textContent`)); await shot('5');
    const d0 = await ev(`var t=$('[data-m3="alt"]').textContent; $('[data-m3="alt"]').click(); await new Promise(r=>setTimeout(r,500)); return [t,$('[data-m3="alt"]').textContent,$('[data-m3o="1"]').value]`), l4 = await land(); ok(/1\//.test(d0[0]) && /2\//.test(d0[1]) && l4.every(x => x.far < 0.45), '[다른 방향] — 앞뒤가 바뀌어도 핀은 패드에 ' + d0.join(' → ')); await ev(`$('[data-m3="auto"]').click(); return 1`); await sleep(500); await ev(`$('[data-m3="back"]').click(); return 1`); await sleep(400);
    ok(await ev(`return !$('#bp-list [data-bp-item="${jc}"] .bp-need3d')`), '등록하면 [3D 필요] 가 사라짐');
    await forget(); ok(!(await has()), '되돌림');
    // ④ 3D 부품 위에 놓기
    const p = await ev(`M().view('top'); await new Promise(r=>setTimeout(r,500)); var h=M().renderer.domElement.getBoundingClientRect(), m=M().meshes.find(m=>m.userData.part.ref==='J1'), v=M().camera.position.clone(); m.getWorldPosition(v); v.project(M().camera); return {x:h.left+(v.x+1)/2*h.width,y:h.top+(1-v.y)/2*h.height}`);
    await drop('M().renderer.domElement', 'abc.step', p.x, p.y); ok(await got(), '3D 의 커넥터 위에 놓기 → 그 부품에 등록'); await forget();
    // ① 사이트 열기 → 내려받으면 저절로
    await ev(`${rowSel}.querySelector('[data-pd="find3d"]').click(); return 1`); await sleep(300);
    const its = await ev(`return $$('[data-pick-dd]').filter(e=>e.offsetParent).map(e=>e.textContent)`); ok(its.length >= 5, '3D 찾기 → 고를 곳 ' + its.join(' / ')); await shot('4');
    await ev(`$('[data-pick-dd="1"]').click(); return 1`); await sleep(700); const msg = await ev("return $('[data-pd-bulk3d]').textContent");
    ok((await ev('return W.__open')).length === 1 && /기다리는 중/.test(msg) && !(await has()), '사이트를 열고 기다림 — ' + msg);
    await ev(`W.__dl=[{name:'part.step',size:1}]; return 1`); ok(await got() && !(await ev('return W._pcb3dWaitText()')), '내려받기만 하면 등록, 기다림 끝'); await forget();
    // ② 사내
    await ev(`W.__hits={'${jc}':[{root:'nas',rel:'A/${jc}_CON.step',name:'${jc}_CON.step'}]}; $('[data-pd="house"]').click(); return 1`); ok(await got(), '사내에서 찾기 → 등록');
    const fq = decodeURIComponent(await ev('return W.__fq')); ok(/SMW20004/.test(fq) && !fq.includes(codes.R1005), '커넥터 품번만 찾음 ' + fq.split('?')[1]); await forget();
    // ③ 폴더 거르기 · ⑤ 글
    const pk = await ev(`var L=W._pcb3dLive, fs=[]; for(var i=0;i<30;i++) fs.push(new W.File(['x'],'OTHER-'+i+'77.step')); fs.push(new W.File(['x'],'YH SMW200-04.step')); fs.push(new W.File(['x'],'SMW200-04.pdf')); return W._pcb3dPickFiles(fs,L.rows).map(f=>f.name)`); ok(pk.join() === 'YH SMW200-04.step', '폴더 — 많으면 이 보드 것만 ' + pk);
    const ask = await ev('return W._pcb3dAskText(W._pcb3dLive.rows)'); ok(ask.includes('SMW200-04') && !ask.includes(codes.R1005), '요청 글: ' + ask.split('\n').slice(2, 3));
} catch (e) { fail++; console.log('FAIL 실행 오류 — ' + (e && e.message || e)); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
