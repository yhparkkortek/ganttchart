// 🔗🧊 3D 에서 고른 넷 보이기 (2026-12-16 사용자 요청 "3D에서 넷을 골라도 표시되게")
//   고른 넷의 배선·패드·비아를 판 위에 얇은 면으로 덧그린다. 판·부품에 가린 곳(안쪽 층·반대 면)은 같은 모양을 옅게 비쳐 보인다.
//   색·이어진 부품을 칠하는 한도는 PCB_3D.net*(js/115, 데이터). 화면은 js/115 _pcb3dMount, 고르기는 js/94.
(function () {
    'use strict';
    // 도면 좌표(mm) 삼각형으로 — 선은 사각형 + 꼭짓점 원
    var builder = function () {
        var pos = [], tri = function (a, b, c, z) { pos.push(a[0], a[1], z, b[0], b[1], z, c[0], c[1], z); };
        var B = {
            pos: pos,
            disc: function (x, y, r, z, n) { n = n || 14; for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; tri([x, y], [x + r * Math.cos(a), y + r * Math.sin(a)], [x + r * Math.cos(b), y + r * Math.sin(b)], z); } },
            line: function (pts, w, z) {
                var h = w / 2;
                pts.forEach(function (p, i) {
                    B.disc(p[0], p[1], h, z, 8); if (!i) return;
                    var q = pts[i - 1], dx = p[0] - q[0], dy = p[1] - q[1], L = Math.hypot(dx, dy); if (L < 1e-9) return;
                    var nx = -dy / L * h, ny = dx / L * h, a = [q[0] + nx, q[1] + ny], b = [q[0] - nx, q[1] - ny], c = [p[0] - nx, p[1] - ny], d = [p[0] + nx, p[1] + ny];
                    tri(a, b, c, z); tri(a, c, d, z);
                });
            },
            poly: function (T, pts, holes, z) {
                var V = function (r) { var o = r.map(function (p) { return new T.Vector2(p[0], p[1]); }), l = o.length - 1; if (l > 2 && o[0].distanceTo(o[l]) < 1e-9) o.pop(); return o; };
                var c = V(pts), hs = (holes || []).map(V).filter(function (h) { return h.length > 2; }); if (c.length < 3) return;
                if (T.ShapeUtils.isClockWise(c)) c.reverse(); hs.forEach(function (h) { if (!T.ShapeUtils.isClockWise(h)) h.reverse(); });
                var all = c.concat.apply(c, hs); T.ShapeUtils.triangulateShape(c, hs).forEach(function (f) { tri([all[f[0]].x, all[f[0]].y], [all[f[1]].x, all[f[1]].y], [all[f[2]].x, all[f[2]].y], z); });
            },
            tube: function (x, y, r, z0, z1) { for (var i = 0; i < 14; i++) { var a = i / 14 * Math.PI * 2, b = (i + 1) / 14 * Math.PI * 2, p = [x + r * Math.cos(a), y + r * Math.sin(a)], q = [x + r * Math.cos(b), y + r * Math.sin(b)]; pos.push(p[0], p[1], z0, q[0], q[1], z0, q[0], q[1], z1, p[0], p[1], z0, q[0], q[1], z1, p[0], p[1], z1); } }
        };
        return B;
    };
    /** 넷 하나 → { group, pts:[{x,y,side}](패드·비아 먼저), refs:[이어진 부품], sides:{t,b,in} } · 그릴 것이 없으면 null */
    window._pcbNet3d = function (T, res, net, th, span) {
        var info = res && res.pcb, cfg = window.PCB_3D || {}, hits = net && info && info.hits ? info.hits.filter(function (h) { return h.p.net === net && !h.p.clear && !h.p.hidden; }) : [];
        if (!hits.length) return null;
        var cu = builder(), pour = builder(), pads = [], ways = [], refs = {}, sides = {}, minW = span * (cfg.netMinW || 0.0015), up = 0.04, segs = [];
        hits.forEach(function (h) {
            var p = h.p, L = (res.layers || [])[h.li] || {}, thru = p.hole || L.role === 'via', sd = thru ? 'tb' : L.side || 'in', zs = sd === 'tb' ? [th / 2 + up, -th / 2 - up] : [sd === 't' ? th / 2 + up : sd === 'b' ? -th / 2 - up : 0];
            if (p.ref) refs[p.ref] = 1; if (p.t === 'text' || p.t === 'mark') return;
            (sd === 'tb' ? ['t', 'b'] : [sd]).forEach(function (s) { sides[s] = 1; });
            var B = p.pour ? pour : cu;
            zs.forEach(function (z) {
                if (p.t === 'path') { B.line(p.pts, Math.max(p.w || 0, minW), z); for (var i = 1; i < p.pts.length; i++) segs.push(p.pts[i - 1][0], p.pts[i - 1][1], z, p.pts[i][0], p.pts[i][1], z); }
                else if (p.t === 'fill') B.poly(T, p.pts, p.holes, z);
                else if (p.t === 'flash') {
                    var a = p.a || {}, q = a.p || [0.5];
                    if (a.t === 'R' || a.t === 'O') { var w = q[0] / 2, d = (q[1] || q[0]) / 2; if (a.t === 'O') { var r = Math.min(w, d); B.line([[p.x - w + r, p.y - d + r], [p.x + w - r, p.y + d - r]], r * 2, z); } else B.poly(T, [[p.x - w, p.y - d], [p.x + w, p.y - d], [p.x + w, p.y + d], [p.x - w, p.y + d]], null, z); }
                    else if (a.t === 'M') (a._sh || []).forEach(function (s) { if (!s.clear) B.poly(T, s.pts.map(function (v) { return [p.x + v[0], p.y + v[1]]; }), null, z); });
                    else B.disc(p.x, p.y, Math.max(q[0] / 2, minW), z);
                }
            });
            if (thru && p.t === 'flash') cu.tube(p.x, p.y, Math.max(((p.a || {}).p || [0.5])[0] / 2, minW), -th / 2 - up, th / 2 + up);
            if (p.t === 'flash') pads.push({ x: p.x, y: p.y, side: sd }); else if (p.pts && p.pts.length && !p.pour) { pads.length < 400 && p.t === 'fill' ? pads.push({ x: p.pts.reduce(function (s, v) { return s + v[0]; }, 0) / p.pts.length, y: p.pts.reduce(function (s, v) { return s + v[1]; }, 0) / p.pts.length, side: sd }) : p.pts.forEach(function (v) { ways.push({ x: v[0], y: v[1], side: sd }); }); }
            else if (p.pts && p.pts.length) ways.push({ x: p.pts[0][0], y: p.pts[0][1], side: sd });
        });
        var nn = info.nets && info.nets[net]; ((nn && nn.pins) || []).forEach(function (x) { var r = String(x).replace(/[.\-][^.\-]*$/, ''); if (info.parts && info.parts[r]) refs[r] = 1; });
        var g = new T.Group(), col = cfg.net || '#00e5ff';
        var add = function (b, op, ghost) {
            if (!b.pos.length) return; var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
            [[op, true, 4], [op * ghost, false, 5]].forEach(function (o) {   // 보이는 곳은 진하게, 가린 곳(안쪽 층·반대 면·부품 밑)은 비쳐 보이게
                var m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: col, side: T.DoubleSide, transparent: true, opacity: o[0], depthTest: o[1], depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = o[2]; g.add(m);
            });
        };
        add(pour, 0.4, 0.3); add(cu, 1, 0.35);
        if (segs.length) { var lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(segs, 3)); var ln = new T.LineSegments(lg, new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthTest: false })); ln.renderOrder = 6; g.add(ln); }   // 멀리서도 한 픽셀은 남게
        return { net: net, group: g, pts: pads.concat(ways), refs: Object.keys(refs), sides: sides };
    };
    /** 판 위를 누른 자리 → 그 면에서 보이는 넷 (안쪽 층·반대 면은 빼고 — 보이는 것을 눌렀으므로) */
    window._pcbNetAt3d = function (res, x, y, side, tol) {
        var off = {}; (res.layers || []).forEach(function (L, i) { if (L.role !== 'via' && L.side !== side) off[i] = 1; });
        ((res.pcb || {}).hits || []).forEach(function (h) { if (h.p.hole) delete off[h.li]; });
        var h = window._pcbPick(res.pcb, x, y, tol, off); return h && h.net ? h : null;
    };
})();
