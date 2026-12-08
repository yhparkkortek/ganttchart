// ✏️ AI 가 지어낸 JQL 값(status != Done) 치환 — 진짜 js/40 `_qaRunTool` 경로, 가짜는 fetch 경계 하나.
// 실행: node tests/qa-jql-rewrite.test.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '40-qa-tool-router.js'), 'utf8');
let lastUrl = null;
const win = { _t: (k) => k, localStorage: { getItem: () => null, setItem() {} },
  fetch: async (u) => { lastUrl = String(u); return { status: 200, json: async () => ({ ok: true, issues: [] }) }; } };
win.window = win; win.document = { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] };
const ctx = vm.createContext(Object.assign(win, { console, setTimeout, clearTimeout, URLSearchParams, encodeURIComponent, decodeURIComponent }));
vm.runInContext(src, ctx, { filename: 'js/40' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m); };
(async () => {
  const cases = [
    ['assignee = currentUser() AND status != Done', 'assignee = currentUser() AND resolution is EMPTY', true],
    ['project = GABKJ AND status != "Done" ORDER BY updated DESC', 'project = GABKJ AND resolution is EMPTY ORDER BY updated DESC', true],
    ['status not in (Done)', 'resolution is EMPTY', true],
    ['status = Done', 'resolution is not EMPTY', true],
    ['status not in (Done, Closed)', 'status not in (Done, Closed)', false],   // 여러 값은 건드리지 않는다(깨뜨리지 않기)
    ['status = "In Progress"', 'status = "In Progress"', false],
    ['text ~ "Done 처리"', 'text ~ "Done 처리"', false]
  ];
  for (const [inp, want, changed] of cases) {
    lastUrl = null;
    const r = await win._qaRunTool('jira_search', { jql: inp });
    const sent = lastUrl ? new URL(lastUrl, 'http://x').searchParams.get('jql') : null;
    ok(r.ok && sent === want, inp + ' → ' + sent);
    ok(!!(r.notes || []).some(n => /Done/.test(n)) === changed, '  notes 에 치환 사실 ' + (changed ? '있음' : '없음'));
  }
  // 🚧 [2026-12-09] priority 이름 → 번호(이 JIRA 는 이름으로 쓰면 400)
  const pcases = [
    ['project = GABKD AND priority in (Blocker, Critical) AND resolution is EMPTY', 'project = GABKD AND priority in (1, 2) AND resolution is EMPTY', true],
    ['priority = "Blocker"', 'priority = 1', true],
    ['priority not in (Critical)', 'priority not in (2)', true],
    ['priority in (1, 2)', 'priority in (1, 2)', false],
    ['text ~ "Blocker" AND priority = 3', 'text ~ "Blocker" AND priority = 3', false]
  ];
  for (const [inp, want, changed] of pcases) {
    lastUrl = null;
    const r = await win._qaRunTool('jira_search', { jql: inp });
    const sent = lastUrl ? new URL(lastUrl, 'http://x').searchParams.get('jql') : null;
    ok(r.ok && sent === want, inp + ' → ' + sent);
    ok(!!(r.notes || []).some(n => /priority/.test(n)) === changed, '  notes 에 priority 치환 ' + (changed ? '있음' : '없음'));
  }
  // jql 없이 부르면 백엔드에 안 가고 바로 '필수 인자 누락'
  lastUrl = null;
  const rn = await win._qaRunTool('jira_search', { maxResults: 20 });
  ok(!rn.ok && /필수 인자 누락: jql/.test(rn.message) && lastUrl === null, 'jql 없음 → 요청 0건·필수 인자 누락');
  console.log(`\n${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})();
