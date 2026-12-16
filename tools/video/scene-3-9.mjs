import { runScene, sleep } from './studio.mjs';
import { openBoard, A } from './real-setup.mjs';
let R; const ng = r => `#bp-ng-body .ng-svg [data-ng-ref="${r}"] rect`;
await runScene({
    no: '3-9', real: 'board',
    setup: async S => { R = await openBoard(S, 'board'); },
    acts: [
        [[.3, async S => { await S.click('#bp-pcb-q'); await S.type(R.ref, .12); await S.key('Enter', 'Enter', 13); }], [.8, S => S.click(A('netgraph'))]],
        [[.05, S => S.zoom('#bp-ng-body .ng-svg .ng-c', 2)]],
        [[.0, async S => { await S.zoom(); await S.click(ng(R.ref2)); }], [.55, S => S.click(ng(R.mate))]],
        [[.0, S => S.click(A('ng-whole'))]],
        [[.0, async S => { await S.click(A('ng-sch')); await sleep(6000); }], [.3, S => S.zoom('#bp-ng-body', 1.7)], [.8, S => S.zoom()]]
    ], rest: { 1: .8, 2: 1, 3: 1, 4: 1.5, 5: 1 }
});
