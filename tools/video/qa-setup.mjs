// AI 문답 장면(5-3 · 5-5)이 같이 쓰는 준비 — 답은 전부 앱이 데모 자료에서 스스로 찾은 것이다(미리 정한 글이 아니다)
import { sleep } from './studio.mjs';
export const IN = '#gantt-qa-input', M = '#gantt-qa-messages';
const busy = `[...document.querySelectorAll('${M} *')].some(e => e.children.length === 0 && /(중…|중\\.\\.\\.)$/.test(e.innerText || ''))`;
/** 묻고 답이 다 나올 때까지 기다린 뒤, 방금 질문이 위에 오게 올린다 */
export const ask = async (S, q, { sec = .06, up = true } = {}) => {
    const n = await S.ev(`document.querySelector('${M}').innerText.length`);
    await S.click(IN, .4); await S.type(q, sec); await S.key('Enter', 'Enter', 13);
    for (let i = 0; i < 50; i++) { await S.hold(.2); if (!S.shots) await sleep(100); if (await S.ev(`document.querySelector('${M}').innerText.length > ${n} + ${q.length} + 25 && !${busy}`)) break; }
    await S.hold(.3); if (up) await top(S, q);
};
export const top = async (S, q) => { await S.ev(`(() => { const m = document.querySelector('${M}'), a = [...m.querySelectorAll('*')].filter(e => e.innerText && e.innerText.trim() === ${JSON.stringify(q)}); const e = a[a.length - 1]; if (e) m.scrollTop += e.getBoundingClientRect().top - m.getBoundingClientRect().top - 14; })(); void 0`); await S.frame(); };
/** 고객 주소를 알려 주고(앱 기능) 대화를 비운 채 문답 창을 열어 둔다 */
export const openQa = async S => {
    await S.ev(`switchTab('gantt'); openGanttQaModal(); document.querySelector('${IN}').value = 'customer.example 은 고객사야'; sendGanttQaMessage(); void 0`); await sleep(3000);
    await S.ev(`window.confirm = () => true; clearGanttQaChat(); void 0`); await sleep(800);
};
