// 📝 개발발의서 · 설계입력기준서(js/91) 검증 하네스 (2026-12-02)
//
//  돌리는 법: 앱을 열고(프로젝트 안 연 상태) 콘솔에 붙여넣은 뒤 `await __devDocsTest()`
//
//  ■ 진짜로 도는 것: js/67 Document 엔진(그리기·칸 저장·표·`_docFormValues`)·js/91 서식·자동값 훅·
//    개발의뢰서 HTML 읽기(DOMParser)·원본저장 입구(`_docSaveDocx` → `originalSave`)·📊 엑셀 저장(DATA).
//  ■ 가짜는 바깥 경계만: 백엔드 fetch(`/doc/xlsx-fill`·`/doc/docx-fill` — 보낸 값을 붙잡는다)·내려받기(<a>.click·XLSX.writeFile)
//    ·저장(saveToGoogleDrive·autoSave·_markNonGanttDirty)·collectTabData(합성 값을 화면이 덮지 않게)·토스트.
//  ■ 개발의뢰서는 **합성 HTML**(실제 그룹웨어 의뢰서의 칸 모양 — subjectColumn/detailColumn·체크 칸·머리글 줄·rowspan
//    라벨·'기타 사양' — 만 흉내, 값은 지어낸 것). 실제 문서는 저장소에 넣지 않는다.
//  ■ ⚠️ 실제 프로젝트가 열려 있으면 거부(projectMeta/tabData 를 합성값으로 바꾼다).
(function () {
    'use strict';
    var OK = 0, FAIL = 0, LOG = [];
    var ok = function (n, c, x) { if (c) { OK++; LOG.push('  ✅ ' + n); } else { FAIL++; LOG.push('  ❌ ' + n + (x !== undefined ? '  → ' + x : '')); } };
    var eq = function (n, got, want) { ok(n + ' (' + JSON.stringify(want) + ')', String(got) === String(want), '실제: ' + JSON.stringify(got)); };
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var today = (function () { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); })();

    var FAKE_META = {
        프로젝트코드: 'G0000TT', 프로젝트명: 'TESTBUYER>TP32>UPPER', 고객사: 'TESTBUYER', 모델명: 'TP32', 인치: '31.5',
        KTKPN: '500000', KTK모델명: 'TVD>KTTEST01,TB', 프로젝트담당자: '총괄자', HW담당자: '회로자',
        기구담당자: '기구자', FW담당자: '펌웨어자', 팀: '개발3팀'
    };
    var FAKE_TAB = {
        summary: { purpose: '시험 목적', volume: '20,000대/년', mpDate: '2027년 5월', background: '신규 캐비닛 시험',
                   milestones: { 기획Start: { date: '2026-01-05' }, 기획Finish: { date: '2026-05-29' }, ProtoDR: { date: '2026-06-26' },
                                 DVR: { date: '2027-04-30' }, PRA: { date: '2027-08-31' } } },
        briefSpec: [
            { type: 'Video input', sub: '', modelA: 'DP', note: '' },
            { type: 'Panel', sub: '', modelA: 'TESTPANEL-01', note: '' },
            { type: 'Number of Pixel', sub: '', modelA: '2560 X 1440', note: '' },
            { type: 'Viewing Angle (typ.)', sub: '', modelA: '178 / 178', note: '' },
            { type: 'Brightness(Centre. Min)', sub: '', modelA: '300 ~ 350 nits', note: '' },
            { type: 'Color coordinate(x/y)', sub: '', modelA: '0.305 / 0.335', note: '' },
            { type: 'Color Gamut', sub: '', modelA: '90%', note: '' },
            { type: 'Uniformity(%)', sub: '', modelA: '75%', note: '' },
            { type: 'Input voltage', sub: '', modelA: 'DC 24V', note: '' },
            { type: 'AD Board', sub: '', modelA: 'TESTBD-4CH', note: '' }
        ],
        addressBook: [
            { name: '총괄자', dept: '개발3팀', title: '책임매니저' },
            { name: '기구자', dept: '개발3팀', title: '선임매니저' }
        ],
        // 💲 M.C Table(가져오기 모양 그대로 — 병합 칸이라 TYPE·ITEM 은 묶음 첫 줄에만 있다). 원가 한 쌍짜리 양식이라
        //    Note 열 숫자가 mpCost 로 들어간 줄(BLU)도 그 모양대로 둔다(값은 지어냄) — MP 로 잘못 넘어가지 않아야 한다.
        mcRevisions: {
            R1: [
                { type: 'PANEL', item: 'LCM', group: 'LCM IPS', protoCost: '60', protoNre: '0' },
                { type: 'H/W', item: 'BD 반제품', group: 'PBA-AD(UHD)', protoCost: '30', protoNre: '0' },
                { type: 'MECH', item: 'METAL', group: '', protoCost: '10', protoNre: '0' }
            ],
            R2: [
                { type: 'PANEL', item: 'FOG', group: 'FOG IPS', protoCost: '0', protoNre: '0' },
                { type: '', item: 'LCM', group: 'LCM IPS', protoCost: '90', protoNre: '0' },
                { type: 'BLU', item: '', group: 'BLU', protoCost: '12', protoNre: '500', mpCost: '500' },
                { type: '', item: 'NRE', group: '', protoCost: '0', protoNre: '0' },
                { type: 'H/W', item: 'BD 반제품', group: 'PBA-AD(UHD)', protoCost: '24', protoNre: '0' },
                { type: '', item: '', group: 'PBA-AD(FHD)', protoCost: '0', protoNre: '0' },
                { type: '', item: 'CONVERTER', group: 'CONV', protoCost: '4', protoNre: '0' },
                { type: '', item: 'HARNESS', group: 'HN BTB 1', protoCost: '1.5', protoNre: '0' },
                { type: '', item: '', group: 'HN LVDS 1', protoCost: '2.5', protoNre: '0' },
                { type: '', item: 'ETC', group: '', protoCost: '2', protoNre: '0' },
                { type: 'MECH', item: 'METAL', group: '', protoCost: '18', protoNre: '0' },
                { type: '', item: 'ETC', group: '', protoCost: '6', protoNre: '0' }
            ]
        }
    };
    // 합성 개발의뢰서 — 그룹웨어 저장본의 칸 모양만 흉내(값은 지어냄)
    var S = function (v) { return '<span data-type="text" data-value="' + v.replace(/"/g, '&quot;') + '" data-select-option="true">' + v + '</span>'; };
    var CB = function (labs, on) {
        return '<span>' + labs.map(function (l) { return '<span data-type="checkbox" data-label="' + l + '" data-value="' + l + '"' + (l === on ? ' data-select-option="true"' : '') + '>' + l + '</span>'; }).join('') + '</span>';
    };
    var FAKE_REQ = '<html><body><div>개발의뢰서</div><table><tbody>'
        + '<tr><td class="subjectColumn"> 문서번호 </td><td class="detailColumn"><span data-type="system" data-value="T3T-0000-001">T3T-0000-001</span></td>'
        + '<td class="subjectColumn"> 작 성 일 </td><td class="detailColumn"><span data-type="system" data-value="2026-03-09(월)">2026-03-09(월)</span></td></tr>'
        + '<tr><td class="subjectColumn"> 작 성 자 </td><td class="detailColumn">' + S('영업자') + '</td></tr>'
        + '<tr><td class="subjectColumn"> BUYER명* </td><td class="detailColumn" colspan="2">' + S('TESTBUYER') + '</td>'
        + '<td class="subjectColumn" colspan="2"> 발주형식* </td><td class="detailColumn">' + CB(['OEM', 'ODM', 'OTS'], 'OEM') + '</td></tr>'
        + '<tr><td class="subjectColumn"> 예상판매가* </td><td class="detailColumn">' + S('UPR $269 / LWR $324 / TPR $343') + '</td>'
        + '<td class="subjectColumn" colspan="2"> 예상판매대수(초기 3년간)* </td><td class="detailColumn"><p>' + S('20K씩') + '</p></td></tr>'
        + '<tr><td class="subjectColumn"> 제품생산지 </td><td class="detailColumn">' + S('TESTFAB') + '</td></tr>'
        + '<tr><td class="subjectColumn"><p><span>패널</span></p><p><span>사이즈*</span></p></td><td class="detailColumn" colspan="2">' + S('32"') + '</td>'
        + '<td class="subjectColumn" rowspan="2"> 패널 종류 </td><td class="subjectColumn" colspan="2"> 모델명 </td><td class="subjectColumn"> SUFFIX 명 </td><td class="subjectColumn"> A/A-급 여부 </td></tr>'
        + '<tr><td class="subjectColumn"> 해상도* </td><td class="detailColumn">' + S('QHD') + '</td><td class="detailColumn">' + S('PANEL-X1') + '</td>'
        + '<td class="detailColumn">' + S('') + '</td><td class="detailColumn">' + CB(['A급', 'A-급'], 'A급') + '</td></tr>'
        + '<tr><td class="subjectColumn" rowspan="2"> 밝기 </td><td class="detailColumn">' + CB(['패널스펙에 준함', '거래선 별도 스펙에 준함'], '거래선 별도 스펙에 준함') + '</td></tr>'
        + '<tr><td class="subjectColumn" colspan="2"> 기타 사양 </td><td class="detailColumn">' + S('300 nits') + '</td></tr>'
        + '<tr><td class="subjectColumn"> 제품개발<br>개요* </td><td class="detailColumn">' + S('신규 샘플 개발') + '</td></tr>'
        + '<tr><td class="heiSu120" rowspan="2"> 개발<br>의뢰 </td><td class="heiSu120"> 특징/특이<br>사항 </td>'
        + '<td class="hei120"><span data-type="textarea" data-value="Proto A 15세트">Proto A 15세트</span></td></tr>'
        + '</tbody></table></body></html>';

    window.__devDocsTest = async function (opt) {
        opt = opt || {};
        OK = 0; FAIL = 0; LOG = ['📝 개발발의서·설계입력기준서 검증'];
        if (typeof window._docRender !== 'function' || typeof window._docFormValues !== 'function') { console.log('❌ js/67 이 없거나 옛 판입니다'); return { ok: 0, fail: 1 }; }
        var live = String((window.projectMeta || {}).프로젝트명 || '').trim();
        if (live && !opt.force) { console.log('⛔ 실제 프로젝트가 열려 있습니다: "' + live + '" — 새로고침 직후에 돌리세요.'); return { refused: true }; }

        var keep = { save: window.saveToGoogleDrive, auto: window.autoSaveCurrentSnapshot, collect: window.collectTabData,
                     toast: window.showToast, dirty: window._markNonGanttDirty, meta: window.projectMeta, tab: window.tabData,
                     fetch: window.fetch, confirm: window.confirm, click: HTMLAnchorElement.prototype.click,
                     xw: (typeof XLSX !== 'undefined') ? XLSX.writeFile : null, state: window._docState, unit: window.mcActiveUnit };
        var sent = [], clicks = [], wrote = [], toasts = [], allSent = [];
        window.saveToGoogleDrive = function () { return Promise.resolve(); };
        window.autoSaveCurrentSnapshot = function () {};
        window.collectTabData = function () {};
        window._markNonGanttDirty = function () {};
        window.showToast = function (m) { toasts.push(String(m)); };
        window.confirm = function () { return true; };
        HTMLAnchorElement.prototype.click = function () { clicks.push(this.download); };
        if (keep.xw) XLSX.writeFile = function (wb, nm) { wrote.push(nm); };
        keep.gwLogin = window._gwEnsureLogin;
        var gwMode = 'ok', gwCalls = [], gwLogin = { ok: true };
        var parseFetch = { ok: false, error: '' }, parseStatus = 200;
        window.fetch = async function (url, init) {
            var u = String(url);
            if (/\/doc\/docx-fill-parse$/.test(u)) {
                return { ok: parseStatus === 200, status: parseStatus, json: async function () { return parseFetch; } };
            }
            if (/\/gw\//.test(u)) {
                gwCalls.push(u.replace(/^https?:\/\/[^/]+/, ''));
                var js = function (o, st) { return { ok: (st || 200) === 200, status: st || 200, json: async function () { return o; } }; };
                if (/\/gw\/approval\/doclist/.test(u)) return js({ ok: true, docs: [
                    { id: 777, docNum: 'T3T-0000-001', formName: '개발 의뢰서', title: 'TP32 UPR 개발 의뢰서', drafterName: '영업자', draftedAt: '2026-03-09T10:00:00' },
                    { id: 778, docNum: 'T3T-0000-002', formName: '기안서', title: 'TP32 기타 기안', drafterName: '영업자', draftedAt: '2026-03-10T10:00:00' },
                    // 다른 프로젝트 의뢰서 — 더 최근이라 날짜순이면 맨 위로 온다(순위가 이 프로젝트 것을 위로 올리는지 본다)
                    { id: 779, docNum: 'T3T-0000-003', formName: '개발 의뢰서', title: 'OTHERBUYER Z55 개발 의뢰서', drafterName: '영업자', draftedAt: '2026-09-01T10:00:00' },
                    { id: 780, docNum: 'T3T-0000-004', formName: '개발 의뢰서', title: '열람권한이 없는 결재문서입니다.', readable: false, drafterName: '-', draftedAt: '2026-10-01T10:00:00' }] });
                if (/\/gw\/approval\/body-html/.test(u)) {
                    if (gwMode === '404') return { ok: false, status: 404, json: async function () { throw new SyntaxError('Unexpected token <'); } };
                    return js({ ok: true, docId: '777', docNum: 'T3T-0000-001', formName: '개발 의뢰서', html: FAKE_REQ });
                }
                return js({ ok: false, message: 'harness: 모르는 그룹웨어 경로' });
            }
            var m = u.match(/\/doc\/(xlsx-fill|docx-fill)$/);
            if (!m) return keep.fetch.apply(window, arguments);
            sent.push({ route: m[1], body: JSON.parse((init && init.body) || '{}') });
            allSent.push(sent[sent.length - 1]);
            return { ok: true, status: 200, headers: { get: function (h) { return h === 'X-Doc-Photo-Note' ? '0/4' : ''; } },
                     blob: async function () { return new Blob(['PK-fake']); } };
        };
        try {
            window.projectMeta = JSON.parse(JSON.stringify(FAKE_META));
            window.tabData = JSON.parse(JSON.stringify(FAKE_TAB));
            window.mcActiveUnit = '';
            window._docState = { formId: 'dev-proposal' };
            if (window.switchTab) window.switchTab('document');
            await sleep(200);
            window._docPick('dev-proposal'); await sleep(60);
            var body = document.getElementById('doc-page-body');
            var q = function (k) { return body.querySelector('[data-doc-key="' + k + '"]'); };

            // ── A. 서식이 등록되고 그려지는가 ──
            LOG.push('', '── A. 개발발의서 화면 ──');
            ok('두 서식이 DOC_FORMS 에 있다', ['dev-proposal', 'design-input'].every(function (id) { return window.DOC_FORMS.some(function (f) { return f.id === id; }); }));
            eq('원본 형식 = xlsx', window._docOriginalFmt(window.DOC_FORMS.filter(function (f) { return f.id === 'dev-proposal'; })[0]), 'xlsx');
            eq('작성자 = PM', (q('작성자') || {}).value, '총괄자');
            eq('프로젝트 코드', (q('프로젝트 코드') || {}).value, 'G0000TT');
            eq('기획 Start = Summary 마일스톤', (q('기획 Start') || {}).value, '2026-01-05');
            // ↔ 개발 일정 및 기간 — 가로 표 + 개발기간(일) = DVR − 기획 Start(원본 엑셀 =G13-D13)
            var calcTd = body.querySelector('[data-doc-calc="개발기간(일)"]');
            ok('개발기간(일) 계산 칸이 있다', !!calcTd);
            var schedTr = calcTd ? calcTd.parentNode : null, schedHead = schedTr ? schedTr.previousElementSibling : null;
            eq('가로 표 — 값 줄 칸 수 6', schedTr ? schedTr.children.length : 0, 6);
            eq('가로 표 — 머리글 줄', schedHead ? [].map.call(schedHead.children, function (c) { return c.textContent.trim(); }).join('|') : '',
               '기획 Start|기획 Finish|Proto DR|DVR|PRA|개발기간(일)');
            eq('개발기간(일) = 480', calcTd ? calcTd.querySelector('.doc-calc-v').textContent : '', '480');
            var dvrIn = q('DVR');
            if (dvrIn) { dvrIn.value = '2027-05-30'; dvrIn.dispatchEvent(new Event('input', { bubbles: true })); }
            eq('DVR 를 고치면 다시 계산(510)', calcTd ? calcTd.querySelector('.doc-calc-v').textContent : '', '510');
            var aoa = window._docToAoa('dev-proposal'), hi = -1;
            aoa.forEach(function (r, i) { if (r && r[5] === '개발기간(일)') hi = i; });
            eq('DATA 엑셀도 가로(머리글 다음 줄 개발기간)', hi >= 0 ? aoa[hi + 1][5] : '', '510');
            window._docResetField('dev-proposal', 'DVR'); await sleep(30);
            body = document.getElementById('doc-page-body');
            eq('되돌리면 480', ((body.querySelector('[data-doc-calc="개발기간(일)"] .doc-calc-v')) || {}).textContent, '480');
            eq('과제리더 직급 = 주소록', (q('과제리더 직급') || {}).value, '책임매니저');
            ok('배경 및 의미 = Summary 개요로 지어짐(여러 줄 칸)', /프로젝트명: TESTBUYER>TP32>UPPER/.test((q('배경 및 의미') || {}).value || '') && (q('배경 및 의미') || {}).tagName === 'TEXTAREA', (q('배경 및 의미') || {}).value);
            ok('특징 및 요구사항 = Customer SPEC', /Input Signal : DP/.test((q('특징 및 요구사항') || {}).value || ''), (q('특징 및 요구사항') || {}).value);
            eq('참여 인력 줄 수 = Summary 멤버 수(4)', body.querySelectorAll('[data-doc-key$="|name"][data-doc-key^="ppl|"]').length, 4);
            eq('의뢰서 전엔 예상판매가가 비어 있다', (q('예상판매가 ($)') || {}).value, '');

            // ── B. 개발의뢰서 읽기 ──
            LOG.push('', '── B. 개발의뢰서(.html) 불러오기 ──');
            var form = window.DOC_FORMS.filter(function (f) { return f.id === 'dev-proposal'; })[0];
            await form.importFile(new File([FAKE_REQ], '개발의뢰서.html', { type: 'text/html' }));
            await sleep(60);
            body = document.getElementById('doc-page-body');
            var R = window.tabData.devRequest || {};
            eq('문서번호', R.docNo, 'T3T-0000-001');
            eq('체크 칸은 고른 것만(발주형식)', R.map['발주형식'], 'OEM');
            eq('머리글 줄의 칸(패널 모델명)', R.map['모델명'], 'PANEL-X1');
            eq('rowspan 라벨 뒤 기타 사양 = "밝기 기타 사양"', R.map['밝기기타사양'], '300 nits');
            eq('두 줄로 쪼개진 라벨(패널 사이즈)', R.map['패널사이즈'], '32"');
            eq('예상판매가 = 지금 모델(UPPER→UPR) 몫', (q('예상판매가 ($)') || {}).value, '269');
            eq('총판매수량 = 의뢰서 예상판매대수', (q('총판매수량') || {}).value, '20K씩');
            eq('제품 생산지 = 의뢰서', (q('제품 생산지') || {}).value, 'TESTFAB');
            eq('특징/특이사항(heiSu120/hei120 칸)', (q('req|notes') || {}).value, 'Proto A 15세트');

            // ── B2. 💲 M.C Table → 3. 추정재료비목표 ──
            LOG.push('', '── B2. M.C Table → 추정재료비 ──');
            eq('목표 열 이름 = 가장 최근 M.C 리비전', (q('목표 열 이름') || {}).value, 'R2');
            eq('비교 열 이름 = 그 앞 리비전', (q('비교 열 이름') || {}).value, 'R1');
            eq('AD Board 목표 = R2 BD 반제품 PBA-AD', (q('cost|8|G') || {}).value, '24');
            eq('AD Board 비교 = R1', (q('cost|8|H') || {}).value, '30');
            eq('BLU Driver = CONVERTER(실측 대응)', (q('cost|10|G') || {}).value, '4');
            eq('Harness = 묶음 줄 합(ITEM 이어받기)', (q('cost|12|G') || {}).value, '4');
            eq('Others = H/W ETC', (q('cost|15|G') || {}).value, '2');
            eq('OPTION PARTS = MECH ETC(같은 ETC 라도 TYPE 으로 갈린다)', (q('cost|24|G') || {}).value, '6');
            eq('Panel = PANEL 합', (q('cost|27|G') || {}).value, '90');
            eq('BLU = BLU 원가(Note 숫자가 MP 로 끼어들지 않는다)', (q('cost|28|G') || {}).value, '12');
            eq('금형비 BLU = BLU NRE', (q('cost|39|G') || {}).value, '500');
            eq('M.C 에 없는 묶음(FRONT PARTS)은 비움', (q('cost|17|G') || {}).value, '');
            eq('영업판가 목표 = 개발의뢰서 예상판매가', (q('cost|33|G') || {}).value, '269');

            // ── B2. 시트 모양(3번·4번·첨부1) — 원본 엑셀과 같은 소계·환산 ──
            LOG.push('', '── B2. 3번·4번·첨부1 시트 모양 ──');
            var calcOf = function (fr) { var td = body.querySelector('[data-doc-calc-from="' + fr + '"] .doc-calc-v'); return td ? td.textContent : '(없음)'; };
            eq('회로 합계(a) 목표 = 8~15 줄 합(24+0+4+0+4+0+0+2)', calcOf('dp:cc:G:16'), '34');
            // 💱 [2026-12-22] 환율 칸을 비우면 헤더 환율(js/141 `_fxRate`)로 계산한다 — 모든 문서가 같은 환율
            //    (2026-12-22 사용자 요청) 문서 안 환율 줄은 없다 — 헤더 환율 하나
            ok('문서에 환율 줄이 없다', !q('환율 (원/$)') && !body.querySelector('[data-doc-calc-from="dp:rate"]'));
            eq('₩ = 목표 × 헤더 환율', calcOf('dp:cc:F:8'), window._fxRate ? Math.round(24 * window._fxRate()).toLocaleString('en-US') : '');
            var _fxWas = localStorage.getItem('gantt_fx_manual_v1');
            window._fxSetManual(1450); await sleep(60); body = document.getElementById('doc-page-body');
            eq('헤더 환율을 바꾸면 ₩ = 목표 × 환율(24 × 1450)', calcOf('dp:cc:F:8'), '34,800');
            ok('재료 비율 = 총 합계 ÷ 영업판가', /%$/.test(calcOf('dp:cc:G:32')), calcOf('dp:cc:G:32'));
            eq('4번 원재료-회로자재 M.C = 3번 회로 합계', calcOf('dp:iv:H:12'), '34');
            var l12 = q('inv|L12'); l12.value = '20'; l12.dispatchEvent(new Event('input', { bubbles: true }));
            eq('4번 금액 = M.C × 환율 × 수량(34 × 1450 × 20)', calcOf('dp:iv:I:12'), '986,000');
            eq('외주설계비 수량 기본 1', (q('inv|L24') || {}).value, '1');
            var lab = q('개발인건비 (원)'); lab.value = '1400000'; lab.dispatchEvent(new Event('input', { bubbles: true }));
            eq('4번 인건비 = 개발인건비 + /14 × 2', calcOf('dp:iv:I:11'), '1,600,000');
            ok('4번 구분 칸 세로 병합(총 연구개발 투자비 34줄)', !![].filter.call(body.querySelectorAll('td[rowspan="34"]'), function (td) { return /총 연구개발 투자비/.test(td.textContent); }).length);
            window._docSetField('dev-proposal', 'ppl|1|pct', '10'); window._docRender(); await sleep(40);
            body = document.getElementById('doc-page-body');
            ok('참여 인력 월 칸 = 입력칸, 안 적으면 참여율(기획 Start ~ DVR, 16달)', (q('pplm|f1|2026-01') || {}).value === '10%' && (q('pplm|f1|2027-04') || {}).value === '10%', (q('pplm|f1|2026-01') || {}).value);
            var sumOf = function (ym) { return (body.querySelector('[data-doc-calc-from^="dp:ppls:' + ym + ':"] .doc-calc-v') || {}).textContent; };
            eq('월 합계 줄', sumOf('2026-01'), '10%');
            // 📅 [2026-12-23] 원본 7~8행 모양(묶음 머리글·비고) + 합계 줄이 달 열 바로 아래(한 칸씩 밀려 있었다)
            var pth = [].filter.call(body.querySelectorAll('th'), function (t) { return /개발기간별 참여율/.test(t.textContent); })[0];
            ok('달 위에 개발기간별 참여율 묶음(16칸)·비고 열', !!pth && pth.colSpan === 16 && /비고/.test(pth.parentNode.textContent), pth && pth.colSpan);
            var pc = q('pplm|f1|2026-01'), ps = body.querySelector('[data-doc-calc-from^="dp:ppls:2026-01:"]');
            ok('합계가 그 달 열 바로 아래', !!pc && !!ps && Math.abs(pc.closest('td').getBoundingClientRect().left - ps.getBoundingClientRect().left) < 2);
            // 🗓 달마다 따로 — 3월만 30 으로 고친다
            var m3 = q('pplm|f1|2026-03'); m3.value = '30'; m3.dispatchEvent(new Event('input', { bubbles: true }));
            eq('고친 달 합계 = 30%', sumOf('2026-03'), '30%');
            eq('다른 달은 그대로 10%', sumOf('2026-02'), '10%');
            var p1 = q('ppl|1|pct'); p1.value = '15'; p1.dispatchEvent(new Event('input', { bubbles: true }));
            eq('참여율을 고치면 안 적은 달이 따라온다(2월 15%)', (q('pplm|f1|2026-02') || {}).value, '15%');
            eq('고쳐 둔 달은 그대로(3월 30)', (q('pplm|f1|2026-03') || {}).value, '30');
            eq('합계도 같이(2월 15%)', sumOf('2026-02'), '15%');
            var m3b = q('pplm|f1|2026-03'); m3b.value = '15%'; m3b.dispatchEvent(new Event('input', { bubbles: true }));
            ok('참여율과 같은 값을 적으면 저장에서 빠진다', !Object.prototype.hasOwnProperty.call(window._docDataOf('dev-proposal').fields, 'pplm|f1|2026-03'));
            ['inv|L12', '개발인건비 (원)', 'ppl|1|pct'].forEach(function (k) { window._docResetField('dev-proposal', k); });
            if (_fxWas) localStorage.setItem('gantt_fx_manual_v1', _fxWas); else window._fxSetManual(0);
            await sleep(40); body = document.getElementById('doc-page-body');

            // ── C. 원본저장(.xlsx) — 보낸 칸 ──
            LOG.push('', '── C. 💾 원본저장 → /doc/xlsx-fill ──');
            window._docSetField('dev-proposal', 'ppl|0|pct', '5');
            window._docSetField('dev-proposal', 'pplm|f0|2026-02', '20');   // 2월만 20%
            window._docSetField('dev-proposal', 'cost|8|G', '27');     // 사람이 고친 값이 M.C 자동값을 이긴다
            await sleep(30);
            sent.length = 0; clicks.length = 0;
            await window._docSaveDocx();
            var x = (sent[0] || {}).body || {};
            var cell = function (s, r) { var c = (x.cells || []).filter(function (it) { return it.s === s && it.r === r; })[0]; return c ? c.v : '(없음)'; };
            eq('한 번 보낸다', sent.length, 1);
            eq('양식 = dev-proposal', x.template, 'dev-proposal');
            ok('받은 파일 이름 .xlsx', clicks.length === 1 && /^개발발의서_.*\.xlsx$/.test(clicks[0] || ''), JSON.stringify(clicks));
            eq('1. 발의서 D8 작성자', cell('1. 발의서', 'D8'), '총괄자');
            eq('1. 발의서 H8 등록일자 = 오늘', cell('1. 발의서', 'H8'), today);
            eq('1. 발의서 D11 개발 모델명 = KTK 모델명(PN 없이)', cell('1. 발의서', 'D11'), 'TVD>KTTEST01,TB');
            eq('1. 발의서 D13 기획 Start', cell('1. 발의서', 'D13'), '2026-01-05');
            ok('1. 발의서 D20 여러 줄 — 앞 " - " 그대로', /^ - 프로젝트명: /.test(cell('1. 발의서', 'D20')), cell('1. 발의서', 'D20'));
            eq('1. 발의서 I15 총판매수량', cell('1. 발의서', 'I15'), '20K씩');
            eq('1. 발의서 H19 참여인력수', cell('1. 발의서', 'H19'), '4');
            eq('2. Revision B9 = 오늘', cell('2. Revision', 'B9'), today);
            eq('2. Revision E9 = First Release', cell('2. Revision', 'E9'), 'First Release');
            eq('3. 추정재료비 G8(AD Board) = 사람이 고친 값', cell('3. 추정재료비목표', 'G8'), '27');
            eq('3. 추정재료비 H8 = M.C R1 자동값', cell('3. 추정재료비목표', 'H8'), '30');
            eq('3. G7 열 이름 = R2', cell('3. 추정재료비목표', 'G7'), 'R2');
            eq('3. G27 Panel = M.C', cell('3. 추정재료비목표', 'G27'), '90');
            eq('3. G39 금형 BLU = M.C NRE', cell('3. 추정재료비목표', 'G39'), '500');
            eq('3. 영업판가 G33 = 의뢰서 예상판매가', cell('3. 추정재료비목표', 'G33'), '269');
            eq('첨부1 F8 = 시작 월', cell('첨부1. 인건비 산출양식', 'F8'), '26년 1월');
            eq('첨부1 C9 = 첫 사람', cell('첨부1. 인건비 산출양식', 'C9'), '총괄자');
            eq('첨부1 F9 참여율 5% → 0.05', cell('첨부1. 인건비 산출양식', 'F9'), '0.05');
            eq('첨부1 G9 = 달마다 고친 값(2월 20% → 0.2)', cell('첨부1. 인건비 산출양식', 'G9'), '0.2');
            eq('첨부1 H9 = 나머지 달은 참여율(0.05)', cell('첨부1. 인건비 산출양식', 'H9'), '0.05');
            eq('첨부1 참여율은 끝 월(DVR 2027-04)까지 — 16번째 달(U, 2027-04)', cell('첨부1. 인건비 산출양식', 'U9'), '0.05');
            eq('참여율 안 적은 사람은 월 칸 없음', cell('첨부1. 인건비 산출양식', 'F10'), '(없음)');

            // ── D. 📊 엑셀 저장 = 기본 DATA ──
            LOG.push('', '── D. 📊 엑셀 저장(DATA) ──');
            sent.length = 0; wrote.length = 0;
            await window._docExport('xlsx');
            ok('원본 양식을 안 부른다', sent.length === 0, sent.length);
            ok('_DATA.xlsx 로 쓴다', wrote.length === 1 && /_DATA\.xlsx$/.test(wrote[0] || ''), JSON.stringify(wrote));

            // ── E. 설계입력기준서 ──
            LOG.push('', '── E. 설계입력기준서 ──');
            window._docPick('design-input'); await sleep(60);
            body = document.getElementById('doc-page-body');
            eq('원본 형식 = docx', window._docOriginalFmt(window.DOC_FORMS.filter(function (f) { return f.id === 'design-input'; })[0]), 'docx');
            eq('작성자 = PM + 직급', (q('작성자') || {}).value, '총괄자 책임매니저');
            ok('Electrical Spec 첫 줄 = ADB', /^ADB : TESTBD-4CH/.test((q('Electrical Spec') || {}).value || ''), (q('Electrical Spec') || {}).value);
            // ── E2. 🕒 타이밍 표 ← 지원 해상도 · EDID ──
            LOG.push('', '── E2. 타이밍 표 ← 지원 해상도·EDID ──');
            ok('지원 해상도·EDID 가 없으면 자동 줄 없음', !body.querySelector('[data-doc-key^="tim|"]'));
            // 합성 EDID — 상세 타이밍 1개(2560×1440@60, 표준과 다른 값) + 기본 지원 640/800/1024 + 표준 1280×1024
            var EB = (function () {
                var b = []; for (var i0 = 0; i0 < 128; i0++) b.push(0);
                [0x00, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x00].forEach(function (x, i) { b[i] = x; });
                var mf = (20 << 10) | (19 << 5) | 20; b[8] = mf >> 8; b[9] = mf & 0xFF;
                b[10] = 0x34; b[11] = 0x12; b[16] = 5; b[17] = 36; b[18] = 1; b[19] = 4; b[20] = 0x85; b[21] = 70; b[22] = 39;
                b[35] = 0x21; b[36] = 0x08; for (var i1 = 38; i1 < 54; i1++) b[i1] = 0x01; b[38] = 0x81; b[39] = 0x80;
                var t = { p: 24509, ha: 2560, hb: 200, hfp: 40, hsw: 40, va: 1440, vb: 40, vfp: 3, vsw: 5 }, o = 54;
                b[o] = t.p & 0xFF; b[o + 1] = t.p >> 8; b[o + 2] = t.ha & 0xFF; b[o + 3] = t.hb & 0xFF; b[o + 4] = ((t.ha >> 8) << 4) | (t.hb >> 8);
                b[o + 5] = t.va & 0xFF; b[o + 6] = t.vb & 0xFF; b[o + 7] = ((t.va >> 8) << 4) | (t.vb >> 8);
                b[o + 8] = t.hfp; b[o + 9] = t.hsw; b[o + 10] = (t.vfp << 4) | t.vsw; b[o + 11] = 0; b[o + 17] = 0x1E;
                [72, 90, 108].forEach(function (d) { b[d + 3] = 0x10; });
                var s = 0; for (var i2 = 0; i2 < 127; i2++) s += b[i2]; b[127] = (256 - (s & 0xFF)) & 0xFF;
                return b;
            })();
            var unit = window.resActiveUnit();
            window.tabData.resolutionEdidByUnit = {}; window.tabData.resolutionEdidByUnit[unit] = { DP: { hex: window.EDID.hex(EB), file: 'test.ddc' } };
            var pick = {};
            ['VESA 2560×1440@60', 'VESA 1920×1200@60', '1920×1080@60', 'VESA 1024×768@59.8'].forEach(function (l) { pick[window.resKeyOf(l)] = { label: l, ports: { DP: 1 } }; });
            window.tabData.resolutionSpecByUnit = {}; window.tabData.resolutionSpecByUnit[unit] = pick;
            window._docRender(); await sleep(60);
            body = document.getElementById('doc-page-body');
            var tv = function (k, c) { var el = q('tim|' + k + '|c' + c); return el ? el.value : '(칸 없음)'; };
            eq('자동 줄 = 고른 해상도 4개', body.querySelectorAll('[data-doc-key^="tim|"][data-doc-key$="|c0"]').length, 4);
            eq('큰 해상도부터 — 첫 줄 2560×1440', ((body.querySelector('[data-doc-key^="tim|"][data-doc-key$="|c0"]') || {}).value), '"2560x1440"');
            eq('EDID 상세 타이밍이 이긴다 — Dot Clock', tv('2560X1440@60', 1), '245.09');
            eq('EDID — Hsync Start', tv('2560X1440@60', 3), '2600');
            eq('EDID — H Total', tv('2560X1440@60', 5), '2760');
            eq('EDID — V Total', tv('2560X1440@60', 9), '1480');
            eq('EDID 에 없으면 표준 표 — 1920×1080 Dot Clock', tv('1920X1080@60', 1), '148.5');
            eq('표준 표 — 1920×1080 Hsync Start', tv('1920X1080@60', 3), '2008');
            eq('표준 표 — 1024×768 Dot Clock', tv('1024X768@60', 1), '65');
            eq('주사율은 고른 이름 그대로(59.8)', tv('1024X768@60', 10), '59.8');
            eq('RB 가 다르면 표준 값 안 씀 — 1920×1200 Dot Clock 비움', tv('1920X1200@60', 1), '');
            eq('그래도 X 는 적는다', tv('1920X1200@60', 2), '1920');
            eq('그래도 Y 는 적는다', tv('1920X1200@60', 6), '1200');
            // 사람이 고친 칸이 이긴다
            var hc = q('tim|1920X1080@60|c1');
            if (hc) { hc.value = '148.35'; hc.dispatchEvent(new Event('input', { bubbles: true })); }
            await sleep(30);
            // 타이밍 줄 하나 더하기(진짜 입구) + 값 — 자동 줄 뒤에 붙는다
            window._docXrowAdd('design-input', 'di_tim'); await sleep(60);
            body = document.getElementById('doc-page-body');
            var timIn = body.querySelector('input[data-doc-key^="x|di_tim|"]');
            ok('타이밍 줄 추가', !!timIn);
            if (timIn) { timIn.value = '"640x240"'; timIn.dispatchEvent(new Event('input', { bubbles: true })); }
            await sleep(30);
            sent.length = 0; clicks.length = 0;
            await window._docSaveDocx();
            var p = (sent[0] || {}).body || {}, v = p.values || {};
            eq('양식 = design-input', p.template, 'design-input');
            ok('받은 파일 이름 .docx', clicks.length === 1 && /^설계입력기준서_.*\.docx$/.test(clicks[0] || ''), JSON.stringify(clicks));
            eq('표지 code', v.code, 'G0000TT');
            eq('표지 writer', v.writer, '총괄자 책임매니저');
            eq('rev.r1.c3 = Initial Data', v['rev.r1.c3'], 'Initial Data');
            eq('req.r1.c2 Screen Size = 의뢰서 패널 사이즈', v['req.r1.c2'], '32"');
            eq('req.r2.c2 Resolution', v['req.r2.c2'], '2560 X 1440');
            eq('req.r9.c2 Signal Input', v['req.r9.c2'], 'DP');
            eq('cmp.r1.c1 = 기본 규격', v['cmp.r1.c1'], 'CB safety');
            eq('bm.r1.c2 Luminance', v['bm.r1.c2'], '300 ~ 350 nits');
            eq('elec.l1', v['elec.l1'], 'ADB : TESTBD-4CH');
            eq('타이밍 자동 4줄 + 사람 1줄 → trim.tim=5', (p.trim || {}).tim, 5);
            eq('tim.r1.c0 = 2560×1440', v['tim.r1.c0'], '"2560x1440"');
            eq('tim.r1.c1 = EDID Dot Clock', v['tim.r1.c1'], '245.09');
            eq('tim.r3.c1 = 사람이 고친 값', v['tim.r3.c1'], '148.35');
            eq('tim.r4.c10 = 59.8', v['tim.r4.c10'], '59.8');
            eq('tim.r5.c0 = 사람 줄', v['tim.r5.c0'], '"640x240"');
            // 지원 해상도를 안 골랐으면 EDID 모드로
            window.tabData.resolutionSpecByUnit[unit] = {};
            var tl = window._devTimData().list;
            eq('고른 해상도 없으면 EDID 모드 수(DTD 1 + 기본 지원 3 + 표준 1)', tl.length, 5);
            eq('EDID 모드도 큰 것부터', tl[0] && tl[0].key, '2560X1440@60');
            eq('EDID 의 1280×1024 = 표준 표 108', window.DOC_AUTO_HOOKS.dp(window._dgCollect(), 'tim:1280X1024@60:1').v, '108');
            // 양식 표는 24줄 — 넘치면 알린다(조용히 버리지 않는다)
            var many = {};
            window.resAllRows().slice(0, 26).forEach(function (r) { many[r.key] = { label: r.label, ports: { DP: 1 } }; });
            window.tabData.resolutionSpecByUnit[unit] = many;
            sent.length = 0; toasts.length = 0;
            await window._docSaveDocx();
            var p2 = (sent[0] || {}).body || {};
            eq('넘쳐도 양식엔 24줄', (p2.trim || {}).tim, 24);
            ok('넘친 줄 수를 알린다(26+사람 1 → 3줄)', toasts.some(function (t) { return /뒤 3줄은 빠졌습니다/.test(t); }), toasts.join(' | '));
            ok('백엔드엔 timDropped 안 보냄', !('timDropped' in p2));

            // ── F. 🏢 그룹웨어에서 개발 의뢰서 바로 가져오기 ──
            //   진짜 입구 `_docImportPick`(헤더 📂) → js/47 프로젝트 문서 찾기 → 고르기 창 → `_docGwChoose`(줄 클릭) → 같은 파서.
            //   가짜는 백엔드 응답(doclist·body-html)과 로그인 게이트뿐.
            LOG.push('', '── F. 그룹웨어에서 의뢰서 가져오기 ──');
            gwMode = 'ok'; gwCalls.length = 0;
            window._gwEnsureLogin = async function () { return gwLogin; };
            window.tabData.devRequest = null;
            // 🏢 [2026-12-08 사용자 신고 "그룹웨어 검색해서 채워주는 기능이 안 보인다"] 문서 위 '🏢 개발 의뢰서' 줄의 버튼이 입구다.
            //    사람이 누르는 그대로 — 그려진 문서에서 버튼을 찾아 누른다.
            window._docRender(); await sleep(80);
            var barBtn = function (re) {
                return [].slice.call(document.querySelectorAll('.dev-req-bar button')).filter(function (x) {
                    return re.test(x.textContent) && x.offsetParent !== null; })[0];
            };
            var openGwPicker = async function () {
                var b0 = barBtn(/그룹웨어에서 찾기|다른 의뢰서 고르기/);
                if (b0) b0.click();
                await sleep(200);
                return !!b0;
            };
            ok('문서 위에 의뢰서 줄이 보인다', !!document.querySelector('.dev-req-bar'));
            ok('의뢰서 없을 때 [🏢 그룹웨어에서 찾기] 버튼', await openGwPicker());
            var gov = document.getElementById('docgw-overlay');
            ok('고르기 창이 열린다', !!gov && gov.style.display !== 'none');
            var gp = window._docGwPending || {};
            ok('양식 이름으로 전부 찾는다(searchtype=formName)', gwCalls.some(function (u) { return /doclist\?.*searchtype=formName/.test(u); }), gwCalls.join(' | '));
            eq('개발 의뢰서 양식만·열람 가능한 것만 남긴다(기안서·권한 없음 빠짐)', (gp.docs || []).length, 2);
            eq('이 프로젝트(TP32) 의뢰서가 더 오래됐어도 맨 위', ((gp.docs || [])[0] || {}).docNum, 'T3T-0000-001');
            // ⭐ 는 앱이 화면 이모지를 선 아이콘(js/19 `_icoPaintAll`, <i class="ti ti-star">)으로 바꾸는 시점에 따라 글자이거나 아이콘이다 — 둘 다 받는다
            var starOf = function (docNum) {
                var td = [].slice.call(document.querySelectorAll('#docgw-body td')).filter(function (x) { return x.textContent.indexOf(docNum) >= 0; })[0];
                return !!td && (/⭐/.test(td.textContent) || !!td.querySelector('.ti-star'));
            };
            ok('맨 위에 ⭐ 표시', starOf('T3T-0000-001'));
            ok('다른 프로젝트 의뢰서엔 ⭐ 없음', !starOf('T3T-0000-003'));
            ok('창에 파일로 불러오는 길', /파일로 불러오기/.test((document.getElementById('docgw-body') || {}).innerHTML || ''));
            window._docGwChoose(0); await sleep(150);
            var RR = window.tabData.devRequest || {};
            eq('그룹웨어 문서를 같은 파서로 — 문서번호', RR.docNo, 'T3T-0000-001');
            eq('고른 문서 id 를 남긴다', RR.gwDocId, '777');
            eq('칸도 읽힌다(발주형식)', (RR.map || {})['발주형식'], 'OEM');
            ok('body-html 을 고른 문서 id 로 부른다', gwCalls.some(function (u) { return /body-html\?docId=777$/.test(u); }), gwCalls.join(' | '));
            ok('그룹웨어 탭을 옮기는 /gw/approval/read 는 안 부른다', !gwCalls.some(function (u) { return /\/gw\/approval\/read/.test(u); }));
            ok('가져온 뒤 줄에 문서번호가 보인다', /T3T-0000-001/.test((document.querySelector('.dev-req-bar') || {}).textContent || ''));
            var rl = barBtn(/다시 가져오기/);
            ok('가져온 뒤 [🔄 다시 가져오기] 버튼', !!rl);
            gwCalls.length = 0;
            if (rl) { rl.click(); await sleep(150); }
            ok('다시 가져오기는 고르기 없이 같은 문서 id 로', gwCalls.length === 1 && /body-html\?docId=777$/.test(gwCalls[0] || ''), gwCalls.join(' | '));
            // 백엔드 재시작 전(404) — 정직하게 말하고 의뢰서는 그대로
            gwMode = '404'; var t404 = toasts.length;
            var got404 = await window.devRequestGwChoose({ id: 777, docNum: 'T3T-0000-001' });
            ok('404 면 false', got404 === false);
            ok('404 면 재시작 안내', toasts.slice(t404).some(function (t) { return /재시작/.test(t); }), toasts.slice(t404).join(' | '));
            eq('404 여도 기존 의뢰서는 그대로', (window.tabData.devRequest || {}).docNo, 'T3T-0000-001');
            // 로그인 못 하면 파일 고르기로
            gwMode = 'ok'; gwLogin = { ok: false, message: '로그인 실패' };
            var filePicked = 0, keepFp = window._docImportFilePick;
            window._docImportFilePick = function () { filePicked++; };
            try { await openGwPicker(); } finally { window._docImportFilePick = keepFp; }
            eq('로그인 실패면 파일 고르기로 넘어간다', filePicked, 1);
            if (window._docGwClose) window._docGwClose();

            // ── G. 📂 기존 개발발의서(.xlsx)·설계입력기준서(.docx) 불러오기 — 왕복 ──
            //   원본저장이 보낼 칸 그대로 엑셀을 만들어(날짜는 날짜 서식 숫자로) 진짜 입구 `_docImportFile` 로 넣고,
            //   문서를 비운 뒤 다시 원본저장 칸을 뽑아 처음과 같은지 본다. 기준서는 백엔드 응답(양식 칸 값)만 가짜.
            LOG.push('', '── G. 기존 발의서·기준서 불러오기(왕복) ──');
            window._docPick('dev-proposal'); await sleep(60);
            window._docSetField('dev-proposal', '과제등급', 'B');
            window._docSetField('dev-proposal', 'cost|27|G', '90');
            window._docSetField('dev-proposal', 'inv|L12', '20');
            window._docSetField('dev-proposal', '개발인건비 (원)', '1234567');
            await sleep(30);
            var before = window._devProposalCells();
            var serial = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000 : null; };
            var wbX = XLSX.utils.book_new();
            ['1. 발의서', '2. Revision', '3. 추정재료비목표', '4, 제품개발투자비용', '첨부1. 인건비 산출양식'].forEach(function (sn) {
                var ws = { '!ref': 'A1:Z60' };
                before.filter(function (c) { return c.s === sn; }).forEach(function (c) {
                    var d = serial(c.v);
                    ws[c.r] = d != null ? { t: 'n', v: d, z: 'yyyy-mm-dd' } : (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(c.v) ? { t: 'n', v: +c.v } : { t: 's', v: c.v });   // '00' 같은 글은 글로(원본도 글)
                });
                XLSX.utils.book_append_sheet(wbX, ws, sn);
            });
            var bytes = XLSX.write(wbX, { type: 'array', bookType: 'xlsx' });
            var keepDocs = window.tabData.documents;
            window.tabData.documents = {};
            window._docRender(); await sleep(60);
            ok('비운 뒤엔 사람 값이 없다(과제등급)', !(window._docFormValues('dev-proposal').f['과제등급']));
            var tg1 = toasts.length;
            await window._docImportFile(new File([bytes], '개발발의서_시험.xlsx')); await sleep(80);
            ok('불러오기 알림', toasts.slice(tg1).some(function (t) { return /개발발의서 — 칸 \d+개/.test(t); }), toasts.slice(tg1).join(' | '));
            var after = window._devProposalCells();
            var sig = function (L) { return L.map(function (c) { return c.s + '!' + c.r + '=' + c.v; }).sort(); };
            var miss = sig(before).filter(function (x) { return sig(after).indexOf(x) < 0; });
            var extra = sig(after).filter(function (x) { return sig(before).indexOf(x) < 0; });
            ok('왕복 — 원본저장 칸이 처음과 같다(' + before.length + '칸)', !miss.length && !extra.length, miss.slice(0, 5).join(' / ') + ' · 더 생김: ' + extra.slice(0, 5).join(' / '));
            eq('날짜 칸이 날짜로 돌아온다(등록일자)', window._docFormValues('dev-proposal').f['등록일자'], (before.filter(function (c) { return c.r === 'H8'; })[0] || {}).v);
            var nPeople = window._docFormValues('dev-proposal').t.dp_people.length;
            await window._docImportFile(new File([bytes], '개발발의서_시험.xlsx')); await sleep(80);
            eq('두 번 불러와도 줄이 늘지 않는다', window._docFormValues('dev-proposal').t.dp_people.length, nPeople);
            // 사람 줄 — 파일에만 있는 사람은 소속이 같아도 따로 줄(소속으로 합치지 않는다)
            var wbP = XLSX.read(bytes, { type: 'array', cellNF: true });
            var s5 = wbP.Sheets['첨부1. 인건비 산출양식'];
            s5.C20 = { t: 's', v: '외부1' }; s5.B20 = { t: 's', v: '개발3팀' }; s5.F20 = { t: 'n', v: 0.1 };
            s5.C21 = { t: 's', v: '외부2' }; s5.F21 = { t: 'n', v: 0.2 }; s5.G21 = { t: 'n', v: 0.2 }; s5.H21 = { t: 'n', v: 0.4 };
            var bytesP = XLSX.write(wbP, { type: 'array', bookType: 'xlsx' });
            await window._docImportFile(new File([bytesP], '개발발의서_시험2.xlsx')); await sleep(80);
            var pr = window._docFormValues('dev-proposal').t.dp_people.filter(function (r) { return /^외부/.test(r.cells[1]); });
            eq('파일에만 있는 두 사람 = 사람 줄 둘', pr.length, 2);
            eq('합친 소속 칸은 이어받는다', pr[1] && pr[1].cells[0], '개발3팀');
            eq('참여율 0.2 → 20', pr[1] && pr[1].cells[4], '20');
            eq('새 사람 줄도 다른 달은 달 칸으로(3월 40)', pr[1] && window._docDataOf('dev-proposal').fields['pplm|' + pr[1].id + '|2026-03'], '40');
            ok('왕복 — 달마다 고친 값(2월 20%)이 돌아온다', window._docDataOf('dev-proposal').fields['pplm|f0|2026-02'] === '20', window._docDataOf('dev-proposal').fields['pplm|f0|2026-02']);
            // 기준서 — 원본저장 값 그대로가 백엔드 읽기 결과라고 보고 왕복
            window._docPick('design-input'); await sleep(60);
            window._docSetField('design-input', 'bm|note', 'LCM Spec');
            await sleep(30);
            var dBefore = window._designInputPayload().values;
            var parsed = JSON.parse(JSON.stringify(dBefore));
            parsed['tim.r30.c0'] = '[TESTGROUP]';    // 지원 해상도에 없는 줄(묶음 제목) → 사람 줄
            for (var pc = 1; pc <= 10; pc++) parsed['tim.r30.c' + pc] = '';
            parseFetch = { ok: true, values: parsed, missing: [] };
            window.tabData.documents = {};
            window._docRender(); await sleep(60);
            var tg2 = toasts.length;
            await window._docImportFile(new File(['PK'], '설계입력기준서_시험.docx')); await sleep(80);
            ok('기준서 불러오기 알림', toasts.slice(tg2).some(function (t) { return /설계입력기준서 — 칸 \d+개/.test(t); }), toasts.slice(tg2).join(' | '));
            var dAfter = window._designInputPayload().values;
            var dMiss = Object.keys(dBefore).filter(function (k) { return String(dBefore[k] || '') !== String(dAfter[k] || ''); });
            ok('왕복 — 기준서 원본저장 값이 처음과 같다(' + Object.keys(dBefore).length + '칸)', !dMiss.length, dMiss.slice(0, 5).map(function (k) { return k + ':' + dBefore[k] + '→' + dAfter[k]; }).join(' / '));
            ok('지원 해상도에 없는 타이밍 줄은 사람 줄로', window._docFormValues('design-input').t.di_tim.some(function (r) { return /^r/.test(r.id) && r.cells[0] === '[TESTGROUP]'; }));
            parseFetch = { ok: false, error: '' }; parseStatus = 404; var tg3 = toasts.length;
            await window._docImportFile(new File(['PK'], '설계입력기준서_시험.docx'));
            ok('백엔드 재시작 전(404)이면 안내', toasts.slice(tg3).some(function (t) { return /재시작/.test(t); }), toasts.slice(tg3).join(' | '));
            parseStatus = 200;
            window.tabData.documents = keepDocs;
            ok('그림이 없으면 images 비어 있음', !Object.keys(p.images || {}).length, JSON.stringify(p.images));
            ok('그림 자리 비움 안내 토스트', toasts.some(function (t) { return /그림 없는 자리 4곳/.test(t); }), toasts.slice(-2).join(' | '));
        } catch (e) {
            ok('예외 없이 끝남', false, String(e && e.stack || e));
        } finally {
            window.saveToGoogleDrive = keep.save; window.autoSaveCurrentSnapshot = keep.auto; window.collectTabData = keep.collect;
            window.showToast = keep.toast; window._markNonGanttDirty = keep.dirty; window.projectMeta = keep.meta; window.tabData = keep.tab;
            window.fetch = keep.fetch; window.confirm = keep.confirm; HTMLAnchorElement.prototype.click = keep.click;
            if (keep.xw) XLSX.writeFile = keep.xw;
            window._docState = keep.state; window.mcActiveUnit = keep.unit; window._gwEnsureLogin = keep.gwLogin;
            try { window._docRender(); } catch (e2) { /* 되돌린 상태로 */ }
        }
        LOG.push('', (FAIL ? '❌' : '✅') + ' ' + OK + '/' + (OK + FAIL) + ' 통과' + (FAIL ? '  (실패 ' + FAIL + '건)' : ''));
        console.log(LOG.join('\n'));
        return { ok: OK, fail: FAIL, sent: allSent };   // 보낸 값 전부 — 백엔드 하네스(tests/test_dev_docs_fill.py)에 그대로 넣어 볼 수 있다
    };
    console.log('📝 준비됨 — `await __devDocsTest()` (프로젝트 안 연 상태에서)');
})();
