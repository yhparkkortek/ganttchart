// 💡 이미 등록한 LED·다이오드·전해 콘덴서·커넥터·IC 를 파일을 다시 올리지 않고 새 방식으로 맞추는가 (2026-12-17 사용자 요청). 크롬(CDP) 진짜 앱·진짜 STEP(KiCad 공개, 인터넷 필요)
//    가짜: tests/pcb-viewer.html 의 경계 · 치수 저장(nasAppFile) · NAS 파일(/doc/get) · 파일 올리기(_dsPut). 실행: node tests/pcb-led-refit.cdp.mjs
import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), PORT = 9400 + Math.floor(Math.random() * 400);
// LED 세 종류(같은 1206, 이름만 다름) — 2번 핀이 GND = 캐소드
const T = ['LED_A', 'LED_B', 'LED_C', 'SS14', 'CAP-EL_63'], XY = [[10, 10], [20, 10], [30, 10], [10, 16], [25, 16]], GP = [1.4, 1.4, 1.4, 2, 2.7], REF = ['D1', 'D2', 'D3', 'D4', 'C1'];   // 다이오드는 GND 쪽이 애노드, 콘덴서는 GND 쪽이 −
// 커넥터(핀 넷, 몸통이 앞으로) · 8핀 IC(1번 점) · 곧은 핀 헤더(앞뒤가 같다)
T.push('J_PH4', 'SOIC8', 'J_HDR4'); XY.push([12, 32], [30, 32], [45, 32]); REF.push('J1', 'U1', 'J2');
const so8 = [...Array(8)].map((_, i) => [i < 4 ? -2.475 : 2.475, i < 4 ? 1.905 - i * 1.27 : -1.905 + (i - 4) * 1.27]);
const SHAPE = T.map((k, i) => i < 5 ? { p: [[-GP[i], 0], [GP[i], 0]], b: [-2.5, -1.2, 2.5, 1.2], pad: (i < 3 ? 1.4 : 1.8) + ' R' } : i === 5 ? { p: [-3, -1, 1, 3].map(x => [x, 0]), b: [-4.95, -6.25, 4.95, 1.35], pad: '1.2 R 0.75' } : i === 6 ? { p: so8, b: [-1.95, -2.45, 1.95, 2.45], pad: '0.8 R' } : { p: [-3.81, -1.27, 1.27, 3.81].map(x => [x, 0]), b: [-5.08, -1.27, 5.08, 1.27], pad: '1.7 R 1' });
const box5 = b => `${b[0]} ${b[1]}\n${b[2]} ${b[1]}\n${b[2]} ${b[3]}\n${b[0]} ${b[3]}\n${b[0]} ${b[1]}\n`;
const synth = '!PADS-POWERPCB-V9.0-METRIC! DESIGN DATABASE ASCII FILE 1.0\n*PCB* GENERAL\n\nUNITS 1\n\n*PARTDECAL* ITEMS\n\n' + T.map((k, i) => `${k} M 0 0 1 ${SHAPE[i].p.length} 1 0 0\nCLOSED 5 0.1 26 -1\n${box5(SHAPE[i].b)}${SHAPE[i].p.map((q, n) => `T${q[0]} ${q[1]} ${q[0]} ${q[1]} ${n + 1}\n`).join('')}PAD 0 3\n-2 ${SHAPE[i].pad}\n-1 0 R\n0 0 R\n`).join('\n') + '\n*PARTTYPE* ITEMS\n\n' + T.map(k => `${k} ${k} UND 0 0 0 0 Y\n`).join('\n') + '\n*PART* ITEMS\n\n' + T.map((k, i) => `${REF[i]} ${k}@${k} ${XY[i][0]} ${XY[i][1]} 0 U N 0 -1 0 -1 0\n`).join('\n') + '\n*ROUTE*\n\n' + ['D1.2 D2.2', 'D2.2 D3.2', 'D3.2 D4.2', 'D4.2 C1.2'].map(x => `*SIGNAL* GND\n${x}\n\n`).join('') + '*LINES* LINES ITEMS\n\nBRD BOARD 0 0 1 5\nCLOSED 5 0.1 0\n' + box5([0, 0, 60, 45]) + '\n*END*\n';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--window-size=1500,950', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'ledfit-')), '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {}; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s),M=()=>W._bp3dState().mount; ${x}})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(x.slice(0, 200) + ' → ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 400)); return r.result.value; };
    const until = async (x, ms = 20000) => { const e = Date.now() + ms; while (Date.now() < e) { try { if (await ev('return ' + x)) return true; } catch { /* 다시 */ } await sleep(200); } return false; };
    await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__extra=' + JSON.stringify({ 'x_real.asc': Buffer.from(synth).toString('base64') }) + ';' });
    await send('Page.navigate', { url: pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=real.asc&ng=D1&full=1' });
    ok(await until("document.getElementById('out').style.display==='none' && !!W._bpPcbInfo() && !!W._bpPcbInfo().parts.D3", 120000), '보드 읽기');
    const it = (orig, q, off, fit) => ({ l: 3.2, w: 1.6, h: 1.1, src: 'm3d', name: 'LED', m3d: { file: 'x.stp', orig, size: 1, at: '2026-12-15T00:00:00.000Z', q, off, ...(fit ? { fit } : {}) } });
    const open = async () => { await ev(`$('#bp-right [data-bp-act="pcb-3d"]').click()`); return until('!!(W._bp3dState() && W._bp3dState().mount)', 90000); };
    await ev(`W.localStorage.setItem('gantt_pcb_std3d_off','1'); W.__puts=[]; W._dsPut=async(d,x)=>{W.__puts.push(x.name);return{ok:true}}; W.__gets=[]; W.__toast=[]; var ot=W.showToast; W.showToast=function(m){W.__toast.push(String(m)); return ot&&ot.apply(W,arguments)};
        W.__st={}; for (var p of [['x','LED_SMD.3dshapes/LED_1206_3216Metric'],['d','Diode_SMD.3dshapes/D_SMA'],['c','Capacitor_SMD.3dshapes/CP_Elec_6.3x7.7'],['j','Connector_JST.3dshapes/JST_PH_S4B-PH-K_1x04_P2.00mm_Horizontal'],['u','Package_SO.3dshapes/SOIC-8_3.9x4.9mm_P1.27mm'],['h','Connector_PinHeader_2.54mm.3dshapes/PinHeader_1x04_P2.54mm_Vertical']]) W.__st[p[0]]=await (await fetch('https://raw.githubusercontent.com/KiCad/kicad-packages3D/b8b3cfdfad88ba66f21002b3de51dc6f7d55ba5a/'+p[1]+'.step')).text(); W.__step=W.__st.x;
        W.__box={items:{}}; W.nasAppFile={get:async()=>JSON.parse(JSON.stringify(W.__box)),put:async(r,o)=>{W.__box=o},list:async()=>[]};
        var of=W.fetch; W.fetch=function(u,o){ var s=String(u); if(s.indexOf('/doc/get')>=0&&s.indexOf('3D%20MODEL')>=0){ W.__gets.push(s); var nm=/name=(\\w)\\.stp/.exec(s)[1]; return Promise.resolve(s.indexOf('.mesh.gz')>=0?(nm==='x'&&W.__mesh?new W.Response(W.__mesh):new W.Response('',{status:404})):new W.Response(W.__st[nm])); } return of.apply(W,arguments); }; return 1`);
    ok(await open(), '3D 열림(등록 없음)');
    // 옛 저장본처럼 면 색 없이 한 덩어리인 화면용 파일 + 올바른 자세를 앱에게 물어본다
    const keys = await ev(`return W._pcbDimsRows(M()).map(r=>[r.key,r.refs.join()])`); const K = REF.map(r => (keys.find(k => k[1] === r) || [])[0]); ok(K.every(Boolean), '부품 열쇠 ' + K.join());
    const good = await ev(`var md=await W._bp3dParse(new TextEncoder().encode(W.__step).buffer,false), row=W._pcbDimsRows(M()).find(r=>r.refs[0]==='D1'), r=W._pcbM3dAuto(M(),row,md); W.__mesh=await (await W._bp3dCodec.encode({meshes:[md.meshes.reduce((o,m)=>{var n=o.pos.length/3; return {name:'x',color:null,nrm:null,pos:Float32Array.from([...o.pos,...m.pos]),idx:Uint32Array.from([...o.idx,...[...m.idx].map(i=>i+n)])}},{pos:[],idx:[]})]},1)).arrayBuffer(); return {q:r.q,off:r.off,sure:r.sure,pole:r.pole}`);
    ok(good.sure && good.pole === true, '이 보드에서 극까지 확실한 LED ' + JSON.stringify(good));
    const bad = [good.q[0], good.q[1], (good.q[2] + 2) % 4];
    const box = { [K[0]]: it('LED.step', bad, good.off), [K[1]]: it('BOARD.step ▸ D2', bad, good.off), [K[2]]: it('LED.step', bad, [0.4, 0.3, 0]) };
    const g2 = {}; for (const [k, f] of [[3, 'd'], [4, 'c'], [5, 'j'], [6, 'u'], [7, 'h']]) {   // 나머지 — 앱이 바르게 맞춘 자세를 얻고 반대로 등록해 둔다
        g2[k] = await ev(`var md=await W._bp3dParse(new TextEncoder().encode(W.__st.${f}).buffer,false), r=W._pcbM3dAuto(M(),W._pcbDimsRows(M()).find(r=>r.refs[0]==='${REF[k]}'),md); return {q:r.q,off:r.off,sure:r.sure,pole:r.pole}`);
        ok(g2[k].sure && (k > 4 || g2[k].pole === true), REF[k] + ' 확실 ' + JSON.stringify(g2[k])); const b = it(f + '.step', [g2[k].q[0], g2[k].q[1], (g2[k].q[2] + 2) % 4], k === 5 ? [0, 0, 0] : g2[k].off); b.m3d.file = f + '.stp'; box[K[k]] = b; }
    const reopen = async () => { await ev(`$('#bp-3d [data-bp-act="p3-close"]') ? $('#bp-3d [data-bp-act="p3-close"]').click() : $('#bp-right [data-bp-act="pcb-3d"]').click()`); await sleep(500); const o = await ev(`return !(W._bp3dState()&&W._bp3dState().mount)`); if (!o) console.log('  (3D 가 안 닫힘)'); return open(); };
    const q = (k) => ev(`var m=W.__box.items['${k}'].m3d; return JSON.stringify([m.q,m.off,m.fit||null])`);
    await ev(`W.__box={items:${JSON.stringify(box)}}; await W._pcbDimsLoad(true); return 1`); ok(await reopen(), '옛 등록 셋을 넣고 다시 열기');
    ok(await until(`W.__box.items['${K[0]}'].m3d.fit===1`, 60000), '파일을 다시 올리지 않아도 고쳐진다'); await sleep(600);
    await until("W.__toast.some(t=>t.indexOf('이미 등록한 부품')>=0)", 20000);
    ok(await q(K[0]) === JSON.stringify([good.q, good.off, 1]), '극이 바로 선 자세로 ' + await q(K[0]));
    for (const k of [3, 4, 5, 6]) ok(JSON.parse(await q(K[k]))[2] === 1 && JSON.stringify(JSON.parse(await q(K[k]))[0]) === JSON.stringify(g2[k].q), '등록한 ' + ['다이오드', '전해 콘덴서', '커넥터', 'IC'][k - 3] + '도 바로 선다 ' + await q(K[k]));
    ok(await q(K[7]) === JSON.stringify([[g2[7].q[0], g2[7].q[1], (g2[7].q[2] + 2) % 4], g2[7].off, null]), '앞뒤가 똑같이 맞는 것은 그대로 ' + await q(K[7]));
    ok(await q(K[1]) === JSON.stringify([bad, good.off, null]), '보드 조립 파일에서 떼어 온 것은 그대로');
    ok(await q(K[2]) === JSON.stringify([bad, [0.4, 0.3, 0], null]), '손으로 밀어 맞춘 것은 그대로');
    ok(await ev(`return W.__toast.filter(t=>t.indexOf('이미 등록한 부품 5종')>=0).length`) === 1, '고친 것을 한 번 알린다');
    ok(await ev(`return W.__puts.join()`) === 'x.stp.mesh.gz' && await ev(`return W.__gets.some(s=>/x\\.stp&/.test(s))`), '색이 없는 옛 저장본은 NAS 원본을 읽어 색까지 고친다 ' + await ev(`return W.__puts.join()`));
    ok(await ev(`var r=await W._pcbDimsUndo(-1); M().redo(); return !!r`) && await q(K[0]) === JSON.stringify([bad, good.off, 'keep']), '되돌리기 — 옛 자세로 ' + await q(K[0]));
    ok(await reopen(), '다시 열기'); await sleep(4000); ok(await q(K[0]) === JSON.stringify([bad, good.off, 'keep']), '되돌린 것은 다시 건드리지 않는다');
    console.log(`${pass}/${pass + fail}`);
} catch (e) { console.log('FAIL', e.message); fail++; } finally { ch.kill(); process.exit(fail ? 1 : 0); }
