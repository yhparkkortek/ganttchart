import { runScene } from './studio.mjs';
import { placement } from './bom-setup.mjs';
const it = c => `#bp-list [data-bp-item="${c}"] .bp-desc`, at = async (S, fx, fy) => { const r = await S.rect('#bp-canvas img.bp-img'); await S.clickXY(r.x + r.w * fx, r.y + r.h * fy); };
await runScene({
    no: '3-6',
    setup: async S => { await placement(S, 'sDraw', [{ code: '770401', x: .597, y: .353, n: 1 }, { code: '770501', x: .39, y: .684, n: 1 }]); await S.ev(`switchTab('bom'); window.bomSelectComponent = () => {}; void 0`); },
    acts: [
        [[.0, S => S.click('#bom-place-btn')], [.2, S => S.zoom('#bomplace-box', 1.5)], [.35, S => S.box('#bp-list')], [.5, S => S.box('#bp-canvas img.bp-img')], [.72, S => S.box()]],
        [[.0, S => S.click(it('770301'))], [.25, S => at(S, .343, .4)], [.45, S => S.click(it('770901'))], [.6, S => at(S, .0935, .147)], [.72, S => at(S, .487, .147)], [.84, S => at(S, .887, .147)]],
        [[.0, async S => { await S.key('Escape', 'Escape', 27); await S.click('#bomplace-overlay [data-bp-filter="miss"]'); }]],
        [[.0, async S => { await S.click('#bomplace-overlay [data-bp-filter="miss"]'); await S.zoom(); await S.click('#bp-canvas [data-bp-pin] .bp-pin-lbl||770301'); }], [.55, S => S.click('#bom-body tr||770401||td:nth-child(3)')]]
    ]
});
