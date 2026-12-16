import { runScene } from './studio.mjs';
const sub = t => `#sb-sub *||${t}`, B = '#planner-board-page ', tile = k => `.pb-tile[data-pb-tile="${k}"]`;
const closeFixed = css => `document.querySelectorAll('${css}').forEach(e => { if (getComputedStyle(e).position === 'fixed') e.style.display = 'none'; }); void 0`;
await runScene({
    no: '4-2',
    // 주간 정리의 AI 초안 — 이번 주 데모 업무를 정리한 모양(js/20 이 읽는 구분자 그대로)
    setup: S => S.ev(`window.__ai = p => /===주요실적===/.test(p) ? ${JSON.stringify('===주요실적===\n✓ 커넥터 변경 검토 회신 [김데모]\n  대체 커넥터 후보와 적용 일정 정리\n✓ 신뢰성 시험 계획 승인 [김데모]\n  시험 항목 결정 필요\n===추진계획===\n✓ AD 보드 2차 제작 [김데모]\n  부품 입고 후 조립 진행\n===문제점및이슈===\n커넥터 공급 일정 — 협력사 회신 대기\n===끝===')} : '(데모 화면입니다)'; void 0`),
    rest: { 2: .4, 4: .6, 7: 2, 8: 2.5, 9: 2 },   // 화면이 바뀌는 줄은 말이 끝난 뒤에도 잠깐 보여 준다
    acts: [
        [[.02, S => S.click('#app-sidebar .sb-item[data-tab="weekly"]')]],
        [[.0, S => S.zoom(tile('decide'), 1.7)], [.1, S => S.box(tile('blocked'))], [.24, S => S.box(tile('decide'))], [.42, S => S.box(tile('due'))], [.58, S => S.box(tile('late'))], [.7, S => S.box(tile('mail'))]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.click(B + '.pb-row||커넥터 변경 검토 회신||.pb-name'); }], [.5, S => S.zoom('#pjd-box', 1.4)]],
        [[.0, async S => { await S.zoom(); await S.click('#pjd-box button||✕'); }], [.28, S => S.click('#tab-planner button||나')], [.5, S => S.click('.row-action-popup *||박기구')]],
        [[.0, S => S.click('#tab-planner button||박기구')], [.26, S => S.click('.row-action-popup *||나')], [.6, S => S.click(B + 'button||내 노트 쓰기')]],
        [[.0, S => S.zoom('#daily-modal table', 1.5)], [.08, S => S.click('#daily-modal button||이번주')], [.34, S => S.click('#daily-modal tr||커넥터 변경 검토 회신||td')], [.58, S => S.click('#daily-modal tr||2차 샘플 자재 확인||td')], [.84, S => S.click('#daily-save-btn')]],
        [[.0, S => S.zoom()], [.1, S => S.click(sub('주간 정리'))], [.5, S => S.click('#tab-weekly button||PPT')], [.8, S => S.click('#pcc-current')], [1.05, S => S.zoom('body *||주요 실적 (', 1.5)]],
        [[.0, async S => { await S.zoom(undefined, 1, .4); await S.ev(closeFixed('[id*="preview"]')); await S.click(sub('캘린더')); }], [.4, S => S.click('#tab-calendar [onclick*="calGoToday"]')], [.7, S => S.click('#gw-cal-toggle-btn')], [.95, S => S.zoom('#tab-calendar .cal-month-current', 1.4)]],
        [[.0, async S => { await S.zoom(undefined, 1, .4); await S.click(sub('JIRA')); }], [.45, S => S.click('#pv-box tr||DEMO-12||td:nth-child(3)')], [.85, S => S.zoom('body *||잠금형 커넥터로 변경', 1.4)]],
        [[.0, async S => { await S.zoom(undefined, 1, .4); await S.click('body [id*="jira"] button||✕'); await S.click(sub('이슈 카드')); }], [.28, S => S.click('#wb-modal *||커넥터 변경과 공급 일정')], [.45, S => S.zoom('#wb-modal *||협력사 납기 회신 대기 중', 1.5)]]
    ]
});
