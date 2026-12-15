// 📂 AI 문답에서 프로젝트 열기(js/126) — 진짜 kortek_pm.html·sendGanttQaMessage 입구 (2026-12-16)
// 실행: node tests/qa-open-project.cdp.mjs [--probe]
//   가짜는 경계뿐: 색인(_msLoadProjectIndex, 합성)·프로젝트 파일 열기(executeLoadFile)·AI 호출. 백엔드·외부 주소는 막는다.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const prof = mkdtempSync(join(tmpdir(), 'qo-'));
const port = 9300 + Math.floor(Math.random() * 400);
const page = pathToFileURL(resolve('kortek_pm.html')).href + '?qaopen=1';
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
    window._currentLang='ko'; window._issueLog=()=>null;
    const IDX=[['ST','LNW_STELLAR32_32.0.json','STELLAR32','가나다'],['OB27','LNW_OBSIDIAN_27.0.json','OBSIDIAN','라마바'],['OB55','LnW_Obsidian_55.0.json','OBSIDIAN','가나다'],['S43','LNW_SHUFFLER_04.3.json','SHUFFLER','사아자'],
      ['X1','AAA_10.0.json','',''],['X2','BBB_11.0.json','',''],['X3','CCC_12.0.json','','']].map(a=>({drive_file_id:a[0],file_name:a[1],model:a[2],customer:'LNW',assignee:a[3],inch:''}));
    IDX.push({drive_file_id:'OLD',file_name:'OLDDONE_15.0.json',completed:true});
    window._msLoadProjectIndex=async()=>IDX;
    window.__open=[]; window.currentDriveFileId='ST';
    window.executeLoadFile=async(id)=>{ window.__open.push(id); if(id!=='S43') window.currentDriveFileId=id; };
    window.__ai=0; window.getActiveAiKey=()=>'fake-key';
    window.callAiBackend=async()=>{ window.__ai++; return { ok:true, text:'(가짜 AI 답)' }; };
    window._extractGanttQaAiText=r=>(r&&r.text)||'';
    return 1; })()`);
  await ev(`(window.openGanttQaModal(), 1)`); await sleep(500);
  const ask = async (q, remote) => {
    const n0 = await ev(`(window._ganttQaHistory||[]).length`), a0 = await ev('window.__ai');
    await ev(`(()=>{ window.__open=[]; window._tgqaRemote=${!!remote}; document.getElementById('gantt-qa-input').value=${JSON.stringify(q)}; window.sendGanttQaMessage(); return 1; })()`);
    for (let i = 0; i < 80; i++) { await sleep(150); if (await ev(`!window._ganttQaSending && (window._ganttQaHistory||[]).length >= ${n0 + 2} && !(window._ganttQaHistory.slice(-1)[0]||{}).pending`)) break; }
    const r = JSON.parse(await ev(`JSON.stringify({ open: window.__open.join(','), ai: window.__ai-${a0}, cur: window.currentDriveFileId, cls: (window._qaLastRoute||{}).cls, t: String(([...(window._ganttQaHistory||[])].reverse().find(m=>m.role==='ai')||{}).text||'') })`));
    return r;
  };
  if (process.argv.includes('--probe')) {
    for (const q of ['업무 요약해줘', '앱에 기록된 업무 요약해줘', '그룹웨어 메일 요약해줘', '그룹웨어 게시판 요약해줘', '그룹웨어 내용 요약해줘', '오늘 일일보고 정리해줘', '일일보고 정리해줘', 'G120 업무 내용 알려줘', '#G1 업무 내용 알려줘']) {
      const r = await ask(q); console.log(q, '→', r.cls, 'AI', r.ai, '|', r.t.slice(0, 160).replace(/\n/g, ' '));
    }
  } else {
  let r = await ask('다른 프로젝트 열어줘');
  chk(!r.open && r.ai === 0 && /P1 \| LNW_OBSIDIAN_27/.test(r.t) && !/OLDDONE|STELLAR32/.test(r.t), '이름 없이 → 번호 목록(열린 것·완료 빼고), AI 0회');
  r = await ask('피 1번 열어 줘');
  chk(r.open === 'OB27' && r.ai === 0 && /열었습니다/.test(r.t), '"피 1번 열어 줘" → 목록 1번을 연다 — ' + r.open);
  r = await ask('OBSIDIAN 27 열어줘');
  chk(!r.open && /지금 열려 있는/.test(r.t), '이미 열린 프로젝트면 알려만 준다');
  r = await ask('옵시디언 열어줘');
  chk(!r.open && /여럿/.test(r.t) && /Obsidian_55/.test(r.t) && /OBSIDIAN_27/.test(r.t), '여럿이면 되묻는다');
  r = await ask('P2 프로젝트 열어줘');
  chk(r.open === 'OB55', '되물은 목록의 P2 — ' + r.open);
  r = await ask('스텔라 프로젝트 열어줘');
  chk(r.open === 'ST' && r.ai === 0, '한글 이름 — ' + r.open);
  r = await ask('LNW_SHUFFLER_04.3 열어줘');
  chk(r.open === 'S43' && /열지 못했습니다/.test(r.t), '안 열렸으면 안 열렸다고');
  r = await ask('OBSIDIAN 55 열어줘', true);
  chk(!r.open && /PC 앱에서만/.test(r.t), '폰 질문으로는 열지 않는다');
  await ask('GABJO-7 열어줘'); chk(!(await ev('window.__open.length')) && (await ev('window.__ai'))>0, 'JIRA 번호처럼 프로젝트가 아닌 이름은 원래 길로(AI)');
  const np = await ev(`['STELLAR 도면 열어줘','BOM 열어줘','3D 열어줘','#G12 간트에서 열어줘','상황판 열어줘','RD3-2610-039 열어줘','OBSIDIAN 27 이슈 카드 열어줘','프로젝트 현황 열어줘','OBSIDIAN 27 언제 시작해'].filter(q=>window._qaOpenProjectParse(q)).join(' / ')`);
  chk(np === '', '다른 것을 여는 말은 안 가로챈다 — ' + np);
  }
} catch (e) { fail++; console.log('FAIL 예외 ' + (e && e.stack || e)); }
finally { try { ws && ws.close(); } catch (e) {} ch.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) {} console.log(`\n${pass}/${pass + fail} 통과`); process.exit(fail ? 1 : 0); }
