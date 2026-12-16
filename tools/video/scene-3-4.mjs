import { runScene } from './studio.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`, tri = c => `#bom-body tr||${c}||span[onclick*="bomToggleBranch"]`;
await runScene({
    no: '3-4',
    // 조회 단추는 SAP 대신 미리 만든 예시 BOM 을 2초 뒤에 넣는다
    setup: S => S.ev(`(() => { const full = tabData.bomByUnit.UPPER; full.fetchedAt = new Date().toISOString(); delete tabData.bomByUnit.UPPER;
        document.getElementById('bom-fetch-btn').onclick = () => { _bomSetStatus('SAP 조회 중…', ''); setTimeout(() => { tabData.bomByUnit.UPPER = full; _bomSetStatus('', ''); bomRender(); }, 1500); }; })(); void 0`),
    acts: [
        [[.0, S => S.click(side('bom'))], [.28, async S => { await S.ev(`document.getElementById('bom-material').value = ''; void 0`); await S.click('#bom-material'); await S.type('990021', .12); }], [.45, S => S.click('#bom-fetch-btn')]],
        [[.0, S => S.zoom('#bom-body tr||770301', 1.5)], [.12, S => S.click(tri('770301'))], [.38, S => S.click(tri('770301'))], [.6, S => S.click('#tab-bom thead th||Group2')]],
        [[.0, async S => { await S.click('#tab-bom thead th||레벨'); await S.zoom(); }], [.55, S => S.point('#bom-excel-btn')], [.62, S => S.box('#bom-excel-btn')]],
        [[.0, async S => { await S.box(); await S.click('#bom-unit-trigger'); }], [.4, S => S.click('.row-action-popup *||LOWER')], [.6, S => S.zoom('#bom-body tr||LOWER', 1.5)]]
    ], rest: { 4: 1.5 }
});
