import fs from 'node:fs';
import { runScene, sleep } from './studio.mjs';
import { fillSpec } from './demo-product.mjs';
import { labelArt } from './label-setup.mjs';
import { paper } from './slides.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`, page = '#doc-page-body';
await runScene({
    no: '3-11',
    routes: (r, q) => { if (r === '/doc/model-spec-xlsx') { fs.writeFileSync('video-out/work/model-body.json', JSON.stringify(q)); return { ok: false, error: '데모' }; } return null; },
    setup: async S => { await labelArt(S); await S.ev(`switchTab('briefspec'); void 0`); await sleep(2000); await S.ev(fillSpec()); await S.ev(`matToSpecFillActive(); collectTabData(); switchTab('document'); _docPick('sample-report'); void 0`); await sleep(1500); await S.ev(`switchTab('summary'); void 0`); await sleep(400); },
    acts: [
        [[.0, S => S.click(side('document'))], [.25, S => S.click('#doc-form-trigger')], [.4, S => S.box('.row-action-popup||모델명세서')]],
        [[.0, async S => { await S.box(); await S.click('.row-action-popup *||모델명세서'); await S.hold(.6); }], [.25, S => S.zoom(page + ' table||PART NUMBER', 1.5)], [.5, async S => { await S.zoom(); await S.scroll(page, 900, 1.6); }]],
        [[.0, async S => { await S.ev(`document.querySelector('${page}').scrollTop = 0; void 0`); await S.hold(.3); await S.click(page + ' table||PART NUMBER||input'); await S.zoom('.doc-memo', 1.5); }], [.3, S => S.box('.doc-memo')], [.6, async S => { await S.box(); await S.zoom(); await S.click(page + ' table||PART NUMBER||tr:last-child input, tr:last-child textarea'); await S.type('초도품 기준', .1); await S.key('Tab', 'Tab', 9); }]],
        [[.0, async S => { await S.zoom('.doc-mg-sum', 1.5); await S.box('.doc-mg-sum'); }], [.5, async S => { await S.box(); await S.scroll(page, 700, .6); await S.click('.doc-mg-sum a||직접'); }]],
        [[.0, async S => { await S.zoom(); await S.click(page + ' .doc-ol-item||SAMPLE PICTURE'); await S.hold(.4); }], [.4, async S => { await S.ev(`(async () => { const b = await (await fetch('http://127.0.0.1:5000/doc/get?folder=tmp&name=product.png')).blob(); await window._docAttachAdd('model-spec', 'att_pic_sample', [new File([b], 'product.png', { type: 'image/png' })]); })(); void 0`); await S.hold(1.2); }]],
        [[.0, async S => { await S.ev(`document.querySelector('${page}').scrollTop = 0; void 0`); await S.hold(.4); await S.zoom(page + ' .ss-banner', 1.4); }], [.2, S => S.click(page + ' .ss-banner-fold')], [.4, S => S.box(page + ' *||유사 프로젝트')], [.68, S => S.box()], [.8, S => S.click(page + ' a[onclick*="_ssToggle"]||접기')]],
        [[.0, async S => { await S.zoom(); await S.click('#tab-document button||원본저장'); }], [.35, S => S.slide(paper('모델명세서 — 회사 양식 그대로', 'video-out/work/model-orig.png'))]]
    ], rest: { 3: 1, 4: 1, 6: 1.5 }
});
