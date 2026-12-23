// ↩ 모든 창의 [← 돌아가기] (2026-12-23 사용자 요청 "모든 모달창 돌아가기 기능 기본으로")
//    창을 하나하나 고치지 않는다 — `_makeDraggable`(js/19)을 거치는 창이면 열릴 때 저절로 붙는다. 새 창도 할 일이 없다.
//    ■ 어디에 — 아래 버튼 줄이 있으면 그 줄 맨 왼쪽, 없으면 아래에 줄 하나. 세로 공간이 중요한 창(MODAL_BACK_HEADER)·아래에 안 들어가는 창은 제목 줄에 ← 아이콘.
//    ■ 누르면 — 그 창의 ✕ 를 그대로 눌러 닫고(초안 저장·정리가 똑같이 돈다) **창을 연 자리**로: 탭·겹친 창·스크롤을 되돌리고 누른 줄을 깜박인다(js/83 `openerOf`·`goBack`).
//      ✕ 가 확인을 물어 닫히지 않았으면 아무 데도 안 간다. 저절로 뜬 창은 돌아갈 자리가 없어 닫기만 한다.
//    ■ 제 돌아가기가 따로 있는 창(일일 노트·이슈 카드·메일 원문·캘린더 날짜 창)은 그것을 쓴다 — `data-nav-back` 이나 OWN 의 id 가 있으면 안 단다.
//    끄기: localStorage.gantt_modal_back_off = '1'
(function () {
    'use strict';
    // 데이터 — 제목 줄에 다는 창: 플래너 화면·도면·그림·다이어그램·AI 문답(세로 공간) · 새 프로젝트 마법사(아래에 [이전] 이 있어 헷갈린다)
    window.MODAL_BACK_HEADER = window.MODAL_BACK_HEADER || ['pv-box', 'bomplace-box', 'ep-lightbox-box', 'bdiag-box', 'gantt-qa-box', 'npw-box'];
    window.MODAL_BACK_STEP = window.MODAL_BACK_STEP || {};   // 창 안에서 한 단계만 물러나는 창: { 상자 id: 함수 } — true 를 돌려주면 거기서 끝(닫지 않는다)
    window.MODAL_BACK_SKIP = window.MODAL_BACK_SKIP || [];   // 아예 안 다는 창
    var OWN = '[data-nav-back]:not([data-auto]), #cal-day-popup-back, #inbox-mailraw-back-btn';
    try { if (localStorage.getItem('gantt_modal_back_off') === '1') return; } catch (e) { /* 저장소를 못 쓰면 켠 채로 */ }

    var _st = {};              // 상자 id → { o: 연 자리, keep: 접거나 페이지를 옮겨 숨은 것 }
    var _wired = new WeakSet(), _seen = new WeakSet(), _going = false;
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var tip = function () { return T('창을 닫고 연 자리로', 'Close and go back to where you opened this'); };
    function rootOf(box) {     // 겉 요소 — 창을 품은 가장 바깥 고정 요소
        for (var p = box, r = box; p && p !== document.body; p = p.parentElement) { if (p.id && getComputedStyle(p).position === 'fixed') r = p; }
        return r;
    }
    function closeBtnOf(box) {
        var h = window._mreszHeaderIds && document.getElementById(window._mreszHeaderIds[box.id] || '');
        return (h && box.contains(h) && window._findModalCloseBtn(h)) || window._findModalCloseBtn(box.firstElementChild) || null;
    }
    function kids(box) {
        return Array.prototype.filter.call(box.children, function (e) { return !/^(STYLE|SCRIPT)$/.test(e.tagName) && e.offsetHeight && !/absolute|fixed/.test(getComputedStyle(e).position); });
    }
    /** 아래 버튼 줄인가 — 낮고, 버튼이 있고, 입력칸이 없고, 윗선이 있거나 오른쪽으로 모은 줄 */
    function isFooter(el) {
        if (!el || el.offsetHeight > 72 || !el.querySelector('button') || el.querySelector('input, textarea, select')) return false;
        var c = getComputedStyle(el);
        return parseFloat(c.borderTopWidth) >= 1 || (c.display === 'flex' && /end|right/.test(c.justifyContent));   // 크롬은 flex-end 를 flow-end 로도 돌려준다
    }
    function make(box, where) {
        var t = document.createElement('div'), b;
        if (where === 'header') {
            b = document.createElement('button');
            b.type = 'button'; b.className = 'modal-back-btn modal-icon-btn';
            b.innerHTML = '<i class="ti ti-arrow-left"></i>';
            b.addEventListener('mousedown', function (e) { e.stopPropagation(); });   // 제목 줄은 끌기 손잡이
        } else {
            t.innerHTML = window._nav.backBtnHtml('', '');
            b = t.firstChild; b.removeAttribute('onclick'); b.type = 'button';
            b.style.flex = '0 0 auto'; b.style.whiteSpace = 'nowrap';
        }
        b.setAttribute('data-nav-back', ''); b.setAttribute('data-auto', where);
        b.title = tip();
        b.addEventListener('click', function (e) { e.stopPropagation(); window._modalBackGo(box.id); });
        return b;
    }
    function toHeader(box) {
        var x = closeBtnOf(box); if (!x) return;
        var b = make(box, 'header');
        b.setAttribute('style', x.getAttribute('style') || ''); b.style.marginLeft = '';
        var g = x.parentNode; g.insertBefore(b, g.classList && g.querySelector(':scope > .modal-min-btn') ? g.firstChild : x);
    }
    function ensure(box) {
        if (!box || !box.isConnected || !window._nav || !window._mreszIsShown(box) || window.MODAL_BACK_SKIP.indexOf(box.id) >= 0) return;
        var auto = box.querySelector('[data-nav-back][data-auto]');
        if (box.querySelector(OWN)) { if (auto) drop(auto); return; }
        if (auto) {
            if (auto.getAttribute('data-auto') !== 'header') { var tx = '← ' + T('돌아가기', 'Back'); if (auto.textContent !== tx) auto.textContent = tx; }
            auto.title = tip();
            // 버튼 줄이 뒤에 다시 그려졌으면(내 줄이 끝이 아니면) 다시 단다
            var mine = auto.closest('[data-back-row]'), k0 = kids(box);
            if (!mine || k0[k0.length - 1] === mine) return;
            drop(auto);
        }
        if (!closeBtnOf(box)) return;
        if (window.MODAL_BACK_HEADER.indexOf(box.id) >= 0) { toHeader(box); return; }
        var k = kids(box), last = k[k.length - 1];
        if (k.length > 1 && isFooter(last)) {
            var h0 = last.offsetHeight, w0 = last.scrollWidth - last.clientWidth, b = make(box, 'footer'), c = getComputedStyle(last);
            if (c.display === 'flex') { if (/end|right|center|space/.test(c.justifyContent)) b.style.marginRight = 'auto'; else if (!parseFloat(c.columnGap)) b.style.marginRight = '8px'; }
            else if (/right|end|center/.test(c.textAlign)) b.style.cssFloat = 'left'; else b.style.marginRight = '8px';
            last.insertBefore(b, last.firstChild);
            if (last.offsetHeight <= h0 + 8 && last.scrollWidth - last.clientWidth <= Math.max(0, w0) + 1) { watch(last, box); return; }
            b.remove();       // 줄이 바뀌거나 넘치면 따로 한 줄
        }
        var row = document.createElement('div');
        row.setAttribute('data-back-row', '');
        row.style.cssText = 'flex-shrink:0; padding:9px 17px; border-top:1px solid #eee;';
        row.appendChild(make(box, 'row'));
        box.appendChild(row);
        var br = box.getBoundingClientRect(), rr = row.getBoundingClientRect();
        if (rr.bottom > br.bottom + 2 && box.scrollHeight <= box.clientHeight + 2 || rr.top >= br.bottom) { row.remove(); toHeader(box); }   // 아래가 잘리는 창
    }
    function drop(b) { var r = b.closest('[data-back-row]'); (r || b).remove(); }
    function watch(el, box) {   // 내용을 통째로 다시 그리는 창 — 단추가 지워지면 다시 단다
        if (_seen.has(el)) return;
        _seen.add(el);
        var t = 0;
        new MutationObserver(function () { if (t) return; t = setTimeout(function () { t = 0; ensure(box); }, 0); }).observe(el, { childList: true });
    }
    function wire(box) {
        watch(box, box);
        var x = closeBtnOf(box);
        if (x && !_wired.has(x)) { _wired.add(x); x.addEventListener('click', function () { var s = _st[box.id]; if (s) s.closing = true; }, true); }
    }

    // ── js/19 가 부르는 자리 ────────────────────────────────────────────────
    window._modalBackShown = function (box) {
        if (!box || !box.id) return;
        var s = _st[box.id];
        if (s && s.keep) s.keep = false;                       // 접었다 편 것 · 페이지를 옮겼다 돌아온 것 — 처음 연 자리를 지킨다
        else _st[box.id] = { o: window._nav ? window._nav.openerOf(s ? s.o : null, [rootOf(box).id], true) : null };   // s 가 남아 있으면 상자를 다시 만든 창 — 창 안에서 누른 것이면 처음 연 자리를 지킨다
        ensure(box); wire(box);
        setTimeout(function () { ensure(box); wire(box); }, 60);   // 열고 나서 내용을 채우는 창
    };
    window._modalBackHidden = function (box) {
        var s = box && _st[box.id]; if (!s) return;
        var parked = !!box.closest('.page-parked'), min = !!(window._modalMinimized && window._modalMinimized[box.id]);
        if (!s.closing && (parked || min)) s.keep = true; else delete _st[box.id];
    };
    window._modalBackGo = function (id) {
        var box = document.getElementById(id); if (!box) return;
        var step = window.MODAL_BACK_STEP[id];
        if (step) { _going = true; try { if (step()) return; } catch (e) { console.warn('[modal-back]', id, e); } finally { _going = false; } }
        var o = (_st[id] || {}).o || null, x = closeBtnOf(box), root = rootOf(box);
        if (x) x.click(); else root.style.display = 'none';
        var tries = 0;
        (function done() {
            var b = document.getElementById(id);
            if (b && window._mreszIsShown(b)) { if (++tries < 4) setTimeout(done, 60); return; }   // 확인을 물어 안 닫혔으면 그대로
            delete _st[id];
            _going = true;
            try { window._nav.goBack(o); } finally { _going = false; }
        })();
    };
    // 이미 열린 창을 다른 자리에서 다시 부른 것(내용만 바뀐다) — 연 자리도 새 자리로. 창을 눌러 앞으로 나온 것은 제 안을 누른 것이라 그대로다.
    if (typeof window.bringModalToFront === 'function') {
        var _bring = window.bringModalToFront;
        window.bringModalToFront = function (rootId) {
            var r = _bring.apply(this, arguments);
            if (!_going && window._nav) Object.keys(_st).forEach(function (id) {
                var b = document.getElementById(id), s = _st[id];
                if (!b || s.keep || !window._mreszIsShown(b) || rootOf(b).id !== rootId || !window._nav.pressedWithin(1500)) return;
                var o = window._nav.openerOf(s.o, [rootId], true), from = o && o.ctx && o.ctx.modalId;
                // 이 창에서 연 창(또는 방금 닫힌 창) 안을 누른 끝에 앞으로 나온 것이면 처음 연 자리를 지킨다 — 닫힌 창의 단추로 돌아갈 수는 없다
                if (from && (!window._mreszIsShown(document.getElementById(from)) || Object.keys(_st).some(function (k) {
                    var kb = document.getElementById(k), ko = _st[k].o; return kb && ko && ko.ctx && ko.ctx.modalId === rootId && rootOf(kb).id === from; }))) return;
                s.o = o;
            });
            return r;
        };
    }
    window._modalBackState = function (id) { return _st[id] || null; };   // 시험·진단용
})();
