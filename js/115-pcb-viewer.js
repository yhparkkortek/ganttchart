// =========================================================
// 🔌 회로·PCB 파일 뷰어 (2026-12-14 사용자 요청 "주요부품(AD BD) 에 DXF·PADS·거버 뷰어" → 같은 날 "CONV, TOUCH CTRL 도 동일하게")
//   · 거버(RS-274X) · Excellon 드릴 · PADS ASCII(.asc) 는 **외부 라이브러리 없이** 이 파일이 직접 읽어 SVG 로 그린다
//     (js/97 DXF 와 같은 원칙 — 번들러 없는 앱이라 가볍게, 결과를 하네스로 검증할 수 있게). DXF 는 js/97 을 그대로 쓴다.
//   · 거버는 한 부품의 거버·드릴 파일(·zip 안 파일)을 **한 장에 겹쳐** 그리고 레이어마다 색·켜고 끄기.
//   · 브라우저가 못 읽는 원본(PADS 바이너리 .pcb/.sch · Altium · Allegro …)은 "🖥 연결 프로그램으로 열기"(js/48 `_dsOpenNative`).
//   · 파일 바이트는 PARTS 추가 창이 올린 그 자리(NAS `PARTS/<구분>/PHOTOS`, 라이브러리 항목 `files[]`) — 이 파일은 **읽기만** 한다.
//   · ⚠️ 창은 따로 없다 — **BOM 부품배치(도면뷰어, js/94)** 가 이 파일의 결과를 DXF 와 같은 모양(_dxfToSvg 결과)으로 받아 그린다
//     (2026-12-14 사용자 지적 "도면뷰어 기본 기능이 하나도 상속 안 됨" — 따로 만든 창을 걷고 js/94 의 자료 종류 'pcb' 로).
//     그래서 ⛶ 전체 보기·치수·각도·면적·문자 찾기·레이어·회전·인쇄·PNG·BOM 코드 핀·🎯 지시선이 그대로 된다.
//   · 이 파일이 더하는 것: 넷·부품 정보(PADS 데칼·패드·핀→넷, 거버 동박 연결 근사, 좌표 파일·넷리스트) — 고르기·하이라이트(_pcbPick·_pcbHlCss).
//   · 입구: 비교표 Picture 칸의 파일 옆 🔍(`_pcbvLinkHtml`, js/22e) · 헤더 `🧩 도면뷰어` 단추(PCB_VIEWER.types 구분만) → js/94 부품 모드.
//   · 끄기 `gantt_pcbv_off=1`.
// =========================================================
(function () {
    'use strict';
    var P = window.PCB_VIEWER = window.PCB_VIEWER || {
        types: ['adbd', 'convbd', 'touchctrl', 'cat_LED_PCBA', 'cat_POWER'],   // 회로(거버·아트웍) 뷰어를 쓰는 구분 — 나머지 구분은 전부 기구 도면 뷰어(2026-12-16 사용자 결정)
        names: { pcb: { ko: '회로뷰어', en: 'Circuit viewer' }, mech: { ko: '기구뷰어', en: 'Mechanical viewer' } },   // 화면 이름 — 단추·창 제목이 같이 쓴다
        boardMinRefs: 3,   // BOM 에서 '보드' 로 보는 최소 — 설치지점이 적힌 바로 아래 부품 종류 수
        maxPx: 2400,                               // SVG 긴 변(px)
        arcSeg: 64,                                // 원호 한 바퀴 조각 수
        zoomMax: 40,
        // 🟩 실물 보기 — tracespace pcb-stackup v4(MIT, 작가가 개발 중단 선언 — v4 는 남겨 둠) 브라우저 판을 누를 때만 불러온다.
        //    레이어 종류는 우리 분류를 넘긴다(그쪽 이름 추측은 사내 옛 PADS 거버를 전혀 못 가렸다 — 2026-12-15 실측).
        //    외곽 레이어가 없으면 그쪽은 도면 테두리까지 판으로 그려 엉터리가 되므로 단추를 안 띄운다.
        stackupUrl: 'https://unpkg.com/pcb-stackup@4.2.8/dist/pcb-stackup.min.js',
        stackupColor: { fr4: '#4d542f', cu: '#c3925a', cf: '#cfb069', sm: '#1d5a23', ss: '#f4f4f4', sp: '#999', out: '#000' }
    };
    // 🧊 3D 보기(2026-12-15 사용자 요청 "BOM 도 있는데 3D 변환도 가능할까") — 진짜 부품 모양이 아니라 높이를 어림한 상자.
    //    kinds: 위에서부터 처음 맞는 줄 — bom(BOM 내역·자재그룹 글) → foot(풋프린트·값) → ref(부품 번호 앞글자, 뒤에 숫자). h = 높이 mm.
    //    foot: 좌표 파일뿐이라 모양이 없을 때 풋프린트 이름에서 크기(w×d mm).
    window.PCB_3D = window.PCB_3D || {
        paint: { pour: '#2a7233', cu: '#338a3e', pad: '#cfb069', via: '#b99a55', silk: '#f4f4f4' },   // 면 그림 색(PADS) — 마스크 덮인 동박·금도금 패드·실크
        hi: '#ff2bd6', net: '#00e5ff', netPart: '#7fd6e0', netPartMax: 30, netMinW: 0.0015, netDense: 1200, thick: 1.6,   // net*: 고른 넷(js/127) — 이어진 부품은 netPartMax 개까지만 칠한다(전원·GND 는 판 전체가 물든다)
        board: '#1d5a23', edge: '#c8b78a',
        sure: [   // 확실한 단서(위에서부터) — bom: 자재그룹(grp) 또는 내역 앞머리, ref: BOM 이 없을 때 부품 번호 앞글자
            { k: '커넥터', grp: 1, bom: 'CONNECTOR|JACK' }, { k: '크리스털', grp: 1, bom: 'X-?TAL|CRYSTAL' }, { k: '트랜스·코일', grp: 1, bom: 'INDUCTOR|BEAD|TRANS|COIL' }, { k: '스위치', grp: 1, bom: '/SWITCH' }, { k: '퓨즈', grp: 1, bom: 'FUSE' },
            { k: 'IC', grp: 1, bom: '/IC-|/TR$' }, { k: 'LED', grp: 1, bom: '/LED$' }, { k: '다이오드', grp: 1, bom: 'DIODE' }, { k: '저항', grp: 1, bom: 'RESISTOR' },
            { k: '트랜스·코일', bom: '^\s*(INDU|COIL)\w*\s*>' }, { k: '크리스털', bom: '^\s*(X-?TAL|CRYSTAL)\s*>' }, { k: '커넥터', bom: '^(CON|JACK)[ >]' }, { k: 'IC', bom: '^IC[_ >]' },
            { k: 'IC', ref: 'U|IC|Q' }, { k: '커넥터', ref: 'J|CN|CON|JP' }
        ],
        kinds: [
            { label: '전해 커패시터', bom: 'ELEC|ALUMINUM|ALUM\\b|E-?CAP', foot: 'CAPAE|ELEC|CP_ELEC|E-?CAP', ref: 'EC|CE|E', h: 10, c: '#3b5bdb', w: 8, d: 8 },
            { label: '커넥터', bom: 'CONN|HEADER|SOCKET|HOUSING|WAFER|JACK|USB|HDMI|D-?SUB', foot: 'CONN|HEADER|HDR|PIN_?HEAD|SOCKET|WAFER|JACK|USB|HDMI|DSUB|DP_', ref: 'CN|CON|J|P|JP|USB|HDMI', h: 6, c: '#f1f3f5', w: 12, d: 6 },
            { label: '트랜스·코일', bom: 'TRANS|INDUCTOR|COIL|CHOKE|BEAD', foot: 'TRANS|IND|COIL|CHOKE', ref: 'T|L|FB', h: 4, c: '#495057', w: 5, d: 5 },
            { label: '크리스털', bom: 'CRYSTAL|OSC|XTAL|RESONATOR', foot: 'XTAL|CRYSTAL|HC-?49|OSC', ref: 'X|Y|XT|OSC', h: 3, c: '#adb5bd', w: 5, d: 3.2 },
            { label: '스위치', bom: 'SWITCH|TACT', foot: 'SW|TACT', ref: 'SW|S', h: 4, c: '#212529', w: 6, d: 6 },
            { label: '퓨즈', bom: 'FUSE|PTC', foot: 'FUSE', ref: 'F|FS', h: 2, c: '#e9ecef' },
            { label: 'IC', bom: '\\bIC\\b|MCU|SCALER|DRIVER|REGULATOR|LDO|MEMORY|FLASH|EEPROM', foot: 'QFP|QFN|BGA|SOIC|SOP|SSOP|TSSOP|SOT|DPAK|TO-?2|LQFP|TQFP|PLCC|DIP', ref: 'U|IC|Q|VR|REG', h: 1.4, c: '#212529' },
            { label: 'LED', bom: '\\bLED\\b', foot: 'LED', ref: 'LED|LD', h: 0.8, c: '#ffd43b' },
            { label: '다이오드', bom: 'DIODE|ZENER|TVS|SCHOTTKY', foot: 'SOD|SMA|SMB|MELF|DIODE', ref: 'D|ZD|TVS', h: 1, c: '#343a40' },
            { label: '커패시터', bom: 'CAPACITOR|MLCC|\\bCAP\\b', foot: 'CAP|C0[2-9]|C1[0-9]', ref: 'C|BC|TC', h: 0.8, c: '#c9a27a' },
            { label: '저항', bom: 'RESISTOR|\\bRES\\b|ARRAY', foot: 'RES|R0[2-9]|R1[0-9]', ref: 'R|RA|RN|VR', h: 0.45, c: '#343a40' },
            { label: '기타', h: 1.5, c: '#8d8d8d' }
        ],
        foot: [
            { re: '0201', w: 0.6, d: 0.3 }, { re: '0402|1005', w: 1, d: 0.5 }, { re: '0603|1608', w: 1.6, d: 0.8 }, { re: '0805|2012', w: 2, d: 1.25 },
            { re: '1206|3216', w: 3.2, d: 1.6 }, { re: '1210|3225', w: 3.2, d: 2.5 }, { re: '2512|6332', w: 6.3, d: 3.2 },
            { re: 'SOT-?23', w: 2.9, d: 2.4 }, { re: 'SOD-?123', w: 3.7, d: 1.6 }, { re: 'SO(IC|P)?-?8', w: 5, d: 6 }, { re: 'QFP-?(100|144)|LQFP-?(100|144)', w: 16, d: 16 },
            { re: 'QFP|LQFP|TQFP', w: 10, d: 10 }, { re: 'QFN', w: 5, d: 5 }, { re: 'BGA', w: 15, d: 15 }, { re: 'HC-?49', w: 11, d: 4.5 }
        ]
    };
    // 거버 레이어 종류 — 파일 이름(확장자·KiCad/Altium 이름) 또는 X2 FileFunction 으로 정한다. 색은 PCB 뷰어 관례(검은 바탕).
    // ⚠️ 사내(코텍) PADS 거버 이름(실측 NAS 아트워크): tp/bp = 패턴(동박) · ts/bs = 솔더(마스크) · tm/bm = 마킹(실크) ·
    //    l2(gnd)/l3(vcc) = 안쪽 층 · drill.pho = 드릴 도면(기본 끔) · nc.drl = 드릴. 'ts' 를 실크로 읽으면 틀린다(마스크다).
    var LAYER_KINDS = window.PCB_LAYER_KINDS = window.PCB_LAYER_KINDS || [
        { k: 'drilldwg', ko: '드릴 도면',    en: 'Drill drawing',  c: '#8a8f96', re: /(^|[\/_ .-])(drill|drl|nc|dd\d+)[^\/]*\.(pho|gbr|ger|art)$/i, ff: /^Drillmap/i, z: 1, op: .7, off: true },
        { k: 'outline', ko: '외곽',          en: 'Outline',        c: '#f2f2f2', re: /\.(gko|gm1|gml|gm|gbr_outline)$|edge[_.-]?cuts|outline|board[_-]?outline|\.gm\d+$/i, ff: /^Profile/i, z: 9 },
        { k: 'drill',   ko: '드릴',          en: 'Drill',          c: '#e8e8e8', re: /\.(drl|xln|exc|drd|nc|tap)$|drill/i, ff: /^(Plated|NonPlated)/i, z: 10 },
        { k: 'tsilk',   ko: '윗면 실크',     en: 'Top silk',       c: '#f5f5f5', re: /\.gto$|f[_.]silks?|top[_ ]?silk|silk[_ ]?top|(^|[\\/_ .-])(tm|sst\d*|silk_?top)\.(pho|gbr|ger|art)$/i, ff: /^Legend,Top/i, z: 8 },
        { k: 'bsilk',   ko: '아랫면 실크',   en: 'Bottom silk',    c: '#d0c060', re: /\.gbo$|b[_.]silks?|bot(tom)?[_ ]?silk|silk[_ ]?bot|(^|[\\/_ .-])(bm|ssb\d*|silk_?bot)\.(pho|gbr|ger|art)$/i, ff: /^Legend,Bot/i, z: 2 },
        { k: 'tmask',   ko: '윗면 솔더마스크', en: 'Top mask',      c: '#2fa84f', re: /\.gts$|f[_.]mask|top[_ ]?(solder[_ ]?)?mask|mask[_ ]?top|(^|[\\/_ .-])(ts|smt\d*|sm\d*|sm_?top)\.(pho|gbr|ger|art)$/i, ff: /^Soldermask,Top/i, z: 6, op: .35 },
        { k: 'bmask',   ko: '아랫면 솔더마스크', en: 'Bottom mask',  c: '#2f7fa8', re: /\.gbs$|b[_.]mask|bot(tom)?[_ ]?(solder[_ ]?)?mask|mask[_ ]?bot|(^|[\\/_ .-])(bs|smb\d*|sm_?bot)\.(pho|gbr|ger|art)$/i, ff: /^Soldermask,Bot/i, z: 1, op: .35 },
        { k: 'tpaste',  ko: '윗면 페이스트', en: 'Top paste',      c: '#9aa0a6', re: /\.gtp$|f[_.]paste|top[_ ]?paste/i, ff: /^Paste,Top/i, z: 7, op: .6, off: true },
        { k: 'bpaste',  ko: '아랫면 페이스트', en: 'Bottom paste',  c: '#7a8088', re: /\.gbp$|b[_.]paste|bot(tom)?[_ ]?paste/i, ff: /^Paste,Bot/i, z: 1, op: .6, off: true },
        { k: 'tcu',     ko: '윗면 동박',     en: 'Top copper',     c: '#d9534f', re: /\.gtl$|f[_.]cu|top[_ ]?(copper|layer)|copper[_ ]?top|\.cmp$|(^|[\\/_ .-])(tp|top|art0?1|l0?1)\.(pho|gbr|ger|art)$/i, ff: /^Copper,L1,Top/i, z: 5 },
        { k: 'bcu',     ko: '아랫면 동박',   en: 'Bottom copper',  c: '#4a7fd6', re: /\.gbl$|b[_.]cu|bot(tom)?[_ ]?(copper|layer)|copper[_ ]?bot|\.sol$|(^|[\\/_ .-])(bp|bot|bottom)\.(pho|gbr|ger|art)$/i, ff: /^Copper,L\d+,Bot/i, z: 3 },
        { k: 'inner',   ko: '안쪽 동박',     en: 'Inner copper',   c: '#c9a227', re: /\.(g\d+|gp\d+|g\d+l)$|in\d+[_.]cu|inner|(^|[\\/_ .-])l\d+(\([^)]*\)|_[a-z]{1,3})?\.(pho|gbr|ger|art)$/i, ff: /^Copper,L\d+,Inr/i, z: 4, op: .8 },
        { k: 'assy',    ko: '조립도',        en: 'Assembly',       c: '#8fbcd4', re: /(^|[\\/_ .-])(adt|adb|ast|asb|assy)\w*\.(pho|gbr|ger|art)$/i, ff: /^AssemblyDrawing/i, z: 8, op: .7, off: true },
        { k: 'padmst',  ko: '패드 마스터', en: 'Pad master', c: '#8a8f96', re: /\.(gpt|gpb)$/i, ff: /^Pads/i, z: 1, op: .6, off: true },
        { k: 'other',   ko: '기타 거버',     en: 'Other gerber',   c: '#b07cd8', re: /\.(gbr|ger|pho|art|gtm|gbm|274x)$/i, ff: /./, z: 4 }
    ];
    var NEG_PLANE = /\.gp\d+$/i;   // Altium 내부 전원 면 — 이름에 정해진 음화(X2 파일은 TF.FilePolarity,Negative 로 안다)
    var GERBER_EXT = /\.(gb|gbr|ger|pho|art|gtl|gbl|gto|gbo|gts|gbs|gtp|gbp|gko|gml|gm\d*|g\d+|gp\d+|gpt|gpb|gtm|gbm|cmp|sol|stc|tsm|sts|bsm|plc|tsk|pls|bsk|crc|tsp|crs|bsp|ly\d+|dim|mil|smt|smb|sst|ssb|spt|spb|in\d+|fab|top|bot|gbx)$/i;
    var DRILL_EXT = /\.(drl|xln|exc|drd|nc|tap|npt|cnc)$/i;
    var NATIVE_ONLY = /\.(pcb|sch|pcbdoc|schdoc|prjpcb|brd|dsn|kicad_pcb|kicad_sch|max|opj|olb|dra|psm|cce)$/i;   // 브라우저가 못 읽는 원본
    var VIEW_EXT = /\.(dxf|asc|zip|gb|gbr|ger|pho|art|gtl|gbl|gto|gbo|gts|gbs|gtp|gbp|gko|gml|gm\d*|g\d+|gp\d+|gpt|gpb|gtm|gbm|cmp|sol|stc|tsm|sts|bsm|plc|tsk|pls|bsk|crc|tsp|crs|bsp|ly\d+|dim|mil|smt|smb|sst|ssb|spt|spb|in\d+|fab|top|bot|gbx|drl|xln|exc|drd|nc|tap|npt|cnc)$/i;   // ⚠️ js/94 kindOf 의 'pcb' 정규식도 같이

    // 🔤 다른 CAD 의 거버 이름 규칙 — tracespace whats-that-gerber(layer-types.js, MIT © 2015-present Michael Cousins and contributors) 의
    //    표를 옮겨 적었다(코드는 안 가져옴). 위 LAYER_KINDS 가 못 가렸을 때만 본다 — Eagle(구·CAM·OSH Park·PCBNG)·OrCAD·gEDA·DipTrace·Altium 기구층.
    var NAME_RULES = window.PCB_LAYER_NAME_RULES = window.PCB_LAYER_NAME_RULES || [
        { k: 'tcu',     re: /\.(cmp|top)$|toplayer\.ger$|(^|[\/_. -])top\.\w+$|copper_top|top_copper|top copper/i },
        { k: 'bcu',     re: /\.(sol|bot)$|bottomlayer\.ger$|(^|[\/_. -])bottom\.\w+$|copper_bottom|bottom_copper|bottom copper/i },
        { k: 'tmask',   re: /\.(stc|tsm|smt)$|topsoldermask\.ger$|topmask\.\w+$|soldermask_top|top_mask|top solder resist/i },
        { k: 'bmask',   re: /\.(sts|bsm|smb)$|bottomsoldermask\.ger$|bottommask\.\w+$|soldermask_bottom|bottom_mask|bottom solder resist/i },
        { k: 'tsilk',   re: /\.(plc|tsk|sst)$|topsilkscreen\.ger$|topsilk\.\w+$|silkscreen_top|top_silk|top silk screen/i },
        { k: 'bsilk',   re: /\.(pls|bsk|ssb)$|bottomsilkscreen\.ger$|bottomsilk\.\w+$|silkscreen_bottom|bottom_silk|bottom silk screen/i },
        { k: 'tpaste',  re: /\.(crc|tsp|spt)$|tcream\.ger$|toppaste\.\w+$|solderpaste_top|top_paste/i },
        { k: 'bpaste',  re: /\.(crs|bsp|spb)$|bcream\.ger$|bottompaste\.\w+$|solderpaste_bottom|bottom_paste/i },
        { k: 'inner',   re: /\.(ly\d+|in\d+)$|internalplane\d+\.ger$|in(ner)?\d+[._]cu/i },
        { k: 'outline', re: /\.(dim|mil|fab)$|boardoutline|(^|[\/_. -])profile|mechanical ?\d+/i }
    ];
    // 판 테두리 찾기 — 닫힌 가는 선 중 동박 레이어 전체 범위와 맞는 것(가장 큰 것). 없으면 닫힌 선이 두 레이어 이상에 같은 자리로 나온 것.
    var guessOutline = function (ls) {
        var cands = [], key = function (b) { return b.map(function (v) { return Math.round(v * 10); }).join(','); };
        ls.forEach(function (L) {
            if (!/^(tcu|bcu|inner|tmask|bmask|tsilk|bsilk|other|drilldwg)$/.test(L.kind)) return;
            L.prims.forEach(function (p) {
                if (p.t !== 'path' || !p.pts || p.pts.length < 4 || !(p.w <= 0.5)) return;
                var a = p.pts[0], z = p.pts[p.pts.length - 1]; if (Math.hypot(a[0] - z[0], a[1] - z[1]) > 0.05) return;
                var b = [1e18, 1e18, -1e18, -1e18]; p.pts.forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
                if (b[2] - b[0] < 3 || b[3] - b[1] < 3) return;
                cands.push({ pts: p.pts, b: b, k: key(b), L: L });
            });
        });
        // 동박 조각 중심(최대 2만 개) — 판 테두리는 "동박을 거의 다 감싸는 가장 작은 닫힌 선"이다.
        //   ⚠️ (2026-12-15 실측) "동박 범위와 맞는 것 중 가장 큰 것" 은 MAPLE·PARAN 에서 4×4 mm 짜리 작은 사각형을 골랐다.
        var pts = [], all = 0;
        ls.forEach(function (L) { if (L.copper) all += L.prims.length; });
        var stp = Math.max(1, Math.floor(all / 20000));
        ls.forEach(function (L) { if (!L.copper) return; for (var i = 0; i < L.prims.length; i += stp) { var p = L.prims[i]; if (p.x != null) pts.push([p.x, p.y]); else if (p.pts && p.pts.length) pts.push(p.pts[0]); } });
        if (pts.length < 3) return null;
        var inside = function (b) { var n = 0; pts.forEach(function (q) { if (q[0] >= b[0] - 0.3 && q[0] <= b[2] + 0.3 && q[1] >= b[1] - 0.3 && q[1] <= b[3] + 0.3) n++; }); return n / pts.length; };
        var area = function (c) { return (c.b[2] - c.b[0]) * (c.b[3] - c.b[1]); };
        // 동박 폭·높이의 절반도 안 되는 선은 95% 를 감쌀 수 없다 — 세기 전에 뺀다(8층 보드에서 10초 → 거의 0)
        var sx = pts.map(function (q) { return q[0]; }).sort(function (a, b) { return a - b; }), sy = pts.map(function (q) { return q[1]; }).sort(function (a, b) { return a - b; }), pq = function (a, t) { return a[Math.min(a.length - 1, Math.floor(a.length * t))]; };
        var minW = (pq(sx, 0.95) - pq(sx, 0.05)) * 0.9 - 0.6, minH = (pq(sy, 0.95) - pq(sy, 0.05)) * 0.9 - 0.6;
        var seenK = {}, ok = [];
        cands.forEach(function (c) { if (c.b[2] - c.b[0] < minW || c.b[3] - c.b[1] < minH || seenK[c.k]) return; seenK[c.k] = 1; if (inside(c.b) >= 0.95) ok.push(c); });
        var from = [], best;
        if (ok.length) {
            ok.sort(function (a, b) { return area(a) - area(b); });
            best = ok[0];
            cands.forEach(function (c) { var fn = c.L.name.split(' · ').pop().replace(/ \(.*\)$/, ''); if (c.k === best.k && from.indexOf(fn) < 0) from.push(fn); });
            return { pts: best.pts, b: best.b, from: from.join(', ') };
        }
        // 닫힌 선이 없으면 동박 범위(바깥 1% 씩 버림)를 1 mm 넓힌 사각형
        var xs = pts.map(function (q) { return q[0]; }).sort(function (a, b) { return a - b; }), ys = pts.map(function (q) { return q[1]; }).sort(function (a, b) { return a - b; });
        var lo = Math.floor(pts.length * 0.01), hi = Math.max(lo, Math.ceil(pts.length * 0.99) - 1);
        var bb = [xs[lo] - 1, ys[lo] - 1, xs[hi] + 1, ys[hi] + 1];
        if (bb[2] - bb[0] < 3 || bb[3] - bb[1] < 3) return null;
        return { pts: [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]], [bb[0], bb[1]]], b: bb, from: _t('동박 범위', 'copper extent') };
    };
    // 드릴이 판 모서리를 원점으로 쓴 경우만 옮긴다 — 판 안에 이미 있으면 그대로, 판 크기 안(0..W×0..H)일 때만
    var alignDrill = function (L, ob) {
        var b = L.bbox, W = ob[2] - ob[0], H = ob[3] - ob[1], t = 0.5;
        if (!b) return false;
        var inside = b[0] >= ob[0] - t && b[2] <= ob[2] + t && b[1] >= ob[1] - t && b[3] <= ob[3] + t;
        var rel = b[0] >= -t && b[2] <= W + t && b[1] >= -t && b[3] <= H + t;
        if (inside || !rel || (Math.abs(ob[0]) < 1 && Math.abs(ob[1]) < 1)) return false;
        var dx = ob[0], dy = ob[1];
        L.prims.forEach(function (p) { if (p.x != null) { p.x += dx; p.y += dy; } if (p.pts) p.pts = p.pts.map(function (q) { return [q[0] + dx, q[1] + dy]; }); });
        L.bbox = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy]; L.shifted = [dx, dy];
        return true;
    };
    var gerberOf = function (pts, unit) {   // 외곽 한 줄 거버 — 판 거버와 같은 단위(mm 4.6 / 인치 3.6)
        var k = unit === 'in' ? 1 / 25.4 : 1, I = function (v) { return String(Math.round(v * k * 1e6)); };
        return ['%FSLAX' + (unit === 'in' ? '36Y36' : '46Y46') + '*%', unit === 'in' ? '%MOIN*%' : '%MOMM*%', '%ADD10C,' + (0.15 * k).toFixed(4) + '*%', 'D10*', 'X' + I(pts[0][0]) + 'Y' + I(pts[0][1]) + 'D02*']
            .concat(pts.slice(1).map(function (q) { return 'X' + I(q[0]) + 'Y' + I(q[1]) + 'D01*'; })).concat(['M02*']).join('\n');
    };
    var excellonOf = function (prims, unit) {   // 옮긴 드릴을 소수점 Excellon 으로 다시 쓴다(구멍·슬롯) — 판 거버와 같은 단위
        var u = unit === 'in' ? 1 / 25.4 : 1, F = function (v) { var s = (Math.round(v * u * 1e5) / 1e5).toFixed(unit === 'in' ? 5 : 4); return s; };
        var tools = [], tn = function (dd) { var k = F(dd), i = tools.indexOf(k); if (i < 0) { tools.push(k); i = tools.length - 1; } return i + 1; };
        var body = [];
        prims.forEach(function (p) {
            if (p.t === 'flash') body.push({ t: tn(p.a.p[0]), s: 'X' + F(p.x) + 'Y' + F(p.y) });
            else if (p.t === 'path' && p.pts && p.pts.length > 1) body.push({ t: tn(p.w), s: 'X' + F(p.pts[0][0]) + 'Y' + F(p.pts[0][1]) + 'G85X' + F(p.pts[1][0]) + 'Y' + F(p.pts[1][1]) });
        });
        var out = ['M48', unit === 'in' ? 'INCH' : 'METRIC'].concat(tools.map(function (k, i) { return 'T' + (i + 1) + 'C' + k; })).concat(['%', 'G90', 'G05']), cur = 0;
        body.forEach(function (b) { if (b.t !== cur) { out.push('T' + b.t); cur = b.t; } out.push(b.s); });
        return out.concat(['M30']).join('\n');
    };
    var primsBox = function (prims) {
        var b = [1e18, 1e18, -1e18, -1e18], add = function (x, y) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
        (prims || []).forEach(function (p) { if (p.x != null) add(p.x, p.y); (p.pts || []).forEach(function (q) { add(q[0], q[1]); }); });
        return b[0] < 1e17 ? b : null;
    };
    // 옛 사내 출력 이름 규칙(실측 NAS 1.GAME, 2026-12-15) — 번호 붙은 PADS·KEY 접미·CAM350 두 글자·FPCB. 맞으면 일반 규칙보다 먼저.
    var legacyKind = function (name, r, artMax, all) {
        var n = name.toLowerCase(), m, flashes = 0;
        (r.prims || []).forEach(function (p) { if (p.t === 'flash') flashes++; });
        // 기판 업체 출력(실측 PARAN·GERANIUM): 02inn/03inn 안쪽 · *_rout 외곽 · plated_/unplated_ 구멍(거버로 준 드릴) · metal-t/b 메탈마스크(페이스트)
        if (/(^|[\/_ .-])\d+inn\.(gbr|ger|pho)$/.test(n)) return 'inner';
        if (/(^|[\/_ .-])rout(ing)?\.(gbr|ger|pho)$|_rout\.(gbr|ger|pho)$/.test(n)) return 'outline';
        if (/(^|[\/_ .-])(un)?plated[_-][\w-]*\.(gbr|ger|pho)$/.test(n) && flashes) return 'drill';
        // 사내 2020년대 출력(실측 UNIDESA 6.2LVDS·ARISTOCRAT 터치): comp/sold 동박 · silc/sils 실크 · resc/ress 마스크 · asyc/asys 조립도 · out 외곽
        if ((m = /(^|[\/_ .-])(comp|sold|silc|sils|resc|ress|asyc|asys|out)\.(gb|gbr|ger|pho)$/.exec(n))) return { comp: 'tcu', sold: 'bcu', silc: 'tsilk', sils: 'bsilk', resc: 'tmask', ress: 'bmask', asyc: 'assy', asys: 'assy', out: 'outline' }[m[2]];
        if (/(^|[\/_ .-])(drl|drill)\.(gb|gbr|ger)$/.test(n) && flashes >= 0.8 * (r.prims || []).length) return 'drill';   // FPCB drl.gbr = 구멍만 찍힌 거버(사내 PADS drill.pho 는 도면 — 선·글자가 많다)
        if ((m = /(^|[\/_ .-])metal[-_]?([tb])\w*\.(gbr|ger|pho)$/.exec(n))) return m[2] === 't' ? 'tpaste' : 'bpaste';
        // PADS 번호식: sm001021 / sm0228 — 앞 2~3자리가 층 번호(1 = 윗면, 가장 큰 art 번호 = 아랫면)
        if ((m = /(^|[\/_ .-])(sm|smd|dd|sst|ssb)(\d{4}|\d{6})\.(pho|gbr|ger|art)$/.exec(n))) {
            var ly = +m[3].slice(0, m[3].length === 4 ? 2 : 3), top = ly === 1, bot = artMax > 1 ? ly === artMax : ly === 2;
            if (m[2] === 'dd') return 'drilldwg';
            if (m[2] === 'sst') return 'tsilk';
            if (m[2] === 'ssb') return 'bsilk';
            if (m[2] === 'sm') return top ? 'tmask' : bot ? 'bmask' : null;
            if (m[2] === 'smd') return top ? 'tpaste' : bot ? 'bpaste' : null;
        }
        // KEY 접미식(…CO/SO/SCC/SCS/SMC/SMS/DR/GND/PWR — 실측 40" EMI POWER·MAPLE)
        if ((m = /[a-z0-9]{2,}?(scc|scs|smc|sms|gnd|pwr|co|so|dr)\.(gbr|ger|pho)$/.exec(n)) && !/(^|[\/_ .-])(co|so|dr)\./.test(n)) {
            return { scc: 'tsilk', scs: 'bsilk', smc: 'tmask', sms: 'bmask', gnd: 'inner', pwr: 'inner', co: 'tcu', so: 'bcu', dr: 'drilldwg' }[m[1]];
        }
        // FPCB(실측 23IEM VLED): cs/ss = 동박면, -cov = 커버레이(마스크), -silk, Nin-cs/ss = 안쪽, array = 패널
        if ((m = /(^|[\/_ .-])(cs|ss)-(cov|silk|epoxy)\.(gbr|ger|pho)$/.exec(n))) return m[3] === 'cov' ? (m[2] === 'cs' ? 'tmask' : 'bmask') : m[3] === 'silk' ? (m[2] === 'cs' ? 'tsilk' : 'bsilk') : 'assy';
        if (/(^|[\/_ .-])\d+in-(cs|ss)\.(gbr|ger|pho)$/.test(n)) return 'inner';
        if (/(^|[\/_ .-])array\.(gbr|ger|pho)$/.test(n)) return 'assy';
        // CAM350 두 글자(실측 DC-JACK): CP/SP 동박 · CM/SM 마스크 · CS/SS 실크 · DW 도면. ⚠️ FPCB 는 cs/ss 가 동박이라 패드(플래시)가 많으면 동박
        if ((m = /(^|[\/_ .-])(cp|sp|cm|sm|cs|ss|dw)\.(gbr|ger|pho)$/.exec(n))) {
            var k = m[2];
            if (k === 'cs' || k === 'ss') return flashes >= 20 ? (k === 'cs' ? 'tcu' : 'bcu') : (k === 'cs' ? 'tsilk' : 'bsilk');
            if (k === 'sm') return all.some(function (x) { return /(^|[\/_ .-])c[mps]\.(gbr|ger|pho)$/.test(x); }) ? 'bmask' : null;
            return { cp: 'tcu', sp: 'bcu', cm: 'tmask', dw: 'drilldwg' }[k];
        }
        return null;
    };
    // 드릴이 패드와 다른 원점이면 옮긴다 — 구멍 몇 개 × 패드 중심의 차이를 0.1 mm 칸에 투표해 가장 많이 겹치는 이동.
    //   그대로 둔 채 이미 절반 넘게 패드 위면 손대지 않는다. 이동 뒤 구멍의 40% 넘게(최소 4개) 패드에 닿아야 채택.
    // 드릴 자리 수를 잘못 읽었으면(머리 없는 파일 — 실측 6.2 OSD KEYPAD: 8자리 = 3.5 인데 4.4 로 읽혀 978 mm) 동박 크기에 맞게 소수점을 옮긴다
    var rescaleDrill = function (L, ls) {
        var cb = null; ls.forEach(function (C) { if (C.copper && C.bbox) cb = cb ? [Math.min(cb[0], C.bbox[0]), Math.min(cb[1], C.bbox[1]), Math.max(cb[2], C.bbox[2]), Math.max(cb[3], C.bbox[3])] : C.bbox.slice(); });
        var b = L.bbox; if (!cb || !b || !L.prims.length) return false;
        var cs = Math.max(cb[2] - cb[0], cb[3] - cb[1]), ds = Math.max(b[2] - b[0], b[3] - b[1]); if (!(cs > 0) || !(ds > 0)) return false;
        var k = 1; while (ds * k > cs * 3 && k > 1e-4) k /= 10;
        if (k === 1) while (ds * k * 10 <= cs * 1.5 && L.prims.length >= 4 && k < 1e4) k *= 10;
        if (k === 1) return false;
        L.prims.forEach(function (p) { if (p.x != null) { p.x *= k; p.y *= k; } if (p.pts) p.pts = p.pts.map(function (q) { return [q[0] * k, q[1] * k]; }); });
        L.bbox = [b[0] * k, b[1] * k, b[2] * k, b[3] * k]; L.shifted = L.shifted || [0, 0]; L.rescaled = k;
        return true;
    };
    var voteDrill = function (L, ls) {
        var pads = [];
        ls.forEach(function (C) {
            if (!C.copper) return;
            C.prims.forEach(function (p) {
                if (p.t === 'flash') pads.push([p.x, p.y]);
                else if (p.t === 'path' && p.pts && p.pts.length <= 3) { var a = p.pts[0], z = p.pts[p.pts.length - 1]; if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 3) pads.push([(a[0] + z[0]) / 2, (a[1] + z[1]) / 2]); }
                else if ((p.t === 'path' || p.t === 'fill') && p.pts && p.pts.length > 3) {   // 작은 닫힌 모양 = 그려 놓은 패드(실측 40" EMI: 플래시가 하나도 없다)
                    var mnx = 1e9, mny = 1e9, mxx = -1e9, mxy = -1e9; p.pts.forEach(function (q) { mnx = Math.min(mnx, q[0]); mxx = Math.max(mxx, q[0]); mny = Math.min(mny, q[1]); mxy = Math.max(mxy, q[1]); });
                    var e0 = p.pts[0], e1 = p.pts[p.pts.length - 1];
                    if (mxx - mnx < 12 && mxy - mny < 12 && Math.hypot(e0[0] - e1[0], e0[1] - e1[1]) < 0.05) pads.push([(mnx + mxx) / 2, (mny + mxy) / 2]);
                }
            });
        });
        var holes = L.prims.filter(function (p) { return p.t === 'flash'; });
        if (pads.length < 4 || holes.length < 4) return false;
        var G = new Map(), CELL = 1, key = function (x, y) { return Math.floor(x / CELL) + ',' + Math.floor(y / CELL); };
        pads.forEach(function (q) { var k = key(q[0], q[1]), a = G.get(k); if (!a) G.set(k, a = []); a.push(q); });
        var onPad = function (x, y, tol) {
            for (var gx = Math.floor((x - tol) / CELL); gx <= Math.floor((x + tol) / CELL); gx++) for (var gy = Math.floor((y - tol) / CELL); gy <= Math.floor((y + tol) / CELL); gy++) {
                var a = G.get(gx + ',' + gy); if (a) for (var i = 0; i < a.length; i++) if (Math.hypot(a[i][0] - x, a[i][1] - y) <= tol) return true;
            }
            return false;
        };
        var score = function (dx, dy) { var n = 0; holes.forEach(function (h) { if (onPad(h.x + dx, h.y + dy, 0.3)) n++; }); return n; };   // 그려 놓은 패드는 중심이 0.1~0.2 mm 어긋난다
        var s0 = score(0, 0); if (s0 >= holes.length * 0.5) return false;
        var step = Math.max(1, Math.floor(holes.length / 40)), votes = new Map(), padStep = Math.max(1, Math.floor(pads.length / 4000));
        for (var i = 0; i < holes.length; i += step) for (var j = 0; j < pads.length; j += padStep) {
            var k = Math.round((pads[j][0] - holes[i].x) * 10) + ',' + Math.round((pads[j][1] - holes[i].y) * 10);
            votes.set(k, (votes.get(k) || 0) + 1);
        }
        var cand = []; votes.forEach(function (v, k) { cand.push([v, k]); }); cand.sort(function (a, b) { return b[0] - a[0]; });
        var best = null, bs = s0;
        cand.slice(0, 8).forEach(function (c) { var xy = c[1].split(',').map(function (v) { return +v / 10; }), s = score(xy[0], xy[1]); if (s > bs) { bs = s; best = xy; } });
        if (!best || bs < Math.max(4, holes.length * 0.4)) return false;
        var dx = best[0], dy = best[1], b = L.bbox, sx = 0, sy = 0, sn = 0;
        holes.forEach(function (h) {   // 투표 칸(0.1 mm) 반올림을 맞은 구멍들의 평균 차이로 다듬는다
            var x = h.x + dx, y = h.y + dy, bestD = 0.3, bq = null;
            for (var gx = Math.floor((x - 0.3) / CELL); gx <= Math.floor((x + 0.3) / CELL); gx++) for (var gy = Math.floor((y - 0.3) / CELL); gy <= Math.floor((y + 0.3) / CELL); gy++) {
                var a = G.get(gx + ',' + gy); if (a) a.forEach(function (q) { var dd = Math.hypot(q[0] - x, q[1] - y); if (dd < bestD) { bestD = dd; bq = q; } });
            }
            if (bq) { sx += bq[0] - x; sy += bq[1] - y; sn++; }
        });
        if (sn) { dx += sx / sn; dy += sy / sn; }
        L.prims.forEach(function (p) { if (p.x != null) { p.x += dx; p.y += dy; } if (p.pts) p.pts = p.pts.map(function (q) { return [q[0] + dx, q[1] + dy]; }); });
        if (b) L.bbox = [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];
        L.shifted = [dx, dy]; L.alignScore = [s0, bs, holes.length];
        return true;
    };
    var STACK_TYPE = { tcu: ['top', 'copper'], bcu: ['bottom', 'copper'], inner: ['inner', 'copper'], tmask: ['top', 'soldermask'], bmask: ['bottom', 'soldermask'],
        tsilk: ['top', 'silkscreen'], bsilk: ['bottom', 'silkscreen'], tpaste: ['top', 'solderpaste'], bpaste: ['bottom', 'solderpaste'], outline: ['all', 'outline'], drill: ['all', 'drill'] };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var f4 = function (v) { return (Math.round(v * 1e4) / 1e4).toString(); };

    // ───────────────────────── 거버 (RS-274X) ─────────────────────────
    // 결과: { prims:[{t:'path'|'fill'|'flash', ...}], bbox, fn(X2 FileFunction), skipped:{} } — 좌표는 mm.
    var evalExpr = function (expr, vars) {
        var s = String(expr).replace(/\$(\d+)/g, function (_, n) { return '(' + (vars[n] || 0) + ')'; }).replace(/[xX]/g, '*');
        if (!/^[0-9.+\-*\/() ]*$/.test(s) || !s.trim()) return 0;
        try { var v = Function('return (' + s + ');')(); return isFinite(v) ? v : 0; } catch (e) { return 0; }
    };
    var rot = function (x, y, deg) { if (!deg) return [x, y]; var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
    var arcPts = function (sx, sy, ex, ey, cx, cy, cw, full) {
        var r = Math.hypot(sx - cx, sy - cy), a0 = Math.atan2(sy - cy, sx - cx), a1 = Math.atan2(ey - cy, ex - cx), d = a1 - a0;
        if (cw) { if (d >= 0) d -= Math.PI * 2; } else { if (d <= 0) d += Math.PI * 2; }
        if (full) d = cw ? -Math.PI * 2 : Math.PI * 2;
        var n = Math.max(2, Math.ceil(Math.abs(d) / (Math.PI * 2) * P.arcSeg)), o = [];
        for (var i = 1; i <= n; i++) { var a = a0 + d * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
        return o;
    };
    window._pcbParseGerber = function (text) {
        var src = String(text || ''), i = 0, L = src.length;
        var fmt = { lead: true, xi: 2, xd: 4, yi: 2, yd: 4, inc: false }, scale = 1;   // mm 기준 배율(인치면 25.4)
        var aps = {}, macros = {}, prims = [], skipped = {}, fn = '';
        var st = { x: 0, y: 0, mode: 1, multi: true, region: false, ap: null, clear: false, regPts: null, path: null, lastD: 2 };
        var minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
        var ext = function (x, y, r) { r = r || 0; if (x - r < minX) minX = x - r; if (x + r > maxX) maxX = x + r; if (y - r < minY) minY = y - r; if (y + r > maxY) maxY = y + r; };
        var skip = function (k) { skipped[k] = (skipped[k] || 0) + 1; };
        var coord = function (s, intD, decD) {
            if (s == null || s === '') return null;
            if (s.indexOf('.') >= 0) return parseFloat(s) * scale;
            var neg = s[0] === '-'; s = s.replace(/^[+-]/, '');
            if (!fmt.lead) { while (s.length < intD + decD) s += '0'; }
            var v = parseInt(s, 10) / Math.pow(10, decD);
            return (neg ? -v : v) * scale;
        };
        var flushPath = function () { if (st.path && st.path.pts.length > 1) prims.push(st.path); st.path = null; };
        var flushRegion = function () { if (st.regPts && st.regPts.length > 2) { prims.push({ t: 'fill', pts: st.regPts, clear: st.clear }); } st.regPts = null; };
        var apSize = function (a) { if (!a) return 0.1; if (a.t === 'C') return a.p[0]; if (a.t === 'R' || a.t === 'O') return Math.min(a.p[0], a.p[1]); if (a.t === 'P') return a.p[0]; return 0.2; };
        var ext1 = function (cmd) {
            var c = cmd.trim(); if (!c) return;
            var m;
            if ((m = /^FS([LTD])?([AI])?X(\d)(\d)Y(\d)(\d)/.exec(c))) { fmt.lead = m[1] !== 'T'; fmt.inc = m[2] === 'I'; fmt.xi = +m[3]; fmt.xd = +m[4]; fmt.yi = +m[5]; fmt.yd = +m[6]; return; }
            if (c === 'MOIN') { scale = 25.4; return; }
            if (c === 'MOMM') { scale = 1; return; }
            if ((m = /^LP([DC])/.exec(c))) { flushPath(); st.clear = m[1] === 'C'; return; }
            if ((m = /^TF\.FileFunction,(.*)$/.exec(c))) { fn = m[1]; return; }
            if ((m = /^ADD(\d+)([^,]+),?(.*)$/.exec(c))) {
                m[1] = String(+m[1]);   // 사내 PADS 는 정의만 %ADD015…, 고를 땐 D15 — 앞 0 을 안 떼면 패드·배선이 전부 0.1 mm 로 그려졌다(2026-12-15)
                var t = m[2], ps = m[3] ? m[3].split('X').map(function (v) { return parseFloat(v) * scale; }) : [];
                if (t === 'C' || t === 'R' || t === 'O') aps[m[1]] = { t: t, p: ps };
                else if (t === 'P') { var raw = m[3].split('X'); aps[m[1]] = { t: 'P', p: [parseFloat(raw[0]) * scale, parseFloat(raw[1]) || 4, parseFloat(raw[2]) || 0] }; }
                else aps[m[1]] = { t: 'M', name: t, args: m[3] ? m[3].split('X').map(parseFloat) : [] };
                return;
            }
            if (/^(OF|SF|IP|IN|LN|AS|MI|IR|TA|TO|TD|TF|LM|LR|LS)/.test(c)) return;   // 표시에 영향 적은 것 — 그대로 지난다
            skip('%' + c.slice(0, 2));
        };
        var macro = function (body) {   // %AMname*prim*prim*%
            var parts = body.split('*'), name = parts.shift().slice(2).trim();
            macros[name] = parts.map(function (p) { return p.trim(); }).filter(function (p) { return p && p[0] !== '0'; });
        };
        var flash = function (x, y) {
            var a = aps[st.ap]; if (!a) { skip('D?'); return; }
            prims.push({ t: 'flash', x: x, y: y, a: a, clear: st.clear });
            var r = a.t === 'C' ? a.p[0] / 2 : a.t === 'P' ? a.p[0] / 2 : a.t === 'M' ? 0 : Math.hypot(a.p[0], a.p[1]) / 2;
            if (a.t === 'M') { var sh = a._sh || macroShapes(a); sh.forEach(function (s) { s.pts.forEach(function (q) { ext(x + q[0], y + q[1]); }); }); a._sh = sh; }
            else ext(x, y, r);
        };
        var macroShapes = function (a) {   // → [{pts:[[x,y]], clear}] (매크로 좌표는 이미 단위 그대로 — 배율 적용)
            if (a._sh) return a._sh;
            var defs = macros[a.name] || [], vars = {}, out = [];
            (a.args || []).forEach(function (v, k) { vars[k + 1] = v; });
            defs.forEach(function (d) {
                var mv = /^\$(\d+)=(.*)$/.exec(d); if (mv) { vars[mv[1]] = evalExpr(mv[2], vars); return; }
                var f = d.split(',').map(function (e) { return evalExpr(e, vars); }), code = f[0], expo = f[1] !== 0, S = scale, pts = [], k;
                if (code === 1) { var r = f[2] * S / 2, c = rot(f[3] * S, f[4] * S, f[5] || 0); for (k = 0; k < 32; k++) pts.push([c[0] + r * Math.cos(k / 16 * Math.PI), c[1] + r * Math.sin(k / 16 * Math.PI)]); }
                else if (code === 20 || code === 2) {
                    var w = f[2] * S / 2, x1 = f[3] * S, y1 = f[4] * S, x2 = f[5] * S, y2 = f[6] * S, len = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / len * w, ny = (x2 - x1) / len * w;
                    pts = [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]].map(function (q) { return rot(q[0], q[1], f[7] || 0); });
                } else if (code === 21) {
                    var hw = f[2] * S / 2, hh = f[3] * S / 2, cx = f[4] * S, cy = f[5] * S;
                    pts = [[cx - hw, cy - hh], [cx + hw, cy - hh], [cx + hw, cy + hh], [cx - hw, cy + hh]].map(function (q) { return rot(q[0], q[1], f[6] || 0); });
                } else if (code === 4) {
                    var n = f[2]; for (k = 0; k <= n; k++) pts.push([f[3 + k * 2] * S, f[4 + k * 2] * S]);
                    var rr = f[3 + (n + 1) * 2] || 0; pts = pts.map(function (q) { return rot(q[0], q[1], rr); });
                } else if (code === 5) {
                    var nv = f[2], pr = f[5] * S / 2; for (k = 0; k < nv; k++) { var an = (f[6] || 0) * Math.PI / 180 + k / nv * Math.PI * 2; pts.push(rot(f[3] * S + pr * Math.cos(an), f[4] * S + pr * Math.sin(an), 0)); }
                } else if (code === 7) {   // 서멀 — 바깥 원으로 근사
                    var ro = f[3] * S / 2; for (k = 0; k < 24; k++) pts.push([f[1] * S + ro * Math.cos(k / 12 * Math.PI), f[2] * S + ro * Math.sin(k / 12 * Math.PI)]); expo = true;
                } else { skip('AM' + code); return; }
                out.push({ pts: pts, clear: !expo });
            });
            a._sh = out; return out;
        };
        var word = function (w) {
            w = w.trim(); if (!w) return;
            if (/^G0?4/.test(w)) return;            // 주석
            if (/^M0?2/.test(w)) return;
            var m, g = w.match(/G(\d+)/g) || [];
            g.forEach(function (gc) {
                var n = parseInt(gc.slice(1), 10);
                if (n === 1 || n === 2 || n === 3) st.mode = n;
                else if (n === 74) st.multi = false; else if (n === 75) st.multi = true;
                else if (n === 36) { flushPath(); st.region = true; st.regPts = null; }
                else if (n === 37) { flushRegion(); st.region = false; }
                else if (n === 70) scale = 25.4; else if (n === 71) scale = 1;
                else if (n === 90 || n === 91 || n === 54 || n === 55) { /* 지난다 */ }
            });
            var gx = /X([+-]?[\d.]+)/.exec(w), gy = /Y([+-]?[\d.]+)/.exec(w), gi = /I([+-]?[\d.]+)/.exec(w), gj = /J([+-]?[\d.]+)/.exec(w), gd = /D(\d+)/.exec(w);
            var d = gd ? parseInt(gd[1], 10) : null;
            if (d != null && d >= 10) { flushPath(); st.ap = String(d); return; }
            if (!gx && !gy && d == null) return;
            if (d == null) d = st.lastD; else st.lastD = d;
            var nx = gx ? coord(gx[1], fmt.xi, fmt.xd) : st.x, ny = gy ? coord(gy[1], fmt.yi, fmt.yd) : st.y;
            if (fmt.inc) { if (gx) nx = st.x + nx; if (gy) ny = st.y + ny; }
            if (d === 1) {
                var seg = [[nx, ny]];
                if (st.mode !== 1) {
                    var I = gi ? coord(gi[1], fmt.xi, fmt.xd) : 0, J = gj ? coord(gj[1], fmt.yi, fmt.yd) : 0, cx, cy;
                    if (st.multi) { cx = st.x + I; cy = st.y + J; }
                    else {   // 한 사분면 — 부호 넷 중 반지름이 맞고 90° 안인 것
                        var best = null;
                        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (sg) {
                            var ccx = st.x + sg[0] * Math.abs(I), ccy = st.y + sg[1] * Math.abs(J), e = Math.abs(Math.hypot(nx - ccx, ny - ccy) - Math.hypot(st.x - ccx, st.y - ccy));
                            if (!best || e < best.e) best = { e: e, cx: ccx, cy: ccy };
                        });
                        cx = best.cx; cy = best.cy;
                    }
                    seg = arcPts(st.x, st.y, nx, ny, cx, cy, st.mode === 2, st.multi && Math.abs(nx - st.x) < 1e-9 && Math.abs(ny - st.y) < 1e-9);
                }
                if (st.region) {
                    if (!st.regPts) st.regPts = [[st.x, st.y]];
                    seg.forEach(function (q) { st.regPts.push(q); ext(q[0], q[1]); });
                } else {
                    var a = aps[st.ap], w = apSize(a);
                    if (!st.path || st.path.ap !== st.ap || st.path.clear !== st.clear) { flushPath(); st.path = { t: 'path', pts: [[st.x, st.y]], w: w, sq: !!(a && a.t === 'R'), ap: st.ap, clear: st.clear }; ext(st.x, st.y, w / 2); }
                    seg.forEach(function (q) { st.path.pts.push(q); ext(q[0], q[1], w / 2); });
                }
            } else if (d === 2) {
                if (st.region) { flushRegion(); } else flushPath();
            } else if (d === 3) { flushPath(); flash(nx, ny); }
            st.x = nx; st.y = ny;
        };
        while (i < L) {
            var ch = src[i];
            if (ch === '\r' || ch === '\n' || ch === ' ' || ch === '\t') { i++; continue; }
            if (ch === '%') {
                var e = src.indexOf('%', i + 1); if (e < 0) break;
                var body = src.slice(i + 1, e).replace(/[\r\n]/g, '');
                if (/^AM/.test(body)) macro(body); else body.split('*').forEach(ext1);
                i = e + 1; continue;
            }
            var s2 = src.indexOf('*', i); if (s2 < 0) break;
            word(src.slice(i, s2).replace(/[\r\n\s]/g, ''));
            i = s2 + 1;
        }
        flushPath(); flushRegion();
        if (!prims.length && !/%FS|%MO|G0?4|D0?[123]\*/.test(src.slice(0, 4000))) throw new Error(_t('거버 파일이 아닌 것 같습니다', 'Does not look like a Gerber file'));
        return { prims: prims, bbox: minX < 1e17 ? [minX, minY, maxX, maxY] : null, fn: fn, neg: /TF\.FilePolarity,Negative|%IPNEG/.test(src), skipped: skipped, unit: scale === 25.4 ? 'in' : 'mm' };
    };

    // ───────────────────────── Excellon 드릴 ─────────────────────────
    // ⚠️ 사내 PADS 드릴(nc.drl, 실측)은 머리(M48·INCH/METRIC)가 없다 — 단위·자리수를 공구 지름과 좌표 모양으로 가린다:
    //    공구 지름이 전부 0.2 보다 작으면 인치(T1C.00984 = 0.25mm), 앞자리 0 이 보이면 LZ(뒤 0 생략), 자리수는 인치 2.4 · mm 3.3.
    window._pcbParseDrill = function (text) {
        var lines = String(text || '').split(/\r\n|\r|\n/), tools = {}, cur = null, unit = '', lz = null, idig = null, ddig = null, m48 = false, m;
        var raw = [];   // [{tool, xs, ys, slot:{xs,ys}}] — 단위가 정해진 뒤 숫자로
        lines.forEach(function (ln) {
            ln = ln.trim(); if (!ln) return;
            if ((m = /FILE_FORMAT\s*=\s*(\d+):(\d+)/i.exec(ln))) { idig = +m[1]; ddig = +m[2]; return; }
            if (ln[0] === ';') return;
            if (ln === 'M48') { m48 = true; return; }
            if (/^(INCH|METRIC)/.test(ln)) { unit = /^INCH/.test(ln) ? 'in' : 'mm'; if (/,LZ/.test(ln)) lz = true; else if (/,TZ/.test(ln)) lz = false; if ((m = /,(0+)\.(0+)/.exec(ln))) { idig = m[1].length; ddig = m[2].length; } return; }
            if (ln === 'M72') { unit = 'in'; return; } if (ln === 'M71') { unit = 'mm'; return; }
            if ((m = /^T(\d+)(?:F\d+)?(?:S\d+)?C([\d.]+)/.exec(ln))) { tools[+m[1]] = parseFloat(m[2]); if (!m48) cur = +m[1]; return; }
            if ((m = /^T(\d+)\b/.exec(ln)) && !/[XY]/.test(ln)) { cur = +m[1]; return; }
            if (/^(M30|M00|M95|%|G90|G05|G00|G01|M15|M16|M17)$/.test(ln)) return;
            var sl = /^(.*)G85(.*)$/.exec(ln), pa = sl ? sl[1] : ln;
            var mx = /X([+-]?[\d.]+)/.exec(pa), my = /Y([+-]?[\d.]+)/.exec(pa);
            if (!mx && !my) return;
            var e = { tool: cur, x: mx && mx[1], y: my && my[1] };
            if (sl) { var ex = /X([+-]?[\d.]+)/.exec(sl[2]), ey = /Y([+-]?[\d.]+)/.exec(sl[2]); e.slot = { x: ex && ex[1], y: ey && ey[1] }; }
            raw.push(e);
        });
        if (!raw.length) throw new Error(_t('드릴 구멍을 하나도 못 읽었습니다', 'No drill holes found'));
        var tv = Object.keys(tools).map(function (k) { return tools[k]; });
        if (!unit) unit = tv.length && Math.max.apply(null, tv) < 0.2 ? 'in' : 'mm';
        if (lz == null) lz = raw.some(function (e) { return /^[+-]?0\d/.test(e.x || '') || /^[+-]?0\d/.test(e.y || ''); });
        var k = unit === 'in' ? 25.4 : 1, I = idig != null ? idig : (unit === 'in' ? 2 : 3), D = ddig != null ? ddig : (unit === 'in' ? 4 : 3);
        var num = function (s) {
            if (s.indexOf('.') >= 0) return parseFloat(s) * k;
            var neg = s[0] === '-'; s = s.replace(/^[+-]/, '');
            if (lz) { while (s.length < I + D) s += '0'; }
            var v = parseInt(s, 10) / Math.pow(10, D);
            return (neg ? -v : v) * k;
        };
        var prims = [], x = 0, y = 0, minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
        var ext = function (px, py, r) { minX = Math.min(minX, px - r); maxX = Math.max(maxX, px + r); minY = Math.min(minY, py - r); maxY = Math.max(maxY, py + r); };
        raw.forEach(function (e) {
            if (e.x) x = num(e.x); if (e.y) y = num(e.y);
            var dd = (tools[e.tool] || 0.8 / k) * k, r = dd / 2;
            if (e.slot) {
                var x0 = x, y0 = y; if (e.slot.x) x = num(e.slot.x); if (e.slot.y) y = num(e.slot.y);
                prims.push({ t: 'path', pts: [[x0, y0], [x, y]], w: dd }); ext(x0, y0, r); ext(x, y, r);
            } else { prims.push({ t: 'flash', x: x, y: y, a: { t: 'C', p: [dd] }, hole: true }); ext(x, y, r); }
        });
        return { prims: prims, bbox: [minX, minY, maxX, maxY], fn: 'Plated', skipped: {}, tools: tv.length, unit: unit, lz: !!lz, places: [I, D] };
    };

    // ───────────────────────── PADS ASCII ─────────────────────────
    // PADS Layout(PowerPCB) ASCII — *LINES*(보드 외곽·2D 선·동박) · *VIA* · *PARTDECAL*(부품 모양·패드) · *PARTTYPE* · *PART*(배치) ·
    // *ROUTE*(넷별 핀쌍·배선·비아) · *TEXT*. PADS Logic(회로도) ASCII 는 *LINES*·*TEXT*·*PART* 위치까지.
    // 결과의 prim 에 net(넷 이름)·ref(부품 번호)를 달아 js/94 의 고르기(넷·부품)·BOM 설치지점 맞추기에 쓴다.
    var isPieceHead = function (s) { return /^(OPEN|CLOSED|CIRCLE|COPOPN|COPCLS|COPCIR|CIRCUR|COPCUT|BRDOPN|BRDCLS|BRDCIR|KPTOPN|KPTCLS|KPTCIR|LINES|TAG|CUTOUT)\b/.test(s); };
    // PADS 기본 문서 레이어 번호(2D 선·실크가 실리는 곳) → 이름·면·색
    var PADS_LAYERS = { 20: ['부품 배치 외형', 'Component outline', ''], 21: ['윗면 솔더마스크', 'Top mask', 't'], 22: ['아랫면 페이스트', 'Bottom paste', 'b'], 23: ['윗면 페이스트', 'Top paste', 't'], 24: ['드릴 도면', 'Drill drawing', ''],
        26: ['윗면 실크', 'Top silk', 't'], 27: ['윗면 조립도', 'Top assembly', 't'], 28: ['아랫면 솔더마스크', 'Bottom mask', 'b'], 29: ['아랫면 실크', 'Bottom silk', 'b'], 30: ['아랫면 조립도', 'Bottom assembly', 'b'] };
    window._pcbParsePads = function (text) {
        var lines = String(text || '').split(/\r\n|\r|\n/), head = lines[0] || '';
        if (!/^!PADS-/i.test(head)) throw new Error(_t('PADS ASCII 파일이 아닙니다(첫 줄이 !PADS- 로 시작해야 함)', 'Not a PADS ASCII file'));
        var logic = /LOGIC/i.test(head);
        // BASIC = 1/38100 mil (실제 PADS 2005 파일 실측: 보드 211,500,000 = 141 mm)
        var u = /-MILS/i.test(head) ? 0.0254 : /-METRIC/i.test(head) ? 1 : /-INCHES/i.test(head) ? 25.4 : /-BASIC/i.test(head) ? 0.0254 / 38100 : 0.0254;
        var layers = {}, order = [], skipped = {}, minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
        var L = function (key, ko, en) { if (!layers[key]) { layers[key] = { key: key, ko: ko, en: en, prims: [] }; order.push(key); } return layers[key]; };
        var ext = function (x, y, r) { r = r || 0; minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); minY = Math.min(minY, y - r); maxY = Math.max(maxY, y + r); };
        // 구역별로 줄 범위를 먼저 나눈다
        var secs = {}, sec = '', i;
        for (i = 1; i < lines.length; i++) {
            var mh = /^\*([A-Z]+)\*/.exec(lines[i]);
            if (mh && mh[1] !== 'REMARK' && mh[1] !== 'SIGNAL') { sec = mh[1]; (secs[sec] = secs[sec] || []).push([i + 1]); continue; }
            if (sec) { var arr = secs[sec]; arr[arr.length - 1][1] = i + 1; }
        }
        var each = function (name, fn) { (secs[name] || []).forEach(function (r) { for (var k = r[0]; k < (r[1] || r[0]); k++) fn(k); }); };
        var range = function (name) { var out = []; each(name, function (k) { out.push(k); }); return out; };
        var num = Number;
        // *VIA* 패드 지름
        var viaSize = {};
        (function () { var rr = range('VIA'); for (var q = 0; q < rr.length; q++) { var t = lines[rr[q]].trim(), mm = /^(\S+)\s+([\d.]+)\s+(\d+)(?:\s+\d+\s+\d+)?\s*$/.exec(t); if (mm && isNaN(+mm[1])) { var lv = /^-?\d+\s+([\d.]+)/.exec((lines[rr[q] + 1] || '').trim()); if (lv) viaSize[mm[1].toUpperCase()] = +lv[1] * u; } } })();
        var viaD = function (name, w) { return viaSize[String(name || '').toUpperCase()] || Math.max(w * 2, 0.5); };
        // 조각(piece) 읽기 — 머리 줄 다음 corners 줄
        var readPiece = function (k) {
            var ph = lines[k].trim().split(/\s+/), nc = +ph[1] || 0, pts = [];
            for (var c = 0; c < nc && k + 1 + c < lines.length; c++) { var cp = lines[k + 1 + c].trim().split(/\s+/).map(num); pts.push([cp[0], cp[1]]);
                if (cp.length >= 8 && cp.slice(2, 8).every(isFinite) && cp[3]) {   // 원호: 시작각·벌어진 각(1/10°) + 원의 범위 → 다음 모서리까지 잘게
                    var ax = (cp[4] + cp[6]) / 2, ay = (cp[5] + cp[7]) / 2, ar = Math.abs(cp[6] - cp[4]) / 2, a0 = cp[2] / 1800 * Math.PI, da = cp[3] / 1800 * Math.PI, ns = Math.max(2, Math.ceil(Math.abs(da) / 0.2));
                    if (ar > 0 && Math.hypot(ax + ar * Math.cos(a0) - cp[0], ay + ar * Math.sin(a0) - cp[1]) < ar * 0.05) for (var as = 1; as < ns; as++) pts.push([ax + ar * Math.cos(a0 + da * as / ns), ay + ar * Math.sin(a0 + da * as / ns)]);
                } }
            return { type: ph[0], w: +ph[2] || 0, lev: ph[4] != null ? ph[4] : ph[3], pts: pts, next: k + 1 + nc };
        };
        var pieceToPrims = function (pc, xf, w, extra) {
            var out = [];
            var tp = function (q) { return xf(q[0], q[1]); };
            if (/CIR/.test(pc.type) || pc.type === 'CIRCLE') {
                if (pc.pts.length >= 2) { var a = tp(pc.pts[0]), b = tp(pc.pts[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, r = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, cc = [];
                    for (var k = 0; k <= 48; k++) cc.push([cx + r * Math.cos(k / 24 * Math.PI), cy + r * Math.sin(k / 24 * Math.PI)]);
                    out.push(Object.assign({ t: 'path', pts: cc, w: w || 0.1 }, extra)); ext(cx, cy, r); }
            } else if (pc.pts.length > 1) {
                var pts = pc.pts.map(tp);
                if (/CLS|CLOSED/.test(pc.type)) pts.push(pts[0]);
                out.push(Object.assign({ t: /^COP/.test(pc.type) && /CLS/.test(pc.type) ? 'fill' : 'path', pts: pts, w: w || 0.1 }, extra));
                pts.forEach(function (q) { ext(q[0], q[1], (w || 0) / 2); });
            }
            return out;
        };
        // *LINES*
        (function () {
            var rr = range('LINES'), q = 0;
            while (q < rr.length) {
                var k = rr[q], hp = lines[k].trim().split(/\s+/);
                if (hp.length >= 5 && !isNaN(+hp[2]) && !isNaN(+hp[3]) && !isNaN(+hp[4]) && isNaN(+hp[0]) && !isPieceHead(hp[0])) {
                    var bx = +hp[2], by = +hp[3], np = +hp[4], typ = String(hp[1]).toUpperCase(), kk = k + 1;
                    for (var pc = 0; pc < np && kk < lines.length; pc++) {
                        if (!isPieceHead(lines[kk].trim())) break;
                        var P0 = readPiece(kk); kk = P0.next;
                        var lay = typ === 'BOARD' ? L('board', '보드 외곽', 'Board outline') : (/COP/.test(typ) || /^COP/.test(P0.type)) ? L('l' + P0.lev, '레이어 ' + P0.lev, 'Layer ' + P0.lev) : L('d' + P0.lev, !logic && PADS_LAYERS[P0.lev] ? PADS_LAYERS[P0.lev][0] : (logic ? '선 ' : '2D 선 ') + P0.lev, !logic && PADS_LAYERS[P0.lev] ? PADS_LAYERS[P0.lev][1] : (logic ? 'Lines ' : '2D lines ') + P0.lev);
                        pieceToPrims(P0, function (x, y) { return [(bx + x) * u, (by + y) * u]; }, P0.w * u).forEach(function (o) { lay.prims.push(o); });
                    }
                    while (q < rr.length && rr[q] < kk) q++;
                    continue;
                }
                q++;
            }
        })();
        // *TEXT*
        (function () {
            var rr = range('TEXT'), q = 0;
            while (q < rr.length) {
                var k = rr[q], tp = lines[k].trim().split(/\s+/);
                if (tp.length >= 6 && !isNaN(+tp[0]) && !isNaN(+tp[1]) && k + 1 < lines.length) {
                    var tj = k + 1;
                    if (/^\S+\s*<[^>]*>\s*$|^(Regular|Bold|Italic|Underline)\b.*,H=\d+,D=\d+\s/.test(lines[tj].trim()) && tj + 1 < lines.length) tj++;   // 새 판: 글꼴 줄 다음이 글자
                    var tx = +tp[0] * u, ty = +tp[1] * u, th = Math.max((+tp[4] || 50) * u, 0.3);
                    L('text', '글자', 'Text').prims.push({ t: 'text', x: tx, y: ty, h: th, txt: lines[tj].trim() }); ext(tx, ty, th);
                    while (q < rr.length && rr[q] <= tj) q++;
                    continue;
                }
                q++;
            }
        })();
        // *PARTDECAL* — 조각(외형) · 단자(T) · 패드 스택(PAD)
        var decals = {};
        (function () {
            var rr = range('PARTDECAL'), q = 0, cur = null;
            while (q < rr.length) {
                var k = rr[q], t = lines[k].trim(), m;
                if ((m = /^(\S+)\s+([IMUN])\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/.exec(t))) {
                    // ⚠️ 데칼마다 제 단위가 있다(I = mil, M = mm) — 실측: 한 파일에 둘이 섞인다. BASIC 파일은 전부 기본 단위
                    cur = decals[m[1]] = { name: m[1], pieces: [], terms: [], stacks: {}, u: /-BASIC/i.test(head) ? u : m[2] === 'M' ? 1 : m[2] === 'I' ? 0.0254 : u };
                    var np = +m[5], kk = k + 1;
                    for (var pc = 0; pc < np && kk < lines.length; pc++) { if (!isPieceHead(lines[kk].trim())) break; var P0 = readPiece(kk); kk = P0.next; cur.pieces.push(P0); }
                    while (q < rr.length && rr[q] < kk) q++;
                    continue;
                }
                if (cur && (m = /^T(-?[\d.]+)\s+(-?[\d.]+)(?:\s+-?[\d.]+\s+-?[\d.]+\s+(\S+))?/.exec(t))) { cur.terms.push([+m[1], +m[2], m[3] || '']); q++; continue; }   // 다섯째 = 핀 이름(A1 …)
                if (cur && (m = /^PAD\s+(\d+)\s+(\d+)/.exec(t))) {
                    var n = +m[2], st = [];
                    for (var s = 1; s <= n && k + s < lines.length; s++) st.push(lines[k + s].trim().split(/\s+/));
                    cur.stacks[m[1]] = st;
                    while (q < rr.length && rr[q] <= k + n) q++;
                    continue;
                }
                q++;
            }
        })();
        // *PARTTYPE* — 부품 형식 → 데칼(대체 데칼은 ':' 로)
        var ptypes = {};
        var pnames = {};
        each('PARTTYPE', function (k) { var m = /^(\S+)\s+(\S+)\s+(?:[IMUN]\s+)?[A-Z]{3}\s+\d+\s+\d+\s+\d+\s+\d+/.exec(lines[k].trim()) || /^(\S+)\s+(\S+)\s+[IMUN]\s+\S+\s+\d+\s+\d+\s+\d+\s+\d+/.exec(lines[k].trim()); if (m) { ptypes[m[1]] = m[2].split(':');
            // 핀 이름(+ − · A C · BGA 의 A1 …)은 데칼이 아니라 여기 있다 — "게이트 0 신호핀 0 이름 N" 인 형식만 이름 줄이 바로 온다
            var pq = /\s(\d+)\s+(\d+)\s+(\d+)\s+\d+(?:\s+[YN])?\s*$/.exec(lines[k].trim());
            if (pq && pq[1] === '0' && pq[2] === '0' && +pq[3] > 0) { var pl0 = []; for (var z = k + 1; z < lines.length && pl0.length < +pq[3]; z++) { var tz = lines[z].trim(); if (!tz || tz[0] === '*') break; pl0 = pl0.concat(tz.split(/\s+/)); } if (pl0.length === +pq[3]) pnames[m[1]] = pl0; }
        } });
        // *ROUTE* — 넷별 핀쌍(핀 → 넷) · 배선 · 비아
        var pinNet = {}, nets = {};
        (function () {
            var rr = range('ROUTE'), q = 0, net = '';
            while (q < rr.length) {
                var k = rr[q], t = lines[k].trim(), m;
                if ((m = /^\*SIGNAL\*\s+(\S+)/.exec(t))) { net = m[1]; nets[net] = nets[net] || { pins: [] }; q++; continue; }
                var tk = t.split(/\s+/);
                if (net && tk.length >= 2 && /^[^.\s]+\.[^.\s]+$/.test(tk[0]) && isNaN(+tk[0])) {   // 핀쌍 줄 "U1.1 R1.2"
                    tk.forEach(function (pp) { if (/^[^.\s]+\.[^.\s]+$/.test(pp) && isNaN(+pp)) { if (!pinNet[pp]) nets[net].pins.push(pp); pinNet[pp] = net; } });
                    q++; continue;
                }
                if (tk.length >= 4 && !isNaN(+tk[0]) && !isNaN(+tk[1]) && !isNaN(+tk[2])) {
                    var run = [];
                    while (q < rr.length) {
                        var z = lines[rr[q]].trim().split(/\s+/);
                        if (!(z.length >= 4 && !isNaN(+z[0]) && !isNaN(+z[1]) && !isNaN(+z[2]))) break;
                        run.push({ x: +z[0] * u, y: +z[1] * u, l: +z[2], w: (+z[3] || 0) * u, via: z.slice(5).filter(function (x) { return /VIA/i.test(x); })[0], arc: (/^C?CW$/.exec(z[5] || '') || [''])[0] });
                        q++;
                    }
                    // CW·CCW 줄은 배선 점이 아니라 둥근 꺾임의 **원 중심** — 앞뒤 점 사이를 원호로 잇는다(실측 USB 차동선)
                    for (var ri = run.length - 2; ri > 0; ri--) {
                        var ac = run[ri]; if (!ac.arc) continue;
                        var pa = run[ri - 1], pb = run[ri + 1], t0 = Math.atan2(pa.y - ac.y, pa.x - ac.x), t1 = Math.atan2(pb.y - ac.y, pb.x - ac.x), rr0 = Math.hypot(pa.x - ac.x, pa.y - ac.y), dt = t1 - t0, mid = [];
                        if (ac.arc === 'CCW') { while (dt < 0) dt += Math.PI * 2; } else { while (dt > 0) dt -= Math.PI * 2; }
                        var ns = Math.max(1, Math.ceil(Math.abs(dt) / 0.25));
                        for (var ai = 1; ai < ns; ai++) mid.push({ x: ac.x + rr0 * Math.cos(t0 + dt * ai / ns), y: ac.y + rr0 * Math.sin(t0 + dt * ai / ns), l: pa.l, w: pa.w });
                        run.splice.apply(run, [ri, 1].concat(mid));
                    }
                    run.forEach(function (a, s) {
                        if (a.via) L('via', '비아', 'Vias').prims.push({ t: 'flash', x: a.x, y: a.y, a: { t: 'C', p: [viaD(a.via, a.w)] }, net: net, hole: true });
                        var b = run[s + 1]; if (!b || !a.w || !a.l || a.l > 64) return;   // 폭 0 = 안 그은 연결선, 65 = 패드 끝
                        var ly = L('l' + a.l, '레이어 ' + a.l, 'Layer ' + a.l);
                        ly.prims.push({ t: 'path', pts: [[a.x, a.y], [b.x, b.y]], w: a.w, net: net }); ext(a.x, a.y, a.w); ext(b.x, b.y, b.w);
                    });
                    continue;
                }
                q++;
            }
        })();
        // *POUR* — 동박 면(2026-12-15 사용자 요청). POUROUT = 사람이 그린 범위(+넷), HATOUT = 실제로 채워진 모양, VOIDOUT = 그 안의 빈 곳(주인 = HATOUT).
        //   조각 머리 "POLY 줄수 원호수 폭 층" · 원호 줄 "중심x 중심y 시작각 벌어진각(1/10°)" 이 앞뒤 모서리 사이에 낀다.
        //   PADTHERM·VIATHERM = 패드·비아와 면을 잇는 짧은 선(폭 0 인 것은 없는 선). 안 채워진 면은 범위만 선으로.
        (function () {
            var rr = range('POUR'), q = 0, outs = {}, hats = {}, order2 = [], filled = {}, empty = 0, therm = [];
            while (q < rr.length) {
                var m = /^(\S+)\s+([A-Z]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(\d+)\s+\d+\s+(\S+)(?:\s+(\S+))?/.exec(lines[rr[q]].trim());
                if (!m || isPieceHead(m[1])) { q++; continue; }
                var k = rr[q] + 1, bx = +m[3], by = +m[4], first = null;
                for (var pc = 0; pc < +m[5] && k < lines.length; pc++) {
                    var h = /^(POLY|CIRCLE|CIRCUT|SEG|CLOSED|OPEN)\s+(\d+)\s+(\d+)\s+([\d.]+)\s+(\d+)/.exec(lines[k].trim()); if (!h) break;
                    var tot = +h[2] + +h[3], pts = [], cen = null;
                    for (var c = 1; c <= tot && k + c < lines.length; c++) {
                        var v = lines[k + c].trim().split(/\s+/).map(Number), x = (bx + v[0]) * u, y = (by + v[1]) * u;
                        if (v.length >= 4) { cen = [x, y, v[3]]; continue; }
                        if (cen && pts.length) {
                            var pv = pts[pts.length - 1], a0 = Math.atan2(pv[1] - cen[1], pv[0] - cen[0]), r = Math.hypot(pv[0] - cen[0], pv[1] - cen[1]), da = cen[2] / 1800 * Math.PI, ns = Math.max(1, Math.ceil(Math.abs(da) / 0.35));
                            for (var s = 1; s < ns; s++) pts.push([cen[0] + r * Math.cos(a0 + da * s / ns), cen[1] + r * Math.sin(a0 + da * s / ns)]);
                        }
                        cen = null; pts.push([x, y]);
                    }
                    k += tot + 1;
                    if (/^CIR/.test(h[1]) && pts.length >= 2) {
                        var A = pts[0], B = pts[1], ox = (A[0] + B[0]) / 2, oy = (A[1] + B[1]) / 2, rd = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2; pts = [];
                        for (var g = 0; g < 24; g++) pts.push([ox + rd * Math.cos(g / 12 * Math.PI), oy + rd * Math.sin(g / 12 * Math.PI)]);
                    }
                    if (/THERM$/.test(m[2])) { if (+h[4] > 0 && pts.length === 2) therm.push({ own: m[6], lev: h[5], pts: pts, w: +h[4] * u }); continue; }
                    if (!first && pts.length > 2) first = { pts: pts, w: +h[4] * u, lev: h[5] };
                }
                if (first) {
                    if (m[2] === 'POUROUT') outs[m[1]] = { net: m[7] || '', p: first };
                    else if (m[2] === 'HATOUT') { hats[m[1]] = { own: m[6], p: first, holes: [] }; order2.push(m[1]); filled[m[6]] = 1; }
                    else if (m[2] === 'VOIDOUT' && hats[m[6]]) hats[m[6]].holes.push(first.pts);
                }
                while (q < rr.length && rr[q] < k) q++;
            }
            var LP = function (lev) { return L('p' + lev, '레이어 ' + lev + ' 동박 면', 'Layer ' + lev + ' pour'); };
            order2.forEach(function (n) {
                var h = hats[n], net = (outs[h.own] || {}).net || '';
                LP(h.p.lev).prims.push({ t: 'fill', pour: true, pts: h.p.pts, holes: h.holes, w: h.p.w, net: net });
                h.p.pts.forEach(function (z) { ext(z[0], z[1], h.p.w / 2); });
            });
            therm.forEach(function (z) { LP(z.lev).prims.push({ t: 'path', pts: z.pts, w: z.w, net: (outs[z.own] || {}).net || '' }); });
            Object.keys(outs).forEach(function (n) { if (filled[n]) return; empty++; var o = outs[n]; LP(o.p.lev).prims.push({ t: 'path', pts: o.p.pts.concat([o.p.pts[0]]), w: 0.1, net: o.net }); });
            if (empty) skipped[_t('채우지 않고 저장된 동박 면(범위만 선으로) ' + empty, 'unflooded pours (outline only) ' + empty)] = 1;
            order = order.filter(function (k2) { return /^p\d/.test(k2); }).sort().reverse().concat(order.filter(function (k2) { return !/^p\d/.test(k2); }));   // 맨 아래에 깐다
        })();
        // *PART* — 배치. 데칼을 놓아 외형·패드를 그린다
        var parts = {}, holes = [];
        each('PART', function (k) {
            var t = lines[k].trim(), m = /^(\S+)\s+(\S+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+([UGL])\s+([NM])\s+(-?\d+)/.exec(t);
            if (!m && logic) m = /^(\S+)\s+(\S+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s/.exec(t);
            if (!m) return;
            var ref = m[1], typ = m[2], dn = '', at = typ.indexOf('@');
            if (at > 0) { dn = typ.slice(at + 1); typ = typ.slice(0, at); }
            else { var alts = ptypes[typ] || [typ], ai = Math.max(0, +m[8] || 0); dn = alts[ai] || alts[0]; }
            var px = +m[3] * u, py = +m[4] * u, ori = +m[5] || 0, mir = m[7] === 'M';
            parts[ref] = { ref: ref, type: typ, decal: dn, x: px, y: py, ori: ori, side: mir ? 'bottom' : 'top', pins: {} };
            ext(px, py, 1);
        });
        Object.keys(parts).forEach(function (ref) {
            var p = parts[ref], dc = decals[p.decal], mir = p.side === 'bottom', a = (mir ? -p.ori : p.ori) * Math.PI / 180,   // ⚠️ 아랫면은 돌린 뒤 뒤집는다 = 뒤집고 반대로 돌린다(실측 UGA1.2 — 반대면 90°·270° 부품의 1·2번 패드가 바뀐다)
                ca = Math.cos(a), sa = Math.sin(a);
            var du = dc ? dc.u : u;
            var xf = function (x, y) { var lx = (mir ? -x : x) * du, ly = y * du; return [p.x + lx * ca - ly * sa, p.y + lx * sa + ly * ca]; };
            var side = mir ? 'b' : 't';
            L('rf' + side, mir ? '부품 번호 아랫면' : '부품 번호 윗면', mir ? 'Ref bottom' : 'Ref top').prims.push({ t: 'text', x: p.x, y: p.y, h: 0.9, txt: ref, ref: ref });
            if (!dc) { L('rf' + side, '', '').prims.push({ t: 'mark', x: p.x, y: p.y, txt: '', ref: ref }); return; }
            var ol = L('ol' + side, mir ? '부품 외형 아랫면' : '부품 외형 윗면', mir ? 'Part outline bottom' : 'Part outline top');
            dc.pieces.forEach(function (pc) { pieceToPrims(pc, xf, pc.w * du, { ref: ref }).forEach(function (o) { ol.prims.push(o); }); });
            var pl = L('pd' + side, mir ? '패드 아랫면' : '패드 윗면', mir ? 'Pads bottom' : 'Pads top');
            dc.terms.forEach(function (tm, ti) {
                var pno = String(ti + 1), tn = pnames[p.type], pin = tn && tn.length === dc.terms.length ? tn[ti] : tm[2] || pno, net = pinNet[ref + '.' + pin] || '';
                var c = xf(tm[0], tm[1]);
                p.pins[pin] = { x: c[0], y: c[1], net: net };
                var st = dc.stacks[pno] || dc.stacks['0'] || [];
                var top = st.filter(function (s) { return s[0] === '-2'; })[0] || st[0];
                if (!top) { pl.prims.push({ t: 'flash', x: c[0], y: c[1], a: { t: 'C', p: [0.5] }, net: net, ref: ref, pin: pin }); return; }
                var sz = (+top[1] || 0) * du, shp = top[2] || 'R';
                // 📏 구멍 지름 — 모양마다 자리가 다르다(실측): R 지름 [구멍] · S 지름 [모서리] [구멍] · OF 각도 길이 밀림 [구멍] · RF 각도 길이 밀림 모서리 [구멍]. 끝의 N = 도금 안 함
                var dr = (+top[{ R: 3, S: 4, A: 4, OF: 6, RF: 7 }[shp] || 3] || 0) * du; if (dr > 0) holes.push({ x: c[0], y: c[1], d: dr, np: top[top.length - 1] === 'N', ref: ref });
                if (!sz) return; var pin0 = p.pins[pin], box = function (q) { var xs = q.map(function (v) { return v[0]; }), ys = q.map(function (v) { return v[1]; }), a0 = Math.min.apply(0, xs), a1 = Math.max.apply(0, xs), b0 = Math.min.apply(0, ys), b1 = Math.max.apply(0, ys); pin0.b = [(a0 + a1) / 2, (b0 + b1) / 2, a1 - a0, b1 - b0]; };   // b = 패드 크기(3D 맞춤 js/131)
                box([[c[0] - sz / 2, c[1] - sz / 2], [c[0] + sz / 2, c[1] + sz / 2]]);
                if (shp === 'OF' || shp === 'RF') {
                    var fo = (+top[3] || 0), fl = (+top[4] || 0) * du, foff = (+top[5] || 0) * du;
                    var ang = (mir ? 180 - fo : fo) * Math.PI / 180 + a, dx = Math.cos(ang), dy = Math.sin(ang);
                    var cx = c[0] + dx * foff, cy = c[1] + dy * foff;
                    if (shp === 'OF') { var hl = Math.max(0, fl - sz) / 2, ox = Math.abs(dx) * hl + sz / 2, oy = Math.abs(dy) * hl + sz / 2; box([[cx - ox, cy - oy], [cx + ox, cy + oy]]); pl.prims.push({ t: 'path', pts: [[cx - dx * hl, cy - dy * hl], [cx + dx * hl, cy + dy * hl]], w: sz, net: net, ref: ref, pin: pin }); }
                    else { var h2 = fl / 2, w2 = sz / 2, nx = -dy, ny = dx, ux = Math.abs(dx) * h2 + Math.abs(nx) * w2, uy = Math.abs(dy) * h2 + Math.abs(ny) * w2; box([[cx - ux, cy - uy], [cx + ux, cy + uy]]); pl.prims.push({ t: 'fill', pts: [[cx - dx * h2 - nx * w2, cy - dy * h2 - ny * w2], [cx + dx * h2 - nx * w2, cy + dy * h2 - ny * w2], [cx + dx * h2 + nx * w2, cy + dy * h2 + ny * w2], [cx - dx * h2 + nx * w2, cy - dy * h2 + ny * w2]], net: net, ref: ref, pin: pin }); }
                } else if (shp === 'S') {
                    var s2 = sz / 2, sq = [[-s2, -s2], [s2, -s2], [s2, s2], [-s2, s2]].map(function (q) { return [c[0] + q[0] * ca - q[1] * sa, c[1] + q[0] * sa + q[1] * ca]; }); box(sq);
                    pl.prims.push({ t: 'fill', pts: sq, net: net, ref: ref, pin: pin });
                } else pl.prims.push({ t: 'flash', x: c[0], y: c[1], a: { t: 'C', p: [sz] }, net: net, ref: ref, pin: pin });
                ext(c[0], c[1], sz);
            });
        });
        ['MISC'].forEach(function (s) { if (secs[s] && s !== 'VIA') skipped[s] = 1; });
        if (!order.length) throw new Error(_t('PADS 파일에서 그릴 것을 못 찾았습니다', 'Nothing drawable found in the PADS file'));
        var pk = Object.keys(parts).length;
        return { logic: logic, layers: order.map(function (k) { return layers[k]; }), bbox: [minX, minY, maxX, maxY], skipped: skipped,
            parts: parts, holes: holes, nets: nets, decals: Object.keys(decals).length, partsNoDecal: Object.keys(parts).filter(function (r) { return !decals[parts[r].decal]; }).length, nParts: pk };
    };

    // ───────────────────────── 부품 좌표(Pick & Place) · 넷리스트 ─────────────────────────
    // Altium "Pick Place …csv/txt"(Designator,Comment,Layer,Footprint,Center-X(mil),…) · KiCad .pos/.csv(Ref,Val,Package,PosX,PosY,Rot,Side)
    window._pcbParsePnp = function (text) {
        var lines = String(text || '').split(/\r\n|\r|\n/), hi = -1, unit = 1;
        if (/Units used:\s*mil/i.test(text)) unit = 0.0254; else if (/Units used:\s*(inch|in)\b/i.test(text)) unit = 25.4;
        for (var i = 0; i < Math.min(lines.length, 60); i++) if (/designator|^\s*"?ref"?\s*[,\t ]/i.test(lines[i])) { hi = i; break; }
        if (hi < 0) throw new Error(_t('부품 좌표 파일 머리 줄(Designator/Ref)을 못 찾았습니다', 'No Designator/Ref header'));
        var split = function (s) { var out = [], cur = '', q = false; for (var k = 0; k < s.length; k++) { var ch = s[k]; if (ch === '"') { q = !q; continue; } if (!q && (ch === ',' || ch === '\t')) { out.push(cur.trim()); cur = ''; } else cur += ch; } out.push(cur.trim()); return out; };
        var hd = /,|\t/.test(lines[hi]) ? split(lines[hi]) : lines[hi].trim().replace(/\b(Mid|Ref|Pad|Center|Pos)\s+([XY])\b/gi, '$1-$2').split(/\s+/), col = function (re) { for (var k = 0; k < hd.length; k++) if (re.test(hd[k])) return k; return -1; };
        var cR = col(/^(designator|ref)/i), cX = col(/(center|mid|pos)[-_ ]?x/i), cY = col(/(center|mid|pos)[-_ ]?y/i), cRot = col(/^rot/i), cL = col(/^(layer|side|tb)$/i), cF = col(/footprint|package/i), cC = col(/^(comment|val)/i);
        if (cR < 0 || cX < 0 || cY < 0) throw new Error(_t('부품 좌표 열(X·Y)을 못 찾았습니다', 'No X/Y columns'));
        var hu = /\(mil\)/i.test(hd[cX]) ? 0.0254 : /\(mm\)/i.test(hd[cX]) ? 1 : /\(in(ch)?\)/i.test(hd[cX]) ? 25.4 : unit;
        var parts = {};
        for (var j = hi + 1; j < lines.length; j++) {
            if (!lines[j].trim()) continue;
            var f = /,|\t/.test(lines[j]) ? split(lines[j]) : lines[j].trim().split(/\s+/), ref = f[cR];
            if (!ref) continue;
            var x = parseFloat(String(f[cX]).replace(/[^\d.+-]/g, '')), y = parseFloat(String(f[cY]).replace(/[^\d.+-]/g, ''));
            if (!isFinite(x) || !isFinite(y)) continue;
            var vu = /mil\s*$/i.test(f[cX]) ? 0.0254 : /mm\s*$/i.test(f[cX]) ? 1 : hu;   // 값마다 단위가 붙은 파일(180.8mm)
            parts[ref] = { ref: ref, x: x * vu, y: y * vu, ori: parseFloat(f[cRot]) || 0, side: /bot|^b/i.test(f[cL] || '') ? 'bottom' : 'top', foot: cF >= 0 ? f[cF] : '', val: cC >= 0 ? f[cC] : '', pins: {} };
        }
        if (!Object.keys(parts).length) throw new Error(_t('부품 좌표가 한 줄도 없습니다', 'No part rows'));
        return { parts: parts };
    };
    // 넷리스트: Protel(.NET — [부품] (넷 핀…)) · PADS(*SIGNAL* 이름 + "U1.1 R1.2")
    window._pcbParseNetlist = function (text) {
        var s = String(text || ''), nets = {}, comps = {}, m;
        if (/^\s*\[/m.test(s) && /^\s*\(/m.test(s)) {
            var re = /\[\s*\r?\n([^\]]*)\]/g;
            while ((m = re.exec(s))) { var a = m[1].split(/\r?\n/).map(function (x) { return x.trim(); }); if (a[0]) comps[a[0]] = { foot: a[1] || '', val: a[2] || '' }; }
            var rn = /\(\s*\r?\n([^)]*)\)/g;
            while ((m = rn.exec(s))) { var b = m[1].split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); if (b.length) nets[b[0]] = { pins: b.slice(1).map(function (p) { return p.replace(/-(?=[^-]+$)/, '.'); }) }; }
        } else if (/\*SIGNAL\*/.test(s)) {
            var net = '';
            s.split(/\r?\n/).forEach(function (ln) {
                var t = ln.trim(), ms = /^\*SIGNAL\*\s+(\S+)/.exec(t);
                if (ms) { net = ms[1]; nets[net] = nets[net] || { pins: [] }; return; }
                if (/^\*/.test(t)) { net = ''; return; }
                if (net) t.split(/\s+/).forEach(function (p) { if (/^[^.\s]+\.[^.\s]+$/.test(p)) nets[net].pins.push(p); });
            });
        }
        if (!Object.keys(nets).length) throw new Error(_t('넷리스트를 읽지 못했습니다', 'Could not read the netlist'));
        return { nets: nets, comps: comps };
    };

    // ───────────────────────── 거버 동박 연결(넷) — 근사 ─────────────────────────
    // 넷 정보가 없는 거버(대부분)에서 "이 배선과 이어진 동박"을 보여 주려고, 같은 층에서 겹치는 선·패드·영역을 묶고
    // 도금 구멍(드릴)이 지나는 층끼리 잇는다. ⚠️ 근사 — LPC(지우기)로 판 틈·열 차단 패턴은 무시해 실제보다 넓게 묶일 수 있다.
    var segDist = function (ax, ay, bx, by, cx, cy, dx, dy) {
        var pd = function (px, py, x1, y1, x2, y2) { var vx = x2 - x1, vy = y2 - y1, l2 = vx * vx + vy * vy, t = l2 ? Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / l2)) : 0; return Math.hypot(px - x1 - t * vx, py - y1 - t * vy); };
        var cr = function (x1, y1, x2, y2, x3, y3) { return (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1); };
        var d1 = cr(ax, ay, bx, by, cx, cy), d2 = cr(ax, ay, bx, by, dx, dy), d3 = cr(cx, cy, dx, dy, ax, ay), d4 = cr(cx, cy, dx, dy, bx, by);
        if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
        return Math.min(pd(ax, ay, cx, cy, dx, dy), pd(bx, by, cx, cy, dx, dy), pd(cx, cy, ax, ay, bx, by), pd(dx, dy, ax, ay, bx, by));
    };
    var inPoly = function (x, y, pts) { var c = false; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) { var a = pts[i], b = pts[j]; if (((a[1] > y) !== (b[1] > y)) && (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-300) + a[0])) c = !c; } return c; };
    // prim → 캡슐 목록 [x1,y1,x2,y2,r] (+ 영역 다각형)
    var capsOf = function (p) {
        if (p.clear) return null;
        if (p.t === 'path') { var o = []; for (var i = 0; i + 1 < p.pts.length; i++) o.push([p.pts[i][0], p.pts[i][1], p.pts[i + 1][0], p.pts[i + 1][1], (p.w || 0) / 2]); if (p.pts.length === 1) o.push([p.pts[0][0], p.pts[0][1], p.pts[0][0], p.pts[0][1], (p.w || 0) / 2]); return { c: o }; }
        if (p.t === 'fill') return { c: [], poly: p.pts };
        if (p.t === 'flash') {
            var a = p.a, x = p.x, y = p.y;
            if (a.t === 'C' || a.t === 'P') return { c: [[x, y, x, y, a.p[0] / 2]] };
            if (a.t === 'R' || a.t === 'O') { var w = a.p[0], h = a.p[1] || w; return w >= h ? { c: [[x - (w - h) / 2, y, x + (w - h) / 2, y, h / 2]] } : { c: [[x, y - (h - w) / 2, x, y + (h - w) / 2, w / 2]] }; }
            if (a.t === 'M' && a._sh && a._sh.length) { var mnx = 1e18, mny = 1e18, mxx = -1e18, mxy = -1e18; a._sh.forEach(function (s) { if (s.clear) return; s.pts.forEach(function (q) { mnx = Math.min(mnx, q[0]); mxx = Math.max(mxx, q[0]); mny = Math.min(mny, q[1]); mxy = Math.max(mxy, q[1]); }); }); var ww = mxx - mnx, hh = mxy - mny, cx2 = x + (mnx + mxx) / 2, cy2 = y + (mny + mxy) / 2; return ww >= hh ? { c: [[cx2 - (ww - hh) / 2, cy2, cx2 + (ww - hh) / 2, cy2, hh / 2]] } : { c: [[cx2, cy2 - (hh - ww) / 2, cx2, cy2 + (hh - ww) / 2, ww / 2]] }; }
        }
        return null;
    };
    // 동박끼리 닿은 것 묶기(거버 넷 근사). ⚠️ (2026-12-15 실측) 큰 사내 ADB(동박 16만 조각·구멍 2,755)에서 몇 분 걸렸다 —
    //   ① 선을 통째 한 물체로 두면 긴 선이 칸마다 들어가 칸 안 짝 수가 폭발 → 선분(긴 것은 4칸 길이로 잘라)마다 물체, 같은 선은 미리 묶음
    //   ② 짝 중복을 막던 Set 이 수천만 개로 커졌다 → 없앰(이미 묶였으면 건너뛰는 것으로 충분)
    //   ③ 구멍마다 모든 동박을 훑었다 → 전체 격자로 그 자리 칸만
    // 동박이 아주 많은 자료(기판 업체가 면을 0.1 mm 짧은 선 수십만 개로 칠한 거버 — 실측 PARAN top 25만 개)는 그림(비트맵)으로 묶는다.
    //   한 화소 ≈ 0.05 mm(화소 1천만 개 안으로), 동박을 칠하고 이어진 영역에 번호 → 조각마다 제 화소의 번호 → 구멍 자리로 층끼리 잇기.
    //   ⚠️ 화소보다 좁은 틈(대략 0.05~0.09 mm)은 붙은 것으로 본다 — 근사.
    var RASTER_PX = 10e6;   // 그림 화소 상한(메모리 ≈ 화소 × 9 바이트)
    var connectivityRaster = function (layers) {
        var t0 = Date.now(), cl = layers.filter(function (L) { return L.copper; });
        var bb = [1e18, 1e18, -1e18, -1e18];
        cl.forEach(function (L) { if (L.bbox) { bb[0] = Math.min(bb[0], L.bbox[0]); bb[1] = Math.min(bb[1], L.bbox[1]); bb[2] = Math.max(bb[2], L.bbox[2]); bb[3] = Math.max(bb[3], L.bbox[3]); } });
        if (bb[0] > 1e17) return { groups: 0, ms: 0 };
        var res = Math.max(0.025, Math.sqrt((bb[2] - bb[0] + 2) * (bb[3] - bb[1] + 2) / RASTER_PX));
        var ox = bb[0] - 1, oy = bb[1] - 1, W = Math.ceil((bb[2] - bb[0] + 2) / res) + 1, H = Math.ceil((bb[3] - bb[1] + 2) / res) + 1, N = W * H;
        var pix = new Uint8Array(N), lab = new Int32Array(N), par = [0], ufFind = function (a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
        var cap = function (c, v) {   // v = 1 칠하기 · 0 지우기(LPC)
            var r = c[4] + (v ? res * 0.5 : 0), x0 = Math.max(0, Math.floor((Math.min(c[0], c[2]) - r - ox) / res)), x1 = Math.min(W - 1, Math.ceil((Math.max(c[0], c[2]) + r - ox) / res)),
                y0 = Math.max(0, Math.floor((Math.min(c[1], c[3]) - r - oy) / res)), y1 = Math.min(H - 1, Math.ceil((Math.max(c[1], c[3]) + r - oy) / res));
            var dx = c[2] - c[0], dy = c[3] - c[1], L2 = dx * dx + dy * dy;
            for (var y = y0; y <= y1; y++) { var py = oy + (y + 0.5) * res; for (var x = x0; x <= x1; x++) {
                var px = ox + (x + 0.5) * res, t = L2 ? ((px - c[0]) * dx + (py - c[1]) * dy) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
                var ex = px - c[0] - t * dx, ey = py - c[1] - t * dy; if (ex * ex + ey * ey <= r * r) pix[y * W + x] = v; } }
        };
        var poly = function (P, v) {
            var y0 = Infinity, y1 = -Infinity; P.forEach(function (q) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
            for (var y = Math.max(0, Math.floor((y0 - oy) / res)); y <= Math.min(H - 1, Math.ceil((y1 - oy) / res)); y++) {
                var py = oy + (y + 0.5) * res, xs = [];
                for (var e = 0, f = P.length - 1; e < P.length; f = e++) { var a = P[e], b = P[f]; if ((a[1] > py) !== (b[1] > py)) xs.push(a[0] + (py - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
                xs.sort(function (u, v) { return u - v; });
                for (var k = 0; k + 1 < xs.length; k += 2) for (var x = Math.max(0, Math.floor((xs[k] - ox) / res)); x <= Math.min(W - 1, Math.floor((xs[k + 1] - ox) / res)); x++) pix[y * W + x] = v;
            }
        };
        var at = function (x, y) {   // 그 자리(또는 바로 옆) 화소 번호
            var ix = Math.floor((x - ox) / res), iy = Math.floor((y - oy) / res);
            for (var d = 0; d <= 2; d++) for (var j = -d; j <= d; j++) for (var i = -d; i <= d; i++) { var xx = ix + i, yy = iy + j; if (xx >= 0 && yy >= 0 && xx < W && yy < H && lab[yy * W + xx]) return lab[yy * W + xx]; }
            return 0;
        };
        var drill = layers.filter(function (L) { return L.kind === 'drill'; });
        var planes = [];
        var holeLab = [];   // 구멍마다 층별 번호
        drill.forEach(function (L) { L.prims.forEach(function (h) { if (h.t === 'flash') holeLab.push({ h: h, ids: [] }); }); });
        cl.forEach(function (L) {
            pix.fill(L.neg ? 1 : 0); lab.fill(0);   // 음화(전원·GND 면) = 그린 곳이 동박이 **없는** 곳
            // 적힌 차례대로 — 지우기는 그 앞의 것만 지운다. Altium 은 면을 통째 칠하고 틈을 지운 뒤 배선을 다시 그린다(안 지우면 모든 넷이 하나로 붙는다)
            L.prims.forEach(function (p) { var v = !p.clear === !L.neg ? 1 : 0;
                // 네모·매크로 패드는 모양 그대로 — 감싸는 네모로 보면 비스듬히 놓인 LED 패드끼리 붙었다(2026-12-16, ODB 넷리스트와 대조)
                if (p.t === 'flash' && p.a.t === 'M' && p.a._sh) { p.a._sh.forEach(function (s) { if (!s.clear) poly(s.pts.map(function (q) { return [p.x + q[0], p.y + q[1]]; }), v); }); return; }
                if (p.t === 'flash' && p.a.t === 'R') { var w2 = p.a.p[0] / 2, h2 = (p.a.p[1] || p.a.p[0]) / 2; poly([[p.x - w2, p.y - h2], [p.x + w2, p.y - h2], [p.x + w2, p.y + h2], [p.x - w2, p.y + h2]], v); return; }
                var g = capsOf(v ? p : Object.assign({}, p, { clear: false })); if (!g) return; g.c.forEach(function (c) { cap(c, v); }); if (g.poly) poly(g.poly, v); });
            // 이어진 영역 번호 — 줄마다 이어진 토막을 찾아 윗줄 토막과 묶는다(화소를 하나씩 퍼뜨리면 전원 면에서 몇 초 걸렸다)
            var prev = [], cur, rows = [];
            for (var ry = 0; ry < H; ry++) {
                cur = []; var row = pix.subarray(ry * W, ry * W + W), rx = 0, pi = 0;
                while (rx < W) {
                    rx = row.indexOf(1, rx); if (rx < 0) break;
                    var re = row.indexOf(0, rx); if (re < 0) re = W;
                    var id = par.length; par.push(id);
                    while (pi < prev.length && prev[pi + 1] < rx) pi += 3;   // 토막 [시작, 끝+1, 번호] — 대각선도 닿은 것
                    for (var pk = pi; pk < prev.length && prev[pk] <= re; pk += 3) { var ra = ufFind(id), rb = ufFind(prev[pk + 2]); if (ra !== rb) par[ra] = rb; }
                    cur.push(rx, re, id); rx = re;
                }
                rows.push(cur); prev = cur;
            }
            rows.forEach(function (r, y) { for (var i = 0; i < r.length; i += 3) lab.fill(ufFind(r[i + 2]), y * W + r[i], y * W + r[i + 1]); });
            if (L.neg) {   // 조각이 없으니 이어진 영역을 그림으로 남긴다(3D 표시용, 반으로 줄여서)
                var w2 = W >> 1, h2 = H >> 1, small = new Int32Array(w2 * h2); for (var sy = 0; sy < h2; sy++) for (var sx = 0; sx < w2; sx++) small[sy * w2 + sx] = lab[sy * 2 * W + sx * 2];
                planes.push({ L: L, w: w2, h: h2, x: ox, y: oy, res: res * 2, lab: small, edge: lab[0] });
            } else
            L.prims.forEach(function (p) { var g = capsOf(p); if (!g) return; if (g.poly) {   // 면 — 첫 꼭짓점은 지워졌거나 다른 동박일 수 있다 → 여러 꼭짓점에서 가장 많이 나온 번호
                    var cnt = {}, stp = Math.max(1, Math.floor(g.poly.length / 60)), bk = 0; for (var z = 0; z < g.poly.length; z += stp) { var lz = at(g.poly[z][0], g.poly[z][1]); if (lz) { cnt[lz] = (cnt[lz] || 0) + 1; if (!bk || cnt[lz] > cnt[bk]) bk = lz; } } p._lab = +bk; return;
                }
                var q = p.t === 'flash' ? [p.x, p.y] : g.c[0]; if (!q) return; p._lab = at(q[0], q[1]); });
            holeLab.forEach(function (o) { var v = at(o.h.x, o.h.y); if (v) o.ids.push(v); });
        });
        holeLab.forEach(function (o) { for (var i = 1; i < o.ids.length; i++) { var a = ufFind(o.ids[0]), b = ufFind(o.ids[i]); if (a !== b) par[a] = b; } });
        var size = {};
        cl.forEach(function (L) { L.prims.forEach(function (p) { if (p._lab) { var r = ufFind(p._lab); p.net = 'c' + r; size[r] = 1; } delete p._lab; }); });
        holeLab.forEach(function (o) { if (o.ids.length) o.h.net = 'c' + ufFind(o.ids[0]); });
        planes.forEach(function (q) {   // 번호 → 넷. 판 바깥(모서리 화소와 이어진 곳)은 동박이 아니다
            var names = {}; for (var i = 0; i < q.lab.length; i++) { var v = q.lab[i]; if (v && names[v] == null) names[v] = v === q.edge ? 0 : ufFind(v); if (v) q.lab[i] = names[v]; }
            q.L.plane = { w: q.w, h: q.h, x: q.x, y: q.y, res: q.res, lab: q.lab }; Object.keys(names).forEach(function (n) { if (names[n]) size[names[n]] = 1; });
        });
        return { groups: Object.keys(size).length, ms: Date.now() - t0, raster: res };
    };
    var connectivity = function (layers) {
        var total = 0; layers.forEach(function (L) { if (L.copper) total += L.prims.length; });
        if (total > (P.rasterFrom || 40000) || layers.some(function (L) { return L.copper && (L.neg || L.prims.some(function (p) { return p.clear; })); })) return connectivityRaster(layers);
        var objs = [], par = [], primObj = [], CELL = 2, SEG = CELL * 4;
        var find = function (a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
        var uni = function (a, b) { a = find(a); b = find(b); if (a !== b) par[a] = b; };
        var t0 = Date.now(), all = new Map();
        var put = function (grid, id, bb) {
            for (var gx = Math.floor(bb[0] / CELL); gx <= Math.floor(bb[2] / CELL); gx++) for (var gy = Math.floor(bb[1] / CELL); gy <= Math.floor(bb[3] / CELL); gy++) {
                var key = gx + ',' + gy, arr = grid.get(key); if (!arr) grid.set(key, arr = []); arr.push(id);
                var a2 = all.get(key); if (!a2) all.set(key, a2 = []); a2.push(id);
            }
        };
        var add = function (grid, p, g, li) {
            var mnx = 1e18, mny = 1e18, mxx = -1e18, mxy = -1e18;
            g.c.forEach(function (c) { mnx = Math.min(mnx, c[0] - c[4], c[2] - c[4]); mxx = Math.max(mxx, c[0] + c[4], c[2] + c[4]); mny = Math.min(mny, c[1] - c[4], c[3] - c[4]); mxy = Math.max(mxy, c[1] + c[4], c[3] + c[4]); });
            if (g.poly) g.poly.forEach(function (q) { mnx = Math.min(mnx, q[0]); mxx = Math.max(mxx, q[0]); mny = Math.min(mny, q[1]); mxy = Math.max(mxy, q[1]); });
            var id = objs.length, bb = [mnx, mny, mxx, mxy]; objs.push({ p: p, g: g, li: li, bb: bb }); par.push(id); put(grid, id, bb);
            return id;
        };
        layers.forEach(function (L, li) {
            if (!L.copper) return;
            var grid = new Map();
            L.prims.forEach(function (p) {
                var g = capsOf(p); if (!g) return;
                var first = -1;
                if (g.poly) first = add(grid, p, g, li);
                g.c.forEach(function (c) {
                    var len = Math.hypot(c[2] - c[0], c[3] - c[1]), n = Math.max(1, Math.ceil(len / SEG));
                    for (var s = 0; s < n; s++) {
                        var a0 = s / n, a1 = (s + 1) / n, piece = [c[0] + (c[2] - c[0]) * a0, c[1] + (c[3] - c[1]) * a0, c[0] + (c[2] - c[0]) * a1, c[1] + (c[3] - c[1]) * a1, c[4]];
                        var id = add(grid, p, { c: [piece] }, li);
                        if (first < 0) first = id; else uni(first, id);
                    }
                });
                if (first >= 0) primObj.push([p, first]);
            });
            grid.forEach(function (arr) {
                for (var i = 0; i < arr.length; i++) for (var j = i + 1; j < arr.length; j++) {
                    var a = arr[i], b = arr[j];
                    if (find(a) === find(b)) continue;
                    var A = objs[a], B = objs[b];
                    if (A.bb[0] > B.bb[2] || B.bb[0] > A.bb[2] || A.bb[1] > B.bb[3] || B.bb[1] > A.bb[3]) continue;
                    if (touch(A.g, B.g)) uni(a, b);
                }
            });
        });
        // 도금 구멍 — 같은 자리 모든 동박 층을 잇는다(그 자리 칸만 본다)
        layers.forEach(function (L) {
            if (L.kind !== 'drill') return;
            L.prims.forEach(function (h) {
                if (h.t !== 'flash') return;
                var r = h.a.p[0] / 2, hit = -1, hc = { c: [[h.x, h.y, h.x, h.y, r * 0.5]] }, done = {};
                for (var gx = Math.floor((h.x - r) / CELL); gx <= Math.floor((h.x + r) / CELL); gx++) for (var gy = Math.floor((h.y - r) / CELL); gy <= Math.floor((h.y + r) / CELL); gy++) {
                    (all.get(gx + ',' + gy) || []).forEach(function (o) {
                        if (done[o]) return; done[o] = 1;
                        var B = objs[o]; if (h.x < B.bb[0] - r || h.x > B.bb[2] + r || h.y < B.bb[1] - r || h.y > B.bb[3] + r) return;
                        if (touch(hc, B.g)) { if (hit < 0) hit = o; else uni(hit, o); }
                    });
                }
                h._obj = hit;
            });
        });
        var size = {};
        primObj.forEach(function (po) { var r = find(po[1]); size[r] = 1; po[0].net = 'c' + r; });
        layers.forEach(function (L) { if (L.kind === 'drill') L.prims.forEach(function (h) { if (h._obj >= 0) h.net = 'c' + find(h._obj); delete h._obj; }); });
        return { groups: Object.keys(size).length, ms: Date.now() - t0 };
    };
    var touch = function (A, B) {
        var i, j;
        for (i = 0; i < A.c.length; i++) for (j = 0; j < B.c.length; j++) {
            var a = A.c[i], b = B.c[j];
            if (segDist(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]) <= a[4] + b[4] + 1e-4) return true;
        }
        var polyVs = function (P, C) {
            for (var k = 0; k < C.c.length; k++) { var c = C.c[k]; if (inPoly(c[0], c[1], P)) return true;
                for (var e = 0, f = P.length - 1; e < P.length; f = e++) if (segDist(c[0], c[1], c[2], c[3], P[e][0], P[e][1], P[f][0], P[f][1]) <= c[4] + 1e-4) return true; }
            if (C.poly) { if (inPoly(C.poly[0][0], C.poly[0][1], P) || inPoly(P[0][0], P[0][1], C.poly)) return true;
                for (var e2 = 0, f2 = P.length - 1; e2 < P.length; f2 = e2++) for (var g = 0, h = C.poly.length - 1; g < C.poly.length; h = g++) if (segDist(P[e2][0], P[e2][1], P[f2][0], P[f2][1], C.poly[g][0], C.poly[g][1], C.poly[h][0], C.poly[h][1]) <= 1e-4) return true; }
            return false;
        };
        if (A.poly && polyVs(A.poly, B)) return true;
        if (B.poly && !A.poly && polyVs(B.poly, A)) return true;
        return false;
    };
    window._pcbConnectivity = connectivity;

    // ───────────────────────── SVG(js/97 DXF 와 같은 모양) ─────────────────────────
    var PALETTE = ['#d9534f', '#4a7fd6', '#c9a227', '#2fa84f', '#b07cd8', '#e8843c', '#3cb4c4', '#e0e0e0'];
    var att = function (p) { return (p.net ? ' data-n="' + _esc(p.net) + '"' : '') + (p.ref ? ' data-r="' + _esc(p.ref) + '"' : ''); };
    var primSvg = function (p) {
        if (p.hidden) return '';
        var cl = (p.clear ? ' class="pcbv-clear"' : '') + att(p), Y = function (y) { return -y; };
        if (p.t === 'path') {
            var d = p.pts.map(function (q, j) { return (j ? 'L' : 'M') + f4(q[0]) + ' ' + f4(Y(q[1])); }).join('');
            return '<path' + cl + ' d="' + d + '" fill="none" stroke-width="' + f4(Math.max(p.w, 0.02)) + '" stroke-linecap="' + (p.sq ? 'square' : 'round') + '" stroke-linejoin="round"/>';
        }
        if (p.pour) {   // 동박 면 — 빈 곳(holes)을 뚫고, 선 폭만큼 바깥으로(PADS 는 채움 선의 가운데를 적는다)
            var ring = function (r) { return r.map(function (q, j) { return (j ? 'L' : 'M') + f4(q[0]) + ' ' + f4(Y(q[1])); }).join('') + 'Z'; };
            return '<path' + cl + ' data-pour="1" fill-rule="evenodd" d="' + ring(p.pts) + (p.holes || []).map(ring).join('') + '" stroke-width="' + f4(p.w || 0) + '" stroke-linejoin="round"/>';
        }
        if (p.t === 'fill') return '<path' + cl + ' d="' + p.pts.map(function (q, j) { return (j ? 'L' : 'M') + f4(q[0]) + ' ' + f4(Y(q[1])); }).join('') + 'Z" stroke="none"/>';
        if (p.t === 'flash') {
            var a = p.a, x = p.x, y = Y(p.y);
            if (a.t === 'C') return '<circle' + cl + ' cx="' + f4(x) + '" cy="' + f4(y) + '" r="' + f4(a.p[0] / 2) + '" stroke="none"/>';
            if (a.t === 'R' || a.t === 'O') { var w = a.p[0], h = a.p[1] || a.p[0]; return '<rect' + cl + ' x="' + f4(x - w / 2) + '" y="' + f4(y - h / 2) + '" width="' + f4(w) + '" height="' + f4(h) + '"' + (a.t === 'O' ? ' rx="' + f4(Math.min(w, h) / 2) + '"' : '') + ' stroke="none"/>'; }
            if (a.t === 'P') { var n = a.p[1] || 4, r = a.p[0] / 2, pts = []; for (var k = 0; k < n; k++) { var an = (a.p[2] || 0) * Math.PI / 180 + k / n * Math.PI * 2; pts.push(f4(x + r * Math.cos(an)) + ',' + f4(y - r * Math.sin(an))); } return '<polygon' + cl + ' points="' + pts.join(' ') + '" stroke="none"/>'; }
            if (a.t === 'M') return (a._sh || []).map(function (s) { return '<polygon' + ((s.clear || p.clear) ? ' class="pcbv-clear"' : '') + att(p) + ' points="' + s.pts.map(function (q) { return f4(x + q[0]) + ',' + f4(y - q[1]); }).join(' ') + '" stroke="none"/>'; }).join('');
        }
        if (p.t === 'mark') { var my = f4(Y(p.y)); return '<path' + att(p) + ' d="M' + f4(p.x - .8) + ' ' + my + 'h1.6M' + f4(p.x) + ' ' + f4(Y(p.y) - .8) + 'v1.6" fill="none" stroke-width="0.15"/>' + (p.txt ? '<text' + att(p) + ' x="' + f4(p.x + .9) + '" y="' + f4(Y(p.y) - .6) + '" font-size="1.4" stroke="none">' + _esc(p.txt) + '</text>' : ''); }
        if (p.t === 'text') return '<text' + att(p) + ' x="' + f4(p.x) + '" y="' + f4(Y(p.y)) + '" font-size="' + f4(p.h) + '" stroke="none">' + _esc(p.txt) + '</text>';
        return '';
    };
    // 한 층 — 지우기(LPC)는 그 앞에 그린 것만 뚫는다(마스크). 묶음마다 겹쳐 감싸므로 묶음이 아주 많으면(실측 없음) 바탕색으로 덮는다.
    //   음화 전원 면은 거꾸로 — 판 외곽을 칠하고 그린 곳을 뚫는다 (2026-12-16 사용자 "2D 도면에도 지운 틈")
    var layerSvg = function (l, li, box, edge) {
        var ps = l.prims, b = l.bbox || box; if (!b || (!l.neg && !ps.some(function (p) { return p.clear; }))) return ps.map(primSvg).join('');
        var x = f4(b[0] - 1), y = f4(-b[3] - 1), w = f4(b[2] - b[0] + 2), h = f4(b[3] - b[1] + 2), area = ' x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"', n = 0;
        var cut = function (body, black, white) { var id = 'pcbvm' + li + '_' + (n++); return '<mask id="' + id + '" maskUnits="userSpaceOnUse"' + area + '><rect' + area + ' fill="#fff" stroke="none"/><g fill="#000" stroke="#000">' + black + '</g>' + (white ? '<g fill="#fff" stroke="#fff">' + white + '</g>' : '') + '</mask><g mask="url(#' + id + ')">' + body + '</g>'; };
        if (l.neg) return cut('<path d="' + (edge || [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]).map(function (q, k) { return (k ? 'L' : 'M') + f4(q[0]) + ' ' + f4(-q[1]); }).join('') + 'Z" stroke="none" fill-opacity="0.45"/>', ps.filter(function (p) { return !p.clear; }).map(primSvg).join(''), ps.filter(function (p) { return p.clear; }).map(primSvg).join(''));
        var runs = []; ps.forEach(function (p) { var r = runs[runs.length - 1]; if (!r || r.c !== !!p.clear) runs.push(r = { c: !!p.clear, s: [] }); r.s.push(primSvg(p)); });
        if (runs.length > 60) return runs.map(function (r) { return r.c ? '<g fill="#111" stroke="#111">' + r.s.join('') + '</g>' : r.s.join(''); }).join('');
        return runs.reduce(function (acc, r) { return r.c ? (acc ? cut(acc, r.s.join('')) : '') : acc + r.s.join(''); }, '');
    };
    // layers: [{name, color, op, prims, off}] → js/97 _dxfToSvg 와 같은 결과(+ pcb 정보)
    // ───────────────────────── 🧊 3D 모형 재료(판 모양·부품 상자) — 그리기는 _pcb3dMount ─────────────────────────
    // 판 = 외곽 선을 이어 만든 가장 큰 닫힌 고리(못 이으면 판 범위 사각형). 부품 = 그 부품 번호를 단 외형·패드의 범위(PADS),
    // 좌표 파일뿐이면 풋프린트 이름에서 크기(PCB_3D.foot, 데이터). 높이·색은 PCB_3D.kinds(부품 번호 앞글자·풋프린트·BOM 내역) — 진짜 부품 모양이 아니라 상자다.
    var outlineLoop = function (prims, cuts) {
        var segs = [];
        (prims || []).forEach(function (p) { if ((p.t === 'path' || p.t === 'fill') && p.pts && p.pts.length >= 2) segs.push(p.pts.slice()); });
        if (!segs.length || segs.length > 4000) return null;
        var near = function (a, b) { return Math.abs(a[0] - b[0]) < 0.05 && Math.abs(a[1] - b[1]) < 0.05; };
        var area = function (pts) { var s = 0; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(s / 2); };
        var used = new Array(segs.length), best = null, bestA = 0;
        for (var s0 = 0; s0 < segs.length; s0++) {
            if (used[s0]) continue;
            used[s0] = 1; var loop = segs[s0].slice(), grew = true;
            while (grew && !(loop.length > 3 && near(loop[0], loop[loop.length - 1]))) {
                grew = false;
                for (var k = 0; k < segs.length; k++) {
                    if (used[k]) continue;
                    var sg = segs[k], e = loop[loop.length - 1];
                    if (near(sg[0], e)) { loop = loop.concat(sg.slice(1)); }
                    else if (near(sg[sg.length - 1], e)) { loop = loop.concat(sg.slice(0, -1).reverse()); }
                    else continue;
                    used[k] = 1; grew = true; break;
                }
            }
            if (loop.length > 3 && near(loop[0], loop[loop.length - 1])) { var a = area(loop); if (cuts) cuts.push({ a: a, p: loop }); if (a > bestA) { bestA = a; best = loop; } }
        }
        return best ? best.slice(0, -1) : null;
    };
    var footSize = function (foot) {
        var f = String(foot || '').toUpperCase(), hit = (P3().foot || []).filter(function (r) { return new RegExp(r.re, 'i').test(f); })[0];
        return hit ? [hit.w, hit.d] : null;
    };
    var P3 = function () { return window.PCB_3D || {}; };
    var polyArea = function (p) { var s = 0; for (var i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return Math.abs(s / 2); };
    var model3dOf = function (layers, info) {
        var bb = info.board, outline = null;
        var op = info.outlinePrims || []; layers.forEach(function (l) { if (l.kind === 'outline') op = op.concat(l.prims); });
        var cuts = []; outline = outlineLoop(op, cuts);
        if (outline) { var ob = [1e18, 1e18, -1e18, -1e18]; outline.forEach(function (q) { ob[0] = Math.min(ob[0], q[0]); ob[1] = Math.min(ob[1], q[1]); ob[2] = Math.max(ob[2], q[0]); ob[3] = Math.max(ob[3], q[1]); });
            if (bb && (ob[2] - ob[0]) * (ob[3] - ob[1]) < (bb[2] - bb[0]) * (bb[3] - bb[1]) * 0.4) outline = null; else bb = ob; }
        if (!bb) { var cb = null; layers.forEach(function (l) { if (l.copper && l.bbox) cb = cb ? [Math.min(cb[0], l.bbox[0]), Math.min(cb[1], l.bbox[1]), Math.max(cb[2], l.bbox[2]), Math.max(cb[3], l.bbox[3])] : l.bbox.slice(); }); bb = cb; }
        if (!bb) return null;
        if (!outline) outline = [[bb[0], bb[1]], [bb[2], bb[1]], [bb[2], bb[3]], [bb[0], bb[3]]];
        var box = {};
        layers.forEach(function (l) {
            if (l.side !== 't' && l.side !== 'b') return;
            l.prims.forEach(function (p) {
                if (!p.ref || p.t === 'text' || p.t === 'mark' || p.label) return;
                var b = box[p.ref] || (box[p.ref] = { b: [1e18, 1e18, -1e18, -1e18], side: l.side });
                var ex = function (x, y, r) { b.b[0] = Math.min(b.b[0], x - r); b.b[1] = Math.min(b.b[1], y - r); b.b[2] = Math.max(b.b[2], x + r); b.b[3] = Math.max(b.b[3], y + r); };
                if (p.t === 'flash') ex(p.x, p.y, (p.a && p.a.p ? p.a.p[0] : 0.5) / 2); else (p.pts || []).forEach(function (q) { ex(q[0], q[1], (p.w || 0) / 2); });
            });
        });
        var parts = [];
        Object.keys(info.parts || {}).forEach(function (ref) {
            var q = info.parts[ref], side = q.side === 'bottom' ? 'b' : 't', g = box[ref], w, dd, cx = q.x, cy = q.y, rot = 0;
            if (g && g.b[0] < 1e17) { w = g.b[2] - g.b[0]; dd = g.b[3] - g.b[1]; cx = (g.b[0] + g.b[2]) / 2; cy = (g.b[1] + g.b[3]) / 2; side = g.side; }
            else { var fs = footSize(q.foot || q.decal); w = fs ? fs[0] : 1.6; dd = fs ? fs[1] : 0.8; rot = q.ori || 0; var guess = !fs; }
            if (q.approx === 'text') return;   // 실크 번호만 읽고 몸체를 못 정한 것 — 3D 엔 세우지 않는다
            var pc = null, pn = 0; Object.keys(q.pins || {}).forEach(function (k) { var z = q.pins[k]; if (z && z.x != null) { pc = pc || [0, 0]; pc[0] += z.x; pc[1] += z.y; pn++; } }); if (pn) { pc[0] /= pn; pc[1] /= pn; }
            if (!pc && q.pinC) pc = q.pinC;
            var pb = null; (q.padList || []).forEach(function (p) { var v = [p[0] - p[2] / 2, p[1] - p[3] / 2, p[0] + p[2] / 2, p[1] + p[3] / 2]; pb = pb ? [Math.min(pb[0], v[0]), Math.min(pb[1], v[1]), Math.max(pb[2], v[2]), Math.max(pb[3], v[3])] : v; });
            // 📍 3D 파일의 기준점 = 패드 가운데들이 차지하는 범위의 가운데 — 거버·ODB·PADS 어디서 읽어도 같다(외형은 자료마다 다르다)
            var ac = null, acx = function (x, y) { ac = ac ? [Math.min(ac[0], x), Math.min(ac[1], y), Math.max(ac[2], x), Math.max(ac[3], y)] : [x, y, x, y]; };
            var pads = []; if (q.padList) q.padList.forEach(function (p) { pads.push([p[0], p[1]]); }); else Object.keys(q.pins || {}).forEach(function (k) { var z = q.pins[k]; if (z && z.x != null) pads.push([z.x, z.y]); }); pads.forEach(function (p) { acx(p[0], p[1]); });
            parts.push({ ref: ref, pads: pads, span: ac && [ac[2] - ac[0], ac[3] - ac[1]], mx: ac ? (ac[0] + ac[2]) / 2 : cx, my: ac ? (ac[1] + ac[3]) / 2 : cy, pw: pb ? pb[2] - pb[0] : 0, pd: pb ? pb[3] - pb[1] : 0, pinC: pc, mouth: !pc && q.padList && window._pcbConnMouth ? window._pcbConnMouth(q.padList) : null, pins: Object.keys(q.pins || {}).length || q.npin || 0, padsOnly: !!q.padList && !q.pinC, ori: q.ori || 0, hasRot: !!(q.foot || q.decal), noRot: !!q.approx, guess: !!guess, x: cx, y: cy, w: Math.max(0.3, w), d: Math.max(0.3, dd), rot: rot, side: side, foot: q.foot || q.decal || '', val: q.val || q.type || '' });
        });
        // 구멍 — PADS 는 패드 구멍, 거버는 드릴 층
        var holes = (info.holes || []).slice();
        if (!holes.length) layers.forEach(function (l) { if (l.kind === 'drill') l.prims.forEach(function (p) { if (p.t === 'flash' && p.a && p.a.p) holes.push({ x: p.x, y: p.y, d: p.a.p[0] }); }); });
        // 외곽 안쪽의 작은 닫힌 선 = 판에 뚫은 네모 구멍(뒤집어 다는 LED 의 빛 구멍) — 가운데와 짧은 변만
        // ⭕ 판 안쪽을 크게 따낸 자리(8mm 이상) — 외곽 층의 닫힌 선 중 그 안에 동박·패드·구멍이 하나도 없는 것만(치수·금지 구역 선을 구멍으로 보지 않게)
        var oA = polyArea(outline), inner = cuts.filter(function (c) {
            var w = c.p.reduce(function (a, q) { return [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])]; }, [1e18, 1e18, -1e18, -1e18]);
            if (Math.max(w[2] - w[0], w[3] - w[1]) < 8 || c.a > oA * 0.8 || !c.p.every(function (q) { return inPoly(q[0], q[1], outline); })) return false;
            var hit = function (x, y) { return x > w[0] && x < w[2] && y > w[1] && y < w[3] && inPoly(x, y, c.p); };
            return !holes.some(function (h) { return hit(h.x, h.y) && h.d < Math.min(w[2] - w[0], w[3] - w[1]) * 0.9; }) && !parts.some(function (p) { return (p.pads || []).some(function (q) { return hit(q[0], q[1]); }); })
                && !layers.some(function (l) { return (l.copper || /^(cu|pad|via)$/.test(l.role || '')) && l.prims.some(function (p) { return p.t === 'flash' ? hit(p.x, p.y) : p.t === 'path' && p.pts.some(function (q) { return hit(q[0], q[1]); }); }); });
        }).map(function (c) { return c.p.slice(0, -1); }).filter(function (p, i, a) { return !a.some(function (q, k) { return k !== i && (polyArea(q) > polyArea(p) || (k < i && Math.abs(polyArea(q) - polyArea(p)) < 1e-6)) && inPoly(p[0][0], p[0][1], q); }); });
        cuts = cuts.map(function (c) { var b = c.p.reduce(function (a, q) { return [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[0]), Math.max(a[3], q[1])]; }, [1e18, 1e18, -1e18, -1e18]); return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, d: Math.min(b[2] - b[0], b[3] - b[1]), w: Math.max(b[2] - b[0], b[3] - b[1]) }; }).filter(function (c) { return c.w < 8; });
        // 🔩 나사 구멍 — PADS 는 나사 자리도 부품(SCH6 등, 구멍 둘레 동박 핀 여럿)으로 적어 상자로 섰다: 가운데에 큰 구멍이 있고 넷이 하나 이하(2026-12-17 사용자 지적)
        var big = {}; holes.forEach(function (h) { if (h.ref && h.d >= ((window.PCB_DIMS || {}).holeMin || 2)) (big[h.ref] = big[h.ref] || []).push(h); });
        parts.forEach(function (p) {
            var q = (info.parts || {})[p.ref], nets = {}; if (!q || !big[p.ref]) return; Object.keys(q.pins || {}).forEach(function (k) { var n = q.pins[k] && q.pins[k].net; if (n) nets[n] = 1; });
            p.screw = Object.keys(nets).length <= 1 && big[p.ref].length === 1 && big[p.ref].some(function (h) { return Math.hypot(h.x - p.x, h.y - p.y) < h.d / 2; });
        });
        return { outline: outline, bbox: bb, parts: parts, holes: holes, cuts: cuts, inner: inner };
    };
    // 부품 하나의 높이·색 — 규칙은 PCB_3D.kinds(위에서부터 처음 맞는 것). bom = { desc, grp } (js/94 가 BOM 설치지점으로 찾아 준다)
    window._pcb3dKindOf = function (part, bom) {
        var ks = P3().kinds || [], ref = String(part.ref || ''), foot = String(part.foot || '') + ' ' + String(part.val || ''), txt = bom ? String(bom.desc || '') + ' ' + String(bom.grp || '') : '';
        // BOM 자재그룹·내역 앞머리·번호 앞글자가 확실하면 그것부터 — 내역 글자만 보면 'IC_SCALR>S,…DVI/HDMI/DP' 가 커넥터로 잡혔다(2026-12-15)
        var sure = P3().sure || [];
        for (var z = 0; z < sure.length; z++) if ((bom && sure[z].bom && new RegExp(sure[z].bom, 'i').test(sure[z].grp ? String(bom.grp || '') : String(bom.desc || ''))) || (!bom && sure[z].ref && new RegExp('^(' + sure[z].ref + ')\\d', 'i').test(ref))) { var hitK = ks.filter(function (k) { return k.label === sure[z].k; })[0]; if (hitK) return hitK; }
        if (part.pins === 1 && !bom) return P3().onePin || { label: '테스트 포인트·홀', h: 0.05, c: '#c3925a' };   // 핀 하나 = 시험점·나사 구멍(부품 아님)
        for (var i = 0; i < ks.length; i++) {
            var k = ks[i];
            if (k.bom && txt && new RegExp(k.bom, 'i').test(txt)) return k;
            if (k.foot && new RegExp(k.foot, 'i').test(foot)) return k;
            if (k.ref && new RegExp('^(' + k.ref + ')\\d', 'i').test(ref)) return k;
        }
        return ks[ks.length - 1] || { label: '기타', h: 1.5, c: '#8d8d8d' };
    };
    window._pcb3dModel = function (res) { return res && res.pcb ? res.pcb.model3d || null : null; };
    var buildDxfLike = function (layers, pcb) {
        var minX = 1e18, minY = 1e18, maxX = -1e18, maxY = -1e18;
        layers.forEach(function (l) { var b = l.bbox; if (!b || !(b[0] < 1e17)) return; minX = Math.min(minX, b[0]); minY = Math.min(minY, b[1]); maxX = Math.max(maxX, b[2]); maxY = Math.max(maxY, b[3]); });
        if (!(minX < 1e17)) { minX = 0; minY = 0; maxX = 10; maxY = 10; }
        var w = Math.max(maxX - minX, 1e-3), h = Math.max(maxY - minY, 1e-3), pad = Math.max(w, h) * 0.02;
        minX -= pad; minY -= pad; w += pad * 2; h += pad * 2;
        var sc = P.maxPx / Math.max(w, h), W = Math.max(1, Math.round(w * sc)), H = Math.max(1, Math.round(h * sc));
        var info = Object.assign({ hits: [] }, pcb || {});
        info.model3d = model3dOf(layers, info); delete info.outlinePrims;
        Object.defineProperty(info, '_layers', { value: layers, configurable: true });   // 🟩 STEP 에 배선·실크(js/140) — 저장·복사엔 안 실린다
        var body = layers.map(function (l, li) {
            return '<g data-l="' + li + '" fill="' + l.color + '" stroke="' + l.color + '" opacity="' + (l.op || 0.85) + '">' + layerSvg(l, li, [minX, minY, minX + w, minY + h], info.model3d && info.model3d.outline) + '</g>';
        }).join('');
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">'
            + '<style>/*LAYER-OFF*/</style><rect width="100%" height="100%" fill="#111"/>'
            + '<g transform="matrix(' + f4(sc) + ' 0 0 ' + f4(sc) + ' ' + f4(-minX * sc) + ' ' + f4((minY + h) * sc) + ')" font-family="Arial, sans-serif">' + body + '</g></svg>';
        // 📏 치수·🔍 찾기용 — js/97 과 같은 모양
        var snapA = [], snapLA = [], circles = [], closed = [], texts = [], n = 0;
        layers.forEach(function (l, li) {
            l.prims.forEach(function (p) {
                n++;
                if (p.hidden) return;
                if (p.t === 'path' || p.t === 'fill') { p.pts.forEach(function (q) { if (snapA.length < 800000) { snapA.push(q[0], q[1]); snapLA.push(li); } });
                    if (p.t === 'fill' && p.pts.length >= 3 && p.pts.length <= 5000 && closed.length < 20000) { var fa = new Float64Array(p.pts.length * 2); p.pts.forEach(function (q, k) { fa[k * 2] = q[0]; fa[k * 2 + 1] = q[1]; }); fa.l = li; closed.push(fa); } }
                else if (p.t === 'flash') { if (snapA.length < 800000) { snapA.push(p.x, p.y); snapLA.push(li); } if (p.a.t === 'C' && circles.length < 50000) circles.push({ x: p.x, y: p.y, r: p.a.p[0] / 2, arc: false, l: li }); }
                else if (p.t === 'text' || (p.t === 'mark' && p.txt)) texts.push({ t: p.txt, x: p.x, y: p.y, h: p.h || 1.4, l: li });
            });
        });
        // 고르기용 목록(넷·부품) — 레이어 이름과 같이
        //   clears = 지우기(LPC) — at: 이것보다 앞에 적힌 hits 만 지운다
        info.clears = []; info.planes = [];
        layers.forEach(function (l, li) { if (l.plane) info.planes.push(Object.assign({ li: li }, l.plane)); });
        layers.forEach(function (l, li) { l.prims.forEach(function (p) { if (l.neg) return; if (p.clear) { if (l.copper) info.clears.push({ p: p, li: li, at: info.hits.length }); } else if (p.net || p.ref) info.hits.push({ p: p, l: l.name, li: li }); }); });
        return { svg: svg, n: n, skipped: {}, w: W, h: H, geo: { minX: minX, minY: minY, w: w, h: h, units: 'mm' },
            snap: new Float64Array(snapA), snapL: new Uint16Array(snapLA), circles: circles, closed: closed,
            layers: layers.map(function (l) { return { name: l.name, n: l.prims.length, color: l.color, off: !!l.off, side: l.side || '', role: l.role || (l.kind === 'outline' ? 'outline' : ''), minor: !!l.minor }; }), texts: texts, pcb: info };
    };
    window._pcbBuildDxfLike = buildDxfLike;

    // ───────────────────────── 파일 → 한 장 ─────────────────────────
    var sniff = function (name, text) {
        var head = String(text || '').slice(0, 4000);
        if (/^!PADS-/i.test(head)) return 'pads';
        if (/^\s*0\s*\r?\n\s*SECTION/.test(head) || /\.dxf$/i.test(name)) return 'dxf';
        if (/Pick and Place|^"?Designator"?([,\t]|\s+Footprint)|^\s*#?\s*Ref[,\t ]+Val/im.test(head)) return 'pnp';   // 옛 Altium 은 칸을 빈칸으로 맞춘다(실측 IGT)
        if ((/^\s*\[\s*$/m.test(head) && /\.net$/i.test(name)) || (/\*SIGNAL\*/.test(head) && !/^!PADS-/.test(head))) return 'netlist';
        if (/(^|\n)\s*M48\b/.test(head) || ((DRILL_EXT.test(name) || /\.txt$/i.test(name)) && /(^|\n)\s*T\d+\s*C[\d.]+/.test(head) && /(^|\n)\s*X[+-]?\d/.test(head))) return 'drill';
        if (/%FS[LTD]?[AI]?X\d\d|%MO(IN|MM)\*%/.test(head) || (GERBER_EXT.test(name) && /D0?[123]\*/.test(head))) return 'gerber';
        return '';
    };
    var looksBinary = function (u8) { var n = Math.min(u8.length, 2000), bad = 0; for (var i = 0; i < n; i++) { var c = u8[i]; if (c === 0) return true; if (c < 9 || (c > 13 && c < 32)) bad++; } return bad > n * 0.1; };
    var layerKindOf = function (name, fn, kind) {
        if (kind === 'drill') return LAYER_KINDS.filter(function (k) { return k.k === 'drill'; })[0];
        if (fn) { var hit = LAYER_KINDS.filter(function (k) { return k.k !== 'other' && k.ff.test(fn); })[0]; if (hit) return hit; }
        var hit2 = LAYER_KINDS.filter(function (k) { return k.k !== 'other' && k.re.test(name); })[0];
        if (hit2) return hit2;
        var nr = NAME_RULES.filter(function (r) { return r.re.test(name); })[0];
        if (nr) { var kk = LAYER_KINDS.filter(function (k) { return k.k === nr.k; })[0]; if (kk) return kk; }
        return LAYER_KINDS[LAYER_KINDS.length - 1];
    };
    var getZip = async function () {
        if (window.JSZip) return window.JSZip;
        var m = await import('https://esm.sh/jszip@3.10.1'); return m.default || m;
    };
    // files: [{name, url?|blob?|u8?}] → 풀어서 [{name, u8}]
    var expand = async function (files) {
        var out = [];
        for (var i = 0; i < files.length; i++) {
            var f = files[i], u8 = null, err = '';
            try {
                if (f.u8) u8 = f.u8;
                else if (f.blob) u8 = new Uint8Array(await f.blob.arrayBuffer());
                else if (f.url) { var r = await fetch(f.url); if (!r.ok) throw new Error('HTTP ' + r.status); u8 = new Uint8Array(await r.arrayBuffer()); }
            } catch (e) { err = e.message || String(e); }
            if (!u8) { out.push({ name: f.name, err: err || _t('받지 못함', 'not loaded') }); continue; }
            if (u8[0] === 0x50 && u8[1] === 0x4b && !/\.xlsx?$/i.test(f.name || '')) {   // xlsx 도 속은 zip — 좌표 엑셀은 풀지 않는다
                try {
                    var JZ = await getZip(), z = await JZ.loadAsync(u8), names = Object.keys(z.files).filter(function (n) { return !z.files[n].dir; });
                    for (var k = 0; k < names.length; k++) out.push({ name: names[k].split('/').pop(), path: names[k], inZip: f.name, u8: await z.files[names[k]].async('uint8array') });
                } catch (e) { out.push({ name: f.name, err: _t('zip 을 못 풀었습니다: ', 'Could not unzip: ') + (e.message || e) }); }
                continue;
            }
            out.push({ name: f.name, u8: u8 });
        }
        return out;
    };
    window._pcbExpand = expand;
    var dec = function (u8) { return new TextDecoder('utf-8').decode(u8); };
    // PADS 판 외곽 — BOARD 선이 실제 판보다 큰 작업 틀인 파일이 있다(실측 UGA1.2: BOARD 229×216, 판은 2D 선 190×150).
    // 닫힌 선 가운데 핀·비아 95% 이상을 감싸는 가장 작은 것이 BOARD 넓이의 80% 안 되면 그것을 판으로.
    var padsBoard = function (pr) {
        var bd = pr.layers.filter(function (L) { return L.key === 'board'; })[0], pts = [], best = null, bestA = 1e18;
        Object.keys(pr.parts).forEach(function (r) { var pn = pr.parts[r].pins; Object.keys(pn).forEach(function (n) { if (pn[n].x != null) pts.push([pn[n].x, pn[n].y]); }); });
        pr.layers.forEach(function (L) { if (L.key === 'via') L.prims.forEach(function (q) { pts.push([q.x, q.y]); }); });
        if (pts.length < 10) return bd;
        pr.layers.forEach(function (L) {
            if (!/^(board|d\d+)$/.test(L.key)) return;
            L.prims.forEach(function (q) {
                if (q.t !== 'path' || q.pts.length < 4 || Math.hypot(q.pts[0][0] - q.pts[q.pts.length - 1][0], q.pts[0][1] - q.pts[q.pts.length - 1][1]) > 0.05) return;
                var b = primsBox([q]), a = (b[2] - b[0]) * (b[3] - b[1]); if (a >= bestA) return;
                var n = 0; pts.forEach(function (z) { if (z[0] >= b[0] && z[0] <= b[2] && z[1] >= b[1] && z[1] <= b[3]) n++; });
                if (n >= pts.length * 0.95) { best = q; bestA = a; }
            });
        });
        if (!best) return bd;
        if (bd) { var bb = primsBox(bd.prims); if (bestA > (bb[2] - bb[0]) * (bb[3] - bb[1]) * 0.8) return bd; }
        return { prims: [best] };
    };
    // js/94 가 부른다 — 한 자료(거버 묶음·zip·PADS·DXF)를 그림으로. 못 읽는 원본은 이유와 함께 오류.
    window._pcbSheetToDxfLike = async function (files) {
        var items = await expand(files || []), gerb = [], pnp = null, netl = null, natives = [], other = null, sheets = [], odb = [];
        items.forEach(function (it) {
            if (it.err) { natives.push(it.name + ' — ' + it.err); return; }
            if (window._pcbIsXls && window._pcbIsXls(it.name)) { try { var xp = window._pcbParseXlsPnp(it.u8); if (xp) { xp.name = it.name; sheets.push(xp); } } catch (e) { /* 좌표 표가 아닌 엑셀 */ } return; }   // 🔩 부품 좌표 엑셀(js/120)
            if (NATIVE_ONLY.test(it.name) || looksBinary(it.u8)) { if (VIEW_EXT.test(it.name) || NATIVE_ONLY.test(it.name)) natives.push(it.name); return; }
            var text = dec(it.u8), kind = sniff(it.name, text);
            if (!kind && window._pcbIsOdb && window._pcbIsOdb(text)) { var od = window._pcbParseOdb(text, it.path); if (od) odb.push(od); return; }   // 🔩 거버와 같이 온 ODB++ 의 부품 좌표(js/120)
            if (kind === 'gerber' || kind === 'drill') gerb.push({ it: it, text: text, kind: kind });
            else if (kind === 'pnp') { try { pnp = window._pcbParsePnp(text); } catch (e) { /* 다른 표 */ } }
            else if (kind === 'netlist') { try { netl = window._pcbParseNetlist(text); } catch (e) { /* 무시 */ } }
            else if ((kind === 'pads' || kind === 'dxf') && !other) other = { kind: kind, text: text, name: it.name };
        });
        if (other && other.kind === 'dxf') { var rd = window._dxfToSvg(other.text); return rd; }
        if (other && other.kind === 'pads') {
            var pr = window._pcbParsePads(other.text);
            var COL = { board: '#f2f2f2', text: '#e0e0e0', via: '#c9a227', rft: '#f5f5f5', rfb: '#d0c060', olt: '#f5f5f5', olb: '#d0c060', pdt: '#d9534f', pdb: '#4a7fd6' };
            var ls = pr.layers.map(function (L, li) {
                var col = COL[L.key] || (/^[lp]\d/.test(L.key) ? PALETTE[(+L.key.slice(1) - 1 + 8) % PALETTE.length] : '#9aa0a6');
                var lnN = /^[lp](\d+)$/.exec(L.key), lmax = 0; pr.layers.forEach(function (x) { var m2 = /^[lp](\d+)$/.exec(x.key); if (m2 && +m2[1] < 20) lmax = Math.max(lmax, +m2[1]); });
                var dl = PADS_LAYERS[(/^d(\d+)$/.exec(L.key) || [])[1]];
                var side = dl ? dl[2] : /t$/.test(L.key) && /^(rf|ol|pd)/.test(L.key) ? 't' : /b$/.test(L.key) && /^(rf|ol|pd)/.test(L.key) ? 'b' : lnN ? (+lnN[1] === 1 ? 't' : +lnN[1] === lmax && lmax > 1 ? 'b' : '') : '';
                return { name: _t(L.ko, L.en), color: col, prims: L.prims, bbox: pr.bbox, role: /^p\d/.test(L.key) ? 'pour' : /^l\d/.test(L.key) ? 'cu' : /^pd/.test(L.key) ? 'pad' : L.key === 'via' ? 'via' : L.key === 'board' ? 'outline' : /^d(26|29)$|^rf|^ol/.test(L.key) ? 'silk' : '', op: /^p\d/.test(L.key) ? 0.4 : /^pd|^l/.test(L.key) ? 0.8 : 0.9, off: /^d(20|24|27|30)$/.test(L.key) || /^p(?!1$)\d+$/.test(L.key) || L.key === 'pdb' || L.key === 'olb' || L.key === 'rfb', side: side };
            });
            var bL = padsBoard(pr);
            var res = buildDxfLike(ls, { src: 'pads', parts: pr.parts, holes: pr.holes, nets: pr.nets, board: bL ? primsBox(bL.prims) : null, outlinePrims: bL ? bL.prims : null });
            var sk = []; if (pr.partsNoDecal) sk.push(_t('모양 없는 부품 ', 'parts without decal ') + pr.partsNoDecal);
            Object.keys(pr.skipped).forEach(function (k) { sk.push(k); });
            if (sk.length) res.skipped = { 'PADS': sk.join(', ') };
            return res;
        }
        if (!gerb.length) throw new Error(natives.length ? _t('브라우저가 읽을 수 없는 원본 형식입니다 — 🖥 열기로 연결 프로그램에서 보세요: ', 'Native format — open it in its own app: ') + natives.join(', ') : _t('그릴 수 있는 회로·PCB 파일이 없습니다', 'No drawable circuit/PCB file'));
        var ls2 = [], skipped = {}, stack = [];
        var artNo = function (n) { var m = /(^|[\/_ .-])art(\d+)\.(pho|gbr|ger)$/i.exec(n); return m ? +m[2] : 0; };
        var artMax = 0; gerb.forEach(function (g) { artMax = Math.max(artMax, artNo(g.it.name)); });
        var allNames = gerb.map(function (g) { return g.it.name.toLowerCase(); });
        var KBY = {}; LAYER_KINDS.forEach(function (k) { KBY[k.k] = k; });
        gerb.forEach(function (g) {
            try {
                var r = g.kind === 'drill' ? window._pcbParseDrill(g.text) : window._pcbParseGerber(g.text);
                if (!r.prims.length) return;
                var lk = layerKindOf(g.it.name, r.fn, g.kind), an = !r.fn && artNo(g.it.name);
                if (an) lk = an === 1 ? KBY.tcu : an === artMax ? KBY.bcu : KBY.inner;   // 옛 PADS 출력: art01 윗면 · 가장 큰 번호 아랫면 · 사이는 안쪽
                var lg = !r.fn && g.kind !== 'drill' && legacyKind(g.it.name, r, artMax, allNames);
                if (lg && KBY[lg]) lk = KBY[lg];
                if (lk.k === 'drill' && g.kind !== 'drill') r.prims.forEach(function (p) { if (p.t === 'flash') p.hole = true; });   // 거버로 준 구멍
                ls2.push({ unit: r.unit, name: _t(lk.ko, lk.en) + ' · ' + g.it.name, kind: lk.k, color: lk.c, op: lk.op || 0.85, prims: r.prims, bbox: r.bbox, z: lk.z, off: !!lk.off, neg: /^(tcu|bcu|inner)$/.test(lk.k) && (!!r.neg || NEG_PLANE.test(g.it.name)), copper: /^(tcu|bcu|inner)$/.test(lk.k),
                    side: /^t(cu|silk|mask|paste)$|^assy$/.test(lk.k) ? 't' : /^b(cu|silk|mask|paste)$/.test(lk.k) ? 'b' : '', minor: /paste|padmst|assy|drilldwg/.test(lk.k) });
                Object.keys(r.skipped || {}).forEach(function (k) { skipped[k] = (skipped[k] || 0) + r.skipped[k]; });
                var st = STACK_TYPE[lk.k];   // 🟩 실물 보기에 넘길 것 — 우리 분류 + 드릴 읽는 법
                if (st) stack.push({ layer: ls2[ls2.length - 1], filename: g.it.name, gerber: g.text, side: st[0], type: st[1], options: g.kind === 'drill' ? { units: r.unit === 'in' ? 'in' : 'mm', zero: r.lz ? 'T' : 'L', places: r.places } : undefined });
            } catch (e) { skipped[g.it.name] = e.message; }
        });
        // 🟩 외곽이 없는 거버(사내 옛 PADS 출력 — 2026-12-15 사용자 요청 "옛 PADS 거버도 실물 보기") → 판 테두리를 찾아 외곽 레이어를 만든다.
        //    그 출력은 판 테두리를 동박·마스크·실크 안에 닫힌 선으로 그려 둔다(실측 LOTUS: art02·sm·ssb 에 같은 128×20 사각형).
        //    드릴 파일은 판 모서리를 원점으로 쓰는 일이 있어(실측 X3.5~124.5) 판 밖에 있으면 판 모서리만큼 옮긴다.
        // 면 표시 없는 마스크 이름(옛 PADS 'sm0228') + 동박이 한 면뿐 → 마스크도 그 면(실측 LOTUS: 동박은 아랫면 art02 하나)
        var cuSides = {}; ls2.forEach(function (l) { if (l.kind === 'tcu') cuSides.t = 1; if (l.kind === 'bcu') cuSides.b = 1; });
        if (cuSides.b && !cuSides.t) ls2.forEach(function (l) {
            if (l.kind !== 'tmask' || !/(^|[\\/_ .-])sm\d*\.(pho|gbr|ger|art)$/i.test(l.name.split(' · ').pop())) return;
            var bk = KBY.bmask; l.kind = 'bmask'; l.side = 'b'; l.color = bk.c; l.z = bk.z; l.name = _t(bk.ko, bk.en) + ' · ' + l.name.split(' · ').pop() + _t(' (동박 면을 따름)', ' (follows copper side)');
            stack.forEach(function (s) { if (s.layer === l) s.side = 'bottom'; });
        });
        // ⚠️ tracespace 는 레이어끼리 단위를 안 맞춘다(실측: 인치 거버 + mm 외곽 → 판이 554×400 mm 로 퍼짐) → 만들어 넣는 것은 판 거버와 같은 단위로
        var gU = (ls2.filter(function (l) { return l.copper && l.unit; })[0] || ls2.filter(function (l) { return l.kind !== 'drill' && l.unit; })[0] || {}).unit || 'mm';
        // 드릴 원점 맞추기 ① 구멍 → 패드 거리 투표(사내 옛 PADS 는 드릴만 다른 원점인 일이 있다 — 실측 40" EMI POWER: 판 모서리도 아님)
        ls2.forEach(function (L) { if (L.kind === 'drill' && rescaleDrill(L, ls2)) L.name += _t(' (소수점 자리 맞춤)', ' (decimal places fixed)'); });
        ls2.forEach(function (L) { if (L.kind === 'drill' && voteDrill(L, ls2)) L.name += _t(' (패드에 맞춰 옮김)', ' (aligned to pads)'); });
        if (!ls2.some(function (l) { return l.kind === 'outline'; })) {
            var ol = guessOutline(ls2);
            if (ol) {
                ls2.forEach(function (L) { if (L.kind === 'drill' && !L.shifted && alignDrill(L, ol.b)) L.name += _t(' (판 모서리 원점 → 맞춤)', ' (origin aligned)'); });
                var oL = { name: _t('외곽(추정)', 'Outline (guessed)') + ' · ' + ol.from, kind: 'outline', color: KBY.outline.c, op: 0.9, prims: [{ t: 'path', pts: ol.pts, w: 0.15 }], bbox: ol.b, z: KBY.outline.z, off: false, guessed: true };
                ls2.push(oL);
                stack.push({ layer: oL, filename: 'outline-guessed.gbr', gerber: gerberOf(ol.pts, gU), side: 'all', type: 'outline' });
            }
        }
        stack.forEach(function (s) { if (s.layer && s.layer.shifted) { s.gerber = excellonOf(s.layer.prims, gU); s.options = undefined; } });
        stack.forEach(function (s) { delete s.layer; });
        ls2.sort(function (a, b) { return a.z - b.z; });
        var con = connectivity(ls2);
        var info = { src: 'gerber', connectivity: con, parts: null, nets: null, stack: stack.some(function (s) { return s.type === 'outline'; }) ? stack : null };
        info.stackUnit = gU;   // 🧊 3D 가 tracespace 그림 좌표(단위의 1/1000)를 mm 로 바꿀 때
        // 좌표 파일(Pick Place) — 패드까지 찾아 붙는 것은 좌표 엑셀과 같은 길(js/120)로. 안 맞으면 아래처럼 점만
        if (pnp && window._pcbGerberParts) { var nc = {}; if (netl) Object.keys(netl.nets).forEach(function (n) { netl.nets[n].pins.forEach(function (p) { var r = p.split('.')[0]; nc[r] = (nc[r] || 0) + 1; }); }); Object.keys(pnp.parts).forEach(function (r) { if (nc[r]) pnp.parts[r].npin = nc[r]; }); }
        var gp = null; if (window._pcbGerberParts && (odb.length || pnp)) { try { gp = window._pcbGerberParts(ls2, pnp ? [{ name: _t('좌표 파일', 'P&P'), parts: pnp.parts, n: Object.keys(pnp.parts).length }].concat(sheets) : sheets, odb); if (gp && (!gp.parts || gp.src === 'silk')) gp = null; } catch (e) { gp = null; } }
        // 좌표 파일의 아랫면 회전각은 위에서 본 값 — ODB·PADS(아래에서 본 값)와 같게 뒤집는다(실측: 같은 보드의 ODB 와 180° − 각으로 일치)
        if (gp && pnp && gp.parts === pnp.parts) Object.keys(gp.parts).forEach(function (r) { var q = gp.parts[r]; if (q.side === 'bottom') q.ori = (540 - (q.ori || 0)) % 360; });
        if (gp) { info.parts = gp.parts; gp.layers.forEach(function (L) { ls2.push(L); }); info.partsSrc = { src: gp.src, n: Object.keys(gp.parts).length, hit: gp.hit, of: gp.n, file: gp.file || '', note: gp.note || '' }; }
        else if (pnp) {
            var pt = { name: _t('부품 위치(좌표 파일) 윗면', 'Parts (P&P) top'), color: '#ffd43b', op: 0.95, prims: [], bbox: null, z: 11, side: 't' }, pb = { name: _t('부품 위치(좌표 파일) 아랫면', 'Parts (P&P) bottom'), color: '#74c0fc', op: 0.95, prims: [], bbox: null, z: 11, off: true, side: 'b' };
            Object.keys(pnp.parts).forEach(function (rf) { var q = pnp.parts[rf]; (q.side === 'bottom' ? pb : pt).prims.push({ t: 'mark', x: q.x, y: q.y, txt: rf, ref: rf }); });
            [pt, pb].forEach(function (L) { if (L.prims.length) { var mn = [1e18, 1e18, -1e18, -1e18]; L.prims.forEach(function (p) { mn[0] = Math.min(mn[0], p.x); mn[1] = Math.min(mn[1], p.y); mn[2] = Math.max(mn[2], p.x); mn[3] = Math.max(mn[3], p.y); }); L.bbox = mn; ls2.push(L); } });
            info.parts = pnp.parts;
        } else if (window._pcbGerberParts) {   // 🔩 좌표 파일이 없는 거버 — 좌표 엑셀 → 실크 글자(js/120)
            try {
                gp = window._pcbGerberParts(ls2, sheets, odb);
                if (gp && gp.parts) { info.parts = gp.parts; gp.layers.forEach(function (L) { ls2.push(L); }); info.partsSrc = { src: gp.src, n: Object.keys(gp.parts).length, hit: gp.hit, of: gp.n, near: gp.near, file: gp.file || '', note: gp.note || '' }; }
                else if (gp && gp.note) skipped[_t('부품 좌표', 'Placement')] = gp.note;
            } catch (e) { skipped[_t('부품 번호 읽기', 'Part refs')] = e.message; }
        }
        if (netl) {
            info.nets = netl.nets; info.comps = netl.comps || null;
            if (info.parts) Object.keys(netl.nets).forEach(function (n) { netl.nets[n].pins.forEach(function (pp) { var rr = pp.split('.')[0], pn = pp.split('.').slice(1).join('.'); if (info.parts[rr]) info.parts[rr].pins[pn] = { net: n }; }); });
            Object.keys(netl.comps || {}).forEach(function (rf) { if (info.parts && info.parts[rf]) { info.parts[rf].foot = info.parts[rf].foot || netl.comps[rf].foot; info.parts[rf].val = info.parts[rf].val || netl.comps[rf].val; } });
        }
        // 판 범위(도면 보기 '맞춤' 이 여기에 맞춘다 — 패널 실크·드릴 도면까지 넣으면 판이 작게 보였다)
        var obx = null; ls2.forEach(function (l) { if (l.kind === 'outline' && l.bbox) obx = obx ? [Math.min(obx[0], l.bbox[0]), Math.min(obx[1], l.bbox[1]), Math.max(obx[2], l.bbox[2]), Math.max(obx[3], l.bbox[3])] : l.bbox.slice(); });
        info.board = obx;
        var out = buildDxfLike(ls2, info);
        if (Object.keys(skipped).length) out.skipped = skipped;
        return out;
    };

    // ───────────────────────── 고르기(넷·부품) — js/94 가 부른다 ─────────────────────────
    // x,y = 도면 좌표(mm), tol = 화면 몇 px 에 해당하는 mm. off = 꺼진 레이어 번호 {li:1}.
    // 🟩 실물 보기 — { top, bottom } SVG 글. 라이브러리는 처음 부를 때 한 번 불러온다(못 받으면 이유와 함께 실패).
    var _stackLoad = null;
    var stackLib = function () {
        if (window.pcbStackup) return Promise.resolve(window.pcbStackup);
        if (_stackLoad) return _stackLoad;
        _stackLoad = new Promise(function (ok, no) {
            var s = document.createElement('script'); s.src = P.stackupUrl; s.async = true;
            s.onload = function () { window.pcbStackup ? ok(window.pcbStackup) : no(new Error('pcb-stackup')); };
            s.onerror = function () { _stackLoad = null; no(new Error(_t('실물 보기 도구(tracespace)를 받지 못했습니다 — 인터넷 연결을 확인하세요', 'Could not load tracespace (offline?)'))); };
            document.head.appendChild(s);
        });
        return _stackLoad;
    };
    window._pcbRealistic = function (info) {
        if (!info || !info.stack) return Promise.reject(new Error(_t('외곽 레이어가 있는 거버만 실물로 볼 수 있습니다', 'Needs a gerber set with an outline layer')));
        if (info._real) return Promise.resolve(info._real);
        return stackLib().then(function (fn) {
            return new Promise(function (ok, no) {
                var layers = info.stack.map(function (s) { var o = { filename: s.filename, gerber: s.gerber, side: s.side, type: s.type }; if (s.options) o.options = s.options; return o; });
                var r = fn(layers, { useOutline: true, color: P.stackupColor }, function (err, st) { if (err) no(err); else ok(info._real = { top: st.top.svg, bottom: st.bottom.svg }); });
                if (r && typeof r.then === 'function') r.then(function (st) { ok(info._real = { top: st.top.svg, bottom: st.bottom.svg }); }, no);
            });
        });
    };
    window._pcbPick = function (info, x, y, tol, off) {
        if (!info || !info.hits) return null;
        var best = null, cut = {};
        var edge = function (P) { var m = 1e18; for (var i = 0, j = P.length - 1; i < P.length; j = i++) m = Math.min(m, segDist(x, y, x, y, P[j][0], P[j][1], P[i][0], P[i][1])); return inPoly(x, y, P) ? -m : m; };
        var flashD = function (p) {   // 패드까지 거리(안이면 음수) — 네모 패드를 원으로 보면 긴 패드 옆 배선을 눌러도 패드가 골라졌다(2026-12-16)
            var a = p.a || {}, q = a.p || [0.6], dx = Math.abs(x - p.x), dy = Math.abs(y - p.y);
            if (a.t === 'R' || a.t === 'O') { var ex = dx - q[0] / 2, ey = dy - (q[1] || q[0]) / 2; return ex > 0 || ey > 0 ? Math.hypot(Math.max(ex, 0), Math.max(ey, 0)) : Math.max(ex, ey); }
            if (a.t === 'M') { var m = 1e18; (a._sh || []).forEach(function (s) { if (!s.clear) m = Math.min(m, edge(s.pts.map(function (v) { return [p.x + v[0], p.y + v[1]]; }))); }); return m; }
            return Math.hypot(dx, dy) - q[0] / 2;
        };
        (info.clears || []).forEach(function (c) {   // 이 자리를 지운 것
            if ((off && off[c.li]) || !(c.at > (cut[c.li] || 0))) return; var p = c.p, on = false;
            if (p.t === 'fill') on = inPoly(x, y, p.pts); else if (p.t === 'flash') on = flashD(p) < 0; else if (p.t === 'path') for (var i = 0; i + 1 < p.pts.length && !on; i++) on = segDist(x, y, x, y, p.pts[i][0], p.pts[i][1], p.pts[i + 1][0], p.pts[i + 1][1]) < (p.w || 0) / 2;
            if (on) cut[c.li] = c.at;
        });
        info.hits.forEach(function (h, hi) {
            if ((off && off[h.li]) || hi < (cut[h.li] || 0)) return;
            var p = h.p, d = 1e18;
            if (p.t === 'path') { for (var i = 0; i + 1 < p.pts.length; i++) d = Math.min(d, segDist(x, y, x, y, p.pts[i][0], p.pts[i][1], p.pts[i + 1][0], p.pts[i + 1][1]) - (p.w || 0) / 2); }
            else if (p.t === 'fill') d = inPoly(x, y, p.pts) && !(p.holes || []).some(function (h2) { return inPoly(x, y, h2); }) ? 0 : 1e18;
            else if (p.t === 'flash') {
                if (Math.abs(x - p.x) > 60 || Math.abs(y - p.y) > 60) return;
                d = flashD(p);
            }
            else if (p.t === 'mark' || p.t === 'text') d = Math.hypot(x - p.x, y - p.y) - 0.8;
            if (d > tol) return;
            // 패드·배선(넷) 을 외형·글자(부품) 보다 먼저 — 같은 거리면 넷
            var score = d - (p.net ? tol * 0.5 : 0) - (p.pin ? tol * 0.3 : 0) + (p.pour ? tol * 3 : 0);   // 동박 면은 마지막 — 그 위의 배선·패드·부품이 먼저
            if (!best || score < best.score) best = { score: score, net: p.net || '', ref: p.ref || '', pin: p.pin || '', layer: h.l };
        });
        return best;
    };
    var cssEsc = function (s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); };
    // 고른 넷·부품만 밝게(나머지 흐리게) — js/94 가 그림 <style> 에 넣는다
    window._pcbHlCss = function (sel) {
        if (!sel || (!sel.net && !(sel.refs && sel.refs.length))) return '';
        var q = [];
        if (sel.net) q.push('[data-n="' + cssEsc(sel.net) + '"]');
        (sel.refs || []).forEach(function (r) { q.push('[data-r="' + cssEsc(r) + '"]'); });
        var on = q.join(',');
        return 'g[data-l] *:not(g):not(mask):not(mask *){opacity:.22}' + on + '{opacity:1 !important}'
            + q.map(function (s) { return s + '[data-pour]{fill:#fff !important; stroke:#fff !important; opacity:.35 !important}' + s + '[fill="none"]{stroke:#fff !important}' + s + '[stroke="none"]{fill:#fff !important}' + 'text' + s + '{fill:#fff !important}'; }).join('');
    };

    // ───────────────────────── PARTS 입구 — js/94 부품배치(도면뷰어)로 ─────────────────────────
    // 기구 도면 뷰어를 쓰는 구분인가 — 'pba'(BOM 의 보드)와 types 는 회로
    window._pcbIsMech = function (type) { return !!type && type !== 'pba' && (P.types || []).indexOf(type) < 0; };
    var MECH_EXT = /\.(dxf|dwg|stp|step|igs|iges|pdf|docx?|xlsx?|xlsm|pptx?|png|jpe?g|gif|bmp|webp)$/i;
    var vName = function (type) { var x = P.names[window._pcbIsMech(type) ? 'mech' : 'pcb']; return _t(x.ko, x.en); };
    var isViewable = function (f) { var n = String((f && (f.name || f.nasName)) || ''); return VIEW_EXT.test(n) || NATIVE_ONLY.test(n) || /pick|place|centroid|\.net$/i.test(n); };
    window._pcbvIsViewable = isViewable;
    window._pcbvLinkHtml = function (type, i, f) {
        try { if (localStorage.getItem('gantt_pcbv_off') === '1') return ''; } catch (e) { /* 무시 */ }
        var mech = window._pcbIsMech(type);
        if (mech ? !MECH_EXT.test(String((f && (f.name || f.nasName)) || '')) : !isViewable(f)) return '';
        return ' <a href="javascript:void(0)" data-pcbv-open="' + _esc(type) + '|' + i + '|' + _esc(f.name || f.nasName || '') + '" title="' + _esc(vName(type) + (mech ? _t('로 보기 — 2D·3D 도면, 치수 측정', ' — 2D/3D, measure') : _t('로 보기 — 거버·PADS·DXF, BOM 맞추기', ' — gerber, PADS, DXF'))) + '" style="text-decoration:none;">🔍</a>';
    };
    var partFiles = function (e) {
        return (e.files || []).concat(e.images || []).filter(function (f) { return f && f.nasFolder && f.nasName; })
            .map(function (f) { return { name: f.name || f.nasName, nasFolder: f.nasFolder, nasName: f.nasName, type: f.type || '', size: f.size || 0 }; });
    };
    window.pcbViewerOpenPart = function (type, i, focus) {
        var e = ((window._epRenderedEntries || {})[type] || [])[i];
        if (!e || !window.bomPlacementOpenPart) return null;
        return window.bomPlacementOpenPart({ type: type, model: e.model, code: (e.specs && e.specs['Item Code']) || '', files: partFiles(e), focus: focus });
    };
    // 🔽 (2026-12-15 사용자 요청 "부품배치처럼 드롭다운으로 AD BD 및 다른 BD 선택") 이 프로젝트의 보드 전부 — PARTS 비교표(AD BD·CONV·TOUCH CTRL) + BOM 에 설치지점이 있는 나머지 PBA
    // 그 보드가 쓰이는 모델(제품구분자) — 모델 카드의 주요자재 또는 그 모델 BOM 에 코드가 있으면. 어디에도 없으면 [](후보 부품)
    window._pcbUnitsOf = function (code) {
        var td = window.tabData || {}, by = td.bomByUnit || {}, us = window.getMcUnits ? window.getMcUnits() : []; if (!code) return [];
        return us.filter(function (u) {
            return ((by[u] || {}).rows || []).some(function (r) { return String(r.IDNRK || '').trim() === code; })
                || (td.projectModels || []).some(function (m) { return m && m.unitId === u && (m.materials || []).some(function (x) { return String((x && x.ktkPn) || '').trim().slice(0, 6) === code; }); });
        });
    };
    //    mech = true 면 기구·기타 구분의 부품(비교표에 고른 것)만. only = 그 구분 하나만
    window.pcbViewerBoards = async function (mech, only) {
        var td = window.tabData || {}, out = [], have = {};
        var types = only ? [only] : !mech ? (P.types || []) : (window._getElecDropdownOptions ? window._getElecDropdownOptions() : []).map(function (o) { return o.key; }).filter(window._pcbIsMech);
        for (var i = 0; i < types.length; i++) {
            var type = types[i], pnl = type === 'panel', cfg = (window.ELEC_PART_TYPES || {})[type] || (window.ELEC_VIEW_META || {})[type] || {}, sel = ((pnl ? td.panelCompare : (td.elecCompare || {})[type]) || {}).selectedModels || [], lib = null;
            if (!sel.length) continue;
            try { lib = pnl ? await window.loadPanelLibrary() : await window.loadElecPartLibrary(type); } catch (e) { /* 파일 없이 이름만 */ }
            sel.forEach(function (m) {
                if (!m) return;
                var find = pnl ? window.findPanelInLibrary : window.findElecPartInLibrary, e = (lib && find && find(lib, m)) || { model: m }, model = String(e.model || m);
                var code = String((e.specs && e.specs['Item Code']) || '').replace(/\D/g, '').slice(0, 6) || (/^\d{6}(?!\d)/.exec(model) || [''])[0];
                if (have[model] || (code && have[code])) return;
                have[model] = 1; if (code) have[code] = 1;
                out.push({ id: type + '|' + model, label: model, sub: cfg.label || type, open: { type: type, model: model, code: code, files: partFiles(e) } });
            });
        }
        var by = mech || only ? {} : td.bomByUnit || {};
        Object.keys(by).forEach(function (u) {
            var st = by[u]; if (!st || !st.rows || (window._bomHierOk && !window._bomHierOk(st))) return;
            st.rows.forEach(function (r, i) {
                var code = String(r.IDNRK || '').trim(), n = 0; if (!code || have[code]) return;
                for (var j = i + 1; j < st.rows.length && st.rows[j]._level > r._level; j++) if (st.rows[j]._level === r._level + 1 && /\d/.test(st.rows[j].EBORT || '')) n++;
                if (n < (P.boardMinRefs || 3)) return;
                have[code] = 1;
                var nm = String(r.OJTXP || '').replace(/=\s*$/, '').trim();
                out.push({ id: 'pba|' + code, label: code + (nm ? ' ' + nm : ''), sub: _t('BOM 의 보드', 'Board in BOM'), open: { type: 'pba', folder: 'PARTS/PBA', model: code + (nm ? '_' + nm : ''), code: code, files: [] } });
            });
        });
        out.forEach(function (x) { x.units = window._pcbUnitsOf(x.open.code); });
        return out;
    };
    // 헤더 단추 — 비교표에 고른 부품이 하나면 바로, 여럿이면 고르기
    window.pcbViewerOpenType = function (type, ev) {
        if (type === 'panel') {   // PANEL 은 비교표 엔진이 따로라 라이브러리에서 바로
            var at = ev && ev.currentTarget;
            return window.pcbViewerBoards(true, 'panel').then(function (ls) {
                if (!ls.length) { if (window.showToast) window.showToast(_t('비교표에 부품을 먼저 고르세요', 'Select a part in the table first'), 'warning'); return; }
                if (ls.length === 1 || !window._pickDropdown) return window.bomPlacementOpenPart(ls[0].open);
                window._pickDropdown(null, at, ls.map(function (x) { return { id: x.id, label: x.label, sub: x.open.code }; }), null, function (id) { window.bomPlacementOpenPart(ls.filter(function (x) { return x.id === id; })[0].open); });
            });
        }
        // 같은 보드가 두 칸(`코드_이름`·`이름`)에 있으면 하나로 — 그 부품의 도면 저장 파일도 하나다
        var seen = {};
        var es = ((window._epRenderedEntries || {})[type] || []).map(function (e, i) { return { e: e, i: i }; }).filter(function (x) {
            if (!x.e) return false;
            var k = String(x.e.model || '');
            if (seen[k]) return false;
            return (seen[k] = true);
        });
        if (!es.length) { if (window.showToast) window.showToast(_t('비교표에 부품을 먼저 고르세요', 'Select a part in the table first'), 'warning'); return; }
        if (es.length === 1 || !window._pickDropdown) return window.pcbViewerOpenPart(type, es[0].i);
        // 목록 항목은 {id, label, sub} 모양(js/19b) — 글자만 넘기면 'function sub()…' 가 찍힌다(2026-12-15 실제 화면에서 발견)
        window._pickDropdown(ev || window.event, ev && ev.currentTarget, es.map(function (x) {
            return { id: x.i, label: x.e.model, sub: (x.e.specs && x.e.specs['Item Code']) || '' };
        }), null, function (i) { window.pcbViewerOpenPart(type, i); });
    };
    // 🔌 [2026-12-17 사용자 요청 "하단 바로가기 · 사이드바 회로(HW) 에서 회로뷰어 실행"] 구분을 안 고르고 바로 연다.
    //    여는 보드: 이 프로젝트에서 마지막에 본 것 → 주요부품에서 보고 있는 구분 → 지금 모델의 보드 → 파일이 있는 보드 → 첫 보드. 다른 보드는 창 제목에서 고른다.
    var LAST_KEY = 'gantt_pcbv_last_v1', _tgBusy = false;
    var lastMap = function () { try { return JSON.parse(localStorage.getItem(LAST_KEY) || '{}') || {}; } catch (e) { return {}; } };
    window._pcbvRemember = function (proj, model) {
        if (!proj || !model) return;
        var m = lastMap(); delete m[proj]; m[proj] = model;
        Object.keys(m).slice(0, -30).forEach(function (k) { delete m[k]; });
        try { localStorage.setItem(LAST_KEY, JSON.stringify(m)); } catch (e) { /* 다음엔 첫 보드 */ }
    };
    window.pcbViewerToggle = async function () {
        if (window.bomPlacementMode && window.bomPlacementMode() === 'pcb') { window.bomPlacementClose(); return null; }
        if (_tgBusy || !window.bomPlacementOpenPart) return null;
        _tgBusy = true;
        try {
            var ls = await window.pcbViewerBoards(false);
            if (!ls.length) { if (window.showToast) window.showToast(_t('이 프로젝트에 회로 보드가 없습니다 — 주요부품(AD BD·CONV·TOUCH CTRL…) 비교표에 부품을 먼저 추가하세요', 'No circuit boards yet — add a part in Parts first'), 'warning', 4500); return null; }
            var last = lastMap()[window._bpProjKey ? window._bpProjKey() : ''], tab = document.getElementById('tab-elecparts'), view = tab && tab.classList.contains('active') ? window._elecView : '', u = window.mcActiveUnit || '';
            var score = function (x) { return (x.open.model === last ? 8 : 0) + (view && x.open.type === view ? 4 : 0) + (u && (x.units || []).indexOf(u) >= 0 ? 2 : 0) + ((x.open.files || []).length ? 1 : 0); };
            var to = ls.reduce(function (a, b) { return score(b) > score(a) ? b : a; });
            return await window.bomPlacementOpenPart(to.open);
        } finally { _tgBusy = false; }
    };
    // 파일 이름을 눌러도 도면뷰어로(2026-12-15 — 이름 링크는 새 탭/연결 프로그램으로 가서 "앱에서 안 열린다"고 보였다). 이름 링크 = 🔍 바로 앞의 <a>
    document.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('[data-pcbv-open]') : null;
        if (!a && e.target && e.target.closest) { var nm = e.target.closest('a'), nx = nm && nm.nextElementSibling; if (nx && nx.hasAttribute('data-pcbv-open')) a = nx; }
        if (!a) return;
        e.preventDefault();
        var p = a.getAttribute('data-pcbv-open').split('|');
        window.pcbViewerOpenPart(p[0], +p[1], p.slice(2).join('|'));
    });
    var addHeaderBtns = function () {
        try { if (localStorage.getItem('gantt_pcbv_off') === '1') return; } catch (e) { /* 무시 */ }
        Array.prototype.forEach.call(document.querySelectorAll('[id^="eh-"][id$="-btns"]'), function (span) {
            var type = span.id.slice(3, -5), mech = window._pcbIsMech(type);
            if (!(window.ELEC_VIEW_META || {})[type] && type.indexOf('cat_') !== 0) return;   // BOM 묶음 등
            if ( span.querySelector('[data-pcbv-hdr]')) return;
            var b = document.createElement('button');
            b.className = 'concept-add-row-btn'; b.setAttribute('data-pcbv-hdr', type);
            b.style.cssText = 'margin:0 0 0 6px; background:#e0f5f7; color:#00707d; border:none;';
            b.title = mech ? _t('2D·3D 도면 보기 — DWG·DXF·STEP·PDF·사진, 치수 측정, 분해, NAS 사양서 자동', 'Open 2D/3D drawings (DWG, DXF, STEP, PDF)') : _t('회로·PCB 파일 보기 — 거버·PADS·DXF, 넷·부품 고르기, BOM 설치지점 맞추기, 3D', 'Open circuit/PCB files');
            b.textContent = (mech ? '📐 ' : '🔌 ') + vName(type);
            b.onclick = function (ev) { window.pcbViewerOpenType(type, ev); };
            span.insertBefore(b, span.querySelector('.btn-group') || null);
        });
    };

    // ───────────────────────── 🧊 3D 보기 — host 안에 three.js 화면을 만든다 ─────────────────────────
    // opts: { res(_pcbSheetToDxfLike 결과 — svg·geo·layers), bomOf(ref)→{code,desc,grp}|null, onPick(ref), onPickNet({net,ref,pin}), side('top') }
    // 위·아래 면 그림 = tracespace 실물(외곽 있는 거버) → 없으면 우리 도면에서 그 면 레이어만. 반환 { view(name), set(k,v), dispose }.
    var _three3d = null;
    var threeLib = function () {
        var C = window.BOMPLACE_3D || {}, u3 = C.three || 'https://esm.sh/three@0.170.0', uo = C.orbit || 'https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js';
        if (!_three3d) _three3d = Promise.all([import(u3), import(uo)]).then(function (m) { return { THREE: m[0], Orbit: m[1].OrbitControls }; }, function (e) { _three3d = null; throw e; });
        return _three3d;
    };
    var svgToCanvas = function (svg, maxPx) {
        return new Promise(function (ok, no) {
            var url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), im = new Image();
            im.onload = function () {
                var w = im.naturalWidth || 1000, h = im.naturalHeight || 1000, s = Math.min(1, maxPx / Math.max(w, h)) * Math.max(1, Math.min(2, maxPx / Math.max(w, h)));
                var c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w * s)); c.height = Math.max(2, Math.round(h * s));
                c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c);
            };
            im.onerror = function () { URL.revokeObjectURL(url); no(new Error('svg')); };
            im.src = url;
        });
    };
    // 그 면 그림 + 그림이 덮는 도면 좌표 범위 [x0,y0,x1,y1], mirror(아랫면 tracespace 는 좌우가 뒤집혀 나온다)
    var sideTexture = async function (res, side, real) {
        if (real && real[side]) {
            var vb = (/viewBox="([^"]+)"/.exec(real[side]) || [])[1];
            if (vb) {
                var v = vb.trim().split(/[\s,]+/).map(Number), k = (real.unit === 'in' ? 25.4 : 1) / 1000;
                return { canvas: await svgToCanvas(real[side], 3000), box: [v[0] * k, v[1] * k, (v[0] + v[2]) * k, (v[1] + v[3]) * k], mirror: side === 'bottom' };
            }
        }
        var css = '', s = side === 'top' ? 't' : 'b';
        (res.layers || []).forEach(function (l, i) { if (l.side !== s && l.role !== 'via' && !/외곽|Outline|board|판/i.test(l.name)) css += 'g[data-l="' + i + '"]{display:none}';
            else if (P3().paint && P3().paint[l.role]) css += 'g[data-l="' + i + '"]{opacity:1;fill:' + P3().paint[l.role] + ';stroke:' + P3().paint[l.role] + '}'; });
        var svg = res.svg.replace('/*LAYER-OFF*/', css).replace('<rect width="100%" height="100%" fill="#111"/>', '<rect width="100%" height="100%" fill="' + (P3().board || '#1d5a23') + '"/>');
        var g = res.geo;
        return { canvas: await svgToCanvas(svg, 3000), box: [g.minX, g.minY, g.minX + g.w, g.minY + g.h], mirror: false };
    };
    window._pcb3dMount = async function (host, opts) {
        opts = opts || {};
        var res = opts.res, M = res && res.pcb && res.pcb.model3d;
        if (!M) throw new Error(_t('판 모양을 정하지 못했습니다(외곽·동박이 없습니다)', 'No board shape (no outline/copper)'));
        var L = await threeLib(), T = L.THREE, cfg = P3(), th = opts.thick || cfg.thick || 1.6;
        if (window._pcbDimsLoad) await window._pcbDimsLoad();   // 📏 팀이 확정한 부품 치수(js/122)
        var real = null;
        if (res.pcb.stack && window._pcbRealistic) { try { real = await window._pcbRealistic(res.pcb); real.unit = res.pcb.stackUnit || 'mm'; } catch (e) { real = null; } }
        var b = M.bbox, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, span = Math.max(b[2] - b[0], b[3] - b[1], 1);
        var W = host.clientWidth || 800, H = host.clientHeight || 500;
        var renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(W, H); renderer.setClearColor(0x2b2b2b);
        host.innerHTML = ''; host.style.position = 'relative'; host.appendChild(renderer.domElement);
        var scene = new T.Scene(), camera = new T.PerspectiveCamera(35, W / H, span / 200, span * 50);
        scene.add(new T.HemisphereLight(0xffffff, 0x444444, 2.2));
        var dl = new T.DirectionalLight(0xffffff, 1.6); dl.position.set(span, -span, span * 2); scene.add(dl);
        var dl2 = new T.DirectionalLight(0xffffff, 0.6); dl2.position.set(-span, span, -span); scene.add(dl2);
        var root = new T.Group(); root.position.set(-cx, -cy, 0); scene.add(root);
        // 판
        var shp = new T.Shape(M.outline.map(function (q) { return new T.Vector2(q[0], q[1]); }));
        (M.inner || []).forEach(function (h) { shp.holes.push(new T.Path(h.map(function (q) { return new T.Vector2(q[0], q[1]); }))); });   // ⭕ 안쪽을 따낸 자리
        var bg = new T.ExtrudeGeometry(shp, { depth: th, bevelEnabled: false, curveSegments: 4 }); bg.translate(0, 0, -th / 2);
        var boardMesh = new T.Mesh(bg, [new T.MeshStandardMaterial({ color: cfg.board || '#1d5a23', roughness: 0.8 }), new T.MeshStandardMaterial({ color: cfg.edge || '#c8b78a', roughness: 0.9 })]); root.add(boardMesh);
        // 면 그림 — 판 모양 평면에 그림 좌표로 uv
        var faces = {};
        for (var si = 0; si < 2; si++) {
            var side = si ? 'bottom' : 'top';
            try {
                var tx = await sideTexture(res, side, real), tex = new T.CanvasTexture(tx.canvas);
                tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
                var fg = new T.ShapeGeometry(shp, 4), pos = fg.attributes.position, uv = new Float32Array(pos.count * 2), bx = tx.box;
                for (var vi = 0; vi < pos.count; vi++) {
                    var u = (pos.getX(vi) - bx[0]) / (bx[2] - bx[0]), v = (pos.getY(vi) - bx[1]) / (bx[3] - bx[1]);
                    uv[vi * 2] = tx.mirror ? 1 - u : u; uv[vi * 2 + 1] = v;
                }
                fg.setAttribute('uv', new T.BufferAttribute(uv, 2));
                var fm = new T.Mesh(fg, new T.MeshStandardMaterial({ map: tex, roughness: 0.7, side: si ? T.BackSide : T.FrontSide }));
                fm.position.z = si ? -th / 2 - 0.01 : th / 2 + 0.01; root.add(fm); faces[side] = fm;
            } catch (e) { /* 그림이 없으면 판 색만 */ }
        }
        // 부품 상자
        var partsG = new T.Group(); root.add(partsG);
        // 🗂 레이어 하나씩 (2026-12-16 사용자 요청 "3D 에서는 레이어 별로 볼 수 없나") — 판을 유리처럼 비치게 하고 그 레이어 그림만 판 두께 안 제 높이에 놓는다
        var vis = { parts: true, faces: true }, lay = { i: -1, on: null, ms: {}, seq: 0 }, lays = res.layers || [];
        var layZ = function (i) {
            var l = lays[i], e = 0.02; if (l.side === 't') return th / 2 + e; if (l.side === 'b') return -th / 2 - e;
            // 안쪽 동박 — PADS 는 레이어 번호 순(배선·면이 같은 번호면 같은 높이), 거버는 파일 순
            var key = function (k) { var x = lays[k], q = /\d+/.exec(x.name); return x.side ? null : /^(cu|pour)$/.test(x.role) ? (q ? +q[0] : k) : /안쪽|inner/i.test(x.name) ? 1000 + k : null; }, me2 = key(i);
            if (me2 == null) return th / 2 + e;   // 면이 없는 것(외곽·드릴·도면 틀)은 윗면에
            var ins = lays.map(function (x, k) { return key(k); }).filter(function (v, k, a) { return v != null && a.indexOf(v) === k; }).sort(function (p, q) { return p - q; });
            return th / 2 - th * (ins.indexOf(me2) + 1) / (ins.length + 1);
        };
        var showVis = function () {
            var on = !!lay.on; partsG.visible = vis.parts; Object.keys(faces).forEach(function (s) { faces[s].visible = vis.faces && !on; });
            [].concat(boardMesh.material).forEach(function (m) { if (m.transparent !== on) { m.transparent = on; m.needsUpdate = true; } m.opacity = on ? (cfg.layerBoard || 0.22) : 1; m.depthWrite = !on; });
        };
        // v: 번호 하나 · 번호 목록(여러 개 같이, 빈 목록 = 외곽만) · -1 끄기. 같은 높이의 레이어는 그림 한 장, 높이마다 판 한 장 — 바뀐 높이만 다시 굽는다
        var layer = async function (v) {
            var my = ++lay.seq, on = Array.isArray(v) ? v.slice().sort(function (p, q) { return p - q; }) : v >= 0 ? [v] : null, grp = {}, made = {};
            if (on) { if (!on.length) grp[th / 2 + 0.02] = []; on.forEach(function (i) { var z = layZ(i); (grp[z] = grp[z] || []).push(i); }); }
            var zs = Object.keys(grp), px = Math.round((cfg.layerPx || 3000) * (zs.length > 6 ? 0.6 : 1)), g = res.geo, mg = span * 0.04, bx = [b[0] - mg, b[1] - mg, b[2] + mg, b[3] + mg];   // 판 둘레만 잘라 굽는다 — 도면 틀이 크면 판이 흐려진다
            var drop = function (q) { root.remove(q); q.geometry.dispose(); q.material.map.dispose(); q.material.dispose(); };
            for (var n = 0; n < zs.length; n++) {
                var z = zs[n], ids = grp[z], key = px + ':' + ids.join(','), old = lay.ms[z]; if (old && old.userData.key === key) continue;
                var hd = /<svg [^>]*width="([\d.]+)" height="([\d.]+)" viewBox="[^"]*"/.exec(res.svg), sw = +hd[1], sh = +hd[2];
                var vx = (bx[0] - g.minX) / g.w * sw, vy = (g.minY + g.h - bx[3]) / g.h * sh, vw = (bx[2] - bx[0]) / g.w * sw, vh = (bx[3] - bx[1]) / g.h * sh, kk = px / Math.max(vw, vh), css = ids.length < 2 ? 'g[data-l]{opacity:1}' : '';
                lays.forEach(function (l, k) { css += ids.indexOf(k) >= 0 || l.role === 'outline' ? 'g[data-l="' + k + '"]{display:inline}' : 'g[data-l="' + k + '"]{display:none}'; });
                var svg = res.svg.replace('/*LAYER-OFF*/', css).replace('<rect width="100%" height="100%" fill="#111"/>', '')
                    .replace(hd[0], '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(vw * kk) + '" height="' + Math.round(vh * kk) + '" viewBox="' + [vx, vy, vw, vh].join(' ') + '"');
                var tx = new T.CanvasTexture(await svgToCanvas(svg, px)); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
                var q = made[z] = new T.Mesh(new T.PlaneGeometry(bx[2] - bx[0], bx[3] - bx[1]), new T.MeshBasicMaterial({ map: tx, transparent: true, side: T.DoubleSide, depthWrite: false }));
                q.position.set((bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2, +z); q.renderOrder = 3; q.userData = { key: key, ids: ids };
                if (gone || my !== lay.seq) { Object.keys(made).forEach(function (x) { drop(made[x]); }); return false; }   // 그 사이 다른 것을 골랐다
            }
            Object.keys(lay.ms).forEach(function (x) { if (!grp[x] || made[x]) { drop(lay.ms[x]); delete lay.ms[x]; } });
            Object.keys(made).forEach(function (x) { lay.ms[x] = made[x]; root.add(made[x]); });
            Object.keys(lay.ms).forEach(function (x) { lay.ms[x].material.opacity = zs.length > 1 ? (cfg.layerMix || 0.8) : 1; });   // 여러 층이면 밑이 비치게
            lay.on = on; lay.i = on && on.length === 1 ? on[0] : -1;
            showVis(); draw(); return true;
        };
        var gone = false, conns = 0, ghosts = [], screws = [], meshes = [], geoBox = new T.BoxGeometry(1, 1, 1), geoCyl = null, mats = {}, kinds = {};
        var connMat = function (c) { var metal = window.PCB_CONN && (c === window.PCB_CONN.color.shell || c === window.PCB_CONN.color.gold || c === (window.PCB_CONN.color.can || '#c9ced4')); return mats['c' + c] || (mats['c' + c] = new T.MeshStandardMaterial({ color: c, roughness: metal ? 0.35 : 0.65, metalness: metal ? 0.35 : 0.03 })); };
        var buildParts = function () {
        meshes.length = 0; conns = 0; ghosts = []; screws = []; Object.keys(kinds).forEach(function (x) { delete kinds[x]; });
        partsG.children.slice().forEach(function (m) { partsG.remove(m); if (m.geometry !== geoBox && m.geometry !== geoCyl) m.geometry.dispose(); });
        M.parts.forEach(function (pt) {
            var mv = opts.fixOf ? opts.fixOf(pt.ref) : null; if (mv) pt = Object.assign({}, pt, { x: mv.x, y: mv.y, pads: (pt.pads || []).map(function (q) { return [q[0] + mv.x - pt.x, q[1] + mv.y - pt.y]; }), pinC: pt.pinC ? [pt.pinC[0] + mv.x - pt.x, pt.pinC[1] + mv.y - pt.y] : null });   // 📍 사람이 다시 찍은 자리
            var bom = opts.bomOf ? opts.bomOf(pt.ref) : null, k = window._pcb3dKindOf(pt, bom), h = Math.min(k.h, Math.max(pt.guess && k.w ? k.w : pt.w, pt.d) * 1.2);   // 작은 부품이 기둥처럼 서지 않게
            var dm = window._pcbDimOf ? window._pcbDimOf(pt.guess ? pt : Object.assign({ kind3d: k.label }, pt), bom) : { src: 'est' }, mark = pt.pins === 1 && !bom, box;
            if (pt.pins === 1 && (pt.x < b[0] - 0.5 || pt.x > b[2] + 0.5 || pt.y < b[1] - 0.5 || pt.y > b[3] + 0.5)) return;   // 판 밖 기준 표시(작업 여백) — 허공에 뜬다
            // 🚫 이 보드의 BOM 이 있는데 설치지점에 없는 부품 = 안 다는 부품 → 세우지 않는다(2026-12-17 사용자 결정, 전엔 흐리게). 이름은 아래 줄 말풍선에
            if (pt.screw && !bom) { screws.push(pt.ref); return; }   // 나사 구멍은 판의 구멍으로만 — BOM 을 모르는 보드에서도
            if (opts.bomKnown && !bom && pt.pins >= 2) { ghosts.push(pt.ref); return; }
            kinds[k.label] = (kinds[k.label] || 0) + 1;
            var mat = mats[k.c] || (mats[k.c] = new T.MeshStandardMaterial({ color: k.c, roughness: 0.6, metalness: 0.05 }));
            // 🔌 커넥터는 BOM 내역(없으면 부품 이름)의 종류·핀 수·간격·방향으로 모양을 만든다(js/121)
            var spec = k.label === '커넥터' && window._pcbConnSpec ? window._pcbConnSpec(pt, bom) : null, m;
            if (spec) {
                var pl = window._pcbConnPlace(pt, spec, b, dm), shp3 = window._pcbConnShape(spec, pl), cg = window._pcbConnGeo(T, shp3, pl.dir, pt.side);
                mat = cg.colors.map(connMat);
                m = new T.Mesh(cg.geo, mat); m.position.set(pl.x, pl.y, pt.side === 'b' ? -th / 2 : th / 2); conns++;
                box = { x: pl.x, y: pl.y, sx: pl.w, sy: pl.d, rot: pl.dir[0] ? Math.PI / 2 : 0, h: pl.h, l: pl.w, w: pl.d, shape: shp3, dir: pl.dir };
            } else {
                var sx = pt.guess && k.w ? k.w : pt.w, sy = pt.guess && k.d ? k.d : pt.d;   // 풋프린트로 크기를 모르면 종류 기본 크기
                // 🛏 원통 콘덴서를 눕혀 다는 보드(실측: 외형 18.2×8.15 · 접착제) — 외형이 지름보다 훨씬 길고 폭이 지름쯤이면 높이 = 지름, 크기는 도면 외형 그대로
                if (dm.round && dm.xy === 'bom' && !pt.padsOnly && !pt.guess && Math.max(sx, sy) > dm.l * 1.4 && Math.min(sx, sy) < dm.l * 1.25) dm = Object.assign({}, dm, { l: null, round: false, can: 'lie', len: dm.src === 'fix' ? dm.l * 1.5 : dm.h, h: dm.src === 'fix' ? dm.h : dm.l, xy: 'pcb' });
                if (dm.l && !mark) { if (sx >= sy) { sx = dm.l; sy = dm.w; } else { sx = dm.w; sy = dm.l; } }   // 📏 BOM·확정 치수 — 긴 쪽은 도면의 긴 쪽으로
                if (dm.h && !mark) h = dm.h;
                // 🥫 전해 콘덴서 — BOM 에 지름이 있거나(위 can) 종류가 전해면 캔 모양으로(js/121)
                var gen = null, gdir = null, can = dm.can || (k.label === '전해 커패시터' && !mark && Math.min(sx, sy) > 2.5 ? (pt.padsOnly ? 'smd' : 'radial') : ''), capD = [0, 1];
                if (can && window._pcbCapShape) {
                    if (can === 'lie') { var lx = sx >= sy, sg = pt.pinC ? (lx ? pt.x - pt.pinC[0] : pt.y - pt.pinC[1]) : 1; sg = sg < 0 ? -1 : 1; capD = lx ? [sg, 0] : [0, sg]; }
                    else if (pt.hasRot && pt.ori) { var ao = (pt.side === 'b' ? -pt.ori : pt.ori) * Math.PI / 180; capD = [Math.round(-Math.sin(ao) * 1e6) / 1e6, Math.round(Math.cos(ao) * 1e6) / 1e6]; }
                    var cu = can === 'lie' && sx >= sy ? sy : sx, cv = can === 'lie' && sx >= sy ? sx : sy, csh = window._pcbCapShape({ type: can, dia: dm.dia, len: dm.len, th: th, pads: (pt.pads || []).map(function (q) { var ex = q[0] - pt.x, ey = q[1] - pt.y; return [ex * capD[1] - ey * capD[0], ex * capD[0] + ey * capD[1]]; }) }, cu, cv, h), cgg = window._pcbConnGeo(T, csh, capD, pt.side);
                    mat = cgg.colors.map(connMat); m = new T.Mesh(cgg.geo, mat); m.position.set(pt.x, pt.y, pt.side === 'b' ? -th / 2 : th / 2);
                    box = { x: pt.x, y: pt.y, sx: cu, sy: cv, rot: Math.atan2(-capD[0], capD[1]), h: h, l: Math.max(sx, sy), w: Math.min(sx, sy), round: can === 'radial', shape: csh, dir: capD, cap: 1 };
                } else if (!mark && !dm.round && window._pcbGenShape && (gen = (function () {   // 🧲 인덕터·크리스탈은 그 종류의 흔한 모양으로(js/138)
                    var r0 = (pt.rot || 0) * Math.PI / 180; gdir = [Math.round(-Math.sin(r0) * 1e6) / 1e6, Math.round(Math.cos(r0) * 1e6) / 1e6];
                    return window._pcbGenShape({ label: k.label, desc: bom ? bom.desc : '', name: [pt.foot, pt.val].join(' '), pads: (pt.pads || []).map(function (q) { var ex = q[0] - pt.x, ey = q[1] - pt.y; return [ex * gdir[1] - ey * gdir[0], ex * gdir[0] + ey * gdir[1]]; }) }, sx, sy, h);
                })())) {
                    var ggg = window._pcbConnGeo(T, gen.shape, gdir, pt.side); mat = ggg.colors.map(connMat); m = new T.Mesh(ggg.geo, mat); m.position.set(pt.x, pt.y, pt.side === 'b' ? -th / 2 : th / 2);
                    box = { x: pt.x, y: pt.y, sx: sx, sy: sy, rot: (pt.rot || 0) * Math.PI / 180, h: h, l: Math.max(sx, sy), w: Math.min(sx, sy), shape: gen.shape, dir: gdir, gen: gen.type };
                } else {
                m = new T.Mesh(dm.round ? (geoCyl || (geoCyl = new T.CylinderGeometry(0.5, 0.5, 1, 28).rotateX(Math.PI / 2))) : geoBox, mat);
                m.scale.set(sx, sy, h);
                box = { x: pt.x, y: pt.y, sx: sx, sy: sy, rot: (pt.rot || 0) * Math.PI / 180, h: h, l: Math.max(sx, sy), w: Math.min(sx, sy), round: !!dm.round };
                m.rotation.z = (pt.rot || 0) * Math.PI / 180;
                m.position.set(pt.x, pt.y, pt.side === 'b' ? -th / 2 - h / 2 : th / 2 + h / 2);
                }
            }
            // 🧊 등록한 3D 파일이 있으면 그 모양으로(js/124). 방향 기준은 도면의 회전각 — 같은 풋프린트면 어느 보드에서나 같다
            var ao2 = (pt.side === 'b' ? -pt.ori : pt.ori) * Math.PI / 180, adir = pt.hasRot && !pt.noRot && !(spec && spec.right) ? [Math.round(-Math.sin(ao2) * 1e6) / 1e6, Math.round(Math.cos(ao2) * 1e6) / 1e6] : spec ? box.dir : [0, 1], md3 = null, f3 = dm.fix && dm.fix.m3d ? dm.fix : null;
            var fw = pt.pw || pt.w, fd = pt.pd || pt.d;
            if (f3 && (!pt.hasRot || pt.noRot) && !spec && Math.max(fw, fd) > Math.min(fw, fd) * 1.15 && Math.max(f3.l, f3.w) > Math.min(f3.l, f3.w) * 1.1 && (f3.l > f3.w) !== (fw > fd)) adir = [1, 0];   // 거버만 있어 회전각을 모를 때 — 긴 쪽을 패드의 긴 쪽으로
            var longU = spec ? Math.abs(box.dir[0] * adir[0] + box.dir[1] * adir[1]) > 0.7 : (box.sx >= box.sy) === (Math.abs(Math.cos((box.rot || 0) - Math.atan2(-adir[0], adir[1]))) > 0.7);
            var ddx = box.x - pt.mx, ddy = box.y - pt.my, uf = pt.side === 'b' ? -1 : 1, anch = { off0: [(ddx * adir[1] - ddy * adir[0]) * uf, ddx * adir[0] + ddy * adir[1]], longU: longU };
            if (window._pcbM3dMesh && !mark && (md3 = window._pcbM3dMesh(T, dm.key, dm.fix, { x: pt.mx, y: pt.my, side: pt.side }, adir, th))) {
                if (m.geometry !== geoBox && m.geometry !== geoCyl) m.geometry.dispose();
                mat = md3.colors.map(connMat); m = new T.Mesh(md3.geo, mat); m.position.set(md3.o[0], md3.o[1], md3.o[2]); box = md3.box;
            }
            m.userData = { part: pt, kind: k, bom: bom, mat: mat, conn: spec, ghost: false, mark: mark, dim: dm, box: box, adir: adir, anch: anch };
            partsG.add(m); meshes.push(m);
        });
        };
        buildParts();
        if (window._pcbM3dLoad) {   // 등록한 3D 는 받는 대로 바꿔 세운다(판·상자를 먼저 보여 준다)
            var seenK = {}, prs = []; meshes.forEach(function (m) { var d = m.userData.dim; if (d.fix && d.fix.m3d && !seenK[d.key]) { seenK[d.key] = 1; prs.push([d.key, d.fix]); } });
            if (prs.length || window._pcbVaryFill) window._pcbM3dLoad(prs).then(function (n) { if (n && !gone && api) api.redo(); return !gone && api && window._pcbM3dRefit ? window._pcbM3dRefit(api) : null; }).then(function (r) {   // 💡 옛 방식으로 등록한 부품을 새 방식으로
                if (!r || !r.done.length || gone || !api) return; api.redo(); if (window.showToast) window.showToast('🧭 ' + _t('이미 등록한 부품 ' + r.done.length + '종의 방향을 새 방식으로 맞췄습니다 — ' + r.done.join(', ') + ' · 되돌리기 Ctrl+Z', 'Re-aligned ' + r.done.length + ' registered part(s): ' + r.done.join(', ') + ' (Ctrl+Z to undo)'), 'success', 8000);
            }).catch(function (e) { if (window._issueLog) { try { window._issueLog({ kind: 'pcb-m3d', msg: 'refit ' + ((e && e.message) || e) }); } catch (e2) { /* 무시 */ } } });
        }
        // 🖱 (2026-12-15 사용자 신고 "마우스 3D 컨트롤 방향이 어색하다") OrbitControls 는 **만들 때의** camera.up 으로 회전축을 정한다.
        //    만든 뒤에 up 을 바꾸면 그대로 Y 축으로 돌아 판이 옆으로 굴렀다 → 판의 위(Z)를 먼저 정하고 만들고, 보기마다 up 을 바꾸지 않는다.
        camera.up.set(0, 0, 1);
        var controls = new L.Orbit(camera, renderer.domElement); controls.enableDamping = false;
        if (window._orbitFree) window._orbitFree(T, controls, camera, renderer.domElement);   // 위아래로도 끝없이(js/95)
        controls.zoomToCursor = true;   // 휠 = 커서가 있는 자리로(도면 보기와 같게)
        var mostB = M.parts.length > 0 && M.parts.filter(function (p) { return p.side === 'b'; }).length > M.parts.length * 0.8;   // 부품이 거의 아랫면뿐인 보드(LED 보드)는 처음부터 부품 쪽을 보여 준다
        var fitView = function (name) {
            var d = span * 1.6;
            var dir = name === 'bottom' ? [0, -0.0005, -1] : name === 'top' ? [0, -0.0005, 1] : name === 'front' ? [0, -1, 0.35] : [0.6, -0.9, mostB ? -0.9 : 0.9];
            var n = Math.hypot(dir[0], dir[1], dir[2]);
            if (controls.upright) controls.upright();
            camera.position.set(dir[0] / n * d, dir[1] / n * d, dir[2] / n * d);
            controls.target.set(0, 0, 0); controls.update(); draw();
        };
        var raf = 0, draw = function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; if (typeof measUpd === 'function' && meas.dims.length) measUpd(); renderer.render(scene, camera); }); };
        controls.addEventListener('change', draw);
        // 이름표·고르기
        var tip = document.createElement('div');
        tip.style.cssText = 'position:absolute; pointer-events:none; background:rgba(0,0,0,.78); color:#fff; font-size:11.5px; padding:4px 7px; border-radius:6px; white-space:nowrap; display:none; z-index:2;';
        host.appendChild(tip);
        var ray = new T.Raycaster(), mv = new T.Vector2(), sel = [], hiMat = new T.MeshStandardMaterial({ color: cfg.hi || '#ff2bd6', emissive: cfg.hi || '#ff2bd6', emissiveIntensity: 0.55, roughness: 0.5 });   // 고른 부품 — 판(녹색)·패드(금)·부품(갈·회·검)에 없는 색, 그늘진 면도 밝게(2026-12-15 사용자 요청)
        var hitAt = function (ev) {
            var r = renderer.domElement.getBoundingClientRect(); mv.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
            ray.setFromCamera(mv, camera); var hs = ray.intersectObjects(partsG.visible ? meshes : [], false); return hs[0] ? hs[0].object : null;
        };
        var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
        var down = null;
        renderer.domElement.addEventListener('pointerdown', function (ev) { down = [ev.clientX, ev.clientY]; });
        renderer.domElement.addEventListener('pointermove', function (ev) {
            if (meas.on) { tip.style.display = 'none'; return; }   // 재는 중엔 부품 말풍선이 치수를 가린다
            var o = hitAt(ev), r = host.getBoundingClientRect();
            if (!o) { tip.style.display = 'none'; renderer.domElement.style.cursor = ''; return; }
            var u = o.userData;
            tip.innerHTML = '<b>' + esc(u.part.ref) + '</b> · ' + esc(u.conn ? window._pcbConnLabel(u.conn) : u.kind.label) + (u.part.val ? ' · ' + esc(u.part.val) : '') + (u.bom ? '<br>' + esc(u.bom.code) + ' ' + esc(u.bom.desc) : u.ghost ? '<br>' + _t('BOM 설치지점에 없음 — 미실장일 수 있음', 'Not in BOM — maybe not fitted') : '') + (u.part.foot ? '<br><span style="color:#bbb">' + esc(u.part.foot) + '</span>' : '')
                + (u.box && !u.mark && window.PCB_DIMS ? '<br>📏 ' + [u.box.l, u.box.w, u.box.h].map(function (v) { return Math.round(v * 100) / 100; }).join(' × ') + ' · ' + _t('높이 ', 'H ') + esc(_t(window.PCB_DIMS.src[u.dim.src].ko, window.PCB_DIMS.src[u.dim.src].en)) : '');
            tip.style.display = 'block'; tip.style.left = Math.min(r.width - 10, ev.clientX - r.left + 14) + 'px'; tip.style.top = (ev.clientY - r.top + 14) + 'px';
            renderer.domElement.style.cursor = 'pointer';
        });
        renderer.domElement.addEventListener('pointerleave', function () { tip.style.display = 'none'; });
        var netG = null, netMat = new T.MeshStandardMaterial({ color: cfg.netPart || '#7fd6e0', emissive: cfg.net || '#00e5ff', emissiveIntensity: 0.18, roughness: 0.5 });   // 🔗 고른 넷(js/127)
        var select = function (ref) {   // 번호 하나 또는 여럿
            var nr = {}; if (netG && netG.refs.length <= (cfg.netPartMax || 30)) netG.refs.forEach(function (r) { nr[r] = 1; });
            meshes.forEach(function (m) { m.material = nr[m.userData.part.ref] ? netMat : m.userData.mat; });
            var want = {}; [].concat(ref || []).forEach(function (r) { want[r] = 1; });
            sel = meshes.filter(function (m) { return want[m.userData.part.ref]; });
            sel.forEach(function (m) { m.material = hiMat; });
            draw();
            return !!sel.length;
        };
        var setNet = function (net) {   // 넷 이름('' = 풀기) → 그린 넷 또는 null
            if (net ? netG && netG.net === net : !netG) return netG;
            if (netG) { root.remove(netG.group); netG.group.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
            netG = net && window._pcbNet3d ? window._pcbNet3d(T, res, net, th, span) : null; if (netG) root.add(netG.group);
            select(sel.map(function (m) { return m.userData.part.ref; }));
            return netG;
        };
        // 📐 측정 — 직선 · X · Y · 높이(Z) · 부품(가로·세로·높이) · 간격 · 지름 · 각도 (2026-12-23 사용자 요청 "Z축·부품 측정이 안 된다 · 모든 측정이 다 되도록")
        //    판 외곽(윗면·아랫면 모서리·변) · 부품 꼭짓점·모서리 · 구멍 중심에 붙는다. 다 잰 치수는 치수선·숫자를 잡고 끌면
        //    바깥으로 옮겨지고 도면처럼 보조선 + 양쪽 화살표 + 가운데 숫자로 그린다. 치수는 여러 개 남고, 숫자를 오른쪽 클릭하면 그 치수만 지운다.
        var MODES = [['line', '직선', 'Line', '두 곳을 누르면 그 사이 직선 거리'], ['x', 'X', 'X', '두 곳의 가로(X) 거리만'], ['y', 'Y', 'Y', '두 곳의 세로(Y) 거리만'], ['z', '높이 Z', 'Height Z', '두 곳의 높이 차이 — 예: 부품 윗면 → 판 아랫면'],
            ['part', '부품', 'Part', '부품을 한 번 누르면 가로·세로·높이 — 판을 누르면 판 크기·두께'], ['gap', '간격', 'Gap', '부품 두 개(또는 부품과 판)를 누르면 위에서 본 가장 가까운 간격'],
            ['dia', '지름', 'Diameter', '구멍·둥근 모서리를 누르면 바로, 아니면 둘레 위 세 점'], ['ang', '각도', 'Angle', '① 꼭짓점 ② 한쪽 ③ 다른 쪽을 누르면 사이 각도']];
        var meas = { on: false, mode: 'line', pts: [], tgt: null, g: new T.Group(), pend: new T.Group(), dims: [], drag: null, moved: false }; scene.add(meas.g); scene.add(meas.pend);
        var MC = cfg.measColor || 0xffd43b, mMat = function () { return new T.MeshBasicMaterial({ color: MC, depthTest: false, side: T.DoubleSide }); };
        var V3 = function (x, y, z) { return new T.Vector3(x, y, z); }, AX = { x: V3(1, 0, 0), y: V3(0, 1, 0), z: V3(0, 0, 1) };
        var mScr = function (p) { var r = renderer.domElement.getBoundingClientRect(), q = p.clone().project(camera); return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height, q.z]; };
        var mPos = function (ev) { var r = renderer.domElement.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
        var mRayAt = function (x, y) { var r = renderer.domElement.getBoundingClientRect(); mv.set(x / r.width * 2 - 1, -y / r.height * 2 + 1); ray.setFromCamera(mv, camera); };
        var mRay = function (ev) { var m = mPos(ev); mRayAt(m[0], m[1]); };
        var pxAt = function (p) { return 2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(p) / Math.max(1, renderer.domElement.clientHeight); };   // 화면 1px 의 길이(mm)
        var segPx = function (m, s1, s2) { var dx = s2[0] - s1[0], dy = s2[1] - s1[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((m[0] - s1[0]) * dx + (m[1] - s1[1]) * dy) / l2)) : 0; return Math.hypot(m[0] - s1[0] - t * dx, m[1] - s1[1] - t * dy); };
        var outW = (M.outline || []).map(function (q) { return [q[0] - cx, q[1] - cy]; });   // 판 외곽(보는 자리 기준)
        var faceZ = function () { return camera.position.z >= 0 ? th / 2 : -th / 2; };
        // 부품 모서리 선분(보는 자리 좌표) — 부품마다 한 번만 센다
        var segsOf = function (o) {
            if (o.userData.meSeg) return o.userData.meSeg;
            if (o.geometry.attributes.position.count > 600000) return (o.userData.meSeg = new Float32Array(0));
            o.updateMatrixWorld(true); var g = new T.EdgesGeometry(o.geometry, 25); g.applyMatrix4(o.matrixWorld);
            var a = g.attributes.position ? g.attributes.position.array : new Float32Array(0); g.dispose(); return (o.userData.meSeg = a);
        };
        // 누른 자리의 부품(테두리 바로 바깥 6px 까지) · 판
        var mObj = function (ev) {
            var m = mPos(ev), os = (partsG.visible ? meshes : []).concat(boardMesh), h = null, h0 = null;
            [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].some(function (o, i) { mRayAt(m[0] + o[0], m[1] + o[1]); h = ray.intersectObjects(os, false)[0]; if (!i) h0 = h; return h && h.object !== boardMesh; });
            return { part: h && h.object !== boardMesh ? h : null, hit: h0 };
        };
        var mSeen = function (p, os) {   // 가려진 자리는 붙지 않는다
            var d = p.clone().sub(camera.position), l = d.length(); ray.set(camera.position, d.divideScalar(l)); var h = ray.intersectObjects(os, false)[0];
            return !h || h.distance > l - Math.max(0.02, pxAt(p) * 1.5);
        };
        // 붙을 자리 — { p, d(화면 px), k: 'corner'|'edge'(판) · 'vert'|'pedge'(부품) · 'center'(구멍) · 'free', obj }
        var measHit = function (ev) {
            var m = mPos(ev), o = mObj(ev), pm = o.part, cand = [], P0 = V3(), P1 = V3(), ps = V3(), j; mRay(ev);
            if (pm) {
                var A = segsOf(pm.object), lim = pxAt(pm.point) * 18, vb = null, vd = 12, eb = null, ed = 8;
                for (j = 0; j + 5 < A.length; j += 6) {
                    P0.set(A[j], A[j + 1], A[j + 2]); P1.set(A[j + 3], A[j + 4], A[j + 5]); ps.subVectors(P1, P0);
                    var ll = ps.lengthSq(), tt = ll ? Math.max(0, Math.min(1, (pm.point.x - P0.x) * ps.x / ll + (pm.point.y - P0.y) * ps.y / ll + (pm.point.z - P0.z) * ps.z / ll)) : 0;
                    if (ps.multiplyScalar(tt).add(P0).distanceTo(pm.point) > lim) continue;
                    [P0, P1].forEach(function (q) { if (q.distanceTo(pm.point) > lim) return; var s = mScr(q), d = Math.hypot(s[0] - m[0], s[1] - m[1]); if (d < vd && mSeen(q, [pm.object, boardMesh])) { vd = d; vb = q.clone(); } });
                    mRay(ev); ray.ray.distanceSqToSegment(P0, P1, null, ps); var s1 = mScr(ps), d1 = Math.hypot(s1[0] - m[0], s1[1] - m[1]);
                    if (d1 < ed && mSeen(ps, [pm.object, boardMesh])) { ed = d1; eb = ps.clone(); } mRay(ev);
                }
                if (vb) cand.push({ p: vb, d: vd - 2, k: 'vert', obj: pm.object });
                if (eb) cand.push({ p: eb, d: ed + 2, k: 'pedge', obj: pm.object });
            }
            // 비스듬히 보며 부품을 눌렀으면 그 뒤의 판 변에 붙지 않는다(위에서 볼 때만 부품이 가려도 잡는다)
            var zn = faceZ(), hide = pm && Math.abs(camera.getWorldDirection(V3()).z) < 0.85 ? [pm.object, boardMesh] : null, sees = function (q, z) { return z === zn && !hide ? true : mSeen(q, hide || [boardMesh]); };
            if (outW.length > 2) [zn, -zn].forEach(function (z) {   // 판 외곽 — 보이는 면은 부품이 가려도, 판 밖을 눌러도 잡힌다. 반대 면은 옆에서 보여 가려지지 않았을 때만
                var cb = null, cd = 12, eb2 = null, ed2 = 8;
                for (var j2 = 0, jn = outW.length; j2 < jn; j2++) {
                    P0.set(outW[j2][0], outW[j2][1], z); var s0 = mScr(P0), d0 = Math.hypot(s0[0] - m[0], s0[1] - m[1]);
                    if (d0 < cd && sees(P0, z)) { cd = d0; cb = P0.clone(); }
                    var q1 = outW[(j2 + 1) % jn]; P1.set(q1[0], q1[1], z); mRay(ev);
                    ray.ray.distanceSqToSegment(P0, P1, null, ps); var s2 = mScr(ps), d2 = Math.hypot(s2[0] - m[0], s2[1] - m[1]);
                    if (d2 < ed2 && sees(ps, z)) { ed2 = d2; eb2 = ps.clone(); }
                }
                if (cb) cand.push({ p: cb, d: cd - 4, k: 'corner' });   // 판 모서리는 조금 더 끌어당긴다
                if (eb2) cand.push({ p: eb2, d: ed2 + 2, k: 'edge' });
            });
            if (!pm) (M.holes || []).forEach(function (h) { P0.set(h.x - cx, h.y - cy, zn); var s = mScr(P0), d = Math.hypot(s[0] - m[0], s[1] - m[1]); if (d < 10 && h.d / 2 / pxAt(P0) >= 4) cand.push({ p: P0.clone(), d: d - 3, k: 'center' }); });
            var f = pm && o.hit && o.hit.object === pm.object ? pm : o.hit;
            if (!cand.length) return f ? { p: f.point.clone(), d: 99, k: 'free', obj: f.object } : null;
            cand.sort(function (p, q) { return p.d - q.d; }); return cand[0];
        };
        var measMark = function (p, grp, col) { var d = new T.Mesh(new T.SphereGeometry(span * 0.0035, 12, 8), new T.MeshBasicMaterial({ color: col || MC, depthTest: false })); d.position.copy(p); d.scale.setScalar(Math.min(1, pxAt(p) * 4 / (span * 0.0035))); d.renderOrder = 9; (grp || meas.g).add(d); return d; };
        var freeGrp = function (g) { g.children.slice().forEach(function (c) { g.remove(c); if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }); };
        var mLine = function (g, pts, col, dash) { var l = new T.Line(new T.BufferGeometry().setFromPoints(pts), dash ? new T.LineDashedMaterial({ color: col || MC, depthTest: false, dashSize: span * 0.006, gapSize: span * 0.004 }) : new T.LineBasicMaterial({ color: col || MC, depthTest: false })); if (dash) l.computeLineDistances(); l.renderOrder = 9; g.add(l); return l; };
        var hovG = new T.Group(); scene.add(hovG);
        var dimDrop = function (dm) { var i = meas.dims.indexOf(dm); if (i >= 0) meas.dims.splice(i, 1); freeGrp(dm.g); meas.g.remove(dm.g); if (dm.lab.parentNode) dm.lab.parentNode.removeChild(dm.lab); };
        var measReset = function () { meas.pts = []; meas.tgt = null; freeGrp(meas.pend); freeGrp(hovG); };
        var measClear = function () { measReset(); meas.dims.slice().forEach(dimDrop); freeGrp(meas.g); };
        var fmtN = function (v) { return (Math.round(v * 100) / 100).toFixed(2).replace(/\.?0+$/, ''); }, fmtMm = function (v) { return fmtN(v) + ' mm'; };
        var arrow = function (dm, tip, into, pp, al) { var base = tip.clone().addScaledVector(into, al), aw = al * 0.32, me = new T.Mesh(new T.BufferGeometry().setFromPoints([tip, base.clone().addScaledVector(pp, aw), base.clone().addScaledVector(pp, -aw)]), mMat()); me.renderOrder = 10; dm.g.add(me); };
        var sideOf = function (un, at) { var pp = V3().crossVectors(un, camera.position.clone().sub(at).normalize()); if (pp.lengthSq() < 1e-9) pp.set(-un.y, un.x, 0); if (pp.lengthSq() < 1e-9) pp.set(1, 0, 0); return pp.normalize(); };
        // 숫자 — 선을 따라 돌려 놓고, 선이 숫자보다 짧으면 선 옆으로 비킨다
        var labPut = function (dm, s1, s2, sm, txt, out) {   // out = 치수를 뺀 방향(화면) — 짧은 치수의 숫자는 그쪽으로 눕혀 비킨다
            var ln = Math.hypot(s2[0] - s1[0], s2[1] - s1[1]), ang = ln < 3 ? 0 : Math.atan2(s2[1] - s1[1], s2[0] - s1[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
            var lab = dm.lab; if (lab.textContent !== txt) { lab.textContent = txt; dm.lw = 0; } lab.style.display = sm[2] > 1 ? 'none' : 'block'; if (!dm.lw) dm.lw = lab.offsetWidth || 60;
            var X = sm[0], Y = sm[1];
            if (ln < dm.lw + 26 && !dm.c) {
                var ox = out ? out[0] : 0, oy = out ? out[1] : 0, ol = Math.hypot(ox, oy); if (ol < 4) { ox = ln < 3 ? 0 : (s2[1] - s1[1]) / ln; oy = ln < 3 ? -1 : -(s2[0] - s1[0]) / ln; if (oy > 0.01) { ox = -ox; oy = -oy; } ol = 1; }
                ox /= ol; oy /= ol; var k = Math.abs(ox) * dm.lw / 2 + Math.abs(oy) * 10 + 6; X += ox * k; Y += oy * k; ang = 0;
            }
            lab.style.left = X + 'px'; lab.style.top = Y + 'px'; lab.style.transform = 'translate(-50%,-50%) rotate(' + ang.toFixed(1) + 'deg)';
            dm.s1 = s1; dm.s2 = s2;
        };
        // 치수 한 개의 모양 — 보조선(점 → 치수선 조금 너머) · 치수선 · 양 끝 화살표(보조선을 향해 바깥쪽) · 숫자
        //   직선 {a, b, off, ax?(있으면 그 축 방향 길이만)} · 지름 {c, r, n, dir, R} · 각도 {o, u, w, lu, lw2, R}
        var dimDraw = function (dm) {
            freeGrp(dm.g);
            if (dm.t === 'dia') {
                var e = sideOf(dm.n, dm.c), f = V3().crossVectors(dm.n, dm.dir).normalize(), pts = [], pc = pxAt(dm.c), lo = Math.max(dm.R, dm.r), rpx = dm.r / pc, k;
                for (k = 0; k <= 64; k++) pts.push(dm.c.clone().addScaledVector(dm.dir, dm.r * Math.cos(k / 32 * Math.PI)).addScaledVector(f, dm.r * Math.sin(k / 32 * Math.PI))); mLine(dm.g, pts);
                var r1 = dm.c.clone().addScaledVector(dm.dir, dm.r), r2 = dm.c.clone().addScaledVector(dm.dir, -dm.r), end = dm.c.clone().addScaledVector(dm.dir, lo), sml = rpx < 16, back = dm.dir.clone().negate(), al0 = sml ? pc * 10 : pc * 11;
                mLine(dm.g, [sml ? r2.clone().addScaledVector(back, pc * 16) : r2, end]); arrow(dm, r1, sml ? dm.dir : back, f, al0); arrow(dm, r2, sml ? back : dm.dir, f, al0);
                labPut(dm, mScr(r2), mScr(end), mScr(end), 'Ø ' + fmtMm(dm.r * 2)); return;
            }
            if (dm.t === 'ang') {
                var th0 = Math.acos(Math.max(-1, Math.min(1, dm.u.dot(dm.w)))), pw = V3().copy(dm.w).addScaledVector(dm.u, -dm.u.dot(dm.w)); if (pw.lengthSq() < 1e-12) pw.crossVectors(Math.abs(dm.u.z) < 0.9 ? AX.z : AX.x, dm.u); pw.normalize();
                var at = function (q) { return dm.o.clone().addScaledVector(dm.u, dm.R * Math.cos(q)).addScaledVector(pw, dm.R * Math.sin(q)); }, tan = function (q) { return dm.u.clone().multiplyScalar(-Math.sin(q)).addScaledVector(pw, Math.cos(q)); }, ap = [], po = pxAt(dm.o), al1 = Math.min(po * 11, dm.R * th0 / 3);
                for (var q = 0; q <= 40; q++) ap.push(at(th0 * q / 40)); mLine(dm.g, ap);
                mLine(dm.g, [dm.o, dm.o.clone().addScaledVector(dm.u, Math.max(dm.lu, dm.R + po * 6))]); mLine(dm.g, [dm.o, dm.o.clone().addScaledVector(dm.w, Math.max(dm.lw2, dm.R + po * 6))]);
                arrow(dm, at(0), tan(0), dm.u, al1); arrow(dm, at(th0), tan(th0).negate(), dm.w, al1);
                var ms = mScr(at(th0 / 2)); labPut(dm, mScr(at(0)), mScr(at(th0)), ms, fmtN(th0 * 180 / Math.PI) + '°'); return;
            }
            var d = dm.b.clone().sub(dm.a), un = dm.ax ? dm.ax.clone() : d.clone().normalize(), L0 = d.dot(un), L = Math.abs(L0); if (L < 1e-9) { dm.lab.style.display = 'none'; return; } if (L0 < 0) un.negate();
            var e1 = dm.a.clone().add(dm.off), e2 = e1.clone().addScaledVector(un, L), mid = e1.clone().add(e2).multiplyScalar(0.5), px = pxAt(mid);
            [[dm.a, e1], [dm.b, e2]].forEach(function (x) { var v = x[1].clone().sub(x[0]), ol = v.length(); if (ol < px * 2) return; v.divideScalar(ol); mLine(dm.g, [x[0].clone().addScaledVector(v, Math.min(px * 3, ol * 0.2)), x[1].clone().addScaledVector(v, px * 6)]); });
            mLine(dm.g, [e1, e2]);
            var pp = sideOf(un, mid), al = Math.min(px * 11, L / 3); arrow(dm, e1, un, pp, al); arrow(dm, e2, un.clone().negate(), pp, al);
            var m0 = mScr(mid.clone().sub(dm.off)), m1 = mScr(mid); labPut(dm, mScr(e1), mScr(e2), m1, (dm.pre || '') + fmtMm(L), [m1[0] - m0[0], m1[1] - m0[1]]);
        };
        var measUpd = function () { meas.dims.forEach(dimDraw); };   // 확대·회전하면 화살표·숫자 자리를 다시(화면 크기 기준)
        var dimAdd = function (dm) {
            dm.off = dm.off || V3(); dm.g = new T.Group(); dm.lab = document.createElement('div'); meas.g.add(dm.g);
            dm.lab.style.cssText = 'position:absolute; z-index:3; background:rgba(30,30,30,.82); color:#' + ('000000' + MC.toString(16)).slice(-6) + '; font-family:inherit; font-size:12px; font-weight:600; line-height:1.2; padding:2px 6px; border-radius:4px; white-space:nowrap; cursor:move; user-select:none; transform-origin:50% 50%;';
            dm.lab.title = _t('끌면 치수선이 바깥으로 옮겨집니다 · 오른쪽 클릭 = 이 치수 지우기', 'Drag to offset · right-click to delete');
            dm.lab.addEventListener('pointerdown', function (ev) { if (ev.button === 0) { ev.preventDefault(); ev.stopPropagation(); dragStart(dm, ev); } });
            dm.lab.addEventListener('contextmenu', function (ev) { ev.preventDefault(); ev.stopPropagation(); dimDrop(dm); draw(); });
            host.appendChild(dm.lab); meas.dims.push(dm); dimDraw(dm); return dm;
        };
        // 끌기 — 치수선을 품은 면(판과 나란한 치수면 판 면, 아니면 화면을 보는 면) 위에서, 치수선에 수직인 만큼만 옮긴다
        var dragPlane = function (dm) {
            if (dm.t) { var nn = dm.t === 'dia' ? dm.n.clone() : V3().crossVectors(dm.u, dm.w); if (nn.lengthSq() < 1e-9) nn.copy(camera.position).sub(dm.o); return { pl: new T.Plane().setFromNormalAndCoplanarPoint(nn.normalize(), dm.c || dm.o) }; }
            var un = dm.ax ? dm.ax.clone() : dm.b.clone().sub(dm.a).normalize(), vd = camera.getWorldDirection(V3()), n;
            if (Math.abs(un.z) < 0.2 && Math.abs(vd.z) > 0.25) n = V3(0, 0, 1).addScaledVector(un, -un.z);
            else n = vd.clone().addScaledVector(un, -vd.dot(un));
            if (n.lengthSq() < 1e-9) n = V3(0, 0, 1);
            return { un: un, pl: new T.Plane().setFromNormalAndCoplanarPoint(n.normalize(), dm.a.clone().add(dm.off)) };
        };
        var dragMove = function (ev) {
            var d = meas.drag; if (!d || (!meas.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 3)) return; /* 거의 안 움직였으면 누름 */ mRay(ev); var P = V3(), dm = d.dm; if (!ray.ray.intersectPlane(d.pl, P)) return;
            if (dm.t === 'dia') { P.sub(dm.c); var l = P.length(); if (l > 1e-6) { dm.dir = P.divideScalar(l); dm.R = l; } }
            else if (dm.t === 'ang') dm.R = Math.max(pxAt(dm.o) * 12, P.distanceTo(dm.o));
            else { var w = P.sub(dm.a).sub(d.grab); dm.off.copy(w.addScaledVector(d.un, -w.dot(d.un))); }
            meas.moved = true; dimDraw(dm); draw();
        };
        var dragEnd = function () { if (!meas.drag) return; meas.drag = null; setTimeout(function () { meas.moved = false; }, 0); controls.enabled = true; window.removeEventListener('pointermove', dragMove); window.removeEventListener('pointerup', dragEnd); renderer.domElement.style.cursor = ''; };
        var dragStart = function (dm, ev) {
            var pl = dragPlane(dm), g0 = null; mRay(ev);
            if (!dm.t) { var P = V3(); if (!ray.ray.intersectPlane(pl.pl, P)) P.copy(dm.a).add(dm.off); g0 = P.sub(dm.a).sub(dm.off); g0.addScaledVector(pl.un, -g0.dot(pl.un)); }   // 잡은 자리와 치수선 사이 — 끌 때 튀지 않게
            meas.drag = { dm: dm, pl: pl.pl, un: pl.un, grab: g0, x: ev.clientX, y: ev.clientY }; meas.moved = false; controls.enabled = false;
            window.addEventListener('pointermove', dragMove); window.addEventListener('pointerup', dragEnd);
        };
        // 판 위에서 치수선 가까이(화면 7px)를 누르면 그 치수를 끈다 — 돌리기보다 먼저 받는다. 점을 찍는 중에는 점이 먼저
        var dimNear = function (m) { var hit = null, hd = 7; if (meas.pts.length) return null; meas.dims.forEach(function (dm) { if (!dm.s1) return; var d = segPx(m, dm.s1, dm.s2); if (d < hd) { hd = d; hit = dm; } }); return hit; };
        host.addEventListener('pointerdown', function (ev) {
            if (!meas.on || ev.button !== 0 || ev.target !== renderer.domElement) return;
            var hit = dimNear(mPos(ev)); if (hit) { ev.preventDefault(); dragStart(hit, ev); }
        }, true);
        var say = function (text, x) { var s = mBar.querySelector('[data-meas-say]'); if (s) { s.textContent = text; s.title = text; } if (opts.onMeasure) opts.onMeasure(Object.assign({ text: text }, x || {})); };
        var modeOf = function (k) { return MODES.filter(function (q) { return q[0] === k; })[0]; };
        var measHint = function () {
            var n = meas.pts.length, m = meas.mode, en = { line: 'Click two points', x: 'Click two points (X only)', y: 'Click two points (Y only)', z: 'Click two points (height only)', part: 'Click a part (or the board)', gap: 'Click two parts, or a part and the board', dia: 'Click a hole or a round edge, or three points on a circle', ang: 'Click the vertex, then a point on each arm' };
            return _t(n || meas.tgt ? { dia: '둘레 위 점을 더 누르세요 (' + n + '/3)', ang: n === 1 ? '한쪽 팔 위의 점을 누르세요' : '다른 쪽 팔 위의 점을 누르세요', gap: '다른 부품이나 판을 누르세요' }[m] || '두 번째 점을 누르세요' : modeOf(m)[3], en[m]) + _t(' · 치수는 끌면 바깥으로 · 숫자 오른쪽 클릭 = 지우기', ' · drag a dimension outward · right-click its value to delete');
        };
        // 부품(또는 판)의 실제 크기 — 모양의 꼭짓점을 부품 방향으로 재서
        var ptsOf = function (o) { if (o.userData.mePts) return o.userData.mePts; o.updateMatrixWorld(true); var pa = o.geometry.attributes.position, v = V3(), a = new Float32Array(pa.count * 3); for (var i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; } return (o.userData.mePts = a); };
        var boxOf = function (o) {
            var u = o.userData, a = ptsOf(o), best = null;
            [0, u.adir ? Math.atan2(-u.adir[0], u.adir[1]) : 0, (u.box && u.box.rot) || 0].forEach(function (r) {
                var c = Math.cos(r), s = Math.sin(r), b = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
                for (var i = 0; i < a.length; i += 3) { var p = a[i] * c + a[i + 1] * s, q = a[i + 1] * c - a[i] * s, z = a[i + 2]; if (p < b[0]) b[0] = p; if (p > b[1]) b[1] = p; if (q < b[2]) b[2] = q; if (q > b[3]) b[3] = q; if (z < b[4]) b[4] = z; if (z > b[5]) b[5] = z; }
                var ar = (b[1] - b[0]) * (b[3] - b[2]); if (!best || ar < best.ar * 0.999) best = { ar: ar, b: b, c: c, s: s };
            });
            best.at = function (p, q, z) { return V3(p * best.c - q * best.s, p * best.s + q * best.c, z); }; return best;
        };
        var partDims = function (o) {
            var brd = o === boardMesh, B = boxOf(o), b = B.b, u = o.userData, bot = !brd && u.part.side === 'b', zs = bot ? -th / 2 : th / 2, zt = brd ? -th / 2 : bot ? b[4] : b[5];
            var ctr = B.at((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, zs), gap = pxAt(ctr) * 26, est = !brd && u.dim && u.dim.src === 'est', sc = function (p, q) { return mScr(B.at(p, q, zs)); };
            var L = b[1] - b[0], W2 = b[3] - b[2], H2 = Math.abs(zt - zs);
            // 가로는 화면 아래쪽 변, 세로는 오른쪽 변, 높이는 남은 왼쪽 모서리 — 서로 겹치지 않게
            var lowV = sc((b[0] + b[1]) / 2, b[2])[1] >= sc((b[0] + b[1]) / 2, b[3])[1] ? 0 : 1, rgtU = sc(b[0], (b[2] + b[3]) / 2)[0] >= sc(b[1], (b[2] + b[3]) / 2)[0] ? 0 : 1;
            var vv = b[2 + lowV], uu = b[rgtU], uo = b[1 - rgtU], du = B.at(rgtU ? 1 : -1, 0, 0), dv = B.at(0, lowV ? 1 : -1, 0);
            var r = [dimAdd({ a: B.at(b[0], vv, zs), b: B.at(b[1], vv, zs), off: dv.clone().multiplyScalar(gap), pre: est ? '≈' : '' }), dimAdd({ a: B.at(uu, b[2], zs), b: B.at(uu, b[3], zs), off: du.clone().multiplyScalar(gap), pre: est ? '≈' : '' })];
            if (H2 > 1e-6) r.push(dimAdd({ a: B.at(uo, vv, zs), b: B.at(uo, vv, zt), ax: AX.z, off: du.clone().multiplyScalar(-gap), pre: (brd ? 'T ' : 'H ') + (est ? '≈' : '') }));
            var sr = !brd && u.dim && ((window.PCB_DIMS || {}).src || {})[u.dim.src], under = brd ? 0 : bot ? b[5] - th / 2 : -th / 2 - b[4];
            say(brd ? _t('판 ', 'Board ') + fmtN(L) + ' × ' + fmtN(W2) + ' × ' + _t('두께 ', 't ') + fmtMm(th)
                : u.part.ref + ' · ' + fmtN(L) + ' × ' + fmtN(W2) + ' × ' + _t('높이 ', 'H ') + fmtMm(H2) + ' · ' + _t('판 두께까지 ', 'incl. board ') + fmtMm(H2 + th) + (under > 0.05 ? _t(' · 반대 면으로 ', ' · below board ') + fmtMm(under) : '') + (sr ? ' · ' + _t('치수 출처: ' + sr.ko + (est ? ' — 실제와 다를 수 있음' : ''), 'source: ' + sr.en) : ''), { part: brd ? 'BOARD' : u.part.ref, l: L, w: W2, h: H2 });
            return r;
        };
        // 간격 — 위에서 본 테두리(볼록 껍질)끼리 가장 가까운 두 점
        var hullOf = function (o) {
            if (o === boardMesh) return outW; if (o.userData.meHull) return o.userData.meHull;
            var a = ptsOf(o), p = [], H3 = []; for (var i = 0; i < a.length; i += 3) p.push([a[i], a[i + 1]]); p.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
            var cr = function (o1, x, y) { return (x[0] - o1[0]) * (y[1] - o1[1]) - (x[1] - o1[1]) * (y[0] - o1[0]); };
            [p, p.slice().reverse()].forEach(function (ps) { var h = []; ps.forEach(function (q) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop(); h.push(q); }); h.pop(); H3 = H3.concat(h); });
            return (o.userData.meHull = H3);
        };
        var near2 = function (A, B2, same) {   // → { d, p, q }. 겹치면 d = 0
            var best = { d: 1e9 }, inP = function (q, P) { var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > q[1]) !== (P[j][1] > q[1]) && q[0] < (P[j][0] - P[i][0]) * (q[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
            var ps = function (q, a, b2, sw) { var dx = b2[0] - a[0], dy = b2[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2)) : 0, f = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(q[0] - f[0], q[1] - f[1]); if (d < best.d) best = { d: d, p: sw ? f : q, q: sw ? q : f }; };
            var o2 = function (a, b2, c) { return (b2[0] - a[0]) * (c[1] - a[1]) - (b2[1] - a[1]) * (c[0] - a[0]); }, X = false;
            for (var i = 0; i < A.length && !X; i++) for (var j = 0; j < B2.length; j++) { var a = A[i], a2 = A[(i + 1) % A.length], c = B2[j], c2 = B2[(j + 1) % B2.length]; if (o2(a, a2, c) * o2(a, a2, c2) < 0 && o2(c, c2, a) * o2(c, c2, a2) < 0) { X = true; break; } ps(a, c, c2, false); ps(c, a, a2, true); }
            if (X || (same && (inP(A[0], B2) || inP(B2[0], A))) || (!same && !inP(A[0], B2))) return { d: 0, over: true };
            return best;
        };
        var nameOf = function (o) { return o === boardMesh ? _t('판 외곽', 'board edge') : o.userData.part.ref; };
        var ringDraw = function (g, o, col) { var h = hullOf(o), b = o === boardMesh ? [0, 0, 0, 0, faceZ()] : boxOf(o).b; (o === boardMesh ? [b[4]] : [b[4], b[5]]).forEach(function (z) { mLine(g, h.concat([h[0]]).map(function (q) { return V3(q[0], q[1], z); }), col); }); };
        var gapTgt = function (ev) { var o = mObj(ev); if (o.part) return o.part.object; if (o.hit) return boardMesh; var h = measHit(ev); return h && /corner|edge/.test(h.k) ? boardMesh : null; };
        // 지름 — 판 구멍 → 부품의 둥근 모서리(js/137 의 원 찾기) → 없으면 세 점
        var circAt = function (ev) {
            var m = mPos(ev), zn = faceZ(), o = mObj(ev), best = null, bd = 6;
            if (!o.part) (M.holes || []).forEach(function (h) { var c = V3(h.x - cx, h.y - cy, zn), s = mScr(c), d = Math.hypot(s[0] - m[0], s[1] - m[1]) - h.d / 2 / pxAt(c); if (d < bd) { bd = d; best = { c: c, r: h.d / 2, n: AX.z.clone() }; } });
            if (best || !o.part || !window._b3t || !window._b3t.edgeOf) return best;
            var h2 = measHit(ev), ob = o.part.object; if (!h2 || !/vert|pedge/.test(h2.k)) return null;
            var E = ob.userData.meMap || (ob.userData.meMap = window._b3t.edgeMap(segsOf(ob), 1e-3)), bi = -1, b1 = 1e9, a = V3(), b2 = V3(), q = V3();
            E.segs.forEach(function (s, i) { a.fromArray(E.pts[s[0]]); b2.fromArray(E.pts[s[1]]); new T.Line3(a, b2).closestPointToPoint(h2.p, true, q); var d = q.distanceTo(h2.p); if (d < b1 - 1e-9) { b1 = d; bi = i; } });
            var f = bi >= 0 && b1 < 0.05 ? window._b3t.edgeOf(E, bi) : null; return f && f.k === 'arc' ? { c: V3().fromArray(f.c), r: f.r, n: V3().fromArray(f.n) } : null;
        };
        var diaAdd = function (c) { var d = V3(1, 1, 0).addScaledVector(c.n, -(c.n.x + c.n.y)); if (d.lengthSq() < 0.01) d.set(1, 0, 0); dimAdd({ t: 'dia', c: c.c, r: c.r, n: c.n, dir: d.normalize(), R: c.r + pxAt(c.c) * 34 }); say('Ø ' + fmtMm(c.r * 2) + ' · R ' + fmtMm(c.r) + ' · ' + _t('둘레 ', 'circumference ') + fmtMm(2 * Math.PI * c.r), { dia: c.r * 2 }); };
        var circ3p = function (p) { var u = p[1].clone().sub(p[0]), w = p[2].clone().sub(p[0]), n = V3().crossVectors(u, w), n2 = n.lengthSq(); if (n2 < 1e-9) return null; var o = V3().crossVectors(n, u).multiplyScalar(w.lengthSq()).add(V3().crossVectors(w, n).multiplyScalar(u.lengthSq())).multiplyScalar(1 / (2 * n2)); return { c: p[0].clone().add(o), r: o.length(), n: n.normalize() }; };
        var measClick = function (ev) {
            if (meas.moved) { meas.moved = false; return; }   // 방금 끈 것은 누름이 아니다
            var md = meas.mode, o; freeGrp(hovG);
            if (md === 'part') { o = mObj(ev); if (o.part || o.hit) partDims((o.part || o.hit).object); draw(); return; }
            if (md === 'gap') {
                o = gapTgt(ev); if (!o) return;
                if (!meas.tgt) { meas.tgt = o; ringDraw(meas.pend, o); say(nameOf(o) + ' → ' + measHint()); draw(); return; }
                var A = meas.tgt; if (A === o) { measReset(); say(measHint()); draw(); return; } if (A === boardMesh) { A = o; o = boardMesh; }
                var g = near2(hullOf(A), hullOf(o), o !== boardMesh), zz = A.userData.part.side === 'b' ? -th / 2 : th / 2, t2 = nameOf(A) + ' – ' + nameOf(o) + ' · '; measReset();
                if (g.over) say(t2 + (o === boardMesh ? _t('판 밖으로 나와 있습니다', 'extends past the board edge') : _t('위에서 보면 겹칩니다', 'overlap in top view')), { gap: 0 });
                else { dimAdd({ a: V3(g.p[0], g.p[1], zz), b: V3(g.q[0], g.q[1], zz) }); say(t2 + _t('간격 ', 'gap ') + fmtMm(g.d) + _t(' (위에서 본 거리)', ' (top view)'), { gap: g.d }); }
                draw(); return;
            }
            if (md === 'dia' && !meas.pts.length) { var c = circAt(ev); if (c) { diaAdd(c); draw(); return; } }
            var h = measHit(ev); if (!h) return; meas.pts.push(h.p); measMark(h.p, meas.pend);
            var P = meas.pts, a = P[0], b1 = P[1]; if (P.length < (md === 'dia' || md === 'ang' ? 3 : 2)) { say(measHint()); draw(); return; }
            measReset();
            if (md === 'dia') { var c3 = circ3p(P); if (c3) diaAdd(c3); else say(_t('세 점이 한 줄에 있어 원을 못 그립니다', 'Points are collinear')); draw(); return; }
            if (md === 'ang') {
                var u = b1.clone().sub(a), w = P[2].clone().sub(a), lu = u.length(), lw = w.length(); if (lu < 1e-6 || lw < 1e-6) { say(measHint()); draw(); return; }
                u.divideScalar(lu); w.divideScalar(lw); dimAdd({ t: 'ang', o: a, u: u, w: w, lu: lu, lw2: lw, R: Math.min(lu, lw) * 0.6 }); var dg = Math.acos(Math.max(-1, Math.min(1, u.dot(w)))) * 180 / Math.PI;
                say(_t('각도 ', 'Angle ') + fmtN(dg) + '° · ' + _t('보각 ', 'suppl. ') + fmtN(180 - dg) + '°', { deg: dg }); draw(); return;
            }
            var D3 = b1.clone().sub(a), r = { d: D3.length(), dx: Math.abs(D3.x), dy: Math.abs(D3.y), dz: Math.abs(D3.z) }, ax = AX[md];
            if (r.d < 1e-6) { say(measHint()); draw(); return; }
            var tx = fmtMm(r.d) + ' · X ' + fmtN(r.dx) + ' · Y ' + fmtN(r.dy) + ' · ' + _t('높이차 ', 'Z ') + fmtN(r.dz);
            if (ax && Math.abs(D3.dot(ax)) < 0.005) { say(_t('두 점의 ' + { x: 'X', y: 'Y', z: '높이' }[md] + '가 같습니다(0 mm) · ', 'No difference on this axis · ') + tx, r); draw(); return; }
            dimAdd({ a: a, b: b1, ax: ax ? ax.clone() : null, pre: ax ? { x: 'X ', y: 'Y ', z: 'H ' }[md] : '' }); say((ax ? { x: 'X ', y: 'Y ', z: _t('높이 ', 'Height ') }[md] + fmtMm(Math.abs(D3.dot(ax))) + ' · ' + _t('직선 ', 'line ') : '') + tx, r); draw();
        };
        // 재는 종류·안내·결과 — 3D 화면을 가리지 않게 위쪽 한 줄(js/94 의 #bp-3d-meas), 없으면 화면 안에
        var mBar = opts.measBar || host.appendChild(document.createElement('div')); mBar.style.cssText = (opts.measBar ? '' : 'position:absolute; left:0; top:0; right:0; z-index:4; background:#2b2b2b; ') + 'display:none; flex-wrap:wrap; gap:4px; align-items:center; padding:0 8px 6px; font-size:12px;';
        var barDraw = function () {
            mBar.style.display = meas.on ? 'flex' : 'none';
            mBar.innerHTML = MODES.map(function (q) { return '<button data-meas="' + q[0] + '" title="' + _t(q[3], q[2]) + '" style="' + (window._uiPillStyle ? window._uiPillStyle(meas.mode === q[0]) : '') + '">' + _t(q[1], q[2]) + '</button>'; }).join('') + '<button data-meas="clear" title="' + _t('잰 치수 모두 지우기', 'Clear all') + '" style="' + (window._uiPillStyle ? window._uiPillStyle(false) : '') + '">✕ ' + _t('모두 지우기', 'Clear') + '</button><span data-meas-say style="flex:1 1 100%; height:31px; line-height:15.5px; overflow:hidden; color:#ffd43b;"></span>';
        };
        mBar.onclick = (function (ev) {
            var b2 = ev.target.closest('[data-meas]'), k = b2 && b2.getAttribute('data-meas'); if (!k) return; ev.stopPropagation();
            if (k === 'clear') measClear(); else { meas.mode = k; measReset(); } barDraw(); say(measHint()); draw();
        });
        var measEsc = function (ev) {   // Esc = 찍던 점만 취소(찍던 것이 없으면 원래대로)
            if (gone) { document.removeEventListener('keydown', measEsc, true); return; }
            if (ev.key !== 'Escape' || !meas.on || !(meas.pts.length || meas.tgt)) return; ev.preventDefault(); ev.stopImmediatePropagation(); measReset(); say(measHint()); draw();
        };
        document.addEventListener('keydown', measEsc, true);
        var measSet = function (on) { meas.on = on; measClear(); barDraw(); renderer.domElement.style.cursor = ''; if (on) say(measHint()); draw(); };
        // 붙을 자리 미리 보기 — 판 모서리 = 주황 · 판 변·부품 모서리 = 하늘 · 부품 꼭짓점 = 노랑 · 구멍 중심 = 연두. 화면 한 장에 한 번만 센다
        var hovEv = null, hovRaf = 0, hovRun = function () {
            hovRaf = 0; var ev = hovEv; if (gone || !meas.on || meas.drag || !ev) return;
            freeGrp(hovG); var nr = dimNear(mPos(ev)), md = meas.mode; renderer.domElement.style.cursor = nr ? 'move' : 'crosshair';
            if (!nr) {
                if (md === 'part' || md === 'gap') { var o = md === 'gap' ? gapTgt(ev) : mObj(ev); if (md === 'part') o = (o.part || o.hit || {}).object; if (o) ringDraw(hovG, o, 0x4dd2ff); }
                else {
                    var c = md === 'dia' && !meas.pts.length ? circAt(ev) : null;
                    if (c) { var e1 = V3().crossVectors(c.n, Math.abs(c.n.x) < 0.9 ? AX.x : AX.y).normalize(), e2 = V3().crossVectors(c.n, e1), ps = []; for (var i = 0; i <= 48; i++) ps.push(c.c.clone().addScaledVector(e1, c.r * Math.cos(i / 24 * Math.PI)).addScaledVector(e2, c.r * Math.sin(i / 24 * Math.PI))); mLine(hovG, ps, 0x69db7c); }
                    else { var h = measHit(ev); if (h && h.k !== 'free') measMark(h.p, hovG, { corner: 0xff8c1a, edge: 0x4dd2ff, pedge: 0x4dd2ff, center: 0x69db7c }[h.k] || MC); if (h && meas.pts.length) mLine(hovG, [meas.pts[md === 'ang' ? 0 : meas.pts.length - 1], h.p], MC, true); }
                }
            }
            draw();
        };
        renderer.domElement.addEventListener('pointermove', function (ev) { if (!meas.on || meas.drag || ev.buttons) return; hovEv = { clientX: ev.clientX, clientY: ev.clientY }; if (!hovRaf) hovRaf = requestAnimationFrame(hovRun); });
        renderer.domElement.addEventListener('pointerleave', function () { hovEv = null; if (hovG.children.length) { freeGrp(hovG); draw(); } });
        renderer.domElement.addEventListener('click', function (ev) {
            if (down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 4) return;   // 돌리기 끝은 고르기 아님
            if (meas.on) { measClick(ev); return; }
            var o = hitAt(ev);
            if (!o) {   // 🔗 부품이 아닌 판 위 — 그 자리 배선·패드의 넷
                if (!opts.onPickNet || !window._pcbNetAt3d) return;
                var bh = ray.intersectObject(boardMesh, false)[0]; if (!bh) return;
                if (lay.on) {   // 레이어만 볼 때 — 보이는 레이어에서만, 눈에 가까운 높이부터
                    if (!window._pcbPick) return;
                    ray.intersectObjects(Object.keys(lay.ms).map(function (k) { return lay.ms[k]; }), false).some(function (lh) {
                        var offL = {}, ids = lh.object.userData.ids; lays.forEach(function (l, k) { if (ids.indexOf(k) < 0) offL[k] = 1; });
                        var lt = 8 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(lh.point) / Math.max(1, renderer.domElement.clientHeight), ln2 = window._pcbPick(res.pcb, lh.point.x + cx, lh.point.y + cy, lt, offL);
                        if (ln2 && ln2.net) { opts.onPickNet(ln2); return true; }
                    }); return;
                }
                var zl = bh.point.z, sd = zl > th / 2 - 0.05 ? 't' : zl < -th / 2 + 0.05 ? 'b' : ''; if (!sd) return;   // 판 옆면
                var tol = 4 * 2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(bh.point) / Math.max(1, renderer.domElement.clientHeight);
                var nh = window._pcbNetAt3d(res, bh.point.x + cx, bh.point.y + cy, sd, tol); if (nh) opts.onPickNet(nh);
                return;
            }
            select(o.userData.part.ref);
            if (opts.onPick) opts.onPick(o.userData.part.ref);
        });
        var ro = window.ResizeObserver ? new ResizeObserver(function () { var w2 = host.clientWidth, h2 = host.clientHeight; if (w2 > 10 && h2 > 10) { renderer.setSize(w2, h2); camera.aspect = w2 / h2; camera.updateProjectionMatrix(); draw(); } }) : null;
        if (ro) ro.observe(host);
        fitView(opts.side || 'iso');
        var api = {
            stepInfo: res && res.pcb,   // 🟩 도면 층(_layers) — STEP 배선·실크(js/140). m.pcb 는 js/94 가 따로 단다(부품 자동 맞춤이 그걸 본다)
            kinds: kinds, conns: conns, ghosts: ghosts, screws: screws, parts: M.parts.length, real: !!real, renderer: renderer, camera: camera, controls: controls, meshes: meshes,
            view: fitView, select: select, net: setNet, netNow: function () { return netG; }, netShow: function (v) { if (netG) { netG.group.visible = !!v; draw(); } }, measure: function (on, md) { if (md) meas.mode = md; measSet(on); }, measDims: function () { return meas.dims.map(function (dm) { return { t: dm.t || 'len', d: dm.t ? (dm.r ? dm.r * 2 : dm.u.angleTo(dm.w) * 180 / Math.PI) : dm.ax ? Math.abs(dm.b.clone().sub(dm.a).dot(dm.ax)) : dm.a.distanceTo(dm.b), off: dm.t ? dm.R : dm.off.length(), a: (dm.a || dm.c || dm.o).toArray(), b: dm.b ? dm.b.toArray() : null, s1: dm.s1, s2: dm.s2, lab: dm.lab.textContent }; }); }, redraw: draw,
            // 📏 치수(js/122) — 부품 목록·판. 자리는 도면 좌표(mm)
            board: { bbox: b, outline: M.outline, th: th, thSrc: opts.thickSrc || (opts.thick ? 'bom' : 'def'), holes: M.holes || [], cuts: M.cuts || [], inner: M.inner || [] },
            bigHoles: function () {   // 나사·가이드 구멍만, 판 안에 온전히 든 것·겹치지 않는 것
                var min = (window.PCB_DIMS || {}).holeMin || 2, O = M.outline, out = [];
                (M.holes || []).slice().sort(function (p, q) { return q.d - p.d; }).forEach(function (h) {
                    if (h.d < min || !inPoly(h.x, h.y, O) || out.some(function (o) { return Math.hypot(o.x - h.x, o.y - h.y) < (o.d + h.d) / 2 + 0.01; })) return;
                    for (var i = 0, j = O.length - 1; i < O.length; j = i++) if (segDist(h.x, h.y, h.x, h.y, O[j][0], O[j][1], O[i][0], O[i][1]) < h.d / 2 + 0.01) return;
                    out.push(h);
                });
                return out;
            },
            list: function () {
                return meshes.map(function (m) { var u = m.userData, x = u.box, dm = u.dim; return { ref: u.part.ref, code: u.bom ? u.bom.code : '', desc: u.bom ? u.bom.desc : '', name: u.part.val || u.part.foot || '', kind: u.kind.label, key: dm.key || u.part.ref, fix: dm.fix || null, src: dm.src, xy: dm.xy, conn: !!u.conn, padsOnly: !!u.part.padsOnly, approx: !!u.part.noRot, along: x.dir ? (x.dir[0] ? u.part.d : u.part.w) : 0, ghost: !!u.ghost, mark: u.mark, side: u.part.side, x: x.x, y: x.y, sx: x.sx, sy: x.sy, rot: x.rot, h: x.h, sizeL: x.l, sizeW: x.w, draw: u.part.guess || u.part.padsOnly ? null : [Math.max(u.part.w, u.part.d), Math.min(u.part.w, u.part.d)], round: !!x.round, shape: x.shape || null, dir: x.dir, color: u.kind.c, m3d: !!x.m3d, ax: u.part.mx, ay: u.part.my, adir: u.adir, off0: u.anch.off0, dirLong: u.anch.longU ? 'u' : 'v' }; });
            },
            focus: function (refs) {   // 그 부품을 가까이
                var o = meshes.filter(function (m) { return refs.indexOf(m.userData.part.ref) >= 0; })[0]; if (!o) return; var bx3 = o.userData.box, big = Math.max(bx3.l, bx3.w, bx3.h, 4) * 5, up3 = o.userData.part.side === 'b' ? -1 : 1;
                if (controls.upright) controls.upright();
                controls.target.set(bx3.x - cx, bx3.y - cy, up3 * th / 2); camera.position.set(bx3.x - cx + big * 0.2, bx3.y - cy - big * 0.45, up3 * big * 1.05); controls.update(); draw();
            },
            // 넷의 점들이 화면 어디에 있나 — [{x,y,seen,front}] (3D 칸 px)
            netSpots: function () {
                if (!netG) return []; var v = new T.Vector3(), w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight, up = camera.position.z >= 0 ? 't' : 'b'; camera.updateMatrixWorld();
                return netG.pts.slice(0, 600).map(function (p) { v.set(p.x - cx, p.y - cy, p.side === 'b' ? -th / 2 : th / 2).project(camera); var x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; return { x: x, y: y, seen: v.z < 1 && x > 8 && x < w - 8 && y > 8 && y < h - 8, front: p.side.indexOf(up) >= 0 || p.side === 'in' }; });
            },
            focusNet: function () {   // 넷 전체가 들어오게 · 그 넷이 있는 면에서
                if (!netG || !netG.pts.length) return; var q = [1e9, 1e9, -1e9, -1e9]; netG.pts.forEach(function (p) { q[0] = Math.min(q[0], p.x); q[1] = Math.min(q[1], p.y); q[2] = Math.max(q[2], p.x); q[3] = Math.max(q[3], p.y); });
                var mx = (q[0] + q[2]) / 2 - cx, my = (q[1] + q[3]) / 2 - cy, t = Math.tan(camera.fov * Math.PI / 360), big = Math.max((q[3] - q[1]) / 2 / t, (q[2] - q[0]) / 2 / t / Math.max(0.2, camera.aspect), 8) * 1.45, s = netG.sides, up3 = s.t || (s.in && !s.b) ? 1 : -1;
                if (s.t && s.b && camera.position.z < 0) up3 = -1;
                if (controls.upright) controls.upright();
                controls.target.set(mx, my, up3 * th / 2); camera.position.set(mx, my - big * 0.35, up3 * big); controls.update(); draw();
            },
            redo: function () { var rs = sel.map(function (m) { return m.userData.part.ref; }); sel = []; buildParts(); select(rs); this.conns = conns; this.ghosts = ghosts; this.screws = screws; },
            camState: function (s) {   // 보던 시점 읽기(값 없이)·되돌리기
                if (!s) return { p: camera.position.toArray(), t: controls.target.toArray(), u: camera.up.toArray() };
                camera.up.fromArray(s.u); camera.position.fromArray(s.p); controls.target.fromArray(s.t); camera.lookAt(controls.target); controls.update(); draw();
            },
            png: function () { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); },
            set: function (k, v) { vis[k] = !!v; showVis(); draw(); }, vis: vis, layer: layer, layers: lays, layerNow: function () { return lay.i; }, layersNow: function () { return lay.on; }, layerMesh: function () { var k = Object.keys(lay.ms)[0]; return k == null ? null : lay.ms[k]; }, layerMeshes: function () { return Object.keys(lay.ms).map(function (k) { return lay.ms[k]; }); },
            dispose: function () { gone = true; if (ro) ro.disconnect(); controls.dispose(); renderer.dispose(); scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); host.innerHTML = ''; }
        };
        return api;
    };
    addHeaderBtns();
    window._pcbvAddHeaderBtns = addHeaderBtns;   // js/50 이 구분 화면을 새로 만들 때 부른다(LED PCBA)
    setTimeout(addHeaderBtns, 1500);   // js/50 가 구분 화면을 늦게 복제하는 경우
})();
