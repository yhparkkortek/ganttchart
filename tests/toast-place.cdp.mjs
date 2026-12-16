// 🍞 안내 글(토스트)이 단추를 가리지 않는지 — 화면 16개 + 창 9개를 1366·1920 두 크기로 열어 재고 캡처한다(가상 자료, 촬영기 tools/video/studio.mjs — 바깥으로 안 나간다).
//    실행: node tests/toast-place.cdp.mjs <캡처 폴더 절대 경로>   (약 7분)
import { openStudio, sleep } from '../tools/video/studio.mjs';
import fs from 'node:fs';
const out = process.argv[2];
const S = await openStudio({ workDir: out });
const TABS = ['gantt','summary','briefspec','mctable','bom','elecparts','document','jira','calendar','weekly','projstatus','psummary','daily','alarm','projectlist','address'];
const MODALS = [['qa','openGanttQaModal()'],['inbox','openTaskInbox()'],['settings','openSapLoginSettings()'],['mail','showMailAnalyzer()'],['plist','loadFromGoogleDrive()'],['bomplace','switchTab("bom");bomPlacementToggle()'],['cart','_mcOpen()'],['cards','wbOpen()'],['wizard','_npwOpen()']];
await S.load(); await S.openDemo(); await sleep(3000);
const MEAS=`window.__meas=()=>{const b=[...document.querySelectorAll('button,a,select,input,textarea,[role=button],[onclick]')].filter(e=>e.offsetWidth&&!['TR','TD','TH','TABLE','BODY'].includes(e.tagName)&&!(['DIV','SPAN'].includes(e.tagName)&&e.offsetHeight>60)).map(e=>[e,e.getBoundingClientRect()]);const c=new Set();
 const rs=_toastStack.map(t=>{const r=t.getBoundingClientRect();b.forEach(([e,q])=>{const l=Math.max(q.left,r.left),R=Math.min(q.right,r.right),T=Math.max(q.top,r.top),B=Math.min(q.bottom,r.bottom);if(R-l>1&&B-T>1){const h=document.elementFromPoint((l+R)/2,(T+B)/2);if(h&&(h===e||e.contains(h)))c.add((e.textContent||e.title||e.id||e.tagName).trim().slice(0,14)+'<'+e.tagName+'.'+(e.className||'')+'>')}});return [r.left,r.top,r.right,r.bottom].map(Math.round)});return {rs,c:[...c]}}`; await S.ev(MEAS);
const res = [];
for (const [w, h] of [[1366, 768], [1920, 1080]]) {
  await S.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(1200);
  for (const [name, js] of [...TABS.map(t => [t, t==='projstatus'?'openProjectStatus()':`switchTab('${t}')`]), ...MODALS.map(m => ['창-' + m[0], m[1]])]) {
    let err = ''; if(/창-(inbox|mail|plist|settings|wizard)/.test(name)){await S.load();await S.openDemo();await sleep(1500);await S.ev(MEAS)} try { await S.ev(`(()=>{document.querySelectorAll('#app-user-gate').forEach(e=>e.style.display='none');${js};return 1})()`); } catch (e) { err = e.message.split('\n')[0]; }
    await sleep(1800);
    const ms = await S.ev(`(()=>{_toastStack.slice().forEach(t=>t.remove());_toastStack.length=0;document.body.offsetHeight;const a=performance.now();showToast('저장했습니다 — 첫 번째 안내','success',6000);const m=performance.now()-a;showToast('두 번째 안내 글입니다. 조금 더 긴 글이 들어가면 이렇게 보입니다','warning',6000);return Math.round(m)})()`);
    await sleep(900); const m = await S.ev('__meas()');
    const ok = m.rs.every((a, i) => m.rs.every((b, j) => i >= j || a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1])) && m.rs.every(a => a[0] >= 0 && a[1] >= 0 && a[2] <= w && a[3] <= h);
    const n = `${w}-${name}`; console.log(n, ms + 'ms', JSON.stringify(m.rs), ok ? '' : '!!겹침/밖', m.c.length ? '가림 ' + m.c.join(' | ') : 'ok', err);
    fs.writeFileSync(`${out}/${n.replace('창-','m-')}.png`, Buffer.from((await S.cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    if (name.startsWith('창-')) await S.ev(`(()=>{document.querySelectorAll('[id$=-modal],[id$=-overlay]').forEach(e=>{if(getComputedStyle(e).position==='fixed'&&e.offsetWidth&&e.offsetHeight||e.style.display==='flex')e.style.display='none'});return 1})()`);
  }
}
await S.close(); process.exit(0);
