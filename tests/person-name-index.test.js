// ⚡ [2026-12-02] _msIsKnownPersonName(js/04c) 색인판이 옛 선형 훑기와 **같은 답**을 내는지 — node tests/person-name-index.test.js
//    진짜 04c 소스에서 그 구간을 잘라 돌린다(사본을 두지 않는다). 옛 판은 아래에 그대로 적어 둔 것(2026-11-30 판).
//    합성 주소록(실제 사람 이름은 저장소에 넣지 않는다) + 무작위 낱말. 돌연변이: 색인에 낱말 쪼개기를 빼면 실패해야 한다.
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '04c-core-app-mail-pipeline.js'), 'utf8');
const a = src.indexOf('const _msPersonIdx');
const b = src.indexOf('// 현재 열려 있는 프로젝트의 인덱스 항목 생성');
if (a < 0 || b < 0 || b < a) { console.error('04c 에서 구간을 못 찾음'); process.exit(1); }
const slice = src.slice(a, b);

function makeEnv(book) {
    const store = { gantt_address_book_shared: JSON.stringify(book) };
    const window = { AddressBook: { KEY: 'gantt_address_book_shared', load() { return JSON.parse(store[this.KEY] || '[]'); } } };
    const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
    new Function('window', 'localStorage', slice)(window, localStorage);
    return { window, localStorage, store };
}
const oldF = function (token, book, window) {
    const t = String(token || '').trim().toLowerCase();
    if (!t) return false;
    if (!Array.isArray(book)) book = window.AddressBook.load();
    for (let i = 0; i < book.length; i++) {
        const p = book[i];
        for (const n of [p.name, p.nameEn]) {
            const full = String(n || '').trim().toLowerCase();
            if (!full) continue;
            if (full === t) return true;
            if (full.split(/[\s,]+/).filter(Boolean).indexOf(t) !== -1) return true;
        }
    }
    return false;
};

let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const sy = ['가', '나', '다', '라', '마', '박', '김', '이', '훈', '용', '희', '철'];
const en = ['Jun', 'Alex', 'Mary', 'Ann', 'Jo'];
const sur = ['Kim', 'Lee', 'Park', 'Smith'];
const solo = ['Zed', 'Quinn'];
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const book = [];
for (let i = 0; i < 300; i++) {
    book.push({
        name: rnd() < 0.05 ? '' : pick(sy) + pick(sy) + (rnd() < 0.5 ? pick(sy) : ''),
        // 한 낱말 영문 이름은 따로 모아 둔 이름(solo)만 — 그래야 '이름 일부(낱말)로 맞는' 경우가 따로 시험된다
        nameEn: rnd() < 0.3 ? undefined : (rnd() < 0.15 ? pick(solo) : pick(en) + (rnd() < 0.5 ? ' ' : ', ') + pick(sur) + (rnd() < 0.1 ? '  ' : ''))
    });
}
const toks = ['', '  ', 'Jun Kim', 'kim,', ' KIM ', 'jun', 'jo', 'J', '가나', '가나다라'];
for (let i = 0; i < 3000; i++) {
    const r = rnd();
    toks.push(r < 0.3 ? pick(sy) + pick(sy) + (rnd() < 0.5 ? pick(sy) : '') : r < 0.5 ? pick(en) : r < 0.6 ? pick(sur) : r < 0.65 ? pick(solo) : r < 0.8 ? (pick(en) + ' ' + pick(sur)).toUpperCase() : pick(en).slice(0, 2));
}

let fail = 0, n = 0, trues = 0;
const env = makeEnv(book);
const bookArr = env.window.AddressBook.load();
for (const t of toks) {
    n++;
    const o = oldF(t, bookArr, env.window);
    if (o) trues++;
    const w1 = env.window._msIsKnownPersonName(t, bookArr);
    const w2 = env.window._msIsKnownPersonName(t);
    if (o !== w1 || o !== w2) { fail++; if (fail < 5) console.log('다름:', JSON.stringify(t), o, w1, w2); }
}
// 주소록이 바뀌면(문자열이 바뀌면) 새 색인을 써야 한다
env.store.gantt_address_book_shared = JSON.stringify([{ name: '새사람' }]);
const after1 = env.window._msIsKnownPersonName('새사람');
const after2 = env.window._msIsKnownPersonName(book.find(p => p.name).name);
// 같은 배열에 사람을 더하면(길이가 바뀌면) 다시 만든다
bookArr.push({ name: '덧붙임' });
const after3 = env.window._msIsKnownPersonName('덧붙임', bookArr);

const checks = [
    ['옛 판과 같은 답(' + n + '개 낱말, 참 ' + trues + '개)', fail === 0 && trues > 50 && trues < n - 50],
    ['이름 일부(낱말)로만 맞는 경우가 실제로 있다(허공 검사 방지)', toks.some(t => oldF(t, bookArr, env.window) && !bookArr.some(p => [p.name, p.nameEn].some(x => String(x || '').trim().toLowerCase() === String(t).trim().toLowerCase())))],
    ['주소록 원문이 바뀌면 새 사람을 안다', after1 === true],
    ['주소록 원문이 바뀌면 옛 사람은 모른다', after2 === false],
    ['넘긴 배열에 사람이 늘면 다시 만든다', after3 === true],
];
let bad = 0;
checks.forEach(([name, ok]) => { console.log((ok ? '✅ ' : '❌ ') + name); if (!ok) bad++; });
console.log((checks.length - bad) + '/' + checks.length);
process.exit(bad ? 1 : 0);
