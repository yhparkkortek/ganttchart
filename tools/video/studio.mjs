// 🎬 동영상 촬영기 — 앱을 헤드리스 크롬으로 열어 대본대로 조작하며 녹화한다.
// ⚠️ 진짜 백엔드(5000번)로 가는 요청은 전부 여기서 가로채 **메모리 속 가짜 저장소**가 답한다
//    → 실제 프로젝트가 화면에 찍히지 않고, 사내 저장소에 아무것도 쓰지 않는다.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DEMO_USER, DEMO_FILE, DEMO_ID, demoFiles, demoJira } from './demo-data.mjs';
import { REAL, readReal, realFiles, realId, BADGE } from './real.mjs';

export const W = 1920, H = 1080, FPS = 30;
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function findFfmpeg() {
    if (process.env.FFMPEG) return process.env.FFMPEG;
    const base = path.join(process.env.LOCALAPPDATA || '', 'Microsoft/WinGet/Packages');
    for (const d of fs.existsSync(base) ? fs.readdirSync(base) : []) {
        if (!/^Gyan\.FFmpeg/.test(d)) continue;
        for (const v of fs.readdirSync(path.join(base, d))) {
            const p = path.join(base, d, v, 'bin/ffmpeg.exe');
            if (fs.existsSync(p)) return p;
        }
    }
    return 'ffmpeg';
}

// 장면이 쓰는 가짜 자료실 — 열쇠 '폴더/파일', 값 Buffer
export const docs = new Map();
function fakeNas(routes, more = {}) {
    const files = new Map(Object.entries({ ...demoFiles(), ...more }));
    const mtime = new Map([...files.keys()].map(k => [k, Date.now() / 1000]));
    const J = (o, s = 200) => ({ s, b: Buffer.from(JSON.stringify(o)), t: 'application/json' });
    const status = { ok: true, configured: true, ok_module: true, user: DEMO_USER.key, root: '/demo', app_root: '/demo', rootSet: true, budget: { left: 3, max: 3 }, defaults: {} };
    return function (method, url, body) {
        const u = new URL(url), r = u.pathname, rel = (u.searchParams.get('rel') || '').replace(/^\/+|\/+$/g, '');
        let q = {}; try { q = JSON.parse(body || '{}'); } catch { /* 파일 올리기 등 */ }
        const own = routes && routes(r, q, u); if (own) return Buffer.isBuffer(own) ? { s: 200, b: own, t: 'application/octet-stream' } : J(own);
        if (r === '/doc/config') return J({ ok: true, configured: true, reachable: true, root: '/demo-docs', folders: ['PARTS', 'DOCUMENT', 'SUMMARY'] });
        if (r === '/doc/list') { const f = (u.searchParams.get('folder') || '') + '/', dirs = new Set(), fl = []; for (const [k, b] of docs) if (k.startsWith(f)) { const x = k.slice(f.length); if (x.includes('/')) dirs.add(x.split('/')[0]); else fl.push({ name: x, size: b.length, mtime: new Date().toISOString() }); } return J({ ok: true, folder: f.slice(0, -1), count: fl.length, files: fl, dirs: [...dirs].map(name => ({ name })) }); }
        if (r === '/doc/get') { const n = u.searchParams.get('name') || '', b = docs.get(u.searchParams.get('folder') + '/' + n); return b ? { s: 200, b, t: /\.png$/i.test(n) ? 'image/png' : 'application/octet-stream' } : J({ ok: false, error: '파일이 없습니다' }, 404); }
        if (r === '/doc/put') { const n = u.searchParams.get('name'), b = Buffer.from(q.b64 || '', 'base64'); docs.set(u.searchParams.get('folder') + '/' + n, b); return J({ ok: true, folder: u.searchParams.get('folder'), name: n, size: b.length }); }
        if (r === '/doc/mkdir' || r === '/doc/delete') return J({ ok: true });
        if (r === '/health') return J({ ok: true, status: 'ok' });
        if (r === '/nas/status' || r === '/nas/login') return J(status);
        if (r === '/nas/app/list') {
            const pre = rel ? rel + '/' : '', seen = new Map();
            for (const k of files.keys()) if (k.startsWith(pre)) {
                const rest = k.slice(pre.length), dir = rest.includes('/'), name = rest.split('/')[0];
                if (!seen.has(name)) seen.set(name, { name, path: '/demo/' + pre + name, isdir: dir, size: dir ? null : files.get(k).length, mtime: mtime.get(k) });
            }
            return J({ ok: true, items: [...seen.values()], total: seen.size });
        }
        if (r === '/nas/app/get') return files.has(rel) ? { s: 200, b: Buffer.from(files.get(rel)), t: 'application/octet-stream' } : J({ ok: false, message: '없는 파일' }, 404);
        if (r === '/nas/app/put') { if (q.rel && typeof q.text === 'string') { files.set(q.rel, q.text); mtime.set(q.rel, Date.now() / 1000); } return J({ ok: true, rel: q.rel }); }
        if (r === '/nas/app/delete') { files.delete(q.rel); return J({ ok: true }); }
        if (r === '/nas/paths') return J({ ok: true, configured: true, root: '/demo' });
        if (r === '/schedule') return J({ ok: true, rules: [] });
        if (r === '/schedule/switch') return J({ ok: true, gantt: false, task: false, notice: false, ganttSet: true });
        if (r === '/nas/app/mkdir') return J({ ok: true });
        if (r.startsWith('/jira/')) { const o = demoJira(decodeURIComponent(r)); if (o) return J(o); }
        return J({ ok: false, message: '데모 화면입니다' }, 503);
    };
}

