// 🏢 사내 시스템 연동 장면(6-1 ~ 6-5)이 쓰는 가짜 응답 — 이슈·문서·사람·자재 전부 지어낸 것이고, 실제 시스템에는 아무 요청도 가지 않는다.
// 응답의 모양(칸 이름)은 백엔드가 실제로 돌려주는 것과 같게 둔다. 화면은 전부 실제 앱이 그린다.
const pad = n => String(n).padStart(2, '0'), DAY = 86400000;
export const day = n => { const d = new Date(Date.now() + n * DAY); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const ts = n => day(n) + 'T09:00:00.000+0900';

// ── JIRA ──
const ISS = (key, summary, o = {}) => ({ key, id: key, url: '#', summary, description: '', status: 'Open', statusId: '1', assignee: '김데모', assigneeName: 'demo', reporter: 'Alex Demo', priority: 'Major', priorityId: '0', issuetype: 'Bug', components: ['Electrical'], resolution: '', resolved: '', milestone: 'PROTO B', labels: [], comments: [], attachments: [], answered: true, created: ts(-9), updated: ts(-2), ...o });
export function jiraWorld() {
    const own = [
        ISS('DEMO-12', '전원 커넥터 체결력 부족', { answered: false, created: ts(-5), updated: ts(-2), description: '진동 시험 뒤 전원 커넥터가 약 1 mm 빠져 있음.\n재현: 시험 조건 A, 3대 중 1대.', comments: [{ id: '1', author: 'Alex Demo', authorName: 'Alex Demo', created: ts(-4), body: '잠금형 커넥터로 변경할 수 있는지 검토 부탁드립니다.' }], attachments: [{ id: '31', filename: '진동시험_결과.xlsx', size: 48200, mimeType: 'application/vnd.ms-excel', url: '#', author: 'Alex Demo', created: ts(-5) }] }),
        ISS('DEMO-11', '화면 우측 하단 빛샘', { status: 'In Progress', assignee: '이회로', assigneeName: 'lee', components: ['Mechanical'] }),
        ISS('DEMO-9', '터치 초기화 시간 지연', { priority: 'Minor', priorityId: '1', assignee: '최펌웨', assigneeName: 'choi', components: ['Firmware'], created: ts(-14) })];
    const done = { status: 'Closed', resolution: 'Fixed', milestone: 'ES' };
    const others = [
        ISS('KIOSK-31', '전원 커넥터 체결 불량으로 간헐적 꺼짐', { ...done, assignee: '박기구', created: ts(-210), updated: ts(-180), description: '운송 진동 뒤 전원 커넥터가 반쯤 빠짐.', comments: [{ id: '7', author: '박기구', authorName: '박기구', created: ts(-182), body: '대책: 잠금형 커넥터로 변경하고 하네스 길이를 20 mm 늘림. 진동 시험 재시험 합격.' }] }),
        ISS('WALL-18', '진동 시험 후 커넥터 빠짐', { ...done, assignee: '이회로', created: ts(-160), updated: ts(-131) }),
        ISS('CURVED-7', '하네스 커넥터 체결 확인 방법 개선', { status: 'In Progress', assignee: '정품질', created: ts(-40), updated: ts(-12) }),
        ISS('SLIM-22', '전원 커넥터 주변 발열', { ...done, assignee: '이회로', created: ts(-300), updated: ts(-270) })];
    const noise = [
        ISS('WALL-24', '팬 소음 기준 초과', { ...done, assignee: '박기구', created: ts(-120), updated: ts(-96), components: ['Mechanical'] }),
        ISS('KIOSK-12', '전원 켤 때 고주파 소음', { ...done, assignee: '이회로', created: ts(-240), updated: ts(-201) }),
        ISS('SLIM-9', '스피커 소음 · 저음 떨림', { status: 'Open', assignee: '정품질', created: ts(-25), updated: ts(-6) })];
    const all = () => [...own, ...others, ...noise];
    return (r, q, u) => {
        const ok = o => ({ ok: true, ...o }), jql = u.searchParams.get('jql') || '';
        if (r === '/jira/status') return ok({ configured: true, verified: true, user: 'demo', blocked: null, reachable: true });
        if (r === '/jira/search') {
            const L = /소음|noise/i.test(jql) ? noise : /!=|not in|NOT/.test(jql) || /text ~|summary ~/.test(jql) ? others : own;
            return ok({ total: L.length, issues: L });
        }
        if (r === '/jira/projects') return ok({ projects: [['DEMO', 'SAMPLE 32'], ['KIOSK', 'KIOSK 55'], ['WALL', 'WALL 43'], ['CURVED', 'CURVED 49'], ['SLIM', 'SLIM 27']].map(([key, name]) => ({ key, name })) });
        if (/\/transitions$/.test(r)) return ok({ transitions: [{ id: '1', name: 'Start Progress', to: 'In Progress' }, { id: '2', name: 'Resolve Issue', to: 'Resolved' }] });
        if (r === '/jira/priorities') return ok({ priorities: ['Major', 'Minor'].map((name, i) => ({ id: String(i), name })) });
        if (r === '/jira/issuetypes') return ok({ issuetypes: ['Bug', 'Task', 'Improvement'].map((name, i) => ({ id: String(i), name })), types: ['Bug', 'Task', 'Improvement'].map((name, i) => ({ id: String(i), name })) });
        if (/^\/jira\/project\/.*\/components$/.test(r)) return ok({ components: ['Electrical', 'Mechanical', 'Firmware'].map((name, i) => ({ id: String(i), name })) });
        const c = /^\/jira\/issue\/([A-Z]+-\d+)\/comment$/.exec(r);
        if (c) { const i = all().find(x => x.key === c[1]); i.comments.push({ id: '9' + i.comments.length, author: '김데모', authorName: '김데모', created: new Date().toISOString(), body: q.body || q.comment || q.text || '' }); i.answered = true; return ok({ issue: i }); }
        if (r === '/jira/issue') { const i = ISS('DEMO-13', q.summary, { description: q.description, created: ts(0), updated: ts(0), reporter: '김데모' }); own.unshift(i); return ok({ issue: i }); }
        const m = /^\/jira\/issue\/([A-Z]+-\d+)$/.exec(r); if (m) { const i = all().find(x => x.key === m[1]); return i ? ok({ issue: i }) : null; }
        return null;
    };
}

// ── 그룹웨어 ──
const DOCS = [['71021', 'RD9-2612-012', '원자재 승인 결과서 [전원 커넥터 잠금형]', '원자재 승인 결과서', '이회로', -1], ['71018', 'RD9-2612-011', '신뢰성 시험 의뢰서 [SAMPLE 32 PROTO B]', '신뢰성 시험 의뢰서', '정품질', -2]];
const doc = ([id, docNum, title, formName, drafterName, n], o = {}) => ({ id, docNum, title, subject: title, formName, drafterName, drafterDept: '개발3팀', drafterDeptName: '개발3팀', status: '진행', docStatus: '진행', draftedAt: day(n), completedAt: '', createdAt: day(n), date: day(n), ...o });
const SRC = ['70455', 'RD9-2609-004', '프로젝트코드 등록 신청서 [DEMO>SAMPLE 32 LOWER]', '프로젝트코드 등록 신청서', '김데모', -80];
const OLD = [['70811', 'RD9-2611-009', '인증추진 요청서 [SAMPLE 32 PROTO A]', '인증추진 요청서', '정품질', -38], ['70702', 'RD9-2610-007', '인증추진 요청서 [SAMPLE 32 LOWER]', '인증추진 요청서', '정품질', -52], ['70590', 'RD9-2610-006', 'E.C.O [SAMPLE 32 커넥터 위치 변경]', 'E.C.O', '이회로', -60]];
const REL = { '프로젝트명': 'SAMPLE 32', '고객사': 'DEMO>SAMPLE 32', '모델명': 'DEM320A', 'KTK PN': '990021', '의뢰자': '김데모', '적용 인증': 'CE, CB', '시료 수량': '3대', '희망 완료일': day(-20), '비고': '2차 샘플로 시험 예정' };
const F = { '프로젝트 코드': 'DEMO-2025-08', '프로젝트 명칭': 'SAMPLE 32 LOWER', '프로젝트 Description': 'SAMPLE-32-L', '고객사': 'DEMO', '착수년도': '2025', '과제리더': '김데모', '개발팀장': '한팀장', '개발비 구분': '양산 개발' };
const FORM = `<h2 style="text-align:center">프로젝트코드 등록 신청서</h2><table border="1" style="border-collapse:collapse;width:100%"><tr><td class="subjectColumn" style="background:#f0f0f0;padding:6px">제 목</td><td colspan="3" style="padding:6px"><span data-dsl="{{text:subject}}">${SRC[2]}</span></td></tr>`
    + Object.entries(F).reduce((h, [k, v], i) => h + (i % 2 ? '' : '<tr>') + `<td class="subjectColumn" style="background:#f0f0f0;padding:6px;width:22%">${k}</td><td style="padding:6px;width:28%"><span data-id="editorForm_${i + 1}">${v}</span></td>` + (i % 2 ? '</tr>' : ''), '') + '</table>';
const ROOMS = [['501', '대회의실 (12인)'], ['502', '중회의실 A (8인)'], ['503', '중회의실 B (8인)'], ['504', '화상회의실 (6인)']];
export const gwRoutes = (r, q, u) => {
    const ok = o => ({ ok: true, ...o }), p = u.searchParams;
    if (r === '/gw/status' || r === '/gw/login') return ok({ chrome: true, loggedIn: true, result: 'already', email: 'demo@kortek.co.kr', session: { ok: true, email: 'demo@kortek.co.kr' } });
    if (r === '/gw/approval/doclist') { const box = p.get('box'); if (box === 'todo') return ok({ box, boxName: '결재 대기', total: 2, count: 2, docs: DOCS.map(d => doc(d, { myTurn: true })) }); const kw = p.get('keyword') || '', d = [SRC, ...OLD].filter(x => !kw || p.get('searchtype') === 'title' && /SAMPLE|DEM320|9900/i.test(kw) || x.join(' ').includes(kw)).map(x => doc(x, { status: '완료', docStatus: '완료', box: 'draft' })); return ok({ box, boxName: '전체', total: d.length, count: d.length, docs: d }); }
    if (r === '/gw/approval/search') { const k = p.get('keyword') || '', L = [SRC, ...DOCS.slice(1), ...OLD].filter(x => x.join(' ').includes(k)).map(x => doc(x)); return ok({ items: L, docs: L, count: L.length }); }
    if (r === '/gw/approval/read' && !/2609-004|70455/.test(u.search)) { const x = OLD.find(d => u.search.includes(d[1]) || u.search.includes(d[0])) || OLD[0]; return ok({ subject: x[2], fields: REL, meta: { formName: x[3], title: x[2], docNum: x[1], docId: x[0] }, docId: x[0], attachments: [], approvers: [], signers: [], bodyFields: {}, body: '' }); }
    if (r === '/gw/approval/read') return ok({ subject: SRC[2], fields: F, meta: { formName: SRC[3], title: SRC[2], docNum: SRC[1], docId: SRC[0] }, docId: SRC[0], attachments: [], approvers: [], signers: [], bodyFields: {}, body: '' });
    if (r === '/gw/approval/body-html') return ok({ html: FORM });
    if (r === '/gw/assets') return ok({ assets: [{ id: 11, name: '회의실' }] });
    if (r === '/gw/asset/items') return ok({ items: ROOMS.map(([itemId, name]) => ({ itemId: +itemId, assetId: 11, name })) });
    if (r === '/gw/asset/reservations') { const d = p.get('date') || day(1), R = (i, a, b, user) => ({ id: 900 + i, asset: '회의실', item: ROOMS[i][1], start: `${d}T${a}:00.000+09:00`, end: `${d}T${b}:00.000+09:00`, allday: false, user, position: '' }); const L = [R(0, '13:30', '16:00', '이회로'), R(2, '14:00', '15:00', '정품질'), R(3, '09:00', '11:00', '박기구')]; return ok({ date: d, count: L.length, reservations: L }); }
    if (r === '/gw/asset/reserve') return ok({ message: '예약했습니다.', reservationId: 911, item: ROOMS[1][1], date: q.date, start: q.start, end: q.end, purpose: q.purpose });
    if (r === '/gw/events') { const E = (n, a, b, title, location, calendar = '내 일정') => ({ id: title, title, start: day(n) + `T${a}:00+09:00`, end: day(n) + `T${b}:00+09:00`, allDay: false, calendar, location, creator: '김데모', description: '' }); return ok({ events: [E(-6, '10:00', '11:00', '개발3팀 주간 회의', '중회의실 A', '개발3팀'), E(-1, '14:00', '15:00', '커넥터 검토 회의', '중회의실 B'), E(0, '16:00', '17:00', 'SAMPLE 32 진행 점검', '대회의실', '개발3팀'), E(1, '10:00', '11:00', '개발3팀 주간 회의', '중회의실 A', '개발3팀'), E(2, '13:30', '15:00', '고객 화상 회의', '화상회의실'), E(5, '09:30', '10:30', '신뢰성 시험 일정 협의', '중회의실 A'), E(8, '10:00', '11:00', '개발3팀 주간 회의', '중회의실 A', '개발3팀')] }); }
    return null;
};

// ── 인사관리 ── 근무 달력 글은 화면을 읽어 온 모양 그대로("16 / 선택근무 / 계획 09:00 ~ 18:00 / 출퇴근 08:56 ~ 21:08")
const calText = () => { const n = new Date().getDate(); let s = '근무 달력\n', k = 0; const outs = ['18:04', '21:12', '18:10', '21:05', '18:02', '20:34', '21:20', '18:07']; for (let d = 1; d <= 31; d++) { const w = new Date(new Date().getFullYear(), new Date().getMonth(), d).getDay(); s += `${d}\n`; if (w && w !== 6) s += `선택근무\n계획 09:00 ~ 18:00\n출퇴근 08:5${d % 9} ~ ${d < n ? outs[k++ % outs.length] : ''}\n`; } return s; };
export const insaRoutes = (r, q, u) => {
    if (r === '/insa/status' || r === '/insa/login') return { ok: true, chrome: true, loggedIn: true, configured: true, result: 'already', session: { ok: true } };
    if (r === '/insa/screen') return { ok: true, code: u.searchParams.get('code'), text: u.searchParams.get('code') === '11' ? calText() : '연장근무 신청내역\n조회된 내역이 없습니다.' };
    if (r === '/insa/fill-overtime') return { ok: true, message: '연장근무 신청서에 칸을 채웠습니다 — 화면에서 확인하고 [등록]을 직접 눌러 주세요.', steps: [`${q.date || (q.days || [{}])[0].date} 행 추가`, '종료 시각 적용', '저녁 식사 적용', '신청 사유 입력'] };
    return null;
};

// ── SAP ──
export const CART = [['770312', 'CONNECTOR POWER 4P LOCK', 8, 'PROTO B 2차 샘플 조립용'], ['770421', 'HARNESS DC INPUT 600mm', 8, 'PROTO B 2차 샘플 조립용']];
export const sapRoutes = (r, q, u) => {
    const ok = o => ({ ok: true, ...o }), p = u.searchParams;
    if (r === '/sap-mard-stock') return ok({ text: '📦 자재 770312 재고\n\n- 플랜트 1000 / 저장위치 5000\n- 가용 재고: 128 EA' });
    if (r === '/sap-where-used') return ok({ source: 'CS15', text: '[CS15 사용처 — 자재 770312]\n\nMATNR\tMAKTX\tMENGE\tMEINS\n770301\tADB ASSY DEMO-AD100\t1\tEA\n770355\tADB ASSY DEMO-AD200\t1\tEA\n770401\tCONVERTER DEMO-CV60\t2\tEA' });
    if (r === '/sap-dms-lookup') return ok({ results: [], text: '' });
    if (r === '/sap-download-documents-batch') return ok({ message: '2건을 저장했습니다.', savedFolder: 'C:\\SAP_DMS\\원자재승인원', done: ['770312', '770421'], materials: [{ material: '770312', ok: true, files: ['770312_승인원_REV02.pdf'] }, { material: '770421', ok: true, files: ['770421_승인원_REV01.pdf'] }], placed: ['770312_승인원', '770421_승인원'].map(f => ({ folder: 'C:\\SAP_DMS\\원자재승인원\\' + f, files: [f + '.pdf'] })) });
    if (r === '/sap-material-rows') return ok({ missing: [], materials: [{ MATNR: '770312', MAKTX: 'CONNECTOR POWER 4P LOCK', ZTEXT: '', STPRS1: '1200', PEINH1: '1', MMSTA: '', MFRPN: 'DEMO CON', FERTH: '이회로' }] });
    if (r === '/sap-doc-batch-progress') return ok({ progress: { running: true, total: 2, done: 1, chunkDone: 0, chunkTotal: 1 } });
    if (r === '/sap-project-codes') return ok({ items: [{ code: 'DEMO2601', aufnr: 'DEMO2601', desc: 'SAMPLE 32 개발' }] });
    if (r === '/sap-create-reservation') return ok({ rsnum: '0000990412', timing: { '품목 입력': 6, '사유·저장': 5 } });
    if (r === '/sap-print-reservation') return ok({ text: '청구서를 저장했습니다.', pdfPath: 'C:\\SAP_DMS\\계정대체청구서\\990412.pdf', timing: { '조회·인쇄': 9 } });
    if (r === '/po-goods-receipt-status') return ok({ rowCount: 2, doneCount: 0, rows: [{ EBELP: '10', MATNR: '770312', MAKTX: 'CONNECTOR POWER 4P LOCK', MENGE: '50', MEINS: 'EA', STATUS: '' }, { EBELP: '20', MATNR: '770421', MAKTX: 'HARNESS DC INPUT 600mm', MENGE: '20', MEINS: 'EA', STATUS: '' }] });
    if (r === '/po-goods-receipt') return ok({ message: '입고 처리를 마쳤습니다 — 구매오더 9900012345, 품목 2건, 자재문서 5000990077' });
    return null;
};

/** 앱 화면의 예시 글에 들어 있는 실제 코드·이름을 가린다(화면에서만) */
export const mask = S => S.ev(`(() => { const fix = s => s.replace(/G[A-Z]{4}(?=-\\d)/g, 'DEMO').replace(/^PS00.*$/, 'PROTO B 샘플 제작용'), bad = /G[A-Z]{4}-\\d|^PS00/;
    const go = n => { if (n.nodeType === 3) { if (bad.test(n.data)) n.data = fix(n.data); return; } if (n.nodeType !== 1) return; const w = document.createTreeWalker(n, 4); let t; while ((t = w.nextNode())) if (bad.test(t.data)) t.data = fix(t.data); [n, ...n.querySelectorAll('[placeholder],[title]')].forEach(e => ['placeholder', 'title'].forEach(k => { const x = e.getAttribute && e.getAttribute(k); if (x && bad.test(x)) e.setAttribute(k, fix(x)); })); };
    go(document.body); new MutationObserver(L => L.forEach(m => m.addedNodes.forEach(go))).observe(document.body, { childList: true, subtree: true }); })(); void 0`);
/** 브라우저 확인 창은 녹화에 안 잡힌다 → 앱이 실제로 낸 문구를 그대로 그려서 보여 주고, 눌렀을 때만 앱이 이어서 진행한다 */
export const askConfirm = async (S, press) => {
    await S.ev(`window.confirm = m => { window.__ask = m; return false; }; void 0`); await press();
    await S.ev(`(() => { const d = document.createElement('div'); d.id = 'v-ask'; d.style.cssText = 'position:fixed;left:50%;top:150px;transform:translateX(-50%);width:640px;background:#fff;border-radius:12px;box-shadow:0 16px 60px rgba(0,0,0,.4);padding:22px 26px;z-index:2147480000;font:15px/1.6 "Malgun Gothic",sans-serif;color:#222;'; d.innerHTML = '<div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:10px;"><span>확인</span><span style="font-size:12px;color:#8a7d70;">설명용 화면</span></div><div style="white-space:pre-wrap;"></div><div style="text-align:right;margin-top:16px;"><span id="v-ok" style="display:inline-block;background:#1a66c9;color:#fff;border-radius:18px;padding:7px 26px;">확인</span><span style="display:inline-block;margin-left:10px;border:1px solid #bbb;border-radius:18px;padding:6px 24px;">취소</span></div>'; d.children[1].textContent = window.__ask || ''; document.body.appendChild(d); })(); void 0`); await S.frame();
};
export const answerOk = async S => { await S.click('#v-ok'); await S.ev(`document.getElementById('v-ask').remove(); window.confirm = () => true; void 0`); };
