import { runScene } from './studio.mjs';
import { placement } from './bom-setup.mjs';
import { bomRoute } from './demo-product.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
await runScene({
    no: '3-5',
    routes: bomRoute,
    setup: async S => { await placement(S, 'sDraw'); await S.ev(`switchTab('bom'); void 0`); },
    acts: [
        [[.2, async S => { await S.click('#tab-bom .concept-header-box button||검색'); await S.point('#bom-search-input', .3); await S.type('hdmi', .14); }], [.5, S => S.zoom('#bom-body tr||HDMI', 1.6)], [.6, S => S.box('#bom-body tr||ADB ASSY', '#bom-body tr||HDMI')]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.ev(`(() => { const i = document.getElementById('bom-search-input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); })(); void 0`); await S.click('body *||AI 문답||span'); }], [.16, async S => { await S.click('#gantt-qa-input'); await S.type('990021 제품에 사용된 패널명 확인해줘', .08); await S.key('Enter', 'Enter', 13); }]],
        [[.0, async S => { await S.ev(`document.querySelectorAll('#gantt-qa-modal').forEach(e => e.style.display = 'none'); void 0`); await S.click('#bom-place-btn'); }], [.55, S => S.click('#bomplace-overlay [data-bp-act="check"]')]],
        [[.0, S => S.zoom('#bp-right *||BOM 등록 · 배치 점검', 1.5)], [.12, S => S.box('#bp-right *||수량이 0')], [.6, S => S.box('#bp-right *||조회')], [.85, S => S.box()]]
    ]
});
