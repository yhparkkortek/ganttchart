// 📄 Document 페이지(js/67) + 생성 엔진(js/66) 검증 하네스
//
//  돌리는 법: 앱을 열고 콘솔에 붙여넣은 뒤 `await __docPageTest()`
//            실제 프로젝트가 열려 있으면 **거부한다** → `await __docPageTest({force:true})`
//
//  ■ 무엇을 진짜로 돌리나
//    · js/67 은 진짜다 — `_docRender`(실제 DOM 에 그린다)·입력 위임·`_docSetField`·
//      `_docResetField`·`_docToAoa`·`_docExport` 까지 지난다.
//    · 엑셀은 **진짜 XLSX 로 만들고** 받은 바이트를 zip 으로 뜯어 시트까지 확인한다.
//    · 가짜는 **바깥 경계 넷**뿐: `XLSX.writeFile`·`PptxGenJS.writeFile`(내려받기)
//      · `fetch`(/doc/put)  · `confirm`(덮어쓰기). → **NAS 에 안 올라가고 파일도 안 받아진다.**
//
//  ■⚠️ 왜 "실제 프로젝트가 열려 있으면 거부"하나
//    `projectMeta`/`tabData` 를 합성값으로 바꿔치기한다. 실제 프로젝트가 열려 있으면
//    앱 자동저장이 그 합성값을 NAS 에 쓸 수 있다 → 저장은 킬스위치로 막고, 끝나면 되돌린다.
(function () {
    'use strict';

    var OK = 0, FAIL = 0, LOG = [];
    var ok = function (n, c, x) {
        if (c) { OK++; LOG.push('  ✅ ' + n); } else { FAIL++; LOG.push('  ❌ ' + n + (x ? '  → ' + x : '')); }
    };
    var eq = function (n, got, want) {
        ok(n + ' (' + JSON.stringify(want) + ')', String(got) === String(want), '실제: ' + JSON.stringify(got));
    };
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

    var FAKE_META = {
        프로젝트코드: 'G0000TT', 프로젝트명: 'TESTBUYER>TESTPROJ', 고객사: 'TESTBUYER',
        모델명: 'TESTPROJ', 인치: '15.6', KTKPN: '500000', KTK모델명: 'KTTEST01',
        PN_모델명: 'BTN-P>KTTEST01,TEST@VINA', 프로젝트담당자: '총괄자', HW담당자: '회로자',
        기구담당자: '기구자', FW담당자: '펌웨어자', 팀: '개발3팀'
    };
    var FAKE_TAB = {
        summary: { purpose: '시험 목적', volume: '4,000대/년', mpDate: '2026년 7월',
                   milestones: { ProtoDR: { date: '2025-09-30' }, PRA: { date: '2026-09-30' } } },
        // ⚠️ 항목 이름은 **참조 엑셀의 실제 이름**이다(실측) — 지어낸 이름으로 적으면
        //    하네스만 통과하고 앱에선 한 칸도 안 채워진다.
        briefSpec: [
            { type: 'Color coordinate(x/y)', sub: '', modelA: '0.305 / 0.335', note: 'LNW SPEC' },
            { type: 'Brightness(Centre. Min)', sub: '', modelA: '500~550', note: '' },
            { type: 'F/W Version', sub: '', modelA: 'TULW138IS02', note: '' },
            { type: 'EDID Check Sum', sub: '', modelA: 'DP 0x36', note: '' },
            { type: 'Panel', sub: '', modelA: 'Innolux TEST-L01', note: 'KTK note A' }
        ],
        projectModels: [{ materials: [
            { category: 'PANEL',         ktkPn: '131475', description: 'FOG IPS>TEST-PANEL' },
            { category: 'AD BOARD',      ktkPn: '303194', description: 'PBA-AD>TULIP-TEST' },
            { category: 'CONVERTER',     ktkPn: '303237', description: 'PBA-CNV>KCB-TEST' },
            { category: 'TOUCH / GLASS', ktkPn: '303245', description: 'TSP PCT ASSY>TEST' },
            { category: 'TOUCH CTRL',    ktkPn: '303223', description: 'PBA-T>FLAMINGO-TEST' }
        ] }],
        projectMembers3: [{ name: '영업담당', role: '영업 담당자' }]
    };

    /** 만든 .xlsx(zip)를 뜯어 시트 이름만 확인한다 — "만들었다"는 반환값은 증거가 아니다. */
    async function zipNames(buf) {
        var dv = new DataView(buf), u8 = new Uint8Array(buf), eocd = -1;
        for (var i = u8.length - 22; i >= 0 && i > u8.length - 70000; i--) {
            if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
        }
        if (eocd < 0) return null;
        var count = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true), out = [];
        for (var n = 0; n < count; n++) {
            if (dv.getUint32(off, true) !== 0x02014b50) break;
            var nl = dv.getUint16(off + 28, true);
            out.push(new TextDecoder().decode(u8.slice(off + 46, off + 46 + nl)));
            off += 46 + nl + dv.getUint16(off + 30, true) + dv.getUint16(off + 32, true);
        }
        return out;
    }

    window.__docPageTest = async function (opt) {
        opt = opt || {};
        OK = 0; FAIL = 0; LOG = [];
        LOG.push('📄 Document 페이지 검증');

        if (typeof window._docRender !== 'function') {
            console.log('❌ js/67 이 로드되지 않았습니다 (_docRender 없음).'); return { ok: 0, fail: 1 };
        }
        if (!document.getElementById('doc-page-body')) {
            console.log('❌ Document 탭이 HTML 에 없습니다 (#doc-page-body).'); return { ok: 0, fail: 1 };
        }
        var live = String((window.projectMeta || {}).프로젝트명 || '').trim();
        if (live && !opt.force) {
            console.log('⛔ 실제 프로젝트가 열려 있습니다: "' + live + '"\n'
                + '   이 하네스는 projectMeta/tabData 를 합성값으로 바꿉니다 — 앱 자동저장이 그걸\n'
                + '   NAS 에 쓸 수 있습니다. 새로고침 직후(프로젝트 안 연 상태)에 돌리세요.\n'
                + '   그래도 돌리려면: await __docPageTest({force:true})');
            return { ok: 0, fail: 0, refused: true };
        }

        var realSave = window.saveToGoogleDrive, realAuto = window.autoSaveCurrentSnapshot,
            realCollect = window.collectTabData, realToast = window.showToast,
            realMeta = window.projectMeta, realTab = window.tabData,
            realFetch = window.fetch, realConfirm = window.confirm,
            realXW = (typeof XLSX !== 'undefined') ? XLSX.writeFile : null,
            realPW = (typeof PptxGenJS !== 'undefined') ? PptxGenJS.prototype.writeFile : null,
            realState = window._docState, realUnit = window.mcActiveUnit;
        var puts = [], confirmAnswer = false, wroteX = null, wroteP = null;

        window.saveToGoogleDrive = function () { console.warn('[document-page harness] 저장 차단됨'); return Promise.resolve(); };
        window.autoSaveCurrentSnapshot = function () {};
        window.collectTabData = function () {};   // 화면을 읽어 합성값을 덮지 못하게
        window.showToast = function () {};
        window.confirm = function () { return confirmAnswer; };

        try {
            window.projectMeta = JSON.parse(JSON.stringify(FAKE_META));
            window.tabData = JSON.parse(JSON.stringify(FAKE_TAB));
            window._docState = { formId: 'proto-req', stage: 'Proto DR' };
            window._docRender();
            await sleep(60);
            var body = document.getElementById('doc-page-body');
            var q = function (k) { return body.querySelector('input[data-doc-key="' + k + '"]'); };

            // ── A. 서식이 페이지로 펼쳐지는가 ──
            LOG.push(''); LOG.push('── A. 문서 초안이 페이지에 펼쳐지는가 ──');
            var titles = [].slice.call(body.querySelectorAll('.doc-sec'))
                .map(function (d) { return d.textContent.trim(); });
            // 📦 출고이력 · 시제품 제작의뢰서 · 광학/펌웨어 · 지원 해상도 · 주요자재 · 요청사항 · 참고자료
            //    (2026-11-11: `# 지원 해상도` 가 늘어 6 → 7 — 옛 기대값이 그대로 남아 있었다)
            eq('구역 7개가 그려진다(+샘플 출고 이력·지원 해상도)', titles.length, 7);
            ok('주요자재 표가 5행이다',
               [].slice.call(body.querySelectorAll('input[data-doc-key$="|코드"]')).length === 5);
            var toolsTxt = document.getElementById('doc-header-tools').textContent;
            // 💾 [2026-11-11 사용자 요청] `🖨 문서 출력` 버튼은 **없앴다**(브라우저 Ctrl+P 로 대체)
            //    — 그 자리는 실측 원본과 같은 **Word 문서**로 저장하는 `원본저장` 이다.
            ok('헤더에 원본저장(.docx) 버튼이 있다', /원본저장/.test(toolsTxt), toolsTxt);
            ok('옛 문서 출력 버튼은 없다', !/문서 출력/.test(toolsTxt), toolsTxt);
            ok('엑셀은 옵션으로 있다', /엑셀/.test(toolsTxt), toolsTxt);
            ok('시제품 제작의뢰서엔 PPT 버튼이 없다', !/PPT/.test(toolsTxt), toolsTxt);
            // 📄 문서 고르기는 **드롭다운**이다(PARTS 와 같은 방식)
            ok('드롭다운 트리거가 있다', !!document.getElementById('doc-form-trigger'));
            window._toggleDocFormDropdown();
            var dd = document.getElementById('doc-form-dropdown');
            ok('드롭다운이 열린다', dd && dd.style.display === 'block');
            // 🙈 [2026-11-11 사용자 결정] 드롭다운엔 **보이는 서식만** — 시제품 제작의뢰서는
            //    Sample Report 가 품고 있어서 둘 다 있으면 같은 문서를 두 번 쓰는 것처럼 보였다.
            var VIS = window._docVisibleForms();
            eq('드롭다운에 보이는 문서가 전부 나온다',
               [].slice.call(dd.querySelectorAll('div')).length, VIS.length);
            ok('숨긴 서식은 드롭다운에 없다',
               (window.DOC_FORMS || []).filter(function (f) { return f.hidden; })
                   .every(function (f) { return dd.textContent.indexOf(f.label) < 0; }), dd.textContent);
            ok('숨긴 서식이 하나라도 있다(이 검사가 헛돌지 않게)',
               VIS.length < (window.DOC_FORMS || []).length);
            window._docPick('proto-req');
            // ⚠️⚠️ 두 번 속는 자리다 — ① 고르면 **다시 그려서 팝업 요소가 바뀐다**(들고 있던
            //    `dd` 는 떨어져 나간 옛 노드다) ② 새 노드는 inline `display` 가 **빈 문자열**이고
            //    안 보이게 하는 건 `.row-action-popup` **CSS** 다. 그래서 `style.display==='none'`
            //    으로 보면 **닫혀 있는데도 실패**한다 — 눈에 보이는가는 computed 로 재라.
            var dd2 = document.getElementById('doc-form-dropdown');
            ok('고르면 드롭다운이 닫힌다', dd2 && getComputedStyle(dd2).display === 'none',
               dd2 ? ('inline="' + dd2.style.display + '" computed=' + getComputedStyle(dd2).display) : 'no node');
            // ⚠️ 마지막으로 본 서식이 숨겨졌어도 **그걸 열지 않는다**(목록에 없는 문서가 뜬다)
            var keepLast = null;
            try {
                keepLast = localStorage.getItem('gantt_doc_last_form');
                localStorage.setItem('gantt_doc_last_form', 'proto-req');
            } catch (e) { /* 무시 */ }
            window._docState = { formId: null, stage: 'Proto DR' };
            window._docRender();
            ok('숨긴 서식을 기본으로 열지 않는다', window._docState.formId !== 'proto-req',
               String(window._docState.formId));
            try {                                   // 사람이 쓰던 값을 돌려 놓는다
                if (keepLast === null) localStorage.removeItem('gantt_doc_last_form');
                else localStorage.setItem('gantt_doc_last_form', keepLast);
            } catch (e) { /* 무시 */ }
            window._docPick('proto-req');           // 아래 검사들이 보는 화면으로 되돌린다
            await sleep(30);
            // 🎨 문서 스타일 — 흰 종이 + 구역 띠(원본 문서와 비슷하게)
            ok('흰 종이 영역이 있다', !!body.querySelector('.doc-paper'));
            // 🎨 구역 띠 색을 **고정 hex 로 검사하지 않는다** — 팔레트(js/21)를 따라 바뀌는 게 맞다.
            //    불변식은 "칠해져 있고, 헤더 박스와 **같은 팔레트 색**이다"(둘 다 `gen.bg`).
            //    ✍️ [2026-11-30 사용자 결정] 🔍 점검 보기를 없앴다 — 보기는 작성 하나(띠 없는 문서 제목 모양).
            ok('[작성] 보기 전환 버튼이 없다(점검 보기 제거)', !/점검/.test((document.getElementById('doc-header-tools') || document.body).innerText.replace(/점검요청/g, '')));
            ok('[작성] 점검을 달라고 해도 작성 보기다', (window._docSetView('check'), window._docView() === 'write'));
            await sleep(30); body = document.getElementById('doc-page-body');
            ok('[작성] 본문에 doc-mode-write 가 걸린다', body.classList.contains('doc-mode-write'));
            var wBg = getComputedStyle(body.querySelector('.doc-sec')).backgroundColor;
            ok('[작성] 장 제목은 띠가 아니다(배경 없음)', wBg === 'rgba(0, 0, 0, 0)' || wBg === 'transparent', wBg);
            ok('[작성] 칸 출처 글은 평소엔 숨는다', ![].slice.call(body.querySelectorAll('.doc-src-field')).filter(function (e) { return e.offsetHeight > 0; }).length);
            var wIn = body.querySelector('td > input.doc-in[data-doc-key]');
            if (wIn) {
                wIn.focus();
                // 창에 포커스가 없으면(미리보기 창이 숨어 있을 때) focus() 가 focusin 을 안 낸다 — 직접 보낸다.
                if (!document.hasFocus()) wIn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
                await sleep(20);
                var wSrc = wIn.parentNode.querySelector('.doc-src-field');
                // ✍️ 2단계: 폭이 되면 출처는 **오른쪽 여백 메모**로, 안 되면 칸 아래 쪽지로 뜬다 — 둘 중 하나.
                var hasMemo = body.classList.contains('doc-has-memo');
                var wMemo = body.querySelector('.doc-memo');
                LOG.push('  ℹ️ 본문 폭 ' + body.clientWidth + 'px → ' + (hasMemo ? (body.classList.contains('doc-has-outline') ? '목차+여백' : '여백만') : '쪽지(1단계)'));
                if (hasMemo) {
                    ok('[작성] 칸에 커서가 가면 여백 메모에 그 칸 출처가 뜬다', !!wMemo && wMemo.style.display === 'block'
                       && wMemo.innerText.indexOf((wSrc.textContent || '').replace(/\u00a0/g, '').trim().slice(0, 6)) !== -1, wMemo && wMemo.innerText);
                    ok('[작성] 여백 메모가 있을 땐 칸 아래 쪽지는 안 뜬다', wSrc.offsetHeight === 0);
                } else if (!document.hasFocus()) {
                    // 쪽지는 CSS `td:focus-within` 으로 뜬다 — 창에 포커스가 없으면 이벤트로도 흉내 낼 수 없다.
                    //    실패로 세지 않고 "못 봤다" 고 남긴다(창이 보이는 상태에서 다시 돌리면 본다).
                    LOG.push('  ℹ️ [작성] 칸 아래 출처 쪽지 — 창에 포커스가 없어 확인 못 함(창을 보이게 하고 다시 돌릴 것)');
                } else {
                    ok('[작성] 칸에 커서가 가면 그 칸의 출처가 뜬다', !!wSrc && wSrc.offsetHeight > 0);
                }
                // 칸을 고치고 나가면 그 자리에서 '직접 고침' 표시와 모아보기 숫자가 바뀐다(다시 그리지 않고)
                var wKey = wIn.getAttribute('data-doc-key');
                wIn.value = '하네스값-작성보기'; wIn.dispatchEvent(new Event('input', { bubbles: true }));
                wIn.blur();
                // ⚠️ 창에 포커스가 없으면(미리보기 창이 숨어 있을 때) blur() 가 focusout 을 안 낸다(실측) — 사람이 칸을 떠난 것과 같은 이벤트를 직접 보낸다
                if (!document.hasFocus()) wIn.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
                await sleep(20);
                ok('[작성] 고치고 나가면 그 칸에 own 표시가 붙는다', wIn.classList.contains('own'));
                if (hasMemo) {
                    var sumOwn = body.querySelector('.doc-mg-sum [data-doc-jump="own"] b');
                    ok('[작성] 여백 모아보기의 직접 고친 칸 숫자가 1 이상', !!sumOwn && Number(sumOwn.textContent) >= 1, sumOwn && sumOwn.textContent);
                }
                window._docResetField(window._docState.formId, wKey); await sleep(20);
                body = document.getElementById('doc-page-body');
            }
            // 목차 — 종이 안 장 제목과 같은 수(+ '문서 처음' 1줄), 누르면 그 장으로 간다
            var olItems = body.querySelectorAll('.doc-outline .doc-ol-item');
            var paperSecs = body.querySelectorAll('.doc-paper .doc-sec');
            ok('[작성] 목차 줄 = 장 제목 수 + 1', olItems.length === paperSecs.length + 1, olItems.length + ' vs ' + paperSecs.length);
            if (body.classList.contains('doc-has-outline') && paperSecs.length > 2) {
                var lastI = paperSecs.length - 1;
                body.querySelector('.doc-outline [data-doc-ol="' + lastI + '"]').click(); await sleep(30);
                var dy = paperSecs[lastI].getBoundingClientRect().top - body.getBoundingClientRect().top;
                ok('[작성] 목차를 누르면 그 장이 위로 온다', dy < 60 || body.scrollTop + body.clientHeight >= body.scrollHeight - 2, Math.round(dy));
                body.scrollTop = 0;
            }
            // ⌨️ 3단계 — Enter = 다음 칸, Shift+Enter = 앞 칸, 한글 확정 Enter 는 안 넘어감, 긴 글 칸은 Ctrl+Enter
            var kIns = [].slice.call(body.querySelectorAll('.doc-paper input.doc-in')).filter(function (x) { return x.getClientRects().length; });
            var kd = function (el, opt) {
                var ev = new KeyboardEvent('keydown', Object.assign({ key: 'Enter', bubbles: true, cancelable: true }, opt || {}));
                el.dispatchEvent(ev); return ev;
            };
            if (kIns.length >= 3) {
                kIns[0].focus(); kd(kIns[0]);
                ok('[작성] Enter 를 누르면 다음 칸으로 간다', document.activeElement === kIns[1]);
                kd(kIns[1], { shiftKey: true });
                ok('[작성] Shift+Enter 는 앞 칸으로 간다', document.activeElement === kIns[0]);
                kd(kIns[0], { isComposing: true });
                ok('[작성] 한글 확정 중 Enter 는 칸을 안 넘긴다', document.activeElement === kIns[0]);
                kIns[0].blur();
            }
            var kTa = [].slice.call(body.querySelectorAll('.doc-paper textarea.doc-in')).filter(function (x) { return x.getClientRects().length; })[0];
            if (kTa) {
                kTa.focus();
                var evNl = kd(kTa);
                ok('[작성] 긴 글 칸에서 Enter 는 줄바꿈(막지 않는다)', !evNl.defaultPrevented && document.activeElement === kTa);
                var h0 = kTa.offsetHeight, v0 = kTa.value;
                kTa.value = '1\n2\n3\n4\n5\n6'; kTa.dispatchEvent(new Event('input', { bubbles: true }));
                ok('[작성] 긴 글 칸은 적는 만큼 늘어난다', kTa.offsetHeight > h0 && kTa.scrollHeight <= kTa.clientHeight + 1, h0 + '→' + kTa.offsetHeight);
                kd(kTa, { ctrlKey: true });
                ok('[작성] 긴 글 칸에서 Ctrl+Enter 는 다음 칸으로 간다', document.activeElement !== kTa);
                kTa.value = v0; kTa.dispatchEvent(new Event('input', { bubbles: true }));
                if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
                var kKey = kTa.getAttribute('data-doc-key');
                if (kKey && !v0) window._docResetField(window._docState.formId, kKey);
                body = document.getElementById('doc-page-body');
            }
            // 색이 **클래스**로 와야 팔레트가 덮을 수 있다 — 주입 <style> 이 남아 있으면 안 된다
            ok('주입 <style> 없이 styles.css 가 맡는다', !document.getElementById('doc-page-style'));

            // ── B. 기본 정보가 자동으로 표시되는가 ──
            LOG.push(''); LOG.push('── B. 기본 정보 자동 표시 ──');
            eq('프로젝트 코드', q('프로젝트 코드').value, 'G0000TT');
            eq('제품 코드', q('제품 코드').value, '500000');
            eq('모 델 명', q('모 델 명').value, 'BTN-P>KTTEST01,TEST@VINA');
            eq('B U Y E R', q('B U Y E R').value, 'TESTBUYER');
            // ⚠️ 담당자는 `_dgCollect` 가 meta 로 꺼내 줘야 채워진다(처음에 안 꺼내 3칸이 비었다)
            // 👤 [2026-12-01] 모델 담당자 칸은 PM(제품 담당자)이다 — HW 담당자('회로자')가 들어오면 안 된다.
            eq('모델 담당자 = PM', q('모델 담당자').value, '총괄자');
            (function () { var td = q('모델 담당자').closest('td'), lab = td && td.previousElementSibling;
                eq('모델 담당자 칸 이름은 PM', lab ? lab.textContent.trim() : '(이름 칸 없음)', 'PM'); })();
            eq('기구 담당자', q('기구 담당자').value, '기구자');
            eq('FW 담당자', q('FW 담당자').value, '펌웨어자');
            eq('Lv (Customer SPEC)', q('Lv').value, '500~550');
            eq('주요자재 PANEL 코드', q('LCM(Panel)|코드').value, '131475');
            eq('주요자재 TOUCH CTRL 내역', q('TSP CTRL|부품명').value, 'PBA-T>FLAMINGO-TEST');
            ok('사람이 적는 칸은 비어 있다', !q('총 제작수량').value && !q('제작 회차').value);
            // 출처는 **사람이 읽을 말**이어야 한다 — 내부 경로를 노출하지 않는다
            // 🐛 [2026-12-01] 예전엔 `^📘` 글자로 셌다 — 앱이 이모지를 선 아이콘(<i>)으로 바꾸는 작업(js/19 `_icoPaintAll`)이
            //    먼저 돌면 📘 가 글자에서 사라져 **가끔 0개**가 됐다(실측, 시점에 따라 갈리는 가짜 실패). 출처 칸 자체로 센다.
            var srcTexts = [].slice.call(body.querySelectorAll('.doc-src-field:not(.own)'))
                .filter(function (d) { var s = d.getAttribute('data-doc-src') || ''; return s && !/없음|empty|not in/.test(s); })
                .map(function (d) { return d.textContent.trim(); });
            ok('출처가 보인다', srcTexts.length >= 5, String(srcTexts.length));
            ok('출처에 내부 경로가 안 보인다',
               !srcTexts.some(function (t) { return /meta\.|overview\./.test(t); }),
               JSON.stringify(srcTexts.slice(0, 3)));

            // ── C. 사용자가 추가 기입 → 저장 → 되돌리기 ──
            LOG.push(''); LOG.push('── C. 추가 기입 · 저장 · 되돌리기 ──');
            var t1 = q('총 제작수량');
            t1.value = '36 (24고객+12개발검토)';
            t1.dispatchEvent(new Event('input', { bubbles: true }));
            ok('사람이 적은 값이 프로젝트에 저장된다',
               (((window.tabData.documents || {})['proto-req'] || {}).fields || {})['총 제작수량'] === '36 (24고객+12개발검토)',
               JSON.stringify((window.tabData.documents || {})['proto-req']));
            window._docRender(); await sleep(30);
            eq('다시 그려도 남아 있다', q('총 제작수량').value, '36 (24고객+12개발검토)');

            var m1 = q('기구 담당자');
            m1.value = '다른사람'; m1.dispatchEvent(new Event('input', { bubbles: true }));
            window._docRender(); await sleep(30);
            eq('자동값을 덮어쓸 수 있다', q('기구 담당자').value, '다른사람');
            // ⚠️ 자동값과 같아지면 저장에서 빠져야 한다 — 안 그러면 앱 값이 바뀌어도 문서가 옛값을 든다
            var m2 = q('기구 담당자');
            m2.value = '기구자'; m2.dispatchEvent(new Event('input', { bubbles: true }));
            ok('자동값과 같아지면 저장에서 빠진다',
               !('기구 담당자' in (window.tabData.documents['proto-req'].fields || {})),
               JSON.stringify(Object.keys(window.tabData.documents['proto-req'].fields)));

            window._docSetField('proto-req', '기구 담당자', '또다른사람');
            window._docResetField('proto-req', '기구 담당자');
            await sleep(30);
            eq('↺ 되돌리면 앱 값으로', q('기구 담당자').value, '기구자');

            // ── D. 엑셀 출력 — 서식에서 바로 (모든 문서 공통) ──
            LOG.push(''); LOG.push('── D. 엑셀 출력 (기본) ──');
            if (typeof XLSX === 'undefined') { ok('XLSX 로드됨', false); }
            else {
                XLSX.writeFile = function (wb, name) { wroteX = { name: name, sheets: wb.SheetNames }; };
                await window._docExport('xlsx');
                ok('엑셀 내려받기가 불렸다', !!wroteX, String(wroteX));
                ok('파일 이름이 .xlsx 다', /\.xlsx$/.test((wroteX || {}).name || ''), (wroteX || {}).name);
                ok('시트 이름이 문서 이름이다', ((wroteX || {}).sheets || [])[0] === '시제품 제작의뢰서',
                   JSON.stringify((wroteX || {}).sheets));
                var aoa = window._docToAoa('proto-req');
                ok('엑셀에 자동값이 들어간다',
                   aoa.some(function (r) { return r[1] === 'G0000TT'; }));
                ok('엑셀에 사람이 적은 값이 들어간다',
                   aoa.some(function (r) { return String(r[1] || '').indexOf('36 (24고객') >= 0; }));
                ok('엑셀에 주요자재 표가 들어간다',
                   // 표 줄 맨 앞은 No.(2026-12-01 행 조작 통일 — `_docTblAoa` 가 번호를 붙인다)
                   aoa.some(function (r) { return r[1] === 'LCM(Panel)' && r[2] === '131475'; }));
                ok('구역 제목이 엑셀에도 있다',
                   aoa.some(function (r) { return r.length === 1 && r[0] === '# 주요자재'; }));
                // 진짜 바이트로 만들어 zip 을 뜯어 본다
                var wb2 = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet(aoa), 'T');
                var names = await zipNames(XLSX.write(wb2, { bookType: 'xlsx', type: 'array' }).buffer
                    || XLSX.write(wb2, { bookType: 'xlsx', type: 'array' }));
                ok('진짜 xlsx(zip) 가 만들어진다', !!names && names.some(function (n) { return /sheet1\.xml$/.test(n); }),
                   JSON.stringify((names || []).slice(0, 4)));
            }

            // ── D-2. Sample Report · 첨부 구역 ──
            LOG.push(''); LOG.push('── D-2. Sample Report · 첨부 ──');
            window._docPick('sample-report'); await sleep(60);
            var sbody = document.getElementById('doc-page-body');
            var ssecs = [].slice.call(sbody.querySelectorAll('.doc-sec')).map(function (d) { return d.textContent.trim(); });
            // 🐛 [2026-11-17, 이 하네스를 __docPageTest()로 끝까지 돌려서 발견] 구역 제목은 뒤에
            // 접기/펼치기 토글 글자("▼ 접기"/"▲ 접기")가 붙어서 그려진다(2026-11-12 "점검요청 켬
            // 것만 보기" 접기 기능 추가分) — 그런데 여기만 아직 **완전일치**로 찾고 있어 실제로는
            // 다 있는 구역을 "없다"고 보고하는 가짜 실패였다(docs에 이미 "구역 제목은 앞부분으로
            // 찾을 것"이라 적혀 있는데 이 두 줄만 그 규칙을 안 따르고 있었다). → 앞부분 일치로.
            var hasSec = function (prefix) { return ssecs.some(function (s) { return s.indexOf(prefix) === 0; }); };
            ok('Sample Report 구역이 10개 넘는다', ssecs.length >= 10, String(ssecs.length));
            ok('제품 외관·내부·문제점 구역이 있다',
               hasSec('# 제품 외관') && hasSec('# 제품 내부') && hasSec('# 문제점 개선 요청'), JSON.stringify(ssecs));
            var zones = [].slice.call(sbody.querySelectorAll('[data-doc-att]'))
                .map(function (z) { return z.getAttribute('data-doc-att'); });
            eq('첨부 구역 4개', zones.length, 4);
            ok('첨부 올리기 버튼이 구역마다 있다',
               [].slice.call(sbody.querySelectorAll('button'))
                 .filter(function (b) { return /첨부/.test(b.textContent); }).length === 4);
            // ⚠️ 시제품 제작의뢰서 표는 **한 번 만들어 양쪽이 같이 쓴다**(베끼지 않는다)
            ok('시제품 제작의뢰서 표를 같이 들고 있다', hasSec('# 주요자재'), JSON.stringify(ssecs));

            // ── D-3. 광학·F/W·EDID 는 Customer SPEC **실측 이름**에서 온다 ──
            LOG.push(''); LOG.push('── D-3. 광학 · F/W · EDID (Customer SPEC 실측 이름) ──');
            window._docPick('proto-req'); await sleep(60);
            var q2 = function (k) { return document.querySelector('#doc-page-body input[data-doc-key="' + k + '"]'); };
            // ⚠️⚠️ 색좌표는 **한 항목에 x/y 가 같이** 들어 있다(`0.305 / 0.335`).
            //    처음엔 '색좌표 X' 처럼 **지어낸 이름**으로 찾아 한 칸도 안 맞았다 — 실측 이름으로만.
            eq('X 는 Color coordinate(x/y) 에서 쪼개진다', q2('X').value, '0.305');
            eq('Y 도 같은 항목에서', q2('Y').value, '0.335');
            eq('Lv = Brightness(Centre. Min)', q2('Lv').value, '500~550');
            eq('FW Ver = F/W Version', q2('FW Ver').value, 'TULW138IS02');
            eq('EDID = EDID Check Sum', q2('EDID CHECK SUM').value, 'DP 0x36');
            // 보탬 항목은 그 뒤 계속 늘었다(ESD·Screen·Touch… 2026-12-01) — 개수가 아니라 이 문서가 읽는 둘이 있는지 본다
            ok('Customer SPEC 보탬 항목이 카탈로그에 있다(F/W Version · EDID Check Sum)',
               ['F/W Version', 'EDID Check Sum'].every(function (t) {
                   return (window.BS_EXTRA_ITEMS || []).some(function (x) { return x.type === t || x.sub === t; });
               }), JSON.stringify((window.BS_EXTRA_ITEMS || []).map(function (x) { return x.sub || x.type; })));

            // ── D-4. 📦 샘플 출고 이력 · 🔎 그룹웨어 의뢰서 고르기 ──
            LOG.push(''); LOG.push('── D-4. 샘플 출고 이력 ──');
            var realConfirm2 = window.confirm;
            window.confirm = function () { return true; };
            window._docHistAdd(); window._docHistAdd(); window._docHistAdd();
            await sleep(40);
            var hist = (window.tabData.documents['proto-req'] || {}).history || [];
            eq('회차 3줄이 생긴다', hist.length, 3);
            // ⚠️ 회차는 **고르는 값이 아니라 적는 값**이다 — 기본값만 채우고 자유 수정(거래선마다 다르다)
            eq('기본 회차가 PROTO A/B/C 로 붙는다', hist.map(function (r) { return r.stage; }).join(','),
               (window.DOC_SAMPLE_STAGES || []).slice(0, 3).join(','));
            var qi = document.querySelector('#doc-page-body input[data-doc-hist="0|qty"]');
            var di = document.querySelector('#doc-page-body input[data-doc-hist="0|date"]');
            // 📅 [2026-11-30] 날짜 칸은 type=date 가 아니라 **직접 쳐 넣는 글자 칸 + 📅 달력 버튼**이다(js/67 `_dateWrap`).
            //    쳐 넣은 글은 칸을 떠날 때(change) YYYY-MM-DD 로 맞춰져 이력에 저장된다(`_docNormDate`).
            ok('출고 일자 칸이 날짜 칸이다(글자 칸 + data-doc-date)', di && di.type === 'text' && di.hasAttribute('data-doc-date'), di && di.type);
            var dcal = di && di.parentNode && di.parentNode.querySelector('button.doc-cal-btn');
            ok('출고 일자 칸 옆에 📅 달력 버튼이 있다', !!dcal && /showGenericCalendar/.test(dcal.getAttribute('onclick') || ''));
            if (di) {
                di.value = '2026.8.5'; di.dispatchEvent(new Event('input', { bubbles: true }));
                di.dispatchEvent(new Event('change', { bubbles: true }));
                await sleep(20);
                eq('쳐 넣은 날짜가 YYYY-MM-DD 로 맞춰져 저장된다', (window.tabData.documents['proto-req'].history[0] || {}).date, '2026-08-05');
                di = document.querySelector('#doc-page-body input[data-doc-hist="0|date"]');
                if (di) { di.value = ''; di.dispatchEvent(new Event('input', { bubbles: true })); }
                await sleep(20);
            }
            qi.value = '24'; qi.dispatchEvent(new Event('input', { bubbles: true }));
            eq('수량이 저장된다', (window.tabData.documents['proto-req'].history[0] || {}).qty, '24');
            // 회차를 자유롭게 고칠 수 있다(ES/PP 등)
            var si = document.querySelector('#doc-page-body input[data-doc-hist="1|stage"]');
            si.value = 'ES'; si.dispatchEvent(new Event('input', { bubbles: true }));
            eq('회차를 자유 입력할 수 있다', window.tabData.documents['proto-req'].history[1].stage, 'ES');
            // 삭제
            window._docHistDel(2); await sleep(30);
            eq('이력을 지울 수 있다', (window.tabData.documents['proto-req'].history || []).length, 2);
            // 🔎 그룹웨어 고르기 — fetch 는 가짜다(그룹웨어에 요청이 안 간다)
            var realFind = window._apvFindProjectDocs;
            window._apvFindProjectDocs = async function () {
                return { keyword: 'TESTPROJ', total: 9, docs: [
                    { docNum: 'M3T-2608-011', draftedAt: '2026-08-05T10:00:00+09:00',
                      formName: '샘플/시제품 의뢰서', drafterName: '김대환', title: 'Rev. B FA 샘플 의뢰서' }] };
            };
            var realEnsure = window._gwEnsureLogin;
            window._gwEnsureLogin = async function () { return { ok: true }; };
            await window._docGwPick(0); await sleep(60);
            ok('고르기 모달이 열린다',
               document.getElementById('docgw-overlay') &&
               document.getElementById('docgw-overlay').style.display === 'flex');
            window._docGwChoose(0); await sleep(60);
            var h0 = window.tabData.documents['proto-req'].history[0];
            eq('고른 문서번호가 들어간다', h0.doc, 'M3T-2608-011');
            ok('문서 제목도 같이 들어간다', !!h0.docTitle, JSON.stringify(h0));
            // ⚠️ 출고 일자가 비어 있으면 기안일로 채워 준다(사람이 고칠 수 있다)
            eq('빈 출고 일자는 기안일로 채워진다', h0.date, '2026-08-05');
            ok('고르면 모달이 닫힌다',
               document.getElementById('docgw-overlay').style.display === 'none');
            // 엑셀에도 이력이 들어간다
            var aoaH = window._docToAoa('proto-req');
            ok('엑셀에 출고 이력이 들어간다',
               aoaH.some(function (r) { return r[3] === 'M3T-2608-011'; }),
               JSON.stringify(aoaH.filter(function (r) { return r[0] === 'PROTO A'; })));
            window._apvFindProjectDocs = realFind;
            window._gwEnsureLogin = realEnsure;
            window.confirm = realConfirm2;
            window.tabData.documents['proto-req'].history = [];

            // ── E. 이미 만든 종류(DR/DVR)도 같은 페이지에서 ──
            LOG.push(''); LOG.push('── E. DR / DVR 발표자료 ──');
            window._docPick('stage-dr'); await sleep(40);
            var tools = document.getElementById('doc-header-tools').textContent;
            // 🗂 [2026-12-01 사용자 결정] PPT 저장 버튼은 없앴다 — DR/DVR 은 원본이 PPT 라 💾 원본저장이 PPT 다.
            ok('DR/DVR 에도 PPT 저장 버튼은 없다', !/PPT 저장/.test(tools), tools);
            ok('DR/DVR 원본저장 = PPT', window._docOriginalFmt(window.DOC_FORMS.filter(function (f) { return f.id === 'stage-dr'; })[0]) === 'pptx');
            ok('엑셀 버튼도 그대로 있다', /엑셀/.test(tools), tools);
            var b2 = document.getElementById('doc-page-body').textContent;
            ok('PROJECT SCHEDULE 구역이 보인다', b2.indexOf('PROJECT SCHEDULE') >= 0);
            ok('마일스톤 날짜가 보인다', b2.indexOf('2025-09-30') >= 0);
            ok('조직도에 멤버가 보인다', b2.indexOf('기구자') >= 0 && b2.indexOf('영업담당') >= 0);
            ok('단계 칩 4개', [].slice.call(document.getElementById('doc-page-body').querySelectorAll('button'))
                .filter(function (b) { return /DR|DVR|PRA/.test(b.textContent); }).length === 4);
            // 📊 PPT 는 두 길이다(2026-11-19~) — ① 백엔드 `/doc/stage-dr-pptx` 가 원본 양식에 값만 채움(기본)
            //    ② 백엔드가 없거나 재시작 전(404)이면 pptxgenjs 로 새로 조립(폴백). 둘 다 본다.
            //    ⚠️ 백엔드는 **가짜**로 막는다 — 진짜로 부르면 이 PC 백엔드 상태에 따라 결과가 갈리고(옛 하네스가 그래서
            //       ②만 기다리다 실패했다) 브라우저가 진짜 .pptx 를 내려받는다.
            var drReqs = [], drClicks = [], drMode = 'ok', fetchBeforeDr = window.fetch, realClick = HTMLAnchorElement.prototype.click;
            window.fetch = async function (url, init) {
                if (String(url).indexOf('/doc/stage-dr-pptx') < 0) return fetchBeforeDr.apply(window, arguments);
                drReqs.push(JSON.parse((init && init.body) || '{}'));
                if (drMode === '404') return { ok: false, status: 404, json: async function () { throw new Error('html'); } };
                return { ok: true, status: 200, blob: async function () { return new Blob(['PK-fake'], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }); } };
            };
            HTMLAnchorElement.prototype.click = function () { drClicks.push(this.download); };
            try {
                await window._docSaveDocx();   // 💾 원본저장 버튼과 같은 입구
                var dq = drReqs[0] || {}, df = dq.fields || {};
                ok('① 원본 양식: 백엔드에 한 번 보낸다', drReqs.length === 1, String(drReqs.length));
                ok('① 보낸 값에 단계가 들어간다', /Proto DR/.test(JSON.stringify(df)), JSON.stringify(df).slice(0, 200));
                ok('① 받은 파일을 그 이름으로 내려받는다', drClicks.length === 1 && /Proto DR.*\.pptx$/.test(drClicks[0] || ''), JSON.stringify(drClicks));
                if (realPW) {
                    PptxGenJS.prototype.writeFile = async function (o) {
                        var b = await this.write({ outputType: 'arraybuffer' });
                        wroteP = { name: o.fileName, bytes: b.byteLength };
                        return o.fileName;
                    };
                    drMode = '404'; drClicks.length = 0;
                    await window._docSaveDocx();
                    ok('② 백엔드 404 면 새로 조립한 PPT 가 만들어진다', !!wroteP && wroteP.bytes > 20000, JSON.stringify(wroteP));
                    ok('② PPT 이름에 단계가 들어간다', /Proto DR/.test((wroteP || {}).name || ''), (wroteP || {}).name);
                    ok('② 폴백일 땐 원본 양식 파일을 내려받지 않는다', drClicks.length === 0, JSON.stringify(drClicks));
                }
            } finally {
                window.fetch = fetchBeforeDr; HTMLAnchorElement.prototype.click = realClick;
            }
            var aoaDr = window._docToAoa('stage-dr');
            ok('DR 도 엑셀이 나온다(서식에서 바로)', aoaDr.length > 15, String(aoaDr.length));
            ok('DR 엑셀에 마일스톤 줄이 있다', aoaDr.some(function (r) { return r[0] === '계획'; }));

            // ── F. NAS 업로드 — 확인 없이 덮어쓰지 않는지 ──
            LOG.push(''); LOG.push('── F. NAS 업로드 ──');
            var nextStatus = 200;
            window.fetch = async function (url, init) {
                var s = String(url);
                if (s.indexOf('/doc/put') < 0) return realFetch.apply(window, arguments);
                puts.push(s);
                if (nextStatus === 409) {
                    return { ok: false, status: 409, json: async function () {
                        return { ok: false, exists: true, error: '같은 이름의 파일이 이미 있습니다' }; } };
                }
                return { ok: true, status: 200, json: async function () {
                    return { ok: true, folder: 'DOCUMENT', name: 'x.xlsx', size: 4321 }; } };
            };
            window._docPick('proto-req'); await sleep(30);
            puts.length = 0; nextStatus = 200;
            await window._docExport('nas');
            eq('업로드 호출 1회', puts.length, 1);
            // 📁 [2026-11-09] 문서는 **프로젝트마다 폴더**에 들어간다(사용자 결정).
            //    ⚠️ `고객사` 에 `>` 가 들어 있어도(실측 `LNW>STELLAR32`) 폴더 이름이 깨지면 안 된다.
            ok('folder 가 DOCUMENT/<프로젝트> 다',
               /folder=DOCUMENT%2F/.test(puts[0] || ''), puts[0]);
            // 🗂 [2026-11-11 신고 "신규 프로젝트 폴더 형식이 기존 것들과 상이함 / 프로젝트 코드는
            //    포함되지 않았음"] 폴더 이름은 **앱 공용 규칙**(`_dsCurrentProjectFolderName`, js/48)을
            //    따른다 — CUSTOMER·SUMMARY 와 같은 꼴이어야 하고 **프로젝트 코드는 안 들어간다**.
            //    프로젝트를 안 열었으면 `고객사_모델명` 으로 떨어진다(그게 지금 하네스 상황).
            var EXP = 'DOCUMENT/' + (window._dsCurrentProjectFolderName && window._dsCurrentProjectFolderName()
                        ? window._dsCurrentProjectFolderName()
                        : (FAKE_META['고객사'] + '_' + FAKE_META['모델명']).replace(/[\\/:*?"<>|]/g, '-'));
            ok('폴더 이름이 앱 공용 규칙과 같다',
               String(window._docFolderOf() || '').indexOf(EXP) === 0,
               window._docFolderOf() + ' vs ' + EXP);
            ok('폴더 이름에 프로젝트 코드가 안 들어간다',
               (window._docFolderOf() || '').indexOf('G0000TT') < 0, window._docFolderOf());
            ok('폴더 이름에 금지 문자가 없다',
               !/[\\:*?"<>|]/.test(String(window._docFolderOf() || '').replace(/^DOCUMENT\//, '')),
               window._docFolderOf());
            ok('처음엔 overwrite 를 안 붙인다', (puts[0] || '').indexOf('overwrite=1') === -1, puts[0]);

            puts.length = 0; nextStatus = 409; confirmAnswer = false;
            await window._docExport('nas');
            eq('409 + 거절 → 요청 1회뿐', puts.length, 1);
            ok('⚠️ 거절했으면 덮어쓰기 요청이 없다',
               !puts.some(function (p) { return p.indexOf('overwrite=1') >= 0; }), JSON.stringify(puts));

            puts.length = 0; nextStatus = 409; confirmAnswer = true;
            await window._docExport('nas');
            eq('409 + 승인 → 요청 2회', puts.length, 2);
            ok('두 번째는 overwrite=1', (puts[1] || '').indexOf('overwrite=1') >= 0, puts[1]);
            confirmAnswer = false;

            // ── G. 🏷 모델(제품구분자)별 문서 분리 (2026-11-13 요청) ──
            //    "Document 페이지 문서는 Summary 에 등록된 모델(MVD/TVD/TPR…)별로 나와야 함"
            //    M.C/BOM/Customer SPEC 과 같은 `window.mcActiveUnit` 을 공유한다.
            LOG.push(''); LOG.push('── G. 모델(제품구분자)별 문서 분리 ──');
            window.tabData.mcUnits = [];
            window.mcActiveUnit = '';
            window._docPick('proto-req'); await sleep(30);
            // 모델 바는 2026-12-04 부터 순환 버튼이 아니라 드롭다운 트리거(`#doc-unit-trigger` — 글자 = 모델명 + ▾)
            var unitTrig = function () { return document.getElementById('doc-unit-trigger'); };
            var unitTxt = function () { var b = unitTrig(); return b ? b.textContent.replace('▾', '').trim() : ''; };
            ok('모델을 하나도 안 늘린 프로젝트는 모델 바가 안 보인다', !unitTrig());
            window.tabData.mcUnits = ['MVD', 'TVD'];
            // ⚠️ 2026-11-17 부터 제품구분자는 **Summary 모델 카드가 쓰는 것만** 남는다 — 그리기(populateTabData)마다
            //    `_mcPruneOrphanUnits`(js/22g)가 카드 없는 이름을 목록에서 뺀다. 카드 없이 mcUnits 만 넣으면
            //    전환하자마자 TVD 가 사라진다(이 하네스가 그걸로 실패하고 있었다) → 실제 프로젝트처럼 카드를 둔다.
            window.tabData.projectModels = [
                { unitId: 'MVD', materials: (window.tabData.projectModels[0] || {}).materials || [] },
                { unitId: 'TVD', materials: [] }];
            window.mcActiveUnit = 'MVD';
            window._docRender(); await sleep(30);
            ok('모델이 둘 이상이면 모델 바가 보인다', !!unitTrig(), document.getElementById('doc-header-tools').textContent);
            eq('모델 바에 지금 모델명이 보인다', unitTxt(), 'MVD');
            // ⚠️ '기구 담당자'는 자동값(`meta.기구담당자`)이 있는 칸이라 **프로젝트 전체 공통값**을
            //    보여 주는 게 맞다(위 B절에서 이미 확인) — 모델별 분리를 보려면 자동값도 없고
            //    위 섹션에서 손댄 적도 없는 깨끗한 칸('제작 회차')으로 확인해야 한다
            //    ('총 제작수량'은 C절에서 이미 값을 넣어 둬서, 거기서 새 모델을 시험하면
            //    "모델 분리 전 값을 이어받는다"(이관, 의도된 동작)와 "비어 있다"가 헷갈린다).
            var FK = '제작 회차';
            window._docSetField('proto-req', FK, 'MVD-전용');
            eq('MVD 몫에 저장된다', (window.tabData.documents['proto-req#MVD'] || {}).fields[FK], 'MVD-전용');
            ok('MVD 문서 열쇠엔 #MVD 가 붙는다', 'proto-req#MVD' in window.tabData.documents);
            window.docCycleUnit();                    // MVD → TVD
            eq('다음 모델로 전환된다', window.mcActiveUnit, 'TVD');
            eq('모델 바 글자도 같이 바뀐다', unitTxt(), 'TVD');
            var q3 = function (k) { return document.querySelector('#doc-page-body input[data-doc-key="' + k + '"]'); };
            ok('새 모델은 그 모델만의 문서라 전 모델 값을 안 보여준다(값이 비어 있다)',
               !q3(FK).value, q3(FK).value);
            window._docSetField('proto-req', FK, 'TVD-전용');
            window.docCycleUnit();                    // TVD → MVD (모델 2개뿐이라 한 번이면 돌아온다)
            eq('MVD 로 되돌아온다', window.mcActiveUnit, 'MVD');
            window._docRender(); await sleep(30);
            eq('MVD 몫은 그대로 — TVD 를 적어도 안 섞인다', q3(FK).value, 'MVD-전용');
            ok('TVD 몫도 따로 남아 있다',
               (window.tabData.documents['proto-req#TVD'] || {}).fields[FK] === 'TVD-전용');

            // ⚠️ 모델 분리 **전**에 이미 적어 둔 문서(열쇠에 #모델 없음)는 잃지 않는다 —
            //    그 모델로 처음 들어올 때 한 번 베껴 담는다(이관, js/43 과 같은 방식).
            window.mcActiveUnit = '';
            window._docSetField('sample-report', '제 목', '모델분리 전 제목');
            window.tabData.mcUnits.push('BRANDNEW');
            window.tabData.projectModels.push({ unitId: 'BRANDNEW', materials: [] });   // 카드 없으면 그릴 때 빠진다(위 G 주석)
            window.mcActiveUnit = 'BRANDNEW';
            var q4 = function (k) { return document.querySelector('#doc-page-body input[data-doc-key="' + k + '"]'); };
            window._docPick('sample-report'); await sleep(30);
            eq('처음 보는 모델도 모델 구분 전 옛 문서를 이어받는다', q4('제 목').value, '모델분리 전 제목');
            window._docSetField('sample-report', '제 목', 'BRANDNEW 전용으로 수정');
            ok('옛 문서(모델 없음)는 그대로 — 이관은 복사지 이동이 아니다',
               (window.tabData.documents['sample-report@' + window._docState.round] || {}).fields['제 목'] === '모델분리 전 제목',
               JSON.stringify(window.tabData.documents['sample-report@' + window._docState.round]));

            // ── H. 🏷 라벨사양서 리비전(R1/R2…) 관리 + 🆚 VS 비교 (2026-11-13 요청) ──
            //    "라벨 사양서는 M.C Table 처럼 R1,2,3… 관리가 필요함 / VS 는 … 차이점 요약"
            LOG.push(''); LOG.push('── H. 라벨사양서 리비전 + VS 비교 ──');
            window.mcActiveUnit = '';   // 앞 절(G)이 남긴 BRANDNEW 모델에서 빠져나온다
            window._docPick('label-spec'); await sleep(30);
            // 📦 (2026-11-30) 라벨사양서는 회차 × 리비전 — 문서 열쇠가 `label-spec@<회차>[#모델]`
            var _lsDoc = function () { var u = window.mcActiveUnit || ''; return window.tabData.documents['label-spec@' + window._docState.round + (u ? '#' + u : '')]; };
            var revBtn = document.getElementById('doc-rev-bar');
            ok('리비전 바가 보인다(라벨사양서는 perRevision)', !!revBtn, document.getElementById('doc-header-tools').textContent);
            ok('기본값은 R1', revBtn && /R1/.test(revBtn.textContent), revBtn && revBtn.textContent);
            // 🐛 [2026-11-17, __docPageTest() 를 끝까지 돌려서 발견] VS 버튼 글자는 "🆚 VS" 가 아니라
            // **"VS" 뿐**이다(js/67 "🆚 아이콘 없이 글자만(사용자 요청 2026-11-13 3차)") — `/🆚 VS/` 는
            // 실제로 한 번도 매칭된 적이 없어서, 이 "없다" 쪽 검사는 **버튼이 있든 없든 항상 통과**하는
            // 눈 가린 검사였다(아래 "뜬다" 쪽만 늘 가짜 실패였다). 실제 글자로 바꾼다.
            // 🐛 [2026-12-01] 글자(`\bVS\b`)로 보면 아이콘 칠하기가 ▶ 를 <i> 로 바꾼 뒤엔 'R2VS' 처럼 붙어 낱말 경계가 깨진다
            //    — 그래서 "뜬다" 검사가 가끔 떨어졌다(VS 버튼은 실제로 있었다, 실측). 버튼 자체로 본다.
            var vsBtn = function () { return document.querySelector('#doc-header-tools button[onclick*="_docRevVsOpen"]'); };
            ok('리비전이 하나뿐이면 VS 버튼이 없다', !vsBtn());

            // R1 에 라벨 1개
            window._docLabelItemAdd('label-spec'); await sleep(30);
            var qlit = function (k) { return document.querySelector('#doc-page-body input[data-doc-litem="' + k + '"], #doc-page-body textarea[data-doc-litem="' + k + '"]'); };
            qlit('0|size').value = '75 X 70'; qlit('0|size').dispatchEvent(new Event('input', { bubbles: true }));
            qlit('0|code').value = '124291'; qlit('0|code').dispatchEvent(new Event('input', { bubbles: true }));
            qlit('0|position').value = '제품'; qlit('0|position').dispatchEvent(new Event('input', { bubbles: true }));
            eq('R1 라벨이 실제 입력 경로로 저장된다',
               (_lsDoc().revisions.R1.labelItems[0] || {}).code, '124291');

            // ➕ 리비전 추가 — 복사 확인(기존 confirmAnswer 스위치 재사용)
            // 🐛 [2026-11-17, __docPageTest() 전체(A~H)를 처음부터 끝까지 돌려서 발견] A~G 를 먼저
            // 돌린 뒤라 DOM/타이머가 쌓여 있는 상태에선 이 다시 그리기가 30ms 안에 안 끝날 때가
            // 있었다(실측: 재현율 100% — 데이터(`revisions.R2...`)는 이미 들어가 있는데 DOM 의
            // "0|position" 입력칸이 아직 안 나와 바로 다음 줄에서 null.value 로 죽었다. H 단독으로만
            // 돌리면 30ms로 충분해 재현이 안 됐다 — "하네스부터 의심" 원칙대로 사람 몫이 아니라
            // 이 하네스가 쌓인 부하를 안 봐준 것). 되는 걸 확인한 값(80ms)으로 여유를 둔다.
            confirmAnswer = true;
            window._docRevAdd('label-spec'); await sleep(80);
            revBtn = document.getElementById('doc-rev-bar');
            ok('추가하면 R2 로 전환되고 바에도 R2 가 보인다', revBtn && /R2/.test(revBtn.textContent), revBtn && revBtn.textContent);
            eq('R2 는 R1 내용을 복사해서 시작한다(라벨 1개)',
               _lsDoc().revisions.R2.labelItems.length, 1);

            // R2 에서 부착위치를 고치고 라벨 1개 추가 — 전부 실제 입력 경로
            qlit('0|position').value = '후면'; qlit('0|position').dispatchEvent(new Event('input', { bubbles: true }));
            window._docLabelItemAdd('label-spec'); await sleep(30);
            qlit('1|size').value = '40 X 20'; qlit('1|size').dispatchEvent(new Event('input', { bubbles: true }));
            qlit('1|code').value = '309213'; qlit('1|code').dispatchEvent(new Event('input', { bubbles: true }));
            qlit('1|position').value = '박스'; qlit('1|position').dispatchEvent(new Event('input', { bubbles: true }));

            // 🐛 [2026-11-17, __docPageTest() 를 끝까지 돌려서 발견] 여기서 예전엔 `_docLabelCertAdd`
            // + `input[data-doc-lcert=...]` 로 인증 항목을 적어 VS 의 인증 비교까지 같이 확인했는데,
            // 그 DOM 이 **존재하지 않는다**(`data-doc-lcert` 를 만드는 코드가 js/67 에 한 줄도 없다 —
            // 읽는 핸들러와 엑셀 내보내기 분기만 남아 있다). 원인은 js/67 바로 위 DOC_FORMS 'label-spec'
            // 섹션 주석(2026-11-13): "인증·정격 표시 항목은 **삭제**하고 도면 추가해서 부착 위치
            // 표현하는 기능을 추가"(사용자 요청) — 인증/정격 UI는 그 날 `labelattach`(도면 위 표시)로
            // 의도적으로 대체됐다. `_docLabelCertAdd`/`_docRevVsBuildCertRows` 자체는 옛 데이터 호환을
            // 위해 남아 있지만(어느 live onclick 도 더 이상 안 부른다 — 호출부가 테스트 파일뿐), 지금
            // 화면엔 채울 입력칸이 없다. → 사라진 기능을 테스트하지 않는다(라벨 추가/리비전 분리/VS
            // 비교 자체는 라벨 항목만으로 아래에서 그대로 확인한다).

            // ◀ 로 R1 로 돌아가 — 실제 화면에 R1 의 옛값이 그대로 보이는지(R2 수정이 안 섞였는지)
            window._docRevGo('label-spec', -1); await sleep(30);
            revBtn = document.getElementById('doc-rev-bar');
            ok('◀ 를 누르면 R1 로 돌아간다', revBtn && /R1/.test(revBtn.textContent), revBtn && revBtn.textContent);
            eq('R1 화면엔 라벨이 여전히 1개뿐이다(R2 의 추가분이 안 섞인다)',
               document.querySelectorAll('#doc-page-body input[data-doc-litem$="|code"]').length, 1);
            eq('R1 부착위치는 제품 그대로(R2 에서 후면으로 고친 게 안 번진다)', qlit('0|position').value, '제품');

            // ▶ 로 다시 R2 로 — VS 버튼이 떴는지(리비전 2개 다 내용 있음)
            // 🐛 [2026-11-17, __docPageTest() 를 끝까지 돌려서 발견 — 처음엔 타이밍(30→80ms) 문제로
            // 오인했으나 80ms 로도 그대로 재현돼 진짜 원인을 봤다] 위와 같은 이유 — 실제 버튼 글자는
            // "VS" 뿐이고 "🆚 VS" 는 한 번도 안 뜬다. 바로 아래 "VS 모달이 열린다"는 버튼 글자가 아니라
            // `_docRevVsOpen()` 을 직접 불러서 통과해 온 것이라 이 가짜 실패를 가려 주지 못했다.
            window._docRevGo('label-spec', 1); await sleep(30);
            ok('VS 버튼은 내용 있는 리비전이 2개 이상일 때만 뜬다', !!vsBtn() && vsBtn().textContent.trim() === 'VS',
               document.getElementById('doc-header-tools').textContent);

            window._docRevVsOpen('label-spec'); await sleep(30);
            var vsOv = document.getElementById('docrevvs-overlay');
            ok('VS 모달이 열린다', vsOv && vsOv.style.display === 'flex');
            var vsBody = document.getElementById('docrevvs-body').textContent;
            ok('요약에 추가된 라벨(309213)이 나온다', vsBody.indexOf('309213') >= 0, vsBody);
            ok('요약에 바뀐 부착위치(제품→후면)가 나온다', vsBody.indexOf('제품') >= 0 && vsBody.indexOf('후면') >= 0, vsBody);
            ok('표에도 두 리비전(R1/R2) 열이 있다', vsBody.indexOf('R1') >= 0 && vsBody.indexOf('R2') >= 0);

            window._docRevVsClose();
            ok('닫으면 모달이 숨는다', document.getElementById('docrevvs-overlay').style.display === 'none');

            // ── I. 📦 라벨사양서 회차(PROTO A·B…) × 리비전 + Sample Report 가 같은 회차를 읽는다 (2026-11-30) ──
            LOG.push(''); LOG.push('── I. 라벨사양서 회차 + Sample Report 연결 ──');
            window.tabData.documents = {
                'proto-req': { fields: {}, att: {}, history: [{ stage: 'PROTO A', seq: '1' }, { stage: 'PROTO B', seq: '1' }] },
                'label-spec': { revisions: { R1: { fields: {}, att: {}, labelItems: [{ size: '75X70', code: '111111', position: '후면', note: '' }] } } }
            };
            window.mcActiveUnit = '';
            window._docState.round = 'PROTO A'; window._docState.revision = null;
            window._docPick('label-spec'); await sleep(30);
            var dA = window.tabData.documents['label-spec@PROTO A'];
            ok('회차 전 문서가 처음 연 회차(PROTO A)로 옮겨진다', dA && dA.revisions && dA.revisions.R1.labelItems[0].code === '111111');
            ok('옛 문서엔 옮긴 표시만 남는다', window.tabData.documents['label-spec']._roundMoved === 'label-spec@PROTO A');
            window._docPick('sample-report'); await sleep(30);
            var lsIn = document.querySelector('#doc-page-body input[data-doc-key="라벨 인쇄 사양"]');
            ok('Sample Report 라벨 인쇄 사양 = 같은 회차 라벨사양서', lsIn && lsIn.value === '75X70 · 111111', lsIn && lsIn.value);
            ok('Sample Report 에 라벨 표가 보인다', /111111/.test(document.getElementById('doc-page-body').textContent));
            window._docPick('label-spec'); await sleep(30);
            window._docRoundGo(1); await sleep(30);
            ok('PROTO B 로 넘어간다', window._docState.round === 'PROTO B');
            // 2026-12-04 부터 빈 회차의 가져오기 단추는 '처음 쓰는 문서' 띠 안(`📦 PROTO A 전체(리비전째) 가져오기`) — 띠가 없을 땐 예전 표 안 줄
            ok('빈 회차엔 이전 회차 가져오기가 뜬다', /PROTO A (라벨 사양|전체\(리비전째\)) 가져오기/.test(document.getElementById('doc-page-body').textContent));
            window._docLabelRoundCopy('PROTO A'); await sleep(30);
            var dB = window.tabData.documents['label-spec@PROTO B'];
            ok('가져오면 PROTO B 에 같은 라벨', dB && dB.revisions.R1.labelItems[0].code === '111111');
            dB.revisions.R1.labelItems[0].position = 'B 자리';
            ok('PROTO B 를 고쳐도 PROTO A 는 그대로', window.tabData.documents['label-spec@PROTO A'].revisions.R1.labelItems[0].position === '후면');
            window._docPick('sample-report'); await sleep(30);
            var posB = document.querySelector('#doc-page-body input[data-doc-key="부착 위치"]');
            ok('PROTO B Sample Report 는 PROTO B 라벨을 읽는다', posB && posB.value === 'B 자리', posB && posB.value);

            // 👤 [2026-12-01] 모델명세서 DRAFTER 도 PM — 원본저장(엑셀)으로 보내는 값이 PM 이름인가.
            //    (맨 끝에 둔다 — 리비전 문서를 읽으면 공용 `_docState.revision` 기준으로 그 문서 통이 생긴다.
            //     ⚠️ 2026-12-01 정정: 그때 'VS 검사가 흔들렸다'의 진짜 원인은 이게 아니라 글자 검사(`\bVS\b`)였다 — H 참고)
            LOG.push(''); LOG.push('── J. 담당자 = PM ──');
            window._docPick('model-spec'); await sleep(30);
            // 2026-12-01 사용자 요청으로 DRAFTER (PM/FW/ME) = PM/FW/기구 담당자를 '/' 로(js/67 `members:` 훅)
            eq('모델명세서 DRAFTER = PM/FW/기구', (window._docModelSpecFields('model-spec') || {}).mdDrafterHwFw, '총괄자/펌웨어자/기구자');
            var dIn = document.querySelector('#doc-page-body input[data-doc-key="DRAFTER (HW/FW)"]');
            var dLab = dIn && dIn.closest('td') && dIn.closest('td').previousElementSibling;
            eq('모델명세서 DRAFTER 칸 이름', dLab ? dLab.textContent.trim() : '(칸 없음)', 'DRAFTER (PM/FW/ME)');
            // 승인란 작성-1 도 PM — 칸 이름·화면 값·엑셀로 보내는 값
            var aIn = document.querySelector('#doc-page-body input[data-doc-key="apv1|성명"]');
            // 표 줄 맨 앞은 No. 칸(2026-12-01 행 조작 통일) — 구분은 성명 칸 바로 앞 칸
            var labOf = function (inp) { var td = inp && inp.closest('td'), lb = td && td.previousElementSibling; return lb ? lb.textContent.trim() : '(줄 없음)'; };
            eq('승인란 작성자 구분', labOf(aIn), '작성-1 (PM)');
            eq('승인란 작성자 성명 = PM', aIn ? aIn.value : '(칸 없음)', '총괄자');
            eq('승인란 작성자 엑셀 값 = PM', (window._docModelSpecFields('model-spec') || {}).apv1Name, '총괄자');
            // 작성-2 성명 = 기구 담당자
            var a2In = document.querySelector('#doc-page-body input[data-doc-key="apv2|성명"]');
            eq('승인란 작성-2 성명 = 기구 담당자', a2In ? a2In.value : '(칸 없음)', '기구자');
            eq('승인란 작성-2 엑셀 값 = 기구 담당자', (window._docModelSpecFields('model-spec') || {}).apv2Name, '기구자');
            // 👔 승인 성명 = 주소록의 프로젝트 팀(개발3팀) 팀장 — 다른 팀 팀장·그룹 주소·팀원은 안 걸린다
            //    (합성 주소록 — 비워 두면 앱이 진짜 주소록을 읽으므로 반드시 채워서 본다)
            window.tabData.addressBook = [
                { name: '개발3팀', dept: '개발3팀', title: '' },
                { name: '팀장삼', dept: '개발3팀', title: '팀장' },
                { name: '팀원삼', dept: '개발3팀', title: '책임' },
                { name: '팀장일', dept: '개발1팀', title: '팀장' }
            ];
            window._docPick('model-spec'); await sleep(30);
            var a4In = document.querySelector('#doc-page-body input[data-doc-key="apv4|성명"]');
            eq('승인란 승인 구분', labOf(a4In), '승인 (팀장)');
            eq('승인란 승인 성명 = 팀장', a4In ? a4In.value : '(칸 없음)', '팀장삼');
            eq('승인란 승인 엑셀 값 = 팀장', (window._docModelSpecFields('model-spec') || {}).apv4Name, '팀장삼');
            // 팀장이 둘이면 고르지 않는다(비워 둔다)
            window.tabData.addressBook.push({ name: '팀장사', dept: '개발3팀', title: '팀장' });
            eq('팀장이 둘이면 비움', (window._docModelSpecFields('model-spec') || {}).apv4Name, '');
            // 📅 승인란 일자 = 오늘(작성-1·작성-2·승인), 검토는 비움
            var tdy = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
            var todayStr = tdy.getFullYear() + '-' + p2(tdy.getMonth() + 1) + '-' + p2(tdy.getDate());
            var msf = window._docModelSpecFields('model-spec') || {};
            eq('승인란 작성-1 일자 = 오늘', msf.apv1Date, todayStr);
            eq('승인란 작성-2 일자 = 오늘', msf.apv2Date, todayStr);
            eq('승인란 검토 일자는 비움', msf.apv3Date, '');
            eq('승인란 승인 일자 = 오늘', msf.apv4Date, todayStr);
            var d1In = document.querySelector('#doc-page-body input[data-doc-key="apv1|일자"]');
            eq('승인란 작성-1 일자 화면 값', d1In ? d1In.value : '(칸 없음)', todayStr);

            // ── K. 🗂 출력 버튼 통일 (2026-12-01 사용자 결정) ──
            //    💾 원본저장 = 원본 양식 형식 그대로(엑셀→엑셀·워드→워드·PPT→PPT) · 📊 엑셀 저장 = 기본 DATA 파일 · PPT 저장 없음
            //    가짜는 경계만 — 백엔드 fetch(원본 양식 채우기)·내려받기(<a>.click·XLSX.writeFile)·사진 그림 만들기
            LOG.push(''); LOG.push('── K. 출력 버튼 통일 ──');
            var kReqs = [], kClicks = [], kWrote = [], fetchBeforeK = window.fetch, clickBeforeK = HTMLAnchorElement.prototype.click,
                photoBeforeK = window._docPhotoExportPngs;
            window.fetch = async function (url) {
                var su = String(url), mm = su.match(/\/doc\/(model-spec-xlsx|label-spec-xlsx|stage-dr-pptx|sample-report-docx|docx)(\?|$)/);
                if (!mm) return fetchBeforeK.apply(window, arguments);
                kReqs.push(mm[1]);
                return { ok: true, status: 200, headers: { get: function () { return ''; } },
                         blob: async function () { return new Blob(['PK-fake']); } };
            };
            HTMLAnchorElement.prototype.click = function () { kClicks.push(this.download); };
            window._docPhotoExportPngs = async function () { return { photos: {}, got: 0, want: 0 }; };
            if (typeof XLSX !== 'undefined') XLSX.writeFile = function (wb, nm) { kWrote.push(nm); };
            try {
                var WANT = { 'model-spec': ['xlsx', 'model-spec-xlsx'], 'label-spec': ['xlsx', 'label-spec-xlsx'],
                             'stage-dr': ['pptx', 'stage-dr-pptx'], 'sample-report': ['docx', 'sample-report-docx'] };
                for (var fid in WANT) {
                    window._docPick(fid); await sleep(30);
                    var kTools = document.getElementById('doc-header-tools').textContent;
                    ok(fid + ': PPT 저장 버튼이 없다', !/PPT 저장/.test(kTools), kTools);
                    ok(fid + ': 원본저장·엑셀 저장 두 버튼', /원본저장/.test(kTools) && /엑셀 저장/.test(kTools), kTools);
                    eq(fid + ': 원본 형식', window._docOriginalFmt(window.DOC_FORMS.filter(function (f) { return f.id === fid; })[0]), WANT[fid][0]);
                    kReqs.length = 0; kClicks.length = 0; kWrote.length = 0;
                    await window._docSaveDocx();
                    ok(fid + ': 원본저장 → 원본 양식(' + WANT[fid][1] + ')', kReqs.length === 1 && kReqs[0] === WANT[fid][1], JSON.stringify(kReqs));
                    ok(fid + ': 원본저장 파일 확장자 = .' + WANT[fid][0], kClicks.length === 1 && new RegExp('\\.' + WANT[fid][0] + '$').test(kClicks[0] || ''), JSON.stringify(kClicks));
                    kReqs.length = 0; kClicks.length = 0; kWrote.length = 0;
                    await window._docExport('xlsx');
                    ok(fid + ': 엑셀 저장은 원본 양식을 안 쓴다', kReqs.length === 0 && kClicks.length === 0, JSON.stringify(kReqs.concat(kClicks)));
                    ok(fid + ': 엑셀 저장 = 기본 DATA(_DATA.xlsx)', kWrote.length === 1 && /_DATA\.xlsx$/.test(kWrote[0] || ''), JSON.stringify(kWrote));
                }
            } finally {
                window.fetch = fetchBeforeK; HTMLAnchorElement.prototype.click = clickBeforeK; window._docPhotoExportPngs = photoBeforeK;
            }
        } catch (e) {
            ok('예외 없이 끝남', false, String(e && e.stack || e));
        } finally {
            window.saveToGoogleDrive = realSave;
            window.autoSaveCurrentSnapshot = realAuto;
            window.collectTabData = realCollect;
            window.showToast = realToast;
            window.projectMeta = realMeta;
            window.tabData = realTab;
            window.fetch = realFetch;
            window.confirm = realConfirm;
            if (realXW) XLSX.writeFile = realXW;
            if (realPW) PptxGenJS.prototype.writeFile = realPW;
            window._docState = realState;
            window.mcActiveUnit = realUnit;
            try { window._docRender(); } catch (e) { /* 되돌린 상태로 다시 그린다 */ }
        }

        LOG.push('');
        LOG.push('━'.repeat(60));
        LOG.push((FAIL ? '❌' : '✅') + ' ' + OK + '/' + (OK + FAIL) + ' 통과' + (FAIL ? ('  (실패 ' + FAIL + '건)') : ''));
        console.log(LOG.join('\n'));
        return { ok: OK, fail: FAIL };
    };

    console.log('📄 준비됨 — `await __docPageTest()` (프로젝트가 열려 있으면 거부합니다)');
})();
