import { runScene, sleep } from './studio.mjs';
import { demoGerberZip } from './demo-product.mjs';
import { flow } from './slides.mjs';
const A = k => `#bomplace-overlay [data-bp-act="${k}"]`;
const spin = async (S, dx, dy, sec) => { const r = await S.rect('#bp-right canvas'); await S.dragXY(r.x + r.w * .5 - dx / 2, r.y + r.h * .5 - dy / 2, r.x + r.w * .5 + dx / 2, r.y + r.h * .5 + dy / 2, sec); };
await runScene({
    no: '3-9',
    setup: async S => { await S.ev(`switchTab('elecparts'); _switchElecView('adbd'); void 0`); await sleep(1500); await S.ev(`__find('[data-pcbv-hdr="adbd"]').click(); void 0`); await sleep(1500); await S.ev(`document.getElementById('bomplace-max').click(); void 0`); await S.upload('#bp-file', 'DEMO-AD100_GERBER.zip', demoGerberZip()); await sleep(5000); await S.stepClock(); },
    acts: [
        [[.0, S => S.click(A('pcb-3d'))], [.35, S => spin(S, 300, 120, 1.6)], [.65, S => spin(S, 220, -40, 1.4)]],
        [[.0, S => S.click('#bp-right button||치수')], [.2, S => S.zoom('#bp-right *||부품 3D 파일 한꺼번에', 1.8)], [.3, S => S.box('#bp-right *||어림')], [.6, S => S.box()]],
        [[.0, async S => { await S.zoom(); await S.point('#bp-right button||STEP'); }], [.1, S => S.box('#bp-right button||STEP')], [.45, async S => { await S.box(); await S.slide(flow('기구 설계로 이어지기', [['🔌', '앱의 3D 보드', '거버 + BOM'], ['📦', 'STEP 파일', '조립 정보 포함'], ['🛠️', '기구 설계 프로그램', '간섭 검토']], { note: '검토 전에 주황색(어림) 치수를 확인하세요' })); }]]
    ], rest: { 1: 1, 2: 1 }
});
