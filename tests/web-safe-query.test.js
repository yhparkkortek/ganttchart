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
    w.tabData = { addressBook: [{ name: '나래봄', dept: '가팀' }, { name: 'Dalgu Hwadanov', nameEn: '', dept: '' }] }; w._projectIndexCache = { data: [{ file_name: 'GNP_SEEDY.json', customer: 'GNP>SEEDY', keywords: ['ASY, MONITOR, POTTERY, QX-1'] }] };
    w.globalData = [{ _mailRaw: { sender: '"Mulmang, Chorok" <c.m@seed.com>' } }];
    const L9 = [['Chorok Mulmang datasheet', 'datasheet'], ['1234567-ABC1 REV A 커넥터 규격', '커넥터 규격'], ['KTZ123XYZ01 인증', '인증'], ['Green and Pots 규격', '규격'], ['Green&Pots 규격', '규격'], ['나래봄이 말한 IEC 62368 개정', '말한 IEC 62368 개정'], ['가람 책임 IEC 62368', 'IEC 62368'], ['Hwadanov datasheet', 'datasheet'], ['Pottery QX-1 monitor 규격', 'monitor 규격'], ['AB123QHX-N41 datasheet', 'AB123QHX-N41 datasheet'], ['오늘 서울 날씨', '오늘 서울 날씨'], ['12345WR-06L connector', '12345WR-06L connector']];
    L9.forEach(x => { const g = w._qaWebSafeQuery(x[0]).replace(/^이 /, ''); T(g === x[1], x[0] + ' → ' + g); });
    w._qaSourcesFor = async () => ({ srcs: [{ gd: [{ _mailRaw: { sender: 'Dolmen Gireum <d@seed.com>' } }] }] }); await w._qaExtLoad9(); T(w._qaWebSafeQuery('Gireum datasheet') === 'datasheet', '다른 프로젝트 메일의 사람');
    w._projectIndexCache = { data: null }; T(w._qaWebSafeQuery(q) === '', '목록이 없으면 내보내지 않는다');
    let sent = 0; w._aiTavilySearch = async () => { sent++; return { ok: true, results: [] }; };
    await w._qaWebSearchTool({ q }); T(sent === 0, '목록이 없으면 밖으로 부르지 않는다');
    w._msLoadProjectIndex = async () => { w._projectIndexCache = { data: P }; }; await w._qaWebSearchTool({ q }); T(sent === 1, '목록을 읽어 오면 찾는다');
    console.log(bad ? bad + '건 실패' : '18/18'); if (bad) process.exit(1);
})();
