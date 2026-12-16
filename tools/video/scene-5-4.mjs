import { runScene } from './studio.mjs';
import { flow, before, pair, list } from './slides.mjs';
const IN = '#gantt-qa-input';
const ask = async (S, q) => { await S.click(IN); await S.type(q, .06); await S.key('Enter', 'Enter', 13); };
const LOOP = on => flow('AI 문답을 키우는 과정', [['🧪', '질문', '개발 AI 가 묻는다'], ['💬', '답변', '앱의 AI 문답'], ['📋', '채점', '원본 자료와 대조'], ['🔧', '보강', '규칙 · 조회 추가']], { on, note: '방향은 사람이 정합니다' });
const LOG = [['입고 예정일', '"입고" 낱말 → 앞으로 들어올 날짜'], ['이어지는 질문', '"그 중 첫 번째" 가 가리키는 줄 찾기'], ['요청받은 업무', '참고 메일과 요청을 가르기'], ['없는 번호', '없으면 없다고 답하기']];
const WAYS = [['AI 끼리의 문답 시험', '개발 AI 가 묻고, 답을 원본 자료와 대조해 채점'], ['사람이 고른 기록', '메일 업무를 어느 프로젝트로 보냈는지'], ['여러분의 문제 기록', '🚩 깃발 · 문제 기록 → 매일 점검']];
const ways = n => list('배우는 길 세 가지 — 지금도 계속', WAYS, n);
await runScene({
    no: '5-4',
    setup: async S => { await S.ev(`window.__ai = () => '커넥터를 잠금형으로 바꿀 때는 세 가지를 확인하세요.\\n\\n1. 보드 쪽 핀 배열과 높이가 같은지\\n2. 하네스 길이와 잠금 방향에 간섭이 없는지\\n3. 정격 전류와 인증 조건을 만족하는지'; switchTab('gantt'); void 0`); await S.slide(LOOP([])); },
    acts: [
        [[.35, S => S.slide(LOOP([0]))], [.7, S => S.slide(LOOP([2]))]],
        [[.0, async S => { await S.slide(''); await S.click('body *||AI 문답||span'); }], [.2, S => ask(S, '막힌 업무 뭐 있어?')], [.6, S => ask(S, '전원 커넥터를 잠금형으로 바꿀 때 주의할 점 알려줘')]],
        [[.0, S => S.slide(pair('답과 원본을 나란히', ['AI 문답의 답', ['커넥터 공급 일정 확인', '마감 12/14 · 막힌 일']], ['원본 — 간트차트', ['커넥터 공급 일정 확인', '마감 12/14 · 막힌 일']], '말이 그럴듯한지가 아니라, 원본과 같은지'))]],
        [[.0, S => S.slide(before('"입고를 기다리는 업무 보여줘"', ['58건', '"입고" 낱말이 든 업무 모두'], ['5건', '앞으로 들어올 날짜가 적힌 업무'], '재현 화면입니다'))]],
        [[.0, S => S.slide(list('개선 장부에서', LOG, 1))], [.15, S => S.slide(list('개선 장부에서', LOG, 2))], [.3, S => S.slide(list('개선 장부에서', LOG, 3))], [.45, S => S.slide(list('개선 장부에서', LOG, 4))], [.75, S => S.slide(LOOP([0, 1, 2, 3]))]],
        [[.0, S => S.slide(ways(0))], [.12, S => S.slide(ways(1))], [.25, S => S.slide(ways(2))], [.4, S => S.slide(ways(3))], [.72, S => S.slide(LOOP([3]))]],
        [[.0, async S => { await S.slide(''); await S.ev(`(() => { const a = document.querySelectorAll('#gantt-qa-modal button[onclick*="_issueOpenReport"][title]'); a[a.length - 1].id = 'demo-flag'; a[a.length - 1].scrollIntoView({ block: 'center' }); })(); void 0`); await S.hold(.3); await S.zoom('#demo-flag', 1.5); await S.box('#demo-flag'); }], [.4, async S => { await S.box(); await S.zoom(); await S.click('#gantt-qa-modal button||도구'); }], [.6, S => S.box('body button||바로 기록하기')]]
    ], rest: { 1: 1, 3: 1, 5: 1 }
});
