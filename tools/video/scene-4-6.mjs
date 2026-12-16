import { runScene } from './studio.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
await runScene({
    no: '4-6',
    acts: [
        [[.0, S => S.click(side('address'))], [.45, async S => { await S.click('#tab-address button||검색'); await S.point('#tab-address input[type="search"], .hdr-find-pop input', .3); await S.type('김데모', .15); }]],
        [[.0, S => S.zoom('#tab-address input[data-field="telegramId"]', 1.8)], [.25, S => S.box('#tab-address input[data-field="telegramId"]')]]
    ], rest: { 2: 1 }
});
