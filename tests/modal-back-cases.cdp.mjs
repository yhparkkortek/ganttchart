// ↩ 돌아가기의 갈림길 — 창 위의 창 · 접었다 편 창 · 화면을 바꾸며 연 창 · 페이지를 옮겼다 온 창 · 안 닫히는 창 · 저절로 뜬 창 (js/143).
//    진짜 앱·진짜 마우스, 가상 자료(studio). 실행: node tests/modal-back-cases.cdp.mjs
import { openStudio, sleep } from '../tools/video/studio.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PREP } from './modal-windows.mjs';
const S = await openStudio({ workDir: mkdtempSync(join(tmpdir(), 'mbc-')) });
let pass = 0, fail = 0; const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
const click = async (js, w = 900) => { const p = await S.ev(`(()=>{const e=${js};if(!e)return null;const r=e.getBoundingClientRect();return r.width?[r.left+r.width/2,r.top+r.height/2]:null})()`); if (!p) throw new Error('누를 곳이 없다 ' + js); for (const type of ['mousePressed', 'mouseReleased']) await S.cdp('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 }); await sleep(w); };
const open = (id) => S.ev(`(()=>{const b=document.getElementById('${id}');return !!(b&&b.offsetWidth)})()`);
const tab = () => S.ev(`(document.querySelector('.concept-tab-panel.active')||{id:(window._activeTabName||'')}).id||[...document.querySelectorAll('[id^="tab-"]')].filter(e=>e.offsetWidth).map(e=>e.id).join()`);
const lit = () => S.ev(`[...document.querySelectorAll('*')].filter(e=>e.style&&/inset/.test(e.style.boxShadow)).map(e=>e.id||e.className).join(' | ')`);
const back = (id) => `document.querySelector('#${id} [data-nav-back]')`;
const btn = (id, js, parent = "document.getElementById('app-main')", at = 'left:480px;top:2px') => S.ev(`(()=>{const o=document.getElementById('${id}');if(o)o.remove();const b=document.createElement('button');b.id='${id}';b.textContent='열기';b.style.cssText='position:absolute;${at};z-index:60;width:60px;height:24px;';b.onclick=()=>{${js}};const m=${parent};if(getComputedStyle(m).position==='static')m.style.position='relative';m.appendChild(b);return 1})()`);
try {
    await S.cdp('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await S.load(); await S.openDemo(); await sleep(800); await S.ev(PREP); await S.ev(`(()=>{window.__shut();switchTab('gantt');return 1})()`); await sleep(500);
    // ① 창 위의 창
    await btn('zz-a', 'openAiToolsSettingsModal()'); await click(`document.getElementById('zz-a')`);
    await btn('zz-b', 'openMyTeamModal()', "document.getElementById('ai-tools-settings-box')", 'left:120px;top:60px'); await click(`document.getElementById('zz-b')`);
    chk(await open('my-team-box'), '설정 창 안에서 다른 창을 연다'); await click(back('my-team-box'), 250);
    let l = await lit(); chk(!await open('my-team-box') && await open('ai-tools-settings-box') && l === 'zz-b', `돌아가면 앞 창은 그대로, 누른 곳 깜박임 — ${l}`); await sleep(1600);
    // ② 접었다 펴도 처음 연 자리를 지킨다
    await click(`document.querySelector('#ai-tools-settings-box .modal-min-btn')`); chk(!await open('ai-tools-settings-box'), '접으면 사라짐');
    await click(`[...document.querySelectorAll('#modal-taskbar .modal-taskbar-chip')].find(e=>e.dataset.mtId==='ai-tools-settings-box').querySelector('.mtc-restore-btn')`); chk(await open('ai-tools-settings-box'), '칩으로 다시 폄');
    await click(back('ai-tools-settings-box'), 250); l = await lit(); chk(!await open('ai-tools-settings-box') && l === 'zz-a', `접었다 편 창도 처음 연 자리로 — ${l}`); await sleep(1600);
    // ③ 화면을 바꾸며 여는 창(플래너 화면) — 누르기 전 화면으로
    const t0 = await tab(); await btn('zz-a', "switchTab('weekly')"); await click(`document.getElementById('zz-a')`, 1800); const p1 = await open('pv-box');
    await click(back('pv-box'), 700); chk(p1 && !await open('pv-box') && await tab() === t0, `간트에서 연 주간 정리 → 간트로 — ${t0} → ${await tab()}`); await sleep(1600);
    // ④ 페이지를 옮겼다 돌아온 창(js/82 가 숨겼다 다시 띄움)
    await S.ev(`(()=>{switchTab('alarm');return 1})()`); await sleep(700); await btn('zz-a', 'openAlarmModal(0)'); await click(`document.getElementById('zz-a')`);
    await S.ev(`(()=>{switchTab('gantt');return 1})()`); await sleep(600); const hid = !await open('alarm-modal'); await S.ev(`(()=>{switchTab('alarm');return 1})()`); await sleep(700); const re = await open('alarm-modal');
    await click(back('alarm-modal'), 250); l = await lit(); chk(hid && re && !await open('alarm-modal') && l === 'zz-a', `옮겼다 온 창도 처음 연 자리로 — ${l}`); await sleep(1600);
    // ⑤ ✕ 가 닫기를 거절하면(적던 것 확인) 창도 화면도 그대로
    await click(`document.getElementById('zz-a')`); await S.ev(`(()=>{const h=document.getElementById(window._mreszHeaderIds['alarm-modal']);const x=window._findModalCloseBtn(h);x.__k=x.onclick;x.onclick=()=>{};x.removeAttribute('onclick');window.__x=x;return 1})()`);
    await click(back('alarm-modal'), 500); l = await lit(); chk(await open('alarm-modal') && !l, `안 닫히면 아무 데도 안 간다 — "${l}"`); await S.ev(`(()=>{window.__x.onclick=window.__x.__k;return 1})()`);
    await S.ev(`__shut()`); await sleep(300);
    // ⑥ 저절로 뜬 창 — 누른 적이 없으면 닫기만
    await sleep(15200); await S.ev(`(()=>{openMyTeamModal();return 1})()`); await sleep(600); await click(back('my-team-box'), 250); l = await lit();
    chk(!await open('my-team-box') && !l, `저절로 뜬 창은 닫기만 — "${l}"`);
    // ⑧ 기안 — 문서 창 위에 편 표 창의 돌아가기는 표만 접는다(✕ 는 기안 전체 취소라 적던 것이 날아간다)
    await btn('zz-a', '__apv(1)'); await click(`document.getElementById('zz-a')`, 1500); chk(await open('apvdoc-box') && !await open('apv-box'), '기안: 문서 창이 주 창');
    await click(`document.getElementById('apvdoc-table-btn')`); chk(await open('apv-box'), '표로 보기 → 표 창');
    await S.ev(`(()=>{const v=document.getElementById('apv-v-1');v.value='고친 값';v.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`); await sleep(500);
    await click(back('apv-box')); chk(!await open('apv-box') && await open('apvdoc-box') && await S.ev(`!!window._apvPending&&document.getElementById('apv-v-1').value`) === '고친 값', '표 창에서 돌아가기 → 문서 창, 적던 값 그대로');
    await click(back('apvdoc-box'), 250); l = await lit(); chk(!await open('apvdoc-box') && !await open('apv-box') && l === 'zz-a', `문서 창에서 돌아가기 → 연 자리 — ${l}`); await sleep(1600);
    // ⑦ 영어 화면
    await S.ev(`(()=>{window._currentLang='en';openMyTeamModal();return 1})()`); await sleep(500); const en = await S.ev(`${back('my-team-box')}.textContent`); chk(/Back/.test(en), `영어 — ${en}`);
} catch (e) { fail++; console.log('FAIL 예외 ' + (e.stack || e)); }
console.log(pass + '/' + (pass + fail)); await S.close(); process.exit(fail ? 1 : 0);
