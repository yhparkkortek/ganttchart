// 🖨📄 js/107 Document 인쇄 쪽 미리보기 — 미리보기가 센 쪽 수 = 크롬이 **진짜로 인쇄한** 쪽 수인가.
// 진짜 kortek_pm.html 을 헤드리스 크롬에 띄우고(저장소 'drive' = NAS 에 안 붙음, 저장 함수는 막음)
// 문서를 고른 뒤 ① 미리보기(window._docPrintPreview) 쪽 수 ② CDP Page.printToPDF(Ctrl+P 와 같은 인쇄 엔진·beforeprint 준비)
// 의 PDF 쪽 수를 배율·사진 맞춤·새 쪽 조합마다 맞대 본다. 가짜 0개 — 인쇄 준비(js/04f)·조절(js/107)은 진짜.
// 실행: node tests/doc-print-fit.cdp.mjs [프로젝트.json] [문서id]
//   프로젝트.json 을 주면 그 projectMeta·tabData 로(사진 미리보기는 백엔드 5000 이 필요 — BASE 는 CORS 가 허용된 8934 로),
//   안 주면 합성 프로젝트(긴 고객 사양 표)로 돈다. 서버: BASE 환경변수(기본 http://localhost:8934).
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.BASE || 'http://localhost:8934';
const DATA = process.argv[2] || '';
const FORM = process.argv[3] || 'model-spec';
const prof = mkdtempSync(join(tmpdir(), 'pf-'));
const port = 9300 + Math.floor(Math.random() * 400);
const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--window-size=1366,900', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const chk = (c, l) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + l); };
let ws, id = 0; const wait = new Map();
const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr, aw = true) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: aw }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
let pdfN = 0;
const pdfPages = async () => {
  // 앱이 도중에 다른 탭을 복원할 수 있다 — 인쇄는 '지금 보이는 탭'을 찍으므로 문서 탭으로 되돌린다
  if (await ev(`!document.getElementById('tab-document') || getComputedStyle(document.getElementById('tab-document')).display === 'none'`)) { await ev(`window.switchTab('document'); 1`); await sleep(800); }
  const r = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
  if (process.env.DUMP) writeFileSync(join(process.env.DUMP, 'print' + (++pdfN) + '.pdf'), Buffer.from(r.result.data, 'base64'));   // 진단: 실제 인쇄 PDF
  const b = Buffer.from(r.result.data, 'base64').toString('latin1');
  return (b.match(/\/Type\s*\/Page[^s]/g) || []).length;
};

const SYN = {
  projectMeta: { '고객사': 'ACME', '프로젝트명': 'TEST32', 'KTKPN': '123456', 'KTK모델명': 'KT32-TEST', '프로젝트담당자': '홍길동' },
  tabData: { documents: {}, summary: { purpose: '시험', milestones: {} },
    briefSpec: Array.from({ length: 90 }, (_, i) => ({ type: i % 10 === 0 ? 'Group ' + i : '', sub: 'Item ' + i, modelA: 'Value ' + i + ' — 긴 설명 '.repeat(1 + (i % 4)), note: '' })) }
};

