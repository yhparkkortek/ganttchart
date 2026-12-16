import { runScene, sleep } from './studio.mjs';
import { openMech, B, item, slider, spin, until } from './real-setup.mjs';
let R; const F = k => `#bomplace-overlay [data-bp-filter="${k}"]`;
await runScene({
    no: '3-6', real: 'mech',
    setup: async S => { R = await openMech(S); await S.ev(`document.querySelector('${B('axial')}').click(); void 0`); await sleep(500); await S.stepClock(); },
    acts: [
        [[.1, S => S.box('#real-badge')], [.4, S => S.box()], [.45, async S => { await spin(S, 380, -60, 1.8); await slider(S, 0, 50, 1.6); }]],
        [[.0, S => S.zoom('#bp-left *||위치 확인', 1.7)], [.2, S => S.box('#bp-left *||위치 확인')], [.6, S => S.box(F('done'), F('miss'))], [.92, S => S.box()]],
        [[.0, async S => { await S.zoom(); await S.click(item(R.codes[0])); }], [.35, S => S.click(item(R.codes[1]))], [.65, S => S.click(item(R.codes[2]))]],
        [[.0, S => S.key('Escape', 'Escape', 27)], [.25, S => S.click(F('miss'))], [.85, S => S.click(F('miss'))]],
        [[.0, S => S.click(`#bomplace-overlay [data-bp-sheet]||${R.dwg}`).then(() => until(S, `document.querySelector('#bp-canvas img') && document.querySelector('#bp-canvas img').naturalWidth > 10`)).then(() => sleep(2500))], [.55, S => S.zoom('#bp-canvas', 1.5)]]
    ], rest: { 1: .5, 3: .5, 5: 1.5 }
});
