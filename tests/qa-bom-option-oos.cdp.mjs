// 🐛 AI 문답 — BOM 옵션을 기다리는 중에 "단일 레벨, 기준환율: 1360" 이라고 답하면
//    '환율' 범위 밖 즉답("환율·시세는 이 앱이 다루지 않습니다")에 막히지 않고 BOM 조회로 가야 한다.
//    (2026-12-14 신고 ev_1a272f550ac_955f — 세 번 되풀이해도 BOM 이 안 돌았다)
// 실행: node tests/qa-bom-option-oos.cdp.mjs   — 진짜 kortek_pm.html·sendGanttQaMessage
//   가짜는 경계뿐: AI 호출(callAiBackend·getActiveAiKey) · 127.0.0.1:5000 fetch(요청 주소만 모으고 실패 응답)
//   · 신호 기록(_issueLog) · 외부 주소는 Network.setBlockedURLs 로 막는다
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const prof = mkdtempSync(join(tmpdir(), 'qb-'));
const port = 9300 + Math.floor(Math.random() * 400);
const page = pathToFileURL(resolve('kortek_pm.html')).href + '?qabomoos=1';
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--allow-file-access-from-files', '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
let ws, id = 0; const wait = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : undefined; };
async function waitIdle(n0) {
  for (let i = 0; i < 80; i++) { await sleep(150); if (await ev(`!window._ganttQaSending && (window._ganttQaHistory||[]).length > ${n0}`)) return true; }
  return false;
}
const ask = async q => {
  const n0 = await ev(`(window._ganttQaHistory||[]).length`);
  await ev(`(()=>{ document.getElementById('gantt-qa-input').value=${JSON.stringify(q)}; window.sendGanttQaMessage(); return 1; })()`);
  await waitIdle(n0); await sleep(600);
};
const lastAi = () => ev(`(()=>{ const a=[...(window._ganttQaHistory||[])].reverse().find(m=>m.role==='ai'); return a ? String(a.text||'') : ''; })()`);
try {
  let list;
  for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.length) break; } catch (e) {} await sleep(200); }
  ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*googleapis.com*', '*script.google.com*', '*tavily*', '*telegram*'] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('gantt_issue_collect_off','1');localStorage.setItem('gantt_qa_route_v1','');}catch(e){}` });
  await send('Page.navigate', { url: page });
  for (let i = 0; i < 60; i++) { await sleep(250); if (await ev(`typeof window.sendGanttQaMessage==='function' && typeof window._qaOutOfScopeAnswer==='function'`)) break; }
  await sleep(1500);
  await ev(`(()=>{
    document.querySelectorAll('[id$="-overlay"],[id$="-modal"]').forEach(x=>{ if(x.style && x.id!=='gantt-qa-modal') x.style.display='none'; });
    const g=document.getElementById('app-user-gate'); if(g) g.style.display='none';
    window._currentLang='ko';
    window.__ev=[]; window._issueLog=function(e){ window.__ev.push(e && e.kind); return null; };
    window.__ai=0; window.getActiveAiKey=function(){ return 'fake-key'; };
    window.callAiBackend=async function(){ window.__ai++; return { ok:true, text:'(가짜 AI 답)' }; };
    window._extractGanttQaAiText=function(r){ return (r && r.text) || ''; };
    window.__urls=[]; const of=window.fetch;
    window.fetch=function(u,o){ const s=String(u&&u.url||u); if(/127\\.0\\.0\\.1:5000|localhost:5000/.test(s)){ window.__urls.push(s.replace(/^https?:\\/\\/[^/]+/,'')); return Promise.resolve(new Response(JSON.stringify({ok:false,error:'test-boundary'}),{status:200,headers:{'Content-Type':'application/json'}})); } return of.apply(this,arguments); };
    return 1; })()`);
  await ev(`(window.openGanttQaModal(), 1)`); await sleep(500);

  // 0) 대조 — BOM 대기 없이 "환율 알려줘" 는 여전히 범위 밖 즉답
  await ask('환율 알려줘');
  chk(/환율·시세는 이 앱이 다루지 않습니다/.test(await lastAi()), '대기 없을 때 "환율 알려줘" 는 그대로 범위 밖 즉답');

  // 1) BOM 조회 → 옵션 대기
  await ask('123456 BOM 조회해줘');
  const st = await ev(`window._ganttQaBomDraft ? window._ganttQaBomDraft.stage : null`);
  chk(st === 'options', 'BOM 조회 요청 뒤 옵션을 기다린다 — stage=' + st);

  // 2) 옵션 답 (환율 숫자 포함) — 범위 밖 즉답에 막히면 안 된다
  const u0 = await ev(`window.__urls.length`);
  await ask('단일 레벨, 기준환율: 1360');
  const a2 = await lastAi();
  chk(!/환율·시세는 이 앱이 다루지 않습니다/.test(a2), '옵션 답이 환율 즉답에 막히지 않음');
  chk(await ev(`window._ganttQaBomDraft === null`), 'BOM 옵션 대기가 풀림(옵션 받아들임)');
  const urls = await ev(`window.__urls.slice(${u0})`);
  chk(urls.some(u => /\/sap-bom/i.test(u)), 'SAP BOM 조회 요청이 나감 — ' + JSON.stringify(urls));
} catch (e) { fail++; console.log('FAIL 예외 ' + (e && e.stack || e)); }
finally { try { ws && ws.close(); } catch (e) {} ch.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) {} console.log(`\n${pass}/${pass + fail} 통과`); process.exit(fail ? 1 : 0); }
