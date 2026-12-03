// 👥 js/74 mailRouteTeamPlaced — 팀 배치 기록에서 "누가 이미 배치한 메일 열쇠" 찾기. 진짜 js/74, 가짜는 nasAppFile(NAS 경계) 하나.
// 실행: node tests/mail-route-team-placed.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '74-mail-routing.js'), 'utf8');
function load(files, policy, broken) {
    const win = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, console: { log() {}, warn() {}, info() {}, error() {} },
        setTimeout: () => 0, setInterval: () => 0, addEventListener() {}, _t: k => k, fetch: async () => ({ ok: false, json: async () => ({}) }) };
    win.window = win; win.document = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false };
    win.nasAppFile = {
        list: async () => { if (broken) throw new Error('NAS 꺼짐'); return Object.keys(files).map(n => ({ name: n })); },
        get: async (rel) => files[rel.split('/').pop()], put: async () => ({})
    };
    vm.runInContext(src, vm.createContext(win));
    Object.assign(win.MAIL_ROUTING_POLICY, policy || {});
    return win;
}
const m = (d => d.getFullYear() + '_' + ('0' + (d.getMonth() + 1)).slice(-2))(new Date());
const files = {};
files[m + '__aaa.json'] = { entries: [
    { type: 'placed', key: 'k1', fname: 'A.json', by: 'aaa', at: '2026-12-01T00:00:00Z' },
    { type: 'placed', key: 'k2', fname: 'B.json', by: 'aaa', at: '2026-12-01T00:00:00Z' } ] };
files[m + '__bbb.json'] = { entries: [ { type: 'correct', key: 'k2', fid: 'x', by: 'bbb', at: '2026-12-02T00:00:00Z' } ] };
files['2019_01__old.json'] = { entries: [ { type: 'placed', key: 'k9', fname: 'Z.json', by: 'old' } ] };
let pass = 0, fail = 0; const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('✗', msg); } };
(async () => {
    let w = load(files);
    let r = await w.mailRouteTeamPlaced(['k1', 'k2', 'k3', 'k9']);
    ok(r.k1 && r.k1.by === 'aaa' && r.k1.fname === 'A.json', '다른 계정이 배치한 k1 → 누가·어디');
    ok(!r.k2, '교정된 k2 는 빼기');
    ok(!r.k3, '기록 없는 k3 없음');
    ok(!r.k9, '이번 달·지난달 밖 기록은 안 봄');
    w = load(files, { teamSkipAnalysis: false });
    ok(Object.keys(await w.mailRouteTeamPlaced(['k1'])).length === 0, '끄면 빈 결과');
    w = load(files, null, true);
    ok(Object.keys(await w.mailRouteTeamPlaced(['k1'])).length === 0, 'NAS 를 못 읽으면 빈 결과(그러면 다 분석)');
    // 배운 단서 — 글자만인 낱말('draft')·시각('10am')·'영문 1자+숫자'('a01')는 안 배우고, 코드형('zx2041')은 배운다
    const L = {}; const H = (s, fid) => ({ type: 'placed', how: 'human', s, fid, key: s, by: 'aaa', at: new Date().toISOString() });
    L[m + '__aaa.json'] = { entries: [H('Draft report ZX2041 10AM A01', 'F1'), H('Draft review ZX2041 10AM A01', 'F1'), H('Draft final 10AM A01', 'F1')] };
    w = load(L); await w._mailRoutesReload();
    const la = w.mailRouteLearnedAliases();
    ok(la.zx2041 === 'F1', '코드형 낱말은 배움: ' + JSON.stringify(la));
    ok(!la.draft && !la['10am'] && !la.a01, '글자만·시각·영문1자+숫자는 안 배움: ' + JSON.stringify(la));
    console.log(fail ? '실패 ' + fail + ' / 통과 ' + pass : '통과 ' + pass + '/' + pass);
    process.exit(fail ? 1 : 0);
})().catch(e => { console.log('하네스 오류', e); process.exit(2); });
