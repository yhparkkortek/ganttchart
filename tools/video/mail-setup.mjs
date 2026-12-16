// 메일 장면 준비 — 지어낸 메일과, 그 메일에 대한 미리 정한 AI 답
import { demoFiles } from './demo-data.mjs';
const p2 = n => String(n).padStart(2, '0');
export const day = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const MAIL = () => `제목: [DEMO SAMPLE 32] 전면 커버 간섭 확인 및 도면 개정 요청
보낸사람: 정협력 <partner@demo.example>
받는사람: 김데모 <demo@demo.example>
날짜: ${day(0)} 09:12

안녕하세요, 데모기구 정협력입니다.

SAMPLE 32 초도 조립에서 전면 커버와 패널 브라켓이 0.4mm 간섭되는 것을 확인했습니다.
조립은 가능하지만 커버 윗면에 눌림 자국이 남습니다.

브라켓 높이를 0.5mm 낮추는 안을 제안드립니다.
도면을 ${day(2)}까지 개정해 주시면 다음 주 수요일에 수정 시료를 보내 드리겠습니다.

감사합니다.`;
export const ANSWER = () => ({ 업무명: '전면 커버 간섭 도면 개정', 시작일: day(0), 완료일: day(2), 상태: '진행', 개발단계: 'ES', 담당구분: '기구', 상세내용: `[도면개정] [정협력 → 김데모] ${day(0).slice(5)}\n[핵심내용]초도 조립에서 전면 커버와 패널 브라켓이 0.4mm 간섭, 커버 윗면 눌림 자국 발생\n[To do]${day(2).slice(5)}까지 브라켓 높이 0.5mm 낮춘 도면 개정본 송부\n[문제점]전면 커버와 브라켓 0.4mm 간섭으로 외관 눌림\n[대책]브라켓 높이 0.5mm 하향 후 수정 시료로 재확인`, wbs레벨: 4, 마감일임박도: 20, 업무영향도: 10 });
/** 보관함 카드 — 자동배치 2장 · 대기 2장 */
export const inboxJs = () => {
    const idx = JSON.parse(demoFiles()['App_Config/project_index.json'] || '{}').projects, main = idx[0], a = idx[1], b = idx[2];
    const card = (name, subj, from, body, d, cands, status, basis) => ({ name, subj, from, body, d, cands, status, basis });
    const L = [
        card('커넥터 납기 회신', '[SAMPLE 32] 커넥터 납기 회신', '강부품', '커넥터 2종 납기가 다음 주 목요일로 확정되었습니다. 수량 200개입니다.', 4, [main], '자동배치됨', '고유 식별자: SAMPLE 32'),
        card('신뢰성 시험 일정 확인', '[SAMPLE 32] 신뢰성 시험 일정', '윤시험', '고온고습 시험을 이번 주 금요일에 시작합니다. 시료 3대가 필요합니다.', 2, [main], '자동배치됨', '고유 식별자: SAMPLE 32'),
        card('포장 사양 검토 요청', '포장 박스 사양 검토 요청', '정협력', '포장 박스 치수와 완충재 사양을 검토 부탁드립니다. 이번 주 안에 회신 부탁드립니다.', 3, [main, a], '대기', '모델명 없음 — 후보 2곳'),
        card('라벨 문구 변경 확인', '라벨 문구 변경 건', '강부품', '라벨의 원산지 문구가 바뀌었습니다. 적용 모델을 확인 부탁드립니다.', 1, [main, b], '대기', '모델명 없음 — 후보 2곳')
    ];
    return `(() => { const T = window.TaskInbox, L = ${JSON.stringify(L)}; T.isReady = () => true; L.forEach((c, i) => { const raw = { subject: c.subj, sender: c.from + ' <mail@demo.example>', to: '김데모 <demo@demo.example>', cc: '', date: '${day(0)} 0' + (7 + i % 3) + ':20', body2000: c.body, fileName: 'demo_' + i + '.eml', key: 'demo' + i };
        T.add({ 업무명: c.name, 시작일: '${day(0)}', 완료일: '${day(2)}', 상태: '진행', 개발단계: 'ES', 담당구분: '기구', 상세내용: '[메일] [' + c.from + ' → 김데모]\\n[핵심내용]' + c.body.split('. ')[0] + '\\n[To do]' + (c.body.split('. ')[1] || '확인 후 회신'), wbs레벨: 4 }, { source: '메일분석', mailRaw: raw, matchedProject: { status: c.cands.length > 1 ? 'ambiguous' : 'confirmed', candidates: c.cands, extraCandidates: [], confidence: c.cands.length > 1 ? '중' : '상', matchBasis: c.basis, ...(c.cands.length > 1 ? {} : c.cands[0]) } });
        if (c.status !== '대기') T.setStatus(T.load()[0].uid, c.status, { type: '자동배치', target: c.cands[0].file_name, at: new Date().toISOString() }); }); window.updateInboxBadge && updateInboxBadge(); })(); void 0`;
};
