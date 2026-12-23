// 🔌→🧊 회로뷰어에서 만든 보드 3D 를 기구뷰어에 자동으로 (2026-12-23 사용자 요청 "주요부품의 3D 를 만들고 나면 기구 뷰어에 자동으로 업데이트")
//   ① 회로뷰어에서 3D 가 다 서면(부품 3D 등록·치수 변경 뒤에도) 판+부품 모양을 NAS `PARTS/BOARD 3D/<자재코드>.step.mesh.gz` 로 올린다.
//      모양이 그대로면 안 올린다(`<자재코드>.json` 에 서명·출처). 형식은 기구뷰어 저장본(js/95 _bp3dCodec)과 같다.
//   ② 기구뷰어를 열면 이 모델에 쓰는 보드의 3D 가 자료로 저절로 들어오고, 새로 올라온 것이 있으면 바꿔 끼운다.
//   ③ 기구 조립 3D 안의 그 보드 자리를 회로 3D 로 바꿔 보여 준다 — 판 크기·외곽·구멍·부품 높이를 맞대 자리·방향을 정한다(AI 없음).
//      크기가 다르면 바꾸지 않고 알린다. 원래 STEP 파일은 안 건드린다(화면에서만).
//   끄기 localStorage gantt_bd3d_off=1
(function () {
    'use strict';
    var P = window.PCB_TO_MECH = window.PCB_TO_MECH || {
        folder: 'PARTS/BOARD 3D', waitMs: 4000, checkMs: 60000,
        dimTol: 1,          // 판 가로·세로가 이만큼(mm)까지 달라도 같은 판
        iouMin: 0.9,        // 판 외곽이 이만큼 겹쳐야 같은 판
        thick: [0.4, 4],    // 판 두께로 보는 범위(mm)
        overhang: 30,       // 커넥터가 판 밖으로 나온 길이까지는 같은 보드
        grid: 260, sure: 0.05, maxTris: 1200000
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var toast = function (m, k, ms) { if (window.showToast) window.showToast(m, k, ms); };
    var I = function () { return window._bomPlacementInternals || {}; };
    var offNow = function () { try { return localStorage.getItem('gantt_bd3d_off') === '1'; } catch (e) { return false; } };
    var log = function (msg) { if (window._issueLog) { try { window._issueLog({ kind: 'pcb-to-mech', msg: String(msg) }); } catch (e) { /* 무시 */ } } };
    var safe = function (s) { return String(s || '').replace(/[\\/:*?"<>|]/g, '_').trim(); };
    var keyOf = function (code, model) { return safe(code || model); };
    var url = function (name) { return I().fileUrl({ folder: P.folder, name: name }) + '&_cb=' + Date.now(); };
    var MEM = {};    // 열쇠 → { meta, model } 이 탭에서 만든 것·받은 것

    // ───────── ① 만들기 — 3D 화면(js/115 mount) → 색마다 한 덩어리 ─────────
    var modelOf = async function (m, title) {
        var lib = await window._bp3dInternals.loadThree(), T = lib.THREE, B = m.board, by = {}, cx = (B.bbox[0] + B.bbox[2]) / 2, cy = (B.bbox[1] + B.bbox[3]) / 2, tris = 0;
        var add = function (geo, M, colorOf) {
            var g = geo, pa = g.getAttribute('position'), na = g.getAttribute('normal'), ix = g.getIndex(), n = ix ? ix.count : pa.count, N3 = new T.Matrix3().getNormalMatrix(M), v = new T.Vector3(), flip = M.determinant() < 0;
            (g.groups && g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }]).forEach(function (gr) {
                var c = colorOf(gr.materialIndex || 0), o = by[c] || (by[c] = { p: [], n: [], i: [], w: new Map() });
                var end = Math.min(n, gr.start + gr.count), put = function (k) {
                    k = ix ? ix.getX(k) : k; v.fromBufferAttribute(pa, k).applyMatrix4(M); var x = v.x - cx, y = v.y - cy, z = v.z, nx = 0, ny = 0, nz = 1;
                    if (na) { v.fromBufferAttribute(na, k).applyMatrix3(N3).normalize(); nx = v.x; ny = v.y; nz = v.z; }
                    var kk = Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500) + ',' + Math.round(nx * 20) + ',' + Math.round(ny * 20) + ',' + Math.round(nz * 20), at = o.w.get(kk);
                    if (at == null) { at = o.p.length / 3; o.w.set(kk, at); o.p.push(x, y, z); o.n.push(nx, ny, nz); }
                    o.i.push(at);
                };
                for (var k = gr.start; k + 2 < end; k += 3) { put(k); if (flip) { put(k + 2); put(k + 1); } else { put(k + 1); put(k + 2); } tris++; }
            });
        };
        // 판 — 나사·가이드 구멍을 뚫어서(기구 3D 와 맞댈 단서)
        var shp = new T.Shape(B.outline.map(function (q) { return new T.Vector2(q[0], q[1]); }));
        (m.bigHoles ? m.bigHoles() : []).forEach(function (h) { if ((B.inner || []).some(function (c) { return c.some(function (q) { return Math.hypot(q[0] - h.x, q[1] - h.y) < h.d / 2 + 0.05; }); })) return; var hp = new T.Path(); hp.absarc(h.x, h.y, h.d / 2, 0, Math.PI * 2, true); shp.holes.push(hp); });
        (B.inner || []).forEach(function (c) { shp.holes.push(new T.Path(c.map(function (z) { return new T.Vector2(z[0], z[1]); }))); });   // 판 안쪽을 크게 따낸 자리
        var bg = new T.ExtrudeGeometry(shp, { depth: B.th, bevelEnabled: false, curveSegments: 12 }); bg.translate(0, 0, -B.th / 2);
        var green = (window.PCB_3D || {}).board || '#1d5a23', edge = (window.PCB_3D || {}).edge || '#c8b78a';
        add(bg, new T.Matrix4(), function (i) { return i ? edge : green; }); bg.dispose();
        var bom = 0, real = 0, n = 0;
        m.meshes.forEach(function (o) {
            var u = o.userData; if (u.mark || u.ghost) return; o.updateMatrix(); n++; if (u.bom) bom++; if (u.std || (u.box && u.box.m3d)) real++;
            var ms = [].concat(u.mat); add(o.geometry, o.matrix, function (i) { var q = ms[i] || ms[0]; return q && q.color ? '#' + q.color.getHexString() : '#9aa0a6'; });
        });
        var ks = Object.keys(by).filter(function (c) { return by[c].i.length; }), h = 2166136261, mix = function (x) { h = Math.imul(h ^ (x | 0), 16777619); };
        var meshes = ks.map(function (c) { var q = by[c]; q.p.forEach(function (x) { mix(Math.round(x * 50)); }); mix(parseInt(c.slice(1), 16)); mix(q.i.length); var k = new T.Color(c).convertLinearToSRGB(); return { name: '', color: [k.r, k.g, k.b].map(function (x) { return Math.round(x * 1000) / 1000; }), pos: new Float32Array(q.p), nrm: new Float32Array(q.n), idx: new Uint32Array(q.i) }; });
        return { model: { ms: 0, root: { name: title, meshes: meshes.map(function (x, i) { return i; }), children: [] }, meshes: meshes, x: { board: 1 } }, sig: (h >>> 0).toString(36) + '-' + tris, tris: tris, n: n, bom: bom, real: real, dims: [B.bbox[2] - B.bbox[0], B.bbox[3] - B.bbox[1], B.th].map(function (x) { return Math.round(x * 100) / 100; }) };
    };
    var metaGet = async function (key) { try { var r = await fetch(url(key + '.json'), { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    // 어느 자료의 3D 를 올리나 — 이미 올린 것과 같은 자료이거나 그보다 나중에 올린 자료일 때만(옛 ARTWORK 를 다시 열어 봤다고 되돌아가지 않게)
    var newer = function (part, sheetKey, was) {
        if (!was || !was.src || was.src === sheetKey) return true;
        var ks = (part.pl.sheets || []).map(function (s) { return s.file ? I().fkey(s.file) : ''; }), a = ks.indexOf(was.src), b = ks.indexOf(sheetKey);
        return a < 0 || b > a;
    };
    var publish = async function (m, part, sheetKey) {
        var key = keyOf(part.code, part.model), title = String(part.model || part.code).replace(/^\d{6}[_ ]*/, '') || _t('보드', 'Board');
        var o = await modelOf(m, title.replace(/\d{6}/g, '').trim() || 'BOARD');
        if (!o.tris || o.tris > P.maxTris) { log(key + ' tris ' + o.tris); return { ok: false, why: 'size', tris: o.tris }; }
        var was = await metaGet(key);
        if (was && was.sig === o.sig) { MEM[key] = { meta: was, model: o.model }; return { ok: true, same: true }; }
        if (was && (!newer(part, sheetKey, was) || (was.bom && !o.bom))) return { ok: false, why: 'older' };
        var meta = { sig: o.sig, at: new Date().toISOString(), src: sheetKey, title: title, model: part.model, code: part.code || '', type: part.type || '', dims: o.dims, n: o.n, bom: o.bom, real: o.real, tris: o.tris, by: window._appUserKey || '' };
        var blob = await window._bp3dCodec.encode(o.model, 0), up = window._dgUploadBlob, r = await up(P.folder, key + '.step.mesh.gz', blob, { forceOverwrite: true });
        if (r && r.ok) r = await up(P.folder, key + '.json', new Blob([JSON.stringify(meta)], { type: 'application/json' }), { forceOverwrite: true });
        if (!r || !r.ok) throw new Error((r && r.error) || 'upload');
        MEM[key] = { meta: meta, model: o.model }; _list = null; _tickAt = {};
        toast('🧊 ' + _t(title + ' 3D 를 기구뷰어에 ' + (was ? '새로 반영했습니다' : '올렸습니다') + ' (부품 ' + o.n + '개)', title + ' 3D sent to the mechanical viewer'), 'success', 4000);
        return { ok: true, size: blob.size, tris: o.tris, meta: meta };
    };
    var _tm = 0, _busy = null;
    window._bdPublishSoon = function (m, part, sheetKey) {   // 3D 를 세우거나 바꿀 때마다 js/94 가 부른다 — 잠잠해지면 한 번
        if (offNow() || !m || !m.bdReady || !part || part.mech || !window._bp3dCodec || !window._dgUploadBlob) return;
        clearTimeout(_tm);
        _tm = setTimeout(async function () {
            var st = window._bp3dState && window._bp3dState();
            if (!st || st.mount !== m) return;                       // 그 사이 다른 것을 열었다
            if (_busy || window._pcbM3dStep) { window._bdPublishSoon(m, part, sheetKey); return; }   // 올리는 중이거나 부품 3D 를 맞추는 중
            _busy = publish(m, part, sheetKey);
            try { window._bdLast = await _busy; } catch (e) { window._bdLast = { ok: false, err: String((e && e.message) || e) }; log(window._bdLast.err); toast('⚠️ ' + _t('보드 3D 를 기구뷰어로 못 올렸습니다: ', 'Could not send the board 3D: ') + window._bdLast.err, 'warning', 5000); }
            _busy = null;
        }, P.waitMs);
    };

    // ───────── ② 기구뷰어 자료로 — 이 모델에 쓰는 보드 ─────────
    var _list = null, _tickAt = {}, _run = false;
    var listNow = async function () { if (_list && Date.now() - _list.t < P.checkMs) return _list.m; var j = await window._dsList(P.folder), m = {}; (j.files || []).forEach(function (f) { m[f.name] = 1; }); _list = { t: Date.now(), m: m }; return m; };
    var boardsNow = async function (unit) {   // → [{ key, code, meta }]
        var has = await listNow(), ls = await window.pcbViewerBoards(false), out = [];
        ls = ls.filter(function (x) { return !(x.units || []).length || !unit || x.units.indexOf(unit) >= 0; });
        await Promise.all(ls.map(async function (x) {
            var key = keyOf(x.open.code, x.open.model); if (!has[key + '.json'] || !has[key + '.step.mesh.gz']) return;
            var meta = await metaGet(key); if (meta) out.push({ key: key, code: x.open.code || '', meta: meta, open: x.open });
        }));
        return out;
    };
    var B_NOW = { k: '', ls: [] };
    window._bdMechTick = async function () {   // js/94 가 기구뷰어를 그릴 때마다 — 1분에 한 번만 NAS 를 본다
        var ii = I(); if (offNow() || _run || !window.pcbViewerBoards || !window._dsList || !ii.data || !window.bomPlacementMode || window.bomPlacementMode() !== 'mech' || (ii.readOnly && ii.readOnly()) || (window._bpPartState && window._bpPartState())) return;
        var unit = window.mcActiveUnit || '', k = (window._bpProjKey ? window._bpProjKey() : '') + '|' + unit; if (_tickAt[k] && Date.now() - _tickAt[k] < P.checkMs) return;
        _tickAt[k] = Date.now(); _run = true;
        try {
            var ls = await boardsNow(unit); if (k !== (window._bpProjKey ? window._bpProjKey() : '') + '|' + (window.mcActiveUnit || '')) return;
            B_NOW = { k: k, ls: ls }; if (!ls.length) return;
            var d = ii.dataW(), chg = 0, news = [];
            d.bdSeen = d.bdSeen || {};
            ls.forEach(function (b) {
                var f = { folder: P.folder, name: b.key + '.step', orig: b.meta.title + ' 3D', type: '', size: 0, at: b.meta.at }, s = d.sheets.filter(function (x) { return x.board === b.key; })[0];
                if (!s) { if (d.bdSeen[b.key]) return; d.sheets.push({ id: ii.newId(), title: '🔌 ' + b.meta.title, cat: 'model3d', kind: 'step', file: f, page: 1, marks: [], board: b.key }); d.bdSeen[b.key] = 1; chg++; news.push(b.meta.title); return; }   // 한 번 넣은 뒤 사람이 지우면 다시 안 넣는다
                if (s.file.at === b.meta.at) return;
                s.file = f; chg++; news.push(b.meta.title); delete window._bp3dInternals.models[ii.fkey(f)]; window._bp3dDrop(s.id);
            });
            ls.forEach(function (b) { if (MEM[b.key] && MEM[b.key].meta.at !== b.meta.at) delete MEM[b.key]; });
            if (chg) { ii.dirty(); ii.renderAll(); toast('🧊 ' + _t('회로뷰어의 보드 3D 를 기구뷰어에 반영했습니다 — ', 'Board 3D updated from the circuit viewer — ') + news.join(', '), 'success', 4000); }
            var vs = window._bp3dInternals.views; Object.keys(vs).forEach(function (id) { if (vs[id].ready && vs[id].host.isConnected) window._bdSwap(vs[id].sheet, vs[id]); });
        } catch (e) { log((e && e.message) || e); } finally { _run = false; }
    };
    var modelGet = async function (b) {
        var m = MEM[b.key]; if (m && m.meta.at === b.meta.at) return m.model;
        var r = await fetch(I().fileUrl({ folder: P.folder, name: b.key + '.step.mesh.gz' }) + '&_cb=' + encodeURIComponent(b.meta.at)); if (!r.ok) throw new Error('HTTP ' + r.status);
        var model = await window._bp3dCodec.decode(await r.blob(), 0); if (!model) throw new Error('decode'); MEM[b.key] = { meta: b.meta, model: model }; return model;
    };

    // ───────── ③ 조립도 안의 그 보드 찾기 — 판 면·외곽·부품 높이 ─────────
    // ps = [{pos, idx}] , ax = 판에 수직인 축(0·1·2) → 두 큰 면(판)·외곽 격자·위아래 높이
    var plateOf = function (ps, ax) {
        var H = {}, st = 0.05, u = (ax + 1) % 3, v = (ax + 2) % 3;   // (u, v, ax) 는 오른손
        ps.forEach(function (p) {
            var A = p.pos, X = p.idx; for (var i = 0; i < X.length; i += 3) {
                var a = X[i] * 3, b = X[i + 1] * 3, c = X[i + 2] * 3, z = A[a + ax]; if (Math.abs(A[b + ax] - z) > 0.01 || Math.abs(A[c + ax] - z) > 0.01) continue;
                var ar = Math.abs((A[b + u] - A[a + u]) * (A[c + v] - A[a + v]) - (A[b + v] - A[a + v]) * (A[c + u] - A[a + u])) / 2, k = Math.round(z / st); H[k] = (H[k] || 0) + ar;
            }
        });
        var ks = Object.keys(H).map(Number).sort(function (a, b) { return H[b] - H[a]; }).slice(0, 14), best = null;
        ks.forEach(function (a) { ks.forEach(function (b) { var t = (b - a) * st; if (t < P.thick[0] || t > P.thick[1]) return; var s = Math.min(H[a], H[b]); if (!best || s > best.s) best = { s: s, z0: a * st, z1: b * st }; }); });
        return best && Object.assign(best, { u: u, v: v, ax: ax });
    };
    var raster = function (tri, ps, box, g, fn) {   // 삼각형을 격자 칸에 — fn(칸, 높이 최대, 최소)
        ps.forEach(function (p) {
            var A = p.pos, X = p.idx; for (var i = 0; i < X.length; i += 3) {
                var q = tri(A, X[i] * 3, X[i + 1] * 3, X[i + 2] * 3); if (!q) continue;
                var x0 = Math.max(0, Math.floor((Math.min(q[0], q[2], q[4]) - box[0]) / g.s)), x1 = Math.min(g.w - 1, Math.ceil((Math.max(q[0], q[2], q[4]) - box[0]) / g.s)), y0 = Math.max(0, Math.floor((Math.min(q[1], q[3], q[5]) - box[1]) / g.s)), y1 = Math.min(g.h - 1, Math.ceil((Math.max(q[1], q[3], q[5]) - box[1]) / g.s));
                var D = (q[3] - q[5]) * (q[0] - q[4]) + (q[4] - q[2]) * (q[1] - q[5]); if (Math.abs(D) < 1e-9) continue;
                for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
                    var px = box[0] + (x + 0.5) * g.s, py = box[1] + (y + 0.5) * g.s, a = ((q[3] - q[5]) * (px - q[4]) + (q[4] - q[2]) * (py - q[5])) / D, b = ((q[5] - q[1]) * (px - q[4]) + (q[0] - q[4]) * (py - q[5])) / D;
                    if (a >= -1e-6 && b >= -1e-6 && a + b <= 1 + 1e-6) fn(y * g.w + x, q[6], q[7]);
                }
            }
        });
    };
    var feat = function (ps, pl, hs) {   // ps = 판이 든 형상, hs = 높이까지 볼 형상(없으면 ps)
        var u = pl.u, v = pl.v, ax = pl.ax, fb = [[1e9, 1e9, -1e9, -1e9], [1e9, 1e9, -1e9, -1e9]], on = function (z) { return Math.abs(z - pl.z0) < 0.06 || Math.abs(z - pl.z1) < 0.06; };
        var T = function (flat) { return function (A, a, b, c) {
            var za = A[a + ax], zb = A[b + ax], zc = A[c + ax]; if (flat && !(on(za) && Math.abs(zb - za) < 0.01 && Math.abs(zc - za) < 0.01)) return null;
            return [A[a + u], A[a + v], A[b + u], A[b + v], A[c + u], A[c + v], Math.max(za, zb, zc), Math.min(za, zb, zc)];
        }; }, tf = T(true);
        // 판 테두리 = 윗면 범위와 아랫면 범위가 겹치는 곳 — 판 밖으로 나온 커넥터의 바닥이 판 면과 같은 높이여도 넓어지지 않게
        ps.forEach(function (p) { for (var i = 0; i < p.idx.length; i += 3) { var q = tf(p.pos, p.idx[i] * 3, p.idx[i + 1] * 3, p.idx[i + 2] * 3); if (!q) continue; var B = fb[Math.abs(q[6] - pl.z0) < 0.06 ? 0 : 1]; B[0] = Math.min(B[0], q[0], q[2], q[4]); B[1] = Math.min(B[1], q[1], q[3], q[5]); B[2] = Math.max(B[2], q[0], q[2], q[4]); B[3] = Math.max(B[3], q[1], q[3], q[5]); } });
        var bx = [Math.max(fb[0][0], fb[1][0]), Math.max(fb[0][1], fb[1][1]), Math.min(fb[0][2], fb[1][2]), Math.min(fb[0][3], fb[1][3])];
        var L = [bx[2] - bx[0], bx[3] - bx[1]], s = Math.max(L[0], L[1]) / P.grid, g = { s: s, w: Math.max(1, Math.round(L[0] / s)), h: Math.max(1, Math.round(L[1] / s)) }, n = g.w * g.h, M = new Uint8Array(n), hi = new Float32Array(n), lo = new Float32Array(n);
        raster(tf, ps, bx, g, function (k) { M[k] = 1; });
        // 테두리에서 닿지 않는 빈칸 = 안쪽 구멍 → 외곽 비교용으로 메운다(회로 자료엔 큰 구멍이 빠져 있을 수 있다)
        var E = new Uint8Array(n), st = [], go = function (k) { if (!M[k] && !E[k]) { E[k] = 1; st.push(k); } }; for (var x = 0; x < g.w; x++) { go(x); go((g.h - 1) * g.w + x); } for (var y = 0; y < g.h; y++) { go(y * g.w); go(y * g.w + g.w - 1); }
        while (st.length) { var k0 = st.pop(), kx = k0 % g.w; if (kx) go(k0 - 1); if (kx < g.w - 1) go(k0 + 1); if (k0 >= g.w) go(k0 - g.w); if (k0 < n - g.w) go(k0 + g.w); }
        raster(T(false), hs || ps, bx, g, function (k, z1, z0) { if (z1 - pl.z1 > hi[k]) hi[k] = z1 - pl.z1; if (pl.z0 - z0 > lo[k]) lo[k] = pl.z0 - z0; });
        return { bx: bx, L: L, g: g, M: M, E: E, hi: hi, lo: lo, pl: pl };
    };
    // 8 방향(네 번 돌리기 × 뒤집기) — D = [[a,b],[c,d]] : 보드 (x,y) → 대상 (u,v)
    var ORI = [[1, 0, 0, 1], [0, -1, 1, 0], [-1, 0, 0, -1], [0, 1, -1, 0], [-1, 0, 0, 1], [0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0]];
    var compare = function (A, B) {   // A = 기구 쪽, B = 회로 보드(ax=2) → 맞는 방향들(좋은 순)
        var out = []; ORI.forEach(function (D, oi) {
            var sw = !!D[1], w = sw ? B.L[1] : B.L[0], h = sw ? B.L[0] : B.L[1]; if (Math.abs(A.L[0] - w) > P.dimTol || Math.abs(A.L[1] - h) > P.dimTol) return;
            var det = D[0] * D[3] - D[1] * D[2], and = 0, or = 0, va = 0, vo = 0, dh = 0, sh = 0;
            for (var y = 0; y < A.g.h; y++) for (var x = 0; x < A.g.w; x++) {
                var p = (x + 0.5) / A.g.w - 0.5, q = (y + 0.5) / A.g.h - 0.5;   // 대상 → 보드(전치 = 역)
                var bxn = D[0] * p + D[2] * q, byn = D[1] * p + D[3] * q, k = y * A.g.w + x, j = Math.min(B.g.h - 1, Math.floor((byn + 0.5) * B.g.h)) * B.g.w + Math.min(B.g.w - 1, Math.floor((bxn + 0.5) * B.g.w));
                var a = A.M[k], b = B.M[j]; if (!A.E[k] && !B.E[j]) and++; if (!A.E[k] || !B.E[j]) or++; if (!a && !b) va++; if (!a || !b) vo++;
                var c = function (z) { return Math.min(z, 20); }, a1 = c(A.hi[k]), a2 = c(A.lo[k]), b1 = c(det > 0 ? B.hi[j] : B.lo[j]), b2 = c(det > 0 ? B.lo[j] : B.hi[j]); dh += Math.abs(a1 - b1) + Math.abs(a2 - b2); sh += Math.max(a1, b1) + Math.max(a2, b2);
            }
            var iou = or ? and / or : 0; out.push({ o: oi, D: D, det: det, iou: iou, hole: vo ? va / vo : 1, hgt: sh ? 1 - dh / sh : 0, s: iou + 0.5 * (vo ? va / vo : 1) + 0.5 * (sh ? 1 - dh / sh : 0) });
        });
        return out.filter(function (r) { return r.iou >= P.iouMin; }).sort(function (a, b) { return b.s - a.s; });
    };
    window._bdMatch = { plateOf: plateOf, feat: feat, compare: compare };   // 하네스용
    var bbOf = function (p) { var b = p.geometry.boundingBox; return { a: [b.min.x, b.min.y, b.min.z], b: [b.max.x, b.max.y, b.max.z] }; };
    var arrs = function (p) { var g = p.userData.bd0 || p.geometry; return { pos: g.getAttribute('position').array, idx: g.getIndex().array, p: p }; };
    var bdFeat = {};
    var boardFeat = function (b, model) { var c = bdFeat[b.key]; if (c && c.at === b.meta.at) return c; var ps = model.meshes, pl = plateOf(ps, 2), z = [1e9, -1e9]; if (!pl) return null; ps.forEach(function (m) { for (var i = 2; i < m.pos.length; i += 3) { z[0] = Math.min(z[0], m.pos[i]); z[1] = Math.max(z[1], m.pos[i]); } }); return bdFeat[b.key] = { at: b.meta.at, f: feat(ps, pl), z: z }; };
    // 이 보드가 든 자리들 → [{ g(묶음), host, ps(가릴 부품들), rs(방향 후보) }] · 코드는 붙었는데 크기가 다르면 why
    var findIn = function (v, sh, b, F) {
        var out = [], why = null, a = F.f.L.slice().sort(function (x, y) { return x - y; });
        Object.keys(v.groups).forEach(function (g) {
            var ps = v.groups[g].filter(function (p) { return (p.userData.bd0 || p.geometry).getAttribute('position').count > 2; }), as = b.code && ps.some(function (p) { return ((sh.parts || {})[p.userData.key] || {}).code === b.code; }); if (!ps.length) return;
            var tryOn = function (list) {
                var bb = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; list.forEach(function (p) { var q = bbOf0(p); for (var k = 0; k < 3; k++) { bb[0][k] = Math.min(bb[0][k], q.a[k]); bb[1][k] = Math.max(bb[1][k], q.b[k]); } });
                var hit = null; [0, 1, 2].forEach(function (ax) {
                    var u = (ax + 1) % 3, w = (ax + 2) % 3, d = [bb[1][u] - bb[0][u], bb[1][w] - bb[0][w]].sort(function (x, y) { return x - y; });
                    if (d[0] < a[0] - P.dimTol || d[1] < a[1] - P.dimTol || (!as && (d[0] > a[0] + P.overhang || d[1] > a[1] + P.overhang))) return;
                    var pl = plateOf(list.map(arrs), ax); if (!pl || pl.s < a[0] * a[1] * 0.3) return;
                    var A = feat(list.map(arrs), pl), rs = compare(A, F.f); if (as) why = why || { L: A.L, code: b.code };
                    if (rs.length && (!hit || rs[0].s > hit.rs[0].s)) hit = { A: A, rs: rs, list: list };
                });
                return hit;
            };
            var hit = tryOn(ps), use = ps;
            if (!hit) ps.some(function (p) { var h = tryOn([p]); if (!h) return false; hit = h; use = [p]; return true; });   // 큰 묶음 안에 판이 낱개로
            if (hit) {   // 그 판에 얹힌(닿은) 옛 부품들도 — 판보다 작고, 구멍 자리(나사·스탠드오프)가 아니고, 다른 BOM 코드가 안 붙은 것만
                var pl = hit.A.pl, bx = hit.A.bx, G = hit.A.g, up = Math.max(F.z[1], -F.z[0]) + 3;
                v.parts.forEach(function (q) {
                    if (use.indexOf(q) >= 0 || q.userData.bd0) return; var cd = (sh.parts || {})[q.userData.key]; if (cd && cd.code !== b.code) return;
                    var c = bbOf0(q), u0 = (c.a[pl.u] + c.b[pl.u]) / 2, v0 = (c.a[pl.v] + c.b[pl.v]) / 2, cu = Math.floor((u0 - bx[0]) / G.s), cv = Math.floor((v0 - bx[1]) / G.s); if (!(c.b[pl.u] - c.a[pl.u] < 1e6)) return;
                    if (c.a[pl.u] < bx[0] - P.overhang || c.b[pl.u] > bx[2] + P.overhang || c.a[pl.v] < bx[1] - P.overhang || c.b[pl.v] > bx[3] + P.overhang || (c.b[pl.u] - c.a[pl.u]) * (c.b[pl.v] - c.a[pl.v]) > hit.A.L[0] * hit.A.L[1] * 0.4) return;
                    if (c.a[pl.ax] > pl.z1 + 0.6 || c.b[pl.ax] < pl.z0 - 0.6 || c.a[pl.ax] < pl.z0 - up || c.b[pl.ax] > pl.z1 + up) return;
                    var thru = c.a[pl.ax] < pl.z0 - 0.6 && c.b[pl.ax] > pl.z1 + 0.6, small = Math.max(c.b[pl.u] - c.a[pl.u], c.b[pl.v] - c.a[pl.v]) < 12;
                    if (small && cu >= 0 && cv >= 0 && cu < G.w && cv < G.h && !hit.A.M[cv * G.w + cu] && (thru || c.b[pl.ax] - c.a[pl.ax] > 1)) return;
                    use = use.concat([q]);
                });
                if (use.length > (hit.list || []).length) { hit.A = feat(hit.list.map(arrs), pl, use.filter(function (p) { return (p.userData.bd0 || p.geometry).getAttribute('position').count > 2; }).map(arrs)); hit.rs = compare(hit.A, F.f); }   // 얹힌 부품 높이까지 넣어 방향을 다시 정한다
                use = [use.filter(function (p) { return (p.userData.bd0 || p.geometry).getAttribute('position').count > 2; })[0]].concat(use.slice(1));
            }
            if (hit) out.push({ g: g, ps: use, A: hit.A, rs: hit.rs });
        });
        return { hits: out, why: out.length ? null : why };
    };
    var bbOf0 = function (p) { var g = p.userData.bd0; if (!g) return bbOf(p); return { a: g.boundingBox.min.toArray(), b: g.boundingBox.max.toArray() }; };
    // 회로 보드를 그 자리에 놓은 형상 하나(색은 꼭짓점마다)
    var placed = function (T, model, F, hit, r) {
        var A = hit.A, pl = A.pl, D = r.D, n = 0, ni = 0, c = [(A.bx[0] + A.bx[2]) / 2, (A.bx[1] + A.bx[3]) / 2], bc = [(F.f.bx[0] + F.f.bx[2]) / 2, (F.f.bx[1] + F.f.bx[3]) / 2], zm = (pl.z0 + pl.z1) / 2, bz = (F.f.pl.z0 + F.f.pl.z1) / 2;
        model.meshes.forEach(function (m) { n += m.pos.length; ni += m.idx.length; });
        var pos = new Float32Array(n), nor = new Float32Array(n), col = new Float32Array(n), idx = new Uint32Array(ni), at = 0, ia = 0, q = new T.Color();
        // 보드 z = 판에 수직. 뒤집힌 방향(det<0)이면 z 도 뒤집혀 전체는 늘 회전(거울상 아님)
        model.meshes.forEach(function (m) {
            var b0 = at / 3; q.setRGB(m.color[0], m.color[1], m.color[2], T.SRGBColorSpace);
            for (var i = 0; i < m.pos.length; i += 3) {
                var x = m.pos[i] - bc[0], y = m.pos[i + 1] - bc[1], z = (m.pos[i + 2] - bz) * r.det;
                pos[at + pl.u] = c[0] + D[0] * x + D[1] * y; pos[at + pl.v] = c[1] + D[2] * x + D[3] * y; pos[at + pl.ax] = zm + z;
                nor[at + pl.u] = D[0] * m.nrm[i] + D[1] * m.nrm[i + 1]; nor[at + pl.v] = D[2] * m.nrm[i] + D[3] * m.nrm[i + 1]; nor[at + pl.ax] = m.nrm[i + 2] * r.det;
                col[at] = q.r; col[at + 1] = q.g; col[at + 2] = q.b; at += 3;
            }
            for (var k = 0; k < m.idx.length; k++) idx[ia++] = m.idx[k] + b0;
        });
        var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
    };
    var setGeo = function (v, p, g, own) {
        var u = p.userData; if (!u.bd0) u.bd0 = p.geometry; else if (p.geometry !== u.bd0) p.geometry.dispose();
        p.geometry = g || u.bd0; if (!g) delete u.bd0;
        if (u.edge) { p.remove(u.edge); u.edge.geometry.dispose(); u.edge = null; }
        Object.keys(u).forEach(function (k) { if (/^b3/.test(k)) delete u[k]; });
        if (own) u.own = 0xffffff; else delete u.own;
        p.material.vertexColors = !!own; p.material.needsUpdate = true;
    };
    var restore = function (v) { v.parts.forEach(function (p) { if (p.userData.bd0) setGeo(v, p, null, false); }); v.bd = []; };
    var sigOf = function (sh) { var pa = sh.parts || {}; return B_NOW.ls.map(function (b) { return b.key + b.meta.at + (b.code ? Object.keys(pa).filter(function (k) { return pa[k].code === b.code; }).join() : ''); }).join('|') + JSON.stringify(sh.bdDir || {}) + (sh.bdOff ? 'off' : '') + (v_split(sh)); };
    var v_split = function (sh) { return Object.keys(sh.split || {}).sort().join(); };
    window._bdSwap = async function (sh, v) {   // 기구 조립 3D 가 준비됐을 때·코드 지정이 바뀌었을 때
        if (offNow() || !v || !v.ready || !sh || sh.board || !B_NOW.ls.length || v.bdBusy) return;
        var sg = sigOf(sh); if (v.bdSig === sg) return; v.bdSig = sg; v.bdBusy = true;
        try {
            if ((v.bd || []).length) restore(v);
            var done = [], bad = [];
            if (!sh.bdOff) for (var i = 0; i < B_NOW.ls.length; i++) {
                var b = B_NOW.ls[i], model, F; try { model = await modelGet(b); F = boardFeat(b, model); } catch (e) { log(b.key + ' ' + ((e && e.message) || e)); continue; }
                if (!F || !v.renderer) continue;
                await new Promise(function (r) { setTimeout(r, 0); });
                var R = findIn(v, sh, b, F);
                R.hits.forEach(function (h) {
                    if (h.ps.some(function (p) { return p.userData.bd0; })) return;
                    var want = (sh.bdDir || {})[h.g], r = h.rs.filter(function (x) { return x.o === want; })[0] || h.rs[0], T = v.THREE, c = h.ps[0].geometry.boundingBox.getCenter(new T.Vector3());
                    setGeo(v, h.ps[0], placed(T, model, F, h, r), true);
                    h.ps.slice(1).forEach(function (p) { var e = new T.BufferGeometry(); e.setAttribute('position', new T.BufferAttribute(new Float32Array([c.x, c.y, c.z, c.x, c.y, c.z, c.x, c.y, c.z]), 3)); e.setAttribute('normal', new T.BufferAttribute(new Float32Array(9), 3)); e.setIndex(new T.BufferAttribute(new Uint32Array([0, 1, 2]), 1)); e.computeBoundingBox(); e.computeBoundingSphere(); setGeo(v, p, e, false); });
                    done.push({ g: h.g, key: b.key, title: b.meta.title, o: r.o, os: h.rs.map(function (x) { return x.o; }), rs: h.rs, sure: want != null || h.rs.length < 2 || h.rs[0].s - h.rs[1].s >= P.sure, n: h.ps.length });
                });
                if (R.why) bad.push({ title: b.meta.title, a: R.why.L, b: F.f.L });
            }
            v.bd = done; v.bdBad = bad;
            if (v.bdRefresh) v.bdRefresh();
            bar(v);
            var sz = function (q) { return q.map(function (x) { return x.toFixed(1); }).join(' × '); };
            if (bad.length && v.bdBadSig !== sg) { v.bdBadSig = sg; toast('⚠️ ' + bad.map(function (x) { return _t(x.title + ' — 기구 3D 의 판 ' + sz(x.a) + ' mm 와 회로 ' + sz(x.b) + ' mm 가 달라 바꾸지 않았습니다', x.title + ' — board size differs: ' + sz(x.a) + ' vs ' + sz(x.b)); }).join('\n'), 'warning', 9000); }
        } catch (e) { log((e && e.message) || e); } finally { v.bdBusy = false; }
        if (v.renderer && sigOf(v.sheet || sh) !== v.bdSig) window._bdSwap(v.sheet || sh, v);   // 그 사이 지정이 바뀌었다
    };
    // 도구 줄 — [🔌 회로 3D] 켜고 끄기 · 방향이 하나로 안 정해지면 [방향 n/N]
    var bar = function (v) {
        var el = v.host.querySelector('.b3-bar > span'); if (!el) return; var w = el.querySelector('[data-bd]'), off = !!(v.sheet && v.sheet.bdOff), n = (v.bd || []).length;
        if (!n && !off) { if (w) w.remove(); return; }
        if (!w) { w = document.createElement('span'); w.setAttribute('data-bd', '1'); w.style.cssText = 'display:inline-flex; gap:4px;'; el.appendChild(w); w.addEventListener('click', function (e) { var q = e.target.closest('[data-bd-a]'); if (!q) return; e.stopPropagation(); act(v, q.getAttribute('data-bd-a')); }); }
        var S = function (k) { return window._uiBtnStyle ? window._uiBtnStyle(k) : ''; }, two = (v.bd || []).filter(function (x) { return x.os.length > 1 && (!x.sure || ((v.sheet || {}).bdDir || {})[x.g] != null); });   // 하나로 정해졌으면 단추를 안 둔다
        w.innerHTML = '<button data-bd-a="on" title="' + _t('회로뷰어의 보드 3D 를 이 조립도의 그 자리에 보여 줍니다. 누르면 원래 STEP 모양과 바꿔 봅니다', 'Show the circuit viewer board in this assembly') + '" style="' + S(off ? '' : 'accent') + '">🔌 ' + _t('회로 3D', 'Board 3D') + (n ? ' ' + n : '') + '</button>'
            + (two.length ? '<button data-bd-a="dir" title="' + _t('보드 방향을 다음 것으로 — 외곽이 맞는 방향이 여럿일 때', 'Next orientation') + '" style="' + S(two.some(function (x) { return !x.sure; }) ? 'danger' : '') + '">🔄 ' + _t('보드 방향', 'Turn') + (two.some(function (x) { return !x.sure; }) ? '?' : '') + '</button>' : '');
    };
    var act = function (v, a) {
        var ii = I(), d = ii.dataW(), s = d.sheets.filter(function (x) { return x.id === v.sheet.id; })[0]; if (!s) return;
        if (a === 'on') { if (s.bdOff) delete s.bdOff; else s.bdOff = 1; }
        else { var c = (v.bd || []).filter(function (x) { return x.os.length > 1; }), t = c.filter(function (x) { return x.g === v.sel; })[0] || c.filter(function (x) { return !x.sure; })[0] || c[0]; if (!t) return; s.bdDir = s.bdDir || {}; s.bdDir[t.g] = t.os[(t.os.indexOf(t.o) + 1) % t.os.length]; }
        v.sheet = s; ii.dirty(); window._bdSwap(s, v);
    };
    document.addEventListener('click', function (e) {   // 자료 줄의 [🔌 회로뷰어에서 열기]
        var q = e.target && e.target.closest ? e.target.closest('[data-bd-open]') : null, k = q && q.getAttribute('data-bd-open'); if (!q) return; e.stopPropagation();
        var b = B_NOW.ls.filter(function (x) { return x.key === k; })[0]; if (b) window.bomPlacementOpenPart(b.open); else toast(_t('이 보드가 지금 모델의 주요부품에 없습니다', 'This board is not in the current model'), 'warning', 3500);
    }, true);
    window._bdInternals = { modelOf: modelOf, publish: publish, boards: function () { return B_NOW.ls; }, setBoards: function (ls) { B_NOW = { k: 't', ls: ls }; }, reset: function () { _list = null; _tickAt = {}; }, mem: MEM };
})();
