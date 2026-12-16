import { runScene, sleep } from './studio.mjs';
import { openBoard, maximize, A, item } from './real-setup.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`; let R;
await runScene({
    no: '3-8', real: 'board',
    // 한 번 열어 원본을 읽어 두고(기다리는 시간은 안 찍는다) 닫은 뒤 시작한다
    setup: async S => { R = await openBoard(S, 'board'); await S.ev(`(() => { const c = [...document.querySelectorAll('#bomplace-box button')].find(e => /bomPlacementClose/.test(e.getAttribute('onclick') || '')); c.click(); switchTab('gantt'); switchTab('bom'); })(); void 0`); await sleep(1500); },
    acts: [
        [[.0, S => S.click(side('elecparts'))], [.55, S => S.click('[data-pcbv-hdr="adbd"]')], [.8, async S => { await sleep(4000); await maximize(S); await sleep(5000); }]],
        [[.45, S => S.zoom('#bp-right *||설치지점||span', 1.6)], [.6, S => S.box('#bp-right span||맞음')], [.95, S => S.box()]],
        [[.0, async S => { await S.zoom(); await S.click(item(R.codes[1])); }], [.5, S => S.click(item(R.codes[2]))]],
        [[.0, async S => { await S.click('#bp-pcb-q'); await S.type(R.ref, .12); await S.key('Enter', 'Enter', 13); }], [.5, S => S.zoom('#bp-pcbsel', 1.4)]],
        [[.0, async S => { await S.zoom(); await S.click(A('pcb-clear')); await S.click('#bomplace-overlay [data-bp-act="pcb-side"]||아랫면'); }], [.6, S => S.click('#bomplace-overlay [data-bp-act="pcb-side"]||윗면')]]
    ], rest: { 2: .5, 3: .8, 4: .8, 5: 1 }
});