// 화면 위에 얹는 것 — 마우스 모양, 누를 곳 테두리, 자막. 앱은 안 건드린다.
// 스스로 움직이지 않고 촬영기가 프레임마다 값을 정해 준다(PC 가 느려도 결과가 같게).
const STAGE = `(() => { if (window.__stage) return; const mk = css => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;pointer-events:none;' + css; document.documentElement.appendChild(d); return d; };
 const box = mk('z-index:2147483600;border:4px solid #ff7a00;border-radius:10px;box-shadow:0 0 0 6px rgba(255,122,0,.22);opacity:0;');
 const cap = mk('z-index:2147483601;transform-origin:50% 100%;background:rgba(18,24,30,.88);color:#fff;font:600 32px/1.35 "Malgun Gothic",sans-serif;padding:13px 32px;border-radius:12px;white-space:nowrap;opacity:0;');
 const slide = mk('left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;z-index:2147483590;opacity:0;visibility:hidden;background:#f6f7f8;'); window.__slide = h => { slide.innerHTML = h; };
 const ring = mk('z-index:2147483646;border-radius:50%;width:16px;height:16px;background:rgba(255,122,0,.6);opacity:0;');
 const cur = mk('left:0;top:0;z-index:2147483647;width:34px;height:34px;');
 cur.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M4 2l15 11.2-6.6.9 3.7 7.1-2.9 1.4-3.6-7.2L4 20z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
 window.__stage = v => { slide.style.opacity = v.slideO; slide.style.transform = 'translate(' + v.z.x + 'px,' + v.z.y + 'px) scale(' + v.z.w / 1920 + ')'; slide.style.visibility = v.slideO ? 'visible' : 'hidden'; cur.style.opacity = v.cur ? 1 : 1 - v.slideO; cur.style.transform = 'translate(' + (v.x - 4) + 'px,' + (v.y - 2) + 'px)'; box.style.opacity = v.boxO; if (v.box) { box.style.left = (v.box.x - 8) + 'px'; box.style.top = (v.box.y - 8) + 'px'; box.style.width = (v.box.w + 8) + 'px'; box.style.height = (v.box.h + 8) + 'px'; }
  // 입력칸 예시 글에 실제 고객·제품 이름이 들어 있다 — 배포 영상에 나오지 않게 가린다
  document.querySelectorAll('input[placeholder^="예"],textarea[placeholder^="예"]').forEach(e => { e.placeholder = ''; });
  const z = v.z; cap.style.opacity = v.capO; cap.style.left = (z.x + z.w * v.capX / 100) + 'px'; cap.style.top = (z.y + z.h * (1 - 96 / 1080)) + 'px'; cap.style.transform = 'translate(-50%,-100%) scale(' + z.w / 1920 + ')'; cap.textContent = v.cap; ring.style.opacity = v.ring ? 1 - v.ring : 0; ring.style.transform = 'scale(' + (1 + 3.4 * v.ring) + ')'; ring.style.left = (v.x - 8) + 'px'; ring.style.top = (v.y - 8) + 'px'; }; })()`;

