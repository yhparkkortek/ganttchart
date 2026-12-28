// ✉️ 답장 초안의 대상 메일을 코드가 고르는지 — node tests/qa-reply-target.test.js. 진짜 js/109 의 함수, 메일은 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '109-qa-followup.js'), 'utf8'), i = src.indexOf('window._qaReplyPick9 = '), w = {}; w.window = w; vm.createContext(w); vm.runInContext(src.slice(i, src.indexOf('\n    };', i) + 7), w);
const L = [{ t: 1, se: 'Ann <ann@client.example>', tx: 'Could you send the tracking number?' }, { t: 2, se: 'Bob <bob@client.example>', tx: 'Thanks.' }, { t: 3, se: 'Kim <kim@kortek.co.kr>', tx: '내부 확인 부탁드립니다' }, { t: 4, se: 'Me <me@kortek.co.kr>', tx: '공유합니다' }];
const P = (x, who) => (w._qaReplyPick9(x, who, o => /me@/.test(o.se)) || {}).t;
T(P(L) === 1, '같은 제목이 여러 통이면 밖에서 온 마지막 물음'); T(P(L, 'Kim') === 3, '이름을 댔으면 그 사람의 메일'); T(P(L.slice(1)) === 2, '물음이 없으면 밖에서 온 마지막');
T(P(L.slice(2)) === 3, '사내 메일뿐이면 내가 안 보낸 마지막'); T(P([]) === undefined, '없으면 없음');
console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
