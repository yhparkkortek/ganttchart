// 🔁 이미 등록된 3D 를 찾아 유사 대체품으로 쓰기 (2026-12-17 사용자 요청 "이미 등록된 3D 부품을 검색해서 유사 대체품으로 선정할 수 있어야")
//   부품 3D 칸(js/124)에 목록을 붙인다 — 비슷한 것 먼저(종류·핀 수·간격·크기, AI 없음), 검색하면 전부에서. 고르면 이 보드의 패드에 맞대 보고 사람이 확인해 등록한다.
//   모양만 빌린다 — BOM·자재는 안 바뀐다. 저장은 `m3d.sub` = 빌려 온 자재코드(파일은 같은 것을 가리킴), 화면·치수표·STEP 에 '대체' 로 남는다. 진짜 파일을 올리면 저절로 바뀐다.
(function () {
    'use strict';
    var P = window.PCB_SUB = window.PCB_SUB || {
        w: { head: 4, word: 2, pins: 3, pitch: 2, shape: 1, size: 2.5, tok: 1 },   // 점수 — 종류 같음 · 첫 말만 같음 · 핀 수 · 간격 · 줄·방향 · 크기 · 겹치는 말(하나마다, tokMax 까지)
        tokMax: 2, near: 0.2,       // 크기 차이가 평균 이만큼(20%) 안이면 '크기 비슷'
        tabs: 6,                    // 패드가 핀보다 이만큼까지 많으면 껍데기·고정 다리로 본다
        min: 4, show: 30            // 검색 안 할 때 이 점수 미만은 안 보임 · 한 번에 보이는 수
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var clean = function (s) { return String(s || '').replace(/=\s*/g, '').trim(); };
    var info = function (desc) {   // 내역 → 종류·핀 수·(커넥터면) 간격·줄·방향
        var s = clean(desc), h = /^([A-Za-z][A-Za-z_\- ]*?)\s*>/.exec(s), o = { head: h ? h[1].toUpperCase() : '', toks: s.toUpperCase().split(/[,>\s/]+/).filter(function (x) { return x.length >= 3 && !/^[\d.]+$/.test(x); }) };
        o.word = o.head.split(/[ _]/)[0]; var c = window._pcbVarySpec ? window._pcbVarySpec({ p: { desc: s } }) : null, p = /(?:^|,)\s*(\d{1,3})P(?=[,\d]|$)/i.exec(s);
        o.pins = c ? c.pins : p ? +p[1] : 0; if (c) { o.pitch = c.pitch; o.shape = [c.rows, c.right, c.male].join(); } return o;
    };
    /** 줄 하나에 쓸 수 있는 등록된 3D → [{ key, it, score, why:[…] }] 비슷한 순서. q = 찾을 말(비면 비슷한 것만) */
    window._pcbSubRank = function (row, items, q, pads) {   // pads = 도면의 패드 수 — BOM 을 모르는 부품은 내역이 없어 이것으로
        var A = info(row.p.desc || row.p.name), byPad = !A.pins && pads > 1, seen = {}, W = P.w, tk = q && window._searchTokens ? window._searchTokens(q) : [];
        var own = [row.p.sizeL, row.p.sizeW];
        return Object.keys(items || {}).filter(function (k) { var d = items[k].m3d; return d && k !== row.key && !d.sub && d.file; }).map(function (k) {
            var it = items[k], B = info(it.name), s = 0, why = [];
            if (A.head && A.head === B.head) { s += W.head; why.push(_t('같은 종류', 'same type')); } else if (A.word && A.word === B.word) { s += W.word; why.push(_t('종류 비슷', 'similar type')); }
            if (byPad && B.pins) { var gap = pads - B.pins; if (!gap) { s += W.pins; why.push(pads + _t('핀 같음', ' pins')); } else if (gap > 0 && gap <= P.tabs) { s += W.pins * 0.7; why.push(_t(B.pins + '핀 + 고정 다리 ' + gap, B.pins + ' pins + ' + gap + ' tabs')); } else s -= Math.min(W.pins, Math.abs(gap) / 4 + 0.5); }
            if (A.pins && B.pins) { if (A.pins === B.pins) { s += W.pins; why.push(A.pins + _t('핀 같음', ' pins')); } else { s -= Math.min(W.pins, Math.abs(A.pins - B.pins) / 4 + 0.5); why.push(_t('핀 ' + B.pins + '개(이 부품 ' + A.pins + ')', B.pins + ' pins (this: ' + A.pins + ')')); } }
            if (A.pitch && B.pitch) { if (Math.abs(A.pitch - B.pitch) < 0.001) { s += W.pitch; why.push(_t('간격 같음', 'same pitch')); } else { s -= W.pitch; why.push(_t('간격 ' + B.pitch + 'mm', B.pitch + 'mm pitch')); } if (A.shape === B.shape) s += W.shape; }
            if (own[0] && own[1] && it.l && it.w) {   // 방향을 모르니 긴 쪽·짧은 쪽끼리
                var a = own.slice().sort(function (x, y) { return y - x; }), b = [+it.l, +it.w].sort(function (x, y) { return y - x; }), e = (Math.abs(a[0] - b[0]) / Math.max(a[0], b[0]) + Math.abs(a[1] - b[1]) / Math.max(a[1], b[1])) / 2;
                s += W.size * Math.max(-1, 1 - e * 2.5); if (e <= P.near) why.push(_t('크기 비슷', 'similar size'));
            }
            s += Math.min(P.tokMax, A.toks.filter(function (x) { return x !== A.head && x !== A.word && B.toks.indexOf(x) >= 0; }).length) * W.tok;
            return { key: k, it: it, score: s, why: why, pins: B.pins, want: A.pins || (byPad ? pads : 0), off: !!B.pins && (A.pins ? A.pins !== B.pins : byPad && (pads < B.pins || pads - B.pins > P.tabs)) };
        }).filter(function (x) {
            if (!tk.length) return x.score >= P.min;
            var hay = window._pcbLibHay ? window._pcbLibHay(x.key, x.it) : [x.key, clean(x.it.name), x.it.m3d.orig, x.it.l + 'x' + x.it.w + 'x' + x.it.h].join(' '); return window._searchMatchAll(hay, tk);
        }).sort(function (a, b) { return b.score - a.score || (a.key < b.key ? -1 : 1); }).filter(function (x) { if (seen[x.it.m3d.file]) return false; seen[x.it.m3d.file] = 1; return true; });
    };
    // 핀 수가 다르면 할 말 — 자동 맞춤은 '패드마다 핀이 있나' 만 봐서 핀이 남아도 맞았다고 한다
    window._pcbSubWarn = function (row, k, pads) { var o = {}; o[k] = (window._pcbDimsNow() || {})[k]; var x = window._pcbSubRank(row, o, k.replace(/^FAM:/, ''), pads)[0]; return x && x.off ? _t('⚠️ 핀 수가 다릅니다 — 이 3D 는 ' + x.pins + '핀, 이 자리는 ' + x.want + '핀. ', 'Pin count differs (' + x.pins + ' vs ' + x.want + '). ') : ''; };
    var left = function (items) { return Object.keys(items).filter(function (k) { return items[k].m3d && !items[k].m3d.sub; }).length; };
    window._pcbSubRows = function (row, S, cur) {
        var items = window._pcbDimsNow ? window._pcbDimsNow() : {}, L = window._pcbSubRank(row, items, S.q, S.pads);
        if (!L.length) return '<div style="padding:8px; color:#888; line-height:1.45;">' + _esc(S.q ? _t('찾는 3D 가 없습니다 — 품번·종류·자재코드로 찾아 보세요', 'No match') : _t('저절로 고를 만큼 비슷한 3D 가 없습니다. 위 칸에서 찾아 보세요(등록된 3D ' + left(items) + '개)', 'Nothing similar enough — search above')) + '</div>';
        return L.slice(0, P.show).map(function (x) {
            var on = cur === x.key, it = x.it, nm = /^FAM:/.test(x.key) ? _t('대표 ', 'Family ') + x.key.slice(4) : x.key;
            return '<div data-m3sub="' + _esc(x.key) + '" class="ui-hover-rows" title="' + _esc(clean(it.name) + '\n' + (it.m3d.orig || '') + '\n' + _t('누르면 이 보드에 얹어 봅니다(아직 저장 안 함)', 'Click to try it on this board (not saved yet)')) + '" style="padding:5px 8px; border-bottom:1px solid #eef1f4; cursor:pointer; line-height:1.4;' + (on ? ' background:#e3f2f5; box-shadow:inset 3px 0 0 #0b7285;' : '') + '">'
                + '<div style="display:flex; gap:6px;"><b>' + _esc(nm) + '</b><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#555;">' + _esc(clean(it.name)) + '</span></div>'
                + '<div style="color:#888; font-size:11px;">' + _esc([it.l, it.w, it.h].join(' × ') + 'mm' + (x.why.length ? ' · ' + x.why.join(' · ') : '')) + '</div></div>';
        }).join('') + (L.length > P.show ? '<div style="padding:6px 8px; color:#888;">' + _esc(_t('외 ' + (L.length - P.show) + '개 — 더 적어 좁히세요', '+' + (L.length - P.show) + ' more')) + '</div>' : '');
    };
    // S = { open, q, top } — 칸이 다시 그려져도 남는다
    window._pcbSubHtml = function (row, S, cur) {
        return '<div style="margin-top:8px; border:1px solid #dee2e6; border-radius:8px; overflow:hidden;"><div data-m3="subopen" role="button" style="display:flex; align-items:center; gap:6px; padding:6px 8px; background:#f8f9fa; cursor:pointer; font-weight:600;"><span style="flex:1;">🔁 ' + _esc(_t('등록된 3D 에서 유사 대체품 고르기', 'Use a similar registered 3D')) + '</span>' + (S.open ? '▴' : '▾') + '</div>'
            + (S.open ? '<div style="padding:6px 8px 5px;"><input data-m3sq type="text" value="' + _esc(S.q) + '" placeholder="' + _esc(_t('품번·종류·핀 수·자재코드', 'Part no., type, pins, code')) + '" style="width:100%; height:26px; box-sizing:border-box; border:1px solid #ced4da; border-radius:6px; padding:0 8px; font-size:12px;"><div style="color:#888; font-size:11px; line-height:1.4; margin-top:4px;">' + _esc(_t('3D 모양만 빌려 씁니다 — BOM·자재는 바뀌지 않습니다', 'Borrows the 3D shape only — BOM is unchanged')) + '</div></div>'
                + '<div data-m3slist style="max-height:230px; overflow-y:auto; border-top:1px solid #eef1f4;">' + window._pcbSubRows(row, S, cur) + '</div>' : '') + '</div>';
    };
    window._pcbSubName = function (fix) { return fix && fix.m3d && fix.m3d.sub ? String(fix.m3d.sub).replace(/^FAM:/, '') : ''; };
})();
