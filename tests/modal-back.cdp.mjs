// ↩ 모든 창에 [← 돌아가기] 가 하나씩, 보이는 자리에 있고, 누르면 닫히고 연 자리가 깜박이는가 (js/143).
//    창마다: 열린 뒤 제자리에 가만히 있나(떨림) · 창에 밀린 뒤 페이지의 제목 줄이 안 깨졌나 · 화면의 단추를 진짜 마우스로 눌러 열기 → 단추 수·자리·겹침·잘림 → 진짜 마우스로 돌아가기 → 닫혔나·누른 단추가 깜박이나.
//    진짜 앱·가상 자료(studio). 실행: node tests/modal-back.cdp.mjs [창 이름 일부] [화면 폭 1366] [캡처 폴더]
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WINS as ALL, PREP } from './modal-windows.mjs';
const pickName = process.argv[2] || '', W = +(process.argv[3] || 1366), shot = process.argv[4];
const WINS = ALL.filter((w) => w[0].includes(pickName)), N = Math.min(3, WINS.length), res = [];
const BACK = '[data-nav-back]';
const wait = (p, ms) => Promise.race([p, sleep(ms).then(() => '')]);
async function run(k) {
    const S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'mback-')) });
    await S.cdp('Emulation.setDeviceMetricsOverride', { width: W, height: W > 1500 ? 1056 : 768, deviceScaleFactor: 1, mobile: false });
    const click = async (p) => { for (const type of ['mousePressed', 'mouseReleased']) await S.cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); };
    await S.load(); await S.openDemo(); await sleep(1000); await S.ev(PREP);
    // 여는 단추 — 화면(#app-main) 안에 둔다. 누르면 창을 여는 식이 돈다(사람이 누르는 것과 같은 길)
    await S.ev(`(()=>{const b=document.createElement('button');b.id='zz-open';b.textContent='열기';b.style.cssText='position:absolute;left:480px;top:2px;z-index:60;width:60px;height:24px;';const m=document.getElementById('app-main');if(getComputedStyle(m).position==='static')m.style.position='relative';m.appendChild(b);b.onclick=()=>{window.__err='';try{Promise.resolve((0,eval)('(async()=>{await '+window.__open+'})()')).catch(e=>{window.__err=e.message})}catch(e){window.__err=e.message}};
      window.__box=(id)=>{let b=document.getElementById(id);if(b&&b.classList.contains('modal-overlay')&&b.firstElementChild)b=b.firstElementChild;return b&&b.offsetWidth?b:null};
      window.__look=(id)=>{const b=__box(id);if(!b)return null;const a=[...b.querySelectorAll(${JSON.stringify(BACK)})].filter(e=>e.offsetWidth),r=b.getBoundingClientRect(),o={n:a.length};if(!a.length)return o;
        const q=a[0].getBoundingClientRect(),h=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2);
        o.p=[q.left+q.width/2,q.top+q.height/2];const hd=document.getElementById((window._mreszHeaderIds||{})[b.id]||'')||b.firstElementChild,hr=hd.getBoundingClientRect(),x=window._findModalCloseBtn(hd),xr=x&&x.getBoundingClientRect();o.own=window.MODAL_BACK_OWN[b.id]?1:0;o.inHd=hd.contains(a[0]);o.gap=xr?Math.round(xr.left-q.left):-1;o.dy=xr?Math.round(q.top-xr.top):99;o.w=Math.round(q.width);o.h=Math.round(q.height);o.hh=Math.round(hr.height);o.ov=hd.scrollWidth-hd.clientWidth;o.rt=xr?Math.round(r.right-xr.right):-1;o.out=[...hd.querySelectorAll('button,input,select')].filter(e=>{const c=e.getBoundingClientRect();return e.offsetWidth&&getComputedStyle(e).position!=='absolute'&&(c.top<hr.top||c.bottom>hr.bottom+1)}).map(e=>e.id||e.textContent.trim()||e.tagName);const L=[...hd.querySelectorAll('*')].filter(e=>e.offsetHeight),H=L.map(e=>e.offsetHeight);const css0=a[0].style.cssText;a[0].style.setProperty('display','none','important');o.wrap=L.filter((e,i)=>e.offsetHeight&&e.offsetHeight<H[i]-3).map(e=>(e.id||e.textContent.trim().slice(0,12)||e.tagName));o.hh0=Math.round(hd.getBoundingClientRect().height);a[0].style.cssText=css0;
        o.in=q.left>=r.left-1&&q.right<=r.right+1&&q.top>=r.top-1&&q.bottom<=r.bottom+1&&q.bottom<=innerHeight&&q.right<=innerWidth;o.hit=!!h&&a[0].contains(h);o.over=h?(h.id||h.className||h.tagName):'';
        return o};return 1})()`);
    for (let i = k; i < WINS.length; i += N) {
        const [box, open, , pre] = WINS[i]; const r = { i, box, bad: [] }; res.push(r);
        try {
            await S.ev('__shut()'); if (pre) { await wait(S.ev(`(async()=>{try{await ${pre}}catch(e){}})()`), 4000); await sleep(pre.includes('planner') ? 2000 : 300); await S.ev('__shut()'); }
            const ex = /^__revs/.test(open) ? `(${open})` : open;
            await S.ev(`(()=>{const b=document.getElementById('drive-file-modal'),x=b&&b.offsetWidth&&window._findModalCloseBtn(document.getElementById('drive-drag-handle'));if(x)x.click();return 1})()`);   // 시작할 때 늦게 뜨는 불러오기 창(#app-main 안이라 __shut 이 못 닫는다)
            const at = await S.ev(`(()=>{window.__open=${JSON.stringify(ex)};const q=document.getElementById('zz-open').getBoundingClientRect(),h=document.elementFromPoint(q.left+20,q.top+12);return [q.left+20,q.top+12,h&&h.id==='zz-open'?1:0,h?(h.id||h.className||h.tagName)+' < '+((h.closest('body > *')||{}).id||''):'']})()`);
            if (!at[2]) { r.bad.push('여는 단추가 가려짐: ' + at[3]); continue; } await S.ev(`(()=>{clearInterval(window.__jt);window.__jx=[];window.__jt=setInterval(()=>{const b=__box('${box}');if(!b)return;const x=Math.round(b.getBoundingClientRect().left);if(__jx[__jx.length-1]!==x)__jx.push(x)},8);return 1})()`); await click(at);
            let o = null; for (let t = 0; t < 12 && !(o && o.n); t++) { await sleep(300); o = await S.ev(`__look('${box}')`); }
            await sleep(700); o = await S.ev(`__look('${box}')`); const jx = await S.ev('clearInterval(__jt),__jx'), hb = await S.ev(`[...document.querySelectorAll('#app-main .hfit-h')].filter(h=>h.offsetWidth&&_hdrBroken(h)).map(h=>(h.closest('.tab-panel')||h).id)`);
            if (!o) { r.no = await S.ev('window.__err') || '안 열림'; continue; }
            Object.assign(r, o);
            if (jx.length > 5) r.bad.push('창이 떨림 ' + jx.length + '번: ' + jx.slice(-3).join('↔')); if (hb.length) r.bad.push('뒤 페이지 제목 줄이 깨짐: ' + hb.join(','));
            if (shot) writeFileSync(join(shot, box + '.png'), Buffer.from((await S.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
            if (box === 'mc-add-unit-overlay' || box === 'drive-file-modal') { if (o.n) r.bad.push('붙으면 안 되는 창'); continue; }   // ✕ 없는 작은 물음창 · 프로젝트 불러오기(시작 화면)
            if (o.n !== 1) r.bad.push('단추 ' + o.n + '개'); if (!o.n) continue;
            if (!o.inHd) r.bad.push('제목 줄이 아님'); if (o.gap < 20 || o.gap > 106 || o.dy) r.bad.push('✕ 묶음이 아님'); if (o.w !== o.h) r.bad.push('정사각이 아님'); if (o.ov > 1 || o.rt > 24) r.bad.push('제목 줄이 깨짐'); if (o.out.length) r.bad.push('제목 줄 밖으로 삐짐: ' + o.out.join(',')); if (o.hh > o.hh0 || o.wrap.length) r.bad.push('← 때문에 줄바꿈: ' + o.wrap.join(',') + ' ' + o.hh0 + '→' + o.hh);
            if (!o.in) r.bad.push('창 밖/잘림'); if (!o.hit) r.bad.push('가려짐:' + o.over);
            if (!o.in || !o.hit) continue;
            await S.ev(`(()=>{const z=document.getElementById('zz-open'),t=performance.now();clearInterval(window.__bt);window.__bk=0;window.__bt=setInterval(()=>{if(!__bk&&/inset/.test(z.style.boxShadow))__bk=Math.round(performance.now()-t)},10);return 1})()`); await click(o.p); await sleep(350); for (let t = 0; t < 10 && !(await S.ev('__bk')); t++) await sleep(100);
            const c = await S.ev(`[!!__box('${box}'), window.__bk]`);
            r.bk = c[1]; if (c[0]) r.bad.push('안 닫힘'); if (!c[1] && !o.own) r.bad.push('연 자리 안 깜박임'); await sleep(1300);
        } catch (e) { r.bad.push('예외 ' + e.message.slice(0, 80)); }
    }
    await S.close();
}
await Promise.all(Array.from({ length: N }, (_, k) => run(k)));
res.sort((a, b) => a.i - b.i);
const no = res.filter((r) => r.no), bad = res.filter((r) => r.bad.length);
bad.forEach((r) => console.log('FAIL ' + r.box, '| ' + r.bad.join(' · '), `| gap${r.gap} dy${r.dy} ${r.w}x${r.h} 제목줄${r.hh} 넘침${r.ov} 오른쪽${r.rt}`));
console.log('못 잰 창 ' + no.length + ': ' + no.map((r) => r.box + '(' + r.no + ')').join(', '));
console.log((res.length - no.length - bad.length) + '/' + (res.length - no.length));
console.log('깜박이기까지 가장 늦은 창: ' + res.filter((r) => r.bk).sort((a, b) => b.bk - a.bk).slice(0, 3).map((r) => r.box + ' ' + r.bk + 'ms').join(', '));
process.exit(bad.length ? 1 : 0);
