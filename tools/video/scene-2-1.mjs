// 🎬 2-1 한눈에 보는 화면 —  node tools/video/scene-2-1.mjs <작업폴더> <출력.mp4>
import fs from 'node:fs';
import path from 'node:path';
import { openStudio, readScene, makeVoice, mux, sleep } from './studio.mjs';

const work = path.resolve(process.argv[2] || 'video-work'), out = path.resolve(process.argv[3] || path.join(work, '2-1.mp4'));
const sc = readScene('2-1'), voices = makeVoice(sc.rows, path.join(work, 'voice'), 1);
console.log('음성', voices.map(v => v.sec.toFixed(1)).join(' / '), '초');
const S = await openStudio({ workDir: work });
try {
    await S.load(); await S.openDemo();
    await S.ev(`(() => { window.showToast = () => {}; globalData.forEach(r => { if (r) r._wbsCollapsed = false; }); renderTable(globalData); window.applyFilters && applyFilters(); })()`);
    await sleep(9000);   // 열 때 뜬 안내창이 사라질 때까지
    const side = t => `#app-sidebar .sb-item[data-tab="${t}"]`;
    const chip = 'div.modal-taskbar-chip:first-child, #modal-taskbar .modal-taskbar-chip';
    // 줄마다: [음성의 몇 % 지점에, 할 일]
    const acts = [
        [[.42, () => S.box('#file-menu-btn', '#settings-menu-btn')], [.60, () => S.box('#sb-nav', '#sb-nav-bottom')], [.80, () => S.box(chip, '#mtl-wb')]],
        [[0, () => S.box()], [.04, () => S.click('#file-menu-btn')], [.36, () => S.click('#ai-menu-btn')], [.52, () => S.click('#settings-menu-btn')], [.70, async () => { await S.click('#settings-menu-btn'); await S.box('#current-project-filename'); await S.point('#current-project-filename'); }]],
        [[0, () => S.box('#sb-nav')], [.36, () => S.box('#sb-nav-bottom')], [.66, async () => { await S.box(); await S.drag(side('mctable'), -84); await S.move(560, 880, .6); }]],
        [[0, () => S.box(chip, '#mtl-wb')], [.36, async () => { await S.box(); await S.cap(sc.rows[3].cap, 34); await S.click(chip); }], [.84, () => S.click('#gantt-qa-drag .modal-min-btn')]],
        [[0, () => S.click(side('briefspec'))], [.22, () => S.point('#tab-briefspec .hdr-find-btn')], [.50, () => S.box('#tab-briefspec .hdr-find-btn', '#px-share-briefspec')], [.72, async () => { await S.box(); await S.click(side('mctable')); await S.box('#tab-mctable .hdr-find-btn', '#px-share-mctable'); }]]
    ];
    S.begin(); const w0 = Date.now(); await S.hold(.8);
    for (let i = 0; i < sc.rows.length; i++) {
        const at = voices[i].at = S.t; await S.cap(sc.rows[i].cap);
        for (const [p, fn] of acts[i]) { const late = S.t - (at + voices[i].sec * p); if (late > .3) console.log(`늦음 ${i + 1}번 줄 ${p}: ${late.toFixed(1)}초`); await S.until(at + voices[i].sec * p); await fn(); }
        await S.until(at + voices[i].sec + .6);
    }
    await S.box(); await S.cap(''); await S.hold(.8);
    console.log('길이', S.t.toFixed(1), '초 · 찍는 데', Math.round((Date.now() - w0) / 1000), '초');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    mux({ shots: S.shots, voices, rows: sc.rows, out });
    console.log('완성', out, (fs.statSync(out).size / 1e6).toFixed(1) + 'MB');
} catch (e) { console.error('실패:', e.message); await S.shot(path.join(work, 'fail.png')).catch(() => { }); process.exitCode = 1; } finally { await S.close(); }
process.exit();
