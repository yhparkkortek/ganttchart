// 🎬 동영상용 가상 프로젝트 — 고객·제품·사람·품번 전부 지어낸 것이다(저장소가 공개라 실제 자료를 넣지 말 것).
const DAY = 86400000;
const iso = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const DEMO_USER = { key: 'demo', name: '김데모' };
export const DEMO_FILE = 'DEMO_SAMPLE_32.0.json';
export const DEMO_ID = 'demoProject0001';

export function demoProject(now = Date.now()) {
    const t0 = new Date(new Date(now).toDateString()).getTime();
    const colIdx = { no: 0, bogo: -1, start: 2, plan: 3, period: 4, dur1: -1, dur2: -1, dur3: -1, dur4: -1, assignee: -1, taskType1: -1, taskType2: -1, taskType3: -1, taskType4: -1, status: 5, customer: -1, model: -1, inch: -1, devTeam: -1, content: 6 };
    const rows = [{ data: ['No', '개발업무(WBS)', '시작일', '완료일', '소요', '업무상태', '업무상세내용'] }];
    let uid = 0;
    const add = (lv, name, from, days, st, disc, body, pin) => {
        const s = t0 + from * DAY, e = s + days * DAY;
        const o = { data: ['', name, iso(s), iso(e), String(days + 1), st || '진행', body || ''], _level: lv, _rowUid: 'demo' + (++uid), _explicitStartTs: s, _explicitPlanTs: e };
        o[['_origDev', '_origT1', '_origT2', '_origT3', '_origT4'][lv]] = name;
        if (disc) o._담당구분 = disc;
        if (pin) o._알림 = true;
        rows.push(o);
    };
    add(0, 'PROTO A', -60, 40, '완료');
    add(1, '회로', -60, 30, '완료', 'HW');
    add(2, 'AD 보드 회로 검토', -58, 10, '완료', 'HW', '전원부와 커넥터 배치 확인');
    add(2, '컨버터 사양 확정', -46, 8, '완료', 'HW', 'LED 전류 조건 확인');
    add(1, '기구', -55, 30, '완료', '기구');
    add(2, '외관 도면 1차 출도', -50, 12, '완료', '기구', '고객 검토 의견 반영');
    add(0, 'PROTO B', -15, 45, '진행');
    add(1, '회로', -14, 28, '진행', 'HW');
    add(2, 'AD 보드 2차 제작', -10, 14, '진행', 'HW', '부품 입고 후 조립 예정', true);
    add(2, '터치 감도 조정', -3, 9, '진행', 'FW', '장갑 착용 조건 추가 시험');
    add(2, '커넥터 공급 일정 확인', -5, 6, '지연', 'HW', '협력사 회신 대기', true);
    add(1, '기구', -12, 30, '진행', '기구');
    add(2, '금형 수정 검토', -4, 8, '진행', '기구', '게이트 위치 변경안 비교');
    add(2, '조립 순서 확인', 2, 6, '진행', '기구', '작업성 검토');
    add(1, '품질', 3, 20, '진행', '품질');
    add(2, '신뢰성 시험 계획 승인', 1, 4, '대기', '품질', '시험 항목 결정 필요', true);
    add(2, '낙하 시험', 8, 5, '진행', '품질', '포장 상태로 진행');
    add(0, 'ES', 35, 30, '진행');
    add(1, '시작품 제작', 36, 15, '진행', '기구');
    add(1, '고객 평가', 52, 10, '진행', '품질');
    const pm = {
        고객사: 'DEMO>SAMPLE 32', 프로젝트명: 'SAMPLE 32', 인치: '32.0', 팀: '개발3팀', 개발팀: '개발3팀', 모델명: 'DEM320A',
        고객모델명: 'SAMPLE-32', KTKPN: '990001', KTK모델명: 'DEM320A', 프로젝트담당자: DEMO_USER.name,
        회로담당자: '이회로', 기구담당자: '박기구', 펌웨어담당자: '최펌웨', 품질담당자: '정품질'
    };
    return {
        globalData: rows, changeLogs: [], colIdx, filterColumns: [], projectMeta: pm,
        tabData: { themeColor: '', summary: {} },
        distributions: [], scheduleBaselines: [], aiLearning: [], topicProfile: null, qaQuestionFreq: []
    };
}

export function demoFiles(now) {
    const p = demoProject(now), pm = p.projectMeta;
    return {
        ['개발3팀/' + DEMO_FILE]: JSON.stringify(p),
        'App_Config/nas_id_map.json': JSON.stringify({ v: 1, map: { [DEMO_ID]: '개발3팀/' + DEMO_FILE } }),
        'App_Config/project_index.json': JSON.stringify({ projects: [{ drive_file_id: DEMO_ID, file_name: DEMO_FILE, customer: pm.고객사, model: pm.모델명, assignee: pm.프로젝트담당자, team: pm.팀, keywords: ['SAMPLE-32'], completed: false, updated_at: new Date().toISOString() }] })
    };
}
