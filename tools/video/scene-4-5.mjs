import { runScene } from './studio.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
await runScene({
    no: '4-5',
    acts: [
        [[.0, S => S.click(side('projectlist'))], [.5, async S => { await S.click('#tab-projectlist button||검색'); await S.point('#pl-search', .3); await S.type('32', .12); await S.key('Enter', 'Enter', 13); }], [.72, async S => { await S.type(' SAMPLECO', .06); await S.key('Enter', 'Enter', 13); }]],
        [[.0, async S => { await S.ev(`(() => { const i = document.getElementById('pl-search'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })(); void 0`); await S.hold(.4); }], [.2, S => S.click('#tab-projectlist *||주요자재')], [.4, async S => { for (let i = 1; i <= 40; i++) { await S.ev(`(() => { const t = document.querySelector('#tab-projectlist table'); let e = t; while (e && e.scrollWidth <= e.clientWidth + 4) e = e.parentElement; if (e) e.scrollLeft = ${i * 38}; })(); void 0`); await S.frame(); } }]]
    ], rest: { 2: 2 }
});
