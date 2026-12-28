// 🌱 잘못 들어간 뿌리를 같은 제목이 따라가지 않는지(js/74 rootStale) — node tests/mail-thread-root.test.js. 진짜 js/74, 가짜는 NAS 경계 하나.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const month = (() => { const d = new Date(); return d.getFullYear() + '_' + ('0' + (d.getMonth() + 1)).slice(-2); })();
async function load(entries) {
    const st = {}, w = { console: { log() {}, warn() {}, info() {}, error() {} }, setTimeout: () => 0, setInterval: () => 0, addEventListener() {}, _t: k => k, _currentLang: 'ko', _appUserKey: 'me',
        localStorage: { getItem: k => k in st ? st[k] : null, setItem(k, v) { st[k] = String(v); }, removeItem(k) { delete st[k]; } }, document: { addEventListener() {}, getElementById: () => null } };
    w.window = w; w.nasAppFile = { list: async () => [{ name: month + '__me.json' }], get: async () => ({ entries }), put: async () => ({ ok: true }) };
    vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '74-mail-routing.js'), 'utf8'), w); await w._mailRoutesReload(); return w;
}
const P = (id, model, cust, kw) => ({ drive_file_id: id, file_name: id + '.json', model, customer: cust, keywords: kw || [] });
const C = [P('fA', '27 UHD Content Kit', 'ACME>27 UHD Content Kit', ['502901']), P('fB', 'WHISKEY', 'ZETA>WHISKEY', ['502902'])];
const S = 'EMI 간이챔버 예약 문의드립니다', at = new Date().toISOString(), subj = 'emi간이챔버예약문의드립니다';
const E = (fid, basis, reason, how, key) => ({ type: 'placed', key: key || 'k' + Math.random(), subj, s: S, fid, fname: fid + '.json', how: how || 'auto', routing: { basis, decision: 'auto', reason }, at });
(async () => {
    const go = async L => { const w = await load(L), j = w.mailRouteJudge({ subject: 'RE: ' + S, body: '확인 부탁드립니다', sender: '', refs: [] }, C, null); return j.decision === 'auto' ? j.target.drive_file_id + ' ' + j.basis : j.decision; };
    T(await go([E('fB', 'identifier', '식별자 일치: whiskey')]) === 'fB thread', '제대로 된 근거로 들어간 뿌리는 지금처럼 따라감');
    T(!/^fA/.test(await go([E('fA', 'identifier', '식별자 일치: content'), E('fA', 'thread', '같은 제목'), E('fA', 'thread', '같은 제목')])), '흔한 낱말로 잘못 들어간 뿌리와 그 뒤를 따라간 것은 안 따라감: ' + await go([E('fA', 'identifier', '식별자 일치: content'), E('fA', 'thread', '같은 제목')]));
    T(await go([E('fA', 'identifier', '식별자 일치: content'), E('fA', 'identifier', '', 'human')]) === 'fA thread', '사람이 거기 넣은 적이 있으면 따라감');
    T(await go([E('fA', 'identifier', '식별자 일치: content'), E('fB', 'identifier', '식별자 일치: whiskey')]) === 'fB thread', '제대로 된 뿌리가 다른 곳에 있으면 그쪽');
    T(await go([E('fB', 'thread', '같은 제목')]) === 'fB thread', '뿌리 기록이 없는 옛 줄기는 예전처럼');
    T(await go([E('fA', 'subject_identifier', '제목: 식별자 일치: 502901, content')]) === 'fA thread', '관리번호가 하나라도 맞으면 유효');
    T(!/^fB/.test(await go([E('fB', 'identifier', '식별자 일치: whiskey'), Object.assign(E('fA', 'identifier', '식별자 일치: 502901'), { subj: subj + '3팀회신' })])), '덧붙인 제목이 다른 프로젝트로 갔으면 여러 제품이 걸린 줄기 → 안 따라감');
    const w = await load([]), J = (s, b) => w.mailRouteJudge({ subject: s, body: b, sender: '', refs: [] }, C, null);
    T(J('사양 변경 요청', '502902 건입니다').decision === 'auto', '본문에 관리번호 하나면 배치');
    T(J('사양 변경 요청', '전 모델에 대한 변경 요청입니다. 502902').basis === 'broad', '전 모델 대상이면 사람에게');
    T(J('이슈 확인 요청', 'A 502902 │ GAAAA-1 │ x │\nGABBB-2 │ y │\nGACCC-3 │ z │').basis === 'broad', '여러 프로젝트 이슈 목록이면 사람에게');
    T(J('확인 요청', '502902 입니다.\n--- Original Message ---\n전 모델 대상').decision === 'auto', '인용된 옛 글의 전 모델은 안 봄');
    T(J('WHISKEY 사양 변경', '전 모델 적용').decision === 'auto', '제목이 제품을 가리키면 그대로');
    T(J('사양 변경 요청', '502902 완전 제품입니다').decision === 'auto', '낱말 속 글자는 안 걸림');
    { // 사람이 배치한 뒤 같은 이야기의 다음 메일: 같은 제목은 따라가고, 앞머리만 다르면?
        const w2 = await load([Object.assign(E('fB', 'identifier', '', 'human'), {})]), q = s => { const j = w2.mailRouteJudge({ subject: s, body: '', sender: '', refs: [] }, C, null); return j.decision === 'auto' ? j.target.drive_file_id : j.decision; };
        T(q('Re: ' + S) === 'fB', '사람이 배치하면 답장은 따라감'); console.log('   앞머리만 다르면 →', q('[일정 변경] ' + S), '/ 끝말이 붙으면 →', q(S + ' > 회신'));
    }
    console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
})();
