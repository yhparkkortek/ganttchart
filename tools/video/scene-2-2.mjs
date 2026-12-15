import { runScene } from './studio.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
await runScene({
    no: '2-2',
    setup: S => S.ev(`globalData.forEach(r => { if (r) r._wbsCollapsed = false; }); renderTable(globalData); applyFilters(); window.startNewProject = () => { closeAllTopbarMenus(); _npwOpen(); }; void 0`),
    acts: [
        [[.02, S => S.click('#file-menu-btn')], [.16, S => S.click('#drive_load_btn')], [.3, async S => { await S.click('input[placeholder*="검색"]'); await S.zoom('input[placeholder*="검색"]', 1.9); await S.type('kiosk'); }], [.62, async S => { await S.zoom(); await S.click('#drive-file-modal *||DEMO_KIOSK_55.0'); }]],
        [[.0, S => S.click('#file-menu-btn')], [.16, S => S.click('#new-project-btn')], [.34, S => S.zoom('#npw-unit-select', 1.9)], [.5, S => S.click('#npw-next')], [.88, async S => { await S.click('#npw-modal button||✕'); await S.zoom(); }]],
        [[.0, S => S.click('#sheet-tabs-bar span||DEMO_SAMPLE')], [.2, S => S.click(side('briefspec'))], [.46, async S => { await S.zoom('#tab-briefspec .unit-cycle-btn', 1.8); await S.click('#tab-briefspec .unit-cycle-btn'); }], [.78, S => S.click('.row-action-popup *||LOWER')]],
        [[.0, async S => { await S.zoom('#current-project-filename', 1.8); await S.point('#current-project-filename'); await S.box('#current-project-filename'); }]]
    ]
});
