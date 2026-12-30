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
// 자료 요청 메일 → 우리 팀 몫 준비
{ const D = M.prep, n = t('2026-12-20T10:00'), F = [{ t: t('2026-12-18T09:00'), sj: '[자료 요청] 화분 GARDEN 준비 및 제출 일정' }, { t: t('2026-12-18T09:00'), sj: 'GARDEN 화분 배송' }];
  T(D.find('GARDEN 자료 준비해줘', F, n).length === 1 && D.find('GARDEN 언제까지야', F, n).length === 1, '요청 메일이 있을 때만 받음'); T(!D.find('씨앗 자료 준비해줘', F, n).length && !D.find('GARDEN 메일 써줘', F, n).length && !D.find('자료 준비해줘', F, n).length, '다른 물음은 안 받음');
  const R = D.parse('담당 항목을 적어 1월 9일(토)까지 꽃밭3팀으로 회신 부탁드립니다. 1. 작성 항목 및 담당(안)\nOpening: 꽃밭3팀물 문제(1~2장): 이구름 책임Seed(흙, 물 등): 화분2팀·꽃밭3팀Growing Plan Table: 화분2팀상기 항목 외에 있으면 적어 주세요. 2. 추진 일정(안)\n1/9(토):취합1/11(월):보고 1/20(수): 발표 감사합니다.');
  T(R.due.m === 1 && R.due.d === 9 && R.due.to === '꽃밭3팀', '기한과 회신할 팀'); T(R.items.length === 4 && R.items[3].n === 'Growing Plan Table' && R.items[2].w.join() === '화분2팀,꽃밭3팀', '항목과 담당: ' + JSON.stringify(R.items)); T(R.days.length === 3 && R.days[1].x === '보고', '일정: ' + JSON.stringify(R.days));
  const B = [{ x: .02, y: .05, t: '3. Growing Plan' }, { x: .06, y: .2, t: 'Rose 32' }, { x: .1, y: .25, t: 'Start Dec, 2025' }, { x: .7, y: .25, t: 'Bloom Jan, 2027' }, { x: .06, y: .5, t: 'Tulip 4.3' }, { x: .1, y: .55, t: 'Start Skipped' }, { x: .7, y: .55, t: 'Bloom Dec, 2026' }, { x: .4, y: .5, t: '4 pots' }], Q = D.sched(B);
  T(Q.length === 2 && Q[0].n === 'Rose 32' && Q[0].ms[1].mo === 0 && Q[0].ms[1].yr === 2027 && Q[1].ms[0].yr === 0, '자리로 제품과 날짜 짝짓기: ' + JSON.stringify(Q));
  const SL = [{ no: 1, x: '3. Growing Plan Table Rose', rows: [] }, { no: 2, x: '2. Soil & Water Status', rows: [1, 2, 3, 4] }]; T(D.pickSlides('Growing Plan Table', SL)[0].no === 1 && D.pickSlides('Seed(Soil, Water 등)', SL)[0].no === 2, '항목의 쪽 찾기');
  T(D.openCells([['A', 'B', 'C', 'Soil', ''], ['', '', '', 'Sent', 'OK'], ['Rose', 'Main', 'Rose 27', '●', ''], ['', 'Side', 'Rose 15', 'End Aug', '']]).map(o => o.n + ':' + o.c).join() === 'Rose 15:Soil Sent End Aug', '표에서 안 끝난 칸만');
  const L = [{ f: 'a', k: 'KR_ROSE32_32.0' }, { f: 'b', k: 'KR_TULIP_04.3' }, { f: 'c', k: 'KR_TULIP_03.0' }]; T(D.match('Tulip 3.0”', L).f === 'c' && D.match('K9T Digital Wheel', [{ f: 'x', k: 'KR_32.0 Oak Digital Wheel' }, { f: 'y', k: 'KR_K9 Jack Wheel_31.5' }]).f === 'y' && !D.match('Zen Digital Wheel', [{ f: 'x', k: 'KR_32.0 Oak Digital Wheel' }]), '첫 낱말이 맞는 제품만'); T(D.match('Rose 32”', L).f === 'a' && D.match('Tulip 4.3”', L).f === 'b' && !D.match('Tulip', L) && !D.match('Lily 9', L), '제품 이름과 프로젝트 잇기'); }
