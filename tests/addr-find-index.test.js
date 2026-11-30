// ⚡ js/22b _addrFindByName — 이름 색인판이 옛 판(이름마다 주소록 전체를 find)과 **같은 사람**을 돌려주는지, 2026-11-30.
//    진짜 22b 소스에서 직함 떼기·이름 찾기를 잘라 돌린다. 가짜는 window·tabData 경계뿐.
//    node tests/addr-find-index.test.js
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../js/22b-summary-mctable-core1.js', 'utf8');
const a = src.indexOf('const ADDR_KO_TITLE_WORDS');
const b = src.indexOf('// 🔔 [2026-11-25] 자동 발송 수신자 해석', a);
if (a < 0 || b < 0) throw new Error('22b 에서 함수를 못 찾았다');
global.window = global;
eval(src.slice(a, b));
const oldFind = function (name) {
    if (!name) return null;
    const addressBook = (window.tabData || {}).addressBook || [];
    const tryExact = function (n) {
        if (!n) return null;
        let found = addressBook.find(p => p.name && p.name.trim() === n);
        if (!found) found = addressBook.find(p => p.nameEn && p.nameEn.trim().toLowerCase() === n.toLowerCase());
        return found || null;
    };
    const trimmed = String(name).trim();
    let found = tryExact(trimmed);
    if (found) return found;
    const stripped = window._addrStripTitleSuffix(trimmed);
    if (stripped && stripped !== trimmed) found = tryExact(stripped);
    return found || null;
};
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 6) console.log('❌', m); } };
const KO = ['박용훈', '김시윤', '임희철', '윤재권', '장영일', ' 박용훈 '], EN = ['Tom Adams', 'tom adams', 'Ada', 'Drew Kim', ' Lee '];
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const SUF = ['', ' 팀장님', '님', ' 책임', ' Mr.', '팀장 ', ' 매니저', ' 씨'];
for (let t = 0; t < 4000; t++) {
    const book = [];
    const n = Math.floor(Math.random() * 8);
    for (let i = 0; i < n; i++) book.push({ id: i, name: Math.random() < 0.85 ? pick(KO) : '', nameEn: Math.random() < 0.6 ? pick(EN) : '' });
    window.tabData = { addressBook: book };
    for (let q = 0; q < 6; q++) {
        const base = Math.random() < 0.6 ? pick(KO).trim() : pick(EN).trim();
        const s = pick(SUF);
        const qn = s === '팀장 ' ? s + base : base + s;
        ok(window._addrFindByName(qn) === oldFind(qn), '다름: ' + JSON.stringify({ qn, book }));
    }
}
// 주소록을 고치면(같은 동기 덩어리가 아니면) 바로 새 내용을 본다
(async function () {
    window.tabData = { addressBook: [{ name: '갑' }] };
    ok(!!window._addrFindByName('갑'), '처음 찾기');
    await Promise.resolve();
    window.tabData.addressBook[0].name = '을';
    ok(window._addrFindByName('을') && !window._addrFindByName('갑'), '고친 뒤(다음 마이크로태스크) 새 이름이 보인다');
    // 같은 배열에 사람을 더해도(길이 변화) 바로 보인다
    window.tabData.addressBook.push({ name: '병' });
    ok(!!window._addrFindByName('병'), '같은 덩어리 안에서 더한 사람도 보인다');
    // 크기: 400명 주소록에서 2만 번
    const big = []; for (let i = 0; i < 400; i++) big.push({ name: '사람' + i, nameEn: 'Person ' + i });
    window.tabData = { addressBook: big };
    let t0 = Date.now(); for (let i = 0; i < 20000; i++) window._addrFindByName('사람' + (i % 500) + ' 책임'); const newMs = Date.now() - t0;
    t0 = Date.now(); for (let i = 0; i < 20000; i++) oldFind('사람' + (i % 500) + ' 책임'); const oldMs = Date.now() - t0;
    console.log('400명·2만 번: 옛 ' + oldMs + 'ms → 새 ' + newMs + 'ms');
    console.log(pass + '/' + (pass + fail));
    process.exit(fail ? 1 : 0);
})();
