// STELLAR 프로젝트로 연습하기 — 다른 팀 계정으로 열어 '열람 전용' 표시가 실제로 나오게 한다. 이 STELLAR 는 이름만 같은 가상 자료다.
import { DEMO_USER } from './demo-data.mjs';
import { ADDRESS } from './demo-product.mjs';
import { list } from './slides.mjs';
globalThis.DEMO_EXTRA = [{ id: 'demoProject0009', file: 'STELLAR_32.0', cust: 'DEMO>STELLAR', pn: '990009', model: 'DEM320S', pm: '김데모', rows: [
    [0, 'PROTO A', -90, -40, '완료'], [0, 'PROTO B', -30, 20, '진행'], [1, '회로 2차 검토', -6, 2, '진행', 'HW', '부품 목록 확인'], [1, '외관 도면 확정', -4, 3, '진행', 'ME', '고객 의견 반영'], [1, '펌웨어 시험판 배포', 1, 6, '진행', 'FW'], [0, 'ES', 25, 60, '진행'], [0, 'MP', 80, 110, '진행']] }];
const BOOK = ADDRESS(); BOOK.addressBook.push({ name: '손둘러', dept: '개발1팀', email: 'guest@kortek.co.kr' });
DEMO_USER.key = 'guest'; DEMO_USER.name = '손둘러';
const { runScene } = await import('./studio.mjs');
const TIP = n => list('계정마다 이렇게 다릅니다', [['다른 팀 계정', '열람 전용 — 고쳐 봐도 저장되지 않습니다'], ['개발3팀 계정', '실제로 저장됩니다 — 시험 삼아 고치지 마세요'], ['연구소 밖 부서', 'NAS 권한이 있어야 열립니다']], n);
await runScene({
    no: '2-3', routes: (r, q, u) => r === '/nas/app/get' && u.searchParams.get('rel') === 'App_Config/AddressBook_Shared.json' ? BOOK : null,
    setup: S => S.ev(`if (window.VIEW_ONLY && !window._viewOnlyNow()) console.log('열람 전용 아님'); void 0`),
    acts: [
        [[.02, S => S.click('#file-menu-btn')], [.12, S => S.click('#drive_load_btn')], [.24, async S => { await S.click('input[placeholder*="검색"]'); await S.zoom('input[placeholder*="검색"]', 1.9); await S.type('stellar'); }], [.5, async S => { await S.zoom(); await S.click('#drive-file-modal *||STELLAR_32.0'); }]],
        [[.0, async S => { await S.ev(`switchTab('gantt'); globalData.forEach(r => { if (r) r._wbsCollapsed = false; }); renderTable(globalData); applyFilters(); void 0`); await S.hold(.4); await S.zoom('#view-only-chip', 1.7); }], [.12, S => S.box('#view-only-chip')], [.5, async S => { await S.box(); await S.zoom('#tab-gantt tr||외관 도면 확정', 1.5); await S.click('#tab-gantt tr||외관 도면 확정||td:last-child'); }], [.72, async S => { await S.ev(`void 0`); await S.dbl('#tab-gantt tr||외관 도면 확정||td:last-child'); await S.type(' 시험', .08); }]],
        [[.0, async S => { await S.zoom(undefined, 1, .3); await S.slide(TIP(1)); }], [.12, S => S.slide(TIP(2))], [.55, S => S.slide(TIP(3))]]
    ], rest: { 1: 1, 2: 1.5, 3: 1 }
});
