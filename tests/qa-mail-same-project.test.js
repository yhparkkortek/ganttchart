// "그거 관련 메일" 은 앞 답의 프로젝트에서만(js/40 _qaMailContext) — node tests/qa-mail-same-project.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../js/40-qa-tool-router.js'), 'utf8'), a = src.indexOf('    window._qaMailContext = async function'), b = src.indexOf('\n    };', a) + 7;
const row = Object.assign(['흙 문의', '[핵심내용] 흙'], { _level: 4, _mailRaw: { subject: '흙 문의', sender: 'x@example.com', date: '2026-12-20 10:00', body2000: '흙' } });
const w = { globalData: [[], row], colIdx: {}, _ganttRowIsMail: () => true, _projectIndexCache: { data: [{ file_name: 'HWABUN_ZINNIA_10.0.json', customer: 'HWABUN>ZINNIA' }, { file_name: 'HWABUN_MARIGOLD_20.0.json', customer: 'HWABUN>MARIGOLD' }] }, console };
w.window = w; w._qaSourcesFor = async () => ({ srcs: [{ open: true, file: 'HWABUN_ZINNIA_10.0', label: 'HWABUN>ZINNIA · HWABUN_ZINNIA_10.0', gd: w.globalData, ci: { content: 1 }, meta: {} }] });
vm.createContext(w); vm.runInContext('var cell=function(x){return String(x||"")},ymd=function(){return ""},rowName=function(r){return r[0]};' + src.slice(a, b), w);
let bad = 0; const run = async x => { w._qaPrevTalk9 = x ? { at: Date.now(), x } : null; try { return String((await w._qaMailContext({ q: '흙' })).summary); } catch (e) { return 'ERR ' + e.message; } };
const T = (c, m) => { if (!c) { bad++; console.log('❌ ' + m); } }, no = /메일을 찾지 못했다/;
(async () => {
    T(!no.test(await run('')), '앞 답이 없으면 찾는다'); T(!no.test(await run('- HWABUN>ZINNIA · 흙')), '같은 프로젝트면 찾는다');
    T(no.test(await run('- HWABUN>MARIGOLD · 흙')), '다른 프로젝트면 안 보여 준다'); T(!no.test(await run('흙 이야기입니다')), '프로젝트 이름이 없으면 그대로');
    console.log(bad ? bad + '건 실패' : '4/4'); if (bad) process.exit(1);
})();
