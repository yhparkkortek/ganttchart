// 🖥→📋 주요자재 PANEL → Customer SPEC 채우기(js/90) 하네스 — 빈 앱(프로젝트 안 연 상태)에서 콘솔에 붙여넣고
//   await __panelToSpecTest()
// 진짜 경로: Summary 주요자재 PANEL 입력칸에 값을 넣고 change 이벤트 → 인라인 onchange(다시 그리기) → js/90 → Customer SPEC
// 가짜는 경계 하나 — 패널 라이브러리 읽기(`loadPanelLibrary`). 저장 함수는 건드리지 않는다(프로젝트가 안 열려 있어야 돈다).
window.__panelToSpecTest = async function (opts) {
    opts = opts || {};
    if (window.currentDriveFileId && !opts.force) throw new Error('프로젝트가 열려 있습니다 — 빈 앱에서 돌리세요(합성 데이터로 tabData 를 바꿉니다).');
    var out = [], pass = 0, fail = 0;
    var ok = function (name, cond, info) { if (cond) pass++; else fail++; out.push((cond ? '✅ ' : '❌ ') + name + (cond ? '' : '  ← ' + JSON.stringify(info))); };
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var saved = { lib: window.loadPanelLibrary, elib: window.loadElecPartLibrary, td: window.tabData, unit: window.mcActiveUnit, toast: window.showToast };
    var toasts = [];
    window.showToast = function (m, k) { toasts.push(String(m)); };
    var LIB = { panels: [
        { model: '301782_MV315QHM-N41', specs: { 'Item Code': '301782', 'Part Name': 'MV315QHM-N41', 'Dot Resolution': '2560x1440',
            'Viewing Angle (L/R/U/D)': '89/89/89/89', 'Transmissive Contrast Ratio': '3000:1', 'Color Temperature': '6500K',
            'White Color Coordinates': '(0.313, 0.329)', 'NTSC Ratio': '72%', 'Active Area (HxV)': '697.3 x 392.2',
            'Pixel Configuration': 'RGB Vertical Stripe', 'Response Time': '-', 'Display Mode': 'VA',
            'Lamp Current': '120mA (Typ.)', 'Lamp Voltage': '36.8V (Typ.) / 40.6V (Max.)' } },
        { model: 'LM270WQ1-SSA1', specs: { 'Part Name': 'LM270WQ1-SSA1', 'Panel Brand': 'LGD', 'Dot Resolution': '1920x1080', 'Viewing Angle (L/R/U/D)': '85/85/85/85',
            'Transmissive Contrast Ratio': '1000:1', 'White Color Coordinates': '0.300 / 0.320', 'NTSC Ratio': '68%', 'Display Mode': 'IPS' } }
    ] };
    window.loadPanelLibrary = async function () { return LIB; };
    var ELIB = { items: [ { model: '412345_KTL-ADB-77', specs: { 'Item Code': '412345', 'Part Name': 'KTL-ADB-77' } } ] };
    var elibCalls = [];
    var CLIB = { items: [
        { model: 'CNV-100', specs: { 'Part Name': 'CNV-100', 'String Output Current (Min/Typ/Max)': '50/100/110mA', 'Output Voltage (Min/Max)': '20~45V' } },
        { model: 'CNV-200', specs: { 'Part Name': 'CNV-200', 'String Output Current (Min/Typ/Max)': '50/120/150mA', 'Output Voltage (Min/Max)': '20~45V' } }
    ] };
    var TLIB = { items: [
        { model: 'TC-500', specs: { 'Part Name': 'TC-500', 'Interface': 'USB', 'Multi Touch': '10 points', 'Input Voltage': '5V',
            'Accuracy': '±1.5mm', 'Operating Temperature (Min/Max)': '-20~70℃' } }
    ] };
    var GLIB = { items: [
        { model: 'GL-18', specs: { 'Part Name': 'GL-18', 'Item Description': 'GLASS CHEM>GL-18,1.8T', 'Thickness (Tolerance)': '1.8±0.1mm',
            'Surface Hardness': '7H', 'Transmittance': '≥90%', 'Haze': '-' } },
        { model: 'TSP-32', specs: { 'Part Name': 'TSP-32', 'Item Description': 'TSP PCT>TSP-32,G+G', 'Touch Type': 'PCT', 'Interface': 'I2C',
            'Thickness (Tolerance)': '2.5mm', 'Operating Voltage': '3.3V' } }
    ] };
    window.loadElecPartLibrary = async function (type) { elibCalls.push(type); return type === 'adbd' ? ELIB : type === 'convbd' ? CLIB : type === 'touchctrl' ? TLIB : type === 'tspglass' ? GLIB : { items: [] }; };
    var alerts = [];
    saved.alert = window.alert;
    window.alert = function (m) { alerts.push(String(m)); };
    var specRows = function () {
        return [
            { type: 'Panel', sub: '', modelA: '', note: '' },
            { type: '', sub: 'Number of Pixel', modelA: '', note: '' },   // 2026-12-01 기본 배치: 해상도 = Panel ▸ Number of Pixel
            { type: 'Viewing Angle (typ.)', sub: '', modelA: '', note: '' },
            { type: 'Contrast Ratio', sub: '', modelA: '사람 5000:1', note: '' },
            { type: 'Color coordinate(x/y)', sub: '', modelA: '-', note: '' },
            { type: 'Color Gamut', sub: '', modelA: '', note: '' },
            { type: 'Screen', sub: 'Display Area', modelA: '', note: '' },
            { type: '', sub: 'Display Mode', modelA: '', note: '' },
            { type: 'Response Time', sub: '', modelA: '', note: '' },   // 프로젝트가 직접 만든 모양(TYPE 칸) — 둘로 늘면 안 된다
            { type: 'Native Resolution', sub: '', modelA: '1920x1080', note: '' },   // 뺀 항목이지만 값이 있다 — 남아야 한다
            { type: 'Back Light', sub: 'LED String Current', modelA: '', note: '' },
            { type: '', sub: 'LED String Voltage', modelA: '', note: '' },
            { type: '', sub: 'LED Life Time', modelA: '', note: '' },
            { type: '', sub: 'Converter', modelA: '', note: '' },
            { type: 'AD Board', sub: '', modelA: '', note: '' },
            { type: 'Environment', sub: 'Storage temperature', modelA: '', note: '' },
            { type: '', sub: 'Operating temperature', modelA: '', note: '' },
            { type: 'Touch Spec', sub: 'Touch Technology', modelA: '', note: '' },   // 뺀 항목·빈 줄 — 지워져야 한다
            { type: 'Touch or Glass', sub: '', modelA: '', note: '' },
            { type: '', sub: 'Touch Controller', modelA: '', note: '' },
            { type: '', sub: 'Touch Interface', modelA: '', note: '' },
            { type: '', sub: 'Multi touch', modelA: '', note: '' },
            { type: '', sub: 'Touch Voltage', modelA: '', note: '' },
            { type: '', sub: 'TSP/Glass', modelA: '', note: '' },   // 뺀 항목·빈 줄
            { type: 'Touch Sensor', sub: '', modelA: '', note: '' },   // 프로젝트가 직접 만든 이름
            { type: '', sub: 'Glass Surface Hardness', modelA: '', note: '' },
            { type: '', sub: 'Transmittance', modelA: '', note: '' },
            { type: '', sub: 'Haze', modelA: '', note: '' },
            { type: '', sub: 'Cover Glass Type', modelA: '', note: '' },
            { type: 'Thickness of Glass', sub: '', modelA: '', note: '' }
        ];
    };
    try {
        window.tabData = {
            mcUnits: ['MVD', 'TVD'],
            projectModels: [{ unitId: 'MVD', 고객모델명: 'A', materials: [] }, { unitId: 'TVD', 고객모델명: 'B', materials: [] }],
            briefSpecByUnit: { MVD: specRows(), TVD: specRows() }
        };
        window.mcActiveUnit = 'MVD';
        window.tabData.briefSpec = window.tabData.briefSpecByUnit.MVD;
        window.populateTabData();
        await sleep(50);
        var td = window.tabData;
        var val = function (u, lab) {
            var rows = u === 'MVD' ? td.briefSpec : td.briefSpecByUnit[u];
            var r = rows.filter(function (x) { return (x.sub || x.type) === lab; })[0];
            return r ? r.modelA : undefined;
        };
        var domVal = function (lab) {
            var trs = document.querySelectorAll('#briefspec-body tr');
            for (var i = 0; i < trs.length; i++) {
                var t = trs[i].querySelector('input[data-field="type"]'), s = trs[i].querySelector('input[data-field="sub"]');
                var l = (s && s.value) || (t && t.value);
                if (l === lab) { var m = trs[i].querySelector('input[data-field="modelA"]'); return m ? m.value : null; }
            }
            return undefined;
        };
        var panelInput = function (mi, field, cat) {
            var idx = window.MATERIAL_FIXED_CATEGORIES.indexOf(cat || 'PANEL');
            return document.querySelector('#sum-materials-rows-a-' + mi + ' input[data-idx="' + idx + '"][data-field="' + field + '"]');
        };
        var type = async function (mi, field, v, cat) {
            var el = panelInput(mi, field, cat);
            el.value = v;
            el.dispatchEvent(new Event('change', { bubbles: true }));
            await sleep(120);
        };
        ok('주요자재 PANEL 입력칸이 그려졌다', !!panelInput(0, 'description'));
        // ⓪ 중복 정리 — 표준 항목과 겹쳐 뺀 보탬 항목
        var labCount = function (lab) { return td.briefSpec.filter(function (x) { return (String(x.sub || '').trim() || String(x.type || '').trim()) === lab; }).length; };
        ok('⓪ 뺀 항목의 빈 줄은 지움(Touch Technology·TSP/Glass·Cover Glass Type)', labCount('Touch Technology') + labCount('TSP/Glass') + labCount('Cover Glass Type') === 0,
           [labCount('Touch Technology'), labCount('TSP/Glass'), labCount('Cover Glass Type')]);
        ok('⓪ 뺀 항목이라도 값이 있으면 남김(Native Resolution)', labCount('Native Resolution') === 1 && val('MVD', 'Native Resolution') === '1920x1080', labCount('Native Resolution'));
        ok('⓪ 프로젝트가 만든 Response Time 줄을 그대로 씀(둘로 안 늘어남)', labCount('Response Time') === 1, labCount('Response Time'));
        ok('⓪ 프로젝트가 만든 Touch Sensor 줄을 그대로 씀', labCount('Touch Sensor') === 1, labCount('Touch Sensor'));
        ok('⓪ 화면에도 Touch Technology 줄 없음', domVal('Touch Technology') === undefined, domVal('Touch Technology'));
        ok('Customer SPEC 화면에 Panel 줄이 있다', domVal('Panel') !== undefined, domVal('Panel'));

        // ① 모델 #1(지금 보는 MVD) — 코드 + 이름
        await type(0, 'ktkPn', '301782');
        await type(0, 'description', 'MV315QHM-N41');
        ok('① Panel = 패널 이름', val('MVD', 'Panel') === 'MV315QHM-N41', val('MVD', 'Panel'));
        ok('① Number of Pixel ← Dot Resolution', val('MVD', 'Number of Pixel') === '2560x1440', val('MVD', 'Number of Pixel'));
        ok('① 화면 칸도 바뀌었다(저장이 화면을 읽는다)', domVal('Number of Pixel') === '2560x1440', domVal('Number of Pixel'));
        ok('① 사람이 적은 Contrast Ratio 는 그대로', val('MVD', 'Contrast Ratio') === '사람 5000:1', val('MVD', 'Contrast Ratio'));
        ok('① "-" 칸은 빈 칸으로 보고 채움 + x / y 모양', val('MVD', 'Color coordinate(x/y)') === '0.313 / 0.329', val('MVD', 'Color coordinate(x/y)'));
        ok('① Screen ITEM(Display Area) 도 채움', val('MVD', 'Display Area') === '697.3 x 392.2', val('MVD', 'Display Area'));
        ok('① 라이브러리 값이 "-" 면 안 씀', val('MVD', 'Response Time') === '', val('MVD', 'Response Time'));
        ok('① 다른 모델(TVD)은 안 건드림', val('TVD', 'Number of Pixel') === '', val('TVD', 'Number of Pixel'));
        ok('① 토스트로 알렸다', toasts.some(function (m) { return /채움/.test(m) && /그대로/.test(m); }), toasts);

        // ② collectTabData(자동저장 경로) 뒤에도 남는다
        window.collectTabData();
        ok('② 저장 경로를 지나도 값이 남음', window.tabData.briefSpec.filter(function (r) { return r.sub === 'Number of Pixel'; })[0].modelA === '2560x1440');

        // ③ 사람이 채운 칸 하나를 고친 뒤 패널 교체 → 앱이 채운 칸은 따라가고, 고친 칸은 그대로
        (function () {
            var trs = document.querySelectorAll('#briefspec-body tr');
            for (var i = 0; i < trs.length; i++) {
                var t = trs[i].querySelector('input[data-field="type"]');
                if (t && t.value === 'Color Gamut') trs[i].querySelector('input[data-field="modelA"]').value = '사람 75%';
            }
        })();
        await type(0, 'ktkPn', '');
        await type(0, 'description', 'LM270WQ1-SSA1');
        ok('③ 앞 패널이 채운 Number of Pixel 은 새 패널 값으로', val('MVD', 'Number of Pixel') === '1920x1080', val('MVD', 'Number of Pixel'));
        ok('③ Panel 이름도 따라감 — 제조사를 알면 [LGD] 모양', val('MVD', 'Panel') === '[LGD] LM270WQ1-SSA1', val('MVD', 'Panel'));
        ok('③ 사람이 고친 Color Gamut 은 그대로', val('MVD', 'Color Gamut') === '사람 75%', val('MVD', 'Color Gamut'));
        ok('③ 새 패널에 없는 칸(Display Area)은 앞 값 유지', val('MVD', 'Display Area') === '697.3 x 392.2', val('MVD', 'Display Area'));

        // ④ 모델 #2(TVD, 지금 안 보는 모델) — 그 모델 칸에만
        window._toggleMaterialsCollapse(1, true);
        await type(1, 'description', '301782_MV315QHM-N41');
        ok('④ TVD Number of Pixel 채움', val('TVD', 'Number of Pixel') === '2560x1440', val('TVD', 'Number of Pixel'));
        ok('④ TVD Panel 은 코드 꼬리표를 뗀 이름', val('TVD', 'Panel') === 'MV315QHM-N41', val('TVD', 'Panel'));
        ok('④ MVD 는 그대로', val('MVD', 'Number of Pixel') === '1920x1080', val('MVD', 'Number of Pixel'));
        ok('④ 화면(MVD)은 TVD 값으로 안 바뀜', domVal('Number of Pixel') === '1920x1080', domVal('Number of Pixel'));

        // ⑤ 라이브러리에 없는 패널 — 아무것도 안 바꾸고 알린다
        toasts.length = 0;
        await type(0, 'description', 'NOPE-PANEL-999');
        ok('⑤ 없는 패널이면 값 그대로', val('MVD', 'Number of Pixel') === '1920x1080', val('MVD', 'Number of Pixel'));
        ok('⑤ 없다고 알렸다', toasts.some(function (m) { return /라이브러리/.test(m); }), toasts);

        // ⑥ 끄기 스위치
        localStorage.setItem('gantt_panel_to_spec_off', '1');
        await type(0, 'description', 'MV315QHM-N41');
        ok('⑥ 끄면 안 돈다', val('MVD', 'Number of Pixel') === '1920x1080', val('MVD', 'Number of Pixel'));
        localStorage.removeItem('gantt_panel_to_spec_off');

        // ⑦ AD BOARD — 고객사양 'AD Board' 줄
        ok('⑦ 패널 바꿀 땐 AD Board 안 건드림', val('MVD', 'AD Board') === '', val('MVD', 'AD Board'));
        ok('⑦ AD BOARD 입력칸이 있다', !!panelInput(0, 'description', 'AD BOARD'));
        await type(0, 'description', 'KTL-ADB-NEW', 'AD BOARD');
        ok('⑦ 라이브러리에 없어도 주요자재 이름으로 채움', val('MVD', 'AD Board') === 'KTL-ADB-NEW', val('MVD', 'AD Board'));
        ok('⑦ 화면 칸도', domVal('AD Board') === 'KTL-ADB-NEW', domVal('AD Board'));
        ok('⑦ AD 라이브러리(adbd)를 봤다', elibCalls.indexOf('adbd') >= 0, elibCalls);
        ok('⑦ 패널 칸은 그대로', val('MVD', 'Number of Pixel') === '1920x1080', val('MVD', 'Number of Pixel'));
        await type(0, 'description', '', 'AD BOARD');
        await type(0, 'ktkPn', '412345', 'AD BOARD');
        ok('⑦ 코드만 적으면 라이브러리 Part Name 으로 따라감', val('MVD', 'AD Board') === 'KTL-ADB-77', val('MVD', 'AD Board'));
        (function () {
            var trs = document.querySelectorAll('#briefspec-body tr');
            for (var i = 0; i < trs.length; i++) {
                var t = trs[i].querySelector('input[data-field="type"]');
                if (t && t.value === 'AD Board') trs[i].querySelector('input[data-field="modelA"]').value = '사람 보드';
            }
        })();
        await type(0, 'description', 'KTL-ADB-OTHER', 'AD BOARD');
        ok('⑦ 사람이 고친 AD Board 는 그대로', val('MVD', 'AD Board') === '사람 보드', val('MVD', 'AD Board'));
        await type(1, 'description', 'KTL-ADB-TVD', 'AD BOARD');
        ok('⑦ 모델 #2(TVD) AD Board 는 그 모델에만', val('TVD', 'AD Board') === 'KTL-ADB-TVD' && val('MVD', 'AD Board') === '사람 보드', [val('TVD', 'AD Board'), val('MVD', 'AD Board')]);

        // ⑧ 헤더 버튼 — 이미 적혀 있는 주요자재로도 돈다(change 없이). ⑥ 에서 껐을 때 넣은 MV315 를 이제 반영
        var btn = document.getElementById('bs-matfill-btn');
        ok('⑧ 고객 사양 헤더에 🧩 버튼이 있다', !!btn && btn.previousElementSibling && btn.previousElementSibling.id === 'bs-resolution-btn');
        alerts.length = 0; toasts.length = 0;
        btn.click();
        await sleep(200);
        ok('⑧ 버튼으로 패널 값 반영(앞 패널 값 → MV315)', val('MVD', 'Number of Pixel') === '2560x1440', val('MVD', 'Number of Pixel'));
        ok('⑧ LED String Current ← 패널 Lamp Current', val('MVD', 'LED String Current') === '120mA (Typ.)', val('MVD', 'LED String Current'));
        ok('⑧ 결과를 알렸다(토스트나 창)', alerts.length + toasts.length > 0, [alerts, toasts]);

        // ⑨ CONVERTER — 이름은 'Converter' 줄, LED 칸은 패널 값 그대로, 출력 범위가 못 덮으면 경고
        panelInput(0, 'description', 'CONVERTER').value = 'CNV-100';      // change 없이 적어 두고 버튼으로
        alerts.length = 0; toasts.length = 0;
        btn.click();
        await sleep(200);
        ok('⑨ Converter 줄 = 컨버터 이름', val('MVD', 'Converter') === 'CNV-100', val('MVD', 'Converter'));
        ok('⑨ LED String Voltage 는 패널 값(컨버터 범위로 안 덮음)', val('MVD', 'LED String Voltage') === '36.8V (Typ.) / 40.6V (Max.)', val('MVD', 'LED String Voltage'));
        ok('⑨ 패널 120mA > 컨버터 최대 110mA → 경고', alerts.concat(toasts).some(function (m) { return /LED 전류/.test(m) && /110mA/.test(m); }), [alerts, toasts]);
        ok('⑨ 전압은 범위 안이라 경고 없음', !alerts.concat(toasts).some(function (m) { return /LED 전압/.test(m); }), [alerts, toasts]);
        toasts.length = 0;
        await type(0, 'description', 'CNV-200', 'CONVERTER');
        ok('⑨ 컨버터를 바꾸면 Converter 줄이 따라감', val('MVD', 'Converter') === 'CNV-200', val('MVD', 'Converter'));
        ok('⑨ 범위가 덮으면 경고 없음', !toasts.some(function (m) { return /LED 전류/.test(m); }), toasts);
        ok('⑨ 컨버터 바꿔도 LED String Current 는 패널 값', val('MVD', 'LED String Current') === '120mA (Typ.)', val('MVD', 'LED String Current'));
        await type(0, 'description', 'CNV-UNKNOWN', 'CONVERTER');
        ok('⑨ 라이브러리에 없는 컨버터도 이름은 채움', val('MVD', 'Converter') === 'CNV-UNKNOWN', val('MVD', 'Converter'));

        // ⑩ 0칸이면 이유를 말한다
        toasts.length = 0;
        await type(0, 'description', 'CNV-UNKNOWN2', 'CONVERTER');
        (function () { var trs = document.querySelectorAll('#briefspec-body tr'); for (var i = 0; i < trs.length; i++) { var s = trs[i].querySelector('input[data-field="sub"]'); if (s && s.value === 'Converter') trs[i].querySelector('input[data-field="modelA"]').value = '사람 컨버터'; } })();
        toasts.length = 0;
        await type(0, 'description', 'CNV-UNKNOWN3', 'CONVERTER');
        ok('⑩ 사람 값이라 안 바꿈', val('MVD', 'Converter') === '사람 컨버터', val('MVD', 'Converter'));
        ok('⑩ 그래도 알렸다', toasts.length > 0, toasts);

        // ⑪ TOUCH CTRL — Touch Spec 묶음, 센서·유리·온도 칸은 안 건드림
        ok('⑪ TOUCH CTRL 입력칸이 있다', !!panelInput(0, 'description', 'TOUCH CTRL'));
        await type(0, 'description', 'TC-500', 'TOUCH CTRL');
        ok('⑪ Touch Controller = 이름', val('MVD', 'Touch Controller') === 'TC-500', val('MVD', 'Touch Controller'));
        ok('⑪ Touch Interface ← Interface', val('MVD', 'Touch Interface') === 'USB', val('MVD', 'Touch Interface'));
        ok('⑪ Multi touch ← Multi Touch', val('MVD', 'Multi touch') === '10 points', val('MVD', 'Multi touch'));
        ok('⑪ Touch Voltage ← Input Voltage', val('MVD', 'Touch Voltage') === '5V', val('MVD', 'Touch Voltage'));
        ok('⑪ Touch or Glass 는 안 채움(센서 값)', val('MVD', 'Touch or Glass') === '', val('MVD', 'Touch or Glass'));
        ok('⑪ 컨트롤러 온도로 Operating temperature 안 채움', val('MVD', 'Operating temperature') === '', val('MVD', 'Operating temperature'));
        ok('⑪ 터치 라이브러리(touchctrl)를 봤다', elibCalls.indexOf('touchctrl') >= 0, elibCalls);
        ok('⑪ 다른 모델(TVD) 터치 칸은 그대로', val('TVD', 'Touch Interface') === '', val('TVD', 'Touch Interface'));
        await type(0, 'description', 'TC-UNKNOWN', 'TOUCH CTRL');
        ok('⑪ 라이브러리에 없는 컨트롤러 — 이름만 따라가고', val('MVD', 'Touch Controller') === 'TC-UNKNOWN', val('MVD', 'Touch Controller'));
        ok('⑪ 앞 컨트롤러가 채운 Interface 는 남는다(새 값이 없음)', val('MVD', 'Touch Interface') === 'USB', val('MVD', 'Touch Interface'));

        // ⑫ TSP/GLASS — 커버유리면 유리 칸, TSP 면 Touch Technology. Interface·전압은 컨트롤러가 주인
        ok('⑫ TSP/GLASS 입력칸이 있다', !!panelInput(0, 'description', 'TSP/GLASS'));
        await type(0, 'description', 'GL-18', 'TSP/GLASS');
        ok('⑫ Touch Sensor = 이름', val('MVD', 'Touch Sensor') === 'GL-18', val('MVD', 'Touch Sensor'));
        ok('⑫ 유리 → Touch or Glass = Glass', val('MVD', 'Touch or Glass') === 'Glass', val('MVD', 'Touch or Glass'));
        ok('⑫ 유리 → Thickness of Glass = 두께 + 강화 종류', val('MVD', 'Thickness of Glass') === '1.8±0.1mm Chemically strengthened', val('MVD', 'Thickness of Glass'));
        ok('⑫ Glass Surface Hardness · Transmittance', val('MVD', 'Glass Surface Hardness') === '7H' && val('MVD', 'Transmittance') === '≥90%', [val('MVD', 'Glass Surface Hardness'), val('MVD', 'Transmittance')]);
        ok('⑫ "-" 값(Haze)은 안 씀', val('MVD', 'Haze') === '', val('MVD', 'Haze'));
        await type(0, 'description', 'TSP-32', 'TSP/GLASS');
        ok('⑫ TSP → Touch or Glass = PCT(앞 유리가 쓴 Glass 를 따라 바꿈)', val('MVD', 'Touch or Glass') === 'PCT', val('MVD', 'Touch or Glass'));
        ok('⑫ TSP 두께로 Thickness of Glass 를 덮지 않음', val('MVD', 'Thickness of Glass') === '1.8±0.1mm Chemically strengthened', val('MVD', 'Thickness of Glass'));
        ok('⑫ TSP Interface(I2C)로 Touch Interface 안 바꿈(컨트롤러 값)', val('MVD', 'Touch Interface') === 'USB', val('MVD', 'Touch Interface'));
        ok('⑫ TSP 전압으로 Touch Voltage 안 바꿈', val('MVD', 'Touch Voltage') === '5V', val('MVD', 'Touch Voltage'));
        ok('⑫ 이름은 따라감', val('MVD', 'Touch Sensor') === 'TSP-32', val('MVD', 'Touch Sensor'));
        ok('⑫ 라이브러리(tspglass)를 봤다', elibCalls.indexOf('tspglass') >= 0, elibCalls);
    } catch (e) {
        fail++; out.push('❌ 예외: ' + (e && e.stack || e));
    } finally {
        localStorage.removeItem('gantt_panel_to_spec_off');
        window.loadPanelLibrary = saved.lib;
        window.loadElecPartLibrary = saved.elib;
        if (saved.alert) window.alert = saved.alert;
        window.showToast = saved.toast;
        window.tabData = saved.td || {};
        window.mcActiveUnit = saved.unit;
        try { window.populateTabData(); } catch (e) { /* 원상 복구 실패는 무시 */ }
    }
    var summary = pass + '/' + (pass + fail);
    console.log(out.join('\n') + '\n' + summary);
    return { summary: summary, out: out };
};
