// ↔ "요청한 분께 답장" 이 우리가 부탁한 업체로 가지 않는지 — node tests/qa-mail-direction.test.js. 진짜 js/40, 자료는 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const el = { style: {}, addEventListener() {}, appendChild() {}, querySelectorAll: () => [] }, w = { console: { log() {}, warn() {}, info() {}, error() {} }, setTimeout: () => 0, setInterval: () => 0, addEventListener() {}, _t: k => k, _currentLang: 'ko',
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => el, head: el, body: el } };
w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '40-qa-tool-router.js'), 'utf8'), w);
const M = (s, from, to, d) => Object.assign([s, '[출처] x'], { _level: 1, _origT1: s, _calcStartTs: Date.parse(d), _mailRaw: { subject: s, sender: from, to, date: d, body2000: '본문' } });
const vend = [M('부품 샘플 요청드립니다', 'pm@kortek.co.kr', 'sales@vendor.example', '2026-12-01'), M('RE: 부품 샘플 요청드립니다', 'sales@vendor.example', 'pm@kortek.co.kr', '2026-12-05')];
const cust = [M('데모 샘플 요청', 'buyer@client.example', 'pm@kortek.co.kr', '2026-12-02')];
w._ganttRowIsMail = () => true; w._ganttQaHistory = [];
const ask = async (rows, q, said) => { w.globalData = [['업무', '상세내용']].concat(rows); w.colIdx = { wbs: 0, content: 1, status: -1 }; w._ganttQaHistory = [{ role: 'user', text: said || q }]; return (await w._qaMailContext({ q })).summary; };
(async () => {
    let r = await ask(vend.concat(cust), '샘플 요청', '샘플 요청한 분께 답장 써줘'); T(r.indexOf('buyer@client.example') >= 0 && r.indexOf('buyer@client.example') < (r.indexOf('■', r.indexOf('■') + 1) + 1 || 1e9), '요청한 분은 우리에게 부탁한 쪽이 먼저');
    r = await ask(vend, '샘플 요청', '샘플 요청한 분께 답장 써줘'); T(/우리가 밖에 부탁한 것/.test(r) && /초안을 만들지 말고/.test(r), '우리가 부탁한 것뿐이면 초안 대신 물어봄');
    r = await ask(vend, '부품 샘플', '부품 샘플 메일에 답장 써줘'); T(/■/.test(r) && /방향: 우리가 이 회사에 부탁한 일/.test(r), '그냥 답장이면 고르되 방향을 적어 줌');
    r = await ask(cust, '데모 샘플', '데모 샘플 메일에 답장 써줘'); T(/■/.test(r) && !/방향: 우리가/.test(r), '밖에서 온 요청엔 그 말이 없음');
    console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
})();
