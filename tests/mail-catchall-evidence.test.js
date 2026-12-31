/* ============================================================================
   🗂 잡무 프로젝트(MAIL_ROUTING_CATCHALL)로 간 자동 배치는 근거가 아니다 — 하네스 (2026-11-25)

       node tests/mail-catchall-evidence.test.js

   실사고: UL 'Draft 성적서 전달 건'(NIMBUSA32 건)이 옛 규칙('kortek' 낱말)으로 KORTEK_개발업무에 자동 배치됐고,
   같은 발신자의 다음 메일 'UL Draft report 확인 요청의 건' 이 그 기록을 근거로 삼을 수 있었다.
   검사 대상은 진짜 js/61 · js/74. 가짜는 경계(localStorage·nasAppFile·타이머)뿐.
   ============================================================================ */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const store = {};
const ctx = {};
ctx.window = ctx;
ctx.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
ctx.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, createElement: () => ({ style: {} }), body: { appendChild() {} } };
ctx.addEventListener = () => {}; ctx.setInterval = () => 0; ctx.setTimeout = () => 0; ctx.clearTimeout = () => {}; ctx.clearInterval = () => {};
ctx.fetch = async () => ({ ok: false }); ctx.console = { log() {}, info() {}, warn() {}, error() {} };
ctx.nasAppFile = { get: async () => null, put: async () => ({ ok: true }) };
ctx._t = (ko) => ko;
ctx._mailEvidenceNoAutoSweep = true;
ctx._appUserKey = 'tester';   // 없으면 js/74 record() 가 아무것도 안 적는다(첫 실행에서 [4] 첫 항목이 그 덕에 거짓 통과했다)
ctx._msParseSenderEmail = (s) => { const m = String(s || '').match(/[\w.+-]+@[\w.-]+\.\w+/); return m ? m[0].toLowerCase() : ''; };
vm.createContext(ctx);
for (const f of ['52-approval-doctypes.js', '61-mail-evidence.js', '74-mail-routing.js', '75-approval-intake.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx, { filename: f });

let pass = 0, fail = 0;
function ok(n, c, d) { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (d !== undefined ? '  — ' + JSON.stringify(d).slice(0, 300) : '')); } }

const ST = { drive_file_id: 'ST', file_name: 'ZED_NIMBUSA32_32.0.json', model: 'NIMBUSA32', customer: 'ZED>NIMBUSA32', keywords: ['NIMBUSA32', 'E900000'] };
const CA = { drive_file_id: 'CA', file_name: 'KORTEK_개발업무.json', model: '개발업무', customer: 'KORTEK>개발업무', keywords: ['개발업무', 'agile'] };
const OB = { drive_file_id: 'OB', file_name: 'ZED_BASALTON27.json', model: 'BASALTON', customer: 'ZED>BASALTON', keywords: ['BASALTON'] };
const C = [ST, CA, OB];
const UL = '"Kim, Jamie" <Jamie.Kim@ul.com>';

console.log('\n[1] 판정 함수 — 후보 목록 · 파일 이름 둘 다로 잡무를 알아본다');
ok('후보 id 로', ctx._mailRouteIsCatchAllRecord('CA', '', C) === true);
ok('후보에 없어도 파일 이름으로', ctx._mailRouteIsCatchAllRecord('zz', 'KORTEK_개발업무.json', []) === true);
ok('보통 프로젝트는 아니다', ctx._mailRouteIsCatchAllRecord('ST', 'ZED_NIMBUSA32_32.0.json', C) === false);

