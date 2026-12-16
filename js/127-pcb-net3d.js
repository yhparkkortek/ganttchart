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
    // 조각이 아주 많거나(면을 선 수천 개로 칠한 거버) 지우기(LPC)가 걸린 층 — 그 층 그대로 그림 한 장으로. 선을 하나하나 세우면 몇 초 걸리고 틈이 안 보인다
    var layerPic = function (T, hs, clears, z, col) {
        var b = [1e18, 1e18, -1e18, -1e18], ex = function (x, y, r) { b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); };
        hs.forEach(function (h) { var p = h.p; if (p.pts) p.pts.forEach(function (q) { ex(q[0], q[1], (p.w || 0) / 2); }); else { var q = (p.a || {}).p || [1]; if ((p.a || {}).t === 'M') (p.a._sh || []).forEach(function (s) { s.pts.forEach(function (v) { ex(p.x + v[0], p.y + v[1], 0); }); }); else ex(p.x, p.y, Math.max(q[0], q[1] || 0) / 2); } });
        var w = b[2] - b[0] + 0.4, h = b[3] - b[1] + 0.4, x0 = b[0] - 0.2, y1 = b[3] + 0.2, k = Math.min(40, 8000 / Math.max(w, h), Math.sqrt(14e6 / (w * h)));
        var c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w * k)); c.height = Math.max(2, Math.round(h * k));
        var g = c.getContext('2d'); g.scale(c.width / w, -c.height / h); g.translate(-x0, -y1); g.fillStyle = g.strokeStyle = col; g.lineJoin = 'round';
        var ring = function (r) { r.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); };
        var one = function (p) {
            g.globalCompositeOperation = p.clear ? 'destination-out' : 'source-over';
            if (p.t === 'path') { g.lineWidth = Math.max(p.w || 0, 0.02); g.lineCap = p.sq ? 'square' : 'round'; g.beginPath(); p.pts.forEach(function (q, i) { if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); }
            else if (p.t === 'fill') { g.beginPath(); ring(p.pts); (p.holes || []).forEach(ring); g.fill('evenodd'); if (p.pour && p.w) { g.lineWidth = p.w; g.stroke(); } }
            else if (p.t === 'flash') {
                var a = p.a || {}, q = a.p || [0.5], w2 = q[0], h2 = q[1] || q[0]; g.beginPath();
                if (a.t === 'R') g.rect(p.x - w2 / 2, p.y - h2 / 2, w2, h2); else if (a.t === 'O') { var r = Math.min(w2, h2) / 2; g.lineWidth = r * 2; g.lineCap = 'round'; g.moveTo(p.x - w2 / 2 + r, p.y - h2 / 2 + r); g.lineTo(p.x + w2 / 2 - r, p.y + h2 / 2 - r + 1e-6); g.stroke(); return; }
                else if (a.t === 'M') (a._sh || []).forEach(function (s) { if (!s.clear) ring(s.pts.map(function (v) { return [p.x + v[0], p.y + v[1]]; })); }); else g.arc(p.x, p.y, w2 / 2, 0, Math.PI * 2);
                g.fill();
            }
        };
        var ci = 0; hs.forEach(function (h) { while (ci < clears.length && clears[ci].at <= h.i) one(clears[ci++].p); one(h.p); }); while (ci < clears.length) one(clears[ci++].p);
        var tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
        var geo = new T.PlaneGeometry(w, h); geo.translate(x0 + w / 2, y1 - h / 2, z); return { geo: geo, tex: tex };
    };
    /** 넷 하나 → { group, pts:[{x,y,side}](패드·비아 먼저), refs:[이어진 부품], sides:{t,b,in} } · 그릴 것이 없으면 null */
    window._pcbNet3d = function (T, res, net, th, span) {
        var info = res && res.pcb, cfg = window.PCB_3D || {}, hits = [], bb = info && info.model3d && info.model3d.bbox;
        // 판 밖(도면 테두리·치수 선)은 3D 에 안 그린다 — 허공에 뜬다
        var out = function (p) { if (!bb) return false; var o = function (q) { return q[0] < bb[0] - 1 || q[0] > bb[2] + 1 || q[1] < bb[1] - 1 || q[1] > bb[3] + 1; }; return p.pts ? p.pts.every(o) : p.x != null && o([p.x, p.y]); };
        if (net && info && info.hits) info.hits.forEach(function (h, i) { if (h.p.net === net && !h.p.clear && !h.p.hidden && !out(h.p)) hits.push({ p: h.p, li: h.li, i: i }); });
        var planes = ((info && info.planes) || []).filter(function (q) { return net && /^c\d+$/.test(net) && q.lab.indexOf(+net.slice(1)) >= 0; });   // 음화 전원·GND 면
        if (!hits.length && !planes.length) return null;
        var cu = builder(), pour = builder(), pads = [], ways = [], refs = {}, byL = {}, pics = [], sides = {}, minW = span * (cfg.netMinW || 0.0015), up = 0.04, segs = [];
        hits.forEach(function (h) { if (h.p.t !== 'text' && h.p.t !== 'mark' && !h.p.hole) (byL[h.li] = byL[h.li] || []).push(h); });
        Object.keys(byL).forEach(function (li) {
            var hs = byL[li], cs = (info.clears || []).filter(function (c) { return c.li === +li && c.at > hs[0].i; }), L = (res.layers || [])[li] || {};
            if (L.role === 'via' || (hs.length < (cfg.netDense || 1200) && !(cs.length && hs.some(function (h) { return h.p.t === 'fill'; })))) { delete byL[li]; return; }
            pics.push(layerPic(T, hs, cs, L.side === 't' ? th / 2 + up : L.side === 'b' ? -th / 2 - up : 0, cfg.net || '#00e5ff'));
        });
        hits.forEach(function (h) {
            var p = h.p, pic = !p.hole && byL[h.li], L = (res.layers || [])[h.li] || {}, thru = p.hole || L.role === 'via', sd = thru ? 'tb' : L.side || 'in', zs = sd === 'tb' ? [th / 2 + up, -th / 2 - up] : [sd === 't' ? th / 2 + up : sd === 'b' ? -th / 2 - up : 0];
            if (p.ref) refs[p.ref] = 1; if (p.t === 'text' || p.t === 'mark') return;
            (sd === 'tb' ? ['t', 'b'] : [sd]).forEach(function (s) { sides[s] = 1; });
            var B = p.pour ? pour : cu;
            if (!pic) zs.forEach(function (z) {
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
        planes.forEach(function (q) {
            var id = +net.slice(1), c = document.createElement('canvas'); c.width = q.w; c.height = q.h; var x = c.getContext('2d'), im = x.createImageData(q.w, q.h), cc = new T.Color(cfg.net || '#00e5ff').getHex(T.SRGBColorSpace);
            for (var yy = 0; yy < q.h; yy++) for (var xx = 0; xx < q.w; xx++) if (q.lab[yy * q.w + xx] === id) { var o = ((q.h - 1 - yy) * q.w + xx) * 4; im.data[o] = cc >> 16; im.data[o + 1] = cc >> 8 & 255; im.data[o + 2] = cc & 255; im.data[o + 3] = 255; }
            x.putImageData(im, 0, 0); var tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
            var W = q.w * q.res, H = q.h * q.res, geo = new T.PlaneGeometry(W, H); geo.translate(q.x + W / 2, q.y + H / 2, 0); pics.push({ geo: geo, tex: tex }); sides['in'] = 1;
        });
        var g = new T.Group(), col = cfg.net || '#00e5ff';
        var add = function (b, op, ghost) {
            if (!b.pos.length) return; var geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
            [[op, true, 4], [op * ghost, false, 5]].forEach(function (o) {   // 보이는 곳은 진하게, 가린 곳(안쪽 층·반대 면·부품 밑)은 비쳐 보이게
                var m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: col, side: T.DoubleSide, transparent: true, opacity: o[0], depthTest: o[1], depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = o[2]; g.add(m);
            });
        };
        pics.forEach(function (q) {
            [[0.6, true, 4], [0.14, false, 5]].forEach(function (o) { var m = new T.Mesh(q.geo, new T.MeshBasicMaterial({ map: q.tex, side: T.DoubleSide, transparent: true, opacity: o[0], depthTest: o[1], depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = o[2]; g.add(m); });
        });
        add(pour, 0.4, 0.3); add(cu, 1, pics.length ? 0.15 : 0.35);   // 큰 넷은 비치는 것을 더 옅게 — 층마다 겹쳐 한 색으로 덮였다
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
