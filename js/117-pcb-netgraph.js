// 🔗 연결도(2026-12-15 사용자 요청) — 고른 부품 하나와 직접 이어진 부품·핀·넷만 작은 회로도처럼 그린다.
//    원본 회로도(.sch·.dsn)는 앱이 못 읽고 팀원 PC 엔 툴도 없다 → 정식 회로도는 PDF, "이 부품이 어디에 붙나"는 보드 자료의 넷 정보로.
//    재료는 js/115 가 읽은 info.nets(PADS .asc/.pcb · 넷리스트 .NET)뿐 — 거버 동박 연결(근사)은 쓰지 않는다. 외부 라이브러리·AI 없음.
//    여기는 계산 _pcbNetGraph → 그림 _pcbNetView(하나)·_pcbNetWhole(전체)·_pcbSchView(회로도 PDF) → 붙이기·이동·강조 _pcbNetMount. 무엇을 띄울지는 js/94.
(function () {
    var P = window.PCB_NETGRAPH = {
        railRe: /^(?:[A-Z]{0,4}_?GND|[ADP]?VSS|[A-Z]{0,3}VCC|[A-Z]{0,3}VDD|[+-]\d+(?:[.V_]|$)|\d+(?:[.P]\d+)?V\d*|VBUS|VBAT|VIN|GND|EARTH)/i,   // 전원·접지 이름
        railMin: 7,    // 이름이 전원이라도 핀이 이보다 적으면 그냥 펼쳐 그린다(레귤레이터 출력 등)
        bigNet: 13,    // 이름과 상관없이 핀이 이만큼이면 접는다
        perNet: 6,     // 부품 보기: 넷 하나에 그릴 이웃 수(나머지는 '외 N')
        maxNets: 60,   // 부품 보기: 처음에 그릴 넷 수
        maxParts: 80,  // 넷 보기: 그릴 부품 수
        perSub: 4,     // 다음 단계에서 넷 하나에 그릴 부품 수
        expMax: 24,    // ＋ 로 부품을 펼칠 때 그릴 넷 수
        netDeepMax: 24, // 넷 보기에서 부품이 이보다 많으면 다음 단계는 안 그린다
        boxMax: 168, netMax: 130,     // 상자·넷 이름 최대 폭(px)
        fitMin: 0.8, fitMax: 1.2, readK: 0.55,   // 처음 배율 범위 · 이보다 작으면 고를 때 확대
        wholeDepth: 2, maxLinks: 14,  // 전체 연결도: 단계 · 같은 넷을 잇는 점선 수
        splitMinW: 1200, // 도면 칸 폭이 이보다 넓으면 처음에 좌우 분할, 좁으면 하나만 크게 + 오가기 칩
        schGap: 16, schBase: 2, schRead: 2.5, schGo: 4, schMax: 24, schHit: 0.3   // 회로도 PDF: 쪽 사이 · 밑그림 배율 · 읽히는 배율 · 고를 때 배율 · 최대 · 이 보드 회로도로 보는 부품 비율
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

    // ───────── 그리기 (2026-12-15 2차 사용자 요청 "여백이 많다 · 이전 이후도 · 끌어서 이동 · 전체 연결도") ─────────
    //    상자는 한 줄, 칸 폭은 글자에 맞춘다. 남는 폭엔 저항·콘덴서 건너편 부품(앞뒤 N단계)을 이어 그린다.
    //    ⚠️ 넷 정보엔 신호 방향이 없다 — 왼쪽/오른쪽은 입력/출력이 아니라 자리 나눔일 뿐이다.
    var FS = 11, BH = 18, RH = 22, AC = 'var(--ui-accent, #00707d)';
    var tw = function (s, fs) { s = String(s || ''); var w = 0; for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) > 0x2e80 ? 1 : 0.6; return Math.ceil(w * (fs || FS)); };
    var cut = function (s, px, fs) {
        s = String(s || ''); if (tw(s, fs) <= px) return s;
        while (s.length > 1 && tw(s + '…', fs) > px) s = s.slice(0, -1);
        return s + '…';
    };
    var isRail = function (info, n) { var c = (info.nets[n].pins || []).length; return c >= P.bigNet || (P.railRe.test(n) && c >= P.railMin); };
    var boxText = function (o) {
        var t = o.ref + '.' + o.pins.slice(0, 3).join(',') + (o.pins.length > 3 ? '…' : '');
        return { t: t, v: cut(o.val, Math.max(0, P.boxMax - 14 - tw(t, FS)), FS) };
    };

    // 대상 하나(부품·넷)를 가운데 둔 그림 한 덩이 → { g, w, h, cx, svg, refs:{}, nets:{} }. 옵션: depth(앞뒤 단계) · exp{길:true}(사람이 ＋ 로 펼친 곳) · _pcbNetGraph 옵션
    window._pcbNetView = function (info, target, opt) {
        opt = opt || {};
        var g = window._pcbNetGraph(info, target, opt); if (!g) return null;
        var by = indexOf(info), D = Math.max(1, opt.depth || 1), exp = opt.exp || {}, refs = {}, nets = {}, seen = {};
        if (g.kind === 'net' && g.rows.length > P.netDeepMax) D = 1;   // 전원처럼 부품이 많은 넷은 붙은 부품만
        if (g.kind === 'part') refs[g.ref] = 1; else { nets[g.net] = 1; seen[g.net] = 1; }
        g.rows.forEach(function (r) { seen[r.net] = 1; nets[r.net] = 1; });
        // ── 다음 단계 펼치기 — 가까운 단계부터(넷 하나는 한 번만 펼친다, 되풀이는 넷 이름만)
        var queue = [], add = function (o, net, path) { var n = { o: o, net: net, path: path, outs: [] }; refs[o.ref] = 1; return n; };
        var roots = g.rows.map(function (r) { return r.nbs.map(function (o) { var n = add(o, r.net, r.net + '/' + o.ref); queue.push([n, 1]); return n; }); });
        while (queue.length) {
            var q = queue.shift(), nd = q[0], lv = q[1], ref = nd.o.ref, m = by[ref] || {}, my = Object.create(null);
            Object.keys(m).forEach(function (k) { if (m[k] !== nd.net) (my[m[k]] = my[m[k]] || []).push(k); });
            var far = Object.keys(my), two = Object.keys(m).length === 2, on = !!exp[nd.path];
            if (!two) {
                var sig = far.filter(function (n) { return !isRail(info, n) && (info.nets[n].pins || []).length > 1; });
                nd.can = sig.length; nd.on = on; if (!on) continue;
                far = sig.sort(function (a, b) { return nat(my[a][0], my[b][0]); }); nd.cut = Math.max(0, far.length - P.expMax); far = far.slice(0, P.expMax);
            }
            far.forEach(function (n) {
                var out = { net: n, pins: two ? [] : my[n].sort(nat), items: [], more: 0, rail: isRail(info, n) }; nets[n] = 1; nd.outs.push(out);
                if (out.rail || seen[n]) return;
                var all = window._pcbNetGraph(info, { net: n }, { bomOf: opt.bomOf, bomKnown: opt.bomKnown, all: true }).rows.map(function (r) { return r.nbs[0]; }).filter(function (o) { return o.ref !== ref; });
                if (!all.length) return;
                if (lv >= D && !on) { if (two) { nd.can = all.length; nd.on = false; } return; }
                if (two && on) nd.on = nd.can = true;
                seen[n] = 1;
                out.items = all.slice(0, P.perSub).map(function (o) { var c = add(o, n, nd.path + '>' + n + '/' + o.ref); queue.push([c, lv + 1]); return c; });
                out.more = all.length - out.items.length;
            });
        }
        // ── 높이(줄 수)
        var hN = function (n) { return Math.max(1, n.outs.reduce(function (s, u) { return s + hO(u.items, u.more); }, 0)); };
        var hO = function (items, more) { return Math.max(1, items.reduce(function (s, c) { return s + (c.h = hN(c)); }, 0) + (more ? 1 : 0)); };
        // ── 두 쪽으로 나누기: 위에서부터 짧은 쪽에(선이 서로 안 겹친다)
        var H = [0, 0], put = g.rows.map(function (r, i) {
            var h = hO(roots[i], r.nbs.length ? r.more : 0), k = H[0] > H[1] ? 1 : 0, y = H[k]; H[k] += h + (r.nbs.length > 1 ? 0.25 : 0);
            return { r: r, items: roots[i], k: k, y: y };
        });
        // ── 칸 폭: 단계마다 가장 긴 글자에 맞춘다
        var boxW = [[], []], gapW = [[], []], wN = function (n) { var t = boxText(n.o); return Math.max(54, tw(t.t, FS) * 1.06 + (t.v ? tw(t.v, FS) + 6 : 0) + 13); };
        var lab = function (n) { return cut(n, P.netMax, 10.5); };
        var outName = function (u) { return (u.pins.length ? u.pins.slice(0, 2).join(',') + ' ' : '') + lab(u.net); };
        var walk = function (k, d, items, txt) {
            if (!items.length) return;
            gapW[k][d] = Math.max(gapW[k][d] || 0, (txt ? tw(txt, 10.5) + 8 : 0) + (items.length > 1 ? 18 : 12));
            items.forEach(function (n) { n.w = wN(n); boxW[k][d] = Math.max(boxW[k][d] || 0, n.w); n.outs.forEach(function (u) { walk(k, d + 1, u.items, outName(u)); }); });
        };
        put.forEach(function (p) { walk(p.k, 0, p.items, g.kind === 'part' ? lab(p.r.net) : ''); });
        var ext = [0, 0], s = '', pinT = function (r) { return cut(r.pins.join(','), 74, 10); };
        var pw = [0, 1].map(function (k) { return put.reduce(function (m, p) { return p.k === k ? Math.max(m, tw(pinT(p.r), 10)) : m; }, 0); });
        var ttl = g.kind === 'part' ? g.ref : g.net, sub = g.kind === 'part' ? cut(g.me.val, 130, 10) : T('핀 ' + g.nPins + ' · 부품 ' + g.nParts, g.nPins + ' pins · ' + g.nParts + ' parts');
        var cw = Math.max(64, pw[0] + pw[1] + 22, tw(ttl, 13) + 16, tw(sub, 10) + 12), Y0 = 34, yy = function (row) { return Y0 + 6 + row * RH + RH / 2; };
        var X = function (k, v) { return k ? cw + v : -v; };   // k=1 오른쪽, 0 왼쪽(거울)
        var P2 = function (k, x1, y1, x2, y2) { return 'M' + X(k, x1) + ' ' + y1 + 'L' + X(k, x2) + ' ' + y2; };
        var wire = function (net, d, rail) { s += '<path class="ng-w' + (rail ? ' ng-r' : '') + '" data-ng-net="' + esc(net) + '" d="' + d + '"/>'; };
        var text = function (k, x, y, t, cls) { s += '<text class="' + cls + '" x="' + X(k, x) + '" y="' + y + '" text-anchor="' + (k ? 'start' : 'end') + '">' + esc(t) + '</text>'; };
        var label = function (k, x, y, net, txt, rail) {
            s += '<g class="ng-n' + (rail ? ' ng-r' : '') + '" data-ng-net="' + esc(net) + '"><title>' + esc(net + ' · ' + T('핀 ', 'pins ') + (info.nets[net].pins || []).length + '\n' + T('누르면 강조 · 두 번 누르면 이 넷의 부품 모두', 'Click: highlight · double-click: every part on this net')) + '</title>'; text(k, x, y, txt, ''); s += '</g>';
            ext[k] = Math.max(ext[k], x + tw(txt, 10.5));
        };
        // 넷 하나: 줄기(x0,y) → 세로 모선 → 상자들
        var drawOut = function (k, d, x0, colX, row, net, items, more, named, rail) {
            var y = yy(row), bx = colX + gapW[k][d], bus = bx - 10, r = row, last = y, many = items.length > 1 || more, path = P2(k, x0, y, many ? bus : bx, y), dots = '';
            items.forEach(function (c) {
                var cy = yy(r); if (many) { path += P2(k, bus, cy, bx, cy); dots += '<circle class="ng-d" cx="' + X(k, bus) + '" cy="' + cy + '" r="2"/>'; }
                last = cy; c.row = r; r += c.h;
            });
            if (more) { last = yy(r); path += P2(k, bus, last, bx, last); }
            if (last > y) path += P2(k, bus, y, bus, last);
            wire(net, path, rail); s += dots;
            if (named) label(k, x0 + 5, y - 3, net, named, rail);
            items.forEach(function (c) { drawNode(k, d, bx, c); });
            if (more) { s += '<g class="ng-more" data-ng-open="' + esc(net) + '">'; text(k, bx + 4, last + 4, T('외 ' + more + '개 부품', '+' + more + ' parts'), ''); s += '</g>'; ext[k] = Math.max(ext[k], bx + 74); }
        };
        var drawNode = function (k, d, x, n) {
            var o = n.o, y = yy(n.row), t = boxText(o), w = n.w, hh = BH, r = n.row, lastO = n.row, rx = k ? X(k, x) : X(k, x + w);
            n.outs.forEach(function (u) { u.row = r; lastO = r; r += hO(u.items, u.more); });
            if (n.outs.length > 1) hh = BH + (lastO - n.row) * RH;
            var tip = o.ref + (o.val ? ' · ' + o.val : '') + (o.code ? '\nBOM ' + o.code + ' ' + o.desc : o.noBom ? '\n' + T('BOM 설치지점에 없음(미실장일 수 있음)', 'not in BOM install points') : '') + '\n' + T('핀 ', 'pins ') + o.pins.join(', ') + ' / ' + o.nPins + '\n' + T('누르면 강조 · 두 번 누르면 이 부품을 가운데로', 'Click: highlight · double-click: centre this part');
            s += '<g class="ng-p' + (o.noBom ? ' ng-nb' : '') + '" data-ng-ref="' + esc(o.ref) + '"><title>' + esc(tip) + '</title><rect x="' + rx + '" y="' + (y - BH / 2) + '" width="' + w + '" height="' + hh + '" rx="3"/>'
                + '<text x="' + (rx + 6) + '" y="' + (y + 4) + '"><tspan font-weight="700">' + esc(t.t) + '</tspan>' + (t.v ? '<tspan dx="5" class="ng-v">' + esc(t.v) + '</tspan>' : '') + '</text></g>';
            ext[k] = Math.max(ext[k], x + w);
            n.outs.forEach(function (u) {
                var nm = outName(u);
                if (u.items.length) drawOut(k, d + 1, x + w, x + boxW[k][d], u.row, u.net, u.items, u.more, nm, false);
                else { var yo = yy(u.row); wire(u.net, P2(k, x + w, yo, x + w + 8, yo), u.rail); label(k, x + w + 11, yo + 4, u.net, nm, u.rail); }
            });
            if (n.can) {   // ＋ 펼치기 / － 접기
                var tail = n.outs.length === 1 && !n.outs[0].items.length ? 20 + tw(lab(n.outs[0].net), 10.5) : n.on ? 0 : 8, bx = X(k, x + w + tail), by2 = n.on && n.outs.length ? y - BH / 2 : y;
                s += '<g class="ng-x" data-ng-exp="' + esc(n.path) + '"><title>' + esc(n.on ? T('접기', 'Collapse') : T('이 부품에서 이어지는 다음 부품 펼치기', 'Expand onward')) + '</title><circle cx="' + bx + '" cy="' + by2 + '" r="6"/><text x="' + bx + '" y="' + (by2 + 4) + '" text-anchor="middle">' + (n.on ? '−' : '+') + '</text></g>';
                ext[k] = Math.max(ext[k], x + w + tail + 8);
            }
            if (n.cut && n.on) text(k, x + w + 12, y + hh, T('외 넷 ' + n.cut, '+' + n.cut + ' nets'), 'ng-v');
        };
        put.forEach(function (p) {
            var r = p.r, y = yy(p.y), k = p.k;
            if (p.items.length) drawOut(k, 0, 0, 0, p.y, r.net, p.items, r.more, g.kind === 'part' ? lab(r.net) : '', r.rail);
            else {
                wire(r.net, P2(k, 0, y, 10, y), r.rail);
                label(k, 13, y + 4, r.net, lab(r.net) + (r.rail ? ' · ' + T('핀 ', 'pins ') + r.nPins : ' · ' + T('이어진 부품 없음', 'nothing else')), r.rail);
            }
            if (r.pins.length) s += '<text class="ng-pin" x="' + (k ? cw - 5 : 5) + '" y="' + (y + 3.5) + '" text-anchor="' + (k ? 'end' : 'start') + '">' + esc(pinT(r)) + '</text>';
        });
        var h = Math.max(Y0 + 10, Y0 + 12 + Math.max(H[0], H[1]) * RH), attr = g.kind === 'part' ? 'data-ng-ref="' + esc(g.ref) + '"' : 'data-ng-net="' + esc(g.net) + '"';
        s = '<g class="ng-c" ' + attr + '><title>' + esc(ttl + (g.kind === 'part' ? ' · ' + g.me.val + (g.me.code ? '\nBOM ' + g.me.code + ' ' + g.me.desc : '') : '')) + '</title><rect x="0" y="0" width="' + cw + '" height="' + h + '" rx="4"/>'
            + '<text x="' + cw / 2 + '" y="16" text-anchor="middle" font-weight="700">' + esc(ttl) + '</text><text class="ng-v" x="' + cw / 2 + '" y="29" text-anchor="middle">' + esc(sub) + '</text></g>' + s;
        var L = Math.ceil(ext[0]) + 8;
        return { g: g, w: L + cw + Math.ceil(ext[1]) + 8, h: h + 2, cx: L + cw / 2, refs: refs, nets: nets, svg: '<g transform="translate(' + L + ' 1)">' + s + '</g>' };
    };

    // 🗺 전체 연결도 — 핀 3개 이상인 부품마다 한 덩이(저항·콘덴서는 그 사이에), 전원 사이 부품은 묶음으로. 보드의 모든 부품·넷이 한 번은 나온다
    window._pcbNetWhole = function (info, opt) {
        opt = opt || {};
        var by = indexOf(info), all = Object.keys(by).sort(nat), refs = {}, nets = {}, blocks = [], nP = function (r) { return Object.keys(by[r]).length; };
        var take = function (v) { if (!v) return; Object.assign(refs, v.refs); Object.assign(nets, v.nets); blocks.push(v); };
        var o2 = { bomOf: opt.bomOf, bomKnown: opt.bomKnown, all: true, depth: P.wholeDepth };
        var isR = function (r) { return Object.keys(by[r]).every(function (k) { return isRail(info, by[r][k]); }); };
        all.filter(function (r) { return nP(r) > 2; }).sort(function (a, b) { return nP(b) - nP(a) || nat(a, b); }).forEach(function (r) { take(window._pcbNetView(info, { ref: r }, o2)); });
        // 남은 부품: 전원 사이(디커플링)·한쪽만 이어진 것은 넷 짝으로 묶고, 신호가 있는 것은 제 덩이로
        var grp = Object.create(null);
        all.forEach(function (r) {
            if (refs[r]) return;
            if (nP(r) > 1 && !isR(r)) { take(window._pcbNetView(info, { ref: r }, o2)); return; }
            var ks = Object.keys(by[r]).map(function (k) { return by[r][k]; }).filter(function (n, i, a) { return a.indexOf(n) === i; }).sort(nat), key = ks.join('\n');
            (grp[key] = grp[key] || { nets: ks, refs: [] }).refs.push(r);
        });
        Object.keys(grp).forEach(function (key) {
            var q = grp[key], items = q.refs.map(function (r) { var p = (info.parts || {})[r] || (info.comps || {})[r] || {}; return { ref: r, val: cut(String(p.val || p.type || p.foot || ''), 80, FS), b: opt.bomOf ? opt.bomOf(r) : null }; });
            var w = Math.max.apply(null, items.map(function (i) { return tw(i.ref, FS) * 1.06 + tw(i.val, FS) + 20; })), n = Math.max(1, Math.min(8, Math.ceil(Math.sqrt(items.length * 0.5)))), s = '', x = 4;
            q.nets.forEach(function (nt, i) { var t = (i ? '— ' : '') + cut(nt, 150, 11.5); s += '<g class="ng-n ng-r" data-ng-net="' + esc(nt) + '"><text x="' + x + '" y="14">' + esc(t) + '</text></g>'; x += tw(t, 11.5) + 8; nets[nt] = 1; });
            items.forEach(function (it, i) {
                refs[it.ref] = 1; var bx = 2 + (i % n) * (w + 5), yb = 22 + Math.floor(i / n) * RH;
                s += '<g class="ng-p' + (!it.b && opt.bomKnown ? ' ng-nb' : '') + '" data-ng-ref="' + esc(it.ref) + '"><title>' + esc(it.ref + ' · ' + it.val + (it.b ? '\nBOM ' + it.b.code + ' ' + (it.b.desc || '') : '')) + '</title><rect x="' + bx + '" y="' + yb + '" width="' + w + '" height="' + BH + '" rx="3"/><text x="' + (bx + 6) + '" y="' + (yb + 13) + '"><tspan font-weight="700">' + esc(it.ref) + '</tspan><tspan dx="5" class="ng-v">' + esc(it.val) + '</tspan></text></g>';
            });
            blocks.push({ w: Math.max(x, n * (w + 5)) + 4, h: 24 + Math.ceil(items.length / n) * RH, svg: s });
        });
        // 어느 덩이에도 안 나온 넷('외 N' 에 접힌 부품끼리만 잇는 것)
        Object.keys(info.nets).forEach(function (n) { if (!nets[n] && (info.nets[n].pins || []).length > 1) take(window._pcbNetView(info, { net: n }, o2)); });
        // 자리 잡기: 키 큰 것부터 줄을 세우고, 같은 줄의 빈 아래칸엔 작은 덩이를 쌓는다
        var M = 26, area = blocks.reduce(function (a, b) { return a + (b.w + M) * (b.h + M); }, 0), W = Math.max(Math.sqrt(area * (opt.aspect || 1.8)) * 1.08, blocks.reduce(function (a, b) { return Math.max(a, b.w); }, 0)), shelf = [], out = '', wMax = 0;
        blocks.sort(function (a, b) { return b.h - a.h; }).forEach(function (b) {
            var done = shelf.some(function (f) {
                var c = f.cols.filter(function (c2) { return c2.h + M + b.h <= f.h && b.w <= c2.w; })[0];
                if (c) { b.x = c.x; b.y = f.y + c.h + M; c.h += M + b.h; return true; }
                if (f.w + M + b.w <= W) { f.cols.push({ x: f.w + M, w: b.w, h: b.h }); b.x = f.w + M; b.y = f.y; f.w += M + b.w; return true; }
                return false;
            });
            if (!done) { var fl = shelf[shelf.length - 1], y = fl ? fl.y + fl.h + M : 0; shelf.push({ y: y, h: b.h, w: b.w, cols: [{ x: 0, w: b.w, h: b.h }] }); b.x = 0; b.y = y; }
        });
        blocks.forEach(function (b) { wMax = Math.max(wMax, b.x + b.w); out += '<g class="ng-blk" transform="translate(' + Math.round(b.x) + ' ' + Math.round(b.y) + ')"><rect class="ng-bg" x="-8" y="-8" width="' + Math.ceil(b.w + 16) + '" height="' + Math.ceil(b.h + 16) + '" rx="6"/>' + b.svg + '</g>'; });
        var lastS = shelf[shelf.length - 1];
        return { whole: true, links: true, w: wMax, h: lastS ? lastS.y + lastS.h : 0, cx: wMax / 2, svg: out, refs: refs, nets: nets, nParts: all.length, nNets: Object.keys(info.nets).filter(function (n) { return (info.nets[n].pins || []).length > 1; }).length, nBlocks: blocks.length };
    };

    // 📄 회로도 PDF ↔ 보드 — PDF 글자에서 부품 번호·넷 이름 자리를 찾는다(2026-12-15 사용자가 준 회로도 PDF: 글자가 살아 있다).
    //    pages = [{ w, h, words:[{ t, x, y, w, h }] }](점 단위, 왼쪽 위 원점) → 쪽을 아래로 이어 붙인 한 화면. 글자가 그림으로 구워진 PDF 면 hit 0.
    window._pcbSchView = function (info, pages) {
        var by = indexOf(info), up = Object.create(null), s = '', refs = {}, nets = {}, y = 0, W = 0, nRef = 0;
        Object.keys(info.nets || {}).forEach(function (n) { up[n.toUpperCase()] = { net: n }; });
        Object.keys(by).concat(Object.keys(info.parts || {}), Object.keys(info.comps || {})).forEach(function (r) { up[r.toUpperCase()] = { ref: r }; });
        pages.forEach(function (p) {
            p.y0 = y; W = Math.max(W, p.w);
            p.words.forEach(function (w) {
                var f = up[String(w.t).toUpperCase()]; if (!f) return;
                if (f.ref) { if (!refs[f.ref] && by[f.ref]) nRef++; refs[f.ref] = 1; } else nets[f.net] = 1;
                var b = 0.8;
                s += '<g class="ng-t" ' + (f.ref ? 'data-ng-ref="' + esc(f.ref) : 'data-ng-net="' + esc(f.net)) + '"><title>' + esc(f.ref || f.net) + '</title><rect x="' + (w.x - b).toFixed(2) + '" y="' + (y + w.y - b).toFixed(2) + '" width="' + (w.w + 2 * b).toFixed(2) + '" height="' + (w.h + 2 * b).toFixed(2) + '" rx="0.6"/></g>';
            });
            y += p.h + P.schGap;
        });
        return { sch: true, whole: true, w: W, h: Math.max(1, y - P.schGap), cx: W / 2, svg: s, refs: refs, nets: nets, nRef: nRef, nBoard: Object.keys(by).length, readK: P.schRead, goK: P.schGo, kMax: P.schMax };
    };
    // pdf.js getTextContent → 낱말 자리. 한 조각에 낱말이 여럿이면 글자 수 비율로 나눈다. 세로 글자는 네 꼭짓점의 테두리로
    window._pcbSchWords = function (tc, viewport) {
        var out = [];
        (tc.items || []).forEach(function (it) {
            var s = it.str || '', len = s.length; if (!s.trim() || !it.transform) return;
            var m = it.transform, v = viewport.transform, mul = function (a, b) { return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; };
            var t = mul(v, m), L = Math.hypot(t[0], t[1]) || 1, ux = t[0] / L, uy = t[1] / L, hgt = Math.hypot(t[2], t[3]) || it.height || 2, vx = t[2] / hgt, vy = t[3] / hgt, sc = Math.hypot(v[0], v[1]) || 1, wid = (it.width || 0) * sc, re = /\S+/g, q;
            while ((q = re.exec(s))) {
                var a = wid * q.index / len, b = wid * (q.index + q[0].length) / len;
                var xs = [], ys = [];[[a, -0.15], [b, -0.15], [a, 0.8], [b, 0.8]].forEach(function (c) { xs.push(t[4] + ux * c[0] + vx * hgt * c[1]); ys.push(t[5] + uy * c[0] + vy * hgt * c[1]); });
                var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
                out.push({ t: q[0], x: x0, y: y0, w: Math.max.apply(null, xs) - x0, h: Math.max.apply(null, ys) - y0 });
            }
        });
        return out;
    };

    var CSS = '.ng-svg{display:block;position:absolute;left:0;top:0;width:100%;height:100%;font-family:inherit;user-select:none;-webkit-user-select:none}.ng-svg text{font-size:11px;fill:#222}.ng-svg .ng-c text:not(.ng-v){font-size:13px}.ng-svg text.ng-v,.ng-svg tspan.ng-v{fill:#666}'
        + '.ng-svg .ng-c text.ng-v,.ng-svg text.ng-pin{font-size:10px}.ng-svg [data-ng-ref],.ng-svg [data-ng-net],.ng-svg [data-ng-open],.ng-svg [data-ng-exp]{cursor:pointer}'
        + '.ng-svg .ng-c>rect{fill:var(--ui-head-tint,#e0f5f7);fill-opacity:.5;stroke:' + AC + ';stroke-width:1.6}.ng-svg .ng-p>rect{fill:#fff;stroke:#9aa5b1}.ng-svg .ng-nb>rect{stroke:#b26a00;stroke-dasharray:4 3}.ng-svg .ng-bg{fill:#fff;stroke:#e3e8ec}'
        + '.ng-svg .ng-w{fill:none;stroke:' + AC + ';stroke-width:1.3}.ng-svg .ng-d{fill:' + AC + '}.ng-svg .ng-n text{font-size:10.5px;font-weight:600;fill:' + AC + '}.ng-svg .ng-w.ng-r{stroke:#868e96}.ng-svg .ng-n.ng-r text{fill:#495057}'
        + '.ng-svg .ng-more text{fill:' + AC + ';text-decoration:underline}.ng-svg .ng-x circle{fill:#fff;stroke:' + AC + '}.ng-svg .ng-x text{font-weight:700;fill:' + AC + '}.ng-svg .ng-x:hover circle{fill:var(--ui-head-tint,#e0f5f7)}'
        + '.ng-svg .ng-t>rect{fill:transparent;stroke:none}.ng-svg .ng-t:hover>rect{fill:rgba(255,179,0,.25)}'
        + '.ng-svg .ng-on>rect{fill:#ffe066;fill-opacity:1;stroke:#e8590c;stroke-width:2.2}.ng-svg .ng-w.ng-on{stroke:#e8590c;stroke-width:2.8}.ng-svg .ng-n.ng-on text{fill:#e8590c;font-weight:700}.ng-svg .ng-c.ng-on>rect{fill:#fff3bf}'
        + '.ng-svg .ng-t.ng-on>rect{fill:rgba(255,212,59,.45);stroke-width:2.2px;vector-effect:non-scaling-stroke}'
        + '.ng-svg .ng-bk{animation:ng-bk .45s ease-in-out 4}@keyframes ng-bk{50%{opacity:.1}}.ng-svg .ng-lnk{fill:none;stroke:#e8590c;stroke-width:1.6;stroke-dasharray:6 4;opacity:.75;vector-effect:non-scaling-stroke;pointer-events:none}';

    // 화면에 붙이기 — 끌기 = 이동 · 휠 = 커서 자리 확대 · 누르기 = 강조 · 두 번 누르기 = 가운데로. view = _pcbNetView/_pcbNetWhole/_pcbSchView 결과
    // on: { pick(ref, net), center({ref|net}), expand(길), moved(st) } · keep: 앞 화면 자리 { k, x, y }(없으면 맞춤)
    window._pcbNetMount = function (box, view, on, keep) {
        box.innerHTML = '<div class="ng-under"></div><svg class="ng-svg" xmlns="http://www.w3.org/2000/svg"><style>' + CSS + '</style><g class="ng-vp">' + view.svg + '<g class="ng-lnks"></g></g></svg>';
        var vp = box.querySelector('.ng-vp'), st = { k: 1, x: 0, y: 0, auto: true }, swallow = false, api = null;
        var apply = function () { vp.setAttribute('transform', 'translate(' + st.x.toFixed(2) + ' ' + st.y.toFixed(2) + ') scale(' + st.k.toFixed(4) + ')'); if (on.moved) on.moved(st); };
        var kMin = function () { return Math.min(0.3, box.clientWidth / (view.w + 40), box.clientHeight / (view.h + 40)) * 0.7; };
        var fit = function () {
            var bw = box.clientWidth, bh = box.clientHeight, k = Math.min((bw - 12) / view.w, (bh - 12) / view.h);
            if (view.sch) k = Math.max(k, (bw - 12) / view.w);   // 회로도는 폭에(쪽은 아래로 이어진다)
            if (!view.whole) k = Math.max(P.fitMin, k);   // 부품 보기는 글자가 읽히는 크기까지만 줄인다
            st.k = k = Math.min(view.sch ? view.kMax : P.fitMax, Math.max(0.02, k)); st.auto = true;
            st.x = view.w * k <= bw ? (bw - view.w * k) / 2 : Math.min(6, Math.max(bw - view.w * k - 6, bw / 2 - view.cx * k));
            st.y = view.h * k <= bh ? Math.max(2, (bh - view.h * k) / 2) : 4;
            apply();
        };
        var zoom = function (f, cx, cy) {
            var r = box.getBoundingClientRect(), px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top, k = Math.max(kMin(), Math.min(view.kMax || 4, st.k * f)); f = k / st.k;
            st.x = px - (px - st.x) * f; st.y = py - (py - st.y) * f; st.k = k; st.auto = false; apply();
        };
        if (keep) { st.k = keep.k; st.x = keep.x; st.y = keep.y; st.auto = false; apply(); } else fit();
        box.onwheel = function (ev) { ev.preventDefault(); ev.stopPropagation(); zoom(ev.deltaY < 0 ? 1.2 : 1 / 1.2, ev.clientX, ev.clientY); };
        box.onmousedown = function (ev) {
            swallow = false; if (ev.button > 1) return; ev.preventDefault();
            var sx = ev.clientX, sy = ev.clientY, x0 = st.x, y0 = st.y, moved = false;
            var mv = function (e) {
                if (!moved && Math.abs(e.clientX - sx) < 4 && Math.abs(e.clientY - sy) < 4) return;
                moved = true; st.auto = false; box.style.cursor = 'grabbing'; st.x = x0 + e.clientX - sx; st.y = y0 + e.clientY - sy; apply();
            };
            var up = function () { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); box.style.cursor = 'grab'; swallow = moved; };
            document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
        };
        var hit = function (ev) { return ev.target.closest && ev.target.closest('[data-ng-exp], [data-ng-open], [data-ng-ref], [data-ng-net]'); };
        box.onclick = function (ev) {
            ev.stopPropagation(); if (swallow) { swallow = false; return; }   // 끈 뒤의 클릭은 고르기가 아니다
            var e = hit(ev), v; if (!e) return; api.hit = e;
            if ((v = e.getAttribute('data-ng-exp')) != null) on.expand(v);
            else if ((v = e.getAttribute('data-ng-open')) != null) on.center({ net: v });
            else on.pick(e.getAttribute('data-ng-ref') || '', e.getAttribute('data-ng-net') || '');
        };
        box.ondblclick = function (ev) {
            ev.stopPropagation(); var e = hit(ev); if (!e) { fit(); return; }
            var r = e.getAttribute('data-ng-ref'), n = e.getAttribute('data-ng-net'); if (r) on.center({ ref: r }); else if (n) on.center({ net: n });
        };
        var find = function (a, v) { return v ? [].filter.call(vp.querySelectorAll('[' + a + ']'), function (e) { return e.getAttribute(a) === v; }) : []; };
        var has = function (e, c) { return e.classList.contains(c); };
        // 고른 부품·넷 밝게(+깜박임) · reveal = 안 보이면 그 자리로
        var mark = function (ref, net, o) {
            o = o || {}; api.main = null; var lk = vp.querySelector('.ng-lnks'); lk.innerHTML = '';
            [].forEach.call(vp.querySelectorAll('.ng-on'), function (e) { e.classList.remove('ng-on', 'ng-bk'); });
            var er = find('data-ng-ref', ref), es = er.concat(find('data-ng-net', net)); if (!es.length) return 0;
            if (o.blink) void box.offsetWidth;   // 같은 것을 또 눌러도 다시 깜박이게
            es.forEach(function (e) { e.classList.add('ng-on'); if (o.blink) e.classList.add('ng-bk'); });
            var b = box.getBoundingClientRect(), out = function (e) { var r = e.getBoundingClientRect(); return r.right < b.left + 10 || r.left > b.right - 10 || r.bottom < b.top + 10 || r.top > b.bottom - 10; };
            var main = es.indexOf(api.hit) >= 0 && !has(api.hit, 'ng-w') ? api.hit : es.filter(function (e) { return has(e, 'ng-c'); })[0] || er[0] || es.filter(function (e) { return !has(e, 'ng-w') && !out(e); })[0] || es.filter(function (e) { return !has(e, 'ng-w'); })[0] || es[0];
            api.main = main;
            if (o.reveal) {
                var small = st.k < (view.readK || P.readK);
                if (small || out(main)) {
                    var r = main.getBoundingClientRect(), mx = ((r.left + r.right) / 2 - b.left - st.x) / st.k, mt = (r.top - b.top - st.y) / st.k, mh = r.height / st.k;
                    if (small) st.k = view.goK || 1;
                    st.x = b.width / 2 - mx * st.k; st.y = mh * st.k > b.height - 20 ? 10 - mt * st.k : b.height / 2 - (mt + mh / 2) * st.k; st.auto = false; apply();
                }
            }
            if (view.links) {   // 다른 덩이에 있는 같은 부품·넷끼리 점선으로 잇는다
                var at = function (e) { var q = e.getBoundingClientRect(); return [((q.left + q.right) / 2 - b.left - st.x) / st.k, ((has(e, 'ng-c') ? q.top + 12 * st.k : (q.top + q.bottom) / 2) - b.top - st.y) / st.k]; };
                var p0 = at(main), seenB = [main.closest('.ng-blk')], h = '';
                es.forEach(function (e) { var bl = e.closest('.ng-blk'); if (has(e, 'ng-w') || seenB.indexOf(bl) >= 0 || seenB.length > P.maxLinks) return; seenB.push(bl); var p = at(e), dx = (p[0] - p0[0]) / 2; h += '<path class="ng-lnk" d="M' + p0[0] + ' ' + p0[1] + 'C' + (p0[0] + dx) + ' ' + p0[1] + ' ' + (p[0] - dx) + ' ' + p[1] + ' ' + p[0] + ' ' + p[1] + '"/>'; });
                lk.innerHTML = h;
            }
            return es.length;
        };
        api = { main: null, view: view, st: st, box: box, fit: fit, zoom: zoom, mark: mark, under: box.querySelector('.ng-under'), has: function (t) { return !!(t.ref ? view.refs[t.ref] : view.nets[t.net]); } };
        return api;
    };

    // 📄 회로도 그림 — 흐린 밑그림 한 장을 깔고, 멈추면 보이는 자리만 화면 해상도로 다시 그린다(글자가 2pt 라 통째로는 선명하게 못 굽는다)
    window._pcbSchPaint = function (m, pages) {
        var u = m.under, w = window, tm = 0, seq = 0, tasks = [], cv = null, cs = null;
        u.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;';
        var holders = pages.map(function (p) {
            var d = document.createElement('div'); d.style.cssText = 'position:absolute;background:#fff;box-shadow:0 0 0 1px #cfd8dc;'; u.appendChild(d);
            if (!p.base) p.base = (async function () { var vp = p.page.getViewport({ scale: P.schBase }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await p.page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; return c; })();
            p.base.then(function (c) { c.style.cssText = 'display:block;width:100%;height:100%;'; d.appendChild(c); }).catch(function () { p.base = null; });
            return d;
        });
        var place = function () {
            var s = m.st; holders.forEach(function (d, i) { var p = pages[i]; d.style.left = s.x + 'px'; d.style.top = (s.y + p.y0 * s.k) + 'px'; d.style.width = p.w * s.k + 'px'; d.style.height = p.h * s.k + 'px'; });
            if (cv) { var f = s.k / cs.k; cv.style.transform = 'translate(' + (s.x - cs.x * f) + 'px,' + (s.y - cs.y * f) + 'px) scale(' + f + ')'; }
        };
        var sharp = async function () {
            if (!u.isConnected) return;
            var my = ++seq, s = { k: m.st.k, x: m.st.x, y: m.st.y }, dpr = Math.min(2, w.devicePixelRatio || 1), bw = m.box.clientWidth, bh = m.box.clientHeight;
            tasks.forEach(function (t) { try { t.cancel(); } catch (e) { /* 끝난 것 */ } }); tasks = [];
            if (!bw || !bh || s.k * dpr <= P.schBase * 1.05) { if (cv) { cv.remove(); cv = null; } return; }
            var c = document.createElement('canvas'); c.width = bw * dpr; c.height = bh * dpr; var cx = c.getContext('2d');
            try {
                for (var i = 0; i < pages.length; i++) {
                    var p = pages[i], top = s.y + p.y0 * s.k; if (top > bh || top + p.h * s.k < 0) continue;
                    var c1 = document.createElement('canvas'); c1.width = c.width; c1.height = c.height;
                    var t = p.page.render({ canvasContext: c1.getContext('2d'), viewport: p.page.getViewport({ scale: s.k * dpr, offsetX: s.x * dpr, offsetY: top * dpr }), background: 'rgba(0,0,0,0)' });
                    tasks.push(t); await t.promise; if (my !== seq) return;
                    cx.save(); cx.beginPath(); cx.rect(s.x * dpr, top * dpr, p.w * s.k * dpr, p.h * s.k * dpr); cx.clip(); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(c1, 0, 0); cx.restore();
                }
            } catch (e) { return; }   // 취소됨
            if (my !== seq || !u.isConnected) return;
            c.className = 'ng-sharp'; c.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;width:' + bw + 'px;height:' + bh + 'px;';
            if (cv) cv.remove(); cv = c; cs = s; u.appendChild(c); place();
        };
        return function () { place(); clearTimeout(tm); tm = setTimeout(sharp, 140); };
    };
})();
