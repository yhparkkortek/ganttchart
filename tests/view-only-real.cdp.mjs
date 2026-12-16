// 👁 가상 계정으로 실제 프로젝트 열람 시험 — node tests/view-only-real.cdp.mjs [프로젝트 이름 조각]
//   읽기는 이 PC 백엔드에서 **실제 자료**를 미리 받아 쓰고, 로그인 응답만 가상이다. 쓰기는 전부 여기서 가로채 모은다(NAS 로 한 건도 안 간다).
//   화면 그림은 video-out/work/view-only/ (저장소 밖)에 남는다.
import path from 'node:path';
import { openStudio, sleep } from '../tools/video/studio.mjs';
const B = 'http://127.0.0.1:5000', NAME = process.argv[2] || 'STELLAR32';
const raw = async (r, rel) => { const a = await fetch(`${B}${r}?rel=${encodeURIComponent(rel)}`); return a.ok ? Buffer.from(await a.arrayBuffer()) : null; };
const lists = {}, files = {};
for (const d of ['', '개발3팀', 'App_Config', 'App_Config/DailyReport', 'Backups']) lists[d] = JSON.parse(await raw('/nas/app/list', d));
const target = lists['개발3팀'].items.find(x => !x.isdir && x.name.includes(NAME)).name, REL = '개발3팀/' + target;
for (const f of ['App_Config/nas_id_map.json', 'App_Config/project_index.json', 'App_Config/DailyReport/_roster.json', 'App_Config/AddressBook_Shared.json', REL]) files[f] = await raw('/nas/app/get', f);
const book = JSON.parse(files['App_Config/AddressBook_Shared.json']).addressBook, roster = JSON.parse(files['App_Config/DailyReport/_roster.json']).members;
const who = re => book.find(x => re.test(x.dept || '') && /@/.test(x.email || '') && x.name !== x.dept).email.split('@')[0];   // 주소록에 실제로 있는 그 부서 계정 id 하나(출력하지 않는다)
let pass = 0, fail = 0; const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n + (c ? (x ? ' — ' + x : '') : ' → ' + JSON.stringify(x))); };
let as = async function (title, user, { denied = false, view = true, shot }) {
    console.log('\n' + title);
    const writes = []; let logged = false;
    const no = { __s: 403, ok: false, message: '이 폴더에 대한 권한이 없습니다' };
    const S = await openStudio({ workDir: path.resolve('video-out/work/view-only'), routes: (r, q, u) => {
        const rel = (u.searchParams.get('rel') || '').replace(/^\/+|\/+$/g, '');
        if (/^\/(nas\/app|doc)\/(put|delete|mkdir|rename)$/.test(r)) writes.push(r + ' ' + (q.rel || u.searchParams.get('folder') || ''));
        if (r === '/nas/login') { if (q.user) logged = true; return { ok: logged, configured: true, user: logged ? user : '', budget: { left: 3, max: 3 } }; }
        if (r === '/nas/status') return { ok: logged, configured: true, ok_module: true, user: logged ? user : '', root: '/x', app_root: '/x', rootSet: true, budget: { left: 3, max: 3 }, defaults: {} };
        if (denied && /^\/nas\/app\/(list|get)$/.test(r)) return no;
        if (r === '/nas/app/list' && lists[rel]) return lists[rel];
        if (r === '/nas/app/get' && files[rel]) return files[rel];
        return null;
    } });
    try {
        await S.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const k = 'gantt_app_user', s = sessionStorage.getItem('__u'); if (s) localStorage.setItem(k, s); else localStorage.removeItem(k); addEventListener('pagehide', () => { const v = localStorage.getItem(k); if (v) sessionStorage.setItem('__u', v); });
            const f = window.fetch; window.fetch = async function (...a) { const r = await f.apply(this, a); if (!/\\/nas\\/app\\/(list|get)/.test(String(a[0] && a[0].url || a[0]))) return r; const t = await r.clone().text(); return t.startsWith('{"__s":') ? new Response(t, { status: JSON.parse(t).__s }) : r; }; })()` });
        await S.load();
        ok('로그인 화면이 먼저 나온다', await S.ev(`(() => { const e = document.getElementById('app-user-id'); return !!e && e.offsetWidth > 0; })()`));
        await S.ev(`document.getElementById('app-user-id').value = ${JSON.stringify(user)}; document.getElementById('app-user-pw').value = 'virtual-test'; document.getElementById('app-user-go').click(); void 0`).catch(() => { });
        await sleep(14000);
        ok('로그인 뒤 로그인 화면이 닫힌다', !(await S.ev(`(() => { const e = document.getElementById('app-user-id'); return !!e && e.offsetWidth > 0; })()`)));
        ok("'로그인하지 않았습니다' 띠가 남지 않는다", !(await S.ev(`!!document.getElementById('storage-nas-offline-banner')`)));
        ok('새로고침 없이 연결됨으로 바뀐다', await S.ev('!!window.isDriveConnected && document.getElementById("drive_load_btn").disabled === false'));
        if (denied) {
            const n = await S.ev(`_listProjectFiles().then(a => 'n' + a.length, e => 'ERR ' + e.message)`);
            await S.ev(`loadFromGoogleDrive(); void 0`).catch(() => { }); await sleep(5000);
            await S.shot(`video-out/work/view-only/${shot}.png`); const say = await S.ev(`(document.body.innerText.match(/[^\\n]*(권한이 없습니다|파일이 없습니다)[^\\n]*/) || [''])[0]`); ok("빈 목록의 이유로 '권한' 을 말한다", n === 'n0' && /읽을 권한이 없습니다/.test(say), say); return;
        }
        const fs = await S.ev(`_listProjectFiles().then(a => a.map(f => ({ id: f.id, name: f.name })))`), hit = fs.find(f => f.name === target);
        const real = lists['개발3팀'].items.filter(x => !x.isdir && x.name.endsWith('.json')).length;
        ok('프로젝트 목록이 전부 보인다', fs.length >= real, `${fs.length}개`);
        await S.ev(`document.querySelectorAll('[id*="drive"][id*="modal"]').forEach(e => { if (/fixed/.test(getComputedStyle(e).position)) e.style.display = 'none'; }); void 0`);
        await S.ev(`executeLoadFile(${JSON.stringify(hit.id)}, ${JSON.stringify(hit.name)})`); await sleep(9000);
        ok('STELLAR 가 열린다', await S.ev('globalData.length > 500'), await S.ev('globalData.length') + '줄');
        ok(view ? '열람 전용' : '열람 전용이 아님(저장 가능)', (await S.ev('_viewOnlyNow()')) === view, '');
        const bad = [];
        for (const t of ['summary', 'briefspec', 'bom', 'elecparts', 'mctable', 'document', 'gantt', 'weekly']) { const e = await S.ev(`(async () => { try { switchTab(${JSON.stringify(t)}); await new Promise(r => setTimeout(r, 900)); const p = document.getElementById('tab-${t}'); return p && p.innerText.length > 40 ? '' : '비어 있음'; } catch (e) { return e.message; } })()`); if (e) bad.push(t + ': ' + e); }
        ok('페이지 8곳이 내용과 함께 열린다', !bad.length, bad.join(', ')); await S.ev(`switchTab('bom'); void 0`); await sleep(1200);
        await S.ev(`globalData[3][1] = '가상 시험'; changeLogs.push({ t: 1 }); window._nonGanttDirty = true; void 0`);
        ok(view ? '고쳐도 저장할 것이 없다고 본다' : '고치면 저장할 것이 있다고 본다', (await S.ev('_hasUnsavedChangesNow()')) === !view);
        writes.length = 0; const r = await S.ev(`Promise.race([saveToGoogleDrive({ suppressAlert: ${!view} }), new Promise(r => setTimeout(() => r('늦음'), 40000))])`); await sleep(2500);
        const team = writes.filter(w => / 개발3팀\//.test(w));
        ok(view ? '저장 버튼 → 막힘' : '저장 버튼 → 저장된다(가로챔)', view ? r === false && !team.length : r !== false && team.length > 0, view ? '' : String(r));
        await S.ev('_viewOnlyPaint(); void 0'); await S.shot(`video-out/work/view-only/${shot}.png`);
    } catch (e) { ok('끝까지 돎', false, e.message); } finally { await S.close(); await sleep(1500); }
};
const only = process.env.ONLY; const all = as; as = (t, ...a) => only && !t.includes(only) ? null : all(t, ...a);
await as('[개발1팀 계정]', who(/^개발1팀/), { shot: 'real-dev1' });
await as('[영업 부서 계정 — NAS 읽기 권한을 받았다고 칠 때]', who(/영업/), { shot: 'real-sales' });
await as('[개발3팀 계정 — 비교용]', roster.find(m => m.active).key, { view: false, shot: 'real-dev3' });
await as('[연구소 밖 계정 — NAS 권한이 없을 때]', who(/품질/), { denied: true, shot: 'real-denied' });
console.log(`\n${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
