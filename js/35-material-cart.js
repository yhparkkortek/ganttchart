/* ════════════════════════════════════════════════════════════════════
   🧺 자재 보관함 (Material Cart) — 2026-10-02, 사용자 요청
   설계 기록: docs/sap-lookup.md "자재청구/자재입고 청구서" 절

   목적: 자재를 **여러 번 검색해 가며 담아 두었다가**, 모아서 한 번에
   MB21 예약(계정대체 청구서)을 만든다. 최종 산출물은 ZMM019 PDF.

   ⚠️ 이름 주의 — Phase 1의 "업무 보관함"(js/14c-task-inbox.js)과 **다른 물건**이다.
      그쪽은 메일→업무 스테이징, 이쪽은 SAP 자재 청구용 장바구니.

   담는 곳: 자재 선택 칩 팝업(js/04g `_sapSelectMaterial`)의 "🧺 담기".
   꺼내는 곳: 화면 우하단 칩 — 담긴 게 있을 때만 "📤 자재청구(951)/📥 자재입고(907)"가 뜬다.

   데이터는 전부 js/32: SAP_MOVEMENT_TYPES(이동유형 84종) · SAP_STORAGE_LOCATIONS ·
   SAP_RESERVATION_PURPOSES(목적) · SAP_COST_CENTERS · SAP_PLANT_FIXED · SAP_RESERVATION_MAX_ITEMS.
   저장: localStorage(기기 로컬). STORAGE_REGISTRY(js/34)에 등록되어 🧹 정리 대상.
   ════════════════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    var API = 'http://127.0.0.1:5000';
    var ITEMS_KEY = 'gantt_matcart_items_v1';
    // 💡 사유 예시 — placeholder로 보이고, 빈 칸에서 → 를 누르면 그대로 채워진다(사용자 요청 형식).
    var REASON_EXAMPLE = 'PS00/RD00/LNW>STELLAR32>PROTO B 샘플 (US)';
    var HDR_KEY   = 'gantt_matcart_hdr_v1';

    function T(ko, en) { return window._t ? window._t(ko, en) : ko; }
    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function plant() { return window.SAP_PLANT_FIXED || '1000'; }

    // 🔍 [2026-10-02] 프로젝트 코드 조회 결과는 **다시 조회하기 전까지 그대로 둔다**.
    //    예전엔 코드를 고르면 _mcHdrChange→render가 돌면서 목록이 사라져, 다른 코드를
    //    보려면 매번 돋보기를 다시 눌러야 했다(사용자 지적). 그래서 render 바깥에 보관한다.
    var orderResultsHtml = '';

    // 💡 [2026-10-02] 사유(텍스트) 입력 도우미 — 빈 칸에서 → (오른쪽 방향키)를 누르면
    //    예시(placeholder)가 그대로 채워진다. 셸 자동완성과 같은 감각.
    window._mcHintKey = function (ev, el) {
        if (!ev || ev.key !== 'ArrowRight' || !el) return;
        if (String(el.value || '').length) return;              // 이미 쓴 글자가 있으면 커서 이동 그대로
        ev.preventDefault();
        el.value = el.placeholder || '';
        if (el.onchange) el.onchange();
    };

    // ── 저장소 ────────────────────────────────────────────────────────
    function load(key, dflt) {
        try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? dflt : v; }
        catch (e) { return dflt; }
    }
    function save(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); return true; }
        catch (e) {
            console.warn('[자재 보관함] 저장 실패:', e && e.message);
            if (window.showToast) window.showToast(T('자재 보관함 저장 실패 — 저장 공간을 확인해주세요(🧹).', 'Cart save failed — check storage (🧹).'), 'error');
            return false;
        }
    }
    // 🆔 [2026-12-15] 줄마다 id — 같은 자재를 수량·사유만 바꿔 여러 줄 담을 수 있어 자재번호로는 줄을 못 집는다.
    var _idSeq = 0;
    function newId() { return 'mc' + Date.now().toString(36) + (++_idSeq).toString(36); }
    function items() {
        var a = load(ITEMS_KEY, []);
        if (!Array.isArray(a)) return [];
        var fixed = false;
        a.forEach(function (x) { if (x && !x.id) { x.id = newId(); fixed = true; } });   // 옛 줄엔 id 가 없다
        if (fixed) save(ITEMS_KEY, a);
        return a;
    }
    function setItems(a) { save(ITEMS_KEY, a); refreshChip(); }

    function hdr() {
        var h = load(HDR_KEY, {}) || {};
        if (!h.bwart) h.bwart = '951';
        // 자재 수령인은 접속자 이름으로 자동 — 사람이 고쳤으면(h.wempfEdited) 건드리지 않는다
        if (!h.wempfEdited) h.wempf = window.currentUserName || h.wempf || '';
        return h;
    }
    function setHdr(h) { save(HDR_KEY, h); }

    /** 이동유형의 기본 저장위치 — 코드가 아니라 js/32 카탈로그(데이터)에서 읽는다. */
    window._mcDefaultLgort = function (bwart) {
        var list = window.SAP_MB21_MOVEMENT_TYPES || [];
        for (var i = 0; i < list.length; i++) {
            if (String(list[i].bwart) === String(bwart)) return list[i].defaultLgort || '';
        }
        return '';
    };
    function mvLabel(code) {
        var list = window.SAP_MOVEMENT_TYPES || [];
        for (var i = 0; i < list.length; i++) if (list[i].code === String(code)) return list[i].label;
        return String(code);
    }

    // ── 공개 API ──────────────────────────────────────────────────────
    window._mcAdd = function (matnr, maktx, opts) {
        matnr = String(matnr || '').trim();
        if (!matnr) return false;
        opts = opts || {};
        var qty = Number(opts.qty);
        if (!isFinite(qty) || qty <= 0) qty = 1;
        // 같은 자재가 이미 있어도 **새 줄**로 담는다(2026-12-15 사용자 요청 — 수량·사유가 다른 건을 따로 청구).
        var list = items();
        list.push({ id: newId(), matnr: matnr, maktx: String(maktx || ''), qty: qty,
                    unit: String(opts.unit || 'EA'), sgtxt: '', addedAt: Date.now() });
        setItems(list);
        if (window.showToast) {
            window.showToast('🧺 ' + T('자재 보관함에 담았습니다: ', 'Added to cart: ') + matnr
                + ' (' + T('총 ', 'total ') + list.length + T('건)', ' items)'), 'success');
        }
        var m = document.getElementById('matcart-modal');
        if (m && m.style.display !== 'none') render();
        return true;
    };
    window._mcRemove = function (id) {
        setItems(items().filter(function (x) { return x.id !== String(id); }));
        render();
    };
    /** 같은 자재로 바로 아래에 한 줄 더 — 사유는 비워 둔다(줄마다 다르게 적으려고 늘리는 것이다). */
    window._mcDuplicate = function (id) {
        var list = items();
        for (var i = 0; i < list.length; i++) {
            if (list[i].id !== String(id)) continue;
            var c = { id: newId(), matnr: list[i].matnr, maktx: list[i].maktx, qty: 1,
                      unit: list[i].unit || 'EA', sgtxt: '', addedAt: Date.now() };
            list.splice(i + 1, 0, c);
            setItems(list); render();
            return c.id;
        }
        return '';
    };
    window._mcMove = function (id, d) {
        var list = items(), i = list.findIndex(function (x) { return x.id === String(id); });
        if (i < 0 || i + d < 0 || i + d >= list.length) return;
        var t = list[i]; list[i] = list[i + d]; list[i + d] = t;
        setItems(list); render();
    };
    // No. 칸 ↑↓＋− — 앱 공용 행 조작 팝업(js/22h `_rowOpsOpen`)
    function noCell(id) { return document.querySelector('#matcart-body [data-mc-no="' + id + '"]'); }
    function rowOpsOf(id) {
        var list = items(), i = list.findIndex(function (x) { return x.id === id; });
        return {
            up:   i > 0 ? function () { window._mcMove(id, -1); return noCell(id); } : null,
            down: i >= 0 && i < list.length - 1 ? function () { window._mcMove(id, 1); return noCell(id); } : null,
            add:  function () { window._mcDuplicate(id); return null; },
            del:  function () { window._mcRemove(id); return null; },
            refresh: function () { return rowOpsOf(id); }
        };
    }
    window._mcRowOps = function (el) {
        if (window._rowOpsOpen) window._rowOpsOpen(el, rowOpsOf(el.getAttribute('data-mc-no')));
        var p = document.getElementById('row-ops-popup');
        if (p && p.style.display !== 'none') p.style.zIndex = '99999';
    };
    window._mcSetField = function (id, field, value) {
        var list = items();
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === String(id)) {
                if (field === 'qty') {
                    var n = Number(value);
                    list[i].qty = (isFinite(n) && n > 0) ? n : 1;
                } else { list[i][field] = String(value || ''); }
                delete list[i].doneRs;      // 내용을 고쳤으면 이미 청구한 줄이 아니라 새 건이다
                break;
            }
        }
        setItems(list);
    };
    /** 📂 청구서 PDF가 저장된 폴더를 탐색기로 연다.
     *  [2026-10-02 사용자 요청] 출력이 끝나면 바로 파일을 보고 싶다 — 경로를 눈으로 읽고
     *  탐색기에 직접 쳐 넣는 수고를 없앤다. 경로는 백엔드가 돌려준 pdfPath에서 뽑되
     *  (브릿지가 폴더를 바꿔도 버튼이 따라온다) 없으면 기본 폴더로 떨어진다. */
    var MC_PDF_DIR = 'C:\\SAP_DMS\\계정대체청구서';
    function pdfFolderOf(path) {
        if (!path) return MC_PDF_DIR;
        var m = String(path).replace(/[/\\][^/\\]+$/, '');
        return m || MC_PDF_DIR;
    }
    function openFolderBtn(folder) {
        return '<button onclick="fetch(\'http://127.0.0.1:5000/sap-open-folder?path='
            + encodeURIComponent(folder) + '\').catch(function(){});"'
            + ' style="margin:3px 5px 0 0; padding:4px 11px; background:#eef4fd; color:#1971c2;'
            + ' border:1px solid #a5c8f0; border-radius:5px; font-size:11.5px; cursor:pointer;">'
            + '📂 ' + T('저장 폴더 열기', 'Open folder') + '</button>';
    }
    /** 🖨 출력에 **실패한** 예약만 재시도 버튼으로. 성공분엔 달지 않는다(중복 출력 방지). */
    function retryBtns(failedList) {
        return (failedList || []).map(function (f) {
            var rs = String(f).split(':')[0].trim();
            return '<button onclick="window._mcPrint(\'' + rs + '\')" style="margin:3px 5px 0 0; padding:4px 11px;'
                + ' background:#fdeceb; color:#a3281c; border:1px solid #f0b3ad; border-radius:5px;'
                + ' font-size:11.5px; cursor:pointer;">🖨 ' + rs + ' ' + T('다시 출력', 'Re-print') + '</button>';
        }).join('');
    }

    window._mcClear = function () {
        if (!items().length) return;
        if (!confirm(T('자재 보관함을 비울까요? 담아둔 항목이 모두 사라집니다.', 'Empty the cart? All staged items will be removed.'))) return;
        setItems([]); render();
    };
    window._mcCount = function () { return items().length; };
    window._mcList  = function () { return items(); };
    /** 공통 입력값 스냅샷(읽기 전용) — "지금 보관함이 뭘 보내려 하는지" 콘솔에서 바로 확인용.
     *  수령인 자동기입처럼 저장 전에만 존재하는 기본값도 여기서 그대로 보인다. */
    window._mcHdr   = function () { var h = hdr(); return JSON.parse(JSON.stringify(h)); };

    // ── 🖱 [2026-11-05 요청] 칩을 **마우스로 잡아 옮긴다** ──────────────────
    //  자리는 이 PC 에 기억한다(화면이 저마다 다르고, 칩이 가리는 것도 사람마다 다르다).
    //  ⚠️ 누르기와 끌기를 **갈라야 한다** — 안 가르면 놓는 순간 click 이 따라 들어와 모달이
    //     같이 열린다. 5px 넘게 움직였을 때만 드래그로 보고, 그때는 그 다음 click 한 번을 삼킨다.
    //  ⚠️ 옮길 땐 **left/top 으로 바꿔 쓴다** — 칩은 원래 right/bottom 기준이라 그대로 더하면
    //     마우스와 **반대로** 움직인다.
    //  ⚠️ 창을 줄이면 저장해 둔 자리가 화면 밖일 수 있다 → 쓸 때마다 화면 안으로 되돌린다.
    var CHIP_POS_KEY = 'matcart_chip_pos_v1';

    function chipPos() {
        try {
            var o = JSON.parse(localStorage.getItem(CHIP_POS_KEY) || 'null');
            return (o && isFinite(o.left) && isFinite(o.top)) ? o : null;
        } catch (e) { return null; }
    }

    function clampChip(bar) {
        var p = chipPos();
        if (!p) return;                       // 한 번도 안 옮겼으면 원래 자리(right/bottom) 그대로
        var w = bar.offsetWidth || 130, h = bar.offsetHeight || 34;
        var l = Math.max(4, Math.min(p.left, (window.innerWidth || 1200) - w - 4));
        var tp = Math.max(4, Math.min(p.top, (window.innerHeight || 800) - h - 4));
        bar.style.left = l + 'px';
        bar.style.top = tp + 'px';
        bar.style.right = 'auto';
        bar.style.bottom = 'auto';
    }

    function makeChipDraggable(bar) {
        if (bar._mcDragBound) return;         // innerHTML 은 매번 갈지만 bar 자신은 그대로다
        bar._mcDragBound = true;
        bar.addEventListener('mousedown', function (e) {
            if (e.button !== 0) return;
            var r = bar.getBoundingClientRect();
            var dx = e.clientX - r.left, dy = e.clientY - r.top, moved = false;
            function mv(ev) {
                if (!moved && Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 5) return;
                moved = true;
                bar.style.left = (ev.clientX - dx) + 'px';
                bar.style.top = (ev.clientY - dy) + 'px';
                bar.style.right = 'auto';
                bar.style.bottom = 'auto';
                ev.preventDefault();          // 끄는 동안 글자가 선택되지 않게
            }
            function up() {
                document.removeEventListener('mousemove', mv, true);
                document.removeEventListener('mouseup', up, true);
                if (!moved) return;           // 그냥 누른 것 — 모달이 열려야 한다
                try {
                    localStorage.setItem(CHIP_POS_KEY, JSON.stringify({
                        left: parseFloat(bar.style.left) || 0,
                        top: parseFloat(bar.style.top) || 0
                    }));
                } catch (e2) { /* 저장 공간이 꽉 차도 옮기는 것 자체는 되게 둔다 */ }
                document.addEventListener('click', function swallow(ev2) {
                    ev2.stopPropagation();
                    ev2.preventDefault();
                    document.removeEventListener('click', swallow, true);
                }, true);
            }
            document.addEventListener('mousemove', mv, true);
            document.addEventListener('mouseup', up, true);
        });
        window.addEventListener('resize', function () { clampChip(bar); });
    }

    // ── 우하단 칩 — 담긴 게 있을 때만 "자재청구/자재입고"가 활성화된다 ──
    function refreshChip() {
        var n = items().length;
        var bar = document.getElementById('matcart-chipbar');
        if (!n) { if (bar) bar.style.display = 'none'; return; }
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'matcart-chipbar';
            // z-index: 창(10000~)·하단 바(99999)보다 위 — 늘 보이게(2026-12-17 사용자 요청, 전엔 9000 이라 하단 칩에 가렸다)
            bar.style.cssText = 'position:fixed; right:18px; bottom:76px; z-index:100000; display:flex; gap:6px;';
            document.body.appendChild(bar);
        }
        bar.style.display = 'flex';
        makeChipDraggable(bar);
        clampChip(bar);
        // [2026-10-02 사용자 요청] 자재청구/자재입고 칩은 뺐다 — 이동유형은 모달 안 드롭다운(84종)에서
        //   고르면 되고, 칩이 둘 더 있으면 같은 선택을 두 군데서 하게 돼 헷갈린다.
        bar.innerHTML =
            '<button onclick="window._mcOpen()" style="padding:7px 13px; background:#fff3e0;'
            + ' border:1px solid #e8b974; border-radius:20px; cursor:pointer; font-size:12.5px;'
            + ' font-weight:bold; color:#8a5a12; box-shadow:0 2px 8px rgba(0,0,0,.18);"'
            + ' title="' + T('끌어서 자리를 옮길 수 있습니다',
                             'Drag to move') + '"'
            + ' onmouseover="this.style.filter=\'brightness(.96)\'" onmouseout="this.style.filter=\'\'">'
            + '🧺 ' + T('자재 보관함 ', 'Cart ') + n + T('건', '') + '</button>';
    }
    window._mcRefreshChip = refreshChip;

    // ── 모달 (docs/ui-conventions.md 패턴: 투명 래퍼 + 내부 박스) ──────
    window._mcOpen = function () {
        var wrap = document.getElementById('matcart-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'matcart-modal';
            wrap.style.cssText = 'display:none; position:fixed; inset:0; z-index:9300; pointer-events:none; background:none;';
            wrap.innerHTML =
                '<div id="matcart-box" style="pointer-events:all; position:fixed; left:50%; top:52%;'
                + ' transform:translate(-50%,-50%); width:min(820px,94vw); height:min(640px,86vh);'
                + ' background:#fff; box-shadow:0 8px 30px rgba(0,0,0,.3); resize:both; overflow:hidden;'
                + ' border-radius:10px; min-width:460px; min-height:420px; display:flex; flex-direction:column;">'
                // 헤더 — AI/SAP 계열이라 하늘색(ui-conventions.md)
                + '<div id="matcart-drag" style="padding:10px 14px; background:#e7f3ff;'
                + ' border-bottom:1px solid #a5c8f0; color:#1971c2; cursor:grab; display:flex;'
                + ' align-items:center; gap:8px; flex:0 0 auto;">'
                + '<strong style="font-size:14px;">🧺 <span id="matcart-title">' + T('자재 보관함', 'Material Cart') + '</span></strong>'
                + '<span id="matcart-count" style="font-size:12px; opacity:.8;"></span>'
                + '<span style="flex:1;"></span>'
                + '<button onclick="document.getElementById(\'matcart-modal\').style.display=\'none\'"'
                + ' onmouseover="this.style.filter=\'brightness(.93)\'" onmouseout="this.style.filter=\'\'"'
                + ' style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
                + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer;'
                + ' width:28px; height:28px;">✕</button>'
                + '</div>'
                + '<div id="matcart-body" style="overflow:auto; flex:1 1 auto; padding:13px 15px;"></div>'
                + '<div id="matcart-status" style="display:none; padding:8px 15px; border-top:1px solid #eee;'
                + ' font-size:12px; background:#f7f9fc; flex:0 0 auto; max-height:150px; overflow:auto;"></div>'
                + '<div style="padding:9px 15px; border-top:1px solid #eee; display:flex; gap:8px; flex:0 0 auto;">'
                + '<button onclick="window._mcClear()" onmouseover="this.style.filter=\'brightness(.95)\'" onmouseout="this.style.filter=\'\'"'
                + ' style="padding:8px 14px; background:#fdecea; color:#a3281c; border:1px solid #f0b4ad;'
                + ' border-radius:6px; font-size:12px; cursor:pointer;">🗑️ ' + T('비우기', 'Empty') + '</button>'
                + '<span style="flex:1;"></span>'
                + '<button id="matcart-submit" onclick="window._mcSubmit()" onmouseover="this.style.filter=\'brightness(.95)\'" onmouseout="this.style.filter=\'\'"'
                + ' style="padding:8px 18px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0;'
                + ' border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;">📜 '
                + T('청구서 만들기', 'Create reservation') + '</button>'
                + '</div></div>';
            document.body.appendChild(wrap);
            if (window._makeDraggable) window._makeDraggable('matcart-box', 'matcart-drag');
            if (window._bindClickToFront) window._bindClickToFront('matcart-modal');
        }
        render();
        wrap.style.display = 'block';
        if (window.bringModalToFront) window.bringModalToFront('matcart-modal');
    };

    /** 보관함 모달 안 상태줄 — 채팅창이 닫혀 있어도 진행/결과가 보이게 한다.
     *  (예전엔 결과와 🖨 버튼을 채팅 히스토리에만 넣어서, 보관함에서 작업하던 사람은
     *   "MB21까지 하고 멈춘 것"처럼 보였다 — 2026-10-02 제보) */
    function status(html, keep) {
        var el = document.getElementById('matcart-status');
        if (!el) return;
        el.style.display = html ? 'block' : 'none';
        el.innerHTML = keep ? (el.innerHTML + html) : html;
        el.scrollTop = el.scrollHeight;
    }
    window._mcStatus = status;

    function optsOf(rows, sel, codeKey, labelKey) {
        return (rows || []).map(function (r) {
            var code = r[codeKey || 'code'];
            var lab = window._currentLang === 'en' ? (r[(labelKey || 'label') + 'En'] || r[labelKey || 'label']) : r[labelKey || 'label'];
            return '<option value="' + esc(code) + '"' + (String(sel) === String(code) ? ' selected' : '') + '>'
                + esc(code + ' — ' + lab) + '</option>';
        }).join('');
    }
    /** YYYYMMDD ↔ YYYY-MM-DD (달력 input은 하이픈 형식만 받는다) */
    function toDateInput(v) {
        v = String(v || '').replace(/\D/g, '');
        return v.length === 8 ? v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6, 8) : '';
    }
    function fromDateInput(v) { return String(v || '').replace(/\D/g, ''); }

    function render() {
        var body = document.getElementById('matcart-body');
        if (!body) return;
        var list = items(), h = hdr();
        var MAX = (window.SAP_RESERVATION_MAX_ITEMS || 43);
        var cnt = document.getElementById('matcart-count');
        if (cnt) {
            cnt.textContent = list.length + T('건', ' items')
                + (list.length > MAX ? '  ·  ' + T('예약 ', '') + Math.ceil(list.length / MAX) + T('건으로 분할', ' reservations') : '');
        }
        if (!list.length) {
            body.innerHTML = '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">'
                + T('담아둔 자재가 없습니다.', 'The cart is empty.') + '<br><br>'
                + T('자재를 조회한 뒤 결과에서 "🧺 담기"를 누르면 여기에 쌓입니다.', 'Look up a material and press "🧺 Add" in the result.')
                + '</div>';
            return;
        }

        var inp = 'padding:4px 6px; border:1px solid #ccd3dd; border-radius:4px; font-size:12px; box-sizing:border-box;';
        var lab = 'font-size:11.5px; color:#555; display:block; margin-bottom:2px;';
        var cell = 'padding:4px 6px; border-bottom:1px solid #eef0f3;';

        var html = ''
            + '<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(168px,1fr)); gap:9px; margin-bottom:11px;">'
            + '<div style="grid-column:span 2;"><label style="' + lab + '">' + T('이동유형', 'Movement type') + '</label>'
            + '<select id="mc-bwart" onchange="window._mcHdrChange()" style="' + inp + ' width:100%;">'
            + optsOf(window.SAP_MOVEMENT_TYPES, h.bwart) + '</select></div>'
            + '<div><label style="' + lab + '">' + T('기본 저장위치', 'Default storage loc.') + '</label>'
            + '<select id="mc-lgort" onchange="window._mcHdrChange()" style="' + inp + ' width:100%;">'
            + optsOf(window.SAP_STORAGE_LOCATIONS, h.lgort || window._mcDefaultLgort(h.bwart)) + '</select></div>'
            + '<div><label style="' + lab + '">' + T('필요일', 'Required date') + '</label>'
            + '<input id="mc-rsdat" type="date" value="' + esc(toDateInput(h.rsdat)) + '" onchange="window._mcHdrChange()" style="' + inp + ' width:100%;"></div>'
            + '<div><label style="' + lab + '">' + T('자재 수령인', 'Recipient') + '</label>'
            + '<input id="mc-wempf" value="' + esc(h.wempf || '') + '" onchange="window._mcHdrChange()" style="' + inp + ' width:100%;"></div>'
            + '<div><label style="' + lab + '">' + T('오더(프로젝트 코드)', 'Order (project code)') + '</label>'
            + '<div style="display:flex; gap:4px;">'
            + '<input id="mc-aufnr" value="' + esc(h.aufnr || '') + '" onchange="window._mcHdrChange()" style="' + inp + ' flex:1; min-width:0;">'
            + '<button onclick="window._mcFindOrder()" title="' + T('프로젝트 코드 조회', 'Look up project code') + '"'
            + ' style="padding:3px 8px; border:1px solid #a5c8f0; background:#e7f3ff; border-radius:4px; cursor:pointer;">🔍</button>'
            + '</div></div>'
            + '<div><label style="' + lab + '">' + T('코스트센터(조직)', 'Cost center') + '</label>'
            + '<div style="display:flex; gap:4px;">'
            + '<input id="mc-kostl" value="' + esc(h.kostl || '') + '" onchange="window._mcHdrChange()" style="' + inp + ' flex:1; min-width:0;">'
            + '<select onchange="if(this.value){document.getElementById(\'mc-kostl\').value=this.value;window._mcHdrChange();}"'
            + ' title="' + T('조직 선택 ([미사용] 제외 69건)', 'Pick org (69 active)') + '"'
            + ' style="' + inp + ' width:66px;"><option value="">▾</option>'
            + optsOf(window.SAP_COST_CENTERS, '') + '</select>'
            + '</div></div>'
            + '<div><label style="' + lab + '">' + T('목적(용도)', 'Purpose') + '</label>'
            + '<select id="mc-purpose" onchange="window._mcHdrChange()" style="' + inp + ' width:100%;">'
            + '<option value="">' + T('— 선택 —', '— select —') + '</option>'
            + optsOf(window.SAP_RESERVATION_PURPOSES, h.purpose) + '</select></div>'
            + '</div>'
            + '<div id="mc-order-results">' + orderResultsHtml + '</div>'
            // ── 품목 표 — 저장위치 열은 "기본 저장위치"와 중복이라 뺐다(사용자 지적) ──
            + '<div style="border:1px solid #ddd; border-radius:5px; overflow:hidden;">'
            + '<table style="width:100%; table-layout:fixed; border-collapse:collapse; font-size:12px;">'
            + '<colgroup><col style="width:38px;"><col style="width:90px;"><col><col style="width:62px;"><col style="width:52px;"><col style="width:36%;"></colgroup>'
            + '<thead><tr style="background:#eef3fa;">'
            + '<th style="padding:5px 2px; text-align:center; border-bottom:1px solid #cdd7e3;">No.</th>'
            + '<th style="padding:5px 6px; text-align:center; border-bottom:1px solid #cdd7e3;">' + T('자재번호', 'Material') + '</th>'
            + '<th style="padding:5px 6px; text-align:center; border-bottom:1px solid #cdd7e3;">' + T('자재내역', 'Description') + '</th>'
            + '<th style="padding:5px 6px; border-bottom:1px solid #cdd7e3;">' + T('수량', 'Qty') + '</th>'
            + '<th style="padding:5px 6px; border-bottom:1px solid #cdd7e3;">' + T('단위', 'Unit') + '</th>'
            + '<th style="padding:5px 6px; text-align:center; border-bottom:1px solid #cdd7e3;">' + T('사유(텍스트) *', 'Reason (text) *') + '</th>'
            + '</tr></thead><tbody>';
        list.forEach(function (it, i) {
            var bg = i % 2 === 0 ? '#fff' : '#f7f9fc';
            var over = i >= MAX ? ' background:#fffbe6;' : '';
            var noTxt = it.sgtxt ? '' : ' border-color:#e8a1a1; background:#fff8f8;';
            html += '<tr style="background:' + bg + ';' + over + '">'
                + '<td data-rowops="1" data-mc-no="' + esc(it.id) + '" onclick="window._mcRowOps(this)"'
                + ' title="' + T('누르면 같은 자재 한 줄 더(＋) · 빼기(−) · 위아래 이동', 'Click: duplicate (+), remove (−), move') + '"'
                + ' style="' + cell + ' text-align:center; cursor:pointer; color:#888; font-size:11.5px;">' + (i + 1) + '</td>'
                + '<td style="' + cell + ' font-family:monospace; overflow:hidden; text-overflow:ellipsis;">' + esc(it.matnr) + '</td>'
                + '<td style="' + cell + ' overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(it.maktx) + '">'
                + (it.doneRs ? '<span class="mc-done" title="' + T('이 줄은 이미 청구서를 만들었습니다 — 수량이나 사유를 고치면 새 건으로 봅니다', 'Already created; editing makes it new') + '"'
                    + ' style="display:inline-block; margin-right:5px; padding:0 6px; border-radius:8px; font-size:10.5px; line-height:16px; background:#e6f6ea; color:#1f7a3d;">'
                    + T('청구됨 ', 'done ') + esc(it.doneRs) + '</span>' : '')
                + esc(it.maktx) + '</td>'
                + '<td style="' + cell + '"><input type="number" min="1" step="1" value="' + esc(it.qty) + '"'
                + ' onchange="window._mcSetField(\'' + esc(it.id) + '\',\'qty\',this.value); window._mcRender();" style="' + inp + ' width:100%;"></td>'
                + '<td style="' + cell + '"><input value="' + esc(it.unit || 'EA') + '" title="' + T('SAP 기본단위(MM03 MEINS). 대부분 EA.', 'Base unit (MM03 MEINS), usually EA.') + '"'
                + ' onchange="window._mcSetField(\'' + esc(it.id) + '\',\'unit\',this.value.toUpperCase()||\'EA\')"'
                + ' style="' + inp + ' width:100%; text-align:center;"></td>'
                + '<td style="' + cell + '"><input value="' + esc(it.sgtxt) + '" placeholder="' + esc(REASON_EXAMPLE) + '"'
                + ' title="' + T('→ (오른쪽 방향키)를 누르면 예시가 그대로 채워집니다', 'Press → to fill the example') + '"'
                + ' onkeydown="window._mcHintKey(event, this)"'
                + ' onchange="window._mcSetField(\'' + esc(it.id) + '\',\'sgtxt\',this.value); window._mcRender();"'
                + ' style="' + inp + noTxt + ' width:100%;"></td>'
                + '</tr>';
        });
        html += '</tbody></table></div>';
        if (list.length > MAX) {
            html += '<div style="margin-top:7px; font-size:11.5px; color:#8a6d1a; background:#fffbe6;'
                + ' border:1px solid #f0dca0; border-radius:4px; padding:6px 9px;">⚠️ '
                + T('MB21 한 화면에 ' + MAX + '건까지만 들어갑니다 — 노란 줄부터는 다음 예약으로 나눠 생성됩니다.',
                    'MB21 fits ' + MAX + ' items per screen — highlighted rows go into a follow-up reservation.')
                + '</div>';
        }
        html += '<div style="margin-top:8px; font-size:11.5px; color:#666;">'
            + '💡 ' + T('사유 칸에서 → (오른쪽 방향키)를 누르면 예시가 채워집니다.', 'Press → in the Reason box to fill the example.') + '<br>'
            + '➕ ' + T('No. 칸을 누르면 같은 자재를 한 줄 더 넣거나(＋) 뺄 수 있습니다(−).', 'Click a No. cell to duplicate (+) or remove (−) the line.') + '<br>'
            + '🏭 ' + T('플랜트 ', 'Plant ') + plant() + T(' 고정', ' (fixed)')
            + '  ·  📜 ' + T('만들어진 예약은 ZMM019(계정대체청구서)에서 PDF로 출력합니다.', 'Reservations are printed as PDF from ZMM019.')
            + '</div>';
        body.innerHTML = html;
    }
    window._mcRender = render;

    window._mcHdrChange = function () {
        var h = hdr(), prevBwart = h.bwart;
        function v(id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
        h.bwart   = v('mc-bwart') || h.bwart;
        h.lgort   = v('mc-lgort');
        h.rsdat   = fromDateInput(v('mc-rsdat'));
        var w = v('mc-wempf');
        if (w !== (window.currentUserName || '')) h.wempfEdited = true;   // 사람이 고쳤으면 자동기입 중단
        h.wempf   = w;
        h.aufnr   = v('mc-aufnr');
        h.kostl   = v('mc-kostl');
        h.purpose = v('mc-purpose');
        if (h.bwart !== prevBwart) h.lgort = window._mcDefaultLgort(h.bwart) || h.lgort;
        setHdr(h);
        render();
    };

    /** 🔍 오더(프로젝트 코드) 조회 — 기존 /sap-project-codes 재사용. 결과를 눌러 채운다. */
    var _finding = false;
    window._mcFindOrder = async function () {
        if (_finding) return;      // 조회가 도는 중에 또 누르면 같은 SAP 창에서 두 조회가 부딪힌다
        _finding = true;
        try { await findOrder(); } finally { _finding = false; }
    };
    async function findOrder() {
        function put(h) {
            orderResultsHtml = h;
            var box = document.getElementById('mc-order-results');   // 기다리는 동안 표가 다시 그려졌을 수 있다
            if (box) box.innerHTML = h;
        }
        var pattern = (document.getElementById('mc-aufnr') || {}).value || '';
        pattern = String(pattern).trim();
        if (!pattern) {
            put('<div style="font-size:11.5px; color:#a3281c; margin:-5px 0 9px;">'
                + T('오더 칸에 검색어를 넣고 🔍를 눌러주세요 (예: G26 또는 STELLAR).', 'Type a search term in the Order box first (e.g. G26 or STELLAR).') + '</div>');
            return;
        }
        put('<div style="font-size:11.5px; color:#666; margin:-5px 0 9px;">⏳ '
            + T('프로젝트 코드 조회 중...', 'Looking up project codes...') + '</div>');
        // 숫자가 섞여 있으면 오더번호 칸, 문자만이면 내역 칸 — docs/sap-lookup.md의 기존 규칙과 동일
        var by = /\d/.test(pattern) ? 'order' : 'desc';
        try {
            var res = await window._withTimeout(
                fetch(API + '/sap-project-codes?by=' + by + '&pattern=' + encodeURIComponent(pattern)),
                120000, T('프로젝트 코드 조회 시간 초과', 'Project code lookup timed out'));
            var data = await res.json();
            if (!data.ok) throw new Error(data.error || T('조회 실패', 'lookup failed'));
            var rows = data.items || (data.codes || []).map(function (c) { return { code: c, desc: '' }; });
            if (!rows.length) {
                put('<div style="font-size:11.5px; color:#a3281c; margin:-5px 0 9px;">'
                    + T('"' + pattern + '" 매치 없음 — SAP 검색은 대소문자를 구분합니다(영문은 대문자).',
                        'No match for "' + pattern + '" — SAP search is case-sensitive (use uppercase).') + '</div>');
                return;
            }
            var h2 = '<div style="margin:-5px 0 9px; border:1px solid #cdd7e3; border-radius:5px; max-height:150px; overflow:auto;">'
                + '<div style="padding:4px 8px; background:#eef3fa; font-size:11.5px; color:#444;">🗂 '
                + T('프로젝트 코드 ', 'Project codes ') + rows.length + T('건 — 클릭하면 오더에 들어갑니다', ' — click to fill Order') + '</div>';
            rows.slice(0, 80).forEach(function (r, i) {
                h2 += '<div onclick="window._mcPickOrder(\'' + esc(r.code).replace(/'/g, "") + '\')"'
                    + ' onmouseover="this.style.background=\'#d4eaf8\'" onmouseout="this.style.background=\'' + (i % 2 ? '#f7f9fc' : '#fff') + '\'"'
                    + ' style="padding:4px 8px; font-size:12px; cursor:pointer; background:' + (i % 2 ? '#f7f9fc' : '#fff') + ';">'
                    + '<span style="font-family:monospace;">' + esc(r.code) + '</span>'
                    + (r.desc ? '<span style="color:#666;">  ' + esc(r.desc) + '</span>' : '') + '</div>';
            });
            put(h2 + '</div>');
        } catch (e) {
            put('<div style="font-size:11.5px; color:#a3281c; margin:-5px 0 9px;">⚠️ '
                + esc(e && e.message ? e.message : e) + '</div>');
        }
    }
    window._mcPickOrder = function (code) {
        var el = document.getElementById('mc-aufnr');
        if (el) { el.value = code; window._mcHdrChange(); }
    };

    /** 청구서가 만들어진 줄에 예약번호를 적는다 — 보관함은 비우지 않는다(2026-12-15 사용자 요청, 지우는 건 사람이). */
    function markDone(batch, rsnum) {
        var by = {};
        batch.forEach(function (x) { by[x.id] = x; });
        setItems(items().map(function (x) {
            var o = by[x.id];      // 만드는 동안 사람이 고친 줄은 표시하지 않는다
            if (o && String(o.qty) === String(x.qty) && o.sgtxt === x.sgtxt && o.unit === x.unit) x.doneRs = String(rsnum);
            return x;
        }));
        render();
    }

    // ── 전송 ──────────────────────────────────────────────────────────
    // 🚦 [2026-12-22 사용자 요청 "계정대체 청구 여러 개를 동시에 명령해도 모두 답을"] 청구를 진행하는 중에도
    //    또 누를 수 있다 — 백엔드가 SAP 작업을 들어온 순서대로 줄 세워 하나씩 돌린다(kortek_backend.py 🚦).
    //    누를 때 담긴 줄을 그대로 들고 가므로, 그 뒤에 보관함을 고쳐도 앞 청구는 바뀌지 않는다.
    var _mcJobs = 0, _mcJobSeq = 0;
    function jobBtn() {
        var b = document.getElementById('matcart-submit');
        if (!b) return;
        b.disabled = false;
        b.textContent = '📜 ' + T('청구서 만들기', 'Create reservation') + (_mcJobs ? ' (' + T('진행 중 ', 'running ') + _mcJobs + ')' : '');
    }
    function jobStatus(job, html) {      // 청구마다 상태줄 한 칸 — 여러 개가 돌아도 서로 덮지 않게
        var el = document.getElementById('matcart-status');
        if (!el) return;
        var id = 'matcart-job-' + job, d = document.getElementById(id);
        if (!d) { d = document.createElement('div'); d.id = id; d.style.marginTop = '4px'; el.appendChild(d); }
        el.style.display = 'block';
        d.innerHTML = html;
        el.scrollTop = el.scrollHeight;
    }
    window._mcSubmit = async function () {
        var list = items(), h = hdr();
        if (!list.length) return;
        var missing = [];
        if (!h.aufnr)   missing.push(T('오더', 'Order'));
        if (!h.kostl)   missing.push(T('코스트센터', 'Cost center'));
        if (!h.purpose) missing.push(T('목적(용도)', 'Purpose'));
        var noTxt = list.filter(function (x) { return !String(x.sgtxt || '').trim(); });
        if (noTxt.length) missing.push(T('사유(텍스트) — ' + noTxt.length + '개 품목 비어 있음', 'Reason text — ' + noTxt.length + ' item(s) empty'));
        if (missing.length) { alert(T('다음 항목이 필요합니다:\n', 'Required:\n') + '· ' + missing.join('\n· ')); return; }

        var doneN = list.filter(function (x) { return x.doneRs; }).length;
        var MAX = (window.SAP_RESERVATION_MAX_ITEMS || 43);
        var batches = [];
        for (var i = 0; i < list.length; i += MAX) batches.push(list.slice(i, i + MAX));

        var msg = T('이동유형 ', 'Movement type ') + h.bwart + ' (' + mvLabel(h.bwart) + ')\n'
            + T('품목 ', 'Items: ') + list.length + T('건', '')
            + (batches.length > 1 ? T(' → 예약 ', ' → ') + batches.length + T('건으로 분할', ' reservations') : '') + '\n'
            + T('오더 ', 'Order ') + h.aufnr + ' / ' + T('코스트센터 ', 'Cost center ') + h.kostl
            + ' / ' + T('목적 ', 'Purpose ') + h.purpose + '\n\n'
            + (doneN ? T('⚠️ 이미 청구서를 만든 줄이 ' + doneN + '개 들어 있습니다 — 그대로 진행하면 같은 내용이 한 번 더 청구됩니다.\n\n',
                         '⚠️ ' + doneN + ' line(s) were already created — they will be requested again.\n\n') : '')
            + (_mcJobs ? T('🚦 앞서 누른 청구 ' + _mcJobs + '건이 진행 중입니다 — 그게 끝난 뒤 차례로 진행됩니다.\n\n',
                           '🚦 ' + _mcJobs + ' earlier request(s) are running — this one goes next.\n\n') : '')
            + T('⚠️ SAP에 실제 예약(청구서)을 생성합니다. 진행할까요?', '⚠️ This creates real reservations in SAP. Proceed?');
        if (!confirm(msg)) return;

        if (!_mcJobs) { var stEl = document.getElementById('matcart-status'); if (stEl) stEl.innerHTML = ''; }
        _mcJobs++;
        var job = ++_mcJobSeq, tag = '#' + job + ' ';
        var status = function (html) { jobStatus(job, html.indexOf(tag) >= 0 ? html : html.replace(/^(<div[^>]*>)/, '$1<b>' + tag + '</b>')); };
        jobBtn();
        status('<div style="color:#1a4f7a;">⏳ ' + T('SAP 차례를 기다리는 중… (앞 작업이 끝나면 시작)', 'Waiting for SAP… (starts after earlier work)') + '</div>');
        var created = [], failed = [], warns = [], times = [], t0 = Date.now();
        function addTime(label, tm) {
            var k = Object.keys(tm || {}); if (!k.length) return;
            times.push(label + ' ' + k.map(function (x) { return x + ' ' + tm[x] + T('초', 's'); }).join(' · '));
        }
        try {
            for (var b = 0; b < batches.length; b++) {
                status('<div style="color:#1a4f7a;">⏳ ' + T('MB21 예약 만드는 중… ', 'Creating in MB21… ')
                    + '(' + (b + 1) + '/' + batches.length + ') ' + T('— 끝날 때까지 SAP 창을 건드리지 마세요', '— do not touch the SAP window') + '</div>');
                var payload = {
                    bwart: h.bwart, werks: plant(),
                    lgort_default: h.lgort || window._mcDefaultLgort(h.bwart),
                    rsdat: h.rsdat || '', wempf: h.wempf || '',
                    order_number: h.aufnr, cost_center: h.kostl, purpose: h.purpose,
                    items: batches[b].map(function (x) {
                        return { matnr: x.matnr, qty: String(x.qty), unit: x.unit || 'EA', sgtxt: x.sgtxt || '' };
                    })
                };
                try {
                    var res = await window._withTimeout(fetch(API + '/sap-create-reservation', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    }), 240000, T('예약 생성 시간 초과', 'Reservation creation timed out'));
                    var data = await res.json();
                    if (data.ok && data.rsnum) {
                        created.push(data.rsnum);
                        addTime('MB21', data.timing);
                        markDone(batches[b], data.rsnum);
                        if (data.purposeWarning) warns.push(data.rsnum + ': ' + data.purposeWarning);
                        if (data.textWarning)    warns.push(data.rsnum + ': ' + data.textWarning);
                    } else {
                        failed.push((data && data.error) || T('알 수 없는 오류', 'unknown error'));
                    }
                } catch (e) { failed.push(e && e.message ? e.message : String(e)); }
            }
        } finally {
            // 🚦 단추는 잠그지 않는다 — 또 눌러도 백엔드가 SAP 작업을 순서대로 줄 세운다.
        }

        // 🔗 [2026-10-02 제보 "MB21까지 하고 멈춤"] 예약만 만들고 끊지 않는다.
        //    CLAUDE.md 구매오더 원칙과 동일: **확인 1회 후 끝까지 자동**(임의 정지 금지).
        //    최종 산출물은 ZMM019 청구서이므로 생성된 예약마다 바로 출력까지 이어간다.
        var printed = [], printFailed = [], lastPdf = '';
        for (var p = 0; p < created.length; p++) {
            status('<div style="color:#1a4f7a;">⏳ ' + T('ZMM019 청구서 출력 중… ', 'Printing via ZMM019… ')
                + '(' + (p + 1) + '/' + created.length + ') ' + T('예약 ', '') + esc(created[p]) + '</div>');
            try {
                var pr = await window._mcPrint(created[p], { quiet: true });
                if (pr) addTime('ZMM019', pr.timing);
                if (pr && pr.ok) { printed.push(created[p]); if (pr.pdfPath) lastPdf = pr.pdfPath; }
                else printFailed.push(created[p] + ': ' + ((pr && pr.text) || T('출력 실패', 'print failed')));
            } catch (e) {
                printFailed.push(created[p] + ': ' + (e && e.message ? e.message : e));
            }
        }

        _mcJobs--;
        jobBtn();

        var out = _mcJobSeq > 1 ? tag : '';
        if (created.length) {
            out += '✅ ' + T('예약(청구서) 생성 완료: ', 'Reservation(s) created: ') + created.join(', ');
            if (printed.length) out += '\n🖨 ' + T('ZMM019 청구서 출력 완료: ', 'Printed via ZMM019: ') + printed.join(', ');
            if (printFailed.length) out += '\n⚠️ ' + T('청구서 출력 실패: ', 'Print failed: ') + printFailed.join(' / ')
                + '\n   ' + T('아래 🖨 버튼으로 다시 시도할 수 있습니다.', 'Retry with the 🖨 button below.');
            if (printed.length) out += '\n📂 ' + T('저장 폴더: ', 'Saved to: ') + pdfFolderOf(lastPdf);
            out += '\n⏱ ' + T('모두 ', 'Total ') + Math.round((Date.now() - t0) / 1000) + T('초', 's')
                + (times.length ? ' (' + times.join(' / ') + ')' : '');
        }
        if (warns.length)  out += (out ? '\n' : '') + '⚠️ ' + warns.join(' / ');
        if (failed.length) out += (out ? '\n' : '') + '⚠️ ' + T('실패 ', 'Failed ') + failed.length + T('건: ', ': ') + failed.join(' / ');
        if (window._ganttQaHistory) {
            if (created.length) {
                // 🔘 [2026-10-02 사용자 지적] 출력이 **성공**했는데 "다시 출력" 버튼이 남아 있으면
                //    혼란스럽고, 잘못 누르면 같은 청구서를 또 뽑는다. 성공분은 📂 폴더 열기로 바꾸고
                //    🖨 재출력은 **실패한 예약에만** 남긴다(그때는 재시도 수단이 꼭 필요하다).
                var btns = retryBtns(printFailed) + (printed.length ? openFolderBtn(pdfFolderOf(lastPdf)) : '');
                window._ganttQaHistory.push({ role: 'ai', rawHtml: true,
                    text: '<div style="font-size:12.5px; white-space:pre-wrap;">' + esc(out) + '</div>'
                        + '<div style="margin-top:6px;">' + btns + '</div>' });
            } else {
                window._ganttQaHistory.push({ role: 'ai', text: out });
            }
            if (window._renderGanttQaMessages) window._renderGanttQaMessages();
        }
        // 채팅창이 닫혀 있어도 보이도록 모달 안에도 결과 + 재출력 버튼을 남긴다
        if (created.length) {
            status('<div style="white-space:pre-wrap;">' + esc(out) + '</div>'
                + '<div style="margin-top:6px;">'
                + retryBtns(printFailed)
                + (printed.length ? openFolderBtn(pdfFolderOf(lastPdf)) : '')
                + '</div>');
        } else {
            status('<div style="white-space:pre-wrap; color:#a3281c;">' + esc(out) + '</div>');
        }
        if (window.showToast) window.showToast(out, created.length && !failed.length && !printFailed.length ? 'success' : 'error', 6000);
    };

    /** 🖨 ZMM019 "청구서출력" — 계정대체 청구의 최종 산출물.
     *  opts.quiet=true면 채팅에 넣지 않고 결과만 돌려준다(자동 연결에서 호출부가 직접 표시). */
    window._mcPrint = async function (rsnum, opts) {
        opts = opts || {};
        if (!opts.quiet && window._ganttQaHistory) {
            window._ganttQaHistory.push({ role: 'ai', pending: true,
                text: '⏳ ' + T('ZMM019에서 예약번호 ' + rsnum + ' 청구서를 출력하는 중...', 'Printing reservation ' + rsnum + ' from ZMM019...') });
            if (window._renderGanttQaMessages) window._renderGanttQaMessages();
        }
        var reply, okFlag = false, pdfPath = '', timing = null;   // 성공 여부는 문자열이 아니라 플래그로 판정한다
        try {
            var res = await window._withTimeout(
                fetch(API + '/sap-print-reservation?rsnum=' + encodeURIComponent(rsnum)
                    + '&werks=' + encodeURIComponent(plant())
                    + '&rsdat=' + encodeURIComponent(hdr().rsdat || '')),   // ZMM019 요청일
                185000, T('청구서 출력 시간 초과', 'Print timed out'));   // 인쇄 대화상자 대기 포함
            var data = await res.json();
            okFlag = !!(data && data.ok);
            pdfPath = (data && data.pdfPath) || '';
            timing = (data && data.timing) || null;
            reply = okFlag ? ('🖨 ' + (data.text || T('청구서를 출력했습니다.', 'Printed.')))
                           : ('⚠️ ' + ((data && data.error) || T('청구서 출력 실패', 'Print failed')));
        } catch (e) {
            reply = '⚠️ ' + T('청구서 출력 실패: ', 'Print failed: ') + (e && e.message ? e.message : e);
        }
        if (!opts.quiet && window._ganttQaHistory) {
            window._ganttQaHistory.pop();
            if (okFlag) {   // 성공했으면 경로를 읽어 치는 대신 바로 열 수 있게
                window._ganttQaHistory.push({ role: 'ai', rawHtml: true,
                    text: '<div style="font-size:12.5px; white-space:pre-wrap;">' + esc(reply) + '</div>'
                        + '<div style="margin-top:6px;">' + openFolderBtn(pdfFolderOf(pdfPath)) + '</div>' });
            } else {
                window._ganttQaHistory.push({ role: 'ai', text: reply });
            }
            if (window._renderGanttQaMessages) window._renderGanttQaMessages();
        }
        return { ok: okFlag, text: reply, pdfPath: pdfPath, timing: timing };
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refreshChip);
    else refreshChip();
})();