console.log('\n[2] js/61 발신자 근거 — 잡무로 간 기록은 세지 않는다');
const P = ctx.MAIL_EVIDENCE_POLICY;
for (let i = 0; i < Math.max(3, P.senderMin || 3); i++) ctx.mailEvidenceRecord('CA', CA.file_name, { subject: 'UL 건 ' + i, sender: UL, fileName: 'ca' + i }, 'auto');
let ev = ctx.mailEvidenceFor({ subject: 'UL Draft report 확인 요청의 건', sender: UL, body: '' }, C);
ok('잡무 후보의 발신자 근거 0', ev.per[1].sender === 0 && !ev.per[1].senderStrong, ev.per[1]);
ok('발신자 기록 총수에서도 빠진다', ev.per[0].senderTotal === 0, ev.per[0]);
ok('강한 근거가 하나도 없다', ev.strongIdx.length === 0, ev.strongIdx);
for (let i = 0; i < Math.max(3, P.senderMin || 3); i++) ctx.mailEvidenceRecord('ST', ST.file_name, { subject: 'UL 성적서 ' + i, sender: UL, fileName: 'st' + i }, 'auto');
ev = ctx.mailEvidenceFor({ subject: 'UL Draft report 확인 요청의 건', sender: UL, body: '' }, C);
ok('보통 프로젝트로 간 기록은 그대로 센다(NIMBUSA32 강함)', ev.per[0].senderStrong === true && ev.per[0].senderShare === 1, ev.per[0]);

console.log('\n[3] js/61 스레드 근거 — 잡무 자동 배치는 빼고, 사람이 넣은 것은 센다');
ctx.mailEvidenceRecord('CA', CA.file_name, { subject: 'EMC 3m chamber 사용 협조', sender: 'a@kortek.co.kr', fileName: 't1' }, 'auto');
ev = ctx.mailEvidenceFor({ subject: 'RE: EMC 3m chamber 사용 협조', sender: 'b@kortek.co.kr', body: '' }, C);
ok('자동 배치 스레드는 근거 아님', ev.per[1].thread === 0, ev.per[1]);
ctx.mailEvidenceRecord('CA', CA.file_name, { subject: 'EMC 3m chamber 사용 협조', sender: 'a@kortek.co.kr', fileName: 't2' }, 'human');
ev = ctx.mailEvidenceFor({ subject: 'RE: EMC 3m chamber 사용 협조', sender: 'b@kortek.co.kr', body: '' }, C);
ok('사람이 넣은 스레드는 근거', ev.per[1].thread === 1, ev.per[1]);

console.log('\n[4] js/74 스레드 규칙(threadTarget) — 팀 공용 기록');
const S1 = 'Draft 성적서 전달 건 32반제품 모니터';
ctx._mailRoutePlaced('CA', CA.file_name, { _routing: { basis: 'family', decision: 'auto' } }, { subject: S1, sender: UL, key: 'k1' }, 'auto');
let j = ctx.mailRouteJudge({ subject: 'RE: ' + S1, sender: UL, body: '', refs: [] }, C, null);
ok('잡무 자동 배치는 스레드로 따라가지 않는다', !(j.basis === 'thread' && j.target && j.target.drive_file_id === 'CA'), j);
const S2 = '시험 장비 예약 협조 요청 건입니다';
ctx._mailRoutePlaced('CA', CA.file_name, { _routing: { basis: 'family', decision: 'auto' } }, { subject: S2, sender: UL, key: 'k2' }, 'human');
j = ctx.mailRouteJudge({ subject: 'RE: ' + S2, sender: UL, body: '', refs: [] }, C, null);
ok('사람이 잡무에 넣은 스레드는 따라간다', j.basis === 'thread' && j.target && j.target.drive_file_id === 'CA', j);
const S3 = '패널 승인원 회신 요청드립니다';
ctx._mailRoutePlaced('OB', OB.file_name, { _routing: { basis: 'identifier', decision: 'auto' } }, { subject: S3, sender: UL, key: 'k3' }, 'auto');
j = ctx.mailRouteJudge({ subject: 'RE: ' + S3, sender: UL, body: '', refs: [] }, C, null);
ok('보통 프로젝트 자동 배치 스레드는 그대로', j.basis === 'thread' && j.target && j.target.drive_file_id === 'OB', j);

