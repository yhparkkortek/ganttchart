// 🚚 샘플 출하 일정·"수신 메일을 근거로 찾아줘" — 진짜 kortek_pm.html·sendGanttQaMessage 입구 (2026-12-23 신고 장영익)
// 실행: node tests/qa-ship-mail-basis.cdp.mjs
//   가짜는 경계뿐: 색인(_msLoadProjectIndex)·NAS 파일 읽기(nasAppFile.get, 합성 프로젝트)·AI 호출. 백엔드·외부 주소는 막는다.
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
    window._currentLang='ko'; window._issueLog=()=>null; window.dailyLoadRoster=async()=>{};
    const DAY=864e5, T0=new Date().setHours(0,0,0,0), iso=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
    const ci={no:0,dev:1,wbs:1,t1:6,content:2,start:3,plan:4,status:5};
    const row=(lv,name,a,b,mail)=>({data:['',name,mail?'[출처] '+iso(a)+' '+name+'\\n[핵심내용] '+mail+'\\n[To do] 확인':'',iso(a),iso(b),'진행',lv?name:''],_level:lv,_origDev:lv?'':name,_origT1:lv?name:'',_calcStartTs:a,_calcPlanTs:b,_explicitPlanTs:b,...(mail?{_mailRaw:{subject:name,date:iso(a)+' 10:00',sender:'홍길동 <a@kortek.co.kr>',body2000:mail}}:{})});
    const head={data:['No','업무','상세내용','시작','완료','상태']};
    const doc=rows=>({globalData:[head,...rows],colIdx:ci,projectMeta:{},tabData:{}});
    const F={
      'LNW_SSBT(FHD,QHD,UHD)_27.0.json':doc([row(0,'PROTO A',T0+90*DAY,T0+150*DAY),row(1,'샘플 준비 일정',T0-9*DAY,T0-9*DAY,'전시 샘플 준비를 위한 자료 요청')]),
      '27 UHD Content Developers_27.0.json':doc([row(0,'PROTO A',T0+80*DAY,T0+140*DAY),row(1,'UHD 샘플 발송 계획',T0-3*DAY,T0-3*DAY,'고객 샘플 2대는 1월 15일 출하 예정임'),row(1,'샘플 사진 전달',T0-2*DAY,T0-2*DAY,'샘플 사진을 보냄')]),
      'AMUSNET_FLAT_55.0.json':doc([row(0,'ES(E3)',T0+300*DAY,T0+380*DAY),row(1,'E3 BOM 정리',T0-90*DAY,T0-90*DAY),
        ...[1,2,3,4,5,6].map(i=>row(1,'생산지 및 원산지증명서 확인 '+i,T0-i*DAY,T0-i*DAY,'원산지 서류 요청')),
        row(1,'E3 생산 투입 협의',T0-20*DAY,T0-20*DAY,'55FLAT E3 생산은 1월 20일 투입 예정임')]) };
    const IDX=Object.keys(F).map((f,i)=>({drive_file_id:'P'+i,file_name:f,customer:f.split(/[_ ]/)[0],assignee:'가나다',model:''}));
    window._msLoadProjectIndex=async()=>IDX; window._projectIndexCache={data:IDX,at:Date.now()};
    window.nasAppFile=Object.assign({},window.nasAppFile,{get:async(rel)=>F[String(rel).split('/').pop()]?JSON.parse(JSON.stringify(F[String(rel).split('/').pop()])):null,put:async()=>({ok:true}),list:async()=>[]});
    window.__ai=0; window.getActiveAiKey=()=>'fake-key';
    window.callAiBackend=async()=>{ window.__ai++; return { ok:true, text:'(가짜 AI 답)' }; };
    window._extractGanttQaAiText=r=>(r&&r.text)||'';
    return 1; })()`);
  await ev(`(window.openGanttQaModal(), 1)`); await sleep(400);
  const ask = async q => {
    const n0 = await ev(`(window._ganttQaHistory||[]).length`), a0 = await ev('window.__ai');
    await ev(`(()=>{ document.getElementById('gantt-qa-input').value=${JSON.stringify(q)}; window.sendGanttQaMessage(); return 1; })()`);
    for (let i = 0; i < 70; i++) { await sleep(150); if (await ev(`!window._ganttQaSending && (window._ganttQaHistory||[]).length >= ${n0 + 2} && !(window._ganttQaHistory.slice(-1)[0]||{}).pending`)) break; }
    const r = JSON.parse(await ev(`JSON.stringify({ ai: window.__ai-${a0}, t: (window._ganttQaHistory||[]).slice(${n0}).filter(m=>m.role!=='user').map(m=>String(m.text||'')).join('\\n') })`));
    console.log('\n🙋 ' + q + '  (AI ' + r.ai + ')\n' + r.t.slice(0, 1100) + '\n'); return r;
  };
  let r = await ask('27인치 UHD 샘플 출하 일정은 언제야?');
  chk(r.ai === 0 && /1월 15일 출하/.test(r.t), '둘째 프로젝트의 출하 날짜가 적힌 메일이 나온다');
  chk(r.t.indexOf('1월 15일') >= 0 && r.t.indexOf('1월 15일') < r.t.indexOf('PROTO A'), '메일이 간트 계획보다 먼저');
  chk(!/샘플 사진|전시 샘플 준비/.test(r.t), '날짜·출하 말이 없는 메일은 뺀다');
  r = await ask('27인치 UHD 샘플 일정은 언제야?');
  chk(/PROTO A/.test(r.t) && !/🚚/.test(r.t), '출하를 안 물으면 예전처럼 간트 단계');
  r = await ask('AMUSNET 55FLAT E3 생산 일정은?');
  chk(/ES\(E3\)/.test(r.t) && /E3 생산 투입/.test(r.t) && !/생산지/.test(r.t), "'생산지' 서류 메일은 빠지고 E3 생산 메일만");
  r = await ask('수신 메일을 근거로 찾아줘');
  chk(r.ai === 0 && /1월 20일 투입/.test(r.t) && /AMUSNET_FLAT/.test(r.t) && !/생산지/.test(r.t), '앞 질문을 그 프로젝트 메일에서 다시 찾는다');
  const np = await ev(`['오늘 수신 메일 보여줘','메일 요약해줘','메일을 근거로 초안 써줘','받은 메일 목록'].filter(q=>{const x=window._qaFollowupResolve(q);return x&&/관련 메일 보여줘$/.test(x.q||'')}).join(' | ')`);
  chk(np === '', '다른 메일 질문은 안 가로챈다 — ' + np);
} catch (e) { fail++; console.log('FAIL 예외 ' + (e && e.stack || e)); }
finally { try { ws && ws.close(); } catch (e) {} ch.kill(); await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) {} console.log(`\n${pass}/${pass + fail} 통과`); process.exit(fail ? 1 : 0); }