export async function openStudio({ workDir, routes, real = '', port = 20000 + Math.floor(Math.random() * 9000), dbg = port + 10000 }) {
    fs.mkdirSync(workDir, { recursive: true });
    const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
    const prof = fs.mkdtempSync(path.join(workDir, 'prof-'));
    // 파이썬 간이 서버는 동시에 몰리면 스크립트를 놓친다(앱이 반쯤 켜진 채 찍혔다) → 노드로
    const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', svg: 'image/svg+xml', ico: 'image/x-icon' };
    const srv = http.createServer((q, r) => { const f = path.join(process.cwd(), decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': MIME[f.split('.').pop()] || 'application/octet-stream' }); r.end(e ? '' : d); }); }).listen(port, '127.0.0.1');
    srv.kill = () => { srv.closeAllConnections?.(); srv.close(); };
    const ch = spawn(chrome, ['--headless=new', '--remote-debugging-port=' + dbg, '--user-data-dir=' + prof, `--window-size=${W},${H}`, '--hide-scrollbars=false', '--force-device-scale-factor=1', 'about:blank'], { stdio: 'ignore' });
    process.on('exit', () => { ch.kill(); srv.kill(); });   // 중간에 죽어도 크롬을 남기지 않는다
    for (const g of ['SIGTERM', 'SIGINT']) process.on(g, () => process.exit(1));
    let t; for (let i = 0; i < 60 && !t; i++) { await sleep(400); try { t = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find(x => x.type === 'page'); } catch { /* 아직 */ } }
    if (!t) throw new Error('크롬이 안 떴다');
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
    let id = 0; const wait = {}, nas = fakeNas(routes, real ? await realFiles(real) : {}), unknown = new Set();
    const cdp = (method, params = {}) => new Promise((ok, no) => { wait[++id] = [ok, no]; ws.send(JSON.stringify({ id, method, params })); });
    ws.onmessage = async m => {
        const d = JSON.parse(m.data);
        if (d.id) { const w = wait[d.id]; delete wait[d.id]; if (w) d.error ? w[1](new Error(d.error.message)) : w[0](d.result); return; }
        if (d.method === 'Page.javascriptDialogOpening') { console.log('대화상자:', d.params.message.slice(0, 120)); cdp('Page.handleJavaScriptDialog', { accept: true }).catch(() => { }); }
        if (d.method === 'Fetch.requestPaused') {
            const { requestId, request } = d.params;
            const body = request.postData || (request.postDataEntries || []).map(e => Buffer.from(e.bytes || '', 'base64').toString()).join('');
            let r = request.method === 'OPTIONS' ? { s: 204, b: Buffer.alloc(0), t: 'text/plain' } : nas(request.method, request.url, body);
            // 실제 자료로 찍는 장면: 메모리에 없는 읽기만 진짜에서(쓰기는 위의 가짜가 이미 받았다)
            if (real && request.method === 'GET') { const p = new URL(request.url); if (r.s !== 200 || p.pathname === '/doc/list') r = await readReal(p, real).catch(e => { console.log('실제 자료 읽기 실패', e.message); return null; }) || r; }
            if (r.s === 503) unknown.add(new URL(request.url).pathname);
            cdp('Fetch.fulfillRequest', { requestId, responseCode: r.s, body: r.b.toString('base64'), responseHeaders: [{ name: 'Content-Type', value: r.t }, { name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' }, { name: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,DELETE,OPTIONS' }] }).catch(() => { });
        }
    };
    const ev = async e => { const r = await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    // AI·번역 쪽 요청도 여기서 막는다(바깥으로 한 건도 안 나가게)
    await cdp('Fetch.enable', { patterns: [{ urlPattern: '*://127.0.0.1:5000/*' }, { urlPattern: '*://localhost:5000/*' }, ...['script.google.com', 'script.googleusercontent.com', 'generativelanguage.googleapis.com', 'translate.googleapis.com', 'api.groq.com', 'api.mistral.ai', 'openrouter.ai', 'api.tavily.com'].map(h => ({ urlPattern: `*://${h}/*` }))] });
    // 파일 올리기(FormData)는 CDP 로 바이트가 안 와서 base64 글로 바꿔 보낸다
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const f0 = window.fetch; window.fetch = async function (u, o) { if (String(u).includes('/doc/put') && o && o.body instanceof FormData) { const b = new Uint8Array(await o.body.get('file').arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); o = { ...o, body: JSON.stringify({ b64: btoa(s) }), headers: { 'Content-Type': 'application/json' } }; } return f0.call(this, u, o); }; })()` });
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('gantt_app_user', ${JSON.stringify(JSON.stringify({ ...DEMO_USER, at: 1 }))}); localStorage.setItem('gantt_app_user_remember','1'); localStorage.setItem('gantt_startup_prof_off','1'); localStorage.setItem('gantt_apv_intake_off','1'); localStorage.setItem('gantt_app_tip_off','1'); localStorage.setItem('gemini_api_key','demo');` });
    const close = async () => { try { ws.close(); } catch { /* */ } ch.kill(); srv.kill(); await sleep(600); try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* 크롬이 아직 쥐고 있으면 둔다 */ } };

    // 요소 찾기: 'CSS' 또는 'CSS||글자' 또는 'CSS||글자||안쪽CSS' — 글자가 들어 있는 것 중 보이는 첫 번째(글자 조건이면 가장 작은 것).
    const FIND = `window.__find = q => { const [css, txt, sub] = q.split('||'); const vis = x => { const r = x.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(x).visibility !== 'hidden'; }; let a = [...document.querySelectorAll(css)].filter(vis); if (txt) { a = a.filter(x => ((x.innerText || x.value || x.title || '') + (x.tagName === 'TR' ? ' ' + [...x.querySelectorAll('input')].map(i => i.value).join(' ') : '')).replace(/\\s+/g, ' ').includes(txt)); a.sort((x, y) => (x.innerText || '').length - (y.innerText || '').length); } if (!sub) return a[0] || null; for (const e of a) { const k = [...e.querySelectorAll(sub)].find(vis); if (k) return k; } return null; }; void 0`;
    const rect = async sel => { const r = await ev(`(() => { const e = __find(${JSON.stringify(sel)}); if (!e) return null; let r = e.getBoundingClientRect(); if (r.bottom < 60 || r.top > innerHeight - 60 || (r.height < 300 && (r.top < 0 || r.bottom > innerHeight))) { e.scrollIntoView({ block: 'center' }); r = e.getBoundingClientRect(); } else { let c = e.parentElement; for (; c && c !== document.body; c = c.parentElement) { const o = getComputedStyle(c).overflowY; if (/auto|scroll|hidden/.test(o) && c.scrollHeight > c.clientHeight + 4) { const q = c.getBoundingClientRect(); if (r.top >= q.bottom - 8 || r.bottom <= q.top + 8) { e.scrollIntoView({ block: 'center' }); r = e.getBoundingClientRect(); } break; } } } return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`); if (!r) throw new Error('화면에 없다: ' + sel); return r; };
    // ── 한 장씩 찍기: 영상 속 시각(S.t)은 찍은 장수로만 흐른다 ──
    const v = { x: 960, y: 620, box: null, boxO: 0, cap: '', capO: 0, capX: 50, ring: 0, slideO: 0, cur: 0, z: { x: 0, y: 0, w: W, h: H } };
    let shots = null, last = null, stepped = false;
    const grab = async () => Buffer.from((await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 93, ...(v.z.w < W ? { clip: { x: v.z.x, y: v.z.y, width: v.z.w, height: v.z.h, scale: W / v.z.w } } : {}) })).data, 'base64');
    const frame = async () => { if (process.env.DRAFT === '1') return; await ev((stepped ? '__tick();' : '') + `__stage(${JSON.stringify(v)})`); last = await grab(); if (shots) shots.push(last); };
    const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    const fade = async (key, to, n = 6) => { const from = v[key]; if (from === to) return; for (let i = 1; i <= n; i++) { v[key] = from + (to - from) * i / n; await frame(); } };
    const mouse = (type, more = {}) => cdp('Input.dispatchMouseEvent', { type, x: v.x, y: v.y, ...more });
    const S = {
        cdp, ev, rect, unknown, close, FPS,
        get t() { return shots ? shots.length / FPS : 0; },
        get shots() { return shots; },
        async load(url = `http://127.0.0.1:${port}/kortek_pm.html`) { await cdp('Page.navigate', { url }); await sleep(12000); await ev(STAGE); await ev(FIND); },
        async openDemo() { const [pid, pfile] = real ? [realId(REAL(real).project), REAL(real).project.split('/').pop()] : [DEMO_ID, DEMO_FILE]; if (real) await ev(BADGE); await ev(`(async () => { document.querySelectorAll('#app-user-gate').forEach(e => e.style.display = 'none'); for (let i = 0; i < 60 && !(window.gapi && gapi.client && gapi.client.drive && gapi.client.drive.files); i++) await new Promise(r => setTimeout(r, 500)); await window.executeLoadFile(${JSON.stringify(pid)}, ${JSON.stringify(pfile)}); })()`); if (!await ev('(window.globalData || []).length > 1')) throw new Error('데모 프로젝트가 열리지 않았다'); await ev(`document.documentElement.setAttribute('spellcheck', 'false'); window._hasUnsavedChangesNow = () => false; window.__ai = () => '(데모 화면입니다)'; window.callAiBackend = async (k, p) => { await new Promise(r => setTimeout(r, 900)); (window.__aiAsked = window.__aiAsked || []).push(String(p)); const t = await window.__ai(String(p)); return { ok: true, status: 200, data: { ok: true, result: { candidates: [{ content: { parts: [{ text: typeof t === 'string' ? t : JSON.stringify(t) }] } }] } } }; }; void 0`); await sleep(3500); },
        begin() { shots = []; }, frame,
        // 앱 안의 움직임(3D 조립 애니메이션 등)을 영상 시간에 맞춘다 — 한 장 찍을 때마다 앱의 시계를 1/30초만 보낸다
        async stepClock() { if (process.env.DRAFT === '1') return; stepped = true; await ev(`(() => { let t = performance.now(); const real = window.requestAnimationFrame.bind(window); let q = []; let id = 1e6; performance.now = () => t; window.requestAnimationFrame = f => { q.push([++id, f]); return id; }; window.cancelAnimationFrame = n => { q = q.filter(x => x[0] !== n); }; window.__tick = () => { t += 1000 / ${FPS}; const a = q; q = []; a.forEach(x => { try { x[1](t); } catch (e) { console.warn(e); } }); }; })(); void 0`); },
        // 가만히 있는 구간 — 처음 1초는 앱이 바뀌는 중일 수 있어 자주, 그 뒤엔 0.5초마다 새로 찍고 사이는 같은 장을 쓴다
        async hold(sec) { if (!shots) return sleep(sec * 1000); const n = Math.round(sec * FPS); for (let i = 0; i < n; i++) { if (stepped || (i < FPS ? i % 3 === 0 : i % 15 === 0)) await frame(); else shots.push(last); } },
        async until(t) { if (t > S.t) await S.hold(t - S.t); },
        async move(x, y, sec = .7) { const x0 = v.x, y0 = v.y, n = Math.max(1, Math.round(sec * FPS)); for (let i = 1; i <= n; i++) { const k = ease(i / n); v.x = x0 + (x - x0) * k; v.y = y0 + (y - y0) * k; await mouse('mouseMoved'); await frame(); } },
        async point(sel, sec) { const r = await rect(sel); await S.move(r.x + r.w / 2, r.y + r.h / 2, sec); },
        async click(sel, sec) { await S.point(sel, sec); await mouse('mousePressed', { button: 'left', clickCount: 1 }); await mouse('mouseReleased', { button: 'left', clickCount: 1 }); for (let i = 1; i <= 12; i++) { v.ring = i / 12; await frame(); } v.ring = 0; },
        // 한 글자씩 입력(포커스된 칸에)
        async type(text, sec = .09) { for (const c of text) { await cdp('Input.insertText', { text: c }); const n = Math.max(1, Math.round(sec * FPS)); await frame(); for (let i = 1; i < n; i++) if (shots) shots.push(last); } },
        async key(key, code, vk, modifiers = 0) { for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, modifiers }); await frame(); },
        // 네이티브 선택상자는 펼친 목록이 찍히지 않아, 누른 뒤 값만 바꾼다
        async select(sel, value) { await S.point(sel); for (let i = 1; i <= 12; i++) { v.ring = i / 12; await frame(); } v.ring = 0; await ev(`(() => { const e = __find(${JSON.stringify(sel)}); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`); await frame(); },
        async scroll(sel, dy, sec = .8) { await S.point(sel, .4); const n = Math.round(sec * 15); for (let i = 0; i < n; i++) { await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: v.x, y: v.y, deltaX: 0, deltaY: dy / n }); await frame(); if (shots) shots.push(last); } },
        async dbl(sel) { await S.point(sel); for (const c of [1, 2]) { await mouse('mousePressed', { button: 'left', clickCount: c }); await mouse('mouseReleased', { button: 'left', clickCount: c }); } for (let i = 1; i <= 12; i++) { v.ring = i / 12; await frame(); } v.ring = 0; },
        async drag(sel, dy, sec = 1.1) { await S.point(sel); await mouse('mousePressed', { button: 'left', clickCount: 1 }); const y0 = v.y, n = Math.round(sec * FPS); for (let i = 1; i <= n; i++) { v.y = y0 + dy * ease(i / n); await mouse('mouseMoved', { button: 'left', buttons: 1 }); await frame(); } await mouse('mouseReleased', { button: 'left', clickCount: 1 }); },
        async box(...sels) { await fade('boxO', 0); if (!sels.length) return; const rs = []; for (const q of sels) rs.push(await rect(q)); const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y)); v.box = { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y }; await fade('boxO', 1); },
        // 확대 — 그 요소가 가운데 오게 k 배. 인자 없이 부르면 원래 크기
        async zoom(sel, k = 1.6, sec = .7) { let to = { x: 0, y: 0, w: W, h: H }; if (sel) { const r = await rect(sel), w = W / k, h = H / k; to = { x: Math.min(W - w, Math.max(0, r.x + r.w / 2 - w / 2)), y: Math.min(H - h, Math.max(0, r.y + r.h / 2 - h / 2)), w, h }; } const a = v.z, n = Math.round(sec * FPS); for (let i = 1; i <= n; i++) { const q = ease(i / n); v.z = { x: a.x + (to.x - a.x) * q, y: a.y + (to.y - a.y) * q, w: a.w + (to.w - a.w) * q, h: a.h + (to.h - a.h) * q }; await frame(); } v.z = to; },
        // 그림 한 장을 화면 전체에 — 인자 없이 부르면 앱 화면으로
        // 파일을 올린 것처럼 — 파일 고르기 칸에 넣는다
        async upload(sel, name, buf, type = '') { await ev(`(() => { const b = atob(${JSON.stringify(buf.toString('base64'))}), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const d = new DataTransfer(); d.items.add(new File([u], ${JSON.stringify(name)}, { type: ${JSON.stringify(type)} })); const f = document.querySelector(${JSON.stringify(sel)}); f.files = d.files; f.dispatchEvent(new Event('change', { bubbles: true })); })(); void 0`); },
        async slide(html) { if (html) { const on = v.slideO === 1; await ev(`__slide(${JSON.stringify(html)})`); if (!on) await fade('slideO', 1, 8); else await frame(); } else await fade('slideO', 0, 8); },
        // SVG 를 PNG 로 바꿔 가짜 자료실에 넣는다
        async png(key, { w, h, s }) { const b = await ev(`new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h}; c.getContext('2d').drawImage(i, 0, 0); ok(c.toDataURL('image/png').split(',')[1]); }; i.onerror = () => no(new Error('그림 변환 실패')); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(${JSON.stringify(s)}); })`); docs.set(key, Buffer.from(b, 'base64')); },
        async dragXY(x0, y0, x1, y1, sec = 1.2, modifiers = 0) { await S.move(x0, y0, .5); await mouse('mousePressed', { button: 'left', clickCount: 1, modifiers }); const n = Math.round(sec * FPS); for (let i = 1; i <= n; i++) { const k = ease(i / n); v.x = x0 + (x1 - x0) * k; v.y = y0 + (y1 - y0) * k; await mouse('mouseMoved', { button: 'left', buttons: 1, modifiers }); await frame(); } await mouse('mouseReleased', { button: 'left', clickCount: 1, modifiers }); },
        // 설명 그림 위에서 마우스 보이기 · 누르는 시늉(앱에는 아무것도 안 눌린다)
        cursor(on) { v.cur = on ? 1 : 0; },
        async tap(sel, times = 1, sec = .7) { const q = await S.rect(sel); await S.move(q.x + q.w / 2, q.y + q.h / 2, sec); for (let k = 0; k < times; k++) { const n = times > 1 ? 6 : 12; for (let i = 1; i <= n; i++) { v.ring = i / n; await frame(); } } v.ring = 0; },
        async clickXY(x, y, sec) { await S.move(x, y, sec); await mouse('mousePressed', { button: 'left', clickCount: 1 }); await mouse('mouseReleased', { button: 'left', clickCount: 1 }); for (let i = 1; i <= 12; i++) { v.ring = i / 12; await frame(); } v.ring = 0; },
        async cap(t, x = 50) { if (t === v.cap && x === v.capX) return; await fade('capO', 0, 4); v.cap = t || ''; v.capX = x; if (t) await fade('capO', 1, 4); },
        shot: async f => { await ev(`__stage(${JSON.stringify(v)})`).catch(() => { }); fs.writeFileSync(f.replace(/\.png$/, '.jpg'), await grab()); }
    };
    return S;
}

