// 메일 자동수집 따라잡기 상한(MS_AUTO_CATCHUP_DAYS) — 진짜 js/15b `_autoMailFetchTick` 을 돌린다.
// 가짜는 경계만: localStorage · fetch(/fetch-mail) · 보관함/계정 확인 · 토스트. 실행: node tests/mail-auto-catchup.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '15b-mail-server-tab-1.js'), 'utf8');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('✗', m); } }
async function run(lastAtIso, catchDays) {
    const store = {}; if (lastAtIso) store.ms_last_auto_fetch_at = lastAtIso;
    const sent = [], toasts = [];
    const el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [] });
    const win = {
        localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
        fetch: async (u, o) => { sent.push(JSON.parse(o.body)); return { json: async () => ({ status: 'success', data: [] }) }; },
        showToast: (m) => toasts.push(m), _t: (ko) => ko,
        TaskInbox: { isReady: () => true },
        isMailAutoProcessEnabled: () => true,
        _msCredentials: () => ({ ok: true, user: 'u', pass: 'p' }),
        _msAuthBlock: () => null, _msShouldForcePop3: () => false, loadAlarmSettings: () => ({}),
        addEventListener() {}, setTimeout, setInterval: () => 0, console: { log() {}, warn() {}, info() {}, error() {} }
    };
    if (catchDays !== undefined) win.MS_AUTO_CATCHUP_DAYS = catchDays;
    win.window = win;
    win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: el, body: el(), readyState: 'complete' };
    const ctx = vm.createContext(win);
    vm.runInContext(src, ctx, { filename: '15b' });
    // 15b 가 스스로 정의하는 경계(계정·잠금)는 불러온 뒤 갈아 끼운다
    win._msCredentials = () => ({ ok: true, user: 'u', pass: 'p' }); win._msAuthBlock = () => null; win._msShouldForcePop3 = () => false;
    await win._autoMailFetchTick(); if (!sent.length) console.log("skip:", JSON.stringify(win._msAutoSkip));
    return { body: sent[0], toasts, store };
}
const day = d => new Date(Date.now() - d * 86400000).toISOString();
const ymd = d => day(d).split('T')[0];
(async () => {
    let r = await run(day(8));                   // 8일 전 마지막 수집 → 기본 2일까지만
    ok(r.body && r.body.startDate === ymd(2), '8일 전 → startDate 가 2일 전이어야: ' + (r.body && r.body.startDate));
    ok(r.toasts.length === 1, '건너뛴 사실을 토스트로 한 번 알림');
    r = await run(day(1));                       // 어제 → 그대로
    ok(r.body.startDate === ymd(1), '어제 → 그대로: ' + r.body.startDate);
    ok(r.toasts.length === 0, '상한 안이면 토스트 없음');
    r = await run(null);                         // 기록 없음 → 오늘
    ok(r.body.startDate === ymd(0), '기록 없음 → 오늘');
    r = await run(day(30), 0);                   // 0 = 예전처럼 제한 없음
    ok(r.body.startDate === ymd(30), '0 이면 제한 없음: ' + r.body.startDate);
    ok(r.body.endDate === ymd(0), 'endDate 는 오늘');
    console.log(fail ? '실패 ' + fail + ' / 통과 ' + pass : '통과 ' + pass + '/' + pass);
    process.exit(fail ? 1 : 0);
})().catch(e => { console.log('하네스 오류', e); process.exit(2); });
