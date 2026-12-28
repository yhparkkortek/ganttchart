// 명단 메일에서 내 몫 찾기(js/149)의 순수 함수. 이름·코드는 지어낸 것. node tests/pm-list-mail.test.js
const M = require('../js/149-pm-list-mail.js'); let ok = 0, bad = 0; const T = (c, m) => { if (c) ok++; else { bad++; console.log('❌ ' + m); } };
const t = s => +new Date(s), row = (...c) => c.join(' │ ');
const body = ['안녕하세요', row('자재코드', '내역', '상태', '담당자', '상신 여부', '지연일'), row('100001', 'TAPE>A', 'P1', '3팀 홍길동', 'N', '45'), row('100002', 'TAPE>B', 'P1', '3팀 홍길동', 'Y', '1'), row('100003', 'PCB>C', 'P1', '2팀 김철수', 'N', '9'), row('100004', 'PCB>D', 'P1', '3팀 홍길동', 'N', '45')].join('\n');
let r = M.rowsOf(body, '홍길동'); T(r.rows.length === 2, '내 줄 가운데 상신 안 한 것만: ' + r.rows.length); T(r.head[0] === '자재코드', '머리글');
T(M.rowsOf(body + '', '길동').rows.length === 0, '이름 일부로는 안 걸림');
T(M.rowsOf('안녕\n--- Original Message ---\n' + body, '홍길동').rows.length === 0, '인용된 옛 표는 안 봄');
T(M.rowsOf([row('a', 'b', 'c', 'd'), row('1', '홍길동 책임님께서 확인하신 내용을 적었습니다', 'x', 'y'), row('a', 'b', 'c', 'e')].join('\n'), '홍길동').rows.length === 0, '긴 글 속 이름은 담당자가 아님');
const m1 = { t: t('2026-11-30T08:00'), sj: '[SAP] 미등록 자재 확인 알림', from: '알림', body }, m2 = Object.assign({}, m1, { t: t('2026-12-07T08:00') });
let p = M.pick([m1, m2], [], [], '홍길동'); T(p.length === 1 && p[0].t === m2.t, '거듭 온 명단은 최근 것만');
p = M.pick([m1, m2], [{ t: t('2026-12-10T10:00'), title: '승인원[100001,100004]' }], [], '홍길동'); T(p[0].open.length === 0, '그 뒤 결재 제목에 코드가 있으면 끝난 줄');
p = M.pick([m2], [{ t: t('2026-12-01T10:00'), title: '승인원[100001]' }, { t: t('2026-12-10T10:00'), title: '승인원[1000040]' }], [], '홍길동'); T(p[0].open.length === 2, '명단보다 앞선 결재·숫자가 이어진 코드는 끝난 것이 아님');
const q = { t: t('2026-12-16T13:00'), sj: '금액 UPDATE 건(12/21 까지 회신)', from: '가', body }; T(new Date(M.dueOf(q.sj, q.t)).getDate() === 21, '제목의 기한'); T(new Date(M.dueOf('자료 (~1/8)', t('2026-12-28'))).getFullYear() === 2027, '해를 넘긴 기한');
p = M.pick([q], [], [{ t: t('2026-12-18T10:00'), sj: 'RE: 금액 UPDATE 건(12/21 까지 회신)' }], '홍길동'); T(!!p[0].answered, '내가 답장했으면 표시');
T(M.pick([Object.assign({}, q, { sj: '주간 자료 공유' })], [], [], '홍길동').length === 0, '부탁이 아닌 표는 안 봄');
T(M.askOf('팀별로 상신 요청드립니다.\n1. 차이가 10% 이상인 경우\n감사합니다\n' + body).length === 2, '부탁·조건 문장만');
const amt = { t: t('2026-12-07T08:00'), sj: '금액 업데이트 요청', from: '가', body: [row('연도', '코드', '금액', '담당자'), row('2026', '500001', '300000', '홍길동'), row('2026', '500002', '101750', '김철수')].join('\n') };
p = M.pick([amt], [{ t: t('2026-12-10T10:00'), title: '승인원[300000]' }], [], '홍길동'); T(p[0].open.length === 1 && p[0].open[0].codes.join() === '500001', '금액은 코드가 아님');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
