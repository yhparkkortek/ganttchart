// 🔎 장면을 만들기 전에 화면을 눌러 보는 도구 — 데모 자료로 앱을 띄워 두고 명령을 받아 실행한다.
//    node tools/video/explore.mjs [포트]   → curl --data-binary @코드.js http://127.0.0.1:<포트>/   (코드에서 S 를 쓴다, 반환값이 답)
import http from 'node:http';
import path from 'node:path';
import { openStudio } from './studio.mjs';
const S = await openStudio({ workDir: path.resolve('video-out/work/explore'), real: process.env.REAL || '', routes: (...a) => globalThis.R && globalThis.R(...a) });
await S.load(); await S.openDemo(); await S.ev('window.showToast = (m) => { (window.__toasts = window.__toasts || []).push(m); }; void 0');
http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', async () => { let o; try { o = await new (Object.getPrototypeOf(async function () { }).constructor)('S', b)(S); } catch (e) { o = 'ERR ' + e.message; } r.end(typeof o === 'string' ? o : JSON.stringify(o, null, 1) ?? ''); if (b.trim() === 'return "quit"') { await S.close(); process.exit(); } }); }).listen(+process.argv[2] || 7788, '127.0.0.1', () => console.log('준비됨'));
