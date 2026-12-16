import { runScene } from './studio.mjs';
import { flow, desktop, download } from './slides.mjs';
// 설치 창의 글은 kortek_setup.bat 이 실제로 찍는 글 그대로다 — 그 파일을 고치면 여기도 고칠 것.
const HEAD = ['===========================================================', '  KORTEK 백엔드 — 한 번에 설치', '===========================================================', ''];
const RUN = [...HEAD, '[1/5] 이미 설치되어 있는지 확인 중...', '[2/5] Python 확인 중...', '      Python 이 없습니다 — 자동으로 설치해 봅니다', '      Python 확인 완료', '[3/5] 백엔드 파일 내려받는 중...', '      압축 풀기 완료', '[4/5] 시작프로그램 등록 + 서버 시작...', '[5/5] 서버가 뜨는지 확인 중... (최초 1회는 몇 분 걸립니다)'];
const AGAIN = [...HEAD, '[1/5] 이미 설치되어 있는지 확인 중...', '[2/5] Python 확인 중...', '      Python 이 없습니다 — 자동으로 설치해 봅니다', '', '[안내] Python 은 설치했습니다. 다만 이 창은 설치 전의 환경을', '   들고 있어서 바로 이어서 할 수가 없습니다', '   — 이 파일을 한 번만 더 더블클릭해주세요.'];
const NOWINGET = [...HEAD, '[1/5] 이미 설치되어 있는지 확인 중...', '[2/5] Python 확인 중...', '', '[주의] 이 PC 에는 winget 이 없어 Python 을 자동 설치할 수 없습니다.', '   브라우저에 python.org 를 열어 드립니다. 설치 화면에서', '   "Add Python to PATH" 를 반드시 체크하고, 설치가 끝나면', '   이 파일을 다시 더블클릭해주세요.'];
const DONE = [...HEAD, '[5/5] 서버가 뜨는지 확인 중...', '', '[완료] 서버가 떴습니다.', '   다음부터는 PC 를 켤 때 자동으로(조용히) 실행됩니다.', '', '이제 앱으로 돌아가 새로고침(F5) 하세요.'];
const show = (S, id) => S.ev(`document.getElementById('${id}').style.visibility = 'visible'; void 0`);
const lines = async (S, from, to) => { for (let i = from; i <= to; i++) { await show(S, 'v-cmd-' + i); await S.hold(.08); } };
const OFF = `_storageBanner('storage-nas-offline-banner', '#fdecea', '#e05c4a', '#a3281c', '🗄️ 사내 NAS 에 연결하지 못했습니다 — <b>백엔드(kortek_backend)가 꺼져 있습니다.</b> 작업 표시줄에 검은 창이 있는지 확인하거나, 설치 안내를 보세요.', [{ label: '📥 설치 안내', primary: true, onClick: () => storageOpenBackendGuide() }]); void 0`;
const GATE = `appUserOpenPicker().then(() => { document.getElementById('app-user-id').value = ''; })`;
const BN = '#storage-nas-offline-banner', DL = 'a[onclick*="downloadSetupBat"]';
await runScene({
    no: '1-2',
    setup: async S => { await S.ev(`window.downloadSetupBat = () => {}; ${OFF}`); await S.ev(GATE); },
    acts: [
        [[.3, S => S.zoom(BN, 1.7)], [.42, S => S.box(BN)]],
        [[.0, async S => { await S.box(); await S.zoom(); await S.slide(flow('백엔드 = 다리', [['🖥️', '앱', '크롬에서 열기'], ['⚙️', '백엔드', '내 컴퓨터에서 조용히'], ['🏢', '사내 시스템', '저장소 · SAP · 메일']], { on: [1], arrow: '⇄', note: '컴퓨터마다 한 번만 설치합니다' })); }]],
        [[.0, async S => { await S.slide(); await S.click(BN + ' button||설치 안내', .5); await S.ev(`_appUserClosePicker(); document.querySelector('${BN}').remove(); void 0`); await S.hold(.9); }], [.28, async S => { await S.zoom(DL, 1.6, .5); await S.click(DL, .5); }], [.56, async S => { await S.zoom(null, 1, .3); await S.slide(download()); S.cursor(1); }], [.76, async S => { await S.tap('#v-keep', 1, .6); await S.ev(`document.getElementById('v-dlmsg').textContent = '완료'; document.getElementById('v-dlmsg').style.color = '#2c7a3f'; document.getElementById('v-dlbtn').style.visibility = 'hidden'; void 0`); }]],
        [[.0, async S => { await S.slide(desktop(RUN)); await S.tap('#v-file', 2, .6); await show(S, 'v-cmd'); await lines(S, 0, 5); }], [.2, async S => { await lines(S, 6, 6); await S.box('#v-cmd-6'); }], [.46, async S => { await lines(S, 7, 7); await S.box('#v-cmd-6', '#v-cmd-7'); }], [.58, async S => { await S.box(); await lines(S, 8, 9); }], [.72, S => lines(S, 10, 10)], [.84, S => lines(S, 11, 11)]],
        [[.0, async S => { await S.slide(desktop(AGAIN, true)); await S.hold(.4); await S.box('#v-cmd-8', '#v-cmd-10'); }], [.6, async S => { await S.box(); await S.tap('#v-file', 2, .6); }], [.78, async S => { await S.slide(desktop(RUN)); await S.ev(`document.getElementById('v-cmd-6').style.display = 'none'; void 0`); await show(S, 'v-cmd'); await lines(S, 0, 5); await lines(S, 7, 11); }]],
        [[.0, async S => { await S.slide(desktop(NOWINGET, true)); await S.box('#v-cmd-7'); }], [.3, S => S.box('#v-cmd-8')], [.5, S => S.box('#v-cmd-9')], [.82, S => S.box('#v-cmd-10')]],
        [[.0, async S => { await S.box(); await S.slide(desktop(DONE, true)); await S.box('#v-cmd-6'); }], [.4, async S => { await S.box(); S.cursor(0); await S.ev(GATE); await S.ev(`document.querySelectorAll('#saplogin-modal,#saplogin-overlay').forEach(e => e.style.display = 'none'); void 0`); await S.slide(); }]]
    ], rest: { 4: .6, 5: .6, 7: 1 }
});
