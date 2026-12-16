// 🔗🧊 거버만 있는 보드의 3D 넷 표시(js/127·115·94) — 넷 이름이 없어 이어진 동박(근사)으로. 크롬 진짜 마우스(CDP).
//    진짜: 앱 전체·거버 읽기·동박 연결·3D. 가짜: tests/pcb-viewer.html 의 경계(부품 라이브러리·NAS 받기/쓰기)뿐.
//    실행: node tests/pcb-net3d-gerber.cdp.mjs                        합성 보드(윗면·안쪽·아랫면·드릴·외곽 — 정답을 안다)
//          node tests/pcb-net3d-gerber.cdp.mjs <거버.zip> [캡처 폴더]   실제 자료(저장소에 넣지 않는다)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { crc32 } from 'node:zlib';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const [zip, shots] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url)), prof = mkdtempSync(join(tmpdir(), 'n3g-')), PORT = 9400 + Math.floor(Math.random() * 400);
const mkZip = (files) => {   // 압축 없는 zip
    const L = [], C = []; let at = 0;
    for (const [n, t] of Object.entries(files)) {
        const nm = Buffer.from(n), b = Buffer.from(t), h = Buffer.alloc(30), c = Buffer.alloc(46), cr = crc32(b);
        h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(cr, 14); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(nm.length, 26);
        c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(cr, 16); c.writeUInt32LE(b.length, 20); c.writeUInt32LE(b.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(at, 42);
        L.push(h, nm, b); C.push(c, nm); at += 30 + nm.length + b.length;
    }
    const cd = Buffer.concat(C), e = Buffer.alloc(22), n = Object.keys(files).length; e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(n, 8); e.writeUInt16LE(n, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
    return Buffer.concat([...L, cd, e]);
};
// 60×40 mm. A: 윗면 (10,10)→(20,10) 구멍 → 안쪽 (20,10)→(35,10) 구멍 → 아랫면 (35,10)→(50,10) · B: 윗면 (10,25)→(50,25) · G: 아랫면 면(안에 지운 구멍) · S: 윗면 패드 하나
const gb = (ap, body) => ['%FSLAX33Y33*%', '%MOMM*%', ...ap, '%LPD*%', ...body, 'M02*'].join('\n'), xy = (x, y, d) => `X${x * 1000}Y${y * 1000}D0${d}*`, W = ['%ADD10C,0.3*%', '%ADD11C,1.2*%', '%ADD12R,2X1.2*%', '%ADD13C,4*%'];
const ln = (a, b) => ['D10*', xy(...a, 2), 'G01' + xy(...b, 1)], fl = (d, ...p) => [`D${d}*`, ...p.map((q) => xy(...q, 3))];
const synth = () => mkZip({
    'x.GTL': gb(W, [...ln([10, 10], [20, 10]), ...fl(12, [10, 10]), ...fl(11, [20, 10], [35, 10]), ...ln([10, 25], [50, 25]), ...fl(12, [10, 25], [50, 25]), ...fl(11, [30, 33])]),
    'x.G1': gb(W, [...ln([20, 10], [35, 10]), ...fl(11, [20, 10], [35, 10])]),
    'x.GBL': gb(W, [...ln([35, 10], [50, 10]), ...fl(11, [20, 10], [35, 10], [50, 10]), 'G36*', xy(5, 20, 2), 'G01' + xy(55, 20, 1), xy(55, 38, 1), xy(5, 38, 1), xy(5, 20, 1), 'G37*', '%LPC*%', ...fl(13, [30, 30])]),
    'x.GKO': gb(W, ['D10*', xy(0, 0, 2), 'G01' + xy(60, 0, 1), xy(60, 40, 1), xy(0, 40, 1), xy(0, 0, 1)]),
    'x.DRL': ['M48', 'METRIC,TZ', 'T1C0.600', '%', 'T1', 'X20.0Y10.0', 'X35.0Y10.0', 'M30'].join('\n')
});
const extra = { 'x_gnet.zip': (zip ? readFileSync(zip) : synth()).toString('base64') };
const url = pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=gnet.zip&ng=@none&full=1';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--window-size=1500,950', '--user-data-dir=' + prof, '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {}; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s); return (${x});})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 400)); return r.result.value; };
    const until = async (x, ms) => { const e = Date.now() + ms; while (Date.now() < e) { try { if (await ev(x)) return true; } catch { /* 다시 */ } await sleep(200); } return false; };
    const shot = async (n) => { if (!shots) return; const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(shots, n + '.png'), Buffer.from(r.data, 'base64')); };
    const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    const click = async (p) => { await mouse('mousePressed', p.x, p.y); await mouse('mouseReleased', p.x, p.y); await sleep(350); };
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__extra=' + JSON.stringify(extra) + ';' });
    await send('Page.navigate', { url });
    ok(await until("!!W._bpPcbInfo && !!W._bpPcbInfo() && W._bpPcbInfo().src==='gerber' && !!$('#bp-right [data-bp-act=\"pcb-3d\"]')", 120000), '거버 묶음 열림 · ' + await ev("JSON.stringify(W._bpPcbInfo().connectivity)"));
    await ev("(function(){var s=D.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; D.head.appendChild(s);})()");
    if (!await ev("!!W._bpPcbInfo().nets")) ok(!await ev("!!$('#bp-right [data-bp-act=\"netgraph\"]')"), '거버만이면 연결도 단추는 없음');
    // 2D 도면 — 지운 틈이 실제로 비어 보이나(화면에 올라간 그림의 화소를 읽는다)
    await until("$('#bp-canvas img.bp-img').naturalWidth>0", 20000);
    const pix = (pts) => ev(`(async function(){var im=$('#bp-canvas img.bp-img'),i=new W.Image(); await new Promise((r,x)=>{i.onload=r;i.onerror=x;i.src=im.src}); var g=W._bomPlacementInternals.measGeo().g,c=D.createElement('canvas'); c.width=i.naturalWidth;c.height=i.naturalHeight; var x=c.getContext('2d'); x.drawImage(i,0,0); return ${JSON.stringify(pts)}.map(function(q){var d=x.getImageData(Math.round((q[0]-g.minX)/g.w*c.width),Math.round((g.minY+g.h-q[1])/g.h*c.height),1,1).data; return Math.max(d[0],d[1],d[2]);});})()`);
    if (!zip) { const v = await pix([[45, 33], [30, 30], [28, 25]]); ok(v[0] > 60 && v[1] < 40, '2D: 면은 칠해지고 지운 자리는 바탕 ' + v); }
    await shot('2d');
    if (shots) {   // 아랫면만 확대해서
        await ev("[...D.querySelectorAll('#bp-right button')].find(b=>/^(아랫면|Bottom)$/.test(b.textContent.trim())).click()"); await sleep(900);
        await ev("(function(){for(var i=0;i<7;i++) [...D.querySelectorAll('#bp-right button')].find(b=>/[+＋]$/.test(b.textContent.trim())&&b.textContent.trim().length<3).click(); var s=$('#bp-stage'); s.scrollLeft=s.scrollWidth*.72; s.scrollTop=s.scrollHeight*.25;})()"); await sleep(1500); await shot('2d-bottom');
        await ev("[...D.querySelectorAll('#bp-right button')].find(b=>/^(맞춤|Fit)$/.test(b.textContent.trim())).click()"); await sleep(400);
    }
    if (shots && zip) { const t0 = Date.now(); await ev("(function(){var c={}; W._bpPcbInfo().hits.forEach(h=>{if(h.p.net) c[h.p.net]=(c[h.p.net]||0)+1}); var k=Object.keys(c).sort((a,b)=>c[b]-c[a])[0],q=$('#bp-pcb-q'); var h=W._bpPcbInfo().hits.find(h=>h.p.net===k&&h.p.t==='flash'); var im=$('#bp-canvas img.bp-img'),g=W._bomPlacementInternals.measGeo().g,r=im.getBoundingClientRect(); im.dispatchEvent(new W.MouseEvent('click',{bubbles:true,clientX:r.left+(h.p.x-g.minX)/g.w*r.width,clientY:r.top+(g.minY+g.h-h.p.y)/g.h*r.height}));})()"); await sleep(1500); await shot('2d-net'); await ev("(function(){var b=$('#bp-pcbsel [data-bp-act=\"pcb-clear\"]'); if(b) b.click();})()"); }
    await ev("$('#bp-right [data-bp-act=\"pcb-3d\"]').click()"); ok(await until("!!(W._bp3dState() && W._bp3dState().mount)", 90000), '3D 열림'); await sleep(2000);
    const dots = () => ev("(async function(){var m=W._bp3dState().mount,u=m.png(),i=new W.Image(); await new Promise(r=>{i.onload=r;i.src=u}); var c=D.createElement('canvas'); c.width=i.width;c.height=i.height; var x=c.getContext('2d'); x.drawImage(i,0,0); var d=x.getImageData(0,0,c.width,c.height).data,n=0; for(var k=0;k<d.length;k+=4) if(d[k]<150&&d[k+1]>150&&d[k+2]>150&&d[k+2]-d[k]>60) n++; return n;})()");
    const sel = () => ev("(W._bp3dState().mount.netNow()||{net:''}).net");
    const view = async (v) => { await ev(`W._bp3dState().mount.view('${v}')`); await sleep(450); };
    // 사람처럼 그 자리를 확대해서 누른다 — 보드 전체를 보면 한 화소가 0.4 mm 라 배선을 빗나간다
    const zoom = async (x, y, side) => { await ev(`(function(){var m=W._bp3dState().mount,B=m.board.bbox,X=${x}-(B[0]+B[2])/2,Y=${y}-(B[1]+B[3])/2,u=${side === 'b' ? -1 : 1}; m.controls.target.set(X,Y,u*.8); m.camera.position.set(X,Y-.01,u*45); m.controls.update(); m.redraw();})()`); await sleep(200); };
    // 도면 좌표 → 화면(부품·단추에 가리면 null)
    const spot = (x, y, side) => ev(`(function(){var m=W._bp3dState().mount,h=$('#bp-3d-body').getBoundingClientRect(),B=m.board.bbox,v=m.camera.position.clone(); m.camera.updateMatrixWorld(); v.set(${x}-(B[0]+B[2])/2,${y}-(B[1]+B[3])/2,${side === 'b' ? -1 : 1}*m.board.th/2).project(m.camera); var X=h.left+(v.x+1)/2*h.width,Y=h.top+(1-v.y)/2*h.height; return D.elementFromPoint(X,Y)===m.renderer.domElement?{x:X,y:Y}:null;})()`);
    const drawn = () => ev("(function(){var m=W._bp3dState().mount,g=m.netNow(); if(!g) return null; var z=[],a=g.group.children[0].geometry.attributes.position; for(var i=0;i<a.count;i++) z.push(a.getZ(i)); var h=m.board.th/2; return {n:g.net,sides:Object.keys(g.sides).sort().join(''),pts:g.pts.length,tri:g.group.children.reduce((s,c)=>s+(c.isMesh?c.geometry.attributes.position.count/3:0),0),top:z.some(v=>v>h),bot:z.some(v=>v<-h),mid:z.some(v=>Math.abs(v)<0.001)};})()");
    const clear = async () => { await ev("(function(){var b=$('#bp-pcbsel [data-bp-act=\"pcb-clear\"]'); if(b) b.click();})()"); await sleep(200); };
    if (!zip) {
        await view('top');
        await click(await spot(15, 10, 't')); let a = await drawn(), A = await sel();
        ok(a && a.n === A && a.top && a.mid && a.bot && await dots() > 100, '윗면 배선 누르기 → 구멍을 지나 안쪽·아랫면까지 한 넷으로 그림 ' + JSON.stringify(a)); await shot('g1-A');
        ok((await ev("$('#bp-pcbsel').textContent")).includes('근사'), '근사라고 밝힘');
        await click(await spot(30, 25, 't')); const B = await sel(), b = await drawn(); ok(B && B !== A && b.top && !b.bot && !b.mid, '다른 배선은 다른 넷 · 윗면에만 ' + JSON.stringify(b)); await shot('g2-B');
        await click(await spot(28, 10, 't')); ok(await sel() === B, '안쪽 배선 위(윗면엔 동박 없음)를 눌러도 잘못 고르지 않음');
        await click(await spot(45, 33, 't')); ok(await sel() === B, '아랫면 동박 면을 윗면에서 눌러도 안 고름');
        await view('bottom'); await click(await spot(45, 10, 'b')); ok(await sel() === A, '아랫면에서 같은 넷을 눌러도 같은 이름');
        await click(await spot(45, 33, 'b')); const G = await sel(); const d0 = await dots(); ok(G && G !== A && G !== B && d0 > 2000, '아랫면 동박 면 ' + d0); await shot('g3-pour');
        await clear(); await click(await spot(30, 30, 'b')); ok(await sel() === '', '동박을 지운 자리(LPC)는 안 골라짐'); await shot('g4-lpc');
        await clear(); ok(await dots() < 5, '풀면 사라짐');
    } else {
        for (const side of ['top', 'bottom']) {
            await view(side); const s = side[0];
            const c = await ev(`(function(){var R=W._bomPlacementInternals.measGeo(),m=W._bp3dState().mount,L=R.layers,by={},o=[]; W._bpPcbInfo().hits.forEach(function(h){var p=h.p; if(!p.net||p.clear||p.pour||p.t!=='path'||p.pts.length<2||(L[h.li]||{}).side!=='${s}') return; for(var i=1;i<p.pts.length;i++){var l=Math.hypot(p.pts[i][0]-p.pts[i-1][0],p.pts[i][1]-p.pts[i-1][1]); if(l<(by[p.net]||{l:1}).l) continue; var x=(p.pts[i][0]+p.pts[i-1][0])/2,y=(p.pts[i][1]+p.pts[i-1][1])/2; var B=m.board.bbox; if(x<B[0]+.5||x>B[2]-.5||y<B[1]+.5||y>B[3]-.5) continue; var O=m.board.outline,inP=function(x,y){var c=false; for(var a=0,e=O.length-1;a<O.length;e=a++) if((O[a][1]>y)!==(O[e][1]>y)&&x<(O[e][0]-O[a][0])*(y-O[a][1])/(O[e][1]-O[a][1])+O[a][0]) c=!c; return c;}; if(![[-.5,0],[.5,0],[0,-.5],[0,.5]].every(function(v){return inP(x+v[0],y+v[1]);})) continue; if(m.meshes.some(function(q){var b=q.userData.box,r=Math.max(b.sx,b.sy)/2+1;return Math.abs(b.x-x)<r&&Math.abs(b.y-y)<r})) continue; by[p.net]={l:l,x:x,y:y,net:p.net};}}); var off={}; L.forEach(function(l,i){if(l.side!=='${s}')off[i]=1}); o=Object.values(by).sort((a,b)=>b.l-a.l).filter(function(q){var k=W._pcbPick(W._bpPcbInfo(),q.x,q.y,.05,off); if(k) q.net=k.net; return !!k&&!!k.net;}); return {all:o.length,o:o.filter((x,i)=>i%Math.max(1,Math.ceil(o.length/6))===0).slice(0,6)};})()`);
            console.log(`     ${side}: 누를 수 있는 배선 넷 ${c.all}`); let good = 0, n = 0, bad = [];
            for (const q of c.o) { await clear(); await zoom(q.x, q.y, s); const p = await spot(q.x, q.y, s); if (!p) continue; n++; await click(p); const g = await sel(), d = await drawn(), px = await dots(); if (g === q.net && d && px > 5) good++; else bad.push([q.net, g, px, +q.x.toFixed(2), +q.y.toFixed(2)]); if (n === 1 || n === 3) await shot('r-' + side + n); }
            if (n) ok(good === n, `${side} 배선 누르기 → 그 넷이 그려짐 ${good}/${n} ${bad.length ? JSON.stringify(bad) : ''}`);
        }
        await clear(); await view('iso');
        const big = await ev("(function(){var c={}; W._bpPcbInfo().hits.forEach(h=>{if(h.p.net) c[h.p.net]=(c[h.p.net]||0)+1}); var k=Object.keys(c).sort((a,b)=>c[b]-c[a])[0],t=performance.now(),g=W._bp3dState().mount.net(k); return k+' · 조각 '+c[k]+' · '+Math.round(performance.now()-t)+'ms · 면 '+Object.keys(g.sides)+' · 부품 '+g.refs.length;})()"); await sleep(400); console.log('     가장 큰 넷 ' + big); await shot('r-big');
        console.log('     층 ' + await ev("W._bomPlacementInternals.measGeo().layers.map(l=>l.name+'['+(l.side||'-')+']').join(' / ')"));
    }
    console.log(pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' OK'));
} catch (e) { console.log('ERROR', e.message); fail++; } finally { ch.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 무시 */ } process.exit(fail ? 1 : 0); }
