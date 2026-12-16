import { runScene, sleep } from './studio.mjs';
import { REAL } from './real.mjs';
import { until } from './real-setup.mjs';
// 실제 저장 자료로 찍는다. 패널을 찾는 질문의 SAP 답은 프로젝트에 저장된 그 BOM 을 그대로 돌려준다(SAP 을 다시 부르지 않는다)
const R = REAL('mech'); let bom = null; const A = k => `#bomplace-overlay [data-bp-act="${k}"]`;
await runScene({
    no: '3-5', real: 'mech',
    routes: r => r === '/sap-bom' ? bom : null,
    setup: async S => {
        await S.ev(`mcSwitchUnit(${JSON.stringify(R.unit)}); switchTab('bom'); void 0`); await sleep(2500);
        const rows = JSON.parse(await S.ev(`JSON.stringify(tabData.bomByUnit[${JSON.stringify(R.unit)}].rows.map(r => [r._level, r.IDNRK, r.OJTXP, r.MENGE, r.MMEIN, r.WGBEZ60]))`));
        bom = { ok: true, source: 'grid', layoutApplied: true, totalRows: rows.length, text: ['STUFE\tIDNRK\tOJTXP\tMENGE\tMMEIN\tWGBEZ60', ...rows.map(([l, ...a]) => ['.'.repeat(l) + l, ...a].join('\t'))].join('\n') };
        // 3D 는 미리 한 번 열어 둔다(장면 안에서는 바로 나오게)
        await S.ev(`document.getElementById('bom-place-btn').click(); void 0`); await until(S, `document.querySelector('#bp-right canvas') && /부품 \\d+개/.test(document.getElementById('bp-right').innerText)`); await sleep(1500);
        await S.ev(`__find('#bomplace-overlay button||칩 전체 해제')?.click(); bomPlacementToggle(); void 0`); await sleep(800);
    },
    acts: [
        [[.0, async S => { await S.click('#tab-bom .concept-header-box button||검색'); await S.point('#bom-search-input', .3); await S.type('hdmi', .14); }], [.5, S => S.zoom('#bom-body tr||HDMI', 1.5)], [.62, S => S.box('#bom-body tr||PBA-AD', '#bom-body tr||HDMI')]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.ev(`(() => { const i = document.getElementById('bom-search-input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); })(); void 0`); await S.click('body *||AI 문답||span'); }], [.16, async S => { await S.click('#gantt-qa-input'); await S.type(R.pn + ' 제품에 사용된 패널명 확인해줘', .08); await S.key('Enter', 'Enter', 13); }], [.75, S => S.zoom('#gantt-qa-modal table', 1.4)]],
        [[.0, async S => { await S.zoom(); await S.ev(`document.querySelectorAll('#gantt-qa-modal').forEach(e => e.style.display = 'none'); void 0`); await S.click('#bom-place-btn'); await until(S, `document.querySelector('#bp-right canvas')`); await S.zoom('#bp-right canvas', 1.5); }], [.6, async S => { await S.zoom(); await S.click(A('check')); }]],
        [[.0, S => S.zoom('#bp-right *||BOM 등록 · 배치 점검', 1.6)], [.08, S => S.box('#bp-right *||같습니다')], [.3, S => S.box('#bp-right *||도면에 표시 안 된')], [.52, S => S.box('#bp-right *||많이 표시된', '#bp-right *||' + R.over)], [.76, async S => { await S.box(); await S.zoom(); }]]
    ], rest: { 2: 1, 4: 1 }
});
