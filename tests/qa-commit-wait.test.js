// 📥 "받아야 할 것" 에 부탁 없는 메일·이미 답 온 것이 섞이지 않는지 — node tests/qa-commit-wait.test.js. 진짜 js/99 의 판정, 메일은 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const s = fs.readFileSync(path.join(__dirname, '..', 'js', '99-qa-gantt-dates.js'), 'utf8'), w = {}; w.window = w; vm.createContext(w); w._qaMailOwn = b => String(b || '').trim();
const i = s.indexOf('window.MAIL_REAL_ASK = '); vm.runInContext(s.slice(i, s.indexOf('window._qaCommitmentsTool = ', i)), w);
const A = w._qaMailAsks9;
T(!A('Hello. The seeds went out this week, please refer to the attached list.'), '물건을 보냈다는 안내는 부탁이 아니다');
T(!A('Thank you.') && !A('Adding Omar here.') && !A('첨부 파일 참조 부탁드립니다. 감사합니다.'), '감사·사람 추가·첨부 안내도 아니다');
T(A('We will take the red pots. May I ask for the size too?') && A('Please approve the garden plan.') && A('Please find the attached sketch. Could you confirm the colour?') && A('화분 크기를 알려 주시기 바랍니다.'), '진짜 부탁은 남는다');
T(A(''), '새로 쓴 글을 못 가리면 빼지 않는다');
console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
