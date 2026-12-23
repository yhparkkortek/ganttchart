// ════════════════════════════════════════════════════════════════════════════
// ✂📏 기구뷰어 3D 기본 도구 (2026-12-17 사용자 요청 "단면 보기도 측정도 안 되고 기본 기능이 하나도 안됨")
//   js/95(STEP 3D 보기)가 그리기·누르기·단추에서 이 파일(window._b3t)을 부른다. 이 파일이 없으면 js/95 는 예전 그대로 돈다.
//   · ✂ 단면 — X·Y·Z·화면 방향·누른 면에 나란히. 막대/숫자로 옮기고 반대쪽으로 뒤집는다. 잘린 자리는 채우고(스텐실) 부품마다 윤곽선.
//     잘려 나간 쪽은 눌리지 않는다. 보는 상태일 뿐이라 저장하지 않는다.
//   · 📏 재기 — 꼭짓점·모서리·원·평면·원통을 알아서 잡는다. 하나 = 길이·지름·면적·좌표, 둘 = 거리·각도.
//     값은 늘 **조립 상태의 실제 치수**(분해해 벌려도 안 변한다). 남긴 치수는 sheet.meas3(부품 안 좌표) — Ctrl+Z 로 되돌림.
//     (2026-12-23 사용자 요청) 남긴 치수는 도면처럼 보조선 + 화살표 — 잡고 끌면 바깥으로(m.o), 오른쪽 클릭 = 지우기. X·Y·Z 한 방향만(m.ax)·부품 한 번에 가로·세로·높이.
//   · 🎥 보기 — 여섯 방향 단추(js/95) · 평행 투영 · 고른 부품에 맞춤/그것만/숨기기.
//   수치는 BOMPLACE_3D_TOOLS(데이터). AI 0회. 라이브러리 추가 없음(three 는 js/95 가 준 것).
// ════════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';
    var C = window.BOMPLACE_3D_TOOLS = window.BOMPLACE_3D_TOOLS || {
        pxPoint: 10, pxEdge: 8,      // 꼭짓점·모서리에 붙는 거리(화면 px)
        turnMax: 40,                 // 이 각도보다 크게 꺾이면 모서리가 끊긴 것으로
        lenRatio: 1.8,               // 원호로 볼 이웃 선분 길이 차이 한계(직선과 이어진 둥근 모서리를 가른다)
        parallel: 0.5,               // 이 각도(도) 안이면 나란한 것으로 — 거리를 잰다
        capColor: '#ffd8a8', capLine: '#f08c00', secLine: 0x7a2e00,
        selColor: '#1c7ed6', hovColor: '#2b8a3e', faceHover: 0x51cf66, faceSel: 0x339af0,
        orthoFov: 1.5                // 평행 투영 = 아주 좁은 화각으로 멀리서(카메라를 갈아 끼우지 않아 다른 기능이 그대로 돈다)
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var I = function () { return window._bomPlacementInternals || {}; };
    var D2R = Math.PI / 180;
    var B = function (a, label, tip, on, dis) { return '<button data-b3t="' + a + '"' + (dis ? ' disabled' : '') + ' title="' + _esc(tip || label) + '" style="' + (window._uiPillStyle ? window._uiPillStyle(!!on) : '') + '">' + label + '</button>'; };
    var redraw = function (v) { if (v.redraw) v.redraw(); };

    // ── 단위 — 2D 치수(js/94)와 같은 고르기를 같이 쓴다 ─────────────────
    var UKEY = 'gantt_bomplace_measunit';
    var unitNow = function () {
        var k = ''; try { k = localStorage.getItem(UKEY) || ''; } catch (e) { k = ''; }
        return (window.BOMPLACE_MEAS_UNITS || []).filter(function (u) { return u.k === k; })[0] || { k: 'mm', mm: 1 };
    };
    var num = function (x) { var a = Math.abs(x); return a >= 1000 ? x.toFixed(1) : a >= 1 || a < 1e-9 ? x.toFixed(2) : x.toFixed(3); };
    var len = function (mm) { var u = unitNow(); return num(mm / u.mm) + ' ' + u.k; };
    var area = function (mm2) { var u = unitNow(); return num(mm2 / u.mm / u.mm) + ' ' + u.k + '²'; };

    // ── 벡터(배열) ──────────────────────────────────────────────────
    var sub = function (a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; };
    var add = function (a, b, k) { k = k == null ? 1 : k; return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; };
    var dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
    var crs = function (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };
    var nrm = function (a) { return Math.sqrt(dot(a, a)); };
    var uni = function (a) { var l = nrm(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    var ang = function (a, b) { return Math.acos(Math.max(-1, Math.min(1, dot(uni(a), uni(b))))) / D2R; };
    var circ3 = function (a, b, c) {   // 세 점을 지나는 원
        var u = sub(b, a), w = sub(c, a), n = crs(u, w), n2 = dot(n, n);
        if (n2 < 1e-18 * dot(u, u) * dot(w, w) || !n2) return null;
        var off = add([0, 0, 0], add([0, 0, 0], crs(n, u), dot(w, w)), 1); off = add(off, crs(w, n), dot(u, u));
        var ctr = add(a, off, 1 / (2 * n2));
        return { c: ctr, r: nrm(sub(a, ctr)), n: uni(n) };
    };

    // ── 모서리 찾기 ─────────────────────────────────────────────────
    //   pos = 선분 양 끝 좌표가 줄지은 배열(EdgesGeometry · 단면 윤곽선). 끝점을 맞대 이어진 선을 되살린다.
    var edgeMap = function (pos, tol) {
        var ids = {}, pts = [], segs = [], inc = [], k = 1 / (tol || 1e-3);
        var node = function (i) {
            var x = pos[i], y = pos[i + 1], z = pos[i + 2], key = Math.round(x * k) + ',' + Math.round(y * k) + ',' + Math.round(z * k);
            if (ids[key] == null) { ids[key] = pts.length; pts.push([x, y, z]); inc.push([]); }
            return ids[key];
        };
        for (var i = 0; i + 5 < pos.length; i += 6) {
            var a = node(i), b = node(i + 3); if (a === b) continue;
            inc[a].push(segs.length); inc[b].push(segs.length); segs.push([a, b]);
        }
        return { pts: pts, segs: segs, inc: inc };
    };
    var other = function (M, s, n) { return M.segs[s][0] === n ? M.segs[s][1] : M.segs[s][0]; };
    var segLen = function (M, s) { return nrm(sub(M.pts[M.segs[s][0]], M.pts[M.segs[s][1]])); };
    // 선분 s 를 노드 n 쪽으로 이었을 때 다음 선분 — { s, turn, near(길이가 비슷한가) } 또는 null(갈라지거나 끝)
    var nextSeg = function (M, s, n) {
        var c = M.inc[n]; if (c.length !== 2) return null;
        var t = c[0] === s ? c[1] : c[0], p = M.pts[n];
        var l1 = segLen(M, s), l2 = segLen(M, t);
        return { s: t, n: other(M, t, n), turn: ang(sub(p, M.pts[other(M, s, n)]), sub(M.pts[other(M, t, n)], p)), near: Math.max(l1, l2) / Math.min(l1, l2) < C.lenRatio };
    };
    var isCorner = function (M, n) {
        if (M.inc[n].length !== 2) return true;
        var x = nextSeg(M, M.inc[n][0], n); return x.turn > C.turnMax || (x.turn > 0.5 && !x.near);
    };
    var edgeOf = function (M, s) {
        var ends = M.segs[s], P = M.pts, A = nextSeg(M, s, ends[0]), Z = nextSeg(M, s, ends[1]);
        var bent = function (x) { return x && x.turn > 0.5 && x.turn <= C.turnMax && x.near; };
        if (bent(A) || bent(Z)) {
            var base = bent(A) ? circ3(P[A.n], P[ends[0]], P[ends[1]]) : circ3(P[ends[0]], P[ends[1]], P[Z.n]);
            if (base) {
                var tol = Math.max(base.r * 0.01, 1e-3), on = function (n) { var d = sub(P[n], base.c); return Math.abs(nrm(d) - base.r) < tol && Math.abs(dot(d, base.n)) < tol; };
                var chain = [ends[0], ends[1]], closed = false, used = {}; used[s] = 1;
                [1, 0].forEach(function (side) {
                    var cs = s, cn = ends[side];
                    for (var g = 0; g < 5000 && !closed; g++) {
                        var x = nextSeg(M, cs, cn); if (!x || x.turn > C.turnMax || !on(x.n)) break;
                        if (used[x.s]) { closed = true; break; }
                        used[x.s] = 1; cs = x.s; cn = x.n;
                        if (side) chain.push(cn); else chain.unshift(cn);
                        if (chain[0] === chain[chain.length - 1]) closed = true;
                    }
                });
                if (chain.length >= 4) {
                    var fit = circ3(P[chain[0]], P[chain[Math.floor(chain.length / 3)]], P[chain[Math.floor(chain.length * 2 / 3)]]) || base;
                    var sw = 0; for (var i = 1; i < chain.length; i++) sw += 2 * Math.asin(Math.min(1, nrm(sub(P[chain[i]], P[chain[i - 1]])) / 2 / fit.r));
                    return { k: 'arc', c: fit.c, r: fit.r, n: fit.n, sw: closed ? 2 * Math.PI : sw, pts: chain.map(function (n) { return P[n]; }) };
                }
            }
            // 원이 아닌 곡선 — 이어진 길이만
            var ch = [ends[0], ends[1]], us = {}; us[s] = 1;
            [1, 0].forEach(function (side) { var cs = s, cn = ends[side]; for (var g = 0; g < 5000; g++) { var x = nextSeg(M, cs, cn); if (!x || x.turn > C.turnMax || us[x.s]) break; us[x.s] = 1; cs = x.s; cn = x.n; if (side) ch.push(cn); else ch.unshift(cn); } });
            var L = 0; for (var j = 1; j < ch.length; j++) L += nrm(sub(P[ch[j]], P[ch[j - 1]]));
            return { k: 'curve', p: P[ends[0]], len: L, pts: ch.map(function (n) { return P[n]; }) };
        }
        var e = [ends[0], ends[1]];
        [0, 1].forEach(function (side) { var cs = s, cn = ends[side]; for (var g = 0; g < 5000; g++) { var x = nextSeg(M, cs, cn); if (!x || x.turn > 0.5) break; cs = x.s; cn = x.n; e[side] = cn; } });
        return { k: 'line', a: P[e[0]], b: P[e[1]], pts: [P[e[0]], P[e[1]]] };
    };

    // ── 면 찾기 — STEP 은 면마다 꼭짓점을 따로 가지므로 번호로 이어진 삼각형 묶음 = 면 하나 ─────
    var compsOf = function (g) {
        if (g.userData.b3comp) return g.userData.b3comp;
        var ix = g.getIndex().array, n = g.getAttribute('position').count, par = new Int32Array(n), i;
        for (i = 0; i < n; i++) par[i] = i;
        var f = function (x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
        for (i = 0; i < ix.length; i += 3) { var a = f(ix[i]), b = f(ix[i + 1]), c = f(ix[i + 2]); par[b] = a; par[c] = a; }
        var by = {}; for (i = 0; i < ix.length; i += 3) { var r = f(ix[i]); (by[r] = by[r] || []).push(i); }
        return (g.userData.b3comp = { f: f, by: by });
    };
    var faceOf = function (p, tri, at) {
        var g = p.geometry, ix = g.getIndex().array, P = g.getAttribute('position').array;
        var V = function (i) { return [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; };
        var tn = function (t) { var a = V(ix[t]); return crs(sub(V(ix[t + 1]), a), sub(V(ix[t + 2]), a)); };
        var cs = compsOf(g), list = cs.by[cs.f(ix[tri * 3])], n0 = uni(tn(tri * 3)), p0 = V(ix[tri * 3]);
        var size = g.boundingSphere ? g.boundingSphere.radius : 1, eps = Math.max(1e-3, size * 1e-5);
        var flat = list.filter(function (t) { return [0, 1, 2].every(function (q) { return Math.abs(dot(sub(V(ix[t + q]), p0), n0)) < eps; }); });
        var ar = function (L) { var s = 0; L.forEach(function (t) { s += nrm(tn(t)) / 2; }); return s; };
        // 원통은 삼각형 두 장(한 조각)만 같은 평면에 있다 — 묶음 전체가 한 평면이거나, 붙은 다른 삼각형과 뚜렷이 꺾일 때만 평면
        if (flat.length === list.length) return { k: 'plane', p: at, n: n0, ar: ar(list), tris: list };
        var ns = list.map(function (t) { return uni(tn(t)); }), ax = null, best = 0;
        for (var i = 1; i < ns.length; i++) { var c = crs(ns[0], ns[i]), l = nrm(c); if (l > best) { best = l; ax = c; } }
        if (ax) {
            ax = uni(ax);
            if (ns.every(function (n) { return Math.abs(dot(n, ax)) < 0.02; })) {   // 법선이 모두 한 축에 수직 = 원통 — 축 방향에서 본 점들에 원 맞추기
                var e1 = uni(crs(ax, Math.abs(ax[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), e2 = crs(ax, e1), seen = {}, q = [];
                list.forEach(function (t) { for (var j = 0; j < 3; j++) { var vi = ix[t + j]; if (!seen[vi]) { seen[vi] = 1; var d = sub(V(vi), p0); q.push([dot(d, e1), dot(d, e2)]); } } });
                var S = [0, 0, 0, 0, 0, 0, 0, 0, 0], N = q.length;
                q.forEach(function (w) { var z = w[0] * w[0] + w[1] * w[1]; S[0] += w[0]; S[1] += w[1]; S[2] += w[0] * w[0]; S[3] += w[1] * w[1]; S[4] += w[0] * w[1]; S[5] += w[0] * z; S[6] += w[1] * z; S[7] += z; });
                var a11 = S[2] - S[0] * S[0] / N, a12 = S[4] - S[0] * S[1] / N, a22 = S[3] - S[1] * S[1] / N, b1 = (S[5] - S[0] * S[7] / N) / 2, b2 = (S[6] - S[1] * S[7] / N) / 2, det = a11 * a22 - a12 * a12;
                if (Math.abs(det) > 1e-12) {
                    var cx = (b1 * a22 - b2 * a12) / det, cy = (a11 * b2 - a12 * b1) / det, rr = 0;
                    q.forEach(function (w) { rr += Math.hypot(w[0] - cx, w[1] - cy) / N; });
                    if (q.every(function (w) { return Math.abs(Math.hypot(w[0] - cx, w[1] - cy) - rr) < Math.max(eps, rr * 0.01); })) {
                        var ctr = add(add(p0, e1, cx), e2, cy); ctr = add(ctr, ax, dot(sub(at, ctr), ax));   // 축 위, 누른 높이
                        return { k: 'cyl', c: ctr, r: rr, n: ax, ar: ar(list), tris: list };
                    }
                }
            }
        }
        if (flat.length > 2 && ar(flat) > size * size * 1e-4) return { k: 'plane', p: at, n: n0, ar: ar(flat), tris: flat };   // 면 구분 없이 이어진 메시
        return { k: 'face', p: at, ar: ar(list), tris: list };
    };

    // ── 누른 자리 ───────────────────────────────────────────────────
    var ray = function (v, x, y) {
        var r = v.renderer.domElement.getBoundingClientRect(), rc = new v.THREE.Raycaster();
        rc.setFromCamera(new v.THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), v.camera);
        return rc;
    };
    // 잘려 나간 쪽은 누를 수 없다. 잘린 면(채운 자리)을 눌렀으면 그 자리를 첫 결과로 준다(cap).
    var filter = function (v, hits, rc) {
        var S = v.sec; if (!S || !S.plane) return hits;
        var ok = hits.filter(function (h) { return S.plane.distanceToPoint(h.point) > -1e-4; });
        if (ok.length && rc && S.plane.distanceToPoint(rc.ray.origin) < 0) {
            var h0 = ok[0], n = h0.face && h0.face.normal, at = rc.ray.intersectPlane(S.plane, new v.THREE.Vector3());
            if (n && at && n.dot(rc.ray.direction) > 0 && rc.ray.origin.distanceTo(at) <= h0.distance) ok.unshift({ point: at, object: h0.object, distance: rc.ray.origin.distanceTo(at), face: { normal: S.plane.normal.clone().negate() }, faceIndex: -1, cap: true });
        }
        return ok;
    };
    var hitAt = function (v, x, y) {
        var ps = v.parts.filter(function (p) { return p.visible && p.material.opacity > 0.5; });
        var off = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]];   // 테두리 바로 바깥을 눌러도 그 모서리를 잡는다
        for (var i = 0; i < off.length; i++) { var rc = ray(v, x + off[i][0], y + off[i][1]), h = filter(v, rc.intersectObjects(ps, false), rc)[0]; if (h) return h; }
        return null;
    };
    var arr = function (p) { return [p.x, p.y, p.z]; };
    var scr = function (v, w) { var q = new v.THREE.Vector3(w[0], w[1], w[2]).project(v.camera), c = v.renderer.domElement; return { x: (q.x + 1) / 2 * c.clientWidth, y: (1 - q.y) / 2 * c.clientHeight, ok: q.z > -1 && q.z < 1 }; };
    var pxWorld = function (v, w) { return 2 * Math.tan(v.camera.fov * D2R / 2) * v.camera.position.distanceTo(new v.THREE.Vector3(w[0], w[1], w[2])) / Math.max(1, v.renderer.domElement.clientHeight); };
    // → 부품 안 좌표의 특징 하나 { k, …, part }
    var pickFeat = function (v, ev) {
        var h = hitAt(v, ev.clientX, ev.clientY); if (!h) return null;
        var p = h.object, o = arr(p.position), at = sub(arr(h.point), o), r = v.renderer.domElement.getBoundingClientRect();
        var mx = ev.clientX - r.left, my = ev.clientY - r.top, far = pxWorld(v, arr(h.point)) * 16, M = null;
        if (h.cap) { var sp = v.sec.by && v.sec.by[p.userData.key]; if (sp) M = v.sec.em[p.userData.key] || (v.sec.em[p.userData.key] = edgeMap(sp, 1e-3)); }
        else {
            if (!p.userData.b3em) { var eg = p.userData.edge ? p.userData.edge.geometry : new v.THREE.EdgesGeometry(p.geometry, 25); p.userData.b3em = edgeMap(eg.getAttribute('position').array, 1e-3); }
            M = p.userData.b3em;
        }
        var done = function (f) { f.part = p.userData.key; f.at = at; return f; };
        if (M) {
            var bn = -1, bd = C.pxPoint, bs = -1, be = C.pxEdge, i, q;
            var sc = new Array(M.pts.length);
            for (i = 0; i < M.pts.length; i++) if (nrm(sub(M.pts[i], at)) < far * 40) sc[i] = scr(v, add(M.pts[i], o));
            for (i = 0; i < M.segs.length; i++) {
                var A = M.pts[M.segs[i][0]], Z = M.pts[M.segs[i][1]], d = sub(Z, A), t = Math.max(0, Math.min(1, dot(sub(at, A), d) / (dot(d, d) || 1)));
                if (nrm(sub(add(A, d, t), at)) > far) continue;   // 누른 표면에서 떨어진 모서리(뒤쪽·가려진 것)는 빼고
                var s1 = scr(v, add(A, o)), s2 = scr(v, add(Z, o)), dx = s2.x - s1.x, dy = s2.y - s1.y, tt = Math.max(0, Math.min(1, ((mx - s1.x) * dx + (my - s1.y) * dy) / (dx * dx + dy * dy || 1)));
                q = Math.hypot(s1.x + dx * tt - mx, s1.y + dy * tt - my); if (q < be) { be = q; bs = i; }
            }
            for (i = 0; i < M.pts.length; i++) { if (!sc[i] || nrm(sub(M.pts[i], at)) > far) continue; q = Math.hypot(sc[i].x - mx, sc[i].y - my); if (q < bd && isCorner(M, i)) { bd = q; bn = i; } }
            if (bn >= 0) return done({ k: 'pt', p: M.pts[bn], snap: true });
            if (bs >= 0) return done(edgeOf(M, bs));
        }
        if (h.cap) return done({ k: 'plane', p: at, n: arr(v.sec.plane.normal), ar: 0, cap: true });
        return done(faceOf(p, h.faceIndex, at));
    };

    // ── 값 계산(부품 안 좌표 = 조립 상태의 실제 자리) ────────────────────
    var ptOf = function (f) { return f.k === 'line' ? add(f.a, sub(f.b, f.a), 0.5) : f.k === 'arc' || f.k === 'cyl' ? f.c : f.p; };
    var dirOf = function (f) { return f.k === 'line' ? uni(sub(f.b, f.a)) : f.k === 'cyl' ? f.n : null; };
    var one = function (f) {
        if (f.k === 'line') return { t: len(nrm(sub(f.b, f.a))), v: nrm(sub(f.b, f.a)), nm: _t('모서리 길이', 'Edge length') };
        if (f.k === 'arc') return { t: 'Ø ' + len(f.r * 2), v: f.r * 2, nm: f.sw > 6.28 ? _t('원', 'Circle') : _t('원호', 'Arc'), x: 'R ' + len(f.r) + ' · ' + _t('둘레 ', 'length ') + len(f.r * f.sw) };
        if (f.k === 'cyl') return { t: 'Ø ' + len(f.r * 2), v: f.r * 2, nm: _t('원통 면', 'Cylinder'), x: 'R ' + len(f.r) };
        if (f.k === 'curve') return { t: len(f.len), v: f.len, nm: _t('곡선 길이', 'Curve length') };
        if (f.k === 'plane') return f.cap ? { t: _t('단면', 'Section face'), v: 0, nm: _t('단면', 'Section') } : { t: area(f.ar), v: f.ar, nm: _t('평면 넓이', 'Plane area') };
        if (f.k === 'face') return { t: area(f.ar), v: f.ar, nm: _t('곡면 넓이', 'Surface area') };
        var u = unitNow(); return { t: f.p.map(function (c) { return num(c / u.mm); }).join(', '), v: 0, nm: _t('꼭짓점 좌표', 'Vertex X, Y, Z') };
    };
    var pair = function (a, b) {
        var pa = ptOf(a), pb = ptOf(b), da = dirOf(a), db = dirOf(b), na = a.k === 'plane' ? a.n : null, nb = b.k === 'plane' ? b.n : null;
        var D = function (p, q, nm) { var d = sub(q, p), u = unitNow(); return { t: len(nrm(d)), v: nrm(d), p: p, q: q, nm: nm, x: 'ΔX ' + num(Math.abs(d[0]) / u.mm) + ' · ΔY ' + num(Math.abs(d[1]) / u.mm) + ' · ΔZ ' + num(Math.abs(d[2]) / u.mm) }; };
        var A = function (deg, nm) { return { t: deg.toFixed(2) + '°', v: deg, deg: true, p: pa, q: pb, nm: nm, x: _t('보각 ', 'suppl. ') + (180 - deg).toFixed(2) + '°' }; };
        var acute = function (u, w) { var x = ang(u, w); return Math.min(x, 180 - x); };
        if (na && nb) { var g = acute(na, nb); return g < C.parallel ? D(pa, add(pa, na, dot(sub(pb, pa), na)), _t('면 사이 거리', 'Between planes')) : A(ang(na, nb), _t('두 면 각도', 'Angle between planes')); }
        if (na || nb) {
            var n = na || nb, o = na ? pa : pb, f = na ? b : a, fp = na ? pb : pa, fd = dirOf(f);
            if (fd && Math.abs(90 - ang(fd, n)) >= C.parallel) return A(Math.abs(90 - acute(fd, n)), _t('면과 선 각도', 'Line to plane'));
            return D(fp, add(fp, n, -dot(sub(fp, o), n)), f.k === 'cyl' ? _t('면에서 원통 축까지', 'Plane to axis') : f.k === 'arc' ? _t('면에서 원 중심까지', 'Plane to centre') : _t('면에서 수직 거리', 'Perpendicular'));
        }
        if (da && db) return acute(da, db) < C.parallel ? D(pa, add(add(pb, db, 0), db, dot(sub(pa, pb), db)), _t('나란한 두 선 거리', 'Between parallel lines')) : A(acute(da, db), _t('두 선 각도', 'Angle between lines'));
        if (da || db) { var dd = da || db, lo = da ? pa : pb, pt = da ? pb : pa; return D(pt, add(lo, dd, dot(sub(pt, lo), dd)), _t('선에서 수직 거리', 'Point to line')); }
        return D(pa, pb, a.k === 'arc' && b.k === 'arc' ? _t('중심 거리', 'Centre distance') : _t('두 점 거리', 'Distance'));
    };
    var DG = new WeakMap();   // 치수마다 끌 때 쓸 기준(그릴 때 적음) — 저장되는 자료에는 안 넣는다
    var AXV = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    var axLen = function (m) {   // 한 방향(X·Y·Z) 길이만
        var pa = ptOf(m.f[0]), pb = ptOf(m.f[1]), L = Math.abs(dot(sub(pb, pa), AXV[m.ax]));
        return { t: len(L), v: L, p: pa, q: pb, nm: (m.nm === 'part' ? _t('부품 크기 ', 'Part size ') : '') + _t(m.ax.toUpperCase() + ' 방향 거리', m.ax.toUpperCase() + ' distance'), x: _t('직선 ', 'line ') + len(nrm(sub(pb, pa))) };
    };
    var calc = function (m) { return m.ax && m.f.length > 1 ? axLen(m) : m.f.length > 1 ? pair(m.f[0], m.f[1]) : one(m.f[0]); };
    // 저장할 만큼만(반올림, 삼각형 목록은 빼고) — 원호는 그릴 점을 몇 개만
    var slim = function (f) {
        var R = function (x) { return Array.isArray(x) ? x.map(R) : typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x; }, o = {};
        ['k', 'p', 'a', 'b', 'c', 'r', 'n', 'sw', 'len', 'ar', 'cap', 'part'].forEach(function (k) { if (f[k] != null) o[k] = R(f[k]); });
        if (f.pts && f.k !== 'line') { var st = Math.max(1, Math.ceil(f.pts.length / 48)), pts = f.pts.filter(function (x, i) { return i % st === 0 || i === f.pts.length - 1; }); o.pts = R(pts); }
        return o;
    };

    // ── 그리기 ──────────────────────────────────────────────────────
    var offOf = function (v, f) { var p = v.byKey[f.part]; return p ? arr(p.position) : [0, 0, 0]; };
    var stale = function (v, m) { return m.f.some(function (f) { return !v.byKey[f.part]; }); };
    var paint2d = function (v) {
        var host = v.host, cv = host.querySelector('.b3t-cv'), w = host.clientWidth, h = host.clientHeight, k = Math.min(2, window.devicePixelRatio || 1);
        if (!cv) { cv = document.createElement('canvas'); cv.className = 'b3t-cv'; cv.style.cssText = 'position:absolute; left:0; top:0; width:100%; height:100%; z-index:2; pointer-events:none;'; host.insertBefore(cv, host.querySelector('.b3-labels')); }
        if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
        var x = cv.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h);
        var S = function (p) { return scr(v, p); };
        var poly = function (ps, col, lw, dash) { x.beginPath(); ps.forEach(function (p, i) { var q = S(p); if (i) x.lineTo(q.x, q.y); else x.moveTo(q.x, q.y); }); x.setLineDash([]); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = lw + 2.5; x.stroke(); x.setLineDash(dash || []); x.strokeStyle = col; x.lineWidth = lw; x.stroke(); x.setLineDash([]); };
        var dotAt = function (p, col) { var q = S(p); x.beginPath(); x.arc(q.x, q.y, 4, 0, 7); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = col; x.lineWidth = 2; x.stroke(); };
        var tag = function (q, t1, t2, col) {
            x.font = '600 12px sans-serif'; var w1 = x.measureText(t1).width; x.font = '10.5px sans-serif'; var w2 = t2 ? x.measureText(t2).width : 0, W = Math.max(w1, w2) + 14, H = t2 ? 33 : 20;
            var X = Math.max(2, Math.min(w - W - 2, q.x + 10)), Y = Math.max(2, Math.min(h - H - 2, q.y - H - 6));
            x.fillStyle = 'rgba(255,255,255,.95)'; x.strokeStyle = col; x.lineWidth = 1.2; x.beginPath(); if (x.roundRect) x.roundRect(X, Y, W, H, 5); else x.rect(X, Y, W, H); x.fill(); x.stroke();
            x.fillStyle = col; x.textBaseline = 'middle'; x.font = '600 12px sans-serif'; x.fillText(t1, X + 7, Y + 11); if (t2) { x.fillStyle = '#555'; x.font = '10.5px sans-serif'; x.fillText(t2, X + 7, Y + 25); }
        };
        var feat = function (f, col) {
            var o = offOf(v, f);
            if (f.pts) poly(f.pts.map(function (p) { return add(p, o); }), col, 2.5); else if (f.k === 'line') poly([add(f.a, o), add(f.b, o)], col, 2.5);
            if (f.k === 'arc' || f.k === 'cyl') dotAt(add(f.c, o), col); else if (f.k === 'pt') dotAt(add(f.p, o), col);
            return o;
        };
        // 남긴 치수 = 도면 모양 — 보조선 · 치수선 · 화살표 · 선을 따라 놓은 숫자. 잡아 끌 자리는 v._dh 에 적어 둔다
        var tri = function (tip, ux, uy, col) { x.beginPath(); x.moveTo(tip.x, tip.y); x.lineTo(tip.x + ux * 11 - uy * 3.6, tip.y + uy * 11 + ux * 3.6); x.lineTo(tip.x + ux * 11 + uy * 3.6, tip.y + uy * 11 - ux * 3.6); x.closePath(); x.fillStyle = col; x.fill(); };
        var onLine = function (m, a, b, at, t, col, still, out) {
            var ln = Math.hypot(b.x - a.x, b.y - a.y), g = ln < 3 ? 0 : Math.atan2(b.y - a.y, b.x - a.x); if (g > Math.PI / 2) g -= Math.PI; if (g < -Math.PI / 2) g += Math.PI;
            x.font = '600 12px sans-serif'; var tw = x.measureText(t).width + 10;
            if (!still && ln < tw + 26) {   // 짧은 치수 — 숫자를 뺀 쪽으로 눕혀 비킨다
                var ox = out ? out.x : 0, oy = out ? out.y : 0, ol = Math.hypot(ox, oy); if (ol < 4) { ox = ln < 3 ? 0 : (b.y - a.y) / ln; oy = ln < 3 ? -1 : -(b.x - a.x) / ln; if (oy > 0.01) { ox = -ox; oy = -oy; } ol = 1; }
                var k = Math.abs(ox / ol) * tw / 2 + Math.abs(oy / ol) * 10 + 6; at = { x: at.x + ox / ol * k, y: at.y + oy / ol * k }; g = 0;
            }
            x.save(); x.translate(at.x, at.y); x.rotate(g); x.fillStyle = 'rgba(255,255,255,.95)'; x.strokeStyle = col; x.lineWidth = 1; x.beginPath(); if (x.roundRect) x.roundRect(-tw / 2, -9, tw, 18, 4); else x.rect(-tw / 2, -9, tw, 18); x.fill(); x.stroke();
            x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 0.5); x.restore(); x.textAlign = 'left';
            v._dh.push({ m: m, a: a, b: b, c: at, w: tw, g: g });
        };
        var dimLine = function (m, P, Q, un, t, col) {
            var o = m.o || [0, 0, 0], e1 = add(P, o), L = dot(sub(Q, P), un), e2 = add(e1, un, L), ends = [[P, e1], [Q, e2]], a = S(e1), b = S(e2), ln = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / ln, uy = (b.y - a.y) / ln;
            ends.forEach(function (w2) { var d = sub(w2[1], w2[0]), l = nrm(d), px = pxWorld(v, w2[1]); if (l < px * 2) return; d = uni(d); poly([add(w2[0], d, Math.min(px * 3, l * 0.2)), add(w2[1], d, px * 6)], col, 1); });
            poly([e1, e2], col, 1.5); if (ln > 26) { tri(a, ux, uy, col); tri(b, -ux, -uy, col); }
            DG.set(m, { t: 'len', at: P, un: un }); var m0 = S(add(P, un, L / 2)), m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; onLine(m, a, b, m1, t, col, false, { x: m1.x - m0.x, y: m1.y - m0.y });
        };
        var kept = function (m, col) {
            var c = calc(m), o0 = feat(m.f[0], col), f0 = m.f[0];
            if (m.f.length < 2) {
                if (f0.k === 'line') { dimLine(m, add(f0.a, o0), add(f0.b, o0), uni(sub(f0.b, f0.a)), c.t, col); return; }
                if ((f0.k === 'arc' || f0.k === 'cyl') && m.o) {
                    var C0 = add(f0.c, o0), ud = uni(m.o), R1 = add(C0, ud, f0.r), R2 = add(C0, ud, -f0.r), E = add(C0, ud, Math.max(nrm(m.o), f0.r)), s1 = S(R1), s2 = S(R2), se = S(E), ln = Math.hypot(s1.x - s2.x, s1.y - s2.y) || 1, wx = (s1.x - s2.x) / ln, wy = (s1.y - s2.y) / ln, sml = ln < 32;
                    poly([sml ? add(R2, ud, -pxWorld(v, R2) * 16) : R2, E], col, 1.5); tri(s1, sml ? wx : -wx, sml ? wy : -wy, col); tri(s2, sml ? -wx : wx, sml ? -wy : wy, col);
                    DG.set(m, { t: 'dia', at: C0, n: f0.n }); onLine(m, s2, se, se, c.t, col, true); return;
                }
                var at0 = add(f0.k === 'arc' && f0.pts ? f0.pts[0] : ptOf(f0), o0); leader(m, at0, c.t, c.nm, col); return;
            }
            var o1 = feat(m.f[1], col), pq = pairPts(m, c, o0, o1);
            if (c.deg) { poly(pq, col, 1.6, [5, 4]); dotAt(pq[0], col); dotAt(pq[1], col); leader(m, add(pq[0], sub(pq[1], pq[0]), 0.5), c.t, c.nm, col); return; }
            var un = m.ax ? AXV[m.ax] : nrm(sub(pq[1], pq[0])) < 1e-9 ? [1, 0, 0] : uni(sub(pq[1], pq[0])); dimLine(m, pq[0], pq[1], un, (m.ax ? m.ax.toUpperCase() + ' ' : '') + c.t, col);
        };
        var leader = function (m, at, t1, t2, col) {   // 넓이·각도·좌표 — 말풍선을 끌면 선이 따라간다
            var w1 = add(at, m.o || [0, 0, 0]), q = S(w1); if (m.o) poly([at, w1], col, 1); DG.set(m, { t: 'tag', at: at }); tag(q, t1, t2, col);
            x.font = '600 12px sans-serif'; v._dh.push({ m: m, a: q, b: q, c: { x: q.x + 45, y: q.y - 20 }, w: 84, g: 0, h: 34 });
        };
        var pairPts = function (m, c, o0, o1) {
            var p = add(c.p, o0), q = add(c.q, o1); if (m.ax || c.deg) return [p, q];
            if (m.f[0].k === 'plane' && m.f[1].k !== 'plane') return [add(c.p, o1), add(c.q, o0)];   // 수선의 발은 면 쪽 부품을 따라간다
            if (!dirOf(m.f[1]) && dirOf(m.f[0]) && m.f[1].k !== 'plane') return [add(c.p, o1), add(c.q, o0)];
            return [p, q];
        };
        var draw = function (m, col) {
            var c = calc(m), o0 = feat(m.f[0], col);
            if (m.f.length < 2) { tag(S(add(m.f[0].k === 'arc' && m.f[0].pts ? m.f[0].pts[0] : ptOf(m.f[0]), o0)), c.t, c.nm, col); return; }
            var o1 = feat(m.f[1], col), pq = pairPts(m, c, o0, o1), p = pq[0], q = pq[1];
            poly([p, q], col, 1.6, c.deg ? [5, 4] : null); dotAt(p, col); dotAt(q, col);
            var a = S(p), b = S(q); tag({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, c.t, c.deg ? c.nm : c.x, col);
        };
        v._dh = [];
        if (!v.anim) {
            ((v.sheet && v.sheet.meas3) || []).forEach(function (m) { if (!stale(v, m)) kept(m, C.selColor); });
            var T = v.meas, bx = T && T.on && T.hbox && boxGrp(v, T.hbox);
            if (bx) [0, 1, 2].forEach(function (a) { edgesOf(bx, a).forEach(function (e) { poly(e, C.hovColor, 1.5); }); });
            if (T && T.on) {
                if (T.hov && !(T.sel && T.hov.part === T.sel.part && T.hov.k === T.sel.k && nrm(sub(ptOf(T.hov), ptOf(T.sel))) < 1e-6 && T.hov.k !== 'plane')) { if (T.sel) draw({ f: [T.sel, T.hov], ax: AXV[v.mmode] ? v.mmode : undefined }, C.hovColor); else draw({ f: [T.hov] }, C.hovColor); }
                else if (T.sel) draw({ f: [T.sel] }, C.selColor);
            }
        }
        // 왼쪽 아래 축 표시
        var cx = 34, cy = h - 48, inv = v.camera.quaternion.clone().invert();
        [['X', 1, 0, 0, '#e03131'], ['Y', 0, 1, 0, '#2f9e44'], ['Z', 0, 0, 1, '#1971c2']].map(function (a) { var d = new v.THREE.Vector3(a[1], a[2], a[3]).applyQuaternion(inv); return { n: a[0], d: d, c: a[4] }; }).sort(function (a, b) { return a.d.z - b.d.z; })
            .forEach(function (a) { var ex = cx + a.d.x * 22, ey = cy - a.d.y * 22; x.strokeStyle = a.c; x.lineWidth = 2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(ex, ey); x.stroke(); x.fillStyle = a.c; x.font = '700 10px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(a.n, cx + a.d.x * 30, cy - a.d.y * 30); x.textAlign = 'left'; });
    };
    // ── 부품 크기 · 치수 끌기 ──────────────────────────────────────────
    var boxGrp = function (v, key) { var p0 = v.byKey[key]; if (!p0) return null; var b = new v.THREE.Box3(), o = p0.position; (v.groups[p0.userData.grp] || [p0]).forEach(function (p) { b.union(p.geometry.boundingBox); }); return { lo: [b.min.x + o.x, b.min.y + o.y, b.min.z + o.z], hi: [b.max.x + o.x, b.max.y + o.y, b.max.z + o.z], o: arr(o) }; };
    var edgesOf = function (b, a) { var q = (a + 1) % 3, w = (a + 2) % 3, r = []; [0, 1].forEach(function (i) { [0, 1].forEach(function (j) { var p1 = [], p2 = []; p1[a] = b.lo[a]; p2[a] = b.hi[a]; p1[q] = p2[q] = i ? b.hi[q] : b.lo[q]; p1[w] = p2[w] = j ? b.hi[w] : b.lo[w]; r.push([p1, p2]); }); }); return r; };
    // 가로·세로·높이 셋 — 화면에서 부품 바깥쪽에 보이는 변에 하나씩, 바깥으로 조금 띄워서(모델의 X·Y·Z 방향으로 잰다)
    var partSize = function (v, key) {
        var b = boxGrp(v, key); if (!b) return; var c = add(b.lo, sub(b.hi, b.lo), 0.5), sc = scr(v, c), s = sheetW(v), gap = pxWorld(v, c) * 26, out = [], used = {};
        [0, 1, 2].forEach(function (a) {
            if (b.hi[a] - b.lo[a] < 1e-6) return;
            var best = null; edgesOf(b, a).forEach(function (e, i) { var m = add(e[0], sub(e[1], e[0]), 0.5), q = scr(v, m), l = Math.hypot(q.x - sc.x, q.y - sc.y) + (q.y - sc.y) * 0.2; if (!best || l > best.l) best = { l: l, e: e, m: m }; });
            var o = [0, 0, 0], ob = -1; [(a + 1) % 3, (a + 2) % 3].forEach(function (k) { var u = [0, 0, 0]; u[k] = best.m[k] >= c[k] ? 1 : -1; var q = scr(v, add(best.m, u, gap)), q0 = scr(v, best.m), l = Math.hypot(q.x - sc.x, q.y - sc.y) - Math.hypot(q0.x - sc.x, q0.y - sc.y); if (l > ob) { ob = l; o = u.map(function (z) { return z * gap; }); } });
            out.push({ f: best.e.map(function (p) { return slim({ k: 'pt', p: sub(p, b.o), part: key }); }), ax: 'xyz'[a], nm: 'part', o: o });
        });
        s.meas3 = (s.meas3 || []).concat(out); if (I().dirty) I().dirty();
    };
    var dimAt = function (v, ev) {   // 누른 자리의 남긴 치수(숫자 상자 · 치수선 6px)
        var r = v.renderer.domElement.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, L = v._dh || [];
        for (var i = L.length - 1; i >= 0; i--) {
            var h = L[i], dx = x - h.c.x, dy = y - h.c.y, c = Math.cos(h.g), s = Math.sin(h.g); if (Math.abs(dx * c + dy * s) < h.w / 2 + 1 && Math.abs(dy * c - dx * s) < (h.h || 18) / 2 + 1) return h.m;
            var ex = h.b.x - h.a.x, ey = h.b.y - h.a.y, l2 = ex * ex + ey * ey, t = l2 ? Math.max(0, Math.min(1, ((x - h.a.x) * ex + (y - h.a.y) * ey) / l2)) : 0; if (l2 && Math.hypot(x - h.a.x - ex * t, y - h.a.y - ey * t) < 6) return h.m;
        }
        return null;
    };
    var dimDrag = function (v, m, ev) {
        var T = v.THREE, g = DG.get(m), n, vd = arr(v.camera.getWorldDirection(new T.Vector3())), o0 = (m.o || [0, 0, 0]).slice(), V = function (a) { return new T.Vector3(a[0], a[1], a[2]); };
        if (g.t === 'dia') n = Math.abs(dot(g.n, vd)) > 0.15 ? g.n : vd; else if (g.t === 'tag') n = vd;
        else {   // 치수선과 나란하고 화면을 가장 많이 보는 모델 축 평면 위에서 — 없으면 화면을 보는 면
            var bd = 0.3; n = null; [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach(function (a) { var k = Math.abs(dot(a, vd)); if (Math.abs(dot(a, g.un)) < 0.02 && k > bd) { bd = k; n = a; } });
            if (!n) { n = add(vd, g.un, -dot(vd, g.un)); if (nrm(n) < 1e-6) n = crs(g.un, Math.abs(g.un[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]); }
        }
        var pl = new T.Plane().setFromNormalAndCoplanarPoint(V(n).normalize(), V(add(g.at, g.t === 'dia' ? [0, 0, 0] : o0))), at = function (e) { var q = ray(v, e.clientX, e.clientY).ray.intersectPlane(pl, new T.Vector3()); return q && arr(q); }, s0 = at(ev), moved = false;
        v.controls.enabled = false; v.meas.drag = true;
        var mv = function (e) {
            if (!moved && Math.hypot(e.clientX - ev.clientX, e.clientY - ev.clientY) < 3) return; var q = at(e); if (!q || !s0) return; var o = g.t === 'dia' ? sub(q, g.at) : add(o0, sub(q, s0)); if (g.t === 'len') o = add(o, g.un, -dot(o, g.un)); if (g.t === 'dia' && nrm(o) < 1e-6) return;
            m.o = o.map(function (z) { return Math.round(z * 1e4) / 1e4; }); moved = true; redraw(v);
        };
        var up = function () { window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); v.controls.enabled = true; if (v.meas) v.meas.drag = false; if (!moved) { if (g.t) window._b3t.click(v, ev); return; } if (I().dirty) { sheetW(v); I().dirty(); } redraw(v); };   // 끌지 않았으면 그 자리 모양을 누른 것
        window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true);
    };
    var dimDel = function (v, i) { var s = sheetW(v); if (!s.meas3 || i < 0) return; s.meas3.splice(i, 1); if (!s.meas3.length) delete s.meas3; if (I().dirty) I().dirty(); panel(v); redraw(v); };

    // 면 강조(그 면의 삼각형만 옅게 덧칠)
    var faceMesh = function (v, f, color) {
        if (!f || !f.tris) return null;
        if (!f._m) {
            var g = v.byKey[f.part].geometry, ix = g.getIndex().array, P = g.getAttribute('position').array, out = new Float32Array(f.tris.length * 9), n = 0;
            f.tris.forEach(function (t) { for (var j = 0; j < 3; j++) { var i = ix[t + j] * 3; out[n++] = P[i]; out[n++] = P[i + 1]; out[n++] = P[i + 2]; } });
            var G = new v.THREE.BufferGeometry(); G.setAttribute('position', new v.THREE.BufferAttribute(out, 3));
            f._m = new v.THREE.Mesh(G, new v.THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, side: v.THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        }
        f._m.material.color.setHex(color); f._m.position.copy(v.byKey[f.part].position);
        return f._m;
    };

    // ── 단면 ────────────────────────────────────────────────────────
    var curBox = function (v, ps) {
        var b = new v.THREE.Box3();
        (ps || v.parts).forEach(function (p) { if (!p.visible) return; var q = p.geometry.boundingBox.clone(); q.min.add(p.position); q.max.add(p.position); b.union(q); });
        return b;
    };
    var range = function (v) {   // 자르는 방향으로 본 모델의 처음과 끝
        var b = curBox(v), n = v.sec.n, lo = 1e18, hi = -1e18;
        for (var i = 0; i < 8; i++) { var d = dot([i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z], n); lo = Math.min(lo, d); hi = Math.max(hi, d); }
        return lo > hi ? [0, 1] : [lo, hi];
    };
    var secPlane = function (v) { var S = v.sec, s = S.flip ? 1 : -1; S.plane = new v.THREE.Plane(new v.THREE.Vector3(S.n[0] * s, S.n[1] * s, S.n[2] * s), -S.d * s); S.sig = ''; };
    var secStart = function (v, n, d, name) {
        v.sec = v.sec || { fill: true }; var S = v.sec; S.n = uni(n); S.axis = name;
        S.rg = range(v); S.d = d == null ? (S.rg[0] + S.rg[1]) / 2 : d;
        S.flip = dot(sub(arr(v.camera.position), arr(v.controls.target)), S.n) < 0;   // 보는 쪽을 걷어낸다 — 켜자마자 속이 보이게
        secPlane(v);
    };
    // 부품마다 자른 윤곽선 — 자리·보이는 부품이 그대로면 다시 안 센다
    var secLines = function (v) {
        var S = v.sec, h = 0; v.parts.forEach(function (p, i) { if (p.visible) h = (h * 31 + p.position.x * 7 + p.position.y * 13 + p.position.z * 17 + i) % 1e9; });
        var sig = S.n.join() + S.d + S.flip + h; if (sig === S.sig) return; S.sig = sig;
        var all = [], by = {}, nx = S.n[0], ny = S.n[1], nz = S.n[2];
        v.parts.forEach(function (p) {
            if (!p.visible) return;
            var b = p.geometry.boundingBox, o = p.position, d0 = S.d - (o.x * nx + o.y * ny + o.z * nz), lo = 0, hi = 0;
            [[nx, b.min.x, b.max.x], [ny, b.min.y, b.max.y], [nz, b.min.z, b.max.z]].forEach(function (a) { lo += Math.min(a[0] * a[1], a[0] * a[2]); hi += Math.max(a[0] * a[1], a[0] * a[2]); });
            if (d0 < lo || d0 > hi) return;
            var P = p.geometry.getAttribute('position').array, ix = p.geometry.getIndex().array, N = P.length / 3, ds = new Float64Array(N), i, seg = [];
            for (i = 0; i < N; i++) { var q = P[i * 3] * nx + P[i * 3 + 1] * ny + P[i * 3 + 2] * nz - d0; ds[i] = q === 0 ? 1e-9 : q; }
            for (i = 0; i < ix.length; i += 3) {
                var a = ix[i], c = ix[i + 1], e = ix[i + 2], sa = ds[a] > 0, sc2 = ds[c] > 0, se = ds[e] > 0;
                if (sa === sc2 && sc2 === se) continue;
                [[a, c], [c, e], [e, a]].forEach(function (w) { if ((ds[w[0]] > 0) === (ds[w[1]] > 0)) return; var t = ds[w[0]] / (ds[w[0]] - ds[w[1]]); for (var j = 0; j < 3; j++) seg.push(P[w[0] * 3 + j] + (P[w[1] * 3 + j] - P[w[0] * 3 + j]) * t); });
            }
            if (!seg.length) return;
            by[p.userData.key] = seg;
            for (i = 0; i < seg.length; i += 3) all.push(seg[i] + o.x, seg[i + 1] + o.y, seg[i + 2] + o.z);
        });
        S.by = by; S.em = {};
        if (!S.line) { S.line = new v.THREE.LineSegments(new v.THREE.BufferGeometry(), new v.THREE.LineBasicMaterial({ color: C.secLine })); S.line.frustumCulled = false; S.scene.add(S.line); }
        S.line.geometry.dispose(); S.line.geometry = new v.THREE.BufferGeometry(); S.line.geometry.setAttribute('position', new v.THREE.BufferAttribute(new Float32Array(all), 3));
    };
    var secInit = function (v) {
        var S = v.sec, T = v.THREE; if (S.scene) return;
        S.scene = new T.Scene();
        var c = document.createElement('canvas'); c.width = c.height = 16; var x = c.getContext('2d');
        x.fillStyle = C.capColor; x.fillRect(0, 0, 16, 16); x.strokeStyle = C.capLine; x.lineWidth = 1.2; x.beginPath(); x.moveTo(-2, 18); x.lineTo(18, -2); x.moveTo(-2, 2); x.lineTo(2, -2); x.moveTo(14, 18); x.lineTo(18, 14); x.stroke();
        var tx = new T.CanvasTexture(c); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.colorSpace = T.SRGBColorSpace;
        S.cap = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: tx, side: T.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc, stencilFail: T.ZeroStencilOp, stencilZFail: T.ZeroStencilOp, stencilZPass: T.ZeroStencilOp, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
        S.cap.frustumCulled = false; S.scene.add(S.cap);
        var mk = function (side, op) { return new T.MeshBasicMaterial({ side: side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op }); };
        S.back = mk(T.BackSide, T.IncrementWrapStencilOp); S.front = mk(T.FrontSide, T.DecrementWrapStencilOp);
    };
    var draw = function (v) {
        var R = v.renderer, S = v.sec, T = v.THREE, cam = v.camera;
        if (v.ortho) { var bb = curBox(v), rad = bb.isEmpty() ? 1 : bb.getSize(new T.Vector3()).length(), dist = cam.position.distanceTo(bb.isEmpty() ? v.controls.target : bb.getCenter(new T.Vector3())); cam.near = Math.max(dist * 0.02, dist - rad); cam.far = dist + rad; cam.updateProjectionMatrix(); }
        if (!S || !S.plane || v.anim) { R.clippingPlanes = []; R.render(v.scene, cam); }
        else {
            secInit(v); secLines(v);
            var clip = [S.plane]; R.autoClear = false; R.clear(true, true, true);
            if (S.fill) {
                // 안쪽으로 들어간 면과 나온 면의 수가 안 맞는 자리 = 잘린 속 → 그 자리에만 빗금을 칠한다
                var hid = [], hg = v.hGroup && v.hGroup.visible;
                v.parts.forEach(function (p) { var e = p.userData.edge; if (e && e.visible) { e.visible = false; hid.push(e); } if (p.visible && p.material.opacity <= 0.5) { p.visible = false; hid.push(p); } });
                if (v.hGroup) v.hGroup.visible = false;
                R.clippingPlanes = clip;
                v.scene.overrideMaterial = S.back; R.render(v.scene, cam); v.scene.overrideMaterial = S.front; R.render(v.scene, cam); v.scene.overrideMaterial = null;
                hid.forEach(function (o) { o.visible = true; }); if (v.hGroup) v.hGroup.visible = hg;
                var b = curBox(v), ctr = b.getCenter(new T.Vector3()), sz = Math.max(1e-3, b.getSize(new T.Vector3()).length() * 1.2);
                S.cap.position.copy(S.plane.projectPoint(ctr, new T.Vector3())); S.cap.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), S.plane.normal); S.cap.scale.set(sz, sz, 1); S.cap.material.map.repeat.set(90, 90);
            }
            S.cap.visible = !!S.fill;
            R.clippingPlanes = []; R.render(S.scene, cam);
            R.clippingPlanes = clip; R.render(v.scene, cam);
        }
        var M = v.meas;
        if (M && M.on && !v.anim) {
            var ms = [faceMesh(v, M.sel, C.faceSel), M.hov !== M.sel ? faceMesh(v, M.hov, C.faceHover) : null].filter(Boolean);
            if (ms.length) { v.tScene = v.tScene || new T.Scene(); v.tScene.clear(); ms.forEach(function (m) { v.tScene.add(m); }); R.autoClear = false; R.render(v.tScene, cam); }
        }
        R.autoClear = true; R.clippingPlanes = [];
        paint2d(v);
    };

    // ── 판(단면·재기 조작) ────────────────────────────────────────────
    var partInfo = function (v, key) {
        var p0 = v.byKey[key]; if (!p0) return '';
        var ps = v.groups[p0.userData.grp] || [p0], b = new v.THREE.Box3(), vol = 0;
        ps.forEach(function (p) {
            b.union(p.geometry.boundingBox);
            if (p.userData.b3vol == null) { var P = p.geometry.getAttribute('position').array, ix = p.geometry.getIndex().array, s = 0; for (var i = 0; i < ix.length; i += 3) { var a = ix[i] * 3, c = ix[i + 1] * 3, e = ix[i + 2] * 3; s += P[a] * (P[c + 1] * P[e + 2] - P[c + 2] * P[e + 1]) - P[a + 1] * (P[c] * P[e + 2] - P[c + 2] * P[e]) + P[a + 2] * (P[c] * P[e + 1] - P[c + 1] * P[e]); } p.userData.b3vol = Math.abs(s / 6); }
            vol += p.userData.b3vol;
        });
        var s = b.getSize(new v.THREE.Vector3()), u = unitNow(), nm = ((v.sheet && v.sheet.names) || {})[p0.userData.grp] || p0.userData.name;
        return '<b>' + _esc(nm) + '</b> · ' + [s.x, s.y, s.z].map(function (q) { return num(q / u.mm); }).join(' × ') + ' ' + u.k + ' · ' + _t('부피 ', 'vol. ') + (vol >= 1000 ? (vol / 1000).toFixed(2) + ' cm³' : vol.toFixed(1) + ' mm³');
    };
    var panel = function (v) {
        var el = v.host.querySelector('.b3t-panel'); if (!el) return;
        var S = v.sec && v.sec.plane ? v.sec : null, M = v.meas && v.meas.on ? v.meas : null, u = unitNow(), h = '';
        var row = function (x) { return '<div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">' + x + '</div>'; };
        if (S) {
            S.rg = range(v);
            h += row('<b style="margin-right:2px;">✂ ' + _t('단면', 'Section') + '</b>' + ['X', 'Y', 'Z'].map(function (a) { return B('sec-' + a, a, _t(a + '축에 수직으로 자르기', 'Cut across ' + a), S.axis === a); }).join('')
                + B('sec-view', _t('화면 방향', 'View'), _t('지금 보는 방향에 수직으로 자르기', 'Cut facing the view'), S.axis === 'view') + B('sec-face', _t('면 고르기', 'Pick face'), _t('누른 평면과 나란히 자르기', 'Cut parallel to a face you click'), S.pick || S.axis === 'face')
                + B('sec-flip', '⇄ ' + _t('반대쪽', 'Flip'), _t('남기는 쪽 바꾸기', 'Keep the other side')) + B('sec-fill', _t('속 채우기', 'Fill'), _t('잘린 속을 빗금으로 채우기', 'Hatch the cut'), S.fill) + B('sec-off', '✕', _t('단면 끄기', 'Turn off')))
                + row('<span style="color:#555;">' + _t('자리', 'Position') + '</span><input data-b3tsl type="range" min="0" max="1000" value="' + Math.round((S.d - S.rg[0]) / ((S.rg[1] - S.rg[0]) || 1) * 1000) + '" style="flex:1; min-width:120px; height:14px; margin:0;">'
                    + '<input data-b3tsd type="number" step="any" value="' + (S.d / u.mm).toFixed(2) + '" title="' + _esc(_t('자르는 자리(원점에서)', 'Cut position')) + '" style="width:82px; height:22px; border:1px solid #cfd8e3; border-radius:6px; padding:0 6px; font-size:12px; box-sizing:border-box;"> ' + u.k);
            if (S.pick) h += '<div style="color:#7a5200;">' + _t('자를 방향이 될 평면을 누르세요', 'Click a flat face') + '</div>';
        }
        if (M) {
            if (h) h += '<div style="border-top:1px solid #e3e8ee;"></div>';
            var list = (v.sheet && v.sheet.meas3) || [], units = window.BOMPLACE_MEAS_UNITS || [{ k: 'mm' }];
            h += row('<b style="margin-right:2px;">📏 ' + _t('측정', 'Measure') + '</b><select data-b3tu style="' + (window._uiSelectStyle ? window._uiSelectStyle(false) : '') + '">' + units.map(function (q) { return '<option' + (q.k === u.k ? ' selected' : '') + '>' + q.k + '</option>'; }).join('') + '</select>'
                // 누를 때마다 줄 수가 바뀌면 3D 화면이 위아래로 튄다 → 단추는 늘 두고 쓸 수 없을 때만 흐리게
                + B('meas-keep', '📌 ' + _t('이 값 남기기', 'Keep'), _t('고른 하나의 값(지름·길이·넓이)을 남기기', 'Keep this value'), false, !M.sel) + B('meas-esc', _t('고른 것 취소', 'Clear pick'), 'Esc', false, !M.sel)
                + (B('meas-list', _t('남긴 치수 ', 'Kept ') + list.length + (M.list ? ' ▾' : ' ▸'), _t('목록 펴기/접기', 'Show list'), M.list, !list.length) + B('meas-clear', '✕ ' + _t('모두 지우기', 'Clear all'), '', false, !list.length)) + B('meas', _t('닫기', 'Close'), _t('재기 끄기(남긴 치수는 그대로 보임)', 'Stop measuring')));
            h += row([['', _t('자동', 'Auto'), _t('꼭짓점·모서리·원·면을 알아서 — 거리·각도·지름·길이·넓이', 'Distance, angle, diameter, length, area')], ['x', 'X', _t('두 곳의 X 방향 거리만', 'X distance only')], ['y', 'Y', _t('두 곳의 Y 방향 거리만', 'Y distance only')], ['z', 'Z', _t('두 곳의 Z 방향 거리만', 'Z distance only')], ['part', _t('부품', 'Part'), _t('부품을 한 번 누르면 가로·세로·높이', 'Click a part for its size')]].map(function (q) { return B('mode-' + q[0], q[1], q[2], (v.mmode || '') === q[0]); }).join('') + '<span style="color:#888;">' + _t('치수는 끌면 바깥으로 · 오른쪽 클릭 = 지우기', 'Drag a dimension outward · right-click = delete') + '</span>');
            var LN = '<div style="height:17px; line-height:17px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
            if (M.sel) { var c = one(M.sel); h += LN + '">' + _esc(c.nm) + ' <b style="color:' + C.selColor + ';">' + _esc(c.t) + '</b>' + (c.x ? ' <span style="color:#555;">' + _esc(c.x) + '</span>' : '') + ' <span style="color:#888;">· ' + _t('하나 더 누르면 둘 사이 거리·각도', 'Click another for distance / angle') + '</span></div>' + LN + ' color:#555;">' + partInfo(v, M.sel.part) + '</div>'; }
            else h += LN + ' color:#888;">' + (v.mmode === 'part' ? _t('크기를 볼 부품을 누르세요 — 모델의 X·Y·Z 방향으로 잽니다', 'Click a part (sizes along model X, Y, Z)') : AXV[v.mmode] ? _t('두 곳을 누르세요 — ' + v.mmode.toUpperCase() + ' 방향 거리만 잽니다', 'Click two points — ' + v.mmode.toUpperCase() + ' distance only') : _t('꼭짓점·모서리·원·면을 누르세요', 'Click a vertex, edge, circle or face')) + '</div>' + LN + ' color:#888;">' + _t('하나 = 크기 · 둘 = 사이 거리·각도 · Esc = 취소', 'One = size · two = distance or angle · Esc = cancel') + '</div>';
            if (v.explode > 0 || (v.sheet && v.sheet.moves && Object.keys(v.sheet.moves).length)) h += '<div style="color:#7a5200;">' + _t('분해해 벌린 상태여도 값은 조립했을 때의 치수입니다', 'Values are for the assembled state') + '</div>';
            if (list.length && M.list) h += '<div style="max-height:110px; overflow-y:auto;">' + list.map(function (m, i) {
                var bad = stale(v, m), q = bad ? null : calc(m);
                return '<div style="display:flex; gap:6px; align-items:center; padding:2px 0; border-top:1px solid #eef1f4;"><span style="flex:1; min-width:0;">' + (i + 1) + '. ' + (bad ? _t('부품을 찾지 못함', 'part not found') : _esc(q.nm) + ' <b>' + _esc(q.t) + '</b>' + (q.x ? ' <span style="color:#888;">' + _esc(q.x) + '</span>' : '')) + '</span><button data-b3tdel="' + i + '" title="' + _esc(_t('이 치수 지우기', 'Delete')) + '" style="width:20px; height:20px; padding:0; border:1px solid #cfd8e3; border-radius:4px; background:#fff; color:#b1432f; cursor:pointer;">✕</button></div>';
            }).join('') + '</div>';
        }
        el.style.display = h ? 'flex' : 'none'; el.innerHTML = h;
        // 재는 동안엔 조립 도구 단추를 접어 3D 화면을 넓힌다(재기를 닫으면 다시 나온다)
        ['ghost', 'axial', 'mix', 'drag', 'reset', 'harness', 'anim'].forEach(function (k) { var b = v.host.querySelector('[data-b3="' + k + '"]'); if (b) b.style.display = M ? 'none' : ''; });
        [['section', !!S], ['measure', !!M]].forEach(function (t) { var b = v.host.querySelector('[data-b3="' + t[0] + '"]'); if (b) { b.style.background = t[1] ? '#e6f7e9' : ''; b.style.boxShadow = t[1] ? 'inset 0 0 0 2px #4cd137' : ''; b.style.color = t[1] ? '#2b8a3e' : ''; } });
    };
    var sheetW = function (v) { var d = I().dataW ? I().dataW() : null, s = d && d.sheets.filter(function (x) { return x.id === v.sheet.id; })[0]; if (s) v.sheet = s; return v.sheet; };
    var keep = function (v, fs) {
        var s = sheetW(v), m = { f: fs.map(slim) }, f = m.f[0]; if (AXV[v.mmode] && fs.length > 1) m.ax = v.mmode;
        if (fs.length < 2 && (f.k === 'arc' || f.k === 'cyl')) { var e = add([1, 1, 0], f.n, -(f.n[0] + f.n[1])); if (nrm(e) < 0.1) e = crs(f.n, [0, 0, 1]); m.o = add([0, 0, 0], uni(e), f.r + pxWorld(v, add(f.c, offOf(v, f))) * 34).map(function (z) { return Math.round(z * 1e4) / 1e4; }); }
        (s.meas3 = s.meas3 || []).push(m); if (I().dirty) I().dirty(); };
    // X·Y·Z 만 잴 때는 누른 자리의 점으로(모서리면 그 위의 점, 원이면 중심)
    var axPt = function (v, f) {
        if (!f || !AXV[v.mmode] || f.k === 'pt' || f.k === 'arc') return f; var p = f.at || ptOf(f);
        if (f.k === 'line') { var d = sub(f.b, f.a); p = add(f.a, d, Math.max(0, Math.min(1, dot(sub(p, f.a), d) / (dot(d, d) || 1)))); }
        return { k: 'pt', p: p, part: f.part };
    };
    var measOff = function (v) { if (v.meas) v.meas = { on: false }; };
    var measOn = function (v) {
        if (v.hDraw || v.dragMode) ['harness', 'drag'].forEach(function (a) { var b = v.host.querySelector('[data-b3="' + a + '"]'); if (b && ((a === 'harness' && v.hDraw) || (a === 'drag' && v.dragMode))) b.click(); });
        var st = I().state; if (st && st.armed) { st.armed = ''; if (I().renderAll) I().renderAll(); }
        v.meas = { on: true, sel: null, hov: null };
    };
    var setOrtho = function (v, on) {
        var f0 = v.camera.fov, f1 = on ? C.orthoFov : 35; v.ortho = on;
        var t = v.controls.target, d = v.camera.position.clone().sub(t).multiplyScalar(Math.tan(f0 * D2R / 2) / Math.tan(f1 * D2R / 2));
        v.camera.fov = f1; v.camera.position.copy(t).add(d);
        if (!on) { var r = v.box.getSize(new v.THREE.Vector3()).length() || 1; v.camera.near = Math.max(0.01, r / 1500); v.camera.far = r * 100; }
        v.camera.updateProjectionMatrix(); v.controls.update(); redraw(v);
    };
    var fitParts = function (v, ps) {
        var b = curBox(v, ps); if (b.isEmpty()) return;
        var c = b.getCenter(new v.THREE.Vector3()), r = b.getSize(new v.THREE.Vector3()).length() / 2 || 1, d = v.camera.position.clone().sub(v.controls.target).normalize().multiplyScalar(r / Math.sin(v.camera.fov * D2R / 2) * 1.15);
        v.camera.position.copy(c).add(d); v.controls.target.copy(c); v.controls.update(); redraw(v);
    };
    var viewMenu = function (v, btnEl) {
        var sel = v.sel && v.groups[v.sel], need = _t('먼저 부품을 누르세요', 'pick a part first');
        var items = [{ id: 'ortho', label: (v.ortho ? '✓ ' : '') + _t('평행 투영', 'Parallel projection'), sub: _t('원근 없이 — 도면처럼', 'no perspective') },
            { id: 'fitsel', label: _t('고른 부품에 맞춤', 'Fit to part'), sub: sel ? '' : need }, { id: 'only', label: _t('고른 부품만 보기', 'Show only this part'), sub: sel ? '' : need }, { id: 'hide', label: _t('고른 부품 숨기기', 'Hide this part'), sub: sel ? _t('오른쪽 클릭도 됨', 'or right-click') : need }];
        if (!window._pickDropdown) return;
        window._pickDropdown(null, btnEl, items, null, function (id) {
            if (id === 'ortho') { setOrtho(v, !v.ortho); return; }
            var ps = v.sel && v.groups[v.sel]; if (!ps) { if (window.showToast) window.showToast(_t('3D 에서 부품을 먼저 누르세요', 'Pick a part first'), 'info', 2000); return; }
            if (id === 'fitsel') fitParts(v, ps);
            else if (id === 'only') { v.parts.forEach(function (p) { p.visible = p.userData.grp === v.sel; }); v.hidden = 1; fitParts(v, ps); }
            else { ps.forEach(function (p) { p.visible = false; }); v.hidden = (v.hidden || 0) + 1; redraw(v); }
        });
    };
    var cmd = function (v, a) {
        var S = v.sec;
        if (a === 'sec-off') v.sec.plane = null, v.sec.pick = false;
        else if (a === 'sec-flip') { S.flip = !S.flip; secPlane(v); }
        else if (a === 'sec-fill') S.fill = !S.fill;
        else if (a === 'sec-face') S.pick = !S.pick;
        else if (a === 'sec-view') secStart(v, arr(v.camera.position.clone().sub(v.controls.target)), null, 'view');
        else if (/^sec-[XYZ]$/.test(a)) { var x = a.slice(4); secStart(v, x === 'X' ? [1, 0, 0] : x === 'Y' ? [0, 1, 0] : [0, 0, 1], null, x); }
        else if (a === 'meas') measOff(v);
        else if (/^mode-/.test(a)) { v.mmode = a.slice(5); v.meas.sel = v.meas.hov = v.meas.hbox = null; }
        else if (a === 'meas-list') v.meas.list = !v.meas.list;
        else if (a === 'meas-esc') { v.meas.sel = null; }
        else if (a === 'meas-keep') { keep(v, [v.meas.sel]); v.meas.sel = null; }
        else if (a === 'meas-clear') { var s = sheetW(v); delete s.meas3; if (I().dirty) I().dirty(); }
        panel(v); redraw(v);
    };

    window._b3t = {
        // 도구 줄에 넣을 단추 · 판 자리(js/95 hostHtml)
        barHtml: function (Btn) {
            return Btn('views', '🎥 ' + _t('보기', 'View') + ' ▾', _t('평행 투영 · 고른 부품에 맞춤 · 고른 부품만 보기', 'Projection, isolate'))
                + Btn('section', '✂ ' + _t('단면', 'Section'), _t('단면 보기 — 축·화면 방향·누른 면으로 잘라 속을 본다', 'Section view')) + Btn('measure', '📏 ' + _t('측정', 'Measure'), _t('치수 측정 — 거리·각도·지름·길이·넓이', 'Measure'));
        },
        panelHtml: function () { return '<div class="b3t-panel" style="display:none; flex-direction:column; gap:5px; pointer-events:auto; border-top:1px solid #e3e8ee; padding-top:6px; margin-top:2px; font-size:12px; color:#333; width:100%; box-sizing:border-box;"></div>'; },
        draw: draw, filter: filter,
        btn: function (v, a) {
            if (a === 'views') { viewMenu(v, v.host.querySelector('[data-b3="views"]')); return true; }
            if (a === 'section') { if (v.sec && v.sec.plane) { cmd(v, 'sec-off'); return true; } var s = v.box.getSize(new v.THREE.Vector3()), k = s.x >= s.y && s.x >= s.z ? 'X' : s.y >= s.z ? 'Y' : 'Z'; cmd(v, (v.sec = v.sec || { fill: true }, 'sec-' + (v.sec.axis && v.sec.axis.length === 1 ? v.sec.axis : k))); return true; }
            if (a === 'measure') { if (v.meas && v.meas.on) measOff(v); else measOn(v); panel(v); redraw(v); return true; }
            return false;
        },
        // 누르기 — true 면 js/95 가 부품 고르기를 하지 않는다
        click: function (v, ev) {
            if (v.anim) return false;
            if (v.sec && v.sec.plane && v.sec.pick) {
                var h = hitAt(v, ev.clientX, ev.clientY), f0 = h && !h.cap ? faceOf(h.object, h.faceIndex, sub(arr(h.point), arr(h.object.position))) : null;
                if (f0 && f0.k === 'plane') { secStart(v, f0.n, dot(arr(h.point), f0.n) - 1e-3, 'face'); v.sec.flip = false; secPlane(v); v.sec.pick = false; }
                else if (window.showToast) window.showToast(_t('평평한 면을 눌러 주세요', 'Click a flat face'), 'info', 2000);
                panel(v); redraw(v); return true;
            }
            var M = v.meas; if (!M || !M.on) return false;
            var f = pickFeat(v, ev);
            if (v.mmode === 'part') { if (f) partSize(v, f.part); M.hbox = null; panel(v); redraw(v); return true; }
            f = axPt(v, f);
            if (!f) M.sel = null; else if (!M.sel) M.sel = f; else { keep(v, [M.sel, f]); M.sel = null; }
            M.hov = null; panel(v); redraw(v); return true;
        },
        hover: function (v, ev) {
            var M = v.meas; if (v.anim || !M || !M.on) return false;
            if (M.drag) return true; M.hbox = null;
            if (!M.sel && dimAt(v, ev)) { M.hov = null; v.renderer.domElement.style.cursor = 'move'; redraw(v); return true; }
            var f = pickFeat(v, ev); if (v.mmode === 'part') { M.hov = null; M.hbox = f && f.part; } else M.hov = axPt(v, f);
            v.renderer.domElement.style.cursor = 'crosshair'; redraw(v); return true;
        },
        busy: function (v) { return !!(v.meas && v.meas.on) || !!(v.sec && v.sec.pick); },
        sync: function (v) {
            var has = !!((v.sheet && v.sheet.harness) || []).length || !!v.hDraw;   // 하네스를 안 그린 모델엔 하네스 부속 단추를 안 보인다
            ['hshow', 'hroute'].forEach(function (k) { var b = v.host.querySelector('[data-b3="' + k + '"]'); if (b) b.style.display = has ? '' : 'none'; });
            if ((v.sec && v.sec.plane) || (v.meas && v.meas.on)) { var a = document.activeElement; if (!(a && a.closest && a.closest('.b3t-panel'))) panel(v); }
        },
        compose: function (v, cx) { var c = v.host.querySelector('.b3t-cv'); if (c) cx.drawImage(c, 0, 0, cx.canvas.width, cx.canvas.height); },
        wire: function (v) {
            var host = v.host, bar = host.querySelector('.b3-bar');
            // 단추 줄은 모델 위에 겹치지 않고 위에 자리를 차지한다(좁은 창에서 모델의 1/3 을 가렸다) — 3D 화면이 그만큼 아래로 내려간다
            if (bar && window.ResizeObserver) {
                host.style.overflow = 'visible';
                bar.style.cssText = 'position:absolute; left:0; right:0; bottom:100%; z-index:3; display:flex; flex-wrap:wrap; gap:4px; align-items:center; padding:6px 10px; background:#fff; border-bottom:1px solid #e3e8ee; box-sizing:border-box;';
                new ResizeObserver(function () { host.style.top = bar.offsetHeight + 'px'; }).observe(bar);
            }
            host.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-b3t]'), d = ev.target.closest('[data-b3tdel]');
                if (b) { ev.stopPropagation(); cmd(v, b.getAttribute('data-b3t')); }
                else if (d) { ev.stopPropagation(); dimDel(v, +d.getAttribute('data-b3tdel')); }
            });
            // 남긴 치수 잡아 끌기 · 오른쪽 클릭 = 지우기 — 모델 돌리기·부품 숨기기보다 먼저 받는다(재는 중일 때만, 점을 찍는 중에는 점이 먼저)
            var mine = function (ev) { return v.meas && v.meas.on && !v.meas.sel && !v.anim && ev.target === v.renderer.domElement ? dimAt(v, ev) : null; };
            host.addEventListener('pointerdown', function (ev) { var m = mine(ev); if (!m) return; ev.stopImmediatePropagation(); if (ev.button === 0) { ev.preventDefault(); dimDrag(v, m, ev); } }, true);
            host.addEventListener('contextmenu', function (ev) { var m = mine(ev); if (!m) return; ev.preventDefault(); ev.stopImmediatePropagation(); dimDel(v, v.sheet.meas3.indexOf(m)); }, true);
            host.addEventListener('input', function (ev) {
                if (!ev.target.matches('[data-b3tsl]')) return;
                var S = v.sec; S.d = S.rg[0] + (S.rg[1] - S.rg[0]) * ev.target.value / 1000; secPlane(v);
                var n = host.querySelector('[data-b3tsd]'); if (n) n.value = (S.d / unitNow().mm).toFixed(2); redraw(v);
            });
            host.addEventListener('change', function (ev) {
                if (ev.target.matches('[data-b3tsd]')) { var x = parseFloat(ev.target.value); if (isFinite(x)) { v.sec.d = x * unitNow().mm; secPlane(v); } ev.target.blur(); panel(v); redraw(v); }
                else if (ev.target.matches('[data-b3tu]')) { try { localStorage.setItem(UKEY, ev.target.value === 'mm' ? '' : ev.target.value); } catch (e) { /* 이번만 */ } ev.target.blur(); panel(v); redraw(v); }
            });
        },
        dimsAt: function (v) { return (v._dh || []).map(function (h) { return { a: h.a, b: h.b, c: h.c, o: h.m.o, ax: h.m.ax }; }); },
        calc: calc, pickFeat: pickFeat, edgeMap: edgeMap, edgeOf: edgeOf   // 하네스용
    };
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var vs = (window._bp3dInternals || {}).views || {}, v = null;
        Object.keys(vs).forEach(function (k) { if (vs[k].host && vs[k].host.isConnected && vs[k].host.offsetWidth && (window._b3t.busy(vs[k]))) v = vs[k]; });
        if (!v) return;
        if (v.sec && v.sec.pick) v.sec.pick = false; else if (v.meas.sel) v.meas.sel = null; else measOff(v);
        panel(v); redraw(v); e.stopPropagation(); e.stopImmediatePropagation();
    }, true);
})();
