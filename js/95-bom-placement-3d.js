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
//   · Alt+클릭/오른쪽 클릭 = 그 부품 잠깐 숨기기(안쪽 부품을 누르려고), 🎨 미지정 = 코드 안 붙은 부품 주황 · ⊘ 배치 안 함(sheet.ignore).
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
        // 🎨 [2026-12-04 사용자 요청 "색이 다 똑같음 — 첨부처럼 외곽선 / 회색 계열, 선택하면 구분"] eDrawings 처럼
        baseColor: 0xd9dde2,         // 부품 기본(밝은 회색)
        assignedColor: 0xc5d0dc,     // 코드가 지정된 부품(살짝 푸른 회색 — 칩으로 구분하므로 튀지 않게)
        armedColor: 0x4cd137,        // 고른·찾는 부품(초록 — eDrawings 선택색)
        hoverColor: 0x9be89b,
        unassignedColor: 0xff922b,   // 🎨 [2026-12-07 사용자 요청 "반투명 말고 색으로"] 아직 코드 안 붙은 부품(주황)
        ignoreColor: 0xf1f3f5,       // ⊘ 배치 안 함으로 뺀 부품(아주 옅은 회색, 반투명)
        edgeColor: 0x3d4247,         // 외곽선
        edgeAngle: 25,               // 이 각도보다 꺾인 모서리만 선으로
        mixRadial: 0.8,
        animMixScale: 1.0,           //   🎬 혼합이 켜진 애니메이션 — 옆으로 날아오는 거리 = 혼합 분해 끝(막대 100%) × 이 값              // ✣ 혼합 분해 — 판과 나란한 방향으로 퍼지는 정도(사방 분해 대비 비율)
        explodeMax: 1.2,             // 분해 슬라이더 끝 = 중심에서 떨어진 거리의 1.2배 더
        axialGap: 0.6,               // ↕ 축 방향 분해 — 층 사이 간격(슬라이더 끝 = 모델 큰 변 × 이 값, 2026-12-07 "첨부만큼 더 넓게")
        axialLayerArea: 0.04,        //   층을 정하는 큰 부품 = 쌓인 면 넓이가 모델 면의 이 비율 이상(나사·보드는 가까운 층을 따라감)
        axialLayerTol: 0.02,
        axialSmallLift: 0.9,         //   층 판 바깥에 얹힌 작은 부품(보드·쉴드·나사)은 층 사이(이 비율 안)에 줄 세운다 — 판에서 먼 면이 가까운 것부터
                                     //   차례로(보드 → 그걸 덮는 쉴드), 한 줄이면 0.45(2026-12-07 "BD 류는 분해되지 않았음" → 2차 "BD 분리 안되는데")         //   중심이 그 층 첫 부품에서 모델 두께의 이 비율 안이면 같은 층(줄줄이 이어 묶지 않는다)
        axialInnerStep: 0.5,         //   ↕ 다른 상자(쉴드 커버) 안에 든 층 ↔ 그 상자가 아닌 이웃 층 사이 간격 비율(2026-12-07 "BD 와 베이스 사이 간격도 줄여줘")
        axialMaxTotal: 2.0,          //   층이 많으면 처음~끝 전체 폭을 모델 큰 변 × 이 값 안으로(간격을 줄인다)
        chipGap: 26,                 // 칩을 모델 바깥 테두리에서 띄우는 거리(px)
        maxLeaders: 40,              // 칩 하나에서 그을 지시선 상한
        harnessColor: 0x8d959e,      // 🔌 하네스(케이블) 색 — 부품보다 조금 진한 회색(사용자 요청), 고르면 초록
        harnessRadius: 0.002,        // 굵기 = 모델 크기 × 이 비율 (사용자 요청으로 0.004 → 절반)
        harnessRoute: 'elbow',       // 새 하네스 모양 — 'elbow'(PPT 꺾은선 연결선) / 'curve'(곡선)
        handleColor: 0xfcc419,       // 꺾은선 조절점(노란 점, PPT 연결선 노란 점과 같은 뜻) — 옆으로(가운데 다리)
        liftColor: 0xff922b,         // 🟠 높이 조절점(면에서 띄운 높이 — 위아래, 꺾이는 모서리)  [2026-12-07 "z축도 변경 가능하게"]
        runColor: 0x4dabf7,          // 🔵 길이 조절점(건너가는 쪽으로 더 가거나 덜 가기)
        handleScale: 2.6,            // 조절점 공 크기 = 하네스 굵기 × 이 값 — 하네스에 끼운 구슬처럼(2026-12-07 "3D 일체감")
        handleArrow: 1.9,            // 조절점 양쪽 화살(끌 수 있는 방향) 길이 = 공 반지름 × 이 값
        harnessClear: 0.03,          // 커넥터에서 바깥(부품 면에서 수직)으로 띄우는 기본 거리 = 모델 크기 × 이 비율
        maxLabels: 400,
        animSmall: 0.05,             // 🎬 조립 애니메이션 — 가장 큰 조각이 모델 큰 변 × 이 값보다 작으면 "작은 부품"(나사·너트, 빼기/함께/따로 선택)
        animDist: 0.35,              //   부품이 날아오는 거리 = 모델 큰 변 × 이 값(쌓인 축으로)
        animStepSec: 0.9,            //   한 단계 움직이는 시간(1× 기준)
        animPauseSec: 0.35,          //   연속 재생 때 단계 사이 쉼
        animHlColor: 0x1d5c24,       //   지금 단계 부품 강조(발광색)
        animStepSpeeds: [0.25, 0.5, 1, 2, 4],
        // 💬 자막 글자 크기·위치 고르기(모든 단계 자막에 같이) — 화면 px / 영상 배율(영상 높이 ÷ 24 기준)
        capSizes: [{ k: 's', ko: '작게', en: 'Small', px: 12, f: 0.75 }, { k: 'm', ko: '보통', en: 'Medium', px: 15, f: 1 }, { k: 'l', ko: '크게', en: 'Large', px: 20, f: 1.35 }, { k: 'xl', ko: '아주 크게', en: 'Extra large', px: 26, f: 1.8 }],
        capColors: { bg: '#212529', fg: '#ffffff' },
        capFadeSec: 0.3,             // 💬 자막이 서서히 나타나고 사라지는 시간(초) — 0 이면 바로 바뀜   // 💬 자막 기본 배경색·글자색
        capAlphas: [{ k: 0, ko: '배경 없음', en: 'No box' }, { k: 0.5, ko: '배경 연하게', en: 'Light box' }, { k: 0.8, ko: '배경 보통', en: 'Box' }, { k: 1, ko: '배경 꽉', en: 'Solid box' }],
        capPositions: [{ k: 'top', ko: '위', en: 'Top' }, { k: 'middle', ko: '가운데', en: 'Middle' }, { k: 'bottom', ko: '아래', en: 'Bottom' }],   //   단계별 속도 단추가 도는 값(누를 때마다 다음)
        animSeqSec: 0.45,            //   ⋯ 차례로 단계 — 부품 하나당 시간(1× 기준)
        animSeqOverlap: 0.6,         //   차례로 들어올 때 앞 부품과 겹치는 정도(0 = 하나가 앉은 뒤 다음)
        recFps: 30,                  // ⏺ 영상 저장 — 초당 장면 수
        recBps: 8000000,             //   화질(비트/초)
        recHeadSec: 0.6,             //   시작 전·끝난 뒤 멈춰 있는 시간
        recTypes: ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'],   // 되는 것 중 첫째(크롬 신판은 mp4)
        cacheVer: 1,                 // 저장본 형식 — 읽는 방식이 바뀌면 올린다(옛 저장본은 무시하고 다시 읽는다)
        cacheSuffix: '.mesh.gz',     // 원본 옆에 '<원본이름>.mesh.gz'
        backend: 'http://127.0.0.1:5000',
        backendMinMB: 40,            // 이보다 큰 STEP 은 백엔드(64비트 OpenCascade)로 먼저 변환 — 브라우저 엔진은 118MB 에서 형상 0 이었다
        backendPollMs: 2000,
        hoverMs: 120
    };
    var I = function () { return window._bomPlacementInternals || {}; };
    // ⚠️ [2026-12-04 사용자 신고 "끌어서 분해가 자꾸 풀린다"] 저장·되돌리기 등으로 데이터가 새 객체로 바뀌면 보기가 들고 있던
    //    v.sheet 는 옛 객체 — 거기에 적은 옮김·하네스·이름은 저장되지 않고 다음 그리기에서 사라졌다. 고치기 전에 지금 데이터로 맞춘다.
    var live = function (v) {
        var d = I().data ? I().data() : null;
        if (!d || !v || !v.sheet) return v && v.sheet;
        var s0 = d.sheets.filter(function (x) { return x.id === v.sheet.id; })[0];
        if (s0 && s0 !== v.sheet) v.sheet = s0;
        return v.sheet;
    };

    // ── 라이브러리 ──────────────────────────────────────────────────
    var _threeP = null;
    var loadThree = function () {
        if (!_threeP) {
            _threeP = Promise.all([import(C.three), import(C.orbit)]).then(function (m) { return { THREE: m[0], OrbitControls: m[1].OrbitControls }; })
                .catch(function (e) { _threeP = null; throw new Error(_t('3D 화면 라이브러리(three.js)를 받지 못했습니다 — 인터넷 연결 확인', 'Could not load three.js') + ' (' + (e && e.message || e) + ')'); });
        }
        return _threeP;
    };
    // 🔄 끝없이 도는 회전 (2026-12-15 사용자 신고 "360도 이상으로 돌아가지 않음") — OrbitControls 는 위아래 각도를 0~180° 로 묶어 맨 위·맨 아래에서 멈춘다.
    //    회전만 우리가 한다(이동·휠 확대·두 손가락은 OrbitControls 그대로). 꼭대기를 넘으면 camera.up 을 뒤집어 화면이 뚝 돌지 않고 이어진다. js/115 보드 3D 도 쓴다.
    //    보기 단추(정면·위…)는 controls.upright() 로 바로 세운 뒤 자리를 잡는다.
    window._orbitFree = function (THREE, controls, camera, dom) {
        var up0 = camera.up.clone().normalize(), n = 0, s = null;
        controls.enableRotate = false;
        controls.upright = function () { camera.up.copy(up0); };
        dom.addEventListener('pointerdown', function (ev) {
            n++; s = n === 1 && ev.button === 0 && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey ? { id: ev.pointerId, x: ev.clientX, y: ev.clientY, f: camera.up.dot(up0) < 0 ? -1 : 1 } : null;
        });
        var end = function () { n = Math.max(0, n - 1); s = null; };
        dom.addEventListener('pointerup', end); dom.addEventListener('pointercancel', end);
        dom.addEventListener('pointermove', function (ev) {
            if (!s || ev.pointerId !== s.id || !controls.enabled) return;   // enabled=false: 부품·하네스 조절점을 끄는 중
            if (ev.pointerType === 'mouse' && !(ev.buttons & 1)) { end(); return; }
            var k = 2 * Math.PI / Math.max(1, dom.clientHeight), dx = (ev.clientX - s.x) * k, dy = (ev.clientY - s.y) * k; if (!dx && !dy) return;
            s.x = ev.clientX; s.y = ev.clientY;
            var off = camera.position.clone().sub(controls.target), right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
            right.addScaledVector(up0, -right.dot(up0)).normalize();
            off.applyAxisAngle(up0, -dx * s.f); right.applyAxisAngle(up0, -dx * s.f);   // 좌우 — 뒤집혀 있어도 끄는 쪽으로 돈다(끄는 동안은 방향을 안 바꾼다)
            off.applyAxisAngle(right, -dy);
            var side = new THREE.Vector3().crossVectors(camera.up, off).dot(right), eps = off.length() * 1e-3;
            if (Math.abs(side) < eps) { off.applyAxisAngle(right, (dy > 0 ? -1 : 1) * 2e-3); side = new THREE.Vector3().crossVectors(camera.up, off).dot(right); }   // 딱 꼭대기면 방향이 정해지지 않는다 — 조금 넘긴다
            if (side < 0) camera.up.negate();
            camera.position.copy(controls.target).add(off); controls.update();
        });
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
        '      var f = (m.brep_faces || []).map(function (b) { return [b.first, b.last, b.color || m.color || null]; });',
        '      return { name: m.name || "", color: m.color || null, pos: p, nrm: n, idx: i, faces: f.some(function (b) { return String(b[2]) !== String(f[0][2]); }) ? f : null };',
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
        var head = { v: C.cacheVer, srcSize: srcSize, ms: model.ms, root: model.root, x: model.x,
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
        return { root: head.root, meshes: meshes, ms: head.ms, x: head.x, fromCache: true };
    };
    var _cacheWhy = '';   // 저장본을 못 쓴 이유(백엔드 변환 뒤 실패를 사람에게 말하려고)
    var loadCache = async function (sh) {
        _cacheWhy = '';
        if (!window.DecompressionStream) { _cacheWhy = _t('이 브라우저는 압축 풀기를 지원하지 않습니다', 'no DecompressionStream'); return null; }
        try {
            var r = await fetch(I().fileUrl(cacheFile(sh.file)) + (sh.file.at ? '&_cb=' + encodeURIComponent(sh.file.at) : ''));   // at = 회로뷰어가 다시 올린 보드 3D(js/144)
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
    window._bp3dParse = function (buf, iges) { return parse({}, buf, iges).then(function (d) { return window._pcbFaceSplit ? window._pcbFaceSplit(d) : d; }); };   // 부품 3D 등록(js/124) 이 같은 읽기 엔진을 쓴다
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
            + B('fit', _t('맞춤', 'Fit')) + [['front', '전면', 'Front'], ['back', '후면', 'Back'], ['top', '위', 'Top'], ['bottom', '아래', 'Bottom'], ['left', '왼쪽', 'Left'], ['right', '오른쪽', 'Right']].map(function (d) { return B(d[0], _t(d[1], d[2])); }).join('') + B('iso', _t('등각', 'Iso'))
            + (window._b3t ? window._b3t.barHtml(B) : '')   // 🎥 보기 · ✂ 단면 · 📏 재기(js/137)
            + B('ghost', '🎨 ' + _t('미지정', 'Unassigned'), _t('코드가 아직 안 붙은 부품을 주황으로 — ⊘ 배치 안 함으로 뺀 부품은 옅게', 'Color unassigned parts orange; excluded parts faded')) + B('showall', '👁', _t('숨긴 부품 모두 보이기', 'Show hidden parts'))
            + B('edges', _t('외곽선', 'Edges'), _t('외곽선 보이기/숨기기', 'Toggle edges'))
            + '<span title="' + _esc(_t('분해 — 부품을 중심에서 바깥으로 벌린다', 'Explode')) + '" style="display:inline-flex; align-items:center; gap:4px; background:#fff; border:1px solid #cfd8e3; border-radius:6px; padding:0 6px; height:22px; font-size:11.5px; color:#555;">'
            + _esc(_t('분해', 'Explode')) + ' <input data-b3ex type="range" min="0" max="100" value="0" style="width:90px; height:14px; margin:0;"></span>'
            + B('axial', '↕ ' + _t('축 방향', 'Axial'), _t('축 방향 분해 — 사방으로 흩지 않고 부품이 쌓인 방향(모델의 가장 얇은 축)으로만 층층이 벌린다', 'Axial explode — separate parts only along the stacking (thinnest) axis'))
            + B('mix', '✣ ' + _t('혼합', 'Mix'), _t('축 방향 + 사방 — 층은 쌓인 축으로 벌리고, 판과 나란한 방향으로도 바깥으로 퍼뜨린다(분해 막대로 크기)', 'Axial + radial explode'))
            + B('drag', '✋ ' + _t('끌어서 분해', 'Drag apart'), _t('켜면 부품을 끌어 옮길 수 있습니다 — 부품을 한 번 눌러 고른(초록) 뒤 끌기, 그 밖을 끌면 돌리기 · 옮긴 자리는 저장', 'Click a part to select, then drag it (saved); drag elsewhere to rotate'))
            + B('reset', '↺ ' + _t('조립', 'Assemble'), _t('분해·옮긴 자리를 모두 원래대로', 'Reset explode and moves'))
            + B('harness', '🔌 ' + _t('하네스', 'Harness'), _t('커넥터를 차례로 눌러 하네스(케이블)를 그린다 — 중간 경유점도 누르기 · 더블클릭/Enter/다시 누르기 = 완료 · Backspace 한 점 취소 · Esc 취소', 'Click connectors to draw a harness'))
            + B('hshow', _t('하네스 보기', 'Show harness'), _t('그린 하네스를 보이기/감추기 — 감추면 하네스 코드 칩도 같이 숨는다', 'Show/hide harnesses'))
            + B('hroute', '⌐ ' + _t('꺾은선', 'Elbow'), _t('고른 하네스를 꺾은선 ↔ 곡선으로 — 꺾은선은 노란 점을 끌어 꺾이는 자리를 옮긴다(부품을 돌아가게)', 'Toggle selected harness elbow/curve'))
            + B('tree', '🔍 ' + _t('부품 목록', 'Parts'), _t('부품 이름으로 찾아 고르기 — 안쪽에 가려 누를 수 없는 부품(보드 등)도', 'Find parts by name — even hidden inside'))
            + B('anim', '🎬 ' + _t('조립 순서', 'Assembly'), _t('조립 순서 애니메이션 — 축 방향 층 순서로 하나씩 들어와 앉는다 · 정방향/역방향 · 한 단계씩 · 연속 · 작은 부품 빼기', 'Assembly sequence animation'))
            + B('shot', '📸 ' + _t('도면으로', 'To drawing'), _t('지금 화면을 2D 도면으로 등록(그 위에 지시선 핀)', 'Save this view as a 2D drawing'))
            + (window._bpChipBtnHtml ? window._bpChipBtnHtml() : '') + '</span>' + (window._b3t ? window._b3t.panelHtml() : '') + '</div>'
            + '<div class="b3-tree" style="display:none; position:absolute; left:8px; top:40px; bottom:30px; width:300px; z-index:5; background:#fff; border:1px solid #cfd8e3; border-radius:8px; box-shadow:0 4px 14px rgba(0,0,0,.15); flex-direction:column; overflow:hidden;">'
            + '<div style="display:flex; gap:4px; padding:6px; border-bottom:1px solid #e3e8ee;"><input data-b3tq placeholder="' + _esc(_t('부품 이름·코드 찾기 (예: ADB)', 'Find part (e.g. ADB)')) + '" style="flex:1; min-width:0; height:24px; border:1px solid #cfd8e3; border-radius:6px; padding:0 8px; font-size:12px;">'
            + '<button data-b3="tree" title="' + _esc(_t('닫기', 'Close')) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle() : '') + '">✕</button></div>'
            + '<div class="b3-tree-list" style="flex:1; min-height:0; overflow-y:auto; font-size:12px;"></div>'
            + '<div style="padding:5px 8px; border-top:1px solid #e3e8ee; font-size:11px; color:#888;">' + _esc(_t('누르면 고르기(초록·나머지 반투명) → 왼쪽 BOM 목록을 누르면 그 코드가 붙습니다', 'Click to select, then click a BOM item on the left')) + '</div></div>'
 + animBarHtml()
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

    // ✂ [2026-12-07 사용자 요청 "묶여있는 아이템을 분리 못해?"] 부품 묶음 = 이름에 BOM 코드가 든 가장 가까운 노드(하위 조립품 통째).
    //    sheet.split[묶음 id] 이면 그 묶음을 풀어 한 단계 아래 노드(자식 조립품·부품)마다 따로 — 3D 를 다시 읽지 않고 묶음만 다시 계산.
    var groupIdOf = function (sh, p) {
        var u = p.userData, ch = u.chain || [], sp = (sh && sh.split) || {};
        if (u.mcode) return { id: u.key, code: u.mcode };
        if (!ch.length) return { id: u.key, code: '' };
        var cur = ch.length - 1;   // 코드 노드가 없으면 그 메시의 노드(실측: 패널 모듈 노드 하나에 메시 68개가 바로 들어 있다)
        for (var i = ch.length - 1; i >= 0; i--) if (ch[i].c) { cur = i; break; }
        while (sp[ch[cur].p]) {   // 풀린 묶음 — 한 단계 아래 노드로, 그 노드 자체를 풀었으면 메시마다
            if (cur === ch.length - 1) return { id: u.key, code: '' };
            cur++;
        }
        return { id: ch[cur].p, code: ch[cur].c || '' };
    };
    var regroupCalc = function (sh, v) {
        v.splitSig = JSON.stringify(Object.keys((sh && sh.split) || {}).sort());   // Ctrl+Z/Y 로 split 이 바뀌었는지 보는 서명
        v.groups = {};
        v.parts.forEach(function (p) {
            if (p.userData.chain) { var g = groupIdOf(sh, p); p.userData.grp = g.id; p.userData.grpCode = g.code; }
            (v.groups[p.userData.grp] = v.groups[p.userData.grp] || []).push(p);
        });
    };
    var groupGeom = function (v) {
        var THREE = v.THREE, mc0 = v.box.getCenter(new THREE.Vector3());
        v.grpDir = {}; v.grpSize = {}; v.grpFoot = {};
        Object.keys(v.groups).forEach(function (gid) {
            var gb = new THREE.Box3();
            v.groups[gid].forEach(function (p) { gb.union(p.geometry.boundingBox); });
            v.grpDir[gid] = gb.getCenter(new THREE.Vector3()).sub(mc0);
            v.grpSize[gid] = gb.getSize(new THREE.Vector3());
            // 가장 큰 단일 부품의 크기(세 축) — 흩어진 너트 묶음은 테두리만 넓고 실제 판이 아니다(축 방향 분해의 "큰 판" 판정용)
            v.grpFoot[gid] = v.groups[gid].map(function (p) { return p.geometry.boundingBox.getSize(new THREE.Vector3()); });
        });
        v.axLayers = null;
    };
    // 묶음 풀기(on) / 다시 묶기 — 풀린 묶음에 붙어 있던 코드 지정은 지운다(하위 부품에 새로 붙여야 하므로)
    var splitGroup = function (v, g, on) {
        var ii = I(), d = ii.dataW ? ii.dataW() : null, cur = d ? d.sheets.filter(function (s2) { return s2.id === v.sheet.id; })[0] : v.sheet;
        if (!cur) return;
        cur.split = cur.split || {};
        var target = g;
        if (!on) {   // 다시 묶기 — 이 부품이 들어 있던 가장 가까운 풀린 묶음
            var p0 = (v.groups[g] || [])[0], ch = (p0 && p0.userData.chain) || [];
            target = '';
            for (var i = ch.length - 1; i >= 0; i--) if (cur.split[ch[i].p]) { target = ch[i].p; break; }
            if (!target) { _toast(_t('풀어 둔 묶음이 아닙니다.', 'Not a split group.'), 'info', 2000); return; }
            delete cur.split[target];
        } else cur.split[target] = true;
        cur.parts = cur.parts || {};
        var nDel = 0, gone = {};
        Object.keys(cur.parts).forEach(function (k) {
            var a = cur.parts[k];
            if (a && (a.inst === target || (!on && v.byKey[k] && (v.byKey[k].userData.chain || []).some(function (c) { return c.p === target; })))) { gone[a.inst] = 1; delete cur.parts[k]; }
        });
        nDel = Object.keys(gone).length;
        v.sheet = cur; v.sel = '';
        regroupCalc(cur, v); groupGeom(v);
        if (on) autoAssign(cur, v);
        if (v.anim) animRebuild(v);
        applyPos(cur, v);
        if (ii.dirty) ii.dirty();
        var n = on ? Object.keys(v.groups).filter(function (x) { return (v.groups[x] || []).some(function (p) { return (p.userData.chain || []).some(function (c) { return c.p === target; }); }); }).length : 1;
        _toast(on ? _t('묶음을 ' + n + '개 부품으로 풀었습니다', 'Split into ' + n + ' parts') + (nDel ? _t(' — 묶음에 붙어 있던 코드 지정은 지웠습니다(하위 부품에 다시 붙이세요)', ' — group assignment cleared') : '')
            : _t('다시 한 부품으로 묶었습니다', 'Grouped again') + (nDel ? _t(' — 하위 부품 코드 지정은 지웠습니다', '') : ''), 'success', 4000);
        if (ii.renderAll) ii.renderAll();
        treeRender(v); refresh(cur, v);
    };
    var build = function (sh, v, lib, model) {
        var THREE = lib.THREE;
        v.THREE = THREE;
        var w = Math.max(10, v.host.clientWidth), h = Math.max(10, v.host.clientHeight);
        var renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true, stencil: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
        renderer.setSize(w, h);
        renderer.setClearColor(0x000000, 0);   // 배경은 보기 상자의 그라디언트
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
        // 🧩 부품(인스턴스) 단위 = 이름에 6자리 코드가 든 가장 가까운 노드. 없으면 그 메시의 노드.
        //    STEP 하위 조립품(예: BASE 안 PEM 너트)은 그 조립품 하나로 센다 — 전엔 메시마다 세어 '30/1' 이 됐다.
        //    ⚠️ BOM 1레벨에 있는 코드만 — 최상위 이름 'LNW S32 … 261204'(날짜)의 숫자를 코드로 보면 모델 전체가 한 부품이 됐다(실측)
        var bomCodes = {};
        (I().level1 ? I().level1() : []).forEach(function (it) { bomCodes[it.code] = 1; });
        var codeIn = function (s) {
            var re = /(^|[^0-9])([0-9]{6})(?![0-9])/g, m;
            while ((m = re.exec(String(s || '')))) if (bomCodes[m[2]]) return m[2];
            return '';
        };
        v.codeIn = codeIn;
        var walk = function (node, path, names, grp, chain) {
            var nm = node.name || '';
            var trail = nm ? names.concat(nm) : names;
            var nc = codeIn(nm);
            if (nc) grp = { id: path, code: nc };
            chain = (chain || []).concat([{ p: path, c: nc }]);   // ✂ 묶음 풀기용 — 뿌리에서 이 노드까지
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
                var mc = codeIn(m.name);
                var g0 = mc ? { id: key, code: mc } : (grp || { id: path, code: '' });   // 코드가 없으면 그 부품 자기 노드 하나
                obj.userData = { key: key, name: m.name || nm || ('#' + mi), trail: trail.join(' ▸ '), base: new THREE.Color(C.baseColor), grp: g0.id, grpCode: g0.code, chain: chain, mcode: mc };
                if (model.x && model.x.board) obj.userData.own = base.getHex();   // 🔌 회로뷰어 보드 — 제 색 그대로
                group.add(obj);
                parts.push(obj);
            });
            (node.children || []).forEach(function (c, i) { walk(c, path + '.' + i, trail, grp, chain); });
        };
        walk(model.root || { meshes: [], children: [] }, '0', [], null, []);
        v.renderer = renderer; v.scene = scene; v.camera = camera; v.group = group; v.parts = parts; v.byKey = {};
        v.hGroup = new THREE.Group(); scene.add(v.hGroup);
        parts.forEach(function (p) { v.byKey[p.userData.key] = p; });
        regroupCalc(sh, v);
        var controls = new lib.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = false;
        controls.zoomToCursor = true;   // 휠 = 커서 자리로 확대(2D 도면과 같게)
        controls.addEventListener('change', function () { render(v); });
        v.redraw = function () { render(v); };   // js/137 이 부른다
        v.bdRefresh = function () { groupGeom(v); buildEdges(v); applyPos(v.sheet, v); refresh(v.sheet, v); };   // js/144 가 모양을 바꾼 뒤
        window._orbitFree(THREE, controls, camera, renderer.domElement);
        v.controls = controls;
        var box = new THREE.Box3().setFromObject(group);
        v.box = box;
        groupGeom(v);
        v.axLayers = null;
        v.explode = 0;
        migrateAuto(sh, v);
        autoAssign(sh, v);
        applyPos(sh, v);
        buildEdges(v);
        paintToggles(v);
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
        var seen = {};
        v.parts.forEach(function (p) {
            if (sh.parts[p.userData.key]) return;
            if ((sh.noAuto || {})[p.userData.grp] || (sh.noAuto || {})[p.userData.key]) return;   // 🗑️ 사람이 지정을 지운 부품은 다시 안 붙인다(js/94 codeDelInSheet)
            var nm2 = (sh.names || {})[p.userData.grp];
            var c = (nm2 && v.codeIn ? v.codeIn(nm2) : '') || p.userData.grpCode;
            if (!c || !codes[c]) return;
            sh.parts[p.userData.key] = { code: c, name: p.userData.name, auto: true, inst: p.userData.grp };
            if (!seen[p.userData.grp]) { seen[p.userData.grp] = 1; n++; }
        });
        if (n) {
            if (I().dirty) I().dirty();
            _toast(_t('부품 이름의 코드로 ' + n + '개를 자동 지정했습니다.', n + ' part(s) auto-assigned from names.'), 'success');
            if (I().renderLeft) I().renderLeft();
        }
    };

    // 예전 자동 지정(메시마다 1개로 세던 것, inst 없음)은 지우고 부품 단위로 다시 — 사람이 지정한 것은 그대로
    var migrateAuto = function (sh, v) {
        var parts = sh.parts || {}, n = 0;
        Object.keys(parts).forEach(function (k) { if (parts[k].auto && !parts[k].inst) { delete parts[k]; n++; } });
        if (n && I().dirty) I().dirty();
    };
    // 분해·끌어 옮긴 자리 반영 — 자리 = 분해(방향 × 비율) + 사람이 옮긴 만큼(sheet.moves, 저장)
    var applyPos = function (sh, v) {
        if (v.anim) { animPose(v); return; }   // 🎬 조립 애니메이션 중엔 애니메이션이 자리를 정한다
        var mv = (sh && sh.moves) || {}, f = v.explode * C.explodeMax;
        // ↕ [2026-12-07 사용자 요청 "사방이 아니라 수직 방향으로 분해"] 축 방향 분해 — 쌓인 방향(가장 얇은 축) 성분만, 순서는 그대로 두고 키운다
        //    [같은 날 2차 "첨부 정도는 벌어져야"] 원래 자리 차이에 비례하면 얇게 겹친 판들이 거의 안 벌어진다 →
        //    큰 판을 층으로 묶어 층마다 같은 간격으로(axialLayout), 작은 부품은 가장 가까운 층을 따라간다.
        var L = v.axial && v.box ? axialLayout(v) : null;
        Object.keys(v.groups).forEach(function (gid) {
            var d = v.grpDir[gid], m = mv[gid] || [0, 0, 0];
            if (L) {
                var dd = [0, 0, 0]; dd[L.ax] = L.off[gid] * v.explode;
                // ✣ 혼합 [2026-12-08 사용자 요청 "축 방향 혼합(사방) 분해"] — 층은 쌓인 축으로 벌리고, 판과 나란한 두 방향으로도 중심에서 바깥으로 퍼뜨린다
                if (v.mix) { var dv = [d.x, d.y, d.z]; [0, 1, 2].forEach(function (k) { if (k !== L.ax) dd[k] = dv[k] * f * C.mixRadial; }); }
                d = { x: dd[0], y: dd[1], z: dd[2] };
            }
            else d = { x: d.x * f, y: d.y * f, z: d.z * f };
            v.groups[gid].forEach(function (p) { p.position.set(d.x + m[0], d.y + m[1], d.z + m[2]); });
        });
        buildHarness(v);
        render(v);
    };
    // ↕ 층 나누기 — 한 번 계산해 둔다(v.axLayers). off[gid] = 슬라이더 끝(1)에서 그 부품이 쌓인 축으로 움직일 거리
    var axialLayout = function (v) {
        if (v.axLayers) return v.axLayers;
        var bs = v.box.getSize(new v.THREE.Vector3()), arr = [bs.x, bs.y, bs.z], ax = arr.indexOf(Math.min.apply(null, arr));
        var o = [0, 1, 2].filter(function (i) { return i !== ax; }), face = Math.max(1e-9, arr[o[0]] * arr[o[1]]);
        var gids = Object.keys(v.groups), cOf = function (g) { return v.grpDir[g].getComponent(ax); };
        // 큰 판 = 그 묶음 안 가장 큰 단일 부품의 넓이로 판정. 🐞 [2026-12-07 실측 S32] "132464 BASE" 아래 흩어진 작은 너트 묶음이
        //   테두리만 판만큼 넓어 큰 판으로 잡혀 가짜 층(너트 줄)이 생겼다
        var footOf = function (g) {
            var fs = v.grpFoot && v.grpFoot[g], s = v.grpSize[g];
            if (!fs || !fs.length) return s ? s.getComponent(o[0]) * s.getComponent(o[1]) : 0;
            return Math.max.apply(null, fs.map(function (q) { return q.getComponent(o[0]) * q.getComponent(o[1]); }));
        };
        var big = gids.filter(function (g) { return v.grpSize[g] && footOf(g) >= face * C.axialLayerArea; });
        var tol = arr[ax] * C.axialLayerTol, thk = function (g) { return v.grpSize[g].getComponent(ax); };
        var lo = function (g) { return cOf(g) - thk(g) / 2; }, hi = function (g) { return cOf(g) + thk(g) / 2; };
        // 층 = 중심이 가깝고(tol) 두께도 비슷한 판 묶음. 🐞 [2026-12-07 실측 S32 MVD] 쉴드 커버(두께 36)와 그 안의 ADB 보드(15)가
        //   중심 0.4mm 차이로 한 층이 돼 같이 움직였다 → 두께가 다르면 다른 층, 중심이 같은 묶음 안에선 두꺼운(감싸는) 쪽을 바깥으로.
        var layersOf = function (list) {
            var gs = list.slice().sort(function (a, b) { return cOf(a) - cOf(b); }), clusters = [], out = [];
            gs.forEach(function (g) { var last = clusters[clusters.length - 1]; if (last && cOf(g) - cOf(last[0]) <= tol) last.push(g); else clusters.push([g]); });
            clusters.forEach(function (cl) {
                var subs = [];
                cl.slice().sort(function (a, b) { return thk(a) - thk(b); }).forEach(function (g) {
                    var s2 = subs[subs.length - 1];
                    if (s2 && thk(g) - thk(s2[0]) <= Math.max(tol, thk(s2[0]) * 0.25)) s2.push(g); else subs.push([g]);
                });
                var cc = cl.reduce(function (a, g) { return a + cOf(g); }, 0) / cl.length;
                if (cc < 0) subs.reverse();   // 모델 중심보다 뒤쪽이면 두꺼운 것이 더 뒤(바깥)
                subs.forEach(function (m) { out.push(m); });
            });
            return out;
        };
        var layers = layersOf(big), byBig = true;
        if (layers.length < 2) { layers = layersOf(gids); byBig = false; }   // 큰 판이 한 층뿐이면(패널 모듈 등) 모든 부품으로
        var layerOf = {}, span = layers.map(function (m, li) {
            var sp = { lo: Infinity, hi: -Infinity, c: 0 };
            m.forEach(function (g) { layerOf[g] = li; sp.lo = Math.min(sp.lo, lo(g)); sp.hi = Math.max(sp.hi, hi(g)); sp.c += cOf(g) / m.length; });
            return sp;
        });
        var lc = span.map(function (sp) { return sp.c; }), Mx = Math.max.apply(null, arr);
        // 층 사이 간격(층 간격 단위) — 다른 층 상자 안에 통째로 든 층(커버 안 BD)은 그 상자가 아닌 쪽 이웃과 axialInnerStep 만큼만
        var encl = span.map(function (sp, i) {
            for (var j = 0; j < span.length; j++) if (j !== i && span[j].hi - span[j].lo > sp.hi - sp.lo && sp.lo >= span[j].lo - tol && sp.hi <= span[j].hi + tol) return j;
            return -1;
        });
        var pos = [0];
        for (var li = 1; li < lc.length; li++) {
            var a0 = li - 1, a1 = li, inner = (encl[a0] >= 0 && encl[a0] !== a1) || (encl[a1] >= 0 && encl[a1] !== a0);
            pos.push(pos[li - 1] + (byBig && inner ? C.axialInnerStep : 1));
        }
        var tot = pos[pos.length - 1], gap = Math.min(Mx * C.axialGap, tot > 0 ? Mx * C.axialMaxTotal / tot : Infinity), mid = tot / 2, off = {};
        // 작은 부품이 따라갈 층: 면이 맞닿은(같은 면·얹힌 면) 큰 판 중 가장 얇은 것 → 없으면 중심이 가장 가까운 층.
        //   (보드들이 ADB 와 같은 면(-2.0)에 붙어 있었는데 중심만 보면 쉴드 커버를 따라갔다)
        var bigSet = {};
        if (byBig) big.forEach(function (g) { bigSet[g] = 1; });
        var near = function (g) {
            if (layerOf[g] != null) return layerOf[g];
            var c = cOf(g), bi = 0; lc.forEach(function (x, i) { if (Math.abs(x - c) < Math.abs(lc[bi] - c)) bi = i; });
            // 가장 가까운 층이 이 부품을 통째로 감싸는 두꺼운 상자(쉴드 커버 등)일 때만 — 그 안에서 면이 맞닿은 더 얇은 판을 따라간다
            var sp = span[bi];
            if (!byBig || !(sp.hi - sp.lo > 2 * thk(g) && lo(g) >= sp.lo - tol && hi(g) <= sp.hi + tol)) return bi;
            var best = null;
            big.forEach(function (b) {
                if (thk(b) >= sp.hi - sp.lo) return;
                if (lo(b) < sp.lo - tol || hi(b) > sp.hi + tol) return;   // 그 상자 안에 든 판만 — 상자 밖 판(ADB)을 나사가 따라가 층 사이에 떠 있었다(실측 104438)
                var touch = [lo(g) - lo(b), hi(g) - hi(b), lo(g) - hi(b), hi(g) - lo(b)].some(function (x) { return Math.abs(x) <= tol; });
                if (touch && (best === null || thk(b) < thk(best))) best = b;
            });
            return best !== null ? layerOf[best] : bi;
        };
        // 판 바깥 작은 부품: 층·쪽마다 "판에서 먼 면까지 거리"로 줄을 나눈다 — 쉴드가 보드를 감싸 중심이 같아도
        //   쉴드의 먼 면이 더 멀어서 보드 다음 줄로 간다
        var lifted = {}, lay = {}, base = {};   // '층|쪽' → [{g, d}] · 부품 → 층 · 층 → 기본 거리(🎬 조립 단계용)
        gids.forEach(function (g) {
            var c = cOf(g), bi = near(g), sp = span[bi];
            off[g] = (pos[bi] - mid) * gap; lay[g] = bi; base[bi] = off[g];
            if (!byBig || bigSet[g] || !isFinite(sp.lo)) return;
            // 판 두께 밖에 통째로 있을 때만 띄운다 — 판을 뚫고 걸친 것(판에 박힌 너트 묶음)은 판과 같이
            var h = thk(g) / 2, sd = (c > sp.hi && lo(g) >= sp.hi - tol) ? 1 : ((c < sp.lo && hi(g) <= sp.lo + tol) ? -1 : 0);
            if (!sd) return;
            (lifted[bi + '|' + sd] = lifted[bi + '|' + sd] || []).push({ g: g, d: sd > 0 ? c + h - sp.hi : sp.lo - (c - h) });
        });
        Object.keys(lifted).forEach(function (k) {
            var sd = +k.split('|')[1], L = lifted[k].sort(function (a, b) { return a.d - b.d; }), rows = [];
            L.forEach(function (q) { var last = rows[rows.length - 1]; if (last && q.d - last.d0 <= tol) last.gs.push(q.g); else rows.push({ d0: q.d, gs: [q.g] }); });
            rows.forEach(function (r, i) { var f = (i + 1) / (rows.length + 1) * C.axialSmallLift; r.gs.forEach(function (g) { off[g] += sd * gap * f; }); });
        });
        v.axLayers = { ax: ax, off: off, n: lc.length, gap: gap, big: big.length, pos: pos, layer: lay, base: base };
        return v.axLayers;
    };
    // ── 🔌 하네스 (2026-12-04 사용자 요청 "커넥터를 클릭해서 HARNESS 연결을 만들고 코드를 배치") ──
    //   sheet.harness = [{ id, code, pts:[{ g:부품그룹, p:[x,y,z] (그 부품 기준 자리) }] }] — 점은 누른 부품에 붙어
    //   분해·끌어 옮겨도 따라간다. 하네스 하나 = 그 코드 1개(js/94 placedMap).
    var hWorld = function (v, q) {
        var THREE = v.THREE, g = (v.groups[q.g] || [])[0], o = g ? g.position : new THREE.Vector3();
        return new THREE.Vector3(q.p[0] + o.x, q.p[1] + o.y, q.p[2] + o.z);
    };
    var hRadius = function (v) { var sz = v.box.getSize(new v.THREE.Vector3()); return Math.max(sz.x, sz.y, sz.z) * C.harnessRadius; };
    var hTube = function (v, pts, color, data) {
        var THREE = v.THREE, R = hRadius(v), out = [];
        if (pts.length >= 2) {
            var curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
            var tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, pts.length * 20), R, 8, false),
                new THREE.MeshStandardMaterial({ color: color, metalness: 0.05, roughness: 0.6 }));
            tube.userData = Object.assign({ mid: curve.getPoint(0.5) }, data || {});
            out.push(tube);
        }
        pts.forEach(function (pt, i) {   // 커넥터(양 끝)는 큰 점, 경유점은 작은 점
            var end = i === 0 || i === pts.length - 1;
            var s2 = new THREE.Mesh(new THREE.SphereGeometry(R * (end ? 2.2 : 1.3), 12, 8), new THREE.MeshStandardMaterial({ color: color }));
            s2.position.copy(pt); s2.userData = Object.assign({}, data || {});
            out.push(s2);
        });
        return out;
    };
    // ⌐ [2026-12-04 사용자 요청 "PPT 꺾은선처럼 부품을 돌아서 연결, 노란 점으로 늘리고 줄이고"]
    //   두 점 P→Q 사이를 축에 나란한 선으로: 가장 많이 벌어진 축(a)을 따라 m 까지 → 나머지 두 축을 차례로 → Q.
    //   m = P_a + t·(Q_a−P_a), t 는 구간마다 h.mids[i](기본 0.5). t 가 0~1 밖이면 양 끝 바깥으로 돌아 나간다(PPT 와 같다).
    //   t 는 비율이라 분해·끌어 옮겨도 모양이 따라간다.
    // ⌐ 2차 [사용자 "BD 를 지나쳐 가지 말고 돌아서"] — 커넥터를 누를 때 그 면의 방향(n)을 같이 적어 두고,
    //   PPT 연결선이 상자 옆면에서 수직으로 나가듯 **면 바깥으로 먼저 나간 뒤** 건너가 내려온다.
    //   꺾이는 자리는 h.offs[i](P 기준 그 축으로 얼마나 나갔나, 모델 단위) — 두 커넥터가 같은 면에 있어도 정해진다.
    //   n 이 없는 옛 점은 가장 벌어진 축으로(1차 방식), 1차의 h.mids(비율)도 그대로 읽는다.
    var hAxisOf = function (n) { var ab = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])], a = ab.indexOf(Math.max.apply(null, ab)); return { a: a, s: n[a] >= 0 ? 1 : -1 }; };
    // ⌐ 3차 [사용자 "노란 점이 X·Y 가 아니라 Z 로 움직인다"] — 면 방향(n)이 있는 점은 PPT 처럼 **한 평면 안에서** 꺾는다:
    //   ① 면 바깥으로 띄운 높이 H 까지 올라가(H 는 자동 — 두 커넥터 중 더 바깥 + 띄움) ② 그 평면에서 PPT 꺾은선
    //   (옆으로 m 까지 → 길게 건너감 → 옆으로 Q 까지) ③ Q 로 내려온다. 노란 점은 ② 가운데 다리를 **평면 안에서 옆으로** 민다.
    //   m = P_r0 + h.io[i](없으면 가운데). 옆 방향 r0 = 평면 두 축 중 덜 벌어진 쪽 — 그래야 끌면 부품을 비켜 돌아간다.
    //   n 이 없는 옛 점은 2차까지의 방식(가장 벌어진 축, h.offs/h.mids).
    var hAxisOf = function (n) { var ab = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])], a = ab.indexOf(Math.max.apply(null, ab)); return { a: a, s: n[a] >= 0 ? 1 : -1 }; };
    var hElbow = function (v, h) {
        var THREE = v.THREE, W = h.pts.map(function (q) { return hWorld(v, q); }), path = [], handles = [];
        if (!W.length) return { path: path, handles: handles };
        var sz = v.box.getSize(new THREE.Vector3()), clr = Math.max(sz.x, sz.y, sz.z) * C.harnessClear;
        var add = function (c) { if (c.distanceTo(path[path.length - 1]) > 1e-9) path.push(c); };
        path.push(W[0].clone());
        for (var i = 0; i + 1 < W.length; i++) {
            var P = W[i], Q = W[i + 1], d = [Q.x - P.x, Q.y - P.y, Q.z - P.z], ab = [0, 1, 2].map(function (k) { return Math.abs(d[k]); });
            var nP = h.pts[i].n;
            if (nP) {
                var ax0 = hAxisOf(nP), a = ax0.a, sg = ax0.s;
                var pl = [0, 1, 2].filter(function (k) { return k !== a; }).sort(function (x, y) { return ab[x] - ab[y]; });   // pl[0] = 덜 벌어진 쪽(옆), pl[1] = 건너가는 쪽
                var r0 = pl[0], r1 = pl[1];
                var pa = P.getComponent(a), qa = Q.getComponent(a);
                var H0 = (qa - pa) * sg > clr * 2 ? qa : (sg > 0 ? Math.max(pa, qa) + clr : Math.min(pa, qa) - clr);
                // 🟠 높이(h.lift[i] = 자동 높이에서 더 띄운 만큼) · 🔵 길이(h.run[i] = 건너가는 쪽 끝을 Q 에서 더/덜 간 만큼) — 2026-12-07
                var H = H0 + ((h.lift && typeof h.lift[i] === 'number') ? h.lift[i] : 0);
                var p0 = P.getComponent(r0), q0 = Q.getComponent(r0), q1 = Q.getComponent(r1);
                var m = p0 + ((h.io && typeof h.io[i] === 'number') ? h.io[i] : (q0 - p0) / 2);
                var n1 = q1 + ((h.run && typeof h.run[i] === 'number') ? h.run[i] : 0);
                var L1 = P.clone(); L1.setComponent(a, H);
                var c1 = L1.clone(); c1.setComponent(r0, m);
                var c2 = c1.clone(); c2.setComponent(r1, n1);
                var c3 = c2.clone(); c3.setComponent(r0, q0);
                var c4 = c3.clone(); c4.setComponent(r1, q1);
                var Qa = Q.clone(); Qa.setComponent(a, H);   // Q 바로 위(띄운 높이)
                [L1, c1, c2, c3, c4, Qa, Q.clone()].forEach(add);
                handles.push({ i: i, pos: c1.clone().add(c2).multiplyScalar(0.5), axis: r0, pa: p0, m: m, field: 'io' });
                handles.push({ i: i, pos: L1.distanceTo(c1) > 1e-9 ? L1.clone().add(c1).multiplyScalar(0.5) : L1.clone(), axis: a, pa: H0, m: H, field: 'lift' });
                handles.push({ i: i, pos: c2.distanceTo(c3) > 1e-9 ? c2.clone().add(c3).multiplyScalar(0.5) : c2.clone(), axis: r1, pa: q1, m: n1, field: 'run' });
                continue;
            }
            var a2 = ab.indexOf(Math.max.apply(null, ab));
            var rest = [0, 1, 2].filter(function (k) { return k !== a2; }).sort(function (x, y) { return ab[y] - ab[x]; });
            var pa2 = P.getComponent(a2), qa2 = Q.getComponent(a2), off;
            if (h.offs && typeof h.offs[i] === 'number') off = h.offs[i];
            else if (h.mids && typeof h.mids[i] === 'number') off = h.mids[i] * (qa2 - pa2);
            else off = (qa2 - pa2) / 2;
            var m2 = pa2 + off;
            var d1 = P.clone(); d1.setComponent(a2, m2);
            var d2 = d1.clone(); d2.setComponent(rest[0], Q.getComponent(rest[0]));
            var d3 = d2.clone(); d3.setComponent(rest[1], Q.getComponent(rest[1]));
            [d1, d2, d3, Q.clone()].forEach(add);
            var hp = d1.distanceTo(d2) > 1e-9 ? d1.clone().add(d2).multiplyScalar(0.5) : d1.clone().add(d3).multiplyScalar(0.5);
            handles.push({ i: i, pos: hp, axis: a2, pa: pa2, m: m2, field: 'offs' });
        }
        return { path: path, handles: handles };
    };
    var hPoly = function (v, pts, color, data) {   // 꺾은선 — 구간마다 원기둥 + 꺾이는 자리 공
        var THREE = v.THREE, R = hRadius(v), out = [], mat = function () { return new THREE.MeshStandardMaterial({ color: color, metalness: 0.05, roughness: 0.6 }); };
        var up = new THREE.Vector3(0, 1, 0), total = 0;
        for (var i = 0; i + 1 < pts.length; i++) total += pts[i].distanceTo(pts[i + 1]);
        var half = total / 2, run = 0, mid = pts[0] ? pts[0].clone() : new THREE.Vector3();
        for (var j = 0; j + 1 < pts.length; j++) {
            var A = pts[j], Bp = pts[j + 1], L = A.distanceTo(Bp);
            if (L < 1e-9) continue;
            if (run <= half && run + L >= half) mid = A.clone().lerp(Bp, (half - run) / L);
            run += L;
            var cyl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 8, 1), mat());
            cyl.position.copy(A).add(Bp).multiplyScalar(0.5);
            cyl.quaternion.setFromUnitVectors(up, Bp.clone().sub(A).normalize());
            cyl.userData = Object.assign({}, data || {});
            out.push(cyl);
        }
        pts.forEach(function (pt, k) {
            var end = k === 0 || k === pts.length - 1;
            var s2 = new THREE.Mesh(new THREE.SphereGeometry(R * (end ? 2.2 : 1.0), 12, 8), mat());
            s2.position.copy(pt); s2.userData = Object.assign({}, data || {});
            out.push(s2);
        });
        if (out.length) out[0].userData.mid = mid;   // 코드 칩 지시선이 닿는 자리
        return out;
    };
    var hIsElbow = function (h) { return (h.route || 'curve') === 'elbow'; };
    var buildHarness = function (v) {
        if (!v.hGroup) return;
        while (v.hGroup.children.length) { var c = v.hGroup.children.pop(); if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }
        var st = I().state || {}, armed = st.armed || '', hlc = st.hlCode || '';
        ((v.sheet && v.sheet.harness) || []).forEach(function (h) {
            var on = v.sel === 'h:' + h.id || (h.code && (h.code === armed || h.code === hlc)), col = on ? C.armedColor : C.harnessColor;
            if (!hIsElbow(h)) { hTube(v, h.pts.map(function (q) { return hWorld(v, q); }), col, { harness: h.id }).forEach(function (o) { v.hGroup.add(o); }); return; }
            var r0 = hElbow(v, h);
            hPoly(v, r0.path, col, { harness: h.id }).forEach(function (o) { v.hGroup.add(o); });
            if (v.sel === 'h:' + h.id) r0.handles.forEach(function (hd) {   // 고른 하네스에만 조절점(🟡 옆 · 🟠 높이 · 🔵 길이)
                // 🧊 [2026-12-07 사용자 요청 "노란 동그라미가 3D 일체감이 없다"] 납작한 단색(빛을 안 받고 늘 맨 위에 그림) →
                //    빛을 받는 구슬(하네스 위에 끼운 모양, 가려지면 가려짐) + 끌 수 있는 방향으로 작은 화살 둘
                var R = hRadius(v), THREE = v.THREE, rb = R * C.handleScale;
                var col = hd.field === 'lift' ? C.liftColor : (hd.field === 'run' ? C.runColor : C.handleColor);
                var ud = { hHandle: { id: h.id, i: hd.i, axis: hd.axis, pa: hd.pa, m: hd.m, field: hd.field } };
                var mat = function () { return new THREE.MeshStandardMaterial({ color: col, metalness: 0.25, roughness: 0.35, emissive: col, emissiveIntensity: 0.22 }); };
                var ball = new THREE.Mesh(new THREE.SphereGeometry(rb, 20, 14), mat());
                ball.position.copy(hd.pos); ball.userData = ud;
                v.hGroup.add(ball);
                var dir = new THREE.Vector3(); dir.setComponent(hd.axis, 1);
                [1, -1].forEach(function (sgn) {
                    var cone = new THREE.Mesh(new THREE.ConeGeometry(rb * 0.55, rb * C.handleArrow * 0.6, 12), mat());
                    var d = dir.clone().multiplyScalar(sgn);
                    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
                    cone.position.copy(hd.pos).add(d.multiplyScalar(rb * (1 + C.handleArrow * 0.45)));
                    cone.userData = { hHandle: ud.hHandle, arrow: true };
                    v.hGroup.add(cone);
                });
            });
        });
        if (v.hDraw && v.hDraw.pts.length) {   // 그리는 중 — 반투명 미리보기
            var dr0 = { pts: v.hDraw.pts, route: C.harnessRoute };
            (hIsElbow(dr0) ? hPoly(v, hElbow(v, dr0).path, C.armedColor, { preview: true }) : hTube(v, v.hDraw.pts.map(function (q) { return hWorld(v, q); }), C.armedColor, { preview: true })).forEach(function (o) {
                o.material.transparent = true; o.material.opacity = 0.7; v.hGroup.add(o);
            });
        }
    };
    var hPick = function (v, ev) {
        if (!v.hGroup || !v.hGroup.visible || !v.hGroup.children.length) return null;   // 감춘 하네스는 누르기 대상도 아니다
        var THREE = v.THREE, r = v.renderer.domElement.getBoundingClientRect();
        var rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), v.camera);
        var hits = rc.intersectObjects(v.hGroup.children.filter(function (o) { return o.userData.harness; }), false);
        return hits.length ? hits[0].object.userData.harness : null;
    };
    var hHandlePick = function (v, ev) {
        if (!v.hGroup || !v.hGroup.visible) return null;
        v.hGroup.updateMatrixWorld(true);   // 방금 만든 조절점은 다음 그리기 전엔 자리 행렬이 비어 있다
        var THREE = v.THREE, r = v.renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), v.camera);
        var hits = rc.intersectObjects(v.hGroup.children.filter(function (o) { return o.userData.hHandle; }), false);
        return hits.length ? hits[0].object : null;
    };
    // 마우스 광선과 조절점 축(직선) 사이 가장 가까운 점 → 그 축 좌표
    var hAxisAt = function (v, ev, origin, axis) {
        var THREE = v.THREE, r = v.renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), v.camera);
        var e = new THREE.Vector3(); e.setComponent(axis, 1);
        var d = rc.ray.direction, w0 = origin.clone().sub(rc.ray.origin), b = e.dot(d), den = 1 - b * b;
        if (den < 1e-4) return null;   // 축을 정면으로 보고 있다 — 끌 방향이 없다
        var sT = (b * d.dot(w0) - e.dot(w0)) / den;
        return origin.getComponent(axis) + sT;
    };
    var hFind = function (v, id) { return ((v.sheet && v.sheet.harness) || []).filter(function (h) { return h.id === id; })[0]; };
    var hStatus = function (v) {
        var n = v.hDraw ? v.hDraw.pts.length : 0;
        status(v, '🔌 ' + (n ? _t('점 ' + n + '개 — 다음 커넥터·경유점을 누르세요 · 더블클릭/Enter/🔌 다시 = 완료 · Backspace 한 점 취소 · Esc 취소', n + ' point(s)') : _t('첫 커넥터를 누르세요 (Esc 취소)', 'Click the first connector')));
    };
    var hFinish = function (v) {
        var dr = v.hDraw; v.hDraw = null;
        paintToggles(v);
        if (!dr || dr.pts.length < 2) { buildHarness(v); status(v, dr ? _t('하네스는 점이 2개 이상이어야 합니다 — 취소했습니다.', 'Need 2+ points — cancelled.') : ''); render(v); return; }
        var ii = I(), st = ii.state || {}, code = st.armed || '';
        if (code && ii.leftOf) { var L = ii.leftOf(code); if (L.it && !L.left) { _toast(ii.fullMsg(L), 'warning', 4000); code = ''; } }
        var d = ii.dataW ? ii.dataW() : null, cur = d ? d.sheets.filter(function (s2) { return s2.id === v.sheet.id; })[0] : v.sheet;
        cur.harness = cur.harness || [];
        var h = { id: 'h' + Date.now().toString(36), code: code, pts: dr.pts, route: C.harnessRoute };
        cur.harness.push(h);
        if (!code) v.sel = 'h:' + h.id;
        if (ii.dirty) ii.dirty();
        _toast(code ? _t('하네스 ' + code + ' 를 그렸습니다.', 'Harness ' + code + ' added.') : _t('하네스를 그렸습니다 — 왼쪽 BOM 목록에서 하네스 코드를 누르면 붙습니다.', 'Harness drawn — click its BOM code on the left.'), 'success', 3500);
        if (code) { var it = (ii.level1 ? ii.level1() : []).filter(function (x) { return x.code === code; })[0]; var have = (ii.placedMap ? ii.placedMap() : {})[code] || 0; if (it && have >= ii.needOf(it)) st.armed = ''; }
        if (ii.renderAll) ii.renderAll(); else { buildHarness(v); render(v); }
    };
    var hDelete = function (v, id) {
        var h = hFind(v, id);
        if (!h || !confirm(_t('하네스' + (h.code ? ' ' + h.code : '') + ' 를 지웁니다.', 'Delete this harness?'))) return;
        var ii = I(), d = ii.dataW ? ii.dataW() : null, cur = d ? d.sheets.filter(function (s2) { return s2.id === v.sheet.id; })[0] : v.sheet;
        cur.harness = (cur.harness || []).filter(function (x) { return x.id !== id; });
        if (v.sel === 'h:' + id) v.sel = '';
        if (ii.dirty) ii.dirty();
        if (ii.renderAll) ii.renderAll();
    };
    document.addEventListener('keydown', function (ev) {
        var v = null;
        Object.keys(_views).forEach(function (k) { if (_views[k].hDraw || (_views[k].sel && String(_views[k].sel).indexOf('h:') === 0)) v = _views[k]; });
        if (!v || !v.host.isConnected || /INPUT|TEXTAREA|SELECT/.test((ev.target && ev.target.tagName) || '')) return;
        if (v.hDraw) {
            if (ev.key === 'Enter') { ev.preventDefault(); hFinish(v); }
            else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); v.hDraw.pts = []; hFinish(v); }
            else if (ev.key === 'Backspace') { ev.preventDefault(); v.hDraw.pts.pop(); hStatus(v); buildHarness(v); render(v); }
            return;
        }
        if (ev.key === 'Delete') { ev.preventDefault(); hDelete(v, String(v.sel).slice(2)); }
    }, true);
    // 외곽선 — 큰 모델은 한 번에 만들면 멈추므로 조금씩
    var buildEdges = function (v) {
        var THREE = v.THREE, i = 0, mat = new THREE.LineBasicMaterial({ color: C.edgeColor, transparent: true, opacity: 0.75 });
        v.edgesOn = v.edgesOn !== false;
        var step = function () {
            if (!v.renderer) return;
            var t0 = performance.now();
            while (i < v.parts.length && performance.now() - t0 < 30) {
                var p = v.parts[i++];
                if (p.userData.edge) continue;
                try {
                    var e = new THREE.LineSegments(new THREE.EdgesGeometry(p.geometry, C.edgeAngle), mat);
                    e.raycast = function () {};   // 선은 누르기 대상이 아니다
                    e.visible = v.edgesOn;
                    p.add(e); p.userData.edge = e;
                } catch (err) { /* 이 부품만 선 없이 */ }
            }
            render(v);
            if (i < v.parts.length) setTimeout(step, 0);
        };
        setTimeout(step, 0);
    };
    var view = function (v, kind) {
        var THREE = v.THREE, box = v.box;
        if (v.group && (v.explode || (v.sheet && v.sheet.moves && Object.keys(v.sheet.moves).length))) {   // 분해·옮긴 상태면 그 모양 전체로 맞춘다
            box = new THREE.Box3();
            v.parts.forEach(function (p) { if (!p.visible) return; var b = p.geometry.boundingBox.clone(); b.min.add(p.position); b.max.add(p.position); box.union(b); });
        }
        if (!box || box.isEmpty()) return;
        var c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
        var r = Math.max(size.x, size.y, size.z) || 1;
        var dir = { front: [0, 0, 1], top: [0, 1, 0.0001], right: [1, 0, 0], iso: [1, 0.8, 1.2], back: [0, 0, -1], bottom: [0, -1, 0.0001], left: [-1, 0, 0] }[kind] || null;
        var d = r / (2 * Math.tan(v.camera.fov * Math.PI / 360)) * 1.35;
        if (!dir) {   // 맞춤 — 지금 방향 그대로 거리만
            var cur = v.camera.position.clone().sub(v.controls.target).normalize();
            dir = [cur.x, cur.y, cur.z];
        }
        if (kind && kind !== 'fit') v.controls.upright();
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
    var drawNow = function (v) { if (window._b3t) window._b3t.draw(v); else v.renderer.render(v.scene, v.camera); };
    var hitsOf = function (v, rc) {   // 보이는 부품만 · 단면으로 잘려 나간 쪽은 빼고
        var h = rc.intersectObjects(v.parts.filter(function (p) { return p.visible && p.material.opacity > 0.5; }), false);
        return window._b3t ? window._b3t.filter(v, h, rc) : h;
    };
    var render = function (v) {
        if (!v.renderer || v.pending) return;
        v.pending = true;
        requestAnimationFrame(function () {
            v.pending = false;
            if (!v.renderer) return;
            drawNow(v);
            labels(v);
        });
    };

    // 색·이름표 다시 맞추기(지정·고른 코드가 바뀔 때)
    var refresh = function (sh, v) {
        if (!v.ready) return;
        var parts = sh.parts || {}, armed = (I().state || {}).armed || '', hlc = (I().state || {}).hlCode || '';
        var hovG = v.hover ? v.hover.userData.grp : '';
        v.parts.forEach(function (p) {
            var a = parts[p.userData.key], mat = p.material, g = p.userData.grp;
            var sel = (v.sel && v.sel === g) || (a && ((armed && a.code === armed) || (hlc && a.code === hlc)));
            var ign = !a && ((sh.ignore || {})[g] || (sh.ignore || {})[p.userData.key]);
            var col = sel ? C.armedColor : (g === hovG ? C.hoverColor : p.userData.own != null ? p.userData.own : (a ? C.assignedColor : (v.ghost ? (ign ? C.ignoreColor : C.unassignedColor) : C.baseColor)));
            mat.color.setHex(col);
            mat.opacity = sel ? 1 : (v.xray && v.sel ? 0.12 : ((ign && v.ghost) ? 0.3 : 1));
            mat.depthWrite = mat.opacity === 1;
        });
        v.sheet = sh;
        buildHarness(v);
        if (window._b3t) window._b3t.sync(v);
        render(v);
        if (window._bdSwap) window._bdSwap(sh, v);   // 🔌 회로뷰어 보드 3D 로 바꿔 끼우기(js/144) — 바뀐 것이 없으면 바로 돌아온다
    };
    // 🏷 [2026-12-04 사용자 요청 "코드 칩 ×수량 · 선으로 부품에 연결"] 코드마다 칩 하나('117451 ×28') —
    //    모델 바깥 테두리(화면 기준)에 두고 그 코드의 부품마다 지시선. 칩끼리 겹치면 세로로 민다.
    var labels = function (v) {
        var el = v.host.querySelector('.b3-labels');
        if (!el) return;
        if (v.anim) { el.innerHTML = ''; return; }   // 🎬 애니메이션 중엔 코드 칩을 숨긴다
        var sh = v.sheet, parts = (sh && sh.parts) || {};
        var THREE = v.THREE, w = v.host.clientWidth, h = v.host.clientHeight;
        var items = {}, list = I().level1 ? I().level1() : [];
        list.forEach(function (it) { items[it.code] = it; });
        var pm = I().placedMap ? I().placedMap() : {};
        var st = I().state || {}, armed = st.armed || '', hlc = st.hlCode || '';
        var proj = function (vec) { var s2 = vec.clone().project(v.camera); return { x: (s2.x + 1) / 2 * w, y: (1 - s2.y) / 2 * h, ok: s2.z > -1 && s2.z < 1 }; };
        // 코드 → 부품(그룹)들의 화면 위치
        var byCode = {}, grpSeen = {};
        Object.keys(parts).forEach(function (k) {
            var p = v.byKey[k], a = parts[k];
            if (!p || !p.visible) return;
            var gid = a.inst || k;
            if (grpSeen[gid]) return;
            grpSeen[gid] = 1;
            var gp = (v.groups[p.userData.grp] || [p]).filter(function (q) { return q.visible; });
            var gb = new THREE.Box3();
            gp.forEach(function (q) { var b = q.geometry.boundingBox.clone(); b.min.add(q.position); b.max.add(q.position); gb.union(b); });
            var sp = proj(gb.getCenter(new THREE.Vector3()));
            if (!sp.ok) return;
            (byCode[a.code] = byCode[a.code] || []).push(sp);
        });
        if (v.hGroup && v.hGroup.visible) v.hGroup.children.forEach(function (o) {
            var hh3 = o.userData.harness && o.userData.mid && hFind(v, o.userData.harness);
            if (!hh3 || !hh3.code) return;
            var sp3 = proj(o.userData.mid);
            if (sp3.ok) (byCode[hh3.code] = byCode[hh3.code] || []).push(sp3);
        });
        // 모델의 화면 테두리(보이는 부품 상자 8꼭짓점)
        var mb = new THREE.Box3();
        v.parts.forEach(function (p) { if (!p.visible) return; var b = p.geometry.boundingBox.clone(); b.min.add(p.position); b.max.add(p.position); mb.union(b); });
        if (mb.isEmpty()) { el.innerHTML = ''; return; }
        var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
        [[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,0,1],[0,1,1],[1,1,1]].forEach(function (c) {
            var q = proj(new THREE.Vector3(c[0] ? mb.max.x : mb.min.x, c[1] ? mb.max.y : mb.min.y, c[2] ? mb.max.z : mb.min.z));
            minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x); minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
        });
        var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
        // 칩 자리: 부품들 무게중심에서 가까운 쪽(왼/오른) 테두리 밖. 세로는 무게중심 높이에서 시작해 겹치면 민다.
        var shown = window._bpChipShown || function () { return true; };   // 🏷 칩 고르기·숨긴 칩(js/94) — 찍는 중·초록 강조 코드는 보인다
        Object.keys(byCode).forEach(function (code) { if (!shown(code, sh) && code !== armed && code !== hlc) delete byCode[code]; });
        var chips = Object.keys(byCode).map(function (code) {
            var pts = byCode[code], mx = 0, my = 0;
            pts.forEach(function (q) { mx += q.x; my += q.y; });
            mx /= pts.length; my /= pts.length;
            var right = mx >= cx;
            return { code: code, pts: pts, mx: mx, side: right ? 1 : -1, x: right ? Math.min(w - 95, maxX + C.chipGap) : Math.max(70, minX - C.chipGap), y: my };
        });
        // 한쪽으로 몰리면(차이 2 넘게) 가운데에 가까운 칩부터 반대쪽으로 — 지시선이 덜 엉키게
        var cntSide = function (sd) { return chips.filter(function (c) { return c.side === sd; }).length; };
        for (var guard = 0; guard < chips.length && Math.abs(cntSide(1) - cntSide(-1)) > 2; guard++) {
            var big = cntSide(1) > cntSide(-1) ? 1 : -1;
            var mv = chips.filter(function (c) { return c.side === big; }).sort(function (a, b) { return Math.abs(a.mx - cx) - Math.abs(b.mx - cx); })[0];
            mv.side = -big;
            mv.x = mv.side > 0 ? Math.min(w - 95, maxX + C.chipGap) : Math.max(70, minX - C.chipGap);
        }
        [-1, 1].forEach(function (side) {
            var col = chips.filter(function (c) { return c.side === side; }).sort(function (a, b) { return a.y - b.y; });
            for (var i = 1; i < col.length; i++) if (col[i].y - col[i - 1].y < 20) col[i].y = col[i - 1].y + 20;
            var over = col.length ? col[col.length - 1].y - (h - 12) : 0;   // 아래로 넘치면 전체를 끌어올린다
            if (over > 0) col.forEach(function (c) { c.y = Math.max(12, c.y - over); });
        });
        var svg = '', html = '';
        chips.forEach(function (c) {
            var it = items[c.code], on = c.code === armed || c.code === hlc;
            var stroke = !it ? '#999' : (on ? '#2f9e44' : ((it.grp && it.grp.c) || '#e03131'));   // 🏷 BOM 자재그룹 색(js/94 groups)
            var ax = c.x - c.side * 4;   // 칩 안쪽 가장자리에서 선 시작
            // 선이 부품과 같은 색(고른 부품 = 초록)이면 묻힌다 → 흰 테두리(halo) 위에 진한 선, 끝점은 흰 바탕 동그라미
            var line = on ? '#0b3d17' : stroke;
            c.pts.slice(0, C.maxLeaders).forEach(function (q) {
                var xy = ' x1="' + ax.toFixed(1) + '" y1="' + c.y.toFixed(1) + '" x2="' + q.x.toFixed(1) + '" y2="' + q.y.toFixed(1) + '"';
                svg += '<line' + xy + ' stroke="#fff" stroke-width="' + (on ? 4 : 3) + '" stroke-linecap="round" opacity="' + (on ? 0.9 : 0.6) + '"/>'
                    + '<line' + xy + ' stroke="' + line + '" stroke-width="' + (on ? 1.6 : 1.1) + '" opacity="' + (on ? 1 : 0.75) + '"/>'
                    + '<circle cx="' + q.x.toFixed(1) + '" cy="' + q.y.toFixed(1) + '" r="' + (on ? 3.6 : 2.8) + '" fill="#fff" stroke="' + line + '" stroke-width="' + (on ? 1.8 : 1.4) + '"/>';
            });
            var n = c.pts.length;
            var tip = (it && I().tipOf ? I().tipOf(it, pm[c.code] || 0) : c.code + _t('\n⚠️ 지금 BOM 1레벨에 없는 코드', '\n⚠️ not in BOM level 1'))
                + '\n' + _t('3D 에서 지정 ' + n + '개', n + ' assigned in 3D') + '\n\n' + _t('누르면 BOM 행으로(다시 누르면 원래 자리) · 오른쪽 클릭 = 숨기기/지정 지우기', 'Click → BOM row (again → back) · right-click → hide/delete');
            html += '<span data-b3code="' + _esc(c.code) + '" title="' + _esc(tip) + '" style="position:absolute; left:' + Math.round(c.x) + 'px; top:' + Math.round(c.y) + 'px;'
                + ' transform:translate(' + (c.side > 0 ? '0' : '-100%') + ',-50%); pointer-events:auto; cursor:pointer; background:' + (on ? '#2f9e44' : '#fff') + '; border:2px solid ' + stroke + ';'
                + (it ? '' : ' border-style:dashed;') + ' color:' + (!it ? '#777' : (on ? '#fff' : stroke)) + '; border-radius:4px; padding:0 4px; font:600 11px/16px monospace;'
                + ' box-shadow:' + (on ? '0 0 0 3px rgba(47,158,68,.35), 0 1px 3px rgba(0,0,0,.3)' : '0 1px 3px rgba(0,0,0,.25)') + '; white-space:nowrap;"' + (on ? ' data-on="1"' : '') + '>'
                + (on ? '✓ ' : '') + _esc(c.code) + (n > 1 ? '<span style="display:inline-block; margin-left:3px; padding:0 4px; border-radius:3px; background:' + (on ? '#fff' : stroke) + '; color:' + (on ? '#2f9e44' : '#fff') + '; font:700 10.5px/14px monospace;">×' + n + '</span>' : '') + '</span>';
        });
        el.innerHTML = '<svg style="position:absolute; inset:0; width:100%; height:100%; pointer-events:none; overflow:visible;">' + svg + '</svg>' + html;
    };

    // ── 누르기 ───────────────────────────────────────────────────────
    var pick = function (v, ev) {
        var THREE = v.THREE, r = v.renderer.domElement.getBoundingClientRect();
        var m = new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        var rc = new THREE.Raycaster();
        rc.setFromCamera(m, v.camera);
        var hits = hitsOf(v, rc);
        return hits.length ? hits[0].object : null;
    };
    var wirePointer = function (sh, v) {
        var cv = v.renderer.domElement, down = null, lastHover = 0, drag = null, hdrag = null;
        cv.addEventListener('pointerdown', function (ev) {
            live(v);
            down = { x: ev.clientX, y: ev.clientY, b: ev.button };
            if (ev.button === 2) v._rd = down;
            if (ev.button === 0 && !v.hDraw) {   // ⌐ 노란 조절점 끌기 — 꺾이는 자리를 그 축으로 옮긴다
                var hb = hHandlePick(v, ev);
                if (hb) {
                    var hk = hb.userData.hHandle, hh0 = hFind(v, hk.id);
                    if (hh0) {
                        hdrag = { h: hh0, k: hk, origin: hb.position.clone(), grab: hAxisAt(v, ev, hb.position, hk.axis) };
                        v.controls.enabled = false;
                        cv.setPointerCapture(ev.pointerId);
                        status(v, _t('⌐ 끄는 중 — 놓으면 저장', 'Dragging — release to save'));
                        return;
                    }
                }
            }
            if (ev.button === 0) pickerClose(v);
            if (v.dragMode && ev.button === 0 && !v.hDraw) {   // ✋ 끌어서 분해 — 누른 부품(그룹)을 화면과 평행한 면에서 옮긴다
                var p = pick(v, ev);
                // 🔄 [2026-12-07 사용자 신고 "끌어서 분해를 클릭하면 뷰어 회전이 안된다"] 모델이 화면을 거의 다 덮어 어디를 눌러도
                //    부품 끌기가 됐다 → 고른(초록) 부품만 끌고, 그 밖은 회전. 부품을 한 번 누르면 고르기.
                if (!p || p.userData.grp !== v.sel) return;
                var THREE = v.THREE, n = new THREE.Vector3();
                v.camera.getWorldDirection(n);
                var hit = rayAt(v, ev), plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit || new THREE.Vector3());
                var sh0 = v.sheet, mv = (sh0.moves = sh0.moves || {}), gid = p.userData.grp;
                drag = { gid: gid, plane: plane, start: hit, base: (mv[gid] || [0, 0, 0]).slice() };
                v.controls.enabled = false;
                cv.setPointerCapture(ev.pointerId);
            }
        });
        cv.addEventListener('dblclick', function (ev) {
            live(v);
            if (v.hDraw) { ev.preventDefault(); if (v.hDraw.pts.length > 2) v.hDraw.pts.pop(); hFinish(v); return; }
            if (v.dragMode || (window._b3t && window._b3t.busy(v)) || hPick(v, ev)) return;
            var p = pick(v, ev);
            if (p) { ev.preventDefault(); renameGroup(v, p.userData.grp); }
        });
        cv.addEventListener('contextmenu', function (ev) {
            ev.preventDefault();
            // 오른쪽 버튼으로 끌어 화면을 옮긴 뒤 놓으면 그 자리 부품이 사라졌다(2026-12-17 훑다가 발견)
            if (v._rd && Math.abs(ev.clientX - v._rd.x) + Math.abs(ev.clientY - v._rd.y) > 4) return;
            var hid0 = hPick(v, ev);
            if (hid0) { hDelete(v, hid0); return; }
            var p = pick(v, ev);
            if (p) { p.visible = false; v.hidden = (v.hidden || 0) + 1; status(v, _t('숨김: ', 'Hidden: ') + p.userData.name + _t(' · 👁 로 다시 보이기', ' · 👁 to show')); render(v); }
        });
        cv.addEventListener('pointerup', function (ev) {
            if (hdrag) {
                var hm = down && Math.abs(ev.clientX - down.x) + Math.abs(ev.clientY - down.y) > 2;
                hdrag = null; v.controls.enabled = true; down = null;
                if (hm && I().dirty) I().dirty();
                status(v, _t('⌐ 🟡 옆 · 🟠 높이 · 🔵 길이 조절점을 끌어 모양을 바꾸세요 · Delete = 지우기', 'Drag 🟡 side · 🟠 height · 🔵 length handles · Delete = remove'));
                return;
            }
            if (drag) {
                var moved0 = down && Math.abs(ev.clientX - down.x) + Math.abs(ev.clientY - down.y) > 4;
                drag = null; v.controls.enabled = true; down = null;
                if (moved0) { if (I().dirty) I().dirty(); return; }
                // 끌지 않고 누르기만 했으면 아래의 보통 누르기로
                down = { x: ev.clientX, y: ev.clientY, b: 0 };
            }
            if (!down || ev.button !== 0) { down = null; return; }
            var moved = Math.abs(ev.clientX - down.x) + Math.abs(ev.clientY - down.y) > 4;
            down = null;
            if (moved) return;
            if (window._b3t && window._b3t.click(v, ev)) return;   // ✂ 면 고르기 · 📏 재기
            if (v.hDraw) {   // 🔌 그리는 중 — 부품 표면을 누른 자리(표면에서 굵기만큼 띄운 점)를 그 부품에 붙여 둔다
                var THREE = v.THREE, rr = v.renderer.domElement.getBoundingClientRect(), rc0 = new THREE.Raycaster();
                rc0.setFromCamera(new THREE.Vector2(((ev.clientX - rr.left) / rr.width) * 2 - 1, -((ev.clientY - rr.top) / rr.height) * 2 + 1), v.camera);
                var hs = hitsOf(v, rc0);
                if (!hs.length) { status(v, _t('🔌 부품 위를 누르세요', '🔌 Click on a part')); return; }
                var hh = hs[0], nrm = hh.face ? hh.face.normal.clone().transformDirection(hh.object.matrixWorld) : new THREE.Vector3();
                if (nrm.dot(rc0.ray.direction) > 0) nrm.negate();
                var nn = [+nrm.x.toFixed(3), +nrm.y.toFixed(3), +nrm.z.toFixed(3)];   // 그 면의 바깥 방향 — 꺾은선이 여기로 먼저 나간다
                var wp = hh.point.clone().add(nrm.multiplyScalar(hRadius(v) * 1.5)), o0 = hh.object.position;
                v.hDraw.pts.push({ g: hh.object.userData.grp, p: [wp.x - o0.x, wp.y - o0.y, wp.z - o0.z], n: nn });
                hStatus(v); buildHarness(v); render(v);
                return;
            }
            var hid = hPick(v, ev);
            if (hid) {   // 하네스 누르기 — 고르기(초록), 코드가 있으면 BOM 행으로
                v.sel = v.sel === 'h:' + hid ? '' : 'h:' + hid;
                var hh2 = hFind(v, hid);
                status(v, v.sel ? '🔌 ' + (hh2 && hh2.code ? hh2.code : _t('코드 없음 — 왼쪽 BOM 목록을 누르면 붙습니다', 'no code')) + (hh2 && hIsElbow(hh2) ? _t(' · 🟡 옆 · 🟠 높이 · 🔵 길이 조절점을 끌어 모양을 바꿉니다', ' · drag 🟡 side / 🟠 height / 🔵 length handles') : _t(' · ⌐ 꺾은선으로 바꿀 수 있습니다', ' · ⌐ to make elbow')) + _t(' · Delete 키 = 지우기', ' · Delete = remove') : '');
                if (v.sel && hh2 && hh2.code && window.bomPlacementJump) window.bomPlacementJump(hh2.code);
                buildHarness(v); refresh(v.sheet, v);
                return;
            }
            var p = pick(v, ev);
            if (!p) return;
            if (ev.altKey) { p.visible = false; v.hidden = (v.hidden || 0) + 1; render(v); return; }
            v.lastClick = { x: ev.clientX, y: ev.clientY };
            clickPart(v.sheet || sh, v, p);
        });
        cv.addEventListener('pointermove', function (ev) {
            if (hdrag) {
                var at = hAxisAt(v, ev, hdrag.origin, hdrag.k.axis);
                if (at === null || hdrag.grab === null) return;
                var k = hdrag.k, hz = hdrag.h, nSeg = hz.pts.length - 1, F = k.field || 'offs';
                if (!hz[F]) {   // 처음 끌 때 지금 모양(기본값·옛 mids)을 굳힌다 — 다른 구간이 튀지 않게
                    var cur = hElbow(v, hz).handles; hz[F] = [];
                    for (var ci = 0; ci < nSeg; ci++) { var hc = cur.filter(function (x) { return x.i === ci && x.field === F; })[0]; hz[F].push(hc ? hc.m - hc.pa : 0); }
                    if (F === 'offs') delete hz.mids;
                }
                hz[F][k.i] = (k.m + at - hdrag.grab) - k.pa;
                buildHarness(v); render(v);
                return;
            }
            if (drag) {
                var hit = rayAt(v, ev, drag.plane);
                if (!hit || !drag.start) return;
                var dlt = hit.clone().sub(drag.start);
                v.sheet.moves[drag.gid] = [drag.base[0] + dlt.x, drag.base[1] + dlt.y, drag.base[2] + dlt.z];
                applyPos(v.sheet, v);
                return;
            }
            if (down) return;
            var now = Date.now();
            if (now - lastHover < C.hoverMs) return;
            lastHover = now;
            if (window._b3t && window._b3t.hover(v, ev)) return;
            var p = pick(v, ev);
            if (p === v.hover) return;
            v.hover = p;
            var a = p && (v.sheet.parts || {})[p.userData.key];
            status(v, p ? gName(v, p.userData.grp) + '   ·   ' + (p.userData.trail || '') + (a ? '  →  ' + a.code : '') + _t('   (두 번 누르기 = 이름 바꾸기)', '') : '');
            cv.style.cursor = p ? (v.dragMode ? 'move' : ((I().state || {}).armed ? 'crosshair' : 'pointer')) : 'grab';
            refresh(v.sheet, v);
        });
    };
    // 화면 좌표 → 3D 점(부품 표면, 또는 주어진 평면)
    var rayAt = function (v, ev, plane) {
        var THREE = v.THREE, r = v.renderer.domElement.getBoundingClientRect();
        var rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), v.camera);
        if (plane) return rc.ray.intersectPlane(plane, new THREE.Vector3());
        var hits = hitsOf(v, rc);
        return hits.length ? hits[0].point : null;
    };
    // 부품(그룹) 하나를 코드로 지정/해제 — 그룹 안 메시 전부, 수량은 그룹 하나 = 1
    var assignGroup = function (sh, v, gid, code) {
        var ii = I(), d = ii.dataW ? ii.dataW() : null;
        var cur = d ? d.sheets.filter(function (s) { return s.id === sh.id; })[0] : sh;
        if (!cur) return false;
        cur.parts = cur.parts || {};
        var ms = v.groups[gid] || [];
        var a = ms.length && cur.parts[ms[0].userData.key];
        if (a && a.code === code) {
            ms.forEach(function (q) { delete cur.parts[q.userData.key]; });
            _toast(_t('지정 해제: ', 'Unassigned: ') + (ms[0] && ms[0].userData.name), 'info', 1500);
        } else {
            var L = ii.leftOf ? ii.leftOf(code) : null;
            if (L && L.it && !L.left) { _toast(ii.fullMsg(L), 'warning', 4000); return false; }
            if (a) _toast(_t(a.code + ' → ' + code + ' 로 바꿨습니다.', 'Changed ' + a.code + ' → ' + code), 'info', 2000);
            ms.forEach(function (q) { cur.parts[q.userData.key] = { code: code, name: q.userData.name, inst: gid }; });
        }
        if (ii.dirty) ii.dirty();
        return true;
    };
    // 🔍 [2026-12-04 사용자 신고 "AD BD 가 안 잡힘"] 보드는 PCB 커버 안쪽이라 클릭이 닿지 않았다 — eDrawings 부품 트리처럼
    //    이름으로 찾아 고른다. 고르면 나머지는 반투명(v.xray)이 되어 안쪽 부품이 보인다.
    var treeRender = function (v) {
        var box = v.host.querySelector('.b3-tree-list');
        if (!box || !v.ready) return;
        var q = String((v.host.querySelector('[data-b3tq]') || {}).value || '').trim().toLowerCase();
        var parts = (v.sheet && v.sheet.parts) || {}, rows = [], seen = {};
        v.parts.forEach(function (p) {
            var g = p.userData.grp;
            if (seen[g]) return;
            seen[g] = 1;
            var a = parts[p.userData.key], nm = gName(v, g) || '', org = gOrig(v, g), hay = (nm + ' ' + org + ' ' + p.userData.trail + ' ' + (a ? a.code : '')).toLowerCase();
            if (q && hay.indexOf(q) < 0) return;
            var gm = v.groups[g] || [p], sp0 = (v.sheet && v.sheet.split) || {};
            rows.push({ g: g, nm: nm, ren: nm !== org, org: org, code: a ? a.code : '', n: gm.length, hidden: !gm.some(function (x) { return x.visible; }),
                canSplit: gm.length > 1 && gm.some(function (x) { return x.userData.chain; }) && gm.some(function (x) { return x.userData.key !== g; }),
                wasSplit: (p.userData.chain || []).some(function (c) { return sp0[c.p]; }), ign: !!((v.sheet && v.sheet.ignore) || {})[g] });
        });
        box.innerHTML = rows.slice(0, 400).map(function (r) {
            return '<div data-b3g="' + _esc(r.g) + '" style="display:flex; gap:6px; align-items:center; padding:4px 8px; border-bottom:1px solid #f1f3f5; cursor:pointer;' + (v.sel === r.g ? ' background:#ebfbee;' : '') + (r.hidden ? ' opacity:.5;' : '') + '">'
                + '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;' + (r.ren ? ' color:#1971c2;' : '') + '" title="' + _esc(r.nm + (r.ren ? _t('\n(원래 이름: ', '\n(original: ') + r.org + ')' : '')) + '">' + (r.ren ? '✏️ ' : '') + _esc(r.nm || '-') + '</span>'
                + (r.code ? '<span style="font:600 11px monospace; color:#c92a2a;">' + _esc(r.code) + '</span>' : '')
                + (!r.code ? '<a data-b3ig="' + _esc(r.g) + '" title="' + _esc(r.ign ? _t('배치 안 함 — 누르면 다시 배치 대상', 'Excluded — click to include') : _t('배치 안 함(도면에 그리지 않을 부품)', 'Exclude from placement')) + '" style="cursor:pointer; padding:0 3px; text-decoration:none;' + (r.ign ? ' color:#fff; background:#868e96; border-radius:6px;' : ' color:#adb5bd;') + '">⊘</a>' : '')
                + '<a data-b3ren="' + _esc(r.g) + '" title="' + _esc(_t('이름 바꾸기 (3D 파일은 그대로)', 'Rename (app only)')) + '" style="cursor:pointer; padding:0 3px; text-decoration:none;">✏️</a>'
                + (r.canSplit ? '<a data-b3split="' + _esc(r.g) + '" title="' + _esc(_t('묶음 풀기 — 이 하위 조립품을 부품마다 따로(' + r.n + '개 메시)', 'Split this sub-assembly')) + '" style="cursor:pointer; padding:0 3px; text-decoration:none;">✂</a>' : '')
                + (r.wasSplit ? '<a data-b3join="' + _esc(r.g) + '" title="' + _esc(_t('다시 묶기 — 풀어 둔 하위 조립품을 한 부품으로', 'Group again')) + '" style="cursor:pointer; padding:0 3px; text-decoration:none;">⛓</a>' : '')
                + '</div>';
        }).join('') + (rows.length > 400 ? '<div style="padding:6px 8px; color:#888;">… +' + (rows.length - 400) + _t(' — 찾는 말을 더 적어 주세요', ' more') + '</div>' : '')
            + (!rows.length ? '<div style="padding:16px 8px; color:#999; text-align:center;">' + _esc(_t('해당하는 부품이 없습니다', 'No match')) + '</div>' : '');
    };
    // ✏️ [2026-12-04 사용자 요청 "3D 에 저장된 이름 바꾸기 — 설계자가 잘못 적음 / 공용 부품은?"] 3D 파일은 그대로 두고
    //    이 앱에만 바꾼 이름을 적는다(sheet.names[부품그룹]). 공용 부품(같은 원래 이름이 여러 개)은 한 번에 모두.
    //    바꾼 이름에 BOM 코드(6자리)가 있으면 그 코드로 자동 지정 — 사람이 직접 지정한 부품은 안 건드린다.
    var gOrig = function (v, g) { var q = (v.groups[g] || [])[0]; return q ? q.userData.name : ''; };
    var gName = function (v, g) { return ((v.sheet && v.sheet.names) || {})[g] || gOrig(v, g); };
    var renameGroup = function (v, g) {
        var ii = I(), d = ii.dataW ? ii.dataW() : null, cur = d ? d.sheets.filter(function (s2) { return s2.id === v.sheet.id; })[0] : v.sheet;
        if (!cur) return;
        var orig = gOrig(v, g), now = gName(v, g);
        var nv = prompt(_t('부품 이름 — 3D 파일은 그대로 두고 이 앱에서만 바꿉니다.\n이름에 BOM 코드(6자리)를 넣으면 그 코드로 자동 지정됩니다. 비우면 원래 이름.\n원래 이름: ', 'Part name (app only). Leave empty to restore.\nOriginal: ') + orig, now);
        if (nv == null) return;
        nv = nv.trim();
        var same = Object.keys(v.groups).filter(function (x) { return gOrig(v, x) === orig; });
        var targets = [g];
        if (same.length > 1 && confirm(_t('같은 원래 이름("' + orig + '")의 부품이 ' + same.length + '개 있습니다(공용 부품).\n[확인] 모두 바꾸기 · [취소] 이것만', same.length + ' parts share this name. OK = all, Cancel = this one'))) targets = same;
        cur.names = cur.names || {};
        cur.parts = cur.parts || {};
        var codes = {}; (ii.level1 ? ii.level1() : []).forEach(function (it) { codes[it.code] = 1; });
        var nAs = 0, code = nv && v.codeIn ? v.codeIn(nv) : '';
        targets.forEach(function (x) {
            if (!nv || nv === orig) delete cur.names[x]; else cur.names[x] = nv;
            var ms = v.groups[x] || [];
            var manual = ms.some(function (q) { var a = cur.parts[q.userData.key]; return a && !a.auto; });
            if (manual) return;   // 사람이 직접 붙인 코드는 그대로
            ms.forEach(function (q) { delete cur.parts[q.userData.key]; });
            var c = code || v.codeIn(orig) || '';
            if (c && codes[c]) { ms.forEach(function (q) { cur.parts[q.userData.key] = { code: c, name: q.userData.name, auto: true, inst: x }; }); nAs++; }
        });
        if (ii.dirty) ii.dirty();
        var L = code && ii.leftOf ? ii.leftOf(code) : null;
        _toast(_t('이름을 바꿨습니다(' + targets.length + '개)', 'Renamed (' + targets.length + ')') + (code ? _t(' — ' + code + ' 로 ' + nAs + '개 지정', ' — assigned ' + nAs + ' to ' + code) : '')
            + (L && L.it && L.have > L.need ? _t(' ⚠️ BOM 수량(' + L.need + ')보다 많습니다(' + L.have + ')', ' ⚠️ more than BOM qty') : ''), L && L.it && L.have > L.need ? 'warning' : 'success', 4500);
        if (ii.renderAll) ii.renderAll();
        treeRender(v);
    };
    var treePick = function (v, g) {
        v.sel = v.sel === g ? '' : g;
        v.xray = !!v.sel;
        (v.groups[g] || []).forEach(function (p) { p.visible = true; });
        var a = v.sel && (v.sheet.parts || {})[(v.groups[g] || [])[0].userData.key];
        status(v, v.sel ? ((v.groups[g] || [])[0].userData.trail + (a ? '  →  ' + a.code : _t('  — 왼쪽 BOM 목록을 누르면 이 부품에 코드가 붙습니다', ''))) : '');
        refresh(v.sheet, v); treeRender(v);
    };
    // js/94 — 3D 에서 부품을 먼저 고르고(초록) 왼쪽 목록을 누르면 그 코드로 지정
    // 🧊🤖 [2026-12-11 사용자 요청 "제품 3D 열어서 AD BD 형상 보여줘"] — 부품배치 창을 열고 지금 모델의 3D 자료를 고른 뒤,
    //    그 부품(지정된 BOM 코드 → 없으면 이름에 든 말)만 보이게(나머지 반투명, 🔍 부품 목록에서 고른 것과 같은 treePick). 읽기만 — 저장할 것은 안 바꾼다.
    window.bomPlacementShow3DPart = async function (opt) {
        opt = opt || {};
        var code = String(opt.code || ''), words = (opt.words || []).map(function (w) { return String(w).toLowerCase(); }).filter(Boolean);
        if (!(window.bomPlacementIsOpen && window.bomPlacementIsOpen()) && window.bomPlacementToggle) window.bomPlacementToggle();
        var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
        for (var t = 0; t < 30 && !(I().data && window.bomPlacementIsOpen && window.bomPlacementIsOpen()); t++) await wait(100);
        var ii = I(), d = ii.data ? ii.data() : null;
        var steps = d && d.sheets ? d.sheets.filter(function (x) { return x.kind === 'step'; }) : [];
        if (!steps.length) return { ok: false, why: 'no3d' };
        var cur = ii.activeSheet ? ii.activeSheet() : null, sh = (cur && cur.kind === 'step') ? cur : steps[0];
        if (!cur || cur.id !== sh.id) { var dw = ii.dataW ? ii.dataW() : null; if (dw) { dw.active = sh.id; if (ii.renderAll) ii.renderAll(); } }
        var v = null, t0 = Date.now();
        while (Date.now() - t0 < 180000) { v = _views[sh.id]; if (v && v.ready) break; await wait(500); }
        if (!v || !v.ready) return { ok: false, why: 'loading', sheet: sh.title };
        var parts = sh.parts || {}, best = null, bestSc = 0;
        Object.keys(v.groups || {}).forEach(function (g) {
            var ms = v.groups[g] || [], a = ms.length ? parts[ms[0].userData.key] : null;
            var hay = ((gName(v, g) || '') + ' ' + gOrig(v, g) + ' ' + (ms[0] ? ms[0].userData.trail : '')).toLowerCase(), sc = 0;
            if (code && a && a.code === code) sc += 100;
            if (code && hay.indexOf(code) >= 0) sc += 50;
            words.forEach(function (w) { if (hay.indexOf(w) >= 0) sc += 10; });
            if (sc > bestSc) { bestSc = sc; best = g; }
        });
        if (!best) return { ok: false, why: 'nopart', sheet: sh.title };
        if (v.sel !== best) treePick(v, best);
        var a2 = (v.groups[best] || [])[0], asg = a2 ? parts[a2.userData.key] : null;
        return { ok: true, sheet: sh.title, name: gName(v, best), code: asg ? asg.code : '', byCode: bestSc >= 50 };
    };
    window._bp3dAssignSelected = function (sh, code) {
        var v = _views[sh.id];
        if (!v || !v.ready || !v.sel) return false;
        if (String(v.sel).indexOf('h:') === 0) {
            var hh = hFind(v, String(v.sel).slice(2));
            if (!hh) return false;
            if (hh.code === code) hh.code = '';
            else {
                var L = I().leftOf ? I().leftOf(code) : null;
                if (L && L.it && !L.left) { _toast(I().fullMsg(L), 'warning', 4000); return true; }
                hh.code = code;
            }
            v.sel = ''; if (I().dirty) I().dirty(); if (I().renderAll) I().renderAll();
            return true;
        }
        var ok = assignGroup(sh, v, v.sel, code);
        if (ok) { v.sel = ''; v.xray = false; treeRender(v); if (I().renderAll) I().renderAll(); }
        return true;
    };
    // 🏷 [2026-12-07 사용자 요청 "부품 클릭해서 코드와 매칭 — 쉽게 되는 방법으로"] 3D 에서 부품을 누르면 그 자리에 BOM 코드 고르기 창.
    //    찾기 칸(코드·내역) + 누락·일부 먼저, 고르면 바로 지정. 왼쪽 목록을 눌러 지정하는 길도 그대로 있다.
    // ⊘ [2026-12-07 사용자 요청 "도면에 그리지 말아야 할 부품은 제외"] 3D 부품을 '배치 안 함'으로 — sheet.ignore[묶음 id].
    //    코드는 안 붙고, 🎨 미지정 색에서 빠지며(옅게), 남은 미지정 개수에도 안 센다. BOM 쪽 제외는 왼쪽 목록 ⊘ (따로).
    var ignoreToggle = function (v, gid) {
        var ii = I(), d = ii.dataW ? ii.dataW() : null, cur = d ? d.sheets.filter(function (s2) { return s2.id === v.sheet.id; })[0] : v.sheet;
        if (!cur) return;
        cur.ignore = cur.ignore || {};
        if (cur.ignore[gid]) delete cur.ignore[gid]; else cur.ignore[gid] = true;
        if (ii.dirty) ii.dirty();
        v.sheet = cur;
        _toast(cur.ignore[gid] ? _t('배치 안 함으로 뺐습니다: ', 'Excluded: ') + gName(v, gid) : _t('다시 배치 대상으로: ', 'Included again: ') + gName(v, gid), 'info', 2000);
        refresh(cur, v); treeRender(v);
        if (v.anim) animRebuild(v);
        if (v.ghost) status(v, unassignedMsg(v));
    };
    var unassignedMsg = function (v) {
        var sh = v.sheet || {}, parts = sh.parts || {}, ig = sh.ignore || {}, n = 0, m = 0;
        Object.keys(v.groups).forEach(function (g) {
            var ms = v.groups[g] || [];
            if (ms.some(function (p) { return parts[p.userData.key]; })) return;
            if (ig[g]) m++; else n++;
        });
        return _t('🎨 코드 안 붙은 부품 ' + n + '개(주황)' + (m ? ' · 배치 안 함 ' + m + '개(옅게)' : '') + ' — 누르면 코드 고르기 · 고르기 창의 ⊘ 로 배치 안 함',
            n + ' unassigned (orange)' + (m ? ', ' + m + ' excluded' : ''));
    };
    var pickerClose = function (v) { var el = v.host && v.host.querySelector('.b3-pick'); if (el) el.remove(); };
    var pickerOpen = function (sh, v, gid) {
        pickerClose(v);
        var ii = I(), items = ii.level1 ? ii.level1() : [], pm = ii.placedMap ? ii.placedMap() : {};
        if (!items.length) return;
        var ms = v.groups[gid] || [], cur = ms.length && (sh.parts || {})[ms[0].userData.key];
        var rank = { miss: 0, part: 1, done: 2, skip: 3 };
        var st = function (it) { return ii.statusOf ? ii.statusOf(it, pm) : 'miss'; };
        var el = document.createElement('div');
        el.className = 'b3-pick';
        var hr = v.host.getBoundingClientRect(), lc = v.lastClick || { x: hr.left + hr.width / 2, y: hr.top + hr.height / 2 };
        var W = 300, H = 320, x = Math.min(Math.max(4, lc.x - hr.left + 12), hr.width - W - 4), y = Math.min(Math.max(40, lc.y - hr.top + 12), hr.height - H - 4);
        el.style.cssText = 'position:absolute; left:' + x + 'px; top:' + y + 'px; width:' + W + 'px; max-height:' + H + 'px; z-index:6; background:#fff; border:1px solid #cfd8e3; border-radius:8px; box-shadow:0 4px 14px rgba(0,0,0,.18); display:flex; flex-direction:column; overflow:hidden; font-size:12px;';
        el.innerHTML = '<div style="display:flex; gap:4px; align-items:center; padding:6px; border-bottom:1px solid #e3e8ee;">'
            + '<b style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:var(--ui-accent,#00707d);" title="' + _esc(gName(v, gid)) + '">' + _esc(gName(v, gid) || '-') + '</b>'
            + (!cur ? '<a data-b3pk-ig="1" title="' + _esc(_t('도면에 그리지 않을 부품 — 코드 안 붙이고 미지정에서 뺌(다시 누르면 되돌림)', 'Exclude from placement')) + '" style="cursor:pointer; font-size:11px; white-space:nowrap; padding:1px 6px; border-radius:8px; border:1px solid ' + (((sh.ignore || {})[gid]) ? '#868e96; background:#868e96; color:#fff;' : '#ced4da; color:#666;') + '">⊘ ' + _esc(((sh.ignore || {})[gid]) ? _t('배치 안 함 ✓', 'Excluded') : _t('배치 안 함', 'Exclude')) + '</a>' : '')
            + (cur ? '<a data-b3pk-un="1" title="' + _esc(_t('이 부품의 코드 지정 해제', 'Unassign')) + '" style="cursor:pointer; color:#c92a2a; font:600 11px monospace;">' + _esc(cur.code) + ' ✕</a>' : '')
            + '<a data-b3pk-x="1" style="cursor:pointer; padding:0 4px; text-decoration:none; color:#888;">✕</a></div>'
            + '<div style="padding:6px; border-bottom:1px solid #f1f3f5;"><input data-b3pk-q placeholder="' + _esc(_t('코드·내역 찾기 — 고르면 이 부품에 지정', 'Find code — pick to assign')) + '" style="width:100%; box-sizing:border-box; height:24px; border:1px solid #cfd8e3; border-radius:6px; padding:0 8px; font-size:12px;"></div>'
            + '<div data-b3pk-list style="flex:1; min-height:0; overflow-y:auto;"></div>';
        v.host.appendChild(el);
        var draw = function () {
            var q = String(el.querySelector('[data-b3pk-q]').value || '').trim().toLowerCase();
            var rows = items.filter(function (it) { return !q || (it.code + ' ' + (it.desc || '') + ' ' + (it.desc2 || '')).toLowerCase().indexOf(q) >= 0; })
                .map(function (it) { return { it: it, s: st(it) }; })
                .sort(function (a, b) { return (rank[a.s] - rank[b.s]) || (a.it.code < b.it.code ? -1 : 1); });
            el.querySelector('[data-b3pk-list]').innerHTML = rows.slice(0, 200).map(function (r) {
                var it = r.it, c = it.grp && it.grp.c, ic = { miss: '○', part: '◐', done: '✓', skip: '⊘' }[r.s];
                return '<div data-b3pk="' + _esc(it.code) + '" style="display:flex; gap:6px; align-items:center; padding:4px 8px; border-bottom:1px solid #f6f7f9; cursor:pointer;' + (r.s === 'done' || r.s === 'skip' ? ' opacity:.55;' : '') + (cur && cur.code === it.code ? ' background:#ebfbee;' : '') + '">'
                    + '<span style="width:12px; color:#888;">' + ic + '</span>'
                    + '<span style="font:600 11.5px monospace;' + (c ? ' color:' + c + ';' : '') + '">' + _esc(it.code) + '</span>'
                    + '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#555;" title="' + _esc(it.desc || '') + '">' + _esc(it.desc || '') + '</span>'
                    + '<span style="color:#888; font-size:11px;">' + (pm[it.code] || 0) + '/' + (ii.needOf ? ii.needOf(it) : 1) + '</span></div>';
            }).join('') || '<div style="padding:14px 8px; color:#999; text-align:center;">' + _esc(_t('해당하는 BOM 부품이 없습니다', 'No match')) + '</div>';
        };
        draw();
        var q0 = el.querySelector('[data-b3pk-q]');
        q0.addEventListener('input', draw);
        q0.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape') { ev.stopPropagation(); pickerClose(v); }
            if (ev.key === 'Enter') { var f0 = el.querySelector('[data-b3pk]'); if (f0) f0.click(); }
        });
        el.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
        el.addEventListener('click', function (ev) {
            ev.stopPropagation();
            if (ev.target.closest('[data-b3pk-x]')) { pickerClose(v); return; }
            if (ev.target.closest('[data-b3pk-ig]')) { pickerClose(v); v.sel = ''; ignoreToggle(v, gid); return; }
            var un = ev.target.closest('[data-b3pk-un]');
            if (un && cur) { assignGroup(sh, v, gid, cur.code); pickerClose(v); v.sel = ''; if (ii.renderAll) ii.renderAll(); refresh(sh, v); return; }
            var r = ev.target.closest('[data-b3pk]');
            if (!r) return;
            var code = r.getAttribute('data-b3pk');
            if (cur && cur.code === code) { pickerClose(v); return; }
            if (assignGroup(sh, v, gid, code)) { pickerClose(v); v.sel = ''; if (ii.renderAll) ii.renderAll(); refresh(sh, v); }
        });
        setTimeout(function () { try { q0.focus(); } catch (e) {} }, 0);
    };
    var clickPart = function (sh, v, p) {
        var ii = I(), st = ii.state || {}, armed = st.armed || '';
        var a = (sh.parts || {})[p.userData.key], gid = p.userData.grp;
        if (v.anim) { animFind(v, gid); return; }   // 🎬 애니메이션 중 = 순서 목록에서 이 부품 찾기
        if (!armed) {   // 고르기(초록) — 다시 누르면 해제. 지정된 부품이면 BOM 행으로도.
            v.sel = v.sel === gid ? '' : gid;
            v.xray = false; treeRender(v);
            if (a && v.sel && window.bomPlacementJump) window.bomPlacementJump(a.code);
            refresh(sh, v);
            if (v.sel && !v.dragMode) pickerOpen(sh, v, gid);   // 🏷 누른 자리에 코드 고르기 창
            return;
        }
        if (!assignGroup(sh, v, gid, armed)) { st.armed = ''; if (ii.renderAll) ii.renderAll(); return; }
        var it = (ii.level1 ? ii.level1() : []).filter(function (x) { return x.code === armed; })[0];
        var have = (ii.placedMap ? ii.placedMap() : {})[armed] || 0;
        if (it && ii.needOf && have >= ii.needOf(it)) st.armed = '';   // 수량만큼 지정하면 끝
        if (ii.renderAll) ii.renderAll();
    };
    // ✓ [사용자 "외곽선 V 표시가 없다 — 켜졌는지 모르겠다"] 켜고 끄는 단추는 켜졌으면 ✓ + 연한 초록
    var paintToggles = function (v) {
        [['anim', !!v.anim], ['mix', !!v.mix], ['ghost', !!v.ghost], ['edges', v.edgesOn !== false], ['axial', !!v.axial], ['drag', !!v.dragMode], ['hshow', v.hShow !== false], ['harness', !!v.hDraw]].forEach(function (t) {
            var b = v.host.querySelector('[data-b3="' + t[0] + '"]');
            if (!b) return;
            // ✓ 는 따로 붙인 표시만 바꾼다 — 단추 글자를 통째로 쓰면 앱이 이모지 대신 넣은 아이콘(js/19)이 지워진다
            var ck = b.querySelector('.b3-chk');
            if (!ck) { ck = document.createElement('span'); ck.className = 'b3-chk'; b.insertBefore(ck, b.firstChild); }
            ck.textContent = t[1] ? '✓ ' : '';
            b.style.background = t[1] ? '#e6f7e9' : '';
            b.style.boxShadow = t[1] ? 'inset 0 0 0 2px #4cd137' : '';
            b.style.color = t[1] ? '#2b8a3e' : '';
        });
        var am = v.host.querySelector('[data-b3a="mix"]');   // 🎬 재생 줄의 ✣ 도 같은 스위치
        if (am) { am.style.background = v.mix ? '#e6f7e9' : ''; am.style.boxShadow = v.mix ? 'inset 0 0 0 2px #4cd137' : ''; }
    };
    var btn = function (v, a) {
        live(v);
        if (a === 'cancel') { if (v.worker) { v.cancelled = true; v.worker.terminate(); v.worker = null; v.loading = false; setWait(v, _t('취소했습니다.', 'Cancelled.'), true); } return; }
        if (a === 'retry') { if (v.sheet) load(v.sheet, v); return; }
        if (a === 'install') { backendInstall(v); return; }
        if (!v.ready) return;
        if ((a === 'harness' || a === 'drag' || a === 'anim') && v.meas && v.meas.on) btn(v, 'measure');   // 누르기가 겹치지 않게
        if (window._b3t && window._b3t.btn(v, a)) return;
        if (a === 'ghost') {
            v.ghost = !v.ghost; paintToggles(v); refresh(v.sheet, v);
            if (v.ghost) status(v, unassignedMsg(v));
            return;
        }
        if (a === 'axial') {   // ↕ 축 방향 분해 — 분해가 0 이면 보이게 조금 벌려 둔다
            v.axial = !v.axial;
            if (v.axial && !(v.explode > 0)) { v.explode = 0.5; var ex = v.host.querySelector('[data-b3ex]'); if (ex) ex.value = 50; }
            if (!v.axial) v.mix = false;
            paintToggles(v); applyPos(v.sheet, v); refresh(v.sheet, v); return;
        }
        if (a === 'mix') {   // ✣ 축 방향 + 사방 — 켜면 축 방향도 같이 켠다
            v.mix = !v.mix;
            if (v.mix) { v.axial = true; if (!(v.explode > 0)) { v.explode = 0.5; var ex2 = v.host.querySelector('[data-b3ex]'); if (ex2) ex2.value = 50; } }
            paintToggles(v); applyPos(v.sheet, v); refresh(v.sheet, v); return;
        }
        if (a === 'showall') { v.parts.forEach(function (p) { p.visible = true; }); v.hidden = 0; render(v); return; }
        if (a === 'hshow') {   // 🔌 [2026-12-04 사용자 요청 "하네스 보기 감추기 칩"]
            v.hShow = v.hShow === false;
            if (v.hGroup) v.hGroup.visible = v.hShow;
            if (!v.hShow && v.sel && String(v.sel).indexOf('h:') === 0) v.sel = '';
            paintToggles(v); render(v); return;
        }
        if (a === 'hroute') {
            var hr = v.sel && String(v.sel).indexOf('h:') === 0 ? hFind(v, String(v.sel).slice(2)) : null;
            if (!hr) { status(v, _t('⌐ 하네스를 먼저 누르세요(초록) — 그 하네스를 꺾은선 ↔ 곡선으로 바꿉니다', 'Select a harness first')); return; }
            hr.route = hIsElbow(hr) ? 'curve' : 'elbow';
            if (I().dirty) I().dirty();
            status(v, hIsElbow(hr) ? _t('⌐ 꺾은선 — 노란 점을 끌어 꺾이는 자리를 옮기세요(부품을 돌아가게)', 'Elbow — drag the yellow handle') : _t('곡선으로 바꿨습니다', 'Curve'));
            buildHarness(v); render(v); return;
        }
        if (a === 'harness') {
            if (v.hDraw) { hFinish(v); return; }
            v.hDraw = { pts: [] }; v.sel = '';
            if (v.hShow === false) btn(v, 'hshow');   // 그리려면 보여야 한다
            if (v.dragMode) btn(v, 'drag');
            paintToggles(v);
            hStatus(v); return;
        }
        if (a === 'anim') { if (v.anim) animStop(v); else animStart(v); return; }
        if (a === 'tree') {
            var tb = v.host.querySelector('.b3-tree'), open = tb.style.display === 'none';
            tb.style.display = open ? 'flex' : 'none';
            if (open) { treeRender(v); var qi = v.host.querySelector('[data-b3tq]'); if (qi) qi.focus(); }
            else if (v.xray) { v.xray = false; refresh(v.sheet, v); }
            return;
        }
        if (a === 'edges') { v.edgesOn = !v.edgesOn; v.parts.forEach(function (p) { if (p.userData.edge) p.userData.edge.visible = v.edgesOn; }); paintToggles(v); render(v); return; }
        if (a === 'drag') {
            v.dragMode = !v.dragMode;
            paintToggles(v);
            // 🔄 [2026-12-07 사용자 신고 "끌어서 분해를 클릭하면 뷰어 회전이 안되네"] 돌리기는 끄지 않는다 —
            //    부품 위에서 누르면 그 부품을 옮기고(pointerdown 이 controls 를 잠시 끈다), 빈 곳을 끌면 돌린다
            status(v, v.dragMode ? _t('✋ 부품을 한 번 눌러 고른(초록) 뒤 그 부품을 끌어 옮기세요 — 그 밖을 끌면 돌리기 · 다시 누르면 끔', '✋ Click a part to select it, then drag it — drag elsewhere to rotate') : '');
            return;
        }
        if (a === 'reset') {
            v.explode = 0; var ex = v.host.querySelector('[data-b3ex]'); if (ex) ex.value = 0;
            if (v.sheet && v.sheet.moves && Object.keys(v.sheet.moves).length) { v.sheet.moves = {}; if (I().dirty) I().dirty(); }
            applyPos(v.sheet, v); return;
        }
        if (a === 'shot') {
            drawNow(v);
            // 배경이 투명이라 흰 바탕에 얹어 캡처(도면으로 쓸 그림)
            var src = v.renderer.domElement, cap = document.createElement('canvas');
            cap.width = src.width; cap.height = src.height;
            var cx2 = cap.getContext('2d'); cx2.fillStyle = '#ffffff'; cx2.fillRect(0, 0, cap.width, cap.height); cx2.drawImage(src, 0, 0);
            if (window._b3t) window._b3t.compose(v, cx2);   // 잰 치수도 같이
            cap.toBlob(function (b) {
                if (!b) { _toast(_t('화면을 그림으로 만들지 못했습니다.', 'Could not capture.'), 'error'); return; }
                var f = new File([b], 'step_view_' + Date.now() + '.png', { type: 'image/png' });
                if (I().addFiles) I().addFiles([f], { from: (v.sheet && v.sheet.title) || 'STEP' });
            }, 'image/png');
            return;
        }
        view(v, a);
    };

    // ── js/94 이 부르는 입구 ─────────────────────────────────────────
    // ── 🎬 조립 순서 애니메이션 [2026-12-08 사용자 요청 "조립 순서 애니메이션 · 스크류처럼 작은 건 빼거나 표현 선택 · 정방향/역방향 · 한 칸씩 · 연속"]
    //    단계 = ↕ 축 방향 분해의 층(axialLayout)에서 만든다 — 큰 판 층 하나 = 한 단계, 층 판 밖에 얹힌 보드·쉴드 줄은 따로 단계.
    //    작은 부품(가장 큰 단일 조각이 모델 큰 변 × animSmall 보다 작음 — 나사·너트)은 sheet.anim.small 로:
    //    'with' 붙은 부품과 함께(기본) · 'own' 따로 단계 · 'hide' 애니메이션에서 숨김. 단계마다 체크로 빼기·▲▼ 순서는 sheet.anim 에 저장.
    //    시간 t(0~단계 수): 단계 i 는 t 가 i→i+1 로 갈 때 쌓인 축으로 날아와 제자리에 앉는다. 정방향 = 조립(t↑), 역방향 = 분해(t↓).
    var animSmallOf = function (v, g) {
        var M = Math.max.apply(null, v.box.getSize(new v.THREE.Vector3()).toArray());
        var fs = (v.grpFoot && v.grpFoot[g]) || [], mx = 0;
        fs.forEach(function (q) { mx = Math.max(mx, q.x, q.y, q.z); });
        if (!fs.length && v.grpSize[g]) { var s = v.grpSize[g]; mx = Math.max(s.x, s.y, s.z); }
        return mx < M * C.animSmall;
    };
    var animSteps = function (sh, v) {
        var L = axialLayout(v), A = sh.anim || {}, mode = A.small || 'with', ig = sh.ignore || {}, gap = L.gap || 1;
        var M = Math.max.apply(null, v.box.getSize(new v.THREE.Vector3()).toArray());
        var bk = {}, hidden = [], smalls = [];
        var put = function (key, g, kind, layer) { var b = bk[key] = bk[key] || { key: key, gids: [], kind: kind, layer: layer, off: 0 }; b.gids.push(g); };
        Object.keys(v.groups).forEach(function (g) {
            if (ig[g]) { hidden.push(g); return; }
            var li = L.layer ? L.layer[g] : 0, off = L.off[g] || 0, base = L.base ? L.base[li] : off;
            if ((A.own || {})[g]) { put('G:' + g, g, 'G', li); return; }   // ⤴ 사람이 따로 단계로 뺀 부품(작은 부품도)
            if (animSmallOf(v, g)) { smalls.push(g); return; }
            if (Math.abs(off - base) <= gap * 0.02) put('L' + li, g, 'L', li);
            else put('M' + li + '|' + Math.round((off - base) / gap * 50), g, 'M', li);
        });
        Object.keys(bk).forEach(function (k) { var b = bk[k]; b.off = b.gids.reduce(function (a, g) { return a + (L.off[g] || 0); }, 0) / b.gids.length; });
        smalls.forEach(function (g) {
            var li = L.layer ? L.layer[g] : 0, off = L.off[g] || 0;
            if (mode === 'hide') { hidden.push(g); return; }
            if (mode === 'own') { put('S' + li + '|' + Math.round(off / gap * 50), g, 'S', li); bk['S' + li + '|' + Math.round(off / gap * 50)].off = off; return; }
            // 함께 — 같은 층에서 높이가 가장 가까운 단계(없으면 전체에서)
            var best = null, bd = Infinity;
            Object.keys(bk).forEach(function (k) { var b = bk[k]; if (b.kind === 'S') return; var d = Math.abs(b.off - off) + (b.layer === li ? 0 : M); if (d < bd) { bd = d; best = b; } });
            if (best) best.gids.push(g); else put('S' + li, g, 'S', li);
        });
        var steps = Object.keys(bk).map(function (k) { return bk[k]; });
        var big = function (b) { return b.gids.reduce(function (a, g) { var s = v.grpSize[g]; return a + (s ? s.x * s.y * s.z : 0); }, 0); };
        steps.sort(function (a, b) { return (a.off - b.off) || (big(b) - big(a)); });
        // 기본 시작 쪽 = 가장 큰 한 장(패널·유리)이 있는 끝 — 모니터는 패널 → 프레임 → 베이스 → 보드 → 커버 순으로 쌓는다(실측 S32)
        var foot = function (b) { return b ? Math.max.apply(null, [0].concat(b.gids.map(function (g) { return Math.max.apply(null, [0].concat(((v.grpFoot && v.grpFoot[g]) || []).map(function (q) { var a3 = [q.x, q.y, q.z].sort(function (x, y) { return y - x; }); return a3[0] * a3[1]; }))); }))) : 0; };
        if (steps.length > 1 && foot(steps[steps.length - 1]) > foot(steps[0])) steps.reverse();
        if (A.order && A.order.length) {   // 사람이 정한 순서 — 모르는(새) 단계는 기본 순서 자리 그대로 끝에
            var ix = {}; A.order.forEach(function (k, i) { ix[k] = i; });
            steps = steps.filter(function (s) { return ix[s.key] != null; }).sort(function (a, b) { return ix[a.key] - ix[b.key]; })
                .concat(steps.filter(function (s) { return ix[s.key] == null; }));
        }
        steps.forEach(function (s) {
            var lead = s.gids.slice().sort(function (a, b) { var x = v.grpSize[a], y = v.grpSize[b]; return (y ? y.x * y.y * y.z : 0) - (x ? x.x * x.y * x.z : 0); })[0];
            s.name = gName(v, lead) + (s.gids.length > 1 ? _t(' 외 ', ' +') + (s.gids.length - 1) : '');
            s.on = !(A.off && A.off[s.key]);
        });
        // 날아오는 쪽 — 이미 앉은 부품들의 반대편(쌓인 축)
        var on = steps.filter(function (s) { return s.on; }), acc = null, prevSign = 1;
        on.forEach(function (s, i) {
            var sg = acc == null ? 0 : Math.sign(s.off - acc);
            if (!sg) sg = i === 0 ? -(on[1] ? (Math.sign(on[1].off - s.off) || 1) : 1) : prevSign;
            s.dir = sg; prevSign = sg;
            acc = acc == null ? s.off : (acc * i + s.off) / (i + 1);
        });
        return { all: steps, on: on, hidden: hidden, ax: L.ax, dist: M * C.animDist };
    };
    // 단계 안 부품 순서 — 사람이 정한 순서(anim.porder[단계]) 먼저, 나머지는 큰 것부터
    var animSize = function (v, g) { var x = v.grpSize[g]; return x ? x.x * x.y * x.z : 0; };
    var animOrderG = function (v, s) {
        var po = (((v.sheet && v.sheet.anim) || {}).porder || {})[s.key] || [], ix = {};
        po.forEach(function (g, i) { ix[g] = i; });
        return s.gids.slice().sort(function (a, b) {
            var ia = ix[a] != null ? ix[a] : 1e9, ib = ix[b] != null ? ix[b] : 1e9;
            return (ia - ib) || (animSize(v, b) - animSize(v, a));
        });
    };
    // 하나씩 차례로 들어오는 단계인가(anim.seq[단계]) — 그런 단계는 부품 수만큼 길게(animSeqSec)
    var animSeqOf = function (v, s) { return !!((((v.sheet && v.sheet.anim) || {}).seq || {})[s.key]); };
    // 단계마다 속도(anim.spd[단계] — 0.5× 천천히 … 2× 빠르게) [2026-12-08 사용자 요청] — 중요한 단계는 천천히, 뻔한 단계는 빨리
    var animSpd = function (v, s) { var x = s && (((v.sheet && v.sheet.anim) || {}).spd || {})[s.key]; return x > 0 ? x : 1; };
    var animDur = function (v, s) {
        if (!s) return 1;
        var base = 1;
        if (animSeqOf(v, s)) {
            var offG = ((v.sheet && v.sheet.anim) || {}).offG || {}, m = s.gids.filter(function (g) { return !offG[g]; }).length;
            base = Math.max(1, m * C.animSeqSec / C.animStepSec);
        }
        return base / animSpd(v, s);
    };
    // 🎥 단계별 카메라 시점 [2026-12-08 사용자 요청] — anim.cam[단계] = {p:[카메라], t:[바라보는 곳]}.
    //    시점을 저장한 단계가 끝날 때(t = 그 단계+1) 그 시점에 닿는다 — 그 단계가 움직이는 동안만 앞 시점에서 옮겨 가고, 사이 단계는 그대로.
    //    첫 시점 앞의 단계는 첫 시점 그대로. 재생 중이 아니어도 시간(t)이 바뀔 때만 맞춘다 — 멈춘 동안은 사람이 돌려 볼 수 있다.
    var animCamAt = function (v, t) {
        var A = (v.sheet && v.sheet.anim) || {}, cams = A.cam || {}, ks = [];
        v.anim.S.on.forEach(function (s, i) { if (cams[s.key]) ks.push({ i: i, c: cams[s.key] }); });
        if (!ks.length) return null;
        if (t <= ks[0].i) return ks[0].c;
        for (var j = ks.length - 1; j >= 0; j--) {
            var k = ks[j];
            if (t >= k.i + 1) return k.c;
            if (t > k.i) { var prev = j ? ks[j - 1].c : k.c, e = animEase(t - k.i), mix = function (x, y) { return x.map(function (q, n) { return q + (y[n] - q) * e; }); }; return { p: mix(prev.p, k.c.p), t: mix(prev.t, k.c.t) }; }
        }
        return ks[0].c;
    };
    var animCamApply = function (v, force) {
        var a = v.anim; if (!a || a.camOff) return;
        if (!force && a.camT === a.t) return;
        a.camT = a.t;
        var c = animCamAt(v, a.t); if (!c) return;
        v.controls.upright(); v.camera.position.fromArray(c.p); v.controls.target.fromArray(c.t);
        v.camera.lookAt(v.controls.target); v.controls.update();
    };
    var animEase = function (k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
    var animPose = function (v) {
        var a = v.anim, S = a.S, t = a.t, cur = Math.max(0, Math.ceil(t - 1e-6) - 1);
        v.parts.forEach(function (p) { p.visible = false; p.position.set(0, 0, 0); if (p.material.emissive) p.material.emissive.setHex(0); });
        S.on.forEach(function (s, i) {
            var k = Math.min(1, Math.max(0, t - i)); if (k <= 0) return;
            var d = [0, 0, 0]; d[S.ax] = s.dir * S.dist * (1 - animEase(k));
            var hl = i === cur && a.hl, offG = ((v.sheet && v.sheet.anim) || {}).offG || {};
            var gs = animOrderG(v, s).filter(function (g) { return !offG[g]; }), M = gs.length, seq = animSeqOf(v, s) && M > 1;
            // ⋯ 차례로: 부품 m 은 단계 시간 안에서 자기 구간에만 움직인다(조금씩 겹치게)
            var w = seq ? Math.min(1, Math.max(1 / M, C.animSeqOverlap / M + 1 / M)) : 1;
            gs.forEach(function (g, m) {
                var k2 = seq ? Math.min(1, Math.max(0, (k - m * (1 - w) / (M - 1)) / w)) : k;
                if (k2 <= 0) return;
                var dd = [0, 0, 0], e2 = 1 - animEase(k2); dd[S.ax] = s.dir * S.dist * e2;
                // ✣ 혼합이 켜져 있으면 판과 나란한 방향으로도 바깥에서 날아온다(혼합 분해 모양 그대로) — 2026-12-08 사용자 요청
                if (v.mix && v.grpDir[g]) { var gv = v.grpDir[g].toArray(); [0, 1, 2].forEach(function (q) { if (q !== S.ax) dd[q] = gv[q] * C.explodeMax * C.mixRadial * C.animMixScale * e2; }); }
                var hl2 = hl && (!seq || k2 < 1 || m === M - 1 || k >= 1);
                (v.groups[g] || []).forEach(function (p) { p.visible = true; p.position.set(dd[0], dd[1], dd[2]); if (hl2 && p.material.emissive) p.material.emissive.setHex(C.animHlColor); });
            });
        });
        if (v.hGroup) v.hGroup.visible = false;
        animCamApply(v);
        animBarSync(v);
        render(v);
    };
    var animBarSync = function (v) {
        var a = v.anim, bar = v.host.querySelector('.b3-anim'); if (!bar || !a) return;
        var n = a.S.on.length, t = a.t, cur = Math.max(0, Math.ceil(t - 1e-6) - 1), s = a.S.on[cur];
        var lab = bar.querySelector('.b3-anim-lab');
        if (lab) lab.textContent = _t('단계 ', 'Step ') + (t <= 1e-6 ? 0 : Math.min(n, Math.ceil(t - 1e-6))) + ' / ' + n + (s && t > 1e-6 ? ' · ' + s.name : '');
        // 💬 단계 자막 — 지금 단계에 적어 둔 설명을 화면 위 가운데에(영상에도 같은 글)
        var capTx = s && t > 1e-6 ? animCapOf(v, s) : '';
        if (a.capEdit != null && s && s.key === a.capEdit) capTx = a.capDraft != null ? a.capDraft : capTx;   // 쓰는 중 = 미리보기
        capSet(v, capTx, a.capEdit != null);
        var r = bar.querySelector('[data-b3at]'); if (r && document.activeElement !== r) { r.max = String(n * 100); r.value = String(Math.round(t * 100)); }
        var pb = bar.querySelector('[data-b3a="play"]'); if (pb) { var on = !!a.playing; if (pb.dataset.on !== String(on)) { pb.dataset.on = String(on); pb.textContent = on ? '⏸' : '▶'; pb.title = on ? _t('멈춤 (Space)', 'Pause (Space)') : _t('재생 (Space)', 'Play (Space)'); } }
        var lst = v.host.querySelector('.b3-anim-list');
        if (lst) lst.querySelectorAll('[data-b3arow]').forEach(function (row) { var k = row.getAttribute('data-b3arow'), i = a.S.on.findIndex(function (q) { return q.key === k; }); row.style.background = i === cur && t > 1e-6 ? '#e6f7e9' : ''; row.style.opacity = i >= 0 && i < t - 1e-6 ? 1 : 0.6; });
    };
    var animListRender = function (v) {
        var box = v.host.querySelector('.b3-anim-list-rows'); if (!box || !v.anim) return;
        var all = v.anim.S.all, onIx = 0, A = (v.sheet && v.sheet.anim) || {}, offG = A.offG || {}, exp = v.anim.exp = v.anim.exp || {};
        var ib = window._uiBtnStyle ? window._uiBtnStyle('', true) : '';
        // 부품 줄(펼쳤을 때) — 체크 = 이 부품을 애니메이션에 넣기 · ⤴ 따로 단계로 / ⤵ 원래 단계로
        var kids = function (s) {
            if (!exp[s.key]) return '';
            var og = animOrderG(v, s), seq = animSeqOf(v, s);
            return og.map(function (g, m) {
                var own = !!(A.own || {})[g], sm = animSmallOf(v, g), pk = _esc(s.key + '|' + g);
                return '<div data-b3akid="' + _esc(g) + '" data-b3astep="' + _esc(s.key) + '" draggable="true" title="' + _esc(_t('끌어서 이 단계 안 순서 바꾸기', 'Drag to reorder')) + '" style="cursor:grab; display:flex; align-items:center; gap:4px; padding:2px 6px 2px 30px; border-bottom:1px solid #f8f9fa; background:#fafbfc; font-size:11.5px;">'
                    + (seq ? '<b style="min-width:16px; color:#888; font-weight:600;">' + (m + 1) + '</b>' : '')
                    + '<input type="checkbox" data-b3aig="' + _esc(g) + '"' + (offG[g] ? '' : ' checked') + ' title="' + _esc(_t('이 부품을 애니메이션에 넣기', 'Include this part')) + '" style="margin:0;">'
                    + '<span title="' + _esc(gName(v, g)) + '" style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;' + (offG[g] ? ' color:#aaa; text-decoration:line-through;' : '') + '">' + (sm ? '🔩 ' : '') + _esc(gName(v, g)) + '</span>'
                    + (s.gids.length > 1 || own ? '<button data-b3a="own:' + _esc(g) + '" title="' + _esc(own ? _t('원래 단계로 합치기', 'Merge back') : _t('이 부품만 따로 한 단계로', 'Own step')) + '" style="' + ib + '">' + (own ? '⤵' : '⤴') + '</button>' : '')
                    + (og.length > 1 ? '<button data-b3a="pu:' + pk + '" title="' + _esc(_t('이 단계 안에서 먼저 — 차례로 들어오게 바뀝니다', 'Earlier within step')) + '" style="' + ib + '"' + (m ? '' : ' disabled') + '>▲</button>'
                        + '<button data-b3a="pd:' + pk + '" title="' + _esc(_t('이 단계 안에서 나중에', 'Later within step')) + '" style="' + ib + '"' + (m < og.length - 1 ? '' : ' disabled') + '>▼</button>' : '')
                    + '</div>';
            }).join('');
        };
        // 💬 자막 입력칸 — Enter = 줄바꿈 · Ctrl+Enter = 저장 · Esc = 취소 · 쓰는 대로 화면 자막이 바뀐다
        var capEditor = function (s) {
            if (v.anim.capEdit !== s.key) return '';
            return '<div style="padding:4px 6px 6px 30px; background:#fffbe6; border-bottom:1px solid #f1f3f5;">'
                + '<textarea data-b3acap rows="3" placeholder="' + _esc(_t('예: 보드를 베이스에 올리고 나사 4개 체결', 'e.g. Place the board and fasten 4 screws')) + '" style="width:100%; box-sizing:border-box; resize:vertical; min-height:52px; border:1px solid #cfd8e3; border-radius:6px; padding:4px 6px; font-size:12px; line-height:1.4; font-family:inherit;">' + _esc(v.anim.capDraft || '') + '</textarea>'
                + '<div style="display:flex; gap:4px; align-items:center; margin-top:4px; font-size:11px; color:#888;">'
                + '<span style="flex:1;">' + _esc(_t('Enter 줄바꿈 · Ctrl+Enter 저장 · Esc 취소', 'Enter newline · Ctrl+Enter save · Esc cancel')) + '</span>'
                + '<button data-b3a="capdel:' + _esc(s.key) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle('danger') : '') + '">' + _esc(_t('지우기', 'Delete')) + '</button>'
                + '<button data-b3a="capno:' + _esc(s.key) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle() : '') + '">' + _esc(_t('취소', 'Cancel')) + '</button>'
                + '<button data-b3a="capok:' + _esc(s.key) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle('accent') : '') + '">' + _esc(_t('저장', 'Save')) + '</button></div></div>';
        };
        box.innerHTML = all.map(function (s, i) {
            var no = s.on ? ++onIx : '', nOff = s.gids.filter(function (g) { return offG[g]; }).length;
            return '<div data-b3arow="' + _esc(s.key) + '" draggable="true" style="cursor:grab; display:flex; align-items:center; gap:4px; padding:3px 6px; border-bottom:1px solid #f1f3f5;">'
                + '<button data-b3a="exp:' + _esc(s.key) + '" title="' + _esc(_t('부품 보기 — 부품마다 빼기·따로 단계', 'Show parts')) + '" style="' + ib + ' width:20px;">' + (exp[s.key] ? '▾' : '▸') + '</button>'
                + '<input type="checkbox" data-b3ai="' + _esc(s.key) + '"' + (s.on ? ' checked' : '') + ' title="' + _esc(_t('애니메이션에 넣기', 'Include in animation')) + '" style="margin:0;">'
                + '<span data-b3a="go:' + _esc(s.key) + '" title="' + _esc(_t('이 단계까지 조립해 보기', 'Go to this step')) + '" style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; cursor:pointer;' + (s.on ? '' : ' color:#aaa; text-decoration:line-through;') + '">'
                + (no ? '<b style="display:inline-block; min-width:18px; color:var(--ui-accent,#00707d);">' + no + '</b>' : '') + (s.kind === 'S' ? '🔩 ' : '') + _esc(s.name)
                + ' <span style="color:#888;">(' + (s.gids.length - nOff) + (nOff ? '/' + s.gids.length : '') + ')</span></span>'
                + (function () { var tx = animCapOf(v, s);
                    return '<button data-b3a="cap:' + _esc(s.key) + '" title="' + _esc(tx ? _t('자막: ', 'Caption: ') + tx + _t('\n— 누르면 고치기(비우면 지움)', '\n— click to edit') : _t('이 단계 설명 자막 넣기 — 재생·영상에서 화면 위에 보인다', 'Add a caption for this step')) + '" style="' + ib + (tx ? ' background:#fff3bf; box-shadow:inset 0 0 0 1px #f59f00;' : ' opacity:.55;') + '">💬</button>'; })()
                + (function () { var cs = !!((A.cam || {})[s.key]);
                    return '<button data-b3a="cam:' + _esc(s.key) + '" title="' + _esc(cs ? _t('저장된 시점 있음 — 누르면 지금 화면 시점으로 바꿔 저장', 'Camera saved — click to overwrite with current view') : _t('지금 화면 시점을 이 단계 시점으로 저장 — 재생하면 이 단계에서 이 시점으로 옮겨 간다', 'Save current view for this step')) + '" style="' + ib + (cs ? ' background:#e7f1ff; box-shadow:inset 0 0 0 1px #4dabf7;' : ' opacity:.55;') + '">📷</button>'
                        + (cs ? '<button data-b3a="camx:' + _esc(s.key) + '" title="' + _esc(_t('이 단계 시점 지우기', 'Clear camera')) + '" style="' + ib + ' width:16px; color:#c92a2a;">×</button>' : ''); })()
                + (function () { var sp = animSpd(v, s); return '<button data-b3a="spd:' + _esc(s.key) + '" title="' + _esc(_t('이 단계 속도 — 누를 때마다 ' + C.animStepSpeeds.join('× → ') + '× (중요한 단계는 천천히, 뻔한 단계는 빠르게)', 'Speed of this step')) + '" style="' + ib + ' width:auto; padding:0 4px; font-size:10.5px;' + (sp !== 1 ? ' background:#fff3cd; box-shadow:inset 0 0 0 1px #f59f00;' : '') + '">' + sp + '×</button>'; })()
                + (s.gids.length > 1 ? '<button data-b3a="seq:' + _esc(s.key) + '" title="' + _esc(animSeqOf(v, s) ? _t('지금: 하나씩 차례로 — 누르면 한꺼번에', 'Now: one by one — click for together') : _t('지금: 한꺼번에 — 누르면 부품이 정한 순서대로 하나씩', 'Now: together — click for one by one')) + '" style="' + ib + (animSeqOf(v, s) ? ' background:#e6f7e9; box-shadow:inset 0 0 0 2px #4cd137;' : '') + '">⋯</button>' : '')
                + (s.gids.length > 1 ? '<button data-b3a="splitall:' + _esc(s.key) + '" title="' + _esc(_t('이 단계 부품을 하나씩 단계로 풀기', 'One step per part')) + '" style="' + ib + '">✂</button>' : '')
                + '<button data-b3a="up:' + _esc(s.key) + '" title="' + _esc(_t('앞으로', 'Earlier')) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle('', true) : '') + '"' + (i ? '' : ' disabled') + '>▲</button>'
                + '<button data-b3a="dn:' + _esc(s.key) + '" title="' + _esc(_t('뒤로', 'Later')) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle('', true) : '') + '"' + (i < all.length - 1 ? '' : ' disabled') + '>▼</button></div>' + capEditor(s) + kids(s);
        }).join('') || '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('단계가 없습니다', 'No steps')) + '</div>';
        animBarSync(v);
    };
    // sheet.anim 고치기 — 되돌리기(Ctrl+Z)를 타도록 지금 데이터 객체에 쓰고 dirty
    var animWrite = function (v, fn) {
        var ii = I(), d = ii.dataW ? ii.dataW() : null, cur = d ? d.sheets.filter(function (s2) { return s2.id === v.sheet.id; })[0] : v.sheet;
        if (!cur) return;
        cur.anim = cur.anim || {}; fn(cur.anim); v.sheet = cur;
        if (ii.dirty) ii.dirty();
        animRebuild(v);
    };
    var animRebuild = function (v) {
        if (!v.anim) return;
        var n0 = v.anim.S ? v.anim.S.on.length : 0;
        v.anim.S = animSteps(v.sheet, v);
        if (n0 && v.anim.t >= n0 - 1e-6) v.anim.t = v.anim.S.on.length;   // 끝에 있었으면 끝 그대로
        v.anim.t = Math.min(v.anim.t, v.anim.S.on.length); v.anim.target = Math.min(v.anim.target, v.anim.S.on.length);
        var sm = v.host.querySelector('[data-b3am]'); if (sm) sm.value = (v.sheet.anim && v.sheet.anim.small) || 'with';
        animCapSelSync(v);
        animListRender(v); animPose(v);
    };
    var animTick = function (v) {
        var a = v.anim;
        if (!a || a.raf) return;
        var last = performance.now();
        var step = function (now) {
            a.raf = 0;
            if (!v.anim || !v.host.isConnected) { if (v.anim) v.anim.playing = false; return; }
            var dt = Math.min(0.1, (now - last) / 1000); last = now;
            var n = a.S.on.length, ci = a.target >= a.t ? Math.floor(a.t + 1e-6) : Math.ceil(a.t - 1e-6) - 1;
            var sp = dt * a.speed / (C.animStepSec * animDur(v, a.S.on[Math.max(0, Math.min(n - 1, ci))]));   // 차례로 단계는 더 길게
            if (a.playing) a.target = a.dirn > 0 ? n : 0;
            if (a.hold > 0) { a.hold -= dt; }
            else if (Math.abs(a.target - a.t) > 1e-6) {
                a.t += Math.sign(a.target - a.t) * Math.min(sp, Math.abs(a.target - a.t));
                if (a.playing && Math.abs(a.t - Math.round(a.t)) < 1e-6 && a.t > 0 && a.t < n) a.hold = C.animPauseSec / a.speed;   // 단계 사이 잠깐 쉼
                if (a.playing && !a.loop && Math.abs(a.target - a.t) <= 1e-6) a.playing = false;   // 끝에 닿은 그 프레임에 멈춤(한 프레임 늦으면 ◀ 가 계속 뒤로 갔다)
            } else if (a.playing) {
                if (a.loop) { a.hold = 0.8; a.t = a.dirn > 0 ? 0 : n; }
                else a.playing = false;
            } else if (a.rec) {   // ⏺ 끝난 뒤 잠깐 멈춘 화면까지 찍고 끝
                a.rec.tail -= dt;
                if (a.rec.tail <= 0) { animPose(v); recFrame(v); recFinish(v); return; }
            }
            animPose(v);
            if (a.rec) recFrame(v);
            if (a.playing || Math.abs(a.target - a.t) > 1e-6 || a.hold > 0 || a.rec) a.raf = requestAnimationFrame(step);
        };
        a.raf = requestAnimationFrame(step);
    };
    var animCmd = function (v, cmd) {
        var a = v.anim; if (!a) return;
        var n = a.S.on.length, c = cmd.split(':')[0], key = cmd.slice(c.length + 1);
        if (c === 'play') {
            if (a.playing) { a.playing = false; a.target = a.dirn > 0 ? Math.ceil(a.t - 1e-6) : Math.floor(a.t + 1e-6); }   // 멈춤 — 하던 단계는 마저
            else { if (a.dirn > 0 && a.t >= n - 1e-6) a.t = 0; if (a.dirn < 0 && a.t <= 1e-6) a.t = n; a.playing = true; a.hold = 0; }
        }
        // 한 칸 — 재생 중이었으면 지금 자리에서, 멈춰서 한 칸 가는 중이면 가던 자리 다음 칸(연타 = 여러 칸)
        else if (c === 'next') { var b0 = a.playing ? a.t : Math.max(a.t, a.target); a.playing = false; a.hold = 0; a.target = Math.min(n, Math.floor(b0 + 1e-6) + 1); }
        else if (c === 'prev') { var b1 = a.playing ? a.t : Math.min(a.t, a.target); a.playing = false; a.hold = 0; a.target = Math.max(0, Math.ceil(b1 - 1e-6) - 1); }
        else if (c === 'first') { a.playing = false; a.hold = 0; a.t = a.target = 0; a.camT = -1; }
        else if (c === 'last') { a.playing = false; a.hold = 0; a.t = a.target = n; a.camT = -1; }
        else if (c === 'go') { var i = a.S.on.findIndex(function (s) { return s.key === key; }); if (i >= 0) { a.playing = false; a.hold = 0; a.target = i + 1; if (a.t > i + 1) a.t = i; } }
        else if (c === 'dir') { a.dirn = -a.dirn; if (a.playing) a.target = a.dirn > 0 ? n : 0; animDirSync(v); }
        else if (c === 'mix') { v.mix = !v.mix; if (v.mix) v.axial = true; paintToggles(v); }
        else if (c === 'loop') { a.loop = !a.loop; var lb = v.host.querySelector('[data-b3a="loop"]'); if (lb) { lb.style.background = a.loop ? '#e6f7e9' : ''; lb.style.boxShadow = a.loop ? 'inset 0 0 0 2px #4cd137' : ''; } }
        else if (c === 'hl') { a.hl = !a.hl; var hb = v.host.querySelector('[data-b3a="hl"]'); if (hb) { hb.style.background = a.hl ? '#e6f7e9' : ''; hb.style.boxShadow = a.hl ? 'inset 0 0 0 2px #4cd137' : ''; } }
        else if (c === 'list') { var L0 = v.host.querySelector('.b3-anim-list'); if (L0) { L0.style.display = L0.style.display === 'none' ? 'flex' : 'none'; if (L0.style.display !== 'none') animListRender(v); } }
        else if (c === 'flip') { animWrite(v, function (A) { A.order = a.S.all.map(function (s) { return s.key; }).reverse(); }); return; }
        else if (c === 'auto') { animWrite(v, function (A) { delete A.order; }); _toast(_t('순서를 자동(쌓인 순서)으로 되돌렸습니다', 'Order reset to automatic'), 'info', 1500); return; }
        else if (c === 'up' || c === 'dn') {
            var keys = a.S.all.map(function (s) { return s.key; }), i2 = keys.indexOf(key), j = c === 'up' ? i2 - 1 : i2 + 1;
            if (i2 < 0 || j < 0 || j >= keys.length) return;
            keys[i2] = keys[j]; keys[j] = key;
            animWrite(v, function (A) { A.order = keys; }); return;
        }
        else if (c === 'cap') {   // 💬 목록 안에 입력칸을 연다(다시 누르면 닫기) — 그 단계로 가서 쓰는 대로 화면에 미리보기
            if (a.capEdit === key) { capClose(v, true); return; }
            if (a.capEdit != null) capClose(v, true);
            var stc = a.S.all.filter(function (q) { return q.key === key; })[0]; if (!stc) return;
            a.capEdit = key; a.capDraft = animCapOf(v, stc);
            var oi = a.S.on.indexOf(stc); if (oi >= 0) { a.playing = false; a.hold = 0; a.t = a.target = oi + 1; }
            animListRender(v); animPose(v);
            var ta = v.host.querySelector('[data-b3acap]'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
            return;
        }
        else if (c === 'capok') { capClose(v, true); return; }
        else if (c === 'capno') { capClose(v, false); return; }
        else if (c === 'capdel') { a.capDraft = ''; capClose(v, true); return; }
        else if (c === 'cam') {
            var cp = v.camera.position.toArray(), ct = v.controls.target.toArray(), r3 = function (x) { return x.map(function (q) { return Math.round(q * 100) / 100; }); };
            a.camT = a.t;   // 방금 저장한 시점에서 바로 튀지 않게
            animWrite(v, function (A) { A.cam = A.cam || {}; A.cam[key] = { p: r3(cp), t: r3(ct) }; });
            _toast(_t('이 단계 시점을 저장했습니다', 'Camera saved for this step'), 'info', 1500); return;
        }
        else if (c === 'camx') { animWrite(v, function (A) { if (A.cam) delete A.cam[key]; }); return; }
        else if (c === 'camf') { a.camOff = !a.camOff; animCamSync(v); if (!a.camOff) animCamApply(v, true); render(v); return; }
        else if (c === 'spd') {
            var stq = a.S.all.filter(function (q) { return q.key === key; })[0]; if (!stq) return;
            var L2 = C.animStepSpeeds, cur2 = animSpd(v, stq), ni = (L2.indexOf(cur2) + 1) % L2.length;
            animWrite(v, function (A) { A.spd = A.spd || {}; if (L2[ni] === 1) delete A.spd[key]; else A.spd[key] = L2[ni]; }); return;
        }
        else if (c === 'seq') { animWrite(v, function (A) { A.seq = A.seq || {}; if (A.seq[key]) delete A.seq[key]; else A.seq[key] = true; }); return; }
        else if (c === 'pu' || c === 'pd') {   // 단계 안 부품 순서 — 바꾸면 그 단계는 하나씩 차례로
            var sk = key.slice(0, key.lastIndexOf('|')), pg = key.slice(key.lastIndexOf('|') + 1);
            var stp = a.S.all.filter(function (q) { return q.key === sk; })[0]; if (!stp) return;
            var og = animOrderG(v, stp), pi = og.indexOf(pg), pj = c === 'pu' ? pi - 1 : pi + 1;
            if (pi < 0 || pj < 0 || pj >= og.length) return;
            og[pi] = og[pj]; og[pj] = pg;
            a.exp = a.exp || {}; a.exp[sk] = true;
            animWrite(v, function (A) { A.porder = A.porder || {}; A.porder[sk] = og; A.seq = A.seq || {}; A.seq[sk] = true; }); return;
        }
        else if (c === 'exp') { a.exp = a.exp || {}; a.exp[key] = !a.exp[key]; animListRender(v); return; }
        else if (c === 'own') { a.exp = a.exp || {}; a.exp['G:' + key] = true; animWrite(v, function (A) { A.own = A.own || {}; if (A.own[key]) delete A.own[key]; else A.own[key] = true; }); return; }
        else if (c === 'splitall') {
            var st = a.S.all.filter(function (q) { return q.key === key; })[0]; if (!st) return;
            var gs = st.gids.slice().sort(function (x, y) { var p1 = v.grpSize[x], p2 = v.grpSize[y]; return (p2 ? p2.x * p2.y * p2.z : 0) - (p1 ? p1.x * p1.y * p1.z : 0); }).slice(1);   // 가장 큰 것은 원래 단계에 남김
            animWrite(v, function (A) { A.own = A.own || {}; gs.forEach(function (g) { A.own[g] = true; }); });
            _toast(_t('부품 ' + gs.length + '개를 따로 단계로 풀었습니다 — ⤵ 로 다시 합치기', 'Split into steps'), 'info', 2000); return;
        }
        else if (c === 'rec') { if (a.rec) recFinish(v); else recStart(v); return; }
        else if (c === 'close') { animStop(v); return; }
        animTick(v); animPose(v);
    };
    // ── ⏺ 영상 저장 [2026-12-08 사용자 요청 "애니메이션 영상으로 저장"] — 3D 화면 + 단계 자막을 2D 캔버스에 옮겨 그리며 MediaRecorder 로.
    //    처음부터 끝까지(지금 방향으로) 한 번 재생하고 파일로 내려받는다. 다시 누르면 거기까지 저장. ⚠️ 창이 가려지면(다른 탭) 그동안 멈춘다.
    var recFrame = function (v) {
        var r = v.anim && v.anim.rec; if (!r) return;
        var src = v.renderer.domElement;
        drawNow(v);   // 같은 순간에 옮겨야 WebGL 버퍼가 비어 있지 않다
        var c = r.ctx, W = r.cv.width, H = r.cv.height;
        c.fillStyle = '#eef1f4'; c.fillRect(0, 0, W, H);
        c.drawImage(src, 0, 0, W, H);
        var cap = (v.anim && v.anim.capCur) || '', capA = v.anim && v.anim.capAlpha != null ? v.anim.capAlpha : 1;
        if (cap && capA > 0) {
            c.globalAlpha = capA;   // 서서히 나타나고 사라지기 — 화면과 같은 값   // 💬 단계 자막 — 위 가운데, 폭에 맞춰 줄바꿈
            var cst = animCapStyle(v), fsC = Math.max(12, Math.round(H / 24 * cst.size.f)), maxW = W * 0.78, lines = [];
            c.font = '700 ' + fsC + 'px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
            cap.split('\n').forEach(function (para) {
                var line = '';
                Array.from(para).forEach(function (ch) { if (c.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch; });
                lines.push(line);
            });
            var lh = Math.round(fsC * 1.4), bw = Math.min(maxW, Math.max.apply(null, lines.map(function (l) { return c.measureText(l).width; }))) + fsC * 1.4, bh = lh * lines.length + fsC * 0.8, bx = (W - bw) / 2, by = cst.pos === 'top' ? Math.round(H * 0.05) : (cst.pos === 'middle' ? Math.round((H - bh) / 2) : Math.round(H - bh - Math.max(14, H / 32) * 3.4));   // 아래 = 단계 이름 자막 위
            if (cst.alpha > 0) { c.fillStyle = capRgba(cst.bg, cst.alpha); c.fillRect(bx, by, bw, bh); }
            c.textAlign = 'center';
            var lumV = (function (h) { var n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; })(cst.fg);
            lines.forEach(function (l, i) {
                var yy = by + fsC * 0.4 + lh * i + fsC;
                if (cst.alpha < 0.5) { c.lineWidth = Math.max(2, fsC / 8); c.strokeStyle = lumV > 0.5 ? '#000' : '#fff'; c.lineJoin = 'round'; c.strokeText(l, W / 2, yy); }
                c.fillStyle = cst.fg; c.fillText(l, W / 2, yy);
            });
            c.textAlign = 'left'; c.globalAlpha = 1;
        }
        var lab = (v.host.querySelector('.b3-anim-lab') || {}).textContent || '';
        if (lab) {
            var fs = Math.max(14, Math.round(H / 32));
            c.font = '600 ' + fs + 'px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
            var tw = Math.min(W - 2 * fs, c.measureText(lab).width), pad = Math.round(fs * 0.6);
            c.fillStyle = 'rgba(255,255,255,.88)'; c.fillRect(fs, H - fs * 2.6, tw + pad * 2, fs * 1.7);
            c.fillStyle = '#212529'; c.fillText(lab, fs + pad, H - fs * 1.35, W - 2 * fs - pad * 2);
        }
        r.frames++;
    };
    var recSync = function (v) {
        var b = v.host.querySelector('[data-b3a="rec"]'); if (!b) return;
        var on = !!(v.anim && v.anim.rec);
        b.textContent = on ? '⏹ ' + _t('녹화 끝', 'Stop') : '⏺ ' + _t('영상 저장', 'Save video');
        b.style.color = on ? '#c92a2a' : ''; b.style.borderColor = on ? '#c92a2a' : '';
    };
    var recStart = function (v) {
        var a = v.anim;
        if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { _toast(_t('이 브라우저는 화면 녹화를 지원하지 않습니다(크롬·엣지 최신판 필요)', 'Recording not supported'), 'error', 3000); return; }
        var type = C.recTypes.filter(function (t) { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } })[0];
        if (!type) { _toast(_t('저장할 수 있는 영상 형식이 없습니다', 'No video format available'), 'error', 3000); return; }
        var src = v.renderer.domElement, cv = document.createElement('canvas');
        cv.width = src.width - (src.width % 2); cv.height = src.height - (src.height % 2);   // H.264 는 짝수 크기
        var stream = cv.captureStream(C.recFps), mr, chunks = [];
        try { mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: C.recBps }); }
        catch (e) { _toast(_t('녹화를 시작하지 못했습니다: ', 'Could not start recording: ') + (e && e.message || e), 'error', 3000); return; }
        mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        mr.onerror = function (e) { if (window._issueLog) try { window._issueLog({ kind: 'bomplace3d-rec', result: { ok: false, errorRaw: String(e && e.error || e) } }); } catch (x) { /* 무시 */ } };
        var n = a.S.on.length;
        a.rec = { cv: cv, ctx: cv.getContext('2d'), mr: mr, chunks: chunks, type: type, tail: C.recHeadSec, frames: 0, t0: Date.now() };
        a.loop = false; a.playing = true; a.t = a.target = a.dirn > 0 ? 0 : n; a.hold = C.recHeadSec;
        recFrame(v);
        mr.start(500);
        recSync(v);
        status(v, _t('⏺ 녹화 중 — 끝까지 재생되면 저장합니다 · ⏹ 를 누르면 거기까지 저장 · 이 창을 가리지 마세요', 'Recording…'));
        if (a.raf) { cancelAnimationFrame(a.raf); a.raf = 0; }
        animTick(v);
    };
    var recFinish = function (v) {
        var a = v.anim, r = a && a.rec; if (!r) return;
        a.rec = null; a.playing = false; a.target = a.t; a.hold = 0; recSync(v);   // 거기서 멈춤(목표를 안 지우면 끝까지 계속 갔다)
        var done = false, finish = function () {
            if (done) return; done = true;
            var blob = new Blob(r.chunks, { type: r.type.split(';')[0] });
            if (!blob.size) { _toast(_t('녹화된 내용이 없습니다', 'Nothing recorded'), 'error', 3000); status(v, _t('녹화된 내용이 없습니다 — ⏺ 로 다시 녹화하세요(창을 가리지 말 것)', 'Nothing recorded')); return; }
            var ext = /mp4/.test(r.type) ? 'mp4' : 'webm', base = String(((v.sheet || {}).file || {}).name || (v.sheet || {}).name || '3D').replace(/\.[^.]+$/, '').replace(/^\d{8}_\d{6}_\d+_/, '');   // NAS 에 올릴 때 붙은 날짜·번호 앞머리는 뗀다
            var d = new Date(), pad = function (x) { return (x < 10 ? '0' : '') + x; };
            var nm = (_t('조립순서_', 'Assembly_') + base + '_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes()) + '.' + ext).replace(/[\\/:*?"<>|]/g, '-');
            var url = URL.createObjectURL(blob), el = document.createElement('a');
            el.href = url; el.download = nm; document.body.appendChild(el); el.click(); el.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
            v.lastRec = { name: nm, size: blob.size, type: blob.type, frames: r.frames };
            status(v, _t('💾 영상 저장: ', '💾 Saved: ') + nm + ' (' + (blob.size / 1048576).toFixed(1) + 'MB · ' + Math.round((Date.now() - r.t0) / 1000) + _t('초', 's') + ')');
            _toast(_t('영상을 저장했습니다: ', 'Video saved: ') + nm, 'success', 2500);
        };
        // 녹화기가 이미 스스로 멈춰 있으면(오류·스트림 끊김) stop 이 신호를 다시 주지 않는다 — 그때까지 모인 것으로 바로 저장
        if (r.mr.state === 'inactive') { setTimeout(finish, 0); return; }
        r.mr.onstop = finish;
        try { r.mr.stop(); } catch (e) { setTimeout(finish, 0); }
    };
    var animFind = function (v, gid) {
        var a = v.anim, st = a.S.all.filter(function (q) { return q.gids.indexOf(gid) >= 0; })[0]; if (!st) return;
        var L0 = v.host.querySelector('.b3-anim-list'); if (L0) L0.style.display = 'flex';
        a.exp = a.exp || {}; a.exp[st.key] = true; animListRender(v);
        var row = v.host.querySelector('.b3-anim-list [data-b3akid="' + (window.CSS && CSS.escape ? CSS.escape(gid) : gid) + '"]');
        if (row) { row.scrollIntoView({ block: 'nearest' }); row.style.background = '#fff3cd'; setTimeout(function () { row.style.background = '#fafbfc'; }, 1500); }
        status(v, _t('이 부품: ', 'Part: ') + gName(v, gid) + ' — ' + _t('단계 ', 'step ') + (a.S.on.indexOf(st) + 1 || '-') + ' · ' + _t('체크로 빼기 · ⤴ 따로 단계', 'uncheck to exclude · ⤴ own step'));
    };
    var animCamSync = function (v) {
        var b = v.host.querySelector('[data-b3a="camf"]'); if (!b || !v.anim) return;
        var on = !v.anim.camOff; b.style.background = on ? '#e6f7e9' : ''; b.style.boxShadow = on ? 'inset 0 0 0 2px #4cd137' : '';
    };
    // 입력칸 닫기 — save 면 바뀐 글만 저장(한 번 = Ctrl+Z 한 번), 아니면 버림
    var capClose = function (v, save) {
        var a = v.anim; if (!a || a.capEdit == null) return;
        var key = a.capEdit, st = a.S.all.filter(function (q) { return q.key === key; })[0];
        var nv = String(a.capDraft == null ? '' : a.capDraft).replace(/\s+$/, '').replace(/^\s+/, ''), old = st ? animCapOf(v, st) : '';
        a.capEdit = null; a.capDraft = null;
        if (save && nv !== old) { animWrite(v, function (A) { A.cap = A.cap || {}; if (nv) A.cap[key] = nv; else delete A.cap[key]; }); return; }
        animListRender(v); animPose(v);
    };
    var animCapStyle = function (v) {
        var A = (v.sheet && v.sheet.anim) || {}, cs = A.capStyle || {};
        var sz = C.capSizes.filter(function (q) { return q.k === cs.size; })[0] || C.capSizes[1];
        var ps = C.capPositions.filter(function (q) { return q.k === cs.pos; })[0] || C.capPositions[0];
        var hex = function (x, d) { return /^#[0-9a-f]{6}$/i.test(x || '') ? x : d; };
        var al = typeof cs.alpha === 'number' ? cs.alpha : 0.8;
        return { size: sz, pos: ps.k, bg: hex(cs.bg, C.capColors.bg), fg: hex(cs.fg, C.capColors.fg), alpha: al };
    };
    var capRgba = function (hx, al) { var n = parseInt(hx.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + al + ')'; };
    var animCapPaint = function (v, el) {
        var st = animCapStyle(v);
        el.style.fontSize = st.size.px + 'px';
        el.style.color = st.fg;
        el.style.background = capRgba(st.bg, st.alpha);
        el.style.boxShadow = st.alpha > 0 ? '0 2px 10px rgba(0,0,0,.2)' : 'none';
        // 배경 없음이면 글자 테두리로 읽히게(밝은 글자엔 어두운 테두리, 어두운 글자엔 밝은 테두리)
        var lum = (function (h) { var n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; })(st.fg);
        el.style.textShadow = st.alpha < 0.5 ? (lum > 0.5 ? '0 0 3px #000, 0 0 2px #000' : '0 0 3px #fff, 0 0 2px #fff') : 'none';
        el.style.top = st.pos === 'top' ? '44px' : (st.pos === 'middle' ? '50%' : 'auto');
        var bar = v.host.querySelector('.b3-anim');   // 아래 = 재생 줄 위 — 좁은 창에선 재생 줄이 여러 줄로 접혀 높아진다(실측)
        el.style.bottom = st.pos === 'bottom' ? ((bar && bar.offsetHeight ? bar.offsetHeight + 26 : 50) + 10) + 'px' : 'auto';
        el.style.transform = st.pos === 'middle' ? 'translate(-50%,-50%)' : 'translateX(-50%)';
    };
    // 💬 자막 바꾸기 — 바로 바꾸지 않고 서서히(흐리게 → 글 바꿈 → 진하게). 영상도 같은 값(a.capCur·a.capAlpha)을 그린다.
    var capApply = function (v) {
        var a = v.anim, el = v.host.querySelector('.b3-anim-cap'); if (!a || !el) return;
        if (el.textContent !== (a.capCur || '')) el.textContent = a.capCur || '';
        el.style.display = a.capCur ? 'block' : 'none';
        el.style.opacity = String(a.capAlpha == null ? 1 : a.capAlpha);
        if (a.capCur) animCapPaint(v, el);
    };
    var capSet = function (v, txt, instant) {
        var a = v.anim; if (!a) return;
        a.capTarget = txt || '';
        if (instant || !(C.capFadeSec > 0)) { a.capCur = a.capTarget; a.capAlpha = 1; capApply(v); return; }
        if (a.capCur === a.capTarget && (a.capAlpha >= 1 || !a.capCur)) { capApply(v); return; }
        // 돌고 있는 흐림 고리가 있으면 맡긴다 — 단 250ms 넘게 소식이 없으면(예약이 사라짐, 실측 헤드리스) 다시 건다
        if (a.capRaf && performance.now() - (a.capTick || 0) < 250) return;
        if (a.capRaf) { cancelAnimationFrame(a.capRaf); a.capRaf = 0; }
        var last = performance.now(); a.capTick = last;
        var step = function (now) {
            a.capRaf = 0; a.capTick = performance.now();
            if (!v.anim || !v.host.isConnected) return;
            var d = Math.min(0.1, (now - last) / 1000) / C.capFadeSec; last = now;
            if (a.capCur !== a.capTarget) {
                if (!a.capCur) { a.capCur = a.capTarget; a.capAlpha = 0; }
                else { a.capAlpha = (a.capAlpha == null ? 1 : a.capAlpha) - d; if (a.capAlpha <= 0) { a.capAlpha = 0; a.capCur = a.capTarget; } }
            } else if (a.capCur && a.capAlpha < 1) a.capAlpha = Math.min(1, a.capAlpha + d);
            capApply(v);
            if (a.capCur !== a.capTarget || (a.capCur && a.capAlpha < 1)) a.capRaf = requestAnimationFrame(step);
        };
        a.capRaf = requestAnimationFrame(step);
    };
    var animCapOf = function (v, s) { return String(((((v.sheet && v.sheet.anim) || {}).cap || {})[s.key]) || ''); };
    var animCapSelSync = function (v) {
        var st = animCapStyle(v), a1 = v.host.querySelector('[data-b3acs]'), a2 = v.host.querySelector('[data-b3acp]');
        if (a1) a1.value = st.size.k; if (a2) a2.value = st.pos;
        var a3 = v.host.querySelector('[data-b3acb]'), a4 = v.host.querySelector('[data-b3acf]'), a5 = v.host.querySelector('[data-b3aca]');
        if (a3) a3.value = st.bg; if (a4) a4.value = st.fg; if (a5) a5.value = String(st.alpha);
    };
    var animDirSync = function (v) {
        var b = v.host.querySelector('[data-b3a="dir"]'); if (!b || !v.anim) return;
        b.textContent = v.anim.dirn > 0 ? _t('정방향 · 조립', 'Forward · assemble') : _t('역방향 · 분해', 'Reverse · disassemble');
    };
    var animBarHtml = function () {
        var B = function (a, label, tip, ic) { return '<button data-b3a="' + a + '" title="' + _esc(tip) + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle('', !!ic) : '') + '">' + label + '</button>'; };
        var sel = 'height:22px; border:1px solid #cfd8e3; border-radius:6px; font-size:11.5px; padding:0 4px; background:#fff;';
        return '<div class="b3-anim" style="display:none; position:absolute; left:8px; right:8px; bottom:26px; z-index:4; align-items:center; flex-wrap:wrap; gap:4px; background:rgba(255,255,255,.95); border:1px solid #cfd8e3; border-radius:8px; padding:5px 8px; box-shadow:0 2px 10px rgba(0,0,0,.12); font-size:11.5px; color:#555;">'
            + '<b style="color:var(--ui-accent,#00707d);">🎬 ' + _esc(_t('조립 순서', 'Assembly')) + '</b>'
            + B('first', '⏮', _t('처음 (Home)', 'First (Home)'), 1) + B('prev', '◀', _t('한 단계 뒤로 (←)', 'Step back (←)'), 1)
            + B('play', '▶', _t('재생 (Space)', 'Play (Space)'), 1) + B('next', '▶|', _t('한 단계 앞으로 (→)', 'Step forward (→)'), 1) + B('last', '⏭', _t('끝 (End)', 'Last (End)'), 1)
            + B('dir', _t('정방향 · 조립', 'Forward · assemble'), _t('재생 방향 — 정방향 = 조립(하나씩 들어와 앉는다) / 역방향 = 분해(거꾸로 빠져나간다)', 'Direction'))
            + '<select data-b3asp title="' + _esc(_t('속도', 'Speed')) + '" style="' + sel + '"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>'
            + B('mix', '✣', _t('혼합 분해 모양으로 날아오기 — 쌓인 방향 + 옆으로(도구 줄 ✣ 혼합과 같은 스위치)', 'Fly in along mixed explode'), 1)
            + B('camf', '🎥', _t('단계별 저장 시점 따라가기 — 끄면 카메라를 내가 돌린 대로 둔다(시점 저장은 ☰ 순서의 📷)', 'Follow saved step cameras'), 1)
            + B('loop', '🔁', _t('반복 재생', 'Loop'), 1) + B('hl', '✨', _t('지금 단계 부품 강조', 'Highlight current step'), 1)
            + '<input data-b3at type="range" min="0" max="100" value="0" title="' + _esc(_t('끌어서 원하는 단계로', 'Scrub')) + '" style="flex:1; min-width:90px; height:14px; margin:0 4px;">'
            + '<span class="b3-anim-lab" style="min-width:120px; max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"></span>'
            + '<label title="' + _esc(_t('나사·너트처럼 작은 부품을 애니메이션에서 어떻게 할지', 'Small parts (screws, nuts)')) + '" style="display:inline-flex; align-items:center; gap:3px;">🔩 <select data-b3am style="' + sel + '">'
            + '<option value="with">' + _esc(_t('작은 부품: 붙은 부품과 함께', 'Small: with parent')) + '</option>'
            + '<option value="own">' + _esc(_t('작은 부품: 따로 단계', 'Small: own steps')) + '</option>'
            + '<option value="hide">' + _esc(_t('작은 부품: 빼기(숨김)', 'Small: hide')) + '</option></select></label>'
            + B('rec', '⏺ ' + _t('영상 저장', 'Save video'), _t('처음부터 끝까지(지금 방향으로) 한 번 재생하며 녹화해 영상 파일(mp4, 안 되면 webm)로 저장 — 단계 이름 자막 포함 · 다시 누르면 거기까지 저장', 'Record the animation to a video file'))
            + B('list', '☰ ' + _t('순서', 'Order'), _t('단계 목록 — 체크로 빼기·▲▼ 순서 바꾸기·누르면 그 단계로', 'Step list'))
            + B('close', '✕', _t('애니메이션 끝내기', 'Close animation'), 1)
            + '</div>'
 + '<div class="b3-anim-cap" style="display:none; position:absolute; left:50%; top:44px; transform:translateX(-50%); z-index:4; max-width:70%; padding:8px 16px; border-radius:8px; background:rgba(33,37,41,.78); color:#fff; font-size:15px; font-weight:600; line-height:1.45; text-align:center; white-space:pre-wrap; pointer-events:none; box-shadow:0 2px 10px rgba(0,0,0,.2);"></div>'
            + '<div class="b3-anim-list" style="display:none; position:absolute; right:8px; top:40px; bottom:70px; width:290px; z-index:5; background:#fff; border:1px solid #cfd8e3; border-radius:8px; box-shadow:0 4px 14px rgba(0,0,0,.15); flex-direction:column; overflow:hidden; font-size:12px;">'
            + '<div style="display:flex; gap:4px; align-items:center; padding:6px; border-bottom:1px solid #e3e8ee;"><b style="flex:1; color:var(--ui-accent,#00707d);">' + _esc(_t('조립 단계', 'Steps')) + '</b>'
            + '</div><div style="display:flex; gap:4px; align-items:center; padding:4px 6px; border-bottom:1px solid #e3e8ee; font-size:11.5px; color:#555;">💬 ' + _esc(_t('자막', 'Caption'))
            + '<select data-b3acs title="' + _esc(_t('자막 글자 크기(모든 단계)', 'Caption size')) + '" style="height:22px; border:1px solid #cfd8e3; border-radius:6px; font-size:11.5px; padding:0 4px; background:#fff;">' + C.capSizes.map(function (q) { return '<option value="' + q.k + '"' + (q.k === 'm' ? ' selected' : '') + '>' + _esc(_t(q.ko, q.en)) + '</option>'; }).join('') + '</select>'
            + '<select data-b3acp title="' + _esc(_t('자막 위치(모든 단계)', 'Caption position')) + '" style="height:22px; border:1px solid #cfd8e3; border-radius:6px; font-size:11.5px; padding:0 4px; background:#fff;">' + C.capPositions.map(function (q) { return '<option value="' + q.k + '">' + _esc(_t(q.ko, q.en)) + '</option>'; }).join('') + '</select>'
            + '<input type="color" data-b3acb title="' + _esc(_t('자막 배경색', 'Caption background')) + '" value="' + C.capColors.bg + '" style="width:26px; height:22px; padding:0 1px; border:1px solid #cfd8e3; border-radius:6px; background:#fff; cursor:pointer;">'
            + '<input type="color" data-b3acf title="' + _esc(_t('자막 글자색', 'Caption text color')) + '" value="' + C.capColors.fg + '" style="width:26px; height:22px; padding:0 1px; border:1px solid #cfd8e3; border-radius:6px; background:#fff; cursor:pointer;">'
            + '<select data-b3aca title="' + _esc(_t('자막 배경 진하기', 'Caption box opacity')) + '" style="height:22px; border:1px solid #cfd8e3; border-radius:6px; font-size:11.5px; padding:0 4px; background:#fff;">' + C.capAlphas.map(function (q) { return '<option value="' + q.k + '"' + (q.k === 0.8 ? ' selected' : '') + '>' + _esc(_t(q.ko, q.en)) + '</option>'; }).join('') + '</select>'
            + '<span style="flex:1;"></span>'
            + B('flip', '⇅ ' + _t('뒤집기', 'Reverse'), _t('순서를 거꾸로 — 반대쪽 판부터 조립', 'Reverse order'))
            + B('auto', '↺', _t('자동 순서(쌓인 순서)로 되돌리기', 'Automatic order'), 1)
            + B('list', '✕', _t('닫기', 'Close'), 1) + '</div>'
            + '<div class="b3-anim-list-rows" style="flex:1; min-height:0; overflow-y:auto;"></div>'
            + '<div style="padding:5px 8px; border-top:1px solid #e3e8ee; font-size:11px; color:#888;">' + _esc(_t('단계 = 축 방향 분해의 층 · 🔩 = 작은 부품 단계 · ⊘ 배치 안 함 부품은 안 나옵니다', 'Steps follow the axial layers; excluded parts are hidden')) + '</div></div>';
    };
    var animStart = function (v) {
        if (v.anim) return;
        pickerClose(v);
        v.anim = { t: 0, target: 0, dirn: 1, speed: 1, loop: false, hl: true, playing: false, hold: 0, raf: 0,
            vis: v.parts.map(function (p) { return p.visible; }), hShow: v.hGroup ? v.hGroup.visible : true };
        v.anim.S = animSteps(v.sheet, v);
        var bar = v.host.querySelector('.b3-anim'); if (bar) bar.style.display = 'flex';
        var sm = v.host.querySelector('[data-b3am]'); if (sm) sm.value = (v.sheet.anim && v.sheet.anim.small) || 'with';
        var hb = v.host.querySelector('[data-b3a="hl"]'); if (hb) { hb.style.background = '#e6f7e9'; hb.style.boxShadow = 'inset 0 0 0 2px #4cd137'; }
        animDirSync(v); animCamSync(v); animCapSelSync(v); paintToggles(v);
        status(v, _t('🎬 조립 순서 — ▶ 재생 · ◀ ▶| 한 단계씩 · 정방향/역방향 · Space/←/→/Home/End', '🎬 Assembly — play, step, reverse'));
        animPose(v);
    };
    var animStop = function (v) {
        var a = v.anim; if (!a) return;
        if (a.rec) recFinish(v);   // 녹화 중에 닫으면 거기까지 저장
        if (a.capEdit != null) capClose(v, true);
        if (a.capRaf) cancelAnimationFrame(a.capRaf);
        if (a.raf) cancelAnimationFrame(a.raf);
        v.parts.forEach(function (p, i) { p.visible = a.vis[i] !== false; if (p.material.emissive) p.material.emissive.setHex(0); });
        if (v.hGroup) v.hGroup.visible = a.hShow;
        v.anim = null;
        ['.b3-anim', '.b3-anim-list', '.b3-anim-cap'].forEach(function (s) { var e = v.host.querySelector(s); if (e) e.style.display = 'none'; });
        paintToggles(v); status(v, '');
        applyPos(v.sheet, v);
    };
    document.addEventListener('keydown', function (ev) {
        var v = null; Object.keys(_views).forEach(function (k) { if (_views[k].anim && _views[k].host.isConnected) v = _views[k]; });
        if (!v || /INPUT|TEXTAREA|SELECT/.test((ev.target && ev.target.tagName) || '') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
        var m = { ' ': 'play', ArrowRight: 'next', ArrowLeft: 'prev', Home: 'first', End: 'last' }[ev.key];
        if (ev.key === 'Escape') m = 'close';
        if (!m) return;
        ev.preventDefault(); ev.stopPropagation();
        animCmd(v, m);
    }, true);
    window._bp3dAttach = function (slot, sh) {
        var v = _views[sh.id];
        if (!v) {
            var host = document.createElement('div');
            host.className = 'b3-host';
            host.style.cssText = 'position:absolute; inset:0; overflow:hidden; background:linear-gradient(#f3f5f8,#c3ccd6);';
            host.innerHTML = hostHtml();
            v = _views[sh.id] = { host: host, sheet: sh, parts: [] };
            // 🐞 [2026-12-04 사용자 신고 "3D 변환 도구 설치 누르면 아무 동작 없음"] 이 연결이 3D 를 그릴 때(build)만 붙어서
            //    그리기 전에 뜨는 버튼(설치·취소·다시 시도)은 죽어 있었다 — 보기를 만들 때 한 번만 붙인다(다시 그려도 겹치지 않게).
            (function (vv) {
                if (window._b3t) window._b3t.wire(vv);
                host.addEventListener('input', function (ev) {
                    if (ev.target.matches && ev.target.matches('[data-b3ex]') && vv.ready) { vv.explode = +ev.target.value / 100; applyPos(vv.sheet, vv); }
                    if (ev.target.matches && ev.target.matches('[data-b3tq]')) treeRender(vv);
                    if (ev.target.matches && ev.target.matches('[data-b3acap]') && vv.anim) { vv.anim.capDraft = ev.target.value; animBarSync(vv); }
                    if (ev.target.matches && ev.target.matches('[data-b3at]') && vv.anim) { vv.anim.playing = false; vv.anim.hold = 0; vv.anim.t = vv.anim.target = +ev.target.value / 100; animPose(vv); }
                });
                // ↕ 순서 목록 끌어서 옮기기 [2026-12-08 사용자 요청] — 단계 줄은 단계끼리, 부품 줄은 같은 단계 안에서만
                var dragRow = function (el) { return el && el.closest && el.closest('.b3-anim-list [data-b3arow], .b3-anim-list [data-b3akid]'); };
                var dragMark = function (row, below) { host.querySelectorAll('.b3-anim-list [data-b3dropmark]').forEach(function (r) { r.style.boxShadow = ''; r.removeAttribute('data-b3dropmark'); }); if (row) { row.setAttribute('data-b3dropmark', '1'); row.style.boxShadow = below ? 'inset 0 -3px 0 var(--ui-accent,#00707d)' : 'inset 0 3px 0 var(--ui-accent,#00707d)'; } };
                var dragOk = function (src, row) {
                    if (!src || !row || row === src.el) return false;
                    if (src.kid) return row.getAttribute('data-b3akid') != null && row.getAttribute('data-b3astep') === src.step;
                    return row.getAttribute('data-b3arow') != null;
                };
                host.addEventListener('keydown', function (ev) {
                    if (!ev.target.matches || !ev.target.matches('[data-b3acap]') || !vv.anim) return;
                    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); capClose(vv, false); }
                    else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); ev.stopPropagation(); vv.anim.capDraft = ev.target.value; capClose(vv, true); }
                    else ev.stopPropagation();   // Space·←→ 가 재생 단축키로 새지 않게
                });
                host.addEventListener('dragstart', function (ev) {
                    var row = dragRow(ev.target); if (!row || !vv.anim) return;
                    var kid = row.getAttribute('data-b3akid');
                    vv._adrag = { el: row, kid: kid, key: kid != null ? kid : row.getAttribute('data-b3arow'), step: row.getAttribute('data-b3astep') };
                    try { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', vv._adrag.key); } catch (e) { /* 무시 */ }
                    row.style.opacity = '0.45';
                });
                host.addEventListener('dragover', function (ev) {
                    var src = vv._adrag, row = dragRow(ev.target); if (!src) return;
                    if (!dragOk(src, row)) { dragMark(null); return; }
                    ev.preventDefault(); try { ev.dataTransfer.dropEffect = 'move'; } catch (e) { /* 무시 */ }
                    var r = row.getBoundingClientRect(); dragMark(row, ev.clientY > r.top + r.height / 2);
                });
                host.addEventListener('drop', function (ev) {
                    var src = vv._adrag, row = dragRow(ev.target); if (!src) return;
                    ev.preventDefault(); ev.stopPropagation();
                    var ok2 = dragOk(src, row), r = row && row.getBoundingClientRect(), below = r && ev.clientY > r.top + r.height / 2;
                    dragMark(null); vv._adrag = null;
                    if (!ok2 || !vv.anim) return;
                    var a = vv.anim, move = function (list, item, tgt) {
                        var from = list.indexOf(item); if (from < 0) return null;
                        list.splice(from, 1);
                        var to = list.indexOf(tgt); if (to < 0) return null;
                        list.splice(below ? to + 1 : to, 0, item); return list;
                    };
                    if (src.kid != null) {
                        var stp = a.S.all.filter(function (q) { return q.key === src.step; })[0]; if (!stp) return;
                        var og = move(animOrderG(vv, stp), src.kid, row.getAttribute('data-b3akid')); if (!og) return;
                        a.exp = a.exp || {}; a.exp[src.step] = true;
                        animWrite(vv, function (A) { A.porder = A.porder || {}; A.porder[src.step] = og; A.seq = A.seq || {}; A.seq[src.step] = true; });
                    } else {
                        var keys = move(a.S.all.map(function (q) { return q.key; }), src.key, row.getAttribute('data-b3arow')); if (!keys) return;
                        animWrite(vv, function (A) { A.order = keys; });
                    }
                });
                host.addEventListener('dragend', function () { if (vv._adrag && vv._adrag.el) vv._adrag.el.style.opacity = ''; vv._adrag = null; dragMark(null); });
                host.addEventListener('change', function (ev) {
                    var tg = ev.target; if (!vv.anim || !tg.matches) return;
                    if (tg.matches('[data-b3asp]')) vv.anim.speed = +tg.value || 1;
                    else if (tg.matches('[data-b3acb]') || tg.matches('[data-b3acf]') || tg.matches('[data-b3aca]')) {
                        var fld = tg.matches('[data-b3acb]') ? 'bg' : (tg.matches('[data-b3acf]') ? 'fg' : 'alpha'), val2 = fld === 'alpha' ? +tg.value : tg.value;
                        animWrite(vv, function (A) { A.capStyle = A.capStyle || {}; A.capStyle[fld] = val2; });
                    }
                    else if (tg.matches('[data-b3acs]') || tg.matches('[data-b3acp]')) { var isS = tg.matches('[data-b3acs]'), val = tg.value; animWrite(vv, function (A) { A.capStyle = A.capStyle || {}; A.capStyle[isS ? 'size' : 'pos'] = val; }); }
                    else if (tg.matches('[data-b3am]')) animWrite(vv, function (A) { A.small = tg.value; });
                    else if (tg.matches('[data-b3aig]')) { var g2 = tg.getAttribute('data-b3aig'), on2 = tg.checked; animWrite(vv, function (A) { A.offG = A.offG || {}; if (on2) delete A.offG[g2]; else A.offG[g2] = true; }); }
                    else if (tg.matches('[data-b3ai]')) { var k = tg.getAttribute('data-b3ai'), on = tg.checked; animWrite(vv, function (A) { A.off = A.off || {}; if (on) delete A.off[k]; else A.off[k] = true; }); }
                });
                host.addEventListener('click', function (ev) {
                    var b = ev.target.closest('[data-b3]');
                    if (b) { ev.stopPropagation(); btn(vv, b.getAttribute('data-b3')); return; }
                    var ab = ev.target.closest('[data-b3a]');
                    if (ab) { ev.stopPropagation(); if (vv.ready) { live(vv); animCmd(vv, ab.getAttribute('data-b3a')); } return; }
                    var rn = ev.target.closest('[data-b3ren]');
                    if (rn) { ev.stopPropagation(); if (vv.ready) renameGroup(vv, rn.getAttribute('data-b3ren')); return; }
                    var igb = ev.target.closest('[data-b3ig]');
                    if (igb) { ev.stopPropagation(); if (vv.ready) ignoreToggle(vv, igb.getAttribute('data-b3ig')); return; }
                    var spl = ev.target.closest('[data-b3split]');
                    if (spl) { ev.stopPropagation(); if (vv.ready) splitGroup(vv, spl.getAttribute('data-b3split'), true); return; }
                    var jn = ev.target.closest('[data-b3join]');
                    if (jn) { ev.stopPropagation(); if (vv.ready) splitGroup(vv, jn.getAttribute('data-b3join'), false); return; }
                    var tg = ev.target.closest('[data-b3g]');
                    if (tg) { ev.stopPropagation(); if (vv.ready) treePick(vv, tg.getAttribute('data-b3g')); return; }
                    var l = ev.target.closest('[data-b3code]');
                    if (l) { ev.stopPropagation(); if (window.bomPlacementJump) window.bomPlacementJump(l.getAttribute('data-b3code')); }
                });
            })(v);
        }
        v.sheet = sh;
        slot.appendChild(v.host);
        if (!v.ready && !v.loading && !v.err) load(sh, v);
        else if (v.ready) {
            // ↶↷ 되돌리기·다시로 묶음 풀기(split)가 바뀌었으면 부품 묶음을 다시 계산 — 안 하면 데이터와 3D 화면이 어긋난다
            if (v.splitSig !== JSON.stringify(Object.keys(sh.split || {}).sort())) { v.sel = ''; regroupCalc(sh, v); groupGeom(v); treeRender(v); }
            if (v.anim) animRebuild(v);   // 되돌리기 등으로 데이터가 바뀌면 단계도 다시
            resize(v); applyPos(sh, v); refresh(sh, v);
        }
    };
    // Ctrl+Z 를 하네스 그리는 중에 누르면 = 마지막 점 취소(js/94 가 부른다)
    window._bp3dDrawUndo = function () {
        var v = null; Object.keys(_views).forEach(function (k) { if (_views[k].hDraw && _views[k].host.isConnected) v = _views[k]; });
        if (!v) return false;
        v.hDraw.pts.pop(); hStatus(v); buildHarness(v); render(v);
        return true;
    };
    // 강조 코드가 바뀌었을 때 색만 다시(js/94 paintHl)
    window._bp3dRepaint = function (sh) { var v = _views[sh.id]; if (v && v.ready) refresh(sh, v); };
    // 자료를 지우면 그 보기도 버린다(메모리)
    window._bp3dDrop = function (sheetId) {
        var v = _views[sheetId];
        if (!v) return;
        if (v.worker) v.worker.terminate();
        if (v.ro) v.ro.disconnect();
        if (v.parts) v.parts.forEach(function (p) { p.geometry.dispose(); if (p.userData.bd0) p.userData.bd0.dispose(); p.material.dispose(); });
        if (v.controls) v.controls.dispose();
        if (v.renderer) { v.renderer.dispose(); if (v.renderer.forceContextLoss) v.renderer.forceContextLoss(); }
        delete _views[sheetId];
    };
    window._bp3dInternals = { views: _views, models: _models, loadThree: loadThree, config: C,
        hElbow: function (sid, h) { var v = _views[sid]; return v ? hElbow(v, h) : null; }, hAxisAt: function (sid, ev, o, a) { return hAxisAt(_views[sid], ev, o, a); },
        anim: function (sid) { var v = _views[sid]; return v && v.anim; }, animCmd: function (sid, c) { var v = _views[sid]; if (v) { if (c === 'start') animStart(v); else animCmd(v, c); } },
        labelsNow: function (sid) { var v = _views[sid]; if (v && v.ready) labels(v); } };   // 하네스용 — 헤드리스는 rAF 가 늦게 돈다
})();
