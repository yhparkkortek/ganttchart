// 🧭 AI 문답 — 분류 드롭다운을 '💡 추론' 에 고정한 채 묻고, 답 아래 칩으로 '📊 프로젝트' 를 다시 고르면
//    ① 드롭다운이 '자동' 으로 돌아오고 ② 그 재전송은 '같은 질문 다시'(reask) 로 안 세며 ③ 다음 질문은 추론으로 고정되지 않는다.
//    (2026-12-14 자동 신호: 12-11 세 번 연속 추론 고정 → "프로젝트 데이터가 필요한 질문입니다" → 칩으로 다시)
// 실행: node tests/qa-reroute-unforce.cdp.mjs   — 진짜 kortek_pm.html·sendGanttQaMessage·칩 클릭(CDP 진짜 마우스)
//   가짜는 경계뿐: AI 호출(callAiBackend·getActiveAiKey·_extractGanttQaAiText) · 신호 기록(_issueLog — 무엇이 남았나만 모음)
//   · 백엔드/NAS/외부 주소는 Network.setBlockedURLs 로 막는다(이 시험이 팀 데이터에 아무것도 쓰지 않게)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const prof = mkdtempSync(join(tmpdir(), 'qr-'));
const port = 9300 + Math.floor(Math.random() * 400);
const page = pathToFileURL(resolve('kortek_pm.html')).href + '?qareroute=1';
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--allow-file-access-from-files', '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
let ws, id = 0; const wait = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : undefined; };
async function clickSel(js) {
  const r = await ev(`(()=>{const el=(${js}); if(!el) return null; el.scrollIntoView({block:'center'}); const b=el.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2]})()`);
  if (!r) return false;
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
  return true;
}
async function waitIdle(n0) {
  for (let i = 0; i < 80; i++) { await sleep(150); if (await ev(`!window._ganttQaSending && (window._ganttQaHistory||[]).length > ${n0}`)) return true; }
  return false;
}
try {
  let list;
  for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.length) break; } catch (e) {} await sleep(200); }
  ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*127.0.0.1:5000*', '*localhost:5000*', '*googleapis.com*', '*script.google.com*', '*tavily*', '*telegram*'] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('gantt_issue_collect_off','1');localStorage.setItem('gantt_qa_route_v1','');}catch(e){}` });
  await send('Page.navigate', { url: page });
  for (let i = 0; i < 60; i++) { await sleep(250); if (await ev(`typeof window.sendGanttQaMessage==='function' && !!window.sendGanttQaMessage._chainWrapped && typeof window._qaRerouteAt==='function' && typeof window._ganttQaCheckReaskPattern==='function'`)) break; }
  await sleep(1500);   // js/30 의 재질문 감싸기(500ms 간격 재시도)가 붙을 때까지
  // ── 경계 가짜 ──
  await ev(`(()=>{
    document.querySelectorAll('[id$="-overlay"],[id$="-modal"]').forEach(x=>{ if(x.style && x.id!=='gantt-qa-modal') x.style.display='none'; });
    const g=document.getElementById('app-user-gate'); if(g) g.style.display='none';
    window._currentLang='ko';
    window.__ev=[]; window._issueLog=function(e){ window.__ev.push(e && e.kind); return null; };
    window.__ai=0; window.getActiveAiKey=function(){ return 'fake-key'; };
    window.callAiBackend=async function(){ window.__ai++; return { ok:true, text:'(가짜 AI 답) 실제로는 프로젝트 데이터나 SAP 조회가 필요한 질문입니다.' }; };
    window._extractGanttQaAiText=function(r){ return (r && r.text) || ''; };
    return 1; })()`);
  await ev(`(window.openGanttQaModal(), 1)`); await sleep(500);
  await ev(`(window._qaSetForce('general'), 1)`);
  chk(await ev(`window._qaForceClass==='general' && document.getElementById('gantt-qa-route-select').value==='general'`), '분류 드롭다운을 💡 추론 으로 고정');

  // ① 추론 고정 상태로 질문 — 진짜 입구
  let n0 = await ev(`(window._ganttQaHistory||[]).length`);
  await ev(`(()=>{ document.getElementById('gantt-qa-input').value='연관 JIRA 이슈 찾아줘'; window.sendGanttQaMessage(); return 1; })()`);
  chk(await waitIdle(n0), '첫 질문 답변 받음');
  const r1 = await ev(`(()=>{ const H=window._ganttQaHistory; const a=[...H].reverse().find(m=>m.role==='ai'); return a && a.route ? a.route.cls+'|'+a.route.forced : 'none'; })()`);
  chk(r1 === 'general|true', '첫 답은 추론(고정) 으로 답함 — ' + r1);

  // ② 답 아래 '📊 프로젝트' 칩을 진짜 마우스로 누름
  n0 = await ev(`(window._ganttQaHistory||[]).length`);
  const evBefore = await ev(`window.__ev.length`);
  const clicked = await clickSel(`[...document.querySelectorAll('button[onclick*="_qaRerouteAt"]')].filter(b=>/'project'/.test(b.getAttribute('onclick'))).pop()`);
  chk(clicked, '답 아래 📊 프로젝트 칩을 찾아 누름');
  await sleep(300);
  chk(await ev(`window._qaForceClass===''`), '칩으로 다른 분류를 고르면 드롭다운 고정이 풀린다(자동)');
  chk(await ev(`document.getElementById('gantt-qa-route-select').value===''`), '드롭다운 화면도 "자동"');
  await waitIdle(n0);
  const kinds = await ev(`window.__ev.slice(${evBefore})`);
  chk(kinds.indexOf('reroute') >= 0, '분류 바꿈(reroute) 신호는 남는다 — ' + JSON.stringify(kinds));
  chk(kinds.indexOf('reask') < 0, '칩 재전송은 "같은 질문 다시"(reask) 로 세지 않는다');
  const r2 = await ev(`(()=>{ const H=window._ganttQaHistory; const u=[...H].reverse().find(m=>m.role==='user'); return u && u.route ? u.route.cls+'|'+u.route.forced : (window._qaLastRoute? window._qaLastRoute.cls+'|'+window._qaLastRoute.forced : 'none'); })()`);
  chk(/^project\|true$/.test(r2), '다시 받은 답은 프로젝트로(그 턴만 지정) — ' + r2);

  // ③ 다음 질문은 추론 고정이 아니다
  n0 = await ev(`(window._ganttQaHistory||[]).length`);
  await ev(`(()=>{ document.getElementById('gantt-qa-input').value='A043FAN01.0 IIS 찾아줘'; window.sendGanttQaMessage(); return 1; })()`);
  await waitIdle(n0);
  const r3 = await ev(`window._qaLastRoute ? window._qaLastRoute.cls+'|'+window._qaLastRoute.forced : 'none'`);
  chk(!/\|true$/.test(r3) && !/^general\|/.test(r3), '다음 질문은 고정 없이 자동 판단 — ' + r3);

  // ④ 사람이 정말 같은 질문을 되풀이하면 여전히 reask 로 센다(칩 표시는 15초 뒤 사라짐)
  //    (③ 답은 프로젝트를 안 연 빈 앱이라 오류 답일 수 있다 — 재질문 감지는 정상 답만 본다. 그래서 추론 질문 두 번으로 본다)
  n0 = await ev(`(window._ganttQaHistory||[]).length`);
  await ev(`(()=>{ document.getElementById('gantt-qa-input').value='#추론 IIS 가 뭐야'; window.sendGanttQaMessage(); return 1; })()`);
  await waitIdle(n0);
  await ev(`(window._qaRerouteMark={q:'',at:0}, 1)`);
  const e4 = await ev(`window.__ev.length`);
  n0 = await ev(`(window._ganttQaHistory||[]).length`);
  await ev(`(()=>{ document.getElementById('gantt-qa-input').value='#추론 IIS 가 뭐야'; window.sendGanttQaMessage(); return 1; })()`);
  await waitIdle(n0);
  const k4 = await ev(`window.__ev.slice(${e4})`);
  chk(k4.indexOf('reask') >= 0, '사람이 같은 질문을 다시 치면 reask 는 그대로 남는다 — ' + JSON.stringify(k4));
} catch (e) { fail++; console.log('FAIL 예외 ' + (e && e.stack || e)); }
finally { try { ws && ws.close(); } catch (e) {} ch.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) {} console.log(`\n${pass}/${pass + fail} 통과`); process.exit(fail ? 1 : 0); }
