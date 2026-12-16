import fs from 'node:fs';
import { runScene, sleep, docs } from './studio.mjs';
import { REAL } from './real.mjs';
import { until } from './real-setup.mjs';
import { paper } from './slides.mjs';
// 실제 라벨 도안 · 실제 모델 값 · 실제 제품 도면으로 찍는다. 코드·파일 이름은 video-out/real.json 에만
const R = REAL('mech'), L = R.label, art = '#doclabelart-overlay', page = '#doc-page-body', BIG = `${page} a||크게 보기`;
// 제품 도면은 표제란의 사람 이름을 지운 사본(저장소 밖)으로
docs.set('tmp/product.png', fs.readFileSync('video-out/work/product-real.png'));
const move = async (S, sel, fx, fy, sec = 1) => { const a = await S.rect(sel), r = await S.rect('#doclabelart-img'); await S.dragXY(a.x + a.w / 2, a.y + a.h / 2, r.x + r.w * fx, r.y + r.h * fy, sec); };
const note = i => `[data-note-text][data-note-idx2="${i}"]`;
await runScene({
    no: '3-14', real: 'mech',
    routes: (r, q) => { if (r === '/doc/label-spec-xlsx') { fs.writeFileSync('video-out/work/label-body.json', JSON.stringify(q)); return { ok: false, error: '촬영' }; } return null; },
    setup: async S => {
        await S.ev(`window.prompt = () => ${JSON.stringify(L.serial)}; mcSwitchUnit(${JSON.stringify(R.unit)}); switchTab('document'); void 0`); await sleep(1500);
        await S.ev(`_docPick('model-spec'); void 0`); await sleep(1000);
    },
    acts: [
        [[.0, S => S.click('#doc-form-trigger')], [.45, S => S.click('.row-action-popup *||라벨사양서')]],
        [[.0, S => S.click(`${page} a||라벨 추가`)], [.2, async S => { await S.zoom(`${page} [data-doc-litem="0|code"]`, 1.6); await S.click(`${page} [data-doc-litem="0|code"]`); await S.type(L.code, .1); await S.key('Tab', 'Tab', 9); await S.hold(1); }], [.6, S => S.click(`${page} button[title*="코드로 도안"]`)]],
        [[.0, async S => { await until(S, `__find('${page} a||미리보기')`); await S.ev(`(() => { const it = _docDataOf('label-spec').labelItems[0]; it.size = ${JSON.stringify(L.size)}; it.position = ${JSON.stringify(L.position)}; _docRender(); })(); void 0`); await S.hold(.3); await S.zoom(`${page} a||미리보기`, 1.6); await S.click(`${page} a||미리보기`); await until(S, `__find('${page} img[onclick*="PickImage"]')`); }], [.3, S => S.click(`${page} img[onclick*="PickImage"]`)], [.55, async S => { await S.zoom(); await S.click(BIG); }]],
        [[.0, async S => { await S.click(art + ' a||표시 추가'); }], [.28, async S => { for (const k of ['MODEL', 'Power rating', '제조사', '주소']) await S.click(`#doc-label-note-quickpick [data-qp-row-id="${k}"]`, .3); await S.click('#doc-label-note-quickpick *||개별 표시', .4); await S.ev(`(() => { const c = ${JSON.stringify(L.code)}, n = _docLabelNotesCache[c]; n[2].wem = 14.5; n.forEach((_, i) => { window._docLabelActiveNote = { code: c, idx: i }; for (let k = 0; k < 3; k++) _docLabelNoteFontAdjust(c, -1); }); })(); void 0`); await S.zoom('#doclabelart-img', 1.5); await move(S, note(0), .35, .262, .5); await move(S, note(1), .322, .302, .5); await move(S, note(2), .41, .414, .5); await move(S, note(3), .58, .342, .5); }]],
        [[.0, S => S.click(art + ' a||바코드 추가')], [.25, S => move(S, '[data-code-wrap][data-code-kind="barcode"]', .34, .56)], [.55, S => S.click(art + ' a||QR 추가')], [.75, S => move(S, '[data-code-wrap][data-code-kind="qr"]', .85, .52)]],
        [[.0, async S => { await S.zoom(); await S.ev(`_docLabelArtModalClose(); __find('${BIG}').scrollIntoView({ block: 'center' }); void 0`); await S.zoom(BIG, 1.5); await S.hold(1); }], [.3, async S => { await S.zoom(); await S.click('#doc-unit-trigger'); }], [.42, S => S.click(`.row-action-popup *||${L.unit2}`)], [.55, async S => { await S.click(`${page} a||${R.unit}, ${page} button||${R.unit}`).catch(() => S.click(page + ' *||' + R.unit)); await S.hold(.8); await S.ev(`(__find('${BIG}') || document.body).scrollIntoView({ block: 'center' }); void 0`); await S.zoom(BIG, 1.5); }]],
        [[.0, async S => { await S.zoom(); await S.ev(`mcSwitchUnit(${JSON.stringify(R.unit)}); (async () => { const b = await (await fetch('http://127.0.0.1:5000/doc/get?folder=tmp&name=product.png')).blob(); await _docLabelAttachUploadApply('label-spec', 'product', 'all', new File([b], 'product.png', { type: 'image/png' })); })(); void 0`); await S.hold(2); await S.zoom(`${page} img[data-attach-img]`, 1.3); }], [.25, S => S.click(`${page} a[onclick*="_docLabelAttachArm"]`)], [.35, async S => { const r = await S.rect(`${page} img[data-attach-img]`); await S.clickXY(r.x + r.w * .84, r.y + r.h * .5); }], [.5, async S => { await S.zoom(); await S.click('#tab-document button||원본저장'); }], [.65, async S => { await S.slide(paper('라벨사양서 — 회사 양식 그대로', 'video-out/work/label-orig.png')); }]]
    ], rest: { 4: 2, 5: 1, 6: 1.5 }
});