console.log('\n[5] 범용어 — 형태 이름(btn)·문서 종류(환경 대응)는 단서가 아니다 (2026-11-25 실측)');
const UN = { drive_file_id: 'UN', file_name: 'ORDELSA_BTN_14.0.json', model: 'BTN', customer: 'ORDELSA>BTN', keywords: ['ORDELSA'] };
const CI = { drive_file_id: 'CI', file_name: 'ZED_Nimbrel iDeck_18.5.json', model: 'Nimbrel 18.5', customer: 'ZED>Nimbrel iDeck', keywords: ['Nimbrel 18.5', '환경 대응', 'ROHS'] };
const CU = { drive_file_id: 'CU', file_name: 'ZED_Nimbrel_Upright Profile_49.0.json', model: 'Nimbrel Upright 49', customer: 'ZED>Nimbrel_Upright Profile', keywords: ['Nimbrel Upright 49', 'ANEMONE-8V'] };   // 실제 색인처럼 Nimbrel 이 둘이어야 'nimbrel' 이 고유어가 안 된다
const C5 = [ST, UN, CI, CU];
j = ctx.mailRouteJudge({ subject: 'RE: Zed Wonder Sustainability Data Request', sender: 'naraeo@kortek.co.kr', body: 'Dual MVD, TOPPER, BTN 3종 재활용률 BOM 정리', refs: [] }, C5, null);
ok('본문의 BTN 으로 ORDELSA>BTN 에 안 간다', !(j.target && j.target.drive_file_id === 'UN'), j);
j = ctx.mailRouteJudge({ subject: "[환경 대응 의뢰서] Nimbrel Dual Main Top Cover Assy'", sender: 'x@kortek.co.kr', body: '', refs: [] }, C5, null);
ok('"환경 대응" 하나로 Nimbrel iDeck 에 안 간다', !(j.target && j.target.drive_file_id === 'CI'), j);
j = ctx.mailRouteJudge({ subject: '[환경 대응 의뢰서] ZED _Nimbrel 18.5" iDeck', sender: 'x@kortek.co.kr', body: '', refs: [] }, C5, null);
ok('모델(Nimbrel 18.5)이 적힌 건 그대로 간다', !!(j.target && j.target.drive_file_id === 'CI'), j);

console.log('\n[6] 보관함 대기 재점검 (2026-11-25 2차 실측) — 부품 코드·형태 낱말·크기');
const KG = { drive_file_id: 'KG', file_name: 'KORVAL_KVP-4_55.0.json', model: 'KVP-4', customer: 'KORVAL>KVP-4', inch: '55', keywords: ['KVP-4', 'C Curved', 'Narrow'] };
const SG = { drive_file_id: 'SG', file_name: 'ZED(SG)_VKBT_27.0.json', model: 'VKBTX27', customer: 'ZED(SG)>VKBT', inch: '27', keywords: ['VKBTX27'] };
const O2 = { drive_file_id: 'O2', file_name: 'ZED_BASALTON27_DB_27.0.json', model: 'BASALTON27_DB', customer: 'ZED>BASALTON 27', inch: '27', keywords: ['BASALTON27_DB', '309601', '309033'] };
const C6 = [KG, SG, O2, ST];
j = ctx.mailRouteJudge({ subject: '[연구개발과제 발의서] KORVAL>75" C Curved(3000R) EC', sender: 'x@kortek.co.kr', body: '', refs: [] }, C6, null);
ok('75" 결재가 KORVAL 한 단어로 55" KVP-4 에 안 간다(크기 가드)', !(j.target && j.target.drive_file_id === 'KG') && j.basis === 'size_mismatch', j);
j = ctx.mailRouteJudge({ subject: 'C Curved 패널 곡률 문의', sender: 'x@kortek.co.kr', body: '', refs: [] }, C6, null);
ok('"C Curved" 는 식별자가 아니다', !(j.basis && /identifier/.test(j.basis)), j);
j = ctx.mailRouteJudge({ subject: 'UK 견적 의뢰', sender: 'x@zed.com', body: 'VKBTX27 사양 — 보드 309601 / 309033 재사용 검토', refs: [] }, C6, null);
ok('반제품 코드(30xxxx)는 강한 단서가 아니다 — 모델명(VKBTX27)이 이긴다', !!(j.target && j.target.drive_file_id === 'SG'), j);
j = ctx.mailRouteJudge({ subject: 'KORVAL 55" KVP-4 샘플', sender: 'x@kortek.co.kr', body: '', refs: [] }, C6, null);
ok('크기가 맞으면 그대로 간다', !!(j.target && j.target.drive_file_id === 'KG'), j);

