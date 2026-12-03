// 메일 자동수집 — ① 따라잡기 기간(MS_AUTO_CATCHUP_DAYS, 기본 0=제한 없음) ② AI 분석 전에 "내 보관함에 있음"·"팀원이 이미 배치" 거르기.
// 진짜 js/15b `_autoMailFetchTick` 을 돌린다. 가짜는 경계만: localStorage · fetch(/fetch-mail) · 보관함 목록 · 팀 기록 조회 · Stage0 · 토스트.
// 실행: node tests/mail-auto-catchup.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '15b-mail-server-tab-1.js'), 'utf8');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('✗', m); } }
async function run(o) {
    o = o || {};
    const store = {}; if (o.lastAt) store.ms_last_auto_fetch_at = o.lastAt;
    const sent = [], toasts = [], stage0 = [];
    const el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [] });
    const win = {
        localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
        fetch: async (u, op) => { sent.push(JSON.parse(op.body)); return { json: async () => ({ status: 'success', data: o.mails || [] }) }; },
        showToast: (m) => toasts.push(m), _t: (ko) => ko,
        TaskInbox: { isReady: () => true, load: () => (o.inboxKeys || []).map(k => ({ mailRaw: { key: k, fileName: k + '.eml' } })), save() {} },
        isMailAutoProcessEnabled: () => true, loadAlarmSettings: () => ({}),
        addEventListener() {}, setTimeout, setInterval: () => 0, console: { log() {}, warn() {}, info() {}, error() {} }
    };
    if (o.catchDays !== undefined) win.MS_AUTO_CATCHUP_DAYS = o.catchDays;
    win.window = win;
    win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: el, body: el(), readyState: 'complete' };
    vm.runInContext(src, vm.createContext(win), { filename: '15b' });
    // 15b 가 스스로 정의하는 경계는 불러온 뒤 갈아 끼운다
    win._msCredentials = () => ({ ok: true, user: 'u', pass: 'p' }); win._msAuthBlock = () => null; win._msShouldForcePop3 = () => false;
    win._msStage0Filter = (m) => { stage0.push(m.key); return { action: 'discard', reason: '시험' }; };   // AI 앞에서 멈추게
    if (o.team !== undefined) win.mailRouteTeamPlaced = async (keys) => { const r = {}; keys.forEach(k => { if (o.team[k]) r[k] = o.team[k]; }); return r; };
    await win._autoMailFetchTick();
    return { body: sent[0], toasts, stage0, skipped: win._msTeamSkipped || null };
}
const day = d => new Date(Date.now() - d * 86400000).toISOString();
const ymd = d => day(d).split('T')[0];
const M = k => ({ key: k, fileName: k + '.eml', subject: '제목 ' + k, sender: 'a@b', date: '', body: '' });
(async () => {
    // ① 따라잡기 기간
    let r = await run({ lastAt: day(8) });
    ok(r.body.startDate === ymd(8), '기본(0) = 제한 없음: 8일 전부터 → ' + r.body.startDate);
    ok(r.toasts.length === 0, '기본은 자른다는 토스트 없음');
    r = await run({ lastAt: day(8), catchDays: 2 });
    ok(r.body.startDate === ymd(2), '2로 두면 2일 전부터: ' + r.body.startDate);
    ok(r.toasts.length === 1, '잘랐으면 토스트 한 번');
    r = await run({ lastAt: day(1), catchDays: 2 });
    ok(r.body.startDate === ymd(1) && r.toasts.length === 0, '상한 안이면 그대로');
    r = await run({});
    ok(r.body.startDate === ymd(0) && r.body.endDate === ymd(0), '기록 없음 → 오늘 하루');
    // ② AI 분석 전에 거르기
    r = await run({ mails: [M('k1'), M('k2'), M('k3')], inboxKeys: ['k1'], team: { k2: { by: 'yhpark', fname: 'X.json' } } });
    ok(r.stage0.join(',') === 'k3', '보관함에 있는 k1·팀원이 배치한 k2 는 분석 단계로 안 감: ' + r.stage0.join(','));
    ok(r.skipped && r.skipped.inbox === 1 && r.skipped.team === 1 && r.skipped.list[0].by === 'yhpark', '건너뛴 수와 누가 배치했는지 기록');
    r = await run({ mails: [M('k1'), M('k2')], team: {} });
    ok(r.stage0.join(',') === 'k1,k2', '팀 기록에 없으면 그대로 분석');
    r = await run({ mails: [M('k1'), M('k2')] });   // 팀 기록 함수가 없음(js/74 안 불림·Drive 모드)
    ok(r.stage0.join(',') === 'k1,k2', '팀 기록을 못 보면 거르지 않는다');
    console.log(fail ? '실패 ' + fail + ' / 통과 ' + pass : '통과 ' + pass + '/' + pass);
    process.exit(fail ? 1 : 0);
})().catch(e => { console.log('하네스 오류', e); process.exit(2); });
