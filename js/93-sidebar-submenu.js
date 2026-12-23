// ══════════════════════════════════════════════════════
// 📂 사이드바 하위 메뉴(아코디언) — 2026-12-04 사용자 요청
//    "문서가 선택된 상태에서 문서를 한번 더 클릭하면 드롭다운 항목들이 하위 메뉴로 보이고
//     한번 더 클릭하면 접히고 선택하고"
//
// ■ 동작
//   · 그 페이지가 **이미 열려 있을 때** 사이드바 항목을 한 번 더 누르면 → 헤더 드롭다운과 같은 항목이
//     그 아래로 펼쳐진다. 다시 누르면 접힌다. 하위 항목을 누르면 그 화면으로 바뀐다(드롭다운과 같은 함수).
//   · 페이지가 열려 있지 않으면 예전처럼 그 페이지로 가기만 한다(이 파일은 끼어들지 않는다).
//   · 사이드바가 접혀(아이콘만) 있으면 아래로 펼치지 않고 아이콘 오른쪽에 하위 메뉴를 띄운다(#sb-fly, 2026-12-23).
//   · 다른 페이지로 가면 접는다.
//
// ■ 목록은 새로 만들지 않는다 — 각 헤더 드롭다운이 쓰는 원본·순서 키를 그대로 쓴다(`SB_SUBMENUS`, 데이터).
//   순서는 js/19b `_ddReorder.order(<드롭다운의 저장 키>)` — 드롭다운에서 끌어 바꾼 순서가 그대로 따라온다.
//   숨긴 서식(문서 `hidden`)은 `_docVisibleForms()` 가 이미 거른다.
//
// ■ 드롭다운 ↔ 하위 메뉴 동기화 — 화면을 바꾸는 함수(_docPick·_switchElecView·_switchAlarmView·switchTab)를
//   감싸서, 어느 쪽에서 고르든 하위 메뉴 강조를 다시 칠한다(드롭다운은 열 때마다 지금 값으로 그리므로 원래 맞다).
//
// ■ 사이드바 끌어서 순서 바꾸기(js/23 · js/19b)와 부딪치지 않게
//   · 하위 메뉴는 `.sb-item` 이 아니라 **형제 div**(`#sb-sub`)이고 `data-tab` 이 없다 — 저장되는 순서에 안 섞인다.
//   · 메인 메뉴 끌기가 시작되면 접는다(끌린 항목만 옮겨지고 하위 메뉴가 엉뚱한 자리에 남지 않게).
//   · 하위 항목도 끌어서 순서를 바꾼다(2026-12-04 사용자 요청) — 헤더 드롭다운과 **같은 저장 키**(`orderKey`)라 한쪽에서 바꾸면 둘 다 바뀐다.
//     하위 항목은 `#sb-sub` 안에서만 움직인다(메인 메뉴 끌기는 `.sb-item` 에만 걸려 있어 안 섞인다).
//   · 가로채기는 #sb-nav 의 capture 단계 click 한 곳 — 항목 HTML(onclick)은 손대지 않는다.
//
// 끄기: localStorage.gantt_sb_submenu_off = '1'
(function () {
    'use strict';
    try { if (localStorage.getItem('gantt_sb_submenu_off') === '1') return; } catch (e) { /* 무시 */ }

    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var tag = function (s) { return '<span class="sb-sub-tag">' + esc(s) + '</span>'; };
    var order = function (key, items, idOf) { return window._ddReorder ? window._ddReorder.order(key, items, idOf) : items; };

    /**
     * 사이드바 항목(data-tab) → 하위 메뉴 정의. 새 페이지 드롭다운이 생기면 여기 한 줄.
     *   items()  : [{ id, labelHtml, group?, groupHtml? }] — 헤더 드롭다운과 같은 원본·같은 순서
     *   current(): 지금 보고 있는 항목 id
     *   pick(id) : 그 화면으로 바꾸기 — 드롭다운이 부르는 함수 그대로
     */
    var SB_SUBMENUS = {
        document: {
            orderKey: 'gantt_docform_order_v1',   // 헤더 드롭다운과 같은 저장 키 — 어느 쪽에서 끌어도 둘 다 바뀐다
            items: function () {
                var forms = window._docVisibleForms ? window._docVisibleForms() : [];
                return order('gantt_docform_order_v1', forms, function (f) { return f.id; }).map(function (f) {
                    return { id: f.id, labelHtml: (f.icon || '📄') + ' ' + esc(f.label) + (f.builder ? tag('PPT') : '') };   // 드롭다운과 같은 꼬리표
                });
            },
            current: function () { return (window._docState || {}).formId; },
            pick: function (id) { if (window._docPick) window._docPick(id); }
        },
        elecparts: {
            orderKey: 'gantt_elecview_order_v1',   // 헤더 드롭다운과 같은 저장 키 — 어느 쪽에서 끌어도 둘 다 바뀐다
            items: function () {
                return (window._getElecMenuOptions ? window._getElecMenuOptions() : []).map(function (o) {
                    return { id: o.key, group: o.grp, groupHtml: window._elecGroupHeadHtml(o.grp, 'sb-sub-grp'), labelHtml: (o.icon || '') + ' ' + esc(o.label) + (o.generic ? tag(_t('준비중', 'coming soon')) : '') };
                });
            },
            current: function () { return window._elecView; },
            pick: function (id) { if (window._switchElecView) window._switchElecView(id); }
        },
        alarm: {
            orderKey: 'gantt_alarmview_order_v1',   // 헤더 드롭다운과 같은 저장 키 — 어느 쪽에서 끌어도 둘 다 바뀐다
            items: function () {
                var meta = window.ALARM_VIEW_META || {};
                var opts = Object.keys(meta).map(function (k) { return Object.assign({ key: k }, meta[k]); });
                return order('gantt_alarmview_order_v1', opts, function (o) { return o.key; }).map(function (o) {
                    return { id: o.key, labelHtml: window._alarmViewLabelHtml ? window._alarmViewLabelHtml(o) : esc(o.key) };
                });
            },
            current: function () { return window._alarmView; },
            pick: function (id) { if (window._switchAlarmView) window._switchAlarmView(id); }
        },
        // 🧩 BOM — BOM 표 / 기구뷰어(옛 이름 부품배치) [2026-12-08 사용자 결정 "사이드 메뉴는 BOM 하위 메뉴로"]
        //    부품배치는 페이지가 아니라 BOM 페이지 위 창(js/94)이라 메뉴 하나 = 페이지 하나 규칙을 깨지 않게 하위 항목으로만.
        //    순서는 고정(둘뿐) — orderKey 없음.
        bom: {
            items: function () {
                return [
                    { id: 'table', labelHtml: '📋 ' + esc(_t('BOM 표', 'BOM table')) },
                    { id: 'place', labelHtml: '🧩 ' + esc(_t('기구뷰어', 'Mechanical viewer')) }
                ];
            },
            current: function () { return window.bomPlacementMode && window.bomPlacementMode() === 'mech' ? 'place' : 'table'; },
            pick: function (id) {
                var open = window.bomPlacementMode && window.bomPlacementMode() === 'mech';
                if (id === 'place' && !open && window.bomPlacementOpen) window.bomPlacementOpen();
                if (id === 'table' && open && window.bomPlacementClose) window.bomPlacementClose();
            }
        },
        // 📚 업무 플래너 — 사이드바 항목은 data-tab="weekly" 하나(js/78 이 일일·캘린더·리뷰 항목을 숨긴다). 목록·동작은 js/78 `_planner`.
        weekly: {
            orderKey: 'gantt_planner_order_v1',   // 헤더 드롭다운과 같은 저장 키 — 어느 쪽에서 끌어도 둘 다 바뀐다
            items: function () {
                if (!window._planner) return [];
                return order('gantt_planner_order_v1', window._planner.items(), function (k) { return k; }).map(function (k) {
                    return { id: k, labelHtml: window._planner.labelHtml(k) };
                });
            },
            current: function () { return window._planner ? window._planner.current() : ''; },
            pick: function (id) { if (window._planner) window._planner.pick(id); }
        }
    };
    window.SB_SUBMENUS = SB_SUBMENUS;

    var _openTab = null;   // 지금 펼쳐 둔 사이드바 항목(data-tab) — 한 번에 하나

    function nav() { return document.getElementById('sb-nav'); }
    function itemOf(tab) { return document.querySelector('#app-sidebar .sb-item[data-tab="' + tab + '"]'); }
    function collapsed() { var sb = document.getElementById('app-sidebar'); return !!(sb && sb.classList.contains('collapsed')); }

    /** 하위 메뉴가 있는 항목에 ▾ 표시를 단다(열린 페이지에서만 CSS 가 보인다). 라벨 글자는 js/23 이 바꾸므로 따로 둔 span. */
    function ensureCarets() {
        Object.keys(SB_SUBMENUS).forEach(function (tab) {
            var it = itemOf(tab);
            if (!it) return;
            it.classList.add('sb-has-sub');
            if (!it.querySelector('.sb-caret')) {
                var c = document.createElement('span');
                c.className = 'sb-caret';
                c.innerHTML = '<i class="ti ti-chevron-down"></i>';
                it.appendChild(c);
            }
            it.classList.toggle('sb-sub-open', _openTab === tab);
            var c2 = it.querySelector('.sb-caret');
            if (c2) c2.title = _openTab === tab ? _t('하위 메뉴 접기', 'Collapse') : _t('누르면 하위 메뉴', 'Click for sub-menu');
        });
    }

    function close() {
        _openTab = null;
        var box = document.getElementById('sb-sub');
        if (box) box.remove();
        ensureCarets();
    }

    /** 펼친 하위 메뉴를 다시 그린다(목록·강조). 열려 있지 않으면 표시만 맞춘다. */
    function render() {
        ensureCarets();
        if (_flyTab) { try { flyRender(); } catch (e) { /* 무시 */ } }
        if (!_openTab) return;
        var def = SB_SUBMENUS[_openTab], it = itemOf(_openTab);
        if (!def || !it || !it.classList.contains('active')) { close(); return; }
        var items = [];
        try { items = def.items() || []; } catch (e) { items = []; }
        var cur = null;
        try { cur = def.current(); } catch (e) { /* 무시 */ }
        var box = document.getElementById('sb-sub');
        if (!box) { box = document.createElement('div'); box.id = 'sb-sub'; box.className = 'sb-sub'; }
        if (box.previousElementSibling !== it) it.parentNode.insertBefore(box, it.nextSibling);
        box.setAttribute('data-sub-of', _openTab);
        var lastG = '';
        box.innerHTML = items.length ? items.map(function (o) {
            var on = o.id === cur, gh = o.group && o.group !== lastG ? o.groupHtml : '';
            lastG = o.group || '';
            return gh + '<div class="sb-sub-item' + (on ? ' active' : '') + '" data-sub-id="' + esc(o.id) + '" title="' + esc(String(o.labelHtml).replace(/<[^>]*>/g, '').trim()) + '">'
                 + (def.orderKey ? '<span class="sb-sub-grip" title="' + esc(_t('끌어서 순서 바꾸기', 'drag to reorder')) + '">⠿</span>' : '')   // 순서를 저장하지 않는 메뉴(BOM)엔 끌기 표시 없음
                 + '<span class="sb-sub-label">' + o.labelHtml + '</span></div>';
        }).join('') : '<div class="sb-sub-empty">' + esc(_t('항목 없음', 'No items')) + '</div>';
        // 🖱️ 끌어서 순서 바꾸기 — 드롭다운과 같은 헬퍼·같은 저장 키(js/19b). 다시 그릴 때마다 다시 건다(innerHTML 로 항목이 새로 생긴다).
        if (def.orderKey && window._ddReorder && items.length > 1) window._ddReorder.init(box, def.orderKey, 'data-sub-id', 'sb-sub-dragging');
    }

    // ── 🪟 사이드바가 접혔을 때(아이콘만) — 아이콘 오른쪽에 뜨는 하위 메뉴 [2026-12-23 사용자 요청
    //    "사이드바 접혔을때 문서처럼 드롭다운은 표현이 안되는데"] — 펼친 사이드바와 같은 목록·같은 pick·같은 순서 키.
    //    한 번 누르면 그 페이지를 열면서 뜨고, 다시 누르면 닫힌다. 바깥을 누르거나 Esc·다른 페이지·사이드바 펼치기면 닫힌다.
    var _flyTab = null;
    function flyClose() {
        _flyTab = null;
        var f = document.getElementById('sb-fly');
        if (f) f.remove();
        document.querySelectorAll('#app-sidebar .sb-item.sb-fly-open').forEach(function (x) { x.classList.remove('sb-fly-open'); });
    }
    function flyRender() {
        if (!_flyTab) return;
        var def = SB_SUBMENUS[_flyTab], it = itemOf(_flyTab);
        if (!def || !it || !it.classList.contains('active') || !collapsed()) { flyClose(); return; }
        var items = [], cur = null;
        try { items = def.items() || []; } catch (e) { items = []; }
        try { cur = def.current(); } catch (e) { /* 무시 */ }
        var f = document.getElementById('sb-fly');
        if (!f) {
            f = document.createElement('div');
            f.id = 'sb-fly';
            f.className = 'sb-fly';
            document.body.appendChild(f);
            f.addEventListener('click', function (e) {
                var sub = e.target.closest && e.target.closest('.sb-sub-item');
                if (!sub) return;
                e.stopPropagation();
                var d = SB_SUBMENUS[_flyTab];
                if (d) { try { d.pick(sub.getAttribute('data-sub-id')); } catch (err) { console.warn('[sb-fly] pick', err); } }
                flyClose();
                render();
            });
        }
        var title = (it.querySelector('.sb-label') || {}).textContent || '';
        var lastG = '';
        f.innerHTML = '<div class="sb-fly-title">' + esc(String(title).trim()) + '</div>'
            + (items.length ? items.map(function (o) {
                var on = o.id === cur, gh = o.group && o.group !== lastG ? o.groupHtml : '';
                lastG = o.group || '';
                return gh + '<div class="sb-sub-item' + (on ? ' active' : '') + '" data-sub-id="' + esc(o.id) + '">'
                     + (def.orderKey ? '<span class="sb-sub-grip" title="' + esc(_t('끌어서 순서 바꾸기', 'drag to reorder')) + '">⠿</span>' : '')
                     + '<span class="sb-sub-label">' + o.labelHtml + '</span></div>';
            }).join('') : '<div class="sb-sub-empty">' + esc(_t('항목 없음', 'No items')) + '</div>');
        if (def.orderKey && window._ddReorder && items.length > 1) window._ddReorder.init(f, def.orderKey, 'data-sub-id', 'sb-sub-dragging');
        // 자리: 아이콘 오른쪽, 위쪽을 항목에 맞춘다(아래가 모자라면 위로 올린다)
        //   ⚠️ 접는 애니메이션 중엔 항목 폭이 아직 220px 라 right 를 쓰면 멀리 뜬다 — 접힌 폭(--sb-w-collapsed)을 쓴다
        var r = it.getBoundingClientRect();
        var sbW = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sb-w-collapsed')) || 60;
        var sbL = (document.getElementById('app-sidebar') || it).getBoundingClientRect().left;
        f.style.left = (sbL + sbW + 6) + 'px';
        f.style.top = '0px';
        var h = f.offsetHeight, top = r.top;
        if (top + h > window.innerHeight - 8) top = Math.max(8, window.innerHeight - 8 - h);
        f.style.top = top + 'px';
        it.classList.add('sb-fly-open');
    }
    function flyOpen(tab) { flyClose(); _flyTab = tab; flyRender(); }
    window._sbFlyOpenTab = function () { return _flyTab; };
    // 바깥 누르기·Esc·창 크기 바뀜이면 닫는다(사이드바 아이콘 클릭은 bindNav 가 따로 다룬다)
    document.addEventListener('mousedown', function (e) {
        if (!_flyTab) return;
        var t = e.target;
        if (t && t.closest && (t.closest('#sb-fly') || t.closest('#app-sidebar .sb-item[data-tab="' + _flyTab + '"]'))) return;
        flyClose();
    }, true);
    document.addEventListener('keydown', function (e) { if (_flyTab && e.key === 'Escape') flyClose(); }, true);
    window.addEventListener('resize', function () { if (_flyTab) flyClose(); });

    function toggle(tab) {
        if (_openTab === tab) { close(); return; }
        _openTab = tab;
        render();
        var box = document.getElementById('sb-sub');
        if (box && box.scrollIntoView) { try { box.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 무시 */ } }
    }
    window._sbSubToggle = toggle;
    window._sbSubRefresh = render;
    window._sbSubOpenTab = function () { return _openTab; };

    // ── 클릭 가로채기: #sb-nav capture 단계 ──────────────────────────
    function bindNav() {
        var n = nav();
        if (!n || n._sbSubBound) return;
        n._sbSubBound = true;
        n.addEventListener('click', function (e) {
            // ① 하위 항목
            var sub = e.target.closest && e.target.closest('.sb-sub-item');
            if (sub) {
                e.stopPropagation();
                var def = SB_SUBMENUS[_openTab];
                if (def) { try { def.pick(sub.getAttribute('data-sub-id')); } catch (err) { console.warn('[sb-sub] pick', err); } }
                render();
                return;
            }
            // ② 이미 열린 페이지의 항목을 한 번 더 → 펼치기/접기 (사이드바 접힘이면 예전대로)
            var it = e.target.closest && e.target.closest('.sb-item[data-tab]');
            if (!it) return;
            var tab = it.getAttribute('data-tab');
            if (!SB_SUBMENUS[tab]) return;
            // 🪟 접힌 사이드바 — 아이콘 오른쪽에 하위 메뉴(다른 페이지면 연 뒤에 띄운다, 이미 떠 있으면 닫는다)
            if (collapsed()) {
                if (it.classList.contains('active')) {
                    e.stopPropagation();
                    if (_flyTab === tab) flyClose(); else flyOpen(tab);
                    return;
                }
                setTimeout(function () {
                    try { if (it.classList.contains('active') && collapsed()) flyOpen(tab); } catch (err) { /* 띄우기만 — 전환은 이미 끝났다 */ }
                }, 0);
                return;
            }
            // (2026-12-09 사용자 요청 "클릭 한 번에 하위 메뉴") 다른 페이지 항목이면 원래 onclick(switchTab)이 페이지를 연 뒤 바로 펼친다
            if (!it.classList.contains('active')) {
                setTimeout(function () {
                    try { if (it.classList.contains('active') && _openTab !== tab && !collapsed()) toggle(tab); } catch (err) { /* 펼치기만 — 전환은 이미 끝났다 */ }
                }, 0);
                return;
            }
            e.stopPropagation();   // 항목의 onclick(switchTab — 같은 페이지 다시 그리기)은 부르지 않는다
            toggle(tab);
        }, true);
        // 끌기 시작하면 접는다 — 끌린 항목만 옮겨지고 하위 메뉴가 엉뚱한 자리에 남지 않게
        //   ⚠️ 하위 항목을 끄는 것은 예외 — 그걸 닫으면 잡는 순간 메뉴가 사라진다.
        n.addEventListener('dragstart', function (e) {
            if (e.target && e.target.closest && e.target.closest('#sb-sub')) return;
            if (_openTab) close();
        }, true);
    }

    // ── 동기화: 화면을 바꾸는 함수들을 감싼다 ─────────────────────────
    function wrap(name) {
        var orig = window[name];
        if (typeof orig !== 'function' || orig._sbSubWrapped) return;
        var w = function () {
            var r = orig.apply(this, arguments);
            try { render(); } catch (e) { /* 강조만 — 화면 전환을 막지 않는다 */ }
            return r;
        };
        w._sbSubWrapped = true;
        window[name] = w;
    }
    function wrapSwitchTab() {
        var orig = window.switchTab;
        if (typeof orig !== 'function' || orig._sbSubWrapped) return;
        var w = function (tabName) {
            var r = orig.apply(this, arguments);
            try {
                // 다른 페이지로 가면 접는다(보고/리뷰는 weekly·psummary 두 패널이 한 항목)
                if (_openTab) {
                    var it = itemOf(_openTab);
                    if (!it || !it.classList.contains('active')) close(); else render();
                } else ensureCarets();
                if (_flyTab) flyRender();   // 다른 페이지면 flyRender 가 닫는다
            } catch (e) { /* 무시 */ }
            return r;
        };
        w._sbSubWrapped = true;
        window.switchTab = w;
    }
    // 사이드바 접기 — 접히면 하위 메뉴도 접는다
    function wrapToggleSidebar() {
        var orig = window.toggleSidebar;
        if (typeof orig !== 'function' || orig._sbSubWrapped) return;
        var w = function () { var r = orig.apply(this, arguments); try { if (collapsed()) close(); flyClose(); } catch (e) { /* 무시 */ } return r; };
        w._sbSubWrapped = true;
        window.toggleSidebar = w;
    }
    // 언어 전환 — 라벨이 바뀌므로 다시 그린다(js/23 _applyPageTitles 가 사이드바 라벨을 다시 쓴다)
    function wrapTitles() {
        var orig = window._applyPageTitles;
        if (typeof orig !== 'function' || orig._sbSubWrapped) return;
        var w = function () { var r = orig.apply(this, arguments); try { render(); } catch (e) { /* 무시 */ } return r; };
        w._sbSubWrapped = true;
        window._applyPageTitles = w;
    }

    // 헤더 드롭다운에서 끌어 순서를 바꿨으면(같은 저장 키) 펼쳐 둔 하위 메뉴도 바로 그 순서로 — 저장은 dragend 에서 하므로 그 뒤에 다시 그린다
    document.addEventListener('dragend', function (e) {
        if (!_openTab || (e.target && e.target.closest && e.target.closest('#sb-nav') && !document.querySelector('#sb-sub .sb-sub-grp'))) return;   // 묶음이 있는 메뉴는 제 안에서 끌어도 다시 그린다(다른 묶음에 놓으면 되돌아가게)
        setTimeout(function () { try { render(); } catch (err) { /* 무시 */ } }, 0);
    }, true);

    function init() {
        bindNav();
        wrap('_docPick');
        wrap('_switchElecView');
        wrap('_switchAlarmView');
        wrapSwitchTab();
        wrapToggleSidebar();
        wrapTitles();
        ensureCarets();
    }
    init();
    // js/23 의 마지막 탭 복원이 DOMContentLoaded 에 switchTab 을 한 번 더 부른다 — 그 뒤에도 표시가 맞게
    window.addEventListener('DOMContentLoaded', function () { try { init(); render(); } catch (e) { /* 무시 */ } });
})();
