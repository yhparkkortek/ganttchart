// 📚 3D 자료실 — 팀에 등록된 부품 3D 를 한 창에서 찾고 돌려 보기 (2026-12-17 사용자 질문 "받았다면 앱에서 검색이 안 되는데")
//   전엔 3D 화면 ▸ 치수 ▸ 부품 ▸ 🧊 ▸ 유사 대체품까지 들어가야 목록이 나왔다. 회로뷰어 자료 줄과 3D 도구 줄의 단추로 바로 연다.
//   목록 = App_Config/PcbPartDims.json 의 m3d(자재마다 등록한 것 + 'FAM:<품번>' 계열 대표). 읽기만 한다 — 부품에 쓰기는 js/124 등록 칸(사람이 확인 뒤 저장)으로 넘긴다.
(function () {
    'use strict';
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var clean = function (s) { return String(s || '').replace(/=\s*/g, '').trim(); };
    var S = { q: '', cur: '', items: {}, view: null, run: 0 };
    /** 찾을 글 — 자재코드·품번·내역·파일 이름·제조사·크기·종류. js/135 도 이것으로 찾는다 */
    window._pcbLibHay = function (k, it) { var n = clean(it.name); return [k.replace(/^FAM:/, ''), n, it.m3d && it.m3d.orig, it.mk, [it.l, it.w, it.h].join('x'), /^(CON|JACK|HOUSING)/.test(n) ? '커넥터 connector' : ''].join(' '); };
    /** → [{ key, it, fam, name }] 파일마다 한 줄 */
    window._pcbLibRows = function (items, q) {
        var tk = q && window._searchTokens ? window._searchTokens(q) : [], seen = {};
        return Object.keys(items || {}).filter(function (k) { var d = items[k].m3d; return d && d.file && !d.sub; }).map(function (k) { var f = /^FAM:/.test(k); return { key: k, it: items[k], fam: f, name: f ? k.slice(4) : k }; })
            .filter(function (x) { return !tk.length || window._searchMatchAll(window._pcbLibHay(x.key, x.it), tk); })
            .sort(function (a, b) { return (b.fam - a.fam) || a.name.localeCompare(b.name, 'en', { numeric: true }); })
            .filter(function (x) { var f = x.it.m3d.file; if (seen[f]) return false; seen[f] = 1; return true; });
    };
    var $ = function (id) { return document.getElementById(id); };
    var BTN = 'height:28px; padding:0 12px; border:1px solid var(--ui-cell-line, #cfd8e3); border-radius:6px; background:#fff; color:#333; font-size:12px; cursor:pointer;';
    var list = function () {
        var L = window._pcbLibRows(S.items, S.q), all = window._pcbLibRows(S.items, '').length, el = $('pcb3dlib-list'); if (!el) return;
        $('pcb3dlib-count').textContent = S.q ? L.length + ' / ' + all : _t(all + '개', all + ' models');
        el.innerHTML = L.length ? L.map(function (x) {
            return '<div data-lib="' + _esc(x.key) + '" class="ui-hover-rows" style="padding:7px 12px; border-bottom:1px solid #eef1f4; cursor:pointer; line-height:1.45; font-size:12.5px;' + (S.cur === x.key ? ' background:var(--ui-head-tint, #e3f2f5); box-shadow:inset 3px 0 0 var(--ui-accent, #0b7285);' : '') + '">'
                + '<div style="display:flex; gap:8px;"><b>' + _esc(x.name) + '</b><span title="' + _esc(clean(x.it.name)) + '" style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#555;">' + _esc(clean(x.it.name)) + '</span></div>'
                + '<div style="color:#888; font-size:11px;">' + _esc([[x.it.l, x.it.w, x.it.h].join(' × ') + ' mm', x.it.mk, x.it.drawn ? _t('제조사 도면으로 만듦', 'built from drawing') : x.fam ? _t('계열 대표', 'family source') : x.it.m3d.from ? _t('대표에서 만든 것', 'generated') : _t('자재에 등록', 'registered')].filter(Boolean).join(' · ')) + '</div></div>';
        }).join('') : '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(all ? _t('찾는 3D 가 없습니다 — 품번·제조사·자재코드로 찾아 보세요', 'No match') : _t('등록된 3D 가 없습니다', 'No 3D registered')) + '</div>';
    };
    var drop = function () { var v = S.view; S.view = null; if (!v) return; cancelAnimationFrame(v.raf); v.ctl.dispose(); v.geos.forEach(function (g) { g.dispose(); }); v.rd.dispose(); if (v.rd.forceContextLoss) v.rd.forceContextLoss(); };
    var show = async function (k) {
        var it = S.items[k], host = $('pcb3dlib-view'), run = ++S.run; if (!it || !host) return; S.cur = k; list(); drop();
        var say = function (t) { host.innerHTML = '<div style="color:#bbb; font-size:12.5px; padding:0 14px; text-align:center;">' + _esc(t) + '</div>'; };
        say(_t('3D 를 불러오는 중…', 'Loading 3D…')); $('pcb3dlib-name').textContent = k.replace(/^FAM:/, '') + ' · ' + clean(it.name); $('pcb3dlib-name').title = $('pcb3dlib-name').textContent; $('pcb3dlib-acts').style.display = 'flex';
        try {
            var r = await fetch(window._pcbM3dUrl(it.m3d.file)); if (!r.ok) throw new Error(_t('자료실에서 파일을 받지 못했습니다', 'File not available') + ' (HTTP ' + r.status + ')');
            var md = await window._bp3dParse(await r.arrayBuffer(), /\.ig/i.test(it.m3d.file)), lib = await window._bp3dInternals.loadThree(); if (run !== S.run || !host.isConnected) return;
            var T = lib.THREE, M = window._pcbM3dRot(it.m3d.q || [0, 0, 0]), g = new T.Group(), geos = [];
            md.meshes.forEach(function (m) {
                var G = new T.BufferGeometry(), c = m.color || [0.82, 0.82, 0.8]; G.setAttribute('position', new T.BufferAttribute(Float32Array.from(m.pos), 3)); G.setIndex(new T.BufferAttribute(Uint32Array.from(m.idx), 1)); if (m.nrm && m.nrm.length === m.pos.length) G.setAttribute('normal', new T.BufferAttribute(Float32Array.from(m.nrm), 3)); else G.computeVertexNormals(); geos.push(G);
                g.add(new T.Mesh(G, new T.MeshStandardMaterial({ color: new T.Color(c[0], c[1], c[2]), roughness: 0.55, metalness: 0.1, side: T.DoubleSide })));
            });
            g.applyMatrix4(new T.Matrix4().set(M[0][0], M[0][1], M[0][2], 0, M[1][0], M[1][1], M[1][2], 0, M[2][0], M[2][1], M[2][2], 0, 0, 0, 0, 1));
            var b = new T.Box3().setFromObject(g), ct = b.getCenter(new T.Vector3()), R = b.getSize(new T.Vector3()).length() || 1; g.position.sub(ct);
            host.innerHTML = ''; var W = host.clientWidth || 300, H = host.clientHeight || 260, sc = new T.Scene(), cam = new T.PerspectiveCamera(35, W / H, R / 100, R * 20), rd = new T.WebGLRenderer({ antialias: true, alpha: true }); rd.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); rd.setSize(W, H); host.appendChild(rd.domElement);
            sc.add(g, new T.HemisphereLight(0xffffff, 0x667788, 1.6)); var d1 = new T.DirectionalLight(0xffffff, 1.8); d1.position.set(1, -2, 3); sc.add(d1); cam.up.set(0, 0, 1); cam.position.set(R * 0.95, -R * 1.25, R * 0.95);
            var ctl = new lib.OrbitControls(cam, rd.domElement), v = S.view = { rd: rd, ctl: ctl, geos: geos, raf: 0 }, loop = function () { if (S.view !== v) return; if (!host.isConnected) { drop(); return; } var w = host.clientWidth, h = host.clientHeight; if (w && h && (w !== W || h !== H)) { W = w; H = h; rd.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix(); } ctl.update(); rd.render(sc, cam); v.raf = requestAnimationFrame(loop); }; loop();
        } catch (e) { if (run === S.run) say('⚠️ ' + ((e && e.message) || e)); }
    };
    // 지금 3D 화면에서 고른 부품에 얹어 본다 — 저장은 그 칸에서 사람이
    var use = function () {
        var k = S.cur, open = document.querySelector('#bp-3d [data-bp-act="p3-models"]'), no = function () { if (window.showToast) window.showToast(_t('회로뷰어의 3D 화면에서 부품을 먼저 눌러 고른 뒤 다시 눌러 주세요', 'Select a part in the 3D view first'), 'info', 6000); };
        if (!open) return no(); open.click();
        var left = 40, step = function () {   // 등록된 3D 를 읽는 동안엔 고르는 칸이 없다
            var pn = $('bp-3d-dims'), so = pn && pn.querySelector('[data-m3="subopen"]'); if (!so && pn && pn.querySelector('[data-m3="back"]') && left-- > 0) { setTimeout(step, 150); return; } if (!so) return no();
            if (!pn.querySelector('[data-m3sq]')) so.click(); var q = pn.querySelector('[data-m3sq]'); if (!q) return no(); q.value = k.replace(/^FAM:/, ''); q.dispatchEvent(new Event('input', { bubbles: true }));
            var row = [].filter.call(pn.querySelectorAll('[data-m3sub]'), function (x) { return x.getAttribute('data-m3sub') === k; })[0]; if (!row) { if (window.showToast) window.showToast(_t('이 부품에 이미 쓰고 있는 3D 입니다', 'Already used here'), 'info'); return; } close(); row.click();
        }; setTimeout(step, 60);
    };
    var close = function () { S.run++; drop(); var o = $('pcb3dlib-modal'); if (o) o.style.display = 'none'; };
    window.pcb3dLibOpen = async function (q) {
        var o = $('pcb3dlib-modal');
        if (!o) {
            o = document.createElement('div'); o.id = 'pcb3dlib-modal'; o.style.cssText = 'display:none; position:fixed; inset:0; z-index:100000; align-items:center; justify-content:center; pointer-events:none;';
            o.innerHTML = '<div id="pcb3dlib-box" style="pointer-events:auto; width:min(980px, 94vw); height:min(640px, 84vh); background:#fff; border-radius:10px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 8px 32px rgba(0,0,0,.25);">'
                + '<div id="pcb3dlib-drag" style="display:flex; align-items:center; gap:8px; padding:13px 18px; cursor:grab; font-weight:bold; font-size:14px;"><span style="flex:1;">📚 ' + _esc(_t('3D 자료실', '3D library')) + '</span><button data-lib-act="close" title="' + _esc(_t('닫기', 'Close')) + '" style="width:28px; height:28px; border:none; background:none; font-size:16px; cursor:pointer;">✕</button></div>'
                + '<div style="flex:1; min-height:0; display:flex;"><div style="width:46%; min-width:250px; display:flex; flex-direction:column; border-right:1px solid #dee2e6;">'
                + '<div style="display:flex; align-items:center; gap:8px; padding:10px 12px;"><input id="pcb3dlib-q" type="text" placeholder="' + _esc(_t('품번·제조사·자재코드·종류 (예: 연호, SMW250-04)', 'Part no., maker, code')) + '" style="flex:1; min-width:0; height:31px; box-sizing:border-box; border:1px solid #ced4da; border-radius:16px; padding:0 12px; font-size:12.5px;"><span id="pcb3dlib-count" style="color:#888; font-size:11px; white-space:nowrap;"></span></div>'
                + '<div id="pcb3dlib-list" style="flex:1; min-height:0; overflow-y:auto; border-top:1px solid #eef1f4;"></div></div>'
                + '<div style="flex:1; min-width:0; display:flex; flex-direction:column;"><div id="pcb3dlib-name" style="padding:10px 12px; font-size:12.5px; color:#333; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-height:19px;"></div>'
                + '<div id="pcb3dlib-view" style="flex:1; min-height:0; background:#2b2b2b; display:flex; align-items:center; justify-content:center; overflow:hidden;"><div style="color:#bbb; font-size:12.5px;">' + _esc(_t('왼쪽에서 고르면 여기서 돌려 볼 수 있습니다', 'Pick a model on the left')) + '</div></div>'
                + '<div id="pcb3dlib-acts" style="display:none; gap:6px; padding:8px 12px; flex-wrap:wrap;"><button data-lib-act="use" title="' + _esc(_t('3D 화면에서 고른 부품에 이 모양을 얹어 봅니다(저장은 그 칸에서)', 'Try this model on the part selected in the 3D view')) + '" style="' + BTN + '">🧊 ' + _esc(_t('고른 부품에 얹어 보기', 'Try on selected part')) + '</button><button data-lib-act="open" style="' + BTN + '">🖥 ' + _esc(_t('연결 프로그램으로 열기', 'Open in CAD')) + '</button></div></div></div></div>';
            document.body.appendChild(o);
            $('pcb3dlib-q').addEventListener('input', function (e) { S.q = e.target.value; list(); });
            o.addEventListener('click', function (e) {
                var r = e.target.closest('[data-lib]'), a = e.target.closest('[data-lib-act]'); if (r) { show(r.getAttribute('data-lib')); return; } if (!a) return; a = a.getAttribute('data-lib-act');
                if (a === 'close') close(); else if (a === 'use') use(); else if (a === 'open' && S.items[S.cur] && window._dsOpenNative) window._dsOpenNative(window.PCB_M3D.folder, S.items[S.cur].m3d.file);
            });
            o.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
            if (window._makeDraggable) window._makeDraggable('pcb3dlib-box', 'pcb3dlib-drag'); if (window._bindClickToFront) window._bindClickToFront('pcb3dlib-modal');
        }
        if (typeof q === 'string') { S.q = q; $('pcb3dlib-q').value = q; }
        o.style.display = 'flex'; if (window.bringModalToFront) window.bringModalToFront('pcb3dlib-modal'); $('pcb3dlib-q').focus(); $('pcb3dlib-list').innerHTML = '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('불러오는 중…', 'Loading…')) + '</div>';
        S.items = await window._pcbDimsLoad(true) || {}; list();
    };
    if (window.PAGE_PARK_MODALS && window.PAGE_PARK_MODALS.indexOf('pcb3dlib-modal') < 0) window.PAGE_PARK_MODALS.push('pcb3dlib-modal');
})();
