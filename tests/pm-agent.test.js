// 🧑‍💼 PM 업무 에이전트(js/146) — 말 알아듣기 · 자료에 없는 숫자 비우기 · 약속 빼기. 가짜는 window 뿐(이름·제품은 지어낸 것)
//   node tests/pm-agent.test.js
const fs = require('fs'), path = require('path');
const W = { localStorage: { getItem: () => null, setItem() { } } };
new Function('window', 'localStorage', 'setTimeout', 'document', fs.readFileSync(path.join(__dirname, '../js/146-pm-agent.js'), 'utf8'))(W, W.localStorage, () => { }, {});
let bad = 0; const ok = (n, c) => { console.log((c ? '  ok ' : '  FAIL ') + n); if (!c) bad++; };
const A = W.PM_AGENT, g = W._pmAgent;
['오늘 할 일 준비해줘', '내 일 대신 해줘', '오늘 할일 준비해줘', '할 일 좀 미리 준비해 둬', '내 할 일 대신 처리해줘', '오늘 업무 준비해줘'].forEach(q => ok('부르는 말: ' + q, A.ask.test(q)));
['오늘 할 일 뭐야', '오늘 할 일 알려줘', '내일 회의 준비해줘', '샘플 준비해줘', '내 일정 보여줘', '3번 준비해줘'].forEach(q => ok('다른 길: ' + q, !A.ask.test(q)));
const src = '12/10 시료 26매 요청. 일정 확인되면 조율 하도록 하겠습니다. 모델 AB315-N41';
ok('자료에 있는 날짜·수량은 그대로', g.ground('12/10 에 26매 요청한 AB315-N41 건입니다', src).t === '12/10 에 26매 요청한 AB315-N41 건입니다');
ok('없는 날짜는 비운다', /\[확인 필요: 날짜\]/.test(g.ground('1/15 까지 부탁드립니다', src).t));
ok('없는 수량은 비운다', /\[확인 필요: 숫자\]/.test(g.ground('48매 부탁드립니다', src).t));
ok('없는 약속은 뺀다', g.unpromise('검토 부탁드립니다. 바로 반영하겠습니다.', src) === '검토 부탁드립니다.');
ok('내가 적었던 약속은 둔다', /조율/.test(g.unpromise('일정을 조율하겠습니다.', src)));
ok('인사는 둔다', /감사/.test(g.unpromise('답변 주시면 감사하겠습니다.', src)));
const qs = g.questions('자료를 공유 드립니다. 견본을 먼저 받아봐야 할지…. 내용 확인 부탁 드립니다.');
ok('상대가 물은 말을 뽑는다', qs.length === 1 && /받아봐야 할지/.test(qs[0]));
ok('물은 말에 답이 없으면 빈칸을 맺음말 앞에', /받았습니다\.\n\[확인 필요: "견본을 먼저 받아봐야 할지[^\]]*\]\n감사합니다\.$/.test(g.holdQ('자료 잘 받았습니다.\n감사합니다.', qs)));
ok('물은 말이 없으면 그대로', g.holdQ('알겠습니다.', []) === '알겠습니다.');
ok('개발 일이 아닌 제목', ['급여 명세 안내', '송년 행사 참석', '사무용품 신청'].every(s => A.noise.test(s)));
ok('시험·샘플·단종은 개발 일', ['신뢰성 시험 의뢰', '시제품 출고 일정', '패널 EOL 안내'].every(s => A.work.some(w => w[1].test(s))));
const D = 864e5, t0 = new Date(new Date().setHours(0, 0, 0, 0)).getTime(), LG = { my: '홍길동', AD: {} }, one = (x) => Object.assign({ key: 'k' + Math.random(), sj: '원가 갱신 명단', from: '김견본', t: t0 - 5 * D, due: 0, ask: ['두 가지 모두 충족 시 작성'], open: [{ code: '700001', cells: ['2026', '700001', 'ABC>견본', '3팀', '홍길동'] }], answered: null, m: { body: '', raw: { sender: '김견본 <a@b.co>' } } }, x);
const LC = (I, ok2) => g._in.listCands(LG, { items: I, apvOk: ok2 !== false }, t0, { done: 0 }, { seen: {} });
const L1 = LC([one({ due: t0 - 2 * D }), one({ due: t0 + 9 * D }), one({}), one({ answered: { t: 1 } }), one({ open: [] })]);
ok('답했거나 남은 줄이 없는 명단은 뺀다', L1.length === 3);
ok('기한이 지났거나 3일 안이면 맨 앞, 아니면 보통 점수', L1[0].score > 800 && L1[1].score < 100 && L1[2].score < 100);
ok('조건이 있으면 해당하는지 확인', /해당하는지 확인/.test(L1[0].why));
ok('회신은 확인 전엔 빈칸', /700001 ABC>견본: \[확인 필요: 해당 없음이 맞는지\]/.test(L1[0].body) && L1[0].to === 'a@b.co');
ok('자동 발송 메일엔 회신 초안이 없다', LC([one({ from: 'IT Service' })])[0].body === '');
ok('결재를 못 읽었으면 그렇다고', LC([one({})], false)[0].apvOk === false);
const pd = g._in.pastDoc, DC = [
  { id: 1, docNum: 'A-1', drafterName: '홍길동', status: '완료', formName: '기안서', title: '[견본팀 SAMPLE CODE 단가 업데이트] 6종', draftedAt: '2026-07-01' },
  { id: 2, docNum: 'A-2', drafterName: '홍길동', status: '완료', formName: '기안서', title: '[표준원가] 견본 재료비', draftedAt: '2026-08-01' },
  { id: 3, docNum: 'A-3', drafterName: '홍길동', status: '완료', formName: '원자재 승인 결과서', title: 'Approval Sheet[100001]', draftedAt: '2026-08-02' },
  { id: 4, docNum: 'A-4', drafterName: '홍길동', status: '완료', formName: '원자재 승인 결과서', title: 'Approval Sheet[100002]', draftedAt: '2026-09-02' },
  { id: 5, docNum: 'A-5', drafterName: '김견본', status: '완료', formName: '기안서', title: 'SAMPLE CODE 단가 업데이트', draftedAt: '2026-09-09' }];
ok('같은 종류로 내가 올린 지난 문서', pd('SAMPLE CODE 견본 묶음 단가 UPDATE 요청(12/18 까지 회신)', '기안서 상신 요청드립니다', DC, '홍길동').num === 'A-1');
ok('승인원 명단은 양식으로 · 가장 최근 것', pd('[SAP] 승인원 미등록 자재 알림', '정식승인원 상신 요청', DC, '홍길동').num === 'A-4');
ok('결재를 요구하지 않으면 없음', pd('SAMPLE CODE 단가 UPDATE', '값을 회신해 주세요', DC, '홍길동') === null);
ok('비슷한 문서가 없으면 없음', pd('시험 장비 교정 목록', '기안서 상신 요청', DC, '홍길동') === null);
const now = ['연도', '제품코드', '제품코드내역', '재료비 DISPLAY', '합계', '제품상태', '개발팀', '담당자'];
ok('지난 표와 명단의 열을 맞춘다(순서·이름이 달라도)', JSON.stringify(g._in.colMap(['연도', '제품코드', '제품코드내역', ' DISPLAY', '합계', '담당팀', '담당자', '제품 상태'], now)) === '[0,1,2,3,4,6,7,5]');
ok('열이 다른 표는 안 맞춘다', g._in.colMap(['번호', '시험 항목', '판정', '비고'], now) === null);
ok('내 줄 위의 머리글', g._in.headFor('구분 │ 비용\n' + now.join(' │ ') + '\n2026 │ 700001 │ 견본 │ 10 │ 10 │ E1 │ 3팀 │ 홍길동', ['2026', '700001', '견본', '10', '10', 'E1', '3팀', '홍길동'])[1] === '제품코드');
const cl = g._in.cool;
ok('늘 건너뛰는 종류는 뒤로', cl({ nudge: { asis: 0, edited: 1, skip: 5 } }, 'nudge') > 0);
ok('몇 번 안 겪었거나 자주 쓰면 그대로', cl({ nudge: { asis: 0, edited: 0, skip: 3 } }, 'nudge') === 0 && cl({ nudge: { asis: 3, edited: 1, skip: 4 } }, 'nudge') === 0 && cl({}, 'nudge') === 0);
const mg = g._in.merge({ seen: { a: { at: 9, how: 'asis' }, b: { at: 1, how: 'skip' } }, cnt: { reply: { asis: 2, edited: 0, skip: 1 } }, style: [{ t: '짧게', at: 5 }], at: 9 }, { seen: { a: { at: 3, how: 'skip' }, c: { at: 4, how: 'skip' } }, cnt: { reply: { asis: 1, edited: 3, skip: 1 } }, style: [{ t: '짧게', at: 2 }, { t: '존댓말로', at: 3 }], at: 4 });
ok('두 PC 기록 합치기 — 양쪽 다 남고 같은 건은 최근 것', mg.seen.a.how === 'asis' && !!mg.seen.b && !!mg.seen.c && mg.cnt.reply.asis === 2 && mg.cnt.reply.edited === 3 && mg.style.length === 2 && mg.at === 9);
const I = g._in;
ok('전문이 다른 메일이면 안 믿는다', !I.sameMail('안녕하세요 전혀 다른 분의 다른 이야기입니다 확인 바랍니다', '견본 케이블이 몇 개 남았는지 알려 주세요') && I.sameMail('[머리] 견본 케이블이 몇 개 남았는지 알려 주세요. 뒤 글', '견본 케이블이 몇 개 남았는지 알려 주세요'));
const B1 = '안녕하십니까 홍길동 입니다.\n1. 영향 여부: [확인 필요: 회로 영향 여부]\n2. 수량: [확인 필요: 보유 수량]\n수고하십시요.', O1 = I.options('회로 영향 여부 | 문제 없습니다. | 확인 후 회신드리겠습니다.\n보유 수량 | 40개입니다. | 보유분이 없습니다. | 확인 중입니다.', B1, '자료 26매');
ok('빈칸마다 고를 답 · 없는 숫자가 든 답은 버린다', O1.length === 2 && O1[0].a.length === 2 && O1[1].a.join() === '보유분이 없습니다.,확인 중입니다.' && !I.options('보유 수량 | 없습니다.', '[확인 필요: 보유 수량]', '').length);
ok('고른 답이 그 빈칸에만 들어간다', I.fillBlank(B1, O1[0].b, O1[0].a[0]).indexOf('영향 여부: 문제 없습니다.\n2. 수량: [확인') > 0 && I.fillBlank('방식은 [확인 필요: 방식] 입니다.', '[확인 필요: 방식]', '견적만 부탁드립니다.') === '방식은 견적만 부탁드립니다.');
ok('확인했다고만 끝난 답은 부탁한 말을 빈칸으로', /\[확인 필요: "시험 방식을 공유해/.test(I.holdAck('안녕하십니까 홍길동 입니다.\n시험 방식 관련 내용 확인했습니다.\n수고하십시요.', ['시험 방식을 공유해 달라는 요청입니다'])));
ok('고맙다고만 끝난 답도 부탁한 말을 빈칸으로', /확인 필요/.test(I.holdAck('안녕하십니까 홍길동 입니다.\n12/14 회의록 공유 감사합니다.\n감사합니다.', ['금형비를 새로 적어 영업으로 전달해 주시기 바랍니다.'])));
ok('고맙다는 말 뒤에 답이 있으면 그대로', !/확인 필요/.test(I.holdAck('공유 감사합니다.\n금형비는 내일 영업으로 전달하겠습니다.', ['금형비를 새로 적어 영업으로 전달해 주시기 바랍니다.'])));
{ const R = [{ ktkPn: '100001', customer: 'AAA', cabinet: 'BOX\nONE', desc: 'TPR>ABC270XYZ01,AAA' }, { ktkPn: '100002', customer: 'AAA', cabinet: 'TWO', desc: 'TPR>ABC270XYZ011,AAA' }, { ktkPn: '100003', customer: 'BBB', cabinet: '', desc: 'ABC270XYZ03' }];
  ok('물어본 모델의 캐비닛을 제품 목록에서', JSON.stringify(I.prodOf('TPR>ABC270XYZ01,AAA 와 ABC270XYZ03, 100002', R)) === JSON.stringify(['- ABC270XYZ01: AAA · 캐비닛 BOX ONE', '- 100002: AAA · 캐비닛 TWO'])); ok('모르는 모델은 안 적는다', I.prodOf('ZZZ999YYY01 과 2026.12.10', R).length === 0); }
{ const G = { AD: { 홍길동: { 'hong@kortek.co.kr': 1 }, 임꺽정: { 'lim@kortek.co.kr': 1 } } };
  ok('부른 분의 주소를 앞에', JSON.stringify(I.nudgeTo(G, '홍길동', ['team@kortek.co.kr'])) === '["hong@kortek.co.kr","team@kortek.co.kr"]' && JSON.stringify(I.nudgeTo(G, '홍길동, 임꺽정', ['lim@kortek.co.kr', 'a@x.com', 'b@x.com'])) === '["hong@kortek.co.kr","lim@kortek.co.kr","a@x.com"]' && JSON.stringify(I.nudgeTo(G, '모르는이', ['team@kortek.co.kr'])) === '["team@kortek.co.kr"]');
  const B = '홍길동 책임님 ! 길이가 바뀌었으니 고객과 소통이 필요해 보입니다. 임꺽정 책임님 ! 변경점 점검 부탁드립니다.'; ok('분마다 부탁한 부분', /소통/.test(I.segFor(B, '홍길동')) && !/점검/.test(I.segFor(B, '홍길동')) && /점검/.test(I.segFor(B, '임꺽정')) && I.pokeSeg(B, '임꺽정') !== ''); }
ok('팀에 부탁한 말을 그대로', I.myAsk('안녕하십니까 홍길동 입니다. 개발 담당자님 ! 3~4 쪽 현황 업데이트 부탁드립니다. 수고하십시요.') === '3~4 쪽 현황 업데이트 부탁드립니다' && I.myAsk('안녕하십니까. 참고 부탁드립니다. 수고하십시요.') === '');
ok('답이 든 글은 그대로', I.holdAck('안녕하십니까.\n임시 견적으로 주시면 됩니다.\n수고하십시요.', ['견적만 받으면 되나요']).indexOf('확인 필요') < 0);
ok('서명의 직함', I.sigTitle('홍길동', '견본전자 영업부 / 부장 홍길동 경북') === '부장' && I.sigTitle('홍길동', '안녕하세요') === '');
const FG = { my: '김견본', AD: { '홍길동': { 'a@kortek.co.kr': 1 }, '이중복': { 'b@kortek.co.kr': 1, 'c@kortek.co.kr': 1 } } }, FC = { sj: 'RE: 시험 방식 문의', who: '박가상', t: Date.now(), txt: '시험 방식을 공유해 주세요', x: { b: '시험 방식을 공유해 주세요' } }, F1 = I.forward(FG, FC, '홍길동 책임님');
ok('다른 분께 넘기는 글 — 받은 글 그대로', F1.to === 'a@kortek.co.kr' && F1.subject === 'FW: 시험 방식 문의' && /받은 메일[\s\S]*시험 방식을 공유해 주세요/.test(F1.body));
ok('주소가 둘이거나 모르는 이름이면 안 넘긴다', !I.forward(FG, FC, '이중복').to && !I.forward(FG, FC, '모르는').to);
ok('품번 속 두 자리는 근거가 아니다', g.ground('99매 보냅니다', '품번 2499798 건').n === 1 && g.ground('1,200매 · 27" · 3.0', '1200매 27인치 3.0형').n === 0 && g.ground('품번 2499798', '품번 2499798-1').n === 0);
ok('날짜 바로 뒤에 숫자가 와도 있는 날짜', g.ground('12/10 · 11월 3일', '12/10 1200매, 11월 3일 9시').n === 0 && g.ground('12/11', '12/10 1200매').n === 1);
ok('펌웨어·EDID·라벨·견적도 개발 일', ['F/W 공유 부탁', 'EDID 확인 요청', '제품 라벨 위치', 'New quotation', 'PCB ARTWORK 파일'].every(s => A.work.some(w => w[1].test(s))));
ok('모임·인사말은 여전히 아님', ['마무리 모임 관련', '점심 약속', '감사 인사'].every(s => !A.work.some(w => w[1].test(s))));
ok('근무일 — 주말은 안 센다', I.wdays('2026-12-18T17:00', '2026-12-21T09:00') === 1 && I.wdays('2026-12-21T19:00', '2026-12-24T09:00') === 3 && I.wdays('2026-12-21', '2026-12-21') === 0);
ok('같은 양식이 보통 걸린 날', JSON.stringify(I.usual([3, 2, -1, 4])) === '{"med":3,"lo":2,"hi":4,"n":3}' && I.usual([3]) === null);
ok('이름이 조금 바뀐 같은 양식', I.sameForm('견본 시험 의뢰서', '견본 검토/시험 의뢰서') && !I.sameForm('기안서', '기안서 부속') && !I.sameForm('환경 대응 의뢰서', '견본 시험 의뢰서'));
const T1 = +new Date('2026-12-23T09:00'), md9 = t => t ? (new Date(t).getMonth() + 1) + '/' + new Date(t).getDate() : 0;
ok('기한 — 회신하라는 말에 붙은 날짜만', md9(I.dueAsk('[자료 요청] 견본 자료', '맡은 칸을 채워서 1월 12일(화)까지 견본팀으로 회신 부탁드립니다.', T1)) === '1/12' && md9(I.dueAsk('[회신 必] 견본 실적 (기한 : ~ 12/29(수) 16시)', '업데이트하여 주시기 바랍니다', T1)) === '12/29');
ok('입고 예정·출장 기간·공지는 기한이 아니다', !I.dueAsk('견적서 송부', '주문서 회신 바랍니다. 견본품은 12/22일까지 입고 예정', T1) && !I.dueAsk('협조 요청', '1/4~1/12일까지 출장 예정입니다. 회신 부탁', T1) && !I.dueAsk('[공지] 마감 일정 (12/24 까지)', '제출 부탁드립니다', T1));
ok('적어 달라고 한 항목', I.dueItems('아래 항목을 작성\n■ 조사 항목 1. 프로그램명 2. 개발 목적 3. 담당자\n■ 작성 예시 NO').join() === '프로그램명,개발 목적,담당자' && !I.dueItems('1. 하나 2. 둘').length);
{   // 답한 것·팀에 부탁한 것·안 답한 것(이름은 지어낸 것)
  const mk = (t, se, to, b, mine, sj) => ({ t, sj: sj || '[자료 요청] 견본 준비', se: se + ' <' + se + '@kortek.co.kr>', to, cc: '', w: se, mine: !!mine, ps: [], m: { body2000: b }, b });
  W.tabData = { addressBook: [{ name: '홍길동', email: 'me@kortek.co.kr', dept: '견본팀' }, { name: '김하나', email: 'a1@kortek.co.kr', dept: '견본팀' }, { name: '이두리', email: 'a2@kortek.co.kr', dept: '견본팀' }, { name: '견본팀', email: 'team@kortek.co.kr', dept: '견본팀' }, { name: '박요청', email: 'ask@kortek.co.kr', dept: '다른팀' }] };
  const n0 = Date.now(), nx = new Date(n0 + 6 * 864e5), rq = '자료를 ' + (nx.getMonth() + 1) + '/' + nx.getDate() + '까지 회신 부탁드립니다.', q0 = mk(n0 - 4 * 864e5, 'ask', 'me@kortek.co.kr', rq);
  const go9 = L => { const fin = [], D = I.dues({ T: { k: L }, R: {}, id: 'me', my: '홍길동', S: [], AD: {}, F: {} }, new Date(new Date().setHours(0, 0, 0, 0)).getTime(), { seen: {} }, { done: 0 }, fin); return { D, fin }; };
  const r1 = go9([q0]), r2 = go9([q0, mk(n0 - 3 * 864e5, 'me', 'ask@kortek.co.kr', '하기 회신 드립니다', 1)]), r3 = go9([q0, mk(n0 - 3 * 864e5, 'me', 'team@kortek.co.kr', '업데이트 부탁드립니다', 1), mk(n0 - 2 * 864e5, 'a1', 'me@kortek.co.kr', '수정 사항 없습니다')]);
  ok('기한 있는 요청은 프로젝트를 몰라도 든다', r1.D.length === 1 && r1.D[0].to === 'ask@kortek.co.kr' && /확인 필요/.test(r1.D[0].body));
  ok('이미 회신한 요청은 까닭과 함께 빠진다', r2.D.length === 0 && /이미 회신함/.test(r2.fin[0].no));
  ok('팀에 부탁한 것은 답한 사람·남은 사람', r3.D.length === 1 && r3.D[0].deleg.ans[0].n === '김하나' && r3.D[0].deleg.miss.join() === '이두리' && r3.D[0].to === 'a2@kortek.co.kr');
}
const CX = { kind: 'reply', to: 'ask@kortek.co.kr', x: { se: 'ask@kortek.co.kr', to: 'me@kortek.co.kr, a1@kortek.co.kr', cc: 'c1@out.com', t: T1, sj: '견본', b: '본문', m: { body2000: '본문입니다\n****************\n보안 문구' } } };
ok('답장은 원래 받는 사람·참조를 남긴다(나와 보낸 분은 뺌)', I.ccOf({ id: 'me' }, CX).join() === 'a1@kortek.co.kr,c1@out.com');
ok('다 못 실으면 몇 명만 남기지 않고 비운다', I.fitCc(Array.from({ length: 90 }, (_, i) => 'user' + i + '@kortek.co.kr')).length === 0 && I.fitCc(['a@b.co']).length === 1);
ok('원래 메일을 아래에 붙인다(보안 문구는 뺌)', /Original Message[\s\S]*본문입니다$/.test(I.quote(CX)) && I.quote({ kind: 'apv' }) === '');
ok('오늘 한 일 — 사람 이름이 붙은 물음은 안 가로챈다', A.done.test('오늘 한 일') && A.done.test('에이전트가 한 일 보여줘') && !A.done.test('홍길동 오늘 한 일') && !A.done.test('오늘 할 일 준비해줘'));
{   // 부탁한 일에 온 답 → 다음 분께(이름은 지어낸 것)
  const n0 = Date.now(), mk = (d, se, to, b, mine) => ({ t: n0 - d * 864e5, sj: '[견본] 시험 일정', se: se + '@kortek.co.kr', to: to.map(x => x + '@kortek.co.kr').join(', '), cc: '', w: se === 'ask' ? '박요청' : se, mine: !!mine, ps: [], k: 'k', m: { body2000: b }, b });
  const q = mk(3, 'me', ['ask', 'a1'], '박요청 책임님 ! 일정 확인 부탁드립니다.', 1), a = mk(1, 'ask', ['me', 'a1', 'a2'], '다음 주 완료 예정입니다.');
  const G9 = { T: { k: [q, a] }, R: {}, id: 'me', my: '홍길동', S: [], F: {}, AD: { 김하나: { 'a1@kortek.co.kr': 1 }, 이두리: { 'a2@kortek.co.kr': 1 }, 박요청: { 'ask@kortek.co.kr': 1 } } };
  const c9 = { kind: 'reply', x: a, k: 'k', who: '박요청', to: 'ask@kortek.co.kr', no: '물은 것이 없음', sj: a.sj, t: a.t };
  ok('내가 부탁한 일에 온 답을 알아본다', !!I.askedOf(G9, c9) && !I.askedOf({ ...G9, T: { k: [a] }, R: {} }, c9));
  ok('전할 분에 나와 보낸 분은 없다', I.nextWho(G9, c9).join() === '김하나,이두리');
  const p9 = I.pass(G9, c9, '김하나');
  ok('다음 분께 전하는 글 — 받는 사람은 그분, 보낸 분은 참조, 원문이 붙는다', p9.to === 'a1@kortek.co.kr' && !p9.no && /확인 필요: 부탁할 일/.test(p9.body) && I.ccOf(G9, p9).includes('ask@kortek.co.kr') && /다음 주 완료/.test(I.quote(p9)));
}
{   // 여러 분께 간, 기한 지난 요청은 뒤로
  const n0 = Date.now(), d3 = new Date(n0 - 3 * 864e5), mk = (n, d) => ({ t: n0 - 8 * 864e5, sj: '[자료 요청] 견본 준비', se: '박요청 <ask@kortek.co.kr>', to: ['me'].concat(Array.from({ length: n }, (_, i) => 'u' + i)).map(x => x + '@kortek.co.kr').join(), cc: '', w: '박요청', ps: [], b: '', m: { body2000: '자료를 ' + (d.getMonth() + 1) + '/' + d.getDate() + '까지 회신 부탁드립니다.' } });
  const sc = x => I.dues({ T: { k: [x] }, R: {}, id: 'me', my: '홍길동', S: [], AD: {}, F: {} }, new Date(new Date().setHours(0, 0, 0, 0)).getTime(), { seen: {} }, { done: 0 }, [])[0].score;
  ok('여러 분께 간 지난 요청은 뒤로, 나에게 온 것·아직 남은 것은 앞에', sc(mk(20, d3)) < 29 && sc(mk(20, d3)) > 0 && sc(mk(2, d3)) < sc(mk(2, new Date(n0 + 9 * 864e5))) && sc(mk(2, d3)) > 800 && sc(mk(20, new Date(n0 + 3 * 864e5))) > 900);
}
{   // 나를 콕 집은 부탁(이름은 지어낸 것)
  const g = { my: '홍길동', id: 'me' }, m = (b, o) => Object.assign({ b, se: 'ask@kortek.co.kr', to: 'me@kortek.co.kr', w: '박요청', sj: '견본' }, o);
  ok('나를 부르며 부탁한 글', I.calledMe(g, m('안녕하세요. 홍길동 책임님, 아래 표의 품목을 어디서 쓰는지 알 수 있을까요? 감사합니다.')) && I.calledMe(g, m('2. 김하나/홍길동책임, : 부자재 1종 추가되었습니다. 비용 업데이트 해서 전달해 주시기 바랍니다.')));
  ok('참고만 바라거나 다른 분께 한 부탁은 아니다', !I.calledMe(g, m('홍길동 책임님, 자료 첨부합니다. 참고 부탁드립니다. 감사합니다.')) && !I.calledMe(g, m('김하나 책임님, 일정 확인 부탁드립니다.')) && !I.calledMe(g, m('홍길동 책임님 확인 부탁드립니다.', { mine: true })));
  ok('시스템이 내 품목을 적어 보낸 요청', I.sysAsk(g, m('담당하신 품목의 계획일을 확인 요청드립니다. 111222 견본 333444 견본', { se: 'sys@kortek.co.kr' })) === 2 && !I.sysAsk(g, m('확인 요청드립니다. 111222', { se: 'sys@kortek.co.kr', to: 'me@kortek.co.kr, a1@kortek.co.kr' })));
  ok('표 머리글에서 항목 — 아는 칸만 채운다', I.dueCols('작성 예시\nNO │ 이름 │ 목적 │ 부서\n1 │ 가 │ 나 │ 다').join() === '이름,목적,부서' && I.known('담당자', g, {}, '') === '홍길동' && I.known('부서', g, { dept: '견본팀' }, '') === '견본팀' && I.known('개발 목적', g, {}, '') === '');
}
{   // 첫 인사 모양
  const w = '안녕하십니까 홍길동 입니다. 김하나 책임님 !\n본문';
  ok('첫 줄을 늘 쓰는 모양으로', ['안녕하십니까홍길동 입니다. 김하나 책임님 !\n본문', '김하나 책임님, 안녕하십니까 홍길동 입니다.\n본문', '안녕하십니까. 홍길동 입니다. 김하나 책임님!\n본문', '안녕하십니까 홍길동 입니다.\n김하나 책임님 !\n본문'].every(s => I.greet(s, '홍길동') === w));
  ok('본문·영문·모르는 모양은 건드리지 않는다', I.greet('Hi Kim,\nthanks', '홍길동') === 'Hi Kim,\nthanks' && I.greet('안녕하십니까 홍길동 입니다.\n김하나 책임님께서 주신 자료를 봤습니다.', '홍길동') === '안녕하십니까 홍길동 입니다.\n김하나 책임님께서 주신 자료를 봤습니다.');
}
ok('안 본 자료를 봤다고 쓰지 않는다', I.gotIt('로그파일과 결과는 확인하였으며,\n다음') === '로그파일과 결과는 잘 받았습니다.\n다음' && I.gotIt('사양서와 단가 내용 확인했습니다.') === '사양서와 단가 내용 잘 받았습니다.' && I.gotIt('일정을 확인했습니다.') === '일정을 확인했습니다.');
{   // 이름은 지어낸 것 — 단체 주소로 받은 팀장은 '아직' 에 세지 않고, "수정 없음" 도 답한 것
  W.tabData = { addressBook: [{ name: '홍길동', email: 'me@kortek.co.kr', dept: '견본팀' }, { name: '김하나', email: 'a1@kortek.co.kr', dept: '견본팀' }, { name: '최팀장', email: 'ld@kortek.co.kr', dept: '견본팀', title: '팀장' }, { name: '이두리', email: 'a2@kortek.co.kr', dept: '견본팀' }, { name: '견본팀', email: 'team@kortek.co.kr', dept: '견본팀' }, { name: '박요청', email: 'ask@kortek.co.kr', dept: '다른팀' }, { name: '정참조', email: 'cc@kortek.co.kr', dept: '다른팀' }] };
  const n0 = Date.now(), nx = new Date(n0 + 6 * 864e5), mk = (d, se, to, b, mine, cc) => ({ t: n0 - d * 864e5, sj: '[자료 요청] 견본 준비', se: se + ' <' + se + '@kortek.co.kr>', to, cc: cc || '', w: se, mine: !!mine, ps: [], m: { body2000: b }, b });
  const D = I.dues({ T: { k: [mk(4, 'ask', 'me@kortek.co.kr', '자료를 ' + (nx.getMonth() + 1) + '/' + nx.getDate() + '까지 회신 부탁드립니다.'), mk(3, 'me', 'team@kortek.co.kr', '업데이트 부탁드립니다', 1, 'cc@kortek.co.kr'), mk(2, 'a1', 'me@kortek.co.kr', '업데이트 없음')] }, R: {}, id: 'me', my: '홍길동', S: [], AD: {}, F: {} }, new Date(new Date().setHours(0, 0, 0, 0)).getTime(), { seen: {} }, { done: 0 }, []);
  ok('취합 — 팀장·참조는 안 세고 "업데이트 없음" 은 답한 것', D[0].deleg.miss.join() === '이두리' && D[0].deleg.ans.length === 1);
}
ok('여러 건을 한 번에 건너뛰기', I.manySkip('2번 3번 건너뛰어').join() === '2,3' && I.manySkip('1번하고 4번은 모두 건너뛰어줘').join() === '1,4' && I.manySkip('2, 3번 건너뛰어').join() === '2,3' && !I.manySkip('3번 고쳐줘: 2번처럼').length);
ok('메일을 보낸 본인에게는 넘기지 않는다', I.forward(FG, { ...FC, x: { b: '공유해 주세요', se: '홍길동 <a@kortek.co.kr>' } }, '홍길동').self === '홍길동' && /님께 넘기기/.test(I.forward(FG, FC, '홍길동').why));
{   // 성적 — 종류와 숫자만
  const h = I.howSent; ok('그대로·빈칸만 채움·고침을 가른다', h('가나다', '가나다').how === 'asis' && h('안녕\n[확인 필요: 일정]\n끝', '안녕\n1/5 입니다.\n끝').how === 'filled' && h('일정을 확인해 주세요', '수량을 확인해 주세요').how === 'edited');
  ok('고친 비율은 많이 고칠수록 크다', h('일정을 확인해 주시기 바랍니다', '일정을 확인해 주시기 바랍니다!').pct < h('일정을 확인해 주시기 바랍니다', '도면 보냅니다').pct);
  const t = I.score({ reply: { asis: 2, filled: 1, edited: 1, chg: 30, skip: 0 }, apv: { asis: 1, edited: 0, skip: 1 } }); ok('성적표 — 옛 기록도 셈이 된다', /답장 \| 4 \| 2 \| 1 \| 1 \| 30% \| 0 \| 75%/.test(t) && /결재 문의 \| 2 \| 1 \| 0 \| 0 \| - \| 1 \| 50%/.test(t) && !/NaN|undefined/.test(t));
  ok('합칠 때 새 숫자도 남는다', I.merge({ seen: {}, cnt: { reply: { filled: 2, chg: 30 } }, style: [], at: 1 }, { seen: {}, cnt: { reply: { asis: 1 } }, style: [], at: 2 }).cnt.reply.filled === 2);
}
{   // 밖으로 나가는 글(회사 이름은 지어낸 것)
  const G = { id: 'me', my: '홍길동', AD: { a: { 'x@samplecorp.com': 1 }, b: { 'y@otherfirm.com': 1 } } }, c = (to, body, x) => ({ kind: 'reply', to, cc: '', subject: 'RE: 견본', body, x: Object.assign({ se: to, to: 'me@kortek.co.kr', cc: '', b: '일정 알려 주세요', sj: '견본', t: Date.now() }, x) });
  ok('사내 말·다른 회사 이름을 알린다', I.leak(G, c('x@samplecorp.com', '원가 때문에 Otherfirm 부품으로 바꿉니다')).join() === '원가,otherfirm');
  ok('사내로 가는 글·상대가 먼저 쓴 말은 알리지 않는다', !I.leak(G, c('a1@kortek.co.kr', '원가 자료입니다')).length && !I.leak(G, c('x@samplecorp.com', '단가 회신드립니다', { b: '단가 부탁드립니다' })).length && !I.leak(G, c('x@samplecorp.com', '일정은 다음과 같습니다')).length);
  ok('영어 — 근거 없는 확인 중 약속을 뺀다', I.enNo('Hi A,\nThank you.\nWe are checking again on our side and will update you.\nBest') === 'Hi A,\nThank you.\n\nBest' && I.enNo('안녕하십니까. We are checking it.') === '안녕하십니까. We are checking it.');
  ok('영어 빈칸에 한국어 답을 넣지 않는다', !I.options('상태 | 출하했습니다. | 준비 중입니다.', 'Hi,\n[확인 필요: 상태]\nBest', '').length);
  ok('순서로 부르는 말', I.norm9('첫 번째 보내기 전에 고쳐줘').replace(/\s+/g, ' ') === '1번 고쳐줘' && /^2번\s*건너뛰어/.test(I.norm9('두 번째 건너뛰어')) && I.norm9('더 짧게') === '더 짧게');
}
{   // 급한 순서와 되풀이(이름은 지어낸 것)
  const g = { my: '홍길동', id: 'me', T: {}, R: {} }, c = (b, age, o) => ({ kind: 'reply', key: 'k' + b + age, age, work: ['', 0, 20], x: Object.assign({ b, se: 'a1@kortek.co.kr', to: 'me@kortek.co.kr, a2@kortek.co.kr', cc: '', w: '김하나' }, o) });
  ok('이름을 부른 부탁이 그냥 온 것보다 앞', I.urge(g, c('홍길동 책임님, 확인 부탁드립니다.', 5)) > I.urge(g, c('확인 부탁드립니다.', 5)));
  ok('같은 글이면 새 것이 앞 — 오래됐다고 올리지 않는다', I.urge(g, c('확인 부탁드립니다.', 1)) > I.urge(g, c('확인 부탁드립니다.', 10)) && I.urge(g, c('확인 부탁드립니다.', 10)) > I.urge(g, c('확인 부탁드립니다.', 20)));
  ok('밖의 사람이 걸리면 앞', I.urge(g, c('확인 부탁드립니다.', 5, { cc: 'x@samplecorp.com' })) > I.urge(g, c('확인 부탁드립니다.', 5)));
  const M = { shown: {} }, day = 864e5, k = { key: 'k1', score: 60 }; I.count([k])(M); I.count([k])(M); const id = Object.keys(M.shown)[0];
  ok('하루에 여러 번 봐도 한 번, 열쇠에 제목이 안 남는다', M.shown[id].n === 1 && !/k1/.test(id));
  M.shown[id].n = 3; ok('세 번 나온 것은 뒤로', I.stale({ key: 'k1', score: 60 }, M).score === 20 && I.stale({ key: 'k1', score: 60 }, M).many === 3);
  ok('기한이 남은 것·계속 보기로 한 것은 그대로', I.stale({ key: 'k1', score: 60, dleft: 2 }, M).score === 60 && (M.shown[id].keep = 1) && I.stale({ key: 'k1', score: 60 }, M).score === 60);
}
ok('앱이 모르는 사실을 묻는 빈칸은 고를 답이 없다', I.fact('[확인 필요: 모델별 사용처]') && I.fact('[확인 필요: ABC270XYZ01]') && !I.fact('[확인 필요: 협의 가능 여부]') && !I.fact('[확인 필요: 보유 수량]'));
ok('첫 인사가 빠졌거나 직함을 붙인 글도 같은 모양으로', I.greet('김하나 팀장님 !\n본문', '홍길동') === '안녕하십니까 홍길동 입니다. 김하나 팀장님 !\n본문' && I.greet('안녕하십니까 홍길동 책임입니다. 김하나 책임님!\n본문', '홍길동') === '안녕하십니까 홍길동 입니다. 김하나 책임님 !\n본문');
ok('안내용 표는 적어 달라는 항목이 아니다', !I.dueCols('금액이 바뀐 제품이 있으면 회신 바랍니다.\n구분 │ 비용 │ 반영\n가 │ 1 │ 2').length);
ok('첨부를 보고 답하라는 말만 — 보안 안내문은 아니다', I.attSay('자료 드립니다.\n첨부 파일 확인 및 회신 부탁드립니다.') === '첨부 파일 확인 및 회신 부탁드립니다.' && !I.attSay('일정 확인 부탁드립니다.\n이 메시지 및 첨부파일은 지정된 수신인만을 위한 것입니다.') && !I.attSay('첨부합니다.\n감사합니다.\n좋은 하루 되십시요.\n끝.\n확인 부탁드립니다.'));
ok('본문 그림은 첨부가 아니다', I.attFiles([{ name: 'image001.png' }, { name: '시험표.xlsx' }, { name: 'clipboardImage.png' }, { name: 'image.png' }]).join() === '시험표.xlsx');
{ const t = +new Date(2026, 11, 10, 9), d = (s) => { const v = I.vowed(s, t); return v ? new Date(v.d).getMonth() + 1 + '/' + new Date(v.d).getDate() : ''; };
  ok('상대가 스스로 적은 날', d('도면은 12/15 까지 보내드리겠습니다.') === '12/15' && d('변경 건은 차주 중 올리도록 하겠습니다.') === '12/18' && d('내일 회신드리겠습니다.') === '12/11');
  ok('부탁·끝난 일·날 없는 말은 약속이 아니다', !d('12/15 까지 회신 부탁드립니다.') && !d('12/9 에 완료했습니다.') && !d('확인 후 회신드리겠습니다.') && !d('12/15 까지 주시면 감사하겠습니다.'));
  ok('업체가 적는 발송·소요 말도 약속이다', d('추가 100개 진행건은 차주 월요일 발송가능합니다.') === '12/14' && d('잔여분은 2주정도 소요될것 같습니다') === '12/24' && d('3일 이내 출고 가능합니다') === '12/13' && d('자재 차주 입고예정 입니다') === '12/18');
  ok('옮겨 적을 때 인사는 뺀다', I.vowed('\u200b안녕하십니까 추가 100개는 차주 월요일 발송가능합니다.', t).s === '추가 100개는 차주 월요일 발송가능합니다');
  ok('요일을 적었으면 그 요일', d('다음 주 화요일까지 전달하도록 하겠습니다') === '12/15' && d('금주 금요일에 보내겠습니다') === '12/11');
  ok('꾸미는 말·날짜를 기간으로 읽지 않는다', d('내일 발송 예정인 견본에 적용합니다') === '' && d('15일 입고 가능합니다') === '' && d('2주 소요되었습니다') === '');
  ok('옮겨 적을 때 부르는 말은 뺀다', I.vowed('홍길동 책임매니저님, 변경 건은 차주 중 올리겠습니다.', t).s === '변경 건은 차주 중 올리겠습니다'); }
{
  ok('퇴근 전 정리·답 안 한 메일·내일 첫 일', ['퇴근 전에 오늘 처리한 거 정리해줘', '퇴근 준비하자', '하루 마무리해줘', '오늘 업무 마무리하자'].every((q) => A.close.test(q)) && ['답 안 한 메일 마무리하자', '답장 못 한 메일 처리해줘', '회신 안 한 메일 답장 써줘'].every((q) => A.mail.test(q)) && ['내일 첫 일은 뭐야?', '내일 제일 먼저 할 일 알려줘'].every((q) => A.first.test(q)));
  ok('묻는 말·노트·회의는 가로채지 않는다', !['퇴근 시간이 언제야?', '오늘 마무리 회의 준비해줘', '하루 정리 노트 써줘'].some((q) => A.close.test(q)) && !['답 안 한 메일 있어?', '답장 안 한 메일 보여줘'].some((q) => A.mail.test(q)) && !['내일 할 일 뭐야?', '내일 첫 회의 몇 시야?'].some((q) => A.first.test(q)));
  const s = I.sentList([{ mine: 1, t: 200, to: 'a@sample.com', sj: '하나' }, { mine: 1, t: 210, to: 'a@sample.com', sj: '하나' }, { mine: 1, t: 50, to: 'a@sample.com', sj: '어제' }, { t: 300, to: 'b@sample.com', sj: '받은 것' }], null, 100);
  ok('오늘 보낸 것만, 못 읽은 것은 못 읽었다고', /보낸 메일 1 · 올린 결재 확인 못 함/.test(s) && /하나/.test(s) && !/어제|받은 것/.test(s)); }
ok('멈춘 결재·팀 취합 말', ['내가 올린 결재 어디서 멈췄어?', '내가 올린 결재 현황 알려줘', '두 달 넘은 결재는 어떻게 할까?'].every((q) => A.apv.test(q)) && ['팀에 부탁한 자료 누가 냈어?', '취합 현황 알려줘'].every((q) => A.team.test(q)) && A.again.test('안 낸 사람한테 다시 물어봐줘') && A.sheet.test('모인 답 한 장으로 정리해줘'));
ok('기안 작성·남의 결재·다른 자료는 가로채지 않는다', !['내가 올린 결재 현황 기안 써줘', '결재할 문서 있어?', '결재 올려줘'].some((q) => A.apv.test(q)) && !['고객에게 부탁한 자료 누가 냈어?', '팀 일정 알려줘'].some((q) => A.team.test(q)));
ok('미루는 말의 번호', I.manyLater('2번 3번은 내일 할게').join() === '2,3' && I.manyLater('1번 다음 주로 미뤄줘').join() === '1' && !I.manyLater('내일 2시 회의 잡아줘').length && !I.manyLater('2번 메일 내일까지 답장 써줘').length);
ok('미룬 것은 그날 다시, 건너뛴 것은 이레 뒤', I.hid({ how: 'later', at: 1, until: 100 }, 50) && !I.hid({ how: 'later', at: 1, until: 100 }, 100) && I.hid({ how: 'asis', at: 1 }, 9e12) && !I.hid({ how: 'skip', at: 0 }, 9e12) && !I.hid(undefined, 1));
ok('번호 뒤의 시키는 말', ['1번 그분한테 문의 메일 써줘', '1번 답장 써줘', '3번은 빼줘', '1번 그 사람한테 보내줘', '2번 고쳐줘: 더 짧게'].every((q) => I.VERB.test(q)) && !['1번이랑 같은 문제가 있었던 제품 찾아줘', '2번 담당자 누구야'].some((q) => I.VERB.test(q)));
ok('목록을 안 띄웠으면 번호를 받지 않는다', g.owns('1번 답장 써줘') === false);
ok('목록을 만드는 말은 언제나 이 파일 것', ['답 안 한 메일 마무리하자', '내가 올린 결재 어디서 멈췄어?', '팀에 부탁한 자료 누가 냈어?', '퇴근 준비하자', '오늘 할 일 준비해줘'].every((q) => g.owns(q) === true) && !['결재할 문서 있어?', '이번 주 팀이 한 일 정리해줘'].some((q) => g.owns(q)));
ok('할 일을 찾아 초안까지 써 달라는 말', ['내가 지금 처리해야 할 일 찾아서 초안까지 써줘', '처리할 일 찾아서 초안 써줘', '밀린 일 대신 준비해줘', '급한 일 골라서 초안 써줘', '해야 할 업무 모아서 미리 준비해줘'].every((q) => A.ask.test(q) && g.owns(q)));
ok('묻기만 하는 말·한 건을 가리킨 말은 아니다', !['지금 처리해야 할 일 뭐야?', '밀린 일 보여줘', '밀린 업무 있어?', '1번 처리할 일 초안 써줘', '회의에서 처리할 일 정리해줘', '급한 메일 초안 써줘', '밀린 일 정리해줘'].some((q) => A.ask.test(q)));
ok('올려야 할 기안을 묻는 말', ['내가 올려야 할 기안 뭐 있어?', '올려야 할 기안 있어?', '올릴 기안 보여줘', '기안 올려야 할 거 찾아줘', '작성해야 할 품의 뭐 남았어?'].every((q) => g.owns(q) === true) && !['올릴 기안 초안 써줘', '기안 작성해줘', '내 기안 어디까지 갔어?', '임시저장한 기안 보여줘', '1번 기안 작성해줘', '견본 의뢰서 기안 써줘'].some((q) => g.owns(q)));
{ const N = Date.now(), m = (b, o) => Object.assign({ t: N - 5 * 864e5, sj: '견본 목록 ' + b.slice(0, 14), w: '김견본', b }, o), F = (b, o, d) => I.formAsks([m(b, o)], d || [], '홍길동', N);
  ok('기안을 올려 달라는 부탁만', F('안녕하세요. 대상이 있으면 내일까지 상신해 주시기 바랍니다.').length === 1 && F('홍길동 책임님. 기안서 상신 부탁드립니다.').length === 1 && F('팀별로 취합해서 기안서 상신 요청드립니다').length === 1);
  ok('이미 올렸거나 올리겠다는 말·남에게 한 부탁·내가 쓴 것·오래된 것은 뺀다', ['의뢰서를 상신한 바, 확인 부탁드립니다.', '의뢰서 상신드린바, 확인 부탁드립니다.', '내일 상신 예정입니다. 확인 바랍니다.', '김견본 매니저님. 등록 기안 상신바랍니다.', '제가 상신하겠습니다.'].every((b) => F(b).length === 0) && !F('기안서 상신 요청드립니다', { mine: 1 }).length && !F('기안서 상신 요청드립니다', { t: N - 60 * 864e5 }).length);
  ok('부른 사람이 두 문장 앞에 있어도 남에게 한 부탁', !F('김견본 책임님 . 아래 부품 제작 예정인가요 ? 일정 감안하여 의뢰서 기안 상신 부탁 드립니다').length && F('김견본 책임님, 검토 완료했습니다. 견본1팀 & 견본2팀 작업 완료했습니다. 승인 받은 모델은 상신 부탁드립니다').length === 1);
  ok('방법을 알려 준 말은 부탁이 아니다', !F('여기만 바꾸어 상신 하시면 됩니다').length && F('홍길동 책임. 상자 기안하시고 마무리하세요').length === 1);
  ok('달을 넣어 물어도', ['1월에 올려야 할 결재 뭐 있어', '다음 주에 올려야 할 기안 있어?'].every((q) => g.owns(q) === true));
  {   // 시킨 기안에 적을 것 — 모두 지어낸 것
    const me = m('홍길동 책임. 별도 전용 상자 기안하시고, 뚜껑은 재활용', { sj: 'RE: 이동 선반 제작', to: '' }), o = I.formAsks([me], [], '홍길동', N)[0], C = [{ l: '신청자/사용자', v: '홍길동/견본팀' }, { l: '요청유형', v: '지급', o: ['지급', '대여'] }, { l: '품목', v: '나무 상자' }, { l: '용도', v: '전시용' }, { l: '필요사유', v: '전시 준비' }, { l: '작성부서', v: '견본팀' }];
    ok('시킨 말에서 물건을 안다', I.prepItem(me.b) === '상자' && I.prepItem('미상신 과제는 기안 상신을 진행하여') === '');
    ok('적을 것을 묻는 말만 받는다', ['전용 상자 기안 뭐 적어야 해', '상자 기안 준비해줘', '상자 품의에 뭘 써야 해'].every(I.prepQ) && !['상자 기안 메일 써줘', '원자재 코드 기안 준비해줘', '올려야 할 기안 알려줘', '회의 준비해줘'].some(I.prepQ));
    const own = I.prepOwn([m('안녕하십니까홍길동 입니다. 도견본 팀장님 ! 물건을 덜 잃기 위해 이동 선반을 만들고자 합니다. 탑재할 것: 큰 상자, 작은 공구와 나머지 것들입니다.', { t: N - 5, mine: true }), m('상자 크기가 클 수도 있어 높이를 키우면 좋겠습니다.', { t: N - 2, mine: true })], '상자'), t = I.prepSay(o, '상자', { id: 1, mine: true, w: '홍길동', date: '2030-01-02', title: '상자 구매 건', form: '견본 요청서' }, C, own, '홍길동');
    ok('아는 것만 채우고 모르는 칸은 빈칸', /\| 신청자\/사용자 \| 홍길동\/견본팀 \| 홍길동\/견본팀 \|/.test(t) && /\| 품목 \| 나무 상자 \| （빈칸） \|/.test(t) && /지급 \/ 대여 중 고르기/.test(t) && /이동 선반용/.test(t) && !/작성부서/.test(t) && /빈칸 2곳/.test(t));
    ok('사유와 사양은 내가 쓴 글에서', own.length === 3 && /^물건을 덜 잃기 위해/.test(own[0].s) && /크기가 클 수도/.test(own[2].s));
    ok('지난 문서가 없으면 없다고 한다', /지난 문서를 찾지 못했습니다/.test(I.prepSay(o, '상자', {}, [], [], '홍길동')));
    const an = m('미상신 과제는 기안 상신 부탁드립니다', { sj: '실적 요청 (기한 : ~ 3/9(수) 16시)', se: '라견본 <ra@kortek.co.kr>', t: N - 3 * 864e5 }), rp = m('첨부 회신 드립니다', { sj: 'RE: 실적 요청 (기한 : ~ 3/9(수) 16시)', mine: true, to: 'ra@kortek.co.kr', t: N - 864e5 });
    ok('이미 회신한 안내는 그렇게 적는다', /에 회신함/.test(I.formSay(I.formAsks([an, rp], [], '홍길동', N), [], [], N + 90 * 864e5))); }
  { const D = 864e5, me = m('도견본 책임. 견적 받아 보세요. 홍길동 책임. 별도 전용 상자 기안하시고, 뚜껑은 재활용. 감사합니다', { sj: '이동 선반 제작', to: '' }), L = I.formAsks([me, m('미상신 과제는 기안 상신 부탁드립니다', { sj: '30년3월 과제 실적 요청의 건 (기한 : ~ 3/9(수) 16시)', t: N - D }), m('미상신 과제는 기안 상신 부탁드립니다', { sj: '30년2월 과제 실적 요청의 건 (기한 : ~ 2/9(수) 16시)', t: N - 30 * D }), m('필요하신 경우 명일까지 상신해 주시기 바랍니다', { sj: '코드 생성 안내', t: N - 6 * D })], [], '홍길동', N), t = I.formSay(L, [], [{ sj: '견본 보고서', w: '라견본' }], new Date(N).setHours(0, 0, 0, 0));
    ok('나를 부른 지시를 먼저, 달마다 오는 안내는 새것만', L.length === 3 && L.filter((o) => o.me).length === 1 && /직접 올리라고 한 기안은 1건/.test(t) && t.indexOf('전용 상자 기안하시고') < t.indexOf('여러 분께 돌린') && !/30년2월/.test(t) && /찾지 못했습니다/.test(t));
    ok('기한이 지난 안내는 뒤에, 결재할 것은 따로', t.indexOf('기한이 지난 안내') > 0 && t.indexOf('코드 생성 안내') > t.indexOf('기한이 지난 안내') && /내가 결재할 것\*\*\(남이 올린 것\)\n- 견본 보고서 \(라견본 님\)/.test(t)); }
  ok('다른 한 분에게만 간 메일은 뺀다', !I.formAsks([m('기안서 상신 부탁드립니다', { to: 'other@example.com' })], [], '홍길동', N, 'hong').length && I.formAsks([m('기안서 상신 부탁드립니다', { to: 'other@example.com', cc: 'hong@example.com' })], [], '홍길동', N, 'hong').length === 1);
  ok('그 뒤에 올린 같은 종류의 기안을 알려 준다', F('정식승인원 상신 요청드립니다.', { sj: '가승인원 자재 확인' }, [{ docNum: 'A-9', id: 9, drafterName: '홍길동', status: '진행', formName: '원자재 승인 결과서', title: '견본 자재', draftedAt: new Date(N - 2 * 864e5).toISOString() }])[0].after.num === 'A-9' && F('정식승인원 상신 요청드립니다.', { sj: '가승인원 자재 확인' }, [{ docNum: 'A-8', id: 8, drafterName: '홍길동', status: '완료', formName: '원자재 승인 결과서', title: '견본 자재', draftedAt: new Date(N - 9 * 864e5).toISOString() }])[0].after === null); }
{ const N = +new Date(2026, 11, 28, 10), at = (y, mo, d) => +new Date(y, mo - 1, d), M = (b, o) => Object.assign({ t: N - 5 * 864e5, sj: '견본', w: '김견본', se: '김견본 <a@example.com>', b }, o), W = (b, o) => (I.awayOf([M(b, o)])['a@example.com'] || []).map((f) => [f.a, f.b, f.w]);
  const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  ok('출장·연차 기간을 읽는다', eq(W('제가 1/4~1/12일까지 해외 출장 예정입니다'), [[at(2027, 1, 4), at(2027, 1, 12), '출장']]) && eq(W('출장으로 1/4(월) ~ 1/13(수) 부재 중이오니 다른 분께 문의 바랍니다.'), [[at(2027, 1, 4), at(2027, 1, 13), '부재']]) && eq(W('12월 16일 수요일 ~ 12월 18일 금요일 해외 출장입니다.'), [[at(2026, 12, 16), at(2026, 12, 18), '출장']]));
  ok('한 문장에 둘, 연도를 앞에 적은 것', eq(W('12.24일 ~12.31일 까지 계획 연차 27.1.4일 ~ 27.1.9일까지 출장 이라 대응이 어렵습니다'), [[at(2026, 12, 24), at(2026, 12, 31), '연차'], [at(2027, 1, 4), at(2027, 1, 9), '출장']]));
  ok('팀 전체 연차·남의 출장·출장이 아닌 기간은 뺀다', !W('12/28~31일까지 시제품팀 일괄 연차사용 예정입니다').length && !W('홍길동 책임 11월 11일~13일 출장').length && !W('시험 기간은 1/4~1/12 입니다').length && !W('1/4~1/12 출장', { mine: 1 }).length);
  ok('대신 문의할 분의 이름은 상관없고, 남의 일정을 전한 메일은 뺀다', W('해외 출장으로 1/4(월) ~ 1/13(수) 부재 중이오니, 홍길동 매니저에게 문의해 주시기 바랍니다.').length === 1 && !W('아래 기간에는 개발 담당자께서 연차와 해외출장으로 대응이 어렵습니다.\n-. 계획 연차: 2026년 12월 24일 ~ 31일\n-. 출장: 2027년 1월 4일 ~ 9일').length);
  const two = I.awayOf([M('1.4일 ~ 1.9일까지 출장입니다', { t: N - 9 * 864e5 }), M('1.4 ~ 1.13일까지 출장이 예정 되어 있습니다')])['a@example.com'];
  ok('다시 적은 기간은 나중 것', two.length === 1 && two[0].b === at(2027, 1, 13));
  { const d9 = new Date(Date.now() + 4 * 864e5), e9 = new Date(Date.now() + 8 * 864e5), f9 = (d) => (d.getMonth() + 1) + '/' + d.getDate(), g8 = { T: { a: [Object.assign(M(f9(d9) + ' ~ ' + f9(e9) + ' 출장입니다'), { t: Date.now() - 864e5 })] } }, c8 = { kind: 'nudge', sj: '제목', why: '회신 요청', who: '가견본', t: Date.now() - 864e5 };
    ok('곧 자리를 비우는 분의 일은 할 일 줄에도 적는다', /✈️ .*출장$/.test(I.todoLine(g8, { ...c8, to: 'a@example.com' })) && !/✈️/.test(I.todoLine(g8, { ...c8, to: 'b@example.com' }))); }
  const G = { T: { a: [M('1/4 ~ 1/13 출장입니다')] } }; ok('부탁의 기한 안에 겹칠 때만', /1\/4~1\/13 출장/.test(I.awayText({ to: 'a@example.com, b@example.com', due: at(2027, 1, 12) }, G, N)) && I.awayText({ to: 'b@example.com', due: at(2027, 1, 12) }, G, N) === '' && I.awayText({ to: 'a@example.com' }, G, at(2026, 12, 10)) === '' && I.awayText({ to: 'a@example.com' }, G, at(2027, 1, 14)) === ''); }
{ const x = (t, ps, o) => Object.assign({ t, sj: '견본', se: 'a@example.com', w: '김견본', to: '', cc: '', b: 'x', ps, m: ps.length ? {} : null }, o), T = { a: [x(1, ['P1']), x(2, [], { part: 1 }), x(3, ['P2'])], b: [x(4, [], { part: 1 })], c: [x(5, [], { card: 1, guess: 'P1' }), x(6, [], { card: 1, guess: 'P2' })], d: ['P1', 'Q1', 'Q2', 'Q3', 'Q4'].map((p, i) => x(10 + i, [p])).concat([x(20, [], { part: 1 })]) }, L = I.mailsIn(T, 'P1');
  ok('프로젝트 메일에 편지함 답을 같은 고리로 잇는다', L.map((y) => y.t).join() === '10,5,2,1' && L[2].by === 'thread' && L[2].many === 2 && L[2].src === 'box' && L[1].by === 'guess' && L[3].by === 'own');
  ok('다른 프로젝트 메일·고리를 모르는 편지함 메일·여러 프로젝트 공통 고리는 안 넣는다', ![3, 4, 6, 20].some((t) => L.some((y) => y.t === t)) && I.mailsIn(T, 'P1', 5).length === 2);
  const T2 = { a: [x(1, ['P1'], { sj: '[JIRA 알림] (ABCDE-4) 견본' }), x(2, [], { se: 'postmaster@example.com', sj: '[JIRA 알림] (ABCDE-4) 견본', part: 1 })], b: [x(3, [], { sj: 'Re: [JIRA 알림] (ABCDE-4) 견본 - 개선요청', part: 1 }), x(4, [], { sj: 'Re: (ABCDE-41) 견본', part: 1 })] };
  ok('이슈 번호가 같으면 제목이 달라도 잇고, 반송 알림은 뺀다', I.mailsIn(T2, 'P1').map((y) => y.t + y.by).join() === '3issue,1own'); }
ok('이름을 댄 재촉 말', ['김견본 책임님한테 재촉 메일 써줘', '김견본한테 답 달라고 메일 써줘', '김견본 매니저님께 다시 물어봐줘', '김견본 책임매니저님한테 부탁한 거 재촉해줘'].every((q) => g.owns(q) && A.poke.exec(q)[2] === '김견본') && !['김견본 책임님한테 재촉해도 될까?', '안 낸 사람한테 다시 물어봐줘', '김견본 책임님한테 메일 써줘', 'ABCDE-3 담당자한테 재촉 메일 써줘'].some((q) => A.poke.test(q) && !A.again.test(q)));
{ const sg = (b, one) => I.pokeSeg(b, '김견본', one);
  ok('그분께 부탁한 부분만', /도면 점검/.test(sg('안녕하세요. 이보기 책임님! 견적 회신 부탁드립니다. 김견본 책임님! 도면 점검 부탁드립니다.')) && !/견적/.test(sg('안녕하세요. 이보기 책임님! 견적 회신 부탁드립니다. 김견본 책임님! 도면 점검 부탁드립니다.')));
  ok('부탁이 아닌 말은 아니다', !['김견본 책임님! 도면 공유 드립니다. 업무 참조 부탁드립니다. 수고하세요.', '김견본 책임님! 문제가 있는 경우 말씀해 주세요.', '김견본 책임님! 하기 회신 드립니다.', '이보기 책임님! 회신 부탁드립니다.'].some((b) => sg(b, true)) && !!sg('도면 변경 부탁합니다.', true) && !sg('도면 변경 부탁합니다.', false));
  const now = Date.now(), H = 864e5, mk = (o) => Object.assign({ sj: '견본', to: 'x@example.com', cc: '', w: '', ps: [], m: null }, o), me9 = 'me@example.com', kim = 'kim@example.com', ask9 = '김견본 책임님! 도면 점검 부탁드립니다.';
  const G9 = { id: 'me', my: '나견본', AD: {}, R: {}, F: {}, S: [], T: { a: [mk({ k: 'a', t: now - 5 * H, se: me9, mine: true, b: ask9 })], b: [mk({ k: 'b', t: now - 5 * H, se: me9, mine: true, b: ask9 }), mk({ k: 'b', t: now - 4 * H, se: kim, b: '네' })], c: [mk({ k: 'c', t: now - 5 * H, se: me9, mine: true, b: ask9 }), mk({ k: 'c', t: now - 4 * H, se: 'lee@example.com', b: '네' })], d: [mk({ k: 'd', t: now - 40 * H, se: me9, mine: true, b: ask9 })] } }, L9 = I.pokeOf(G9, kim, '김견본', now);
  ok('그분이 답한 것·오래된 것은 빼고, 다른 분만 답한 것은 남긴다', L9.map((c) => c.k).sort().join() === 'a,c');
  ok('펼친 카드가 쓰는 값이 있다', L9.every((c) => c.work && c.work[0] && c.who === '김견본' && c.to === kim)); }
{
  const TG = { my: '홍길동', id: 'hong', AD: {}, T: {} }, mk = (o) => Object.assign({ t: 1, sj: '견본 시험', b: '확인 부탁드립니다.', cc: '', w: '', ps: [], mine: 0 }, o), th = (x, L) => W._pmAgent._in.theirs(TG, x, L);
  const x = mk({ se: 'kim@a.co', to: '이견본 <lee@b.com>' }), y = mk({ t: 2, se: '이견본 <lee@b.com>', to: 'kim@a.co' });
  ok('받은 분이 답한 남의 메일은 내 답장에서 뺀다', th(x, [x, y]) === y);
  ok('받은 분이 아직 답하지 않았거나 다른 분이 답했으면 둔다', !th(x, [x]) && !th(x, [x, mk({ t: 2, se: 'park@c.co', to: '' })]) && !th(x, [mk({ t: 0, se: 'lee@b.com', to: '' }), x]));
  ok('나에게 왔거나 나를 불러 부탁했으면 둔다', [{ to: 'lee@b.com, hong@a.co' }, { to: '홍길동/책임, lee@b.com' }, { to: 'lee@b.com', b: '홍길동 책임님, 도면 확인 부탁드립니다.' }].every((o) => { const z = mk(Object.assign({ se: 'kim@a.co' }, o)); return !th(z, [z, y]); }));
  ok('번호의 글을 보여 달라는 말', ['1번 자세히 보여줘', '1번 자세히', '1번 내용 보여줘', '1번 메일 내용 좀 보여줘', '1번 다시 보여줘', '1번은 어떤 내용이야?', '1번 뭐야?', '첫 번째 거 자세히 보여줘'].every((q) => /^1번 보여줘$/.test(W._pmAgent._in.norm9(q).trim())) && ['1번 원문 보여줘', '1번 고쳐줘: 좀 더 자세히', '1번 좀 고쳐줘', '1번 건너뛰어', '1번 다시 써줘', '1번 자세히 써줘'].every((q) => !/^1번 보여줘$/.test(W._pmAgent._in.norm9(q).trim())));
  ok('답할 메일을 처리해 달라는 말', ['답할 메일 처리해줘', '내가 답해야 할 메일 처리해줘', '회신해야 하는 메일 초안 써줘', '답장할 메일 전부 답장 써줘', '오늘 답할 메일들 좀 처리해줘'].every((q) => A.mail.test(q)) && !['답해야 할 메일 뭐 있어', '답할 메일 보여줘', '답해야 할 메일 있어?', '3번 메일 답장 써줘', '고객한테 답할 메일 써줘'].some((q) => A.mail.test(q)));
}
{ const a = (sj, b, part, to) => I.askAgain({ sj, b, part, to: to || 'hong@example.com', w: '김견본' }, { my: '홍길동', id: 'hong' });
  ok('다른 분께 한 부탁과 참조 요청은 세지 않는다', !a('Re: 이슈', '수신: 김견본, 이견본 매니저님 발신: 박견본 close 부탁드립니다.') && !a('Re: 이슈', '수신 : 이견본 매니저님 발신 : 박견본 선정 부탁 드립니다.') && !a('Re: 도면', '첨부하였습니다. 참조 요청 드립니다.') && !a('Re: 자료', '더 필요한 정보가 있으시다면 말씀부탁드립니다.') && !a('Re: 견적', '선정 부탁드립니다.', 0, 'lee@example.com'));
  ok('답장 제목에 남은 요청은 새 부탁이 아니다', !a('Re: 도면 확인 요청', '요청하신 파일 전달드립니다.') && !a('RE: 견적 검토 요청', '견적 회신드립니다. 업무 참고부탁드립니다.'));
  ok('본문의 부탁과 첫 메일의 제목은 그대로 받는다', a('Re: 도면', '라벨이 빠졌습니다. ECO 요청드립니다.') && a('Re: 견적', '적용을 검토해 주셨으면 합니다.') && a('Re: 일정', '일정확인을부탁드립니다.') && a('Re: 납기', '2주 걸립니다. 문제없을까요') && a('도면 검토 요청', '첨부합니다.') && a('Re: 도면 확인 요청', '안녕하세요', 1)); }
{ const c = (who, sj, state) => ({ who, sj, state: state || '' }), L = [c('김견본', '사용처 문의'), c('이시험', '명단 회신 요청'), c('박표본', '도면 문의 건'), c('이시험', '교정 결과 회신')], R = { L, cur: L[2] }, F = (q) => { const r = I.callRef(R, q); return !r ? null : r.n ? r.n + r.v.slice(0, 2) : r.many ? '?' + r.many.join('') : r.skip ? 'x' + r.skip.join('') : 'u' + r.undo.join(''); };
  ok('번호 없이 부르는 말', [['김견본 책임님 거 보여줘', '1보여'], ['김견본 거', '1보여'], ['박표본 님 메일 건너뛰어', '3건너'], ['김견본 님한테 보낼 답장 보여줘', '1보여'], ['사용처 건 보여줘', '1보여'], ['마지막 거 보여줘', '4보여'], ['맨 위 거 보여줘', '1보여'], ['아까 그거 보여줘', '3보여'], ['그거 고쳐줘: 더 짧게', '3고쳐'], ['이거 건너뛰어', '3건너'], ['이시험 매니저님 거 보여줘', '?24'], ['다 건너뛰어', 'x1234'], ['나머지는 다 건너뛰어', 'x124'], ['교정 결과 건 보여줘', '4보여']].filter((x) => F(x[0]) !== x[1]).map((x) => (console.log('   ', x[0], F(x[0])), x)).length === 0);
  ok('나머지를 내일로 미루는 말', ['나머지는 내일 할게', '나머지 다 내일 하자', '남은 건 내일 할게요', '전부 내일로 미뤄줘', '다 나중에 할게'].every((q) => (I.callRef(R, q) || {}).late === '내일' || (console.log('   ', q), false)) && I.callRef(R, '나머지는 다음 주에 할게').late === '다음 주' && !['내일 할 일 보여줘', '나머지 자재 내일 와?', '다 됐어?', '내일 다 끝나?'].some((q) => (I.callRef(R, q) || {}).late));
  ok('번호에 말투만 붙인 말', I.norm9('2번은 더 정중하게') === '2번 고쳐줘: 더 정중하게' && I.norm9('1번 메일 좀 더 짧게 써줘') === '1번 고쳐줘: 좀 더 짧게 써줘' && /^1번 보여줘/.test(I.norm9('1번 자세히 보여줘')) && I.norm9('2번 원문 보여줘') === '2번 원문 보여줘');
  { const D = (W.PM_AGENT || A).day, y = ['오늘 온 메일 중에 내가 바로 답할 수 있는 거 답장 다 써줘', '오늘 받은 메일 답장 초안 써줘', '오늘 온 메일에 다 답장해줘', '어제 온 메일 중에 답할 거 초안 만들어줘', '이번 주에 온 메일 회신 준비해줘', '오늘 새로 온 메일들 답장 좀 써줘', '12/22 온 메일 답장 써줘', '12월 22일에 받은 메일 중에 답할 거 답장 써줘', '지난주에 온 메일 회신 초안 만들어줘'], n = ['오늘 온 메일 뭐 있어?', '오늘 온 메일 요약해줘', '오늘 온 메일 답장 했어?', '김견본 님한테 온 메일 답장 써줘', '오늘 온 메일 2번 답장 써줘', '오늘 온 메일 번역해서 답변 자료 만들어줘', '답장 써줘', '오늘 회의 메일 써줘'];
    ok('그날 온 메일의 답장을 써 달라는 말', y.every((q) => D.test(q) || (console.log('    못 받음', q), false)) && !n.some((q) => D.test(q) && (console.log('    잘못 받음', q), true))); }
  { const G = { id: 'me', my: '박견본', T: {}, AD: {} }, m = (o) => Object.assign({ k: 'a', t: Date.now(), sj: '도면 문의', se: '김견본 <kim@example.com>', w: '김견본', to: 'me@example.com', cc: '', b: '도면 확인 부탁드립니다.', ps: [] }, o), DD = { all: [], sys: [], no: [], seen: () => false };
    ok('나에게 부탁한 글만 답장 거리', I.askedMe(G, m()) && !I.askedMe(G, m({ mine: 1 })) && !I.askedMe(G, m({ b: '따뜻한 연말 보내시길 바랍니다. 참조하시기 바랍니다.' })) && !I.askedMe(G, m({ sj: 'Delivery failure', b: 'Please refer to the below for details.' })) && I.askedMe(G, m({ b: '박견본 책임님. 영향이 없는지 확인 부탁드립니다. 좋은 하루 보내시길 바랍니다.' })) && !I.askedMe(G, m({ b: '일정 공유드립니다.' })) && !I.askedMe(G, m({ to: 'lee@example.com' })));
    ok('직접 적을 것이 위, 광고는 한 줄로', (() => { const z = (w, why) => ({ x: m({ w, sj: w + ' 글' }), why }), L = I.dayList([z('가', '안내·광고로 보입니다'), z('나', '부탁하는 말이 보이지 않습니다'), z('다', '답장이 아니라 그 시스템에 직접 적으셔야 합니다'), z('라', '안내·광고로 보입니다'), z('마', '부탁하는 말이 보이지 않습니다')], 5); return L.length === 4 && /다 글/.test(L[0]) && /나 글/.test(L[1]) && /마 글/.test(L[2]) && /2통 — 가 글 · 라 글/.test(L[3]) && I.dayList([z('나', '부탁하는 말이 보이지 않습니다'), z('다', '1/2 에 이미 답하셨습니다'), z('마', '여러 분께 함께 온 글입니다')], 2).join('|').replace(/^.*?다 글/, '다 글') === '다 글 → 1/2 에 이미 답하셨습니다|나에게 따로 부탁한 것이 아닌 글 2통 — 마, 나'; })());
    { const T = Date.now(), q = m({ t: T - 9e6 }), Z = Object.assign({}, G, { T: { a: [q, m({ t: T, mine: 1, sj: 'RE: 도면 문의' })] }, R: {}, F: {} }); ok('내가 이미 답한 줄기는 그렇게 적는다', /이미 답하셨/.test(I.dayWhy(Z, q, DD)) || (console.log('   ', I.dayWhy(Z, q, DD)), false)); }
    { const bs = [{ name: '김팀장', nameEn: 'Tim Kim', email: 'tim@example.com' }], s = (b, o) => I.bossSay(G, m(Object.assign({ se: 'Tim Kim <tim@example.com>', w: 'Tim Kim', b }, o)), bs);
      ok('팀장님이 이름을 불러 맡긴 일', /^별도 장비 기안하시고, 모니터는 재활용$/.test(s('이표본 책임. 견적 받아보세요. 박견본 책임. 별도 장비 기안하시고, 모니터는 재활용 감사합니다.')) && /^전시한 제품에서/.test(s('재영 , 견본 전시한 제품에서 , 1. 색 변경')) && s('박견본 책임. 도면 정리하세요. 이표본 책임. 견적 받으세요.') === '도면 정리하세요.');
      ok('참석자 명단·평가·남에게 한 말은 아니다', !s('개발1팀 김팀장, 박견본, 이표본 많이 참여합니다.') && !s('박견본 님의 인사평가 결과는 입니다.') && !s('이표본 책임. 견적 받아보세요.') && !s('박견본 책임. 확인하세요.', { se: 'x@example.com', w: '남' }) && !s('박견본, 이표본 외 3명 참석')); }
    { const x = m({ t: 1e12, b: '이표본/박견본책임, : 판금 1종과 부자재 1종 추가되었습니다. 금형비 및 자재비 업데이트 해서 영업으로 전달해 주시기 바랍니다.' }), Z = (o) => Object.assign({}, G, { T: { z: [m(Object.assign({ mine: 1, t: 1e12 + 864e5, sj: '양산 견적', to: "'영업1팀' <s1@example.com>", b: '부자재 가격 공유 드립니다. 금형 견적 중 골라 주세요.' }, o))] } });
      ok('영업에 전달해 달라는 말은 영업에 보낸 글로 끝난다', !!I.relayed(Z({}), x) && !I.relayed(Z({ to: 'lee@example.com' }), x) && !I.relayed(Z({ b: '일정 공유 드립니다.' }), x) && !I.relayed(Z({ b: '이메일 수신 담당자분들 회의내용 전달드립니다.', sj: '생산 일정' }), m({ t: 1e12, b: '이메일 수신 담당자분들 회의내용 전달합니다. 박견본책임, 부자재 금형비 업데이트 해서 영업으로 전달해 주시기 바랍니다.' })) && !I.relayed(Z({ t: 1e12 - 864e5 }), x) && !I.relayed(Z({}), m({ t: 1e12, b: '부자재 금형비 확인 부탁드립니다.' }))); }
    ok('시스템 메일·안내는 까닭을 적는다', /직접 적으/.test(I.dayWhy(G, m({ sj: '자산 반납까지 3일 남았습니다' }), Object.assign({}, DD, { sys: [{ sj: '자산 반납까지 4일 남았습니다' }] }))) && /부탁하는 말/.test(I.dayWhy(G, m({ b: '일정 공유드립니다.' }), DD)) && /건너뛰/.test(I.dayWhy(G, m(), Object.assign({}, DD, { seen: () => true })))); }
  ok('사이에 다른 답이 끼어도 되는 것은 이름으로 부른 것뿐', I.callRef(R, '김견본 님 거 보여줘').who === true && !I.callRef(R, '마지막 거 보여줘').who && !I.callRef(R, '사용처 건 보여줘').who && !I.callRef(R, '그거 건너뛰어').who);
  ok('발송 확인 글에 확인 문구가 있다(없으면 js/41 이 옛 초안으로 보고 막는다)', /입력해야 나갑니다/.test(fs.readFileSync(path.join(__dirname, '..', 'js', '146-pm-agent.js'), 'utf8')) && fs.readFileSync(path.join(__dirname, '..', 'js', '146-pm-agent.js'), 'utf8').indexOf('누르거나 `발송` 을') > 0);
  ok('여러 번호를 한 번에 건너뛰는 말이 입구를 지난다', /var hit = [^\n]*manySkip\(norm9\(q\)\)/.test(fs.readFileSync(path.join(__dirname, '..', 'js', '146-pm-agent.js'), 'utf8')) && I.manySkip('2·3·4·5번 건너뛰어').join('') === '2345');
  { const T = +new Date(2026, 11, 29), S = '마무리 모임을 12/22(화) 15:00 에 대회의실에서 진행하겠습니다.', F = I.meetPast;
    ok('지난 모임의 발표 준비는 뺀다', /12\/22/.test(F(['마무리 모임에서 활동 내역 발표를 준비해 주시기 바랍니다'], S, T)) && F(['모임에 참석 부탁드립니다'], '회의는 1/6 10:00 입니다', T) === '');
    ok('지난 모임이라도 자료를 달라는 말은 남긴다', F(['발표 자료 송부 부탁드립니다'], S, T) === '' && F(['모임에서 발표 부탁드립니다', '활동 요약도 보내 주세요'], S, T) === '' && F(['발표 부탁드립니다'], '날짜 미정', T) === ''); }
  ok('이름 찾기가 최근 답 확인보다 먼저', /near9\(q\)\) \{ var r9[^\n]*\n\s*var h = window\._ganttQaHistory/.test(fs.readFileSync(path.join(__dirname, '..', 'js', '146-pm-agent.js'), 'utf8').replace(/\r/g, '')));
  ok('목록에 없는 것은 원래 답으로', ['최없음 책임님 거 보여줘', '다른 메일 보여줘', '오늘 메일 보여줘', '회의록 보여줘', '다음 주 일정 보여줘', '전체 업무 보여줘', '샘플 메일 써줘', '결재 건 보여줘', '김견본 책임한테 메일 써줘', '다 됐어?', '이시험 연락처 알려줘'].every((q) => !I.callRef(R, q) || (console.log('   ', q, F(q)), false))); }
{ const nx = W.PM_AGENT ? W.PM_AGENT.next : null, re = nx || eval(/next: (\/.*\/),/.exec(fs.readFileSync(path.join(__dirname, '..', 'js', '146-pm-agent.js'), 'utf8'))[1]);
  ok('목록 뒤의 다음·나머지·더 를 알아듣는다', ['다음 거 보여줘', '다음 것 보여줘', '다음 거', '다음 메일', '다음 건', '그 다음은?', '다음 거 해줘', '나머지도 보여줘', '나머지도 해줘', '더 보여줘', '더 해줘', '또 뭐 있어?', '다음', '그 다음 거 준비해줘', '남은 거 보여줘', '나머지 메일도 처리해줘'].every((q) => re.test(q)));
  ok('다른 물음은 가로채지 않는다', !['다음 달 계획 세워줘', '다음 주 일정 보여줘', '다음 마일스톤 뭐야', '남은 업무 알려줘', '더 싼 부품 있어?', '또 불량 났어?', '나머지 재고 몇 개야', '다음 회의 언제야'].some((q) => re.test(q)));
  const c = (state) => ({ state }), L = [c('sent'), c(''), c('')], N = I.nextPlan;
  ok('다음 카드 → 못 넣은 것 → 남은 번호', N({ L, cur: L[0], rest: [c('')] }, '다음 거').open === L[1] && N({ L, cur: null, rest: [c('')] }, '다음 거').add.length === 1 && N({ L, cur: L[0], rest: [c('')] }, '나머지도 해줘').add.length === 1 && N({ L, cur: L[2], rest: [] }, '다음 거').left.length === 2); }
{   // 나만 할 수 있는 사내 알림과 반송(글과 이름은 지어낸 것)
  const g = { id: 'me' }, n0 = Date.now(), at = (min) => n0 - min * 6e4, h = (o) => Object.assign({ t: at(60), sj: '근무계획 확인 요청의 건', b: '현재 이상근태가 발생되었으니 수정하여 주시기 바랍니다.', to: 'me@kortek.co.kr', se: 'hr@kortek.co.kr' }, o);
  const okd = { t: at(10), sj: '[근무계획 수정 신청 / AA-1] 신청문서가 최종 승인되었습니다', b: '', to: 'me@kortek.co.kr' };
  ok('나에게만 온 근태 요청은 넣고, 뒤에 승인됐으면 뺀다', I.sysNote(g, h(), []) && !I.sysNote(g, h(), [okd]) && I.sysNote(g, h(), [{ ...okd, t: at(90) }]));
  ok('여럿에게 온 글·남에게 온 글·그냥 안내는 아니다', !I.sysNote(g, h({ to: 'me@kortek.co.kr, a1@kortek.co.kr' }), []) && !I.sysNote(g, h({ to: 'a1@kortek.co.kr' }), []) && !I.sysNote(g, h({ b: '근무계획을 사전등록하시기 바랍니다.' }), []) && !I.sysNote(g, h({ mine: 1 }), []));
  ok('나에게만 온 "N일 남았습니다" 는 날짜로 바꿔 넣고, 광고·여럿에게 온 것은 뺀다', I.sysNote(g, h({ sj: '[자산관리] KA1 자산의 반납까지 3일 남았습니다.', b: '' }), []) && I.leftOf({ sj: '자산의 반납까지 3일 남았습니다.', t: +new Date(2026, 11, 28, 18) }) === +new Date(2026, 11, 31) && !I.sysNote(g, h({ sj: '할인 마감 3일 남았습니다', b: '' }), []) && !I.sysNote(g, h({ sj: '자산의 반납까지 3일 남았습니다', b: '', to: 'me@kortek.co.kr, a1@kortek.co.kr' }), []));
  { const y = (o) => Object.assign({ t: +new Date(2027, 2, 1, 9), sj: '근무유형신청 등록으로 인한 개인별 근무계획 사전등록 요청의 건', to: 'me@kortek.co.kr', c: '등록하시기 바랍니다. 근무일자 : 2027-03-15~202' }, o), R = I.regOf(y(), 'me'), nt = (d) => I.notices({ T: {}, reg: [R] }, +new Date(2027, 2, d), { seen: {} });
    ok('미리 등록할 근무계획은 시작 이레 전부터, 나에게만 온 것만', R && R.due === +new Date(2027, 2, 15) && /이미 하셨으면/.test(R.sj) && nt(10).length === 1 && !nt(1).length && !nt(16).length && !I.regOf(y({ to: 'me@kortek.co.kr, a@kortek.co.kr' }), 'me') && !I.regOf(y({ sj: '근무계획 안내' }), 'me')); }
  ok('기한이 이레 안인 시스템 요청', I.sysSoon({ due: Date.now() + 2 * 864e5 }) && !I.sysSoon({ due: Date.now() + 20 * 864e5 }) && !I.sysSoon({ due: 0 }));
  ok('내 차례 결재 한 줄', /^출장 보고서 — 김하나 님이 1\/2 올림, 근무일 \d+일째$/.test(I.turnSay({ sj: '출장 보고서', w: '김하나', t: +new Date(2025, 0, 2, 9) })));
  ok('사내 앱의 기한 알람', I.sysNote(g, h({ sj: "[기한알람] '견본 대여' 앱의 알람", b: '반납 예정' }), []) && !I.sysNote(g, h({ sj: 'RE: 기한알람 문의', b: '' }), []));
  const S = [{ t: at(31), sj: '견본 가', mine: 1 }, { t: at(200), sj: '견본 나', mine: 1 }, { t: at(30), sj: 'Delivery failure' }, { t: at(30), sj: 'Delivery failure' }, { t: at(120), sj: 'Delivery failure' }, { t: at(60 * 24 * 9), sj: 'Delivery failure' }], B = I.bounces(S, n0);
  ok('반송은 바로 앞에 보낸 메일과 짝짓고, 겹친 알림은 한 번, 지난 것은 뺀다', B.length === 2 && B[0].Y.length === 1 && B[0].Y[0].sj === '견본 가' && B[1].Y.length === 0);
  ok('같은 때 보낸 것이 둘이면 둘 다', I.bounces([...S, { t: at(32), sj: '견본 다', mine: 1 }], n0)[0].Y.length === 2); }
{   // "올리겠다" 던 결재가 이미 올라갔나(글·이름·번호는 지어낸 것)
  const t0 = +new Date(2026, 11, 10, 9), x = { t: t0, w: '김하나', sj: '견본 전달' }, v = { s: '기판(777123) 변경 건은 차주 중 ECO 상신하도록 하겠습니다' }, d = (o) => Object.assign({ t: t0 + 6 * 864e5, w: '김하나', sj: '[ECO-1] 기판 수정', b: '대상 777123 버전 변경' }, o);
  ok('같은 사람이 그 뒤 같은 번호로 올린 결재가 있으면 지킨 약속', !!I.filed(x, v, [d()]) && !!I.filed(x, v, [d({ b: '', sj: '777123 수정' })]));
  ok('다른 사람·앞서 올린 것·다른 번호·결재 이야기가 아닌 약속은 아니다', !I.filed(x, v, [d({ w: '이두리' })]) && !I.filed(x, v, [d({ t: t0 - 5 * 864e5 })]) && !I.filed(x, v, [d({ b: '1777123' })]) && !I.filed(x, { s: '777123 은 차주에 보내겠습니다' }, [d()]) && !I.filed(x, { s: '차주 중 ECO 상신하겠습니다' }, [d()])); }
{   // 🧳 동료가 자리를 비울 때 나에게 온 부탁
  const C = (s) => A.cover.test(s);
  ok('자리 비운 분의 일을 묻는 말', ['다음 주에 내가 자리 비운 사람들 일 대신 봐야 하는 거 뭐야?', '출장 가는 사람들 중에 나한테 맡아 달라고 한 거 있어?', '휴가 간 동료 일 내가 대신 할 거 정리해줘', '김견본 책임님 출장 동안 내가 챙겨야 할 거 뭐야?', '이번 주 부재중인 분들 일 가운데 내가 넘겨받을 거 알려줘'].every(C));
  ok('내가 비울 때·팀 물음은 아니다', !['나 다음 주에 자리 비우는데 누구한테 뭘 넘겨야 해?', '다음 주에 누가 자리 비워?', '휴가 가기 전에 넘길 일 정리해줘', '출장 가는 동안 맡길 거 뭐 있어?', '내 휴가 언제야?', '내가 출장 가면 누가 대신 해?'].some(C));
  ok('내 일 넘기기로 잘못 가지 않는다', !A.hand.test('다음 주에 내가 자리 비운 사람들 일 대신 봐야 하는 거 뭐야?') && !A.hand.test('자리 비운 분들 일 대신 봐야 할 거 정리해줘'));
  const N = +new Date(2026, 11, 29, 10), D = 864e5, m = (o) => Object.assign({ t: N - 6 * D, sj: '출장 중 업무 지원 요청', w: '김견본', se: '김견본 <a@kortek.co.kr>', to: 'me@kortek.co.kr, c@kortek.co.kr', cc: '', b: '1.4 ~ 1.13일까지 출장이 예정 되어 있습니다. 첨부와 같이 지원 부탁 드립니다.', ps: [], mine: false }, o);
  const go = (L, W) => { const G = { id: 'me', my: '나견본', T: { k: L }, S: [] }; return I.coverOf(G, I.coverRange(W || '다음 주', N), N); };
  const r = I.coverRange('다음 주', N); ok('다음 주는 월요일부터 일요일', new Date(r.a).getDate() === 4 && new Date(r.b).getDate() === 10);
  const one = go([m()]); ok('나에게 온 부탁과 답 없음', one.length === 1 && one[0].R.length === 1 && !one[0].R[0].ans);
  ok('답했으면 답한 것', go([m(), m({ mine: true, t: N - 5 * D, sj: 'RE: 출장 중 업무 지원 요청', se: 'me@kortek.co.kr', w: '나견본', to: 'a@kortek.co.kr', b: '알겠습니다.' })])[0].R[0].ans === true);
  ok('다른 분께 넘긴 것은 내 부탁이 아니다', (() => { const x = go([m({ b: '1.4 ~ 1.13일까지 출장입니다. 긴급 업무는 박견본 매니저에게 문의해 주시기 바랍니다.' })])[0]; return x.R.length === 0 && x.S.length === 1 && x.S[0].who === '박견본'; })());
  ok('그 기간이 아니면 빼고 회사 밖 사람도 뺀다', go([m({ b: '2.4 ~ 2.6일까지 출장입니다. 지원 부탁드립니다.' })]).length === 0 && go([m({ se: 'x <x@example.com>' })]).length === 0);
  ok('떠나기 전에 나오는 날이 있는지', go([m()])[0].days > 0 && go([m({ b: '12.24일부터 1.1일까지 연차 + 1.4 ~ 1.13일까지 출장이 예정 되어 있습니다. 지원 부탁 드립니다.' })])[0].days === 0);
  { const n2 = Date.now(), dd = (k) => { const z = new Date(n2 + k * D); return (z.getMonth() + 1) + '.' + z.getDate(); }, mk = (o) => m(Object.assign({ t: n2 - D, b: dd(3) + ' ~ ' + dd(5) + '일까지 출장이 예정 되어 있습니다. 첨부와 같이 지원 부탁 드립니다.' }, o)), J = (L, seen) => I.covJobs({ id: 'me', my: '나견본', T: { k: L }, S: [] }, n2, { seen: seen || {} });
  ok('오늘 할 일에 동료가 맡긴 일, 답하거나 확인하면 빠진다', J([mk()]).length === 1 && /첨부에 있습니다/.test(I.covLine(J([mk()])[0])) && J([mk(), mk({ mine: true, t: n2 - D / 2, sj: 'RE: 출장 중 업무 지원 요청', se: 'me@kortek.co.kr', to: 'a@kortek.co.kr', b: '네' })]).length === 0 && J([mk()], { ['w|' + Math.round((n2 - D) / 6e4)]: { at: n2 } }).length === 0 && J([mk({ b: dd(20) + ' ~ ' + dd(22) + '일까지 출장입니다. 지원 부탁드립니다.' })]).length === 0);
  ok('받아 둘 날 = 떠나기 전 마지막 출근일, 이미 비웠으면 그렇게 알린다', (() => { const t0 = new Date(n2); t0.setHours(0, 0, 0, 0); const j = J([mk()])[0], k = J([mk({ b: dd(-1) + ' ~ ' + dd(2) + '일까지 출장이 예정 되어 있습니다. 지원 부탁 드립니다.' })])[0]; return j.due >= +t0 && j.due < +t0 + 3 * D && k.due === +t0 && k.days === -1 && /지금 자리에 안 계시니/.test(I.covLine(k)); })()); }
  const ask = m({ mine: true, t: N - 12 * D, sj: '야외용 접이 책상 견적 회신 요청', se: 'me@kortek.co.kr', to: 'a@kortek.co.kr', b: '김견본 책임님 ! 문짝은 접히게 해주세요' }), nj = (o) => !!I.newSubj({ id: 'me', my: '나견본', T: { k: [ask], j: [m(Object.assign({ sj: 'Fwd: 견본업체(야외용책상)', to: 'me@kortek.co.kr', b: '접이식 도면을 보내 왔습니다' }, o))] } }, 'a@kortek.co.kr', ask);
  ok('제목을 바꿔 온 답을 알아본다', nj({}) && !nj({ sj: 'Re: 견적 회신 요청', b: '확인 요청 드립니다' }) && !nj({ to: 'x@kortek.co.kr' }) && !nj({ t: N - 20 * D }) && !nj({ se: 'b@kortek.co.kr' }));
  const G = { id: 'me', my: '나견본', T: { k: [m()] }, S: [] }, cd = I.coverCards(G, one)[0], sy = I.coverSay(one, r, G);
  ok('묻는 글에 약속·지어낸 날짜가 없다', /첨부 내용 중 제가 맡을 것/.test(cd.body) && /1\/4~1\/13/.test(cd.body) && !/하겠습니다/.test(cd.body) && cd.to === 'a@kortek.co.kr' && !/undefined|NaN/.test(cd.body + sy)); }
{   // 📣 모두에게 온 마감 공지
  const N = +new Date(2026, 11, 18, 9), nd = (s) => { const u = I.noticeDue(s, N); return u ? (new Date(u).getMonth() + 1) + '/' + new Date(u).getDate() : ''; };
  ok('마감 공지의 기한', nd('26.12월 마감 공지 (12/24 목요일 까지)') === '12/24' && nd('★[공지-2차] 참여율 등록 마감 일정 공지의 건 (마감기한 : ~ 12/21(월) 16시)★') === '12/21' && nd('[안내] 건강검진 신청 안내 (1/8까지)') === '1/8');
  ok('기한 있는 부탁·정리정돈·보통 공지는 아니다', !['견적 요청 (12/24 까지)', '[공지] 정리정돈 안내 (12/11~12/17)', '[공지] 연휴 안전관리', '현황 업데이트 요청의 건 (기한 : ~ 12/29)', '샘플 출하 마감 12/24'].some(nd));
  const x = (o) => Object.assign({ t: N, sj: '[공지-1차] 12월 등록 마감 공지 (마감기한 : ~ 12/24(목))' }, o), go = (L, d, seen) => I.notices({ T: { a: L } }, +new Date(2026, 11, d), { seen: seen || {} });
  ok('이레 안일 때만, 1차·2차는 한 번', go([x(), x({ t: N + 1, sj: '[공지-2차] 12월 등록 마감 공지 (마감기한 : ~ 12/24(목))' })], 22).length === 1 && go([x()], 24).length === 1 && go([x()], 25).length === 0 && go([x()], 10).length === 0 && go([x({ mine: true })], 22).length === 0); }
{   // 🏭 내 제품의 생산 예정일 — 번호는 지어낸 것
  const N = +new Date(2026, 11, 29), D = 864e5, S = [{ file: '가제품', meta: { 프로젝트담당자: '나견본', KTKPN: '700001_A', models: [{ KTKPN: '700002_B' }, { KTKPN: '700003_C' }] } }, { file: '나제품', meta: { 프로젝트담당자: '김견본', KTKPN: '700009_Z' } }];
  const x = (b, o) => Object.assign({ t: N - 10 * D, sj: '생산일정 확인', b, w: '박견본', se: '박견본 <p@kortek.co.kr>', to: '', cc: '', ps: [] }, o), go = (L, a) => I.planJobs({ my: '나견본', id: 'me', S, T: { k: L } }, N, a || 21).map((o) => o.no.join('+') + '@' + new Date(o.due).getDate());
  ok('품번 옆 예정일만, 내 제품만, 같은 날은 묶는다', go([x('가, 700001 : 2027년 1월 5일~ (예상)\n가, 700002 : 2027년 1월 5일 (예상)\n나, 700009 : 2027년 1월 5일~ (예상)')]).join() === '700001+700002@5' && go([x('700002 ~ 3 : 2027년 1월 5일~ (예상)')]).join() === '700002+700003@5');
  ok('늦은 메일이 이기고, 때가 흐리면 날짜가 아니라 시기로만', go([x('700001 : 2027년 1월 5일 (예상)'), x('700001 : 2027년 1월 12일 (예상)', { t: N - 2 * D })]).join() === '700001@12' && go([x('700001 : 2027년 1월 5일 (예상)'), x('700001 : 2027년 1월 5일 (자재에 따라, 1월말 ~ 2월 1주 예상', { t: N - 2 * D })]).length === 1 && ((o) => o.say === '1월말 ~ 2월 1주' && !/1\/5/.test(I.planLine(o)))(I.planJobs({ my: '나견본', id: 'me', S, T: { k: [x('700001 : 2027년 1월 5일 (예상)'), x('700001 : 2027년 1월 5일 (자재에 따라, 1월말 ~ 2월 1주 예상', { t: N - 2 * D })] } }, N, 21)[0]));
  ok('지난 날·먼 날·생산 이야기가 아닌 글·예정이라 안 쓴 날은 뺀다', !go([x('700001 : 2026년 12월 5일 (예상)')]).length && !go([x('700001 : 2027년 3월 5일 (예상)')]).length && !go([x('700001 : 2027년 1월 5일 (예상)', { sj: '회의 일정' })]).length && !go([x('700001 : 1/5 사전조립')]).length);
  { const tb = { t: N - 5 * D, w: '박견본', R: { 700001: { prod: '1/5', prep: '1/4', note: '30대 먼저 진행, 50대 잔량 1/13주간 진행' } } }, P = (m, d) => I.planJobs({ my: '나견본', id: 'me', S, T: { k: [] } }, +new Date(2027, m - 1, d), 21, tb), a = P(1, 4)[0], b = P(1, 8)[0];
    ok('먼저 만든 날이 지나면 잔량의 날로 이어 본다', !a.rest && new Date(a.due).getDate() === 5 && b.rest === 50 && new Date(b.due).getDate() === 13 && /1\/13 주간 예상\*\*\(나중에 만드는 잔량 50대\)/.test(I.planLine(b)) && !/사전 조립/.test(I.planLine(b)) && !P(1, 14).length);
    ok('먼저 만든 수량의 출하는 늦다고 하지 않는다', /예정일은 지났습니다/.test(I.shipLine({ name: '가본', f: ['가'], n: 5, t: N, due: N, made: 1 })) && !/⚠/.test(I.shipLine({ name: '가본', f: ['가'], n: 5, t: N, due: N, made: 1 })));
    ok('묵은 회의록은 며칠 전 것인지 적는다', /24일 전이라/.test(I.shipLine({ name: '가본', f: ['가'], n: 5, t: N, due: N, old: 24 })) && !/일 전이라/.test(I.shipLine({ name: '가본', f: ['가'], n: 5, t: N, due: N, old: 9 }))); }
  ok('두 분의 제품에 같이 있는 번호는 뺀다', !I.planJobs({ my: '나견본', id: 'me', S: S.concat([{ file: '다제품', meta: { 프로젝트담당자: '김견본', KTKPN: '700001' } }]), T: { k: [x('700001 : 2027년 1월 5일 (예상)')] } }, N, 21).length); }
{   // 🔗 맡기신 일 ↔ 다른 제목으로 온 부탁
  const N = +new Date(2026, 11, 29), D = 864e5, go = (c, sj, G) => { const o = { t: N - 20 * D, sj: sj || 'RE: 야외용 접이 책상 제작 추진', w: '김팀장', s: '맡아 주세요', re: N - 19 * D }, k = Object.assign({ kind: 'reply', t: N - 5 * D, who: '박견본', sj: 'Fwd: 견본업체(야외용책상)', score: 20 }, c); k.x = { sj: k.sj, b: k.b || '접이식 도면을 보내 왔습니다. 협의 부탁드립니다' }; I.bossTie([o], [k], G); return [o, k]; };
  { const [o, k] = go({}); ok('제목이 달라도 낱말 둘이면 잇고 앞으로 올린다', !!o.tie && k.score === 50 && /12\/24 박견본 님이 부탁하신/.test(I.bossLine(o)) && !/끝난 일인지/.test(I.bossLine(o))); }
  ok('낱말 하나·먼저 온 글·재촉 카드는 잇지 않는다', !go({ sj: '야외용 의자', b: '확인 부탁드립니다' })[0].tie && !go({ t: N - 25 * D })[0].tie && !go({ kind: 'nudge' })[0].tie);
  { const T = {}; for (let i = 0; i < 30; i++) T['k' + i] = [{ sj: '고객 변경 ' + i, b: '향후 방안' }]; ok('흔한 낱말만 같으면 잇지 않는다', !go({ sj: '견본 의자', b: '고객 변경 건 확인 부탁드립니다' }, '고객 변경 대응', { T })[0].tie && !!go({}, '', { T })[0].tie); }
  ok("'제작 추진' 만 같으면 잇지 않는다", !go({ sj: '견본 상자 제작 추진', b: '제작 추진 일정 확인' }, '제작 추진 건')[0].tie && /끝난 일인지/.test(I.bossLine(go({ kind: 'nudge' })[0]))); }
{   // 이름을 부른 물음은 js/109 로 — 함수가 없거나 오류면 여기서 받는다
  const nm = ['김견본 님 출장 가 있는 동안 내가 뭘 챙겨야 해?', '박견본 책임님 휴가 간 동안 내가 뭐 챙겨야 하지?'], no = '내가 자리 비운 사람들 일 대신 봐야 하는 거 있어?', keep = W._qaAwayName9, oth = ['ask', 'stat', 'done', 'close', 'mail', 'day', 'first', 'apv', 'form', 'team', 'poke', 'hand', 'again', 'sheet'];
  delete W._qaAwayName9; ok('함수가 없으면 예전처럼 여기서 받는다', g._in.covQ(nm[0]) && g._in.covQ(no));
  W._qaAwayName9 = (q) => (/([가-힣]{2,4}?)\s*(책임|매니저)?\s*님/.exec(q) || [])[1] || null; ok('이름을 부르면 넘기고, 이름이 없으면 받는다', nm.every((q) => !g._in.covQ(q)) && g._in.covQ(no));
  ok('넘긴 물음을 다른 규칙이 가로채지 않는다', nm.every((q) => !oth.some((k) => A[k] && A[k].test && A[k].test(q)) && !g.owns(q)));
  W._qaAwayName9 = () => { throw 1; }; ok('그 함수가 오류면 여기서 받는다', g._in.covQ(nm[0])); if (keep) W._qaAwayName9 = keep; else delete W._qaAwayName9; }
{   // 숫자와 안내를 잘못 옮기지 않게
  ok('몇 명 가운데 몇 명만 답했는지 풀어 적는다', g._in.ansSay(1, 10) === '10명 가운데 1명만 답함' && g._in.ansSay(0, 4) === '4명 가운데 아무도 답하지 않음');
  const o = { t: Date.now(), w: '김견본', when: '휴가', sj: '견본 지원' }, L = (d) => g._in.covLine(Object.assign({ days: d }, o)); ok('전화 안내는 앱이 한 말로 적는다', [0, -1].every((d) => /\(앱 안내: [^)]*전화가 낫습니다\)$/.test(L(d))) && !/앱 안내/.test(L(3))); }
{   // 새 생산 일정 메일이 왔는데 날짜를 못 읽으면 그 사실을 같이 적는다
  const I = g._in, x = (o) => Object.assign({ t: 5, w: '이보기', se: '', sj: '1월 생산 일정 공유', b: '아래와 같이 공유드립니다.' }, o), f = (L) => I.newPlan({ T: { a: L }, S: [], AD: {} }, 3);
  ok('더 늦은 일정 메일', f([x(), x({ t: 4 })]).t === 5); ok('답장·내 글·날짜를 읽은 글·앞선 글은 아님', !f([x({ sj: 'Re: 생산 일정' }), x({ mine: true }), x({ b: '123456 : 1/5' }), x({ t: 2 })]));
  const L = I.planLine({ no: ['1'], f: 'A', due: +new Date(2027, 0, 5), t: +new Date(2026, 11, 15), w: '김견본', nw: { t: +new Date(2026, 11, 25), w: '이보기', sj: '새 일정' } }); ok('줄에 적음', /12\/25 에 이보기 님이 새 일정 메일/.test(L) && !/바뀌었을/.test(L)); }
{   // 보관함 메일의 부탁 — 처리·등록 부탁도 부탁이다
  const B = g._in.boxAsk; ok('처리·등록 부탁', B('구매 완료되어 전표처리 요청드립니다.') && B('멀티 등록 부탁드립니다.') && B('검토 부탁드립니다.')); ok('알림이나 앞사람 글의 부탁은 아님', !B('구매 처리가 끝났습니다.') && !B('잘 받았습니다.\n--- Original Message ---\n등록 부탁드립니다.')); }
{   // 날짜가 흐린 생산 예정도 시기 그대로 보인다
  const I = g._in, t = +new Date(2026, 11, 15), O = I.plansIn('LNX, 123456 : 2027년 1월 5일 (자재 일정에 따라, 1월말 ~ 2월 1주 예상)\nLNX, 123457 : 2027년 1월 5일 (예상)', t);
  ok('흐린 시기를 읽는다', O.length === 2 && O[0].vague && O[0].say === '1월말 ~ 2월 1주' && !O[1].vague);
  const Q = I.plansIn('LNX, 123456 : 2027년 1월 5일 (자재 일정에 따라, 1월말 ~ 2월 1주 예상 LNX, 123457 ~ 8 : 2027년 1월 5일~ (예상) 첨부', t);
  ok('괄호와 줄바꿈이 없어도 다음 품번을 삼키지 않는다', Q.map((o) => o.no + o.say).join() === '1234561월말 ~ 2월 1주,123457,123458');
  ok('날짜 대신 시기로 적는다', /생산 \*\*1월말 ~ 2월 1주 예상\*\*/.test(I.planLine({ no: ['1'], f: 'A', due: O[0].d, say: O[0].say, t: t, w: '김견본' })) && I.shortOf('plan', { no: ['1'], due: O[0].d, say: O[0].say }) === '1월말 ~ 2월 1주 생산 대응: 1 (예상일)'); }
{   // 전문을 받지 않아도 되는 글
  const f = g.ownDone; ok('인용 자리까지 있을 때만 전문을 건너뛴다', f('가본 글\n--- Original Message ---\n옛글') && f('가본 글\nFrom: a') && !f('가본 글만 있고 짧다') && !f('') && !f(undefined)); }
{   // 고객 회의록의 출하 약속 — 이름·숫자·날짜·문장 모두 지어낸 것
  const I = g._in, t = +new Date(2027, 1, 20), S = [{ file: 'AAA_ZEPHYR_41.0', meta: { 프로젝트담당자: '나견본', 메일키워드: 'Zephyr, Z41' } }, { file: 'AAA_QUILLON_07.5', meta: { 프로젝트담당자: '나견본', 메일키워드: 'QUILLON 7.5' } }, { file: 'AAA_QUILLON_02.0', meta: { 프로젝트담당자: '나견본', 메일키워드: 'QUILLON 2' } }, { file: 'BBB_MORDANT', meta: { 프로젝트담당자: '김견본', 메일키워드: 'Mordant' } }];
  const W = I.shipWords({ S, my: '나견본' }), txt = 'Zephyr news\nstill missing mordant and quillon samples\nHull Schedule\nproduction begins on 3/9\n33 units: ETD KTK 3/4/2027\n44 units: ETD KTK 3/21/2027\ndelivery schedule for Rudder:\n55 units: ETD KTK 4/8/2027\nQuillon\nabout 7.5" lamps\n66 pcs ETD KTK 3/12\nMordant\n77 pcs: ETD KTK 3/2';
  const L = I.shipsIn(txt, W, t), d = (o) => (new Date(o.due).getMonth() + 1) + '/' + new Date(o.due).getDate();
  ok('섞인 회의록에서 내 제품 줄만, 제 이름으로', L.map((o) => o.name + o.n + '@' + d(o)).join('|') === 'Zephyr Hull33@3/4|Zephyr Hull44@3/21|Zephyr Rudder55@4/8|Quillon66@3/12' && L[3].f.join() === 'AAA_QUILLON_07.5' && new Date(L[3].due).getFullYear() === 2027);
  ok('생산 시작은 제 구역 것만', new Date(L[0].start).getDate() === 9 && !L[2].start && !L[3].start);
  const P = (day) => ({ due: +new Date(2027, 2, day), no: ['1'], t });
  ok('어긋나면 알린다', /3\/11.*맞지 않아/.test(I.shipLine(Object.assign({ t, plan: P(11) }, L[3]))) && /3\/15.*출하일보다 늦습니다/.test(I.shipLine(Object.assign({ t, plan: P(15) }, L[3]))) && /생산 시작은 3\/9/.test(I.shipLine(Object.assign({ t, late: L[0].start }, L[0]))) && /날짜는 맞습니다/.test(I.shipLine(Object.assign({ t, fit: P(2) }, L[3]))) && !/⚠/.test(I.shipLine(Object.assign({ t }, L[3]))));
  { const D = (m, d) => +new Date(2031, m - 1, d), R = (n, due, note) => I.shipLine({ name: '가본', f: ['가'], n, t: D(4, 1), due, fit: { due: D(4, 7), note } });
    ok('나중에 만드는 잔량은 그 날짜로 견준다', /4\/19 주간.*3일이라 빠듯/.test(R(70, D(4, 22), '40대 먼저 진행, 70대 잔량 4/19주간 진행')) && /늦습니다/.test(R(70, D(4, 16), '40대 먼저 진행, 70대 잔량 4/19주간 진행')) && /날짜는 맞습니다/.test(R(40, D(4, 16), '40대 먼저 진행, 70대 잔량 4/19주간 진행')) && /날짜는 맞습니다/.test(R(70, D(4, 30), '40대 먼저 진행, 70대 잔량 4/19주간 진행'))); } }
{   // 내 할 일을 처리해 달라는 자연스러운 말
  const w = g._in.askWide, yes = ['오늘 내가 처리할 업무 처리해줘', '내 할 일 처리해줘', '오늘 할 일 해줘', '밀린 일 처리해줘', '할 일 정리해서 처리 좀 해줘', '오늘 업무 대신 해줘', '내 업무 처리해줘', '쌓인 업무 좀 처리해줘', '내가 처리해야 할 것들 처리해 줘', '연휴 전에 할 거 처리해줘', '급한 거 처리해줘', '업무 처리해줘', '일 좀 대신 해줘', '내 일 처리 좀 부탁해', '밀린 업무 전부 처리해 주세요', '급한 일부터 처리해줘', '제가 해야 할 일 좀 해주세요'];
  const no = ['라벨 처리해줘', '전표처리 해줘', '결재 처리해줘', '오늘 할 일 뭐야', '지연 업무 완료 처리해줘', '#G12 완료 처리해줘', '이 업무 처리 방법 알려줘', '김견본 책임 업무 처리 현황 알려줘', '내가 처리한 업무 보여줘', '오늘 처리한 일 정리해줘', '간트 업무 추가해줘', '할 일 목록 엑셀로 줘', '불량 처리 어떻게 해', '2번 업무 처리해줘', '이거 처리해줘', '일정 정리해줘', '오늘 일 정리해줘', '업무 보고 해줘', '해줘', '처리해줘', '일 해줘', '내일 업무 알려줘'];
  ok('할 일 처리 부탁을 알아듣는다: ' + yes.filter((q) => !w(q)).join(' / '), yes.every(w)); ok('다른 대상이 있으면 아니다: ' + no.filter(w).join(' / '), !no.some(w)); }
{   // 곧 생산할 제품의 문제는 위로
  const I = g._in, G = { S: [{ file: 'A', ci: { content: 0 }, gd: [['머리'], ['견본 QWE-7 간섭']] }, { file: 'B', ci: { content: 0 }, gd: [['다른 것']] }] }, c = (sj, o) => Object.assign({ kind: 'reply', x: {}, sj, txt: '', f: '', score: 10 }, o), L = [c('[알림] (QWE-7) 간섭 개선요청'), c('점심 안내'), c('이슈 (ZXC-1)'), c('불량 문의', { f: 'A', kind: 'nudge' })];
  I.soonUp(G, L, [{ f: 'A', due: 9, prep: 5, say: '' }]); const a = { kind: 'reply', t: 2, age: 1, sj: '최근 것', who: '김견본' }, b = { kind: 'reply', t: 1, age: 1, sj: '(QWE-7) 개선요청', who: '박견본', soon: +new Date(2027, 2, 5) }; ok('앞부분만 보여 초안을 못 써도 맨 앞에 까닭과 함께', I.cameOf({ got: [a, b] })[0] === b && /^⚠️ 3\/5 조립·생산을 앞둔 제품의 요청/.test(I.cameLine(b)) && !/⚠️/.test(I.cameLine(a)));
  ok('이슈 번호로 프로젝트를 찾아 올린다', L.map((x) => x.score).join() === '50,10,10,10' && L[0].f === 'A' && L[0].soon === 5); }
{   // 출하일이 생산보다 빠르면 영업 담당에게 알리는 초안 — 모두 지어낸 것
  const I = g._in, old = W.tabData, t = +new Date(2027, 1, 20), D = 864e5; W.tabData = { addressBook: [{ name: '박견본', email: 'a@kortek.co.kr', dept: '영업9팀', title: '책임매니저' }, { name: '최견본', email: 'b@kortek.co.kr', dept: '생산팀' }] };
  const x = (o) => Object.assign({ t: t - 9 * D, sj: '일정', b: '900001 건', w: '박견본', se: '<a@kortek.co.kr>', to: '', cc: '', ps: [] }, o), G = (more) => ({ my: '나견본', id: 'me', AD: {}, S: [], T: { k: [x(), x({ t: t - 2 * D, se: '<b@kortek.co.kr>', w: '최견본' })].concat(more || []) } });
  const S = (due) => [{ name: 'Quillon', f: ['A'], n: 66, due: +new Date(2027, 2, 12), t, plan: { due: +new Date(2027, 2, due), prep: +new Date(2027, 2, 9), no: ['900001'], t: t - 5 * D, w: '정견본' } }];
  const L = I.shipCards(G(), S(15), { seen: {} });
  ok('영업 담당에게 두 날짜를 적은 초안', L.length === 1 && L[0].to === 'a@kortek.co.kr' && /3\/12 출하/.test(L[0].body) && /3\/15 생산, 사전 조립·검토 3\/9/.test(L[0].body) && L[0].score > 990);
  ok('물어본 적이 없으니 답 없음이라고 적지 않는다', !/답 없음/.test(I.whenOf(L[0])) && /3\/12/.test(I.whenOf(L[0])) && /출하일/.test(I.kindOf(L[0])) && /회신 요청/.test(I.kindOf({ kind: 'nudge' })));
  { const bk = W.tabData.addressBook.slice(); W.tabData.addressBook = bk.concat([{ name: '바견본', dept: '영업3팀', email: 'ba@kortek.co.kr' }]); const f0 = S(15)[0].f[0], y = (n, b) => ({ t: t - n * D, k: 'z' + n, sj: '견본 PO', se: '바견본 <ba@kortek.co.kr>', w: '바견본', to: '', cc: '', ps: [f0], mine: false, b: b || '고객 주문서 받았습니다' }), g9 = G(); g9.T.z = [y(3), y(4), y(5), y(6)]; const c = I.shipCards(g9, S(15), { seen: {} })[0];
    ok('이 제품 메일을 가장 많이 쓴 영업에게, 품번을 마지막에 적은 분은 참조', c.to === 'ba@kortek.co.kr' && c.who === '바견본' && c.cc === L[0].to && L[0].cc === ''); W.tabData.addressBook = bk; }
  ok('생산이 먼저 끝나거나 이미 알렸으면 만들지 않는다', !I.shipCards(G(), S(11), { seen: {} }).length && !I.shipCards(G([x({ t: t + D, mine: true, to: 'a@kortek.co.kr', b: 'Quillon 출하일 조정 부탁드립니다' })]), S(15), { seen: {} }).length && !I.shipCards(G(), S(15), { seen: { [L[0].key]: { how: 'done', at: Date.now() } } }).length); W.tabData = old; }
{   // 고객 승인을 기다린다고 한 뒤 승인 글이 없는 것 — 글·이름·숫자 모두 지어낸 것
  const I = g._in, old = W.tabData, D = 864e5, now = Date.now(), t = now - 9 * D; W.tabData = { addressBook: [{ name: '도견본', email: 'd@kortek.co.kr', dept: '견본8팀' }, { name: '라견본', email: 'r@kortek.co.kr', dept: '영업8팀' }] };
  const x = (o) => Object.assign({ t, sj: '[협조] 견본 일정', b: '도견본입니다. 하견본 책임님, 900077 의 터치는 고객 시험 중이라 승인 회신 대기중입니다. 라견본 책임님, 고객 진행 상황 확인 부탁드립니다', se: '<d@kortek.co.kr>', w: '도견본', to: '', cc: '', ps: ['QW'] }, o), P = [{ no: ['900077'], f: 'QW', due: now + 12 * D, prep: now + 9 * D }];
  const G = (m) => ({ my: '나견본', id: 'me', AD: { 라견본: { 'r@kortek.co.kr': 1 } }, S: [], T: { k: [x({ t: t - 20 * D, b: '터치 펌웨어 v3.1 에서 v3.4 로 바꿨습니다' }), x()].concat(m || []) } }), run = (m, p) => I.apvWait(G(m), p || P, { seen: {} }), c = run()[0];
  ok('확인을 부탁받은 분께 버전과 생산일을 적어 여쭌다', c && c.to === 'r@kortek.co.kr' && /900077 터치 v3\.4/.test(c.subject) && /승인 회신 대기중/.test(c.body) && /생산 예정/.test(c.body) && !/답 없음/.test(I.whenOf(c)) && /승인 확인/.test(I.kindOf(c)) && !/하견본/.test(c.body) && /여쭤볼 분 라견본/.test(I.todoLine({}, c)) && /생산 전 확인: 900077/.test(I.shortOf('nudge', c)));
  ok('승인됐거나 이미 여쭸거나 생산이 지났으면 만들지 않는다', !run([x({ t: t + D, b: '900077 터치 고객 승인 완료했습니다' })]).length && !run([x({ t: t + D, mine: true, to: 'r@kortek.co.kr', b: '900077 터치 고객 승인 여부 문의드립니다' })]).length && !run(null, [Object.assign({}, P[0], { due: now - 3 * D })]).length);
  ok('다른 부분이 승인된 글과 승인원은 승인으로 보지 않는다', run([x({ t: t + D, b: 'Hello, the box is approved' }), x({ t: t + D, b: '900077 터치 승인원 송부드립니다' })]).length === 1);
  ok('새로 쓰는 메일이라 받은 글을 붙이지 않고, 다섯 건 제한과 따로 둔다', I.quoteOf(c) === '' && I.keepAll(c) === true && c.from9 === '도견본' && I.quoteOf({ kind: 'nudge', x: { b: '견본 글', se: 'a', to: 'b', t, sj: 'c' } }) !== '');
  ok('그 뒤 등록했다는 글은 함께 알린다', /등록·상신/.test(run([x({ t: t + D, b: '문서 상신했습니다' })])[0].diff[0])); W.tabData = old; }
{   // 곧 생산하는데 동료의 설계변경이 결재 중 — 모두 지어낸 것
  const I = g._in, old = W.tabData, D = 864e5, now = Date.now(); W.tabData = { addressBook: [{ name: '도견본', email: 'd@kortek.co.kr', dept: '견본8팀' }, { name: '라견본', email: 'r@kortek.co.kr', dept: '견본9팀' }] };
  const G = (m) => ({ my: '나견본', id: 'me', AD: { 도견본: { 'd@kortek.co.kr': 1 }, 라견본: { 'r@kortek.co.kr': 1 } }, S: [], T: { k: m || [] } }), P = [{ no: ['590011'], f: 'ACME_QUILLON77_12.0', due: now + 8 * D, say: '' }];
  const d = (o) => Object.assign({ id: 1, formName: 'E.C.O', status: '진행중', currentUsers: '마견본 ', drafterName: '도견본', draftedAt: new Date(now - 6 * D).toISOString(), title: '[ECO2702ZZ01] ACME Quillon 77 견본 변경 / English' }, o), run = (L, p, m) => I.ecoCards(G(m), p || P, L, { seen: {} });
  const L = run([d(), d({ id: 2, drafterName: '라견본', title: '[ECO2702ZZ02] 견본 보드 590011, 590012' })]), c = L[0];
  ok('제품 하나에 한 통, 올린 분들께', L.length === 1 && c.to === 'd@kortek.co.kr, r@kortek.co.kr' && /도견본 님, .* 지금 마견본 님 차례/.test(c.body) && !/English/.test(c.body) && /아직 결재 중/.test(I.whenOf(c)) && /설계변경 결재 확인/.test(I.whatOf(c)) && I.bucket(c, null, now) === 0 && I.quoteOf(c) === '' && I.keepAll(c) === true && /여쭤볼 분\(올린 분\) 도견본.*지금 차례 마견본/.test(I.todoLine({}, c)) && /\(올린 분\)께 설계변경/.test(I.whatOf(c)) && /지금 마견본 님 차례, 올린 분께 문의/.test(I.shortOf('apv', c)));
  { const M9 = run([d(), d({ id: 3, formName: '원자재 승인 결과서', drafterName: '라견본', title: 'ACME Quillon 77 견본 뚜껑 가승인' })])[0]; ok('원자재 승인도 생산 전에', /설계변경 1건·원자재 승인 1건이 아직 결재 중/.test(M9.why) && /설계변경과 원자재 승인이 아직/.test(M9.body) && /결재 확인 — 설계변경 1건·원자재 승인 1건/.test(I.whatOf(M9)) && !run([d({ formName: '원자재 승인 결과서', status: '완료' })]).length); }
  ok('끝난 것·내 것·다른 양식·다른 제품·먼 생산은 아니다', !run([d({ status: '완료' }), d({ drafterName: '나견본' }), d({ formName: '견본 품의서' }), d({ title: '[ECO2702ZZ03] ACME 다른 모델' }), d({ title: 'Quillon77 590099' })]).length && !run([d()], [Object.assign({}, P[0], { due: now + 20 * D })]).length && !run([d()], [Object.assign({}, P[0], { say: '3월 초' })]).length);
  ok('이미 그 번호로 결재를 여쭸으면 아니다', !run([d()], null, [{ t: now - D, mine: true, sj: '문의', b: 'ECO2702ZZ01 결재 부탁드립니다' }]).length && run([d()], null, [{ t: now - D, mine: true, sj: '문의', b: 'ECO2702ZZ99 결재 부탁드립니다' }]).length === 1); W.tabData = old; }
{   // 약속한 날이 지난 업체 줄 — 업체와 약속을 한 줄로. 모두 지어낸 것
  const I = g._in, x = (b, se) => ({ t: 1, mine: false, se: se || '<v@nate.com>', w: '바견본', b, sj: 'a', to: '', ps: [] }), c = { kind: 'nudge', who: '바견본', to: 'v@nate.com', t: +new Date(2027, 1, 3), sj: '견본', prom: { d: +new Date(2027, 1, 8), s: '견본 케이블 30개는 다음 주 월요일 발송 예정입니다' } };
  const G = { T: { k: [x('안녕하십니까 라라전자 바견본입니다'), x('마마상사 물건 말고 라라전자 것으로'), x('다다테크 입니다', '<z@q.com>')] } }, l = I.todoLine(G, c);
  ok('업체 이름과 약속한 말', I.firmName(G, c) === '라라전자' && /라라전자 바견본 님 — "견본 케이블 30개는 .*발송 예정입니다"/.test(l) && /약속한 2\/8 지남/.test(l));
  ok('이름을 못 찾으면 회사 주소, 개인 주소면 비운다', I.firmName({ T: {} }, { to: 'a@qzx.co.kr' }) === 'qzx.co.kr' && I.firmName({ T: {} }, c) === '' && I.firmName(G, { to: 'a@kortek.co.kr' }) === '');
  const s = '"가, 나" <a@b.c>,다 <d@e.f>,,\'라\' <g@h.i>'; ok('주소 줄 나누기는 옛 방법과 같다', JSON.stringify(I.addrs(s)) === JSON.stringify(s.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/))); }
{   // 우리 팀 다른 분이 먼저 답한 부탁 — 모두 지어낸 것
  const I = g._in, old = W.tabData, D = 864e5; W.tabData = { addressBook: [['나견본', 'me', '견본7팀'], ['사견본', 's', '견본7팀'], ['아견본', 'o', '견본2팀'], ['자견본', 'q', '견본5팀']].map((r) => ({ name: r[0], email: r[1] + '@kortek.co.kr', dept: r[2] })) };
  const m = (se, to, t, o) => Object.assign({ se: '<' + se + '@kortek.co.kr>', to: to + '@kortek.co.kr', t, mine: false, w: '', b: '' }, o), x = m('q', 'me', D), G = { id: 'me' }, f = (...L) => I.mateOf(G, x, [x].concat(L));
  ok('같은 팀이 물은 분께 답했으면 찾는다', !!f(m('s', 'q', 2 * D)));
  ok('다른 팀·다른 분께 쓴 글·물은 분 자신·이레 뒤·앞선 글·내 글은 아니다', !f(m('o', 'q', 2 * D), m('s', 'o', 2 * D), m('q', 'q', 2 * D), m('s', 'q', 9 * D), m('s', 'q', D / 2), m('me', 'q', 2 * D, { mine: true })));
  ok('뒤로 보낸다', I.bucket({ kind: 'reply', mate: 1, soon: Date.now() + D, to: 'q@kortek.co.kr' }, { away: {} }, Date.now()) === 2); W.tabData = old; }
{   // 해가 바뀐 뒤 첫 출근날 — 모두 지어낸 것
  const I = g._in, D = 864e5, now = +new Date(2027, 4, 3, 9), T0 = new Date().setHours(0, 0, 0, 0), mk = (o) => Object.assign({ kind: 'reply', sj: 'Fwd: 견본 구매', txt: '구매 완료되어 전표처리 요청드립니다', score: 5, age: 20, t: +new Date(2027, 3, 13), who: '도견본', to: 'd@kortek.co.kr' }, o);
  const c = I.costOld(mk(), now, '마견본'); I.costUp(c, now, null);
  ok('지난달 비용 부탁은 확인할 분과 함께 이번 주로', c.lateCost === 1 && !c.cost && c.score === 45 && /^4월에 받은 .*마견본 님께/.test(c.pre) && I.bucket(c, { away: {} }, now) === 1 && /비용 처리 답장/.test(I.whatOf(c)) && /지난달 비용 부탁/.test(I.whenOf(c)));
  const GC = { T: { a: [{ t: now - 9 * D, w: '바견본', se: 'b', sj: '[공지] 4월 경비 마감 일정 [2027년 5월 6일]', b: '협조 바랍니다' }, { t: now - 12 * D, w: '사견본', se: 's', sj: '4월 마감 공지', b: '비용 처리 4/26(월)까지 전달 부탁드립니다' }] } }, co = I.costCo(GC, now), e = I.costOld(mk(), now, I.costMan(GC, now), co);
  ok('모으는 분과 회사 마감을 가려 쓴다', I.costMan(GC, now) === '사견본' && co.d === +new Date(2027, 4, 6) && /5\/6 입니다\. 사견본 님께/.test(e.pre) && /회사 마감 5\/6/.test(I.whenOf(e)) && I.bucket(e, { away: {} }, now) === 0 && I.costCo(GC, now + 4 * D) === null);
  ok('이번 달 부탁과 비용이 아닌 글은 그대로', !I.costOld(mk({ t: +new Date(2027, 4, 1) }), now).lateCost && !I.costOld(mk({ txt: '나사 문의' }), now).lateCost);
  ok('지난 기한은 지났다고 적는다', /기한 지남/.test(I.nthSay({ due: T0 - D, n: 1 })) && /까지/.test(I.nthSay({ due: T0, n: 1 })) && I.soonHead([{ due: T0 - D }]) === '기한이 지난 것' && I.soonHead([{ due: T0 }]) === '기한이 다가온 것' && /지났거나/.test(I.soonHead([{ due: T0 }, { due: T0 - D }])));
  ok('사흘 안의 생산만 펼친다', /590011/.test(I.planSoon([{ due: T0 + 2 * D, no: ['590011'] }])) && I.planSoon([{ due: T0 + 9 * D, no: ['590011'] }, { due: T0 + D, say: '3월 초', no: ['1'] }]) === ''); }
{   // 곧 생산할 내 제품인데 동료에게 간 부탁 — 모두 지어낸 것
  const I = g._in, old = W.tabData, D = 864e5, now = Date.now(); W.tabData = { addressBook: [['나견본', 'me', '견본7팀'], ['사견본', 's', '견본7팀'], ['아견본', 'o', '견본2팀'], ['자견본', 'q', '견본5팀']].map((r) => ({ name: r[0], email: r[1] + '@kortek.co.kr', dept: r[2] })) };
  const m = (se, to, n, b, o) => Object.assign({ se: se + '@kortek.co.kr', to: to + '@kortek.co.kr', t: now - n * D, mine: false, w: '', sj: '견본 준비', b, ps: [] }, o), P = [{ no: ['590011'], due: now + 9 * D, say: '' }];
  const f = (L, p) => I.mateAsks({ id: 'me', my: '나견본', T: { k: L.sort((a, b) => a.t - b.t) }, R: {}, AD: {} }, p || P, now, { seen: {} }), a = () => m('s', 'q', 5, '590011 견본 파일 보냅니다'), q = (o) => m('q', 's', 1, '파일이 안 열립니다. 다른 형식으로 보내 주세요', o);
  const r = f([a(), q()]); ok('앞서 보낸 글의 번호로 잇는다', r.length === 1 && r[0].who === '사견본' && r[0].no.join() === '590011' && /자견본 님 → 사견본 님 \(590011/.test(I.mateLine(r[0])));
  ok('답했거나 나에게 온 것·다른 팀·다른 제품·먼 일은 아니다', !f([a(), q(), m('s', 'q', 0.5, '다시 보냅니다')]).length && !f([a(), q({ to: 's@kortek.co.kr, me@kortek.co.kr' })]).length && !f([m('o', 'q', 5, '590011 파일'), q({ to: 'o@kortek.co.kr' })]).length && !f([m('s', 'q', 5, '590099 파일'), q()]).length && !f([a(), q({ b: '문의사항 있으시면 회신 바랍니다.' })]).length && !f([a(), q()], [{ no: ['590011'], due: now - 3 * D, say: '' }]).length); W.tabData = old; }
{   // 카드 첫 줄과 묶음 — 지어낸 글
  const I = g._in, w = I.whatOf, n = Date.now(), D = 864e5, G = { away: { 'z@kortek.co.kr': [{ a: n + 5 * D, b: n + 9 * D, w: '출장' }] } }, b = (o) => I.bucket(Object.assign({ to: 'y@kortek.co.kr' }, o), G, n);
  ok('첫 줄은 누구께 무엇을', w({ kind: 'reply', who: '도견본', sj: 'Re: Fwd: [내부] (QWZX-77) 나사 길이 문의' }) === '도견본 님께 답장 — 나사 길이 문의' && /^팀원 3명에게 자료 다시 부탁/.test(w({ kind: 'due', deleg: {}, who: '가, 나, 다', sj: '견본 자료' })) && /^라견본 님께 결재 부탁 — \[견본 의뢰서\]/.test(w({ kind: 'apv', who: '라견본', sj: '[견본 의뢰서] QW' })) && /^sales 에 답장/.test(w({ kind: 'reply', who: 'sales', sj: '견본 가격 문의' })));
  ok('언제까지인지 적는다', /^월말 .* 전에$/.test(I.whenOf({ kind: 'reply', cost: n, t: n })) && /조립 전에$/.test(I.whenOf({ kind: 'reply', soon: n, t: n })));
  ok('오늘·이번 주·다음 주로 가른다', b({ kind: 'nudge', shipc: 1 }) === 0 && b({ kind: 'nudge', apw: n + 15 * D }) === 0 && b({ kind: 'due', due: 1, dleft: 10, deleg: {} }) === 0 && b({ kind: 'due', due: 1, dleft: 10 }) === 2 && b({ kind: 'due', due: 1, dleft: 5 }) === 1 && b({ kind: 'reply', cost: 1 }) === 1 && b({ kind: 'reply', soon: n + 12 * D }) === 1 && b({ kind: 'reply', to: 'z@kortek.co.kr' }) === 1 && b({ kind: 'reply' }) === 2); }
{   // 온 답 줄에 회사 주소 — 지어낸 글
  const L = g._in.cameLine, o = (se) => L({ t: Date.now(), who: 'sales', sj: '견본 문의', x: { se }, part: 1 });
  ok('바깥에서 온 답은 어느 회사인지', /sales\(vendor\.example\)/.test(o('sales <s@vendor.example>')) && !/\(kortek/.test(o('<a@kortek.co.kr>')) && /sales\(maker\.example\)/.test(L({ t: Date.now(), who: 'sales', sj: '견본', x: { se: 'sales' }, part: 1, T9: [{ mine: true, to: 's@maker.example, a@kortek.co.kr' }] }))); }
{   // 월말 비용 부탁 — 지어낸 글
  const f = g._in.costUp, mk = (o) => Object.assign({ kind: 'reply', sj: 'Fwd: 견본 구매', txt: '구매 완료되어 전표처리 요청드립니다', score: 5 }, o), d = (n) => +new Date(2027, 3, n);
  const cc = g._in.costClose, G9 = (sj, b) => ({ T: { a: [{ t: d(12), sj, b: b || '법인카드 비용을 전달 부탁드립니다', w: '마견본', se: 'm' }] } });
  ok('마감은 공지에 적힌 날', cc(G9('4월 마감 공지 (4/22 목요일 까지)'), d(26)).d === d(22) && !cc(G9('도면 마감 (4/22 까지)', '도면 보내 주세요'), d(26)) && !cc(G9('3월 마감 (3/22 까지)'), d(26)));
  { const c = f(mk(), d(26), cc(G9('4월 마감 공지 (4/22 목요일 까지)'), d(26))); ok('마감이 지났으면 지났다고 하고 오늘로', c.over9 === 1 && /4\/22 지남/.test(g._in.whenOf(c)) && /마견본 님께/.test(c.pre) && g._in.bucket(c, null, d(26)) === 0 && f(mk(), d(20), { d: d(22), w: '' }).cost === d(22)); }
  ok('월말 닷새 안의 비용 부탁은 위로', f(mk(), d(27)).score === 45 && f(mk(), d(30)).cost === d(30) && f(mk(), d(20)).score === 5 && f(mk({ txt: '견본 사진 보내 주세요' }), d(28)).score === 5 && f(mk({ kind: 'nudge' }), d(28)).score === 5); }
{   // 생산을 앞둔 제품에 온 기술 요청 답장 — 글·이름·숫자 모두 지어낸 것
  const I = g._in, old = W.tabData, t = +new Date(2027, 4, 20), D = 864e5; W.tabData = { addressBook: [{ name: '나견본', email: 'me@kortek.co.kr', dept: '견본5팀' }, { name: '구견본', email: 'g@kortek.co.kr', dept: '견본5팀' }, { name: '물류2팀', email: 'l@kortek.co.kr', dept: '물류2팀' }] };
  const pr = { t: t - 6 * D, mine: true, sj: '[알림] (QWZX-77) 나사 길이 문의', b: '나견본 입니다.\n나사 길이는 8.5mm 입니다.\n시험에서 문제점이 없어 이 길이로 결정했습니다.\n수고하십시요', to: 'bot_noreply@kortek.co.kr', cc: 'g@kortek.co.kr, l@kortek.co.kr' };
  const G = { my: '나견본', id: 'me', S: [{ file: 'QW', meta: { 기구담당자: '구견본', HW담당자: '회견본', FW담당자: '나견본' } }], T: { a: [pr], b: [] } }, mk = (o) => Object.assign({ kind: 'reply', k: 'b', f: 'QW', soon: t + 9 * D, plan9: { prep: t + 9 * D, due: t + 12 * D }, sj: 'Re: [알림] (QWZX-77) 나사 길이 문의 - 재검토 요청', txt: '수신: 물류 2팀 참조: 포장팀 안녕하세요. 나사 8.5 mm 가 판보다 깊이 2.75', who: '도견본', to: 'q@kortek.co.kr', t, x: { part: 1 } }, o);
  const c = I.techReply(G, mk()), s = c.diff.join('\n');
  ok('전에 한 답과 달라진 점을 보인다', /문제점이 없어 이 길이로 결정/.test(s) && /재검토 요청/.test(s) && /2\.75…/.test(s) && !/8\.5 ?mm,/.test(s) && /새로 들어온 부서: 포장팀/.test(s) && /확인할 분\S*.*: 기구 구견본$/m.test(s) && !/회견본/.test(s), s);
  ok('판단은 빈칸, 물어볼 것만 적고 같은 분들을 참조에', /\[확인 필요: 요청에 대한 우리 판단\]/.test(c.body) && /5\/29 사전 조립, 6\/1 생산 전에/.test(c.body) && !/까지 (회신|답|알려)|드리겠습니다/.test(c.body) && c.cc === 'g@kortek.co.kr, l@kortek.co.kr');
  ok('전문이 있거나 생산을 앞두지 않았으면 하지 않는다', !I.techReply(G, mk({ x: { part: 1, m: {} } })).tech && !I.techReply(G, mk({ soon: 0 })).tech && !I.techReply(G, mk({ kind: 'nudge' })).tech);
  ok('다른 분을 부르거나 부탁이 없는 글은 하지 않는다', !I.techReply(G, mk({ txt: '하견본 책임님, 나사 길이 확인 부탁드립니다' })).tech && !I.techReply(G, mk({ sj: 'Re: [알림] (QWZX-77) 나사 길이 문의', txt: '수정 사항 없습니다. 감사합니다' })).tech && !I.techReply(G, mk({ txt: 'Please review the screw issue' })).tech && !I.techReply(G, mk({ sj: 'Re: 견본 나사 단가', txt: '요청하신 단가 보내드립니다. 참조 부탁드립니다' })).tech && I.techReply(G, mk({ txt: '나견본 책임님 안녕하세요 생산팀 도견본 책임입니다. 길이 재검토 부탁드립니다' })).tech === 1);
  ok('전에 쓴 답이 없으면 없다고 적는다', /찾지 못했습니다/.test(I.techReply({ my: '나견본', id: 'me', T: { b: [] } }, mk()).diff[0])); W.tabData = old; }
{   // 일정표에 사전 조립일과 생산일이 따로 있으면 생산일을 쓴다 — 모두 지어낸 것
  const I = g._in, tb = { t: +new Date(2027, 1, 10), w: '견본', R: { 900001: { prep: '3/2', prod: '3/8', note: '먼저 조금' }, 900002: { prep: '4월 초', prod: '4월 초 예상' }, 900003: { prep: '', prod: '검토 중' }, 900004: { prep: '3/2', prod: '3/3' }, 900005: { prep: '3/2', prod: '3/5' } } }, own = { 900001: 'A', 900002: 'A', 900003: 'A', 900005: 'A' };
  const old = (d, m) => ({ no: '1', d: +new Date(2027, 2, d), t: tb.t + m * 864e5, w: 'x', f: 'A' }), R = I.planTable({ 900001: old(2, 3), 900005: old(20, 3) }, own, {}, tb), dd = (o) => (new Date(o.d).getMonth() + 1) + '/' + new Date(o.d).getDate();
  ok('사전 조립일이 아니라 생산일', dd(R[900001]) === '3/8' && dd({ d: R[900001].prep }) === '3/2' && R[900001].note === '먼저 조금');
  ok('시기만 있으면 시기로, 검토 중과 남의 것은 뺌, 나중 메일의 다른 날은 그대로', R[900002].vague && R[900002].say === '4월 초' && !R[900003] && !R[900004] && dd(R[900005]) === '3/20' && I.planTable({}, own, {}, null) && Object.keys(I.planTable({}, own, {}, null)).length === 0);
  ok('사전 조립일도 같이 적는다', /3\/8 예상\*\*\(사전 조립·검토 3\/2\) · 먼저 조금/.test(I.planLine({ no: ['900001'], f: 'A', due: R[900001].d, prep: R[900001].prep, note: R[900001].note, t: tb.t, w: '견본' }))); }
{   // 틀로 채운 단계 날짜
  const T = g._in.TMPL_GAPS.gap, add = (t, n) => { const d = new Date(t); while (n > 0) { const w = d.getDay(); if (w && w < 6) n--; d.setDate(d.getDate() + 1); } return +d; };
  const mk = (off) => { const K = Object.keys(T); let t = +new Date(2026, 9, 5); const L = [{ name: K[0].split('>')[0] + '*', at: t }]; K.forEach((k, i) => { t = add(t, T[k] + off(i)); L.push({ name: k.split('>')[1], at: t }); }); return L; };
  const a = g.tmplDates(mk(() => 0)), b = g.tmplDates(mk((i) => i % 3 ? 8 : 0)), c = mk(() => 0); c[0].done = true;
  ok('틀 그대로면 true, 손댄 일정은 false', a.tmpl && a.fit === a.n && a.n === 18 && !a.hasDone && !b.tmpl && b.rate < 0.6);
  ok('완료한 단계가 있거나 단계가 적거나 비면 틀이 아니다', !g.tmplDates(c).tmpl && g.tmplDates(c).hasDone && !g.tmplDates(mk(() => 0), 3).tmpl && g.tmplDates(mk(() => 0), 0).tmpl && !g.tmplDates(mk(() => 0).slice(0, 6)).tmpl && !g.tmplDates([]).tmpl && !g.tmplDates().tmpl); }
{   // 보고서에 넣는 짧은 줄
  const I = g._in, T = (m, d, y) => +new Date(y || 2027, m - 1, d), n = T(1, 2);
  const S = [I.shortOf('due', { sj: 'RE: ' + '긴 제목 '.repeat(30), due: T(1, 12), deleg: 1 }), I.shortOf('apv', { sj: '시험 의뢰서', who: '김견본' }), I.shortOf('reply', { sj: 'Fwd: 선반 도면', who: '이보기, 박시험' }), I.shortOf('plan', { no: ['1', '2'], due: T(1, 5), nw: { t: T(12, 25, 2026) } })];
  ok('60자 안쪽', S.every((s) => s.length <= 60)); ok('기한과 상대 이름', /^팀 자료 취합: 긴 제목.*\(기한 1\/12\)$/.test(S[0]) && S[1] === '김견본 님 결재 확인: 시험 의뢰서' && S[2] === '이보기 님 외 1명께 답: 선반 도면' && S[3] === '1/5 생산 대응: 1, 2 (12/25 새 일정 메일 확인)');
  { const x = (o) => Object.assign({ kind: 'reply', sj: 'a', t: n, line: '', short: 's', who: '가견본' }, o), M9 = I.monthPick([x({ kind: 'plan', at: T(2, 1), short: '2월 초 생산' }), x({ kind: 'plan', due: T(1, 6), short: '1/6 생산' }), x({ sj: 'RE: 선반 도면', bye: { a: T(1, 4), b: T(1, 12), w: '출장' } }), x({ sj: '간섭', at: T(1, 14), who: '나견본' }), x({ kind: 'boss', short: '팀장님 지시: 단추' }), x({ kind: 'boss', form: '상자', t: T(11, 26, 2026), short: '상자 기안 올리기 (11/26 팀장님 지시)' }), x({ short: '그냥 답' })], n, { max: 6 }).map((z) => z.text);
    ok('다음 달 할 일은 날짜순이고 시킨 일도 남는다', M9.join('|') === '1/4 전에 가견본 님(1/4~1/12 출장)께 답: 선반 도면|1/6 생산|1/14 조립 전에 나견본 님께 답: 간섭|2월 초 생산|상자 기안 올리기 (11/26 팀장님 지시)|팀장님 지시: 단추');
    const pl = (d, no, o) => x(Object.assign({ kind: 'plan', f: 'A', due: T(1, d), short: '1/' + d + ' 생산 대응: ' + no + ' (예상일)' }, o)), sh = (w) => x({ kind: 'ship', due: T(1, 15), warn: w, short: w ? '출하 어긋남' : '출하 맞음' });
    ok('이어지는 생산은 한 줄, 넘치면 맞는 출하부터 뺀다', I.monthPick([pl(6, '591'), pl(7, '592'), sh(0), sh(1), pl(18, '593', { f: 'B' })], n, { max: 3 }).map((z) => z.text).join('|') === '1/6~1/7 생산 대응: 591, 592 (예상일)|출하 어긋남|1/18 생산 대응: 593 (예상일)' && I.monthPick([pl(6, '591'), pl(7, '592', { f: 'B' }), sh(0)], n, {}).length === 3);
    ok('이미 올린 기안은 올리라고 하지 않는다', I.bossForm({ my: '홍길동' }, { s: '별도 전용 상자 기안하시고', t: 5 }, []) === '전용 상자' && I.prepName('새 상자 기안하시고') === '상자' && !I.bossForm({ my: '홍길동' }, { s: '별도 전용 상자 기안하시고', t: 5 }, [{ draftedAt: 9, drafterName: '홍길동', title: '상자 구매 건' }]) && !I.bossForm({ my: '홍길동' }, { s: '별도 전용 상자 기안하시고', t: 5 }, null)); }
  const x = (o) => Object.assign({ kind: 'reply', sj: 'a', t: n, line: '', short: 's' }, o), P = I.monthPick([x({ short: '답' }), x({ kind: 'nudge' }), x({ line: '참조로 받음' }), x({ t: n - 30 * 864e5 }), x({ kind: 'sys', sj: '근무계획 확인' }), x({ kind: 'due', due: T(1, 12), short: '기한' }), x({ kind: 'due', due: T(12, 20, 2026) })], n, {});
  ok('기한 있는 것부터, 기다리는 답·참조·근태·지난 기한은 뺌', P.map((p) => p.text).join() === '기한,답'); }
{   // 자르지 않는 것
  const K = g._in.keepAll; ok('명단·남은 기한·나에게만 온 부탁은 늘 보인다', K({ kind: 'list' }) && K({ kind: 'due', dleft: 0 }) && K({ kind: 'reply', direct: true })); ok('지난 기한·보통 답장은 5건 안에서', !K({ kind: 'due', dleft: -1 }) && !K({ kind: 'reply' }) && !K({ kind: 'nudge' })); }
{   // 카드번호 가리기
  const H = g._in.hideCard, n = ['1234', '5678', '9012', '3456']; ok('카드번호는 가린다', H('번호: ' + n.join('-') + ' 끝') === '번호: [카드번호 가림] 끝' && !/\d/.test(H(n.join(' ')))); ok('날짜·전화·발주번호는 그대로', ['2026-12-29 10:00', '010-1234-5678', '9100011111', '2026 2027 계획'].every((s) => H(s) === s)); }
{   // 📬 부탁한 것에 온 답은 숫자가 아니라 줄로
  const c = (o) => Object.assign({ kind: 'reply', t: +new Date(2026, 11, 24), who: '김견본', sj: 'RE: RE: 견본 일정', txt: '안녕하세요. 금요일에 보냅니다.', age: 3 }, o), I = g._in;
  const L = I.cameOf({ got: [c({ t: 1 }), c({ gone: 1 })], read: [c({ t: 5, part: 1 }), c({ kind: 'list' }), c({ age: 30 })] }); ok('확인한 것·오래된 것·명단은 빼고 늦은 것부터', L.length === 2 && L[0].t === 5);
  ok('누가 무엇에 답했는지', /^12\/24 김견본 님 — 견본 일정: "금요일에 보냅니다\."$/.test(I.cameLine(c({ txt: '안녕하세요 금요일에 보냅니다.' }))) && /원문을 열어 보세요$/.test(I.cameLine(c({ part: 1 }))) && / sales — /.test(I.cameLine(c({ who: 'sales' })))); }
{   // 자리 비울 때 넘기기
  const H = (s) => A.hand.test(s);
  ok('남의 출장에 넘겨줄 것은 내 인계가 아니다', !H('출장자한테 넘겨줄 자료 뭐 있어') && !H('출장 가는 분께 넘길 자료 뭐야') && !H('출장 간 동료한테 넘길 거 정리해줘') && H('출장 가기 전에 넘길 일 정리해줘') && H('휴가 동안 맡길 일 정리해줘'));
  ok('자리 비울 때 넘길 일을 묻는 말', ['나 다음 주에 자리 비우는데 누구한테 뭘 넘겨야 해?', '휴가 가기 전에 넘길 일 정리해줘', '출장 가는 동안 맡길 거 뭐 있어?', '업무 인수인계 준비해줘', '인계 글 써줘'].every(H));
  ok('남의 출장·프로젝트 이관·보통 물음은 아니다', !['다음 주에 누가 자리 비워?', '김하나 책임님이 출장인데 뭘 넘겨받아?', '이 프로젝트 새 담당에게 인수인계 자료 만들어줘', '양산 이관하려면 뭐가 남았어?', '다음 주 출장 준비해줘', '휴가 신청해줘', '출장비 정산 넘겨줘', '1번 넘겨줘: 김하나'].some(H));
  const T = +new Date(2026, 11, 23, 9), s = (o) => I.handSay(Object.assign({ who: '김하나', t: T, kind: 'nudge' }, o)).join(' ');
  ok('건마다 지금 상태와 맡길 말', /12\/23 에 김하나 님께 부탁드렸고/.test(s()) && /차례에 있습니다/.test(s({ kind: 'apv' })) && /1\/12 까지 회신/.test(s({ kind: 'due', due: +new Date(2099, 0, 12) })) && /기한\(12\/1\)이 지났고/.test(s({ kind: 'list', due: +new Date(2025, 11, 1) })) && /받은 메일/.test(s({ kind: 'reply' }))); }
{ const t = +new Date(2026, 11, 23, 9), l = I.todoLine({}, { kind: 'nudge', sj: '제목', why: '시험 일정 회신 요청', who: '김하나', t: t });
  const S = I.askS('안녕하세요? 연구소장입니다. 모임에서 활동 내역 발표를 준비해 주시기 바랍니다. 10분을 드립니다. 발표 부탁드리겠습니다. 업무 참고 부탁드립니다.');
  ok('부탁하는 문장만 뽑고, 지난 모임의 발표 준비는 앞 메일의 날짜로 뺀다', S.length === 2 && /지났습니다/.test(I.meetPast(S, '첫 모임을 12/22(화) 15:00 에 진행하겠습니다.', +new Date(2026, 11, 29, 9))) && I.meetPast(S, '날짜 없음', Date.now()) === '');
  ok('인사 물음표·사과·참고하라는 말은 부탁이 아니다', I.askS('안녕하세요? 잘 지내셨지요. Please accept our apologies. 각자 담당 제품 참고바랍니다.').length === 0);
  ok('소수점·주소에서 문장을 끊지 않는다', I.askS('두께 3.5mm 로 바꿔 주세요. 고맙습니다.')[0] === '두께 3.5mm 로 바꿔 주세요.');
  ok('다른 답에 줄 내 할 일 한 줄', /^- \[/.test(l) && /시험 일정 회신 요청/.test(l) && /기다리는 분 김하나/.test(l) && /부탁한 날 12\/23/.test(l) && !/\n/.test(l)); }
{ const d = (n) => +new Date(2026, 11, n, 7), q = { t: d(14), sj: 'Re: 111222 PBA 회로자재 멀티 등록 문의' }, z = (sj, n) => ({ t: d(n || 23), sj, w: '김하나' });
  ok('제목을 바꾼 완료 알림으로 끝난 부탁', !!I.closedBy(q, [z('[등록 및 수정완료][ECO1]111222 PBA 회로자재 멀티 등록')]));
  ok('번호가 다르거나, 먼저 왔거나, 완료 예정이면 끝난 것이 아니다', !I.closedBy(q, [z('[수정완료]333444 PBA 회로자재 멀티 등록'), z('[수정완료]111222 PBA 회로자재 멀티', 10), z('111222 PBA 회로자재 변경 완료 예정'), z('[수정완료]111222 도면')]));
  const e = [23, 24, 25, 28, 29].map((n, i) => ({ t: d(n), sj: '[현황] 요청', to: i ? 'me@a' : 'you@a' })), r = I.nth(e[4], e.concat({ t: +new Date(2026, 10, 23), sj: '[현황] 요청', to: 'me@a' }));
  ok('사이에 안 온 근무일이 있으면 그 뒤부터 센다', I.nth({ t: d(28), sj: 'a', to: 'm' }, [16, 17, 18, 23, 24, 25, 28].map((n) => ({ t: d(n), sj: 'a', to: 'm' }))).t0 === d(23));
  ok('되풀이 요청은 나에게 온 것만, 끊긴 지난달은 빼고 센다', r.n === 4 && r.t0 === d(24)); }
ok('개인 예약·결제 알림은 보낸 사람으로 뺀다', ['Korean Air', '"Trip.com" <kr@trip.com>', 'Hotels.com 한국', 'PRIVIA 여행', '아시아나항공', 'onlinesupport@eximbay.com'].every((s) => I.privSe(s)) && !['김견본 <kim@example.com>', 'Aaron Air <a@example.com>', '견본항공물류 <b@example.com>', ''].some((s) => I.privSe(s)));
{ const src = fs.readFileSync(path.join(__dirname, '..', 'js', '146-pm-agent.js'), 'utf8'), ks = (/on\(\) && \[([^\]]+)\]\.some/.exec(src)[1].match(/\w+/g)), gate = /var hit = [^;]+/.exec(src)[0], h = src.slice(src.indexOf('async function handle'));
  ok('넘겨받는 말은 입구와 처리에도 다 있다', ks.length >= 7 && ks.every((k) => { const u = k === 'cover' ? 'covQ(' : 'P.' + k + '.test'; return gate.includes(u) && h.includes(u); })); }
{ // 번호 뒤에 오는 여러 말 — VERB 에 없는 것(2026-12-29)
  const K = (q) => { const r = I.talk9(q); return r ? r.k + (r.a && r.k !== 'fix' ? ':' + r.a : '') : ''; }, W = [
    ['8번 다시 살려줘', 'undo'], ['2번 건너뛴 거 취소해줘', 'undo'], ['4번 복구해줘', 'undo'], ['3번 고치기 전으로 되돌려줘', 'was'], ['1번 원래대로 해줘', 'was'], ['5번 처음 초안으로', 'was'],
    ['2번은 왜 해야 돼?', 'why'], ['7번 이유가 뭐야', 'why'], ['6번 이건 왜 나온 거야?', 'why'], ['4번 원문 보여줘', 'raw'], ['3번 받은 글 읽어줘', 'raw'],
    ['1번 참조에 김견본 책임 넣어줘', 'ccin:김견본 책임'], ['2번 참조에서 박보기 빼줘', 'ccout:박보기'], ['1번 김견본 님도 참조로 넣어줘', 'ccin:김견본 님'],
    ['5번 말고 박보기 님한테 물어보는 걸로 바꿔줘', 'to:박보기 님'], ['4번 받는 사람을 김견본 책임으로 바꿔줘', 'to:김견본 책임'], ['3번에 1/8 까지 달라고 적어줘', 'fix'], ['2번 샘플 이야기는 빼줘', 'fix'], ['4번 담당자 누구야?', 'menu']];
  const no = W.filter((x) => K(x[0]) !== x[1]).map((x) => x[0] + ' → ' + K(x[0])); ok('번호 뒤의 여러 말 ' + no.join(' / '), !no.length);
  ok('뭐 남았는지', ['뭐 남았어?', '아직 몇 개 남았어?', '남은 거 뭐야', '안 한 거 뭐 있어?', '그럼 할 일 뭐 남았지?'].every((q) => A.left.test(q)) && !['견본제품 뭐 남았어?', '승인 뭐 남았어?', '남은 자재 뭐야'].some((q) => A.left.test(q)) && A.next.test('그럼 다음 거 보여줘')); }
ok('동료가 답할 것의 짧은 말', /^12\/28 생산 전 동료 답: 김견본 님 /.test(I.shortOf('mate', { due: +new Date(2026, 11, 28), who: '김견본', sj: 'RE: 시험용 도면 요청' })));
{ // 다른 분께 여쭙는 글로 바꾸기 — 카드번호는 어디에도 안 실린다
  const n = ['1234', '5678', '9012', '3456'].join(' '), x = { se: '박보기 <b@example.com>', to: 'me@example.com', sj: '구매 건', t: +new Date(2026, 11, 9), b: '전표 부탁드립니다. 카드번호: ' + n, m: { body2000: '전표 부탁드립니다. 카드번호: ' + n } }, c = { kind: 'reply', x, who: '박보기', sj: 'Fwd: 구매 건', t: x.t, asked: ['전표 부탁드립니다. 카드번호: ' + n], over9: 1, co9: +new Date(2027, 0, 7) };
  const a = I.askNote({ my: '나견본' }, c, '김견본', 'a@example.com'), z = (s) => !/\d{4} \d{4}/.test(s); ok('새로 여쭙는 글', a.to === 'a@example.com' && a.cc === '' && /김견본/.test(a.body) && /12\/9 박보기 님/.test(a.body) && /1\/7/.test(a.body) && !/^(RE|Fwd)/i.test(a.subject) && z(a.body) && I.quoteOf(Object.assign({}, c, a)) === ''); ok('딸려 가는 원래 글의 카드번호를 가린다', /Original Message/.test(I.quoteOf(c)) && z(I.quoteOf(c))); }
{ // 입구에 붙는 차례 — 다른 파일이 늦게 감싸 앞 표시를 지워도 할 일 화면이 붙는다(가짜는 시계뿐, 붙이는 코드는 진짜)
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', '146-pm-agent.js'), 'utf8'), a = src.indexOf('(function install() {', src.indexOf('var WEX9 = 0')), code = src.slice(a, src.indexOf('})();', a) + 5);
  const go = (start, later) => { let now = 0, Q = []; const W = { sendGanttQaMessage: start, _ganttQaShowConfirmButtons: () => {} }, run = new Function('window', 'setTimeout', 'wrapExec', 'var INST = 0, WEX9 = 0, IN9 = "", RUN = null, P = {};' + code);
    run(W, (f, ms) => Q.push([now + ms, f]), () => {}); let at = W.sendGanttQaMessage._pmAgent ? 0 : -1; while (Q.length && now < 12e4) { Q.sort((x, y) => x[0] - y[0]); const j = Q.shift(); now = j[0]; if (later && now >= later) { later = 0; W.sendGanttQaMessage = function () {}; at = -1; } j[1](); if (at < 0 && W.sendGanttQaMessage._pmAgent) at = now; } return at; };
  const f = (k) => Object.assign(function () {}, k ? { _deepQ: 1 } : {}), t = [go(f(1)), go(f(0)), go(f(1), 20000)];
  ok('늦게 붙어도 할 일 화면이 붙는다 ' + t.join('/'), t[0] === 0 && t[1] > 0 && t[1] <= 12000 && t[2] >= 20000 && t[2] <= 26000); }
ok('돌아온 말', ['2번은 왜 해야 돼?', '그럼 4번 보여줘', '뭐 남았어?'].every(I.backTo) && !['첫 번째 거 보여줘', '1번째 줄', '다음 거 보여줘', '그럼 언제 돼?', '고객한테 뭐라고 해?', '항공으로 하면?'].some(I.backTo));
{ // 한 분을 부르며 물은 자리 비움
  const old = W.tabData, D = (m, d) => +new Date(2099, m - 1, d); W.tabData = { addressBook: [{ name: '도견본', email: 'd@kortek.co.kr', dept: '견본8팀' }, { name: '라견본', email: 'r@kortek.co.kr', dept: '견본8팀' }] };
  const yes = ['도견본 책임 출장 동안 내가 대신 챙길 거 정리해줘', '도견본 책임님 휴가 가기 전에 받아둘 거 있어?', '도견본 출장 동안 챙길 거', '도견본 매니저님 다음 주 연차 전에 물어볼 거 뭐야?'], no = ['다음 주에 누가 자리 비워?', '모르는 책임 출장 동안 챙길 거', '도견본 책임 출장 신청 올려줘', '내 출장 전에 챙길 거', '도견본 책임 출장 언제야?'];
  ok('부른 이름 ' + yes.map(I.awayName).join('/') + ' | ' + no.map(I.awayName).join('/'), yes.every((q) => I.awayName(q) === '도견본') && no.every((q) => !I.awayName(q)));
  {   // 한 사람과 걸린 일 — 모두 지어낸 것
    const c = (o) => Object.assign({ kind: 'nudge', who: '도견본', sj: '제목', t: D(1, 1), f: 'X' }, o), o = { nm: '도견본', L: [], R: [], mate: [], G: {}, C: [c({ shipc: 1, why: '말한 출하일보다 생산이 늦습니다. 보내기 전에 확인하세요' }), c({ sj: 'RE: 도면 문의', who: '도견본, 라견본' }), c({ kind: 'reply', sj: 'FW: 치수 확인' }), c({ who: '라견본', sj: '남의 것' })] }, t = I.withSay(o), W8 = I.withCards(o);
    ok('아직 안 여쭌 것과 답을 기다리는 것을 가른다', /걸린 일은 3건/.test(t) && /\*\*여쭐 것\*\*\n1\. 말한 출하일보다 생산이 늦습니다\n/.test(t) && /\*\*답을 기다리는 것\*\*\n2\. 1\/1 에 부탁: 도면 문의/.test(t) && /\*\*내가 답할 것\*\*\n3\. 1\/1 "치수 확인"/.test(t) && !/남의 것/.test(t));
    ok('줄 차례가 메일 차례와 같다', W8.length === 3 && W8[0].shipc && W8[1].sj === 'RE: 도면 문의' && W8[2].kind === 'reply'); ok('없으면 없다고 한다', /찾지 못했습니다/.test(I.withSay({ ...o, C: [] })) && !/번 메일/.test(I.withSay({ ...o, C: [] }))); ok('메일을 쓸 수 있는 첫 번호를 알려 준다', /"2번 메일 써줘"/.test(I.withSay({ ...o, C: [c({ kind: 'due', deleg: 1 }), c({ kind: 'reply' })] })) && /"1번 메일 써줘"/.test(t));
    const bk = W.tabData || (W.tabData = {}), was = bk.addressBook; bk.addressBook = [{ name: '도견본', email: 'do@kortek.co.kr', dept: '견본팀' }, { name: '라견본', email: 'ra@kortek.co.kr', dept: '견본팀' }];
    ok('사람을 짚은 말만 받는다', ['도견본님이랑 걸린 일 뭐 있어', '도견본 책임님과 남은 일', '도견본님께 한 번에 여쭤볼 것 정리해줘', '도견본 팀장님한테 물어볼 거 뭐야'].every((q) => I.withName(q) === '도견본') && !['도견본님께 여쭤볼 것 메일 써줘', '도견본님 출장 전에 물어볼 것', '590001 도견본님이랑 걸린 일', '없는이님이랑 걸린 일', '도견본님께 물어봤어?', '도견본님이 부탁한 일 뭐야'].some(I.withName)); const Q = I.toldQ, o9 = Q('도견본님께 ZIP 파일 다시 보내달라는 메일 써줘'), M = [c({ sj: '라견본 님이 부탁한 것', x: { b: 'ZIP 이 안 열려요. 다시 보내 주세요' }, matec: 1 }), c({ sj: '고객 승인 확인', why: '터치 승인', apw: 1 })];
    ok('사람과 물건을 짚은 메일 부탁을 안다', o9 && o9.nm === '도견본' && o9.W.join() === 'ZIP' && Q('도견본 책임님께 터치 승인 됐는지 여쭤보는 메일 써줘') && !Q('도견본님께 내일 회의 취소됐다고 알리는 메일 써줘') && !Q('도견본님께 수량은 5개라고 확인 메일 써줘') && !Q('없는이님께 ZIP 다시 보내달라는 메일 써줘') && !Q('도견본님께 확인 부탁 메일 써줘'));
    ok('낱말이 맞는 하나만 고른다', I.toldPick(M, ['ZIP']) === M[0] && I.toldPick(M, ['터치', '승인']) === M[1] && !I.toldPick(M, ['STEP']) && !I.toldPick([M[0], M[0]], ['ZIP'])); bk.addressBook = was; }
  const t = I.awaySay({ nm: '도견본', L: [{ a: D(1, 4), b: D(1, 12), w: '출장' }], C: [{ kind: 'reply', who: '도견본', sj: 'Fwd: 견본 도면', t: D(1, 1), f: 'X' }, { kind: 'due', deleg: {}, who: '라견본, 도견본', sj: '견본 자료', due: D(1, 10), t: D(1, 1), f: 'X' }, { kind: 'reply', who: '라견본', sj: '남의 일', t: D(1, 1), f: 'Y' }], mate: [{ who: '도견본', w: '라견본', ask: '파일을 다시 보내 주세요', no: ['590001'], due: D(1, 18), t: D(1, 1) }], plan: [{ f: 'P1', no: ['590001'], due: D(1, 18), t: D(1, 1), w: '라견본' }, { f: 'P2', no: ['590002'], due: D(1, 6), t: D(1, 1), w: '라견본' }], files: ['P1'], R: [], S: [], G: {} });
  ok('그분과 걸린 것만', /받을 것 2건, 내가 답할 것 1건/.test(t) && /돌아오시고 6일 뒤/.test(t) && /비우시는 동안/.test(t) && !/590002|남의 일/.test(t)); W.tabData = old; }
{ // 올리겠다고 한 설계변경이 결재 문서함에 없는 것
  const D = 864e5, now = Date.now(), t = now - 7 * D, x = (b, o) => Object.assign({ mine: false, t, sj: 'Re: 견본 문서 확인', b, w: '도견본', se: '도견본 <d@kortek.co.kr>', to: 'z@kortek.co.kr', ps: ['P1'] }, o), old = W.tabData;
  W.tabData = { addressBook: [{ name: '도견본', email: 'd@kortek.co.kr', dept: '견본8팀' }] }; const V = (s) => { const v = I.ecoVow(s, t); return v ? Math.round((v.d - new Date(t).setHours(0, 0, 0, 0)) / D) : null; };
  ok('올리겠다는 날', V('시험이 끝나 문서 변경은 금일 E.C.O 상신 예정입니다.') === 0 && V('내일 ECO 올리겠습니다.') === 1 && V('금일 E.C.O 상신 부탁드립니다.') === null && V('오늘 자료 송부 예정입니다.') === null && V('E.C.O 상신했습니다.') === null);
  const go = (y, docs, due) => I.vowEco({ my: '나견본', T: { a: [y] } }, [{ f: 'P1', no: ['590001'], due: now + due * D }], docs, {}), b = '문서 변경은 금일 E.C.O 상신 예정입니다.', d0 = [{ drafterName: '라견본', formName: 'E.C.O', draftedAt: new Date(now).toISOString() }];
  const c = go(x(b), d0, 8)[0]; ok('생산 전인데 올린 문서가 없으면 여쭌다', !!c && c.to === 'd@kortek.co.kr' && /상신/.test(c.subject) && I.quoteOf(c) === '' && /설계변경을 올리셨는지/.test(I.whatOf(c)));
  const b9 = b + ' 상자 값은 따로 넣을 수가 없기 때문에, 현재 결재 진행중인 https://x.kr/1 E.C.O 문서에 A7 로 적용되어 있습니다.', c9 = go(x(b9), d0, 8)[0];
  ok('이미 다른 결재 문서에 들어 있으면 급한 것이 아니다', c9 && !c9.vw9 && c9.voc9 === '현재 결재 진행중인 ECO 문서에 A7 로 적용되어 있습니다' && !/생산 전/.test(I.shortOf('nudge', c9) + c9.subject + c9.body) && c9.score < c.score && /문서 정리/.test(I.shortOf('nudge', c9)) && c.vw9 && !c.voc9);
  ok('적용 예정·안 됨은 아니다', !I.appliedIn('ECO 에 적용 예정입니다.') && !I.appliedIn('결재 문서에 아직 반영 안 됐습니다.') && !I.appliedIn('ECO 에 적용되어 있는지 확인 바랍니다.'));
  ok('올렸거나, 멀었거나, 다른 제품이면 아니다', !go(x(b), d0.concat({ drafterName: '도견본', formName: 'E.C.O', draftedAt: new Date(now - 5 * D).toISOString() }), 8).length && !go(x(b), d0, 40).length && !go(x(b, { ps: ['P2'] }), d0, 8).length && !go(x(b), [], 8).length); W.tabData = old; }
ok('업체 분은 전에 부른 직함으로, 제목은 RE 하나', I.honBy('도업체', [{ mine: 1, b: '안녕하십니까. 도업체 부장님 ! 견본 부탁드립니다.' }]) === '도업체 부장님' && I.honBy('라업체', [{ mine: 0, b: '라업체 과장님' }]) === '라업체님' && I.reSubj('Re:RE: 견본 요청') === 'RE: 견본 요청');
{
    const N9 = +new Date(2026, 11, 29, 21), mq = q => { const o = I.monthQ(q, N9); return o ? o.y + '-' + o.n : ''; };
    ['1월에 마감 걸린 내 일 날짜순으로 알려줘', '1월까지 해야 할 일 뭐야?', '다음 달 기한 있는 내 업무 정리해줘', '내년 1월 마감인 할 일 보여줘'].forEach(q => ok('달 마감 물음: ' + q, mq(q) === '2027-1'));
    ['나 1월에 기한 있는 거 뭐 있어?', '다음달까지 끝내야 할 일 전부 보여줘', '1월 마감 업무 정리해줘'].forEach(q => ok('달 마감 물음 2: ' + q, mq(q) === '2027-1'));
    ['다음 달 마감 뭐 뭐 있지?', '1월까지 처리할 일 알려줘'].forEach(q => ok('달 마감 물음 3: ' + q, mq(q) === '2027-1')); ['1월로 넘어가는 미회신 뭐야', '답장 안 온 채로 내년 되는 거 알려줘'].forEach(q => ok('넘어가는 답 물음 3: ' + q, I.waitQ(q)));
    ok('내년으로', I.waitQ('회신 못 받고 내년으로 넘어가는 거 정리해줘')); ok('월 마감 일정은 넘김', mq('1월 비용 마감 언제야') === '' && mq('1월 마감 보고서 써줘') === '');
    { const w = '. 그 뒤 1/2 에 도견본 님이 새 일정 메일("가")을 보냈습니다. 날짜를 읽지 못했으니 열어 보세요', z = I.nwOnce('- 가' + w + '\n- 나' + w); ok('새 일정 안내는 한 번', z.split('열어 보세요').length === 2 && /^- 가\n- 나\n/.test(z)); }
    ok('이번 달', mq('이번 달 마감인 내 일 뭐야') === '2026-12');
    ['도견본 1월까지 해야 할 일 뭐야?', '라견본 님 1월 마감 할 일 뭐야', '11월 마감 지난 내 일 뭐야', '1월 5일까지 해야 할 일 뭐야', '1월 생산 뭐야', '간트에서 1월 마감인 내 일 알려줘'].forEach(q => ok('넘길 말: ' + q, mq(q) === ''));
    ['연말에 답 못 받고 1월로 넘어가는 거 뭐야?', '답 안 온 거 중에 해 넘기는 거 알려줘'].forEach(q => ok('넘어가는 답 물음: ' + q, I.waitQ(q)));
    ['고객이 답 못 받은 거 뭐야', '상자 견적 답 못 받고 1월로 넘어가는 거 뭐야', '연말 휴무 언제야', '답 없어', '답 안 온 건 빼줘'].forEach(q => ok('넘길 말: ' + q, !I.waitQ(q)));
    const T9 = [{ kind: 'due', due: +new Date(2027, 0, 12), t: 2, line: '- 둘째' }, { kind: 'plan', due: +new Date(2027, 0, 6), t: 1, line: '- 첫째' }, { kind: 'mate', due: +new Date(2027, 0, 9), t: 1, line: '- 동료' }, { kind: 'nudge', due: 0, t: 5, line: '- 기다림' }, { kind: 'reply', due: +new Date(2026, 11, 30), t: 1, line: '- 섣달' }], s9 = I.monthSay(T9, I.monthQ('1월까지 해야 할 일 뭐야?', N9));
    ok('날짜순·동료 따로·날짜 없는 수', /2건입니다/.test(s9) && s9.indexOf('첫째') < s9.indexOf('둘째') && /동료가 답할 것\(1건\)/.test(s9) && /할 일이 1건/.test(s9) && !/섣달/.test(s9));
    ok('답 못 받은 것만', /1건입니다/.test(I.waitSay(T9)) && /기다림/.test(I.waitSay(T9)) && !/첫째/.test(I.waitSay(T9)) && /없습니다/.test(I.waitSay([])));
}
{
    const a = { kind: 'nudge', who: '도견본', to: 'do@x.kr', sj: '견본 재고 일정' }, b = { kind: 'nudge', who: '라견본', to: 'ra@x.kr', sj: '시험 분석 회신' }, c = { kind: 'nudge', who: '라견본', to: 'ra@x.kr', sj: '상자 규격' }, z = { kind: 'nudge', who: '모름', to: '', sj: '가' }, W = [a, b, z], C = [a, b, c, z], n = q => I.listPick(q, W, C).map(x => x.sj).join('/');
    ok('두 번째 거', n('두 번째 거 재촉하는 메일 써줘') === '시험 분석 회신'); ok('1번', n('1번 재촉해줘') === '견본 재고 일정'); ok('주소 모르면 넘김', n('3번 재촉해줘') === '' && n('7번 재촉해줘') === '');
    ok('이름과 이야기', n('라견본 님께 상자 확인 메일 써줘') === '상자 규격'); ok('이름만이면 그분 것 모두', n('라견본 님께 재촉 메일 써줘') === '시험 분석 회신/상자 규격');
    ok('카드에 없는 이야기는 넘김', n('라견본 님께 회식 장소 확인 메일 써줘') === '' && n('바견본 님께 재촉 메일 써줘') === '' && n('두 번째 거 자세히 보여줘') === '' && n('2번 말고 1번 재촉해줘') === '');
}
{
    const M = [], T = 6e4 * 60; for (let i = 0; i < 6; i++) { M.push({ mine: 1, t: i * T + 1e12, to: 'do@x.kr', cc: 'old@x.kr, ra@x.kr', sj: '가' }); M.push({ t: i * T + 1e12 + 6e4, sj: 'Delivery failure', to: '' }); M.push({ mine: 1, t: i * T + 1e12 + 18e5, to: 'do@x.kr', cc: 'ra@x.kr', sj: '나' }); }
    ok('거의 늘 반송과 겹치는 주소만', Object.keys(I.deadAddr(M)).join() === 'old@x.kr'); ok('반송이 드물면 없음', !Object.keys(I.deadAddr(M.slice(0, 6))).length);
}
['연말까지 답 없는 거 정리', '내가 보낸 메일 중 답 안 온 거 뭐야', '아직 답 못 받은 거 알려줘'].forEach(q => ok('답 없음 물음: ' + q, !!I.waitQ(q)));
{ const L = [{ f: 'A_01', who: '도견본', sj: '가', line: '' }, { f: 'B_02', who: '라견본, 도견본', sj: '나', line: '' }, { f: '', who: '라견본', sj: 'Zebron 다', line: '' }], n = (o, f) => I.waitCut(L, o, f).map(x => x.sj).join('/');
  ok('사람으로 거르기', n({ prod: [], who: '도견본' }) === '가/나'); ok('제품은 파일이나 제목으로', n({ prod: ['ZEBRON'], who: '' }, ['A_01']) === '가/Zebron 다'); ok('둘 다', n({ prod: ['ZEBRON'], who: '도견본' }, ['A_01']) === '가'); ok('안 거름', n({ prod: [], who: '' }) === '가/나/Zebron 다');
  ok('이름이 뒤에 와도', I.listPick('상자 규격 라견본 님께 확인하는 메일 써줘', [], [{ kind: 'nudge', who: '라견본', to: 'ra@x.kr', sj: '상자 규격' }]).length === 1 && !I.listPick('회식 라견본 님께 확인하는 메일 써줘', [], [{ kind: 'nudge', who: '라견본', to: 'ra@x.kr', sj: '상자 규격' }]).length); }
{ const td = W.tabData; W.tabData = Object.assign({}, td, { addressBook: [{ name: '도견본', dept: '견본팀', email: 'do@x.kr' }] });
  ok('올렸는지 여쭈는 말', I.upAsk('도견본 책임한테 올라갔는지 물어봐줘') === '도견본' && I.upAsk('도견본 님께 상신하셨는지 확인 메일 써줘') === '도견본');
  ok('조회하는 말은 넘김', !I.upAsk('도견본 결재 어디까지 올라갔어?') && !I.upAsk('바견본 책임한테 올라갔는지 물어봐줘') && !I.upAsk('도견본 책임한테 회식 물어봐줘') && I.upAsk('도견본 님께 결재 확인 부탁 메일 써줘') === '도견본' && I.upAsk('도견본 책임께 결재 부탁드린다고 메일 하나 써줘') === '도견본');
  ok('결재·설계변경 카드만', I.upCards([{ kind: 'nudge', who: '도견본', to: 'do@x.kr' }, { kind: 'nudge', vw9: 1, who: '도견본', to: 'do@x.kr' }], '도견본').length === 1); W.tabData = td; }
{ const t = +new Date(2030, 2, 1), m = { id: 'y|1', t, w: '도견본', who: '라견본', no: ['590011'], due: t + 9e8, sj: 'Re: 상자 모형', ask: '모형을 다시 보내 주세요.', x: {}, seE: 'do@x.kr', to: 'ra@x.kr' }, G = { my: '나견본' }, c = I.mateCard(G, m, t + 3e8);
  ok('대신 여쭙는 글은 부탁한 분을 참조에', c.to === 'ra@x.kr' && c.cc === 'do@x.kr' && /라견본님 !/.test(c.body) && /도견본님이 부탁하신/.test(c.body) && /모형을 다시 보내/.test(c.body) && !I.quoteOf(c));
  const W = I.awayCards({ nm: '라견본', L: [], G, mate: [m], C: [{ kind: 'reply', who: '라견본', to: 'ra@x.kr' }, { kind: 'due', deleg: {}, who: '라견본, 도견본', to: 'a@x.kr' }, { kind: 'nudge', who: '도견본', to: 'b@x.kr' }] });
  ok('답의 줄 차례대로', W.length === 3 && W[0].matec && !W[1].to && W[2].kind === 'reply');
  I.deadKeep({ 'old@x.kr': 1 }); ok('반송 주소를 바로 내줌', g.deadAddrs().join() === 'old@x.kr'); }
{ const td = W.tabData; W.tabData = { addressBook: [{ name: '도견본', dept: '견본팀', email: 'do@kortek.co.kr' }] }; const t = +new Date(2030, 2, 1), G = { my: '나견본', AD: { 도견본: { 'do@kortek.co.kr': 1 } } }, L = [{ no: ['590011'], due: t + 9e8, prep: t + 8e8, t, w: '도견본', f: 'a', nw: { t: t + 1e8, w: '도견본', sj: '새 일정' } }, { no: ['590012'], due: 0, say: '4월 초', t, w: '도견본', f: 'a', nw: { t: t + 1e8, w: '도견본', sj: '새 일정' } }];
  { const R = (no, c, d, k) => ({ no, c, d, k }), L = [R('590011', '190001', 'LABEL STICKER>PDT, PET, 40x20, ID, WHT', '삭제'), R('590011', '190002', 'LABEL STICKER>PDT, PAP, 9x9, WHT', '추가'), R('590011', '190003', 'LABEL STICKER>PDT, PET, 40x20, SLV', '추가'), R('590012', '190004', 'SCREW MACHINE>FH', '수량'), R('590011', '390001', 'PBA-CNV>견본, R0', '삭제'), R('590011', '390002', 'PBA-CNV>견본, R1', '추가'), R('590012', '190005', 'WHEEL(D)>둥근 것', '추가')], x = I.chgSay(L, ['590011']), y = I.chgSay(L, ['590012']);
    ok('그 제품에서 바뀌는 것만, 비슷한 것끼리 교체', x.s === '라벨 교체·추가, 컨버터 교체' && x.t === '라벨 교체(190001 → 190003), 라벨 추가(190002), 컨버터 교체(390001 → 390002)' && y.t === '나사 수량 변경(190004), WHEEL 추가(190005)' && I.chgSay(L, ['590013']) === null); }
  ['출하 날짜가 생산이랑 안 맞는 거 영업에 알리는 메일 써줘', '상자 3/9 출하가 생산보다 빠르다고 영업에 메일 작성해줘'].forEach(q => ok('출하 어긋남 메일: ' + q, I.shipAsk(q)));
  ['출하 날짜 알려줘', '고객께 출하 안내 메일 써줘', '생산이 늦는다고 메일 써줘', '출하가 생산보다 빠른 거 뭐 있어'].forEach(q => ok('출하 어긋남 메일이 아닌 말: ' + q, !I.shipAsk(q)));
  { const C = [{ shipc: 1, sj: 'Boxer (590011) 20대', f: 'P_BOXER', shipDue: +new Date(2030, 2, 9) }, { sj: '다른 일', f: '' }], n = q => I.shipPick(C, q).length; ok('짚은 제품과 날짜가 맞을 때만', n('영업에 써줘') === 1 && n('boxer 3/9 출하') === 1 && n('3월 9일 출하') === 1 && n('wheel 출하') === 0 && n('4/2 출하') === 0 && n('590012 출하') === 0); }
  { const o = I.planAsk('도견본님 일정 메일에서 내 제품 날짜 알려줘'), t9 = +new Date(2030, 2, 1, 9), pl = [{ no: ['590011'], due: +new Date(2030, 2, 9), prep: +new Date(2030, 2, 8), t: t9, w: '도견본', nw: { t: t9 + 3 * 864e5, w: '도견본', sj: '일정' } }], x = I.planTell(pl, '도견본');
    ok('날짜를 묻는 말과 메일을 써 달라는 말을 가른다', o.tell && o.who === '도견본' && !I.planAsk('도견본 님께 내 제품 날짜 물어보는 메일 써줘').tell && !I.planAsk('그럼 내 제품 날짜만 알려 달라고 도견본 님께 메일 써줘').tell);
    ok('못 읽은 것부터 말하고 아는 날짜는 어느 메일 것인지', /3\/4 도견본 님 일정 메일은.*읽지 못했습니다/.test(x) && /3\/1 도견본 님 메일의 날짜/.test(x) && /590011: 3\/9 생산, 사전 조립·검토 3\/8/.test(x) && x.indexOf('못했습니다') < x.indexOf('590011') && I.planTell(pl, '라견본') === '' && /적힌 내 제품 날짜/.test(I.planTell([Object.assign({}, pl[0], { nw: null })], '')));
    ok('무엇을 바꾸는 설계변경인가', I.vowOf('뚜껑 색 자료 변경은 금일 ECO상신 예정입니다') === '뚜껑 색 자료 변경' && I.vowOf('금일 ECO 상신 예정입니다') === '');
    const w = I.awaySay({ nm: '도견본', L: [], C: [], mate: [], plan: [], files: [], S: [], me: 'do@kortek.co.kr', G: { id: 'na' }, R: [{ ans: false, x: { t: t9, sj: '업무 지원 요청', b: '자세한 내용은 첨부 파일을 봐 주세요', to: '나견본 <na@kortek.co.kr>, 라견본 <ra@kortek.co.kr>', cc: '' } }] });
    ok('맡긴 일이 맨 앞, 첨부라 모른다고, 같이 받은 분', /나에게 맡긴 일 1건/.test(w.split('\n')[1]) && /첨부에 있어 앱은 모릅니다/.test(w) && /같이 받은 분: 라견본 님\./.test(w) && !/나견본 님,/.test(w) && w.split('업무 지원 요청').length === 2); }
  ok('내 제품 날짜를 여쭈는 말', I.planAsk('그럼 내 제품 날짜만 알려 달라고 도견본 님께 메일 써줘').who === '도견본' && !!I.planAsk('우리 제품 생산 일정 바뀐 거 있는지 물어봐줘') && !I.planAsk('내 제품 생산 날짜 언제야?') && !I.planAsk('도견본 님께 상자 날짜 메일 써줘'));
  const c = I.planCard(G, L, '도견본'); ok('내 제품만, 아는 날짜와 함께', c && c.to === 'do@kortek.co.kr' && /590011: \d/.test(c.body) && /590012: 4월 초/.test(c.body) && !I.quoteOf(c)); ok('다른 분께는 넘김', !I.planCard(G, L, '라견본')); W.tabData = td; }
{ const L = [{ kind: 'nudge', who: '도견본', sj: '가', t: 1, line: '- 가' }]; ok('뺀 최근 것은 몇 건인지', /3일이 안 된 것 2건은 뺐습니다/.test(I.waitSay(L, { prod: [], who: '' }, 2)) && !/뺐습니다/.test(I.waitSay(L, { prod: [], who: '' }, 0)) && /최근 것까지\)/.test(I.waitSay(L, { prod: [], who: '', rec: 1 }, 0)) && /뺐습니다/.test(I.waitSay([], { prod: [], who: '' }, 1)));
  ok('최근 것까지', !!I.waitQ('최근 것까지 답 안 온 거 보여줘')); }
{ const t = +new Date(2030, 2, 1), G = { my: '나견본', AD: { 도견본: { 'do@kortek.co.kr': 1 }, 라견본: { 'ra@kortek.co.kr': 1 } } }, d = (id, n) => ({ id, title: '[ECO9001AA0' + id + '] 상자 변경 ' + id, drafterName: n, draftedAt: '2030-02-2' + id, currentUsers: '바견본' }), c = I.ecoOf(G, { f: 'a', due: t, no: ['590011'], D: [d(1, '도견본'), d(2, '라견본')] }, 'k'), z = I.ecoOnly(G, c, '라견본');
  ok('부른 분 것만', c.who === '도견본, 라견본' && z.who === '라견본' && z.to === 'ra@kortek.co.kr' && /상자 변경 2/.test(z.body) && !/상자 변경 1/.test(z.body) && /도견본 님께 결재 확인 메일/.test(z.pre) && I.ecoOnly(G, z, '라견본') === z); }
ok('부품 번호만', I.ecoNos('590011_상자가 빠졌습니다. 전화 032-590099\n-----Original Message-----\n590077').join() === '590011');
{ const L = [{ id: 1, eco: 'ECO9001AA01', who: '도견본', turn: '라견본', body: '추가 11590022590011LABEL 1' }], h = I.ecoIn(L, ['590011', '590012']); ok('결재 중 문서에 든 것', h.length === 1 && h[0].nos.join() === '590011' && !h[0].all && /ECO9001AA01 에 포함, 결재 중\(라견본 님 차례\)/.test(h[0].say) && !I.ecoIn(L, ['590013']).length); }
{ const now = +new Date(2030, 2, 6, 10), D = 864e5, dq = q => I.dutyQ(q, now), k = q => (dq(q) || {}).k;
  ['할 일 목록 보여줘', '오늘 내가 처리해야 되는 거 골라줘', '오늘 할 일 뭐야', '지금 급한 일 뭐 있어?', '내가 꼭 해야 할 거 알려줘'].forEach(q => ok('오늘 할 일 물음: ' + q, k(q) === 'day'));
  ['출장 가기 전에 마무리할 일 정리해줘', '출장 전에 챙길 거'].forEach(q => ok('출장 전 물음: ' + q, k(q) === 'trip')); ['다음 주에 챙길 거 알려줘', '4월 첫 주에 내가 신경 쓸 일', '이번 주 꼭 해야 하는 일'].forEach(q => ok('주 물음: ' + q, k(q) === 'week'));
  ['오늘 할 일 처리해줘', '내 할 일 준비해줘', '상자 할 일 뭐야', '도견본 님이 할 일 알려줘', '오늘 일정 뭐야', '오늘 회의 뭐 있어', '출장 가는 사람 알려줘', '오늘 할 일 노트에 정리해줘', '4월에 할 일', '어제 한 일 정리해줘', '출장 일정 정리해줘'].forEach(q => ok('넘기는 말: ' + q, !dq(q)));
  const w = I.dutyQ('4월 첫 주에 챙길 거', now); ok('첫 주는 첫 월요일이 든 주까지', w.a === +new Date(2030, 3, 1) && w.z === +new Date(2030, 3, 8)); const n1 = I.dutyQ('새해 첫 주에 챙길 거', +new Date(2030, 11, 30)); ok('해가 바뀌어도', n1.a === +new Date(2031, 0, 1) && n1.z === +new Date(2031, 0, 13));
  const t0 = +new Date(2030, 2, 6), L = [{ kind: 'plan', due: t0 + 9 * D, t: now, short: '3/15 생산 대응: 590011 (3/2 새 일정 메일 확인)' }, { kind: 'turn', due: 0, t: now, short: '결재: 상자' }, { kind: 'sys', due: t0 + D, t: now, short: '시스템 입력: 반납까지 3일 남… (기한 3/7)' }, { kind: 'reply', due: 0, t: now, short: '도견본 님께 답: 뚜껑', line: '- [✉️ 답장 · 회사 마감 3/14] 뚜껑' }, { kind: 'nudge', due: 0, t: now, short: '라견본 님 답 확인: 색' }, { kind: 'mate', due: t0, t: now, short: '동료' }];
  const a = I.dutySay(L, dq('오늘 할 일 뭐야'), now, { L: ['3/6 10:00 견본 모임'] }).t; ok('오늘 답의 차례', /^📌 \*\*오늘 가장 먼저 하실 것: 시스템 입력: 반납/.test(a) && /- 결재: 상자/.test(a) && a.indexOf('바로 하실 것') < a.indexOf('다가오는 날짜') && /- 도견본/.test(a) && /3\/14 마감/.test(a) && /- 라견본/.test(a) && !/동료|일 남/.test(a) && /3\/2 에 온 새 일정 메일/.test(a) && /견본 모임/.test(a));
  const b = I.dutySay(L, dq('다음 주에 챙길 거'), now, { err: 1, L: [] }).t; ok('다음 주 답', b.indexOf('그때 날짜가 걸린 것** 2건') > 0 && b.indexOf('그 전에 하실 것** 2건') > 0 && !/답하실 것/.test(b) && /일정\*\* 읽지 못했습니다/.test(b));
  { const o9 = (f, to, n, e, sj) => ({ f, to, cc: '', t: t0 - 9 * D, end: t0 + e * D, n, sj: sj || '상자' }), R = I.dlDue([o9('도견본 <do@x.kr>', '나견본 <na@x.kr>', '상자 조립 설명서.pptx', 1), o9('도견본 <do@x.kr>', '나견본 <na@x.kr>', '상자 도면.zip', 1), o9('도견본', '라견본', '뚜껑 도면.zip', 1), o9('나견본', '라견본/책임/개발', '대용량 첨부파일 1 개 (Large Attachment 1 ) 뚜껑 명세서.xlsx', 2), o9('나견본 <na@x.kr>', '나견본 <na@x.kr>', '내 도면.zip', 1), o9('도견본 <do@x.kr>', '나견본 <na@x.kr>', '견본 조립 사진.zip', 1, '출장 보고'), o9('도견본 <do@x.kr>', '나견본 <na@x.kr>', '늦은 도면.zip', 5), o9('도견본 <do@x.kr>', '나견본 <na@x.kr>', '지난 도면.zip', -1)], 'na', '나견본', t0, t0 + 3 * D), S = I.dlSay(R);
    ok('기한이 끝나는 큰 첨부', R.length === 2 && R[0].N.length === 2 && !R[0].mine && R[1].mine && R[1].who === '라견본' && /3\/7 까지\*\* 내려받기: 도견본 님이.*외 1개/.test(S) && /라견본 님이 받으셨는지 확인.*뚜껑 명세서/.test(S) && I.dlSay([]) === '' && I.dutySay(L, dq('오늘 할 일 뭐야'), now, null, null, S).t.indexOf('곧 못 받게') > 0); }
  { const T = t0 - D, X = m => ({ sj: '상자 손잡이 확인', w: '도견본', mine: m, t: T }), b = (o) => I.baseOf(Object.assign({ kind: 'nudge', who: '도견본', sj: '상자 손잡이', t: T }, o));
    ok('근거 메일을 쓴 사람', b({ vw9: 1, x: X(false) }) === '도견본 님이 쓴 메일 "상자 손잡이 확인"' && b({ x: X(true) }) === '내가 도견본 님께 보낸 메일 "상자 손잡이"' && /^내가/.test(b({})) && /^도견본 님이 보낸/.test(b({ prom: 1 })) && /^라견본 님이 보낸/.test(b({ kind: 'due', from9: '라견본' })) && /지금 도견본 차례$/.test(b({ kind: 'apv' }))); ok('여쭤 본 것과 그분이 쓴 것', I.heWrote({ kind: 'nudge', t: T, x: X(false) }) && !I.heWrote({ kind: 'nudge', t: T, x: X(true) }) && !I.heWrote({ kind: 'reply', t: T, x: X(false) }) && !I.heWrote(undefined)); }
  { const m = (sj, c, to) => ({ sj, c, to: to || 'na@x.kr', t: now }), O = I.offNext([m('[시간연차] 사용일 사전 안내 (D-1)', '2030년 3월 7일은 나견본 님께서 신청한 시간연차 사용일입니다'), m('[시간연차] 사용일 사전 안내', '2030년 3월 20일은'), m('연차 사용일 안내', '2030년 3월 8일은', 'do@x.kr'), m('연차 촉진 공지', '2030년 3월 8일')], 'na', now);
    const s9 = I.dutySay(L, dq('오늘 할 일 뭐야'), now, null, null, '', O).t; ok('쉬는 날 전에 할 것', O.length === 1 && O[0].d === t0 + D && O[0].w === '시간연차' && /^📌 \*\*오늘 가장 먼저 하실 것: 시스템 입력: 반납[^\n]*오늘 하세요\.\*\* 3\/7 은 시간연차입니다/.test(s9) && !/🏖/.test(s9) && !/🏖/.test(I.dutySay(L, dq('오늘 할 일 뭐야'), now, null, null, '', []).t) && !/🏖/.test(a)); }
  { const E = Array.from({ length: 8 }, (_, i) => ({ kind: 'reply', t: now, short: '견본' + i + ' 님께 답', line: '' })), d8 = I.dutySay(E, dq('오늘 할 일 뭐야'), now), R8 = I.restSay(d8.more);
    ok('접어 둔 줄을 그대로 편다', /그 밖에 2건/.test(d8.t) && d8.more.length === 1 && d8.more[0].L.length === 2 && /접어 두었던 2건/.test(R8.t) && d8.more[0].L.every((o) => R8.t.indexOf(o.t) > 0 && d8.t.indexOf(o.t) < 0));
    ok('생산 전에 남은 일을 묻는 말', I.befQ('590001 생산 전에 남은 일 뭐야').no[0] === '590001' && I.befQ('QWZX 생산 들어가기 전에 챙길 거 있어').w[0] === 'QWZX' && !['590001 생산 언제야', '590001 생산 전에 확인할 것 메일 써줘'].some((q) => I.befQ(q)));
    const bp = { name: '590001', plan: [{ no: ['590001'], f: 'QWZX', due: +new Date(2027, 2, 9), prep: +new Date(2027, 2, 8), t: now, w: '가견본' }], eco: [{ kind: 'nudge', why: '올리겠다고 한 설계변경을 못 찾았습니다', who: '나견본' }], mate: [], rest: [{ kind: 'nudge', who: '도견본', sj: '상자 도면', t: now }], open: [], done: [{ at: '2027-02-20', title: '[견본] 상자 시험 / x', drafter: '라견본' }], ask: [], err: 0 }, bs = I.befSay(bp, now);
    ok('생산 전에 남은 일 — 끝날 것·걸린 것·끝난 것', /생산 \*\*3\/9 예상\*\*\(사전 조립·검토 3\/8\)/.test(bs.t) && /\n1\. 올리겠다고/.test(bs.t) && /\n2\. 도견본 님 답 확인/.test(bs.t) && bs.W.length === 2 && /이미 끝난 결재\*\*\n- 2\/20 \[견본\] 상자 시험 \(라견본/.test(bs.t) && /읽지 못했습니다/.test(I.befSay({ ...bp, eco: [], err: 1 }, now).t));
    { const S = [{ file: 'QWZ_BOXER32_32.0', td: { jiraLinksByUnit: { QA: { projectKey: 'ZZA' }, QB: { projectKey: 'ZZB' } }, bomByUnit: { QA: { material: '590001' }, QB: { material: '590002' } } }, meta: {} }, { file: 'QWZ_SHELF', td: { jiraLinksByUnit: { QA: { projectKey: 'ZZC' } } }, meta: { models: [{ KTKPN: '590003', unitId: 'QA' }] } }], K = I.befKeys(S), T0 = +new Date(2027, 1, 1);
      const cd = { sj: 'RE: 상자 시험 (AB12-CD34)', who: '도견본' }, R = { iss: [{ k: 'ZZA-1', title: '진동 뒤 긁힘', own: '가견본', t: T0, c: null }, { k: 'ZZB-2', title: '열 뒤 휨', own: '', t: T0, c: { t: T0, who: '나견본', x: '테이프 변경' } }, { k: 'ZZC-3', title: '남의 것', own: '', t: T0, c: null }], mail: [{ t: T0, sj: '상자 시험 (AB12-CD34)' }] }, L = I.befRel(R, { keys: K, f: 'QWZ_BOXER32_32.0', nos: ['590001'], fit: () => 0, bom: 'X AB12-CD34-00', cards: [cd] }), t = L.map((x) => x.s).join('\n');
      ok('안 닫힌 시험 문제는 제품으로 가른다', K.ZZC[0].no === '590003' && L.length === 3 && !/ZZC/.test(t) && /ZZA-1[^\n]*답이 안 보임$/m.test(t) && /ZZB-2[^\n]*590002 에서 나온 문제/.test(t) && /AB12-CD34\)\*\*[^\n]*이 제품에도 들어가는 부품/.test(t) && L.some((x) => x.c === cd) && L[2].ans);
      ok('찾을 낱말', I.befWord('QWZ_BOXER32_32.0') === 'boxer32' && I.befWord('QWZTOY_FLAT_55.0') === 'qwztoy');
      const w = (rel) => I.befSay({ name: '590001', plan: [], eco: [], mate: [], rest: [], open: [], done: [], ask: [], err: 0, rel }, T0).t; ok('시험 문제 글', /정할 것\n/.test(w(L)) && /읽지 못했습니다/.test(w(null)) && /찾지 못했습니다\./.test(w([])) && !/시험/.test(w(undefined))); }
    { const R = I.schedRows('Dear, - 상자(590001), 선반(590002)\nFLAT │ QWZ │ 590001 │ 가 │  - Pre-Assembly : 3/5   - Production : 3/6~7 90set, 3/14~15 180set\nFLAT │ QWZ │ 590002 │ 나 │  - Production : 3/4~5 85set'), N0 = +new Date(2027, 2, 1), S = [{ file: 'QWZ', meta: { 프로젝트담당자: '나견본', KTKPN: '590001' } }, { file: 'QWZ3', meta: { 프로젝트담당자: '나견본', KTKPN: '590003' } }];
      ok('일정 메일의 표를 읽는다', Object.keys(R).join() === '590001,590002' && R['590001'].prep === '3/5' && R['590001'].prod === '3/6~7' && /90대 먼저 3\/6~7, 180대 잔량 3\/14~15/.test(R['590001'].note));
      const mk = (SC) => I.planJobs({ my: '나견본', id: 'me', S, AD: {}, SC, T: { a: [{ t: N0 - D, sj: '3월 생산 일정 공유', b: '590001 등', w: '가견본', se: 'ga@x.kr' }] } }, N0, 45, { t: N0 - 9 * D, w: '가견본', R: { 590001: { prod: '3/9', prep: '3/8' }, 590003: { prod: '3/20', prep: '' } } });
      const J = mk([{ t: N0 - D, w: '가견본', sj: '3월 생산 일정 공유', R }]), a = J.find((x) => x.no[0] === '590001'), c = J.find((x) => x.no[0] === '590003'); ok('새 일정이 옛 표를 이긴다', a.due === +new Date(2027, 2, 6) && !a.nw && c.nw.miss === 1 && /새 일정 메일에는 이 제품이 없습니다/.test(I.planLine(c)));
      ok('못 읽은 새 일정은 꼭 알린다', mk([{ t: N0 - D, w: '가견본', sj: '3월 생산 일정 공유', R: {} }]).every((x) => x.nw && !x.nw.miss) && /열어 보세요/.test(I.planLine(mk([]).find((x) => x.no[0] === '590001')))); }
    { const N0 = +new Date(2027, 2, 1), S = [{ file: 'QWZ', td: { bomByUnit: { QA: { material: '590001', rows: ['AB12-CD34-00'] }, QB: { material: '590002', rows: [] } } } }], P = [{ f: 'QWZ', no: ['590002'], due: N0 + 4 * D, prep: 0 }, { f: 'QWZ', no: ['590001'], due: N0 + 5 * D, prep: N0 + 4 * D }], c = (o) => Object.assign({ kind: 'nudge', f: 'QWZ', sj: '상자 시험 긁힘 문제 (AB12-CD34)', x: { b: '확인 부탁드립니다.' } }, o), m = (o, p) => I.makeBy({ S }, c(o), p || P, N0);
      ok('곧 생산할 제품의 문제에만 생산일', m({}).no[0] === '590001' && m({ sj: '590002 시험 문제' }).no[0] === '590002' && !m({ sj: '상자 시험 문제' }) && !m({ sj: '견적 (AB12-CD34)' }) && !m({ kind: 'reply' }) && !m({}, [{ f: 'QWZ', no: ['590001'], due: N0 + 40 * D }]));
      ok('생산일 줄은 끝인사 앞', I.putLine('안녕\n가\n수고하십시오.', I.makeLine(P[1])) === '안녕\n가\n이 제품(590001)은 3/5 사전 조립, 3/6 생산 예정이라, 이대로 생산해도 되는지 3/5 전에 확인이 필요합니다.\n수고하십시오.' && /\n나$/.test(I.putLine('가', '나')));
      ok('편지함을 못 읽으면 0통이라 하지 않는다', /보낸 메일 확인 못 함/.test(I.sentList([], [], N0, true)) && /보낸 메일 0/.test(I.sentList([], [], N0))); }
    { const t0 = new Date(); t0.setHours(0, 0, 0, 0); const dd = (n) => new Date(+t0 + n * D), f = (n) => (dd(n).getMonth() + 1) + '.' + dd(n).getDate(), H = I.helpItems([['제목'], ['구분', '업무명', '진행 사항', '요청 사항'], [1, '상자 조립', '* 부품 입고 확인 필요 ( 12가지 )\n1. 진행함', '* 가나상사\n1.견본은 ' + f(9) + '일까지 들어옵니다. 받아 주세요.\n\n* 나다상사\n1. ' + f(-3) + ' or ' + f(4) + '일 30매 입고 예정 입니다.'], [2, '', '', '빈 줄'], [3, '선반 출고', '', '출고 여부만 확인 부탁 드립니다.']], +t0 - 5 * D);
      { const P = I.helpItems([['업무명', '요청 사항'], ['상자', '1. 견본은 ' + f(-2) + '일 입고 예정입니다'], ['끈', '1. 끈은 ' + f(-9) + '일에 받았습니다']], +t0 - 5 * D); ok('맡긴 뒤 지난 날짜는 남기고, 맡기기 전 날짜는 경과로', P.length === 2 && P[0].d === +dd(-2) && !P[1].d); }
      ok('맡긴 일 표를 날짜 순으로', H.length === 4 && /^나다상사 — /.test(H[0].s) && H[0].d === +dd(4) && /^가나상사 — 견본은/.test(H[1].s) && H[1].d === +dd(9) && H.slice(2).every((x) => !x.d) && H[3].now === 1 && H[1].l === f(9).replace('.', '/') && H.some((x) => x.now && /입고 확인 필요/.test(x.s)) && !I.helpItems([['가', '나'], ['x', 'y']], +t0).length);
      const P9 = {}; I.planTable(P9, { 590001: 'A', 590002: 'A' }, {}, { t: 2e12, w: '가', R: { 590001: { prod: '3/6~7', t: 2e12 }, 590002: { prod: '3/20', note: '옛 표 기준', old: 1, t: 2e12 - 9 * D } } }); ok('겹친 표는 줄마다 제 메일 날짜', P9['590001'].t === 2e12 && P9['590002'].t === 2e12 - 9 * D && P9['590002'].note === ''); }
    { const b = (q) => I.befQ(q); ok('생산 준비·양산 전 말투', b('QWZX 양산 전에 뭐 해야돼').w[0] === 'QWZX' && b('QWZX 4.3 생산 준비 다 됐어?').rdy === 1 && b('590001 생산 준비 어때').no[0] === '590001' && b('생산 준비 다 됐어?').any && b('양산 전에 준비할 거 뭐야').any && !['QWZX 라벨 생산 준비 됐어?', 'QWZX 생산 준비 메일 써줘', 'QWZX 양산 전에 왜 해야 돼', 'QWZX 양산 언제야', '생산 일정 확인 및 사전 준비'].some(b));
      const msg = { role: 'ai', text: 'x' }, H0 = W._ganttQaHistory, L = [{ who: '가견본', to: 'a@x.kr', kind: 'nudge', sj: '상자 시험', t: 1, x: { b: '확인 부탁드립니다. 상자 건', sj: '상자 시험', t: 1, mine: true } }]; W._ganttQaHistory = [msg]; I.setL9({ at: Date.now(), msg, W: L, C: L, bef: 1 });
      ok('생산 전 답 뒤에 이어 묻기', I.befMore('그럼 590002는?') === '590002 생산 전에 남은 일 뭐야' && b('그럼 590002는?').no[0] === '590002' && I.befMore('그럼 QWZX 4.3은?') === 'QWZX 4.3 생산 전에 남은 일 뭐야' && !I.befMore('그럼 내일은?') && I.befNum('1번은?') === 1 && I.befNum('1번 자세히 보여줘') === 1 && !I.befNum('3번은?') && !I.befNum('1번 메일 써줘') && /원문: "확인/.test(I.befCard(L[0], 1)));
      W._ganttQaHistory = [msg, { role: 'user', text: 'y' }]; ok('다른 말이 끼면 안 잇는다', !I.befMore('그럼 590002는?') && !I.befNum('1번은?')); I.setL9(null); W._ganttQaHistory = H0;
      const w = (o) => I.befSay(Object.assign({ name: '590001', plan: [], eco: [], mate: [], rest: [], open: [], done: [], ask: [], err: 0, rdy: 1 }, o), Date.now()).t; ok('준비됐는지에 먼저 답한다', /찾지 못했습니다\. 현장 준비는 모릅니다/.test(w({ rel: [] })) && /아직입니다.*시험 문제 1건/.test(w({ rel: [{ s: 'a' }] })) && /말씀드릴 수 없습니다/.test(w({ rel: null }))); }
    { const cd = { kind: 'reply', t: +new Date(2027, 1, 3), sj: '[JIRA 알림] (ZZA-4) 간섭', who: '가견본' }, L = I.befRel({ iss: [{ k: 'ZZA-4', title: '간섭 위험', t: 9, c: null }, { k: 'ZZA-5', title: '들뜸', by: '나견본', t: 8, c: { t: 8, who: '나견본', x: '다시 확인 요청' } }, { k: 'ZZA-6', title: '밀림', by: '나견본', t: 7, c: { t: 7, who: '다견본', x: '반영 완료' } }], mail: [] }, { keys: { ZZA: [{ f: 'QWZ', no: '590001' }] }, f: 'QWZ', nos: ['590001'], fit: () => 0, bom: '', cards: [cd] }), o = { name: '590001', plan: [], eco: [], mate: [], rest: [], open: [], done: [], ask: [], err: 0, rel: [], rdy: 1, asm: { a: L.filter((x) => !x.ans), b: L.filter((x) => x.ans) } }, w = I.befSay(o, Date.now());
      ok('조립에서 나온 문제', L.filter((x) => !x.ans).length === 2 && w.W[0] === cd && /ZZA-4[^\n]*2\/3 가견본 님이 보낸 메일에 내가 답해야 함/.test(w.t) && /답이 안 보이는 조립 문제 2건/.test(w.t) && /\n1\. \*\*ZZA-4 간섭/.test(w.t) && /답이 있는 것 1건: ZZA-6/.test(w.t)); }
    { const H = [{ d: 0, s: 'AB270X-N50-35_견본 33매 입고 예정', n: ['상자'] }, { d: 0, s: '선반 확인 부탁', n: ['선반'] }], S = [{ x: { b: '받는 곳 : AB270X-N50-35 33매, 가견본 책임에게 연락', t: 9 }, who: '가견본', w: '연락' }, { x: { b: '사진 전달', t: 9 }, who: '나견본', w: '전달' }]; I.helpTie(H, S);
      ok('같은 부품이면 연락 담당을 잇는다', /가견본 님께 연락하라고/.test(H[0].to9) && !H[1].to9 && S[0].tied && !S[1].tied && /- 1\/1|가견본/.test(I.helpList(H, '', 5))); }
    { const h = (d, l, s, n) => ({ d, l, s, n: [n] }), t = I.helpShort([h(1, '3/1', '상자 50개 수령 부탁 드립니다.', '상자'), h(2, '3/2', '3.2 or 3.4일 출고 예정 입니다.', '선반 50SET'), h(3, '3/3', '가', '가'), h(4, '3/4', '견본 케이블 수령', '나'), h(0, '', '날짜 없음', '다')]); ok('날짜 있는 맡은 일은 모두, 이름 없는 줄엔 업무명', t.split(' · ').length === 4 && /3\/2 선반 50SET — 3\.2/.test(t) && !/상자 — 상자/.test(t) && !/날짜 없음/.test(t)); }
    { const N0 = new Date(); N0.setHours(0, 0, 0, 0); const n0 = +N0, S = [{ file: 'QWZ', gd: [], td: { bomByUnit: { QA: { material: '590001', rows: ['AB12-CD34-00'] } } } }], P = [{ f: 'QWZ', no: ['590001'], due: n0 + 6 * D, prep: n0 + 5 * D }], c = (o) => Object.assign({ kind: 'nudge', f: 'QWZ', score: 1, sj: '상자 시험 긁힘 문제 (AB12-CD34)', x: { b: '확인 부탁드립니다.' } }, o), L = [c({}), c({ sj: '견적 요청' }), c({ voc9: 'x' })]; I.soonUp({ S }, L, P); ok('곧 생산할 제품의 답 기다림은 앞으로', L[0].soon === n0 + 5 * D && !L[1].soon && !L[2].soon && I.bucket(L[0], null, Date.now()) === 0);
      const it = (o) => Object.assign({ kind: 'nudge', line: '- [답을 기다리는 것] x', short: 'x', sj: 'x', who: '가견본', t: Date.now() - 5 * D, due: 0, f: '', at: 0 }, o), T = I.dutySay([it({ short: '다견본 님께 확인 (문서 정리)' }), it({ short: '나견본 님 답 확인' }), it({ short: '가견본 님 답 확인', at: n0 + 6 * D, line: '- [답 · 2/3 조립·생산 앞둔 제품] x' })], { k: 'day', n: '오늘', a: n0, z: n0 + D }, Date.now(), null, null, '', []).t, b = T.slice(T.indexOf('확인하실 것')); ok('확인하실 것은 생산이 가까운 것부터, 문서 정리는 뒤로', b.indexOf('가견본') < b.indexOf('나견본') && b.indexOf('나견본') < b.indexOf('다견본') && /가견본[^\n]*2\/3 조립 전에/.test(b)); }
    ok('번호 없이 묻는 말', ['생산 전에 내가 확인할 거 뭐야', '생산 전에 남은 일 뭐야', '조립 전에 확인할 거 뭐야', '생산 들어가기 전에 챙길 거 있어?'].every((q) => (I.befQ(q) || {}).any) && !['라벨 생산 전에 확인할 거 뭐야', '생산 전에 190011 확인해야 해?', '생산 전에 확인할 것 메일 써줘', '선반 프로젝트 생산 전에 남은 일 뭐야', '생산 언제야'].some((q) => I.befQ(q)));
    { const S = [{ file: 'QWZ_A_55.0', meta: { 프로젝트담당자: '가견본', KTKPN: '590005' } }, { file: 'QWZ_B_5.5', meta: { 프로젝트담당자: '나견본', KTKPN: '590006' } }, { file: 'QWZ_C', meta: {} }], f = (o) => I.befFiles(S, Object.assign({ no: [], w: [], sz: [] }, o)).map((x) => x.f + x.pm).join();
      ok('남이 맡은 제품은 번호나 이름과 크기로', f({ no: ['590006'] }) === 'QWZ_B_5.5나견본' && f({ w: ['qwz'], sz: ['55'] }) === 'QWZ_A_55.0가견본' && f({ w: ['QWZ'] }).split(',').length === 2 && f({ w: ['zzz'] }) === '' && I.befQ('QWZ 55 생산 전에 남은 일 뭐야').sz.join() === '55'); }
    { const p = (n, f, d, say) => ({ no: [n], f, due: d ? +new Date(2027, 2, d) : 0, say }), n = I.befNext([p('3', 'B', 20), p('2', 'A', 10), p('1', 'A', 9), p('4', 'A', 0, '4월 초'), p('0', 'A', 1)], +new Date(2027, 2, 5));
      ok('가까운 생산부터 한 묶음', n.now.map((x) => x.no[0]).join() === '1,2' && n.later.map((x) => x.no[0]).join() === '3,4' && I.befNext([], 0) === null); }
    { const U = { QA: '590001', QB: '590002' }, M = { 190011: ['590002'], 190012: ['590001', '590002'] }, z = (t) => I.befFit(t, ['590001'], U, M);
      ok('다른 제품의 부품·모델은 가른다', z('190011 구멍 위치 개선') === -1 && z('190012 재작업') === 1 && z('190099 견본') === 0 && z('상자 QB 시험') === -1 && z('상자 QA & QB') === 1 && z('590002 상자, 190012') === -1); }
    ok('반납 알림의 자산번호', I.assetNo('[자산] ZZ000000077 자산의 반납까지 3일 남았습니다.') === 'ZZ000000077' && I.assetNo('[자산] ZZ000000077 등록 안내') === '' && I.assetNo('상자 반납 안내') === '');
    const pd = [{ id: 1, at: '2026-03-02', title: '견본 요청서[상자 대여 연장]-3차', form: '견본 요청서', no: 'N-1' }, { id: 2, at: '2025-03-01', title: '견본 요청서[상자 대여 연장]-2차', form: '견본 요청서', no: '' }], nw = +new Date(2027, 1, 25), Y = [{ l: '지급희망일', v: '2026-03-01(일) 이내' }, { l: '반납예정일', v: '2027-02-28(일) 이내' }, { l: '품목', v: '상자' }], rs = I.renewSay({ sj: '반납 안내', due: +new Date(2027, 1, 28) }, pd, Y, [{ l: '반납예정일', v: '2026-02-28(토) 이내' }, { l: '품목', v: '상자' }], nw);
    ok('연장 기안은 바뀌는 칸만 묻는다', /4차 연장 기안/.test(rs) && /연장\]-4차"/.test(rs) && /기한 다음 날은 2027-03-01/.test(rs) && /지난번에는 1년으로 적음/.test(rs) && /\| 품목 \| 상자 \| 그대로 \|/.test(rs) && /정하실 것은 2칸/.test(rs) && /기한\(2026-02-28\)이 지난 뒤에/.test(rs) && !/최근에 올리신/.test(rs));
    ok('반납 줄에 연장 기안을 곁들인다', I.renewTip({ t: nw, past: pd }) === ' · 계속 쓰시면 연장 기안(지난번 2026-03-02, 3차)' && /에 올리신 기안이 있습니다/.test(I.renewTip({ t: +new Date(2026, 2, 10), past: pd })) && I.renewTip({ t: nw }) === '' && I.renewQ('상자 연장 기안 준비해줘') && I.renewQ('상자 연장 기안 뭐 적어야 해') && !I.renewQ('상자 기안 준비해줘'));
    ok('자료 답 안 한 분께 메일', ['QWZ 자료 답 안 한 사람한테 메일 써줘', 'QWZ 자료 회신 없는 분께 메일 써줘', 'QWZ 자료 안 보낸 사람한테 다시 부탁해줘'].every((q) => (I.deckMailQ(q) || [])[0] === 'QWZ') && !['QWZ 자료 준비해줘', '답 안 한 사람한테 메일 써줘', 'QWZ 자료 보내 달라는 메일 써줘'].some((q) => I.deckMailQ(q)));
    const o9 = I.deckWho('지난 자료(견본)\n\n**여쭤볼 것**\n- 나견본 님: 상자 32 날짜 확인\n- 담당을 앱에서 찾지 못한 제품: 선반'), c9 = { key: 'd', who: '가견본, 나견본', to: 'ga@x.kr, na@x.kr', deleg: { miss: ['가견본', '나견본'], ans: [] }, body: '담당하신 내용의 수정 사항을 알려 주시기 바랍니다.' }, k9 = I.deckCut(c9, o9);
    ok('내가 쉴 때 넘길 일을 묻는 말', ['내일 쉬는데 누구한테 뭐 부탁하고 가야 해', '연차인데 뭐 맡기고 가야 할까', '내일 휴가라 누구한테 뭘 넘겨야 돼'].every((q) => W.PM_AGENT.hand.test(q)) && !['내일 쉬는 사람 누구야', '가견본 님 쉬는데 뭐 부탁하고 갔어', '출장 가는 동료가 부탁하고 간 거 있어?', '내일 쉬는데 뭐 해야 해'].some((q) => W.PM_AGENT.hand.test(q)));
    ok('맡은 제품이 있는 분께만', o9.no === '선반' && k9.who === '나견본' && k9.to === 'na@x.kr' && k9.body === '상자 32 일정에서 바뀐 것이 있는지 알려 주시기 바랍니다.' && c9.who === '가견본, 나견본' && I.deckCut(c9, { by: {} }) === null && I.deckWho('기한은 1/2') === null);
    ok('이어서 묻는 말', ['그 밖에 뭐 있어', '그밖에 2건은 뭐야?', '나머지 보여줘', '그 외에는?'].every(I.restQ) && !['나머지 메일 써줘', '그 밖에 견본 상자 단가 알려줘 지금 바로 전부', '그 다음 뭐야'].some(I.restQ));
    ok('남은 평일을 다 쉬면 오늘이 마지막', I.offBy([{ d: +new Date(2027, 2, 9), w: '연차' }], +new Date(2027, 2, 9), +new Date(2027, 2, 8, 10)) === '3/9 은 연차' && I.offBy([{ d: +new Date(2027, 2, 9), w: '연차' }], +new Date(2027, 2, 10), +new Date(2027, 2, 8, 10)) === ''); }
  { const z = [{ kind: 'apv', t: now, short: '3/12 생산 전 확인: 설계변경 1건 — 590011 결재 중 (도견본 님께)', line: '' }], a9 = I.dutySay(L.concat(z), dq('오늘 할 일 뭐야'), now).t, far = I.lineStop([{ x: { short: '3/29 생산 전 확인: 뚜껑' } }], now, []);
    ok('생산을 막는 것이 먼저', /\n그다음: \*\*3\/12 생산 전 확인.*근무일이 오늘을 넣어 \d일/.test(a9) && far.length === 0); }
  ['3월 11일 출근하면 뭐부터 해야 해', '월요일에 출근하면 제일 먼저 할 일 뭐야', '3/11 출근해서 뭐부터 봐야 돼', '다음 주 월요일 출근하면 할 거 알려줘'].forEach(q => { const o = dq(q); ok('그날 할 일 물음: ' + q, o && o.on && o.a === +new Date(2030, 2, 11) && o.n === '3/11(월)'); });
  { const D9 = (kind, sj, ago, line) => ({ d: 0, x: { kind, sj, t: now - ago * D, line: line || '' } }), z = I.dutyAns([D9('boss', '지시', 5), D9('reply', '묵은 물음', 9), D9('reply', '오늘 물음', 0.2), D9('reply', '앞둔 물음', 3, '3/14 조립·생산 앞둔')], now).map(p => p.x.sj); ok('오늘 온 물음은 앞둔 제품 다음', z.join() === '앞둔 물음,오늘 물음,지시,묵은 물음'); }
  { const o = I.dutyQ('새해 첫 출근 날 뭐부터 해야 해', +new Date(2030, 11, 30, 9)); ok('새해 첫 출근은 쉬는 날 뒤', o && o.a === +new Date(2031, 0, 2)); }
  ['상자 담당자 출근하면 뭐부터 물어봐', '출근 시간 알려줘', '3월 6일 출근하면 뭐부터 해', '4월 20일 출근하면 뭐부터 해', '도견본 님 월요일에 출근해?'].forEach(q => ok('그날 할 일이 아닌 말: ' + q, !(dq(q) || {}).on));
  { const z = [{ kind: 'apv', t: now, short: '3/13 생산 전 확인: 설계변경 1건 — 590011 결재 중 (도견본 님께)', line: '' }], r = I.dutyAt(L.concat(z), dq('3월 11일 출근하면 뭐부터 해야 해'), now, { L: ['3/11 10:00 견본 모임'] }, '\n\n**곧 못 받게 되는 큰 첨부** 1건\n- 도면', [{ d: t0 + D, w: '시간연차' }]).t; ok('그 전에 못 받게 되는 첨부도 앞에, 그 전 쉬는 날은 안 적음', r.indexOf('큰 첨부') < r.indexOf('그날 바로 하실 것') && r.indexOf('큰 첨부') > r.indexOf('그 전에 기한') && !/🏖/.test(r));
    ok('그날 기준으로, 그 전 기한은 따로', /^📌 \*\*3\/11\(월\) 가장 먼저 하실 것: 3\/13 생산 전 확인/.test(r) && /그날을 넣어/.test(r) && /그 전에 기한이 끝나는 것\*\* 1건\n- 시스템 입력: 반납/.test(r) && r.split('시스템 입력: 반납').length === 2 && /- 결재: 상자/.test(r) && /견본 모임/.test(r)); }
  { const u = { kind: 'sys', t: now, due: t0 + D, short: '시스템 입력: 뚜껑 반납 (기한 3/7)', line: '' }, e = { kind: 'apv', t: now, short: '3/12 생산 전 확인: 설계변경 1건 — 590011 결재 중', line: '' }, w = { kind: 'turn', t: now, short: '결재: 견본 보고서', line: '' }, b = { kind: 'boss', t: now, short: '팀장님 지시: 뚜껑', line: '- [팀장님이 맡기신 일] 3/5 마견본 팀장님: "뚜껑을 모두 파랗게 칠해 오세요" — 아직' };
    const s8 = I.dutySay([w, e, u, b], dq('오늘 할 일 뭐야'), now).t; ok('기한 → 생산 → 결재 순', /가장 먼저 하실 것: 시스템 입력: 뚜껑 반납.*\n그다음: \*\*3\/12 생산 전 확인/.test(s8) && /팀장님 지시: 뚜껑 — "뚜껑을 모두 파랗게 칠해 오세요"/.test(s8) && I.bidSay9({ line: '' }) === ''); }
  { const w = I.absWhen('내일부터 연차인데 인계 메일 써줘', now), w2 = I.absWhen('3/11~3/15 휴가라 맡길 일 메일 작성해줘', now), eco = { kind: 'apv', eco9: t0 + 5 * D, who: '도견본', t: now, sj: '설계변경 1건', key: 'e', score: 9, ecoO: { D: [{ formName: 'E.C.O', title: '[ECO3003AA01] 뚜껑 변경 / x', currentUsers: '마견본 ' }] } };
    ok('인계 메일을 쓰라는 말', I.absMailQ('내일부터 연차인데 인계 메일 써줘') && I.absMailQ('휴가 가는데 맡길 일 메일로 작성해줘') && I.absMailQ('출장 동안 맡길 일 글 좀 써줘') && !I.absMailQ('연차 신청 메일 써줘') && !I.absMailQ('도견본 님께 연차 인계 메일 써줘'));
    ok('기간은 적힌 것만', w.a === t0 + D && w.b === 0 && w.w === '연차' && w2.a === +new Date(2030, 2, 11) && w2.b === +new Date(2030, 2, 15) && I.absWhen('연차인데', now).a === 0);
    const m = I.absMail({ G: { my: '나견본', id: 'na', T: {}, S: [] }, C: [eco, { kind: 'nudge', who: '라견본', t: now - 6 * D, sj: '상자 시험', key: 'n', score: 5 }], plan: [{ no: ['590011'], f: 'x', due: t0 + 5 * D, prep: t0 + 4 * D, t: now - D, w: '바견본' }], sys: [], boss: [], turn: { L: [{ sj: '견본 보고서' }] } }, w, now);
    ok('한 통으로, 닥치는 생산과 지금 차례인 분', /3\/11 590011 생산 예정 \(사전 조립·검토 3\/10\)/.test(m) && /지금 마견본 님 차례/.test(m) && !/지금 도견본/.test(m) && /3\/7부터 \[확인 필요: 마지막 날\]까지 연차로/.test(m) && /받는 분\] 님/.test(m) && /직접 하실 것[\s\S]*견본 보고서/.test(m) && m.length < 1500);
    ok('상대가 쓴 글을 내가 부탁했다고 하지 않는다', /설계변경\(뚜껑 색, 3\/6 생산\)을 올리겠다고/.test(I.handSay({ kind: 'nudge', vw9: t0, who: '도견본', t: now, sj: '올리기로 한 설계변경 — 뚜껑 색' }).join()) && !/부탁드렸고/.test(I.handSay({ kind: 'nudge', who: '도견본', t: now, x: { t: now, mine: false, sj: 'a' }, sj: 'a' }).join())); }
  { const X = (o) => Object.assign({ kind: 'reply', t: now - D, short: '도견본 님께 답: 상자', line: '' }, o), b = I.backSay([X(), X({ t: now - 20 * D, short: '라견본 님께 답: 묵은 것' }), X({ kind: 'turn', short: '결재: 견본 보고서' }), X({ kind: 'cover', t: now - 6 * D, short: '바견본 님 부재 중 맡은 일 챙기기' }), X({ kind: 'sys', short: '시스템 입력: 뚜껑 반납 (기한 3/8)', due: t0 + 2 * D }), X({ kind: 'plan', t: now - 20 * D, short: '3/12 생산 대응: 590011 (3/5 새 일정 메일 확인)' }), X({ kind: 'nudge', short: '마견본 님 답 확인' })], now - 5 * D, now);
    ok('쉬는 동안 생긴 일', /답하실 것\*\* 1건\n- 도견본/.test(b) && !/묵은 것|마견본/.test(b) && /결재하실 것\*\* 1건/.test(b) && /부탁받은 일\*\* 1건\n- 바견본/.test(b) && /뚜껑 반납 · 3\/5 · \*\*3\/8 까지/.test(b) && /날짜가 바뀌었을 수 있는[\s\S]*590011/.test(b) && I.backSay([], now, now) === ''); }
  { const c = { lazy9: 1, body: '', body0: '' }; I.woke9(c, { body: '뚜껑은 파랗게 칠하겠습니다.', why: '색 문의' }); ok('나중에 쓴 초안이 카드에 들어간다', c.body === '뚜껑은 파랗게 칠하겠습니다.' && c.body0 === c.body && !c.lazy9 && c.why === '색 문의'); }
  ok('전표를 처리해 달라는 것은 답이 아니다', /^전표 처리: 상자.*도견본 님 요청/.test(I.shortOf('reply', { who: '도견본', sj: '상자', txt: '구매가 끝나 전표 처리 부탁드립니다.' })) && /께 답/.test(I.shortOf('reply', { who: '도견본', sj: '상자', txt: '전표 처리가 끝났습니다.' })));
  ok('쉼표로 적힌 영어 이름은 한 사람', /Ana Doe/.test(I.shortOf('reply', { who: 'Doe, Ana', sj: '상자' })) && !/외 1명/.test(I.shortOf('reply', { who: 'Doe, Ana', sj: '상자' })) && /외 1명/.test(I.shortOf('reply', { who: '도견본, 라견본', sj: '상자' })));
  ok('놓친 일', k('요즘 내가 놓치고 있는 일 있어?') === 'day'); const u = dq('금요일까지 끝내야 되는 거 뭐야'); ok('요일까지', u.k === 'till' && new Date(u.z - 1).getDay() === 5 && u.z - t0 < 8 * D && !dq('다음 주 금요일까지 할 일'));
  const G = { my: '나견본', T: { a: [{ mine: 1, t: now - D, b: '안녕하십니까. 저는 3/11 ~ 3/14 출장입니다.' }, { t: now - D, se: 'do@x.kr', b: '제가 3/8 ~ 3/9 출장입니다.' }] } }, tr = I.tripOf(G, now); ok('내가 적은 출장만', tr && tr.a === +new Date(2030, 2, 11) && !I.tripOf({ my: '나견본', T: { a: G.T.a.slice(1) } }, now));
  { const r = (sj, line, t, d) => ({ x: { kind: 'reply', sj, line, t }, d: d || 0 }), bo = { x: { kind: 'boss', sj: '선반', line: '- [팀장님이 맡기신 일] 아직 남은 일: 도견본 님이 부탁하신 "Fwd: 선반 도면 검토" 에 답하신 글을 못 찾았습니다', t: now }, d: 0 }, bo2 = { x: { kind: 'boss', sj: '색', line: '- 색', t: now }, d: 0 };
    const Z = I.dutyAns([bo2, bo, r('Fwd: 선반 도면 검토', '- 가', now), r('옛 알림', '- 참조로 받음 · ', now - 20 * D), r('틈', '- [✉️ 답장 · 3/14 조립·생산 앞둔 제품] 틈', now), r('비용', '- 비용', now, now)], now).map(p => p.x.sj);
    ok('답할 것 차례와 겹친 줄', Z.join('/') === '비용/틈/Fwd: 선반 도면 검토/색'); }
  if (process.env.SHOW) console.log(a + '\n-----\n' + b); }
['내가 답 안 준 메일 뭐 있어', '아직 회신 안 한 메일 추려줘', '답장 못 한 메일 있나 봐줘', '답해야 할 메일 알려줘', '밀린 답장 뭐 있지'].forEach(q => ok('답 안 한 메일: ' + q, I.oweQ(q)));
['답 못 받은 메일 정리해줘', '답 안 한 메일 마무리해줘', '도견본 님께 답 안 한 메일', '고객 메일에 답 안 한 거 뭐야', '오늘 온 메일 보여줘', '메일 정리해줘', '답장 써줘'].forEach(q => ok('답 안 한 메일이 아닌 말: ' + q, !I.oweQ(q)));
{ const now = Date.now(), t = I.oweSay([{ kind: 'reply', sj: '가', t: now, short: '도견본 님께 답: 가', line: '- [✉️ 답장] 가 — "뚜껑 색을 정해 주시기 바랍니다."' }, { kind: 'nudge', sj: '나', t: now, short: '나', line: '' }], now).t; ok('답할 것만, 부탁한 말과 함께', /메일 1건/.test(t) && /1\. \*\*도견본/.test(t) && /뚜껑 색을/.test(t) && !/\n2\./.test(t)); }
['출장 가는 동료가 부탁하고 간 거 있어?', '휴가 가는 사람이 맡긴 일 뭐야', '자리 비우는 분들이 남긴 일 정리해줘'].forEach(q => ok('동료가 두고 간 일: ' + q, I.covQ(q)));
['출장 가는 사람한테 넘길 자료 뭐 있어', '출장 가는 사람 알려줘', '출장 가는 분께 내가 부탁한 거 뭐야', '출장 가는 동료에게 부탁 메일 써줘'].forEach(q => ok('두고 간 일이 아닌 말: ' + q, !I.covLeft(q)));
{ ['1월 첫 주 S&OP 회의에서 내가 말할 거 정리해줘', 'S&OP에서 뭐 얘기해야 돼? 안건 뽑아줘', '생산 회의 준비해줘'].forEach(q => ok('생산·출하 회의: ' + q, I.meetQ(q)));
  ['S&OP 회의 언제야', '지난 S&OP 회의록 보여줘', '팀 회의에서 말할 거 정리해줘', 'S&OP 회의 안건 메일 써줘', '생산 일정 알려줘'].forEach(q => ok('넘기는 회의 말: ' + q, !I.meetQ(q)));
  const L = [{ kind: 'plan', line: '- [내 제품 생산 예정] 590011 생산 **3/20 예상** — 3/1 도견본 님 메일. 그 뒤 3/4 에 도견본 님이 새 일정 메일("상자 일정")을 보냈습니다. 날짜를 읽지 못했으니 열어 보세요' }, { kind: 'ship', warn: false, line: '- [고객에게 말한 출하일] 뚜껑 10대 **3/28 출하**' }, { kind: 'ship', warn: true, line: '- [고객에게 말한 출하일] 상자 20대 **3/15 출하**' }, { kind: 'nudge', short: '3/20 생산 전 확인: 색' }, { kind: 'nudge', short: '라견본 님 답 확인: 회식' }], t = I.meetSay(L, '견본 회의(3/9 11:00)');
  ok('어긋난 출하가 맨 앞', /^📣 \*\*견본 회의\(3\/9 11:00\)에서/.test(t) && /1\. 상자 20대/.test(t) && /2\. 3\/20 생산 전 확인/.test(t) && /3\. 590011 생산/.test(t) && /4\. 뚜껑/.test(t) && !/회식/.test(t) && (t.match(/새 일정 메일/g) || []).length === 1); ok('없으면 없다고', /못 찾았습니다/.test(I.meetSay([], ''))); if (process.env.SHOW) console.log(t); }
(async () => { const k = W._qaBoxLater9; let n = 0, from = 0; W._qaBoxLater9 = async f => { n++; from = f; return [1]; };
  let go; const p = new Promise(r => { go = r; }), w = I.warmBox(p); await 0; ok('로그인이 확인되기 전에는 안 부름', n === 0); go({ L: [] }); ok('확인된 뒤에 한 번', (await w).length === 1 && n === 1 && Date.now() - from > 19 * 864e5);
  ok('첨부 기한을 못 읽으면 못 읽었다고', /읽지 못했습니다/.test(await I.dlOf({ z: 0 }, Promise.resolve(null))) && (await I.dlOf({ z: 0 }, Promise.resolve([]))) === '');
  ok('로그인이 안 되면 안 부름', (await I.warmBox(Promise.resolve(null))) === null && n === 1); W._qaBoxLater9 = async () => { throw new Error('x'); }; ok('실패해도 조용히', (await I.warmBox(Promise.resolve({}))) === null); W._qaBoxLater9 = k;
{ const D = 864e5, t = new Date().setHours(9, 0, 0, 0), dd = n => { const d = new Date(t + n * D); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }, m = (ago, b, o) => Object.assign({ t: t - ago * D, k: 'a', sj: '상자 부품', w: '도견본', se: '도견본 <do@kortek.co.kr>', to: '라견본 <ra@kortek.co.kr>', cc: '', ps: ['P1'], mine: false, b }, o),
    go = (L, due) => I.arrCards({ my: '나견본', id: 'na', AD: {}, T: { a: L } }, [{ f: 'P1', no: ['590011'], due: t + (due || 7) * D }], {}), po = '190001 손잡이, 190002 뚜껑 발주서 전송 드립니다.\n공장 입고, ' + dd(-2) + ' 납품';
  const c = go([m(30, po)]); ok('지난 입고일: 발주면 받은 분께', c.length === 1 && c[0].to === 'ra@kortek.co.kr' && /190001 외 1개/.test(c[0].why) && /찾지 못했습니다/.test(c[0].why) && !/늦/.test(c[0].why) && /- 190002/.test(c[0].body));
  ok('근거는 쓴 분만(날짜는 앞에 이미 있다)', /^도견본 님이 쓴 메일/.test(I.baseOf(c[0])) && /예정$/.test(c[0].sj));
  ok('알려 준 글이면 쓴 분께', go([m(9, '190001 은 ' + dd(-2) + ' 입고 예정입니다.')])[0].to === 'do@kortek.co.kr');
  ok('받았다는 글이 있으면 안 나옴', !go([m(30, po), m(1, '부품 입고 완료되었습니다.')]).length && /^.*190002\)/.test(go([m(30, po), m(1, '190001 입고 완료되었습니다.')])[0].why));
  ok('새 날짜를 받았으면 안 나옴', !go([m(30, po), m(1, '190001, 190002 는 ' + dd(3) + ' 입고 예정입니다.')]).length);
  ok('안 나오는 것: 멀리 있는 생산·앞날·오래된 날·품번 없음·다른 프로젝트', !go([m(30, po)], 40).length && !go([m(9, '190001 ' + dd(2) + ' 입고 예정')]).length && !go([m(50, '190001 ' + dd(-20) + ' 입고 예정')]).length && !go([m(9, dd(-2) + ' 입고 예정')]).length && !go([m(30, po, { ps: ['P2'] })]).length);
  { const pl = [{ f: 'P1', no: ['590011'], due: t + 7 * D }, { f: 'P1', no: ['590012'], due: t + 40 * D, say: '한참 뒤' }], S9 = [{ file: 'P1', td: { bomByUnit: { 가: { material: '590011', rows: ['190003'] }, 나: { material: '590012', rows: ['190001', '190002'] } } } }], p5 = pl, run = (map, P, L) => I.arrCards({ my: '나견본', id: 'na', AD: {}, T: { a: L || [m(30, po)] } }, P, {}, map), mp = I.partMap({ S: S9 }, p5);
    ok('부품이 어느 제품 BOM 에 있나', mp['190001'].join() === '590012' && mp['190003'].join() === '590011' && I.usedIn(mp, ['190001', '190003']).length === 2);
    ok('나중에 만들 제품의 부품은 코앞이라고 하지 않는다', !run(mp, p5).length); ok('곧 만들 제품의 부품만', (c => c.length === 1 && /부품\(190003\)/.test(c[0].why) && /590011/.test(c[0].subject) && !/590012/.test(c[0].subject))(run(mp, p5, [m(9, '190003, 190001 은 ' + dd(-2) + ' 입고 예정')])));
    ok('제품이 여럿인데 모르면 안 올린다', !run({}, pl).length && run({}, pl.slice(0, 1)).length === 1);
    ok('설계변경 표로도 안다', I.partMap({ S: [] }, p5, [{ rows: [['590012', '190009']] }])['190009'].join() === '590012');
    const d = { id: 7, formName: '원자재 승인 결과서', title: '상자' }, K = (c, map) => ({ codes: { 7: c }, map }); ok('다른 제품에만 쓰는 원자재 승인은 뺀다', !I.matFor(d, { no: ['590011'] }, K(['190001'], mp)) && I.matFor(d, { no: ['590012'] }, K(['190001'], mp)) && I.matFor(d, { no: ['590011'] }, K(['190008'], mp)) && d.unk9 === true); }
  const z = go([m(9, '190001 일정: ' + dd(-6) + ' 입고 → ' + dd(-2) + ' 입고 예상. 확인 부탁드립니다.', { to: 'a@kortek.co.kr,b@kortek.co.kr,c@kortek.co.kr,e@kortek.co.kr' })]); ok('날짜가 여럿이면 마지막 날, 여러 분께 돌린 글이면 쓴 분께', z.length === 1 && z[0].arr9.d === new Date(t - 2 * D).setHours(0, 0, 0, 0) && z[0].to === 'do@kortek.co.kr');
  ok('기간이면 끝나는 날로', !go([m(30, '190001 은 ' + dd(-1) + '~' + dd(5) + ' 입고 예정')]).length && I.whatOf(c[0]).indexOf('부품이 들어왔는지') > 0); }
{ const k9 = W._qaSourcesFor, bad9 = { srcs: [{ file: '견본' }], note: '⚠️ 프로젝트 목록(색인)을 읽지 못해 열린 프로젝트만 봤습니다.' }, good9 = { srcs: [{ file: '견본' }, { file: '상자' }], note: 'ℹ️ 2개 중 2개를 읽어 찾았습니다' }; let c9 = 0;
    W._qaSourcesFor = async () => (++c9 < 2 ? bad9 : good9); ok('목록을 못 받으면 다시 읽는다', (await I.srcAll(0)).srcs.length === 2 && c9 === 2);
    c9 = 0; W._qaSourcesFor = async () => { c9++; return bad9; }; ok('세 번까지만, 그래도 안 되면 못 읽었다고', /열린 프로젝트만/.test(I.srcBad(await I.srcAll(0))) && c9 === 3);
    c9 = 0; W._qaSourcesFor = async () => { c9++; return good9; }; ok('다 읽었으면 한 번에, 말 없이', I.srcBad(await I.srcAll(0)) === '' && c9 === 1);
    ok('일부만 못 읽어도 이름을 적는다', /상자\.json/.test(I.srcBad({ srcs: [{}], note: 'ℹ️ 3개 중 2개를 읽어 찾았습니다 · 읽지 못함: 상자.json' }))); W._qaSourcesFor = k9; }
{ const c = (n, s, d, x) => Object.assign({ n, score: s, done9: d }, x || {}), f = (L) => I.frontOf(L).map((z) => z.n).join('');
    ok('앞에서부터 다 된 것까지만 먼저 보인다', f([c('나', 5, 1), c('가', 9, 1), c('다', 3, 0), c('라', 1, 1)]) === '가나');
    ok('늦는 팀 자료 줄은 뒤를 막지 않는다', f([c('가', 9, 1), c('자', 7, 0, { kind: 'due', deleg: {} }), c('나', 5, 1)]) === '가나' && f([c('가', 9, 1), c('자', 7, 1, { kind: 'due', deleg: {} }), c('나', 5, 1)]) === '가자나'); }
{ const F = (W.PM_AGENT || A).form, D = 864e5, t = new Date(2030, 0, 10).getTime(), s = [{ sj: '반납 안내 AB000001', t: t - 2 * D, due: t + D, past: [{ at: '2029-01-05', title: '상자 대여 연장-3차', form: '견본' }] }, { sj: '이미 다시 올림', t: t - 2 * D, due: t + D, past: [{ at: '2030-01-05', title: '4차' }] }, { sj: '지난 문서 없음', t }];
    ok('올려야 할 것을 다른 말로 물어도', ['상신해야 할 거 초안 써줘', '올려야 할 기안 초안 써줘', '상신할 거 뭐 있어', '내가 올려야 할 기안 뭐 있어', '이번 주 상신해야 할 문서 정리해줘'].every((q) => F.test(q)) && !['상신할 거 메일 써줘', '설계변경 기안 써줘', '김하나 님이 상신할 거 알려줘', '상신한 거 어디까지 갔어'].some((q) => F.test(q)));
    ok('기한이 있는 연장 기안만 앞에', I.formRen(s, t).length === 1 && I.formRen(s, t)[0].sj === '반납 안내 AB000001' && !I.formRen([Object.assign({}, s[0], { due: t - 30 * D })], t).length);
    const x = { me: 1, x: { sj: '선반 제작', w: '도견본', t: t - 9 * D }, s: '전용 상자 기안하시고' }, y = I.formSay([x], [], [], t, I.formRen(s, t)); ok('연장 기안이 1번, 부탁받은 것이 2번', /1\. \*\*반납 안내/.test(y) && /4차 연장 기안/.test(y) && /2\. \*\*선반 제작/.test(y) && I.formRows([x], I.formRen(s, t), t)[1] === x && !!I.formRows([x], I.formRen(s, t), t)[0].ren);
    ok('올려 달라고 해도 연장 기안', ['자산 반납 연장 기안 올려줘', '상자 대여 연장 기안 올려주세요', '자산 연장해줘', '자산 반납 기한 연장 신청해줘'].every((q) => I.renewQ(q)) && !['상자 기안 올려줘', '도견본 님 자산 연장해줘', '납기 연장해줘'].some((q) => I.renewQ(q)));
    ok('기안 초안을 써 달라는 말', I.renewQ('노트북 연장 기안 초안 만들어줘') && I.prepQ('전용 상자 기안 써줘') && !I.prepQ('상자 기안 메일 써줘') && !I.prepQ('설계변경 ECO 기안 써줘') && !I.prepQ('원자재 승인원 기안 써줘'));
    ok('품목은 내 글에 적은 종류일 때만', /^데스크탑 \(\d+\/\d+ 내 글의 "Desktop PC"\)$/.test(I.kindSay('데스크탑', [{ t, b: '구성: Desktop PC, 상자' }])) && I.kindSay('데스크탑', [{ t, b: '상자' }]) === '' && I.kindSay('데스크탑', [{ t, b: 'Desktop PC 나 노트북' }]) === '' && I.kindSay('상자', [{ t, b: 'Desktop' }]) === ''); }
{ const F0 = global.fetch, W0 = W.fetch; let n = 0, body = '<p>2030/01/02</p>'; const fk = async () => { n++; return { json: async () => ({ ok: true, html: body }) }; }; global.fetch = W.fetch = fk;
    const r2 = await Promise.all([I.signDates('a1'), I.signDates('a1')]); ok('같은 결재 문서는 한 번만 읽는다', n === 1 && r2[0].length === 1 && r2[1] === r2[0] && (await I.signDates('a1')).length === 1 && n === 1);
    body = '<p>없음</p>'; await I.signDates('a2'); await new Promise((z) => setImmediate(z)); await I.signDates('a2'); ok('날짜가 없던 문서는 다시 읽는다', n === 3); global.fetch = F0; W.fetch = W0;
    const now = +new Date(2030, 0, 20), d = (id, day, s, u) => ({ id, draftedAt: new Date(2030, 0, day).toISOString(), status: s, currentUsers: u, title: '상자 ' + id }), o = I.apvOpen([d(1, 2, '진행중', '도견본'), d(2, 2, '완료', '도견본'), d(3, 2, '진행중', '나견본'), d(4, 20, '진행중', '도견본')], '나견본', now);
    ok('안 끝난 내 결재만, 갓 올린 것은 빼고', o.open.map((x) => x.d.id).join() === '1' && !o.old.length && I.apvOpen([d(4, 20, '진행중', '도견본')], '나견본', now, true).open.length === 1); }
{ ok('묶은 결재를 건별로', (e => e[0].no === 'ECO3001AB01' && e[0].who === '도견본' && e[0].turn.join() === '나견본,다견본' && e[1].no === 'RD9-1' && !e[1].turn.length)(I.ecoRows([{ id: 1, title: '[ECO3001AB01] 상자 변경 / Box', drafterName: '도견본', currentUsers: '나견본 다견본' }, { id: 2, title: '뚜껑', docNum: 'RD9-1', drafterName: '라견본' }])));
    const now = +new Date(2030, 2, 6, 10), dq = (q) => I.dutyQ(q, now), t7 = +new Date(2030, 2, 7); ok('내일 할 일을 묻는 말', ['내일 뭐 해야 해', '내일 뭐부터 해야 해', '내일 할 일 뭐야', '내일은 뭐 해야 돼'].every((q) => (dq(q) || {}).tm === 1 && dq(q).a === t7) && !(dq('내일 출근하면 뭐부터 해야 해') || {}).tm && !['내일 회의 뭐 있어', '내일까지 보내야 할 메일 뭐야', '내일 날씨 뭐야'].some((q) => (dq(q) || {}).tm));
    const it = [{ kind: 'sys', short: '시스템 입력: 상자 반납 (기한 3/7)', due: t7, t: now - 864e5, line: '' }], a = I.dutyTm(it, dq('내일 뭐 해야 해'), now, { L: ['3/7 10:00 회의'] }, '', [{ d: t7, w: '시간연차' }]).t, b = I.dutyTm(it, dq('내일 뭐 해야 해'), now, { L: [] }, '', []).t;
    ok('내일이 연차면 오늘 끝낼 것으로', /^🏖 \*\*내일 3\/7\(목\) 은 시간연차/.test(a) && /다음 근무일은 3\/8\(금\)/.test(a) && /상자 반납/.test(a) && /오늘 하세요/.test(a) && /3\/7 10:00 회의/.test(a)); ok('연차가 아니면 그날 기준', !/🏖/.test(b) && /상자 반납/.test(b));
    ok('가승인원을 묻는 말', ['가승인원 정식 승인원 기안 준비해줘', '가승인원 내 거 뭐 남았어', '정식 승인원 안 올린 가승인원 있어'].every(I.provQ) && !['가승인원 메일 원문 보여줘', '190001 가승인원 기안 작성해줘', '승인원 기안 작성해줘'].some(I.provQ));
    const T = I.tblMine('자재코드 │ 자재그룹 │ 자재내역 │ 개발담당자 │ 지연일\n190001 │ 1 │ 상자 │ 9팀 도견본 │ 5\n190002 │ 1 │ 뚜껑 │ 9팀 나견본 │ 7\n190003 │ 1 │ 손잡이 │ 9팀 나견본2 │ 7\n190004 │ 1 │ 고리 │ 9팀 나견본 │ 3', '나견본'); ok('표에서 내 줄만', T.n === 4 && T.L.map((o) => o.code).join() === '190002,190004');
    const d = [{ id: 1, title: 'Sheet[190002]', drafterName: '나견본', draftedAt: new Date(2030, 2, 3).toISOString(), status: '완료' }, { id: 2, title: 'Sheet[190004]', drafterName: '나견본', draftedAt: new Date(2030, 1, 1).toISOString(), status: '완료' }]; I.provTie(T, d, '나견본', +new Date(2030, 2, 1)); ok('알림 뒤에 올린 것만 짝', T.L[0].doc === d[0] && T.L[1].doc === null);
    const x = { t: +new Date(2030, 2, 1), sj: '가승인원 알림' }, s1 = I.provSay(x, T, true); ok('남은 것만 하라고 한다', /올리실 내 자재는 1건/.test(s1) && /190004 으로/.test(s1) && !/도견본/.test(s1)); T.L.pop(); ok('다 끝났으면 하실 것 없다고', /지금 하실 것은 없습니다/.test(I.provSay(x, T, true)) && /모릅니다/.test(I.provSay(x, T, false))); }
{ const q = '도견본 팀장님한테 물어볼 거 뭐야', k9 = W._qaCallAsk9, td = W.tabData; W.tabData = { addressBook: [{ name: '도견본', dept: '개발9팀', email: 'do@kortek.co.kr' }] }; const b = I.withName(q); W._qaCallAsk9 = (s) => /물어볼|통화/.test(s) ? '도견본' : ''; ok('통화·물어볼 말은 다른 파일이 답한다', b === '도견본' && I.withName(q) === '' && !(W.PM_AGENT || A).poke.test('도견본 팀장님한테 물어볼 거') && I.withName('도견본님이랑 걸린 일 뭐 있어') === '도견본'); W._qaCallAsk9 = k9; W.tabData = td; }
{ // 여러 사람 것이 섞인 메일에서 내 줄만
  ok('명단에서 내 것을 묻는 말만', ['견본 코드 금액 업데이트에서 내 거 뭐야', '가나공단 메일에 있는 모델 중에 내 거 뭐야', '견본 라벨 건에서 내가 볼 제품 뭐야'].every((q) => I.tblQ(q)) && !['오늘 온 메일에서 내 거 뭐야', '내가 할 일 뭐야', '명단에서 내 거 뭐 남았어', '견본에서 내 거 회신 써줘'].some((q) => I.tblQ(q)));
  const n = Date.now(), T = { a: [{ sj: '견본 코드 금액 업데이트(12/21 까지)', t: n - 864e5 }], b: [{ sj: '견본 일정', t: n }] }; ok('낱말이 가장 많이 맞는 메일', I.tblPick(T, ['견본', '코드', '금액'], n).length === 1 && I.tblPick(T, ['견본', '없는말', '다른말'], n).length === 0);
  const b = '안내\n제품코드 │ 내역 │ 팀 │ 담당자\n590001 │ 견본 가 │ 3팀 │ 김견본\n590002 │ 견본 나 │ 3팀 │ 도견본\n- 다 : 590003 => 완료\n-- Original Message --\n590004 │ 견본 라 │ 3팀 │ 도견본';
  const r = I.tblRead(b, '도견본', { 590003: '견본3' }); ok('내 이름 줄과 내 제품 줄만, 인용은 뺀다', r.name.length === 1 && r.name[0].no === '590002' && r.code.length === 1 && r.code[0].p === '견본3' && r.nos === 3);
  const s = I.tblSay({ x: { w: '김견본', t: n, sj: '견본 표' }, R: I.tblRead(b.replace(/도견본/g, '박견본'), '도견본', {}), b, ask: [], mine: null, k: 4 }, n); ok('없으면 없다고, 못 본 것도 적는다', /내 이름도 내 제품 번호도 없습니다/.test(s) && /첨부 파일은 보지 못합니다/.test(s)); }
{ // 조립하는 날 현장에서 쓰는 말
  const n = Date.now(), t0 = new Date(new Date().setHours(0, 0, 0, 0)).getTime(), D9 = 864e5; ok('조립 날 물음 셋', I.asmQ('오늘 조립에서 확인할 거 뭐야', n).asm === 'see' && I.asmQ('오늘 조립에서 확인할 거 뭐야', n).d === t0 && I.asmQ('조립하다 문제 생기면 뭐부터 해', n).asm === 'trb' && I.asmQ('오늘 조립 결과 정리해줘', n).asm === 'res');
  ok('적은 글이 있거나 다른 물음은 넘긴다', !I.asmQ('오늘 조립 결과 정리해줘: 1호기 이상', n) && !I.asmQ('조립 전에 확인할 거 뭐야', n) && !I.asmQ('조립 언제 해', n) && !I.asmQ('조립 지그 확인할 거', n));
  const P = [{ no: ['590001'], f: '가', due: t0 + 7 * D9, prep: t0 + 6 * D9, t: n, w: '김견본' }, { no: ['590002'], f: '나', due: t0 + 9 * D9, t: n, w: '김견본' }]; ok('그날 것, 없으면 가까운 것', I.asmNext(P, t0 + 9 * D9, t0).now[0].no[0] === '590002' && I.asmNext(P, t0, t0).hit === 0 && I.asmNext(P, t0, t0).now[0].no[0] === '590001');
  const s = I.asmSay({ plan: P.slice(0, 1), name: '590001', ask: t0, hit: 0, asm: { a: [], b: [{ s: '**AAA-1 견본 문제**' }] }, rel: [], eco: [], done: [], err: 0 }).t; ok('답이 있는 문제도 이름까지 적는다', /AAA-1 견본 문제/.test(s) && /가장 가까운 것으로/.test(s)); ok('누구에게 알릴지', /기구: 도견본 님 ✈️ 1\/4 출장/.test(I.asmTrb({ name: '590001', who: [{ r: '기구', n: '도견본', off: '1/4 출장' }], keys: ['AAA'] }))); }
{ // 조립 결과를 적으면 그대로 정리하고, JIRA 글·물어볼 글로 바꾼다
  const a = I.resQ('오늘 조립 결과 정리해줘: 1호기 배선 간섭 있음, 라벨 어긋남. 2호기 이상 없음'); ok('적은 글을 받는다', a && a.new9 && a.k === '조립' && !I.resQ('이거 JIRA 에 올릴 글로 써줘'));
  const R = I.resRead(a.txt); ok('문제와 이상 없음을 가른다', R.bad.length === 1 && /1호기 배선 간섭 있음, 라벨 어긋남/.test(R.bad[0]) && R.ok.length === 1);
  const o = { k: '조립', txt: a.txt, d: Date.now(), no: [], may: ['590001', '590002'] }, s = I.resSay(o); ok('제품이 없으면 되묻는다', /어느 제품인가요/.test(s) && /590001, 590002/.test(s) && !/어느 제품인가요/.test(I.resSay(Object.assign({}, o, { no: ['590001'] }))));
  ok('안 적은 것은 지어내지 않는다', /제품 번호\]/.test(I.resJira(o)) && /몇 대 가운데 몇 대: \[확인 필요\]/.test(I.resJira(o)) && /보내지 않았습니다/.test(I.resAsk(o, '도견본', '김견본', '도견본 책임님'))); }
{ // 생산 뒤에 묻는 말
  ok('생산 뒤 물음 둘', I.prdQ('이번 생산에서 나온 문제 정리해줘').asm === 'prd' && I.prdQ('지난 생산이랑 비교해서 줄었어').asm === 'cmp' && !I.prdQ('생산 전에 남은 문제 뭐야') && !I.prdQ('이번 달 생산 일정 언제야') && !I.prdQ('우리 팀 이번 생산에서 나온 문제'));
  const n = new Date(new Date().setHours(0, 0, 0, 0)).getTime(), D9 = 864e5, L = [{ no: ['590001'], f: '가', due: n - 3 * D9, t: n, w: '김견본' }, { no: ['590002'], f: '나', due: n + 3 * D9, t: n, w: '김견본' }];
  ok('이미 생산한 것만', I.prdPast(L, n, []).length === 1 && I.prdPast(L, n, ['590002']).length === 0); ok('없으면 없다고', /찾지 못했습니다/.test(I.prdSay({ P: [], next: L[1], L: [] })) && /590002/.test(I.prdSay({ P: [], next: L[1], L: [] })));
  { const q = (d) => { const z = new Date(n + d * D9); return (z.getMonth() + 1) + '/' + z.getDate(); }, X = [{ t: n - 9 * D9, w: '김견본', b: '590001 - 사전 조립 ' + q(-6) + '(금), 양산 ' + q(-5) + '(월)~100set' }, { t: n - 8 * D9, w: '김견본', b: '590001 - 양산 ' + q(-3) + '(월)' }]; const M = I.prdMade(X, { 590001: '가' }, n); ok('미뤄진 날짜는 빼고 마지막 날짜만', M.length === 1 && M[0].due === new Date(n - 3 * D9).setHours(0, 0, 0, 0)); }
  ok('불량 수가 없으면 비교하지 않는다', /알 수 없습니다/.test(I.prdSay({ P: [L[0]], L: [], cmp: 1 })) && /문제가 없었다는 뜻은 아닙니다/.test(I.prdSay({ P: [L[0]], L: [] }))); }
{ // 바로 앞 답을 보낼 글로
  const a = '- **590001·590002 (견본, 1/6 생산)**\n  - Auto GWB: 12/17 김견본이 2종 전달.\n  - 포장 도면·조립 설명서: 12/18 도견본이 발송.\n  - 작업시방서: 보낸 메일을 찾지 못했습니다.\n- **590003 (견본 셋)**: 일정이 없습니다. 포장 도면·조립 설명서 발송 메일은 찾지 못했고, Auto GWB 2종 중 어느 파일이 이 제품인지도 적혀 있지 않습니다.\n- 한국 담당: 박견본(자료 요청), 김견본(Auto GWB)';
  const R = I.misRead(a, ['김견본', '도견본', '박견본']), by = I.misWho(R, '나견본', () => true); ok('못 찾은 것만', R.M.filter((m) => m.doc === '작업 시방서').length === 2 && R.M.filter((m) => m.no === '590003').length === 3 && R.M.length === 5);
  ok('담당자별로, 모르면 비운다', by['도견본'].length === 2 && by['김견본'].length === 1 && by[''].every((x) => x.doc === '작업 시방서') && !by['박견본']); const s = I.misSay({ my: '나견본', by, day: {}, off: {} }); ok('안 보냈다고 단정하지 않고 되묻는다', /이미 보내셨으면/.test(s) && /어느 분께 여쭐까요/.test(s));
  { const a2 = '- **590001 가 (생산 1/6 예상):** 조립 설명서(12/18 도견본 발송), 포장 도면(12/18 도견본 발송), GWB(12/17 김견본 발송). 작업시방서는 보낸 메일을 찾지 못했습니다.\n- **590002 나:** 조립 설명서와 포장 도면(12/18 도견본 발송), GWB(12/17 김견본 발송). 작업시방서는 보낸 메일을 찾지 못했습니다.\n- **590003 다:** 조립 설명서(12/16 박견본 발송), 포장 3D 파일(12/18 박견본 발송). 작업시방서와 최종 포장 도면은 찾지 못했습니다.\n- **590004 라:** 서류 발송 기록을 찾지 못했습니다.\n- **연락처:** 서류 확인은 도견본(조립 설명서·포장 도면), 김견본(GWB)에게 하면 됩니다.';
    const Q = I.misRead(a2, ['김견본', '도견본', '박견본']), z = Q.M.map((m) => m.no + m.doc).sort().join('|'); ok('다른 모양의 답도 — 보낸 것은 묻지 않는다', z === ['590001작업 시방서', '590002작업 시방서', '590003작업 시방서', '590003포장 도면', '590004생산 서류'].sort().join('|')); ok('포장 3D 를 보낸 분께 포장 도면을', I.misWho(Q, '나', () => false)['박견본'][0].doc === '포장 도면'); }
  { const Z = I.misRead('- **590003 다**\n  - 포장: 12/18 박견본 포장 3D 파일. 12/29 김견본이 다시 보내 달라고 요청했고 답은 찾지 못했습니다.\n  - Auto GWB: 찾지 못함', ['김견본', '박견본']); ok('답을 못 찾은 것은 자료가 없는 것이 아니다', Z.M.length === 1 && Z.M[0].doc === 'Auto GWB 파일');
    const B = [{ t: 3, sj: '생산 자료', f: '김견본', c: '견본제품_V2.0.GWB 파일로 진행 바랍니다.' }, { t: 2, sj: 'SOP Model GAA, GBB 확인 요청', f: '박견본', c: 'SOP를 공유해 드리오니 회신 요청드립니다' }, { t: 1, sj: '생산 자료', f: '박견본', c: '작업시방서와 GWB 를 보내 주시기 바랍니다' }], P = { u: ['GAA'], oth: ['GCC', '590009'], w: '견본제품', sz: '' };
    ok('편지함의 더 새 글', I.misBox({ no: '590001', doc: 'Auto GWB 파일' }, B, P).t === 3 && I.misBox({ no: '590001', doc: '작업 시방서' }, B, P).t === 2 && !I.misBox({ no: '590002', doc: '작업 시방서' }, B, { u: ['GCC'], oth: ['GAA'], w: '', sz: '' }) && !I.misBox({ no: '590001', doc: '포장 도면' }, B, P)); }
  const c = '🔖 🧱 **590001 (가) — 바뀐 것 3가지, 결재 완료 1 · 결재 중 1**\n\n**결재 중 — 아직 부품표에 안 들어감**\n\n| 바뀐 것 | 부품 | 수량 | 설계변경 |\n|---|---|---|---|\n| **190002 → 190003** | 견본 라벨 | 1 | ECO-나 · 김견본 · 12/18 |\n\n**결재 완료**\n\n| 바뀐 것 | 부품 | 수량 | 설계변경 |\n|---|---|---|---|\n| **190002** 추가 | 견본 라벨 | 1 | ECO-가 · 김견본 · 11/26 |\n\n**이 제품이 적혀 있지만 표에서**\n- 견본 문서';
  const O = I.tellRead9(c), g = I.tellSay9(O, {}, '나견본'); ok('번호를 그대로 옮긴다', O[0].wait[0].w === '190002 → 190003' && O[0].done.length === 1 && O[0].etc === 1 && /아직 확정이 아닙니다/.test(g) && /190002 은 결재 중인 변경이 끝나면 190003/.test(g));
  const H = W._ganttQaHistory, mk = W._qaMakeAsk9; W._qaMakeAsk9 = () => 'make'; W._ganttQaHistory = [{ role: 'user', text: '서류 뭐야' }, { role: 'ai', text: a }]; ok('바로 앞 답일 때만', I.sendQ('빠진 거 달라고 할 글로 써줘').miss && !I.sendQ('VINA 에 알릴 글로 써줘')); W._ganttQaHistory = [{ role: 'user', text: 'x' }, { role: 'ai', text: c }]; ok('부품표 답 뒤', I.sendQ('VINA 에 알릴 글로 써줘').chg && !I.sendQ('빠진 거 달라고 할 글로 써줘')); W._ganttQaHistory = H; W._qaMakeAsk9 = mk; }
{ // 개인 메일은 읽는 입구 셋(간트·보관함·편지함)에서 모두 거른다
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', '146-pm-agent.js'), 'utf8'); ok('개인 메일 거르기', (src.match(/privSj9\(m\.subject, m\.body2000 \|\| m\.preview\)\) return;/g) || []).length === 2 && /privSj9\(y\.sj, y\.c\)\) return;/.test(src) && (src.match(/window\.TaskInbox\.load\(\)/g) || []).length === (src.match(/window\._qaCards \? window\._qaCards\(\) : window\.TaskInbox\.load\(\)/g) || []).length); }
{ // 서류 배열로 여쭐 글
  const T9 = 1.79e12, X = [{ t: T9, w: '김견본', b: '' }, { t: T9 + 9e6, w: '김견본', b: 'SOP 공유' }, { t: T9 + 8e6, w: '박견본', b: '조립 설명서 첨부' }], rw = (code, item, at, by, like) => ({ code, item, asked: T9, at, by, sj: '', like: like || [] });
  const R = I.rowMis([rw('590001', '작업시방서', 0, '', [{ by: '김견본', at: T9 + 9e6, sj: '확인 요청' }]), rw('590002', '작업시방서', 0, '', [{ by: '박견본', at: T9 + 8e6, sj: '자료' }]), rw('590002', 'Auto GWB 파일', T9 + 1, '최견본'), rw('590001', 'Auto GWB 파일', 0, '')], X, '나견본');
  ok('배열에서 못 찾은 것만', R.M.length === 3 && R.M[0].req === '김견본' && R.M[0].like[0].k === 'SOP' && R.M[1].like[0].k === '조립 설명서' && !R.M[2].like.length && R.S[0].w === '최견본');
  const re = I.rowMis([{ ...rw('590002', '포장 도면', T9, '박견본'), re: T9 + 5e8, from: '김견본' }], X, '나견본'), rs = I.misSay({ my: '나견본', by: { '박견본': re.M }, day: {}, off: {} }); ok('다시 달라고 한 자료는 보낸 분께', re.M.length === 1 && re.M[0].w === '박견본' && /590002: 포장 도면 — .*다시 요청/.test(rs) && !/그 이름으로/.test(rs));
  { const c = (i) => ({ kind: 'nudge', who: '도견본', to: 'a' + i + '@x.kr', sj: '상자 ' + i, t: T9 }), so = { name: '590001', plan: [{ no: ['590001'], f: 'QWZX', due: T9, prep: T9, t: T9, w: '가견본' }], eco: [], mate: [], rest: [1, 2, 3, 4, 5, 6, 7].map(c), open: [], done: [{ at: '2026-09-20', title: '견본', drafter: '라견본' }], ask: [], err: 0, rel: [{ s: '**문제** 긴 인용' }] }, fl = I.befSay(so, T9), sh = I.befShort(so, fl);
    ok('첫 화면은 다섯까지', sh.W.length === 5 && /\n5\. /.test(sh.t) && !/\n6\. /.test(sh.t) && /"더 보여줘" — 할 일 2건, 문제의 내용, 끝난 결재 1건/.test(sh.t) && !/긴 인용/.test(sh.t) && /긴 인용/.test(fl.t) && fl.W.length === 7);
    ok('더 보여줘', ['더 보여줘', '자세히 알려줘', '나머지 보여줘', '전부 보여줘', '더'].every(I.moreQ9) && !['더 좋은 방법 알려줘', '메일 더 보여줘', '다음 주 일정 알려줘'].some(I.moreQ9)); }
  const dl = I.docLine9([rw('590001', '작업시방서', 0, '', [{ by: '김견본', at: T9 + 9e6, sj: '확인 요청' }]), rw('590001', '포장 도면', T9, '최견본')], X, '나견본'); ok('생산 전 답의 서류 줄', /590001 \*\*작업 시방서\*\* — 그 이름으로/.test(dl) && /SOP — 이것으로 되는지 김견본 님께 확인/.test(dl) && /보낸 메일이 있는 것: 포장 도면/.test(dl) && I.docLine9([], X, '') === '');
  ok('날짜가 붙은 생산 전 물음', I.befDate('1월 5일 사전 조립 전에 뭐 확인해야 해').q === '조립 전에 뭐 확인해야 해' && I.befDate('다음 주 조립 전에 챙길 거').d === 0 && !I.befDate('생산 전에 뭐'));
  const s = I.misSay({ my: '나견본', by: { '김견본': R.M.slice(0, 2) }, day: {}, off: {} }); ok('같은 것일 수 있으면 되는지부터', /요청하신 VINA/.test(s) && /590001 작업 시방서 → \S+ 보내 주신 SOP/.test(s) && /박견본 님이 보내신 조립 설명서/.test(s) && !/보내 주실 수 있는지/.test(s)); }
{ // 출하가 생산보다 앞설 때 — 원문과 여쭐 글
  ok('출하 원문 한 문장', I.shipQuote9('300 units ETD KTK 3/5, ETA XX 3/12 via Air -On track \r\n40 units ETD KTK 4/2') === '300 units ETD KTK 3/5, ETA XX 3/12 via Air -On track' && I.shipQuote9('70 sets: ETD KTK 3/5/2027    80 sets: ETD KTK 4/2') === '70 sets: ETD KTK 3/5/2027');
  const T9 = +new Date(2027, 2, 1), o = { name: '견본', n: 300, due: T9 + 4 * 864e5, t: T9, q: '300 units ETD', plan: { no: ['590001'], w: '가견본', t: T9, prep: T9 + 5 * 864e5, due: T9 + 8 * 864e5, note: '300대' } }, g = I.shipAskSay9(o, '가견본', '나견본', '');
  ok('출하라고 말하면 받는다', !!I.shipAsk9('출하 이거 가견본 책임님께 여쭤볼 글 써줘') && !!I.shipAsk9('590001 출하 일정 가견본 님께 물어볼 메일 써줘') && !I.shipAsk9('출하 박스 가견본 님께 물어볼 메일 써줘') && !I.shipAsk9('고객에게 출하일 물어볼 글 써줘'));
  ok('출하를 여쭐 글', /3\/5 출하, 300대/.test(g) && /사전 조립 3\/6, 생산 3\/9/.test(g) && /3\/5 출하에 맞출 수 있는지/.test(g) && /보내 주신 메일/.test(g)); }
{ // 할 일 답의 첫 화면 · 출하가 앞선 것 · 휴일 뒤 첫 근무일
  const D = 864e5, n = +new Date(2030, 2, 6, 10), t0 = +new Date(2030, 2, 6), q = (z) => I.dutyQ(z, n);   // 2030-03-06 은 수요일
  ok('휴일 뒤 첫 근무일', q('휴일 끝나고 뭐부터').a === +new Date(2030, 2, 11) && q('3/11 에 출근하면 뭐부터 해야 해').a === +new Date(2030, 2, 11) && !q('휴가 끝나고 정산 뭐 해야 해'));
  const L = [{ kind: 'sys', short: '시스템 입력: 상자', due: t0 + D, t: n, line: '' }, { kind: 'ship', warn: true, due: t0 + 30 * D, pd: t0 + 33 * D, nm: '견본 590001 300대', short: '출하', t: n, line: '' }, { kind: 'plan', sj: '590001 생산', short: '590001', due: t0 + 7 * D, t: n, line: '' }].concat([1, 2, 3, 4, 5, 6].map((i) => ({ kind: 'sys', short: '나중 ' + i, due: 0, t: n, line: '' })));
  const r = I.dutySay(L, q('오늘 할 일 뭐야'), n, null, null, '', []); ok('정할 것은 멀어도 앞에', /다가오는 날짜\*\* 2건\n- 정할 것: 고객에게 말한 출하 4\/5 가 생산 4\/8 보다 앞섬 — 견본/.test(r.t) && /⚖️ \*\*정할 것:\*\* 고객에게 말한 출하 4\/5/.test(r.s));
  const wq = I.dutySay(L.concat([{ kind: 'cover', short: '견본 님 맡은 일', due: 0, t: n, line: '' }, { kind: 'sys', short: '그 주 등록', due: +new Date(2030, 2, 12), t: n, line: '' }]), q('다음 주에 챙길 거'), n, { L: ['3/14 견본 모임'] }, null, '', []); ok('다음 주 첫 화면', /^📌 \*\*다음 주\(3\/11~3\/15\) 챙기실 것\*\*\n⚖️ \*\*정할 것/.test(wq.s) && /먼저: 그 주 등록/.test(wq.s) && /그 전에: 시스템 입력: 상자/.test(wq.s) && /3\/14 견본 모임/.test(wq.s) && /가장 먼저 하실 것: 그 주 등록/.test(wq.t));
  ok('첫 화면은 짧고 전체는 그대로', !/나중 1/.test(r.s) && /시스템 입력·맡은 일 6건/.test(r.s) && /나중 1/.test(r.t) && /내 제품 생산: 590001 3\/13/.test(r.s)); }
{ // 연장 기안 초안 · 물음 한 구절
  const P9 = [{ at: '2026-01-05', title: '견본 요청서[상자 대여 연장]-6차', form: '견본 요청서', no: 'N-1' }], C = [{ l: '지급희망일', v: '2026-01-01(목) 이내' }, { l: '반납예정일', v: '2026-12-31(목) 이내' }, { l: '품목', v: '상자' }], g = I.renewDraft9({ due: +new Date(2026, 11, 31) }, P9, C, [], +new Date(2026, 11, 30));
  ok('연장 기안 초안', /연장\]-7차/.test(g) && /지급희망일\*\*: 2027-01-01\(금\) 이내 ✏️/.test(g) && /반납예정일\*\*: 2027-12-31\(금\) 이내 ✏️/.test(g) && /품목\*\*: 상자/.test(g) && /다음 날부터 1년으로 계산/.test(g) && /정해서 적으세요/.test(I.renewDraft9({}, P9, [{ l: '반납예정일', v: '2026-12-31' }], [], +new Date(2026, 11, 30))));
  const x = (z) => ({ line: '- [✉️ 답장] 상자 — "' + z + '" · 부탁한 분 도견본' }), b = (z) => I.askBit9(x(z), '도견본 님께 답: (주)견본상자(이동용)');
  ok('물음 한 구절', b('확인 후 컨셉 협의 요청 드립니다.') === '도견본 님께 답: "확인 후 컨셉 협의 요청 드립니다" — (주)견본상자(이동용)' && [b('내용 확인 부탁 드립니다.'), b('수신: 개발팀 안녕하세요')].every((z) => z === '도견본 님께 답: (주)견본상자(이동용)')); }
{ // DMS 등록 — 말한 것과 신청서 맞대기 (보기 글은 모두 지어낸 것)
  ok('DMS 빠진 것을 묻는 말', ['DMS 등록 빠진 거 있어', 'DMS 등록할 거 뭐 남았어', '아직 안 된 DMS 등록 있나'].every(I.dmsQ) && !['DMS 등록 다 됐어', 'DMS 등록 메일 써줘', '590001 DMS 등록 안 된 거 있어', '등록 빠진 거 있어'].some(I.dmsQ));
  const O = I.dmsForm('문서유형 P11 문서번호 *신규 3. 구분 590001,390001 P12_상자_V1.zip 등록수정/변경삭제 590002 P04-견본_590002_가.zip 등록수정/변경삭제 590003 등록수정/변경삭제 기타사항');
  ok('신청서 줄마다 품번과 종류', JSON.stringify(O) === JSON.stringify({ 390001: ['P12'], 590001: ['P12'], 590002: ['P04'], 590003: ['P11'] }) && !Object.keys(I.dmsForm('표가 없는 글 590001')).length);
  const n = +new Date(2030, 2, 20, 10), at = (d) => +new Date(2030, 2, d, 14), m = (d, w, sj, b, mine) => ({ t: at(d), w, sj, b, mine: !!mine }), f = (d, w, o) => ({ t: at(d), w, title: 'x', O: o });
  const A = [m(5, 'me@x', '이관 자료', '590001 품번은 도면이 아직 없습니다. / 확인되는 즉시 DMS 등록 예정입니다.', 1), m(6, '도견본', '거버 전달', '요청하신 190003 원본 드립니다. 다견본 매니저님. DMS등록 기안 상신바랍니다.'), m(7, '도견본', '터치 일정', '590004 는 승인 후에 DMS 등록하겠습니다.'), m(9, '도견본', '터치 파일', '590004 DMS 상신했습니다.'),
    m(4, '라견본', '보드 파일 부탁', '보드 390005 파일 부탁드립니다.'), m(4, 'me@x', 'RE: 보드 파일 부탁', '첨부 참조. 양산 F/W 는 별도 등록 예정입니다.', 1), m(8, '마견본', '부품', '590006 멀티 등록 요청드립니다. F/W 는 같습니다.')];
  const F = [f(6, '다견본', { 190003: ['P09'] }), f(3, '나견본', { 590001: ['P11'], 590002: ['P04'] }), f(10, '나견본', { 390005: ['P11'] })], r = I.dmsTie(A, F, {}, n, '나견본'), s = I.dmsSay(r, 3, 0);
  ok('신청서가 없는 것만 남긴다', r.open.length === 1 && r.open[0].N.join() === '590001' && r.done.length === 3);
  ok('못 찾았다고 적고 까닭과 전에 올린 종류를 댄다', /신청서를 못 찾은 것이 1건/.test(s) && /도면이 아직 없습니다/.test(s) && /P11 만 있습니다/.test(s) && /P04 도 있습니다/.test(s) && /390005 \(3\/10 나견본 님 신청서\)/.test(s) && !/안 했|안 하셨/.test(s));
  ok('남이 올린 다른 번호로 끝났다고 하지 않는다', I.dmsTie(A, [f(10, '도견본', { 390005: ['P11'] })], {}, n, '나견본').open.some((z) => z.N.join() === '390005'));
  ok('신청서를 못 읽었으면 그렇게 적는다', /읽지 못해 메일만/.test(I.dmsSay({ open: [], done: [] }, 0, 1))); }
{ // 제품별 문서 등록 표 (지어낸 번호)
  ok('제품별 문서 등록을 묻는 말', ['제품별로 문서 뭐가 등록됐어', '견본 문서 등록 현황', 'P04 등록 안 된 제품 있어'].every(I.regQ) && !['DMS 등록 빠진 거 있어', '문서 등록 메일 써줘', '590001 문서 뭐가 등록됐어', '승인원 문서 등록 현황', '자재 코드 등록 현황', 'P04 뭐야'].some(I.regQ));
  const M = { 590001: 'GA', 590002: 'GA', 590003: 'GB', 590004: 'GC' }, t = (d) => +new Date(new Date().getFullYear(), 2, d), F = [{ t: t(5), st: '완료', O: { 590001: ['P03', 'P04'], 590002: ['P03'], 590003: ['P11'] } }, { t: t(9), st: '진행중', O: { 590001: ['P04'] } }], T = I.regTbl(M, F, []), s = I.regSay(T, [], 2, 0, t(1));
  ok('한 제품에만 없는 종류를 첫 줄에', /^📚 \*\*590002 에만 P04 등록 신청서를 못 찾았습니다\*\*/.test(s) && /\| 590001 \| 3\/5 완료 \| 3\/9 진행중 \(2번 올림\) \| 못 찾음/.test(s) && /하나도 못 찾은 내 제품: 590004 \(GC\)/.test(s));
  ok('다른 프로젝트끼리는 견주지 않는다', !T.miss.some((r) => r.no === '590003') && I.regTbl(M, F, ['gb']).rows.length === 1);
  ok('문서 종류를 물으면 그것만', /^📚 \*\*P04 등록 신청서를 못 찾은 내 제품: 590002, 590003\*\*/.test(I.regSay(T, ['P04'], 2, 0, t(1))) && /믿지 마세요/.test(I.regSay(I.regTbl(M, [], []), [], 0, 3, t(1)))); }
{ const n = +new Date(2030, 2, 6, 10), d = (q) => I.dutyQ(q, n), w = JSON.stringify(d('다음 주에 챙길 거')), h = JSON.stringify(d('이번 주 할 일')), o = JSON.stringify(d('오늘 할 일 뭐야'));   // 말투가 달라도 같은 답
  ok('담주·다음주 뭐 해야 하지', w !== 'null' && ['담주 뭐 해야 하지', '담주에 뭐 하면 돼', '다음주 뭐 해야 돼', '다음 주 뭐 해야 해', '차주에 뭐 해야 하나', '담주 뭐부터 하지', '담주 할 일'].every((q) => JSON.stringify(d(q)) === w));
  ok('이번 주·오늘도', h !== 'null' && ['이번 주 뭐 해야 하지', '금주 할 일 뭐야', '이번주에 뭐 하면 돼'].every((q) => JSON.stringify(d(q)) === h) && JSON.stringify(d('오늘 뭐 해야 하지')) === o);
  ok('일정·회의·제품을 물으면 받지 않는다', !['다음주 일정 알려줘', '담주 회의 뭐 있어', '다다음주 뭐 해야 해', '담주 견본 뭐 해야 돼', '이거 어떻게 하면 돼', '이제 뭐가 돼', '담주에 보낼 메일 뭐야'].some(d)); }
{ // 그날 한 일 (보기 글은 모두 지어낸 것)
  const n = +new Date(2030, 2, 20, 15), dq = (q) => I.didQ(q, n), D = (m, d) => +new Date(2030, m - 1, d);
  ok('한 일을 묻는 말', ['오늘 뭐 했지', '오늘 한 일 정리해줘', '내가 오늘 뭐 했지'].every((q) => (dq(q) || {}).a === D(3, 20)) && dq('어제 한 일').a === D(3, 19) && dq('3/17 한 일 정리해줘').a === D(3, 17) && dq('12월 30일 한 일').a === +new Date(2029, 11, 30));
  ok('남·팀·제품·할 일·주는 받지 않는다', !['도견본 어제 뭐 했어', '우리 팀 오늘 한 일', '견본 상자 오늘 한 일', '오늘 할 일 뭐야', '다음 주 한 일', '오늘 안 한 일', '한 일 정리해줘', '13/40 한 일'].some(dq));
  const t = I.didTxt('대용량 첨부파일 1 개 (Large Attachment 1 ) 상자_견본.zip (3.4MB) 다운로드 기간 - 15일간 저장 (Download available for 15days) : ~ 2030-03-31 (+09:00 Asia/Seoul) 안녕하십니까나견본 입니다. 도견본 책임님 ! 다견본 매니저님 ! 도면 보냅니다. / 뚜껑도 봐 주세요. 상자 그림.pdf(1.2MB) 수고하십시요. 나견본 전화', '나견본');
  ok('인사·서명·첨부 안내를 걷는다', t.s === '도면 보냅니다. 뚜껑도 봐 주세요.' && t.to.join() === '도견본,다견본' && t.files.join('|') === '상자_견본.zip|상자 그림.pdf');
  const m = (h, sj, b, to) => ({ t: n + h * 36e5, k: sj, sj, b, to: to || '도견본 <do@x.kr>', ps: [], m: {} }), X = [m(1, '상자 590001 도면', '도견본 책임님 ! 상자 590001 도면을 다시 그려 주시기 부탁드립니다. 치수는 그대로입니다.'), m(2, 'RE: 상자 590001 도면', '회신 감사드립니다. 수고하십시요.'), m(3, '메모', '나중에 볼 것', '나견본 <na@x.kr>'), m(4, '뚜껑 견본', '첨부 참조 부탁드립니다. 수고하십시요.'), m(5, '뚜껑 견본', '첨부 참조 부탁드립니다. 수고하십시요.')];
  const O = I.didDay(X, [{ title: '상자 신청서', status: '진행중' }], '나견본', 'na', (x) => /590001/.test(x.sj) ? 'GA_01.0' : ''), s = I.didSay({ a: D(3, 20) }, O, 1, 2, 0, false);
  ok('같은 글은 한 번, 인사와 내게 보낸 것은 뺀다', O.n === 2 && O.thanks === 1 && O.self === 1 && O.G['GA_01.0'].length === 1 && /다시 그려 주시기 부탁드립니다.*\(도견본 님에게 요청\)$/.test(O.G['GA_01.0'][0]));
  ok('참조 부탁은 요청이 아니다', /^뚜껑 견본 — 첨부 참조 부탁드립니다\. \(도견본 님에게 알림\)$/.test(O.G['그 밖'][0]));
  ok('첫 줄은 수, 끝은 못 본 것', /^🗒 \*\*3\/20\(수\) 한 일 — 보낸 메일 2가지, 올린 결재 1건\*\*/.test(s) && /결재 올림: 상자 신청서 \(진행중\)/.test(s) && /결재 처리 2건/.test(s) && /회의, 전화/.test(s) && /저장하지는 않았습니다/.test(s)); }
{ // 한 주 한 일 (보기 글은 모두 지어낸 것)
  const n = +new Date(2030, 2, 20, 15), dq = (q) => I.didQ(q, n), D = (d) => +new Date(2030, 2, d);   // 2030-03-20 은 수요일
  ok('지난주·이번 주를 묻는 말', dq('지난주 내가 한 일 정리해줘').a === D(11) && dq('지난주에 뭐 했지').z === D(18) && dq('이번 주 한 일 정리해줘').a === D(18) && dq('금주 한 일').wk === '이번 주' && !['지난주 우리 팀 한 일', '이번 주 할 일', '다음 주 한 일', '이번 주 도견본 한 일'].some(dq));
  ok('섞인 글은 제목만', I.didTxt('도견본 책임님 ! 하기 회신 드립니다. 번호 값', '나견본').s === '' && I.didTxt('1. 전원 여부 확인 부탁드립니다. 문제 없습니다.', '나견본').mix === 1 && I.didTxt('상자 담당자님 ! 표 채워 주세요.', '나견본').s === '표 채워 주세요.');
  const m = (d, sj, b, p) => ({ t: D(d) + 36e6, k: sj.replace(/^RE: /, ''), sj, b, to: '도견본 <do@x.kr>', ps: [], m: {}, p }), X = [m(11, '상자 590001 치수 문의', '치수가 맞는지 봐 주세요.', 'GA'), m(13, 'RE: 상자 590001 치수 문의', '고친 도면 보냅니다.', 'GA')].concat([1, 2, 3, 4, 5, 6].map((i) => m(12, '견본' + '가나다라마바'[i - 1] + ' 이야기', i + '번 이야기를 적습니다.', 'GB')));
  const w = I.didWeek(dq('지난주 한 일'), X, [{ title: '상자 신청서', status: '진행중', draftedAt: D(12) }], '나견본', 'na', (x) => x.p || '', {}, { now: n, nD: 1, sg: 0 });
  ok('같은 이야기는 한 줄, 날짜 둘', /보낸 메일 7가지\(8통\), 올린 결재 1건, 가장 많이 다룬 것은 GB/.test(w.t) && (w.t.match(/590001/g) || []).length === 1 && /고친 도면 보냅니다\. \(3\/11~3\/13 2통 · 도견본 님에게 전달\)/.test(w.t));
  ok('첫 화면은 짧고 전체는 다', w.fold && /나머지 3가지/.test(w.s) && !/나머지/.test(w.t) && /6번 이야기/.test(w.t) && w.s.split('\n').filter(Boolean).length <= 20); }
{ // 그중에 안 끝난 것 (지어낸 글)
  const D = (d) => +new Date(2030, 2, d, 10), m = (d, k, b, mine) => ({ t: D(d), k, sj: k, b, to: '도견본 <do@x.kr>', ps: [], m: {}, mine, w: mine ? '나견본' : '도견본' });
  const X = [m(11, '상자치수', '치수 확인 부탁드립니다.', 1), m(12, '뚜껑색', '색을 알려 주세요.', 1), m(12, '견본', '도면 보냅니다.', 1)], T = { 상자치수: [X[0]], 뚜껑색: [X[1], m(13, '뚜껑색', '파랑입니다.', 0)], 견본: [X[2]] };
  const s = I.didLeft({ wk: '지난주', a: D(11), z: D(18) }, I.didRows(X, [], '나견본', 'na', () => '', {}).R, T, [{ title: '상자 신청서', status: '진행중' }]);
  ok('부탁하고 답이 없는 것과 답이 온 것을 가른다', /답을 기다리는 것 1건, 답이 온 뒤 내 글이 없는 것 1건, 결재 중 1건/.test(s) && /상자치수 — 도견본 님께 부탁/.test(s) && /뚜껑색 — 마지막 글 도견본 님: "파랑입니다\."/.test(s) && !/도면 보냅니다/.test(s)); }
{ // 붙여 넣은 회의 메모 (지어낸 글). 2030-03-06 은 수요일
  const B = +new Date(2030, 2, 6, 15), h0 = W.isHoliday; W.isHoliday = (s) => s === '2030-03-08'; const d = (s) => (I.memoDate(s, B) || {}).s;
  ok('메모의 날짜 말', d('금요일까지') === '3/8(금, 공휴일)' && d('다음 주까지') === '3/15(금)' && d('이번 주 안에') === '3/7(목)' && d('다음 주 수요일까지') === '3/13(수)' && d('월요일까지') === '3/11(월)' && d('이번 달 말까지') === '3/31(일)' && d('내일까지') === '3/7(목)' && d('라벨 3/12') === '3/12(화)' && d('크기 20 아니고 18로') === undefined && d('200봉 발주') === undefined);
  const f = I.memoDate('금요일까지', B); ok('쉬는 날이면 앞 근무일', f.off && f.prev === '3/7(목)'); ok('요일이 틀리면 알린다', /3\/12 은 화요일/.test(I.memoDate('다음 회의 3/12 수 10시', B).bad) && !I.memoDate('다음 회의 3/13 수 10시', B).bad);
  const L = ['화분 회의 3/6', '참석 달구, 나래, 나', '봉투 색은 초록으로 하기로 함', '달구 - 받침대 견적 금요일까지', '나는 봉투 도안 고쳐서 달구한테 넘기기, 다음 주 수요일까지', '물 빠짐 시험 누가 하지? 안 정함', '창고 자리 좁다는 얘기 나옴'];
  const q = L.join('\n') + '\n\n이거 회의록으로 정리해줘'; ok('붙인 메모를 알아본다', I.memoQ(q).cmd === 'min' && I.memoQ(q).L.length === 7 && I.memoQ(L.join('\n') + '\n여기서 내가 할 일만 뽑아줘').cmd === 'me' && !I.memoQ('이거 회의록으로 정리해줘') && !I.memoQ('제목: 상자\n가\n나\n다\n라\n회의록으로 정리해줘') && !I.memoQ(L.join('\n')) && !I.memoQ('가\n나\n다\n라\n마\n이거 표로 정리해줘') && I.memoFix(['달구한테 사진 받아서 내가 넣기'], [{ n: 1, k: 'T', who: ['나'], t: '사진 받아서 넣기' }], '김견본')[0].t === '달구한테 사진 받아서 내가 넣기');
  const A = [{ n: 1, k: 'X' }, { n: 2, k: 'P' }, { n: 3, k: 'D', t: '봉투 색은 초록' }, { n: 4, k: 'T', who: ['달구'], t: '받침대 견적' }, { n: 5, k: 'T', who: ['나', '보리'], t: '봉투 도안 고쳐서 달구한테 넘기기' }, { n: 6, k: 'O', t: '물 빠짐 시험 담당자 선정 회의 개최' }, { n: 7, k: 'R' }], F = I.memoFix(L, A, '김견본');
  ok('줄에 없는 말과 이름은 버린다', F[5].t === L[5] && F[4].who.join() === '나' && F[3].t === '받침대 견적' && I.memoFix(['나는 봉투 도안 고쳐서 넘기기, 다음 주 수요일까지'], [{ n: 1, k: 'T', who: ['나'] }], '김견본')[0].t === '봉투 도안 고쳐서 넘기기' && I.memoFix(['달구 3/11~3/13 휴가'], [{ n: 1, k: 'S', t: '휴가' }], '김견본')[0].t === '달구 3/11~3/13 휴가');
  const M = { I: F, base: B, based: true }, s = I.memoSay(M, 'min', '김견본', B), me = I.memoSay(M, 'me', '김견본', B), ml = I.memoSay(M, 'mail', '김견본', B), pm = I.memoSay({ I: F.concat([{ n: 8, k: 'R', who: [], s: '도견본 병원 가야 한다고 함', t: '도견본 병원 가야 한다고 함' }]), base: B }, 'mail', '김견본', B);
  ok('개인 이야기는 메일에서 빼고 수만', !/병원/.test(pm) && /개인 이야기로 보이는 1줄은 뺐습니다/.test(pm)); ok('AI 가 빠뜨린 줄은 참고, 담당이 없으면 미정', I.memoFix(L, [{ n: 1, k: 'X' }], '김견본')[4].k === 'R' && /담당 미정/.test(I.memoSay({ I: [{ n: 1, k: 'T', who: [], s: '문 고치기', t: '문 고치기' }], base: B }, 'min', '김견본', B)) && /내가 할 일 0건/.test(I.memoSay({ I: [{ n: 1, k: 'T', who: [], s: '문 고치기', t: '문 고치기' }], base: B }, 'me', '김견본', B)));
  ok('회의록', /정한 것 1, 할 일 2, 정하지 못한 것 1/.test(s) && /\| 달구 \| 받침대 견적 \| 3\/8\(금, 공휴일\) 쉬는 날 \(앞 근무일 3\/7\(목\)\) \|/.test(s) && /3\/6\(수\)\(메모에 적힌 회의 날\)/.test(s));
  ok('내 일만', /내가 할 일 1건/.test(me) && /3\/13\(수\)/.test(me) && !/받침대/.test(me)); ok('메일은 이름을 풀고 얘기만 나온 것은 뺀다', /받는 분: 달구, 나래/.test(ml) && /- 김견본: 봉투 도안/.test(ml) && /보내지 않았습니다/.test(ml) && !/창고/.test(ml.split('---')[0]));
  ok('달을 안 적은 날', d('화분 배치도 14일까지 보내기') === '3/14(목)' && d('씨앗 확인 14일') === '3/14(목)' && d('2일까지') === '4/2(화)' && !I.memoDate('물통 시험 3일 걸림', B) && !I.memoDate('물통 시험 3일', B) && !I.memoDate('10일 동안 말리기', B));
  { const N = ['화분 회의 3/6', '참석 나래, 달구, 나', '나래 씨앗 주문 14일까지 하고 달구는 견적 16일까지', '시험 두 번 하고 결과는 달구에게 보내기'], C = I.memoCut(N); ok('이어 쓴 일은 사람 앞에서만 자른다', C.length === 5 && C[3] === '달구는 견적 16일까지' && C[4] === N[3]);
    const l1 = '나는 표 만들어서 금요일까지 올리고 창가는 아직 못 정했음', z = I.memoFix([l1], [{ n: 1, k: 'T', who: ['나'], t: '표 올리기', s: '나는 표 만들어서 금요일까지 올리고' }, { n: 1, k: 'O', s: '창가는 아직 못 정했음' }], '김견본'); ok('AI 가 나눈 자리에서 자른다', z.length === 2 && z[0].who[0] === '나' && z[1].k === 'O' && z[1].s === '창가는 아직 못 정했음');
    ok('줄에 없는 글로 나눴으면 안 나눈다', I.memoFix([l1], [{ n: 1, k: 'T', s: '없는 글' }, { n: 1, k: 'O', s: '창가' }], '김견본').length === 1 && I.memoFix(['내가 표 만들고 전화하기 금요일까지'], [{ n: 1, k: 'T', who: ['나'], s: '내가 표 만들고' }, { n: 1, k: 'T', who: ['나'], s: '전화하기 금요일까지' }], '김견본').length === 1);
    ok('물건은 맡은 사람이 아니다', I.memoFix(['결과는 달구에게 보내기'], [{ n: 1, k: 'T', who: [], t: '보내기' }], '김견본')[0].who.length === 0 && /3일/.test(I.memoFix(['보리 물통 시험 3일 걸림'], [{ n: 1, k: 'T', who: ['보리'], t: '물통 시험' }], '김견본')[0].t));
    ok('주만 적힌 일정엔 날짜를 안 붙인다', !/\[/.test(I.memoSay({ I: [{ n: 1, k: 'S', who: [], s: '달구는 다음 주 휴가', t: '달구는 다음 주 휴가' }], base: B }, 'min', '김견본', B))); }
  ok('AI 가 없어도 가른다', I.memoGuess(L).map((o) => o.k).join('') === 'XPDTTOR'); W.isHoliday = h0; }
{ const now = +new Date(2028, 11, 30), d = (m, x) => +new Date(2029, m - 1, x);
  ok('생산 때 누가 없는지 묻는 말', ['화분 생산할 때 누가 없어', '1월 첫 주 생산인데 자리 비우는 사람이 맡은 일 뭐야', '생산할 때 비나에 누가 가 있어?', '생산 기간에 휴가인 분 있어'].every((q) => I.pawaQ(q)) && !['생산 담당자 누구야', '생산 일정 알려줘', '생산 전에 답 없는 사람 누구야', '누가 휴가야', '생산할 때 없는 분들께 메일 써줘'].some((q) => I.pawaQ(q)));
  const D = I.pawaDays({ prod: '1/6~7', note: '90대 먼저 1/6~7, 180대 이어서 1/14~15', t: +new Date(2028, 11, 25) }, now); ok('나눠 만드는 날짜를 모두 읽는다', D.length === 2 && D[0].a === d(1, 6) && D[0].b === d(1, 7) && D[1].a === d(1, 14) && I.pawaDays({ prod: '1/6', old: 1 }, now).length === 0 && I.pawaDays({ prod: '12/14~', t: now }, now).length === 0);
  const P9 = [{ no: '590001', name: '화분', D }], A = [{ e: 'a@x', nm: '김견본', a: d(1, 4), b: d(1, 12), w: '출장', t: 5, s: '베트남 출장 예정입니다' }, { e: 'b@x', nm: '이보기', a: d(1, 5), b: d(1, 6), w: '연차', t: 5, s: '1/5~1/6 연차입니다' }, { e: 'b@x', nm: '이보기', a: d(1, 4), b: d(1, 9), w: '연차', t: 2, s: '옛 글' }, { e: 'c@x', nm: '박시험', a: d(1, 8), b: d(1, 9), w: '연차', t: 5, s: '' }, { e: 'me@x', nm: '나', a: d(1, 6), b: d(1, 6), w: '연차', t: 5, s: '' }];
  const L = I.pawaCut(P9, A, 'me@x'); ok('겹치는 분만, 같은 분은 나중 글로', L.map((o) => o.nm).join() === '김견본,이보기' && L[1].x.t === 5 && L[0].site && !L[1].site && L[0].late.length === 1);
  ok('본사 생산이면 현장이 아니다', !I.pawaCut([Object.assign({ home: true }, P9[0])], A, 'me@x')[0].site); L.forEach((o) => { o.W = []; o.S = []; });
  const s = I.pawaSay(P9, L, [{ no: 'ECO1', turn: ['이보기'], off: ['이보기 님 1/5~6 연차'] }], '화분', '', [], false); ok('없는 분과 현장에 계신 분을 가른다', /비우는 분은 1명입니다: 이보기 님\*\*\n생산하는 곳에 출장 가 계신 분은 1명입니다: 김견본/.test(s) && /1\/14~15 생산은 돌아오신 뒤/.test(s) && /⚠️ 이보기 님/.test(s));
  ok('비나에 누가 있는지 물으면 그분이 첫 줄', /^🏭 \*\*화분 생산 때 생산하는 곳에/.test(I.pawaSay(P9, L, [], '화분', '', [], true)) && /찾지 못했습니다/.test(I.pawaSay(P9, [], [], '화분', '', [], false))); }
{ const k = (q) => (I.bare9(q) || {}).k; ok('번호 없이 고치는 말', ['좀 더 짧게', '영어로 바꿔줘', '더 정중하게 써줘', '영어로 번역해줘'].every((q) => k(q) === 'fix') && ['참조에 가견본 넣어줘', '참조에서 가견본 빼줘', '가견본 책임님도 참조에 추가해줘'].every((q) => k(q) === 'cc') && k('제목을 상자 확인으로 바꿔줘') === 'subj' && k('취소') === 'stop' && k('초안 취소해줘') === 'stop' && k('되돌려줘') === 'was');
  ok('다른 물음은 받지 않는다', !['영어로 온 메일 뭐 있어', '참조로 받은 메일 보여줘', '상자 취소된 거 있어?', '결재 취소한 사람 누구야', '취소된 주문 알려줘', '참조에 넣은 사람 누구야?', '짧게 요약해줘 어제 회의'].some((q) => k(q)));
  const p = { no: ['590011'], prep: +new Date(2030, 2, 5), due: +new Date(2030, 2, 6) }; ok('줄여도 답이 필요한 날은 남긴다', /590011\)은 3\/5 사전 조립 전에 답이 필요합니다\.\n수고/.test(I.keepDue('상자 건 부탁드립니다.\n수고하십시요.', '3/5 전에 확인 부탁', p)) && I.keepDue('3/5 전에 부탁', '3/5 전에', p) === '3/5 전에 부탁' && I.keepDue('상자', '날짜 없음', p) === '상자' && I.keepDue('Please reply.', '3/5 전에', p) === 'Please reply.');
  ok('영어 글의 내 이름', I.enMe('Dear Mr. Kim,\nThis is Abcde Kim. Hello', 'abkim') === 'Dear Mr. Kim,\nThis is AB Kim. Hello' && I.enMe('This is Abc Kim', 'gildong') === 'This is Abc Kim');
  const s = I.talk9('1번 제목을 상자 확인으로 바꿔줘'); ok('제목 바꾸기', s.k === 'subj' && s.a === '상자 확인'); }
{ const t = +new Date(2030, 2, 7), P0 = I.cloPick([{ sj: 'RE: 상자 도면', s: '상자 도면 전달드립니다', to: ['가견본'], files: [], more: 0, p: 'AB_견본_04.0' }, { sj: '근무변동계 요청', s: '올렸습니다', to: ['나견본'], files: [], more: 0, p: '' }], [{ title: '[휴가신청서] 나' }, { title: '상자 승인 요청' }], [{ kind: 'nudge', short: '다견본 님 답 확인: 뚜껑', sj: '뚜껑', who: '다견본', t: t, due: +new Date(2030, 2, 8), line: '', f: 'AB_견본_04.0.json' }, { kind: 'sys', short: '시스템 입력: 반납', sj: '', who: '', t: t, due: t, line: '' }, { kind: 'reply', short: '라견본 님께 답: 상자', sj: '상자', who: '라견본', t: t, due: t, line: '' }, { kind: 'nudge', short: '전표 처리: 상자', sj: '상자', who: '마견본', t: t, due: t, line: '' }], { now: t, boss: [{ name: '라견본' }] });
  ok('노트와 보고 재료', P0.did.length === 2 && P0.did[1].s === '결재 올림: 상자 승인 요청' && P0.next.length === 1 && /다견본/.test(P0.next[0].s) && P0.next[0].p === 'AB_견본_04.0');
  const b = I.cloMail(P0, '김시험', '라견본', t); ok('보고 글', /1\. 한 일\n- /.test(b) && /2\. 이어서 할 일\n- /.test(b) && !/반납|전표|휴가|근무변동/.test(b) && /수고하십시요\.$/.test(b));
  ok('넘길 날', I.cloDay('내일 할 일은 3/11 로 넘겨줘', t) === +new Date(2030, 2, 11) && I.cloDay('내일 할 일 넘겨줘', t) === 0 && !!I.didQ('오늘 한 일만', t)); }
{ const t0n = (n) => +new Date(2030, 2, 7 - n, 9); const h0 = W.isHoliday; W.isHoliday = (s) => s === '2030-03-08'; const q = (s, d) => I.byeQ(s, +new Date(2030, 2, d, 9)), dd = (x) => new Date(x).getMonth() + 1 + '/' + new Date(x).getDate();
  ok('쉬기 전 물음', ['퇴근 전에 뭐 해야 해', '오늘 퇴근 전에 꼭 해야 할 일 뭐야', '연휴 전에 끝낼 거', '쉬기 전에 챙길 거 있어?', '연휴 동안 걱정할 거 있어'].every((x) => q(x, 7)) && !['퇴근 전 정리해줘', '연휴 끝나고 뭐부터', '연휴 전에 보낸 메일 뭐야', '퇴근 전에 가견본 님께 메일 써줘', '연휴 동안 온 메일 뭐 있어', '올해 안에 끝낼 거'].some((x) => q(x, 7)));
  const a = q('연휴 전에 끝낼 거', 5), b = q('퇴근 전에 뭐 해야 해', 7), c = q('연휴 동안 걱정할 거 있어', 7); ok('쉬는 날과 다음 근무일', dd(a.s) === '3/8' && dd(a.z) === '3/11' && dd(b.z) === '3/11' && dd(q('퇴근 전에 뭐 해야 해', 5).z) === '3/6' && c.wr === 1);
  W._qaHidePw9 = (s) => String(s).replace('ab12', '●●●'); ok('원문 글의 비밀번호', I.hs9('비번 ab12') === '비번 ●●●'); delete W._qaHidePw9;
  const nb = I.breakNote([{ sj: '[공지] 연말연시 연휴 대비 안전관리 & 정리', se: 'ga@me.me', w: '도견본', t: t0n(2), b: '점검 부탁드립니다. ※ 연휴 기간 중 상자 시험은 중단하고 전원 차단 바랍니다. No. │ 항목 2 │ 퇴근 前 화면 전원 off, 케이블 분리 │ - 3 │ 자재' }, { sj: '연휴 안내', se: 'x@me.me', w: 'x', t: t0n(1), b: '' }], +new Date(2030, 2, 7, 9)); ok('연휴 공지' + (/회사 공지/.test(nb) ? '' : ' ' + nb), /회사 공지/.test(nb) && /- 연휴 기간 중 상자 시험은 중단하고 전원 차단 바랍니다/.test(nb) && /- 퇴근 전 화면 전원 off, 케이블 분리/.test(nb) && I.breakNote([], 0) === '');
  ok('지난달 비용의 회사 마감', dd(I.dutyDue({ line: '- [회신 필요] 상자 · 지난달 비용 부탁, 회사 마감 3/7 까지' }, +new Date(2030, 2, 4))) === '3/7' && !I.dutyDue({ line: '부서 비용 마감 3/2 지남' }, +new Date(2030, 2, 4)));
  const y = I.byeQ('올해 안에 끝낼 거', +new Date(2030, 11, 30, 9)); ok('올해 안에', y && dd(y.s) === '1/1');
  const t = +new Date(2030, 2, 7), P = (k, sh, d, o) => ({ x: Object.assign({ kind: k, short: sh, line: '', sj: sh, t: t }, o), d: d }), A = { o: b, t: t, now9: [P('sys', '반납 신청', +new Date(2030, 2, 8)), P('sys', '견본 신청', +new Date(2030, 2, 11)), P('sys', '3/11 부터의 견본 사전등록', +new Date(2030, 2, 11)), P('sys', '뚜껑 수정 요청의 건', 0)], dat: [P('due', '목록 회신', +new Date(2030, 2, 20)), P('plan', '590011 생산', +new Date(2030, 2, 12))], an: [], ck: [], isW: () => false, txt: (p) => p.x.short, dl: '', off: [{ d: t, w: '시간연차' }] };
  const r = I.byeSay(A).t; ok('오늘 꼭 할 것과 미뤄도 되는 것', /퇴근 전에 꼭 하실 것 2건\*\* — 다음 근무일은 3\/11\(월\)/.test(r) && /견본 사전등록 — 3\/11 근무 전에/.test(r) && /최근에 온 시스템 요청\*\*[^\n]*\n- 뚜껑 수정 요청의 건 · 3\/7 받음/.test(r) && r.indexOf('반납 신청') < r.indexOf('미루셔도') && r.indexOf('견본 신청') > r.indexOf('3/11 뒤로 미루셔도 되는 것** 2건') && /오늘은 시간연차를/.test(r) && /590011 3\/12/.test(r));
  const w = I.byeSay(Object.assign({}, A, { o: c })).t; ok('쉬는 동안', /쉬시는 3\/8~3\/10 사이에 날짜가 걸린 일이 1건/.test(w) && w.indexOf('견본 신청') > w.indexOf('돌아오시면 바로(3/11(월)')); W.isHoliday = h0; }
{ const h0 = W.isHoliday; W.isHoliday = (s) => s === '2030-03-08'; const q = (s, d, h) => I.dutyQ(s, +new Date(2030, 2, d, h)), day = (o) => o && [new Date(o.a).getMonth() + 1, new Date(o.a).getDate()].join('/');
  ok('짧게 물어도 오늘 할 일', ['오늘 뭐부터', '오늘 뭐부터 해?', '오늘 뭐 먼저 해', '아침에 뭐부터 봐', '출근하면 뭐부터'].every((s) => day(q(s, 6, 9)) === '3/6') && !q('오늘 회의 뭐부터', 6, 9) && !q('조립 뭐부터', 6, 9));
  ok('저녁이나 쉬는 날에 묻는 출근은 다음 근무일', day(q('출근하면 뭐부터', 8, 20)) === '3/11' && day(q('아침에 뭐부터', 9, 10)) === '3/11');
  ok('휴일이 막 끝난 아침은 오늘, 그 전엔 휴일 뒤', day(q('휴일 끝나고 뭐부터', 11, 9)) === '3/11' && day(q('연휴 끝나고 뭐부터', 7, 9)) === '3/11' && day(q('휴일 끝나고 뭐부터', 12, 9)) === '3/18'); W.isHoliday = h0;
  const t = +new Date(2031, 0, 4); ok('지난 기한은 지났다고', /12\/31, 지났습니다/.test(I.pastDue9('반납 (기한 12/31)', t)) && I.pastDue9('반납 (기한 1/4)', t) === '반납 (기한 1/4)' && I.pastDue9('반납 (기한 1/5)', +new Date(2030, 11, 30)) === '반납 (기한 1/5)');
  const x = { kind: 'reply', short: '도견본 님께 답: 화분', t: t, line: '' }; ok('같은 줄은 한 번', (I.backSay([x, Object.assign({}, x)], t - 864e5, t).match(/화분/g) || []).length === 1); }
{ const t = +new Date(2030, 2, 12), c = { kind: 'cover', line: '첨부에 적힌 일 3가지: 3/11 상자 입고 · 3/11 또는 3/14 선반 출고 확인 · 3/8 끈 수령' };
  ok('맡은 일은 앞으로의 것 먼저, 지난 것은 수만', /— 3\/11 또는 3\/14 선반 출고 확인 · 날짜가 지난 2건은 됐는지 확인/.test(I.covHelp9(c, 1, t)) && /외 1건$/.test(I.covHelp9(c, 1)));
  const p = (n, m) => ({ x: { sj: n + ' 생산', line: '생산 **3/13 예상**(사전 조립·검토 ' + m + ')' } }); ok('조립 날이면 오늘이라고', I.prep9([p('590001', '3/12'), p('590002', '3/20')], t, t) === ' · **오늘 사전 조립: 590001**' && I.prep9([p('590001', '3/13')], t, t) === ' · **3/13 사전 조립: 590001**');
  const S = { kind: 'sys', short: '시스템 입력: 상자 (기한 3/8)', due: t - 4 * 864e5, t: t, line: '' }, E = { kind: 'apv', t: t, short: '3/13 생산 전 확인: 설계변경 1건 결재 중', line: '', at: t + 864e5 }, n = t + 9 * 36e5;
  const a = I.dutySay([S, E], { k: 'day', a: t, z: t + 2 * 864e5, n: '오늘' }, n, null, null, '', []); ok('생산 전날엔 밀린 것보다 생산 확인이 먼저', /^📌 \*\*오늘 가장 먼저 하실 것: 3\/13 생산 전 확인/.test(a.s) && /상자 \(기한 3\/8, 지났습니다\)/.test(a.s));
  const b = I.dutyAt([S, E], I.dutyQ('내일 뭐 해야 해', n), n, null, '', []); ok('내일 답에서 이미 지난 것은 그 전에', !/^[^\n]*상자/.test(b.s) && /그 전에 기한이 끝나는 것\*\* 시스템 입력: 상자 \(기한 3\/8, 지났습니다\)/.test(b.s)); }
{ const n = +new Date(2030, 2, 26, 10), D = 864e5, m = (t, o) => Object.assign({ t: n - t * D, se: '도견본 <dgb@kortek.co.kr>', w: '도견본', to: 'me@kortek.co.kr', cc: '', sj: 'Fwd: [구매 품의/견본팀] 화분 받침 구매 품의의 건', b: '구매 완료되어 전표처리 요청드립니다.', mine: false }, o);
  ok('전표를 처리해 달라는 말', ['전표 처리해줘', '도견본 님 전표 처리해줘', '법인카드 전표 처리해줘', '전표 처리 어떻게 해'].every((q) => I.vouQ(q)) && !['전표 마감 언제야', '전표 회신 메일 써줘', '상자 처리해줘', '전표가 뭐야'].some((q) => I.vouQ(q)));
  const A = I.vouList([m(9, {}), m(5, { to: 'other@kortek.co.kr', sj: '다른 건' }), m(80, { sj: '옛 건' })], 'me', 'na@kortek.co.kr', n); ok('나에게 온 것만, 오래된 것은 빼고', A.length === 1 && !A[0].sent && I.vouName(A[0].x.sj) === '화분 받침');
  ok('비용 담당께 같은 건으로 보냈으면 끝난 것으로', !!I.vouList([m(9, {}), m(3, { mine: true, to: 'na@kortek.co.kr', sj: '비용 처리 부탁', b: '화분 받침 건 품의서 보냅니다' })], 'me', 'na@kortek.co.kr', n)[0].sent && !I.vouList([m(9, {}), m(3, { mine: true, to: 'zz@kortek.co.kr', sj: '비용', b: '화분 받침' })], 'me', 'na@kortek.co.kr', n)[0].sent);
  const d = I.vouDoc('1. 품의 금액 : \\ 12,300 ( 배송비 포함 ) - 할인 적용시 바뀔 수 있음 2. 품의 사유 : 화분 받침이 깨짐 3. 품의 내역 4. 구매 사이트: 견본 가게 ( https://x )'); ok('품의서에 적힌 대로', /^12,300원/.test(d.won) && d.at === '견본 가게' && d.why === '화분 받침이 깨짐' && !d.pj);
  { const a = I.vouMail({ x: m(9, {}), no: 'XX-1' }, { my: '김시험', man: '나견본', dep: +new Date(2030, 1, 24), co: +new Date(2030, 2, 7) }, +new Date(2030, 2, 4, 9)); ok('달이 바뀌었으면 그 달 비용이라고', a.length === 2 && (/구매가 끝난 건의 3월 비용/.test(a[0]) || /구매가 끝난 건의 비용/.test(a[0]))); const b = I.vouMail({ x: m(9, { t: +new Date(2030, 1, 9) }) }, { my: '김시험', man: '나견본', dep: +new Date(2030, 1, 24), co: +new Date(2030, 2, 7) }, +new Date(2030, 2, 4, 9)); ok('부서 마감과 회사 마감', /건의 2월 비용 처리/.test(b[0]) && /부서 마감\(2\/24\)이 지났습니다\. 회사 마감 3\/7 전에/.test(b[0]) && /\[처리된 날\]/.test(b[1])); }
  const z = A[0]; z.no = 'XX-1'; z.st = '완료'; z.doc = d; z.cc = true; const s = I.vouSay(A, { my: '김시험', man: '나견본', dep: +new Date(2030, 2, 24), co: +new Date(2030, 3, 5), how: '', nm: '' }, n);
  ok('마감·넘길 분·두 글, 모르는 것은 빈칸', /부서 비용 마감 3\/24 지남, 회사 전체 마감 4\/5 까지/.test(s) && /앱은 전표를 넣지 않습니다/.test(s) && /프로젝트 코드: \[직접 채우기\]/.test(s) && /지금 보내실 글/.test(s) && /처리가 끝난 뒤에 보내실 글/.test(s) && /\[처리된 날\]/.test(s) && /화면 이름은 메일에서 찾지 못해 모릅니다/.test(s)); }
{ const n = +new Date(2030, 11, 31, 9), M = I.mtodoQ('1월에 할 일 정리해줘', n);
  ok('달의 할 일을 묻는 말', M && M.n === 1 && new Date(M.a).getFullYear() === 2031 && ['다음 달에 할 일 알려줘', '이번 달 챙길 거 보여줘'].every((q) => I.mtodoQ(q, n)) && !['1월 업무 계획 써줘', '1월까지 할 일', '6월에 할 일 알려줘', '1월 5일에 할 일 뭐야', '1월에 견본제품 할 일'].some((q) => I.mtodoQ(q, n)));
  const L = [{ kind: 'sys', short: '시스템 입력: 상자 (기한 12/31)', due: +new Date(2030, 11, 31), line: '' }, { kind: 'plan', short: '', sj: '590001 생산', due: +new Date(2031, 0, 9), line: '- 590001 (견본) 생산 **1/9 예상**(사전 조립·검토 1/8) · 10대 — 12/25 메일' }, { kind: 'mate', short: '동료 일', due: +new Date(2031, 0, 9), line: '' }, { kind: 'ship', short: '2/3 출하 약속: 견본 5대', due: +new Date(2031, 1, 3), line: '' }, { kind: 'reply', short: '도견본 님께 답: 화분', due: 0, line: '' }], s = I.mtodoSay(L, M, n);
  ok('그 달의 내 일만 주마다', /날짜가 정해진 것 1건/.test(s) && /1월이 되기 전에 끝내실 것\*\*\n- \*\*12\/31\*\* 시스템 입력: 상자\n/.test(s) && /\*\*1\/9\*\* 🏭 590001 생산 \(10대\) · 사전 조립 1\/8/.test(s) && !/동료 일|\*\*2\/3/.test(s) && /날짜가 안 적힌 것\*\* 1건/.test(s));
  ok('새해 인사를 써 달라는 말', ['새해 인사 메일 써줘', '고객에게 보낼 영문 새해 인사 메일 써줘'].every(I.nyQ) && !['새해 인사 온 메일 보여줘', '새해 인사 답장 써줘', '새해 계획 메일 써줘'].some(I.nyQ));
  const e = I.nySay('영문 새해 인사 메일', '김시험', 'shkim', n, ''), k = I.nySay('한글 짧게', '김시험', 'shkim', +new Date(2031, 0, 4), ''); ok('인사 글은 정해 둔 말만', /Happy New Year 2031/.test(e) && /throughout 2030/.test(e) && /SH Kim/.test(e) && !/한글 \(/.test(e) && /지난 한 해/.test(k) && !/건강하시고|Dear/.test(k));
  const w = I.didQ('작년 12월에 내가 한 일 정리해줘', +new Date(2031, 0, 4)), v = I.didQ('12월에 한 일 알려줘', n); ok('한 달 동안 한 일', w && w.mo && new Date(w.a).getFullYear() === 2030 && new Date(w.a).getMonth() === 11 && v && v.a === w.a && !I.didQ('12월 3일에 한 일', n).mo && !I.didQ('12월에 견본제품 한 일', n));
  ok('그날 아침에 볼 것', ['1/4 아침에 볼 것만 뽑아줘', '1월 4일 오전에 봐야 할 거'].every((q) => { const o = I.dutyQ(q, n); return o && new Date(o.a).getDate() === 4; }) && I.dutyQ('1/4 아침에 볼 것만 뽑아줘', +new Date(2031, 0, 4, 8)).n === '오늘'); }
{ W._qaMailEdit9 = 1000; W._qaPendingWrite = { nonce: 'n1' }; const a = I.editOut9(2000), z = I.editOut9(9000); I.SENT.n1 = {}; const b = I.editOut9(2000); delete I.SENT.n1; W._qaMailEdit9 = 0; W._qaPendingWrite = null; ok('다른 데서 만든 메일을 고치는 말은 넘기고, 카드에서 나온 것은 받는다', a && !z && !b && !I.editOut9(2000)); }
ok('제품 이름은 한 번만', I.cloCut9('도견본 님 답 확인: ABC>GAMMA>신뢰성 시험>얼룩 (X1)', 'ABC_GAMMA_32.0') === '도견본 님 답 확인: 신뢰성 시험>얼룩 (X1)' && I.cloCut9('ABC>DELTA>얼룩', 'ABC_GAMMA') === 'DELTA>얼룩' && I.cloCut9('ABC>GAMMA>얼룩', '') === 'ABC>GAMMA>얼룩' && I.cloCut9('3/6 생산 전 확인: 설계변경 2건', 'ABC_GAMMA') === '3/6 생산 전 확인: 설계변경 2건');
ok('전표 줄의 마감', /부서 마감 3\/24 지남\*\*, 회사 마감 4\/7\)/.test(I.costNote9('- 전표 [부서 비용 마감 3/24 지남, 회사 마감 4/7]')) && /지난달 비용, 회사 마감/.test(I.costNote9('지난달 비용 부탁, 회사 마감 4/7 까지')) && I.costNote9('비용 마감 3/24 전에') === '');
{ ok('회의 직전에 묻는 말', I.brfQ('오늘 회의에서 내가 말할 것만') === 'say' && I.brfQ('회의에서 할 말 정리해줘') === 'say' && I.brfQ('팀장님이 물어볼 만한 것') === 'ask' && I.brfQ('팀장님이 모르는 거 물어보면 뭐라고 할까') === 'unk' && !['그거 답 뭐라고 하면 돼', '모르는 건 뭐라고 할까', '고객이 물어볼 만한 것', '생산 회의에서 말할 것', '견본 회의에서 말할 것', '회의록 정리해줘', '회의 언제야'].some(I.brfQ));
  const n = +new Date(2030, 2, 4, 9), D = 864e5, t0 = +new Date(2030, 2, 4), L = [{ kind: 'plan', sj: '590001 생산', who: '도견본', t: n - 9 * D, due: t0 + 2 * D, line: '590001 생산 **3/6 예상**(사전 조립·검토 3/5)' }, { kind: 'apv', short: '3/6 생산 전 확인: 설계변경 2건(라벨) — 590001 결재 중', who: '가견본', t: n, at: t0 + 2 * D, line: '', ecos: [{ turn: ['나견본'] }, { turn: ['나견본'] }] }, { kind: 'ship', warn: true, nm: '화분 590002 5대', t: n - 9 * D, due: t0 + 9 * D, pd: t0 + 12 * D, line: '' }, { kind: 'boss', sj: 'FW: 화분 배치', who: '라견본', t: n - 9 * D, line: '' }, { kind: 'reply', sj: '전표 처리', who: '마견본', t: n, at: t0 + 3 * D, line: '' }, { kind: 'nudge', sj: 'ABC>GAMMA>얼룩', who: '바견본', t: n - 5 * D, at: t0 + 2 * D, line: '- [⏰ 회신 요청 · 3/5 조립·생산 앞둔 제품] 얼룩 · ✈️ 바견본 휴가' }], T = I.brfTopics(L, n), s = I.brfSay('say', T, []), q = I.brfSay('ask', T), a = I.brfSay('ans', T), u = I.brfSay('unk', T);
  ok('말할 것은 어긋난 출하부터, 근거와 함께', /^1\. 화분 590002 5대는 고객/m.test(s) && /590001 3\/6 생산 예정입니다\. 사전 조립은 3\/5 입니다\. 설계변경 2건\(라벨\)이 아직 결재 중이라 나견본\s?님께 확인/.test(s) && (s.match(/근거: /g) || []).length === 3 && !/전표|휴가|화분 배치/.test(s));
  ok('물으실 것과 답', /1\. \*\*내가 2\/23 에 말한 "화분 배치"/.test(q) && /직접 확인하셔야/.test(q) && /하신 기록을 앱에서 못 찾았습니다/.test(a) && !/진행 중입니다/.test(a) && /나견본\s?님께 확인하고/.test(u) && /영업에 확인/.test(u) && !/전표|휴가/.test(q + a + u)); }
{ const D = 864e5, t = +new Date(2030, 2, 6), n = t + 9 * 36e5, E = { kind: 'apv', t: t - D, short: '3/6 생산 전 확인: 설계변경 1건 결재 중', line: '', at: t }, S = { kind: 'sys', short: '시스템 입력: 상자 (기한 3/4)', due: t - 2 * D, t: t, line: '' };
  const a = I.dutySay([S, E], { k: 'day', a: t, z: t + 2 * D, n: '오늘' }, n, null, null, '', []); ok('생산 날 아침엔 결재 중인 것이 맨 앞', /^📌 \*\*오늘 가장 먼저 하실 것: 3\/6 생산 전 확인[^\n]*오늘이 생산 날입니다/.test(a.s) && /생산 날입니다/.test(a.t.split('\n')[0]));
  ok('지난 조립 날은 지난 것으로', /3\/5 조립 전에 필요했던 답/.test(I.asmWhen9({ line: '- [⏰ 회신 요청 · 3/5 조립·생산 앞둔 제품] 얼룩' }, t)) && / · 3\/7 조립 전에$/.test(I.asmWhen9({ line: '- [⏰ 회신 요청 · 3/7 조립·생산 앞둔 제품] 얼룩' }, t)));
  const C = { kind: 'cover', line: '첨부에 적힌 일 2가지: 3/4 화분 입고 · 3/5 또는 3/8 상자 출고 확인' }; ok('맡은 일의 날짜가 다음 근무일 전이면 오늘 할 것', I.covNow9(C, +new Date(2030, 2, 8), +new Date(2030, 2, 11)) && !I.covNow9(C, t, t + D) && !I.covNow9(C, +new Date(2030, 2, 9), +new Date(2030, 2, 11)));
  const y = I.didQ('어제 한 일', +new Date(2030, 2, 4, 9)); ok('월요일의 어제는 금요일', new Date(y.a).getDate() === 1 && new Date(y.was).getDate() === 3 && !I.didQ('어제 한 일', n).was); }
{ const n = +new Date(2030, 2, 4, 11), Q = '590001 은 출하 3/20 으로 다시 알리기로 했어, 내가 금요일까지 영업에 말하기로 함, 도견본 책임이 화분 보내기로 함', L = I.decCut(Q, n, ['도견본']);
  ok('회의 뒤의 말을 셋으로', L.length === 3 && L[0].k === 'dec' && L[0].s === '590001 은 출하 3/20 으로 다시 알리기로 함' && !L[0].due && new Date(L[0].ship).getDate() === 20 && L[0].no[0] === '590001' && L[1].k === 'me' && L[1].s === '금요일까지 영업에 말하기' && new Date(L[1].due).getDate() === 8 && L[1].ctx === L[0].s && L[2].k === 'you' && L[2].w === '도견본');
  ok('적어 달라는 말과 이어지는 말', I.decQ('회의 끝났어, 정한 거 적을게', false, []) === 'open' && I.decQ(Q, true, []) === 'add' && !I.decQ(Q, false, []) && I.decQ('회의에서 화분은 미루기로 했어', false, []) === 'add' && I.decQ('그럼 고객한테 알릴 메일 써줘', true, []) === 'cust' && I.decQ('영업한테 보낼 메일 써줘', true, []) === 'sales' && I.decQ('금요일까지', true, []) === 'due' && I.decQ('지워줘', true, []) === 'del' && I.decQ('회의에서 정한 거 보여줘', false, []) === 'list' && !['회의록 정리해줘', '영업한테 보낼 메일 써줘', '지워줘', '오늘 뭐부터'].some((q) => I.decQ(q, false, [])));
  ok('끝냈다는 말', I.decPast('금요일까지 영업에 말하기') === '영업에 말했어' && I.decPast('화분 보내기') === '화분 보냈어'); const R = [{ id: 'a', k: 'me', s: '금요일까지 영업에 말하기', t: n, at: n }]; ok('끝낸 것은 이름이 맞을 때만', I.decQ('영업에 말했어', false, R) === 'done' && !I.decQ('구매에 말했어', false, R) && !I.decQ('영업에 말했어', false, []));
  const S = { no: '590001', nm: 'Flowerpot', n: 5, d: +new Date(2030, 2, 20), old: +new Date(2030, 2, 15), plan: +new Date(2030, 2, 18), planAt: n }, c = I.decCust(S, 'SH Kim', n), s = I.decSales(S, '김시험', '나견본님');
  ok('고객 글에는 사내 사정이 없다', /March 20, 2030 \(previously March 15, 2030\)/.test(c) && !/590001|3\/18|March 18|[가-힣]/.test(c) && /생산 예정: 3\/18/.test(s) && /3\/20 로 다시 알리기로/.test(s));
  const B = { seen: {}, cnt: {}, style: [], shown: {} }, g = I.merge(Object.assign({ dec: [{ id: 'a', t: 1, at: 1 }] }, B), Object.assign({ dec: [{ id: 'a', t: 1, at: 5, done: 5 }, { id: 'b', t: 2, at: 2 }] }, B)); ok('두 PC 의 약속은 합치고 끝낸 것은 끝난 채로', g.dec.length === 2 && g.dec[0].done === 5); }
ok('목록 뒤의 지우기는 그 줄만', I.decQ('도면 지워줘', true, []) === 'del' && !I.decQ('도면 지워줘', false, []) && !I.decQ('메일 써줘', true, []));
{ const n = +new Date(2030, 2, 5, 9), D = 864e5, A = I.decItems([{ id: 'a', k: 'dec', s: '화분은 미루기로 함', t: n - D }, { id: 'b', k: 'me', s: '구매에 말하기', ctx: '화분은 미루기로 함', t: n - D, due: 0 }, { id: 'c', k: 'you', w: '도견본', s: '상자 보내기', t: n - D }, { id: 'd', k: 'me', s: '끝난 일', t: n - D, done: 1 }, { id: 'e', k: 'me', s: '도면 보내기', t: n - D, due: +new Date(2030, 2, 6) }]);
  ok('할 일에는 내 약속만, 기한은 지어내지 않고', A.length === 2 && A[0].due === 0 && /기한 안 정함/.test(A[0].line) && /회의에서 적은 것/.test(A[0].line) && /고객 글에 쓰지 않음/.test(A[0].line) && A[0].inner === 1 && /기한 3\/6/.test(A[1].line));
  const t0 = +new Date(2030, 2, 5), s = I.dutySay(A, { k: 'day', a: t0, z: t0 + 2 * D, n: '오늘' }, n, null, null, '', []).s, m = I.mtodoSay(A, { a: +new Date(2030, 2, 1), z: +new Date(2030, 3, 1), n: 3 }, n); ok('답마다 한 번씩', [s, m].every((x) => x.split('구매에 말하기').length === 2 && x.split('도면 보내기').length === 2 && /구매에 말하기[^\n]*기한 안 정함/.test(x))); }
{ const sy = [{ kind: 'sys', short: '시스템 입력: 상자 반납 (기한 3/4)', line: '계속 쓰시면 연장 기안' }, { kind: 'sys', short: '시스템 입력: 화분 계획 사전등록', line: '' }, { kind: 'sys', short: '시스템 입력: 화분 계획 확인/수정', line: '' }], T = (q) => I.tickPick(q, [], sy);
  ok('했다는 말을 번호와 이름으로', T('1번 했어').N[0] === 1 && !T('1번 했어').end && T('2번 답 받았어').end && T('1번, 3번 했어').N.length === 2 && T('상자 반납했어').X.length === 1 && T('연장 기안 올렸어').X[0] === sy[0] && T('화분 계획 등록했어').X.length === 1 && T('화분 계획 했어').X.length === 2);
  ok('했다는 말이 아닌 것', !['1번 했어?', '1번 아직 안 했어', '1번 메일 써줘', '도면 보냈어', '회의에서 하기로 했어', '했어'].some(T)); }
ok('줄여도 문서 번호는 남긴다', /- 문서: ECO3001AB01, ECO3001AB02\n/.test(I.keepNo9('결재 부탁드립니다.\n수고하십시요.', '[ECO3001AB01] 상자, [ECO3001AB02] 화분, ECO3001AB01')) && I.keepNo9('ECO3001AB01 부탁', 'ECO3001AB01') === 'ECO3001AB01 부탁');
{ const D = 864e5, t = +new Date(2030, 2, 11), S = (due, pd) => ({ name: 'Flowerpot', n: 5, due: +new Date(2030, 2, due), t: t - 20 * D, f: ['x'], plan: { due: +new Date(2030, 2, pd), no: ['590002'] } }), M = I.missCut([S(8, 11), S(8, 5), S(12, 14), S(1, 4)], t);
  ok('못 지킨 출하 약속은 지난 뒤에도', M.length === 1 && M[0].miss === 1 && /Flowerpot 590002 5대/.test(M[0].nm));
  const s = I.dutySay(M, { k: 'day', a: t, z: t + 2 * D, n: '오늘' }, t + 9 * 36e5, null, null, '', []).s, b = I.brfSay('say', I.brfTopics(M, t + 9 * 36e5), []); ok('지난 생산을 당기라고 하지 않는다', /언제 나가는지, 고객께/.test(I.meetSay(M, '')) && !/당길지/.test(I.meetSay(M, ''))); ok('출하일 알렸다고 하면 그 건', (I.tickPick('Flowerpot 출하일 알렸어', [], M) || {}).X[0] === M[0] && !I.tickPick('출하일 알렸어?', [], M)); ok('언제 나가는지 정하라고', /정할 것:\*\* 3\/8 출하 약속이 지났고 생산 예정은 3\/11/.test(s) && /나가지 못한 것으로 보입니다/.test(b));
  const h = I.dutySay([{ kind: 'ship', short: '3/11 출하 약속: 화분 9대', due: t, line: '' }], { k: 'day', a: t, z: t + 2 * D, n: '오늘' }, t + 9 * 36e5, null, null, '', []).s; ok('출하 날엔 나갔는지', /화분 9대\*\* — 나갔는지/.test(h) && h.split('화분 9대').length === 2);
  const h2 = I.dutySay([{ kind: 'sys', short: '시스템 입력: 화분 대장', due: t - D, line: '' }, { kind: 'ship', short: '3/11 출하 약속: 화분 9대', due: t, line: '' }], { k: 'day', a: t, z: t + 2 * D, n: '오늘' }, t + 9 * 36e5, null, null, '', []).s; ok('다른 일이 먼저여도 출하는 따로', /오늘 출하 약속:\*\* 화분 9대 — 나갔는지/.test(h2) && h2.split('화분 9대').length === 2);
  ok('할 말이 없으면 없다고', /못 찾았습니다\*\*/.test(I.brfSay('say', [{ say: '', q: '화분은?', a: '', unk: '', src: '' }], ['회의']))); }
{ const D = 864e5, t = +new Date(2030, 2, 11), G = { T: {}, away: { 'a@x.kr': [{ a: t, b: t + 5 * D, w: '출장' }], 'b@x.kr': [{ a: t - D, b: t + D, w: '휴가' }] } }, c = e => ({ to: e, kind: 'reply' });
  ok('떠나는 날 아침에는 잡고 낮이나 떠난 뒤에는 안 잡는다', (I.byeOf(G, c('a@x.kr'), t + 8 * 36e5) || {}).now === 1 && !I.byeOf(G, c('a@x.kr'), t + 14 * 36e5) && !I.byeOf(G, c('a@x.kr'), t + D + 8 * 36e5) && !I.byeOf(G, c('b@x.kr'), t + 8 * 36e5)); }
ok('목록 일을 잇는 동안만 번호를 이어 쓴다', I.dutyLink(['1번 메일 써줘', '좀 더 짧게', '3번 했어', '상자 반납했어']) && !I.dutyLink(['1번 메일 써줘', '이번 주 계획 알려줘']) && !I.dutyLink(['화분 언제 나가?']));
{ const M = { seen: {} }, a = '[상자] A1 의 반납까지 3일 남았습니다.', b = '[상자] A1 의 반납까지 1일 남았습니다.'; M.seen[I.sysKey9(b)] = { at: 100, how: 'read' };
  ok('남은 날수만 다른 알림은 한 건', !!I.sysSeen9(M, { sj: a, t: 50 }) && !!I.sysSeen9(M, { sj: b, t: 90 }) && !I.sysSeen9(M, { sj: a, t: 200 }) && !I.sysSeen9(M, { sj: '[상자] B2 의 반납까지 3일 남았습니다.', t: 50 })); }
ok('전체 목록에서도 하신 것 표시', I.tickMark9('**바로** 2건\n- 시스템 입력: 상자 반납 (기한 3/4, 지났습니다)\n- 화분 옮기기\n3. 답 확인', [3], ['시스템 입력: 상자 반납']) === '**바로** 2건\n- ✅ 하신 것 · 시스템 입력: 상자 반납 (기한 3/4, 지났습니다)\n- 화분 옮기기\n3. ✅ 하신 것 · 답 확인');
{ const now = +new Date(2030, 2, 6, 9), a = { nm: 'Flowerpot 590002 5대', warn: true }, b = { nm: 'Teapot 590003 7대' };
  ok('출하일이 정해졌다는 말', I.decShipQ('화분 출하일 3/11 로 정해졌어', now) === +new Date(2030, 2, 11) && I.decShipQ('출하일 정해졌어 3/11', now) && !I.decShipQ('출하일 정해졌어?', now) && !I.decShipQ('출하일 아직 안 정해졌어', now) && !I.decShipQ('생산일 3/11 로 정해졌어', now));
  ok('어느 출하인지', I.decShipPick([a, b], 'Flowerpot 출하일 정해졌어').length === 1 && I.decShipPick([a, b], '출하일 정해졌어').length === 2 && I.decShipPick([a, b], '7대 출하일')[0] === b);
  ok('영업에 보낼 출하 메일', I.salesQ9('영업에 출하일 다시 알려야 한다고 메일 써줘') && !I.salesQ9('영업에 견적 메일 써줘') && !I.salesQ9('고객께 출하일 알리는 메일 써줘')); }
{ const sy = [{ kind: 'sys', short: '전표 처리: 화분 (김견본 님 요청)', line: '' }, { kind: 'sys', short: '팀 자료 취합: 화분 목록', line: '' }], P = q => I.tickPick(q, [], sy), now = +new Date(2030, 2, 6, 9);
  ok('이름으로 완료·기록', P('김견본 님 전표는 처리했다고 기록해줘').X[0] === sy[0] && P('목록 자료 완료로 바꿔줘').X[0] === sy[1] && !P('회의 끝났어') && !P('물뿌리개 완료로 바꿔줘'));
  { const s2 = [{ kind: 'boss', short: '화분 기안 올리기', line: '김견본 님도 받음' }, { kind: 'reply', short: '김견본 님께 답: 화분', line: '' }, { kind: 'nudge', short: '김견본 님 답 확인: 씨앗', line: '' }], T = q => I.tickPick(q, [], s2).X; ok('보이는 줄에서 먼저, 말뜻에 맞는 것', T('김견본 님께 답장했어')[0] === s2[1] && T('김견본 님께 답장했어').length === 1 && T('김견본 님한테 물어봤어')[0] === s2[2]); }
  ok('미루기', I.tickNorm9('2번은 내일로 미뤄줘', now).later === +new Date(2030, 2, 7) && I.tickNorm9('화분 다음 주로 미뤄줘', now).later === +new Date(2030, 2, 11) && P('화분 목록 내일로 미뤄줘').later && !I.tickNorm9('내일 아침에 다시 알려줘', now).later); }
{ const now = +new Date(2030, 2, 6, 15), M = { dec: [{ s: '화분 출하 3/11 로 정함', t: now - 36e5, due: 0 }, { s: '', done: 1, t: now }], seen: { a: { how: 'read', at: now - 36e5, sj: '상자 반납' }, b: { how: 'later', at: now - 36e5, sj: '씨앗', who: '김견본', until: +new Date(2030, 2, 8) }, c: { how: 'asis', at: now, sj: '보낸 메일' } } }, k = I.keepSay9(M, now, 1, 'ask');
  ok('적힌 것을 기록에서', k.n === 3 && /화분 출하 3\/11/.test(k.t) && /상자 반납/.test(k.t) && /김견본 님 · 씨앗 — 3\/8/.test(k.t) && !/보낸 메일/.test(k.t) && !/못 올렸/.test(k.t) && /못 올렸/.test(I.keepSay9(M, now, 0, 'ask').t));
  ok('저장됐냐는 말', ['다 저장됐지?', '아까 적은 거 남아 있어?', '출하일도 기록됐어?', '방금 거 저장된 거 맞아?'].every(q => I.keepQ9(q)) && I.keepQ9('내가 뺀 거 뭐야') === 'out' && ['프로젝트 저장됐어?', '메일 저장됐어?', '이거 저장해줘', '화분 기록 보여줘', '오늘 할 일 알려줘', '내 할 일 뭐야'].every(q => !I.keepQ9(q))); }
{ const t0 = +new Date(2030, 2, 6), M = { seen: { a: { at: t0 + 36e5, how: 'read', kind: 'sys', sj: 'IT 자산관리시스템 반납', say: '시스템 입력: 자산관리 반납 (기한 3/6)' }, b: { at: t0 + 36e5, how: 'later', kind: 'nudge', sj: '씨앗', say: '김견본 님께 씨앗 묻기' }, c: { at: t0 + 1, how: 'read', kind: 'sys', sj: '단추로 치운 것' }, d: { at: t0 + 2, how: 'read', kind: 'reply', sj: 'RE: 상자', say: '상자 답' } }, dec: [{ k: 'dec', s: '화분 출하 3/11 로 정함', t: t0 + 5 }, { k: 'me', s: '내일 김견본 님께 말하기', t: t0 + 5, due: t0 + 864e5 }, { k: 'dec', s: '지난 것', t: t0 - 864e5 }, { k: 'me', s: '', done: t0 + 9, t: t0 }] };
  const E = I.eodSaid(M, t0, [{ sj: '상자' }]), P = I.cloPick([], [], [], { now: t0, said: E });
  ok('하신 것과 정한 것', E.did.length === 2 && /여쭤 봄: 김견본 님께 씨앗 묻기/.test(E.did.map(z => z.s).join()) && E.dec.length === 1 && E.me.length === 1);
  ok('행정 일은 노트에서 빠지고 이름은 남음', P.did.length === 1 && P.adm.length === 1 && /^김견본 님께 말하기 — 3\/7/.test(P.next[0].s) && P.dec.length === 1);
  { const w = I.didDay([{ t: t0 + 1, sj: '화분 마감', b: '김견본님께 아래 업무의 완료 예정일이 D-1일 (2030-03-07) 입니다.', to: '김견본 <a@b.c>', mine: true, m: 1 }], [], '나견본', 'me', () => '', {}); ok('앱이 보낸 마감 알림은 한 일이 아님', w.n === 0 && w.auto === 1); }
  ok('한 줄은 부탁한 일부터', /^3\/6 한 일: 김견본 님에게 요청 상자 도면/.test(I.eodOne({ did: [{ p: '', name: '씨앗', s: '', by: '나견본 님에게 회신' }, { p: 'AB', name: '상자 도면', s: '', by: '김견본 님에게 요청' }], dec: [], next: [] }, t0)) && I.eodSaid(M, t0 - 864e5, [], t0).did.length === 0);
  ok('한 줄 보고', !/\n/.test(I.eodOne(P, t0)) && /정한 것: 화분 출하/.test(I.eodOne(P, t0)) && /만들지 못/.test(I.eodOne({ did: [], dec: [], next: [] }, t0))); }
{ const t = '🔧 ECO3003AB01 가견본 ECO3003CD02 나견본', now = +new Date(2030, 2, 4), R = [{ no: 'ECO3003AB01', who: '다견본', turn: ['가견본'], chg: '라벨 교체' }, { no: 'ECO3003CD02', who: '라견본', turn: ['나견본'], chg: '' }], o = { due: now + 2 * 864e5, asm: now + 864e5, no: ['590001'], claim: [], now };
  ok('설계변경 뒤 말', I.ecfAsk('지금 차례인 분께 확인 메일 써줘', t) === 'mail' && I.ecfAsk('전화로 할 말만 짧게', t) === 'call' && I.ecfAsk('가견본 님은 끝났대', t) === 'said' && I.ecfAsk('둘 다 결재 났어', t) === 'said' && I.ecfAsk('그럼 뭐 남았어', t) === 'left' && I.ecfAsk('그럼 생산해도 돼', t) === 'go' && ['마견본 님은 끝났대', '1번 왜 바꾸는 건데', '재고는 어떻게 처리한대', '마견본 님께 메일 써줘', '생산 언제야'].every(q => !I.ecfAsk(q, t)));
  const s = I.ecfSay('said', R, Object.assign({}, o, { claim: ['가견본'] }), '가견본 님은 끝났대'), g = I.ecfSay('go', R, o, ''), d = I.ecfSay('go', R.map(r => Object.assign({}, r, { done: true, turn: [] })), o, '');
  ok('들은 말을 확인된 것으로 적지 않음', /아직 끝나지 않은/.test(s) && /끝났다고 들으셨지만/.test(s) && /ECO3003CD02/.test(s) && /보이지 않습니다/.test(g) && /이것만으로 알 수 없습니다/.test(d) && /3\/6/.test(g));
  ok('제품마다 날짜', /생산이 590001 3\/6, 590002 3\/7, 사전 조립이 3\/5/.test(I.ecfMail(R, Object.assign({}, o, { no: ['590001', '590002'], days: { 590002: now + 3 * 864e5 } }), '김시험', ['가견본 책임님'], false)));
  ok('전화와 메일', /생산이 590001 3\/6이고 사전 조립이 내일/.test(I.ecfCall(R, o, '김시험', n => n + ' 책임님')) && (I.ecfCall(R, o, '김시험', n => n + ' 책임님').match(/께\*\*/g) || []).length === 2 && /라견본 님 올림, 지금 나견본 님 차례/.test(I.ecfMail(R, o, '김시험', ['가견본 책임님'], false))); }
console.log(bad ? '실패 ' + bad : '통과'); process.exit(bad ? 1 : 0); })();
