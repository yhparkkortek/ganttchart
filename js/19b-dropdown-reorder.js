// 🖱️ 드롭다운 메뉴 항목을 **마우스로 끌어 순서 바꾸기** — 공용 헬퍼 (2026-11-25)
//
// 헤더 맨 앞 글자형 드롭다운(`🔔 알람 ▾` · `🖥️ PANEL ▾` · `📄 문서 ▾` · `📋 주간 보고 ▾`)을 눌렀을 때 뜨는 `.row-action-popup` 의
// 항목을 사용자가 끌어서 원하는 순서로 바꾼다. 이미 있던 두 구현(js/23 사이드바 메뉴 · js/67 Document 드롭다운)과 **같은 방식**이다 —
// 별도 자리표시자 없이 마우스가 걸친 항목의 위/아래로 바로 옮기고, 놓을 때 저장한다. 그걸 한 곳으로 모았다.
//
// ■ 기본 기능 (사용자가 알아야 할 것 — docs/ui-conventions.md "드롭다운 순서 바꾸기")
//   · 기본 순서 = 코드/데이터에 정해진 순서. 아무것도 안 끌면 그대로다.
//   · 항목을 마우스로 잡아(⠿ 손잡이는 "끌 수 있다"는 표시일 뿐 — 항목 어디를 잡아도 된다) 위/아래로 놓으면 순서가 바뀐다.
//   · 순서는 **이 PC 의 브라우저(localStorage)** 에 저장된다 — 사람 취향이라 프로젝트 데이터가 아니고, 다른 PC 에는 안 따라간다.
//   · 저장 뒤 새로 생긴 항목은 **기본 순서의 바로 앞 항목 뒤**에 들어간다(2026-12-15 LED PCBA 추가 때 — 맨 끝으로 밀리면 못 찾는다). 없어진 항목은 저장 목록에 남아 있어도 무시된다.
//   · 클릭은 그대로 "고르기"다 — 끌었다 놓은 건 클릭으로 안 친다(브라우저가 click 을 안 쏜다).
//   · 기본 순서로 되돌리려면 그 드롭다운의 저장 키를 지운다: `localStorage.removeItem('<키>')` 또는 `_ddReorder.reset('<키>')`.
//
// ■ 쓰는 법 — 드롭다운마다 **저장 키 하나**와 **항목 id** 만 정하면 된다:
//     var items = _ddReorder.order('gantt_xxx_order_v1', options, function (o) { return o.key; });   // 저장된 순서로
//     pop.innerHTML = items.map(function (o) { return _ddReorder.itemHtml({ id: o.key, onclick: '…', active: …, labelHtml: '…' }); }).join('');
//     _ddReorder.init(pop, 'gantt_xxx_order_v1');                                                    // 끌기 켜고 놓을 때 저장
//   ⚠️ 항목 마크업은 **`div` 하나 + `span` 만** — js/67 하네스가 `dd.querySelectorAll('div')` 로 항목 수를 센다(안에 div 를 더 넣지 말 것).
//   ⚠️ 팝업은 **열 때마다 다시 그린다**(innerHTML) — 그래서 `init` 도 열 때마다 부른다(핸들러가 새 노드에 붙어야 한다).
(function () {
    'use strict';

    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var ATTR = 'data-dd-id';

    /** `#rrggbb` → `rgb(r, g, b)` — 켜진 항목 위에서는 hover 색을 안 덮으려고 인라인 style 값과 같은 모양으로 비교한다. */
    function rgbOf(hex) {
        var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
        return m ? 'rgb(' + parseInt(m[1], 16) + ', ' + parseInt(m[2], 16) + ', ' + parseInt(m[3], 16) + ')' : '';
    }

    window._ddReorder = {
        /** 저장된 순서대로 — 저장 뒤 새로 생긴 항목은 기본 순서의 바로 앞 항목 뒤(맨 앞이면 끝). items 는 배열, idOf 는 항목 → id. */
        order: function (key, items, idOf) {
            var saved;
            try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { saved = null; }
            if (!saved || !saved.length) return items;
            var byId = {};
            items.forEach(function (it) { byId[idOf(it)] = it; });
            var out = [];
            saved.forEach(function (id) { if (byId[id]) { out.push(byId[id]); delete byId[id]; } });
            items.forEach(function (it, i) {
                if (!byId[idOf(it)]) return;
                var at = i > 0 ? out.indexOf(items[i - 1]) : -1;
                if (at >= 0) out.splice(at + 1, 0, it); else out.push(it);
            });
            return out;
        },

        /**
         * 항목 한 줄의 마크업 — **네 드롭다운이 같은 모양**이게 여기서 만든다(⠿ 손잡이 · `cursor:grab` · 켜진 항목 채움).
         * @param {{id:string, onclick:string, active:boolean, labelHtml:string, activeBg?:string, attr?:string}} o
         *   onclick 은 이미 이스케이프된 인라인 JS 문자열(골랐을 때 팝업을 닫는 것까지 호출 쪽이 적는다).
         *   attr 는 항목 id 를 싣는 속성 이름 — 기본 `data-dd-id`(Document 는 옛 시험이 `data-doc-form-id` 를 본다).
         */
        itemHtml: function (o) {
            var bg = o.activeBg || '#2c5f8a', on = !!o.active, rgb = rgbOf(bg), attr = o.attr || ATTR;
            return '<div ' + attr + '="' + _esc(o.id) + '" onclick="' + o.onclick + '"'
                 + ' style="padding:7px 10px; cursor:grab; border-radius:4px; font-size:12.5px; font-weight:bold; white-space:nowrap;'
                 + ' display:flex; align-items:center; gap:6px; background:' + (on ? bg : 'transparent') + '; color:' + (on ? '#fff' : '#333') + ';"'
                 + ' onmouseover="if(this.style.background!==\'' + rgb + '\') this.style.background=\'#f1f3f5\';"'
                 + ' onmouseout="if(this.style.background!==\'' + rgb + '\') this.style.background=\'transparent\';">'
                 // ⠿ 손잡이 — BOM(js/04j `.row-drag-handle`)·Document 도안 표시 목록과 **같은 기호·색**. 끌기는 손잡이가 아니라 행 전체에 걸려 있다.
                 + '<span title="' + _esc(_t('끌어서 순서 바꾸기', 'drag to reorder')) + '"'
                 + ' style="flex:0 0 auto; color:' + (on ? 'rgba(255,255,255,.7)' : '#adb5bd') + '; user-select:none;">⠿</span>'
                 + '<span style="flex:1 1 auto;">' + o.labelHtml + '</span></div>';
        },

        /**
         * 팝업(또는 사이드바 같은 목록) 안 `[attr]` 항목을 끌 수 있게 하고, 놓을 때 지금 순서를 저장한다. 팝업은 열 때마다 부를 것.
         * dragClass(선택): 끄는 동안 항목에 붙일 클래스 — 안 주면 인라인 투명도 0.4. 사이드바는 제 CSS(`.sb-dragging`: 투명도+grabbing 커서)를 쓴다.
         */
        //   opts.onStart()/onSave(order) — 저장을 localStorage 대신 부르는 쪽이 맡는다(프로젝트 시트 탭 js/04c, 이때 key 는 null)
        //   opts(선택): { axis:'x' — 가로로 늘어선 목록(상단바) · 'grid' — 여러 줄 격자(상황판 카드, 읽는 순서), handle:'선택자' — 그 안에서 잡을 때만 끈다(열린 메뉴 항목을 잡아도 통째로 안 끌리게) }
        init: function (pop, key, attr, dragClass, opts) {
            attr = attr || ATTR;
            opts = opts || {};
            var horiz = opts.axis === 'x';
            // handle: dragstart 의 target 은 끌리는 요소 자신이라 어디를 잡았는지 모른다 — 누른 자리(mousedown)를 따로 기억한다.
            var downAt = null;
            if (opts.handle && !pop._ddDownBound) { pop._ddDownBound = true; pop.addEventListener('mousedown', function (e) { pop._ddDownAt = e.target; }, true); }
            var byX = horiz || opts.axis === 'grid';   // 'grid' — 칸이 여러 줄로 늘어선 격자(상황판 카드): 읽는 순서(왼쪽→오른쪽, 위→아래)대로 좌우 절반으로 가른다
            var isBefore = function (e, rect) { return byX ? (e.clientX - rect.left) < rect.width / 2 : (e.clientY - rect.top) < rect.height / 2; };
            var dragEl = null;
            var save = function () {
                var order = Array.prototype.map.call(pop.querySelectorAll('[' + attr + ']'), function (el) { return el.getAttribute(attr); });
                if (opts.onSave) { opts.onSave(order); return; }
                try { localStorage.setItem(key, JSON.stringify(order)); } catch (e) { /* 저장 못 해도 이번 화면 순서는 바뀐 채다 */ }
            };
            pop.querySelectorAll('[' + attr + ']').forEach(function (el) {
                el.setAttribute('draggable', 'true');
                el.addEventListener('dragstart', function (e) {
                    if (opts.handle) { downAt = pop._ddDownAt; if (!(downAt && downAt.closest && downAt.closest(opts.handle))) { e.preventDefault(); return; } }
                    dragEl = el;
                    if (opts.onStart) opts.onStart();
                    if (dragClass) el.classList.add(dragClass); else el.style.opacity = '0.4';
                    e.dataTransfer.effectAllowed = 'move';
                    try { e.dataTransfer.setData('text/plain', el.getAttribute(attr)); } catch (err) { /* ignore */ }
                });
                el.addEventListener('dragend', function () {
                    if (dragClass) el.classList.remove(dragClass); else el.style.opacity = '';
                    dragEl = null; save();
                });
                el.addEventListener('dragover', function (e) {
                    if (!dragEl || dragEl === el) return;
                    e.preventDefault();
                    var rect = el.getBoundingClientRect();
                    var before = isBefore(e, rect);
                    pop.insertBefore(dragEl, before ? el : el.nextSibling);   // 걸친 항목의 위/아래로 바로 옮긴다(자리표시자 없이)
                });
                // 놓는 순간에도 같은 계산을 한다 — 마우스를 빠르게 휙 옮겨 놓으면 **마지막 자리에서 dragover 가 한 번도 안 뜰 수 있어**
                //    (실제 프로젝트에서 TOUCH CTRL 을 맨 위로 끌었는데 두 칸만 올라갔다) 놓은 자리가 안 먹었다.
                el.addEventListener('drop', function (e) {
                    e.preventDefault();
                    if (!dragEl || dragEl === el) return;
                    var rect = el.getBoundingClientRect();
                    pop.insertBefore(dragEl, isBefore(e, rect) ? el : el.nextSibling);
                });
            });
        },

        /** 저장된 순서를 지워 기본 순서로 되돌린다. */
        reset: function (key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }
    };
})();

