// =====================================================================
// 🖨📄 Document 인쇄 쪽 미리보기 · 쪽 맞추기 (2026-12-09 사용자 요청)
//   "브라우저 인쇄를 페이지 영역 미리 보기 기능 — 각 페이지에 맞도록 내용 조절해서 문서를 수정"
//
//  ▸ 미리보기: 화면에서 짐작하지 않고 **진짜 인쇄 사본**(js/04f `_preparePrintTab`)을 만들어 같은 순간 안에서
//    재고 바로 지운다(화면에 안 그려진다). 사본은 화면 문서를 복사한 것이라 화면 줄마다 붙인 번호표
//    (`data-pf-i`)가 그대로 따라온다 → 각 쪽이 시작하는 줄을 화면 문서에 점선으로 표시한다.
//    쪽 나눔 규칙은 인쇄 CSS 와 같게: 표 줄은 안 쪼갠다(styles.css `tr { page-break-inside:avoid }`)·
//    구역 제목은 다음 줄과 같이(아래 print 규칙)·'여기서 새 쪽'은 그 구역 앞에서 나눈다·한 줄이 쪽보다 크면 그 안에서 나뉜다.
//  ▸ 조절(문서마다, 리비전·회차가 있으면 그 문서 통에 `printFit` 으로 저장 — 프로젝트와 같이 저장된다):
//      scale 인쇄 배율(%) · breaks 구역 제목 → '여기서 새 쪽' · fitPhotos 쪽보다 큰 사진·도면을 한 쪽 안으로
//    같은 값이 **실제 Ctrl+P 인쇄에도** 걸린다(beforeprint — js/04f 준비 다음에 돈다, 이 파일이 뒤에 로드).
//  ⚠️ 미리보기는 추정이다 — 글꼴·인쇄 대화상자의 배율/여백을 바꾸면 달라진다(기본: A4 세로·여백 15mm·배율 기본값).
//  끄기: localStorage gantt_doc_print_fit_off=1 (인쇄 조절까지 전부)
// =====================================================================
(function () {
    'use strict';
    if (localStorage.getItem('gantt_doc_print_fit_off') === '1') return;

    var POLICY = window.DOC_PRINT_FIT = window.DOC_PRINT_FIT || {
        pageMm: { w: 210, h: 297, margin: 15 },      // styles.css @page docPortraitPage 와 같아야 한다
        widthSafety: 0.98,                            // js/04f 폭 맞춤과 같은 여유
        heightSafety: 1,                              // 쪽 높이 여유 — 0.985 로 두면 경계에 걸린 칸을 실제보다 일찍 넘겼다(실측, 두 번)
        scales: [100, 95, 90, 85, 80, 75, 70, 65, 60],
        minAutoScale: 60,                             // '쪽 수 줄이기' 가 내려갈 수 있는 바닥
        photoMinPx: 160,                              // 이보다 작은 그림(서명·도장)은 사진 맞춤에서 뺀다
        leadPushPx: 60,                               // 큰 칸의 첫 그림 앞 글이 이 높이 이하면 칸째 다음 쪽으로(크롬 실측 — 면 이름 한 줄)
        viewZoomMin: 0.6,                             // 화면 종이 배율(세로·가로 공통) 바닥 — 더 좁으면 문서 상자가 옆으로 굴러간다
        viewZoomMax: 1.1,                             // 상한 — 1 = 실제 A4 크기(794×1123px)
        zoomSteps: [50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 250],   // 문서 확대·축소(%) — 100 = 실제 A4 크기
        rowMinPx: { 'dev-proposal': 33 },             // 화면에서 한 줄 행 높이를 서식마다 맞춤 — 입력칸 줄 33px · 글만 있는 줄 25px 로 들쭉날쭉했다(2026-12-21 사용자 요청 "행 높이 통일")
        cellPhotoRatio: 0.45,                         // 글 칸에 딸린 첨부(.doc-att-cell) 그림은 한 쪽 높이의 이 비율까지 — 줄이 한 쪽보다 커지면 통째로 다음 쪽으로 밀려 앞쪽이 빈다
        onePageSafety: 0.97,                          // 한 쪽에 맞춤 — 쪽 높이의 이 비율까지(재기와 실제 인쇄의 오차 여유)
        onePageMin: 0.4,                              // 한 쪽에 맞춤이 줄일 수 있는 바닥
        photoFitRatio: 0.85                           // 사진 맞춤 — 한 쪽 높이의 이 비율까지(구역 제목·파일 이름 줄이 같이 들어갈 여유, 0.9 는 경계에 걸렸다)
    };
    var PX_PER_MM = 96 / 25.4;
    var LS_ON = 'gantt_doc_pf_on';
    var _t = function (ko, en) { return (window.currentLang === 'en' && en) ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
    var _toast = function (m, k) { if (window.showToast) window.showToast(m, k || 'info'); };

    var pageW = function () { return (POLICY.pageMm.w - 2 * POLICY.pageMm.margin) * PX_PER_MM * POLICY.widthSafety; };
    var pageH = function () { return (POLICY.pageMm.h - 2 * POLICY.pageMm.margin) * PX_PER_MM * POLICY.heightSafety; };

    var formId = function () { return (window._docState && window._docState.formId) || ''; };
    // 이 문서(지금 회차·모델·리비전)의 인쇄 조절 — 읽기는 만들지 않는다(그리기만 해도 저장이 커지면 안 된다)
    var fitOf = function (create) {
        var id = formId();
        if (!id || !window._docDataOf) return {};
        var d = window._docDataOf(id);
        if (!d) return {};
        if (!d.printFit && create) d.printFit = {};
        return d.printFit || {};
    };
    var scaleOf = function () { var s = +fitOf().scale; return (s >= 30 && s <= 100) ? s : 100; };
    var fitPhotosOn = function () { return fitOf().fitPhotos !== false; };   // 기본 켬
    // 📐 [2026-12-21 사용자 요청 "가로 인쇄는 되는데 기본적으로 페이지 정리는 필요"] 서식이 정한 기본 쪽 정리 —
    //  구역 정의의 print:{ newPage, land, onePage }(데이터, 지금은 개발발의서 js/91). 사람이 칩·⤓ 로 바꾸면
    //  그 문서 통 printFit 에 true/false 로 덮는다(기본과 같아지면 지운다) — 기본이 없는 서식은 예전 그대로.
    var defOf = function () {
        var id = formId(), out = { breaks: {}, land: {}, one: {} };
        var form = (window.DOC_FORMS || []).filter(function (x) { return x && x.id === id; })[0];
        ((form && form.sections) || []).forEach(function (s) {
            var pr = s && s.print;
            if (!pr || !s.title) return;
            // 점검표(kind check)는 구역 하나가 시트 여러 장으로 그려진다 — 시트마다 같은 쪽 정리
            (s.kind === 'check' ? (window.DOC_CHECK_SHEETS || []).map(function (x) { return x.key; }) : [s.title]).forEach(function (t) {
                var k = normK(t);   // secKey 와 같은 모양
                if (pr.newPage) out.breaks[k] = true;
                if (pr.land) out.land[k] = true;
                if (pr.onePage) out.one[k] = true;
            });
        });
        return out;
    };
    // 구역 이름 — 앞의 #·이모지를 뗀다. 이모지는 앱이 나중에 아이콘(<i>)으로 바꿔 글자에서 사라지므로(js/19) 그리는 때마다 이름이 달라졌다
    var normK = function (s) { return String(s || '').replace(/^[^\p{L}\p{N}(\[<]+/u, '').trim(); };
    var mergedOf = function (def, own) {
        var o = {};
        Object.keys(def).forEach(function (k) { o[k] = true; });
        Object.keys(own || {}).forEach(function (k0) { var k = normK(k0); if (own[k0]) o[k] = true; else delete o[k]; });
        return o;
    };
    // 사람의 선택을 적는다 — 기본과 같으면 지운다(기본을 바꿔도 손대지 않은 문서는 따라간다)
    var setOwn = function (name, k, on) {
        var f = fitOf(true), def = defOf()[name] || {};
        f[name] = f[name] || {};
        Object.keys(f[name]).forEach(function (x) { if (x !== k && normK(x) === k) delete f[name][x]; });   // 이모지가 붙은 옛 이름
        if (!!on === !!def[k]) delete f[name][k]; else f[name][k] = !!on;
        if (!Object.keys(f[name]).length) delete f[name];
    };
    var breaksOf = function () { return mergedOf(defOf().breaks, fitOf().breaks); };
    var dirty = function () { try { (window._markNonGanttDirty || window.markUnsavedChanges || function () {})(); } catch (e) {} };
    // 구역 제목 글 — 제목 줄에 붙는 단추(⤓ 새 쪽·▼ 접기) 글은 뺀다(단추가 붙었을 때와 아닐 때 열쇠가 달라졌다 — 설계입력기준서 실측)
    var secKey = function (el) {
        if (el.hasAttribute('data-pf-key')) return normK(el.getAttribute('data-pf-key'));   // 글이 상태 따라 바뀌는 제목(점검표 시트)
        var sp = el.querySelector(':scope > span');
        var t = sp ? sp.textContent : [].map.call(el.childNodes, function (n) {
            return n.nodeType === 3 ? n.textContent : ((n.tagName === 'BUTTON' || (n.classList && n.classList.contains('doc-pf-lab'))) ? '' : n.textContent);
        }).join('');
        return normK(t);
    };
    window._docPrintSecKey = secKey;   // 하네스용

    // ── 인쇄 사본에 조절 걸기 (실제 인쇄·미리보기 재기 공용) ─────────────────────
    var applyToClone = function (clone, scalePct, fitPhotos) {
        if (!clone) return 1;
        clone.querySelectorAll('tr.doc-pf-start').forEach(function (tr) {
            tr.classList.remove('doc-pf-start');
            if (tr.lastElementChild) tr.lastElementChild.removeAttribute('data-pf-lab');
        });
        refitClone(clone);
        var z0 = parseFloat(clone.style.zoom) || 1;
        var w0 = parseFloat(clone.style.width) || pageW();
        var s = (scalePct || 100) / 100;
        if (s < 0.999) {
            // 줄이면 같은 종이 폭에 글이 더 들어가도록 넓게 깔고 줄인다(그냥 줄이면 오른쪽이 빈다)
            clone.style.setProperty('width', (w0 / s) + 'px', 'important');
            clone.style.setProperty('zoom', String(z0 * s), 'important');
        }
        var z = z0 * s;
        // 🔄 가로 구역은 가로 종이 안쪽 폭으로 깐다(사본 폭은 세로 종이 폭이라, 안 넓히면 가로 쪽에서도 좁게 찍힌다)
        clone.querySelectorAll('.doc-pf-land').forEach(function (el) {
            el.style.setProperty('width', (LAND_W() / z) + 'px', 'important');
            el.style.setProperty('max-width', 'none', 'important');
            el.style.setProperty('box-sizing', 'border-box', 'important');
        });
        fitOnePage(clone, z);
        if (fitPhotos) {
            var maxH = pageH() * POLICY.photoFitRatio / z;   // 사본 CSS px 로 — 줄인 만큼 더 커도 된다
            var maxHL = LAND_H() * POLICY.photoFitRatio / z;  // 가로 구역은 가로 쪽 높이로
            clone.querySelectorAll('#doc-page-body .doc-sec-wrap img').forEach(function (im) {
                // 서명 칸은 건드리지 않는다. 막 복사된 사본 그림은 아직 원래 크기를 모를 수 있어 크기로 거르지 않는다 —
                // 높이 상한(max-height)은 작은 그림을 키우지 않으니 다 걸어도 된다.
                if (im.closest('[data-sign-of]')) return;
                // 도면 위 라벨 핀 그림(js/67 부착 위치)은 고른 폭(px)이 크기다 — width:auto 로 풀면 원래 크기로 커져 도면을 덮었다
                if (im.closest('[data-attach-mark-wrap]')) return;
                if (im.complete && im.naturalHeight && im.naturalHeight < POLICY.photoMinPx) return;
                im.style.setProperty('max-height', ((im.closest('.doc-pf-land') ? maxHL : maxH) * (im.closest('.doc-att-cell') ? POLICY.cellPhotoRatio / POLICY.photoFitRatio : 1)) + 'px', 'important');
                im.style.setProperty('width', 'auto', 'important');
                im.style.setProperty('max-width', '100%', 'important');
                im.style.setProperty('object-fit', 'contain', 'important');
            });
        }
        return z;
    };

    // 📐 한 쪽에 맞춤(서식 print.onePage) — 그 구역부터 다음 '새 쪽' 구역 앞까지를 종이 한 장(가로 구역이면 가로 종이)에 들어가게
    //  줄인다(엑셀 원본 시트의 '한 페이지에 맞춤'과 같은 뜻). 넓은 표(개발발의서 4번 min-width 980px)는 종이 폭까지 넓혀 깔고 줄여서
    //  오른쪽이 잘리지 않는다. 한 장에 다 들어가니 rowspan 큰 표가 쪽 사이에서 크롬 배치로 늘어지는 일(실측 4번 표 3쪽)도 없다.
    //  ⚠️ 인쇄 규칙이 얹힌 배치에서 재야 맞다 — 미리보기(measure)는 이미 얹혀 있고, 실제 인쇄는 beforeprint 가 잠깐 얹는다.
    var oneBlockOf = function (sec) {
        var els = [sec];
        for (var n = sec.nextElementSibling; n; n = n.nextElementSibling) {
            if (n.classList.contains('doc-sec') && (n.classList.contains('doc-pf-break') || n.classList.contains('doc-pf-one'))) break;
            els.push(n);
        }
        return els;
    };
    // js/04f 는 사본 전체 폭을 재서 넓으면 **문서 전체**를 줄인다 — 넓은 표(4번 min-width 980px)가 한 쪽 맞춤 묶음 안에 있으면
    //  그 묶음은 여기서 따로 맞추므로, 그 묶음을 빼고 다시 잰다(안 빼면 세로 쪽 글까지 0.68배로 작아졌다 — 실측)
    var refitClone = function (clone) {
        var blocks = [];
        clone.querySelectorAll('.doc-sec.doc-pf-one').forEach(function (sec) { blocks = blocks.concat(oneBlockOf(sec)); });
        if (!blocks.length) return;
        var keep = blocks.map(function (el) { return el.style.getPropertyValue('display'); });
        blocks.forEach(function (el) { el.style.setProperty('display', 'none', 'important'); });
        var pw = pageW();
        clone.style.removeProperty('zoom');
        clone.style.setProperty('width', pw + 'px', 'important');
        var sw = Math.max(clone.scrollWidth, clone.getBoundingClientRect().width);
        if (sw > pw + 1) { clone.style.setProperty('width', sw + 'px', 'important'); clone.style.setProperty('zoom', String(pw / sw), 'important'); }
        else clone.style.removeProperty('width');
        blocks.forEach(function (el, i) { if (keep[i]) el.style.setProperty('display', keep[i]); else el.style.removeProperty('display'); });
    };
    var fitOnePage = function (clone, z) {
        clone.querySelectorAll('.doc-sec.doc-pf-one').forEach(function (sec) {
            var els = oneBlockOf(sec);
            var land = sec.classList.contains('doc-pf-land');
            var PW = land ? LAND_W() : pageW(), PH = (land ? LAND_H() : pageH()) * POLICY.onePageSafety;
            els.forEach(function (el) {
                el.classList.add('doc-pf-tight');   // 줄 여백을 줄인 인쇄 규칙(아래 ensureStyle) — 입력칸 높이가 줄마다 붙어 표가 길었다
                el.querySelectorAll('.doc-xl-wrap').forEach(function (w) { w.style.setProperty('overflow', 'visible', 'important'); });
                // 인쇄 규칙의 table-layout:auto 는 입력칸 열(성명·소속)을 글자보다 좁게 눌러 이름이 잘렸다(실측) — 열 폭을 정한 표(fixed)는 그 폭대로
                el.querySelectorAll('table.doc-t').forEach(function (tb) { if (tb.style.tableLayout === 'fixed') tb.style.setProperty('table-layout', 'fixed', 'important'); });
            });
            var put = function (f) {
                els.forEach(function (el) {
                    el.style.setProperty('width', (PW / (z * f)) + 'px', 'important');
                    el.style.setProperty('max-width', 'none', 'important');
                    el.style.setProperty('box-sizing', 'border-box', 'important');
                    if (f < 0.999) el.style.setProperty('zoom', String(f), 'important'); else el.style.removeProperty('zoom');
                });
            };
            // 이 묶음이 문서의 첫 구역이면 위의 문서 제목(개발발의서)도 같은 쪽에 든다 — 높이에 넣는다
            var firstSec = clone.querySelector('.doc-sec');
            var head = firstSec === sec ? (sec.parentElement && sec.parentElement.firstElementChild) : null;
            var size = function () {
                var t = Infinity, b = -Infinity, l = Infinity, r = -Infinity;
                els.forEach(function (el) {
                    var q = el.getBoundingClientRect();
                    if (!q.height && !q.width) return;
                    t = Math.min(t, q.top); b = Math.max(b, q.bottom); l = Math.min(l, q.left); r = Math.max(r, q.right);
                    el.querySelectorAll('table').forEach(function (tb) { var w = tb.getBoundingClientRect(); if (w.width) r = Math.max(r, w.right); });
                });
                if (head && head !== sec) { var hq = head.getBoundingClientRect(); if (hq.height) t = Math.min(t, hq.top); }
                return { h: b - t, w: r - l };
            };
            // 새 쪽 맨 위에도 크롬은 구역 제목의 위 여백을 그대로 둔다(미리보기 measure 와 같은 규칙) — 그만큼 덜 쓴다
            var mt = parseFloat(getComputedStyle(sec).marginTop) || 0;
            var fits = function (f) { put(f); var m = size(); return !(m.h > 0) || (m.h + mt * z * f <= PH && m.w <= PW + 1); };
            if (fits(1)) { put(1); return; }
            // 들어가는 가장 큰 배율 — 줄이면 폭이 넓어져 줄바꿈이 줄고 높이도 같이 줄므로 한 번 계산으로는 지나치게 작아졌다(실측) → 반 나누기
            var lo = POLICY.onePageMin, hi = 1;
            if (!fits(lo)) { put(lo); return; }
            for (var it = 0; it < 8; it++) { var mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
            put(lo);
            if (window.__pfOneLog) window.__pfOneLog.push(secKey(sec) + ' ×' + lo.toFixed(3));
        });
    };

    // 실제 인쇄 — js/04f 의 beforeprint(사본 준비) 다음에 돈다
    window.addEventListener('beforeprint', function () {
        try {
            if (!document.body.classList.contains('printing-tab-document')) return;
            var pa = document.getElementById('tab-print-area');
            ensureStyle();   // '새 쪽' 인쇄 규칙이 든 style — 미리보기를 한 번도 안 켠 화면엔 아직 없다
            if (pa) unwrap(pa);   // 화면 종이 틀(.doc-sheet)은 인쇄에 없다
            applyBreaks(pa && pa.firstElementChild);
            document.body.classList.toggle('doc-pf-has-land', !!(pa && pa.querySelector('.doc-pf-land')));
            // 한 쪽에 맞춤은 인쇄 배치로 재야 한다 — 그 구역이 있을 때만 인쇄 규칙을 잠깐 얹고(미리보기 measure 와 같은 방법) 재고 뗀다
            var tmp = null, hasOne = !!(pa && pa.querySelector('.doc-pf-one'));
            if (hasOne) {
                tmp = document.createElement('style');
                tmp.textContent = printRulesText();
                document.head.appendChild(tmp);
                pa.classList.add('doc-pf-measure');
                var pw = (POLICY.pageMm.w - 2 * POLICY.pageMm.margin) * PX_PER_MM;
                ['position:fixed', 'left:-99999px', 'top:0', 'display:block', 'width:' + pw + 'px', 'max-width:' + pw + 'px', 'margin:0', 'padding:0']
                    .forEach(function (d) { var i = d.indexOf(':'); pa.style.setProperty(d.slice(0, i), d.slice(i + 1), 'important'); });
            }
            try { applyToClone(pa && pa.firstElementChild, scaleOf(), fitPhotosOn()); }
            finally { if (tmp) { tmp.remove(); pa.classList.remove('doc-pf-measure'); pa.style.cssText = ''; } }
        } catch (e) { console.warn('[doc-print-fit] 인쇄 조절 실패 — 기본 인쇄', e); }
    });

    window.addEventListener('afterprint', function () { document.body.classList.remove('doc-pf-has-land'); });

    // ── 재기 ──────────────────────────────────────────────────────────────
    // 화면 문서의 '쪽 나눔 단위'에 번호표 — 구역 제목·표 줄·그 밖의 덩어리(화면 전용은 뺀다)
    var markUnits = function (paper) {
        var list = unitsOf(paper);
        list.forEach(function (el, i) { el.setAttribute('data-pf-i', String(i)); });
        return list;
    };
    var unitsOf = function (paper) {
        var list = [];
        var skip = function (el) { return !!el.closest('.doc-noprint, .doc-src, .doc-pf-bar, .doc-pf-mark'); };
        var walk = function (el) {
            [].forEach.call(el.children, function (c) {
                if (skip(c)) return;
                var tag = c.tagName;
                if (tag === 'COLGROUP' || tag === 'COL' || tag === 'STYLE' || tag === 'SCRIPT') return;   // 내용이 아니다(열 폭 정의가 표 전체 높이로 잡혔다)
                if (c.classList.contains('doc-sec') || tag === 'TR') { list.push(c); return; }
                if (tag === 'TABLE' || tag === 'TBODY' || tag === 'THEAD' || c.classList.contains('doc-sec-wrap')) { walk(c); return; }
                if (c.querySelector && c.querySelector('table.doc-t, .doc-sec')) { walk(c); return; }
                list.push(c);
            });
        };
        walk(paper);
        return list;
    };
    // 쪽 나눔 자리의 열쇠 — 구역 제목은 제목 글, 표 줄은 '그 앞 구역 제목#몇 번째 줄'(문서를 다시 그려도 같다).
    //  화면 문서와 인쇄 사본에서 같은 값이 나와야 한다(사본은 화면 DOM 의 복사라 순서가 같다).
    var keysOf = function (root) {
        var sec = '', n = 0, out = [];
        unitsOf(root).forEach(function (el) {
            if (el.classList.contains('doc-sec')) { sec = secKey(el); n = 0; out.push({ el: el, key: 's:' + sec, sec: true }); }
            else if (el.tagName === 'TR') { n++; out.push({ el: el, key: 'r:' + sec + '#' + n }); }
        });
        return out;
    };
    var rowBreaksOf = function () { return fitOf().rowBreaks || {}; };
    // 저장된 '여기서 새 쪽'(구역·표 줄)을 문서(화면 또는 인쇄 사본)에 건다 — 실제 Ctrl+P 에서도 듣게 인쇄 직전 사본에도 건다
    //  (예전엔 미리보기를 켠 동안 화면 문서에만 붙어, 미리보기를 끈 채 인쇄하면 구역 '새 쪽'이 빠질 수 있었다)
    var applyBreaks = function (root) {
        if (!root) return;
        var br = breaksOf(), rb = rowBreaksOf(), land = landOf(), one = defOf().one;
        root.querySelectorAll('.doc-pf-land').forEach(function (el) { el.classList.remove('doc-pf-land'); });
        root.querySelectorAll('.doc-pf-one').forEach(function (el) { el.classList.remove('doc-pf-one'); });
        keysOf(root).forEach(function (u) {
            var on = u.sec ? !!br[u.key.slice(2)] : !!rb[u.key.slice(2)];
            u.el.classList.toggle('doc-pf-break', on);
            // 🔄 가로 인쇄 구역 — 제목과 그 뒤 내용 상자(다음 구역 제목 앞까지)에 이름 붙은 쪽(page: docLandPage)
            if (u.sec && one[u.key.slice(2)]) u.el.classList.add('doc-pf-one');
            if (u.sec && land[u.key.slice(2)]) {
                u.el.classList.add('doc-pf-land');
                for (var n = u.el.nextElementSibling; n && !n.classList.contains('doc-sec'); n = n.nextElementSibling) n.classList.add('doc-pf-land');
            }
        });
    };
    // 🔄 [2026-12-09 사용자 요청 "페이지를 가로·세로 인쇄로 설정 — 쪽 나누기 점선에 칩"] 구역 단위 가로 인쇄 —
    //  크롬은 이름 붙은 쪽(@page docLandPage { size: A4 landscape })을 섞어 찍고 그 쪽에선 가로 폭으로 다시 배치한다(실측).
    //  표 줄 하나만 가로로는 못 한다(page 속성은 블록 상자에만 듣는다) → 그 쪽이 시작하는 구역 전체가 가로.
    var landOf = function () { return mergedOf(defOf().land, fitOf().land); };
    var LAND_W = function () { return (POLICY.pageMm.h - 2 * POLICY.pageMm.margin) * PX_PER_MM * POLICY.widthSafety; };
    var LAND_H = function () { return (POLICY.pageMm.w - 2 * POLICY.pageMm.margin) * PX_PER_MM * POLICY.heightSafety; };
    window._docPrintFitLand = function (k) {
        setOwn('land', k, !landOf()[k]);
        dirty(); paint();
    };
    var MEASURE_CSS = '#tab-print-area.doc-pf-measure .doc-noprint, #tab-print-area.doc-pf-measure .doc-src,'
        + ' #tab-print-area.doc-pf-measure .doc-pf-bar, #tab-print-area.doc-pf-measure .doc-pf-mark { display:none !important; }'
        + ' #tab-print-area.doc-pf-measure .doc-sec-wrap { display:block !important; }'
        + ' #tab-print-area.doc-pf-measure .doc-paper { box-shadow:none !important; border:none !important; max-width:none !important; margin:0 !important; padding:0 !important; }'
        + ' #tab-print-area.doc-pf-measure #doc-page-body, #tab-print-area.doc-pf-measure .concept-section { padding:0 !important; margin:0 !important; border:none !important; }';
    var ensureStyle = function () {
        if (document.getElementById('doc-pf-style')) return;
        var st = document.createElement('style');
        st.id = 'doc-pf-style';
        st.textContent = MEASURE_CSS
            + ' #doc-page-body .doc-pf-bar { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:4px 0 8px; padding:6px 10px;'
            + '   border:1px dashed #e8590c; border-radius:6px; background:#fff9f2; font-size:12px; color:#495057; }'
            + ' #doc-page-body .doc-pf-bar b { color:#c2410c; }'
            + ' #doc-page-body .doc-pf-bar select, #doc-page-body .doc-pf-bar button { height:22px; font-size:11.5px; }'
            + ' #doc-page-body .doc-pf-mark { display:flex; align-items:center; gap:6px; margin:6px 0 4px; color:#c2410c; font-size:11px; font-weight:600; }'
            + ' #doc-page-body .doc-pf-mark::before, #doc-page-body .doc-pf-mark::after { content:""; flex:1; border-top:2px dashed #e8590c; }'
            // ⚠️ 줄 표시는 **화면에서만** — 인쇄 사본이 화면 줄을 복사해 '▼ 2쪽' 글과 점선이 종이에 찍혔다(실측, 쪽이 한 장씩 밀림)
            + ' @media screen { #doc-page-body tr.doc-pf-start > td { border-top:2px dashed #e8590c !important; }'
            // 표시 글은 줄 **오른쪽 끝** — 왼쪽 라벨 칸('Lv' 같은 항목 이름)을 가렸다
            + ' #doc-page-body tr.doc-pf-start > td:last-child { position:relative; }'
            + ' #doc-page-body tr.doc-pf-start > td:last-child > .doc-pf-tagw { position:absolute; right:-2px; top:-10px; display:flex; align-items:center; gap:4px; z-index:4; } }'
            // 꼬리표는 끌 수 있는 진짜 요소(예전엔 ::after 글자라 잡을 수 없었다) — 끌어서 쪽 시작 줄을 옮긴다
            + ' #doc-page-body .doc-pf-lab { background:#fff9f2; color:#c2410c; font-size:11px; font-weight:600; padding:0 6px; line-height:18px;'
            + '   border:1px solid #e8590c; border-radius:6px; white-space:nowrap; z-index:4; cursor:grab; user-select:none; }'
            + ' #doc-page-body .doc-pf-lab.man { background:#e8590c; color:#fff; }'
            + ' #doc-page-body .doc-pf-mark { cursor:grab; user-select:none; }'
            + ' #doc-page-body .doc-pf-mark > .doc-pf-tagw > .doc-pf-lab, #doc-page-body .doc-pf-tagw > .doc-pf-lab { position:static; }'
            + ' #doc-page-body.doc-pf-dragging, #doc-page-body.doc-pf-dragging * { cursor:grabbing !important; }'
            + ' #doc-page-body .doc-pf-drop > td { box-shadow:inset 0 3px 0 #e8590c; }'
            + ' #doc-page-body .doc-sec.doc-pf-drop { box-shadow:0 -3px 0 #e8590c; }'
            + ' #doc-page-body .doc-pf-drop.no > td, #doc-page-body .doc-sec.doc-pf-drop.no { box-shadow:inset 0 3px 0 #adb5bd; }'
            + ' #doc-page-body .doc-pf-brk { margin-left:6px; height:22px; font-size:11px; border:1px solid #ced4da; border-radius:4px; background:#fff; color:#495057; cursor:pointer; }'
            + ' #doc-page-body .doc-pf-brk.doc-pf-brk-in { margin-left:auto; margin-right:-2px; }'
            + ' #doc-page-body .doc-pf-brk.on { border-color:#e8590c; color:#c2410c; background:#fff4e6; font-weight:600; opacity:1 !important; }'
            + ' #doc-page-body .doc-pf-over { color:#c2410c; font-size:11px; margin:2px 0; }'
            + ' #doc-page-body .doc-pf-or { margin-left:4px; height:18px; line-height:16px; padding:0 6px; font-size:10.5px; font-weight:600; border-radius:9px;'
            + '   border:1px solid #e8590c; background:#fff; color:#c2410c; cursor:pointer; vertical-align:middle; }'
            + ' #doc-page-body .doc-pf-or.on { background:#c2410c; color:#fff; }'
            + ' #doc-page-body .doc-pf-tagw { white-space:nowrap; }'
            // 📄 [2026-12-23 사용자 요청 "일반 워드 프로그램처럼 세로와 같은 비율로"] 가로 쪽이 있는 문서 = 따로 떨어진 종이들(landView)
            + ' @media screen { #tab-document #doc-page-body .doc-desk .doc-paper.doc-sheets { background:none !important; border:none !important; box-shadow:none !important;'
            + '   padding:0 !important; max-width:none !important; width:var(--pg-col) !important; min-width:0; }'
            + ' #tab-document #doc-page-body.doc-has-memo .doc-desk:has(> .doc-sheets) { grid-template-columns:var(--pg-col) 224px !important; }'
            + ' #tab-document #doc-page-body.doc-has-outline .doc-desk:has(> .doc-sheets) { grid-template-columns:176px var(--pg-col) !important; }'
            + ' #tab-document #doc-page-body.doc-has-memo.doc-has-outline .doc-desk:has(> .doc-sheets) { grid-template-columns:176px var(--pg-col) 224px !important; }'
            + ' #tab-document .doc-sheet { zoom:var(--sz); width:var(--sw); min-height:var(--sh); padding:var(--sp); margin:0 auto calc(20px / var(--sz)); box-sizing:border-box; position:relative;'
            + '   background:#fff; border:1px solid #d5d9dd; box-shadow:0 2px 8px rgba(0,0,0,.14); }'
            + ' #tab-document .doc-sheet > .doc-sec:first-child { margin-top:0 !important; }'
            + ' #tab-document .doc-sheet::before { content:attr(data-sheet-label); position:absolute; top:0; right:0; padding:.2em .8em;'
            + '   font-size:calc(11px / var(--sz)); font-weight:600; color:#868e96; }'
            // 한 장에 맞춰 줄이는 종이 — 줄 높이를 촘촘하게(같은 높이로) 해서 글자를 덜 줄인다
            + ' #tab-document .doc-sheet.doc-sheet-fit { --doc-row-h:24px !important; }'
            + ' #tab-document .doc-sheet.doc-sheet-fit table.doc-t td, #tab-document .doc-sheet.doc-sheet-fit table.doc-t th { padding-top:1px !important; padding-bottom:1px !important; line-height:1.25 !important; }'
            + ' #tab-document .doc-sheet.doc-sheet-fit .doc-in { padding-top:0 !important; padding-bottom:0 !important; min-height:0 !important; line-height:1.25 !important; } }'
            + ' @media screen { #tab-document .doc-paper[data-row-h] table.doc-t td, #tab-document .doc-paper[data-row-h] table.doc-t th { height:var(--doc-row-h); box-sizing:border-box; }'
            // 날짜 칸의 달력 단추(28px)가 그 줄만 37px 로 키웠다 — 입력칸 높이에 맞춘다
            + ' #tab-document .doc-paper[data-row-h] .doc-date-wrap .ms-cal-btn { height:24px !important; min-height:0 !important; padding-top:0 !important; padding-bottom:0 !important; } }'
            + ' @media print { .doc-sheet { display:contents !important; } }'
            // 🔎 확대·축소 — 가로 쪽이 없는 문서는 종이 한 장을 통째로(폭을 정해 두고 zoom — 안 정하면 글만 커지고 종이는 그대로라 줄이 바뀐다)
            + ' @media screen { #tab-document #doc-page-body .doc-desk .doc-paper.doc-zoomed { zoom:var(--pz); width:var(--pw) !important; max-width:none !important; min-width:0; }'
            + ' #tab-document #doc-page-body.doc-has-memo .doc-desk:has(> .doc-zoomed) { grid-template-columns:var(--pg-col) 224px !important; }'
            + ' #tab-document #doc-page-body.doc-has-outline .doc-desk:has(> .doc-zoomed) { grid-template-columns:176px var(--pg-col) !important; }'
            + ' #tab-document #doc-page-body.doc-has-memo.doc-has-outline .doc-desk:has(> .doc-zoomed) { grid-template-columns:176px var(--pg-col) 224px !important; } }'
            + ' .doc-zoom-bar { position:absolute; right:22px; bottom:12px; z-index:20; display:flex; align-items:center; gap:2px; padding:3px; background:#fff;'
            + '   border:1px solid var(--ui-cell-line, #cfe3e5); border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,.16); }'
            + ' .doc-zoom-bar button { width:26px; height:24px; padding:0; border:0; border-radius:4px; background:none; color:var(--ui-accent, #00707d); font-size:15px; line-height:24px; cursor:pointer; }'
            + ' .doc-zoom-bar button:hover { background:var(--modal-hdr-bg, #e0f5f7); }'
            + ' .doc-zoom-bar select { height:24px; border:0; background:none; font-size:12px; color:#333; cursor:pointer; }'
            + ' @media print { .doc-zoom-bar { display:none !important; } }'
            + ' #doc-page-body .doc-or-btn { margin-left:auto; height:22px; font-size:11px; border:1px solid #ced4da; border-radius:4px; background:#fff; color:#495057; cursor:pointer; white-space:nowrap; }'
            + ' #doc-page-body .doc-or-btn.on { border-color:var(--ui-accent, #00707d); color:var(--ui-accent, #00707d); }'
            + ' #doc-page-body .doc-or-btn ~ .doc-pf-brk-in { margin-left:0; }'
            + ' @page docLandPage { size: A4 landscape; margin: 15mm; }'
            + ' @media print { #tab-print-area .doc-pf-land { page: docLandPage; }'
            // 가로 구역은 세로 종이 폭보다 넓게 깔리는데 문서 상자(overflow:auto)가 그 폭에서 잘랐다(실측: 가로 쪽 오른쪽 1/3 잘림)
            + '   #tab-print-area #doc-page-body, #tab-print-area .doc-xl-wrap { overflow:visible !important; }'
            + '   #tab-print-area .doc-pf-tight table.doc-t td, #tab-print-area .doc-pf-tight table.doc-t th { padding-top:1px !important; padding-bottom:1px !important; line-height:1.25 !important; }'
            + '   #tab-print-area .doc-pf-tight .doc-in { padding-top:0 !important; padding-bottom:0 !important; min-height:0 !important; height:auto !important; line-height:1.25 !important; }'
            // 인쇄 상자가 position:absolute(styles.css)면 크롬이 그 안의 이름 붙은 쪽(가로)을 무시한다(실측 — 가로 0장) → 가로 구역이 있을 때만 일반 배치로
            + '   body.tab-printing-mode.doc-pf-has-land #tab-print-area { position:static !important; }'
            // 그렇게 일반 배치로 두면 마지막 칸의 아래 여백이 빈 쪽 하나를 더 만든다(실측 모델명세서 12쪽 = 빈 마지막 쪽) → 끝 여백을 없앤다
            + '   body.tab-printing-mode.doc-pf-has-land #tab-print-area .doc-paper > :last-child, body.tab-printing-mode.doc-pf-has-land #tab-print-area .doc-paper > :last-child * { margin-bottom:0 !important; padding-bottom:0 !important; }'
            + '   #tab-print-area .doc-sec.doc-pf-break, #tab-print-area tr.doc-pf-break { break-before:page; page-break-before:always; }'
            + '   #tab-print-area .doc-sec { break-after:avoid; page-break-after:avoid; } }';
        document.head.appendChild(st);
    };

    // 인쇄 전용 규칙(@media print)을 **재는 동안만** 화면 규칙으로 얹는다 — 인쇄에선 칸 글이 줄바꿈되고 여백이 달라
    //  안 얹으면 한 쪽에 들어가는 줄 수가 크게 틀렸다(실측: 미리보기 40줄 vs 실제 28줄). 재기는 한 번의 동기 실행이라 화면엔 안 그려진다.
    var printRulesText = function () {
        var out = [];
        var take = function (rules, inPrint) {
            [].forEach.call(rules || [], function (r) {
                if (r.type === 4 /* MEDIA */) {
                    var mt = String((r.media && r.media.mediaText) || '').toLowerCase();
                    var isPrint = /\bprint\b/.test(mt) && !/not\s+print/.test(mt);
                    take(r.cssRules, inPrint || isPrint);
                } else if (inPrint && r.type === 1 /* STYLE */) out.push(r.cssText);
            });
        };
        [].forEach.call(document.styleSheets, function (ss) { try { take(ss.cssRules, false); } catch (e) { /* 다른 출처 시트 */ } });
        return out.join(String.fromCharCode(10));
    };

    // 사본을 만들어 재고 지운다 → { pages, starts:[{i, label}], over:[{i, pages}] }
    var measure = function (scalePct, fitPhotos) {
        var body = document.getElementById('doc-page-body');
        var paper = body && body.querySelector('.doc-paper');
        if (!paper || !window._preparePrintTab) return null;
        ensureStyle();
        var units = markUnits(paper);
        // 새 쪽 표시도 사본에 같이 가도록 화면 구역 제목에 붙여 둔다(사본은 화면 DOM 의 복사)
        applyBreaks(paper);
        var res = null, measStyle = null;
        try {
            window._preparePrintTab('tab-document');
            var pa = document.getElementById('tab-print-area');
            var clone = pa && pa.firstElementChild;
            if (!clone) return null;
            unwrap(clone);   // 화면 종이 틀(.doc-sheet)은 인쇄에 없다
            pa.classList.add('doc-pf-measure');
            // 종이 안쪽 폭(A4 210mm − 여백) 그대로 — 안 주면 고정 위치 상자가 내용 폭으로 줄어 글이 덜 꺾였다
            var paperW = (POLICY.pageMm.w - 2 * POLICY.pageMm.margin) * PX_PER_MM;
            measStyle = document.createElement('style');
            measStyle.textContent = printRulesText();
            document.head.appendChild(measStyle);
            // ⚠️ 인쇄 규칙이 인쇄 상자 폭을 !important 로 정한다(화면 폭 1340px 로 깔렸다) — 재는 동안은 종이 폭을 이겨야 한다
            ['position:fixed', 'left:-99999px', 'top:0', 'display:block', 'width:' + paperW + 'px', 'max-width:' + paperW + 'px', 'margin:0', 'padding:0']
                .forEach(function (d) { var i = d.indexOf(':'); pa.style.setProperty(d.slice(0, i), d.slice(i + 1), 'important'); });
            var z = applyToClone(clone, scalePct, fitPhotos);
            // 사본 안 'vh' 는 인쇄에선 **종이 높이** 기준인데 재는 동안엔 모니터 높이라 그림 크기가 달랐다
            //  (부착 위치 도면 max-height:70vh — 실측 미리보기 4쪽 vs 인쇄 5쪽). 재는 사본에서만 종이 높이 px 로 바꾼다.
            var vhPx = (POLICY.pageMm.h - 2 * POLICY.pageMm.margin) * PX_PER_MM / 100;
            var vhPxL = (POLICY.pageMm.w - 2 * POLICY.pageMm.margin) * PX_PER_MM / 100;   // 가로 쪽의 vh = 가로 종이 높이
            clone.querySelectorAll('[style*="vh"]').forEach(function (el) {
                var st0 = el.getAttribute('style') || '', vp = el.closest('.doc-pf-land') ? vhPxL : vhPx;
                el.setAttribute('style', st0.replace(/(\d+(?:\.\d+)?)vh\b/g, function (m0, n) { return (parseFloat(n) * vp) + 'px'; }));
            });
            var HP = pageH(), HL = LAND_H(), H = HP;   // 쪽 높이 — 가로 구역의 쪽은 가로 종이 높이(newPage 가 바꾼다)
            var top0 = clone.getBoundingClientRect().top;
            var items = [];
            clone.querySelectorAll('[data-pf-i]').forEach(function (el) {
                var r = el.getBoundingClientRect();
                if (!r.height) return;
                items.push({ i: +el.getAttribute('data-pf-i'), top: r.top - top0, bot: r.bottom - top0, el: el,
                             sec: el.classList.contains('doc-sec'), brk: el.classList.contains('doc-pf-break'),
                             land: !!el.closest('.doc-pf-land') });
            });
            items.sort(function (a, b) { return a.top - b.top; });
            if (items.length && items[0].land) H = HL;
            // 문서 CSS 가 정한 강제 쪽 나눔(break-before/after: page — 체크시트마다 새 쪽 등)을 따른다.
            //  인쇄 규칙을 얹은 상태라 계산된 스타일에 그대로 보인다. 자리 = 그 요소의 위(before)/아래(after).
            var forced = [];
            [].forEach.call(clone.querySelectorAll('*'), function (el) {
                var cs = getComputedStyle(el);
                var bb = cs.breakBefore || cs.pageBreakBefore, ba = cs.breakAfter || cs.pageBreakAfter;
                var isP = function (v) { return v === 'page' || v === 'always' || v === 'left' || v === 'right' || v === 'recto' || v === 'verso'; };
                if (!isP(bb) && !isP(ba)) return;
                var rr = el.getBoundingClientRect();
                if (!rr.height && !rr.width) return;
                if (isP(bb)) forced.push(rr.top - top0);
                if (isP(ba)) forced.push(rr.bottom - top0);
            });
            // '안 쪼갬'(break-inside: avoid) 덩어리 — 한 쪽에 들어가면 크롬은 통째로 다음 쪽으로 옮긴다(표 줄 밖의 표·상자)
            var keeps = [], spanOver = [];
            [].forEach.call(clone.querySelectorAll('table, div, section, figure'), function (el) {
                var cs = getComputedStyle(el), bi = cs.breakInside || cs.pageBreakInside;
                if (bi !== 'avoid' && bi !== 'avoid-page') return;
                var rr = el.getBoundingClientRect();
                if (rr.height > 4 && rr.height <= H) keeps.push({ top: rr.top - top0, bot: rr.bottom - top0 });
            });
            // 칸 합치기(rowspan)로 묶인 줄들 — 크롬은 그 묶음 가운데서 쪽을 나누지 않는다(체크시트 항목 묶음, 실측)
            [].forEach.call(clone.querySelectorAll('table'), function (tb) {
                var rows = [].slice.call(tb.rows || []), end = -1, start = -1;
                rows.forEach(function (tr, ri) {
                    [].forEach.call(tr.cells, function (td) { if (td.rowSpan > 1) { if (end < ri) start = ri; end = Math.max(end, ri + td.rowSpan - 1); } });
                    if (ri === end && start >= 0 && end > start) {
                        var a = rows[start].getBoundingClientRect(), b = rows[end].getBoundingClientRect();
                        if (b.bottom - a.top <= H && b.bottom > a.top) keeps.push({ top: a.top - top0, bot: b.bottom - top0 });
                        // 합친 칸이 한 쪽보다 크면 크롬은 쪽을 이상하게 나눈다(빈 쪽이 생긴 실측 — 개발발의서 4번 표) → 근사로 알린다
                        else if (b.bottom - a.top > H) {
                            var f = rows[start].querySelector('[data-pf-i]') || rows[start];
                            spanOver.push({ i: +(rows[start].getAttribute('data-pf-i') || (f.getAttribute && f.getAttribute('data-pf-i')) || -1) });
                        }
                        start = -1;
                    }
                });
            });
            forced.sort(function (a, b) { return a - b; });
            var fi = 0;
            var starts = [], over = [], pgStart = items.length ? items[0].top : 0, pages = 1, prev = null, prevPage = 1;
            // 표시 글은 끝과 시작을 둘 다 적는다 — '▼ 2쪽' 하나로는 그 선이 2쪽의 시작인지 끝인지 헷갈렸다(2026-12-09 사용자 지적)
            var lands = [];   // 쪽마다 가로인가(1쪽부터) — 화면 칩·쪽 수 글에 쓴다
            lands[1] = !!(items.length && items[0].land);
            var newPage = function (it, at) { pgStart = at; pages++; H = it.land ? HL : HP; lands[pages] = !!it.land;
                starts.push({ i: it.i, page: pages, label: '▲ ' + (pages - 1) + _t('쪽 끝', 'p end') + '  ·  ' + pages + _t('쪽 시작', 'p start') + ' ▼' }); };
            // 큰 칸 안에서 쪼개지 않는 조각 = 그림·안쪽 표의 맨 아래 줄. 그림이 inline-block 틀(도면+핀) 안에 있으면 그 틀째가
            //  한 조각이고, 틀 안에 떠 있는 그림(absolute — 도면 위 라벨 핀)은 따로 세지 않는다(2026-12-09 라벨사양서 실측).
            var atomsOf = function (cell) {
                var seen = [], out = [];
                [].forEach.call(cell.querySelectorAll('img, tr'), function (el) {
                    if (el.tagName === 'TR') { if (el.querySelector('tr')) return; }
                    else {
                        var floating = false, atom = el;
                        for (var a = el; a && a !== cell; a = a.parentElement) {
                            var csA = getComputedStyle(a);
                            if (csA.position === 'absolute' || csA.position === 'fixed') floating = true;
                            if (a !== el && /^inline-(block|flex|grid|table)$/.test(csA.display)) { atom = a; floating = false; }
                        }
                        if (floating) return;   // 틀 안에 떠 있는 그림(핀)은 그 틀의 일부
                        el = atom;
                    }
                    if (seen.indexOf(el) >= 0) return;
                    seen.push(el);
                    var rr = el.getBoundingClientRect();
                    if (rr.bottom > rr.top) out.push({ top: rr.top - top0, bot: rr.bottom - top0 });
                });
                return out.sort(function (a, b) { return a.top - b.top; });
            };
            items.forEach(function (it) {
                var atTop = it.top - pgStart < 2;
                // 세로 ↔ 가로가 바뀌는 자리는 크롬이 반드시 쪽을 나눈다(이름 붙은 쪽이 바뀜)
                //  강제 나눔이라 크롬은 그 줄의 위 여백을 새 쪽 맨 위에 그대로 둔다(라벨사양서 실측 27px) → 쪽 시작 = 여백 위
                if (prev && !!prev.land !== !!it.land && !atTop) {
                    var mt = parseFloat(getComputedStyle(it.el).marginTop) || 0;
                    newPage(it, it.top); H -= mt; atTop = true;   // 시작점은 그 줄 그대로(맨 위 판정용), 쓸 높이만 여백만큼 줄인다
                }
                // 쪽보다 큰 칸인데 첫 조각(그림)이 이 쪽에 안 들어가고 그 앞이 글 한두 줄뿐이면 — 크롬은 그 몇 줄만 남기지 않고
                //  칸째(앞 구역 제목과 같이) 다음 쪽으로 넘긴다(라벨사양서 부착 위치 도면 실측: 미리보기 4쪽 vs 인쇄 5쪽)
                //  + 인쇄 규칙이 '안 쪼갬'(page-break-inside: avoid — 문서 표 줄)인 줄이 이 쪽에 다 안 들어가면, 쪽보다 커도
                //    크롬은 먼저 다음 쪽 맨 위로 넘긴 뒤 그 안에서 나눈다(쪽 사이 나눔이 '안 쪼갬'을 어기지 않는 자리라서, 실측)
                // (앞의 구역 제목이 이미 이 쪽 맨 위면 더 넘기지 않는다 — 제목만 있는 쪽이 생긴다)
                var headAtTop = prev && prev.sec && prevPage === pages && prev.top <= pgStart + 1;
                if (!atTop && !headAtTop && !it.brk && it.bot - it.top > H && it.bot - pgStart > H) {
                    var a0 = atomsOf(it.el)[0];
                    var csR = getComputedStyle(it.el), avoidR = /avoid/.test(csR.breakInside || '') || /avoid/.test(csR.pageBreakInside || '');
                    if (avoidR || (a0 && a0.bot - pgStart > H && a0.top - it.top <= POLICY.leadPushPx)) {
                        if (prev && prev.sec && prevPage === pages && prev.top > pgStart + 1) {
                            newPage(prev, prev.top);
                            // 첫 그림이 제목 아래 새 쪽에도 안 들어가면(쪽보다 큰 한 장) 크롬은 제목만 남기고 칸을 또 넘긴다
                            //  — 그 그림은 아래 조각 셈에서 한 번 더 다음 쪽으로 옮겨진다(포장 박스 도면 실측: 제목 쪽·빈 쪽·그림 쪽)
                            if (a0 && a0.bot - pgStart > H) newPage(it, it.top);
                        } else newPage(it, it.top);
                        atTop = it.top - pgStart < 2;
                    }
                }
                var forcedHere = false;
                while (fi < forced.length && forced[fi] <= it.top + 1) { if (forced[fi] > pgStart + 1) forcedHere = true; fi++; }
                if ((it.brk || forcedHere) && !atTop) newPage(it, it.top);
                // 쪽보다 큰 칸은 새 쪽으로 미루지 않는다 — 크롬은 그 자리부터 이어 찍고 그림 사이에서 나눈다(실측)
                else if (!atTop && it.bot - it.top <= H && (it.bot - pgStart > H || keeps.some(function (q) { return q.top >= it.top - 1 && q.top <= it.top + 1 && q.bot - pgStart > H && q.bot - q.top <= H; })) && (function () {
                    // 이 줄을 품은 '안 쪼갬' 덩어리 중 가장 바깥 것이 이 쪽 안에서 시작하면 그 덩어리째 넘긴다
                    var k = null;
                    keeps.forEach(function (q) { if (q.top <= it.top + 1 && q.bot >= it.bot - 1 && q.top > pgStart + 1 && q.bot - pgStart > H && (!k || q.top < k.top)) k = q; });
                    if (!k) return true;
                    var first = items.filter(function (x) { return x.top >= k.top - 1; })[0] || it;
                    newPage(first, k.top);
                    return false;
                })()) {
                    // 구역 제목이 바로 앞에 같은 쪽이면 같이 넘긴다(제목만 쪽 끝에 남지 않게)
                    //   제목+이 줄이 새 쪽에도 안 들어가면 크롬은 제목만 있는 쪽을 남기고 이 줄을 또 넘긴다(실측 — 사진 맞춤 끈 모델명세서)
                    if (prev && prev.sec && prevPage === pages && prev.top > pgStart + 1) {
                        newPage(prev, prev.top);
                        if (it.bot - pgStart > H) newPage(it, it.top);
                    } else newPage(it, it.top);
                }
                if (it.bot - pgStart > H) {     // 한 덩어리가 쪽보다 크다 — 그 안에서 나뉜다
                    // 크롬은 큰 칸을 **그림과 그림 사이**에서 나눈다(그림은 쪼개지 않는다, 실측) — 그림이 있으면 그 단위로 센다
                    // 쪼개지 않는 조각 = 그림·안쪽 표의 맨 아래 줄(안에 다른 줄이 없는 tr). 그 사이의 글은 흐른다.
                    var p0 = pages, parts = atomsOf(it.el);
                    parts.push({ top: it.bot, bot: it.bot, flow: true });   // 칸 끝 — 조각 밖의 글은 쪽 높이만큼 흘러 넘친다
                    parts.forEach(function (q) {
                        while (q.bot - pgStart > H) {
                            // 조각은 쪼개지 않으니 다음 쪽 맨 위로 옮긴다 — 쪽보다 큰 한 장도 먼저 옮긴 뒤 잘린다(실측)
                            if (!q.flow && q.top - pgStart > 2) { pgStart = q.top; pages++; }
                            else { pgStart += H; pages++; }
                        }
                    });
                    over.push({ i: it.i, pages: pages - p0 + 1 });
                }
                prev = it; prevPage = pages;
            });
            for (var lp = 2; lp <= pages; lp++) if (lands[lp] === undefined) lands[lp] = lands[lp - 1];
            res = { pages: items.length ? pages : 0, starts: starts, over: over, spanOver: spanOver, approx: spanOver.length > 0, zoom: z, lands: lands };
            if (window._docPrintFitDebug) res.debug = { H: H, items: items.map(function (x) { return { i: x.i, top: Math.round(x.top), bot: Math.round(x.bot), sec: x.sec,
                atoms: x.bot - x.top > H ? atomsOf(x.el).map(function (q) { return Math.round(q.top) + '-' + Math.round(q.bot); }).join(',') : '' }; }) };   // 진단용
        } catch (e) {
            console.warn('[doc-print-fit] 재기 실패', e);
        } finally {
            if (measStyle) measStyle.remove();
            var pa2 = document.getElementById('tab-print-area');
            if (pa2) { pa2.classList.remove('doc-pf-measure'); pa2.style.cssText = ''; }
            if (window._clearPrintingModeClasses) window._clearPrintingModeClasses();
        }
        res && (res.units = units.length);
        return res;
    };
    window._docPrintMeasure = measure;   // 하네스·진단용

    // ── 화면 표시 ────────────────────────────────────────────────────────────
    var isOn = function () { return localStorage.getItem(LS_ON) === '1'; };
    var _last = null;
    var clearMarks = function (paper) {
        paper.querySelectorAll('.doc-pf-mark, .doc-pf-bar, .doc-pf-brk, .doc-pf-over, .doc-pf-lab, .doc-pf-tagw').forEach(function (el) { el.remove(); });
        paper.querySelectorAll('tr.doc-pf-start').forEach(function (tr) {
            tr.classList.remove('doc-pf-start');
            if (tr.lastElementChild) tr.lastElementChild.removeAttribute('data-pf-lab');
        });
    };
    var barHtml = function (r) {
        var sc = scaleOf(), opts = POLICY.scales.slice();
        if (opts.indexOf(sc) < 0) opts.push(sc);
        opts.sort(function (a, b) { return b - a; });
        return '<span>🖨 ' + _t('인쇄 쪽 미리보기', 'Print page preview') + ' — A4 ' + ((r && r.lands && r.lands.some(function (x) { return x; })) ? _t('세로·가로', 'portrait/landscape') : _t('세로', 'portrait')) + ' · '
            + '<b>' + (r ? (r.approx ? '≈' : '') + r.pages : '?') + _t('쪽', ' page(s)') + '</b>'
            + (r && r.approx ? ' <span title="' + _esc(_t('칸을 합친 표가 한 쪽보다 커서 실제 인쇄와 한두 쪽 다를 수 있습니다', 'A merged-cell table taller than a page — may differ by a page or two')) + '" style="color:#c2410c;">(' + _t('근사', 'approx.') + ')</span>' : '')
            + '</span>'
            + '<label>' + _t('배율', 'Scale') + ' <select onchange="window._docPrintFitSet(\'scale\', +this.value)">'
            + opts.map(function (v) { return '<option value="' + v + '"' + (v === sc ? ' selected' : '') + '>' + v + '%</option>'; }).join('') + '</select></label>'
            + '<button onclick="window._docPrintFitShrink()" title="' + _esc(_t('쪽 수가 하나 줄어드는 가장 큰 배율을 찾아 맞춘다', 'Find the largest scale that saves a page')) + '">📐 ' + _t('쪽 수 줄이기', 'Save a page') + '</button>'
            + '<label title="' + _esc(_t('한 쪽보다 큰 사진·도면을 한 쪽 안에 들어가게 줄여 찍는다', 'Shrink photos taller than a page')) + '"><input type="checkbox"' + (fitPhotosOn() ? ' checked' : '')
            + ' onchange="window._docPrintFitSet(\'fitPhotos\', this.checked)"> ' + _t('사진을 한 쪽에 맞춤', 'Fit photos to a page') + '</label>'
            + '<span style="color:#868e96;">' + _t('쪽 꼬리표(▲ 끝 · 시작 ▼)를 위 줄로 끌면 그 줄부터 새 쪽 · 구역 제목의 ⤓ 새 쪽', 'Drag a page tag up to break earlier · ⤓ on a section title') + '</span>'
            + '<span style="flex:1"></span>'
            + '<button onclick="window._docPrintPreview(false)">' + _t('끄기', 'Off') + '</button>';
    };
    // 📄 화면의 종이 — [2026-12-23 사용자 요청 "세로와 같은 페이지 비율로 / 일반 워드 프로그램처럼"]
    //  가로 쪽이 있는 문서는 큰 종이 한 장이 아니라 **따로 떨어진 종이들**(.doc-sheet)로 보인다: 새 쪽 구역마다·방향이 바뀔 때마다 한 장.
    //  세로 210×297mm · 가로 297×210mm, 여백 15mm(인쇄와 같음)를 **같은 배율 하나**로 — 가로 종이가 책상 폭에 들어가는 배율(상한 viewZoomMax).
    //  '한 장에 맞춤'(print.onePage) 종이는 인쇄처럼 내용만 줄여 한 장에 넣는다(종이 크기는 그대로). 그 밖의 종이는 내용이 길면 아래로 늘어난다.
    //  틀은 화면 전용 — 인쇄 사본에서는 unwrap 으로 벗긴다. 가로 쪽이 없는 문서는 예전 화면 그대로.
    var unwrap = function (root) {
        [].slice.call(root.querySelectorAll('.doc-sheet')).forEach(function (w) {
            while (w.firstChild) w.parentNode.insertBefore(w.firstChild, w);
            w.remove();
        });
    };
    var sheetVars = function (paper) {
        var host = paper.closest('#doc-page-body');
        if (!host || !host.clientWidth) return;
        var cs = getComputedStyle(host), col = host.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
        ['.doc-outline', '.doc-margin'].forEach(function (q) {   // 펼쳐진 목차·'수정·확인' 칸 자리는 뺀다(덮지 않게)
            var el = paper.parentNode.querySelector(':scope > ' + q);
            if (el && getComputedStyle(el).display !== 'none') col -= (q === '.doc-outline' ? 176 : 224) + 14;
        });
        var PW = POLICY.pageMm.w * PX_PER_MM, PH = POLICY.pageMm.h * PX_PER_MM, M = POLICY.pageMm.margin * PX_PER_MM;
        var fit = Math.max(POLICY.viewZoomMin, Math.min(POLICY.viewZoomMax, (col - 4) / PH)), s = zoomOf() / 100 || fit;
        _zoomNow = s; zoomBar();
        paper.style.setProperty('--pg-col', Math.floor(Math.max(PH * s, (host.classList.contains('doc-has-memo') || host.classList.contains('doc-has-outline')) ? 0 : col)) + 'px');
        paper.parentNode.style.setProperty('--pg-col', paper.style.getPropertyValue('--pg-col'));
        paper.querySelectorAll(':scope > .doc-sheet').forEach(function (w) {
            var land = w.classList.contains('doc-land-sheet'), W = land ? PH : PW, H = land ? PW : PH;
            var set = function (k) {   // k = 내용 배율. 종이의 보이는 크기·여백은 k 와 상관없이 같다
                w.style.setProperty('--sz', String(s * k));
                w.style.setProperty('--sw', (W / k) + 'px');
                w.style.setProperty('--sh', (H / k) + 'px');
                w.style.setProperty('--sp', (M / k) + 'px');
            };
            w.classList.remove('doc-sheet-fit');
            set(1);
            var fits = function () {
                if (w.getBoundingClientRect().height > H * s + 1) return false;
                // 표가 여백 밖으로 나가도 안 맞는 것(열 폭을 정한 넓은 표 — 참여 인력 16달)
                var right = w.getBoundingClientRect().right - M * s + 2;
                return ![].some.call(w.querySelectorAll('table'), function (x) { return x.getBoundingClientRect().right > right; });
            };
            var k = 1;
            if (w.hasAttribute('data-one') && !fits()) {
                w.classList.add('doc-sheet-fit');
                if (!fits()) {
                    var lo = POLICY.onePageMin, hi = 1;
                    for (var i = 0; i < 8; i++) { var mid = (lo + hi) / 2; set(mid); if (fits()) lo = mid; else hi = mid; }
                    k = lo; set(k);
                }
            }
            w.setAttribute('data-sheet-label', (land ? _t('A4 가로', 'A4 landscape') : _t('A4 세로', 'A4 portrait'))
                + (k < 0.995 ? _t(' · 한 장에 맞춤 ', ' · fit to one page ') + Math.round(k * 100) + '%' : ''));
        });
    };
    // 🔎 [2026-12-23 사용자 요청 "문서 확대 축소 — 필요하면 확대해서 수정"] 오른쪽 아래 － 배율 ＋ · Ctrl+휠(마우스 자리 고정).
    //  '창에 맞춤'(기본) = 예전 그대로. 배율은 문서 종류마다 이 PC 에만 기억하고, 인쇄·저장 파일엔 영향이 없다.
    var LS_ZOOM = 'gantt_doc_zoom_v1', _zoomNow = 1, _natW = 0;
    var zoomAll = function () { try { return JSON.parse(localStorage.getItem(LS_ZOOM)) || {}; } catch (e) { return {}; } };
    var zoomOf = function () { var z = +zoomAll()[formId()]; return z >= 25 && z <= 400 ? z : 0; };   // 0 = 창에 맞춤
    var zoomPaper = function (paper) {   // 가로 쪽이 없는 문서
        paper.classList.remove('doc-zoomed');
        var z = zoomOf() / 100, desk = paper.parentNode;
        _zoomNow = z || 1;
        if (z) {
            _natW = paper.getBoundingClientRect().width || _natW;   // 창에 맞춘 폭 = 100% 의 폭
            paper.style.setProperty('--pz', String(z));
            paper.style.setProperty('--pw', _natW + 'px');
            desk.style.setProperty('--pg-col', Math.ceil(_natW * z) + 'px');
            paper.classList.add('doc-zoomed');
        }
        zoomBar();
    };
    var zoomApply = function () {
        var p = document.querySelector('#tab-document #doc-page-body .doc-paper');
        if (!p) return;
        if (p.classList.contains('doc-sheets')) sheetVars(p); else zoomPaper(p);
    };
    var zoomBar = function () {
        var body = document.getElementById('doc-page-body'), host = body && body.parentElement;
        if (!host) return;
        var bar = host.querySelector(':scope > .doc-zoom-bar');
        if (!bar) {
            if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
            bar = document.createElement('div');
            bar.className = 'doc-zoom-bar doc-noprint';
            host.appendChild(bar);
        }
        var now = Math.round(_zoomNow * 100), z = zoomOf(), opts = POLICY.zoomSteps.slice();
        if (z && opts.indexOf(z) < 0) { opts.push(z); opts.sort(function (a, b) { return a - b; }); }
        var tip = _esc(_t('문서 확대·축소 (Ctrl+마우스 휠) — 인쇄 크기는 안 바뀝니다', 'Zoom (Ctrl+wheel) — print size is unchanged'));
        bar.innerHTML = '<button type="button" title="' + _esc(_t('축소', 'Zoom out')) + '" onclick="window._docZoomStep(-1)">－</button>'
            + '<select title="' + tip + '" onchange="window._docZoomSet(+this.value)"><option value="0"' + (z ? '' : ' selected') + '>' + _t('창에 맞춤', 'Fit') + (z ? '' : ' ' + now + '%') + '</option>'
            + opts.map(function (v) { return '<option value="' + v + '"' + (v === z ? ' selected' : '') + '>' + v + '%</option>'; }).join('') + '</select>'
            + '<button type="button" title="' + _esc(_t('확대', 'Zoom in')) + '" onclick="window._docZoomStep(1)">＋</button>';
    };
    // 기준 자리(마우스, 없으면 화면 가운데)의 내용이 제자리에 남게 바꾼다
    window._docZoomSet = function (pct, at) {
        var body = document.getElementById('doc-page-body');
        if (!body) return;
        var br = body.getBoundingClientRect(), act = document.activeElement;
        // 단추로 바꿀 땐 고치던 칸이 보이면 그 칸을 기준으로
        if (!at && act && act !== body && body.contains(act)) { var ar = act.getBoundingClientRect(); if (ar.bottom > br.top && ar.top < br.bottom) at = { x: ar.left + Math.min(ar.width / 2, 60), y: ar.top + ar.height / 2 }; }
        at = at || { x: br.left + body.clientWidth / 2, y: br.top + body.clientHeight / 2 };
        var el = document.elementFromPoint(at.x, at.y);
        if (!el || !el.closest('.doc-paper') || !body.contains(el)) el = body.querySelector('.doc-paper');
        if (!el) return;
        var a = el.getBoundingClientRect(), fx = (at.x - a.left) / (a.width || 1), fy = (at.y - a.top) / (a.height || 1);
        var all = zoomAll();
        if (pct) all[formId()] = pct; else delete all[formId()];
        try { localStorage.setItem(LS_ZOOM, JSON.stringify(all)); } catch (e) {}
        zoomApply();
        var b = el.getBoundingClientRect();
        body.scrollLeft += b.left + fx * b.width - at.x;
        body.scrollTop += b.top + fy * b.height - at.y;
    };
    window._docZoomStep = function (dir, at) {
        var now = Math.round(_zoomNow * 100), st = POLICY.zoomSteps, i;
        if (dir > 0) { for (i = 0; i < st.length; i++) if (st[i] > now) return window._docZoomSet(st[i], at); }
        else for (i = st.length - 1; i >= 0; i--) if (st[i] < now) return window._docZoomSet(st[i], at);
    };
    var _whAt = null, _whSum = 0, _whTm = 0;
    document.addEventListener('wheel', function (e) {
        if (!e.ctrlKey || !e.target.closest || !e.target.closest('#tab-document #doc-page-body')) return;
        e.preventDefault();   // 브라우저 전체 확대 대신 문서만
        _whAt = { x: e.clientX, y: e.clientY }; _whSum += e.deltaY;
        if (_whTm) return;
        _whTm = setTimeout(function () { _whTm = 0; var d = _whSum; _whSum = 0; if (d) window._docZoomStep(d < 0 ? 1 : -1, _whAt); }, 40);
    }, { passive: false });
    // 🔄 [2026-12-23 사용자 요청 "다른 페이지도 가로 보기 기능 기본 적용"] 모든 문서의 구역 제목에 가로·세로 단추 — 🖨 쪽 보기를 안 켜도 된다
    var orButtons = function (paper) {
        paper.querySelectorAll('.doc-or-btn').forEach(function (b) { b.remove(); });
        var land = landOf();
        paper.querySelectorAll('.doc-sec:not(.doc-chapter)').forEach(function (s) {
            if (s.closest('.doc-noprint')) return;
            var k = secKey(s), on = !!land[k], b = document.createElement('button'), last = s.lastElementChild;
            if (!k) return;
            b.type = 'button';
            b.className = 'doc-or-btn doc-noprint' + (on ? ' on' : '');
            b.textContent = on ? _t('세로로', 'Portrait') : _t('가로로', 'Landscape');
            b.title = _t('이 구역을 ' + (on ? '세로' : '가로') + ' 종이로 — 화면과 인쇄 모두', 'Switch this section to ' + (on ? 'portrait' : 'landscape') + ' paper (screen and print)');
            b.onclick = function (ev) {
                ev.stopPropagation();
                var body = document.getElementById('doc-page-body'), y = s.getBoundingClientRect().top;
                window._docPrintFitLand(k);
                body.scrollTop += s.getBoundingClientRect().top - y;   // 누른 구역이 제자리에 남게
            };
            if (last && last.tagName === 'BUTTON') s.insertBefore(b, last); else s.appendChild(b);
        });
    };
    var _landRO = null, _landW = 0;
    var landView = function () {
        var paper = document.querySelector('#tab-document #doc-page-body .doc-paper');
        if (!paper) return;
        ensureStyle();
        // 행 높이 맞춤 — 서식마다 값(POLICY.rowMinPx), 화면 전용(위 @media screen 규칙이 --doc-row-h 를 읽는다)
        var rh = (POLICY.rowMinPx || {})[formId()];
        if (rh) { paper.setAttribute('data-row-h', ''); paper.style.setProperty('--doc-row-h', rh + 'px'); }
        else { paper.removeAttribute('data-row-h'); paper.style.removeProperty('--doc-row-h'); }
        if (_landRO) { _landRO.disconnect(); _landRO = null; }
        unwrap(paper);
        var land = landOf(), br = breaksOf(), one = defOf().one;
        paper.classList.remove('doc-sheets');
        orButtons(paper);
        var host = paper.closest('#doc-page-body');
        if (window.ResizeObserver && host) {
            _landW = host.clientWidth;
            _landRO = new ResizeObserver(function () { if (host.clientWidth === _landW) return; _landW = host.clientWidth; zoomApply(); });   // 폭이 바뀔 때만
            _landRO.observe(host);
        }
        if (!Object.keys(land).length) { zoomPaper(paper); return; }
        paper.classList.remove('doc-zoomed');
        var cur = null, curLand = false;
        [].slice.call(paper.children).forEach(function (el) {
            var sec = el.classList.contains('doc-sec'), k = sec ? secKey(el) : '', isL = sec ? !!land[k] : curLand;
            // 첫 구역은 문서 제목·안내 줄과 같은 종이에(세로일 때)
            var first = sec && cur && !cur.querySelector('.doc-sec');
            if (!cur || (sec && (isL !== curLand || (br[k] && !first)))) {
                cur = document.createElement('div');
                cur.className = 'doc-sheet ' + (isL ? 'doc-land-sheet' : 'doc-port-sheet');
                paper.insertBefore(cur, el);
                curLand = isL;
            }
            if (sec && one[k]) cur.setAttribute('data-one', '1');
            cur.appendChild(el);
        });
        paper.classList.add('doc-sheets');
        sheetVars(paper);
    };
    window._docLandView = landView;   // 하네스용
    // 목차·'수정·확인' 칸을 접고 펼 때(js/67 은 클래스만 바꾸고 다시 그리지 않는다) 종이 배율을 다시 맞춘다
    document.addEventListener('click', function (e) {
        if (!e.target || !e.target.closest || !e.target.closest('[data-doc-mg-hide], [data-doc-mg-show], [data-doc-ol-hide], [data-doc-ol-show]')) return;
        setTimeout(zoomApply, 60);
    }, true);   // capture — js/67 이 그 클릭을 위로 안 올린다

    var paint = function () {
        paintMarks();
        // 쪽 표시(꼬리표·⤓)가 끼면 종이가 그만큼 길어진다 — 붙인 뒤 한 번 더 맞춘다
        var p = document.querySelector('#tab-document #doc-page-body .doc-paper');
        if (p && isOn() && p.classList.contains('doc-sheets')) sheetVars(p);
    };
    var paintMarks = function () {
        var body = document.getElementById('doc-page-body');
        var paper = body && body.querySelector('.doc-paper');
        if (!paper) return;
        landView();
        clearMarks(paper);
        if (!isOn()) return;
        var r = measure(scaleOf(), fitPhotosOn());
        _last = r;
        clearMarks(paper);   // 재는 동안 그린 것이 없어도 한 번 더 깨끗이
        var bar = document.createElement('div');
        bar.className = 'doc-pf-bar doc-noprint';
        bar.innerHTML = barHtml(r);
        var title = paper.querySelector('.doc-title');
        if (title) title.parentNode.insertBefore(bar, title.nextSibling); else paper.insertBefore(bar, paper.firstChild);
        // 구역 제목마다 ⤓ 새 쪽
        var br = breaksOf();
        paper.querySelectorAll('.doc-sec').forEach(function (s) {
            if (s.closest('.doc-noprint')) return;
            var k = secKey(s), b = document.createElement('button');
            b.className = 'doc-pf-brk doc-noprint' + (br[k] ? ' on' : '');
            b.textContent = '⤓ ' + _t('새 쪽', 'New page');
            b.title = _t('이 구역을 새 쪽에서 시작 (인쇄에도 그대로)', 'Start this section on a new page');
            b.onclick = function (ev) { ev.stopPropagation(); window._docPrintFitBreak(k); };
            // 제목 줄은 [제목 … ▼ 접기] 양 끝 배치 — 맨 뒤에 붙이면 접기가 가운데로 밀렸다(2026-12-09 사용자 지적).
            //  접기 단추는 제자리(오른쪽 끝), 새 쪽은 그 바로 왼쪽(margin-left:auto 가 남는 폭을 먹는다)
            var last = s.lastElementChild;
            if (last && last.tagName === 'BUTTON') { b.classList.add('doc-pf-brk-in'); s.insertBefore(b, last); }
            else s.appendChild(b);
        });
        if (!r) return;
        // 쪽이 시작하는 줄이 든 구역(가로·세로 칩이 바꾸는 단위)
        var secOfEl = new Map(), curSec = '', firstSec = '';
        keysOf(paper).forEach(function (u) { if (u.sec) { curSec = u.key.slice(2); if (!firstSec) firstSec = curSec; } secOfEl.set(u.el, curSec); });
        var landMap = landOf();
        var orChip = function (sk, isLand, pageNo) {
            var c = document.createElement('button');
            c.type = 'button';
            c.className = 'doc-pf-or doc-noprint' + (isLand ? ' on' : '');
            c.textContent = isLand ? '⟲ ' + _t('가로', 'Landscape') : '▯ ' + _t('세로', 'Portrait');
            c.title = sk ? _t(pageNo + '쪽 — 누르면 이 쪽이 든 구역 「' + sk + '」 전체를 ' + (landMap[sk] ? '세로' : '가로') + ' 종이로 (인쇄에도 그대로)',
                              'Page ' + pageNo + ' — toggle section "' + sk + '" orientation')
                         : _t('구역 제목 앞이라 방향을 바꿀 수 없습니다', 'Before any section — cannot change');
            c.disabled = !sk;
            c.onclick = function (ev) { ev.stopPropagation(); if (sk) window._docPrintFitLand(sk); };
            return c;
        };
        var firstUnit = paper.querySelector('[data-pf-i="0"]');
        var bar1 = paper.querySelector('.doc-pf-bar > span');
        if (bar1) {
            var c1 = orChip(firstUnit && secOfEl.get(firstUnit) || firstSec, !!(r.lands && r.lands[1]), 1);
            bar1.appendChild(document.createTextNode(' · 1' + _t('쪽', 'p') + ' '));
            bar1.appendChild(c1);
        }
        r.starts.forEach(function (st) {
            var el = paper.querySelector('[data-pf-i="' + st.i + '"]');
            if (!el) return;
            var man = el.classList.contains('doc-pf-break');   // 사람이 정한 나눔(구역 ⤓ 새 쪽 · 끌어 놓은 줄)
            var lab = document.createElement('span');
            lab.className = 'doc-pf-lab doc-noprint' + (man ? ' man' : '');
            lab.setAttribute('data-pf-drag', String(st.i));
            lab.textContent = st.label + (man ? ' ✋' : '');
            lab.title = man ? _t('직접 나눈 자리 — 끌어서 옮기기 · 두 번 눌러 지우기(원래 나눔으로)', 'Manual break — drag to move · double-click to remove')
                            : _t('끌어서 위 줄로 옮기면 그 줄부터 새 쪽 (인쇄에도 그대로)', 'Drag up to start the page earlier');
            var tag = document.createElement('span');
            tag.className = 'doc-pf-tagw doc-noprint';
            tag.appendChild(lab);
            tag.appendChild(orChip(secOfEl.get(el) || '', !!(r.lands && r.lands[st.page]), st.page));
            if (el.tagName === 'TR') {
                el.classList.add('doc-pf-start');
                if (el.lastElementChild) el.lastElementChild.appendChild(tag);
            } else {
                var m = document.createElement('div');
                m.className = 'doc-pf-mark doc-noprint';
                m.appendChild(tag);
                el.parentNode.insertBefore(m, el);
            }
        });
        (r.spanOver || []).forEach(function (o) {
            var el = paper.querySelector('[data-pf-i="' + o.i + '"]');
            var host = el && (el.closest('.doc-sec-wrap') || el.closest('table'));
            if (!host || !host.parentNode || host.previousElementSibling && host.previousElementSibling.classList.contains('doc-pf-over')) return;
            var w = document.createElement('div');
            w.className = 'doc-pf-over doc-noprint';
            w.textContent = '⚠ ' + _t('이 표는 칸을 합친 부분이 한 쪽보다 길어 인쇄에서 빈 쪽이 생기거나 쪽이 어긋날 수 있습니다 — 배율을 줄이면 나아집니다',
                                      'Merged cells taller than a page — printing may leave blank pages; try a smaller scale');
            host.parentNode.insertBefore(w, host);
        });
        r.over.forEach(function (o) {
            var el = paper.querySelector('[data-pf-i="' + o.i + '"]');
            if (!el) return;
            var w = document.createElement('div');
            w.className = 'doc-pf-over doc-noprint';
            w.textContent = '⚠ ' + _t('이 칸은 한 쪽보다 커서 ' + o.pages + '쪽에 걸쳐 나뉩니다' + (fitPhotosOn() ? '' : ' — "사진을 한 쪽에 맞춤" 을 켜 보세요'),
                                      'This block spans ' + o.pages + ' pages');
            var host = el.tagName === 'TR' ? el.closest('.doc-sec-wrap') : el;
            if (host && host.parentNode) host.parentNode.insertBefore(w, host);
        });
    };
    var _timer = null;
    var schedule = function () { clearTimeout(_timer); _timer = setTimeout(paint, 250); };

    window._docPrintPreview = function (on) {
        if (on === undefined) on = !isOn();
        if (on) localStorage.setItem(LS_ON, '1'); else localStorage.removeItem(LS_ON);
        paint();
    };
    window._docPrintFitSet = function (k, v) {
        var f = fitOf(true);
        if (k === 'scale') { if (+v === 100) delete f.scale; else f.scale = +v; }
        else if (k === 'fitPhotos') { if (v) delete f.fitPhotos; else f.fitPhotos = false; }
        dirty(); paint();
    };
    window._docPrintFitBreak = function (k) {
        setOwn('breaks', k, !breaksOf()[k]);
        dirty(); paint();
    };
    // ── 쪽 꼬리표 끌기 (2026-12-09 사용자 요청 "페이지 구분 점선을 마우스로 끌어 페이지 변경") ──────────
    //  위로 끌어 놓으면 그 줄(또는 구역)부터 새 쪽 — 구역은 기존 breaks, 표 줄은 rowBreaks('구역#n번째 줄').
    //  아래로는 못 간다(이 쪽에 더 들어갈 자리가 없어 크롬이 따르지 않는다) — 직접 나눈 자리를 아래로 끌면 그 나눔을 지우고,
    //  그래도 놓은 줄이 새 나눔보다 위면 그 줄에 다시 건다. 구역 첫 줄에 놓으면 구역 제목째(제목만 남지 않게).
    var unitKey = function (paper, el) {
        var hit = null;
        keysOf(paper).forEach(function (u, idx, arr) {
            if (u.el !== el) return;
            // 구역 바로 다음 첫 줄이면 구역 제목에 건다
            if (!u.sec && idx > 0 && arr[idx - 1].sec && /#1$/.test(u.key)) hit = arr[idx - 1];
            else hit = u;
        });
        return hit;
    };
    var setManual = function (u, on) {
        var f = fitOf(true), map;
        var k = u.key.slice(2);
        if (u.sec) { setOwn('breaks', k, on); f = fitOf(true); }
        else { map = f.rowBreaks = f.rowBreaks || {}; if (on) map[k] = true; else delete map[k]; }
        if (f.breaks && !Object.keys(f.breaks).length) delete f.breaks;
        if (f.rowBreaks && !Object.keys(f.rowBreaks).length) delete f.rowBreaks;
    };
    var unitAt = function (paper, x, y) {
        var el = document.elementFromPoint(x, y);
        el = el && el.closest ? el.closest('[data-pf-i]') : null;
        if (!el || !paper.contains(el)) return null;
        if (el.tagName !== 'TR' && !el.classList.contains('doc-sec')) return null;
        return el;
    };
    var _drag = null;
    document.addEventListener('mousedown', function (ev) {
        var lab = ev.target && ev.target.closest && ev.target.closest('#doc-page-body .doc-pf-lab');
        if (!lab || ev.button !== 0) return;
        var paper = lab.closest('.doc-paper');
        var from = paper && paper.querySelector('[data-pf-i="' + lab.getAttribute('data-pf-drag') + '"]');
        if (!from) return;
        ev.preventDefault();
        _drag = { paper: paper, from: from, target: null, moved: false, x0: ev.clientX, y0: ev.clientY };
    }, true);
    // 끌면서 화면 위·아래 끝으로 가면 문서를 따라 굴린다(멀리 있는 줄에도 놓을 수 있게)
    var scrollerOf = function (el) {
        for (var s = el; s && s !== document.body; s = s.parentElement) {
            var cs = getComputedStyle(s);
            if (/(auto|scroll)/.test(cs.overflowY) && s.scrollHeight > s.clientHeight) return s;
        }
        return document.scrollingElement;
    };
    var _autoTimer = null;
    var autoScroll = function () {
        if (!_drag || _drag.lastY == null) return;
        var sc = _drag.scroller, r = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
        var edge = 48, dy = 0;
        if (_drag.lastY < r.top + edge) dy = -Math.ceil((r.top + edge - _drag.lastY) / 3);
        else if (_drag.lastY > r.bottom - edge) dy = Math.ceil((_drag.lastY - (r.bottom - edge)) / 3);
        if (dy) sc.scrollTop += dy;
    };
    document.addEventListener('mousemove', function (ev) {
        if (!_drag) return;
        _drag.lastY = ev.clientY;
        if (!_drag.scroller) { _drag.scroller = scrollerOf(_drag.paper); clearInterval(_autoTimer); _autoTimer = setInterval(autoScroll, 30); }
        if (!_drag.moved && Math.abs(ev.clientY - _drag.y0) < 4) return;
        _drag.moved = true;
        document.getElementById('doc-page-body').classList.add('doc-pf-dragging');
        var t = unitAt(_drag.paper, _drag.x0 > 0 ? Math.min(Math.max(ev.clientX, _drag.paper.getBoundingClientRect().left + 20), _drag.paper.getBoundingClientRect().right - 20) : ev.clientX, ev.clientY);
        if (_drag.target && _drag.target !== t) _drag.target.classList.remove('doc-pf-drop', 'no');
        _drag.target = t;
        if (t) {
            t.classList.add('doc-pf-drop');
            var down = +t.getAttribute('data-pf-i') > +_drag.from.getAttribute('data-pf-i');
            t.classList.toggle('no', down && !_drag.from.classList.contains('doc-pf-break'));
        }
    }, true);
    document.addEventListener('mouseup', function (ev) {
        if (!_drag) return;
        var d = _drag; _drag = null;
        clearInterval(_autoTimer); _autoTimer = null;
        var body = document.getElementById('doc-page-body');
        if (body) body.classList.remove('doc-pf-dragging');
        if (d.target) d.target.classList.remove('doc-pf-drop', 'no');
        if (!d.moved || !d.target || d.target === d.from) return;
        window._docPrintFitMove(+d.from.getAttribute('data-pf-i'), +d.target.getAttribute('data-pf-i'));
    }, true);
    document.addEventListener('dblclick', function (ev) {
        var lab = ev.target && ev.target.closest && ev.target.closest('#doc-page-body .doc-pf-lab.man');
        if (!lab) return;
        var paper = lab.closest('.doc-paper');
        var from = paper && paper.querySelector('[data-pf-i="' + lab.getAttribute('data-pf-drag') + '"]');
        var u = from && unitKey(paper, from);
        if (!u) return;
        setManual(u, false);
        dirty(); paint();
        _toast(_t('직접 나눈 자리를 지웠습니다', 'Manual break removed'), 'info');
    }, true);
    // 쪽 시작 줄(번호 fromI)을 줄 toI 로 — 하네스도 이 함수를 부른다(마우스 끌기와 같은 길)
    window._docPrintFitMove = function (fromI, toI) {
        var paper = document.querySelector('#doc-page-body .doc-paper');
        if (!paper) return false;
        var from = paper.querySelector('[data-pf-i="' + fromI + '"]'), to = paper.querySelector('[data-pf-i="' + toI + '"]');
        if (!from || !to || from === to) return false;
        var uTo = unitKey(paper, to);
        if (!uTo) { _toast(_t('표 줄이나 구역 제목에 놓아 주세요', 'Drop on a table row or section title'), 'warning'); return false; }
        var manual = from.classList.contains('doc-pf-break'), uFrom = manual ? unitKey(paper, from) : null;
        if (toI < fromI) {
            if (uFrom) setManual(uFrom, false);
            setManual(uTo, true);
            dirty(); paint();
            return true;
        }
        // 아래로
        if (!uFrom) {
            _toast(_t('아래로는 옮길 수 없습니다 — 이 쪽에 더 들어갈 자리가 없습니다. 배율을 줄여 보세요', 'Cannot move down — no room on this page; try a smaller scale'), 'warning');
            return false;
        }
        setManual(uFrom, false);
        var r = measure(scaleOf(), fitPhotosOn());
        // 지운 뒤 저절로 나뉘는 자리보다 위면 놓은 줄에 다시 건다
        var nextStart = r && r.starts.map(function (s) { return s.i; }).filter(function (i) { return i > fromI - 1; }).sort(function (a, b) { return a - b; })[0];
        var toNow = +to.getAttribute('data-pf-i');
        if (nextStart == null || toNow < nextStart) setManual(uTo, true);
        else _toast(_t('거기까지는 한 쪽에 안 들어가 원래 나눔으로 돌렸습니다', 'Does not fit — back to the automatic break'), 'info');
        dirty(); paint();
        return true;
    };

    // 지금보다 한 쪽이라도 줄어드는 가장 큰 배율
    window._docPrintFitShrink = function () {
        var cur = scaleOf(), fp = fitPhotosOn();
        var base = measure(cur, fp);
        if (!base) return;
        for (var s = cur - 5; s >= POLICY.minAutoScale; s -= 5) {
            var r = measure(s, fp);
            if (r && r.pages < base.pages) {
                window._docPrintFitSet('scale', s);
                _toast('📐 ' + _t('배율 ' + s + '% — ' + base.pages + '쪽 → ' + r.pages + '쪽', 'Scale ' + s + '%: ' + base.pages + ' → ' + r.pages + ' pages'), 'success');
                return;
            }
        }
        paint();
        _toast(_t('배율 ' + POLICY.minAutoScale + '% 까지 줄여도 쪽 수가 그대로입니다 — 구역의 ⤓ 새 쪽·사진 맞춤을 바꿔 보세요',
                  'No smaller page count down to ' + POLICY.minAutoScale + '%'), 'warning');
    };

    // 문서를 다시 그릴 때마다 다시 재고 표시한다
    var hook = function () {
        if (!window._docRender || window._docRender._pfWrapped) return false;
        var orig = window._docRender;
        var wrapped = function () { var r = orig.apply(this, arguments); try { landView(); } catch (e) { console.warn('[doc-print-fit] 가로 보기', e); } if (isOn()) schedule(); return r; };
        wrapped._pfWrapped = true;
        window._docRender = wrapped;
        return true;
    };
    // js/67 뒤의 다른 파일이 _docRender 를 다시 감쌀 수 있어 처음 몇 번 확인한다
    var tries = 0;
    (function again() { hook(); if (++tries < 20) setTimeout(again, 500); })();
    // 진단: 툴바 단추가 없어도 콘솔에서 window._docPrintPreview(true)
    // 문서 탭 헤더에 들어가는 길 — 제목 줄의 다른 칩과 같은 자리(문서 탭이 그려질 때마다 한 번)
    var addOpenBtn = function () {
        var paper = document.querySelector('#doc-page-body .doc-paper');
        if (!paper) return;
        var title = paper.querySelector('.doc-title');
        if (!title || title.querySelector('.doc-pf-open')) return;
        var b = document.createElement('button');
        b.className = 'doc-pf-open doc-noprint';
        // 자리는 CSS(styles.css `.doc-pf-open`) — 제목 줄 오른쪽 끝 고정, 접힌 `◂ 수정·확인` 칩은 그 왼쪽으로 비킨다
        //  (예전엔 float:right 라 같은 자리에 absolute 로 뜨는 그 칩과 겹쳤다 — 2026-12-09 사용자 신고)
        b.textContent = '🖨 ' + _t('쪽 보기', 'Pages');
        b.title = _t('인쇄 쪽 미리보기 — 쪽이 나뉘는 자리를 보고 배율·새 쪽·사진 맞춤으로 조절', 'Print page preview');
        b.onclick = function () { window._docPrintPreview(); };
        title.appendChild(b);
    };
    var obs = new MutationObserver(function () { addOpenBtn(); });
    var startObs = function () {
        var body = document.getElementById('doc-page-body');
        if (!body) { setTimeout(startObs, 1000); return; }
        obs.observe(body, { childList: true });
        addOpenBtn();
    };
    startObs();
})();
