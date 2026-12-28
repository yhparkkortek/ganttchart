/* ──────────────────────────────────────────────────────────────────────────────
   🔎 프로젝트 현황·상황판 ▸ 업무 상세 창 (2026-12-15 사용자 요청 "간트로 가는 것보다 디테일한 내용·메일을 오른쪽 여백 모달로")

   업무 줄을 누르면 화면은 그대로 두고 오른쪽 여백에 연다. 다른 줄을 누르면 같은 창의 내용만 바뀐다.
   · **보기 전용** — 안 열린 프로젝트 파일을 고치면 다른 사람의 저장과 부딪힌다. 고치는 일은 [간트에서 보기]
   · AI 0회 — 핵심내용·To do 는 메일 분석이 이미 적어 둔 상세내용을 읽는다(`_mailContentParse`), 원문은 `_mbFullBody`
   · js/116(현황)·js/112(상황판)가 부른다: open(x, info) · close() · isOpen() · owner() · walker(이름) = 훑을 때 위 단계·같은 묶음 모으기
   ────────────────────────────────────────────────────────────────────────────── */
(function () {
    'use strict';
    var T = function (ko, en) { return window._t ? window._t(ko, en) : ko; };
    var DAY = 86400000, MAX_SIBS = 12;
    var _x = null, _info = null, _gen = 0;
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function $(id) { return document.getElementById(id); }
    function day(ts) { if (!ts) return ''; var d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function left(ts) {
        if (!ts) return '';
        var t = new Date(); t.setHours(0, 0, 0, 0);
        var n = Math.round((ts - t.getTime()) / DAY);
        return n > 0 ? 'D-' + n : n === 0 ? T('오늘', 'Today') : T(-n + '일 지남', -n + 'd past');
    }
    function build() {
        var m = $('pjd-modal'); if (m) return m;
        m = document.createElement('div'); m.id = 'pjd-modal';
        m.style.cssText = 'display:none; position:fixed; inset:0; z-index:9100; pointer-events:none; background:none;';
        m.innerHTML = '<div id="pjd-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(720px,94vw); height:80vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">'
            + '<div id="pjd-drag" style="flex-shrink:0; padding:13px 18px; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:grab; user-select:none;">'
            + '<span id="pjd-title"></span><button type="button" onclick="window._projDetail.close(true)" title="' + esc(T('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button></div>'
            + '<div id="pjd-bar"></div><div id="pjd-body"></div></div>';
        document.body.appendChild(m);
        if (window._makeDraggable) window._makeDraggable('pjd-box', 'pjd-drag');
        if (window._bindClickToFront) window._bindClickToFront('pjd-modal');
        return m;
    }
    function block(title, text, cls) { return text ? '<div class="pjd-sec ' + (cls || '') + '"><h4>' + esc(title) + '</h4><div class="pjd-text">' + esc(text) + '</div></div>' : ''; }
    function chip(st) { return st ? (window._ganttStatusChipHtml ? window._ganttStatusChipHtml(st) : esc(st)) : ''; }
    // ➖ [2026-12-15 사용자 "받는 사람·참조·첨부가 많으면 공간을 많이 차지 — 1행만, 나머지는 말풍선"] 한 줄만 보이고, 넘치면 끝에 개수 단추(말풍선 = 전체, 누르면 펼침)
    function people(v) { return (String(v || '').match(/(?:"[^"]*"|'[^']*'|<[^>]*>|[^,;])+/g) || []).map(function (s) { return s.trim(); }).filter(Boolean); }
    function oneRow(kind, inner, tip) { return '<div class="pjd-one" data-k="' + kind + '"' + (tip ? ' data-tip="' + esc(tip) + '"' : '') + '>' + inner + '<button type="button" class="pjd-more" style="display:none;" onclick="window._projDetail.unfold(this)"></button></div>'; }
    function whoRow(v) { var l = people(v); return oneRow('who', '<span class="pjd-one-t">' + esc(l.join(', ')) + '</span>', l.join('\n')); }
    function foldRows() {
        [].forEach.call(document.querySelectorAll('#pjd-body .pjd-one'), function (o) {
            var t = o.firstElementChild, b = o.lastElementChild, isOpenRow = o.classList.contains('open');
            if (isOpenRow) { b.style.display = ''; b.textContent = T('접기', 'Fold'); b.title = ''; return; }
            b.style.display = 'none';
            if (t.style.display === 'none' || t.scrollWidth <= t.clientWidth + 1) { t.title = ''; return; }
            b.style.display = '';
            if (o.getAttribute('data-k') === 'who') {
                var tip = o.getAttribute('data-tip'); t.title = b.title = tip; b.textContent = T('모두 ' + tip.split('\n').length + '명', 'All ' + tip.split('\n').length);
            } else {
                var edge = t.getBoundingClientRect().right, hid = [].filter.call(t.children, function (c) { return c.getBoundingClientRect().right > edge + 1; });
                b.title = hid.map(function (c) { return c.textContent.trim(); }).join('\n'); b.textContent = T('외 ' + hid.length + '개', '+' + hid.length);
            }
        });
    }
    var _ro = null;
    function isApproval(mr) { return !!(mr && (mr.approval || /^apv_/.test(String(mr.key || '')))); }

    function open(x, info) {
        _x = x; _info = info; var gen = ++_gen;
        var m = build(), row = x.row || [], ci = info.ci || {}, mr = row._mailRaw || null;
        var content = ci.content >= 0 ? String(row[ci.content] || '').trim() : '';
        var c = (window._mailContentParse && content && window._mailContentParse(content)) || {};
        var st = ci.status >= 0 ? String(row[ci.status] || '').trim() : '';
        var cat = window._dailyCatOf ? window._dailyCatOf(row) : String(row._담당구분 || '');
        var who = cat && window._dailyCatAssignee ? cat.split(',').map(function (k) { return window._dailyCatAssignee(k.trim(), info.meta, info.members3); }).filter(function (n, i, a) { return n && a.indexOf(n) === i; }).join(', ') : '';

        $('pjd-title').textContent = '📋 ' + T('업무 상세', 'Task details');
        var b = function (act, label, tip, off) { return '<button type="button" data-pjd="' + act + '" onclick="window._projDetail.act(\'' + act + '\')"' + (off ? ' disabled' : '') + ' title="' + esc(tip) + '">' + esc(label) + '</button>'; };
        $('pjd-bar').innerHTML = b('prev', '◀', T('같은 칸의 앞 업무', 'Previous'), !(info.at > 0)) + '<span class="pjd-at">' + (info.at >= 0 ? esc(info.lane + ' ' + (info.at + 1) + ' / ' + info.count) : '') + '</span>'
            + b('next', '▶', T('같은 칸의 다음 업무', 'Next'), !(info.at >= 0 && info.at < info.count - 1))
            + '<span class="pjd-right">' + (info.status ? b('status', '🚦 ' + T('프로젝트 현황', 'Project status'), T('프로젝트 현황의 이 업무로', 'Show in project status')) : '') + b('gantt', '📊 ' + T('간트에서 보기', 'Open in Gantt'), T('날짜·상태를 고치려면 간트에서', 'Edit dates and status in the Gantt')) + (info.noteDate ? b('note', '📔', T('이 업무가 적힌 일일 노트로', 'Open the daily note')) : '') + '</span>';
        var nb = document.querySelector('#pjd-bar [data-pjd="note"]');   // 적힌 노트가 있을 때만 보인다(날짜와 함께)
        if (nb) { nb.style.display = 'none'; info.noteDate().then(function (d) { if (d && gen === _gen) { nb.textContent = '📔 ' + T('일일 노트 ', 'Daily note ') + (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)); nb.style.display = ''; } }, function () { /* 없는 것과 같다 */ }); }

        var span = x.start && x.end && x.start !== x.end ? day(x.start) + ' ~ ' + day(x.end) : day(x.end || x.start);
        var facts = [[T('기간', 'Dates'), span ? esc(span) + ' <span class="pjd-sub">' + esc(left(x.end)) + '</span>' : ''], [T('담당', 'Owner'), esc([cat, who].filter(Boolean).join(' · '))], [T('프로젝트', 'Project'), esc(info.project)], [T('위치', 'Under'), esc((x.path || []).join(' › '))]];
        var h = '<div class="pjd-name">' + chip(st) + ' <b>' + esc(x.name) + '</b></div><dl class="pjd-facts">'
            + facts.filter(function (f) { return f[1]; }).map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + f[1] + '</dd>'; }).join('') + '</dl>';
        var known = block(T('막힌 일', 'Blocker'), c.issue, 'pjd-red') + block(T('대책', 'Action'), c.fix) + block(T('핵심 내용', 'Key points'), c.core) + block(T('할 일', 'To do'), c.todo);
        h += known || block(T('상세 내용', 'Details'), content) || '<div class="pjd-sec pjd-none">' + esc(T('적힌 상세 내용이 없습니다.', 'No details written.')) + '</div>';
        if (mr) {
            h += '<div class="pjd-sec pjd-mail"><h4>' + (isApproval(mr) ? '📋 ' + esc(T('결재 문서', 'Approval document')) : '📧 ' + esc(T('메일 원문', 'Mail'))) + ' <span id="pjd-src" class="pjd-sub"></span>'
                + '<button type="button" data-pjd="mail" onclick="window._projDetail.act(\'mail\')" title="' + esc(T('번역 · 아웃룩으로 열기 · 그룹웨어 문서 열기', 'Translate, open in Outlook or groupware')) + '">' + esc(T('원문 창 (번역·아웃룩)', 'Mail window')) + '</button></h4><dl class="pjd-facts">'
                + [[T('제목', 'Subject'), mr.subject], [T('보낸 사람', 'From'), mr.sender], [T('받는 사람', 'To'), mr.to, 1], [T('참조', 'Cc'), mr.cc, 1], [T('날짜', 'Date'), mr.date]].filter(function (f) { return f[1]; }).map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + (f[2] ? whoRow(f[1]) : esc(f[1])) + '</dd>'; }).join('')
                + '</dl>' + oneRow('att', '<div id="pjd-att" style="display:none;"></div>') + '<div id="pjd-mailbody" class="pjd-text"></div></div>';
        } else {
            if (c.isMail) h += '<div class="pjd-sec pjd-none">' + esc(T('메일에서 온 업무지만 원문이 이 프로젝트 파일에 남아 있지 않습니다.', 'This came from a mail, but the original is not stored here.')) + (c.source ? '<br>' + esc(c.source) : '') + '</div>';
            var sibs = x.sibs || [], at = sibs.findIndex(function (s) { return s.idx === x.idx; });
            if (sibs.length > 1) {
                var from = Math.max(0, Math.min(at - Math.floor(MAX_SIBS / 2), sibs.length - MAX_SIBS)), part = sibs.slice(from, from + MAX_SIBS);
                h += '<div class="pjd-sec"><h4>' + esc(T('같은 묶음의 업무', 'Tasks in the same group')) + ' ' + sibs.length + '</h4>' + part.map(function (s) {
                    return '<div class="pjd-sib' + (s.idx === x.idx ? ' on' : '') + '"><span class="pjd-sib-n">' + esc(s.name) + '</span><span class="pjd-sub">' + esc(day(s.end)) + '</span>' + chip(s.st) + '</div>';
                }).join('') + (sibs.length > part.length ? '<div class="pjd-sub">' + esc(T('외 ' + (sibs.length - part.length) + '건 — 전체는 간트에서', '+' + (sibs.length - part.length) + ' more in the Gantt')) + '</div>' : '') + '</div>';
            }
        }
        $('pjd-body').innerHTML = h; $('pjd-body').scrollTop = 0;
        if (mr) loadMail(mr, gen);
        m.style.display = 'block';
        foldRows();
        if (!_ro && window.ResizeObserver) { _ro = new ResizeObserver(foldRows); _ro.observe($('pjd-body')); }
        if (window.bringModalToFront) window.bringModalToFront('pjd-modal');
    }
    async function loadMail(mr, gen) {
        var body = $('pjd-mailbody'), att = $('pjd-att'), src = $('pjd-src');
        body.textContent = mr.body2000 || T('(본문이 비어 있습니다)', '(empty)');
        if ((mr.attachments || []).length && window._mailRawRenderAtts) window._mailRawRenderAtts(mr.attachments, null, att);
        att.onclick = function (e) { if (e.target.closest('#mailraw-inline-more')) att.parentNode.classList.add('open'); setTimeout(foldRows, 0); };   // '본문 그림 N개' 를 펴면 줄도 편다
        foldRows();
        if (isApproval(mr) || !window._mbFullBody) return;
        src.textContent = T('전문 불러오는 중…', 'Loading full text…');
        var r = null;
        try { r = await window._mbFullBody(mr); } catch (e) { /* 앞부분은 이미 보인다 */ }
        if (gen !== _gen) return;   // 그 사이 다른 업무로 넘어갔다
        src.textContent = r && r.source !== 'preview' ? '' : String(mr.body2000 || '').length >= 1900 ? T('앞부분만 — 보관된 원본을 못 읽었습니다', 'Preview only — could not read the original') : '';
        if (r && r.body) body.textContent = r.body;
        if (r && r.nas && window._mailRawRenderAtts) window._mailRawRenderAtts(r.nas.attachments || [], mr.fileName, att, mr);
        foldRows();
    }
    function isOpen() { var m = $('pjd-modal'); return !!m && m.style.display !== 'none'; }
    function close(byUser) {
        if (!isOpen()) return;
        _gen++; $('pjd-modal').style.display = 'none';
        var f = _info && _info.onClose; _x = null; _info = null; if (f) f(byUser === true);
    }
    /** 행을 차례로 넘기면 그 행의 위 단계 이름들(path)과 같은 묶음의 리프 업무들(sibs)을 준다 — nameOf: 행 → 이름 */
    function walker(nameOf) {
        var up = [], sibs = [];
        return function (row, i, leaf, st) {
            var lv = +row._level || 0, name = nameOf(row);
            up.length = lv; up[lv] = name; sibs.length = lv + 1; sibs[lv + 1] = [];
            var same = sibs[lv] = sibs[lv] || [];
            if (leaf && name) same.push({ name: name, idx: i, end: row._calcPlanTs || row._calcStartTs || 0, st: st });
            return { path: up.slice(0, lv).filter(Boolean), sibs: same };
        };
    }
    window._projDetail = { open: open, close: close, isOpen: isOpen, owner: function () { return _info ? _info.owner : ''; }, walker: walker, unfold: function (b) { b.parentNode.classList.toggle('open'); foldRows(); }, act: function (a) {
        if (!_x) return;
        if (a === 'mail') { if (window.showMailRawModal) window.showMailRawModal(_x.row._mailRaw); return; }
        _info.act(a);
    } };
})();
