// ⏳ 답을 만드는 중에 보낸 다음 말이 차례로 가는지 — node tests/qa-queue.test.js. 진짜 js/142 의 줄 세우기, 보내기와 입력칸만 가짜.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const s = fs.readFileSync(path.join(__dirname, '..', 'js', '142-qa-claude-agent.js'), 'utf8'), inp = { value: '' }, w = { console, Promise, Date, document: { getElementById: () => inp }, localStorage: { getItem: () => null }, showToast: () => {} }; w.window = w; vm.createContext(w);
const cut = a => { const i = s.indexOf(a); vm.runInContext(s.slice(i, s.indexOf('\n    };', i) + 7), w); }; cut('window._qaQueue9 = '); vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '../js/41-qa-write-tools.js'), 'utf8').split('\n').find(x => x.includes('_qaDropRowNo9 = ')), w); cut('window._qaReportNoRow9 = '); cut('window._qaNameFix9 = ');
const sleep = ms => new Promise(r => setTimeout(r, ms)), log = []; let ev = { isTrusted: true };
const orig = async () => { const q = inp.value; inp.value = ''; log.push('시작 ' + q); if (q === '안에서') { inp.value = '속'; await send(); } await sleep(20); log.push('끝 ' + q); };
const send = w._qaQueue9(orig, () => ev, 0, () => true);
(async () => {
    inp.value = '하나'; const a = send(); inp.value = '둘'; const b = send(); T(inp.value === '', '기다리는 말은 입력칸에서 빠짐'); await a; await b; await sleep(60);
    T(log.join() === '시작 하나,끝 하나,시작 둘,끝 둘', '앞 답이 끝난 뒤 차례로');
    log.length = 0; ev = null; inp.value = '안에서'; await Promise.race([send(), sleep(300)]); T(log.join() === '시작 안에서,시작 속,끝 속,끝 안에서', '앱 안에서 다시 부르는 것은 기다리지 않는다');
    ev = { isTrusted: true }; const o2 = w._qaQueue9(async () => { throw new Error('x'); }, () => ev); inp.value = 'a'; await o2().catch(() => {}); await sleep(5); inp.value = 'b'; let hit = 0; await o2().catch(() => { hit = 1; }); T(hit === 1, '앞 것이 실패해도 다음 말은 나간다');
    // 기본 판정: 첫 질문이 아직 화면에 아무것도 안 낸 때에도 기다리는지(진짜로 샌 경우)
    const H = w._ganttQaHistory = [], seq = []; const o3 = w._qaQueue9(async () => { const q = inp.value; inp.value = ''; seq.push('+' + q); await sleep(25); H.push({ role: 'user', text: q }, { role: 'ai', text: '답' }); seq.push('-' + q); }, () => ev);
    inp.value = 'ㄱ'; const x1 = o3(); await sleep(5); inp.value = 'ㄴ'; const x2 = o3(); await x1; await x2; await sleep(60); T(seq.join() === '+ㄱ,-ㄱ,+ㄴ,-ㄴ' && H.map(m => m.text).join() === 'ㄱ,답,ㄴ,답', '아무 표시가 없는 동안에도 차례를 지킨다');
    T(w._qaReportNoRow9('팀장님께 보낼 주간 보고로 써줘', '- 견적 확인 (#G12, #G13)\n- 시험 #G14 완료\n\n💡 #G12 원문') === '- 견적 확인\n- 시험 완료\n\n💡 #G12 원문' && /#G12/.test(w._qaReportNoRow9('지난주 한 일 정리해줘', '#G12')), '보고 글에서 업무 번호를 뗀다'); T(w._qaReportNoRow9('보고서로 써줘', '- 점검 (#G12, 화분) · 시험 (관련 #G3)') === '- 점검 (화분) · 시험', '번호를 뗀 자리의 쉼표·빈 괄호도 정리');
    const has = x => ['나무꽃', '바람들'].includes(x); T(w._qaNameFix9('담당 나꽃무 책임, 바람들 님, 하늘빛 책임', has) === '담당 나무꽃 책임, 바람들 님, 하늘빛 책임', '글자 차례가 바뀐 이름만 바로잡음');
    T(!/10[01]\d/.test(w._qaReportNoRow9('월간 보고 준비해줘', '흙 갈이 (#G1010·1011·1012, 나무꽃)\n씨앗 (1/15, #G1008 ·1009)')) && w._qaReportNoRow9('다음 달 계획도 넣어줘', '화분 월간 보고\n흙 갈이 #G1010').indexOf('#G') < 0, '이어 적은 번호·덧붙인 보고도 번호 없음');
    cut('window._qaWorkDays9 = '); cut('window._qaReportMiss9 = '); const now = new Date(2026, 5, 15, 12).getTime(); T(w._qaWorkDays9('6월 11일 부탁드린 화분', now).n === 2 && w._qaWorkDays9('6/3 화분, 6/30 까지', now).n === 8 && !w._qaWorkDays9('화분', now), '부탁한 날부터 근무일');
    w._qaStuck9 = async () => [{ n: '흙 갈이', s: '- [막힌 일] 흙 갈이' }, { n: '씨앗 고르기', s: '- [카드 · 막힘] 씨앗 고르기' }]; const rm = await w._qaReportMiss9('월간 보고 준비해줘', '흙 갈이 막힘\n\n💡 끝'); T(/씨앗 고르기[\s\S]*💡/.test(rm) && !/막힌 일\] 흙/.test(rm) && await w._qaReportMiss9('화분 보여줘', '가') === '가', '보고에 빠진 막힌 일만 붙임');
    w._qaStuck9 = async () => [{ n: '물주기', s: '- [카드] 물주기' }]; w._qaBigDone9 = async () => [{ s: '- 1/2 화분틀 ECO 발행', w: ['화분틀', '발행', '붉은색', '777001'] }, { s: '- 1/3 흙갈이 성적서', w: ['흙갈이', '성적서'] }];
    const r2 = await w._qaReportMiss9('월간 보고 준비해줘', '흙갈이 성적서 받음, 물주기 이야기'); T(/끝난 일[\s\S]*화분틀/.test(r2) && !/1\/3/.test(r2) && /\[카드\] 물주기/.test(r2), '빠진 큰 일은 붙이고, 짧은 카드 제목은 늘 붙임');
    T(w._qaReportNoRow9('월간 보고 준비해줘', '- 흙 #G11 · : 바꿈\n- 씨앗: #G12.\n- 끝 → #G13.') === '- 흙: 바꿈\n- 씨앗.\n- 끝.', '번호 뗀 자리 정리: ' + JSON.stringify(w._qaReportNoRow9('월간 보고 준비해줘', '- 흙 #G11 · : 바꿈\n- 씨앗: #G12.\n- 끝 → #G13.')));
    cut('window._qaAskedBy9 = '); w.colIdx = { content: 0 }; w._mailContentParse = c => c; w.getActiveUserName = () => '하늘빛'; const rw = (d, f, t) => { const r = [{ from: f, todo: t }]; r._mailRaw = { date: d }; return r; }, R9 = [rw('2026-06-11 10:00', '바람들', '나무꽃: 흙 확인'), rw('2026-06-12 10:00', '하늘빛', '나무꽃: 씨앗')];
    T(w._qaAskedBy9('6/11', '나무꽃', R9) === '바람들' && w._qaAskedBy9('6/12', '나무꽃', R9) === '' && w._qaAskedBy9('6/11', '구름', R9) === '', '남이 부탁한 일인지');
    { const f0 = global.fetch; let c = 0; global.fetch = async () => (c++, { json: async () => ({ ok: true, docs: [{ title: '[ECO2606AB01] 화분', status: '완료', docNum: 'X-1', draftedAt: '2026-06-02' }, { title: '[ECO2606EF03] 흙', status: '진행중', id: 224999, currentUsers: '바람들', draftedAt: '2026-06-03' }] }) }); const a = s.indexOf('    var ECO9 = {};'); new Function('window', s.slice(a, s.indexOf('\n    };', a) + 7))(w);
      const o = await w._qaEcoNote9('ECO2606AB01 진행중, ECO2606CD02'); await w._qaEcoNote9('ECO2606AB01'); T(/ECO2606AB01 완료\(X-1\)/.test(o) && /모르는 것: ECO2606CD02/.test(o) && /ECO2606EF03 진행중 — 바람들 차례/.test(await w._qaEcoNote9('ECO2606EF03')) && c === 1 && /ECO2606EF03\[document\/224999\] 진행중/.test((new Date().getFullYear(), await w._qaEcoNote9('ECO2606AB01 …/document/224999'))) && await w._qaEcoNote9('흙') === '', '설계변경의 지금 상태'); global.fetch = f0; }
    { const g = fs.readFileSync(path.join(__dirname, '..', 'js', '41-qa-write-tools.js'), 'utf8'), a = g.indexOf('    window._qaToCustomer9 = '), v = {}; new Function('window', g.slice(a, g.indexOf('\n    };', a) + 7))(v); const F = (u, q) => { v._qaUserAsked = u ? { q: u, at: Date.now() } : null; return v._qaToCustomer9(q || ''); };
      T(F('고객한테 회신 초안 써줘') && F('', '고객사에 보낼 메일') && !F('사내에 원인 확인 부탁하는 메일 써줘', '고객에게 받을 것') && !F('팀장님께 보고할 메일 써줘', '고객에게') && !F('고객한테 보낼 화분을 담당자한테 부탁하는 메일 써줘'), '고객에게 보내는 메일인지는 사람이 친 말로'); }
    { const a = s.indexOf('    window.QA_PRIVATE_SENDER = '), v = { globalData: [] }, mk = (se, sj) => { const r = ['']; r._mailRaw = { sender: se, subject: sj }; return r; }; v.globalData = [null, mk('a@garden.kr', '흙 바꾸기'), mk('x <noreply@trip.com>', '여행 관련 중요 정보')];
      new Function('window', 'colIdx', s.slice(a, s.indexOf('\n    };', s.indexOf('window._qaNoPriv9 = ', a)) + 7))(v, {}); const o = v._qaNoPriv9('- #G1 흙 바꾸기\n- #G2 1/7 떠남\n- 여행 관련 중요 정보 1/7\n- #G21 화분\n예약번호(PNR): AB');
      T(o === '- #G1 흙 바꾸기\n- #G21 화분', '개인 예약 알림은 AI 에 안 넘김: ' + JSON.stringify(o)); }
    console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
})();
