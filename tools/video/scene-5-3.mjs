import { runScene } from './studio.mjs';
import { ask as ask0, openQa, M } from './qa-setup.mjs';
// 물을 때는 입력칸까지, 답이 나오면 답을 크게
const ask = async (S, q) => { await S.zoom(M, 1.16, .3); await ask0(S, q); await S.zoom(M, 1.42, .4); };
const chip = t => `${M} button||${t}`;
await runScene({
    no: '5-3',
    setup: async S => { await openQa(S); const cap = S.cap; S.cap = t => cap(t, 17); },   // 자막은 왼쪽에 — 답과 단추를 가리지 않게
    acts: [
        [[.2, S => ask(S, '내 상황판')]],
        [[.0, S => ask(S, '이번 주 시작 업무')], [.55, S => ask(S, '위 표에서 ME 것만')]],
        [[.0, S => ask(S, '#G10 메일 원문 요약')]],
        [[.0, S => ask(S, '고객사에서 요청받은 업무 보여줘')], [.36, S => S.click(chip('커넥터 변경 검토 회신'))], [.48, S => S.click(chip('7일 후'))], [.58, S => S.click(chip('09:00'))], [.68, S => S.click(`${M} button||매일`)], [.78, S => S.click(chip('1주 동안'))], [.88, S => S.box(chip('등록'))]],
        [[.0, async S => { await S.box(); await ask(S, '막힌 프로젝트 뭐야'); }]],
        [[.0, S => ask(S, '다음 마일스톤 언제야')], [.5, S => S.scroll(M, 520, 1)]],
        [[.0, S => ask(S, 'DEMO-12 지금 상태')]],
        [[.0, S => ask(S, '오늘 보고 초안')]]
    ], rest: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1.2, 7: 1, 8: 1 }
});
