// ↶ 부품 3D 배치 되돌리기(Ctrl+Z)·원복 · 레이어 하나씩 보기 · 파일 칩 휴지통 (2026-12-16 사용자 요청). 크롬(CDP) 진짜 마우스·키·진짜 앱·진짜 STEP(KiCad 공개, 인터넷 필요)
//    가짜: tests/pcb-viewer.html 의 경계(부품 라이브러리·NAS) · /doc/dl3d·/doc/find3d(진짜는 tests/test_find3d_route.py) · 치수 저장(nasAppFile) · 확인창.
//    실행: node tests/pcb-undo-layers.cdp.mjs [캡처 폴더]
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
    const rowSel = `[...D.querySelectorAll('[data-pd-row]')].find(w=>w.textContent.indexOf('${jc}')>=0)`;
    // ④ 줄 위에 놓기 — 파일 이름은 품번과 무관
    await drop(rowSel, 'download (3).step'); ok(await got() && await cf() === 1, '치수 줄 위에 놓기 → 이름이 안 맞아도 그 부품에 등록'); await shot('2');
    const key = async (k, code) => { const o = { key: k, code: 'Key' + k.toUpperCase(), windowsVirtualKeyCode: code, modifiers: 2 }; await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...o }); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); await sleep(900); };
    const at = (s) => ev(`var el=${s}; if (!el) return null; el.scrollIntoView({block:'nearest'}); var fr=f.getBoundingClientRect(), r=el.getBoundingClientRect(); return {x:fr.left+r.left+r.width/2,y:fr.top+r.top+r.height/2}`);
    const click = async (s) => { const p = await at(s); if (!p) { ok(false, '누를 곳이 없음 ' + s.slice(0, 90)); return; } for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await sleep(500); };
    const store = () => ev(`return JSON.stringify(W.__box.items['${jc}']||null)`);
    const pose = () => ev(`var m=M().meshes.find(m=>m.userData.part.ref==='J1'); m.geometry.computeBoundingBox(); var b=m.geometry.boundingBox; return [b.min.x,b.min.y,b.min.z,b.max.x,b.max.y,b.max.z].map(v=>v.toFixed(2)).join(',')`);
    const s1 = await store(), p1 = await pose();
    // 🗂 3D 에서 레이어 하나씩 — 진짜 마우스로
    const lz = () => ev(`var m=M(), q=m.layerMesh(); return {i:m.layerNow(), z:q&&+q.position.z.toFixed(2), nm:m.layerNow()>=0?m.layers[m.layerNow()].name:'', parts:m.vis.parts, n:m.layers.length, sel:$('#bp-3d-lay-sel').textContent}`);
    const ink = () => ev(`var q=M().layerMesh(), c=q.material.map.image, d=c.getContext('2d').getImageData(0,0,c.width,c.height).data, n=0; for(var i=3;i<d.length;i+=4) if(d[i]>40) n++; return n`);
    await click(`$('#bp-3d [data-bp-act="p3-layer"]')`); await until('M().layerNow()>=0', 8000); const l0 = await lz(), seenL = {}; seenL[l0.i] = await ink();
    ok(l0.i >= 0 && !l0.parts && l0.sel.startsWith(l0.i + 1 + '/'), '3D 레이어 — 하나만 켜지고 부품은 숨음 ' + JSON.stringify(l0)); await shot('lay3d');
    for (let i = 1; i < l0.n; i++) { const was = (await lz()).i; await click(`$('#bp-3d [data-bp-act="p3-layer-next"]')`); await until(`M().layerNow()!==${was}`, 8000); const q = await lz(); seenL[q.i] = await ink(); }
    ok(Object.keys(seenL).length === l0.n && Object.values(seenL).filter((v) => v > 20).length >= l0.n * 0.6, '▶ 로 모든 레이어를 한 번씩, 그림이 있음 ' + JSON.stringify(seenL));
    const zs = await ev(`var m=M(), o=[]; for (var i=0;i<m.layers.length;i++){ await m.layer(i); o.push([m.layers[i].side, m.layerMesh().position.z]) } return o`);
    ok(zs.filter((z) => z[0] === 't').every((z) => z[1] > 0) && zs.filter((z) => z[0] === 'b').every((z) => z[1] < 0) && zs.some((z) => z[0] === 'b'), '윗면 레이어는 위, 아랫면 레이어는 아래 높이');
    // 여러 개 같이 — 목록에서 진짜 마우스로
    await click(`$('#bp-3d-lay-sel')`); const on = () => ev(`return (M().layersNow()||[]).join()`), rowAt = (i) => `$('[data-p3-lay="${i}"]')`, Ln = l0.n;
    const settle = async (n) => { await until(`(M().layersNow()||[]).length===${n} && !!M().layerMeshes().length`, 20000); await sleep(300); };
    await click(`$('[data-bp-act="p3-layer-none"]')`); await settle(0); ok(await on() === '' && await ev(`return $('#bp-3d-lay-pop').offsetHeight>50`), '전체 해제 — 외곽만, 목록은 열린 채');
    const pair = await ev(`var L=M().layers, r=[L.findIndex(l=>l.side==='t'), L.findIndex(l=>l.side==='b')]; return r`);
    await ev(`${rowAt(pair[0])}.scrollIntoView({block:'center'}); return 1`); await click(rowAt(pair[0])); await settle(1); await ev(`${rowAt(pair[1])}.scrollIntoView({block:'center'}); return 1`); await click(rowAt(pair[1])); await settle(2);
    const zz = await ev(`return M().layerMeshes().map(q=>Math.sign(q.position.z)).sort().join()`); ok(await on() === pair.slice().sort((a, b) => a - b).join() && zz === '-1,1', '윗면·아랫면 레이어를 같이 — 각자 제 높이 ' + pair + ' / ' + zz); await shot('lay3d-two');
    await click(rowAt(pair[1])); await settle(1); ok(await on() === String(pair[0]), '다시 누르면 그 레이어만 빠짐');
    await click(`$('[data-bp-act="p3-layer-all"]')`); await settle(Ln); ok((await on()).split(',').length === Ln && await ev(`return [...D.querySelectorAll('#bp-3d-lay-pop input')].every(c=>c.checked)`), '전체 선택 ' + Ln); await shot('lay3d-all');
    await click(`$('[data-bp-act="p3-layer-def"]')`); await sleep(900); await shot('lay3d-def');
    await click(`$('[data-p3-only="${pair[0]}"]')`); await settle(1); ok(await on() === String(pair[0]), '이것만');
    await click(`$('#bp-3d [data-bp-act="p3-layer"]')`); await sleep(400); const l9 = await lz();
    ok(l9.i === -1 && l9.parts && await ev(`var r=M().renderer, s=$('#bp-3d-lay'); return W.getComputedStyle(s).display==='none' && !M().layerMesh()`), '다시 누르면 원래 3D 로(부품도 다시)');
    // 🍞 안내 글이 단추를 가리지 않는지 — 늘 뜨던 자리(오른쪽 아래)에 단추를 놓고 진짜 마우스로
    const over = () => ev(`var b=[...D.querySelectorAll('button,a,select,input,textarea')].filter(e=>e.offsetWidth).map(e=>[e,e.getBoundingClientRect()]), n=0; W._toastStack.forEach(t=>{var r=t.getBoundingClientRect(); b.forEach(([e,q])=>{ if(q.left<r.right&&q.right>r.left&&q.top<r.bottom&&q.bottom>r.top){var h=D.elementFromPoint((Math.max(q.left,r.left)+Math.min(q.right,r.right))/2,(Math.max(q.top,r.top)+Math.min(q.bottom,r.bottom))/2); if(h&&(h===e||e.contains(h))) n++;} })}); return n`);
    const rects = () => ev(`return W._toastStack.map(t=>{var r=t.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom].map(Math.round)})`);
    const apart = (r) => r.every((a, i) => r.every((b, j) => i >= j || a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]));
    const mk = `var b=D.createElement('button'); b.id='tt'; b.textContent='시험'; b.style.cssText='position:fixed;right:60px;bottom:40px;width:120px;height:28px;z-index:99999'; b.onclick=()=>{W.__tt=(W.__tt||0)+1}; D.body.appendChild(b);`;
    await until('!W._toastStack.length', 15000);
    await ev(`${mk} var t0=W.performance.now(); W.showToast('시험 하나','success',9000); W.__ms=W.performance.now()-t0; W.showToast('시험 둘','warning',9000); return 1`); await sleep(700);
    ok(await over() === 0 && apart(await rects()), '안내 글 둘 — 단추를 안 가리고 서로도 안 겹침 ' + JSON.stringify(await rects()) + ' ' + Math.round(await ev('return W.__ms')) + 'ms'); await shot('toast');
    await ev(`$('#tt').remove(); return 1`); await until('!W._toastStack.length', 15000);
    await ev(`W.showToast('나중에 단추','success',9000); return 1`); await sleep(400); const r0 = JSON.stringify(await rects());
    await ev(`var r=W._toastStack[0].getBoundingClientRect(); ${mk} b.style.right='auto'; b.style.bottom='auto'; b.style.left=(r.left+80)+'px'; b.style.top=(r.top+15)+'px'; return 1`); await sleep(900);
    ok(await over() === 0 && JSON.stringify(await rects()) !== r0, '떠 있는 동안 밑에 단추가 생기면 비켜남');
    // 어디에도 빈자리가 없을 때 — 누름이 밑으로 지나가고 옅어진다
    await ev(`var b=$('#tt'); b.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:99999'; return 1`); await sleep(500);
    const tp = await ev(`var fr=f.getBoundingClientRect(), r=W._toastStack[0].getBoundingClientRect(); return {x:fr.left+r.left+40,y:fr.top+r.top+20}`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...tp }); await sleep(400);
    ok(+(await ev(`return W.getComputedStyle(W._toastStack[0]).opacity`)) < 0.3, '빈자리가 없으면 마우스가 간 단추 위에서 옅어짐');
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...tp, button: 'left', clickCount: 1 });
    ok(await ev('return W.__tt') === 1, '안내 글 위를 눌러도 밑의 단추가 눌림'); await ev(`$('#tt').remove(); return 1`);
    // ① 맞추는 칸 안에서 — 걸음마다
    await click(`${rowSel}.querySelector('[data-pd="m3d"]')`); await click(`$('[data-m3r="0"]')`); const pa = await pose(); await click(`$('[data-m3r="2"]')`); const pb = await pose();
    ok(pa !== p1 && pb !== pa, '돌리면 모양이 바뀜(준비)'); await shot('3');
    await key('z', 90); ok(await pose() === pa, 'Ctrl+Z — 한 걸음 전'); await key('z', 90); ok(await pose() === p1, 'Ctrl+Z 두 번 — 처음 자리'); await key('y', 89); ok(await pose() === pa, 'Ctrl+Y — 다시');
    await click(`$('[data-m3="redo"]')`); await click(`$('[data-m3="first"]')`); ok(await pose() === p1 && await ev(`return $('[data-m3="undo"]').disabled`), '[처음으로]'); ok(await store() === s1, '맞추는 동안 팀 공용 값은 그대로');
    // ② 잘못 맞춘 채 저장 → 되돌리기
    await click(`$('[data-m3r="0"]')`); await click(`$('[data-m3="save"]')`); await until(`!!$('[data-pd-list]') && JSON.stringify(W.__box.items['${jc}']||null)!==${JSON.stringify(s1)}`); await sleep(800); const s2 = await store(), p2 = await pose(); ok(s2 !== s1 && p2 === pa, '잘못 맞춘 채 [이대로 등록]');
    await key('z', 90); ok(await store() === s1 && await pose() === p1, 'Ctrl+Z — 저장한 배치도 되돌아감(저장값·모양)');
    await key('z', 90); ok(await store() === 'null' && !(await has()), 'Ctrl+Z — 3D 등록도 풀림'); await key('z', 90); ok(await store() === 'null', '더 없으면 그대로');
    await key('y', 89); await sleep(600); ok(await store() === s1 && await pose() === p1, 'Ctrl+Y — 등록이 돌아옴'); await click(`$('#bp-3d [data-bp-act="p3-redo"]')`); await sleep(500); ok(await store() === s2 && await pose() === p2, '[다시] 단추');
    // ③ 남이 그 사이 바꾼 것은 안 건드림
    await ev(`W.__box.items['${jc}'].h=77; return 1`); await click(`$('#bp-3d [data-bp-act="p3-undo"]')`); ok(JSON.parse(await store()).h === 77, '다른 사람이 바꾼 값은 되돌리지 않음'); await shot('4');
    // ④ 레이어 하나씩
    await click(`$('#bp-3d [data-bp-act="pcb-3d"]')`); await sleep(1200);
    const vis = () => ev(`var i=$('#bp-canvas img.bp-img'); if(!i) return null; var t=await (await W.fetch(i.src)).text(), d=new W.DOMParser().parseFromString(t,'image/svg+xml'), ids=new Set([...d.querySelectorAll('g[data-l]')].map(g=>g.getAttribute('data-l'))), c=[...d.querySelectorAll('style')].map(s=>s.textContent).join(' '), m=/((?:,?g\\[data-l="\\d+"\\])+)\\{display:none\\}/.exec(c); (m?m[1].match(/\\d+/g):[]).forEach(x=>ids.delete(x)); return ids.size`);
    const saved = () => ev(`return JSON.stringify(W._bpPartState().pl.sheets.map(s=>s.layersOff||0))`), name = () => ev(`return $('#bp-solo-name').textContent`);
    const v0 = await vis(), sh0 = await saved();
    await click(`$('#bp-right [data-bp-act="layer-solo"]')`); const n1 = await name(), v1 = await vis(); ok(v0 > 2 && v1 === 2, `[하나씩] — 그 레이어 + 판 외곽만 ${v0} → ${v1} (${n1})`); await shot('5');
    ok(await ev(`var t=await (await W.fetch($('#bp-canvas img.bp-img').src)).text(); return t.indexOf('g[data-l]{opacity:1}')>=0`), '하나만 볼 땐 투명도 없이 또렷하게');
    await click(`$('#bp-right [data-bp-act="layer-next"]')`); const n2 = await name(); ok(n2 !== n1 && await vis() <= 2, '다음 레이어 — ' + n2); await click(`$('#bp-right [data-bp-act="layer-prev"]')`); ok(await name() === n1, '앞 레이어');
    if (!(await ev(`return !!$('#bp-layers')`))) await click(`$('#bp-right [data-bp-act="layers"]')`);
    const lst = await ev(`return $$('#bp-layers [data-bp-layer]').map(b=>b.getAttribute('data-bp-layer'))`); await click(`$$('#bp-layers [data-bp-layer]')[${lst.length - 1}]`); ok((await ev(`return $('#bp-solo-name').title`)) === lst[lst.length - 1], '목록에서 누른 레이어만');
    await click(`$('#bp-right [data-bp-act="layer-solo"]')`); ok(await vis() === v0 && await saved() === sh0, '끄면 원래 레이어로, 저장값 그대로');
    // ⑤ 칩 안의 휴지통
    ok(await ev(`var t=$$('#bp-right .bp-tab'); return t.length>0 && t.every(b=>b.querySelector('.bp-tab-del')) && !$$('[data-bp-act="sheet-del"]').some(b=>!b.closest('.bp-tab'))`), '파일 칩마다 휴지통, 먼 자리 단추는 없음');
    const act0 = await ev(`var L=W._bpPartState().pl; L.sheets.push({id:'zz1',title:'지울 파일',kind:'image',marks:[],_cc:1,cat:L.sheets[0].cat}); W.bomPlacementRender(); W.__cf=[]; W.confirm=t=>{W.__cf.push(t);return false}; return L.active`); await sleep(500); await shot('6');
    await click(`$('.bp-tab[data-bp-sheet="zz1"] .bp-tab-del')`); await sleep(600);
    const q = await ev(`var L=W._bpPartState().pl; return {cf:W.__cf.join(), act:L.active, has:L.sheets.some(s=>s.id==='zz1')}`); ok(/지울 파일/.test(q.cf) && q.act === act0 && q.has, '안 열린 칩의 휴지통 → 그 파일을 묻고, 취소하면 그대로 ' + JSON.stringify(q.cf.slice(0, 40)));
} catch (e) { fail++; console.log('FAIL 실행 오류 — ' + (e && e.message || e)); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
