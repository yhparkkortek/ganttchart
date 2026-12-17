// 🧱🔦 규격 부품 모양(js/129) + 목록 ↔ 3D 서로 강조(js/94·122) — 크롬 진짜 마우스(CDP).
//    진짜: 앱 전체·3D·KiCad 공개 라이브러리 받기(인터넷 필요). 가짜: tests/pcb-viewer.html 의 경계(부품 라이브러리·NAS)와 BOM 줄.
//    실행: node tests/pcb-std3d.cdp.mjs                     합성 보드
//          node tests/pcb-std3d.cdp.mjs <보드.asc> [캡처 폴더]   실제 자료(저장소에 넣지 않는다)
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const [board, shots] = process.argv.slice(2), here = dirname(fileURLToPath(import.meta.url)), PORT = 9400 + Math.floor(Math.random() * 400);
// 합성 보드 — 칩 저항 둘(위·아래), SOT-23, SOIC-8, 이름 없는 커넥터
const synth = () => {
    const decal = (n, pads, w, h) => `${n} M 0 0 1 ${pads.length} ${pads.length} 0 0\nCLOSED 5 0.1 26 -1\n${-w} ${-h}\n${w} ${-h}\n${w} ${h}\n${-w} ${h}\n${-w} ${-h}\n` + pads.map((p, i) => `T${p[0]} ${p[1]} ${p[0]} ${p[1]} ${i + 1}`).join('\n') + `\nPAD 0 3\n-2 ${pads[0][2] || 0.6} R\n-1 0 R\n0 0 R\n`;
    const so = []; for (let i = 0; i < 8; i++) so.push([i < 4 ? -2.7 : 2.7, (i < 4 ? 1.905 - i * 1.27 : -1.905 + (i - 4) * 1.27)]);
    // 규격 목록에 없는 직사각 QFP(한 변 8·12핀, 간격 0.7) — 앱이 다리를 세운다. 1번 = 왼쪽 위, 반시계
    const uq = [...[...Array(8)].map((_, i) => [-5.6, 2.45 - i * 0.7, 0.35]), ...[...Array(12)].map((_, i) => [-3.85 + i * 0.7, -4.2]), ...[...Array(8)].map((_, i) => [5.6, -2.45 + i * 0.7]), ...[...Array(12)].map((_, i) => [3.85 - i * 0.7, 4.2])];
    const s6 = [[-1.3, 0.95], [-1.3, 0], [-1.3, -0.95], [1.3, -0.95], [1.3, 0], [1.3, 0.95]];
    const D = { UQX: uq, SOT236: s6, R1005: [[-0.45, 0], [0.45, 0]], SOT23: [[-1, 0.95], [-1, -0.95], [1, 0]], SOIC8: so, J_X04: [[-3, 0], [-1, 0], [1, 0], [3, 0]] };
    const P = [['R1', 'R1005', 10, 10, 90, 'N'], ['R2', 'R1005', 14, 10, 0, 'M'], ['Q1', 'SOT23', 20, 10, 270, 'N'], ['U1', 'SOIC8', 30, 12, 0, 'N'], ['J1', 'J_X04', 30, 25, 0, 'N'], ['U2', 'UQX', 10, 24, 90, 'N'], ['U3', 'UQX', 55, 20, 0, 'M'], ['Q6', 'SOT236', 42, 8, 180, 'N']];
    const pins = P.flatMap(p => D[p[1]].map((_, i) => `${p[0]}.${i + 1}`));
    return '!PADS-POWERPCB-V9.0-METRIC! DESIGN DATABASE ASCII FILE 1.0\n*PCB* GENERAL\n\nUNITS 1\n\n*PARTDECAL* ITEMS\n\n' + Object.keys(D).map(k => decal(k, D[k], k === 'J_X04' ? 5 : 2.5, 2.5)).join('\n') + '\n*PARTTYPE* ITEMS\n\n' + Object.keys(D).map(k => `${k} ${k} UND 0 0 0 0 Y\n`).join('\n') + '\n*PART* ITEMS\n\n' + P.map(p => `${p[0]} ${p[1]}@${p[1]} ${p[2]} ${p[3]} ${p[4]} U ${p[5]} 0 -1 0 -1 0\n`).join('\n') + '\n*ROUTE*\n\n*SIGNAL* N1\n' + pins.slice(0, 2).join(' ') + '\n\n*LINES* LINES ITEMS\n\nBRD BOARD 0 0 1 5\nCLOSED 5 0.1 0\n0 0\n65 0\n65 35\n0 35\n0 0\n\n*END*\n';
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
        var n=100000,o={}, desc=k=>/^R/.test(k)?'RES>S,CHP,10K,'+(/\\d{4}/.exec(k)||[''])[0]+',5%':/CAN_5/.test(k)?'CAP>S,POL,100uF,5.0X5.2':/CAN_8/.test(k)?'CAP>D,ELE,220uF,35V,8X11.5':/^C\\d/.test(k)?'MLCC>105,16,'+k.slice(1):/^L_PBY/.test(k)?'BEAD>S,CHP,600,1608':/^LED/.test(k)?'LED>S,GRN,1608':/^J_(SM|200)/.test(k)?'CON>D,NOR,'+k.slice(2)+',4P1MS,200':/^J/.test(k)?'JACK X>'+k.slice(2):/^U|SOIC/.test(k)?'IC_X>S,'+k:/SOT|^Q|^D/.test(k)?'TR>S,'+k:k;
        var rows=Object.keys(by).map(k=>{n++; o[k]=String(n); return {_level:1,IDNRK:String(n),OJTXP:desc(k),EBORT:by[k].join(','),MNGKO:String(by[k].length),MENGE:String(by[k].length),MEINS:'EA',WGBEZ60:'회로자재/X'}});
        W._bpPartState().pl.bom={rows:rows,hierarchyOk:true,material:'303373',fetchedAt:'2026-12-16'}; D.querySelector('[data-bp-filter="all"]').click(); return o`);
    await ev(`$('#bp-right [data-bp-act="pcb-3d"]').click()`);
    ok(await until("!!(W._bp3dState() && W._bp3dState().mount)", 90000), '3D 열림');
    ok(await until("M().std && M().meshes.some(m=>m.userData.std)", 90000), '규격 모양이 저절로 들어옴'); await sleep(800);
    const sd = await ev(`var o={},x={}; M().meshes.forEach(m=>{var u=m.userData; if(u.mark)return; (u.std?o:x)[u.part.foot]=u.std||u.kind.label}); return {o,x,n:M().meshes.filter(m=>m.userData.std).length,all:M().meshes.filter(m=>!m.userData.mark).length,note:$('#bp-3d-note').textContent}`);
    console.log('     규격 ' + sd.n + '/' + sd.all + ' · ' + sd.note.slice(0, 70)); if (board) console.log(sd); await shot('1-std');
    if (!board) {
        ok(/R_0402/.test(sd.o.R1005) && /SOT-23$/.test(sd.o.SOT23) && /SOIC-8_3.9/.test(sd.o.SOIC8) && !sd.o.J_X04, '칩·SOT-23·SOIC-8 은 제 모양, 커넥터는 안 건드림 ' + JSON.stringify(sd.o));
        const fit = await ev(`var I=W._bpPcbInfo().parts; return ['Q1','R2','U1'].map(r=>{var m=M().meshes.find(m=>m.userData.part.ref===r); m.updateMatrixWorld(); var s=M().std[r]; var e=m.matrix.elements, z=[1e9,-1e9]; var far=0; Object.values(I[r].pins).forEach(p=>{var d=1e9; s.md.feet.forEach(q=>{var x=e[0]*q[0]+e[4]*q[1]+e[12],y=e[1]*q[0]+e[5]*q[1]+e[13]; d=Math.min(d,Math.hypot(x-p.x,y-p.y))}); far=Math.max(far,d)}); return [r,far,e[10],e[14]]})`);
        ok(fit.every(f => f[1] < 0.75), '세운 다리가 패드 위에 앉음(가장 먼 것 mm) ' + fit.map(f => f[0] + ' ' + f[1].toFixed(2)).join(' · ')); ok(fit[1][2] === -1 && fit[1][3] < 0 && fit[0][3] > 0, '아랫면 부품은 뒤집혀 아래에');
    }
    if (!board) {   // ● 1번 핀 점 — 앱이 세운 IC 와 SOT-23-6 에도, 돌리거나 아랫면이어도 1번 핀 쪽에. 원래 점이 있는 SOIC 에는 더 찍지 않는다
        const dot = await ev(`var I=W._bpPcbInfo().parts; return ['U2','U3','Q6','U1','Q1'].map(r=>{var m=M().meshes.find(m=>m.userData.part.ref===r), s=M().std[r], g=s&&s.md.mm.filter(x=>x[0]===W.PCB_STD3D.dot)[0]; if(!g) return [r,null]; m.updateMatrixWorld(); var e=m.matrix.elements,x=g[1][0],y=g[1][1],X=e[0]*x+e[4]*y+e[12],Y=e[1]*x+e[5]*y+e[13], d=Object.keys(I[r].pins).map(k=>[k,Math.hypot(I[r].pins[k].x-X,I[r].pins[k].y-Y)]).sort((a,b)=>a[1]-b[1]); return [r,d.slice(0,2).map(v=>v[0]),s.name]})`);
        ok(dot.slice(0, 3).every(d => d[1] && d[1].includes('1')) && !dot[3][1] && !dot[4][1], '1번 핀 점 — 가장 가까운 핀 ' + JSON.stringify(dot)); await ev(`M().view('top'); return 1`); await sleep(500); await shot('1b-dot');
    }
    const jk = Object.keys(codes).find(k => /^J_X04|62U020S/.test(k)), rk = Object.keys(codes).find(k => /SOIC8|AT24C/.test(k)), jc = codes[jk], rc = codes[rk];
    const sel = `(()=>M().meshes.filter(m=>m.material!==m.userData.mat).map(m=>m.userData.part.ref))()`;
    const lit = async () => { let a = [], same = 0; for (let i = 0; i < 40 && same < 3; i++) { const b = await ev('return ' + sel); same = b.length && b.join() === a.join() ? same + 1 : 0; a = b; await sleep(250); } return a; };   // 깜박임이 끝난 뒤
    // 🔦 왼쪽 목록 → 3D
    const click = async (p) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); };
    const pos = (s) => ev(`var e=$(${JSON.stringify(s)}); e.scrollIntoView({block:'center'}); var r=e.getBoundingClientRect(); return {x:r.left+Math.min(r.width/2,40),y:r.top+r.height/2}`);
    ok(await ev(`return !!$('#bp-list [data-bp-item="${jc}"] .bp-need3d') && !$('#bp-list [data-bp-item="${rc}"] .bp-need3d')`), '왼쪽 목록 — 커넥터에만 [3D 필요] 꼬리표');
    await ev(`M().view('bottom'); return 1`); await click(await pos(`#bp-list [data-bp-item="${jc}"] .bp-code`)); await sleep(2000);
    const r1 = await lit(); ok(r1.length >= 1 && await ev('return M().camera.position.z>0'), '코드 누르기 → 3D 에서 강조, 뒷면을 보고 있었으면 그 면으로 ' + r1); await shot('2-list');
    await click(await pos(`#bp-list [data-bp-item="${rc}"] .bp-desc`)); await sleep(2000);
    const r2 = await lit(); ok(r2.length >= 1 && r2.every(r => !/^J/.test(r)), '내역 쪽을 눌러도 그 부품으로 ' + r2);
    // 📏 치수 목록 ↔ 3D
    await ev(`$('#bp-3d [data-bp-act="p3-dims"]').click(); return 1`); await sleep(400);
    ok(await ev(`var w=[...D.querySelectorAll('[data-pd-row]')].find(w=>w.style.boxShadow); return !!w && w.textContent.indexOf('${rc}')>=0`), '치수 목록을 열면 고른 부품의 줄이 밝음');
    const need = await ev(`var b=$('[data-pd-flt="need"]'); var t=b&&b.textContent; if(b) b.click(); await new Promise(r=>setTimeout(r,300)); var rows=[...D.querySelectorAll('[data-pd-row]')]; return {t,n:rows.length,all:rows.every(r=>/어림/.test(r.textContent)),paint:M().meshes.filter(m=>{var c=Array.isArray(m.material)?m.material[0]:m.material;return c.color.getHexString()==='ff8a1f'}).length}`);
    ok(need.n >= 1 && need.all && need.paint >= 1, `[${need.t}] → ${need.n}줄만, 3D 에 ${need.paint}개 주황`); await shot('3-need');
    await click(await pos('[data-pd-row] b')); await sleep(2000); const r3 = await lit();
    ok(r3.length >= 1, '치수 줄 누르기 → 3D 강조 ' + r3); await shot('4-row');
    const box = await ev(`var h=$('#bp-3d-body').getBoundingClientRect(), m=M().meshes.find(m=>m.userData.part.ref==='${r3[0]}'), v=M().camera.position.clone(); m.getWorldPosition(v); v.project(M().camera); return [(v.x+1)/2,(1-v.y)/2]`); ok(box.every(x => x > 0.03 && x < 0.97), '고른 부품이 화면 안 ' + box.map(x => x.toFixed(2)));
    const hv = await ev(`$('[data-pd-flt="need"]').click(); await new Promise(r=>setTimeout(r,300)); var w=[...D.querySelectorAll('[data-pd-row]')].find(w=>w.textContent.indexOf('${rc}')>=0); w.scrollIntoView({block:'center'}); var r=w.getBoundingClientRect(); return {x:r.left+30,y:r.top+10,col:M().meshes.some(m=>{var c=Array.isArray(m.material)?m.material[0]:m.material;return c.color.getHexString()==='ff8a1f'})}`);
    ok(!hv.col, '다시 누르면 원래 색'); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hv.x, y: hv.y }); await sleep(300); const r4 = await lit(); ok(r4.length >= 1 && r4.join() !== r3.join(), '줄에 마우스를 올리면 3D 에 그 부품 ' + r4);
    // 3D → 목록
    const cp = await ev(`M().view('top'); $('[data-pd-list]').scrollTop=99999; await new Promise(r=>setTimeout(r,400)); M().focus(['${r3[0]}']); await new Promise(r=>setTimeout(r,500)); var h=$('#bp-3d-body').getBoundingClientRect(), m=M().meshes.find(m=>m.userData.part.ref==='${r3[0]}'), v=M().camera.position.clone(); v.set(m.userData.box.x,m.userData.box.y,M().board.th/2+m.userData.box.h*0.9).applyMatrix4(m.parent.matrixWorld).project(M().camera); return {x:h.left+(v.x+1)/2*h.width,y:h.top+(1-v.y)/2*h.height}`);
    await click(cp); await sleep(500); ok(await ev(`var w=[...D.querySelectorAll('[data-pd-row]')].find(w=>w.style.boxShadow); if(!w) return false; var r=w.getBoundingClientRect(),l=$('[data-pd-list]').getBoundingClientRect(); return w.getAttribute('data-pd-refs').split(' ').includes('${r3[0]}') && r.top>=l.top-1 && r.bottom<=l.bottom+1`), '3D 부품 누르기 → 치수 목록의 그 줄이 밝고 화면 안');
    // 📦 STEP
    const st = await ev(`var r=await W._pcbStepFull('T',M(),''); return {real:r.real,fail:r.fail,nauo:(r.text.match(/NEXT_ASSEMBLY_USAGE/g)||[]).length,len:r.text.length}`);
    ok(st.real >= 3 && !st.fail.length && st.nauo >= st.real, 'STEP 에 규격 부품이 원본 모양으로 ' + JSON.stringify(st));
    if (shots) writeFileSync(join(shots, 'b.step'), await ev(`return (await W._pcbStepFull('T',M(),'')).text`));
} catch (e) { fail++; console.log('FAIL 실행 오류 — ' + (e && e.message || e)); }
console.log(pass + '/' + (pass + fail)); ch.kill(); process.exit(fail ? 1 : 0);