// 대본(docs/video-script.md)에서 장면 하나의 줄들을 읽는다 — 글은 대본 한 곳에만 둔다.
export function readScene(no) {
    const md = fs.readFileSync('docs/video-script.md', 'utf8').replace(/\r/g, '');
    const part = md.split(/^### /m).find(s => s.startsWith(no + '. '));
    if (!part) throw new Error('대본에 없는 장면: ' + no);
    const rows = part.split(/^#/m)[0].split('\n').filter(l => l.startsWith('|')).slice(2).map(l => l.split('|').map(x => x.trim()));
    return { title: part.split('\n')[0].replace(/^\S+\s*/, '').replace(/\s*\(\d+:\d+\)\s*$/, ''), rows: rows.map(r => ({ say: r[2], cap: r[3] })) };
}

// 내레이션 목소리 — 기본은 에바(2026-12-15 사용자 선택). ⚠️ 온라인 음성이라 대본 글이 마이크로소프트로 전송된다.
//    비공식 도구(edge-tts)라 정식 배포 전에 이용 조건을 확인할 것(같은 목소리의 정식 서비스는 Azure Speech).
//    오프라인으로 하려면 VOICE=windows. 도구 설치(PC 마다 한 번): python -m venv video-out/tts 뒤 video-out/tts/Scripts/python -m pip install edge-tts
export const VOICE = process.env.VOICE || 'en-US-AvaMultilingualNeural', VOICE_RATE = process.env.VOICE_RATE || '+0%';
export function makeVoice(rows, dir) {
    if (VOICE === 'windows') return makeVoiceWindows(rows, dir);
    const py = path.resolve('video-out/tts/Scripts/python.exe');
    if (!fs.existsSync(py)) throw new Error('온라인 음성 도구가 없다 — studio.mjs 의 설치 안내를 볼 것(또는 VOICE=windows)');
    fs.mkdirSync(dir, { recursive: true });
    return rows.map((r, i) => {
        const txt = path.join(dir, `v${i}.txt`), mp3 = path.join(dir, `v${i}.mp3`), f = path.join(dir, `v${i}.wav`);
        fs.writeFileSync(txt, r.say);
        execFileSync(py, ['-X', 'utf8', '-m', 'edge_tts', '--voice', VOICE, '--rate=' + VOICE_RATE, '--file', txt, '--write-media', mp3], { stdio: ['ignore', 'ignore', 'inherit'] });
        // 앞뒤 빈 소리를 잘라야 화면 동작 시점이 말과 맞는다
        const cut = 'silenceremove=start_periods=1:start_threshold=-45dB';
        execFileSync(findFfmpeg(), ['-y', '-v', 'error', '-i', mp3, '-af', `${cut},areverse,${cut},areverse`, '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', '-bitexact', f]);
        return { f, sec: (fs.statSync(f).size - 44) / 96000 };
    });
}

// 윈도우에 깔린 한국어 음성(오프라인). 나중에 다른 음성으로 바꿀 땐 같은 이름의 wav 만 놓으면 된다.
function makeVoiceWindows(rows, dir, rate = 1) {
    fs.mkdirSync(dir, { recursive: true });
    const list = path.join(dir, 'say.json'); fs.writeFileSync(list, JSON.stringify(rows.map(r => r.say)));
    const ps = path.join(dir, 'say.ps1');
    fs.writeFileSync(ps, '\ufeffparam($d,$r)\nAdd-Type -AssemblyName System.Speech\n$s=New-Object System.Speech.Synthesis.SpeechSynthesizer\n$s.SelectVoiceByHints("NotSet","NotSet",0,[Globalization.CultureInfo]"ko-KR")\n$s.Rate=[int]$r\n$t=Get-Content -Raw -Encoding UTF8 (Join-Path $d "say.json") | ConvertFrom-Json\n$i=0\nforeach($x in $t){$s.SetOutputToWaveFile((Join-Path $d ("v$i.wav")));$s.Speak([string]$x);$i++}\n$s.Dispose()\n');
    execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps, '-d', dir, '-r', String(rate)]);
    return rows.map((r, i) => { const f = path.join(dir, `v${i}.wav`), b = fs.readFileSync(f); return { f, sec: (b.length - 46) / b.readUInt32LE(28) }; });
}

