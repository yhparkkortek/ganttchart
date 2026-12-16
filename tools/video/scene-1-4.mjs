import { runScene } from './studio.mjs';
import { flow } from './slides.mjs';
await runScene({
    no: '1-4',
    setup: S => S.ev(`localStorage.removeItem('gemini_api_key'); ['mail-gemini-key', 'mail-key-status'].forEach(i => { const e = document.getElementById(i); if (e) { e.value = ''; e.textContent = ''; } }); window.saveGeminiKey = () => { document.getElementById('mail-key-status').textContent = '✅ 저장했습니다'; document.getElementById('mail-gemini-key').value = ''; }; void 0`),
    acts: [
        [[.4, S => S.click('#ai-menu-btn')], [.7, S => S.click('#ai-analysis-settings-btn')]],
        [[.0, S => S.click('#ai-set-sec-model-label')], [.14, S => S.zoom('#mail-ai-provider', 1.9)], [.22, S => S.select('#mail-ai-provider', 'gemini')], [.4, S => S.point('#mail-key-link-btn')], [.46, S => S.box('#mail-key-link-btn')], [.62, async S => { await S.box(); await S.slide(flow('발급 페이지에서', [['👤', '로그인', '구글 계정'], ['🔑', '키 만들기', 'Create API key'], ['📋', '복사', '남에게 보이지 않게']])); }]],
        [[.0, async S => { await S.slide(); await S.click('#mail-gemini-key'); }], [.35, async S => { await S.ev(`document.getElementById('mail-gemini-key').value = 'demo-key-not-real-000000000000'; void 0`); await S.hold(.4); }], [.55, S => S.click('#mail-key-save-btn')]],
        [[.0, async S => { await S.zoom(); await S.slide(flow('무료 키를 쓸 때', [['🎟️', '하루 한도', '정해진 횟수까지'], ['⏸️', '넘으면', 'AI 기능만 잠시 멈춤'], ['✅', '나머지 기능', '그대로 사용']], { note: '키는 본인만 사용합니다' })); }], [.75, async S => { }]]
    ]
});
