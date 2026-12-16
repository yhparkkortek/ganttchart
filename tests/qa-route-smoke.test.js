// 🧯 문답 '바로 답하기' 규칙(js/109) 배포 전 점검 — 규칙 하나가 오류를 내면 route() 가 통째로 빈 값을 돌려줘
//    모든 질문이 AI 로 넘어간다(2026-12-17, 2026-12-16 두 번 실제로 났다). 문법 검사로는 안 잡힌다.
//    사용: node tests/qa-route-smoke.test.js [질문목록.txt]
const fs = require('fs'), path = require('path'), vm = require('vm');
const noop = function () {}, el = new Proxy(noop, { get: function (t, k) { return k === Symbol.toPrimitive ? function () { return ''; } : k === 'style' ? {} : el; }, apply: function () { return null; } });
const store = {}, w = { addEventListener: noop, removeEventListener: noop, setTimeout: noop, setInterval: noop, clearTimeout: noop, clearInterval: noop, requestAnimationFrame: noop,
    console: { log: noop, warn: noop, info: noop, error: noop }, localStorage: { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); }, removeItem: noop },
    document: { addEventListener: noop, getElementById: function () { return null; }, querySelector: function () { return null; }, querySelectorAll: function () { return []; }, createElement: function () { return el; }, body: el, head: el, documentElement: el },
    location: { search: '', href: '' }, navigator: { userAgent: '' }, fetch: function () { return Promise.reject(new Error('no net')); }, _t: function (k) { return k; }, _ganttQaHistory: [], sendGanttQaMessage: noop,
    _projectIndexCache: { data: { projects: [{ file_name: 'LNW_STELLAR32_32.0.json', customer: 'LNW' }, { file_name: 'ZITRO_ICONIC 27+49.json', customer: 'ZITRO' }] } } };
w.window = w; w.globalThis = w; w.self = w;
vm.createContext(w);
vm.runInContext(fs.readFileSync(process.env.QA109 || path.join(__dirname, '..', 'js', '109-qa-followup.js'), 'utf8'), w, { filename: 'js/109' });
const Q = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8').split('\n').map(function (x) { return x.trim(); }).filter(Boolean)
    : ['STELLAR 샘플 나갔나', 'ICONIC 다음 단계 언제야', '오늘 뭐부터 하지', '이번 주 마감 업무', 'TPR이 뭐야', 'ICONIC 왜 이렇게 이슈가 많아', '123456 재고', '내가 올린 결재 중에 안 끝난 거', '그거 누가 풀어야 해', '안녕', 'STELLAR 최근 JIRA 이슈 3개만', '통관 걸린 거 있어?'];
let bad = 0, hit = 0; const T0 = Date.now();
Q.forEach(function (q) { w._qaRouteErr = 0; let r = null; try { r = w._qaFollowupResolve(q); } catch (e) { bad++; if (bad < 6) console.log('❌', q, '—', e.message); return; } if (w._qaRouteErr) { bad++; if (bad < 6) console.log('❌', q, '—', w._qaRouteErrMsg); } if (r && r.direct) { hit++; if (typeof w[r.direct] !== 'function') { bad++; console.log('❌', q, '— 없는 함수', r.direct); } } });
console.log((bad ? '실패 ' + bad : '통과') + ' · 질문 ' + Q.length + ' · 바로 답함 ' + hit + ' · ' + (Date.now() - T0) + 'ms');
process.exit(bad || !hit ? 1 : 0);
