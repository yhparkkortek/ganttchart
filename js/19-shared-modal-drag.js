// ── 공통 드래그 함수 (모든 모달 공유) ────────────────────────
// 💡 [2026-08-28 신규] 화면 경계 clamp — 예전엔 제한 없이 끌 수 있어서, 실수로 모달을 브라우저
//    주소창 위(화면 밖)까지 끌고 나가면 드래그 손잡이(핸들)까지 화면 밖으로 나가버려 다시 끌어올 방법이
//    없었다. 항상 최소 MARGIN px는 화면 안에 남도록 위치를 제한해서, 언제든 다시 손잡이를 잡을 수 있게 함
//    (전체 모달 25개+ 이상이 이 함수 하나를 공유하므로 여기 한 곳만 고치면 전부 적용됨).
window._makeDraggable = function(modalId, handleId) {
    let isDragging = false, startX, startY, origLeft, origTop, modalW, modalH;
    const DRAG_MARGIN = 40;

    // 💡 [2026-08-31 버그 수정] "모바일에서 모달이 손가락으로 안 잡힌다" — PC/모바일이 다르게 설계된 게
    //    아니라, 아래 로직이 mousedown/mousemove/mouseup만 듣고 있어서 애초에 터치 이벤트를 전혀 처리
    //    하지 않고 있었다(터치스크린은 마우스 이벤트를 쏘지 않음). 좌표 계산 로직을 start/move/end로
    //    빼내 마우스·터치 양쪽에서 그대로 재사용하고, touchstart/touchmove/touchend를 추가로 등록해서
    //    모바일에서도 손잡이를 눌러 끌 수 있게 한다. 이 함수 하나를 25개+ 모달이 공유하므로, 여기 한
    //    곳만 고치면 앱 전체 모달의 모바일 드래그가 함께 고쳐진다.
    const startDrag = function(clientX, clientY, handle, modal) {
        isDragging = true;
        // 🐛 [2026-10-22 실사용 버그수정, 사용자 제보 "모달을 끌면 끊겨서 움직인다"]
        //    드래그는 매 프레임 style.left/top 을 쓴다. 그런데 모달마다 style 속성을 보는
        //    MutationObserver 가 걸려 있어(열릴 때 화면 안으로 보정하려고) **그 쓰기마다 깨어나
        //    레이아웃을 다시 재고 테두리 색까지 다시 계산했다** — 실측: 마우스 이동 25회에
        //    clamp 25회. 읽기/쓰기가 매 프레임 겹치니 끊긴다.
        //    → 끄는 게 아니라 **드래그 중에만 쉬게 한다**(놓으면 아래 endDrag 에서 한 번 보정).
        window._mreszDragging = true;
        if (window._mreszSetCursor) window._mreszSetCursor('');   // 리사이즈 커서를 걷어낸다
        const rect = modal.getBoundingClientRect();
        origLeft = rect.left; origTop = rect.top;
        modalW = rect.width; modalH = rect.height;
        startX = clientX; startY = clientY;
        modal.style.transform = 'none';
        modal.style.left = origLeft + 'px';
        modal.style.top  = origTop  + 'px';
        handle.style.cursor = 'grabbing';
    };
    const moveDrag = function(clientX, clientY) {
        if (!isDragging) return;
        const modal = document.getElementById(modalId);
        if (!modal) return;
        let newLeft = origLeft + clientX - startX;
        let newTop  = origTop  + clientY - startY;
        const minLeft = DRAG_MARGIN - modalW, maxLeft = window.innerWidth - DRAG_MARGIN;
        const minTop = 0, maxTop = window.innerHeight - DRAG_MARGIN; // 위쪽은 0으로 고정 — 주소창 뒤로 못 넘어감
        if (newLeft < minLeft) newLeft = minLeft;
        if (newLeft > maxLeft) newLeft = maxLeft;
        if (newTop < minTop) newTop = minTop;
        if (newTop > maxTop) newTop = maxTop;
        modal.style.left = newLeft + 'px';
        modal.style.top  = newTop + 'px';
    };
    const endDrag = function() {
        if (!isDragging) return;
        if (_dragRaf) { cancelAnimationFrame(_dragRaf); _dragRaf = 0; }
        isDragging = false;
        // 🐛 [2026-10-22] 놓을 때 화면 안으로 되돌리던 것을 **뺀다.** 드래그에는 이미 자기 규칙이
        //    있다 — DRAG_MARGIN(40px)만 남으면 일부러 화면 밖으로 내보낼 수 있다. 그런데
        //    _clampModalToViewport 는 **전부** 안으로 들이므로, 가장자리까지 끌고 가 놓으면
        //    손을 떼는 순간 모달이 **되튀었다**. 두 규칙이 싸우면 사람이 둔 자리가 안 지켜진다.
        //    화면 안으로 들이는 일은 "창 크기가 바뀌어 모달이 안 보이게 될 때"만 하면 된다.
        window._mreszDragging = false;
        const handle = document.getElementById(handleId);
        if (handle) handle.style.cursor = 'grab';
        // 🐛 [2026-12-02 사용자 신고 "모달 위치 초기화 하고 다시 열면 여백을 채우지 않고 열림"] 헤더를 **누르기만** 해도
        //    (✕·최소화·🛠 같은 헤더 버튼 포함 — 입력칸만 빠진다) 드래그가 시작되고 놓는 순간 그 자리를 기억했다 →
        //    여백 맞춤 창이 '떠 있는 창'으로 바뀌고(fitDocked=0) 다음에 열 때 기억된 자리로 열렸다. 실제로 움직였을 때만 기억한다.
        const _m = document.getElementById(modalId);
        const _r = _m ? _m.getBoundingClientRect() : null;
        if (_r && Math.abs(_r.left - origLeft) < 3 && Math.abs(_r.top - origTop) < 3) return;
        if (window._modalPosSave) window._modalPosSave(modalId);   // 📍 옮긴 자리를 기억(다음에 열 때 그 자리)
    };

    document.addEventListener('mousedown', function(e) {
        const handle = document.getElementById(handleId);
        if (!handle || !handle.contains(e.target)) return;
        // 🐛 [2026-09-13 버그수정] 헤더 안에 슬라이더 등 폼 컨트롤이 들어있는 경우(예: AI 문답 헤더의
        //    투명도 슬라이더), 여기서 무조건 e.preventDefault()를 걸어버리면 그 컨트롤의 네이티브
        //    드래그 동작(예: range input을 마우스로 끌어 값 바꾸기)까지 막혀버려 "슬라이더가 안 움직인다"는
        //    버그가 됐다. 폼 컨트롤 위에서 시작된 mousedown은 창 드래그로 가로채지 않고 그대로 흘려보낸다.
        if (e.target.closest('input, select, textarea')) return;
        const modal = document.getElementById(modalId);
        if (!modal) return;
        startDrag(e.clientX, e.clientY, handle, modal);
        e.preventDefault();
    });
    // ⚡ [2026-10-22] 이동도 리사이즈와 같게 **프레임당 한 번**만 쓴다(rAF 묶음).
    //    좌표는 마지막 것만 쓰므로 따라오는 정확도는 그대로다.
    let _dragX = 0, _dragY = 0, _dragRaf = 0;
    const _flushDrag = function() { _dragRaf = 0; moveDrag(_dragX, _dragY); };
    document.addEventListener('mousemove', function(e) {
        if (!isDragging) return;
        _dragX = e.clientX; _dragY = e.clientY;
        if (!_dragRaf) _dragRaf = requestAnimationFrame(_flushDrag);
    });
    document.addEventListener('mouseup', endDrag);

    // 💡 터치 버전 — touchmove는 { passive:false }로 등록해야 드래그 중 e.preventDefault()로
    //    배경(페이지 전체) 스크롤을 막을 수 있다(기본은 passive:true라 무시됨).
    document.addEventListener('touchstart', function(e) {
        const handle = document.getElementById(handleId);
        if (!handle || !handle.contains(e.target)) return;
        if (e.target.closest('input, select, textarea')) return; // 위 mousedown과 동일 이유
        const modal = document.getElementById(modalId);
        if (!modal || !e.touches.length) return;
        const t = e.touches[0];
        startDrag(t.clientX, t.clientY, handle, modal);
    }, { passive: true });
    document.addEventListener('touchmove', function(e) {
        if (!isDragging || !e.touches.length) return;
        const t = e.touches[0];
        moveDrag(t.clientX, t.clientY);
        e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchend', endDrag);
    document.addEventListener('touchcancel', endDrag);

    // 💡 [2026-09-02 신규] 모달 최소화(하단 taskbar) — 드래그를 등록하는 모든 모달에 자동으로 함께
    //    적용된다(별도로 각 모달마다 등록할 필요 없음. 새 모달을 추가해도 _makeDraggable만 호출하면
    //    자동으로 최소화 버튼이 붙는다).
    // 🔝 [2026-11-30 사용자 요청 "모든 모달이 처음 열릴 때 맨 위로, 누르면 맨 앞으로"] 드래그를 등록한 상자를 기억한다 —
    //    아래 공용 '맨 앞으로'(열릴 때·누를 때)가 이 목록으로 작은 창(여백 맞춤·떠 있는 창)도 모달로 알아본다.
    (window._modalDragIds = window._modalDragIds || new Set()).add(modalId);
    window._makeMinimizable(modalId, handleId);

    // 💡 [2026-10-21 신규] 상하좌우 8방향 크기조절 + 화면 밖 이탈 방지.
    //    드래그를 등록하는 모든 모달에 자동으로 함께 적용된다(_makeMinimizable과 같은 방식).
    // ⚠️ 헤더 색 등록이 **먼저** — 아래 _makeResizable 이 테두리 색을 헤더 아래선에서 계산하므로,
    //    순서가 뒤면 옛 인라인 색(살구 #ffe08a 등)으로 테두리가 칠해진다(실측: PARTS 추가 모달).
    if (window._modalHdrRegister) window._modalHdrRegister(handleId);
    window._makeResizable(modalId, false, handleId);
};

// 🎨 [2026-11-24 사용자 결정 "팔레트색으로 통일"] 모달 헤더 색은 **팔레트 한 벌**(페이지 헤더 .concept-header-box 와 같은 세 색).
//    예전 규칙(AI·외부 시스템 = 하늘색, 그 외 = 살구색)은 "이 모달이 AI 인가"를 사람이 판단해야 해서
//    실측 72개 중 10여 개가 양쪽으로 어긋나 있었다(내 팀=하늘, 프롬프트 개선=살구…). 판단을 없앤다.
//    → 72개 모달 템플릿을 고치지 않고, 드래그를 등록하는 **이 한 곳**에서 헤더 id 를 모아 규칙 하나로 칠한다.
//      id 로 거는 이유: 헤더만 다시 그리는 모달이 있어 클래스를 달면 다시 그릴 때 떨어진다.
//    색은 CSS 변수(--modal-hdr-bg/-line/-text) — 기본값은 styles.css, 팔레트 적용 시 js/21 이 갈아 끼운다.
//    ⚠️ 템플릿의 인라인 헤더 색은 이 규칙(!important)에 진다 — 새 모달에 색을 박아도 소용없으니 박지 말 것.
//    🤖 AI 모달 구분은 색이 아니라 제목의 아이콘(🤖·🏭·🪐)으로 한다.
window._modalHdrIds = window._modalHdrIds || [];
// 🎨 [2026-11-30] 모달 제목 아이콘 = Tabler 선 아이콘 — 제목 맨 앞 이모지 → 아이콘 이름(데이터).
//    72개 템플릿을 고치지 않고 헤더를 등록하는 이 자리에서 칠한다. 제목을 다시 쓰는 모달(언어 전환·건수·이름)이
//    많아서 헤더를 지켜보다(MutationObserver) 이모지가 돌아오면 다시 칠한다. 표에 없는 이모지는 그대로 둔다.
//    새 모달 제목에 처음 보는 이모지를 쓰면 여기 한 줄.
window.MODAL_HDR_ICONS = {
    '⚙': 'settings', '🤖': 'robot', '✏': 'pencil', '📂': 'folder-open', '📁': 'folder', '📧': 'mail', '✉': 'mail',
    '📋': 'clipboard-list', '🕒': 'clock', '📦': 'inbox', '🔍': 'search', '🔎': 'search', '🧹': 'checklist',
    '👥': 'users', '👤': 'user', '🔑': 'key', '🖥': 'device-desktop', '⚡': 'cpu', '📢': 'speakerphone', '🔗': 'link',
    '📬': 'mailbox', '📭': 'mailbox', '📤': 'send', '📥': 'download', '🎨': 'palette', '🗂': 'folders', '💬': 'message-chatbot',
    '📝': 'file-description', '🔄': 'refresh', '📇': 'address-book', '🪪': 'address-book', '📊': 'chart-bar', '📈': 'trending-up',
    '📷': 'camera', '🖼': 'photo', '🔌': 'plug', '➕': 'plus', '🏭': 'building-factory', '🏢': 'building', '🧺': 'basket',
    '🛒': 'shopping-cart', '🧩': 'puzzle', '🏷': 'tag', '📔': 'notebook', '📒': 'list-details', '📄': 'file-text',
    '📑': 'report-analytics', '🪐': 'bug', '🎫': 'ticket', '📅': 'calendar', '🗓': 'calendar-event', '🔔': 'bell',
    '🧾': 'receipt', '📎': 'paperclip', '🧬': 'dna', '📐': 'ruler-2', '🧱': 'stack-2', '💰': 'coin', '🛠': 'tool',
    '🌐': 'world', '✅': 'circle-check', '⚠': 'alert-triangle', '🗑': 'trash', '💾': 'device-floppy', '🪟': 'app-window',
    '🆚': 'arrows-diff', '🧭': 'compass', '📚': 'books', '🗄': 'server', '📜': 'history', '🔬': 'microscope', '📌': 'pin',
};
// 🎨 [2026-11-30] 모달 **본문 버튼**도 같은 표로 — 실측 버튼 첫 글자 이모지 90종 중 상태·기호가 아닌 것을 더했다.
//    ✕·✓·화살표 글자(↺ ↻ ← ↑ ↓ ⇄)와 상태 점(🟢 🔴 🔵)은 **일부러 뺐다**(글자 자체가 뜻이거나 색이 상태다).
Object.assign(window.MODAL_HDR_ICONS, {
    '🔽': 'chevrons-down', '🔼': 'chevrons-up', '🚀': 'rocket', '👎': 'thumb-down', '👍': 'thumb-up',
    '📨': 'mail-forward', '⏹': 'player-stop', '💡': 'bulb', '🔒': 'lock', '🔓': 'lock-open', '❌': 'x', '✖': 'x', '🖨': 'printer',
    '🚫': 'ban', '➡': 'arrow-right', '⬆': 'arrow-up', '↗': 'arrow-up-right', '↩': 'arrow-back-up', '☁': 'cloud',
    '🎛': 'adjustments-horizontal', '📣': 'speakerphone', '🚩': 'flag', '🐛': 'bug', '🔇': 'volume-off',
    '🧪': 'flask', '🚨': 'alert-octagon', '♻': 'recycle', '🔀': 'arrows-shuffle', '📱': 'device-mobile',
    // 페이지 헤더 버튼(같은 날) — ◀ 이전 / ▶ 다음 · ✍️ 작성 보기 · 🔁 열 바꾸기
    '◀': 'chevron-left', '▶': 'chevron-right', '✍': 'writing', '🔁': 'repeat',
});
window._modalHdrEmojiRe =/^\s*(\p{Extended_Pictographic})[️‍\p{Extended_Pictographic}]*\s*/u;
window._modalHdrPaint = function(h) {
    if (!h) return;
    const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT, { acceptNode: function(n) {
        return n.nodeValue.trim() && !(n.parentElement && n.parentElement.closest('button, select, textarea')) ? 1 : 3; } });
    const tn = w.nextNode(); if (!tn) return;
    const m = tn.nodeValue.match(window._modalHdrEmojiRe); if (!m) return;
    const ti = window.MODAL_HDR_ICONS[m[1]]; if (!ti) return;
    tn.nodeValue = tn.nodeValue.slice(m[0].length);
    const prev = tn.previousSibling;
    if (prev && prev.nodeType === 1 && prev.classList.contains('mhdr-ico')) { prev.className = 'ti ti-' + ti + ' mhdr-ico'; return; }
    const ic = document.createElement('i');
    ic.className = 'ti ti-' + ti + ' mhdr-ico'; ic.setAttribute('aria-hidden', 'true');
    tn.parentNode.insertBefore(ic, tn);
};
window._modalHdrWatch = function(handleId) {
    const h = document.getElementById(handleId); if (!h) return;
    try { window._modalHdrPaint(h); } catch (e) { /* 아이콘 실패가 모달을 막지 않게 */ }
    if (h._mhdrObs || !window.MutationObserver) return;
    h._mhdrObs = new MutationObserver(function() { try { window._modalHdrPaint(h); } catch (e) {} });
    h._mhdrObs.observe(h, { childList: true, characterData: true, subtree: true });
};
// 버튼 하나 — 첫 글자 노드의 맨 앞 이모지만 아이콘으로(뒤 글자·자식 요소는 그대로). 이미 칠한 버튼은 앞 아이콘 이름만 맞춘다.
window._modalBtnPaint = function(btn) {
    const tn = Array.prototype.find.call(btn.childNodes, function(n) { return n.nodeType === 3 && n.nodeValue.trim(); })
        || (function() {   // <span>📊 엑셀</span> 처럼 한 겹 안에 든 글자
            const w = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT, { acceptNode: function(n) { return n.nodeValue.trim() ? 1 : 3; } });
            return w.nextNode();
        })();
    if (!tn) return;
    const m = tn.nodeValue.match(window._modalHdrEmojiRe); if (!m) return;
    if (window.ICON_TINT && window.ICON_TINT[m[1]]) return;   // 색이 뜻인 점 — 색·토글을 아는 전체 칠하기(_icoPaintAll)에 맡긴다
    const ti = window.MODAL_HDR_ICONS[m[1]]; if (!ti) return;
    const rest = tn.nodeValue.slice(m[0].length);
    tn.nodeValue = rest;
    const prev = tn.previousSibling;
    if (prev && prev.nodeType === 1 && prev.classList.contains('mbtn-ico')) { prev.className = 'ti ti-' + ti + ' mbtn-ico'; return; }
    const ic = document.createElement('i');
    ic.className = 'ti ti-' + ti + ' mbtn-ico' + (rest.trim() ? '' : ' mbtn-ico-only'); ic.setAttribute('aria-hidden', 'true');
    tn.parentNode.insertBefore(ic, tn);
};
// 모달 상자 하나 — 본문 버튼은 열 때마다·목록마다 다시 그려지므로 상자를 지켜본다(한 프레임에 한 번만 칠한다).
//    칠하는 방식은 페이지 본문과 같다(아래 _pageBodyBtnWatch — 바뀐 곳만 모아 한 프레임에 한 번).
window._modalBtnWatch = function(box) { window._pageBodyBtnWatch(box); };
// 🎨 [2026-11-30] 드롭다운 메뉴(.row-action-popup · id 가 -dropdown 으로 끝나는 것) 항목도 같은 표 — 항목이 div·span·button 으로
//    제각각이라 "버튼"이 아니라 **맨 앞이 이모지인 글자 노드**를 찾아 바꾼다. 팝업은 열 때마다 다시 그려지므로 지켜본다.
//    PARTS 구분·Document 서식 드롭다운에서 실측한 이모지를 표에 더했다.
Object.assign(window.MODAL_HDR_ICONS, {
    '✂': 'scissors', '🖐': 'hand-stop', '👆': 'hand-finger', '🔲': 'square', '🔆': 'circuit-led', '🔋': 'battery-2', '🔩': 'nut',
    '🗃': 'archive', '🔖': 'bookmark', '📘': 'book', '📗': 'book-2',
});
window._ddTextPaint = function(root) {
    if (!root || root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const hits = [];
    let n;
    while ((n = w.nextNode())) {
        const m = n.nodeValue.match(window._modalHdrEmojiRe);
        if (m && window.MODAL_HDR_ICONS[m[1]] && !(window.ICON_TINT && window.ICON_TINT[m[1]])) hits.push([n, m]);
    }
    hits.forEach(function(h) {
        const tn = h[0], m = h[1], ti = window.MODAL_HDR_ICONS[m[1]];
        tn.nodeValue = tn.nodeValue.slice(m[0].length);
        const ic = document.createElement('i');
        ic.className = 'ti ti-' + ti + ' ddi-ico'; ic.setAttribute('aria-hidden', 'true');
        tn.parentNode.insertBefore(ic, tn);
    });
};
window._ddWatch = function(pop) {
    if (!pop || pop._ddiObs) return;
    window._ddTextPaint(pop);
    if (!window.MutationObserver) return;
    pop._ddiObs = new MutationObserver(function() {
        if (pop._ddiPending) return;
        pop._ddiPending = true;
        requestAnimationFrame(function() {
            pop._ddiPending = false;
            window._ddTextPaint(pop);
            pop._ddiObs.takeRecords();   // 방금 내가 넣은 아이콘이 만든 기록은 버린다
        });
    });
    pop._ddiObs.observe(pop, { childList: true, characterData: true, subtree: true });
};
window._ddWatchAll = function() {
    document.querySelectorAll('.row-action-popup, [id$="-dropdown"]').forEach(function(p) { try { window._ddWatch(p); } catch (e) {} });
};
window.addEventListener('load', function() {
    window._ddWatchAll();
    // 열 때 새로 만들어 body 에 붙이는 팝업(간트 행 메뉴 등) — body 의 **바로 아래**만 본다(하위 전체를 보면 비싸다)
    if (window.MutationObserver) new MutationObserver(function(recs) {
        recs.forEach(function(r) { r.addedNodes.forEach(function(nd) {
            if (nd.nodeType === 1 && (nd.classList.contains('row-action-popup') || /-dropdown$/.test(nd.id || ''))) window._ddWatch(nd);
        }); });
    }).observe(document.body, { childList: true });
});
// 🎨 [2026-11-30] 페이지 헤더(.concept-header-box · 간트 #table-info) 버튼도 같은 표·같은 칠하기 — 헤더는 HTML 에 있지만
//    버튼은 뒤늦게 붙는 것이 많다(js/42 엑셀·js/53 NAS·탭별 렌더) → 헤더마다 _modalBtnWatch 로 지켜본다.
//    탭을 옮길 때 새로 생긴 헤더(PARTS 구분 복제 등)도 잡도록 switchTab 뒤에 한 번 더 훑는다(이미 본 헤더는 건너뛴다).
window._pageHdrBtnWatchAll = function() {
    document.querySelectorAll('.concept-header-box, #table-info').forEach(function(h) {
        try { window._modalBtnWatch(h); } catch (e) { /* 아이콘 실패가 화면을 막지 않게 */ }
    });
    document.querySelectorAll('#app-main .tab-panel').forEach(function(p) {
        try { window._pageBodyBtnWatch(p); } catch (e) { /* 아이콘 실패가 화면을 막지 않게 */ }
    });
};
// 🎨 [2026-11-30] 표 칸 글자 아이콘 — 칸 안에서 맨 앞이 이모지인 글자 노드를 같은 표(MODAL_HDR_ICONS)로 바꾼다(버튼 안은 버튼 칠하기가 맡는다).
//    ⚠️ **편집 중인 칸(contenteditable)은 칠하지 않는다**. 간트 표도 칠한다(같은 날 2차) — 간트 칸 편집은 화면 글자가 아니라
//    저장된 원래 값(`data-raw`)으로 칸을 다시 채우고(js/04i editCell), 저장(blurCell)은 편집을 끝낸 그 자리에서 동기로 글자를 읽는다 —
//    칠하기는 다음 프레임이라 그 사이에 끼지 않는다. 그래서 화면의 아이콘이 데이터로 새지 않는다. 입력칸(input·textarea) 값은 안 건드린다.
// 📅 [같은 날 3차] "칸" 은 표 칸만이 아니다 — 캘린더 날짜 칸·날짜 팝업 항목은 div 로 그려진다(js/24). 칸으로 볼 선택자는 여기 한 곳(데이터).
window.CELL_ICON_SELECTOR = 'td, th, .cal-day-cell, .cal-day-popup-item';
window._cellIcoPaint = function(td) {
    if (!td || !td.isConnected) return;
    if (td.isContentEditable || td.closest('[contenteditable="true"]')) return;
    const w = document.createTreeWalker(td, NodeFilter.SHOW_TEXT, { acceptNode: function(n) {
        return n.parentElement && n.parentElement.closest('button, select, textarea, [contenteditable="true"]') ? 3 : 1; } });
    const hits = [];
    let n;
    while ((n = w.nextNode())) {
        const m = n.nodeValue.match(window._modalHdrEmojiRe);
        if (m && window.MODAL_HDR_ICONS[m[1]] && !(window.ICON_TINT && window.ICON_TINT[m[1]])) hits.push([n, m]);
    }
    hits.forEach(function(h) {
        const tn = h[0], m = h[1];
        const rest = tn.nodeValue.slice(m[0].length);
        tn.nodeValue = rest;
        const ic = document.createElement('i');
        ic.className = 'ti ti-' + window.MODAL_HDR_ICONS[m[1]] + ' cell-ico' + (rest.trim() ? '' : ' cell-ico-only');
        ic.setAttribute('aria-hidden', 'true');
        tn.parentNode.insertBefore(ic, tn);
    });
};
// 🎨 [2026-11-30] 페이지 본문 버튼(표 위 줄·표 안)도 같은 표로 — 탭 패널 하나씩 지켜본다.
// 🎨 [같은 날 2차] **표 안 버튼도** 칠한다 — 다만 표는 행마다·스크롤마다 다시 그려지므로 패널 전체를 다시 훑지 않고
//    **바뀐 곳(새로 붙은 요소·글자가 바뀐 버튼)만** 모아 한 프레임에 한 번 칠한다. 처음 한 번만 전체.
window._pageBodyBtnWatch = function(panel) {
    if (!panel || panel._pbtnObs) return;
    const paintIn = function(root) {
        if (!root || root.nodeType !== 1) return;
        // 페이지·모달 안에서 뒤늦게 만들어지는 드롭다운(Document 서식 고르기 등)도 여기서 잡아 지켜본다
        if (window._ddWatch) {
            if (root.matches && root.matches('.row-action-popup, [id$="-dropdown"]')) window._ddWatch(root);
            root.querySelectorAll && root.querySelectorAll('.row-action-popup, [id$="-dropdown"]').forEach(function(p) { window._ddWatch(p); });
        }
        if (root.tagName === 'BUTTON') { try { window._modalBtnPaint(root); } catch (e) {} return; }
        // 🎨 [2026-11-30] 표 **칸 글자**의 맨 앞 이모지도(버튼이 아닌 칸) — 간트 표·직접 편집하는 칸은 뺀다(_cellIcoPaint)
        if (window._cellIcoPaint) {
            const own = root.closest && root.closest(window.CELL_ICON_SELECTOR);
            if (own) window._cellIcoPaint(own);
            else Array.from(root.querySelectorAll(window.CELL_ICON_SELECTOR)).forEach(window._cellIcoPaint);
        }
        // ⚠️ 목록은 한 번 복사해서 돈다 — 살아 있는 HTMLCollection 은 아이콘을 넣을 때마다 다시 세어져 버튼 2,000개에 400ms 가 났다(복사하면 ≈30ms, 실측)
        const bs = Array.from(root.getElementsByTagName('button'));
        for (let i = 0; i < bs.length; i++) { try { window._modalBtnPaint(bs[i]); } catch (e) {} }
    };
    paintIn(panel);
    if (!window.MutationObserver) return;
    const queue = new Set();
    const flush = function() {
        panel._pbtnPending = false;
        const roots = Array.from(queue); queue.clear();
        roots.forEach(function(r) { if (r.isConnected) paintIn(r); });
        // 방금 내가 넣은 아이콘·지운 이모지가 만든 기록은 버린다(안 버리면 같은 버튼을 한 번 더 본다 — 실측 호출 2배)
        if (panel._pbtnObs) panel._pbtnObs.takeRecords();
    };
    panel._pbtnObs = new MutationObserver(function(recs) {
        recs.forEach(function(r) {
            if (r.type === 'childList') {
                r.addedNodes.forEach(function(n) { if (n.nodeType === 1) queue.add(n); else if (n.parentElement) { const b = n.parentElement.closest('button, ' + window.CELL_ICON_SELECTOR); if (b) queue.add(b); } });
            } else {
                const b = r.target.parentElement && r.target.parentElement.closest('button, ' + window.CELL_ICON_SELECTOR); if (b) queue.add(b);
            }
        });
        if (!queue.size || panel._pbtnPending) return;
        panel._pbtnPending = true;
        requestAnimationFrame(flush);
    });
    panel._pbtnObs.observe(panel, { childList: true, characterData: true, subtree: true });
};
window.addEventListener('load', function() {
    window._pageHdrBtnWatchAll();
    const orig = window.switchTab;
    if (typeof orig === 'function' && !orig._pageHdrIco) {
        const wrapped = function() {
            const r = orig.apply(this, arguments);
            setTimeout(window._pageHdrBtnWatchAll, 0);
            return r;
        };
        wrapped._pageHdrIco = true;
        window.switchTab = wrapped;
    }
});
window._modalHdrRegister = function(handleId) {
    if (handleId) window._modalHdrWatch(handleId);
    if (!handleId || window._modalHdrIds.indexOf(handleId) !== -1) return;
    window._modalHdrIds.push(handleId);
    let st = document.getElementById('modal-hdr-style');
    if (!st) { st = document.createElement('style'); st.id = 'modal-hdr-style'; document.head.appendChild(st); }
    const sel = function(suffix) { return window._modalHdrIds.map(function(id) { return '#' + id + suffix; }).join(', '); };
    st.textContent =
        sel('') + ' { background: var(--modal-hdr-bg, #e0f5f7) !important;'
        + ' border-bottom: 1px solid var(--modal-hdr-line, #a3d9e0) !important;'
        + ' color: var(--modal-hdr-text, #00707d) !important; }\n'
        // 제목 글자(h2~h4 · 굵은 글자)도 같은 색 — 인라인 파랑·갈색이 남으면 반쪽만 바뀐 것처럼 보인다.
        + sel(' :is(h1,h2,h3,h4,b,strong)') + ' { color: var(--modal-hdr-text, #00707d) !important; }\n'
        // 제목이 <span> 인 모달(휴일·새 프로젝트…) — 헤더 바로 밑/한 겹 밑 span 만. 자기 배경이 있는 배지·말풍선은 뺀다.
        + sel(' > span:not([style*="background"])') + ', ' + sel(' > div > span:not([style*="background"])')
        + ' { color: var(--modal-hdr-text, #00707d) !important; }\n'
        // 상자 둥글기 10px 에 맞춰 헤더 윗모서리도 둥글게(테두리 1px 안쪽이라 9px)
        + sel('') + ' { border-radius: 9px 9px 0 0 !important; }\n'
        // 📏 [2026-11-25 사용자 요청] 높이를 페이지 헤더 상자(.concept-header-box, 50px)에 맞춘다 — 상자 위 테두리 1px + 헤더 49px.
        //    전엔 위아래 여백 13px + 내용 높이라 모달마다 49~55px 로 제각각이었다(실측). 내용이 더 높은 헤더는 그만큼 자란다(min-height).
        + sel('') + ' { min-height: 49px !important; padding-top: 0 !important; padding-bottom: 0 !important; box-sizing: border-box !important;'
        + ' display: flex !important; align-items: center !important; }\n';
};

// 🖼 [2026-11-24 "모달 박스 테두리도 같이 검토"] 상자 틀도 한 벌 — 실측 72개 중 둥글기는 10px 44 · 12px 1 · 미지정 27,
//    그림자는 7가지(0 4px 24px .25 / 0 8px 32px .2·.22·.3 / 0 10px 40px .25 / 0 8px 30px .25 …)로 제각각이었다.
//    테두리는 이미 `.mresz-modal` 1px solid + 색은 헤더 아래선(= 이제 팔레트 hoverBg)이 한 곳에서 정한다(아래 _mreszApplyBorder).
//    → 둥글기 10px · 그림자 0 8px 32px rgba(0,0,0,.22)(가장 많이 쓰던 값)로 맞춘다. 상자 id 로 거는 이유는 헤더와 같다.
window._modalBoxRestyle = function() {
    let st = document.getElementById('modal-box-style');
    if (!st) { st = document.createElement('style'); st.id = 'modal-box-style'; document.head.appendChild(st); }
    const list = window._resizableBoxIds || [];
    const ids = list.map(function(id) { return '#' + id; }).join(', ');
    const within = function(suffix) { return list.map(function(id) { return '#' + id + ' ' + suffix; }).join(', '); };
    st.textContent = !ids ? '' :
        ids + ' { border-radius: 10px !important; box-shadow: 0 8px 32px rgba(0,0,0,.22) !important; }\n'
        // 🔘 [2026-11-24] 모달 안 "주 동작" 버튼(저장·적용·연결 확인…)도 팔레트색 — 실측 대부분이 고정 파랑 파스텔
        //    (#e8f4fd/#1a4f7a/#a5c8f0, 호버 #cfe6fa)이고 SAP 로그인만 살구(옛 헤더색)였다. 헤더가 팔레트가 됐으니 같이 따라간다.
        //    템플릿 150곳을 고치지 않고 **모달 상자 안에서만** 그 색을 팔레트로 바꿔 읽는다(호버는 인라인이 #cfe6fa 로
        //    바뀌므로 그 값으로 따로 잡는다). 초록(확인)·빨강(삭제)·회색(취소/닫기)은 역할색이라 건드리지 않는다.
        //    ⚠️ 실측: onmouseover 처럼 JS 가 style 을 한 번이라도 건드리면 브라우저가 속성 전체를 `rgb(…)` 로 다시 적는다
        //    → hex 만 잡으면 **한 번 호버한 뒤로 옛 파랑으로 돌아간다**. rgb 표기도 같이 잡는다.
        + within('button:is([style*="#e8f4fd"], [style*="rgb(232, 244, 253)"], [style*="#fff8e6"], [style*="rgb(255, 248, 230)"])')
        + ' { background: var(--modal-hdr-bg, #e0f5f7) !important; color: var(--modal-hdr-text, #00707d) !important; border-color: var(--modal-hdr-line, #a3d9e0) !important; }\n'
        + within('button:is([style*="#cfe6fa"], [style*="rgb(207, 230, 250)"], [style*="#e8f4fd"]:hover, [style*="rgb(232, 244, 253)"]:hover, [style*="#fff8e6"]:hover, [style*="rgb(255, 248, 230)"]:hover)')
        + ' { background: var(--modal-hdr-line, #a3d9e0) !important; color: var(--modal-hdr-text, #00707d) !important; border-color: var(--modal-hdr-text, #00707d) !important; }\n';
};

// ══════════════════════════════════════════════════════════════════════
// 💡 [2026-10-21 신규, 사용자 요청] 모달 크기조절을 모서리 하나가 아니라 상하좌우 전부에서.
//    그동안은 각 모달 인라인 스타일의 CSS `resize:both`에 의존해서 **오른쪽 아래 모서리로만**
//    늘릴 수 있었고, 그나마도 아래로 늘리면 화면 밖으로 넘어가 하단 버튼을 못 누르는 일이 있었다.
//    → 8방향 손잡이를 직접 붙이고(위/아래/좌/우 + 네 모서리), 동시에 "항상 화면 안"을 보장한다.
//    _makeDraggable을 거치는 모달 전부에 적용되므로 모달마다 따로 작업할 필요가 없다.
// ══════════════════════════════════════════════════════════════════════
window._resizableBoxIds = window._resizableBoxIds || [];

/** 박스를 화면 안으로 되돌린다 — 넘치면 크기를 줄이고, 그 다음 위치를 민다. */
window._clampModalToViewport = function(box) {
    if (!box) return;
    const r = box.getBoundingClientRect();
    if (!r.width || !r.height) return;              // 숨겨져 있으면 건드리지 않는다
    const GAP = 6;                                   // 화면 가장자리 여백
    const maxW = Math.max(240, window.innerWidth  - GAP * 2);
    const maxH = Math.max(160, window.innerHeight - GAP * 2);
    let w = r.width, h = r.height, left = r.left, top = r.top;
    let changed = false;

    if (w > maxW) { w = maxW; changed = true; }
    if (h > maxH) { h = maxH; changed = true; }
    if (left + w > window.innerWidth - GAP) { left = window.innerWidth - GAP - w; changed = true; }
    if (top  + h > window.innerHeight - GAP) { top  = window.innerHeight - GAP - h; changed = true; }
    if (left < GAP) { left = GAP; changed = true; }
    if (top  < GAP) { top  = GAP; changed = true; }
    if (!changed) return;                            // 잘 들어가 있으면 그대로 둔다(중앙 정렬 유지)

    // transform으로 중앙 정렬된 상태면 실제 좌표로 고정한 뒤 옮긴다
    box.style.transform = 'none';
    box.style.left   = left + 'px';
    box.style.top    = top  + 'px';
    box.style.width  = w + 'px';
    box.style.height = h + 'px';
    // 높이를 강제로 줄였으니 내부가 스크롤될 수 있어야 한다
    if (!box.style.maxHeight) box.style.maxHeight = 'none';
};

// 🐛🐛 [2026-10-22 실사용 버그수정, 사용자 제보 "창 크기 바꾸면 모달이 안으로 들어오던 게 없어졌다"]
//    "보이는가"를 `offsetParent !== null` 로 판정하고 있었다. 그런데 **`offsetParent` 는
//    `position:fixed` 요소에서 항상 null 이다** — 이 앱의 모달은 전부 fixed 라, 모든 모달이
//    "숨김"으로 떨어져 clamp 가 **한 번도 돌지 않았다**(실측: 화면 밖 276px 로 밀어내고
//    _clampAllModals 를 불러도 꿈쩍 안 함). 열릴 때 보정(onShown)도 같은 이유로 죽어 있었다.
//    → 크기와 display/visibility 로 판정한다.
window._mreszIsShown = function(el) {
    if (!el) return false;
    if (!el.offsetWidth && !el.offsetHeight) return false;   // display:none 이면 둘 다 0
    const cs = window.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
};

window._clampAllModals = function() {
    window._resizableBoxIds.forEach(function(id) {
        const el = document.getElementById(id);
        if (window._mreszIsShown(el)) window._clampModalToViewport(el);
    });
};

// 💡 [2026-10-26 버그수정, 사용자 제보 "프로젝트 불러오기에서 담당자 펼쳐도 모달이 같이 안 늘어난다"]
//    onShown(428~430행)은 박스 자신 또는 **바로 바깥 오버레이**의 style/class 변화만 본다 — 열릴 때
//    한 번 `_clampModalToViewport`가 돌면서 그 순간의(아직 아코디온을 안 편) 작은 내용 높이를
//    `height: auto` → 구체적 px로 **고정**해 버린다. 그 뒤 담당자/팀 아코디온을 펼쳐 내용이 늘어나도
//    박스 자신의 style/class는 안 바뀌므로(내용은 자손 요소의 display만 바뀜) observer가 다시 안 돌고,
//    박스는 그 작은 고정 높이에 계속 머문다 — 내용은 안쪽 스크롤로만 닿을 수 있어 "안 늘어난다"로 보인다.
//    → 내용이 늘어나는 토글(팀/담당자 펼치기 등) 쪽에서 직접 호출: height를 다시 auto로 풀어
//    CSS가 지금 내용 기준으로 재계산하게 하고, 화면 밖으로 넘치면 clamp가 다시 잡는다.
window._mreszRefit = function(boxId) {
    const box = document.getElementById(boxId);
    if (!box) return;
    if (window._mreszDragging || window._mreszActive) return; // 드래그·리사이즈 중엔 건드리지 않는다
    box.style.height = 'auto';
    requestAnimationFrame(function() {
        if (window._clampModalToViewport) window._clampModalToViewport(box);
    });
};

// ══════════════════════════════════════════════════════════════════════
// 📍 [2026-11-23 사용자 요청] 모달을 옮겨 둔 자리를 기억해 **다음에 열 때 그 자리에서** 연다.
//    "이슈를 클릭하면 모달이 열리는데 겹치지 않도록 옮겨 두면, 다시 클릭할 때 기본값(중앙)으로
//    열려 또 옮겨야 한다 — 다른 모달도 같다." → 모달마다 따로 고치지 않고 **모든 모달이 지나는
//    여기 한 곳**에서 한다(_makeMinimizable·_makeResizable 과 같은 방식).
//    · 저장: 드래그를 놓을 때·크기조절을 놓을 때(왼쪽/위 가장자리로 줄이면 위치도 바뀐다)
//    · 복원: 모달이 **열리는 순간**(숨김→보임) — 열 때마다 innerHTML 로 박스를 새로 만드는 모달
//      (JIRA 상세 등)은 새 박스를 설정하는 순간이 곧 열리는 순간이라 그때도 복원한다
//    · 저장하는 건 **위치(left/top)만** — 크기는 모달 코드가 정한 값을 그대로 둔다
//    · 화면 크기가 바뀌었으면(다른 모니터 등) 복원 뒤 _clampModalToViewport 가 화면 안으로 들인다
//    · 한 번도 안 옮긴 모달은 기록이 없어 예전처럼 코드가 정한 자리(보통 가운데)에서 열린다
//    ⚠️ 열쇠는 **박스 id**(_makeDraggable 의 첫 인자) — 모달 종류마다 하나. 같은 종류의 모달은
//       어느 이슈를 열든 같은 자리다(사람이 원한 동작).
// ══════════════════════════════════════════════════════════════════════
window.MODAL_POS_POLICY = window.MODAL_POS_POLICY || { key: 'gantt_modal_pos_v1', maxEntries: 200 };
window._modalPosRead = function() {
    try { return JSON.parse(localStorage.getItem(window.MODAL_POS_POLICY.key) || '{}') || {}; } catch (e) { return {}; }
};
// 📐 [2026-11-23 2차, 사용자 요청 "모달 크기도 같이 기억"] 크기는 **사람이 크기조절을 놓았을 때만**
//    적는다(withSize) — 드래그만 했을 때 그 순간 크기까지 적으면, 내용 따라 자라는 모달(높이 auto)이
//    그때 높이에 굳어 버린다. 드래그는 위치만 바꾸고 전에 적어 둔 크기는 그대로 둔다.
// 🧹 [2026-11-25 사용자 요청] 기억된 모달 위치·크기를 전부 지운다 — ⚙️ 설정 ▸ 진단·도움말.
//    지금 열려 있는 **넓은 모달**(MODAL_FIT_WIDE)은 그 자리에서 기본 위치로 다시 붙이고, 나머지는 다음에 열 때 기본값.
//    이 PC 브라우저의 표시 설정일 뿐이라 되돌릴 것이 없다(확인창 없이 바로, 결과는 토스트).
window._modalPosReset = function() {
    let n = 0;
    try { n = Object.keys(window._modalPosRead()).length; localStorage.removeItem(window.MODAL_POS_POLICY.key); } catch (e) { /* 저장소를 못 쓰면 지울 것도 없다 */ }
    let refit = 0;
    (window.MODAL_FIT_WIDE || []).forEach(function (id) {
        const box = document.getElementById(id);
        if (box && window._mreszIsShown(box) && window._modalFitWide(id)) refit++;
    });
    if (window.showToast) window.showToast(window._t
        ? window._t('🪟 기억된 모달 위치 ' + n + '개를 지웠습니다 — 다음에 열 때 기본 위치로 엽니다.', '🪟 Cleared ' + n + ' remembered modal position(s) — they open at the default position next time.')
        : '🪟 ' + n, 'success');
    return { cleared: n, refit: refit };
};

// 🪟 [2026-12-09] 헤더의 위치 초기화 버튼이 부른다 — 이 창 하나의 기억만 지우고 여백에 다시 붙인다.
window._modalFitIdOf = function(modalId, handle) {
    const L = window.MODAL_FIT_WIDE || [];
    if (L.indexOf(modalId) >= 0) return modalId;
    for (let el = handle; el && el !== document.body; el = el.parentElement) if (el.id && L.indexOf(el.id) >= 0) return el.id;
    return '';
};
window._modalPosResetOne = function(boxId) {
    try {
        const all = window._modalPosRead();
        if (all[boxId]) { delete all[boxId]; localStorage.setItem(window.MODAL_POS_POLICY.key, JSON.stringify(all)); }
    } catch (e) { /* 저장소를 못 써도 자리는 다시 붙인다 */ }
    const box = document.getElementById(boxId);
    const ok = !!(box && window._mreszIsShown(box) && window._modalFitWide(boxId));
    if (window.showToast) window.showToast(window._t ? window._t('🪟 이 창을 여백 맞춤 위치로 되돌렸습니다.', '🪟 Snapped this window back to the margin.') : '🪟', ok ? 'success' : 'info');
    return ok;
};

window._modalPosSave = function(boxId, withSize) {
    const box = document.getElementById(boxId);
    if (!box || !window._mreszIsShown(box)) return;
    const r = box.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const all = window._modalPosRead();
    const prev = all[boxId] || {};
    all[boxId] = { l: Math.round(r.left), t: Math.round(r.top), at: Date.now() };
    if (withSize) { all[boxId].w = Math.round(r.width); all[boxId].h = Math.round(r.height); }
    else if (typeof prev.w === 'number' && typeof prev.h === 'number') { all[boxId].w = prev.w; all[boxId].h = prev.h; }
    const ids = Object.keys(all);
    if (ids.length > window.MODAL_POS_POLICY.maxEntries) {
        ids.sort(function(a, b) { return (all[a].at || 0) - (all[b].at || 0); })
           .slice(0, ids.length - window.MODAL_POS_POLICY.maxEntries).forEach(function(k) { delete all[k]; });
    }
    try { localStorage.setItem(window.MODAL_POS_POLICY.key, JSON.stringify(all)); } catch (e) { /* 꽉 차도 모달 동작은 그대로 */ }
    if (box.dataset.fitDocked === '1') { box.dataset.fitDocked = '0'; if (window._modalDockSync) window._modalDockSync(); }
};
// 📐 [2026-11-25 사용자 요청] **넓게 써야 하는 모달**은 처음 열 때 메인 페이지 영역에 맞춰 연다 —
//    사이드바 오른쪽·상단바 아래·하단 작업표시줄 위, 페이지 여백(패딩)을 남기고 **오른쪽 절반**에 붙인다
//    (왼쪽 절반엔 페이지가 그대로 보인다). 반쪽이 너무 좁으면 페이지를 minPageW 남기는 만큼까지 넓힌다(2026-12-01 — 전엔 영역 전체라 페이지가 짓눌렸다).
//    사람이 옮기거나 크기를 바꾼 적이 있으면(위치 기억, _modalPosRestore) 그게 이긴다 — 이 규칙은 그 전까지의 기본값.
//    대상은 데이터 한 줄: 박스 id 를 아래 목록에 넣으면 된다.
window.MODAL_FIT_WIDE = ['gantt-qa-box', 'mail-analyzer-modal', 'task-inbox-modal', 'jira-issue-box', 'jira-search-box',
                         'daily-box', 'matcart-box', 'ovc-box', 'ms-queue-box',
                         // 📔 [2026-11-26 사용자 요청 "일일보고 명단도 여백을 채워 맞춤으로 열리게"] 내 보고 쓰기(daily-box)와 같은 자리 — 일일보고 명단
                         'daily-roster-box',
                         // 📖 [2026-11-30 사용자 요청] 일일보고 열람 창도 같은 자리(여백 맞춤) — 쓰기 창과 둘 다 열면 나중 것이 위
                         'daily-view-box',
                         // 🔔 [2026-11-30] 일일보고 알림 확인 창도 같은 자리
                         'daily-notify-box',
                         // 📊 [2026-11-30] 일일보고 엑셀 출력 창도 같은 자리
                         'daily-xlsx-box',
                         // 📐 [2026-11-26 사용자 요청] 페이지에서 여는 내용 모달 — 캘린더 날짜 목록 · 알람 상세 · 알람 일정 ·
                         //    공지 등록 · 주간 보고 AI 미리보기. 설정 폼(알람 설정 등)은 좁은 게 맞아 넣지 않는다.
                         'cal-day-popup-modal', 'alarm-modal', 'alarm-schedule-modal', 'notice-modal', 'wr-pv-box',
                         // 📧 메일 원문 — 보관함·알람 상세 등에서 여는 '메일 원문'(js/14c) · 간트 원문 링크의 '원본 메일'(js/04g)
                         'inbox-mailraw-box', 'ai-mail-view-box',
                         // 📄 Document 페이지(js/67·69) — 라벨 도안 · 리비전 VS · 광학 측정 불러오기 · 그룹웨어 의뢰서 찾기 · 문서 불러오기 미리보기 · 지원 해상도 · EDID
                         'doclabelart-box', 'docrevvs-box', 'docopt-box', 'docgw-box', 'docimp-box', 'respick-box', 'resedid-box',
                         // 🧱 PARTS ▸ BOM(js/38, 2026-11-30) — SPEC 비교표와 나란히 보게
                         'elec-bom-box',
                         // 🧩 [2026-12-11 사용자 요청] 주요부품 ➕ 추가 창(PANEL·AD BD·… 라이브러리 검색) — 같은 여백 맞춤
                         'pc-add-box', 'ep-add-box',
                         // 📄 [2026-12-15 사용자 요청] 전자결재 기안 작성 문서 창(js/105) — 같은 여백 맞춤 + 헤더 위치 초기화 버튼
                         'apvdoc-box', 'apv-box', 'apvlearn-box',
                         // 🔎 [2026-12-15 사용자 요청] 프로젝트 현황 ▸ 업무 상세(js/118)
                         'pjd-box'];
window.MODAL_FIT_POLICY = { side: 'right', minHalfW: 640, gapDefault: 10, minW: 600, minPageW: 560, minFloorW: 420 };
// 📏 창별 최소 폭(px) — 없으면 위 minW. 표가 넓은 창만 적는다(js/88 업무 묶음: 9칸 업무 표).
window.MODAL_FIT_MIN_W = window.MODAL_FIT_MIN_W || { 'wb-box': 920, 'apvdoc-box': 880, 'apv-box': 880, 'apvlearn-box': 880 };   // apvdoc: 그룹웨어 문서 폭이 800px 안팎
// 붙은 모달이 있어도 페이지를 비키지 않는 탭 — 탭 이름은 사이드바 data-tab.
//    [2026-11-25 사용자 결정 번복] 처음엔 화면 전체를 쓰는 페이지(간트·목록·캘린더·주간 보고)를 넣었는데, 그러면
//    모달을 연 채 탭을 오가면 그 페이지만 넓어 보였다("캘린더가 다른 페이지보다 크다") → 모든 페이지가 똑같이
//    열면 줄고 닫으면 원래 폭. 목록은 비워 두고 장치만 남긴다.
window.MODAL_DOCK_SKIP_TABS = [];
window._modalFitRect = function(boxId) {
    const main = document.getElementById('app-main');
    if (!main) return null;
    const a = main.getBoundingClientRect();
    const P = window.MODAL_FIT_POLICY;
    // 페이지 여백 = 지금 보이는 페이지 머리 상자가 메인 영역 왼쪽에서 떨어진 만큼(위·오른쪽·아래도 같은 값)
    // 위끝 기본값 = 메인 영역 맨 위 — 페이지도 왼쪽 여백 없이 메인 영역에 붙어 시작한다(간트처럼 머리 상자가 없는 페이지).
    //    머리 상자는 **지금 보는 탭 안**에서만 찾는다(다른 탭의 상자를 집으면 엉뚱한 높이가 된다).
    let gap = P.gapDefault, top = a.top;
    // 🪟 업무 플래너의 화면이 창으로 열려 있으면(js/112) 뒤에 보이는 화면은 상황판이다 — 여백은 그 화면 기준
    const behind = main.classList.contains('pb-split') ? document.getElementById('tab-planner') : document.querySelector('.tab-panel.active');
    const actTab = behind || main;
    const hdr = Array.prototype.find.call(actTab.querySelectorAll('.concept-header-box'), function (h) { return h.offsetWidth > 0; });
    if (hdr) {
        const r = hdr.getBoundingClientRect();
        if (r.left - a.left >= 0 && r.left - a.left < 60) gap = Math.round(r.left - a.left) || P.gapDefault;
        if (r.top >= a.top && r.top < a.top + 120) top = Math.round(r.top);
    }
    // 📑 프로젝트를 열면 페이지 위에 프로젝트 탭 줄(#sheet-tabs-bar)이 생긴다 — 그 줄은 덮지 않는다
    const sheet = document.getElementById('sheet-tabs-bar');
    if (sheet && sheet.offsetHeight) top = Math.max(top, Math.round(sheet.getBoundingClientRect().bottom + 2));
    const right = a.left + main.clientWidth - gap;          // clientWidth — 세로 스크롤바는 뺀다
    const bar = document.getElementById('modal-taskbar');
    const barTop = (bar && bar.offsetHeight) ? bar.getBoundingClientRect().top : window.innerHeight;
    const bottom = Math.min(barTop, window.innerHeight) - gap;
    const fullL = a.left + gap, fullW = right - fullL;
    let w = Math.round(fullW / 2), l = right - w;
    // 📐 [2026-11-25 사용자 지적] 폭이 정해진 페이지(.concept-tab-wrap max-width 1200px)는 넓은 화면에서 오른쪽이 빈다 —
    //    그 빈 공간만큼만 모달을 열어 페이지를 줄이지 않는다. 빈 공간이 minW 보다 좁으면 minW(모자라는 만큼만 페이지가 비킨다).
    //    화면 전체를 쓰는 페이지(간트·프로젝트 목록 — max-width 없음)는 지금처럼 오른쪽 절반.
    const act = behind;
    const wrap = act && Array.prototype.find.call(act.querySelectorAll('.concept-tab-wrap'), function (e) { return e.offsetWidth > 0; });
    // data-fit-cap: 폭 제한 없이 화면을 다 쓰되, 창이 붙으면 이 폭까지만 줄어드는 페이지(프로젝트 현황 — js/112)
    const cap = wrap ? parseFloat(wrap.dataset.fitCap || window.getComputedStyle(wrap).maxWidth) : NaN;   // 'none' → NaN
    if (cap > 0 && isFinite(cap)) {
        // 페이지는 메인 영역 왼쪽 끝(a.left)에서 시작한다 — 거기서 cap 만큼 + 간격 gap 뒤가 모달 왼쪽(전엔 fullL 기준이라 간격이 20px 이 됐다)
        const free = Math.round(right - (a.left + cap + gap));
        w = Math.min(Math.max(free, P.minW || 600), Math.round(fullW));
        l = right - w;
    }
    // 📏 [2026-12-01] 창별 최소 폭(MODAL_FIT_MIN_W, 데이터) — 표가 넓은 창(업무 묶음)은 여백이 좁아도 이만큼은 열고 페이지가 비킨다.
    //    단 페이지는 minPageW 만큼은 남긴다 — [2026-12-01 사용자 요청 "1366에서 페이지 본문 좁아지는 것"] 360 이던 때 1366 화면에서
    //    페이지가 360px 로 짓눌렸다 → 560. 그 결과 1366·1280 에선 창별 최소 폭이 안 먹고 다른 창(쓰기 창 등)과 같은 600px,
    //    넓은 화면(1600 이상)에서만 넓어진다(1920: 920px).  창 안 표는 최소 폭이 있어 좁으면 옆으로 스크롤한다.
    const bm = boxId && (window.MODAL_FIT_MIN_W || {})[boxId];
    if (bm && w < bm) { w = Math.max(w, Math.min(bm, Math.round(fullW - (P.minPageW || 560)))); l = right - w; }
    if (P.side !== 'right') { w = Math.round(fullW); l = fullL; }
    else if (w < Math.min(P.minHalfW, P.minW || 600)) {
        // 🩹 [2026-12-01 사용자 요청 "1366에서 페이지 본문 좁아지는 것"] 반쪽이 좁을 때 전엔 **영역 전체**로 열었는데, 붙은 창만큼
        //    페이지가 비키므로(_modalDockSync) 페이지가 32px 로 짓눌렸다(1366 화면 · 폭 제한 없는 페이지 — 리뷰·캘린더·알람·목록, 실측).
        //    이제 페이지를 minPageW 남기는 만큼까지만 넓히고, 그래도 minFloorW 보다 좁은 아주 작은 화면에서만 전체로 연다.
        w = Math.max(w, Math.min(P.minW || 600, Math.round(fullW - (P.minPageW || 560))));
        if (w < (P.minFloorW || 420)) { w = Math.round(fullW); l = fullL; } else l = right - w;
    }
    return { l: Math.round(l), t: Math.round(top), w: w, h: Math.round(bottom - top), fullL: Math.round(fullL), gap: gap };
};
// 📏 [2026-11-30 사용자 요청 "엑셀 출력 창도 여백 맞춤 크기 줄여줘"] 내용이 짧은 창은 맞춤 자리·폭은 그대로 두고
//    **높이만 내용만큼**(최대 = 맞춤 높이) — 화면 높이 전체로 열면 아래가 텅 빈다. 대상은 데이터 한 줄.
window.MODAL_FIT_AUTO_H = window.MODAL_FIT_AUTO_H || ['daily-xlsx-box', 'daily-notify-box', 'daily-roster-box'];   // 🔔 알림 확인 · 👥 명단 창(2026-11-30 요청) — ✏️ 내 보고 쓰기·📖 열람 창은 여백을 채워 연다(열람은 2026-11-30 2차 요청)
// 🪟 [2026-12-02 사용자 요청 "여백에 모달이 열려 있는데 새 모달을 열면 덮여서 가려진다 — 왼쪽으로"] 먼저 붙어 있는
//    여백 맞춤 창이 있으면 새 창은 그 **왼쪽**에 붙인다(같은 높이·같은 폭, 모자라면 남는 폭만큼). 페이지는 더 비키지 않고
//    왼쪽 창은 페이지 위에 뜬다(_modalDockSync 가 fitStack 창은 안 센다) — 비키게 하면 1366 화면에서 페이지가 0 이 된다.
//    "먼저 열린 것" 은 연 순서(fitSeq) — 창 크기·탭 전환으로 다시 붙일 때도 같은 순서로 오른쪽부터 채운다.
//    남는 폭이 MODAL_FIT_POLICY.minFloorW 보다 좁으면 예전처럼 같은 자리에 겹쳐 연다(나중 것이 위).
//    🎯 [2026-12-14 사용자 결정, 2026-12-02 것을 바꿈] 왼쪽으로 여는 건 **JIRA 목록 창이 열려 있을 때만** — 그 밖(이슈 카드 창·
//    다른 플래너 화면)에서는 다른 여백 맞춤 창처럼 오른쪽.
//    데이터: 새 창 id → 그 창이 왼쪽에 붙어도 되는 '먼저 열린 창'(CSS 선택자) 목록.
window.MODAL_FIT_STACK_LEFT = window.MODAL_FIT_STACK_LEFT || {
    'jira-issue-box':  ['#pv-box[data-view="jira"]'],   // pv-box = 업무 플래너의 화면 창, data-view = 지금 보이는 화면(js/112)
    'jira-search-box': ['#pv-box[data-view="jira"]'],
    // 📅 [2026-12-22 사용자 요청] 캘린더를 오른쪽에 열어 둔 채 캘린더에서 여는 창 — 날짜·업무 내용, 그 메일 원문, 그 날 노트
    // 📔 [같은 날 사용자 결정 "왼쪽에 열기"] 일일 노트 화면에서 여는 창도 — 쓰기·열람·메일 원문·명단·알림 확인·엑셀
    'cal-day-popup-modal': ['#pv-box[data-view="calendar"]'],
    'inbox-mailraw-box':   ['#pv-box[data-view="calendar"]', '#pv-box[data-view="daily"]'],
    'daily-box':           ['#pv-box[data-view="calendar"]', '#pv-box[data-view="daily"]'],
    'daily-view-box':      ['#pv-box[data-view="calendar"]', '#pv-box[data-view="daily"]'],
    'daily-roster-box':    ['#pv-box[data-view="daily"]'],
    'daily-notify-box':    ['#pv-box[data-view="daily"]'],
    'daily-xlsx-box':      ['#pv-box[data-view="daily"]']
};
// 왼쪽에 이만큼(px)은 남아야 옮긴다 — 없으면 MODAL_FIT_POLICY.minFloorW. 표가 있는 노트 쓰기·열람·명단 창은 좁으면 칸이 눌린다(1366 화면 486px, 실측 — 내용이 한 글자씩 세로로)
window.MODAL_FIT_STACK_MIN_W = window.MODAL_FIT_STACK_MIN_W || { 'daily-box': 600, 'daily-view-box': 600, 'daily-roster-box': 600 };
window._modalStackFloor = function(boxId) { return window.MODAL_FIT_STACK_MIN_W[boxId] || (window.MODAL_FIT_POLICY || {}).minFloorW || 420; };
// 먼저 열려 있는 짝 창들(위 목록). 사람이 옮겨 둔 창도 센다(왼쪽에 자리가 없으면 부르는 쪽이 원래 자리로 연다).
window._modalStackBases = function(boxId) {
    const box = document.getElementById(boxId);
    const sels = (window.MODAL_FIT_STACK_LEFT || {})[boxId] || [];
    return sels.map(function (sel) { return document.querySelector(sel); }).filter(function (o) {
        return o && box && o !== box && !o.contains(box) && !box.contains(o) && window._mreszIsShown(o);
    });
};
// 이 자리(l,t,w,h)에 두면 먼저 열린 창을 덮는데 왼쪽에 자리가 있나 — 그러면 기억해 둔 자리 대신 왼쪽에 붙인다
window._modalStackCovers = function(boxId, l, t, w, h) {
    const bases = window._modalStackBases(boxId);
    if (!bases.length) return false;
    const r = window._modalFitRect(boxId);
    if (!r) return false;
    const edge = Math.min.apply(null, bases.map(function (o) { return o.getBoundingClientRect().left; }));
    if (edge - (r.gap || 10) - r.fullL < window._modalStackFloor(boxId)) return false;
    return bases.some(function (o) {
        const b = o.getBoundingClientRect();
        return Math.min(l + w, b.right) - Math.max(l, b.left) > 24 && Math.min(t + h, b.bottom) - Math.max(t, b.top) > 24;
    });
};
// 창 머리 줄이 다른 창에 가려져 있나 — 누르면 여닫는 단추가 '가려진 창' 을 닫지 않고 앞으로 올리게(_modalRaiseIfCovered)
window._modalCovered = function(boxId) {
    const b = document.getElementById(boxId);
    if (!b || !window._mreszIsShown(b)) return false;
    const r = b.getBoundingClientRect(), y = Math.min(window.innerHeight - 4, Math.max(4, r.top + 18));
    return [0.1, 0.5, 0.9].some(function (k) {
        const x = r.left + r.width * k;
        if (x < 1 || x > window.innerWidth - 1) return false;
        // 다른 **창**이 덮은 것만 — 안내 글·메뉴·로그인 막은 세지 않는다
        for (let n = document.elementFromPoint(x, y); n && n !== document.body; n = n.parentElement) {
            if (n === b) return false;
            if (n.id && window._modalDragIds && window._modalDragIds.has(n.id)) return !b.contains(n);
        }
        return false;
    });
};
//    ⚠️ 단추가 다른 창(플래너 창 등) 안에 있으면 누르는 순간 그 창이 앞으로 나와 늘 '가려짐' 이 된다 → 누르기 **직전** 모습으로 판단한다.
window._modalCoveredAtDown = null;   // { at, ids } — 아래 전역 mousedown 이 적는다
window._modalWasCovered = function(boxId) {
    const d = window._modalCoveredAtDown;
    return d && Date.now() - d.at < 1500 ? d.ids.indexOf(boxId) >= 0 : window._modalCovered(boxId);
};
window._modalRaiseIfCovered = function(boxId, rootId) {
    if (!window._modalWasCovered(boxId)) return false;
    window.bringModalToFront(rootId);
    return true;
};
// 이미 열려 있는 창의 내용만 바꿀 때 — 앞으로 올리고, 먼저 열린 창을 덮고 있으면 왼쪽으로 옮긴다
window._modalShowBeside = function(boxId, rootId) {
    if (window.bringModalToFront) window.bringModalToFront(rootId);
    const box = document.getElementById(boxId);
    if (!box || !window._mreszIsShown(box)) return;
    const c = box.getBoundingClientRect();
    if (window._modalStackCovers(boxId, c.left, c.top, c.width, c.height)) window._modalFitWide(boxId, true);
};
window._modalFitSeq = window._modalFitSeq || 0;
window._modalFitWide = function(boxId, fresh) {
    if ((window.MODAL_FIT_WIDE || []).indexOf(boxId) < 0) return false;
    const box = document.getElementById(boxId);
    const r = window._modalFitRect(boxId);
    if (!box || !r || r.w < 200 || r.h < 200) return false;
    if (fresh || !box.dataset.fitSeq) box.dataset.fitSeq = String(++window._modalFitSeq);
    const mySeq = +box.dataset.fitSeq;
    // 🫨 [2026-12-23] 창에 정해 둔 최소 폭(CSS min-width — 메일 분석 740 · 기안 표 580 · 보관함 528 …)이 맞춤 폭보다 크면
    //    창은 그 폭으로 열려 오른쪽이 화면 밖으로 나가고, '화면 안으로'(_clampModalToViewport)가 밀면 다시 이 함수가 되돌려
    //    창이 좌우로 끝없이 떨렸다(1280 화면 실측 56px — 누르는 사이 단추가 비켜 ← 가 안 눌렸다). 처음부터 실제 폭으로 자리를 잡는다.
    const minW = parseFloat(window.getComputedStyle(box).minWidth) || 0;
    if (minW > r.w) { r.l = Math.max(6, r.l + r.w - minW); r.w = minW; }
    let leftEdge = Infinity;
    window._modalStackBases(boxId).forEach(function (o) {
        if (!((+o.dataset.fitSeq || 0) < mySeq)) return;
        leftEdge = Math.min(leftEdge, o.getBoundingClientRect().left);
    });
    box.dataset.fitStack = '0';
    if (isFinite(leftEdge)) {
        const right2 = Math.round(leftEdge) - (r.gap || 10);
        const w2 = Math.min(r.w, right2 - r.fullL);
        if (w2 >= Math.max(minW, window._modalStackFloor(boxId))) { r.w = w2; r.l = right2 - w2; box.dataset.fitStack = '1'; }
    }
    // 크기조절·위치 기억과 **같은 방식**: max-* 를 풀고 px 로 못박고, 가운데 정렬 transform 을 푼다
    const autoH = (window.MODAL_FIT_AUTO_H || []).indexOf(boxId) >= 0;
    box.style.maxWidth = 'none';
    box.style.maxHeight = autoH ? (r.h + 'px') : 'none';
    box.style.width  = r.w + 'px';
    box.style.height = autoH ? 'auto' : (r.h + 'px');
    box.style.transform = 'none';
    box.style.left = r.l + 'px';
    box.style.top  = r.t + 'px';
    box.dataset.fitDocked = '1';
    window._modalDockSync();
    return true;
};

// 🧲 [2026-11-25 사용자 요청 "겹쳐지지 않도록"] 넓은 모달이 **기본 자리(오른쪽 절반)에 붙어 열려 있는 동안**
//    메인 페이지를 그만큼 왼쪽으로 비킨다(#app-main 오른쪽 여백) — 모달이 페이지 내용을 덮지 않는다.
//    사람이 끌거나 크기를 바꾸면(_modalPosSave) 떠 있는 창으로 보고, 닫거나 최소화하면 페이지를 원래 폭으로 되돌린다.
// 📐 [2026-11-25] 붙어 있는 넓은 모달을 지금 화면에 맞춰 다시 붙인다 — 페이지를 열 때 미리 만들어 둔 모달(업무 보관함·
//    AI 문답)은 프로젝트를 열기 **전** 화면으로 자리를 잡아, 나중에 생긴 프로젝트 탭 줄을 덮었다(사용자 신고).
//    부르는 곳: 창 크기 변경 · 탭 전환(js/23) · 프로젝트 탭 줄이 생기거나 사라질 때(아래 관찰자).
window._modalRefitDocked = function() {
    (window.MODAL_FIT_WIDE || []).forEach(function (id) {
        const box = document.getElementById(id);
        if (box && box.dataset.fitDocked === '1' && window._mreszIsShown(box)) window._modalFitWide(id);
    });
};
(function () {
    let t = null;
    const later = function () { clearTimeout(t); t = setTimeout(function () { try { window._modalRefitDocked(); } catch (e) { /* 자리 잡기 실패가 화면을 막지 않게 */ } }, 60); };
    window.addEventListener('resize', later);
    const hook = function () {
        const bar = document.getElementById('sheet-tabs-bar');
        if (!bar) return;
        // 프로젝트를 열고 닫는 코드(js/04c)가 이 줄의 style.display 와 안의 탭을 바꾼다 — 그 변화를 직접 본다
        //    (ResizeObserver 는 그리기에 묶여 있어 그리기가 쉬면 안 온다 — rAF 와 같은 사정, 실측)
        new MutationObserver(later).observe(bar, { attributes: true, attributeFilter: ['style', 'class'], childList: true });
        if (window.ResizeObserver) new ResizeObserver(later).observe(bar);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();

window._modalDockSync = function() {
    const main = document.getElementById('app-main');
    if (!main) return;
    let reserve = 0;
    // 화면 전체를 쓰는 페이지(간트·프로젝트 목록)는 비키지 않는다 — 좁히면 표가 망가진다, 겹쳐도 된다(사용자 결정 2026-11-25)
    const act = document.querySelector('.tab-panel.active');
    const tab = act ? act.id.replace(/^tab-/, '') : '';
    if ((window.MODAL_DOCK_SKIP_TABS || []).indexOf(tab) < 0) (window.MODAL_FIT_WIDE || []).forEach(function (id) {
        const box = document.getElementById(id);
        if (!box || box.dataset.fitDocked !== '1' || !window._mreszIsShown(box)) return;
        if (box.dataset.fitStack === '1') return;   // 🪟 먼저 열린 창 왼쪽에 붙은 창은 페이지 위에 뜬다 — 페이지를 더 비키지 않는다
        const r = box.getBoundingClientRect();
        const a = main.getBoundingClientRect();
        reserve = Math.max(reserve, Math.round(a.left + main.clientWidth - r.left));
    });
    // 페이지와 모달 사이에도 페이지 여백만큼 띄운다(붙어 보이지 않게)
    const want = reserve > 0 ? (reserve + ((window.MODAL_FIT_POLICY || {}).gapDefault || 10)) + 'px' : '';
    if (main.style.paddingRight === want) return;
    main.style.paddingRight = want;
    // 표·간트처럼 창 크기로 폭을 다시 재는 화면이 따라오게
    try { window.dispatchEvent(new Event('resize')); } catch (e) { /* 옛 브라우저 */ }
};

window._modalPosRestore = function(boxId) {
    const box = document.getElementById(boxId);
    if (!box) return false;
    const p = window._modalPosRead()[boxId];
    if (!p || typeof p.l !== 'number' || typeof p.t !== 'number') return false;
    if (window._modalStackCovers(boxId, p.l, p.t, p.w || box.offsetWidth, p.h || box.offsetHeight)) return false;   // 📅 기억한 자리가 먼저 열린 창을 덮으면 그 왼쪽에(MODAL_FIT_STACK_LEFT)
    // 📐 크기 — 크기조절(startResize/moveResize)과 **같은 방식**: max-* 를 풀고 px 로 못박는다
    //    (max-height 가 걸려 있으면 세로가 그 값에서 잘린다). 화면보다 크면 아래 clamp 가 줄인다.
    if (typeof p.w === 'number' && typeof p.h === 'number' && p.w > 0 && p.h > 0) {
        box.style.maxWidth  = 'none';
        box.style.maxHeight = 'none';
        box.style.width  = p.w + 'px';
        box.style.height = p.h + 'px';
    }
    // 드래그 시작(startDrag)과 **같은 방식**으로 놓는다 — 가운데 정렬 transform 을 풀고 실제 좌표로
    box.style.transform = 'none';
    box.style.left = p.l + 'px';
    box.style.top  = p.t + 'px';
    window._clampModalToViewport(box);
    box.dataset.fitDocked = '0';
    if (window._modalDockSync) window._modalDockSync();
    return true;
};

window._makeResizable = function(boxId, _retry, handleId) {
    const box = document.getElementById(boxId);
    // 일부 모달은 박스를 나중에 만들면서 _makeDraggable을 먼저 부른다(드래그는 핸들러 안에서
    // getElementById를 해서 괜찮지만, 여기선 지금 요소가 있어야 한다) — 한 번만 미뤄 재시도.
    if (!box) {
        if (!_retry) setTimeout(function() { window._makeResizable(boxId, true, handleId); }, 300);
        return;
    }
    // 🎨 [2026-11-30] 본문 버튼 이모지 → Tabler 아이콘(위 _modalBtnWatch). 상자를 새로 만드는 모달도 있어 이른 return 보다 먼저.
    try { window._modalBtnWatch(box); } catch (e) { /* 아이콘 실패가 모달을 막지 않게 */ }
    if (box.dataset.mresz === '1') return;
    box.dataset.mresz = '1';
    if (window._resizableBoxIds.indexOf(boxId) === -1) window._resizableBoxIds.push(boxId);
    if (window._modalBoxRestyle) window._modalBoxRestyle();

    // 기존 CSS resize는 끈다 — 두 방식이 겹치면 모서리에서 네이티브가 먼저 먹어 서로 싸운다
    box.style.resize = 'none';
    if (window._installModalResizeHost) window._installModalResizeHost();
    // 🎨 외곽 테두리(**헤더 배경색**) — 드래그를 등록하는 모달 전부에 자동 적용된다
    if (window._mreszEnsureBorderStyle) {
        window._mreszEnsureBorderStyle();
        box.classList.add('mresz-modal');
        window._mreszHeaderIds[boxId] = handleId || '';
        window._mreszApplyBorder(boxId);
    }

    // 🐛 [2026-10-21 버그수정, 사용자 제보 "버튼이 안 눌린다"]
    //    처음엔 8방향 손잡이를 <div>로 박스 안쪽 가장자리에 깔았다. 그 투명한 띠가 바로 아래에 있는
    //    버튼·스크롤바 위를 덮어 클릭을 먹었다(보관함 하단 버튼들이 대표적).
    //    → 덮개를 아예 두지 않는다. 박스 위에서 마우스가 "가장자리 몇 px 안"에 있는지를 그때그때
    //    계산해서 커서를 바꾸고, 그 상태에서 누를 때만 리사이즈로 가로챈다. 화면을 가리는 요소가
    //    없으므로 어떤 버튼도 막힐 수 없다. 게다가 버튼/입력 위에서는 아예 가로채지 않는다.
    // 🐛🐛 [2026-10-22 실사용 버그수정, 사용자 제보 "상하좌우 늘리고 줄이기가 안 된다"]
    //    띠를 박스 **안쪽**에만 두면, 내용이 넘쳐 스크롤바가 생긴 모달에서는 오른쪽·아래
    //    6px이 통째로 **스크롤바에 덮인다.** 크롬(윈도우)의 고전 스크롤바는 15px 자리를
    //    실제로 차지하고, 그 위를 누르면 **페이지에 mousedown 이 오지 않는다** — 그래서
    //    리사이즈가 영영 시작되지 않는다(개발용 브라우저는 오버레이 스크롤바라 재현이 안 돼
    //    "되는데요"가 나왔다. 실측 환경 차이를 먼저 의심할 것).
    //    → 잡는 띠를 **박스 바깥 링**으로 옮긴다. 바깥엔 스크롤바도 버튼도 없으므로 아무것도
    //      가리지 않고, 예전의 "버튼이 안 눌린다" 사고도 구조적으로 재발할 수 없다.
    //      안쪽 띠는 아주 얇게(EDGE_IN) 남겨 둔다 — 화면 가장자리에 붙은 모달은 바깥 링이
    //      화면 밖이라 잡을 수 없기 때문. 안쪽 띠에서는 예전처럼 isInteractive 가 양보한다.
    //    ⚠️ 바깥 링은 박스 밖이라 **박스에 건 리스너로는 안 잡힌다** — 그래서 아래 전역
    //      핸들러(_installModalResizeHost)가 document 에서 처리한다.
    // 💡 [2026-10-22 3차, 사용자 제보 "커서가 바뀌는 구간이 모달 밖에 있다"]
    //    16/10 은 바깥으로 치우쳐 있었다. 사람은 **모달 테두리 그 자체**를 잡는다고 생각하므로,
    //    테두리가 띠의 **한가운데**여야 손이 가는 곳과 잡히는 곳이 일치한다. → 13/13 대칭.
    //    (총 폭 26px 는 그대로 — 2차에서 넓힌 만큼은 유지하고 중심만 테두리로 옮긴 것이다.)
    //    ⚠️ 이 숫자는 **보이는 테두리가 아니라 투명한 판정 영역**이다 — 그려지는 것이 없고
    //       모달 모양은 그대로다.
    //    바깥 절반이 있어야 하는 이유: 안쪽 절반은 스크롤바에 덮일 수 있다(스크롤바 위를 누르면
    //    페이지에 mousedown 이 오지 않는다 — 2026-10-22 1차 수정 주석 참고).
    //    안쪽 절반이 있어야 하는 이유: 화면 가장자리에 붙은 모달은 바깥쪽이 화면 밖이라 못 잡는다.
    //    모서리(대각선)는 두 축이 동시에 걸리는 지점이라 자동으로 26px 정사각형이 된다.
    const EDGE_OUT = 13;                  // 박스 **바깥**으로 잡히는 두께(px)
    const EDGE_IN  = 13;                  // 박스 **안쪽**으로 잡히는 두께(px) — 버튼 위에서는 isInteractive 가 양보
    const EDGE = 6;                       // (호환) 예전 상수 — dirAt 은 위 두 값을 쓴다
    const minW = parseInt(box.style.minWidth, 10)  || 280;
    const minH = parseInt(box.style.minHeight, 10) || 160;
    let hoverDir = '';
    let rs = null;

    const dirAt = function(x, y) {
        const r = box.getBoundingClientRect();
        if (!r.width || !r.height) return '';
        // 바깥 링 + 얇은 안쪽 띠. 박스 한가운데는 당연히 제외된다.
        if (x < r.left - EDGE_OUT || x > r.right + EDGE_OUT ||
            y < r.top  - EDGE_OUT || y > r.bottom + EDGE_OUT) return '';
        const inX = x > r.left + EDGE_IN && x < r.right  - EDGE_IN;
        const inY = y > r.top  + EDGE_IN && y < r.bottom - EDGE_IN;
        if (inX && inY) return '';        // 내용 한복판 — 손대지 않는다
        let d = '';
        if (y >= r.top    - EDGE_OUT && y <= r.top    + EDGE_IN) d += 'n';
        if (y >= r.bottom - EDGE_IN  && y <= r.bottom + EDGE_OUT) d += 's';
        if (x >= r.left   - EDGE_OUT && x <= r.left   + EDGE_IN) d += 'w';
        if (x >= r.right  - EDGE_IN  && x <= r.right  + EDGE_OUT) d += 'e';
        return d;
    };
    /** 그 점이 박스 **바깥**인가 — 바깥이면 버튼/스크롤바가 있을 수 없어 양보할 필요가 없다. */
    const isOutside = function(x, y) {
        const r = box.getBoundingClientRect();
        return x < r.left || x > r.right || y < r.top || y > r.bottom;
    };
    box._mreszProbe = function(x, y) {    // 전역 핸들러가 이 박스에게 묻는 창구
        // ⚡ [2026-10-22] 등록된 모달이 13개쯤 되는데, 마우스를 움직일 때마다 전부에게 물어본다.
        //    그래서 **싼 것부터** 본다: 크기(0이면 숨김) → 가장자리 판정 → 그제서야 getComputedStyle.
        //    예전엔 포인터와 아무 상관 없는 모달까지 전부 style 계산을 돌렸다.
        if (box.offsetWidth === 0 && box.offsetHeight === 0) return '';
        const d = dirAt(x, y);
        if (!d) return '';
        const cs = window.getComputedStyle(box);
        if (cs.display === 'none' || cs.visibility === 'hidden') return '';
        return d;
    };
    box._mreszStart = function(dir, x, y) { startResize(dir, x, y); };
    box._mreszOutside = isOutside;
    box._mreszInteractive = function(t) { return isInteractive(t); };
    box._mreszCursorFor = function(d) { return cursorFor(d); };
    const cursorFor = function(d) {
        if (d === 'n' || d === 's') return 'ns-resize';
        if (d === 'e' || d === 'w') return 'ew-resize';
        if (d === 'nw' || d === 'se') return 'nwse-resize';
        if (d === 'ne' || d === 'sw') return 'nesw-resize';
        return '';
    };
    // 가장자리라도 "누를 수 있는 것" 위면 리사이즈로 가로채지 않는다 — 클릭이 최우선.
    // 🐛 [2026-10-21 보강, 사용자 제보 "버튼 위에서 커서가 리사이즈로 바뀐다"]
    //    처음엔 태그·클래스 목록으로만 판정했는데, 이 앱은 <span>·<div>에 onclick과 cursor:pointer를
    //    직접 붙여 쓰는 곳이 많아서 목록이 계속 새어 나간다(칩·배지·토글 등). 목록을 늘리는 대신
    //    **이미 손가락 커서인 요소면 무조건 양보**한다 — 눌릴 수 있게 만들어 둔 것은 전부 걸러진다.
    const isInteractive = function(t) {
        if (!t || !t.closest) return false;
        // 🐛🐛 [2026-10-22 실사용 버그수정, 사용자 제보 "모달 동작이 부자연스럽다"]
        //    헤더는 **끌어서 옮기는 면**이다. 그런데 헤더(높이 55px)의 위쪽 13px 이 리사이즈 띠와
        //    겹쳐서, 헤더를 잡으면 **드래그와 리사이즈가 동시에 시작**됐다(실측: 상단+3px·+10px 에서
        //    _mreszActive=true). 둘이 매 프레임 같은 left/top/height 를 서로 다르게 쓰니 어색할 수밖에.
        //    → 모달 **안쪽**에서는 헤더가 이긴다. 위쪽 변 리사이즈는 모달 **바깥** 절반에서 하면 된다
        //      (바깥엔 헤더가 없다). 버튼에 양보하는 것과 같은 원리다.
        const _hid = window._mreszHeaderIds && window._mreszHeaderIds[boxId];
        const _h = _hid && document.getElementById(_hid);
        if (_h && _h.contains(t)) return true;
        if (t.closest('button, input, select, textarea, a, label, summary, [onclick], [role="button"]')) return true;
        try {
            // 자기 자신부터 박스까지 올라가며 pointer 커서가 있으면 클릭 대상으로 본다
            let el = t;
            while (el && el !== box) {
                if (window.getComputedStyle(el).cursor === 'pointer') return true;
                el = el.parentElement;
            }
        } catch (e) { /* 계산 실패 시엔 아래 가장자리 판정으로 넘어간다 */ }
        return false;
    };

    box.addEventListener('mousemove', function(e) {
        // 🐛 [2026-10-22] `rs`(리사이즈 중)만 보고 **드래그 중은 안 봤다.** 헤더를 잡고 끌면
        //    포인터가 모달 위쪽 13px(=리사이즈 띠) 안에 있기 십상인데, 그때마다 여기서
        //    `ns-resize` 를 `!important` 로 덮어써서 드래그 커서(grabbing)와 **깜빡였다.**
        //    모달이 포인터 밑에서 움직이니 매 프레임 바뀐다 — 끌 때 느껴지던 어색함의 정체.
        if (rs || window._mreszDragging) return;
        // ⚡ [2026-10-22] 순서를 바꿨다 — 예전엔 isInteractive 를 **먼저** 불러서, 가장자리 근처가
        //    아닌 한복판에서도 마우스를 움직일 때마다 조상 사슬을 타고 getComputedStyle 을 돌렸다.
        //    먼저 dirAt(사각형 비교 한 번)으로 거르고, 가장자리일 때만 비싼 검사를 한다.
        const d0 = dirAt(e.clientX, e.clientY);
        const d = (d0 && !isInteractive(e.target)) ? d0 : '';
        hoverDir = d;
        // ⚠️ 여기서 `d === hoverDir` 로 조기 반환하면 안 된다 — 전역 핸들러가 지운 뒤에도
        //    기억만 같아서 다시 칠하지 못한다. 중복 호출은 _mreszSetCursor 가 알아서 걸러낸다.
        window._mreszSetCursor(cursorFor(d));   // 빈 문자열이면 원래 커서로 돌아간다
    });
    box.addEventListener('mouseleave', function() {
        if (rs) return;
        hoverDir = ''; window._mreszSetCursor('');
    });

    const startResize = function(dir, x, y) {
        const r = box.getBoundingClientRect();
        // 중앙 정렬(transform)을 실제 좌표로 확정해야 리사이즈 중 튀지 않는다
        box.style.transform = 'none';
        box.style.left = r.left + 'px';
        box.style.top  = r.top  + 'px';
        box.style.maxHeight = 'none';   // max-height가 걸려 있으면 세로가 안 늘어난다
        box.style.maxWidth  = 'none';
        rs = { dir: dir, x: x, y: y, left: r.left, top: r.top, w: r.width, h: r.height };
        document.body.style.userSelect = 'none';
        // 바깥 링 핸들러가 끼어들지 않게 — 끄는 쪽은 endResize 하나뿐이다
        window._mreszActive = true;
        window._mreszSetCursor(cursorFor(dir));
    };
    const moveResize = function(x, y) {
        if (!rs) return;
        const GAP = 6, dx = x - rs.x, dy = y - rs.y;
        let left = rs.left, top = rs.top, w = rs.w, h = rs.h;
        if (rs.dir.indexOf('e') !== -1) w = rs.w + dx;
        if (rs.dir.indexOf('s') !== -1) h = rs.h + dy;
        if (rs.dir.indexOf('w') !== -1) { w = rs.w - dx; left = rs.left + dx; }
        if (rs.dir.indexOf('n') !== -1) { h = rs.h - dy; top  = rs.top  + dy; }
        // 최소 크기 — 왼쪽/위로 줄일 때는 좌표도 같이 되돌려야 반대편 변이 밀리지 않는다
        if (w < minW) { if (rs.dir.indexOf('w') !== -1) left = rs.left + (rs.w - minW); w = minW; }
        if (h < minH) { if (rs.dir.indexOf('n') !== -1) top  = rs.top  + (rs.h - minH); h = minH; }
        // 화면 밖으로 못 나가게 — 가장자리를 넘으면 그 변은 거기서 멈춘다
        if (left < GAP) { w -= (GAP - left); left = GAP; }
        if (top  < GAP) { h -= (GAP - top);  top  = GAP; }
        if (left + w > window.innerWidth  - GAP) w = window.innerWidth  - GAP - left;
        if (top  + h > window.innerHeight - GAP) h = window.innerHeight - GAP - top;
        if (w < minW) w = minW;
        if (h < minH) h = minH;
        box.style.left   = left + 'px';
        box.style.top    = top  + 'px';
        box.style.width  = w + 'px';
        box.style.height = h + 'px';
    };
    const endResize = function() {
        if (_rafId) { cancelAnimationFrame(_rafId); _rafId = 0; }
        if (!rs) return;
        const _rs = rs; rs = null;
        const _r = box.getBoundingClientRect();
        // 🐛 [2026-12-02] 테두리를 누르기만 하고 놓아도 기억했다 — 크기나 자리가 실제로 바뀌었을 때만
        const _changed = Math.abs(_r.width - _rs.w) >= 3 || Math.abs(_r.height - _rs.h) >= 3 || Math.abs(_r.left - _rs.left) >= 3 || Math.abs(_r.top - _rs.top) >= 3;
        if (_changed && window._modalPosSave) window._modalPosSave(boxId, true);   // 크기 + 위치(왼쪽/위 가장자리로 줄이면 위치도 바뀐다)
        document.body.style.userSelect = '';
        window._mreszSetCursor('');
        window._mreszActive = false;
        box.style.cursor = '';
        hoverDir = '';
    };

    box.addEventListener('mousedown', function(e) {
        if (isInteractive(e.target)) return;            // 버튼/입력이 항상 이긴다
        const d = dirAt(e.clientX, e.clientY);
        if (!d) return;
        startResize(d, e.clientX, e.clientY);
        // preventDefault만 — stopPropagation까지 하면 _bindClickToFront(맨 앞으로)가 안 걸린다
        e.preventDefault();
    });
    box.addEventListener('touchstart', function(e) {
        if (!e.touches.length || isInteractive(e.target)) return;
        const t = e.touches[0];
        const d = dirAt(t.clientX, t.clientY);
        if (!d) return;
        startResize(d, t.clientX, t.clientY);
    }, { passive: true });

    // ⚡ [2026-10-22, 사용자 제보 "크기 변경이 부자연스럽다"] 마우스 이동마다 바로 쓰지 않고
    //    **프레임당 한 번**만 쓴다(rAF 묶음). 이동은 위치만 바뀌지만 크기 변경은 모달 **내용 전체가
    //    다시 배치**된다 — 브라우저는 mousemove 를 프레임보다 자주 줄 수 있어서, 그때마다 쓰면
    //    한 프레임에 레이아웃이 여러 번 돈다. 좌표는 마지막 것만 쓰므로 따라오는 정확도는 그대로다
    //    (실측: 기대값과 오차 0, 뒤로 가는 구간 없음).
    let _pendX = 0, _pendY = 0, _rafId = 0;
    const _flushResize = function() {
        _rafId = 0;
        if (rs) moveResize(_pendX, _pendY);
    };
    document.addEventListener('mousemove', function(e) {
        if (!rs) return;
        _pendX = e.clientX; _pendY = e.clientY;
        if (!_rafId) _rafId = requestAnimationFrame(_flushResize);
    });
    document.addEventListener('mouseup', endResize);
    document.addEventListener('touchmove', function(e) {
        if (!rs || !e.touches.length) return;
        moveResize(e.touches[0].clientX, e.touches[0].clientY);
        e.preventDefault();
    }, { passive: false });
    document.addEventListener('touchend', endResize);
    document.addEventListener('touchcancel', endResize);

    // 열릴 때마다 화면 안으로 — 모달마다 "무엇의 display를 바꿔 여는지"가 제각각이라(박스 자신일 수도,
    // 바깥 오버레이일 수도) 둘 다 관찰한다. _makeMinimizable이 ✕ 버튼에서 대상을 알아내는 것과 같은 사정.
    // 📍 "열리는 순간"(숨김→보임)만 가려내려고 직전 상태를 들고 있는다 — 열려 있는 동안의 다른
    //    style 변화(크기·테두리 등)마다 기억한 자리로 되돌리면 사람이 방금 옮긴 것을 빼앗는다.
    let _wasShown = window._mreszIsShown(box);
    const onShown = function() {
        // 드래그·리사이즈 중엔 style 이 매 프레임 바뀐다 — 그때마다 레이아웃을 다시 재면 끊긴다.
        if (window._mreszDragging || window._mreszActive) return;
        const shown = window._mreszIsShown(box);
        const justOpened = shown && !_wasShown;
        _wasShown = shown;
        if (!shown) { if (window._modalBackHidden) window._modalBackHidden(box); if (box.dataset.fitDocked === '1' && window._modalDockSync) window._modalDockSync(); return; }
        if (justOpened && window._modalBackShown) window._modalBackShown(box);   // ↩ 돌아가기(js/143)
        if (justOpened && !(window._modalPosRestore && window._modalPosRestore(boxId)) && window._modalFitWide) window._modalFitWide(boxId, true);
        // 🌐 [2026-11-25] 영어일 때 모달이 열리면 그 글자도 영어로 — 번역 맵(04j)은 언어 버튼을 누를 때만
        //    돌아서, 영어로 바꾼 **뒤에** 처음 만든 모달은 한국어 소스 그대로였다. 한 프레임에 한 번만.
        if (justOpened && window._currentLang === 'en' && window._applyLangLight && !window._langLightQueued) {
            window._langLightQueued = true;
            // ⚠️ requestAnimationFrame 이 아니라 setTimeout — rAF 는 창이 안 보이거나 그리기가 쉬면 안 돌아서
            //    깃발이 true 로 굳고 그 뒤 모든 모달 번역이 멈췄다(실측: 점검을 돌릴 때마다 결과가 3 / 9 / 39 로 흔들렸다).
            setTimeout(function () {
                window._langLightQueued = false;
                try { window._applyLangLight(); } catch (e) { console.warn('[lang] 모달 글자 번역 실패', e); }
            }, 0);
        }
        requestAnimationFrame(function() {
            // 모달 코드가 열면서 가운데로 되돌려도(observer 는 그 코드가 끝난 뒤 돈다) 기억한 자리가 이긴다
            if (justOpened && !(window._modalPosRestore && window._modalPosRestore(boxId)) && window._modalFitWide) window._modalFitWide(boxId);
            window._clampModalToViewport(box);
            // 헤더가 열릴 때 그려지는 모달이 있어, 보일 때 색을 다시 읽는다(숨어 있으면 못 읽는다)
            if (window._mreszApplyBorder) window._mreszApplyBorder(boxId);
        });
    };
    try {
        new MutationObserver(onShown).observe(box, { attributes: true, attributeFilter: ['style', 'class'] });
        if (box.parentElement) {
            new MutationObserver(onShown).observe(box.parentElement, { attributes: true, attributeFilter: ['style', 'class'] });
        }
    } catch (e) { /* 구형 브라우저 — 창 크기 변경 시 보정은 아래에서 계속 동작 */ }
    // 📍 열 때마다 박스를 새로 만드는 모달(JIRA 상세 등)은 지금 이 설정 순간이 곧 "열리는 순간"이다 —
    //    관찰자는 이미 보이는 상태에서 붙어 숨김→보임 전환을 못 보므로 여기서 한 번 복원한다.
    //    🐛 [2026-11-25] 다음 프레임에만 하면 다시 연 상자에 안 먹는 경우가 있었다(실측: 기억된 자리로 한 번 연 JIRA 검색을
    //    기억을 지운 뒤 다시 열면 가운데 기본 위치) — 지금 바로 한 번, 다음 프레임에 한 번 더(둘 다 같은 결과라 두 번 해도 같다).
    const _placeNow = function() { if (!(window._modalPosRestore && window._modalPosRestore(boxId)) && window._modalFitWide) window._modalFitWide(boxId); };
    if (_wasShown && box) box.dataset.fitSeq = String(++window._modalFitSeq);   // 🪟 지금 만든 창 = 가장 나중에 연 창
    if (_wasShown) { _placeNow(); requestAnimationFrame(_placeNow); if (window._modalBackShown) window._modalBackShown(box); }
    if (_wasShown && window._currentLang === 'en' && window._applyLangLight) setTimeout(function() { try { window._applyLangLight(); } catch (e) { /* 번역 실패가 모달을 막지 않게 */ } }, 0);
};

// ══════════════════════════════════════════════════════════════════════
// 💡 [2026-10-22] 모달 **바깥 링**을 잡는 전역 핸들러.
//    박스에 건 리스너는 박스 **안**에서만 울린다 — 바깥 링은 document 에서 받아야 한다.
//    안쪽 띠는 기존 박스 리스너가 그대로 처리하므로, 여기서는 **바깥일 때만** 끼어든다
//    (두 경로가 같은 점을 두고 다투지 않게 하는 선이 `_mreszOutside`다).
// ══════════════════════════════════════════════════════════════════════
// 🐛 [2026-10-22 실사용 버그수정, 사용자 제보 "잡히는 구간 진입이 살짝 느리다"]
//    예전엔 `document.body.style.cursor` 로 커서를 바꿨다. 그런데 `cursor` 는 **상속**이라
//    자기 커서를 따로 가진 요소(오버레이·버튼·입력칸 등) 위에서는 body 값이 **무시된다.**
//    그래서 모달 밖 링에서는 커서가 바뀌는 자리와 안 바뀌는 자리가 섞여 "느리다/안 잡힌다"로
//    느껴졌다. → `<html>` 에 클래스를 걸고 `!important` 로 **전부 덮는다**(드래그·리사이즈의 표준 방식).
// 🎨 [2026-10-22 신규, 사용자 지정] 모달 **외곽 테두리 = 그 모달 헤더의 배경색.**
//
//  모달마다 헤더 색이 다르므로(팔레트·공지 모달은 크림색, AI 문답은 연파랑) 테두리도
//  모달마다 다르다 — 그게 의도다. 헤더와 테두리가 한 벌로 보인다.
//  ⚠️ 색이 **계산값**(computed)이라 CSS 변수처럼 저절로 따라가지 못한다 → 팔레트가 바뀌면
//     다시 칠해야 한다. js/21 이 팔레트를 적용할 때마다 `<style id="cp-live-style">` 의 내용을
//     갈아끼우므로, 그걸 지켜보다가 다시 칠한다(js/21 을 건드리지 않아도 된다).
window._mreszHeaderIds = window._mreszHeaderIds || {};   // modalId → headerId

/** 첨부(기안 작성 모달)와 같은 틀 색 — **헤더 아래 경계선 색**을 쓴다.
 *
 *  ⚠️ 이게 "헤더 색"이다. 헤더 **배경**을 쓰면 안 된다 — 실측하면 둘이 다르고, 첨부의
 *     테두리는 배경이 아니라 아래 경계선 쪽이다:
 *       기안 작성 모달 : 헤더 배경 #e7f3ff / 아래선 #a5c8f0 ← 첨부의 테두리
 *       공지·팔레트 등 : 헤더 배경 #fff8e6 / 아래선 #ffe08a
 *     배경을 쓰면 테두리가 헤더보다 연해서 틀로 안 보인다(그래서 "새로운 스타일"이 됐다).
 *     아래선을 쓰면 모달마다 **자기 헤더와 한 벌**인 틀이 되고, 첨부 모달은 지금 모습 그대로다.
 *  경계선이 없으면 헤더 배경 → 팔레트 강조색 순으로 떨어진다.
 */
window._mreszHeaderBg = function(box, headerId) {
    const header = (headerId && document.getElementById(headerId)) || box.firstElementChild;
    const TRANSPARENT = /^rgba\(\s*0,\s*0,\s*0,\s*0\s*\)$|^transparent$/;
    if (header) {
        const hs = window.getComputedStyle(header);
        const line = hs.borderBottomColor;
        if (parseFloat(hs.borderBottomWidth) > 0 && hs.borderBottomStyle !== 'none'
            && line && !TRANSPARENT.test(line)) return line;
    }
    let el = header || box;
    for (let hop = 0; el && hop < 4; hop++, el = el.parentElement) {
        const bg = window.getComputedStyle(el).backgroundColor;
        if (bg && !TRANSPARENT.test(bg)) return bg;
        if (el === box) break;                    // 모달 자신까지 보고 그만둔다
    }
    return '';
};

window._mreszApplyBorder = function(boxId) {
    const box = document.getElementById(boxId);
    if (!box) return;
    const col = window._mreszHeaderBg(box, window._mreszHeaderIds[boxId]);
    // 모달 상당수가 인라인 style 로 자기 테두리를 갖고 있어 `important` 가 필요하다.
    box.style.setProperty('border-color', col || 'var(--trans-text, #00707d)', 'important');
};

window._mreszApplyAllBorders = function() {
    (window._resizableBoxIds || []).forEach(function(id) { window._mreszApplyBorder(id); });
};

/** 팔레트가 바뀌면 다시 칠한다 — js/21 이 갈아끼우는 <style id="cp-live-style"> 을 지켜본다. */
window._mreszWatchPalette = function() {
    if (window._mreszPaletteWatched) return;
    const tag = document.getElementById('cp-live-style');
    if (!tag) { setTimeout(window._mreszWatchPalette, 500); return; }   // 아직 안 만들어졌으면 기다린다
    window._mreszPaletteWatched = true;
    let timer = null;
    new MutationObserver(function() {
        clearTimeout(timer);
        timer = setTimeout(window._mreszApplyAllBorders, 60);   // 한 번 적용에 여러 번 바뀌므로 묶는다
    }).observe(tag, { childList: true, characterData: true, subtree: true });
};

window._mreszEnsureBorderStyle = function() {
    if (document.getElementById('mresz-border-style')) return;
    const st = document.createElement('style');
    st.id = 'mresz-border-style';
    // 굵기·모양은 **첨부 모달과 같게** 1px solid. 색은 모달마다 다르므로 인라인으로 칠한다.
    st.textContent = '.mresz-modal { border-width: 1px !important; border-style: solid !important;'
                   + ' box-sizing: border-box; }';
    document.head.appendChild(st);
    if (window._mreszWatchPalette) window._mreszWatchPalette();
};

window._mreszSetCursor = function(cur) {
    const root = document.documentElement;
    if (!document.getElementById('mresz-cursor-style')) {
        const st = document.createElement('style');
        st.id = 'mresz-cursor-style';
        st.textContent = ['ns-resize', 'ew-resize', 'nwse-resize', 'nesw-resize'].map(function(c) {
            return 'html.mresz-' + c + ', html.mresz-' + c + ' * { cursor: ' + c + ' !important; }';
        }).join('\n');
        document.head.appendChild(st);
    }
    if (root._mreszCur === cur) return;          // 같은 커서면 DOM 을 건드리지 않는다
    if (root._mreszCur) root.classList.remove('mresz-' + root._mreszCur);
    if (cur) root.classList.add('mresz-' + cur);
    root._mreszCur = cur || '';
};

window._installModalResizeHost = function() {
    if (window._mreszHostOn) return;
    window._mreszHostOn = true;

    /** 그 점에서 잡을 수 있는 박스를 고른다 — 겹쳐 있으면 **위에 있는 것**(z-index). */
    const pick = function(x, y) {
        let best = null, bestZ = -Infinity;
        (window._resizableBoxIds || []).forEach(function(id) {
            const el = document.getElementById(id);
            if (!el || typeof el._mreszProbe !== 'function') return;
            if (!el._mreszOutside(x, y)) return;          // 안쪽은 박스 리스너 담당
            const d = el._mreszProbe(x, y);
            if (!d) return;
            const z = parseInt(window.getComputedStyle(el).zIndex, 10) || 0;
            if (z >= bestZ) { bestZ = z; best = { el: el, dir: d }; }
        });
        return best;
    };

    let hoverEl = null;
    document.addEventListener('mousemove', function(e) {
        // 리사이즈 중엔 박스 핸들러가 몰고 가고, 드래그 중엔 등록된 모달 전부를 훑을 이유가 없다
        if (window._mreszActive || window._mreszDragging) return;
        const hit = pick(e.clientX, e.clientY);
        if (!hit) {
            // 🐛 [2026-10-22] 포인터가 **모달 안쪽**이면 커서는 박스 핸들러가 칠한다 — 여기서
            //    지우면 안 된다. 박스 리스너가 먼저(타깃 단계), 이 document 리스너가 나중에
            //    울리므로, 그냥 지우면 **안쪽 절반에서 커서가 영영 안 바뀐다**(실측으로 잡음).
            const inside = (window._resizableBoxIds || []).some(function(id) {
                const el = document.getElementById(id);
                return el && typeof el._mreszOutside === 'function'
                    && (el.offsetWidth || el.offsetHeight)
                    && !el._mreszOutside(e.clientX, e.clientY);
            });
            if (!inside && hoverEl !== null) { window._mreszSetCursor(''); hoverEl = null; }
            return;
        }
        hoverEl = hit.el;
        window._mreszSetCursor(hit.el._mreszCursorFor(hit.dir) || '');
    });

    document.addEventListener('mousedown', function(e) {
        const hit = pick(e.clientX, e.clientY);
        if (!hit) return;
        hit.el._mreszStart(hit.dir, e.clientX, e.clientY);
        e.preventDefault();                               // 바깥 링엔 누를 것이 없다
    }, true);                                             // capture — 뒤에 깔린 것이 먼저 먹지 않게

    document.addEventListener('mouseup', function() {
        if (hoverEl) { window._mreszSetCursor(''); hoverEl = null; }
    });

    document.addEventListener('touchstart', function(e) {
        if (!e.touches.length) return;
        const t = e.touches[0];
        const hit = pick(t.clientX, t.clientY);
        if (hit) hit.el._mreszStart(hit.dir, t.clientX, t.clientY);
    }, { passive: true, capture: true });
};

// 파일이 다 읽히는 즉시 한 번 — _makeResizable 안의 호출은 그보다 먼저 일어날 수 있다.
window._installModalResizeHost();

// 💡 [2026-10-22] `_makeDraggable`을 거치지 않아 크기조절이 안 걸려 있던 모달들.
//    **데이터로 적는다**(코드에 if 를 늘리지 않는다 — CLAUDE.md). 요소가 없으면 조용히 건너뛴다.
window.RESIZABLE_EXTRA_MODALS = window.RESIZABLE_EXTRA_MODALS || [
    'drive-file-modal',     // 구글 드라이브 프로젝트 열기
    'inbox-dist-modal',     // 보관함 → 프로젝트 배분
    'cal-sync-help-modal'   // 캘린더 동기화 도움말
];
document.addEventListener('DOMContentLoaded', function() {
    (window.RESIZABLE_EXTRA_MODALS || []).forEach(function(id) {
        const box = document.getElementById(id);
        if (!box) return;
        // 🎨 [2026-11-24] 이 셋은 _makeDraggable 을 안 거쳐 헤더 팔레트 규칙에서 빠져 있었다(살구색으로 남음) —
        //    첫 자식 헤더(.history-header)를 같이 등록한다. 테두리 계산보다 **먼저**(위 _makeDraggable 과 같은 순서).
        const hdr = box.firstElementChild;
        const hid = hdr && hdr.id && hdr.classList.contains('history-header') ? hdr.id : '';
        if (hid && window._modalHdrRegister) window._modalHdrRegister(hid);
        window._makeResizable(id, false, hid || undefined);
    });
});

window.addEventListener('resize', function() {
    clearTimeout(window._clampModalsTimer);
    window._clampModalsTimer = setTimeout(window._clampAllModals, 120);
});

// ── 공통 모달 최소화(하단 taskbar) 함수 ──────────────────────
// 💡 [2026-09-02 신규] 모달이 여러 개 뜨면 화면을 가려서 불편하다는 요청으로 추가.
//    헤더의 ✕ 닫기 버튼 왼쪽에 ▼(최소화) 버튼을 자동으로 끼워 넣는다. 각 모달이 실제로 어떤 요소의
//    display를 토글해서 열고 닫는지(오버레이 wrapper와 실제 박스가 분리된 모달도 있고, 박스 자신이
//    곧 토글 대상인 모달도 있음)는 모달마다 제각각이라, 이미 있는 ✕ 버튼의 onclick 문자열에서
//    getElementById(...) 대상을 그대로 읽어내는 방식으로 알아낸다 — 그래서 모달 39개+ 각각의 내부
//    구조를 일일이 알 필요 없이 이 파일 하나만으로 전체에 적용됨.
window._modalMinimized = window._modalMinimized || {};

// 📌 [2026-11-17 사용자 요청 "4개 모달 탭은 x 를 눌러도 항상 하단에 보이도록 유지"] 하단 taskbar
//    기본 바로가기 4개(AI 문답/AI 메일 분석/AI 업무 보관함/AI 요약, 아래 DEFAULTS 와 같은 handleId
//    목록)는 "자주 쓰는 걸 매번 메뉴에서 안 찾아도 되게" 만든 고정 자리다 — 그런데 칩의 ✕는 그
//    칩 자체를 없애(완전히 닫아)버려서, 한 번 닫으면 다시 메뉴에서 열어야 했다. 이 4개만 칩에서
//    ✕(닫기) 버튼을 **아예 안 만든다**(▲/▼ 복원·재최소화만 남김) — 눌러도 안 닫히는 죽은 버튼을
//    남기는 대신, 애초에 "닫을 수 없다"는 걸 버튼이 없는 것으로 보여준다.
// 🧩 [2026-12-07 사용자 요청 "ai 업무분석 잘 안쓰니 삭제하고 그 자리에 부품배치(도면뷰어)"] 'mail-drag-handle' 을 뺐다 —
//    그 자리에는 js/94 가 고정 칩(_taskbarLauncher, afterHandle:'gantt-qa-drag')으로 부품배치를 둔다. 메뉴에서 열면 보통 칩.
var PINNED_TASKBAR_HANDLE_IDS = ['gantt-qa-drag', 'inbox-drag-handle', 'ai-summary-drag'];

// 핸들(헤더) 안에서 실제 ✕ 닫기 버튼을 찾는다. 모든 모달이 --modal-icon-bg 스타일을 공용으로 쓰는
// 규칙(styles.css 참고)을 이용 — 못 찾으면 텍스트가 ✕/×/X인 버튼으로 한 번 더 시도.
function _findModalCloseBtn(handle) {
    if (!handle) return null;
    const all = Array.prototype.slice.call(handle.querySelectorAll('button'));
    let cands = all.filter(function(b) { return (b.getAttribute('style') || '').indexOf('modal-icon-bg') !== -1; });
    if (!cands.length) {
        cands = all.filter(function(b) {
            const t = (b.textContent || '').trim();
            return t === '✕' || t === '×' || t.toLowerCase() === 'x';
        });
    }
    return cands.length ? cands[cands.length - 1] : null;
}

// 헤더의 제목 텍스트만 뽑아낸다(도움말 아이콘/툴팁처럼 중첩된 요소의 텍스트는 제외).
// 💡 [2026-09-11 버그 수정] 이전 코드는 cand의 직계 TEXT_NODE만 읽어서
//    <span>💬 <span id="qa-title">AI 문답</span></span> 구조에서 "💬" 이모지만
//    잡고 멈췄다(서브 span 텍스트 누락) → 칩 라벨이 이모지 하나만 나오는 버그.
//    cloneNode로 버튼·말풍선 도움말 요소를 제거한 뒤 전체 textContent를 읽어 정확한 제목을 추출.
// 🎨 [2026-11-30] 하단 최소화 탭의 라벨 — 제목 앞 아이콘도 Tabler 로. 제목 이모지가 남아 있으면 표(MODAL_HDR_ICONS)로 바꾸고,
//    이미 헤더가 아이콘으로 칠해졌으면(글자엔 이모지가 없다) 헤더의 그 아이콘을 따라 단다. 말풍선(title)은 글자만.
function _mtcSetLabel(label, handle, modalId) {
    let text = _modalTitleFor(handle, modalId);
    let ti = null;
    const m = text.match(window._modalHdrEmojiRe || /$^/);
    if (m && window.MODAL_HDR_ICONS && window.MODAL_HDR_ICONS[m[1]]) { ti = window.MODAL_HDR_ICONS[m[1]]; text = text.slice(m[0].length); }
    if (!ti && handle) {
        const hi = handle.querySelector('.mhdr-ico');
        if (hi) { const mm = hi.className.match(/\bti-([\w-]+)/); if (mm) ti = mm[1]; }
    }
    label.textContent = text;
    label.title = text;
    if (ti) {
        const ic = document.createElement('i');
        ic.className = 'ti ti-' + ti + ' mtc-ico'; ic.setAttribute('aria-hidden', 'true');
        label.insertBefore(ic, label.firstChild);
    }
}
function _modalTitleFor(handle, modalId) {
    if (!handle) return modalId;
    // [2026-12-17 사용자 신고 "mps-ask-box ??"] 제목이 맨 글자인 헤더에선 최소화·✕ 를 묶은 span 이 첫 span 이라 제목이 빈 값 → 창 id 가 칩에 찍혔다. 단추 묶음은 제목 후보에서 뺀다.
    const cand = Array.prototype.filter.call(handle.querySelectorAll('span, h3, strong'), function (c) { return !c.closest('button') && !c.querySelector('.modal-min-btn'); })[0];
    let text = '';
    if (cand) {
        var clone = cand.cloneNode(true);
        var removeEls = clone.querySelectorAll('button, .modal-min-btn, .inbox-help-ico, .modal-icon-btn');
        for (var ri = 0; ri < removeEls.length; ri++) {
            if (removeEls[ri].parentNode) removeEls[ri].parentNode.removeChild(removeEls[ri]);
        }
        text = clone.textContent;
    }
    if (!String(text).trim()) {
        const hc = handle.cloneNode(true);
        Array.prototype.forEach.call(hc.querySelectorAll('button'), function (b) { b.remove(); });
        text = hc.textContent;
    }
    text = text.replace(/\s+/g, ' ').trim();
    return text ? text.slice(0, 20) : modalId;
}

// 🐛 [2026-09-11 버그 수정] "여러 프로젝트를 오가며 이런저런 모달을 연 뒤, AI 문답을 타스크바에서
//    복원하면 화살표(▲/▼)는 정상적으로 바뀌는데 창 자체는 안 보인다" 제보의 원인 — AI 문답은
//    toggleTarget이 실제 열고닫히는 바깥 오버레이(gantt-qa-modal)가 아니라 그 자식 박스
//    (gantt-qa-box)라서(_modalToggleTarget 참고), 복원 시 bringModalToFront(toggleEl.id)를 그대로
//    부르면 "박스" 자신의 z-index만 올라간다. 그런데 바깥 오버레이가 이미 자체 z-index를 갖고 있어
//    별도의 쌓임 맥락(stacking context)을 만들어버리므로, 그 안의 자식 z-index를 아무리 올려도
//    "다른 모달과 비교했을 때"는 전혀 반영되지 않는다(바깥 오버레이의 z-index가 그대로 상한선).
//    그 결과 AI 문답보다 나중에 연 다른 모달(예: 우선순위 점수 설정 등)이 있으면 그 뒤에 가려진 채
//    "열렸지만 안 보이는" 상태가 됨 — 어떤 모달을 그 사이에 열었었는지에 따라 달라지니 "특정 경우를
//    확정할 수 없다"는 제보와도 일치. 진짜 오버레이 조상(.modal-overlay 클래스가 붙어있거나, body의
//    직계 자식인 지점)까지만 거슬러 올라가서 그 요소를 최상단으로 올리도록 고친다 — toggleTarget이
//    이미 그 오버레이 자신인 대다수 모달은 한 바퀴만 돌고 자기 자신을 그대로 반환하므로 동작 변화 없음.
//    🐛 [2026-09-11 버그 수정 2] 처음엔 "body 직계 자식까지"만 보고 멈췄는데, task-inbox-overlay처럼
//    body가 아니라 #app-main 밑에 정적으로 박혀 있는 오버레이도 있어서(반대로 이런 건 body 직계
//    자식으로 착각하고 #app-main까지 계속 더 올라가버려 엉뚱한 요소의 z-index를 건드릴 뻔했다) —
//    ".modal-overlay" 클래스를 우선 신호로 먼저 확인하도록 고쳤다.
//    🐛 [2026-09-11 버그 수정 3] 그런데 그 보조 신호("일단 부모가 있으면 한 칸 더 올라가고, body
//    직계 자식에서 멈춘다")가 너무 느슨했다 — alarm-modal/alarm-settings-modal/alarm-schedule-modal/
//    notice-modal처럼 ".modal-overlay" 클래스도 없고 애초에 감싸는 오버레이 래퍼 자체가 없이(자기
//    자신이 이미 최상위 모달 박스) 그냥 #app-main 아래 나란히 배치된 정적 HTML 모달들까지, 부모가
//    #app-main이라는 이유만으로 그 #app-main까지 잘못 걸어 올라가서 최소화 시 앱 전체 화면
//    (#app-main)을 통째로 숨겨버리는 훨씬 심각한 회귀를 만들 뻔했다(실측 테스트로 발견).
//    실제 오버레이 래퍼와 "그냥 어쩌다 안에 있는 평범한 레이아웃 컨테이너(#app-main)"를 구분하는
//    믿을 만한 신호는 CSS position — 이 앱의 모든 모달 오버레이는 화면 전체를 덮도록 항상
//    position:fixed이고, #app-main 등 일반 레이아웃 컨테이너는 그렇지 않다(static/relative).
//    "부모가 fixed가 아니면 거기서 멈추고 지금 요소 자신을 반환"으로 바꿔서, 진짜 fixed 오버레이가
//    한 겹 이상 겹쳐 있는 경우에만 올라가고, 그 밖의 경우(alarm-modal류)는 절대 부모로 넘어가지
//    않도록 고쳤다.
function _modalStackingRoot(el) {
    let cur = el;
    while (cur && cur !== document.body) {
        if (cur.classList && cur.classList.contains('modal-overlay')) return cur;
        const parent = cur.parentElement;
        if (!parent || parent === document.body) return cur;
        if (getComputedStyle(parent).position !== 'fixed') return cur;
        cur = parent;
    }
    return el;
}
function _bringModalStackToFront(el) {
    const root = _modalStackingRoot(el);
    if (!root) return;
    if (root.id && window.bringModalToFront) { window.bringModalToFront(root.id); return; }
    // id가 없는 동적 요소는 bringModalToFront(id 조회 필요)를 못 쓰므로 직접 z-index를 올린다
    // (아래 "새 모달 자동 최상단" 옵저버의 폴백과 동일한 방식).
    window._topModalZ = (window._topModalZ || 9999) + 1;
    root.style.zIndex = String(window._topModalZ);
}

// ✕ 버튼의 onclick에서 실제 토글 대상 id를 읽어낸다. 못 찾으면 modalId 자신을 토글 대상으로 가정
// (박스 자신이 곧 열고 닫는 대상인 모달들이 이 경우에 해당).
function _modalToggleTarget(modalId, closeBtn) {
    const onclickAttr = closeBtn ? (closeBtn.getAttribute('onclick') || '') : '';
    const m = /getElementById\(\s*['"]([\w-]+)['"]\s*\)/.exec(onclickAttr);
    if (m) {
        const el = document.getElementById(m[1]);
        if (el) return el;
    }
    const modalEl = document.getElementById(modalId);
    // 💡 [버그 수정 2026-09-06] "AI 업무 보관함이 안 열림(특히 다른 모달을 이미 열어본 뒤)" 제보의
    //    원인 — task-inbox-modal처럼 ✕ 버튼이 onclick에 getElementById(...)를 직접 안 쓰고 이름
    //    있는 도우미 함수(window.closeTaskInbox() 등)만 호출하는 모달은, 위 정규식이 못 찾아서
    //    modalId 자신(오버레이의 자식인 내부 박스)을 최소화 대상으로 잘못 골랐다. 이 앱의 실제
    //    open/closeXxx() 로직은 항상 부모(오버레이 wrapper)의 display만 토글하고 자식 박스 자신의
    //    인라인 display는 절대 건드리지 않으므로, 최소화가 자식만 display:none으로 숨긴 뒤엔 그
    //    뒤로 openXxx()를 아무리 다시 불러도(부모만 다시 보이는 값으로 "재확인"될 뿐 자식은 그대로
    //    none) 화면에 아무것도 안 보여 "모달이 안 열리는" 것처럼 보였다.
    // 🐛 [2026-09-11 버그 수정] 위 최초 수정은 부모에 ".modal-overlay" 클래스가 붙어있을 때만
    //    잡아냈는데, AI 문답(gantt-qa-modal/gantt-qa-box)·새 프로젝트 등록 위자드(npw-modal/npw-box)
    //    처럼 그 클래스 없이 그냥 body 바로 아래 오버레이 div로만 만들어진 모달은 여전히 못 잡아서
    //    같은 증상(+ 타스크바 복원 시 z-index도 이 자식 기준으로 잘못 올라감 — 73c249f 참고)이 났다.
    //    클래스 이름에 의존하지 않고, "body의 직계 자식까지 거슬러 올라간 실제 조상"을 구조적으로
    //    찾는 _modalStackingRoot로 일반화 — 새 모달이 어떤 클래스를 쓰든 상관없이 항상 정확히 잡는다.
    if (modalEl) {
        const root = _modalStackingRoot(modalEl);
        if (root && root !== modalEl) return root;
    }
    return modalEl;
}

// 💡 [2026-09-02 버그 수정] mouseover/mouseout으로 배경색을 직접 칠하는 방식은, 마우스가 버튼
//    위에 있는 상태에서 모달이 최소화(display:none)되면 mouseout이 아예 발생하지 않아 "hover 배경색이
//    입혀진 채로 굳어버리는" 문제가 있었다(복원해도 실제로 마우스를 다시 올렸다 떼야만 정상화됨).
//    JS로 배경을 직접 칠하는 대신 CSS :hover로 처리하면 DOM이 안 보이는 동안 상태가 아예 존재하지
//    않으므로 이 문제가 원천적으로 발생하지 않는다.
if (!document.getElementById('modal-taskbar-style')) {
    const _mtStyle = document.createElement('style');
    _mtStyle.id = 'modal-taskbar-style';
    // 💡 [2026-09-02 신규] 하단 박스도 상단 시트탭(엑셀 시트탭처럼 색이 있는 프로젝트 탭)과 같은
    //    "지금 적용 중인 테마 색"을 따르도록, hover 색은 칩마다 --mtc-hover-bg/--mtc-hover-border로
    //    주입해서 쓴다(고정값이 아니라 칩 생성 시점의 실제 테마 색 — renderSheetTabsBar와 동일한 방식).
    _mtStyle.textContent = '.modal-icon-btn:hover { background: var(--modal-icon-hover-bg) !important; }\n'
        + '.modal-taskbar-chip:hover { background: var(--mtc-hover-bg, #f3f6fa) !important; border-color: var(--mtc-hover-border, #ccd5dd) !important; }';
    document.head.appendChild(_mtStyle);
}

function _modalIconBtn(html, title) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = title;
    btn.className = 'modal-icon-btn';
    btn.innerHTML = html;
    btn.style.cssText = 'background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:14px; cursor:pointer; width:24px; height:24px; padding:0; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:0.15s;';
    return btn;
}

// 💡 [2026-09-02 버그 수정] 왼쪽 시작 위치가 화면(사이드바 아래)에 고정돼 있어서 메인 콘텐츠 박스
//    시작 지점과 어긋나 보였다 — #app-main(사이드바 접힘/펼침에 따라 margin-left가 바뀌는 실제
//    콘텐츠 영역)의 왼쪽 끝~오른쪽 끝 폭에 정확히 맞추고, 사이드바를 접었다 펴도 계속 맞도록
//    ResizeObserver로 추적한다. [2026-09-02 추가] 오른쪽도 화면 끝이 아니라 #app-main 폭으로
//    제한해서, 상단 시트탭 바처럼 "메인 콘텐츠 박스를 넘어가지 않게" 한다.
const MT_TAB_W = 160;   // 상단 시트탭 바(renderSheetTabsBar)의 DEFAULT_TAB_W와 동일 — "엑셀 시트 너비"
const MT_TAB_MIN_W = 70; // 〃 MIN_TAB_W와 동일
const MT_GAP = 8;

let _mtBoundsSynced = false;
function _syncTaskbarBounds(bar) {
    const mainEl = document.getElementById('app-main');
    if (mainEl) {
        const r = mainEl.getBoundingClientRect();
        bar.style.left = r.left + 'px';
        bar.style.width = r.width + 'px';
    } else {
        bar.style.left = '10px';
        bar.style.width = 'calc(100% - 20px)';
    }
    _relayoutTaskbarChips(bar);
}

// 💡 [2026-09-02 신규] 박스가 많아지면 2단으로 줄바꿈되던 걸 1단 유지로 바꾸고, 대신 제한된 폭 안에
//    맞도록 각 박스 폭을 촘촘히 줄여간다(상단 시트탭 바의 자동 축소 로직과 동일한 방식). 기본 폭
//    (MT_TAB_W)으로 다 안 들어가면 MT_TAB_MIN_W까지 균등하게 줄이고, 그 축소 모드에서는 복원(▲)
//    버튼을 숨기고(더블클릭으로 복원 가능) 글자 크기도 줄여서 좁은 폭에서도 제목이 최대한 보이게 한다.
// 🖱️ [2026-11-30 사용자 요청 "칩 위치를 마우스로 잡아서 위치 이동 가능하게"] 하단 바 칩 순서 — 드롭다운·사이드바 끌기(js/19b `_ddReorder`)와 **같은 방식**
//    (끌어서 다른 칩의 왼쪽/오른쪽 절반에 걸치면 바로 옮기고, 놓을 때 이 PC 의 브라우저에 저장, 저장 뒤 새로 생긴 칩은 끝에).
//    칩은 생겼다 사라졌다 하므로 끌기는 칩마다가 아니라 **바 하나**에 건다(_mtBindReorder). 칩 이름표는 `data-mt-id`(최소화 칩 = 모달 id, 고정 칩 = mtl-…).
//    기본 순서로 되돌리기: `localStorage.removeItem('gantt_taskbar_order_v1')`.
var MT_ORDER_KEY = 'gantt_taskbar_order_v1';
function _mtChipId(c) { return (c && c.getAttribute && c.getAttribute('data-mt-id')) || ''; }
function _mtApplyOrder(bar) {
    if (!window._ddReorder || bar._mtDragging) return;
    const kids = Array.prototype.slice.call(bar.children);
    const ord = window._ddReorder.order(MT_ORDER_KEY, kids, _mtChipId);
    if (ord.some(function(c, i) { return c !== kids[i]; })) ord.forEach(function(c) { bar.appendChild(c); });
}
function _mtSaveOrder(bar) {
    // 지금 보이는 칩 순서 + 지금 없는 칩(최소화 안 한 창)은 저장돼 있던 앞 칩 뒤에 그대로 끼워 둔다 — 다음에 생기면 제자리로
    const now = Array.prototype.map.call(bar.children, _mtChipId).filter(Boolean);
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(MT_ORDER_KEY) || '[]') || []; } catch (e) { saved = []; }
    const out = now.slice();
    saved.forEach(function(id, i) {
        if (out.indexOf(id) !== -1) return;
        let at = 0;
        for (let k = i - 1; k >= 0; k--) { const p = out.indexOf(saved[k]); if (p !== -1) { at = p + 1; break; } }
        out.splice(at, 0, id);
    });
    try { localStorage.setItem(MT_ORDER_KEY, JSON.stringify(out)); } catch (e) { /* 저장 못 해도 이번 화면 순서는 바뀐 채다 */ }
}
function _mtBindReorder(bar) {
    if (bar._mtReorderOn) return;
    bar._mtReorderOn = true;
    let dragEl = null;
    const chipOf = function(t) { return t && t.closest ? t.closest('.modal-taskbar-chip') : null; };
    const place = function(e) {
        const c = chipOf(e.target);
        if (!dragEl || !c || c === dragEl) return;
        const r = c.getBoundingClientRect();
        bar.insertBefore(dragEl, (e.clientX - r.left) < r.width / 2 ? c : c.nextSibling);   // 걸친 칩의 왼쪽/오른쪽으로 바로(자리표시자 없이)
    };
    bar.addEventListener('dragstart', function(e) {
        const c = chipOf(e.target);
        if (!c) return;
        dragEl = c; bar._mtDragging = true;
        c.style.opacity = '0.4';
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', _mtChipId(c)); } catch (err) { /* ignore */ }
    });
    bar.addEventListener('dragover', function(e) { if (!dragEl) return; e.preventDefault(); place(e); });
    bar.addEventListener('drop', function(e) { if (!dragEl) return; e.preventDefault(); place(e); });   // 빠르게 휙 놓으면 마지막 자리 dragover 가 안 뜰 수 있다(js/19b 와 같은 이유)
    bar.addEventListener('dragend', function() {
        if (!dragEl) return;
        dragEl.style.opacity = '';
        dragEl = null; bar._mtDragging = false;
        _mtSaveOrder(bar);
    });
}

function _relayoutTaskbarChips(bar) {
    _mtApplyOrder(bar);
    Array.prototype.forEach.call(bar.children, function(c) { if (c.getAttribute('draggable') !== 'true') c.setAttribute('draggable', 'true'); });
    const chips = Array.prototype.slice.call(bar.children);
    const n = chips.length;
    if (!n) { _updateTaskbarReserve(bar); return; }
    const available = bar.clientWidth;
    const neededAtDefault = n * MT_TAB_W + (n - 1) * MT_GAP;
    let chipW = MT_TAB_W;
    let shrink = false;
    if (neededAtDefault > available && available > 0) {
        chipW = Math.max(MT_TAB_MIN_W, Math.floor((available - (n - 1) * MT_GAP) / n));
        shrink = true;
    }
    chips.forEach(function(chip) {
        chip.style.width = chipW + 'px';
        chip.style.flex = '0 0 ' + chipW + 'px';
        chip.style.fontSize = shrink ? '11px' : '12.5px';
        const restoreBtn = chip.querySelector('.mtc-restore-btn');
        if (restoreBtn) restoreBtn.style.display = shrink ? 'none' : 'flex';
    });

    _updateTaskbarReserve(bar);
}

// 💡 [2026-09-02 신규] "모든 페이지에서 하단 박스와 메인 상자가 겹치지 않도록" — 각 탭의 내부 스크롤
//    영역(예: #gantt-table-scroll 등, styles.css의 has-multi-sheet-bar 규칙 + 각 요소 인라인
//    max-height에 이미 걸려있는 var(--mt-reserve, 0px))에서 실시간으로 빼줄 여백을 문서 루트에
//    설정한다. 간격 12px는 UI 기본 여백 단위(.concept-section margin-bottom)와 동일하게 맞춘 값.
function _updateTaskbarReserve(bar) {
    const hasChips = bar.children.length > 0;
    const reserve = hasChips ? (bar.offsetHeight + 12) : 0;
    document.documentElement.style.setProperty('--mt-reserve', reserve + 'px');
    _syncSummaryScrollHeight();
}

// 💡 [2026-09-02 신규] #summary-table-scroll 시작 위치(top)를 CSS 변수로 기록
//    height 는 calc(100vh - var(--summary-scroll-top) - var(--mt-reserve)) 로 HTML에 지정하여
//    창 크기·줌 변화 시에도 100vh 가 자동 추적 → 갭이 항상 일정하게 유지됨.
//    JS 는 레이아웃 구조가 바뀔 때(멀티시트 바 추가/제거)만 변수를 갱신.
//    [2026-09-02 확장] --tab-wrap-top 도 함께 갱신 (Address/BriefSpec/MCTable/Alarm 탭 flex 높이 기준).
function _syncSummaryScrollHeight() {
    var el = document.getElementById('summary-table-scroll');
    if (el) {
        var top = el.getBoundingClientRect().top;
        if (top >= 10) { // 탭이 숨겨진 상태(display:none)면 스킵
            document.documentElement.style.setProperty('--summary-scroll-top', Math.round(top) + 'px');
        }
    }
    _syncTabWrapTop();
}

// 💡 [2026-09-02 신규] Address/BriefSpec/MCTable/Alarm 탭의 .concept-tab-wrap 시작 y좌표를
//    CSS 변수 --tab-wrap-top 으로 기록. 이 탭들의 wrap 시작점 = #app-main.top + #sheet-tabs-bar.height
//    이므로, 탭이 숨겨져 있어도 언제나 정확히 계산 가능. CSS 쪽에서는
//    height: calc(100vh - var(--tab-wrap-top) - var(--mt-reserve)) 로 각 wrap을 뷰포트에 꽉 채운다.
function _syncTabWrapTop() {
    var appMain = document.getElementById('app-main');
    if (!appMain) return;
    // 📏 [2026-11-24 "여백 통일성"] 보이는 wrap 이 있으면 **그 실제 위치**를 쓴다 — 계산값(#app-main.top + 시트 바)이
    //    실측 wrap 위치보다 2px 작아서(116 vs 118) 이 변수를 쓰는 탭은 아래 여백이 47px, 직접 재는 Summary 만 49px 였다.
    //    탭이 다 숨겨져 있을 때만 예전 계산으로 떨어진다(wrap 의 top 은 높이와 무관해 되먹임이 없다).
    var shown = Array.prototype.find.call(document.querySelectorAll('.concept-tab-wrap'), function(w) {
        if (w.closest('#pv-box')) return false;   // 🪟 창으로 옮겨 담은 화면(js/112)은 재지 않는다
        var r = w.getBoundingClientRect(); return r.height > 0 && r.top >= 10;
    });
    if (shown) { document.documentElement.style.setProperty('--tab-wrap-top', Math.round(shown.getBoundingClientRect().top) + 'px'); return; }
    var mainTop = Math.round(appMain.getBoundingClientRect().top);
    var sheetBar = document.getElementById('sheet-tabs-bar');
    var sheetH = (sheetBar && sheetBar.offsetHeight) ? sheetBar.offsetHeight : 0;
    document.documentElement.style.setProperty('--tab-wrap-top', (mainTop + sheetH) + 'px');
}

function _modalTaskbarEl() {
    let bar = document.getElementById('modal-taskbar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'modal-taskbar';
        bar.style.cssText = 'position:fixed; bottom:0; z-index:99999; display:flex; gap:' + MT_GAP + 'px; flex-wrap:nowrap; overflow:hidden; pointer-events:none;';
        document.body.appendChild(bar);
        _mtBindReorder(bar);   // 🖱️ 칩 끌어서 순서 바꾸기
    }
    _syncTaskbarBounds(bar);
    if (!_mtBoundsSynced) {
        _mtBoundsSynced = true;
        window.addEventListener('resize', function() { _syncTaskbarBounds(bar); });
        const mainEl = document.getElementById('app-main');
        if (mainEl && window.ResizeObserver) {
            new ResizeObserver(function() { _syncTaskbarBounds(bar); }).observe(mainEl);
        }
    }
    return bar;
}

// 헤더에 ▼ 최소화 버튼을 끼워 넣는다. ✕ 버튼 패턴을 못 찾으면 조용히 건너뜀(해당 모달은 최소화
// 미적용 — 앱이 깨지지 않도록 안전하게 실패).
window._makeMinimizable = function(modalId, handleId) {
    const handle = document.getElementById(handleId);
    if (!handle || handle.querySelector('.modal-min-btn')) return;
    const closeBtn = _findModalCloseBtn(handle);
    if (!closeBtn) { console.warn('[modal-taskbar] 닫기 버튼을 못 찾아 최소화 미적용:', modalId); return; }

    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.className = 'modal-min-btn modal-icon-btn';
    minBtn.title = (window._currentLang === 'en') ? 'Minimize' : '최소화';
    minBtn.innerHTML = '<i class="ti ti-chevron-down"></i>';
    minBtn.setAttribute('style', closeBtn.getAttribute('style') || '');
    // 헤더(드래그 손잡이) 안에 있으므로 mousedown/touchstart가 드래그 시작으로 번지지 않게 막는다.
    minBtn.addEventListener('mousedown', function(e) { e.stopPropagation(); });
    minBtn.addEventListener('touchstart', function(e) { e.stopPropagation(); }, { passive: true });
    minBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        window._minimizeModal(modalId, handleId, closeBtn, handle);
    });

    // 💡 [2026-09-02 버그 수정] 헤더가 justify-content:space-between이고 원래 자식이 제목/✕ 버튼
    //    2개뿐인 경우, 여기에 최소화 버튼을 끼워 넣어 3개가 되면 space-between이 가운데 아이템을
    //    양옆 여백이 같아지는 위치(제목과 ✕ 사이 중간쯤)로 밀어버려서 ✕와 멀리 떨어져 보였다.
    //    ✕ 버튼과 최소화 버튼을 작은 그룹으로 함께 묶어서, 헤더가 어떤 flex 배치를 쓰든 항상 ✕
    //    바로 옆에 붙어 있도록 한다.
    const group = document.createElement('span');
    group.style.cssText = 'display:inline-flex; align-items:center; gap:6px; flex-shrink:0;';
    // ✕ 를 오른쪽 끝으로 밀던 margin-left:auto 는 묶음이 이어받는다 — 안 그러면 묶음 안에서만 밀려 ✕ 가 제목 바로 옆에 붙는다(2026-12-17 신고)
    if (closeBtn.style.marginLeft === 'auto') { group.style.marginLeft = 'auto'; closeBtn.style.marginLeft = ''; minBtn.style.marginLeft = ''; }
    closeBtn.parentNode.insertBefore(group, closeBtn);
    group.appendChild(minBtn);
    group.appendChild(closeBtn);
    // 🪟 [2026-12-09 사용자 요청 "모달 위치 초기화 버튼을 여백 채워서 열리는 모달 헤더에"] 여백 맞춤(MODAL_FIT_WIDE) 창만 —
    //    누르면 **이 창의** 기억된 위치·크기를 지우고 지금 화면 여백에 다시 붙인다(⚙️ 설정의 전체 초기화와 같은 결과를 이 창만).
    const fitId = window._modalFitIdOf ? window._modalFitIdOf(modalId, handle) : '';
    if (fitId) {
        const rb = document.createElement('button');
        rb.type = 'button';
        rb.className = 'modal-fitreset-btn modal-icon-btn';
        rb.title = (window._currentLang === 'en') ? 'Reset position — snap back to the margin' : '위치 초기화 — 여백에 맞춰 다시 붙이기';
        rb.innerHTML = '<i class="ti ti-layout-sidebar-right"></i>';
        rb.setAttribute('style', closeBtn.getAttribute('style') || '');
        rb.addEventListener('mousedown', function(e) { e.stopPropagation(); });
        rb.addEventListener('touchstart', function(e) { e.stopPropagation(); }, { passive: true });
        rb.addEventListener('click', function(e) { e.stopPropagation(); window._modalPosResetOne(fitId); });
        group.insertBefore(rb, minBtn);
    }

    // 💡 [2026-09-02 신규] 열려있는 모달의 헤더를 더블클릭해도 ▼ 버튼을 누른 것처럼 바로 최소화되게.
    //    버튼(▼/✕/프롬프트 편집 등) 위에서의 더블클릭은 각 버튼 자신의 클릭 동작에 맡기고 건드리지 않음.
    handle.addEventListener('dblclick', function(e) {
        if (e.target.closest('button')) return;
        window._minimizeModal(modalId, handleId, closeBtn, handle);
    });
};

window._minimizeModal = function(modalId, handleId, closeBtn, handle) {
    // 📌 하단 고정 바로가기 칩이 따로 있는 창(MODAL_MIN_AS_CLOSE)은 ∨ 가 '닫기' — 칩이 두 개 생기지 않게(_taskbarLauncher)
    if ((window.MODAL_MIN_AS_CLOSE || []).indexOf(modalId) !== -1) { if (closeBtn) closeBtn.click(); return; }
    if (window._modalMinimized[modalId]) {
        // 💡 칩이 있는 상태에서 모달의 ▼를 다시 누르면 → _restoreModal이 재최소화 처리
        if (window._modalMinimized[modalId].isRestored) window._restoreModal(modalId);
        return;
    }
    const toggleEl = _modalToggleTarget(modalId, closeBtn);
    if (!toggleEl) return;
    const prevDisplay = toggleEl.style.display || getComputedStyle(toggleEl).display;

    // 💡 [2026-09-02 신규] "엑셀 시트탭과 같은 색상" 요청 — 상단 시트탭 바(renderSheetTabsBar,
    //    js/04c-core-app-mail-pipeline.js)가 쓰는 것과 똑같이 window._cpRoleHex()로 지금 적용 중인
    //    테마 색을 그대로 읽어와 칠한다. 아직 팔레트를 한 번도 안 건드렸으면 기본 청록 팔레트로 대체.
    //    [2026-09-02 수정] 기본 상태가 흰 배경이던 걸 "테마색(bg/border 롤)"로, hover는 그보다 한
    //    단계 더 진한 색(hoverBg/hoverBorder 롤)으로 바꿔서 hover했을 때 확실히 진해지는 게 보이게 함.
    const _cpHex = window._cpRoleHex || function(k) { return { bg: '#e0f5f7', border: '#cfe3e5', hoverBg: '#a3d9e0', hoverBorder: '#52a5af', darkText: '#00707d' }[k]; };
    const tabBg = _cpHex('bg');
    const tabBorder = _cpHex('border');
    const tabHoverBg = _cpHex('hoverBg');
    const tabHoverBorder = _cpHex('hoverBorder');
    const tabText = _cpHex('darkText');

    const bar = _modalTaskbarEl();
    const chip = document.createElement('div');
    chip.className = 'modal-taskbar-chip';
    chip.setAttribute('data-mt-id', modalId);   // 🖱️ 순서 저장용 이름표
    chip.style.cssText = 'pointer-events:all; display:flex; align-items:center; gap:6px; background:' + tabBg + '; border:1px solid ' + tabBorder + '; border-bottom:none; border-radius:8px 8px 0 0; box-shadow:0 -2px 10px rgba(0,0,0,.15); padding:6px 6px 6px 12px; font-size:12.5px; color:' + tabText + '; font-weight:bold; box-sizing:border-box;';
    chip.style.setProperty('--mtc-hover-bg', tabHoverBg);
    chip.style.setProperty('--mtc-hover-border', tabHoverBorder);
    chip.title = (window._currentLang === 'en') ? 'Double-click to restore · drag to move' : '더블클릭하면 원래대로 복원됩니다 · 끌어서 자리 옮기기';

    // 💡 [2026-09-02 신규] 상자 기본 폭을 상단 시트탭과 같은 값(MT_TAB_W)으로 — 제목이 잘려도
    //    title 속성(말풍선)으로 전체를 볼 수 있으니 자르는 걸 허용.
    const label = document.createElement('span');
    label.className = 'mtc-label';
    _mtcSetLabel(label, handle, modalId);
    label.style.cssText = 'flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;';

    // 💡 [2026-09-11 UX 수정] 칩 화살표가 현재 상태를 직관적으로 표시하도록 통일:
    //    ▼ = 지금 내려가 있음(최소화), ▲ = 지금 올라와 있음(열림).
    //    이전 코드는 "클릭하면 어디로 가는지(액션)"를 표시(▲=복원 클릭, ▼=최소화 클릭)했는데,
    //    사용자에게는 현재 상태를 보여주는 쪽이 더 직관적이었다.
    const _tbEn = window._currentLang === 'en';
    const restoreBtn = _modalIconBtn('<i class="ti ti-chevron-up"></i>', _tbEn ? 'Restore' : '복원');
    restoreBtn.className += ' mtc-restore-btn';
    restoreBtn.addEventListener('click', function(e) { e.stopPropagation(); window._restoreModal(modalId); });

    const isPinned = PINNED_TASKBAR_HANDLE_IDS.indexOf(handleId) !== -1;
    const xBtn = isPinned ? null : _modalIconBtn('<i class="ti ti-x"></i>', (window._currentLang === 'en') ? 'Close' : '닫기');
    if (xBtn) xBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        const info = window._modalMinimized[modalId];
        if (info && info.observer) info.observer.disconnect();
        delete window._modalMinimized[modalId];
        if (chip.parentNode) chip.parentNode.removeChild(chip);
        _relayoutTaskbarChips(bar);
        // 완전히 닫기 — 저장/정리 로직이 있는 모달도 안전하도록, 원래 보이던 상태로 되돌린 뒤
        // 실제 ✕ 버튼을 그대로 눌러서(onclick 로직 그대로 재사용) 닫는다.
        toggleEl.style.display = prevDisplay;
        if (closeBtn) closeBtn.click(); else toggleEl.style.display = 'none';
    });

    chip.appendChild(label);
    chip.appendChild(restoreBtn);
    if (xBtn) chip.appendChild(xBtn);
    // 💡 [2026-09-02 개선] 축소 모드에서 ▲ 버튼이 사라지므로, 칩 라벨 단일 클릭으로도 복원.
    //    ✕·▲ 버튼은 각자 stopPropagation()이 있어 중복 호출 없음.
    chip.addEventListener('click', function(e) { e.stopPropagation(); window._restoreModal(modalId); });
    bar.appendChild(chip);
    _relayoutTaskbarChips(bar);

    toggleEl.style.display = 'none';

    // 💡 [2026-09-02 신규] "최소화된 줄 모르고 메뉴 등에서 다시 열었을 때 중복으로 열리는" 문제 수정 —
    //    최소화 중엔 이 요소의 style을 우리가 아닌 다른 코드(그 모달의 원래 openXxxModal 함수)가
    //    다시 보이는 값으로 바꾸는 경우가 있다(같은 id의 DOM을 재사용해 display만 되돌리는 방식이라
    //    "새로" 열리진 않지만, 하단 박스가 안 없어지고 그대로 남아 "열려있는데 또 떠 있다"는 인상을 줌).
    //    style 속성 변화를 감시하다가 display가 'none'이 아닌 값으로 바뀌면, 우리가 직접 만든 restore가
    //    아니어도 최소화 상태를 정리해서(하단 박스 제거) 원래 위치로 "돌아온 것"처럼 자연스럽게 맞춘다.
    const observer = new MutationObserver(function() {
        if (toggleEl.style.display === 'none') return; // 아직 안 보임 — 우리가 최소화한 상태 그대로
        observer.disconnect();
        const info = window._modalMinimized[modalId];
        if (!info) return; // 이미 ▲복원/✕닫기로 우리 쪽에서 정리됨
        if (info.chip && info.chip.parentNode) info.chip.parentNode.removeChild(info.chip);
        delete window._modalMinimized[modalId];
        _relayoutTaskbarChips(bar);
        _bringModalStackToFront(toggleEl);
    });
    observer.observe(toggleEl, { attributes: true, attributeFilter: ['style'] });

    // 💡 [2026-09-12 i18n] handle을 같이 저장해서, 나중에 언어를 토글해도 이 칩의 라벨을 다시
    // 계산할 수 있게 함 — _refreshMinimizedChipLabels() 참고.
    window._modalMinimized[modalId] = { toggleEl: toggleEl, prevDisplay: prevDisplay, chip: chip, observer: observer, handle: handle };
};

