// 📚 전자결재 양식 학습(js/104) — 지난 문서 칸 값 → 규칙 제안 → 저장 → 기안 미리보기 칸이 앱 값으로 채워지는지
// 실행: node tests/approval-learn.test.js
// 진짜 코드: js/52(양식 카탈로그)·js/47(기안 작성 — _resolveOne·apvComposeFrom)·js/104(학습) 그대로 읽는다.
// 가짜는 경계 둘뿐: fetch(/gw/approval/doclist·read) · DOM(미리보기 그리기). 프로젝트·문서는 **합성**(사내 문서를 저장소에 넣지 않는다).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗', m); } };

global.window = global;
global.localStorage = { _: {}, getItem(k) { return this._[k] || null; }, setItem(k, v) { this._[k] = v; } };
const fake = () => new Proxy(function () {}, { get: (t, k) => k === 'style' ? {} : k === Symbol.toPrimitive ? () => '' : fake(), set: () => true, apply: () => fake() });
global.document = { readyState: 'loading', addEventListener() {}, getElementById() { return fake(); }, querySelector() { return { checked: true }; }, querySelectorAll() { return []; }, createElement() { return fake(); }, body: fake() };
window.addEventListener = () => {}; window.showToast = () => {};
window._storageMode = () => 'drive';
window.currentUserName = '홍길동';
window.mcActiveUnit = 'AAA';
window.projectMeta = { 고객사: 'ACME>ZETA27', 프로젝트명: 'ACME>ZETA27>MAIN', 프로젝트코드: 'G9901XX', KTKPN: '700001', KTK모델명: 'KTZ270X01', 인치: '27', 팀: '개발9팀', 프로젝트담당자: '홍길동', 기구담당자: '임꺽정', HW담당자: '전우치,김선달', 메일키워드: 'ZETA27, ZETA' };
window.tabData = {
    briefSpec: [{ sub: 'AD Board', modelA: 'NEWBOARD-2' }, { sub: 'Number of Pixel', modelA: '2560 X 1440' }, { sub: 'Converter', modelA: 'CONV-77' }],
    projectModels: [{ unitId: 'AAA', KTKPN: '700001' }, { unitId: 'BBB', KTKPN: '700002' }, { unitId: 'CCC', KTKPN: '700003' }],
    summary: {}
};
// 합성 결재 문서 — 같은 양식 두 건(값이 바뀐 칸·날짜·체크 칸·조합 칸 섞음)
const DOCS = [
    { id: 1, docNum: 'TST-0002', formName: '시험 의뢰서', title: 'ZETA27 시험 의뢰서 2차', draftedAt: '2026-11-20T10:00:00+09:00' },
    { id: 2, docNum: 'TST-0001', formName: '시험 의뢰서', title: 'ZETA27 시험 의뢰서', draftedAt: '2026-10-02T10:00:00+09:00' },
    { id: 3, docNum: 'TST-0003', formName: '기안서', title: '[표준원가] ZETA27', draftedAt: '2026-10-01T10:00:00+09:00' }
];
const READ = {
    'TST-0002': { fields: { '작 성 자': '홍길동', 'Buyer': 'ACME', '모델': '700001_KTZ270X01', '의뢰자': '홍길동(PM), 임꺽정(ME)', '제품 Code': '700001 / 700002 / 700003',
                            'AD Board': 'OLDBOARD-1', '해상도*': 'QHD', '요청일': '2026-11-20(금)', '시험 기간': '2026-11-25(화) ~ 2026-12-05(금)', '전원': '□ AC ■ DC', '시료수': '3 sets', '출향지': 'USA', '패널사이즈': '27"', '1': '개발9팀' } },
    'TST-0001': { fields: { '작 성 자': '홍길동', 'Buyer': 'ACME', '모델': '700001_KTZ270X01', '의뢰자': '홍길동(PM), 임꺽정(ME)', '제품 Code': '700001 / 700002 / 700003',
                            'AD Board': 'OLDBOARD-0', '해상도*': 'QHD', '요청일': '2026-10-02(금)', '시험 기간': '2026-10-05(월) ~ 2026-10-09(금)', '전원': '■ AC □ DC', '시료수': '5 sets', '출향지': 'USA', '패널사이즈': '27"' } },
    'TST-0003': { fields: { '작 성 자': '홍길동' } }
};
const calls = [];
global.fetch = async (u) => { calls.push(u); return { json: async () => {
    if (/doclist/.test(u)) return { ok: true, docs: DOCS };
    const m = u.match(/docNum=([^&]+)/); const r = m && READ[decodeURIComponent(m[1])];
    return r ? Object.assign({ ok: true, subject: 'x', meta: { formName: '시험 의뢰서', title: 'ZETA27 시험 의뢰서 2차' } }, r) : { ok: false };
} }; };
for (const f of ['52-approval-doctypes.js', '47-approval-compose.js', '104-approval-learn.js']) eval(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'));
window._qaKwSeqHit = (q, k) => q.replace(/\s/g, '').includes(k.replace(/\s/g, ''));

(async () => {
    console.log('① 학습 현황');
    const st = await window.apvLearnStatus();
    ok(st.ok && st.total === 3, '문서 3건');
    ok(st.rows.some(r => r.key === '기안서[표준원가]'), "봉투 '기안서' 는 제목 접두어로 열쇠");
    const reads0 = calls.filter(u => /approval\/read/.test(u)).length;
    ok(reads0 === 0, '현황은 문서를 읽지 않는다(목록만)');

    console.log('② 학습 제안');
    const r = await window.apvLearnForm('시험 의뢰서');
    ok(r.ok && r.docs.length === 2, '지난 문서 2건 읽음');
    const it = l => (r.items.find(x => x.label === l) || {}).d || {};
    ok(!r.items.some(x => /작성자/.test(x.label.replace(/\s/g, ''))), '시스템 칸(작성자)은 안 배운다');
    ok(it('Buyer').rule && it('Buyer').rule.tpl === '{meta:고객사#0}', 'Buyer = 고객사 첫 조각');
    ok(it('모델').rule && it('모델').rule.tpl === '{meta:KTKPN}_{meta:KTK모델명}', '조합 칸 → 틀');
    ok(it('의뢰자').rule && it('의뢰자').rule.tpl === '{meta:프로젝트담당자}(PM), {meta:기구담당자}(ME)', '사람 조합 칸 → 틀');
    ok(it('제품 Code').rule && /^\{models:KTKPN\| \/ \|asc\}$/.test(it('제품 Code').rule.tpl), '모델 목록 칸 → 모든 모델 나열(작은 값부터)');
    ok(it('AD Board').rule && it('AD Board').rule.tpl === '{spec:AD Board}', '값이 바뀌어도 칸 이름이 같으면 고객 사양 칸');
    ok(it('해상도*').rule && it('해상도*').rule.tpl === '{spec:Number of Pixel}', '별칭(해상도 → Number of Pixel)');
    ok(it('요청일').rule && it('요청일').rule.from === 'today', '작성일과 같은 날짜 → 오늘');
    ok(it('시험 기간').rule && it('시험 기간').rule.from === 'blank', '요청마다 다른 날짜 → 비움');
    ok(it('전원').kind === 'keep', '체크 칸 → 원본 유지');
    ok(it('시료수').rule && it('시료수').rule.from === 'blank', '문서마다 다른 값 → 비움');
    ok(it('출향지').kind === 'keep', '문서마다 같은 값 → 원본 유지');
    ok(!r.items.some(x => x.label === '1'), '숫자만 있는 칸 이름(리더가 잘못 읽은 자리)은 안 배운다');
    ok(it('패널사이즈').rule && it('패널사이즈').rule.tpl === '{meta:인치}"', '짧은 숫자는 그 칸이 거의 그 값일 때만');

    console.log('③ 저장(사람 승인) → 기안 미리보기');
    window._apvLearnCur = r;
    await window._apvLearnSave();
    const stored = JSON.parse(localStorage.getItem(window.APV_LEARN.lsKey));
    ok(stored && stored.forms['시험 의뢰서'] && Object.keys(stored.forms['시험 의뢰서'].fields).length >= 8, '팀 파일(여기선 localStorage)에 규칙 저장');
    ok((window._apvDocTypeHit('시험 의뢰서 기안 작성해줘') || {}).form === '시험 의뢰서', '배운 양식이 카탈로그에 올라 말로 집힌다');
    window.apvComposeFrom('TST-0002', {});
    await new Promise(z => setTimeout(z, 200));
    const rows = (window._apvPending || {}).rows || [];
    const row = l => rows.find(x => x.label === l) || {};
    ok(row('모델').value === '700001_KTZ270X01' && row('모델').kind === 'app', '모델 칸 = 앱 값으로');
    ok(row('AD Board').value === 'NEWBOARD-2', 'AD Board = 지금 고객 사양(지난 문서 값 아님)');
    ok(row('제품 Code').value === '700001 / 700002 / 700003', '제품 Code = 모델 셋');
    ok(row('시험 기간').value === '' && row('시험 기간').kind === 'blank', '시험 기간 비움');
    ok(/^\d{4}-\d{2}-\d{2}\(.\)$/.test(row('요청일').value), '요청일 = 오늘 날짜');
    ok(row('전원').kind === 'source', '체크 칸은 원본 그대로');

    console.log('④ 손 규칙은 덮어쓰지 않는다 · 앱 값이 없으면 반쪽 값을 내지 않는다');
    window.APPROVAL_FIELD_SOURCES['시험 의뢰서']['Buyer'] = { from: 'meta', key: '고객사' };
    window._apvLearnLoad && await window._apvLearnLoad();
    ok(!window.APPROVAL_FIELD_SOURCES['시험 의뢰서']['Buyer']._learned, '손으로 적은 Buyer 규칙 유지');
    const saved = window.projectMeta.기구담당자; delete window.projectMeta.기구담당자;
    const t = window._apvResolveTpl({ from: 'tpl', tpl: '{meta:프로젝트담당자}(PM), {meta:기구담당자}(ME)' }, 'x');
    ok(t.kind === 'miss' && t.value === '', '하나라도 없으면 비우고 이유를 말한다');
    window.projectMeta.기구담당자 = saved;

    console.log('⑤ 칸 없는 양식');
    const e = await window.apvLearnForm('기안서[표준원가]');
    ok(!e.ok && e.empty, '칸 없는 자유 서식은 배울 칸 없음으로');
    ok(!calls.some(u => /approval\/(copy|draft)/.test(u)), '그룹웨어에 쓰는 호출 0건');

    console.log(`\n${pass}/${pass + fail} 통과`);
    process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
