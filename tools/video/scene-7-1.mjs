import { runScene } from './studio.mjs';
import { flow, list, title } from './slides.mjs';
const DAY = [['🌅', '아침', '상황판 보기'], ['☀️', '낮', '보관함 대기 정리'], ['🌇', '퇴근 전', '일일 노트 쓰기'], ['📅', '금요일', '주간 정리 만들기']];
const CHK = [['백엔드가 켜져 있나요?', '작은 검은 창(kortek_backend)이 떠 있어야 합니다'], ['로그인되어 있나요?', '설정 ▸ 로그인 · 저장소에서 확인합니다'], ['AI 하루 한도를 넘지 않았나요?', 'AI 만 안 될 때 — 하루가 지나면 다시 쓸 수 있습니다']];
const day = on => flow('이렇게 써 보세요', DAY, { on });
const FIX = on => flow('지금도 계속 고치는 중입니다', [['🐛', '문제 기록', '사용 중 겪은 일'], ['🔍', '원인 확인', '기록을 모아 점검'], ['🔧', '수정 · 시험', '실제 화면으로 확인'], ['🚀', '배포', '새로고침하면 적용']], { on, note: '화면이 이 영상과 조금 다를 수 있습니다' });
await runScene({
    no: '7-1',
    setup: S => S.slide(day([])),
    acts: [
        [[.12, S => S.slide(day([0]))], [.35, S => S.slide(day([1]))], [.6, S => S.slide(day([2]))], [.8, S => S.slide(day([3]))]],
        [[.0, S => S.slide(list('잘 안 될 때 먼저 확인할 세 가지', CHK, 0))], [.3, S => S.slide(list('잘 안 될 때 먼저 확인할 세 가지', CHK, 1))], [.5, S => S.slide(list('잘 안 될 때 먼저 확인할 세 가지', CHK, 2))], [.72, S => S.slide(list('잘 안 될 때 먼저 확인할 세 가지', CHK, 3))]],
        [[.0, S => S.slide(FIX([]))], [.25, S => S.slide(FIX([0, 1]))], [.45, S => S.slide(FIX([2]))], [.55, S => S.slide(FIX([3]))], [.85, S => S.slide(FIX([0, 1, 2, 3]))]],
        [[.0, async S => { await S.slide(''); await S.click('body *||AI 문답||span'); }], [.4, S => S.click('#gantt-qa-modal button||도구')], [.65, S => S.box('body button||바로 기록하기')]],
        [[.0, S => S.box()], [.02, S => S.slide(title('KORTEK PM', 'STELLAR 프로젝트를 열어 직접 눌러 보세요'))]]
    ], rest: { 3: .5, 4: 1.5 }
});
