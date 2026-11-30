// 🩹 자리 바로잡기(js/75 approvalRepairOpenProject)가 멱등인가 — 2026-11-30 실측 STELLAR32:
//    열 때마다 "3건 옮김" + 프로젝트 4.5MB 저장. 판정(결재 행을 뺀 표)과 다시 넣을 자리(결재 행이 든 표)가
//    서로 다른 단계를 골라 같은 자리에 도로 넣고도 '옮김' 으로 셌다.
//    진짜 js/75·14b·04d·04i 함수를 돌린다(가짜는 휴일 없음·화면 없음). 실제 프로젝트 파일이 필요하다(저장소에 안 넣는다):
//    TZ=Asia/Seoul node tests/approval-repair-idempotent.test.js <프로젝트.json>
const fs = require('fs'), vm = require('vm'), path = require('path');
const R = path.join(__dirname, '..', 'js') + '/';
const file = process.argv[2];
if (!file) { console.log('사용법: node tests/approval-repair-idempotent.test.js <프로젝트.json>'); process.exit(2); }
function grab(src, start) {
    const i = src.indexOf(start); if (i < 0) throw new Error('못 찾음: ' + start);
    let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } }
}
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const gd = d.globalData.map(o => { const a = o.data.slice(); for (const k in o) if (k !== 'data') a[k] = o[k]; return a; });
const ls = new Map();
const w = { console: { log() {}, info() {}, warn() {} }, localStorage: { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, v), removeItem: k => ls.delete(k) },
    document: { getElementById: () => null, addEventListener() {} }, setTimeout: () => 0, setInterval: () => 0, addEventListener() {}, _t: a => a, _currentLang: 'ko',
    globalData: gd, colIdx: d.colIdx, projectMeta: d.projectMeta, currentDriveFileId: 'test', isHoliday: () => false };
w.window = w; const c = vm.createContext(w);
const s04d = fs.readFileSync(R + '04d-core-app-gantt-core.js', 'utf8'), s04i = fs.readFileSync(R + '04i-core-app-upload-utils-4.js', 'utf8'), s14b = fs.readFileSync(R + '14b-ai-mail-analysis-2.js', 'utf8');
['function addWorkingDays(', 'function countWorkingDays('].forEach(n => vm.runInContext(grab(s04d, n), c));
['function parseDateValue(', 'function getDurationDays('].forEach(n => vm.runInContext(grab(s04i, n), c));
vm.runInContext(grab(s14b, 'function _msMailFullTs('), c);
['window.computeCalcDatesForRows', 'window.buildL0SectionInfo', 'window.pickL0SectionByDate', 'window.computeL0InsertPos'].forEach(n => vm.runInContext(grab(s14b, n + ' = function'), c));
try { vm.runInContext(fs.readFileSync(R + '75-approval-intake.js', 'utf8'), c); } catch (e) { /* 화면 묶기 등은 무시 */ }
let ok = 0, bad = 0; const t = (n, v) => { if (v) ok++; else { bad++; console.log('✗', n); } };
(async () => {
    const opts = { noSave: true, silent: true, force: true };
    const o1 = await w.approvalRepairOpenProject(opts);
    const snap = w.globalData.slice();
    const o2 = await w.approvalRepairOpenProject(opts);
    t('두 번째 실행은 아무것도 안 옮김(첫 번째 moved=' + o1.moved + ', 두 번째 moved=' + o2.moved + ')', !o2.moved);
    t('두 번째 실행 뒤 순서 그대로', snap.length === w.globalData.length && snap.every((x, i) => x === w.globalData[i]));
    t('두 번째 실행은 저장 표시 없음', o2.saved === undefined);
    // 진짜로 엉뚱한 자리(첫 단계 머리 다음)에 둔 결재 행은 여전히 옮긴다
    const g = w.globalData, ci = w.colIdx;
    const apvAt = g.findIndex((r, i) => i > 1 && r && r._level !== 0 && r._mailRaw && r._mailRaw.approval && r[ci.start] && String(r[ci.start]) > '2026-06');
    if (apvAt > 0) {
        const r = g.splice(apvAt, 1)[0]; const first = g.findIndex((x, i) => i > 0 && x._level === 0); g.splice(first + 1, 0, r);
        const o3 = await w.approvalRepairOpenProject(opts);
        t('엉뚱한 단계에 둔 결재 행은 옮김', o3.moved >= 1 && w.globalData.indexOf(r) !== first + 1);
        const o4 = await w.approvalRepairOpenProject(opts);
        t('옮긴 뒤 다시 돌리면 0', !o4.moved);
    } else console.log('(결재 행이 없어 옮김 검사는 건너뜀)');
    console.log((bad ? '실패 ' : '통과 ') + ok + '/' + (ok + bad));
    process.exit(bad ? 1 : 0);
})();
