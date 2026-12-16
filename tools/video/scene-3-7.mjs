import { runScene } from './studio.mjs';
import { placement } from './bom-setup.mjs';
const b = a => `#bomplace-overlay [data-b3="${a}"]`, a = k => `#bomplace-overlay [data-b3a="${k}"]`;
const spin = async (S, dx, dy, sec) => { const r = await S.rect('#bp-right canvas'); await S.dragXY(r.x + r.w * .5 - dx / 2, r.y + r.h * .5 - dy / 2, r.x + r.w * .5 + dx / 2, r.y + r.h * .5 + dy / 2, sec); };
const slide = async (S, sel, from, to, sec = 1.5) => { await S.point(sel); const n = Math.round(sec * 30); for (let i = 1; i <= n; i++) { await S.ev(`(() => { const e = __find(${JSON.stringify(sel)}); e.value = ${from + (to - from) * i / n}; e.dispatchEvent(new Event('input', { bubbles: true })); })(); void 0`); await S.frame(); } };
await runScene({
    no: '3-7',
    setup: async S => { await placement(S, 's3d'); await S.ev(`switchTab('bom'); void 0`); await new Promise(r => setTimeout(r, 800)); await S.ev(`document.getElementById('bom-place-btn').click(); void 0`); await new Promise(r => setTimeout(r, 9000)); await S.ev(`document.getElementById('bomplace-max').click(); void 0`); await S.stepClock(); },
    acts: [
        [[.1, S => spin(S, 420, -60, 2)], [.5, S => spin(S, -300, 160, 2)]],
        [[.0, async S => { await S.click(b('iso')); await S.click(b('axial')); }], [.4, S => slide(S, '#bomplace-overlay [data-b3ex]', 0, 60, 1.8)]],
        [[.0, async S => { await S.ev(`(() => { const e = __find('#bomplace-overlay [data-b3ex]'); e.value = 0; e.dispatchEvent(new Event('input', { bubbles: true })); })(); void 0`); await S.click(b('anim')); }], [.25, S => S.click(a('play'))]],
        [[.0, S => S.click(a('list'))], [.2, S => S.zoom('.b3-anim-list', 1.5)], [.32, S => S.click('.b3-anim-list-rows > div:nth-child(4) [data-b3a^="dn:"]')], [.55, async S => { await S.zoom(); await S.select('#bomplace-overlay [data-b3am]', 'hide'); }], [.8, S => S.click(a('flip'))]],
        [[.0, async S => { await S.ev(`__find('.b3-anim-list [data-b3a="auto"]').click(); const m = __find('#bomplace-overlay [data-b3am]'); m.value = 'with'; m.dispatchEvent(new Event('change', { bubbles: true })); void 0`); await S.zoom('.b3-anim-list', 1.5); await S.click('.b3-anim-list [data-b3a^="cap:"]'); }], [.35, async S => { await S.type('커버를 바닥에 놓습니다', .07); await S.click('.b3-anim-list [data-b3a^="capok:"]'); }], [.8, S => S.click('.b3-anim-list [data-b3a^="cam:"]')]],
        [[.0, async S => { await S.zoom(); await S.ev(`__find('.b3-anim-list [data-b3a="list"]').click(); void 0`); await S.point(a('rec')); await S.box(a('rec')); }], [.2, async S => { await S.box(); await S.ev(`(() => { const r = __find('#bomplace-overlay [data-b3at]'); if (r) { r.value = 0; r.dispatchEvent(new Event('input', { bubbles: true })); } })(); void 0`); await S.click(a('play')); }]]
    ], rest: { 2: 1, 3: 6, 6: 6 }
});