// 💡 [2026-09-12 i18n 버그수정] 페이지 로드 시 자동 최소화되는 모달(AI 문답/AI 요약/AI 업무분석 등)은
// 앱이 기본 한글 상태일 때 이미 칩이 만들어져 라벨이 그 시점 언어로 고정돼 있었다 — 이후 사용자가
// 영문으로 토글해도 모달 자신의 제목(handle 안)은 갱신되는데, 이미 만들어진 타스크바 칩의
// mtc-label은 아무도 다시 안 읽어서 계속 한글로 남아있었다(전수 점검 2차에서 "AI 문답"/"AI 요약"
// 칩이 영문 모드에서도 한글로 보인다는 제보). toggleLang()이 다른 모든 제목 갱신을 끝낸 뒤 이 함수를
// 호출하면, 현재 최소화된 모든 칩의 라벨을 그 시점의(이미 갱신된) handle 텍스트로 다시 뽑아온다.
window._refreshMinimizedChipLabels = function() {
    // 🌐 [2026-11-25] ▼ 최소화 버튼 말풍선 — 모달 등록 때의 언어로 굳어 있었다(언어를 바꿔도 '최소화')
    document.querySelectorAll('.modal-min-btn').forEach(function (b) { b.title = (window._currentLang === 'en') ? 'Minimize' : '최소화'; });
    Object.keys(window._modalMinimized || {}).forEach(function(modalId) {
        const info = window._modalMinimized[modalId];
        if (!info || !info.chip || !info.handle) return;
        const label = info.chip.querySelector('.mtc-label');
        if (!label) return;
        _mtcSetLabel(label, info.handle, modalId);
    });
};

