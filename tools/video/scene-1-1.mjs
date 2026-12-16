import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { runScene, findFfmpeg } from './studio.mjs';
import { title } from './slides.mjs';
// 완성된 장면의 한 토막을 이어 보여 준다. 아래쪽 자막 줄은 잘라 낸다. [장면, 시작 초, 길이 초]
const cut = async (S, no, from, sec) => {
    const dir = path.resolve(`video-out/work/1-1/${no}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    execFileSync(findFfmpeg(), ['-v', 'error', '-ss', String(from), '-t', String(sec), '-i', `video-out/${no}.mp4`, '-vf', 'crop=1584:891:(iw-1584)/2:0,scale=1920:1080', '-q:v', '3', path.join(dir, '%04d.jpg')]);
    const fr = fs.readdirSync(dir).sort();
    for (let i = 0; i < (process.env.DRAFT === '1' ? 1 : fr.length); i++) {
        const src = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, fr[i])).toString('base64');
        if (!i && !cut.on) { await S.slide(`<img id="clip" style="position:absolute;inset:0;width:100%;height:100%;" src="${src}">`); cut.on = true; }
        else await S.ev(`(async () => { const c = document.getElementById('clip'); c.src = ${JSON.stringify(src)}; await c.decode(); })()`);
        await S.frame();
    }
};
const CUTS = JSON.parse(fs.readFileSync(new URL('./opening-cuts.json', import.meta.url)));
await runScene({
    no: '1-1',
    setup: S => S.slide(title('', '')),
    acts: [
        [[.0, async S => { for (const c of CUTS.a) await cut(S, ...c); }]],
        [[.0, async S => { for (const c of CUTS.b) await cut(S, ...c); }]],
        [[.0, S => S.slide(title('KORTEK PM', '프로젝트 관리 사용 안내'))]]
    ], rest: { 0: .3, 2: 1 }
});
