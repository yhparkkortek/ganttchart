/* ============================================================================
   🪶 업무 보관함 — 처리 끝난 카드 가볍게 + 기간 지나면 빼기 하네스 (2026-11-30)

       node tests/inbox-done-compact.test.js [보관함백업.json]

   실측: 보관함 백업 5.9MB 중 87% 가 자동배치 끝난 카드였다. 검사 대상은 진짜 js/14c(TaskInbox.save →
   _compactDone) 와 진짜 js/15b(_msMailAlreadyInInbox). 가짜는 경계(localStorage·DOM·타이머·동기화)뿐.
   백업 파일을 주면 그 데이터로 줄어드는 크기만 잰다(읽기만, 쓰지 않는다).
   ============================================================================ */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const store = {};
const ctx = {};
ctx.window = ctx;
ctx.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const el = () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, addEventListener() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null });
ctx.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: el, body: el(), head: el(), readyState: 'complete', visibilityState: 'visible' };
ctx.addEventListener = () => {}; ctx.setTimeout = () => 0; ctx.clearTimeout = () => {}; ctx.setInterval = () => 0; ctx.clearInterval = () => {};
ctx.fetch = async () => ({ ok: false, json: async () => ({}) });
ctx.console = { log() {}, info() {}, warn() {}, error() {} };
ctx._t = (ko) => ko; ctx._currentLang = 'ko';
vm.createContext(ctx);
for (const f of ['14c-task-inbox.js', '15b-mail-server-tab-1.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });
const TI = ctx.TaskInbox;
TI.scheduleDriveSync = () => {};          // 동기화는 경계 — 이 하네스에선 끈다
ctx.updateInboxBadge = () => {};

let pass = 0, fail = 0;
function ok(n, c, d) { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (d !== undefined ? '  — ' + JSON.stringify(d).slice(0, 300) : '')); } }
const day = 86400000, iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();
const body = 'x'.repeat(2000);
const card = (uid, status, doneAgoDays, key, fn) => ({
    uid, status, task: { 업무명: uid }, source: '메일분석', addedAt: iso((doneAgoDays + 1) * day),
    history: status === '대기' ? [] : [{ type: '자동배치', target: 'P.json', at: iso(doneAgoDays * day) }],
    mailRaw: { subject: 's-' + uid, sender: 'a@b.c', to: 'x@y.z', cc: 'c@d.e', date: '2026-11-01', body2000: body, fileName: fn || ('f-' + uid), key: key || ('k-' + uid), refs: ['r1', 'r2'] },
    matchedProject: { status: 'matched', confidence: '상', matchBasis: 'm'.repeat(800), routing: { basis: 'identifier', decision: 'auto', v: 'x', hits: { uniq: [[1, 2, 3]] } },
        candidates: [1, 2, 3, 4, 5].map((i) => ({ drive_file_id: 'd' + i, file_name: 'F' + i + '.json', model: 'M' + i, keywords: ['a', 'b', 'c'], topicSummary: 't'.repeat(300) })) }
});

store['inbox_done_keep_days'] = '14';   // [1]~[2] 는 기간을 둔 경우
console.log('\n[1] 저장하면 처리 끝난 카드는 가볍게, 대기 카드는 그대로');
TI.save([card('p1', '대기', 0), card('d1', '자동배치됨', 1), card('d2', '배치됨', 3)]);
let L = TI.load();
const p1 = L.find((x) => x.uid === 'p1'), d1 = L.find((x) => x.uid === 'd1');
ok('대기 카드는 본문·후보 그대로', p1.mailRaw.body2000.length === 2000 && p1.matchedProject.candidates.length === 5 && !p1._slim);
ok('처리 끝난 카드 본문·받는 사람이 비었다', !d1.mailRaw.body2000 && !d1.mailRaw.to && !d1.mailRaw.cc && d1._slim === 1, d1.mailRaw);
ok('열쇠·제목·파일이름은 남는다(원문 보기·중복 막기)', d1.mailRaw.key === 'k-d1' && d1.mailRaw.subject === 's-d1' && d1.mailRaw.fileName === 'f-d1');
ok('후보는 앞 3개·핵심 칸만(오매칭 신고에 쓰는 drive_file_id 유지)', d1.matchedProject.candidates.length === 3 && d1.matchedProject.candidates[0].drive_file_id === 'd1' && !d1.matchedProject.candidates[0].keywords);
ok('업무·이력은 그대로', d1.task.업무명 === 'd1' && d1.history.length === 1);

