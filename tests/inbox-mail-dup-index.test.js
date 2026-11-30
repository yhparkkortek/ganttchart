// ⚡ js/15b _msMailAlreadyInInbox — 열쇠 목록 캐시판이 옛 판(매번 보관함 전체 parse)과 **같은 답**을 내는지, 2026-11-30.
//    진짜 15b 소스에서 두 함수만 잘라 돌린다. 가짜는 localStorage·window 경계뿐.
//    node tests/inbox-mail-dup-index.test.js
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../js/15b-mail-server-tab-1.js', 'utf8');
const a = src.indexOf('window._msMailAlreadyInInbox = function');
const b = src.indexOf('// 🧭 [2026-11-21] 보관함에 새로 넣은 항목을', a);
if (a < 0 || b < 0) throw new Error('15b 에서 함수를 못 찾았다');
const store = {};
global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
const listeners = {};
window.addEventListener = (n, f) => { (listeners[n] = listeners[n] || []).push(f); };
let parses = 0;
window.TaskInbox = {
    KEY: 'gantt_task_inbox',
    load() { parses++; return JSON.parse(localStorage.getItem(this.KEY) || '[]'); },
    save(list) { localStorage.setItem(this.KEY, JSON.stringify(list)); },
    hasDoneKey() { return false; }
};
eval(src.slice(a, b));
const oldFn = function (mailLike) {
    const key = mailLike.key || '', fn = mailLike.fileName || '';
    return JSON.parse(localStorage.getItem('gantt_task_inbox') || '[]').some(function (it) {
        const mr = it.mailRaw; if (!mr) return false;
        if (key && mr.key) return mr.key === key;
        return !!fn && mr.fileName === fn;
    });
};
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('❌', m); } };
// 무작위 보관함 × 무작위 메일 — 열쇠 있음/없음·파일이름 겹침 섞어서
const KS = ['', 'k1', 'k2', 'k3', 'k4'], FS = ['', 'f1', 'f2', 'f3'];
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
for (let t = 0; t < 3000; t++) {
    const n = Math.floor(Math.random() * 6);
    const list = [];
    for (let i = 0; i < n; i++) list.push(Math.random() < 0.15 ? { uid: i } : { uid: i, mailRaw: { key: pick(KS), fileName: pick(FS) } });
    window.TaskInbox.save(list);
    for (let q = 0; q < 5; q++) {
        const m = { key: pick(KS), fileName: pick(FS) };
        ok(window._msMailAlreadyInInbox(m) === oldFn(m), '판정 다름: ' + JSON.stringify({ list, m }));
    }
}
// 캐시: 저장 없이 여러 번 물어도 parse 는 한 번
window.TaskInbox.save([{ mailRaw: { key: 'kk', fileName: 'ff' } }]);
parses = 0;
for (let i = 0; i < 200; i++) window._msMailAlreadyInInbox({ key: 'x' + i, fileName: 'y' + i });
ok(parses === 1, '200번 물었는데 parse ' + parses + '번');
// save 하면 바로 새 내용
window.TaskInbox.save([{ mailRaw: { key: 'new', fileName: 'nf' } }]);
ok(window._msMailAlreadyInInbox({ key: 'new' }) === true, 'save 뒤 새 카드가 안 보인다');
ok(window._msMailAlreadyInInbox({ key: 'kk' }) === false, 'save 뒤 옛 카드가 남아 있다');
// 다른 탭이 쓴 경우: storage 이벤트로 버린다
store['gantt_task_inbox'] = JSON.stringify([{ mailRaw: { key: 'other', fileName: '' } }]);
(listeners.storage || []).forEach(f => f({ key: 'gantt_task_inbox' }));
ok(window._msMailAlreadyInInbox({ key: 'other' }) === true, '다른 탭 쓰기가 안 보인다');
console.log(pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
