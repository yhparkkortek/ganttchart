import { runScene } from './studio.mjs';
const IN = '#gantt-qa-input';
const ask = async (S, q) => { await S.click(IN); await S.type(q, .07); await S.key('Enter', 'Enter', 13); };
const MAILD = '[[WRITE:gw_mail_send {"to":"lee@demo.example","subject":"[SAMPLE 32] 커넥터 납기 확인 요청","body":"이회로 님, 커넥터 납기를 이번 주 금요일까지 회신 부탁드립니다. 감사합니다."}]]';
await runScene({
    no: '5-2',
    routes: r => r === '/sap-mard-stock' ? { ok: true, text: '자재 770301 재고 (플랜트 1000): 128 EA [MB52]' } : r === '/gw/status' ? { ok: true, chrome: true, loggedIn: true } : null,
    setup: async S => { await S.ev(`window.__ai = p => /메일/.test(p) ? ${JSON.stringify(MAILD)} : '(답)'; switchTab('gantt'); void 0`); },
    acts: [
        [[.1, S => S.box('body *||AI 문답||span')], [.45, async S => { await S.box(); await S.click('body *||AI 문답||span'); }]],
        [[.0, S => ask(S, '이번 주 마감 업무 뭐야?')], [.6, S => S.zoom('#gantt-qa-messages table, #gantt-qa-modal table', 1.45)]],
        [[.0, async S => { await S.zoom(); await ask(S, '그 중 첫 번째 담당자 누구야'); }]],
        [[.0, S => ask(S, '770301 재고수량 확인해줘')], [.4, S => ask(S, 'JIRA 이슈 보여줘')], [.8, async S => { for (let i = 0; i < 20 && !await S.ev(`!!__find('#gantt-qa-modal tr||DEMO-12')`); i++) await S.hold(.3); await S.ev(`__find('#gantt-qa-modal tr||DEMO-12').scrollIntoView({ block: 'center' }); void 0`); await S.click('#gantt-qa-modal tr||DEMO-12'); }]],
        [[.0, async S => { await S.zoom('#gantt-qa-mic-btn2', 1.6); await S.box('#gantt-qa-mic-btn2'); }], [.4, async S => { await S.ev(`document.querySelector('${IN}').value = '이번 주 마감 업무 보여줘'; void 0`); }], [.6, async S => { await S.box(); await S.zoom(); await S.ev(`sendGanttQaMessage(); void 0`); }]],
        [[.0, async S => { await S.zoom('#gantt-qa-voice-toggle-btn', 1.6); await S.box('#gantt-qa-voice-toggle-btn'); }], [.35, async S => { await S.click('#gantt-qa-voice-toggle-btn'); }], [.8, async S => { await S.box(); await S.zoom(); await S.ev(`window._ganttQaVoiceOutputOn !== undefined && 0; speechSynthesis.cancel(); void 0`); }]],
        [[.0, S => ask(S, '이회로(lee@demo.example)에게 커넥터 납기 확인 요청 메일 보내줘')], [.62, S => S.box('#gantt-qa-modal *||되돌릴 수 없는 작업입니다')]],
        [[.0, async S => { await S.box(); await S.ev(`(() => { const a = [...document.querySelectorAll('#gantt-qa-modal td a, #gantt-qa-modal td [onclick]')].filter(e => /^#G\\d/.test(e.innerText)); const e = a[a.length - 1]; e.id = 'demo-g'; e.scrollIntoView({ block: 'center' }); })(); void 0`); await S.hold(.3); await S.click('#demo-g'); }]],
        [[.0, S => S.click('#gantt-qa-modal button||도구')], [.35, async S => { await S.key('Escape', 'Escape', 27); await S.ev(`document.querySelectorAll('.row-action-popup').forEach(e => e.style.display = 'none'); void 0`); }], [.45, async S => { const r = await S.rect('#gantt-qa-modal *||커넥터 공급 일정 확인'); await S.dragXY(r.x + 4, r.y + r.h / 2, r.x + r.w - 4, r.y + r.h / 2, .8); }]]
    ], rest: { 1: 1, 2: 1, 3: 1, 6: 1.2 }
});
