// ⌨️ [2026-12-01 사용자 요청] 빈 칸에서 → (오른쪽 방향키) = 칸에 적힌 예시 글을 그대로 채운다 — 앱 전체 기본 기능.
//    "3. ELECTRIC SPEC 에서 SPEC·NOTE 모두 방향키 오른쪽 누르면 기본 예시 적어줘 (앱 전체에 기본 기능으로)".
//
//    · 예시는 칸의 placeholder 중 **예시 표시로 시작하는 것만** 쓴다(`PLACEHOLDER_EXAMPLE.prefixes`, 데이터) —
//      'YYYY-MM-DD' 나 '검색…' 같은 안내 글은 예시가 아니라서 안 채운다.
//    · **빈 칸일 때만** 한다. 빈 칸에서 → 는 원래 아무 일도 안 하므로 다른 동작을 빼앗지 않는다.
//    · 한글 입력 중(조합 중)·수정 키(Shift/Ctrl/Alt)와 함께 누른 → 는 건드리지 않는다.
//    · 값을 넣은 뒤 input·change 를 보낸다 — 칸마다 붙은 저장 코드가 사람이 친 것과 똑같이 받는다.
//    끄기: localStorage.gantt_ph_example_off = '1'
(function () {
    'use strict';
    window.PLACEHOLDER_EXAMPLE = window.PLACEHOLDER_EXAMPLE || {
        prefixes: ['예:', '예)', '예시:', '예 :', 'e.g.', 'e.g', 'ex)', 'ex:', 'Ex)', 'Ex:', 'E.g.']
    };
    var exampleOf = function (el) {
        var ph = String(el.getAttribute('placeholder') || '').trim();
        if (!ph) return '';
        var pf = window.PLACEHOLDER_EXAMPLE.prefixes || [];
        for (var i = 0; i < pf.length; i++) {
            if (ph.toLowerCase().indexOf(pf[i].toLowerCase()) === 0) return ph.slice(pf[i].length).trim();
        }
        return '';
    };
    window._phExampleOf = exampleOf;
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
        if (e.isComposing || e.keyCode === 229) return;
        var el = e.target;
        if (!el || !(el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
        if (el.tagName === 'INPUT' && !/^(text|search|)$/i.test(el.type || '')) return;
        if (el.readOnly || el.disabled || el.value !== '') return;
        try { if (localStorage.getItem('gantt_ph_example_off') === '1') return; } catch (x) { /* 무시 */ }
        var ex = exampleOf(el);
        if (!ex) return;
        e.preventDefault();
        el.value = ex;
        try { el.setSelectionRange(ex.length, ex.length); } catch (x) { /* 일부 타입 */ }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }, true);
})();
