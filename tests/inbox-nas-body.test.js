// 🗄️ 업무 보관함 NAS 본체(js/14c, 2026-11-30) — 진짜 js/14c 를 돌리고, 가짜는 바깥 경계(localStorage·fetch·DOM·폴더 찾기)뿐.
//    ① 옛 통째 사본을 한 번 옮겨 담고, NAS 에 올라간 뒤 사본을 지운다
//    ② NAS 를 읽기 전엔 올리지 않는다(빈·일부 목록이 NAS 원본을 덮지 않게) · isReady()
//    ③ 평소 저장은 통째 사본을 안 쓰고, 아직 안 올린 카드만 일지에 둔다 — 올리면 일지가 빈다
//    ④ 창이 닫혀 못 올린 변경은 다음에 열 때 일지에서 되살아나 올라간다
//    ⑤ Drive 모드(비상 탈출구)는 예전 그대로 localStorage 가 본체
//    node tests/inbox-nas-body.test.js
const fs = require('fs'), vm = require('vm');
const SRC = fs.readFileSync(__dirname + '/../js/14c-task-inbox.js', 'utf8');
let ok = 0, bad = 0;
const t = (n, c) => { if (c) ok++; else { bad++; console.log('✗', n); } };

function mkLS(init) {
    init = Object.assign({ inbox_done_keep_v3: '1', inbox_done_keep_days: '1' }, init || {});   // 처리 상태 합치기를 보는 시험이라 1일 보관
    const m = new Map(Object.entries(init || {}));
    return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k),
             key: i => [...m.keys()][i] || null, get length() { return m.size; }, _m: m };
}
const anyEl = new Proxy(function () {}, { get: (o, k) => k === Symbol.toPrimitive ? () => '' : anyEl, apply: () => anyEl, construct: () => anyEl, set: () => true });
const card = (uid, status, at, extra) => Object.assign({ uid, status, addedAt: at, task: { 업무명: uid }, mailRaw: { key: 'k_' + uid, fileName: 'f_' + uid } }, extra || {});

function boot(opts) {
    const ls = opts.ls;
    const nas = opts.nas;                 // { file: {inbox, deleted} | null }
    const uploads = [];
    const w = {
        localStorage: ls, console: { log() {}, info() {}, warn() {} }, document: anyEl, navigator: {}, location: { href: '' },
        setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, addEventListener() {}, BroadcastChannel: undefined,
        _t: k => k, showToast() {}, _storageMode: () => opts.mode, _appUserKey: 'yhpark', googleAccessToken: 'tok',
        getOrCreateTaskInboxFolder: async () => 'folder',
        _findOrMigrateFile: async () => (nas.file ? 'fid' : null),
        fetch: async (url, o) => {
            if (o && (o.method === 'PATCH' || o.method === 'POST')) {
                const parts = String(o.body).split('--inbox_sync_boundary');
                const json = JSON.parse(parts[2].split('\r\n\r\n')[1]);
                nas.file = json; uploads.push(json);
                return { ok: true, json: async () => ({ id: 'fid' }) };
            }
            if (!nas.file) return { ok: false, json: async () => ({}) };
            const snap = JSON.parse(JSON.stringify(nas.file));
            return { ok: true, json: async () => snap };
        }
    };
    w.window = w; w.self = w;
    document = anyEl;
    const c = vm.createContext(w);
    try { vm.runInContext(SRC, c); } catch (e) { /* 파일 뒤쪽 화면 묶기는 무시 — TaskInbox 는 맨 앞에서 정의된다 */ }
    c.updateInboxBadge = () => {};
    return { w: c, TI: c.TaskInbox, uploads };
}
var document;