// 찍은 장들(1/30초에 한 장) + 음성(시작 시각 at) → mp4 + srt
export function mux({ shots, voices, rows, out }) {
    const a = voices.flatMap(x => ['-i', x.f]), len = (shots.length / FPS).toFixed(3);
    const mix = voices.map((x, i) => `[${i + 1}:a]aresample=48000,adelay=${Math.round(x.at * 1000)}:all=1[a${i}]`).join(';') + ';' + voices.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${voices.length}:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000,apad[a]`;
    execFileSync(findFfmpeg(), ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', ...a, '-filter_complex', `[0:v]format=yuv420p[v];${mix}`, '-map', '[v]', '-map', '[a]', '-t', len, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out], { input: Buffer.concat(shots), stdio: ['pipe', 'inherit', 'inherit'], maxBuffer: 1 << 30 });
    const T = s => new Date(Math.max(0, s) * 1000).toISOString().slice(11, 23).replace('.', ',');
    const cues = []; rows.forEach((r, i) => { const n = r.say.length; let at = voices[i].at; for (const p of r.say.split(/(?<=[.?!])\s+/)) { const d = voices[i].sec * p.length / n; cues.push([at, at + d, p]); at += d; } });
    fs.writeFileSync(out.replace(/\.mp4$/, '.srt'), cues.map((c, i) => `${i + 1}\n${T(c[0])} --> ${T(c[1])}\n${c[2]}\n`).join('\n'));
}

// 장면 하나를 찍는다. setup(S) 은 녹화 전 준비, acts[i] 는 i번째 대본 줄에서 할 일 [[음성의 몇 % 지점, 함수], …]
export async function runScene({ no, setup, acts, rest = {}, routes, real }) {
    const work = path.resolve(process.argv[2] || 'video-out/work', no), out = path.resolve(process.argv[3] || `video-out/${no}.mp4`);
    const sc = readScene(no), S = await openStudio({ workDir: work, routes, real });
    try {
        if (acts.length !== sc.rows.length) throw new Error(`대본은 ${sc.rows.length}줄인데 동작은 ${acts.length}줄`);
        const draft = process.env.DRAFT === '1';   // 초벌: 음성·영상 없이 줄마다 마지막 화면만 찍어 동작을 확인한다
        const voices = draft ? sc.rows.map(r => ({ sec: r.say.length / 6 })) : makeVoice(sc.rows, path.join(work, 'voice'));
        await S.load(); await S.openDemo();
        await S.ev('window.__toast0 = window.showToast; window.showToast = () => {}; void 0');
        if (setup) await setup(S, sc);
        if (draft) {
            for (let i = 0; i < acts.length; i++) { for (const [p, fn] of acts[i]) { try { await fn(S, sc); } catch (e) { console.log(`${no} ${i + 1}번 줄 ${p}: ${e.message}`); } await sleep(700); await S.shot(path.join(work, `d${i + 1}_${Math.round(p * 100)}.jpg`)); } }
            console.log('초벌 끝', no, '· 답 없는 경로', [...S.unknown].join(' ')); return;
        }
        await sleep(8000); S.begin(); await S.hold(.8);
        for (let i = 0; i < sc.rows.length; i++) {
            const at = voices[i].at = S.t; await S.cap(sc.rows[i].cap);
            for (const [p, fn] of acts[i]) { const late = S.t - (at + voices[i].sec * p); if (late > .5) console.log(`늦음 ${i + 1}번 줄 ${p}: ${late.toFixed(1)}초`); await S.until(at + voices[i].sec * p); await fn(S, sc); }
            await S.until(at + voices[i].sec + .6 + (rest[i + 1] || 0));   // rest: {줄번호: 말이 끝난 뒤 더 보여 줄 초}
        }
        await S.box(); await S.cap(''); await S.hold(.8);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        mux({ shots: S.shots, voices, rows: sc.rows, out });
        console.log('완성', no, S.t.toFixed(1) + '초', out);
    } catch (e) { console.error('실패', no, e.message); await S.shot(path.join(work, 'fail.png')).catch(() => { }); process.exitCode = 1; } finally { await S.close(); }
    process.exit();
}
