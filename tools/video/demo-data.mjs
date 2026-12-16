// 🎬 동영상용 가상 자료 — 고객·제품·사람·품번·메일 전부 지어낸 것이다(저장소가 공개라 실제 자료를 넣지 말 것).
// 날짜는 모두 '오늘' 기준이라 언제 찍어도 이번 주 마감·지연이 자연스럽게 보인다.
import { BOM_UPPER, BOM_LOWER, MATERIALS, MC_REVS, LIBS, PROJECT_LIST, ADDRESS } from './demo-product.mjs';
const DAY = 86400000, pad = n => String(n).padStart(2, '0');
const iso = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const today = () => new Date(new Date().toDateString()).getTime();
const at = n => iso(today() + n * DAY + DAY / 2);
export const DEMO_USER = { key: 'demo', name: '김데모' };
export const DEMO_FILE = 'DEMO_SAMPLE_32.0.json', DEMO_ID = 'demoProject0001';
const TEAM = '개발3팀';
const PEOPLE = [['demo', '김데모'], ['lee', '이회로'], ['park', '박기구'], ['choi', '최펌웨'], ['jung', '정품질']];
const colIdx = { no: 0, bogo: -1, start: 2, plan: 3, period: 4, dur1: -1, dur2: -1, dur3: -1, dur4: -1, assignee: -1, taskType1: -1, taskType2: -1, taskType3: -1, taskType4: -1, status: 5, customer: -1, model: -1, inch: -1, devTeam: -1, content: 6 };
const HEAD = { data: ['No', '개발업무(WBS)', '시작일', '완료일', '소요', '업무상태', '업무상세내용'] };

let uid = 0;
// [단계, 이름, 시작(오늘 기준 일), 끝, 상태, 구분, 내용, 핀셋, 메일]
function rowOf([lv, name, s, e, st, disc, body, pin, mail]) {
    const ts = today() + s * DAY, te = today() + e * DAY;
    const o = { data: ['', name, iso(ts), iso(te), String(e - s + 1), st || '진행', body || ''], _level: lv, _rowUid: 'demo' + (++uid), _explicitStartTs: ts, _explicitPlanTs: te, _calcStartTs: ts, _calcPlanTs: te, _startForced: true, _planForced: true };
    o[['_origDev', '_origT1', '_origT2', '_origT3', '_origT4'][lv]] = name;
    if (disc) o._담당구분 = disc;
    if (pin) o._알림 = true;
    if (mail) {
        o.data[6] = `[요청][${mail.from} → 김데모]\n[핵심내용]\n${mail.core}\n[To do]\n${mail.todo}\n[출처] ${mail.subject}`;
        o._mailRaw = { fileName: 'demo-mail-' + uid, subject: mail.subject, sender: `${mail.from} <${mail.addr}>`, to: '김데모 <demo@kortek.co.kr>', date: at(s) + ' 09:12', body2000: mail.body };
        o._aiRegistered = true;
    }
    return o;
}
const MAIL_A = { from: 'Alex Demo', addr: 'alex@customer.example', subject: '[SAMPLE 32] 커넥터 변경 검토 요청', core: '전원 커넥터를 잠금형으로 바꿀 수 있는지 문의', todo: '대체 커넥터 후보와 일정 회신', body: '안녕하세요, 김데모 님.\n\nSAMPLE 32 의 전원 커넥터가 진동 시험에서 헐거워지는 현상이 있었습니다.\n잠금형 커넥터로 바꿀 수 있는지 검토를 부탁드립니다.\n\n1. 대체 가능한 커넥터 후보\n2. 적용 가능한 일정\n\n이번 주 금요일까지 회신을 주시면 감사하겠습니다.\n\nAlex Demo' };
const MAIL_B = { from: 'Mina Demo', addr: 'mina@customer.example', subject: '[SAMPLE 32] 2차 샘플 수량 확인', core: '2차 샘플 수량을 6대에서 8대로 변경 요청', todo: '추가 2대의 자재 확보 여부 확인', body: '김데모 님께\n\n2차 샘플 수량을 6대에서 8대로 변경하고 싶습니다.\n추가 2대의 자재를 확보할 수 있는지 확인 부탁드립니다.\n\nMina Demo' };

