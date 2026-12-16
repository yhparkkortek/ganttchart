import { runScene } from './studio.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
const go = (S, sel, ms = 1) => S.ev(`__find(${JSON.stringify(sel)}).scrollIntoView({ block: 'center' }); void 0`);
await runScene({
    no: '3-1',
    acts: [
        [[.1, S => S.click(side('summary'))]],
        [[.0, S => S.zoom('#sum-milestone-body', 1.55)], [.18, S => S.box('#sum-milestone-body')], [.4, async S => { await S.box(); await S.click('#tab-summary input[data-stage="ProtoEnd"], #tab-summary input[data-stage="ESStart"][data-field="actualDate"]'); }], [.62, S => S.click('#calendar-popup *||12')]],
        [[.0, async S => { await S.zoom(); await S.point('#sum-content-scroll'); await S.scroll('#sum-content-scroll', 1500, 1.4); }], [.2, async S => { await go(S, '#tab-summary h3||멤버-1'); await S.zoom('#tab-summary h3||멤버-1', 1.5); }], [.4, S => S.box('#tab-summary .concept-section||멤버-1')]],
        [[.0, async S => { await S.box(); await S.zoom(); await go(S, '#tab-summary h3||프로젝트 정보'); }], [.1, S => S.zoom('#tab-summary h3||프로젝트 정보', 1.4)], [.32, async S => { await S.zoom(); await go(S, '#sum-h3-materials'); await S.zoom('#sum-materials-body-0', 1.5); }], [.5, S => S.box('#sum-materials-body-0')]]
    ]
});
