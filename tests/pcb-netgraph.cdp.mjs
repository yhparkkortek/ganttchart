// 🔗 연결도(js/117·94) — 크롬 진짜 마우스(CDP)로: 끌어서 이동 · 휠 확대 · 누르면 양쪽 강조·깜박임 · 두 번 누르면 가운데로 · 전체 · 회로도 PDF.
//    진짜: 앱 전체·PDF 읽기(pdf.js)·그리기. 가짜: tests/pcb-viewer.html 의 경계(부품 라이브러리·NAS 받기/쓰기)뿐.
//    실행: node tests/pcb-netgraph.cdp.mjs                                   합성 보드 + 합성 회로도 PDF
//          node tests/pcb-netgraph.cdp.mjs <보드.asc|padsview.txt> <회로도.pdf> <부품> [캡처 폴더]   실제 자료(저장소에 넣지 않는다)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const [board, sch, refA, shots] = process.argv.slice(2), REF = refA || 'U1', real = !!board;
const here = dirname(fileURLToPath(import.meta.url)), prof = mkdtempSync(join(tmpdir(), 'ngcdp-')), PORT = 9400 + Math.floor(Math.random() * 400);
const synthPdf = () => {   // 글자가 살아 있는 한 쪽짜리
    const T = [['U1', 200, 400], ['R1', 320, 400], ['U2', 480, 400], ['I2C_SCL', 250, 420], ['I2C_SCL', 420, 420], ['NRST', 250, 360], ['R3', 320, 340], ['C1', 360, 340], ['R2', 320, 300], ['C4', 120, 200], ['HELLO', 600, 500]];
    const st = 'BT ' + T.map(([t, x, y]) => `/F1 8 Tf 1 0 0 1 ${x} ${y} Tm (${t}) Tj`).join(' ') + ' ET 190 390 40 20 re S', o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${st.length}>>\nstream\n${st}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
    let s = '%PDF-1.4\n', at = []; o.forEach((x, i) => { at.push(s.length); s += `${i + 1} 0 obj\n${x}\nendobj\n`; }); const xr = s.length;
    return Buffer.from(s + `xref\n0 6\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n ').join('\n')}\ntrailer<</Size 6/Root 1 0 R>>\nstartxref\n${xr}\n%%EOF`);
};
const extra = { 'x_SCH.pdf': (sch ? readFileSync(sch) : synthPdf()).toString('base64') }; if (board) extra['x_real.asc'] = readFileSync(board).toString('base64');
const url = pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=' + (board ? 'real.asc' : 'board.asc') + '&ng=' + REF + '&full=1';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--window-size=1500,950', '--user-data-dir=' + prof, '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {}; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s),$$=s=>[...D.querySelectorAll(s)]; return (${x});})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(x + ' → ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 500)); return r.result.value; };
    const until = async (x, ms = 20000) => { const e = Date.now() + ms; while (Date.now() < e) { try { if (await ev(x)) return true; } catch { /* 다시 */ } await sleep(150); } return false; };
    await send('Page.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__extra=' + JSON.stringify(extra) + ';' });
    await send('Page.navigate', { url });
    ok(await until("!!$('#bp-ng-body .ng-svg .ng-c')", 90000), '부품 찾기 → 연결도');
    await ev("(function(){var s=D.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; D.head.appendChild(s);})()"); await sleep(600);
    const shot = async (n) => { if (!shots) return; const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(shots, n + '.png'), Buffer.from(r.data, 'base64')); };
    const mouse = (type, x, y, o = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
    const click = async (p, n = 1) => { for (let i = 1; i <= n; i++) { await mouse('mousePressed', p.x, p.y, { clickCount: i }); await mouse('mouseReleased', p.x, p.y, { clickCount: i }); } await sleep(250); };
    const at = (sel) => ev(`(function(){var b=$('#bp-ng-body').getBoundingClientRect(); for (var e of $$(${JSON.stringify(sel)})) { var q=(e.matches('g')&&e.querySelector('rect')||e).getBoundingClientRect(),x=q.left+q.width/2,y=q.top+Math.min(q.height/2,8); if (x>b.left+4&&x<b.right-4&&y>b.top+4&&y<b.bottom-4) { var h=D.elementFromPoint(x,y); if (h&&(e.contains(h))) return {x,y,ref:e.getAttribute('data-ng-ref'),net:e.getAttribute('data-ng-net')}; } } return null;})()`);
    const st = () => ev('(function(){var s=W._bpNgState().m.st; return {k:s.k,x:s.x,y:s.y};})()'), cur = () => ev("(W._bpNgState().cur||{}).ref||(W._bpNgState().cur||{}).net"), btn = async (a) => { await ev(`$('#bp-ng [data-bp-act="${a}"]').click()`); await sleep(350); };
    const on = (sel) => ev(`$$('#bp-ng-body ${sel}').length`);
    // 🪟 배치 — 좌우 분할 · 경계선 끌기 · 하나만 크게 + 오가기 칩
    const lay = async (n) => { await btn('ng-lay'); await ev(`$('#pick-dd-pop [data-pick-dd="${n}"]').click()`); await sleep(500); return ev("$('#bp-split').dataset.lay"); };
    const rect = (s) => ev(`(function(){var e=$('${s}'); if(!e) return null; var r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2,l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width,h:r.height,vis:getComputedStyle(e).visibility==='visible'&&r.width>0};})()`);
    const inBox = (a, b) => a && b && a.vis && a.l >= b.l - 1 && a.r <= b.r + 1 && a.t >= b.t - 1 && a.b <= b.b + 1;
    const autoLay = await ev("[$('#bp-split').dataset.lay,$('#bp-right').clientWidth].join()"); ok(autoLay === (+autoLay.split(',')[1] >= 1200 ? 'h,' : 'one,') + autoLay.split(',')[1], '처음 배치는 폭에 맞춰: ' + autoLay);
    ok(await lay(3) === 'one' && (await rect('#bp-ng')).vis && !(await rect('#bp-split-a')).vis, '하나만 크게 → 연결도만 보임');
    const pA = await at('.ng-p'); await click(pA); let cp = await rect('#bp-swap-ng');
    ok(inBox(cp, await rect('#bp-ng-body')) && Math.abs(cp.y - pA.y) < 12, `연결도에서 누른 ${pA.ref} 옆에 [도면에서 보기] 칩`); await shot('7-chip-ng');
    const v0 = await st(); await click(cp); let bp = await rect('#bp-swap-board');
    ok((await rect('#bp-split-a')).vis && !(await rect('#bp-ng')).vis && inBox(bp, await rect('#bp-stage')) && await ev("$$('.bp-pcbbk').length") >= 1, '칩 누르기 → 도면으로, 그 부품 깜박임 + 옆에 [연결도로] 칩'); await shot('8-chip-board');
    const zz = await ev("$('#bp-canvas').style.width"); await click(bp); const v1 = await st();
    ok((await rect('#bp-ng')).vis && v1.k === v0.k && v1.x === v0.x && v1.y === v0.y && await on('.ng-p.ng-on') >= 1, '[연결도로] → 보던 자리·배율 그대로 돌아옴');
    await click(await rect('#bp-swap-ng')); ok(await ev("$('#bp-canvas').style.width") === zz, '도면도 보던 배율 그대로'); await click(await rect('#bp-ng-tab')); ok((await rect('#bp-ng')).vis, '도면 오른쪽 아래 단추로도 돌아옴');
    const cb = await rect('#bp-swap-ng'), q1 = { x: cb.l - 40, y: cb.b + 60 }; await mouse('mousePressed', q1.x, q1.y); await mouse('mouseMoved', q1.x + 10, q1.y); await mouse('mouseMoved', q1.x + 40, q1.y + 20); await mouse('mouseReleased', q1.x + 40, q1.y + 20); await sleep(150);
    const cc = await rect('#bp-swap-ng'); ok(Math.abs(cc.l - cb.l - 40) < 2 && Math.abs(cc.t - cb.t - 20) < 2, '끌어서 옮기면 칩도 따라옴');
    const ce = await cur(); ok(await lay(1) === 'h' && await cur() === ce && ce === REF, '좌우 분할 — 가운데 부품은 그대로 ' + ce); const bar = await rect('#bp-split-bar'), g0 = await rect('#bp-ng');
    ok(g0.l > (await rect('#bp-split-a')).l + 100 && Math.abs(g0.t - (await rect('#bp-split-a')).t) < 2 && await ev("$$('.bp-swap').length") === 0, '도면 왼쪽 · 연결도 오른쪽, 칩 없음');
    await mouse('mousePressed', bar.x, bar.y); await mouse('mouseMoved', bar.x - 50, bar.y); await mouse('mouseMoved', bar.x - 100, bar.y); await mouse('mouseReleased', bar.x - 100, bar.y); await sleep(400);
    ok(Math.abs((await rect('#bp-ng')).w - g0.w - 100) < 6, '경계선 끌기 → 비율 바뀜'); await click(await rect('#bp-split-bar'), 2); ok(Math.abs((await rect('#bp-ng')).w - (await rect('#bp-split')).w / 2) < 3, '경계선 두 번 누르기 → 반반');
    await btn('ng-fit'); await shot('1-part');
    // 빈 폭이 줄었나 — 그림이 칸에 맞춰지고 2단계 부품이 나온다
    ok(await ev("W._bpNgState().depth===2 && W._bpNgState().m.st.k>=0.8"), '처음 배율 0.8 이상 · 앞뒤 2단계');
    // ① 끌어서 이동 — 그 뒤 클릭이 고르기로 새지 않는다
    const b = await ev("(function(){var r=$('#bp-ng-body').getBoundingClientRect(); return {x:r.left,y:r.top,w:r.width,h:r.height};})()"), p0 = await at('.ng-p'), s0 = await st(), pk0 = await ev("JSON.stringify(W._bpNgState().pick)");
    await mouse('mousePressed', p0.x, p0.y); await mouse('mouseMoved', p0.x + 30, p0.y + 10); await mouse('mouseMoved', p0.x + 90, p0.y + 40); await mouse('mouseReleased', p0.x + 90, p0.y + 40); await sleep(200);
    const s1 = await st(); ok(Math.abs(s1.x - s0.x - 90) < 1 && Math.abs(s1.y - s0.y - 40) < 1 && await ev("JSON.stringify(W._bpNgState().pick)") === pk0, '끌기 = 이동(90,40), 고르기 안 됨');
    // ② 휠 = 커서 자리 확대
    const q0 = await at('.ng-p'), qx = `$$('#bp-ng-body .ng-p').find(e=>e.getAttribute('data-ng-ref')==='${q0.ref}')`; const bx0 = await ev(`(function(){var r=$$('#bp-ng-body .ng-p').find(e=>{var r=e.querySelector('rect').getBoundingClientRect();return ${q0.x}>=r.left&&${q0.x}<=r.right&&${q0.y}>=r.top&&${q0.y}<=r.bottom}).querySelector('rect').getBoundingClientRect(); return (${q0.x}-r.left)/r.width;})()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: q0.x, y: q0.y, deltaX: 0, deltaY: -120 }); await sleep(200);
    const bx1 = await ev(`(function(){var e=D.elementFromPoint(${q0.x},${q0.y}).closest('.ng-p'); if(!e) return -1; var r=e.querySelector('rect').getBoundingClientRect(); return (${q0.x}-r.left)/r.width;})()`);
    ok((await st()).k > s1.k * 1.1 && Math.abs(bx0 - bx1) < 0.03, '휠 = 확대, 커서 밑 자리 그대로');
    await btn('ng-fit');
    // ③ 누르기 = 양쪽 강조·깜박임, 그림은 그대로
    const c0 = await cur(), p1 = await at('.ng-p'); await click(p1);
    ok(await cur() === c0 && await on('.ng-p.ng-on.ng-bk') >= 1 && await ev("$$('.bp-pcbbk').length") >= 1, `누르기(${p1.ref}) → 연결도 강조·깜박임 + 도면 깜박임, 가운데는 ${c0} 그대로`);
    await shot('2-click');
    const pn = await at('.ng-n'); await click(pn); ok(await on('.ng-w.ng-on') >= 1 && await on('.ng-n.ng-on') >= 1 && await ev("$$('.bp-pcbbk').length") >= 1, `넷 이름 누르기(${pn.net}) → 선·이름 강조 + 도면 핀 깜박임`);
    // ④ 반대: 도면에서 누르면 연결도가 깜박인다
    const dr = await ev(`(function(){var inf=W._bpPcbInfo(),G=W._bomPlacementInternals.measGeo().g,im=$('#bp-canvas img.bp-img'),sb=$('#bp-stage').getBoundingClientRect(),V=W._bpNgState().m.view.refs; for (var r of Object.keys(V)) { if (r==='${p1.ref}'||r==='${c0}') continue; var p=inf.parts[r]; if(!p||!p.pins) continue; var k=Object.keys(p.pins).find(k=>p.pins[k].x!=null&&W._bpNgState().m.view.nets[p.pins[k].net]); if(!k) continue; var c=W._bomPlacementInternals.imgClient(im,(p.pins[k].x-G.minX)/G.w,(G.minY+G.h-p.pins[k].y)/G.h); if(c.x>sb.left+5&&c.x<sb.right-20&&c.y>sb.top+5&&c.y<sb.bottom-20&&D.elementFromPoint(c.x,c.y)===im) return {x:c.x,y:c.y,r};} return null;})()`);
    if (dr) { await ev("$('#bp-pcbsel [data-bp-act=\"pcb-clear\"]').click()"); await sleep(200); await click(dr); const n1 = await on('.ng-on.ng-bk'); await sleep(400); await click(dr); ok(n1 >= 1 && await on('.ng-on.ng-bk') >= 1, `도면 패드 누르기(${dr.r}) → 연결도에서 넷, 또 누르면 부품이 깜박`); } else ok(false, '도면에서 누를 패드를 못 찾음');
    // ⑤ 두 번 누르기 = 가운데로, ◀ = 되돌아가기
    if (await cur() !== c0) await btn('ng-back');
    await btn('ng-fit'); const p2 = await at(`.ng-p:not([data-ng-ref="${c0}"])`); await click(p2, 2); await sleep(300);
    ok(await cur() === p2.ref && await ev("$('#bp-ng-body .ng-c').getAttribute('data-ng-ref')") === p2.ref, `두 번 누르기 → ${p2.ref} 가운데로`);
    await btn('ng-back'); ok(await cur() === c0, '◀ 앞에 보던 부품으로');
    // ⑥ ＋ 펼치기
    const cnt = async () => await on('.ng-p') + await on('.ng-n'), n0 = await cnt(), px = await at('.ng-x'); if (px) { await click(px); ok(await cnt() > n0, '＋ → 이어지는 부품·넷이 늘어남 ' + n0 + '→' + await cnt()); }
    // ⑦ 전체
    const tw0 = Date.now(); await btn('ng-whole'); const tw = Date.now() - tw0;
    ok(/전체 연결도|Whole board/.test(await ev("$('#bp-ng-hd').textContent")) && await on('.ng-blk') >= 1, `전체 연결도 — ${await ev("$('#bp-ng-hd').textContent.slice(0,60)")} · 덩이 ${await on('.ng-blk')} · ${tw}ms`);
    await shot('3-whole');
    const pw = await ev(`(function(){var q=$('#bp-pcb-q'); q.value='${REF}'; q.dispatchEvent(new W.KeyboardEvent('keydown',{key:'Enter',bubbles:true})); return 1;})()`); await sleep(400);
    ok(pw && await on('.ng-c.ng-on') >= 1 && (await st()).k >= 0.55 && !!(await at('.ng-on')), `전체에서 ${REF} 찾기 → 그 자리로 확대·강조`);
    await shot('4-whole-ref');
    // ⑧ 회로도 PDF
    await btn('ng-sch'); ok(await until("!!$('#bp-ng-body .ng-t')", 30000), '회로도 PDF → ' + await ev("$('#bp-ng-hd').textContent.slice(0,90)"));
    await until("!!$('.ng-under canvas.ng-sharp')", 20000);
    ok(await on('.ng-t.ng-on') >= 1 && !!(await at('.ng-t.ng-on')), `고른 ${REF} 이 회로도에서 강조되고 화면 안에 있음`);
    ok(await on('canvas.ng-sharp') === 1, '보이는 자리를 화면 해상도로 다시 그림'); await shot('5-sch');
    const pt = await at(`.ng-t:not(.ng-on)[data-ng-ref]`) || await at('.ng-t:not(.ng-on)'); if (pt) { await click(pt); ok(await on('.ng-t.ng-on.ng-bk') >= 1 && await ev(`(W._bpNgState().pick.ref||W._bpNgState().pick.net)`) === (pt.ref || pt.net) && await ev("$$('.bp-pcbbk').length") >= 1, `회로도에서 누르기(${pt.ref || pt.net}) → 회로도·도면 같이 깜박`); await shot('6-sch-click'); } else ok(false, '회로도에서 누를 글자를 못 찾음');
    const s5 = await st(); await mouse('mousePressed', b.x + b.w / 2, b.y + 60); await mouse('mouseMoved', b.x + b.w / 2 + 20, b.y + 60); await mouse('mouseMoved', b.x + b.w / 2 + 70, b.y + 60); await mouse('mouseReleased', b.x + b.w / 2 + 70, b.y + 60); await sleep(100);
    ok(Math.abs((await st()).x - s5.x - 70) < 1, '회로도도 끌어서 이동');
    await btn('ng-center'); ok(await ev("W._bpNgState().view===''") && await on('.ng-c.ng-on') === 1, '[연결도] 단추 → 그 부품의 연결도로');
    // 🧊 3D 에서도 오가기 칩
    await lay(3); await ev("$('#bp-right [data-bp-act=\"pcb-3d\"]').click()"); ok(await until("!!(W._bp3dState() && W._bp3dState().mount)", 60000), '3D 열림'); await sleep(2500);
    if (await ev("$('#bp-split').dataset.side==='board'")) await btn('ng-swap').catch(() => 0); if (await ev("$('#bp-split').dataset.side==='board'")) await ev("$('#bp-ng-tab').click()"); await sleep(400);
    await ev(`(function(){var q=$('#bp-pcb-q'); q.value='${REF}'; q.dispatchEvent(new W.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`); await sleep(400); if (await cur() !== REF) await btn('ng-center');
    await btn('ng-fit'); const p3 = await at('.ng-p'); await click(p3); await click(await rect('#bp-swap-ng')); await sleep(300);
    const c3 = await rect('#bp-swap-3d'), host = await rect('#bp-3d-body');
    ok((await rect('#bp-split-a')).vis && inBox(c3, host), `3D: 연결도에서 ${p3.ref} → 칩 → 3D 로, 부품 옆에 [연결도로] 칩`); await sleep(1600); await shot('9-chip-3d');
    const g3 = { x: host.l + host.w * .3, y: host.b - 40 }; await mouse('mousePressed', g3.x, g3.y); for (let i = 1; i <= 8; i++) await mouse('mouseMoved', g3.x + i * 6, g3.y); await mouse('mouseReleased', g3.x + 48, g3.y); await sleep(300);
    const c4 = await rect('#bp-swap-3d'); ok(inBox(c4, host) && Math.hypot(c4.l - c3.l, c4.t - c3.t) > 2, '3D 를 돌리면 칩도 따라 움직임'); await shot('10-chip-3d-rot');
    await click(c4); ok((await rect('#bp-ng')).vis && await ev(`W._bpNgState().pick.ref==='${p3.ref}'`) && await on('.ng-p.ng-on') + await on('.ng-c.ng-on') >= 1, '3D 칩 누르기 → 연결도의 그 부품으로');
    // 🔗🧊 3D 에서 넷 — 연결도에서 고르기 · 찾기 칸 · 3D 판 위를 직접 누르기
    const n3 = (js) => ev(`(function(){var m=W._bp3dState().mount, g=m.net ? m.net((W._bpNgState().pick||{}).net||'') : null; return ${js};})()`);
    await btn('ng-fit'); const nn = await at('.ng-n'); await click(nn); await click(await rect('#bp-swap-ng')); await sleep(300);
    const c6 = await rect('#bp-swap-3d');
    ok(await n3(`!!g && g.net===${JSON.stringify(nn.net)} && g.group.parent!=null && g.group.children.length>=2`) && inBox(c6, host), `3D: 연결도에서 넷 ${nn.net} → 3D 에 그려지고 [연결도로] 칩 · 이어진 부품 ${await n3('g.refs.join(" ")')}`);
    const dots = (hex) => ev(`(async function(){var m=W._bp3dState().mount,u=m.png(),i=new W.Image(); await new Promise(r=>{i.onload=r;i.src=u}); var c=D.createElement('canvas'); c.width=i.width;c.height=i.height; var x=c.getContext('2d'); x.drawImage(i,0,0); var d=x.getImageData(0,0,c.width,c.height).data,n=0,h=[${[1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16))}]; for(var k=0;k<d.length;k+=4) if(Math.abs(d[k]-h[0])<40&&Math.abs(d[k+1]-h[1])<40&&Math.abs(d[k+2]-h[2])<40) n++; return n;})()`);
    await sleep(1700); const on3 = await dots('#00e5ff'); await shot('11-net-3d'); ok(on3 > 60, '화면에 넷 색이 실제로 찍힘 ' + on3 + '픽셀');
    ok(await ev(`(function(){var m=W._bp3dState().mount,g=m.net(W._bpNgState().pick.net),r={}; g.refs.forEach(x=>r[x]=1); var a=m.meshes.filter(o=>r[o.userData.part.ref]); return a.length>0&&(g.refs.length>W.PCB_3D.netPartMax||a.every(o=>o.material!==o.userData.mat))&&m.meshes.filter(o=>!r[o.userData.part.ref]).every(o=>o.material===o.userData.mat);})()`), '이어진 부품만 칠해짐');
    await ev("W._bp3dState().mount.view('bottom')"); await sleep(400); const onB = await ev("W._bp3dState().mount.netSpots().filter(p=>p.seen).length"); ok(onB > 0 && await dots('#00e5ff') + on3 > 0, '뒤집어도 넷 자리가 화면에 남음 ' + onB); await shot('12-net-3d-bottom');
    await ev(`(function(){var q=$('#bp-pcb-q'); q.value='${REF}'; q.dispatchEvent(new W.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`); await sleep(1900);
    ok(await ev("W._bp3dState().mount.net('')===null") && await dots('#00e5ff') < 5, '부품을 고르면 넷 표시는 사라짐');
    // 판 위의 배선 자리를 화면 좌표로 구해 진짜 마우스로
    await ev("W._bp3dState().mount.view('top')"); await sleep(500);
    const hit = await ev(`(function(){var m=W._bp3dState().mount,inf=W._bpPcbInfo(),hs=inf.hits,host=$('#bp-3d-body').getBoundingClientRect(),B=m.board.bbox,v=m.camera.position.clone(),cx=(B[0]+B[2])/2,cy=(B[1]+B[3])/2; m.camera.updateMatrixWorld();
        for (var h of hs) { var p=h.p; if(!p.net||p.t!=='path'||p.pour||p.pts.length<2||!/(레이어|Layer) 1$/i.test(h.l)) continue; for (var i=1;i<p.pts.length;i++){ var x=(p.pts[i][0]+p.pts[i-1][0])/2,y=(p.pts[i][1]+p.pts[i-1][1])/2; if (m.meshes.some(o=>{var b=o.userData.box,r=Math.max(b.sx,b.sy)/2+1;return Math.abs(b.x-x)<r&&Math.abs(b.y-y)<r})) continue; v.set(x-cx,y-cy,m.board.th/2).project(m.camera); var X=host.left+(v.x+1)/2*host.width,Y=host.top+(1-v.y)/2*host.height; if(D.elementFromPoint(X,Y)===m.renderer.domElement) return {x:X,y:Y,net:p.net}; } } return null;})()`);
    if (!hit) ok(false, '누를 배선 자리를 못 찾음'); else { await click(hit); const got = await ev("(W._bpNgState().pick||{}).net"); ok(got === hit.net && await dots('#00e5ff') > 20 && inBox(await rect('#bp-swap-3d'), host), `3D 판 위 배선 누르기 → 넷 ${got}`); await shot('13-net-click-3d');
        await ev("$('#bp-pcbsel [data-bp-act=\"pcb-clear\"]').click()"); await sleep(300); ok(await dots('#00e5ff') < 5, '✕ 풀기 → 3D 표시도 사라짐'); }
    if (real) { const t = await ev(`(function(){var N=W._bpPcbInfo().nets,k=Object.keys(N).sort((a,b)=>N[b].pins.length-N[a].pins.length)[0],t=performance.now(); W._bp3dState().mount.net(k); return k+' 핀 '+N[k].pins.length+' · '+Math.round(performance.now()-t)+'ms';})()`); await sleep(300); console.log('     가장 큰 넷 ' + t); await shot('14-net-big-3d'); }
    console.log(pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' OK'));
} catch (e) { console.log('ERROR', e.message); fail++; } finally { ch.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 무시 */ } process.exit(fail ? 1 : 0); }
