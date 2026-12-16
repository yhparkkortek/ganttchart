// 👁 열람 전용 시험 — node tests/view-only.cdp.mjs   (저장소 루트에서, 헤드리스 크롬)
//   진짜 앱·진짜 저장 코드로 돈다. 가짜는 백엔드(5000번) 응답뿐이고 쓰기 요청은 여기 writes 에 모인다 — 사내 저장소엔 아무것도 안 간다.
import path from 'node:path';
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { ADDRESS } from '../tools/video/demo-product.mjs';
let pass = 0, fail = 0; const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n + (c ? '' : ' → ' + JSON.stringify(x))); };
async function run(user, title, body) {
    console.log('\n' + title);
    const writes = [], book = ADDRESS(); book.addressBook.push({ name: '타팀원', dept: '개발1팀', email: 'other@example.com' });
    const S = await openStudio({ workDir: path.resolve('video-out/work/view-only'), routes: (r, q, u) => {
        if (/^\/(nas\/app|doc)\/(put|delete|mkdir|rename)$/.test(r)) writes.push(r + ' ' + (q.rel || u.searchParams.get('folder') || ''));
        if (r === '/nas/status' || r === '/nas/login') return { ok: true, configured: true, ok_module: true, user, root: '/demo', app_root: '/demo', rootSet: true, budget: { left: 3, max: 3 }, defaults: {} };
        if (r === '/nas/app/get' && u.searchParams.get('rel') === 'App_Config/AddressBook_Shared.json') return book;
        return null;
    } });
    try {
        await S.load(); await S.ev(`window._appUserKey = ${JSON.stringify(user)}; window.__hu = window._hasUnsavedChangesNow; void 0`); await S.openDemo(); await S.ev('window._hasUnsavedChangesNow = window.__hu; void 0');   // 촬영기가 늘 false 로 바꿔 두는 것을 되돌린다
        await sleep(5000);
        const team = () => writes.filter(w => / (개발3팀|Backups\/개발3팀)\//.test(w));
        await body(S, writes, team);
        if (user === 'other') await S.shot('video-out/work/view-only/shot.png');
    } catch (e) { ok('끝까지 돎', false, e.message); } finally { await S.close(); }
}
const edit = `(() => { globalData[2][1] = '고친 이름'; changeLogs.push({ t: 1 }); window._nonGanttDirty = true; })(); void 0`;
const call = (S, js) => S.ev(`(async () => { try { return { r: await (${js}) }; } catch (e) { return { e: e.message, v: !!e.viewOnly }; } })()`);
const locked = async (S, writes, team) => {
    ok('프로젝트가 열려 내용이 보인다', await S.ev('globalData.length > 10'));
    ok('열람 전용 판정', await S.ev('_viewOnlyNow()'), await S.ev('_viewOnlyState()'));
    ok('화면에 열람 전용 표시', await S.ev(`(() => { const e = document.getElementById('view-only-chip'); return !!e && e.offsetWidth > 0 && /개발3팀/.test(e.textContent); })()`));
    ok('다른 프로젝트 목록도 다 보인다', (await S.ev('_listProjectFiles().then(a => a.length)')) === 5);
    await S.ev(edit);
    ok('화면에서는 고쳐진다', await S.ev(`globalData[2][1] === '고친 이름'`));
    ok('저장 안 한 변경으로 세지 않는다(자동저장·나가기 물음 없음)', !(await S.ev('_hasUnsavedChangesNow()')));
    const a = await call(S, 'saveToGoogleDrive({})'); ok('저장 버튼 → 저장 안 됨', a.r === false, a);
    await S.ev('_autosaveTick(true); void 0'); await sleep(1500);
    const id = JSON.stringify(await S.ev('currentDriveFileId'));
    const b = await call(S, `fetch('https://www.googleapis.com/upload/drive/v3/files/' + ${id} + '?uploadType=media', { method: 'PATCH', body: '{}' }).then(r => r.status)`); ok('저장 함수를 안 거친 직접 덮어쓰기도 막힘', b.v || b.r >= 400, b);
    const c = await call(S, `fetch('https://www.googleapis.com/drive/v3/files/' + ${id}, { method: 'PATCH', body: JSON.stringify({ trashed: true }) }).then(r => r.status)`); ok('삭제 막힘', c.v || c.r >= 400, c);
    const d = await call(S, `_msAutoRegisterToProject('', { 업무명: 'x' }, ${id}, 'a.json', null)`); ok('메일 자동 배치 막힘', d.r && d.r.ok === false, d);
    const e = await call(S, `nasAppFile.del('개발3팀/DEMO_KIOSK_55.0.json')`); ok('다른 프로젝트 파일 지우기도 막힘', e.v, e);
    const f = await call(S, `(() => { const fd = new FormData(); fd.append('file', new File(['x'], 'a.png')); return fetch('http://127.0.0.1:5000/doc/put?folder=DOCUMENT/x&name=a.png', { method: 'POST', body: fd }).then(r => r.status); })()`); ok('사진·문서 올리기 막힘', f.r === 403, f);
    const g = await call(S, `nasAppFile.put('App_Config/DailyReport/zz.json', { a: 1 })`); ok('내 일일 노트 같은 공용 저장은 된다', !g.e, g);
    ok('개발3팀 폴더에 나간 쓰기 0건', team().length === 0, team());
};
await run('other', '[1] 다른 팀(주소록: 개발1팀)', locked);
await run('me9', '[2] 명단·주소록에 없는 계정', locked);
await run('demo', '[3] 같은 팀(개발3팀) — 예전 그대로', async (S, writes, team) => {
    ok('열람 전용 아님', !(await S.ev('_viewOnlyNow()')), await S.ev('_viewOnlyState()'));
    ok('표시 없음', !(await S.ev(`!!(document.getElementById('view-only-chip') || {}).offsetWidth`)));
    await S.ev(edit); ok('변경이 있다고 본다', await S.ev('_hasUnsavedChangesNow()'));
    const a = await call(S, 'saveToGoogleDrive({ suppressAlert: true })'); await sleep(1500);
    ok('저장된다', a.r !== false && !a.e, [a, await S.ev('_lastSaveBlockReason')]); ok('개발3팀 폴더에 씀', team().some(w => /put 개발3팀\//.test(w)), writes);
});
console.log(`\n${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
