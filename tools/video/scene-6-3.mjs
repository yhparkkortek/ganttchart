import { runScene } from './studio.mjs';
import { ask as ask0, openQa, M } from './qa-setup.mjs';
import { gwRoutes, mask } from './sys-setup.mjs';
import { pair } from './slides.mjs';
const ask = async (S, q) => { await S.zoom(M, 1.16, .3); await ask0(S, q); await S.zoom(M, 1.42, .4); };
const seen = async (S, css) => { for (let i = 0; i < 25 && !await S.ev(`!!(document.querySelector('${css}') || {}).offsetWidth`); i++) await S.hold(.3); };
// 문서 검색·읽기·초안·학습은 앱이 한다. 여기 적은 것은 AI 가 조회를 고르는 말과 요약 글뿐이다(자료는 지어낸 문서)
const FIND = `window.__ai = () => '최근 인증추진 요청서는 2건입니다. 줄을 누르면 문서를 열 수 있습니다.'; void 0`;
const READ = `(() => { let n = 0; window.__ai = () => n++ ? '**인증추진 요청서 [SAMPLE 32 PROTO A]**\\n- 요청: CE, CB 인증\\n- 대상: DEM320A, 시료 3대\\n- 의뢰자: 김데모\\n- 비고: 2차 샘플로 시험 예정' : '[[TOOL:gw_approval_read{"docNum":"RD9-2611-009"}]]'; })(); void 0`;
const D = `document.getElementById('apvdoc-doc').shadowRoot`;
const spot = async (S, css, re) => { const r = await S.ev(`(() => { const e = [...${D}.querySelectorAll('${css}')].find(x => ${re}.test(x.innerText)) || ${D}.querySelector('${css}'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); return r; };
const WHO = pair('결재 문서, 어디까지 맡길까요', ['앱이 하는 일', ['지난 문서를 찾아 틀로 쓰기', '프로젝트 값으로 초안 채우기', '바뀐 칸과 출처 보여 주기']], ['사람이 하는 일', ['빈칸 적고 내용 확인', '첨부 파일과 결재선 정하기', '그룹웨어에서 상신']], '');
await runScene({
    no: '6-3', routes: gwRoutes,
    setup: async S => { await mask(S); await openQa(S); const cap = S.cap; S.cap = t => cap(t, S.capX || 17); },
    acts: [
        [[.2, async S => { await S.ev(FIND); await ask(S, '인증추진 요청서 최근 문서 찾아줘'); }]],
        [[.0, async S => { await S.ev(READ); await ask(S, 'RD9-2611-009 문서 내용 요약해줘'); }]],
        [[.1, async S => { await ask(S, '프로젝트코드 등록 신청서 기안 작성해줘'); await seen(S, '#apvdoc-overlay'); }], [.66, S => S.zoom('#apvdoc-drag', 1.4, .6)]],
        [[.0, async S => { const r = await spot(S, '.apvd-chg', /SAMPLE 32 UPPER/); await S.move(r.x, r.y, .6); }], [.5, async S => { const r = await spot(S, '.apvd-blank', /./); await S.move(r.x, r.y, .6); }]],
        [[.0, async S => { const r = await spot(S, '[data-apvi]', /LOWER\]/); await S.clickXY(r.x, r.y, .5); await S.ev(`(() => { const e = ${D}.activeElement, s = getSelection(), g = document.createRange(); g.selectNodeContents(e); s.removeAllRanges(); s.addRange(g); })(); void 0`); await S.type('프로젝트코드 등록 신청서 [DEMO>SAMPLE 32 UPPER]', .04); }], [.5, S => S.box('#apvdoc-src')]],
        [[.0, async S => { await S.box(); await S.ev(`window._apvClose(); void 0`); await ask(S, '전자결재 학습 현황'); }], [.42, async S => { await ask(S, '인증추진 요청서 학습해줘'); await seen(S, '#apvlearn-overlay, #apvlearn-box'); }], [.66, S => S.zoom('#apvlearn-box', 1.4, .5)], [.84, async S => { await S.zoom('#apvlearn-box button||저장', 1.4, .5); await S.box('#apvlearn-box button||저장'); }]],
        [[.0, async S => { S.capX = 50; await S.box(); await S.zoom(undefined, 1, .2); await S.slide(WHO); }]]
    ], rest: { 1: 1, 2: 1, 3: 1, 4: .8, 5: 1, 6: 1.5, 7: 1.5 }
});
