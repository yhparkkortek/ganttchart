// 📌 제목에 여러 프로젝트를 모델명 통째로 적은 메일 → 적힌 곳 모두에(subject_multi_named). 진짜 js/74 를 vm 에서 돌린다.
// 후보는 합성(실제 고객 데이터는 저장소에 안 넣는다). 실행: node tests/mail-routing-multi-named.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '74-mail-routing.js'), 'utf8');
function load(policy) {
    const store = {};
    const win = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem(k, v) { store[k] = String(v); }, removeItem(k) { delete store[k]; } },
        console: { log() {}, warn() {}, info() {}, error() {} }, setTimeout: () => 0, setInterval: () => 0, addEventListener() {}, _t: k => k,
        fetch: async () => ({ ok: false, json: async () => ({}) }) };
    win.window = win; win.document = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] };
    vm.runInContext(src, vm.createContext(win));
    Object.assign(win.MAIL_ROUTING_POLICY, policy || {});
    return win;
}
const P = (id, model, customer, keywords, inch) => ({ drive_file_id: id, file_name: id + '.json', model, customer, keywords: keywords || [], inch: inch || '' });
const cands = [
    P('a', 'ALPHA32', 'ACME>ALPHA32', ['ALPHA32', 'ACME>A32>LOWER'], '32'),
    P('b', 'ZEBRANET 55J-R1500', 'ZEBRANET>55J', ['ZEBRANET 55J-R1500', '55J-R1500'], '55'),
    P('c', 'ZEBRANET 55FLAT', 'ZEBRANET>55F', ['ZEBRANET 55FLAT', '55FLAT'], '55'),
    P('d', 'Jackpot Spin', 'ACME>JACKPOT', ['Jackpot Spin', '602582'], '31.5'),
    P('e', 'Obsidian Wheel 31.5"', 'ACME>OWHEEL', ['Obsidian Wheel 31.5"'], '31.5'),
    P('f', 'GAMMA', 'ACME>GAMMA', ['GAMMA'], '27')
];
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗', m); } };
const ids = j => [j.target].concat(j.extra || []).filter(Boolean).map(c => c.drive_file_id).sort().join(',');
let w = load();
let j = w.mailRouteJudge({ subject: '[해외 출장 신청서] Zebranet 55FLAT, 55J-R1500, ALPHA32_E3 생산 점검', body: '', sender: '', refs: [] }, cands, null);
ok(j.decision === 'auto' && /multi_named/.test(j.basis), '모델명 셋을 적은 제목 → 자동(multi_named): ' + j.decision + ':' + j.basis);
ok(ids(j) === 'a,b,c', '적힌 세 곳 모두: ' + ids(j));
ok(w.mailRoutePreJudge({ subject: '[해외 출장 신청서] Zebranet 55FLAT, 55J-R1500, ALPHA32_E3 생산 점검', body: '', sender: '', refs: [] }, cands).extra.length === 2, '사전 판정도 나머지 둘을 extra 로');
// 관리번호·키워드 조각으로만 걸린 후보가 끼면 대기(실측 사고 모양: 'Jackpot Spin 31.5(602582)' 가 'wheel315' 조각으로 Obsidian Wheel 까지)
j = w.mailRouteJudge({ subject: '[회의록] ACME>Jackpot Spin>31.5MVD(602582)_BOM — Wheel 31.5 정합성', body: '', sender: '', refs: [] }, cands, null);
ok(!/multi_named/.test(j.basis), '조각으로 걸린 후보가 있으면 여러 곳 배치 안 함: ' + j.decision + ':' + j.basis + ' → ' + ids(j));
// 본문에만 여러 프로젝트가 있으면 여러 곳 배치 안 함
j = w.mailRouteJudge({ subject: '생산 점검 일정 안내', body: 'ZEBRANET 55FLAT 과 ALPHA32 일정 확인 부탁드립니다. 55J-R1500 도 같이.', sender: '', refs: [] }, cands, null);
ok(!/multi_named/.test(j.basis), '본문만 → 여러 곳 배치 안 함: ' + j.basis);
// [2026-12-03] 제목이 가족만 정하면(형제 모두) 본문에 다른 프로젝트가 있어도 제목대로 — 'Re: Amusnet 55Series_E3 이관 점검 회의' 모양
j = w.mailRouteJudge({ subject: 'Re: Zebranet 55Series_E3 이관 점검 회의', body: 'GAMMA 일정도 같이 봅니다. ALPHA32 참석자 명단', sender: '', refs: [] }, cands, null);
ok(j.decision === 'auto' && j.basis === 'subject_family_all' && ids(j) === 'b,c', '제목 가족 → 형제 모두(본문의 다른 프로젝트 무시): ' + j.basis + ' → ' + ids(j));
// 상한(4) 넘으면 대기
w = load({ subjectMultiMax: 2 });
j = w.mailRouteJudge({ subject: 'Zebranet 55FLAT, 55J-R1500, ALPHA32 점검', body: '', sender: '', refs: [] }, cands, null);
ok(j.decision === 'wait', '상한을 넘으면 대기: ' + j.decision + ':' + j.basis);
// 끄면 예전처럼 대기
w = load({ subjectMultiNamed: false });
j = w.mailRouteJudge({ subject: 'Zebranet 55FLAT, 55J-R1500, ALPHA32 점검', body: '', sender: '', refs: [] }, cands, null);
ok(j.decision === 'wait' && j.basis === 'conflict', '끄면 예전처럼 충돌 대기: ' + j.decision + ':' + j.basis);
console.log(fail ? '실패 ' + fail + ' / 통과 ' + pass : '통과 ' + pass + '/' + pass);
process.exit(fail ? 1 : 0);
