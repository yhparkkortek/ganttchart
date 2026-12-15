import { runScene } from './studio.mjs';
await runScene({
    no: '4-3',
    acts: [
        [[.02, S => S.click('#app-sidebar .sb-item[data-tab="projstatus"]')]],
        [[.1, S => S.click('#tab-planner button||열린 프로젝트')], [.3, S => S.click('.row-action-popup *||모든 프로젝트')], [.5, S => S.click('#tab-planner button||나')], [.6, S => S.click('.row-action-popup *||전체')]],
        [[.0, S => S.zoom('.pj-tl-row||DEMO_SAMPLE_32.0||.pj-tl-track', 1.35)], [.12, S => S.box('.pj-tl-row||DEMO_SAMPLE_32.0||.pj-tl-track')], [.4, S => S.box('.pj-tl-row||DEMO_SAMPLE_32.0||.pj-tl-side')]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.click('.pj-tl-row||DEMO_SAMPLE_32.0||.pj-tl-name'); }], [.5, S => S.click('.pj-tl-detail *||커넥터 공급 일정 확인')]]
    ]
});
