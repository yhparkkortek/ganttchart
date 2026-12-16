import { runScene, sleep } from './studio.mjs';
import { fillSpec } from './demo-product.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`, tab = '#tab-briefspec';
await runScene({
    no: '3-3',
    setup: async S => { await S.ev(`switchTab('briefspec'); void 0`); await sleep(2000); await S.ev(fillSpec()); await S.ev(`switchTab('gantt'); void 0`); await S.ev(`tabData.startSimilarDismissed = true; void 0`); },
    acts: [
        [[.0, S => S.click(side('briefspec'))], [.35, S => S.scroll(`${tab} .pd-paper`, 900, 1.6)], [.75, S => S.scroll(`${tab} .pd-paper`, -900, 1)]],
        [[.0, S => S.click('#bs-matfill-btn')], [.2, async S => { await S.ev(`document.querySelectorAll('#tab-briefspec .pd-paper').forEach(e => e.scrollIntoView()); void 0`); }], [.22, S => S.zoom(`${tab} tr||Touch Interface`, 1.6)], [.35, S => S.box(`${tab} tr||Touch Controller`, `${tab} tr||Touch Voltage`)], [.78, S => S.box()]],
        [[.0, async S => { await S.zoom(); await S.click('#bs-resolution-btn'); }], [.18, S => S.zoom('#respick-box', 1.25)], [.26, async S => { await S.click('#respick-q'); await S.type('1080', .1); await S.hold(.5); }], [.42, S => S.click('#respick-body tbody tr||1920×1080@60||td:nth-child(5) input')], [.5, S => S.click('#respick-body tbody tr||1920×1080@60||td:nth-child(6) input')], [.7, S => S.box('#respick-bar button||EDID')]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.ev(`document.getElementById('respick-overlay').style.display = 'none'; void 0`); await S.click(side('document')); }], [.2, S => S.ev(`_docPick('model-spec'); void 0`)], [.4, async S => { await S.ev(`__find('#doc-page-body tr||Uniformity').scrollIntoView({ block: 'center' }); void 0`); await S.zoom('#doc-page-body tr||Uniformity', 1.6); }], [.5, S => S.box('#doc-page-body tr||Uniformity')]]
    ]
});
