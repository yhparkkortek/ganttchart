import { runScene } from './studio.mjs';
import { ask as ask0, openQa, M } from './qa-setup.mjs';
import { insaRoutes, day, mask } from './sys-setup.mjs';
import { webform } from './slides.mjs';
const ask = async (S, q) => { await S.zoom(M, 1.16, .3); await ask0(S, q); await S.zoom(M, 1.42, .4); };
const down = S => S.ev(`(() => { const m = document.querySelector('${M}'); m.scrollTop = m.scrollHeight; })(); void 0`);
const chip = async (S, t) => { await S.click(`${M} button||${t}`); await S.hold(1); await down(S); await S.hold(.2); };
const ROWS = [['근무일자', day(0)], ['연장근무 종료', '21:00'], ['저녁 식사', '식사'], ['신청 사유', '2차 샘플 자재 확인']];
const form = n => webform('인사관리 · 연장근무 신청서', ROWS, '등록', n === 4 ? '마지막 단추는 사람이 누릅니다' : '', n);
await runScene({
    no: '6-4', routes: insaRoutes,
    setup: async S => { await mask(S); await openQa(S); const cap = S.cap; S.cap = t => cap(t, S.capX || 17); },
    acts: [
        [[.2, S => ask(S, '연장근무 신청할게')], [.8, S => chip(S, '오늘')]],
        [[.42, S => chip(S, '21:00')], [.62, S => chip(S, '식사함')], [.84, S => S.box(`${M} button||2차 샘플 자재 확인`)]],
        [[.0, async S => { await S.box(); await chip(S, '2차 샘플 자재 확인'); }], [.55, S => S.click(`${M} button||실행`)], [.7, S => down(S)]],
        [[.0, async S => { S.capX = 50; await S.zoom(undefined, 1, .2); await S.slide(form(0)); }], [.1, S => S.slide(form(1))], [.18, S => S.slide(form(2))], [.26, S => S.slide(form(3))], [.34, S => S.slide(form(4))], [.6, S => S.box('#v-btn')]]
    ], rest: { 1: .6, 2: .8, 3: 1.2, 4: 1 }
});
