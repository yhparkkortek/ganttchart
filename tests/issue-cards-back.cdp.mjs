// ↩ 이슈 카드 창의 [← 돌아가기] — 보드에서 고른 카드면 보드로, 다른 화면에서 열었으면 연 자리로. 진짜 앱·진짜 마우스, 가상 자료(studio).
//    실행: node tests/issue-cards-back.cdp.mjs [캡처 폴더 절대 경로]
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const shot = process.argv[2], S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'wbback-')) });
let pass = 0, fail = 0; const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const click = async (p, w = 1100) => { if (!p) throw new Error('누를 곳이 없다'); for (const type of ['mousePressed', 'mouseReleased']) await S.cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await sleep(w); };
const at = (js) => S.ev(`(()=>{const e=${js};if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.left+Math.min(r.width/2,60),r.top+Math.min(r.height/2,14)]})()`);
// 창 상태: '' 닫힘 · '보드' · '카드 <이름>'
const st = () => S.ev(`(()=>{const m=document.getElementById('wb-box');if(!m||!m.offsetWidth)return '';if(document.getElementById('wb-board'))return '보드';const t=document.getElementById('wb-title-in');return '카드 '+(t?(t.value||t.textContent):'?')})()`);
const lit = () => S.ev(`[...document.querySelectorAll('*')].filter(e=>e.style&&/inset/.test(e.style.boxShadow)).map(e=>(e.id||e.dataset.wbCard||e.className||e.tagName)+':'+(e.textContent||'').trim().slice(0,30)).join(' | ')`);
const back = () => at(`document.querySelector('#wb-box [data-nav-back]')`);
const pic = async (n) => { if (shot) writeFileSync(join(shot, n + '.png'), Buffer.from((await S.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64')); };
try {
    await S.cdp('Emulation.setDeviceMetricsOverride', { width: 2000, height: 1056, deviceScaleFactor: 1, mobile: false });
    await S.load(); await S.openDemo(); await sleep(1000);
    await S.ev(`(()=>{localStorage.removeItem('gantt_modal_pos_v1');localStorage.removeItem('gantt_pb_cards_v1');switchTab('gantt');wbClose();localStorage.removeItem('gantt_pb_cards_v1');switchTab('planner');return 1})()`); await sleep(4500);
    chk(await st() === '보드', `상황판에서 저절로 열림 — ${await st()}`);
    const m = await S.ev(`(()=>{const r=document.getElementById('wb-box').getBoundingClientRect();return [r.right,r.top]})()`), b = await back();
    chk(b && m[0] - b[0] < 160 && b[1] - m[1] < 50, '돌아가기는 창 제목 줄 오른쪽'); await pic('wb-board');
    // ① 떠 있는 창에 상황판 줄로 카드 띄우기 → 돌아가면 창은 그대로, 보드로
    await click(await at(`document.querySelector('#tab-planner [onclick*="wbOpenBundle"]')`)); let a = await st(); await pic('wb-card'); await click(await back(), 300);
    let l = await lit(); chk(/^카드/.test(a) && await st() === '보드' && /pb-/.test(l), `상황판 줄 "${a}" → 창은 두고 보드로, 누른 줄 깜박임 — ${l}`); await sleep(1700);
    // ② 보드에서 카드 → 돌아가면 보드(그 카드 깜박임)
    await click(await at(`document.querySelector('#wb-board [data-wb-card]')`)); a = await st(); await click(await back(), 300); l = await lit();
    chk(/^카드/.test(a) && await st() === '보드' && l.length > 0, `보드에서 고른 "${a}" → 보드, 그 카드 깜박임 — ${l.slice(0, 60)}`); await sleep(1700);
    // ③ 다른 화면(일일 노트 목록의 카드 이름표)에서 열기 → 돌아가면 닫히고 그 줄로
    await S.ev(`(()=>{switchTab('daily');return 1})()`); await sleep(3000); chk(await st() === '', '노트 화면으로 가면 카드 창은 닫힘');
    const z = `[getComputedStyle(document.getElementById('modal-taskbar')).zIndex,document.getElementById('app-sidebar').style.zIndex].join()`, z0 = await S.ev(z);
    const tag = `[...document.querySelectorAll('#tab-daily .wb-tag')].find(e=>e.offsetWidth)`;
    await click(await at(tag)); a = await st(); await click(await back(), 300); l = await lit();
    chk(/^카드/.test(a) && await st() === '' && l.length > 0, `노트 목록 이름표로 연 "${a}" → 닫히고 그 줄 — ${l.slice(0, 80)}`); await sleep(1700);
    // ④ 하단 칩으로 열기 → 보드 → 카드 → 돌아가기 둘(보드 → 닫힘)
    await click(await at(`document.querySelector('#modal-taskbar #mtl-wb') || [...document.querySelectorAll('#modal-taskbar *')].filter(e=>/이슈 카드/.test(e.textContent)).pop()`)); a = await st();
    await click(await at(`document.querySelector('#wb-board [data-wb-card]')`)); const c = await st(); await click(await back(), 400); const d = await st(); await click(await back(), 400);
    chk(a === '보드' && /^카드/.test(c) && d === '보드' && await st() === '', `하단 칩: ${a} → ${c} → ${d} → 닫힘"${await st()}"`);
    chk(await S.ev(z) === z0, `사이드바·하단 바의 앞뒤 순서 그대로 — ${z0} → ${await S.ev(z)}`);
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
console.log(pass + '/' + (pass + fail)); await S.close(); process.exit(fail ? 1 : 0);
