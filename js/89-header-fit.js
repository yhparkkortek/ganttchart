// 📐 페이지 헤더 맞춤 (2026-12-01 사용자 요청 "내 보고 쓰기 창 열 때 헤더 버튼 깨지는 것 고쳐줘")
//
// ■ 무슨 일이 있었나: 넓은 모달(내 보고 쓰기 등, js/19 MODAL_FIT_WIDE)이 오른쪽에 붙으면 페이지가 그만큼 비켜
//   1366px 화면에서 페이지 폭이 ≈530px 가 된다. 헤더(.concept-header-box)는 한 줄 flex 이고 단추가 줄어들 수 있어서,
//   자리가 모자라면 단추가 줄어들며 글자가 **한 글자씩 세로로** 깨졌다('내 보고 쓰기' → 내/보/고/쓰/기).
// ■ 하는 일 — 헤더가 **실제로 깨질 때만** 두 단계로 물러선다(넉넉하면 아무것도 안 바꾼다):
//   1단계 `hfit-1` — 아이콘이 있는 단추의 글자를 접어 아이콘만(글자는 말풍선으로), 단추는 줄어들지 않게.
//                     공용 찾기(js/22b)의 '검색' 글자도 같이 접는다.
//   2단계 `hfit-2` — 그래도 넘치면 헤더를 두 줄로(줄바꿈 허용). 단추가 깨지는 것보다 한 줄 더 쓰는 게 낫다.
// ■ 깨짐 판정: 헤더가 옆으로 넘치거나, 헤더 안 단추의 글자가 한 줄보다 높아졌을 때(=세로로 깨짐).
// ⚠️ 단추 글자는 `span.hfit-lab` 으로 감싸기만 한다 — textContent 는 그대로라 글자를 읽는 코드(월 보기 ↔ 하루 보기 등)는 안 바뀐다.
//    코드가 글자를 바꾸면(언어 전환·토글) 감시자가 다시 감싼다.
// ⚠️ 아이콘이 없는 단추는 글자를 접지 않는다(접으면 아무것도 안 남는다).
(function () {
    'use strict';
    // [2026-12-23] 간트 제목 줄(#table-info)은 .concept-header-box 가 아니라서, 문서 페이지는 단추가 한 겹 안(#doc-header-tools)에 있어서 빠져 있었다 —
    //   창을 연 채 보면 글자가 한 자씩 세로로 섰다(1366·1280 실측). 뒤엣것은 PARTS ▸ BOM 창의 도구 줄(js/38).
    var SEL = '.concept-header-box:not(#doc-header-box), #doc-header-tools, #table-info, #elec-bom-tools';
    var _seen = typeof WeakSet !== 'undefined' ? new WeakSet() : null;

    function isShown(el) { return !!(el && el.getClientRects().length); }
    function headerButtons(h) {
        return [].slice.call(h.querySelectorAll('button')).filter(function (b) {
            return !b.closest('.row-action-popup') && !b.closest('.hdr-find');   // 드롭다운 안 항목 · 공용 찾기(제 글자 접기가 따로 있다)는 빼고
        });
    }
    /** 아이콘(i.ti)이 있는 단추의 글자 마디를 span.hfit-lab 으로 감싼다(이미 감쌌으면 그대로). 말풍선도 글자로. */
    function prep(h) {
        headerButtons(h).forEach(function (b) {
            if (!b.querySelector('i.ti')) return;
            var label = '';
            [].slice.call(b.childNodes).forEach(function (n) {
                if (n.nodeType === 3 && n.nodeValue.trim()) {
                    var sp = document.createElement('span');
                    sp.className = 'hfit-lab';
                    b.replaceChild(sp, n); sp.appendChild(n);
                }
            });
            [].slice.call(b.querySelectorAll(':scope > .hfit-lab')).forEach(function (sp) { label += (label ? ' ' : '') + sp.textContent.trim(); });
            // 말풍선 — 사람이 정해 둔 title 은 안 건드린다(우리가 단 것만 고쳐 쓴다)
            if (label && (!b.title || b.dataset.hfitTitle === b.title)) { b.title = label; b.dataset.hfitTitle = label; }
        });
    }
    /** 글자가 두 줄 이상으로 흩어졌나 — 글자 마디의 실제 줄 위치를 센다.
     *  ⚠️ 단추 높이로 재지 말 것: 높이가 고정이고 line-height:1 인 단추(🔍 검색)는 늘 '두 줄' 로 보였다(첫 시도에서 그 오판으로
     *     넉넉한 캘린더·알람 헤더까지 접혔다). */
    function textWraps(el) {
        var tops = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n;
        while ((n = walker.nextNode())) {
            if (!n.nodeValue.trim() || !n.parentElement || !isShown(n.parentElement)) continue;
            var rg = document.createRange(); rg.selectNodeContents(n);
            var rs = rg.getClientRects();
            for (var i = 0; i < rs.length; i++) {
                if (rs[i].width < 0.5) continue;
                var t = rs[i].top, dup = false;
                for (var j = 0; j < tops.length; j++) if (Math.abs(tops[j] - t) < 4) { dup = true; break; }
                if (!dup) tops.push(t);
                if (tops.length > 1) return true;
            }
        }
        return false;
    }
    /** 같은 줄의 헤더 칸이 앞 칸 위로 겹쳤나 — 🐛 [2026-12-09] 캘린더 헤더는 가운데 날짜 묶음(.btn-group, min-width:0)이
     *  줄어들며 가운데 정렬로 **양옆으로 넘쳐** '📌 핀셋 업무' 를 덮었다(실측 1280px 처음 열 때 46px). 헤더 자체는 안 넘치고
     *  묶음도 scrollWidth 가 안 늘어 위 두 판정이 못 잡았다. 묶음은 안의 칸들로 풀어서 본다. */
    function overlaps(h) {
        var items = [];
        // ⚠️ 띄워 둔 칸(absolute·fixed)은 빼고 — 선택상자 위에 얹은 아이콘 겉면(.sel-ico-face, js/19)은 일부러 겹쳐 있다
        var flow = function (el) { var p = getComputedStyle(el).position; return p !== 'absolute' && p !== 'fixed'; };
        [].forEach.call(h.children, function (c) {
            if (!isShown(c) || !flow(c)) return;
            if (c.classList.contains('btn-group')) [].forEach.call(c.children, function (k) { if (isShown(k) && flow(k)) items.push(k); });
            else items.push(c);
        });
        var prev = null;
        for (var i = 0; i < items.length; i++) {
            var r = items[i].getBoundingClientRect();
            if (r.width < 1) continue;
            if (prev && Math.abs((r.top + r.bottom) - (prev.top + prev.bottom)) < 16 && r.left < prev.right - 2) return true;
            prev = r;
        }
        return false;
    }
    function broken(h) {
        if (h.scrollWidth > h.clientWidth + 1) return true;
        if (overlaps(h)) return true;
        var bs = headerButtons(h);
        for (var i = 0; i < bs.length; i++) {
            var b = bs[i];
            if (!isShown(b)) continue;
            if (textWraps(b)) return true;                 // 글자가 두 줄 이상 = 세로로 깨짐
        }
        var ti = h.querySelector('h2, #table-info-text');
        if (ti && textWraps(ti)) return true;
        // ⚠️ 단추 묶음(.btn-group)의 scrollWidth 는 보지 않는다 — 눈으로 멀쩡한 캘린더 헤더(1366px)가 그 한 줄로 접혔다(실측).
        //    대신 묶음 안 칸들이 **여러 줄로 흩어졌나**를 본다(일일 보고 ‹ 날짜 › 📅 가 세 줄이 됐다 — 글자 검사로는 안 잡혔다).
        var gs = h.querySelectorAll(':scope > .btn-group');
        for (var j = 0; j < gs.length; j++) {
            var kids = [].filter.call(gs[j].children, isShown), mids = [];
            for (var k = 0; k < kids.length; k++) {
                var r = kids[k].getBoundingClientRect(), m = r.top + r.height / 2;
                if (mids.length && mids.every(function (x) { return Math.abs(x - m) > 6; })) return true;
                mids.push(m);
            }
        }
        return false;
    }
    var _busy = false;
    function off() { try { return localStorage.getItem('gantt_hdr_fit_off') === '1'; } catch (e) { return false; } }   // 끄기: 콘솔에서 localStorage.gantt_hdr_fit_off='1'
    function fit(h) {
        if (_busy || !isShown(h)) return;
        if (off()) { h.classList.remove('hfit-1', 'hfit-2'); return; }
        _busy = true;
        try {
            prep(h);
            h.classList.remove('hfit-1', 'hfit-2');
            if (!broken(h)) return;
            h.classList.add('hfit-1');
            if (!broken(h)) return;
            h.classList.add('hfit-2');
        } finally {
            _busy = false;
            var f = h.querySelector('.hdr-find');            // 공용 찾기도 지금 폭으로 다시 잰다
            if (f && f._hdrFit) { try { f._hdrFit(true); } catch (e) { /* 무시 */ } }
        }
    }
    function watch(h) {
        if (_seen ? _seen.has(h) : h._hfitOn) return;
        if (_seen) _seen.add(h); else h._hfitOn = true;
        if (h.id !== 'elec-bom-tools') h.classList.add('hfit-h');   // 페이지 제목 줄 — 접는 모양은 styles.css 한 벌(BOM 창은 제 규칙)
        var t = 0;
        // ⚠️ rAF 로 미루지 않는다 — 그리기가 쉬는 동안 rAF 가 안 오면 t 가 영영 남아 그 뒤 신호를 전부 버린다
        var later = function () { clearTimeout(t); t = setTimeout(function () { t = 0; fit(h); }, 30); };
        if (window.ResizeObserver) new ResizeObserver(later).observe(h);
        // 글자가 바뀌면(언어 전환·월 보기 ↔ 하루 보기·날짜) 다시 — 우리가 감싸는 것도 여기 걸리지만 prep 은 두 번 감싸지 않는다
        new MutationObserver(later).observe(h, { childList: true, subtree: true, characterData: true });
        fit(h);
    }
    function scan() { [].slice.call(document.querySelectorAll(SEL)).forEach(watch); }
    window._hdrFitScan = scan;
    window._hdrTextWraps = textWraps;   // 하네스가 같은 판정을 쓴다
    window._hdrBroken = broken;
    window._hdrFitNow = function () { [].slice.call(document.querySelectorAll(SEL)).forEach(fit); };   // 하네스·디버그용

    function init() {
        scan();
        setTimeout(scan, 1500);   // 런타임에 만들어지는 헤더(문서 페이지 등)
        // 탭을 바꾸면 그 탭 헤더가 보이기 시작한다 — 숨어 있을 땐 잴 수 없어서 그때 잰다
        if (typeof window.switchTab === 'function' && !window.switchTab._hfit) {
            var orig = window.switchTab;
            var w = function () { var r = orig.apply(this, arguments); setTimeout(function () { scan(); window._hdrFitNow(); }, 0); return r; };
            w._hfit = true;
            Object.keys(orig).forEach(function (k) { try { w[k] = orig[k]; } catch (e) { /* 무시 */ } });
            window.switchTab = w;
        }
        // 🧲 넓은 모달이 붙거나 떨어지면(js/19 _modalDockSync) 페이지 폭이 바뀐다 — ResizeObserver 를 기다리지 않고 바로 다시 잰다
        if (typeof window._modalDockSync === 'function' && !window._modalDockSync._hfit) {
            var ds = window._modalDockSync;
            var dw = function () { var r = ds.apply(this, arguments); setTimeout(window._hdrFitNow, 0); return r; };
            dw._hfit = true;
            window._modalDockSync = dw;
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 600); });
    else setTimeout(init, 600);
})();
