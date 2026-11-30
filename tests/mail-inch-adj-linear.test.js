// ⚡ js/74 adjMatcher(선형) ↔ 옛 reAdj 정규식 대조 — 일치 목록(m[0]·m[1]·m[2]·index)이 한 글자도 같아야 한다.
//    진짜 소스를 `// <adjMatcher>` ~ `// </adjMatcher>` 구간에서 잘라 돌린다(사본을 두지 않는다).
//    돌리기: node tests/mail-inch-adj-linear.test.js
'use strict';
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '74-mail-routing.js'), 'utf8');
const a = src.indexOf('// <adjMatcher>'), b = src.indexOf('// </adjMatcher>');
if (a < 0 || b < 0) { console.error('❌ 표식을 못 찾았다'); process.exit(1); }
const adjMatcher = new Function(src.slice(a, b) + '\nreturn adjMatcher;')();

// 옛 정규식 — js/74 에서 2026-11-30 전까지 쓰던 문자열 그대로(문자열 안 '\s' '\.' 버릇까지)
function oldMatches(raw, ivEsc) {
    const re = new RegExp('([A-Za-z][A-Za-z0-9]*)?[^A-Za-z0-9.]{0,2}' + ivEsc + '\s*(?:["”″]|인치|inch)?[^A-Za-z0-9가-힣]{0,2}([A-Za-z][A-Za-z0-9]*)?', 'gi');
    const out = []; let m;
    while ((m = re.exec(raw))) { out.push([m.index, m[0], m[1], m[2]]); if (re.lastIndex === m.index) re.lastIndex++; }
    return out;
}
function newMatches(raw, ivEsc) {
    const it = adjMatcher(raw, ivEsc), out = []; let m;
    while ((m = it.exec())) out.push([m.index, m[0], m[1], m[2]]);
    return out;
}
function ivEscOf(iv) { return iv.replace('.', '\.') + (iv.indexOf('.') === -1 ? '(?:\.0)?' : ''); } // js/74 와 같은 식

let pass = 0, fail = 0;
function check(raw, iv, label) {
    const e = ivEscOf(iv), o = JSON.stringify(oldMatches(raw, e)), n = JSON.stringify(newMatches(raw, e));
    if (o === n) { pass++; return true; }
    fail++;
    if (fail <= 5) console.log('❌', label || '', JSON.stringify(raw).slice(0, 120), iv, '\n  옛:', o.slice(0, 300), '\n  새:', n.slice(0, 300));
    return false;
}

// 1) 손으로 고른 경우들 — 낱말 앞뒤, 구분자 0~3개, 점, 숫자 덩어리, 같은 시작 여러 크기, 소수 인치
const iv = ['27', '32', '3', '23.8', '4.3', '55'];
const hand = [
    'LNW 27" 패널', 'K27 LCD', 'SSBT 27” SSBT', 'A2727', '12AB27', '1227B27', 'A 27B27', 'A  27 inch', 'A   27"',
    'x.27"', '27', '', '...27...', 'AB12CD27', 'V4.3 ALT-4.3 4.3" LCD', '23.8인치 23x8 2308', '3" 3인치 GABKJ-3',
    'INX 31.5" 32"', 'zz55inch55', '5527" 2727 272727', 'obsidian 27.0" uhd', '27s27 s', 'K27K27K27', '가27나 27인치',
    'a-27-b', 'a- 27 -b', '27” panel', 'model:27″', 'AB\n27\nCD'
];
hand.forEach(r => iv.forEach(v => check(r, v, '손')));

// 2) 무작위 — 글자·숫자·구분자·점·따옴표·한글·단위를 섞는다(옛 정규식이 빨리 끝나는 길이로)
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pieces = ['2', '7', '3', '5', '.', '0', '8', '4', 'A', 'b', 'K', 'z', ' ', '  ', '-', '"', '”', '″', '인치', 'inch', '가', '\n', '_', '(', ')', '27', '32', '23.8', '4.3', 'LCD', 'K27'];
for (let t = 0; t < 30000; t++) {
    let s = ''; const L = 1 + Math.floor(rnd() * 25);
    for (let k = 0; k < L; k++) s += pieces[Math.floor(rnd() * pieces.length)];
    check(s, iv[Math.floor(rnd() * iv.length)], '무작위');
}

// 3) 속도 — 옛 정규식이 9.8초 걸리던 4만 자 영숫자 덩어리
const b64 = n => Array.from({ length: n }, (_, i) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0189'[(i * 7919) % 56]).join('');
const big = '안녕하세요 27" 패널 ' + b64(40000) + ' 27" LCD ' + b64(60000);
let t0 = Date.now(); const nb = newMatches(big, ivEscOf('27')); const ms = Date.now() - t0;
const fast = ms < 300;
console.log((fast ? '✅' : '❌') + ` 10만 자 영숫자 덩어리: ${ms}ms (옛 정규식은 4만 자에 9.8초), 일치 ${nb.length}건`);
if (fast) pass++; else fail++;
// 작은 덩어리로 같은지도 — 옛 정규식이 감당하는 크기
check('안녕하세요 27" 패널 ' + b64(3000) + ' 27" LCD ' + b64(2000) + 'K27', '27', '긴 덩어리');

console.log(`\n${fail ? '❌' : '✅'} ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
