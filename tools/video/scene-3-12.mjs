import fs from 'node:fs';
import { runScene, sleep } from './studio.mjs';
import { fillSpec } from './demo-product.mjs';
import { labelRoutes, labelArt } from './label-setup.mjs';
import { paper } from './slides.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`, art = '#doclabelart-overlay', page = '#doc-page-body';
const move = async (S, sel, fx, fy, sec = 1) => { const a = await S.rect(sel), r = await S.rect('#doclabelart-img'); await S.dragXY(a.x + a.w / 2, a.y + a.h / 2, r.x + r.w * fx, r.y + r.h * fy, sec); };
await runScene({
    no: '3-12',
    routes: (r, q) => { if (r === '/doc/label-spec-xlsx') { fs.writeFileSync('video-out/work/label-body.json', JSON.stringify(q)); return { ok: false, error: '데모' }; } return labelRoutes(r); },
    setup: async S => {
        await labelArt(S);
        await S.ev(`window.prompt = () => 'D32A2651V00001'; new MutationObserver(() => { const m = document.getElementById('doc-label-note-quickpick'); if (m) [...m.children].forEach(e => { if (/VENDOR/.test(e.innerText || '')) e.style.display = 'none'; }); }).observe(document.body, { childList: true, subtree: true }); switchTab('briefspec'); void 0`);
        await sleep(2000); await S.ev(fillSpec()); await S.ev(`collectTabData(); mcSwitchUnit('LOWER'); void 0`); await sleep(1200); await S.ev(fillSpec({ 'LCD Monitor': '24V 2.1A' })); await S.ev(`collectTabData(); mcSwitchUnit('UPPER'); switchTab('document'); void 0`); await sleep(1200);
        await S.ev(`_docPick('sample-report'); void 0`); await sleep(800);
    },
    acts: [
        [[.0, S => S.click('#doc-form-trigger')], [.45, S => S.click('.row-action-popup *||라벨사양서')]],
        [[.0, S => S.click(`${page} a||라벨 추가`)], [.2, async S => { await S.zoom(`${page} [data-doc-litem="0|code"]`, 1.6); await S.click(`${page} [data-doc-litem="0|code"]`); await S.type('770951', .1); await S.key('Tab', 'Tab', 9); }], [.6, S => S.click(`${page} button[title*="코드로 도안"]`)]],
        [[.0, async S => { await S.ev(`(() => { const it = _docDataOf('label-spec').labelItems[0]; it.size = '75 X 47'; it.position = '후면 커버'; _docRender(); })(); void 0`); await S.hold(.3); await S.click(`${page} a||미리보기`); }], [.25, S => S.click(`${page} img[onclick*="PickImage"]`)], [.55, async S => { await S.zoom(); await S.click(`${page} a||크게 보기`); }]],
        [[.0, S => S.zoom('#doclabelart-img', 1.7)], [.1, S => S.click(art + ' a||표시 추가')], [.3, S => S.click('#doc-label-note-quickpick *||고객 모델명')], [.4, S => S.click('#doc-label-note-quickpick *||정격')], [.5, S => S.click('#doc-label-note-quickpick *||개별 표시')], [.65, S => move(S, '[data-note-text][data-note-idx2="0"]', .42, .3)], [.85, S => move(S, '[data-note-text][data-note-idx2="1"]', .42, .41)]],
        [[.0, S => S.click(art + ' a||바코드 추가')], [.25, S => move(S, '[data-code-wrap][data-code-kind="barcode"]', .3, .75)], [.55, S => S.click(art + ' a||QR 추가')], [.75, S => move(S, '[data-code-wrap][data-code-kind="qr"]', .794, .74)]],
        [[.0, async S => { await S.zoom(); await S.ev(`_docLabelArtModalClose(); __find('${page} a||크게 보기').scrollIntoView({ block: 'center' }); void 0`); await S.zoom(`${page} a||크게 보기`, 1.5); await S.hold(1); }], [.3, async S => { await S.zoom(); await S.click('#doc-unit-trigger'); }], [.42, S => S.click('.row-action-popup *||LOWER')], [.55, async S => { await S.click(page + ' *||UPPER · PROTO A'); await S.hold(.8); await S.ev(`(__find('${page} a||크게 보기') || document.body).scrollIntoView({ block: 'center' }); void 0`); await S.zoom(`${page} a||크게 보기`, 1.5); }]],
        [[.0, async S => { await S.zoom(); await S.ev(`mcSwitchUnit('UPPER'); (async () => { const b = await (await fetch('http://127.0.0.1:5000/doc/get?folder=tmp&name=product.png')).blob(); await _docLabelAttachUploadApply('label-spec', 'product', 'all', new File([b], 'product.png', { type: 'image/png' })); })(); void 0`); await S.hold(2); await S.zoom(`${page} img[data-attach-img]`, 1.3); }], [.25, S => S.click(`${page} a[onclick*="_docLabelAttachArm"]`)], [.35, async S => { const r = await S.rect(`${page} img[data-attach-img]`); await S.clickXY(r.x + r.w * .72, r.y + r.h * .66); }], [.5, async S => { await S.zoom(); await S.click('#tab-document button||원본저장'); }], [.65, async S => { await S.slide(paper('라벨사양서 — 회사 양식 그대로', 'video-out/work/label-orig.png')); }]]
    ], rest: { 4: 1, 5: 1, 6: 1.5 }
});
