// 🔬 Sample Report 광학 측정 이력(js/67 kind:'optical') 리뉴얼 검증 하네스 — 2026-12-07
//
//  돌리는 법: 앱을 열고(프로젝트 열지 않은 상태) 콘솔에 붙여넣은 뒤 `await __opticalTest()`
//            실제 프로젝트가 열려 있으면 거부한다 → `await __opticalTest({force:true})`
//
//  ■ 진짜로 도는 것: js/67 의 TXT 읽기(UTF-16 해독·짝 맞추기·해석)·미리보기·가져오기·엑셀 모양 표 그리기·
//    입력 위임(9포인트·SPEC)·균일도/Gamut 계산·SPEC 빨간 표시·CIE 그래프 창·DATA(aoa) 출력.
//  ■ 가짜는 경계 넷: `_dgUploadBlob`(NAS 올리기) · 저장 두 함수 · `confirm`.
//  ■ 리포트 글은 **합성**이다(실제 장비 파일 모양 그대로, 값만 지어냄 — 고객 파일은 저장소에 안 넣는다).
(function () {
    'use strict';
    var OK = 0, FAIL = 0, LOG = [];
    var ok = function (n, c, x) { if (c) { OK++; LOG.push('  ✅ ' + n); } else { FAIL++; LOG.push('  ❌ ' + n + (x !== undefined ? '  → ' + x : '')); } };
    var eq = function (n, got, want) { ok(n + ' (' + JSON.stringify(want) + ')', String(got) === String(want), '실제: ' + JSON.stringify(got)); };
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

    var report = function (bc, lut, pwm, xyz, prim, gam, pqFail) {
        var L = [
            '-------------------------------------------------------------------------------',
            '            \t\t\tRunning Time            \t\t\t',
            ' MODEL NAME   :: TEST_MODEL_V1 ',
            ' BARCODE NUM :: ' + bc + ' ',
            ' Start Time   ::   2026.12.07    10:11:51 (hr:min:sec) ',
            ' End Time    ::   2026.12.07    10:13:25 (hr:min:sec) ',
            '            \t\t\tPreCondition Check            \t\t\t',
            ' 1. Target Color Coordinates ',
            '             MIN                   TYP                 MAX ',
            '         X : 0.3000              0.3050              0.3100 ',
            '         Y : 0.3300              0.3350              0.3400 ',
            ' 2. Measured Panel Native Color Coordinates ( Gamma & CT RGB = Max )',
            '         X : 0.3227 ',
            '         Y : 0.3422 ',
            ' 3. Measured Panel Luminance ( Gamma & CT RGB = Max )',
            '         Max PWM LV : 591.64 ',
            '         Default PWM LV : 427.88 ',
            '            \t\t\tCalibratoin  Result            \t\t\t',
            ' CT.Red = 128     CT.Green = 128    CT.Blue  = 128 ',
            ' PWM = ' + pwm + ' ',
            '|  Index  |   R-LUT   |   G-LUT   |   B-LUT   |      X      |      Y     |      LV',
            ' ---------------------------------------------------------------------------------------',
            '|    000  |      0.00   |      0.00   |      0.00   |   0.2531   |   0.2640   |   0.2944',
            '|    254  |    230.50   |    246.50   |    254.00   |   0.3053   |   0.3350   |   334.5912',
            '|    255  |    ' + lut[0] + '   |    ' + lut[1] + '   |    ' + lut[2] + '   |   ' + xyz[0] + '   |   ' + xyz[1] + '   |   ' + xyz[2],
            '            \t\t\tColorGamut            \t\t\t',
            '             R                   G                 B ',
            '         X : ' + prim[0] + '              ' + prim[1] + '              ' + prim[2] + ' ',
            '         Y : ' + prim[3] + '              ' + prim[4] + '              ' + prim[5] + ' ',
            ' Color Gamut (%NTSC) :: ' + gam + ' % ',
            '            \t\t\tLNW PQ Check            \t\t\t',
            '|        0  |  0.00    |  0.0871       |  0.50     |  PASS',
            '|        1  |  0.50    |  0.6458       |  0.76     |  ' + (pqFail ? 'FAIL' : 'PASS'),
            '|        3  |  0.29    |  0.3048       |  0.32     |  PASS'
        ];
        return L.join('\r\n');
    };
    var utf16 = function (s) {   // BOM 없는 UTF-16LE — 장비 파일 모양 그대로
        var b = new Uint8Array(s.length * 2);
        for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); b[2 * i] = c & 255; b[2 * i + 1] = c >> 8; }
        return b;
    };

    window.__opticalTest = async function (opt) {
        opt = opt || {};
        OK = 0; FAIL = 0; LOG = ['🔬 광학 측정 이력 리뉴얼 검증'];
        var live = String((window.projectMeta || {}).프로젝트명 || '').trim();
        if (live && !opt.force) { console.log('⛔ 실제 프로젝트가 열려 있습니다: ' + live + ' — 새로고침 뒤 돌리세요.'); return { refused: true }; }

        var keep = { save: window.saveToGoogleDrive, auto: window.autoSaveCurrentSnapshot, collect: window.collectTabData,
            meta: window.projectMeta, tab: window.tabData, st: window._docState, up: window._dgUploadBlob, conf: window.confirm, unit: window.mcActiveUnit };
        var uploads = [];
        window.saveToGoogleDrive = function () { return Promise.resolve(); };
        window.autoSaveCurrentSnapshot = function () {};
        window.collectTabData = function () {};
        window._dgUploadBlob = async function (folder, name) { uploads.push(folder + '/' + name); return { ok: true, name: name }; };
        window.confirm = function () { return true; };
        window.mcActiveUnit = '';
        try {
            window.projectMeta = { 프로젝트명: 'TEST>OPT', 고객사: 'TEST', 모델명: 'OPT' };
            window.tabData = { briefSpec: [
                { type: 'Color coordinate(x/y)', sub: '', modelA: '0.305±0.015 / 0.335±0.015', note: '' },
                { type: 'Brightness(Centre. Min)', sub: '', modelA: '300-350', note: '' }
            ] };
            window._docState = { formId: 'sample-report', round: 'PROTO A', stage: 'Proto DR' };
            window._docRender(); await sleep(50);
            var body = document.getElementById('doc-page-body');
            var tbl = function () { return body.querySelector('table.doc-opt'); };

            LOG.push('── A. 빈 표 + SPEC 줄 ──');
            ok('엑셀 모양 표(doc-opt)가 그려진다', !!tbl());
            var hd = tbl() ? tbl().querySelector('thead').textContent : '';
            ['Dim', '등급', 'Aging(min)', '라벨', 'Unif.', 'Gamut', 'PQ'].forEach(function (w) { ok('머리글에 ' + w, hd.indexOf(w) >= 0, hd); });
            var ths = tbl() ? [].slice.call(tbl().querySelectorAll('thead th')) : [];
            ok('머리글마다 말풍선(title)', ths.length > 10 && ths.filter(function (t) { return !t.title && !t.querySelector('[title]'); }).length === 0,
               ths.filter(function (t) { return !t.title; }).map(function (t) { return t.textContent; }).join(','));
            ok('Gamut 말풍선에 Color Gamut (%NTSC)', ths.some(function (t) { return /Color Gamut \(%NTSC\)/.test(t.title); }));
            ok('9포인트는 기본 접힘(1~9 머리글 없음)', !tbl().querySelector('th.opt-pt-h'));
            var spx = body.querySelector('[data-doc-optspec="x"]');
            eq('SPEC X 자동값(×1000) = Customer SPEC', spx && spx.placeholder, '305');
            eq('SPEC X 허용오차 = Customer SPEC ±', (body.querySelector('[data-doc-optspec="xTol"]') || {}).placeholder, '0.015');
            eq('SPEC Lv = Customer SPEC', (body.querySelector('[data-doc-optspec="lv"]') || {}).placeholder, '300-350');

            ok('기본 가로 종이에 놓인다', !!tbl().closest('.doc-land-sheet'));
            LOG.push('── B. TXT 하나씩 + 짝(Log) 불러오기 ──');
            var files = [
                new File([utf16(report('T001', ['231.50', '247.50', '255.00'], 169, ['0.3055', '0.3350', '337.4745'], ['0.6794', '0.2605', '0.1428', '0.3156', '0.6783', '0.0618'], '95.1069', false))], 'T001_Final_Report.txt'),
                new File([utf16('raw log')], 'T001_Log_File.txt'),
                new File([utf16(report('T002', ['220.00', '240.00', '255.00'], 181, ['0.3300', '0.3350', '360.0'], ['0.6790', '0.2610', '0.1428', '0.3160', '0.6790', '0.0620'], '95.2', true))], 'T002_Final_Report.txt'),
                new File(['x'], 'memo.pdf')
            ];
            await window._docOpticalImportFiles('sample-report', files);
            var pend = window._docOpticalPending;
            eq('미리보기 2건(Log 는 짝으로 붙고 pdf 는 건너뜀)', pend && pend.items.length, 2);
            ok('미리보기 창이 열린다', document.getElementById('docopt-overlay').style.display === 'flex');
            ok('미리보기에 X/Y/Lv 가 보인다', /0\.3055 \/ 0\.3350 \/ 337\.4745/.test(document.getElementById('docopt-body').textContent));
            await window._docOpticalApply(); await sleep(30);
            var rows = (window.tabData.documents['sample-report@PROTO A'] || {}).opticalLogs || [];
            eq('2건 저장', rows.length, 2);
            var r0 = rows[0] || {};
            eq('자동 작성 표시', r0.src, 'auto');
            eq('R LUT(Index 255)', r0.lutR, '231.50'); eq('B LUT', r0.lutB, '255.00');
            eq('Dimming = PWM', r0.dimming, '169');
            eq('X', r0.x, '0.3055'); eq('Lv', r0.lv, '337.4745');
            eq('삼원색 Rx', (r0.primaries || {}).Rx, '0.6794'); eq('삼원색 By', (r0.primaries || {}).By, '0.0618');
            eq('PQ 3/3', r0.pqPass + '/' + r0.pqTotal, '3/3');
            eq('리포트+로그 2개 올림(1번)', (r0.files || []).length, 2);
            eq('NAS 올리기 3번(파일 3개)', uploads.length, 3);

            LOG.push('── C. 표 모양 ──');
            var t = tbl();
            ok('SPL.1·SPL.2 누적 번호', /SPL\.1/.test(t.textContent) && /SPL\.2/.test(t.textContent));
            eq('자동 작성 배지 2개', t.querySelectorAll('.opt-src.auto').length, 2);
            eq('접힘 = 샘플당 2줄 + 비고 1줄 + SPEC 1줄', t.querySelectorAll(':scope > tbody > tr').length, 7);
            ok('비고는 머리글 열이 아니다', !/비고/.test(t.querySelector('thead').textContent));
            var rmk0 = t.querySelector('textarea[data-doc-opt="0|remark"]');
            ok('비고 = 샘플 아래 넓은 칸(접힘이면 R~PQ 전체 폭)', rmk0 && rmk0.closest('td').colSpan === 18, rmk0 && rmk0.closest('td').colSpan);
            rmk0.value = '휘도 낮음 재측정'; rmk0.dispatchEvent(new Event('input', { bubbles: true }));
            eq('비고 저장', ((window.tabData.documents['sample-report@PROTO A'] || {}).opticalLogs || [])[0].remark, '휘도 낮음 재측정');
            eq('X 는 ×1000(305.5)', (document.getElementById('opt-x-0') || {}).textContent, '305.5');
            eq('Lv 소수 1자리', (document.getElementById('opt-lv-0') || {}).textContent, '337.5');
            ok('자동 행 측정값은 입력칸이 아니다', !t.querySelector('[data-doc-opt="0|x"]'));
            ok('SPEC 밖 X(0.330)는 빨강', document.getElementById('opt-x-1').classList.contains('opt-out'));
            ok('SPEC 밖 Lv(360)는 빨강', document.getElementById('opt-lv-1').classList.contains('opt-out'));
            ok('SPEC 안 X 는 빨강 아님', !document.getElementById('opt-x-0').classList.contains('opt-out'));
            ok('PQ FAIL 표시(3줄 중 1줄 FAIL)', /1\/3 FAIL/.test(t.textContent), t.textContent.slice(0, 400));
            ok('Gamut 은 누를 수 있다', document.getElementById('opt-gamut-0').classList.contains('opt-gamut-link'));

            LOG.push('── D. 9포인트 펼침·균일도(수동) ──');
            var w0 = tbl().offsetWidth, cols0 = tbl().querySelectorAll('thead th').length;
            window._docOpticalTogglePts(); await sleep(30);
            t = tbl();
            eq('펼침 = 샘플당 2줄 + 9포인트 2줄', t.querySelectorAll(':scope > tbody > tr').length, 9);
            var lastTh = [].slice.call(t.querySelectorAll('thead th')).slice(-10);
            var ptTh = [].slice.call(t.querySelectorAll('tr.opt-pts-row th.opt-pts-h')).slice(0, 10);
            var ws = lastTh.map(function (c) { return Math.round(c.getBoundingClientRect().width); });
            ok('오른쪽 10열 등간격(폭 차이 2px 이하)', Math.max.apply(null, ws) - Math.min.apply(null, ws) <= 2, ws.join(','));
            ok('9P 10칸이 위 마지막 10열과 같은 위치·폭', ptTh.length === 10 && ptTh.every(function (c, i) {
                var a = c.getBoundingClientRect(), b = lastTh[i].getBoundingClientRect(); return Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1; }),
                ptTh.map(function (c, i) { return Math.round(c.getBoundingClientRect().left) + '/' + Math.round(lastTh[i].getBoundingClientRect().left); }).join(' '));
            eq('펼쳐도 열 수 그대로(머리글)', t.querySelectorAll('thead th').length, cols0);
            ok('펼쳐도 표 폭 그대로', Math.abs(t.offsetWidth - w0) <= 1, w0 + ' → ' + t.offsetWidth)   /* 종이 배율(js/107)과 상관없는 폭 */;
            ok('표가 바깥 상자보다 넓지 않다', t.scrollWidth <= t.parentNode.clientWidth + 1, t.scrollWidth + ' / ' + t.parentNode.clientWidth);
            eq('9포인트 입력칸 = Lv 만 2×9', t.querySelectorAll('input[data-doc-opt*="|points"]').length, 18);
            eq('X/Y 9포인트 입력칸 없음', t.querySelectorAll('input[data-doc-opt*="|pointsX"],input[data-doc-opt*="|pointsY"]').length, 0);
            [255, 282, 282, 255, 322, 275, 258, 298, 271].forEach(function (v, i) {
                var el = t.querySelector('input[data-doc-opt="0|points|' + i + '"]');
                el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true }));
            });
            eq('균일도 = min/max = 79%', document.getElementById('opt-uni-0').textContent.replace(/[^\d%]/g, ''), '79%');
            eq('9포인트 Lv 저장', rows[0].points.join(','), '255,282,282,255,322,275,258,298,271');
            window._docOpticalTogglePts(); await sleep(30);
            eq('모두 접기', tbl().querySelectorAll('tr.opt-pts-row').length, 0);
            window._docOpticalTogglePtsRow(1); await sleep(30);
            eq('샘플 하나만 펼치기(SPL.2)', tbl().querySelectorAll('tr.opt-pts-row').length, 1);
            ok('펼친 줄은 SPL.2', !!tbl().querySelector('tr.opt-pts-row textarea[data-doc-opt="1|remark"]'));
            window._docOpticalTogglePtsRow(1); await sleep(30);
            eq('다시 누르면 접힘', tbl().querySelectorAll('tr.opt-pts-row').length, 0);

            LOG.push('── E. 수동 작성 ──');
            window._docOpticalAddManual('sample-report'); await sleep(30);
            t = tbl();
            eq('수동 작성 배지 1개', t.querySelectorAll('.opt-src.manual').length, 1);
            var setv = function (k, v) { var el = t.querySelector('[data-doc-opt="2|' + k + '"]'); if (!el) return false; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); return true; };
            ok('수동 행은 X 를 적을 수 있다', setv('x', '305'));
            setv('lv', '322');
            [['Rx', '0.6787'], ['Ry', '0.317'], ['Gx', '0.2599'], ['Gy', '0.6853'], ['Bx', '0.1423'], ['By', '0.0661']].forEach(function (p) { setv('primaries|' + p[0], p[1]); });
            var g2 = document.getElementById('opt-gamut-2');
            ok('삼원색을 다 적으면 Gamut 계산(엑셀 95.6%)', /95\.6/.test(g2.textContent), g2.textContent);
            ok('그러면 누를 수 있게 된다', g2.classList.contains('opt-gamut-link'));
            g2.click(); await sleep(30);
            var ov = document.getElementById('doccie-overlay');
            ok('CIE 창이 열린다', ov && ov.style.display === 'flex');
            ok('NTSC 대비 표가 있다', /NTSC\(1953\)/.test(document.getElementById('doccie-note').textContent));
            if (ov) ov.style.display = 'none';
            var lvSpec = body.querySelector('[data-doc-optspec="lv"]');
            lvSpec.value = '330-340'; lvSpec.dispatchEvent(new Event('input', { bubbles: true }));
            ok('SPEC 을 바꾸면 수동 Lv(322) 가 빨강', t.querySelector('[data-doc-opt="2|lv"]').classList.contains('opt-out'));
            eq('SPEC 은 문서에 저장', ((window.tabData.documents['sample-report@PROTO A'] || {}).opticalSpec || {}).lv, '330-340');

            LOG.push('── F. DATA 출력 · 전체 회차 · 삭제 ──');
            var aoa = window._docToAoa('sample-report');
            // 엑셀 저장도 화면과 같은 모양(2026-12-07 사용자 요청) — 따로 '광측정결과' 시트: 19열 머리글, 샘플당 4줄, 병합
            ok('DATA 시트엔 광측정결과 시트 안내 한 줄', aoa.some(function (r) { return /광측정결과/.test(String(r[0])); }));
            ok('DATA 시트엔 광학 표가 없다(열 폭이 섞이지 않게)', !aoa.some(function (r) { return r[0] === 'NO' && r[4] === 'Dim'; }));
            aoa = window._docOpticalAoa('sample-report');
            var hi = aoa.findIndex(function (r) { return r[0] === 'NO' && r[4] === 'Dim'; });
            ok('DATA 머리글 = 화면과 같은 19열', hi >= 0 && aoa[hi].length === 19 && aoa[hi][10] === 'Aging\n(min)' && aoa[hi][17] === 'Gamut', JSON.stringify(aoa[hi]));
            ok('DATA 에 비고 열 없음', hi >= 0 && aoa[hi].indexOf('비고') < 0);
            var sp = aoa[hi + 1] || [];
            ok('DATA SPEC 줄(X 305 ±0.015)', /^SPEC/.test(sp[0]) && /305\n±0\.015/.test(String(sp[5])), JSON.stringify(sp));
            var s1 = aoa[hi + 2] || [];
            ok('DATA SPL.1 = 번호·자동 작성·바코드가 NO 칸에', /^SPL\.1\n자동 작성\nT001/.test(String(s1[0])), JSON.stringify(s1[0]));
            ok('DATA SPL.1 R LUT·X(×1000)·Lv', s1[1] === '231.50' && s1[5] === 305.5 && s1[7] === 337.5, JSON.stringify(s1.slice(0, 8)));
            eq('DATA SPL.1 원색 Rx', s1[13], '0.6794');
            eq('DATA SPL.1 둘째 줄 = Y 원색', (aoa[hi + 3] || [])[12] + '/' + (aoa[hi + 3] || [])[15], 'Y/0.0618');
            eq('DATA SPL.1 셋째 줄 = 비고 + 9P 번호', (aoa[hi + 4] || [])[1] + '/' + (aoa[hi + 4] || [])[9] + '/' + (aoa[hi + 4] || [])[18], '휘도 낮음 재측정/9P/9');
            eq('DATA SPL.1 넷째 줄 = Lv 9칸', (aoa[hi + 5] || []).slice(9).join(','), 'Lv,255,282,282,255,322,275,258,298,271');
            ok('DATA SPL.3 수동 작성', aoa.some(function (r) { return /^SPL\.3\n수동 작성/.test(String(r[0])); }));
            var mg = aoa.__merges || [];
            ok('병합: NO 4줄 · 비고 R~등급 2줄', mg.some(function (m) { return m.s.r === hi + 2 && m.s.c === 0 && m.e.r === hi + 5 && m.e.c === 0; })
               && mg.some(function (m) { return m.s.r === hi + 4 && m.s.c === 1 && m.e.r === hi + 5 && m.e.c === 8; }));
            var wsO = window._docBuildStyledSheet('sample-report', aoa);
            ok('시트에 병합이 실린다', (wsO['!merges'] || []).length >= mg.length);
            var cw = (wsO['!cols'] || []).slice(9, 19).map(function (c) { return c.wch; });
            ok('엑셀 오른쪽 10열(9P 자리) 같은 폭', cw.length === 10 && cw.every(function (w) { return w === cw[0]; }), cw.join(','));
            var gNote = (wsO[XLSX.utils.encode_cell({ r: hi, c: 17 })] || {}).c;
            ok('엑셀 Gamut 머리글에 메모(말풍선)', !!(gNote && gNote[0] && /Color Gamut \(%NTSC\)/.test(gNote[0].t)), JSON.stringify(gNote));
            var srp = window._docSampleReportFields('sample-report');
            ok('원본저장(워드) 페이로드에 광학 표', !!(srp.optical && srp.optical.rows.length === aoa.length - 1 && srp.optical.rows[0][4] === 'Dim'),
               srp.optical && srp.optical.rows.length);
            ok('워드 페이로드 병합은 제목 줄을 뺀 위치', !!(srp.optical && srp.optical.merges.some(function (m) { return m.s.r === hi + 1 && m.s.c === 0 && m.e.r === hi + 4; })));
            ok('9P 번호 칸은 머리글 색', !!(wsO[XLSX.utils.encode_cell({ r: hi + 4, c: 9 })] || {}).s && !!wsO[XLSX.utils.encode_cell({ r: hi + 4, c: 9 })].s.fill);
            window._docOpticalToggleAll(); await sleep(30);
            t = tbl();
            ok('전체 회차 보기 — 입력칸 없음(읽기 전용)', t && !t.querySelector('input[data-doc-opt]'));
            ok('전체 회차 보기 — 회차 열', /PROTO A/.test(t.textContent));
            window._docOpticalToggleAll(); await sleep(30);
            window._docOpticalRemove('sample-report', 1); await sleep(30);
            eq('삭제 뒤 2건', ((window.tabData.documents['sample-report@PROTO A'] || {}).opticalLogs || []).length, 2);
            ok('번호가 다시 매겨진다(SPL.3 없음)', !/SPL\.3/.test(tbl().textContent));

            // 2026-12-07 사용자 신고 "TXT 여러 개 올리면 올리는 중으로 멈춤" — NAS 에 같은 이름이 이미 있으면
            // 끝에 confirm 을 띄워 멈췄다. 여기선 진짜 _dgUploadBlob 을 쓰고 가짜는 fetch(/doc/list·/doc/put) 경계만.
            LOG.push('── G. NAS 에 같은 이름이 이미 있을 때(확인창 없이 끝까지) ──');
            window._dgUploadBlob = keep.up;
            var confirms = 0, puts = [], listed = {};
            window.confirm = function () { confirms++; return true; };
            await window._docOpticalImportFiles('sample-report', [
                new File([utf16(report('T003', ['200.00', '210.00', '255.00'], 150, ['0.3050', '0.3350', '320.0'], ['0.6794', '0.2605', '0.1428', '0.3156', '0.6783', '0.0618'], '95.1', false))], 'T003_Final_Report.txt'),
                new File([utf16(report('T004', ['201.00', '211.00', '255.00'], 151, ['0.3051', '0.3351', '321.0'], ['0.6794', '0.2605', '0.1428', '0.3156', '0.6783', '0.0618'], '95.1', false))], 'T004_Final_Report.txt')
            ]);
            var pi = window._docOpticalPending.items;
            listed['PROTO A_T003_Final_Report.txt'] = new Blob([pi[0].reportText]).size;       // 같은 파일
            listed['PROTO A_T004_Final_Report.txt'] = new Blob([pi[1].reportText]).size + 5;   // 같은 이름, 다른 내용(재측정)
            var realFetch = window.fetch;
            window.fetch = function (u) {
                u = String(u);
                if (/\/doc\/list\?/.test(u)) return Promise.resolve(new Response(JSON.stringify({ ok: true, files: Object.keys(listed).map(function (k) { return { name: k, size: listed[k] }; }) })));
                if (/\/doc\/put\?/.test(u)) {
                    var nm = decodeURIComponent((u.match(/name=([^&]+)/) || [])[1] || ''); puts.push(nm);
                    var ex = Object.prototype.hasOwnProperty.call(listed, nm);
                    return Promise.resolve(new Response(JSON.stringify(ex ? { ok: false, exists: true } : { ok: true, name: nm }), { status: ex ? 409 : 200 }));
                }
                return realFetch.apply(this, arguments);
            };
            try { await window._docOpticalApply(); } finally { window.fetch = realFetch; }
            await sleep(30);
            eq('확인창 0번', confirms, 0);
            ok('미리보기 창이 닫혔다(멈추지 않음)', document.getElementById('docopt-overlay').style.display === 'none');
            ok('같은 파일(T003)은 다시 안 올린다', puts.indexOf('PROTO A_T003_Final_Report.txt') < 0, JSON.stringify(puts));
            ok('내용이 다른 T004 는 _2 로 따로 올린다(덮어쓰지 않음)', puts.indexOf('PROTO A_T004_Final_Report_2.txt') >= 0, JSON.stringify(puts));
            var rowsG = (window.tabData.documents['sample-report@PROTO A'] || {}).opticalLogs || [];
            eq('2건 더 들어와 4건', rowsG.length, 4);
            eq('T003 은 NAS 에 있던 파일에 연결', ((rowsG[2] || {}).files || [])[0] && rowsG[2].files[0].name, 'PROTO A_T003_Final_Report.txt');

            // ☑ 2026-12-07 사용자 요청 — 점검표 열 전체 선택/해제 + 시제품·보증 열쇠 분리
            LOG.push('── H. 점검표 열 전체 선택 · 해제 ──');
            var dF = (window.tabData.documents['sample-report@PROTO A'] || {}).fields || {};
            var chip = body.querySelector('[data-doc-chkall$="\u0001점검요청"]');
            ok('머리글에 점검 V 가 있다(전체 선택 줄은 없음)', !!chip && chip.tagName === 'TH' && /^점검V$/.test(chip.textContent) && !body.querySelector('.doc-chkall-row'), chip && chip.textContent);
            var tblC = chip && chip.closest('table');
            var colCells = function (tail) { return [].slice.call(tblC.querySelectorAll('[data-doc-chk]')).filter(function (x) { return x.getAttribute('data-doc-chk').slice(-tail.length) === tail; }); };
            var reqN = colCells('|점검요청').length;
            ok('점검요청 칸이 여러 개', reqN > 1, reqN);
            chip.click(); await sleep(20);
            eq('한 번 누르면 그 열 전부 켜짐', colCells('|점검요청').filter(function (x) { return x.classList.contains('on'); }).length, reqN);
            ok('켜진 칸은 V, 머리글 V 도 켜진 모습', colCells('|점검요청')[0].textContent === 'V' && chip.classList.contains('on'));
            colCells('|점검요청')[0].click();
            ok('한 칸을 끄면 머리글 V 도 꺼진다', !chip.classList.contains('on') && colCells('|점검요청')[0].textContent === '');
            colCells('|점검요청')[0].click();
            eq('다른 열(해당없음)은 그대로', colCells('|해당없음').filter(function (x) { return x.classList.contains('on'); }).length, 0);
            chip.click(); await sleep(20);
            eq('다시 누르면 전부 해제', colCells('|점검요청').filter(function (x) { return x.classList.contains('on'); }).length, 0);
            dF = (window.tabData.documents['sample-report@PROTO A'] || {}).fields || {};
            eq('해제 뒤 저장 값도 없음', Object.keys(dF).filter(function (k) { return /\|점검요청$/.test(k); }).length, 0);
            var protoChip = body.querySelector('[data-doc-chkall$="\u0001시제품:합격"]');
            protoChip.click(); await sleep(20);
            var pN = colCells('|시제품:합격').length;
            ok('시제품 합격 전체 켜짐', pN > 0 && colCells('|시제품:합격').every(function (x) { return x.classList.contains('on'); }), pN);
            eq('보증 합격 열은 같이 안 켜진다(열쇠 분리)', colCells('|합격').filter(function (x) { return x.classList.contains('on'); }).length, 0);
            window._docRender(); await sleep(30);
            body = document.getElementById('doc-page-body');
            tblC = body.querySelector('[data-doc-chkall$="\u0001점검요청"]').closest('table');
            eq('다시 그려도 보증 합격은 꺼진 채', colCells('|합격').filter(function (x) { return x.classList.contains('on'); }).length, 0);
            ok('엑셀 DATA 의 시제품 열에 합격', /\|합격\|\|/.test(window._docToAoa('sample-report').map(function (r) { return r.join('|'); }).join('\n')));
        } catch (e) {
            ok('예외 없이 끝까지', false, e && e.stack);
        } finally {
            if (opt.keep) {   // 화면 캡처용 — 합성 데이터를 그대로 두고 9포인트를 접어 표를 보여 준다
                window._docState.opticalPtsOpen = !!opt.pts; window._docRender();
                var sec = document.querySelector('#doc-page-body table.doc-opt'); if (sec) sec.scrollIntoView();
                LOG.push('결과: ' + OK + ' 통과 / ' + FAIL + ' 실패 (keep)'); console.log(LOG.join('\n'));
                return { ok: OK, fail: FAIL, log: LOG };
            }
            window.saveToGoogleDrive = keep.save; window.autoSaveCurrentSnapshot = keep.auto; window.collectTabData = keep.collect;
            window.projectMeta = keep.meta; window.tabData = keep.tab; window._docState = keep.st;
            window._dgUploadBlob = keep.up; window.confirm = keep.conf; window.mcActiveUnit = keep.unit;
            window._docOpticalPending = null;
            var o1 = document.getElementById('docopt-overlay'); if (o1) o1.style.display = 'none';
            try { window._docState.opticalPtsOpen = false; } catch (e) { /* 무시 */ }
        }
        LOG.push('결과: ' + OK + ' 통과 / ' + FAIL + ' 실패');
        console.log(LOG.join('\n'));
        return { ok: OK, fail: FAIL, log: LOG };
    };
})();
