// ↩ 모든 창의 [← 돌아가기] (2026-12-23 사용자 요청 "모든 모달창 돌아가기 기능 기본으로")
//    창을 하나하나 고치지 않는다 — `_makeDraggable`(js/19)을 거치는 창이면 열릴 때 저절로 붙는다. 새 창도 할 일이 없다.
//    ■ 어디에 — 모든 창이 **제목 줄** 오른쪽 아이콘 묶음 맨 앞의 ← (2026-12-23 사용자 요청 "모달 헤더로 가는게 맞는 것 같음" — 전엔 아래 버튼 줄·새 줄·제목 줄 셋으로 갈렸다).
//    ■ 누르면 — 그 창의 ✕ 를 그대로 눌러 닫고(초안 저장·정리가 똑같이 돈다) **창을 연 자리**로: 탭·겹친 창·스크롤을 되돌리고 누른 줄을 깜박인다(js/83 `openerOf`·`goBack`).
//      ✕ 가 확인을 물어 닫히지 않았으면 아무 데도 안 간다. 저절로 뜬 창은 돌아갈 자리가 없어 닫기만 한다.
//    ■ 창 안에서 한 단계 물러나거나 갈 자리를 따로 아는 창(일일 노트·이슈 카드·메일 원문·캘린더 날짜 창)은 같은 단추가 제 함수를 부른다 — `MODAL_BACK_OWN`.
//    끄기: localStorage.gantt_modal_back_off = '1'
(function () {
    'use strict';
    // 데이터 — 제 함수로 돌아가는 창: 상자 id → { go: 누르면, tip: 말풍선 }
    window.MODAL_BACK_OWN = window.MODAL_BACK_OWN || {
        'daily-box': { go: function () { window._dailyNoteBack(false); }, tip: function () { return T('창을 닫고 연 자리로 — 적던 글은 초안으로 남습니다', 'Close and go back — your text is kept as a draft'); } },
        'daily-view-box': { go: function () { window._dailyNoteBack(true); } },
        'wb-box': { go: function () { window._wbBack(); }, tip: function () { return T('보드에서 고른 카드면 보드로, 아니면 연 자리로', 'Back to the board, or to where you opened this'); } },
        'cal-day-popup-modal': { go: function () { window._calPopBack(); }, tip: function () { return T('창을 닫고 캘린더의 누른 자리로', 'Close and return to the calendar'); } },
        'inbox-mailraw-box': { go: function () { window._mailRawBack(); }, tip: function () { var o = window._mailRawOpener; return o && o.label ? T('이 원문을 연 자리로 돌아갑니다: ', 'Back to where you opened this: ') + o.label : tip(); } }
    };
    window.MODAL_BACK_STEP = window.MODAL_BACK_STEP || {};   // 창 안에서 한 단계만 물러나는 창: { 상자 id: 함수 } — true 를 돌려주면 거기서 끝(닫지 않는다)
    window.MODAL_BACK_SKIP = window.MODAL_BACK_SKIP || ['drive-file-modal'];   // 아예 안 다는 창 — 프로젝트 불러오기: 시작 화면이라 돌아갈 자리가 없다(2026-12-23 사용자 지적)
    try { if (localStorage.getItem('gantt_modal_back_off') === '1') return; } catch (e) { /* 저장소를 못 쓰면 켠 채로 */ }

    var _st = {};              // 상자 id → { o: 연 자리, keep: 접거나 페이지를 옮겨 숨은 것 }
    var _wired = new WeakSet(), _seen = new WeakSet(), _going = false;
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var tip = function () { return T('창을 닫고 연 자리로', 'Close and go back to where you opened this'); };
    function tipOf(box) { var w = window.MODAL_BACK_OWN[box.id]; return w && w.tip ? w.tip() : tip(); }
    function rootOf(box) {     // 겉 요소 — 창을 품은 가장 바깥 고정 요소
        for (var p = box, r = box; p && p !== document.body; p = p.parentElement) { if (p.id && getComputedStyle(p).position === 'fixed') r = p; }
        return r;
    }
    function closeBtnOf(box) {
        var h = window._mreszHeaderIds && document.getElementById(window._mreszHeaderIds[box.id] || '');
        return (h && box.contains(h) && window._findModalCloseBtn(h)) || window._findModalCloseBtn(box.firstElementChild) || null;
    }
    function make(box) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'modal-back-btn modal-icon-btn';
        b.innerHTML = '<i class="ti ti-arrow-left"></i>';
        ['mousedown', 'touchstart'].forEach(function (ev) { b.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });   // 제목 줄은 끌기 손잡이
        b.setAttribute('data-nav-back', ''); b.addEventListener('mouseenter', function () { b.title = tipOf(box); });
        b.addEventListener('click', function (e) { e.stopPropagation(); window._modalBackGo(box.id); });
        return b;
    }
    function ensure(box) {
        if (!box || !box.isConnected || !window._nav || !window._mreszIsShown(box) || window.MODAL_BACK_SKIP.indexOf(box.id) >= 0) return;
        var b = box.querySelector('[data-nav-back]');
        if (!b) {
            var x = closeBtnOf(box); if (!x) return;      // ✕ 없는 작은 물음창
            var g = x.parentNode, grouped = !!g.querySelector(':scope > .modal-min-btn');
            b = make(box);
            b.setAttribute('style', x.getAttribute('style') || ''); b.style.marginLeft = '';
            if (!grouped && g.id && g.id === (window._mreszHeaderIds || {})[box.id]) {   // ✕ 하나만 있는 제목 줄 — 묶어야 ← 가 가운데로 안 밀린다(js/19 최소화 단추와 같은 방식)
                var s = document.createElement('span');
                s.style.cssText = 'display:inline-flex; align-items:center; gap:6px; flex-shrink:0;';
                if (x.style.marginLeft === 'auto') { s.style.marginLeft = 'auto'; x.style.marginLeft = ''; }
                g.insertBefore(s, x); s.appendChild(b); s.appendChild(x);
            } else g.insertBefore(b, g.querySelector(':scope > .modal-fitreset-btn, :scope > .modal-min-btn') || x);
        }
        b.title = tipOf(box);
        b.setAttribute('aria-label', T('돌아가기', 'Back'));
    }
    function watch(el, box) {   // 내용을 통째로 다시 그리는 창 — 단추가 지워지면 다시 단다
        if (_seen.has(el)) return;
        _seen.add(el);
        var t = 0;
        new MutationObserver(function () { if (t) return; t = setTimeout(function () { t = 0; ensure(box); }, 0); }).observe(el, { childList: true });
    }
    function wire(box) {
        watch(box, box);
        var h = document.getElementById((window._mreszHeaderIds || {})[box.id] || ''); if (h && box.contains(h)) watch(h, box);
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
        if (window.MODAL_BACK_OWN[id]) { window.MODAL_BACK_OWN[id].go(); return; }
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
