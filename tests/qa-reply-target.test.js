// ✉️ 답장 초안의 대상 메일을 코드가 고르는지 — node tests/qa-reply-target.test.js. 진짜 js/109 의 함수, 메일은 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '109-qa-followup.js'), 'utf8'), i = src.indexOf('window._qaReplyPick9 = '), w = {}; w.window = w; vm.createContext(w); vm.runInContext(src.slice(i, src.indexOf('\n    };', i) + 7), w);
const L = [{ t: 1, se: 'Ann <ann@client.example>', tx: 'Could you send the tracking number?' }, { t: 2, se: 'Bob <bob@client.example>', tx: 'Thanks.' }, { t: 3, se: 'Kim <kim@kortek.co.kr>', tx: '내부 확인 부탁드립니다' }, { t: 4, se: 'Me <me@kortek.co.kr>', tx: '공유합니다' }];
const P = (x, who) => (w._qaReplyPick9(x, who, o => /me@/.test(o.se)) || {}).t;
T(P(L) === 1, '같은 제목이 여러 통이면 밖에서 온 마지막 물음'); T(P(L, 'Kim') === 3, '이름을 댔으면 그 사람의 메일'); T(P(L.slice(1)) === 2, '물음이 없으면 밖에서 온 마지막');
T(P(L.slice(2)) === 3, '사내 메일뿐이면 내가 안 보낸 마지막'); T(P([]) === undefined, '없으면 없음');
const cut = (f, a, z) => { const t = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), k = t.indexOf(a); vm.runInContext(t.slice(k, t.indexOf(z, k) + z.length), w); };
cut('41-qa-write-tools.js', 'window._qaCleanMail9 = ', '\n    };'); cut('142-qa-claude-agent.js', 'window._qaSentOnly9 = ', '\n'); cut('142-qa-claude-agent.js', 'window.QA_MAIL_CLAIMS = ', ']];'); cut('142-qa-claude-agent.js', 'window._qaSentClaim9 = ', '\n    };');
const c = w._qaCleanMail9('본문입니다. [동료 메일 중단 부분 확인 후 기재]\n날짜: [실제 결과 확인]\n\n홍길동 드림\n개발팀\nboss1 / me@corp.example\n12/3 메일 참조', '홍길동');
T(/본문입니다\. \[ \]/.test(c) && /\[실제 결과 확인\]/.test(c) && /\nme@corp\.example$/.test(c) && !/boss1|참조/.test(c), '서명과 대괄호의 메모를 뺀다');
w._qaDraftEv9 = { at: Date.now(), t: '일정을 검토 중입니다' }; w._qaReplyMeta9 = { at: Date.now(), notTo: true, cc: true, to: '김아무개' };
const z = w._qaSentClaim9('요청을 철회합니다. 검토 중입니다.');
T(/철회합니다/.test(z) && !/"검토 중/.test(z) && /받는 사람은 김아무개/.test(z) && /참조로 받으신/.test(z), '근거 없는 말과 받는 사람 관계를 초안 밖에 알린다');
T(w._qaSentClaim9('감사합니다.') === '', '알릴 것이 없으면 아무 말도 안 붙임');
console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
