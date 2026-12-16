import { runScene } from './studio.mjs';
import { flow } from './slides.mjs';
await runScene({
    no: '1-3',
    setup: S => S.ev(`appUserOpenPicker().then(() => { document.getElementById('app-user-id').value = ''; document.getElementById('app-user-remember').checked = false; })`),
    acts: [
        [[.0, S => S.zoom('#app-user-pw', 1.7)], [.2, async S => { await S.click('#app-user-id'); await S.type('demo', .12); }], [.45, async S => { await S.click('#app-user-pw'); await S.type('demo1234', .08); }], [.72, S => S.click('#app-user-remember')]],
        [[.0, S => S.zoom('#app-user-gate div||비밀번호를 여러 번', 2.2)], [.1, S => S.box('#app-user-gate div||비밀번호를 여러 번')]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.slide(flow('자료는 모두 사내 NAS 에', [['🖥️', '내 컴퓨터의 앱', '크롬에서 열기'], ['🗄️', '사내 NAS', '프로젝트 · 노트 · 문서'], ['👥', '팀원의 앱', '같은 자료를 함께']], { on: [1], arrow: '⇄' })); }]],
        [[.0, async S => { await S.ev(`_appUserClosePicker(); void 0`); await S.slide(); await S.click('#settings-menu-btn'); }], [.14, S => S.click('#login-settings-btn')], [.32, S => S.zoom('#saplogin-box', 1.6)], [.4, S => S.box('#saplogin-box div||그룹웨어', '#saplogin-box div||JIRA 로그인')], [.75, S => S.box()]]
    ]
});
