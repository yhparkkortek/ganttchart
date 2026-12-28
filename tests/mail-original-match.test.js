// 📧 이름이 겹친 다른 메일의 원본을 걸러 내는지(js/48·54) — node tests/mail-original-match.test.js. 가짜는 백엔드 fetch 하나.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '48-doc-store.js'), 'utf8'), a = src.indexOf('function _mailKeyQ'), z = src.indexOf('/** 첨부 하나를 NAS 원본에서');
let resp, url; const w = { console, setTimeout, _t: k => k, encodeURIComponent, Error }; w.window = w; w._api = async u => { url = u; return resp; };
vm.createContext(w); vm.runInContext(src.slice(a, z), w); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', '54-mail-body-store.js'), 'utf8'), Object.assign(w, { localStorage: { getItem: () => null, setItem() {} }, setInterval: () => 0, addEventListener() {}, document: { addEventListener() {} }, setTimeout: () => 0 }));
const mr = { fileName: 'x.eml', key: '1111111122222222', sender: 'Kim <a@example.com>', date: '2026-12-01 09:15', body2000: '앞부분' };
(async () => {
    const get = async (r, m) => { resp = Object.assign({ ok: true, body: '전문' }, r); const o = await w._mbFullBody(m || mr); return o.source; };
    T(await get({ name: 'x__aaaaaaaa__k11111111.eml', from: 'z@example.com' }) === 'nas' && /key=1111111122222222/.test(url), '열쇠가 같으면 원본을 씀 · 열쇠를 백엔드에 보냄');
    T(await get({ name: 'x__aaaaaaaa__k99999999.eml', from: 'a@example.com' }) === 'preview', '열쇠가 다르면 저장된 앞부분으로');
    T(await get({ name: 'x__aaaaaaaa.eml', from: 'b@example.com', date: 'Tue, 01 Dec 2026 09:15:00 +0900' }) === 'preview', '꼬리 없는 원본은 보낸 사람으로 가림');
    T(await get({ name: 'x__aaaaaaaa.eml', from: 'a@example.com', date: 'Tue, 01 Dec 2026 09:42:00 +0900' }) === 'preview', '보낸 사람이 같아도 시각이 다르면 다른 메일');
    T(await get({ name: 'x__aaaaaaaa.eml', from: 'a@example.com', date: 'Tue, 01 Dec 2026 00:15:20 +0000' }) === 'nas', '시간대만 다르게 적힌 같은 메일은 씀');
    T(await get({ name: 'x__aaaaaaaa.eml' }, { fileName: 'x.eml' }) === 'nas', '견줄 것이 없으면 예전처럼');
    console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
})();
