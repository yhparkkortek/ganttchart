// 🔄 3D 회전이 멈추지 않는지(js/95 _orbitFree) — 크롬 진짜 마우스(CDP). 사용자 신고 "360도 이상으로 돌아가지 않음"(2026-12-15).
//    실행: node tests/pcb-3d-rotate.cdp.mjs                합성 보드의 3D(js/115)
//          node tests/pcb-3d-rotate.cdp.mjs <파일.stp>     부품배치 STEP 3D(js/95) — 고객 파일은 저장소에 넣지 않는다
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const step = process.argv[2], here = dirname(fileURLToPath(import.meta.url)), prof = mkdtempSync(join(tmpdir(), 'rot-')), PORT = 9400 + Math.floor(Math.random() * 400);
const url = step ? pathToFileURL(join(here, 'bom-placement-3d.html')).href + '?step=' + encodeURIComponent(pathToFileURL(resolve(step)).href) : pathToFileURL(join(here, 'pcb-viewer.html')).href + '?shot=board.asc&ng=U1&full=1';
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--allow-file-access-from-files', '--window-size=1500,950', '--user-data-dir=' + prof, '--remote-debugging-port=' + PORT, url], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
try {
    let t = null; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((x) => x.type === 'page'); } catch { /* 아직 */ } }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = {}; ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait[d.id]) { wait[d.id](d.result || d); delete wait[d.id]; } };
    const send = (method, params = {}) => new Promise((r) => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{var f=document.getElementById('f'),W=f&&f.contentWindow,D=f&&f.contentDocument,$=s=>D.querySelector(s),V=W&&W._bp3dInternals&&Object.values(W._bp3dInternals.views||{}).filter(v=>v.ready&&v.renderer.domElement.isConnected)[0]; return (${x});})()`, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(x.slice(0, 120) + ' → ' + JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails).slice(0, 400)); return r.result.value; };
    const until = async (x, ms) => { const e = Date.now() + ms; while (Date.now() < e) { try { if (await ev(x)) return true; } catch { /* 다시 */ } await sleep(200); } return false; };
    const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    const M = step ? 'V' : 'W._bp3dState().mount';
    if (step) {
        ok(await until("document.getElementById('out').textContent!=='running…'", 240000), 'STEP 하네스 끝까지 — ' + (await ev("document.getElementById('out').textContent.split('\\n').filter(l=>/^FAIL|\\d+\\/\\d+/.test(l)).join(' | ').slice(0,300)")));
        await ev("(document.getElementById('out').style.display='none',scrollTo(0,0),1)");
    } else {
        ok(await until("!!$('#bp-ng-body .ng-svg')", 60000), '보드 열림');
        await ev("$('#bp-right [data-bp-act=\"pcb-3d\"]').click()"); await until("W._bp3dState() && W._bp3dState().mount", 60000); await sleep(1500);
        if (await ev("$('#bp-split').dataset.lay==='one' && $('#bp-split').dataset.side==='ng'")) await ev("$('#bp-ng [data-bp-act=\"ng-swap\"]').click()");
    }
    await ev("(function(){var s=D.createElement('style'); s.textContent='#app-user-gate,#storage-nas-offline-banner{display:none!important}'; D.head.appendChild(s);})()"); await sleep(500);
    ok(await ev(`!!${M}.controls.upright`), '3D 화면 · 새 회전');
    const R = await ev(`(function(){var r=${M}.renderer.domElement.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()`);
    const cam = () => ev(`(function(){var m=${M},c=m.camera,p=c.position.clone().sub(m.controls.target),a=${step ? "'y'" : "'z'"};c.updateMatrixWorld();var e=c.matrixWorld.elements;return {len:p.length(),z:p[a]/p.length(),az:a==='z'?Math.atan2(p.y,p.x):Math.atan2(p.x,p.z),up:c.up[a],rx:[e[0],e[1],e[2]],uy:[e[4],e[5],e[6]]}})()`);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // 누르는 자리: 모델·조절점이 없는 구석(STEP 3D 는 부품을 누르면 다른 일을 한다 — 끌기는 어디서든 회전)
    const yTop = step ? 0.4 : 0.2, cx = R.x + R.w * 0.8, c0 = await cam(), zs = []; let flips = 0, jump = 1, prev = c0, tot = 0;
    for (let r = 0; r < 4; r++) {
        const y0 = R.y + R.h * yTop, y1 = R.y + R.h - 15; await mouse('mousePressed', cx, y0);
        for (let y = y0 + 8; y <= y1; y += 8) { await mouse('mouseMoved', cx, y); const c = await cam(); zs.push(c.z); tot += Math.acos(Math.min(1, Math.max(-1, dot(prev.uy, c.uy)))); if (c.up !== prev.up) flips++; jump = Math.min(jump, dot(prev.rx, c.rx), dot(prev.uy, c.uy)); prev = c; }
        await mouse('mouseReleased', cx, y1);
    }
    ok(tot > 2 * Math.PI * 1.3 && flips >= 3 && Math.min(...zs) < -0.95 && Math.max(...zs) > 0.95, `위아래로 계속 끌기 → ${(tot * 180 / Math.PI).toFixed(0)}° 돌고 멈추지 않음(꼭대기 ${flips}번 넘음)`);
    ok(jump > 0.9 && Math.abs(prev.len - c0.len) < c0.len * 1e-3, '꼭대기를 넘을 때 화면이 튀지 않음 · 거리 그대로 ' + jump.toFixed(3));
    let az = 0, q = await cam();
    for (let r = 0; r < 4; r++) {
        const x0 = R.x + 40, x1 = R.x + R.w - 40, y = R.y + R.h * 0.85; await mouse('mousePressed', x0, y);
        for (let x = x0 + 12; x <= x1; x += 12) { await mouse('mouseMoved', x, y); const c = await cam(); let d = c.az - q.az; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; az += d; q = c; }
        await mouse('mouseReleased', x1, y);
    }
    ok(Math.abs(az) > 2 * Math.PI * 1.5, `좌우로 계속 끌기 → ${(Math.abs(az) * 180 / Math.PI).toFixed(0)}°`);
    for (let i = 0; i < 2 && (await cam()).up > 0; i++) { await mouse('mousePressed', cx, R.y + R.h * yTop); for (let y = R.y + R.h * yTop; y < R.y + R.h - 15 && (await cam()).up > 0; y += 8) await mouse('mouseMoved', cx, y); await mouse('mouseReleased', cx, R.y + R.h - 15); }
    const f0 = (await cam()).up; await ev(step ? "D.querySelector('[data-b3=\"iso\"],[data-b3act=\"iso\"],[data-bp3=\"iso\"]').click()" : "$('[data-bp-act=\"pcb-3d-view\"][data-view=\"iso\"]').click()"); await sleep(300);
    const e = await cam(); ok(f0 < 0 && e.up === 1 && e.uy[step ? 1 : 2] > 0 && e.z > 0.3, '뒤집힌 채로 [등각] → 바로 선 모습으로');
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: cx, y: R.y + R.h / 2, deltaX: 0, deltaY: -240 }); await sleep(200); ok((await cam()).len < e.len, '휠 확대 그대로');
    console.log(pass + '/' + (pass + fail) + (fail ? ' FAIL' : ' OK'));
} catch (e) { console.log('ERROR', e.message); fail++; } finally { ch.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch { /* 무시 */ } process.exit(fail ? 1 : 0); }
