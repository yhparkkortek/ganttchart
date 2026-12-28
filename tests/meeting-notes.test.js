// 주간 회의 노트 비교(js/150)의 순수 함수. 이름·제품은 지어낸 것. node tests/meeting-notes.test.js
const M = require('../js/150-meeting-notes.js'); let ok = 0, bad = 0; const T = (c, m) => { if (c) ok++; else { bad++; console.log('❌ ' + m); } };
const t = s => +new Date(s), pad = 'Panel sourcing for the standard unit is on track and no change is expected this quarter. '.repeat(18);
const n1 = 'Meeting Notes 12/03/2026\nAlpha Topper (A32)\nTooling PO 111222 issued\nKortek to send drawings by 12/8\nOmar to approve the label\n' + pad;
const n2 = 'Meeting Notes 12/10/2026\nAlpha Topper (A32)\nTooling PO 111222 issued\nKortek to send drawings by 12/8 -Complete\nOmar to approve the label\nBravo Main (B27)\nKortek to provide freight quote by 12/21 to Omar\nOmar to release the PO -Lena to resend quote to Omar\nKortek team is waiting confirmation from Omar.\nSample ATA 11/22, Kortek is checking the glass unitsPilot: 6/9/2027\n' + pad;
const w = { us: ['kortek', 'ktk', 'lena'], them: ['omar'] }, r = M.compare(n2, n1, w, t('2026-12-10'));
T(r.ours.map(x => x.x.slice(0, 22)).join('|') === 'Kortek to provide frei|Lena to resend quote t|Sample ATA 11/22, Kort', '우리 몫만, 끝난 것은 빠짐: ' + r.ours.map(x => x.x).join(' | '));
T(new Date(r.ours[0].due).getDate() === 21 && !r.ours[2].due, '기한은 by 뒤의 날짜만(지난 도착일은 아님)'); T(r.ours[0].h === 'Bravo Main (B27)', '제품 머리글');
T(r.theirs.some(x => /waiting confirmation/.test(x.x)) && r.theirs.some(x => /approve the label/.test(x.x) && !x.isNew), '기다리는 것은 고객 차례, 앞 노트에도 있으면 새 것 아님');
T(!r.news.some(x => /Tooling PO|on track/.test(x.x)) && r.news.some(x => /freight/.test(x.x)), '새로 적힌 말만');
const h = { sender: '"Omar Reyes" <omar@cust.example>', to: '"Lena Park" <lena@kortek.co.kr>, "Reyes, Omar" <omar@cust.example>', cc: '홍길동 <hong@kortek.co.kr>' }, pe = M.people(h);
T(pe.us.indexOf('lena') >= 0 && pe.them.join() === 'omar', '주소로 우리 쪽·저쪽 이름: ' + JSON.stringify(pe));
const mk = (d, b, from) => ({ t: t(d), sj: (from ? 'FW: ' : '') + 'Weekly Cust Meet', body: (from || '') + b, sender: 'a@cust.example' }), n3 = n2.replace('12/10/2026', '12/17/2026') + '\nOmar to visit';
const S = M.findSeries([mk('2026-12-03', n1), mk('2026-12-10', n2), mk('2026-12-10T05:00', n2, 'From: x <a@b.c>\nTo: y <c@d.e>\nSubject: Weekly Cust Meet\n'), mk('2026-12-17', n3)]);
T(S.length === 1 && S[0].L.length === 3 && S[0].L[0].txt.indexOf('12/17') > 0, '같은 노트의 전달본은 한 번만, 최근 먼저: ' + (S[0] && S[0].L.length));
T(!M.findSeries([1, 2, 3].map(i => ({ t: i * 864e5, sj: 'Weekly other', body: ('Topic ' + i + ' is completely different ' + 'abcdefghij'[i] + ' words here number ' + i * 77 + '. ').repeat(60) }))).length, '글이 안 겹치면 이어 쓰는 노트가 아님');
T(new Date(M.dates('by 1/18', t('2026-12-17'))[0]).getFullYear() === 2027, '해를 넘긴 날짜');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
