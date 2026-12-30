/* 개인 메일 제목은 걸리고 업무 메일은 안 걸리는가 — node tests/private-mail.test.js */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/04a-core-app-globals.js'), 'utf8');
const window = { fetch: null }, localStorage = { v: null, getItem() { return this.v; } };
new Function('window', 'localStorage', src.slice(src.indexOf('window.PRIV_SJ = ')))(window, localStorage); const P = window._isPrivMail;
let ok = 0, bad = 0; const T = (c, n) => { if (c) ok++; else { bad++; console.log('❌ ' + n); } };
['올해 인사평가 안내', '급여 명세서', '성과급 지급 안내', '법인 카드 사용 내역', '연봉 계약'].forEach(s => T(P(s), s));
['화분 신뢰성 시험 결과', '씨앗 샘플 평가 요청', '흙 납기 회신', '카드 리더 시험', ''].forEach(s => T(!P(s), s));
localStorage.v = '1'; T(!P('급여 명세서'), '끄기');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