console.log('\n[2] 기간(14일로 둔 경우)이 지난 처리 끝난 카드는 빠지고 열쇠만 남는다');
store['inbox_done_keep_days'] = '14';
TI.save([card('p2', '대기', 30), card('old', '자동배치됨', 20, 'K-OLD'), card('new', '자동배치됨', 5, 'K-NEW')]);
L = TI.load();
ok('20일 지난 카드는 빠졌다', !L.some((x) => x.uid === 'old'));
ok('5일 지난 카드는 남는다', L.some((x) => x.uid === 'new'));
ok('30일 된 대기 카드는 그대로', L.some((x) => x.uid === 'p2'));
ok('빠진 카드의 열쇠가 남았다', TI.hasDoneKey('K-OLD', '') === true && TI.hasDoneKey('K-NEW', '') === false);

console.log('\n[3] 같은 메일이 다시 들어오면 막는다(진짜 15b _msMailAlreadyInInbox)');
ok('빠진 카드의 메일 → 이미 있음', ctx._msMailAlreadyInInbox({ key: 'K-OLD', fileName: 'whatever' }) === true);
ok('남아 있는 카드의 메일 → 이미 있음', ctx._msMailAlreadyInInbox({ key: 'K-NEW', fileName: '' }) === true);
ok('처음 보는 메일 → 없음', ctx._msMailAlreadyInInbox({ key: 'K-NONE', fileName: 'f-x' }) === false);
ok('열쇠가 있으면 파일 이름만 같은 다른 메일은 안 막는다', ctx._msMailAlreadyInInbox({ key: 'K-OTHER', fileName: 'f-old' }) === false);

console.log('\n[4] 다른 기기가 옛 카드를 다시 올려도 다음 저장에서 같은 규칙으로 빠진다');
TI.save(TI.load().concat([card('old', '자동배치됨', 20, 'K-OLD')]));
ok('되살아난 옛 카드가 다시 빠졌다', !TI.load().some((x) => x.uid === 'old'));

console.log('\n[5] 설정의 보관 기간(일)을 따른다');
store['inbox_done_keep_days'] = '3';
TI.save([card('d4', '자동배치됨', 4, 'K-4'), card('d2b', '자동배치됨', 2, 'K-2')]);
L = TI.load();
ok('3일로 줄이면 4일 지난 카드는 빠진다', !L.some((x) => x.uid === 'd4') && L.some((x) => x.uid === 'd2b'));
store['inbox_done_keep_days'] = 'abc';
ok('잘못된 값이면 기본 0일(바로)', ctx.getInboxDoneKeepDays() === 0);
delete store['inbox_done_keep_days'];

console.log('\n[5-2] 기본 — 배치되면 바로 지운다 (2026-12-15 사용자 결정)');
TI.save([card('w1', '대기', 0, 'K-W1'), card('w2', '대기', 0, 'K-W2')]);
TI.setStatus('w1', '전송 중', { at: new Date().toISOString() });
ok("'전송 중' 카드는 남는다(실패하면 되돌려야 한다)", TI.load().some((x) => x.uid === 'w1'));
TI.setStatus('w1', '대기', { at: new Date().toISOString() });
const w1 = TI.load().find((x) => x.uid === 'w1');
ok('전송 실패 → 대기로 돌아오고 본문도 그대로', !!w1 && w1.status === '대기' && w1.mailRaw.body2000.length === 2000);
TI.setStatus('w1', '자동배치됨', { at: new Date().toISOString() });
ok('배치 끝나면 바로 빠진다, 다른 대기 카드는 그대로', !TI.load().some((x) => x.uid === 'w1') && TI.load().some((x) => x.uid === 'w2'));
ok('같은 메일이 다시 안 들어온다', ctx._msMailAlreadyInInbox({ key: 'K-W1', fileName: '' }) === true);
ok('묘비가 남아 다른 기기·NAS 의 옛 대기 카드가 안 되살아난다', TI.loadTombs().some((t) => t.uid === 'w1'));

