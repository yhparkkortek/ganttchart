// ↩️ js/96 입력칸 되돌리기 — 헤드리스 크롬을 CDP 로 조종해 **진짜(isTrusted) 클릭·키**로 확인한다.
// 실행: node tests/field-undo.cdp.mjs   (크롬 경로는 CHROME 환경변수로 바꿀 수 있다)
// 가짜 0개 — 페이지 껍데기(tests/field-undo.html)와 진짜 js/96. 사람이 누르는 경로 그대로.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const prof = mkdtempSync(join(tmpdir(), 'fu-'));
const port = 9300 + Math.floor(Math.random() * 400);
const page = pathToFileURL(resolve('tests/field-undo.html')).href;
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--allow-file-access-from-files', '--window-size=900,600', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };

let ws, id = 0; const wait = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.result.value;
async function click(sel) {
  const r = await ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
  await sleep(60);
}
async function key(k, code, vk, mods = 0) {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk, modifiers: mods });
  await sleep(60);
}
const CTRL = 2, SHIFT = 8;
const ctrlZ = () => key('z', 'KeyZ', 90, CTRL), ctrlY = () => key('y', 'KeyY', 89, CTRL);

try {
  let list;
  for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.length) break; } catch (e) {} await sleep(200); }
  ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.navigate', { url: page }); await sleep(800);
  const S = () => ev('window._state()');
  const s0 = await S();

  // ① 텍스트칸: 모두 고르고 새 글자 → 다른 곳 클릭(change)
  await click('#fa'); await key('a', 'KeyA', 65, CTRL);
  await send('Input.insertText', { text: '새A' }); await click('#log');
  // ② 체크박스 ③ 선택상자(키보드 ↓) ④ 라디오
  await click('#fc');
  await click('#fs'); await key('ArrowDown', 'ArrowDown', 40); await key('Escape', 'Escape', 27); await click('#log');
  await click('#r2'); await click('#log');
  const s1 = await S();
  chk(s1.a === '새A' && s1.c === true && s1.s !== '하나' && s1.r2 === true && s1.st.undo === 4, '바꾼 값 기록 4건 — ' + JSON.stringify(s1));

  // ⑤ Ctrl+Z 네 번 → 처음 값
  for (let i = 0; i < 4; i++) await ctrlZ();
  const s2 = await S();
  chk(s2.a === s0.a && s2.c === s0.c && s2.s === s0.s && s2.r1 === true && s2.r2 === false, 'Ctrl+Z ×4 → 처음 값 — ' + JSON.stringify(s2));
  const lg = await ev('document.getElementById("log").textContent');
  chk(/되돌리기/.test(lg), '되돌릴 때 change 를 보낸다(페이지 저장 코드가 받음) — ' + lg);
  // Ctrl+Y ×2, Ctrl+Shift+Z ×2 → 다시 바뀐 값
  await ctrlY(); await ctrlY(); await key('Z', 'KeyZ', 90, CTRL | SHIFT); await key('Z', 'KeyZ', 90, CTRL | SHIFT);
  const s3 = await S();
  chk(s3.a === '새A' && s3.c === true && s3.s === s1.s && s3.r2 === true, 'Ctrl+Y·Ctrl+Shift+Z → 다시 실행 — ' + JSON.stringify(s3));

  // ⑥ 글자 치는 중엔 브라우저 기본(우리 기록 안 건드림)
  const before = (await S()).st.undo;
  await click('#fa'); await send('Input.insertText', { text: 'X' }); await ctrlZ();
  const s4 = await S();
  chk(s4.st.undo === before, '텍스트칸 커서 안에서 Ctrl+Z 는 기록을 안 쓴다 — undo ' + before + '→' + s4.st.undo);
  await click('#log');

  // ⑦ 간트 탭: 칸 기록 안 함 + 키 안 가로챔
  await ev(`document.getElementById('tab-summary').classList.remove('active');document.getElementById('tab-gantt').classList.add('active');window._fieldUndo.reset();1`);
  await click('#fg'); await key('a', 'KeyA', 65, CTRL); await send('Input.insertText', { text: '바뀜' }); await click('#log');
  const s5 = await S();
  chk(s5.st.undo === 0, '간트 탭 칸은 기록 안 함(js/04e 스냅샷 몫) — undo ' + s5.st.undo);
  // 우리 처리 뒤에 등록한 창 리스너로 "가로챘나(preventDefault)" 를 본다 — 안 가로채면 브라우저 기본/js/04e 몫
  await ev(`window.addEventListener('keydown', e => { window._kp = e.defaultPrevented; }); 1`);
  await ctrlZ();
  const s6 = await S();
  chk((await ev('window._kp')) === false && s6.st.undo === 0 && s6.st.redo === 0, '간트 탭에서 Ctrl+Z 를 가로채지 않음(js/04e 몫)');
  // ⑧ 다른 페이지 기록은 그 페이지가 보일 때만
  await ev(`document.getElementById('tab-gantt').classList.remove('active');document.getElementById('tab-summary').classList.add('active');1`);
  await click('#fc'); await click('#log');
  await ev(`document.getElementById('tab-summary').classList.remove('active');document.getElementById('tab-gantt').classList.add('active');1`);
  const c1 = await ev('fc.checked'); await ctrlZ();  // 간트 탭 — js/96 은 손 안 댐
  chk((await ev('fc.checked')) === c1, '숨은 페이지 칸은 안 되돌림');
} catch (e) { console.log('SETUP ' + (e.stack || e)); fail++; }
finally { try { ws && ws.close(); } catch (e) {} ch.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) {} }
console.log(pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
