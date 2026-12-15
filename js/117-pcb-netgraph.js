// 🔗 연결도(2026-12-15 사용자 요청) — 고른 부품 하나와 직접 이어진 부품·핀·넷만 작은 회로도처럼 그린다.
//    원본 회로도(.sch·.dsn)는 앱이 못 읽고 팀원 PC 엔 툴도 없다 → 정식 회로도는 PDF, "이 부품이 어디에 붙나"는 보드 자료의 넷 정보로.
//    재료는 js/115 가 읽은 info.nets(PADS .asc/.pcb · 넷리스트 .NET)뿐 — 거버 동박 연결(근사)은 쓰지 않는다. 외부 라이브러리·AI 없음.
//    화면(창·누르기)은 js/94, 여기는 순수 계산 _pcbNetGraph(info, 대상, 옵션) → 모델, _pcbNetGraphSvg(모델, 폭) → SVG 글.
(function () {
    var P = window.PCB_NETGRAPH = {
        railRe: /^(?:[A-Z]{0,4}_?GND|[ADP]?VSS|[A-Z]{0,3}VCC|[A-Z]{0,3}VDD|[+-]\d+(?:[.V_]|$)|\d+(?:[.P]\d+)?V\d*|VBUS|VBAT|VIN|GND|EARTH)/i,   // 전원·접지 이름
        railMin: 7,    // 이름이 전원이라도 핀이 이보다 적으면 그냥 펼쳐 그린다(레귤레이터 출력 등)
        bigNet: 13,    // 이름과 상관없이 핀이 이만큼이면 접는다
        perNet: 6,     // 부품 보기: 넷 하나에 그릴 이웃 수(나머지는 '외 N')
        maxNets: 60,   // 부품 보기: 처음에 그릴 넷 수
        maxParts: 80   // 넷 보기: 그릴 부품 수
    };
    var nat = function (a, b) { return String(a).localeCompare(String(b), 'en', { numeric: true }); };
    var T = function (ko, en) { return window._t ? window._t(ko, en) : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

    // { U1: { 1:'NET1', … } } — 핀 → 넷 (한 번만 만들어 둔다)
    var indexOf = function (info) {
        if (info._ngIdx) return info._ngIdx;
        var by = Object.create(null);
        Object.keys(info.nets || {}).forEach(function (n) {
            (info.nets[n].pins || []).forEach(function (pp) {
                var i = pp.indexOf('.'); if (i < 1) return;
                var r = pp.slice(0, i); (by[r] = by[r] || Object.create(null))[pp.slice(i + 1)] = n;
            });
        });
        Object.defineProperty(info, '_ngIdx', { value: by, enumerable: false });
        return by;
    };
    window._pcbNetGraphOk = function (info) { return !!(info && info.nets) && Object.keys(info.nets).some(function (n) { return (info.nets[n].pins || []).length > 1; }); };

    // 대상 { ref } 또는 { net } · 옵션 { all: 넷 전부, bomOf(ref) → {code, desc} | null, bomKnown: BOM 에 없다고 말해도 되나 }
    window._pcbNetGraph = function (info, target, opt) {
        opt = opt || {};
        var by = indexOf(info), parts = info.parts || {}, comps = info.comps || {};
        var meta = function (ref) {
            var p = parts[ref] || comps[ref] || {}, b = opt.bomOf ? opt.bomOf(ref) : null;
            return { ref: ref, val: String(p.val || p.type || p.foot || ''), side: p.side || '', code: b ? b.code : '', desc: b ? b.desc || '' : '', noBom: !b && !!opt.bomKnown };
        };
        // 넷 위의 부품들(같은 부품의 핀은 한 칸으로). 핀 2개짜리(저항·콘덴서)는 건너편 넷도 — 회로를 읽는 데 그게 필요하다
        var others = function (net, except) {
            var m = Object.create(null);
            (info.nets[net].pins || []).forEach(function (pp) { var i = pp.indexOf('.'), r = pp.slice(0, i); if (i < 1 || r === except) return; (m[r] = m[r] || []).push(pp.slice(i + 1)); });
            return Object.keys(m).map(function (r) {
                var o = meta(r), all = Object.keys(by[r] || {}); o.pins = m[r].sort(nat); o.nPins = all.length;
                if (all.length === 2) { var f = all.map(function (k) { return by[r][k]; }).filter(function (n) { return n !== net; })[0]; if (f) o.far = f; }
                return o;
            }).sort(function (a, b) { return (b.nPins > 2) - (a.nPins > 2) || nat(a.ref, b.ref); });
        };
        var nPin = function (n) { return (info.nets[n].pins || []).length; };
        if (target.net) {
            if (!info.nets[target.net]) return null;
            var ps = others(target.net, ''), cut = opt.all ? ps : ps.slice(0, P.maxParts);
            return { kind: 'net', net: target.net, nPins: nPin(target.net), nParts: ps.length, hidden: ps.length - cut.length, rows: cut.map(function (o) { return { net: target.net, pins: [], nbs: [o], more: 0 }; }) };
        }
        var my = by[target.ref]; if (!my && !parts[target.ref]) return null;
        var nets = Object.create(null); Object.keys(my || {}).forEach(function (k) { (nets[my[k]] = nets[my[k]] || []).push(k); });
        var rows = Object.keys(nets).map(function (n) {
            var c = nPin(n), rail = c >= P.bigNet || (P.railRe.test(n) && c >= P.railMin), o = others(n, target.ref);
            return { net: n, pins: nets[n].sort(nat), rail: rail, nPins: c, nbs: rail ? [] : o.slice(0, P.perNet), more: rail ? o.length : Math.max(0, o.length - P.perNet) };
        }).sort(function (a, b) { return (a.rail ? 1 : 0) - (b.rail ? 1 : 0) || nat(a.pins[0], b.pins[0]); });
        var show = opt.all ? rows : rows.slice(0, P.maxNets), me = meta(target.ref);
        var nc = Object.keys((parts[target.ref] || {}).pins || {}).filter(function (k) { return !(my && my[k]); });
        return { kind: 'part', ref: target.ref, me: me, hidden: rows.length - show.length, rows: show, nc: nc.sort(nat), nSignal: rows.filter(function (r) { return !r.rail; }).length, nRail: rows.filter(function (r) { return r.rail; }).length };
    };

    var cut = function (s, px, size) {   // 글자 폭 어림으로 자르기(한글 1, 그 밖 0.6)
        s = String(s || ''); var w = 0;
        for (var i = 0; i < s.length; i++) { w += (s.charCodeAt(i) > 0x2e80 ? 1 : 0.6) * size; if (w > px) return s.slice(0, Math.max(1, i - 1)) + '…'; }
        return s;
    };
    // 가운데 = 고른 부품(또는 넷), 양옆 = 이어진 부품. 줄을 위에서부터 짧은 쪽에 놓아 두 쪽 높이를 맞춘다 — 선이 서로 안 겹친다.
    window._pcbNetGraphSvg = function (g, width, hlNet) {
        var LH = 32, GAP = 10, W = Math.max(350, Math.floor(width || 800)), one = W < 560;   // 좁은 창(목록을 편 600px 창)에선 한쪽으로만 — 옆으로 밀지 않게
        var nb = one ? Math.max(130, W * 0.38) : Math.max(132, Math.min(230, W * 0.23)), cw = one ? Math.max(96, W * 0.25) : Math.max(120, Math.min(200, W * 0.19));
        var gap = one ? W - nb - cw - 12 : (W - 2 * nb - cw - 12) / 2, cx = one ? 6 : 6 + nb + gap, H = [12, 12], s = '', AC = 'var(--ui-accent, #00707d)';
        var rowH = function (r) { return Math.max(1, r.nbs.length + (r.nbs.length && r.more ? 1 : 0)) * LH + GAP - (r.rail ? 6 : 0); };
        var put = g.rows.map(function (r) { var k = one || H[0] > H[1] ? 1 : 0, y = H[k]; H[k] += rowH(r); return { r: r, k: k, y: y }; });
        var h = Math.max(H[0], H[1], 60) + 8;
        var box = function (o, x, y) {
            var t1 = o.ref + '.' + o.pins.slice(0, 3).join(',') + (o.pins.length > 3 ? '…' : ''), t2 = o.far ? '→ ' + o.far : (o.desc || '');
            var tip = o.ref + (o.val ? ' · ' + o.val : '') + (o.code ? '\nBOM ' + o.code + ' ' + o.desc : o.noBom ? '\n' + T('BOM 설치지점에 없음(미실장일 수 있음)', 'not in BOM install points') : '') + '\n' + T('핀 ', 'pins ') + o.pins.join(', ') + (o.far ? '\n' + T('건너편 넷 ', 'other side ') + o.far : '') + '\n' + T('누르면 이 부품을 가운데로', 'Click to centre this part');
            return '<g data-ng-ref="' + esc(o.ref) + '" style="cursor:pointer;"><title>' + esc(tip) + '</title><rect x="' + x + '" y="' + y + '" width="' + nb + '" height="' + (LH - 5) + '" rx="4" fill="#fff" stroke="' + (o.noBom ? '#b26a00' : '#9aa5b1') + '"' + (o.noBom ? ' stroke-dasharray="4 3"' : '') + '/>'
                + '<text x="' + (x + 7) + '" y="' + (y + 11.5) + '" font-size="11.5" fill="#222"><tspan font-weight="700">' + esc(t1) + '</tspan><tspan dx="6" fill="#555">' + esc(cut(o.val, nb - 24 - t1.length * 7, 11)) + '</tspan></text>'
                + '<text x="' + (x + 7) + '" y="' + (y + 23.5) + '" font-size="10.5" fill="' + (o.far ? AC : '#888') + '"' + (o.far ? ' data-ng-net="' + esc(o.far) + '"' : '') + '>' + esc(cut(t2, nb - 14, 10)) + '</text></g>';
        };
        put.forEach(function (q) {
            var r = q.r, L = q.k === 0, sg = L ? -1 : 1, edge = L ? cx : cx + cw, nx = L ? 6 + nb : cx + cw + gap, bus = nx - sg * 14, n = r.nbs.length + (r.nbs.length && r.more ? 1 : 0);
            var y0 = q.y + (LH - 5) / 2, on = hlNet && hlNet === r.net, col = on ? '#e8590c' : r.rail ? '#868e96' : AC, sw = on ? 2.4 : 1.4, ln = function (x1, y1, x2, y2) { return 'M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2; };
            var d = ln(edge, y0, r.nbs.length ? bus : edge + sg * 18, y0);
            if (r.nbs.length) {
                if (n > 1) d += ln(bus, y0, bus, y0 + (n - 1) * LH);
                for (var i = 0; i < n; i++) d += ln(bus, y0 + i * LH, nx, y0 + i * LH);
            }
            s += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + sw + '"/>';
            if (n > 1) for (var j = 0; j < n - 1; j++) s += '<circle cx="' + bus + '" cy="' + (y0 + j * LH) + '" r="2.6" fill="' + col + '"/>';
            if (g.kind === 'part') {
                // 넷 이름(선 위) · 전원처럼 접은 넷은 꼬리표
                var tx = edge + sg * 6, an = L ? 'end' : 'start', tail = r.rail ? ' · ' + T('핀 ', 'pins ') + r.nPins : '';
                s += '<g data-ng-net="' + esc(r.net) + '" style="cursor:pointer;"><title>' + esc(r.net + ' · ' + T('핀 ', 'pins ') + (r.nPins || 0) + '\n' + T('누르면 이 넷에 붙은 부품을 모두 보여 줍니다', 'Click to list every part on this net')) + '</title>'
                    + '<text x="' + (r.rail ? edge + sg * 22 : tx) + '" y="' + (r.rail ? y0 + 3.5 : y0 - 4) + '" text-anchor="' + an + '" font-size="11" font-weight="' + (on ? 700 : 600) + '" fill="' + (r.rail ? (on ? col : '#495057') : col) + '">' + esc(cut(r.net + tail, gap - (r.rail ? 24 : 12), 11)) + '</text></g>';
                // 핀 번호(상자 안)
                s += '<text x="' + (edge - sg * 6) + '" y="' + (y0 + 4) + '" text-anchor="' + (L ? 'start' : 'end') + '" font-size="10.5" fill="#333">' + esc(cut(r.pins.join(','), cw * 0.42, 10)) + '</text>';
                if (!r.nbs.length && !r.more) s += '<text x="' + (edge + sg * 22) + '" y="' + (y0 + 14) + '" text-anchor="' + an + '" font-size="10" fill="#888">' + esc(T('이어진 부품 없음', 'nothing else')) + '</text>';
            }
            r.nbs.forEach(function (o, i2) { s += box(o, L ? 6 : nx, q.y + i2 * LH); });
            if (r.nbs.length && r.more) s += '<g data-ng-net="' + esc(r.net) + '" style="cursor:pointer;"><text x="' + (L ? nx - 7 : nx + 7) + '" y="' + (y0 + (n - 1) * LH + 4) + '" text-anchor="' + (L ? 'end' : 'start') + '" font-size="11" fill="' + AC + '" text-decoration="underline">' + esc(T('외 ' + r.more + '개 부품', '+' + r.more + ' parts')) + '</text></g>';
        });
        var my = Math.min(h / 2, 110), ttl = g.kind === 'part' ? g.ref : g.net, sub = g.kind === 'part' ? g.me.val : T('핀 ' + g.nPins + ' · 부품 ' + g.nParts, g.nPins + ' pins · ' + g.nParts + ' parts');
        var inner = cw * (g.kind === 'part' ? 0.5 : 0.94);
        s = '<rect x="' + cx + '" y="6" width="' + cw + '" height="' + (h - 12) + '" rx="5" fill="var(--ui-head-tint, #e0f5f7)" fill-opacity=".45" stroke="' + AC + '" stroke-width="1.8" pointer-events="none"/>' + s
            + '<text x="' + (cx + cw / 2) + '" y="' + (my - 2) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#222">' + esc(cut(ttl, inner, 13)) + '</text>'
            + '<text x="' + (cx + cw / 2) + '" y="' + (my + 14) + '" text-anchor="middle" font-size="10.5" fill="#555">' + esc(cut(sub, inner, 10)) + '</text>';
        return '<svg class="ng-svg" xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + h + '" viewBox="0 0 ' + W + ' ' + h + '" style="display:block; font-family:inherit;">' + s + '</svg>';
    };
})();
