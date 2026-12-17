// 🧬 대표 커넥터 3D 하나로 핀 수가 다른 커넥터가 저절로 만들어지는가 (2026-12-17 사용자 요청). 크롬(CDP) 진짜 앱·진짜 STEP(KiCad 공개 JST PH, 인터넷 필요)
//    정답이 있다 — 5핀 파일로 만든 3·4핀을 제조사 3·4핀 파일과 크기·부피로 맞대 본다. 가짜: tests/pcb-viewer.html 의 경계 · 치수 저장(nasAppFile) · NAS 파일(/doc/get·_dsPut) · BOM 내역. 실행: node tests/pcb-wafer-vary.cdp.mjs
import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), PORT = 9400 + Math.floor(Math.random() * 400);
// 커넥터 넷 — 3핀·4핀(같은 계열) · 5핀(대표가 들어갈 수도) · 4핀이지만 간격이 다른 자리(안 맞아야 한다)
const REF = ['J1', 'J2', 'J3', 'J4'], PINS = [3, 4, 5, 4], PITCH = [2, 2, 2, 2.5], XY = [[12, 12], [30, 12], [48, 12], [20, 32]], CODE = ['990003', '990004', '990005', '990014'];
const box5 = (b) => `${b[0]} ${b[1]}\n${b[2]} ${b[1]}\n${b[2]} ${b[3]}\n${b[0]} ${b[3]}\n${b[0]} ${b[1]}\n`;
const shape = PINS.map((n, i) => { const x = [...Array(n)].map((_, k) => (k - (n - 1) / 2) * PITCH[i]), w = (n - 1) * PITCH[i] / 2 + 1.95; return { p: x, b: [-w, -6.25, w, 1.35] }; });
const synth = '!PADS-POWERPCB-V9.0-METRIC! DESIGN DATABASE ASCII FILE 1.0\n*PCB* GENERAL\n\nUNITS 1\n\n*PARTDECAL* ITEMS\n\n' + REF.map((r, i) => `DK_${r} M 0 0 1 ${PINS[i]} 1 0 0\nCLOSED 5 0.1 26 -1\n${box5(shape[i].b)}${shape[i].p.map((x, n) => `T${x} 0 ${x} 0 ${n + 1}\n`).join('')}PAD 0 3\n-2 1.2 R 0.75\n-1 0 R\n0 0 R\n`).join('\n') + '\n*PARTTYPE* ITEMS\n\n' + REF.map((r) => `DK_${r} DK_${r} UND 0 0 0 0 Y\n`).join('\n') + '\n*PART* ITEMS\n\n' + REF.map((r, i) => `${r} DK_${r}@DK_${r} ${XY[i][0]} ${XY[i][1]} 0 U N 0 -1 0 -1 0\n`).join('\n') + '\n*ROUTE*\n\n*LINES* LINES ITEMS\n\nBRD BOARD 0 0 1 5\nCLOSED 5 0.1 0\n' + box5([0, 0, 60, 45]) + '\n*END*\n';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--window-size=1500,950', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'vary-')), '--remote-debugging-port=' + PORT, 'about:blank'], { stdio: 'ignore' });
const b2 = (v) => +v[1] > 1;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {}; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s),M=()=>W._bp3dState().mount; ${x}})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(x.slice(0, 200) + ' → ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 500)); return r.result.value; };
    const until = async (x, ms = 20000) => { const e = Date.now() + ms; while (Date.now() < e) { try { if (await ev('return ' + x)) return true; } catch { /* 다시 */ } await sleep(200); } return false; };
    await send('Page.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__extra=' + JSON.stringify({ 'x_real.asc': Buffer.from(synth).toString('base64') }) + ';' });
    await send('Page.navigate', { url: pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=real.asc&ng=J1&full=1' });
    ok(await until("!!W._bpPcbInfo() && !!W._bpPcbInfo().parts.J4", 120000), '보드 읽기'); await sleep(8000);
    const desc = PINS.map((n, i) => `CON>D,NOR,S${n}B-PH-K${i === 3 ? 'X' : ''},${n}P1MR,${i === 3 ? 250 : 200}`);
    await ev(`W.localStorage.setItem('gantt_pcb_std3d_off','1'); W.__toast=[]; var ot=W.showToast; W.showToast=function(m){W.__toast.push(String(m)); return ot&&ot.apply(W,arguments)}; W.confirm=function(s){W.__ask=s; return true};
        W.__st={}; for (var n of [3,4,5]) W.__st[n]=await (await fetch('https://raw.githubusercontent.com/KiCad/kicad-packages3D/b8b3cfdfad88ba66f21002b3de51dc6f7d55ba5a/Connector_JST.3dshapes/JST_PH_S'+n+'B-PH-K_1x0'+n+'_P2.00mm_Horizontal.step')).text();
        W.__nas={}; W._dsPut=async(d,x)=>{W.__nas[x.name]=await x.arrayBuffer(); return {ok:true}}; W.__box={items:{}}; W.nasAppFile={get:async()=>JSON.parse(JSON.stringify(W.__box)),put:async(r,o)=>{W.__box=JSON.parse(JSON.stringify(o))},list:async()=>[]};
        var of=W.fetch; W.fetch=function(u,o){ var s=String(u); if(s.indexOf('/doc/get')>=0&&s.indexOf('3D%20MODEL')>=0){ var nm=decodeURIComponent(/name=([^&]+)/.exec(s)[1]); return Promise.resolve(W.__nas[nm]?new W.Response(W.__nas[nm].slice(0)):new W.Response('',{status:404})); } return of.apply(W,arguments); };
        var B=${JSON.stringify(Object.fromEntries(REF.map((r, i) => [r, { code: CODE[i], desc: desc[i] }])))}; var rows=W._pcbDimsRows; W._pcbDimsRows=function(m){ return rows(m).map(function(r){ var b=B[r.refs[0]]; if(!b) return r; var fx=(W.__box.items[b.code]||null); return Object.assign({},r,{key:b.code,ghost:false,p:Object.assign({},r.p,{code:b.code,desc:b.desc,fix:fx?JSON.parse(JSON.stringify(fx)):null})}); }); };
        W.__vol=function(md){var v=0,b=[1e9,1e9,1e9,-1e9,-1e9,-1e9]; md.meshes.forEach(function(m){var p=m.pos; for(var i=0;i<p.length;i++){b[i%3]=Math.min(b[i%3],p[i]);b[i%3+3]=Math.max(b[i%3+3],p[i]);} for(i=0;i<m.idx.length;i+=3){var a=m.idx[i]*3,c=m.idx[i+1]*3,d=m.idx[i+2]*3; v+=(p[a]*(p[c+1]*p[d+2]-p[c+2]*p[d+1])-p[a+1]*(p[c]*p[d+2]-p[c+2]*p[d])+p[a+2]*(p[c]*p[d+1]-p[c+1]*p[d]))/6;}}); return [b[3]-b[0],b[4]-b[1],b[5]-b[2],v].map(function(x){return Math.round(x*100)/100}).join()}; return 1`);
    const open = async () => { await ev(`$('#bp-right [data-bp-act="pcb-3d"]').click()`); return until('!!(W._bp3dState() && W._bp3dState().mount)', 90000); };
    ok(await open(), '3D 열림'); ok(await ev(`return W._pcbDimsRows(M()).map(r=>r.key).sort().join()`) === [...CODE].sort().join(), '커넥터 네 종류');
    const item = (c) => ev(`var i=W.__box.items['${c}']; return i?JSON.stringify(i):''`).then((s) => s && JSON.parse(s)), keys = () => ev(`return Object.keys(W.__box.items).sort().join()`);
    const truth = async (c, n) => ev(`var a=await W._bp3dParse(W.__nas[W.__box.items['${c}'].m3d.file].slice(0),false), b=await W._bp3dParse(new TextEncoder().encode(W.__st[${n}]).buffer,false); return [W.__vol(a),W.__vol(b)]`);
    const bulk = (name, st, only) => ev(`var r=await W._pcbBulk3d(M(),[new W.File([W.__st[${st}]],'${name}')],{only:'${only || ''}',toast:(m)=>W.__toast.push(m),status:()=>{},redo:()=>M().redo()}); return JSON.stringify(r)`).then(JSON.parse);

    // ① 이름에 다른 핀 수가 적힌 대표 하나 → 이 보드의 3·4·5핀
    let r = await bulk('User Library-S5B-PH-K.step', 5);
    ok(r.ok.slice().sort().join() === '990003,990004,990005' && !r.bad.length, '5핀 파일 하나로 3·4·5핀 등록 ' + JSON.stringify(r)); ok(/5핀 파일에서 만듦/.test(await ev('return W.__ask')), '등록 전에 어느 파일에서 만드는지 보여 준다');
    for (const n of [3, 4]) { const a = await truth('99000' + n, n); ok(a[0] === a[1], n + '핀 — 제조사 파일과 크기·부피가 같다 ' + a[0]); }
    let a = await item('990004'); ok(a.m3d.from && a.m3d.from.n === 5 && /→ 4핀$/.test(a.m3d.orig) && a.m3d.from.file in JSON.parse(await ev(`return JSON.stringify(Object.keys(W.__nas).reduce((o,k)=>(o[k]=1,o),{}))`)), '근거(대표 파일)를 남긴다 ' + JSON.stringify(a.m3d.from));
    ok(!await item('990014'), '간격이 다른 커넥터는 만들지 않는다');
    { const v = await ev(`var t=new TextDecoder().decode(W.__nas[W.__box.items['990004'].m3d.file]), at=(x)=>({name:'J',o:[x,0,0],x:[1,0,0],z:[0,0,1]}), a=await W._bp3dParse(new TextEncoder().encode(t).buffer,false), b=await W._bp3dParse(new TextEncoder().encode(W._pcbStepMerge('T',[{text:t,at:[at(0),at(50)]}])).buffer,false); return [W.__vol(a).split(',')[3],W.__vol(b).split(',')[3]]`); ok(v[0] > 1 && b2(v), '만든 STEP 이 보드 STEP 에 조립으로 들어간다 ' + v); }
    ok(await ev(`return !!(await W._pcbDimsUndo(-1))`) && await keys() === '990003,990004', '되돌리기 — 한 번에'); ok((await item('990004')).novary === 1 && !(await item('990004')).m3d, '되돌린 것은 표시가 남는다');

    // ② 대표가 이미 팀에 등록돼 있으면 — 보드를 열기만 해도
    const reopen = async () => { await ev(`$('#bp-3d [data-bp-act="p3-close"]') ? $('#bp-3d [data-bp-act="p3-close"]').click() : $('#bp-right [data-bp-act="pcb-3d"]').click()`); await sleep(500); return open(); };
    await ev(`W.__nas['990005.stp']=new TextEncoder().encode(W.__st[5]).buffer; W.__box={items:{'990005':{l:11.9,w:7.6,h:4.8,src:'m3d',name:'${desc[2]}',m3d:{file:'990005.stp',orig:'S5B.step',size:1,at:'2026-12-15T00:00:00.000Z',q:${JSON.stringify((await item('990005')) ? [0, 0, 0] : [0, 0, 0])},off:[0,0,0],fit:1}},'990004':{novary:1}}}; W.__toast=[]; await W._pcbDimsLoad(true); return 1`);
    ok(await reopen(), '대표만 등록해 두고 다시 열기'); ok(await until(`!!(W.__box.items['990003']&&W.__box.items['990003'].m3d)`, 60000), '아무것도 안 눌러도 3핀이 생긴다');
    { const v = await truth('990003', 3); ok(v[0] === v[1], '3핀 크기·부피 같음'); } await sleep(1500);
    ok(!(await item('990004')).m3d && !await item('990014'), '풀어 둔 것·안 맞는 것은 그대로'); ok(await ev(`return W.__toast.filter(t=>/대표 3D 로 핀 수가 다른 커넥터 1종/.test(t)).length`) === 1, '한 번 알린다');

    // ③ 이름이 안 맞아도 그 부품 위에 놓으면 그 핀 수로
    await ev(`W.__box={items:{}}; await W._pcbDimsLoad(true); return 1`); r = await bulk('model.step', 5, '990004'); ok(r.ok[0] === '990004' && r.ok.includes('990003'), '이름 없는 5핀 파일을 4핀 위에 ' + JSON.stringify(r)); a = await truth('990004', 4); ok(a[0] === a[1], '4핀이 된다');
    // ④ 맞는 파일은 손대지 않는다
    await ev(`W.__box={items:{}}; await W._pcbDimsLoad(true); return 1`); r = await bulk('S4B-PH-K.step', 4, '990004'); a = await item('990004'); ok(!a.m3d.from && a.m3d.orig === 'S4B-PH-K.step', '핀 수가 맞는 파일은 그대로 등록');
    r = await bulk('model.step', 4, '990014'); ok(!(await item('990014') || { m3d: {} }).m3d.from, '간격이 다른 자리엔 만들지 않는다 ' + JSON.stringify(r));
    // ⑤ 부품 하나의 등록 칸에 놓기 → 저장 → 나머지 핀 수도
    await ev(`W.__box={items:{}}; await W._pcbDimsLoad(true); var el=D.createElement('div'); D.body.appendChild(el); W.__el=el; W._pcbM3dPanel(el,M(),W._pcbDimsRows(M()).find(r=>r.key==='990004'),{toast:(m)=>W.__toast.push(m),back:()=>{}}); el.ondrop({preventDefault(){},stopPropagation(){},dataTransfer:{files:[new W.File([W.__st[5]],'any.step')]}}); return 1`);
    ok(await until(`/5핀 파일에서 4핀 모형을 만들었습니다/.test(W.__el.textContent)`, 60000), '등록 칸 — 만들었다고 알린다'); await ev(`W.__el.querySelector('[data-m3="save"]').click(); return 1`);
    ok(await until(`!!(W.__box.items['990003']&&W.__box.items['990005'])`, 60000), '저장하면 다른 핀 수도 생긴다 ' + await keys()); a = await truth('990004', 4); ok(a[0] === a[1] && (await item('990004')).m3d.from.file.startsWith('FAMILY_'), '4핀 크기·부피 같음');
    // ⑥ 자재코드 없이 올려 둔 계열 대표(FAM:) — 같은 핀 수는 원본 그대로, 나머지는 만든다
    const fam = async (n) => { await ev(`W.__nas['FAMILY_x${n}.stp']=new TextEncoder().encode(W.__st[${n}]).buffer; W.__box={items:{'FAM:S${n}B-PH-K':{src:'m3d',name:'CON>D,NOR,S${n}B-PH-K,${n}P1MR,200',m3d:{file:'FAMILY_x${n}.stp',orig:'x${n}.step',size:1,at:'2026-12-15T00:00:00.000Z',q:${JSON.stringify(a.m3d ? a.m3d.q : [1, 0, 2])},off:[0,0,0],fit:1,from:{file:'FAMILY_x${n}.stp',n:${n}}}}}}; await W._pcbDimsLoad(true); return 1`); return ev(`var r=await W._pcbVaryFill(M()); return JSON.stringify(r)`).then(JSON.parse); };
    a = await item('990004'); r = await fam(5); ok(r.done.map((x) => x[0]).sort().join() === '990003,990004,990005', '계열 대표만 있어도 3·4·5핀 ' + JSON.stringify(r));
    ok(await ev(`var t=new TextDecoder().decode(W.__nas[W.__box.items['990005'].m3d.file]); return t===W.__st[5]`), '핀 수가 같으면 원본 그대로'); ok(!!await item('FAM:S5B-PH-K'), '대표는 남는다');
    // ⑦ 두 핀짜리 대표(JST XH) — 되풀이할 칸이 없어 핀 안쪽을 거울처럼 이어 만든다. 정답(제조사 5핀)과 크기가 같고 닫힌 입체여야 한다
    { const v = await ev(`var g=async(n)=>W._bp3dParse(await (await fetch('https://raw.githubusercontent.com/KiCad/kicad-packages3D/b8b3cfdfad88ba66f21002b3de51dc6f7d55ba5a/Connector_JST.3dshapes/JST_XH_S'+n+'B-XH-A_1x0'+n+'_P2.50mm_Horizontal.step')).arrayBuffer(),false), v=W._pcbVaryModel(await g(2),{pins:5,rows:1,pitch:2.5,have:2}), t=await g(5), z=(m)=>{var b=W._pcbM3dBox(m); return [0,1,2].map(i=>(b[i+3]-b[i]).toFixed(2)).join()}, s=v&&v.step('T'); return v?[v.how,z(v.model),z(t),s.open]:null`); ok(v && v[0] === 'mirror' && v[1] === v[2] && v[3] === 0, '2핀에서 만든 5핀 — 제조사 5핀과 크기가 같고 닫혀 있다 ' + v); }
    // ⑧ 📚 3D 자료실(js/136) — 자료 줄의 단추로 열고, 제조사 이름으로 찾고, 돌려 보고, 고른 부품에 얹어 본다
    await ev(`W.__box={items:{'FAM:S5B-PH-K':{src:'m3d',mk:'시험전자 TESTMAKER',l:11.9,w:7.6,h:8.25,name:'CON>D,NOR,S5B-PH-K,5P1MR,200',m3d:{file:'FAMILY_x5.stp',orig:'x5.step',size:1,at:'2026-12-15T00:00:00.000Z',off:[0,0,0],from:{file:'FAMILY_x5.stp',n:5}}},'990077':{src:'m3d',l:1,w:1,h:1,name:'IC>X',m3d:{file:'990077.stp',orig:'a.stp',size:1,at:'2026-12-15T00:00:00.000Z',q:[0,0,0],off:[0,0,0]}}}}; await W._pcbDimsLoad(true); $('#bp-right [data-bp-act="p3-lib"]').click(); return 1`);
    ok(await until(`D.querySelectorAll('#pcb3dlib-list [data-lib]').length===2`), '3D 자료실 열림 — 등록된 것 모두'); ok(await ev(`var r=$('#pcb3dlib-q').getBoundingClientRect(), e=D.elementFromPoint(r.left+20,r.top+8); return e&&e.id==='pcb3dlib-q'`), '회로뷰어 위에 보인다');
    const find = (q) => ev(`var i=$('#pcb3dlib-q'); i.value='${q}'; i.dispatchEvent(new W.Event('input',{bubbles:true})); return [...D.querySelectorAll('#pcb3dlib-list [data-lib]')].map(x=>x.getAttribute('data-lib')).join()`);
    ok(await find('testmaker') === 'FAM:S5B-PH-K' && await find('시험 s5b') === 'FAM:S5B-PH-K' && await find('커넥터') === 'FAM:S5B-PH-K' && await find('990077') === '990077' && await find('없는것') === '', '제조사(한글·영문)·품번·종류·자재코드로 찾기');
    await find(''); await ev(`$('#pcb3dlib-list [data-lib="FAM:S5B-PH-K"]').click(); return 1`); ok(await until(`!!$('#pcb3dlib-view canvas')`, 40000), '고르면 3D 로 보인다');
    await ev(`$('[data-lib-act="close"]').click(); $('#bp-3d [data-bp-act="p3-dims"]') && !$('[data-pd-row]') && $('#bp-3d [data-bp-act="p3-dims"]').click(); return 1`); ok(await ev(`return $('#pcb3dlib-modal').style.display==='none'`), '닫기');
    console.log(`${pass}/${pass + fail}`);
} catch (e) { console.log('FAIL', e.message); fail++; } finally { ch.kill(); process.exit(fail ? 1 : 0); }
