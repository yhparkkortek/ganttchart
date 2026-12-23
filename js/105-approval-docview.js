/* ============================================================================
   📄 js/105-approval-docview.js — 기안 초안을 "그룹웨어 문서와 똑같은 모양" 으로 보여 주고, 거기서 바로 고친다

   왜: 기안 작성 미리보기(js/47)는 칸·값·출처 **표**라, 실제 결재 문서에서 어디가 어떻게 바뀌는지 머릿속으로 맞춰야 했다.
       (2026-12-09) 사용자: "문서처럼 기안과 똑같은 초안을 모달로 보여줘야 직관적일 듯" → 보기 전용 창으로 붙였다.
       (2026-12-14) 사용자: "오른쪽 문서 모양으로 충분한데 왼쪽은 왜 있나 — 오른쪽 보기로 하고 기능은 모두 흡수" →
       이제 이 창이 기안 작성의 **주 창**이다. 표 창(js/47)은 숨겨 두고 `📋 표로 보기` 로만 연다.
   어떻게(AI 0회):
     ① 틀로 쓴 지난 문서의 **그려진 HTML 그대로**를 받는다(`/gw/approval/body-html` — 그룹웨어 탭을 옮기지 않는다)
     ② 입력칸 자리(span[data-id=editorForm_N])는 같은 줄 왼쪽 라벨 칸(td.subjectColumn)으로 칸 이름을 알아내고,
        본문 표 칸은 "왼쪽 칸 = 라벨 · 이 칸 = 지난 값" 으로 자리를 찾아, js/47 표의 **지금 값**을 넣는다
     ③ 바뀌는 칸은 노랑 · 비우는 칸은 점선 · 그대로인 칸은 손대지 않음 — 칸을 누르면 그 자리에서 고치고,
        커서가 있는 칸의 출처·원본 값은 위 줄에 보인다
     ④ 고친 글자는 숨은 표의 같은 입력칸(#apv-v-N)으로 그대로 넘긴다 — 임시저장·학습 적립·실행 루프는 js/47 그대로
     ⑤ 문서 안에 자리가 없는 칸·안내(첨부·SAP·선행 문서…)는 문서 아래에, 임시저장 단추·경고는 아래 줄로 옮겨 온다
   ⚠️ 문서 HTML 은 shadow DOM 에 그린다(스타일이 앱과 안 섞이게) — 스크립트·on* 속성·링크 주소·폼 동작은 지운다.
   ⚠️ 문서를 못 받으면(백엔드 재시작 전·그룹웨어 끊김) 예전처럼 표 창이 그대로 주 창이다(단추도 안 옮긴다).
   끄기 gantt_apv_docview_off=1 → 표 창만(예전 그대로)
   ============================================================================ */