try {
  let list;
  for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.length) break; } catch (e) {} await sleep(200); }
  ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  await send('Page.enable');
  await send('Page.navigate', { url: BASE + '/tests/' }); await sleep(500);
  await ev(`localStorage.setItem('gantt_storage_backend','drive'); localStorage.removeItem('gantt_doc_pf_on'); 1`);
  await send('Page.navigate', { url: BASE + '/kortek_pm.html?pfcdp=1' }); await sleep(1500); for (let i = 0; i < 60; i++) { if (await ev('typeof window.switchTab === "function" && typeof window._docPick === "function"')) break; await sleep(500); }
  const data = DATA ? JSON.parse(readFileSync(DATA, 'utf8')) : SYN;
  await ev(`(function(d){ window.collectTabData=function(){}; window._markNonGanttDirty=function(){}; window.saveToGoogleDrive=function(){};
    window.projectMeta=d.projectMeta; window.tabData=d.tabData; window.mcActiveUnit=${JSON.stringify(process.env.UNIT || '')} || window.mcActiveUnit || '';
    window.switchTab('document'); window._docPick(${JSON.stringify(FORM)}); return 1; })(${JSON.stringify({ projectMeta: data.projectMeta, tabData: data.tabData })})`);
  await sleep(DATA ? 12000 : 1500);   // 사진 미리보기(PDF·오피스 → 그림)를 기다린다
  await ev(`window._docRender(); 1`); await sleep(500);
  // 그림(도면 PDF 쪽 그림·라벨 핀 굽기)이 뒤늦게 다시 그려지면 높이가 바뀐다 — 그림이 다 오고 문서 높이가 3초 멈출 때까지
  { let last = -1, same = 0;
    for (let i = 0; i < 60 && same < 3; i++) {
      const h = await ev(`(function(){var b=document.getElementById('doc-page-body');var imgs=[...b.querySelectorAll('img')];
        var busy=imgs.some(function(im){return !im.complete;})||!!b.querySelector('[data-doc-pm-wait]')||/그리는 중/.test(b.textContent);
        return busy?-2:b.scrollHeight;})()`);
      if (h >= 0 && h === last) same++; else same = 0;
      last = h; await sleep(1000);
    } }

  const preview = async () => { await ev(`window._docPrintPreview(true); 1`); await sleep(600);
    return ev(`(function(){var b=document.querySelector('#doc-page-body .doc-pf-bar');var m=b&&b.textContent.match(/(\\d+)쪽/);
      return {pages:m?+m[1]:-1, marks:document.querySelectorAll('#doc-page-body .doc-pf-mark, #doc-page-body tr.doc-pf-start').length,
              over:document.querySelectorAll('#doc-page-body .doc-pf-over').length, btn:!!document.querySelector('#doc-page-body .doc-pf-open'),
              approx:/≈/.test(b?b.textContent:'')};})()`); };
  // 합친 칸이 한 쪽보다 큰 표가 있으면 미리보기가 스스로 '근사(≈)' 라고 밝힌다 — 그때만 두 쪽까지 허용
  const same = (p, real) => p.pages === real || (p.approx && Math.abs(p.pages - real) <= 2);
  const set = (k, v) => ev(`window._docPrintFitSet(${JSON.stringify(k)}, ${JSON.stringify(v)}); 1`);

  let p = await preview();
  if (process.env.DUMP) console.log(await ev(`(function(){var r=window._docPrintMeasure(window._docDataOf(${JSON.stringify(FORM)}).printFit&&window._docDataOf(${JSON.stringify(FORM)}).printFit.scale||100,true);
    return r.starts.map(function(s){var e=document.querySelector('#doc-page-body [data-pf-i="'+s.i+'"]');return s.label+' '+(e?e.textContent.trim().replace(/\s+/g,' ').slice(0,40):'?');}).join(' | ');})()`));
  // 진단: PFDEBUG=1 이면 미리보기가 잰 줄 위치(H·top·bot)와 그 줄 글 앞부분
  if (process.env.PFDEBUG) console.log(await ev(`(function(){window._docPrintFitDebug=1;var r=window._docPrintMeasure(${+(process.env.PFSCALE || 100)},${process.env.PFFIT === '0' ? 'false' : 'true'});window._docPrintFitDebug=0;
    return 'H='+Math.round(r.debug.H)+'\\n'+r.debug.items.map(function(x){var e=document.querySelector('#doc-page-body [data-pf-i="'+x.i+'"]');return x.i+' '+x.top+'-'+x.bot+(x.sec?' [sec]':'')+(x.atoms?' atoms '+x.atoms:'')+' '+(e?e.textContent.trim().replace(/\\s+/g,' ').slice(0,30):'');}).join('\\n');})()`));
  chk(p.btn, '문서 제목 줄에 🖨 쪽 보기 단추');
  let real = await pdfPages();
  chk(p.pages > 0 && same(p, real), `기본: 미리보기 ${p.pages}쪽 · 실제 인쇄 ${real}쪽 (표시 ${p.marks}곳, 넘치는 칸 ${p.over})`);
  const base = real;
  await set('scale', 80); p = await preview(); real = await pdfPages();
  chk(same(p, real) && real <= base, `배율 80%: 미리보기 ${p.pages}쪽 · 실제 ${real}쪽 (기본 ${base}쪽)`);
  await set('scale', 100);
  const firstSec = await ev(`(function(){var s=[...document.querySelectorAll('#doc-page-body .doc-sec')].filter(e=>!e.closest('.doc-noprint'))[2];return s?window._docPrintSecKey(s):'';})()`);
  await ev(`window._docPrintFitBreak(${JSON.stringify(firstSec)}); 1`); p = await preview(); real = await pdfPages();
  chk(same(p, real), `'${firstSec}' 새 쪽: 미리보기 ${p.pages}쪽 · 실제 ${real}쪽`);
  await ev(`window._docPrintFitBreak(${JSON.stringify(firstSec)}); 1`);
  // ✋ 쪽 꼬리표 끌기 — 진짜 마우스(CDP Input)로 첫 표 줄 쪽 시작 꼬리표를 몇 줄 위로 끌어 놓는다
  await preview();
  // 시작 로그인 창(js/64)이 화면을 덮어 마우스가 꼬리표 대신 그 창을 눌렀다(가짜 실패) — 끄는 동안만 숨긴다
  await ev(`(function(){var g=document.getElementById('app-user-gate');if(g)g.style.display='none';return 1;})()`);
  const pick = await ev(`(function(){var P=document.querySelector('#doc-page-body .doc-paper');
    var labs=[...P.querySelectorAll('.doc-pf-lab')];
    for (var L of labs){ var f=P.querySelector('[data-pf-i="'+L.getAttribute('data-pf-drag')+'"]'); if(!f||f.tagName!=='TR') continue;
      var fi=+f.getAttribute('data-pf-i');
      for (var k=3;k>=1;k--){ var t=P.querySelector('[data-pf-i="'+(fi-k)+'"]'); var pv=t&&P.querySelector('[data-pf-i="'+(fi-k-1)+'"]');
        // 한 화면 안에서 끌 수 있는 거리만(줄이 그림이라 큰 문서 — 라벨사양서)
        if(t&&t.tagName==='TR'&&pv&&pv.tagName==='TR'&&!pv.classList.contains('doc-pf-start')&&!t.classList.contains('doc-pf-start')
           && f.getBoundingClientRect().top-t.getBoundingClientRect().top<innerHeight*0.6) return {from:fi,to:fi-k}; } }
    return null;})()`);
  if (!pick) chk(false, '끌기 시험할 표 줄 쪽 시작이 없다');
  else {
    const mouse = async (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, buttons: type === 'mouseReleased' ? 0 : 1 });
    const rectOf = sel => ev(`(function(){var e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'center'});var r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
    const drag = async (fromSel, toSel) => {
      const a = await rectOf(fromSel); await sleep(150);
      // 꼬리표와 놓을 줄이 둘 다 보이게(아래 바에 가린 자리를 누르면 가짜 실패) — 두 점의 가운데를 화면 가운데로
      await ev(`(function(){var A=document.querySelector(${JSON.stringify(fromSel)}).getBoundingClientRect(),B=document.querySelector(${JSON.stringify(toSel)}).getBoundingClientRect();
        var mid=(A.top+B.top)/2-innerHeight/2;var sc=document.querySelector(${JSON.stringify(fromSel)});while(sc&&sc!==document.body){var cs=getComputedStyle(sc);if(/(auto|scroll)/.test(cs.overflowY)&&sc.scrollHeight>sc.clientHeight)break;sc=sc.parentElement;}
        (sc&&sc!==document.body?sc:document.scrollingElement).scrollTop+=mid;return 1;})()`); await sleep(200);
      const b = await ev(`(function(){var r=document.querySelector(${JSON.stringify(toSel)}).getBoundingClientRect();return {x:r.left+Math.min(40,r.width/2),y:r.top+r.height/2};})()`);
      const a2 = await ev(`(function(){var r=document.querySelector(${JSON.stringify(fromSel)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
      if (process.env.PFDEBUG) console.log('drag', JSON.stringify(a2), JSON.stringify(b), await ev(`(function(){var e=document.elementFromPoint(${a2.x},${a2.y});return e?(e.className+' / '+e.tagName+' '+(e.textContent||'').slice(0,20)):'none';})()`),
        '→', await ev(`(function(){var e=document.elementFromPoint(${b.x},${b.y});var u=e&&e.closest('[data-pf-i]');return (e?e.tagName+'.'+e.className:'none')+' unit='+(u?u.getAttribute('data-pf-i'):'-')+' innerH='+innerHeight;})()`));
      await mouse('mousePressed', a2.x, a2.y); await mouse('mouseMoved', a2.x, a2.y - 8); await mouse('mouseMoved', b.x, (a2.y + b.y) / 2); await mouse('mouseMoved', b.x, b.y); await mouse('mouseReleased', b.x, b.y);
      await sleep(900);
    };
    await drag(`#doc-page-body .doc-pf-lab[data-pf-drag="${pick.from}"]`, `#doc-page-body [data-pf-i="${pick.to}"]`);
    const rb = await ev(`JSON.stringify((window._docDataOf(${JSON.stringify(FORM)}).printFit||{}).rowBreaks||null)`);
    const at = await ev(`!!document.querySelector('#doc-page-body .doc-pf-lab.man[data-pf-drag="${pick.to}"]')`);
    p = await preview(); real = await pdfPages();
    chk(rb !== 'null' && at, `꼬리표를 ${pick.from - pick.to}줄 위로 끌기 → 그 줄에 직접 나눔 저장 ${rb}`);
    chk(same(p, real), `끌어 나눈 뒤: 미리보기 ${p.pages}쪽 · 실제 ${real}쪽`);
    await ev(`window._docPrintPreview(false); 1`); await sleep(400);
    const realOff = await pdfPages();
    chk(realOff === real, `미리보기를 끄고 인쇄해도 직접 나눔이 들어간다 (${realOff}쪽 = ${real}쪽)`);
    await preview();
    await drag(`#doc-page-body .doc-pf-lab[data-pf-drag="${pick.to}"]`, `#doc-page-body [data-pf-i="${pick.from}"]`);
    const rb2 = await ev(`JSON.stringify((window._docDataOf(${JSON.stringify(FORM)}).printFit||{}).rowBreaks||null)`);
    chk(rb2 === 'null', '직접 나눈 꼬리표를 원래 자리로 끌어 내리면 나눔이 지워진다 — ' + rb2);
  }
  // 🔄 가로 인쇄 — 두 번째 쪽 꼬리표의 '세로' 칩을 진짜 마우스로 눌러 그 구역을 가로로, 미리보기의 가로 쪽 수 = PDF 가로 종이 수
  {
    await preview();
    await ev(`(function(){var g=document.getElementById('app-user-gate');if(g)g.style.display='none';return 1;})()`);
    const chip = await ev(`(function(){var c=[...document.querySelectorAll('#doc-page-body .doc-pf-tagw .doc-pf-or')].find(function(b){return !b.disabled;});
      if(!c) return null; c.scrollIntoView({block:'center'}); var r=c.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
    if (!chip) chk(false, '가로·세로 칩이 없다');
    else {
      for (const t of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type: t, x: chip.x, y: chip.y, button: 'left', clickCount: 1 });
      await sleep(900);
      const land = await ev(`JSON.stringify((window._docDataOf(${JSON.stringify(FORM)}).printFit||{}).land||null)`);
      p = await preview();
      const pl = await ev(`(function(){var r=window._docPrintMeasure(${'window._docDataOf(' + JSON.stringify(FORM) + ').printFit&&window._docDataOf(' + JSON.stringify(FORM) + ').printFit.scale||100'},true);return (r.lands||[]).filter(function(x){return x;}).length;})()`);
      const r = await send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
      const b = Buffer.from(r.result.data, 'base64');
      if (process.env.DUMP) writeFileSync(join(process.env.DUMP, 'print-land.pdf'), b);
      const boxes = (b.toString('latin1').match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g) || []).map(m => m.match(/([\d.]+)\s+([\d.]+)\s*\]/).slice(1).map(Number));
      const realLand = boxes.filter(x => x[0] > x[1]).length;
      chk(land !== 'null', '세로 칩을 누르면 그 구역이 가로로 저장된다 ' + land);
      chk(same(p, boxes.length) && (p.approx || pl === realLand) && realLand > 0, `가로 구역: 미리보기 ${p.pages}쪽(가로 ${pl}) · 실제 ${boxes.length}쪽(가로 ${realLand})`);
      await ev(`(function(){var k=Object.keys((window._docDataOf(${JSON.stringify(FORM)}).printFit||{}).land||{})[0];if(k)window._docPrintFitLand(k);return 1;})()`);
    }
  }
  // ➕⊞ 사진 칸 쪽 추가(11-1)·9칸 맞춤 — 사진 칸이 있는 서식에서만
  if (await ev(`!!document.querySelector('#doc-page-body [data-doc-att^="att_pic_"]')`)) {
    const base = await ev(`document.querySelector('#doc-page-body [data-doc-att^="att_pic_"]').getAttribute('data-doc-att')`);
    await ev(`window._docPhotoPageAdd(${JSON.stringify(FORM)}, ${JSON.stringify(base)}); 1`); await sleep(500);
    const added = await ev(`(function(){var a=document.querySelector('#doc-page-body [data-doc-att="${base}__x1"]');var t=[...document.querySelectorAll('#doc-page-body .doc-sec')].map(function(s){return window._docPrintSecKey(s);}).filter(function(x){return /^\\d+-1\\./.test(x);});return !!a+'|'+t.join(',');})()`);
    chk(/^true\|\d+-1\./.test(added), '＋ 쪽 추가 → 바로 아래 같은 칸이 n-1 로 — ' + added);
    // 맞춤: 그림 하나를 넣은 것처럼 해 놓고 9칸 중 '가운데·가운데'를 고르면 한 쪽 높이 틀 안 가운데
    await ev(`(function(){var d=window._docDataOf(${JSON.stringify(FORM)});d.att=d.att||{};d.att['${base}__x1']=[{name:'x.png',orig:'x.png',type:'image/png',at:'2026-12-09T00:00:00Z',folder:'none'}];window._docRender();return 1;})()`); await sleep(400);
    await ev(`window._docPhotoAlignSet(${JSON.stringify(FORM)}, '${base}__x1', 0, 'mc'); 1`); await sleep(400);
    const al = await ev(`(function(){var f=document.querySelector('#doc-page-body [data-doc-att="${base}__x1"] .doc-pm-frame');if(!f)return 'none';var cs=getComputedStyle(f);return f.getAttribute('data-pm-align')+' '+cs.justifyContent+' '+cs.alignItems+' '+(cs.aspectRatio||'')+' btn='+!!document.querySelector('#doc-page-body [data-doc-att="${base}__x1"] .doc-pm-al.on');})()`);
    chk(/^mc center center .*btn=true/.test(al), '9칸 맞춤 가운데·가운데 → 틀 안 가운데 — ' + al);
    await ev(`(function(){var d=window._docDataOf(${JSON.stringify(FORM)});delete d.att['${base}__x1'];return 1;})()`);
    await ev(`window._docPhotoPageDel(${JSON.stringify(FORM)}, ${JSON.stringify(base)}, '1'); 1`); await sleep(400);
    const gone = await ev(`!document.querySelector('#doc-page-body [data-doc-att="${base}__x1"]') && !(window._docDataOf(${JSON.stringify(FORM)}).pmPages)`);
    chk(gone, '이 쪽 빼기 → 칸과 저장이 같이 빠진다');
  }
  await set('fitPhotos', false); p = await preview(); real = await pdfPages();
  chk(same(p, real), `사진 맞춤 끔: 미리보기 ${p.pages}쪽 · 실제 ${real}쪽 (넘치는 칸 ${p.over})`);
  await set('fitPhotos', true);
  const saved = await ev(`JSON.stringify(window._docDataOf(${JSON.stringify(FORM)}).printFit || null)`);
  chk(saved === 'null' || saved === '{}', '기본값으로 되돌리면 저장에서 빠진다 — ' + saved);
  const after = await ev(`!document.body.classList.contains('tab-printing-mode') && !document.getElementById('tab-print-area').innerHTML`);
  chk(after, '재고 난 뒤 인쇄 사본·인쇄 모드가 남지 않는다');
} catch (e) { fail++; console.log('FAIL 예외 ' + (e && e.stack || e)); }
finally { console.log(`\n${pass}/${pass + fail}`); try { ws && ws.close(); } catch (e) {} ch.kill(); process.exit(fail ? 1 : 0); }
