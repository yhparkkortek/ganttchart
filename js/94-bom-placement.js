// ════════════════════════════════════════════════════════════════════════════
// 🧩 BOM 부품배치 (2026-12-04 사용자 요청)
//   "BOM 페이지 헤더에 부품배치 버튼 → 모달에서 사진·도면·분해도·기타 자료를 등록하거나
//    자동으로 가져와 BOM 1레벨 아이템(6자리 코드·수량)의 위치를 도면에 표시 — 라벨사양서처럼
//    선으로 위치 표시, 코드 말풍선으로 구성부품 내역, 코드 클릭 → BOM 행 깜박임·다시 누르면
//    원래 자리, 표시 안 된 아이템(누락) 알림, BOM 이 잘 등록됐는지 점검"
//
//   · 저장: tabData.bomPlacementByUnit[모델] = { sheets:[{id,title,cat,kind,file,page,from?,marks:[]}], active, skip:{코드:true} }
//       mark = { code, qty, x, y, p(쪽), pt:{x,y}|없음 }  — 좌표는 그림 기준 0~1 비율(확대·창 크기와 무관)
//     tabData 는 통째 저장되므로 따로 저장 코드가 없다 — 바꿀 때 `_markNonGanttDirty()` 만.
//   · 자료 바이트는 NAS `DOCUMENT/<프로젝트>/BOM 부품배치/` (`_dgUploadBlob`, js/66) — 프로젝트엔 참조만.
//   · BOM(js/38)은 **읽기만** 한다 — 행 찾기는 표의 비고 입력칸 `data-bom-note=<코드>` 로.
//   · 지시선은 라벨사양서 부착 위치(js/67)와 같은 방식(SVG viewBox 0~100 + preserveAspectRatio=none).
//   · 3D·CAD 파일(STEP·STL·DWG…)은 브라우저가 못 그린다 → 등록·연결 프로그램으로 열기까지,
//     그 프로그램 화면을 캡처해 이 창에 Ctrl+V 하면 그 캡처가 배치 도면이 된다(원본 이름을 `from` 으로 기억).
//   · AI 0회. 수치·어휘는 `BOMPLACE_POLICY`(데이터).
//   · 끄기: localStorage `gantt_bomplace_off=1` (버튼만 숨긴다 — 저장된 데이터는 그대로)
// ════════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';
    var BACKEND = 'http://127.0.0.1:5000';
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (v) {
        return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    };
    var _toast = function (m, k, ms) { if (window.showToast) window.showToast(m, k || 'info', ms); };
    var _dirty = function () {
        if (EXT) return;
        if (PART) partSaveSoon(); else if (window._markNonGanttDirty) window._markNonGanttDirty();
        try { uhRecord(); } catch (e) { /* 되돌리기 기록 실패가 저장을 막지 않게 */ }
    };
    // 🔌 [2026-12-14 사용자 요청 "PARTS 회로·PCB 뷰어도 부품배치(도면뷰어) 기능 그대로 — 전체 보기·BOM 매칭…"] 부품(PARTS) 모드.
    //    PART 가 있으면 data/dataW/bomStore/unitOf/folderRel 이 **그 라이브러리 부품**을 본다 — 프로젝트 파일에는 쓰지 않는다.
    //    · 자료 = 부품 추가 창에서 올린 파일(entry.files·images)을 처음 열 때 자료로 만들고, 고친 것(핀·레이어·치수…)은
    //      NAS `PARTS/<구분>/BOARD VIEW/<부품>.json` 한 파일에(라이브러리 JSON 에 넣으면 남이 고친 스펙을 덮어쓸 수 있어서 따로).
    //    · BOM = 열린 프로젝트 BOM 안의 이 부품 코드 아래 줄들(다단계 조회일 때) → 없으면 [🔄 SAP 에서 BOM 받기](이 부품 코드로, 프로젝트 BOM 은 안 건드림).
    //    ⚙ [2026-12-16 사용자 요청 "기구·기타 부품은 2D·3D 도면 뷰어를"] PART.mech = 기구 부품(PANEL·METAL·ETC…) — 분류·도구가 BOM 부품배치(기구)와 같다.
    //      회로 전용 동작(회로 분류·설치지점 자동 매칭·도구 접기…)은 CIR() 일 때만. 저장 폴더도 다르다(DRAWING VIEW).
    var CIR = function () { return !!PART && !PART.mech; };
    var viewName = function () { var N = (window.PCB_VIEWER || {}).names || {}, x = (PART && PART.mech ? N.mech : N.pcb) || { ko: '뷰어', en: 'Viewer' }; return _t(x.ko, x.en); };
    var partStore = function (mech) { return mech ? '/DRAWING VIEW' : '/BOARD VIEW'; };
    var PART = null;   // { type, model, code, folder, pl:{sheets,active,skip,bom}, from, saveT }
    var partSaveNow = async function (pt) {   // pt = 그 사이 창을 닫았거나 다른 부품으로 바꿨어도 그 부품에 저장(자료 삭제)
        pt = pt || PART;
        if (!pt || !window._dsPut) return;
        clearTimeout(pt.saveT); pt.saveT = null;
        try {
            var nm = String(pt.model || 'part').replace(/[\\/:*?"<>|]/g, '_') + '.json';
            await window._dsPut(pt.folder + partStore(pt.mech), new File([JSON.stringify(pt.pl)], nm, { type: 'application/json' }), true);
        } catch (e) { _toast('⚠️ ' + _t('부품 도면 저장 실패: ', 'Save failed: ') + e.message, 'error', 6000); }
    };
    var partSaveSoon = function () { if (!PART) return; clearTimeout(PART.saveT); PART.saveT = setTimeout(function () { partSaveNow(); }, 1500); };
    // ↶↷ [2026-12-04 사용자 요청 "Ctrl+Z,Y"] — 이 창의 모든 변경은 _dirty 를 지나므로 거기서 '바뀐 뒤 모습'을 쌓는다
    //   (간트 되돌리기 js/04e 와 같은 방식: 맨 위를 버리고 그 아래로). 모델(제품구분자)마다 따로, 창을 열 때 새로 시작.
    // 👁 [2026-12-08 사용자 요청 "지금 뷰어에서 다른 프로젝트 문서를 여는 기능 — 저장 변경은 못하게"] 보기 전용 원천.
    //    EXT 가 있으면 data/dataW/unitOf/bomStore 가 **다른 프로젝트 파일에서 읽은 사본**을 본다. 고쳐도 그 사본(scratch)만 바뀌고
    //    _dirty 는 아무것도 안 한다(저장 표시·되돌리기 기록 없음) — 다른 프로젝트 파일은 한 번도 쓰지 않는다.
    //    NAS 에 닿는 동작(올리기·자동 가져오기·자료 삭제)과 핀 찍기는 막는다. 화면을 다시 열거나 프로젝트가 바뀌면 끝난다.
    var EXT = null;   // { fileId, name, unit, units:[], td, scratch:{} }
    var UH = { u: null, stack: [], idx: -1, max: 60 };
    var uhSnap = function () { if (PART) return JSON.stringify(PART.pl); var all = (window.tabData && window.tabData.bomPlacementByUnit) || {}; return JSON.stringify(all[unitOf()] || EMPTY()); };
    var uhReset = function () { UH.u = unitOf(); UH.stack = [uhSnap()]; UH.idx = 0; };
    var uhRecord = function () {
        if (UH.u !== unitOf()) { uhReset(); return; }
        var sn = uhSnap();
        if (sn === UH.stack[UH.idx]) return;
        UH.stack = UH.stack.slice(0, UH.idx + 1); UH.stack.push(sn);
        if (UH.stack.length > UH.max) UH.stack.shift();
        UH.idx = UH.stack.length - 1;
    };
    // NAS 파일까지 지운 자료는 되돌리기로 살아나면 빈 자료가 된다 — 기록에서도 뺀다
    var uhPurgeSheet = function (id) {
        var out = [], idx = 0;
        UH.stack.forEach(function (sn, i) {
            var o = JSON.parse(sn);
            o.sheets = (o.sheets || []).filter(function (x) { return x.id !== id; });
            if (o.active === id) o.active = o.sheets.length ? o.sheets[o.sheets.length - 1].id : '';
            var t = JSON.stringify(o);
            if (!out.length || out[out.length - 1] !== t) out.push(t);
            if (i <= UH.idx) idx = out.length - 1;
        });
        UH.stack = out; UH.idx = idx;
    };
    var uhGo = function (dir) {
        if (EXT) { _toast('👁 ' + _t('보기 전용 — 되돌릴 것이 없습니다.', 'View only — nothing to undo.'), 'info', 1500); return; }
        if (UH.u !== unitOf()) uhReset();
        var to = UH.idx + dir;
        if (to < 0 || to >= UH.stack.length) { _toast(dir < 0 ? _t('더 되돌릴 것이 없습니다.', 'Nothing to undo.') : _t('다시 할 것이 없습니다.', 'Nothing to redo.'), 'info', 1500); return; }
        UH.idx = to;
        if (PART) { var bomKeep = PART.pl.bom; PART.pl = JSON.parse(UH.stack[to]); if (bomKeep && !PART.pl.bom) PART.pl.bom = bomKeep; ST.armed = ''; ST.armPt = null; partSaveSoon(); renderAll(); return; }
        var td = window.tabData = window.tabData || {};
        td.bomPlacementByUnit = td.bomPlacementByUnit || {};
        td.bomPlacementByUnit[unitOf()] = JSON.parse(UH.stack[to]);
        ST.armed = ''; ST.armPt = null; ST.hlCode = '';
        if (window._markNonGanttDirty) window._markNonGanttDirty();
        renderAll();
        _toast((dir < 0 ? '↶ ' + _t('되돌림', 'Undo') : '↷ ' + _t('다시', 'Redo')) + ' (' + UH.idx + '/' + (UH.stack.length - 1) + ')', 'info', 1200);
    };
    var _cssEsc = function (s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); };

    var P = window.BOMPLACE_POLICY = window.BOMPLACE_POLICY || {
        refMatchMin: 0.9, refMatchN: 20,   // 🔩 BOM 설치지점이 이만큼(N)은 되는데 도면에 있는 비율이 이보다 낮으면 다른 보드·리비전일 수 있다고 알린다
        folder: 'BOM 부품배치',                       // DOCUMENT/<프로젝트>/ 아래 폴더 이름
        cadZoomMax: 16,                               // DWG·DXF 확대 상한(벡터라 크게 키워도 선이 안 깨진다) — 다른 자료는 4배
        countUnits: ['EA', 'PC', 'PCS', 'SET', 'ST', 'EA.', '개'],   // 이 단위면 수량 = 표시해야 할 핀 개수의 합
        staleDays: 30,                               // BOM 조회가 이보다 오래되면 점검에 알림
        tipChildren: 8,                              // 말풍선에 보일 하위 구성품 수
        maxListInCheck: 12,                          // 점검 결과 한 항목에 늘어놓을 코드 수
        // 📦 [2026-12-04 사용자 요청 "포장 자재는 누락에서 포장자재라고 별도 표시"] — BOM 자재그룹(Group2 = 대분류/중분류)
        //    앞머리로 가른다(사내 자재그룹표 matgroups.json 의 대분류 '포장자재' + 반제품 'PACKING ASSY')
        packGroups: ['포장자재', 'PACKING ASSY'],
        // 🏷 [2026-12-07 사용자 요청 "포장자재 표시처럼 다른 부품도 그룹 표시 / 칩 색상 다르게"] — BOM 자재그룹(Group2)
        //    대분류(앞머리, '/' 앞)로 묶는다. m = 대분류 앞머리(대소문자 무시), ko = 목록 표시, c = 목록 이름표·도면/3D 칩 색.
        //    목록에 없는 대분류는 그 이름 그대로 + groupPalette 색(이름마다 늘 같은 색). 초록(#2f9e44)은 고른 칩·회색은 BOM 에 없는 코드라 쓰지 않는다.
        groups: [
            { m: '포장자재',  ko: '포장자재', en: 'Packing',    ic: '📦', c: '#b35c00' },
            { m: '기구자재',  ko: '기구',     en: 'Mech',       ic: '🔩', c: '#1971c2' },
            { m: '전장자재',  ko: '전장',     en: 'Elec',       ic: '🔌', c: '#7048e8' },
            { m: 'BD 반제품', ko: 'PBA',      en: 'PBA',        ic: '🧩', c: '#0c8599' },
            { m: 'DISPLAY',   ko: '패널',     en: 'Panel',      ic: '🖥', c: '#c2255c' },
            { m: '완제품',    ko: '완제품',   en: 'Finished',   ic: '🏁', c: '#495057' }
        ],
        groupPalette: ['#e03131', '#e8590c', '#5f3dc4', '#a61e4d', '#1864ab', '#862e9c', '#d6336c', '#364fc7'],
        cats: [
            { k: 'photo',   ko: '사진',   en: 'Photo',    ic: '📷' },
            { k: 'drawing', ko: '도면',   en: 'Drawing',  ic: '📐' },
            { k: 'explode', ko: '분해도', en: 'Exploded', ic: '🧩' },
            { k: 'model3d', ko: '3D',     en: '3D',       ic: '🧊' },
            { k: 'cad2d',   ko: '2D',     en: '2D',       ic: '📏' },   // 📏 [2026-12-07 사용자 요청 "2D 칩버튼 추가"] DWG·DXF 도면(창 안 보기)
            { k: 'etc',     ko: '기타',   en: 'Other',    ic: '📄' }
        ],
        // 🔌 [2026-12-15 사용자 요청 "기구와 회로가 구분되어야"] 주요부품(AD BD·CONV·TOUCH CTRL)에서 연 창 = 회로용 분류. BOM 부품배치(기구)는 위 cats 그대로.
        //    3D 에는 올린 STEP 과, 여기 ARTWORK·거버에서 만든 3D 가 같이 나온다(inCat).
        catsPcb: [
            { k: 'sch',     ko: '회로도',  en: 'Schematic', ic: '🔀' },
            { k: 'art',     ko: 'ARTWORK', en: 'Artwork',   ic: '📐' },
            { k: 'gerber',  ko: '거버',    en: 'Gerber',    ic: '🗂' },
            { k: 'model3d', ko: '3D',      en: '3D',        ic: '🧊' },
            { k: 'photo',   ko: '사진',    en: 'Photo',     ic: '📷' },
            { k: 'etc',     ko: '기타',    en: 'Other',     ic: '📄' }
        ],
        catGuessPcb: [   // 이름·확장자 → 회로 분류(앞에서부터) — 못 가르면 종류로(pcbCatOf)
            { re: /\.(sch|dsn|opj|olb|schdoc|kicad_sch)$|회로도|schem|circuit/i, k: 'sch' },
            { re: /\.(pcb|asc|brd|pcbdoc|kicad_pcb)$/i, k: 'art' },
            { re: /\.zip$|gerber|거버/i, k: 'gerber' },
            { re: /art[ _-]?work|layout|아트웍/i, k: 'art' }
        ],
        // 확장자 → 종류. image 는 그대로, pdf·office 는 pdf.js 로 쪽을 그림으로, cad 는 연결 프로그램으로만.
        kinds: [
            { k: 'image',  re: /\.(png|jpe?g|gif|bmp|webp|svg)$/i },
            { k: 'pdf',    re: /\.pdf$/i },
            { k: 'office', re: /\.(docx?|docm|rtf|xlsx?|xlsm|xlsb|pptx?|pptm|ppsx?)$/i },   // 백엔드 /doc/to-pdf 와 같게
            { k: 'step',   re: /\.(stp|step|igs|iges)$/i },   // js/95 가 창 안에서 3D 로 그린다
            { k: 'dxf',    re: /\.dxf$/i },                   // 📐 2D 도면 — js/97 이 그림(SVG)으로 (2026-12-07)
            { k: 'dwg',    re: /\.dwg$/i },
            // 🔌 [2026-12-14 사용자 요청 "PCB·회로 파일도 도면뷰어 기능 그대로"] 거버·드릴·PADS ASCII·zip — js/115 가 그림(SVG)으로, 그 뒤는 DXF 와 같은 길
            { k: 'pcb',    re: /\.(gb|gbr|ger|pho|art|274x|gtl|gbl|gto|gbo|gts|gbs|gtp|gbp|gko|gml|gm\d*|g\d+|gp\d+|gpt|gpb|gtm|gbm|cmp|sol|stc|tsm|sts|bsm|plc|tsk|pls|bsk|crc|tsp|crs|bsp|ly\d+|dim|mil|smt|smb|sst|ssb|spt|spb|in\d+|fab|top|bot|gbx|drl|xln|exc|drd|tap|npt|cnc|asc|zip|pcb)$/i },   // ⚠️ js/115 VIEW_EXT 와 같이                   // 📐 2D 도면 — 백엔드 /doc/dwg-dxf 가 이 PC 의 변환기로 DXF 로 바꾼 뒤 js/97
            { k: 'cad',    re: /\.(sch|dsn|opj|brd|pcbdoc|schdoc|prjpcb|kicad_pcb|kicad_sch|olb|stl|obj|3mf|glb|gltf|x_t|x_b|sat|sldprt|sldasm|slddrw|catpart|catproduct|catdrawing|prt|asm|ipt|iam|idw|3dxml|jt|fbx|3ds|dwf|edrw|easm|eprt)$/i }
        ],
        catGuess: [   // 파일 이름 낱말 → 분류(앞에서부터)
            { re: /분해|explod|exploded/i, k: 'explode' },
            { re: /\.(stp|step|igs|iges|stl|obj|3mf|glb|gltf|x_t|x_b|sat|sldprt|sldasm|catpart|catproduct|prt|asm|ipt|iam|3dxml|jt|fbx|3ds|edrw|easm|eprt)$/i, k: 'model3d' },
            { re: /도면|drawing|drw|dwg|dxf|2d|assy|\.pdf$/i, k: 'drawing' },
            { re: /사진|photo|picture|pic[_ -]|img[_ -]|dsc[_ -]?\d|kakaotalk|screenshot|캡처/i, k: 'photo' },
            { re: /\.(png|jpe?g|gif|bmp|webp)$/i, k: 'photo' }
        ],
        // 이름으로 못 가르면 어디서 왔는지(Document 칸 이름 등)로 — 예: 모델명세서 '2D Drawing' 칸의 그림 = 도면
        catHint: [
            { re: /분해|explod/i, k: 'explode' },
            { re: /drawing|도면|2d|dwg|cust[_ -]?drawing/i, k: 'drawing' },
            { re: /picture|photo|사진|sample|pack|pallet|container/i, k: 'photo' }
        ]
    };

    // ── 상태(이 탭 메모리) ───────────────────────────────────────────
    var ST = {
        armed: '',          // 찍을 부품 코드
        armPt: null,        // { sid, mi } — 지시선 끝점 찍기
        // ☑ [2026-12-07 사용자 요청 "누르면 보이고 다시 누르면 안 보이게, 여러 개 같이"] 비어 있으면 전체. 상태(miss·part·done·skip)끼리는 '또는', 포장자재·수량 2↑ 는 '그리고'
        filters: {},
        cat: 'all',         // 자료 분류 필터 — all | photo | drawing | explode | model3d | etc (올릴 때 그 분류로 등록)
        armQty: 1,          // 이번에 찍을 핀 하나의 수량(한 자리에 2개 들어가는 부품 → ×2)
        zoom: 1,
        fit: true,          // 📐 맞춤 — 가로·세로 둘 다 창 안에 들어오게(기본). 확대·축소를 누르면 그 배율로
        fitZoom: 1,         // 맞춤일 때 실제로 계산된 배율(표시·확대 시작점)
        locIdx: {},         // 코드 → 다음에 보여 줄 핀 번호(같은 코드를 또 누르면 다음 위치로)
        panel: '',          // '' | 'check' | 'auto'
        autoCands: null,
        jump: null,         // { code, top } — BOM 깜박임 이동 전 자리
        page: {},           // sid → 보고 있는 쪽
        // 🏷 [2026-12-07 사용자 요청 "6자리 코드 칩을 골라서 보기"] null = 칩 전부 보임, {code:1} = 고른 코드 칩만(전체 해제 상태에서 품목을 눌러 켜고 끔)
        chipPick: null,
        meas: { on: false, mode: 'dist', sid: '', a: null, b: null, pts: [], hover: null },   // mode: dist(거리) | ang(각도 — 꼭짓점·팔 둘) | rad(반지름·지름 — 원·호 누르기, 없으면 세 점) | area(면적 — 닫힌 도형 안 누르기, 또는 꼭짓점 이어 찍기 pts)   // 📏 DWG·DXF 치수 재기 — 잰 치수는 자료에 저장(sheet.meas, 도면 좌표)
        toolsOpen: (function () { try { return localStorage.getItem('gantt_bomplace_tools') === '1'; } catch (e) { return false; } })(),   // 🛠️ 회로 창의 공통 도구 줄 펴기(이 PC)
        layerFold: (function () { try { return localStorage.getItem('gantt_bomplace_layerfold') === '1'; } catch (e) { return false; } })(),   // ▾ 레이어 이름 칩 접기(이 PC, 2026-12-15 사용자 요청)
        leftFold: (function () { try { return localStorage.getItem('gantt_bomplace_leftfold') === '1'; } catch (e) { return false; } })(),   // ◀ 왼쪽 목록 접기(이 PC)
        // ⇅ [2026-12-11 사용자 요청 "항목별 정렬·오름/내림"] 왼쪽 목록 정렬(이 PC) — k '' = BOM 순서
        sort: (function () { try { var o = JSON.parse(localStorage.getItem('gantt_bomplace_sort') || 'null'); if (o && typeof o.k === 'string') return { k: o.k, asc: o.asc !== false }; } catch (e) { /* 기본 */ } return { k: '', asc: true }; })()
    };
    // ⇅ 정렬 기준(데이터) — 같은 값이면 BOM 순서 그대로
    var BP_SORT_KEYS = [
        { k: '', ko: 'BOM 순서', en: 'BOM order' },
        { k: 'code', ko: '코드', en: 'Code' },
        { k: 'desc', ko: '내역', en: 'Description' },
        { k: 'grp', ko: '자재그룹', en: 'Group' },
        { k: 'st', ko: '상태', en: 'Status' },
        { k: 'need', ko: 'BOM 수량', en: 'BOM qty' },
        { k: 'have', ko: '찍은 수', en: 'Placed' },
        { k: 'pct', ko: '진행률', en: 'Progress' }
    ];
    var BP_ST_ORDER = { miss: 0, part: 1, done: 2, skip: 3 };
    var sortItems = function (items, pm, d) {
        var k = ST.sort.k, dir = ST.sort.asc ? 1 : -1;
        if (!k) return ST.sort.asc ? items.slice() : items.slice().reverse();
        var val = function (it) {
            if (k === 'code') return it.code;
            if (k === 'desc') return String(it.desc || '');
            if (k === 'grp') return it.grp ? (it.grp.ko || it.grp.key || '') : '\uffff';
            if (k === 'st') return BP_ST_ORDER[statusOf(it, pm, d)];
            if (k === 'need') return needOf(it);
            if (k === 'have') return pm[it.code] || 0;
            if (k === 'pct') return (pm[it.code] || 0) / needOf(it);
            return 0;
        };
        return items.map(function (it, i) { return { it: it, i: i, v: val(it) }; }).sort(function (a, b) {
            var c = (typeof a.v === 'number' && typeof b.v === 'number') ? a.v - b.v : String(a.v).localeCompare(String(b.v), 'ko', { numeric: true });
            return c ? c * dir : a.i - b.i;
        }).map(function (x) { return x.it; });
    };
    var sortSave = function () { try { localStorage.setItem('gantt_bomplace_sort', JSON.stringify(ST.sort)); } catch (e) { /* 이번 화면만 */ } };
    // 이 코드 칩을 그릴까 — 칩 고르기(ST.chipPick) + 이 자료에서 숨긴 칩(sheet.hideCodes, 저장). 2D 핀·3D 칩이 같이 쓴다(js/95)
    var chipShown = function (code, sh) {
        if (sh && sh.hideCodes && sh.hideCodes[code]) return false;
        if (ST.chipPick && !ST.chipPick[code]) return false;
        if (ST._fpass && !ST._fpass[code]) return false;   // ☑ 상태 거르기 — 도면 칩도 목록과 같이(renderLeft 가 계산)
        return true;
    };
    var FILTER_STATUS = ['miss', 'part', 'done', 'skip'];
    var filterOn = function () { return Object.keys(ST.filters).length > 0; };
    var filterPass = function (it, s) {
        var F = ST.filters, st = FILTER_STATUS.filter(function (k) { return F[k]; });
        if (st.length && st.indexOf(s) < 0) return false;
        var gk = Object.keys(F).filter(function (k) { return k === 'pack' || k.indexOf('g:') === 0; });
        if (gk.length && !(it.grp && F[it.grp.key])) return false;   // 그룹끼리는 "또는"
        if (F.multi && !(needOf(it) > 1)) return false;
        return true;
    };
    window._bpChipShown = chipShown;
    var _seed = {};         // 'folder|name' → 방금 올린 로컬 그림 URL(NAS 다시 받기 안 기다림)
    var _pdf = {}, _pages = {}, _prev = {}, _busy = {}, _fail = {};

    // ── 데이터 ───────────────────────────────────────────────────────
    var unitOf = function () { if (PART) return ''; if (EXT) return EXT.unit; return window._bomActiveUnit ? window._bomActiveUnit() : ''; };
    var EMPTY = function () { return { sheets: [], active: '', skip: {} }; };
    var extData = function () {
        var k = EXT.unit;
        if (!EXT.scratch[k]) {
            var src = ((EXT.td.bomPlacementByUnit || {})[k]) || EMPTY();
            EXT.scratch[k] = JSON.parse(JSON.stringify(src));   // 사본 — 원본(읽은 파일)과 열린 프로젝트 어느 쪽도 안 건드린다
        }
        var d = EXT.scratch[k]; d.sheets = d.sheets || []; d.skip = d.skip || {};
        return d;
    };
    var partData = function () { var d = PART.pl; d.sheets = d.sheets || []; d.skip = d.skip || {}; return d; };
    var data = function () {      // 읽기 — 없으면 저장 안 된 빈 것
        if (PART) return partData();
        if (EXT) return extData();
        var all = (window.tabData && window.tabData.bomPlacementByUnit) || {};
        var d = all[unitOf()] || EMPTY();
        d.sheets = d.sheets || []; d.skip = d.skip || {};
        return d;
    };
    var dataW = function () {     // 쓰기 — 없으면 만들어 붙인다
        if (PART) return partData();
        if (EXT) return extData();   // 보기 전용 — 사본에만(저장 안 됨)
        var td = window.tabData = window.tabData || {};
        td.bomPlacementByUnit = td.bomPlacementByUnit || {};
        var u = unitOf();
        if (!td.bomPlacementByUnit[u]) td.bomPlacementByUnit[u] = EMPTY();
        var d = td.bomPlacementByUnit[u];
        d.sheets = d.sheets || []; d.skip = d.skip || {};
        return d;
    };
    var sheetById = function (d, id) { for (var i = 0; i < d.sheets.length; i++) if (d.sheets[i].id === id) return d.sheets[i]; return null; };
    // 분류 필터(ST.cat)에 드는 자료만 — 지금 자료가 필터 밖이면 그 분류의 첫 자료
    var inCat = function (s, c) { c = c || ST.cat; return c === 'all' || (s.cat || 'etc') === c || (!!CIR() && c === 'model3d' && s.kind === 'pcb'); };   // 회로 창의 3D = 올린 것 + ARTWORK·거버에서 만든 것
    var visSheets = function (d) { d = d || data(); return d.sheets.filter(function (s) { return inCat(s); }); };
    var is3dOn = function (sh) { return !!sh && sh.kind === 'pcb' && !!sh.file && ((!!ST.p3d && ST.p3d.sid === sh.id) || (!!CIR() && ST.cat === 'model3d')); };
    var activeSheet = function (d) {
        d = d || data();
        var vis = visSheets(d), a = sheetById(d, d.active);
        return (a && vis.indexOf(a) >= 0) ? a : (vis[0] || null);
    };

    var num = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
    var bomStore = function () { if (PART) return PART.pl.bom || PART.sub || null; if (EXT) return ((EXT.td.bomByUnit || {})[EXT.unit]) || null; return window._bomStore ? window._bomStore() : null; };

    var isPack = function (r) {
        var g = String(r.WGBEZ60 || '').toUpperCase();
        return !!g && (P.packGroups || []).some(function (w) { return g.indexOf(String(w).toUpperCase()) >= 0; });
    };
    // 🏷 자재그룹 묶음 — 포장자재는 filter 열쇠 'pack'(예전 그대로), 나머지는 'g:<대분류>'
    var _grpCache = {};
    var groupOf = function (r) {
        var full = String((r && r.WGBEZ60) || '').trim();
        if (!full) return null;
        if (_grpCache[full]) return _grpCache[full];
        var big = full.split('/')[0].trim(), BIG = big.toUpperCase(), d = null;
        if (isPack(r)) d = (P.groups || []).filter(function (x) { return x.m === '포장자재'; })[0] || { m: '포장자재', ko: '포장자재', en: 'Packing', ic: '📦', c: '#b35c00' };
        else (P.groups || []).some(function (x) { if (BIG.indexOf(String(x.m).toUpperCase()) === 0) { d = x; return true; } return false; });
        var g;
        if (d) g = { key: d.m === '포장자재' ? 'pack' : 'g:' + d.m, ko: d.ko, en: d.en || d.ko, ic: d.ic || '🏷', c: d.c };
        else {
            var pal = P.groupPalette || ['#e03131'], hsh = 0;
            for (var i = 0; i < big.length; i++) hsh = (hsh * 31 + big.charCodeAt(i)) | 0;
            g = { key: 'g:' + big, ko: big, en: big, ic: '🏷', c: pal[Math.abs(hsh) % pal.length] };
        }
        g.full = full;
        return (_grpCache[full] = g);
    };
    var grpTagHtml = function (g) {
        if (!g) return '';
        return '<span class="bp-grp' + (g.key === 'pack' ? ' bp-pack' : '') + '" style="--gc:' + g.c + ';" title="' + _esc(_t('BOM 자재그룹: ', 'BOM group: ') + g.full) + '">' + g.ic + ' ' + _esc(_t(g.ko, g.en)) + '</span>';
    };
    // BOM 1레벨 아이템 — 같은 코드가 여러 줄이면 수량을 합친다(줄 수는 dup 으로 기억).
    var level1 = function (st) {
        st = st || bomStore();
        if (!st || !st.rows) return [];
        var map = {}, order = [], hier = window._bomHierOk ? window._bomHierOk(st) : true;
        st.rows.forEach(function (r, i) {
            if (r._level !== 1) return;
            var c = String(r.IDNRK || '').trim();
            if (!c) return;
            if (!map[c]) { map[c] = { code: c, desc: r.OJTXP || '', desc2: r.ZTEXT || '', unit: String(r.MMEIN || '').trim(), qty: 0, rows: [], idx: [], children: [], pack: isPack(r), grp: groupOf(r) }; order.push(c); }
            var it = map[c];
            it.qty += num(r.MENGE); it.rows.push(r); it.idx.push(i);
            if (hier) {   // 바로 아래 2레벨 — 말풍선용
                for (var j = i + 1; j < st.rows.length && st.rows[j]._level > 1; j++) {
                    if (st.rows[j]._level === 2) it.children.push(st.rows[j]);
                }
            }
        });
        return order.map(function (k) { return map[k]; });
    };
    var countable = function (it) {
        var u = String(it.unit || '').toUpperCase();
        return P.countUnits.some(function (x) { return String(x).toUpperCase() === u; }) && Math.abs(it.qty - Math.round(it.qty)) < 1e-9;
    };
    var needOf = function (it) { return countable(it) ? Math.max(1, Math.round(it.qty)) : 1; };
    // 🔩 (2026-12-15 사용자 신고 "자동 매칭되었는데 ✓ 가 아니고 또 위치를 찍으라고 나온다") 회로 창 — BOM 설치지점이 도면의 부품 번호와 맞으면 그 자리가 곧 위치다.
    //    { code: [맞은 번호…] }. 다른 보드로 보이는 도면(refMatch 의 low)은 세지 않는다. 아직 안 연 자료는 지난번에 적어 둔 번호(sh.refs)로.
    var bomRefs = function (it) { var o = []; it.rows.forEach(function (r) { String(r.EBORT || '').split(/[,;\s]+/).forEach(function (x) { x = x.trim(); if (/\d/.test(x) && o.indexOf(x) < 0) o.push(x); }); }); return o; };
    var autoMap = function (d) {
        var out = {}; if (!CIR() || (d || data()) !== PART.pl) return out;
        var items = level1(bomStore()), want = {}, n = 0, got = {}, any = false;
        items.forEach(function (it) { bomRefs(it).forEach(function (r) { if (!want[r]) n++; want[r] = it.code; }); });
        PART.pl.sheets.forEach(function (sh) {
            if (!sh.file) return;
            var inf = _pcbInfo[fkey(sh.file)], rs = inf && inf.parts ? Object.keys(inf.parts) : String(sh.refs || '').split(' ').filter(Boolean); if (!rs.length) return;
            var hit = rs.filter(function (r) { return want[r]; });
            if (!hit.length || (n >= P.refMatchN && hit.length < n * P.refMatchMin)) return;
            any = true; hit.forEach(function (r) { got[r] = 1; });
        });
        if (any) items.forEach(function (it) {
            var rs = bomRefs(it).filter(function (r) { return got[r]; });
            if (rs.length) out[it.code] = rs;
            else if (/^\s*PCB\b/i.test(it.desc || '') || /BARE PCB/i.test(((it.rows || [])[0] || {}).WGBEZ60 || '')) out[it.code] = ['PCB'];   // 판 자신
        });
        return out;
    };
    // 설치지점이 없는 기구·부자재(접착제·라벨…)는 회로 도면에 찍을 자리가 없다 — 회로자재인데 설치지점이 없는 것은 BOM 누락일 수 있어 그대로 둔다
    var autoSkip = function (it) { return !!CIR() && !bomRefs(it).length && !!(((it.rows || [])[0] || {}).WGBEZ60) && !/^회로/.test(((it.rows || [])[0] || {}).WGBEZ60) && level1(bomStore()).some(function (x) { return bomRefs(x).length; }); };
    var placedMap = function (d, raw) {   // raw = 사람이(또는 🎯 로) 찍은 것만
        var m = {}, am = raw ? {} : autoMap(d), man = {};
        (d || data()).sheets.forEach(function (sh) {
            (sh.marks || []).forEach(function (mk) { m[mk.code] = (m[mk.code] || 0) + (mk.qty > 0 ? mk.qty : 1); if (mk.ref && am[mk.code] && am[mk.code].indexOf(mk.ref) >= 0) man[mk.code] = (man[mk.code] || 0) + 1; });
            // 3D(STEP) 자료 — 지정한 부품 하나 = 1개 (js/95)
            //   부품(인스턴스) 하나 = 1 — 한 부품이 메시 여러 조각이어도(inst 같음) 한 번만 센다
            var seen = {};
            Object.keys(sh.parts || {}).forEach(function (k) {
                var a = sh.parts[k], c = a.code, id = a.inst || k;
                if (!c || seen[id]) return;
                seen[id] = 1; m[c] = (m[c] || 0) + 1;
            });
            (sh.harness || []).forEach(function (h) { if (h.code) m[h.code] = (m[h.code] || 0) + 1; });   // 🔌 하네스 하나 = 1
        });
        if (PART) level1(bomStore()).forEach(function (it) { if (am[it.code]) m[it.code] = Math.max(Math.min(m[it.code] || 0, needOf(it)), Math.min(needOf(it), (m[it.code] || 0) - (man[it.code] || 0) + am[it.code].length)); });   // 자동 + 손으로 찍은 나머지
        return m;
    };
    // 🔢 [2026-12-04 사용자 요청 "수량 1개는 중복 등록 못 하게"] 더 찍을 수 있는 수량 — 판정은 여기 한 곳(도면 핀·3D 지정·수량 고치기)
    var leftOf = function (code, d, raw) {
        var it = level1().filter(function (o) { return o.code === code; })[0];
        if (!it) return { it: null, have: 0, need: 0, left: Infinity };
        var have = placedMap(d, raw)[code] || 0, need = needOf(it);
        return { it: it, have: have, need: need, left: Math.max(0, need - have) };
    };
    var fullMsg = function (L) { return _t(L.it.code + ' 은(는) 이미 BOM 수량만큼 표시됐습니다 (' + L.have + '/' + L.need + ') — 옮기려면 기존 핀을 끌거나 지우세요.', L.it.code + ' is already placed ' + L.have + '/' + L.need + '.'); };
    var statusOf = function (it, pm, d) {
        d = d || data();
        if (d.skip[it.code]) return 'skip';
        var have = (pm || placedMap(d))[it.code] || 0, need = needOf(it);
        if (!have && autoSkip(it)) return 'skip';
        if (have >= need) return 'done';
        return have > 0 ? 'part' : 'miss';
    };
    var tipOf = function (it, have) {
        var L = [];
        L.push(it.code + '  ' + (it.desc || ''));
        if (it.desc2) L.push(_t('내역2: ', 'Desc 2: ') + it.desc2);
        L.push(_t('수량: ', 'Qty: ') + (Math.round(it.qty * 1000) / 1000) + ' ' + (it.unit || '')
            + (it.rows.length > 1 ? _t('  (BOM ' + it.rows.length + '줄 합계)', '  (sum of ' + it.rows.length + ' rows)') : '')
            + (have != null ? _t('  · 표시 ', '  · placed ') + have + '/' + needOf(it) : ''));
        var r0 = it.rows[0] || {};
        if (r0.WGBEZ60) L.push('Group2: ' + r0.WGBEZ60);
        if (r0.MFRPN) L.push(_t('제조사: ', 'Maker: ') + r0.MFRPN);
        if (r0.EBORT) L.push(_t('설치지점: ', 'Install pt: ') + String(r0.EBORT).slice(0, 80));
        if (it.children.length) {
            L.push(_t('하위 구성품 ', 'Sub-components ') + it.children.length + ':');
            it.children.slice(0, P.tipChildren).forEach(function (c) {
                L.push('  · ' + (c.IDNRK || '') + ' ' + (c.OJTXP || '') + ' ×' + (c.MENGE || ''));
            });
            if (it.children.length > P.tipChildren) L.push('  … +' + (it.children.length - P.tipChildren));
        }
        return L.join('\n');
    };

    // ── 파일 ─────────────────────────────────────────────────────────
    var kindOf = function (name, type) {
        name = String(name || '');
        if (/^image\//.test(type || '') && !/\.(tif|tiff)$/i.test(name)) return 'image';
        for (var i = 0; i < P.kinds.length; i++) if (P.kinds[i].re.test(name)) return P.kinds[i].k;
        if (/pdf/i.test(type || '')) return 'pdf';
        return 'other';
    };
    // 🗂 [2026-12-04 사용자 요청 "자료를 등록할 때 사진·도면·3D … 자동 구분"] 이름 → 출처 힌트 → 파일 종류 순서.
    var pcbCatOf = function (name, kind) {
        for (var i = 0; i < P.catGuessPcb.length; i++) if (P.catGuessPcb[i].re.test(name || '')) return P.catGuessPcb[i].k;
        return kind === 'pcb' ? 'gerber' : kind === 'dxf' || kind === 'dwg' ? 'art' : kind === 'step' || kind === 'cad' ? 'model3d' : kind === 'image' ? 'photo' : 'etc';
    };
    var catGuess = function (name, kind, hint) {
        var i;
        if (CIR()) return pcbCatOf(name, kind);
        if (kind === 'step' || kind === 'cad') return 'model3d';
        if (kind === 'dxf' || kind === 'dwg' || kind === 'pcb') return /분해|explod/i.test(name || '') ? 'explode' : 'cad2d';
        for (i = 0; i < P.catGuess.length; i++) if (P.catGuess[i].re.test(name || '') && P.catGuess[i].k !== 'photo') return P.catGuess[i].k;
        if (hint) for (i = 0; i < P.catHint.length; i++) if (P.catHint[i].re.test(hint)) return P.catHint[i].k;
        for (i = 0; i < P.catGuess.length; i++) if (P.catGuess[i].re.test(name || '')) return P.catGuess[i].k;
        return kind === 'image' ? 'photo' : 'etc';
    };
    var catsOf = function () { return CIR() ? P.catsPcb : P.cats; };
    var catMeta = function (k) { var C = catsOf(); for (var i = 0; i < C.length; i++) if (C[i].k === k) return C[i]; return C[C.length - 1]; };
    var projFolderName = function () {
        var n = window._dsCurrentProjectFolderName ? window._dsCurrentProjectFolderName() : '';
        return n || 'ETC';
    };
    var folderRel = function () { if (PART) return PART.folder + '/PHOTOS'; return 'DOCUMENT/' + projFolderName() + '/' + P.folder; };
    var fkey = function (f) { return ((f && f.folder) || '') + '|' + ((f && f.name) || ''); };
    var fileUrl = function (f) {
        return BACKEND + '/doc/get?folder=' + encodeURIComponent(f.folder || '') + '&name=' + encodeURIComponent(f.name || '');
    };
    var safeName = function (s) { return String(s || '').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim(); };
    var stamp = function () {
        var d = new Date(), p = function (n) { return ('0' + n).slice(-2); };
        return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    };
    var newId = function () { return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

    // ── PDF·오피스 → 쪽 그림 (Document 사진 칸과 같은 길: pdf.js, 오피스는 /doc/to-pdf) ──
    var pdfLoad = async function (sh, buf) {
        var k = fkey(sh.file);
        if (_pdf[k] || _busy[k] || _fail[k]) return;
        if (!window.pdfjsLib) { _fail[k] = _t('PDF 기능을 불러오지 못했습니다', 'PDF support unavailable'); renderRight(); return; }
        _busy[k] = true;
        try {
            if (!buf) {
                var url = fileUrl(sh.file);
                if (sh.kind === 'office') url = url.replace('/doc/get?', '/doc/to-pdf?');
                var r = await fetch(url);
                if (!r.ok) {
                    var why = 'HTTP ' + r.status;
                    try { var j = await r.json(); if (j && j.error) why = j.error; } catch (e2) { /* 본문 없음 */ }
                    if (sh.kind === 'office' && r.status === 404 && !/파일이 없/.test(why)) why = _t('백엔드를 재시작해야 오피스 문서 미리보기가 됩니다', 'Restart the backend to preview Office files');
                    throw new Error(why);
                }
                buf = await r.arrayBuffer();
            }
            _pdf[k] = await window.pdfjsLib.getDocument({ data: buf }).promise;
            _pages[k] = _pdf[k].numPages || 1;
        } catch (e) {
            _fail[k] = (e && e.message) || String(e);
        } finally { delete _busy[k]; }
        renderRight();
    };
    var pageRender = async function (sh, p) {
        var k = fkey(sh.file), pk = k + '#' + p;
        if (_prev[pk] || _busy[pk] || _fail[pk] || !_pdf[k]) return;
        _busy[pk] = true;
        try {
            var page = await _pdf[k].getPage(p);
            var vp1 = page.getViewport({ scale: 1 });
            var vp = page.getViewport({ scale: Math.max(1, Math.min(4, 2200 / (vp1.width || 2200))) });
            var cv = document.createElement('canvas');
            cv.width = vp.width; cv.height = vp.height;
            await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
            _prev[pk] = cv.toDataURL('image/png');
        } catch (e) { _fail[pk] = (e && e.message) || String(e); } finally { delete _busy[pk]; }
        renderRight();
    };
    // ── 📐 DXF·DWG → 그림 (2026-12-07 사용자 요청 "2D DWG 뷰어") ── DWG 는 백엔드가 그 PC 의 변환기로 DXF 로 바꿔 준다
    var cad2dLoad = async function (sh, text) {
        var k = fkey(sh.file), pk = k + '#1';
        if (_prev[pk] || _busy[k] || _fail[k]) return;
        if (!window._dxfToSvg) { _fail[k] = _t('DXF 보기(js/97)를 불러오지 못했습니다', 'DXF viewer not loaded'); renderRight(); return; }
        _busy[k] = true;
        try {
            if (text == null && sh.kind === 'dwg') text = await dwgViewGet(sh.file);   // 💾 다른 PC 가 한 번 변환해 둔 NAS 저장본
            var res = null;
            if (sh.kind === 'pcb') {   // 🔌 거버 묶음(같이 올린 층들 = sh.group)·zip·PADS ASCII — js/115
                if (!window._pcbSheetToDxfLike) throw new Error(_t('PCB 보기(js/115)를 불러오지 못했습니다', 'PCB viewer not loaded'));
                var _pf = [sh.file].concat(sh.group || []).map(function (f) { return { name: f.orig || f.name, url: _pcbSeed[fkey(f)] || fileUrl(f), u8: _pcbSeedU8[fkey(f)] }; });
                if (isPadsBin(sh.file)) _pf = [{ name: (sh.file.orig || sh.file.name) + '.asc', u8: new TextEncoder().encode(await padsText(sh.file)) }];
                res = await window._pcbSheetToDxfLike(_pf);
                text = '';
            }
            if (text == null) {
                var url = fileUrl(sh.file);
                if (sh.kind === 'dwg') url = url.replace('/doc/get?', '/doc/dwg-dxf?');
                var r = await fetch(url);
                if (!r.ok) {
                    var why = 'HTTP ' + r.status, j = null;
                    try { j = await r.json(); if (j && j.error) why = j.error; } catch (e2) { /* 본문 없음 */ }
                    if (j && j.noConverter) _noConv[k] = true;
                    else if (sh.kind === 'dwg' && r.status === 404 && !/파일이 없/.test(why)) why = _t('백엔드를 재시작해야 DWG 미리보기가 됩니다', 'Restart the backend to preview DWG files');
                    throw new Error(why);
                }
                text = await r.text();
                if (sh.kind === 'dwg') dwgViewPut(sh.file, text);   // 기다리지 않는다 — 저장이 실패해도 보기는 된다
            }
            if (!res) res = window._dxfToSvg(text);
            _pages[k] = 1;
            if (res.pcb) _pcbInfo[k] = res.pcb;   // 🔌 넷·부품(고르기용)
            if (CIR() && !EXT && res.pcb && res.pcb.parts && PART.pl.sheets.indexOf(sh) >= 0) { var rfs = Object.keys(res.pcb.parts).join(' '); if (rfs !== (sh.refs || '')) { sh.refs = rfs; partSaveSoon(); } setTimeout(function () { if (CIR()) renderLeft(); }, 0); }   // 다음엔 이 자료를 안 열어도 ✓ 를 안다
            _geo[k] = { g: res.geo || null, snap: res.snap || new Float64Array(0), snapL: res.snapL || null, circles: res.circles || [], closed: res.closed || [], layers: res.layers || [], texts: res.texts || [], svg: res.svg, hid: {}, grid: null };
            cadBlobApply(sh);   // 🗂 꺼 둔 레이어를 숨긴 그림으로   // 📏 치수 재기용
            var sk = Object.keys(res.skipped || {});
            if (sk.length) _cadNote[k] = _t('못 그린 요소: ', 'Not drawn: ') + sk.map(function (t) { return t + ' ' + res.skipped[t]; }).join(', ');
        } catch (e) {
            _fail[k] = (e && e.message) || String(e);
        } finally { delete _busy[k]; }
        renderRight();
    };
    var _noConv = {}, _cadNote = {}, _geo = {}, _pcbInfo = {}, _pcbSeed = {}, _pcbSeedU8 = {};
    window._bpPcbInfo = function () { var sh = activeSheet(); return sh && sh.file ? _pcbInfo[fkey(sh.file)] || null : null; };
    // 🗂 [2026-12-07 사용자 요청 "DWG 에서 레이어 켜고 끄는 기능"] 꺼 둔 레이어 = sheet.layersOff({이름:1}, 저장 — 팀이 같이 본다).
    //    한 번도 안 고른 자료는 도면 파일에서 꺼짐·얼림인 레이어가 꺼진 채로. 그림은 다시 그리지 않고 SVG 의 <style> 한 줄만 바꾼다.
    //    🔎 하나씩 보기(2026-12-16 사용자 요청 "Layer 별로 별도로") = 이 화면에서만(저장 안 함) 그 레이어 + 판 외곽. 끄면 원래 켜 둔 레이어 그대로.
    var soloOf = function (sh, G) { var s = ST.solo; return s && sh && G && s.sid === sh.id && (G.layers || []).some(function (L) { return L.name === s.name; }) ? s.name : ''; };
    var layersOffOf = function (sh, G) {
        var one = soloOf(sh, G);
        if (one) { var so = {}; G.layers.forEach(function (L) { if (L.name !== one && L.role !== 'outline') so[L.name] = 1; }); return so; }
        if (sh && sh.layersOff) return sh.layersOff;
        var o = {}; (G && G.layers || []).forEach(function (L) { if (L.off) o[L.name] = 1; }); return o;
    };
    var cadBlobApply = function (sh) {
        if (!sh || !sh.file) return;
        var k = fkey(sh.file), G = _geo[k];
        if (!G || !G.svg) return;
        var off = layersOffOf(sh, G), hid = {}, css = [];
        G.layers.forEach(function (L, i) { if (off[L.name]) { hid[i] = 1; css.push('g[data-l="' + i + '"]'); } });
        G.hid = hid; G.sig = cadSig(sh, G);
        var old = _prev[k + '#1'];
        var hideCss = css.length ? css.join(',') + '{display:none}' : '';
        // 한 장만 볼 땐 또렷하게 — 겹쳐 볼 때 쓰는 투명도가 남아 솔더마스크·패드가 검은 바탕에 묻혔다(2026-12-16 실제 거버로 확인)
        if (sh.kind === 'pcb' && soloOf(sh, G)) hideCss += 'g[data-l]{opacity:1}';
        var darkCss = cadDark() ? 'rect{fill:#1e1e1e}path[stroke="#222"]{stroke:#e9ecef}text[fill="#222"]{fill:#e9ecef}path[stroke="#1c56c9"]{stroke:#74a7ff}' : '';
        var hlCss = sh.kind === 'pcb' && window._pcbHlCss ? window._pcbHlCss(pcbSelOf(sh)) : hasParts(sh) ? dxfHlCss(sh) : '';   // 🔌 고른 넷·부품만 밝게
        // [2026-12-15 사용자 신고 "부품들이 다 확대되어 뭉쳐 보임"] DWG·DXF 선은 화면 px 로 일정하게 — 그림 폭 기준이면 본 그림으로 크게 맞출 때 선도 10배 굵어진다.
        //    ⚠️ PCB(거버·PADS)는 선 폭이 진짜 배선 폭이라 건드리지 않는다.
        var thin = sh.kind === 'pcb' ? '' : 'path{vector-effect:non-scaling-stroke;stroke-width:' + ((window.DXF_VIEW_POLICY || {}).strokeScreen || 0.8) + 'px}';
        G.css = hideCss + darkCss + (sh.kind === 'pcb' ? hlCss : '');
        _prev[k + '#1'] = URL.createObjectURL(new Blob([G.svg.replace('/*LAYER-OFF*/', G.css + thin + (sh.kind === 'pcb' ? '' : hlCss))], { type: 'image/svg+xml' }));
        if (old && /^blob:/.test(old)) setTimeout(function () { try { URL.revokeObjectURL(old); } catch (e) { /* 무시 */ } }, 2000);
    };
    var cadDark = function () { try { return localStorage.getItem('gantt_bomplace_cad_dark') === '1'; } catch (e) { return false; } };
    var cadSig = function (sh, G) { return sh.id + '|' + Object.keys(layersOffOf(sh, G)).sort().join('|') + '|' + (cadDark() ? 'd' : 'l') + '|' + pcbSelKey(sh); };
    // ── 🔌 PCB 고르기 — 넷·부품 (2026-12-14 사용자 요청 "net 확인·부품 선택·레이어별 보기") ──
    //    도면을 누르면(핀 찍는 중이 아닐 때) 그 자리 패드·배선의 넷 전체, 외형·번호면 그 부품을 밝게. 같은 패드를 또 누르면 부품.
    //    부품 ↔ BOM: 고른 부품 번호가 BOM 설치지점(EBORT)에 있으면 그 코드를 왼쪽 목록에서 깜박이고, 목록 코드를 고르면(초록) 그 설치지점 부품들이 밝아진다.
    var pcbSel = null, _actEl = null;   // _actEl: 지금 누른 data-bp-act 단추(값을 단 단추용)   // { sid, net, ref, pin, refs:[] }
    var pcbRefsOfCode = function (code) {
        var it = level1(bomStore()).filter(function (x) { return x.code === code; })[0], out = [];
        if (it) it.rows.forEach(function (r) { String(r.EBORT || '').split(/[,;\s]+/).forEach(function (x) { x = x.trim(); if (x) out.push(x); }); });
        return out;
    };
    var pcbCodeOfRef = function (ref) {
        var hit = null, its = level1(bomStore()); its = its.filter(function (it) { return /^회로/.test(((it.rows || [])[0] || {}).WGBEZ60 || '회로'); }).concat(its);   // 접착제가 'For C2' 로 같은 번호를 적는다 — 회로 부품 먼저
        its.some(function (it) { return it.rows.some(function (r) { return String(r.EBORT || '').split(/[,;\s]+/).some(function (x) { if (x.trim() === ref) { hit = it; return true; } return false; }); }); });
        return hit;
    };
    // 🔩 DXF·DWG 도 부품 번호가 읽히면(js/97 findParts) PCB 자료처럼 BOM 설치지점과 맞춘다 — 넷·3D 는 없다 (2026-12-15 사용자 요청)
    var hasParts = function (sh) { return !!sh && !!sh.file && (sh.kind === 'pcb' || ((sh.kind === 'dxf' || sh.kind === 'dwg') && !!(_pcbInfo[fkey(sh.file)] || {}).fromDxf)); };
    var dxfHlCss = function (sh) {
        var s = pcbSelOf(sh), pt = (_pcbInfo[fkey(sh.file)] || {}).parts || {}, rs = s ? (s.refs || []).filter(function (r) { return pt[r]; }) : [];
        if (!rs.length) return '';
        var q = function (t) { return rs.map(function (r) { return t + '[data-r="' + String(r).replace(/["\\]/g, '\\$&') + '"]'; }).join(','); };
        return 'g[data-l] *{opacity:.3}' + q('path') + '{opacity:1;stroke:#e8590c;stroke-width:2px}' + q('text') + '{opacity:1;fill:#e8590c}';
    };
    // BOM 설치지점이 이 도면에 얼마나 있나 — 같은 보드면 거의 전부여야 한다(미실장은 반대로 도면에만 있다)
    var refMatch = function (sh) {
        var info = sh && sh.file ? _pcbInfo[fkey(sh.file)] : null; if (!info || !info.parts) return null;
        var n = 0, hit = 0, seen = {};
        level1(bomStore()).forEach(function (it) { it.rows.forEach(function (r) { String(r.EBORT || '').split(/[,;\s]+/).forEach(function (x) { x = x.trim(); if (!/\d/.test(x) || seen[x]) return; seen[x] = 1; n++; if (info.parts[x]) hit++; }); }); });
        return n ? { n: n, hit: hit, low: n >= P.refMatchN && hit < n * P.refMatchMin } : null;
    };
    window._bpRefMatch = function () { return refMatch(activeSheet()); };
    var pcbSelOf = function (sh) {
        if (!hasParts(sh)) return null;
        if (pcbSel && pcbSel.sid === sh.id) return { net: pcbSel.net, refs: pcbSel.refs || [] };
        var c = ST.hlCode || ST.armed; return c ? { net: '', refs: pcbRefsOfCode(c) } : null;
    };
    var pcbSelKey = function (sh) { var s = pcbSelOf(sh); return s ? (s.net || '') + '#' + (s.refs || []).join(',') : ''; };
    var pcbRefresh = function (sh) {
        if (!hasParts(sh)) return;
        var k = fkey(sh.file), G = _geo[k]; if (!G || G.sig === cadSig(sh, G)) { pcbInfoBar(sh); return; }
        cadBlobApply(sh);
        var img = document.querySelector('#bp-canvas img.bp-img'); if (img && _prev[k + '#1']) img.src = _prev[k + '#1'];
        pcbInfoBar(sh);
    };
    var pcbInfoBar = function (sh) {
        var el = document.getElementById('bp-pcbsel'); if (!el) return;
        var info = sh && sh.file ? _pcbInfo[fkey(sh.file)] : null, s = pcbSel && sh && pcbSel.sid === sh.id ? pcbSel : null, h = '';
        if (s && info) {
            if (s.net) {
                var nn = info.nets && info.nets[s.net], gen = /^c\d+$/.test(s.net);
                h += '🔗 ' + (gen ? _esc(_t('이어진 동박(근사)', 'Connected copper (approx.)')) : _esc(_t('넷 ', 'Net ')) + '<b>' + _esc(s.net) + '</b>')
                    + (nn && nn.pins ? ' · ' + _esc(_t('핀 ', 'pins ')) + nn.pins.length + ' <span style="color:#888;">' + _esc(nn.pins.slice(0, 12).join(' ')) + (nn.pins.length > 12 ? ' …' : '') + '</span>' : '');
            }
            var ref = s.ref || (s.refs && s.refs.length === 1 ? s.refs[0] : '');
            var pp = ref && info.parts ? info.parts[ref] : null;
            if (ref) {
                var it = pcbCodeOfRef(ref);
                h += (h ? ' · ' : '') + '🔩 <b>' + _esc(ref) + '</b>' + (s.pin ? '.' + _esc(s.pin) : '')
                    + (pp ? ' <span style="color:#555;">' + _esc([pp.type || pp.foot || '', pp.val || '', pp.side === 'bottom' ? _t('아랫면', 'bottom') : _t('윗면', 'top'), (pp.ori || 0) + '°'].filter(Boolean).join(' · ')) + '</span>' : '')
                    + (it ? ' · BOM <span class="bp-code" data-bp-code="' + _esc(it.code) + '">' + _esc(it.code) + '</span> <span style="color:#555;">' + _esc(it.desc || '') + '</span>' : (level1(bomStore()).length ? ' · <span style="color:#b26a00;">' + _esc(_t('BOM 설치지점에 없음', 'not in BOM install points')) + '</span>' : ''));
                if (pp && pp.pins && !s.net) { var pins = Object.keys(pp.pins).filter(function (k2) { return pp.pins[k2].net; }); if (pins.length) h += ' <span style="color:#888;">· ' + _esc(pins.slice(0, 10).map(function (k2) { return k2 + ' ' + pp.pins[k2].net; }).join(', ')) + (pins.length > 10 ? ' …' : '') + '</span>'; }
            }
            h += ' <a href="javascript:void(0)" data-bp-act="pcb-clear" title="' + _esc(_t('고르기 풀기 (Esc)', 'Clear (Esc)')) + '" style="text-decoration:none;">✕</a>';
        } else if (info) {
            var c = ST.hlCode || ST.armed, refs = c ? pcbRefsOfCode(c) : [];
            var mt = refMatch(sh);
            var mtH = !mt ? '' : mt.low ? '<span style="color:#b26a00;" title="' + _esc(_t('BOM 설치지점 ' + mt.n + '개 중 도면에 있는 번호가 ' + mt.hit + '개뿐입니다. 다른 보드나 다른 리비전의 도면이면 번호가 같아도 같은 부품이 아닙니다.', 'Only ' + mt.hit + ' of ' + mt.n + ' BOM refs are on this drawing — it may be another board/revision.')) + '">⚠ ' + _esc(_t('설치지점 ' + mt.hit + '/' + mt.n + '만 맞음 — 다른 보드 도면일 수 있음', 'Only ' + mt.hit + '/' + mt.n + ' refs match — other board?')) + '</span> · '
                : '<span style="color:#2b8a3e;">' + _esc(_t('설치지점 ' + mt.hit + '/' + mt.n + ' 맞음', mt.hit + '/' + mt.n + ' refs match')) + '</span> · ';
            // 🔩 거버만 있는 보드 — 부품 번호를 어디서 얻었나(js/120). 실크에서 읽은 자리는 근사라 밝힌다
            var ps = info.partsSrc, psH = !ps ? '' : ps.src === 'odb' ? '<span style="color:#555;" title="' + _esc(_t('거버와 같이 온 ODB++ 의 부품 좌표로 — 핀 ' + ps.of + '개 중 ' + ps.hit + '개가 패드와 맞았습니다', 'From ODB++')) + '">' + _esc(_t('부품 ' + ps.n + ' (ODB 좌표)', ps.n + ' parts (ODB++)')) + '</span> · ' : ps.src === 'xls' ? '<span style="color:#555;" title="' + _esc(_t('거버 묶음의 좌표(' + ps.file + ')에서 — 2핀 부품 ' + ps.of + '개 중 ' + ps.hit + '개가 패드와 맞았습니다', 'From ' + ps.file)) + '">' + _esc(_t('부품 ' + ps.n + ' (좌표 파일)', ps.n + ' parts (sheet)')) + '</span> · '
                : '<span style="color:#b26a00;" title="' + _esc(_t('좌표 파일이 없어 실크 글자에서 부품 번호를 읽었습니다. 번호는 거의 맞지만 자리는 가장 가까운 부품으로 짐작한 것이라 5개 중 1개쯤 옆 부품일 수 있습니다' + (ps.near ? ' · 자리를 못 정한 ' + ps.near + '개는 글자 위치' : '') + '. 좌표 파일(Pick Place .csv · …좌표.xlsx)이나 ODB 폴더가 든 zip 을 거버와 같이 올리면 정확해집니다.', 'Refs read from silkscreen; positions are approximate.')) + '">≈ ' + _esc(_t('부품 ' + ps.n + ' (실크에서 읽음 · 자리 근사)', ps.n + ' refs from silk (approx.)')) + '</span> · ';
            h = psH + mtH + (c && refs.length ? '🔩 ' + _esc(c) + ' — ' + _esc(_t('설치지점 ', 'install pts ')) + refs.length + ': ' + _esc(refs.slice(0, 16).join(' ')) + (refs.length > 16 ? ' …' : '')
                : '<span style="color:#888;">' + _esc(info.fromDxf ? _t('도면의 부품을 누르면 BOM 코드를, 왼쪽 BOM 코드를 고르면 그 설치지점 부품을 주황으로 보여 줍니다', 'Click a part for its BOM code; pick a BOM code to highlight its parts') : _t('도면을 누르면 넷(패드·배선)·부품(외형·번호)을 고릅니다 · 왼쪽 BOM 코드를 고르면 그 설치지점 부품이 밝아집니다', 'Click a pad/trace for its net, an outline/ref for the part')) + '</span>');
        }
        el.innerHTML = h;
        if (is3dOn(sh)) p3dSel();   // 3D 도 같은 부품·넷을
        ngFollow(sh);
    };
    // 🔗 연결도(js/117) — 도면 아래 칸. 도면·목록·3D 에서 고른 부품(넷)을 따라 바뀌고, 연결도의 부품·넷을 누르면 도면도 따라간다 (2026-12-15 사용자 요청)
    var NG = { sid: '', cur: null, hist: [], side: 'board', lay: 'auto', ratio: { h: 50, v: 46 }, all: false, view: '', exp: {}, pick: null, depth: 2, m: null, sig: '' };   // view: '' 고른 부품 · 'whole' 전체 · 'sch' 회로도 PDF
    try { NG.depth = Math.min(3, Math.max(1, +localStorage.getItem('gantt_bomplace_ngdepth') || 2)); NG.lay = localStorage.getItem('gantt_bomplace_nglay') || 'auto'; Object.assign(NG.ratio, JSON.parse(localStorage.getItem('gantt_bomplace_ngratio') || '{}')); } catch (e) { /* 기본값 */ }
    // 📄 이 보드 자료에 올린 회로도 PDF — 부품 번호가 이 보드와 가장 많이 맞는 것 하나 (2026-12-15 사용자 회로도 PDF)
    var _sch = {}, _schWords = {};   // 보드 자료 열쇠 → { v, pages, name } | { err } | { busy }
    var schPdfs = function () { return (data().sheets || []).filter(function (s) { return s.kind === 'pdf' && s.file; }); };
    var schKey = function (sh) { return fkey(sh.file) + '||' + schPdfs().map(function (s) { return fkey(s.file); }).join('|'); };
    var schLoad = async function (sh) {
        var key = schKey(sh), info = _pcbInfo[fkey(sh.file)]; if (_sch[key]) return _sch[key]; _sch[key] = { busy: 1 };
        var best = null, fail = '';
        for (var s of schPdfs()) {
            var k = fkey(s.file);
            try {
                if (!_schWords[k]) {
                    if (!_pdf[k]) await pdfLoad(s);
                    for (var w = 0; w < 100 && !_pdf[k] && _busy[k]; w++) await new Promise(function (r) { setTimeout(r, 200); });
                    if (!_pdf[k]) { fail = _fail[k] || ''; continue; }
                    var ps = [];
                    for (var i = 1; i <= _pdf[k].numPages && i <= 40; i++) { var pg = await _pdf[k].getPage(i), vp = pg.getViewport({ scale: 1 }); ps.push({ page: pg, w: vp.width, h: vp.height, words: window._pcbSchWords(await pg.getTextContent(), vp) }); }
                    _schWords[k] = ps;
                }
                var v = window._pcbSchView(info, _schWords[k]);
                if (!best || v.nRef > best.v.nRef) best = { v: v, pages: _schWords[k], name: s.title || s.file.orig || s.file.name };
            } catch (e) { fail = (e && e.message) || String(e); }
        }
        _sch[key] = best && best.v.nRef >= Math.max(2, best.v.nBoard * window.PCB_NETGRAPH.schHit) ? best
            : { err: !schPdfs().length ? _t('이 보드 자료에 회로도 PDF 가 없습니다. 회로도를 PDF 로 저장해 ＋ 로 올리면, 여기서 부품·넷을 서로 눌러 찾아볼 수 있습니다.', 'No schematic PDF here. Add one with ＋ to cross-probe parts and nets.')
                : fail && !best ? _t('PDF 를 읽지 못했습니다: ', 'Could not read the PDF: ') + fail
                : _t('올린 PDF 에서 이 보드의 부품 번호를 거의 찾지 못했습니다(부품 ' + (best ? best.v.nBoard + '개 중 ' + best.v.nRef + '개' : 0) + '). 다른 보드의 회로도이거나, 글자가 그림으로 저장된 PDF 입니다.', 'The PDF text does not match this board.') };
        if (fail && _sch[key].err) { var kk = key; setTimeout(function () { delete _sch[kk]; }, 5000); }   // 받기 실패는 다시 해 볼 수 있게
        return _sch[key];
    };
    window._bpNgState = function () { return NG; };   // 하네스용
    var ngOk = function (sh) { return !!sh && sh.kind === 'pcb' && !!sh.file && !!window._pcbNetGraphOk && window._pcbNetGraphOk(_pcbInfo[fkey(sh.file)]); };
    // 🪟 도면 ↔ 연결도 배치 (2026-12-15 사용자 요청 "왔다 갔다 하는 칩 · 좌우 분할, 둘 다") — h 좌우 · v 위아래 · one 하나만 크게(오가기 칩).
    //    auto = 칸 폭이 넉넉하면 좌우, 아니면 하나만. one 에서 안 보이는 쪽은 display 가 아니라 visibility 로 숨긴다(스크롤·배율·칸 크기가 그대로 남게).
    var ngLay = function () { if (NG.lay === 'h' || NG.lay === 'v' || NG.lay === 'one') return NG.lay; var r = document.getElementById('bp-right'); return r && r.clientWidth >= window.PCB_NETGRAPH.splitMinW ? 'h' : 'one'; };
    var ngWrap = function (stage, sh) {
        if (!ST.ngOpen || !ngOk(sh)) return stage;
        var lay = NG._lay = ngLay(), pct = NG.ratio[lay] || 50;
        return '<div id="bp-split" data-lay="' + lay + '" data-side="' + NG.side + '"><div id="bp-split-a">' + stage
            + (lay === 'one' ? '<button id="bp-ng-tab" data-bp-act="ng-swap" title="' + _esc(_t('연결도 화면으로', 'To the connections')) + '" style="' + BTN() + '"></button>' : '') + '</div>'
            + (lay === 'one' ? '' : '<div id="bp-split-bar" title="' + _esc(_t('끌어서 비율 바꾸기 · 두 번 누르면 반반', 'Drag to resize · double-click for half')) + '"></div>')
            + '<div id="bp-ng"' + (lay === 'one' ? '' : ' style="flex:0 0 ' + pct + '%;"') + '><div id="bp-ng-hd"></div><div id="bp-ng-body"></div></div></div>';
    };
    var ngBackName = function () { return NG.view === 'sch' ? _t('회로도로', 'To schematic') : NG.view === 'whole' ? _t('전체 연결도로', 'To whole board') : _t('연결도로', 'To connections'); };
    // 오가기 칩 — 하나만 크게 볼 때, 고른 부품·넷 바로 옆. 연결도 쪽은 이동·확대를 따라가고, 도면 쪽은 그림 안 % 자리라 저절로 따라간다
    var ngChips = function () {
        var sp = document.getElementById('bp-split'), one = !!sp && sp.getAttribute('data-lay') === 'one', p = one ? NG.pick : null, sh = activeSheet();
        var tab = document.getElementById('bp-ng-tab'); if (tab) tab.textContent = ngBackName();
        [].forEach.call(document.querySelectorAll('.bp-swap'), function (e) { e.remove(); });
        if (!p) return;
        var mk = function (txt, tip) { var b = document.createElement('button'); b.className = 'bp-swap'; b.setAttribute('data-bp-act', 'ng-swap'); b.title = tip; b.textContent = txt; return b; }, nm = p.ref || p.net;
        if (NG.m && NG.m.main) { var c = mk(_t('도면에서 보기', 'Show on board'), _t(nm + ' 을(를) 도면에서 보기', 'Show ' + nm + ' on the board')); c.id = 'bp-swap-ng'; document.getElementById('bp-ng').appendChild(c); ngChipMove(); }
        if (is3dOn(sh)) {   // 🧊 3D — 화면을 돌리면 칩도 부품·넷을 따라간다
            var bd3 = document.getElementById('bp-3d-body'); if (!bd3 || !(p.ref && p3dBoxOf(p.ref) || p3dNetBox())) return;
            var e3 = mk(ngBackName(), _t(nm + ' 을(를) 연결도에서 보기', 'Show ' + nm + ' in the connections')); e3.id = 'bp-swap-3d'; bd3.appendChild(e3); p3dChipMove(); return;
        }
        var cv = document.getElementById('bp-canvas'), img = cv && cv.querySelector('img.bp-img'); if (!img || !sh) return;
        if (!img.naturalWidth) { img.addEventListener('load', function () { setTimeout(ngChips, 0); }, { once: true }); return; }
        var bx = pcbBoxOf(sh, p.ref, p.ref ? '' : p.net); if (!bx) return;
        var d = mk(ngBackName(), _t(nm + ' 을(를) 연결도에서 보기', 'Show ' + nm + ' in the connections')); d.id = 'bp-swap-board';
        d.style.left = Math.min(99, bx.x1 / bx.w * 100) + '%'; d.style.top = bx.y0 / bx.h * 100 + '%'; cv.appendChild(d);
    };
    // 3D 부품의 화면 테두리(3D 칸 기준 px) — 모서리 8개를 카메라로 비춘다. front=false: 지금 보는 면의 뒤쪽 부품
    var p3dBoxOf = function (ref) {
        var m = _p3d && _p3d.mount, os = m ? m.meshes.filter(function (o) { return o.userData.part && o.userData.part.ref === ref; }) : []; if (!os.length) return null;
        var cam = m.camera, v = cam.position.clone(), w = m.renderer.domElement.clientWidth, h = m.renderer.domElement.clientHeight, r = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, w: w, h: h, behind: false }; if (!w || !h) return null;
        cam.updateMatrixWorld();
        os.forEach(function (o) { o.updateWorldMatrix(true, true); o.traverse(function (c) {
            if (!c.geometry) return; if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); var b = c.geometry.boundingBox;
            for (var i = 0; i < 8; i++) {
                v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(c.matrixWorld).project(cam);
                if (v.z > 1) r.behind = true;   // 카메라 뒤
                var x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
            }
        }); });
        r.front = (os[0].userData.part.side === 'b') === (cam.position.z < 0);
        r.seen = !r.behind && r.x1 > 8 && r.x0 < w - 8 && r.y1 > 8 && r.y0 < h - 8;
        return r;
    };
    // 고른 넷 — 화면에 보이는 첫 점(패드·비아 먼저) 하나. 매번 같은 차례로 골라 돌려도 칩이 이리저리 튀지 않는다
    var p3dNetBox = function () {
        var m = _p3d && _p3d.mount, s = m && m.netSpots ? m.netSpots() : [], q = s.filter(function (a) { return a.seen && a.front; })[0] || s.filter(function (a) { return a.seen; })[0]; if (!s.length) return null;
        var el = m.renderer.domElement; return q ? { x0: q.x - 4, x1: q.x + 4, y0: q.y - 8, y1: q.y + 8, w: el.clientWidth, h: el.clientHeight, seen: true, front: q.front } : { seen: false, front: false };
    };
    var p3dChipMove = function () {
        var c = document.getElementById('bp-swap-3d'); if (!c) return;
        var r = NG.pick ? (NG.pick.ref && p3dBoxOf(NG.pick.ref)) || p3dNetBox() : null; if (!r || !r.seen) { c.style.display = 'none'; return; }
        c.style.display = ''; var cw = c.offsetWidth || 70, x = r.x1 + 10; if (x + cw > r.w - 4) x = r.x0 - cw - 10;
        c.style.left = Math.max(4, Math.min(r.w - cw - 4, x)) + 'px'; c.style.top = Math.max(4, Math.min(r.h - 28, r.y0 - 4)) + 'px';
    };
    // 3D 에서 고른 부품을 잠깐 깜박인다 — 화면 밖이거나 뒷면이면 그 부품 쪽으로 먼저 옮긴다
    var _p3dBk = 0, p3dBlink = function (ref) {
        var m = _p3d && _p3d.mount, r = m && p3dBoxOf(ref); if (!r) return;
        if (!r.seen || !r.front) m.focus([ref]);
        var my = ++_p3dBk, n = 0, step = function () { if (my !== _p3dBk || !_p3d || _p3d.mount !== m || !pcbSel || pcbSel.ref !== ref) return; m.select(n % 2 ? [] : [ref]); if (++n < 7) setTimeout(step, 220); }; step();
    };
    // 🔦 (2026-12-16 사용자 요청 "상호 하이라이트") 부품들 → 3D 에서 밝히고, 안 보이거나(화면 밖·뒷면) 너무 작으면 그쪽으로 옮긴 뒤 깜박인다. 치수 목록의 줄도 같이
    var p3dShow = function (refs, noMove) {
        var m = _p3d && _p3d.mount; if (!m || !refs || !refs.length) return false;
        var bs = refs.map(p3dBoxOf).filter(Boolean); if (!bs.length) return false;
        var ok = bs.some(function (r) { return r.seen && r.front && (r.x0 + r.x1) / 2 > 24 && (r.x0 + r.x1) / 2 < r.w - 24 && (r.y0 + r.y1) / 2 > 24 && (r.y0 + r.y1) / 2 < r.h - 24 && (refs.length > 6 || Math.max(r.x1 - r.x0, r.y1 - r.y0) > 16); }); if (!ok && !noMove) m.focus([refs.filter(function (x) { return p3dBoxOf(x); })[0]]);
        p3dMark(refs);
        var my = ++_p3dBk, n = 0, step = function () { if (my !== _p3dBk || !_p3d || _p3d.mount !== m) return; m.select(n % 2 ? [] : refs); if (++n < 7) setTimeout(step, 220); else p3dSel(); }; step();
        return true;
    };
    var p3dNowRefs = function () { return pcbSel && pcbSel.ref ? [pcbSel.ref] : ST.hlCode || ST.armed ? pcbRefsOfCode(ST.hlCode || ST.armed) : []; };
    var p3dMark = function (refs) { var el = _p3d && _p3d.dims && _p3d.box.querySelector('#bp-3d-dims'); if (el && window._pcbDimsMark) window._pcbDimsMark(el, refs); };
    // 코드 하나 고르기(또 누르면 끔) — 왼쪽 목록·도면·3D·치수 목록이 같이
    var pcbShowCode = function (code) {
        var off = ST.hlCode === code && !pcbSel; pcbSel = null; ST.armed = ''; ST.hlCode = off ? '' : code; _p3dBk++;
        paintHl(); p3dSel(); if (off) { p3dMark([]); return; }
        flashListItem(code); p3dShow(pcbRefsOfCode(code));
    };
    // 3D 를 다시 세운 뒤 — 규격 모양(js/129) → 단계 색(js/122) → 고른 부품 차례로 다시 입힌다
    var p3dAfter = function () { var m = _p3d && _p3d.mount; if (!m) return; if (m.stdApply) m.stdApply(); if (window._bdPublishSoon) window._bdPublishSoon(m, PART, _p3d.k);   // 🔌 기구뷰어로(js/144)
        if (window._pcbDimsPaint) window._pcbDimsPaint(m, m._pdFlt || ''); p3dSel(); p3dNeedTags(); };
    // 왼쪽 목록에 '3D 필요' 꼬리표 — 3D 를 세운 뒤에만 안다
    var p3dNeedTags = function () {
        var m = _p3d && _p3d.mount, need = {}; if (m && window._pcbNeed3d) window._pcbDimsRows(m).forEach(function (r) { if (r.p.code && window._pcbNeed3d(r)) need[r.p.code] = 1; });
        Array.prototype.forEach.call(document.querySelectorAll('#bp-list [data-bp-item]'), function (w) {
            var t = w.querySelector('.bp-need3d'), on = need[w.getAttribute('data-bp-item')]; if (!on) { if (t) t.remove(); return; } if (t) return;
            t = document.createElement('span'); t.className = 'bp-need3d'; t.textContent = _t('3D 필요', '3D?'); t.title = _t('크기를 몰라 어림으로 세운 부품 — 제조사 3D 파일이나 승인원 치수가 필요합니다', 'Estimated shape — needs a 3D file');
            t.style.cssText = 'flex-shrink:0; font-size:10px; line-height:15px; padding:0 5px; border-radius:8px; background:#fff; border:1px solid #d9480f; color:#d9480f;'; var c = w.querySelector('.bp-cnt'); w.insertBefore(t, c);
        });
    };
    // 넷 깜박임 — 화면 밖이거나 반대 면에만 있으면 넷 전체가 보이게 먼저 옮긴다
    var p3dBlinkNet = function (net) {
        var m = _p3d && _p3d.mount; if (!m || !m.net || !m.net(net)) return;
        var r = p3dNetBox(); if (!r || !r.seen || !r.front) m.focusNet();
        var my = ++_p3dBk, n = 0, step = function () { if (!_p3d || _p3d.mount !== m) return; if (my !== _p3dBk) { m.netShow(true); return; } m.netShow(n % 2 === 0); if (++n < 7) setTimeout(step, 220); }; step();
    };
    var ngChipMove = function () {
        var c = document.getElementById('bp-swap-ng'), m = NG.m && NG.m.main, bd = document.getElementById('bp-ng-body'); if (!c) return;
        if (!m || !m.isConnected || !bd) { c.style.display = 'none'; return; }
        var r = (m.querySelector('rect') || m).getBoundingClientRect(), b = bd.getBoundingClientRect(), top = bd.offsetTop, w = c.offsetWidth || 90;
        if (r.right < b.left || r.left > b.right || r.bottom < b.top || r.top > b.bottom) { c.style.display = 'none'; return; }
        c.style.display = '';
        var cb = m.parentNode && m.parentNode.querySelector && m.parentNode.querySelector(':scope > .ng-c'), cr = cb && cb !== m ? cb.getBoundingClientRect() : null, L = r.left - b.left - w - 22, R = r.right - b.left + 22;
        var x = cr && r.right <= cr.left + 2 ? (L >= 4 ? L : R) : R + w <= b.width - 4 ? R : L;   // 가운데 부품의 바깥쪽에(넷 이름을 안 가리게) · ＋ 단추는 비켜서
        if (x < 4) x = Math.max(4, Math.min(b.width - w - 4, r.left - b.left + 8));
        c.style.left = x + 'px'; c.style.top = top + Math.max(2, Math.min(b.height - 26, r.top - b.top - 3)) + 'px';
    };
    var ngSwap = function () {
        var sp = document.getElementById('bp-split'); if (!sp) return;
        NG.side = NG.side === 'ng' ? 'board' : 'ng'; sp.setAttribute('data-side', NG.side);
        var p = NG.pick, sh = activeSheet();
        if (NG.side === 'ng') { if (p) ngMark({ blink: true, reveal: true }); }
        else if (p && is3dOn(sh)) { if (p.ref) p3dBlink(p.ref); else p3dBlinkNet(p.net); p3dChipMove(); }
        else if (p) pcbBlink(sh, p.ref, p.ref ? '' : p.net);
    };
    var ngLayPick = function (btn) {
        if (!window._pickDropdown) return;
        window._pickDropdown(null, btn, [{ id: 'auto', label: _t('자동', 'Auto'), sub: _t('화면이 넓으면 좌우, 좁으면 하나만', 'side by side when wide') }, { id: 'h', label: _t('좌우', 'Side by side') }, { id: 'v', label: _t('위아래', 'Stacked') }, { id: 'one', label: _t('하나만 크게', 'One at a time'), sub: _t('부품 옆 칩으로 오가기', 'switch with the chip') }], NG.lay, function (x) {
            NG.lay = x; try { localStorage.setItem('gantt_bomplace_nglay', x); } catch (e) { /* 이번 화면만 */ }
            NG.side = 'ng'; renderRight();
        });
    };
    // 경계선 끌기
    var ngBarDown = function (ev) {
        var sp = document.getElementById('bp-split'), ng = document.getElementById('bp-ng'); if (!sp || !ng) return;
        ev.preventDefault(); ev.stopPropagation(); sp.classList.add('drag');
        var lay = sp.getAttribute('data-lay'), r = sp.getBoundingClientRect(), mv = function (e) {
            var v = lay === 'h' ? (r.right - e.clientX) / r.width : (r.bottom - e.clientY) / r.height;
            NG.ratio[lay] = Math.round(Math.max(20, Math.min(80, v * 100)) * 10) / 10; ng.style.flexBasis = NG.ratio[lay] + '%';
        }, up = function () {
            document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); sp.classList.remove('drag'); ngRatioSave();
        };
        document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    };
    var ngRatioSave = function () { applyFit(); try { localStorage.setItem('gantt_bomplace_ngratio', JSON.stringify(NG.ratio)); } catch (e) { /* 이번 화면만 */ } };
    var ngPaint = function (sh) {
        var hd = document.getElementById('bp-ng-hd'), bd = document.getElementById('bp-ng-body'); if (!hd || !bd || !ngOk(sh)) return;
        var info = _pcbInfo[fkey(sh.file)], byRef = {}, nRef = 0, mt = refMatch(sh), c = NG.cur;
        level1(bomStore()).forEach(function (it) { it.rows.forEach(function (r) { String(r.EBORT || '').split(/[,;\s]+/).forEach(function (x) { x = x.trim(); if (x && !byRef[x]) { byRef[x] = it; nRef++; } }); }); });
        var o = { all: NG.all, depth: NG.depth, exp: NG.exp, bomKnown: nRef > 0 && !(mt && mt.low), bomOf: function (r) { var it = byRef[r]; return it ? { code: it.code, desc: it.desc || '' } : null; } };
        if (bd.clientWidth) o.aspect = bd.clientWidth / Math.max(120, bd.clientHeight);
        var sc = NG.view === 'sch' ? _sch[schKey(sh)] : null;
        if (NG.view === 'sch' && !sc) { schLoad(sh).then(function () { if (NG.view === 'sch' && activeSheet() === sh) { ngPaint(sh); if (NG.pick) ngMark({ blink: true, reveal: true }); } }); sc = { busy: 1 }; }
        var v = NG.view === 'whole' ? window._pcbNetWhole(info, o) : NG.view === 'sch' ? sc.v : c ? window._pcbNetView(info, c, o) : null, g = v && v.g;
        var h = '<button data-bp-act="ng-back" title="' + _esc(_t('앞에 보던 부품·넷으로', 'Back')) + '"' + (NG.hist.length ? '' : ' disabled') + ' style="' + BTN() + '">◀</button>';
        if (NG.view === 'whole') h += '<b>' + _esc(_t('전체 연결도', 'Whole board')) + '</b><span style="color:#888; white-space:nowrap;">' + _esc(_t('부품 ' + v.nParts + ' · 넷 ' + v.nNets, v.nParts + ' parts · ' + v.nNets + ' nets')) + '</span>';
        else if (NG.view === 'sch') h += '<b>' + _esc(_t('회로도', 'Schematic')) + '</b>' + (v ? '<span style="color:#888; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + _esc(sc.name) + '">' + _esc(_t('보드 부품 ' + v.nBoard + '개 중 ' + v.nRef + '개 찾음', v.nRef + ' of ' + v.nBoard + ' parts found') + ' · ' + sc.name) + '</span>' : '');
        else if (g && g.kind === 'part') {
            h += '<b>' + _esc(g.ref) + '</b><span style="color:#555; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + _esc(g.me.val) + (g.me.code ? ' · BOM <span class="bp-code" data-bp-code="' + _esc(g.me.code) + '">' + _esc(g.me.code) + '</span> ' + _esc(g.me.desc) : g.me.noBom ? ' · <span style="color:#b26a00;">' + _esc(_t('BOM 설치지점에 없음', 'not in BOM')) + '</span>' : '') + '</span>'
                + '<span style="color:#888; white-space:nowrap;" title="' + _esc(g.nc.length ? _t('넷이 없는 핀: ', 'Unconnected pins: ') + g.nc.join(', ') : '') + '">' + _esc(_t('신호 ' + g.nSignal + ' · 전원·큰 넷 ' + g.nRail, g.nSignal + ' signals · ' + g.nRail + ' rails') + (g.nc.length ? _t(' · 빈 핀 ' + g.nc.length, ' · ' + g.nc.length + ' NC') : '')) + '</span>';
        } else if (g) h += '<span style="color:#555;">' + _esc(_t('넷', 'Net')) + '</span><b>' + _esc(g.net) + '</b><span style="color:#888;">' + _esc(_t('핀 ' + g.nPins + ' · 부품 ' + g.nParts, g.nPins + ' pins · ' + g.nParts + ' parts')) + '</span>';
        else h += '<b>' + _esc(_t('연결도', 'Connections')) + '</b>';
        if (!NG.view && g && g.hidden) h += '<a href="javascript:void(0)" data-bp-act="ng-all">' + _esc(_t('외 ' + g.hidden + '개 더 보기', 'Show ' + g.hidden + ' more')) + '</a>';
        var tb = function (act, txt, tip, on) { return '<button data-bp-act="' + act + '" title="' + _esc(tip) + '" style="flex:none; white-space:nowrap; ' + (on == null ? BTN() : PILL(on)) + '">' + _esc(txt) + '</button>'; };
        h += '<span id="bp-ng-pick" style="white-space:nowrap;"></span><span style="flex:1;"></span>'
            + (NG.view ? '' : tb('ng-depth', _t('앞뒤 ' + NG.depth + '단계', NG.depth + (NG.depth > 1 ? ' steps' : ' step')), _t('저항·콘덴서 건너편을 몇 단계까지 이어 그릴지 (1 → 2 → 3)', 'How many steps to follow through 2-pin parts')))
            + tb('ng-whole', _t('전체', 'Whole'), _t('보드의 모든 부품·넷을 한 장으로 (다시 누르면 고른 부품으로)', 'Every part and net on one sheet'), NG.view === 'whole')
            + tb('ng-sch', _t('회로도', 'Schematic'), _t('이 보드 자료에 올린 회로도 PDF 에서 부품·넷을 서로 찾아 봅니다 (다시 누르면 고른 부품으로)', 'Cross-probe the schematic PDF'), NG.view === 'sch')
            + (v ? tb('ng-fit', _t('맞춤', 'Fit'), _t('칸에 맞추기 · 끌기 = 이동, 휠 = 확대·축소, 누르기 = 강조, 두 번 누르기 = 가운데로', 'Fit · drag = pan, wheel = zoom, click = highlight, double-click = centre')) : '')
            + tb('ng-lay', _t({ auto: '배치 자동', h: '좌우', v: '위아래', one: '하나만' }[NG.lay] || '배치', { auto: 'Layout', h: 'Side', v: 'Stacked', one: 'Single' }[NG.lay] || 'Layout') + ' ▾', _t('도면과 연결도를 어떻게 놓을지', 'Board / connections layout'))
            + (NG._lay === 'one' ? tb('ng-swap', _t('도면으로', 'To board'), _t('도면 화면으로', 'Show the board')) : '')
            + '<button data-bp-act="netgraph" title="' + _esc(_t('연결도 닫기', 'Close')) + '" style="' + BTN() + '">✕</button>';
        hd.innerHTML = h;
        if (v) {
            // 같은 것을 다시 그릴 땐(창 다시 그리기·＋ 펼치기) 사람이 옮겨 둔 자리를 지킨다 — 가운데 상자를 기준으로
            var sig = sh.id + '|' + NG.view + '|' + (NG.view ? '' : (c.ref || '') + '/' + (c.net || '')), old = NG.m, keep = old && NG.sig === sig && !old.st.auto ? { k: old.st.k, x: old.st.x + (NG.view ? 0 : (old.view.cx - v.cx) * old.st.k), y: old.st.y } : null, paint = null;
            NG.sig = sig;
            NG.m = window._pcbNetMount(bd, v, {
                pick: function (r, n) { NG._from = true; try { pcbShow(activeSheet(), r, n); } finally { NG._from = false; } ngMark({ blink: true }); },
                center: ngCenter,
                expand: function (p) { if (NG.exp[p]) delete NG.exp[p]; else NG.exp[p] = true; ngPaint(activeSheet()); },
                moved: function () { if (paint) paint(); ngChipMove(); }
            }, keep);
            if (NG.view === 'sch') { paint = window._pcbSchPaint(NG.m, sc.pages); paint(); }
        } else {
            NG.m = null; bd.onwheel = bd.onmousedown = bd.onclick = bd.ondblclick = null;
            bd.innerHTML = '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(sc ? sc.err || _t('회로도 PDF 를 읽는 중…', 'Reading the schematic…') : c ? _t('이 부품에는 넷 정보가 없습니다.', 'No net data for this part.') : _t('도면에서 부품이나 패드를 누르거나 부품 번호를 찾으면, 직접 이어진 부품·핀·넷을 그립니다.', 'Click a part or pad on the board to draw what it connects to.')) + '</div>';
        }
        ngMark({});
    };
    // 🔦 지금 고른 부품·넷을 연결도에서 밝게 · 머리 줄에 '가운데로' 단추
    var ngMark = function (o) {
        var p = NG.pick, sp = document.getElementById('bp-ng-pick'), c = NG.cur, n = NG.m ? NG.m.mark(p ? p.ref || '' : '', p ? p.net || '' : '', o || {}) : 0;
        ngChips(); if (!sp) return;
        var nm = p && (p.ref || p.net), same = !NG.view && c && p && (p.ref ? c.ref === p.ref : c.net === p.net);
        sp.innerHTML = nm && !same ? (NG.m && NG.view === 'sch' && !n ? '<span style="color:#b26a00;">' + _esc(_t(nm + ' — 회로도에서 못 찾음', nm + ' — not on schematic')) + '</span> ' : '')
            + '<button data-bp-act="ng-center" title="' + _esc(_t('고른 것을 가운데에 놓고 연결도를 그립니다 (두 번 누르기와 같음)', 'Draw with the selection in the centre')) + '" style="' + BTN() + '">' + _esc(NG.view === 'sch' ? _t(nm + ' 연결도', nm + ' connections') : _t(nm + ' 가운데로', 'Centre ' + nm)) + '</button>' : '';
    };
    var ngPush = function () { NG.hist.push({ t: NG.cur, view: NG.view }); if (NG.hist.length > 50) NG.hist.shift(); };
    var ngCenter = function (t) {   // t = { ref } | { net }
        if (!t) return;
        if (NG.view || NG.cur) ngPush();
        NG.view = ''; NG.cur = t; NG.all = false; NG.exp = {};
        ngPaint(activeSheet());
        NG._from = true; try { pcbShow(activeSheet(), t.ref || '', t.ref ? '' : t.net); } finally { NG._from = false; }
    };
    // 칸 크기가 바뀌면(끌기·⛶·목록 접기) 다시 맞춘다 — 사람이 옮기거나 확대한 뒤에는 그대로 둔다
    var _ngRO = null, _ngW = 0;
    var ngWatch = function () {
        if (_ngRO) { _ngRO.disconnect(); _ngRO = null; }
        var bd = document.getElementById('bp-ng-body'); if (!bd || !window.ResizeObserver) return;
        _ngW = bd.clientWidth + bd.clientHeight;
        _ngRO = new ResizeObserver(function () { var w = bd.clientWidth + bd.clientHeight; if (!bd.clientWidth || Math.abs(w - _ngW) < 4) return; _ngW = w; if (NG.m && NG.m.st.auto) NG.m.fit(); else ngChipMove(); if (NG.lay === 'auto' && ngLay() !== NG._lay) setTimeout(function () { if (ST.ngOpen && NG.lay === 'auto' && ngLay() !== NG._lay) renderRight(); }, 60); });
        _ngRO.observe(bd);
    };
    // 고른 것이 바뀌면 따라간다 — 선택을 풀어도 보던 연결도는 남긴다
    var ngFollow = function (sh) {
        if (!ngOk(sh) || !ST.ngOpen) return;
        if (NG.sid !== sh.id) { NG.sid = sh.id; NG.cur = null; NG.hist = []; NG.all = false; NG.view = ''; NG.exp = {}; NG.pick = null; NG.m = null; }
        var s = pcbSel && pcbSel.sid === sh.id ? pcbSel : null, nx = null;
        if (s && s.ref) nx = { ref: s.ref };
        else if (s && s.net) nx = { net: s.net };
        else if (!s && (ST.hlCode || ST.armed)) { var pt = _pcbInfo[fkey(sh.file)].parts || {}, on = pcbRefsOfCode(ST.hlCode || ST.armed).filter(function (r) { return pt[r]; }); if (on.length === 1) nx = { ref: on[0] }; }
        // 이미 그려진 것이면 그림은 그대로 두고 그 자리만 밝게(깜박임), 없는 것이면 그것을 가운데로 다시 그린다
        var bd = document.getElementById('bp-ng-body'), live = !!(NG.m && bd && bd.contains(NG.m.under)), key = function (p) { return p ? (p.ref || '') + '|' + (p.net || '') : ''; };
        var pk = nx ? { ref: nx.ref || '', net: s ? s.net || '' : '' } : null, fresh = NG._again || key(pk) !== key(NG.pick); NG._again = false;
        NG.pick = pk;
        if (nx && !NG.view && (fresh || !NG.cur) && !(NG.cur && key(NG.cur) === key(nx)) && !(live && NG.m.has(nx))) { if (NG.cur) ngPush(); NG.cur = nx; NG.all = false; NG.exp = {}; live = false; }
        if (!live) ngPaint(sh);
        if (!live || fresh) ngMark(fresh && pk && !NG._from ? { blink: true, reveal: true } : {});
    };
    var pcbSelect = function (sh, hit) {
        if (!hit) pcbSel = null;
        else if (pcbSel && pcbSel.sid === sh.id && hit.net && pcbSel.net === hit.net && hit.ref) pcbSel = { sid: sh.id, net: '', ref: hit.ref, pin: '', refs: [hit.ref] };   // 같은 패드 또 누르기 = 부품
        else pcbSel = { sid: sh.id, net: hit.net || '', ref: hit.ref || '', pin: hit.pin || '', refs: hit.net ? [] : (hit.ref ? [hit.ref] : []) };
        if (pcbSel && pcbSel.ref) { var it = pcbCodeOfRef(pcbSel.ref); if (it) flashListItem(it.code); }
        pcbRefresh(sh);
    };
    var pcbClick = function (ev) {
        var sh = activeSheet(); if (!hasParts(sh) || (sh.kind === 'pcb' && !window._pcbPick)) return false;
        var k = fkey(sh.file), G = _geo[k], info = _pcbInfo[k]; if (!G || !G.g || !info) return false;
        var img = ev.target, fq = imgFrac(img, ev.clientX, ev.clientY), g = G.g;
        var x = g.minX + fq.x * g.w, y = g.minY + (1 - fq.y) * g.h, rc = img.getBoundingClientRect();
        var tol = 8 / Math.max(1, Math.max(rc.width, rc.height)) * Math.max(g.w, g.h);
        var offN = layersOffOf(sh, G), off = {}; G.layers.forEach(function (L, i) { if (offN[L.name]) off[i] = 1; });
        pcbSelect(sh, info.pick ? info.pick(x, y, tol / 2) : window._pcbPick(info, x, y, tol, off));
        return true;
    };
    // 이름으로 고르기(넷·부품 번호) — 찾으면 그 자리로
    var pcbFind = function (q) {
        var sh = activeSheet(); if (!hasParts(sh)) return;
        var info = _pcbInfo[fkey(sh.file)], G = _geo[fkey(sh.file)]; q = String(q || '').trim(); if (!info || !q) return;
        var up = q.toUpperCase(), ref = info.parts && Object.keys(info.parts).filter(function (r) { return r.toUpperCase() === up; })[0];
        var net = !ref && info.nets && Object.keys(info.nets).filter(function (n) { return n.toUpperCase() === up; })[0];
        if (!ref && !net) { _toast(_t('넷·부품 번호를 찾지 못했습니다: ', 'Not found: ') + q, 'warning', 2500); return; }
        NG._again = true;   // 같은 것을 또 찾아도 연결도가 그 자리로 간다
        pcbShow(sh, ref, net);
    };
    var pcbShow = function (sh, ref, net) {   // 부품 또는 넷을 고르고 그 자리로
        var info = _pcbInfo[fkey(sh.file)], G = _geo[fkey(sh.file)]; if (!info) return;
        pcbSel = { sid: sh.id, net: net || '', ref: ref || '', pin: '', refs: ref ? [ref] : [] };
        if (ref) { var it = pcbCodeOfRef(ref); if (it) flashListItem(it.code); }
        pcbRefresh(sh);
        if (_p3d && _p3d.mount && is3dOn(sh)) { if (ref) p3dBlink(ref); else if (net) p3dBlinkNet(net); }
        var pt = ref && info.parts ? info.parts[ref] : null;
        if (!pt && net) { var hh = (info.hits || []).filter(function (h2) { return h2.p.net === net && (h2.p.x != null || h2.p.pts); })[0]; if (hh) pt = hh.p.x != null ? hh.p : { x: hh.p.pts[0][0], y: hh.p.pts[0][1] }; }
        var img = document.querySelector('#bp-canvas img.bp-img'), st = document.getElementById('bp-stage');
        if (pt && img && st && G && G.g) {
            var g = G.g, cc = imgClient(img, (pt.x - g.minX) / g.w, (g.minY + g.h - pt.y) / g.h), sr = st.getBoundingClientRect();
            st.scrollLeft += cc.x - (sr.left + st.clientWidth / 2); st.scrollTop += cc.y - (sr.top + st.clientHeight / 2);
            pcbBlink(sh, ref, net);
        }
    };
    // 🔦 도면에서 고른 부품(테두리)·넷(핀마다 동그라미)을 잠깐 깜박인다 — 연결도·회로도·찾기에서 고르면 도면 어디인지 바로 보이게
    var pcbPins = function (sh, ref, net) {   // 화면 px(그림 상자 기준) 핀 자리들 — 핀 좌표가 없으면 부품 가운데 하나
        var cv = document.getElementById('bp-canvas'), img = cv && cv.querySelector('img.bp-img'), info = sh && sh.file && _pcbInfo[fkey(sh.file)], G = sh && sh.file && _geo[fkey(sh.file)]; if (!img || !info || !G || !G.g) return null;
        var g = G.g, cr = cv.getBoundingClientRect(), at = function (p) { var c = imgClient(img, (p.x - g.minX) / g.w, (g.minY + g.h - p.y) / g.h); return [c.x - cr.left, c.y - cr.top]; }, pt = ref && info.parts ? info.parts[ref] : null, pins = [];
        if (ref) { var pp = pt && pt.pins || {}; Object.keys(pp).forEach(function (k) { if (pp[k] && pp[k].x != null) pins.push(at(pp[k])); }); if (!pins.length && pt && pt.x != null) pins = [at(pt)]; }
        else {
            ((info.nets && info.nets[net] || {}).pins || []).slice(0, 80).forEach(function (q) { var i = q.indexOf('.'), p = ((info.parts || {})[q.slice(0, i)] || {}).pins, z = p && p[q.slice(i + 1)]; if (z && z.x != null) pins.push(at(z)); });
            if (!pins.length) { var hh = (info.hits || []).filter(function (h2) { return h2.p.net === net && (h2.p.x != null || h2.p.pts); })[0]; if (hh) pins = [at(hh.p.x != null ? hh.p : { x: hh.p.pts[0][0], y: hh.p.pts[0][1] })]; }
        }
        return cr.width && cr.height ? { pins: pins, w: cr.width, h: cr.height, cv: cv } : null;
    };
    var pcbBoxOf = function (sh, ref, net) {   // 칩을 놓을 테두리 — 넷이면 지금 화면에 보이는 핀 하나
        var q = pcbPins(sh, ref, net); if (!q || !q.pins.length) return null;
        var ps = q.pins; if (!ref) { var sr = document.getElementById('bp-stage').getBoundingClientRect(), cr = q.cv.getBoundingClientRect(); ps = [ps.filter(function (p) { var x = p[0] + cr.left, y = p[1] + cr.top; return x > sr.left + 10 && x < sr.right - 110 && y > sr.top + 10 && y < sr.bottom - 30; })[0] || ps[0]]; }
        var xs = ps.map(function (p) { return p[0]; }), ys = ps.map(function (p) { return p[1]; });
        return { x0: Math.min.apply(null, xs) - 9, x1: Math.max.apply(null, xs) + 9, y0: Math.min.apply(null, ys) - 9, y1: Math.max.apply(null, ys) + 9, w: q.w, h: q.h };
    };
    var pcbBlink = function (sh, ref, net) {
        var q0 = pcbPins(sh, ref, net); if (!q0 || !q0.pins.length) return;
        var cv = q0.cv, pins = q0.pins, clear = function () { [].forEach.call(document.querySelectorAll('.bp-pcbbk'), function (e) { e.remove(); }); }; clear(); clearTimeout(NG._bk);
        var ring = function (x0, y0, x1, y1, rd) { var e = document.createElement('div'); e.className = 'bp-pcbbk'; e.style.cssText = 'left:' + (x0 / q0.w * 100) + '%;top:' + (y0 / q0.h * 100) + '%;width:' + ((x1 - x0) / q0.w * 100) + '%;height:' + ((y1 - y0) / q0.h * 100) + '%;border-radius:' + rd; cv.appendChild(e); };
        if (ref) {
            var xs = pins.map(function (p) { return p[0]; }), ys = pins.map(function (p) { return p[1]; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys), px = Math.max(9, (26 - (x1 - x0)) / 2), py = Math.max(9, (26 - (y1 - y0)) / 2);
            ring(x0 - px, y0 - py, x1 + px, y1 + py, '6px');
        } else {
            pins.forEach(function (p) { ring(p[0] - 10, p[1] - 10, p[0] + 10, p[1] + 10, '50%'); });
        }
        NG._bk = setTimeout(clear, 2400);
    };
    // 🎯 BOM 설치지점 → 부품 위치에 핀 자동(부품 정보가 있는 PCB 자료) — 이미 찍은 같은 코드 수량을 넘지 않는다
    var pcbAutoPin = function () {
        var d = dataW(), sh = activeSheet(d); if (!hasParts(sh)) return;
        var info = _pcbInfo[fkey(sh.file)], G = _geo[fkey(sh.file)];
        if (!info || !info.parts || !G || !G.g) { _toast(_t('이 자료엔 부품 위치가 없습니다 — PADS ASCII 이거나 거버에 좌표 파일(Pick Place)을 같이 올리세요', 'No part positions — use PADS ASCII or add a Pick&Place file'), 'warning', 6000); return; }
        var mt = refMatch(sh);
        if (mt && mt.low && !confirm(_t('BOM 설치지점 ' + mt.n + '개 중 이 도면에 있는 번호는 ' + mt.hit + '개뿐입니다.\n다른 보드나 다른 리비전의 도면이면 핀이 엉뚱한 부품에 찍힙니다.\n\n그래도 맞는 번호에 핀을 찍을까요?', 'Only ' + mt.hit + ' of ' + mt.n + ' BOM refs are on this drawing (another board/revision?).\nPlace pins anyway?'))) return;
        var g = G.g, items = level1(bomStore()), add = 0, miss = 0, done = {};
        sh.marks = sh.marks || [];
        sh.marks.forEach(function (m) { if (m.ref) done[m.ref] = 1; });
        items.forEach(function (it) {
            var refs = []; it.rows.forEach(function (r) { String(r.EBORT || '').split(/[,;\s]+/).forEach(function (x) { x = x.trim(); if (x) refs.push(x); }); });
            refs.forEach(function (rf) {
                if (done[rf]) return;
                var pt = info.parts[rf]; if (!pt) { miss++; return; }
                var L = leftOf(it.code, d, true); if (L.it && !L.left) return;
                sh.marks.push({ code: it.code, qty: 1, x: (pt.x - g.minX) / g.w, y: (g.minY + g.h - pt.y) / g.h, ref: rf }); done[rf] = 1; add++;
            });
        });
        if (add) _dirty();
        renderAll();
        _toast(add ? '🎯 ' + _t('설치지점으로 핀 ' + add + '개를 찍었습니다', add + ' pins placed from install points') + (miss ? _t(' · 도면에 없는 번호 ' + miss, ' · ' + miss + ' refs not on board') : '')
            : _t('새로 찍을 설치지점이 없습니다', 'Nothing new to place') + (miss ? _t(' (도면에 없는 번호 ' + miss + ')', ' (' + miss + ' not on board)') : ''), add ? 'success' : 'info', 5000);
    };
    var soloGo = function (d, name) {   // d: 0 켜기/끄기 · ±1 앞뒤 레이어 · name 이면 그 레이어
        var sh = activeSheet(), G = sh && sh.file && _geo[fkey(sh.file)]; if (!G || !G.layers || !G.layers.length) return;
        var cur = soloOf(sh, G), L = G.layers;
        if (!name && !d && cur) ST.solo = null;
        else {
            var i = L.findIndex(function (x) { return x.name === (name || cur); });
            if (i < 0) { var off = layersOffOf(sh, G); i = Math.max(0, L.findIndex(function (x) { return !off[x.name] && x.role !== 'outline'; })); }
            else if (d) i = (i + d + L.length) % L.length;
            ST.solo = { sid: sh.id, name: L[i].name };
        }
        if (!cur) { pcbSel = null; ST.hlCode = ''; }   // 고른 부품·넷이 있으면 나머지가 흐려져 그 레이어가 안 보인다
        cadBlobApply(sh); renderRight();
    };
    var layerToggle = function (name, on) {   // on: true 켜기 / false 끄기 / undefined 뒤집기 · name '*' = 전부
        var shw = activeSheet(dataW()); if (!shw || !shw.file) return;
        var G = _geo[fkey(shw.file)]; if (!G) return;
        if (soloOf(shw, G)) { if (name !== '*') { soloGo(0, name); return; } ST.solo = null; }
        var off = Object.assign({}, layersOffOf(shw, G));
        (name === '*' ? G.layers.map(function (L) { return L.name; }) : [name]).forEach(function (nm) {
            var turnOn = on === undefined ? !!off[nm] : on;
            if (turnOn) delete off[nm]; else off[nm] = 1;
        });
        shw.layersOff = off; _dirty();
        cadBlobApply(shw); renderRight();
    };
    // 🔌 윗면만 / 아랫면만 / 양면 (InteractiveHtmlBom 의 앞·뒤 보기를 본뜸) — 면이 있는 레이어만 바꾸고, 페이스트·패드마스터·조립도는 처음 상태 그대로
    var layerSide = function (s) {
        var shw = activeSheet(dataW()); if (!shw || !shw.file) return;
        var G = _geo[fkey(shw.file)]; if (!G) return;
        ST.solo = null;
        var off = {};
        G.layers.forEach(function (L) {
            if (L.side && L.side !== s && s !== 'all') off[L.name] = 1;
            else if (L.side && !L.minor) { /* 켬 */ }
            else if (L.off) off[L.name] = 1;
        });
        shw.layersOff = off; shw.pcbSide = s; _dirty();
        cadBlobApply(shw); renderRight();
    };
    // ── 🔍 문자 찾기 · ⌖ 커서 좌표 · ◐ 검은 배경 · 🖼 그림 저장 (2026-12-07 사용자 요청 "DWG 문자 검색 — 한번에 모두") ──
    var cadExtraHtml = function (sh, k) {
        var F = ST.find || {};
        return '<span style="display:inline-block; width:1px; height:14px; background:#ddd; margin:0 4px;"></span>'
            + '<input id="bp-find-in" type="text" value="' + _esc(F.sid === sh.id ? F.q || '' : '') + '" placeholder="' + _esc(_t('문자 찾기', 'Find text')) + '" title="' + _esc(_t('도면 글자 찾기 — Enter = 다음 · Shift+Enter = 앞 · Esc = 지우기 (꺼진 레이어 글자는 안 찾음)', 'Find text in the drawing — Enter next · Shift+Enter previous · Esc clear')) + '" style="' + (window._uiInputStyle ? window._uiInputStyle() : '') + ' width:130px;">'
            + '<span id="bp-find-cnt" style="color:#888; min-width:34px; font-size:11.5px;"></span>'
            + '<button data-bp-act="find-prev" title="' + _esc(_t('앞', 'Previous')) + '" style="' + BTN() + '">▲</button>'
            + '<button data-bp-act="find-next" title="' + _esc(_t('다음', 'Next')) + '" style="' + BTN() + '">▼</button>'
            + '<span style="display:inline-block; width:1px; height:14px; background:#ddd; margin:0 4px;"></span>'
 + '<button data-bp-act="rot-l" title="' + _esc(_t('왼쪽으로 90° 돌려 보기 (도면·핀·치수 좌표는 그대로)', 'Rotate view 90° left')) + '" style="' + BTN() + '">⟲</button>'
            + '<span style="color:#555; min-width:26px; text-align:center; font-size:11.5px;" title="' + _esc(_t('보기 회전 각도', 'View rotation')) + '">' + rotOf(sh) + '°</span>'
            + '<button data-bp-act="rot-r" title="' + _esc(_t('오른쪽으로 90° 돌려 보기', 'Rotate view 90° right')) + '" style="' + BTN() + '">⟳</button>'
            + '<button data-bp-act="cad-dark" title="' + _esc(_t('검은 배경(CAD 화면처럼) ↔ 흰 배경 — 이 PC 에 기억', 'Dark background ↔ white')) + '" style="' + PILL(cadDark()) + '">◐ ' + _esc(_t('검은 배경', 'Dark')) + '</button>'
            + '<button data-bp-act="cad-sbar" title="' + _esc(_t('축척 막대 보이기/숨기기 — 화면 왼쪽 아래(확대를 따라감)와 인쇄 종이에 · 이 PC 에 기억', 'Show/hide scale bar (screen and print)')) + '" style="' + PILL(sbarOn()) + '">⊢ ' + _esc(_t('축척 막대', 'Scale bar')) + '</button>'
            + '<button data-bp-act="cad-png" title="' + _esc(_t('지금 보이는 레이어·배경 그대로 도면 전체를 PNG 그림으로 저장', 'Save the whole drawing as PNG (current layers/background)')) + '" style="' + BTN() + '">🖼 ' + _esc(_t('그림 저장', 'Save PNG')) + '</button>'
            + '<button data-bp-act="cad-print" title="' + _esc(_t('인쇄 — 용지·방향·축척(1:N)을 고르고 인쇄. 보이는 그대로(레이어·회전·핀·치수) 흰 바탕, PDF 로 저장도 인쇄 창에서', 'Print — choose paper/orientation/scale (1:N)')) + '" style="' + PILL(!!ST.printOpen) + '">🖨 ' + _esc(_t('인쇄', 'Print')) + '</button>'
            + (CIR() && hasParts(sh) ? '' : xyHtml())
            + (!CIR() && hasParts(sh) ? pcbBarHtml(sh, k) : '');
    };
    var xyHtml = function () {
        return '<span id="bp-xy" title="' + _esc(_t('커서 자리 도면 좌표 (Shift+끌기 = 그 영역 확대)', 'Cursor coordinates (Shift+drag = zoom to area)')) + '" style="margin-left:auto; color:#888; font:11px/1 monospace; white-space:nowrap;"></span>';
    };
    var soloBtnHtml = function (sh, G) {
        var one = soloOf(sh, G), i = G.layers.findIndex(function (L) { return L.name === one; });
        return '<button data-bp-act="layer-solo" title="' + _esc(one ? _t('하나씩 보기 끄기 — 원래 켜 둔 레이어로', 'Back to the layers that were on') : _t('레이어를 하나씩 따로 봅니다(판 외곽은 같이) — ◀ ▶ 로 넘기기', 'View one layer at a time')) + '" style="' + PILL(!!one) + '">' + _esc(_t('하나씩', 'One by one')) + '</button>'
            + (one ? '<button data-bp-act="layer-prev" title="' + _esc(_t('앞 레이어', 'Previous layer')) + '" style="' + BTN() + '">◀</button><span id="bp-solo-name" title="' + _esc(one) + '" style="display:inline-block; width:150px; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#333;">'
                + '<span style="display:inline-block; width:8px; height:8px; border-radius:2px; margin-right:4px; background:' + G.layers[i].color + ';"></span>' + (i + 1) + '/' + G.layers.length + ' ' + _esc(one) + '</span><button data-bp-act="layer-next" title="' + _esc(_t('다음 레이어', 'Next layer')) + '" style="' + BTN() + '">▶</button>' : '');
    };
    var layersBtnHtml = function (sh, k) {
        var G = _geo[k]; if (!G || !G.layers || !G.layers.length) return '';
        var off0 = layersOffOf(sh, G), nOff = G.layers.filter(function (L) { return off0[L.name]; }).length;
        return '<button data-bp-act="layers" title="' + _esc(_t('레이어 켜고 끄기', 'Layers on/off')) + '" style="' + PILL(!!ST.layerOpen) + '">🗂 ' + _esc(_t('레이어', 'Layers')) + ' ' + (G.layers.length - nOff) + '/' + G.layers.length + '</button>' + soloBtnHtml(sh, G);
    };
    // 보드 보기 단추 — 윗면/아랫면/양면 · 실물 · 3D (기구 창에선 아래 회로 줄에, 회로 창에선 위 도구 줄에)
    var pcbViewBtnsHtml = function (sh, k) {
        var info = _pcbInfo[k] || {};
        return ''
            + ((_geo[k] && _geo[k].layers || []).some(function (L) { return L.side; }) ? ['t', 'b', 'all'].map(function (s) {
                return '<button data-bp-act="pcb-side" data-side="' + s + '" title="' + _esc(_t('면이 있는 레이어(동박·실크·마스크·부품)를 이 면만 켭니다', 'Show this side\'s layers only')) + '" style="' + PILL(sh.pcbSide === s) + '">' + _esc(s === 't' ? _t('윗면', 'Top') : s === 'b' ? _t('아랫면', 'Bottom') : _t('양면', 'Both')) + '</button>';
            }).join('') : '')
            + (info.stack ? '<button data-bp-act="pcb-real" title="' + _esc(_t('실제 보드처럼 보기(녹색 마스크·실크·패드) — tracespace(MIT) 를 처음 누를 때 불러옵니다', 'Realistic board render (tracespace)')) + '" style="' + PILL(!!(ST.real && ST.real.sid === sh.id)) + '">🟩 ' + _esc(_t('실물 보기', 'Realistic')) + '</button>' : '')
            + (info.model3d ? '<button data-bp-act="pcb-3d" title="' + _esc(_t('판을 입체로 — 부품은 BOM 설치지점·부품 번호·풋프린트로 높이를 어림한 상자입니다(진짜 부품 모양 아님). 부품을 누르면 BOM 코드를 깜박입니다', '3D board — parts are boxes with estimated heights')) + '" style="' + PILL(!!(ST.p3d && ST.p3d.sid === sh.id)) + '">🧊 3D</button>' : '');
    };
    var pcbBarHtml = function (sh, k) {
        var info = _pcbInfo[k] || {}, names = [];
        setTimeout(function () { pcbInfoBar(sh); }, 0);
        if (info.parts) names = names.concat(Object.keys(info.parts));
        if (info.nets) names = names.concat(Object.keys(info.nets));
        return '<div style="flex-basis:100%; display:flex; flex-wrap:nowrap; overflow:hidden; gap:4px; align-items:center; margin-top:4px;">'
            + '<input id="bp-pcb-q" type="text" list="bp-pcb-dl" placeholder="' + _esc(info.fromDxf ? _t('부품 번호', 'Ref') : _t('넷·부품 번호', 'Net / ref')) + '" title="' + _esc(_t('넷 이름이나 부품 번호(R19…)를 넣고 Enter — 밝게 하고 그 자리로', 'Type a net or ref and press Enter')) + '" style="' + (window._uiInputStyle ? window._uiInputStyle() : '') + ' width:140px;">'
            + '<datalist id="bp-pcb-dl">' + names.slice(0, 4000).map(function (n) { return '<option value="' + _esc(n) + '">'; }).join('') + '</datalist>'
            + (CIR() ? '' : pcbViewBtnsHtml(sh, k))
            + (info.parts && !(CIR() && is3dOn(sh)) ? '<button data-bp-act="pcb-autopin" title="' + _esc(_t('BOM 설치지점(R1, C3…)을 도면의 부품 위치에 맞춰 코드 핀을 한 번에 찍습니다', 'Place BOM code pins at the install-point parts')) + '" style="' + BTN() + '">🎯 ' + _esc(_t('설치지점으로 핀', 'Pins from install pts')) + '</button>' : '')
            + (ngOk(sh) ? '<button data-bp-act="netgraph" title="' + _esc(_t('고른 부품과 직접 이어진 부품·핀·넷을 작은 회로도처럼 그립니다 (보드 자료의 넷 정보로 — 원본 회로도 아님)', 'Draw what the selected part connects to (from board net data)')) + '" style="' + PILL(!!ST.ngOpen) + '">🔗 ' + _esc(_t('연결도', 'Connections')) + '</button>' : '')
            + '<span id="bp-pcbsel" style="font-size:12px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;"></span>' + (CIR() ? xyHtml() : '') + '</div>';
    };
    var textWidth = function (t, h) { var n = 0; for (var i = 0; i < t.length; i++) n += t.charCodeAt(i) > 0x2e80 ? 1 : 0.62; return n * h; };
    var findHits = function (sh, G) {
        var F = ST.find || (ST.find = {});
        var q = String(F.q || '').toLowerCase().replace(/\s+/g, '');
        if (!q || !G || !G.texts) return [];
        return G.texts.filter(function (t) { return !(G.hid && G.hid[t.l]) && String(t.t).toLowerCase().replace(/\s+/g, '').indexOf(q) >= 0; });
    };
    var drawFind = function () {
        var cv = document.getElementById('bp-canvas'), old = document.getElementById('bp-findov');
        if (old) old.remove();
        var cnt = document.getElementById('bp-find-cnt');
        var sh = activeSheet(), G = measGeo(sh), F = ST.find || {};
        if (!sh || !G || !G.g || F.sid !== sh.id) { if (cnt) cnt.textContent = ''; return; }
        var hits = F.hits || [];
        if (cnt) cnt.textContent = F.q ? (hits.length ? (F.idx + 1) + ' / ' + hits.length : _t('없음', 'none')) : '';
        if (!cv || !hits.length) return;
        var g = G.g, h = '';
        hits.forEach(function (t, i) {
            var tw = textWidth(t.t, t.h), pad = t.h * 0.25;
            h += '<div class="bp-fhit' + (i === F.idx ? ' cur' : '') + '" style="left:' + ((t.x - pad - g.minX) / g.w * 100) + '%;top:' + ((g.minY + g.h - t.y - t.h - pad) / g.h * 100) + '%;width:' + ((tw + pad * 2) / g.w * 100) + '%;height:' + ((t.h + pad * 2) / g.h * 100) + '%;"></div>';
        });
        var ov = document.createElement('div'); ov.id = 'bp-findov'; ov.innerHTML = h; (document.getElementById('bp-rot') || cv).appendChild(ov);
    };
    var findRun = function (q) {
        var sh = activeSheet(), G = measGeo(sh), F = ST.find || (ST.find = {});
        F.q = q; F.sid = sh && sh.id; F.hits = findHits(sh, G); F.idx = F.hits.length ? 0 : -1;
        drawFind();
    };
    var findGo = function (dir) {
        var F = ST.find || {}, hits = F.hits || [];
        if (!hits.length) return;
        F.idx = ((F.idx + dir) % hits.length + hits.length) % hits.length;
        var t = hits[F.idx], sh = activeSheet(), G = measGeo(sh), g = G.g;
        var img = document.querySelector('#bp-canvas img.bp-img'), st = document.getElementById('bp-stage');
        if (!img || !st) { drawFind(); return; }
        var pxH = t.h / g.h * imgPx(img).h;
        if (pxH < 14) { var sr = st.getBoundingClientRect(); zoomAt(Math.min(30, 18 / Math.max(pxH, 0.05)), sr.left + st.clientWidth / 2, sr.top + st.clientHeight / 2); }
        var cc = imgClient(img, (t.x + textWidth(t.t, t.h) / 2 - g.minX) / g.w, (g.minY + g.h - t.y - t.h / 2) / g.h), cx = cc.x, cy = cc.y;
        var sr2 = st.getBoundingClientRect();
        st.scrollLeft += cx - (sr2.left + st.clientWidth / 2); st.scrollTop += cy - (sr2.top + st.clientHeight / 2);
        drawFind();
    };
    var cadPng = function () {
        var sh = activeSheet(); if (!sh || !sh.file) return;
        var src = _prev[fkey(sh.file) + '#1'], Gp = _geo[fkey(sh.file)]; if (!src) return;
        // 보통 도면은 큰 그림에 맞는 굵은 선으로, 멀리 떨어진 것이 있는 도면은 화면처럼 가는 선으로(굵으면 본 그림이 뭉친다)
        if (sh.kind !== 'pcb' && Gp && Gp.svg && !mainBox(Gp)) src = URL.createObjectURL(new Blob([Gp.svg.replace('/*LAYER-OFF*/', Gp.css || '')], { type: 'image/svg+xml' }));
        var im = new Image();
        im.onload = function () {
            var sc = Math.min(2, 8000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
            var iw = Math.round(im.naturalWidth * sc), ih = Math.round(im.naturalHeight * sc), ro = rotOf(sh);   // ⟳ 돌려 보는 방향 그대로
            c.width = ro % 180 ? ih : iw; c.height = ro % 180 ? iw : ih;
            var x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(ro * Math.PI / 180); x.drawImage(im, -iw / 2, -ih / 2, iw, ih);
            c.toBlob(function (b) {
                if (!b) return;
                var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = String(sh.title || 'drawing').replace(/[\\/:*?"<>|]/g, '_') + '.png';
                document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
                window._bpLastPng = b;   // 하네스가 본다
            }, 'image/png');
        };
        im.src = src;
    };
    // ⊢ 축척 막대 (2026-12-07 사용자 요청 "DWG 축척 막대 표시") — 화면은 왼쪽 아래에 붙어 확대·축소를 따라가고,
    //    인쇄엔 종이 위 진짜 길이로 찍힌다. 단위는 치수와 같은 표시 단위(measConv). 끄기는 이 PC 기억 gantt_bomplace_sbar_off.
    var sbarOn = function () { try { return localStorage.getItem('gantt_bomplace_sbar_off') !== '1'; } catch (e) { return true; } };
    var sbarNice = function (raw) {   // raw 이하에서 가장 큰 1·2·5×10ⁿ
        if (!(raw > 0)) return 0;
        var p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
        return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p;
    };
    var sbarFmt = function (v) { return String(+v.toPrecision(6)); };
    var sbarHtml = function (len, label, extra) {
        return '<span>0</span><b style="width:' + len + ';"></b><span>' + _esc(label) + '</span>' + (extra ? '<small>' + _esc(extra) + '</small>' : '');
    };
    // 화면 막대 — 그림 크기가 바뀔 때마다(ResizeObserver) 다시 잰다
    var drawScaleBar = function () {
        var el = document.getElementById('bp-sbar'); if (!el) return;
        var sh = activeSheet(), G = measGeo(sh), img = document.querySelector('#bp-canvas img.bp-img');
        if (!G || !img || !sbarOn() || (G.flat && !G.cal)) { el.style.display = 'none'; return; }
        var px = imgPx(img).w / G.g.w;   // 화면 px / 도면 단위
        if (!(px > 0)) { el.style.display = 'none'; return; }
        var cv = measConv(G.g), pxD = px / cv.f, v = sbarNice(130 / pxD);
        el.innerHTML = sbarHtml(Math.round(v * pxD) + 'px', sbarFmt(v) + (cv.u ? ' ' + cv.u : ''));
        el.setAttribute('data-len', String(v)); el.style.display = '';
    };
    var _sbarRO = null;
    var sbarWatch = function () {
        if (_sbarRO) { _sbarRO.disconnect(); _sbarRO = null; }
        var img = document.querySelector('#bp-canvas img.bp-img');
        if (!img || !document.getElementById('bp-sbar') || typeof ResizeObserver === 'undefined') return;
        _sbarRO = new ResizeObserver(function () { drawScaleBar(); }); _sbarRO.observe(img);
        drawScaleBar();
    };
    // 🖨 인쇄 (2026-12-07 사용자 요청 "DWG 인쇄 기능" → 같은 날 "축척 맞춰 인쇄") — 지금 보이는 그대로(레이어·회전·핀·치수) 흰 바탕.
    //    그림은 SVG 그대로라 종이에서도 선이 깨지지 않는다. 핀·치수는 화면 DOM 을 복제하고 화면 CSS(#bp-style)를 그대로 쓴다
    //    (그리는 코드를 두 벌로 두지 않으려고). 숨은 iframe 에서 인쇄하므로 앱의 beforeprint(간트 인쇄 준비)는 안 돈다.
    //    축척: 도면 단위($INSUNITS, 없으면 mm)를 mm 로 바꿔 종이 위 mm 크기를 CSS mm 로 준다 — 인쇄 창 배율이 '기본값(100%)'이어야 맞는다.
    //    넘치면 지금 화면 가운데를 중심으로 한 장, 또는 여러 장으로 나눠 찍는다(상한 BOMPLACE_PRINT.maxPages).
    var PRINT = window.BOMPLACE_PRINT = window.BOMPLACE_PRINT || {
        papers: [{ k: 'A4', w: 210, h: 297 }, { k: 'A3', w: 297, h: 420 }, { k: 'A2', w: 420, h: 594 }, { k: 'A1', w: 594, h: 841 }, { k: 'A0', w: 841, h: 1189 }, { k: 'Letter', w: 215.9, h: 279.4 }],
        scales: ['1:1', '1:2', '1:5', '1:10', '1:20', '1:50', '1:100', '1:200', '1:500', '2:1', '5:1', '10:1'],
        margin: 8, cap: 6, maxPages: 60, stroke: 0.8
    };
    var prSet = function () {
        var d = { paper: 'A4', orient: 'auto', scale: 'fit', custom: '', over: 'center' };
        try { var s = JSON.parse(localStorage.getItem('gantt_bomplace_print') || '{}'); Object.keys(d).forEach(function (k0) { if (s[k0] != null) d[k0] = s[k0]; }); } catch (e) { /* 무시 */ }
        return d;
    };
    var prSave = function (s) { try { localStorage.setItem('gantt_bomplace_print', JSON.stringify(s)); } catch (e) { /* 무시 */ } };
    var prRatio = function (t) {   // '1:50' → 0.02 · '75' → 1/75 · '2:1' → 2 · 못 읽으면 0
        var m = String(t || '').replace(/\s/g, '').match(/^(\d+(?:\.\d+)?)(?:[:/](\d+(?:\.\d+)?))?$/);
        if (!m) return 0;
        var a = +m[1], b = m[2] != null ? +m[2] : null;
        if (b == null) { b = a; a = 1; }
        return a > 0 && b > 0 ? a / b : 0;
    };
    var prFmtRatio = function (r) { return r >= 1 ? (+r.toFixed(3)) + ':1' : '1:' + (+(1 / r).toFixed(3)); };
    // 인쇄 계획 — 종이·축척·몇 장. 화면 없이도 계산된다(하네스가 본다)
    var printPlan = function (sh) {
        var G = sh && sh.file && _geo[fkey(sh.file)]; if (!G) return null;
        var s = prSet(), g = G.g, fmm = UNIT_MM[g.units || 'mm'] || 1, a = rotOf(sh), side = a % 180 !== 0;
        var W0 = (side ? g.h : g.w) * fmm, H0 = (side ? g.w : g.h) * fmm;   // 돌린 방향의 도면 실제 크기(mm)
        var P = PRINT.papers.filter(function (x) { return x.k === s.paper; })[0] || PRINT.papers[0];
        var land = s.orient === 'land' || (s.orient === 'auto' && W0 >= H0);
        var pw = land ? P.h : P.w, ph = land ? P.w : P.h, aw = pw - 2 * PRINT.margin, ah = ph - 2 * PRINT.margin - PRINT.cap;
        var r = s.scale === 'fit' ? 0 : prRatio(s.scale === 'custom' ? s.custom : s.scale), fit = !r;
        var k = fit ? Math.min(aw / W0, ah / H0) : r;
        var W = W0 * k, H = H0 * k, over = !fit && (W > aw + 0.5 || H > ah + 0.5);
        var cols = 1, rows = 1;
        if (over && s.over === 'tile') { cols = Math.ceil(W / aw - 1e-6); rows = Math.ceil(H / ah - 1e-6); }
        return { s: s, paper: P.k, land: land, pw: pw, ph: ph, aw: aw, ah: ah, W0: W0, H0: H0, k: k, fit: fit, W: W, H: H, over: over, cols: cols, rows: rows,
            n: cols * rows, tooMany: cols * rows > PRINT.maxPages, unitGuess: !g.units, bad: s.scale === 'custom' && !r };
    };
    var printPanelHtml = function (sh) {
        if (!ST.printOpen) return '';
        var pl = printPlan(sh); if (!pl) return '';
        var s = pl.s, SEL = window._uiSelectStyle ? window._uiSelectStyle(false) : '';
        var opt = function (v, lab, cur) { return '<option value="' + _esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + _esc(lab) + '</option>'; };
        var info = (pl.bad ? '⚠ ' + _t('축척을 읽지 못했습니다 — 예: 1:75', 'Cannot read scale — e.g. 1:75')
            : _t('도면 ', 'Drawing ') + Math.round(pl.W0) + '×' + Math.round(pl.H0) + 'mm' + (pl.unitGuess ? _t('(단위 없음 → mm 로 봄)', ' (no unit → mm)') : '')
              + ' → ' + (pl.fit ? _t('맞춤 ', 'fit ') + prFmtRatio(pl.k) : prFmtRatio(pl.k)) + ' ' + Math.round(pl.W) + '×' + Math.round(pl.H) + 'mm · '
              + pl.paper + ' ' + (pl.land ? _t('가로', 'landscape') : _t('세로', 'portrait'))
              + (pl.over ? (s.over === 'tile' ? ' · ' + pl.cols + '×' + pl.rows + ' = ' + pl.n + _t('장', ' pages') + (pl.tooMany ? ' ⚠ ' + _t('너무 많음(최대 ', 'too many (max ') + PRINT.maxPages + ')' : '')
                                               : ' · ' + _t('종이보다 큼 → 지금 화면 가운데 한 장', 'larger than paper → one page around view center'))
                         : ' · 1' + _t('장', ' page')));
        return '<div id="bp-printbar" style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; padding:6px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); font-size:12px;">'
            + _esc(_t('용지', 'Paper')) + ' <select data-bp-pr="paper" style="' + SEL + '">' + PRINT.papers.map(function (x) { return opt(x.k, x.k, s.paper); }).join('') + '</select>'
            + _esc(_t('방향', 'Orientation')) + ' <select data-bp-pr="orient" style="' + SEL + '">' + opt('auto', _t('자동', 'Auto'), s.orient) + opt('land', _t('가로', 'Landscape'), s.orient) + opt('port', _t('세로', 'Portrait'), s.orient) + '</select>'
            + _esc(_t('축척', 'Scale')) + ' <select data-bp-pr="scale" style="' + SEL + '">' + opt('fit', _t('종이에 맞춤', 'Fit to paper'), s.scale)
            + PRINT.scales.map(function (x) { return opt(x, x, s.scale); }).join('') + opt('custom', _t('직접…', 'Custom…'), s.scale) + '</select>'
            + (s.scale === 'custom' ? '<input data-bp-pr="custom" value="' + _esc(s.custom) + '" placeholder="1:75" style="width:64px; ' + (window._uiInputStyle ? window._uiInputStyle() : '') + '">' : '')
            + (pl.over ? _esc(_t('넘치면', 'If larger')) + ' <select data-bp-pr="over" style="' + SEL + '">' + opt('center', _t('지금 화면 가운데 한 장', 'One page at view center'), s.over) + opt('tile', _t('여러 장 나눠서', 'Split into pages'), s.over) + '</select>' : '')
            + '<span id="bp-print-info" style="color:#555;">' + _esc(info) + '</span>'
            + '<button data-bp-act="cad-print-go" ' + (pl.bad || pl.tooMany ? 'disabled ' : '') + 'title="' + _esc(_t('인쇄 창의 배율은 \'기본값(100%)\' 그대로 두어야 축척이 맞습니다', "Keep the print dialog scale at 100% for the scale to be exact")) + '" style="' + BTN() + ' margin-left:auto;">🖨 ' + _esc(_t('인쇄', 'Print')) + '</button>'
            + '</div>';
    };
    var cadPrint = function () {
        var sh = activeSheet(); if (!sh || !sh.file) return;
        var k = fkey(sh.file), G = _geo[k], rot = document.getElementById('bp-rot'), img = rot && rot.querySelector('img.bp-img');
        var pl = printPlan(sh);
        if (!pl || !G.svg || !img || !img.naturalWidth) { if (window.showToast) window.showToast(_t('도면이 아직 그려지지 않았습니다', 'Drawing not ready'), 'warning'); return; }
        if (pl.bad || pl.tooMany) return;
        var off = layersOffOf(sh, G), css = [];
        G.layers.forEach(function (L, i) { if (off[L.name]) css.push('g[data-l="' + i + '"]'); });
        // ◐ 검은 배경이어도 종이는 흰 바탕 · 선 굵기는 축척과 상관없이 일정(non-scaling)
        var url = URL.createObjectURL(new Blob([G.svg.replace('/*LAYER-OFF*/', (css.length ? css.join(',') + '{display:none}' : '') + 'path{vector-effect:non-scaling-stroke;stroke-width:' + PRINT.stroke + 'px}')], { type: 'image/svg+xml' }));
        var cl = rot.cloneNode(true);
        cl.querySelectorAll('#bp-findov, .bp-pin-tools, [data-bm-del], .live, .bm-pt').forEach(function (e) { e.remove(); });
        var ci = cl.querySelector('img.bp-img'); ci.src = url; ci.removeAttribute('style');
        ci.style.cssText = 'display:block; width:100%; height:auto;';
        var a = curRot(), nw = img.naturalWidth, nh = img.naturalHeight, side = a % 180 !== 0;
        // 넘칠 때 한 장이면 지금 화면 가운데를 중심으로
        var cx = 0.5, cy = 0.5, cvS = document.getElementById('bp-canvas'), stS = document.getElementById('bp-stage');
        if (cvS && stS) {
            var cr = cvS.getBoundingClientRect(), sr = stS.getBoundingClientRect();
            if (cr.width && cr.height) { cx = Math.min(1, Math.max(0, (sr.left + stS.clientWidth / 2 - cr.left) / cr.width)); cy = Math.min(1, Math.max(0, (sr.top + stS.clientHeight / 2 - cr.top) / cr.height)); }
        }
        var st = document.getElementById('bp-style');
        var title = String(sh.title || (sh.file && sh.file.name) || 'drawing');
        var d0 = new Date(), ds = d0.getFullYear() + '-' + ('0' + (d0.getMonth() + 1)).slice(-2) + '-' + ('0' + d0.getDate()).slice(-2);
        var mm = function (v) { return (+v.toFixed(3)) + 'mm'; };
        var sbarP = '';
        if (sbarOn()) {   // ⊢ 종이 위 진짜 길이 — 1 표시 단위 = 종이 k·fmm/f mm
            var cvP = measConv(G.g), fmmP = UNIT_MM[G.g.units || 'mm'] || 1, mmPer = pl.k * fmmP / cvP.f, vP = sbarNice(40 / mmPer);
            if (vP > 0) sbarP = '<div class="bp-sbar bpp-sbar">' + sbarHtml(mm(vP * mmPer), sbarFmt(vP) + ' ' + (cvP.u || 'mm'), prFmtRatio(pl.k)) + '</div>';
        }
        var pages = [];
        for (var j = 0; j < pl.rows; j++) for (var i = 0; i < pl.cols; i++) {
            var L, T;
            if (pl.n > 1) { L = -i * pl.aw + (pl.cols * pl.aw - pl.W) / 2; T = -j * pl.ah + (pl.rows * pl.ah - pl.H) / 2; }
            else {
                L = pl.W <= pl.aw ? (pl.aw - pl.W) / 2 : Math.min(0, Math.max(pl.aw - pl.W, pl.aw / 2 - cx * pl.W));
                T = pl.H <= pl.ah ? (pl.ah - pl.H) / 2 : Math.min(0, Math.max(pl.ah - pl.H, pl.ah / 2 - cy * pl.H));
            }
            var cap = title + ' · ' + ds + ' · ' + (pl.fit ? _t('맞춤', 'fit') + ' ' : '') + prFmtRatio(pl.k) + ' · ' + pl.paper + (a ? ' · ' + a + '°' : '') + (pl.n > 1 ? ' · ' + (j * pl.cols + i + 1) + '/' + pl.n + ' (' + (j + 1) + _t('행 ', 'r ') + (i + 1) + _t('열', 'c') + ')' : '');
            pages.push('<div class="bpp-sheet"><div class="bpp-cap">' + _esc(cap) + '</div><div class="bpp-win"><div id="bp-canvas" class="bpp-cv" data-rot="' + a + '" style="left:' + mm(L) + ';top:' + mm(T) + ';"></div>' + sbarP + '</div></div>');
        }
        var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + _esc(title) + '</title><style>'
            + (st ? st.textContent : '')
            + '@page{size:' + mm(pl.pw) + ' ' + mm(pl.ph) + ';margin:' + PRINT.margin + 'mm;}'
            + 'html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-family:Arial,sans-serif;}'
            + '.bpp-sheet{width:' + mm(pl.aw) + ';height:' + mm(pl.ah + PRINT.cap) + ';overflow:hidden;break-after:page;page-break-after:always;}'
            + '.bpp-sheet:last-child{break-after:auto;page-break-after:auto;}'
            + '.bpp-cap{font-size:9px;color:#555;height:' + PRINT.cap + 'mm;line-height:' + (PRINT.cap - 1) + 'mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
            + '.bpp-win{position:relative;width:' + mm(pl.aw) + ';height:' + mm(pl.ah) + ';overflow:hidden;}'
            + '#bp-canvas.bpp-cv{position:absolute;margin:0;width:' + mm(pl.W) + ';height:' + mm(pl.H) + ';overflow:hidden;}'
            + '#bp-canvas .bp-pin{cursor:default;}'
            + '.bpp-sbar{position:absolute;left:2mm;bottom:2mm;z-index:9;}'
            + '</style></head><body>' + pages.join('') + '</body></html>';
        var old = document.getElementById('bp-print-frame'); if (old) old.remove();
        var fr = document.createElement('iframe'); fr.id = 'bp-print-frame';
        fr.style.cssText = 'position:fixed; right:0; bottom:0; width:0; height:0; border:0; visibility:hidden;';
        document.body.appendChild(fr);
        var dc = fr.contentDocument; dc.open(); dc.write(html); dc.close();
        Array.prototype.forEach.call(dc.querySelectorAll('.bpp-cv'), function (cv) {
            var node = dc.importNode(cl, true);
            node.style.cssText = a ? 'position:absolute; left:50%; top:50%; width:' + (side ? 100 * nw / nh : 100) + '%; transform:translate(-50%,-50%) rotate(' + a + 'deg);' : 'position:relative;';
            cv.appendChild(node);
        });
        var pis = dc.querySelectorAll('img.bp-img'), left = pis.length, done = false;
        var go = function () {
            if (done) return; done = true;
            setTimeout(function () {
                if (typeof window._bpPrintHook === 'function' && window._bpPrintHook(dc, pl) === true) return;   // 하네스가 본다
                try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { if (window.showToast) window.showToast(_t('인쇄 창을 열지 못했습니다: ', 'Print failed: ') + e.message, 'error'); }
                setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* 무시 */ } }, 60000);
            }, 80);
        };
        var one = function () { if (--left <= 0) go(); };
        Array.prototype.forEach.call(pis, function (pi) { if (pi.complete && pi.naturalWidth) one(); else { pi.onload = one; pi.onerror = one; } });
        setTimeout(go, 6000);
    };
    var layerPanelHtml = function (sh, k) {
        var G = _geo[k];
        if (!ST.layerOpen || !G || !G.layers.length) return '';
        var off = layersOffOf(sh, G);
        // ↺ 기본 보기 = 처음 열었을 때(js/97·115 가 준 L.off). 저장된 layersOff 를 지우면 된다 (2026-12-15 사용자 요청)
        var defN = G.layers.filter(function (L) { return !L.off; }).length, isDef = G.layers.every(function (L) { return !!off[L.name] === !!L.off; });
        var defTxt = sh.kind === 'pcb' ? _t('기준: 동박·실크·마스크·외곽·드릴만(드릴 도면·페이스트·조립도·아랫면 부품·윗면 아닌 동박 면은 끔)', 'Basis: copper, silk, mask, outline, drill') : _t('기준: 파일을 저장할 때 CAD 에서 켜져 있던 레이어', 'Basis: layers that were on when saved in CAD');
        var defTip = _t('처음 열었을 때의 레이어 상태로 되돌립니다. ', 'Back to the layers shown when first opened. ') + defTxt;
        var fold = !!ST.layerFold, onN = G.layers.filter(function (L) { return !off[L.name]; }).length;
        return '<div id="bp-layers" style="display:flex; flex-wrap:wrap; gap:4px; align-items:center; padding:6px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); max-height:120px; overflow:auto; font-size:11.5px;">'
            + '<button data-bp-act="layer-fold" title="' + _esc(fold ? _t('레이어 이름을 모두 폅니다', 'Show layer names') : _t('레이어 이름을 접어 한 줄로 둡니다', 'Fold layer names')) + '" style="' + BTN() + '">' + (fold ? '▸ ' + _esc(_t('펴기', 'Expand')) : '▾ ' + _esc(_t('접기', 'Fold'))) + '</button>'
            + '<button data-bp-act="layer-all-on" style="' + BTN() + '">' + _esc(_t('전체 켜기', 'All on')) + '</button>'
            + '<button data-bp-act="layer-all-off" style="' + BTN() + '">' + _esc(_t('전체 끄기', 'All off')) + '</button>'
            + '<button data-bp-act="layer-default" title="' + _esc(defTip) + '" style="' + PILL(isDef) + '">↺ ' + _esc(_t('기본 보기 ', 'Default ') + defN) + '</button>'
            + (fold ? '' : '<span style="color:#888; margin-right:6px;">' + _esc(defTxt) + '</span>')
            + (fold ? '<span id="bp-layer-sum" style="color:#555;">' + _esc(_t('켜짐 ', 'On ') + onN + _t(' · 꺼짐 ', ' · Off ') + (G.layers.length - onN)) + '</span>' : G.layers.map(function (L) {
                var on = !off[L.name];
                return '<button data-bp-layer="' + _esc(L.name) + '" title="' + _esc(L.name + ' — ' + L.n + _t('개 요소 · 누르면 ', ' entities · click to ') + (on ? _t('끄기', 'hide') : _t('켜기', 'show'))) + '" style="' + PILL(on) + (on ? '' : ' opacity:.55; text-decoration:line-through;') + '">'
                    + '<span style="display:inline-block; width:8px; height:8px; border-radius:2px; margin-right:4px; background:' + L.color + ';"></span>' + _esc(L.name) + ' <span style="opacity:.6;">' + L.n + '</span></button>';
            }).join('')) + '</div>';
    };
    // 💾 [2026-12-07 사용자 요청 "다른 사용자는?"] DWG 변환기는 PC 마다 깔아야 한다 — 한 PC 가 변환한 결과를 원본 옆 NAS
    //    `<원본>.dwgview.txt`(DXF 글자 + 맨 앞 999 주석 줄에 원본 크기)로 올려 두고, 다른 PC 는 그걸 읽어 변환기 없이 본다(3D 의 .mesh.gz 와 같은 생각).
    //    ⚠️ 원본 크기가 다르면(DWG 를 고쳐 다시 올림) 저장본을 안 쓴다. 확장자 .txt 라 자동 가져오기 후보에 안 섞인다.
    var DWG_VIEW_SUFFIX = '.dwgview.txt';
    var dwgViewFile = function (f) { return { folder: f.folder, name: f.name + DWG_VIEW_SUFFIX }; };
    var dwgViewGet = async function (f) {
        try {
            var r = await fetch(fileUrl(dwgViewFile(f)) + '&_cb=' + Date.now(), { cache: 'no-store' });
            if (!r.ok) return null;
            var t = await r.text(), m = /^999\r?\nKORTEK_DWGVIEW size=(\d+)/.exec(t);
            if (!m) return null;
            if (f.size && +m[1] && +m[1] !== +f.size) return null;   // 원본이 바뀌었다 — 다시 변환
            return t;
        } catch (e) { return null; }
    };
    var dwgViewPut = function (f, text) {
        if (!window._dgUploadBlob || !text) return;   // 보기 전용(다른 프로젝트)에서도 올린다 — 원본 옆 보기용 캐시라 프로젝트 데이터는 안 바뀐다(2026-12-08 사용자 결정)
        var head = '999\nKORTEK_DWGVIEW size=' + (f.size || 0) + '\n';
        window._dgUploadBlob(f.folder, f.name + DWG_VIEW_SUFFIX, new Blob([head + text], { type: 'text/plain' }), { forceOverwrite: true })
            .catch(function () { /* 다음에 다시 변환해 올린다 */ });
    };
    // 🔌 [2026-12-15 사용자 요청 "PADS 파일은 앱 자체적으로 열리는 걸 원한다"] PADS 원본(.pcb, 이진) → ASCII 글.
    //    PADS Layout 이 깔린 PC 의 백엔드(/doc/pads-asc)가 한 번 바꾸고(약 30초) 결과를 원본 옆 `<원본>.padsview.txt` 로 올려 둔다 — 다음엔 어느 PC 든 바로.
    var PADS_VIEW_SUFFIX = '.padsview.txt';
    var isPadsBin = function (f) { return !!f && /\.pcb$/i.test(f.orig || f.name || ''); };
    var padsText = async function (f) {
        try {
            var r0 = await fetch(fileUrl({ folder: f.folder, name: f.name + PADS_VIEW_SUFFIX }) + '&_cb=' + Date.now(), { cache: 'no-store' });
            if (r0.ok) {
                var t0 = await r0.text(), m = /^KORTEK_PADSVIEW v2 size=(\d+)\r?\n/.exec(t0);   // v2 = 동박 면 포함(옛 저장본은 다시 변환)
                if (m && (!f.size || !+m[1] || +m[1] === +f.size)) return t0.slice(m[0].length);
            }
        } catch (e) { /* 저장본 없음 — 변환 */ }
        // 🔓 [2026-12-17 사용자 요청] 앱이 이진 파일을 바로 읽는다(js/133 — PADS·라이선스·백엔드 변환 불필요). 모르는 형식이거나 검산에 걸리면 아래 PADS 변환으로
        if (window._padsBinToAscii && localStorage.getItem('gantt_pads_bin_off') !== '1') {
            try {
                var rb = await fetch(fileUrl(f) + '&_cb=' + Date.now(), { cache: 'no-store' });
                if (rb.ok) return window._padsBinToAscii(new Uint8Array(await rb.arrayBuffer()));
            } catch (e1) {
                console.warn('[PADS 직접 읽기] PADS 변환으로 넘어갑니다:', e1.message);
                if (window._issueLog) try { window._issueLog({ domain: 'pcb', kind: 'pads_bin_fail', route: 'pads-bin', result: { ok: false, errorRaw: (e1.code || '') + ' ' + e1.message } }); } catch (e3) { /* 기록 실패는 무시 */ }
            }
        }
        var r = await fetch(fileUrl(f).replace('/doc/get?', '/doc/pads-asc?'));
        if (!r.ok) {
            var j = null; try { j = await r.json(); } catch (e2) { /* 본문 없음 */ }
            throw new Error((j && j.error) || (r.status === 404 ? _t('백엔드를 재시작해야 PADS 원본(.pcb)을 앱에서 볼 수 있습니다', 'Restart the backend to view PADS .pcb files') : 'HTTP ' + r.status));
        }
        var t = await r.text();
        if (window._dgUploadBlob) window._dgUploadBlob(f.folder, f.name + PADS_VIEW_SUFFIX, new Blob(['KORTEK_PADSVIEW ' + (/\n\*POUR\*/.test(t) ? 'v2 ' : '') + 'size=' + (f.size || 0) + '\n' + t], { type: 'text/plain' }), { forceOverwrite: true }).catch(function () { /* 다음에 다시 */ });
        return t;
    };
    var pageOf = function (sh) { return ST.page[sh.id] || sh.page || 1; };
    // 지금 보이는 그림 주소 — 없으면 '' (불러오는 중이면 불러오기를 건다)
    var srcOf = function (sh) {
        if (!sh || !sh.file) return '';
        var k = fkey(sh.file);
        if (sh.kind === 'image') return _seed[k] || fileUrl(sh.file);
        if (sh.kind === 'dxf' || sh.kind === 'dwg' || sh.kind === 'pcb') {
            if (!_prev[k + '#1']) { cad2dLoad(sh); return ''; }
            return _prev[k + '#1'];
        }
        if (sh.kind === 'pdf' || sh.kind === 'office') {
            if (!_pdf[k]) { pdfLoad(sh); return ''; }
            var p = Math.min(pageOf(sh), _pages[k] || 1);
            if (!_prev[k + '#' + p]) { pageRender(sh, p); return ''; }
            return _prev[k + '#' + p];
        }
        return '';
    };

    // ── 업로드 ───────────────────────────────────────────────────────
    // 🔩 부품 좌표 엑셀(사내 거버와 같이 나오는 `…좌표.xls`) — 따로 한 장이 아니라 거버 자료에 붙는다(js/120 이 읽는다)
    var isXyXls = function (n) { return /(좌표|smd|pick|place|centroid|coord)[^\/]*\.xlsx?$/i.test(String(n || '')); };
    var gerberSheetFor = function () {
        var is = function (s) { return s && s.kind === 'pcb' && s.file && !/\.(asc|pcb)$/i.test(s.file.orig || s.file.name || ''); }, a = activeSheet(), all = data().sheets.filter(is);
        return is(a) ? dataW().sheets.filter(function (s) { return s.id === a.id; })[0] : all.length === 1 ? dataW().sheets.filter(function (s) { return s.id === all[0].id; })[0] : null;
    };
    var sheetReload = function (sh) { var k = fkey(sh.file); delete _vw[k]; delete _prev[k + '#1']; delete _pages[k]; delete _geo[k]; delete _pcbInfo[k]; delete _fail[k]; if (_seed[k]) delete _seed[k]; };
    var addFiles = async function (files, opts) {
        opts = opts || {};
        files = Array.prototype.slice.call(files || []);
        if (!files.length) return;
        if (EXT) { roBlock(); return; }
        files.sort(function (a, b) { return (isXyXls(a.name) ? 1 : 0) - (isXyXls(b.name) ? 1 : 0); });   // 좌표 엑셀은 거버 다음에
        if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
        var folder = folderRel(), added = 0, u = unitOf(), pcbGroup = null;
        for (var i = 0; i < files.length; i++) {
            var f = files[i];
            var nm = safeName((u ? u + '_' : '') + stamp() + '_' + (i + 1) + '_' + (f.name || 'file'));
            _toast(_t('올리는 중… ', 'Uploading… ') + (f.name || ''), 'info', 2000);
            var r = await window._dgUploadBlob(folder, nm, f, { forceOverwrite: false });
            if (!r || !r.ok) { _toast('⚠️ ' + (f.name || '') + ' — ' + ((r && r.error) || _t('업로드 실패', 'upload failed')), 'error', 7000); continue; }
            var kind = kindOf(f.name, f.type);
            var file = { folder: folder, name: r.name || nm, orig: f.name || nm, type: f.type || '', size: f.size || 0 };
            if (kind === 'pcb') { try { _pcbSeedU8[fkey(file)] = new Uint8Array(await f.arrayBuffer()); } catch (e) { /* NAS 에서 다시 받는다 */ } }
            if (isXyXls(f.name)) {
                var gs = pcbGroup || gerberSheetFor();
                if (gs) { gs.group = gs.group || []; gs.group.push(file); sheetReload(gs); dataW().active = gs.id; added++; _toast('🔩 ' + _t('좌표 엑셀을 거버 자료에 붙였습니다 — ', 'Placement sheet attached to ') + gs.title, 'info', 3500); continue; }
            }
            // 🔌 같이 올린 거버·드릴 층은 한 장으로(PCB 는 층을 겹쳐 봐야 한다) — zip·PADS(.asc)는 한 파일이 한 장
            if (kind === 'pcb' && !/\.(asc|zip|pcb)$/i.test(f.name || '')) {
                if (pcbGroup) { pcbGroup.group = pcbGroup.group || []; pcbGroup.group.push(file); pcbGroup.title = _t('거버 ', 'Gerber ') + (pcbGroup.group.length + 1) + _t('층', ' layers'); continue; }
            }
            var sh = { id: newId(), title: String(f.name || nm).replace(/\.[^.]+$/, ''), cat: opts.cat || (ST.cat !== 'all' && !(CIR() && kind === 'pcb') ? ST.cat : catGuess(f.name, kind)), kind: kind, file: file, page: 1, marks: [] };
            if (opts.from) { sh.from = opts.from; sh.title = opts.from + _t(' 캡처', ' capture'); sh.cat = ST.cat !== 'all' ? ST.cat : CIR() ? (activeSheet() || {}).cat || 'etc' : 'model3d'; }
            if (kind === 'image') { try { _seed[fkey(file)] = URL.createObjectURL(f); } catch (e) { /* 미리보기만 늦다 */ } }
            else if (kind === 'pdf') { try { pdfLoad(sh, await f.arrayBuffer()); } catch (e) { /* NAS 에서 다시 받는다 */ } }
            else if (kind === 'dxf') { try { cad2dLoad(sh, await f.text()); } catch (e) { /* NAS 에서 다시 받는다 */ } }
            else if (kind === 'step' && window._bp3dSeed) { try { window._bp3dSeed(fkey(file), await f.arrayBuffer()); } catch (e) { /* NAS 에서 다시 받는다 */ } }
            if (kind === 'pcb' && !/\.(asc|zip|pcb)$/i.test(f.name || '')) pcbGroup = sh;
            var d = dataW();
            d.sheets.push(sh); d.active = sh.id; added++;
        }
        if (added) { _dirty(); _toast(_t('자료 ' + added + '개를 등록했습니다.', added + ' file(s) added.'), 'success'); }
        renderAll();
    };

    // 자료 하나 삭제 — 규칙은 'sheet-del' 주석
    var sheetDelete = async function (sh) {
        var pt = PART, nm = (sh.marks || []).length + Object.keys(sh.parts || {}).length;
        var files = [sh.file].concat(sh.group || []).filter(function (f) { return f && f.folder && f.name; });
        var usesIn = function (sheets, f) { return (sheets || []).some(function (s) { return s.id !== sh.id && [s.file].concat(s.group || []).some(function (g) { return g && fkey(g) === fkey(f); }); }); };
        var sameRef = function (x, f) { return !!x && x.nasFolder === f.folder && x.nasName === f.name; };
        var entryHas = function (e, f) { return (e.files || []).concat(e.images || []).some(function (x) { return sameRef(x, f); }); };
        var entry = null, items = [];
        if (pt) {   // 비교표 라이브러리를 새로 읽는다 — 캐시로 보면 남이 방금 같은 파일을 쓰기 시작한 것을 놓친다
            var lib = null;
            try { if (window._epLibCache) delete window._epLibCache[pt.type]; lib = pt.type === 'panel' ? await window.loadPanelLibrary() : await window.loadElecPartLibrary(pt.type); } catch (e0) { /* 아래에서 멈춘다 */ }
            items = (lib && (lib.items || lib.panels)) || [];
            if (!items.length) { _toast('⚠️ ' + _t('비교표 라이브러리를 읽지 못해 삭제를 멈췄습니다 — 다른 부품이 쓰는 파일인지 확인할 수 없습니다.', 'Library unreadable — nothing deleted.'), 'error', 7000); return; }
            entry = items.filter(function (e) { return e && e.model === pt.model; })[0] || null;
        }
        var allU = (window.tabData && window.tabData.bomPlacementByUnit) || {};
        var projTxt = null, inProject = function (f) {
            if (projTxt === null) { try { projTxt = JSON.stringify(window.tabData || {}); } catch (e) { projTxt = ''; } }
            return projTxt.indexOf(JSON.stringify(String(f.name))) >= 0;
        };
        var kill = [], unlink = [], keep = {};
        files.forEach(function (f) {
            var why = '', mine = usesIn(pt ? pt.pl.sheets : null, f);
            if (f.nas && !(pt && entry && entryHas(entry, f))) why = mine ? _t('이 부품의 다른 자료도 씀', 'used by another sheet') : _t('NAS 탐색기에서 고른 파일', 'picked from the NAS');
            else if (pt) {
                var other = items.filter(function (e) { return e && e !== entry && entryHas(e, f); })[0];
                if (mine) why = _t('이 부품의 다른 자료도 씀', 'used by another sheet');
                else if (other) why = _t('다른 부품도 씀: ', 'used by part: ') + other.model;
                else if (f.folder.indexOf(pt.folder + '/') !== 0) why = _t('이 부품 폴더 밖의 파일', 'file belongs elsewhere');
                else if (inProject(f)) why = _t('열린 프로젝트의 문서도 씀', 'used by the open project');
                if (!mine && entry && entryHas(entry, f)) unlink.push(f);
            } else {
                if (f.folder.slice(-P.folder.length - 1) !== '/' + P.folder) why = _t('Document 등 다른 곳의 파일', 'file belongs elsewhere');
                else if (Object.keys(allU).some(function (u) { return usesIn(allU[u].sheets, f); })) why = _t('다른 자료(모델)도 씀', 'used by another sheet');
            }
            if (why) keep[why] = (keep[why] || 0) + 1; else kill.push(f);
        });
        var msg = [_t('"' + sh.title + '" 자료를 삭제합니다' + (nm ? ' (표시 ' + nm + '개도 같이)' : '') + '.', 'Delete "' + sh.title + '"' + (nm ? ' and its ' + nm + ' marks' : '') + '?')];
        if (unlink.length) msg.push(_t('비교표의 사진·파일 칸에서도 빠집니다(팀 공용).', 'Also removed from the comparison table (shared).'));
        if (kill.length) msg.push(_t('NAS 파일' + (files.length > 1 ? ' ' + kill.length + '개' : '') + '도 삭제합니다 — 되돌릴 수 없습니다(팀 공유 폴더).', 'NAS file(s) deleted too: ' + kill.length + ' — cannot be undone.'));
        Object.keys(keep).forEach(function (w) { msg.push(_t('NAS 파일' + (files.length > 1 ? ' ' + keep[w] + '개' : '') + '은 남깁니다 — ', 'Kept on NAS: ' + keep[w] + ' — ') + w + '.'); });
        if (!confirm(msg.join('\n'))) return;
        if (kill.length && !window._dsDelete) { _toast('⚠️ ' + _t('삭제 기능을 불러오지 못했습니다.', 'Delete unavailable.'), 'error'); return; }
        if (unlink.length) {   // 비교표에서 먼저 뺀다 — 거꾸로 하면 실패했을 때 비교표에 없는 파일이 남는다
            var ne = JSON.parse(JSON.stringify(entry)), drop = function (x) { return !unlink.some(function (f) { return sameRef(x, f); }); };
            if (ne.files) ne.files = ne.files.filter(drop);
            if (ne.images) ne.images = ne.images.filter(drop);
            if (!await window.upsertElecPartLibraryEntry(pt.type, ne)) { _toast('⚠️ ' + _t('비교표를 저장하지 못해 삭제를 멈췄습니다.', 'Could not save the library — nothing deleted.'), 'error', 7000); return; }
            if (window.renderElecCompareTab) { try { await window.renderElecCompareTab(pt.type); } catch (e1) { /* 다음에 그릴 때 맞는다 */ } }
        }
        for (var i = 0; i < kill.length; i++) {
            var f0 = kill[i];
            try { await window._dsDelete(f0.folder, f0.name); }
            catch (e) {
                // ⚠️ `_dsDelete` 는 실패를 예외로 준다 — 이미 없는 파일(404)은 지운 것과 같다
                if (!/파일이 없|404|not found/i.test(String(e && e.message || e))) {
                    _toast('⚠️ ' + _t('NAS 파일을 지우지 못해 목록에 남겨 둡니다: ', 'Could not delete the NAS file: ') + (e && e.message || e), 'error', 7000);
                    return;
                }
            }
            // 원본 옆 보기용 저장본도 — 없을 수 있다
            var sfx = sh.kind === 'step' ? '.mesh.gz' : isPadsBin(f0) ? PADS_VIEW_SUFFIX : sh.kind === 'dwg' ? DWG_VIEW_SUFFIX : '';
            if (sfx) { try { await window._dsDelete(f0.folder, f0.name + sfx); } catch (e2) { /* 저장본이 없을 수 있다 */ } }
            if (window._dsInvalidateList) window._dsInvalidateList(f0.folder);
        }
        var dw2 = pt ? pt.pl : dataW();
        dw2.sheets = dw2.sheets.filter(function (s) { return s.id !== sh.id; });
        if (pt && pt.mech) files.forEach(function (f) { if (kill.indexOf(f) < 0) { dw2.gone = dw2.gone || {}; dw2.gone[fkey(f)] = 1; } });   // NAS 에 남긴 사양서가 다음에 또 들어오지 않게
        if (window._bp3dDrop) window._bp3dDrop(sh.id);
        dw2.active = dw2.sheets.length ? dw2.sheets[dw2.sheets.length - 1].id : '';
        if (pt && pt !== PART) { await partSaveNow(pt); return; }
        _dirty();
        if (kill.length) uhPurgeSheet(sh.id);
        renderAll();
    };

    // ── 자동 가져오기 후보 — NAS 부품배치 폴더 + Document 페이지에 이미 올린 첨부 ──
    var collectAutoCands = async function () {
        var d = data(), have = {}, out = [], seen = {};
        d.sheets.forEach(function (s) { have[fkey(s.file)] = 1; });
        var push = function (f, src, pri) {
            var k = fkey(f);
            if (!f.name || have[k] || seen[k]) return;
            var kind = kindOf(f.name, f.type);
            if (kind === 'other') return;
            seen[k] = 1;
            out.push({ file: { folder: f.folder, name: f.name, orig: f.orig || f.name, type: f.type || '', size: f.size || 0 }, kind: kind, src: src, pri: pri,
                cat: catGuess(f.orig || f.name, kind, src) });
        };
        // ① NAS 부품배치 폴더(다른 PC 에서 올렸거나 NAS 에 직접 넣은 파일)
        try {
            var r = await fetch(BACKEND + '/doc/list?folder=' + encodeURIComponent(folderRel()));
            var j = await r.json().catch(function () { return {}; });
            (j.files || []).forEach(function (f) { push({ folder: folderRel(), name: f.name, size: f.size }, _t('NAS ▸ ', 'NAS ▸ ') + P.folder, 0); });
        } catch (e) { /* 백엔드 없음 — 문서 첨부만 */ }
        // ② Document 페이지 첨부(모델명세서 사진·2D 도면·고객 도면 등) — tabData.documents 를 훑는다
        var u = unitOf(), docs = (window.tabData && window.tabData.documents) || {};
        var defFolder = 'DOCUMENT/' + projFolderName() + '/attach';
        var walk = function (o, path, depth) {
            if (!o || depth > 9) return;
            if (Array.isArray(o)) {
                o.forEach(function (a) {
                    if (a && typeof a === 'object' && typeof a.name === 'string' && (a.folder || a.orig)) {
                        var pathTxt = path.join(' ▸ ');
                        var mine = !u || pathTxt.indexOf('#' + u) >= 0 || pathTxt.indexOf('#') < 0;
                        push({ folder: a.folder || defFolder, name: a.name, orig: a.orig, type: a.type, size: a.size }, 'Document ▸ ' + pathTxt, mine ? 1 : 2);
                    } else walk(a, path, depth + 1);
                });
                return;
            }
            if (typeof o !== 'object') return;
            Object.keys(o).forEach(function (k) { walk(o[k], path.concat(k), depth + 1); });
        };
        walk(docs, [], 0);
        out.sort(function (a, b) { return a.pri - b.pri; });
        return out;
    };

    // ── 📁 NAS 탐색기 · 저장 위치 (2026-12-23 사용자 요청 "nas 저장 경로 및 탐색기 기능이 없음") ──
    //    탐색기는 앱 공용(js/48 _dsOpenPicker) — 파일을 누르면 다시 올리지 않고 그 파일을 자료로 등록한다(NAS 파일은 그대로).
    var nasFolders = function (cur) {
        var out = [], add = function (f, label) { if (f && !out.some(function (x) { return x.f === f; })) out.push({ f: f, label: label }); };
        if (PART) {
            add(folderRel(), '📌 ' + _t('올린 자료', 'Uploads')); add(PART.folder, '📁 ' + PART.folder.split('/').pop()); add('PARTS', '📁 PARTS (' + _t('전체', 'all') + ')'); add('DOCUMENT', '📁 DOCUMENT');
        } else {
            add(folderRel(), '📌 ' + P.folder); add('DOCUMENT/' + projFolderName(), '📁 ' + projFolderName()); add('DOCUMENT', '📁 DOCUMENT (' + _t('전체', 'all') + ')'); add('PARTS', '📁 PARTS');
        }
        if (cur && !out.some(function (x) { return x.f === cur; })) out.unshift({ f: cur, label: '📌 ' + cur.split('/').slice(-2).join('/') });
        return out;
    };
    var isLayer = function (n) { return kindOf(n) === 'pcb' && !/\.(asc|zip|pcb)$/i.test(n); };
    var nasAttach = async function (folder, name) {
        if (EXT) { if (window._dsOpenInNewTab) window._dsOpenInNewTab(folder, name); return; }   // 보기 전용 — 열어 보기만
        var has = data().sheets.filter(function (s) { return [s.file].concat(s.group || []).some(function (g) { return g && fkey(g) === fkey({ folder: folder, name: name }); }); })[0];
        if (has) { dataW().active = has.id; ST.cat = 'all'; ST.panel = ''; renderAll(); _toast('📌 ' + _t('이미 등록된 자료라 그 자료를 엽니다.', 'Already registered — showing it.'), 'info', 2500); return; }
        var kind = kindOf(name), here = PART, u0 = unitOf(), p0 = projFolderName();
        if (kind === 'other') { _toast(_t('이 창에서 볼 수 없는 형식이라 연결 프로그램으로 엽니다: ', 'Not viewable here — opening locally: ') + name, 'info', 4000); if (window._dsOpenInNewTab) window._dsOpenInNewTab(folder, name); return; }
        var list = [];
        try { list = (await window._dsList(folder)).files || []; } catch (e) { /* 크기만 모른다 */ }
        var names = [name];
        if (isLayer(name)) {   // 거버·드릴 층은 겹쳐 봐야 한 장이다 — 같은 폴더의 나머지 층도
            var more = list.filter(function (f) { return f.name !== name && (isLayer(f.name) || isXyXls(f.name)); }).map(function (f) { return f.name; });
            if (more.length && confirm(_t('같은 폴더에 거버·드릴 층이 ' + more.length + '개 더 있습니다. 한 장으로 같이 등록할까요?\n(취소 = 고른 파일만)', more.length + ' more gerber/drill layers here. Register them together?\n(Cancel = this file only)'))) names = names.concat(more);
        }
        if (here !== PART || u0 !== unitOf() || p0 !== projFolderName() || EXT) return;   // 그 사이 다른 보드·모델로 넘어갔다
        var fs = names.map(function (n) { return { folder: folder, name: n, orig: n, type: '', size: (list.filter(function (f) { return f.name === n; })[0] || {}).size || 0, nas: 1 }; });   // nas:1 = 앱이 올린 게 아니라 NAS 에서 고른 것 — 자료를 지워도 NAS 파일은 남긴다
        var sh = { id: newId(), title: names.length > 1 ? _t('거버 ', 'Gerber ') + names.length + _t('층', ' layers') : name.replace(/\.[^.]+$/, ''), cat: catGuess(name, kind, folder), kind: kind, file: fs[0], page: 1, marks: [] };
        if (fs.length > 1) sh.group = fs.slice(1);
        var d = dataW(); d.sheets.push(sh); d.active = sh.id; ST.cat = 'all'; ST.panel = '';
        _dirty(); renderAll(); _toast('✅ ' + _t('NAS 자료를 등록했습니다 — ', 'Registered from NAS — ') + sh.title, 'success');
    };
    var nasOpen = function (cur) {
        if (!window._dsOpenPicker) { _toast('⚠️ ' + _t('NAS 탐색기를 불러오지 못했습니다.', 'NAS browser unavailable.'), 'error'); return; }
        window._dsOpenPicker({ folder: cur || folderRel(), folders: nasFolders(cur), title: EXT ? _t('NAS 자료 — 누르면 열어 보기', 'NAS files — click to open') : _t('NAS 자료 — 파일을 누르면 뷰어에 등록', 'NAS files — click to add to the viewer'), onPick: nasAttach });
    };
    // 자료 줄의 저장 위치 — 누르면 탐색기·윈도우 탐색기·경로 복사
    var nasPathHtml = function (sh) {
        var f = sh && sh.file; if (!f || !f.folder || !f.name) return '';
        return '<button data-bp-act="nas-path" title="' + _esc(_t('NAS 저장 위치', 'NAS location') + '\n' + f.folder + '/' + f.name + ((sh.group || []).length ? '\n' + _t('외 ' + sh.group.length + '개', '+' + sh.group.length + ' more') : '') + '\n' + _t('누르면 탐색기로 열기 · 경로 복사', 'Click to browse or copy the path')) + '" style="' + BTN() + ' display:inline-flex; align-items:center; max-width:280px;">'
            + '<span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📁 ' + _esc(f.folder.split('/').join(' ▸ ')) + '</span><span>&nbsp;▾</span></button>';
    };

    // ── BOM 등록 점검 ────────────────────────────────────────────────
    var checkBom = function () {
        var st = bomStore(), res = [], u = unitOf();
        var add = function (lv, msg, codes) { res.push({ lv: lv, msg: msg, codes: codes || [] }); };
        if (!st || !st.rows || !st.rows.length) {
            add('err', _t('이 모델(' + (u || '-') + ')에 BOM 이 없습니다 — 헤더의 🔄 SAP 조회로 먼저 가져오세요.', 'No BOM for this model — fetch it from SAP first.'));
            return res;
        }
        var items = level1(st), d = data(), pm = placedMap(d);
        add('info', _t('자재 ' + (st.material || '-') + ' · ' + (st.explosion === 'single' ? '단일 레벨' : '다단계') + ' · 전체 ' + st.rows.length + '줄 · 1레벨 ' + items.length + '종',
            'Material ' + (st.material || '-') + ' · ' + st.rows.length + ' rows · ' + items.length + ' level-1 items'));
        var def = window._bomDefaultMaterial ? String(window._bomDefaultMaterial(u) || '') : '';
        var nz = function (s) { return String(s || '').trim().replace(/^0+/, ''); };
        if (def && st.material && nz(def) !== nz(st.material))
            add('warn', _t('조회한 자재 ' + st.material + ' 가 Summary 모델 카드 KTK PN(' + def + ')과 다릅니다 — 다른 제품의 BOM 일 수 있습니다.',
                'Fetched material ' + st.material + ' differs from the Summary KTK PN (' + def + ').'));
        else if (def) add('ok', _t('자재번호가 Summary 모델 카드 KTK PN 과 같습니다.', 'Material matches the Summary KTK PN.'));
        if (st.truncated) add('err', _t('SAP 결과가 잘렸습니다(총 ' + st.totalRows + '줄 중 일부) — 다시 조회하세요.', 'SAP result was truncated — fetch again.'));
        if (window._bomHierOk && !window._bomHierOk(st)) add('warn', _t('계층(모자 관계)이 깨진 응답입니다 — ALV 정렬 확인. 1레벨 목록은 맞지만 하위 구성품 말풍선은 비어 있습니다.', 'Hierarchy is broken (ALV sort).'));
        if (st.locOverflow) add('warn', _t('설치지점 ' + st.locOverflow + '줄을 부품에 붙이지 못했습니다(정렬된 레이아웃).', st.locOverflow + ' install-point rows could not be attached.'));
        if (st.layoutApplied === false) add('info', _t('요청한 ALV 레이아웃이 적용되지 않았습니다(화면 기본 레이아웃으로 조회).', 'Requested ALV layout was not applied.'));
        if (st.fetchedAt) {
            var days = Math.floor((Date.now() - new Date(st.fetchedAt).getTime()) / 86400000);
            if (days > P.staleDays) add('info', _t('BOM 조회가 ' + days + '일 전입니다 — 변경(ECO)이 있었다면 다시 조회하세요.', 'BOM was fetched ' + days + ' days ago.'));
        }
        if (!items.length) add('err', _t('1레벨 구성품이 없습니다 — 단일 레벨/다단계·자재번호를 확인하세요.', 'No level-1 components.'));
        var noQty = items.filter(function (it) { return !(it.qty > 0); }).map(function (it) { return it.code; });
        if (noQty.length) add('warn', _t('수량이 0/빈 1레벨 부품 ' + noQty.length + '개', noQty.length + ' level-1 item(s) with zero qty'), noQty);
        var noDesc = items.filter(function (it) { return !String(it.desc || '').trim(); }).map(function (it) { return it.code; });
        if (noDesc.length) add('warn', _t('구성부품내역이 빈 부품 ' + noDesc.length + '개', noDesc.length + ' item(s) without description'), noDesc);
        var dup = items.filter(function (it) { return it.rows.length > 1; }).map(function (it) { return it.code; });
        if (dup.length) add('info', _t('1레벨에 같은 코드가 여러 줄인 부품 ' + dup.length + '개(수량을 합쳐 셉니다)', dup.length + ' code(s) appear on several rows (summed)'), dup);
        var locBad = [];
        st.rows.forEach(function (r) {
            var loc = String(r.EBORT || '').trim();
            if (!loc) return;
            var n = loc.split(',').filter(function (x) { return x.trim(); }).length, q = num(r.MENGE);
            if (q > 0 && Math.abs(q - Math.round(q)) < 1e-9 && n !== Math.round(q)) locBad.push(String(r.IDNRK || ''));
        });
        if (locBad.length) add('warn', _t('설치지점 수와 수량이 다른 부품 ' + locBad.length + '개', locBad.length + ' item(s) whose install points ≠ qty'), locBad);
        // 배치 쪽 점검
        var codes = {}; items.forEach(function (it) { codes[it.code] = it; });
        var orphan = [];
        d.sheets.forEach(function (sh) {
            (sh.marks || []).forEach(function (m) { if (!codes[m.code] && orphan.indexOf(m.code) < 0) orphan.push(m.code); });
            Object.keys(sh.parts || {}).forEach(function (k) { var c = sh.parts[k].code; if (c && !codes[c] && orphan.indexOf(c) < 0) orphan.push(c); });
        });
        if (orphan.length) { add('warn', _t('BOM 1레벨에 없는 코드의 표시 ' + orphan.length + '개 — BOM 이 바뀌었는지 확인(회색 점선 핀) · 칩 오른쪽 클릭 = 숨기기/지우기', orphan.length + ' mark(s) for codes not in the BOM · right-click a chip to hide/delete'), orphan); res[res.length - 1].act = 'orphan-del'; res[res.length - 1].actLabel = _t('🗑️ 이 코드 표시 모두 지우기', '🗑️ Delete all these marks'); }
        var over = items.filter(function (it) { return countable(it) && (pm[it.code] || 0) > needOf(it); }).map(function (it) { return it.code; });
        if (over.length) add('info', _t('BOM 수량보다 많이 표시된 부품 ' + over.length + '개', over.length + ' item(s) placed more than BOM qty'), over);
        var miss = items.filter(function (it) { return statusOf(it, pm, d) === 'miss'; }).map(function (it) { return it.code; });
        var part = items.filter(function (it) { return statusOf(it, pm, d) === 'part'; }).map(function (it) { return it.code; });
        if (miss.length) add('warn', _t('도면에 표시 안 된 1레벨 부품 ' + miss.length + '개', miss.length + ' item(s) not placed'), miss);
        if (part.length) add('warn', _t('수량만큼 다 표시 안 된 부품 ' + part.length + '개', part.length + ' item(s) partly placed'), part);
        if (!miss.length && !part.length && items.length) add('ok', _t('모든 1레벨 부품이 위치를 찾았습니다 ✓', 'Every level-1 item is placed ✓'));
        return res;
    };

    // ── BOM 행 깜박임 · 다시 누르면 원래 자리 ────────────────────────
    // 🎨 강조는 팔레트 **보색**(js/21 이 --doc-label-mark 에 보색 진한 글자색을 넣는다 — 캘린더 핀셋·출고 이력 '지금' 과 같은 규칙)
    var HL = 'color-mix(in srgb, var(--doc-label-mark, #800d00) 38%, #fff)';
    var flashEl = function (el) {   // 왼쪽 목록 칸 — 같은 박자로 깜박
        var n = 0;
        var tick = function () {
            if (n % 2 === 0) el.style.setProperty('background-color', HL, 'important'); else el.style.removeProperty('background-color');
            if (++n < 6) setTimeout(tick, 280);
        };
        tick();
    };
    var flashRow = function (tr) {
        var cells = Array.prototype.slice.call(tr.cells || []);
        var saved = cells.map(function (td) { return [td.style.getPropertyValue('background-color'), td.style.getPropertyPriority('background-color')]; });
        var n = 0;
        var tick = function () {
            var on = n % 2 === 0;
            cells.forEach(function (td, i) {
                if (on) td.style.setProperty('background-color', HL, 'important');
                else td.style.setProperty('background-color', saved[i][0] || '', saved[i][1] || '');
            });
            if (++n < 6) setTimeout(tick, 280);
        };
        tick();
    };
    // 강조 코드만 다시 칠한다(다시 그리지 않음 — 도면 스크롤·3D 시점 그대로)
    var paintHl = function () {
        if (!isOpen()) return;
        var sh = activeSheet();
        if (!sh) return;
        if (sh.kind === 'step') { if (window._bp3dRepaint) window._bp3dRepaint(sh); return; }
        if (hasParts(sh)) pcbRefresh(sh);
        var marks = sh.marks || [];
        document.querySelectorAll('#bp-canvas [data-bp-pin]').forEach(function (el) {
            var m = marks[+el.getAttribute('data-bp-pin')];
            el.classList.toggle('hl', !!m && (ST.armed === m.code || ST.hlCode === m.code));
        });
    };
    window.bomPlacementJump = function (code) {
        code = String(code || '').trim();
        if (!code) return;
        if (CIR()) { pcbShowCode(code); return; }
        if (EXT || PART) { flashListItem(code); return; }   // 보기 전용 — 열린 프로젝트의 BOM 표는 다른 프로젝트라 건드리지 않는다(목록만 깜박)
        var tab = document.getElementById('tab-bom');
        if (tab && !tab.classList.contains('active')) {   // 다른 페이지 위에 띄워 보는 중 — 그 페이지를 떠나지 않고 창 안에서만 강조(다시 누르면 끔)
            if (!ST.armed) { ST.hlCode = ST.hlCode === code ? '' : code; paintHl(); renderLeft(); }
            flashListItem(code);
            return;
        }
        var sc = document.getElementById('bom-table-scroll');
        var canScroll = sc && sc.scrollHeight > sc.clientHeight + 2;
        if (ST.jump && ST.jump.code === code) {          // 같은 코드 다시 = 원래 자리
            if (canScroll) sc.scrollTop = ST.jump.top; else window.scrollTo(0, ST.jump.winTop || 0);
            ST.jump = null;
            if (ST.hlCode === code) { ST.hlCode = ''; paintHl(); }   // 초록 표시도 끈다
            renderLeft();
            _toast(_t('원래 위치로 돌아왔습니다.', 'Back to where you were.'), 'info', 1500);
            return;
        }
        // 🟢 [2026-12-04 사용자 요청 "칩·목록을 눌러도 부품이 녹색으로"] — 도면·3D 에서 그 코드의 부품(핀)을 초록으로
        if (isOpen() && ST.hlCode !== code && !ST.armed) { ST.hlCode = code; paintHl(); }
        var inp = document.querySelector('#bom-body input[data-bom-note="' + _cssEsc(code) + '"]');
        var tr = inp && inp.closest('tr');
        if (!tr) { flashListItem(code); _toast(_t('BOM 표에서 ' + code + ' 행이 보이지 않습니다 — 검색어·접힌 레벨을 확인하세요.', 'Row ' + code + ' is not visible in the BOM table.'), 'warning'); return; }
        if (!ST.jump) ST.jump = { top: sc ? sc.scrollTop : 0, winTop: window.scrollY || 0 };
        ST.jump.code = code;
        if (canScroll) {
            var off = tr.getBoundingClientRect().top - sc.getBoundingClientRect().top;
            sc.scrollTop += off - sc.clientHeight / 2 + tr.offsetHeight / 2;
        } else tr.scrollIntoView({ block: 'center' });
        flashRow(tr);
        renderLeft();
        flashListItem(code);
    };
    // 📍 [2026-12-04 사용자 요청 "도표 아이템 누르면 해당 위치로 이동해서 깜박여줘"] — 그 코드가 찍힌 자료·쪽으로 가서
    //    핀이 보이게 스크롤하고 깜박인다. 같은 코드를 또 누르면 다음 위치(수량 여러 개·자료 여러 장). 3D 는 그 부품을 강조색으로.
    var locatePin = function (code) {
        if (!isOpen()) return false;
        var d = data(), spots = [];
        d.sheets.forEach(function (s) {
            (s.marks || []).forEach(function (m, i) { if (m.code === code) spots.push({ s: s, mi: i, p: m.p || 1 }); });
            if (Object.keys(s.parts || {}).some(function (k) { return s.parts[k].code === code; }) || (s.harness || []).some(function (h) { return h.code === code; })) spots.push({ s: s, mi: -1 });
        });
        if (!spots.length) return false;
        var n = (ST.locIdx[code] || 0) % spots.length;
        ST.locIdx[code] = n + 1;
        var sp = spots[n];
        if (sp.s.id !== (activeSheet(d) || {}).id || ST.panel) {
            if (d.active !== sp.s.id) ST._vwSkip = 1; d.active = sp.s.id;
            if (!inCat(sp.s)) ST.cat = 'all';
            ST.panel = '';
        }
        if (sp.mi >= 0) ST.page[sp.s.id] = sp.p;
        ST.hlCode = code;
        renderRight();
        if (sp.mi < 0) return true;   // 3D — js/95 가 hlCode 를 강조색으로 칠한다
        var go = function (tries) {
            var pin = document.querySelector('#bp-canvas [data-bp-pin="' + sp.mi + '"]'), st = document.getElementById('bp-stage');
            var img = document.querySelector('#bp-canvas img.bp-img');
            if (!pin || !st || !img || !img.naturalWidth) { if (tries < 30) setTimeout(function () { go(tries + 1); }, 150); return; }
            var pr = pin.getBoundingClientRect(), sr = st.getBoundingClientRect();
            st.scrollLeft += (pr.left + pr.width / 2) - (sr.left + sr.width / 2);
            st.scrollTop += (pr.top + pr.height / 2) - (sr.top + sr.height / 2);
            var lbl = pin.querySelector('.bp-pin-lbl');
            if (lbl) flashEl(lbl);
        };
        setTimeout(function () { go(0); }, 30);
        if (spots.length > 1) _toast(_t(code + ' 위치 ' + (n + 1) + '/' + spots.length + ' — 다시 누르면 다음 위치', code + ' spot ' + (n + 1) + '/' + spots.length), 'info', 1800);
        return true;
    };
    // BOM 표(페이지)의 행을 누르면 — 부품배치 창이 열려 있을 때만. 2레벨 아래 행은 위쪽 1레벨 부품으로.
    document.addEventListener('click', function (ev) {
        if (!isOpen() || !ev.target.closest) return;
        var tr = ev.target.closest('#bom-body tr');
        if (!tr || ev.target.closest('input, textarea, select, button, a, [onclick*="bomToggle"]')) return;   // ▸ 하위 펼치기는 그대로
        var codeOf = function (r) { var i = r && r.querySelector('input[data-bom-note]'); return i ? i.getAttribute('data-bom-note') : ''; };
        var set = {}; level1().forEach(function (it) { set[it.code] = 1; });
        var r = tr, c = codeOf(r);
        while (r && c && !set[c]) { r = r.previousElementSibling; c = codeOf(r); }
        if (!c || !set[c]) return;
        // 🔁 [2026-12-07 사용자 신고 "하위 자재 펼치기·문답 SAP 자동 복사가 안 된다"] 예전엔 여기서 클릭을 삼켰다 —
        //    이제 도면 위치만 같이 보여 주고 원래 동작(행 누르기 = AI 문답 SAP 조회·복사, ▸ = 하위 펼치기)은 그대로 둔다.
        if (!locatePin(c)) {
            ST.hlCode = '';
            _toast(_t(c + ' 은(는) 아직 도면에 표시되지 않았습니다 — 왼쪽 목록에서 누르고 도면을 찍으세요.', c + ' is not placed yet.'), 'info', 2500);
        }
        flashListItem(c);
    }, true);

    // 🔦 [2026-12-04 사용자 요청 "6자리 누르면 모달의 품목에도 깜박임"] — 걸러져 안 보이면 '전체' 로 풀어서 보여 준다
    var flashListItem = function (code) {
        if (!isOpen()) return;
        var sel = '#bp-list [data-bp-item="' + _cssEsc(code) + '"]';
        if (!document.querySelector(sel) && filterOn()) { ST.filters = {}; renderAll(); }
        var el = document.querySelector(sel);
        if (!el) return;
        el.scrollIntoView({ block: 'nearest' });
        flashEl(el);
    };

    // ── 모달 틀 ──────────────────────────────────────────────────────
    var OV = 'bomplace-overlay';
    var ensureStyle = function () {
        if (document.getElementById('bp-style')) return;
        var s = document.createElement('style');
        s.id = 'bp-style';
        s.textContent = [
            '#bomplace-box .bp-item{display:flex;align-items:center;gap:6px;padding:5px 8px;border-bottom:1px solid var(--ui-cell-line,#e3e8ee);cursor:pointer;font-size:12px;}',
            '#bomplace-box .bp-item:hover{background:var(--ui-zebra,#f6f8fa);}',
            '#bomplace-box .bp-item.armed{background:#fff3cd;}',
            '#bomplace-box .bp-item.jumped{box-shadow:inset 3px 0 0 var(--doc-label-mark,#800d00);}',
            '#bomplace-box .bp-code{font-family:monospace;font-weight:600;color:var(--ui-accent,#00707d);text-decoration:underline dotted;cursor:pointer;}',
            '#bomplace-box .bp-desc{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#333;}',
            '#bomplace-box .bp-cnt{font-size:11px;color:#888;white-space:nowrap;}',
            '#bomplace-box .bp-grp{flex-shrink:0;font-size:10.5px;line-height:16px;padding:0 5px;border-radius:8px;background:color-mix(in srgb, var(--gc,#888) 10%, #fff);color:var(--gc,#888);border:1px solid color-mix(in srgb, var(--gc,#888) 40%, #fff);white-space:nowrap;}',
            '#bomplace-box .bp-st{width:14px;text-align:center;font-weight:700;}',
            '#bomplace-box .bp-eye{width:16px;flex-shrink:0;text-align:center;color:#bbb;font-size:11px;}',
            '#bomplace-box .bp-eye.on{color:#2b8a3e;}',
            '#bomplace-box .bp-ctx{position:fixed;z-index:100000;background:#fff;border:1px solid #ced4da;border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.15);padding:6px;font-size:12.5px;}',
            '#bomplace-box .bp-ctx div{padding:7px 10px;border-radius:5px;cursor:pointer;white-space:nowrap;}',
            '#bomplace-box .bp-ctx div:hover{background:var(--ui-zebra,#f1f3f5);}',
            '#bomplace-box .bp-ctx .t{cursor:default;color:#888;font-size:11.5px;padding:3px 10px 5px;}',
            '#bomplace-box .bp-ctx .t:hover{background:none;}',
            '#bomplace-box .st-done .bp-st{color:#2b8a3e;} #bomplace-box .st-part .bp-st{color:#e67700;} #bomplace-box .st-miss .bp-st{color:#c92a2a;} #bomplace-box .st-skip{opacity:.5;}',
            '#bomplace-box .bp-skip{font-size:11px;color:#aaa;text-decoration:none;padding:0 2px;}',
            '#bomplace-box .bp-skip:hover{color:#c92a2a;}',
            '#bp-canvas{position:relative;margin:0 auto;}',
            '#bp-canvas.measuring img.bp-img{cursor:crosshair;}', '#bp-canvas.measuring .bp-pin,#bp-canvas.measuring .bp-pt{pointer-events:none;opacity:.3;}',
            '#bp-canvas[data-rot="90"] .bp-pin{transform:translate(-50%,-50%) rotate(-90deg);}', '#bp-canvas[data-rot="180"] .bp-pin{transform:translate(-50%,-50%) rotate(-180deg);}', '#bp-canvas[data-rot="270"] .bp-pin{transform:translate(-50%,-50%) rotate(-270deg);}',
            '#bp-canvas[data-rot="90"] #bp-meas .bm-lbl{transform:translate(-50%,-50%) rotate(-90deg) !important;}', '#bp-canvas[data-rot="180"] #bp-meas .bm-lbl{transform:translate(-50%,-50%) rotate(-180deg) !important;}', '#bp-canvas[data-rot="270"] #bp-meas .bm-lbl{transform:translate(-50%,-50%) rotate(-270deg) !important;}',
            '#bp-findov{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:4;}',
            '.bp-sbar{display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,.9);border:1px solid #ced4da;border-radius:4px;padding:2px 7px;font:600 11px/14px Arial,sans-serif;color:#222;white-space:nowrap;}',
            '.bp-sbar b{display:block;flex:none;height:7px;border:1.5px solid #222;box-sizing:border-box;background:linear-gradient(90deg,#222 50%,#fff 50%);}',
            '.bp-sbar small{font-weight:400;color:#555;margin-left:3px;}',
            '#bp-sbar{display:flex;width:max-content;position:sticky;left:4px;bottom:4px;margin-top:-26px;z-index:6;pointer-events:none;}',
            '#bp-findov .bp-fhit{position:absolute;background:rgba(255,212,59,.35);outline:1.5px solid #f59f00;border-radius:2px;}',
            '#bp-findov .bp-fhit.cur{background:rgba(253,126,20,.45);outline:2.5px solid #e8590c;}',
            '.bp-zoombox{position:fixed;border:1.5px dashed #1c7ed6;background:rgba(28,126,214,.08);pointer-events:none;z-index:100000;}',
            '#bp-meas{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:5;}',
            '#bp-meas .bm-pt{position:absolute;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;background:#fff;border:1.5px solid #1c7ed6;}',
            '#bp-meas .bm-pt.snap{border-color:#2b8a3e;background:#d3f9d8;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;}',
            '#bp-meas .bm-lbl{position:absolute;transform:translate(-50%,-130%);white-space:nowrap;background:#1c7ed6;color:#fff;border-radius:4px;padding:1px 6px;font:600 11.5px/16px Arial,sans-serif;box-shadow:0 1px 3px rgba(0,0,0,.3);}',
            '#bp-meas .bm-lbl small{font-weight:400;opacity:.85;margin-left:6px;}',
            '#bp-meas .bm-lbl.live{background:#495057;}',
            '#bp-meas .bm-lbl a{pointer-events:auto;cursor:pointer;margin-left:6px;padding:0 3px;border-radius:3px;color:#fff;opacity:.75;text-decoration:none;}',
            '#bp-meas .bm-lbl a:hover{opacity:1;background:#c92a2a;}',
            '#bp-split{flex:1;min-height:0;min-width:0;display:flex;position:relative;}#bp-split[data-lay="v"]{flex-direction:column;}#bp-split-a{flex:1 1 0;min-width:0;min-height:0;display:flex;flex-direction:column;position:relative;}#bp-split #bp-stage{min-height:60px !important;}',
            '#bp-ng{min-width:0;min-height:0;display:flex;flex-direction:column;position:relative;background:#fff;overflow:hidden;}#bp-ng-hd{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;padding:4px 8px;font-size:12px;background:var(--ui-zebra,#f4fafb);}#bp-ng-body{flex:1;min-height:0;position:relative;overflow:hidden;cursor:grab;touch-action:none;}',
            '#bp-split-bar{flex:0 0 7px;background:var(--ui-cell-line,#cfd8dc);cursor:col-resize;z-index:6;}#bp-split[data-lay="v"]>#bp-split-bar{cursor:row-resize;}#bp-split-bar:hover,#bp-split.drag>#bp-split-bar{background:var(--ui-accent,#00707d);}',
            '#bp-split[data-lay="one"]>#bp-split-a,#bp-split[data-lay="one"]>#bp-ng{position:absolute;left:0;top:0;right:0;bottom:0;}#bp-split[data-lay="one"][data-side="ng"]>#bp-split-a,#bp-split[data-lay="one"][data-side="board"]>#bp-ng{visibility:hidden;pointer-events:none;}',
            '#bp-ng-tab{position:absolute;right:24px;bottom:24px;z-index:7;box-shadow:0 1px 5px rgba(0,0,0,.35);}.bp-swap{position:absolute;z-index:8;height:22px;padding:0 9px;border:1px solid #fff;border-radius:11px;background:#e8590c;color:#fff;font:600 11px/20px inherit;font-size:11px;font-weight:600;white-space:nowrap;cursor:pointer;box-shadow:0 1px 5px rgba(0,0,0,.4);}.bp-swap:hover{background:#c2410c;}#bp-swap-board{margin:-2px 0 0 8px;}',
            '#bp-stage{cursor:grab;display:flex;flex-direction:column;}', '#bp-stage>#bp-canvas{margin:auto;flex:none;}',   // 작으면 가운데(확대해도 커서 자리 고정), 크면 스크롤 '#bp-stage.bp-panning,#bp-stage.bp-panning *{cursor:grabbing !important;}',
            '.bp-pcbbk{position:absolute;pointer-events:none;z-index:4;border:3px solid #ff922b;box-shadow:0 0 0 2px #fff,0 0 10px 3px #ff922b;box-sizing:border-box;animation:bp-pcbbk .45s ease-in-out 5 both;}', '@keyframes bp-pcbbk{50%{opacity:.1;}}',
            '#bp-canvas img.bp-img{display:block;width:100%;user-select:none;-webkit-user-drag:none;}',
            '#bp-canvas.armed img.bp-img{cursor:crosshair;}',
            '#bp-canvas .bp-pin{position:absolute;transform:translate(-50%,-50%);z-index:2;cursor:grab;white-space:nowrap;}',
            '#bp-canvas .bp-pin-lbl{display:inline-block;background:#fff;border:2px solid var(--gc,#e03131);color:var(--gc,#c92a2a);border-radius:4px;padding:0 4px;font:600 11px/16px monospace;box-shadow:0 1px 3px rgba(0,0,0,.25);}',
            '#bp-canvas .bp-pin.orphan .bp-pin-lbl{border-style:dashed;border-color:#999;color:#777;}',
            '#bp-canvas .bp-pin.hl .bp-pin-lbl{background:color-mix(in srgb, var(--doc-label-mark,#800d00) 18%, #fff);box-shadow:0 0 0 3px color-mix(in srgb, var(--doc-label-mark,#800d00) 55%, transparent);}',
            '#bp-canvas .bp-pin-x{display:inline-block;margin-left:3px;padding:0 4px;border-radius:3px;background:var(--gc,#e03131);color:#fff;font:700 10.5px/14px monospace;}',
            '#bp-canvas .bp-pin.orphan .bp-pin-x{background:#999;}',
            // 🖱 [2026-12-04 사용자 신고 "자꾸 사라져서 클릭을 못하겠음"] 핀과 도구 사이 3px 틈에서 hover 가 끊겼다 —
            //    틈을 투명 다리(::before)로 메우고, 마우스가 벗어나도 0.5초 머문다(다시 들어오면 그대로).
            '#bp-canvas .bp-pin-tools{display:inline-flex;visibility:hidden;opacity:0;transition:opacity .12s .5s,visibility 0s .62s;position:absolute;left:100%;top:50%;transform:translateY(-50%);margin-left:4px;background:#fff;border:1px solid #ced4da;border-radius:4px;padding:0 2px;box-shadow:0 1px 4px rgba(0,0,0,.15);z-index:3;}',
            '#bp-canvas .bp-pin-tools::before{content:"";position:absolute;right:100%;top:-6px;bottom:-6px;width:8px;}',
            '#bp-canvas .bp-pin:hover{z-index:4;}',
            '#bp-canvas .bp-pin:hover .bp-pin-tools{visibility:visible;opacity:1;transition:opacity .1s 0s,visibility 0s 0s;}',
            '#bp-canvas .bp-pin-tools a{padding:0 4px;cursor:pointer;font-size:12px;line-height:20px;text-decoration:none;color:#333;}',
            '#bp-canvas .bp-pin-tools a:hover{background:var(--ui-zebra,#f1f3f5);border-radius:3px;}',
            '#bp-canvas .bp-pt{position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:var(--gc,#e03131);border:1.5px solid #fff;box-shadow:0 0 0 1px var(--gc,#e03131);z-index:1;cursor:move;}',
            '#bomplace-box .bp-tab{display:inline-flex;align-items:center;gap:4px;max-width:210px;}',
            '#bomplace-box .bp-tab-del{flex:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:18px;margin:0 -6px 0 2px;border-radius:9px;color:#c92a2a;opacity:.75;}',
            '#bomplace-box .bp-tab.on .bp-tab-del{color:#ffc9c9;opacity:1;}',
            '#bomplace-box .bp-tab.on .bp-tab-del:hover{color:#c92a2a;}',
            '#bomplace-box .bp-tab-del:hover{background:#fff0f0;opacity:1;}',
            '#bomplace-box .bp-tab span.t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
            '#bomplace-box .bp-chk-row{padding:6px 10px;border-bottom:1px solid var(--ui-cell-line,#e3e8ee);font-size:12.5px;}',
            '#bomplace-box .bp-drop{border:2px dashed var(--ui-cell-line,#cfd8e3);border-radius:8px;padding:28px 16px;text-align:center;color:#888;font-size:12.5px;line-height:1.8;}'
        ].join('\n');
        document.head.appendChild(s);
    };
    var BTN = function (kind) { return window._uiBtnStyle ? window._uiBtnStyle(kind) : 'padding:0 9px; height:22px; border:1px solid #cfd8e3; border-radius:6px; background:#fff; cursor:pointer;'; };
    var PILL = function (on) { return window._uiPillStyle ? window._uiPillStyle(on) : ''; };
    // 🏷 칩 전체 해제 ↔ 전체 보기 — 왼쪽 목록과 도면(2D·그림 도구 줄, 3D 도구 줄) 어디서나 같은 단추
    //    (2026-12-07 사용자 요청 "칩 전체 해제·선택 버튼도 도면에서"). 상태가 바뀌면 chipBtnSync 가 모든 자리를 맞춘다.
    var chipBtnHtml = function () {
        return ST.chipPick
            ? '<button data-bp-act="chip-all" data-bp-chipbtn title="' + _esc(_t('코드 칩 전부 다시 보이기', 'Show every code chip')) + '" style="' + PILL(true) + '">🏷 ' + _esc(_t('칩 고르는 중 ' + Object.keys(ST.chipPick).length + ' · 전체 보기', 'Picking ' + Object.keys(ST.chipPick).length + ' · show all')) + '</button>'
            : '<button data-bp-act="chip-none" data-bp-chipbtn title="' + _esc(_t('도면 위 코드 칩을 전부 끄고, 품목을 눌러 보고 싶은 것만 켭니다', 'Hide every code chip, then click items to show just those')) + '" style="' + PILL(false) + '">🏷 ' + _esc(_t('칩 전체 해제', 'Hide all chips')) + '</button>';
    };
    window._bpChipBtnHtml = function () { return chipBtnHtml(); };
    var chipBtnSync = function () {
        document.querySelectorAll('#' + OV + ' [data-bp-chipbtn]').forEach(function (el) { var w = document.createElement('span'); w.innerHTML = chipBtnHtml(); el.replaceWith(w.firstChild); });
    };

    var ensureModal = function () {
        var ov = document.getElementById(OV);
        if (ov) return ov;
        ensureStyle();
        ov = document.createElement('div');
        ov.id = OV;
        ov.style.cssText = 'display:none; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
        ov.innerHTML = '<div id="bomplace-box" style="pointer-events:all; position:fixed; left:50%; top:6%; transform:translateX(-50%);'
            + ' width:min(1200px,96vw); height:84vh; display:flex; flex-direction:column; background:#fff; border:1px solid #a3d9e0;'
            + ' border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
            + '<div id="bomplace-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; gap:10px;'
            + ' padding:13px 18px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d; font-weight:bold; font-size:15px; cursor:grab;">'
            + '<span id="bomplace-title" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;"></span>'
            + '<span style="display:flex; gap:6px; flex-shrink:0;">'
            + '<button data-bp-act="ext-pick" id="bomplace-ext" title="' + _esc(_t('다른 프로젝트의 기구뷰어 자료 보기(보기 전용 — 저장 안 됨)', 'View another project (view only — nothing is saved)')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
            + ' color:var(--modal-icon-text); border-radius:6px; font-size:12.5px; cursor:pointer; height:28px; padding:0 10px; white-space:nowrap; font-weight:600;">📂 ' + _esc(_t('다른 프로젝트', 'Other project')) + '</button>'
            + '<button id="bomplace-max" onclick="window.bomPlacementMax()" title="' + _esc(_t('창 전체 크기 ↔ 원래 크기 (머리 줄 두 번 누르기도 됩니다)', 'Full size ↔ normal size (or double-click the header)')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
            + ' color:var(--modal-icon-text); border-radius:6px; font-size:15px; cursor:pointer; width:28px; height:28px;">⛶</button>'
            + '<button onclick="window.bomPlacementClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="flex-shrink:0; background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
            + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></span></div>'
            + '<div id="bp-ro-bar" style="display:none; flex-shrink:0; align-items:center; gap:8px; padding:6px 14px; background:#fff3cd; color:#333; border-bottom:1px solid #f0d98a; font-size:12.5px; white-space:nowrap; min-width:0;"></div>'
            + '<div id="bomplace-body" style="flex:1; min-height:0; display:flex;">'
            + '<div id="bp-left" style="width:clamp(200px, 34%, 300px); flex-shrink:0; display:flex; flex-direction:column; border-right:1px solid var(--ui-cell-line,#e3e8ee); min-height:0;"></div>'
            + '<div id="bp-right" style="flex:1; min-width:0; display:flex; flex-direction:column; min-height:0;"></div>'
            + '</div><input type="file" id="bp-file" multiple style="display:none"></div>';
        document.body.appendChild(ov);
        wire(ov);
        if (window._makeDraggable) { try { window._makeDraggable('bomplace-box', 'bomplace-drag'); } catch (e) { /* 틀 실패가 기능을 막지 않게 */ } }
        if (window._bindClickToFront) { try { window._bindClickToFront(OV); } catch (e) { /* 〃 */ } }
        return ov;
    };
    var isOpen = function () {
        var ov = document.getElementById(OV);
        return !!(ov && ov.style.display !== 'none' && !ov.classList.contains('page-parked'));
    };
    window.bomPlacementIsOpen = isOpen;
    // 지금 열린 뷰어 — '' 닫힘 · 'pcb' 회로뷰어 · 'mech' 기구뷰어(BOM·기구 부품). 창은 하나라 둘이 같이 열리지 않는다
    window.bomPlacementMode = function () { return !isOpen() ? '' : CIR() ? 'pcb' : 'mech'; };
    window._bpProjKey = function () { return projKey(); };
    // 하단 칩 화살표·사이드바 강조를 지금 열린 뷰어에 맞춘다(같은 창에서 회로 ↔ 기구로 바뀌면 창 모양은 그대로라 따로 부른다)
    var viewChips = function () {
        ['mtl-bomplace', 'mtl-pcbv'].forEach(function (id) { var c = document.getElementById(id); if (c && c._mtlRefresh) c._mtlRefresh(); });
        if (window._sbSubRefresh) try { window._sbSubRefresh(); } catch (e) { /* 강조만 */ }
    };
    // ── 🔌 부품(PARTS) 모드 ─────────────────────────────────────────
    var partBar = function (bar) {
        bar.style.display = 'flex'; bar.style.background = '#e8f4fd'; bar.style.borderBottomColor = '#b6d4ef';
        var st = bomStore(), n = st && st.rows ? level1(st).length : 0;
        var from = PART.pl.bom ? _t('SAP 에서 받은 이 부품 BOM', 'BOM fetched from SAP') + (PART.pl.bom.fetchedAt ? ' (' + String(PART.pl.bom.fetchedAt).slice(0, 10) + ')' : '')
            : PART.sub && PART.sub.own ? _t('주요부품에서 따로 받은 이 보드 BOM', 'This board\'s BOM from Parts') + (PART.sub.own.length > 9 ? ' (' + PART.sub.own.slice(0, 10) + ')' : '')
            : PART.sub ? _t('열린 프로젝트 BOM 안의 이 부품 아래 줄', 'Sub-BOM from the open project') : _t('BOM 없음', 'No BOM');
        bar.innerHTML = '<b style="flex-shrink:0;">' + (PART.mech ? '📐' : '🔌') + ' ' + _esc(_t('부품', 'Part')) + '</b><span style="flex-shrink:0;">' + _esc(PART.model) + '</span>'
            + '<span style="color:#555; overflow:hidden; text-overflow:ellipsis; min-width:0;" title="' + _esc(_t('왼쪽 목록 = 여기에 들어가는 부품(BOM 1레벨) — 고르고 도면을 눌러 핀을 찍습니다. 저장: NAS ', 'List = this board\'s BOM. Saved to NAS ') + PART.folder + partStore(PART.mech)) + '">· BOM: ' + _esc(from) + (n ? ' · ' + n + _t('종', ' items') : '') + '</span>'
            + (PART.code ? '<button data-bp-act="part-sap" style="margin-left:auto; flex-shrink:0; ' + BTN() + '" title="' + _esc(_t('SAP 에서 ' + PART.code + ' 의 BOM(설치지점 포함)을 받아 이 부품에 저장합니다 — 열린 프로젝트 BOM 은 안 바뀝니다', 'Fetch BOM of ' + PART.code + ' from SAP')) + '">🔄 ' + _esc(PART.pl.bom ? _t('SAP BOM 다시 받기', 'Refetch SAP BOM') : _t('SAP 에서 BOM 받기', 'Fetch BOM from SAP')) + '</button>' : '');
    };
    // 열린 프로젝트 BOM 에서 이 코드의 아래 줄들을 떼어 1레벨부터 다시 매긴다(다단계 조회 + 계층 정상일 때만)
    var partSubBom = function (code, unit) {   // unit = 고른 모델의 BOM 을 먼저
        var all = (window.tabData && window.tabData.bomByUnit) || {}, out = null;
        Object.keys(all).sort(function (a, b) { return (b === unit) - (a === unit); }).some(function (u) {
            var st = all[u]; if (!st || !st.rows || (window._bomHierOk && !window._bomHierOk(st))) return false;
            for (var i = 0; i < st.rows.length; i++) {
                var r = st.rows[i];
                if (String(r.IDNRK || '').trim() !== code) continue;
                var L = r._level, rows = [];
                for (var j = i + 1; j < st.rows.length && st.rows[j]._level > L; j++) rows.push(Object.assign({}, st.rows[j], { _level: st.rows[j]._level - L }));
                if (rows.length) { out = { rows: rows, material: code, hierarchyOk: true, sub: true }; return true; }
            }
            return false;
        });
        // 📍 설치지점 없는 레이아웃(/STD_MC)으로 받은 완제품 BOM 이면 부품 번호가 하나도 안 맞는다 → 주요부품 ▸ BOM 에서 이 보드만 따로 받은 것에 설치지점이 있으면 그것을(2026-12-17 실제 프로젝트)
        var loc = function (st) { return !!st && st.rows.some(function (r) { return r.EBORT; }); };
        if (!loc(out)) {
            var el = (window.tabData && window.tabData.elecBomByType) || {}, own = Object.keys(el).map(function (k) { return el[k]; }).filter(function (st) { return st && st.rows && st.rows.length && String(st.material || '').trim() === code; });
            own = own.filter(loc)[0] || (out ? null : own[0]); if (own) out = { rows: own.rows, material: code, hierarchyOk: own.hierarchyOk, sub: true, own: own.fetchedAt || '1' };
        }
        return out;
    };
    var partSapBom = async function () {
        if (!PART || !PART.code) return;
        _toast('🔄 ' + _t('SAP 에서 ' + PART.code + ' BOM 을 받는 중…', 'Fetching BOM ' + PART.code + '…'), 'info', 4000);
        try {
            var r = await fetch(BACKEND + '/sap-bom?material=' + encodeURIComponent(PART.code) + '&plant=1000&explosion=single&show_location=1&layout=' + encodeURIComponent('/KTK_LOC'));
            var j = await r.json();
            if (!j || !j.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
            var parsed = j.source === 'grid' && window._bomParseSapText ? window._bomParseSapText(j.text) : null;
            if (!parsed || !parsed.rows || !parsed.rows.length) throw new Error(_t('BOM 표를 읽지 못했습니다', 'Could not read the BOM table'));
            PART.pl.bom = { rows: parsed.rows, material: PART.code, hierarchyOk: parsed.hierarchyOk, fetchedAt: new Date().toISOString() };
            _dirty(); renderAll();
            _toast('✅ ' + _t('BOM ' + level1(PART.pl.bom).length + '종을 받아 이 부품에 저장했습니다', 'BOM saved to this part'), 'success');
        } catch (e) { _toast('⚠️ ' + _t('SAP BOM 받기 실패: ', 'SAP BOM failed: ') + e.message, 'error', 8000); }
    };
    // opts: { type, model, code, files:[{name,nasFolder,nasName,type,size}], focus }
    window.bomPlacementOpenPart = async function (opts) {
        partKeep();
        if (PART && PART.saveT) await partSaveNow();
        EXT = null;
        var mech = !!(window._pcbIsMech && window._pcbIsMech(opts.type));
        var folder = opts.folder ? opts.folder : window._elecNasFolder ? window._elecNasFolder(opts.type) : ('PARTS/' + opts.type);
        var pl = null, nm = String(opts.model || 'part').replace(/[\\/:*?"<>|]/g, '_') + '.json';
        try {
            var r = await fetch(fileUrl({ folder: folder + partStore(mech), name: nm }) + '&_cb=' + Date.now(), { cache: 'no-store' });
            if (r.ok) { var j = await r.json(); if (j && Array.isArray(j.sheets)) pl = j; }
        } catch (e) { /* 처음 여는 부품 */ }
        pl = pl || EMPTY();
        PART = { type: opts.type, model: opts.model, code: opts.code || (mech ? (/^\d{6}(?!\d)/.exec(opts.model || '') || [''])[0] : String(opts.model || '').split('_')[0].replace(/\D/g, '').slice(0, 6)), mech: mech, folder: folder, pl: pl, saveT: null };
        var me0 = PART, pfiles = (opts.files || []).slice();
        if (mech && window._dsFindPanelSpecAll) {   // NAS `PARTS/<구분>` 에 이미 있는 사양서·도면(이름에 코드·부품명이 든 것)도 자료로 — 다시 안 올리게
            var ks = [PART.code, String(opts.model || ''), String(opts.model || '').replace(/^\d{6}_/, '')].filter(function (x, i, a) { return x && a.indexOf(x) === i; });
            for (var ki = 0; ki < ks.length; ki++) {
                try { (await window._dsFindPanelSpecAll(ks[ki], folder)).slice(0, 10).forEach(function (f) { if (!pfiles.some(function (x) { return x.nasFolder === folder && x.nasName === f.name; })) pfiles.push({ name: f.name, nasFolder: folder, nasName: f.name, size: f.size || 0 }); }); } catch (e) { /* NAS 를 못 봐도 창은 연다 */ }
            }
            if (PART !== me0) return PART;   // 기다리는 사이 다른 부품을 열었다
        }
        var us = window._pcbUnitsOf ? window._pcbUnitsOf(PART.code) : [], want = opts.unit || window.mcActiveUnit || '';
        PART.unit = !us.length ? (opts.unit || '') : us.indexOf(want) >= 0 ? want : us[0];
        PART.sub = PART.code ? partSubBom(PART.code, PART.unit) : null;
        PART.proj = projKey();
        // 부품에 올린 파일 중 아직 자료가 아닌 것 → 자료로(거버·드릴 층은 한 장으로 묶는다)
        var have = {}; pl.sheets.forEach(function (s) { [s.file].concat(s.group || []).forEach(function (f) { if (f) have[fkey(f)] = 1; }); });
        var gsh = null, added = 0, focusId = '';
        pfiles.forEach(function (f0) {
            if (!f0 || !f0.nasFolder || !f0.nasName || (pl.gone || {})[f0.nasFolder + '|' + f0.nasName]) return;
            var file = { folder: f0.nasFolder, name: f0.nasName, orig: f0.name || f0.nasName, type: f0.type || '', size: f0.size || 0 };
            var kind = kindOf(file.orig, file.type);
            if (kind === 'other') return;
            if (isXyXls(file.orig) && gsh && !have[fkey(file)]) { gsh.group = gsh.group || []; gsh.group.push(file); return; }
            if (have[fkey(file)]) { pl.sheets.forEach(function (s) { if (s.file && fkey(s.file) === fkey(file) && opts.focus === file.orig) focusId = s.id; }); return; }
            if (kind === 'pcb' && !/\.(asc|zip|pcb)$/i.test(file.orig)) {
                if (gsh) { gsh.group = gsh.group || []; gsh.group.push(file); gsh.title = _t('거버 ', 'Gerber ') + (gsh.group.length + 1) + _t('층', ' layers'); if (opts.focus === file.orig) focusId = gsh.id; return; }
            }
            var sh = { id: newId(), title: String(file.orig).replace(/\.[^.]+$/, ''), cat: catGuess(file.orig, kind), kind: kind, file: file, page: 1, marks: [] };
            if (kind === 'pcb' && !/\.(asc|zip|pcb)$/i.test(file.orig)) gsh = sh;
            pl.sheets.push(sh); added++;
            if (opts.focus === file.orig) focusId = sh.id;
        });
        var was = opts.focus ? null : _vwCtx[folder + '|' + opts.model], wasS = was && was.act && pl.sheets.filter(function (s) { return s.file && fkey(s.file) === was.act; })[0];   // 👀 이 보드에서 보던 자료
        if (focusId) pl.active = focusId; else if (wasS) pl.active = wasS.id; else if (!pl.active && pl.sheets.length) pl.active = pl.sheets[0].id;
        var ov = ensureModal();
        if (!opts.keepHidden) { ov.classList.remove('page-parked'); ov.style.display = 'block'; }
        var bx = document.getElementById('bomplace-ext'); if (bx) bx.style.display = 'none';   // 다른 프로젝트 보기는 프로젝트 모드에서만
        if (!opts.keepHidden && window.bringModalToFront) { try { window.bringModalToFront(OV); } catch (e) { /* 무시 */ } }
        ST.cat = wasS ? was.cat : 'all'; ST.armed = ''; ST.armPt = null; ST.hlCode = ''; ST.jump = null; ST.panel = '';
        uhReset();
        if (added) partSaveSoon();
        renderAll();
        if (!mech && window._pcbvRemember) window._pcbvRemember(PART.proj, opts.model);
        viewChips();
        return PART;
    };
    window._bpPartState = function () { return PART; };
    // 🔁 (2026-12-15 사용자 요청 "프로젝트를 이동하면 같이 이동") — 회로 창은 부품을 따로 들고 있어 프로젝트를 바꿔도 앞 프로젝트의 보드가 남아 있었다.
    //    같은 보드가 새 프로젝트에도 있으면 그 보드(BOM 만 새 프로젝트 것) → 같은 구분의 보드 → 첫 보드. 하나도 없으면 닫는다.
    var projKey = function () { return String(window.currentDriveFileId || (window.projectMeta && (window.projectMeta.프로젝트코드 || window.projectMeta.프로젝트명)) || ''); };
    var partFollow = async function () {
        if (!PART || PART.proj === projKey() || !window.pcbViewerBoards) return;
        var me = PART, key = projKey(), ls = await window.pcbViewerBoards(PART.mech);
        if (PART !== me || key !== projKey()) return;   // 그 사이 사람이 다른 것을 열었거나 또 바꿨다(뒤의 호출이 맡는다)
        var ov = document.getElementById(OV), hidden = !ov || ov.style.display === 'none' || ov.classList.contains('page-parked');
        var uu = partUnits(), un = uu.indexOf(me.unit) >= 0 ? me.unit : uu.indexOf(window.mcActiveUnit) >= 0 ? window.mcActiveUnit : uu[0] || '', inU = partBoardsIn(ls, un); if (inU.length) ls = inU;
        var to = ls.filter(function (x) { return x.open.model === me.model || (me.code && x.open.code === me.code); })[0] || ls.filter(function (x) { return x.open.type === me.type; })[0] || ls[0];
        var nm0 = viewName();
        if (!to) { window.bomPlacementClose(); if (!hidden) _toast(_t('이 프로젝트에 등록한 부품이 없어 ' + nm0 + '를 닫았습니다', 'No parts in this project — viewer closed'), 'info', 4000); return; }
        await window.bomPlacementOpenPart(Object.assign({ keepHidden: hidden, unit: un }, to.open));
    };
    (function () {
        var prev = window.populateTabData, tm = null; if (typeof prev !== 'function') return;
        window.populateTabData = function () {
            var r = prev.apply(this, arguments);
            if (PART) { clearTimeout(tm); tm = setTimeout(function () { partFollow().catch(function (e) { _toast('⚠️ ' + ((e && e.message) || e), 'warning'); }); }, 250); }
            return r;
        };
    })();
    window.bomPlacementOpen = function () {
        partKeep();
        if (PART) { if (PART.saveT) partSaveNow(); PART = null; ST.cat = 'all'; var bx0 = document.getElementById('bomplace-ext'); if (bx0) bx0.style.display = ''; }
        var ov = ensureModal();
        ov.classList.remove('page-parked');
        ov.style.display = 'block';
        if (window.bringModalToFront) { try { window.bringModalToFront(OV); } catch (e) { /* 무시 */ } }
        uhReset();
        renderAll();
        viewChips();
    };
    // ⛶ [2026-12-04 사용자 요청 "모달 크기를 전체로 보고 다시 원래 크기로 왔다 갔다"] — 원래 자리·크기를 기억했다가 되돌린다.
    var _maxPrev = null;
    window.bomPlacementMax = function () {
        var box = document.getElementById('bomplace-box'), b = document.getElementById('bomplace-max');
        if (!box) return;
        var K = ['left', 'top', 'width', 'height', 'transform', 'right', 'bottom'];
        if (!_maxPrev) {
            _maxPrev = {}; K.forEach(function (k) { _maxPrev[k] = box.style[k]; });
            var bot = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--mt-reserve'), 10) || 0;
            box.style.left = '8px'; box.style.top = '8px'; box.style.right = ''; box.style.bottom = ''; box.style.transform = 'none';
            box.style.width = 'calc(100vw - 16px)'; box.style.height = 'calc(100vh - ' + (16 + bot) + 'px)';
            // ⚠️ 저장하면 프로젝트 탭 줄이 바뀌고, js/19 의 '붙은 넓은 창 다시 붙이기' 가 이 창을 원래 크기로 되돌렸다(사용자 신고)
            //    — 전체 크기인 동안은 '붙은 창' 이 아니라고 알린다
            _maxPrev._dock = box.dataset.fitDocked || ''; box.dataset.fitDocked = '0';
            if (window._modalDockSync) window._modalDockSync();
            if (b) { b.textContent = '❐'; b.title = _t('원래 크기로', 'Restore size'); }
        } else {
            K.forEach(function (k) { box.style[k] = _maxPrev[k]; });
            if (_maxPrev._dock) box.dataset.fitDocked = _maxPrev._dock; else delete box.dataset.fitDocked;
            _maxPrev = null;
            if (window._modalDockSync) window._modalDockSync();
            if (b) { b.textContent = '⛶'; b.title = _t('창 전체 크기 ↔ 원래 크기 (머리 줄 두 번 누르기도 됩니다)', 'Full size ↔ normal size'); }
        }
        if (window.bringModalToFront) { try { window.bringModalToFront(OV); } catch (e) { /* 무시 */ } }
    };
    window.bomPlacementIsMax = function () { return !!_maxPrev; };
    window.bomPlacementClose = function () {
        partKeep();
        var ov = document.getElementById(OV);
        if (ov) ov.style.display = 'none';
        ST.armed = ''; ST.armPt = null;
        if (EXT) { EXT = null; ST.cat = 'all'; }   // 다시 열면 늘 내 프로젝트
        if (PART) { if (PART.saveT) partSaveNow(); PART = null; ST.cat = 'all'; var bx = document.getElementById('bomplace-ext'); if (bx) bx.style.display = ''; }
    };

    // ── 👁 다른 프로젝트 보기(보기 전용) ─────────────────────────────
    var roBlock = function () { _toast('👁 ' + _t('보기 전용입니다 — 다른 프로젝트 자료는 바꾸거나 올릴 수 없습니다. [← 내 프로젝트로]를 누르세요.', 'View only — cannot change another project. Press [← My project].'), 'warning', 3500); };
    var extBar = function () {
        var bar = document.getElementById('bp-ro-bar');
        if (!bar) return;
        if (PART) { partBar(bar); return; }
        if (!EXT) { bar.style.display = 'none'; bar.innerHTML = ''; return; }
        bar.style.display = 'flex';
        var units = EXT.units.length > 1 ? '<select data-bp-extunit style="' + (window._uiSelectStyle ? window._uiSelectStyle(true) : '') + '">' + EXT.units.map(function (x) {
            var n = (((EXT.td.bomPlacementByUnit || {})[x] || {}).sheets || []).length;
            return '<option value="' + _esc(x) + '"' + (x === EXT.unit ? ' selected' : '') + '>' + _esc(x || _t('(모델 없음)', '(no model)')) + ' · ' + n + _t('개', '') + '</option>';
        }).join('') + '</select>' : '';
        bar.innerHTML = '<b style="flex-shrink:0;">👁 ' + _esc(_t('보기 전용', 'View only')) + '</b>' + units
            + (EXT.units.length > 1 ? '' : (EXT.unit ? '<span style="flex-shrink:0;">' + _esc(EXT.unit) + '</span>' : ''))
            + '<span title="' + _esc(_t('다른 프로젝트 자료는 읽기만 합니다 — 여기서 바꾼 것은 저장되지 않고, 올리기·삭제·핀 찍기는 막혀 있습니다.', 'Read only — nothing here is saved; upload, delete and pin placing are blocked.')) + '" style="color:#7a5d00; overflow:hidden; text-overflow:ellipsis; min-width:0;">' + _esc(_t('바꿔도 저장되지 않습니다', 'Changes are not saved')) + '</span>'
            + '<button data-bp-act="ext-back" style="margin-left:auto; flex-shrink:0; ' + BTN() + '">← ' + _esc(_t('내 프로젝트로', 'My project')) + '</button>';
    };
    var extReset = function () { ST.armed = ''; ST.armPt = null; ST.hlCode = ''; ST.jump = null; ST.chipPick = null; ST.cat = 'all'; ST.panel = ''; ST.meas.on = false; ST.meas.a = null; ST.meas.b = null; };
    var extEnd = function () { EXT = null; extReset(); extPickClose(); uhReset(); renderAll(); };
    var extSetUnit = function (u) { if (!EXT) return; EXT.unit = u; extReset(); renderAll(); };
    // 제목의 모델 버튼 — 내 프로젝트면 BOM 헤더와 같은 `_unitPickDropdown`(mcSwitchUnit), 보기 전용이면 그 프로젝트 모델 목록
    var unitPick = function (btn, ev) {
        var raise = function () { var p = document.getElementById('pick-dd-pop'); if (p) p.style.zIndex = '100001'; };
        if (EXT) {
            if (!window._pickDropdown) return;
            var items = EXT.units.map(function (x) {
                var n = (((EXT.td.bomPlacementByUnit || {})[x] || {}).sheets || []).length;
                return { id: x, label: x || _t('(모델 없음)', '(no model)'), sub: n + _t('개', '') };
            });
            window._pickDropdown(ev, btn, items, EXT.unit, function (x) { if (x !== EXT.unit) extSetUnit(x); });
            raise(); return;
        }
        if (!window._unitPickDropdown) return;
        window._unitPickDropdown(ev, btn, function () {
            extReset();
            if (typeof window.bomRender === 'function') window.bomRender(); else renderAll();
            uhReset(); renderAll();
        });
        raise();
    };
    // 🔽 모델(MVD·TVD·TPR) 먼저 → 그 모델의 보드(2026-12-15 사용자 요청). 어느 모델에도 안 든 후보 부품은 모든 모델에 보인다
    var partBoardsIn = function (ls, u) { return u ? ls.filter(function (x) { return !(x.units || []).length || x.units.indexOf(u) >= 0; }) : ls; };
    var partUnits = function () { return window.getMcUnits ? window.getMcUnits() : []; };
    var partUnitPick = async function (btn) {
        if (!PART || !window._pickDropdown || !window.pcbViewerBoards) return;
        var ls = await window.pcbViewerBoards(PART.mech), ms = (window.tabData && window.tabData.projectModels) || [];
        var items = partUnits().map(function (u) { var m = ms.filter(function (x) { return x && x.unitId === u; })[0] || {}; return { id: u, label: u, sub: (m['KTK모델명'] || m['고객모델명'] || '') + ' · ' + (PART.mech ? _t('부품 ', 'parts ') : _t('보드 ', 'boards ')) + partBoardsIn(ls, u).length }; });
        btn = document.querySelector('#bomplace-title [data-bp-act="part-unit"]') || btn;
        window._pickDropdown(null, btn, items, PART.unit || null, async function (u) {
            if (!PART) return;
            var mine = partBoardsIn(ls, u), keep = mine.filter(function (x) { return x.open.model === PART.model || (PART.code && x.open.code === PART.code); })[0];
            var to = keep || mine.filter(function (x) { return x.open.type === PART.type; })[0] || mine[0];
            if (!to) { _toast(_t(u + ' 에 등록한 부품이 없습니다', 'No parts for ' + u), 'info'); return; }
            if (keep) { PART.unit = u; PART.sub = PART.code ? partSubBom(PART.code, u) : null; renderAll(); } else await window.bomPlacementOpenPart(Object.assign({ unit: u }, to.open));
            if (mine.length > 1) setTimeout(function () { partPick(); }, 60);   // 이어서 그 모델의 보드를 고른다
        });
        var p = document.getElementById('pick-dd-pop'); if (p) p.style.zIndex = '100001';
    };
    // 🔽 회로 창 제목 — 이 프로젝트의 다른 보드로(js/115 pcbViewerBoards)
    var partPick = async function (btn) {
        if (!PART || !window._pickDropdown || !window.pcbViewerBoards) return;
        var ls = partBoardsIn(await window.pcbViewerBoards(PART.mech), PART.unit), cur = ls.filter(function (x) { return x.open.model === PART.model || (PART.code && x.open.code === PART.code); })[0];
        if (!ls.length) { _toast(_t('이 프로젝트에 등록한 부품이 없습니다 — 주요부품 비교표에서 추가하세요', 'No parts registered in this project'), 'info', 4000); return; }   // 목록엔 이 프로젝트 것만(2026-12-15 사용자 요청)
        btn = document.querySelector('#bomplace-title [data-bp-act="part-pick"]') || btn;
        window._pickDropdown(null, btn, ls, cur ? cur.id : null, function (id) { var x = ls.filter(function (y) { return y.id === id; })[0]; if (x && x !== cur && x.open) window.bomPlacementOpenPart(Object.assign({ unit: PART && PART.unit }, x.open)); });
        var p = document.getElementById('pick-dd-pop'); if (p) p.style.zIndex = '100001';
    };
    var extPickClose = function () { var p = document.getElementById('bp-ext-pop'); if (p) p.remove(); };
    var extOpen = async function (p) {
        extPickClose();
        _toast(_t('불러오는 중… ', 'Loading… ') + (p.file_name || ''), 'info', 2000);
        var td;
        try {
            var res = await gapi.client.drive.files.get({ fileId: p.drive_file_id, alt: 'media', supportsAllDrives: true });
            var dd = res && (res.result || (typeof res.body === 'string' ? JSON.parse(res.body) : null));
            td = (dd && dd.tabData) || null;
        } catch (e) { td = null; _toast('⚠️ ' + _t('그 프로젝트 파일을 읽지 못했습니다: ', 'Could not read that project: ') + (e && (e.message || (e.result && e.result.error && e.result.error.message)) || e), 'error', 6000); return; }
        if (!td) { _toast('⚠️ ' + _t('그 프로젝트 파일이 비어 있습니다.', 'That project file is empty.'), 'error'); return; }
        var bp = td.bomPlacementByUnit || {};
        var units = Object.keys(bp).filter(function (k) { return (bp[k].sheets || []).length; });
        if (!units.length) { _toast('👁 ' + _t('그 프로젝트에는 기구뷰어 자료가 없습니다.', 'No placement material in that project.'), 'warning', 3500); return; }
        // 모델 순서는 그 프로젝트의 모델 목록(mcUnits) 순서대로
        var order = (td.mcUnits || []).slice();
        units.sort(function (a, b) { var ia = order.indexOf(a), ib = order.indexOf(b); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); });
        var name = String(p.file_name || '').replace(/\.json$/i, '') || _t('다른 프로젝트', 'Other project');
        EXT = { fileId: p.drive_file_id, name: name, unit: units[0], units: units, td: td, scratch: {} };
        extReset();
        renderAll();
        _toast('👁 ' + name + ' — ' + _t('보기 전용으로 열었습니다.', 'opened view-only.'), 'success', 2500);
    };
    // 📐 [2026-12-08 사용자 요청 "도면이 등록된 프로젝트만"] NAS `DOCUMENT/<프로젝트>/BOM 부품배치` 에 자료 파일이 있는 프로젝트만.
    //    ⚠️ /doc/list 는 없는 폴더를 **만들어 버린다**(_docstore_dir) — 그래서 위에서부터 **있는 폴더만** 내려간다:
    //    DOCUMENT 목록 → 그 안 프로젝트 폴더 목록(하위에 'BOM 부품배치' 가 있는 것만) → 그 폴더 파일 수(캐시 파일은 안 셈).
    //    결과는 10분 기억(창을 열 때마다 NAS 를 훑지 않게).
    var _avail = { at: 0, map: null, busy: null };
    var extScanAvail = function () {
        if (_avail.map && Date.now() - _avail.at < 10 * 60 * 1000) return Promise.resolve(_avail.map);
        if (_avail.busy) return _avail.busy;
        var ls = function (folder) {
            return fetch(BACKEND + '/doc/list?folder=' + encodeURIComponent(folder), { cache: 'no-store' })
                .then(function (r) { return r.json(); }).catch(function () { return null; });
        };
        _avail.busy = (async function () {
            var top = await ls('DOCUMENT');
            if (!top || !top.ok) throw new Error((top && top.error) || _t('NAS 문서 폴더를 읽지 못했습니다', 'Could not read the NAS document folder'));
            var projs = (top.dirs || []).map(function (d) { return d.name; }), map = {}, i = 0;
            var one = async function (pn) {
                var r1 = await ls('DOCUMENT/' + pn);
                if (!r1 || !r1.ok || !(r1.dirs || []).some(function (d) { return d.name === P.folder; })) return;
                var r2 = await ls('DOCUMENT/' + pn + '/' + P.folder);
                var n = ((r2 && r2.files) || []).filter(function (f) { return !/\.(mesh\.gz|dwgview\.txt|padsview\.txt)$/i.test(f.name); }).length;
                if (n) map[pn] = n;
            };
            var worker = async function () { while (i < projs.length) { var pn = projs[i++]; try { await one(pn); } catch (e) { /* 그 폴더만 건너뜀 */ } } };
            await Promise.all([worker(), worker(), worker(), worker()]);
            _avail.map = map; _avail.at = Date.now();
            return map;
        })().finally(function () { _avail.busy = null; });
        return _avail.busy;
    };
    var projFolderOf = function (p) {
        var raw = String((p && p.file_name) || '').replace(/\.json$/i, '');
        return (typeof _dsSafeFolderSeg === 'function') ? _dsSafeFolderSeg(raw) : raw;
    };
    var extPick = async function () {
        extPickClose();
        var btn = document.getElementById('bomplace-ext');
        _toast(_t('기구뷰어 자료가 있는 프로젝트를 찾는 중…', 'Finding projects with placement material…'), 'info', 1500);
        var list = window._loadProjectIndexForModal ? await window._loadProjectIndexForModal() : [];
        var cur = window.currentDriveFileId || '';
        var avail;
        try { avail = await extScanAvail(); } catch (e) { _toast('⚠️ ' + (e && e.message || e), 'error', 6000); return; }
        list = (list || []).filter(function (p) { return p && p.drive_file_id && p.drive_file_id !== cur && (!EXT || p.drive_file_id !== EXT.fileId) && avail[projFolderOf(p)]; });
        list.forEach(function (p) { p._bpN = avail[projFolderOf(p)]; });
        var pop = document.createElement('div');
        pop.id = 'bp-ext-pop'; pop.className = 'row-action-popup';
        var r = btn ? btn.getBoundingClientRect() : { left: 200, bottom: 80, right: 500 };
        pop.style.cssText = 'display:block; position:fixed; z-index:99999; top:' + (r.bottom + 4) + 'px; left:' + Math.max(8, r.right - 380) + 'px; width:380px; max-height:60vh; overflow:auto;';
        var row = function (p, i) {
            var sub = [p.customer, p.model, p.assignee].filter(Boolean).join(' · ') + (p._bpN ? (' · 📐 ' + _t('자료 ', 'files ') + p._bpN) : '');
            return '<div data-bp-ext-i="' + i + '" style="padding:7px 10px; cursor:pointer; border-radius:4px; font-size:12.5px;" onmouseover="this.style.background=\'#f1f3f5\'" onmouseout="this.style.background=\'transparent\'">'
                + '<div style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + _esc(String(p.file_name || '').replace(/\.json$/i, '')) + '</div>'
                + (sub ? '<div style="color:#888; font-size:11.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + _esc(sub) + '</div>' : '') + '</div>';
        };
        var draw = function (q) {
            var box = pop.querySelector('[data-bp-ext-list]');
            var shown = list.map(function (p, i) { return { p: p, i: i }; }).filter(function (o) {
                if (!q) return true;
                var hay = [o.p.file_name, o.p.customer, o.p.model, o.p.assignee, o.p.team].join(' ');
                return (window._searchMatchAll && window._searchTokens) ? window._searchMatchAll(hay, window._searchTokens(q)) : hay.toLowerCase().indexOf(q.toLowerCase()) >= 0;
            });
            box.innerHTML = shown.length ? shown.map(function (o) { return row(o.p, o.i); }).join('') : '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(list.length ? _t('일치하는 프로젝트 없음', 'No matching project') : _t('기구뷰어 자료(도면)가 등록된 다른 프로젝트가 없습니다', 'No other project has placement material')) + '</div>';
        };
        pop.innerHTML = '<div style="padding:4px 4px 6px; font-size:12px; color:#555;">👁 ' + _esc(_t('기구뷰어 자료(도면)가 등록된 프로젝트 ' + list.length + '곳 — 보기 전용(저장·변경 안 됨)', list.length + ' projects with placement material — view only')) + '</div>'
            + '<input data-bp-ext-q placeholder="' + _esc(_t('프로젝트·고객·모델·담당자', 'project, customer, model, owner')) + '" style="width:100%; box-sizing:border-box; margin-bottom:4px; ' + (window._uiInputStyle ? window._uiInputStyle() : 'padding:4px 8px;') + '">'
            + '<div data-bp-ext-list></div>';
        document.body.appendChild(pop);
        draw('');
        var q = pop.querySelector('[data-bp-ext-q]');
        q.addEventListener('input', function () { draw(q.value.trim()); });
        setTimeout(function () { try { q.focus(); } catch (e) { /* 무시 */ } }, 0);
        pop.addEventListener('click', function (ev) {
            var it = ev.target.closest('[data-bp-ext-i]');
            if (it) extOpen(list[+it.getAttribute('data-bp-ext-i')]);
        });
    };
    document.addEventListener('mousedown', function (e) {
        var p = document.getElementById('bp-ext-pop');
        if (p && !p.contains(e.target) && !(e.target.closest && e.target.closest('[data-bp-act="ext-pick"]'))) p.remove();
    }, true);

    // ── 그리기 ───────────────────────────────────────────────────────
    var renderAll = function () {
        if (!document.getElementById(OV)) return;
        if (window._bdMechTick && !PART && !EXT) window._bdMechTick();   // 🔌 회로뷰어에서 만든 보드 3D(js/144)
        var st = bomStore(), u = unitOf();
        var tEl = document.getElementById('bomplace-title');
        // 🔽 [2026-12-09 사용자 요청 "전체 화면에서도 도면 교체 — 드롭다운 상속"] 모델은 BOM 헤더와 같은 고르기 버튼(js/19b)
        if (tEl) {
            var _uList = EXT ? EXT.units : (window.getMcUnits ? window.getMcUnits() : []);
            var _uHtml = '';
            if (u && _uList.length > 1) _uHtml = ' — <button type="button" class="unit-cycle-btn" data-bp-act="unit-pick" title="' + _esc(_t('모델(제품구분자) 바꾸기 — 그 모델의 도면을 봅니다', 'Change model — view its drawings')) + '" style="vertical-align:middle;">' + _esc(u) + ' ▾</button>';
            else if (u) _uHtml = ' — ' + _esc(u);
            if (PART) { tEl.innerHTML = (PART.mech ? '📐 ' : '🔌 ') + _esc(viewName()) + ' — ' + (partUnits().length > 1 ? '<button type="button" class="unit-cycle-btn" data-bp-act="part-unit" title="' + _esc(_t('모델 고르기 — 그 모델에 쓰는 것만 보입니다', 'Choose model — only its parts are listed')) + '" style="vertical-align:middle;">' + _esc(PART.unit || _t('모델 미정', 'No model')) + ' ▾</button> ' : '') + '<button type="button" class="unit-cycle-btn" data-bp-act="part-pick" title="' + _esc(PART.mech ? _t('다른 부품 보기 — 비교표에 고른 기구·기타 부품', 'Open another part') : _t('다른 보드 보기 — AD BD · CONV · TOUCH CTRL · LED PCBA · POWER · BOM 의 다른 보드', 'Open another board')) + '" style="vertical-align:middle; max-width:420px; overflow:hidden; text-overflow:ellipsis;">' + _esc(PART.model) + ' ▾</button>' + (st && st.material ? ' · BOM ' + _esc(st.material) : ''); }
            else tEl.innerHTML = '🧩 ' + _esc(_t('기구뷰어', 'Mechanical viewer')) + (EXT ? ' — 👁 ' + _esc(EXT.name) : '') + _uHtml + (st && st.material ? ' · ' + _esc(st.material) : '');
        }
        extBar();
        renderLeft(); renderRight();
    };

    var renderLeft = function () {
        var el = document.getElementById('bp-left');
        if (!el) return;
        var st = bomStore(), d = data(), items = level1(st), pm = placedMap(d);
        // ◀ [2026-12-07 사용자 요청 "접었다 폈다"] 접으면 좁은 띠 하나 — 누르면 다시 펼친다
        if (PART && PART.mech && !items.length) { el.style.display = 'none'; el.innerHTML = ''; ST._fpass = null; return; }   // 하위 BOM 이 없는 단품 — 도면을 넓게(SAP 에서 BOM 을 받으면 나타난다)
        el.style.display = 'flex';
        el.style.width = ST.leftFold ? '30px' : 'clamp(200px, 34%, 300px)';
        if (ST.leftFold) {
            el.innerHTML = '<button data-bp-act="left-fold" title="' + _esc(_t('부품 목록 펼치기', 'Show the part list')) + '" style="flex:1; border:none; background:var(--ui-zebra,#f6f8fa); cursor:pointer; color:var(--ui-accent,#00707d); font-size:12px; font-weight:600; writing-mode:vertical-rl; letter-spacing:2px; padding:10px 0;">▶ ' + _esc(_t('부품 목록', 'Parts')) + ' ' + items.length + '</button>';
            return;
        }
        if (!items.length) {
            el.innerHTML = '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">'
                + _esc(_t('BOM 1레벨 부품이 없습니다.\nBOM 페이지에서 🔄 SAP 조회를 먼저 하세요.', 'No level-1 BOM items. Fetch the BOM first.')).replace(/\n/g, '<br>')
                + '<div style="margin-top:10px;"><button data-bp-act="check" style="' + BTN('accent') + '">🩺 ' + _esc(_t('BOM 점검', 'Check BOM')) + '</button></div></div>';
            return;
        }
        var cnt = { done: 0, part: 0, miss: 0, skip: 0 };
        items.forEach(function (it) { cnt[statusOf(it, pm, d)]++; });
        var packN = items.filter(function (it) { return it.pack; }).length;
        var grpList = [], grpN = {};
        items.forEach(function (it) { var g = it.grp; if (!g) return; if (!grpN[g.key]) { grpN[g.key] = 0; grpList.push(g); } grpN[g.key]++; });
        var packMiss = items.filter(function (it) { return it.pack && statusOf(it, pm, d) === 'miss'; }).length;
        var target = items.length - cnt.skip, pct = target ? Math.round(cnt.done / target * 100) : 100;
        var multiN = items.filter(function (it) { return needOf(it) > 1; }).length;
        // 목록·도면 칩이 같이 쓰는 통과 표(코드 → true). 거르기가 없으면 null
        ST._fpass = null;
        if (filterOn()) { ST._fpass = {}; items.forEach(function (it) { if (filterPass(it, statusOf(it, pm, d))) ST._fpass[it.code] = true; }); }
        var FTIP = _t(' — 누르면 보이고 다시 누르면 꺼짐 · 여러 개 같이 고를 수 있음(상태끼리·그룹끼리는 "또는", 상태·그룹·수량 사이는 "그리고") · 도면 칩도 같이 걸러짐', ' — click to toggle; combine several');
        var fl = function (k, ic, label, n, tip, gc) {
            var on = k === 'all' ? !filterOn() : !!ST.filters[k];
            // 그룹 칩은 제 색 — 켜지면 그 색으로 채우고, 꺼지면 그 색 테두리·글자
            var gst = gc ? (on ? 'background:' + gc + ' !important; border-color:' + gc + ' !important; color:#fff !important;' : 'border-color:' + gc + ' !important; color:' + gc + ' !important;') : '';
            return '<button data-bp-filter="' + _esc(k) + '" title="' + _esc((tip || label) + (k === 'all' ? _t(' — 거르기 모두 풀기', ' — clear filters') : FTIP)) + '" style="' + PILL(on) + gst + '">' + ic + ' ' + _esc(label) + (n != null ? ' ' + n : '') + '</button>';
        };
        var h = '<div style="padding:8px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); font-size:12px; flex-shrink:0;">'
            + '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">'
            + '<b style="color:var(--ui-accent,#00707d);">' + _esc(_t('1레벨 ' + items.length + '종 · 위치 확인 ', items.length + ' level-1 · placed ')) + pct + '%</b>'
            + '<span style="display:flex; gap:4px;">'
            + '<button data-bp-act="check" title="' + _esc(_t('BOM 이 잘 등록됐는지·누락이 없는지 점검', 'Check BOM registration and missing items')) + '" style="' + BTN('accent') + '">🩺 ' + _esc(_t('점검', 'Check')) + '</button>'
            + '<button data-bp-act="left-fold" title="' + _esc(_t('부품 목록 접기 (도면을 넓게)', 'Collapse the list')) + '" style="' + BTN() + '">◀</button></span></div>'
            + '<div style="height:6px; background:#eef1f4; border-radius:3px; overflow:hidden; margin-bottom:6px;"><div style="height:100%; width:' + pct + '%; background:' + (pct === 100 ? '#2b8a3e' : 'var(--ui-accent,#00707d)') + ';"></div></div>'
            + '<div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">'
            + fl('all', '☰', _t('전체', 'All'), items.length) + fl('miss', '○', _t('누락', 'Missing'), cnt.miss, _t('아직 하나도 안 찍은 부품', 'Not placed')) + fl('part', '◐', _t('일부', 'Partial'), cnt.part, _t('수량 중 일부만 찍은 부품', 'Partly placed')) + fl('done', '✓', _t('완료', 'Done'), cnt.done, _t('수량만큼 다 찍은 부품', 'Fully placed'))
            + (cnt.skip ? fl('skip', '⊘', _t('제외', 'Excluded'), cnt.skip, _t('배치 불필요로 뺀 부품', 'Excluded')) : '')
            + (multiN ? fl('multi', '🔢', _t('수량 2개↑', 'Qty 2+'), multiN, _t('BOM 수량이 2개 이상인 부품', 'BOM qty 2 or more')) : '')
            + grpList.map(function (g) { return fl(g.key, g.ic, _t(g.ko, g.en), grpN[g.key], _t('BOM 자재그룹 ', 'BOM group ') + g.ko + _t(' 부품', ' items'), g.c); }).join('')
            // 🏷 칩 전체 해제/전체 보기는 도면·3D 도구 줄에만(2026-12-07 사용자 결정 "도면 쪽에 있으니 이쪽은 삭제")
            + ((cnt.miss + cnt.part) ? '<button data-bp-act="next" title="' + _esc(_t('다음 누락 부품을 찍을 준비', 'Arm the next missing item')) + '" style="' + BTN('danger') + '">▶ ' + _esc(_t('다음 누락', 'Next missing')) + '</button>' : '')
            + '</div>'
            + '<div style="display:flex; gap:4px; align-items:center; margin-top:5px;">'
            + '<span style="color:#555; font-size:11px;">⇅ ' + _esc(_t('정렬', 'Sort')) + '</span>'
            + '<select data-bp-sort title="' + _esc(_t('목록 정렬 기준 (이 PC 에 기억)', 'Sort the list by')) + '" style="' + (window._uiSelectStyle ? window._uiSelectStyle(!!ST.sort.k) : '') + ' max-width:150px;">'
            + BP_SORT_KEYS.map(function (o) { return '<option value="' + o.k + '"' + (o.k === ST.sort.k ? ' selected' : '') + '>' + _esc(_t(o.ko, o.en)) + '</option>'; }).join('') + '</select>'
            + '<button data-bp-act="sort-dir" title="' + _esc(ST.sort.asc ? _t('오름차순 — 누르면 내림차순', 'Ascending — click for descending') : _t('내림차순 — 누르면 오름차순', 'Descending — click for ascending')) + '" style="' + BTN() + '">' + (ST.sort.asc ? '▲ ' + _esc(_t('오름', 'Asc')) : '▼ ' + _esc(_t('내림', 'Desc'))) + '</button>'
            + '</div>'
            + (packMiss ? '<div style="margin-top:4px; color:#8a6d3b; font-size:11px;">' + _esc(_t('📦 누락 ' + cnt.miss + '개 중 포장자재 ' + packMiss + '개', packMiss + ' of ' + cnt.miss + ' missing are packing')) + '</div>' : '')
            + (cnt.skip ? '<div style="margin-top:4px; color:#888; font-size:11px;">' + _esc(_t('⊘ 배치 불필요로 뺀 부품 ' + cnt.skip + '개', cnt.skip + ' excluded')) + '</div>' : '')
            + '</div><div id="bp-list" style="flex:1; min-height:0; overflow-y:auto;">';
        var icon = { done: '✓', part: '◐', miss: '○', skip: '⊘' };
        var shown = 0;
        sortItems(items, pm, d).forEach(function (it) {
            var s = statusOf(it, pm, d);
            if (!filterPass(it, s)) return;
            shown++;
            var have = pm[it.code] || 0;
            h += '<div class="bp-item st-' + s + (ST.armed === it.code ? ' armed' : '') + (ST.jump && ST.jump.code === it.code ? ' jumped' : '') + '"'
                + ' data-bp-item="' + _esc(it.code) + '" title="' + _esc(tipOf(it, have) + '\n\n' + (ST.chipPick ? _t('누르면 이 코드 칩을 켜고 끔 · 코드를 누르면 BOM 행으로', 'Click to show/hide this chip · click the code to jump to the BOM row') : _t('누르면 도면에 찍을 준비 · 코드를 누르면 BOM 행으로', 'Click to place · click the code to jump to the BOM row'))) + '">'
                + '<span class="bp-st">' + icon[s] + '</span>'
                + (ST.chipPick ? '<span class="bp-eye' + (ST.chipPick[it.code] ? ' on' : '') + '" title="' + _esc(ST.chipPick[it.code] ? _t('칩 보임 — 누르면 끔', 'Chip shown — click to hide') : _t('칩 꺼짐 — 누르면 켬', 'Chip hidden — click to show')) + '">' + (ST.chipPick[it.code] ? '🏷' : '·') + '</span>' : '')
                + '<span class="bp-code" data-bp-code="' + _esc(it.code) + '">' + _esc(it.code) + '</span>'
                + grpTagHtml(it.grp)
                + '<span class="bp-desc">' + _esc(it.desc) + '</span>'
                + '<span class="bp-cnt">' + have + '/' + needOf(it) + (countable(it) ? '' : ' ' + _esc(it.unit)) + '</span>'
                + '<a class="bp-skip" data-bp-skip="' + _esc(it.code) + '" title="' + _esc(s === 'skip' && !d.skip[it.code] ? _t('설치지점이 없는 자재(접착제·라벨 등) — 자동으로 뺌', 'No install point — excluded automatically') : s === 'skip' ? _t('배치 대상으로 되돌리기', 'Include again') : _t('배치 불필요(누락 점검에서 뺌 — 소모품·포장재 등)', 'Exclude from placement check')) + '">' + (s === 'skip' ? '↺' : '⊘') + '</a>'
                + '</div>';
        });
        if (!shown) h += '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('해당하는 부품이 없습니다.', 'Nothing here.')) + '</div>';
        h += '</div>';
        var keep = document.getElementById('bp-list');
        var top = keep ? keep.scrollTop : 0;
        el.innerHTML = h;
        var nl = document.getElementById('bp-list');
        if (nl) nl.scrollTop = top;
        if (_p3d && _p3d.mount) p3dNeedTags();
    };

    var toolbarHtml = function (d, sh) {
        // 🗂 분류 칩 — 누르면 그 분류 자료만 보이고, ＋ 자료·Ctrl+V·끌어놓기가 그 분류로 등록된다
        var cc = { all: d.sheets.length };
        d.sheets.forEach(function (s) {
            // 📏 2D 분류가 생기기 전에 '도면'·'3D' 로 올린 DWG·DXF 는 한 번만 2D 로 옮긴다(_c2d — 그 뒤 사람이 바꾼 분류는 그대로)
            if (CIR()) {   // 회로 분류가 생기기 전에 올린 자료는 한 번만 옮긴다(_cc — 그 뒤 사람이 바꾼 분류는 그대로)
                if (!s._cc) { s._cc = 1; if (!P.catsPcb.some(function (c) { return c.k === s.cat; }) || s.cat === 'model3d') s.cat = pcbCatOf((s.file && (s.file.orig || s.file.name)) || s.title, s.file && /\.(dwg|dxf|pcb)$/i.test(s.file.name || '') ? kindOf(s.file.name) : s.kind); }
            } else if (!s._c2d && (s.kind === 'dwg' || s.kind === 'dxf' || (s.file && /\.(dwg|dxf|pcb)$/i.test(s.file.name || '')))) {
                s._c2d = 1; if (s.cat === 'drawing' || s.cat === 'model3d' || !s.cat) s.cat = 'cad2d';
            }
            var c = s.cat || 'etc'; cc[c] = (cc[c] || 0) + 1;
            if (c !== 'model3d' && inCat(s, 'model3d')) cc.model3d = (cc.model3d || 0) + 1;
        });
        var h = '<div style="flex-shrink:0; display:flex; flex-wrap:wrap; gap:4px; align-items:center; padding:8px 10px 4px;">'
            + '<button data-bp-cat-f="all" style="' + PILL(ST.cat === 'all') + '">' + _esc(_t('전체', 'All')) + ' ' + cc.all + '</button>'
            + catsOf().map(function (c) {
                return '<button data-bp-cat-f="' + c.k + '" title="' + _esc(CIR() && c.k === 'model3d' ? _t('ARTWORK·거버에서 만든 3D 와 올린 STEP 보기', '3D built from artwork/gerber, and uploaded STEP') : _t(c.ko + ' 자료만 보기 — 이 상태에서 올리면 ' + c.ko + '(으)로 등록', 'Show ' + c.en + ' only — uploads go to ' + c.en)) + '" style="' + PILL(ST.cat === c.k) + '">'
                    + c.ic + ' ' + _esc(_t(c.ko, c.en)) + (cc[c.k] ? ' ' + cc[c.k] : '') + '</button>';
            }).join('') + (CIR() && window.pcb3dLibOpen ? '<button data-bp-act="p3-lib" title="' + _esc(_t('팀에 등록된 부품 3D 찾기·돌려 보기 — 품번·제조사·자재코드로', 'Find and view registered part 3D models')) + '" style="' + PILL(false) + ' margin-left:auto;">📚 ' + _esc(_t('3D 자료실', '3D library')) + '</button>' : '') + '</div>';
        h += '<div style="flex-shrink:0; display:flex; flex-wrap:wrap; gap:4px; align-items:center; padding:4px 10px 8px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee);">';
        var catNow = ST.cat !== 'all' ? catMeta(ST.cat) : null;
        visSheets(d).forEach(function (s) {
            var cm = catMeta(ST.cat === 'model3d' ? 'model3d' : s.cat), on = sh && s.id === sh.id;
            var n = (s.marks || []).length;
            h += '<button class="bp-tab' + (on ? ' on' : '') + '" data-bp-sheet="' + _esc(s.id) + '" title="' + _esc((s.file && s.file.orig) || s.title) + '\n' + _esc(_t('두 번 누르면 이름 바꾸기', 'Double-click to rename')) + '" style="' + PILL(on) + '">'
                + cm.ic + ' <span class="t">' + _esc(s.title || '-') + '</span>' + (n ? ' <span style="opacity:.7;">' + n + '</span>' : '')
                + (EXT ? '' : '<span class="bp-tab-del" role="button" data-bp-act="sheet-del" data-sid="' + _esc(s.id) + '" title="' + _esc(_t('이 파일 삭제 — 그 위 표시도 같이. NAS 파일을 같이 지우는지는 확인창에 나옵니다', 'Delete this file and its marks — the dialog says whether the NAS file goes too')) + '">🗑️</span>') + '</button>';
        });
        h += '<button data-bp-act="upload" title="' + _esc(catNow ? _t(catNow.ko + ' 올리기 (끌어다 놓기·Ctrl+V 캡처도 ' + catNow.ko + '(으)로)', 'Upload ' + catNow.en) : CIR() ? _t('자료 올리기 — 회로도·ARTWORK·거버·3D·사진을 이름·형식으로 자동 구분 (끌어다 놓기·Ctrl+V 캡처도 됩니다)', 'Upload — auto-sorted') : _t('자료 올리기 — 사진·도면·분해도·3D 를 이름·형식으로 자동 구분 (끌어다 놓기·Ctrl+V 캡처도 됩니다)', 'Upload — auto-sorted into photo/drawing/3D')) + '" style="' + BTN('accent') + '">＋ ' + _esc(catNow ? _t(catNow.ko, catNow.en) : _t('자료', 'File')) + '</button>'
            + (PART ? '' : '<button data-bp-act="auto" title="' + _esc(_t('NAS 부품배치 폴더·Document 첨부에서 가져오기', 'Import from NAS folder / Document attachments')) + '" style="' + BTN() + '">🔄 ' + _esc(_t('자동 가져오기', 'Auto import')) + '</button>')
            + '<button data-bp-act="nas" title="' + _esc(_t('NAS 탐색기 — 이미 올라가 있는 도면·회로도·ARTWORK 를 찾아 다시 올리지 않고 등록 · 폴더 경로 보기', 'Browse the NAS and register existing files')) + '" style="' + BTN() + '">📁 NAS</button>'
            + '</div>';
        if (sh) {
            var k = fkey(sh.file), pages = _pages[k] || 0, p = pageOf(sh);
            // 🔌 회로 창: 보드 보기 단추(레이어·윗면/아랫면·실물·3D)는 위 줄에, 치수·회전·인쇄 같은 공통 도구는 🛠️ 도구 로 접는다. 3D 를 볼 땐 2D 도구를 숨긴다
            var v3 = !!CIR() && is3dOn(sh), tools = !CIR() || ST.toolsOpen || ST.meas.on;
            h += '<div style="flex-shrink:0; display:flex; flex-wrap:wrap; gap:4px; align-items:center; padding:6px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); font-size:12px;">'
                + '<select data-bp-cat style="height:22px; ' + (window._uiSelectStyle ? window._uiSelectStyle(false) : '') + '">'
                + catsOf().map(function (c) { return '<option value="' + c.k + '"' + (c.k === sh.cat ? ' selected' : '') + '>' + c.ic + ' ' + _esc(_t(c.ko, c.en)) + '</option>'; }).join('') + '</select>'
                + (pages > 1 ? '<button data-bp-act="pg-" style="' + BTN() + '">◀</button><span style="color:#555;">' + p + ' / ' + pages + '</span><button data-bp-act="pg+" style="' + BTN() + '">▶</button>' : '')
                + (!v3 && (sh.kind === 'image' || sh.kind === 'pdf' || sh.kind === 'office' || sh.kind === 'dxf' || sh.kind === 'dwg' || sh.kind === 'pcb')
                    ? '<span style="display:inline-block; width:1px; height:14px; background:#ddd; margin:0 4px;"></span>'
                      + '<button data-bp-act="zoom-" title="' + _esc(_t('축소', 'Zoom out')) + '" style="' + BTN() + '">－</button>'
                      + '<span id="bp-zoom-lbl" style="color:#555; min-width:38px; text-align:center;">' + Math.round((ST.fit ? ST.fitZoom : ST.zoom) * 100) + '%</span>'
                      + '<button data-bp-act="zoom+" title="' + _esc(_t('확대', 'Zoom in')) + '" style="' + BTN() + '">＋</button>'
                      + '<button data-bp-act="zoom0" title="' + _esc(_t('창에 맞춤 — 휠 = 커서 자리 확대 · 끌기 = 이동 · 가운데 버튼 두 번 = 맞춤', 'Fit — wheel (DWG/DXF) or Ctrl+wheel = zoom at cursor · drag = pan · middle double-click = fit')) + '" style="' + BTN() + '">' + _esc(_t('맞춤', 'Fit')) + '</button>'
                    : '')
                + (sh.board ? '<button data-bd-open="' + _esc(sh.board) + '" title="' + _esc(_t('이 3D 는 회로뷰어에서 만든 것 — 회로뷰어에서 고치면 여기도 저절로 바뀝니다', 'Made in the circuit viewer — edits there update this')) + '" style="' + BTN() + '">🔌 ' + _esc(_t('회로뷰어에서 열기', 'Open in circuit viewer')) + '</button>'
                    : '<button data-bp-act="open" title="' + _esc(_t('연결 프로그램으로 열기', 'Open with the local app')) + '" style="' + BTN() + '">🖥 ' + _esc(_t('연결 프로그램', 'Local app')) + '</button>' + nasPathHtml(sh))
                + (sh.kind !== 'step' && sh.kind !== 'cad' && (!CIR() || (!v3 && (sh.marks || []).length)) ? chipBtnHtml() : '')
                + (Object.keys(sh.hideCodes || {}).length ? '<button data-bp-act="unhide" title="' + _esc(_t('이 자료에서 숨긴 칩: ' + Object.keys(sh.hideCodes).join(', ') + ' — 누르면 다시 보입니다', 'Hidden chips: ' + Object.keys(sh.hideCodes).join(', '))) + '" style="' + BTN() + '">🙈 ' + _esc(_t('숨긴 칩 ' + Object.keys(sh.hideCodes).length + ' · 보이기', Object.keys(sh.hideCodes).length + ' hidden · show')) + '</button>' : '')
                + (_cadNote[k] ? '<span style="color:#888; font-size:11px;" title="' + _esc(_cadNote[k]) + '">ⓘ ' + _esc(_t('일부 요소 생략', 'Some entities skipped')) + '</span>' : '')
                + (sh.from ? '<span style="color:#888;" title="' + _esc(_t('3D/CAD 파일 화면을 캡처한 도면', 'Capture of a 3D/CAD file')) + '">🧊 ' + _esc(sh.from) + '</span>' : '')
                + (CIR() && !v3 && isCad2d(sh) && _geo[k] ? '<span style="display:inline-block; width:1px; height:14px; background:#ddd; margin:0 4px;"></span>' + layersBtnHtml(sh, k) + pcbViewBtnsHtml(sh, k)
                    + '<button data-bp-act="tools" title="' + _esc(_t('치수·각도·면적 측정 · 문자 찾기 · 회전 · 배경 · 그림 저장 · 인쇄 — 펴기/접기(이 PC 에 기억)', 'Measure, find text, rotate, save, print')) + '" style="' + PILL(!!ST.toolsOpen) + '">🛠️ ' + _esc(_t('도구', 'Tools')) + ' ' + (tools ? '▾' : '▸') + '</button>' : '')
                + '</div>'
                + (!v3 && (sh.kind === 'dxf' || sh.kind === 'dwg' || sh.kind === 'pcb') && _geo[k]
                    ? '<div id="bp-cadbar" style="flex-shrink:0; display:' + (tools ? 'flex' : 'none') + '; flex-wrap:wrap; gap:4px; align-items:center; padding:5px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); font-size:12px;">' + ''
                + ((sh.kind === 'dxf' || sh.kind === 'dwg' || sh.kind === 'pcb') && _geo[k]
                    ? '<button data-bp-act="measure" title="' + _esc(_t('치수 측정 — 두 점을 누르면 거리(선 꼭짓점에 붙음 · Shift = 수평/수직 · Esc = 취소 · 끌기 = 이동)', 'Measure — click two points (snaps to vertices · Shift = horizontal/vertical · Esc = cancel)')) + '" style="' + PILL(ST.meas.on && ST.meas.mode === 'dist') + '">📏 ' + _esc(_t('치수', 'Measure')) + '</button>'
                      + (CIR() ? '' : layersBtnHtml(sh, k))
                      + '<button data-bp-act="angle" title="' + _esc(_t('각도 측정 — ① 꼭짓점 ② 한쪽 팔 ③ 다른 쪽 팔을 누르면 사이 각도(꼭짓점에 붙음 · Shift = 수평/수직 · Esc = 한 점씩 취소)', 'Angle — click vertex, then a point on each arm (Shift = horizontal/vertical · Esc = undo point)')) + '" style="' + PILL(ST.meas.on && ST.meas.mode === 'ang') + '">∠ ' + _esc(_t('각도', 'Angle')) + '</button>'
                      + '<button data-bp-act="radius" title="' + _esc(_t('반지름·지름 측정 — 원이나 호의 선을 누르면 바로(가까운 원이 초록 점선으로 보임) · 원 선이 없으면 둘레 위 세 점을 누르면 그 원 · Esc = 한 점씩 취소', 'Radius/diameter — click a circle or arc (highlighted), or three points on the rim · Esc = undo point')) + '" style="' + PILL(ST.meas.on && ST.meas.mode === 'rad') + '">⌀ ' + _esc(_t('지름', 'Radius')) + '</button>'
                      + '<button data-bp-act="area" title="' + _esc(_t('면적 측정 — 닫힌 도형(사각형·원 등) 안쪽을 누르면 그 도형(초록 점선으로 미리 보임) · 꼭짓점을 차례로 찍으면 그 다각형 — 첫 점을 다시 누르거나 두 번 누르기·Enter 로 끝 · Esc = 한 점씩 취소', 'Area — click inside a closed shape, or click vertices (finish: first point again, double-click or Enter · Esc = undo point)')) + '" style="' + PILL(ST.meas.on && ST.meas.mode === 'area') + '">▱ ' + _esc(_t('면적', 'Area')) + '</button>'
 + (ST.meas.on || (sh.meas || []).length
                          ? '<select data-bp-measunit title="' + _esc(_t('치수 표시 단위', 'Measurement unit') + (_geo[k].g.units ? ' — ' + _t('도면 단위: ', 'drawing unit: ') + _geo[k].g.units : ' — ' + _t('도면에 단위가 없어 mm 로 봅니다', 'no unit in drawing — treated as mm'))) + '" style="' + (window._uiSelectStyle ? window._uiSelectStyle(!!measUnitPick()) : '') + '">'
                            + '<option value="">' + _esc(_t('도면 단위', 'Drawing unit') + (_geo[k].g.units ? ' (' + _geo[k].g.units + ')' : '')) + '</option>'
                            + MEAS_UNITS.map(function (x) { return '<option value="' + x.k + '"' + (measUnitPick() === x.k ? ' selected' : '') + '>' + x.k + '</option>'; }).join('') + '</select>'
                          : '')
                      + ((sh.meas || []).length ? '<button data-bp-act="meas-clear" title="' + _esc(_t('잰 치수 모두 지우기', 'Clear measurements')) + '" style="' + BTN() + '">✕ ' + _esc(_t('치수 ' + sh.meas.length + ' 지우기', 'Clear ' + sh.meas.length)) + '</button>' : '')
                    : '')
                      + cadExtraHtml(sh, k) + '</div>'
                    : '')
                + (!v3 && isFlat(sh) && srcOf(sh) ? flatBarHtml(sh) : '')
                + (CIR() && hasParts(sh) && _geo[k] ? '<div style="flex-shrink:0; padding:0 10px 5px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); font-size:12px;">' + pcbBarHtml(sh, k) + '</div>' : '')   // 찾기·고른 넷/부품 — 3D 에서도
                + (v3 ? '' : layerPanelHtml(sh, k)) + (!v3 && (sh.kind === 'dxf' || sh.kind === 'dwg' || sh.kind === 'pcb') && _geo[k] ? printPanelHtml(sh) : '');
        }
        var banner = '', qtyCtl = '';
        if (ST.armPt) banner = '🎯 ' + _t('지시선 끝(정확한 위치)을 도면에서 누르세요 · Esc 취소', 'Click the exact point on the drawing · Esc to cancel');
        else if (ST.armed && ST.armRef && ST.armRef.code === ST.armed) banner = '📍 ' + ST.armRef.ref + ' (' + ST.armed + ') — ' + _t('맞는 위치를 도면에서 누르세요 · Esc 취소', 'click the right spot on the drawing · Esc to cancel');
        else if (!ST.armed && ST.hlCode && CIR() && (autoMap(d)[ST.hlCode] || [])[0] && autoMap(d)[ST.hlCode][0] !== 'PCB') {
            var aR = autoMap(d)[ST.hlCode], reD = {}; d.sheets.forEach(function (s) { (s.marks || []).forEach(function (m) { if (m.re && m.code === ST.hlCode) reD[m.ref] = 1; }); });
            banner = '✓ ' + ST.hlCode + ' — ' + _t('설치지점 ' + aR.length + '곳이 도면과 자동으로 맞았습니다. 위치가 다르면 다시 찍기:', aR.length + ' refs matched. Wrong spot? Re-place:');
            qtyCtl = ' <span style="display:inline-flex; flex-wrap:wrap; gap:3px; margin-left:6px;">' + aR.slice(0, 40).map(function (r) { return '<button data-bp-act="re-place" data-ref="' + _esc(r) + '" title="' + _esc(reD[r] ? _t('이미 다시 찍은 자리 — 누르면 또 다시 찍기', 'Already re-placed — click to redo') : _t('이 부품 위치를 도면에서 다시 찍기', 'Re-place this part')) + '" style="' + BTN() + '">📍 ' + _esc(r) + (reD[r] ? ' ✓' : '') + '</button>'; }).join('') + (aR.length > 40 ? ' …' : '') + '</span>';
        }
        else if (ST.armed) {
            var it = level1().filter(function (x) { return x.code === ST.armed; })[0];
            var left = it ? Math.max(0, needOf(it) - (placedMap()[it.code] || 0)) : 0;
            var is3d = sh && sh.kind === 'step';
            banner = '📍 ' + ST.armed + ' ' + (it ? it.desc : '') + ' — ' + (is3d ? _t('3D 에서 그 부품을 누르세요(다시 누르면 해제)', 'click that part in 3D (again to unassign)') : _t('도면을 눌러 위치를 찍으세요', 'click the drawing to place')) + (left ? _t(' (남은 수량 ' + left + ')', ' (' + left + ' left)') : '') + ' · Esc ' + _t('끝', 'done');
            if (!is3d && left > 1) {   // 한 자리에 2개 이상 들어가는 부품 — 이 핀 하나의 수량(칩에 ×N)
                if (ST.armQty > left) ST.armQty = left;
                qtyCtl = ' <span style="display:inline-flex; align-items:center; gap:3px; margin-left:8px;">' + _esc(_t('이 자리 수량', 'Qty here')) + ' '
                    + '<button data-bp-act="aq-" style="' + BTN() + '">－</button><b style="min-width:22px; text-align:center;">×' + (ST.armQty || 1) + '</b>'
                    + '<button data-bp-act="aq+" style="' + BTN() + '">＋</button></span>';
            }
        }
        if (banner) h += '<div style="flex-shrink:0; padding:5px 10px; background:#fff3cd; color:#7a5200; font-size:12px; border-bottom:1px solid #f1d98a; display:flex; flex-wrap:wrap; align-items:center;">' + _esc(banner) + (qtyCtl || '') + '</div>';
        return h;
    };

    var stageHtml = function (d, sh) {
        if (ST.panel === 'check') {
            var res = checkBom(), col = { err: '#c92a2a', warn: '#e67700', info: '#555', ok: '#2b8a3e' }, ic = { err: '⛔', warn: '⚠️', info: 'ℹ️', ok: '✅' };
            return '<div style="flex:1; min-height:0; overflow:auto;">'
                + '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee);">'
                + '<b style="color:var(--ui-accent,#00707d);">🩺 ' + _esc(_t('BOM 등록 · 배치 점검', 'BOM & placement check')) + '</b>'
                + '<button data-bp-act="panel-close" style="' + BTN() + '">' + _esc(_t('도면으로', 'Back to drawing')) + '</button></div>'
                + res.map(function (r) {
                    var codes = r.codes.slice(0, P.maxListInCheck).map(function (c) {
                        return '<span class="bp-code" data-bp-code="' + _esc(c) + '" style="margin-right:6px;">' + _esc(c) + '</span>';
                    }).join('') + (r.codes.length > P.maxListInCheck ? '<span style="color:#888;">… +' + (r.codes.length - P.maxListInCheck) + '</span>' : '');
                    return '<div class="bp-chk-row"><span style="color:' + col[r.lv] + ';">' + ic[r.lv] + ' ' + _esc(r.msg) + '</span>'
                        + (r.act ? ' <button data-bp-act="' + r.act + '" style="' + BTN('danger') + '">' + _esc(r.actLabel) + '</button>' : '')
                        + (codes ? '<div style="margin:3px 0 0 22px; font-size:12px;">' + codes + '</div>' : '') + '</div>';
                }).join('') + '</div>';
        }
        if (ST.panel === 'auto') {
            var cands = ST.autoCands;
            var hh = '<div style="flex:1; min-height:0; overflow:auto;">'
                + '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee);">'
                + '<b style="color:var(--ui-accent,#00707d);">🔄 ' + _esc(_t('자동 가져오기 — NAS 부품배치 폴더 · Document 첨부', 'Auto import')) + '</b>'
                + '<span>' + (cands && cands.length ? '<button data-bp-act="auto-all" style="' + BTN() + '">' + _esc(_t('전체 선택/해제', 'Select all / none')) + '</button> ' : '')
                + '<button data-bp-act="auto-add" style="' + BTN('accent') + '">' + _esc(_t('선택파일 등록', 'Add selected files')) + '</button> '
                + '<button data-bp-act="panel-close" style="' + BTN() + '">' + _esc(_t('닫기', 'Close')) + '</button></span></div>';
            if (!cands) hh += '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('찾는 중…', 'Searching…')) + '</div>';
            else if (!cands.length) hh += '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('가져올 새 자료가 없습니다. ＋ 자료로 올려 주세요.', 'Nothing new to import.')) + '</div>';
            else {
                // 🗂 [2026-12-04 사용자 요청] 기본은 전부 해제 — 사람이 고른 것만 등록. 분류는 자동으로 추정해 두고 고칠 수 있게.
                //    분류 필터를 걸어 두었으면 그 분류로 추정된 것이 위로 온다.
                var order = cands.map(function (c, i) { return i; });
                if (ST.cat !== 'all') order.sort(function (a, b) { return (cands[a].cat === ST.cat ? 0 : 1) - (cands[b].cat === ST.cat ? 0 : 1) || a - b; });
                hh += '<div style="padding:5px 10px; font-size:11.5px; color:#888; border-bottom:1px solid var(--ui-cell-line,#e3e8ee);">' + _esc(_t('분류는 이름·출처로 자동 추정했습니다 — 틀리면 오른쪽에서 고쳐 등록하세요.', 'Categories are guessed from names/sources — fix them before adding.')) + '</div>';
                order.forEach(function (i) {
                var c = cands[i];
                hh += '<label style="display:flex; align-items:center; gap:8px; padding:6px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); font-size:12.5px; cursor:pointer;">'
                    + '<input type="checkbox" data-bp-cand="' + i + '" style="width:14px; height:14px;">'
                    + '<select data-bp-cand-cat="' + i + '" style="height:22px; ' + (window._uiSelectStyle ? window._uiSelectStyle(false) : '') + '">'
                    + P.cats.map(function (x) { return '<option value="' + x.k + '"' + (x.k === c.cat ? ' selected' : '') + '>' + x.ic + ' ' + _esc(_t(x.ko, x.en)) + '</option>'; }).join('') + '</select>'
                    + ' <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + _esc(c.file.orig || c.file.name) + '">' + _esc(c.file.orig || c.file.name) + '</span>'
                    + '<span style="color:#888; font-size:11px; max-width:40%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + _esc(c.src) + '">' + _esc(c.src) + '</span></label>';
                });
            }
            return hh + '</div>';
        }
        if (!sh) {
            var cm0 = ST.cat !== 'all' ? catMeta(ST.cat) : null;
            return '<div style="flex:1; min-height:0; overflow:auto; padding:18px;"><div class="bp-drop">'
                + (cm0 ? _esc(_t(cm0.ic + ' ' + cm0.ko + ' 자료가 아직 없습니다. 여기에 끌어다 놓으면 ' + cm0.ko + '(으)로 등록됩니다 —', 'No ' + cm0.en + ' yet. Drop files here —'))
                    : CIR() ? _esc(_t('회로도(PDF) · ARTWORK(PADS .pcb/.asc · DXF · DWG) · 거버(zip) · 3D(STEP) · 사진을 여기에 끌어다 놓거나 (이름·형식으로 자동 구분)', 'Drop schematics, artwork, gerber, STEP or photos here, or'))
                    : _esc(_t('사진 · 도면 · 분해도 · 3D · 기타 자료를 여기에 끌어다 놓거나 (이름·형식으로 자동 구분)', 'Drop photos, drawings, exploded views, 3D files here (auto-sorted), or'))) + '<br>'
                + '<button data-bp-act="upload" style="' + BTN('accent') + '">＋ ' + _esc(_t('파일 올리기', 'Upload file')) + '</button> '
                + (PART ? '' : '<button data-bp-act="auto" style="' + BTN() + '">🔄 ' + _esc(_t('자동 가져오기', 'Auto import')) + '</button> ')
                + '<button data-bp-act="nas" style="' + BTN() + '">📁 ' + _esc(_t('NAS 에서 고르기', 'Pick from NAS')) + '</button><br>'
                + '<span style="font-size:11px; color:#888;">' + _esc(_t('올리면 저장되는 곳: ', 'Uploads go to: ') + folderRel().split('/').join(' ▸ ')) + '</span><br>'
                + _esc(_t('화면 캡처는 이 창에서 Ctrl+V', 'Paste a screen capture with Ctrl+V')) + '</div></div>';
        }
        if (sh.kind === 'cad' && sh.file && /\.(dwg|dxf|pcb)$/i.test(sh.file.name || '')) sh.kind = kindOf(sh.file.name);   // 📐 예전에 '연결 프로그램만' 으로 올린 DWG·DXF 도 이제 창 안에서
        if (sh.kind === 'step') {   // 3D — 자리만 두고 js/95 가 (창을 다시 그려도 유지되는) 보기를 붙인다
            return '<div id="bp-3d-slot" style="flex:1; min-height:0; position:relative;"></div>';
        }
        if (CIR() && sh.kind === 'cad' && sh.cat !== 'model3d') {   // 회로도·보드 원본(.sch .dsn .brd …) — 창 안에서 못 그린다
            return '<div style="flex:1; min-height:0; overflow:auto; padding:18px;"><div class="bp-drop" style="text-align:left;">'
                + '<div style="font-size:14px; color:#333; margin-bottom:6px;">' + catMeta(sh.cat).ic + ' <b>' + _esc((sh.file && sh.file.orig) || sh.title) + '</b></div>'
                + _esc(_t('이 원본은 창 안에서 바로 그릴 수 없습니다. ' + (sh.cat === 'sch' ? '회로도는 PDF 로 저장해 올리면 이 창에서 보입니다.' : 'PADS ASCII(.asc)나 거버(zip)로 내보내 올리면 이 창에서 보입니다.'), 'This source file cannot be drawn here — upload a PDF (schematic) or PADS ASCII/gerber (board).')) + '<br>'
                + '<button data-bp-act="open" style="' + BTN('accent') + '">🖥 ' + _esc(_t('연결 프로그램으로 열기', 'Open with the local app')) + '</button></div></div>';
        }
        if (sh.kind === 'cad' || sh.kind === 'other') {
            return '<div style="flex:1; min-height:0; overflow:auto; padding:18px;"><div class="bp-drop" style="text-align:left;">'
                + '<div style="font-size:14px; color:#333; margin-bottom:6px;">🧊 <b>' + _esc((sh.file && sh.file.orig) || sh.title) + '</b></div>'
                + _esc(_t('이 형식(Parasolid·SOLIDWORKS·DWG 등)은 브라우저에서 바로 그릴 수 없습니다. STEP(.stp/.step)으로 저장하면 이 창에서 3D 로 열립니다.', 'This format cannot be drawn in the browser — save as STEP to view it in 3D here.')) + '<br>'
                + '① <button data-bp-act="open" style="' + BTN('accent') + '">🖥 ' + _esc(_t('연결 프로그램으로 열기', 'Open with the local app')) + '</button> '
                + _esc(_t('— 부품이 잘 보이는 방향으로 돌려 놓고', '— rotate to a good view,')) + '<br>'
                + '② ' + _esc(_t('Win+Shift+S 로 화면을 캡처한 뒤 이 창에 Ctrl+V', 'capture with Win+Shift+S and press Ctrl+V here')) + '<br>'
                + '③ ' + _esc(_t('그 캡처가 "' + sh.title + ' 캡처" 도면으로 등록되고, 그 위에 부품을 찍습니다.', 'the capture becomes a drawing you can place parts on.'))
                + '</div></div>';
        }
        var src = srcOf(sh), k = fkey(sh.file), p = pageOf(sh);
        if (!src && _noConv[k]) {   // 📐 DWG 변환기가 없는 PC — 설치 안내 + 지금 할 수 있는 길
            return '<div style="flex:1; min-height:0; overflow:auto; padding:18px;"><div class="bp-drop" style="text-align:left;">'
                + '<div style="font-size:14px; color:#333; margin-bottom:6px;">📐 <b>' + _esc((sh.file && sh.file.orig) || sh.title) + '</b></div>'
                + _esc(_t('DWG 는 닫힌 형식이라 변환기가 있는 PC 에서 한 번 열어야 합니다 — 그러면 변환 결과가 NAS 에 저장돼 다른 PC(이 PC 포함)는 변환기 없이 봅니다.', 'Open it once on a PC with a converter — the result is saved on the NAS and every other PC can view it.')) + '<br>'
                + '① ' + _esc(_t('LibreDWG(무료, GitHub LibreDWG/libredwg 릴리스의 win64 zip 을 앱 폴더 tools/libredwg 에 풀기) 또는 ODA File Converter 를 두면 — 백엔드 재시작 뒤 자동으로 보입니다.', 'Put LibreDWG in tools/libredwg (or install ODA File Converter) and restart the backend.')) + '<br>'
                + '② ' + _esc(_t('또는 CAD 에서 DXF·PDF 로 저장해 올리면 바로 보입니다.', 'Or save as DXF/PDF from CAD and upload.')) + '<br>'
                + '③ <button data-bp-act="open" style="' + BTN('accent') + '">🖥 ' + _esc(_t('연결 프로그램으로 열기', 'Open with the local app')) + '</button> '
                + _esc(_t('(DWG TrueView 등) — 화면을 Win+Shift+S 로 캡처해 Ctrl+V 하면 그 위에 찍을 수 있습니다.', '— capture with Win+Shift+S and Ctrl+V.'))
                + ' <button data-bp-act="cad-retry" style="' + BTN() + '">↻ ' + _esc(_t('다시 시도', 'Retry')) + '</button>'
                + '</div></div>';
        }
        if (!src) {
            var fail = _fail[k] || _fail[k + '#' + p];
            return '<div style="flex:1; display:flex; align-items:center; justify-content:center; color:' + (fail ? '#c92a2a' : '#999') + '; font-size:12.5px; padding:20px; text-align:center;">'
                + _esc(fail ? '⚠️ ' + _t('미리보기를 못 만들었습니다: ', 'Preview failed: ') + fail
                    : (sh.kind === 'office' ? _t('오피스 문서를 PDF 로 바꾸는 중… (처음 한 번은 10~20초)', 'Converting the Office file…') : isPadsBin(sh.file) ? _t('PADS 원본을 여는 중…', 'Opening the PADS file…') : _t('미리보기 준비 중…', 'Preparing preview…')))
                + (fail && (sh.kind === 'pcb' || sh.kind === 'dwg') ? '<div style="margin-left:10px; white-space:nowrap;"><button data-bp-act="cad-retry" style="' + BTN() + '">↻ ' + _esc(_t('다시 시도', 'Retry')) + '</button> <button data-bp-act="open" style="' + BTN() + '">🖥 ' + _esc(_t('연결 프로그램으로 열기', 'Open with the local app')) + '</button></div>' : '') + '</div>';
        }
        var codes = {}; level1().forEach(function (it) { codes[it.code] = it; });
        var pm = placedMap(d);
        var marks = (sh.marks || []).map(function (m, i) { return { m: m, i: i }; }).filter(function (o) { return (o.m.p || 1) === p; });
        var lines = marks.filter(function (o) { return o.m.pt; }).map(function (o) {
            return '<line data-bp-line="' + o.i + '" x1="' + (o.m.x * 100) + '" y1="' + (o.m.y * 100) + '" x2="' + (o.m.pt.x * 100) + '" y2="' + (o.m.pt.y * 100)
                + '" stroke="' + ((codes[o.m.code] && codes[o.m.code].grp && codes[o.m.code].grp.c) || '#e03131') + '" stroke-width="1.6" vector-effect="non-scaling-stroke"></line>';
        }).join('');
        var hh2 = '<div id="bp-stage" style="flex:1; min-height:0; overflow:auto; background:#f4f6f8; padding:10px;">'
            + '<div id="bp-canvas" data-rot="' + rotOf(sh) + '" class="' + (ST.armed || ST.armPt ? 'armed' : '') + (ST.meas.on && (isCad2d(sh) || isFlat(sh)) ? ' measuring' : '') + '" style="width:' + Math.round((ST.fit ? ST.fitZoom : ST.zoom) * 1000) / 10 + '%;">'
            + '<div id="bp-rot">'   // ⟳ 회전 보기 — 그림·핀·표시를 통째로 돌리는 틀(rotLayout)
            + '<img class="bp-img" data-bp-img src="' + _esc(src) + '" draggable="false" ondragstart="return false;">'
            + (lines ? '<svg style="position:absolute; left:0; top:0; width:100%; height:100%; pointer-events:none;" viewBox="0 0 100 100" preserveAspectRatio="none">' + lines + '</svg>' : '');
        marks.forEach(function (o) {
            var m = o.m, it = codes[m.code];
            if (!chipShown(m.code, sh) && ST.armed !== m.code) return;   // 🏷 끈 칩·숨긴 칩(찍는 중인 코드는 보인다)
            var tip = it ? tipOf(it, pm[m.code] || 0) : m.code + _t('\n⚠️ 지금 BOM 1레벨에 없는 코드입니다', '\n⚠️ not in the current BOM level 1');
            tip += '\n\n' + _t('누르면 BOM 행으로(다시 누르면 원래 자리) · 끌어서 이동 · 두 번 누르면 수량', 'Click → BOM row (again → back) · drag to move · double-click → qty');
            hh2 += '<div class="bp-pin' + (it ? '' : ' orphan') + ((ST.armed === m.code || ST.hlCode === m.code) ? ' hl' : '') + '" data-bp-pin="' + o.i + '" style="left:' + (m.x * 100) + '%; top:' + (m.y * 100) + '%;' + (it && it.grp ? ' --gc:' + it.grp.c + ';' : '') + '" title="' + _esc(tip) + '">'
                + '<span class="bp-pin-lbl">' + _esc(m.code) + ((m.qty || 1) > 1 ? '<span class="bp-pin-x">×' + m.qty + '</span>' : '') + '</span>'
                + '<span class="bp-pin-tools">'
                + '<a data-bp-pinact="pt" data-mi="' + o.i + '" title="' + _esc(m.pt ? _t('지시선 지우기', 'Remove leader line') : _t('지시선 — 정확한 위치 찍기', 'Leader line — click the exact point')) + '">🎯</a>'
                + '<a data-bp-pinact="qty" data-mi="' + o.i + '" title="' + _esc(_t('수량', 'Qty')) + '">✏️</a>'
                + '<a data-bp-pinact="del" data-mi="' + o.i + '" title="' + _esc(_t('삭제', 'Delete')) + '">✕</a></span></div>';
            if (m.pt && (chipShown(m.code, sh) || ST.armed === m.code)) hh2 += '<div class="bp-pt" data-bp-pt="' + o.i + '" style="left:' + (m.pt.x * 100) + '%; top:' + (m.pt.y * 100) + '%;' + (it && it.grp ? ' --gc:' + it.grp.c + ';' : '') + '" title="' + _esc(m.code + ' — ' + _t('끌어서 지점 이동', 'drag to move')) + '"></div>';
        });
        hh2 += '</div></div>';
        if (isCad2d(sh) || (isFlat(sh) && (sh.cal || {})[p])) hh2 += '<div id="bp-sbar" class="bp-sbar" style="display:none;"></div>';
        return hh2 + '</div>';
    };

    // 👀 보던 상태 (2026-12-17 사용자 요청 "다른 자료를 보고 와서 비교하려면 이전 상태 유지") — 자료(파일)마다 배율·자리·3D 시점·레이어 같은 **숫자만** 기억한다.
    //    3D 화면(수십~수백 MB)은 예전처럼 버리고 돌아오면 다시 만들어 이 상태를 입힌다. 이 화면에서만(저장 안 함 — 팀원 보기를 안 바꾼다).
    //    기본 보기로 여는 때: 처음 여는 자료 · 파일이 바뀐 자료 · BOM 코드를 눌러 그 자리로 갈 때(ST._vwSkip) · 앱을 새로 고쳤을 때
    var _vw = {}, _vwCtx = {};
    window._bpViewMem = function () { return { sheets: _vw, parts: _vwCtx }; };
    var vwSave = function () {   // 지금 화면(앞 자료)의 상태 적기 — 새 자료를 그리기 전에
        var k = ST._vwKey, id = ST._fitSheet; if (!k || !id) return;
        var v = _vw[k] = _vw[k] || {}, st = document.getElementById('bp-stage'), cv = document.getElementById('bp-canvas'), im = cv && cv.querySelector('img.bp-img');
        v.p3d = !!_p3d && _p3d.k === k; v.real = ST.real && ST.real.sid === id ? ST.real.side || 'top' : ''; v.solo = ST.solo && ST.solo.sid === id ? ST.solo.name : '';
        v.sel = pcbSel && pcbSel.sid === id ? pcbSel : null;
        if (!st || !im || !im.naturalWidth || !im.offsetWidth || ST._vwPend) return;   // 3D 만 보였거나 그림을 아직 못 그렸다 — 앞에 적은 2D 상태 그대로
        var r = cv.getBoundingClientRect(), s = st.getBoundingClientRect(), pf = ST._boardFit, moved = !!pf && (Math.abs(st.scrollLeft - pf.sx) > 3 || Math.abs(st.scrollTop - pf.sy) > 3);
        v.d2 = { fit: ST.fit && !moved, zoom: ST.fit ? ST.fitZoom : ST.zoom, cx: (s.left + st.clientWidth / 2 - r.left) / r.width, cy: (s.top + st.clientHeight / 2 - r.top) / r.height };
    };
    var vwBack = function (sh) {   // 새로 고른 자료에 보던 상태 입히기
        var v = sh.file && _vw[fkey(sh.file)], skip = ST._vwSkip, cat = ST._vwCat; ST._vwSkip = ST._vwCat = 0; ST._vwPend = null; if (!v) return;
        if (!cat && !skip) { if (v.p3d) ST.p3d = { sid: sh.id }; else if (ST.p3d && ST.p3d.sid === sh.id) ST.p3d = null; ST.real = v.real && !v.p3d ? { sid: sh.id, side: v.real } : null; }   // 분류 칩(ARTWORK·3D)을 눌러 왔으면 그 분류대로
        if (skip) return;
        if (v.solo) ST.solo = { sid: sh.id, name: v.solo };
        if (v.sel) pcbSel = Object.assign({}, v.sel, { sid: sh.id });
        if (v.d2 && !v.d2.fit) { ST.fit = false; ST.zoom = v.d2.zoom; ST._vwPend = { id: sh.id, cx: v.d2.cx, cy: v.d2.cy }; }
    };
    var vwPlace = function (im, sh) {   // 그림이 뜬 뒤 보던 자리로
        var p = ST._vwPend; if (!p || !im || !sh || p.id !== sh.id) return false;
        var go = function () {
            var st = document.getElementById('bp-stage'), cv = document.getElementById('bp-canvas'); if (ST._vwPend !== p || !im.isConnected || !st || !cv || !im.offsetWidth) return;
            var r = cv.getBoundingClientRect(), s = st.getBoundingClientRect(); ST._vwPend = null;
            st.scrollLeft += r.left + p.cx * r.width - (s.left + st.clientWidth / 2); st.scrollTop += r.top + p.cy * r.height - (s.top + st.clientHeight / 2);
        };
        if (im.naturalWidth) go(); else im.addEventListener('load', function () { setTimeout(go, 0); }, { once: true });
        return true;
    };
    var p3dViewSave = function (p) {
        var m = p.mount; if (!m || !m.camState) return; var nm = function (i) { return m.layers[i].name; };
        (_vw[p.k] = _vw[p.k] || {}).d3 = { cam: m.camState(), parts: p.lay ? !!p.partsWas : p.parts, faces: p.faces, shown: p.parts, lay: p.lay ? p.lay.map(nm) : null, last: p.layLast != null && m.layers[p.layLast] ? nm(p.layLast) : '', dims: !!p.dims };
    };
    var p3dViewBack = function (me) {
        var v = (_vw[me.k] || {}).d3, m = me.mount; if (!v || !m || !m.camState) return; var L = m.layers || [], ix = function (n) { return L.findIndex(function (l) { return l.name === n; }); };
        if (!v.parts) { me.parts = false; m.set('parts', false); } if (!v.faces) { me.faces = false; m.set('faces', false); }
        if (v.last && ix(v.last) >= 0) me.layLast = ix(v.last);
        if (v.lay) { p3dLayer(v.lay.map(ix).filter(function (i) { return i >= 0; })); if (v.shown !== me.parts) { me.parts = v.shown; m.set('parts', v.shown); } }
        if (v.dims && window._pcbDimsPanel) { me.dims = true; p3dDims(); }
        m.camState(v.cam);
    };
    var partKeep = function () {   // 이 부품에서 보던 자료·분류
        if (!PART) return; var s = activeSheet(); _vwCtx[PART.folder + '|' + PART.model] = { act: s && s.file ? fkey(s.file) : '', cat: ST.cat };
    };

    var renderRight = function () {
        var el = document.getElementById('bp-right');
        if (!el) return;
        var d = data(), sh = activeSheet(d);
        // 🔍 [2026-12-15 실제 화면에서 발견] 자료를 바꾸면 그 자료에 맞춰 연다 — 앞 자료의 확대 배율·스크롤이 남아 DXF 가 빈 화면이나 점으로 열렸다
        var shNew = !!sh && ST._fitSheet !== sh.id;
        if (shNew) { vwSave(); ST._fitSheet = sh.id; ST.fit = true; ST.fitAll = ''; ST._boardFit = null; vwBack(sh); } else ST._vwSkip = ST._vwCat = 0;
        ST._vwKey = sh && sh.file ? fkey(sh.file) : '';
        if (sh && sh.file && (sh.kind === 'dxf' || sh.kind === 'dwg' || sh.kind === 'pcb')) {   // 🗂 자료를 바꿨거나 되돌리기로 꺼 둔 레이어가 달라졌으면 그림을 맞춘다
            var Gr = _geo[fkey(sh.file)];
            if (Gr && Gr.svg && Gr.sig !== cadSig(sh, Gr)) cadBlobApply(sh);
        }
        var stg = document.getElementById('bp-stage');
        // 그림이 아직 로딩 중일 때 다시 그리면 스크롤이 0 으로 눌린다 → 로딩 전 자리(_keepPend)를 들고 있다가 로딩 뒤 되살린다. 자리를 모르면 맞춤 자리부터 다시
        var oldIm = stg && stg.querySelector('img.bp-img');
        var keep = stg && !shNew ? (oldIm && !oldIm.naturalWidth ? ST._keepPend : [stg.scrollLeft, stg.scrollTop]) : null;
        ST._keepPend = keep;
        if (!keep) ST._boardFit = null;
        el.innerHTML = toolbarHtml(d, sh) + ngWrap(stageHtml(d, sh), sh);
        var slot = document.getElementById('bp-3d-slot');
        if (slot && sh) {
            if (window._bp3dAttach) window._bp3dAttach(slot, sh);
            else slot.innerHTML = '<div style="padding:24px; color:#c92a2a; font-size:12.5px;">' + _esc(_t('3D 보기(js/95)를 불러오지 못했습니다.', '3D viewer not loaded.')) + '</div>';
        }
        var ns = document.getElementById('bp-stage');
        if (ns && keep) { ns.scrollLeft = keep[0]; ns.scrollTop = keep[1]; }
        applyFit();
        var newIm = ns && ns.querySelector('img.bp-img');
        if (!vwPlace(newIm, sh) && keep && newIm && !newIm.naturalWidth) newIm.addEventListener('load', function () { if (ns.isConnected) { ns.scrollLeft = keep[0]; ns.scrollTop = keep[1]; } }, { once: true });
        drawMeasure();
        if (isFlat(sh) && newIm && !newIm.naturalWidth) newIm.addEventListener('load', function () { drawMeasure(); drawScaleBar(); }, { once: true });
        if (ST.find && ST.find.q && sh && ST.find.sid === sh.id) { var Gf = measGeo(sh); ST.find.hits = findHits(sh, Gf); if (ST.find.idx >= ST.find.hits.length) ST.find.idx = ST.find.hits.length - 1; }
        drawFind();
        sbarWatch();
        chipBtnSync();
        realPaint();
        p3dPaint();
        ngWatch();
    };
    // 🧊 3D 보기(js/115 _pcb3dMount, 2026-12-15 사용자 요청 "BOM 도 있는데 3D 변환") — 판 + 부품 상자. 화면(WebGL)은 한 번 만들고
    //    오른쪽을 다시 그려도 같은 상자를 옮겨 붙인다(다시 만들면 실물 그림을 또 굽는다).
    var _p3d = null;   // { k, box, mount, busy, err }
    window._bp3dState = function () { return _p3d; };   // 하네스용
    // 🔎 BOM 에 설치지점이 없거나 BOM 이 없는 보드 — 도면 부품 이름에 든 품번으로 이 보드 BOM → 팀이 등록한 3D·치수 순서로 찾는다(하나로 정해질 때만)
    var p3dByName = function (ref) {
        var sh = activeSheet(), p = sh && sh.file && ((_pcbInfo[fkey(sh.file)] || {}).parts || {})[ref], mt = p && refMatch(sh); if (!p || !window._pcbCodeByName || (mt && mt.n >= 20 && !mt.low)) return null;
        var nm = [p.decal, p.type, p.val, p.foot].filter(Boolean).join(' '), reg = window._pcbDimsNow();
        return window._pcbCodeByName(nm, level1(bomStore()).map(function (it) { return { code: it.code, desc: [it.desc, it.desc2].filter(Boolean).join(' '), rows: it.rows }; }))
            || window._pcbCodeByName(nm, Object.keys(reg).filter(function (k) { return /^\d{6}$/.test(k); }).map(function (k) { return { code: k, desc: reg[k].name, reg: 1 }; }));
    };
    // 📐 판 총 두께 — 사람이 고른 값(sheet.thick, 이 보드에 저장) → BOM → 도면 글자 → 1.6 (2026-12-17 사용자 요청)
    var p3dThick = function () {
        var sh = activeSheet(), G = sh && sh.file && _geo[fkey(sh.file)], st = bomStore(), bom = window._pcbThickOf && st ? window._pcbThickOf(level1(st)) : null;
        var dwg = G && window._pcbThickOfTexts ? (G.thDwg !== undefined ? G.thDwg : (G.thDwg = window._pcbThickOfTexts(G.texts))) : null, user = +(sh && sh.thick) || null, auto = bom || dwg || (window.PCB_3D || {}).thick || 1.6;
        return { user: user, auto: auto, src: bom ? 'bom' : dwg ? 'dwg' : 'def', bom: bom, dwg: dwg, th: user || auto,
            set: function (v) { var s2 = sheetById(dataW(), sh.id); if (!s2) return; if (v) s2.thick = v; else delete s2.thick; _dirty(); renderRight(); } };
    };
    var p3dBomSig = function () { var st = bomStore(); return st && st.rows ? [st.material || '', st.rows.length, st.rows.map(function (r) { return String(r.IDNRK || '') + (r.EBORT || ''); }).join('')].join('|') : ''; };
    var p3dBomOf = function (ref) {
        var it = pcbCodeOfRef(ref) || p3dByName(ref); if (!it) return null; if (it.reg) return { code: it.code, desc: it.desc, grp: '' };
        return { code: it.code, desc: [it.desc, it.desc2].filter(Boolean).join(' '), grp: String(((it.rows || [])[0] || {}).WGBEZ60 || '') };
    };
    var p3dPaint = function () {
        var sh = activeSheet(), stg = document.getElementById('bp-stage'), cv = document.getElementById('bp-canvas');
        var on = is3dOn(sh);
        var k = on ? fkey(sh.file) : '';
        var bsig = on ? p3dBomSig() + '|' + p3dThick().th : '';   // BOM 을 새로 받거나 다른 모델의 BOM 이면 다시 세운다(보던 시점은 그대로)
        if (_p3d && (!on || _p3d.k !== k || _p3d.bsig !== bsig)) { p3dViewSave(_p3d); try { if (_p3d.mount) _p3d.mount.dispose(); } catch (e) { /* 이미 떨어짐 */ } if (_p3d.box) _p3d.box.remove(); _p3d = null; }
        if (!on || !stg) return;
        var info = _pcbInfo[k], G = _geo[k];
        if (!info || !G) return;   // 아직 읽는 중 — 다 읽으면 다시 그리며 3D 로
        if (cv) cv.style.display = 'none';
        if (!_p3d) {
            var box = document.createElement('div');
            box.id = 'bp-3d'; box.style.cssText = 'height:100%; min-height:320px; display:flex; flex-direction:column; background:#2b2b2b; border-radius:6px; overflow:hidden;';
            var B = function (act, lbl, tip, extra) { return '<button data-bp-act="' + act + '"' + (extra || '') + ' title="' + _esc(tip) + '" style="' + BTN() + '">' + lbl + '</button>'; };
            box.innerHTML = '<div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center; padding:6px 8px; background:#333; color:#ddd; font-size:11.5px;">'
                + B('pcb-3d-view', _esc(_t('등각', 'Iso')), _t('비스듬히 보기', 'Isometric'), ' data-view="iso"')
                + B('pcb-3d-view', _esc(_t('윗면', 'Top')), _t('위에서', 'From top'), ' data-view="top"')
                + B('pcb-3d-view', _esc(_t('아랫면', 'Bottom')), _t('아래에서', 'From bottom'), ' data-view="bottom"')
                + B('pcb-3d-view', _esc(_t('앞', 'Front')), _t('앞에서 낮게', 'From front'), ' data-view="front"')
                + B('pcb-3d-parts', '▣ ' + _esc(_t('부품', 'Parts')), _t('부품 상자 보이기/숨기기', 'Show/hide part boxes'))
                + B('pcb-3d-faces', '🖼 ' + _esc(_t('면 그림', 'Faces')), _t('판 위·아래 그림 보이기/숨기기', 'Show/hide board artwork'))
                + (G.layers && G.layers.length > 1 ? B('p3-layer', '🗂 ' + _esc(_t('레이어', 'Layers')), _t('레이어만 따로 봅니다(여러 개 같이 가능) — 판은 비치게, 부품은 잠시 숨기고(▣ 부품으로 다시 보임) ◀ ▶ 로 하나씩 넘깁니다. 다시 누르면 끕니다', 'View layers only, one or several; click again to turn off'))
                    + '<span id="bp-3d-lay" style="display:none; align-items:center; gap:3px;">' + B('p3-layer-prev', '◀', _t('앞 레이어', 'Previous layer')) + '<span style="position:relative; display:inline-flex;"><button data-bp-act="p3-layer-pop" id="bp-3d-lay-sel" title="' + _esc(_t('볼 레이어 고르기 — 여러 개를 같이 켤 수 있습니다', 'Pick layers (several at once)')) + '" style="' + BTN() + ' max-width:210px; overflow:hidden; text-overflow:ellipsis;"></button><div id="bp-3d-lay-pop" style="display:none; position:absolute; left:0; top:26px; z-index:30; width:250px; overflow-y:auto; background:#fff; color:#333; border:1px solid #ced4da; border-radius:8px; box-shadow:0 4px 14px rgba(0,0,0,.3); font-size:12px;"></div></span>' + B('p3-layer-next', '▶', _t('다음 레이어', 'Next layer')) + '</span>' : '')
                + (window._pcbBulk3d ? B('p3-models', '🧊 ' + _esc(_t('부품 3D 파일 등록', 'Add part 3D files')), _t('제조사 STEP 이나 보드 조립 STEP 을 올려 부품을 진짜 모양으로 — 부품을 먼저 눌러 고르면 그 부품의 등록 칸이 바로 열립니다', 'Register STEP models; select a part first to open its form')) : '')
                + (window._pcbDimsPanel ? B('p3-dims', '📏 ' + _esc(_t('치수', 'Sizes')), _t('부품마다 가로·세로·높이와 그 출처 — 승인원 치수를 넣어 확정', 'Part sizes and where they come from'))
                    + B('p3-meas', '📐 ' + _esc(_t('측정', 'Measure')), _t('측정 — 직선·X·Y·높이(Z)·부품 크기·간격·지름·각도. 치수선을 끌면 바깥으로 옮겨집니다', 'Measure — line, X, Y, height, part size, gap, diameter, angle; drag a dimension outward'))
                    + B('p3-step', '📦 STEP', _t('기구 설계용 STEP 저장 — 판(외곽·나사 구멍)과 부품, 1:1 mm', 'Save a STEP file for mechanical CAD'))
                    + B('p3-xls', '📊 ' + _esc(_t('치수표', 'Size table')), _t('부품 자리·크기·높이·출처를 엑셀로', 'Export sizes to Excel')) : '')
                + (window._pcbDimsUndo ? B('p3-undo', '↶ ' + _esc(_t('되돌리기', 'Undo')), _t('부품 3D 배치·등록·치수를 한 걸음 되돌리기 (Ctrl+Z) — 이 보드를 연 뒤에 바꾼 것만', 'Undo the last part 3D / size change (Ctrl+Z)')) + B('p3-redo', '↷', _t('다시 하기 (Ctrl+Y)', 'Redo (Ctrl+Y)')) : '')
                + B('pcb-3d-png', '🖼 ' + _esc(_t('그림 저장', 'Save PNG')), _t('지금 화면을 PNG 로', 'Save current view as PNG'))
                + '<span id="bp-3d-note" style="flex:1 1 120px; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#aaa; margin-left:6px;"></span>'
                + '<button data-bp-act="pcb-3d" style="' + BTN() + '">✕ ' + _esc(_t('도면 보기', 'Drawing view')) + '</button></div>'
                + '<div id="bp-3d-meas" style="display:none;"></div>'   // 📐 재는 종류·안내·결과(js/115 가 채운다)
                + '<div style="flex:1; min-height:0; display:flex;"><div id="bp-3d-body" style="flex:1; min-width:0; min-height:0; position:relative; color:#bbb; font-size:12.5px; display:flex; align-items:center; justify-content:center;">' + _esc(_t('3D 를 만드는 중… (처음엔 three.js 를 받습니다)', 'Building 3D…')) + '</div><div id="bp-3d-dims" style="display:none; width:min(330px, 46%); flex-shrink:0; background:#fff; border-left:1px solid #dee2e6; flex-direction:column; overflow-y:auto; min-height:0;"></div></div>';
            _p3d = { k: k, bsig: bsig, box: box, mount: null, parts: true, faces: true }; if (window._pcbDimsHistFor) window._pcbDimsHistFor(k);
            var me = _p3d;
            if (info && G) {
                window._pcb3dMount(box.querySelector('#bp-3d-body'), { res: { svg: G.svg, geo: G.g, layers: G.layers, pcb: info }, bomOf: p3dBomOf, thick: p3dThick().th, thickSrc: p3dThick().user ? 'user' : p3dThick().src, fixOf: function (ref) { return p3dFixOf(k, ref); }, measBar: box.querySelector('#bp-3d-meas'), bomKnown: (function (mt) { return !!mt && mt.n >= 20 && !mt.low; })(refMatch(sh)), onPick: function (ref) {
                    var s2 = activeSheet(); if (!s2) return;
                    _p3dBk++; pcbSel = { sid: s2.id, net: '', ref: ref, pin: '', refs: [ref] };
                    var it = pcbCodeOfRef(ref); if (it) flashListItem(it.code);
                    p3dMark([ref]); pcbInfoBar(s2);
                }, onPickNet: function (hit) { var s3 = activeSheet(); if (!s3) return; _p3dBk++; pcbSelect(s3, hit); } }).then(function (m) {
                    if (_p3d !== me) { m.dispose(); return; }
                    me.mount = m; m.pcb = info;   // 패드 자리 — 부품 3D 자동 맞춤(js/131)
                    var redo0 = m.redo; m.redo = function () { redo0.apply(m, arguments); p3dAfter(); };
                    (window._pcbStd3d ? window._pcbStd3d(m, info).then(function (n) { if (_p3d !== me || !n) return; p3dAfter(); if (me.dims) p3dDims(); var n2 = box.querySelector('#bp-3d-note'); if (n2 && !me.meas) { n2.textContent = _t('🧱 규격 모양 ' + n + '개 · ', n + ' standard shapes · ') + n2.textContent; n2.title = n2.textContent; } }).catch(function (e) { if (window._issueLog) { try { window._issueLog({ kind: 'pcb-std3d', msg: String((e && e.message) || e) }); } catch (e2) { /* 무시 */ } } }) : Promise.resolve()).then(function () { m.bdReady = true; if (_p3d === me && window._bdPublishSoon) window._bdPublishSoon(m, PART, me.k); });   // 🔌 규격 모양까지 다 선 뒤 기구뷰어로(js/144)
                    var rd0 = m.renderer.render; m.renderer.render = function () { rd0.apply(this, arguments); p3dChipMove(); };   // 돌리기·확대·크기 바뀜 — 그릴 때마다 칩 자리도
                    ngChips();
                    var ks = Object.keys(m.kinds).sort(function (a, b) { return m.kinds[b] - m.kinds[a]; });
                    var nt = box.querySelector('#bp-3d-note');
                    if (nt) {
                        nt.textContent = (m.parts ? _t('부품 ' + (m.parts - m.ghosts.length - m.screws.length) + '개(상자 — 치수 출처는 📏' + (m.conns ? ' · 커넥터 ' + m.conns + '개는 규격 모양' : '') + ')', (m.parts - m.ghosts.length - m.screws.length) + ' parts (boxes' + (m.conns ? ', ' + m.conns + ' connectors shaped' : '') + ')') + (m.ghosts.length ? _t(' · BOM 에 없는 ' + m.ghosts.length + '개는 안 세움', ' · ' + m.ghosts.length + ' not in BOM (hidden)') : '') + (m.screws.length ? _t(' · 나사 구멍 ' + m.screws.length, ' · ' + m.screws.length + ' screw holes') : '') + ' · ' + ks.slice(0, 5).map(function (x) { return x + ' ' + m.kinds[x]; }).join(' · ') : _t('부품 위치 없음 — PADS ASCII 이거나 좌표 파일(Pick Place)을 같이 올리면 부품이 서요', 'No part positions'))
                            + (m.real ? _t(' · 면 그림 tracespace', ' · faces: tracespace') : _t(' · 면 그림 = 도면', ' · faces: drawing'));
                        nt.title = nt.textContent + (m.ghosts.length ? '\n' + _t('BOM 설치지점에 없는 부품: ', 'Not in BOM: ') + m.ghosts.join(' ') : '') + (m.screws.length ? '\n' + _t('나사 구멍: ', 'Screw holes: ') + m.screws.join(' ') : '');
                    }
                    me.fixSig = p3dFixSig(k); p3dSel(); p3dNeedTags(); p3dViewBack(me);
                }, function (e) {
                    if (_p3d !== me) return;
                    var bd = box.querySelector('#bp-3d-body'); if (bd) bd.innerHTML = '<span style="color:#ff8787; padding:16px;">' + _esc(_t('3D 를 만들지 못했습니다: ', 'Could not build 3D: ') + ((e && e.message) || e)) + '</span>';
                });
            }
        }
        if (_p3d.box.parentNode !== stg) stg.insertBefore(_p3d.box, stg.firstChild);
        if (_p3d.mount) { var fs = p3dFixSig(k); if (fs !== _p3d.fixSig) { _p3d.fixSig = fs; _p3d.mount.redo(); } p3dSel(); }
    };
    // 🗂 3D 레이어만 보기 — 이 화면에서만(저장 안 함). v: 번호 하나 · 번호 목록(여러 개, 2026-12-17 사용자 요청) · -1 끄기
    var p3dLayer = function (v) {
        var me = _p3d, m = me && me.mount; if (!m || !m.layer) return;
        var on = Array.isArray(v) ? v.slice() : v >= 0 ? [v] : null, was = !!me.lay;
        if (on && !was) { me.partsWas = me.parts; me.parts = false; m.set('parts', false); }   // 부품이 그 밑 배선을 가린다
        if (!on && was) { me.parts = me.partsWas || me.parts; m.set('parts', me.parts); me.layPop = false; }
        me.lay = on; if (on && on.length === 1) me.layLast = on[0];
        var b0 = me.box.querySelector('[data-bp-act="p3-layer"]');
        if (b0) { b0.style.background = on ? '#1a4f7a' : ''; b0.style.color = on ? '#fff' : ''; if (!on) b0.style.cssText = BTN(); }
        p3dLayerUi();
        return m.layer(on || -1).catch(function (e) { if (window._issueLog) { try { window._issueLog({ domain: 'app', kind: 'pcb_3d_layer', msg: String((e && e.message) || e) }); } catch (e2) { /* 무시 */ } } _toast(_t('레이어 그림을 만들지 못했습니다', 'Could not draw the layer'), 'error'); });
    };
    var p3dLayerUi = function () {
        var me = _p3d, m = me && me.mount, bar = m && me.box.querySelector('#bp-3d-lay'); if (!bar) return;
        var on = me.lay, L = m.layers, sel = bar.querySelector('#bp-3d-lay-sel'), pop = bar.querySelector('#bp-3d-lay-pop'); bar.style.display = on ? 'inline-flex' : 'none'; if (!on) { pop.style.display = 'none'; return; }
        sel.textContent = (on.length === 1 ? (on[0] + 1) + '/' + L.length + ' ' + L[on[0]].name : on.length ? _t('레이어 ' + on.length + '/' + L.length + '개', on.length + '/' + L.length + ' layers') : _t('레이어 없음', 'No layers')) + ' ▾';
        pop.style.display = me.layPop ? 'block' : 'none'; if (!me.layPop) return;
        var bd = me.box.querySelector('#bp-3d-body'), st = pop.scrollTop; pop.style.maxHeight = Math.max(160, (bd ? bd.clientHeight : 400) - 20) + 'px';
        pop.innerHTML = '<div style="position:sticky; top:0; background:#fff; display:flex; gap:4px; padding:6px 8px; border-bottom:1px solid #e3e8ee;"><button data-bp-act="p3-layer-all" style="' + BTN() + '">' + _esc(_t('전체 선택', 'Select all')) + '</button><button data-bp-act="p3-layer-none" style="' + BTN() + '">' + _esc(_t('전체 해제', 'Clear all')) + '</button><button data-bp-act="p3-layer-def" title="' + _esc(_t('도면을 처음 열 때 켜져 있는 레이어', 'Layers shown by default')) + '" style="' + BTN() + '">↺ ' + _esc(_t('기본', 'Default')) + '</button></div>'
            + L.map(function (l, i) {
                var k = on.indexOf(i) >= 0;
                return '<div class="ui-hover-rows" data-p3-lay="' + i + '" style="display:flex; align-items:center; gap:7px; padding:5px 8px; cursor:pointer;"><input type="checkbox" tabindex="-1" style="width:14px; height:14px; margin:0; pointer-events:none;"' + (k ? ' checked' : '') + '><span style="flex:none; width:9px; height:9px; border-radius:2px; background:' + l.color + ';"></span><span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + _esc(l.name) + '</span><button data-p3-only="' + i + '" title="' + _esc(_t('이 레이어 하나만 보기', 'Only this layer')) + '" style="border:1px solid #cfd8e3; border-radius:10px; background:#fff; color:#555; height:20px; padding:0 7px; font-size:11px; cursor:pointer;">' + _esc(_t('이것만', 'Only')) + '</button></div>';
            }).join('');
        pop.scrollTop = st;
    };
    var p3dLayerAct = function (a) {   // 고르는 목록의 단추
        var m = _p3d && _p3d.mount; if (!m || !_p3d.lay) return; var all = m.layers.map(function (x, i) { return i; });
        if (a === 'p3-layer-pop') { _p3d.layPop = !_p3d.layPop; return p3dLayerUi(); }
        return p3dLayer(a === 'p3-layer-all' ? all : a === 'p3-layer-none' ? [] : all.filter(function (i) { return !m.layers[i].off; }));
    };
    document.addEventListener('click', function (e) {
        if (!_p3d || !_p3d.lay || !_p3d.layPop || !e.target.closest) return;
        var o = e.target.closest('[data-p3-only]'), r = e.target.closest('[data-p3-lay]');
        if (o) { p3dLayer(+o.getAttribute('data-p3-only')); return; }
        if (r) { var i = +r.getAttribute('data-p3-lay'), on = _p3d.lay.slice(), q = on.indexOf(i); if (q >= 0) on.splice(q, 1); else on.push(i); p3dLayer(on); return; }
        if (!e.target.closest('#bp-3d-lay, #bp-3d-body')) { _p3d.layPop = false; p3dLayerUi(); }   // 3D 를 돌려 보는 동안엔 열어 둔다
    }, true);
    var p3dLayerGo = function (d) {   // 0 켜기/끄기 · ±1 하나씩
        var m = _p3d && _p3d.mount; if (!m || !m.layers) return; var L = m.layers, last = _p3d.layLast;
        if (!d && _p3d.lay) return p3dLayer(-1);
        if (!_p3d.lay) return p3dLayer(Math.max(0, last != null ? last : L.findIndex(function (x) { return !x.off && x.role !== 'outline'; })));
        return p3dLayer(((last == null ? 0 : last) + d + L.length) % L.length);
    };
    // 📍 사람이 다시 찍은 핀(re) → 도면 좌표
    var p3dFixOf = function (k, ref) {
        var G = _geo[k], hit = null; if (!G || !G.g) return null;
        data().sheets.some(function (s) { return s.file && fkey(s.file) === k && (s.marks || []).some(function (m) { if (m.re && m.ref === ref) { hit = { x: G.g.minX + m.x * G.g.w, y: G.g.minY + G.g.h - m.y * G.g.h }; return true; } return false; }); });
        return hit;
    };
    var p3dFixSig = function (k) { return data().sheets.filter(function (s) { return s.file && fkey(s.file) === k; }).map(function (s) { return (s.marks || []).filter(function (m) { return m.re; }).map(function (m) { return m.ref + m.x + ',' + m.y; }).join(';'); }).join('|'); };
    var p3dSel = function () { if (!_p3d || !_p3d.mount) return; if (_p3d.mount.net) { _p3d.mount.net((pcbSel && pcbSel.net) || ''); _p3d.mount.netShow(true); } _p3d.mount.select(p3dNowRefs()); };
    var p3dDims = function () {
        var me = _p3d, el = me && me.box.querySelector('#bp-3d-dims'); if (!el) return;
        el.style.display = me.dims ? 'flex' : 'none'; if (!me.dims) { el.innerHTML = ''; return; }
        window._pcbDimsPanel(el, me.mount, { toast: _toast, thick: p3dThick(), close: function () { me.dims = false; p3dDims(); }, redo: function () { me.mount.redo(); p3dSel(); p3dDims(); },
            marked: p3dNowRefs, paint: function () { if (window._pcbDimsPaint) window._pcbDimsPaint(me.mount, me.mount._pdFlt || ''); p3dSel(); },
            peek: function (refs) { _p3dBk++; if (refs) me.mount.select(refs); else p3dSel(); },
            pick: function (refs, p) { pcbSel = p.code ? null : { sid: (activeSheet() || {}).id, net: '', ref: refs[0], pin: '', refs: refs }; ST.hlCode = p.code || ''; if (p.code) flashListItem(p.code); p3dShow(refs); } });
    };
    // 🧲 3D 의 부품 위에 STEP 을 놓거나(화면 자리 → 부품) 고른 채 붙여넣기 → 그 부품의 3D 파일로(js/130). 아니면 false = 예전처럼 자료로
    var p3dRefAt = function (x, y) {
        var m = _p3d && _p3d.mount, cv = m && m.renderer.domElement, b = cv && cv.getBoundingClientRect(); if (!b || x < b.left || x > b.right || y < b.top || y > b.bottom) return '';
        var best = '', area = 1e12; m.meshes.forEach(function (o) { var u = o.userData, r = !u.mark && !u.ghost ? p3dBoxOf(u.part.ref) : null; if (!r || !r.front || r.behind) return; var px = x - b.left, py = y - b.top, a = (r.x1 - r.x0) * (r.y1 - r.y0); if (px >= r.x0 - 3 && px <= r.x1 + 3 && py >= r.y0 - 3 && py <= r.y1 + 3 && a < area) { area = a; best = u.part.ref; } });
        return best;
    };
    var p3dTake = function (f, ref) {
        if (!ref || !f || !/\.(stp|step|igs|iges)$/i.test(f.name) || !window._pcbDimsRows) return false;
        var row = window._pcbDimsRows(_p3d.mount).filter(function (r) { return r.refs.indexOf(ref) >= 0; })[0]; if (!row || row.ghost || !row.p.code) return false;
        _p3d.dims = true; p3dDims(); p3dShow([ref], true); window._pcb3dLive.run([f], row.key); return true;
    };
    // ↶ [2026-12-16 사용자 요청 "3D 부품 배치를 잘못하면 원복·Ctrl+Z"] 맞추는 중이면 그 칸의 한 걸음(js/124), 아니면 저장한 치수·3D 등록(js/122 — 팀 공용)
    var p3dUndo = async function (dir) {
        var me = _p3d; if (!me || !me.mount || me.undoing) return;
        var none = function () { _toast(dir < 0 ? _t('3D 배치에서 더 되돌릴 것이 없습니다.', 'Nothing to undo in 3D.') : _t('다시 할 것이 없습니다.', 'Nothing to redo.'), 'info', 1800); };
        if (window._pcbM3dStep) { var s = me.dims ? window._pcbM3dStep(dir) : null; if (s !== null) { if (!s) none(); return; } }
        if (!window._pcbDimsUndo) return;
        me.undoing = true;
        try {
            var r = await window._pcbDimsUndo(dir); if (!r) { none(); return; }
            if (_p3d === me) { me.mount.redo(); p3dAfter(); if (me.dims) p3dDims(); }
            _toast((dir < 0 ? '↶ ' + _t('되돌림 — ', 'Undone — ') : '↷ ' + _t('다시 — ', 'Redone — ')) + r.keys.slice(0, 3).join(', ') + (r.keys.length > 3 ? _t(' 외 ' + (r.keys.length - 3) + '종', ' +' + (r.keys.length - 3)) : '') + _t(' 치수·3D (팀 공용)', ' (team)'), 'success', 3500);
        } catch (e) { _toast('⚠️ ' + ((e && e.message) || e), 'warning', 7000); } finally { me.undoing = false; }
    };
    var p3dName = function () { return String((PART && PART.model) || (activeSheet() || {}).title || 'board').replace(/[\\/:*?"<>|]/g, '_'); };
    var cuNote = function (r) {   // 🟩 배선·비아·실크(js/140) 결과 한 줄
        var c = r.cu; if (!c) return ''; if (c.none) return _t(' · ⚠ 이 자료엔 배선 정보가 없어 판·부품만', ' · no artwork in this file');
        var w = { silk: _t('실크(개수 상한)', 'silk (limit)'), small: _t('작은 조각(개수 상한)', 'small pieces (limit)') }, cut = c.cut.map(function (k) { return w[k] || k + _t('의 넓은 동박 면(지우기 있음)', ' large pours'); });
        return _t(' · 배선 ' + c.trace + ' · 패드 ' + c.pad + ' · 실크 ' + c.silk + ' · 구멍 ' + c.hole, ' · tracks ' + c.trace + ' · pads ' + c.pad + ' · silk ' + c.silk + ' · holes ' + c.hole) + (cut.length ? _t(' · ⚠ 뺀 것: ', ' · left out: ') + cut.join(', ') : '');
    };
    var p3dStep = async function (look) {
        var m = _p3d && _p3d.mount; if (!m) return;
        var r = window._pcbStepFull ? await window._pcbStepFull(p3dName(), m, look) : window._pcbStepOfMount(p3dName(), m, look);
        if (r.n.est && !confirm(_t('어림 높이인 부품이 ' + r.n.est + '개 있습니다.\n(확정 ' + r.n.fix + ' · 3D 파일 ' + r.n.m3d + ' · 승인원 ' + r.n.apv + ' · BOM 치수 ' + r.n.bom + ' · 규격 최대 ' + r.n.pkg + ')\n\nSTEP 의 부품 이름 끝에 [EST …] 로 적히고, 치수 출처 색으로 저장하면 주황색입니다. 간섭 검토에 쓰려면 📏 치수에서 먼저 확정하세요.\n\n이대로 저장할까요?', r.n.est + ' parts have estimated heights (orange, [EST]). Save anyway?'))) return;
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([r.text], { type: 'application/step' })); a.download = p3dName() + (look === 'src' ? '_3D_치수출처.step' : look === 'cu' ? '_3D_패턴.step' : '_3D.step'); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000);
        _toast('📦 ' + _t('STEP 저장 — 판 + 부품 ' + r.parts + '개 · 나사 구멍 ' + r.holes + '개' + (r.real ? ' · 등록한 3D 원본 ' + r.real + '개' : '') + (r.fail && r.fail.length ? ' · ⚠ 원본을 못 넣어 상자로: ' + r.fail.join(', ') : '') + (r.skip ? ' · BOM 에 없는 ' + r.skip + '개는 뺐습니다' : '') + cuNote(r), 'STEP saved — ' + r.parts + ' parts, ' + r.holes + ' holes' + (r.skip ? ', ' + r.skip + ' not in BOM left out' : '')), 'success', 6000);
    };
    var p3dXls = function () {
        var m = _p3d && _p3d.mount; if (!m || !window.XLSX) return;
        var ws = window.XLSX.utils.aoa_to_sheet(window._pcbDimsAoa(m)), wb = window.XLSX.utils.book_new(); ws['!cols'] = [8, 9, 44, 8, 9, 9, 8, 8, 8, 11, 12].map(function (w) { return { wch: w }; });
        window.XLSX.utils.book_append_sheet(wb, ws, _t('치수표', 'Sizes')); window.XLSX.writeFile(wb, p3dName() + '_' + _t('치수표', 'sizes') + '.xlsx');
    };
    // 🟩 실물 보기(js/115 _pcbRealistic — tracespace) — 도면 대신 실제 보드처럼(녹색 마스크·실크·금빛 패드). 핀·고르기는 도면 보기에서.
    var realBlob = {};
    var realPaint = function () {
        var sh = activeSheet(), stg = document.getElementById('bp-stage'), cv = document.getElementById('bp-canvas');
        var on = ST.real && sh && ST.real.sid === sh.id && sh.kind === 'pcb' && sh.file;
        if (!stg) return;
        var old = document.getElementById('bp-real'); if (old && !on) old.remove();
        if (cv) cv.style.display = on ? 'none' : '';
        if (!on) return;
        var k = fkey(sh.file), info = _pcbInfo[k], side = ST.real.side || 'top';
        var box = old || document.createElement('div');
        box.id = 'bp-real';
        box.style.cssText = 'height:100%; min-height:300px; display:flex; flex-direction:column; background:#222; border-radius:6px; overflow:hidden;';
        var bar = '<div style="display:flex; gap:4px; align-items:center; padding:6px 8px; background:#2b2b2b; color:#ddd; font-size:11.5px;">'
            + ['top', 'bottom'].map(function (s) { return '<button data-bp-act="pcb-real-side" data-side="' + s + '" style="' + PILL(side === s) + '">' + _esc(s === 'top' ? _t('윗면', 'Top') : _t('아랫면(뒤집어 본 모습)', 'Bottom (flipped)')) + '</button>'; }).join('')
            + '<span style="flex:1; color:#aaa; margin-left:6px;">' + _esc(_t('실물 보기 · tracespace(MIT) — 핀 찍기·넷 고르기는 도면 보기에서', 'Realistic view · tracespace (MIT)')) + '</span>'
            + '<button data-bp-act="pcb-real" style="' + BTN() + '">✕ ' + _esc(_t('도면 보기', 'Drawing view')) + '</button></div>';
        var body = '<div id="bp-real-body" style="flex:1; min-height:0; display:flex; align-items:center; justify-content:center; color:#bbb; font-size:12.5px;">';
        var bk = k + '#' + side;
        if (realBlob[bk]) body += '<img id="bp-real-img" src="' + realBlob[bk] + '" style="max-width:100%; max-height:100%; object-fit:contain;">';
        else if (ST.real.err) body += '<span style="color:#ff8787;">' + _esc(ST.real.err) + '</span>';
        else body += _esc(_t('실물 그림을 만드는 중…', 'Rendering…'));
        box.innerHTML = bar + body + '</div>';
        if (!old) stg.insertBefore(box, stg.firstChild);
        if (!realBlob[bk] && !ST.real.err && !ST.real.busy && info) {
            ST.real.busy = true;
            window._pcbRealistic(info).then(function (r) {
                ['top', 'bottom'].forEach(function (s) { realBlob[k + '#' + s] = URL.createObjectURL(new Blob([r[s]], { type: 'image/svg+xml' })); });
            }, function (e) { if (ST.real) ST.real.err = (e && e.message) || String(e); }).then(function () { if (ST.real) ST.real.busy = false; realPaint(); });
        }
    };
    // 📐 [2026-12-04 사용자 요청 "맞춤은 가로·세로 다 보고"] 그림 비율로 창 안에 통째로 들어가는 폭을 계산한다
    //    (전엔 폭 100% 만이라 세로로 긴 도면·넓은 창에선 아래가 잘렸다). 그림이 아직 안 왔으면 오면 다시.
    // 판 범위를 그림 안 비율 [x0,y0,x1,y1](+4% 여유)로 — 판이 그림의 85% 넘게 차지하면 그냥 전체 맞춤. 돌려 본 자료·'전체 맞춤' 중엔 안 씀
    // 📐 [2026-12-15 사용자 신고 "dxf 파일 열었는데 매우 작게 열림"] 도면 범위에 멀리 떨어진 작은 것(점·작은 사각형)이 있으면
    //    전체 범위가 커져 본 그림이 점처럼 보였다 → 꼭짓점을 거친 격자(48칸)에 찍어 한 칸 띄움까지 이어진 가장 큰 덩어리의 범위.
    //    그 덩어리가 전체 넓이의 절반 안 될 때만 쓴다(테두리·표제란 있는 보통 도면은 그대로). '맞춤' 또 누르면 전체.
    var mainBox = function (G) {
        if (G._main !== undefined) return G._main;
        var s = G.snap, n = s ? s.length / 2 : 0, g = G.g; G._main = null;
        if (n < 20 || !g || !(g.w > 0) || !(g.h > 0)) return null;
        var N = 48, cnt = new Int32Array(N * N), step = Math.max(1, Math.floor(n / 200000));
        var cx = function (x) { return Math.min(N - 1, Math.max(0, Math.floor((x - g.minX) / g.w * N))); }, cy = function (y) { return Math.min(N - 1, Math.max(0, Math.floor((y - g.minY) / g.h * N))); };
        for (var i = 0; i < n; i += step) cnt[cy(s[i * 2 + 1]) * N + cx(s[i * 2])]++;
        var lab = new Int32Array(N * N), best = 0, bestN = 0, tot = 0, nl = 0;
        for (var c = 0; c < N * N; c++) tot += cnt[c];
        for (var c0 = 0; c0 < N * N; c0++) {
            if (!cnt[c0] || lab[c0]) continue;
            var id = ++nl, st = [c0], sum = 0; lab[c0] = id;
            while (st.length) {
                var q = st.pop(), qx = q % N, qy = (q - qx) / N; sum += cnt[q];
                for (var yy = qy - 2; yy <= qy + 2; yy++) for (var xx = qx - 2; xx <= qx + 2; xx++) {
                    if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; var nn = yy * N + xx; if (cnt[nn] && !lab[nn]) { lab[nn] = id; st.push(nn); }
                }
            }
            if (sum > bestN) { bestN = sum; best = id; }
        }
        if (!best || bestN < tot * 0.6) return null;
        var b = [1e18, 1e18, -1e18, -1e18];
        for (var j = 0; j < n; j += step) { var x = s[j * 2], y = s[j * 2 + 1]; if (lab[cy(y) * N + cx(x)] !== best) continue; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
        if (!(b[2] > b[0]) || !(b[3] > b[1]) || (b[2] - b[0]) * (b[3] - b[1]) > g.w * g.h * 0.5) return null;
        return (G._main = b);
    };
    var boardFrac = function () {
        var sh = activeSheet(); if (!sh || !sh.file || ST.fitAll === sh.id || curRot()) return null;
        if (sh.kind !== 'pcb' && sh.kind !== 'dxf' && sh.kind !== 'dwg') return null;
        var k = fkey(sh.file), info = _pcbInfo[k], G = _geo[k]; if (!G || !G.g) return null;
        var b = (sh.kind === 'pcb' && info && info.board) || mainBox(G); if (!b) return null;
        var g = G.g, mx = (b[2] - b[0]) * 0.04 + 0.5, my = (b[3] - b[1]) * 0.04 + 0.5;
        var f = [(b[0] - mx - g.minX) / g.w, (g.minY + g.h - b[3] - my) / g.h, (b[2] + mx - g.minX) / g.w, (g.minY + g.h - b[1] + my) / g.h].map(function (v) { return Math.max(0, Math.min(1, v)); });
        if (f[2] - f[0] > 0.85 && f[3] - f[1] > 0.85) return null;
        return f;
    };
    var applyFit = function () {
        var imr = document.querySelector('#bp-canvas img.bp-img');
        if (imr && curRot()) { if (imr.naturalWidth) rotLayout(); else imr.addEventListener('load', function () { rotLayout(); applyFit(); }, { once: true }); }
        if (!ST.fit) return;
        var st = document.getElementById('bp-stage'), img = document.querySelector('#bp-canvas img.bp-img'), cv = document.getElementById('bp-canvas');
        if (!st || !img || !cv) return;
        if (!img.naturalWidth) { img.addEventListener('load', function () { applyFit(); }, { once: true }); return; }
        var w = st.clientWidth - 20, h = st.clientHeight - 20;
        if (w < 20 || h < 20) return;
        var side = curRot() % 180 !== 0;
        var fitW = Math.min(w, h * (side ? img.naturalHeight / img.naturalWidth : img.naturalWidth / img.naturalHeight));
        var bf = boardFrac();   // 🔌 PCB 자료는 판(외곽)에 맞춘다 — 패널 실크·드릴 도면까지 넣은 전체로 맞추면 판이 작게 보였다(2026-12-15 사용자 요청)
        if (bf) fitW = Math.min(w / (bf[2] - bf[0]), h / ((bf[3] - bf[1]) * img.naturalHeight / img.naturalWidth));
        ST._fitNeed = bf ? fitW / w : 0;
        ST.fitZoom = Math.max(0.05, Math.min(bf ? Math.max(zoomMax(activeSheet()), 40) : zoomMax(activeSheet()), fitW / w));
        cv.style.width = (ST.fitZoom * 100) + '%';
        var bid = bf ? (activeSheet() || {}).id : '', pf = ST._boardFit;
        // 판 가운데로 — 자료가 바뀔 때·맞춤을 누를 때·창 크기가 크게(25% 넘게, ⛶ 등) 바뀔 때만.
        // ⚠️ 다시 그린 직후엔 단추 글자(이모지 → 아이콘)가 바뀌기 전이라 도구 줄이 잠깐 두 줄이 돼 무대 높이가 출렁인다 — 그때마다 되돌리면 끌어 둔 자리를 잃는다
        // 사람이 안 옮겼으면(스크롤이 맞춰 둔 그대로) 작은 크기 변화에도 다시 가운데로 — 도구 줄이 두 줄이 되며 본 그림이 위로 반쯤 벗어났다(2026-12-15)
        var still = pf && pf.id === bid && Math.abs(st.scrollLeft - pf.sx) < 3 && Math.abs(st.scrollTop - pf.sy) < 3;
        if (bf && (!pf || still || pf.id !== bid || Math.abs(w - pf.w) / pf.w > 0.25 || Math.abs(h - pf.h) / pf.h > 0.25)) {
            ST._boardFit = { id: bid, w: w, h: h };
            var ir = img.getBoundingClientRect(), sr0 = st.getBoundingClientRect();
            st.scrollLeft += (ir.left + (bf[0] + bf[2]) / 2 * ir.width) - (sr0.left + st.clientWidth / 2);
            st.scrollTop += (ir.top + (bf[1] + bf[3]) / 2 * ir.height) - (sr0.top + st.clientHeight / 2);
            ST._boardFit.sx = st.scrollLeft; ST._boardFit.sy = st.scrollTop;
        }
        if (!bf) ST._boardFit = null;
        var lb = document.getElementById('bp-zoom-lbl');
        if (lb) lb.textContent = Math.round(ST.fitZoom * 100) + '%';
    };
    // 창 크기가 바뀌면(⛶ 전체 크기·창 끌기) 맞춤을 다시
    if (window.ResizeObserver) {
        var _fitRO = new ResizeObserver(function () { applyFit(); });
        var _fitWatch = setInterval(function () { var b = document.getElementById('bp-right'); if (b) { _fitRO.observe(b); clearInterval(_fitWatch); } }, 1000);
        var _fitStage = null; setInterval(function () { var s = document.getElementById('bp-stage'); if (s && s !== _fitStage) { if (_fitStage) _fitRO.unobserve(_fitStage); _fitRO.observe(s); _fitStage = s; } }, 500);   // 도구 줄 높이가 바뀌어 무대만 줄어도 다시 맞춤
    }
    window.bomPlacementRender = function () { if (isOpen()) renderAll(); };

    // ── 동작 ─────────────────────────────────────────────────────────
    var arm = function (code) {
        if (EXT) { if (!locatePin(code)) _toast('👁 ' + _t('보기 전용 — 이 부품은 표시된 곳이 없습니다.', 'View only — this part has no marks.'), 'info', 1800); return; }
        ST.armRef = null;
        if (ST.armed === code) { ST.armed = ''; renderAll(); return; }
        ST.hlCode = ''; ST.meas.on = false; ST.meas.a = null; ST.meas.b = null;   // 부품을 고르면 치수 재기는 끈다(누르기가 핀 찍기로)
        var sh = activeSheet();
        if (!sh || !(sh.kind === 'image' || sh.kind === 'pdf' || sh.kind === 'office' || sh.kind === 'step' || sh.kind === 'dxf' || sh.kind === 'dwg' || sh.kind === 'pcb')) {
            _toast(_t('먼저 사진·도면을 올리거나 고르세요(3D 는 화면 캡처를 Ctrl+V).', 'Upload or pick a drawing first.'), 'warning');
        }
        // 3D 에서 부품을 먼저 골랐으면(초록) 그 부품에 바로 이 코드를 붙인다
        if (sh && sh.kind === 'step' && window._bp3dAssignSelected && window._bp3dAssignSelected(sh, code)) return;
        var L0 = leftOf(code);
        if (L0.it && !L0.left && sh && sh.kind === 'step') {
            // 3D 는 지정된 부품을 다시 눌러 해제하는 길이 '무장' 이라 막지 않는다 — 새 부품 지정은 js/95 가 같은 판정으로 막는다
            _toast(_t(code + ' 은(는) 이미 ' + L0.have + '/' + L0.need + ' 지정됨 — 지정된 부품을 누르면 해제됩니다.', code + ' fully assigned — click an assigned part to unassign.'), 'info', 3000);
        } else if (L0.it && !L0.left) {
            var dd = data(), at = dd.sheets.filter(function (s) { return (s.marks || []).some(function (m) { return m.code === code; }) || Object.keys(s.parts || {}).some(function (k) { return s.parts[k].code === code; }); })[0];
            if (at) { if (dd.active !== at.id) ST._vwSkip = 1; dd.active = at.id; if (!inCat(at)) ST.cat = 'all'; }
            ST.armed = ''; ST.hlCode = code;
            if (CIR()) pcbSel = null;   // 자동으로 맞은 부품 — 어디인지 보여 주고, 다르면 안내 줄의 단추로 다시 찍는다
            else _toast(fullMsg(L0), 'info', 3500);
            renderAll(); flashListItem(code); if (CIR()) p3dShow(pcbRefsOfCode(code));
            return;
        }
        ST.armed = code; ST.armPt = null; ST.panel = ''; ST.armQty = 1; ST.hlCode = '';
        // 이미 찍힌 핀이 다른 쪽·다른 자료에 있고 지금 자료엔 없으면 그 자료로 넘어간다
        var d = data();
        if (sh && !(sh.marks || []).some(function (m) { return m.code === code; })) {
            var other = d.sheets.filter(function (s) { return (s.marks || []).some(function (m) { return m.code === code; }); })[0];
            if (other && other.id !== sh.id && (ST.filters.done || ST.filters.part)) d.active = other.id;
        }
        renderAll();
    };
    // ⟳ [2026-12-07 사용자 요청 "DWG 회전 보기"] 화면 좌표 ↔ 그림 비율(돌리기 전 그림 기준). 핀·치수·찾기 좌표는 늘 돌리기 전 기준으로 저장된다.
    var rotOf = function (sh) { var r = sh && +sh.rot || 0; return (isCad2d(sh) || isFlat(sh)) && [90, 180, 270].indexOf(r) >= 0 ? r : 0; };
    var curRot = function () { var cv = document.getElementById('bp-canvas'); return cv ? +cv.getAttribute('data-rot') || 0 : 0; };
    var imgFrac = function (img, cx, cy) {
        var r = img.getBoundingClientRect(), u = (cx - r.left) / r.width, v = (cy - r.top) / r.height, ro = curRot();
        return ro === 90 ? { x: v, y: 1 - u } : ro === 180 ? { x: 1 - u, y: 1 - v } : ro === 270 ? { x: 1 - v, y: u } : { x: u, y: v };
    };
    var imgClient = function (img, fx, fy) {
        var r = img.getBoundingClientRect(), ro = curRot();
        var uv = ro === 90 ? [1 - fy, fx] : ro === 180 ? [1 - fx, 1 - fy] : ro === 270 ? [fy, 1 - fx] : [fx, fy];
        return { x: r.left + uv[0] * r.width, y: r.top + uv[1] * r.height };
    };
    var imgPx = function (img) { var r = img.getBoundingClientRect(); return curRot() % 180 ? { w: r.height, h: r.width } : { w: r.width, h: r.height }; };   // 돌리기 전 그림의 화면 크기
    // 돌린 그림 자리 잡기 — 틀(#bp-canvas)은 보이는 모양(가로·세로 바뀜), 안쪽 #bp-rot 은 원래 모양으로 가운데에서 돈다
    var rotLayout = function () {
        var cv = document.getElementById('bp-canvas'), ro = document.getElementById('bp-rot'), img = cv && cv.querySelector('img.bp-img');
        if (!cv || !ro || !img) return;
        var a = curRot();
        if (!a) { cv.style.aspectRatio = ''; ro.style.cssText = ''; return; }
        if (!img.naturalWidth) return;
        var nw = img.naturalWidth, nh = img.naturalHeight, side = a % 180 !== 0;
        cv.style.aspectRatio = side ? nh + ' / ' + nw : nw + ' / ' + nh;
        ro.style.cssText = 'position:absolute; left:50%; top:50%; width:' + (side ? 100 * nw / nh : 100) + '%; transform:translate(-50%,-50%) rotate(' + a + 'deg);';
    };
    var placeAt = function (ev) {
        var img = ev.target;
        var fq = imgFrac(img, ev.clientX, ev.clientY);
        var x = Math.min(1, Math.max(0, fq.x));
        var y = Math.min(1, Math.max(0, fq.y));
        var d = dataW(), sh = activeSheet(d);
        if (!sh) return;
        if (ST.armPt) {
            var mk = (sh.marks || [])[ST.armPt.mi];
            if (mk) { mk.pt = { x: x, y: y }; _dirty(); }
            ST.armPt = null; renderRight();
            return;
        }
        if (!ST.armed) return;
        if (ST.armRef && ST.armRef.code === ST.armed) {   // 📍 자동 위치 보정 — 그 번호의 핀을 여기로(자동 위치보다 우선, 핀을 지우면 자동으로 돌아간다)
            var ar = ST.armRef; ST.armRef = null; ST.armed = ''; ST.hlCode = ar.code;
            d.sheets.forEach(function (s) { s.marks = (s.marks || []).filter(function (m2) { return !(m2.ref === ar.ref && m2.code === ar.code); }); });
            var m3 = { code: ar.code, qty: 1, x: x, y: y, ref: ar.ref, re: 1 }, p3 = pageOf(sh); if (p3 > 1) m3.p = p3;
            sh.marks.push(m3); _dirty(); renderAll();
            _toast('📍 ' + _t(ar.ref + ' 위치를 새로 찍었습니다 — 3D 에도 이 자리로 섭니다(핀을 지우면 자동 위치로)', ar.ref + ' re-placed (delete the pin to go back to automatic)'), 'success', 3500);
            return;
        }
        var L = leftOf(ST.armed, d);
        if (L.it && !L.left) { _toast(fullMsg(L), 'warning', 4000); ST.armed = ''; renderAll(); return; }
        var qty = Math.max(1, Math.min(ST.armQty || 1, L.it ? L.left : (ST.armQty || 1)));
        sh.marks = sh.marks || [];
        var m = { code: ST.armed, qty: qty, x: x, y: y };
        var p = pageOf(sh); if (p > 1) m.p = p;
        sh.marks.push(m);
        _dirty();
        if (L.it && qty >= L.left) ST.armed = '';   // 수량만큼 다 찍으면 끝
        ST.armQty = 1;
        renderAll();
    };
    var pinAct = function (act, mi) {
        var d = dataW(), sh = activeSheet(d);
        var m = sh && (sh.marks || [])[mi];
        if (!m) return;
        if (act === 'del') {
            if (!confirm(_t(m.code + ' 표시를 삭제합니다.', 'Delete the mark for ' + m.code + '?'))) return;
            sh.marks.splice(mi, 1); _dirty(); renderAll(); return;
        }
        if (act === 'qty') {
            var v = prompt(_t(m.code + ' — 이 자리에 있는 수량', m.code + ' — quantity at this spot'), String(m.qty || 1));
            if (v == null) return;
            var n = parseInt(v, 10);
            if (!(n > 0)) { _toast(_t('1 이상의 숫자를 적어 주세요.', 'Enter a number ≥ 1.'), 'warning'); return; }
            var Lq = leftOf(m.code, d);
            if (Lq.it && n > (m.qty || 1) + Lq.left) {
                _toast(_t(m.code + ' — BOM 수량 ' + Lq.need + ' 을(를) 넘습니다. 이 자리엔 최대 ' + ((m.qty || 1) + Lq.left) + '개까지.', 'Exceeds BOM qty ' + Lq.need + '.'), 'warning', 4000);
                return;
            }
            m.qty = n; _dirty(); renderAll(); return;
        }
        if (act === 'pt') {
            if (m.pt) { delete m.pt; _dirty(); renderRight(); return; }
            ST.armPt = { mi: mi }; ST.armed = ''; renderAll();
        }
    };
    var _pinClickTimer = null;
    var dragPin = function (ev, pinEl, mi, isPt) {
        var img = document.querySelector('#bp-canvas img.bp-img');
        if (!img) return;
        var d = dataW(), sh = activeSheet(d), m = sh && sh.marks[mi];
        if (!m) return;
        var sx = ev.clientX, sy = ev.clientY, moved = false;
        var ox = isPt ? m.pt.x : m.x, oy = isPt ? m.pt.y : m.y;
        var line = document.querySelector('#bp-canvas [data-bp-line="' + mi + '"]');
        var onMove = function (e) {
            if (!moved && Math.abs(e.clientX - sx) < 3 && Math.abs(e.clientY - sy) < 3) return;
            moved = true;
            var fq = imgFrac(img, e.clientX, e.clientY);
            var x = Math.min(1, Math.max(0, fq.x));
            var y = Math.min(1, Math.max(0, fq.y));
            pinEl.style.left = (x * 100) + '%'; pinEl.style.top = (y * 100) + '%';
            if (isPt) { m.pt.x = x; m.pt.y = y; if (line) { line.setAttribute('x2', x * 100); line.setAttribute('y2', y * 100); } }
            else { m.x = x; m.y = y; if (line) { line.setAttribute('x1', x * 100); line.setAttribute('y1', y * 100); } }
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (!moved) {   // 누르기 = BOM 행으로 — 두 번 누르기(수량)와 겹치지 않게 잠깐 기다린다
                if (!isPt) { clearTimeout(_pinClickTimer); _pinClickTimer = setTimeout(function () { window.bomPlacementJump(m.code); }, 240); }
                return;
            }
            // 실수로 끌린 이동이 저장되지 않게 — 라벨사양서 부착 위치와 같은 규칙(핀만, 지시선 끝은 묻지 않음)
            if (isPt || confirm(_t('위치를 변경하시겠습니까?', 'Change the position?'))) { _dirty(); return; }
            m.x = ox; m.y = oy;
            pinEl.style.left = (ox * 100) + '%'; pinEl.style.top = (oy * 100) + '%';
            if (line) { line.setAttribute('x1', ox * 100); line.setAttribute('y1', oy * 100); }
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    };

    // 🔍 [2026-12-07 사용자 요청 "DWG 뷰어 기본 기능이 동작되도록"] 도면 보기 기본 조작 — 휠 확대(커서 자리 고정)·끌어서 이동·
    //    가운데 버튼 두 번 = 맞춤. 모든 도면이 CAD 처럼 휠만으로 확대(2026-12-17 — 전엔 PDF·사진만 Ctrl+휠).
    //    벡터 도면은 크게 키워도 선이 깨지지 않아 상한을 크게(P.cadZoomMax).
    var isCad2d = function (sh) { return !!sh && (sh.kind === 'dwg' || sh.kind === 'dxf' || sh.kind === 'pcb'); };
    // 본 그림 맞춤(mainBox)이 16배를 넘으면 거기서 4배 더까지 — 상한이 맞춤보다 작으면 + 를 누를 때 오히려 작아진다
    var zoomMax = function (sh) { return isCad2d(sh) ? Math.max(P.cadZoomMax || 16, Math.min(60, (ST._fitNeed || 0) * 4)) : 4; };
    var zoomAt = function (factor, cx, cy) {
        var st = document.getElementById('bp-stage'), cv = document.getElementById('bp-canvas');
        if (!st || !cv) return;
        var sh = activeSheet();
        var z0 = ST.fit ? ST.fitZoom : ST.zoom;
        var z1 = Math.max(0.05, Math.min(zoomMax(sh), z0 * factor));
        if (Math.abs(z1 - z0) < 1e-4) return;
        var r0 = cv.getBoundingClientRect();
        var fx = r0.width ? (cx - r0.left) / r0.width : 0.5, fy = r0.height ? (cy - r0.top) / r0.height : 0.5;
        ST.fit = false; ST.zoom = z1;
        cv.style.width = (z1 * 100) + '%';
        var r1 = cv.getBoundingClientRect();
        st.scrollLeft += (r1.left + fx * r1.width) - cx;
        st.scrollTop += (r1.top + fy * r1.height) - cy;
        var lb = document.getElementById('bp-zoom-lbl');
        if (lb) lb.textContent = Math.round(z1 * 100) + '%';
    };
    // 📏 [2026-12-07 사용자 요청 "DWG 에서 치수 재기 기능도"] 두 점을 누르면 도면 좌표 거리(js/97 이 준 변환값 geo).
    //    선 꼭짓점에 붙고(화면 12px 안, 격자 색인으로 찾음) Shift 면 수평/수직, Esc 로 취소. 잰 치수는 이 탭 메모리에만(저장 안 함).
    //    ⚠️ 거리는 도면 좌표 그대로다 — 상세도처럼 축척을 바꿔 그린 부분은 CAD 의 거리 재기와 같은 값(축척 반영 안 됨).
    var measGeo = function (sh) { return sh && (sh.kind === 'dxf' || sh.kind === 'dwg' || sh.kind === 'pcb') && sh.file ? _geo[fkey(sh.file)] : flatGeo(sh); };
    // 📐 PDF·사진·오피스 도면 (2026-12-17 사용자 요청 "2D 도 훑어줘" — 치수 재기가 DWG·DXF 에만 있었다)
    //    그림에는 실제 크기가 없으므로 **치수를 아는 두 점**을 한 번 눌러 기준을 정한다(sh.cal[쪽] = 그림 1단위의 mm). 가로 = 1000 단위라 해상도와 무관.
    var isFlat = function (sh) { return !!sh && (sh.kind === 'image' || sh.kind === 'pdf' || sh.kind === 'office'); };
    var flatGeo = function (sh) {
        var img = isFlat(sh) && document.querySelector('#bp-canvas img.bp-img'); if (!img || !img.naturalWidth) return null;
        var mm = (sh.cal || {})[pageOf(sh)] || 0;
        return { flat: true, cal: mm, g: { minX: 0, minY: 0, w: 1000, h: 1000 * img.naturalHeight / img.naturalWidth, units: 'mm', f: mm || 1, noUnit: !mm }, snap: [], circles: [], closed: [], hid: {} };
    };
    var measAdd = function (sh, m) { if (isFlat(sh) && pageOf(sh) > 1) m.pg = pageOf(sh); (sh.meas || (sh.meas = [])).push(m); };
    var flatCal = function (a, b) {   // 두 점 사이 실제 치수를 받아 기준으로
        var d = Math.hypot(b.x - a.x, b.y - a.y); if (!d) return false;
        var t = prompt(_t('두 점 사이의 실제 치수는? (단위를 안 적으면 mm — 예: 120, 4.7in)', 'Real distance between the two points? (mm unless given, e.g. 120, 4.7in)'), '');
        var m = /^\s*([0-9][0-9.,]*)\s*(mm|cm|m|in|ft|")?\s*$/i.exec(String(t || '')), v = m ? parseFloat(m[1].replace(/,/g, '')) : 0;
        if (!(v > 0)) { if (t != null && window.showToast) window.showToast(_t('숫자로 적어 주세요 — 기준은 바뀌지 않았습니다', 'Enter a number — scale unchanged'), 'warning'); return false; }
        var u = (m[2] || 'mm').toLowerCase(), shc = activeSheet(dataW()); if (!shc) return false;
        (shc.cal || (shc.cal = {}))[pageOf(shc)] = v * (UNIT_MM[u === '"' ? 'in' : u] || 1) / d; _dirty();
        if (window.showToast) window.showToast(_t('기준을 맞췄습니다 — 이제 이 쪽에서 치수를 잴 수 있습니다', 'Scale set for this page'), 'success');
        return true;
    };
    var flatBarHtml = function (sh) {
        var cal = (sh.cal || {})[pageOf(sh)], M = ST.meas, n = (sh.meas || []).filter(function (m) { return (m.pg || 1) === pageOf(sh); }).length;
        var b = function (a, md, lb, tip) { return '<button data-bp-act="' + a + '" title="' + _esc(tip) + '" style="' + PILL(M.on && M.mode === md) + '">' + lb + '</button>'; };
        var first = cal ? '' : _t(' — 처음 한 번은 치수를 아는 두 점으로 기준을 맞춥니다', ' — set the scale first');
        return '<div id="bp-flatbar" style="flex-shrink:0; display:flex; flex-wrap:wrap; gap:4px; align-items:center; padding:5px 10px; border-bottom:1px solid var(--ui-cell-line,#e3e8ee); font-size:12px;">'
            + b('measure', 'dist', '📏 ' + _esc(_t('치수', 'Measure')), _t('두 점 사이 거리(Shift = 수평/수직)', 'Distance (Shift = horizontal/vertical)') + first) + b('angle', 'ang', '∠ ' + _esc(_t('각도', 'Angle')), _t('① 꼭짓점 ② 한쪽 팔 ③ 다른 쪽 팔', 'Vertex, then two arms'))
            + b('radius', 'rad', '⌀ ' + _esc(_t('지름', 'Diameter')), _t('원 둘레 위 세 점', 'Three points on the rim') + first) + b('area', 'area', '▱ ' + _esc(_t('면적', 'Area')), _t('꼭짓점을 차례로, 첫 점이나 Enter 로 끝', 'Click vertices; Enter to finish') + first)
            + b('flat-cal', 'cal', '📐 ' + _esc(cal ? _t('기준 다시 맞추기', 'Reset scale') : _t('기준 맞추기', 'Set scale')), _t('도면에 치수가 적힌 두 점을 누르고 그 값을 적으면 나머지를 잴 수 있습니다', 'Click two points of a known dimension and type it'))
            + (cal ? '<select data-bp-measunit title="' + _esc(_t('치수 표시 단위', 'Measurement unit')) + '" style="' + (window._uiSelectStyle ? window._uiSelectStyle(!!measUnitPick()) : '') + '"><option value="">mm</option>' + MEAS_UNITS.slice(1).map(function (x) { return '<option' + (measUnitPick() === x.k ? ' selected' : '') + '>' + x.k + '</option>'; }).join('') + '</select>' : '')
            + (n ? '<button data-bp-act="meas-clear" style="' + BTN() + '">✕ ' + _esc(_t('치수 ' + n + ' 지우기', 'Clear ' + n)) + '</button>' : '')
            + '<span style="display:inline-block; width:1px; height:14px; background:#ddd; margin:0 4px;"></span><button data-bp-act="rot-l" title="' + _esc(_t('왼쪽으로 90° 돌려 보기', 'Rotate left')) + '" style="' + BTN() + '">⟲</button><button data-bp-act="rot-r" title="' + _esc(_t('오른쪽으로 90° 돌려 보기', 'Rotate right')) + '" style="' + BTN() + '">⟳</button>'
            + (M.on && M.mode === 'cal' ? '<span style="color:#7a5200;">' + _esc(_t('도면에 치수가 적힌 두 점을 차례로 누르세요 · Esc 취소', 'Click two points of a known dimension · Esc')) + '</span>' : '') + '</div>';
    };
    var measGrid = function (G) {
        if (G.grid) return G.grid;
        var g = G.g, n = 256, cs = Math.max(g.w, g.h) / n || 1, cells = {}, sn = G.snap;
        for (var i = 0; i < sn.length; i += 2) {
            var key = Math.floor((sn[i] - g.minX) / cs) * 100003 + Math.floor((sn[i + 1] - g.minY) / cs);
            (cells[key] || (cells[key] = [])).push(i);
        }
        return (G.grid = { cs: cs, cells: cells });
    };
    var measSnap = function (G, X, Y, rad) {
        var gr = measGrid(G), g = G.g, sn = G.snap, best = null, bd = rad * rad;
        var cx = Math.floor((X - g.minX) / gr.cs), cy = Math.floor((Y - g.minY) / gr.cs), r = Math.ceil(rad / gr.cs);
        if (r > 40) return null;   // 아주 작게 축소해 반경이 넓으면 붙이지 않는다(칸을 너무 많이 뒤지지 않게)
        for (var ix = cx - r; ix <= cx + r; ix++) for (var iy = cy - r; iy <= cy + r; iy++) {
            var c = gr.cells[ix * 100003 + iy]; if (!c) continue;
            for (var j = 0; j < c.length; j++) { if (G.snapL && G.hid[G.snapL[c[j] / 2]]) continue; var dx = sn[c[j]] - X, dy = sn[c[j] + 1] - Y, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = [sn[c[j]], sn[c[j] + 1]]; } }
        }
        return best;
    };
    // 화면 좌표 → 도면 좌표(붙임·Shift 수평/수직 포함)
    var measPoint = function (ev) {
        var sh = activeSheet(), G = measGeo(sh), img = document.querySelector('#bp-canvas img.bp-img');
        if (!G || !img) return null;
        var r = imgPx(img), g = G.g;
        if (!r.w || !r.h) return null;
        var fq = imgFrac(img, ev.clientX, ev.clientY);
        var X = g.minX + fq.x * g.w, Y = g.minY + g.h - fq.y * g.h;
        var a = ST.meas.mode === 'area' ? ST.meas.pts[ST.meas.pts.length - 1] : ST.meas.a, snapped = false;   // Shift 기준 = 바로 앞 점
        if (ev.shiftKey && a) { if (Math.abs(X - a.x) >= Math.abs(Y - a.y)) Y = a.y; else X = a.x; }
        else { var s0 = measSnap(G, X, Y, 12 * g.w / r.w); if (s0) { X = s0[0]; Y = s0[1]; snapped = true; } }
        return { x: X, y: Y, snap: snapped };
    };
    // 📐 [2026-12-07 사용자 요청 "치수 단위 바꾸는 기능"] 표시 단위 — '' = 도면 단위 그대로. 이 PC 에 기억(gantt_bomplace_measunit).
    //    도면에 단위($INSUNITS)가 없으면 mm 로 본다(사내 도면 기본) — 고르는 칸 말풍선에 그렇다고 적는다.
    var MEAS_UNITS = window.BOMPLACE_MEAS_UNITS = window.BOMPLACE_MEAS_UNITS || [
        { k: 'mm', mm: 1 }, { k: 'cm', mm: 10 }, { k: 'm', mm: 1000 }, { k: 'in', mm: 25.4 }, { k: 'ft', mm: 304.8 }];
    var UNIT_MM = { mm: 1, cm: 10, dm: 100, m: 1000, 'in': 25.4, ft: 304.8, yd: 914.4, mil: 0.0254, 'µin': 0.0000254, 'µm': 0.001 };
    var measUnitPick = function () { try { return localStorage.getItem('gantt_bomplace_measunit') || ''; } catch (e) { return ''; } };
    var measConv = function (g) {   // → { f: 도면 값에 곱할 수, u: 보여 줄 단위 }
        var want = measUnitPick(), from = g.units || 'mm';
        if (g.f) { var w1 = UNIT_MM[want] ? want : 'mm'; return { f: g.f / UNIT_MM[w1], u: g.noUnit ? '?' : w1 }; }   // 그림 도면 — 맞춘 기준으로
        if (!want || !UNIT_MM[want] || !UNIT_MM[from]) return { f: 1, u: g.units || '' };
        return { f: UNIT_MM[from] / UNIT_MM[want], u: want };
    };
    // ⌀ 누른 자리 가까이(tol, 도면 단위) 지나는 원·호 — 호는 그 각도 범위 밖이어도 받는다(같은 원)
    var measCircleAt = function (G, X, Y, tol) {
        var cs = G.circles || [], best = null, bd = tol;
        for (var i = 0; i < cs.length; i++) { var c = cs[i]; if (G.hid && G.hid[c.l]) continue; var d = Math.abs(Math.hypot(X - c.x, Y - c.y) - c.r); if (d < bd) { bd = d; best = c; } }
        return best;
    };
    var measCircum = function (p1, p2, p3) {   // 세 점을 지나는 원(한 줄이면 null)
        var ax = p1.x, ay = p1.y, bx = p2.x, by = p2.y, cx = p3.x, cy = p3.y;
        var d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
        if (Math.abs(d) < 1e-12 * Math.max(1, Math.abs(ax) + Math.abs(bx) + Math.abs(cx))) return null;
        var a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
        var ux = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d, uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
        return { x: ux, y: uy, r: Math.hypot(ax - ux, ay - uy) };
    };
    // ▱ 면적 — 다각형 넓이(신발끈)·둘레, 누른 자리를 감싼 가장 작은 닫힌 도형(원은 근사 다각형과 거의 같으면 원을 쓴다)
    var polyArea = function (pts) { var a = 0; for (var i = 0, n = pts.length; i < n; i++) { var p1 = pts[i], p2 = pts[(i + 1) % n]; a += p1.x * p2.y - p2.x * p1.y; } return Math.abs(a) / 2; };
    var polyPerim = function (pts) { var l = 0; for (var i = 0, n = pts.length; i < n; i++) { var p1 = pts[i], p2 = pts[(i + 1) % n]; l += Math.hypot(p2.x - p1.x, p2.y - p1.y); } return l; };
    var faPts = function (fa) { var o = []; for (var i = 0; i < fa.length; i += 2) o.push({ x: fa[i], y: fa[i + 1] }); if (o.length > 1 && o[0].x === o[o.length - 1].x && o[0].y === o[o.length - 1].y) o.pop(); return o; };
    var inPoly = function (fa, X, Y) {
        var ins = false, n = fa.length / 2;
        for (var i = 0, j = n - 1; i < n; j = i++) {
            var xi = fa[i * 2], yi = fa[i * 2 + 1], xj = fa[j * 2], yj = fa[j * 2 + 1];
            if ((yi > Y) !== (yj > Y) && X < (xj - xi) * (Y - yi) / (yj - yi) + xi) ins = !ins;
        }
        return ins;
    };
    var measAreaPick = function (G, X, Y) {
        var best = null, ba = Infinity, cl = G.closed || [], i;
        for (i = 0; i < cl.length; i++) {
            var fa = cl[i];
            if ((G.hid && G.hid[fa.l]) || !inPoly(fa, X, Y)) continue;
            var ar = polyArea(faPts(fa));
            if (ar > 0 && ar < ba) { ba = ar; best = { fa: fa }; }
        }
        var cs = G.circles || [];
        for (i = 0; i < cs.length; i++) {
            var c = cs[i]; if (c.arc || (G.hid && G.hid[c.l]) || Math.hypot(X - c.x, Y - c.y) > c.r) continue;
            var ca = Math.PI * c.r * c.r;
            if (ca < ba * 1.02) { ba = Math.min(ba, ca); best = { c: c }; }
        }
        return best;
    };
    var measPxTol = function (G) { var img = document.querySelector('#bp-canvas img.bp-img'); var r = img && imgPx(img); return r && r.w ? 12 * G.g.w / r.w : 0; };
    var measFmt = function (v, u) { var a = Math.abs(v); return (a >= 1000 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toFixed(3)) + (u ? ' ' + u : ''); };
    var drawMeasure = function () {
        var cv = document.getElementById('bp-canvas'), old = document.getElementById('bp-meas');
        if (old) old.remove();
        var sh = activeSheet(), G = measGeo(sh), M = ST.meas;
        if (!cv || !G || !sh) return;
        if (M.sid !== sh.id) { M.sid = sh.id; M.a = null; M.b = null; M.pts = []; M.hover = null; M.hoverCirc = null; M.hoverRegion = null; }
        var list = sh.meas || [];
        if (!M.on && !list.length) return;
        var g = G.g, cvt = measConv(g), u = cvt.u, kf = cvt.f;
        var fx = function (p) { return (p.x - g.minX) / g.w * 100; }, fy = function (p) { return (g.minY + g.h - p.y) / g.h * 100; };
        var pgNow = pageOf(sh);
        var segs = list.map(function (m, i) { return { si: i, pg: m.pg || 1, t: m.t, o: m.o, a: m.a, b: m.b, c: m.c, r: m.r, p: m.p, pts: m.pts, live: false }; }).filter(function (m) { return !G.flat || m.pg === pgNow; });
        if (M.on && M.mode === 'area') {
            if (M.pts.length) segs.push({ t: 'area', pts: M.pts.concat(M.hover ? [M.hover] : []), live: true, open: M.pts.length + (M.hover ? 1 : 0) < 3 });
            else if (M.hoverRegion) segs.push(M.hoverRegion.c ? { t: 'area', c: M.hoverRegion.c, r: M.hoverRegion.c.r, live: true } : { t: 'area', pts: faPts(M.hoverRegion.fa), live: true });
        }
        if (M.on && M.mode === 'rad') {
            if (M.a && M.hover) {   // 세 점 원 — 찍은 점 + 지금 자리
                if (M.b) { var cc3 = measCircum(M.a, M.b, M.hover); if (cc3) segs.push({ t: 'rad', c: cc3, r: cc3.r, p: M.hover, live: true }); }
                segs.push({ t: 'pts', pts: [M.a].concat(M.b ? [M.b] : []), live: true });
            } else if (M.hoverCirc && M.hover) {
                var hc = M.hoverCirc, an = Math.atan2(M.hover.y - hc.y, M.hover.x - hc.x);
                segs.push({ t: 'rad', c: hc, r: hc.r, p: { x: hc.x + hc.r * Math.cos(an), y: hc.y + hc.r * Math.sin(an) }, live: true });
            }
        } else if (M.on && M.mode === 'ang') {
            if (M.a && M.b && M.hover) segs.push({ t: 'ang', o: M.a, a: M.b, b: M.hover, live: true });
            else if (M.a && M.hover) segs.push({ t: 'arm', a: M.a, b: M.hover, live: true });
        } else if (M.on && M.a && M.hover) segs.push({ a: M.a, b: M.hover, live: true });
        var svg = '', h = '';
        var ptHtml = function (q) { return '<div class="bm-pt" style="left:' + fx(q) + '%;top:' + fy(q) + '%;"></div>'; };
        var lineHtml = function (q1, q2, live) { return '<line x1="' + fx(q1) + '" y1="' + fy(q1) + '" x2="' + fx(q2) + '" y2="' + fy(q2) + '" stroke="' + (live ? '#495057' : '#1c7ed6') + '" stroke-width="1.6"' + (live ? ' stroke-dasharray="5 4"' : '') + ' vector-effect="non-scaling-stroke"/>'; };
        var delHtml = function (s0) { return s0.live ? '' : '<a data-bm-del="' + s0.si + '" title="' + _esc(_t('이 치수 지우기', 'Delete this measurement')) + '">✕</a>'; };
        segs.forEach(function (s0, si) {
            if (s0.t === 'area') {   // ▱ 채운 도형 + 넓이·둘레
                var col = s0.live ? '#2b8a3e' : '#1c7ed6', A, Pm, ctr, shape = '';
                if (s0.c) {
                    var rg = '';
                    for (var k4 = 0; k4 < 64; k4++) { var t4 = k4 / 64 * 2 * Math.PI, q4 = { x: s0.c.x + s0.r * Math.cos(t4), y: s0.c.y + s0.r * Math.sin(t4) }; rg += (k4 ? ' ' : '') + fx(q4) + ',' + fy(q4); }
                    shape = rg; A = Math.PI * s0.r * s0.r; Pm = 2 * Math.PI * s0.r; ctr = s0.c;
                } else {
                    shape = s0.pts.map(function (q) { return fx(q) + ',' + fy(q); }).join(' ');
                    A = polyArea(s0.pts); Pm = polyPerim(s0.pts);
                    ctr = { x: 0, y: 0 }; s0.pts.forEach(function (q) { ctr.x += q.x / s0.pts.length; ctr.y += q.y / s0.pts.length; });
                    s0.pts.forEach(function (q) { h += ptHtml(q); });
                }
                svg += '<' + (s0.open ? 'polyline' : 'polygon') + ' points="' + shape + '" fill="' + (s0.open ? 'none' : col) + '" fill-opacity="0.12" stroke="' + col + '" stroke-width="1.6"' + (s0.live ? ' stroke-dasharray="5 4"' : '') + ' vector-effect="non-scaling-stroke"/>';
                if (s0.open) return;
                var Ak = A * kf * kf;
                h += '<div class="bm-lbl' + (s0.live ? ' live' : '') + '" data-bm-area="' + Ak + '" style="left:' + fx(ctr) + '%;top:' + fy(ctr) + '%;transform:translate(-50%,-50%);">A ' + _esc(measFmt(Ak, u ? u + '²' : ''))
                    + '<small>' + _esc(_t('둘레 ', 'perim. ')) + _esc(measFmt(Pm * kf, u)) + '</small>' + delHtml(s0, si) + '</div>';
                return;
            }
            if (s0.t === 'pts') { s0.pts.forEach(function (q) { h += ptHtml(q); }); return; }
            if (s0.t === 'rad') {   // ⌀ 원 테두리 + 중심→누른 자리 반지름 선 + R·Ø
                var ring = '';
                for (var k3 = 0; k3 <= 64; k3++) { var t3 = k3 / 64 * 2 * Math.PI, q3 = { x: s0.c.x + s0.r * Math.cos(t3), y: s0.c.y + s0.r * Math.sin(t3) }; ring += (k3 ? ' ' : '') + fx(q3) + ',' + fy(q3); }
                svg += '<polyline points="' + ring + '" fill="none" stroke="' + (s0.live ? '#2b8a3e' : '#1c7ed6') + '" stroke-width="' + (s0.live ? 2 : 1.6) + '"' + (s0.live ? ' stroke-dasharray="5 4"' : '') + ' vector-effect="non-scaling-stroke"/>'
                    + lineHtml(s0.c, s0.p, s0.live);
                var R = s0.r * kf;
                h += ptHtml(s0.c) + '<div class="bm-lbl' + (s0.live ? ' live' : '') + '" data-bm-rad="' + R + '" style="left:' + fx(s0.p) + '%;top:' + fy(s0.p) + '%;">R ' + _esc(measFmt(R, u))
                    + '<small>Ø ' + _esc(measFmt(R * 2, u)) + '</small>' + delHtml(s0, si) + '</div>';
                return;
            }
            if (s0.t === 'arm') { svg += lineHtml(s0.a, s0.b, true); h += ptHtml(s0.a); return; }
            if (s0.t === 'ang') {   // ∠ 꼭짓점 o, 팔 a·b — 사이 각도(0~180°) + 호
                var o = s0.o, ax = s0.a.x - o.x, ay = s0.a.y - o.y, bx = s0.b.x - o.x, by = s0.b.y - o.y;
                var la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
                svg += lineHtml(o, s0.a, s0.live) + lineHtml(o, s0.b, s0.live);
                h += ptHtml(o) + ptHtml(s0.a) + ptHtml(s0.b);
                if (!la || !lb) return;
                var t1 = Math.atan2(ay, ax), d = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);   // a→b 부호 있는 사이각
                var deg = Math.abs(d) * 180 / Math.PI, rr = Math.min(la, lb) * 0.35, arc = '';
                for (var k2 = 0; k2 <= 24; k2++) { var tt = t1 + d * k2 / 24; arc += (k2 ? ' ' : '') + fx({ x: o.x + rr * Math.cos(tt), y: o.y + rr * Math.sin(tt) }) + ',' + fy({ x: o.x + rr * Math.cos(tt), y: o.y + rr * Math.sin(tt) }); }
                svg += '<polyline points="' + arc + '" fill="none" stroke="' + (s0.live ? '#495057' : '#1c7ed6') + '" stroke-width="1.6" vector-effect="non-scaling-stroke"/>';
                var tm = t1 + d / 2, lp = { x: o.x + rr * 1.5 * Math.cos(tm), y: o.y + rr * 1.5 * Math.sin(tm) };
                h += '<div class="bm-lbl' + (s0.live ? ' live' : '') + '" data-bm-ang="' + deg + '" style="left:' + fx(lp) + '%;top:' + fy(lp) + '%;">∠ ' + deg.toFixed(2) + '°'
                    + '<small>' + _esc(_t('보각 ', 'suppl. ')) + (180 - deg).toFixed(2) + '°</small>' + delHtml(s0, si) + '</div>';
                return;
            }
            svg += '<line x1="' + fx(s0.a) + '" y1="' + fy(s0.a) + '" x2="' + fx(s0.b) + '" y2="' + fy(s0.b) + '" stroke="' + (s0.live ? '#495057' : '#1c7ed6') + '" stroke-width="1.6"' + (s0.live ? ' stroke-dasharray="5 4"' : '') + ' vector-effect="non-scaling-stroke"/>';
            var dx = (s0.b.x - s0.a.x) * kf, dy = (s0.b.y - s0.a.y) * kf, L = Math.sqrt(dx * dx + dy * dy);
            h += '<div class="bm-pt" style="left:' + fx(s0.a) + '%;top:' + fy(s0.a) + '%;"></div><div class="bm-pt" style="left:' + fx(s0.b) + '%;top:' + fy(s0.b) + '%;"></div>'
                + '<div class="bm-lbl' + (s0.live ? ' live' : '') + '" data-bm-len="' + L + '" style="left:' + (fx(s0.a) + fx(s0.b)) / 2 + '%;top:' + (fy(s0.a) + fy(s0.b)) / 2 + '%;">' + _esc(measFmt(L, u))
                + '<small>ΔX ' + _esc(measFmt(Math.abs(dx), '')) + ' · ΔY ' + _esc(measFmt(Math.abs(dy), '')) + '</small>'
                + delHtml(s0, si) + '</div>';
        });
        if (M.on && M.hover && !M.a) h += '<div class="bm-pt' + (M.hover.snap ? ' snap' : '') + '" style="left:' + fx(M.hover) + '%;top:' + fy(M.hover) + '%;"></div>';
        else if (M.on && M.hover && M.hover.snap) h += '<div class="bm-pt snap" style="left:' + fx(M.hover) + '%;top:' + fy(M.hover) + '%;"></div>';
        var ov = document.createElement('div');
        ov.id = 'bp-meas';
        ov.innerHTML = '<svg style="position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;" viewBox="0 0 100 100" preserveAspectRatio="none">' + svg + '</svg>' + h;
        (document.getElementById('bp-rot') || cv).appendChild(ov);
    };
    var measClick = function (ev) {
        var p = measPoint(ev); if (!p) return;
        var M = ST.meas;
        var rd = function (q) { return { x: Math.round(q.x * 1e6) / 1e6, y: Math.round(q.y * 1e6) / 1e6 }; };
        if (M.mode === 'area') {   // ▱ 첫 누르기가 꼭짓점에 안 붙으면 = 그 자리를 감싼 닫힌 도형, 붙으면 = 다각형 찍기 시작
            if (!M.pts.length) {
                var G4 = measGeo(activeSheet()), reg = !p.snap && G4 ? measAreaPick(G4, p.x, p.y) : null;
                if (reg) {
                    var shP = activeSheet(dataW());
                    if (shP) {
                        measAdd(shP, reg.c ? { t: 'area', c: rd(reg.c), r: Math.round(reg.c.r * 1e6) / 1e6 } : { t: 'area', pts: faPts(reg.fa).map(rd) });
                        _dirty();
                    }
                    M.hoverRegion = null; M.hover = p; renderRight(); return;
                }
                M.pts = [p]; M.hover = p; M.hoverRegion = null; drawMeasure(); return;
            }
            var f0 = M.pts[0], lst = M.pts[M.pts.length - 1], tolA = measPxTol(measGeo(activeSheet()));
            if (M.pts.length >= 3 && Math.hypot(p.x - f0.x, p.y - f0.y) <= tolA) { measAreaFinish(); return; }
            if (p.x !== lst.x || p.y !== lst.y) M.pts.push(p);
            M.hover = p; drawMeasure(); return;
        }
        if (M.mode === 'rad') {   // ⌀ 원·호를 누르면 바로, 아니면 둘레 위 세 점
            var G2 = measGeo(activeSheet()), hit = !M.a && G2 ? measCircleAt(G2, p.x, p.y, measPxTol(G2)) : null, circ = null;
            if (hit) circ = hit;
            else if (!M.a) { M.a = p; M.hover = p; drawMeasure(); return; }
            else if (!M.b) { if (p.x !== M.a.x || p.y !== M.a.y) M.b = p; M.hover = p; drawMeasure(); return; }
            else {
                circ = measCircum(M.a, M.b, p);
                if (!circ) { if (window.showToast) window.showToast(_t('세 점이 한 줄 위에 있어 원을 만들 수 없습니다', 'The three points are on one line'), 'warning'); return; }
            }
            var an2 = Math.atan2(p.y - circ.y, p.x - circ.x), shR = activeSheet(dataW());
            if (shR) {
                measAdd(shR, { t: 'rad', c: rd(circ), r: Math.round(circ.r * 1e6) / 1e6, p: rd({ x: circ.x + circ.r * Math.cos(an2), y: circ.y + circ.r * Math.sin(an2) }), by: hit ? 'pick' : '3pt' });
                _dirty();
            }
            M.a = null; M.b = null; M.hover = p; M.hoverCirc = null; renderRight(); return;
        }
        if (M.mode === 'ang') {   // ∠ ① 꼭짓점 ② 한쪽 팔 ③ 다른 쪽 팔 → 저장
            if (!M.a) M.a = p;
            else if (!M.b) { if (p.x !== M.a.x || p.y !== M.a.y) M.b = p; }
            else {
                if (p.x !== M.a.x || p.y !== M.a.y) {
                    var shA = activeSheet(dataW());
                    if (shA) { measAdd(shA, { t: 'ang', o: rd(M.a), a: rd(M.b), b: rd(p) }); _dirty(); }
                    M.a = null; M.b = null; M.hover = p; renderRight(); return;
                }
            }
            M.hover = p; drawMeasure(); return;
        }
        if (M.mode === 'cal' && M.a) {
            var okc = flatCal(M.a, p); M.a = null; M.hover = null;
            if (okc) { M.mode = M.next || 'dist'; M.next = ''; }
            renderRight(); return;
        }
        if (!M.a) { M.a = p; M.hover = p; }
        else {
            if (p.x !== M.a.x || p.y !== M.a.y) {   // 💾 [2026-12-07 사용자 요청 "잰 치수 저장되게"] 자료에 저장 — 도면 좌표라 확대·창 크기와 무관, Ctrl+Z 로 되돌림
                var shw = activeSheet(dataW());
                if (shw) { measAdd(shw, { a: rd(M.a), b: rd(p) }); _dirty(); }
            }
            M.a = null; M.hover = p; renderRight(); return;
        }
        drawMeasure();
    };
    var measAreaFinish = function () {
        var M = ST.meas;
        if (M.pts.length >= 3) {
            var rd2 = function (q) { return { x: Math.round(q.x * 1e6) / 1e6, y: Math.round(q.y * 1e6) / 1e6 }; };
            var shQ = activeSheet(dataW());
            if (shQ) { measAdd(shQ, { t: 'area', pts: M.pts.map(rd2) }); _dirty(); }
        }
        M.pts = []; renderRight();
    };
    var _measRaf = 0;
    var measMove = function (ev) {
        if (!ST.meas.on || !ev.target.closest || !ev.target.closest('#bp-canvas')) return;
        if (_measRaf) return;
        var e2 = { clientX: ev.clientX, clientY: ev.clientY, shiftKey: ev.shiftKey };
        _measRaf = requestAnimationFrame(function () {
            _measRaf = 0; var p = measPoint(e2); if (!p) return;
            ST.meas.hover = p;
            if (ST.meas.mode === 'area' && !ST.meas.pts.length) { var G5 = measGeo(activeSheet()); ST.meas.hoverRegion = G5 && !p.snap ? measAreaPick(G5, p.x, p.y) : null; }
            if (ST.meas.mode === 'rad' && !ST.meas.a) { var G3 = measGeo(activeSheet()); ST.meas.hoverCirc = G3 ? measCircleAt(G3, p.x, p.y, measPxTol(G3)) : null; }
            drawMeasure();
        });
    };
    var _panSwallow = false, _midLast = 0;
    var zoomBox = function (ev, st) {
        var sx = ev.clientX, sy = ev.clientY, moved = false, bx = null;
        var onMove = function (e) {
            if (!moved && Math.abs(e.clientX - sx) < 5 && Math.abs(e.clientY - sy) < 5) return;
            if (!moved) { moved = true; bx = document.createElement('div'); bx.className = 'bp-zoombox'; document.body.appendChild(bx); }
            bx.style.left = Math.min(sx, e.clientX) + 'px'; bx.style.top = Math.min(sy, e.clientY) + 'px';
            bx.style.width = Math.abs(e.clientX - sx) + 'px'; bx.style.height = Math.abs(e.clientY - sy) + 'px';
        };
        var onUp = function (e) {
            document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp);
            if (bx) bx.remove();
            if (!moved) return;
            _panSwallow = true; setTimeout(function () { _panSwallow = false; }, 0);
            var cv = document.getElementById('bp-canvas'); if (!cv) return;
            var r0 = cv.getBoundingClientRect(), x0 = Math.min(sx, e.clientX), x1 = Math.max(sx, e.clientX), y0 = Math.min(sy, e.clientY), y1 = Math.max(sy, e.clientY);
            var fx0 = (x0 - r0.left) / r0.width, fx1 = (x1 - r0.left) / r0.width, fy0 = (y0 - r0.top) / r0.height, fy1 = (y1 - r0.top) / r0.height;
            var z0 = ST.fit ? ST.fitZoom : ST.zoom, f = Math.min((st.clientWidth - 20) / (x1 - x0), (st.clientHeight - 20) / (y1 - y0));
            var z1 = Math.max(0.05, Math.min(zoomMax(activeSheet()), z0 * f));
            ST.fit = false; ST.zoom = z1; cv.style.width = (z1 * 100) + '%';
            var r1 = cv.getBoundingClientRect(), sr = st.getBoundingClientRect();
            st.scrollLeft += (r1.left + (fx0 + fx1) / 2 * r1.width) - (sr.left + st.clientWidth / 2);
            st.scrollTop += (r1.top + (fy0 + fy1) / 2 * r1.height) - (sr.top + st.clientHeight / 2);
            var lb = document.getElementById('bp-zoom-lbl'); if (lb) lb.textContent = Math.round(z1 * 100) + '%';
        };
        ev.preventDefault();
        document.addEventListener('mousemove', onMove); document.addEventListener('mouseup', onUp);
    };
    var wireView = function (box) {
        box.addEventListener('mousedown', function (ev) { if (ev.target.id === 'bp-split-bar' && ev.button === 0) ngBarDown(ev); }, true);
        box.addEventListener('dblclick', function (ev) { if (ev.target.id !== 'bp-split-bar') return; NG.ratio[NG._lay] = 50; document.getElementById('bp-ng').style.flexBasis = '50%'; ngRatioSave(); });
        box.addEventListener('mousemove', measMove);
        box.addEventListener('input', function (ev) { if (ev.target.id === 'bp-find-in') findRun(ev.target.value); });
        box.addEventListener('keydown', function (ev) { if (ev.target.id === 'bp-pcb-q' && ev.key === 'Enter') { ev.preventDefault(); pcbFind(ev.target.value); } else if (ev.key === 'Escape' && pcbSel && ev.target.id !== 'bp-find-in') { pcbSel = null; pcbRefresh(activeSheet()); } });
        box.addEventListener('keydown', function (ev) {
            if (ev.target.id !== 'bp-find-in') return;
            if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); if (!(ST.find && ST.find.hits && ST.find.hits.length)) findRun(ev.target.value); findGo(ev.shiftKey ? -1 : (ST.find._went ? 1 : 0)); ST.find._went = true; }
            else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); ev.target.value = ''; findRun(''); }
            else ST.find && (ST.find._went = false);
        });
        box.addEventListener('mousemove', function (ev) {   // ⌖ 커서 좌표(표시 단위로)
            var xy = document.getElementById('bp-xy'); if (!xy) return;
            var G = measGeo(activeSheet()), img = ev.target.closest && ev.target.closest('#bp-canvas') && document.querySelector('#bp-canvas img.bp-img');
            if (!G || !G.g || !img) { xy.textContent = ''; return; }
            var fq = imgFrac(img, ev.clientX, ev.clientY), g = G.g, cvt = measConv(g);
            var X = (g.minX + fq.x * g.w) * cvt.f, Y = (g.minY + g.h - fq.y * g.h) * cvt.f;
            xy.textContent = 'X ' + X.toFixed(2) + '  Y ' + Y.toFixed(2) + (cvt.u ? ' ' + cvt.u : '');
        });
        box.addEventListener('wheel', function (ev) {
            var st = ev.target.closest && ev.target.closest('#bp-stage');
            if (!st || !document.getElementById('bp-canvas')) return;
            if (!isCad2d(activeSheet()) && !isFlat(activeSheet()) && !ev.ctrlKey) return;
            ev.preventDefault();
            zoomAt(ev.deltaY < 0 ? 1.2 : 1 / 1.2, ev.clientX, ev.clientY);
        }, { passive: false });
        box.addEventListener('mousedown', function (ev) {
            var st = ev.target.closest && ev.target.closest('#bp-stage');
            if (!st || !document.getElementById('bp-canvas')) return;
            if (ev.target.closest('[data-bp-pin], [data-bp-pt], [data-bp-pinact], button, a, input, select')) return;
            var mid = ev.button === 1;
            if (ev.button === 0 && ev.shiftKey) { zoomBox(ev, st); return; }   // Shift+끌기 = 그 영역 확대
            if (!mid && (ev.button !== 0 || ST.armed || ST.armPt)) return;   // 찍는 중엔 왼쪽 누르기 = 핀 찍기 그대로
            if (mid) {
                ev.preventDefault();   // 가운데 버튼 자동 스크롤 막기
                var now = Date.now();
                if (now - _midLast < 350) { _midLast = 0; ST.fit = true; applyFit(); return; }
                _midLast = now;
            }
            var sx = ev.clientX, sy = ev.clientY, sl = st.scrollLeft, stp = st.scrollTop, moved = false;
            var onMove = function (e) {
                if (!moved && Math.abs(e.clientX - sx) < 4 && Math.abs(e.clientY - sy) < 4) return;
                if (!moved) { moved = true; st.classList.add('bp-panning'); }
                st.scrollLeft = sl - (e.clientX - sx); st.scrollTop = stp - (e.clientY - sy);
            };
            var onUp = function () {
                document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp);
                st.classList.remove('bp-panning');
                if (moved) { _panSwallow = true; setTimeout(function () { _panSwallow = false; }, 0); }   // 끈 뒤 클릭(핀 찍기) 삼키기
            };
            document.addEventListener('mousemove', onMove); document.addEventListener('mouseup', onUp);
        });
        box.addEventListener('click', function (ev) { if (_panSwallow) { _panSwallow = false; ev.stopPropagation(); ev.preventDefault(); } }, true);
        box.addEventListener('auxclick', function (ev) { if (ev.button === 1 && ev.target.closest && ev.target.closest('#bp-stage')) ev.preventDefault(); });
    };

    var wire = function (ov) {
        var box = ov.querySelector('#bomplace-box');
        wireView(box);
        box.addEventListener('mousedown', function (ev) {
            var t = ev.target;
            if (t.closest('[data-bp-pinact]')) return;
            var pt = t.closest('[data-bp-pt]');
            if (pt) { ev.preventDefault(); ev.stopPropagation(); dragPin(ev, pt, +pt.getAttribute('data-bp-pt'), true); return; }
            var pin = t.closest('[data-bp-pin]');
            if (pin) { ev.preventDefault(); ev.stopPropagation(); dragPin(ev, pin, +pin.getAttribute('data-bp-pin'), false); }
        });
        box.addEventListener('click', function (ev) {
            var t = ev.target, a;
            if ((a = t.closest('[data-bp-pinact]'))) { ev.stopPropagation(); pinAct(a.getAttribute('data-bp-pinact'), +a.getAttribute('data-mi')); return; }
            if ((a = t.closest('[data-bp-code]'))) {
                ev.stopPropagation();
                var cc = a.getAttribute('data-bp-code');
                if (a.closest('#bp-list') && !(ST.jump && ST.jump.code === cc)) locatePin(cc);   // 목록 코드 = BOM 행 + 도면 그 자리
                window.bomPlacementJump(cc); return;
            }
            if ((a = t.closest('[data-bp-skip]'))) {
                ev.stopPropagation();
                var d0 = dataW(), c0 = a.getAttribute('data-bp-skip');
                if (d0.skip[c0]) delete d0.skip[c0]; else d0.skip[c0] = true;
                _dirty(); renderLeft(); return;
            }
            if ((a = t.closest('[data-bp-item]'))) {
                var ic = a.getAttribute('data-bp-item');
                if (ST.chipPick) {   // 🏷 칩 고르는 중 — 누르면 그 코드 칩을 켜고 끈다(켜면 초록으로 어디인지 보여 준다)
                    if (ST.chipPick[ic]) { delete ST.chipPick[ic]; if (ST.hlCode === ic) ST.hlCode = ''; }
                    else { ST.chipPick[ic] = 1; ST.hlCode = ic; }
                    renderAll(); paintHl(); return;
                }
                arm(ic); return;
            }
            if ((a = t.closest('[data-bp-cat-f]'))) { ST.cat = a.getAttribute('data-bp-cat-f'); ST.armPt = null; if (CIR()) { ST.p3d = null; ST.real = null; ST._vwCat = 1; } if (ST.panel !== 'auto') ST.panel = ''; renderRight(); return; }
            if ((a = t.closest('[data-bp-filter]'))) { var fk = a.getAttribute('data-bp-filter'); if (fk === 'all') ST.filters = {}; else if (ST.filters[fk]) delete ST.filters[fk]; else ST.filters[fk] = 1; renderAll(); return; }
            if ((a = t.closest('.bp-tab-del'))) { ev.stopPropagation(); _actEl = a; act('sheet-del'); _actEl = null; return; }
            if ((a = t.closest('[data-bp-sheet]'))) {
                var d1 = dataW(); d1.active = a.getAttribute('data-bp-sheet'); ST.panel = ''; ST.armPt = null;
                renderRight(); return;
            }
            if ((a = t.closest('[data-bp-layer]'))) { ev.stopPropagation(); layerToggle(a.getAttribute('data-bp-layer')); return; }
            if ((a = t.closest('[data-bm-del]'))) {   // 📏 치수 하나 지우기(Ctrl+Z 로 되살림)
                ev.stopPropagation();
                var shd = activeSheet(dataW()), di = +a.getAttribute('data-bm-del');
                if (shd && shd.meas && shd.meas[di]) { shd.meas.splice(di, 1); if (!shd.meas.length) delete shd.meas; _dirty(); }
                renderRight(); return;
            }
            if (ST.meas.on && t.closest('#bp-canvas') && measGeo(activeSheet())) { measClick(ev); return; }
            if (t.matches && t.matches('img.bp-img')) { if (!ST.armed && !ST.armPt && pcbClick(ev)) return; placeAt(ev); return; }
            if ((a = t.closest('[data-bp-act="unit-pick"]'))) { unitPick(a, ev); return; }
            if ((a = t.closest('[data-bp-act="part-unit"]'))) { ev.stopPropagation(); partUnitPick(a); return; }
            if ((a = t.closest('[data-bp-act="part-pick"]'))) { ev.stopPropagation(); partPick(a); return; }
            if ((a = t.closest('[data-bp-act]'))) { _actEl = a; act(a.getAttribute('data-bp-act')); _actEl = null; }
        });
        box.addEventListener('click', function (ev) { if (ev.target.closest && ev.target.closest('[data-bp-cand-cat]')) ev.preventDefault(); }, true);
        box.addEventListener('contextmenu', function (ev) {   // 🏷 칩 오른쪽 클릭 = 숨기기/지정 지우기 (2D 핀 · 3D 칩)
            var c = ev.target.closest && ev.target.closest('[data-b3code], [data-bp-pin]');
            if (!c) return;
            ev.preventDefault(); ev.stopPropagation();
            var code = c.getAttribute('data-b3code');
            if (!code) { var sh0 = activeSheet(); var mk = sh0 && (sh0.marks || [])[+c.getAttribute('data-bp-pin')]; code = mk && mk.code; }
            chipMenu(ev, code);
        });
        box.addEventListener('dblclick', function (ev) {
            if (ST.meas.on && ST.meas.mode === 'area' && ST.meas.pts.length && ev.target.closest('#bp-canvas')) { measAreaFinish(); return; }
            if (ev.target.closest('#bomplace-drag') && !ev.target.closest('button')) { window.bomPlacementMax(); return; }
            var a = ev.target.closest('.bp-tab-del') ? null : ev.target.closest('[data-bp-sheet]');
            if (a) {
                var d = dataW(), sh = sheetById(d, a.getAttribute('data-bp-sheet'));
                if (!sh) return;
                var v = prompt(_t('자료 이름', 'Sheet name'), sh.title || '');
                if (v != null && v.trim()) { sh.title = v.trim(); _dirty(); renderRight(); }
                return;
            }
            var pin = ev.target.closest('[data-bp-pin]');
            if (pin) { clearTimeout(_pinClickTimer); pinAct('qty', +pin.getAttribute('data-bp-pin')); }
        });
        box.addEventListener('change', function (ev) {
            if (ev.target.matches('[data-bp-extunit]')) { extSetUnit(ev.target.value); return; }
            if (ev.target.matches('[data-bp-sort]')) { ST.sort.k = ev.target.value; sortSave(); renderLeft(); return; }
            if (ev.target.matches('[data-bp-pr]')) {   // 🖨 인쇄 설정 — 이 PC 에 기억
                var ps = prSet(); ps[ev.target.getAttribute('data-bp-pr')] = ev.target.value; prSave(ps); renderRight(); return;
            }
            if (ev.target.matches('[data-bp-measunit]')) {
                try { if (ev.target.value) localStorage.setItem('gantt_bomplace_measunit', ev.target.value); else localStorage.removeItem('gantt_bomplace_measunit'); } catch (e) { /* 무시 */ }
                renderRight(); return;
            }
            if (ev.target.matches('[data-bp-cat]')) {
                var sh = activeSheet(dataW());
                if (sh) { sh.cat = ev.target.value; _dirty(); if (ST.cat !== 'all') ST.cat = sh.cat; renderRight(); }
            }
        });
        var fi = box.querySelector('#bp-file');
        fi.addEventListener('change', function () {
            addFiles(fi.files, {}).then(function () { fi.value = ''; });
        });
        // 끌어다 놓기 — 앱 전역 드롭(js/04f, 엑셀 통째 불러오기)이 같이 돌지 않게 막는다
        box.addEventListener('dragover', function (ev) { ev.preventDefault(); ev.stopPropagation(); });
        box.addEventListener('drop', function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            var fs = ev.dataTransfer && ev.dataTransfer.files;
            if (fs && fs.length === 1 && p3dTake(fs[0], p3dRefAt(ev.clientX, ev.clientY))) return;
            if (fs && fs.length) addFiles(fs, {});
        });
    };
    // ── 🏷 칩 숨기기 · 지정 지우기 (2026-12-07 사용자 요청 "3D 파일과 표가 안 맞는 건 지우거나 숨기기") ──
    //    숨기기 = 이 자료에서 칩만 안 그린다(sheet.hideCodes, 저장 — 수량은 그대로 센다)
    //    지우기 = 이 자료에서 그 코드의 핀·3D 지정·하네스 코드를 뗀다. 이름으로 자동 지정됐던 3D 부품은 다시 붙지 않게 sheet.noAuto 에 적는다.
    var codeDelInSheet = function (sh, code) {
        var n = 0;
        sh.marks = (sh.marks || []).filter(function (m) { if (m.code === code) { n++; return false; } return true; });
        Object.keys(sh.parts || {}).forEach(function (k) {
            var a = sh.parts[k];
            if (a.code !== code) return;
            if (a.auto) { sh.noAuto = sh.noAuto || {}; sh.noAuto[a.inst || k] = 1; }
            delete sh.parts[k]; n++;
        });
        (sh.harness || []).forEach(function (h) { if (h.code === code) { h.code = ''; n++; } });
        if (sh.hideCodes) { delete sh.hideCodes[code]; if (!Object.keys(sh.hideCodes).length) delete sh.hideCodes; }
        return n;
    };
    var orphanDelAll = function () {
        var codes = {}; level1().forEach(function (it) { codes[it.code] = 1; });
        var d = dataW(), list = {}, n = 0;
        d.sheets.forEach(function (sh) {
            (sh.marks || []).forEach(function (m) { if (!codes[m.code]) list[m.code] = 1; });
            Object.keys(sh.parts || {}).forEach(function (k) { var c = sh.parts[k].code; if (c && !codes[c]) list[c] = 1; });
        });
        var ks = Object.keys(list);
        if (!ks.length) return;
        if (!confirm(_t('BOM 1레벨에 없는 코드 ' + ks.length + '개(' + ks.slice(0, 8).join(', ') + (ks.length > 8 ? ' …' : '') + ')의 표시·3D 지정을 모든 자료에서 지웁니다.\n(Ctrl+Z 로 되돌릴 수 있습니다)', 'Delete marks for ' + ks.length + ' code(s) not in the BOM?'))) return;
        d.sheets.forEach(function (sh) { ks.forEach(function (c) { n += codeDelInSheet(sh, c); }); });
        _dirty(); _toast(_t('표시 ' + n + '개를 지웠습니다.', n + ' mark(s) removed.'), 'success');
        renderAll(); paintHl();
    };
    var ctxClose = function () { var m = document.querySelector('#bomplace-box .bp-ctx'); if (m) m.remove(); };
    var chipMenu = function (ev, code) {
        ctxClose();
        var sh = activeSheet(dataW());
        if (!sh || !code) return;
        var inBom = level1().some(function (it) { return it.code === code; });
        var m = document.createElement('div');
        m.className = 'bp-ctx';
        m.innerHTML = '<div class="t">' + _esc(code) + (inBom ? '' : ' · ' + _t('BOM 에 없음', 'not in BOM')) + '</div>'
            + '<div data-bp-ctx="hide">🙈 ' + _esc(_t('이 자료에서 칩 숨기기', 'Hide this chip here')) + '</div>'
            + '<div data-bp-ctx="del" style="color:#c92a2a;">🗑️ ' + _esc(_t('이 자료에서 지정 지우기', 'Delete its marks here')) + '</div>';
        document.getElementById('bomplace-box').appendChild(m);
        var r = m.getBoundingClientRect();
        m.style.left = Math.min(ev.clientX, window.innerWidth - r.width - 6) + 'px';
        m.style.top = Math.min(ev.clientY, window.innerHeight - r.height - 6) + 'px';
        m.addEventListener('click', function (e) {
            var k = e.target.closest('[data-bp-ctx]');
            if (!k) return;
            e.stopPropagation();
            var s2 = activeSheet(dataW());
            if (!s2) { ctxClose(); return; }
            if (k.getAttribute('data-bp-ctx') === 'hide') {
                s2.hideCodes = s2.hideCodes || {}; s2.hideCodes[code] = true;
                _toast(_t(code + ' 칩을 이 자료에서 숨겼습니다 — 위 🙈 숨긴 칩 · 보이기로 되돌립니다.', code + ' hidden here.'), 'info');
            } else {
                var n = codeDelInSheet(s2, code);
                _toast(_t(code + ' 표시 ' + n + '개를 이 자료에서 지웠습니다 (Ctrl+Z 되돌리기).', n + ' mark(s) removed.'), 'success');
            }
            if (ST.hlCode === code) ST.hlCode = '';
            ctxClose(); _dirty(); renderAll(); paintHl();
        });
    };
    window._bpChipMenu = chipMenu;
    document.addEventListener('mousedown', function (e) { if (!e.target.closest || !e.target.closest('.bp-ctx')) ctxClose(); }, true);

    var act = async function (a) {
        if (a === 'ext-pick') { extPick(); return; }
        if (a === 'ext-back') { extEnd(); return; }
        if (a === 'part-sap') { partSapBom(); return; }
        if (a === 'pcb-clear') { pcbSel = null; pcbRefresh(activeSheet()); return; }
        if (a === 'pcb-autopin') { pcbAutoPin(); return; }
        if (a === 'netgraph') { ST.ngOpen = !ST.ngOpen; NG.side = pcbSel || NG.cur ? 'ng' : 'board'; renderRight(); return; }   // 아직 고른 게 없으면 도면부터(하나만 크게일 때)
        if (a === 'ng-swap') { ngSwap(); return; }
        if (a === 'ng-lay') { if (_actEl) ngLayPick(_actEl); return; }
        if (a === 'ng-all') { NG.all = true; ngPaint(activeSheet()); return; }
        if (a === 'ng-back') {
            var pv = NG.hist.pop(), shB = activeSheet(); if (!pv) return;
            NG.view = pv.view; NG.cur = pv.t; NG.exp = {}; NG.all = false; ngPaint(shB);
            if (pv.t && !pv.view) { NG._from = true; try { pcbShow(shB, pv.t.ref || '', pv.t.ref ? '' : pv.t.net); } finally { NG._from = false; } }
            return;
        }
        if (a === 'ng-fit') { if (NG.m) NG.m.fit(); return; }
        if (a === 'ng-center') { var pc = NG.pick; if (pc) ngCenter(pc.ref ? { ref: pc.ref } : { net: pc.net }); return; }
        if (a === 'ng-depth') { NG.depth = NG.depth % 3 + 1; NG.sig = ''; try { localStorage.setItem('gantt_bomplace_ngdepth', String(NG.depth)); } catch (e) { /* 이번 화면만 */ } ngPaint(activeSheet()); return; }
        if (a === 'ng-whole' || a === 'ng-sch') {
            var vw = a === 'ng-sch' ? 'sch' : 'whole', off = NG.view === vw; NG.view = off ? '' : vw; NG.exp = {};
            if (off && NG.pick) NG.cur = NG.pick.ref ? { ref: NG.pick.ref } : { net: NG.pick.net };
            ngPaint(activeSheet());
            if (NG.pick) ngMark({ blink: true, reveal: vw === 'sch' && !off });
            return;
        }
        if (a === 'tools') {
            ST.toolsOpen = !(ST.toolsOpen || ST.meas.on); if (!ST.toolsOpen) ST.meas.on = false;
            try { localStorage.setItem('gantt_bomplace_tools', ST.toolsOpen ? '1' : '0'); } catch (e) { /* 이번 화면만 */ }
            renderRight(); return;
        }
        if (a === 're-place') {
            var rf = _actEl && _actEl.getAttribute('data-ref'), cd = ST.hlCode; if (!rf || !cd) return;
            if (ST.cat === 'model3d') ST.cat = 'all'; ST.p3d = null; ST.real = null;   // 도면 위에서 찍는다
            ST.meas.on = false; ST.armed = cd; ST.armRef = { code: cd, ref: rf }; ST.armPt = null; renderAll(); return;
        }
        if (a === 'p3-lib') { if (window.pcb3dLibOpen) window.pcb3dLibOpen(); return; }
        if (a === 'p3-models') {
            if (!_p3d || !_p3d.mount) return; var mt3 = _p3d.mount, rf = pcbSel && pcbSel.ref, rw3 = rf && window._pcbDimsRows(mt3).filter(function (r) { return !r.ghost && r.refs.indexOf(rf) >= 0; })[0];
            _p3d.dims = true; p3dDims();
            if (rw3) { var bi = [].filter.call(_p3d.box.querySelectorAll('#bp-3d-dims [data-pd-row]'), function (w) { return (w.getAttribute('data-pd-refs') || '').split(' ').indexOf(rf) >= 0; })[0], mb = bi && bi.querySelector('[data-pd="m3d"]'); if (mb) mb.click(); }
            return;
        }
        if (a === 'p3-undo' || a === 'p3-redo') { p3dUndo(a === 'p3-undo' ? -1 : 1); return; }
        if (a === 'p3-layer' || a === 'p3-layer-prev' || a === 'p3-layer-next') { p3dLayerGo(a === 'p3-layer' ? 0 : a === 'p3-layer-prev' ? -1 : 1); return; }
        if (/^p3-layer-(pop|all|none|def)$/.test(a)) { p3dLayerAct(a); return; }
        if (a === 'p3-dims') { if (_p3d && _p3d.mount) { _p3d.dims = !_p3d.dims; p3dDims(); } return; }
        if (a === 'p3-meas') { if (_p3d && _p3d.mount) { _p3d.meas = !_p3d.meas; _p3d.mount.measure(_p3d.meas); } return; }
        if (a === 'p3-step') {
            var sb = _actEl; if (!window._pickDropdown || !sb) { p3dStep(); return; }
            setTimeout(function () {
                window._pickDropdown(null, sb, [{ id: '', label: _t('화면과 같은 모양·색', 'As shown'), sub: _t('조립도·배치 확인', 'for assembly') }, { id: 'cu', label: _t('배선·비아·실크 포함', 'With tracks, vias, silk'), sub: _t('도면 패턴까지 — 파일이 커집니다', 'board artwork too — larger file') }, { id: 'src', label: _t('치수 출처 색', 'Colour by size source'), sub: _t('주황 = 어림 — 간섭 검토 전 점검', 'orange = estimate') }], null, p3dStep);
                var pz = document.getElementById('pick-dd-pop'); if (pz) pz.style.zIndex = '100001';
            }, 0);
            return;
        }
        if (a === 'p3-xls') { p3dXls(); return; }
        if (a === 'pcb-3d' && CIR() && ST.cat === 'model3d') { ST.cat = 'all'; ST.p3d = null; renderRight(); return; }   // 3D 분류에서 ✕ 도면 보기
        if (a === 'pcb-3d') { var sh3 = activeSheet(); ST.p3d = ST.p3d && sh3 && ST.p3d.sid === sh3.id ? null : (sh3 ? { sid: sh3.id } : null); if (ST.p3d) ST.real = null; renderRight(); return; }
        if (a === 'pcb-3d-view') { if (_p3d && _p3d.mount && _actEl) _p3d.mount.view(_actEl.getAttribute('data-view')); return; }
        if (a === 'pcb-3d-parts') { if (_p3d && _p3d.mount) { _p3d.parts = !_p3d.parts; _p3d.mount.set('parts', _p3d.parts); } return; }
        if (a === 'pcb-3d-faces') { if (_p3d && _p3d.mount) { _p3d.faces = !_p3d.faces; _p3d.mount.set('faces', _p3d.faces); } return; }
        if (a === 'pcb-3d-png') { if (_p3d && _p3d.mount) { var sh4 = activeSheet(), aa = document.createElement('a'); aa.href = _p3d.mount.png(); aa.download = String((sh4 && sh4.name) || 'board').replace(/\.[^.]+$/, '') + '_3D.png'; document.body.appendChild(aa); aa.click(); aa.remove(); } return; }
        if (a === 'pcb-real') { var shr = activeSheet(); if (shr) ST.p3d = null; ST.real = ST.real && shr && ST.real.sid === shr.id ? null : (shr ? { sid: shr.id, side: 'top' } : null); renderRight(); return; }
        if (a === 'pcb-real-side') { if (ST.real && _actEl) { ST.real.side = _actEl.getAttribute('data-side'); realPaint(); } return; }
        if (a === 'pcb-side') { if (_actEl) layerSide(_actEl.getAttribute('data-side')); return; }
        if (EXT && /^(upload|auto|auto-add|auto-all|sheet-del)$/.test(a)) { roBlock(); return; }
        var d = data(), sh = activeSheet(d);
        if (a === 'nas') { nasOpen(); return; }
        if (a === 'nas-path') {
            var nf = sh && sh.file, nb = _actEl; if (!nf) return;
            if (!window._pickDropdown || !nb) { nasOpen(nf.folder); return; }
            setTimeout(function () {
                window._pickDropdown(null, nb, [{ id: 'nas', label: _t('NAS 탐색기에서 이 폴더 보기', 'Browse this folder'), sub: '' }, { id: 'win', label: _t('윈도우 탐색기로 열기', 'Open in Windows Explorer'), sub: _t('이 파일을 고른 채로', 'file selected') }, { id: 'copy', label: _t('전체 경로 복사', 'Copy full path'), sub: '' }], null, function (id) {
                    if (id === 'nas') nasOpen(nf.folder); else if (id === 'win') window._dsOpenExplorer(nf.folder, nf.name); else window._dsCopyPath(nf.folder, nf.name);
                });
                var pz = document.getElementById('pick-dd-pop'); if (pz) pz.style.zIndex = '100001';
            }, 0);
            return;
        }
        if (a === 'upload') { var fi = document.getElementById('bp-file'); if (fi) fi.click(); return; }
        if (a === 'sort-dir') { ST.sort.asc = !ST.sort.asc; sortSave(); renderLeft(); return; }
        if (a === 'left-fold') {
            ST.leftFold = !ST.leftFold;
            try { localStorage.setItem('gantt_bomplace_leftfold', ST.leftFold ? '1' : '0'); } catch (e) { /* 이번 화면만 */ }
            renderLeft(); setTimeout(applyFit, 30); return;
        }
        if (a === 'chip-none') { ST.chipPick = {}; ST.armed = ''; ST.hlCode = ''; renderAll(); paintHl(); return; }
        if (a === 'chip-all') { ST.chipPick = null; renderAll(); paintHl(); return; }
        if (a === 'orphan-del') { orphanDelAll(); return; }
        if (a === 'check') { ST.panel = 'check'; ST.armed = ''; ST.armPt = null; renderAll(); return; }
        if (a === 'panel-close') { ST.panel = ''; renderRight(); return; }
        if (a === 'auto') {
            ST.panel = 'auto'; ST.autoCands = null; renderRight();
            ST.autoCands = await collectAutoCands(); renderRight(); return;
        }
        if (a === 'auto-all') {   // 하나라도 꺼져 있으면 전부 켜고, 전부 켜져 있으면 전부 끈다
            var cbs = Array.prototype.slice.call(document.querySelectorAll('#bp-right [data-bp-cand]'));
            var allOn = cbs.every(function (c) { return c.checked; });
            cbs.forEach(function (c) { c.checked = !allOn; });
            return;
        }
        if (a === 'auto-add') {
            var picks = Array.prototype.slice.call(document.querySelectorAll('#bp-right [data-bp-cand]:checked')).map(function (c) {
                var i = +c.getAttribute('data-bp-cand'), sel = document.querySelector('#bp-right [data-bp-cand-cat="' + i + '"]');
                if (sel) ST.autoCands[i].cat = sel.value;
                return ST.autoCands[i];
            });
            if (!picks.length) { _toast(_t('고른 자료가 없습니다.', 'Nothing selected.'), 'warning'); return; }
            var dw = dataW();
            picks.forEach(function (c) {
                var s = { id: newId(), title: String(c.file.orig || c.file.name).replace(/\.[^.]+$/, ''), cat: c.cat || catGuess(c.file.orig || c.file.name, c.kind, c.src), kind: c.kind, file: c.file, page: 1, marks: [] };
                dw.sheets.push(s); dw.active = s.id;
            });
            _dirty(); ST.panel = ''; ST.autoCands = null;
            _toast(_t('자료 ' + picks.length + '개를 등록했습니다.', picks.length + ' added.'), 'success');
            renderAll(); return;
        }
        if (a === 'aq-' || a === 'aq+') {
            var La = leftOf(ST.armed);
            ST.armQty = Math.max(1, Math.min(La.it ? La.left : 99, (ST.armQty || 1) + (a === 'aq+' ? 1 : -1)));
            renderRight(); return;
        }
        if (a === 'next') {
            var pm = placedMap(d), items = level1();
            var nx = items.filter(function (it) { var s = statusOf(it, pm, d); return s === 'miss' || s === 'part'; });
            if (!nx.length) return;
            var i0 = 0;
            for (var i = 0; i < nx.length; i++) if (nx[i].code === ST.armed) { i0 = (i + 1) % nx.length; break; }
            ST.armed = ''; arm(nx[i0].code);
            var el = document.querySelector('#bp-list [data-bp-item="' + _cssEsc(nx[i0].code) + '"]');
            if (el) el.scrollIntoView({ block: 'nearest' });
            return;
        }
        if (!sh) return;
        if (a === 'pg-' || a === 'pg+') {
            var n = _pages[fkey(sh.file)] || 1, p = pageOf(sh) + (a === 'pg+' ? 1 : -1);
            ST.page[sh.id] = Math.max(1, Math.min(n, p)); renderRight(); return;
        }
        if (a === 'zoom+' || a === 'zoom-') {
            var z0 = ST.fit ? ST.fitZoom : ST.zoom;
            ST.fit = false;
            ST.zoom = a === 'zoom+' ? Math.min(zoomMax(sh), Math.round(z0 * 1.25 * 100) / 100) : Math.max(0.1, Math.round(z0 / 1.25 * 100) / 100);
            renderRight(); return;
        }
        if (a === 'zoom0') { var sh0 = activeSheet(); ST.fitAll = ST.fit && sh0 && boardFrac() ? sh0.id : ''; ST._boardFit = null; ST.fit = true; renderRight(); return; }   // PCB·DXF: 맞춤 한 번 = 판·본 그림, 또 누르면 = 도면 전체
        if (a === 'find-next' || a === 'find-prev') { findGo(a === 'find-next' ? 1 : -1); return; }
        if (a === 'cad-sbar') { try { if (sbarOn()) localStorage.setItem('gantt_bomplace_sbar_off', '1'); else localStorage.removeItem('gantt_bomplace_sbar_off'); } catch (e) { /* 무시 */ } renderRight(); return; }
        if (a === 'cad-dark') { try { if (cadDark()) localStorage.removeItem('gantt_bomplace_cad_dark'); else localStorage.setItem('gantt_bomplace_cad_dark', '1'); } catch (e) { /* 무시 */ } var shd2 = activeSheet(); if (shd2) cadBlobApply(shd2); renderRight(); return; }
        if (a === 'cad-png') { cadPng(); return; }
        if (a === 'cad-print') { ST.printOpen = !ST.printOpen; renderRight(); return; }
        if (a === 'cad-print-go') { cadPrint(); return; }
        if (a === 'rot-l' || a === 'rot-r') {   // ⟳ 보기 회전 — 자료에 저장(팀원도 같은 방향), Ctrl+Z 로 되돌림
            var shr = activeSheet(dataW()); if (!shr) return;
            var nr = ((rotOf(shr) + (a === 'rot-r' ? 90 : 270)) % 360);
            if (nr) shr.rot = nr; else delete shr.rot;
            _dirty(); ST.fit = true; renderRight(); return;
        }
        if (a === 'layers') { ST.layerOpen = !ST.layerOpen; renderRight(); return; }
        if (a === 'layer-solo' || a === 'layer-prev' || a === 'layer-next') { soloGo(a === 'layer-solo' ? 0 : a === 'layer-prev' ? -1 : 1); return; }
        if (a === 'layer-fold') {
            ST.layerFold = !ST.layerFold;
            try { localStorage.setItem('gantt_bomplace_layerfold', ST.layerFold ? '1' : '0'); } catch (e) { /* 이번 화면만 */ }
            renderRight(); return;
        }
        if (a === 'layer-default') {
            var shl = activeSheet(dataW()); if (!shl) return;
            ST.solo = null; delete shl.layersOff; delete shl.pcbSide; _dirty(); cadBlobApply(shl); renderRight(); return;
        }
        if (a === 'layer-all-on' || a === 'layer-all-off') { layerToggle('*', a === 'layer-all-on'); return; }
        if (a === 'measure' || a === 'angle' || a === 'radius' || a === 'area' || a === 'flat-cal') {
            var md = a === 'flat-cal' ? 'cal' : a === 'angle' ? 'ang' : a === 'radius' ? 'rad' : a === 'area' ? 'area' : 'dist', shF = activeSheet();
            if (isFlat(shF) && md !== 'ang' && md !== 'cal' && !(shF.cal || {})[pageOf(shF)]) { ST.meas.next = md; md = 'cal'; }   // 기준이 없으면 그것부터
            ST.meas.pts = []; ST.meas.hoverRegion = null;
            ST.meas.on = !(ST.meas.on && ST.meas.mode === md); ST.meas.mode = md;
            ST.meas.a = null; ST.meas.b = null; ST.meas.hover = null;
            if (ST.meas.on) { ST.armed = ''; ST.armPt = null; }
            renderAll(); return;
        }
        if (a === 'meas-clear') { var shm = activeSheet(dataW()); if (shm && shm.meas) { var pgm = pageOf(shm), left = isFlat(shm) ? shm.meas.filter(function (m) { return (m.pg || 1) !== pgm; }) : []; if (left.length) shm.meas = left; else delete shm.meas; _dirty(); } ST.meas.a = null; ST.meas.b = null; renderRight(); return; }
        if (a === 'cad-retry') { var kr = fkey(sh.file); delete _fail[kr]; delete _noConv[kr]; renderRight(); return; }
        if (a === 'unhide') { var swu = activeSheet(dataW()); if (swu) { delete swu.hideCodes; _dirty(); renderAll(); paintHl(); } return; }
        if (a === 'open') {
            if (window._dsOpenNative) window._dsOpenNative(sh.file.folder, sh.file.name);
            else window.open(fileUrl(sh.file), '_blank');
            return;
        }
        if (a === 'sheet-del') {
            // 🗑️ [2026-12-04 사용자 요청 "잘못 올린 파일은 앱에서 삭제하면 NAS 에서도 삭제"]
            //    이 기능이 올린 파일(NAS `…/BOM 부품배치/`)만 지운다 — Document 첨부 등 자동 가져오기로
            //    빌려 온 파일은 다른 곳의 것이라 남긴다. 다른 모델·다른 자료가 같은 파일을 쓰면 남긴다.
            //    3D 는 그 옆 저장본(.mesh.gz)도 같이. 지우기가 실패하면(없는 파일 제외) 목록에서도 안 뺀다(고아 방지).
            //    [2026-12-15 사용자 요청] 주요부품(PART)도 같은 규칙으로 — 부품 폴더 안 파일은 NAS 에서도 지우고, 비교표의 파일 칸
            //    (라이브러리)에서도 뺀다(안 빼면 다시 열 때 또 들어온다). 다른 부품·자료·열린 프로젝트가 쓰면 NAS 파일만 남긴다.
            //    거버는 여러 파일이 한 장(sh.group) — 파일마다 따로 판정해 전부 지운다.
            if (ST.delBusy) return;
            var dsid = _actEl && _actEl.getAttribute('data-sid'); if (dsid) sh = sheetById(data(), dsid) || sh;   // 누른 칩의 파일
            ST.delBusy = true;
            try { await sheetDelete(sh); } finally { ST.delBusy = false; }
        }
    };

    // Ctrl+V — 이 창이 열려 있고 입력칸이 아닐 때만. 3D/CAD 자료를 보고 있으면 그 캡처로 이어 등록.
    document.addEventListener('paste', function (e) {
        if (!isOpen()) return;
        var dsm = document.getElementById('ds-pick-modal'); if (dsm && dsm.style.display !== 'none') return;   // 위에 뜬 NAS 탐색기가 받는다(두 번 올라가지 않게)
        var tg = e.target;
        if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable)) return;
        var files = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(e, 'bom_capture') : [];
        if (!files.length) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (files.length === 1 && _p3d && _p3d.mount && p3dTake(files[0], p3dNowRefs()[0])) return;   // 3D 에서 부품을 고른 채 STEP 을 붙여넣음
        var sh = activeSheet();
        addFiles(files, (sh && (sh.kind === 'cad' || sh.kind === 'other')) ? { from: sh.title } : {});
    }, true);
    // Ctrl+Z / Ctrl+Y(또는 Ctrl+Shift+Z) — 창이 열려 있으면 간트 되돌리기(js/04e, window 버블)보다 먼저 가로챈다. 입력칸은 글자 되돌리기 그대로.
    window.addEventListener('keydown', function (e) {
        if (!isOpen() || !(e.ctrlKey || e.metaKey) || e.altKey) return;
        var k = (e.key || '').toLowerCase();
        if (k !== 'z' && k !== 'y') return;
        var ae = document.activeElement;
        if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (_p3d && _p3d.mount) { p3dUndo(k === 'z' && !e.shiftKey ? -1 : 1); return; }   // 회로 3D = 부품 3D 배치 되돌리기(안 보이는 2D 표시는 안 건드린다)
        if (k === 'z' && !e.shiftKey && window._bp3dDrawUndo && window._bp3dDrawUndo()) return;   // 하네스 그리는 중 = 마지막 점 취소
        uhGo(k === 'z' && !e.shiftKey ? -1 : 1);
    }, true);
    document.addEventListener('keydown', function (e) {   // 📏 치수 재기 Esc — 재는 중이면 그 점만, 아니면 도구 끄기
        if (!isOpen() || !ST.meas.on) return;
        if (e.key === 'Enter' && ST.meas.mode === 'area' && ST.meas.pts.length) { measAreaFinish(); e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return; }
        if (e.key !== 'Escape') return;
        if (ST.meas.pts.length) { ST.meas.pts.pop(); drawMeasure(); }
        else if (ST.meas.b) { ST.meas.b = null; drawMeasure(); } else if (ST.meas.a) { ST.meas.a = null; drawMeasure(); } else { ST.meas.on = false; ST.meas.hover = null; renderAll(); }
        e.stopPropagation(); e.stopImmediatePropagation();
    }, true);
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || !isOpen() || !(ST.armed || ST.armPt)) return;
        ST.armed = ''; ST.armPt = null; renderAll();
        e.stopPropagation();
    }, true);

    // BOM 이 다시 그려지면(조회·모델 전환) 열린 창도 같이
    if (typeof window.bomRender === 'function' && !window.bomRender._bpWrapped) {
        var _orig = window.bomRender;
        window.bomRender = function () {
            var r = _orig.apply(this, arguments);
            try { if (isOpen()) { ST.jump = null; renderAll(); } } catch (e) { /* 창 갱신 실패가 BOM 을 막지 않게 */ }
            return r;
        };
        window.bomRender._bpWrapped = true;
    }
    // 모달 규칙 등록(데이터 목록 — js/19 여백 맞춤 · js/82 페이지 주차)
    if (window.MODAL_FIT_WIDE && window.MODAL_FIT_WIDE.indexOf('bomplace-box') < 0) window.MODAL_FIT_WIDE.push('bomplace-box');
    if (window.PAGE_PARK_MODALS && window.PAGE_PARK_MODALS.indexOf(OV) < 0) window.PAGE_PARK_MODALS.push(OV);
    try {
        if (localStorage.getItem('gantt_bomplace_off') === '1') {
            var b = document.getElementById('bom-place-btn'); if (b) b.style.display = 'none';
        }
    } catch (e) { /* 무시 */ }

    // 🧩 [2026-12-07 사용자 요청 "부품배치(도면뷰어) 를 모달 카드 하단에 — AI 업무분석 자리에"] 하단 고정 칩.
    //    [2026-12-17 사용자 요청 "BOM 으로 점프하지 말고 회로뷰어처럼"] 보던 페이지 오른쪽에 그대로 띄운다(다른 페이지로 가면 js/82 가 숨긴다).
    window.bomPlacementToggle = function () {
        if (window.bomPlacementMode() === 'mech') { window.bomPlacementClose(); return; }
        window.bomPlacementOpen();
    };
    var _launch = function () {
        if (!window._taskbarLauncher) return;
        if ((function () { try { return localStorage.getItem('gantt_bomplace_off') === '1'; } catch (e) { return false; } })()) return;
        window._taskbarLauncher({ id: 'bomplace', label: _t('기구뷰어', 'Mechanical viewer'), ti: 'puzzle', afterHandle: 'gantt-qa-drag',
            isOpen: function () { return window.bomPlacementMode() === 'mech'; }, toggle: function () { window.bomPlacementToggle(); } });
        // 🔌 [2026-12-17 사용자 요청] 회로뷰어 바로가기 — 기구뷰어와 AI 업무 보관함 사이
        var pcbOff = false; try { pcbOff = localStorage.getItem('gantt_pcbv_off') === '1'; } catch (e) { /* 무시 */ }
        if (window.pcbViewerToggle && !pcbOff) window._taskbarLauncher({ id: 'pcbv', label: _t('회로뷰어', 'Circuit viewer'), ti: 'plug', afterId: 'mtl-bomplace',
            isOpen: function () { return window.bomPlacementMode() === 'pcb'; }, toggle: function () { return window.pcbViewerToggle(); } });
        var ov = ensureModal();
        if (!ov._mtlObs) {
            ov._mtlObs = new MutationObserver(viewChips);   // 사이드 하위 메뉴(BOM 표/부품배치) 강조도 같이
            ov._mtlObs.observe(ov, { attributes: true, attributeFilter: ['style', 'class'] });
        }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(_launch, 420); });
    else setTimeout(_launch, 420);

    // 하네스용
    // 🤖 [2026-12-14 실측] AI 문답 "STELLAR MVD 부품배치 도면에 안 찍힌 부품 몇 개야" — 읽을 도구가 없어 간트·메일만 뒤졌다.
    //    열린 프로젝트의 모델별 배치 현황(읽기만, 화면과 같은 level1·placedMap·statusOf 계산)
    window.bomPlacementSummary = function (args) {
        // [2026-12-22] args.td = 열려 있지 않은 프로젝트 파일의 tabData(AI 문답이 물은 프로젝트) — 읽기만
        var ext9 = !!(args && args.td), td = ext9 ? args.td : (window.tabData || {}), want = String((args && args.unit) || '').trim().toUpperCase();
        var units = Object.keys(td.bomByUnit || {}).concat(Object.keys(td.bomPlacementByUnit || {})).filter(function (u, i, a) { return a.indexOf(u) === i; });
        if (want) units = units.filter(function (u) { return String(u).toUpperCase() === want || String(u).toUpperCase().indexOf(want) >= 0; });
        if (!units.length) return { summary: want ? '열린 프로젝트에 ' + want + ' 모델의 BOM·부품배치 자료가 없다.' : '열린 프로젝트에 BOM·부품배치 자료가 없다(BOM ▸ 기구뷰어에서 만든다).' };
        var out = [], rowsAll = [];
        units.forEach(function (u) {
            var st = !ext9 && window._bomStore ? window._bomStore(u) : ((td.bomByUnit || {})[u] || null);
            var d = ((td.bomPlacementByUnit || {})[u]) || EMPTY(); d.sheets = d.sheets || []; d.skip = d.skip || {};
            var items = level1(st), pm = placedMap(d), c = { done: 0, part: 0, miss: 0, skip: 0 }, miss = [];
            items.forEach(function (it) { var k = statusOf(it, pm, d); c[k]++; if (k === 'miss' || k === 'part') miss.push(it.code + ' ' + String(it.desc || '').slice(0, 30) + ' (' + (pm[it.code] || 0) + '/' + needOf(it) + ')' + (it.pack ? ' 📦' : '')); });
            var cats = {}; d.sheets.forEach(function (sh) { var k = sh.cat || 'etc'; cats[k] = (cats[k] || 0) + 1; });
            out.push('■ ' + (u || '(모델 없음)') + ' — BOM 1레벨 ' + items.length + '종 · 완료 ' + c.done + ' · 일부 ' + c.part + ' · 안 찍음 ' + c.miss + ' · 배치 불필요 ' + c.skip
                + ' · 자료 ' + d.sheets.length + '장' + (d.sheets.length ? '(' + Object.keys(cats).map(function (k) { return k + ' ' + cats[k]; }).join(', ') + ')' : '')
                + (st ? '' : ' · ⚠️ 저장된 BOM 이 없어 부품 목록을 못 만든다'));
            if (miss.length) out.push('  안 찍었거나 덜 찍은 부품(찍은 수/BOM 수량): ' + miss.slice(0, 25).join(' · ') + (miss.length > 25 ? ' … 외 ' + (miss.length - 25) : ''));
            rowsAll.push({ unit: u, total: items.length, done: c.done, part: c.part, miss: c.miss, skip: c.skip, sheets: d.sheets.length });
        });
        out.push('', '(BOM ▸ 기구뷰어 화면의 왼쪽 목록과 같은 계산' + (ext9 ? ' — 그 프로젝트 파일에서' : ' — 열린 프로젝트') + '. 📦 = 포장자재)');
        return { summary: out.join('\n'), rows: rowsAll };
    };
    window._bomPlacementInternals = { imgClient: function (img, x, y) { return imgClient(img, x, y); }, imgFrac: function (img, x, y) { return imgFrac(img, x, y); }, measGeo: function (sh) { return measGeo(sh || activeSheet()); }, measSnap: function (G, X, Y, r) { return measSnap(G, X, Y, r); }, locatePin: function (c) { return locatePin(c); }, applyFit: function () { applyFit(); }, leftOf: leftOf, fullMsg: fullMsg, flashListItem: function (c) { flashListItem(c); }, level1: level1, groupOf: groupOf, needOf: needOf, placedMap: placedMap, statusOf: statusOf, checkBom: checkBom,
        data: data, dataW: dataW, kindOf: kindOf, catGuess: catGuess, collectAutoCands: collectAutoCands, state: ST, tipOf: tipOf,
        // js/95(3D) 가 쓰는 입구
        renderAll: function () { renderAll(); }, undo: function () { uhGo(-1); }, redo: function () { uhGo(1); }, undoState: function () { return { idx: UH.idx, n: UH.stack.length }; }, renderLeft: function () { renderLeft(); }, dirty: _dirty, addFiles: addFiles,
        fkey: fkey, fileUrl: fileUrl, newId: newId, activeSheet: activeSheet, readOnly: function () { return !!EXT; }, extOpen: function (p) { return extOpen(p); }, extEnd: function () { extEnd(); }, chipShown: chipShown, codeDelInSheet: codeDelInSheet, chipMenu: chipMenu };
})();
