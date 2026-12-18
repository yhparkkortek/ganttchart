// ============================================================
// 💬 AI 문답 — 보낸 느낌 · 찾는 중 안내 · 표 줄 눌러 고르기 (2026-12-18 사용자 요청)
//   ① Enter 나 [전송] 을 누르면 버튼이 눌린 것처럼 잠깐 들어가고
//   ② 답이 바로 안 오면 입력창 위에 "찾는 중" 안내 줄을 띄운다 — 시간이 지나면 문구가 바뀐다(QA_WAIT_STEPS, 데이터)
//   ③ "번호로 답해 주세요" 라고 묻는 답의 표는 줄을 누르면 그 번호를 바로 보낸다
//   문답 입구(sendGanttQaMessage)는 여러 파일이 겹겹이 감싸고 있어 순서에 기대지 않으려고
//   입력창·버튼·대화 영역을 문서 단위에서 듣는다. 끄기: localStorage gantt_qa_send_feel_off=1
// ============================================================
(function () {
    'use strict';
    if (window._qaSendFeel) return;
    try { if (localStorage.getItem('gantt_qa_send_feel_off') === '1') return; } catch (e) { }
    window._qaSendFeel = true;

    // 기다린 시간(초) → 문구. 앞 것부터 차례로 바뀐다
    window.QA_WAIT_STEPS = window.QA_WAIT_STEPS || [
        [0, '🔎 질문을 받았습니다 — 찾는 중'],
        [3, '📂 프로젝트 자료와 메일을 살펴보는 중'],
        [10, '⏳ 볼 자료가 많아 조금 더 걸리고 있습니다'],
        [30, '⏳ 아직 찾는 중입니다 — 너무 오래 걸리면 [⏳ 취소] 로 멈출 수 있습니다']
    ];
    var SHOW_AFTER_MS = 300, MAX_MS = 180000;

    var css = document.createElement('style');
    css.textContent = [
        '#gantt-qa-send-btn.qa-press{transform:scale(.93);filter:brightness(.88);box-shadow:inset 0 2px 4px rgba(0,0,0,.25)!important;transition:transform .06s,filter .06s!important}',
        '#qa-wait-note{display:none;align-items:center;gap:8px;margin:0 16px 6px;padding:6px 12px;border-radius:8px;background:var(--ui-zebra,#f3f7fb);border:1px solid var(--ui-cell-line,#cfd8e3);color:#555;font-size:12px}',
        '#qa-wait-note .qa-wait-q{color:#888;max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '#qa-wait-note .qa-wait-dots span{display:inline-block;width:5px;height:5px;margin:0 1px;border-radius:50%;background:var(--ui-accent,#00707d);animation:qaWaitDot 1.2s infinite ease-in-out}',
        '#qa-wait-note .qa-wait-dots span:nth-child(2){animation-delay:.2s}#qa-wait-note .qa-wait-dots span:nth-child(3){animation-delay:.4s}',
        '@keyframes qaWaitDot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}',
        '#gantt-qa-send-btn.qa-waiting{cursor:progress;animation:qaWaitBtn 1.1s infinite ease-in-out}#gantt-qa-send-btn.qa-waiting::after{content:"⏳";display:block;font-size:11px;font-weight:normal}',
        '@keyframes qaWaitBtn{0%,100%{opacity:1}50%{opacity:.6}}',
        'tr.qa-pick-row{cursor:pointer}tr.qa-pick-row:hover td{background:var(--modal-hdr-bg,#e0f5f7)!important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(css);

    var wait = null;      // { start, len, q, shown, timer }
    function hist() { return window._ganttQaHistory || []; }
    function btnBusy() { var b = document.getElementById('gantt-qa-send-btn'); return !!(b && /취소/.test(b.textContent || '')); }
    function note() {
        var n = document.getElementById('qa-wait-note'); if (n) return n;
        var box = document.getElementById('gantt-qa-messages'); if (!box || !box.parentNode) return null;
        n = document.createElement('div'); n.id = 'qa-wait-note';
        n.innerHTML = '<span class="qa-wait-dots"><span></span><span></span><span></span></span><span class="qa-wait-t"></span><span class="qa-wait-q"></span>';
        box.parentNode.insertBefore(n, box.nextSibling);   // 대화 영역 밖 — 대화가 다시 그려져도 안 지워진다
        return n;
    }
    function btnWait(on) { var b = document.getElementById('gantt-qa-send-btn'); if (!b) return; if (on && !btnBusy()) { b.classList.add('qa-waiting'); b.title = '답을 찾는 중입니다'; } else { b.classList.remove('qa-waiting'); if (b.title === '답을 찾는 중입니다') b.title = ''; } }
    function stop() { if (!wait) return; clearInterval(wait.timer); wait = null; btnWait(false); var n = document.getElementById('qa-wait-note'); if (n) n.style.display = 'none'; }
    function answered() {
        var H = hist(); for (var i = wait.len; i < H.length; i++) { var m = H[i]; if (m && m.role !== 'user' && !m.pending && !/텔레그램에서 온 질문/.test(String(m.text || ''))) return true; } return false;
    }
    function pendingShown() { var H = hist(); for (var i = wait.len; i < H.length; i++) if (H[i] && H[i].pending) return true; return false; }
    function tick() {
        if (!wait) return; var el = Date.now() - wait.start;
        if (answered() || el > MAX_MS || !document.getElementById('gantt-qa-messages')) return stop();
        if (el > 1500 && hist().length === wait.len && !btnBusy() && !wait.seen) return stop();   // 보낸 게 없었다(빈 입력 등)
        if (hist().length > wait.len || btnBusy()) wait.seen = true;
        var n = note(); if (!n) return;
        btnWait(el >= SHOW_AFTER_MS && !btnBusy());   // 앱 자료로 바로 답하는 길은 본래 '⏳ 취소' 로 안 바뀐다 — 그동안 버튼도 기다리는 모양으로
        if (el < SHOW_AFTER_MS || pendingShown()) { n.style.display = 'none'; return; }   // 본래 '⏳ …중' 말풍선이 있으면 겹쳐 띄우지 않는다
        var S = window.QA_WAIT_STEPS, t = S[0][1]; for (var i = 0; i < S.length; i++) if (el / 1000 >= S[i][0]) t = S[i][1];
        n.querySelector('.qa-wait-t').textContent = t + ' · ' + Math.floor(el / 1000) + '초';
        n.querySelector('.qa-wait-q').textContent = wait.q ? '— "' + wait.q + '"' : '';
        n.style.display = 'flex';
    }
    function press(q) {
        var b = document.getElementById('gantt-qa-send-btn');
        if (b) { b.classList.add('qa-press'); setTimeout(function () { b.classList.remove('qa-press'); }, 170); }
        stop(); wait = { start: Date.now(), len: hist().length, q: String(q || '').trim().slice(0, 40), seen: false };
        wait.timer = setInterval(tick, 250);
    }
    window._qaSendFeelPress = press;   // 다른 입구(칩·표)에서 부를 수 있게

    // Enter (입력창의 원래 처리보다 먼저 — 문서 capture 단계)
    document.addEventListener('keydown', function (e) {
        var t = e.target; if (!t || t.id !== 'gantt-qa-input' || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
        if (!String(t.value || '').trim() || t.disabled || btnBusy()) return;
        press(t.value);
    }, true);
    // [전송] 버튼 (취소 상태일 때는 누름 표시만)
    document.addEventListener('click', function (e) {
        var b = e.target && e.target.closest && e.target.closest('#gantt-qa-send-btn'); if (!b) return;
        var inp = document.getElementById('gantt-qa-input');
        if (btnBusy() || !inp || !String(inp.value || '').trim()) { b.classList.add('qa-press'); setTimeout(function () { b.classList.remove('qa-press'); }, 170); return; }
        press(inp.value);
    }, true);

    // ③ "번호로 답해 주세요" 표 — 줄을 누르면 그 번호를 보낸다
    var ASK_NO = /번호로\s*(답|골라|말씀|알려)|번호를\s*(적|골라|말씀|알려)|번호로 골라/;
    function pickRow(el) {
        var tr = el && el.closest && el.closest('tr'); if (!tr || !tr.closest('#gantt-qa-messages')) return null;
        var tb = tr.closest('table'); if (!tb || tb.closest('.qa-chip-table') || tr.parentNode.tagName === 'THEAD' || tr.querySelector('th')) return null;
        var td = tr.querySelector('td'), no = td && String(td.textContent || '').trim(); if (!/^\d{1,3}$/.test(no || '')) return null;
        var p = tb.parentNode, hop = 0; while (p && p.id !== 'gantt-qa-messages' && hop < 6) { if (ASK_NO.test(p.textContent || '')) return { tr: tr, no: no }; p = p.parentNode; hop++; }
        return null;
    }
    document.addEventListener('mouseover', function (e) {
        var r = pickRow(e.target); if (!r || r.tr.classList.contains('qa-pick-row')) return;
        r.tr.classList.add('qa-pick-row'); r.tr.title = '눌러서 ' + r.no + '번으로 이어 묻기';
    });
    document.addEventListener('click', function (e) {
        var r = pickRow(e.target); if (!r) return;
        var inp = document.getElementById('gantt-qa-input'), b = document.getElementById('gantt-qa-send-btn'); if (!inp || !b || inp.disabled || btnBusy()) return;
        if (window.getSelection && String(window.getSelection()).length > 2) return;   // 글을 고르는 중이면 보내지 않는다
        inp.value = r.no; b.click();
        if (window._uiBlink) try { window._uiBlink(function () { return r.tr; }); } catch (x) { }
    }, true);   // 대화 영역 안의 다른 클릭 처리가 전파를 막아서 capture 로 받는다(일반 단계에선 안 왔다)
})();
