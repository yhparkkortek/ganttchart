import { runScene } from './studio.mjs';
import { jiraWorld, mask } from './sys-setup.mjs';
const B = '#jira-issue-body', PV = '#pv-box', BIG = async (S, q, k = 1.45) => { await S.zoom(q, k, .5); };
const full = S => S.zoom(undefined, 1, .4);
await runScene({
    no: '6-1', routes: jiraWorld(), setup: async S => { await mask(S); await S.ev(`window.saveToGoogleDrive = () => Promise.resolve({ ok: true }); void 0`); },
    acts: [
        [[.12, S => S.click('#app-sidebar .sb-item[data-tab="weekly"]')], [.34, S => S.click('#sb-sub *||JIRA')], [.56, S => S.click(`${PV} button||연결 설정`)], [.74, S => S.zoom('#jira-link-box', 1.8, .5)], [.84, S => S.box('#jira-link-project')]],
        [[.0, async S => { await S.box(); await full(S); await S.click('#jira-link-box button||✕'); }], [.2, S => BIG(S, `${PV} tr||DEMO-11`, 1.7)], [.55, S => S.box(`${PV} tr||DEMO-12||td:last-child`)]],
        [[.0, async S => { await S.box(); await full(S); await S.click(`${PV} tr||DEMO-12||td:nth-child(3)`); }], [.22, S => BIG(S, '#jira-attach-dropzone', 1.5)], [.5, async S => { await S.scroll(B, 600, .5); await S.click('#jira-comment-input'); await S.type('잠금형 커넥터 후보 2종 검토 중입니다. 금요일까지 회신하겠습니다.', .045); }], [.86, S => S.click(`${B} button||댓글 등록`)]],
        [[.0, async S => { await full(S); await S.scroll(B, -900, .5); }], [.14, S => S.click(`${B} button||유사 이슈`)], [.34, S => BIG(S, '#jira-search-box tr||KIOSK-31', 1.5)], [.4, S => S.box('#jira-sim-terms')], [.56, async S => { await S.box(); await S.click('#jira-search-box tr||KIOSK-31||td:nth-child(4)'); }], [.76, S => S.zoom('#jira-comments-list', 1.8, .5)], [.84, S => S.box('#jira-comments-list')]],
        [[.0, async S => { await S.box(); await full(S); await S.click('#jira-issue-modal button||✕'); await S.click(`${PV} button||전체 검색`); }], [.3, async S => { await S.click('#jira-search-q'); await S.ev(`document.querySelector('#jira-search-q').value = ''; void 0`); await S.type('소음', .12); }], [.5, S => S.click('#jira-search-box button||검색')], [.66, S => BIG(S, '#jira-search-box tr||WALL-24', 1.5)], [.8, S => S.box('#jira-search-box .sel-ico-face||전체 팀')]],
        [[.0, async S => { await S.box(); await full(S); await S.click('#jira-search-box button||✕'); await S.click(`${PV} tr||DEMO-12||td:nth-child(3)`); }], [.4, S => S.click(`${B} button||간트 업무로 등록`)], [.62, async S => { await S.click('#jira-issue-modal button||✕'); await S.click('#app-sidebar .sb-item[data-tab="gantt"]'); await S.ev(`_aiJumpToRow(globalData.findIndex(r => /DEMO-12/.test(r._origT1 || ''))); void 0`); for (let i = 0; i < 20 && !await S.ev(`!!__find('#tab-gantt tr||[DEMO-12]')`); i++) await S.hold(.2); }], [.84, S => S.zoom('#tab-gantt tr||[DEMO-12]', 1.5)]],
        [[.0, async S => { await full(S); await S.ev(`switchTab('jira'); void 0`); }], [.2, S => S.click(`${PV} button||새 이슈`)], [.32, async S => { await S.zoom('#jira-create-box', 1.7, .4); await S.click('#jira-c-summary'); await S.type('커넥터 변경 뒤 하네스 길이 확인', .05); }], [.6, async S => { await S.click('#jira-c-description'); await S.type('잠금형으로 바꾸면 하네스가 짧아질 수 있음', .04); }], [.85, S => S.click('#jira-create-box button||만들기')]]
    ], rest: { 1: .6, 2: .6, 3: 1, 4: 1, 5: .6, 6: 1.2, 7: 2 }
});
