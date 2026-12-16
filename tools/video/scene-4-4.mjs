import { runScene } from './studio.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
await runScene({
    no: '4-4',
    acts: [
        [[.0, S => S.click(side('alarm'))], [.45, S => S.zoom('#tab-alarm td||AD 보드 2차', 1.35)], [.55, S => S.box('#tab-alarm tr||AD 보드 2차', '#tab-alarm tr||신뢰성 시험')]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.click('#tab-alarm tr||AD 보드 2차||td:last-child *'); }], [.2, S => S.zoom('#alarm-schedule-modal *||발송 방식', 1.6)], [.4, S => S.box('#alarm-schedule-modal *||알람 시점', '#alarm-schedule-modal *||직접 입력')]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.ev(`document.getElementById('alarm-schedule-modal').style.display = 'none'; void 0`); await S.click('#alarm-view-trigger'); }], [.2, S => S.click('.row-action-popup *||공지')], [.45, S => S.click('#tab-alarm button||공지 등록')]],
        [[.0, async S => { await S.ev(`document.getElementById('notice-modal').style.display = 'none'; void 0`); await S.click('#alarm-view-trigger'); }], [.15, S => S.click('.row-action-popup *||알람')], [.3, S => S.zoom('#tab-alarm *||발송 OFF', 2)], [.4, S => S.box('#tab-alarm *||발송 OFF')]]
    ]
});
