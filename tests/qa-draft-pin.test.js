// 📌 초안의 줄 고정 — node tests/qa-draft-pin.test.js. 진짜 js/41, 간트는 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let bad = 0, n = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
(async () => {
    const mk = () => {
        const row = (lv, nm) => { const r = [nm, '진행']; r._level = lv; r['_origT' + lv] = nm; return r; }; let uid = 0;
        const w = { console, setTimeout, Date, Math, JSON, currentDriveFileId: 'A', projectMeta: { 프로젝트명: '화분' }, colIdx: { wbs: 0, status: 1 }, _newRowUid: () => 'u' + (++uid), localStorage: { getItem: () => null, setItem() {} }, _t: a => a, _qaValidateToolArgs: (t, a) => ({ ok: true, args: Object.assign({}, a), notes: [] }), document: { getElementById: () => null, addEventListener() {} }, addEventListener() {} };
        w.globalData = [['머리'], row(1, '흙 갈이'), row(2, '흙 고르기'), row(1, '물 주기'), row(1, '씨앗 심기')]; w.window = w; vm.createContext(w);
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '41-qa-write-tools.js'), 'utf8'), w); w.row = row; return w;
    };
    const names = w => w.globalData.slice(1).map(r => r[0]).join(), draft = (w, id, a) => w._qaMakeWriteDraft(id, a, { steps: [], question: '' });
    let w = mk(), d = draft(w, 'gantt_delete_row', { rows: '#G3' }); T(d.ok && d.pin, '지우기 초안이 줄을 적어 둔다' + (d.message || ''));
    w.globalData.splice(1, 0, w.row(1, '새 메일')); let r = await w._qaExecWriteDraft(d.nonce, ''); T(r.ok && names(w) === '새 메일,흙 갈이,흙 고르기,씨앗 심기', '줄이 밀려도 그 업무를 지운다: ' + names(w));
    w = mk(); d = draft(w, 'gantt_delete_row', { rows: '3' }); w.currentDriveFileId = 'B'; r = await w._qaExecWriteDraft(d.nonce, ''); T(!r.ok && /"화분" 프로젝트 것/.test(r.message) && w.globalData.length === 5, '프로젝트를 바꾸면 멈춘다');
    w = mk(); d = draft(w, 'gantt_delete_row', { rows: '3' }); w.globalData.splice(3, 1); r = await w._qaExecWriteDraft(d.nonce, ''); T(!r.ok && w.globalData.length === 4, '그 업무가 없어졌으면 멈춘다');
    w = mk(); d = draft(w, 'gantt_delete_row', { rows: '1' }); w.globalData.splice(2, 0, w.row(2, '새 하위')); r = await w._qaExecWriteDraft(d.nonce, ''); T(!r.ok && w.globalData.length === 6, '하위 업무가 늘었으면 지우지 않는다');
    w = mk(); d = draft(w, 'gantt_pin_alarm', { rows: '3', on: 'on' }); w.globalData = w.globalData.map(x => { const y = x.slice(); for (const k in x) if (k[0] === '_') y[k] = x[k]; return y; }); w.globalData.splice(1, 0, w.row(1, '새 메일')); r = await w._qaExecWriteDraft(d.nonce, ''); T(r.ok && w.globalData.filter(x => x._알림).map(x => x[0]).join() === '물 주기', '되돌리기로 줄이 새로 만들어져도 그 업무를 찾는다' + (r.message || ''));
    const H = [{ role: 'ai', mailDraftId: 'm1' }, { role: 'user' }]; w._ganttQaHistory = H; const a = w._qaDraftShown9('mailDraftId', 'm1'); w._ganttQaHistory = H.concat([{ role: 'ai', text: 'x' }, { role: 'user' }]); T(a && !w._qaDraftShown9('mailDraftId', 'm1'), '다른 답이 끼면 앞 메일 초안은 묵은 것');
    { w._appUserKey = 'pot'; const g = Array(6).fill(0).map(() => ({ _mailRaw: { sender: 'pot@x.example', body2000: '안녕\nAB.Pot / 책임\nThe E. Garden long line that should not count because it is long' } })); T(w._qaFixEnSign9('Hi\n\nBest regards,\n\nAlpha Pot\nKortek', g) === 'Hi\n\nBest regards,\n\nAB.Pot\nKortek' && w._qaFixEnSign9('Regards,\nBeta Pot / 화분', g) === 'Regards,\nAB.Pot / 화분' && w._qaFixEnSign9('Best regards,\nAlpha Pot', g.slice(0, 2)) === 'Best regards,\nAlpha Pot', '영문 서명은 내가 쓰던 이름으로'); }
    { const s52 = fs.readFileSync(path.join(__dirname, '..', 'js', '52-approval-doctypes.js'), 'utf8'), v = {}; new Function('window', s52.slice(s52.indexOf('    window._apvSame9 = '), s52.indexOf('    window._apvSameNote9 = ')))(v); const now = Date.now(), D = (t, k, st) => ({ title: t, draftedAt: new Date(now - k * 864e5).toISOString(), status: st || '완료' }), pm = { 고객사: '정원>FLOWERPOT', 프로젝트명: '', models: [{ KTKPN: '990001_x' }] }, f = (d, q) => v._apvSame9(d, q || '', pm, now).map(x => x.title).join();
      T(f([D('FLOWER POT 틀 의뢰', 5), D('정원 다른 것', 3), D('990001 변경', 9), D('FLOWERPOT 옛것', 200), D('FLOWERPOT 반려', 1, '반려')]) === 'FLOWER POT 틀 의뢰,990001 변경' && f([D('FLOWERPOT', 2), D('990002 새것', 4)], '990002 기안 써줘') === '990002 새것', '이 프로젝트로 벌써 올린 같은 양식'); }
    console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
})();
