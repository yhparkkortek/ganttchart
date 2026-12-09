/* ============================================================================
   📄 js/105-approval-docview.js — 기안 초안을 "그룹웨어 문서와 똑같은 모양" 으로 보여 준다 (2026-12-09 사용자 요청)

   왜: 기안 작성 미리보기(js/47)는 칸·값·출처 **표**라, 실제 결재 문서에서 어디가 어떻게 바뀌는지 머릿속으로 맞춰야 했다.
       사용자: "문서처럼 기안과 똑같은 초안을 모달로 보여줘야 직관적일 듯".
   어떻게(읽기만, AI 0회):
     ① 틀로 쓴 지난 문서의 **그려진 HTML 그대로**를 받는다(`/gw/approval/body-html` — 그룹웨어 탭을 옮기지 않는다)
     ② 입력칸 자리(span[data-id=editorForm_N])는 같은 줄 왼쪽 라벨 칸(td.subjectColumn)으로 칸 이름을 알아내고,
        본문 표 칸은 "왼쪽 칸 = 라벨 · 이 칸 = 지난 값" 으로 자리를 찾아, js/47 표의 **지금 값**을 넣는다
     ③ 바뀌는 칸은 노랑 · 비우는 칸은 점선 · 그대로인 칸은 손대지 않음 — 마우스를 올리면 출처
     ④ 표(js/47)에서 값을 고치면 문서 모양도 바로 따라 바뀐다 · 문서번호·작성일·작성자는 새 기안 값으로, 결재선은 지난 문서 것이라고 적는다
   ⚠️ 이 창은 **보기 전용**이다 — 고치기·임시저장은 그대로 js/47 표에서. 문서 HTML 은 sandbox iframe(스크립트 없음)에 그린다.
   끄기 gantt_apv_docview_off=1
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

    var CSS = 'body{font-family:"Malgun Gothic",sans-serif;font-size:12px;color:#222;margin:14px;background:#fff}'
        + 'table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #9aa4ae;padding:4px 6px;vertical-align:middle}'
        + '.subjectColumn,td.subjectColumn{background:#f1f3f5;font-weight:600;white-space:nowrap}'
        + 'img{max-width:100%}'
        + '.apvd-chg{background:#fff3bf!important;outline:2px solid #f0b400;outline-offset:-1px;font-weight:700}'
        + '.apvd-blank{background:#fffdf5!important;outline:2px dashed #e6a817;outline-offset:-1px;color:#b07d00}'
        + '.apvd-sys{background:#eef3ff!important;color:#2f5aa8}'
        + '.apvd-same{}'
        + '.apvd-line{opacity:.35;filter:grayscale(1)}';

    function rowsNow() {
        var p = window._apvPending; if (!p) return [];
        return (p.rows || []).map(function (r, i) {
            var inp = document.getElementById('apv-v-' + i);
            var v = inp ? inp.value : r.value;
            return { label: r.label, srcValue: r.srcValue, value: v, from: r.from, kind: r.kind, isSubject: r.isSubject, isBody: r.isBody };
        });
    }
    // 같은 줄에서 이 칸 바로 앞(왼쪽)의 라벨 칸 글자
    function labelOf(td) {
        var x = td && td.previousElementSibling;
        while (x) { if (/subjectColumn/.test(x.className || '') || x.tagName === 'TH') return x.textContent; x = x.previousElementSibling; }
        return '';
    }
    function mark(el, r) {
        var v = String(r.value == null ? '' : r.value), changed = v !== String(r.srcValue == null ? '' : r.srcValue);
        el.textContent = v || (r.kind === 'blank' ? T('(사람이 적을 칸)', '(to fill)') : '');
        el.className = (el.className || '').replace(/\bapvd-\w+/g, '') + (r.kind === 'blank' && !v ? ' apvd-blank' : changed ? ' apvd-chg' : ' apvd-same');
        el.setAttribute('title', (changed ? T('바뀜: ', 'changed: ') + (r.srcValue || '(빈 칸)') + ' → ' + (v || '(빈 칸)') + '\n' : '') + T('출처: ', 'source: ') + (r.from || ''));
        return changed;
    }
    function build(html, rows) {
        var doc = new DOMParser().parseFromString('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>' + html + '</body></html>', 'text/html');
        doc.querySelectorAll('script,iframe,object,embed,link,meta[http-equiv]').forEach(function (x) { x.remove(); });
        doc.querySelectorAll('*').forEach(function (x) { Array.prototype.slice.call(x.attributes).forEach(function (a) { if (/^on/i.test(a.name)) x.removeAttribute(a.name); }); });
        var used = new Set(), placed = 0, changed = 0, miss = [];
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
        rows.forEach(function (r) {
            if (r.isSubject) {
                var sj = doc.querySelector('[data-dsl^="{{text:subject"]');
                if (sj) { if (mark(sj, r)) changed++; placed++; } else miss.push(r.label);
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
            if (!el) { if (String(r.value || '') !== String(r.srcValue || '')) miss.push(r.label); return; }
            used.add(el); placed++;
            if (mark(el, r)) changed++;
        });
        var out = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + CSS + '</style></head><body>' + doc.body.innerHTML + '</body></html>';
        return { html: out, placed: placed, changed: changed, miss: miss };
    }

    function ensureBox() {
        var ov = document.getElementById('apvdoc-overlay');
        if (ov) return ov;
        ov = document.createElement('div');
        ov.id = 'apvdoc-overlay';
        ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9420; pointer-events:none;';
        ov.innerHTML = '<div id="apvdoc-box" style="pointer-events:all; position:fixed; left:2%; top:4%; width:min(880px,58vw); height:88vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.2); overflow:hidden; min-width:420px; min-height:300px;">'
            + '<div id="apvdoc-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:13px 18px; cursor:grab; user-select:none; font-weight:bold; font-size:13px;"><span id="apvdoc-title"></span>'
            + '<button onclick="window.apvDocViewClose()" title="' + T('닫기', 'Close') + '" style="width:28px; height:28px; font-size:16px; border:none; background:transparent; cursor:pointer;">✕</button></div>'
            + '<div id="apvdoc-note" style="flex-shrink:0; padding:6px 18px; font-size:11.5px; color:#555; border-bottom:1px solid var(--ui-cell-line,#dde3ea);"></div>'
            + '<iframe id="apvdoc-frame" sandbox="" style="flex:1; min-height:0; width:100%; border:0; background:#fff;"></iframe></div>';
        document.body.appendChild(ov);
        if (window._makeDraggable) { try { window._makeDraggable('apvdoc-box', 'apvdoc-drag'); } catch (e) { /* 드래그 실패가 보기를 막지 않게 */ } }
        if (window._bindClickToFront) { try { window._bindClickToFront('apvdoc-box'); } catch (e) { /* 〃 */ } }
        return ov;
    }

    async function render() {
        var p = window._apvPending; if (!p) return;
        var id = String(p.docId || (p.src && (p.src.docId || (p.src.meta || {}).id)) || '');
        var note = document.getElementById('apvdoc-note'), fr = document.getElementById('apvdoc-frame');
        if (!/^\d+$/.test(id)) { note.textContent = T('⚠️ 틀 문서 id 를 몰라 문서 모양을 그릴 수 없습니다 — 오른쪽 표로 확인해 주세요.', 'No document id.'); return; }
        if (!_html[id]) {
            note.textContent = '⏳ ' + T('틀 문서 모양을 받는 중…', 'Loading the document…');
            try {
                var res = await fetch(BACKEND + '/gw/approval/body-html?docId=' + id);
                var j = await res.json();
                if (!j || !j.ok || !j.html) throw new Error((j && j.message) || T('본문 없음', 'no body'));
                _html[id] = j.html;
            } catch (e) {
                note.textContent = '⚠️ ' + T('문서 모양을 받지 못했습니다(', 'Could not load (') + (e && e.message || e) + T(') — 백엔드를 재시작하지 않았으면 이 기능이 아직 없습니다. 오른쪽 표로 확인해 주세요.', ').');
                return;
            }
        }
        var b = build(_html[id], rowsNow());
        fr.srcdoc = b.html;
        note.innerHTML = '<span style="background:#fff3bf; outline:1px solid #f0b400; padding:0 4px;">' + T('노랑', 'yellow') + '</span> ' + T('= 앱 값으로 바뀌는 칸 ', '= changed ') + b.changed + T('개 · ', ' · ')
            + '<span style="outline:1px dashed #e6a817; padding:0 4px;">' + T('점선', 'dashed') + '</span> ' + T('= 사람이 적을 칸 · ', '= to fill · ')
            + T('나머지는 지난 문서 그대로. 결재선·서명은 지난 문서 것이고 새 기안에서 다시 정해집니다. 고치기·임시저장은 표 창에서.', 'Approval line is from the old doc. Edit and save in the table window.')
            + (b.miss.length ? '<br><span style="color:#b1432f;">⚠️ ' + T('문서 안에서 자리를 못 찾은 바뀐 칸: ', 'not placed: ') + esc(b.miss.join(', ')) + T(' — 표 창에서 확인', '') + '</span>' : '');
    }

    window.apvDocViewOpen = function () {
        var p = window._apvPending; if (!p) return;
        var ov = ensureBox();
        ov.style.display = 'flex';
        document.getElementById('apvdoc-title').textContent = '📄 ' + T('초안 — 문서 모양 · ', 'Draft as document · ') + (p.form || '') + T(' (틀 ', ' (from ') + (p.docNum || ('id:' + p.docId)) + ')';
        if (window.bringModalToFront) { try { window.bringModalToFront('apvdoc-box'); } catch (e) { /* 무시 */ } }
        render();
    };
    window.apvDocViewClose = function () { var o = document.getElementById('apvdoc-overlay'); if (o) o.style.display = 'none'; };

    // 표 창(js/47)에서 값을 고치면 문서 모양도 따라간다
    document.addEventListener('input', function (e) {
        var t = e.target; if (!t || !/^apv-v-\d+$/.test(t.id || '')) return;
        var o = document.getElementById('apvdoc-overlay'); if (!o || o.style.display === 'none') return;
        clearTimeout(_timer); _timer = setTimeout(render, 250);
    }, true);

    // 기안 미리보기가 열리면 문서 모양도 같이 연다 + 표 창 머리에 '📄 문서 모양' 단추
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
                    b.textContent = '📄 ' + T('문서 모양', 'As document');
                    b.title = T('기안 문서와 똑같은 모양으로 보기', 'Show as the real document');
                    b.style.marginLeft = 'auto';
                    b.onclick = function (ev) { ev.stopPropagation(); window.apvDocViewOpen(); };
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