const MAIN = [
    [0, 'PROTO A', -75, -20, '완료'],
    [1, '회로', -75, -40, '완료', 'HW'],
    [2, 'AD 보드 회로 검토', -74, -60, '완료', 'HW', '전원부와 커넥터 배치 확인'],
    [2, '컨버터 사양 확정', -58, -42, '완료', 'HW', 'LED 전류 조건 확인'],
    [1, '기구', -70, -22, '완료', 'ME'],
    [2, '외관 도면 1차 출도', -60, -24, '완료', 'ME', '고객 검토 의견 반영'],
    [0, 'PROTO B', -18, 30, '진행'],
    [1, '회로', -18, 12, '진행', 'HW'],
    [2, 'AD 보드 2차 제작', -10, 2, '진행', 'HW', '부품 입고 후 조립 예정', true],
    [2, '커넥터 변경 검토 회신', -1, 3, '진행', 'HW', '', true, MAIL_A],
    [2, '커넥터 공급 일정 확인', -9, -2, '지연', 'HW', '협력사 회신 대기', true],
    [2, '2차 샘플 자재 확인', 0, 4, '진행', 'HW', '', false, MAIL_B],
    [1, '펌웨어', -8, 14, '진행', 'FW'],
    [2, '터치 감도 조정', -5, 6, '진행', 'FW', '장갑 착용 조건 추가 시험'],
    [1, '기구', -15, 18, '진행', 'ME'],
    [2, '금형 수정 검토', -6, 5, '진행', 'ME', '게이트 위치 변경안 비교'],
    [2, '조립 순서 확인', 2, 9, '진행', 'ME', '작업성 검토'],
    [1, '품질', -2, 30, '진행', 'HW'],
    [2, '신뢰성 시험 계획 승인', -2, 2, '대기', 'HW', '시험 항목 결정 필요', true],
    [2, '낙하 시험', 14, 20, '진행', 'HW', '포장 상태로 진행'],
    [0, 'ES', 35, 70, '진행'],
    [1, '시작품 제작', 36, 52, '진행', 'ME'],
    [1, '고객 평가', 55, 69, '진행', 'HW'],
    [0, 'MP', 90, 120, '진행']
];
const OTHERS = [
    { id: 'demoProject0002', file: 'DEMO_KIOSK_55.0', cust: 'DEMO>KIOSK 55', pn: '990002', model: 'DEM550K', pm: '김데모', rows: [
        [0, 'PROTO A', -120, -60, '완료'], [0, 'PROTO B', -55, -5, '완료'], [0, 'ES', -3, 40, '진행'], [1, '방수 시험 결과 정리', -4, 2, '진행', 'HW', '2차 시험 자료 취합'], [1, '글라스 인쇄 색상 확정', -12, -3, '진행', 'HW', '고객 확인 대기'], [1, '포장 사양 검토', 4, 12, '진행', 'ME'], [0, 'MP', 60, 90, '진행']] },
    { id: 'demoProject0003', file: 'DEMO_CURVED_49.0', cust: 'SAMPLECO>CURVED 49', pn: '990003', model: 'DEM490C', pm: '이회로', rows: [
        [0, 'PROTO A', -40, 10, '진행'], [1, '패널 곡률 검토', -12, 3, '진행', 'HW'], [1, '백라이트 사양 협의', -8, 6, '진행', 'HW'], [0, 'PROTO B', 20, 70, '진행'], [0, 'ES', 80, 120, '진행']] },
    { id: 'demoProject0004', file: 'DEMO_SLIM_27.0', cust: 'SAMPLECO>SLIM 27', pn: '990004', model: 'DEM270S', pm: '박기구', rows: [
        [0, 'ES', -90, -30, '완료'], [0, 'PP', -20, 15, '진행'], [1, '라벨 부착 위치 결정', -5, 1, '대기', 'ME', '두 가지 안 중 선택 필요'], [1, '양산 지그 제작', -10, 8, '진행', 'ME'], [0, 'MP', 25, 60, '진행']] },
    { id: 'demoProject0005', file: 'DEMO_WALL_43.0', cust: 'DEMO>WALL 43', pn: '990005', model: 'DEM430W', pm: '최펌웨', rows: [
        [0, 'PROTO B', -60, -10, '완료'], [0, 'ES', -8, 25, '진행'], [1, '펌웨어 2차 배포', -3, 4, '지연', 'FW', '시험 장비 수리 중'], [1, 'EMC 사전 시험', 5, 12, '진행', 'HW'], [0, 'MP', 50, 80, '진행']] }
];
function project({ cust, pn, model, pm, rows }, main) {
    const meta = { 고객사: cust, 프로젝트명: cust.split('>')[1], 팀: TEAM, 개발팀: TEAM, 모델명: model, 고객모델명: cust.split('>')[1].replace(' ', '-'), KTKPN: pn, KTK모델명: model, 프로젝트담당자: pm, HW담당자: pm === '김데모' ? '김데모' : '이회로', FW담당자: '최펌웨', 기구담당자: '박기구', 메일키워드: cust.split('>')[1], 프로젝트담당자이메일: 'demo@example.com', HW담당자이메일: 'lee@example.com', FW담당자이메일: 'choi@example.com', 기구담당자이메일: 'park@example.com' };
    const ms = {}, st = (k, n, done) => { ms[k] = { date: at(n), actualDate: done ? at(n) : '' }; };
    if (main) { st('기획Start', -90, 1); st('기획Finish', -76, 1); st('ProtoDR', -70, 1); st('ESStart', 35); st('ESEnd', 70); st('DVR', 72); st('PRA', 78); st('PPStart', 80); st('PPEnd', 88); }
    return {
        globalData: [HEAD, ...rows.map(rowOf)], changeLogs: [], colIdx, filterColumns: [], projectMeta: meta,
        tabData: { themeColor: '', ...(main ? { mcUnits: ['UPPER', 'LOWER'], mcActiveUnit: 'UPPER', projectModels: [['UPPER', model, pn], ['LOWER', model.replace('A', 'B'), '990011']].map(([unitId, m, n]) => ({ unitId, 고객모델명: 'SAMPLE-32-' + unitId[0], 고객모델내역: '', 프로젝트코드: 'DEMO-2026-01', 프로젝트명칭: 'SAMPLE 32 ' + unitId, KTKPN: n, KTK모델명: m, materials: MATERIALS() })), bomByUnit: { UPPER: BOM_UPPER(), LOWER: BOM_LOWER() }, mcRevisionsByUnit: { UPPER: MC_REVS(), LOWER: { R1: MC_REVS().R1 } }, mcRevisions: MC_REVS(), mcActiveRevision: 'R2', projectMaterials: MATERIALS() } : {}), summary: { milestones: ms, purpose: '데모용 32인치 터치 모니터 개발', volume: '연 1,200대(예시)' }, jiraLinksByUnit: { UPPER: { projectKey: 'DEMO' }, LOWER: { projectKey: 'DEMO' } } },
        distributions: [], scheduleBaselines: [], aiLearning: [], topicProfile: null, qaQuestionFreq: []
    };
}
const MAIN_P = { id: DEMO_ID, file: DEMO_FILE.replace('.json', ''), cust: 'DEMO>SAMPLE 32', pn: '990021', model: 'DEM320A', pm: '김데모', rows: MAIN };

