// 웹 검색어에서 우리만 아는 이름을 빼는지(js/108 _qaWebSafeQuery) — node tests/web-safe-query.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const w = { localStorage: { getItem: () => 'k' }, console, document: { addEventListener() { } }, addEventListener() { }, setTimeout: () => 0 }; w.window = w;
const src = fs.readFileSync(path.join(__dirname, '../js/108-qa-app-search.js'), 'utf8'); vm.runInContext(src.slice(src.indexOf('// 🌐 웹 검색 도구')), vm.createContext(w));
let bad = 0; const T = (c, m) => { if (!c) { bad++; console.log('❌ ' + m); } };
const P = [{ file_name: 'HWABUN_ZINNIA_10.0.json', customer: 'HWABUN>ZINNIA', assignee: '홍길동' }], q = 'HWABUN ZINNIA 홍길동 connector datasheet';
(async () => {
    // 진짜 앱의 _projectIndexCache.data 는 **배열**이다 — {projects:[…]} 로만 읽어 이름을 하나도 못 빼던 회귀(2026-12-29)
    w._projectIndexCache = { data: P }; T(w._qaWebSafeQuery(q) === 'connector datasheet', '배열 목록: ' + w._qaWebSafeQuery(q));
    w._projectIndexCache = { data: { projects: P } }; T(w._qaWebSafeQuery(q) === 'connector datasheet', '객체 목록');
    w._projectIndexCache = { data: null }; T(w._qaWebSafeQuery(q) === '', '목록이 없으면 내보내지 않는다');
    let sent = 0; w._aiTavilySearch = async () => { sent++; return { ok: true, results: [] }; };
    await w._qaWebSearchTool({ q }); T(sent === 0, '목록이 없으면 밖으로 부르지 않는다');
    w._msLoadProjectIndex = async () => { w._projectIndexCache = { data: P }; }; await w._qaWebSearchTool({ q }); T(sent === 1, '목록을 읽어 오면 찾는다');
    console.log(bad ? bad + '건 실패' : '5/5'); if (bad) process.exit(1);
})();
