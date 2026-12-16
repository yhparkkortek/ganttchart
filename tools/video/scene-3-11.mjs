import fs from 'node:fs';
import { runScene, sleep } from './studio.mjs';
import { openBoard, A, item, spin, wheel, wait3d, exportStep, stepBytes } from './real-setup.mjs';
let R;
await runScene({
    no: '3-11', real: 'led',
    setup: async S => { R = await openBoard(S, 'led'); await S.ev(`document.querySelector('${A('pcb-3d')}').click(); void 0`); await wait3d(S); await S.ev(`__find('#bp-right button||도면 보기').click(); void 0`); await sleep(1500); await S.stepClock(); },
    acts: [
        [[.15, S => S.click(A('layers'))], [.42, S => S.click(A('layers'))], [.55, async S => { await S.click(A('pcb-real')); await sleep(9000); }], [.75, S => S.click('#bomplace-overlay [data-bp-act="pcb-real-side"]||아랫면')]],
        [[.0, S => S.click('#bomplace-overlay [data-bp-act="pcb-real"]||도면 보기')], [.5, S => S.zoom('#bp-right span||맞음', 1.6)], [.65, S => S.box('#bp-right span||맞음')], [.97, S => S.box()]],
        [[.0, async S => { await S.zoom(); await S.click(item(R.codes[0])); }], [.4, S => S.box('#bp-right *||곳이 도면과 자동으로 맞았습니다')]],
        [[.0, async S => { await S.box(); await S.click(A('pcb-3d')); await sleep(5000); await wheel(S, -700); }], [.35, S => spin(S, 150, -50, 1.8)], [.65, S => spin(S, -230, 20, 2)]],
        [[.0, async S => { await S.click('#bp-right button||STEP'); await S.hold(.5); await exportStep(S, () => S.click('body *||화면과 같은 모양')); fs.writeFileSync('video-out/work/led.step', await stepBytes(S)); }], [.6, S => spin(S, 130, -10, 2)]]
    ], rest: { 2: .5, 3: 1, 4: 1.5, 5: 2 }
});