// 신뢰성 시험 현황
{ const R = M.rel, n = t('2026-12-30T10:00'), d = (id, day, form, title, status) => ({ id, draftedAt: day + 'T10:00', formName: form, title, status: status || '완료', drafterName: '가' });
  T(R.kindOf('신뢰성 의뢰서 올리고 결재 안 된 거 있어') === 'apv' && R.kindOf('지금 시험실에 들어가 있는 제품 뭐야') === 'run' && R.kindOf('Rose 32 신뢰성 시험 언제 끝나') === 'one', '세 물음 가르기'); T(!R.kindOf('신뢰성 시험 방법 알려줘') && !R.kindOf('시험에서 떨어진 거 있어') && !R.kindOf('신뢰성 시험 언제 끝나') && !R.kindOf('이번 주 시험 일정'), '다른 물음은 안 받음');
  const B = R.build([d(1, '2026-10-28', '신뢰성 시험 의뢰서', '[신뢰성 시험 의뢰서] ACME_TULIP 4.3"'), d(2, '2026-10-28', '신뢰성 시험 의뢰서', '[신뢰성 시험 의뢰서] ACME_TULIP 3.0"'), d(3, '2026-12-03', '신뢰성 시험 종합 결과 보고서', '[ACME TULIP 4.3" 신뢰성 시험 완료 결과]보고의 건'), d(4, '2026-12-21', '신뢰성 검토/시험 의뢰서', '[신뢰성 시험 의뢰서] ACME_ROSE32_A', '진행중'), d(5, '2026-12-17', '신뢰성 검토/시험 의뢰서', 'ECO 신뢰성 검토 의뢰서 : ACME_ROSE32'), d(6, '2026-12-20', '기안서', '화분')], n), g = i => B.req.filter(x => x.id === i)[0];
  T(B.req.length === 4 && g(1).done && g(1).done.id === 3 && !g(2).done, '크기가 같은 보고서만 잇기'); T(g(4).wait && !g(4).done && g(5).review && !g(4).review, '결재 중과 검토 의뢰 가르기'); const p = R.perOf('<td>시험 기간</td><td>2026-12-01(화) ~ 2027-01-11(월)</td>'), p2 = R.perOf('시험 기간 2026-11-02(월) ~ 2026-12-29(화)'); T(R.stOf(p, n) === 'run' && R.stOf(p2, n) === 'over' && R.stOf(R.perOf('시험 기간 ~ 적합'), n) === 'none', '적힌 시험 기간으로 지금 시험 중인지 가르기'); }
{ const R = M.rel, x = (day, sj, b) => ({ t: t('2026-12-' + day + 'T10:00'), sj: '[JIRA 알림]  (ABCDE-' + sj, f: '', x: b });
  T(R.kindOf('시험에서 떨어진 것 중에 대책 안 나온 거 있어') === 'fix' && !R.kindOf('대책 회신해야 하는 거 뭐야') && !R.kindOf('신뢰성 시험 대책 메일 써줘 아직'), '대책 안 나온 것 가르기');
  const I = R.issOf([x('01', '1) 저온 시험 화분 깨짐', '나래 님이 ABCDE-1을 만들었습니다. 담당자: │ 가람 첨부'), x('05', '1) 저온 시험 화분 깨짐', '가람 님이 ABCDE-1에 댓글을 달았습니다. 저온 시험 화분 깨짐 흙을 바꿔 봅니다. This message is automatically generated'), x('02', '2) 씨앗 시험', '나래 님이 ABCDE-2을 만들었습니다.'), x('06', '2) 씨앗 시험', '나래 님이 ABCDE-2을 Fixed로 닫았습니다.'), x('03', '3) 진동 시험', '나래 님이 ABCDE-3을 만들었습니다.')]);
  T(I.length === 2 && I[0].own === '가람' && I[0].c.x === '흙을 바꿔 봅니다.' && !I[1].c, '닫힌 이슈는 빼고 마지막 댓글은 글자 그대로');
  const I2 = R.issOf([x('01', '4) 화분 금감', '나래 님이 ABCDE-4을 만들었습니다.'), x('05', '4) 화분 금감', ' 가람 님이 ABCDE-4의 댓글을 수정했습니다 화분 금감 흙이 마른 탓입니다'), { t: t('2026-12-07T10:00'), sj: 'Re: [JIRA] [ABCDE-5] 씨앗 시험', f: '', x: '안녕하세요, 달구입니다. 씨앗을 바꿔 다시 봅니다. 감사합니다.' }]);
  T(I2.length === 2 && I2[0].by === '나래' && I2[0].c.x === '흙이 마른 탓입니다' && /씨앗을 바꿔 다시/.test(I2[1].c.x), '고친 댓글과 이슈 제목으로 오간 메일도 답으로 보기'); }
{ const R = M.rel, C = R.certOf([{ t: t('2026-12-09T10:00'), x: '안녕하십니까. 나래입니다.\n가람 님, 아래와 같이 공유합니다.\n1) 시험 시작부터 완료까지 약 2 ~ 3주가 소요될 예정입니다.\n감사합니다.' }, { t: t('2026-12-21T10:00'), x: '화분 시험을 지난주에 완료했고, 특이사항이 없다고 연락받았습니다.\n---- Original Message\n시험 신청서 송부' }, { t: t('2026-12-22T10:00'), x: '네, 감사합니다.' }, { t: t('2026-12-23T10:00'), x: '크기 │ 시험 이름 │ 소요일정 3주 │ 비고' }]);
  T(C.length === 2 && /특이사항이 없다/.test(C[0].s) && /2 ~ 3주/.test(C[1].when) && !C[0].when, '인증 소식은 원문 문장 그대로, 기간을 말한 글 가르기');
  T(R.kindOf('Tulip 55 인증서 언제 나와') === 'cert' && !R.kindOf('인증서 언제 나와') && !R.kindOf('EMC 인증 언제 끝나') && !R.kindOf('Tulip 인증 비용 언제 나와'), '제품 이름이 있는 인증 물음만'); }
{ const R = M.rel, P = { 590001: { no: '590001', name: 'Ac Rose 32" Topper', prod: '2월 초' }, 590002: { no: '590002', name: 'Ac Rose 32" TVD', prod: '1/6' }, 590003: { no: '590003', name: 'Ac Pot 4.3"', prod: '1/18' } }, F = [{ f: 'AC_TULIP_04.3', k: '590003' }, { f: 'AC_TULIP_03.0', k: '590009' }, { f: 'AC_ROSE32', k: '590001 590002' }], no = q => R.planOf(q, P, F).map(x => x.r.no).join();
  T(no('Rose 32 Topper 언제 생산해') === '590001' && no('Rose 32 언제 생산해') === '590001,590002' && no('Tulip 4.3 언제 생산해') === '590003', '일정표에서 물은 제품의 줄만');
  T(!no('Tulip 3.0 언제 생산해') && !no('Lily 언제 생산해') && R.kindOf('Rose 32 언제 출하해') === 'plan' && !R.kindOf('Rose 32 샘플 언제 나가') && !R.kindOf('Rose 32 언제 출하했어'), '표에 없는 제품과 지난 일은 안 받음'); }
{ const R = M.rel, K = q => R.kindOf(q);
  T(K('지금시험들어간거뭐야') === 'run' && K('신뢰성 돌리고 있는 제품') === 'run' && K('Tulip 시험 언제끝남') === 'one' && K('Tulip ul 언제 끝남') === 'cert', '붙여 쓰거나 줄여 쓴 말투');
  T(K('시험에서 문제난것중에 아직 안끝난거') === 'fix' && K('Tulip 시험 불량 대책 나왔나?') === 'fix' && K('Tulip 시험 문제 남은거') === 'fix' && K('590001 언제 생산들어가') === 'plan', '안 끝난 문제와 품번으로 묻는 생산일');
  T(!K('시험 끝나면 생산 언제야') && !K('Tulip 생산 언제 했어') && !K('인증 언제까지 메일') && !K('UL 인증서 양식 어디'), '받으면 안 되는 물음');
  const L = { k: 'fix', rows: [{}, {}] }, f = q => R.followOf(q, L);
  T(f('2번은?').row === 1 && f('1번 자세히').row === 0 && !f('5번은?') && K(f('그럼 토퍼는?').q) === 'fix' && ['plan', 'cert', 'one'].every(k => K(R.followOf('그럼 토퍼는?', { k }).q) === k) && K(R.followOf('590002는?', { k: 'plan' }).q) === 'plan' && f('590002는?').k === 'fix', '번호와 제품으로 이어 묻기');
  T(!f('그건 언제 끝나') && !f('2번 메일 써줘') && !f('그럼 메일은?') && !R.followOf('2번은?', null), '다른 뜻의 짧은 말은 넘기기'); }
{ const R = M.rel, K = q => R.kindOf(q), c = (t, on) => '<span data-type="checkbox" data-id="x"' + (on ? '' : ' style="display: none;"') + '>' + t + '</span>', h = '<table><tr><td>합의</td><td>팀장가람이</td></tr><tr><td>매니저 나래다 2026/12/21</td></tr></table><td>문서번호</td><td>적용 제품 코드</td><td>590001, 590002</td><td>Type</td><td>요구 시행일</td><td>2026-12-21(월)</td><td>적용방식</td><td>' + c('Running Change') + c('결재 후 즉시 적용', 1) + '</td><td>목적구분</td><td>등급</td><td>' + c('A(고객 승인 후 적용)') + c('B(자체 승인)', 1) + '</td><td>1. 내 용</td>', e = R.ecoOf(h);
  T(e.codes.join() === '590001,590002' && e.how === '결재 후 바로' && !e.cust && new Date(e.day).getDate() === 21 && e.left.join() === '가람이', '설계변경은 고른 칸만 읽고 남은 결재자 찾기');
  T(R.koT('[ECO2612AB01] GAME_화분 크기 변경 / Thay đổi') === '화분 크기 변경' && K('Tulip에 걸린 설계변경 뭐야') === 'eco' && K('Tulip ECO 언제 적용돼') === 'eco' && K('이번 달 결재 끝난 설계변경 몇 건이야') === 'ecocnt', '설계변경 물음과 제목');
  T(!K('설계변경 올리는 법') && !K('Tulip 설계변경 메일 써줘') && !K('올리기로 해놓고 아직 안 올린 ECO 있어') && R.followOf('누구 차례야', { k: 'eco', rows: [] }).row === 'turn' && !R.followOf('누구 차례야', { k: 'plan', rows: [] }), '설계변경이 아닌 물음과 이어 묻기'); }
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
