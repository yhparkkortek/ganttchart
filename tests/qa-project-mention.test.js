// AI 문답 — 질문에 든 프로젝트 이름·인치로 색인 항목을 고르는지(js/99 _qaProjMentioned) (2026-12-10)
// 사용: node tests/qa-project-mention.test.js   — 가짜는 색인(_msLoadProjectIndex)·DOM 뿐, js/99 는 진짜. 색인 항목은 합성.
const fs = require('fs'), path = require('path');
global.window = global; window.currentLang = 'ko';
global.document = { getElementById: () => null, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, appendChild() {}, setAttribute() {} }), body: { appendChild() {} } };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
window.addEventListener = () => {};
window.sendGanttQaMessage = async () => {};
window._msLoadProjectIndex = async () => [
  { drive_file_id: 'S43', file_name: 'LNW_SHUFFLER_04.3.json', model: 'SHUFFLER', customer: 'LNW>SHUFFLER', inch: '4.3' },
  { drive_file_id: 'S30', file_name: 'LNW_SHUFFLER_03.0.json', model: 'SHUFFLER', customer: 'LNW>SHUFFLER', inch: '3' },
  { drive_file_id: 'ST', file_name: 'LNW_STELLAR32_32.0.json', model: 'STELLAR32', customer: 'LNW', inch: '32' },
  { drive_file_id: 'OB27', file_name: 'LNW_OBSIDIAN_27.0.json', model: 'OBSIDIAN', customer: 'LNW', inch: '27' },
  { drive_file_id: 'OB55', file_name: 'LnW_Obsidian_55.0.json', model: 'OBSIDIAN', customer: 'LNW', inch: '55' },
  { drive_file_id: 'X1', file_name: 'A.json' }, { drive_file_id: 'X2', file_name: 'B.json' }, { drive_file_id: 'X3', file_name: 'C.json' }
];
eval(fs.readFileSync(path.join(__dirname, '..', 'js/99-qa-gantt-dates.js'), 'utf8'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗', m); } };
(async () => {
  const ids = async q => { const r = await window._qaProjMentioned(q); return r ? r.entries.map(e => e.drive_file_id).sort().join(',') : ''; };
  ok(await ids('SHUFFLER 3.0 단가 얼마야') === 'S30', 'SHUFFLER 3.0 → 03.0 파일만');
  ok(await ids('SHUFFLER 4.3 양산 일정') === 'S43', 'SHUFFLER 4.3 → 04.3 파일만');
  ok(await ids('SHUFFLER 단가') === 'S30,S43', '숫자 없으면 둘 다');
  ok(await ids('OBSIDIAN 27 양산 수량') === 'OB27', 'OBSIDIAN 27 → 27 만');
  ok(await ids('OBSIDIAN 1월 양산 수량') === 'OB27,OB55', '1월 의 1 은 인치로 안 봄');
  ok(await ids('STELLAR 샘플 출하 수량 3건') === 'ST', 'STELLAR 는 그대로');
  ok(await ids('OBSIDIAN 27 이랑 STELLAR 비교') === 'OB27,ST', '숫자 좁히기는 낱말마다');
  const L = window._qaSrcLabel;
  ok(L('GAME 시제품_26년 (LNW향)', 'LNW_SHUFFLER_03.0.json') === 'GAME 시제품_26년 (LNW향) · LNW_SHUFFLER_03.0', '이름이 같은 두 파일 — 파일 이름 붙임');
  ok(L('LNW_STELLAR32_32.0', 'LNW_STELLAR32_32.0.json') === 'LNW_STELLAR32_32.0', '이미 들어 있으면 그대로');
  ok(L('', 'A.json') === 'A', '이름 없으면 파일');
  console.log(`${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
