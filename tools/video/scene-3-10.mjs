import { runScene } from './studio.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
await runScene({
    no: '3-10',
    setup: S => S.ev(`mcSwitchRevision('R2'); void 0`),
    acts: [
        [[.0, S => S.click(side('mctable'))], [.4, S => S.zoom('#mctable-body', 1.3)]],
        [[.0, async S => { await S.zoom(); await S.click('#px-import-mctable'); }], [.3, S => S.ev(`(() => {   // 예시 엑셀 — 앱의 진짜 파서가 읽는다
            const rows = [[], ['', 'MODEL : SAMPLE 32 LOWER'], [], [], [], ['', 'TYPE', 'ITEM', 'GROUP', 'P/N', 'Specification', 'Cost', 'NRE', 'Cost', 'NRE', 'Note'], ...tabData.mcRevisions.R1.map(r => ['', r.type, r.item, '', r.pn, r.spec, +r.protoCost, '', +r.mpCost, '', ''])];
            const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'R1');
            _mcOpenImportPicker(_mcScanWorkbook(wb, 'DEMO_SAMPLE32_MC Table_R01.xlsx')); })(); void 0`)], [.45, S => S.zoom('body *||M.C 불러오기', 1.7)]],
        [[.0, async S => { await S.zoom(); await S.ev(`_mcImpClose(); void 0`); await S.click('#mc-rev-cycle-btn'); }], [.45, async S => { await S.key('Escape', 'Escape', 27); await S.ev(`document.querySelectorAll('.row-action-popup').forEach(e => e.style.display = 'none'); void 0`); await S.point('#mc-add-rev-btn'); await S.box('#mc-add-rev-btn'); }]],
        [[.0, async S => { await S.box(); await S.click('#mc-rev-cycle-btn'); }], [.15, S => S.click('.row-action-popup *||VS')], [.4, S => S.zoom('#tab-mctable tr||ELEC SUBTOTAL', 1.4)]]
    ], rest: { 4: 2 }
});