(async () => {
    const now = new Date().toISOString();
    // ── ①② 옛 사본 옮겨 담기 + 읽기 전엔 안 올림
    {
        const ls = mkLS({ gantt_task_inbox: JSON.stringify([card('A', '대기', '2026-11-30T03'), card('B', '대기', '2026-11-30T02'), card('C', '배치됨', now)]) });
        const nas = { file: { inbox: [card('B', '배치됨', '2026-11-30T02'), card('D', '대기', '2026-11-30T01')], deleted: [] } };
        const { TI, uploads } = boot({ ls, nas, mode: 'nas' });
        t('NAS 모드: 읽기 전 isReady()=false', TI.isReady() === false);
        t('옛 사본이 메모리로 들어옴', TI.load().length === 3);
        const r0 = await TI.syncToDrive();
        t('NAS 를 읽기 전엔 올리지 않음', r0 === 'skipped' && uploads.length === 0);
        await TI.loadFromDrive();
        t('읽은 뒤 isReady()=true', TI.isReady() === true);
        const L = TI.load();
        t('합침: A·B·C·D', ['A', 'B', 'C', 'D'].every(u => L.some(x => x.uid === u)));
        t('다른 곳에서 처리된 B 는 처리 상태를 따름', L.find(x => x.uid === 'B').status === '배치됨');
        t('메모리 본체 — 저장해도 통째 사본은 안 늘어남', JSON.parse(ls.getItem('gantt_task_inbox')).length === 3);
        const jr = JSON.parse(ls.getItem('gantt_task_inbox_unsynced') || '[]');
        t('일지에는 NAS 와 다른 카드만(A·C, D 는 아님)', jr.some(x => x.uid === 'A') && jr.some(x => x.uid === 'C') && !jr.some(x => x.uid === 'D'));
        const r1 = await TI.syncNow();
        t('읽은 뒤엔 올림', r1 === 'ok' && uploads.length === 1 && uploads[0].inbox.length === 4);
        t('올린 뒤 옛 통째 사본 지움', ls.getItem('gantt_task_inbox') === null);
        t('올린 뒤 일지 빔', ls.getItem('gantt_task_inbox_unsynced') === null);
        // ③ 평소 저장
        const L2 = TI.load(); L2.find(x => x.uid === 'A').status = '배치됨'; TI.save(L2, true);
        t('평소 저장: 통째 사본 안 씀', ls.getItem('gantt_task_inbox') === null);
        const jr2 = JSON.parse(ls.getItem('gantt_task_inbox_unsynced') || '[]');
        t('평소 저장: 바뀐 카드 하나만 일지에', jr2.length === 1 && jr2[0].uid === 'A' && jr2[0].status === '배치됨');
        t('load() 는 매번 새 배열(받은 걸 고쳐도 save 전엔 안 바뀜)', (() => { const a = TI.load(); a[0].status = 'X'; return TI.load()[0].status !== 'X'; })());
        // ④ 창이 닫힘(올리기 전) → 다음에 열기
        const { TI: TI2, uploads: up2 } = boot({ ls, nas, mode: 'nas' });
        t('다시 열면 일지의 변경이 메모리에', TI2.load().find(x => x.uid === 'A').status === '배치됨');
        await TI2.loadFromDrive();
        t('NAS 의 옛 상태보다 일지(이 기기 변경)가 이김', TI2.load().find(x => x.uid === 'A').status === '배치됨');
        await TI2.syncNow();
        t('되살린 변경이 NAS 로 올라감', up2.length === 1 && up2[0].inbox.find(x => x.uid === 'A').status === '배치됨');
        t('그 뒤 일지 빔', ls.getItem('gantt_task_inbox_unsynced') === null);
    }
    // ② NAS 에 파일이 아직 없는 첫 사용
    {
        const ls = mkLS({});
        const nas = { file: null };
        const { TI } = boot({ ls, nas, mode: 'nas' });
        await TI.loadFromDrive();
        t('NAS 파일이 없는 첫 사용도 준비됨', TI.isReady() === true);
    }
    // NAS 읽기 실패 → 준비 안 됨, 올리지 않음
    {
        const ls = mkLS({});
        const nas = { file: { inbox: [card('Z', '대기', now)], deleted: [] } };
        const b = boot({ ls, nas, mode: 'nas' });
        b.w.fetch = async () => ({ ok: false, json: async () => ({}) });
        await b.TI.loadFromDrive();
        b.TI.save([card('N', '대기', now)], true);
        const r = await b.TI.syncToDrive();
        t('읽기 실패 시 준비 안 됨 + 안 올림(NAS 의 Z 를 안 덮음)', b.TI.isReady() === false && r === 'skipped' && nas.file.inbox[0].uid === 'Z');
    }
    // ⑤ Drive 모드
    {
        const ls = mkLS({});
        const nas = { file: null };
        const { TI } = boot({ ls, nas, mode: 'drive' });
        t('Drive 모드: isReady()=true', TI.isReady() === true);
        TI.save([card('A', '대기', now)], true);
        t('Drive 모드: 예전처럼 localStorage 에 씀', JSON.parse(ls.getItem('gantt_task_inbox')).length === 1);
        t('Drive 모드: 일지 안 씀', ls.getItem('gantt_task_inbox_unsynced') === null);
    }
    console.log((bad ? '실패 ' : '통과 ') + ok + '/' + (ok + bad));
    process.exit(bad ? 1 : 0);
})();