// 💡 [2026-09-02 개선] ▲ 클릭 시 모달을 열되 칩은 유지 — 잘못 열었을 때 ▼를 다시 누르면
//    칩을 그대로 두고 모달만 다시 접힌다. 칩은 ✕를 눌러야 사라진다(완전히 닫기).
window._restoreModal = function(modalId) {
    const info = window._modalMinimized[modalId];
    if (!info) return;
    const bar = _modalTaskbarEl();
    const restoreBtn = info.chip && info.chip.querySelector('.mtc-restore-btn');

    if (info.isRestored) {
        // ▼ 다시 클릭(또는 더블클릭) → 모달 재최소화, 칩 유지
        if (info.observer) info.observer.disconnect();
        info.toggleEl.style.display = 'none';
        info.isRestored = false;
        if (restoreBtn) { restoreBtn.innerHTML = '<i class="ti ti-chevron-up"></i>'; restoreBtn.title = (window._currentLang === 'en') ? 'Restore' : '복원'; }
        // 외부 코드가 모달을 다시 열면 칩 자동 제거
        info.observer = new MutationObserver(function() {
            if (info.toggleEl.style.display === 'none') return;
            info.observer.disconnect();
            if (!window._modalMinimized[modalId]) return;
            const chip = window._modalMinimized[modalId].chip;
            if (chip && chip.parentNode) chip.parentNode.removeChild(chip);
            delete window._modalMinimized[modalId];
            _relayoutTaskbarChips(bar);
            _bringModalStackToFront(info.toggleEl);
        });
        info.observer.observe(info.toggleEl, { attributes: true, attributeFilter: ['style'] });
        return;
    }

    // 최초 복원: 모달 열기, 칩 유지, 아이콘 ▲ → ▼
    if (info.observer) info.observer.disconnect();
    info.toggleEl.style.display = info.prevDisplay;
    _bringModalStackToFront(info.toggleEl);
    info.isRestored = true;
    // 🐛 [2026-09-07 버그수정] "페이지 로드 시 자동 최소화"(아래 DEFAULTS)로 열린 모달은 로그인/
    //    프로젝트 로드가 끝나기 전(300ms 시점)에 딱 한 번만 내용을 채운 채로 계속 최소화 상태였다 —
    //    이후 로그인하고 프로젝트를 열어도, 타스크바 칩을 눌러 복원하는 건 그냥 display만 되돌릴 뿐
    //    내용을 다시 채우지 않아서 옛날(로그인 전) 빈 상태 그대로 보였다(AI 문답의 "질문 대상"
    //    드롭다운이 대표적 — 상단 메뉴로 새로 열면 그 모달의 open 함수가 매번 다시 채워서 멀쩡했음).
    //    모달마다 내부 구조를 몰라도 되는 이 파일의 범용 철학을 유지하면서, 복원 시 다시 채워야 하는
    //    모달만 opt-in으로 등록해두면(window._modalRefreshOnRestore) 여기서 공통으로 호출해준다.
    const refreshFn = window._modalRefreshOnRestore && window._modalRefreshOnRestore[modalId];
    if (refreshFn) { try { refreshFn(); } catch (e) { console.warn('[modal-taskbar] 복원 시 새로고침 실패:', modalId, e); } }
    if (restoreBtn) { restoreBtn.innerHTML = '<i class="ti ti-chevron-down"></i>'; restoreBtn.title = (window._currentLang === 'en') ? 'Minimize' : '최소화'; }
    // 📌 [2026-11-17] 고정 4개 칩은 **자체 ✕로 닫혀도 사라지지 않는다** — 칩 자신의 ✕는 이미
    //    없앴지만(위 PINNED_TASKBAR_HANDLE_IDS), 복원(▲)해서 연 뒤 모달 **자신의** 진짜 ✕를
    //    눌러도 같은 보장을 지켜야 "항상 하단에 보이도록 유지"가 된다 — 지우는 대신 ▼를 다시
    //    누른 것처럼 **재최소화**한다(칩은 그대로, 내용만 접힘).
    const _isPinnedModal = PINNED_TASKBAR_HANDLE_IDS.indexOf(info.handle && info.handle.id) !== -1;
    // 모달이 자체 ✕로 닫히면 칩도 자동 제거(고정 4개는 예외 — 재최소화만)
    info.observer = new MutationObserver(function() {
        if (info.toggleEl.style.display !== 'none') return;
        info.observer.disconnect();
        if (!window._modalMinimized[modalId]) return;
        if (_isPinnedModal) {
            // 모달이 이미 스스로 'none'으로 닫혔으니, 재최소화 분기와 같은 뒷정리만 한다
            // (toggleEl.style.display는 건드리지 않음 — 이미 'none').
            info.isRestored = false;
            if (restoreBtn) { restoreBtn.innerHTML = '<i class="ti ti-chevron-up"></i>'; restoreBtn.title = (window._currentLang === 'en') ? 'Restore' : '복원'; }
            info.observer = new MutationObserver(function() {
                if (info.toggleEl.style.display === 'none') return;
                info.observer.disconnect();
                if (!window._modalMinimized[modalId]) return;
                const chip2 = window._modalMinimized[modalId].chip;
                if (chip2 && chip2.parentNode) chip2.parentNode.removeChild(chip2);
                delete window._modalMinimized[modalId];
                _relayoutTaskbarChips(bar);
                _bringModalStackToFront(info.toggleEl);
            });
            info.observer.observe(info.toggleEl, { attributes: true, attributeFilter: ['style'] });
            return;
        }
        const chip = window._modalMinimized[modalId].chip;
        if (chip && chip.parentNode) chip.parentNode.removeChild(chip);
        delete window._modalMinimized[modalId];
        _relayoutTaskbarChips(bar);
    });
    info.observer.observe(info.toggleEl, { attributes: true, attributeFilter: ['style'] });
};

