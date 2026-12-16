import { runScene, sleep } from './studio.mjs';
import { MAIL, ANSWER, inboxJs } from './mail-setup.mjs';
import { flow } from './slides.mjs';
const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`, box = '#mail-analyzer-modal';
const FLOW = flow('메일이 업무가 되기까지', [['📧', '메일', '받은 메일 그대로'], ['🤖', 'AI 분석', '핵심 · 할 일 · 문제점'], ['🗂️', '업무 보관함', '어느 프로젝트인지 판단'], ['📊', '간트차트', '맞는 자리에 배치']], {});
const ROW = `globalData.findIndex(r => Object.values(r).some(v => typeof v === 'string' && /^포장 사양/.test(v)))`;
await runScene({
    no: '5-1',
    setup: async S => { await S.ev(`window.__ai = () => ${JSON.stringify(JSON.stringify(ANSWER()))}; ${inboxJs()}`); await S.ev(`switchTab('gantt'); setInterval(() => { const e = document.getElementById('ms-account-status-text'); if (e) { e.textContent = '✅ 메일 계정: demo@demo.example'; e.style.color = '#27ae60'; } }, 100); const st = document.createElement('style'); st.textContent = ''; document.head.appendChild(st); void 0`); await sleep(500); await S.slide(FLOW); },
    acts: [
        [[.0, S => S.slide(FLOW)]],
        [[.0, async S => { await S.slide(''); await S.click('#ai-menu-btn'); }], [.2, S => S.click('#mail-btn')], [.45, S => S.click('#mail-tab-server')], [.62, S => S.click('#mail-tab-file')], [.8, S => S.click('#mail-tab-paste')]],
        [[.0, async S => { await S.click('#mail-content-input'); await S.ev(`(() => { const t = document.getElementById('mail-content-input'); t.value = ${JSON.stringify(MAIL())}; t.dispatchEvent(new Event('input', { bubbles: true })); })(); void 0`); await S.zoom('#mail-content-input', 1.4); }], [.25, async S => { await S.zoom(); await S.click('#mail-analyze-btn'); }], [.5, async S => { for (let i = 0; i < 30 && !await S.ev(`!!__find('${box} *||전면 커버 간섭 도면 개정')`); i++) await S.hold(.2); await S.click(box + ' *||전면 커버 간섭 도면 개정'); }], [.65, S => S.zoom('#mail-result-section', 1.35)]],
        [[.0, async S => { await S.zoom(); await S.ev(`document.getElementById('mail-analyzer-overlay').style.display = 'none'; void 0`); await S.click('body *||AI 업무 보관함||span'); }], [.4, S => S.zoom('[id^="inbox-detail-"]', 1.4)], [.6, S => S.box('[id^="inbox-multi-"]')]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.ev(`(() => { const u = TaskInbox.load().find(x => x.status === '대기' && /포장/.test(x.task.업무명)).uid; window.__u = u; document.getElementById('inbox-multi-' + u).scrollIntoView({ block: 'center' }); })(); void 0`); await S.hold(.3); await S.ev(`document.querySelectorAll('[id^="inbox-multi-"]').forEach(e => e.dataset.pick = e.id.endsWith(window.__u) ? '1' : ''); void 0`); await S.zoom('[data-pick="1"]', 1.4); }], [.35, S => S.click('[data-pick="1"] *||DEM550K||input, [data-pick="1"] label:nth-of-type(2) input')], [.6, S => S.click('[data-pick="1"] button||배분')]],
        [[.0, async S => { await S.zoom(); await S.ev(`closeTaskInbox(); _aiJumpToRow(${ROW}); void 0`); await S.hold(1.2); await S.zoom('tbody tr||포장 사양', 1.4); }], [.3, async S => { await S.click('tbody tr||포장 사양||td.detail-td'); await S.hold(.5); }], [.55, async S => { await S.click('tbody tr||포장 사양||button[onclick*="showGanttMailRaw"]'); await S.hold(.4); await S.zoom(); }]],
        [[.0, async S => { await S.zoom(); await S.ev(`document.querySelectorAll('#mail-raw-overlay, #mail-raw-modal, [id*="mail-raw"]').forEach(e => { if (getComputedStyle(e).position === 'fixed') e.style.display = 'none'; }); void 0`); await S.click(side('summary')); await S.ev(`switchTab('summary'); void 0`); await S.hold(.4); await S.ev(`document.getElementById('sum-mail-exclude').scrollIntoView({ block: 'center' }); void 0`); await S.hold(.4); await S.zoom('#sum-mail-exclude', 1.5); }], [.35, S => S.box('#sum-mail-keywords')], [.65, S => S.box('#sum-mail-exclude')]]
    ], rest: { 2: 1, 4: 1.2, 5: 1 }
});
