// 🧹 메일 검토 큐 줄이기(js/15b _msSlimQueue) — 진짜 소스에서 그 함수만 잘라 돌린다.
//    2026-11-30 실측: 처리 끝난 메일이 registered 없이 project 표시만 달려 본문 8,000자를 통째로 들고
//    큐가 1,193KB(브라우저 저장소 94%, 분홍 토스트)였다.  node tests/mail-queue-slim.test.js
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../js/15b-mail-server-tab-1.js', 'utf8');
const a = src.indexOf('window.MS_QUEUE_SLIM_POLICY');
const b = src.indexOf('window._msSaveQueueToStorage');
const window = {};
new Function('window', src.slice(a, b))(window);
let ok = 0, bad = 0;
const t = (name, c) => { if (c) ok++; else { bad++; console.log('✗', name); } };
const body = 'x'.repeat(8000);
const mk = (i, extra) => Object.assign({ fileName: 'm' + i, subject: 's' + i, body: body, task: { 업무명: 't' } }, extra);
// 실측 모양: 300건 중 대부분 project 표시만, 몇 건 registered, 몇 건 분석 실패(대기 — 본문 보존)
const list = [];
for (let i = 0; i < 300; i++) list.push(i % 50 === 0 ? mk(i, { task: null }) : i % 7 === 0 ? mk(i, { registered: true }) : mk(i, { project: 'P' }));
const before = JSON.stringify(list).length;
const r = window._msSlimQueue(list);
t('예산 안(500KB)', r.json.length <= 500 * 1024);
t('300건 그대로 남음(중복 수신 막기용 열쇠)', r.list.length === 300);
t('project 표시만 달린 건도 본문 줄임', r.list[1].body.length < 400);
t('registered 건 본문 줄임', r.list[7].body.length < 400);
t('분석 실패(대기) 건 본문 보존', r.list[0].body.length === 8000);
t('원래 배열은 안 건드림', list[1].body.length === 8000);
t('fileName 유지', r.list.every((x, i) => x.fileName === 'm' + i));
// 예산을 넘으면 처리 끝난 것부터 빼고 대기 건은 남긴다
const many = [];
for (let i = 0; i < 300; i++) many.push(i < 60 ? mk(i, { task: null }) : mk(i, { project: 'P' }));
const r2 = window._msSlimQueue(many);
t('예산 초과 시에도 대기 건 60건 보존', r2.list.filter(x => !x.project).length === 60);
t('예산 초과 시 예산 안', r2.json.length <= 500 * 1024);
console.log('줄이기 전 ' + Math.round(before / 1024) + 'KB → ' + Math.round(r.json.length / 1024) + 'KB');
console.log((bad ? '실패 ' : '통과 ') + ok + '/' + (ok + bad));
process.exit(bad ? 1 : 0);
