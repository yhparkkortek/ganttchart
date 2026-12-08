// 📊🖼 [2026-12-08 사용자 요청 "그림이나 이미지로 보여주는 것도 — 둘 다 만들어줘"] AI 문답 그림 말풍선
//
//  ① 차트 — 도구가 이미 계산한 숫자를 SVG 로 그린다(AI 가 숫자를 만들지 않는다, AI 0회).
//     도구 결과(로컬 도구의 반환 객체)에 `visual: { html, title }` 를 실으면 js/40 이 calls 에 싣고,
//     답 말풍선 바로 뒤에 그림 말풍선을 붙인다(`_qaAttachRowChips` 를 감싼다 — 행 칩 표와 같은 자리).
//     그리는 함수는 `window._qaViz` 하나: bars(가로 막대) · grouped(묶은 막대) · timeline(마일스톤) · images(그림 격자).
//  ② 앱에 저장된 그림 — `qa_images` 도구(js/40 레지스트리)가 제품 사진·라벨 도안·부품배치 자료·Document 첨부 그림을 모아
//     썸네일 격자로 보여 준다(누르면 원본 새 탭). 그림은 NAS 에 있고 백엔드 `/doc/get` 으로 읽는다(쓰기 없음).
//  ⚠️ 말풍선 HTML 은 대화 기록(localStorage)에 남는다 — base64 그림(옛 제품 사진)은 싣지 않는다(주소만).
//  ⚠️ 색은 팔레트 변수(--ui-accent 등)로 — 테마를 바꾸면 그림도 따라간다. 텔레그램엔 그림이 안 간다(그림 말풍선 = rawHtml).
//  끄기: localStorage.gantt_qa_visual_off = '1'
(function () {
    'use strict';
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var off = function () { try { return localStorage.getItem('gantt_qa_visual_off') === '1'; } catch (e) { return false; } };
    var BACKEND = window.BACKEND_URL || 'http://127.0.0.1:5000';

    window.QA_VISUAL = window.QA_VISUAL || {
        barMax: 14,          // 막대 최대 개수(나머지는 '기타'로)
        imgMax: 16,          // 그림 격자 최대
        palette: ['var(--ui-accent, #00707d)', '#e8a33d', '#5b8def', '#c0504d', '#8064a2', '#4bacc6', '#9bbb59', '#f79646']
    };
    var P = window.QA_VISUAL;
    var fmt = function (v) { var n = Math.round(v * 100) / 100; return n.toLocaleString('en-US'); };

    function box(title, inner, foot, zoom) {
        return '<div class="qa-viz"' + (zoom ? ' onclick="window._qaVizZoom && window._qaVizZoom(this)" title="' + esc(T('누르면 크게 봅니다', 'Click to enlarge')) + '"' : '')
            + ' style="border:1px solid var(--ui-cell-line, #dde3ea); border-radius:8px; padding:10px 12px; background:#fff; width:620px; max-width:100%; box-sizing:border-box;' + (zoom ? ' cursor:zoom-in;' : '') + '">'
            + (title ? '<div style="font-weight:600; color:var(--ui-accent, #00707d); margin-bottom:6px; font-size:13.5px;">📊 ' + esc(title) + (zoom ? ' <span style="font-weight:400; color:#999; font-size:11px;">🔍 ' + esc(T('누르면 크게', 'click to enlarge')) + '</span>' : '') + '</div>' : '')
            + inner
            + (foot ? '<div style="color:#888; font-size:11px; margin-top:6px;">' + esc(foot) + '</div>' : '')
            + '</div>';
    }

    /** 가로 막대 — items [{label, value, color?, text?}] */
    function bars(o) {
        var items = (o.items || []).filter(function (x) { return x && isFinite(x.value); });
        if (!items.length) return '';
        if (items.length > P.barMax) {
            var rest = items.slice(P.barMax - 1).reduce(function (a, x) { return a + x.value; }, 0);
            items = items.slice(0, P.barMax - 1).concat([{ label: T('기타', 'Other') + ' ' + (o.items.length - P.barMax + 1), value: rest, color: '#bbb' }]);
        }
        var max = Math.max.apply(null, items.map(function (x) { return Math.abs(x.value); })) || 1;
        var W = 460, LW = 160, VW = 80, BW = W - LW - VW, RH = 28, H = items.length * RH + 4;
        var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block; font-family:inherit;" role="img">';
        items.forEach(function (x, i) {
            var y = i * RH + 2, w = Math.max(1, Math.round(Math.abs(x.value) / max * BW));
            var c = x.color || P.palette[o.oneColor ? 0 : i % P.palette.length];
            s += '<text x="' + (LW - 6) + '" y="' + (y + 18) + '" text-anchor="end" font-size="13" fill="#333">' + esc(String(x.label).length > 22 ? String(x.label).slice(0, 21) + '…' : String(x.label)) + '</text>'
               + '<rect x="' + LW + '" y="' + (y + 4) + '" width="' + w + '" height="' + (RH - 9) + '" rx="3" fill="' + c + '"><title>' + esc(x.label + ': ' + (x.text || fmt(x.value))) + '</title></rect>'
               + '<text x="' + (LW + w + 5) + '" y="' + (y + 18) + '" font-size="12.5" fill="#555">' + esc(x.text || (fmt(x.value) + (o.unit || ''))) + '</text>';
        });
        return box(o.title, s + '</svg>', o.foot, true);
    }

    /** 묶은 막대 — groups [{label, values:[{name, value}]}] (예: 모델 × 리비전) */
    function grouped(o) {
        var gs = (o.groups || []).filter(function (g) { return g && (g.values || []).length; });
        if (!gs.length) return '';
        var names = []; gs.forEach(function (g) { g.values.forEach(function (v) { if (names.indexOf(v.name) < 0) names.push(v.name); }); });
        var max = 0; gs.forEach(function (g) { g.values.forEach(function (v) { if (v.value > max) max = v.value; }); });
        max = max || 1;
        var W = 460, LW = 56, BW = W - LW - 160, BH = 19, GAP = 12;
        var H = gs.reduce(function (a, g) { return a + g.values.length * (BH + 3) + GAP; }, 0) + 24;
        var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block; font-family:inherit;" role="img">', y = 2;
        gs.forEach(function (g) {
            var gh = g.values.length * (BH + 3);
            s += '<text x="' + (LW - 8) + '" y="' + (y + gh / 2 + 4) + '" text-anchor="end" font-size="13.5" font-weight="600" fill="#333">' + esc(String(g.label).slice(0, 12)) + '</text>';
            g.values.forEach(function (v) {
                var w = Math.max(1, Math.round(v.value / max * BW)), c = P.palette[names.indexOf(v.name) % P.palette.length];
                s += '<rect x="' + LW + '" y="' + y + '" width="' + w + '" height="' + BH + '" rx="3" fill="' + c + '"><title>' + esc(g.label + ' ' + v.name + ': ' + (o.prefix || '') + fmt(v.value)) + '</title></rect>'
                   + '<text x="' + (LW + w + 5) + '" y="' + (y + 14) + '" font-size="12" fill="#555">' + esc(v.name + ' ' + (o.prefix || '') + fmt(v.value) + (v.note ? ' · ' + v.note : '')) + '</text>';
                y += BH + 3;
            });
            y += GAP;
        });
        // 범례
        var lx = LW;
        names.forEach(function (n, i) {
            s += '<rect x="' + lx + '" y="' + (y + 2) + '" width="12" height="12" rx="2" fill="' + P.palette[i % P.palette.length] + '"/><text x="' + (lx + 16) + '" y="' + (y + 12) + '" font-size="12" fill="#555">' + esc(n) + '</text>';
            lx += 24 + String(n).length * 8;
        });
        return box(o.title, s + '</svg>', o.foot, true);
    }

    /** 마일스톤 타임라인 — stages [{label, plan:'YYYY-MM-DD', actual}] , 오늘 표시 */
    function timeline(o) {
        var pd = function (v) { var m = String(v || '').match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0; };
        var st = (o.stages || []).map(function (x) { return { label: x.label, p: pd(x.plan), a: pd(x.actual), plan: x.plan, actual: x.actual }; }).filter(function (x) { return x.p || x.a; });
        if (!st.length) return '';
        var today = new Date(); today = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
        var ts = []; st.forEach(function (x) { if (x.p) ts.push(x.p); if (x.a) ts.push(x.a); }); ts.push(today);
        var lo = Math.min.apply(null, ts), hi = Math.max.apply(null, ts); if (hi === lo) hi = lo + 86400000;
        var W = 460, LW = 126, PW = W - LW - 16, RH = 27, H = st.length * RH + 38;
        var X = function (t) { return LW + 12 + Math.round((t - lo) / (hi - lo) * (PW - 12)); };
        var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block; font-family:inherit;" role="img">';
        // 달 눈금
        var d0 = new Date(lo); d0 = new Date(d0.getFullYear(), d0.getMonth(), 1);
        var months = 0, step = Math.max(1, Math.ceil(((hi - lo) / 86400000 / 30) / 8));
        for (var d = d0; d.getTime() <= hi && months < 60; d = new Date(d.getFullYear(), d.getMonth() + step, 1), months++) {
            if (d.getTime() < lo) continue;
            var x = X(d.getTime());
            s += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + (H - 20) + '" stroke="#eef1f4"/>'
               + '<text x="' + x + '" y="' + (H - 5) + '" font-size="11.5" fill="#888" text-anchor="middle">' + (d.getFullYear() % 100) + '/' + (d.getMonth() + 1) + '</text>';
        }
        var tx = X(today);
        s += '<line x1="' + tx + '" y1="0" x2="' + tx + '" y2="' + (H - 18) + '" stroke="var(--doc-label-mark, #e03131)" stroke-dasharray="3 3"/>'
           + '<text x="' + tx + '" y="' + (H - 20) + '" font-size="11.5" fill="var(--doc-label-mark, #e03131)" text-anchor="middle">' + T('오늘', 'Today') + '</text>';
        st.forEach(function (x, i) {
            var y = i * RH + 4;
            s += '<text x="' + (LW - 8) + '" y="' + (y + 14) + '" text-anchor="end" font-size="13" fill="#333">' + esc(x.label) + '</text>'
               + '<line x1="' + LW + '" y1="' + (y + 9) + '" x2="' + (LW + PW) + '" y2="' + (y + 9) + '" stroke="#f1f3f5"/>';
            if (x.p) s += '<circle cx="' + X(x.p) + '" cy="' + (y + 9) + '" r="5" fill="#fff" stroke="var(--ui-accent, #00707d)" stroke-width="2"><title>' + esc(x.label + ' ' + T('계획 ', 'plan ') + x.plan) + '</title></circle>';
            if (x.a) s += '<circle cx="' + X(x.a) + '" cy="' + (y + 9) + '" r="4.5" fill="var(--ui-accent, #00707d)"><title>' + esc(x.label + ' ' + T('실적 ', 'actual ') + x.actual) + '</title></circle>';
            if (x.p && x.a && x.p !== x.a) s += '<line x1="' + X(x.p) + '" y1="' + (y + 9) + '" x2="' + X(x.a) + '" y2="' + (y + 9) + '" stroke="var(--ui-accent, #00707d)" stroke-width="1.5" stroke-dasharray="2 2"/>';
        });
        return box(o.title, s + '</svg>', (o.foot || T('○ 계획 · ● 실적 · 빨간 점선 오늘', '○ plan · ● actual · red dashed today')), true);
    }

    /** 그림 격자 — list [{url, title, sub, href?}] */
    function images(o) {
        var list = (o.list || []).filter(function (x) { return x && x.url && !/^data:/i.test(x.url); }).slice(0, P.imgMax);
        if (!list.length) return '';
        var h = '<div style="display:flex; flex-wrap:wrap; gap:8px;">';
        list.forEach(function (x) {
            h += '<a href="' + esc(x.href || x.url) + '" target="_blank" rel="noopener" title="' + esc((x.title || '') + (x.sub ? ' · ' + x.sub : '')) + '" style="display:block; width:180px; text-decoration:none; color:#333;">'
               + '<div style="width:180px; height:135px; border:1px solid var(--ui-cell-line, #dde3ea); border-radius:6px; background:#f8f9fa; display:flex; align-items:center; justify-content:center; overflow:hidden;">'
               + (x.isImg === false ? '<span style="font-size:28px;">📄</span>'
                  : '<img src="' + esc(x.url) + '" loading="lazy" alt="" style="max-width:100%; max-height:100%; object-fit:contain;" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{textContent:\'⚠️\',title:\'그림을 못 불러왔습니다(백엔드·NAS)\'}))">')
               + '</div><div style="font-size:12px; margin-top:3px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(x.title || '') + '</div>'
               + (x.sub ? '<div style="font-size:10.5px; color:#888; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(x.sub) + '</div>' : '')
               + '</a>';
        });
        h += '</div>';
        var more = (o.list || []).length - list.length;
        return box(o.title, h, (more > 0 ? T('외 ' + more + '개 · ', more + ' more · ') : '') + T('누르면 원본이 새 탭에서 열립니다', 'Click to open the original'));
    }
    /** 🔍 누르면 크게 — 같은 그림을 화면 가운데 큰 창으로(바깥·✕·Esc 로 닫기) */
    window._qaVizZoom = function (el) {
        if (!el) return;
        var old = document.getElementById('qa-viz-zoom'); if (old) old.remove();
        var ov = document.createElement('div');
        ov.id = 'qa-viz-zoom';
        ov.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,.45); z-index:100000; display:flex; align-items:center; justify-content:center;';
        var bx = document.createElement('div');
        bx.style.cssText = 'background:#fff; border-radius:10px; padding:14px 16px 10px; width:min(1100px, 92vw); max-height:90vh; overflow:auto; position:relative; box-shadow:0 8px 30px rgba(0,0,0,.3);';
        var cp = el.cloneNode(true);
        cp.removeAttribute('onclick'); cp.removeAttribute('title');
        cp.style.maxWidth = 'none'; cp.style.cursor = 'default'; cp.style.border = 'none';
        Array.prototype.forEach.call(cp.querySelectorAll('span'), function (sp) { if (/🔍/.test(sp.textContent)) sp.remove(); });
        var x = document.createElement('button');
        x.textContent = '✕'; x.title = T('닫기 (Esc)', 'Close (Esc)');
        x.style.cssText = 'position:absolute; top:8px; right:10px; width:28px; height:28px; border:none; background:none; font-size:16px; cursor:pointer;';
        bx.appendChild(x); bx.appendChild(cp); ov.appendChild(bx);
        var close = function () { ov.remove(); document.removeEventListener('keydown', onKey, true); };
        var onKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
        x.onclick = close; ov.onclick = function (e) { if (e.target === ov) close(); };
        document.addEventListener('keydown', onKey, true);
        document.body.appendChild(ov);
    };
    /** 🎯 이슈 카드 보드 — cols [{name, color, cards:[{title, line, meter:{blocked,total}, id, warn}]}] (상태별 칸, 카드 누르면 그 카드 열기) */
    function board(o) {
        var cols = (o.cols || []).filter(function (c) { return c && (c.cards || []).length; });
        if (!cols.length) return '';
        var h = '<div style="display:flex; gap:8px; align-items:flex-start; overflow-x:auto;">';
        cols.forEach(function (c) {
            h += '<div style="flex:1 1 0; min-width:0; background:#f8f9fa; border-radius:8px; padding:6px;">'
               + '<div style="font-weight:600; font-size:13px; color:' + c.color + '; border-bottom:2px solid ' + c.color + '; padding:2px 2px 4px; margin-bottom:6px;">' + esc(c.name) + ' <span style="color:#888; font-weight:400;">' + c.cards.length + '</span></div>';
            c.cards.slice(0, 8).forEach(function (k) {
                var pct = k.meter && k.meter.total ? Math.round(k.meter.blocked / k.meter.total * 100) : 0;
                h += '<div' + (k.id ? ' onclick="event.stopPropagation(); window.wbOpenBundle && window.wbOpenBundle(\'' + esc(String(k.id).replace(/'/g, '')) + '\')" title="' + esc(T('누르면 이 카드를 엽니다', 'Open this card')) + '"' : '')
                   + ' style="background:#fff; border:1px solid var(--ui-cell-line, #dde3ea); border-left:3px solid ' + c.color + '; border-radius:6px; padding:6px 8px; margin-bottom:6px;' + (k.id ? ' cursor:pointer;' : '') + '">'
                   + '<div style="font-size:12.5px; font-weight:600; color:#333; line-height:1.35; overflow-wrap:anywhere;">' + esc(k.title) + '</div>'
                   + (k.line ? '<div style="font-size:11.5px; color:#666; margin-top:3px; line-height:1.35; overflow-wrap:anywhere;">' + esc(k.line) + '</div>' : '')
                   + (k.warn ? '<div style="font-size:11.5px; color:var(--doc-label-mark, #e03131); margin-top:2px;">' + esc(k.warn) + '</div>' : '')
                   + (k.meter && k.meter.total ? '<div style="margin-top:5px; height:6px; background:#eef1f4; border-radius:3px; overflow:hidden;" title="' + esc(T('막힌 업무 ', 'blocked ') + k.meter.blocked + ' / ' + k.meter.total) + '"><div style="height:100%; width:' + Math.max(pct, k.meter.blocked ? 4 : 0) + '%; background:#e03131;"></div></div>'
                        + '<div style="font-size:10.5px; color:#888; margin-top:1px;">' + esc(T('업무 ', 'tasks ') + k.meter.total + (k.meter.blocked ? T(' · 막힌 ', ' · blocked ') + k.meter.blocked : '')) + '</div>' : '')
                   + '</div>';
            });
            if (c.cards.length > 8) h += '<div style="font-size:11px; color:#888;">' + esc(T('외 ' + (c.cards.length - 8) + '장', (c.cards.length - 8) + ' more')) + '</div>';
            h += '</div>';
        });
        h += '</div>';
        return box(o.title, h, o.foot || T('카드를 누르면 이슈 카드 창에서 열립니다 · 빨간 막대 = 막힌 업무 비율', 'Click a card to open it · red bar = blocked share'), true);
    }
    window._qaViz = { board: board, bars: bars, grouped: grouped, timeline: timeline, images: images, box: box };

    // ── 답 말풍선 뒤에 붙이기 — 행 칩 표와 같은 자리(js/04h `_qaAttachRowChips` 를 감싼다) ──
    window._qaPushVisual = function (html) {
        if (!html || off()) return false;
        (window._ganttQaHistory = window._ganttQaHistory || []).push({ role: 'ai', rawHtml: true, text: html, viz: true });
        return true;
    };
    (function wrap(tries) {
        var orig = window._qaAttachRowChips;
        if (typeof orig !== 'function') { if (tries > 0) setTimeout(function () { wrap(tries - 1); }, 500); return; }
        if (orig._vizWrapped) return;
        window._qaAttachRowChips = function (calls) {
            var n = orig.apply(this, arguments) || 0, seen = {};
            (calls || []).forEach(function (c) {
                if (!c || !c.ok || !c.visual) return;
                (Array.isArray(c.visual) ? c.visual : [c.visual]).forEach(function (v) {
                    var h = typeof v === 'string' ? v : (v && v.html);
                    if (!h || seen[h]) return;
                    seen[h] = 1;
                    if (window._qaPushVisual(h)) n++;
                });
            });
            return n;
        };
        window._qaAttachRowChips._vizWrapped = true;
    })(40);

    // ── 🖼 앱에 저장된 그림 모으기 (qa_images 도구) ─────────────────────────
    var IMG_RE = /\.(png|jpe?g|gif|bmp|webp|svg)$/i;
    var urlOf = function (folder, name) { return BACKEND + '/doc/get?folder=' + encodeURIComponent(folder || '') + '&name=' + encodeURIComponent(name || ''); };
    window.QA_IMAGE_KINDS = window.QA_IMAGE_KINDS || [
        { id: 'product', re: /제품\s*사진|사진|photo|외관/i, ko: '제품 사진' },
        { id: 'label', re: /라벨|label|도안/i, ko: '라벨 도안' },
        { id: 'placement', re: /부품\s*배치|배치|도면|분해도|drawing|3d/i, ko: '부품배치 자료' },
        { id: 'doc', re: /첨부|문서|샘플|sample|모델\s*명세|document/i, ko: 'Document 첨부' }
    ];
    window._qaImages = async function (args) {
        var q = String((args && args.q) || '');
        var src = { td: window.tabData || {}, label: (window.projectMeta || {}).프로젝트명 || '', open: true };
        if (window._qaSourcesFor) {
            try { var got = await window._qaSourcesFor(q), s0 = got && got.srcs && got.srcs[0]; if (s0 && !s0.open && s0.td) src = { td: s0.td, label: s0.label, open: false }; } catch (e) { /* 열린 프로젝트 */ }
        }
        var td = src.td || {};
        var want = window.QA_IMAGE_KINDS.filter(function (k) { return k.re.test(q); }).map(function (k) { return k.id; });
        if (!want.length) want = window.QA_IMAGE_KINDS.map(function (k) { return k.id; });
        var units = (window.getMcUnits && src.open ? window.getMcUnits() : (td.mcUnits || [])) || [];
        var wantU = units.filter(function (u) { return u && new RegExp('(^|[^A-Za-z])' + String(u).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z]|$)', 'i').test(q); });
        var uOk = function (u) { return !wantU.length || !u || wantU.indexOf(u) >= 0; };
        var out = [], cnt = {};
        var add = function (kind, x) { cnt[kind] = (cnt[kind] || 0) + 1; x.kind = kind; out.push(x); };
        if (want.indexOf('product') >= 0) {
            (td.productImages || []).forEach(function (p, i) {
                if (!p) return;
                if (p.nasFolder && p.nasName) add('product', { url: urlOf(p.nasFolder, p.nasName), title: T('제품 사진 ', 'Photo ') + (i + 1), sub: p.nasName });
                else cnt.productLegacy = (cnt.productLegacy || 0) + 1;
            });
        }
        if (want.indexOf('label') >= 0) {
            var codes = {};
            Object.keys(td.documents || {}).forEach(function (k) {
                if (k.indexOf('label-spec') !== 0) return;
                var d = td.documents[k] || {}, u = (k.split('#')[1] || '');
                if (!uOk(u)) return;
                var revs = d.revisions || { R: d };
                Object.keys(revs).forEach(function (r) { ((revs[r] || {}).labelItems || []).forEach(function (it) { if (it && /^\d{6}$/.test(String(it.code || '').trim())) codes[String(it.code).trim()] = codes[String(it.code).trim()] || [it.position, it.size].filter(Boolean).join(' '); }); });
            });
            if (Object.keys(codes).length && window._docLabelArtIndex == null && window._docLabelArtLoad) { try { await window._docLabelArtLoad(); } catch (e) { /* 없으면 목록만 */ } }
            var idx = window._docLabelArtIndex || {};
            Object.keys(codes).forEach(function (c) {
                if (idx[c]) add('label', { url: urlOf('라벨도안', idx[c]), title: T('라벨 ', 'Label ') + c, sub: codes[c] });
                else cnt.labelNoArt = (cnt.labelNoArt || 0) + 1;
            });
        }
        if (want.indexOf('placement') >= 0) {
            var bp = td.bomPlacementByUnit || {};
            Object.keys(bp).forEach(function (u) {
                if (!uOk(u)) return;
                ((bp[u] || {}).sheets || []).forEach(function (sh) {
                    var f = sh && sh.file; if (!f || !f.name) return;
                    var img = IMG_RE.test(f.name);
                    add('placement', { url: img ? urlOf(f.folder, f.name) : urlOf(f.folder, f.name), isImg: img, title: sh.title || f.name, sub: (u ? u + ' · ' : '') + (sh.cat || sh.kind || '') + ((sh.marks || []).length ? ' · 핀 ' + sh.marks.length : '') });
                });
            });
        }
        if (want.indexOf('doc') >= 0) {
            Object.keys(td.documents || {}).forEach(function (k) {
                var d = td.documents[k] || {}, u = (k.split('#')[1] || '');
                if (!uOk(u)) return;
                var atts = [d.att || {}]; Object.keys(d.revisions || {}).forEach(function (r) { atts.push((d.revisions[r] || {}).att || {}); });
                atts.forEach(function (att) {
                    Object.keys(att).forEach(function (key) {
                        (Array.isArray(att[key]) ? att[key] : [att[key]]).forEach(function (a) {
                            if (!a || typeof a !== 'object' || !a.folder || !a.name || !IMG_RE.test(a.name)) return;
                            add('doc', { url: urlOf(a.folder, a.name), title: a.name, sub: k.replace(/#.*/, '') + (u ? ' · ' + u : '') });
                        });
                    });
                });
            });
        }
        var kinds = window.QA_IMAGE_KINDS.filter(function (k) { return want.indexOf(k.id) >= 0; });
        var sum = ['■ 프로젝트 ' + src.label + (src.open ? ' (지금 열린 프로젝트)' : ' (그 프로젝트 파일에서)') + ' — 앱에 저장된 그림 ' + out.length + '개'];
        kinds.forEach(function (k) { sum.push('- ' + k.ko + ': ' + (cnt[k.id] || 0) + '개'); });
        if (cnt.productLegacy) sum.push('  (옛 방식으로 프로젝트 파일 안에 든 제품 사진 ' + cnt.productLegacy + '장은 여기 못 보인다 — Summary 에서 보라)');
        if (cnt.labelNoArt) sum.push('  (라벨 코드 중 도안이 아직 없는 것 ' + cnt.labelNoArt + '개)');
        out.slice(0, 30).forEach(function (x) { sum.push('  · ' + x.title + (x.sub ? ' (' + x.sub + ')' : '')); });
        sum.push(out.length ? '(그림은 답 아래 그림 말풍선으로 따로 보인다 — 답에는 개수와 무엇인지만 짧게 적어라.)' : '(그림이 없다 — 어디서 올리는지 알려 줘라: 제품 사진=Summary, 라벨 도안=문서 ▸ 라벨사양서, 부품배치=BOM ▸ 부품배치)');
        var html = images({ title: src.label + ' — ' + kinds.map(function (k) { return k.ko; }).join(' · '), list: out });
        return { count: out.length, summary: sum.join('\n'), visual: html ? { html: html } : null };
    };
})();
