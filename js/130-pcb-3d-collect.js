// 🧲 부품 3D 파일 쉽게 넣기 (2026-12-16 사용자 요청 "커넥터도 3D 파일 쉽게 올릴 수 있는 방법 더 찾아줘")
//   ① 받기만 하면 등록 — [3D 찾기] 로 사이트를 연 뒤 사람이 내려받으면 다운로드 폴더에서 집어 등록 창을 띄운다(백엔드 /doc/dl3d, 누른 뒤에 생긴 파일만)
//   ② 사내에서 찾기 — 자료실·이 PC 의 SAP 문서에서 파일 이름에 품번·자재코드가 든 STEP(백엔드 /doc/find3d)
//   ③ 폴더째 올리기 — 이 보드 품번이 든 것만 고른다   ④ 치수 줄·3D 부품 위에 바로 놓기 / Ctrl+V — 이름이 안 맞아도 그 부품으로
//   ⑤ 요청 글 — 어디에도 없는 것은 업체에 보낼 품번 목록을 복사
//   사이트에서 앱이 스스로 내려받지는 않는다(사이트가 막는다 — 사람이 받는다). 등록 자체는 js/125 `_pcbBulk3d` 한 길.
(function () {
    'use strict';
    var BACKEND = 'http://127.0.0.1:5000', EXT = /\.(stp|step|igs|iges)$/i, EXZ = /\.(stp|step|igs|iges|zip)$/i;
    var P = window.PCB_3D_COLLECT = window.PCB_3D_COLLECT || {
        pollMs: 3000, waitMin: 20, folderMax: 12,   // 폴더에 이보다 많으면 품번이 든 파일만
        // 제조사 페이지(js/125 PCB_3D_SITES) 다음에 보여 줄 모음 사이트 — {pn} 품번 · {base} 핀 수 앞까지
        more: [
            { name: 'SnapEDA', sub: '여러 제조사 · 무료 가입', url: 'https://www.snapeda.com/search/?q={pn}' },
            { name: 'Ultra Librarian', sub: '여러 제조사 · 무료 가입', url: 'https://app.ultralibrarian.com/search?queryText={pn}' },
            { name: 'Component Search Engine', sub: '여러 제조사 · 무료 가입', url: 'https://componentsearchengine.com/search?term={pn}' },
            { name: 'TraceParts', sub: 'HIROSE 등 · 무료 가입', url: 'https://www.traceparts.com/en/search?Keywords={pn}' },
            { name: '3D ContentCentral', sub: '이용자가 올린 것 · 계열로 찾기', url: 'https://www.3dcontentcentral.com/search.aspx?arg={base}&SortBy=match&PageSize=50' },
            { name: 'Google', sub: '품번 + STEP', url: 'https://www.google.com/search?q=%22{pn}%22+3D+STEP' }
        ]
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var norm = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };
    var itemOf = function (r) { return window._pcbApvItem(r.p.code, r.p.desc, null); };
    var live = function () { var L = window._pcb3dLive; return L && L.el.isConnected && L.el.querySelector('[data-pd-list]') ? L : null; };   // 지금 열린 치수 칸(js/122)
    /** 이 품번을 찾을 곳들 — 제조사 먼저 */
    window._pcb3dSites = function (pn) {
        var s = window._pcb3dSite(pn), enc = encodeURIComponent, host = function (u) { return u.split('/')[2]; };
        return (s && s.name !== 'SnapEDA' ? [host(s.url).indexOf('3dcontentcentral') >= 0 ? { name: '3D ContentCentral', sub: _t(s.name + ' 계열 · 이용자가 올린 것', s.name + ' series, user uploads'), url: s.url } : { name: s.name, sub: _t('제조사', 'manufacturer'), url: s.url }] : []).concat(P.more.map(function (x) { return { name: x.name, sub: x.sub, url: x.url.replace('{pn}', enc(pn)).replace('{base}', enc(pn.split('-')[0])) }; }).filter(function (x) { return !s || s.name === 'SnapEDA' || host(x.url) !== host(s.url) || /google/.test(x.url); }));
    };

    // ── ① 받기만 하면 등록 ──
    var W = null;   // { since, until, seen:{}, pn, timer }
    window._pcb3dWaitText = function () { return W ? _t('⏳ ' + W.pn + ' 의 3D 를 기다리는 중 — 사이트에서 내려받으면 여기로 저절로 들어옵니다', 'Waiting for ' + W.pn + ' — just download it') : ''; };
    window._pcb3dWaitStop = function () { if (W) clearTimeout(W.timer); W = null; };
    var say = function () { var L = live(), q = L && L.el.querySelector('[data-pd-bulk3d]'); if (q && W) q.textContent = window._pcb3dWaitText(); };
    var hasStep = async function (f) { if (EXT.test(f.name)) return true; try { return (await window._pcbExpand([{ name: f.name, u8: new Uint8Array(await f.arrayBuffer()) }])).some(function (x) { return EXT.test(x.name); }); } catch (e) { return false; } };
    var tick = async function () {
        var me = W; if (!me) return; var L = live();
        if (!L || Date.now() > me.until) { window._pcb3dWaitStop(); return; }
        try {
            // 사이트 탭을 보는 동안엔 확인창이 안 보인다 — 앱으로 돌아왔을 때 등록한다
            if (document.visibilityState === 'visible' && (P.anyFocus || document.hasFocus())) {
                var r = await fetch(BACKEND + '/doc/dl3d?since=' + me.since, { cache: 'no-store' }); if (r.status === 404) { me.until = 0; return; }
                var fs = ((await r.json()).files || []).filter(function (f) { return !me.seen[f.name + f.size]; });
                for (var i = 0; i < fs.length && W === me; i++) {
                    me.seen[fs[i].name + fs[i].size] = 1;
                    var g = await fetch(BACKEND + '/doc/dl3d?since=' + me.since + '&name=' + encodeURIComponent(fs[i].name), { cache: 'no-store' }); if (!g.ok) continue;
                    var f = new File([await g.blob()], fs[i].name); if (!(await hasStep(f))) continue;   // 3D 가 없는 zip 은 상관없는 파일 — 조용히 지나간다
                    var res = await L.run([f]); if (res && res.ok.length) { window._pcb3dWaitStop(); return; }
                }
            }
        } catch (e) { /* 백엔드가 꺼졌으면 다음 번에 */ }
        finally { if (W === me) { say(); me.timer = setTimeout(tick, P.pollMs); } }
    };
    window._pcb3dWait = async function (pn) {   // → 백엔드가 되면 true
        var since = Date.now() / 1000 - 1;
        try { var r = await fetch(BACKEND + '/doc/dl3d?since=' + since, { cache: 'no-store' }); if (!r.ok) return false; } catch (e) { return false; }
        window._pcb3dWaitStop(); W = { since: since, until: Date.now() + P.waitMin * 60000, seen: {}, pn: pn, timer: 0 }; say(); W.timer = setTimeout(tick, P.pollMs); return true;
    };

    // ── ② 사내에서 찾기 ──
    window._pcb3dInHouse = async function (rows, ui) {   // ui: { run(files), toast, status }
        var want = rows.filter(function (r) { return !r.ghost && r.p.code && !(r.p.fix && r.p.fix.m3d) && itemOf(r).pn.length > 4 && /^\s*(CON|JACK|SWC|SW|IND|COIL|TRANS|X-?TAL|SOCKET)\b/i.test(r.p.desc); });
        var byKey = {}; want.forEach(function (r) { var it = itemOf(r); [it.pn, it.pn.split('(')[0]].forEach(function (k) { k = norm(k); if (k.length >= 5) byKey[k] = r; }); byKey[String(r.p.code)] = r; });
        if (!want.length) { ui.toast(_t('찾을 커넥터류가 없습니다 — 모두 등록됐거나 BOM 에 품번이 없습니다', 'Nothing to look for'), 'info'); return null; }
        ui.status(_t('자료실과 이 PC 에서 ' + want.length + '종을 찾는 중', 'Searching for ' + want.length + ' parts'));
        var r = await fetch(BACKEND + '/doc/find3d?keys=' + encodeURIComponent(Object.keys(byKey).join(',')), { cache: 'no-store' });
        if (r.status === 404) throw new Error(_t('백엔드를 재시작해야 쓸 수 있습니다', 'Restart the backend'));
        var d = await r.json(); if (!d.ok) throw new Error(d.error);
        var files = [], used = {}; Object.keys(d.hits).forEach(function (k) { var row = byKey[k]; if (row && !used[row.key]) { used[row.key] = 1; files.push(Object.assign({ key: row.key }, d.hits[k][0])); } });
        var tail = (d.nas ? '' : _t(' · 자료실에는 못 붙었습니다', ' · no file server')) + (d.partial ? _t(' · 시간이 걸려 일부만 봤습니다', ' · partial') : '');
        if (!files.length) { ui.toast(_t('사내 3D 파일 ' + d.scanned + '개 중에 이 보드의 품번은 없습니다', 'No match in ' + d.scanned + ' files') + tail, 'info', 7000); return { found: 0 }; }
        var fs = []; for (var i = 0; i < files.length; i++) { var g = await fetch(BACKEND + '/doc/find3d?root=' + files[i].root + '&rel=' + encodeURIComponent(files[i].rel), { cache: 'no-store' }); if (g.ok) fs.push(new File([await g.blob()], files[i].name)); }
        if (tail) ui.toast(tail.slice(3), 'info'); await ui.run(fs); return { found: fs.length };
    };

    // ── ③ 폴더째 · ④ 놓기 ──
    var walk = async function (e, out) {
        if (out.length > 5000) return;
        if (e.isFile) { if (EXZ.test(e.name)) out.push(await new Promise(function (ok, no) { e.file(ok, no); })); return; }
        var rd = e.createReader(), part; do { part = await new Promise(function (ok, no) { rd.readEntries(ok, no); }); for (var i = 0; i < part.length; i++) await walk(part[i], out); } while (part.length);
    };
    /** 놓은 것(폴더면 그 안까지) → 파일들. ⚠️ 첫 await 전에 항목을 꺼내야 한다(드롭이 끝나면 비워진다) */
    window._pcb3dDropped = async function (dt) {
        var es = Array.prototype.map.call(dt.items || [], function (x) { return x.webkitGetAsEntry ? x.webkitGetAsEntry() : null; }).filter(Boolean), plain = [].slice.call(dt.files || []);
        if (!es.some(function (e) { return e.isDirectory; })) return { files: plain, folder: false };
        var out = []; for (var i = 0; i < es.length; i++) await walk(es[i], out); return { files: out, folder: true };
    };
    /** 폴더에서 고르기 — 적으면 전부, 많으면 이 보드의 품번·자재코드가 이름에 든 것만 */
    window._pcb3dPickFiles = function (files, rows) {
        var fs = [].slice.call(files).filter(function (f) { return EXZ.test(f.name); }); if (fs.length <= P.folderMax) return fs;
        var ks = []; rows.forEach(function (r) { if (r.ghost || !r.p.code) return; ks.push(String(r.p.code)); var k = norm(itemOf(r).pn); if (k.length >= 5) ks.push(k); });
        return fs.filter(function (f) { var N = norm(f.name.replace(/\.[^.]+$/, '')); return ks.some(function (k) { return N.indexOf(k) >= 0; }); });
    };

    // ── ⑤ 업체에 보낼 글 ──
    window._pcb3dAskText = function (rows) {
        var L = rows.filter(function (r) { return window._pcbNeed3d(r) && itemOf(r).pn; }); if (!L.length) return '';
        return [_t('안녕하세요. 아래 부품의 3D 파일(STEP)을 요청드립니다.', 'Hello, please send the 3D files (STEP) of these parts.'), ''].concat(L.map(function (r, i) { var it = itemOf(r); return (i + 1) + '. ' + it.pn + (it.pins ? ' (' + it.pins + 'P' + (it.pitch ? ', ' + it.pitch + 'mm' : '') + ')' : '') + '  [' + r.p.code + ']'; }), ['', _t('파일 이름에 품번을 넣어 주시면 감사하겠습니다.', 'Please keep the part number in the file name.')]).join('\n');
    };
})();
