import fs from 'node:fs';
import { runScene, sleep } from './studio.mjs';
import { openBoard, A, item, spin, until, wait3d, maximize, exportStep, stepBytes } from './real-setup.mjs';
let R;
await runScene({
    no: '3-10', real: 'board',
    setup: async S => { R = await openBoard(S, 'board'); await S.ev(`document.querySelector('${A('pcb-3d')}').click(); void 0`); await wait3d(S); await S.ev(`__find('#bp-right button||도면 보기').click(); void 0`); await sleep(1500); await S.stepClock(); },
    acts: [
        [[.0, async S => { await S.click(A('pcb-3d')); await sleep(6000); }], [.3, S => spin(S, 420, 60, 2)], [.65, S => spin(S, 260, -90, 1.8)]],
        [[.1, S => S.click(item(R.code3d))]],
        [[.0, S => S.click('#bp-right button||치수')], [.2, S => S.zoom('#bp-right *||부품 3D 파일 넣기', 1.8)], [.4, S => S.box('#bp-right *||3D 파일이 필요한 부품')], [.75, S => S.box()]],
        [[.0, async S => { await S.zoom(); await S.ev(`__find('#bp-right button||치수').click(); void 0`); await S.click('#bp-right button||STEP'); await S.hold(.5); await exportStep(S, () => S.click('body *||화면과 같은 모양')); }]],
        [[.0, async S => {
            const b = await stepBytes(S); fs.writeFileSync('video-out/work/board.step', b);
            await S.ev(`(() => { const c = [...document.querySelectorAll('#bomplace-box button')].find(e => /bomPlacementClose/.test(e.getAttribute('onclick') || '')); c.click(); switchTab('bom'); })(); void 0`); await sleep(1500); await S.hold(.4);
            await S.click('#bom-place-btn'); await sleep(6000); await maximize(S); await S.hold(.5); await S.point('#bomplace-overlay [data-bp-act="upload"]');
            await S.upload('#bp-file', 'BOARD_3D.step', b); await until(S, `/BOARD_3D/.test((document.querySelector('#bomplace-overlay [data-bp-sheet].on, #bomplace-overlay [data-bp-sheet]:last-of-type') || {}).innerText || '') && /부품 \\d{2,}개/.test(document.getElementById('bp-right').innerText)`); await sleep(4000);
        }], [.35, S => spin(S, 110, -70, 1.6)], [.65, S => spin(S, -150, 30, 2)]]
    ], rest: { 1: 1, 2: 1, 3: 1, 4: 1.5, 5: 2 }
});
