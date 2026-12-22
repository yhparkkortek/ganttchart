// 💱 [2026-12-22 사용자 요청] 환율(USD → KRW) 한 곳 — "환율은 앱 내부에서 개별 적용하고 있는데 모든 문서에 통일하고
//    환율 정보를 기준 웹에서 가져와서 (상단헤더) KOR/ENG 왼쪽에 표시해 줘".
//
//  전엔 환율이 두 군데 따로 있었다:
//    ① BOM `$ 환율` 칸(js/38, 이 PC localStorage `gantt_bom_usd_rate`, 기본 1360)
//    ② 개발발의서 `환율 (원/$)` 칸(js/91, 문서마다 사람이 적음)
//    + AI 문답 BOM 옵션 기준환율 기본값 1360(js/04h)
//  이제 값은 `window._fxRate()` 하나다. 웹에서 받은 기준환율을 쓰고, 사람이 헤더 칩에서 고정하면 그 값이 이긴다.
//
//  · 출처는 데이터(`FX_RATE_POLICY.sources`) — 앞에서부터 받아 지고, 실패하면 다음. 셋 다 브라우저에서 바로 받아진다
//    (Access-Control-Allow-Origin: *, 2026-12-22 실측). 키·로그인 없음, 보내는 것은 통화 이름뿐.
//  · 받은 값은 이 PC 에 남긴다(`gantt_fx_usdkrw_v1`) — 인터넷이 안 돼도 마지막 값으로 돈다. 못 받았으면 그렇다고 칩에 적는다.
//  · 고정값(`gantt_fx_manual_v1`)은 이 PC 만. BOM 의 `$ 환율` 칸을 고치는 것도 같은 고정값이다(두 곳이 다시 갈라지지 않게).
//  · 개발발의서의 칸은 사람이 적은 값이 있으면 그 문서에서는 그 값(경영계획 환율 1450 처럼) — 비워 두면 이 값을 따른다(js/91 `dp:fx`).
//  · 바뀌면 `fxrate:change` 이벤트 + BOM·문서 다시 그림.
//  끄기: localStorage `gantt_fx_web_off=1` (웹에서 안 받음 — 고정값·마지막 값·기본값만)
(function () {
    'use strict';

    window.FX_RATE_POLICY = window.FX_RATE_POLICY || {
        sources: [
            { id: 'frankfurter', label: 'ECB 기준환율 (frankfurter)', url: 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=KRW',
              pick: function (j) { return j && j.rates && j.rates.KRW; }, date: function (j) { return j && j.date; } },
            { id: 'er-api', label: 'ExchangeRate-API (open.er-api.com)', url: 'https://open.er-api.com/v6/latest/USD',
              pick: function (j) { return j && j.rates && j.rates.KRW; },
              date: function (j) { return j && j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10) : ''; } },
            { id: 'jsdelivr', label: 'currency-api (jsdelivr)', url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json',
              pick: function (j) { return j && j.usd && j.usd.krw; }, date: function (j) { return j && j.date; } }
        ],
        refreshMin: 180,     // 이만큼 지나면 다시 받는다(기준환율은 하루 한 번 바뀐다)
        timeoutMs: 8000,
        fallback: 1360,      // 한 번도 못 받았고 고정값도 없을 때(옛 BOM 기본값과 같게)
        decimals: 2
    };
    var P = window.FX_RATE_POLICY;
    var K_WEB = 'gantt_fx_usdkrw_v1', K_MAN = 'gantt_fx_manual_v1', K_OLD_BOM = 'gantt_bom_usd_rate';
    var _t = function (ko, en) { return typeof window._t === 'function' ? window._t(ko, en) : ko; };
    var _num = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/[,\s₩원$]/g, '')); return isFinite(n) && n > 0 ? n : 0; };
    var _round = function (n) { var m = Math.pow(10, P.decimals); return Math.round(n * m) / m; };
    var _get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
    var _set = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
    var _web = function () { try { var o = JSON.parse(_get(K_WEB) || 'null'); return o && _num(o.rate) ? o : null; } catch (e) { return null; } };
    var _lastErr = '', _busy = null;

    /** 지금 쓰는 환율(원/$) — 고정값 → 웹 값 → 옛 BOM 값 → 기본값 */
    window._fxRate = function () {
        var m = _num(_get(K_MAN)); if (m) return m;
        var w = _web(); if (w) return _num(w.rate);
        var o = _num(_get(K_OLD_BOM)); if (o) return o;
        return P.fallback;
    };
    /** 어디서 온 값인지 — 칩·문서 출처 글 */
    window._fxInfo = function () {
        var m = _num(_get(K_MAN)), w = _web();
        var src = (P.sources.filter(function (s) { return w && s.id === w.src; })[0] || {}).label || (w && w.src) || '';
        var kind = m ? 'manual' : (w ? 'web' : 'fallback');
        return { rate: window._fxRate(), kind: kind, manual: m || 0, web: w ? _num(w.rate) : 0, webDate: w ? (w.date || '') : '',
                 webAt: w ? (w.at || 0) : 0, webSrc: src, error: _lastErr };
    };
    /** 문서 출처 칸에 적을 한 줄 */
    window._fxSrcText = function () {
        var i = window._fxInfo();
        if (i.kind === 'manual') return _t('헤더 환율 (직접 고정)', 'header rate (fixed by hand)');
        if (i.kind === 'web') return _t('헤더 환율 · ', 'header rate · ') + i.webSrc + (i.webDate ? ' ' + i.webDate : '');
        return _t('헤더 환율 (기본값 — 웹에서 못 받음)', 'header rate (default — web fetch failed)');
    };

    var _changed = function () {
        _paintChip();
        try { window.dispatchEvent(new CustomEvent('fxrate:change', { detail: window._fxInfo() })); } catch (e) {}
        try { if (window.bomRender) window.bomRender(); } catch (e) {}
        try { if (window._elecBomType && window._elecBomRender) window._elecBomRender(); } catch (e) {}
        try {
            var doc = document.getElementById('tab-document');
            if (doc && doc.offsetWidth > 0 && window._docRender) window._docRender();
        } catch (e) {}
    };

    /** 사람이 고정(0·빈 값 = 고정 풀기) */
    window._fxSetManual = function (v) {
        var n = _num(v);
        var before = window._fxRate();
        _set(K_MAN, n ? String(_round(n)) : null);
        if (window._fxRate() !== before || !n) _changed(); else _paintChip();
    };

    var _fetchOne = function (s) {
        var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var tm = ctl ? setTimeout(function () { ctl.abort(); }, P.timeoutMs) : 0;
        return fetch(s.url, { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined })
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .then(function (j) {
                var n = _num(s.pick(j));
                if (!n || n < 100 || n > 10000) throw new Error(_t('값이 이상합니다: ', 'odd value: ') + s.pick(j));   // 원/$ 가 이 밖이면 잘못 읽은 것
                return { rate: _round(n), date: String(s.date(j) || ''), src: s.id, at: Date.now() };
            })
            .finally(function () { if (tm) clearTimeout(tm); });
    };
    /** 웹에서 다시 받기 — force 가 아니면 refreshMin 안엔 안 받는다 */
    window._fxRefresh = function (force) {
        if (_get('gantt_fx_web_off') === '1') return Promise.resolve(window._fxInfo());
        var w = _web();
        if (!force && w && Date.now() - (w.at || 0) < P.refreshMin * 60000) return Promise.resolve(window._fxInfo());
        if (_busy) return _busy;
        var before = window._fxRate(), errs = [];
        var tryAt = function (i) {
            if (i >= P.sources.length) return Promise.reject(new Error(errs.join(' / ')));
            return _fetchOne(P.sources[i]).catch(function (e) { errs.push(P.sources[i].id + ': ' + ((e && e.message) || e)); return tryAt(i + 1); });
        };
        _busy = tryAt(0).then(function (o) {
            _lastErr = '';
            _set(K_WEB, JSON.stringify(o));
            if (window._fxRate() !== before) _changed(); else _paintChip();
            return window._fxInfo();
        }, function (e) {
            _lastErr = (e && e.message) || String(e);
            try { if (window._issueLog) window._issueLog('fx-rate-fetch-fail', { error: _lastErr }); } catch (e2) {}
            _paintChip();
            return window._fxInfo();
        }).finally(function () { _busy = null; });
        _paintChip();
        return _busy;
    };

    // ── 헤더 칩 (KOR/ENG 왼쪽) ─────────────────────────────────────────
    var _fmt = function (n) { return n ? n.toLocaleString('en-US', { minimumFractionDigits: P.decimals, maximumFractionDigits: P.decimals }) : '—'; };
    var _ago = function (at) {
        if (!at) return '';
        var m = Math.round((Date.now() - at) / 60000);
        return m < 1 ? _t('방금', 'just now') : m < 60 ? m + _t('분 전', 'm ago') : m < 1440 ? Math.round(m / 60) + _t('시간 전', 'h ago') : Math.round(m / 1440) + _t('일 전', 'd ago');
    };
    var _ensureChip = function () {
        var b = document.getElementById('fx-rate-chip');
        var lang = document.getElementById('lang-toggle-btn');
        if (b) { if (lang && b.nextElementSibling !== lang && lang.parentNode) lang.parentNode.insertBefore(b, lang); return b; }   // 늘 KOR/ENG 바로 왼쪽
        if (!lang || !lang.parentNode) return null;
        b = document.createElement('button');
        b.id = 'fx-rate-chip';
        b.className = 'topbar-btn tb-fx';
        b.type = 'button';
        b.onclick = function (ev) { ev.stopPropagation(); window._fxOpenPop(b); };
        lang.parentNode.insertBefore(b, lang);
        return b;
    };
    var _paintChip = function () {
        var b = _ensureChip(); if (!b) return;
        var i = window._fxInfo();
        b.innerHTML = '<i class="ti ti-currency-dollar tb-ico" aria-hidden="true"></i><span class="tb-fx-v">' + _fmt(i.rate) + '</span>'
            + (i.kind === 'manual' ? '<i class="ti ti-pin tb-fx-pin" aria-hidden="true"></i>' : '')
            + (i.kind === 'fallback' || (_lastErr && !i.web) ? '<span class="tb-fx-warn">!</span>' : '')
            + (_busy ? '<span class="tb-fx-busy">…</span>' : '');
        b.classList.toggle('tb-fx-manual', i.kind === 'manual');
        b.title = _t('USD → KRW 환율 (원/$) — BOM USD 환산·개발발의서 등 모든 문서가 이 값을 씁니다', 'USD → KRW rate — used by BOM and all documents')
            + '\n' + (i.kind === 'manual' ? _t('📌 직접 고정한 값', '📌 fixed by hand') + (i.web ? _t(' (웹 값 ', ' (web ') + _fmt(i.web) + ')' : '')
                : i.kind === 'web' ? i.webSrc + ' · ' + i.webDate + ' · ' + _ago(i.webAt)
                : _t('⚠ 웹에서 받지 못해 기본값을 씁니다', '⚠ web fetch failed — default'))
            + (_lastErr ? '\n⚠ ' + _lastErr : '') + '\n' + _t('누르면 다시 받기·직접 고정', 'click to refresh or fix');
    };

    var _closePop = function () { var p = document.getElementById('fx-rate-pop'); if (p) p.remove(); document.removeEventListener('mousedown', _outside, true); };
    var _outside = function (ev) { var p = document.getElementById('fx-rate-pop'); if (p && !p.contains(ev.target) && ev.target.id !== 'fx-rate-chip' && !(ev.target.closest && ev.target.closest('#fx-rate-chip'))) _closePop(); };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    window._fxOpenPop = function (anchor) {
        if (document.getElementById('fx-rate-pop')) { _closePop(); return; }
        var p = document.createElement('div');
        p.id = 'fx-rate-pop';
        p.className = 'row-action-popup fx-pop';
        var paint = function () {
            var i = window._fxInfo();
            p.innerHTML = '<div class="fx-pop-h">' + _esc(_t('환율 USD → KRW', 'Rate USD → KRW')) + '</div>'
                + '<div class="fx-pop-big">' + _fmt(i.rate) + ' <small>' + _esc(_t('원/$', 'KRW/$')) + '</small>'
                + (i.kind === 'manual' ? ' <span class="fx-pop-tag">' + _esc(_t('직접 고정', 'fixed')) + '</span>' : '') + '</div>'
                + '<div class="fx-pop-row">' + _esc(_t('웹 기준환율', 'Web rate')) + ': <b>' + _fmt(i.web) + '</b>'
                + (i.web ? ' <span class="fx-pop-dim">· ' + _esc(i.webSrc) + (i.webDate ? ' · ' + _esc(i.webDate) : '') + ' · ' + _esc(_ago(i.webAt)) + '</span>' : '') + '</div>'
                + (_lastErr ? '<div class="fx-pop-err">⚠ ' + _esc(_lastErr) + '</div>' : '')
                + '<div class="fx-pop-row"><button type="button" data-fx="refresh">' + (_busy ? '…' : '🔄') + ' ' + _esc(_t('웹에서 다시 받기', 'Refresh from web')) + '</button></div>'
                + '<div class="fx-pop-sep"></div>'
                + '<div class="fx-pop-row">' + _esc(_t('직접 고정', 'Fix by hand')) + ' <input type="text" inputmode="decimal" id="fx-pop-in" value="' + (i.manual ? _esc(i.manual) : '') + '" placeholder="' + _esc(_t('예: 1450', 'e.g. 1450')) + '">'
                + ' <button type="button" data-fx="fix">📌 ' + _esc(_t('고정', 'Fix')) + '</button>'
                + (i.manual ? ' <button type="button" data-fx="unfix">↺ ' + _esc(_t('웹 값 쓰기', 'Use web')) + '</button>' : '') + '</div>'
                + '<div class="fx-pop-note">' + _esc(_t('BOM USD 환산, 개발발의서 환율 칸(비워 둔 문서), AI 문답 BOM 기준환율이 이 값을 씁니다. 고정은 이 PC 에만 남습니다.',
                    'Used by BOM USD, dev proposal rate (when left blank) and AI BOM options. A fixed value stays on this PC.')) + '</div>';
        };
        paint();
        p.addEventListener('click', function (ev) {
            var t = ev.target.closest && ev.target.closest('[data-fx]'); if (!t) return;
            var k = t.getAttribute('data-fx');
            if (k === 'refresh') { var pr = window._fxRefresh(true); paint(); pr.then(paint); }
            else if (k === 'fix') { var v = (document.getElementById('fx-pop-in') || {}).value; if (_num(v)) { window._fxSetManual(v); paint(); } }
            else if (k === 'unfix') { window._fxSetManual(0); paint(); }
        });
        p.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' && ev.target.id === 'fx-pop-in') { ev.preventDefault(); if (_num(ev.target.value)) { window._fxSetManual(ev.target.value); paint(); } }
            if (ev.key === 'Escape') _closePop();
        });
        document.body.appendChild(p);
        var r = anchor.getBoundingClientRect();
        p.style.position = 'fixed';
        p.style.display = 'block';
        p.style.top = (r.bottom + 4) + 'px';
        p.style.zIndex = '100050';
        var w = p.offsetWidth;
        p.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
        setTimeout(function () { document.addEventListener('mousedown', _outside, true); }, 0);
    };

    // ── 🧮 M.C Table — 원화로 적으면 헤더 환율로 달러 환산 (2026-12-22 사용자 결정) ─────────────
    //  금액 칸(Cost·NRE·영업판가)에 `12000원`·`₩12,000`·`12000 KRW` 처럼 원화 표시를 붙여 적으면 바꾸는 즉시
    //  `÷ 지금 환율` 로 달러가 되고, 원래 원화·적용 환율은 그 칸의 말풍선으로 남긴다(나중에 환율이 바뀌어도 근거가 남게, Note 는 안 씀).
    //  표시 없는 숫자는 예전처럼 달러. 판정 어휘는 데이터(`FX_KRW_MARK`).
    //  ⚠️ tbody 에 **capture** 로 단다 — 이력 큐(js/22i)·영업판가 저장(inline onchange)보다 먼저 값을 바꿔야
    //     저장·이력에 원화 글자가 안 남는다.
    window.FX_KRW_MARK = window.FX_KRW_MARK || /[원₩￦]|\bkrw\b/i;
    var MC_MONEY = { protoCost: 1, protoNre: 1, protoBCost: 1, protoBNre: 1, mpCost: 1, mpNre: 1 };
    // ── 💰 SAP 가격 조회 답(MM03, sap_bridge `_won`) — 원화 개당 단가 뒤에 `(≈ $…)` (2026-12-22 사용자 요청) ──
    //  답 글 모양: `개당 단가: 1,234 KRW/EA` · `개당 1,234 KRW/EA`. 다른 통화(USD 등)는 손대지 않는다.
    //  작은 값은 BOM USD 칸처럼 0.00 이 안 되게 자릿수를 늘린다.
    window._fxUsdText = function (usd) {
        if (!isFinite(usd)) return '';
        var d = 2;
        if (usd !== 0 && parseFloat(usd.toFixed(2)) === 0) d = Math.min(8, Math.ceil(-Math.log10(Math.abs(usd))) + 1);
        var s = usd.toLocaleString('en-US', { minimumFractionDigits: Math.min(d, 2), maximumFractionDigits: d });
        return '$' + s;
    };
    window._fxAnnotateKrwText = function (text) {
        var r = window._fxRate();
        return String(text == null ? '' : text).replace(/(개당(?: 단가:)? )(-?\d[\d,]*(?:\.\d+)?) (KRW(?:\/[^\s=*)]+)?)/g, function (m, a, num, unit) {
            var v = parseFloat(num.replace(/,/g, ''));
            return isFinite(v) && v !== 0 && r > 0 ? m + ' (≈ ' + window._fxUsdText(v / r) + ')' : m;
        });
    };
    window._fxKrwToUsd = function (text) {
        var s = String(text == null ? '' : text);
        if (!window.FX_KRW_MARK.test(s)) return null;
        var n = parseFloat(s.replace(/[^0-9.\-]+/g, ''));
        var r = window._fxRate();
        if (!isFinite(n) || !r) return null;
        var usd = Math.round(n / r * 100) / 100;   // M.C 표가 다시 그릴 때 2자리로 맞추므로 처음부터 2자리
        return { krw: n, usd: usd, rate: r };
    };
    var _memoTip = function (memo) { return _t('원래 금액 ', 'Entered as ') + memo.replace(' @', _t(' · 환율 ', ' · rate ')); };
    var _mcMemoGet = function (tr) {
        var h = tr && tr.querySelector('input[data-field="fxMemo"]');
        try { return h && h.value ? JSON.parse(h.value) || {} : {}; } catch (e) { return {}; }
    };
    var _mcMemoSet = function (tr, fld, memo) {
        if (!tr) return;
        var m = _mcMemoGet(tr);
        if (memo) m[fld] = memo; else delete m[fld];
        var h = tr.querySelector('input[data-field="fxMemo"]');
        var s = Object.keys(m).length ? JSON.stringify(m) : '';
        if (!h) {
            if (!s) return;
            var td = (tr.querySelector('input[data-field="note"]') || {}).parentNode || tr.lastElementChild;
            if (!td) return;
            h = document.createElement('input'); h.type = 'hidden'; h.setAttribute('data-field', 'fxMemo'); td.appendChild(h);
        }
        h.value = s;
        if (typeof window._markNonGanttDirty === 'function') window._markNonGanttDirty();
    };
    // 표가 다시 그려질 때마다 숨은 칸의 기록을 그 칸의 말풍선·점선 밑줄로
    var _mcPaintTips = function () {
        var tb = document.getElementById('mctable-body'); if (!tb) return;
        [].forEach.call(tb.querySelectorAll('input[data-field="fxMemo"]'), function (h) {
            var tr = h.closest('tr'), m = _mcMemoGet(tr);
            Object.keys(m).forEach(function (f) {
                var el = tr.querySelector('input[data-field="' + f + '"]');
                if (el && !el.classList.contains('fx-conv')) { el.classList.add('fx-conv'); el.title = _memoTip(m[f]); }
            });
        });
    };
    var _mcInstall = function () {
        var tb = document.getElementById('mctable-body');
        if (!tb || tb._fxKrw) return;
        tb._fxKrw = true;
        var pend = false;
        new MutationObserver(function () { if (pend) return; pend = true; setTimeout(function () { pend = false; _mcPaintTips(); }, 30); }).observe(tb, { childList: true });
        _mcPaintTips();
        tb.addEventListener('change', function (e) {
            var el = e.target;
            if (!el || el.tagName !== 'INPUT') return;
            var fld = el.dataset.field;
            var isSales = !fld && /mcUpdateSalesPriceDetail/.test(el.getAttribute('onchange') || '');
            if (!MC_MONEY[fld] && !isSales) return;
            var c = window._fxKrwToUsd(el.value);
            if (!c) {   // 달러로 다시 고쳤으면 옛 원화 기록은 뗀다
                if (fld && el.classList.contains('fx-conv')) { _mcMemoSet(el.closest('tr'), fld, ''); el.classList.remove('fx-conv'); el.removeAttribute('title'); }
                return;
            }
            el.value = '$' + c.usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            var memo = '₩' + Math.round(c.krw).toLocaleString('en-US') + ' @' + _fmt(c.rate);
            //  🗨 (2026-12-22 사용자 지적 "Note 란에 왜") 원래 원화는 Note 가 아니라 **그 칸의 말풍선**으로 —
            //  줄의 숨은 칸 `fxMemo`(JSON {칸: 기록}, js/22g 가 그려 주고 저장이 읽는다)에 남긴다.
            if (fld) _mcMemoSet(el.closest('tr'), fld, memo);
            el.title = _memoTip(memo);
            el.classList.add('fx-conv');
            if (window.showToast) window.showToast(_t('원화 → 달러 환산: ', 'KRW → USD: ') + memo + ' = $' + c.usd.toFixed(2), 'info');
        }, true);
    };

    // ── 🗂 PARTS 비교표 가격 — 헤더 환율로 바꾼 값을 원래 값 아래 회색으로 (2026-12-22 사용자 요청) ─────────
    //  비교표 값은 **팀 공용 라이브러리**라(다른 프로젝트도 본다) 저장 값은 안 바꾸고 보여 주기만 한다.
    //  원화(₩·원·KRW)면 `≈ $…`, 달러($·USD)면 `≈ ₩…` · 표시 없이 숫자만이면 달러로 본다(사용자 결정).
    //  칸 글자(textContent)엔 안 넣고 `data-fx` + ::after 로만 보인다 — 칸을 눌러 고칠 때 js/22e 가 칸 글자를
    //  "그 사이 남이 바꿨나" 비교에 쓰므로, 글자를 늘리면 늘 충돌로 보인다.
    //  대상 항목 이름은 데이터(`FX_PRICE_FIELD`), 표가 다시 그려지거나 칸을 고치면 관찰자가 다시 붙인다.
    window.FX_PRICE_FIELD = window.FX_PRICE_FIELD || /price|가격|단가/i;
    var USD_MARK = /\$|\busd\b|달러/i;
    window._fxPriceNote = function (text) {
        var s = String(text == null ? '' : text).trim();
        if (!s || s === '-') return '';
        var krw = window.FX_KRW_MARK.test(s), usd = USD_MARK.test(s);
        if (krw && usd) return '';                               // 둘 다 적힘 → 안 붙임
        // 표시 없는 숫자는 달러로 본다(2026-12-22 사용자 결정) — 단 숫자·구분 기호만 있을 때만
        // ('Q3 2027'·'TBD 10' 처럼 다른 글이 섞이면 가격인지 몰라 안 붙인다)
        if (!krw && !usd && /[^\d\s.,\/~\-()]/.test(s)) return '';
        var nums = (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(function (x) { return parseFloat(x.replace(/,/g, '')); }).filter(function (n) { return isFinite(n) && n > 0; });
        if (!nums.length || nums.length > 4) return '';
        var r = window._fxRate();
        return '≈ ' + nums.map(function (n) {
            return krw ? '$' + (n / r).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                       : '₩' + Math.round(n * r).toLocaleString('en-US');
        }).join(' / ');
    };
    var _partsAnnotate = function (root) {
        root = root || document.getElementById('tab-elecparts') || document;
        var tds = root.querySelectorAll('td[data-sp-cell], td[data-sp-lock]');
        for (var i = 0; i < tds.length; i++) {
            var td = tds[i], k = null;
            try { k = JSON.parse(td.getAttribute('data-sp-cell') || td.getAttribute('data-sp-lock')); } catch (e) {}
            if (!k || !window.FX_PRICE_FIELD.test(String(k[2] || ''))) continue;
            var note = td.querySelector('textarea') ? '' : window._fxPriceNote(td.textContent);
            if (note) { if (td.getAttribute('data-fx') !== note) td.setAttribute('data-fx', note); }
            else if (td.hasAttribute('data-fx')) td.removeAttribute('data-fx');
        }
    };
    window._fxPartsAnnotate = _partsAnnotate;
    var _partsInstall = function () {
        var host = document.getElementById('tab-elecparts');
        if (!host || host._fxObs || !window.MutationObserver) return;
        var t = 0;
        host._fxObs = new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { _partsAnnotate(host); }, 60); });
        host._fxObs.observe(host, { childList: true, subtree: true, characterData: true });   // 속성은 안 본다(우리가 다는 data-fx 로 다시 돌지 않게)
        window.addEventListener('fxrate:change', function () { _partsAnnotate(host); });
        _partsAnnotate(host);
        var st = document.createElement('style');
        st.textContent = 'td[data-fx]::after{content:"\\A" attr(data-fx);white-space:pre;color:#888;font-size:11px;font-weight:400;}'
            + 'input.fx-conv{text-decoration:underline dotted #999;text-underline-offset:3px;cursor:help;}';
        document.head.appendChild(st);
    };

    // ── 🧱 프로젝트 개요 ▸ 모델 카드 주요자재 `Cost($)` — 원화로 적으면 헤더 환율로 달러 (2026-12-22 사용자 요청) ────
    //  M.C 와 같은 규칙·같은 말풍선. 행 데이터는 정해진 칸만 모으므로(js/22c collectMaterialRows) 원래 금액은
    //  `tabData.matCostFx['<모델 번호>|<행 번호>'] = {memo, v}` 에 따로 두고, 칸 값이 그때 넣은 달러(v) 그대로일 때만 말풍선을 단다
    //  (행이 밀리거나 사람이 고치면 저절로 안 보인다).
    var _matInput = function (el) {
        if (!el || el.tagName !== 'INPUT' || el.getAttribute('data-field') !== 'cost' || !el.hasAttribute('data-idx')) return null;
        var box = el.closest('[id^="sum-materials-rows-"]');
        var m = box && /^sum-materials-rows-[ab]-(\d+)$/.exec(box.id);
        return m ? m[1] + '|' + el.getAttribute('data-idx') : null;
    };
    var _matStore = function () { var td = window.tabData = window.tabData || {}; return (td.matCostFx = td.matCostFx || {}); };
    var _matPaint = function () {
        var st = (window.tabData || {}).matCostFx || {};
        [].forEach.call(document.querySelectorAll('[id^="sum-materials-rows-"] input[data-field="cost"][data-idx]'), function (el) {
            var k = _matInput(el), r = k && st[k], on = !!(r && String(el.value).trim() === r.v);
            el.classList.toggle('fx-conv', on);
            if (on) el.title = _memoTip(r.memo); else if (el.title && /^(원래 금액|Entered as)/.test(el.title)) el.removeAttribute('title');
        });
    };
    var _matInstall = function () {
        if (document._fxMat) return; document._fxMat = true;
        document.addEventListener('change', function (e) {
            var el = e.target, k = _matInput(el);
            if (!k) return;
            var c = window._fxKrwToUsd(el.value), st = _matStore();
            if (!c) { if (st[k] && String(el.value).trim() !== st[k].v) { delete st[k]; _matPaint(); } return; }
            var v = '$' + c.usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            el.value = v;
            var memo = '₩' + Math.round(c.krw).toLocaleString('en-US') + ' @' + _fmt(c.rate);
            st[k] = { memo: memo, v: v };
            if (typeof window._markNonGanttDirty === 'function') window._markNonGanttDirty();
            _matPaint();
            if (window.showToast) window.showToast(_t('원화 → 달러 환산: ', 'KRW → USD: ') + memo + ' = ' + v, 'info');
        }, true);   // capture — 카드 저장(change)보다 먼저 값을 바꾼다
        var host = document.getElementById('tab-summary');
        if (host && window.MutationObserver) {
            var pend = false;
            new MutationObserver(function () { if (pend) return; pend = true; setTimeout(function () { pend = false; _matPaint(); }, 60); })
                .observe(host, { childList: true, subtree: true });
        }
        _matPaint();
    };
    window._fxMatPaint = _matPaint;

    var _start = function () {
        _mcInstall();
        _matInstall();
        _partsInstall();
        _paintChip();
        window._fxRefresh(false);
        setInterval(function () { window._fxRefresh(false); }, 30 * 60000);
        document.addEventListener('visibilitychange', function () { if (!document.hidden) window._fxRefresh(false); });
        // 언어를 바꾸면 말풍선 글을 다시
        var lang = document.getElementById('lang-toggle-btn');
        if (lang) lang.addEventListener('click', function () { setTimeout(_paintChip, 0); });
        // 다른 파일이 KOR/ENG 앞에 배지를 끼워 넣으면(js/64 로그인 배지) 칩을 다시 KOR/ENG 바로 왼쪽으로
        if (lang && lang.parentNode && window.MutationObserver) {
            new MutationObserver(function () { var b = document.getElementById('fx-rate-chip'); if (b && b.nextElementSibling !== lang) _ensureChip(); })
                .observe(lang.parentNode, { childList: true });
        }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _start); else _start();
})();
