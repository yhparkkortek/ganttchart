// ════════════════════════════════════════════════════════════════════════════
// 🧊 BOM 부품배치 — STEP/IGES 3D 보기 (2026-12-04 사용자 요청 "일반적으로 step 으로 저장해 둔다 — STEP 파일을 열 수 있어야 함")
//   js/94(부품배치 모달)의 자료 종류 'step' 을 그 자리에서 3D 로 그린다.
//   · STEP 읽기 = occt-import-js(OpenCascade 를 브라우저에서 돌리는 공개 모듈, wasm ≈ 7.6MB — 처음 한 번 CDN 에서 받고 브라우저가 기억)
//     ⚠️ 읽기는 **Web Worker** 에서 — 큰 조립품(수십 MB)은 수십 초 걸려서 화면이 멈추면 안 된다. 취소 = 워커 종료.
//   · 화면 = three.js(ES 모듈, esm.sh — OrbitControls 와 같은 three 를 쓰도록 같은 곳에서 받는다).
//     이 앱은 번들러가 없어 `import()` 동적 불러오기로 쓴다(일반 <script> 안에서도 된다).
//   · 부품 지정: 왼쪽 목록에서 부품(코드)을 고르고 3D 에서 그 부품을 누르면 그 부품 = 그 코드(다시 누르면 해제).
//     저장은 sheet.parts[노드열쇠] = { code, name } — 열쇠는 조립 트리 자리 + 메시 번호(같은 파일이면 늘 같다).
//     지정한 부품마다 수량 1로 센다(js/94 placedMap). 이름에 BOM 1레벨 6자리 코드가 있으면 열 때 자동 지정(auto).
//   · 지정한 부품 위엔 코드 이름표(누르면 BOM 행 깜박임·다시 누르면 원래 자리, 말풍선 = 구성부품 내역).
//   · Alt+클릭/오른쪽 클릭 = 그 부품 잠깐 숨기기(안쪽 부품을 누르려고), 👻 = 지정 안 된 부품 반투명.
//   · 📸 = 지금 3D 화면을 2D 도면으로 등록(그 위에 지시선 핀) — js/94 addFiles 재사용.
//   · AI 0회. 주소·수치는 `BOMPLACE_3D`(데이터). 백엔드 변경 없음(파일은 /doc/get 으로 받는다).
// ════════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (v) {
        return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    };
    var _toast = function (m, k, ms) { if (window.showToast) window.showToast(m, k || 'info', ms); };
    var C = window.BOMPLACE_3D = window.BOMPLACE_3D || {
        occtJs:   'https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/occt-import-js.js',
        occtWasm: 'https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/dist/occt-import-js.wasm',
        three:    'https://esm.sh/three@0.170.0',
        orbit:    'https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js',
        baseColor: 0xb7c0c9,
        assignedColor: 0x4dabf7,
        armedColor: 0xff922b,
        maxLabels: 400,
        cacheVer: 1,                 // 저장본 형식 — 읽는 방식이 바뀌면 올린다(옛 저장본은 무시하고 다시 읽는다)
        cacheSuffix: '.mesh.gz',     // 원본 옆에 '<원본이름>.mesh.gz'
        backend: 'http://127.0.0.1:5000',
        backendMinMB: 40,            // 이보다 큰 STEP 은 백엔드(64비트 OpenCascade)로 먼저 변환 — 브라우저 엔진은 118MB 에서 형상 0 이었다
        backendPollMs: 2000,
        hoverMs: 120
    };
    var I = function () { return window._bomPlacementInternals || {}; };

    // ── 라이브러리 ──────────────────────────────────────────────────
    var _threeP = null;
    var loadThree = function () {
        if (!_threeP) {
            _threeP = Promise.all([import(C.three), import(C.orbit)]).then(function (m) { return { THREE: m[0], OrbitControls: m[1].OrbitControls }; })
                .catch(function (e) { _threeP = null; throw new Error(_t('3D 화면 라이브러리(three.js)를 받지 못했습니다 — 인터넷 연결 확인', 'Could not load three.js') + ' (' + (e && e.message || e) + ')'); });
        }
        return _threeP;
    };
    // 워커 — 읽기만 한다. 결과의 숫자 배열은 Float32/Uint32 로 바꿔 복사 없이(transfer) 넘긴다.
    var WORKER_SRC = [
        'self.onmessage = async function (e) {',
        '  var d = e.data;',
        '  try {',
        '    importScripts(d.js);',
        '    var occt = await occtimportjs({ locateFile: function () { return d.wasm; } });',
        '    var t0 = Date.now();',
        '    var r = occt[d.iges ? "ReadIgesFile" : "ReadStepFile"](new Uint8Array(d.buf), null);',
        '    if (!r || !r.success) { self.postMessage({ ok: false, error: "STEP 을 읽지 못했습니다(파일이 깨졌거나 지원하지 않는 형식)" }); return; }',
        '    var tr = [], meshes = r.meshes.map(function (m) {',
        '      var p = new Float32Array(m.attributes.position.array), n = m.attributes.normal ? new Float32Array(m.attributes.normal.array) : null, i = new Uint32Array(m.index.array);',
        '      tr.push(p.buffer, i.buffer); if (n) tr.push(n.buffer);',
        '      return { name: m.name || "", color: m.color || null, pos: p, nrm: n, idx: i };',
        '    });',
        '    self.postMessage({ ok: true, root: r.root, meshes: meshes, ms: Date.now() - t0 }, tr);',
        '  } catch (err) { self.postMessage({ ok: false, error: String(err && err.message || err) }); }',
        '};'
    ].join('\n');
    // ── 💾 NAS 저장본 (2026-12-04 사용자 요청 "저장해 두기") ─────────────
    //   큰 STEP 은 읽는 데 40~60초 — 한 번 읽은 결과(삼각형)를 원본 옆 `<원본>.mesh.gz` 로 올려 두고,
    //   다음엔(어느 PC 든) 그걸 받아 몇 초 만에 연다. 형식: [머리 길이 4바이트][머리 JSON(4바이트 맞춤)][메시마다 pos·nrm·idx] 를 gzip.
    //   머리엔 형식 버전·원본 크기를 적어, 원본이 바뀌었거나(크기 다름) 형식이 다르면 쓰지 않고 다시 읽는다.
    var cacheFile = function (f) { return { folder: f.folder, name: f.name + C.cacheSuffix }; };
    var encodeModel = async function (model, srcSize) {
        var head = { v: C.cacheVer, srcSize: srcSize, ms: model.ms, root: model.root,
            meshes: model.meshes.map(function (m) { return { name: m.name, color: m.color, np: m.pos.length, nn: m.nrm ? m.nrm.length : 0, ni: m.idx.length }; }) };
        var hb = new TextEncoder().encode(JSON.stringify(head));
        var pad = (4 - (hb.length % 4)) % 4;
        var parts = [new Uint32Array([hb.length + pad]).buffer, hb, new Uint8Array(pad)];
        model.meshes.forEach(function (m) { parts.push(m.pos); if (m.nrm) parts.push(m.nrm); parts.push(m.idx); });
        var gz = new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'));
        return await new Response(gz).blob();
    };
    var decodeModel = async function (blob, srcSize) {
        // 🐞 [2026-12-04 사용자 신고 "변환은 끝났는데 저장본을 읽지 못했습니다"] 백엔드 /doc/get(Flask send_file)이
        //    '.gz' 이름을 보고 Content-Encoding: gzip 을 붙여 **브라우저가 이미 풀어서** 준다 — 그걸 또 풀면 실패했다.
        //    gzip 머리(1f 8b)가 있을 때만 푼다(백엔드를 안 고쳐도, 고쳐도 둘 다 읽힌다).
        var raw = await blob.arrayBuffer(), u8 = new Uint8Array(raw, 0, Math.min(2, raw.byteLength));
        var buf = (u8[0] === 0x1f && u8[1] === 0x8b)
            ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
        var hl = new Uint32Array(buf, 0, 1)[0];
        var head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)).split(String.fromCharCode(0)).join(''));
        if (head.v !== C.cacheVer) { _cacheWhy = _t('저장본 형식 버전이 다릅니다(' + head.v + ')', 'cache version differs'); return null; }
        if (srcSize && head.srcSize && head.srcSize !== srcSize) { _cacheWhy = _t('원본 크기가 저장본과 다릅니다(' + srcSize + ' ≠ ' + head.srcSize + ')', 'source size differs'); return null; }
        var off = 4 + hl;
        var take = function (Ctor, n) { var a = new Ctor(buf, off, n); off += n * 4; return a; };
        var meshes = head.meshes.map(function (h) {
            var pos = take(Float32Array, h.np), nrm = h.nn ? take(Float32Array, h.nn) : null, idx = take(Uint32Array, h.ni);
            return { name: h.name, color: h.color, pos: pos, nrm: nrm, idx: idx };
        });
        return { root: head.root, meshes: meshes, ms: head.ms, fromCache: true };
    };
    var _cacheWhy = '';   // 저장본을 못 쓴 이유(백엔드 변환 뒤 실패를 사람에게 말하려고)
    var loadCache = async function (sh) {
        _cacheWhy = '';
        if (!window.DecompressionStream) { _cacheWhy = _t('이 브라우저는 압축 풀기를 지원하지 않습니다', 'no DecompressionStream'); return null; }
        try {
            var r = await fetch(I().fileUrl(cacheFile(sh.file)));
            if (!r.ok) { _cacheWhy = 'HTTP ' + r.status; return null; }
            return await decodeModel(await r.blob(), sh.file.size || 0);
        } catch (e) { _cacheWhy = (e && e.message) || String(e); return null; }   // 저장본이 없거나 깨졌으면 원본에서 다시 읽는다
    };
    var saveCache = async function (sh, model, srcSize) {
        if (!window.CompressionStream || !window._dgUploadBlob) return;
        try {
            var blob = await encodeModel(model, srcSize);
            var cf = cacheFile(sh.file);
            var r = await window._dgUploadBlob(cf.folder, cf.name, blob, { forceOverwrite: true });
            if (r && r.ok) _toast(_t('3D 를 NAS 에 저장했습니다(' + (blob.size / 1048576).toFixed(1) + 'MB) — 다음부터 빨리 열립니다.', '3D saved to NAS — opens faster next time.'), 'success', 3000);
            else _toast('⚠️ ' + _t('3D 저장본을 NAS 에 못 올렸습니다: ', 'Could not save 3D to NAS: ') + ((r && r.error) || ''), 'warning', 6000);
        } catch (e) {
            _toast('⚠️ ' + _t('3D 저장본을 만들지 못했습니다: ', 'Could not build the 3D cache: ') + (e && e.message || e), 'warning', 6000);
        }
    };
    window._bp3dCodec = { encode: encodeModel, decode: decodeModel };

    // ── 🖥 백엔드 변환 (2026-12-04 "백엔드 변환 시험") ─────────────────────
    //   백엔드(/doc/step-mesh)가 같은 OpenCascade 를 64비트 파이썬으로 돌려 원본 옆에 저장본(.mesh.gz)을 쓰고,
    //   앱은 끝나면 그 저장본을 연다. 돌려주는 것: {model} | {need:'install'} | {skip:'이유'}.
    //   · 변환 도구(cadquery-ocp)가 없는 PC → need:'install' (사람이 버튼으로만 설치 — 자동 설치 안 함)
    //   · 백엔드가 옛 버전(404)·꺼짐 → skip (브라우저 엔진으로 넘어간다)
    var backendConvert = async function (sh, v, tick) {
        var r;
        try {
            r = await fetch(C.backend + '/doc/step-mesh', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folder: sh.file.folder, name: sh.file.name }) });
        } catch (e) { return { skip: _t('백엔드가 꺼져 있습니다', 'backend is off') }; }
        if (r.status === 404 && !(r.headers.get('content-type') || '').includes('json')) return { skip: _t('백엔드를 재시작해야 이 기능이 생깁니다', 'restart the backend for this') };
        var j = {}; try { j = await r.json(); } catch (e) { /* 본문 없음 */ }
        if (j.need === 'install') return { need: 'install' };
        if (!j.ok) throw new Error(_t('백엔드 변환을 시작하지 못했습니다: ', 'Backend conversion failed: ') + (j.error || ('HTTP ' + r.status)));
        if (j.job) {
            var t0 = Date.now();
            for (;;) {
                if (v.cancelled) throw new Error(_t('취소했습니다.', 'Cancelled.'));
                tick(_t('백엔드에서 3D 변환 중… (큰 조립품은 1~3분 · 한 번 하면 NAS 에 저장돼 다음부턴 몇 초)', 'Converting on the backend…'));
                await new Promise(function (res) { setTimeout(res, C.backendPollMs); });
                var s = await (await fetch(C.backend + '/doc/step-mesh/status?job=' + encodeURIComponent(j.job))).json().catch(function () { return {}; });
                if (s.state === 'done') break;
                if (s.state === 'error' || !s.ok) throw new Error(_t('백엔드 변환 실패: ', 'Backend conversion failed: ') + (s.error || '?'));
                if (Date.now() - t0 > 40 * 60000) throw new Error(_t('백엔드 변환이 40분 안에 안 끝났습니다', 'Backend conversion timed out'));
            }
        }
        var model = await loadCache(sh);
        if (!model) throw new Error(_t('변환은 끝났는데 저장본을 읽지 못했습니다', 'Converted, but could not read the saved 3D') + (_cacheWhy ? ' — ' + _cacheWhy : '')
            + _t('\n(Ctrl+F5 로 새로고침한 뒤 다시 열어 보세요 — 옛 화면 코드일 수 있습니다)', '\n(Reload with Ctrl+F5 and try again)'));
        return { model: model };
    };
    var backendInstall = async function (v) {
        if (v.installing) return;
        if (!confirm(_t('이 PC 에 3D 변환 도구(cadquery-ocp, 약 600MB)를 설치합니다. 몇 분 걸립니다. 진행할까요?', 'Install the 3D converter (~600 MB) on this PC?'))) return;
        v.installing = true;
        try {
            var j = await (await fetch(C.backend + '/doc/step-mesh/install', { method: 'POST' })).json();
            if (!j.ok) throw new Error(j.error || '?');
            var t0 = Date.now();
            while (j.job) {
                setWait(v, _t('3D 변환 도구 설치 중… ', 'Installing… ') + Math.round((Date.now() - t0) / 1000) + _t('초', 's'));
                await new Promise(function (res) { setTimeout(res, 3000); });
                var s = await (await fetch(C.backend + '/doc/step-mesh/status?job=install')).json().catch(function () { return {}; });
                if (s.state === 'done') break;
                if (s.state === 'error' || !s.ok) throw new Error(s.error || '?');
            }
            _toast(_t('3D 변환 도구를 설치했습니다 — 변환을 시작합니다.', 'Installed — converting now.'), 'success', 4000);
            v.forceBackend = true;
            if (v.sheet) load(v.sheet, v);
        } catch (e) {
            setWait(v, '⚠️ ' + _t('설치하지 못했습니다: ', 'Install failed: ') + (e && e.message || e), true);
        } finally { v.installing = false; }
    };

    var triCount = function (model) { var n = 0; (model.meshes || []).forEach(function (m) { n += (m.idx ? m.idx.length : 0) / 3; }); return n; };
    var _models = {};      // 파일열쇠 → { root, meshes, ms }   (이 탭 메모리)
    var _seedBuf = {};     // 파일열쇠 → 방금 올린 바이트(NAS 다시 받기 생략)
    window._bp3dSeed = function (key, buf) { _seedBuf[key] = buf; };
    var parse = function (v, buf, iges) {
        return new Promise(function (res, rej) {
            var url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
            var w = new Worker(url);
            v.worker = w;
            w.onmessage = function (e) { w.terminate(); v.worker = null; URL.revokeObjectURL(url); if (e.data.ok) res(e.data); else rej(new Error(e.data.error)); };
            w.onerror = function (e) { w.terminate(); v.worker = null; URL.revokeObjectURL(url); rej(new Error((e && e.message) || _t('3D 읽기 엔진을 받지 못했습니다 — 인터넷 연결 확인', 'Could not load the STEP engine'))); };
            w.postMessage({ js: C.occtJs, wasm: C.occtWasm, buf: buf, iges: iges }, [buf]);
        });
    };

    // ── 보기(자료마다 하나, 창을 다시 그려도 유지) ────────────────────
    var _views = {};   // sheetId → v
    var hostHtml = function () {
        var B = function (a, label, tip) { return '<button data-b3="' + a + '" title="' + _esc(tip || label) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle() : '') + '">' + label + '</button>'; };
        return '<div class="b3-bar" style="position:absolute; left:8px; top:8px; right:8px; z-index:3; display:flex; flex-wrap:wrap; gap:4px; align-items:center; pointer-events:none;">'
            + '<span style="display:flex; flex-wrap:wrap; gap:4px; pointer-events:auto;">'
            + B('fit', _t('맞춤', 'Fit')) + B('front', _t('정면', 'Front')) + B('top', _t('위', 'Top')) + B('right', _t('옆', 'Side')) + B('iso', _t('등각', 'Iso'))
            + B('ghost', '👻', _t('지정 안 된 부품 반투명', 'Ghost unassigned parts')) + B('showall', '👁', _t('숨긴 부품 모두 보이기', 'Show hidden parts'))
            + B('shot', '📸 ' + _t('도면으로', 'To drawing'), _t('지금 화면을 2D 도면으로 등록(그 위에 지시선 핀)', 'Save this view as a 2D drawing')) + '</span></div>'
            + '<div class="b3-labels" style="position:absolute; inset:0; z-index:2; pointer-events:none; overflow:hidden;"></div>'
            + '<div class="b3-status" style="position:absolute; left:8px; bottom:8px; right:8px; z-index:3; font-size:11.5px; color:#555; pointer-events:none; text-shadow:0 0 3px #fff;"></div>'
            + '<div class="b3-wait" style="position:absolute; inset:0; z-index:4; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; background:#f4f6f8; color:#666; font-size:12.5px; text-align:center; padding:20px;"></div>';
    };
    var setWait = function (v, msg, err) {
        var w = v.host.querySelector('.b3-wait');
        if (!msg) { w.style.display = 'none'; return; }
        w.style.display = 'flex';
        w.style.color = err ? '#c92a2a' : '#666';
        w.innerHTML = '<div>' + _esc(msg).replace(/\n/g, '<br>') + '</div>'
            + (v.worker ? '<button data-b3="cancel" style="' + (window._uiBtnStyle ? window._uiBtnStyle('danger') : '') + '">' + _esc(_t('취소', 'Cancel')) + '</button>' : '')
            + (err && v.needInstall && !v.installing ? '<button data-b3="install" style="' + (window._uiBtnStyle ? window._uiBtnStyle('accent') : '') + '">' + _esc(_t('🖥 3D 변환 도구 설치', 'Install 3D converter')) + '</button>' : '')
            + (err && !v.empty ? '<button data-b3="retry" style="' + (window._uiBtnStyle ? window._uiBtnStyle('accent') : '') + '">' + _esc(_t('다시 시도', 'Retry')) + '</button>' : '');
    };
    var status = function (v, msg) { var s = v.host.querySelector('.b3-status'); if (s) s.textContent = msg || ''; };

    var load = async function (sh, v) {
        v.loading = true; v.err = ''; v.empty = false; v.needInstall = false; v.cancelled = false;
        var key = I().fkey(sh.file), t0 = Date.now(), timer = null;
        var tick = function (what) { setWait(v, what + '\n' + Math.round((Date.now() - t0) / 1000) + _t('초', 's')); };
        try {
            var threeP = loadThree();
            var model = _models[key];
            if (!model && !_seedBuf[key]) {   // 방금 올린 파일은 저장본이 있을 리 없다
                tick(_t('NAS 저장본 확인 중…', 'Checking the saved 3D…'));
                model = await loadCache(sh);
                if (model) _models[key] = model;
            }
            var bigMB = (sh.file.size || 0) / 1048576;
            var triedBackend = false, needInstall = false;
            if (!model && (v.forceBackend || bigMB >= C.backendMinMB)) {
                triedBackend = true;
                var bres = await backendConvert(sh, v, tick);
                if (bres.model) { model = bres.model; _models[key] = model; }
                else if (bres.need) needInstall = true;
            }
            if (!model && needInstall && bigMB >= C.backendMinMB) {
                // 큰 파일은 브라우저 엔진이 형상을 못 만든다(실측) — 받아서 돌려 보기 전에 설치를 권한다
                v.empty = true; v.needInstall = true; v.err = 'need-install';
                setWait(v, _t('이 STEP 은 ' + bigMB.toFixed(0) + 'MB 라 브라우저로는 3D 를 만들지 못합니다.\n'
                    + '이 PC 에 3D 변환 도구를 한 번 설치하면(약 600MB, 몇 분) 백엔드가 변환해 NAS 에 저장하고,\n그 뒤로는 어느 PC 에서든 몇 초 만에 열립니다.',
                    'This STEP is too large for the browser engine. Install the 3D converter once on this PC.'), true);
                return;
            }
            if (!model) {
                tick(_t('STEP 파일 받는 중…', 'Downloading STEP…'));
                var buf = _seedBuf[key];
                if (!buf) {
                    var r = await fetch(I().fileUrl(sh.file));
                    if (!r.ok) {
                        var why = 'HTTP ' + r.status;
                        try { var j = await r.json(); if (j && j.error) why = j.error; } catch (e2) { /* 본문 없음 */ }
                        throw new Error(_t('파일을 받지 못했습니다: ', 'Download failed: ') + why);
                    }
                    buf = await r.arrayBuffer();
                } else { buf = buf.slice(0); }
                var mb = (buf.byteLength / 1048576).toFixed(1);
                var msg = _t('3D 읽는 중… (' + mb + 'MB · 처음엔 엔진 ≈8MB 도 받습니다 · 큰 조립품은 수십 초)', 'Reading STEP… (' + mb + ' MB)');
                tick(msg);
                timer = setInterval(function () { tick(msg); }, 1000);
                var srcSize = buf.byteLength;
                model = await parse(v, buf, /\.(igs|iges)$/i.test(sh.file.name || ''));
                _models[key] = model;
                delete _seedBuf[key];
                // 형상이 0 인 결과(엔진이 이름만 읽은 경우)는 저장하지 않는다 — 다음에 다시 시도하게
                if (triCount(model)) saveCache(sh, model, srcSize);   // 기다리지 않는다 — 화면을 먼저
            }
            if (timer) { clearInterval(timer); timer = null; }
            tick(_t('3D 화면 준비 중…', 'Preparing 3D view…'));
            var lib = await threeP;
            build(sh, v, lib, model);
            var tris = triCount(model);
            if (!tris && !triedBackend && !model.fromCache) {
                // 브라우저 엔진이 형상 0 — 백엔드(64비트)로 한 번 더
                var b2 = await backendConvert(sh, v, tick);
                if (b2.model) {
                    model = b2.model; _models[key] = model;
                    if (v.renderer) { try { v.renderer.domElement.remove(); v.renderer.dispose(); } catch (e3) { /* 무시 */ } }
                    build(sh, v, lib, model);
                    tris = triCount(model);
                } else if (b2.need) v.needInstall = true;
            }
            if (!tris) {
                // ⚠️ [2026-12-04 사용자 신고 "아무것도 안 보여주는데"] 118MB SOLIDWORKS STEP — 엔진이 부품 이름 1,058개는
                //    읽고 형상은 0 을 돌려줬다(옵션 세 가지 다 같음, 16MB 는 정상 → 큰 조립품에서 엔진 한계로 본다).
                //    조용히 빈 화면을 두지 않고 이유·대안을 말한다. 이름에 든 6자리 코드 자동 지정은 그대로 쓴다.
                v.empty = true;
                setWait(v, _t('⚠️ 이 STEP 은 부품 이름 ' + v.parts.length + '개만 읽고 형상(3D 모양)은 만들지 못했습니다.\n'
                    + '큰 조립품(약 100MB 이상)에서 브라우저 3D 엔진의 한계로 보입니다.\n\n'
                    + '· 부품 이름에 든 6자리 코드는 그대로 BOM 과 맞췄습니다(왼쪽 목록).\n'
                    + (v.needInstall ? '· 이 PC 에 3D 변환 도구를 설치하면 백엔드가 3D 로 바꿔 NAS 에 저장합니다(아래 버튼).'
                        : '· 3D 로 보려면 하위 조립품별로 나눠 STEP 저장하거나, 🖥 열기(eDrawings)로 열어 화면 캡처를 Ctrl+V 하세요.'),
                    'This STEP gave part names only (no geometry) — likely too large for the browser engine.'), true);
            } else setWait(v, '');
            var took = ((Date.now() - t0) / 1000).toFixed(1);
            status(v, _t('부품 ' + v.parts.length + '개 · ' + (model.fromCache ? 'NAS 저장본 ' : '읽기 ') + took + '초 · 끌기=회전 · 오른쪽 끌기=이동 · 휠=확대 · Alt+클릭=숨기기',
                v.parts.length + ' parts · drag=rotate · right-drag=pan · wheel=zoom · Alt+click=hide'));
        } catch (e) {
            if (timer) clearInterval(timer);
            v.err = (e && e.message) || String(e);
            if (v.cancelled) { v.cancelled = false; setWait(v, _t('취소했습니다.', 'Cancelled.'), true); }
            else setWait(v, '⚠️ ' + v.err, true);
        } finally { v.loading = false; }
    };

    var build = function (sh, v, lib, model) {
        var THREE = lib.THREE;
        v.THREE = THREE;
        var w = Math.max(10, v.host.clientWidth), h = Math.max(10, v.host.clientHeight);
        var renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.setSize(w, h);
        renderer.setClearColor(0xf4f6f8);
        renderer.domElement.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; display:block;';
        v.host.insertBefore(renderer.domElement, v.host.firstChild);
        var scene = new THREE.Scene();
        var camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 1e7);
        scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.4));
        var dl = new THREE.DirectionalLight(0xffffff, 1.6);
        camera.add(dl); dl.position.set(0.5, 1, 1);
        scene.add(camera);
        var group = new THREE.Group();
        scene.add(group);
        // 조립 트리를 따라 메시를 만든다 — 열쇠는 '트리 자리:메시 번호'
        var parts = [];
        var walk = function (node, path, names) {
            var nm = node.name || '';
            var trail = nm ? names.concat(nm) : names;
            (node.meshes || []).forEach(function (mi) {
                var m = model.meshes[mi];
                if (!m) return;
                var g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
                if (m.nrm && m.nrm.length === m.pos.length) g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3));
                g.setIndex(new THREE.BufferAttribute(m.idx, 1));
                if (!g.getAttribute('normal')) g.computeVertexNormals();
                g.computeBoundingBox(); g.computeBoundingSphere();
                var base = m.color ? new THREE.Color(m.color[0], m.color[1], m.color[2]) : new THREE.Color(C.baseColor);
                var mat = new THREE.MeshStandardMaterial({ color: base.clone(), metalness: 0.1, roughness: 0.75, side: THREE.DoubleSide, transparent: true, opacity: 1 });
                var obj = new THREE.Mesh(g, mat);
                var key = path + ':' + mi;
                obj.userData = { key: key, name: m.name || nm || ('#' + mi), trail: trail.join(' ▸ '), base: base };
                group.add(obj);
                parts.push(obj);
            });
            (node.children || []).forEach(function (c, i) { walk(c, path + '.' + i, trail); });
        };
        walk(model.root || { meshes: [], children: [] }, '0', []);
        v.renderer = renderer; v.scene = scene; v.camera = camera; v.group = group; v.parts = parts; v.byKey = {};
        parts.forEach(function (p) { v.byKey[p.userData.key] = p; });
        var controls = new lib.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = false;
        controls.addEventListener('change', function () { render(v); });
        v.controls = controls;
        var box = new THREE.Box3().setFromObject(group);
        v.box = box;
        autoAssign(sh, v);
        view(v, 'iso');
        wirePointer(sh, v);
        v.ro = new ResizeObserver(function () { resize(v); });
        v.ro.observe(v.host);
        v.ready = true;
        refresh(sh, v);
    };

    // 이름에 BOM 1레벨 6자리 코드가 들어 있으면 그 코드로(사람이 이미 지정한 것은 안 건드린다)
    var autoAssign = function (sh, v) {
        var items = (I().level1 ? I().level1() : []), codes = {};
        items.forEach(function (it) { codes[it.code] = 1; });
        var n = 0;
        sh.parts = sh.parts || {};
        v.parts.forEach(function (p) {
            if (sh.parts[p.userData.key]) return;
            var hay = p.userData.trail + ' ' + p.userData.name;
            var m = hay.match(/(^|[^0-9])([0-9]{6})(?![0-9])/g) || [];
            for (var i = 0; i < m.length; i++) {
                var c = m[i].replace(/[^0-9]/g, '');
                if (codes[c]) { sh.parts[p.userData.key] = { code: c, name: p.userData.name, auto: true }; n++; break; }
            }
        });
        if (n) {
            if (I().dirty) I().dirty();
            _toast(_t('부품 이름의 코드로 ' + n + '개를 자동 지정했습니다.', n + ' part(s) auto-assigned from names.'), 'success');
            if (I().renderLeft) I().renderLeft();
        }
    };

    var view = function (v, kind) {
        var THREE = v.THREE, box = v.box;
        if (!box || box.isEmpty()) return;
        var c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
        var r = Math.max(size.x, size.y, size.z) || 1;
        var dir = { front: [0, 0, 1], top: [0, 1, 0.0001], right: [1, 0, 0], iso: [1, 0.8, 1.2] }[kind] || null;
        var d = r / (2 * Math.tan(v.camera.fov * Math.PI / 360)) * 1.35;
        if (!dir) {   // 맞춤 — 지금 방향 그대로 거리만
            var cur = v.camera.position.clone().sub(v.controls.target).normalize();
            dir = [cur.x, cur.y, cur.z];
        }
        var dv = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(d);
        v.camera.position.copy(c.clone().add(dv));
        v.camera.near = Math.max(0.01, r / 1000); v.camera.far = r * 100;
        v.camera.updateProjectionMatrix();
        v.controls.target.copy(c);
        v.controls.update();
        render(v);
    };
    var resize = function (v) {
        if (!v.renderer) return;
        var w = v.host.clientWidth, h = v.host.clientHeight;
        if (w < 10 || h < 10) return;
        v.renderer.setSize(w, h);
        v.camera.aspect = w / h; v.camera.updateProjectionMatrix();
        render(v);
    };
    var render = function (v) {
        if (!v.renderer || v.pending) return;
        v.pending = true;
        requestAnimationFrame(function () {
            v.pending = false;
            if (!v.renderer) return;
            v.renderer.render(v.scene, v.camera);
            labels(v);
        });
    };

    // 색·이름표 다시 맞추기(지정·고른 코드가 바뀔 때)
    var refresh = function (sh, v) {
        if (!v.ready) return;
        var parts = sh.parts || {}, armed = (I().state || {}).armed || '', hlc = (I().state || {}).hlCode || '';
        v.parts.forEach(function (p) {
            var a = parts[p.userData.key], mat = p.material;
            var col = a ? ((armed && a.code === armed) || (hlc && a.code === hlc) ? C.armedColor : C.assignedColor) : null;
            mat.color.copy(col != null ? new v.THREE.Color(col) : p.userData.base);
            mat.opacity = (!a && v.ghost) ? 0.18 : 1;
            mat.depthWrite = mat.opacity === 1;
            mat.emissive && mat.emissive.setHex(p === v.hover ? 0x333300 : 0);
        });
        v.sheet = sh;
        render(v);
    };
    var labels = function (v) {
        var el = v.host.querySelector('.b3-labels');
        if (!el) return;
        var sh = v.sheet, parts = (sh && sh.parts) || {}, keys = Object.keys(parts);
        var THREE = v.THREE, w = v.host.clientWidth, h = v.host.clientHeight;
        var items = {}, list = I().level1 ? I().level1() : [];
        list.forEach(function (it) { items[it.code] = it; });
        var pm = I().placedMap ? I().placedMap() : {};
        var html = '', n = 0, armed = (I().state || {}).armed || '';
        keys.forEach(function (k) {
            if (n >= C.maxLabels) return;
            var p = v.byKey[k];
            if (!p || !p.visible) return;
            if (!p.userData.center) p.userData.center = p.geometry.boundingBox.getCenter(new THREE.Vector3());
            var s = p.userData.center.clone().project(v.camera);
            if (s.z > 1 || s.z < -1) return;
            var x = (s.x + 1) / 2 * w, y = (1 - s.y) / 2 * h;
            if (x < -40 || y < -20 || x > w + 40 || y > h + 20) return;
            n++;
            var code = parts[k].code, it = items[code];
            var tip = (it && I().tipOf ? I().tipOf(it, pm[code] || 0) : code + _t('\n⚠️ 지금 BOM 1레벨에 없는 코드', '\n⚠️ not in BOM level 1'))
                + '\n' + _t('3D 부품: ', '3D part: ') + p.userData.trail + (parts[k].auto ? _t(' (이름으로 자동 지정)', ' (auto)') : '')
                + '\n\n' + _t('누르면 BOM 행으로(다시 누르면 원래 자리)', 'Click → BOM row (again → back)');
            html += '<span data-b3code="' + _esc(code) + '" title="' + _esc(tip) + '" style="position:absolute; left:' + Math.round(x) + 'px; top:' + Math.round(y) + 'px;'
                + ' transform:translate(-50%,-50%); pointer-events:auto; cursor:pointer; background:#fff; border:2px solid ' + (it ? (code === armed ? '#f76707' : '#e03131') : '#999') + ';'
                + (it ? '' : ' border-style:dashed;') + ' color:' + (it ? '#c92a2a' : '#777') + '; border-radius:4px; padding:0 4px; font:600 11px/16px monospace; box-shadow:0 1px 3px rgba(0,0,0,.25); white-space:nowrap;">'
                + _esc(code) + '</span>';
        });
        el.innerHTML = html;
    };

    // ── 누르기 ───────────────────────────────────────────────────────
    var pick = function (v, ev) {
        var THREE = v.THREE, r = v.renderer.domElement.getBoundingClientRect();
        var m = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        var rc = new THREE.Raycaster();
        rc.setFromCamera(m, v.camera);
        var hits = rc.intersectObjects(v.parts.filter(function (p) { return p.visible && p.material.opacity > 0.5; }), false);
        return hits.length ? hits[0].object : null;
    };
    var wirePointer = function (sh, v) {
        var cv = v.renderer.domElement, down = null, lastHover = 0;
        cv.addEventListener('pointerdown', function (ev) { down = { x: ev.clientX, y: ev.clientY, b: ev.button }; });
        cv.addEventListener('contextmenu', function (ev) {
            ev.preventDefault();
            var p = pick(v, ev);
            if (p) { p.visible = false; v.hidden = (v.hidden || 0) + 1; status(v, _t('숨김: ', 'Hidden: ') + p.userData.name + _t(' · 👁 로 다시 보이기', ' · 👁 to show')); render(v); }
        });
        cv.addEventListener('pointerup', function (ev) {
            if (!down || ev.button !== 0) { down = null; return; }
            var moved = Math.abs(ev.clientX - down.x) + Math.abs(ev.clientY - down.y) > 4;
            down = null;
            if (moved) return;
            var p = pick(v, ev);
            if (!p) return;
            if (ev.altKey) { p.visible = false; v.hidden = (v.hidden || 0) + 1; render(v); return; }
            clickPart(v.sheet || sh, v, p);
        });
        cv.addEventListener('pointermove', function (ev) {
            if (down) return;
            var now = Date.now();
            if (now - lastHover < C.hoverMs) return;
            lastHover = now;
            var p = pick(v, ev);
            if (p === v.hover) return;
            v.hover = p;
            var a = p && (v.sheet.parts || {})[p.userData.key];
            status(v, p ? (p.userData.trail || p.userData.name) + (a ? '  →  ' + a.code : '') : '');
            cv.style.cursor = p ? ((I().state || {}).armed ? 'crosshair' : 'pointer') : 'grab';
            refresh(v.sheet, v);
        });
    };
    var clickPart = function (sh, v, p) {
        var ii = I(), st = ii.state || {}, armed = st.armed || '';
        var d = ii.dataW ? ii.dataW() : null;
        var cur = d ? d.sheets.filter(function (s) { return s.id === sh.id; })[0] : sh;
        if (!cur) return;
        cur.parts = cur.parts || {};
        var k = p.userData.key, a = cur.parts[k];
        if (!armed) {
            if (a) { if (window.bomPlacementJump) window.bomPlacementJump(a.code); return; }
            _toast(p.userData.name + _t(' — 왼쪽 목록에서 BOM 부품을 고른 뒤 누르면 그 코드로 지정됩니다.', ' — pick a BOM item on the left, then click a part to assign.'), 'info', 3500);
            return;
        }
        if (a && a.code === armed) { delete cur.parts[k]; _toast(_t('지정 해제: ', 'Unassigned: ') + p.userData.name, 'info', 1500); }
        else {
            var L = ii.leftOf ? ii.leftOf(armed) : null;   // 수량만큼 이미 지정됐으면 더 안 받는다(js/94 와 같은 판정)
            if (L && L.it && !L.left) { _toast(ii.fullMsg(L), 'warning', 4000); st.armed = ''; if (ii.renderAll) ii.renderAll(); return; }
            if (a) _toast(_t(a.code + ' → ' + armed + ' 로 바꿨습니다.', 'Changed ' + a.code + ' → ' + armed), 'info', 2000);
            cur.parts[k] = { code: armed, name: p.userData.name };
            var it = (ii.level1 ? ii.level1() : []).filter(function (x) { return x.code === armed; })[0];
            var have = (ii.placedMap ? ii.placedMap() : {})[armed] || 0;
            if (it && ii.needOf && have >= ii.needOf(it)) st.armed = '';   // 수량만큼 지정하면 끝
        }
        if (ii.dirty) ii.dirty();
        if (ii.renderAll) ii.renderAll();
    };
    var btn = function (v, a) {
        if (a === 'cancel') { if (v.worker) { v.cancelled = true; v.worker.terminate(); v.worker = null; v.loading = false; setWait(v, _t('취소했습니다.', 'Cancelled.'), true); } return; }
        if (a === 'retry') { if (v.sheet) load(v.sheet, v); return; }
        if (a === 'install') { backendInstall(v); return; }
        if (!v.ready) return;
        if (a === 'ghost') { v.ghost = !v.ghost; refresh(v.sheet, v); return; }
        if (a === 'showall') { v.parts.forEach(function (p) { p.visible = true; }); v.hidden = 0; render(v); return; }
        if (a === 'shot') {
            v.renderer.render(v.scene, v.camera);
            v.renderer.domElement.toBlob(function (b) {
                if (!b) { _toast(_t('화면을 그림으로 만들지 못했습니다.', 'Could not capture.'), 'error'); return; }
                var f = new File([b], 'step_view_' + Date.now() + '.png', { type: 'image/png' });
                if (I().addFiles) I().addFiles([f], { from: (v.sheet && v.sheet.title) || 'STEP' });
            }, 'image/png');
            return;
        }
        view(v, a);
    };

    // ── js/94 이 부르는 입구 ─────────────────────────────────────────
    window._bp3dAttach = function (slot, sh) {
        var v = _views[sh.id];
        if (!v) {
            var host = document.createElement('div');
            host.className = 'b3-host';
            host.style.cssText = 'position:absolute; inset:0; overflow:hidden; background:#f4f6f8;';
            host.innerHTML = hostHtml();
            v = _views[sh.id] = { host: host, sheet: sh, parts: [] };
            // 🐞 [2026-12-04 사용자 신고 "3D 변환 도구 설치 누르면 아무 동작 없음"] 이 연결이 3D 를 그릴 때(build)만 붙어서
            //    그리기 전에 뜨는 버튼(설치·취소·다시 시도)은 죽어 있었다 — 보기를 만들 때 한 번만 붙인다(다시 그려도 겹치지 않게).
            (function (vv) {
                host.addEventListener('click', function (ev) {
                    var b = ev.target.closest('[data-b3]');
                    if (b) { ev.stopPropagation(); btn(vv, b.getAttribute('data-b3')); return; }
                    var l = ev.target.closest('[data-b3code]');
                    if (l) { ev.stopPropagation(); if (window.bomPlacementJump) window.bomPlacementJump(l.getAttribute('data-b3code')); }
                });
            })(v);
        }
        v.sheet = sh;
        slot.appendChild(v.host);
        if (!v.ready && !v.loading && !v.err) load(sh, v);
        else if (v.ready) { resize(v); refresh(sh, v); }
    };
    // 자료를 지우면 그 보기도 버린다(메모리)
    window._bp3dDrop = function (sheetId) {
        var v = _views[sheetId];
        if (!v) return;
        if (v.worker) v.worker.terminate();
        if (v.ro) v.ro.disconnect();
        if (v.parts) v.parts.forEach(function (p) { p.geometry.dispose(); p.material.dispose(); });
        if (v.controls) v.controls.dispose();
        if (v.renderer) { v.renderer.dispose(); if (v.renderer.forceContextLoss) v.renderer.forceContextLoss(); }
        delete _views[sheetId];
    };
    window._bp3dInternals = { views: _views, models: _models, loadThree: loadThree, config: C };
})();