// ══════════════════════════════════════════════════════════════════════════
// 🔽 고르기 드롭다운 공용 헬퍼 — 2026-12-04 사용자 요청 "토글 버튼이 쓰기 불편한데 드롭다운으로"
// ──────────────────────────────────────────────────────────────────────────
// 모델(제품구분자)·회차·리비전처럼 "누를 때마다 다음 것" 이던 순환 버튼을 **누르면 목록이 열리는**
// 버튼으로 바꾼다. 버튼 모양(`.unit-cycle-btn`)은 그대로 두고 글자 끝에 ▾ 만 붙인다 — 목록 팝업은
// 헤더 문서 고르기·PARTS 와 같은 `.row-action-popup`(틀·그림자·항목 크기 한 벌, docs/ui-conventions.md).
// 순서는 끌어서 안 바꾼다(모델 순서는 Summary 카드 순서가 정한다) — 그래서 ⠿ 손잡이도 없다.
//   쓰는 법: onclick="window._pickDropdown(event, this, items, current, onPick)"
//     items  = [{ id, label, sub? }]   (label 은 글자 — 여기서 이스케이프한다)
//     onPick = function (id) { … }     (지금 것을 다시 골라도 부른다 — 받는 쪽이 같으면 무시)
//   인라인 onclick 에서 배열·함수를 넘기기 어려우므로 보통은 이 헬퍼를 감싼 함수(예: js/67 `_docUnitPick`)를 부른다.
(function () {
    'use strict';
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var state = { items: [], onPick: null, anchor: null };

    function popEl() {
        var pop = document.getElementById('pick-dd-pop');
        if (pop) return pop;
        pop = document.createElement('div');
        pop.id = 'pick-dd-pop';
        pop.className = 'row-action-popup';
        pop.style.cssText = 'min-width:120px; max-height:60vh; overflow-y:auto; padding:6px;';
        document.body.appendChild(pop);
        document.addEventListener('click', function () { pop.style.display = 'none'; state.anchor = null; });
        window.addEventListener('resize', function () { pop.style.display = 'none'; state.anchor = null; });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop.style.display === 'block') { pop.style.display = 'none'; state.anchor = null; } });
        return pop;
    }

    window._pickDropdown = function (ev, anchor, items, current, onPick) {
        if (ev) ev.stopPropagation();
        var pop = popEl();
        if (pop.style.display === 'block' && state.anchor === anchor) { pop.style.display = 'none'; state.anchor = null; return; }
        state.items = items || []; state.onPick = onPick; state.anchor = anchor;
        pop.innerHTML = state.items.map(function (it, i) {
            var on = it.id === current;
            return '<div data-pick-dd="' + i + '" onclick="window._pickDropdownChoose(' + i + ')"'
                + ' style="padding:7px 10px; cursor:pointer; border-radius:4px; font-size:12.5px; font-weight:bold; white-space:nowrap;'
                + ' display:flex; align-items:center; gap:8px; background:' + (on ? '#2c5f8a' : 'transparent') + '; color:' + (on ? '#fff' : '#333') + ';"'
                + (on ? '' : ' onmouseover="this.style.background=\'#f1f3f5\'" onmouseout="this.style.background=\'transparent\'"') + '>'
                + '<span style="flex:1 1 auto;">' + _esc(it.label) + '</span>'
                + (it.sub ? '<span style="font-size:11px; font-weight:normal; opacity:.7;">' + _esc(it.sub) + '</span>' : '')
                + '</div>';
        }).join('');
        var r = anchor.getBoundingClientRect();
        pop.style.display = 'block';
        var left = Math.min(r.left, window.innerWidth - pop.offsetWidth - 8);
        pop.style.left = Math.max(4, left) + 'px';
        pop.style.top = (r.bottom + 4) + 'px';
    };

    window._pickDropdownChoose = function (i) {
        var pop = popEl();
        pop.style.display = 'none';
        var it = state.items[i], cb = state.onPick;
        state.anchor = null;
        if (it && typeof cb === 'function') cb(it.id);
    };
})();

// 🏷 모델(제품구분자) 고르기 — BOM·M.C·Customer SPEC·JIRA 가 같이 쓴다(2026-12-04 "다른 곳도 적용").
//   목록 = getMcUnits()(Summary 모델 카드 순서, js/22g), 옆 작은 글씨 = 그 카드의 KTK 모델명.
//   고르면 mcSwitchUnit — 모든 탭이 같은 모델을 본다. after(u) 는 그 탭만의 다시 그리기(필요할 때만).
window._unitPickDropdown = function (ev, el, after) {
    var units = window.getMcUnits ? window.getMcUnits() : [];
    if (!units.length) return;
    var models = (window.tabData && window.tabData.projectModels) || [];
    var cur = window.mcActiveUnit || units[0];
    var items = units.map(function (u) {
        var m = models.filter(function (x) { return x && x.unitId === u; })[0];
        return { id: u, label: u, sub: m ? (m.KTK모델명 || m.고객모델명 || '') : '' };
    });
    window._pickDropdown(ev, el, items, cur, function (u) {
        if (u === cur) return;
        if (window.mcSwitchUnit) window.mcSwitchUnit(u); else window.mcActiveUnit = u;
        if (typeof after === 'function') after(u);
    });
};
