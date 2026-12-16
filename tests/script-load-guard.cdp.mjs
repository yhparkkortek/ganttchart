// 🛟 앱 js 를 503 으로 못 받았을 때: 그 자리에서 다시 받아 순서를 지키는지, 끝내 안 되면 화면에 알리는지.
// 실행: node tests/script-load-guard.cdp.mjs   (헤드리스 크롬 · 가짜 서버 하나 — kortek_pm.html 의 진짜 가드 글을 잘라 쓴다)
import http from 'node:http'; import fs from 'node:fs'; import { execFile } from 'node:child_process'; import os from 'node:os'; import path from 'node:path';
const html = fs.readFileSync(process.env.GUARD_HTML || 'kortek_pm.html', 'utf8');
const a = html.indexOf('<script>\n/* 🛟'), z = html.indexOf('</script>', html.indexOf("'DOMContentLoaded', show", a)) + 9;
if (a < 0) { console.log('FAIL 가드가 kortek_pm.html 에 없다'); process.exit(1); }
const guard = process.env.NO_GUARD ? '' : html.slice(a, z), hit = {};
const page = `<!DOCTYPE html><html><head><meta charset="utf-8">${guard}<script>window.ORD=[]</script></head><body>
<script src="js/a.js?v=1"></script><script src="js/flaky.js?v=1"></script><script src="js/b.js?v=1"></script><script src="js/dead.js?v=1"></script><script src="js/c.js?v=1"></script>
<script>window.addEventListener('load',function(){document.title='R'+JSON.stringify({ord:ORD,bad:window._scriptLoadFailed,bar:(document.getElementById('script-load-bar')||{}).textContent||''})+'R'})</script></body></html>`;
const srv = http.createServer((q, r) => {
  const p = q.url.replace(/\?.*/, ''); if (p === '/') { r.setHeader('content-type', 'text/html'); return r.end(page); }
  const n = path.basename(p, '.js'); if (q.method === 'GET') hit[n] = (hit[n] || 0) + 1;
  if (n === 'dead' || (n === 'flaky' && (hit[n] || 0) <= 1)) { r.statusCode = 503; return r.end(); }
  r.setHeader('content-type', 'text/javascript'); r.end(`ORD.push('${n}')`);
}).listen(0, () => {
  const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(fs.existsSync), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'slg-'));
  execFile(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + dir, '--virtual-time-budget=8000', '--dump-dom', 'http://127.0.0.1:' + srv.address().port + '/'], { maxBuffer: 1e7 }, (e, out) => {
    srv.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* 크롬이 아직 쥐고 있음 */ }
    const m = /<title>R(.*?)R<\/title>/s.exec(out || ''); if (!m) { console.log('FAIL 페이지를 못 읽음', String(e).slice(0, 200)); process.exit(1); }
    const R = JSON.parse(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')); let bad = 0;
    const ok = (t, c) => { console.log((c ? 'OK   ' : 'FAIL ') + t); if (!c) bad++; };
    ok('한 번 503 난 파일을 다시 받고 순서도 그대로 (' + R.ord + ')', R.ord.join() === 'a,flaky,b,c');
    ok('끝내 못 받은 파일만 실패로 적는다', JSON.stringify(R.bad) === '["dead.js"]');
    ok('화면에 새로고침 안내가 뜬다', /1개를 받지 못해/.test(R.bar) && /dead\.js/.test(R.bar));
    process.exit(bad ? 1 : 0);
  });
});
