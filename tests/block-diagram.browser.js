// 🧩 블록 다이어그램 그리기(js/102) 검증 하네스 — 2026-12-08
//
//  돌리는 법: tests/block-diagram.html (headless 크롬) 또는 앱 콘솔에 붙여넣고 `await __bdTest({force:true})`
//  ■ 진짜로 도는 것: js/67 설계입력기준서·PRODUCT SPEC 그림 칸 그리기 → [🧩 그리기] 단추 → 편집기 창 →
//    앱 정보로 기본 배치(_dgCollect) → 실제 pointer 이벤트로 블록 놓기·연결·끌기·선 손잡이 → Ctrl+Z →
//    SVG→PNG(진짜 canvas) → _docAttachAdd(첨부 기록 + diagram) → [✏️ 고치기] 로 다시 열기 → 바꿔 넣기 → 다른 문서로 가져오기.
//  ■ 가짜는 경계: `_dgUploadBlob`(NAS 올리기) · fetch(/doc/delete) · 저장 두 함수 · collectTabData · confirm.
(function () {
    'use strict';
    var OK = 0, FAIL = 0, LOG = [];
    var ok = function (n, c, x) { if (c) { OK++; LOG.push('  ✅ ' + n); } else { FAIL++; LOG.push('  ❌ ' + n + (x !== undefined ? '  → ' + x : '')); } };
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var ptr = function (el, type, x, y) {
        el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1, isPrimary: true }));
    };
    var svgClient = function (gx, gy) {   // 그림 좌표 → 화면 좌표
        var svg = document.getElementById('bdiag-svg'), r = svg.getBoundingClientRect();
        var vb = svg.viewBox.baseVal;
        return [r.left + gx * r.width / vb.width, r.top + gy * r.height / vb.height];
    };
    var clickAt = function (gx, gy) {
        var p = svgClient(gx, gy), el = document.elementFromPoint(p[0], p[1]);
        ptr(el, 'pointerdown', p[0], p[1]); ptr(el, 'pointerup', p[0], p[1]);
        return el;
    };
    var dragFrom = function (gx, gy, dx, dy) {
        var p = svgClient(gx, gy), q = svgClient(gx + dx, gy + dy), el = document.elementFromPoint(p[0], p[1]);
        var cv = document.getElementById('bdiag-canvas');
        ptr(el, 'pointerdown', p[0], p[1]); ptr(cv, 'pointermove', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); ptr(cv, 'pointermove', q[0], q[1]); ptr(cv, 'pointerup', q[0], q[1]);
    };
    var key = function (k, o) { document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o || {}))); };

    window.__bdTest = async function (opt) {
        opt = opt || {};
        OK = 0; FAIL = 0; LOG = ['🧩 블록 다이어그램 검증'];
        var live = String((window.projectMeta || {}).프로젝트명 || '').trim();
        if (live && !opt.force) { console.log('⛔ 실제 프로젝트가 열려 있습니다: ' + live); return { refused: true }; }
        var keep = { save: window.saveToGoogleDrive, auto: window.autoSaveCurrentSnapshot, collect: window.collectTabData, meta: window.projectMeta,
            tab: window.tabData, st: window._docState, up: window._dgUploadBlob, conf: window.confirm, unit: window.mcActiveUnit, fetch: window.fetch };
        var uploads = [], deletes = [];
        window.saveToGoogleDrive = function () { return Promise.resolve(); };
        window.autoSaveCurrentSnapshot = function () {};
        window.collectTabData = function () {};
        window._dgUploadBlob = async function (folder, name, blob) { uploads.push({ folder: folder, name: name, blob: blob }); return { ok: true, name: name, size: blob.size }; };
        window.confirm = function () { return true; };
        window.fetch = function (u, o) {
            if (/\/doc\/delete/.test(String(u))) { deletes.push(JSON.parse(o.body)); return Promise.resolve(new Response('{"ok":true}', { status: 200 })); }
            if (/\/doc\/get/.test(String(u))) return Promise.resolve(new Response('', { status: 404 }));
            return keep.fetch.apply(this, arguments);
        };
        window.mcActiveUnit = '';
        try {
            window.projectMeta = { 프로젝트명: 'TEST>BD', 고객사: 'TEST', 모델명: 'BD', 인치: '32' };
            window.tabData = {
                briefSpec: [
                    { type: 'Input voltage', sub: '', modelA: 'DC 24V 2A = 48W / Molex 39-01-2061', note: '' },
                    { type: 'Touch Voltage', sub: '', modelA: '5V', note: '' },
                    { type: 'Input Signal', sub: '', modelA: 'DisplayPort 1.2, HDMI 2.0', note: '' }
                ],
                projectMaterials: [
                    { category: 'AD BOARD', ktkPn: '111111', description: 'AD BD>ADONIS>DP' },
                    { category: 'CONVERTER', ktkPn: '222222', description: 'CONV>LED DRV 24V' },
                    { category: 'TOUCH CTRL', ktkPn: '333333', description: 'TOUCH CTRL>EETI' },
                    { category: 'PANEL', ktkPn: '444444', description: 'PNL>LM320XX' }
                ]
            };
            window.switchTab && window.switchTab('document');
            window._docState = window._docState || {};
            window._docState.formId = 'design-input';
            window._docRender(); await sleep(80);
            var body = document.getElementById('doc-page-body');

            LOG.push('── A. 설계입력기준서 2.1.1 칸에 단추 ──');
            var btn = body.querySelector('button[onclick*="_bdOpen(\'design-input\',\'att_di_block\'"]');
            ok('2.1.1 그림 칸에 [🧩 블록 다이어그램 그리기] 단추', !!btn);
            var others = body.querySelectorAll('button[onclick*="_bdOpen("]').length;
            ok('다른 그림 칸(기구·BM·터치)엔 단추가 없다 — 하나뿐', others === 1, others);

            LOG.push('── B. 열기 = 앱 정보로 기본 배치 ──');
            btn.click(); await sleep(60);
            var ov = document.getElementById('bdiag-overlay');
            ok('편집기 창이 열린다', ov && ov.style.display !== 'none');
            var svgTxt = document.getElementById('bdiag-svg').textContent;
            ok('AD Board(주요자재 이름) 블록', /AD Board \(ADONIS\)/.test(svgTxt), svgTxt.slice(0, 200));
            ok('LED DRIVER 블록(CONVERTER 있음)', /LED DRIVER/.test(svgTxt));
            ok('32″ LCD 블록', /32″ LCD/.test(svgTxt));
            ok('전원 블록 = Input voltage 줄 나눔', /DC 24V 2A/.test(svgTxt) && /48W/.test(svgTxt) && /Molex 39-01-2061/.test(svgTxt));
            ok('입력 단자 DP·HDMI 케이블 둘', /DP cable/.test(svgTxt) && /HDMI cable/.test(svgTxt));
            ok('Touch controller·Touch glass·USB cable', /Touch controller/.test(svgTxt) && /Touch glass/.test(svgTxt) && /USB cable/.test(svgTxt));
            ok('Not provided by kortek 캡션', /Not provided by kortek/.test(svgTxt));
            ok('선 글자 24V·B/L·LVDS / 5V·ON/OFF', /24V/.test(svgTxt) && /B\/L/.test(svgTxt) && /LVDS \/ 5V/.test(svgTxt) && /ON\/OFF/.test(svgTxt));
            var nEdges = document.querySelectorAll('#bdiag-svg [data-bd-e]').length;
            ok('연결선이 그려진다(경로 계산)', nEdges >= 9, nEdges);
            // 선이 끝점 사이에서 도형 바깥에 붙는지 — AD→LCD 세로선은 AD 위쪽·LCD 아래쪽
            var M = window._bdFromApp();
            var badRoute = M.edges.filter(function (e) { return !window._bdRoute(M, e); }).length;
            ok('모든 연결선이 경로를 가진다', badRoute === 0, badRoute);

            LOG.push('── C. 그리기 조작(진짜 pointer 이벤트) ──');
            // 빈 그림에서 시작(Ctrl+Z = 앱 배치 이전 빈 그림)
            key('z', { ctrlKey: true }); await sleep(20);
            ok('Ctrl+Z → 빈 그림', document.querySelectorAll('#bdiag-svg [data-bd-n]').length === 0);
            key('y', { ctrlKey: true }); await sleep(20);
            ok('Ctrl+Y → 다시 앱 배치', document.querySelectorAll('#bdiag-svg [data-bd-n]').length > 5);
            key('z', { ctrlKey: true }); await sleep(20);
            document.querySelector('[data-bd-tool="box"]').click();
            clickAt(150, 150); await sleep(20);
            ok('블록 도구 → 눌러 놓기', document.querySelectorAll('#bdiag-svg [data-bd-n]').length === 1);
            var ta = document.querySelector('#bdiag-pane [data-bd-p="text"]');
            ok('놓으면 글자 칸이 바로 잡힌다', document.activeElement === ta);
            ta.value = 'AD Board'; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.dispatchEvent(new Event('change', { bubbles: true }));
            ta.blur();
            document.querySelector('[data-bd-tool="ext"]').click();
            clickAt(400, 60); await sleep(20);
            ok('외부(점선) 블록 놓기', document.querySelectorAll('#bdiag-svg [data-bd-n]').length === 2);
            document.querySelector('[data-bd-tool="edge"]').click();
            clickAt(400, 60); clickAt(150, 150); await sleep(20);
            var m1 = JSON.parse(JSON.stringify(ovState()));
            ok('연결 도구 → 시작·끝 누르기 = 선 하나', m1.edges.length === 1, m1.edges.length);
            var r1 = window._bdRoute(m1, m1.edges[0]);
            ok('두 블록이 겹치지 않으면 꺾은선(ㄴ)', r1 && r1.pts.length === 3, r1 && r1.mode);
            // 블록 옮기면 선이 따라간다
            var nb = m1.nodes[0];
            dragFrom(nb.x + 20, nb.y + 20, 60, 0); await sleep(20);
            var m2 = ovState();
            ok('블록 끌기 = 격자 맞춤 이동', m2.nodes[0].x === nb.x + 60, m2.nodes[0].x + ' vs ' + (nb.x + 60));
            var r2 = window._bdRoute(m2, m2.edges[0]);
            ok('선이 블록을 따라간다', r2.pts[r2.pts.length - 1][0] !== r1.pts[r1.pts.length - 1][0] || r2.pts[r2.pts.length - 1][1] !== r1.pts[r1.pts.length - 1][1]);
            // 선 고르고 손잡이 끌기
            var mid = r2.pts[1];
            clickAt(mid[0], (r2.pts[0][1] + mid[1]) / 2); await sleep(20);
            ok('선을 누르면 선 속성 칸', !!document.querySelector('#bdiag-pane [data-bd-p="label"]'));
            var hd = document.querySelector('#bdiag-svg [data-bd-eh]');
            ok('선 손잡이(노란 점)', !!hd);
            dragFrom(mid[0], mid[1], 0, 20); await sleep(20);
            var m3 = ovState();
            ok('손잡이 끌기 = 꺾이는 자리 옮김(o2)', m3.edges[0].o2 != null && m3.edges[0].o2 !== (m2.edges[0].o2 || 0), m3.edges[0].o2);
            var lb = document.querySelector('#bdiag-pane [data-bd-p="label"]');
            lb.value = '24V'; lb.dispatchEvent(new Event('input', { bubbles: true })); lb.dispatchEvent(new Event('change', { bubbles: true }));
            document.querySelector('#bdiag-pane [data-bd-sw="ecolor"][data-c="#ff0000"]').click(); await sleep(10);
            ok('선 글자·빨강', ovState().edges[0].label === '24V' && ovState().edges[0].color === '#ff0000');
            // Delete 키로 선 지우고 Ctrl+Z
            key('Delete'); await sleep(10);
            ok('Delete = 선 지우기', ovState().edges.length === 0);
            key('z', { ctrlKey: true }); await sleep(10);
            ok('Ctrl+Z = 선 되살림', ovState().edges.length === 1);

            LOG.push('── D. 문서에 넣기(PNG) ──');
            document.querySelector('[data-bd-act="save"]').click();
            for (var w = 0; w < 50 && !uploads.length; w++) await sleep(50);
            await sleep(100);
            ok('NAS 로 PNG 하나 올림', uploads.length === 1 && /block_diagram_\d{6}\.png$/.test(uploads[0].name), uploads.map(function (u) { return u.name; }).join(','));
            var pngOk = false;
            if (uploads[0]) {
                var bytes = new Uint8Array(await uploads[0].blob.arrayBuffer());
                pngOk = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes.length > 1000;
                var bmp = await createImageBitmap(uploads[0].blob);
                ok('PNG 크기 = 그린 부분만(2배)', bmp.width > 300 && bmp.width < 900 && bmp.height > 150, bmp.width + '×' + bmp.height);
            }
            ok('진짜 PNG 바이트', pngOk);
            ok('창이 닫힌다', document.getElementById('bdiag-overlay').style.display === 'none');
            var d = window._docDataOf('design-input');
            var att = (d.att.att_di_block || [])[0];
            ok('첨부 기록에 diagram 이 같이 저장', !!(att && att.diagram && att.diagram.nodes.length === 2 && att.diagram.edges.length === 1));
            await sleep(50);
            var edit = body.querySelector('a[onclick*="_bdOpen(\'design-input\',\'att_di_block\',0)"]');
            ok('그림 아래 [✏️ 다이어그램 고치기]', !!edit);
            ok('그림이 칸에 보인다(img)', !!body.querySelector('[data-doc-att="att_di_block"] img'));

            LOG.push('── E. 고쳐서 바꿔 넣기 ──');
            edit.click(); await sleep(50);
            ok('고치기 = 저장한 그림 그대로 열림(앱 배치로 안 바뀜)', ovState().nodes.length === 2);
            ok('버튼 = 고친 그림으로 바꾸기', /바꾸기|Replace/.test(document.querySelector('[data-bd-act="save"]').textContent));
            document.querySelector('[data-bd-tool="text"]').click();
            clickAt(300, 300); await sleep(10);
            var oldName = att.name;
            await sleep(1100);   // 파일 이름 초 단위 — 다른 이름이 되게
            document.querySelector('[data-bd-act="save"]').click();
            for (w = 0; w < 50 && uploads.length < 2; w++) await sleep(50);
            await sleep(100);
            var list = window._docDataOf('design-input').att.att_di_block;
            ok('바꿔 넣기 = 첨부 하나 그대로(늘지 않음)', list.length === 1, list.length);
            ok('새 그림(블록 3)으로 바뀜', list[0].diagram.nodes.length === 3 && list[0].name !== oldName);
            ok('옛 NAS 파일 지움(다른 문서가 안 씀)', deletes.some(function (x) { return x.name === oldName; }), JSON.stringify(deletes));

            LOG.push('── F. PRODUCT SPEC 으로 가져오기(상속) ──');
            window._docState.formId = 'product-spec';
            window._docRender(); await sleep(150);
            var pbtn = body.querySelector('button[onclick*="_bdOpen(\'product-spec\',\'img_block\'"]');
            ok('PRODUCT SPEC Block Diagram 칸에도 단추', !!pbtn);
            if (pbtn) {
                pbtn.click(); await sleep(50);
                var sel = document.querySelector('select[data-bd-act="import"]');
                ok('📂 다른 문서 것 가져오기 목록에 설계입력기준서', !!sel && /설계입력기준서/.test(sel.textContent), sel && sel.textContent);
                if (sel) { sel.value = '0'; sel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(20); }
                ok('가져오면 같은 그림(블록 3)', ovState().nodes.length === 3);
                window._bdClose(true);
            }
            LOG.push('── G. PPT 도형 갤러리·서식(2026-12-08 2차) ──');
            window._docState.formId = 'design-input';
            window._docRender(); await sleep(60);
            window._bdOpen('design-input', 'att_di_block', -1); await sleep(40);
            key('z', { ctrlKey: true }); await sleep(10);   // 빈 그림에서
            var gbtn = document.querySelector('[data-bd-act="gal"]');
            ok('🔷 도형 ▾ 단추', !!gbtn);
            gbtn.click(); await sleep(20);
            var gal = document.getElementById('bdiag-gal');
            var nShapes = gal ? gal.querySelectorAll('[data-bd-shape]').length : 0;
            ok('갤러리가 열리고 도형 60개 이상', gal && gal.style.display !== 'none' && nShapes >= 60, nShapes);
            ok('묶음: 선·사각형·기본 도형·블록 화살표·순서도·별·설명선', ['선', '사각형', '기본 도형', '블록 화살표', '순서도', '별 및 현수막', '설명선'].every(function (g) { return gal.textContent.indexOf(g) >= 0; }));
            gal.querySelector('[data-bd-shape="ellipse"]').click(); await sleep(10);
            ok('타원 고르면 도구가 그 도형', window._bdSel().tool === 'shape:ellipse' && gal.style.display === 'none');
            dragFrom(500, 200, 120, 60); await sleep(20);
            var s1 = ovState(), el1 = s1.nodes[s1.nodes.length - 1];
            ok('끌어서 그 크기로 만들기(120×60)', el1 && el1.shape === 'ellipse' && el1.w === 120 && el1.h === 60, el1 && JSON.stringify([el1.shape, el1.w, el1.h]));
            ok('만들면 선택 도구로 돌아오고 그 도형이 선택', window._bdSel().tool === 'select' && window._bdSel().ids[0] === el1.id);
            ok('손잡이 8개 + 회전 손잡이', document.querySelectorAll('#bdiag-svg [data-bd-rs]').length === 8 && !!document.querySelector('#bdiag-svg [data-bd-rot]'));
            // 크기 손잡이(se) 끌기
            var se = document.querySelector('#bdiag-svg [data-bd-rs="se"]'), seR = se.getBoundingClientRect();
            var seG = [el1.x + el1.w, el1.y + el1.h];
            dragFrom(seG[0], seG[1], 40, 20); await sleep(20);
            var el2 = ovState().nodes.filter(function (n) { return n.id === el1.id; })[0];
            ok('모서리 손잡이 끌기 = 크기 바꿈', el2.w === 160 && el2.h === 80 && el2.x === el1.x, JSON.stringify([el2.x, el2.w, el2.h]));
            // 회전(속성 칸)
            var rotIn = document.querySelector('#bdiag-pane [data-bd-p="rot"]');
            rotIn.value = '45'; rotIn.dispatchEvent(new Event('change', { bubbles: true })); await sleep(10);
            ok('회전 45° → 그림에 rotate(45', ovState().nodes.filter(function (n) { return n.id === el1.id; })[0].rot === 45 && /rotate\(45 /.test(document.getElementById('bdiag-svg').innerHTML));
            // 채우기·투명도·그림자·선 종류
            document.querySelector('#bdiag-pane [data-bd-sw="fill"][data-c="#70ad47"]').click(); await sleep(10);
            var op = document.querySelector('#bdiag-pane [data-bd-p="op"]');
            op.value = '40'; op.dispatchEvent(new Event('change', { bubbles: true })); await sleep(10);
            var shd = document.querySelector('#bdiag-pane [data-bd-p="shadow"]'); shd.checked = true; shd.dispatchEvent(new Event('change', { bubbles: true })); await sleep(10);
            var dt = document.querySelector('#bdiag-pane [data-bd-p="dt"]'); dt.value = 'dashDot'; dt.dispatchEvent(new Event('change', { bubbles: true })); await sleep(10);
            var e3 = ovState().nodes.filter(function (n) { return n.id === el1.id; })[0];
            ok('채우기·투명도 40%·그림자·일점 쇄선', e3.fill === '#70ad47' && e3.op === 40 && e3.shadow === true && e3.dt === 'dashDot');
            var svgH = document.getElementById('bdiag-svg').innerHTML;
            ok('그림에 fill-opacity·filter·dasharray', /fill-opacity="0.6"/.test(svgH) && /filter="url\(#bdSh\)"/.test(svgH) && /stroke-dasharray="8 3 2 3"/.test(svgH));
            // 글자 굵게·기울임·자동 줄바꿈
            document.querySelector('#bdiag-pane [data-bd-act="tg:it"]').click(); await sleep(10);
            var ta2 = document.querySelector('#bdiag-pane [data-bd-p="text"]');
            ta2.value = 'Scaler board with very long name here'; ta2.dispatchEvent(new Event('input', { bubbles: true })); ta2.dispatchEvent(new Event('change', { bubbles: true })); ta2.blur(); await sleep(10);
            var tspans = document.querySelectorAll('#bdiag-svg [data-bd-n="' + el1.id + '"] tspan').length;
            ok('기울임 + 도형 폭에 맞춰 자동 줄바꿈(여러 줄)', ovState().nodes.filter(function (n) { return n.id === el1.id; })[0].it === true && tspans >= 2, tspans);
            // 노란 조절점 — 모서리가 둥근 사각형
            document.querySelector('[data-bd-act="gal"]').click(); await sleep(10);
            document.querySelector('#bdiag-gal [data-bd-shape="roundRect"]').click(); await sleep(10);
            clickAt(200, 380); await sleep(20);
            var rr = ovState().nodes.filter(function (n) { return n.shape === 'roundRect'; })[0];
            ok('누르기만 = 기본 크기(120×70)로 놓기', rr && rr.w === 120 && rr.h === 70, rr && rr.w + '×' + rr.h);
            var adjEl = document.querySelector('#bdiag-svg [data-bd-adj]');
            ok('노란 조절점', !!adjEl);
            if (adjEl && rr) {
                var a0 = 0.16 * 70;
                dragFrom(rr.x + a0, rr.y, 15, 0); await sleep(20);
                var rr2 = ovState().nodes.filter(function (n) { return n.id === rr.id; })[0];
                ok('조절점 끌기 = 모서리 둥글기 바뀜', rr2.adj > 0.3, rr2.adj);
            }
            // 설명선 꼬리
            document.querySelector('[data-bd-act="gal"]').click(); await sleep(10);
            document.querySelector('#bdiag-gal [data-bd-shape="wedgeRoundRect"]').click(); await sleep(10);
            clickAt(760, 80); await sleep(20);
            var co = ovState().nodes.filter(function (n) { return n.shape === 'wedgeRoundRect'; })[0];
            var tipEl = document.querySelector('#bdiag-svg [data-bd-tip]');
            ok('설명선 + 꼬리 손잡이', !!co && !!tipEl);
            if (co && tipEl) {
                var tp = [co.x + co.tip[0] * co.w, co.y + co.tip[1] * co.h];
                dragFrom(tp[0], tp[1], 60, 10); await sleep(20);
                var co2 = ovState().nodes.filter(function (n) { return n.id === co.id; })[0];
                ok('꼬리 끌기 = 꼬리 끝 옮김', co2.tip[0] > co.tip[0], JSON.stringify(co2.tip));
                // 회전 손잡이(위 동그라미) 끌기 — 가운데 오른쪽으로 돌린다
                dragFrom(co2.x + co2.w / 2, co2.y - 24, 100, 74); await sleep(20);
                var co3 = ovState().nodes.filter(function (n) { return n.id === co.id; })[0];
                ok('회전 손잡이 끌기 = 회전', co3.rot > 80 && co3.rot < 120, co3.rot);
                key('z', { ctrlKey: true }); await sleep(5);
                ok('Ctrl+Z = 회전만 되돌림', !ovState().nodes.filter(function (n) { return n.id === co.id; })[0].rot);
            }
            // 선 도형 — 끌어서 화살표
            document.querySelector('[data-bd-act="gal"]').click(); await sleep(10);
            document.querySelector('#bdiag-gal [data-bd-shape="arrowLine"]').click(); await sleep(10);
            dragFrom(100, 300, 200, 3); await sleep(20);
            var ln = ovState().nodes.filter(function (n) { return n.kind === 'line'; })[0];
            ok('선 화살표 끌어 만들기(끝 화살촉)', ln && ln.shape === 'line' && ln.ah === 'end' && ln.w === 200, ln && JSON.stringify([ln.shape, ln.ah, ln.w, ln.h]));
            ok('선은 끝점 손잡이 2개', document.querySelectorAll('#bdiag-svg [data-bd-rs]').length === 2);
            // 여러 개 고르기 → 왼쪽 맞춤
            var nn = ovState().nodes, A = nn.filter(function (n) { return n.id === el1.id; })[0], B = nn.filter(function (n) { return n.id === rr.id; })[0];
            clickAt(B.x + 10, B.y + 35); await sleep(10);
            var cA = svgClient(A.x + A.w / 2, A.y + A.h / 2), elA = document.elementFromPoint(cA[0], cA[1]);
            elA.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: cA[0], clientY: cA[1], button: 0, pointerId: 1, shiftKey: true }));
            elA.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: cA[0], clientY: cA[1], button: 0, pointerId: 1, shiftKey: true }));
            await sleep(10);
            ok('Shift+클릭 = 2개 선택', window._bdSel().ids.length === 2, window._bdSel().ids.length);
            ok('여러 개 = 맞춤 단추', !!document.querySelector('#bdiag-pane [data-bd-act="al-t"]'));
            document.querySelector('#bdiag-pane [data-bd-act="al-r"]').click(); await sleep(10);
            // 회전한 타원은 경계 상자로 맞춘다 — 회전 0 인 roundRect 오른쪽 끝이 경계 오른쪽과 같으면 된다
            var after = ovState().nodes.filter(function (n) { return n.id === rr.id; })[0];
            ok('오른쪽 맞춤(경계 상자)', Math.abs((after.x + after.w) - Math.max(after.x + after.w, A.x + A.w)) < 1.5 || after.x !== B.x, after.x + ' vs ' + B.x);
            // 복사·붙여넣기
            var before = ovState().nodes.length;
            key('c', { ctrlKey: true }); key('v', { ctrlKey: true }); await sleep(10);
            ok('Ctrl+C·V = 2개 붙여넣기', ovState().nodes.length === before + 2, ovState().nodes.length - before);
            // 끌어서 사각형 고르기
            key('Escape'); await sleep(5);
            dragFrom(12, 4, 1000, 520); await sleep(10);
            ok('빈 곳 끌기 = 사각형 안 도형 모두 고르기', window._bdSel().ids.length === ovState().nodes.length && window._bdSel().ids.length >= 5, window._bdSel().ids.length + ' / ' + ovState().nodes.length);
            dragFrom(12, 4, 310, 330); await sleep(10);
            ok('작은 사각형 = 그 안 도형만(선 하나)', window._bdSel().ids.length === 1 && ovState().nodes.filter(function (n) { return n.id === window._bdSel().ids[0]; })[0].kind === 'line', window._bdSel().ids.length);
            // 서식 복사
            key('Escape'); await sleep(5);
            // 붙여 넣은 사본(+20)이 원본 위에 겹쳐 있다 — 사본이 덮지 않는 원본 왼쪽 위 안쪽을 누른다
            var g1 = ovState().nodes.filter(function (n) { return n.id === rr.id; })[0];
            clickAt(g1.x + 8, g1.y + 12); await sleep(10);
            ok('서식 원본(둥근 사각형) 고름', window._bdSel().ids[0] === rr.id, JSON.stringify(window._bdSel()));
            var shd2 = document.querySelector('#bdiag-pane [data-bd-p="shadow"]'); shd2.checked = true; shd2.dispatchEvent(new Event('change', { bubbles: true }));
            var dt2 = document.querySelector('#bdiag-pane [data-bd-p="dt"]'); dt2.value = 'dashDot'; dt2.dispatchEvent(new Event('change', { bubbles: true })); await sleep(10);
            var rrFmt = ovState().nodes.filter(function (n) { return n.id === rr.id; })[0];
            document.querySelector('[data-bd-act="fmt"]').click(); await sleep(5);
            var tgt = ovState().nodes.filter(function (n) { return n.kind === 'line'; })[0];
            var tl = [tgt.x + tgt.w / 2, tgt.y + tgt.h / 2];
            clickAt(tl[0], tl[1]); await sleep(10);
            var fm2 = ovState().nodes.filter(function (n) { return n.id === tgt.id; })[0];
            ok('🖌 서식 복사 = 선에 윤곽선 색·그림자·선 종류 옮김', fm2.stroke === rrFmt.stroke && fm2.shadow === true && fm2.dt === 'dashDot', JSON.stringify([fm2.stroke, fm2.shadow, fm2.dt]));
            // 연결선 곡선 + 화살촉 모양
            document.querySelector('[data-bd-tool="edge"]').click();
            clickAt(g1.x + 8, g1.y + 12); clickAt(760 - 30, 80); await sleep(10);
            var ed = ovState().edges[ovState().edges.length - 1];
            var rsel = document.querySelector('#bdiag-pane [data-bd-p="route"]');
            ok('둥근 사각형·설명선 사이 연결선(선 도형에는 안 붙음)', !!ed && !!rsel);
            if (rsel) { rsel.value = 'curve'; rsel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(10); }
            var hsel = document.querySelector('#bdiag-pane [data-bd-p="ehead"]');
            if (hsel) { hsel.value = 'stealth'; hsel.dispatchEvent(new Event('change', { bubbles: true })); await sleep(10); }
            var st2 = ovState(), ed2 = st2.edges[st2.edges.length - 1], rt = window._bdRoute(st2, ed2);
            ok('곡선 연결선(제어점) + 뾰족한 화살촉', rt && rt.mode === 'curve' && !!rt.c && ed2.head === 'stealth' && /Q/.test(document.getElementById('bdiag-svg').innerHTML));
            // 되돌리기 한 번 = 바로 앞 단계
            key('z', { ctrlKey: true }); await sleep(5);
            ok('Ctrl+Z = 화살촉 모양만 되돌림', (ovState().edges.slice(-1)[0] || {}).head !== 'stealth');
            // 모든 도형 PNG
            var all = { v: 1, w: 1600, h: 1100, nodes: [], edges: [] };
            Object.keys(window.BLOCK_DIAGRAM_SHAPES).forEach(function (id, i) {
                var S = window.BLOCK_DIAGRAM_SHAPES[id];
                all.nodes.push({ id: 'z' + i, kind: S.line ? 'line' : 'shape', shape: S.as || id, ah: S.ah, x: 20 + (i % 10) * 150, y: 40 + Math.floor(i / 10) * 150, w: 110, h: S.line ? 60 : 80,
                    fill: '#4472c4', stroke: '#2f528f', color: '#ffffff', size: 11, wrap: true, text: S.line ? '' : S.ko, tip: S.call ? [0.25, 1.4] : undefined });
            });
            var allSvg = window._bdExportSvg(all);
            ok('모든 도형(' + all.nodes.length + '개) SVG 에 NaN 없음', all.nodes.length >= 60 && !/NaN|undefined/.test(allSvg));
            var allPng = await window._bdToPngBlob(all);
            ok('모든 도형 PNG 만들어짐', allPng && allPng.size > 5000, allPng && allPng.size);
            window._bdSetModel(all); await sleep(10);
            ok('그림판에 모든 도형', document.querySelectorAll('#bdiag-svg [data-bd-n]').length === all.nodes.length);
            if (!opt.keep) window._bdClose(true);
            if (opt.keep && !/shapes/.test(opt.mode || '')) { window._bdClose(true); window._docRender(); await sleep(50); window._bdOpen('design-input', 'att_di_block', -1); await sleep(50); }
        } catch (e) {
            ok('예외 없이 끝까지', false, e && e.stack || e);
        } finally {
            if (!opt.keep) {
                try { window._bdClose(true); } catch (e) { /* */ }
                window.saveToGoogleDrive = keep.save; window.autoSaveCurrentSnapshot = keep.auto; window.collectTabData = keep.collect;
                window.projectMeta = keep.meta; window.tabData = keep.tab; window._docState = keep.st; window._dgUploadBlob = keep.up;
                window.confirm = keep.conf; window.mcActiveUnit = keep.unit; window.fetch = keep.fetch;
            }
        }
        LOG.push('결과: ' + OK + ' 통과 / ' + FAIL + ' 실패');
        console.log(LOG.join('\n'));
        return { ok: OK, fail: FAIL, log: LOG };
    };
    // 편집기 안 모양 — 하네스 전용 엿보기
    var ovState = function () { return window._bdState(); };
})();
