// 값 점검(js/151) — 이름·코드·값은 모두 지어낸 것. node tests/value-check.test.js
const V = require('../js/151-qa-value-check.js'); let ok = 0, bad = 0; const T = (c, m) => { if (c) ok++; else { bad++; console.log('❌ ' + m); } };
const row = (IDNRK, OJTXP) => ({ IDNRK, OJTXP });
const spec = (o) => Object.entries(o).map(([k, v]) => ({ type: k, sub: '', modelA: v }));
const filler = Array.from({ length: 10 }, (_, i) => row('90000' + i, 'SCREW,' + i));
const bomA = [row('111111', 'LCM IPS>ZZ315QAM-N41-D000,100X100'), row('222222', 'PBA-AD>VIDEO,MAPLE-QX,R1'), row('333333', 'PBA-CNV>LEDRV,QQB-01234B-60,R0'), row('444444', 'TSP PCT>TOUCH,PP999ZZ123,USB'), ...filler];
const bomB = [row('111111', 'LCM IPS>ZZ315QAM-N41-D000,100X100'), row('222222', 'PBA-AD>VIDEO,MAPLE-QX,R1'), row('555555', 'GLASS CHEM>320,-,SAMPLE,3T'), row('666666', 'PBA-LED>PCB,DECO1,V00'), ...filler];
const td = {
    bomByUnit: { AAA: { rows: bomA }, BBB: { rows: bomB } },
    briefSpecByUnit: {
        AAA: spec({ Panel: '[ACME] ZZ315QAM-N41', 'AD Board': 'CEDAR-4CH LVDS', Converter: 'QQB-01234B-60', 'Touch or Glass': 'With touch', Light: '12V 2A = 24W' }),
        BBB: spec({ Panel: '[ACME] ZZ315QAM-N41', 'AD Board': 'MAPLE-QX', 'Touch or Glass': 'With touch', Light: '12V 2A = 24W', Converter: '' })
    },
    projectModels: [
        { unitId: 'AAA', 'KTK모델명': 'KTQ320ABC01', materials: [{ category: 'PANEL', ktkPn: '111111', description: 'ZZ315QAB-N41-A000' }, { category: 'AD BOARD', ktkPn: '222222', description: 'MAPLE-QX' }] },
        { unitId: 'BBB', 'KTK모델명': '', materials: [{ category: 'PANEL', ktkPn: '222222', description: 'ZZ315QAM-N41' }] }
    ],
    documents: { 'product-spec#BBB': { fields: { hasTouch: 'NO' } } },
    summary: { milestones: { PPStart: { date: '2030-05-01', actualDate: '2030-03-11' }, PPEnd: { date: '2030-07-30', actualDate: '2030-02-09' }, ESStart: { date: '2030-02-01' }, ESEnd: { date: '' } } }
};
const r = V.check({ td, mails: ['model KTR320ABC01 form', 'KTQ320ABC01 ok', 'KTR320ABC01 again'] });
const all = L => L.map(x => x.item + '[' + x.units.join(',') + '] ' + x.where).join('\n');
const has = (L, item, unit, re) => L.some(x => x.item === item && (!unit || x.units.includes(unit)) && (!re || re.test(x.where)));
T(has(r.bad, 'AD 보드', 'AAA', /CEDAR/), 'AD 보드 이름이 다름: ' + all(r.bad));
T(!has(r.bad, '패널', 'AAA') && !has(r.bad, '컨버터', 'AAA'), '같은 패널·컨버터는 안 셈(끝 리비전 글자 차이 무시)');
T(has(r.bad, '터치', 'BBB', /유리만.*제품 사양서/) && !has(r.bad, '터치', 'AAA'), '유리만 있는 모델의 With touch');
T(has(r.bad, '장식 LED', null) === false ? false : true, '장식 LED 줄이 있음');
T(has(r.bad, '장식 LED', 'AAA', /BBB/) && !has(r.bad, '장식 LED', 'BBB'), 'LED 보드 없는 모델의 Light: ' + all(r.bad));
T(has(r.bad, 'PANEL', 'AAA', /ZZ315QAB/), '주요자재 설명의 형번이 부품표와 다름: ' + all(r.bad));
T(has(r.bad, 'PANEL', 'BBB', /AD 보드/), '패널 칸에 다른 종류 품번: ' + all(r.bad));
T(!has(r.bad, 'AD BOARD'), '맞는 품번은 안 셈');
T(has(r.ask, '모델명', 'AAA', /KTR320ABC01" 2곳/), '메일의 앞 글자만 다른 이름: ' + all(r.ask));
T(has(r.ask, '마일스톤', null, /실적.*PPEnd/) && !has(r.bad, '마일스톤'), '실적 칸 순서는 확인할 것, 계획은 맞으면 안 셈');
T(!has(r.ask, '마일스톤', null, /ESEnd/), '빈 칸은 안 셈');
const e = V.check({ td: { briefSpecByUnit: { AAA: spec({ 'AD Board': '-', Panel: '' }) }, bomByUnit: { AAA: { rows: bomA } } } });
T(!e.bad.length && !e.ask.length, '빈 값·- 는 안 셈');
T(/부품표가 없어/.test(V.text('x', V.check({ td: {} }))), '부품표가 없으면 그렇다고 말함');
['ZZ32 값 어긋난 데 있어', '고객 사양이랑 부품표랑 맞아', '셔틀 사양 점검해줘', '사양 안 맞는 거 있어'].forEach(q => T(V.asks(q), '받는 물음: ' + q));
['셔틀 일정 점검해줘', '고객 사양 보여줘', '메일이랑 사양 다른 거', '주요자재랑 BOM 불일치', '해상도 사양 점검', '부품표 보여줘', '사양서 첨부 어디 있어', 'BOM 비교해줘'].forEach(q => T(!V.asks(q), '안 받는 물음: ' + q));
// 대체 부품 이야기가 있으면 확인으로, 본딩 터치는 터치가 있는 것으로 (지어낸 값)
const r2 = V.check({ td, mails: ['인증 비용: CEDAR-QHD 와 MAPLE 을 multi 등록하는 안'] });
T(has(r2.ask, 'AD 보드', 'AAA', /CEDAR/) && !has(r2.bad, 'AD 보드', 'AAA'), '대체 부품이면 확인으로: ' + all(r2.ask));
const bond = { bomByUnit: { CCC: { fetchedAt: '2030-01-02T00:00:00Z', rows: [row('1', 'FOG DB>ZZ270ABC-N20,270'), row('2', 'PBA-T>FALCON,V00'), row('3', 'GLASS CHEM>1'), ...filler] } } , briefSpecByUnit: { CCC: spec({ 'Touch or Glass': 'ITO Touch + Direct Bonding' }) } };
const r3 = V.check({ td: bond });
T(!r3.bad.length && !r3.ask.length, '본딩 터치·터치 보드는 터치 있음: ' + all(r3.bad) + all(r3.ask));
T(/부품표 받은 날 1\/2/.test(V.text('x', r3)), '부품표 받은 날 표시: ' + V.text('x', r3));
T(!V.check({ td: { summary: { milestones: { PPStart: { date: '2030-05-02', actualDate: '2030-05-02' }, PPEnd: { date: '2030-05-01', actualDate: '2030-05-01' } } } } }).ask.length, '계획과 같은 실적 칸은 한 번만');
const sm = V.summary([{ label: 'Low', r: r3 }, { label: 'High', r: r }]);
T(sm.indexOf('1. **High**') >= 0 && sm.indexOf('Low') < 0 && /나머지 1개/.test(sm), '많은 순서 한 줄씩: ' + sm);
T(V.many('내 프로젝트 전부 값 점검해줘') && V.asks('내 프로젝트 전부 값 점검해줘') && !V.many('ZZ32 값 점검'), '전체 모드 가름');
const r4 = V.check({ td: { bomByUnit: { AAA: { rows: bomA } }, briefSpecByUnit: { AAA: spec({ Panel: 'ZZ315QAM-N41' }), BBB: spec({ Panel: 'ZZ315QAM-N41' }), CCC: spec({ Panel: '' }) } } });
T(r4.seen.units === 2 && r4.seen.compared === 1 && /2개 중 1개만/.test(V.text('x', r4)), '견준 모델 수(빈 모델은 안 셈): ' + V.text('x', r4));
// 설계변경 수량 ↔ 부품표 수량 (지어낸 값)
const r5 = V.check({ td: { bomByUnit: { AAA: { rows: bomA } } }, qty: { AAA: [{ code: '199001', eco: 0.028, bom: 0.28, x: 10, big: 'bom' }] } });
T(has(r5.ask, '부품 수량', 'AAA', /199001 .*0\.028 .*0\.28 \(부품표가 10배\)/) && r5.ask[0].item === '부품 수량' && !r5.bad.length, '수량 어긋남은 확인할 것 맨 위: ' + all(r5.ask));
T(/부품 수량은 견주지 못했습니다/.test(V.text('x', V.check({ td: {}, qty: { AAA: null } }))), '못 읽으면 못 읽었다고');
// "부품표 수량 이상한 거" 길
['셔틀 부품표 수량 이상한 거 있어', 'BOM 수량 안 맞는 거', '부품표 수량 틀린 데 있어', 'BOM 수량이 다른 거 있어'].forEach(q => T(V.asks(q) && V.qtyAsk(q), '수량 물음: ' + q));
['단가 이상한 거 있어', '부품표 단가 틀린 거', '패널 몇 개 필요해', 'BOM 수량 몇 개야', 'MVD랑 TVD 부품표 수량 다른 거', '부품표 수량 이상한 거 메일 보내', '발주 수량 이상한 거'].forEach(q => T(!V.asks(q), '안 받는 물음: ' + q));
T(/다른 부품 1건[\s\S]*199001/.test(V.qtyText([{ label: 'x', qty: { AAA: [{ code: '199001', eco: 1, bom: 2 }] } }])) && /찾지 못했습니다/.test(V.qtyText([{ label: 'x', qty: { AAA: [] } }])) && /읽지 못해/.test(V.qtyText([{ label: 'x', qty: { AAA: null } }])) && /저장되어 있지 않아/.test(V.qtyText([{ label: 'x', qty: {} }])), '수량만 답하는 글');
console.log(ok + '/' + (ok + bad)); process.exit(bad ? 1 : 0);