console.log('\n[7] 결재 양식 이름은 식별자가 아니다 · 형제 모두 배치도 크기로 막는다 (2026-11-25 3차)');
const KN = { drive_file_id: 'KN', file_name: 'KORVAL_C Curved (3000R)_75.0.json', model: 'C Curved (3000R)', customer: 'KORVAL>C Curved(3000R) EC', inch: '75', keywords: ['C Curved (3000R)', '연구개발과제 발의서', '507635'] };
const A1 = { drive_file_id: 'A1', file_name: 'ORVENTA_FLAT_55.0.json', model: 'ORVENTA 55FLAT', customer: 'ORVENTA>55FLAT', inch: '55', keywords: ['55FLAT'] };
const A2 = { drive_file_id: 'A2', file_name: 'ORVENTA_C-R2100_55.0.json', model: 'ORVENTA 55C-R2100', customer: 'ORVENTA>55C-R2100', inch: '55', keywords: ['55C-R2100'] };
const C7 = [KN, KG, ST, A1, A2];
j = ctx.mailRouteJudge({ subject: '연구개발과제 발의서 양식 변경 안내', sender: 'x@kortek.co.kr', body: '', refs: [] }, C7, null);
ok('양식 이름 "연구개발과제 발의서" 로 그 프로젝트에 안 간다', !(j.target && j.target.drive_file_id === 'KN'), j);
j = ctx.mailRouteJudge({ subject: '[연구개발과제 발의서] KORVAL>75" C Curved(3000R) EC', sender: 'x@kortek.co.kr', body: '', refs: [] }, C7, null);
ok('제 결재는 그대로 간다(관리번호·모델)', !!(j.target && j.target.drive_file_id === 'KN'), j);
j = ctx.mailRouteJudge({ subject: '[연구개발과제 발의서] ORVENTA 43" 신규', sender: 'x@kortek.co.kr', body: '', refs: [] }, C7, null);
ok('43" 결재가 55" 형제 모두에 안 간다', !(j.decision === 'auto' && j.target && /^A/.test(j.target.drive_file_id)), j);

console.log('\n[8] 모델명 조각 button·deck, PN 꼬리 ALT3 는 단서가 아니다 (2026-11-25 실측 — 광고 메일 7건)');
const UH = { drive_file_id: 'UH', file_name: 'ORDELSA_BTN_14.0.json', model: 'BTN 14', customer: 'ORDELSA>BTN', inch: '14', keywords: ['BTN 14', 'Ordelsa Marlow 14inch Button Deck', '507504'] };
const SB = { drive_file_id: 'SB', file_name: 'ZED_VKBT_27.0.json', model: 'VKBTQ', customer: 'ZED>VKBTQ', inch: '27', keywords: ['VKBTQ', '1970864-ALT3'] };
j = ctx.mailRouteJudge({ subject: '[신간리포트] 2026 이차전지 시장전망', sender: 'news@forum.kr', body: '지금 신청하기 button 을 눌러 주세요', refs: [] }, [UH, ST, KG], null);
ok('광고 메일 본문의 button 으로 ORDELSA 에 안 간다', !(j.target && j.target.drive_file_id === 'UH'), j);
j = ctx.mailRouteJudge({ subject: 'Ordelsa Marlow 14 sample 일정', sender: 'x@ordelsa.com', body: '', refs: [] }, [UH, ST, KG], null);
ok('Marlow 메일은 그대로 ORDELSA', !!(j.target && j.target.drive_file_id === 'UH'), j);
j = ctx.mailRouteJudge({ subject: 'Drawing Review #1904319-VAR2_ALT3 panel', sender: 'x@zed.com', body: '', refs: [] }, [SB, ST, KG], null);
ok('PN 꼬리 ALT3 로 VKBT 에 안 간다', !(j.target && j.target.drive_file_id === 'SB'), j);