// 모달별 드래그 등록
window._makeDraggable('mail-analyzer-modal', 'mail-drag-handle');
window._makeDraggable('task-inbox-modal',    'inbox-drag-handle');
window._makeDraggable('alarm-settings-modal','alarm-settings-drag-handle');
window._makeDraggable('alarm-modal',         'alarm-modal-drag-handle');
window._makeDraggable('notice-modal',        'notice-modal-header');
// 💡 [2026-08-31 버그 수정] 헤더에 cursor:grab 스타일만 있고 실제 이 등록이 빠져 있어서, 손 모양
//    커서는 보이는데 눌러서 끌어도 전혀 움직이지 않았다("손 표시는 있는데 이동이 안 됨").
window._makeDraggable('alarm-schedule-modal','alarm-schedule-drag');
window._makeDraggable('cal-day-popup-modal', 'cal-day-popup-drag');

// 💡 [2026-09-02 신규] 하단 taskbar에 기본 바로가기 4개 고정 배치
// AI 도구처럼 자주 쓰는 모달을 매번 상단 메뉴에서 찾지 않아도 하단 바에서 바로 열 수 있게.
// ── [2026-09-02 개정] 자주 쓰는 4개 모달 — 페이지 로드 시 최소화 상태로 자동 열기 ──
// 런처 칩(클릭해서 여는 고정 버튼) 대신, 실제 모달을 열고 즉시 최소화해
// B 영역(taskbar)에 실제 최소화 칩으로 표시. ^ 버튼으로 바로 펼칠 수 있음.
(function() {
    var DEFAULTS = [
        { open: function() { if (window.openGanttQaModal)         window.openGanttQaModal(); },          handleId: 'gantt-qa-drag' },
        { open: function() { if (window.openTaskInbox)             window.openTaskInbox(); },              handleId: 'inbox-drag-handle' }
        // ⚠️ [2026-12-14] 'AI 요약'(openAiProjectSummaryModal) 항목을 뺐다 — 프로젝트 리뷰가 페이지가 된 뒤로(js/62 wrapOpen) 이 줄은 창을 접는 게 아니라
        //    **켤 때마다 화면을 프로젝트 리뷰로 바꿨다**(마지막 탭·업무 플래너 첫 화면이 덮였다). 하단의 '프로젝트 리뷰' 칩은 js/62 런처가 따로 단다.
    ];

    function _openAndMinimize(entry) {
        try {
            entry.open();
            var handle = document.getElementById(entry.handleId);
            if (!handle) return;
            var minBtn = handle.querySelector('.modal-min-btn');
            if (minBtn) minBtn.click();
        } catch (e) {}
    }

    // DOMContentLoaded 후 300ms — 모든 스크립트 초기화가 끝난 뒤 실행
    document.addEventListener('DOMContentLoaded', function() {
        setTimeout(function() {
            DEFAULTS.forEach(_openAndMinimize);
            // 🧩 [2026-12-07] AI 업무 분석 창을 더는 열었다 접지 않으므로, 그 창이 열릴 때 덤으로 만들던 기본 프롬프트 틀을 여기서
            try { if (window._ensureDefaultPromptTemplate) window._ensureDefaultPromptTemplate(); } catch (e) { /* 메일 분석 창을 열 때 다시 만든다 */ }
            _syncTaskbarBounds(_modalTaskbarEl());
            // 💡 window.switchTab 후킹: 탭 전환 후 Summary·TabWrap 높이 변수 재계산
            //    - Summary: display:none → active 될 때 --summary-scroll-top 실측 갱신
            //    - 나머지 탭: --tab-wrap-top 은 #app-main 기준이라 탭과 무관하지만,
            //      has-multi-sheet-bar 클래스 변화 없이도 탭 이동 시 최신값 유지.
            var _origSwitchTab = window.switchTab;
            window.switchTab = function(tabName) {
                if (_origSwitchTab) _origSwitchTab.apply(this, arguments);
                setTimeout(_syncSummaryScrollHeight, 50);
            };
        }, 300);

        // 💡 프로젝트 로딩 시 body.has-multi-sheet-bar 클래스가 추가/제거될 때
        //    #summary-table-scroll 높이를 실측으로 재계산한다.
        //    (멀티시트 바 높이가 달라지면 el.getBoundingClientRect().top 이 자동 반영됨)
        new MutationObserver(function() {
            var bar = _modalTaskbarEl();
            var reserve = bar.children.length > 0 ? (bar.offsetHeight + 15) : 0;
            _syncSummaryScrollHeight();
        }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    });
})();

// ── 📌 하단 고정 바로가기(런처) 칩 ──────────────────────────────────────────
// 💡 [2026-11-30 사용자 요청 "일일 업무보고 모달 탭을 하단에 고정"] 위 고정 4개는 "열고 바로 최소화" 로 만든다 — 그런데
//    일일 업무보고 창(js/59)은 그릴 때마다 창 안쪽을 통째로 새로 만들어서, 최소화가 붙잡은 요소가 금방 낡는다
//    (부팅 때 열면 비동기 읽기가 끝난 뒤 다시 그려져 창이 저절로 떠 버린다). 그래서 이런 창은 **누르면 여닫는 고정 칩**으로 둔다.
//    `o` = { id, label, ti(Tabler 아이콘), isOpen(), toggle() } — 칩은 다른 고정 칩과 같은 모양·같은 줄, ✕ 없음(늘 있다).
//    창 쪽은 `MODAL_MIN_AS_CLOSE` 에 상자 id 를 적어 ∨(최소화)가 '닫기' 가 되게 한다(칩이 두 개 생기지 않게).
window.MODAL_MIN_AS_CLOSE = window.MODAL_MIN_AS_CLOSE || ['daily-box'];   // 고정 칩이 있는 창만(2026-11-30 열람·명단·알림·엑셀 칩은 고정 해제)
window._taskbarLauncher = function (o) {
    if (!o || !o.id) return null;
    const bar = _modalTaskbarEl();
    let chip = document.getElementById('mtl-' + o.id);
    const _cpHex = window._cpRoleHex || function (k) { return { bg: '#e0f5f7', border: '#cfe3e5', hoverBg: '#a3d9e0', hoverBorder: '#52a5af', darkText: '#00707d' }[k]; };
    const en = window._currentLang === 'en';
    if (!chip) {
        chip = document.createElement('div');
        chip.id = 'mtl-' + o.id;
        chip.className = 'modal-taskbar-chip modal-taskbar-launcher';
        chip.setAttribute('data-mt-id', 'mtl-' + o.id);   // 🖱️ 순서 저장용 이름표
        chip.style.cssText = 'pointer-events:all; display:flex; align-items:center; gap:6px; background:' + _cpHex('bg') + '; border:1px solid ' + _cpHex('border') + '; border-bottom:none; border-radius:8px 8px 0 0; box-shadow:0 -2px 10px rgba(0,0,0,.15); padding:6px 6px 6px 12px; font-size:12.5px; color:' + _cpHex('darkText') + '; font-weight:bold; box-sizing:border-box; cursor:pointer;';
        chip.style.setProperty('--mtc-hover-bg', _cpHex('hoverBg'));
        chip.style.setProperty('--mtc-hover-border', _cpHex('hoverBorder'));
        const label = document.createElement('span');
        label.className = 'mtc-label';
        label.style.cssText = 'flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;';
        label.textContent = o.label || o.id;
        if (o.ti) { const ic = document.createElement('i'); ic.className = 'ti ti-' + o.ti + ' mtc-ico'; ic.setAttribute('aria-hidden', 'true'); label.insertBefore(ic, label.firstChild); }
        const btn = _modalIconBtn('<i class="ti ti-chevron-up"></i>', en ? 'Open' : '열기');
        btn.className += ' mtc-restore-btn';
        const run = function (e) { e.stopPropagation(); try { o.toggle(); } catch (err) { console.warn('[modal-taskbar] 바로가기 실패:', o.id, err); } setTimeout(chip._mtlRefresh, 350); setTimeout(chip._mtlRefresh, 1200); };
        btn.addEventListener('click', run);
        chip.addEventListener('click', run);
        chip.appendChild(label);
        chip.appendChild(btn);
        chip._mtlRefresh = function () {
            let open = false;
            try { open = !!o.isOpen(); } catch (e) { open = false; }
            btn.innerHTML = open ? '<i class="ti ti-chevron-down"></i>' : '<i class="ti ti-chevron-up"></i>';   // ▼ = 지금 열려 있음(누르면 닫힘), ▲ = 닫혀 있음(누르면 열림) — 다른 칩과 같은 뜻
            btn.title = open ? (en ? 'Close' : '닫기') : (en ? 'Open' : '열기');
            chip.title = (o.label || '') + ' — ' + (open ? (en ? 'click to close' : '누르면 닫힙니다') : (en ? 'click to open' : '누르면 엽니다')) + (en ? ' · drag to move' : ' · 끌어서 자리 옮기기');
        };
        bar.appendChild(chip);
        // 📍 [2026-12-07] o.afterHandle — 그 헤더(handle id)의 최소화 칩 바로 뒤에 처음 자리를 잡는다(사람이 옮긴 순서가 있으면 그 안에 끼운다)
        //    o.afterId — 다른 고정 칩(`mtl-…`) 바로 뒤
        if (o.afterHandle || o.afterId) {
            let aid = o.afterId || '';
            if (!aid) Object.keys(window._modalMinimized || {}).forEach(function (k) { const inf = window._modalMinimized[k]; if (inf && inf.handle && inf.handle.id === o.afterHandle) aid = k; });
            if (aid) {
                let saved = null;
                try { saved = JSON.parse(localStorage.getItem(MT_ORDER_KEY) || 'null'); } catch (e) { saved = null; }
                if (saved && saved.length) {
                    if (saved.indexOf('mtl-' + o.id) === -1) {
                        const p = saved.indexOf(aid);
                        saved.splice(p === -1 ? 0 : p + 1, 0, 'mtl-' + o.id);
                        try { localStorage.setItem(MT_ORDER_KEY, JSON.stringify(saved)); } catch (e) { /* 이번 화면만 */ }
                    }
                } else {
                    const ac = bar.querySelector('[data-mt-id="' + aid + '"]');
                    if (ac) bar.insertBefore(chip, ac.nextSibling);
                }
            }
        }
        _relayoutTaskbarChips(bar);
        try { _syncTaskbarBounds(bar); } catch (e) { /* 자리 맞춤 실패가 칩을 막지 않게 */ }
    }
    chip._mtlRefresh();
    return chip;
};

// ── 공통: 새로 열리는 모달을 무조건 최상단으로 ──────────────────────────────
// 💡 [2026-09-06 신규] 사용자 제보 — "새 모달을 열었는데 안 열린 것처럼 보인다"는 증상이 반복됨
//    (직전에 고친 _openReassignInbox 버그도 처음엔 이게 원인인가 의심했었음). 실제 원인은 앱 전체
//    모달이 30개+ 있는데, 여는 함수마다 매번 bringModalToFront()를 직접 호출해줘야 맨 앞으로
//    올라오는 구조라 — 실제로 이 호출을 빠뜨린 open 함수가 있으면, 새 모달이 먼저 열려있던 다른
//    모달 "뒤에" 깔린 채로 화면에 뜨는 사고가 난다(모달 자체는 열렸지만 안 보이니 "안 열렸다"로 오인).
//    이 파일이 이미 "모달마다 내부 구조를 몰라도 되는" 범용 처리 철학(위 최소화 기능 참고)이라
//    같은 접근으로 해결: 각 open 함수를 일일이 찾아 고치는 대신, "모달처럼 생긴 요소가 화면에
//    보이기 시작하는 순간"을 전역에서 자동으로 감지해서 최상단으로 올린다 — 이후 새로 추가되는
//    모달도 별도 등록 없이 자동으로 이 규칙을 따른다.
(function() {
    // 모달 오버레이 판별: body의 직계 자식 + position:fixed + 뷰포트를 거의 다 덮는 크기
    // (토스트·배너처럼 작은 고정요소는 제외하기 위한 크기 조건)
    // 🔝 [2026-11-30] 드래그 등록된 상자(_makeDraggable)를 품은 고정 요소도 모달 — 화면을 덮지 않는 작은 창(일일보고 창들처럼
    //    여백에 붙는 창, 떠 있는 창)은 크기 조건에 걸리지 않아 열려도 뒤에 깔렸다.
    function _hasDragBox(el) {
        var ids = window._modalDragIds;
        if (!ids || !ids.size) return false;
        var hit = false;
        ids.forEach(function (id) {
            if (hit) return;
            var bx = document.getElementById(id);
            if (bx && (bx === el || el.contains(bx))) hit = true;
        });
        return hit;
    }
    function _looksLikeModalRoot(el) {
        if (!el || el.nodeType !== 1 || el.parentElement !== document.body) return false;
        var cs = getComputedStyle(el);
        if (cs.position !== 'fixed') return false;
        var r = el.getBoundingClientRect();
        if (r.width >= window.innerWidth * 0.9 && r.height >= window.innerHeight * 0.9) return true;
        return _hasDragBox(el);
    }
    // 🔝 [2026-12-22] HTML 에 적힌 창(.modal-overlay)은 body 가 아니라 #app-main 안에 있어 못 봤다 — 플래너 창(캘린더 등)이 열려 있으면
    //    동기화 도움말·제품구분자 추가 창이 처음부터 그 뒤에 열렸다. 상자를 품은 것만(빈 배경 막은 올리면 제 상자를 덮는다).
    function _isOverlayRoot(el) { return !!(el.classList && el.classList.contains('modal-overlay') && el.id && el.firstElementChild); }
    // 모달의 바깥 고정 요소 — body 직계면 그 자신, 드래그 등록된 상자면 겹친 고정 오버레이의 맨 바깥(_modalStackingRoot)
    function _modalRootOf(el) {
        if (!el || el.nodeType !== 1) return null;
        if (el.parentElement === document.body) return _looksLikeModalRoot(el) ? el : null;
        if (_isOverlayRoot(el)) return el;
        if (el.id && window._modalDragIds && window._modalDragIds.has(el.id)) return _modalStackingRoot(el);
        return null;
    }
    function _raise(root) {
        if (String(root.style.zIndex) === String(window._topModalZ)) return;   // 이미 맨 앞 — 숫자를 쓸데없이 키우지 않는다
        if (root.id && window.bringModalToFront) window.bringModalToFront(root.id);
        else { window._topModalZ = (window._topModalZ || 9999) + 1; root.style.zIndex = String(window._topModalZ); }
    }
    function _isVisible(el) {
        var d = el.style.display || getComputedStyle(el).display;
        return !!d && d !== 'none';
    }
    var _wasVisible = new WeakSet(); // 안 보임 → 보임으로 "전환되는 순간"에만 올리기 위한 기억
    function _handle(el) {
        var root = _modalRootOf(el);
        if (!root) return;
        var vis = _isVisible(root) && (root === el || _isVisible(el));
        if (vis && !_wasVisible.has(root)) {
            _wasVisible.add(root);
            _raise(root);
        } else if (!vis) {
            _wasVisible.delete(root);
        }
    }
    // 🔝 [2026-11-30 사용자 요청] 모달 어디를 눌러도 맨 앞으로 — 모달마다 _bindClickToFront 를 달던 방식은 빠진 창이 많았다.
    //    문서 한 곳(capture)에서 누른 곳의 모달을 찾는다. 모달이 아닌 곳(간트·드롭다운·토스트)은 건드리지 않는다.
    document.addEventListener('mousedown', function (e) {
        window._modalCoveredAtDown = { at: Date.now(), ids: Array.from(window._modalDragIds || []).filter(function (id) { return window._modalCovered(id); }) };
        var n = e.target, root = null;
        while (n && n.nodeType === 1 && n !== document.body) {
            if (n.id && window._modalDragIds && window._modalDragIds.has(n.id)) { root = _modalStackingRoot(n); break; }
            if (_isOverlayRoot(n)) { root = n; break; }
            if (n.parentElement === document.body) { if (_looksLikeModalRoot(n)) root = n; break; }
            n = n.parentElement;
        }
        if (root && _isVisible(root)) _raise(root);
    }, true);
    new MutationObserver(function(mutations) {
        mutations.forEach(function(m) {
            if (m.type === 'attributes') {
                _handle(m.target);
            } else if (m.type === 'childList') {
                m.addedNodes.forEach(function(n) { _handle(n); });
            }
        });
    // 💡 [버그 수정] attributes 관찰은 subtree:false면 "document.body 자신"의 속성 변화만 잡고
    //    자식 요소(실제 모달들)의 style 변화는 전혀 못 본다(MutationObserver 명세상 subtree는
    //    "자손의 속성/자식목록까지 볼지"를 결정함) — 그래서 이미 DOM에 있던 모달을 display만
    //    토글해서 열 때(대부분의 실제 모달 패턴)는 이 관찰자가 전혀 반응하지 않는 사각지대가
    //    있었다(테스트로 재현 확인: 새로 append되는 경우만 잡히고 기존 요소 토글은 안 잡힘).
    //    subtree:true로 전체 문서의 속성 변화를 보되, _looksLikeModalRoot의 첫 검사(부모가
    //    document.body인지)가 몸통 비교 한 번으로 즉시 걸러내므로 나머지 무관한 변화(간트 셀
    //    스타일 등)에 대한 추가 비용은 사실상 없다.
    }).observe(document.body, { attributes: true, attributeFilter: ['style', 'class'], childList: true, subtree: true });
})();

// ══════════════════════════════════════════════════════════════════════
// 🎨 [2026-11-30 사용자 요청 "물어보지 말고 아이콘 전부 변경"] 화면 **전체** 글자의 이모지 → Tabler 선 아이콘.
//    지금까지는 자리마다(헤더·버튼·칸·드롭다운…) 맨 앞 이모지만 바꿨다. 이제 남은 곳 전부 — 글 가운데 이모지도 —
//    같은 표(MODAL_HDR_ICONS)로 바꾼다. 몸통(body)을 한 번 훑고, 이후엔 **새로 붙은 곳·글자가 바뀐 곳만** 한 프레임에 한 번.
//    ⚠️ 빼는 곳(ICON_SKIP_SELECTOR, 데이터): 입력칸·선택상자(option 은 HTML 을 못 담는다)·편집 중인 칸·코드 블록(복사용 글)·
//       상단바와 그 메뉴(전용 칠하기가 따로 있고, js/04f 가 메뉴 글자의 🟢/🔄 를 읽는다)·`data-no-ico` 를 단 곳.
//    ⚠️ 표에 없는 이모지는 그대로 둔다. 상태를 색으로 말하던 점·네모(🟢🔴🔵🟡🟠🟣⚪⬜🟩🟨)는 같은 색의 채운 아이콘으로.
// ══════════════════════════════════════════════════════════════════════
Object.assign(window.MODAL_HDR_ICONS, {
    '⏳': 'hourglass', '🆕': 'circle-plus', '↔': 'arrows-horizontal', '↕': 'arrows-vertical', '⭐': 'star', '🌟': 'star',
    '🎯': 'target', 'ℹ': 'info-circle', '📍': 'map-pin', '🔧': 'tool', '📏': 'ruler', '🔢': 'numbers', '🛑': 'hand-stop',
    '🔤': 'letter-case', '⏱': 'stopwatch', '⬇': 'arrow-down', '🎙': 'microphone', '🎤': 'microphone', '🛡': 'shield',
    '🧑': 'user', '👨': 'user', '👩': 'user', '👧': 'user', '🖱': 'mouse', '⛔': 'ban', '🎉': 'confetti', '🦓': 'layout-rows',
    '🔊': 'volume', '🙈': 'eye-off', '🪞': 'copy', '🩹': 'bandage', '⌨': 'keyboard', '💼': 'briefcase', '🗺': 'map',
    '🧠': 'brain', '☀': 'sun', '📉': 'trending-down', '↪': 'arrow-forward-up', '☑': 'square-check', '⏰': 'alarm',
    '💊': 'pill', '➖': 'minus', '📖': 'book-2', '⏸': 'player-pause', '🧮': 'calculator', '🙋': 'user-question',
    '📡': 'antenna', '🚪': 'door-exit', '🗜': 'arrows-minimize', '🆔': 'id', '📰': 'news', '🗣': 'speakerphone',
    '🪶': 'feather', '📛': 'id-badge', '🏁': 'flag', '🤔': 'help', '🔘': 'circle-dot', '🧲': 'magnet', '🐞': 'bug',
    '⭕': 'circle', '👷': 'user-cog', '🔳': 'square', '✔': 'check', '❓': 'help', '🚧': 'barrier-block', '🎓': 'school',
    '🫳': 'hand-grab', '🕐': 'clock', '🕰': 'clock', '🔕': 'bell-off', '👔': 'shirt', '💵': 'cash', '💸': 'cash',
    '🚚': 'truck', '⏪': 'player-track-prev', '⏩': 'player-track-next', '🔃': 'refresh', '🌳': 'tree', '🏗': 'crane',
    '👀': 'eye', '💻': 'device-laptop', '🅿': 'parking', '🔝': 'arrow-bar-to-up', '🖤': 'heart', '💓': 'heart',
    '🔺': 'triangle', '🔻': 'triangle-inverted', '🧷': 'paperclip', '🌏': 'world', '🪦': 'trash-x', '🛟': 'lifebuoy',
    '🔹': 'diamond', '◻': 'square', '📮': 'mailbox', '🪗': 'music', '🪢': 'link', '📕': 'book', '📙': 'book',
    '🎬': 'movie', '🌙': 'moon', '🛌': 'bed', '✨': 'sparkles', '📺': 'device-tv', '🪂': 'parachute',
    '🔣': 'math-symbols', '🤝': 'heart-handshake', '🅰': 'letter-a', '🅱': 'letter-b',
    // [2026-12-04 "표에 없는 이모지 추가"] 아이콘 전환 뒤 새 기능에 들어와 이모지로 남던 13종(부품배치 3D·이슈 카드·문서·발의서·리뷰·진단)
    '🩺': 'stethoscope', '🧵': 'needle-thread', '🧊': 'cube', '👁': 'eye', '🐢': 'snail', '👻': 'ghost', '📸': 'camera',
    '🖌': 'brush', '🌱': 'plant', '🖊': 'ballpen', '✋': 'hand-stop', '🚦': 'traffic-lights', '💲': 'currency-dollar',
    // 색이 곧 뜻인 점·네모 — 같은 색 아이콘(글꼴에 채운 아이콘이 없어 circle-dot·square-rounded)(아래 ICON_TINT)
    '🟢': 'circle-dot', '🔴': 'circle-dot', '🔵': 'circle-dot', '🟡': 'circle-dot', '🟠': 'circle-dot',
    '🟣': 'circle-dot', '⚪': 'circle', '⬜': 'square', '🟩': 'square-rounded', '🟨': 'square-rounded',
});
window.ICON_TINT = { '🟢': '#2f9e44', '🔴': '#e03131', '🔵': '#1971c2', '🟡': '#f59f00', '🟠': '#f76707', '🟣': '#7048e8',
    '⚪': '#adb5bd', '🟩': '#2f9e44', '🟨': '#f59f00' };
window.TOGGLE_ICONS = { '🟢': 'toggle-right', '🔴': 'toggle-left', '⚪': 'toggle-left' };
window.TOGGLE_WORDS = /\b(ON|OFF|On|Off)\b|켜짐|꺼짐|켜져|꺼져|사용 ?중|사용 ?안 ?함/;
window.ICON_SKIP_SELECTOR = 'input, textarea, select, option, script, style, pre, code, svg, canvas, '
    + '[contenteditable="true"], [data-no-ico], #app-topbar, .topbar-popup';
window._icoAllRe = /(\p{Extended_Pictographic})[️‍\p{Extended_Pictographic}]*/gu;
window._icoPaintAll = function(root) {
    if (!root) return;
    if (root.nodeType === 3) root = root.parentElement;
    if (!root || root.nodeType !== 1) return;
    if (root.closest && root.closest(window.ICON_SKIP_SELECTOR)) return;
    const map = window.MODAL_HDR_ICONS, tint = window.ICON_TINT, skip = window.ICON_SKIP_SELECTOR;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function(n) {
        const p = n.parentElement;
        if (!p || !/\p{Extended_Pictographic}/u.test(n.nodeValue)) return 3;
        return p.closest(skip) ? 3 : 1;
    } });
    const nodes = [];
    let n;
    while ((n = w.nextNode())) nodes.push(n);
    nodes.forEach(function(tn) {
        const s = tn.nodeValue;
        const re = window._icoAllRe; re.lastIndex = 0;
        let m, last = 0, frag = null;
        // 🔣 [2026-11-30 "표 위 칩 아이콘 통일"] 버튼 맨 앞 이모지는 버튼 칠하기(_modalBtnPaint)와 **같은 모양**(.mbtn-ico — 앞 0·뒤 4px,
        //    아이콘만이면 .mbtn-ico-only). 둘 중 먼저 도는 쪽이 정하던 탓에 같은 칩이 화면마다 .eico(앞 1·뒤 3px)·.mbtn-ico 로 갈렸다
        //    (Review 기간설정·회의 브리핑 = eico / 일일보고 기간설정·크게 = mbtn-ico, 아이콘만인 🔍 는 eico 여백으로 1px 치우쳤다).
        const btn = tn.parentElement && tn.parentElement.closest('button');
        let lead = false;
        if (btn) {
            const fw = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT, { acceptNode: function(x) { return x.nodeValue.trim() ? 1 : 3; } });
            lead = fw.nextNode() === tn;
        }
        while ((m = re.exec(s))) {
            let ti = map[m[1]];
            if (!ti) continue;
            const isLead = lead && !frag && !s.slice(0, m.index).trim();
            // 🔀 토글 스위치 — 색 점 뒤에 켜짐/꺼짐 글이 오면 점 대신 스위치(켜짐 초록 toggle-right · 꺼짐 빨강 toggle-left). 낱말은 TOGGLE_WORDS(데이터)
            const sw = window.TOGGLE_ICONS && window.TOGGLE_ICONS[m[1]];
            if (sw && window.TOGGLE_WORDS.test(s.slice(m.index + m[0].length, m.index + m[0].length + 40))) ti = sw;
            if (!frag) frag = document.createDocumentFragment();
            if (m.index > last && !isLead) frag.appendChild(document.createTextNode(s.slice(last, m.index)));
            const ic = document.createElement('i');
            ic.className = 'ti ti-' + ti + (isLead ? ' mbtn-ico' + (s.slice(m.index + m[0].length).trim() || tn.nextSibling ? '' : ' mbtn-ico-only') : ' eico');
            if (tint[m[1]]) ic.style.color = tint[m[1]];
            ic.setAttribute('aria-hidden', 'true');
            frag.appendChild(ic);
            last = m.index + m[0].length;
            // 아이콘 바로 뒤 한 칸 띄움은 지운다 — 아이콘 여백(CSS)이 대신한다
            if (s.charAt(last) === ' ') last++;
        }
        if (!frag) return;
        if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
        tn.parentNode.replaceChild(frag, tn);
    });
};
(function() {
    const queue = new Set();
    let pending = false, obs = null;
    const flush = function() {
        pending = false;
        const roots = Array.from(queue); queue.clear();
        roots.forEach(function(r) { if (r.isConnected) { try { window._icoPaintAll(r); } catch (e) {} } });
        if (obs) obs.takeRecords();   // 방금 내가 바꾼 기록은 버린다
    };
    const start = function() {
        try { window._icoPaintAll(document.body); } catch (e) {}
        if (!window.MutationObserver) return;
        obs = new MutationObserver(function(recs) {
            recs.forEach(function(r) {
                if (r.type === 'childList') r.addedNodes.forEach(function(nd) { if (nd.nodeType === 1 || nd.nodeType === 3) queue.add(nd.nodeType === 3 ? nd.parentElement : nd); });
                else if (r.target.parentElement) queue.add(r.target.parentElement);
            });
            queue.delete(null);
            if (!queue.size || pending) return;
            pending = true;
            requestAnimationFrame(flush);
        });
        obs.observe(document.body, { childList: true, characterData: true, subtree: true });
    };
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();

// ══════════════════════════════════════════════════════════════════════
// 💬 [2026-11-30 사용자 요청 "말풍선 아이콘도 Tabler"] 브라우저 기본 말풍선(title)은 글자만 그릴 수 있어 아이콘을 못 넣는다 →
//    마우스를 올린 동안만 title 을 잠깐 떼어(data-tip-t) **앱이 그리는 말풍선**(#app-tip)으로 보여 주고, 떠나면 title 을 그대로 돌려놓는다.
//    안의 이모지는 같은 표(MODAL_HDR_ICONS)로 아이콘이 된다. 지연 시간·폭은 TIP_POLICY(데이터).
//    ⚠️ title 값을 바꾸는 코드가 올려 둔 사이에 새 값을 쓰면 그 값을 존중한다(돌려놓을 때 덮지 않는다).
//    ⚠️ 끄기: localStorage 'gantt_app_tip_off' = '1' → 예전처럼 브라우저 말풍선.
// ══════════════════════════════════════════════════════════════════════
window.TIP_POLICY = { delayMs: 450, maxW: 380, gap: 14 };
(function() {
    try { if (localStorage.getItem('gantt_app_tip_off') === '1') return; } catch (e) {}
    let cur = null, timer = null, tip = null, lastX = 0, lastY = 0;
    const esc = function(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    const toHtml = function(text) {
        const map = window.MODAL_HDR_ICONS || {}, tint = window.ICON_TINT || {};
        const re = /(\p{Extended_Pictographic})[️‍\p{Extended_Pictographic}]*/gu;
        let out = '', last = 0, m;
        while ((m = re.exec(text))) {
            const ti = map[m[1]];
            if (!ti) continue;
            out += esc(text.slice(last, m.index))
                + '<i class="ti ti-' + ti + ' eico" aria-hidden="true"' + (tint[m[1]] ? ' style="color:' + tint[m[1]] + '"' : '') + '></i>';
            last = m.index + m[0].length;
            if (text.charAt(last) === ' ') last++;
        }
        return (out + esc(text.slice(last))).replace(/\n/g, '<br>');
    };
    const ensureTip = function() {
        if (tip && tip.isConnected) return tip;
        tip = document.createElement('div');
        tip.id = 'app-tip';
        tip.setAttribute('role', 'tooltip');
        document.body.appendChild(tip);
        return tip;
    };
    const place = function() {
        if (!tip) return;
        const P = window.TIP_POLICY, r = tip.getBoundingClientRect();
        let x = lastX + P.gap, y = lastY + P.gap + 4;
        if (x + r.width > window.innerWidth - 6) x = Math.max(6, window.innerWidth - 6 - r.width);
        if (y + r.height > window.innerHeight - 6) y = Math.max(6, lastY - P.gap - r.height);
        tip.style.left = x + 'px'; tip.style.top = y + 'px';
    };
    const hide = function() {
        clearTimeout(timer); timer = null;
        if (tip) tip.style.display = 'none';
        if (cur) {
            // 올려 둔 사이에 코드가 새 title 을 썼으면 그 값을 둔다
            if (!cur.hasAttribute('title') && cur.dataset.tipT != null) cur.setAttribute('title', cur.dataset.tipT);
            delete cur.dataset.tipT;
            cur = null;
        }
    };
    const show = function() {
        timer = null;
        if (!cur || !cur.isConnected) return;
        const text = cur.dataset.tipT;
        if (!text) return;
        const t = ensureTip();
        t.style.maxWidth = window.TIP_POLICY.maxW + 'px';
        t.innerHTML = toHtml(text);
        t.style.display = 'block';
        place();
    };
    document.addEventListener('mouseover', function(e) {
        const el = e.target && e.target.closest ? e.target.closest('[title]') : null;
        if (el === cur) return;
        hide();
        if (!el) return;
        const t = el.getAttribute('title');
        if (!t || !t.trim()) return;
        cur = el;
        el.dataset.tipT = t;
        el.removeAttribute('title');   // 브라우저 말풍선이 같이 뜨지 않게
        lastX = e.clientX; lastY = e.clientY;
        timer = setTimeout(show, window.TIP_POLICY.delayMs);
    }, true);
    document.addEventListener('mousemove', function(e) {
        lastX = e.clientX; lastY = e.clientY;
        if (tip && tip.style.display === 'block') place();
    }, true);
    document.addEventListener('mouseout', function(e) {
        if (!cur) return;
        const to = e.relatedTarget;
        if (to && cur.contains(to)) return;
        hide();
    }, true);
    ['mousedown', 'wheel', 'keydown', 'blur'].forEach(function(ev) {
        (ev === 'blur' ? window : document).addEventListener(ev, hide, true);
    });
})();

// ══════════════════════════════════════════════════════════════════════
// 🔽 [2026-11-30 사용자 요청 "선택상자 아이콘도 Tabler"] 브라우저 선택상자(<select>)는 칸과 목록에 글자만 그려 아이콘을 못 넣는다 →
//    **선택상자는 그대로 두고**(값·onchange·키보드·코드의 .value 읽기/쓰기 전부 그대로) 겉면과 마우스로 여는 목록만 앱이 그린다.
//    ① 겉면: 선택상자 바로 뒤에 같은 자리·같은 글꼴로 "아이콘 + 고른 글" 을 겹쳐 두고 선택상자 글자는 투명하게(0.4초마다 자리 맞춤).
//    ② 목록: 마우스로 누르면 브라우저 목록 대신 앱 목록(.row-action-popup 모양)을 열고, 고르면 select.value 를 바꾸고 change 를 쏜다.
//    대상은 **보기 중 하나라도 표의 이모지로 시작하는 선택상자뿐**(실측 5개 — 나머지는 손대지 않는다). option 글자 자체는 안 바꾼다.
// ══════════════════════════════════════════════════════════════════════
(function() {
    const esc = function(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    const lead = function(text) {
        const m = String(text || '').match(window._modalHdrEmojiRe);
        const ti = m && window.MODAL_HDR_ICONS[m[1]];
        return ti ? { ti: ti, tint: (window.ICON_TINT || {})[m[1]] || '', rest: String(text).slice(m[0].length) } : null;
    };
    const iconHtml = function(l) {
        return '<i class="ti ti-' + l.ti + ' eico" aria-hidden="true"' + (l.tint ? ' style="color:' + l.tint + '"' : '') + '></i>';
    };
    const labelHtml = function(text) { const l = lead(text); return l ? iconHtml(l) + esc(l.rest) : esc(text); };
    const wants = function(sel) {
        return Array.prototype.some.call(sel.options, function(o) { return !!lead(o.text); });
    };
    const enhanced = [];
    const placeFace = function(sel) {
        const face = sel._selFace; if (!face) return;
        if (!sel.offsetParent) { face.style.display = 'none'; return; }
        face.style.display = 'flex';
        const L = sel.offsetLeft + 'px', T = sel.offsetTop + 'px', W = sel.offsetWidth + 'px', H = sel.offsetHeight + 'px';
        if (face.style.left !== L) face.style.left = L;
        if (face.style.top !== T) face.style.top = T;
        if (face.style.width !== W) face.style.width = W;
        if (face.style.height !== H) face.style.height = H;
    };
    const paintFace = function(sel) {
        const face = sel._selFace; if (!face) return;
        placeFace(sel);
        const o = sel.options[sel.selectedIndex];
        const txt = o ? o.text : '';
        if (face._last === txt) return;
        face._last = txt;
        face.innerHTML = labelHtml(txt);
    };
    let pop = null, popFor = null;
    const closePop = function() { if (pop) pop.style.display = 'none'; popFor = null; };
    const openPop = function(sel) {
        if (!pop) {
            pop = document.createElement('div');
            pop.className = 'row-action-popup sel-ico-pop';
            pop.setAttribute('data-no-ico', '');   // 이 목록은 내가 아이콘으로 그린다 — 전체 칠하기가 다시 손대지 않게
            document.body.appendChild(pop);
            pop.addEventListener('mousedown', function(e) { if (!e.target.closest('.sel-ico-find')) e.preventDefault(); });
            // 🔍 [2026-12-10 사용자 요청 "프로젝트가 많으니 대상 선택에 검색 기능"] 보기가 많은 목록엔 맨 위 찾기 칸 —
            //    앱 공용 검색 규칙(_searchTokens·_searchMatchAll: 쉼표=여러 낱말, AND/OR 설정 그대로). 보기의 data-search 도 같이 찾는다.
            pop.addEventListener('input', function(e) { if (e.target.closest('.sel-ico-find')) filterPop(e.target.value); });
            pop.addEventListener('keydown', function(e) {
                if (!e.target.closest('.sel-ico-find')) return;
                const vis = Array.prototype.filter.call(pop.querySelectorAll('[data-idx]'), function(x) { return x.style.display !== 'none' && !x.classList.contains('off'); });
                let k = vis.findIndex(function(x) { return x.classList.contains('kb'); });
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault(); if (!vis.length) return;
                    if (k >= 0) vis[k].classList.remove('kb');
                    k = e.key === 'ArrowDown' ? Math.min(vis.length - 1, k + 1) : Math.max(0, k - 1);
                    vis[k].classList.add('kb'); if (vis[k].scrollIntoView) vis[k].scrollIntoView({ block: 'nearest' });
                } else if (e.key === 'Enter') {
                    e.preventDefault(); const it = vis[k >= 0 ? k : 0]; if (it) it.click();
                }
            });
            pop.addEventListener('click', function(e) {
                const it = e.target.closest('[data-idx]'); if (!it || !popFor) return;
                const s = popFor, i = +it.getAttribute('data-idx');
                closePop();
                if (s.selectedIndex !== i) {
                    s.selectedIndex = i;
                    s.dispatchEvent(new Event('input', { bubbles: true }));
                    s.dispatchEvent(new Event('change', { bubbles: true }));
                }
                paintFace(s);
                try { s.focus(); } catch (er) {}
            });
        }
        popFor = sel;
        const many = sel.options.length > (window.SEL_SEARCH_MIN || 10);
        let html = many ? '<div class="sel-ico-find-row"><input class="sel-ico-find" type="text" autocomplete="off" placeholder="' + esc(window._t ? window._t('찾기 — 쉼표로 여러 낱말 · ↑↓ Enter', 'Search — comma for several words · ↑↓ Enter') : '찾기') + '"></div>' : '';
        Array.prototype.forEach.call(sel.options, function(o, i) {
            if (o.hidden) return;
            const on = i === sel.selectedIndex;
            html += '<div data-idx="' + i + '" data-hay="' + esc(String(o.text + ' ' + (o.getAttribute('data-search') || '')).replace(/"/g, '&quot;')) + '" class="sel-ico-item' + (on ? ' on' : '') + (o.disabled ? ' off' : '') + '">' + labelHtml(o.text) + '</div>';
        });
        pop.innerHTML = html;
        const r = sel.getBoundingClientRect();
        pop.style.minWidth = Math.max(r.width, 120) + 'px';
        pop.style.display = 'block';
        const ph = pop.getBoundingClientRect().height;
        const below = r.bottom + 4 + ph <= window.innerHeight - 6;
        pop.style.left = Math.min(r.left, window.innerWidth - pop.offsetWidth - 6) + 'px';
        pop.style.top = (below ? r.bottom + 4 : Math.max(6, r.top - 4 - ph)) + 'px';
        const onEl = pop.querySelector('.on'); if (onEl && onEl.scrollIntoView) onEl.scrollIntoView({ block: 'nearest' });
        const fi = pop.querySelector('.sel-ico-find'); if (fi) setTimeout(function() { try { fi.focus(); } catch (er) {} }, 0);
    };
    const filterPop = function(q) {
        if (!pop) return;
        const toks = window._searchTokens ? window._searchTokens(q) : String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
        let n = 0;
        pop.querySelectorAll('[data-idx]').forEach(function(it) {
            it.classList.remove('kb');
            const hay = it.getAttribute('data-hay') || it.textContent;
            const ok = !toks.length || (window._searchMatchAll ? window._searchMatchAll(hay, toks) : toks.every(function(t) { return hay.toLowerCase().indexOf(t) >= 0; }));
            it.style.display = ok ? '' : 'none'; if (ok) n++;
        });
        let none = pop.querySelector('.sel-ico-none');
        if (!n) { if (!none) { none = document.createElement('div'); none.className = 'sel-ico-none'; pop.appendChild(none); } none.textContent = window._t ? window._t('맞는 항목이 없습니다', 'No match') : '없음'; none.style.display = ''; }
        else if (none) none.style.display = 'none';
    };
    const enhance = function(sel) {
        if (!sel || sel._selFace || sel.multiple || sel.size > 1 || !sel.isConnected) return;
        if (!wants(sel)) return;
        // 감싸지 않는다 — 감싸면 CSS 로 정해진 여백(margin-left:auto 등)을 못 옮겨 자리가 바뀐다(실측: 틀이 화면 폭만큼 늘었다).
        //    겉면을 선택상자 **바로 뒤 형제**로 두고, 같은 offsetParent 기준 자리·크기를 그대로 베낀다(absolute 라 flex 줄에 영향 없음).
        const face = document.createElement('span');
        face.className = 'sel-ico-face';
        face.setAttribute('data-no-ico', '');
        const cs = getComputedStyle(sel);
        face.style.paddingLeft = (parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth) + 1) + 'px';
        face.style.paddingRight = '18px';
        face.style.font = cs.font;
        face.style.color = cs.color;
        sel.insertAdjacentElement('afterend', face);
        sel._selFace = face;
        sel.classList.add('sel-ico-on');
        paintFace(sel);
        sel.addEventListener('change', function() { paintFace(sel); });
        sel.addEventListener('input', function() { paintFace(sel); });
        sel.addEventListener('mousedown', function(e) {
            if (e.button !== 0 || sel.disabled) return;
            e.preventDefault();
            try { sel.focus(); } catch (er) {}
            if (popFor === sel && pop && pop.style.display === 'block') closePop(); else openPop(sel);
        });
        enhanced.push(sel);
    };
    window._selIcoEnhanceIn = function(root) {
        if (!root || root.nodeType !== 1) return;
        const s = root.closest && root.closest('select');
        if (s) { enhance(s); return; }
        if (root.tagName === 'SELECT') { enhance(root); return; }
        if (root.querySelectorAll) root.querySelectorAll('select').forEach(enhance);
    };
    document.addEventListener('mousedown', function(e) { if (pop && !pop.contains(e.target) && e.target !== popFor) closePop(); }, true);
    document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closePop(); }, true);
    window.addEventListener('scroll', function(e) { if (pop && !pop.contains(e.target)) closePop(); }, true);
    window.addEventListener('blur', closePop);
    // 코드가 .value 를 직접 바꾸면 이벤트가 안 온다 — 대상이 몇 개뿐이라 0.4초마다 겉면만 맞춘다(바뀐 게 없으면 아무것도 안 한다)
    setInterval(function() {
        for (let i = enhanced.length - 1; i >= 0; i--) {
            const s = enhanced[i];
            if (!s.isConnected) { if (s._selFace) s._selFace.remove(); enhanced.splice(i, 1); continue; }
            paintFace(s);
        }
    }, 400);
    const startSel = function() {
        window._selIcoEnhanceIn(document.body);
        if (!window.MutationObserver) return;
        let q = new Set(), pend = false;
        new MutationObserver(function(recs) {
            recs.forEach(function(r) {
                const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
                if (t && (t.tagName === 'SELECT' || t.tagName === 'OPTION' || t.tagName === 'OPTGROUP')) q.add(t);
                r.addedNodes.forEach(function(n) { if (n.nodeType === 1 && (n.tagName === 'SELECT' || n.getElementsByTagName('select').length)) q.add(n); });
            });
            if (!q.size || pend) return;
            pend = true;
            requestAnimationFrame(function() {
                pend = false;
                const roots = Array.from(q); q.clear();
                roots.forEach(function(r) { if (r.isConnected) { const s = r.closest('select'); if (s) { enhance(s); paintFace(s); } else window._selIcoEnhanceIn(r); } });
            });
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
    };
    if (document.readyState === 'complete') startSel(); else window.addEventListener('load', startSel);
})();
