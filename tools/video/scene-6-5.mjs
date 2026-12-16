import { runScene } from './studio.mjs';
import { ask as ask0, openQa, M } from './qa-setup.mjs';
import { sapRoutes, CART, mask, askConfirm, answerOk } from './sys-setup.mjs';
import { flow } from './slides.mjs';
const ask = async (S, q) => { await S.zoom(M, 1.16, .3); await ask0(S, q); await S.zoom(M, 1.42, .4); };
const down = S => S.ev(`(() => { const m = document.querySelector('${M}'); m.scrollTop = m.scrollHeight; })(); void 0`);
const C = '#matcart-modal', HOW = on => flow('SAP 을 대신 조작합니다', [['💬', '부탁', '문답이나 버튼으로'], ['🙋', '확인', '저장 전 사람이 확인'], ['🖥️', 'SAP 자동 조작', '내 PC 의 SAP 창에서'], ['📄', '결과', '번호 · 문서 · 폴더']], { on, note: '도는 동안에는 SAP 창을 건드리지 않습니다' });
// 예약·출력은 실제로 몇십 초가 걸린다 — 진행 글이 보일 만큼만 늦춘다
const SLOW = `(() => { const f = window.fetch; window.fetch = async (u, o) => { if (/sap-create-reservation|sap-print-reservation|po-goods-receipt$/.test(String(u))) await new Promise(r => setTimeout(r, 2600)); return f(u, o); }; })(); void 0`;
await runScene({
    no: '6-5', routes: sapRoutes,
    setup: async S => { await mask(S); await openQa(S); await S.ev(SLOW); await S.ev(`document.head.insertAdjacentHTML('beforeend', '<style>#{display:none!important}</style>'); void 0`); await S.ev(`window._mcAdd(${CART[1].slice(0, 2).map(x => JSON.stringify(x)).join(',')}, { qty: 8 }); void 0`); const cap = S.cap; S.cap = t => cap(t, S.capX || 50); await S.slide(HOW([])); },
    acts: [
        [[.2, S => S.slide(HOW([0]))], [.42, S => S.slide(HOW([0, 2]))], [.75, async S => { await S.slide(HOW([0, 2, 3])); S.capX = 17; }]],
        [[.0, async S => { await S.slide(); await ask(S, '770312 재고수량 확인해줘'); }], [.5, S => ask(S, '770312 사용처 조회해줘')]],
        [[.0, S => ask(S, '770312, 770421 승인원 다운로드 해줘')], [.7, S => S.box(`${M} button||폴더 열기`)]],
        [[.0, async S => { await S.box(); await ask(S, '770312'); }], [.28, async S => { await S.click(`${M} tr||CONNECTOR POWER 4P LOCK||td`); await S.hold(.5); await down(S); }], [.45, S => S.click(`${M} button||담기`)], [.75, async S => { await S.zoom(undefined, 1, .3); await S.ev(`document.querySelector('#gantt-qa-modal').style.display = 'none'; window._mcOpen(); void 0`); await S.zoom(C + ' table', 1.4, .4); }]],
        [[.0, async S => { await S.click('#mc-aufnr'); await S.type('DEMO26', .06); await S.key('Tab', 'Tab', 9); await S.hold(.2); await S.click(`${C} button[onclick*="_mcFindOrder"]`); await S.hold(.6); await S.click('#mc-order-results *||SAMPLE 32 개발'); }], [.42, async S => { await S.click('#mc-kostl'); await S.type('D300', .06); await S.ev(`(() => { const s = document.querySelector('#mc-purpose'); s.selectedIndex = 1; s.dispatchEvent(new Event('change', { bubbles: true })); })(); void 0`); }], [.62, async S => { for (const i of [0, 1]) { const q = `${C} tbody tr:nth-child(${i + 1}) td:last-child input`; await S.click(q, .4); await S.type(CART[i][3], .03); await S.key('Tab', 'Tab', 9); } }]],
        [[.0, async S => { await S.zoom(undefined, 1, .4); await askConfirm(S, () => S.click('#matcart-submit')); }], [.4, async S => { await answerOk(S); await S.click('#matcart-submit'); }], [.62, S => S.zoom('#matcart-status', 1.5, .5)]],
        [[.0, async S => { await S.zoom(undefined, 1, .3); await S.ev(`document.querySelector('${C}').style.display = 'none'; document.querySelector('#gantt-qa-modal').style.display = ''; openGanttQaModal(); void 0`); await ask(S, '9900012345 입고 처리해줘'); await S.hold(2.4); await down(S); S.capX = 50; }]],
        [[.0, async S => { await S.zoom(undefined, 1, .2); await S.slide(HOW([1])); }], [.5, S => S.slide(HOW([2]))]]
    ], rest: { 2: 1, 3: .8, 4: .8, 5: .6, 6: 5, 7: 1.5 }
});
