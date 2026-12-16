import { runScene, sleep } from './studio.mjs';
import { openMech, B, spin, slider } from './real-setup.mjs';
const a = k => `#bomplace-overlay [data-b3a="${k}"]`;
await runScene({
    no: '3-7', real: 'mech',
    setup: async S => { await openMech(S); await S.ev(`(() => { const b = [...document.querySelectorAll('#bomplace-overlay button')].find(e => /칩 전체 해제/.test(e.innerText)); if (b) b.click(); })(); void 0`); await sleep(800); await S.stepClock(); },
    acts: [
        [[.1, S => spin(S, 460, -60, 2)], [.5, S => spin(S, -320, 160, 2)]],
        [[.0, async S => { await S.click(B('iso')); await spin(S, 380, -60, 1.2); await S.click(B('axial')); }], [.5, S => slider(S, 0, 60, 2)]],
        [[.0, async S => { await S.ev(`(() => { const e = __find('#bomplace-overlay [data-b3ex]'); e.value = 0; e.dispatchEvent(new Event('input', { bubbles: true })); })(); void 0`); await S.click(B('anim')); }], [.2, S => S.click(a('play'))]],
        [[.0, S => S.click(a('list'))], [.2, S => S.zoom('.b3-anim-list', 1.5)], [.35, S => S.click('.b3-anim-list-rows > div:nth-child(3) [data-b3a^="dn:"]')], [.6, S => S.box('.b3-anim-list-rows > div:nth-child(2) [data-b3a^="cap:"]', '.b3-anim-list-rows > div:nth-child(2) [data-b3a^="cam:"]')]],
        [[.0, async S => { await S.box(); await S.click('.b3-anim-list-rows > div:nth-child(3) [data-b3a^="up:"], .b3-anim-list-rows > div:nth-child(4) [data-b3a^="up:"]').catch(() => { }); await S.zoom(); await S.ev(`__find('.b3-anim-list [data-b3a="list"], #bomplace-overlay [data-b3a="list"]').click(); void 0`); await S.point(a('rec')); await S.box(a('rec')); }], [.3, async S => { await S.box(); await S.ev(`(() => { const r = __find('#bomplace-overlay [data-b3at]'); if (r) { r.value = 0; r.dispatchEvent(new Event('input', { bubbles: true })); } })(); void 0`); await S.click(a('play')); }]]
    ], rest: { 2: 1.5, 3: 6, 5: 6 }
});
