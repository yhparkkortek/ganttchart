// ↩️↪️ [2026-12-04 사용자 요청 "앱 전체에서 CTRL+Z CTRL+Y 기능이 기본적으로 동작되도록"]
//    앱 전체 입력칸 되돌리기 — 간트 밖 페이지(Summary·Customer SPEC·M.C·Document·주소록·설정 모달 …)
//
//    예전엔 Ctrl+Z/Y 가 간트 스냅샷(js/04e) 하나뿐이었고, 그것도 탭을 안 가려서
//    다른 페이지에서 누르면 **보이지 않는 간트 데이터**가 조용히 되돌아갔다.
//    페이지마다 데이터 모양이 달라(tabData·문서·주소록…) 스냅샷을 일일이 만들지 않고,
//    **사람이 바꾼 입력칸 하나 = 기록 한 줄**로 잡는다(페이지 코드 무수정):
//      - focusin 에서 옛 값을 기억 → 사람이 일으킨 change(isTrusted) 때 옛→새 값을 쌓는다.
//      - Ctrl+Z: 지금 보이는 칸 중 가장 최근 기록을 옛 값으로 되돌리고 input·change 를 보낸다
//        → 각 페이지의 원래 저장 코드가 그대로 받는다(저장 표시·자동저장 포함).
//      - Ctrl+Y / Ctrl+Shift+Z: 다시 실행.
//    규칙:
//      ⚠️ 글자를 치는 중(텍스트 칸에 커서)이면 브라우저 기본 되돌리기에 맡긴다(글자 단위가 더 자연스럽다).
//      ⚠️ 간트 탭은 js/04e 스냅샷이 맡는다(간트 칸은 여기서 기록하지 않는다).
//      ⚠️ 다른 화면이 이미 처리한 키(defaultPrevented — 라벨 도안 창 등)는 건드리지 않는다.
//      ⚠️ 코드가 바꾼 값(isTrusted=false)은 기록하지 않는다 — 자동 채우기까지 되돌리면 엉뚱하다.
//      ⚠️ 행 추가·삭제처럼 칸이 아닌 조작은 못 되돌린다(칸이 다시 그려져 사라지면 id 로 한 번 더 찾고, 없으면 그렇다고 말한다).
//    끄기: localStorage.gantt_field_undo_off = '1'
(function () {
    'use strict';
    if (window._fieldUndo) return;
    var OFF = function () { try { return localStorage.getItem('gantt_field_undo_off') === '1'; } catch (e) { return false; } };
    var MAX = 100;
    var undoStack = [], redoStack = [];
    var before = new WeakMap();   // 칸 → focus 때 값

    var TEXT_TYPES = { text: 1, search: 1, email: 1, url: 1, tel: 1, number: 1, password: 1, date: 1, 'datetime-local': 1, month: 1, week: 1, time: 1, '': 1 };
    function isTextEditing(el) {
        if (!el) return false;
        if (el.isContentEditable) return true;
        if (el.tagName === 'TEXTAREA') return true;
        if (el.tagName === 'INPUT') return !!TEXT_TYPES[(el.getAttribute('type') || '').toLowerCase()];
        return false;
    }
    function isField(el) {
        if (!el || !el.tagName) return false;
        var t = el.tagName;
        if (t !== 'INPUT' && t !== 'TEXTAREA' && t !== 'SELECT') return false;
        if (t === 'INPUT') {
            var ty = (el.getAttribute('type') || '').toLowerCase();
            if (ty === 'file' || ty === 'password' || ty === 'button' || ty === 'submit' || ty === 'reset' || ty === 'hidden' || ty === 'search') return false;
        }
        if (el.closest('#tab-gantt')) return false;          // 간트는 js/04e 스냅샷
        if (el.closest('.hdr-find, .hdr-find-pop, [data-no-field-undo]')) return false;  // 찾기칸 등
        return true;
    }
    function valOf(el) {
        var ty = (el.getAttribute && el.getAttribute('type') || '').toLowerCase();
        if (ty === 'checkbox' || ty === 'radio') return el.checked;
        return el.value;
    }
    function setVal(el, v) {
        var ty = (el.getAttribute('type') || '').toLowerCase();
        if (ty === 'checkbox' || ty === 'radio') el.checked = !!v; else el.value = v;
    }
    function visible(el) { return !!(el && el.isConnected && el.getClientRects().length); }
    function activeTab() { var p = document.querySelector('.tab-panel.active'); return p ? p.id.replace(/^tab-/, '') : ''; }
    function toast(m, k) { if (window.showToast) window.showToast(m, k || 'info'); }
    function t(ko, en) { return window._t ? window._t(ko, en) : ko; }

    document.addEventListener('focusin', function (e) {
        var el = e.target;
        if (isField(el)) before.set(el, valOf(el));
    }, true);

    document.addEventListener('change', function (e) {
        if (!e.isTrusted || OFF()) return;
        var el = e.target;
        if (!isField(el)) return;
        var nv = valOf(el);
        var ov = before.has(el) ? before.get(el) : undefined;
        // 라디오는 바뀐 칸만 change 를 받는다 — 같은 이름의 이전 선택을 같이 기억
        var radioPrev = null;
        if ((el.getAttribute('type') || '').toLowerCase() === 'radio' && el.name) {
            radioPrev = before.get(el.form || document) || null;
        }
        if (ov === undefined) ov = (typeof nv === 'boolean') ? !nv : '';
        if (ov === nv) return;
        undoStack.push({ el: el, id: el.id || '', old: ov, nv: nv, radioPrev: radioPrev });
        if (undoStack.length > MAX) undoStack.shift();
        redoStack = [];
        before.set(el, nv);
    }, true);

    // 라디오: 누르기 직전 같은 이름에서 켜져 있던 것을 기억
    document.addEventListener('pointerdown', function (e) {
        var el = e.target && e.target.closest && e.target.closest('input[type=radio]');
        if (!el || !el.name) return;
        var root = el.form || document;
        var on = root.querySelector('input[type=radio][name="' + (window.CSS && CSS.escape ? CSS.escape(el.name) : el.name) + '"]:checked');
        before.set(root, on && on !== el ? on : null);
    }, true);

    function resolve(rec) {
        if (visible(rec.el)) return rec.el;
        if (rec.id) { var n = document.getElementById(rec.id); if (visible(n)) { rec.el = n; return n; } }
        return null;
    }
    function apply(rec, toOld) {
        var el = resolve(rec);
        if (!el) return false;
        var v = toOld ? rec.old : rec.nv;
        var ty = (el.getAttribute('type') || '').toLowerCase();
        if (ty === 'radio' && toOld) {
            el.checked = false;
            if (rec.radioPrev && rec.radioPrev.isConnected) { rec.radioPrev.checked = true; el = rec.radioPrev; }
        } else setVal(el, v);
        before.set(el, valOf(el));
        try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
        try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        var o = el.style.outline, oo = el.style.outlineOffset;
        el.style.outline = '2px solid var(--ui-accent, #00707d)'; el.style.outlineOffset = '1px';
        setTimeout(function () { el.style.outline = o; el.style.outlineOffset = oo; }, 900);
        return true;
    }
    // 지금 보이는 칸의 가장 최근 기록 — 다른 페이지 기록은 그 페이지로 돌아갈 때까지 그대로 둔다
    function takeLast(stack) {
        for (var i = stack.length - 1; i >= 0; i--) {
            if (resolve(stack[i])) return stack.splice(i, 1)[0];
        }
        return null;
    }
    function undo() {
        var rec = takeLast(undoStack);
        if (!rec) { toast(t('이 화면에서 되돌릴 입력이 없습니다.', 'Nothing to undo on this page.')); return false; }
        apply(rec, true); redoStack.push(rec); return true;
    }
    function redo() {
        var rec = takeLast(redoStack);
        if (!rec) { toast(t('다시 실행할 입력이 없습니다.', 'Nothing to redo.')); return false; }
        apply(rec, false); undoStack.push(rec); return true;
    }

    // 창(window) 단계 — 문서 단계의 전용 처리(라벨 도안 창 등)가 먼저 돈다
    window.addEventListener('keydown', function (e) {
        if (OFF() || e.defaultPrevented || e.altKey) return;
        if (!(e.ctrlKey || e.metaKey)) return;
        var k = e.key;
        var isZ = (k === 'z' || k === 'Z'), isY = (k === 'y' || k === 'Y');
        if (!isZ && !isY) return;
        if (isTextEditing(document.activeElement)) return;   // 글자 되돌리기는 브라우저 기본
        if (activeTab() === 'gantt') return;                 // 간트는 js/04e
        e.preventDefault();
        if (isZ && !e.shiftKey) undo(); else redo();
    });

    window._fieldUndo = { undo: undo, redo: redo, stacks: function () { return { undo: undoStack.length, redo: redoStack.length }; }, reset: function () { undoStack = []; redoStack = []; } };
})();
