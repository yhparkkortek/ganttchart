import { runScene } from './studio.mjs';
// 요약 답은 미리 정해 두고, 근거 번호만 앱이 보낸 사실 목록에서 찾아 붙인다(없는 번호면 앱이 그 문장을 버린다)
const AI = `window.__ai = p => { const g = k => { const m = String(p).split('\\n').find(l => /^- #G/.test(l) && l.includes(k)); return m ? [m.match(/#G\\d+/)[0]] : []; };
  return JSON.stringify({ items: [['결정·요청', '2차 샘플 수량을 6대에서 8대로 늘려 달라는 요청 — 회의에서 확정 필요', '2차 샘플 자재'], ['할 일', '추가 2대분의 자재 확보 여부 확인', '2차 샘플 자재'], ['결정·요청', '전원 커넥터를 잠금형으로 바꿀지 결정 필요', '커넥터 변경 검토'], ['할 일', '대체 커넥터 후보와 일정을 정리해 회신', '커넥터 변경 검토'], ['막힌 일', '전원 커넥터 체결력 부족 이슈가 아직 열려 있음', 'DEMO-12'], ['한 일', '화면 우측 하단 빛샘 원인 확인 진행 중', 'DEMO-11'], ['막힌 일', '터치 초기화 시간 지연 이슈가 아직 열려 있음', 'DEMO-9']].map(([a, b, k]) => ({ 분류: a, 내용: b, 근거: g(k) })) }); }; void 0`;
await runScene({
    no: '5-6',
    setup: async S => { await S.ev(AI); await S.ev(`switchTab('gantt'); void 0`); },
    acts: [
        [[.0, S => S.click('body *||프로젝트 리뷰||span')], [.4, async S => { await S.click('#pv-box button||이번달'); }], [.65, S => S.box('#pv-box table')]],
        [[.0, async S => { await S.box(); await S.click('#ps-page-gen-btn'); }], [.55, async S => { for (let i = 0; i < 20 && !await S.ev(`!!__find('#pv-box *||회의에서 정할 것')`); i++) await S.hold(.2); await S.zoom('#pv-box *||회의에서 정할 것', 1.4); }], [.85, async S => { await S.zoom(); }]],
        [[.0, async S => { await S.ev(`(() => { const a = [...document.querySelectorAll('#pv-box a, #pv-box [onclick]')].filter(e => /_psGoFact/.test(e.getAttribute('onclick') || '') && e.offsetWidth && /^#/.test(e.innerText.trim())); if (a[0]) { a[0].id = 'demo-fact'; a[0].scrollIntoView({ block: 'center' }); } })(); void 0`); await S.hold(.3); await S.zoom('#demo-fact', 1.5); await S.box('#demo-fact'); }], [.35, async S => { await S.box(); await S.zoom(); await S.click('#demo-fact'); }]]
    ], rest: { 1: 1.5, 2: 1.5 }
});