console.log('\n[9] 표면처리·부품 업체 낱말 · 고객사 가드 · 공통 건의 관리번호 (2026-11-30 실측)');
const OB9 = { drive_file_id: 'OB9', file_name: 'ZED_BASALTON27_DB_27.0.json', model: 'BASALTON27_DB', customer: 'ZED>BASALTON27_DB', inch: '27', keywords: ['BASALTON AG/AR/AF', 'AGARAF', '507416'] };
const KB9 = { drive_file_id: 'KB9', file_name: 'KORVAL_BTN 19 12_R1.5.json', model: 'BTN 19" 1/2', customer: 'KORVAL>BTN 19" 1/2', inch: '19', keywords: ['TBX 19" 1/2', '507267', 'HiDeep Touch IC', '양산 제품 List'] };
const L79 = { drive_file_id: 'L79', file_name: 'ZED_L7 Harvest Gauge_31.5.json', model: 'L7 Harvest Gauge', customer: 'ZED>L7 Harvest Gauge', inch: '31.5', keywords: ['L7 Harvest Gauge', '507371'] };
const S9 = { drive_file_id: 'S9', file_name: 'ZED_NIMBUSA32_32.0.json', model: 'NIMBUSA32', customer: 'ZED>NIMBUSA32', inch: '32', keywords: ['NIMBUSA32'] };
const C9 = [OB9, KB9, L79, S9];
j = ctx.mailRouteJudge({ subject: 'ZED N27 UPR (#507146) Rev. F.1 FA 샘플 의뢰서', sender: 'x@kortek.co.kr', body: 'AG/AR/AF Glass 적용', refs: [] }, C9, null);
ok('AG/AR/AF 표면처리로 BASALTON27 에 안 간다', !(j.target && j.target.drive_file_id === 'OB9'), j);
j = ctx.mailRouteJudge({ subject: '[ZED N27 iDeck 19.4"]_Touch Controller 및 FW 변경', sender: 'x@kortek.co.kr', body: 'HiDeep Touch IC 적용', refs: [] }, C9, null);
ok('제목이 ZED 인데 부품 업체 이름으로 KORVAL 에 안 간다', !(j.target && j.target.drive_file_id === 'KB9'), j);
j = ctx.mailRouteJudge({ subject: '[TBX(KAP)_19" 1/2 BTN] 507267 Touch FW 변경', sender: 'x@kortek.co.kr', body: '', refs: [] }, C9, null);
ok('계열사 이름(TBX)을 키워드에 가진 KORVAL 프로젝트는 그대로 간다', !!(j.target && j.target.drive_file_id === 'KB9'), j);
j = ctx.mailRouteJudge({ subject: '[회의록] ZED>L7 Harvest Gauge>31.5MVD(507371)_BOM 정합성 점검회의', sender: 'x@kortek.co.kr', body: '', refs: [] }, C9, null);
ok('회의록이라도 제목의 관리번호가 가리키는 한 프로젝트로', !!(j.target && j.target.drive_file_id === 'L79') && !(j.extra && j.extra.length), j);

console.log('\n결과: ' + pass + '/' + (pass + fail) + ' 통과');
process.exit(fail ? 1 : 0);