export function demoFiles() {
    uid = 0;
    const F = {}, map = {}, idx = [];
    for (const p of [MAIN_P, ...OTHERS, ...(globalThis.DEMO_EXTRA || [])]) {
        const d = project(p, p === MAIN_P), rel = `${TEAM}/${p.file}.json`;
        F[rel] = JSON.stringify(d); map[p.id] = rel;
        idx.push({ drive_file_id: p.id, file_name: p.file + '.json', customer: p.cust, model: p.model, assignee: p.pm, team: TEAM, members: [p.pm, d.projectMeta.HW담당자, '박기구', '최펌웨'], keywords: [p.cust.split('>')[1]], completed: false, updated_at: new Date().toISOString() });
    }
    F['App_Config/nas_id_map.json'] = JSON.stringify({ v: 1, map });
    F['App_Config/project_index.json'] = JSON.stringify({ projects: idx });
    F['App_Config/DailyReport/_roster.json'] = JSON.stringify({ rev: 1, members: PEOPLE.map(([key, name]) => ({ key, name, team: TEAM, active: true })) });
    for (const [k, o] of Object.entries(LIBS())) F['App_Config/' + k] = JSON.stringify(o);
    F['App_Config/ProjectList_개발3팀.json'] = JSON.stringify(PROJECT_LIST());
    F['App_Config/AddressBook_Shared.json'] = JSON.stringify(ADDRESS());
    const P1 = 'DEMO_SAMPLE_32.0', P2 = 'DEMO_KIOSK_55.0';
    const note = (n, key, items) => { const d = at(n); F[`App_Config/DailyReport/${d.slice(0, 7).replace('-', '_')}/${d}__${key}.json`] = JSON.stringify({ key, name: PEOPLE.find(x => x[0] === key)[1], date: d, dayType: 'work', rev: 1, files: [], next: '', issue: '', savedAt: new Date(today() + n * DAY + 17 * 3600000).toISOString(), items: items.map(([name, project, cat, note, next, issue]) => ({ name, project, cat, note, next: next || '', issue: issue || '' })) }); };
    const back = []; for (let n = -1; back.length < 4; n--) { const w = new Date(today() + n * DAY).getDay(); if (w && w !== 6) back.push(n); }
    note(back[0], 'demo', [['AD 보드 2차 제작', P1, 'HW', '부품 목록 확정, 조립 일정 협의', '조립 시작 전 커넥터 입고 확인', ''], ['커넥터 공급 일정 확인', P1, 'HW', '협력사에 재문의', '회신 받으면 일정 갱신', '협력사 회신 지연']]);
    note(back[1], 'demo', [['방수 시험 결과 정리', P2, 'HW', '1차 시험 결과 정리 완료', '2차 시험 자료 취합', '']]);
    note(back[2], 'demo', [['AD 보드 2차 제작', P1, 'HW', '회로 수정 사항 반영', '부품 목록 확정', '']]);
    note(back[0], 'lee', [['패널 곡률 검토', 'DEMO_CURVED_49.0', 'HW', '곡률 측정값 비교', '공급사와 허용 범위 협의', '']]);
    note(back[0], 'park', [['금형 수정 검토', P1, 'ME', '게이트 위치 두 가지 안 비교', '작업성 검토 회의', '']]);
    note(back[1], 'park', [['양산 지그 제작', 'DEMO_SLIM_27.0', 'ME', '지그 도면 출도', '가공 일정 확인', '']]);
    note(back[0], 'choi', [['펌웨어 2차 배포', 'DEMO_WALL_43.0', 'FW', '배포본 시험 준비', '시험 장비 수리 후 재시험', '시험 장비 고장']]);
    const since = n => new Date(today() + n * DAY).toISOString();
    F['App_Config/WorkBundles/demo.json'] = JSON.stringify({ v: 1, key: 'demo', bundles: [
        { id: 'demoCard1', title: '커넥터 변경과 공급 일정', status: '막힘', statusAt: since(-4), ask: '잠금형 커넥터 후보 2종 중 선택 필요', keys: ['커넥터'], keyProjects: [P1], include: [], exclude: [], rule: {}, due: at(3), notes: [{ at: since(-4), text: '진동 시험에서 헐거워짐 — 고객이 변경 요청' }, { at: since(-1), text: '협력사 납기 회신 대기 중' }] },
        { id: 'demoCard2', title: '신뢰성 시험 항목 결정', status: '대기', statusAt: since(-2), ask: '낙하 시험 높이 기준 결정', keys: ['신뢰성', '낙하'], keyProjects: [P1], include: [], exclude: [], rule: {}, due: at(2), notes: [] },
        { id: 'demoCard3', title: '방수 시험 진행', status: '진행', statusAt: since(-6), ask: '', keys: ['방수'], keyProjects: [P2], include: [], exclude: [], rule: {}, notes: [] }] });
    return F;
}

