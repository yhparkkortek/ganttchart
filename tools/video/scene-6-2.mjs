import { runScene } from './studio.mjs';
import { ask as ask0, openQa, M } from './qa-setup.mjs';
import { gwRoutes, day, mask } from './sys-setup.mjs';
const ask = async (S, q) => { await S.zoom(M, 1.16, .3); await ask0(S, q); await S.zoom(M, 1.42, .4); };
const D = day(1), W = { assetId: 11, itemId: 502, date: D, start: '14:00', end: '15:00', purpose: '커넥터 검토 회의', attendee: '이회로' };
// 예약 초안은 AI 가 빈 방을 조회한 뒤 만든다 — AI 의 두 차례 답만 미리 적어 두고, 조회·초안·실행은 앱이 한다
const AI = `window.__ai = () => '내 차례인 결재는 2건입니다. 아래 표에서 줄을 누르면 문서를 열 수 있습니다.'; void 0`;
const BOOK = `(() => { let n = 0; window.__ai = () => n++ ? ${JSON.stringify(`비어 있는 중회의실 A 로 예약 초안을 만들었습니다.\n[[WRITE:gw_asset_reserve${JSON.stringify(W)}]]`)} : ${JSON.stringify(`[[TOOL:gw_asset_free${JSON.stringify({ date: D, start: '14:00', end: '15:00' })}]]`)}; })(); void 0`;
await runScene({
    no: '6-2', routes: gwRoutes,
    setup: async S => { await mask(S); await S.ev(`localStorage.setItem('gantt_gw_calendar_mode', 'gantt'); if (window._gwState) _gwState.mode = 'gantt'; ${AI}`); await openQa(S); const cap = S.cap; S.cap = t => cap(t, S.capX || 17); },
    acts: [
        [[.32, S => ask(S, '결재 대기 문서 보여줘')]],
        [[.0, S => ask(S, '내일 오후 2시 빈 회의실 있어?')]],
        [[.0, async S => { await S.ev(BOOK); await ask(S, '내일 2시에 중회의실 A 한 시간 예약해줘. 커넥터 검토 회의, 참석자 이회로'); }], [.8, S => S.box(`${M} button||실행`)], [.95, async S => { await S.box(); await S.click(`${M} button||실행`); }], [1.02, S => S.scroll(M, 900, .6)]],
        [[.0, async S => { S.capX = 50; await S.box(); await S.zoom(undefined, 1, .4); await S.ev(`document.querySelectorAll('#gantt-qa-modal').forEach(e => e.style.display = 'none'); switchTab('calendar'); void 0`); }], [.3, S => S.click('#gw-cal-toggle-btn')], [.55, S => S.zoom('#tab-calendar .cal-month-current', 1.4)]]
    ], rest: { 1: 1, 2: 1, 3: 2.2, 4: 1.5 }
});