console.log('\n[6] 끄면 예전처럼');
TI.DONE_POLICY.enabled = false;
TI.save([card('d9', '자동배치됨', 40, 'K-9')]);
ok('끄면 오래된 카드도 본문째 그대로', TI.load()[0].uid === 'd9' && TI.load()[0].mailRaw.body2000.length === 2000);
TI.DONE_POLICY.enabled = true;

(async () => {
console.log('\n[7] 올릴 때 다른 곳에서 들어온 대기 카드를 잃지 않는다(진짜 syncToDrive, 가짜는 네트워크 경계뿐)');
TI.save([card('mine', '대기', 0, 'K-MINE')]);
const remote = { inbox: [card('mine', '대기', 0, 'K-MINE'), card('theirs', '대기', 0, 'K-THEIRS'), card('gone', '대기', 0, 'K-GONE'), card('olddone', '자동배치됨', 1, 'K-OD')],
    deleted: [{ uid: 'gone', at: new Date().toISOString() }] };
let uploaded = null;
TI._fileName = () => 'TaskInbox_t.json'; TI._token = () => 'tok'; TI._driveFileId = 'FID'; TI._driveFileName = 'TaskInbox_t.json';
ctx.getOrCreateTaskInboxFolder = async () => 'FOLDER';
ctx.fetch = async (url, opt) => {
    if (opt && (opt.method === 'PATCH' || opt.method === 'POST')) {
        const parts = String(opt.body).split('Content-Type: application/json; charset=UTF-8');
        uploaded = JSON.parse(parts[2].split('\r\n--')[0].trim());
        return { ok: true, json: async () => ({ id: 'FID' }) };
    }
    return { ok: true, json: async () => JSON.parse(JSON.stringify(remote)) };
};
const r = await TI.syncToDrive();
const up = (uploaded && uploaded.inbox || []).map((x) => x.uid);
ok('올리기 성공', r === 'ok', r);
ok('다른 곳에서 들어온 대기 카드를 받아서 올렸다', up.indexOf('theirs') !== -1, up);
ok('묘비 난 대기 카드는 되살리지 않는다', up.indexOf('gone') === -1, up);
ok('원격에만 있는 처리 끝난 카드는 받지 않는다', up.indexOf('olddone') === -1, up);
ok('이 기기 목록에도 들어왔다', TI.load().some((x) => x.uid === 'theirs'));

const real = process.argv[2];
if (real) {
    console.log('\n[실데이터] ' + path.basename(real) + ' — 읽기만');
    const d = JSON.parse(fs.readFileSync(real, 'utf8'));
    const before = Buffer.byteLength(JSON.stringify(d.inbox));
    const after = TI._compactDone(d.inbox);
    const a = Buffer.byteLength(JSON.stringify(after));
    const cnt = (l, f) => l.filter(f).length;
    console.log('  카드 ' + d.inbox.length + ' → ' + after.length + ' (대기 ' + cnt(d.inbox, (x) => x.status === '대기') + ' → ' + cnt(after, (x) => x.status === '대기') + ')');
    console.log('  크기 ' + Math.round(before / 1024) + 'KB → ' + Math.round(a / 1024) + 'KB');
    ok('대기 카드 수는 그대로', cnt(d.inbox, (x) => x.status === '대기') === cnt(after, (x) => x.status === '대기'));
}

console.log('\n결과: ' + pass + '/' + (pass + fail) + ' 통과');
process.exit(fail ? 1 : 0);
})();