const jissue = (n, summary, status, pri, who, created, answered) => ({ key: 'DEMO-' + n, summary, status, priority: pri, issuetype: 'Bug', assignee: who, assigneeName: who, reporter: 'Alex Demo', created: at(created) + 'T09:00:00.000+0900', updated: at(Math.min(-1, created + 3)) + 'T09:00:00.000+0900', answered, components: [], resolution: '', milestone: '' });
const ISSUES = () => [jissue(12, '전원 커넥터 체결력 부족', 'Open', 'Major', '김데모', -5, false), jissue(11, '화면 우측 하단 빛샘', 'In Progress', 'Major', '이회로', -9, true), jissue(9, '터치 초기화 시간 지연', 'Open', 'Minor', '최펌웨', -14, true)];
export function demoJira(route) {
    if (route === '/jira/status') return { ok: true, configured: true, verified: true, user: 'demo', blocked: null, reachable: true };
    if (route === '/jira/search') { const i = ISSUES(); return { ok: true, total: i.length, issues: i }; }
    if (route === '/jira/projects') return { ok: true, projects: [{ key: 'DEMO', name: 'SAMPLE 32' }] };
    if (/\/transitions$/.test(route)) return { ok: true, transitions: [{ id: '1', name: 'Start Progress' }, { id: '2', name: 'Resolve Issue' }] };
    if (route === '/jira/priorities') return { ok: true, priorities: ['Major', 'Minor'].map((name, i) => ({ id: String(i), name })) };
    const m = /^\/jira\/issue\/(DEMO-\d+)$/.exec(route);
    if (m) { const i = ISSUES().find(x => x.key === m[1]); return i && { ok: true, issue: { ...i, description: '진동 시험 뒤 전원 커넥터가 약 1 mm 빠져 있음.\n재현: 시험 조건 A, 3대 중 1대.', attachments: [], comments: [{ id: '1', author: 'Alex Demo', authorName: 'Alex Demo', created: i.created, body: '잠금형 커넥터로 변경할 수 있는지 검토 부탁드립니다.' }] } }; }
    return null;
}
