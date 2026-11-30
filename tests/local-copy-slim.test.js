// 🧹 브라우저 저장 공간에서 NAS 원본의 사본 빼기(2026-11-30) — 진짜 소스를 돌린다, 가짜는 바깥 경계(localStorage·DOM·NAS)뿐.
//    ① js/25 AI 학습 기록: 지금 프로젝트는 그대로, 다른 프로젝트는 최근 N건·최근 M개만
//    ② js/55 Project list: NAS 모드면 이 PC 사본을 안 쓰고(옛 키도 지움), NAS 를 못 읽은 채 빈 목록이 NAS 를 덮지 않는다
//    node tests/local-copy-slim.test.js
const fs = require('fs'), vm = require('vm');
let ok = 0, bad = 0;
const t = (n, c) => { if (c) ok++; else { bad++; console.log('✗', n); } };
function mkLS(init) {
    const m = new Map(Object.entries(init || {}));
    return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k),
             key: i => [...m.keys()][i] || null, get length() { return m.size; }, _m: m };
}
const anyEl = new Proxy(function () {}, { get: (o, k) => k === Symbol.toPrimitive ? () => '' : anyEl, apply: () => anyEl, set: () => true });
function ctx(ls, extra) {
    const w = Object.assign({ localStorage: ls, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, console: { log() {}, info() {}, warn() {} },
        document: anyEl, navigator: {}, location: { href: '' }, addEventListener() {}, _t: (k) => k }, extra || {});
    w.window = w; w.self = w;
    Object.keys(ls).forEach(() => {});
    return vm.createContext(w);
}
// ── ① AI 학습 기록
{
    const store = {};
    const ent = (p, i) => ({ id: p + i, ts: '2026-11-' + String(10 + (i % 15)).padStart(2, '0') + 'T00:00:' + String(i % 60).padStart(2, '0') + 'Z', taskName: 'x'.repeat(200) });
    for (let p = 0; p < 25; p++) { store['P' + p] = []; for (let i = 0; i < 200; i++) store['P' + p].push(ent('P' + p, 199 - i)); store['P' + p][0].ts = '2026-11-' + String(1 + p).padStart(2, '0') + 'T23:00:00Z'; }
    const ls = mkLS({ gantt_ai_learning_v1: JSON.stringify(store) });
    const c = ctx(ls, { currentDriveFileId: 'P3' });
    vm.runInContext(fs.readFileSync(__dirname + '/../js/25-ai-learning.js', 'utf8'), c);
    const out = c._alSlimStore(store);
    t('지금 프로젝트(P3)는 200건 그대로', out.P3 && out.P3.length === 200);
    t('다른 프로젝트는 40건', out.P24 && out.P24.length === 40);
    t('프로젝트 수는 최근 15개(+지금 것)', Object.keys(out).length <= 16);
    t('가장 오래된 프로젝트(P0)는 빠짐', !out.P0);
    t('남긴 것은 최신 건', out.P24[0].ts === store.P24[0].ts);
    // 진짜 쓰기 입구(_writeLearningEntry)를 지나면 저장도 줄어든다
    c._writeLearningEntry('P3', { type: 'misroute', taskName: 'n' });
    const saved = JSON.parse(ls.getItem('gantt_ai_learning_v1'));
    t('쓰기 뒤 저장본 크기 줄어듦', JSON.stringify(saved).length < JSON.stringify(store).length / 3);
    t('쓰기 뒤 지금 프로젝트 새 건 맨 앞', saved.P3[0].taskName === 'n' && saved.P3.length === 200);
}
// ── ② Project list
{
    const src = fs.readFileSync(__dirname + '/../js/55-project-list.js', 'utf8');
    const run = (mode, nasRows) => {
        const ls = mkLS({ gantt_project_list_개발3팀: JSON.stringify({ rows: [{ ktkPn: 'a' }], history: [] }), gantt_project_list_shared: '{"rows":[]}', other: '1' });
        const puts = [];
        const c = ctx(ls, { _storageMode: () => mode, showToast() {},
            _dsFileOf: async () => ({ text: async () => JSON.stringify({ rows: nasRows, history: [], savedAt: 'S1' }) }),
            _dsPut: async (folder, file) => { puts.push(file); }, File: function (parts, name) { this.name = name; this.body = parts.join(''); } });
        try { vm.runInContext(src, c); } catch (e) { /* DOM 묶는 끝부분은 무시 — 쓰는 함수는 그 전에 정의된다 */ }
        return { c, ls, puts };
    };
    const A = run('nas', []);
    t('NAS 모드: load() 는 사본을 안 읽음', A.c.ProjectList.load().rows.length === 0);
    A.c.ProjectList.save({ rows: [{ ktkPn: 'b' }], history: [] }, true);
    t('NAS 모드: save() 가 사본 키를 지움(옛 팀 키 포함)', ![...A.ls._m.keys()].some(k => k.indexOf('gantt_project_list_') === 0));
    t('NAS 모드: 다른 키는 그대로', A.ls.getItem('other') === '1');
    const B = run('drive', []);
    t('Drive 모드: 예전처럼 사본을 읽음', B.c.ProjectList.load().rows.length === 1);
    B.c.ProjectList.save({ rows: [{ ktkPn: 'b' }, { ktkPn: 'c' }], history: [] }, true);
    t('Drive 모드: 예전처럼 사본에 씀', JSON.parse(B.ls.getItem('gantt_project_list_개발3팀')).rows.length === 2);
    // 빈-덮어쓰기 가드: NAS 에 166행, 이 화면은 1행(못 읽은 채 편집)
    const nas166 = Array.from({ length: 166 }, (_, i) => ({ ktkPn: 'p' + i }));
    const G = run('nas', nas166);
    (async () => {
        G.c._plNasSavedAtMine = null; G.c.plRender = () => {};
        if (typeof G.c.plSaveToNasJson !== 'function') { t('plSaveToNasJson 정의됨', false); }
        else {
            const r = await G.c.plSaveToNasJson({ rows: [{ ktkPn: 'new' }], history: [] });
            t('NAS 를 못 읽은 채 1행 → 166행 덮어쓰기 거부', r === false && G.puts.length === 0);
            t('대신 NAS 목록을 들임', G.c._plData && G.c._plData.rows.length === 166);
            const r2 = await G.c.plSaveToNasJson({ rows: nas166.concat([{ ktkPn: 'new' }]), history: [] });
            t('정상 편집(167행)은 저장됨', r2 === true && G.puts.length === 1);
        }
        console.log((bad ? '실패 ' : '통과 ') + ok + '/' + (ok + bad));
        process.exit(bad ? 1 : 0);
    })();
}