(function () {
    'use strict';
    if (localStorage.getItem('gantt_apv_docview_off') === '1') return;
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var nz = function (s) { return String(s == null ? '' : s).replace(/[\s*＊:：]+/g, '').toLowerCase(); };
    var BACKEND = 'http://127.0.0.1:5000';
    var _html = {};          // docId → 문서 HTML
    var _timer = null;
    var _docOk = false;      // 이번 기안에서 문서 모양을 그렸나(못 그렸으면 표 창이 주 창)
    var _showTable = false;  // 사람이 '📋 표로 보기' 로 표 창을 연 상태

    var CSS = ':host{all:initial;display:block}'
        + '.apvd-root{font-family:"Malgun Gothic",sans-serif;font-size:12px;color:#222;padding:14px;background:#fff}'
        + 'table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #9aa4ae;padding:4px 6px;vertical-align:middle}'
        + '.subjectColumn,td.subjectColumn{background:#f1f3f5;font-weight:600;white-space:nowrap}'
        + 'img{max-width:100%}'
        + '[data-apvi]{cursor:text;min-width:40px}'
        + '[data-apvi]:hover{box-shadow:inset 0 0 0 1px #1971c2}'
        + '[data-apvi]:focus{outline:2px solid #1971c2!important;outline-offset:-2px;background:#fff!important}'
        + '.apvd-chg{background:#fff3bf!important;outline:2px solid #f0b400;outline-offset:-1px;font-weight:700}'
        + '.apvd-blank{background:#fffdf5!important;outline:2px dashed #e6a817;outline-offset:-1px;color:#b07d00}'
        + '.apvd-blank:empty::before{content:attr(data-ph);color:#c9a227;font-weight:400}'
        + '.apvd-sys{background:#eef3ff!important;color:#2f5aa8}'
        + '.apvd-same{}'
        + '.apvd-line{opacity:.35;filter:grayscale(1)}';

    function rowsNow() {
        var p = window._apvPending; if (!p) return [];
        return (p.rows || []).map(function (r, i) {
            var inp = document.getElementById('apv-v-' + i);
            var v = inp ? inp.value : r.value;
            return { i: i, label: r.label, srcValue: r.srcValue, value: v, from: r.from, note: r.note, kind: r.kind, isSubject: r.isSubject, isBody: r.isBody };
        });
    }
    // 같은 줄에서 이 칸 바로 앞(왼쪽)의 라벨 칸 글자
    function labelOf(td) {
        var x = td && td.previousElementSibling;
        while (x) { if (/subjectColumn/.test(x.className || '') || x.tagName === 'TH') return x.textContent; x = x.previousElementSibling; }
        return '';
    }
    function isChanged(r) { return String(r.value == null ? '' : r.value) !== String(r.srcValue == null ? '' : r.srcValue); }
    function mark(el, r, keepText) {
        var v = String(r.value == null ? '' : r.value), changed = isChanged(r);
        if (!keepText) el.textContent = v;
        el.className = (el.className || '').replace(/\s*\bapvd-\w+/g, '') + (r.kind === 'blank' && !v ? ' apvd-blank' : changed ? ' apvd-chg' : ' apvd-same');
        el.setAttribute('title', (changed ? T('바뀜: ', 'changed: ') + (r.srcValue || '(빈 칸)') + ' → ' + (v || '(빈 칸)') + '\n' : '') + T('출처: ', 'source: ') + (r.from || '') + '\n' + T('눌러서 고치기', 'click to edit'));
        return changed;
    }
    function build(html, rows) {
        var doc = new DOMParser().parseFromString('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>' + html + '</body></html>', 'text/html');
        doc.querySelectorAll('script,iframe,object,embed,link,meta,base').forEach(function (x) { x.remove(); });
        doc.querySelectorAll('*').forEach(function (x) { Array.prototype.slice.call(x.attributes).forEach(function (a) { if (/^on/i.test(a.name) || a.name === 'contenteditable') x.removeAttribute(a.name); }); });
        // 앱 안에 그리므로 누르면 앱이 옮겨 가는 것들은 막는다
        doc.querySelectorAll('a[href]').forEach(function (a) { a.removeAttribute('href'); });
        doc.querySelectorAll('form').forEach(function (f) { f.removeAttribute('action'); });
        doc.querySelectorAll('input,select,textarea,button').forEach(function (x) { x.setAttribute('disabled', 'disabled'); });
        var used = new Set(), placed = 0, changed = 0, miss = [], placedIdx = new Set();
        // 머리 정보 — 새 기안 값
        var pm = window.projectMeta || {}, d0 = new Date(), W = ['일', '월', '화', '수', '목', '금', '토'][d0.getDay()];
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var sys = { docNo: T('(상신 때 채번)', '(assigned on submit)'), draftDate: d0.getFullYear() + '-' + pad(d0.getMonth() + 1) + '-' + pad(d0.getDate()) + '(' + W + ')',
                    draftUser: String(window.currentUserName || ''), draftDept: String(pm.팀 || '') };
        Object.keys(sys).forEach(function (k) {
            var el = doc.querySelector('[data-dsl="{{label:' + k + '}}"]');
            if (el && sys[k]) { el.textContent = sys[k]; el.className = (el.className || '') + ' apvd-sys'; el.setAttribute('title', T('새 기안에서 정해지는 값', 'set by the new draft')); used.add(el); }
        });
        // 결재선(결재·합의·수신 칸과 서명) — 지난 문서 것이라 흐리게, 새 기안에서 다시 정해진다
        doc.querySelectorAll('td,th').forEach(function (c) {
            if (!/^(결재|합의|수신|협조|참조)$/.test(String(c.textContent || '').replace(/\s+/g, ''))) return;
            var tb = c.closest('table'); if (!tb || tb.querySelector('span[data-id^="editorForm_"]')) return;
            tb.className = (tb.className || '') + ' apvd-line';
            tb.setAttribute('title', T('지난 문서의 결재선 — 새 기안에서 다시 정해집니다', 'old approval line'));
        });
        var spans = Array.prototype.slice.call(doc.querySelectorAll('span[data-id^="editorForm_"]'));
        var byLab = {};
        spans.forEach(function (s) { if (used.has(s) || /radio|check|select/i.test(s.getAttribute('data-type') || '')) return; var k = nz(labelOf(s.closest('td'))); if (k) (byLab[k] = byLab[k] || []).push(s); });
        var place = function (el, r) {
            used.add(el); placed++; placedIdx.add(r.i);
            el.setAttribute('data-apvi', String(r.i));
            el.setAttribute('data-ph', T('(사람이 적을 칸)', '(to fill)'));
            if (mark(el, r)) changed++;
        };
        rows.forEach(function (r) {
            if (r.isSubject) {
                var sj = doc.querySelector('[data-dsl^="{{text:subject"]');
                if (sj && !used.has(sj)) place(sj, r); else miss.push(r.label);
                return;
            }
            var k = nz(r.label), el = null;
            var list = byLab[k] || [];
            for (var i = 0; i < list.length; i++) if (!used.has(list[i])) { el = list[i]; break; }
            if (!el) {
                // 본문 표 칸 — 왼쪽 라벨이 같고, 이 칸 글자가 지난 값인 칸
                var tds = doc.querySelectorAll('td');
                for (var j = 0; j < tds.length && !el; j++) {
                    var td = tds[j]; if (used.has(td) || td.querySelector('table')) continue;
                    if (nz(labelOf(td) || (td.previousElementSibling && td.previousElementSibling.textContent)) !== k) continue;
                    if (nz(td.textContent) === nz(r.srcValue)) el = td;
                }
            }
            if (!el) { if (isChanged(r)) miss.push(r.label); return; }
            place(el, r);
        });
        return { body: doc.body.innerHTML, placed: placed, changed: changed, miss: miss, placedIdx: placedIdx };
    }

    // ── 창 ───────────────────────────────────────────────────────────
    var BTN = 'padding:6px 12px; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;';
    function ensureBox() {
        var ov = document.getElementById('apvdoc-overlay');
        if (ov) return ov;
        ov = document.createElement('div');
        ov.id = 'apvdoc-overlay';
        ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9420; pointer-events:none;';
        ov.innerHTML = '<div id="apvdoc-box" style="pointer-events:all; position:fixed; left:max(1%, calc(50vw - 460px)); top:4%; width:min(920px,96vw); height:90vh;'
            + ' display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.2); overflow:hidden; min-width:520px; min-height:320px;">'
            + '<div id="apvdoc-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:13px 18px; cursor:grab; user-select:none; font-weight:bold; font-size:13px;"><span id="apvdoc-title"></span>'
            + '<button onclick="window._apvClose()" title="' + T('닫기(기안 작성 취소)', 'Close') + '" style="width:28px; height:28px; font-size:16px; border:none; background:transparent; cursor:pointer;">✕</button></div>'
            + '<div id="apvdoc-note" style="flex-shrink:0; padding:6px 18px; font-size:11.5px; color:#555; border-bottom:1px solid var(--ui-cell-line,#dde3ea);"></div>'
            + '<div id="apvdoc-src" style="flex-shrink:0; display:none; padding:5px 18px; font-size:11.5px; color:#1a4f7a; background:#f3f8fd; border-bottom:1px solid var(--ui-cell-line,#dde3ea);"></div>'
            + '<div id="apvdoc-scroll" style="flex:1; min-height:0; overflow:auto;">'
            + '<div id="apvdoc-doc"></div>'
            + '<div id="apvdoc-extra" style="padding:4px 18px 14px;"></div></div>'
            + '<div id="apvdoc-foot" style="flex-shrink:0; display:flex; justify-content:space-between; align-items:center; gap:6px; padding:9px 14px; border-top:1px solid #e9ecef;">'
            + '<span id="apvdoc-warnslot" style="font-size:11px; color:#b1432f; flex:1; min-width:0;"></span>'
            + '<span id="apvdoc-btnslot" style="display:flex; gap:6px; flex-shrink:0;">'
            + '<button id="apvdoc-table-btn" onclick="window.apvDocToggleTable()" title="' + T('칸·넣을 값·출처·원본 값 표로 보기', 'Show the field table') + '" style="' + BTN + ' background:#fff; color:#495057; border:1px solid #dee2e6;">📋 ' + T('표로 보기', 'Table') + '</button>'
            + '<button onclick="window._apvClose()" style="' + BTN + ' background:#f1f3f5; color:#495057; border:1px solid #dee2e6;">' + T('취소', 'Cancel') + '</button>'
            + '</span></div></div>';
        document.body.appendChild(ov);
        if (window._makeDraggable) { try { window._makeDraggable('apvdoc-box', 'apvdoc-drag'); } catch (e) { /* 드래그 실패가 보기를 막지 않게 */ } }
        if (window._bindClickToFront) { try { window._bindClickToFront('apvdoc-overlay'); } catch (e) { /* 〃 */ } }
        bindEdit();
        return ov;
    }
    function shadow() {
        var host = document.getElementById('apvdoc-doc'); if (!host) return null;
        return host.shadowRoot || host.attachShadow({ mode: 'open' });
    }

    // 임시저장 단추·경고 글자를 어느 창에 둘지 — 요소째 옮긴다(id 그대로라 js/47 의 실행 루프가 그대로 쓴다)
    function moveFooter(toDoc) {
        var apply = document.getElementById('apv-apply'), warn = document.getElementById('apv-warn');
        if (!apply || !warn) return;
        if (toDoc) {
            var bs = document.getElementById('apvdoc-btnslot'), ws = document.getElementById('apvdoc-warnslot');
            if (bs && apply.parentNode !== bs) bs.appendChild(apply);
            if (ws && warn.parentNode !== ws) ws.appendChild(warn);
        } else {
            var box = document.getElementById('apv-box'); if (!box) return;
            var foot = box.lastElementChild;                    // js/47 의 아래 줄
            var right = foot && foot.lastElementChild;
            if (foot && warn.parentNode !== foot) foot.insertBefore(warn, foot.firstChild);
            if (right && apply.parentNode !== right) right.appendChild(apply);
        }
    }
    function syncTableVisible() {
        var tov = document.getElementById('apv-overlay');
        if (tov && window._apvPending) tov.style.display = (!_docOk || _showTable) ? 'flex' : 'none';
        var b = document.getElementById('apvdoc-table-btn');
        if (b) b.textContent = (_showTable ? '📋 ' + T('표 닫기', 'Hide table') : '📋 ' + T('표로 보기', 'Table'));
    }
    window.apvDocToggleTable = function () {
        _showTable = !_showTable; syncTableVisible();
        if (_showTable && window.bringModalToFront) { try { window.bringModalToFront('apv-overlay'); } catch (e) { /* 무시 */ } }
    };

    // ↩ 문서 창 위에 편 표 창의 돌아가기 = 표만 접고 문서로. ✕ 는 기안 전체를 취소하므로 그걸 누르면 적던 것이 날아간다(js/143)
    window.MODAL_BACK_STEP = window.MODAL_BACK_STEP || {};
    window.MODAL_BACK_STEP['apv-box'] = function () {
        if (!_docOk || !_showTable) return false;   // 문서를 못 받아 표 창이 주 창이면 보통 창처럼
        window.apvDocToggleTable();
        if (window.bringModalToFront) window.bringModalToFront('apvdoc-overlay');
        return true;
    };

    // 문서에 자리가 없는 칸 + js/47 의 안내(첨부·SAP·선행 문서…)
    function extraHtml(rows, b) {
        var p = window._apvPending || {};
        var rest = rows.filter(function (r) { return !b.placedIdx.has(r.i); });
        var hot = rest.filter(function (r) { return isChanged(r) || r.kind === 'blank' || r.kind === 'miss'; });
        var cold = rest.filter(function (r) { return hot.indexOf(r) < 0; });
        var line = function (r) {
            var ch = isChanged(r);
            return '<tr><td style="padding:4px 8px; border:1px solid #e9ecef; white-space:nowrap; font-weight:bold;">' + (ch ? '<span style="color:#e6a817;">● </span>' : '') + esc(r.label) + '</td>'
                + '<td style="padding:2px 4px; border:1px solid #e9ecef;"><input type="text" data-apvx="' + r.i + '" value="' + esc(r.value) + '" style="width:100%; box-sizing:border-box; padding:3px 5px; border:1px solid ' + (ch ? '#e6a817' : '#ced4da') + '; border-radius:4px; font-size:11.5px;' + (ch ? ' font-weight:bold;' : '') + '"></td>'
                + '<td style="padding:4px 8px; border:1px solid #e9ecef; color:#555; font-size:11px;">' + esc(r.from || '') + (ch ? '<div style="color:#868e96; text-decoration:line-through;">' + esc(r.srcValue || '') + '</div>' : '') + '</td></tr>';
        };
        var tbl = function (list) {
            return '<table style="border-collapse:collapse; width:100%; font-size:11.5px; table-layout:auto;"><colgroup><col style="width:140px"><col><col style="width:30%"></colgroup>' + list.map(line).join('') + '</table>';
        };
        var h = '';
        if (hot.length) h += '<div style="margin-top:10px; font-weight:bold; font-size:12px;">✏️ ' + T('문서 안에 자리가 없는 칸 ', 'Fields not shown in the document ') + hot.length + T('개 — 여기서 고치세요', '') + '</div>' + tbl(hot);
        if (cold.length) h += '<details style="margin-top:8px;"><summary style="cursor:pointer; font-size:11.5px; color:#555;">' + T('그 밖의 칸 ', 'Other fields ') + cold.length + T('개(원본 그대로)', ' (unchanged)') + '</summary>' + tbl(cold) + '</details>';
        var notes = document.getElementById('apv-notes');
        if (notes) {
            var c = notes.cloneNode(true);
            c.removeAttribute('id');
            c.querySelectorAll('pre').forEach(function (x) { x.remove(); });   // 본문은 위 문서에 그대로 보인다
            h += '<div style="margin-top:8px; font-size:11.5px;">' + c.innerHTML + '</div>';
        }
        if (p.asIs) h = '<div style="margin-top:8px; font-size:11.5px; color:#1a4f7a;">📜 ' + T('그대로 복사 — 값이 원본 문서와 같습니다.', 'Copy as-is.') + '</div>' + h;
        return h;
    }

    function srcLine(i) {
        var box = document.getElementById('apvdoc-src'); if (!box) return;
        var r = rowsNow()[i];
        if (!r) { box.style.display = 'none'; return; }
        box.style.display = '';
        box.innerHTML = '<b>' + esc(r.label) + '</b> · ' + T('출처: ', 'source: ') + esc(r.from || '-') + (r.note ? ' (' + esc(r.note) + ')' : '')
            + ' · ' + T('원본 값: ', 'source doc: ') + '<span style="color:#868e96;">' + esc(r.srcValue || '(빈 칸)') + '</span>';
    }

    // 문서·아래 표에서 고친 글자 → 숨은 표의 같은 입력칸
    var _fromDoc = false;
    function pushValue(i, v) {
        var inp = document.getElementById('apv-v-' + i); if (!inp) return;
        if (inp.value === v) return;
        inp.value = v;
        _fromDoc = true;
        try { inp.dispatchEvent(new Event('input', { bubbles: true })); } finally { _fromDoc = false; }
    }
    function bindEdit() {
        var sr = shadow(); if (!sr || sr._apvBound) return;
        sr._apvBound = true;
        sr.addEventListener('focusin', function (e) { var el = e.target.closest && e.target.closest('[data-apvi]'); if (el) srcLine(+el.getAttribute('data-apvi')); });
        sr.addEventListener('input', function (e) {
            var el = e.target.closest && e.target.closest('[data-apvi]'); if (!el) return;
            pushValue(+el.getAttribute('data-apvi'), el.textContent);
        });
        sr.addEventListener('keydown', function (e) {
            var el = e.target.closest && e.target.closest('[data-apvi]'); if (!el) return;
            if (e.key === 'Enter' && !e.isComposing) {   // 칸은 한 줄 — Enter 는 다음 칸으로(Shift+Enter 는 앞 칸)
                e.preventDefault();
                var all = Array.prototype.slice.call(sr.querySelectorAll('[data-apvi]')), k = all.indexOf(el) + (e.shiftKey ? -1 : 1);
                if (all[k]) all[k].focus(); else el.blur();
            }
        });
        sr.addEventListener('focusout', function (e) {
            var el = e.target.closest && e.target.closest('[data-apvi]'); if (!el) return;
            var r = rowsNow()[+el.getAttribute('data-apvi')];
            if (r) { mark(el, r, true); updateNote(); }
        });
        var ex = document.getElementById('apvdoc-extra');
        ex.addEventListener('input', function (e) { var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-apvx')) pushValue(+t.getAttribute('data-apvx'), t.value); });
        ex.addEventListener('focusin', function (e) { var t = e.target; if (t && t.hasAttribute && t.hasAttribute('data-apvx')) srcLine(+t.getAttribute('data-apvx')); });
    }

    var _last = null;
    function updateNote() {
        var note = document.getElementById('apvdoc-note'); if (!note || !_last) return;
        var rows = rowsNow(), changed = rows.filter(isChanged).length;
        note.innerHTML = '<span style="background:#fff3bf; outline:1px solid #f0b400; padding:0 4px;">' + T('노랑', 'yellow') + '</span> ' + T('= 원본과 달라지는 칸 · ', '= changed · ')
            + '<span style="outline:1px dashed #e6a817; padding:0 4px;">' + T('점선', 'dashed') + '</span> ' + T('= 사람이 적을 칸 · ', '= to fill · ')
            + T('칸을 누르면 그 자리에서 고칩니다(Enter = 다음 칸). ', 'Click a field to edit (Enter = next). ')
            + T('달라지는 칸 ', 'changed ') + '<b>' + changed + '</b>' + T('개 / 전체 ', ' of ') + rows.length
            + T(' · 결재선·서명은 지난 문서 것이고 새 기안에서 다시 정해집니다.', ' · approval line is from the old doc.')
            + (_last.miss.length ? '<br><span style="color:#b1432f;">⚠️ ' + T('문서 안에서 자리를 못 찾은 바뀐 칸: ', 'not placed: ') + esc(_last.miss.join(', ')) + T(' — 아래에서 고치세요', '') + '</span>' : '');
    }

    async function render() {
        var p = window._apvPending; if (!p) return;
        var id = String(p.docId || (p.src && (p.src.docId || (p.src.meta || {}).id)) || '');
        var note = document.getElementById('apvdoc-note');
        var fail = function (msg) {
            _docOk = false; moveFooter(false); syncTableVisible();
            // 두 창이 같은 자리(여백 맞춤)라 표 창을 위로 — 이유 글은 뒤에 가리니 토스트로 한 번
            // (문서 창이 막 열린 순간이면 js/19 '열림 감지'가 문서 창을 다시 올리므로 그 뒤에)
            setTimeout(function () { if (window._apvPending === p && !_docOk && window.bringModalToFront) window.bringModalToFront('apv-overlay'); }, 80);
            if (!p._docFailTold) { p._docFailTold = true; if (window.showToast) window.showToast(msg, 'warning'); }
            note.textContent = msg;
            var sr = shadow(); if (sr) sr.innerHTML = '';
            document.getElementById('apvdoc-extra').innerHTML = '';
        };
        if (!/^\d+$/.test(id)) { fail(T('⚠️ 틀 문서 id 를 몰라 문서 모양을 그릴 수 없습니다 — 표 창으로 작성해 주세요.', 'No document id — use the table window.')); return; }
        if (!_html[id]) {
            note.textContent = '⏳ ' + T('틀 문서 모양을 받는 중…', 'Loading the document…');
            try {
                var res = await fetch(BACKEND + '/gw/approval/body-html?docId=' + id);
                var j = await res.json();
                if (!j || !j.ok || !j.html) throw new Error((j && j.message) || T('본문 없음', 'no body'));
                _html[id] = j.html;
            } catch (e) {
                fail('⚠️ ' + T('문서 모양을 받지 못했습니다(', 'Could not load (') + (e && e.message || e) + T(') — 표 창으로 작성해 주세요. 백엔드를 재시작하지 않았으면 이 기능이 아직 없습니다.', ') — use the table window.'));
                return;
            }
        }
        if (window._apvPending !== p) return;   // 기다리는 동안 닫혔거나 다른 기안
        var rows = rowsNow();
        var b = build(_html[id], rows);
        _last = b;
        var sr = shadow();
        sr.innerHTML = '<style>' + CSS + '</style><div class="apvd-root">' + b.body + '</div>';
        sr.querySelectorAll('[data-apvi]').forEach(function (el) { el.setAttribute('contenteditable', 'plaintext-only'); el.setAttribute('spellcheck', 'false'); el.tabIndex = 0; });
        document.getElementById('apvdoc-extra').innerHTML = extraHtml(rows, b);
        _docOk = true;
        moveFooter(true);
        syncTableVisible();
        updateNote();
    }
    // 고치는 중(문서 칸에 커서)이면 통째로 다시 그리지 않는다 — 커서가 날아간다
    function editingInDoc() {
        var sr = document.getElementById('apvdoc-doc'); sr = sr && sr.shadowRoot;
        var a = sr && sr.activeElement;
        var ex = document.activeElement;
        return !!(a && a.hasAttribute && a.hasAttribute('data-apvi')) || !!(ex && ex.hasAttribute && ex.hasAttribute('data-apvx'));
    }
    function schedule() {
        clearTimeout(_timer);
        _timer = setTimeout(function () { if (editingInDoc()) { schedule(); return; } render(); }, 250);
    }

    window.apvDocViewOpen = function () {
        var p = window._apvPending; if (!p) return;
        var ov = ensureBox();
        ov.style.display = 'flex';
        _showTable = false;
        document.getElementById('apvdoc-title').textContent = (p.asIs ? '📜 ' + T('그대로 복사 — ', 'Copy as-is — ') : '📝 ' + T('기안 작성 — ', 'Compose draft — ')) + (p.form || '') + T(' (틀 ', ' (from ') + (p.docNum || ('id:' + p.docId)) + ')';
        var srcBox = document.getElementById('apvdoc-src'); if (srcBox) srcBox.style.display = 'none';
        if (window.bringModalToFront) { try { window.bringModalToFront('apvdoc-overlay'); } catch (e) { /* 무시 */ } }
        render();
        // 표 창 아래 본문이 다시 그려지면(실행 루프가 값을 고친 뒤 등) 따라간다
        var body = document.getElementById('apv-body');
        if (body && !body._apvDocObs) {
            body._apvDocObs = new MutationObserver(function () { var o = document.getElementById('apvdoc-overlay'); if (o && o.style.display !== 'none') schedule(); });
            body._apvDocObs.observe(body, { childList: true });
        }
    };
    window.apvDocViewClose = function () {
        var o = document.getElementById('apvdoc-overlay'); if (o) o.style.display = 'none';
        moveFooter(false); _docOk = false; _showTable = false;
    };

    // 표 창(js/47)에서 값을 고치면 문서 모양도 따라간다(문서에서 고친 건 이미 보이므로 다시 그리지 않는다)
    document.addEventListener('input', function (e) {
        var t = e.target; if (!t || !/^apv-v-\d+$/.test(t.id || '') || _fromDoc) return;
        var o = document.getElementById('apvdoc-overlay'); if (!o || o.style.display === 'none') return;
        schedule();
    }, true);

    // 기안 미리보기가 열리면 문서 창을 주 창으로 연다 + 표 창 머리에 '📄 문서로 보기' 단추
    function install() {
        var orig = window.apvComposeFrom;
        if (typeof orig !== 'function' || orig._docviewWrapped) return false;
        window.apvComposeFrom = async function () {
            var r = await orig.apply(this, arguments);
            if (window._apvPending && document.getElementById('apv-box')) {
                var head = document.getElementById('apv-head');
                if (head && !document.getElementById('apv-docview-btn')) {
                    var b = document.createElement('button');
                    b.id = 'apv-docview-btn'; b.className = 'concept-add-row-btn';
                    b.textContent = '📄 ' + T('문서로 보기', 'As document');
                    b.title = T('기안 문서와 똑같은 모양으로 보고 고치기', 'Show and edit as the real document');
                    b.style.marginLeft = 'auto';
                    b.onclick = function (ev) { ev.stopPropagation(); _showTable = false; syncTableVisible(); window.apvDocViewOpen(); };
                    head.insertBefore(b, head.lastElementChild);
                }
                window.apvDocViewOpen();
            }
            return r;
        };
        window.apvComposeFrom._docviewWrapped = true;
        var oc = window._apvClose;
        if (typeof oc === 'function' && !oc._docviewWrapped) { window._apvClose = function () { window.apvDocViewClose(); return oc.apply(this, arguments); }; window._apvClose._docviewWrapped = true; }
        return true;
    }
    (function tryInstall(n) { if (install() || n <= 0) return; setTimeout(function () { tryInstall(n - 1); }, 500); })(20);
    window._apvDocViewBuild = build;   // 하네스용
})();
