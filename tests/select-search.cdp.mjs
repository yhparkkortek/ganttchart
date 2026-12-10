// 🔍 js/19 선택상자 목록의 찾기 칸(2026-12-10 "질문 대상 선택에 검색") — 헤드리스 크롬 CDP 진짜 클릭·키.
// 실행: node tests/select-search.cdp.mjs   — 가짜 0개(껍데기 tests/select-search.html + 진짜 js/04a·js/19)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const prof = mkdtempSync(join(tmpdir(), 'ss-'));
const port = 9300 + Math.floor(Math.random() * 400);
const page = pathToFileURL(resolve('tests/select-search.html')).href;
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--allow-file-access-from-files', '--window-size=900,700', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
let ws, id = 0; const wait = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.result.value;
async function click(sel) {
  const r = await ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
  await sleep(120);
}
async function key(k, code, vk) { await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk }); await sleep(80); }
const vis = () => ev(`[...document.querySelectorAll('.sel-ico-pop [data-idx]')].filter(x=>x.style.display!=='none').map(x=>x.textContent.trim())`);
try {
  let list;
  for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.length) break; } catch (e) {} await sleep(200); }
  ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.navigate', { url: page }); await sleep(1500);
  chk(await ev(`!!document.getElementById('tg')._selFace`), '선택상자를 앱 목록이 맡는다(🌐 보기)');
  await click('#tg');
  chk(await ev(`!!document.querySelector('.sel-ico-pop .sel-ico-find')`), '보기가 많으면 목록 맨 위에 찾기 칸');
  chk(await ev(`document.activeElement && document.activeElement.classList.contains('sel-ico-find')`), '열면 찾기 칸에 바로 커서');
  chk((await vis()).length === 13, '처음엔 13개 전부');
  await send('Input.insertText', { text: 'obsid' }); await sleep(120);
  let v = await vis(); chk(v.length === 1 && /OBSIDIAN/.test(v[0]), '"obsid" → OBSIDIAN 하나 — ' + v.join(' / '));
  await ev(`(()=>{const f=document.querySelector('.sel-ico-find');f.value='';f.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
  await send('Input.insertText', { text: '김효순' }); await sleep(120);
  v = await vis(); chk(v.length === 1 && /ICONIC/.test(v[0]), '보기 글에 없는 말(멤버)도 data-search 로 — ' + v.join(' / '));
  await ev(`(()=>{const f=document.querySelector('.sel-ico-find');f.value='';f.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
  await send('Input.insertText', { text: 'zitro, 43' }); await sleep(120);
  v = await vis(); chk(v.length === 1 && /ICONIC/.test(v[0]), '쉼표 = 여러 낱말(AND) — ' + v.join(' / '));
  await ev(`(()=>{const f=document.querySelector('.sel-ico-find');f.value='';f.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);
  await send('Input.insertText', { text: 'lnw' }); await sleep(120);
  await key('ArrowDown', 'ArrowDown', 40); await key('ArrowDown', 'ArrowDown', 40); await key('Enter', 'Enter', 13); await sleep(150);
  const picked = await ev(`window._picked`);
  chk(picked === 'id1', '↓↓ Enter → 두 번째로 걸린 것(OBSIDIAN)을 고르고 change — ' + picked);
  chk(await ev(`document.querySelector('.sel-ico-pop').style.display === 'none'`), '고르면 목록이 닫힌다');
  await click('#tg');
  chk((await vis()).length === 13 && await ev(`document.querySelector('.sel-ico-find').value === ''`), '다시 열면 찾기 칸이 비고 전부 보인다');
  await send('Input.insertText', { text: 'zzzz' }); await sleep(120);
  chk(await ev(`(document.querySelector('.sel-ico-none')||{}).style && document.querySelector('.sel-ico-none').style.display !== 'none'`), '맞는 게 없으면 "맞는 항목이 없습니다"');
} catch (e) { fail++; console.log('FAIL 예외 ' + (e && e.stack || e)); }
finally { try { ws && ws.close(); } catch (e) {} ch.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) {} console.log(`\n${pass}/${pass + fail} 통과`); process.exit(fail ? 1 : 0); }
