// 🔝 이미 열려 있는 창을 다시 열면(다른 내용으로) 맨 앞에 나오는가 — 창마다 열기 → 다른 창으로 덮기 → 다시 열기 → 화면 점 검사(elementFromPoint).
//    진짜 앱·가상 자료(촬영기 studio, 바깥으로 안 나간다). 실행: node tests/modal-reopen-front.cdp.mjs [창 이름 일부]
//    창을 새로 만들면 tests/modal-windows.mjs 의 WINS 에 한 줄 — [상자 id, 여는 식, (다르면) 다시 여는 식, (있으면) 먼저 할 식]
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WINS as ALL, PREP } from './modal-windows.mjs';
const WINS = ALL.filter((w) => !process.argv[2] || w[0].includes(process.argv[2]));
const N = Math.min(4, WINS.length), res = [];
const wait = (p, ms) => Promise.race([p, sleep(ms).then(() => '__늦음')]);
async function run(k) {
    const S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'reopen-')) });
    await S.load(); await S.openDemo(); await sleep(1500);
    await S.ev(PREP);
    for (let i = k; i < WINS.length; i += N) {
        const [box, open, again, pre] = WINS[i]; let a = '', b = '';
        const go = (x) => wait(S.ev(`(async()=>{window.__al='';try{await ${/^__revs/.test(x) ? `(${x})` : x};return ''}catch(e){return '오류 '+e.message}})()`), 5000);   // 다 열릴 때까지(NAS 읽기를 기다리는 창이 있다)
        try {
            await S.ev('__shut()'); if (pre) { await go(pre); await sleep(pre.includes('planner') ? 2500 : 350); }
            await S.ev('__cover(1)');   // 처음 열 때도 다른 창이 이미 떠 있는 상황
            const e1 = await go(open); await sleep(700); a = await S.ev(`__top('${box}')`); await S.ev('__cover(0)');
            if (a === '안 열림') { a += ' ' + (e1 || await S.ev('window.__al')); } else {
                await S.ev('__cover(1)'); await go(again || open); await sleep(600); b = await S.ev(`__top('${box}')`);
                await S.ev('__cover(0)');
            }
        } catch (e) { b = '예외 ' + e.message.slice(0, 80); }
        res.push([i, box, a, b]);
    }
    await S.close();
}
await Promise.all(Array.from({ length: N }, (_, k) => run(k)));
res.sort((x, y) => x[0] - y[0]);
const bad = res.filter((r) => r[2] !== '안 열림' && !r[2].startsWith('안 열림') && (r[2] !== '앞' || r[3] !== '앞')), no = res.filter((r) => r[2].startsWith('안 열림'));
bad.forEach((r) => console.log('FAIL ' + r[1], '| 처음', r[2], '| 다시', r[3]));
console.log('못 잰 창 ' + no.length + ': ' + no.map((r) => r[1] + '(' + r[2].slice(5) + ')').join(', '));
console.log((res.length - bad.length - no.length) + '/' + (res.length - no.length));
process.exit(bad.length ? 1 : 0);
