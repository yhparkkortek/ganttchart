// 🧭 부품 3D 의 방향·자리 자동 맞춤 (2026-12-16 사용자 요청 "커넥터 방향과 자리도 자동으로 맞춰줘")
//   제조사마다 STEP 의 축·원점이 다르다. 모형을 여섯 방향으로 세워 **판에 닿는 쪽을 얇게 잘라** 핀·다리의 자리를 얻고,
//   이 보드의 패드와 맞대어 가장 잘 맞는 방향·자리를 고른다(AI 없음). 높이는 몸통 바닥(뚫는 핀) 또는 발바닥(표면 실장)을 판 면에.
//   앞뒤가 똑같이 맞는 것(핀 한 줄)은 도면 외형의 가운데로 가린다. 둘이 비슷하면 sure=false — 사람이 확인한다.
(function () {
    'use strict';
    var P = window.PCB_3D_FIT = window.PCB_3D_FIT || {
        body: 0.45,        // 전체 길이의 이만큼 넘는 단면 = 몸통
        longLeg: 2.4,      // 이보다 긴 다리는 양 끝도 본다(mm)
        maxDrop: 6,        // 핀이 몸통 아래로 이만큼까지(mm)
        tolAlong: 0.34, tolSide: 1.6,   // 패드와 다리의 어긋남 — 늘어선 방향은 간격의 비율, 옆은 mm
        loose: 0.45,       // 구멍에 들어갈 핀 다섯에 하나가 이보다 어긋나면(mm) 확신하지 않는다 — 줄 간격이 다른 파일일 수 있다
        minHit: 0.6, sure: 0.07, maxIsl: 420,
        w: { miss: 3, off: 0.5, ctr: 0.7, size: 0.5, h: 0.4, extra: 0.35, drop: 0.04, bad: 0.5, turn: 0.002 }
    };
    var UPS = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [0, 3]];
    // 한 높이에서 자른 단면 — 이어진 덩이마다 [가운데x, 가운데y, 폭, 깊이]
    var slice = function (V, I, zlo, zhi, z) {
        var par = [], bx = [], key = {}, find = function (a) { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
        var node = function (x, y) {
            var i = Math.round(x * 40), j = Math.round(y * 40), n = -1; for (var a = -1; a < 2 && n < 0; a++) for (var b = -1; b < 2; b++) { var k = key[(i + a) * 100003 + j + b]; if (k !== undefined) { n = k; break; } }
            if (n < 0) { n = par.length; par.push(n); bx.push([x, y, x, y]); key[i * 100003 + j] = n; }
            n = find(n); var q = bx[n]; if (x < q[0]) q[0] = x; if (y < q[1]) q[1] = y; if (x > q[2]) q[2] = x; if (y > q[3]) q[3] = y; return n;
        };
        for (var t = 0; t < zlo.length; t++) {
            if (zlo[t] > z || zhi[t] <= z) continue; var p = [];
            for (var e = 0; e < 3; e++) { var a = I[t * 3 + e] * 3, b = I[t * 3 + (e + 1) % 3] * 3, za = V[a + 2], zb = V[b + 2]; if ((za > z) === (zb > z)) continue; var s = (z - za) / (zb - za); p.push(node(V[a] + (V[b] - V[a]) * s, V[a + 1] + (V[b + 1] - V[a + 1]) * s)); }
            if (p.length === 2) { var m = find(p[0]), n = find(p[1]); if (m !== n) { par[n] = m; var u = bx[m], w = bx[n]; bx[m] = [Math.min(u[0], w[0]), Math.min(u[1], w[1]), Math.max(u[2], w[2]), Math.max(u[3], w[3])]; } }
        }
        var out = []; for (var i = 0; i < par.length; i++) if (par[i] === i) out.push([(bx[i][0] + bx[i][2]) / 2, (bx[i][1] + bx[i][3]) / 2, bx[i][2] - bx[i][0], bx[i][3] - bx[i][1]]);
        return out;
    };
    // 한 방향으로 세워 바닥 쪽 다리들을 모은다
    var feet = function (pos, I, M) {
        var n = pos.length / 3, V = new Float32Array(pos.length), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
        for (var i = 0; i < n; i++) for (var k = 0; k < 3; k++) { var v = M[k][0] * pos[i * 3] + M[k][1] * pos[i * 3 + 1] + M[k][2] * pos[i * 3 + 2]; V[i * 3 + k] = v; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
        var T = I.length / 3, lo = new Float32Array(T), hi = new Float32Array(T); for (var t = 0; t < T; t++) { var z0 = V[I[t * 3] * 3 + 2], z1 = V[I[t * 3 + 1] * 3 + 2], z2 = V[I[t * 3 + 2] * 3 + 2]; lo[t] = Math.min(z0, z1, z2); hi[t] = Math.max(z0, z1, z2); }
        var W = b[3] - b[0], H = b[4] - b[1], L = Math.max(W, H), zb = null, isl = [], z = b[2], steps = [0.03, 0.12, 0.25]; for (var q = 0.4; q <= P.maxDrop; q += 0.15) steps.push(q);
        for (i = 0; i < steps.length; i++) {
            if (steps[i] > (b[5] - b[2]) * 0.8 || (zb !== null && z + steps[i] > zb + 0.3)) break;
            var big = false; slice(V, I, lo, hi, z + steps[i]).forEach(function (s) {
                if (Math.max(s[2], s[3]) > L * P.body && Math.max(s[2], s[3]) > 1.5 && Math.min(s[2], s[3]) > 0.8) { big = true; return; }
                if (Math.max(s[2], s[3]) < 0.08) return;
                for (var j = 0; j < isl.length; j++) { var o = isl[j]; if (Math.abs(o.x - s[0]) < 0.12 && Math.abs(o.y - s[1]) < 0.12) { if (o.l2 == null || steps[i] - o.z > 0.5) o.l2 = s[2] * s[3]; o.z1 = steps[i]; return; } }
                // 이미 찾은 다리에 붙은 더 작은 조각 — 모형의 면이 벌어져 생긴 부스러기(실측 D-SUB). 핀으로 짚으면 핀 끝 높이가 틀려 받침판을 놓친다
                if (isl.some(function (o) { return steps[i] - o.z > 0.3 && s[2] * s[3] < o.a * 0.6 && Math.abs(o.x - s[0]) < (o.w + s[2]) / 2 + 0.08 && Math.abs(o.y - s[1]) < (o.h + s[3]) / 2 + 0.08; })) return;
                isl.push({ x: s[0], y: s[1], w: s[2], h: s[3], a: s[2] * s[3], z: steps[i], z1: steps[i], l2: null });
            });
            if (big && zb === null) { // 몸통 바닥 — 앞 단면과의 사이를 좁힌다
                var a = i ? z + steps[i - 1] : z, c = z + steps[i]; for (k = 0; k < 6; k++) { var m = (a + c) / 2, hit = slice(V, I, lo, hi, m).some(function (s) { return Math.max(s[2], s[3]) > L * P.body && Math.min(s[2], s[3]) > 0.8; }); if (hit) c = m; else a = m; }
                zb = c;
            }
            if (isl.length > P.maxIsl) break;
        }
        return { b: b, isl: isl, zb: zb === null ? null : zb - b[2] };
    };
    /** 모형 {meshes:[{pos,idx}]} 를 패드 [[u,v,구멍?]…](부품 좌표 mm, 구멍 true=뚫는 핀 · false=표면 실장 · 없으면 모름)에 맞춘다.
     *  opt: { posts:[[u,v]…] 패드 없는 고정 구멍, ctr:[u,v] 외형 가운데, size:[U,V] 외형 크기, h 높이 } — 아는 것만. → { q, off:[u,v,z], sure, alts, hit, err } | null */
    window._pcbPinFit = function (model, pads, opt) {
        opt = opt || {}; if (pads.length < 2) return null; pads = pads.concat((opt.posts || []).map(function (p) { return [p[0], p[1], true, 1]; })); var n = pads.length;
        var np = 0, ni = 0; model.meshes.forEach(function (m) { np += m.pos.length; ni += m.idx.length; }); if (!ni) return null;
        var pos = new Float32Array(np), I = new Uint32Array(ni), at = 0, ai = 0; model.meshes.forEach(function (m) { pos.set(m.pos, at); for (var i = 0; i < m.idx.length; i++) I[ai + i] = m.idx[i] + at / 3; at += m.pos.length; ai += m.idx.length; });
        // 패드마다 가장 가까운 이웃 — 늘어선 방향과 간격
        var nb = pads.map(function (p, i) { var d = 1e9, v = [1, 0]; pads.forEach(function (q, j) { if (i === j) return; var e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e > 0.05 && e < d - 0.01) { d = e; v = [(q[0] - p[0]) / e, (q[1] - p[1]) / e]; } }); return { d: d, v: v }; });
        var anc = {}; [0, 1].forEach(function (k) { [1, -1].forEach(function (s) { var b = 0; pads.forEach(function (p, i) { if (p[k] * s > pads[b][k] * s + 1e-6) b = i; }); anc[b] = 1; }); }); anc = Object.keys(anc).map(Number).slice(0, 3);
        var test = function (C, t) {
            var sum = 0, hit = [], on = [], du = [], dv = [];
            for (var i = 0; i < n; i++) {
                var b = null; for (var j = 0; j < C.length; j++) { var x = C[j][0] + t[0] - pads[i][0], y = C[j][1] + t[1] - pads[i][1], al = Math.abs(x * nb[i].v[0] + y * nb[i].v[1]), sd = Math.abs(x * nb[i].v[1] - y * nb[i].v[0]); if (al > Math.min(nb[i].d * P.tolAlong, 0.55) || sd > P.tolSide) continue; var e = al + sd * 0.5; if (!b || e < b.e) b = { e: e, j: C[j][2], x: x, y: y }; }
                if (b) { hit.push(b.j); on.push(i); sum += b.e; du.push(b.x); dv.push(b.y); }
            }
            return { n: hit.length, e: hit.length ? sum / hit.length : 9, hit: hit, on: on, du: du, dv: dv };
        };
        var med = function (a) { a = a.slice().sort(function (x, y) { return x - y; }); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : 0; };
        var found = [], W = P.w, zig = false, feetOf = {};
        var scan = function () { UPS.forEach(function (up) {
            var F = feetOf[up] = feetOf[up] || feet(pos, I, window._pcbM3dRot([up[0], up[1], 0])); if (F.isl.length < Math.max(2, Math.ceil(n * P.minHit))) return;
            for (var z = 0; z < 4; z++) {
                var c = [1, 0, -1, 0][z], s = [0, 1, 0, -1][z], C = [], rot = function (x, y, i) { C.push([x * c - y * s, x * s + y * c, i]); }, q = [up[0], up[1], z], fit = window._pcbM3dFit([F.b[0], F.b[1], F.b[2], F.b[3], F.b[4], F.b[5]], [0, 0, z]), seen = {}, best = null;
                F.isl.forEach(function (o, i) {   // 몸통 밑을 가로지르는 긴 다리(지그재그)는 가운데가 아니라 끝이 패드에 닿는다 — 양 끝도 후보로
                    rot(o.x, o.y, i); var a = Math.max(o.w, o.h), b = Math.min(o.w, o.h), d = a / 2 - 0.5; if (!zig || a < P.longLeg || a < b * 3) return;
                    if (o.w > o.h) { rot(o.x - d, o.y, i); rot(o.x + d, o.y, i); } else { rot(o.x, o.y - d, i); rot(o.x, o.y + d, i); }
                });
                anc.forEach(function (a) {
                    for (var j = 0; j < C.length; j++) {
                        var t = [pads[a][0] - C[j][0], pads[a][1] - C[j][1]], k = Math.round(t[0] * 5) + ',' + Math.round(t[1] * 5); if (seen[k]) continue; seen[k] = 1;
                        var r = test(C, t); if (r.n < n * P.minHit * 0.6) continue;
                        t = [t[0] - med(r.du), t[1] - med(r.dv)]; r = test(C, t); t = [t[0] - med(r.du), t[1] - med(r.dv)]; r = test(C, t);
                        if (r.n < (n <= 3 ? n : n * P.minHit)) continue;
                        var mid = [t[0] - fit.t[0], t[1] - fit.t[1]], L = Math.max(fit.size[0], fit.size[1]), e = W.miss * (1 - r.n / n) + W.off * r.e + W.turn * (up[0] + up[1] + z);   // mid = 모형 가운데가 가는 자리
                        if (opt.ctr) e += W.ctr * Math.min(1.5, Math.hypot(mid[0] - opt.ctr[0], mid[1] - opt.ctr[1]) / Math.max(2, L / 2));
                        if (opt.size) e += W.size * Math.min(1.5, Math.abs(fit.size[0] - opt.size[0]) / Math.max(1, opt.size[0]) + Math.abs(fit.size[1] - opt.size[1]) / Math.max(1, opt.size[1]));
                        if (opt.h) e += W.h * Math.min(1.5, Math.abs(F.b[5] - F.b[2] - (F.zb || 0) - opt.h) / opt.h);
                        // 맞은 다리와 같은 크기인데 패드가 없는 것 — 꽂는 쪽 핀이나 다른 핀 수
                        var use = {}; r.hit.forEach(function (x) { use[x] = 1; }); var hs = Object.keys(use).map(function (x) { return F.isl[x]; }), ma = med(hs.map(function (o) { return o.a; })), ex = F.isl.filter(function (o, x) { return !use[x] && o.z < 0.2 && Math.abs(o.a - ma) < ma * 0.25; }).length; e += W.extra * Math.min(1, ex / n);
                        var pz = function (th) { var a = []; r.on.forEach(function (i, x) { if (!pads[i][3] && (th == null || pads[i][2] === th)) a.push(F.isl[r.hit[x]].z); }); return a; };
                        var zs = pz(false), zt = pz(true), zf = med(zs.length ? zs : pz(null)) - 0.03, zu = F.zb === null ? 99 : F.zb;
                        // 판에 앉는 면 — 몸통 바닥이나, 구멍이 없는 자리에 닿는 받침 가운데 가장 낮은 것
                        if (zt.length) F.isl.forEach(function (o, x) { if (use[x] || o.z > zu) return; var cx = o.x * c - o.y * s + t[0], cy = o.x * s + o.y * c + t[1]; if (!pads.some(function (p) { return Math.hypot(p[0] - cx, p[1] - cy) < (p[3] ? 3.2 : 1.1); })) zu = o.z - 0.03; });
                        if (zt.length && !zs.length && zu - zf < 0.8 && F.zb !== null && F.zb - zf > 1 && F.zb - zf < 5.5) zu = F.zb;   // 맞지 않은 것이 핀 끝 높이까지 내려온 것은 받침이 아니다
                        var bad = false, drop = zu === 99 ? 0 : zu - zf, flat = zs.length ? true : zt.length ? false : hs.filter(function (o) { return o.l2 !== null && o.a > o.l2 * 1.5 || o.z1 - o.z < 0.12; }).length > hs.length / 2;   // 발바닥이 위보다 넓거나 얇게 끝나면 표면 실장
                        if (zu === 99) bad = true;
                        if (flat) { if (zf > zu + 0.25) bad = true; } else { e += W.drop * Math.abs(drop - 2.5); if (drop < 0.8) bad = true; }
                        if (bad) e += W.bad;
                        var th = 0, lo = 0; r.on.forEach(function (i, x) { if (!pads[i][2] || pads[i][3]) return; th++; if (Math.hypot(r.du[x], r.dv[x]) > P.loose) lo++; });
                        if (!best || e < best.e - 1e-6) best = { e: e, loose: lo > th * 0.2, q: q, mid: mid, z: drop > 0.4 && !flat ? -zu : -zf, hit: r.n / n, err: r.e, bad: bad };
                    }
                });
                if (best) found.push(best);
            }
        }); };
        scan();
        // 🐍 못 맞췄으면 지그재그로 다시 — 이웃 패드가 비스듬히 있어 늘어선 방향을 이웃이 아니라 패드 전체의 긴 쪽으로 보고, 긴 다리는 끝도 본다
        if (found.every(function (g) { return g.bad || g.hit < 0.8; })) {
            var keep = found, ax = [0, 1].map(function (k) { var v = pads.map(function (p) { return p[k]; }).sort(function (a, b) { return a - b; }), g = 99; for (var i = 1; i < v.length; i++) if (v[i] - v[i - 1] > 0.2) g = Math.min(g, v[i] - v[i - 1]); return { len: v[v.length - 1] - v[0], gap: g }; }), k0 = ax[0].len >= ax[1].len ? 0 : 1;
            zig = true; nb = pads.map(function () { return { d: ax[k0].gap, v: k0 ? [0, 1] : [1, 0] }; }); found = []; scan(); found = found.concat(keep);
        }
        if (!found.length) return null; found.sort(function (a, b) { return a.e - b.e; });
        var f = found[0], r3 = function (v) { return Math.round(v * 1000) / 1000 || 0; }, pose = function (g) { return { q: g.q, off: [r3(g.mid[0]), r3(g.mid[1]), r3(g.z)] }; };
        // alts = 핀이 맞는 다른 방향들(첫째가 고른 것) — 화면의 [다른 방향] 이 차례로 보여 준다
        return { q: f.q, off: pose(f).off, alts: found.filter(function (g) { return g === f || (String(g.q) !== String(f.q) && !g.bad && g.hit >= f.hit - 0.1 && g.e < f.e + 0.8); }).slice(0, 4).map(pose), sure: f.hit >= 0.8 && !f.bad && !f.loose && !found.some(function (g) { return g !== f && String(g.q) !== String(f.q) && g.e - f.e < P.sure * (zig ? 3 : 1); }), hit: f.hit, err: f.err, cost: f.e, next: found[1] ? found[1].e : null };
    };
    /** 3D 화면 m 의 자재 한 줄(row, js/122)에 모형을 맞춘다 → _pcbPinFit 결과 | null(패드 자리를 모르거나 안 맞음) */
    window._pcbM3dAuto = function (m, row, model) {
        var info = m.pcb && m.pcb.parts, L = m.list(), best = null; if (!info) return null;
        row.refs.slice(0, 4).some(function (ref) {
            var p = L.filter(function (x) { return x.ref === ref && !x.mark; })[0], q = info[ref]; if (!p || !q) return false;
            var xy = Object.keys(q.pins || {}).map(function (k) { return q.pins[k]; }).filter(function (z) { return z && z.x != null; }).map(function (z) { return [z.x, z.y]; }); if (q.padList && q.padList.length > xy.length) xy = q.padList.map(function (d) { return [d[0], d[1]]; });
            if (xy.length < 2) return false;
            var R = window._pcbM3dPlace({ x: p.ax, y: p.ay, dir: p.adir, side: p.side }, 0).R, uv = function (x, y) { x -= p.ax; y -= p.ay; return [R[0][0] * x + R[1][0] * y, R[0][1] * x + R[1][1] * y]; };
            var H = m.board.holes || [], at = function (x, y) { return H.filter(function (h) { return Math.hypot(h.x - x, h.y - y) < 0.2; })[0]; };
            var posts = H.filter(function (h) { return h.np && h.ref === ref; }).map(function (h) { return uv(h.x, h.y); }), pads = xy.filter(function (a) { var h = at(a[0], a[1]); return !(h && h.np); }).map(function (a) { return uv(a[0], a[1]).concat(H.length ? [!!at(a[0], a[1])] : []); });
            if (pads.length < 2) return false; var know = p.conn || !p.padsOnly, sz = p.dirLong === 'v' ? [p.sizeW, p.sizeL] : [p.sizeL, p.sizeW];
            var r = window._pcbPinFit(model, pads, { posts: posts, ctr: know ? p.off0 : null, size: know && !p.m3d ? sz : null, h: p.src !== 'est' && !p.m3d ? p.h : 0 });
            if (r && (!best || r.cost < best.cost - 0.05)) best = r; return !!(r && r.sure);
        });
        return best;
    };
})();
