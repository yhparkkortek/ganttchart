import { runScene } from './studio.mjs';
import { demoGerberZip } from './demo-product.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
await runScene({
    no: '3-8',
    setup: S => S.ev(`switchTab('elecparts'); _switchElecView('adbd'); void 0`).then(() => S.ev(`switchTab('gantt'); void 0`)),
    acts: [
        [[.0, S => S.click(side('elecparts'))], [.62, S => S.click('[data-pcbv-hdr="adbd"]')]],
        [[.0, async S => { await S.ev(`document.getElementById('bomplace-max').click(); void 0`); await S.point('#bp-right'); }], [.12, S => S.upload('#bp-file', 'DEMO-AD100_GERBER.zip', demoGerberZip())], [.55, S => S.click('#bomplace-overlay [data-bp-act="layers"]')]],
        [[.0, S => S.click('#bp-list [data-bp-item="770311"] .bp-desc')], [.4, S => S.click('#bp-list [data-bp-item="770316"] .bp-desc')], [.7, S => S.click('#bp-list [data-bp-item="770313"] .bp-desc')]]
    ], rest: { 1: 1.5, 2: 1.5 }
});
