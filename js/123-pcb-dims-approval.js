// 📄 커넥터 치수를 승인원 도면에서 (2026-12-15 사용자 요청 "커넥터 치수도 승인원에서 자동으로 가져오게 해줘")
//   길: 자재코드 → 승인원 PDF 찾기(이 PC 의 C:\SAP_DMS → 없으면 SAP 에서 받기, 기존 라우트) → 도면 쪽 고르기(코드) → 그 쪽 그림만 Gemini 로 읽기 →
//       **코드로 검산** → 맞으면 '승인원'(확인 전) 치수로 팀 공용 저장, 어긋나면 이유와 함께 보여 주기만. 사람이 도면을 보고 [확정] 하면 확정값.
//   왜 검산이 필요한가(실측 7종): 102523(SMW200 세움) 승인원 안의 도면은 SMAW200(옆꽂이)이고, 같은 PDF 에 짝 하우징·단자·포장 도면이 이어진다.
//   도면 글자가 선으로 풀려 있어(글자 0개) 글자로는 못 읽는다 → 그림. Groq 등은 그림을 못 보므로 Gemini 로만 보낸다(다른 제공사로 안 넘김).
(function () {
    'use strict';
    var P = window.PCB_APV = window.PCB_APV || {
        maxPages: 45, sendPages: 3, sendPx: 1900, dwgFolder: 'PARTS/CONN DWG', sapMinPerCode: 0.4,
        docSkip: '성적서|check ?sheet|체크 ?시트|환경|MD ?SHEET|MSDS|\\bICP\\b|유해|시험|SVHC|REACH|Declaration|Material Data|Analysis Results|INVESTIGATION',      // 승인원 묶음 안의 딴 문서
        pageBad: 'approval sheet|승인원|contents|목차|head office|test report|reliability|SGS|MSDS|safety data|hazardous|certificat|inspection data|product specification|성적서|보증|analysis|flow chart|공정도|taping|packing|reel|carrier tape|emboss',
        pageGood: 'SCALE|DWG|DRAWING|TOLERANCE|PCB LAYOUT|THIRD ANGLE|GENERAL TOL|도면|일반공차|PACKAGE DIMENSION|OUTLINE DIMENSION|MECHANICAL DIMENSION',
        ledPage: 'package dimension|outline dimension|mechanical dimension|外形寸法', ledBad: 'dimensions? of (tape|reel)|tape dimension|reel dimension|carrier tape|packing (specification|quantity)|moisture', ledH: [0.15, 12],
        widthOver: 16,       // 폭이 핀 줄 길이보다 이만큼(mm) 넘게 크면 이상
        h: [0.4, 40], d: [1, 60]
    };
    var BACKEND = 'http://127.0.0.1:5000';
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var mm = function (v) { return v == null ? '' : String(Math.round(v * 100) / 100); };
    var norm = function (s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); };

    // 내역 → 품번 · 핀 수 · 간격 · 방향. `CON>S,NOR,12505WR-12,12P1MR,125` · `JACK DP>S,N,AN,62U020S-…` · `SWC TACT>S,1102SB9,SR,…`
    window._pcbApvItem = function (code, desc, part) {
        var s = String(desc || '').replace(/=\s*/g, ''), f = s.replace(/^[^>]*>/, '').split(','), m = /,(\d+)P(\d)([MF])([RS])(?:,\s*(\d{3}))?(?=,|\s|$)/.exec(s);
        var pn = '';
        f.forEach(function (x) { x = x.trim(); if (!/^\d+P\d[MF][RS]$/.test(x) && /\d/.test(x) && (/[A-Z]/i.test(x) || /^\d{9,10}$/.test(x)) && x.length > 4 && !/^[\d./]+\s?(V|A|MA|MM|OHM|Ω)\b/i.test(x) && x.length > pn.length) pn = x; });
        var ld = /^\s*LED\s*>/i.test(s) ? (window._pcbDescDims && window._pcbDescDims(s, '')) || { led: '?' } : null;   // 💡 LED — BOM 의 가로/세로로 검산한다
        return { led: ld, code: String(code), desc: s.trim(), pn: pn, base: ld ? norm(pn) : norm(pn.split(/[-(]/)[0]), pins: m ? +m[1] : +((/,(\d+)P\b/.exec(s) || [])[1] || 0), rows: m ? Math.max(1, +m[2]) : 1, right: m ? m[4] === 'R' : null, pitch: m && m[5] ? +m[5] / 100 : 0, conn: /^\s*CON/i.test(s), along: part && part.conn && !part.padsOnly ? part.along : 0 };
    };

    // ── 1. 승인원 PDF 찾기 ──
    var getJson = async function (url, ms) { var r = await fetch(BACKEND + url, { signal: AbortSignal.timeout(ms || 60000) }); if (r.status === 404) throw new Error(_t('백엔드를 재시작해야 쓸 수 있습니다', 'Restart the backend')); return await r.json(); };
    window._pcbApvFind = async function (code) {
        var j = await getJson('/sap-label-search?code=' + encodeURIComponent(code)), out = [], skip = new RegExp(P.docSkip, 'i');
        var ms = ((j && j.matches) || []).filter(function (m) { return /\.(pdf|zip)$/i.test(m.name) && !skip.test(m.name); });
        for (var i = 0; i < ms.length; i++) {
            if (/\.pdf$/i.test(ms[i].name)) { out.push({ path: ms[i].path, inner: '', name: ms[i].name }); continue; }
            try { ((await getJson('/sap-label-images?path=' + encodeURIComponent(ms[i].path))).images || []).forEach(function (x) { if (x.kind === 'pdf' && !skip.test(x.inner)) out.push({ path: ms[i].path, inner: x.inner, name: ms[i].name, size: x.size }); }); } catch (e) { /* 못 여는 묶음 */ }
        }
        return out.sort(function (a, b) { return /승인원/.test(b.name + b.inner) - /승인원/.test(a.name + a.inner) || (b.size || 0) - (a.size || 0); });
    };
    var openPdf = async function (d) {
        var r = await fetch(BACKEND + '/sap-label-image-bytes?path=' + encodeURIComponent(d.path) + '&inner=' + encodeURIComponent(d.inner || '') + '&member=__pdf_page1__', { signal: AbortSignal.timeout(90000) });
        if (!r.ok) throw new Error('PDF ' + r.status);
        return await window.pdfjsLib.getDocument({ data: new Uint8Array(await r.arrayBuffer()) }).promise;
    };

    // ── 2. 도면 쪽 고르기 — { text, paths(선 묶음 수), imgs, w, h } ──
    window._pcbApvScore = function (p, item) {
        var t = String(p.text || ''), s = 0, T = norm(t), z = t.replace(/\s/g, ''), re = function (x) { return new RegExp(x.replace(/ \??/g, ''), 'i').test(z); };   // 글자마다 띄어 나오는 PDF 가 있어 빈칸을 빼고 본다
        if (item.led) {   // LED 자료는 글이 많고 세로 쪽이다 — 선 수·가로 쪽 규칙 대신 '외형 치수' 제목으로
            if (re(P.ledPage)) s += 8; if (re(P.ledBad)) s -= 7; if (item.base.length >= 5 && T.indexOf(item.base.slice(0, 8)) >= 0) s += 1;
            if (p.imgs || p.paths > 100) s += 1; if (!T && !p.paths) s += p.imgs ? -1 : -6;
            return s;
        }
        if (re(P.pageBad)) s -= 6;
        if (re(P.pageGood)) s += 4;
        if (item.base.length >= 4 && T.indexOf(item.base) >= 0) s += 2;
        if (p.w > p.h) s += 2;
        if (p.paths > 800) s += 6; else if (p.paths > 300) s += 3; else if (p.paths > 100) s += 1;   // 실측: 도면 857~4466 · 표지·시험표 183~631
        if (z.length > 250 && p.paths < 800) s -= 3;       // 글로 채운 쪽
        if (!T && !p.paths) s += p.imgs ? -1 : -6;                              // 스캔 그림 / 빈 쪽
        return s;
    };
    window._pcbApvPages = async function (pdf, item) {
        var OPS = window.pdfjsLib.OPS, n = Math.min(pdf.numPages, P.maxPages), ps = [];
        for (var i = 1; i <= n; i++) {
            var pg = await pdf.getPage(i), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent(), ol = await pg.getOperatorList(), paths = 0, imgs = 0;
            ol.fnArray.forEach(function (f, k) { if (f === OPS.constructPath) paths += Math.max(1, ((ol.argsArray[k] || [])[0] || []).length / 8); else if (f === OPS.paintImageXObject || f === OPS.paintJpegXObject || f === OPS.paintInlineImageXObject || f === OPS.paintImageMaskXObject) imgs++; });
            var o = { n: i, w: vp.width, h: vp.height, text: tc.items.map(function (x) { return x.str; }).join(' '), paths: Math.round(paths), imgs: imgs };
            o.s = window._pcbApvScore(o, item); ps.push(o); pg.cleanup();
        }
        return ps.slice().sort(function (a, b) { return b.s - a.s || a.n - b.n; });
    };
    var shot = async function (pdf, n, px) {
        var pg = await pdf.getPage(n), v1 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: px / Math.max(v1.width, v1.height) }), cv = document.createElement('canvas');
        cv.width = Math.round(vp.width); cv.height = Math.round(vp.height); var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
        await pg.render({ canvasContext: cx, viewport: vp }).promise; return cv;
    };
    // 스캔뿐이라 어느 쪽인지 모를 때 — 번호 붙인 작은 그림 한 장으로 묻는다
    var sheetOf = async function (pdf, ns) {
        var W = 360, H = 360, col = 5, cv = document.createElement('canvas'); cv.width = W * col; cv.height = H * Math.ceil(ns.length / col); var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
        for (var i = 0; i < ns.length; i++) { var s = await shot(pdf, ns[i], 340), x = (i % col) * W, y = Math.floor(i / col) * H; cx.drawImage(s, x + 5, y + 18); cx.fillStyle = '#d00'; cx.font = 'bold 18px sans-serif'; cx.fillText('PAGE ' + ns[i], x + 6, y + 16); cx.strokeStyle = '#999'; cx.strokeRect(x, y, W, H); }
        return cv;
    };

    // ── 3. 그림 읽기(Gemini) ──
    var ask = async function (prompt, cvs, feature) {
        var r = await window._aiCallProvider('gemini', prompt, { feature: feature, imageParts: cvs.map(function (c) { return { mimeType: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.88).split(',')[1] }; }) });
        if (!r || !r.ok) throw (r && r.error) || new Error('AI');
        var t = window._extractGanttQaAiText ? window._extractGanttQaAiText(r) : '', a = t.indexOf('{'), b = t.lastIndexOf('}');
        if (a < 0 || b < a) throw new Error(_t('AI 답을 읽지 못했습니다', 'Unreadable AI reply'));
        return JSON.parse(t.slice(a, b + 1));
    };
    window._pcbApvPrompt = function (it, n) {
        if (it.led) return 'You read dimensions from an LED datasheet (' + n + ' page images, in order). Use only numbers printed on the drawing. Never guess; use null if not printed.\n'
            + 'Our part: ' + it.desc + '\nPart number: ' + it.pn + (it.led.led === 'top' ? ' · top view, body about ' + it.led.l + ' x ' + it.led.w + ' mm' : it.led.led === 'ang' ? ' · side view, about ' + it.led.len + ' mm long' : '') + '\n'
            + 'Pick the one page with the package outline drawing of the LED itself, NOT tape/reel packing and NOT the recommended soldering pad.\n'
            + 'Reply with JSON only:\n{"page": <1-based image index or null>, "model": "<part or series number exactly as printed on that page; keep a lower-case x used as a wildcard>",'
            + ' "width": {"v": mm, "label": "<printed text>"}, "depth": {"v": mm, "label": ""}, "height": {"v": mm, "label": ""}, "note": "<one short Korean sentence>"}\n'
            + '- width, depth: longer and shorter overall size of the package seen from above the PCB, including terminals.\n'
            + '- height: overall height from the PCB surface to the top, from the side view. It is not the lens depth, terminal thickness, or a number in parentheses.';
        return 'You read dimensions from connector/switch drawings (' + n + ' page images, in order). Use only numbers printed on the drawing. Never guess; use null if not printed.\n'
            + 'Our part: ' + it.desc + '\nPart number: ' + it.pn + (it.pins ? ' · ' + it.pins + ' pins' : '') + (it.pitch ? ' · pitch ' + it.pitch + ' mm' : '') + (it.right == null ? '' : it.right ? ' · right angle (side entry)' : ' · vertical (top entry)') + '\n'
            + 'Pick the one page that is the outline drawing of THIS part itself (the board-side wafer/header/jack/switch), NOT the mating housing, the terminal, tape/reel packing, or a PCB layout page.\n'
            + 'If the drawing has a table by pin count or suffix, use the row of our part number.\n'
            + 'Reply with JSON only:\n{"page": <1-based image index or null>, "model": "<model exactly as printed in the title block or the part-number code>", "right_angle": true|false|null,'
            + ' "width": {"v": mm, "label": "<symbol or printed text>"}, "depth": {"v": mm, "label": ""}, "height": {"v": mm, "label": ""}, "table": [{"pins": n, "v": mm}, ...], "note": "<one short Korean sentence>"}\n'
            + '- width: overall size along the pin row, including side hooks/shell.\n- depth: overall body size perpendicular to the pin row and parallel to the PCB, without solder tails.\n'
            + '- height: from the PCB surface to the highest point (include a lock/latch or button that sticks up; exclude pins going below the PCB).\n- table: 3 or more rows of the same column used for width (pin count and value), or [].';
    };

    // ── 4. 검산 — bad 가 하나라도 있으면 자동으로 쓰지 않는다 ──
    // LED 자료의 품번엔 아무 글자나 되는 소문자 x 가 들어간다(NHSx157B = NHSW157BT)
    var ledModel = function (model, base) {
        return String(model || '').split(/[,;]| and | or /i).some(function (x) { var m = x.replace(/[^A-Za-z0-9]/g, ''), n = 0; while (n < m.length && n < base.length && (m[n] === 'x' || m[n].toUpperCase() === base[n])) n++; return n >= 5 && (n >= m.length || n >= base.length || n >= 7); });
    };
    window._pcbApvCheck = function (it, a, text) {
        var bad = [], warn = [], v = function (k) { var x = a && a[k] && a[k].v; x = typeof x === 'string' ? parseFloat(x) : x; return x > 0 ? +x : null; };
        var l = v('width'), w = v('depth'), h = v('height'), per = it.pins ? Math.ceil(it.pins / it.rows) : 0, span = it.pitch ? (per - 1) * it.pitch : 0;
        if (!a || !a.page) bad.push(_t('이 부품의 도면 쪽을 찾지 못함', 'Drawing page not found'));
        if (!l || !w || !h) bad.push(_t('도면에서 못 읽은 치수: ', 'Not readable: ') + [!l && _t('폭', 'width'), !w && _t('깊이', 'depth'), !h && _t('높이', 'height')].filter(Boolean).join('·'));
        // 품번 — SMW200 ↔ SMAW200 처럼 한 글자 다른 제품이 같은 승인원에 있다
        var mb = norm(String((a && a.model) || '').split(/[-( ]/)[0]);
        if (it.led) { if (!mb) warn.push(_t('도면의 품번을 못 읽음', 'No model on drawing')); else if (!ledModel(a.model, it.base)) bad.push(_t('도면 품번이 다름: ', 'Different model: ') + a.model + ' ↔ ' + it.pn); }
        else if (!mb) warn.push(_t('도면의 품번을 못 읽음', 'No model on drawing'));
        else if (!(mb === it.base || (Math.min(mb.length, it.base.length) >= 5 && (mb.indexOf(it.base) === 0 || it.base.indexOf(mb) === 0)))) bad.push(_t('도면 품번이 다름: ', 'Different model: ') + a.model + ' ↔ ' + it.pn);
        if (it.right != null && a && a.right_angle != null && !!a.right_angle !== it.right) bad.push(_t('방향이 다름(옆꽂이 ↔ 세움)', 'Entry direction differs'));
        var hr = it.led ? P.ledH : P.h, dr = it.led ? [0.3, 30] : P.d;
        if (h && (h < hr[0] || h > hr[1])) bad.push(_t('높이가 이상함 ', 'Odd height ') + mm(h));
        if (w && (w < dr[0] || w > dr[1])) bad.push(_t('깊이가 이상함 ', 'Odd depth ') + mm(w));
        if (l && span && (l < span || l > span + P.widthOver)) bad.push(_t('폭이 핀 줄 길이와 안 맞음: ', 'Width vs pin row: ') + mm(l) + ' ↔ ' + mm(span));
        if (it.led) {
            var L = Math.max(l || 0, w || 0), W = Math.min(l || 0, w || 0), B = it.led, near = function (x, y, up) { return x > y - 0.25 && x < y + up; };   // 다리가 몸체 밖으로 조금 나온다(3.2 → 3.6)
            if (l && w && B.led === 'top' && !(near(L, B.l, 0.85) && near(W, B.w, 0.85))) bad.push(_t('BOM 에 적힌 크기와 안 맞음: ', 'Differs from BOM size: ') + mm(L) + '×' + mm(W) + ' ↔ ' + mm(B.l) + '×' + mm(B.w));
            else if (l && B.led === 'ang' && !near(L, B.len, 0.85)) bad.push(_t('BOM 에 적힌 폭과 안 맞음: ', 'Differs from BOM width: ') + mm(L) + ' ↔ ' + mm(B.len));
            else if (B.led === '?') warn.push(_t('BOM 에 크기가 없어 대조하지 못함', 'No BOM size to compare'));
            if (h && W && h > W * 2.5) bad.push(_t('몸체보다 지나치게 높음: ', 'Too tall for the body: ') + mm(h));
        }
        // 도면 숫자가 글자로 들어 있는 PDF 면 읽은 높이가 그 쪽에 실제로 적혀 있어야 한다
        var nums = (String(text || '').match(/\d+\.\d+/g) || []).map(Number), uniq = nums.filter(function (x, i) { return nums.indexOf(x) === i; });
        if (h && uniq.length >= 8 && nums.indexOf(h) < 0 && !new RegExp('(^|[^\\d.])' + String(h).replace('.', '\\.') + '([^\\d.]|$)').test(text)) bad.push(_t('읽은 높이가 그 쪽 글자에 없음: ', 'Height not printed on the page: ') + mm(h));
        // 핀 수 표 — 한 핀 늘 때마다 간격만큼 늘어야 하고, 우리 핀 수 자리가 읽은 폭과 같아야 한다(숫자를 잘못 읽으면 여기서 걸린다)
        var tb = ((a && a.table) || []).map(function (r) { return { n: +r.pins, v: parseFloat(r.v) }; }).filter(function (r) { return r.n > 0 && r.v > 0; }).sort(function (x, y) { return x.n - y.n; }), tabOk = false;
        if (tb.length >= 2 && it.pitch && l) {
            var r0 = tb[0], step = it.pitch / it.rows, off = tb.filter(function (r) { return Math.abs(r.v - r0.v - (r.n - r0.n) * step) > 0.12; }), own = r0.v + (it.pins - r0.n) * step;
            if (!off.length && Math.abs(own - l) <= 0.12) tabOk = true;
            else if (!off.length) bad.push(_t('핀 수 표로 계산한 폭 ', 'Width from table ') + mm(own) + ' ↔ ' + _t('읽은 폭 ', 'read ') + mm(l));
            else warn.push(_t('핀 수 표가 간격과 안 맞음(큰 핀 수에서 모양이 바뀌는 제품일 수 있음)', 'Table not linear'));
        }
        if (l && it.along && (l / it.along < 0.7 || l / it.along > 1.45)) (tabOk ? warn : bad).push(_t('보드 도면의 외형 폭과 차이가 큼: ', 'Far from board outline: ') + mm(l) + ' ↔ ' + mm(it.along));
        if (!tabOk && it.conn) warn.push(_t('핀 수 표로 검산하지 못함', 'Not cross-checked by table'));
        return { l: l, w: w, h: h, bad: bad, warn: warn, tabOk: tabOk };
    };

    // ── 자재 하나 ──
    window._pcbApvRead = async function (it, docs) {
        var best = [], err = null;
        for (var i = 0; i < docs.length && i < 3; i++) {
            try { var pdf = await openPdf(docs[i]), ps = await window._pcbApvPages(pdf, it); best.push({ d: docs[i], pdf: pdf, ps: ps }); if (ps[0] && ps[0].s >= 6) break; } catch (e) { err = e; }
        }
        if (!best.length) throw err || new Error(_t('승인원 PDF 를 열지 못했습니다', 'Cannot open PDF'));
        best.sort(function (a, b) { return ((b.ps[0] || {}).s || -99) - ((a.ps[0] || {}).s || -99); });
        var b = best[0], ns = b.ps.filter(function (p) { return p.s >= 4; }).slice(0, P.sendPages).map(function (p) { return p.n; });
        if (!ns.length) {   // 스캔본 — 글자도 선도 없다
            var cand = b.ps.filter(function (p) { return p.s > -5; }).map(function (p) { return p.n; }).sort(function (x, y) { return x - y; }).slice(0, 25);
            if (!cand.length) throw new Error(_t('승인원에서 도면 쪽을 찾지 못했습니다', 'No drawing page found'));
            var pk = await ask('Contact sheet of numbered PDF pages. Which pages are mechanical outline drawings (with dimension lines) of ' + (it.led ? 'LED' : 'connector/switch') + ' "' + it.pn + '" itself — not the mating housing, terminal, packing or test reports? Reply JSON only: {"pages":[up to ' + P.sendPages + ' page numbers, best first]}', [await sheetOf(b.pdf, cand)], '📏 승인원 도면 쪽 찾기');
            ns = ((pk && pk.pages) || []).map(Number).filter(function (n) { return cand.indexOf(n) >= 0; }).slice(0, P.sendPages);
            if (!ns.length) throw new Error(_t('승인원에서 도면 쪽을 찾지 못했습니다', 'No drawing page found'));
        }
        var cvs = []; for (var k = 0; k < ns.length; k++) cvs.push(await shot(b.pdf, ns[k], P.sendPx));
        var a = await ask(window._pcbApvPrompt(it, cvs.length), cvs, '📏 승인원 치수 읽기'), pi = Math.min(Math.max((a.page || 1) - 1, 0), cvs.length - 1), c = window._pcbApvCheck(it, a, (b.ps.filter(function (p) { return p.n === ns[pi]; })[0] || {}).text);
        return { item: it, ans: a, chk: c, doc: { name: b.d.inner ? b.d.inner.split('/').pop() : b.d.name, page: ns[pi] }, cv: cvs[pi] };
    };
    // 결과 저장 — 확정값은 절대 안 덮는다. 검산에 걸린 것은 치수 칸을 비운 채 이유만
    window._pcbApvStore = async function (r) {
        var cur = (await window._pcbDimsLoad(true))[r.item.code]; if (cur && cur.h && cur.src !== 'apv') return false;
        var v = { src: 'apv', name: r.item.desc.slice(0, 80), doc: r.doc, model: r.ans.model || '', read: { l: r.chk.l, w: r.chk.w, h: r.chk.h }, labels: ['width', 'depth', 'height'].map(function (k) { return (r.ans[k] || {}).label || ''; }), warn: r.chk.warn, bad: r.chk.bad, note: String(r.ans.note || '').slice(0, 120) };
        if (!r.chk.bad.length) { v.l = r.chk.l; v.w = r.chk.w; v.h = r.chk.h; }
        if (window._dsPut && r.cv) {   // 도면 그림은 NAS 에 — 다른 사람도 보고 확정할 수 있게
            try { var bl = await new Promise(function (ok) { r.cv.toBlob(ok, 'image/jpeg', 0.85); }); await window._dsPut(P.dwgFolder, new File([bl], r.item.code + '.jpg', { type: 'image/jpeg' }), true); v.img = P.dwgFolder + '/' + r.item.code + '.jpg'; } catch (e) { /* 그림이 없어도 치수는 쓴다 */ }
        }
        await window._pcbDimsSave(r.item.code, v, false, running);
        return true;
    };

    // ── 여러 개 돌리기 ── ui: { toast, redo, status(글) }
    var running = null;
    window._pcbApvStop = function () { if (running) running.stop = true; };
    window._pcbApvRunning = function () { return !!running; };
    window._pcbApvRun = async function (items, ui) {
        if (running || !items.length) return null;
        if (!window.pdfjsLib || !window._aiCallProvider) { ui.toast(_t('PDF·AI 기능을 쓸 수 없습니다', 'Unavailable'), 'warning'); return null; }
        var key = window.AI_PROVIDERS && window.AI_PROVIDERS.gemini && localStorage.getItem(window.AI_PROVIDERS.gemini.keyName);
        if (!key) { ui.toast(_t('도면 그림을 읽으려면 Gemini 키가 필요합니다 — AI 도구 ▸ 설정에서 등록하세요', 'A Gemini key is required'), 'warning', 7000); return null; }
        var me = running = { stop: false }, sum = { ok: [], bad: [], none: [], err: [] }, found = {}, need = [];
        try {
            for (var i = 0; i < items.length && !me.stop; i++) { ui.status(_t('승인원 찾는 중 ', 'Searching ') + (i + 1) + '/' + items.length); found[items[i].code] = await window._pcbApvFind(items[i].code); if (!found[items[i].code].length) need.push(items[i].code); }
            if (me.stop) return sum;
            var min = Math.max(1, Math.round(need.length * P.sapMinPerCode + (items.length * 0.4)));
            if (!confirm(_t('부품 ' + items.length + '종의 치수를 승인원 도면에서 읽습니다.\n\n· 이 PC 에 승인원이 있는 것: ' + (items.length - need.length) + '종'
                + (need.length ? '\n· SAP 에서 받을 것: ' + need.length + '종 — SAP 에 로그인돼 있어야 하고, 지금 보는 SAP 화면이 바뀝니다' : '')
                + '\n· 도면 쪽 그림을 Gemini 로 보냅니다(AI ' + items.length + '회 안팎)\n· 약 ' + min + '분\n\n읽은 값은 [승인원]으로 표시되고, 도면을 보고 [확정]하면 확정값이 됩니다. 시작할까요?', 'Read sizes of ' + items.length + ' parts from approval drawings? ' + need.length + ' will be downloaded from SAP; drawing pages are sent to Gemini.'))) return null;
            if (need.length) {
                var tick = setInterval(function () { getJson('/sap-doc-batch-progress', 5000).then(function (j) { var p = j && j.progress; if (p && p.running) ui.status(_t('SAP 에서 승인원 받는 중 ', 'Downloading ') + p.done + '/' + p.total); }, function () { /* 다음 번에 */ }); }, 4000);
                ui.status(_t('SAP 에서 승인원 받는 중 ', 'Downloading ') + '0/' + need.length);
                try { var dj = await getJson('/sap-download-documents-batch?type=P01&materials=' + need.join(','), 3600000); if (!dj.ok || dj.partial) ui.toast('⚠️ ' + (dj.error || dj.message || 'SAP'), 'warning', 8000); } catch (e) { ui.toast('⚠️ ' + _t('SAP 에서 받지 못했습니다: ', 'SAP: ') + e.message, 'warning', 7000); } finally { clearInterval(tick); }
                for (var q = 0; q < need.length; q++) found[need[q]] = await window._pcbApvFind(need[q]);
            }
            for (var n = 0; n < items.length && !me.stop; n++) {
                var it = items[n], label = it.code + ' ' + it.pn; ui.status(_t('도면 읽는 중 ', 'Reading ') + (n + 1) + '/' + items.length + ' · ' + label);
                if (!found[it.code].length) { sum.none.push(label); continue; }
                try { var r = await window._pcbApvRead(it, found[it.code]); await window._pcbApvStore(r); (r.chk.bad.length ? sum.bad : sum.ok).push(label); ui.redo(); }
                catch (e2) {
                    sum.err.push(label + ' — ' + String((e2 && e2.message) || e2).split('\n')[0].slice(0, 90));
                    if (window._issueLog) { try { window._issueLog({ kind: 'pcb-apv', msg: sum.err[sum.err.length - 1] }); } catch (e3) { /* 무시 */ } }
                    if (/quota|한도|쿨다운|cooldown|429/i.test(String(e2 && e2.message))) { ui.toast('⚠️ ' + _t('AI 한도로 멈췄습니다 — 나머지는 나중에 다시 누르면 이어서 합니다', 'AI quota reached'), 'warning', 8000); break; }
                }
            }
            var L = [_t('승인원에서 읽음 ', 'Read ') + sum.ok.length]; if (sum.bad.length) L.push(_t('확인 필요 ', 'Check ') + sum.bad.length); if (sum.none.length) L.push(_t('승인원 없음 ', 'No document ') + sum.none.length); if (sum.err.length) L.push(_t('못 읽음 ', 'Failed ') + sum.err.length + ' (' + sum.err[0] + ')');
            ui.toast('📄 ' + L.join(' · '), sum.ok.length ? 'success' : 'warning', 9000);
            return sum;
        } catch (e4) { ui.toast('⚠️ ' + String((e4 && e4.message) || e4), 'error', 7000); return sum; }
        finally { running = null; ui.status(''); }
    };
    // 치수를 모르는(어림) 부품 중 승인원에서 읽을 만한 것 — 커넥터·잭·스위치·LED. 이미 읽었거나 확정한 것은 뺀다
    window._pcbApvTargets = function (rows) {
        return rows.filter(function (r) { return !r.ghost && /^\d{6}$/.test(r.p.code) && r.p.src === 'est' && !(r.p.fix && r.p.fix.src === 'apv') && /^\s*(CON|JACK|SWC|LED)\b/i.test(r.p.desc); }).map(function (r) { return window._pcbApvItem(r.p.code, r.p.desc, { conn: r.p.conn, padsOnly: r.p.padsOnly, along: r.p.along }); });
    };

    // ── 5. 도면 보고 확정하는 창 ──
    window._pcbApvShow = function (key, fx, ctx) {
        var old = document.getElementById('pcbapv-overlay'); if (old) old.remove();
        var ov = document.createElement('div'), rd = fx.read || {}, lb = fx.labels || [], url = fx.img ? BACKEND + '/doc/get?folder=' + encodeURIComponent(P.dwgFolder) + '&name=' + encodeURIComponent(fx.img.split('/').pop()) + '&_cb=' + encodeURIComponent(fx.at || '') : '';
        ov.id = 'pcbapv-overlay'; ov.style.cssText = 'position:fixed; inset:0; z-index:9800; pointer-events:none;';
        var fld = function (f, ko, en, v, l) { return '<label style="display:flex; align-items:center; gap:4px; white-space:nowrap;">' + _esc(_t(ko, en)) + ' <input data-av="' + f + '" inputmode="decimal" value="' + _esc(mm(v)) + '" style="width:60px; height:24px; box-sizing:border-box; border:1px solid #ced4da; border-radius:4px; padding:0 5px; text-align:right;">' + (l ? '<span style="color:#888;" title="' + _esc(_t('도면에 적힌 자리', 'On the drawing')) + '">(' + _esc(l) + ')</span>' : '') + '</label>'; };
        ov.innerHTML = '<div id="pcbapv-box" style="pointer-events:all; position:fixed; left:50%; top:5%; transform:translateX(-50%); width:min(1150px,94vw); height:86vh; display:flex; flex-direction:column; background:#fff; border:1px solid #a3d9e0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
            + '<div id="pcbapv-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; padding:13px 18px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d; font-weight:bold; font-size:15px; cursor:grab;"><span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📄 ' + _esc(_t('승인원 도면', 'Approval drawing') + ' — ' + key + ' ' + (fx.name || '')) + '</span><button data-av-act="close" title="' + _esc(_t('닫기', 'Close')) + '" style="flex-shrink:0; background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
            + '<div style="flex-shrink:0; padding:8px 14px; border-bottom:1px solid #dee2e6; font-size:12.5px; color:#333; line-height:1.6;"><div style="display:flex; flex-wrap:wrap; gap:6px 14px; align-items:center;">' + fld('l', '폭', 'Width', fx.l || rd.l, lb[0]) + fld('w', '깊이', 'Depth', fx.w || rd.w, lb[1]) + fld('h', '높이', 'Height', fx.h || rd.h, lb[2])
            + '<button data-av-act="ok" style="height:28px; padding:0 14px; border:none; border-radius:6px; background:#2b8a3e; color:#fff; cursor:pointer; font-weight:600;">' + _esc(_t('도면과 맞음 — 확정', 'Matches — confirm')) + '</button><button data-av-act="zoom" style="height:28px; padding:0 10px; border:1px solid #ced4da; border-radius:6px; background:#fff; cursor:pointer;">🔍 ' + _esc(_t('크게', 'Zoom')) + '</button></div>'
            + (fx.bad || []).map(function (x) { return '<div style="color:#c92a2a;">⛔ ' + _esc(x) + '</div>'; }).join('') + (fx.warn || []).map(function (x) { return '<div style="color:#b26a00;">⚠ ' + _esc(x) + '</div>'; }).join('')
            + '<div style="color:#888; font-size:11.5px;">' + _esc([fx.model ? _t('도면 품번 ', 'Model ') + fx.model : '', fx.doc ? fx.doc.name + ' · ' + fx.doc.page + _t('쪽', 'p') : '', fx.note || ''].filter(Boolean).join(' · ')) + '</div></div>'
            + '<div data-av-img style="flex:1; min-height:0; overflow:auto; background:#f1f3f5; text-align:center;">' + (url ? '<img src="' + _esc(url) + '" style="max-width:100%; max-height:100%;">' : '<div style="padding:24px 10px; color:#999; font-size:12.5px;">' + _esc(_t('저장된 도면 그림이 없습니다', 'No saved drawing')) + '</div>') + '</div></div>';
        document.body.appendChild(ov);
        if (window._makeDraggable) { try { window._makeDraggable('pcbapv-box', 'pcbapv-drag'); } catch (e) { /* 틀 실패가 기능을 막지 않게 */ } }
        if (window._bindClickToFront) { try { window._bindClickToFront('pcbapv-overlay'); } catch (e) { /* 〃 */ } }
        if (window.bringModalToFront) { try { window.bringModalToFront('pcbapv-overlay'); } catch (e) { /* 〃 */ } }
        ov.addEventListener('click', async function (ev) {
            var b = ev.target.closest('[data-av-act]'); if (!b) return; var a = b.getAttribute('data-av-act');
            if (a === 'close') { ov.remove(); return; }
            if (a === 'zoom') { var im = ov.querySelector('[data-av-img] img'); if (im) { var on = im.style.maxWidth === 'none'; im.style.maxWidth = on ? '100%' : 'none'; im.style.maxHeight = on ? '100%' : 'none'; } return; }
            var v = {}, bad = false; ov.querySelectorAll('[data-av]').forEach(function (i) { var x = parseFloat(i.value.replace(',', '.')); if (!(x > 0 && x < 400)) bad = true; v[i.getAttribute('data-av')] = x; });
            if (bad) { ctx.toast(_t('치수는 0보다 큰 숫자(mm)로 적어 주세요', 'Enter sizes as numbers in mm'), 'warning'); return; }
            b.disabled = true;
            try { await window._pcbDimsSave(key, { l: v.l, w: v.w, h: v.h, f: fx.f, name: fx.name, doc: fx.doc, img: fx.img, model: fx.model }); ov.remove(); ctx.toast('✅ ' + key + ' ' + _t('치수를 확정했습니다', 'confirmed'), 'success'); ctx.redo(); }
            catch (e) { b.disabled = false; ctx.toast('⚠️ ' + ((e && e.message) || e), 'error'); }
        });
    };
})();
