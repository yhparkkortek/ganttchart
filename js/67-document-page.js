// 📄 [2026-11-09] Document 페이지 — 문서를 골라 **그 자리에서 쓰고 그 모양 그대로 출력**한다
//
//   사용자 요청(2026-11-09, 2차):
//     · "PART 페이지처럼 메뉴는 클릭하면 드롭다운 되어서 선택할 수 있도록, 전체 UI 도 통일화"
//     · "문서 출력물은 작성된 문서 형식으로 출력되도록, 엑셀은 옵션 선택"
//     · "문서 양식을 가능한 동일하게", "UI 도 문서 스타일도 가능한 원본 문서와 비슷하게"
//     · "첨부가 필요한 곳에는 첨부를 넣을 수 있는 UI"
//
//  ■ 구조 — PARTS(js/23 `_toggleElecViewDropdown`)와 **같은 드롭다운**
//     헤더 `📄 <문서> ▾` 를 누르면 목록이 뜨고, 고르면 본문이 그 서식으로 바뀐다.
//     팝업은 앱 공용 클래스 `row-action-popup` 을 그대로 쓴다(UI 통일).
//
//  ■ 출력 — **문서 형식이 기본**, 엑셀은 옵션
//     `🖨 문서 출력` = 화면에 보이는 **그 문서 모양 그대로** 인쇄/PDF.
//        ⚠️ 2026-11-05 에 인쇄 버튼 11개를 없애고 Ctrl+P 로 돌렸는데, 여기는 **출력이 기능 자체**라
//           버튼을 둔다(사용자 요청). 누르면 하는 일은 `window.print()` 하나 —
//           준비(`beforeprint`)는 기존 경로를 그대로 탄다.
//     `📊 엑셀` / `📊 PPT`(가진 문서만) / `📁 NAS` 는 **옵션**이다.
//
//  ■ 서식이 곧 화면이고 곧 엑셀 (`DOC_FORMS`)
//     구역 종류: fields · table · text · attach · milestones · members · spec · materials
//     새 문서 = 항목 하나. 화면·엑셀·인쇄가 같이 따라온다.
//
//  ■ 값의 규칙 (js/47 기안 작성기와 같은 원칙)
//     자동값은 `_dgCollect()` 에서 오고 **저장하지 않는다** → 앱이 바뀌면 문서도 따라간다.
//     사람이 고친 값만 `tabData.documents[문서id].fields` 에 적히고 `↺` 로 되돌린다.
(function () {
    'use strict';

    var BACKEND = 'http://127.0.0.1:5000';
    var DOC_ROOT = 'DOCUMENT';
    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var _esc = function (s) { return window.escapeHtml ? window.escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s); };
    var _toast = function (m, k) { if (window.showToast) window.showToast(m, k || 'info'); };

    // ── 📦 샘플 출고 이력 (데이터) ───────────────────────────────────────
    //   사용자 결정(2026-11-09): "제작 회차·출고 일자에 따라 샘플 출고 이력이 남아야 한다.
    //   문서번호를 부여할지 Proto A/B/C 로 할지 — 어떤 거래선은 ES·PP 를 쓰는 등 다양하니
    //   **기본은 PROTO A,B,C 로 가고 수정할 수 있게**."
    //   ⚠️ 그래서 회차는 **고르는 값이 아니라 적는 값**이다(기본값만 넣어 주고 자유 수정).
    //      거래선 어휘를 코드에 박으면 새 거래선마다 코드를 고쳐야 한다.
    // 📦 [2026-12-02 사용자 요청] "PROTO MP 라벨사양서 구분이 필요" — 양산(MP) 단계도 회차
    //    목록에 기본으로 들어 있어야 ➕ 로 바로 고를 수 있다(PROTO 묶음과는 완전히 다른 회차).
    window.DOC_SAMPLE_STAGES = window.DOC_SAMPLE_STAGES || ['PROTO A', 'PROTO B', 'PROTO C', 'ES', 'PP', 'MP'];
    // 🔍 그룹웨어에서 찾아 고를 양식 (데이터) — 영업이 개발로 발행하는 의뢰서.
    //   ⚠️ 양식 이름은 그룹웨어가 돌려주는 **그대로**다(실측). 다른 이름이 늘면 여기 한 줄.
    window.DOC_REQ_FORMS = window.DOC_REQ_FORMS || ['샘플/시제품 의뢰서', '기안서[시제품 제작의뢰서]'];

    var MAT_ROWS = [
        { item: 'LCM(Panel)', cat: 'PANEL' },
        { item: 'A/D Board',  cat: 'AD BOARD' },
        { item: 'Converter',  cat: 'CONVERTER' },
        { item: 'TSP(Glass)', cat: 'TSP/GLASS' },
        { item: 'TSP CTRL',   cat: 'TOUCH CTRL' }
    ];
    // 시제품 제작의뢰서 구역 — Sample Report 안에도 **같은 표**가 들어간다(실측).
    //  ⚠️ 두 군데에 베껴 쓰지 않는다 — 한 번 만들어 양쪽이 같이 쓴다.
    var _protoReqSections = function () {
        return [
            // 📦 [2026-11-09 사용자 요청] 출고 이력은 **맨 위**다 — 이 문서가 "몇 회차의 샘플인가"
            //    를 먼저 보여 줘야 아래 내용을 읽을 수 있다(Sample Report 에서는 표지 바로 아래).
            { title: '# 샘플 출고 이력', kind: 'history' },
            {
                title: '시제품 제작의뢰서', cols: 2,
                fields: [
                    { key: '프로젝트 코드', from: 'meta.프로젝트코드' },
                    // 👤 [2026-12-01 사용자 결정] 이 칸은 **제품(모델) 담당자 = PM** 이다 — 예전엔 HW 담당자 이름을 넣어
                    //    PM 과 HW 담당자가 섞였다. 저장 열쇠(`key`)는 그대로 두고(적어 둔 값 보존) 보이는 이름·값만 PM 으로.
                    //    모델명세서 `DRAFTER` 도 같은 날 PM 으로 바꿨다(사용자 결정).
                    { key: '모델 담당자', label: 'PM',  from: 'meta.프로젝트담당자' },
                    { key: '기구 담당자',   from: 'meta.기구담당자' },
                    { key: 'FW 담당자',    from: 'meta.FW담당자' },
                    { key: '제품 코드',     from: 'meta.제품코드' },
                    { key: '모 델 명',      from: 'meta.모델풀네임' },
                    { key: 'B U Y E R',   from: 'meta.고객사' },
                    // 📅 [2026-11-30 사용자 요청] 일자·기간은 전부 달력으로 고친다 · 자동값도 전부 고칠 수 있다(고치면 그 값이 이긴다)
                    //    출고 요청 일자·출고 수량은 샘플/시제품 의뢰서(그룹웨어)에 있다 — 지금은 사람이 적고, 칸 아래 [🔗 의뢰서 열기]로 본다(`reqLink`).
                    { key: '출고 요청일', label: '출고 요청 일자', date: true, reqLink: true },
                    { key: '총 제작수량',   hint: '예: 36 (24고객 + 12개발검토)' },
                    { key: '조립 예상일', label: '조립 예상 일자', date: true },
                    { key: '출고 수량',     hint: '예: 24 (USA X 1 + UK X 1 + CTR X 22)', reqLink: true },
                    // 제작 기간 = 조립 예상 일자 ~ (출고 요청 일자 − 3일) — 규칙은 `DOC_MAKE_PERIOD`(데이터)
                    { key: '제작 기간',     from: 'calc:period', range: true },
                    // 개발 단계·제작 회차 = 지금 보는 회차의 샘플 출고 이력 줄
                    { key: '개발 단계',     from: 'round:stage', hint: 'Proto A / Proto B / ES / PP' },
                    { key: '제작 회차',     from: 'round:seq',   hint: '예: 1' }
                ]
            },
            {
                // 🎯 전부 Customer SPEC 에서 온다(실측 이름) — F/W·EDID 는 js/43 이 보탠 항목이다.
                title: '광학 사양 · 펌웨어', cols: 2,
                fields: [
                    { key: 'X',  from: 'specX',  hint: '예: 0.305' },
                    { key: 'Y',  from: 'specY',  hint: '예: 0.335' },
                    { key: 'Lv', from: 'specLv', hint: '예: 500~550' },
                    { key: 'FW Ver',         from: 'specFw',   hint: '확정 전이면 비워 두세요' },
                    // 🧬 [2026-11-25] 불러 둔 EDID(js/69) 가 먼저 — 없으면 Customer SPEC 그대로
                    { key: 'EDID CHECK SUM', from: 'edid:ALL:sum', hint: '예: DP 0x36' }
                ]
            },
            // 🖥 EDID 가 어떤 해상도를 어느 입력으로 받는가 — 고르는 건 팝업(js/69)이 한다.
            //   ⚠️ 여기엔 **고른 줄만** 찍는다(카탈로그가 150줄이 넘는다).
            { title: '# 지원 해상도 (RESOLUTION SPEC)', kind: 'resolution' },
            {
                title: '# 주요자재', kind: 'table',
                columns: ['항목', '코드', '부품 명', '비고'],
                rows: MAT_ROWS.map(function (m) {
                    return { cells: [{ fixed: m.item },
                                     { key: m.item + '|코드',  from: 'mat:' + m.cat + ':pn' },
                                     { key: m.item + '|부품명', from: 'mat:' + m.cat + ':desc' },
                                     { key: m.item + '|비고' }] };
                })
            },
            { title: '# 요청사항', kind: 'text', key: '요청사항',
              hint: '예: Auto GAMMA Calibration / CUTTING 모델 원자재 …' },
            { title: '# 참고 자료', kind: 'text', key: '참고자료',
              hint: '제품 spec / 패널 spec / Cutting 도면 등' }
        ];
    };

    // ── 📚 문서 서식 카탈로그 (데이터) ──────────────────────────────────
    window.DOC_FORMS = window.DOC_FORMS || [
        {
            id: 'proto-req', icon: '🧾', label: '시제품 제작의뢰서', folder: '시제품 제작의뢰서', original: 'docx',
            // 🙈 [2026-11-11 사용자 결정] **목록에서 숨긴다** — Sample Report 가 이 7구역을
            //    통째로 품고 있어(원본 .docx 의 `TABLE#3` 이 바로 이것) 드롭다운에 둘 다 있으면
            //    "같은 문서를 두 번 쓰는 것"처럼 보인다. ⚠️ 지우지 않는다 —
            //    출고 이력의 주인(`HIST_FORM='proto-req'`)이고 구역 묶음(`_protoReqSections()`)도
            //    여기 있다. 되돌리려면 **이 한 줄만** 지우면 된다.
            hidden: true,
            note: '그룹웨어 기안의 본문 표와 같은 서식입니다(실측 RD3-2604-016).',
            nameOf: function (ctx) { return _projKey(ctx) + '_시제품 제작의뢰서_' + _today(); },
            sections: _protoReqSections()
        },
        {
            // 🧾 실측 원본: `260311_LNW_Slim Slot iDeck_KTBR14DPS01_Proto B_Sample Report_V00.docx`
            //    원본은 **7부 구성**이다(표지 뒤 '#문서 구분' 표에 그렇게 적혀 있다).
            //    ⚠️ SAMPLE CHECK SHEET(하드웨어·펌웨어·기구 6장, 300행 체크표)는 아직 안 넣었다 —
            //       넣을 땐 `kind:'check'` 를 새로 만들어 붙인다. 모르는 척하지 않고 적어 둔다.
            id: 'sample-report', icon: '📑', label: 'Sample Report (시제품)', folder: 'SAMPLE REPORT', original: 'docx',
            perRound: true,   // 📦 회차마다 문서가 따로 생긴다(실측 원본 파일 이름에도 'Proto B' 가 들어 있다)
            note: '원본 구성: ①시제품 제작의뢰서 ②라벨 사양 ③검토 내역서(시제품팀) '
                + '④광학 측정 ⑤제작 특이사항 ⑥검토 내역서(제품보증팀) ⑦SPL Check sheet. '
                + '⑦ 체크시트(6장·300행)는 아직 안 들어갑니다.',
            nameOf: function (ctx) {
                var rd = (window._docState && window._docState.round) || '';
                return _ymd() + '_' + _projKey(ctx) + (rd ? '_' + rd : '') + '_Sample Report_V00';
            },
            sections: [
                {
                    title: 'Sample Report', kind: 'cover', cols: 2,
                    fields: [
                        { key: 'Customer',     from: 'meta.고객사' },
                        { key: 'Project Name', from: 'meta.프로젝트명' },
                        { key: 'Model Name',   from: 'meta.KTK모델명' },
                        // 📦 이 보고서가 **몇 회차의 샘플**인지 — 실측 원본 파일 이름에도 들어 있다
                        { key: 'Sample Stage', from: 'round' },
                        { key: 'ISSUE DATE',   from: 'today', date: true }   // 기본은 오늘, 달력으로 고친다
                    ]
                }
            ].concat(_protoReqSections()).concat([
                {
                    title: '시제품 라벨 사양', cols: 1,
                    fields: [
                        // 🔖 [2026-11-30] 같은 회차 라벨사양서에서 자동(고치면 그 값이 이긴다)
                        { key: '라벨 인쇄 사양', from: 'labelspec:print', hint: '라벨에 들어갈 내용(규격·인증 표시 등)' },
                        { key: '부착 위치',      from: 'labelspec:pos', hint: '예: 후면 Back cover 우측 하단' }
                    ]
                },
                { title: '라벨 사양 (라벨사양서)', kind: 'labelref' },
                { title: '라벨 도면 · 이미지', kind: 'attach', key: 'att_label',
                  hint: '라벨 도면이나 부착 위치 사진을 올려 주세요.' },
                {
                    title: '시제품 검토 내역서 (시제품팀)', cols: 2,
                    fields: [
                        { key: '작 성 일', label: '작성 일자', from: 'today' },
                        { key: '작 성 부 서', hint: '시제품팀' },
                        { key: '작 성 자' },
                        { key: '제품 출고일', label: '제품 출고 일자', date: true },
                        { key: '제 목',      hint: '예: LNW>COSMIC SLIM SLOT 15.6"(1/2) 샘플 의뢰서' },
                        { key: '요청부서',   from: 'meta.팀' },
                        { key: 'PM 담당자',  from: 'meta.프로젝트담당자' },
                        { key: '총 제작수량(검토)' },
                        { key: '출고 수량(검토)' }
                    ]
                },
                {
                    title: '시제품 검토 내역서 (제품 보증팀) · 광학 측정', cols: 2,
                    fields: [
                        { key: '접수일', label: '접수 일자', date: true },
                        { key: '검사일자', label: '검사 일자', date: true },
                        { key: 'Label No.' }, { key: '검사자' },
                        { key: '부적합 내역', hint: '없으면 "없음"' },
                        { key: '계측기',      hint: '예: CA-210' }
                    ]
                },
                {
                    title: '광학 측정 데이터', kind: 'table',
                    columns: ['Items', 'DP_1', 'DP_2', '비고'],
                    rows: [
                        { cells: [{ fixed: 'White Color x' }, { key: 'opt|x1' }, { key: 'opt|x2' }, { key: 'opt|xn' }] },
                        { cells: [{ fixed: 'White Color y' }, { key: 'opt|y1' }, { key: 'opt|y2' }, { key: 'opt|yn' }] },
                        { cells: [{ fixed: 'Luminance Lv' }, { key: 'opt|lv1' }, { key: 'opt|lv2' }, { key: 'opt|lvn' }] }
                    ]
                },
                // 🔬 [2026-11-12 요청] "Gamma tuning 로그로 샘플 광학 측정 이력을 남기고 싶다" —
                //    위 표는 사람이 손으로 두 지점만 적는 칸이고, 이건 **Gamma 리포트 zip(바코드별
                //    Final_Report.txt)을 통째로 가져와 자동으로 쌓는** 이력이다. 다른 이름이다.
                { title: '🔬 광학 측정 이력 (Gamma 리포트, 바코드별)', kind: 'optical', print: { land: true } },   // 19열 표라 기본 가로(2026-12-23 사용자 요청)
                {
                    title: 'OSD Control', cols: 2,
                    fields: [
                        { key: 'Brightness',    hint: '예: 75' },
                        { key: 'Contrast',      hint: '예: 50' },
                        { key: 'Color Temp',    hint: '예: 6500K' },
                        { key: 'R/G/B Setting', hint: '예: 128 / 128 / 128' }
                    ]
                },
                { title: '# 제품 외관', kind: 'attach', key: 'att_out',
                  hint: '외관 사진을 올려 주세요(여러 장 가능).' },
                { title: '# 제품 내부', kind: 'attach', key: 'att_in',
                  hint: '내부 사진을 올려 주세요.' },
                { title: '# 문제점 개선 요청', kind: 'attach', key: 'att_issue',
                  hint: '문제가 보이는 사진·자료를 올려 주세요.' },
                { title: '# 제작 특이사항', kind: 'text', key: '제작특이사항' },
                // ✅ SPL Check sheet — 항목은 js/68 `DOC_CHECK_SHEETS`(원본에서 기계로 뽑은 데이터)
                { title: 'SPL Check sheet', kind: 'check', print: { newPage: true, onePage: true } },   // 시트마다 한 쪽(2026-12-23 사용자 요청, js/107)
                {
                    title: '디버깅 내역', cols: 2, print: { newPage: true },
                    fields: [
                        { key: '디버깅 제목' },
                        { key: '발생 부문',  hint: '예: H/W, F/W - EMI' },
                        { key: '발생 일자', label: '발생 일자', date: true },
                        { key: '디버깅 담당자' },
                        // 글 + 참고 자료(2026-12-23 사용자 요청) — att = 그 칸 아래 첨부 칸의 저장 열쇠(att[…])
                        { key: '문제 발생',  wide: true, area: true, rows: 3, att: 'att_dbg_problem' },
                        { key: '발생 요인',  wide: true, area: true, rows: 3, att: 'att_dbg_cause' },
                        { key: '해결 방법',  wide: true, area: true, rows: 3, att: 'att_dbg_fix' }
                    ]
                }
            ])
        },
        {
            id: 'stage-dr', icon: '📊', label: 'DR / DVR 발표자료', folder: 'DR_DVR 발표자료', original: 'pptx',
            perRevision: true,   // 🏷 [2026-12-09 사용자 요청] 라벨사양서처럼 R1/R2… 리비전 바·VS
            builder: 'stage-dr', stages: ['Kickoff & Proto DR', 'Proto DR', 'DVR', 'PRA'],
            note: '도면·사진·블록도는 들어가지 않습니다(사람이 넣는 부분). 원본저장(PPT)으로 받으면 슬라이드 6장입니다.',
            nameOf: function (ctx, opt) {
                return _projKey(ctx) + (ctx.meta.인치 ? '_' + ctx.meta.인치 + 'in' : '')
                     + '_' + ((opt && opt.stage) || 'DR') + '_V00_'
                     + (window._dgEnDate ? window._dgEnDate() : _today());
            },
            sections: [
                {
                    title: 'PROJECT SUMMARY', cols: 2,
                    fields: [
                        { key: '프로젝트 코드', from: 'meta.프로젝트코드' },
                        { key: '제품 코드',     from: 'meta.제품코드' },
                        { key: '모델명',        from: 'meta.모델풀네임' },
                        { key: '고객사',        from: 'meta.고객사' },
                        { key: '적용 목적',     from: 'overview.purpose', wide: true },
                        { key: '연간 수요량',   from: 'overview.volume' },
                        { key: '목표 양산 일정', from: 'overview.mpDate' },
                        { key: '추진 배경',     from: 'overview.background', wide: true },
                        { key: '추정 재료비',   hint: 'M.C Table 합계' },
                        { key: '예상 판매가' }
                    ]
                },
                { title: 'PROJECT SCHEDULE', kind: 'milestones' },
                { title: '프로젝트 조직',      kind: 'members' },
                { title: 'SPECIFICATION',    kind: 'spec' },
                { title: '주요 자재',          kind: 'materials' },
                { title: '참고 이미지 (도면 · 사진 · 블록도)', kind: 'attach', key: 'att_dr',
                  hint: 'PPT 에는 안 들어갑니다 — 화면·인쇄에만 보입니다.' }
            ]
        },
        // 🏷 [2026-11-12 신규] 라벨사양서 — 실측 원본("모델명세서_라벨_<품목코드>_<모델>_V/R<REV>.xlsx")은
        //    라벨이 모델마다 3~5개(규격·6자리 라벨품목코드·부착위치) 반복되고, '제품' 라벨 하나에만
        //    인증(CE/FCC/UL…)·정격표시(Set/LED Rating SPEC…) 표가 딸린다. 둘 다 개수가 들쭉날쭉해
        //    고정 `table` kind 로는 못 받는다 — 'check' kind 와 같은 add/del-row 전용 kind 둘로 받는다.
        {
            // 🔖 [2026-11-13, 사용자 요청] "라벨 사양서 앞 아이콘 다른것으로 변경" — 🏷 → 🔖.
            id: 'label-spec', icon: '🔖', label: '라벨사양서', folder: '라벨사양서', original: 'xlsx',
            // 🏷🏷 [2026-11-13 요청] M.C Table 과 같은 R1/R2/R3… 리비전 관리 — 라벨 목록·인증 표가
            //    리비전마다 완전히 갈린다(`_docData` 가 그 통을 고른다, 위 `perRevision` 분기).
            perRevision: true,
            // 📦 [2026-11-30 사용자 요청] "라벨 사양서도 PROTO A,B,C / R1,R2,R3… — SAMPLE REPORT 에서 라벨 사양을
            //    가져다 써야 하니까" — 회차(샘플 출고 이력, Sample Report 와 같은 목록) 안에 리비전을 둔다.
            //    저장 열쇠 `label-spec@PROTO B#모델` → 그 안 `.revisions[R1..]`. Sample Report 는 **같은 회차**의
            //    라벨 사양을 읽는다(`_labelSpecOfRound`). 회차를 쓰기 전 적어 둔 문서는 처음 연 회차로 한 번 옮겨 온다.
            perRound: true,
            note: '라벨마다 규격·라벨품목코드(6자리)·부착위치를 적으면, 그 코드로 SAP 원자재승인원'
                + ' 폴더에서 라벨 도안을 바로 찾아 엽니다. 회차(PROTO A·B…)마다, 그 안에서 R1/R2/R3… 리비전으로'
                + ' 관리되고, 같은 회차의 Sample Report 가 이 라벨 사양을 가져다 씁니다.',
            nameOf: function (ctx) {
                var rd = (window._docState && window._docState.round) || '';
                return _projKey(ctx) + (rd ? '_' + rd : '') + '_라벨사양서_' + _today();
            },
            sections: [
                {
                    title: '라벨사양서', cols: 2,
                    fields: [
                        { key: 'BUYER', from: 'meta.고객사' },
                        // 🏷🏷 [2026-12-02 사용자 요청 "모델은 6자리 숫자 빼고 가져와줘"] — 라벨은
                        //    코드 없이 모델명만(실측 "KTS320DPS01"), `meta.모델풀네임` 은 그대로 둔다.
                        { key: 'MODEL', from: 'label:modelNoCode' },
                        // 🏷 [2026-12-02 사용자 요청 "고객 모델명 고객 모델내역도 Summary 에 있으니까
                        //    기본으로 가져와줘"] 지금까지도 Summary ▸ 프로젝트 모델에 있었지만 이
                        //    서식 어디에도 안 뚫려 있었다 — 그대로 자동값으로 연결.
                        { key: '고객 모델명', from: 'meta.고객모델명' },
                        { key: '고객 모델내역', from: 'meta.고객모델내역' },
                        { key: '품목코드', from: 'meta.제품코드', hint: '예: 502293' },
                        // 🔌 [2026-12-02 사용자 요청] "Model 명/power rating/address/manufacture/제조지
                        //    정보는 기본적으로 사용하니까 자동으로 쓸수 있도록" — Power rating 은 Customer
                        //    SPEC 에서, 나머지 셋(제조사·주소·제조지)은 프로젝트와 무관한 회사 공통
                        //    정보라 **이 PC 에서 한 번 적으면** 그 뒤 모든 라벨사양서에 자동으로 채워진다
                        //    (`from:'common:…'`, 실제 값을 지어내지 않는다 — 처음 한 번은 사람이 적는다).
                        { key: 'Power rating', from: 'spec:power', hint: '예: DC 24V 2A' },
                        { key: '제조사', from: 'common:mfr', hint: '예: KORTEK Inc.' },
                        { key: '주소', from: 'common:addr', hint: '제조업체 주소' },
                        // 🌏 [2026-12-02 사용자 요청 "제조지는 Korea, Vietnam 선택할수 있도록 해줘"] —
                        //    자동(Project list ▸ Factory, 없으면 공통값)은 그대로 맨 위에 두고, 둘 중
                        //    하나를 바로 고를 수 있게 드롭다운도 같이 둔다. 다른 생산지가 생기면 여기
                        //    한 줄만 추가.
                        // 🏭➡️🌱 [2026-12-04, 사용자 요청 "제조지는 생산지로 변경"] 칸 이름(key)은
                        //    그대로 둔다 — 저장 열쇠라 바꾸면 이미 적어 둔 값·`_docLabelSerialAuto`
                        //    의 `fd['제조지']` 조회가 끊긴다. 화면에 보이는 이름만 `label` 로.
                        { key: '제조지', label: '생산지', from: 'pl:factory', hint: '예: Made in Vietnam (Project list ▸ Factory)',
                          options: [{ v: 'Made in Korea', label: 'Korea' },
                                    { v: 'Made in Vietnam', label: 'Vietnam' }] },
                        // 📦 [2026-12-02 사용자 요청] "개발 단계도 표시해야 하니 셀 하나 추가 / PROTO·MP
                        //    라벨사양서 구분이 필요" — 헤더 회차 바(PROTO A·MP…)는 화면에만 보이고
                        //    표 안엔 안 찍혀 있었다. proto-req/Sample Report 와 같은 `round:stage`
                        //    자동값(헤더 회차 바가 원본)이라 라벨사양서를 PROTO·MP 로 나눠 두면(➕ 새
                        //    회차) 그 표에도, 출력에도 어느 단계 라벨인지 그대로 찍힌다.
                        { key: '개발 단계', from: 'round:stage', hint: 'Proto A / ES / PP / MP' },
                        // 🔁 [2026-12-02 사용자 요청] "R1,R2... 는 개발 단계처럼 안되는데" — REV 가
                        //    사람이 직접 타이핑해야 하는 빈 칸이었다. 지금 보는 리비전(R1/R2/R3…)을
                        //    보여주는 자동값(`from:'revision'`)은 이미 다른 서식(REV. NO)에 있던
                        //    것이라 그대로 재사용 — 헤더 🏷 리비전 바를 바꾸면 이 칸도 같이 바뀐다.
                        { key: 'REV', from: 'revision' },
                        { key: '작성일자', from: 'today', date: true }
                    ]
                },
                { title: '# 라벨 목록', kind: 'labelitems' },
                // 🗺️ [2026-11-13, 사용자 요청] "인증·정격 표시 항목은 삭제하고 도면 추가해서 부착
                //    위치 표현하는 기능을 추가" — 위 라벨 목록에서 만든 라벨을 제품 도면(전면·
                //    후면·측면) 위 어디에 붙이는지 표시한다.
                { title: '# 부착 위치 (제품 도면)', kind: 'labelattach', scope: 'product' },
                // 📦 [2026-11-13, 사용자 요청] "부착 위치(제품 도면)와 동일한 기능으로 부착
                //    위치(포장 박스) 추가" — 같은 엔진을 `scope` 만 다르게 재사용(복제 아님).
                { title: '# 부착 위치 (포장 박스)', kind: 'labelattach', scope: 'box' }
            ]
        },
        // 📘 [2026-11-19 신규] 모델명세서(제품규격서) — 실측 원본(`P04-모델명세서_<제품코드>_<모델>.xlsx`)
        //    구성: 표지(승인란)·REVISION HISTORY·Model Description·Electric/Optical/Software
        //    SPEC·RESOLUTION SPEC·사진 5종(Sample Picture·Packing·Pallet·Container·2D Drawing).
        //    라벨사양서와 같은 R1/R2/R3… `perRevision` 관리(사용자 결정) — REVISION HISTORY 한
        //    줄짜리 표를 따로 안 두고, 리비전을 넘길 때마다 "이 리비전에서 뭐가 바뀌었는지"를
        //    적는 칸 하나로 대신한다(전체 변경 흐름은 헤더의 🆚 VS 비교가 보여준다, 위에서
        //    `_docRevVsBuildFieldRows` 로 일반 `fields` 도 비교하게 넓혔다).
        {
            id: 'model-spec', icon: '📘', label: '모델명세서', folder: '모델명세서', original: 'xlsx',
            perRevision: true,
            note: 'Optical·F/W(1)는 Customer SPEC 값을, EDID 는 지원 해상도에서 불러 둔 EDID 파일(없으면 Customer SPEC)을 자동으로 가져오고, RESOLUTION SPEC 은'
                + ' 기존 "지원 해상도" 선택을 그대로 씁니다. 사진 5종은 사진을 누르면 번호 표시(📍)를'
                + ' 붙일 수 있습니다(라벨 목록이 없는 사진이라 라벨사양서의 부착위치 표시와는 다른 방식'
                + ' 입니다). M.C Table·라벨사양서와 같은 R1/R2/R3… 리비전 관리가 됩니다.',
            nameOf: function (ctx) { return _projKey(ctx) + '_모델명세서_' + _today(); },
            sections: [
                {
                    title: '1. Model Description', cols: 2,
                    fields: [
                        { key: 'PART NUMBER',   from: 'meta.제품코드' },
                        { key: 'MODEL NAME',    from: 'meta.모델풀네임' },
                        // 🔽 [2026-12-01 사용자 요청] 새 프로젝트 등록의 고객사 드롭다운(`customer-options` datalist)과 같은 목록
                        { key: 'BUYER NAME',    from: 'meta.고객사', list: 'customer-options' },
                        { key: 'REV. NO',       from: 'revision' },
                        { key: 'REPORTING DATE', from: 'today', date: true },
                        // 👤 [2026-12-01 사용자 요청] DRAFTER (PM/FW/ME) = Summary 의 PM/FW/기구 담당자 순서로 '/'.
                        //    저장 열쇠는 그대로(옛 값 유지). DESIGN(기구) 칸은 여기에 들어가서 화면에서 뺐다(표 줄이기) —
                        //    엑셀 원본 양식의 DESIGN 칸은 여전히 기구 담당자 자동값으로 채운다(`mdDesign`).
                        { key: 'DRAFTER (HW/FW)', label: 'DRAFTER (PM/FW/ME)', from: 'members:프로젝트담당자/FW담당자/기구담당자' },
                        { key: 'NOTE', wide: true, hint: '예: KM270EUG-SBEA28, TULIP-D2PU, FCC, CE Class A' }
                    ]
                },
                {
                    // ✍️ [2026-12-01 사용자 요청] 성명을 적으면 서명이 따라온다 — 그룹웨어 결재선에서 모은 서명 사전(`{ sign: 칸 }`)
                    title: '결재 승인', kind: 'table', signs: true,   // [2026-12-02 사용자 요청] '승인' → '결재 승인'
                    columns: ['구분', '성명', '서명', '일자'],
                    // 📐 [2026-12-01 사용자 요청] 성명 칸이 너무 넓다 — 성명·서명 같은 폭
                    colWidths: ['', '', '', '150px'],   // 구분·성명·서명 같은 폭(NO 열은 앞에 44px)
                    rows: [
                        // 👤 [2026-12-01 사용자 결정] 작성자(작성-1)는 PM — 이름은 Summary 의 프로젝트 담당자(고치면 고친 값이 이긴다).
                        // 📅 [2026-12-01 사용자 요청] 일자 = 오늘(작성-1·작성-2·승인) — 검토 줄은 이름처럼 비워 둔다.
                        { cells: [{ fixed: '작성-1 (PM)' }, { key: 'apv1|성명', from: 'meta.프로젝트담당자' }, { sign: 'apv1|성명' }, { key: 'apv1|일자', from: 'today', date: true }] },
                        // 👤 [2026-12-01 사용자 요청] 작성-2 성명 = Summary 의 기구 담당자(고치면 고친 값이 이긴다).
                        { cells: [{ fixed: '작성-2 (기구)' }, { key: 'apv2|성명', from: 'meta.기구담당자' }, { sign: 'apv2|성명' }, { key: 'apv2|일자', from: 'today', date: true }] },
                        { cells: [{ fixed: '검토' },        { key: 'apv3|성명' }, { sign: 'apv3|성명' }, { key: 'apv3|일자', date: true }] },
                        // 👔 [2026-12-01 사용자 요청] 승인 성명 = 주소록의 프로젝트 팀 팀장(고치면 고친 값이 이긴다).
                        { cells: [{ fixed: '승인 (팀장)' },  { key: 'apv4|성명', from: 'addr:teamLeader' }, { sign: 'apv4|성명' }, { key: 'apv4|일자', from: 'today', date: true }] }
                    ]
                },
                // 📜 [2026-12-01 사용자 요청] '2. REVISION HISTORY' — 헤더의 R1·R2·R3… 와 **줄마다 연결된** 표.
                //    한 줄 = 한 리비전(행 추가 = 리비전 추가, ✕ = 리비전 삭제 — 헤더 ➕/🗑️ 와 같은 함수).
                //    칸 값은 그 리비전의 fields 에 **예전과 같은 열쇠**(변경일자·적용 Page·변경 내용·ECO #·담당)로
                //    산다 — 이 리비전 한 줄짜리 칸이던 때 적어 둔 값이 그대로 이어진다. ECO # 는 🔍 로 그룹웨어 E.C.O 에서.
                { title: '2. REVISION HISTORY', kind: 'revhist' },
                // 🔗 [2026-12-01 사용자 요청 "흩어진 정보는 통일 — 고객사양 도표를 그대로 가져오고, 없는 건 고객사양에 보완"]
                //    3. ELECTRIC SPEC · 4. OPTICAL SPECIFICATION · CERTIFICATION(ESD·Leakage·Hi-Pot) 을 따로 적던 표를 없애고
                //    **Customer SPEC 표의 그 줄들을 그대로** 보여 준다(고치는 곳은 Customer SPEC 한 곳). 고객사양에 없던
                //    ESD·Leakage·Hi-Pot·OSD 는 js/43 `BS_EXTRA_ITEMS` 로 보탰다. 원본 엑셀 양식 칸은 같은 값을 `_SPEC_ALIAS` 로 채운다.
                { title: '3. SPECIFICATION', kind: 'spec', specGroup: 'modelSpec' },
                // 🖥 이미 있는 "지원 해상도" 선택(js/69)을 그대로 쓴다 — 137줄 카탈로그를
                //    여기 다시 만들지 않는다(시제품 제작의뢰서와 같은 재사용).
                { title: '# 5. RESOLUTION SPEC', kind: 'resolution' },
                {
                    // 📎 [2026-11-30 사용자 요청] NOTE 왼쪽에 Attachment 열 — 펌웨어 파일을 그 줄에서 바로 NAS 로 올리고 지운다
                    //    (`{ attach: 키 }` 칸, 저장은 다른 첨부와 같은 `att[키]`). 터치 F/W 는 표를 따로 뗐다 — 칸 키는 그대로라 적어 둔 값이 이어진다.
                    title: '6. F/W VERSION', kind: 'table', rowsId: 't_6_SOFTWARE_SPEC_F_W_VERSION',   // 저장 열쇠는 옛 제목 그대로(이름만 바꿈)
                    columns: ['항목', 'Factory Date', 'Firmware Name', 'Attachment', 'NOTE'],
                    rows: [
                        { cells: [{ fixed: 'AD F/W VER1' }, { key: 'swAdDate1', date: true },
                                  { key: 'swAdFile1', from: 'specFw' }, { attach: 'att_swAd1' }, { key: 'swAdNote1' }] },
                        { cells: [{ fixed: 'AD F/W VER2' }, { key: 'swAdDate2', date: true },
                                  { key: 'swAdFile2' }, { attach: 'att_swAd2' }, { key: 'swAdNote2' }] }
                    ]
                },
                {
                    title: '6. TOUCH F/W VERSION', kind: 'table', rowsId: 't_6_SOFTWARE_SPEC_TOUCH_F_W_VERSION',
                    columns: ['항목', 'Factory Date', 'Firmware Name', 'Attachment', 'NOTE'],
                    rows: [
                        { cells: [{ fixed: 'TSP F/W VER1' }, { key: 'swTspDate1', date: true },
                                  { key: 'swTspFile1', from: 'specTouchFw' }, { attach: 'att_swTsp1' }, { key: 'swTspNote1' }] },
                        { cells: [{ fixed: 'TSP F/W VER2' }, { key: 'swTspDate2', date: true },
                                  { key: 'swTspFile2' }, { attach: 'att_swTsp2' }, { key: 'swTspNote2' }] }
                    ]
                },
                {
                    title: '6. EDID', kind: 'table', rowsId: 't_6_SOFTWARE_SPEC_EDID',
                    // 📎 [2026-11-30 사용자 요청] F/W 표와 같이 NOTE 왼쪽에 Attachment 열 — EDID 파일(.bin/.ddc 등)을 그 줄에서 NAS 로
                    columns: ['항목', 'Check Sum', 'File', 'Attachment', 'NOTE'],
                    rows: [
                        // 🧬 [2026-11-25] 이 모델에 불러 둔 포트별 EDID(js/69 `DOC_AUTO_HOOKS.edid`) — 없으면 체크섬만 Customer SPEC 에서
                        //    Analog = 지원 해상도의 RGB 포트(D-Sub). HDMI 줄은 원본 양식에 없다.
                        { cells: [{ fixed: 'EDID (Analog)' }, { key: 'edidAnalogSum', from: 'edid:RGB:sum' }, { key: 'edidAnalogFile', from: 'edid:RGB:file' }, { attach: 'att_edidAnalog' }, { key: 'edidAnalogNote', from: 'edid:RGB:note' }] },
                        { cells: [{ fixed: 'EDID (DVI)' }, { key: 'edidDviSum', from: 'edid:DVI:sum' }, { key: 'edidDviFile', from: 'edid:DVI:file' }, { attach: 'att_edidDvi' }, { key: 'edidDviNote', from: 'edid:DVI:note' }] },
                        { cells: [{ fixed: 'EDID (DP)' }, { key: 'edidDpSum', from: 'edid:DP:sum' }, { key: 'edidDpFile', from: 'edid:DP:file' }, { attach: 'att_edidDp' }, { key: 'edidDpNote', from: 'edid:DP:note' }] }
                    ]
                },
                { title: "# 7. SAMPLE PICTURE", kind: 'photomark', key: 'att_pic_sample',
                  hint: '제품 사진을 올려 주세요. 사진을 누르면 번호 표시(📍)를 추가할 수 있습니다.' },
                { title: "# 8. PACKING ASS'Y", kind: 'photomark', key: 'att_pic_packing',
                  hint: '포장 사진을 올려 주세요.' },
                { title: "# 9. PALLET ASS'Y", kind: 'photomark', key: 'att_pic_pallet',
                  hint: '파렛트 적재 사진을 올려 주세요.' },
                { title: '# 10. CONTAINER SHIPPING', kind: 'photomark', key: 'att_pic_container',
                  hint: '컨테이너 적재 사진을 올려 주세요.' },
                // 🔍 [2026-12-02 사용자 요청] Inspection SPEC — 10번 아래·2D 앞, 사진 칸과 같은 기능(📍·여러 쪽·다른 칸 파일 쓰기·오피스 미리보기).
                //    원본저장 엑셀은 양식 9쪽(2D 는 10쪽으로 밀림) — 백엔드 _MODEL_SPEC_PHOTO_AREAS 'att_pic_inspect'.
                { title: '# 11. INSPECTION SPEC', kind: 'photomark', key: 'att_pic_inspect',
                  hint: '검사 사양(Inspection SPEC) 자료를 올려 주세요.' },
                { title: '# 12. 2D DRAWING', kind: 'photomark', key: 'att_pic_2d',
                  hint: '2D 도면을 올려 주세요.' }
            ]
        }
    ];
    // 🗺️ [2026-11-13, 사용자 요청] 도면은 면(보통 전면·후면·측면)마다 따로 — 작은 고정 목록이라
    //    CERT_MARK_CATALOG 와 같은 성격의 데이터.
    // 🗺️🗺️ [2026-11-13, 사용자 요청] "부착 위치 '전체' 도면 버튼 추가해줘" — 한 장짜리 전체
    //    도면만 쓰는 제품도 있어서, 면별(전면·후면·측면)과 **별도**인 독립 탭 하나 추가
    //    (코드 변경 없이 이 목록에 줄만 더하면 되는 구조라 그대로 한 줄).
    var DOC_LABEL_ATTACH_VIEWS = [
        { key: 'all', label: '전체', labelEn: 'All' },
        { key: 'front', label: '전면', labelEn: 'Front' },
        { key: 'back', label: '후면', labelEn: 'Back' },
        { key: 'side', label: '측면', labelEn: 'Side' }
    ];

    var _pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var _today = function () { var d = new Date(); return d.getFullYear() + _pad(d.getMonth() + 1) + _pad(d.getDate()); };
    var _ymd = function () { var d = new Date(); return String(d.getFullYear()).slice(2) + _pad(d.getMonth() + 1) + _pad(d.getDate()); };
    var _todayDash = function () { var d = new Date(); return d.getFullYear() + '-' + _pad(d.getMonth() + 1) + '-' + _pad(d.getDate()); };
    // 파일 이름의 프로젝트 부분 — 고객사·모델명에서 만든다.
    var _projKey = function (ctx) {
        var s = [ctx.meta.고객사, ctx.meta.모델명].filter(Boolean).join('_') || 'PROJECT';
        return _safe(s);
    };
    // 윈도 폴더·파일에 못 쓰는 글자를 바꾼다.
    //  ⚠️ `고객사` 에 `LNW>STELLAR32` 처럼 **`>` 가 들어 있다**(실측) — 그대로 쓰면 폴더가 안 만들어진다.
    var _safe = function (s) {
        return String(s == null ? '' : s).replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim();
    };

    // ── 📁 프로젝트별 폴더 (사용자 결정 2026-11-09) ──────────────────────
    //   `DOCUMENT/<프로젝트>/`  · 그 안에 문서 파일, `attach/` 에 첨부.
    //   열쇠는 **프로젝트 코드를 앞에 붙인다** — 사람이 `고객사>프로젝트명` 을 고치면 모델명이
    //   바뀌어 폴더가 갈릴 수 있는데(이 저장소가 겪은 고장 모양), 코드는 한 번 채번하면
    //   안 바뀌므로 **코드로 같은 프로젝트임을 알아볼 수 있다**.
    //   ⚠️ 코드가 아직 없으면(채번 전) 고객사_모델명만 쓴다 — 그땐 이름이 바뀌면 폴더도 갈린다.
    //      그 경우 NAS 에서 옛 폴더를 손으로 합쳐야 한다(숨기지 않고 적어 둔다).
    //  📁📁 [2026-11-11 신고] 폴더 이름은 **앱 공용 규칙 하나**를 쓴다 —
    //     `window._dsCurrentProjectFolderName()`(js/48: 프로젝트 파일 이름에서 `.json` 뗀 것).
    //     CUSTOMER·SUMMARY·MC 가 전부 그걸 쓰므로 NAS 에 같은 꼴로 모인다:
    //       `LNW_STELLAR32_32.0` · `KONAMI_KGP-4_55.0` · `LNW_Digital Wheel Back-Box Display_32.0`
    //     ⚠️⚠️ 처음엔 여기서 **따로 조립**해서(`프로젝트코드_고객사_모델명`) 혼자만 달랐다 —
    //        실측 `G2608OB_LNW-STELLAR32_1641445-ALT1` vs 다른 폴더 `LNW_STELLAR32_32.0`.
    //        ① 프로젝트 코드가 앞에 붙고 ② `>` 를 `-` 로 바꿔 `LNW-` 가 되고 ③ 모델명 자리에
    //        KTK PN 이 들어가 **세 군데가 어긋났다**. 같은 것을 정하는 코드가 둘이면 갈라진다.
    //     ⚠️ 프로젝트를 안 연 상태(하네스·새 창)에서만 meta 로 만들어 쓴다.
    var _projFolderName = function (ctx) {
        if (window._dsCurrentProjectFolderName) {
            var shared = window._dsCurrentProjectFolderName();
            if (shared) return shared;
        }
        var name = _safe([ctx.meta.고객사, ctx.meta.모델명].filter(Boolean).join('_'));
        return name || 'ETC';
    };
    var _projFolder = function (ctx) { return DOC_ROOT + '/' + _projFolderName(ctx); };

    // 🗂🗂 [2026-11-09 사용자 요청] 문서마다 **제 폴더**를 둔다 — CUSTOMER 폴더와 같은 모양.
    //   `DOCUMENT/<프로젝트>/SAMPLE REPORT/` · `…/DR_DVR 발표자료/` · `…/시제품 제작의뢰서/`
    //   앞으로 서식을 늘리면 폴더도 **저절로** 는다(이름은 서식 데이터의 `folder`, 없으면 label).
    //   ⚠️ 폴더 이름에 `/` 를 쓰면 안 된다 — 윈도 경로에서 한 단계가 더 생긴다. 그래서
    //      'DR / DVR 발표자료' 는 폴더로는 `DR_DVR 발표자료` 다.
    var _formFolderName = function (form) {
        if (!form) return '';
        return _safe(form.folder || form.label);
    };
    var _docFolder = function (ctx, form) {
        var f = _formFolderName(form || _formById(window._docState.formId));
        return _projFolder(ctx) + (f ? '/' + f : '');
    };
    var _attFolder = function (ctx, form) { return _docFolder(ctx, form) + '/attach'; };

    // 📂 폴더를 **미리 만든다** — 사람이 NAS 탐색기를 열었을 때 자리가 보여야 한다.
    //   ⚠️ 폴더는 원래 뭔가를 쓰거나 읽을 때 생긴다(백엔드 `_docstore_dir`). 그래서 아무것도
    //      안 올린 프로젝트는 `DOCUMENT` 가 **텅 비어 있었다**(사용자 신고 2026-11-09, 실측 0건).
    //   ⚠️ 한 번 지난 폴더는 다시 안 만든다(SMB 왕복이 비싸다) · 실패해도 화면을 막지 않는다.
    var _mkdirSeen = {};
    // 한 번 만든 폴더를 다시 안 만들려고 기억해 둔다. 열쇠는 **전체 경로**라 프로젝트가 바뀌어도
    // 섞이지 않는다. (하네스가 같은 걸 두 번 재려면 이걸 비워야 한다 — 안 그러면 2회차가 0건이다)
    window._docResetFolderCache = function () { _mkdirSeen = {}; };
    var _docEnsureFolder = async function (rel) {
        if (!rel || _mkdirSeen[rel]) return;
        _mkdirSeen[rel] = 1;
        try {
            await fetch(BACKEND + '/doc/list?folder=' + encodeURIComponent(rel));
        } catch (e) { delete _mkdirSeen[rel]; }      // 다음에 다시 해 본다
    };
    window._docEnsureFolders = async function () {
        var ctx = _ctx();
        if (!ctx.meta || (!ctx.meta.고객사 && !ctx.meta.모델명 && !ctx.meta.프로젝트코드)) return;
        // 🧹 [2026-12-11 NAS 점검] **저장소에서 연 프로젝트일 때만** 미리 만든다.
        //    프로젝트를 안 연 상태(하네스·새 창)는 meta 로 이름을 지어 만들었는데, 하네스의 합성
        //    meta 가 진짜 NAS 에 `TESTPROJ`·`TP32`·`ACME`·`t` 같은 빈 폴더 뼈대를 20개 넘게 남겼다(실측).
        //    올리기 같은 실제 쓰기는 그 자리에서 폴더를 만드니(백엔드 `_docstore_dir`) 잃는 것이 없다.
        if (!(window._dsCurrentProjectFolderName && window._dsCurrentProjectFolderName())) return;
        // 지금 고른 문서 폴더 먼저, 나머지 서식은 그다음(한 번에 다 만들어 둔다)
        var cur = _formById(window._docState.formId);
        // 🙈 숨긴 서식은 폴더도 안 만든다 — 아무도 거기에 올릴 수 없으니 팀 NAS 에
        //    빈 폴더만 남는다(이미 만들어 둔 것은 그대로 남아 있다 — 지우지 않는다).
        var forms = window._docVisibleForms().slice().sort(function (a, b) {
            return (a === cur ? -1 : 0) - (b === cur ? -1 : 0);
        });
        for (var i = 0; i < forms.length; i++) {
            await _docEnsureFolder(_docFolder(ctx, forms[i]));
        }
    };
    // 지금 열린 프로젝트의 사실 묶음 — 폴더를 물을 때마다 모은다(프로젝트가 바뀌면 폴더도 바뀐다).
    var _ctx = function () {
        return window._dgCollect ? window._dgCollect() : { meta: {} };
    };
    window._docFolderOf = function () { return _docFolder(_ctx()); };

    // ── 값 찾기 ────────────────────────────────────────────────────────
    // ⚠️⚠️ 항목 이름은 **참조 엑셀의 실제 이름**이다(2026-11-09 실측, 표준 28항목).
    //    처음엔 '휘도'·'Color Coordinate X' 처럼 지어낸 이름으로 적었다가 **한 칸도 안 맞았다**.
    //    · 색좌표는 **한 항목에 x/y 가 같이** 들어 있다(`0.305 / 0.335`) → `pick` 으로 쪼갠다.
    //    · F/W·EDID 는 참조 엑셀에 없어서 js/43 `BS_EXTRA_ITEMS` 로 보탰다(사용자 결정).
    var _SPEC_ALIAS = {
        specXY:   { names: ['Color coordinate(x/y)', '색좌표', 'Color Coordinate'] },
        specX:    { names: ['Color coordinate(x/y)', '색좌표', 'Color Coordinate'], pick: 0 },
        specY:    { names: ['Color coordinate(x/y)', '색좌표', 'Color Coordinate'], pick: 1 },
        specLv:   { names: ['Brightness(Centre. Min)', 'Brightness', '휘도', 'Luminance'] },
        specFw:   { names: ['F/W Version', 'FW Version', 'Firmware', '펌웨어'] },
        specTouchFw: { names: ['Touch F/W Version', 'TSP F/W Version', 'Touch FW Version'] },   // 2026-12-02
        specEdid: { names: ['EDID Check Sum', 'EDID CHECK SUM', 'EDID'] },
        specTemp: { names: ['Color Temperature(K)', 'Color Temp'] },
        specRes:  { names: ['Number of Pixel', 'Native Resolution', '해상도', 'Resolution'] },
        specPanel:{ names: ['Panel'] },
        specVolt: { names: ['Input voltage', '입력 전압'] },
        // 📘 [2026-11-19] 모델명세서(js/67 'model-spec') Optical Spec 가 쓴다 — js/55
        //    `PL_CHECK_SPEC_FIELDS` 가 실측해 둔 이름과 같다('Uniformity(%)'/'Color Gamut').
        specUniformity: { names: ['Uniformity(%)', 'Uniformity'] },
        specGamut:      { names: ['Color Gamut', 'Color Gamut(NTSC)', 'Color Gamut(%/NTSC)'] },
        // 🔗 [2026-12-01 사용자 요청 "흩어진 정보는 통일 — 고객사양을 가져다 쓰자"] 모델명세서 ELECTRIC·OPTICAL·CERTIFICATION 이
        //    Customer SPEC 을 읽는다. ESD·Leakage·Hi-Pot·OSD 는 참조 엑셀에 없어서 js/43 `BS_EXTRA_ITEMS` 로 보탰다(같은 이름).
        specCert:       { names: ['Certification', '인증'] },
        specEsdAir:     { names: ['ESD (Air)', 'ESD Air', 'ESD(Air)'] },
        specEsdContact: { names: ['ESD (Contact)', 'ESD Contact', 'ESD(Contact)'] },
        specLeakage:    { names: ['Leakage Current', 'Leakage'] },
        specHipot:      { names: ['Hi-Pot Test', 'Hi-Pot', 'Hipot', 'HiPot Test'] },
        specContrast:   { names: ['Contrast Ratio', 'Contrast'] },
        specViewAngle:  { names: ['Viewing Angle (typ.)', 'Viewing Angle'] },
        specOsdBright:  { names: ['OSD Brightness'] },
        specOsdContrast:{ names: ['OSD Contrast'] },
        specOsdTemp:    { names: ['OSD Color Temp'] },
        specOsdRgb:     { names: ['OSD R/G/B Setting', 'OSD RGB Setting'] }
    };
    var _norm = function (s) { return String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase(); };
    // 🔗 [2026-12-01 사용자 요청] 문서가 Customer SPEC 표에서 **그대로** 가져올 줄 묶음(데이터) — 줄 이름(ITEM, 없으면 TYPE)으로 고른다.
    //    순서는 Customer SPEC 표의 순서 그대로. 묶음(TYPE)에 속한 줄은 묶음 이름이 목록에 있으면 전부 온다.
    window.DOC_SPEC_GROUPS = window.DOC_SPEC_GROUPS || {
        // 📋 [2026-12-01 사용자 요청 "3. ELECTRIC · OPTICAL SPEC 으로 고객사양을 전부"] all — 고객사양 표의 **모든 줄**(값 있는 줄)
        modelSpec: {
            all: true,
            groups: ['Power rating', 'Power estimation', 'ESD / Safety', 'OSD Default'],
            items: ['Input voltage', 'Certification', 'ESD (Air)', 'ESD (Contact)', 'Leakage Current', 'Hi-Pot Test',
                    'Color coordinate(x/y)', 'Color Temperature(K)', 'Brightness(Centre. Min)', 'Color Gamut', 'Contrast Ratio',
                    'Uniformity(%)', 'Viewing Angle (typ.)', 'OSD Brightness', 'OSD Contrast', 'OSD Color Temp', 'OSD R/G/B Setting']
        }
    };
    var _specGroupRows = function (ctx, s) {
        var G = window.DOC_SPEC_GROUPS[s.specGroup] || { groups: [], items: [] };
        var gi = G.groups.map(_norm), it = G.items.map(_norm), lastG = null;
        // 📋 all = 고객사양 표 **전부**(순서도 고객사양 표 그대로 — js/43 `BS_DEFAULT_LAYOUT`). 접혀 있으면 빈 줄·숨김 표시 줄을
        //    빼고, 펼치면 전부(숨김 줄은 흐리게).
        //    🗂 [2026-12-01 사용자 결정 "표준 보기 상태로 표시"] 문서는 **늘 접힌(표준) 보기로 열린다** — 고객사양 페이지를 펼쳐 둬도
        //    문서는 값 있는 줄만. 펼치기는 이 문서 안에서만(`_docSpecExpanded`, 저장 안 함). 숨김 표시는 고객사양과 같은 데이터.
        var expanded = !!window._docSpecExpanded;
        var isEmpty = function (r) { return !String(r.value || '').trim() && !String(r.note || '').trim(); };
        var out = (ctx.spec || []).filter(function (r) {
            if (G.all) return expanded || !(isEmpty(r) || r.fold);
            var g = _norm(r.group || '');
            return it.indexOf(_norm(r.label)) >= 0 || gi.some(function (x) { return g.indexOf(x) === 0; });
        }).map(function (r) {
            var o = { group: r.group || r.label, sub: r.sub || (r.group ? '' : ''), value: r.value, note: r.note, label: r.label,
                      idx: r.idx, fold: !!r.fold, empty: isEmpty(r), type: r.type || '', rawSub: r.sub || '' };
            if (!r.sub) { o.group = r.label; o.sub = ''; }
            o.showGroup = o.group !== lastG; lastG = o.group;
            return o;
        });
        // 목록에 있는데 Customer SPEC 에 값이 빈 줄 — 화면에 알린다(어디를 채울지). all 이면 빼 둔 빈 줄의 수만
        out.missing = G.all ? [] : out.filter(function (r) { return !String(r.value || '').trim(); }).map(function (r) { return r.label; });
        out.hiddenCount = (G.all && !expanded) ? (ctx.spec || []).filter(function (r) { return isEmpty(r) || r.fold; }).length : 0;
        out.expanded = expanded;
        return out;
    };
    window._docSpecToggle = function () {
        // 문서 안에서만 펼치고 접는다(고객사양 페이지 상태는 안 바꾼다) — 다시 열면 표준(접힌) 보기
        window._docSpecExpanded = !window._docSpecExpanded;
        if (window._docRender) window._docRender();
    };
    window._docSpecFold = function (idx) {
        // 고객사양 표의 그 행(화면 입력칸이 있으면 그것까지)에 '접으면 숨김' 을 켜고 끈다 — js/43 우클릭과 같은 표시
        var rows = (window.tabData && window.tabData.briefSpec) || [];
        var r = rows[idx];
        if (!r) return;
        var on = String(r.fold || '') !== '1';
        r.fold = on ? '1' : '';
        var tb = document.getElementById('briefspec-body');
        var tr = tb ? tb.querySelectorAll('tr')[idx] : null;
        if (tr && tr.querySelector('input[data-field="type"]')) {
            var fin = tr.querySelector('input[data-field="fold"]');
            if (!fin) { fin = document.createElement('input'); fin.type = 'hidden'; fin.setAttribute('data-field', 'fold'); tr.querySelector('input[data-field="type"]').after(fin); }
            fin.value = r.fold;
            if (on) tr.setAttribute('data-fold', '1'); else tr.removeAttribute('data-fold');
            var empty = !String(r.modelA || '').trim() && !String(r.note || '').trim();
            if (on || empty) tr.setAttribute('data-auto-hidden', '1'); else tr.removeAttribute('data-auto-hidden');
            tr.style.display = (!(window._bmExpanded && window._bmExpanded.bs) && (on || empty)) ? 'none' : '';
            if (window.bmSetupAllRows) window.bmSetupAllRows('bs');
            if (window.bmApplyZebra) window.bmApplyZebra('bs');
        }
        if (window._markNonGanttDirty) window._markNonGanttDirty();
        _toast(String(r.sub || r.type || '') + _t(on ? ' — 접으면 숨깁니다(고객 사양도 같이)' : ' — 접어도 보입니다', on ? ' — hidden when collapsed' : ' — shown'), 'info');
        if (window._docRender) window._docRender();
    };
    // ✂️ [2026-12-01 사용자 결정 "고객사양에서 오른쪽 버튼 숨기기 기능은 삭제"] 문서의 줄 우클릭 숨김도 뺐다(같은 고객사양 데이터를
    //    바꾸던 길이다). 숨기기는 고객 사양 표의 줄 왼쪽 점에서만 — `_docSpecFold` 는 남겨 둔다(부르는 곳 없음, 되돌리기 쉽게).
    // 🟢 [2026-12-01 사용자 요청 "고객 사양에서 표시한 점도 똑같이"] 줄 왼쪽 점 — 고객 사양 표와 같은 모양·같은 판정
    //    (표준 = 테마색 · 보탬 = 테마색 · 프로젝트가 만든 줄 = 회색 · 숨김 = 빈 원, js/43 `_bsIsStandardRow`/`_bsIsExtraRow`).
    //    누르면 `_docSpecFold` — 고객 사양 그 행의 '접으면 숨김' 을 켜고 끈다(데이터 하나, 두 화면이 같이 바뀐다). 종이엔 안 찍힌다.
    var _docSpecDotHtml = function (r) {
        var tv = r.type || '', sv = r.rawSub || '';
        var kind = (window._bsIsStandardRow && window._bsIsStandardRow(tv, sv)) ? 'std'
            : ((window._bsIsExtraRow && window._bsIsExtraRow(tv, sv)) ? 'extra'
            : ((String(tv).trim() || String(sv).trim()) ? 'own' : ''));
        if (!kind || r.idx == null) return '';
        var what = kind === 'std' ? _t('표준 항목(참조 엑셀)', 'Standard item')
            : kind === 'extra' ? _t('보탬 항목(앱이 더한 줄)', 'Added item') : _t('이 프로젝트가 만든 줄', 'Project row');
        var tip = r.fold ? what + _t(' — 접으면 숨김 중. 누르면 다시 보입니다(고객 사양도 같이)', ' — hidden when collapsed. Click to show')
                         : what + _t(' — 누르면 접을 때 숨깁니다(고객 사양도 같이)', ' — click to hide when collapsed');
        return '<span class="doc-spec-dot doc-noprint' + (kind === 'own' ? ' own' : '') + (r.fold ? ' off' : '') + '"'
            + ' data-spec-dot="' + r.idx + '" title="' + _esc(tip) + '"></span>';
    };
    document.addEventListener('click', function (e) {
        var dot = e.target && e.target.closest && e.target.closest('#doc-page-body .doc-spec-dot');
        if (!dot) return;
        e.preventDefault(); e.stopPropagation();
        window._docSpecFold(+dot.getAttribute('data-spec-dot'));
    }, true);
    var _SRC_WHERE = { meta: 'Summary ▸ 프로젝트 정보', overview: 'Summary ▸ 프로젝트 개요' };
    var _SRC_FIELD = {
        'meta.프로젝트코드': 'Summary ▸ 프로젝트 코드', 'meta.제품코드': 'Summary ▸ KTK PN',
        'meta.모델풀네임': 'Summary ▸ KTK PN_모델명', 'meta.고객사': 'Summary ▸ 고객사',
        'meta.프로젝트명': 'Summary ▸ 프로젝트명', 'meta.KTK모델명': 'Summary ▸ KTK 모델명',
        'meta.팀': 'Summary ▸ 팀',
        'meta.고객모델명': 'Summary ▸ 프로젝트 모델 ▸ 고객 모델명', 'meta.고객모델내역': 'Summary ▸ 프로젝트 모델 ▸ 고객 모델내역',
        'overview.purpose': 'Summary ▸ 적용 목적', 'overview.volume': 'Summary ▸ 연간 수요량',
        'overview.mpDate': 'Summary ▸ 목표 양산 일정', 'overview.background': 'Summary ▸ 추진 배경',
        'today': '오늘 날짜'
    };
    var _srcLabel = function (from) {
        if (!from) return '';
        if (_SRC_FIELD[from]) return _SRC_FIELD[from];
        if (/담당자$/.test(from)) return 'Summary ▸ 프로젝트 멤버 (' + from.split('.').pop() + ')';
        if (from.indexOf('mat:') === 0) return 'Summary ▸ 주요 자재 (' + from.split(':')[1] + ')';
        if (_SPEC_ALIAS[from]) return 'Customer SPEC';
        return _SRC_WHERE[String(from).split('.')[0]] || from;
    };

    // 🏭 [2026-12-02] 라벨 공통 정보(제조사·주소·제조국…) — 이 PC 공용, 프로젝트와 무관.
    //    `from:'common:<key>'` 칸이 읽고(위 _autoOf) `_docSetField` 가 적는다.
    var LABEL_COMMON_KEY = 'gantt_label_common_info_v1';
    // 🏭🏭 [2026-12-02 사용자 요청 "제조사 주소는 기본값으로 첨부 값 적용해줘"] — 어느 라벨에나
    //    찍히는 실제 회사 정보(지어낸 값 아님, 실측 라벨 그대로)라 **이 PC 에서 아직 한 번도 안
    //    적었을 때만** 기본값으로 쓴다. 사람이 적으면(_labelCommonSet) 그 값이 그대로 이긴다.
    var LABEL_COMMON_DEFAULTS = {
        mfr: 'KORTEK CORPORATION',
        addr: '26, Venture-ro 24 beon-gil, Yeonsu-gu Incheon, Korea',
        // 🆔 [2026-12-03 사용자 요청] VENDOR I.D — 제조사·주소와 같은 "실측 라벨 그대로"의 회사 공통값.
        vendorId: '4238'
    };
    var _labelCommonGet = function () {
        var o; try { o = JSON.parse(localStorage.getItem(LABEL_COMMON_KEY) || '{}') || {}; } catch (e) { o = {}; }
        Object.keys(LABEL_COMMON_DEFAULTS).forEach(function (k) { if (!o[k]) o[k] = LABEL_COMMON_DEFAULTS[k]; });
        return o;
    };
    var _labelCommonSet = function (key, v) {
        v = String(v == null ? '' : v).trim();
        if (!v) return;
        var o = _labelCommonGet(); o[key] = v;
        try { localStorage.setItem(LABEL_COMMON_KEY, JSON.stringify(o)); } catch (e) { /* 꽉 찼으면 무시 */ }
    };
    window._docLabelCommonInfo = _labelCommonGet;   // 진단용

    // 📅 제작 기간 계산 규칙(데이터) — 어느 칸에서 어느 칸까지, 끝에서 며칠 당기나
    window.DOC_MAKE_PERIOD = window.DOC_MAKE_PERIOD || { startKey: '조립 예상일', endKey: '출고 요청일', minusDays: 3 };
    // 👔 승인란 팀장 — 주소록 직책 칸에서 '팀장' 으로 볼 말(데이터)
    window.DOC_TEAM_LEADER = window.DOC_TEAM_LEADER || { titles: ['팀장'] };
    var _firstYmd = function (v) { var m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : ''; };
    // 지금 보는 회차(헤더 회차 바)의 출고 이력 줄과 그 번호
    var _curHistRow = function () {
        var rd = (window._docState && window._docState.round) || '';
        if (!rd) return null;
        var list = _hist() || [];
        for (var i = 0; i < list.length; i++) if (_roundLabel(list[i]) === rd) return { row: list[i], i: i };
        return null;
    };
    var _autoOf = function (ctx, from) {
        if (!from) return { v: '', src: '' };
        if (from === 'today') return { v: _todayDash(), src: _srcLabel(from) };
        // 📦 지금 보고 있는 회차 — 헤더의 회차 바가 정한다(출고 이력이 목록의 원본이다)
        if (from === 'round') {
            return { v: (window._docState && window._docState.round) || '',
                     src: _t('샘플 출고 이력 ▸ 회차', 'Shipping history ▸ stage') };
        }
        // 📦 [2026-11-30] 지금 보는 회차의 출고 이력 줄 — 개발 단계(stage)·제작 회차(seq)
        if (from === 'round:stage' || from === 'round:seq') {
            var rr = _curHistRow();
            if (!rr) return { v: '', src: _t('샘플 출고 이력에 지금 회차 줄이 없음', 'no shipping-history row') };
            var rv = from === 'round:stage' ? String(rr.row.stage || '').trim() : (String(rr.row.seq || '').trim() || '1');
            return { v: rv, src: _t('샘플 출고 이력 ▸ ' + (from === 'round:stage' ? '단계' : '회차'), 'Shipping history') };
        }
        // 📅 [2026-11-30] 제작 기간 = 조립 예상 일자 ~ (출고 요청 일자 − N일)
        if (from === 'calc:period') {
            var P = window.DOC_MAKE_PERIOD;
            var fid = (window._docState && window._docState.formId) || '';
            var fd = fid ? (_docData(fid).fields || {}) : {};
            var aD = _firstYmd(fd[P.startKey]), bD = _firstYmd(fd[P.endKey]);
            var how = _t('조립 예상 일자 ~ 출고 요청 일자 − ' + P.minusDays + '일', 'assembly ~ ship request − ' + P.minusDays + 'd');
            if (!aD || !bD) return { v: '', src: _t('조립 예상 일자·출고 요청 일자를 적으면 자동 계산 (', 'fill both dates (') + how + ')' };
            var e = new Date(bD + 'T00:00:00'); e.setDate(e.getDate() - P.minusDays);
            var pad = function (n) { return (n < 10 ? '0' : '') + n; };
            return { v: aD + ' ~ ' + e.getFullYear() + '-' + pad(e.getMonth() + 1) + '-' + pad(e.getDate()), src: how };
        }
        // 🔖 [2026-11-30] Sample Report 의 라벨 칸 — 같은 회차 라벨사양서(라벨이 있는 가장 최근 리비전)
        if (from === 'labelspec:print' || from === 'labelspec:pos') {
            var ls = window._labelSpecOfRound();
            if (!ls.items.length) return { v: '', src: _t('🔖 라벨사양서 ▸ ' + ls.round + ' 에 라벨이 아직 없음', 'no labels in label spec') };
            var lv = ls.items.map(function (it, i) {
                var a = from === 'labelspec:print'
                    ? [String(it.size || '').trim(), String(it.code || '').trim()].filter(Boolean).join(' · ')
                    : String(it.position || '').trim();
                return a ? (ls.items.length > 1 ? (i + 1) + ') ' : '') + a : '';
            }).filter(Boolean).join('  ');
            return { v: lv, src: _t('🔖 라벨사양서 ▸ ' + ls.round + ' · ' + ls.rev, 'Label spec ▸ ' + ls.round + ' · ' + ls.rev) };
        }
        // 📘 [2026-11-19] perRevision 서식의 "REV. NO" — 지금 보고 있는 리비전.
        //    🔁 [2026-12-01 사용자 요청 "REV NO 는 문서내 통일"] 예전엔 R1→00 으로 바꿔 보였는데 헤더·REVISION HISTORY 는
        //    R1·R2 라 한 문서 안에서 말이 둘이었다 → 그대로 R1·R2.
        if (from === 'revision') {
            var revId0 = (window._docState && window._docState.formId) || '';
            var revNow0 = (revId0 && window._docActiveRevision) ? window._docActiveRevision(revId0) : null;
            return { v: String(revNow0 || 'R1'), src: _t('지금 보는 리비전', 'current revision') };
        }
        // 🔌🔌 [2026-12-02 실측, 사용자 지시 "Rating 정보는 첨부를 가져와줘"] 사용자가 보여준
        //    실제 Customer SPEC 화면 — 라벨 Rating 은 'Input voltage' 가 아니라 **Power
        //    rating(Max) ▸ LCD Monitor** 줄("24V 2A = 48W")이었다(제품 자체의 정격 — Light·Touch
        //    는 부품 몫이라 안 가져온다). 전압·전류만 쓰고 소비전력(` = NNW`, `BS_POWER_CALC`
        //    가 계산해 붙인 것)은 라벨엔 안 찍히므로 뗀다(실측 124292 라벨 "24V 2A").
        if (from === 'spec:power') {
            var pw = (function () {
                var td = window.tabData || {}, unit = window.mcActiveUnit || '';
                var active = (window.bsActiveUnit ? window.bsActiveUnit() : unit) === unit;
                var rows = active ? (td.briefSpec || []) : ((td.briefSpecByUnit || {})[unit] || []);
                var norm = function (s) { return String(s == null ? '' : s).toUpperCase().replace(/[\s._]/g, ''); };
                var lab = function (r) { var s = String((r && r.sub) || '').trim(); return s || String((r && r.type) || '').trim(); };
                for (var i = 0; i < rows.length; i++) { if (rows[i] && norm(lab(rows[i])) === norm('LCD Monitor')) return String(rows[i].modelA || '').trim(); }
                return '';
            })();
            pw = pw.replace(/\s*=\s*[\d.]+\s*W\s*$/i, '').trim();   // "24V 2A = 48W" → "24V 2A"
            return { v: pw, src: pw ? _t('고객 사양 ▸ Power rating(Max) ▸ LCD Monitor', 'Customer SPEC ▸ Power rating(Max) ▸ LCD Monitor')
                                    : _t('고객 사양에 Power rating(Max) 값 없음', 'Customer SPEC ▸ Power rating(Max) is empty') };
        }
        // 🏷🏷 [2026-12-02 사용자 요청 "모델은 6자리 숫자 빼고 가져와줘"] `meta.모델풀네임` 은 다른
        //    서식에선 그대로 쓰지만(`KTKPN_KTK모델명` 형식이 그 서식들의 규격), 라벨엔 6자리
        //    KTK PN 코드가 안 찍힌다(실측 124292 라벨 "KTS320DPS01" — 코드 없이 모델명만).
        //    **그 서식들을 안 건드리고** 라벨 전용 파생값만 하나 둔다.
        if (from === 'label:modelNoCode') {
            var mv = String(_autoOf(ctx, 'meta.모델풀네임').v || '').replace(/^\d{6}_/, '').trim();
            return { v: mv, src: mv ? _t('Summary ▸ KTK PN_모델명(6자리 코드 제외)', 'Summary ▸ KTK PN_Model (code stripped)')
                                     : _t('Summary 에 모델명 없음', 'No model name in Summary') };
        }
        // 🏷🏷 [2026-12-03 2차, 사용자 요청 "xx에 연도 주차 넣어주면됨"] 1차엔 설명 문구
        //    "xx/xx (Year/week)" 를 그대로 찍었는데, xx 자리에 **오늘 날짜 기준 년/주**를 직접
        //    계산해 채운다(주간보고 `wrGetWeekNumber` 와 같은 공식 — 모듈 스코프라 못 부르니
        //    같은 식을 그대로 복붙, 두 벌이어도 둘 다 "자리에서 간단히 계산"이라 갈라질 일이 적다).
        //    실제 제작 주가 오늘과 다르면(출고 전 만든 라벨 등) 사람이 직접 고쳐 적는다.
        if (from === 'label:dateCodeTemplate') {
            var dcD = new Date();
            var dcYY = String(dcD.getFullYear()).slice(-2);
            var dcStart = new Date(dcD.getFullYear(), 0, 1);
            var dcDays = Math.floor((dcD - dcStart) / 86400000);
            var dcWk = Math.ceil((dcDays + dcStart.getDay() + 1) / 7);
            var dcWW = (dcWk < 10 ? '0' : '') + dcWk;
            // 🏷️🏷️ [2026-12-04 3차, 사용자 요청 "DATE CODE 26/49(Year/week) 추가 표시해줘"]
            //    2차에서 뺀 "(Year/week)" 설명을 숫자 **뒤**에 다시 붙인다 — 이번엔 자리를
            //    대신하는 게 아니라 실제 계산값 옆에 괄호로 덧붙여 무슨 숫자인지 밝힌다.
            return { v: dcYY + '/' + dcWW + '(Year/week)', src: _t('오늘 기준 년/주(YY/WW) — 실제 제작 주가 다르면 직접 고쳐 적어 주세요',
                                                     "Today's year/week (YY/WW) — edit if the actual production week differs") };
        }
        // 🏭🏭 [2026-12-02 실측] 사용자가 건넨 실제 "LNW Label information(Stellar 32inch).pptx" 를
        //    열어 보니 라벨 문구가 'Made in Vietnam' — **제조사/주소와 달리 제조지(원산지)는 회사
        //    공통이 아니라 그 제품을 어느 공장에서 만드는지에 달려 있다**(같은 회사라도 베트남 공장
        //    제품엔 Vietnam, 한국 공장 제품엔 Korea). 그래서 **이 칸만** `common:` 대신 Project list
        //    의 `Factory`(생산지) 열을 KTK PN 으로 먼저 찾는다(js/76 `_plRow` 와 같은 자리). 그 줄이
        //    비었을 때만(그 제품이 아직 Project list 에 없을 때) common: 공용값으로 떨어진다.
        if (from === 'pl:factory') {
            var plFac = (function () {
                var pn = String((ctx.meta && ctx.meta.KTKPN) || '').replace(/\D/g, '');
                if (!pn) return '';
                var rows = (window._plData && window._plData.rows) || [];
                for (var i = 0; i < rows.length; i++) {
                    if (String(rows[i].ktkPn || '').replace(/\D/g, '') === pn) return String(rows[i].factory || '').trim();
                }
                return '';
            })();
            if (plFac) return { v: plFac, src: _t('Project list ▸ Factory(생산지)', 'Project list ▸ Factory') };
            var cvOrg = (_labelCommonGet().origin || '');
            return { v: cvOrg, src: cvOrg ? _t('공통 정보(이 PC, 지난번 입력)', 'Common info (this PC, last entered)')
                                          : _t('Project list 에 생산지 없음 — 한 번 적으면 다음부터 자동', 'Not in Project list — fill once, reused after') };
        }
        // 🏭 [2026-12-02 사용자 요청 "Manufacture/Address/제조지 정보는 기본적으로 사용하니까
        //    자동으로 쓸수 있도록 정보 기록해줘"] 제조업체명·주소는 프로젝트가 아니라
        //    **이 PC(라벨을 적는 사람) 공용** — 어느 라벨사양서든 한 번 적으면 그 값을 적어 두고
        //    (`_docSetField` 가 common: 칸을 적을 때 같이 저장), 다음부터는(다른 프로젝트 포함)
        //    모든 라벨사양서에 자동으로 채워진다. 실제 값은 모른다고 지어내지 않는다 — 첫 번째
        //    사람이 한 번 적으면 그 뒤로 전부에 퍼진다.
        if (from && from.indexOf('common:') === 0) {
            var ck = from.slice(7), cv = (_labelCommonGet()[ck] || '');
            var isDefault = !!(LABEL_COMMON_DEFAULTS[ck] && cv === LABEL_COMMON_DEFAULTS[ck]);
            return { v: cv, src: isDefault ? _t('기본값(회사 정보) — 바꾸면 이 PC 에 남는다', 'Default (company info) — editing it sticks on this PC')
                                    : cv ? _t('공통 정보(이 PC, 지난번 입력)', 'Common info (this PC, last entered)')
                                    : _t('공통 정보 — 한 번 적으면 다음 라벨사양서부터 자동', 'Fill once — reused on every label spec after')  };
        }
        // 🔌 [2026-11-24] 다른 파일이 붙이는 자동값 — `'<훅>:<칸>'` (js/76 PRODUCT SPEC 의 'ps:…').
        //    서식마다 출처가 수십 가지라 여기 늘어놓지 않고 그 서식 파일이 데이터(`PS_AUTO`)로 들고 있다.
        // 👔 [2026-12-01 사용자 요청 "승인 칸은 팀장 이름 자동으로"] 앱엔 '팀장' 칸이 없다 —
        //    주소록(팀 공용)에서 프로젝트 팀(Summary ▸ 팀, 비면 PM 의 부서) 사람 중 직책이 팀장인 사람.
        //    ⚠️ **정확히 한 사람일 때만** 넣는다 — 둘 이상이면 고르지 않고 비워 둔다(서명이 결재선을 탄다).
        if (from === 'addr:teamLeader') {
            var TL = window.DOC_TEAM_LEADER || {};
            var norm = function (s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); };
            var ab = (window.tabData && window.tabData.addressBook) || [];
            if (!Array.isArray(ab) || !ab.length) { try { ab = (window.AddressBook && window.AddressBook.load) ? window.AddressBook.load() : []; } catch (eAb) { ab = []; } }
            var isGroup = function (p) { var n = String(p.name || '').trim(); return !n || n === String(p.dept || '').trim(); };
            var team = norm(ctx.meta && ctx.meta.팀), teamSrc = 'Summary ▸ 팀';
            if (!team && ctx.meta && ctx.meta.프로젝트담당자) {
                var pmName = norm(ctx.meta.프로젝트담당자);
                var pmRow = ab.filter(function (p) { return p && !isGroup(p) && norm(p.name) === pmName; });
                if (pmRow.length === 1) { team = norm(pmRow[0].dept); teamSrc = 'PM 의 부서'; }
            }
            if (!team) return { v: '', src: _t('팀을 몰라 팀장을 못 찾음 — Summary ▸ 팀을 적어 주세요', 'team unknown') };
            var words = (TL.titles || ['팀장']).map(norm);
            var hits = ab.filter(function (p) {
                if (!p || isGroup(p)) return false;
                var d = norm(p.dept);
                if (!d || (d !== team && d.indexOf(team) < 0)) return false;
                var toks = String(p.title || '').split(/[\/,·\s]+/).map(norm);
                return toks.some(function (t) { return words.indexOf(t) >= 0; });
            });
            var tLabel = String((ctx.meta && ctx.meta.팀) || team);
            // ✍️ 서명 찾기용 꼬리(dept·title) — 같은 이름이 둘이면 이걸로 가린다(칸 값엔 안 붙인다)
            if (hits.length === 1) return { v: String(hits[0].name).trim(), src: _t('주소록 ▸ ' + tLabel + ' 팀장 (' + teamSrc + ')', 'Address book ▸ team leader'),
                                            signHint: (String(hits[0].dept || '') + ' ' + String(hits[0].title || '')).trim() };
            if (!hits.length) return { v: '', src: _t('주소록에 ' + tLabel + ' 팀장(직책)이 없음', 'no team leader in address book') };
            return { v: '', src: _t('주소록에 ' + tLabel + ' 팀장이 ' + hits.length + '명 — 직접 적어 주세요 (' + hits.map(function (p) { return p.name; }).join(', ') + ')', 'several team leaders') };
        }
        var hkAt = from.indexOf(':');
        if (hkAt > 0 && window.DOC_AUTO_HOOKS && typeof window.DOC_AUTO_HOOKS[from.slice(0, hkAt)] === 'function') {
            try { return window.DOC_AUTO_HOOKS[from.slice(0, hkAt)](ctx, from.slice(hkAt + 1)) || { v: '', src: '' }; }
            catch (eHk) { return { v: '', src: '⚠️ ' + ((eHk && eHk.message) || eHk) }; }
        }
        if (from.indexOf('mat:') === 0) {
            var p = from.split(':');
            var hit = (ctx.materials || []).filter(function (m) { return m.cat === p[1]; })[0];
            if (!hit) return { v: '', src: _t('주요자재에 ' + p[1] + ' 없음', 'no ' + p[1]) };
            return { v: (p[2] === 'desc' ? hit.desc : hit.pn) || '', src: _srcLabel(from) };
        }
        if (_SPEC_ALIAS[from]) {
            var rule = _SPEC_ALIAS[from];
            var want = rule.names.map(_norm);
            var row = (ctx.spec || []).filter(function (r) { return want.indexOf(_norm(r.label)) >= 0; })[0];
            if (!row) {
                return { v: '', src: _t('Customer SPEC 에 "' + rule.names[0] + '" 항목이 없음',
                                        'no "' + rule.names[0] + '" in Customer SPEC') };
            }
            var v = String(row.value == null ? '' : row.value).trim();
            // 한 항목에 둘이 들어 있는 칸(색좌표 `0.305 / 0.335`)은 쪼개서 쓴다.
            //  ⚠️ 못 쪼개면 **통째로 넣지 않는다** — x 칸에 "0.305 / 0.335" 가 들어가면 조용한 오답이다.
            if (rule.pick !== undefined && v) {
                var parts = v.split(/[\/,·]|\s{2,}/).map(function (x) { return x.trim(); }).filter(Boolean);
                v = (parts.length > rule.pick) ? parts[rule.pick] : '';
                if (!v) return { v: '', src: 'Customer SPEC ▸ ' + row.label
                    + _t(' (x/y 로 못 쪼갰습니다 — "0.305 / 0.335" 꼴로 적어 주세요)', ' (cannot split)') };
            }
            return { v: v, src: 'Customer SPEC ▸ ' + row.label };
        }
        // 👥 [2026-12-01 사용자 요청] 여러 담당자를 '/' 로 — `members:프로젝트담당자/FW담당자/기구담당자`
        //    (모델명세서 DRAFTER (PM/FW/ME) = 박용훈/최종석/서경인). 빈 사람은 빼고, 다 비면 빈 값.
        if (from.indexOf('members:') === 0) {
            var mk = from.slice(8).split('/');
            var mv = mk.map(function (k) { return String((ctx.meta && ctx.meta[k]) || '').trim(); }).filter(Boolean).join('/');
            return { v: mv, src: mv ? _t('Summary ▸ 프로젝트 멤버 (PM/FW/기구)', 'Summary ▸ members')
                                    : _t('앱에 값 없음 — Summary ▸ 프로젝트 멤버', 'empty — Summary members') };
        }
        // 🏷🏷 [2026-12-04, 사용자 신고(스크린샷, 라벨사양서 BUYER) "고객명 LNW 만 가져와야
        //    하는데"] `meta.고객사` 원본은 "고객사>프로젝트명"(예: "LNW>STELLAR32") 형태로
        //    저장돼 있다 — 다른 파일들은 이미 같은 식으로 쪼갠다(js/74 `customerRoot`, js/76
        //    `_custKey`/`ctx.meta.고객사.split('>')[0]`). 이 `from` 을 쓰는 BUYER/Customer/
        //    고객사 칸이 전부(개발발의서·Sample Report·시제품 제작의뢰서·DR/DVR·모델명세서·
        //    라벨사양서) 원본 그대로 보여주고 있었다 — 여기 한 곳에서 쪼개면 전부 같이 고쳐진다.
        if (from === 'meta.고객사') {
            var cRaw = String((ctx.meta && ctx.meta.고객사) || '').trim();
            var cShort = cRaw.split('>')[0].trim();
            return { v: cShort, src: cShort ? _srcLabel(from) : _t('앱에 값 없음 — ', 'empty — ') + _srcLabel(from) };
        }
        var cur = ctx, parts = from.split('.');
        for (var i = 0; i < parts.length; i++) { if (cur == null) break; cur = cur[parts[i]]; }
        var v = (cur == null) ? '' : String(cur).trim();
        return { v: v, src: v ? _srcLabel(from) : _t('앱에 값 없음 — ', 'empty — ') + _srcLabel(from) };
    };

    // ── 사람이 적은 값 · 첨부 (프로젝트 파일에 저장) ─────────────────────
    //
    // 🔁 [2026-11-09] **회차마다 문서가 따로 생긴다** (사용자: "샘플 출고 이력마다 sample 리포트가
    //    새롭게 생겨야 하는 건데 … PROTO A,B,C,D,E… 문서가 계속 신규 생성되어야 함").
    //    실측 원본 파일 이름에도 회차가 들어 있다:
    //      `260311_LNW_Slim Slot iDeck_KTBR14DPS01_Proto B_Sample Report_V00.docx`
    //    → `perRound: true` 인 서식은 저장 열쇠에 회차를 붙인다(`sample-report@PROTO B`).
    //    ⚠️ 열쇠를 **여기 한 곳**에서만 만든다 — 칸·첨부·불러오기·엑셀이 전부 `_docData` 를 지나므로
    //       이 한 줄로 전부 회차별이 된다(화면마다 고치면 고친 화면만 산다).
    // 🏷 [2026-11-13 요청] "Document 페이지 문서는 Summary 에 등록된 모델(MVD/TVD/TPR…)별로
    //    나와야 함" — M.C/BOM/Customer SPEC/Resolution spec 과 **같은** `window.mcActiveUnit`
    //    을 공유한다(제품구분자를 따로 두지 않는다 — 안 그러면 "M.C 는 TPR 인데 Document 는
    //    MVD" 같은 어긋남이 생긴다). 모델을 하나도 안 늘린 프로젝트는 `getMcUnits()` 가 빈
    //    배열이라 `window.mcActiveUnit` 이 항상 `''`이고, 저장 열쇠도 **옛날과 완전히 같다**
    //    — 기존 단일모델 프로젝트는 손댈 필요가 없다.
    var _dataKeyBase = function (id) {
        var form = _formById(id);
        if (!form || !form.perRound) return id;
        return id + '@' + (window._docState.round || _docRounds()[0] || 'PROTO A');
    };
    var _dataKey = function (id) {
        var base = _dataKeyBase(id);
        // 📷 [2026-12-11] `perProject` 서식(Summary 제품 사진)은 모델과 상관없이 프로젝트에 하나
        var pf = _formById(id);
        if (pf && pf.perProject) return base;
        var u = window.mcActiveUnit || '';
        return u ? base + '#' + u : base;
    };
    // 📦 (round+모델 범위) **문서 통**을 반환 — `perRevision` 서식에선 이 통 안에 `.revisions[R1..]`
    //    를 둔다(M.C 의 `mcRevisions`와 같은 자리). `perRevision` 이 아닌 서식은 이 통 자체가
    //    곧 문서다(지금까지와 동일) — `_docData`가 거기서 한 걸음 더 들어가 고른다.
    var _docContainer = function (id) {
        window.tabData = window.tabData || {};
        window.tabData.documents = window.tabData.documents || {};
        var k = _dataKey(id);
        var isNew = !window.tabData.documents[k];
        var d = window.tabData.documents[k] = window.tabData.documents[k] || {};
        // ⚠️⚠️ **모델을 처음 추가한 프로젝트**가 그 모델로 처음 들어올 때, 모델 구분이 없던
        //    옛 문서 내용을 한 번 베껴 담는다(이관, js/43 과 같은 방식) — 안 그러면 모델을
        //    추가하는 순간 이미 적어 둔 문서가 그 모델에선 전부 빈 걸로 보인다. **복사**만
        //    하고 옛 키(모델 없음)는 그대로 둔다 — 다음부터는 k 가 이미 있어 이 블록을 다시
        //    지나지 않는다(멱등). `.history`(샘플 출고 이력)는 `_hist()` 가 **따로** 더 넓게
        //    훑어 이관하므로 여기서는 건드리지 않는다.
        if (isNew && k.indexOf('#') !== -1) {
            var legacy = window.tabData.documents[k.slice(0, k.indexOf('#'))];
            if (legacy) {
                if (legacy.fields) d.fields = JSON.parse(JSON.stringify(legacy.fields));
                if (legacy.att) d.att = JSON.parse(JSON.stringify(legacy.att));
                if (legacy.revisions) d.revisions = JSON.parse(JSON.stringify(legacy.revisions));
            }
        }
        // 📦 [2026-11-30] 회차·리비전을 같이 쓰는 서식(라벨사양서)이 회차를 쓰기 **전에** 적어 둔 문서
        //    (`label-spec` / `label-spec#모델`)는 처음 연 회차로 **한 번만** 베껴 온다(옛 열쇠는 남기고
        //    `_roundMoved` 표시 — 다른 회차는 빈 채로 시작하고 [이전 회차에서 가져오기]로 채운다).
        var fm = _formById(id);
        if (isNew && fm && fm.perRound && fm.perRevision && !d.revisions) {
            var u0 = window.mcActiveUnit || '';
            [u0 ? id + '#' + u0 : null, id].some(function (lk) {
                var lg = lk && window.tabData.documents[lk];
                if (!lg || lg._roundMoved || !(lg.revisions || lg.fields)) return false;
                if (lg.revisions) d.revisions = JSON.parse(JSON.stringify(lg.revisions));
                if (lg.fields) d.fields = JSON.parse(JSON.stringify(lg.fields));
                if (lg.att) d.att = JSON.parse(JSON.stringify(lg.att));
                lg._roundMoved = k;
                return true;
            });
        }
        // 🏷 [2026-12-09 사용자 요청 "개발발의서·설계입력기준서·DR/DVR 도 라벨사양서처럼 리비전"] 리비전을 나중에 켠 서식은
        //    그 전에 적어 둔 문서(통 바로 아래 fields·att·xrows…)를 **R1 으로 한 번 베껴** 온다 — 안 하면 리비전을 켜는 순간
        //    적어 둔 내용이 빈 R1 뒤로 숨는다. 옛 칸은 지우지 않고 `_revMoved` 만 표시(되돌리기는 perRevision 한 줄 삭제).
        if (fm && fm.perRevision && !d.revisions) {
            var leaf0 = {}, has0 = false;
            Object.keys(d).forEach(function (lk) {
                if (['history', 'revisions', '_roundMoved', '_startDismissed', 'savedAt', '_revMoved'].indexOf(lk) >= 0) return;
                var v0 = d[lk];
                if (v0 && typeof v0 === 'object' ? Object.keys(v0).length : (v0 != null && v0 !== '')) has0 = true;
                leaf0[lk] = JSON.parse(JSON.stringify(v0));
            });
            if (has0) { d.revisions = { R1: leaf0 }; d._revMoved = 'R1'; }
        }
        return d;
    };
    // 다른 회차의 문서 통(읽기·베끼기용 — 없으면 null, 만들지 않는다)
    var _containerAt = function (id, round) {
        var u = window.mcActiveUnit || '';
        var k = id + '@' + round + (u ? '#' + u : '');
        return ((window.tabData || {}).documents || {})[k] || null;
    };
    var _revsHaveData = function (c) {
        var revs = (c && c.revisions) || {};
        return Object.keys(revs).some(function (r) {
            var x = revs[r] || {};
            return (x.labelItems || []).length || Object.keys(x.fields || {}).some(function (f) { return String(x.fields[f] || '').trim(); });
        });
    };
    // 🔖 Sample Report 가 쓰는 입구 — **지금 회차**의 라벨사양서에서 라벨이 있는 가장 최근 리비전.
    window._labelSpecOfRound = function () {
        var round = (window._docState && window._docState.round) || _docRounds()[0] || '';
        var c = _containerAt('label-spec', round);
        var revs = (c && c.revisions) || {};
        var list = Object.keys(revs).filter(function (r) { return /^R\d+$/.test(r); })
            .sort(function (a, b) { return parseInt(b.slice(1), 10) - parseInt(a.slice(1), 10); });
        for (var i = 0; i < list.length; i++) {
            var items = (revs[list[i]].labelItems || []).filter(function (it) {
                return String(it.size || '').trim() || String(it.code || '').trim() || String(it.position || '').trim();
            });
            if (items.length) return { round: round, rev: list[i], items: items };
        }
        return { round: round, rev: '', items: [] };
    };
    // 이 회차가 비어 있을 때 — 이전 회차(목록에서 앞쪽 중 가장 가까운, 없으면 아무 회차) 내용을 통째로 베낀다.
    var _labelRoundCopySource = function () {
        var rounds = _docRounds(), cur = (window._docState && window._docState.round) || rounds[0];
        if (_revsHaveData(_containerAt('label-spec', cur))) return '';
        var at = rounds.indexOf(cur);
        for (var i = at - 1; i >= 0; i--) if (_revsHaveData(_containerAt('label-spec', rounds[i]))) return rounds[i];
        for (var j = rounds.length - 1; j > at; j--) if (_revsHaveData(_containerAt('label-spec', rounds[j]))) return rounds[j];
        return '';
    };
    window._docLabelRoundCopy = function (from) {
        var src = _containerAt('label-spec', from);
        if (!src || !src.revisions) return;
        var d = _docContainer('label-spec');
        d.revisions = JSON.parse(JSON.stringify(src.revisions));
        if (src.fields) d.fields = JSON.parse(JSON.stringify(src.fields));
        window._docState.revision = null;
        _markDirty(); window._docRender();
        _toast('📋 ' + _t(from + ' 라벨 사양을 이 회차로 가져왔습니다 — 여기서 고쳐도 ' + from + ' 은 그대로입니다.',
                          'Copied from ' + from + '.'), 'success');
    };
    // 🏷🏷 [2026-11-13 요청] "라벨 사양서는 M.C Table 처럼 R1,2,3… 관리가 필요함" — `perRevision`
    //    서식은 리비전마다 완전히 **따로** 라벨 목록·인증 표를 둔다(M.C 가 `mcRevisions[R1..]`로
    //    견적을 나누는 것과 같은 방식). 리비전 목록은 **있는 것만**(always 'R1' 포함, 번호순) —
    //    M.C 의 `_mcRevList` 와 같은 규칙.
    window._docRevisions = function (id) {
        var form = _formById(id);
        if (!form || !form.perRevision) return ['R1'];
        var revs = _docContainer(id).revisions || {};
        var out = ['R1'];
        Object.keys(revs).forEach(function (k) { if (/^R\d+$/.test(k) && out.indexOf(k) === -1) out.push(k); });
        out.sort(function (a, b) { return parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10); });
        return out;
    };
    // 그 리비전에 실제 내용이 있는가(완전히 빈 새 리비전과 구분) — 어느 하나라도 값이 있으면 '있다'.
    window._docRevisionHasData = function (id, rev) {
        var revs = _docContainer(id).revisions || {};
        var d = revs[rev];
        if (!d) return false;
        if ((d.labelItems || []).length) return true;
        var lc = d.labelCerts || {};
        if ((lc.certs || []).length || (lc.ratings || []).length) return true;
        // 사람이 더한 표 줄·첨부도 '내용' 이다(개발발의서 참여 인력·DR 참고 이미지처럼 칸 값 없이 줄·그림만 있을 수 있다)
        if (Object.keys(d.xrows || {}).some(function (x) { return (d.xrows[x] || []).length; })) return true;
        if (Object.keys(d.att || {}).some(function (a) { return (d.att[a] || []).length; })) return true;
        return Object.keys(d.fields || {}).some(function (k) { return String(d.fields[k] || '').trim(); });
    };
    // 지금 보고 있는 리비전 — 들고 있는 값이 목록에 없으면(지운 리비전 등) 가장 최근 것으로.
    //    처음 여는 문서는 **내용이 있는 가장 최근 리비전**이 기본값이다(M.C 와 같은 규칙).
    var _docActiveRevision = function (id) {
        var form = _formById(id);
        if (!form || !form.perRevision) return null;
        var list = window._docRevisions(id);
        var cur = window._docState.revision;
        if (cur && list.indexOf(cur) !== -1) return cur;
        if (_docRevMemo && Object.prototype.hasOwnProperty.call(_docRevMemo, id)) return _docRevMemo[id];
        var pick = list[0];
        for (var i = list.length - 1; i >= 0; i--) { if (window._docRevisionHasData(id, list[i])) { pick = list[i]; break; } }
        if (_docRevMemo) _docRevMemo[id] = pick;
        return pick;
    };
    // ⚡ [2026-12-02 신고 "Document 탭에서 마우스·타자가 멈춘다"] 리비전을 고르지 않은 문서는 칸 하나 그릴 때마다
    //    위 반복(모든 리비전의 모든 칸 훑기)을 다시 돌았다 — PRODUCT SPEC 한 번 그리기에 1,576번(실측 ~0.15초).
    //    **한 번 그리는 동안만**(`_docRender` 안) 고른 결과를 기억한다 — 그리는 중엔 사람이 칸을 못 고치니
    //    답이 같다. 그리기 밖(칸 고치기·불러오기)은 예전처럼 매번 새로 본다.
    var _docRevMemo = null;
    window._docActiveRevision = _docActiveRevision;
    var _docData = function (id) {
        var form = _formById(id);
        var container = _docContainer(id);
        if (form && form.perRevision) {
            container.revisions = container.revisions || {};
            var rev = _docActiveRevision(id) || 'R1';
            var d = container.revisions[rev] = container.revisions[rev] || {};
            d.fields = d.fields || {};
            d.att = d.att || {};
            return d;
        }
        container.fields = container.fields || {};
        container.att = container.att || {};
        return container;
    };
    var _hasOwn = function (id, key) {
        return Object.prototype.hasOwnProperty.call(_docData(id).fields, key);
    };
    // 🔌 [2026-11-24] 다른 서식 파일(js/76)이 읽는 입구 — 지금 리비전·모델의 문서 통 / 사람이 적은 값 /
    //    **다른 리비전**에 적어 둔 값(개정 이력 표가 R1..R5 를 한꺼번에 보여 준다).
    window._docDataOf = function (id) { return _docData(id); };
    window._docFieldOwn = function (id, key) {
        var f = _docData(id).fields;
        return Object.prototype.hasOwnProperty.call(f, key) ? f[key] : undefined;
    };
    window._docRevisionFields = function (id, rev) {
        var revs = _docContainer(id).revisions || {};
        return (revs[rev] && revs[rev].fields) || null;
    };
    var _formById = function (id) {
        // ⚠️ 숨긴 서식도 **찾을 수 있어야 한다** — 출고 이력의 주인이 `proto-req` 이고,
        //    코드가 직접 고른 경우(하네스·되돌림)에도 그려져야 한다. 거르는 건 아래 하나뿐.
        return (window.DOC_FORMS || []).filter(function (f) { return f.id === id; })[0] || null;
    };
    // 🙈 사람에게 보이는 서식만 — 드롭다운·기본 선택·NAS 폴더 만들기가 **이 하나**를 쓴다.
    //    (세 곳이 각자 거르면 한 곳만 고쳐져 "목록엔 없는데 폴더는 생긴다"가 난다.)
    window._docVisibleForms = function () {
        return (window.DOC_FORMS || []).filter(function (f) { return !f.hidden; });
    };
    var _findField = function (id, key) {
        var form = _formById(id), found = null;
        (form ? form.sections : []).forEach(function (s) {
            (s.fields || []).forEach(function (f) { if (f.key === key) found = f; });
            (s.rows || []).forEach(function (r) {
                (r.cells || []).forEach(function (c) { if (c.key === key) found = c; });
            });
            if (s.kind === 'text' && s.key === key) found = s;
        });
        // 🧾 [2026-12-09] 열쇠가 그때그때 생기는 칸(개발발의서 참여 인력 달 칸 `pplm|…`) — 서식이 `fieldOf(열쇠)` 로 알려 준다
        if (!found && form && typeof form.fieldOf === 'function') found = form.fieldOf(key) || null;
        return found;
    };
    // ⚠️⚠️ [2026-11-24 실측 버그] 원래 `window.markUnsavedChanges` 를 불렀는데 **그런 함수는 앱 어디에도 없다**
    //    — 이 페이지에서 적은 값·첨부가 저장 대상으로 표시되지 않아 자동저장이 건너뛰었다(다른 탭 편집이
    //    우연히 같이 저장될 때만 실렸다). 앱의 진짜 표시는 `_markNonGanttDirty`(js/04a) 다.
    var _markDirty = function () {
        try {
            if (window._markNonGanttDirty) window._markNonGanttDirty();
            else if (window.markUnsavedChanges) window.markUnsavedChanges();
        } catch (e) { /* 없으면 넘어간다 */ }
    };

    window._docSetField = function (id, key, value) {
        var d = _docData(id);
        var ctx = window._dgCollect ? window._dgCollect() : {};
        var f = _findField(id, key);
        // ⚠️ 자동값과 같아지면 **저장에서 뺀다** — 안 빼면 앱 값이 바뀌어도 문서가 옛값을 든다.
        if (f && String(value) === String(_autoOf(ctx, f.from).v)) delete d.fields[key];
        else if (f && f.options && String(value) === '') delete d.fields[key];   // 🔽 드롭다운의 '자동'
        else d.fields[key] = value;
        // 🏭 [2026-12-02] common: 칸은 이 PC 공용 저장소에도 남긴다 — 다음 라벨사양서(다른
        //    프로젝트 포함)부터 자동으로 채워진다("한 번 적으면 자동" 의 '한 번' 이 여기).
        if (f && f.from && f.from.indexOf('common:') === 0) _labelCommonSet(f.from.slice(7), value);
        // 🏭🏭 [2026-12-02] `제조지`(pl:factory) 는 **Project list 에 이미 그 제품의 생산지가 있을
        //    때는 공용 저장소에 안 남긴다** — 베트남 공장 제품에서 적은 값이 다음 한국 공장 제품에
        //    잘못 퍼지면 안 되니, 공용 저장소는 "Project list 에 아직 없는 제품" 의 최후 폴백으로만 쓴다.
        else if (f && f.from === 'pl:factory') {
            var pn1 = String((ctx.meta && ctx.meta.KTKPN) || '').replace(/\D/g, '');
            var rows1 = (window._plData && window._plData.rows) || [], hasPl = false;
            for (var j = 0; j < rows1.length; j++) {
                if (String(rows1[j].ktkPn || '').replace(/\D/g, '') === pn1 && String(rows1[j].factory || '').trim()) { hasPl = true; break; }
            }
            if (!hasPl) _labelCommonSet('origin', value);
        }
        d.savedAt = new Date().toISOString();
        _markDirty();
    };
    window._docResetField = function (id, key) {
        delete _docData(id).fields[key]; _markDirty(); window._docRender();
    };

    // ── ✅ 점검표 항목 ─────────────────────────────────────────────────
    //  🖥 [2026-11-09 요청] `Resolution` 묶음은 **고정 48줄이 아니라 고른 해상도**다 —
    //     "SAMPLE CHECK SHEET(펌웨어) 3 / 해상도 부분도 # 지원 해상도 연결해서 필요한 것만".
    //     묶음 이름은 데이터(`DOC_CHECK_FROM_RESOLUTION`) — 원본을 다시 뽑아도 js/68 은 안 건드린다.
    //  ⚠️⚠️ 저장 열쇠는 **번호가 아니라 `id`** 다. 해상도 줄은 `res:<해상도열쇠>` 라서, 고른 목록이
    //     바뀌어도 체크가 **그 해상도를 따라간다**. 번호로 두면 해상도를 하나 더 고르는 순간
    //     아래 줄들의 체크가 통째로 밀려 **조용한 오답**이 된다.
    window.DOC_CHECK_FROM_RESOLUTION = window.DOC_CHECK_FROM_RESOLUTION || ['Resolution'];
    var RES_GROUPS = window.DOC_CHECK_FROM_RESOLUTION;

    // ── 🏷 라벨사양서 — 라벨 목록 + 인증/정격 표 (2026-11-12 신규) ─────────
    //   둘 다 모델마다 행 개수가 다르다(실측 3~5개 라벨 · 3~4개 인증 · 1~3개 정격) — 번호(자리)로
    //   두면 행을 지웠을 때 아래 줄 전부가 밀린다는 함정은 없다(해상도·checkAdd 와 달리 '같은
    //   항목을 다른 저장에서도 찾아야 하는' 자리가 아니라서 — 순서만 유지하면 그만이다).
    // 📝 [2026-12-02 사용자 요청] "비고란에 자동으로 적어줘 당연 라벨에도 반영 될꺼니까" — 새
    //    라벨 행을 만드는 순간, 위 표에 이미 있는 Model/Power rating/제조사/주소/제조지를
    //    비고에 미리 적어 둔다. 한 번 적어 넣은 뒤로는 평범한 텍스트라 사람이 고치면 그대로
    //    남는다(새로 만드는 행에만 적용 — 기존 행의 비고는 건드리지 않는다).
    // 🏭 [2026-12-02 사용자 요청 "라벨 표시 추가에 기본정보를 자동으로 가져와서 써달라고"] —
    //    새 라벨 행의 비고(_labelAutoNote)와 "라벨 도안" 위 표시 추가(_docLabelNoteQuickPick)가
    //    **같은 후보 목록 하나**(`_LABEL_QUICK_DEFS`)를 쓴다 — 한쪽만 고치면 둘이 갈라진다.
    var _LABEL_QUICK_DEFS = [
        { key: 'MODEL', from: 'label:modelNoCode', ko: '모델', en: 'Model', notePrefix: true },
        // 🏷🏷 [2026-12-02 사용자 제보 "여기에 고객 모델명 내역이 안나온다고"] — 위 표엔 있는데
        //    이 빠른 선택 목록엔 처음부터 안 넣었다. 같은 목록을 공유하므로 여기 추가하면
        //    비고 자동채움에도 같이 반영된다.
        { key: '고객 모델명', from: 'meta.고객모델명', ko: '고객 모델명', en: 'Customer Model', notePrefix: true },
        { key: '고객 모델내역', from: 'meta.고객모델내역', ko: '고객 모델내역', en: 'Customer Model Desc.', notePrefix: true },
        { key: 'Power rating', from: 'spec:power', ko: '정격', en: 'Rating', notePrefix: true },
        { key: '제조사', from: 'common:mfr', ko: '제조사', en: 'Manufacturer', notePrefix: true },
        { key: '주소', from: 'common:addr', ko: '주소', en: 'Address', notePrefix: true },
        // 제조지는 "Made in Vietnam" 처럼 그 자체로 완결된 문구라 접두어를 안 붙인다(실측 pptx).
        // 🌱 [2026-12-04, 사용자 요청 "제조지는 생산지로 변경"] 화면 이름만 바꾼다 — `key` 는
        //    저장 열쇠라 그대로(`_docLabelSerialAuto`의 `fd['제조지']` 조회와 공유).
        { key: '제조지', from: 'pl:factory', ko: '생산지', en: 'Made in', notePrefix: false },
        // 🆔🏷 [2026-12-03 사용자 요청] VENDOR I.D·DATE CODE·VIDEO F/W·TOUCH F/W 추가.
        //    VENDOR I.D 는 제조사·주소와 같은 "이 PC 공용 회사 정보"(`common:`, 기본값 4238).
        //    DATE CODE 는 실제 값이 아니라 제작 때마다 바뀌는 **빈칸 서식**이라(`label:
        //    dateCodeTemplate`) 항상 같은 고정 문구만 넣고, 년/주는 사람이 직접 고쳐 적는다.
        //    VIDEO F/W·TOUCH F/W 는 이미 있는 Customer SPEC 별칭(`specFw`/`specTouchFw`,
        //    js/67 `_SPEC_ALIAS`)을 그대로 — 두 벌로 새로 만들지 않는다.
        // 🏷️✂️ [2026-12-04, 사용자 요청 "하기 항목을 제외하고는 도안에 표시할때 내역만 표시해줘
        //    (품목코드 105621 에서 105621 만)"] `notePrefix`는 **비고(새 라벨 행) 자동채움**
        //    전용으로 그대로 두고(건드리면 위 "같은 후보 목록을 공유한다" 로 묶인 비고 채움이
        //    같이 바뀐다 — 요청받은 적 없다), **도안 위 표시**에만 쓰는 `markPrefix`를 새로
        //    둔다 — 라벨을 붙여야 하는 이 넷만 true, 나머지는 전부 값만(아래 default).
        { key: 'VENDOR I.D', from: 'common:vendorId', ko: 'VENDOR I.D', en: 'VENDOR I.D', notePrefix: true, markPrefix: true },
        { key: 'DATE CODE', from: 'label:dateCodeTemplate', ko: 'DATE CODE', en: 'DATE CODE', notePrefix: true, markPrefix: true },
        { key: 'VIDEO F/W', from: 'specFw', ko: 'VIDEO F/W', en: 'VIDEO F/W', notePrefix: true, markPrefix: true },
        { key: 'TOUCH F/W', from: 'specTouchFw', ko: 'TOUCH F/W', en: 'TOUCH F/W', notePrefix: true, markPrefix: true }
    ];
    // 🔝 [2026-12-03, 사용자 요청 "맨위 품목 코드 추가해줘"] 이 라벨 줄 자신의 코드(itemCode,
    //    `_docLabelNoteQuickPick`의 `code` 파라미터와 같은 값)를 맨 위에 — meta/spec 에서
    //    오는 다른 항목과 달리 **이 행 자신의 정체성**이라 `_autoOf` 목록에 못 넣는다(그 목록은
    //    프로젝트 공용 값만 다룬다). 코드가 아직 없으면(새 행) 조용히 빠진다.
    var _labelQuickFields = function (formId, itemCode) {
        var d = _docData(formId), ctx = window._dgCollect ? window._dgCollect() : {};
        var get = function (key, from) {
            var own = d.fields && d.fields[key] != null ? String(d.fields[key]).trim() : '';
            return own || _autoOf(ctx, from).v;
        };
        var out = [];
        // 🏷 [2026-12-09 사용자 지적 "제품코드임 502573 (summary)"] 맨 위 '품목 코드' 는 라벨 줄 자신의 코드(라벨품목코드)가
        //    아니라 **완제품 코드** — 문서 머리 '품목코드' 칸(사람 값) → Summary 제품코드. 도안 위 표시는 그릴 때 이 값으로 바뀐다(qk).
        //    도안 창(코드를 넘기는 곳)에서만 넣는다 — 비고 자동채움(코드 없이 부름)은 예전처럼 안 넣는다.
        var ic = itemCode != null ? String(get('품목코드', 'meta.제품코드') || '').trim() : '';
        if (ic) out.push({ def: { key: '품목 코드', notePrefix: true }, label: _t('품목 코드', 'Item Code'), value: ic });
        _LABEL_QUICK_DEFS.forEach(function (fd) {
            var v = get(fd.key, fd.from);
            if (v) out.push({ def: fd, label: _t(fd.ko, fd.en), value: v });
            // 🌏🆔 [2026-12-04, 사용자 요청 "제조지가 베트남인경우 VN1 이라는 식별 코드를 넣어야
            //    하니까 제조지 식별코드 : VN1 로 하나 추가, 생산지 아래에"] 같은 정규식을
            //    `_docLabelSerialAuto`(QR/바코드 자동 번호)에서 이미 쓰고 있다 — 거기와 **같은
            //    판정**(영문 vietnam·한글 베트남 둘 다) 재사용. 아는 나라만(베트남→VN1), 모르는
            //    나라는 지어내지 않고 조용히 뺀다(한국도 아직 코드를 안 받았다).
            if (fd.key === '제조지' && v && /vietnam|베트남/i.test(v)) {
                out.push({ def: { key: '생산지 식별코드', notePrefix: true }, label: _t('생산지 식별코드', 'Origin Code'), value: 'VN1' });
            }
        });
        return out;
    };
    var _labelAutoNote = function (formId) {
        return _labelQuickFields(formId).map(function (f) {
            return f.def.notePrefix ? (f.label + ': ' + f.value) : f.value;
        }).join(' / ');
    };
    // 🔄 [2026-12-09 사용자 신고 "라벨 정보 자동 업데이트 안 됨"] 비고는 행을 만들 때 **한 번** 적은 글이라, 모델을 바꾸거나
    //    다른 모델 문서를 가져오면 옛 모델 값(Model: …·정격·생산지)이 그대로 남았다. → 그릴 때마다 비고의 `이름: 값` 조각 중
    //    이름이 위 목록(_LABEL_QUICK_DEFS)에 있는 것은 **값만 지금 값으로** 바꾼다(이름이 다른 조각·사람이 쓴 글은 그대로,
    //    지금 값이 비면 그 조각도 그대로). 생산지는 접두어 없이 'Made in …' 조각이라 그 모양으로 찾는다.
    // 🔎 [2026-12-09 사용자 영상 — 값만 찍힌 옛 표시 'KTS320DPS01' 이 안 바뀜] 이름 없이 **값만** 적힌 조각은 무슨 항목인지 모른다 →
    //    이 프로젝트 모델 카드(Summary ▸ 프로젝트 모델, `tabData.projectModels`)의 값과 **글자가 똑같으면**(공백·대소문자 무시) 그 항목으로 본다.
    //    두 항목에 같은 값이 있으면 모르는 것으로 둔다. 4글자 미만은 안 본다(우연히 같은 짧은 글 방지). 항목 목록은 데이터.
    window.LABEL_CARD_FIELDS = window.LABEL_CARD_FIELDS || [
        { key: 'MODEL', get: function (m) { return String(m.KTK모델명 || '').replace(/^\d{6}_/, ''); } },
        { key: '고객 모델명', get: function (m) { return m.고객모델명; } },
        { key: '고객 모델내역', get: function (m) { return m.고객모델내역; } }
    ];
    var _lnNorm = function (v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase(); };
    var _labelCardValueKeys = function () {
        var out = {}, bad = {};
        ((window.tabData && window.tabData.projectModels) || []).forEach(function (m) {
            if (!m) return;
            window.LABEL_CARD_FIELDS.forEach(function (f) {
                var v = _lnNorm(f.get(m));
                if (v.length < 4) return;
                if (out[v] && out[v] !== f.key) bad[v] = 1;
                out[v] = f.key;
            });
        });
        Object.keys(bad).forEach(function (v) { delete out[v]; });
        return out;
    };
    // 🔁 [2026-12-09 사용자 요청 "바코드 QR ?"] 글 **안의 일부**도 바꾼다 — 실측: 바코드 값 '1641445-ALT1 REV A' 는 MVD 고객 모델명의 한 조각,
    //    시리얼 '32M2612V00001' 의 M 은 모델 구분(MVD). ① 모델 카드 값을 조각(하이픈 든 번호 + REV x)으로 나눠 **같은 자리** 조각끼리
    //    맞댄다(조각 수가 다르면 그 항목은 안 맞댄다) + 값 통째 ② 시리얼 `<인치 2자리><모델 글자><4자리>[V]<5자리>` 는 모델 글자만
    //    지금 모델 글자로(_docLabelSerialAuto 와 같은 규칙 — 모델 글자는 제품구분자 첫 글자). 지금 모델 카드가 없으면 ①은 안 한다.
    var _labelTok = function (v) { return String(v == null ? '' : v).match(/[A-Z0-9]+(?:-[A-Z0-9]+)+(?:\s+REV\s+[A-Z0-9]+)?/gi) || []; };
    var _reEsc = function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var _labelSwapMemo = null;
    var _labelValSwapper = function () {
        var unit = window.mcActiveUnit || '';
        if (_labelSwapMemo && _labelSwapMemo.unit === unit) return _labelSwapMemo.fn;
        var cards = (window.tabData && window.tabData.projectModels) || [];
        var cur = unit ? cards.filter(function (m) { return m && m.unitId === unit; })[0] : null;
        var pairs = {};
        if (cur) cards.forEach(function (m) {
            if (!m || m === cur) return;
            window.LABEL_CARD_FIELDS.forEach(function (f) {
                var ov = String(f.get(m) || '').replace(/\s+/g, ' ').trim(), cv = String(f.get(cur) || '').replace(/\s+/g, ' ').trim();
                if (!ov || !cv || ov === cv) return;
                if (ov.length >= 4) pairs[ov] = cv;
                var ot = _labelTok(ov), ct = _labelTok(cv);
                if (ot.length && ot.length === ct.length) ot.forEach(function (o, i) { if (o !== ct[i] && o.length >= 6) pairs[o] = ct[i]; });
            });
        });
        var keys = Object.keys(pairs).sort(function (a, b) { return b.length - a.length; });
        var re = keys.length ? new RegExp('(^|[^A-Za-z0-9-])(' + keys.map(function (k) { return _reEsc(k).replace(/ /g, '\\s+'); }).join('|') + ')(?![A-Za-z0-9-])', 'g') : null;
        var norm = {}; keys.forEach(function (k) { norm[k.replace(/\s+/g, ' ')] = pairs[k]; });
        var inchN = parseFloat(((window.projectMeta || {}).인치) || '');
        var inch2 = isNaN(inchN) ? '' : ((Math.floor(inchN) < 10 ? '0' : '') + Math.floor(inchN));
        var letters = ((window.getMcUnits ? window.getMcUnits() : []) || []).map(function (u) { return String(u || '').charAt(0).toUpperCase(); }).filter(function (c) { return /[A-Z]/.test(c); }).join('');
        var curL = String(unit).charAt(0).toUpperCase();
        var sre = (inch2 && letters && /[A-Z]/.test(curL)) ? new RegExp('(^|[^A-Za-z0-9])(' + inch2 + ')([' + letters + '])(\\d{4}V?\\d{5})(?![A-Za-z0-9])', 'g') : null;
        var fn = function (text) {
            var t = String(text == null ? '' : text);
            if (re) t = t.replace(re, function (all, pre, hit) { var to = norm[hit.replace(/\s+/g, ' ')]; return to ? pre + to : all; });
            if (sre) t = t.replace(sre, function (all, pre, i2, l, rest) { return pre + i2 + curL + rest; });
            return t;
        };
        _labelSwapMemo = { unit: unit, fn: fn };
        setTimeout(function () { _labelSwapMemo = null; }, 0);
        return fn;
    };
    window._docLabelValSwap = function (text) { try { return _labelValSwapper()(text); } catch (e) { return String(text == null ? '' : text); } };
    var _labelNoteRefresh = function (formId, note) {
        var src = String(note || '');
        if (!src.trim()) return src;
        var map = {}, made = '', byKeyN = {}, cardVals = _labelCardValueKeys();
        _labelQuickFields(formId).forEach(function (f) {
            if (String(f.value || '').indexOf(' / ') >= 0) return;   // 구분자가 든 값은 넣으면 다음에 조각이 하나 더 생긴다 — 안 바꾼다
            if (f.value) byKeyN[f.def.key] = f.value;
            if (f.def.key === '제조지') { made = f.value; return; }
            if (!f.def.notePrefix) return;
            map[f.label] = f.value;
            if (f.def.ko) map[f.def.ko] = f.value;
            if (f.def.en) map[f.def.en] = f.value;
        });
        return src.split(' / ').map(function (seg) {
            var m = seg.match(/^(\s*)([^:]+?)\s*:\s*([\s\S]*)$/);
            if (m && Object.prototype.hasOwnProperty.call(map, m[2].trim()) && String(map[m[2].trim()]).trim())
                return m[1] + m[2] + ': ' + map[m[2].trim()];
            if (made && /^\s*made in\s/i.test(seg)) return made;
            var ck = cardVals[_lnNorm(seg)];
            if (ck && byKeyN[ck]) return byKeyN[ck];
            return window._docLabelValSwap(seg);
        }).join(' / ');
    };
    window._docLabelNoteRefresh = _labelNoteRefresh;
    // 🔄 [2026-12-09 사용자 요청 "도안 표시도 바꿔"] 도안 위 표시는 **라벨품목코드마다 공용**(여러 프로젝트가 같이 본다)이라
    //    저장된 글은 고치지 않고, **보여 줄 때만** 지금 프로젝트·모델 값으로 바꿔 보인다(_labelMarkShow).
    //    ① 빠른 선택으로 넣은 표시는 줄마다 어느 항목인지(`qk`, 키 배열) 적어 두므로 그 항목의 지금 값으로
    //    ② 옛 표시는 `이름: 값` 줄 중 이름이 아는 항목이면 값만 바꾼다(접두어 없는 옛 표시는 알 길이 없어 그대로)
    //    ③ 사람이 글을 고친 표시(`manual`)·DATE CODE(사람이 년/주를 적는 서식)는 안 바꾼다 · 지금 값이 비면 그대로.
    var _LABEL_MARK_NOLIVE = ['DATE CODE'];
    var _labelMarkMemo = null;
    var _labelMarkTable = function (code) {
        var formId = (window._docState && window._docState.formId) || 'label-spec';
        var mk = formId + '|' + (window.mcActiveUnit || '') + '|' + code;
        if (_labelMarkMemo && _labelMarkMemo[mk]) return _labelMarkMemo[mk];
        if (!_labelMarkMemo) { _labelMarkMemo = {}; setTimeout(function () { _labelMarkMemo = null; }, 0); }
        var byKey = {}, byLabel = {};
        _labelQuickFields(formId, code).forEach(function (f) {
            if (_LABEL_MARK_NOLIVE.indexOf(f.def.key) >= 0 || !String(f.value || '').trim()) return;
            byKey[f.def.key] = f.def.markPrefix ? (f.label + ': ' + f.value) : f.value;
            if (f.def.markPrefix || f.def.notePrefix) [f.label, f.def.ko, f.def.en].forEach(function (l) { if (l) byLabel[l] = f.value; });   // 옛 표시는 '고객 모델명: …' 처럼 이름을 붙여 찍은 것도 있다
        });
        // ⚠️ [2026-12-09 사용자 신고 "라벨이 깜박이고 업로드가 안 된다"] 비교는 **라벨(코드)마다** — 한 값으로 비교했더니 라벨마다
        //    다른 '품목 코드' 때문에 라벨을 그릴 때마다 '바뀌었다' 가 되어 썸네일을 지우고 다시 굽기를 끝없이 되풀이했다.
        var sig = JSON.stringify(byKey) + '|' + (window.mcActiveUnit || '');
        var sigs = window._docLabelMarkSigs = window._docLabelMarkSigs || {};
        if (sigs[code] !== undefined && sigs[code] !== sig && window._docLabelThumbSnapCache) {
            // 🛑 안전장치 — 값이 번갈아 바뀌는 경우가 또 있어도 '지우고 다시 굽기' 가 끝없이 돌지 않게, 라벨마다 10초에 3번까지만
            var gl = window._docLabelSnapResetLog = window._docLabelSnapResetLog || {}, now = Date.now();
            gl[code] = (gl[code] || []).filter(function (t0) { return now - t0 < 10000; });
            if (gl[code].length < 3) { gl[code].push(now); delete window._docLabelThumbSnapCache[code]; }   // 그 라벨 썸네일만 다시
            else if (!gl[code].warned) {
                gl[code].warned = true;
                try { console.warn('[label-snap] 표시 값이 계속 바뀜 — 썸네일 다시 굽기를 멈춤', code, sig); } catch (e) { /* 〃 */ }
                try { if (window._issueLog) window._issueLog({ kind: 'label-snap-loop', code: code, sig: sig }); } catch (e) { /* 기록 실패는 무시 */ }
            }
        }
        sigs[code] = sig;
        return (_labelMarkMemo[mk] = { byKey: byKey, byLabel: byLabel, cardVals: _labelCardValueKeys() });
    };
    var _labelMarkShow = function (code, n) {
        var text = String((n && n.text) || '');
        if (!n || n.manual || !text) return text;
        var T;
        try { T = _labelMarkTable(code); } catch (e) { return text; }
        var qk = Array.isArray(n.qk) ? n.qk : [];
        // 값만 적힌 옛 표시 — 표시 전체(여러 줄 값 포함)가 모델 카드 값과 같으면 통째로
        if (!qk.length) { var wk = T.cardVals[_lnNorm(text)]; if (wk && T.byKey[wk]) return T.byKey[wk]; }
        return window._docLabelValSwap(text.split('\n').map(function (ln, i) {
            if (qk[i] && T.byKey[qk[i]]) return T.byKey[qk[i]];
            if (qk[i]) return ln;
            var m = ln.match(/^([^:\n]+?)\s*:\s*(.*)$/);
            if (m && Object.prototype.hasOwnProperty.call(T.byLabel, m[1].trim())) return m[1] + ': ' + T.byLabel[m[1].trim()];
            var lk = T.cardVals[_lnNorm(ln)];
            if (lk && T.byKey[lk]) return T.byKey[lk];
            // 옛 '품목 코드' 표시(항목 키 없이 라벨품목코드 글자만) — 그 줄이 이 라벨 자신의 코드와 같으면 완제품 코드로
            if (T.byKey['품목 코드'] && _lnNorm(ln) === _lnNorm(code)) return T.byKey['품목 코드'];
            return ln;
        }).join('\n'));
    };
    window._docLabelMarkShow = _labelMarkShow;
    // ✂️ [2026-12-11 사용자 결정 "새 라벨 줄 비고는 빈칸으로"] 예전엔 줄을 더할 때 비고에 모델·정격·제조사… 초안(_labelAutoNote)을
    //    넣었다. 이제 빈칸으로 시작한다(스위치 데이터 — true 로 되돌리면 예전 동작). 이미 그 초안 그대로인 비고는 그릴 때 비운다
    //    (글자가 지금 초안과 똑같을 때만 — 사람이 한 글자라도 고쳤으면 그대로).
    window.LABEL_NOTE_POLICY = window.LABEL_NOTE_POLICY || { autoNote: false };
    var _labelNewNote = function (formId) { return window.LABEL_NOTE_POLICY.autoNote ? _labelAutoNote(formId) : ''; };
    var _labelNotesRefreshAll = function (formId, items) {
        var changed = 0;
        var autoNow = window.LABEL_NOTE_POLICY.autoNote ? null : _labelAutoNote(formId);
        (items || []).forEach(function (it) {
            if (!it || !it.note) return;
            var nv = _labelNoteRefresh(formId, it.note);
            if (autoNow && String(nv).trim() === autoNow.trim()) nv = '';   // 옛 모델 값으로 적힌 초안도 지금 값으로 맞춘 뒤 비교
            if (nv !== it.note) { it.note = nv; changed++; }
        });
        if (changed) _markDirty();
        return changed;
    };
    window._docLabelItemAdd = function (formId) {
        var d = _docData(formId);
        d.labelItems = d.labelItems || [];
        d.labelItems.push({ size: '', code: '', position: '', note: _labelNewNote(formId) });
        _markDirty(); window._docRender();
    };
    // 🧩 [2026-12-01] 라벨 행 ↑↓＋− (NO 칸 팝업) — 찾기 결과는 자리(행 번호)로 저장돼 있어 순서가 바뀌면 비운다
    var _labelFindClear = function (formId) {
        if (!window._docLabelFindResult) return;
        Object.keys(window._docLabelFindResult).forEach(function (k) {
            if (k.indexOf(formId + '|') === 0) delete window._docLabelFindResult[k];
        });
    };
    var _labelRowOps = function (formId, i) {
        return function () {
            var list = _docData(formId).labelItems || [];
            if (!list[i]) return {};
            var key = function (j) { return 'l:' + formId + ':' + j; };
            var swap = function (j) {
                var t = list[i]; list[i] = list[j]; list[j] = t;
                _labelFindClear(formId); _markDirty(); window._docRender(); return key(j);
            };
            return {
                up: i > 0 ? function () { return swap(i - 1); } : null,
                down: i < list.length - 1 ? function () { return swap(i + 1); } : null,
                add: function () {
                    list.splice(i + 1, 0, { size: '', code: '', position: '', note: _labelNewNote(formId) });
                    _labelFindClear(formId); _markDirty(); window._docRender(); return key(i + 1);
                },
                del: function () { window._docLabelItemDel(formId, i); return null; }
            };
        };
    };
    window._docLabelItemDel = function (formId, idx) {
        var list = _docData(formId).labelItems || [], it = list[idx];
        if (!it) return;
        var filled = [it.size, it.code, it.position, it.note].filter(Boolean).join(' ');
        if (filled && !confirm(_t('이 라벨을 지웁니다:\n\n' + filled, 'Delete this label?'))) return;
        list.splice(idx, 1);
        // 🔍 찾기 결과는 자리(행 번호)로 저장돼 있어 — 지우면 뒤 칸들의 번호가 밀리므로 비운다
        if (window._docLabelFindResult) {
            Object.keys(window._docLabelFindResult).forEach(function (k) {
                if (k.indexOf(formId + '|') === 0) delete window._docLabelFindResult[k];
            });
        }
        _markDirty(); window._docRender();
    };
    window._docLabelCertAdd = function (formId, kind) {
        var lc = _docData(formId).labelCerts = _docData(formId).labelCerts || { certs: [], ratings: [] };
        if (kind === 'c') lc.certs.push({ name: '', check: '', print: '', printType: '' });
        else lc.ratings.push({ name: '', spec: '', print: '' });
        _markDirty(); window._docRender();
    };
    window._docLabelCertDel = function (formId, kind, idx) {
        var lc = _docData(formId).labelCerts || {}, list = kind === 'c' ? lc.certs : lc.ratings;
        if (!list || !list[idx]) return;
        list.splice(idx, 1);
        _markDirty(); window._docRender();
    };

    // ── 🆚 [2026-11-13 요청] "VS는 R1,2,3… 차이점이 무엇인지 요약해주는 기능" ──────────
    //   M.C Table 의 VS 는 금액을 리비전마다 나란히 보여준다 — 여기는 텍스트 항목(라벨·인증)이라
    //   "뭐가 늘고 줄고 바뀌었는지"를 직접 짚어 준다. 리비전 데이터는 `_docContainer(id).revisions`
    //   에 그대로 있으므로(화면에 그려진 현재 리비전만 보지 않는다), 보고 있지 않은 리비전끼리도 비교된다.
    var _docRevVsItemKey = function (it) {
        var code = String((it && it.code) || '').trim();
        if (code) return 'c:' + code.toLowerCase();
        var size = String((it && it.size) || '').trim(), pos = String((it && it.position) || '').trim();
        return 's:' + size.toLowerCase() + '|' + pos.toLowerCase();
    };
    window._docRevVsBuildItemRows = function (formId, revs) {
        var container = _docContainer(formId), order = [], byKey = {};
        revs.forEach(function (rev) {
            var d = (container.revisions || {})[rev] || {};
            (d.labelItems || []).forEach(function (it) {
                var key = _docRevVsItemKey(it);
                var entry = byKey[key];
                if (!entry) { entry = { key: key, label: it.code || it.size || '-', byRev: {} }; byKey[key] = entry; order.push(entry); }
                entry.byRev[rev] = { size: it.size || '', code: it.code || '', position: it.position || '', note: it.note || '' };
            });
        });
        return order;
    };
    window._docRevVsBuildCertRows = function (formId, revs, kind) {
        var container = _docContainer(formId), order = [], byKey = {};
        revs.forEach(function (rev) {
            var d = (container.revisions || {})[rev] || {};
            var lc = d.labelCerts || {};
            (lc[kind] || []).forEach(function (r) {
                var name = String(r.name || '').trim();
                if (!name) return;
                var key = name.toLowerCase();
                var entry = byKey[key];
                if (!entry) { entry = { key: key, label: name, byRev: {} }; byKey[key] = entry; order.push(entry); }
                entry.byRev[rev] = (kind === 'certs')
                    ? { check: r.check || '', print: r.print || '', printType: r.printType || '' }
                    : { spec: r.spec || '', print: r.print || '' };
            });
        });
        return order;
    };
    // 📘 [2026-11-19] 모델명세서처럼 labelItems/labelCerts 가 없는(일반 `fields` 만 쓰는)
    //    perRevision 서식도 VS 에서 뭐가 바뀌었는지 보이게 — label-spec 전용으로 박지 않고
    //    이 서식의 `d.fields` 키를 전부 리비전별로 모은다(라벨 목록·인증표는 위 두 함수가
    //    이미 다루므로 겹치지 않는다).
    window._docRevVsBuildFieldRows = function (formId, revs) {
        var container = _docContainer(formId), order = [], byKey = {};
        revs.forEach(function (rev) {
            var d = (container.revisions || {})[rev] || {};
            Object.keys(d.fields || {}).forEach(function (k) {
                var entry = byKey[k];
                if (!entry) {
                    var f = _findField(formId, k);
                    entry = { key: k, label: (f && (f.label || f.key)) || k, byRev: {} };
                    byKey[k] = entry; order.push(entry);
                }
                entry.byRev[rev] = d.fields[k];
            });
        });
        return order;
    };
    var _docRevVsDiffText = function (a, b, fields, labels) {
        var out = [];
        fields.forEach(function (f, i) {
            var av = (a && a[f]) || '', bv = (b && b[f]) || '';
            if (String(av) !== String(bv)) out.push((labels[i] || f) + ' ' + (av || '-') + '→' + (bv || '-'));
        });
        return out;
    };
    /** 리비전이 바로 다음 리비전과 비교해 뭐가 늘고(➕)·줄고(➖)·바뀌었는지(✏️) 한 줄씩. */
    window._docRevVsSummaryLines = function (formId, revs) {
        var itemRows = window._docRevVsBuildItemRows(formId, revs);
        var certRows = window._docRevVsBuildCertRows(formId, revs, 'certs')
            .concat(window._docRevVsBuildCertRows(formId, revs, 'ratings'));
        var fieldRows = window._docRevVsBuildFieldRows(formId, revs);
        var lines = [];
        for (var i = 1; i < revs.length; i++) {
            var prev = revs[i - 1], cur = revs[i];
            var added = [], removed = [], changed = [];
            itemRows.forEach(function (row) {
                var a = row.byRev[prev], b = row.byRev[cur];
                if (!a && b) { added.push(row.label); return; }
                if (a && !b) { removed.push(row.label); return; }
                if (a && b) {
                    var d = _docRevVsDiffText(a, b, ['size', 'position', 'note'],
                        [_t('규격', 'size'), _t('부착위치', 'position'), _t('비고', 'note')]);
                    if (d.length) changed.push(row.label + '(' + d.join(', ') + ')');
                }
            });
            var cAdded = [], cRemoved = [], cChanged = [];
            certRows.forEach(function (row) {
                var a = row.byRev[prev], b = row.byRev[cur];
                if (!a && b) { cAdded.push(row.label); return; }
                if (a && !b) { cRemoved.push(row.label); return; }
                if (a && b) {
                    var isCert = a.check !== undefined;
                    var fs = isCert ? ['check', 'print', 'printType'] : ['spec', 'print'];
                    var ls = isCert ? ['Check', _t('인쇄', 'print'), _t('인쇄구분', 'type')] : [_t('규격값', 'spec'), _t('인쇄', 'print')];
                    var d2 = _docRevVsDiffText(a, b, fs, ls);
                    if (d2.length) cChanged.push(row.label + '(' + d2.join(', ') + ')');
                }
            });
            // 📘 [2026-11-19] 모델명세서처럼 일반 입력칸만 쓰는 서식의 변경 — 있던 값이 없어지거나
            //    새로 생긴 경우도 포함(perRevision 은 새 리비전이 빈 칸으로 시작할 수 있다).
            var fChanged = [];
            fieldRows.forEach(function (row) {
                var a = row.byRev[prev], b = row.byRev[cur];
                if (a === undefined && b === undefined) return;
                if (String(a == null ? '' : a) !== String(b == null ? '' : b)) {
                    fChanged.push(row.label + ' ' + (a || '-') + '→' + (b || '-'));
                }
            });
            var parts = [];
            if (added.length) parts.push('➕ ' + added.length + _t('개 라벨 추가(', ' label(s) added (') + added.join(', ') + ')');
            if (removed.length) parts.push('➖ ' + removed.length + _t('개 라벨 삭제(', ' label(s) removed (') + removed.join(', ') + ')');
            if (changed.length) parts.push('✏️ ' + changed.length + _t('개 라벨 변경: ', ' label(s) changed: ') + changed.join(' · '));
            if (cAdded.length) parts.push('➕ ' + cAdded.length + _t('개 인증/정격 추가(', ' cert(s) added (') + cAdded.join(', ') + ')');
            if (cRemoved.length) parts.push('➖ ' + cRemoved.length + _t('개 인증/정격 삭제(', ' cert(s) removed (') + cRemoved.join(', ') + ')');
            if (cChanged.length) parts.push('✏️ ' + cChanged.length + _t('개 인증/정격 변경: ', ' cert(s) changed: ') + cChanged.join(' · '));
            if (fChanged.length) parts.push('✏️ ' + fChanged.length + _t('개 항목 변경: ', ' field(s) changed: ') + fChanged.join(' · '));
            if (!parts.length) parts.push(_t('차이 없음', 'No changes'));
            lines.push({ from: prev, to: cur, text: parts.join(' · ') });
        }
        return lines;
    };
    window._docRevVsOpen = function (formId) {
        window._docRevVs = { formId: formId };
        _docRevVsRender();
    };
    window._docRevVsClose = function () {
        window._docRevVs = null;
        var ov = document.getElementById('docrevvs-overlay');
        if (ov) ov.style.display = 'none';
    };
    var _docRevVsRender = function () {
        var m = window._docRevVs; if (!m) return;
        var formId = m.formId;
        var revs = window._docRevisions(formId).filter(function (r) { return window._docRevisionHasData(formId, r); });
        if (revs.length < 2) { _toast('⚠️ ' + _t('비교할 리비전이 2개 미만입니다.', 'Fewer than 2 revisions to compare.'), 'error'); window._docRevVsClose(); return; }

        var ov = document.getElementById('docrevvs-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'docrevvs-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9600; pointer-events:none; background:none;';
            ov.innerHTML = '<div id="docrevvs-box" style="pointer-events:all; position:fixed; left:50%; top:5%;'
                + ' transform:translateX(-50%); width:min(920px,95vw); max-height:88vh; display:flex; flex-direction:column;'
                + ' background:#fff; border:1px solid #e3a8a8; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
                + '<div id="docrevvs-head" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
                + ' padding:9px 12px; background:#fdeaea; border-bottom:1px solid #e3a8a8; color:#a83232; font-weight:bold;'
                + ' font-size:13px; cursor:grab;"><span id="docrevvs-title"></span>'
                + '<button onclick="window._docRevVsClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
                + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
                + '<div id="docrevvs-body" style="flex:1; min-height:0; overflow:auto; padding:14px;"></div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('docrevvs-box', 'docrevvs-head'); } catch (e) { /* 〃 */ } }
            if (window._bindClickToFront) { try { window._bindClickToFront('docrevvs-overlay'); } catch (e) { /* 〃 */ } }
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) { try { window.bringModalToFront('docrevvs-overlay'); } catch (e) { /* 〃 */ } }
        var titleEl = document.getElementById('docrevvs-title');
        if (titleEl) titleEl.textContent = '🆚 ' + _t('리비전 비교 — ', 'Compare revisions — ') + revs.join(' / ');

        var lines = window._docRevVsSummaryLines(formId, revs);
        var h = '<div style="margin-bottom:12px;">'
            + '<div style="font-weight:bold; font-size:12.5px; margin-bottom:6px; color:#495057;">'
            + _esc(_t('무엇이 달라졌나', 'What changed')) + '</div>'
            + '<ul style="margin:0; padding-left:18px; font-size:12px; line-height:1.7;">';
        lines.forEach(function (l) { h += '<li><b>' + _esc(l.from) + ' → ' + _esc(l.to) + '</b>: ' + _esc(l.text) + '</li>'; });
        h += '</ul></div>';

        var itemRows = window._docRevVsBuildItemRows(formId, revs);
        h += '<div style="font-weight:bold; font-size:12.5px; margin:14px 0 6px; color:#495057;">'
            + _esc(_t('라벨 목록', 'Labels')) + '</div>'
            + '<table class="doc-t" style="width:100%; table-layout:fixed;"><tr><th style="width:18%;">'
            + _esc(_t('코드/규격', 'Code/size')) + '</th>' + revs.map(function (r) { return '<th>' + _esc(r) + '</th>'; }).join('') + '</tr>';
        if (!itemRows.length) {
            h += '<tr><td colspan="' + (revs.length + 1) + '" style="color:#868e96;">' + _esc(_t('라벨이 없습니다.', 'No labels.')) + '</td></tr>';
        }
        itemRows.forEach(function (row) {
            h += '<tr><td class="doc-lab">' + _esc(row.label) + '</td>';
            var base = null;
            revs.forEach(function (rev) {
                var v = row.byRev[rev];
                if (v && !base) base = v;
                var txt = v ? [v.size, v.position].filter(Boolean).join(' / ') + (v.note ? (' · ' + v.note) : '') : '—';
                var changed = !!(v && base && (v.size !== base.size || v.position !== base.position || v.note !== base.note));
                var bg = !v ? '#f1f3f5' : (changed ? '#fff3cd' : '#fff'), fg = !v ? '#adb5bd' : '#212529';
                h += '<td style="background:' + bg + '; color:' + fg + '; font-size:11.5px;">' + _esc(txt) + '</td>';
            });
            h += '</tr>';
        });
        h += '</table>';

        ['certs', 'ratings'].forEach(function (kind) {
            var rows = window._docRevVsBuildCertRows(formId, revs, kind);
            if (!rows.length) return;
            h += '<div style="font-weight:bold; font-size:12.5px; margin:14px 0 6px; color:#495057;">'
                + _esc(kind === 'certs' ? _t('인증 항목', 'Certifications') : _t('정격 표시', 'Rating spec')) + '</div>'
                + '<table class="doc-t" style="width:100%; table-layout:fixed;"><tr><th style="width:18%;">'
                + _esc(_t('항목', 'Item')) + '</th>' + revs.map(function (r) { return '<th>' + _esc(r) + '</th>'; }).join('') + '</tr>';
            rows.forEach(function (row) {
                h += '<tr><td class="doc-lab">' + _esc(row.label) + '</td>';
                var base = null;
                revs.forEach(function (rev) {
                    var v = row.byRev[rev];
                    if (v && !base) base = v;
                    var txt = !v ? '—' : (kind === 'certs'
                        ? ((v.check === 'O' ? 'O' : 'X') + (v.printType ? (' · ' + v.printType) : ''))
                        : (v.spec || '-'));
                    var changed = !!(v && base && (kind === 'certs'
                        ? (v.check !== base.check || v.printType !== base.printType) : (v.spec !== base.spec)));
                    var bg = !v ? '#f1f3f5' : (changed ? '#fff3cd' : '#fff'), fg = !v ? '#adb5bd' : '#212529';
                    h += '<td style="background:' + bg + '; color:' + fg + '; font-size:11.5px;">' + _esc(txt) + '</td>';
                });
                h += '</tr>';
            });
            h += '</table>';
        });

        document.getElementById('docrevvs-body').innerHTML = h;
    };
    // 🖼 [2026-11-12 2차] 라벨 도안 **공용 라이브러리** — 라벨품목코드(6자리)가 주인이지
    //    프로젝트가 주인이 아니다(사용자 지적: "공통문서라서 프로젝트로 가면 안 될 것 같다").
    //    같은 코드를 다른 프로젝트도 쓸 수 있어서, PARTS/PANEL 과 같은 성격의 **공용 폴더**
    //    (`라벨도안/<코드>.<ext>`, 코드당 파일 하나)에 둔다. `DOCUMENT/<프로젝트>/...` 가 아니다.
    //    한 번 찾아 저장하면 그 뒤로는 **같은 코드면 재검색 없이 바로 보인다**.
    var _LABEL_ART_FOLDER = '라벨도안';
    window._docLabelArtIndex = window._docLabelArtIndex === undefined ? null : window._docLabelArtIndex;
    window._docLabelArtLoading = false;
    window._docLabelArtLoadFailedAt = 0;   // ⚠️ 아래 설명 — 실패 뒤 재시도 쿨다운(5초)
    // ⚠️⚠️ [2026-11-13, 사용자 신고 "크기변경/회전/배경삭제 결과가 실시간으로 안 보인다"] 파일명이
    //    그대로라(`<코드>.png`, 덮어쓰기) 브라우저가 **옛 캐시 그림**을 계속 보여줬다 — 업로드는
    //    성공했지만 화면만 안 바뀌었다. 덮어쓸 때마다 올리는 버전 번호를 쿼리에 실어 매번 다른
    //    주소로 만든다(코드 하나에 번호 하나 — 모달·표 썸네일 둘 다 이 번호를 같이 쓴다).
    window._docLabelArtVer = window._docLabelArtVer || {};
    var _docLabelBumpVer = function (code) {
        window._docLabelArtVer[code] = (window._docLabelArtVer[code] || 0) + 1;
        if (window._docLabelThumbSnapCache) delete window._docLabelThumbSnapCache[code];   // 도안 파일 자체가 바뀌었다 — 썸네일도 다시 굽는다
    };
    var _docLabelArtSrc = function (code, artFile) {
        return BACKEND + '/doc/get?folder=' + encodeURIComponent(_LABEL_ART_FOLDER) + '&name=' + encodeURIComponent(artFile)
            + '&_v=' + (window._docLabelArtVer[code] || 0);
    };
    // 📏 [2026-11-13, 사용자 요청] 표 썸네일도 끌어서 크기를 조절할 수 있다 — 모달의 `size`(큰 보기)
    //    와는 **다른 칸**(`thumbSize`)에 저장한다(표는 늘 작게·모달은 늘 크게 보여야 하는 11차 결정과
    //    충돌하지 않게). 끌 때 비율을 지킬지는 전역 체크(`_docLabelAspectLock`) 하나로 모달·표 둘 다 같이 쓴다.
    window._docLabelThumbSizeCache = window._docLabelThumbSizeCache || {};   // code -> {w,h} | null
    window._docLabelAspectLock = window._docLabelAspectLock !== false;       // 기본 켬
    // 🖼️ [2026-12-03] 표 썸네일용 평평한 스냅샷 그림 캐시 — code -> dataURL(완성) | 'pending'(굽는 중) | null(실패).
    //    `_docLabelThumbSnapEnsure`(아래 `_docLabelArtSnapshotPng` 근처)가 채운다.
    window._docLabelThumbSnapCache = window._docLabelThumbSnapCache || {};
    // 🗑️ [2026-11-13, 사용자 결정] "기재내용 기능은 필요없으니 삭제" — Part No 등 고정 항목표
    //    기능을 뺐다(도안 위 "표시"(드래그 핀)로 실제로 쓰고 있어 중복이었다). 예전에 저장된
    //    `it.fields`/`it.fieldsCustom` 값은 건드리지 않는다(화면에서만 빠진다).
    // 🗂️ [2026-11-13, 사용자 요청] "직접 만들어서 라벨 도안을 올리면 코드매칭해서 올리고, 다른
    //    사용자/프로젝트에서 그 코드로 조회하면 등록된 여러개 중 선택해서 쓸 수 있게 해줘" — 한
    //    코드에 파일 하나(덮어쓰기)였던 걸 **코드당 여러 개**로 바꾼다. 파일명은 접미사로 가른다:
    //    `<코드>.<ext>`(옛 단일 파일, 그대로 둠) 또는 `<코드>__<uid>.<ext>`(새로 등록하는 것들,
    //    덮어쓰지 않고 나란히 쌓인다). `_docLabelArtIndex[code]`는 **기본 표시용 한 장**(가장 최근
    //    등록분)을 그대로 돌려줘 기존 호출부 수십 곳이 안 바뀌어도 되고, `_docLabelArtGroups[code]`
    //    가 그 코드에 등록된 **전체 목록**(최신순)을 따로 들고 있어 2개 이상일 때만 고르기 UI를 띄운다.
    window._docLabelArtGroups = window._docLabelArtGroups || {};   // code -> [{name, mtime}] (최신순)
    window._docLabelArtLoad = async function () {
        if (window._docLabelArtLoading) return;
        window._docLabelArtLoading = true;
        var idx = {}, groups = {};
        try {
            var r = await fetch(BACKEND + '/doc/list?folder=' + encodeURIComponent(_LABEL_ART_FOLDER));
            var j = await r.json();
            if (j && j.ok) {
                (j.files || []).forEach(function (f) {
                    if (/\.notes\.json$/i.test(f.name)) return;   // 표시·박스 등 사이드카는 그림이 아니다
                    var base = f.name.replace(/\.[^.]+$/, '');
                    var codeKey = base.split('__')[0];
                    groups[codeKey] = groups[codeKey] || [];
                    groups[codeKey].push({ name: f.name, mtime: f.mtime || '' });
                });
                Object.keys(groups).forEach(function (code) {
                    groups[code].sort(function (a, b) { return a.mtime < b.mtime ? 1 : (a.mtime > b.mtime ? -1 : 0); });
                    idx[code] = groups[code][0].name;
                });
            }
            window._docLabelArtIndex = idx;      // 폴더가 아직 없거나 비었어도 {} 로 — 다시 재시도만 안 하면 된다
            window._docLabelArtGroups = groups;
        } catch (e) {
            // ⚠️⚠️ [2026-11-12 11차 실측] 백엔드가 안 닿으면(CORS·연결 거부) 실패마다 `_docRender()`
            //    를 부르고, 그 렌더는 `_docLabelArtIndex===null` 을 보고 **바로** 이 함수를 또
            //    부른다 — 백엔드가 계속 안 닿는 동안 **무한 루프로 네트워크를 두드렸다**(실측:
            //    렌더-재시도가 쉴 새 없이 수백 번). 실패 시각을 적어 두고 render-gate 가 5초
            //    쿨다운을 지키게 한다(SAP·그룹웨어 로그인과 같은 "실패 후 바로 재시도 금지" 결).
            window._docLabelArtIndex = null;     // 네트워크 문제는 쿨다운 지난 뒤 다시 시도
            window._docLabelArtLoadFailedAt = Date.now();
        }
        window._docLabelArtLoading = false;
        window._docRender();
    };
    // 📍 [2026-11-12 3차] 라벨 도안 위 표시(원본의 빨간 화살표+텍스트와 같은 뜻, 예:
    //    "REV 정보는 영업 P/O 정보와 반드시 일치해야 함") — 도안 이미지처럼 **코드가 주인**이다
    //    (그 도안의 어느 지점을 가리키는 내용이라 어느 프로젝트에서 봐도 같아야 한다). 그래서
    //    이미지와 같은 공용 폴더에 **사이드카**(`<코드>.notes.json`)로 둔다. 화살표 대신 번호
    //    매긴 동그라미(①②…) + 아래 번호 목록 — 선을 자동으로 그려 붙이는 것보다 단순하고
    //    인쇄에도 그대로 나온다.
    window._docLabelNotesCache = window._docLabelNotesCache || {};     // code -> [{x,y,text}] (0~1 비율)
    window._docLabelSizeCache = window._docLabelSizeCache || {};       // code -> {w,h}(px) | null(기본 크기)
    window._docLabelNotePlacing = window._docLabelNotePlacing || null; // 지금 "표시 추가" 대기 중인 code
    // 🔤 [2026-11-13, 사용자 요청] "번호만 찍혀 있고 내용은 아래 목록에만" → 도안 위에 **실제 표시
    //    내용**을 바로 보여준다 + 글자 크기를 사람이 조절 + **이미지 크기와 연동**(도안을 늘리면
    //    글자도 같이 커진다). 절대 px 를 저장하면 이미지를 늘릴 때마다 다시 맞춰야 하므로,
    //    저장은 **배율**(`fontScale`, 기본 1)만 두고 실제 px 는 "이미지 폭 × 비율 × 배율"로
    //    매번 계산한다(이미지 폭 하나만 바뀌면 전부 같이 바뀌게).
    window._docLabelNoteFontScale = window._docLabelNoteFontScale || {};   // code -> number(배율) | undefined(기본 1)
    // 🏷 [2026-11-13, 사용자 요청] 인증마크(UL·CE·CB·FCC) 도장 — 표시(notes)와 같은 사이드카에
    //    `marks:[{key,x,y,wem}]` 로 같이 저장한다(**코드가 주인** — 도안·표시와 같은 이유, 실제
    //    물리 라벨도 그 자리에 마크가 찍혀 있다). ⚠️ "많지 않으니 UL CE CB FCC 정도만" — 종류를
    //    늘리고 싶으면 이 카탈로그 한 줄만 추가(코드에 if 분기 없음).
    //    ⚠️ [2026-11-13, 사용자 정정] CB 는 **별도 도형 마크가 없다**(CB Scheme 은 인증서 체계라
    //    UL·CE·FCC 처럼 찍는 로고가 없음) — `noImage:true` 로 두면 이미지 대신 글자 배지로 찍는다.
    //    🖼 [2026-11-13 2차] UL·CE·FCC 그림은 **앱 번들 자산**(`assets/certmarks/<KEY>.png`, 투명
    //    배경 검정 라인아트)이다 — NAS 가 아니다: 이 세 마크는 코드처럼 라벨마다 다른 그림이 아니라
    //    **앱 어디서든 항상 같은** 고정 아이콘이라, 로고(`assets/kortek-logo.png`)와 같은 성격으로
    //    저장소에 같이 둔다(NAS 안 거치면 백엔드 없이도 바로 뜬다). `w`/`h` 는 원본 비율 유지용.
    //    ⚠️⚠️ [2026-11-13, 사용자 요청] "추가로 넣는 인증마크는 TXT 색상과 같은 색상으로 — 기존
    //    도안에 있는 마크와 구별" — CSS `mask-image` 로 검정 라인아트를 표시(TXT)와 같은 빨강으로
    //    덧칠한다. 원본 도안에 이미 박혀 있는 CE·FCC 마크(이미지 자체의 일부)는 그대로 검정이라
    //    한눈에 "내가 새로 추가한 것"과 "원래 있던 것"이 구별된다.
    // ⚠️⚠️ [2026-11-13, 사용자 신고 "FCC 마크는 비율이 안맞음"] w/h는 **지금 실제 파일의 픽셀
    //    크기**와 반드시 같아야 한다 — CSS `aspect-ratio`가 여기 값으로 박스를 잡고 그 안에
    //    이미지를 채우므로, 파일을 다시 구워 비율이 바뀌었는데 이 숫자를 안 고치면 **눌리거나
    //    늘어나 보인다**(실측: 347x244로 다시 구운 뒤에도 348x522가 남아 있어 세로로 짜부라짐).
    //    PNG 다시 구울 때마다 같이 맞출 것.
    // ⚠️⚠️ [2026-11-19, 사용자 신고 "이미지는 미적용되었음"] `assets/certmarks/*.png` 를 다시
    //    구워도 `<img src="...png">` 에 쿼리스트링이 없어 브라우저·GitHub Pages CDN 캐시가
    //    옛 파일을 계속 물고 있었다 — 색을 또 바꿀 때마다 이 번호를 올릴 것(파일 내용이 아니라
    //    **이 번호**가 새 URL 을 만들어야 캐시를 비켜간다).
    // 🏷 [2026-12-03, 사용자 요청 "인증마크도 보색 적용해줘"] 50% 그레이(#808080) → `doc-hist-now`
    //    와 같은 보색(기본 teal 이면 #800d00) — `tools/recolor-certmarks.py "#800d00"` 로
    //    PNG 를 다시 구움(이 자산은 CSS 변수가 아니라 **파일 RGB 자체**가 색이라, 테마를 바꾸면
    //    이 스크립트를 다시 돌려야 한다 — 글자 배지(CB)·✕삭제 배지는 CSS 변수라 테마를 따라간다).
    var CERT_MARK_ASSET_VER = 5;
    var CERT_MARK_CATALOG = [
        { key: 'UL', label: 'UL', w: 256, h: 105 },
        { key: 'CE', label: 'CE', w: 433, h: 429 },
        { key: 'CB', label: 'CB', noImage: true },
        { key: 'FCC', label: 'FCC', w: 347, h: 244 },
        // ⚡ [2026-11-13, 사용자 요청] "DC/AC 기호를 작은 그림으로" — 글자(유니코드 한 글자)로는
        //    막대+점선/막대+물결 모양을 정확히 못 그려서(폰트마다 다르게 보임) 캔버스로 직접
        //    그려 구운 그림. IEC 표준 모양(막대 하나 + 그 아래 점선 셋/물결)과 같은 비율.
        { key: 'DC', label: 'DC', w: 210, h: 78 },
        { key: 'AC', label: 'AC', w: 210, h: 94 },
        // 〜 [2026-12-04, 사용자 요청 "인증마크 추가에 세로 방향 물결 이미지 추가해줘" → 2차
        //    "물결 특수 문자처럼 1번만 반복하는 그림으로, 파형 높이도 너무 높아 말그대로 물결
        //    ~ 표시" → 3차 "선 굵기 2배로"] 세로로 긴 라벨 칸에 끼워 넣을 수 있는 **세로
        //    방향** 물결선(위 AC 는 가로) — 한 번만 굽는 완만한 곡선(사인파 1주기, `~` 글자
        //    그대로), 처음엔 3주기에 진폭도 커서 지그재그로 보였다. 다른 마크와 같이 투명
        //    배경 + 검정 선(알파만 모양, RGB는 `_docLabelMarksApply`가 매번 지금 보색으로
        //    다시 칠한다).
        { key: 'WAVEV', label: '〜', w: 90, h: 120 }
    ];
    window._docLabelMarksCache = window._docLabelMarksCache || {};   // code -> [{key,x,y,wem}]
    // ⬜ [2026-11-13, 사용자 요청] "도안 위에 도표를 그려 넣고 싶은데" — 빈 네모 칸을 여러 개 올려
    //    가로/세로 칸 구분선처럼 쓸 수 있게 한다(표/마크와 같은 사이드카에 `boxes:[{x,y,wem,hem}]`).
    //    ⚠️ [2026-11-13, 사용자 요청] "기본적으로 박스는 모두 모서리 R 값 적용" — 둥근 모서리가 기본.
    window._docLabelBoxesCache = window._docLabelBoxesCache || {};   // code -> [{x,y,wem,hem}]
    // 📏 [2026-11-13, 사용자 요청] "1줄 크기로 박스 줄여주고" — 기본 높이를 4em(여러 줄)에서
    //    1.3em(한 줄+여백)으로. 이미 찍어 둔 박스는 그대로 두고(옛 데이터는 안 건드림), 새로
    //    추가하는 박스부터 적용된다 — 기존 박스는 모서리 손잡이로 직접 줄이면 된다.
    window._docLabelBoxAdd = function (code) {
        window._docLabelUndoPush(code);
        var list = window._docLabelBoxesCache[code] = window._docLabelBoxesCache[code] || [];
        var n = list.length;
        list.push({ x: Math.min(0.85, 0.2 + (n % 3) * 0.12), y: Math.min(0.85, 0.2 + Math.floor(n / 3) * 0.12), wem: 10, hem: 1.3 });
        _docLabelRefresh();
        window._docLabelNotesSave(code);
    };
    window._docLabelBoxDel = async function (code, idx) {
        var list = window._docLabelBoxesCache[code] || [];
        if (!list[idx]) return;
        if (!confirm(_t('이 박스를 지웁니다.', 'Delete this box?'))) return;
        window._docLabelUndoPush(code);
        list.splice(idx, 1);
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    // ⚠️⚠️ [2026-11-13, 사용자 신고 "박스 그리면 박스가 제일 위로 올라와서 다른것들은 손을 댈 수가
    //    없음"] 이제 `handle`(위 테두리 가는 띠)만 받는다 — wrap 전체가 아니다. wrap 몸통은
    //    `pointer-events:none` 이라 안에 있는 표시·마크를 클릭할 수 있고, 박스를 옮기려면 그
    //    가는 띠만 잡으면 된다(끝쪽 손잡이·✕ 는 따로 pointer-events:auto).
    window._docLabelBoxDragWire = function (handle, img, code, idx, wrap) {
        // 🖱️🫳 [2026-12-03] note 와 같은 "잡은 지점의 차이를 기억해 델타만 더하기"로 — 절대
        //    좌표로 바로 옮기면 띠를 중앙이 아닌 자리에서 잡았을 때 튄다.
        var moved = false, startClientX, startClientY, startX, startY;
        var onMove = function (ev) {
            moved = true;
            var r = img.getBoundingClientRect();
            var x = Math.min(1, Math.max(0, startX + (ev.clientX - startClientX) / r.width));
            var y = Math.min(1, Math.max(0, startY + (ev.clientY - startClientY) / r.height));
            wrap.style.left = (x * 100) + '%'; wrap.style.top = (y * 100) + '%';
            var list = window._docLabelBoxesCache[code] || [];
            if (list[idx]) { list[idx].x = x; list[idx].y = y; }
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) window._docLabelNotesSave(code);
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            window._docLabelUndoPush(code);
            // 🔲 [2026-11-18 2차, 사용자 요청] 박스도 같은 선택 표시 — 끄는 띠를 누르는 순간
            //    "지금 조절 대상"으로 기억한다.
            window._docLabelClearOtherActive('box');
            window._docLabelActiveBox = { code: code, idx: idx };
            window._docLabelMarkerSyncSelection();
            moved = false;
            startClientX = ev.clientX; startClientY = ev.clientY;
            var list = window._docLabelBoxesCache[code] || [];
            startX = (list[idx] && typeof list[idx].x === 'number') ? list[idx].x : (parseFloat(wrap.style.left) || 0) / 100;
            startY = (list[idx] && typeof list[idx].y === 'number') ? list[idx].y : (parseFloat(wrap.style.top) || 0) / 100;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 📏 박스는 마크(너비만)와 달리 **가로·세로 둘 다** 조절한다 — 표 칸 크기를 자유롭게 맞추려면 필수.
    window._docLabelBoxResizeWire = function (handle, wrap, code, idx) {
        var startX, startY, startW, startH, fontPx, moved = false;
        var onMove = function (ev) {
            moved = true;
            var w = Math.max(fontPx * 1.5, startW + (ev.clientX - startX));
            var h = Math.max(fontPx * 1, startH + (ev.clientY - startY));
            wrap.style.width = w + 'px'; wrap.style.height = h + 'px';
            var list = window._docLabelBoxesCache[code] || [];
            if (list[idx]) { list[idx].wem = Math.round((w / fontPx) * 100) / 100; list[idx].hem = Math.round((h / fontPx) * 100) / 100; }
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            // 🔁📐 [2026-12-04, 사용자 신고 "도안을 늘리고 줄이면 비율에 맞추어 자동 변경되어야
            //    하는데 그렇지 않음"] 끄는 동안 `wrap.style.width/height` 를 **고정 px** 로 바꿔
            //    둔 채 끝나서, 그 뒤 도안 전체를 늘려도(`_docLabelNotesApplyFont` 는 font-size 만
            //    바꾼다) 이 칸은 안 따라왔다 — 저장된 em(`wem`/`hem`) 값으로 다시 그려서 em 기반
            //    스타일로 되돌린다(그래야 font-size 가 바뀔 때 같이 커지고 작아진다).
            if (moved) { _docLabelRefresh(); window._docLabelNotesSave(code); }
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            startX = ev.clientX; startY = ev.clientY;
            var r = wrap.getBoundingClientRect();
            startW = r.width; startH = r.height;
            fontPx = parseFloat(getComputedStyle(wrap).fontSize) || 16;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // ⬜ [2026-11-13, 사용자 요청] 박스 HTML — 테두리만 있는 빈 네모(표의 칸 구분선 용도).
    //    ⚠️⚠️ "박스가 제일 위로 올라와서 다른 것들을 손댈 수 없음" — 몸통은 `pointer-events:none`
    //    이라 클릭이 그대로 통과해 안의 표시·마크를 집을 수 있다. 옮기려면 **위 테두리 가는 띠**
    //    (`data-box-drag`)만, 크기는 모서리 손잡이만, 지우기는 ✕ 만 — 이 셋만 클릭을 받는다.
    //    ⚠️ "박스 색상은 TXT 와 같은 색상으로" — 표시(notes)와 같은 색(#808080, 50% 그레이)으로
    //    통일(2026-11-19 이전엔 빨강 #e03131/#b1432f 계열이었다 — "글자가 겹쳐서 가려지지
    //    않도록" 요청으로 전부 그레이로 교체).
    //    ⚠️ z-index 를 표시·마크(1)보다 낮게(0) 둬서 시각적으로도 **뒤에 깔린다**(표 밑그림처럼).
    var _docLabelBoxMarkersHtml = function (boxes, draggable, code) {
        // 🔲 [2026-11-18 2차] 선택된 박스엔 바깥쪽에 초록 점선 외곽선을 하나 더 두른다(박스
        //    자신의 빨간 테두리·모서리 R값은 그대로 — `outline` 은 별개 레이어라 안 건드린다).
        var activeBox = window._docLabelActiveBox;
        return (boxes || []).map(function (b, bi) {
            var isSel = draggable && activeBox && activeBox.code === code && activeBox.idx === bi;
            var wrapStyle = 'position:absolute; left:' + (b.x * 100) + '%; top:' + (b.y * 100) + '%;'
                + ' width:' + (b.wem || 10) + 'em; height:' + (b.hem || 1.3) + 'em;'
                // 🔵 [2026-11-13, 사용자 요청] "박스 모서리 R값 적용해줘" — 0.3em → 0.5em(더 뚜렷하게).
                // 🏷 [2026-12-03 3차, 사용자 요청 "또 놓치는거 있으면 알려주고"] 박스 테두리도
                //    회색(#808080) → 보색(`--doc-label-mark`) — 표시·인증마크와 같은 CSS 라
                //    이미지 재굽기 없이 바로 라이브 테마를 따라간다.
                + ' border:2px solid var(--doc-label-mark,#800d00); border-radius:0.5em; background:transparent; z-index:0; pointer-events:none;'
                + (isSel ? ' outline:2px dashed #2f9e44; outline-offset:2px;' : '');
            return '<span data-box-wrap data-box-idx="' + bi + '" style="' + wrapStyle + '">'
                + (draggable ? '<span data-box-drag title="' + _esc(_t('끌어서 옮기기', 'drag to move')) + '"'
                  + ' style="position:absolute; left:-2px; right:-2px; top:-2px; height:10px; cursor:grab; pointer-events:auto;"></span>'
                  // 🧹 [2026-11-19, 사용자 요청] "크기 조정용 모서리 사각형 표시 삭제해줘(모두)" —
                  //    보이는 사각형만 없앤다(표시·마크 손잡이와 같은 방식) — 잡는 영역(끌 수 있는
                  //    1em 범위) 자체는 그대로 투명하게 남겨 끌기는 그대로 된다.
                  + '<span data-box-resize title="' + _esc(_t('끌어서 크기 조절', 'drag to resize')) + '"'
                  + ' style="position:absolute; right:-0.5em; bottom:-0.5em; width:1em; height:1em;'
                  + ' background:transparent; cursor:nwse-resize; z-index:2; pointer-events:auto;"></span>'
                  + '<a href="#" onclick="window._docLabelBoxDel(\'' + _esc(code) + '\',' + bi + ');return false;"'
                  + ' style="position:absolute; left:-0.6em; top:-0.6em; width:1em; height:1em; line-height:1em; text-align:center;'
                  + ' background:var(--doc-label-mark,#800d00); color:#fff; border-radius:50%; font-size:0.7em; font-weight:bold; text-decoration:none;'
                  + ' box-shadow:0 0 0 1px #fff; pointer-events:auto; z-index:2;">✕</a>' : '')
                + '</span>';
        }).join('');
    };
    // 🔲▮▮ [2026-11-13, 사용자 요청] "바코드 QR 은 어떻게 추가해?" — 코드/박스/직선과 같은 틀의
    //    또 다른 오버레이. 값은 **직접 입력**(prompt, 표시 추가와 같은 UX) — 라벨품목코드 자동
    //    연동은 지금 범위 밖(사용자 선택: "직접 입력"). QR 은 `qrcodejs`(canvas), 바코드는
    //    `JsBarcode`(svg) — 둘 다 <head> CDN. 그림 자체는 **렌더 직후 JS 에서 그린다**(직선과
    //    같은 이유 — 라이브러리 호출은 문자열로 미리 못 쓴다), 그래서 `_docLabelCodesApply` 가
    //    직선의 `_docLabelLinesApply` 와 같은 6곳에서 같이 불린다.
    window._docLabelCodesCache = window._docLabelCodesCache || {};   // code -> [{kind:'qr'|'barcode', value, x, y, wem, hem}]
    // 🔖🔖 [2026-12-03, 사용자 요청 "QR 바코드 표시는 인치두자리/모델구분 앞자리 하나/년월4자리/
    //    베트남이면 V/씨리얼 5자리" → 2차 "/ 삭제해주고 베트남인데 V가 없음 / 씨리얼은 12345로"]
    //    앱이 이미 아는 조각(인치·모델구분·오늘 년월·생산국)은 미리 채우고, **씨리얼만** 사람이
    //    실제 번호로 고쳐 쓴다(제작마다 다른 고유번호라 앱이 모른다 — DATE CODE 와 달리 날짜로
    //    유도할 수 없다, 기본값 12345). 모르는 조각은 빈 채로 생략한다(지어내지 않는다). 조각
    //    사이 구분자는 없음(2차 요청 — 전부 그대로 이어 붙인다).
    //    인치 2자리는 정수부만(4.3"→04 · 32"→32), 모델구분은 M.C/BOM/Customer SPEC 과 같은
    //    제품구분자(`window.mcActiveUnit`, MVD→M)의 첫 글자.
    //    ⚠️⚠️ 생산국은 **라벨사양서 칸(제조지)에 사람이 직접 고른 값이 있으면 그걸 먼저** 본다
    //    (`_labelQuickFields`의 `d.fields[key] || _autoOf(...)` 와 같은 우선순위) — Project
    //    list 자동값(`pl:factory`)만 보면, 사람이 라벨 칸에서 Vietnam 을 **직접 골라 둬도**
    //    Project list 쪽이 비어 있거나 Korea 면 V 가 안 붙는 조용한 불일치가 났다.
    var _docLabelSerialAuto = function () {
        var ctx = _ctx();
        var inchN = parseFloat((ctx.meta && ctx.meta.인치) || '');
        var inch2 = isNaN(inchN) ? '' : ((Math.floor(inchN) < 10 ? '0' : '') + Math.floor(inchN));
        var modelLetter = String(window.mcActiveUnit || '').trim().charAt(0).toUpperCase();
        var today = new Date(), mo = today.getMonth() + 1;
        var ym4 = String(today.getFullYear()).slice(-2) + (mo < 10 ? '0' : '') + mo;
        var formId = (window._docState && window._docState.formId) || 'label-spec';
        var fd = _docData(formId).fields || {};
        var origin = (fd['제조지'] != null && String(fd['제조지']).trim())
            || String((_autoOf(ctx, 'pl:factory') || {}).v || '');
        var originLetter = /vietnam|베트남/i.test(origin) ? 'V' : '';
        var parts = [inch2, modelLetter, ym4];
        if (originLetter) parts.push(originLetter);
        parts.push('12345');   // 씨리얼 5자리 — 여기만 실제 번호로 고쳐 적는다
        return parts.filter(function (p) { return p !== ''; }).join('');
    };
    window._docLabelCodeAdd = function (code, kind) {
        var value = prompt(kind === 'qr' ? _t('QR 코드에 넣을 값을 입력하세요(끝 5자리는 실제 시리얼로 고쳐 주세요).', 'Enter the value to encode as a QR code (edit the last 5 digits to the real serial).')
                                          : _t('바코드에 넣을 값을 입력하세요(끝 5자리는 실제 시리얼로 고쳐 주세요).', 'Enter the value to encode as a barcode (edit the last 5 digits to the real serial).'),
                            _docLabelSerialAuto());
        value = value && value.trim();
        if (!value) return;
        window._docLabelUndoPush(code);
        var list = window._docLabelCodesCache[code] = window._docLabelCodesCache[code] || [];
        list.push({ kind: kind, value: value, x: 0.5, y: 0.5, wem: kind === 'qr' ? 6 : 10, hem: kind === 'qr' ? 6 : 3.5 });
        _docLabelRefresh();
        window._docLabelNotesSave(code);
    };
    window._docLabelCodeEdit = async function (code, idx) {
        var list = window._docLabelCodesCache[code] || [];
        var it = list[idx]; if (!it) return;
        var shownV = it.manual ? String(it.value || '') : window._docLabelValSwap(it.value);
        var value = prompt(_t('값을 고치세요.', 'Edit the value.'), shownV);
        if (value == null) return;   // 취소
        value = value.trim();
        if (!value || value === String(shownV).trim()) return;   // 보이는 그대로면 고친 게 아니다
        window._docLabelUndoPush(code);
        it.value = value;
        it.manual = true;   // 🔁 사람이 고친 값은 더는 자동으로 안 바꾼다
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    window._docLabelCodeDel = async function (code, idx) {
        var list = window._docLabelCodesCache[code] || [];
        if (!list[idx]) return;
        if (!confirm(_t('이 코드를 지웁니다.', 'Delete this code?'))) return;
        window._docLabelUndoPush(code);
        list.splice(idx, 1);
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    // 🖐 끌기 — 박스의 `_docLabelBoxDragWire` 와 같은 틀(위 테두리 가는 띠만 받는다).
    // 🖱️ [2026-11-13, 사용자 신고 "이동하려고 마우스로 잡는데 잘 안잡힘"] 처음엔 박스처럼
    //    얇은 위쪽 띠(`data-code-drag`, 10px)만 손잡이였다 — QR·바코드는 안에 다른 표시·마크를
    //    겹쳐 둘 일이 없으니(박스와 다름) 몸통 전체를 끌 수 있게 **wrap 자신**을 손잡이로 쓴다.
    //    단 크기조절 손잡이·✏️·✕ 위에서 누른 건 그쪽이 먼저 처리하게 건너뛴다.
    window._docLabelCodeDragWire = function (wrap, img, code, idx) {
        // 🖱️🫳 [2026-12-03] note 와 같은 델타 드래그로 — 끄는 중 첫 이동에서 안 튄다.
        var moved = false, startClientX, startClientY, startX, startY;
        var onMove = function (ev) {
            moved = true;
            var r = img.getBoundingClientRect();
            var x = Math.min(1, Math.max(0, startX + (ev.clientX - startClientX) / r.width));
            var y = Math.min(1, Math.max(0, startY + (ev.clientY - startClientY) / r.height));
            wrap.style.left = (x * 100) + '%'; wrap.style.top = (y * 100) + '%';
            var list = window._docLabelCodesCache[code] || [];
            if (list[idx]) { list[idx].x = x; list[idx].y = y; }
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) window._docLabelNotesSave(code);
        };
        wrap.onmousedown = function (ev) {
            if (ev.target && ev.target.closest && ev.target.closest('[data-code-resize], a')) return;
            ev.preventDefault(); ev.stopPropagation();
            window._docLabelUndoPush(code);
            // 🔲 [2026-11-18 2차, 사용자 요청] "바코드 또는 이미지 모두 기능 적용" — QR·바코드도
            //    누르면(끌지 않아도) 선택 표시가 켜진다.
            window._docLabelClearOtherActive('code');
            window._docLabelActiveCode = { code: code, idx: idx };
            window._docLabelMarkerSyncSelection();
            moved = false;
            startClientX = ev.clientX; startClientY = ev.clientY;
            var list = window._docLabelCodesCache[code] || [];
            startX = (list[idx] && typeof list[idx].x === 'number') ? list[idx].x : (parseFloat(wrap.style.left) || 0) / 100;
            startY = (list[idx] && typeof list[idx].y === 'number') ? list[idx].y : (parseFloat(wrap.style.top) || 0) / 100;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 📏 크기조절 — 박스의 `_docLabelBoxResizeWire` 와 같은 틀. QR 은 정사각형을 유지한다
    //    (가로만 보고 세로를 맞춘다 — 비뚤어진 QR 은 못 읽는 경우가 있어서 항상 고정).
    window._docLabelCodeResizeWire = function (handle, wrap, code, idx) {
        var startX, startY, startW, startH, fontPx, moved = false;
        // ⚠️⚠️ [2026-11-19, 사용자 신고 "QR 이미지 크기 변경이 안됨"] 이 함수는 wrap 의 CSS
        //    width/height 만 바꿨다 — 그 안의 실제 QR 그림(`data-code-canvas`, QRCode.js 가 그
        //    순간 **고정 픽셀**로 그려 넣는 canvas/table)은 CSS 크기와 무관하게 그대로 남아서,
        //    테두리만 커지고 QR 자신은 그대로였다(바코드는 SVG가 100%라 운 좋게 늘어나 보였다).
        //    → 끄는 동안 매번 `_docLabelCodesApply` 로 **그 새 크기에 맞춰 다시 그린다**(박스
        //    다시 그리듯 가벼운 연산 — QR 1~3개뿐이라 매 move 마다 돌려도 무리 없다).
        var redraw = function () {
            var bodyEl2 = document.getElementById('doclabelart-body');
            if (bodyEl2) { window._docLabelCodesApply(bodyEl2, code); window._docLabelMarksApply(bodyEl2); }
        };
        var onMove = function (ev) {
            moved = true;
            var list = window._docLabelCodesCache[code] || [];
            var it = list[idx];
            var w = Math.max(fontPx * 2, startW + (ev.clientX - startX));
            var h = (it && it.kind === 'qr') ? w : Math.max(fontPx * 1, startH + (ev.clientY - startY));
            wrap.style.width = w + 'px'; wrap.style.height = h + 'px';
            if (it) { it.wem = Math.round((w / fontPx) * 100) / 100; it.hem = Math.round((h / fontPx) * 100) / 100; }
            redraw();
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            // 🔁📐 [2026-12-04, 사용자 신고 "도안을 늘리고 줄이면 비율에 맞추어 자동 변경되어야
            //    하는데 그렇지 않음"] `wrap.style.width/height` 가 고정 px 로 남은 채 끝나서,
            //    그 뒤 도안 전체를 늘려도(폰트 크기만 바뀐다) 이 칸은 안 따라왔다 — 저장된
            //    em(`wem`/`hem`)으로 다시 그려 em 기반 스타일로 되돌린다.
            if (moved) { _docLabelRefresh(); window._docLabelNotesSave(code); }
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            window._docLabelUndoPush(code);
            moved = false;
            startX = ev.clientX; startY = ev.clientY;
            var r = wrap.getBoundingClientRect();
            startW = r.width; startH = r.height;
            fontPx = parseFloat(getComputedStyle(wrap).fontSize) || 16;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // HTML — 실제 그림(QR·바코드)은 비워 둔 `data-code-canvas` 안에 렌더 직후 JS 가 채운다
    //    (라이브러리를 문자열로 미리 못 부른다).
    // 🧹 [2026-11-13, 사용자 요청] "바코드 빨간색 테두리 삭제해주고" — 바코드는 테두리 없음(QR 은
    //    작은 정사각형이라 배경과 구분이 잘 안 돼 그대로 둔다).
    // 🖱️ [같은 요청] "이동하려고 마우스로 잡는데 잘 안잡힘" — 얇은 띠 대신 몸통 전체가 손잡이.
    var _docLabelCodeMarkersHtml = function (codes, draggable, code) {
        // 🔲 [2026-11-18 2차, 사용자 요청] "바코드 또는 이미지 모두 기능 적용" — QR·바코드도
        //    선택되면 같은 초록 점선 외곽선.
        var activeCode = window._docLabelActiveCode;
        return (codes || []).map(function (c, ci) {
            var isSel = draggable && activeCode && activeCode.code === code && activeCode.idx === ci;
            // 🔳 [2026-11-19, 사용자 요청] "직접 올린 이미지(사진)에 QR/바코드를 겹쳐 놓으면 흰
            //    배경이 사진을 가린다" — 상자 배경을 투명으로(QR 테두리 1px만 남겨 자리는 알 수
            //    있게). ⚠️ QR·바코드의 "밝은 칸"(colorLight/background) 도 따로 흰색으로 그려지고
            //    있어 상자만 투명해선 부족하다 — `_docLabelCodesApply` 에서 그 색도 같이 투명으로
            //    바꿔야 한다. 이러면 사진의 다른 그림·글자가 QR/바코드의 밝은 칸 사이로 비쳐
            //    **스캔 인식률이 떨어질 수 있다**(요청한 사람도 인지하고 진행).
            var wrapStyle = 'position:absolute; left:' + (c.x * 100) + '%; top:' + (c.y * 100) + '%;'
                + ' transform:translate(-50%,-50%); width:' + (c.wem || (c.kind === 'qr' ? 6 : 10)) + 'em;'
                + ' height:' + (c.hem || (c.kind === 'qr' ? 6 : 3.5)) + 'em; background:transparent;'
                // 🏷 [2026-12-03 3차] 테두리도 회색 → 보색(CSS 라 바로 라이브 테마를 따라간다).
                + (c.kind === 'qr' ? ' border:1px solid var(--doc-label-mark,#800d00);' : '')
                + ' border-radius:0.2em; z-index:1; box-sizing:border-box; padding:0.2em;'
                + (draggable ? ' cursor:grab;' : '')
                + (isSel ? ' outline:2px dashed #2f9e44; outline-offset:2px;' : '');
            // 🖱️🗑️ [2026-12-03, 사용자 요청 "DEL 누르면 삭제되니 X 표시 지웁시다 / 더블클릭하면
            //    수정되도록 만들고 수정을 위한 도트도 삭제합시다"] ✏(수정)·✕(삭제) 배지를
            //    없앴다 — 삭제는 **Delete 키**(선택된 QR/바코드를 지우는 전역 핸들러, 이미
            //    있음)로, 수정은 **더블클릭**(표시(note)의 더블클릭 수정과 같은 UX)으로.
            var cval = c.manual ? String(c.value || '') : window._docLabelValSwap(c.value);   // 🔁 보일 때만 지금 모델 값(공용 저장 값은 그대로)
            var codeTitle = cval + (draggable ? ' (' + _t('더블클릭하면 값을 고칠 수 있습니다', 'double-click to edit') + ')' : '');
            return '<span data-code-wrap data-code-idx="' + ci + '" data-code-kind="' + _esc(c.kind) + '"'
                + ' data-code-value="' + _esc(cval) + '" title="' + _esc(codeTitle) + '" style="' + wrapStyle + '"'
                + (draggable ? ' ondblclick="window._docLabelCodeEdit(\'' + _esc(code) + '\',' + ci + ');"' : '') + '>'
                + '<span data-code-canvas style="display:block; width:100%; height:100%; pointer-events:none;"></span>'
                // 🧹 [2026-11-19, 사용자 요청] "크기 조정용 모서리 사각형 표시 삭제해줘(모두)" —
                //    보이는 사각형만 없앤다 — 잡는 영역은 그대로 투명하게 남겨 끌기는 그대로 된다.
                + (draggable ? '<span data-code-resize title="' + _esc(_t('끌어서 크기 조절', 'drag to resize')) + '"'
                  + ' style="position:absolute; right:-0.5em; bottom:-0.5em; width:1em; height:1em;'
                  + ' background:transparent; cursor:nwse-resize; z-index:2; pointer-events:auto;"></span>' : '')
                + '</span>';
        }).join('');
    };
    // 🎯 [2026-12-03, 사용자 신고 "인증마크 색상은 아직도 갈색? 보색으로 적용해줘 바코드 QR도
    //    함께"] 지금 보색(`--doc-label-mark`)을 **읽는 곳 하나** — QR·바코드·인증마크(PNG 재색칠)
    //    가 전부 이 함수로 읽는다(흩어져서 적으면 테마가 바뀔 때 한쪽만 갱신된다).
    var _docLabelMarkColor = function () {
        try {
            var v = getComputedStyle(document.documentElement).getPropertyValue('--doc-label-mark');
            v = (v || '').trim();
            return v || '#800d00';
        } catch (e) { return '#800d00'; }
    };
    // 실제 그림 생성 — `_docLabelLinesApply` 와 같은 "렌더 직후, 매번 다시 그린다" 패턴.
    //    ⚠️ QRCode.js 는 대상 엘리먼트를 스스로 비우지 않는다 — 다시 그릴 때마다 직접 비울 것.
    window._docLabelCodesApply = function (container, code) {
        if (!container) return;
        [].slice.call(container.querySelectorAll('[data-code-wrap]')).forEach(function (wrap) {
            var canvas = wrap.querySelector('[data-code-canvas]');
            if (!canvas) return;
            canvas.innerHTML = '';
            var kind = wrap.getAttribute('data-code-kind');
            var value = wrap.getAttribute('data-code-value');
            if (!value) return;
            // ⚠️⚠️ [2026-11-19, 사용자 신고 "QR 테두리 사각형이 QR 외곽에 맞지 않고 틀어져
            //    있다"] 그림 크기를 **wrap(테두리 포함 바깥 박스)** 기준으로 쟀다 — wrap 은
            //    `box-sizing:border-box` 라 테두리(1px)·여백(0.2em)까지 포함한 더 큰 치수인데,
            //    그 안의 그림은 테두리·여백을 뺀 **더 작은** `data-code-canvas`(이 칸, 100%) 안에
            //    들어간다. 그래서 실제로 그려지는 QR/바코드가 담을 자리보다 커서 테두리 밖으로
            //    삐져나왔다 — 모서리의 ✕·✏ 버튼과 겹쳐 "대각선처럼 틀어져 보인다"는 착시였다.
            //    → 그림이 **실제로 들어갈 칸**(`canvas`, 이 div 자신) 크기를 재야 한다.
            var r = canvas.getBoundingClientRect();
            var w = Math.max(20, Math.round(r.width)), h = Math.max(20, Math.round(r.height));
            try {
                if (kind === 'qr') {
                    if (!window.QRCode) return;   // CDN 이 아직 안 불러와졌으면 다음 렌더에서 다시 시도
                    // ⚠️⚠️ [2026-11-19, 사용자 신고 "QR·바코드는 50% 그레이 왜 적용 안됨"] QR·바코드는
                    //    인증마크(PNG)와 달리 **그 순간 JS 라이브러리가 그린다** — 색을 안 주면
                    //    두 라이브러리 다 기본값(검정)으로 그린다. 표시·박스·마크와 같은 색을 맞추려면
                    //    라이브러리 호출에 **직접 색을 넘겨야** 한다(CSS로는 캔버스/SVG 안쪽 모듈을
                    //    못 칠한다).
                    // 🔳 [2026-11-19, 사용자 요청] "직접 올린 이미지에 겹치면 흰 배경이 사진을
                    //    가린다" — 밝은 칸(colorLight)도 투명으로. ⚠️ 어두운 칸(colorDark)만 남아
                    //    사진이 그 사이로 비치므로, 배경 대비가 약한 사진에서는 QR 인식률이 떨어질
                    //    수 있다(요청한 사람도 인지한 트레이드오프).
                    new window.QRCode(canvas, { text: value, width: w, height: w,
                        colorDark: _docLabelMarkColor(), colorLight: 'rgba(0,0,0,0)',
                        correctLevel: window.QRCode.CorrectLevel.M });
                } else {
                    if (!window.JsBarcode) return;
                    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                    canvas.appendChild(svg);
                    // 📍 [2026-11-19, 사용자 요청] "바코드 하단 표시를 중앙으로" — JsBarcode 는
                    //    displayValue 글자 위치로 top/bottom 만 주고 "중앙"은 없다 → displayValue
                    //    를 끄고 막대 전체 높이로 그린 뒤, 직접 글자를 겹쳐 그린다. 막대와 겹치면
                    //    안 읽히므로 글자 뒤에 옅은 흰 띠를 깔아 가독성을 확보한다.
                    // 📍📍 [2026-12-03 사용자 요청 "바코드 중앙에 숫자 표기해주고 있는데 하단
                    //    중앙으로 이동 배치해줘"] 세로 위치만 중앙(`vbH/2`) → **하단**으로.
                    //    가로는 원래부터 중앙(`text-anchor:middle`, `x:vbW/2`) 그대로.
                    var fontSize = Math.max(8, h * 0.18);
                    var markColor = _docLabelMarkColor();
                    window.JsBarcode(svg, value, { format: 'CODE128', displayValue: false,
                        height: h, margin: 0, lineColor: markColor, background: 'transparent' });
                    svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
                    svg.style.display = 'block';
                    var vb = svg.viewBox && svg.viewBox.baseVal;
                    var vbW = (vb && vb.width) || w, vbH = (vb && vb.height) || h;
                    var bandH = fontSize * 1.3;
                    var textY = vbH - bandH / 2;   // 띠(흰 배경+글자)의 세로 중심을 바닥에 붙인다
                    var bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                    bg.setAttribute('x', '0'); bg.setAttribute('y', String(Math.max(0, textY - fontSize * 0.65)));
                    bg.setAttribute('width', String(vbW)); bg.setAttribute('height', String(bandH));
                    bg.setAttribute('fill', 'rgba(255,255,255,0.85)');
                    svg.appendChild(bg);
                    var txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
                    txt.setAttribute('x', String(vbW / 2)); txt.setAttribute('y', String(textY));
                    txt.setAttribute('text-anchor', 'middle'); txt.setAttribute('dominant-baseline', 'middle');
                    txt.setAttribute('font-size', String(fontSize)); txt.setAttribute('fill', markColor);
                    txt.textContent = value;
                    svg.appendChild(txt);
                }
            } catch (e) {
                canvas.innerHTML = '<span style="color:#808080; font-size:0.6em;">' + _esc(_t('생성 실패', 'render failed')) + '</span>';
            }
        });
    };
    // 🎯🎯 [2026-12-03 2차] 인증마크(UL·CE·FCC·DC·AC) PNG 를 **매번 지금 보색으로 다시 칠한다**
    //    — `_docLabelCodesApply`(QR·바코드)와 같은 "렌더 직후, 매번 다시 그린다" 패턴. 원본
    //    흑백 PNG 는 `<img>` 로 한 번 받아 **모듈 캐시**(`_certMarkImgCache`, 키당 1개)에 두고
    //    매번 새로 받지 않는다 — 캔버스에 그린 뒤 알파가 있는 칸만 지금 색으로 덮어 칠한다
    //    (`tools/recolor-certmarks.py` 와 같은 "알파는 그대로, RGB 만 치환" 규칙).
    //    ⚠️ 로딩 실패·아직 못 받았으면 **조용히 건너뛴다**(캔버스가 비어 있을 뿐 — 다음 렌더에서
    //    다시 시도, 과거 mask-image 처럼 엉뚱한 사각형을 그리지 않는다).
    var _certMarkImgCache = {};
    var _certMarkImg = function (keyLc) {
        var cached = _certMarkImgCache[keyLc];
        if (cached) return cached;
        var img = new Image();
        img.src = 'assets/certmarks/' + keyLc + '.png?v=' + CERT_MARK_ASSET_VER;
        cached = { img: img, ready: false };
        img.onload = function () { cached.ready = true; _docLabelRefresh(); };
        _certMarkImgCache[keyLc] = cached;
        return cached;
    };
    window._docLabelMarksApply = function (container) {
        if (!container) return;
        var color = _docLabelMarkColor();
        [].slice.call(container.querySelectorAll('[data-mark-canvas]')).forEach(function (canvas) {
            var key = canvas.getAttribute('data-mark-key');
            if (!key) return;
            var entry = _certMarkImg(key);
            if (!entry.ready) return;   // 아직 못 받음 — onload 가 다시 불러준다
            var r = canvas.getBoundingClientRect();
            var w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
            if (canvas.width === w && canvas.height === h && canvas.getAttribute('data-mark-color') === color) return;   // 바뀐 게 없으면 다시 안 그림
            canvas.width = w; canvas.height = h;
            canvas.setAttribute('data-mark-color', color);
            try {
                var ctx2d = canvas.getContext('2d');
                ctx2d.clearRect(0, 0, w, h);
                ctx2d.drawImage(entry.img, 0, 0, w, h);
                var hx = String(color).replace('#', '');
                if (hx.length === 3) hx = hx.split('').map(function (c) { return c + c; }).join('');
                var rgb = [parseInt(hx.slice(0, 2), 16) || 0, parseInt(hx.slice(2, 4), 16) || 0, parseInt(hx.slice(4, 6), 16) || 0];
                var id = ctx2d.getImageData(0, 0, w, h), px = id.data;
                for (var i = 0; i < px.length; i += 4) {
                    if (px[i + 3] > 0) { px[i] = rgb[0]; px[i + 1] = rgb[1]; px[i + 2] = rgb[2]; }
                }
                ctx2d.putImageData(id, 0, 0);
            } catch (eDraw) { /* 캔버스 실패 — 다음 렌더에서 다시 시도, 조용히 넘어간다 */ }
        });
    };
    // 📏 [2026-11-13, 사용자 요청] "직선도 그릴 수 있으면 좋겠다(TXT 와 같은 색상)" — 두 끝점을
    //    따로 끌 수 있는 선. 각도·길이는 실제 픽셀로 계산해야 하므로(비율만으론 이미지가 정사각형이
    //    아니면 기울기가 틀어진다) 문자열로 미리 안 그리고 **렌더 직후 JS 에서**(`_docLabelLinesApply`)
    //    img 의 실제 크기를 재서 그린다 — 표시 글자크기가 이미지 폭에 맞춰 다시 계산되는 것과 같은 이유.
    window._docLabelLinesCache = window._docLabelLinesCache || {};   // code -> [{x1,y1,x2,y2}]
    window._docLabelLineAdd = function (code) {
        var list = window._docLabelLinesCache[code] = window._docLabelLinesCache[code] || [];
        list.push({ x1: 0.15, y1: 0.5, x2: 0.85, y2: 0.5 });
        _docLabelRefresh();
        window._docLabelNotesSave(code);
    };
    window._docLabelLineDel = async function (code, idx) {
        var list = window._docLabelLinesCache[code] || [];
        if (!list[idx]) return;
        if (!confirm(_t('이 직선을 지웁니다.', 'Delete this line?'))) return;
        list.splice(idx, 1);
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    window._docLabelLineEndpointWire = function (handle, img, code, idx, which) {
        var moved = false;
        var onMove = function (ev) {
            moved = true;
            var r = img.getBoundingClientRect();
            var x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
            var y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
            var list = window._docLabelLinesCache[code] || [];
            if (list[idx]) { list[idx][which === 'a' ? 'x1' : 'x2'] = x; list[idx][which === 'a' ? 'y1' : 'y2'] = y; }
            window._docLabelLinesApply(img.parentElement, img, code, true);   // 끄는 동안 바로바로 다시 그린다
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) window._docLabelNotesSave(code);
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 🖐 [2026-11-13, 사용자 요청] "직선 이동 가능하게 해줘" — 끝점 둘을 따로 끄는 것 말고, 선
    //    몸통을 잡아 두 끝점을 한 번에 같은 방향·거리로 옮긴다. 화면 밖으로 나가지 않도록 두 끝점
    //    중 하나라도 경계에 닿으면 그만큼 델타를 줄인다(선 길이·기울기는 항상 그대로 유지).
    window._docLabelLineMoveWire = function (handle, img, code, idx) {
        var moved = false, startX, startY, orig;
        var onMove = function (ev) {
            moved = true;
            var r = img.getBoundingClientRect();
            var dx = (ev.clientX - startX) / r.width;
            var dy = (ev.clientY - startY) / r.height;
            var minDx = Math.max(-orig.x1, -orig.x2), maxDx = Math.min(1 - orig.x1, 1 - orig.x2);
            var minDy = Math.max(-orig.y1, -orig.y2), maxDy = Math.min(1 - orig.y1, 1 - orig.y2);
            dx = Math.min(maxDx, Math.max(minDx, dx));
            dy = Math.min(maxDy, Math.max(minDy, dy));
            var list = window._docLabelLinesCache[code] || [];
            if (list[idx]) {
                list[idx].x1 = orig.x1 + dx; list[idx].y1 = orig.y1 + dy;
                list[idx].x2 = orig.x2 + dx; list[idx].y2 = orig.y2 + dy;
            }
            window._docLabelLinesApply(img.parentElement, img, code, true);
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) window._docLabelNotesSave(code);
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            startX = ev.clientX; startY = ev.clientY;
            var list = window._docLabelLinesCache[code] || [];
            var ln = list[idx] || { x1: 0, y1: 0, x2: 0, y2: 0 };
            orig = { x1: ln.x1, y1: ln.y1, x2: ln.x2, y2: ln.y2 };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // ⚠️ 비율(%)만으로 CSS 회전각을 구하면 이미지가 정사각형이 아닐 때 기울기가 틀어진다 —
    //    반드시 img 의 **실제 픽셀 크기**로 dx·dy 를 구해야 한다. 매 렌더·매 드래그마다 컨테이너
    //    안의 기존 선을 지우고 다시 그린다(간단하고, 선 개수가 많지 않아 비용도 작다).
    window._docLabelLinesApply = function (container, img, code, draggable) {
        if (!container || !img) return;
        [].slice.call(container.querySelectorAll('[data-line-wrap]')).forEach(function (el) { el.remove(); });
        var r0 = img.getBoundingClientRect();
        var w = r0.width, h = r0.height;
        if (!w || !h) return;
        var lines = window._docLabelLinesCache[code] || [];
        lines.forEach(function (ln, li) {
            var x1 = ln.x1 * w, y1 = ln.y1 * h, x2 = ln.x2 * w, y2 = ln.y2 * h;
            var dx = x2 - x1, dy = y2 - y1;
            var len = Math.sqrt(dx * dx + dy * dy);
            var angle = Math.atan2(dy, dx) * 180 / Math.PI;
            var wrap = document.createElement('span');
            wrap.setAttribute('data-line-wrap', '');
            wrap.setAttribute('data-line-idx', li);
            wrap.style.cssText = 'position:absolute; left:' + x1 + 'px; top:' + y1 + 'px; width:' + len + 'px; height:0;'
                + ' transform:rotate(' + angle + 'deg); transform-origin:0 0; z-index:0; pointer-events:none;';
            var bar = document.createElement('span');
            // 🏷 [2026-12-03 3차, 사용자 요청 "또 놓치는거 있으면 알려주고"] 직선(line)도 회색 →
            //    보색(`--doc-label-mark`) — 막대·양끝 손잡이·삭제 배지 전부.
            bar.style.cssText = 'display:block; width:100%; height:3px; margin-top:-1.5px; background:var(--doc-label-mark,#800d00); border-radius:1.5px;';
            wrap.appendChild(bar);
            if (draggable) {
                // 🖐 [2026-11-13] 3px 짜리 선은 그대로 잡기엔 너무 얇다(핀 막대와 같은 함정) —
                //    보이진 않지만 14px 높이의 투명 손잡이를 선 위에 겹쳐 몸통 전체를 잡게 한다.
                var moveHit = document.createElement('span');
                moveHit.setAttribute('data-line-move', '');
                moveHit.title = _t('끌어서 전체 이동', 'Drag to move the whole line');
                moveHit.style.cssText = 'position:absolute; left:0; top:-7px; width:100%; height:14px;'
                    + ' cursor:move; pointer-events:auto;';
                wrap.appendChild(moveHit);
                window._docLabelLineMoveWire(moveHit, img, code, li);
                ['a', 'b'].forEach(function (which) {
                    var dot = document.createElement('span');
                    dot.setAttribute('data-line-handle', which);
                    dot.style.cssText = 'position:absolute; top:-5px; ' + (which === 'a' ? 'left:-5px;' : 'left:' + (len - 5) + 'px;')
                        + ' width:10px; height:10px; border-radius:50%; background:var(--doc-label-mark,#800d00); border:2px solid #fff;'
                        + ' box-shadow:0 0 0 1px var(--doc-label-mark,#800d00); cursor:move; pointer-events:auto;';
                    wrap.appendChild(dot);
                    window._docLabelLineEndpointWire(dot, img, code, li, which);
                });
                var delBtn = document.createElement('a');
                delBtn.href = '#';
                delBtn.textContent = '✕';
                delBtn.setAttribute('data-line-del', '');
                delBtn.style.cssText = 'position:absolute; left:' + (len / 2 - 7) + 'px; top:-18px; width:14px; height:14px;'
                    + ' line-height:14px; text-align:center; background:var(--doc-label-mark,#800d00); color:#fff; border-radius:50%;'
                    + ' font-size:9px; font-weight:bold; text-decoration:none; box-shadow:0 0 0 1px #fff; pointer-events:auto; transform:rotate(' + (-angle) + 'deg);';
                delBtn.onclick = function (ev) { ev.preventDefault(); window._docLabelLineDel(code, li); };
                wrap.appendChild(delBtn);
            }
            container.appendChild(wrap);
        });
    };
    // 🖼️🔍 [2026-11-12 11차] 표시·자르기·크기조절은 전부 이 **별도 모달**에서만 한다 — 메인
    //    표 안에 큰 이미지를 직접 넣었더니 열(규격/코드/부착위치) 폭을 다 깨뜨렸다(사용자 실측
    //    스크린샷: "이미지는 커졌는데 도표는 조정되지 않음"). 표 쪽은 실제 문서(위 스크린샷)처럼
    //    **작은 썸네일 + 좁은 글자 칸**만 유지하고, 편집은 표 레이아웃과 완전히 분리된 오버레이에서.
    window._docLabelArtModal = window._docLabelArtModal || null;       // {formId, idx, code}
    var _docLabelRefresh = function () {
        window._docRender();
        if (window._docLabelArtModal) _docLabelArtModalRender();
    };
    window._docLabelNotesLoad = async function (code) {
        if (window._docLabelNotesCache[code] !== undefined) return;    // 이미 불렀거나 불러오는 중
        window._docLabelNotesCache[code] = null;
        var notes = [], size = null, thumbSize = null, fontScale = null, marks = [], boxes = [], lines = [], codes = [];
        try {
            var r = await fetch(BACKEND + '/doc/get?folder=' + encodeURIComponent(_LABEL_ART_FOLDER)
                + '&name=' + encodeURIComponent(code + '.notes.json'));
            if (r.ok) {
                var parsed = JSON.parse(await r.text());
                notes = (parsed && parsed.notes) || [];
                size = (parsed && parsed.size) || null;
                thumbSize = (parsed && parsed.thumbSize) || null;
                fontScale = (parsed && parsed.fontScale) || null;
                marks = (parsed && parsed.marks) || [];
                boxes = (parsed && parsed.boxes) || [];
                lines = (parsed && parsed.lines) || [];
                codes = (parsed && parsed.codes) || [];
            }
        } catch (e) { /* 아직 없으면(404) 빈 값 — 네트워크 문제도 여기선 그냥 빈 채로 둔다 */ }
        // ⚠️ [2026-11-12 11차, 실측] 이 fetch 가 느리게 도는 동안 사람이 먼저 표시를 찍거나
        //    크기를 끌었을 수 있다(모달을 열자마자 바로 손잡이를 끄는 등) — 그 새 값을 뒤늦게
        //    도착한(옛) 서버 응답으로 덮어쓰지 않는다. "아직 로딩 표식 그대로일 때만" 적용.
        if (window._docLabelNotesCache[code] === null) window._docLabelNotesCache[code] = notes;
        if (window._docLabelSizeCache[code] === undefined) window._docLabelSizeCache[code] = size;
        if (window._docLabelThumbSizeCache[code] === undefined) window._docLabelThumbSizeCache[code] = thumbSize;
        if (window._docLabelNoteFontScale[code] === undefined) window._docLabelNoteFontScale[code] = fontScale || 1;
        if (window._docLabelMarksCache[code] === undefined) window._docLabelMarksCache[code] = marks;
        if (window._docLabelBoxesCache[code] === undefined) window._docLabelBoxesCache[code] = boxes;
        if (window._docLabelLinesCache[code] === undefined) window._docLabelLinesCache[code] = lines;
        if (window._docLabelCodesCache[code] === undefined) window._docLabelCodesCache[code] = codes;
        _docLabelRefresh();
    };
    window._docLabelNotesSave = async function (code) {
        if (window._docLabelThumbSnapCache) delete window._docLabelThumbSnapCache[code];   // 표시가 바뀌었다 — 썸네일 스냅샷도 다시 굽는다
        var notes = window._docLabelNotesCache[code] || [];
        var size = window._docLabelSizeCache[code] || null;
        var thumbSize = window._docLabelThumbSizeCache[code] || null;
        var fontScale = window._docLabelNoteFontScale[code] || 1;
        var marks = window._docLabelMarksCache[code] || [];
        var boxes = window._docLabelBoxesCache[code] || [];
        var lines = window._docLabelLinesCache[code] || [];
        var codes = window._docLabelCodesCache[code] || [];
        var blob = new Blob([JSON.stringify({ notes: notes, size: size, thumbSize: thumbSize, fontScale: fontScale, marks: marks, boxes: boxes, lines: lines, codes: codes })], { type: 'application/json' });
        var res = await window._dgUploadBlob(_LABEL_ART_FOLDER, code + '.notes.json', blob, { forceOverwrite: true });
        if (!res.ok) _toast('⚠️ ' + _t('표시를 저장하지 못했습니다: ', 'Could not save the note: ') + (res.error || ''), 'error');
        return res.ok;
    };
    // ↩️↪️ [2026-12-04, 사용자 요청 "ctrl+z,y 기능 넣어줘" / "일반적인 워드 기능 넣는거를
    //    기본으로 해줘"] 라벨 도안 편집(표시·마크·박스·QR바코드의 이동·크기·글자크기·추가·삭제)을
    //    Ctrl+Z 되돌리기·Ctrl+Y(또는 Ctrl+Shift+Z — 워드·대부분 편집기의 표준 다시하기 보조키)
    //    다시하기. "무엇이 바뀌었는지" 를 일일이 추적하지 않고, `_docLabelNotesSave` 가 저장하는
    //    것과 똑같은 통째 스냅샷(이 code 의 notes/marks/boxes/lines/codes/size/thumbSize/
    //    fontScale)을 찍어 두는 쪽이 훨씬 단순하고 덜 틀린다. **메모리에만** 있다 — 모달을
    //    닫거나 새로고침하면 비워진다(그 라벨을 다시 열면 서버에 저장된 마지막 상태부터 다시
    //    시작 — 보통의 워드프로세서도 문서를 닫으면 되돌리기 기록이 사라지는 것과 같다).
    window._docLabelUndoStack = window._docLabelUndoStack || {};   // code -> [snapshot, ...]
    window._docLabelRedoStack = window._docLabelRedoStack || {};   // code -> [snapshot, ...]
    var _docLabelUndoSnap = function (code) {
        return {
            notes: JSON.parse(JSON.stringify(window._docLabelNotesCache[code] || [])),
            marks: JSON.parse(JSON.stringify(window._docLabelMarksCache[code] || [])),
            boxes: JSON.parse(JSON.stringify(window._docLabelBoxesCache[code] || [])),
            lines: JSON.parse(JSON.stringify(window._docLabelLinesCache[code] || [])),
            codes: JSON.parse(JSON.stringify(window._docLabelCodesCache[code] || [])),
            size: window._docLabelSizeCache[code] || null,
            thumbSize: window._docLabelThumbSizeCache[code] || null,
            fontScale: window._docLabelNoteFontScale[code] || 1
        };
    };
    // 바꾸기 **전에** 부른다 — 지금 상태를 "되돌아갈 자리"로 쌓아 둔다. 새 행동이 생기면
    //    다시하기 기록은 버린다(워드도 똑같다 — 되돌린 뒤 새로 고치면 다시하기는 사라진다).
    window._docLabelUndoPush = function (code) {
        if (!code) return;
        var stack = window._docLabelUndoStack[code] = window._docLabelUndoStack[code] || [];
        stack.push(_docLabelUndoSnap(code));
        if (stack.length > 50) stack.shift();
        window._docLabelRedoStack[code] = [];
    };
    var _docLabelUndoApply = function (code, snap) {
        window._docLabelNotesCache[code] = snap.notes;
        window._docLabelMarksCache[code] = snap.marks;
        window._docLabelBoxesCache[code] = snap.boxes;
        window._docLabelLinesCache[code] = snap.lines;
        window._docLabelCodesCache[code] = snap.codes;
        window._docLabelSizeCache[code] = snap.size;
        window._docLabelThumbSizeCache[code] = snap.thumbSize;
        window._docLabelNoteFontScale[code] = snap.fontScale;
        window._docLabelClearOtherActive('');
        window._docLabelNoteBulkSel[code] = {};
        _docLabelRefresh();
        window._docLabelNotesSave(code);
    };
    window._docLabelUndo = function (code) {
        var stack = window._docLabelUndoStack[code];
        if (!stack || !stack.length) { _toast(_t('↩️ 되돌릴 것이 없습니다.', '↩️ Nothing to undo.'), 'info'); return; }
        var redo = window._docLabelRedoStack[code] = window._docLabelRedoStack[code] || [];
        redo.push(_docLabelUndoSnap(code));
        if (redo.length > 50) redo.shift();
        var snap = stack.pop();
        _docLabelUndoApply(code, snap);
    };
    window._docLabelRedo = function (code) {
        var redo = window._docLabelRedoStack[code];
        if (!redo || !redo.length) { _toast(_t('↪️ 다시 할 것이 없습니다.', '↪️ Nothing to redo.'), 'info'); return; }
        var stack = window._docLabelUndoStack[code] = window._docLabelUndoStack[code] || [];
        stack.push(_docLabelUndoSnap(code));
        if (stack.length > 50) stack.shift();
        var snap = redo.pop();
        _docLabelUndoApply(code, snap);
    };
    // 🏷 [2026-11-13, 사용자 요청] 인증마크 추가 — 기본 자리는 오른쪽 위부터 3개씩 줄줄이(실제 라벨도
    //    보통 그 자리에 몰려 찍힌다), 정확한 자리는 드래그로. `wem` 기본 4(대략 글자 4개 폭).
    window._docLabelMarkAdd = function (code, key) {
        window._docLabelUndoPush(code);
        var list = window._docLabelMarksCache[code] = window._docLabelMarksCache[code] || [];
        var n = list.length;
        list.push({ key: key, x: Math.min(0.92, 0.74 + (n % 3) * 0.09), y: Math.min(0.9, 0.08 + Math.floor(n / 3) * 0.13), wem: 4 });
        _docLabelRefresh();
        window._docLabelNotesSave(code);
    };
    window._docLabelMarkDel = async function (code, idx) {
        var list = window._docLabelMarksCache[code] || [];
        var m = list[idx];
        if (!m) return;
        var cat = CERT_MARK_CATALOG.filter(function (c) { return c.key === m.key; })[0];
        if (!confirm(_t('이 마크를 지웁니다: ' + ((cat && cat.label) || m.key), 'Delete this mark?'))) return;
        window._docLabelUndoPush(code);
        list.splice(idx, 1);
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    // 🖱📏 [2026-11-13] 인증마크 끌어서 옮기기·크기 조절 — 표시(notes)의 드래그/너비조절과 같은 짝.
    window._docLabelMarkDragWire = function (wrap, img, code, idx) {
        // 🖱️🫳 [2026-12-03] note 와 같은 델타 드래그로 — 끄는 중 첫 이동에서 안 튄다.
        var moved = false, startClientX, startClientY, startX, startY;
        var onMove = function (ev) {
            moved = true;
            var r = img.getBoundingClientRect();
            var x = Math.min(1, Math.max(0, startX + (ev.clientX - startClientX) / r.width));
            var y = Math.min(1, Math.max(0, startY + (ev.clientY - startClientY) / r.height));
            wrap.style.left = (x * 100) + '%'; wrap.style.top = (y * 100) + '%';
            var list = window._docLabelMarksCache[code] || [];
            if (list[idx]) { list[idx].x = x; list[idx].y = y; }
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) window._docLabelNotesSave(code);
        };
        wrap.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            window._docLabelUndoPush(code);
            // 🔲 [2026-11-18 2차, 사용자 요청] "바코드 또는 이미지 모두 기능 적용" — 인증마크를
            //    누르면(끌지 않고 짧게 눌러도) "지금 조절 대상"으로 기억 + 외곽선을 켠다.
            window._docLabelClearOtherActive('mark');
            window._docLabelActiveMark = { code: code, idx: idx };
            window._docLabelMarkerSyncSelection();
            moved = false;
            startClientX = ev.clientX; startClientY = ev.clientY;
            var list = window._docLabelMarksCache[code] || [];
            startX = (list[idx] && typeof list[idx].x === 'number') ? list[idx].x : (parseFloat(wrap.style.left) || 0) / 100;
            startY = (list[idx] && typeof list[idx].y === 'number') ? list[idx].y : (parseFloat(wrap.style.top) || 0) / 100;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    window._docLabelMarkWidthWire = function (handle, wrap, code, idx) {
        var startX, startW, fontPx, moved = false;
        var onMove = function (ev) {
            moved = true;
            // 📏 [2026-11-13, 사용자 요청 "크기를 더 줄여야 하는데 제한이 걸려있음"] 최소폭을
            //    1.5em → 0.5em 으로 — 인증마크(DC·AC 등)를 실측 라벨만큼 작게도 줄일 수 있어야 한다.
            var w = Math.max(fontPx * 0.5, startW + (ev.clientX - startX));
            wrap.style.width = w + 'px';
            var list = window._docLabelMarksCache[code] || [];
            if (list[idx]) list[idx].wem = Math.round((w / fontPx) * 100) / 100;
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            // 🔁📐 [2026-12-04, 사용자 신고 "도안을 늘리고 줄이면 비율에 맞추어 자동 변경되어야
            //    하는데 그렇지 않음"] — 박스·QR/바코드와 같은 이유로 고정 px 를 em 기반으로 되돌린다.
            if (moved) { _docLabelRefresh(); window._docLabelNotesSave(code); }
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            window._docLabelUndoPush(code);
            moved = false;
            startX = ev.clientX;
            var r = wrap.getBoundingClientRect();
            startW = r.width;
            fontPx = parseFloat(getComputedStyle(wrap).fontSize) || 16;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 🏷 [2026-11-13] 마커 HTML — 표시(notes)와 같은 틀, 그림은 이미지 하나(UL·CE·FCC)거나
    //    글자 배지 하나(CB, `noImage`)뿐이라 번호 원이 없다. `draggable` 일 때만 손잡이가 붙는다.
    //    ⚠️⚠️ [2026-11-13, 사용자 요청] "추가로 넣는 인증마크는 TXT 색상과 같은 색상으로 적용해줘
    //    기존 도안에 있는 마크와 구별" — `assets/certmarks/*.png` 자체를 TXT 와 같은 색
    //    + 투명배경으로 구워 뒀다(브라우저 canvas 로 원본 흑백 마크를 재색칠). ⚠️ [2026-11-19]
    //    "글자가 겹쳐서 가려지지 않도록" 요청으로 **빨강(#e03131) → 50% 그레이(#808080)**
    //    로 다시 구웠다(PIL 로 알파채널은 그대로 두고 RGB 만 치환 — `tools/recolor-certmarks.py`
    //    가 있으면 재사용, 없으면 같은 방식으로 새로 만들 것). CSS `mask-image` 는 실제 배포
    //    환경에서 마스크 로드가 실패하면
    //    `background-color` 가 그대로 네모로 드러나는 버그가 있어(2026-11-13 실측, "빨간색 상자로
    //    나오는데") 버렸다 — 색이 이미 파일에 구워져 있으니 그냥 `<img>` 로 충분하다.
    var _docLabelMarkMarkersHtml = function (marks, draggable, code) {
        // 🔲 [2026-11-18 2차, 사용자 요청] "바코드 또는 이미지 모두 기능 적용" — 인증마크
        //    (이미지)도 선택되면 같은 초록 점선 외곽선.
        var activeMark = window._docLabelActiveMark;
        return (marks || []).map(function (m, mi) {
            var cat = CERT_MARK_CATALOG.filter(function (c) { return c.key === m.key; })[0] || { key: m.key, label: m.key };
            var isSel = draggable && activeMark && activeMark.code === code && activeMark.idx === mi;
            // 🔝 [2026-11-13, 사용자 요청 "특수 문자는 항상 맨 위로 올라와야"] 인증마크(UL·CE·FCC·
            //    DC·AC)는 글자상자(z-index:3)·박스(0)·QR·바코드(1)보다 **항상 위**에 있어야 다른
            //    표시에 가려지지 않는다 — 4 로 전부보다 높게.
            var wrapStyle = 'position:absolute; left:' + (m.x * 100) + '%; top:' + (m.y * 100) + '%; transform:translate(-50%,-50%);'
                + ' z-index:4; width:max-content;'   // 자리에 따라 크기가 바뀌지 않게(2026-12-02, 표시 상자와 같은 이유) + (draggable ? ' pointer-events:auto; cursor:grab;' : ' pointer-events:none;')
                + (isSel ? ' outline:2px dashed #2f9e44; outline-offset:2px;' : '');
            var inner;
            if (cat.noImage) {
                // 🔳 [2026-11-19, 사용자 요청] "글자가 서로 겹쳐서 가려지지 않도록" — CB 처럼 그림
                //    없이 글자만 찍는 배지도 흰 배경이었다. 투명으로 바꿔 다른 표시와 겹쳐도
                //    서로를 가리지 않게 한다.
                inner = '<span style="display:inline-block; border:0.12em solid var(--doc-label-mark,#800d00); border-radius:0.2em; padding:0.1em 0.4em;'
                    + ' font-weight:bold; background:transparent; color:var(--doc-label-mark,#800d00); font-size:1.3em; white-space:nowrap;">' + _esc(cat.label) + '</span>';
            } else {
                wrapStyle += ' width:' + (m.wem || 4) + 'em; aspect-ratio:' + cat.w + '/' + cat.h + ';';
                // 🎯🎯 [2026-12-03 2차, 사용자 신고 "인증마크 색상은 아직도 갈색? 보색으로
                //    적용해줘"] 1차(아래 📍 주석)는 PNG 파일 RGB 자체를 **한 번 구워서** 고정
                //    색을 입혔는데, 그 고정값(#800d00)이 이 프로젝트의 실제 라이브 보색(파랑
                //    계열)과 달라 "여전히 갈색"으로 보였다 — 테마가 바뀔 때마다 다시 구워야
                //    하는 한계가 그대로 드러난 것. → **캔버스로 매번 다시 칠한다**(QR·바코드와
                //    같은 "렌더 직후 JS 가 그린다" 패턴, `window._docLabelMarksApply`) — 파일은
                //    흑백 원본 그대로 두고, 화면에 그릴 때마다 지금의 `_docLabelMarkColor()` 로
                //    덮어 칠해서 테마가 바뀌면 다음 렌더에 저절로 따라간다(PNG 를 다시 구울 필요
                //    없음). ⚠️ CSS `mask-image` 는 과거 실측 버그(마스크 로드 실패 시 사각형
                //    그대로 노출)로 버린 전력이 있다 — 그 방식은 다시 쓰지 않는다.
                inner = '<canvas data-mark-canvas data-mark-key="' + _esc(cat.key) + '" style="display:block; width:100%; height:100%;"></canvas>';
            }
            // 🗑️ [2026-12-03, 사용자 요청 "로고에 X 표시도 삭제해줘"] QR·바코드와 같은 이유 —
            //    Delete 키 전역 핸들러가 선택된 인증마크도 이미 지운다(`_docLabelActiveMark`/
            //    `_docLabelMarkDel`), ✕ 배지는 중복이었다.
            return '<span data-mark-wrap data-mark-idx="' + mi + '" title="' + _esc(cat.label) + '" style="' + wrapStyle + '">'
                + inner
                // 🧹 [2026-11-13, 사용자 요청] "상자 오른쪽 붉은색 바 삭제해줘" — 보이는 빨간 줄만
                //    없앤다. 크기조절 손잡이 자체(끌 수 있는 영역)는 그대로 남긴다(투명).
                + ((draggable && !cat.noImage) ? '<span data-mark-wresize title="' + _esc(_t('끌어서 크기 조절', 'drag to resize')) + '"'
                  + ' style="position:absolute; right:-0.5em; top:0; bottom:0; width:1em; cursor:ew-resize; z-index:2;"></span>' : '')
                + '</span>';
        }).join('');
    };
    // 🖱️🏭 [2026-12-04, 사용자 요청 "추가표시에서 이미지를 클릭하세요 없이 바로 첨부 모달
    //    띄워줘"] "이미지를 클릭하세요" 대기 단계를 없애고 **누르는 즉시** 빠른 선택 메뉴를
    //    띄운다 — 자리는 기본값(이미지 위쪽 가운데, 빈 칸이 몰려 있는 자리와 비슷)으로 찍고
    //    그 뒤 각자 자유롭게 끌어서 옮기면 된다(개별 표시로 여러 개를 찍을 때도 그대로).
    window._docLabelNoteArm = function (code, ev) {
        // ⚠️⚠️ [2026-12-04, 사용자 신고 "빠른선택 메뉴 안뜸"] 이 클릭이 그대로 document 까지
        //    올라가면, 방금 띄운 메뉴를 "바깥 클릭"으로 보는 전역 리스너가 **같은 틱에** 바로
        //    닫아 버린다(옛 `_docLabelImgClick`가 이미 겪은 바로 그 버그 — 거기선 멈춰 뒀는데
        //    여기선 빠뜨렸다). 메뉴를 띄우기 **전에** 멈춰야 한다.
        if (ev && ev.stopPropagation) ev.stopPropagation();
        var img = document.getElementById('doclabelart-img');
        var rect = img ? img.getBoundingClientRect() : null;
        // 🧩🧩 [2026-12-04, 사용자 신고 "묶음 표시 누르면 첨부와 같이 썸네일에 글자가 생기는
        //    버그"] 전엔 늘 같은 자리(0.5, 0.12)에 찍어서, "표시 추가"를 여러 번 누르면
        //    새 표시가 **전부 완전히 같은 자리에 겹쳐 찍혔다**(글자상자는 배경이 투명이라
        //    겹치면 글자끼리 섞여 보인다 — 썸네일에선 그게 뭉개진 글자처럼 보였다). 이미
        //    있는 표시 개수만큼 대각선으로 조금씩 흘려서(마크·박스가 쓰는 것과 같은 방식)
        //    겹치지 않게 한다.
        var _armN = (window._docLabelNotesCache[code] || []).length;
        var x = Math.min(0.85, 0.5 + (_armN % 4) * 0.03), y = Math.min(0.85, 0.12 + (_armN % 4) * 0.06);
        var clientX = (ev && ev.clientX) || (rect ? (rect.left + rect.width * x) : 0);
        var clientY = (ev && ev.clientY) || (rect ? (rect.top + rect.height * y) : 0);
        _docLabelNoteQuickPick(code, x, y, clientX, clientY, rect ? rect.width : 0, rect ? rect.height : 0);
    };
    window._docLabelNoteDisarm = function () { window._docLabelNotePlacing = null; _docLabelRefresh(); };
    // 🏭🏭 [2026-12-02 사용자 요청 "라벨 표시 추가에 기본정보를 자동으로 가져와서 써달라고"] —
    //    도안엔 Model/Rating/Address/Manufacturer 같은 빈칸이 이미 찍혀 있는데, 그 자리에
    //    표시를 찍을 때마다 값을 직접 타이핑해야 했다. 이제 찍은 자리에 바로 빠른 선택 메뉴를
    //    띄워 앱이 이미 아는 값(모델·정격·제조사·주소·제조지) 중 하나를 고르면 그대로 들어간다
    //    — 목록에 없는 내용은 "✏️ 직접 입력"으로 예전처럼 prompt() 를 쓴다.
    // ☑️ [2026-12-03, 사용자 요청 "첨부 선택해서 한번에 표시 가능하게 해줘 전체 선택 해제도
    //    넣어주고"] — 항목마다 **체크박스**로 바꿔 여러 개를 고른 뒤 [선택 표시] 한 번으로
    //    한 표시에 합쳐 찍는다(묶는 방식은 라벨 행 비고 자동채움과 같은 `notePrefix` 포맷 +
    //    ' / ' 이음 — `_labelAutoNote`와 같은 규칙을 재사용, 새 포맷을 만들지 않는다).
    //    [전체 선택]/[전체 해제] 는 체크만 켜고/끄고 메뉴는 열어 둔다(다시 고를 수 있게).
    //    ⚠️ 체크박스·그 줄(label)을 누르는 건 **브라우저 기본 토글**에 맡긴다 — 옛 코드처럼
    //    `preventDefault`를 맨 앞에서 걸면 그 기본 토글 자체가 먹혀 체크가 하나도 안 된다
    //    (먼저 버튼·체크 쪽을 가려낸 뒤에만 `[data-qp]` 링크(직접 입력)에 한해 preventDefault 한다).
    // 🔀 [2026-12-03 3차, 사용자 요청 "버튼하나로 전체 선택해제 토글"] 두 버튼을 **한 토글
    //    버튼**으로 합쳤다 — 지금 전부 체크면 다음 클릭은 해제, 아니면 다음 클릭은 전체 선택
    //    (버튼 글자가 그 "다음에 할 일"을 보여준다).
    // 📌 [2026-12-03 3차, 사용자 요청 "선택표시 누르면 각 번호 추가로 표시해줘 — 지금은 한번에
    //    묶어서 표시해주고 있음"] [선택 표시]가 ' / '로 합친 문장 하나를 찍던 것을 — 고른 항목
    //    **각각을 별개의 표시로** 추가한다(모두 같은 자리에서 시작하되 겹치지 않게 아래로 조금씩
    //    떼어 찍는다 — 그 뒤엔 각자 자유롭게 끌어서 배치). 한 번만 다시 그리고 한 번만 저장한다
    //    (항목마다 다시 그리면 느리고, 저장도 한 번으로 묶어야 한다).
    var _docLabelNoteQuickPick = function (code, x, y, clientX, clientY, imgW, imgH) {
        var formId = (window._docState && window._docState.formId) || 'label-spec';
        var fields = _labelQuickFields(formId, code);
        // 🖱️🖱️ [2026-12-04, 사용자 요청 "각 항목을 마우스로 잡아서 이동 표시 순서 바꿀수
        //    있게 해줘"] js/19b 의 공용 "끌어서 순서 바꾸기" 가 쓰는 **같은 저장 규칙**
        //    (localStorage, 이 PC 전용)으로 순서만 재배열 — 체크박스가 걸린 줄이라 그 헬퍼의
        //    `init`(줄 전체를 draggable 로)은 안 쓴다(체크박스를 누르다 드래그로 먹힐 수
        //    있다). 아래에서 **⠿ 손잡이만** draggable 로 따로 단다.
        if (window._ddReorder) fields = window._ddReorder.order('gantt_label_qp_order_v1', fields, function (f) { return f.def.key; });
        var placeQk = null;
        var place = function (text) {
            text = String(text || '').trim();
            if (!text) { _docLabelRefresh(); return; }
            window._docLabelUndoPush(code);
            window._docLabelNotesCache[code] = window._docLabelNotesCache[code] || [];
            var nn = { x: x, y: y, text: text };
            if (placeQk && placeQk.length) nn.qk = placeQk;   // 🔄 줄마다 어느 항목인지 — 보여 줄 때 지금 값으로(_labelMarkShow)
            placeQk = null;
            window._docLabelNotesCache[code].push(nn);
            _docLabelRefresh();
            window._docLabelNotesSave(code);
        };
        var pop = document.getElementById('doc-label-note-quickpick');
        if (!pop) {
            pop = document.createElement('div');
            pop.id = 'doc-label-note-quickpick';
            pop.className = 'row-action-popup doc-noprint';
            pop.style.minWidth = '220px';
            pop.style.maxWidth = '340px';
            pop.style.padding = '6px';
            document.body.appendChild(pop);
        }
        var hov = ' onmouseover="this.style.background=\'#f1f3f5\';" onmouseout="this.style.background=\'transparent\';"';
        pop.innerHTML = fields.map(function (f, i) {
            return '<label data-qp-row data-qp-row-id="' + _esc(f.def.key) + '"' + hov + ' style="display:flex; align-items:center; gap:7px; padding:7px 10px;'
                + ' border-radius:4px; cursor:pointer; color:#333;">'
                // ⠿ [2026-12-04, 사용자 요청] 이 손잡이만 끌 수 있다(체크박스는 그대로 클릭용).
                + '<span data-qp-drag draggable="true" title="' + _esc(_t('끌어서 순서 바꾸기', 'drag to reorder')) + '"'
                + ' style="flex:none; cursor:grab; color:#adb5bd; user-select:none;"'
                + ' onclick="event.stopPropagation(); event.preventDefault();">⠿</span>'
                + '<input type="checkbox" data-qp-chk="' + i + '" style="width:14px; height:14px; margin:0; flex:none;">'
                + '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">'
                + '<b>' + _esc(f.label) + '</b><span style="color:#777; margin-left:6px;">' + _esc(f.value) + '</span></span>'
                + '</label>';
        }).join('')
        + (fields.length ? (
            '<div style="display:flex; gap:6px; padding:4px 10px 2px;">'
            + '<button type="button" data-qp-toggleall style="flex:1; padding:5px 8px; font-size:12px; border:1px solid #ced4da;'
            + ' border-radius:4px; background:#fff; cursor:pointer; color:#666;">'
            + _esc(_t('전체 선택', 'Select all')) + '</button>'
            + '</div>'
            // 🔀🔀 [2026-12-03 4차, 사용자 요청 "묶음 개별도 선택적으로 표시할수 있도록"] 고른
            //    항목을 **개별**(각자 딴 표시)로 찍을지 **묶음**(하나로 합쳐 찍기, 3차 전의
            //    옛 동작)으로 찍을지 매번 고를 수 있게 버튼 둘을 나란히 둔다 — 설정을 따로 안
            //    두고 "누르는 버튼이 곧 선택"이라 더 단순하다.
            + '<div style="display:flex; gap:6px; padding:2px 10px 4px;">'
            + '<button type="button" data-qp-place style="flex:1; padding:6px 6px; font-size:11.5px; border:1px solid #ced4da;'
            + ' border-radius:4px; background:#fff; cursor:pointer; color:var(--ui-accent,#00707d); font-weight:600;">'
            + _esc(_t('개별 표시', 'Place each')) + '</button>'
            + '<button type="button" data-qp-place-bundle style="flex:1; padding:6px 6px; font-size:11.5px; border:1px solid #ced4da;'
            + ' border-radius:4px; background:#fff; cursor:pointer; color:#666;">'
            + _esc(_t('묶음 표시', 'Place bundled')) + '</button>'
            + '</div>'
            + '<div style="border-top:1px solid #e9ecef; margin:4px 0;"></div>'
        ) : '')
        + '<a href="#" data-qp-custom' + hov + ' style="display:block; padding:7px 10px; font-size:12.5px; border-radius:4px; color:#333; text-decoration:none;">' + _esc(_t('✏️ 직접 입력…', '✏️ Type custom text…')) + '</a>';
        // 🖱️🖱️ [2026-12-04] ⠿ 손잡이만 끌 수 있게 — 체크박스·줄 전체는 그대로 클릭용으로 둔다.
        //    놓을 때 지금 줄 순서를 저장(`js/19b` 와 같은 localStorage 키 규칙, 이 PC 전용).
        (function () {
            var dragRow = null;
            [].slice.call(pop.querySelectorAll('[data-qp-drag]')).forEach(function (handle) {
                var row = handle.closest('[data-qp-row]');
                if (!row) return;
                handle.addEventListener('dragstart', function (ev4) {
                    dragRow = row;
                    row.style.opacity = '0.4';
                    ev4.dataTransfer.effectAllowed = 'move';
                    try { ev4.dataTransfer.setData('text/plain', row.getAttribute('data-qp-row-id') || ''); } catch (e4) { /* 〃 */ }
                });
                handle.addEventListener('dragend', function () {
                    row.style.opacity = '';
                    dragRow = null;
                    var order = [].slice.call(pop.querySelectorAll('[data-qp-row]')).map(function (r) { return r.getAttribute('data-qp-row-id'); });
                    try { localStorage.setItem('gantt_label_qp_order_v1', JSON.stringify(order)); } catch (e4) { /* 〃 */ }
                });
                row.addEventListener('dragover', function (ev4) {
                    if (!dragRow || dragRow === row) return;
                    ev4.preventDefault();
                    var rect = row.getBoundingClientRect();
                    var before = (ev4.clientY - rect.top) < rect.height / 2;
                    pop.insertBefore(dragRow, before ? row : row.nextSibling);
                });
                row.addEventListener('drop', function (ev4) {
                    ev4.preventDefault();
                    if (!dragRow || dragRow === row) return;
                    var rect = row.getBoundingClientRect();
                    pop.insertBefore(dragRow, (ev4.clientY - rect.top) < rect.height / 2 ? row : row.nextSibling);
                });
            });
        })();
        var toggleBtn = pop.querySelector('[data-qp-toggleall]');
        var syncToggleLabel = function () {
            if (!toggleBtn) return;
            var boxes = [].slice.call(pop.querySelectorAll('[data-qp-chk]'));
            var allChecked = boxes.length > 0 && boxes.every(function (cb) { return cb.checked; });
            toggleBtn.textContent = allChecked ? _t('전체 해제', 'Deselect all') : _t('전체 선택', 'Select all');
        };
        pop.onchange = function (ev2) {
            if (ev2.target.closest('[data-qp-chk]')) syncToggleLabel();
        };
        pop.onclick = function (ev2) {
            if (ev2.target.closest('[data-qp-toggleall]')) {
                var boxes = [].slice.call(pop.querySelectorAll('[data-qp-chk]'));
                var allChecked = boxes.length > 0 && boxes.every(function (cb) { return cb.checked; });
                boxes.forEach(function (cb) { cb.checked = !allChecked; });
                syncToggleLabel();
                return;
            }
            // 🏷️ [2026-12-04, 사용자 요청] 도안 위에 찍을 때는 `markPrefix`(기본 false=값만) —
            //    비고 자동채움이 쓰는 `notePrefix` 와 **다른 규칙**이다(위 _LABEL_QUICK_DEFS 주석).
            var markText = function (f) { return (f.def.markPrefix ? (f.label + ': ' + f.value) : f.value) || ''; };
            if (ev2.target.closest('[data-qp-place-bundle]')) {
                var checkedB = [].slice.call(pop.querySelectorAll('[data-qp-chk]')).filter(function (cb) { return cb.checked; });
                if (!checkedB.length) return;
                pop.style.display = 'none';
                // ⏎ [2026-12-04, 사용자 요청 "묶음 표시에서 / 대신 줄바꿈 적용해줘"] 한 줄로
                //    이어 붙이던 것을 줄바꿈으로 — 글자상자가 `white-space:pre-wrap` 이라
                //    `\n` 을 그대로 여러 줄로 보여준다.
                placeQk = checkedB.map(function (cb) { return fields[+cb.getAttribute('data-qp-chk')].def.key; });
                place(checkedB.map(function (cb) { return markText(fields[+cb.getAttribute('data-qp-chk')]); }).join('\n'));
                return;
            }
            if (ev2.target.closest('[data-qp-place]')) {
                var checked = [].slice.call(pop.querySelectorAll('[data-qp-chk]')).filter(function (cb) { return cb.checked; });
                if (!checked.length) return;   // 하나도 안 고르면 그대로 메뉴를 열어 둔다
                pop.style.display = 'none';
                window._docLabelNotesCache[code] = window._docLabelNotesCache[code] || [];
                // ↔️↔️ [2026-12-04, 사용자 신고 "뭉쳐서 안 보이게 — TXT 가 1열로 옆으로 길게"]
                //    세로로 쌓던 것을 **한 줄(가로)** 로 바꾼다 — 글자 길이에 맞춰 상자 너비(wem)를
                //    넉넉히 잡아(한 줄에 다 들어가게) 옆으로 이어 붙이고, 이미지 오른쪽 끝에 닿으면
                //    다음 줄로 내린다. 정확한 자리는 "나중에 사용자가 크기 맞출" 거라 대략이면 된다.
                var fontPx = (imgW && window._docLabelNoteFontPx) ? window._docLabelNoteFontPx(imgW) : 0;
                var gapFrac = (fontPx && imgW) ? (fontPx * 0.9) / imgW : 0.015;
                var rowStepFrac = (fontPx && imgH) ? Math.min(0.12, Math.max(0.03, (fontPx * 1.8) / imgH)) : 0.035;
                var curX = x, curY = y;
                checked.forEach(function (cb) {
                    var fq = fields[+cb.getAttribute('data-qp-chk')];
                    var t = String(markText(fq)).trim();
                    if (!t) return;
                    var wem = Math.max(3, Math.min(40, Math.round((t.length * 0.62 + 1) * 10) / 10));
                    var wFrac = (fontPx && imgW) ? (wem * fontPx) / imgW : 0.14;
                    if (curX + wFrac > 0.98 && curX > x) { curX = x; curY = Math.min(0.97, curY + rowStepFrac); }
                    var cx = Math.min(0.99, curX + wFrac / 2);
                    window._docLabelNotesCache[code].push({ x: cx, y: curY, wem: wem, text: t, qk: [fq.def.key] });
                    curX = curX + wFrac + gapFrac;
                });
                _docLabelRefresh();
                window._docLabelNotesSave(code);
                return;
            }
            // 체크박스·그 줄(label) 클릭은 기본 토글에 맡긴다(preventDefault 금지).
            if (ev2.target.closest('[data-qp-chk]') || ev2.target.closest('[data-qp-row]')) return;
            // ✅✅ [2026-12-04, 사용자 신고 "직접 입력에 작성하고 확인 누르면 표시되도록"] 전엔
            //    `prompt()`(브라우저 네이티브 팝업)를 썼는데, 이 앱이 열리는 일부 webview·인앱
            //    브라우저(카카오톡 등, js/11)에선 `prompt()` 가 아예 지원이 안 돼 조용히 아무
            //    반응 없이 끝나는 경우가 있다 — 사용자가 설명한 그대로 "팝업 **안에서** 글자를
            //    입력"하도록 네이티브 대화상자 없이 이 메뉴 자체에 textarea + 확인/취소를 띄운다.
            if (ev2.target.closest('[data-qp-custom]')) {
                ev2.preventDefault();
                // ⚠️⚠️ [2026-12-04, 사용자 신고 "직접 입력 커서 없고 글자 못 적음"] 아래
                //    `outerHTML` 로 이 클릭의 **대상 자신**(`<a data-qp-custom>`)을 지우고
                //    textarea 로 바꿔치기한다 — 그러면 이 클릭 이벤트가 `document` 까지
                //    거품처럼 번질 때 `ev.target` 은 이미 DOM 에서 **떨어져 나간** 그 옛
                //    `<a>` 라서 `pop.contains(ev.target)` 가 거짓이 되고, "바깥을 눌렀다"로
                //    오판해 팝업을 그 자리에서 바로 숨겨버렸다(포커스는 줬지만 그 직후 사라져
                //    커서도 타이핑도 안 먹힌 것처럼 보였다). `stopPropagation()` 으로 그
                //    거품 자체를 막는다.
                ev2.stopPropagation();
                var customA = ev2.target.closest('[data-qp-custom]');
                customA.outerHTML = '<div data-qp-custom-box style="padding:7px 10px;">'
                    + '<textarea data-qp-custom-input rows="2" style="width:100%; box-sizing:border-box; font-size:12.5px;'
                    + ' font-family:inherit; border:1px solid #ced4da; border-radius:4px; padding:5px 7px; resize:vertical;"'
                    + ' placeholder="' + _esc(_t('예: REV 정보는 영업 P/O 정보와 반드시 일치해야 함', 'Enter the note text')) + '"></textarea>'
                    + '<div style="display:flex; gap:6px; margin-top:5px;">'
                    + '<button type="button" data-qp-custom-ok style="flex:1; padding:5px 6px; font-size:11.5px; border:1px solid #ced4da;'
                    + ' border-radius:4px; background:#fff; cursor:pointer; color:var(--ui-accent,#00707d); font-weight:600;">'
                    + _esc(_t('확인', 'OK')) + '</button>'
                    + '<button type="button" data-qp-custom-cancel style="flex:1; padding:5px 6px; font-size:11.5px; border:1px solid #ced4da;'
                    + ' border-radius:4px; background:#fff; cursor:pointer; color:#666;">' + _esc(_t('취소', 'Cancel')) + '</button>'
                    + '</div></div>';
                var ta0 = pop.querySelector('[data-qp-custom-input]');
                if (ta0) ta0.focus();
                return;
            }
            if (ev2.target.closest('[data-qp-custom-cancel]')) {
                pop.style.display = 'none';
                return;
            }
            if (ev2.target.closest('[data-qp-custom-ok]')) {
                var ta1 = pop.querySelector('[data-qp-custom-input]');
                var text = ta1 ? ta1.value : '';
                pop.style.display = 'none';
                place(text);
                return;
            }
        };
        // ⌨️ [2026-12-04] textarea 안에서 Ctrl+Enter = 확인, Esc = 취소(Enter 하나는 줄바꿈으로
        //    남겨둔다 — 여러 줄 메모도 적을 수 있게).
        pop.onkeydown = function (ev3) {
            if (!ev3.target.closest('[data-qp-custom-input]')) return;
            if ((ev3.ctrlKey || ev3.metaKey) && ev3.key === 'Enter') {
                ev3.preventDefault();
                var ta2 = ev3.target;
                pop.style.display = 'none';
                place(ta2.value);
            } else if (ev3.key === 'Escape') {
                ev3.preventDefault();
                pop.style.display = 'none';
            }
        };
        // 🏭🏭 [2026-12-02 실측 버그 2] "라벨 도안" 모달은 열릴 때 `bringModalToFront`로 그때그때
        //    `window._topModalZ`를 올려 쓴다 — 세션 중 다른 모달을 몇 번 띄웠는지에 따라 9999를
        //    훌쩍 넘는다. 이 메뉴가 `.row-action-popup`의 고정 z-index(9999)만 쓰면 그 모달
        //    **뒤에** 깔려 "라벨 뒤에 나오는" 것처럼 보인다 — js/19 `_raise`와 같은 자리에서
        //    매번 새로 맨 위로 올린다.
        window._topModalZ = (window._topModalZ || 9999) + 1;
        pop.style.zIndex = String(window._topModalZ);
        pop.style.display = 'block';
        var left = Math.min(clientX, window.innerWidth - 260);
        var top = Math.min(clientY, window.innerHeight - (pop.offsetHeight || 150));
        pop.style.left = Math.max(0, left) + 'px';
        pop.style.top = Math.max(0, top) + 'px';
    };
    document.addEventListener('click', function (ev) {
        var pop = document.getElementById('doc-label-note-quickpick');
        if (pop && pop.style.display === 'block' && !pop.contains(ev.target)) pop.style.display = 'none';
    });
    // 🔲 [2026-11-18 2차, 사용자 요청] "배경 클릭하면 해제" — 마커(표시·인증마크·박스·QR/바코드)는
    //    이미지 **위에 겹친 별도 요소**라 마커를 누르면 이 핸들러가 아예 안 불린다(형제 요소라
    //    클릭이 안 거친다) — 그러니 여기 들어왔다는 것 자체가 "빈 배경을 눌렀다"는 뜻이다.
    //    선택된 게 있으면 전부 푼다. ⚠️ [2026-12-04] "표시 추가" 가 더는 이 클릭을 기다리지
    //    않는다(`_docLabelNoteArm` 이 바로 메뉴를 띄운다) — 배경 클릭의 뜻은 그대로.
    // 🔁🔁 [2026-12-04 2차, 사용자 요청 "무언가를 바꾸고 썸네일을 클릭하면 변경 이미지 반영
    //    되는데 그 클릭 기능을 라벨 도안 배경 클릭시에도 동일하게 동작하도록"] 표 썸네일
    //    클릭(`_docLabelArtModalOpen`)은 모달을 열기 **전에** `_docRender()`를 한 번 더 불러
    //    그 행 썸네일을 최신으로 맞춘다(위 2026-11-19 주석) — 모달이 이미 열려 있는 동안엔
    //    그 계기가 없어, 안에서 고치고 **닫지 않은 채** 표를 보면 썸네일이 당장은 그대로였다.
    //    배경을 누를 때도 같은 `_docRender()`를 불러 같은 효과를 낸다(모달 본문은 그대로 —
    //    `_docRender()`는 `#doc-page-body`만 다시 그리고 모달(`#doclabelart-overlay`)은 별도
    //    오버레이라 서로 안 건드린다).
    window._docLabelImgClick = function (ev, code) {
        // 🖱️🖱️ [2026-12-04, 사용자 요청 "txt 박스를 드래그해선 한번에 잡고"] 마퀴 드래그가 막
        //    끝난 그 클릭은 무시한다(`_docLabelImgMouseDown` 의 `onUp` 이 moved=true 일 때만
        //    켠다) — 안 하면 방금 드래그로 묶은 선택이 뒤이어 바로 풀린다.
        if (window._docLabelMarqueeJustMoved) { window._docLabelMarqueeJustMoved = false; return; }
        if (window._docLabelClearActiveMarkers) window._docLabelClearActiveMarkers();
        // 빈 자리를 그냥(드래그 없이) 누르면 묶음 선택도 같이 풀린다 — 흔한 편집기 동작.
        if (window._docLabelNoteBulkSel) window._docLabelNoteBulkSel[code] = {};
        if (window._docRender) window._docRender();
    };
    // 🖱️🖱️ [2026-12-04, 사용자 요청 "txt 박스를 드래그해선 한번에 잡고 글자 크기 및 위치 변경
    //    기타 기능이 적용되면 좋겠음"] 빈 배경(표시·마크·박스·QR/바코드가 없는 자리)을 눌러
    //    끌면 사각 영역을 긋고, 그 **기준점**(x,y)이 안에 든 표시(TXT, `window.
    //    _docLabelNotesCache`)를 전부 `window._docLabelNoteBulkSel[code]` 에 묶어 담는다 —
    //    그 묶음의 이동·글자크기·삭제는 이미 있는 함수들(`_docLabelNoteDragWire`·
    //    `_docLabelNoteFontAdjust`·Delete 키)이 이 선택을 그대로 읽는다. 5px 못 넘으면
    //    드래그로 안 보고 평소 배경 클릭(선택 해제)으로 둔다.
    window._docLabelMarqueeJustMoved = false;
    window._docLabelImgMouseDown = function (ev, code) {
        if (ev.button !== 0) return;
        if (window._docLabelNotePlacing === code) return;   // 표시 추가 대기 중엔 그쪽이 먼저 받는다
        if (window._docLabelCropState && window._docLabelCropState.code === code) return;   // 자르기 중도 마찬가지
        var img = document.getElementById('doclabelart-img');
        var wrapEl = img && img.parentElement;
        if (!img || !wrapEl) return;
        var r = img.getBoundingClientRect();
        var sx = ev.clientX, sy = ev.clientY;
        var moved = false, box = null;
        var onMove = function (ev2) {
            if (!moved && Math.abs(ev2.clientX - sx) < 5 && Math.abs(ev2.clientY - sy) < 5) return;
            moved = true;
            if (!box) {
                box = document.createElement('div');
                box.style.cssText = 'position:absolute; border:1px dashed #1971c2; background:rgba(25,113,194,.12); pointer-events:none; z-index:50;';
                wrapEl.appendChild(box);
            }
            var x0 = Math.min(sx, ev2.clientX), x1 = Math.max(sx, ev2.clientX);
            var y0 = Math.min(sy, ev2.clientY), y1 = Math.max(sy, ev2.clientY);
            box.style.left = (x0 - r.left) + 'px'; box.style.top = (y0 - r.top) + 'px';
            box.style.width = (x1 - x0) + 'px'; box.style.height = (y1 - y0) + 'px';
            var fx0 = Math.min(1, Math.max(0, (x0 - r.left) / r.width)), fx1 = Math.min(1, Math.max(0, (x1 - r.left) / r.width));
            var fy0 = Math.min(1, Math.max(0, (y0 - r.top) / r.height)), fy1 = Math.min(1, Math.max(0, (y1 - r.top) / r.height));
            var notes = window._docLabelNotesCache[code] || [];
            var sel = {};
            notes.forEach(function (n, ni) {
                if (n.x >= fx0 && n.x <= fx1 && n.y >= fy0 && n.y <= fy1) sel[ni] = true;
            });
            window._docLabelNoteBulkSel[code] = sel;
            if (window._docLabelMarkerSyncSelection) window._docLabelMarkerSyncSelection();
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (box && box.parentElement) box.parentElement.removeChild(box);
            if (moved) {
                window._docLabelMarqueeJustMoved = true;
                // ⚠️ 마우스를 올린 자리가 img 밖이면 click 이 아예 안 떠 이 깃발을 아무도 안 끈다
                //    — 다음 틱에 한 번 더 꺼서(이미 click 이 먼저 껐으면 그냥 false→false) 보증한다.
                setTimeout(function () { window._docLabelMarqueeJustMoved = false; }, 0);
                _docLabelRefresh();   // 하단 체크박스 목록도 선택 상태에 맞춰 같이 그린다
            }
        };
        ev.preventDefault();
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    };
    window._docLabelNoteDel = async function (code, i) {
        var list = window._docLabelNotesCache[code] || [];
        if (!list[i]) return;
        if (!confirm(_t('이 표시를 지웁니다:\n\n' + list[i].text, 'Delete this note?'))) return;
        window._docLabelUndoPush(code);
        list.splice(i, 1);
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    // ☑️🗑️ [2026-12-03, 사용자 요청 "여러 항목을 실수로 만들었는데 지우려면 하나씩 지워야 해서
    //    불편하다 — 일괄로 삭제할수 있는 기능"] 하단 표시 목록의 체크박스 선택 상태(화면 전용,
    //    서버엔 안 저장) + 선택한 것만 한 번에 지운다.
    window._docLabelNoteBulkSel = window._docLabelNoteBulkSel || {};   // code -> {idx: true}
    window._docLabelNoteBulkToggle = function (code, idx, checked) {
        var sel = window._docLabelNoteBulkSel[code] = window._docLabelNoteBulkSel[code] || {};
        if (checked) sel[idx] = true; else delete sel[idx];
        _docLabelRefresh();
    };
    window._docLabelNoteBulkToggleAll = function (code, checked) {
        var notes = window._docLabelNotesCache[code] || [];
        var sel = {};
        if (checked) notes.forEach(function (n, i) { sel[i] = true; });
        window._docLabelNoteBulkSel[code] = sel;
        _docLabelRefresh();
    };
    window._docLabelNoteBulkDelete = async function (code) {
        var sel = window._docLabelNoteBulkSel[code] || {};
        var idxs = Object.keys(sel).filter(function (k) { return sel[k]; }).map(Number);
        if (!idxs.length) return;
        var list = window._docLabelNotesCache[code] || [];
        if (!confirm(_t('선택한 표시 ' + idxs.length + '개를 지웁니다.',
                         'Delete the ' + idxs.length + ' selected note(s)?'))) return;
        window._docLabelUndoPush(code);
        var dropSet = {};
        idxs.forEach(function (i) { dropSet[i] = true; });
        window._docLabelNotesCache[code] = list.filter(function (n, i) { return !dropSet[i]; });
        window._docLabelNoteBulkSel[code] = {};
        if (window._docLabelActiveNote && window._docLabelActiveNote.code === code) window._docLabelActiveNote = null;
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    // ⠿ [2026-11-13, 사용자 요청] "마우스로 잡아서 위치 이동가능하도록 / 번호 순서 변경되도록" —
    //    목록 줄의 ⠿ 손잡이를 끌면 그 자리에 끼워 넣는다. 끄는 동안은 **얇은 파란 줄**(가벼운
    //    DOM 삽입)로만 자리를 보여주고, 실제 배열 재배치·다시 그리기는 **놓을 때 한 번만**
    //    (끄는 중 전체를 다시 그리면 텍스트칸이 매번 새로 생겨 느낌이 나쁘다).
    window._docLabelNoteReorderDrag = function (handle, code, idx) {
        var indicator = null, targetIdx = null;
        var onMove = function (ev) {
            var rows = [].slice.call(document.querySelectorAll('[data-note-list-code="' + CSS.escape(code) + '"] [data-note-row]'));
            if (!rows.length) return;
            if (!indicator) {
                indicator = document.createElement('div');
                indicator.style.cssText = 'height:2px; background:#1971c2; margin:1px 0; border-radius:1px;';
            }
            var list = rows[0].parentElement;
            var ti = rows.length;
            for (var r = 0; r < rows.length; r++) {
                var rect = rows[r].getBoundingClientRect();
                if (ev.clientY < rect.top + rect.height / 2) { ti = r; break; }
            }
            targetIdx = ti;
            if (ti < rows.length) list.insertBefore(indicator, rows[ti]);
            else list.appendChild(indicator);
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (indicator && indicator.parentElement) indicator.parentElement.removeChild(indicator);
            if (targetIdx != null && targetIdx !== idx && targetIdx !== idx + 1) {
                var arr = window._docLabelNotesCache[code] || [];
                var item = arr.splice(idx, 1)[0];
                var insertAt = targetIdx > idx ? targetIdx - 1 : targetIdx;
                arr.splice(insertAt, 0, item);
                _docLabelRefresh();
                window._docLabelNotesSave(code);
            }
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            targetIdx = null;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // ✏️ [2026-11-13, 사용자 요청] 목록 칸에서 바로 글자를 고친다(지우고 다시 찍을 필요 없게) —
    //    onchange(블러 시)만 저장한다, 입력마다 다시 그리면 타이핑 중 포커스가 날아간다.
    window._docLabelNoteTextEdit = async function (code, i, val) {
        var list = window._docLabelNotesCache[code] || [];
        if (!list[i]) return;
        var nv0 = String(val || '').trim();
        if (nv0 === String(_labelMarkShow(code, list[i])).trim()) return;   // 보이는 그대로면 고친 게 아니다
        list[i].text = nv0;
        list[i].manual = true; delete list[i].qk;   // 🔄 사람이 고친 표시는 더는 자동으로 안 바꾼다
        await window._docLabelNotesSave(code);
        _docLabelRefresh();
    };
    // ✏️✏️ [2026-11-19, 사용자 요청] "모달 하단에서 수정하지 않고도 상자(글자상자)를 더블클릭하면
    //    바로 수정 가능하도록" — 도안 위 그 글자상자 자신을 `contentEditable` 로 바꿔 그 자리에서
    //    바로 고친다. 아래 목록 textarea 는 그대로 남겨둔다(둘 다 같은 저장 함수(`_docLabelNoteTextEdit`)
    //    를 거치므로 어느 쪽으로 고쳐도 똑같이 저장된다).
    //    ⚠️ 편집 중엔 **이 칸의 mousedown 이 wrap(드래그 시작)으로 안 번지게** 막아야 한다 — 안 막으면
    //      글자를 선택하려고 안에서 클릭하는 순간 마커 전체가 같이 끌린다.
    //    ⚠️ 편집 중 Enter 는 **줄바꿈**(아래 목록 textarea 와 같은 `\n`) — contentEditable 기본
    //      동작(`<div>`/`<br>` 삽입)은 저장 형식과 안 맞아 `execCommand('insertText')` 로 직접 넣는다.
    //    ⚠️ 화살표 키 너지(마커 이동) 핸들러가 `TEXTAREA`/`INPUT` 만 걸러서 이 `<span>` 은 안 걸러졌다
    //      — 아래 화살표키 핸들러에 `isContentEditable` 체크를 같이 추가해 둬야 글자 커서 이동이
    //      마커 이동으로 가로채이지 않는다.
    window._docLabelNoteInlineEditStart = function (ev, code, idx) {
        ev.preventDefault(); ev.stopPropagation();
        var el = ev.currentTarget;
        if (!el || el.getAttribute('contenteditable') === 'true') return;
        window._docLabelClearOtherActive('note');
        window._docLabelActiveNote = { code: code, idx: idx };
        if (window._docLabelMarkerSyncSelection) window._docLabelMarkerSyncSelection();
        el.setAttribute('contenteditable', 'true');
        el.style.outline = '1px dashed #1971c2';
        el.style.outlineOffset = '1px';
        el.style.background = 'rgba(255,255,255,0.88)';
        el.style.cursor = 'text';
        el.onmousedown = function (mev) { mev.stopPropagation(); };
        el.focus();
        try {
            var range = document.createRange();
            range.selectNodeContents(el);
            var sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        } catch (e) { /* 선택 실패해도 포커스는 됨 — 편집은 그대로 된다 */ }
        var commit = function () {
            el.removeEventListener('blur', commit);
            el.removeEventListener('keydown', onKeydown);
            el.setAttribute('contenteditable', 'false');
            el.onmousedown = null;
            window._docLabelNoteTextEdit(code, idx, el.textContent);
        };
        var onKeydown = function (kev) {
            if (kev.key === 'Enter') {
                kev.preventDefault();
                document.execCommand('insertText', false, '\n');
            } else if (kev.key === 'Escape') {
                kev.preventDefault();
                el.blur();
            }
        };
        el.addEventListener('blur', commit);
        el.addEventListener('keydown', onKeydown);
    };
    // ⚡ [2026-11-13, 사용자 신고 "모달에서 수정하면 실시간으로 안 바뀜"] 타이핑하는 **즉시**
    //    도안 위 글자상자(모달·표 썸네일 둘 다)만 가볍게 고쳐 쓴다 — `_docLabelRefresh()` 는
    //    안 부른다(그러면 이 textarea 자체가 매번 다시 만들어져 포커스·커서가 날아간다).
    //    실제 저장·전체 다시 그리기는 그대로 `onchange`(블러 시)가 맡는다.
    window._docLabelNoteLivePatch = function (code, i, val) {
        var sel = '[data-note-text][data-note-code="' + CSS.escape(code) + '"][data-note-idx2="' + i + '"]';
        [].slice.call(document.querySelectorAll(sel)).forEach(function (el) { el.textContent = val; });
    };
    // ↔ [2026-11-13, 사용자 요청] "정렬 기능 추가해줘(왼쪽·가운데·오른쪽)"
    window._docLabelNoteAlignSet = async function (code, i, align) {
        var list = window._docLabelNotesCache[code] || [];
        if (!list[i]) return;
        list[i].align = align;
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    // 🗑️ [2026-11-19, 사용자 요청] "그러면 새표시 추가는 삭제해도 될것 같아" — Ctrl+C/Ctrl+V(복제)
    //    로 새 표시를 만들 수 있게 되면서, 빈 행을 바로 추가하던 이 버튼·함수는 더 안 쓴다
    //    (되돌리려면 이 커밋을 되돌릴 것). 새 표시는 ① 도안 클릭 ② 기존 표시 Ctrl+C/V 로.
    // 🔲🔲 [2026-11-18 2차, 사용자 요청] "바코드 또는 이미지 모두 기능 적용 / 배경 클릭하면 해제" —
    //    표시(note) 하나에만 있던 선택 테두리를 인증마크(mark)·박스(box)·QR·바코드(code)까지
    //    전부로 넓힌다. 네 가지는 **서로 배타적으로 하나만** 선택되게(마크를 고르면 표시 선택은
    //    풀린다) — 안 그러면 두 군데가 동시에 테두리로 보여 "지금 화살표키가 뭘 움직이는지"가
    //    애매해진다. `window._docLabelActiveNote` 는 글자크기 +/- 등 기존 기능이 그대로 읽으므로
    //    이름을 안 바꾸고, 마크·박스·코드도 **같은 모양**(`{code, idx}`)으로 나란히 둔다.
    window._docLabelClearOtherActive = function (keep) {
        if (keep !== 'note') window._docLabelActiveNote = null;
        if (keep !== 'mark') window._docLabelActiveMark = null;
        if (keep !== 'box') window._docLabelActiveBox = null;
        if (keep !== 'code') window._docLabelActiveCode = null;
    };
    window._docLabelClearActiveMarkers = function () {
        window._docLabelClearOtherActive(null);
        window._docLabelMarkerSyncSelection();
    };
    // 전체를 다시 그리지 않고(그러면 드래그 중인 `wrap`/`img` 클로저가 끊긴다) **이미 있는
    //    DOM 만** 보고 선택 테두리를 켜고 끈다. 모달이 항상 한 코드만 보여주므로 idx 만으로
    //    구분해도 충분하다. 표시(note)만 **own 테두리가 없어** 선택 시에만 둥근 모서리를
    //    같이 주고, 마크·박스·코드는 자기 테두리가 따로 있어 `border-radius` 는 건드리지 않는다
    //    (건드리면 박스의 원래 모서리 R값이 선택을 풀 때 지워진다).
    window._docLabelMarkerSyncSelection = function () {
        var bodyEl = document.getElementById('doclabelart-body');
        if (!bodyEl) return;
        // 🖱️🖱️ [2026-12-04, 사용자 요청 "txt 박스를 드래그해선 한번에 잡고"] 배경을 끌어
        //    고른 묶음(표시만 해당, `_docLabelImgMouseDown`)도 같은 점선 테두리로 —
        //    묶음 전체가 "지금 같이 다룰 대상"임을 보여준다.
        var m = window._docLabelArtModal;
        var bulkSel = (m && window._docLabelNoteBulkSel[m.code]) || {};
        [
            // 🎯🎯 [2026-12-03 2차, 사용자 신고(스크린샷) "TXT 박스에 점선 표시가 동그라미 번호에
            //    가있음"] 바로 위(1차) 판단이 틀렸다 — 원은 "독립 기준점"이라 거기 테두리를 둔
            //    것인데, 사람이 실제로 선택해 다루는 대상은 **글자상자(TXT)** 다(끌기·너비조절·
            //    더블클릭 수정이 전부 글자상자 쪽). 선택 표시를 **글자상자(`data-note-widthbox`)로
            //    되돌린다** — 이 요소는 원과 달리 permanent 한 border-radius 가 없어
            //    `radius:true`(해제 시 지움)를 써도 안전하다(원에 썼을 때만 위험했다).
            { sel: '[data-note-wrap] [data-note-widthbox]', attr: 'data-note-idx', active: window._docLabelActiveNote, radius: true, bulk: bulkSel },
            { sel: '[data-mark-wrap]', attr: 'data-mark-idx', active: window._docLabelActiveMark, radius: false },
            { sel: '[data-box-wrap]', attr: 'data-box-idx', active: window._docLabelActiveBox, radius: false },
            { sel: '[data-code-wrap]', attr: 'data-code-idx', active: window._docLabelActiveCode, radius: false }
        ].forEach(function (s) {
            [].slice.call(bodyEl.querySelectorAll(s.sel)).forEach(function (wrap) {
                var idx = Number(wrap.getAttribute(s.attr));
                var isSel = (s.active && idx === s.active.idx) || (s.bulk && s.bulk[idx]);
                wrap.style.outline = isSel ? '2px dashed #2f9e44' : 'none';
                wrap.style.outlineOffset = isSel ? '1px' : '';
                if (s.radius) wrap.style.borderRadius = isSel ? '6px' : '';
            });
        });
    };
    // 🖱 [2026-11-13, 사용자 요청] "개별 글자 위치 조정 가능" — 마커(원+글자상자)를 끌어서 옮긴다.
    //    모달에서만(표 썸네일은 보기 전용) `idle`(표시추가·자르기 중이 아닐 때)에만 건다 —
    //    그래야 "표시 추가" 클릭 대기 중에 마커를 끌다가 새 표시가 같이 찍히는 혼선이 없다.
    window._docLabelNoteDragWire = function (wrap, img, code, idx) {
        // 🖱️🫳 [2026-12-03, 사용자 신고 "TXT 마우스로 잡으면 마우스 위치로 TXT 가 튀는데"] 첫
        //    mousemove 에서 커서의 **절대** 위치로 바로 옮겨버려, 상자 한가운데가 아니라 다른
        //    자리를 눌러 끌면 그 틈만큼 "튀었다" — 이제 **잡은 순간의 커서~표시 자리 차이**를
        //    기억해 두고, 끄는 동안은 커서가 움직인 **만큼만**(델타) 더해 옮긴다.
        var moved = false, startClientX, startClientY, startX, startY;
        // 🖱️🖱️ [2026-12-04, 사용자 요청 "txt 박스를 드래그해선 한번에 잡고 글자 크기 및 위치
        //    변경 기타 기능이 적용되면 좋겠음"] 배경을 끌어 여러 표시를 한 번에 고르면
        //    (아래 `_docLabelImgMouseDown`) 그 묶음을 `window._docLabelNoteBulkSel[code]`
        //    에 담아 둔다 — 그 묶음 **안의 하나**를 잡아 끌면 묶음 전체를 같은 만큼 같이
        //    옮긴다(묶음 밖을 잡으면 평소처럼 그 하나만).
        var groupIdxs = null, groupStart = null;
        var onMove = function (ev) {
            moved = true;
            var r = img.getBoundingClientRect();
            if (groupIdxs) {
                var dxFrac = (ev.clientX - startClientX) / r.width;
                var dyFrac = (ev.clientY - startClientY) / r.height;
                var glist = window._docLabelNotesCache[code] || [];
                var gBody = document.getElementById('doclabelart-body');
                groupIdxs.forEach(function (gi) {
                    var st = groupStart[gi];
                    if (!st || !glist[gi]) return;
                    var gx = Math.min(1, Math.max(0, st.x + dxFrac));
                    var gy = Math.min(1, Math.max(0, st.y + dyFrac));
                    glist[gi].x = gx; glist[gi].y = gy;
                    var gw = gBody && gBody.querySelector('[data-note-wrap][data-note-idx="' + gi + '"]');
                    if (gw) { gw.style.left = (gx * 100) + '%'; gw.style.top = (gy * 100) + '%'; }
                });
                return;
            }
            var x = Math.min(1, Math.max(0, startX + (ev.clientX - startClientX) / r.width));
            var y = Math.min(1, Math.max(0, startY + (ev.clientY - startClientY) / r.height));
            wrap.style.left = (x * 100) + '%'; wrap.style.top = (y * 100) + '%';
            var list = window._docLabelNotesCache[code] || [];
            if (list[idx]) { list[idx].x = x; list[idx].y = y; }
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) window._docLabelNotesSave(code);
        };
        wrap.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            window._docLabelUndoPush(code);
            var bulkSel = window._docLabelNoteBulkSel[code] || {};
            var bulkIdxs = Object.keys(bulkSel).filter(function (k) { return bulkSel[k]; }).map(Number);
            if (bulkIdxs.length >= 2 && bulkIdxs.indexOf(idx) !== -1) {
                // 묶음 안의 하나를 잡았다 — 단일 선택으로 되돌리지 않고 묶음 그대로 유지한다.
                groupIdxs = bulkIdxs;
                groupStart = {};
                var list0 = window._docLabelNotesCache[code] || [];
                groupIdxs.forEach(function (gi) { if (list0[gi]) groupStart[gi] = { x: list0[gi].x, y: list0[gi].y }; });
            } else {
                groupIdxs = null;
                // 🔤 [2026-11-13 3차, 사용자 요청] "하단 박스 말고 그림 박스 클릭해도 변경 가능하게" —
                //    도안 위 마커(그림 박스)를 눌러도 글자크기 조정 대상이 되도록, 드래그 시작과
                //    동시에 이 표시를 "지금 조절 대상"으로 기억한다(실제로 끌지 않고 짧게 눌러도 된다).
                window._docLabelClearOtherActive('note');
                window._docLabelActiveNote = { code: code, idx: idx };
                window._docLabelMarkerSyncSelection();
            }
            moved = false;
            startClientX = ev.clientX; startClientY = ev.clientY;
            var list = window._docLabelNotesCache[code] || [];
            startX = (list[idx] && typeof list[idx].x === 'number') ? list[idx].x : (parseFloat(wrap.style.left) || 0) / 100;
            startY = (list[idx] && typeof list[idx].y === 'number') ? list[idx].y : (parseFloat(wrap.style.top) || 0) / 100;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 📏 [2026-11-13, 사용자 요청 "TXT 박스 가로 길이를 자유롭게 조절"] 글자상자 오른쪽 손잡이를 끌면
    //    너비가 바뀐다. **em 단위로 저장**(`n.wem`) — px 로 저장하면 글자 크기(배율)를 나중에 바꿀 때
    //    상자 비율이 틀어진다. `ev.stopPropagation()` 필수 — 안 하면 마커 끌기(위치 이동)가 같이 걸린다.
    window._docLabelNoteWidthWire = function (handle, widthBox, code, idx) {
        var startX, startW, fontPx, moved = false;
        var onMove = function (ev) {
            moved = true;
            var w = Math.max(fontPx * 3, startW + (ev.clientX - startX));
            widthBox.style.width = w + 'px'; widthBox.style.maxWidth = 'none';
            var list = window._docLabelNotesCache[code] || [];
            if (list[idx]) list[idx].wem = Math.round((w / fontPx) * 100) / 100;
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            // 🔁📐 [2026-12-04, 사용자 신고 "도안을 늘리고 줄이면 비율에 맞추어 자동 변경되어야
            //    하는데 그렇지 않음"] — 박스·마크·QR/바코드와 같은 이유로 고정 px 를 em 기반으로
            //    되돌린다(안 그러면 도안 전체를 늘릴 때 font-size 만 바뀌고 이 상자 너비는
            //    그대로 남는다).
            if (moved) { _docLabelRefresh(); window._docLabelNotesSave(code); }
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            window._docLabelUndoPush(code);
            moved = false;
            startX = ev.clientX;
            var r = widthBox.getBoundingClientRect();
            startW = r.width;
            fontPx = parseFloat(getComputedStyle(widthBox).fontSize) || 16;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 🔤 [2026-11-13, 사용자 요청] 마커(**실제 표시내용**, 2026-12-03 3차까지는 번호 원도 있었다)
    //    HTML — 모달·표 썸네일이 같은 모양을 쓰도록 한 곳에 모은다(두 벌로 두면 한쪽만 고쳐진다).
    //    ⚠️ 글자상자엔 **테두리를 안 둔다**
    //    (사용자 요청 — 배경·그림자만으로 구분). `draggable` 이면 끌 수 있게 pointer-events 를 연다.
    // 📏 [2026-11-13, 사용자 요청 "TXT 박스 가로 길이를 자유롭게 조절"] 글자상자 너비는 고정 14em 이
    //    기본값이고, 오른쪽 손잡이로 끌면 `n.wem`(글자크기 em 단위 — px 로 저장하면 글자 크기를
    //    바꿀 때마다 상자 크기가 어긋난다)에 저장돼 다음부터 그 너비로 열린다.
    var _docLabelNoteMarkersHtml = function (notes, draggable, code) {
        // 🔲 [2026-11-18, 사용자 요청] "잡았다는 의미로 외곽 박스 표시" — 지금 조절 대상
        //    (`window._docLabelActiveNote`)인 표시엔 테두리를 둘러 "이게 선택된 것"임을 눈으로
        //    보여준다. 표(`draggable===false`) 썸네일에선 끌 수 없으니 선택 표시도 안 보인다.
        var active = window._docLabelActiveNote;
        // 🖱️🖱️ [2026-12-04, 사용자 요청] 배경을 끌어 고른 묶음도 같은 점선 테두리로 표시한다
        //    (`_docLabelMarkerSyncSelection` 과 같은 기준 — 그쪽은 다시 그리지 않고 DOM 만
        //    patch, 여기는 `_docLabelRefresh()` 가 통째로 다시 그릴 때).
        var bulkSel = window._docLabelNoteBulkSel[code] || {};
        return (notes || []).map(function (n, ni) {
            var wStyle = (n.wem ? (' width:' + n.wem + 'em; max-width:none;') : ' max-width:14em;');
            var isSel = draggable && ((active && active.code === code && active.idx === ni) || bulkSel[ni]);
            var hit = draggable ? ' pointer-events:auto; cursor:grab;' : ' pointer-events:none;';
            var shown = _labelMarkShow(code, n);
            var tip = ' title="' + _esc(shown) + '"';
            // 🎯🎯 [2026-12-03, 사용자 신고 "왼쪽 목록의 썸네일은 글자 크기 위치가 맞지 않는데"]
            //    원인은 "글자상자+원" 묶음 전체를 하나로 묶어 그 중심을 `x,y`에 맞췄는데, 글자
            //    크기엔 바닥값(`Math.max(9,…)`)이 있어 좁은 썸네일에선 그 중심이 모달과 다르게
            //    밀렸던 것 — 한 번은 원을 독립 기준점으로 분리해 고쳤다.
            // 🔴 [2026-12-03 3차, 사용자 요청 "동그라미 번호는 삭제해도 될것 같음"] 그 원(번호)
            //    자체를 없앴다 — 번호를 매길 이유가 없어졌고(선택 표시도 이미 글자상자 쪽으로
            //    옮겨 뒀다), 원이 없으니 "원 반지름만큼 띄우던 간격"도 같이 없앤다. 글자상자가
            //    이제 **유일한 요소**라 `x,y`에 직접 가운데(다른 마커(마크·박스)와 같은 모양,
            //    `transform:translate(-50%,-50%)`) — 더는 두 요소의 중심이 어긋날 길이 없다.
            //    끌기(`_docLabelNoteDragWire`)는 wrap 으로 버블링만 쓰므로 그대로 동작한다.
            return '<span data-note-wrap data-note-idx="' + ni + '" style="position:absolute;'
                + ' left:' + (n.x * 100) + '%; top:' + (n.y * 100) + '%; width:0; height:0; z-index:3; pointer-events:none;">'
                + '<span data-note-widthbox data-note-idx="' + ni + '"' + tip + ' style="position:absolute; left:0; top:0;'
                + ' transform:translate(-50%,-50%); display:inline-block;' + wStyle + hit
                + (isSel ? ' outline:2px dashed #2f9e44; outline-offset:2px; border-radius:6px;' : '') + '">'
                // ⚠️⚠️ [2026-11-13, 사용자 신고 "줄바꿈 이미지에는 반영 안 됨"] `white-space:normal` 은
                //    HTML 이 원래 그런 것처럼 줄바꿈 문자(`\n`)를 **공백 하나로 뭉갠다** — 입력칸엔
                //    여러 줄로 보여도 도안 위 글자상자에선 한 줄로 이어 붙었다. `pre-wrap` 으로 바꾸면
                //    사람이 친 줄바꿈은 그대로 살리면서 칸 폭을 넘는 긴 줄만 자동으로 더 접는다.
                // ⚠️⚠️ [2026-11-13, 사용자 신고 "TXT 왼쪽 정렬 안 됨"] 모달 몸통(`#doclabelart-body`)이
                //    가운데 정렬(`text-align:center`)이라 글자상자가 그 값을 그대로 물려받았다 —
                //    `text-align` 을 **명시**해야 한다(기본 왼쪽, `n.align` 으로 가운데·오른쪽도 가능).
                // 🧹 [2026-11-13, 사용자 요청] "글 상자 테두리 음영도 삭제해줘" — 그림자 없앰.
                // ⚡ [2026-11-13, 사용자 신고 "모달에서 수정하면 실시간으로 안 바뀜"] 이 칸에
                //    `data-note-text` 를 달아 둔다 — 목록 textarea 의 `oninput` 이 전체를 다시
                //    그리지 않고(그러면 타이핑 중 포커스가 날아간다) 이 칸 **글자만** 바로 고쳐
                //    쓴다(모달·표 썸네일 둘 다, 같은 code·idx 를 가진 칸이면 전부).
                // 🔳 [2026-11-19, 사용자 요청] "글자가 서로 겹쳐서 가려지지 않도록 배경을
                //    투명으로" — 흰 배경이 거의 불투명(.94)이라 표시 두 개가 겹치면 뒤쪽 글자가
                //    통째로 가려졌다. 투명으로 바꿔 겹쳐도 둘 다 보이게 한다(겹친 자리는 글자끼리
                //    섞여 읽기 어려울 수 있지만, 최소한 한쪽이 완전히 숨어 "없는 셈" 되진 않는다).
                + '<span data-note-text data-note-code="' + _esc(code) + '" data-note-idx2="' + ni
                + '"' + (draggable ? ' ondblclick="window._docLabelNoteInlineEditStart(event,\'' + _esc(code) + '\',' + ni + ');"'
                  + ' title="' + _esc(_t('더블클릭하면 여기서 바로 고칠 수 있습니다', 'Double-click to edit here')) + '"' : '')
                // 🏷 [2026-12-03, 사용자 요청] 회색(#808080) → 보색(`--doc-label-mark`, 기본 teal 이면
                //    #800d00) — doc-hist-now 와 같은 "앱이 얹은 표시" 색이라 흑백 인쇄물과 안 섞인다.
                + ' style="display:block; background:transparent; color:var(--doc-label-mark,#800d00); font-weight:bold;'
                + ' padding:0.15em 0.45em; border-radius:0.3em; text-align:'
                + (n.align || 'left') + ';'
                + ' white-space:pre-wrap; word-break:keep-all; overflow-wrap:break-word; line-height:1.25;">'
                + _esc(shown) + '</span>'
                // 🧹 [2026-11-13, 사용자 요청] "다른 표시 추가도" — 표시(note) 쪽 너비조절 손잡이도
                //    같은 이유로 보이는 빨간 줄만 없앤다(손잡이 자체는 투명하게 남겨 그대로 끌린다).
                + (draggable ? '<span data-note-wresize title="' + _esc(_t('끌어서 너비 조절', 'drag to resize width')) + '"'
                  + ' style="position:absolute; right:-0.5em; top:0; bottom:0; width:1em; cursor:ew-resize;'
                  + ' z-index:2; pointer-events:auto;"></span>' : '')
                + '</span>'
                + '</span>';
        }).join('');
    };
    // 🔤🔤 [2026-11-13 2차, 사용자 요청] "클릭한 글자만 확대 축소 가능하도록 개별 조정해줘" —
    //    이전엔 코드(라벨) 하나에 배율 하나라 글자 전부가 같이 커졌다. 이제 배율을 **그 표시
    //    객체 자신**(`note.fontScale`)에 저장 — "마지막으로 커서를 둔 입력칸"(특수문자 넣기와
    //    같은 `window._docLabelActiveTextarea`)이 곧 "지금 조절 대상"이다.
    // 🔤 [2026-11-13 3차, 사용자 신고 "+/- 한번 누르면 선택이 자동으로 풀리는데"] 이전엔 매번
    //    `window._docLabelActiveTextarea`(DOM 엘리먼트 참조)에서 다시 idx 를 풀었는데, 이 함수가
    //    끝에서 부르는 `_docLabelRefresh()` 가 그 textarea 자체를 새로 만들어 버려 **다음 클릭부터
    //    참조가 끊겼다**. 이제 `window._docLabelActiveNote`(순수 `{code,idx}` 데이터, 재렌더에도
    //    안 끊김)를 기준으로 삼아 +/- 를 연속으로 눌러도 선택이 유지된다.
    window._docLabelNoteFontAdjust = function (code, dir) {
        var list = window._docLabelNotesCache[code] || [];
        // 🖱️🔤 [2026-12-04, 사용자 요청 "txt 박스를 드래그해선 한번에 잡고 글자 크기 및 위치
        //    변경 기타 기능이 적용되면 좋겠음"] 2개 이상 묶어 고른 상태면(배경 드래그 또는
        //    아래 체크박스 목록) 그 묶음 전부를 같이 키우고/줄인다 — 단일 선택이 없을 때만
        //    묶음을 본다(평소 하나를 고른 동작은 그대로).
        var bulkSel = window._docLabelNoteBulkSel[code] || {};
        var bulkIdxs = Object.keys(bulkSel).filter(function (k) { return bulkSel[k]; }).map(Number);
        var active = window._docLabelActiveNote;
        var idx = (active && active.code === code) ? active.idx : NaN;
        if (bulkIdxs.length >= 2 && (isNaN(idx) || bulkIdxs.indexOf(idx) !== -1)) {
            window._docLabelUndoPush(code);
            bulkIdxs.forEach(function (gi) {
                if (!list[gi]) return;
                var cur = list[gi].fontScale || 1;
                list[gi].fontScale = Math.max(0.5, Math.min(3, Math.round((cur + dir * 0.15) * 100) / 100));
            });
            _docLabelRefresh();
            window._docLabelNotesSave(code);
            return;
        }
        if (isNaN(idx) || !list[idx]) {
            _toast('⚠️ ' + _t('먼저 글자 크기를 바꿀 표시(입력칸 또는 도안 위 그림 박스)를 한 번 눌러주세요.', 'Click a note field or its marker on the drawing first.'), 'error');
            return;
        }
        window._docLabelUndoPush(code);
        var cur = list[idx].fontScale || 1;
        var next = Math.max(0.5, Math.min(3, Math.round((cur + dir * 0.15) * 100) / 100));
        list[idx].fontScale = next;
        _docLabelRefresh();
        window._docLabelNotesSave(code);
    };
    // px = 이미지 표시폭 × 3.2% — 3.2%는 보기 좋은 값으로 고른 기준 상수(배율 없음, 글자상자·
    //    마크·박스·QR/바코드가 전부 같이 쓰는 **공통 바닥**). 글자 하나만 커지는 건
    //    `_docLabelNoteTextFontPx`(각 표시 자신의 `fontScale`)가 따로 맡는다.
    window._docLabelNoteFontPx = function (imgWidthPx) {
        return Math.max(9, Math.round((imgWidthPx || 0) * 0.032));
    };
    window._docLabelNoteTextFontPx = function (imgWidthPx, note) {
        var scale = (note && note.fontScale) || 1;
        return Math.max(9, Math.round((imgWidthPx || 0) * 0.032 * scale));
    };
    // 🔴 [2026-12-03 3차, 사용자 요청 "동그라미 번호는 삭제해도 될것 같음"] 번호 원 자체를
    //    없애서 `_docLabelCircleFontPx`(번호 원 전용 고정 크기)도 같이 지웠다 — 쓰는 곳이
    //    여기 하나뿐이라 안전하게 뗄 수 있었다.
    // wrap(표시·마크·박스를 담은 상위 엘리먼트)의 각 em 기준 엘리먼트에 계산된 px 를 적는다.
    // ⚠️⚠️ [2026-11-13, 사용자 신고 "도표 이미지에는 박스 크기가 연동되지 않음"] 처음엔 `[data-note-wrap]`
    //    만 대상이었다 — 인증마크·박스는 이미지 폭이 바뀌어도 그대로라 비율이 안 맞았다. 셋 다
    //    **같은 px**(이미지 폭 기준)를 받게 셀렉터를 넓혔다.
    window._docLabelNotesApplyFont = function (bodyEl, img, code, widthPxOverride) {
        if (!bodyEl || !img) return;
        var w = widthPxOverride || img.getBoundingClientRect().width;
        if (!w) return;
        var px = window._docLabelNoteFontPx(w);
        // 마크·박스·QR/바코드는 `fontScale` 이 없는 종류라 공통 바닥(px)을 그대로.
        [].slice.call(bodyEl.querySelectorAll('[data-mark-wrap], [data-box-wrap], [data-code-wrap]'))
            .forEach(function (el) { el.style.fontSize = px + 'px'; });
        var notesArr = window._docLabelNotesCache[code] || [];
        // 📏📏 [2026-12-04, 사용자 요청 "글자 크기를 키우면 점선 박스도 글자 크기와 비례적으로
        //    커져서 글자가 1행을 유지하도록"] 전엔 표시(note)의 **wrap**(너비박스가 `wem em`을
        //    읽는 그 조상)도 공통 바닥(px)에 고정해 두고 글자(`[data-note-text]`)만 그 표시의
        //    `fontScale`로 커졌다 — 그래서 글자를 키우면 너비는 그대로인 채 글자만 커져 2행으로
        //    접혔다(선택 중엔 그 너비박스에 초록 점선 테두리가 보인다). wrap 의 font-size도
        //    **같은 `fontScale`**(`_docLabelNoteTextFontPx`, 글자와 완전히 같은 값)로 맞추면
        //    `wem em` 너비가 글자와 같은 비율로 같이 커져 1행 그대로 유지된다. (다른 표시를
        //    밀어내는 것에 대한 옛 우려는 — 표시마다 `x,y`가 독립 좌표라 애초에 서로 안 민다.)
        [].slice.call(bodyEl.querySelectorAll('[data-note-wrap]')).forEach(function (el) {
            var ni = Number(el.getAttribute('data-note-idx'));
            var n = notesArr[ni];
            el.style.fontSize = window._docLabelNoteTextFontPx(w, n) + 'px';
        });
        [].slice.call(bodyEl.querySelectorAll('[data-note-text]')).forEach(function (el) {
            var ni = Number(el.getAttribute('data-note-idx2'));
            var n = notesArr[ni];
            el.style.fontSize = window._docLabelNoteTextFontPx(w, n) + 'px';
        });
    };
    // 🔧 [2026-11-12 11차, 사용자 요청] 크기 조정 — 모달 안 이미지 우하단 손잡이를 끌면 크기를
    //    바꾼다. 표시(notes)와 **같은 사이드카**(`<코드>.notes.json`)에 `size:{w,h}` 로 같이
    //    저장한다(공용 자료라 다음에 열 때도, 다른 프로젝트에서도 그 크기 그대로 보인다).
    // 📐 [2026-11-13, 사용자 요청] "비율 고정" 체크(`_docLabelAspectLock`, 전역 — 모달·표 썸네일이
    //    같이 쓴다) — 켜져 있으면 가로로 끈 만큼만 보고 세로는 **끌기 시작 시점의 가로세로 비율**
    //    로 따라간다(세로로도 끌 수는 있지만 무시 — 가로 하나만 보면 된다). 꺼져 있으면 예전처럼
    //    가로·세로를 각각 끈 대로.
    // ⚠️ `onResize(wPx)` 는 끄는 **동안** 실시간으로 불린다(선택) — 표시 글자 크기가 이미지 폭을
    //    따라가는 걸 눈으로 바로 보려면, 다 끌고 놓을 때까지 기다리지 말고 끄는 중에도 갱신해야 한다.
    window._docLabelSizeWire = function (handle, img, code, onResize) {
        var startX, startY, startW, startH, ratio, moved = false;
        var onMove = function (ev) {
            moved = true;
            var w = Math.max(80, startW + (ev.clientX - startX));
            var h = window._docLabelAspectLock ? Math.max(60, Math.round(w / ratio))
                                                : Math.max(60, startH + (ev.clientY - startY));
            img.style.width = w + 'px'; img.style.height = h + 'px';
            img.style.maxWidth = 'none'; img.style.maxHeight = 'none';
            window._docLabelSizeCache[code] = { w: Math.round(w), h: Math.round(h) };
            if (onResize) onResize(w);
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) window._docLabelNotesSave(code);
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            startX = ev.clientX; startY = ev.clientY;
            var r = img.getBoundingClientRect();
            startW = r.width; startH = r.height;
            // ⚠️⚠️ [2026-11-13, 사용자 신고 "비율 및 얼라인 안 맞음"] **지금 렌더된 박스**의 비율이
            //    아니라 **이미지 원본**(naturalWidth/Height)의 비율로 고정한다 — 모달 따로·표
            //    썸네일 따로 각자 드래그 시점의 "그때 보이던" 비율을 캡처하면, 한쪽이 예전에
            //    비율 고정 없이 한 번이라도 눌려 비틀어져 있었을 때 그 비틀어진 비율이 그대로
            //    "기준"이 돼 새로 끌어도 둘이 서로 다른 비율로 갈라진다. 원본 기준이면 **항상
            //    같은 값**이라 모달·표가 반드시 같은 비율로 되돌아온다(자가 교정).
            ratio = (img.naturalWidth && img.naturalHeight) ? (img.naturalWidth / img.naturalHeight) : (startW / startH || 1);
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    window._docLabelSizeReset = async function (code) {
        window._docLabelSizeCache[code] = null;
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    // 📏 [2026-11-13] 표 썸네일용 — 같은 방식이지만 **가로는 열 폭을 못 넘게 묶는다**(430px, 11차에
    //    도안을 표 안에 직접 넣었다가 열이 깨졌던 사고의 재발 방지 — 세로는 행이 늘어나도 그만이라 안 묶는다).
    window._docLabelThumbSizeWire = function (handle, img, code, onResize) {
        var startX, startY, startW, startH, ratio, moved = false;
        var onMove = function (ev) {
            moved = true;
            var w = Math.max(40, Math.min(430, startW + (ev.clientX - startX)));
            var h = window._docLabelAspectLock ? Math.max(30, Math.round(w / ratio))
                                                : Math.max(30, startH + (ev.clientY - startY));
            img.style.width = w + 'px'; img.style.height = h + 'px';
            img.style.maxWidth = 'none'; img.style.maxHeight = 'none';
            window._docLabelThumbSizeCache[code] = { w: Math.round(w), h: Math.round(h) };
            if (onResize) onResize(w);
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) window._docLabelNotesSave(code);
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            startX = ev.clientX; startY = ev.clientY;
            var r = img.getBoundingClientRect();
            startW = r.width; startH = r.height;
            // ⚠️⚠️ 위 `_docLabelSizeWire`(모달)와 같은 이유 — 렌더된 박스가 아니라 이미지 원본 비율.
            ratio = (img.naturalWidth && img.naturalHeight) ? (img.naturalWidth / img.naturalHeight) : (startW / startH || 1);
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    window._docLabelThumbSizeReset = async function (code) {
        window._docLabelThumbSizeCache[code] = null;
        _docLabelRefresh();
        await window._docLabelNotesSave(code);
    };
    // ✂️ [2026-11-12 9차, 사용자 요청] 도안 배경 잘라내기 — 드래그로 사각형을 고르면 그 안쪽만
    //    남긴다(캔버스로 잘라서 **같은 공용 파일을 덮어쓴다** — 다른 프로젝트도 보는 자료라
    //    "이 잘린 모습이 맞다"는 정정은 전부에게 적용돼야 한다). ⚠️ 자른 범위 밖에 있던 표시
    //    (📍)는 더 이상 그 도안 위 어디도 가리키지 못해 지워지고, 안에 있던 표시는 새 비율
    //    좌표로 다시 맞춘다.
    window._docLabelCropState = window._docLabelCropState || null;   // {code, sel:{x0,y0,x1,y1}|null}
    window._docLabelCropArm = function (code) {
        window._docLabelNotePlacing = null;   // 표시 찍기와 동시에 켜지면 혼란스럽다 — 하나만
        window._docLabelCropState = { code: code, sel: null };
        _docLabelRefresh();
    };
    window._docLabelCropCancel = function () {
        window._docLabelCropState = null;
        _docLabelRefresh();
    };
    // 렌더 직후(`_docRender` 끝) 한 번만 불린다 — 매번 `innerHTML` 을 통째로 새로 만들어서
    // 옛 리스너는 엘리먼트와 함께 이미 사라졌다(따로 떼어낼 필요가 없다).
    window._docLabelCropWire = function (img) {
        var state = window._docLabelCropState;
        if (!state) return;
        var wrap = img.parentElement;
        var box = null, start = null;
        var toFrac = function (ev) {
            var r = img.getBoundingClientRect();
            return { x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)),
                     y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)) };
        };
        var onMove = function (ev) {
            if (!start) return;
            var p = toFrac(ev);
            var x0 = Math.min(start.x, p.x), x1 = Math.max(start.x, p.x);
            var y0 = Math.min(start.y, p.y), y1 = Math.max(start.y, p.y);
            if (!box) {
                box = document.createElement('div');
                box.className = 'doc-noprint';
                box.style.cssText = 'position:absolute; border:2px dashed #1971c2; border-radius:3px; background:rgba(25,113,194,.15); pointer-events:none;';
                wrap.appendChild(box);
            }
            box.style.left = (x0 * 100) + '%'; box.style.top = (y0 * 100) + '%';
            box.style.width = ((x1 - x0) * 100) + '%'; box.style.height = ((y1 - y0) * 100) + '%';
            state.sel = { x0: x0, y0: y0, x1: x1, y1: y1 };
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            var hadSel = start && box;
            start = null;
            if (hadSel) _docLabelRefresh();   // "적용" 버튼을 보이게 — 드래그 중엔 다시 안 그린다(끊기지 않게)
        };
        img.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            start = toFrac(ev);
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // ⚠️⚠️ [2026-11-12 11차, 사용자 신고 "자르기 적용 눌렀는데 아무 반응 없음"] 이전엔 try/catch
    //    가 없어서 중간 어느 단계든(fetch·이미지 로딩·canvas·업로드) 예외가 나면 **토스트 한 줄도
    //    없이 조용히 멈췄다** — 그게 "아무 반응 없음"의 정체였다. 이제 뭐가 나든 토스트로 드러난다.
    window._docLabelCropApply = async function () {
        var state = window._docLabelCropState;
        if (!state || !state.sel) return;
        var code = state.code, sel = state.sel;
        if ((sel.x1 - sel.x0) < 0.02 || (sel.y1 - sel.y0) < 0.02) {
            _toast('⚠️ ' + _t('선택한 영역이 너무 작습니다 — 다시 드래그해 주세요.', 'Selection too small — drag again.'), 'error');
            return;
        }
        var artFile = window._docLabelArtIndex && window._docLabelArtIndex[code];
        if (!artFile) { _toast('⚠️ ' + _t('도안을 찾을 수 없습니다.', 'Artwork not found.'), 'error'); return; }
        _toast('⏳ ' + _t('자르는 중…', 'Cropping…'), 'info');
        try {
            var url = BACKEND + '/doc/get?folder=' + encodeURIComponent(_LABEL_ART_FOLDER) + '&name=' + encodeURIComponent(artFile)
                + '&_cb=' + Date.now();   // ⚠️ 캔버스로 읽으려면 브라우저 캐시의 옛 그림이 아니라 지금 파일이어야 한다
            var img = new Image();
            // ⚠️⚠️ [실측 버그] `crossOrigin` 을 `src` **전에** 안 주면 — 백엔드가 CORS 헤더를 이미
            //    돌려주고 있어도(`kortek_backend.py` 전역 CORS) — 브라우저가 이 이미지를 "오염된"
            //    것으로 표시해 `canvas.toBlob()` 이 SecurityError 로 죽는다(앱과 백엔드가 다른 포트,
            //    즉 다른 출처라서). 속성을 먼저 선언해야 CORS 모드로 다시 받아온다.
            img.crossOrigin = 'anonymous';
            var loaded = await new Promise(function (resolve) {
                img.onload = function () { resolve(true); };
                img.onerror = function () { resolve(false); };
                img.src = url;
            });
            if (!loaded) { _toast('⚠️ ' + _t('이미지를 불러오지 못했습니다.', 'Could not load the image.'), 'error'); return; }
            var sx = Math.round(sel.x0 * img.naturalWidth), sy = Math.round(sel.y0 * img.naturalHeight);
            var sw = Math.max(1, Math.round((sel.x1 - sel.x0) * img.naturalWidth));
            var sh = Math.max(1, Math.round((sel.y1 - sel.y0) * img.naturalHeight));
            var canvas = document.createElement('canvas');
            canvas.width = sw; canvas.height = sh;
            canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
            var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
            if (!blob) { _toast('⚠️ ' + _t('자르기에 실패했습니다.', 'Crop failed.'), 'error'); return; }
            if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
            // ⚠️ 항상 .png 로 저장한다(canvas.toBlob 기본) — 원본 확장자가 .jpeg 였으면 그 옛 파일은
            //    NAS 에 그대로 남지만(공용 폴더는 안 지운다) 인덱스가 새 .png 파일을 가리켜 화면엔 안 보인다.
            var fname = code + '.png';
            var res = await window._dgUploadBlob(_LABEL_ART_FOLDER, fname, blob, { forceOverwrite: true });
            if (!res.ok) { _toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Could not save: ') + (res.error || ''), 'error'); return; }
            window._docLabelArtIndex[code] = fname;
            _docLabelBumpVer(code);
            // 📍 잘린 범위 밖의 표시는 더 이상 가리킬 자리가 없어 지운다 — 안쪽 것은 새 비율로 다시 맞춘다
            var notes = window._docLabelNotesCache[code] || [];
            var kept = [], dropped = 0;
            notes.forEach(function (n) {
                if (n.x >= sel.x0 && n.x <= sel.x1 && n.y >= sel.y0 && n.y <= sel.y1) {
                    kept.push({ x: (n.x - sel.x0) / (sel.x1 - sel.x0), y: (n.y - sel.y0) / (sel.y1 - sel.y0), text: n.text });
                } else dropped++;
            });
            window._docLabelNotesCache[code] = kept;
            window._docLabelSizeCache[code] = null;   // 잘렸으니 가로세로 비율이 달라진다 — 기본 크기로
            await window._docLabelNotesSave(code);
            window._docLabelCropState = null;
            _toast('✅ ' + _t('잘라서 저장했습니다' + (dropped ? ' (표시 ' + dropped + '개는 범위 밖이라 지워졌습니다)' : '.'),
                              'Cropped and saved.'), 'success');
            _docLabelRefresh();
        } catch (e) {
            _toast('⚠️ ' + _t('자르기 중 오류가 났습니다: ', 'Crop failed: ') + (e && e.message || e), 'error');
        }
    };
    // ⟲⟳ [2026-11-13, 사용자 요청] 회전 — 90도씩, 자르기와 같은 방식으로 **같은 공용 파일을
    //    덮어쓴다**(캔버스에 돌려 그려 저장 — 화면에만 CSS 로 돌리면 표시(notes)·크기 손잡이의
    //    좌표 계산이 전부 따로 틀어진다). 표시는 같은 90도로 좌표를 맞추고, 가로세로가
    //    바뀌었으니 크기는 기본값으로 되돌린다(자르기와 같은 이유).
    window._docLabelRotate = async function (code, dir) {
        var artFile = window._docLabelArtIndex && window._docLabelArtIndex[code];
        if (!artFile) { _toast('⚠️ ' + _t('도안을 찾을 수 없습니다.', 'Artwork not found.'), 'error'); return; }
        _toast('⏳ ' + _t('회전하는 중…', 'Rotating…'), 'info');
        try {
            var url = BACKEND + '/doc/get?folder=' + encodeURIComponent(_LABEL_ART_FOLDER) + '&name=' + encodeURIComponent(artFile)
                + '&_cb=' + Date.now();
            var img = new Image();
            img.crossOrigin = 'anonymous';
            var loaded = await new Promise(function (resolve) {
                img.onload = function () { resolve(true); };
                img.onerror = function () { resolve(false); };
                img.src = url;
            });
            if (!loaded) { _toast('⚠️ ' + _t('이미지를 불러오지 못했습니다.', 'Could not load the image.'), 'error'); return; }
            var w = img.naturalWidth, h = img.naturalHeight;
            var canvas = document.createElement('canvas');
            canvas.width = h; canvas.height = w;
            var ctx = canvas.getContext('2d');
            if (dir > 0) {                 // ⟳ 시계방향 90도
                ctx.translate(h, 0);
                ctx.rotate(Math.PI / 2);
            } else {                       // ⟲ 반시계방향 90도
                ctx.translate(0, w);
                ctx.rotate(-Math.PI / 2);
            }
            ctx.drawImage(img, 0, 0);
            var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
            if (!blob) { _toast('⚠️ ' + _t('회전에 실패했습니다.', 'Rotation failed.'), 'error'); return; }
            if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
            var fname = code + '.png';
            var res = await window._dgUploadBlob(_LABEL_ART_FOLDER, fname, blob, { forceOverwrite: true });
            if (!res.ok) { _toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Could not save: ') + (res.error || ''), 'error'); return; }
            window._docLabelArtIndex[code] = fname;
            _docLabelBumpVer(code);
            var notes = window._docLabelNotesCache[code] || [];
            var rotated = notes.map(function (n) {
                return dir > 0
                    ? { x: 1 - n.y, y: n.x, text: n.text }      // 시계방향: (x,y) → (1-y, x)
                    : { x: n.y, y: 1 - n.x, text: n.text };     // 반시계방향: (x,y) → (y, 1-x)
            });
            window._docLabelNotesCache[code] = rotated;
            window._docLabelSizeCache[code] = null;   // 가로세로가 바뀌었으니 기본 크기로
            await window._docLabelNotesSave(code);
            _toast('✅ ' + _t('회전해서 저장했습니다.', 'Rotated and saved.'), 'success');
            _docLabelRefresh();
        } catch (e) {
            _toast('⚠️ ' + _t('회전 중 오류가 났습니다: ', 'Rotation failed: ') + (e && e.message || e), 'error');
        }
    };
    // 📤 [2026-11-13, 사용자 요청 "PPT 같은 연결프로그램으로 라벨 도안을 완성하고 이미지를 도표로
    //    옮기는 방법도 가능할까?"] — 가능하다: SAP 검색을 안 거치고 **로컬 파일을 바로** 공용
    //    도안(`라벨도안/<코드>.<ext>`)으로 올린다. PPT·Illustrator 등에서 완성한 뒤 PNG/JPG 로
    //    내보내 여기로 올리면 끝 — 크기조절·자르기·회전·표시 추가는 그 뒤 모달에서 그대로 쓴다.
    window._docLabelArtUploadPick = function (code, formId, idx) {
        if (!code) { _toast('⚠️ ' + _t('코드를 먼저 적으세요.', 'Enter the code first.'), 'error'); return; }
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = function () { if (inp.files && inp.files[0]) window._docLabelArtUploadApply(code, inp.files[0], formId, idx); };
        inp.click();
    };
    // 🗂️ [2026-11-13, 사용자 요청] "등록된 여러개 중 선택해서 사용" — 고르기 줄을 펼치고/접고,
    //    고른 파일을 이 줄(`it.artFile`)에만 고정한다. 다른 줄·다른 프로젝트는 영향받지 않는다.
    window._docLabelArtPickOpen = window._docLabelArtPickOpen || {};
    window._docLabelArtPickToggle = function (key, ev) {
        if (ev) ev.stopPropagation();   // 같은 클릭이 바로 아래 document 리스너에 다시 잡혀 즉시 닫히지 않게
        var opening = !window._docLabelArtPickOpen[key];
        window._docLabelArtPickOpen = {};   // 다른 줄에 열려 있던 것도 같이 접는다(한 번에 하나만)
        if (opening) window._docLabelArtPickOpen[key] = true;
        window._docRender();
    };
    // 🖱️ [2026-11-13, 사용자 요청] "등록된 선택 상태는 다른곳 클릭하면 숨겨져야하는데" —
    //    고르기 목록 **바깥**을 누르면 닫는다(`data-art-pick` 안쪽 클릭은 제외 — 썸네일
    //    고르기·삭제 자신이 먼저 처리되게).
    document.addEventListener('click', function (ev) {
        var open = window._docLabelArtPickOpen;
        if (!open || !Object.keys(open).some(function (k) { return open[k]; })) return;
        if (ev.target && ev.target.closest && ev.target.closest('[data-art-pick]')) return;
        window._docLabelArtPickOpen = {};
        window._docRender();
    });
    window._docLabelArtPick = function (formId, idx, fname) {
        var it = (_docData(formId).labelItems || [])[idx];
        if (!it) return;
        it.artFile = fname;
        _markDirty();
        window._docRender();
    };
    // 🗑️ [2026-11-13, 사용자 요청] "상제(삭제)도 가능하게 해줘 직접등록 후" — 여러 개 등록된
    //    것 중 하나를 완전히 지운다(공용 자료라 같은 코드를 쓰는 다른 줄·다른 프로젝트에서도
    //    사라짐 — 확인창에서 밝힌다). 이 줄·다른 줄의 `it.artFile` 이 지운 파일을 가리키고
    //    있어도 **따로 손댈 필요 없다** — 표/모달 둘 다 artFile 이 그룹에 실제로 있는지
    //    매번 확인하고 없으면 기본값으로 저절로 돌아간다(이미 있는 안전장치 재사용).
    window._docLabelArtDelete = async function (code, fname) {
        if (!confirm(_t('이 등록된 도안을 완전히 지웁니다 — 같은 코드를 쓰는 다른 줄·다른 프로젝트에서도 사라집니다.',
                         'This deletes the registered artwork for good — it disappears for every row/project sharing this code.'))) return;
        if (!window._dsDelete) { _toast('⚠️ ' + _t('삭제 기능을 불러오지 못했습니다.', 'Delete unavailable.'), 'error'); return; }
        // ⚠️ `_dsDelete`(js/48)는 `_dgUploadBlob` 과 달리 실패를 `{ok:false}` 로 돌려주지 않고
        //    **예외를 던진다**(`_api` 의 계약) — 여기서 잡지 않으면 토스트 없이 조용히 실패한다.
        try {
            await window._dsDelete(_LABEL_ART_FOLDER, fname);
        } catch (e) {
            _toast('⚠️ ' + _t('지우지 못했습니다: ', 'Could not delete: ') + (e && e.message || e), 'error'); return;
        }
        var group = (window._docLabelArtGroups && window._docLabelArtGroups[code]) || [];
        group = group.filter(function (g) { return g.name !== fname; });
        window._docLabelArtGroups[code] = group;
        if (window._docLabelArtIndex) {
            if (group.length) window._docLabelArtIndex[code] = group[0].name;
            else delete window._docLabelArtIndex[code];
        }
        _docLabelBumpVer(code);
        _toast('✅ ' + _t('지웠습니다: ' + fname, 'Deleted: ' + fname), 'success');
        window._docRender();
    };
    // 🗂️ [2026-11-13, 사용자 요청] "직접 만들어서 올리면 코드 매칭해서 올리고, 다른 사용자·다른
    //    프로젝트에서 그 코드로 조회하면 등록된 여러개 중 선택해서 쓸 수 있게" — 더 이상 같은
    //    코드의 기존 파일을 덮어쓰지 않는다. `<코드>__<uid>.<ext>` 로 나란히 추가 등록한다
    //    (uid 는 시각 기반, 충돌 걱정 없음). `formId|idx` 가 주어지면 **지금 이 줄에만** 새로
    //    올린 파일을 바로 쓰도록 `it.artFile` 을 같이 세팅한다(다른 줄·다른 프로젝트는 그대로
    //    자기가 고른/기본값을 쓴다).
    window._docLabelArtUploadApply = async function (code, file, formId, idx) {
        if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
        var ext = (String(file.name || '').split('.').pop() || 'png').toLowerCase();
        if (!/^(png|jpg|jpeg|gif|bmp|webp)$/.test(ext)) ext = 'png';
        var fname = code + '__' + Date.now().toString(36) + '.' + ext;
        _toast('⏳ ' + _t('올리는 중…', 'Uploading…'), 'info');
        var res = await window._dgUploadBlob(_LABEL_ART_FOLDER, fname, file, { forceOverwrite: true });
        if (!res.ok) { _toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Could not save: ') + (res.error || ''), 'error'); return; }
        window._docLabelArtIndex = window._docLabelArtIndex || {};
        window._docLabelArtIndex[code] = fname;   // 방금 올린 것을 당장의 기본 표시로
        window._docLabelArtGroups = window._docLabelArtGroups || {};
        window._docLabelArtGroups[code] = [{ name: fname, mtime: new Date().toISOString() }]
            .concat((window._docLabelArtGroups[code] || []).filter(function (g) { return g.name !== fname; }));
        if (formId && idx != null) {
            var it = (_docData(formId).labelItems || [])[idx];
            if (it) it.artFile = fname;   // 이 줄만 방금 올린 파일을 쓰도록 고정
        }
        _docLabelBumpVer(code);
        // ⚠️ 표시·마크·박스·직선·크기는 아직 **코드 단위**로 공유된다(파일 단위 분리는 다음 과제) —
        // 완전히 새 디자인일 수 있으니 크기만은 기본값으로 돌려 비율이 안 맞는 채로 안 보이게 한다.
        window._docLabelSizeCache[code] = null;
        window._docLabelThumbSizeCache[code] = null;
        await window._docLabelNotesSave(code);
        _toast('✅ ' + _t('공용 라벨 도안(' + _LABEL_ART_FOLDER + ')에 새로 등록했습니다: ' + fname
                          + '(기존에 등록된 다른 도안은 그대로 남아 있습니다 — 조회 시 고를 수 있습니다)',
                          'Registered as a new shared artwork (earlier ones for this code are kept — pick among them when looking up).'), 'success');
        _docLabelRefresh();
    };
    // 🖼️🔍 [2026-11-12 11차, 사용자 요청 "문서 기본 양식 반영"] 표시·자르기·크기조절 전용 모달 —
    //    실제 문서(스크린샷)는 도안 칸이 작고 규격/코드/부착위치가 좁은 글자 칸으로 옆에 나란하다.
    //    그 모양을 지키려고 메인 표의 썸네일은 항상 **고정된 작은 크기**로 두고, 편집은 표와
    //    완전히 분리된 이 오버레이에서만 한다(다른 문서 모달과 같은 `_makeDraggable` 틀).
    window._docLabelArtModalOpen = function (formId, idx) {
        var it = (_docData(formId).labelItems || [])[idx];
        var code = String((it && it.code) || '').trim();
        // 🗂️ [2026-11-13] 표 썸네일이 보여주는 것과 같은 파일을 모달도 보여준다 — 이 줄이
        //    고른 게 있으면(`it.artFile`) 그걸, 없으면 기본(가장 최근 등록분)을.
        var artGroup = (window._docLabelArtGroups && code) ? (window._docLabelArtGroups[code] || []) : [];
        var pickedStillThere = it && it.artFile && artGroup.some(function (g) { return g.name === it.artFile; });
        var artFile = pickedStillThere ? it.artFile : (code && window._docLabelArtIndex && window._docLabelArtIndex[code]);
        if (!artFile) {
            _toast('⚠️ ' + _t('도안이 없습니다 — 먼저 🔍 로 찾아서 저장하세요.', 'No artwork yet — find and save one first.'), 'error');
            return;
        }
        window._docLabelArtModal = { formId: formId, idx: idx, code: code, artFile: artFile };
        if (window._docLabelNotesCache[code] === undefined) window._docLabelNotesLoad(code);
        // 🔁 [2026-11-19, 사용자 요청] "무언가를 바꾸고 나서 썸네일을 클릭하면 바뀌어야 되는데
        //    (현재 Document 페이지 버튼을 누르면 바뀜 기능 동일하게 적용)" — 다른 자리에서 고친
        //    내용이 아직 표 썸네일엔 안 옮겨졌을 수 있으니(위 레이스 컨디션 수정과는 별개로,
        //    **클릭 자체**가 항상 최신으로 맞추는 확실한 계기가 되도록) 모달을 열기 **전에**
        //    표를 한 번 더 그린다. 썸네일을 가진 바로 이 행도 같이 새로고침된다.
        if (window._docRender) window._docRender();
        _docLabelArtModalRender();
    };
    window._docLabelArtModalClose = function () {
        window._docLabelArtModal = null;
        window._docLabelNotePlacing = null;
        window._docLabelCropState = null;
        var ov = document.getElementById('doclabelart-overlay');
        if (ov) ov.style.display = 'none';
    };
    var _docLabelArtModalRender = function () {
        var m = window._docLabelArtModal; if (!m) return;
        var code = m.code;
        var artFile = m.artFile || (window._docLabelArtIndex && window._docLabelArtIndex[code]);
        if (!artFile) { window._docLabelArtModalClose(); return; }
        var ov = document.getElementById('doclabelart-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'doclabelart-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9600; pointer-events:none; background:none;';
            ov.innerHTML = '<div id="doclabelart-box" style="pointer-events:all; position:fixed; left:50%; top:6%;'
                + ' transform:translateX(-50%); width:min(760px,94vw); max-height:88vh; display:flex; flex-direction:column;'
                + ' background:#fff; border:1px solid #a3d9e0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
                + '<div id="doclabelart-head" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
                + ' padding:9px 12px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d; font-weight:bold;'
                + ' font-size:13px; cursor:grab;"><span id="doclabelart-title"></span>'
                + '<button onclick="window._docLabelArtModalClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
                + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
                + '<div id="doclabelart-body" style="flex:1; min-height:0; overflow:auto; padding:14px; text-align:center;"></div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('doclabelart-box', 'doclabelart-head'); } catch (e) { /* 〃 */ } }
            if (window._bindClickToFront) { try { window._bindClickToFront('doclabelart-overlay'); } catch (e) { /* 〃 */ } }
            // 🔤 [2026-11-13, 사용자 요청] 어느 표시 textarea에 커서/포커스가 있었는지 기억해
            //    둔다(**포커스 들어올 때**(focusin) — `innerHTML` 교체로 textarea 자체가 매번
            //    새로 생겨도 이 리스너는 한 번만 달면 된다(위임)). `{code, idx}` 순수 데이터로
            //    기억해 두면 재렌더로 textarea DOM 참조가 끊겨도(+/- 를 연속으로 눌러도) 선택이
            //    안 풀린다.
            ov.addEventListener('focusin', function (ev) {
                if (ev.target && ev.target.tagName === 'TEXTAREA') {
                    var row = ev.target.closest('[data-note-row]');
                    var listEl = ev.target.closest('[data-note-list]');
                    if (row && listEl) {
                        window._docLabelClearOtherActive('note');
                        window._docLabelActiveNote = { code: listEl.getAttribute('data-note-list-code'), idx: Number(row.getAttribute('data-note-idx2')) };
                        // 🔲 [2026-11-18] 아래 목록 칸을 클릭해 고를 때도 도안 위 그 마커에 외곽
                        //    박스를 켜서 "지금 뭘 조절 중인지" 바로 보이게 한다.
                        if (window._docLabelMarkerSyncSelection) window._docLabelMarkerSyncSelection();
                    }
                }
            });
            // ⌨️⌨️ [2026-11-13, 사용자 요청 "키보드로 TXT 박스 이동" → 2026-11-18 2차 "바코드
            //    또는 이미지 모두 적용"] 화살표 키로 "지금 조절 대상"(표시·인증마크·박스·QR/
            //    바코드 중 클릭/드래그로 고른 것 하나)을 1px 씩(Shift 면 10px) 옮긴다. 넷 중
            //    **딱 하나만** 활성 상태로 유지되므로(`_docLabelClearOtherActive`) 순서대로 훑어
            //    처음 걸리는 것을 움직이면 된다. textarea/input 포커스 중엔 타이핑 커서 이동을
            //    가로채지 않게 건너뛴다. 저장은 드래그와 같은 이유로 디바운스(400ms).
            // ⚠️ `document` 에 건다 — 드래그는 `mousedown`에서 `preventDefault()` 해서 아무 데도
            //    포커스가 안 가므로(기본은 `document.body`), `ov`(모달 자신)에 걸면 `body` 에서
            //    일어난 keydown 이 **그 위 조상(document)으로만** 올라가 `ov`(body 의 자식)까지
            //    안 들어온다.
            document.addEventListener('keydown', function (ev) {
                if (!ov || ov.style.display === 'none') return;
                // ⚠️ [2026-11-19] 도안 위 글자상자를 더블클릭해 `contentEditable` 로 바로 고치는 중엔
                //    `isContentEditable` 도 같이 걸러야 한다 — 안 그러면 글자 커서를 옮기려는 화살표
                //    키를 이 핸들러가 가로채 마커 전체를 움직여 버린다.
                if (ev.target && (ev.target.tagName === 'TEXTAREA' || ev.target.tagName === 'INPUT' || ev.target.isContentEditable)) return;
                // 📋📋 [2026-11-19, 사용자 요청] "이미 작성된 상자를 복사·붙여넣기 — 번호는 다음
                //    번호로 채번(내용은 동일), Ctrl+C·Ctrl+V" — 지금 선택된 표시(TXT) 하나를
                //    Ctrl+C 로 기억해 두고 Ctrl+V 로 그 내용 그대로 새 표시를 맨 뒤에 추가한다
                //    (배열 끝에 붙으므로 번호는 저절로 "다음 번호"). 완전히 겹치면 구분이 안
                //    되니 살짝 어긋나게 둔다 — 정확한 자리는 그 뒤 끌어서 옮기면 된다.
                if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'c' || ev.key === 'C')) {
                    var activeNote = window._docLabelActiveNote;
                    var m3 = window._docLabelArtModal;
                    if (activeNote && m3 && activeNote.code === m3.code) {
                        var srcList = window._docLabelNotesCache[activeNote.code] || [];
                        var srcNote = srcList[activeNote.idx];
                        if (srcNote) window._docLabelNoteClipboard = JSON.parse(JSON.stringify(srcNote));
                    }
                    return;
                }
                if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'v' || ev.key === 'V')) {
                    var m4 = window._docLabelArtModal;
                    if (m4 && window._docLabelNoteClipboard) {
                        ev.preventDefault();
                        window._docLabelUndoPush(m4.code);
                        var list4 = window._docLabelNotesCache[m4.code] = window._docLabelNotesCache[m4.code] || [];
                        var pasted = JSON.parse(JSON.stringify(window._docLabelNoteClipboard));
                        pasted.x = Math.min(0.97, (pasted.x || 0) + 0.03);
                        pasted.y = Math.min(0.97, (pasted.y || 0) + 0.03);
                        var pastedIdx = list4.length;
                        list4.push(pasted);
                        window._docLabelClearOtherActive('note');
                        window._docLabelActiveNote = { code: m4.code, idx: pastedIdx };
                        _docLabelRefresh();
                        window._docLabelNotesSave(m4.code);
                    }
                    return;
                }
                // ↩️↪️ [2026-12-04, 사용자 요청 "ctrl+z,y 기능 넣어줘" / "일반적인 워드 기능
                //    넣는거를 기본으로 해줘"] Ctrl+Z 되돌리기, Ctrl+Y **또는** Ctrl+Shift+Z
                //    다시하기 — 워드·대부분 편집기가 다시하기에 이 둘을 같이 쓰는 표준 관행.
                var m7 = window._docLabelArtModal;
                if (m7 && (ev.ctrlKey || ev.metaKey) && !ev.altKey && (ev.key === 'z' || ev.key === 'Z') && !ev.shiftKey) {
                    ev.preventDefault();
                    window._docLabelUndo(m7.code);
                    return;
                }
                if (m7 && (ev.ctrlKey || ev.metaKey) && !ev.altKey
                    && ((ev.key === 'y' || ev.key === 'Y') || ((ev.key === 'z' || ev.key === 'Z') && ev.shiftKey))) {
                    ev.preventDefault();
                    window._docLabelRedo(m7.code);
                    return;
                }
                // 🗑️⌨️ [2026-11-19, 사용자 요청] "DEL 도 가능하게" — 지금 선택된 것(표시·인증마크·
                //    박스·QR/바코드 중 하나)을 Delete 키로도 지울 수 있게 한다. 각자의 기존 삭제
                //    함수(확인창 포함)를 그대로 불러서 — 화면 ✕ 버튼을 누른 것과 똑같이 동작한다.
                if (ev.key === 'Delete') {
                    var m5 = window._docLabelArtModal;
                    if (!m5) return;
                    // 🖱️🗑️ [2026-12-04, 사용자 요청] 표시를 2개 이상 묶어 고른 상태면 Delete 로
                    //    묶음 전체를 한 번에 지운다(`_docLabelNoteBulkDelete`, 자신의 확인창 포함).
                    var bulkSelD = window._docLabelNoteBulkSel[m5.code] || {};
                    var bulkIdxsD = Object.keys(bulkSelD).filter(function (k) { return bulkSelD[k]; }).map(Number);
                    if (bulkIdxsD.length >= 2) {
                        ev.preventDefault();
                        window._docLabelNoteBulkDelete(m5.code);
                        return;
                    }
                    var delKinds = [
                        { active: window._docLabelActiveNote, fn: window._docLabelNoteDel },
                        { active: window._docLabelActiveMark, fn: window._docLabelMarkDel },
                        { active: window._docLabelActiveBox, fn: window._docLabelBoxDel },
                        { active: window._docLabelActiveCode, fn: window._docLabelCodeDel }
                    ];
                    for (var dk = 0; dk < delKinds.length; dk++) {
                        if (delKinds[dk].active && delKinds[dk].active.code === m5.code) {
                            ev.preventDefault();
                            delKinds[dk].fn(m5.code, delKinds[dk].active.idx);
                            break;
                        }
                    }
                    return;
                }
                // ⌨️📏 [2026-12-04, 사용자 요청 "라벨에 txt 및 아이콘 바코드를 올려놓고 도안을
                //    늘리고 줄이면 비율에 맞추어 자동 변경되어야 하는데 그렇지 않음 / 키보드로
                //    크기를 변경할수 있었으면 좋겠음 crtl + 방향키"] 위 Delete 블록과 같은 방식
                //    으로 네 종류(표시·인증마크·박스·QR/바코드) 중 지금 모달과 같은 code 로
                //    선택된 것을 찾아 Ctrl(Cmd)+방향키로 크기를 바꾼다. `wem`/`hem` 은 처음부터
                //    em 단위로 저장돼 있어 px 환산 없이 바로 더하면 된다 — 그래서 위에서 고친
                //    "드래그가 inline px 를 남겨 도안 전체 리사이즈를 안 따라가던" 함정 자체에
                //    안 걸린다. →/← 는 가로(wem), ↑/↓ 는 세로(hem) — `hem` 이 없는 표시·
                //    인증마크는 가로 하나뿐이라 ↑/↓ 도 같은 wem 을 바꾼다. QR 은 늘 정사각형을
                //    유지(어느 방향이든 wem=hem 같이 바뀐다). Shift 는 큰 걸음(1em).
                var rdirs = { ArrowLeft: { axis: 'w', sign: -1 }, ArrowRight: { axis: 'w', sign: 1 }, ArrowUp: { axis: 'h', sign: -1 }, ArrowDown: { axis: 'h', sign: 1 } };
                if ((ev.ctrlKey || ev.metaKey) && rdirs[ev.key]) {
                    var m6 = window._docLabelArtModal;
                    if (!m6) return;
                    var rkinds = [
                        { active: window._docLabelActiveNote, cache: window._docLabelNotesCache, hasH: false, minW: 3, defW: 10 },
                        { active: window._docLabelActiveMark, cache: window._docLabelMarksCache, hasH: false, minW: 0.5, defW: 4 },
                        { active: window._docLabelActiveBox, cache: window._docLabelBoxesCache, hasH: true, minW: 1.5, minH: 1, defW: 10, defH: 1.3 },
                        { active: window._docLabelActiveCode, cache: window._docLabelCodesCache, hasH: true, minW: 2, minH: 1, defW: 10, defH: 3.5 }
                    ];
                    var rhit = null;
                    for (var rki = 0; rki < rkinds.length; rki++) {
                        if (rkinds[rki].active && rkinds[rki].active.code === m6.code) { rhit = rkinds[rki]; break; }
                    }
                    if (!rhit) return;
                    var rlist = rhit.cache[m6.code] || [];
                    var ritem = rlist[rhit.active.idx];
                    if (!ritem) return;
                    ev.preventDefault();
                    window._docLabelUndoPush(m6.code);
                    var rd = rdirs[ev.key];
                    var rstep = ev.shiftKey ? 1 : 0.3;
                    var isQr = (ritem.kind === 'qr');
                    if (rd.axis === 'w' || !rhit.hasH || isQr) {
                        ritem.wem = Math.round(Math.max(rhit.minW, (typeof ritem.wem === 'number' ? ritem.wem : rhit.defW) + rd.sign * rstep) * 100) / 100;
                        if (!rhit.hasH || isQr) ritem.hem = ritem.wem;
                    } else {
                        ritem.hem = Math.round(Math.max(rhit.minH, (typeof ritem.hem === 'number' ? ritem.hem : rhit.defH) + rd.sign * rstep) * 100) / 100;
                    }
                    _docLabelRefresh();
                    clearTimeout(window._docLabelNoteKeyNudgeTimer);
                    window._docLabelNoteKeyNudgeTimer = setTimeout(function () { window._docLabelNotesSave(m6.code); }, 400);
                    return;
                }
                var dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
                var d = dirs[ev.key];
                if (!d) return;
                var m2 = window._docLabelArtModal;
                if (!m2) return;
                // 🖱️⌨️ [2026-12-04, 사용자 요청] 표시를 2개 이상 묶어 고른 상태면 화살표 키로
                //    묶음 전체를 같이 옮긴다(마우스 드래그·글자크기와 같은 묶음 규칙).
                var bulkSelA = window._docLabelNoteBulkSel[m2.code] || {};
                var bulkIdxsA = Object.keys(bulkSelA).filter(function (k) { return bulkSelA[k]; }).map(Number);
                if (bulkIdxsA.length >= 2) {
                    ev.preventDefault();
                    window._docLabelUndoPush(m2.code);
                    var aBodyEl = document.getElementById('doclabelart-body');
                    var aImg = document.getElementById('doclabelart-img');
                    var aR = aImg ? aImg.getBoundingClientRect() : null;
                    var aStepPx = ev.shiftKey ? 10 : 1;
                    var adx = (aR && aR.width) ? (aStepPx / aR.width) : 0.002;
                    var ady = (aR && aR.height) ? (aStepPx / aR.height) : 0.002;
                    var aList = window._docLabelNotesCache[m2.code] || [];
                    bulkIdxsA.forEach(function (gi) {
                        var it2 = aList[gi]; if (!it2) return;
                        it2.x = Math.min(1, Math.max(0, it2.x + d[0] * adx));
                        it2.y = Math.min(1, Math.max(0, it2.y + d[1] * ady));
                        var gw2 = aBodyEl && aBodyEl.querySelector('[data-note-wrap][data-note-idx="' + gi + '"]');
                        if (gw2) { gw2.style.left = (it2.x * 100) + '%'; gw2.style.top = (it2.y * 100) + '%'; }
                    });
                    clearTimeout(window._docLabelNoteKeyNudgeTimer);
                    window._docLabelNoteKeyNudgeTimer = setTimeout(function () { window._docLabelNotesSave(m2.code); }, 400);
                    return;
                }
                var kinds = [
                    { active: window._docLabelActiveNote, cache: window._docLabelNotesCache, sel: '[data-note-wrap]', attr: 'data-note-idx' },
                    { active: window._docLabelActiveMark, cache: window._docLabelMarksCache, sel: '[data-mark-wrap]', attr: 'data-mark-idx' },
                    { active: window._docLabelActiveBox, cache: window._docLabelBoxesCache, sel: '[data-box-wrap]', attr: 'data-box-idx' },
                    { active: window._docLabelActiveCode, cache: window._docLabelCodesCache, sel: '[data-code-wrap]', attr: 'data-code-idx' }
                ];
                var hit = null;
                for (var ki = 0; ki < kinds.length; ki++) {
                    if (kinds[ki].active && kinds[ki].active.code === m2.code) { hit = kinds[ki]; break; }
                }
                if (!hit) return;
                var list = hit.cache[m2.code] || [];
                var item = list[hit.active.idx];
                if (!item) return;
                ev.preventDefault();
                window._docLabelUndoPush(m2.code);
                var bodyEl = document.getElementById('doclabelart-body');
                var img = document.getElementById('doclabelart-img');
                var r = img ? img.getBoundingClientRect() : null;
                var stepPx = ev.shiftKey ? 10 : 1;
                var dx = (r && r.width) ? (stepPx / r.width) : 0.002;
                var dy = (r && r.height) ? (stepPx / r.height) : 0.002;
                item.x = Math.min(1, Math.max(0, item.x + d[0] * dx));
                item.y = Math.min(1, Math.max(0, item.y + d[1] * dy));
                // ⚠️⚠️ [2026-11-18 버그수정] `document.querySelector` 가 모달 **밖**(메인 표 썸네일도
                //    같은 `data-*-wrap`/idx 를 쓴다)에서 idx 가 같은 첫 번째 것을 집을 수 있었다 —
                //    값은 맞는 라벨에 저장되는데 화면은 엉뚱한(또는 화면 밖) 요소가 움직였다.
                //    모달 본문(`#doclabelart-body`) 안에서만 찾는다.
                var wrap = bodyEl && bodyEl.querySelector(hit.sel + '[' + hit.attr + '="' + hit.active.idx + '"]');
                if (wrap) { wrap.style.left = (item.x * 100) + '%'; wrap.style.top = (item.y * 100) + '%'; }
                clearTimeout(window._docLabelNoteKeyNudgeTimer);
                window._docLabelNoteKeyNudgeTimer = setTimeout(function () { window._docLabelNotesSave(m2.code); }, 400);
            });
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) { try { window.bringModalToFront('doclabelart-overlay'); } catch (e) { /* 〃 */ } }
        var titleEl = document.getElementById('doclabelart-title');
        // 🖼️ [2026-11-19, 사용자 요청] 헤더 아이콘 변경 — 이 모달은 "라벨" 자체가 아니라 그
        //    라벨의 **도안(그림)** 을 보여주고 고치는 창이라 가격표 모양 🏷 보다 액자 🖼️ 가 더
        //    맞는다.
        if (titleEl) titleEl.textContent = '🖼️ ' + _t('라벨 도안 — ', 'Artwork — ') + code;

        var notes = window._docLabelNotesCache[code] || [];
        var marks = window._docLabelMarksCache[code] || [];
        var boxes = window._docLabelBoxesCache[code] || [];
        var codes = window._docLabelCodesCache[code] || [];
        var placing = window._docLabelNotePlacing === code;
        var cropping = window._docLabelCropState && window._docLabelCropState.code === code;
        var cropSel = cropping ? window._docLabelCropState.sel : null;
        var size = window._docLabelSizeCache && window._docLabelSizeCache[code];
        var idle = !placing && !cropping;
        var imgStyle = 'border:1px solid #dee2e6; border-radius:3px; display:block; margin:0 auto;'
            + (placing || cropping ? ' cursor:crosshair;' : ' cursor:default;')
            + ((size && size.w && size.h)
               ? (' width:' + size.w + 'px; height:' + size.h + 'px; max-width:none; max-height:none;')
               : ' max-width:min(700px,85vw); max-height:60vh;');
        var h = '<div style="position:relative; display:inline-block;">'
            + '<img id="doclabelart-img" data-crop-img="' + _esc(code) + '" draggable="false" ondragstart="return false;"'
                + ' src="' + _esc(_docLabelArtSrc(code, artFile))
                + '" style="' + imgStyle + '" onclick="window._docLabelImgClick(event,\'' + _esc(code) + '\')"'
                // 🖱️🖱️ [2026-12-04, 사용자 요청] 빈 배경을 끌면 표시(TXT)를 사각 영역으로 묶어 고른다.
                + ' onmousedown="window._docLabelImgMouseDown(event,\'' + _esc(code) + '\')">'
            // 🔤 [2026-11-13, 사용자 요청] 번호 원 + **실제 표시내용**을 도안 위에 같이 보여준다
            //    (전엔 원만 찍고 내용은 아래 목록·말풍선뿐이었다). `idle` 일 때만 끌 수 있게.
            + _docLabelNoteMarkersHtml(notes, idle, code)
            // 🏷 [2026-11-13, 사용자 요청] 인증마크(UL·CE·CB·FCC) 도장 — 같은 틀로 끌어서 배치
            + _docLabelMarkMarkersHtml(marks, idle, code)
            // ⬜ [2026-11-13, 사용자 요청] "도안 위에 도표를 그려 넣고 싶은데" — 빈 박스(표 칸 구분선 용도)
            + _docLabelBoxMarkersHtml(boxes, idle, code)
            // 🔲▮▮ [2026-11-13, 사용자 요청] "바코드 QR 은 어떻게 추가해?" — 틀만 여기서 찍고
            //    실제 그림은 `_docLabelCodesApply` 가 렌더 직후에 채운다.
            + _docLabelCodeMarkersHtml(codes, idle, code)
            + (cropSel ? '<div style="position:absolute; pointer-events:none;'
                + ' left:' + (cropSel.x0 * 100) + '%; top:' + (cropSel.y0 * 100) + '%;'
                + ' width:' + ((cropSel.x1 - cropSel.x0) * 100) + '%; height:' + ((cropSel.y1 - cropSel.y0) * 100) + '%;'
                + ' border:2px dashed #1971c2; border-radius:3px; background:rgba(25,113,194,.15);"></div>' : '')
            // 🧹 [2026-11-19, 사용자 요청] "크기 조정용 모서리 사각형 표시 삭제해줘(모두)" — 도안
            //    전체 크기조절 손잡이도 같이 — 보이는 사각형만 없애고 잡는 영역(15px)은 그대로.
            + (idle ? '<div data-resize-handle title="' + _esc(_t('끌어서 크기 조절', 'drag to resize')) + '"'
                + ' style="position:absolute; right:-7px; bottom:-7px; width:15px; height:15px;'
                + ' background:transparent; cursor:nwse-resize; z-index:2;"></div>' : '')
            + '</div>'
            + '<div style="margin-top:8px; font-size:12px;">'
            + (placing
               // ⚠️ [2026-11-19] 이 안내 글도 도안 위 표시 색(50% 그레이)과 달리 "지금 클릭을
               //    기다리는 중"임을 눈에 띄게 알려야 해서 빨강 그대로 둔다.
               ? '<span style="color:#e03131;">' + _esc(_t('이미지를 클릭하세요…', 'Click the image…')) + '</span>'
                 + ' <a href="#" onclick="window._docLabelNoteDisarm();return false;">' + _esc(_t('취소', 'cancel')) + '</a>'
               : cropping
               ? (cropSel
                  ? '<a href="#" onclick="window._docLabelCropApply();return false;" style="color:var(--ui-accent, #00707d); font-weight:bold;">✅ '
                    + _esc(_t('자르기 적용', 'Apply crop')) + '</a>'
                  : '<span style="color:#1971c2;">' + _esc(_t('드래그해서 영역을 고르세요…', 'Drag to select an area…')) + '</span>')
                 + ' <a href="#" onclick="window._docLabelCropCancel();return false;">' + _esc(_t('취소', 'cancel')) + '</a>'
               // 🖤 [2026-11-13, 사용자 요청] "글자색 검은색으로 통일해줘" — 이 줄의 색은 전부 검정으로.
               : '<a href="#" onclick="window._docLabelNoteArm(\'' + _esc(code) + '\',event);return false;" style="color:#000;">✏️ '
                 + _esc(_t('표시 추가', 'Add note')) + '</a>'
                 // ↩️↪️ [2026-12-04, 사용자 요청 "ctrl+z,y" / "일반적인 워드 기능"] 단축키뿐 아니라
                 //    눌러서도 되게 — 워드도 단축키·버튼을 같이 둔다. 쌓인 게 없으면 옅게.
                 + ' · <a href="#" onclick="window._docLabelUndo(\'' + _esc(code) + '\');return false;" title="Ctrl+Z"'
                   + ' style="color:' + (((window._docLabelUndoStack[code] || []).length) ? '#000' : '#ced4da') + ';">↩️ '
                   + _esc(_t('되돌리기', 'Undo')) + '</a>'
                 + ' <a href="#" onclick="window._docLabelRedo(\'' + _esc(code) + '\');return false;" title="Ctrl+Y"'
                   + ' style="color:' + (((window._docLabelRedoStack[code] || []).length) ? '#000' : '#ced4da') + ';">↪️ '
                   + _esc(_t('다시하기', 'Redo')) + '</a>'
                 + ' · <a href="#" onclick="window._docLabelCropArm(\'' + _esc(code) + '\');return false;" style="color:#000;">✂️ '
                 + _esc(_t('배경 잘라내기', 'Crop')) + '</a>'
                 + ' · <a href="#" onclick="window._docLabelRotate(\'' + _esc(code) + '\',-1);return false;" style="color:#000;">⟲ '
                 + _esc(_t('왼쪽 회전', 'Rotate left')) + '</a>'
                 + ' · <a href="#" onclick="window._docLabelRotate(\'' + _esc(code) + '\',1);return false;" style="color:#000;">⟳ '
                 + _esc(_t('오른쪽 회전', 'Rotate right')) + '</a>'
                 + ' · <a href="#" onclick="window._docLabelArtCopy(\'' + _esc(code) + '\');return false;" style="color:#000;" title="' + _esc(_t('표시까지 한 장의 그림으로 클립보드에 — 다른 곳에 Ctrl+V', 'Copy as image (with marks) — paste anywhere')) + '">📋 '
                 + _esc(_t('그림 복사', 'Copy image')) + '</a>'
                 + (size ? ' · <a href="#" onclick="window._docLabelSizeReset(\'' + _esc(code) + '\');return false;" style="color:#000;">↺ '
                   + _esc(_t('기본값', 'Reset size')) + '</a>' : '')
                 // 📐 [2026-11-13, 사용자 요청] 손잡이로 끌 때 비율을 지킬지 — 전역 체크 하나(표 썸네일과 공유)
                 + ' · <label style="cursor:pointer; font-weight:normal; color:#000;"><input type="checkbox" '
                   + (window._docLabelAspectLock ? 'checked' : '')
                   + ' onchange="window._docLabelAspectLock=this.checked;" style="vertical-align:middle; margin-right:3px;">'
                   + _esc(_t('비율 고정', 'Lock ratio')) + '</label>'
                 // 🔤🔤 [2026-11-13 2차, 사용자 요청] "클릭한 글자만 확대 축소" — 전체가 아니라
                 //    마지막으로 커서를 둔 그 표시 하나만 바뀐다는 걸 글자로 밝힌다.
                 + (notes.length ? ' · <span style="color:#000;">' + _esc(_t('글자크기', 'Text size')) + ': '
                   + '<a href="#" onclick="window._docLabelNoteFontAdjust(\'' + _esc(code) + '\',-1);return false;"'
                     + ' title="' + _esc(_t('작게', 'smaller')) + '" style="padding:0 4px; font-weight:bold;">－</a>'
                   + '<a href="#" onclick="window._docLabelNoteFontAdjust(\'' + _esc(code) + '\',1);return false;"'
                     + ' title="' + _esc(_t('크게', 'bigger')) + '" style="padding:0 4px; font-weight:bold;">＋</a></span>' : ''))
            + '</div>'
            // 🏷 [2026-11-13, 사용자 요청] "UL CE CB FCC 정도만 사용 — 인증마크도 도안 위에 넣고 싶다"
            //    누르면 바로 도안 위에 찍힌다(기본 자리는 오른쪽 위) — 정확한 위치는 끌어서.
            // 🖤 [2026-11-13, 사용자 요청] "글자색 검은색으로 통일해줘" — 아래 줄도 전부 검정.
            //    🔲▮ [같은 요청] "바코드 아이콘은 ▮ 하나만 써줘" — ▮▮ → ▮.
            // 🏷➡️🏷 [2026-12-04, 사용자 요청 "인증마크를 마크 추가로 개명해줘"] 세로 물결처럼
            //    인증과 무관한 마크도 들어와 "인증마크" 란 이름이 더는 범위를 안 맞는다 — "마크
            //    추가"로.
            + (idle ? '<div style="margin-top:6px; font-size:12px; color:#000;">🏷 ' + _esc(_t('마크 추가', 'Add mark')) + ': '
              + CERT_MARK_CATALOG.map(function (c) {
                  return '<a href="#" onclick="window._docLabelMarkAdd(\'' + _esc(code) + '\',\'' + _esc(c.key) + '\');return false;"'
                      + ' style="margin-right:10px; color:#000; font-weight:bold;">' + _esc(c.label) + '</a>';
              }).join('')
              // ⬜ [2026-11-13, 사용자 요청] "도안 위에 도표를 그려 넣고 싶은데" — 누를 때마다 빈 박스가
              //    하나씩 늘고(표 칸 구분선처럼 여러 개 쌓아 배치), 자리·크기는 끌어서 맞춘다.
              + ' · <a href="#" onclick="window._docLabelBoxAdd(\'' + _esc(code) + '\');return false;"'
              + ' style="color:#000; font-weight:bold;">⬜ ' + _esc(_t('박스 추가', 'Add box')) + '</a>'
              // 📏 [2026-11-13, 사용자 요청] "직선도 그릴 수 있으면 좋겠다"
              + ' · <a href="#" onclick="window._docLabelLineAdd(\'' + _esc(code) + '\');return false;"'
              + ' style="color:#000; font-weight:bold;">📏 ' + _esc(_t('직선 추가', 'Add line')) + '</a>'
              // 🔲▮ [2026-11-13, 사용자 요청] "바코드 QR 은 어떻게 추가해?" — 값은 직접 입력(prompt).
              + ' · <a href="#" onclick="window._docLabelCodeAdd(\'' + _esc(code) + '\',\'qr\');return false;"'
              + ' style="color:#000; font-weight:bold;">🔲 ' + _esc(_t('QR 추가', 'Add QR')) + '</a>'
              + ' · <a href="#" onclick="window._docLabelCodeAdd(\'' + _esc(code) + '\',\'barcode\');return false;"'
              + ' style="color:#000; font-weight:bold;">▮ ' + _esc(_t('바코드 추가', 'Add barcode')) + '</a>'
              + '</div>' : '')
            // 🔣❌ [2026-11-19, 사용자 요청] "특수 문자는 TXT 로 넣을수 있으니 삭제" — 표시
            //    입력칸(textarea)에 그냥 복사·붙여넣거나 직접 타이핑해도 되므로, 버튼 줄을
            //    따로 둘 필요가 없다고 판단해 없앴다(되돌리려면 이 커밋을 되돌릴 것).
            // 📋 [2026-11-13, 사용자 요청] "빈 라벨지에 기입해야 하는 내용을 도표 형태로도 작성 가능했으면
            //    좋겠음" — 번호 목록을 **입력칸으로** 바꿔 클릭 위치 없이 타이핑만으로 고칠 수 있게 하고,
            //    맨 아래에 "입력 후 추가" 줄을 둬서 도안을 클릭하지 않고도 표처럼 줄줄이 적을 수 있다
            //    (기본 위치에 쌓인다 — 정확한 자리는 이제 **끌어서**(위 드래그) 옮기면 된다).
            // ⚠️ [2026-11-13, 사용자 요청] 표시 입력칸도 비고·기재내용과 같이 textarea — 한 줄 `<input>`
            //    은 Enter 로 줄을 못 나눈다. 새로 추가하는 칸은 Enter 가 줄바꿈으로 바뀌었으니 **추가는
            //    Ctrl+Enter 로**(또는 ＋ 추가 버튼).
            // 📜 [2026-11-19, 사용자 요청] "5개 넘어가면 스크롤" — 목록 자체가 끝없이 길어지던 것을
            //    5줄 높이로 고정하고 그 안에서만 스크롤(`overflow-y:auto`).
            // 🗑️☑️ [2026-12-03, 사용자 요청 "실수로 여러개 만들었는데 지우려면 하나씩 지워야
            //    하니 불편하네 / 일괄로 수정 삭제할수 있는 기능 넣어줘"] 체크박스로 여러 개
            //    고른 뒤 한 번에 지운다(수정은 여전히 한 줄씩 — 글이 전부 달라서 "일괄 수정"은
            //    뜻이 없다). 선택 상태는 `window._docLabelNoteBulkSel[code]` — 서버에 안 저장,
            //    화면 전용. 되돌리기가 없으니(라벨 표시엔 Undo 기록이 없다) `confirm()` 으로 막는다.
            + (notes.length > 1 ? (function () {
                var sel = window._docLabelNoteBulkSel[code] || {};
                var n = Object.keys(sel).filter(function (k) { return sel[k]; }).length;
                var allOn = n > 0 && n === notes.length;
                return '<div data-note-bulkbar style="display:flex; align-items:center; gap:10px; margin-top:8px;'
                    + ' padding-top:6px; border-top:1px solid #e9ecef; font-size:11px;">'
                    + '<label style="display:flex; align-items:center; gap:4px; cursor:pointer; color:#495057;">'
                    + '<input type="checkbox" onclick="window._docLabelNoteBulkToggleAll(\'' + _esc(code) + '\',this.checked);"'
                    + (allOn ? ' checked' : '') + '> ' + _esc(_t('전체 선택', 'Select all')) + '</label>'
                    + '<a href="#" onclick="window._docLabelNoteBulkDelete(\'' + _esc(code) + '\');return false;"'
                    + ' style="color:' + (n ? '#b1432f' : '#adb5bd') + '; font-weight:bold;'
                    + (n ? ' cursor:pointer;' : ' cursor:default; pointer-events:none;') + '">🗑️ '
                    + _esc(_t('선택 삭제', 'Delete selected')) + (n ? ' (' + n + ')' : '') + '</a></div>';
            })() : '')
            + (notes.length ? '<div data-note-list data-note-list-code="' + _esc(code) + '" style="text-align:left; font-size:11.5px;'
                + ' color:#495057; margin-top:8px; border-top:1px solid #e9ecef; padding-top:6px;'
                + (notes.length > 5 ? ' max-height:150px; overflow-y:auto;' : '') + '">'
                + notes.map(function (n, ni) {
                    // ↔ [2026-11-13, 사용자 요청] "정렬 기능 추가해줘(왼쪽·가운데·오른쪽)" — 글자 하나씩
                    //    고르는 토글 셋, 지금 값은 굵게 표시.
                    var curAlign = n.align || 'left';
                    var alignBtns = [{ v: 'left', l: _t('좌', 'L') }, { v: 'center', l: _t('중', 'C') }, { v: 'right', l: _t('우', 'R') }]
                        .map(function (a) {
                            return '<a href="#" onclick="window._docLabelNoteAlignSet(\'' + _esc(code) + '\',' + ni + ',\'' + a.v
                                + '\');return false;" title="' + _esc(a.v) + '" style="padding:0 3px; font-size:10.5px;'
                                + (curAlign === a.v ? ' font-weight:bold; color:var(--ui-accent, #00707d);' : ' color:#868e96;') + '">' + _esc(a.l) + '</a>';
                        }).join('');
                    // 📐 [2026-11-13, 사용자 요청] "번호 줄 맞추어서 들여쓰기 해줘" — 번호가 1자리든
                    //    2자리든 입력칸이 늘 같은 자리에서 시작하도록 번호에 고정폭(오른쪽 정렬)을 준다.
                    // ⠿ [2026-11-13, 사용자 요청] "마우스로 잡아서 위치 이동가능하도록 / 번호 순서
                    //    변경되도록" — 손잡이를 끌면 그 자리에 끼워 넣고 번호(N.)는 새 자리 기준으로
                    //    다시 매겨진다(순서 자체가 배열 순서라 따로 번호를 옮길 필요가 없다).
                    // 🗑️🗑️ [2026-11-19, 사용자 요청] "각 행에 붙여둔 X 버튼도 삭제" — Delete 키로
                    //    지금 선택된 표시를 지울 수 있게 되면서(⌨️ 키다운 핸들러), 줄마다 있던
                    //    ✕ 버튼은 더 안 둔다.
                    var bulkSel = window._docLabelNoteBulkSel[code] || {};
                    return '<div data-note-row data-note-idx2="' + ni + '" style="display:flex; align-items:flex-start; gap:4px; margin-top:2px;">'
                        + (notes.length > 1 ? '<input type="checkbox" onclick="window._docLabelNoteBulkToggle(\'' + _esc(code) + '\',' + ni
                          + ',this.checked);" style="margin-top:3px; cursor:pointer;"' + (bulkSel[ni] ? ' checked' : '') + '>' : '')
                        + '<span data-note-reorder-handle title="' + _esc(_t('끌어서 순서 바꾸기', 'drag to reorder')) + '"'
                        + ' style="flex:0 0 1.1em; text-align:center; padding-top:2px; cursor:grab; color:#adb5bd; user-select:none;">⠿</span>'
                        + '<span style="flex:0 0 1.6em; text-align:right; padding-top:2px;">' + (ni + 1) + '.</span>'
                        // ⚡ [2026-11-13, 사용자 신고 "모달에서 수정하면 실시간으로 안 바뀜"] `oninput`
                        //    으로 타이핑하는 즉시 도안 위 글자상자만 가볍게 고쳐쓴다(전체 다시 그리기는
                        //    `onchange`(블러 시) 그대로 — 안 그러면 타이핑 중 이 textarea 자체가
                        //    매번 새로 만들어져 포커스·커서 위치가 날아간다).
                        // 📏 [2026-11-13, 사용자 요청] "1줄 크기로 조정" — 2줄은 괜히 면적만 차지,
                        //    1줄로 줄인다(긴 글은 `resize:vertical` 손잡이로 늘려 쓰면 된다).
                        + '<textarea rows="1" oninput="window._docLabelNoteLivePatch(\'' + _esc(code) + '\',' + ni + ',this.value)"'
                        + ' onchange="window._docLabelNoteTextEdit(\'' + _esc(code) + '\',' + ni + ',this.value)"'
                        + ' style="flex:1; font-size:11.5px; padding:2px 5px; text-align:left; resize:vertical; font-family:inherit;">'
                        + _esc(_labelMarkShow(code, n)) + '</textarea>'
                        + '<span style="white-space:nowrap;">' + alignBtns + '</span></div>';
                }).join('') + '</div>' : '');
        var bodyEl = document.getElementById('doclabelart-body');
        if (bodyEl) bodyEl.innerHTML = h;
        // 렌더 직후 한 번만 — `innerHTML` 교체로 옛 리스너는 이미 사라졌다(따로 뗄 필요 없음).
        var img = document.getElementById('doclabelart-img');
        var handle = bodyEl && bodyEl.querySelector('[data-resize-handle]');
        if (img && handle) {
            // 🔤📏 [2026-11-13] 끄는 동안에도 글자 크기·직선을 실시간으로 같이 맞춘다(놓을 때까지 안 기다림)
            window._docLabelSizeWire(handle, img, code, function (wPx) {
                window._docLabelNotesApplyFont(bodyEl, img, code, wPx);
                window._docLabelLinesApply(bodyEl, img, code, idle);
                window._docLabelCodesApply(bodyEl, code);
                window._docLabelMarksApply(bodyEl);
            });
        }
        if (img && cropping) window._docLabelCropWire(img);
        if (img && bodyEl) {
            window._docLabelNotesApplyFont(bodyEl, img, code);
            // 이미지가 아직 안 불러와졌으면(첫 진입) 로드 후 실제 폭으로 다시 맞춘다(직선·코드도 같이)
            if (!img.complete) {
                img.addEventListener('load', function () {
                    window._docLabelNotesApplyFont(bodyEl, img, code);
                    window._docLabelLinesApply(bodyEl, img, code, idle);
                    window._docLabelCodesApply(bodyEl, code);
                    window._docLabelMarksApply(bodyEl);
                }, { once: true });
            }
        }
        // 🖱 [2026-11-13] 마커 끌기·너비 조절은 `idle` 일 때만(표시추가·자르기 중엔 건드리지 않는다)
        if (img && idle) {
            [].slice.call(bodyEl.querySelectorAll('[data-note-wrap]')).forEach(function (wrap) {
                var idx = Number(wrap.getAttribute('data-note-idx'));
                window._docLabelNoteDragWire(wrap, img, code, idx);
                var widthBox = wrap.querySelector('[data-note-widthbox]');
                var wHandle = wrap.querySelector('[data-note-wresize]');
                if (widthBox && wHandle) window._docLabelNoteWidthWire(wHandle, widthBox, code, idx);
            });
            // 🏷 [2026-11-13] 인증마크도 같은 규칙으로 끌기·크기조절
            [].slice.call(bodyEl.querySelectorAll('[data-mark-wrap]')).forEach(function (wrap) {
                var midx = Number(wrap.getAttribute('data-mark-idx'));
                window._docLabelMarkDragWire(wrap, img, code, midx);
                var mHandle = wrap.querySelector('[data-mark-wresize]');
                if (mHandle) window._docLabelMarkWidthWire(mHandle, wrap, code, midx);
            });
            // ⬜ [2026-11-13] 박스도 같은 규칙으로 끌기 + 가로세로 크기조절 — ⚠️ 끌기는 wrap 전체가
            //    아니라 **위 테두리 띠**(`data-box-drag`)만, 몸통은 pointer-events:none 이라 안의
            //    표시·마크를 그대로 클릭할 수 있다.
            [].slice.call(bodyEl.querySelectorAll('[data-box-wrap]')).forEach(function (wrap) {
                var bidx = Number(wrap.getAttribute('data-box-idx'));
                var bDrag = wrap.querySelector('[data-box-drag]');
                if (bDrag) window._docLabelBoxDragWire(bDrag, img, code, bidx, wrap);
                var bHandle = wrap.querySelector('[data-box-resize]');
                if (bHandle) window._docLabelBoxResizeWire(bHandle, wrap, code, bidx);
            });
            // 🔲▮ [2026-11-13] 코드(QR·바코드) — 몸통 전체가 끌기 손잡이(박스와 달리 안에 겹쳐
            //    둘 다른 표시가 없어서 통째로 잡아도 된다), 크기조절만 모서리 손잡이.
            [].slice.call(bodyEl.querySelectorAll('[data-code-wrap]')).forEach(function (wrap) {
                var cidx = Number(wrap.getAttribute('data-code-idx'));
                window._docLabelCodeDragWire(wrap, img, code, cidx);
                var cHandle = wrap.querySelector('[data-code-resize]');
                if (cHandle) window._docLabelCodeResizeWire(cHandle, wrap, code, cidx);
            });
        }
        // 📏 [2026-11-13] 직선 — idle 이 아니어도 보여는 준다(끌기만 idle 일 때). 코드도 같이.
        if (img) { window._docLabelLinesApply(bodyEl, img, code, idle); window._docLabelCodesApply(bodyEl, code); window._docLabelMarksApply(bodyEl); }
        // ⠿ [2026-11-13] 번호 목록 순서 바꾸기 — 도안 유무·idle 상태와 무관하게 목록 자체는
        //    늘 보이므로 이 감싸는 `if` 바깥에서 건다.
        [].slice.call(bodyEl.querySelectorAll('[data-note-reorder-handle]')).forEach(function (handle) {
            var row = handle.closest('[data-note-row]');
            var nidx = row ? Number(row.getAttribute('data-note-idx2')) : NaN;
            if (!isNaN(nidx)) window._docLabelNoteReorderDrag(handle, code, nidx);
        });
    };
    // 🔍 6자리 라벨품목코드로 `C:\SAP_DMS\원자재승인원`(+`자재문서`) 안을 파일명 기준으로 찾는다
    //   — 그 폴더는 ZDMSR004 다운로드 결과라 이름 규칙이 제각각이다(`<code>.xlsx` ·
    //   `승인원_<code>_REV02.zip` · `<code>_설명_날짜_REV00.zip` 등). 공통점은 6자리 코드가
    //   파일명 어딘가에 토큰으로 있다는 것뿐이라, 서버(`/sap-label-search`)가 숫자 경계로
    //   훑어 찾는다(부분일치 오탐 방지는 서버 쪽 정규식이 맡는다).
    window._docLabelFindResult = window._docLabelFindResult || {};
    window._docLabelFindMatches = window._docLabelFindMatches || {};
    window._docLabelImgState = window._docLabelImgState || {};
    // ✕ [2026-11-13, 사용자 신고 "붉은색 박스는 사라지지 않음"] 검색 결과 패널을 닫는다 —
    //    열어 둔 채 다른 줄 작업을 계속해도 거슬리지 않게.
    window._docLabelFindResultClose = function (key) {
        delete window._docLabelFindResult[key];
        window._docRender();
    };
    // 🖼 매치 한 줄(파일 열기 + 미리보기 펼침/접힘 + 썸네일) — _docLabelFind 와 _docLabelToggleImages
    //    둘 다 결과 문자열을 다시 그려야 해서 한 곳으로 모은다.
    window._docLabelFindAllowSap = window._docLabelFindAllowSap || {};   // key -> 코드 검색이었나(규격 검색엔 SAP 다시받기가 없다)
    var _docLabelRenderMatches = function (formId, idx, key, matches, partial, allowSapRefresh) {
        if (allowSapRefresh !== undefined) window._docLabelFindAllowSap[key] = allowSapRefresh;
        var html = '🔍 ' + matches.length + _esc(_t('건 찾음', ' found')) + '<div class="doc-noprint"'
                 + ' style="margin-top:4px; display:flex; flex-direction:column; gap:6px;">'
            + matches.map(function (m, mi) {
                var skey = key + '|' + mi, st = window._docLabelImgState[skey];
                // 🤝 [2026-11-16 요청] "전체 팀원이 사용하는데 도움이 되게" — NAS 미러
                //    (라벨도안/원본/)에서 찾은 것은 이미 누군가 팀 공용으로 올려 둔 사본이라
                //    ☁️ 로 표시하고 "NAS로 복사" 는 안 보여준다(NAS→NAS 복사는 의미 없다).
                var isNas = m.source === 'nas';
                var line = (isNas ? '☁️ ' : '')
                     + '<a href="#" onclick="window._docLabelOpen(\'' + _esc(key).replace(/'/g, "\\'") + '\',' + mi
                     + ');return false;" style="color:var(--ui-accent, #00707d);" title="' + _esc(m.folder || '') + '">📎 ' + _esc(m.name) + '</a>'
                     + ' <a href="#" onclick="window._docLabelToggleImages(\'' + _esc(key).replace(/'/g, "\\'") + '\',' + mi
                     + ');return false;" style="color:#7a5210;">🖼 ' + (st && st.open ? _esc(_t('접기', 'hide'))
                                                                                       : _esc(_t('미리보기', 'preview'))) + '</a>'
                     // 📤 [2026-11-16 요청] "조회해서 열어보고 필요한 자료만 NAS로 복사" — 사람이
                     //    열어보고 판단할 때만, 한 번에 하나씩. 로컬 PC 캐시는 각자 따로라 이렇게
                     //    올려야 다른 팀원도 /sap-label-search 에서 ☁️ 로 찾을 수 있다.
                     + (isNas ? '' : ' <a href="#" onclick="window._docLabelCopyToNas(\'' + _esc(formId).replace(/'/g, "\\'")
                        + '\',' + idx + ',' + mi + ');return false;" style="color:#2f9e44;">📤 '
                        + _esc(_t('NAS로 복사', 'Copy to NAS')) + '</a>');
                if (st && st.open) {
                    if (st.loading) {
                        line += '<div style="margin-top:3px; color:#868e96;">⏳ ' + _esc(_t('이미지 찾는 중…', 'loading…')) + '</div>';
                    } else if (st.error) {
                        // ⚠️ [2026-11-19] 아래 표시/마크/박스/직선/QR·바코드 색은 50% 그레이로
                        //    바꿨지만, 이건 도안 위에 그려지는 내용이 아니라 **오류 안내**라
                        //    눈에 띄어야 하므로 빨강을 그대로 둔다.
                        line += '<div style="margin-top:3px; color:#e03131;">⚠️ ' + _esc(st.error) + '</div>';
                    } else if (!st.images || !st.images.length) {
                        line += '<div style="margin-top:3px; color:#868e96;">'
                              + _esc(_t('이 파일엔 쓸 수 있는 이미지가 없습니다', 'No usable image in this file'))
                              + (st.skipped ? _esc(_t(' (그림 ' + st.skipped + '개는 지원하지 않는 형식).', '.'))
                                            : _esc(_t('.', '.'))) + '</div>';
                    } else {
                        // ⚠️⚠️ [버그 실측] 윈도 경로(`\1`, `\P` 등)를 onclick="...('...')" 문자열에
                        //    그대로 넣으면 JS 가 `\1` 을 **8진 이스케이프**(제어문자)로 읽어 경로가
                        //    조용히 깨진다(백엔드가 그 깨진 경로를 못 찾아 "가져오지 못했습니다") —
                        //    `_docLabelOpen` 처럼 **자리(키)만** 넘기고 실제 값은 저장된 상태에서
                        //    다시 찾는다(문자열 이스케이프가 아예 필요 없어진다).
                        // 📄 [2026-11-12 11차] PDF 는 바로 썸네일을 못 그린다(라이브 캔버스 렌더가
                        //    필요) — 대신 클릭하면 그때 pdf.js 로 1페이지를 그려 저장하는 사각형
                        //    버튼을 보여준다(`_docLabelPickPdfPage`, 이미지 쪽과 같은 자리(key·mi·ii)
                        //    전달 방식 — 경로 문자열은 onclick 에 절대 안 넣는다).
                        line += '<div style="margin-top:3px; display:flex; flex-wrap:wrap; gap:6px;">'
                            + st.images.map(function (im, ii) {
                                if (im.kind === 'pdf') {
                                    return '<div title="' + _esc(im.member) + ' (' + Math.round(im.size / 1024) + 'KB)"'
                                        + ' style="width:90px; height:80px; border:1px solid #dee2e6; border-radius:3px; cursor:pointer;'
                                        + ' display:flex; flex-direction:column; align-items:center; justify-content:center;'
                                        + ' font-size:10px; color:#495057; background:#f8fbfb; text-align:center; padding:2px;"'
                                        + ' onclick="window._docLabelPickPdfPage(\'' + _esc(key).replace(/'/g, "\\'") + '\',' + mi + ',' + ii + ')">'
                                        + '📄 PDF<br>' + _esc(_t('1페이지 저장', 'save page 1')) + '</div>';
                                }
                                var src = BACKEND + '/sap-label-image-bytes?path=' + encodeURIComponent(m.path)
                                    + '&inner=' + encodeURIComponent(im.inner || '') + '&member=' + encodeURIComponent(im.member);
                                return '<img src="' + _esc(src) + '" title="' + _esc(im.member) + ' (' + Math.round(im.size / 1024) + 'KB)"'
                                    + ' style="max-width:90px; max-height:80px; border:1px solid #dee2e6; border-radius:3px; cursor:pointer;"'
                                    + ' onclick="window._docLabelPickImage(\'' + _esc(key).replace(/'/g, "\\'") + '\',' + mi + ',' + ii + ')">';
                            }).join('') + '</div>'
                            + '<div style="font-size:10px; color:#868e96; margin-top:2px;">'
                            + _esc(_t('그림을 누르면 공용 라벨 도안(' + _LABEL_ART_FOLDER + ')으로 저장됩니다.',
                                      'Click a thumbnail to save it as the shared artwork.')) + '</div>';
                    }
                }
                return line;
            }).join('')
            + '</div>'
            + (partial ? ' (' + _esc(_t('너무 많아 일부만', 'truncated')) + ')' : '')
            + (window._docLabelFindAllowSap[key] !== false ? _docLabelSapRefreshLink(key, true) : '');
        window._docLabelFindResult[key] = html;
    };
    // 🔄 [2026-11-12 4차, 사용자 지적] "로컬 폴더 검색"은 과거에 내려받아 둔 사본만 본다 —
    //    SAP 에 라벨이 **새로 등록**되면 그 파일은 아직 로컬에 없어 검색에서 조용히 빠진다.
    //    기존 "📥 문서 다운로드(ZDMSR004)" 배치(`/sap-download-documents-batch`, 이미 있는
    //    기능 — 새 라우트 아님)를 그 코드 하나로 불러 **SAP 에서 직접 받고**, 받은 뒤 같은
    //    로컬 검색을 다시 돌린다. ⚠️ SAP GUI 가 로그인돼 있어야 하고 시간이 걸릴 수 있어
    //    자동으로는 안 돌리고 **사람이 누를 때만** 돈다.
    var _docLabelSapRefreshLink = function (key, found) {
        return '<div class="doc-noprint" style="margin-top:4px;">'
            + '<a href="#" onclick="window._docLabelFetchFromSap(\'' + _esc(key).replace(/'/g, "\\'") + '\');return false;"'
            + ' style="color:#7a5210; font-size:11px; font-weight:bold;">🔄 '
            + _esc(found ? _t('SAP 에서 최신 문서로 다시 받기', 'Fetch the latest from SAP')
                         : _t('SAP 에서 새로 받아오기(최근 등록된 라벨이면 로컬에 아직 없을 수 있습니다)',
                              'Fetch from SAP (a newly registered label may not be downloaded locally yet)'))
            + '</a></div>';
    };
    window._docLabelFetchFromSap = async function (key) {
        var parts = key.split('|'), formId = parts[0], idx = Number(parts[1]);
        var it = (_docData(formId).labelItems || [])[idx];
        var code = String((it && it.code) || '').trim();
        if (!/^\d{4,7}$/.test(code)) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc(_t('6자리 코드를 먼저 적으세요.', 'Enter the 6-digit code first.'));
            window._docRender(); return;
        }
        window._docLabelFindResult[key] = '⏳ ' + _esc(_t('SAP 에서 최신 문서를 받는 중… (SAP GUI 로그인이 필요하고, 1분 이상 걸릴 수 있습니다)',
                                                          'Fetching the latest document from SAP… (SAP GUI must be logged in; may take a minute or more)'));
        window._docRender();
        var res, r;
        try {
            r = await fetch(BACKEND + '/sap-download-documents-batch?materials=' + encodeURIComponent(code) + '&type=P01',
                             { signal: AbortSignal.timeout(170000) });
        } catch (e) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc(_t('백엔드에 닿지 못했거나 시간이 초과됐습니다.', 'Backend unreachable or timed out.'));
            window._docRender(); return;
        }
        if (r.status === 404) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc(_t('백엔드를 재시작해야 쓸 수 있습니다(SAP 문서 다운로드).',
                                                              'Restart the backend to use this.'));
            window._docRender(); return;
        }
        try { res = await r.json(); } catch (e2) { res = null; }
        if (!res || !res.ok) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc((res && res.error) || _t('SAP 에서 받지 못했습니다.', 'Could not fetch from SAP.'))
                + _docLabelSapRefreshLink(key, false);
            window._docRender(); return;
        }
        _toast('✅ ' + (res.message || _t('SAP 에서 받았습니다.', 'Fetched from SAP.')), 'success');
        await window._docLabelFind(formId, idx);   // 받은 뒤 같은 로컬 검색을 다시 돌려 찾는다
    };
    // 🔍 [2026-11-12 7차] 코드뿐 아니라 **라벨규격**(예: "75 X 70")으로도 찾을 수 있다 — 실측
    //    파일명에 치수가 공백 없이 그대로 들어 있다(`...SLV,75X70 (1).XLSX`). 코드/규격 둘 다
    //    같은 결과 렌더링(`_docLabelRenderMatches`)·같은 "SAP 에서 새로 받기" 흐름을 타게
    //    **공용 실행기 하나**로 모은다(검색 경로가 둘이어도 결과 처리는 한 곳).
    var _docLabelSearchRun = async function (formId, idx, qs, allowSapRefresh, notFoundLabel, showCrossProject) {
        var key = formId + '|' + idx;
        window._docLabelFindResult[key] = '⏳ ' + _esc(_t('찾는 중…', 'Searching…'));
        window._docRender();
        var res, r;
        try {
            r = await fetch(BACKEND + '/sap-label-search?' + qs);
        } catch (e) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc(_t('백엔드에 닿지 못했습니다.', 'Backend unreachable.'));
            window._docRender(); return;
        }
        // ⚠️ 404 는 "못 찾았다" 가 아니라 **구버전 백엔드** 다 — 재시작 전엔 이 라우트가 없다
        //    (_docSaveDocx 와 같은 판정, docs/backend-auto-update.md).
        if (r.status === 404) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc(_t('백엔드를 재시작해야 쓸 수 있습니다(라벨 도안 찾기).',
                                                              'Restart the backend to use this.'));
            window._docRender(); return;
        }
        try { res = await r.json(); } catch (e2) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc(_t('응답을 읽지 못했습니다.', 'Could not read the response.'));
            window._docRender(); return;
        }
        if (!res || !res.ok) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc((res && res.error) || _t('검색 실패', 'Search failed'));
        } else if (!res.matches || !res.matches.length) {
            window._docLabelFindResult[key] = '🔍 ' + _esc(_t('도안을 못 찾았습니다(확인해 주세요): ', 'No drawing found for: ')) + _esc(notFoundLabel)
                + (allowSapRefresh ? _docLabelSapRefreshLink(key, false) : '')
                // 🗂️ [2026-11-19, 사용자 요청] 못 찾았을 때 "다른 프로젝트에 등록된 비슷한 라벨"을
                //    보여주는 입구 — 코드 검색일 때만(규격 검색은 코드를 몰라 비교 기준이 없다).
                + (showCrossProject ? ' · <a href="#" onclick="window._docLabelCrossProjectBrowse(\'' + _esc(formId) + '\',' + idx
                    + ');return false;" style="color:#2f9e44;">📂 ' + _esc(_t('다른 프로젝트에 등록된 라벨 보기', 'See labels from other projects'))
                    + '</a>' : '');
        } else {
            window._docLabelFindMatches[key] = res.matches;
            _docLabelRenderMatches(formId, idx, key, res.matches, res.partial, allowSapRefresh);
        }
        window._docRender();
    };
    window._docLabelFind = async function (formId, idx) {
        var it = (_docData(formId).labelItems || [])[idx];
        var code = String((it && it.code) || '').trim();
        var key = formId + '|' + idx;
        if (!/^\d{4,7}$/.test(code)) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc(_t('6자리 코드를 먼저 적으세요.', 'Enter the 6-digit code first.'));
            window._docRender(); return;
        }
        window._docLabelFetchSapDesc(formId, idx, code);   // 도안 찾기와 별개로 끝날 때까지 안 기다림
        await _docLabelSearchRun(formId, idx, 'code=' + encodeURIComponent(code), true, code, true);
    };
    // 📋 [2026-11-13, 사용자 요청] "라벨 규격은 라벨 품목 코드 조회하면 SAP 의 내역을 표시해주면" —
    //    코드로 도안을 찾을 때 SAP 자재 내역(`/sap-material-rows`, ZMM009 — BOM·QA 문답과 같은 경로,
    //    `MAKTX`)도 같이 받아 규격 칸 밑에 참고로 보여준다. **규격 칸을 자동으로 덮어쓰지 않는다**
    //    — 사람이 내역을 보고 직접 규격을 적어 넣는다(SAP 내역 문구가 그대로 "규격"은 아니라서).
    window._docLabelFetchSapDesc = async function (formId, idx, code) {
        var it = (_docData(formId).labelItems || [])[idx];
        if (!it) return;
        try {
            var r = await fetch(BACKEND + '/sap-material-rows?materials=' + encodeURIComponent(code));
            var d = await r.json();
            var m = d && d.ok && d.materials && d.materials[0];
            it.sapDesc = (m && m.MAKTX) || '';
        } catch (e) {
            return;   // 조용히 넘긴다 — 도안 찾기는 이미 따로 끝났고, 이건 참고 정보일 뿐이다
        }
        if (it.sapDesc) { _markDirty(); window._docRender(); }
    };
    // 🤖 [2026-11-13, 사용자 요청] "라벨 품목 코드를 넣지 않는 경우는 AI 문답 창을 띄워서 찾도록
    //    유도해줘" — 코드 칸이 비어 있을 때만 보이는 버튼. 기존 AI 문답 입구를 그대로 쓴다
    //    (`openGanttQaModal→#gantt-qa-input→focus`, js/71 과 같은 방식 — 입구를 베끼지 않는다).
    window._docLabelAskAiCode = function (formId, idx) {
        var it = (_docData(formId).labelItems || [])[idx];
        var size = String((it && it.size) || '').trim();
        var q = size
            ? _t('라벨품목코드를 모르겠습니다 — 규격 ' + size + ' 라벨의 SAP 자재코드를 찾아주세요.',
                 'I don\'t know the label item code — please help me find the SAP material code for a ' + size + ' label.')
            : _t('라벨품목코드를 모르겠습니다 — 이 라벨의 SAP 자재코드를 찾아주세요.',
                 'I don\'t know the label item code — please help me find the SAP material code for this label.');
        if (!window.openGanttQaModal) { _toast('⚠️ ' + _t('AI 문답 창을 열지 못했습니다.', 'Could not open the AI chat.'), 'error'); return; }
        window.openGanttQaModal();
        var apply = function () {
            var inp = document.getElementById('gantt-qa-input');
            if (!inp) return;
            inp.value = q;
            inp.focus();
            try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) { /* 〃 */ }
        };
        apply();
        setTimeout(apply, 80);   // openGanttQaModal 자체 focus(js/04h, 50ms 뒤)보다 늦게 한 번 더
    };
    window._docLabelFindBySize = async function (formId, idx) {
        var it = (_docData(formId).labelItems || [])[idx];
        var size = String((it && it.size) || '').trim();
        var key = formId + '|' + idx;
        if (size.length < 3) {
            window._docLabelFindResult[key] = '⚠️ ' + _esc(_t('라벨규격을 먼저 적으세요(3자 이상).', 'Enter the label size first (3+ chars).'));
            window._docRender(); return;
        }
        // ⚠️ 규격만으로는 코드를 모르니 SAP "다시 받기"(자재번호 필요)는 못 쓴다 — 링크를 안 보인다.
        await _docLabelSearchRun(formId, idx, 'q=' + encodeURIComponent(size), false, size);
    };
    // 🗂️🗂️ [2026-11-19, 사용자 요청] "다른 프로젝트에서 라벨 도안을 불러오고 라벨정보를 새로
    //    적는 것보다, 다른 프로젝트의 라벨 사양을 가져오면 일부 정보만 수정하면 좋겠다" — 표시·
    //    인증마크·QR/바코드까지 포함한 **라벨 하나 전체**를 다른 프로젝트에서 그대로 복사해 와서
    //    시작점으로 삼고, 다른 값만 고치게 한다. 범위는 **같은 팀만**(다른 팀까지 훑지 않음).
    //    ⚠️ 도안(사진)·표시 내용은 이미 "코드 하나당 파일 하나"로 전사 공용(`_LABEL_ART_FOLDER`)
    //    이다 — 그래서 다른 프로젝트 라벨 목록에서 **코드만** 모으면, 그 뒤 미리보기는 기존
    //    코드-공용 경로(`_docLabelNotesLoad`/`_docLabelArtIndex`)를 그대로 타면 된다. "불러오기"는
    //    그 공용 내용을 **새 코드로 복사**하는 것(원본은 그대로, 복사 뒤엔 서로 독립).
    window._docLabelCrossProjectCache = window._docLabelCrossProjectCache || null;   // {items, at}
    window._docLabelCrossProjectScan = async function () {
        var cache = window._docLabelCrossProjectCache;
        if (cache && (Date.now() - cache.at) < 10 * 60 * 1000) return cache.items;
        var myTeam = String((window.projectMeta && window.projectMeta.팀) || '').trim();
        var items = [];
        if (myTeam && window._msLoadProjectIndex && window.nasAppFile) {
            var list = [];
            try { list = await window._msLoadProjectIndex(); } catch (e) { list = []; }
            var mine = (list || []).filter(function (p) { return p && String(p.team || '').trim() === myTeam; });
            for (var pi = 0; pi < mine.length; pi++) {
                var p = mine[pi], d = null;
                try {
                    var rel = (p.team ? p.team + '/' : '') + p.file_name;
                    d = await window.nasAppFile.get(rel, { json: true });
                    if (!d && window._storageRelOfId && p.drive_file_id) {
                        var liveRel = window._storageRelOfId(p.drive_file_id);
                        if (liveRel && liveRel !== rel) d = await window.nasAppFile.get(liveRel, { json: true });
                    }
                } catch (e) { d = null; }
                if (!d || !d.tabData || !d.tabData.documents) continue;
                var plabel = p.model || p.customer || p.file_name;
                Object.keys(d.tabData.documents).forEach(function (dk) {
                    if (!/^label-spec(#.+)?$/.test(dk)) return;
                    var revs = (d.tabData.documents[dk] && d.tabData.documents[dk].revisions) || {};
                    Object.keys(revs).forEach(function (rk) {
                        (revs[rk].labelItems || []).forEach(function (it) {
                            var c = String((it && it.code) || '').trim();
                            if (!/^\d{4,7}$/.test(c)) return;
                            items.push({ code: c, projectLabel: plabel });
                        });
                    });
                });
            }
        }
        var seen = {}, dedup = [];
        items.forEach(function (it) {
            var k = it.code + '|' + it.projectLabel;
            if (seen[k]) return;
            seen[k] = 1; dedup.push(it);
        });
        window._docLabelCrossProjectCache = { items: dedup, at: Date.now() };
        return dedup;
    };
    window._docLabelCrossProjectState = null;   // {formId, idx, items, filterProject, slide}
    var _docLabelCrossProjectFiltered = function (st) {
        var f = st.filterProject ? st.items.filter(function (it) { return it.projectLabel === st.filterProject; }) : st.items;
        return f.length ? f : st.items;
    };
    window._docLabelCrossProjectBrowse = async function (formId, idx) {
        _toast('⏳ ' + _t('우리 팀 다른 프로젝트를 훑는 중…(시간이 걸릴 수 있습니다)',
                           'Scanning other projects on your team… (may take a moment)'), 'info');
        var items;
        try { items = await window._docLabelCrossProjectScan(); } catch (e) { items = []; }
        if (!items.length) {
            _toast('⚠️ ' + _t('우리 팀 다른 프로젝트에 등록된 라벨을 찾지 못했습니다.',
                               'No labels found in other projects on your team.'), 'error');
            return;
        }
        if (!window._docLabelArtIndex && window._docLabelArtLoad) await window._docLabelArtLoad();
        window._docLabelCrossProjectState = { formId: formId, idx: idx, items: items, filterProject: '', slide: 0 };
        _docLabelCrossProjectRender();
    };
    window._docLabelCrossProjectFilterSet = function (v) {
        var st = window._docLabelCrossProjectState; if (!st) return;
        st.filterProject = v; st.slide = 0;
        _docLabelCrossProjectRender();
    };
    window._docLabelCrossProjectNav = function (dir) {
        var st = window._docLabelCrossProjectState; if (!st) return;
        var filtered = _docLabelCrossProjectFiltered(st);
        if (!filtered.length) return;
        st.slide = (st.slide + dir + filtered.length) % filtered.length;
        _docLabelCrossProjectRender();
    };
    window._docLabelCrossProjectClose = function () {
        window._docLabelCrossProjectState = null;
        var ov = document.getElementById('doclabelcp-overlay');
        if (ov) ov.style.display = 'none';
    };
    var _docLabelCrossProjectRender = function () {
        var st = window._docLabelCrossProjectState; if (!st) return;
        var filtered = _docLabelCrossProjectFiltered(st);
        if (st.slide >= filtered.length) st.slide = 0;
        var cur = filtered[st.slide];
        var seenP = {}, projects = [];
        st.items.forEach(function (it) { if (!seenP[it.projectLabel]) { seenP[it.projectLabel] = 1; projects.push(it.projectLabel); } });
        var ov = document.getElementById('doclabelcp-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'doclabelcp-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9650; pointer-events:none; background:none;';
            document.body.appendChild(ov);
        }
        ov.style.display = 'flex';
        var needLoad = cur && window._docLabelNotesCache[cur.code] === undefined;
        var previewHtml;
        if (!cur) {
            previewHtml = '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('표시할 라벨이 없습니다.', 'No labels to show.')) + '</div>';
        } else if (needLoad) {
            previewHtml = '<div style="padding:30px; color:#868e96;">⏳ ' + _esc(_t('불러오는 중…', 'Loading…')) + '</div>';
            window._docLabelNotesLoad(cur.code).then(function () { _docLabelCrossProjectRender(); });
        } else {
            var artFile = window._docLabelArtIndex && window._docLabelArtIndex[cur.code];
            var notes = window._docLabelNotesCache[cur.code] || [];
            var marks = window._docLabelMarksCache[cur.code] || [];
            var boxes = window._docLabelBoxesCache[cur.code] || [];
            var codes = window._docLabelCodesCache[cur.code] || [];
            previewHtml = '<div style="padding:14px; text-align:center;">'
                + (artFile
                    ? '<div id="doclabelcp-imgwrap" style="position:relative; display:inline-block;">'
                      + '<img id="doclabelcp-img" src="' + _esc(_docLabelArtSrc(cur.code, artFile)) + '"'
                      + ' style="max-width:100%; max-height:280px; border:1px solid #dee2e6; border-radius:3px; display:block;">'
                      + _docLabelNoteMarkersHtml(notes, false, cur.code)
                      + _docLabelMarkMarkersHtml(marks, false, cur.code)
                      + _docLabelBoxMarkersHtml(boxes, false, cur.code)
                      + _docLabelCodeMarkersHtml(codes, false, cur.code)
                      + '</div>'
                    : '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + _esc(_t('도안 이미지가 없습니다.', 'No artwork image.')) + '</div>');
        }
        ov.innerHTML = '<div id="doclabelcp-box" style="pointer-events:all; position:fixed; left:50%; top:8%;'
            + ' transform:translateX(-50%); width:min(520px,92vw); max-height:84vh; display:flex; flex-direction:column;'
            + ' background:#fff; border:1px solid #a3d9e0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
            + '<div id="doclabelcp-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; padding:13px 18px;'
            + ' background:#fff8e6; border-bottom:1px solid #ffe08a; color:#7a5210; font-weight:bold; font-size:14px; cursor:grab;">'
            + '<span>📂 ' + _esc(_t('다른 프로젝트 라벨 불러오기', 'Import label from another project')) + '</span>'
            + '<button onclick="window._docLabelCrossProjectClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
            + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
            // 🏷 [2026-11-19, 사용자 요청] "검색된 라벨을 프로젝트명 드롭다운으로 — 더 빨리 찾게" —
            //    슬라이드로 하나씩 넘기지 않고 프로젝트를 바로 골라 그 프로젝트 라벨들만 본다.
            + '<div style="flex-shrink:0; padding:8px 12px; border-bottom:1px solid #e9ecef; font-size:12.5px;">'
            + _esc(_t('프로젝트', 'Project')) + ': <select onchange="window._docLabelCrossProjectFilterSet(this.value)" style="font-size:12.5px;">'
            + '<option value="">' + _esc(_t('전체', 'All')) + '</option>'
            + projects.map(function (pl) {
                return '<option value="' + _esc(pl) + '"' + (st.filterProject === pl ? ' selected' : '') + '>' + _esc(pl) + '</option>';
            }).join('') + '</select></div>'
            + '<div style="flex:1; min-height:0; overflow:auto;">'
            + '<div style="display:flex; align-items:center; justify-content:center; gap:10px; padding:6px 0 0;">'
            + '<a href="#" onclick="window._docLabelCrossProjectNav(-1);return false;" style="font-size:18px; color:var(--ui-accent, #00707d); text-decoration:none;">◀</a>'
            + '<span style="font-size:12.5px; color:#495057;">' + (cur ? ('<b>' + _esc(cur.code) + '</b> — ' + _esc(cur.projectLabel)) : '') + '</span>'
            + '<a href="#" onclick="window._docLabelCrossProjectNav(1);return false;" style="font-size:18px; color:var(--ui-accent, #00707d); text-decoration:none;">▶</a>'
            + '</div>'
            + '<div style="font-size:11px; color:#868e96; text-align:center;">' + (filtered.length ? (st.slide + 1) + ' / ' + filtered.length : '') + '</div>'
            + previewHtml
            + '</div>'
            + '<div style="flex-shrink:0; padding:10px 12px; border-top:1px solid #e9ecef; text-align:center;">'
            + (cur && !needLoad
                ? '<button onclick="window._docLabelCrossProjectImport()" style="padding:7px 16px; font-size:12.5px; font-weight:bold;'
                  + ' cursor:pointer; border:1px solid #a8dab8; background:#e6f6ea; color:#1f7a3d; border-radius:6px;">'
                  + '📥 ' + _esc(_t('이 라벨 불러오기', 'Import this label')) + '</button>'
                : '')
            + '</div></div>';
        // 🪟 [2026-11-23 사용자 제보 "모달 통일성 미적용"] 이 모달만 _makeDraggable을 한 번도
        // 안 불러서 드래그·8방향 리사이즈·최소화·헤더색 테두리가 전부 빠져 있었다 — 같은
        // 계열(docrevvs·doclabelart·docopt 등) 형제 모달은 전부 걸려 있었는데 이것만 빠졌다.
        // 매번 innerHTML을 통째로 다시 그리므로(위) JIRA 상세 모달과 같은 방식으로 그릴 때마다 다시 건다.
        if (window._makeDraggable) window._makeDraggable('doclabelcp-box', 'doclabelcp-drag');
        if (window._bindClickToFront) window._bindClickToFront('doclabelcp-overlay');
        if (window.bringModalToFront) window.bringModalToFront('doclabelcp-overlay');
        if (cur && !needLoad) {
            var img = document.getElementById('doclabelcp-img');
            var wrap = document.getElementById('doclabelcp-imgwrap');
            if (img && wrap) {
                var applyFont = function () {
                    window._docLabelNotesApplyFont(wrap, img, cur.code);
                    window._docLabelLinesApply(wrap, img, cur.code, false);
                    window._docLabelCodesApply(wrap, cur.code);
                    window._docLabelMarksApply(wrap);
                };
                if (img.complete) applyFont(); else img.addEventListener('load', applyFont, { once: true });
            }
        }
    };
    window._docLabelCrossProjectImport = async function () {
        var st = window._docLabelCrossProjectState; if (!st) return;
        var filtered = _docLabelCrossProjectFiltered(st);
        var cur = filtered[st.slide]; if (!cur) return;
        var it = (_docData(st.formId).labelItems || [])[st.idx];
        var targetCode = String((it && it.code) || '').trim();
        if (!targetCode) { _toast('⚠️ ' + _t('먼저 코드를 적으세요.', 'Enter the code first.'), 'error'); return; }
        if (targetCode === cur.code) {
            _toast('⚠️ ' + _t('같은 코드입니다 — 이미 자동으로 같은 내용을 씁니다.', 'Same code — content is already shared automatically.'), 'error');
            return;
        }
        if (!confirm(_t('"' + cur.code + '"(' + cur.projectLabel + ')의 도안·표시 내용을 복사해서 "' + targetCode + '"로 저장합니다. 계속할까요?',
                          'Copy the artwork and overlay content to "' + targetCode + '". Continue?'))) return;
        _toast('⏳ ' + _t('복사하는 중…', 'Copying…'), 'info');
        try { await window._docLabelNotesLoad(cur.code); } catch (e) { /* 무시 */ }
        var srcArtFile = window._docLabelArtIndex && window._docLabelArtIndex[cur.code];
        if (srcArtFile) {
            try {
                var r = await fetch(BACKEND + '/doc/get?folder=' + encodeURIComponent(_LABEL_ART_FOLDER) + '&name=' + encodeURIComponent(srcArtFile));
                if (r.ok) {
                    var blob = await r.blob();
                    var ext = (srcArtFile.split('.').pop() || 'png').toLowerCase();
                    var fname = targetCode + '.' + ext;
                    var up = await window._dgUploadBlob(_LABEL_ART_FOLDER, fname, blob, { forceOverwrite: true });
                    if (up.ok) {
                        window._docLabelArtIndex = window._docLabelArtIndex || {};
                        window._docLabelArtIndex[targetCode] = fname;
                        _docLabelBumpVer(targetCode);
                    }
                }
            } catch (e) { /* 사진 복사가 실패해도 표시 내용만이라도 복사한다 */ }
        }
        // ⚠️ 깊은 복사 — 원본 배열/객체를 그대로 물려주면 나중에 원본 프로젝트(코드)에도 영향을 준다.
        window._docLabelNotesCache[targetCode] = JSON.parse(JSON.stringify(window._docLabelNotesCache[cur.code] || []));
        window._docLabelMarksCache[targetCode] = JSON.parse(JSON.stringify(window._docLabelMarksCache[cur.code] || []));
        window._docLabelBoxesCache[targetCode] = JSON.parse(JSON.stringify(window._docLabelBoxesCache[cur.code] || []));
        window._docLabelLinesCache[targetCode] = JSON.parse(JSON.stringify(window._docLabelLinesCache[cur.code] || []));
        window._docLabelCodesCache[targetCode] = JSON.parse(JSON.stringify(window._docLabelCodesCache[cur.code] || []));
        window._docLabelSizeCache[targetCode] = window._docLabelSizeCache[cur.code] ? JSON.parse(JSON.stringify(window._docLabelSizeCache[cur.code])) : null;
        window._docLabelThumbSizeCache[targetCode] = null;   // 표 썸네일 크기는 새로 맞추게 비워둔다
        window._docLabelNoteFontScale[targetCode] = window._docLabelNoteFontScale[cur.code] || 1;
        var saved = await window._docLabelNotesSave(targetCode);
        if (!saved) { _toast('⚠️ ' + _t('저장하지 못했습니다.', 'Could not save.'), 'error'); return; }
        window._docLabelCrossProjectClose();
        delete window._docLabelFindResult[st.formId + '|' + st.idx];
        _toast('✅ ' + _t('다른 프로젝트의 라벨을 복사했습니다 — 다른 값만 고치면 됩니다.',
                           'Imported the label from the other project — just edit the parts that differ.'), 'success');
        _docLabelRefresh();
    };
    window._docLabelToggleImages = async function (key, mi) {
        var parts = key.split('|'), formId = parts[0], idx = Number(parts[1]);
        var matches = window._docLabelFindMatches[key] || [];
        var skey = key + '|' + mi, cur = window._docLabelImgState[skey];
        if (cur && cur.open) {
            window._docLabelImgState[skey] = { open: false };
            _docLabelRenderMatches(formId, idx, key, matches, false);
            window._docRender(); return;
        }
        var m = matches[mi];
        if (!m) return;
        window._docLabelImgState[skey] = { open: true, loading: true, images: [] };
        _docLabelRenderMatches(formId, idx, key, matches, false);
        window._docRender();
        var res, r;
        try {
            r = await fetch(BACKEND + '/sap-label-images?path=' + encodeURIComponent(m.path));
        } catch (e) {
            window._docLabelImgState[skey] = { open: true, loading: false, images: [],
                                                error: _t('백엔드에 닿지 못했습니다.', 'Backend unreachable.') };
            _docLabelRenderMatches(formId, idx, key, matches, false); window._docRender(); return;
        }
        if (r.status === 404) {
            window._docLabelImgState[skey] = { open: true, loading: false, images: [],
                                                error: _t('백엔드를 재시작해야 쓸 수 있습니다.', 'Restart the backend to use this.') };
            _docLabelRenderMatches(formId, idx, key, matches, false); window._docRender(); return;
        }
        try { res = await r.json(); } catch (e2) { res = null; }
        window._docLabelImgState[skey] = { open: true, loading: false,
            images: (res && res.ok) ? res.images : [], skipped: res && res.skipped,
            error: (!res || !res.ok) ? ((res && res.error) || _t('이미지 목록을 읽지 못했습니다.', 'Could not list images.')) : '' };
        _docLabelRenderMatches(formId, idx, key, matches, false);
        window._docRender();
    };
    // ⚠️⚠️ [2026-11-12 실측 버그] `(formId, idx, path, inner, member)` 로 **경로를 onclick 문자열에
    //    직접 박았더니** 윈도 경로의 `\1`(예: `...P01202300096\124291...`) 을 JS 가 **8진
    //    이스케이프**(제어문자)로 읽어 경로가 조용히 깨졌다 — 백엔드가 그 경로를 못 찾아 매번
    //    "이미지를 가져오지 못했습니다" 로 끝났다(사용자 신고: "토스트만 뜨고 아무 반응 없음").
    //    `_docLabelOpen` 과 같은 방식으로 **자리(key·mi·ii)만** 받고 실제 경로는 이미 저장된
    //    `_docLabelFindMatches`/`_docLabelImgState` 에서 다시 찾는다 — 문자열 이스케이프가 아예
    //    필요 없어진다.
    window._docLabelPickImage = async function (key, mi, ii) {
        var parts = key.split('|'), formId = parts[0], idx = Number(parts[1]);
        var m = (window._docLabelFindMatches[key] || [])[mi];
        var im = (window._docLabelImgState[key + '|' + mi] && window._docLabelImgState[key + '|' + mi].images || [])[ii];
        if (!m || !im) { _toast('⚠️ ' + _t('이 그림을 더 이상 찾을 수 없습니다 — 미리보기를 다시 열어주세요.',
                                           'This image is no longer available — reopen the preview.'), 'error'); return; }
        var it = (_docData(formId).labelItems || [])[idx];
        var code = String((it && it.code) || '').trim();
        if (!code) { _toast('⚠️ ' + _t('코드를 먼저 적으세요.', 'Enter the code first.'), 'error'); return; }
        _toast('⏳ ' + _t('이미지를 가져오는 중…', 'Fetching…'), 'info');
        var blob;
        try {
            var r = await fetch(BACKEND + '/sap-label-image-bytes?path=' + encodeURIComponent(m.path)
                + '&inner=' + encodeURIComponent(im.inner || '') + '&member=' + encodeURIComponent(im.member));
            if (!r.ok) { _toast('⚠️ ' + _t('이미지를 가져오지 못했습니다.', 'Could not fetch the image.'), 'error'); return; }
            blob = await r.blob();
        } catch (e) {
            _toast('⚠️ ' + _t('백엔드에 닿지 못했습니다.', 'Backend unreachable.'), 'error'); return;
        }
        var ext = (String(im.member).split('.').pop() || 'png').toLowerCase();
        var fname = code + '.' + ext;
        if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
        // ⚠️ 공용 자료다 — 코드 하나당 파일 하나(덮어쓰기 확인 없이): 같은 코드를 다시 고르는 건
        //    "이 코드엔 이 도안이 맞다"는 정정이라, 그 정정은 이 코드를 쓰는 모두에게 적용돼야 한다.
        var res = await window._dgUploadBlob(_LABEL_ART_FOLDER, fname, blob, { forceOverwrite: true });
        if (!res.ok) { _toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Could not save: ') + (res.error || ''), 'error'); return; }
        window._docLabelArtIndex = window._docLabelArtIndex || {};
        window._docLabelArtIndex[code] = fname;
        _docLabelBumpVer(code);
        delete window._docLabelFindResult[formId + '|' + idx];
        Object.keys(window._docLabelImgState).forEach(function (k) {
            if (k.indexOf(formId + '|' + idx + '|') === 0) delete window._docLabelImgState[k];
        });
        _toast('✅ ' + _t('공용 라벨 도안(' + _LABEL_ART_FOLDER + ')에 저장했습니다: ' + fname,
                          'Saved to the shared label artwork library.'), 'success');
        window._docRender();
    };
    // 📄 [2026-11-12 11차, 사용자 요청 "PDF 파일도 도안 검색에 추가해줘"] 서버는 PDF 원본 바이트만
    //    그대로 주고(`/sap-label-image-bytes`, member=`__pdf_page1__`), **1페이지를 PNG 로 바꾸는
    //    건 이 함수**다 — 이미 전역 로드된 pdf.js(`pdfjsLib`, `02-pdfjs-worker-init.js`)를 그대로
    //    쓴다(서버에 새 PDF 의존성을 더하지 않는다). 결과는 이미지 쪽과 똑같이 공용 도안으로 저장.
    window._docLabelPickPdfPage = async function (key, mi, ii) {
        var parts = key.split('|'), formId = parts[0], idx = Number(parts[1]);
        var m = (window._docLabelFindMatches[key] || [])[mi];
        var im = (window._docLabelImgState[key + '|' + mi] && window._docLabelImgState[key + '|' + mi].images || [])[ii];
        if (!m || !im) { _toast('⚠️ ' + _t('이 PDF 를 더 이상 찾을 수 없습니다 — 미리보기를 다시 열어주세요.',
                                           'This PDF is no longer available — reopen the preview.'), 'error'); return; }
        var it = (_docData(formId).labelItems || [])[idx];
        var code = String((it && it.code) || '').trim();
        if (!code) { _toast('⚠️ ' + _t('코드를 먼저 적으세요.', 'Enter the code first.'), 'error'); return; }
        if (!window.pdfjsLib) {
            _toast('⚠️ ' + _t('PDF 처리 기능을 불러오지 못했습니다.', 'PDF support failed to load.'), 'error'); return;
        }
        _toast('⏳ ' + _t('PDF 페이지를 그리는 중…', 'Rendering the PDF page…'), 'info');
        try {
            var r = await fetch(BACKEND + '/sap-label-image-bytes?path=' + encodeURIComponent(m.path)
                + '&inner=' + encodeURIComponent(im.inner || '') + '&member=' + encodeURIComponent(im.member));
            if (!r.ok) { _toast('⚠️ ' + _t('PDF 를 가져오지 못했습니다.', 'Could not fetch the PDF.'), 'error'); return; }
            var buf = await r.arrayBuffer();
            var pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
            var page = await pdf.getPage(1);
            var viewport = page.getViewport({ scale: 2 });
            var canvas = document.createElement('canvas');
            canvas.width = viewport.width; canvas.height = viewport.height;
            await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
            var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
            if (!blob) { _toast('⚠️ ' + _t('변환에 실패했습니다.', 'Conversion failed.'), 'error'); return; }
            if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
            var fname = code + '.png';
            var res = await window._dgUploadBlob(_LABEL_ART_FOLDER, fname, blob, { forceOverwrite: true });
            if (!res.ok) { _toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Could not save: ') + (res.error || ''), 'error'); return; }
            window._docLabelArtIndex = window._docLabelArtIndex || {};
            window._docLabelArtIndex[code] = fname;
            _docLabelBumpVer(code);
            delete window._docLabelFindResult[formId + '|' + idx];
            Object.keys(window._docLabelImgState).forEach(function (k) {
                if (k.indexOf(formId + '|' + idx + '|') === 0) delete window._docLabelImgState[k];
            });
            _toast('✅ ' + _t('공용 라벨 도안(' + _LABEL_ART_FOLDER + ')에 저장했습니다(PDF 1페이지): ' + fname,
                              'Saved PDF page 1 to the shared artwork library.'), 'success');
            window._docRender();
        } catch (e) {
            _toast('⚠️ ' + _t('PDF 를 처리하지 못했습니다: ', 'Could not process the PDF: ') + (e && e.message || e), 'error');
        }
    };
    window._docLabelOpen = async function (key, mi) {
        var m = (window._docLabelFindMatches[key] || [])[mi];
        if (!m) return;
        try {
            var r = await fetch(BACKEND + '/sap-open-file?path=' + encodeURIComponent(m.path));
            if (r.status === 404) {
                _toast('⚠️ ' + _t('백엔드를 재시작해야 쓸 수 있습니다(파일 열기).', 'Restart the backend to use this.'), 'error');
                return;
            }
            var res = await r.json();
            if (!res || !res.ok) _toast('⚠️ ' + _esc((res && res.error) || _t('열지 못했습니다.', 'Could not open.')), 'error');
        } catch (e) {
            _toast('⚠️ ' + _t('백엔드에 닿지 못했습니다.', 'Backend unreachable.'), 'error');
        }
    };
    // 📤 [2026-11-16 요청] "조회해서 열어보고 필요한 자료만 NAS로 복사 / 전체 팀원이 사용하는데
    //    도움이 되는 방향으로" — 로컬 PC 캐시(`C:\SAP_DMS\...`)는 사람마다 따로라, 내가 이미
    //    열어서 확인한 SAP 원본을 다른 팀원 PC 는 모른다. 자동으로 전부 옮기진 않고(그건
    //    "전부"가 아니라 "라벨만" 요구와 어긋난다) **한 파일씩, 사람이 확인하고 누를 때만**
    //    팀 공용 NAS(`라벨도안/원본/<코드>/`)로 복사한다 — 그래야 다른 팀원이 같은 코드로
    //    검색할 때 ☁️ 로 바로 보인다(`/sap-label-search` 가 그 폴더도 같이 본다).
    window._docLabelCopyToNas = async function (formId, idx, mi) {
        var key = formId + '|' + idx;
        var m = (window._docLabelFindMatches[key] || [])[mi];
        if (!m) return;
        var it = (_docData(formId).labelItems || [])[idx];
        var code = String((it && it.code) || '').trim();
        if (!/^\d{6}$/.test(code)) {
            _toast('⚠️ ' + _t('라벨품목코드(6자리)가 없습니다.', 'No 6-digit label code on this row.'), 'error');
            return;
        }
        if (!confirm(_t('"' + m.name + '" 을(를) 팀 공용 NAS(라벨도안/원본/' + code + '/)로 복사할까요? — 다른 팀원도 이 코드로 검색하면 보이게 됩니다.',
                        'Copy "' + m.name + '" to the shared NAS folder (라벨도안/원본/' + code + '/)? Other teammates will see it when they search this code.'))) {
            return;
        }
        _toast('⏳ ' + _t('NAS로 복사하는 중…', 'Copying to NAS…'), 'info');
        try {
            var r = await fetch(BACKEND + '/sap-label-save-to-nas', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path: m.path, code: code })
            });
            if (r.status === 404) {
                _toast('⚠️ ' + _t('백엔드를 재시작해야 쓸 수 있습니다(NAS로 복사).', 'Restart the backend to use this.'), 'error');
                return;
            }
            var res = await r.json();
            if (!res || !res.ok) {
                _toast('⚠️ ' + _esc((res && res.error) || _t('복사하지 못했습니다.', 'Could not copy.')), 'error');
                return;
            }
            _toast('✅ ' + _t('NAS 공용 폴더로 복사했습니다: ' + res.folder + '/' + res.name,
                              'Copied to the shared NAS folder: ' + res.folder + '/' + res.name), 'success');
        } catch (e) {
            _toast('⚠️ ' + _t('백엔드에 닿지 못했습니다.', 'Backend unreachable.'), 'error');
        }
    };
    // 📥 엑셀 불러오기(js/72 `_labelSpecImportFile`)가 다리로 부른다 — `_docData` 가 이 파일의
    //    닫힌 스코프 안에 있어서 파서(순수 함수, 앱 상태를 모른다) 쪽에서 직접 못 건드린다.
    //    ⚠️ 이미 적어 둔 내용이 있으면 **1회 확인** 후에만 통째로 바꾼다(되돌릴 길이 없어서다).
    window._docLabelImportApply = function (formId, parsed) {
        var d = _docData(formId);
        var has = (d.labelItems && d.labelItems.length)
            || (d.labelCerts && ((d.labelCerts.certs || []).length || (d.labelCerts.ratings || []).length));
        if (has && !confirm(_t('지금 있는 라벨 목록·인증/정격 표를 불러온 내용으로 덮어씁니다. 계속할까요?',
                                'Overwrite the current labels and cert/rating table with the imported file?'))) {
            return false;
        }
        d.labelItems = parsed.items || [];
        d.labelCerts = { certs: parsed.certs || [], ratings: parsed.ratings || [] };
        // BUYER/MODEL/품목코드/작성일자는 이미 프로젝트 값에서 자동으로 채워지니 건드리지 않는다
        // — REV 만 사람이 아직 안 적었을 때만 채운다(자동 소스가 없는 유일한 칸이다).
        if (parsed.rev && !_hasOwn(formId, 'REV')) window._docSetField(formId, 'REV', parsed.rev);
        window._docLabelFindResult = {}; window._docLabelFindMatches = {};   // 옛 찾기 결과는 자리가 안 맞을 수 있다
        _markDirty(); window._docRender();
        return true;
    };

    // ➕ [2026-11-09 요청] 항목(묶음)마다 **내역을 더할 수 있다**.
    //   ⚠️ 저장은 `checkAdd['<시트>\u0000<묶음>'] = [{id, q}]` 이고 **id 는 만들 때 한 번** 정한다 —
    //      번호(자리)로 두면 앞 줄을 지우는 순간 아래 줄들의 체크가 통째로 밀린다(해상도와 같은 함정).
    //   ⚠️⚠️ **그리기만 해도 저장이 커지면 안 된다** — 읽기(`_checkAddRead`)는 없으면 빈 배열을
    //      돌려주기만 하고, 칸을 **만드는 건 더할 때뿐**이다. 처음엔 읽기에서도 만들었더니
    //      화면 한 번 그릴 때마다 묶음 21개가 빈 배열로 프로젝트 파일에 적혔다(실측).
    var _checkAddKey = function (sheetKey, group) { return sheetKey + '\u0000' + group; };
    var _checkAddRead = function (id, sheetKey, group) {
        var d = _docData(id);
        return (d.checkAdd && d.checkAdd[_checkAddKey(sheetKey, group)]) || [];
    };
    var _checkAdd = function (id, sheetKey, group) {
        var d = _docData(id);
        d.checkAdd = d.checkAdd || {};
        var k = _checkAddKey(sheetKey, group);
        d.checkAdd[k] = d.checkAdd[k] || [];
        return d.checkAdd[k];
    };
    window._docCheckAddRow = function (formId, sheetKey, group) {
        _checkAdd(formId, sheetKey, group).push({
            id: 'add' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q: ''
        });
        _markDirty(); window._docRender();
    };
    window._docCheckDelRow = function (formId, sheetKey, group, rowId) {
        var list = _checkAdd(formId, sheetKey, group);
        var i = -1;
        list.forEach(function (r, n) { if (r.id === rowId) i = n; });
        if (i < 0) return;
        var q = String(list[i].q || '').trim();
        if (q && !confirm(_t('이 내역을 지웁니다:\n\n' + q + '\n\n체크한 것도 같이 사라집니다.', 'Delete this item?'))) return;
        list.splice(i, 1);
        _markDirty(); window._docRender();
    };

    var _sheetItems = function (sh, formId) {
        var out = [], done = {};
        var push = function (it) { out.push(it); };
        (sh.items || []).forEach(function (it, n) {
            if (RES_GROUPS.indexOf(it.g) < 0) { push({ g: it.g, q: it.q, id: String(n) }); return; }
            if (done[it.g]) return;                 // 묶음 전체를 **한 번만** 바꿔 넣는다
            done[it.g] = 1;
            var picked = window.resSelectedRows ? window.resSelectedRows() : [];
            picked.forEach(function (r) {
                var ports = (window.RES_PORTS || []).filter(function (p) { return r.ports[p.key]; })
                    .map(function (p) { return p.label; }).join('·');
                push({ g: it.g, q: r.label + (ports ? '  (' + ports + ')' : ''), id: 'res:' + r.key, res: true });
            });
            if (!picked.length) push({ g: it.g, q: '', id: 'res:none', empty: true });
        });
        // ➕ 사람이 보탠 내역을 **그 묶음 끝에** 붙인다(묶음이 끊기지 않게 — rowspan 이 연속을 본다)
        if (formId) {
            var groups = [];
            out.forEach(function (it) { if (groups.indexOf(it.g) < 0) groups.push(it.g); });
            var merged = [];
            groups.forEach(function (g) {
                out.forEach(function (it) { if (it.g === g) merged.push(it); });
                _checkAddRead(formId, sh.key, g).forEach(function (r) {
                    merged.push({ g: g, q: r.q || '', id: r.id, added: true });
                });
            });
            out = merged;
        }
        return out;
    };

    // ── 📦 회차 (샘플 출고 이력이 곧 회차 목록이다) ──────────────────────
    //   ⚠️ 회차는 **출고 이력 한 곳**에서만 온다 — 따로 목록을 두면 "이력엔 있는데 문서는 없다"
    //      가 생긴다. 이력에 회차를 더하면 그 회차의 Sample Report 가 **그 자리에서 생긴다**.
    var HIST_FORM = 'proto-req';         // 이력의 주인 — 어느 문서를 보고 있든 같은 목록이다

    // 📦📦 [2026-11-09 사용자 요청] **한 단계 안에서도 회차가 여럿일 수 있다**
    //   ("PROTO A 에서도 회차가 있을 수 있음 / 각 단계에서 1,2,3,4,5 회차로 제작할 수 있는 경우")
    //   → 샘플 하나를 가리키는 이름은 **단계(stage) + 회차(seq)** 다.
    //   ⚠️⚠️ 1차는 **단계 이름 그대로**다(`PROTO A`). 꼬리를 붙이면 이미 적어 둔 문서의 저장 열쇠
    //      (`sample-report@PROTO A`)가 어긋나 **그동안 쓴 내용이 통째로 안 보인다**.
    //      2차부터만 `PROTO A 2차` 가 된다.
    var _roundLabel = function (r) {
        var st = String((r && r.stage) || '').trim();
        var sq = String((r && r.seq) || '').trim();
        if (!st) return '';
        if (!sq || sq === '1') return st;
        return st + ' ' + sq + _t('차', '');
    };
    window._docRoundLabel = _roundLabel;

    var _docRounds = function () {
        var out = [];
        (_hist() || []).forEach(function (r) {
            var s = _roundLabel(r);
            if (s && out.indexOf(s) === -1) out.push(s);
        });
        if (!out.length) out.push((window.DOC_SAMPLE_STAGES || ['PROTO A'])[0]);
        return out;
    };
    window._docRounds = _docRounds;

    // ── 상태 ───────────────────────────────────────────────────────────
    window._docState = window._docState || { formId: null, stage: 'Proto DR', round: '' };
    window._docPick = function (id) {
        window._docState.formId = id;
        try { localStorage.setItem('gantt_doc_last_form', id); } catch (e) { /* 무시 */ }
        var pop = document.getElementById('doc-form-dropdown');
        if (pop) pop.style.display = 'none';
        window._docRender();
    };
    window._docSetStage = function (v) { window._docState.stage = v; window._docRender(); };
    // ✍️ [2026-11-30 사용자 결정 "점검 보기는 빼고 작성 보기 하나로"] 보기는 이제 **작성 하나**뿐이다.
    //    출처는 커서가 간 칸의 여백 메모(폭이 모자라면 칸 아래 쪽지)로 보고, 직접 고친 칸은 노란 막대 + 여백 모아보기로 찾는다.
    //    두 함수는 남겨 둔다(하네스·옛 호출이 부른다) — 무엇을 넘겨도 'write'. 옛 설정 열쇠는 지운다.
    //    ⚠️ 모양은 여전히 `#doc-page-body.doc-mode-write`(styles.css) 가 정한다 — 클래스는 늘 붙는다.
    try { localStorage.removeItem('gantt_doc_view_v1'); } catch (e) { /* 무시 */ }
    window._docView = function () { return 'write'; };
    window._docSetView = function () { window._docRender(); };
    // 🏷 모델(제품구분자) 전환 — BOM·Customer SPEC 과 같은 "누를 때마다 다음 모델" 버튼.
    //    같은 전환 함수(`mcSwitchUnit`)를 쓴다 — 저장 열쇠(`_dataKey`)가 바로 그 값을 본다.
    window.docCycleUnit = function () {
        var units = window.getMcUnits ? window.getMcUnits() : [];
        if (units.length < 2) return;
        var cur = window.mcActiveUnit || units[0];
        var next = units[(units.indexOf(cur) + 1) % units.length];
        if (window.mcSwitchUnit) window.mcSwitchUnit(next); else window.mcActiveUnit = next;
        window._docRender();
    };
    // 🔽 [2026-12-04 사용자 요청 "토글 버튼이 쓰기 불편 — 드롭다운으로"] 모델·회차·리비전 버튼은 누르면 **목록이 열린다**
    //    (js/19b `_pickDropdown`). 순환 함수(docCycleUnit·_docRoundGo·_docRevGo)는 옛 호출·하네스용으로 남긴다.
    //    모델 순서는 Summary 모델 카드 순서다(js/22g `_mcPruneOrphanUnits` 가 mcUnits 를 그 순서로 세운다).
    window._docUnitPick = function (ev, el) {
        var units = window.getMcUnits ? window.getMcUnits() : [];
        var models = (window.tabData && window.tabData.projectModels) || [];
        var items = units.map(function (u) {
            var m = models.filter(function (x) { return x && x.unitId === u; })[0];
            return { id: u, label: u, sub: m ? (m.KTK모델명 || m.고객모델명 || '') : '' };
        });
        window._pickDropdown(ev, el, items, window.mcActiveUnit || units[0], function (u) {
            if (u === (window.mcActiveUnit || units[0])) return;
            if (window.mcSwitchUnit) window.mcSwitchUnit(u); else window.mcActiveUnit = u;
            window._docRender();
        });
    };
    window._docRoundPick = function (ev, el) {
        var rounds = _docRounds();
        window._pickDropdown(ev, el, rounds.map(function (r) { return { id: r, label: '📦 ' + r }; }), window._docState.round || rounds[0], function (r) {
            if (r === window._docState.round) return;
            window._docState.round = r;
            window._docRender();
        });
    };
    window._docRevPick = function (ev, el, formId) {
        var list = window._docRevisions(formId);
        var cur = _docActiveRevision(formId) || 'R1';
        window._pickDropdown(ev, el, list.map(function (r) {
            return { id: r, label: r, sub: window._docRevisionHasData(formId, r) ? '' : _t('비어 있음', 'empty') };
        }), cur, function (r) {
            if (r === cur) return;
            window._docState.revision = r;
            window._docRender();
        });
    };
    // 🏷🏷 [2026-11-17 2차, "MC TABLE 기능 상속해줘"] 리비전(R1/R2/R3…) 넘기기 — M.C 의
    //    단일 순환 버튼(`mcCycleUnit`)과 **완전히 같은 규칙**으로 바꿨다: 있는 리비전
    //    전부를 그냥 돈다(내용 유무로 거르지 않는다) — 빈 리비전도 사람이 ➕로 일부러
    //    만든 것이니 M.C 가 빈 제품구분자도 그냥 도는 것과 같다.
    window._docRevGo = function (formId, delta) {
        var list = window._docRevisions(formId);
        var cur = _docActiveRevision(formId) || 'R1';
        var i = list.indexOf(cur);
        if (i < 0) i = 0;
        window._docState.revision = list[((i + delta) % list.length + list.length) % list.length];
        window._docRender();
    };
    window._docSetRevision = function (formId, rev) {
        window._docState.revision = rev;
        window._docRender();
    };
    /** ➕ 리비전 추가 — 지금까지 "내용 있는" 가장 큰 R번호 다음 번호로. 내용이 있으면 복사할지 묻는다
     *  (M.C `mcAddNewRevision`과 같은 질문·같은 이유 — 보통 R3 는 R2 를 조금만 고쳐서 만든다). */
    window._docRevAdd = function (formId) {
        var list = window._docRevisions(formId);
        var cur = _docActiveRevision(formId) || 'R1';
        var maxN = 0;
        list.forEach(function (r) {
            if (window._docRevisionHasData(formId, r)) maxN = Math.max(maxN, parseInt(r.slice(1), 10));
        });
        var curM = cur.match(/^R(\d+)$/);
        var curHasData = window._docRevisionHasData(formId, cur);
        if (curM && curHasData) maxN = Math.max(maxN, parseInt(curM[1], 10));
        var nextN = maxN + 1;
        if (curM && nextN === parseInt(curM[1], 10)) nextN += 1;
        var newRev = 'R' + nextN;

        var container = _docContainer(formId);
        container.revisions = container.revisions || {};
        // ⚠️⚠️ [2026-11-17 버그수정] 이 줄이 바로 그 자리다 — 복사를 묻는 confirm() 을
        //    취소하면(또는 cur 가 아직 비어 있으면) 여기서 **아무것도 안 만들고** 넘어갔다.
        //    그러면 `_docRevisions()`(Object.keys 기반)엔 newRev 키가 없어서, 화면은
        //    "지금 R2 를 보는 중"이라고 표시해도 `_docActiveRevision()` 은 그 키를 못 찾고
        //    조용히 R1 으로 되돌아가 — 사람이 R2/R3/R4 에 입력한 내용이 전부 R1 에 겹쳐 써졌다
        //    (다음에 열면 "1/1"만 보이는 바로 그 증상). 빈 리비전이라도 키 자체는 반드시 만든다.
        container.revisions[newRev] = container.revisions[newRev] || {};
        if (curHasData && confirm(_t(
            '[' + cur + '] 내용을 복사해서 [' + newRev + ']을(를) 만들까요? (바뀐 부분만 고치면 됩니다)\n(취소를 누르면 빈 표로 시작합니다)',
            'Copy [' + cur + '] into new revision [' + newRev + '] so you only need to edit what changed?\n(Cancel starts ' + newRev + ' blank instead)'
        ))) {
            container.revisions[newRev] = JSON.parse(JSON.stringify(container.revisions[cur]));
        }
        window._docState.revision = newRev;
        _markDirty();
        window._docRender();
        _toast('🏷 ' + newRev + _t(' 리비전을 만들었습니다.', ' revision created.'), 'success');
    };
    /** ✏️ [2026-11-17 2차, "MC TABLE 기능 상속해줘"] 리비전 번호 바꾸기 — M.C `mcRenameUnit`과
     *  같은 자리(✏️). 리비전엔 자유 이름이 없어 "이름"대신 **R 번호 자체**를 바꾼다(데이터는
     *  그대로, 키만 옮긴다). R1 은 코드 전체가 "항상 있는 바닥"으로 가정하므로(`_docRevisions`가
     *  무조건 포함) 번호를 바꿀 수 없다. */
    window._docRevRename = function (formId, oldRev) {
        oldRev = oldRev || _docActiveRevision(formId) || 'R1';
        if (oldRev === 'R1') {
            _toast('⚠️ ' + _t('R1은 번호를 바꿀 수 없습니다(항상 기준 리비전입니다).', 'R1 cannot be renumbered (it is always the baseline revision).'), 'error');
            return;
        }
        var input = prompt(_t('새 리비전 번호를 입력하세요 (예: R5)', 'Enter a new revision number (e.g. R5)'), oldRev);
        if (!input) return;
        var m = String(input).trim().toUpperCase().match(/^R(\d+)$/);
        if (!m) {
            _toast('⚠️ ' + _t('R 뒤에 숫자만 적어주세요. 예: R5', 'Use "R" followed by digits only, e.g. R5'), 'error');
            return;
        }
        var newRev = 'R' + m[1];
        if (newRev === oldRev) return;
        if (newRev !== 'R1' && window._docRevisionHasData(formId, newRev)) {
            if (!confirm(_t(
                '[' + newRev + ']에 이미 내용이 있습니다. [' + oldRev + '] 내용으로 덮어쓸까요?',
                '[' + newRev + '] already has content. Overwrite it with [' + oldRev + ']?'
            ))) return;
        }
        var container = _docContainer(formId);
        container.revisions = container.revisions || {};
        container.revisions[newRev] = container.revisions[oldRev] || {};
        delete container.revisions[oldRev];
        if ((window._docState.revision || '') === oldRev) window._docState.revision = newRev;
        _markDirty();
        window._docRender();
        _toast('✏️ ' + oldRev + ' → ' + newRev + _t(' 로 번호를 바꿨습니다.', ' renamed.'), 'success');
    };
    /** 🗑️ [2026-11-17 요청] 리비전 삭제 — M.C 의 "제품구분자 관리(이름변경/추가/삭제)" 패널과
     *  같은 자리에, 같은 안전장치(확인창 + 관리자 비밀번호)로 리비전 삭제를 둔다. 마지막 남은
     *  하나는 지울 수 없다(전부 지우면 리비전 개념 자체가 없어진다). R1 은 목록에서 빠지지
     *  않는 고정 바닥(`_docRevisions`가 항상 포함)이라, R1 을 "지우면" 내용만 비워진다 —
     *  R2 이상은 키 자체가 없어져 목록에서 완전히 사라진다(M.C 가 빈 리비전을 순환에서
     *  빼는 것과 같은 결과, 다만 여기는 데이터까지 실제로 지운다). */
    window._docRevDelete = function (formId, rev) {
        var list = window._docRevisions(formId);
        var target = rev || _docActiveRevision(formId) || 'R1';
        if (list.length <= 1) {
            _toast('⚠️ ' + _t('마지막 남은 리비전은 지울 수 없습니다.', 'Cannot delete the only remaining revision.'), 'error');
            return;
        }
        if (!confirm(_t(
            '[' + target + ']을(를) 지울까요? 되돌릴 수 없습니다.',
            'Delete [' + target + ']? This cannot be undone.'
        ))) return;
        if (!window.verifyAdminPassword(_t(
            '🔒 리비전을 지우려면 관리자 비밀번호를 입력하세요.\n(대/소문자 구분 없음)',
            '🔒 Enter the admin password to delete this revision.\n(case-insensitive)'
        ))) {
            _toast('❌ ' + _t('비밀번호 인증 실패. 삭제가 취소되었습니다.', 'Authentication failed. Delete cancelled.'), 'error');
            return;
        }
        var container = _docContainer(formId);
        if (container.revisions) delete container.revisions[target];
        var remain = window._docRevisions(formId);
        var idx = Math.max(0, list.indexOf(target));
        window._docState.revision = remain[Math.min(idx, remain.length - 1)] || 'R1';
        _markDirty();
        window._docRender();
        _toast('🗑️ ' + target + _t(' 리비전을 지웠습니다.', ' revision deleted.'), 'success');
    };
    /** ▶◀ [2026-11-17 요청] 리비전 관리 패널 토글 — M.C `mcToggleUnitActions`와 같은 모양. */
    window._docRevToggleManage = function () {
        window._docState.revManageOpen = !window._docState.revManageOpen;
        window._docRender();
    };
    /** 🙈 [2026-11-12 요청] 점검요청 '해당없음' 항목 접기 ↔ 펴기 (기본 접힘, Resolution 묶음은 예외) */
    window._docToggleHideNA = function () {
        window._docState.hideNA = (window._docState.hideNA === false) ? true : false;
        window._docRender();
    };
    /** 📂 [2026-11-12 5차 요청] 시트 헤더 버튼 하나로 3단 순환: 접기 → 펼치기1(점검요청만) →
     *  펼치기2(전체) → 접기... 기본값(未지정)은 '전체' — 예전 화면과 같은 첫 모습을 지킨다. */
    window._docToggleSheetCollapse = function (sheetKey) {
        window._docState.chkSheetState = window._docState.chkSheetState || {};
        var cur = window._docState.chkSheetState[sheetKey] || 'all';
        window._docState.chkSheetState[sheetKey] = cur === 'all' ? 'collapsed' : (cur === 'collapsed' ? 'req' : 'all');
        window._docRender();
    };
    /** 📂 [2026-11-12 4차 요청] 문서 안 섹션(.doc-sec) 전부에 접기 ↔ 펴기 — 섹션 제목(s.title)으로 구분 */
    window._docToggleSectionCollapse = function (sectionTitle) {
        window._docState.secCollapsed = window._docState.secCollapsed || {};
        window._docState.secCollapsed[sectionTitle] = !window._docState.secCollapsed[sectionTitle];
        window._docRender();
    };

    // ── 📦 회차 넘기기 (M.C Table·BOM 의 제품구분자 바와 **같은 장치**) ───
    //   ⚠️ 새로 디자인하지 않는다 — 삼각형 ◀ ▶ 로 앞뒤 회차를 넘기고, 가운데 버튼은 누를 때마다
    //      다음 회차로 돈다(`unit-cycle-btn` 과 같은 모양). 사람이 이미 아는 동작이다.
    window._docRoundGo = function (delta) {
        var rounds = _docRounds();
        var i = rounds.indexOf(window._docState.round);
        if (i < 0) i = 0;
        window._docState.round = rounds[((i + delta) % rounds.length + rounds.length) % rounds.length];
        window._docRender();
    };
    window._docSetRound = function (v) {
        window._docState.round = v;
        window._docRender();
    };
    /** 회차를 하나 더 만든다 = 출고 이력에 한 줄 더하고 그 회차로 간다(문서가 새로 생긴다) */
    /**
     * 헤더 ➕ — `same` 이면 **지금 단계의 다음 회차**, 아니면 **다음 단계** 1차.
     *  ⚠️ 보고 있는 문서가 PROTO A 인데 ➕ 가 PROTO B 만 만들면 "PROTO A 2차" 를 만들 길이 없다.
     */
    window._docRoundAdd = function (same) {
        var made = window._docHistAdd(!!same);
        var rounds = _docRounds();
        window._docState.round = made || rounds[rounds.length - 1];
        window._docRender();
        _toast('📦 ' + (window._docState.round || '') + _t(' 문서를 만들었습니다.', ' created.'), 'success');
    };
    /** ✏️ [2026-11-17 3차, "샘플 리포트도 동일 기능 상속"] 회차 이름 바꾸기 — 회차는
     *  리비전과 달리 **출고 이력 행의 단계(`r.stage`)**가 정체성이다(회차 번호는 유지,
     *  단계 이름만 바꾼다 — 예: "PROTO A" → "PROTO A1"). 문서 저장 열쇠(`id@회차이름`)가
     *  그 글자 그대로를 쓰므로, 이름이 바뀌면 **이 회차를 쓰는 모든 perRound 서식 ×
     *  모든 모델**의 문서를 새 열쇠로 같이 옮긴다 — 안 옮기면 이름만 바뀌고 그동안
     *  쓴 내용은 옛 열쇠에 고립되어 안 보이게 된다(리비전 번호 바꾸기와 같은 이유). */
    window._docRoundRename = function (oldLabel) {
        oldLabel = oldLabel || window._docState.round || _docRounds()[0];
        var row = _hist().filter(function (r) { return _roundLabel(r) === oldLabel; })[0];
        if (!row) {
            _toast('⚠️ ' + _t('해당 회차의 출고 이력을 찾지 못했습니다.', 'Could not find a shipping record for this round.'), 'error');
            return;
        }
        var input = prompt(_t('단계 이름을 바꿉니다 (회차 번호는 그대로 유지됩니다)', 'Rename the stage (the round number stays as-is)'), row.stage || '');
        if (input === null) return;
        var newStage = String(input).trim();
        if (!newStage) {
            _toast('⚠️ ' + _t('이름을 비울 수 없습니다.', 'Name cannot be empty.'), 'error');
            return;
        }
        if (newStage === row.stage) return;
        var newLabel = _roundLabel({ stage: newStage, seq: row.seq });
        if (newLabel !== oldLabel && window._docRounds().indexOf(newLabel) !== -1) {
            if (!confirm(_t(
                '[' + newLabel + ']은(는) 이미 있는 회차입니다. 계속할까요? (서로 다른 출고 이력이 같은 문서를 보게 됩니다)',
                '[' + newLabel + '] already exists as a round. Continue? (these two shipping records will then share the same document)'
            ))) return;
        }
        var docs = (window.tabData && window.tabData.documents) || {};
        var units = (window.getMcUnits ? window.getMcUnits() : []).concat(['']);
        var moved = 0;
        (window.DOC_FORMS || []).forEach(function (f) {
            if (!f.perRound) return;
            units.forEach(function (u) {
                var oldKey = f.id + '@' + oldLabel + (u ? '#' + u : '');
                var newKey = f.id + '@' + newLabel + (u ? '#' + u : '');
                if (oldKey !== newKey && docs[oldKey] !== undefined && docs[newKey] === undefined) {
                    docs[newKey] = docs[oldKey];
                    delete docs[oldKey];
                    moved++;
                }
            });
        });
        row.stage = newStage;
        if (window._docState.round === oldLabel) window._docState.round = newLabel;
        _markDirty();
        window._docRender();
        _toast('✏️ ' + oldLabel + ' → ' + newLabel
            + (moved ? _t(' 로 이름을 바꿨습니다(문서 ' + moved + '건 같이 옮김).', ' (moved ' + moved + ' document(s) along).')
                     : _t(' 로 이름을 바꿨습니다.', ' renamed.')), 'success');
    };
    /** 🗑️ [2026-11-17 3차] 회차 삭제 — 이미 있는 `_docHistDel`(출고 이력 삭제, 확인창 있음)을
     *  **그대로** 불러 쓴다(같은 삭제를 두 벌로 만들지 않는다). 지워진 뒤 지금 보던 회차가
     *  사라졌으면 남은 회차 중 하나로 옮긴다. 문서 내용 자체는 지우지 않는다(출고 이력만
     *  지운다 — 리비전 삭제보다 되돌리기 쉬운 쪽을 택했다, 같은 회차 이름을 다시 쓰면
     *  그 내용이 그대로 돌아온다). */
    window._docRoundDelete = function (label) {
        label = label || window._docState.round || _docRounds()[0];
        var list = _hist();
        if (_docRounds().length <= 1) {
            _toast('⚠️ ' + _t('마지막 남은 회차는 지울 수 없습니다.', 'Cannot delete the only remaining round.'), 'error');
            return;
        }
        var idx = -1;
        list.forEach(function (r, i) { if (_roundLabel(r) === label) idx = i; });
        if (idx < 0) {
            _toast('⚠️ ' + _t('해당 회차의 출고 이력을 찾지 못했습니다.', 'Could not find a shipping record for this round.'), 'error');
            return;
        }
        window._docHistDel(idx);
        var after = _docRounds();
        if (after.indexOf(label) === -1) {
            window._docState.round = after[Math.min(idx, after.length - 1)] || after[0];
            window._docRender();
        }
    };
    /** ▶◀ [2026-11-17 3차] 회차 관리 패널 토글 — 리비전 관리 패널(`_docRevToggleManage`)과
     *  같은 모양(M.C `mcToggleUnitActions`). */
    window._docRoundToggleManage = function () {
        window._docState.roundManageOpen = !window._docState.roundManageOpen;
        window._docRender();
    };
    /**
     * 🔗 그 줄의 샘플/시제품 의뢰서를 **그룹웨어에서 연다**.
     *  ⚠️ 사람이 로그인해 둔 곳은 **전용 크롬**이라 앱 쪽 브라우저로 열면 로그인 화면만 뜬다
     *     → 백엔드가 전용 크롬에 새 탭을 띄운다. 그 길이 막히면(구버전 백엔드·크롬 꺼짐)
     *     주소를 알고 있을 때만 이 브라우저에서 열어 본다(막다른 길을 만들지 않는다).
     */
    window._docOpenReq = async function (i) {
        var list = _hist();
        var r = list[i];
        if (!r) return;
        var num = String(r.doc || '').trim();
        if (!num && !r.docId) {
            _toast('⚠️ ' + _t('먼저 [🔍 그룹웨어에서 찾기]로 의뢰서를 고르세요.', 'Pick a document first.'), 'error');
            return;
        }
        _toast('🔗 ' + _t('그룹웨어에서 여는 중…', 'Opening…'), 'info');
        var res = null;
        try {
            var resp = await fetch(BACKEND + '/gw/open-doc', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ docId: r.docId || '', docNum: num })
            });
            res = await resp.json();
        } catch (e) { res = { ok: false, message: String(e && e.message || e) }; }
        if (res && res.ok) {
            // 연 주소를 기억해 둔다 — 다음엔 찾는 단계를 건너뛴다
            if (res.url && r.docUrl !== res.url) { r.docUrl = res.url; r.docId = res.docId || r.docId; _markDirty(); }
            _toast('🔗 ' + _t('그룹웨어 창에서 열었습니다.', 'Opened in the groupware window.'), 'success');
            return;
        }
        var url = r.docUrl || '';
        if (url) {
            var w = window.open(url, '_blank');
            _toast(w ? '🔗 ' + _t('새 탭에서 열었습니다 — 로그인이 필요할 수 있습니다.', 'Opened in a new tab.')
                     : '⚠️ ' + _t('팝업이 막혔습니다: ', 'Popup blocked: ') + url, w ? 'info' : 'error');
            return;
        }
        _toast('⚠️ ' + ((res && res.message) || _t('그룹웨어 창을 열지 못했습니다.', 'Could not open.'))
               + _t(' (백엔드를 재시작하면 이 기능이 켜집니다)', ''), 'error');
    };

    /** 출고 이력 줄에서 그 회차의 Sample Report 로 바로 간다 */
    window._docGoRound = function (stage, formId) {
        var s = String(stage || '').trim();
        if (!s) { _toast('⚠️ ' + _t('회차 이름을 먼저 적어 주세요.', 'Type a stage name first.'), 'error'); return; }
        window._docState.round = s;
        window._docPick(formId || 'sample-report');
    };

    // ── 📄 드롭다운 (PARTS 와 같은 방식·같은 팝업 클래스) ────────────────
    // 🖱️ [2026-11-19 요청] 마우스로 끌어서 순서를 바꿀 수 있게 — js/23 사이드바 메뉴와
    //    **같은 패턴**(별도 placeholder 없이 걸쳐진 항목의 위/아래로 바로 옮긴다). 순서는
    //    사람 취향이라 프로젝트 데이터가 아니라 **이 PC 의 localStorage** 에 둔다.
    var DOC_FORM_ORDER_KEY = 'gantt_docform_order_v1';
    // ⚠️ [2026-11-25] 순서 로직·끌기는 **js/19b `_ddReorder` 공용 헬퍼**로 옮겼다(알람/공지·PARTS·보고 드롭다운과 같은 코드). 저장 키와 속성 이름은 그대로라 저장된 순서가 이어진다.
    var _docOrderForms = function (forms) { return window._ddReorder.order(DOC_FORM_ORDER_KEY, forms, function (f) { return f.id; }); };
    var _docInitFormDragReorder = function (pop) { window._ddReorder.init(pop, DOC_FORM_ORDER_KEY, 'data-doc-form-id'); };
    window._toggleDocFormDropdown = function (ev) {
        if (ev) ev.stopPropagation();
        var pop = document.getElementById('doc-form-dropdown');
        if (!pop) return;
        if (pop.style.display === 'block') { pop.style.display = 'none'; return; }
        var cur = window._docState.formId;
        // ⠿ 손잡이 — BOM(js/04j `.row-drag-handle`)·이 파일의 도안 표시 목록과 **같은 기호·색**
        //    (사용자가 "다른 서식에도 드래그 핸들 아이콘 보여줘"로 요청, 끌기 자체는 손잡이가
        //    아니라 행 전체에 걸려 있다 — 아이콘은 "끌 수 있다"는 신호일 뿐).
        pop.innerHTML = _docOrderForms(window._docVisibleForms()).map(function (f) {
            return window._ddReorder.itemHtml({ id: f.id, attr: 'data-doc-form-id', active: f.id === cur,   // 켜진 항목 색은 공용 기본(#2c5f8a) — 알람/공지·PARTS·보고/리뷰와 같다(예전엔 Document 만 #00707d 라 테마를 바꾸면 트리거와 어긋났다)
                onclick: "window._docPick('" + _esc(f.id) + "')",
                labelHtml: (f.icon || '📄') + ' ' + _esc(f.label) + (f.builder ? '<span style="margin-left:6px; font-size:10px; font-weight:normal; opacity:.7;">PPT</span>' : '') });
        }).join('');
        _docInitFormDragReorder(pop);
        // 📍 [2026-11-11 신고 "드롭다운 가려짐"] 자리를 **직접 잡는다** — PARTS 와 같은 방식
        //    (js/23 `_toggleElecViewDropdown`: `rect.left` · `rect.bottom + 4`).
        //    ⚠️⚠️ `.row-action-popup` 은 `position:fixed` 인데 제 `top/left` 가 없다. 안 잡아 주면
        //       **문서 흐름상의 자리**에 떠서 트리거(실측 105~133px)보다 위인 63px 에 그려지고,
        //       그 자리는 프로젝트 탭 띠 밑이라 **첫 항목이 가린다**(사용자 화면).
        var btn = document.getElementById('doc-form-trigger');
        if (btn) {
            var rect = btn.getBoundingClientRect();
            pop.style.left = rect.left + 'px';
            pop.style.top = (rect.bottom + 4) + 'px';
        }
        pop.style.display = 'block';
    };
    document.addEventListener('click', function () {
        var pop = document.getElementById('doc-form-dropdown');
        if (pop && pop.style.display === 'block') pop.style.display = 'none';
    });

    // ── 📎 첨부 ────────────────────────────────────────────────────────
    //  바이트는 **NAS 에** 올리고 문서엔 참조만 둔다(프로젝트 파일이 비대해지지 않게 —
    //  메일 본문을 밖으로 뺀 것과 같은 이유). 올리기 실패를 조용히 삼키지 않는다.
    window._docAttachPick = function (id, key) {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.multiple = true;
        inp.onchange = function () { window._docAttachAdd(id, key, inp.files); };
        inp.click();
    };
    // opts(선택, 2026-12-08 블록 다이어그램 js/102): { extra: 기록에 더할 칸(예 diagram), replace: 바꿀 첨부 번호(-1 = 새로) }
    //   replace 면 새 파일을 그 자리에 넣고 옛 기록을 빼며, 다른 문서가 안 쓰는 옛 NAS 파일은 지운다. 돌려주는 값 = 성공 여부.
    window._docAttachAdd = async function (id, key, files, opts) {
        files = [].slice.call(files || []);
        if (!files.length) return false;
        opts = opts || {};
        var anyOk = false;
        if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
        var d = _docData(id);
        d.att[key] = d.att[key] || [];
        for (var i = 0; i < files.length; i++) {
            var f = files[i];
            // ⚠️⚠️ [2026-11-24 실측 사고] 이름에 **모델(제품구분자)·회차·리비전**을 넣는다 — 첨부 폴더는 프로젝트에
            //    하나뿐이라, 넣지 않으면 같은 날 다른 모델 문서에 같은 칸으로 올린 그림이 **같은 이름으로 서로를
            //    덮어썼다**(PRODUCT SPEC TVD 가 MVD 블록도를, TPR 이 TVD 것을 덮어씀 — 세 문서가 한 그림을 가리켰다).
            var scope = _dataKey(id) + (window._docActiveRevision && _formById(id) && _formById(id).perRevision
                ? '_' + (window._docActiveRevision(id) || 'R1') : '');
            var nm = _today() + '_' + scope.replace(/[@#\s]+/g, '_') + '_' + key + '_' + (f.name || ('file' + i));
            nm = nm.replace(/[\\/:*?"<>|]/g, '-');
            _toast('⏳ ' + (f.name || '') + ' ' + _t('올리는 중…', 'uploading…'), 'info');
            var upFm = _formById(id);
            var upFolder = (upFm && typeof upFm.attFolder === 'function' && upFm.attFolder())   // 📷 제품 사진은 옛 폴더(SUMMARY/<프로젝트>/PHOTOS) 그대로
                || _attFolder(_ctx(), upFm && upFm.ownFolder ? upFm : undefined);   // 🗂 ownFolder 서식(고객 도면)은 제 폴더로
            var r = await window._dgUploadBlob(upFolder, nm, f);
            if (r.ok) {
                // 🗂 올린 **폴더를 같이 적는다** — 나중에 폴더 규칙을 바꿔도 옷 첨부가 살아있어야 한다.
                //   (적어 두지 않으면 규칙을 바꾸는 순간 올려 둔 파일이 전부 404 가 된다)
                d.att[key].push({ name: r.name || nm, orig: f.name || '', size: r.size || f.size || 0,
                                  type: f.type || '', at: new Date().toISOString(),
                                  folder: upFolder });
                var rec = d.att[key][d.att[key].length - 1];
                if (opts.extra) for (var xk in opts.extra) if (Object.prototype.hasOwnProperty.call(opts.extra, xk)) rec[xk] = opts.extra[xk];
                var ri = (opts.replace != null && opts.replace >= 0 && opts.replace < d.att[key].length - 1) ? opts.replace : -1;
                if (ri >= 0 && i === 0) {
                    // 🔁 그 자리에 바꿔 넣는다(PRODUCT SPEC 은 첫 장이 문서에 들어가므로 순서를 지킨다)
                    d.att[key].pop();
                    var old = d.att[key].splice(ri, 1, rec)[0];
                    var oldFolder = (old && old.folder) || (_projFolder(_ctx()) + '/attach');
                    if (old && old.name && old.name !== rec.name && _attRefCount(oldFolder, old.name) === 0) {
                        fetch(BACKEND + '/doc/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ folder: oldFolder, name: old.name }) }).catch(function () { /* 고아 파일만 남는다 */ });
                    }
                }
                _pmPrevSeed(rec, f);
                anyOk = true;
                _markDirty();
            } else if (!r.skipped) {
                // 조용히 넘기지 않는다 — 첨부가 "들어간 줄 알았는데 없는" 게 제일 나쁘다.
                _toast('⚠️ ' + (f.name || '') + ' — ' + _t('올리지 못했습니다: ', 'upload failed: ') + (r.error || ''), 'error');
            }
        }
        window._docRender();
        return anyOk;
    };
    // 🔗 이 프로젝트 문서 전체에서 같은 NAS 파일(폴더+이름)을 가리키는 첨부가 몇 개인가.
    //    ⚠️ 첨부 참조는 **복사된다** — 리비전 추가(이전 리비전 복사)·모델 분리 이관이 `att` 를 통째로 베껴서
    //       R1·R2(또는 MVD·TVD)가 **같은 파일 하나**를 가리킨다. 한쪽에서 뗐다고 바로 지우면 다른 쪽 그림이 깨진다.
    var _attRefCount = function (folder, name) {
        var n = 0, seen = [];
        var walk = function (o) {
            if (!o || typeof o !== 'object' || seen.indexOf(o) >= 0) return;
            seen.push(o);
            if (Array.isArray(o)) { o.forEach(walk); return; }
            if (o.name === name && typeof o.at === 'string') {
                var f = o.folder || (_projFolder(_ctx()) + '/attach');
                if (f === folder) n++;
            }
            if (o.img === name && o.folder === folder && !o.src) n++;   // 옛 부착 위치 도면

            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) walk(o[k]);
        };
        walk((window.tabData || {}).documents);
        return n;
    };
    window._docAttRefCount = _attRefCount;
    window._docAttachRemove = async function (id, key, idx) {
        var d = _docData(id);
        var list = d.att[key] || [];
        if (idx < 0 || idx >= list.length) return;
        var a = list[idx];
        var folder = a.folder || (_projFolder(_ctx()) + '/attach');
        // 🗑️ [2026-11-30 사용자 결정] 문서에서 떼면 NAS 파일도 지운다 — 단 **다른 문서(리비전·모델)가 아직 그 파일을
        //    가리키면 남긴다**(위 `_attRefCount`). 예전엔 "팀 공유라 되돌릴 수 없다" 며 항상 남겨서 고아 파일이 쌓였다.
        var others = _attRefCount(folder, a.name) - 1;
        var label = a.orig || a.name;
        var msg = others > 0
            ? _t('이 문서에서 첨부를 뗍니다:\n\n' + label + '\n\n다른 리비전·모델 문서 ' + others + '곳이 같은 파일을 쓰고 있어 NAS 파일은 남겨 둡니다.',
                 'Remove this attachment? The NAS file stays (used by ' + others + ' other document(s)).')
            : _t('이 첨부를 삭제합니다 — NAS 파일도 같이 지워지고 되돌릴 수 없습니다:\n\n' + label,
                 'Delete this attachment? The NAS file is deleted too and cannot be restored.');
        if (!confirm(msg)) return;
        list.splice(idx, 1);
        _markDirty(); window._docRender();
        if (others > 0) return;
        try {
            var r = await fetch(BACKEND + '/doc/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folder: folder, name: a.name }) });
            var j = await r.json().catch(function () { return {}; });
            if (r.ok && j.ok) _toast('🗑️ ' + _t('NAS 에서도 지웠습니다: ', 'Deleted from NAS: ') + label, 'success');
            else if (r.status === 404) _toast('ℹ️ ' + _t('NAS 에 이미 없는 파일입니다: ', 'Already gone from NAS: ') + label, 'info');
            else _toast('⚠️ ' + _t('문서에서는 뗐지만 NAS 파일을 지우지 못했습니다: ', 'Removed, but NAS delete failed: ') + (j.error || r.status), 'error');
        } catch (e) {
            _toast('⚠️ ' + _t('문서에서는 뗐지만 NAS 에 닿지 못했습니다: ', 'Removed, but could not reach NAS: ') + (e.message || e), 'error');
        }
    };
    // 📎 표 안 Attachment 칸 — 파일 이름(열기) · ✕ 삭제 · 📎 올리기. 저장은 `att[키]`(다른 첨부와 같은 길).
    var _attCellHtml = function (id, key) {
        var list = (_docData(id).att[key]) || [];
        var h = '<td data-doc-att-cell="' + _esc(key) + '" style="min-width:0; overflow:hidden;">';
        list.forEach(function (a, i) {
            h += '<div style="display:flex; align-items:center; gap:4px; font-size:11.5px; line-height:1.5;">'
               + '<a href="' + _esc(_attUrl(a)) + '" target="_blank" title="' + _esc((a.orig || a.name) + ' — ' + _t('열기', 'Open')) + '"'
               + ' style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📄 ' + _esc(a.orig || a.name) + '</a>'
               + '<a href="#" class="doc-noprint" title="' + _esc(_t('삭제(NAS 파일도)', 'Delete (NAS file too)')) + '"'
               + ' onclick="window._docAttachRemove(\'' + _esc(id) + '\',\'' + _esc(key) + '\',' + i + ');return false;"'
               + ' style="color:#b1432f; text-decoration:none;">✕</a></div>';
        });
        h += '<a href="#" class="doc-noprint" title="' + _esc(_t('파일 올리기(NAS 저장) — 끌어다 놓아도 됩니다', 'Upload to NAS — drag & drop works too')) + '"'
           + ' onclick="window._docAttachPick(\'' + _esc(id) + '\',\'' + _esc(key) + '\');return false;"'
           + ' style="font-size:11.5px;">📎 ' + _esc(list.length ? _t('추가', 'Add') : _t('파일 올리기', 'Upload')) + '</a>';
        return h + '</td>';
    };
    // ⚠️ 체부 주소는 **그 파일을 올렸던 폴더**로 만든다. 폴더 규칙이 바뀜기 전에 올린 것은
    //    `folder` 가 없으므로 **옷 자리**(`DOCUMENT/<프로젝트>/attach`)를 본다.
    var _attUrl = function (a) {
        var folder = (a && a.folder) || (_projFolder(_ctx()) + '/attach');
        var name = (a && a.name) || a;
        return BACKEND + '/doc/get?folder=' + encodeURIComponent(folder) + '&name=' + encodeURIComponent(name);
    };

    // 🖼 [2026-11-30 사용자 요청] 모델명세서 7~11(사진 칸)은 올리면 **바로** 페이지에 미리보기.
    //    ① 그림은 올린 그 파일(로컬)로 곧장 보여 준다 — NAS 에서 다시 받기를 기다리지 않는다.
    //    ② PDF(2D 도면 등)는 pdf.js 로 쪽을 그림으로 그려 보여 준다(그 그림 위에 📍 표시도 된다).
    //       어느 쪽을 보일지는 첨부마다 `a.pages`('1' 기본 · '1,3,5-7' · '전부')로 고른다(저장됨).
    //       그린 결과·읽은 PDF 는 이 탭 메모리에만 둔다(저장 안 함) — 다시 그릴 때마다 받지 않게 열쇠로 기억.
    var _pmPrev = {}, _pmPrevBusy = {}, _pmPrevFail = {}, _pmPdf = {}, _pmPages = {};
    var PM_MAX_PAGES = 40;   // '전부'라도 한 번에 그리는 상한(넘으면 앞에서부터 이만큼 — 화면에 적는다)
    var _pmPrevKey = function (a) { return ((a && a.folder) || '') + '|' + ((a && a.name) || ''); };
    // 📑 [2026-12-02 사용자 요청 "ppt 또는 엑셀 워드는 미리보기가 안되?"] 오피스 문서는 백엔드가 그 PC 의 오피스로
    //    PDF 를 만들어 준다(`/doc/to-pdf`) — 그 다음은 PDF 와 **같은 길**(pdf.js · 쪽 고르기 · 📍 표시 · 원본저장 그림).
    //    확장자 목록은 백엔드 `_DOC_PDF_EXTS` 와 같아야 한다(여기 있는데 저기 없으면 400 으로 미리보기 실패).
    var PM_OFFICE_EXT = /\.(docx?|docm|rtf|xlsx?|xlsm|xlsb|csv|pptx?|pptm|ppsx?)$/i;
    var _pmIsOffice = function (a) { return PM_OFFICE_EXT.test((a && (a.name || a.orig)) || ''); };
    var _pmIsPdf = function (a) {
        return /pdf/i.test((a && a.type) || '') || /\.pdf$/i.test((a && (a.name || a.orig)) || '') || _pmIsOffice(a);
    };
    // 쪽 고르기 글 → 쪽 번호 목록. 비면 1쪽, '전부/전체/all/*' 는 모든 쪽, '1,3,5-7' 은 그대로.
    var _pmParsePages = function (spec, n) {
        var t = String(spec == null ? '' : spec).trim();
        n = n || 1;
        if (!t) return [1];
        if (/^(전부|전체|모두|all|\*)$/i.test(t)) { var all = []; for (var i = 1; i <= n; i++) all.push(i); return all; }
        var out = [];
        t.split(/[,\s、，]+/).forEach(function (tok) {
            if (!tok) return;
            var m = tok.match(/^(\d+)\s*[-~]\s*(\d*)$/);
            if (m) {
                var a = +m[1], b = m[2] ? +m[2] : n;
                if (a > b) { var x = a; a = b; b = x; }
                for (var j = Math.max(1, a); j <= Math.min(n, b); j++) out.push(j);
            } else if (/^\d+$/.test(tok)) {
                var v = +tok; if (v >= 1 && v <= n) out.push(v);
            }
        });
        out = out.filter(function (v, i2) { return out.indexOf(v) === i2; }).sort(function (a2, b2) { return a2 - b2; });
        return out.length ? out : [1];
    };
    // ⚠️ [2026-12-03 사용자 신고 "'~하는 중' 으로 오래 있고 다른 페이지 갔다 와야 도면이 보인다"] 기다림 표시를
    //    Document 본문에서만 찾아, 고객 사양 하단 상자(#bs-cust-drawing)는 미리보기가 다 돼도 다시 안 그려졌다.
    var _pmRepaint = function () {
        if (document.querySelector('#doc-page-body [data-doc-pm-wait], #bs-cust-drawing [data-doc-pm-wait], #sum-prod-att [data-doc-pm-wait], #ledbar-box [data-doc-pm-wait]')) window._docRender();
    };
    var _pmRenderPage = async function (k, p) {
        var pk = k + '#' + p;
        if (_pmPrev[pk] || _pmPrevBusy[pk] || _pmPrevFail[pk] || !_pmPdf[k]) return;
        _pmPrevBusy[pk] = true;
        try {
            var page = await _pmPdf[k].getPage(p);
            var vp1 = page.getViewport({ scale: 1 });
            var vp = page.getViewport({ scale: Math.max(1, Math.min(3, 1600 / (vp1.width || 1600))) });
            var cv = document.createElement('canvas');
            cv.width = vp.width; cv.height = vp.height;
            await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
            _pmPrev[pk] = cv.toDataURL('image/png');
        } catch (e) {
            _pmPrevFail[pk] = (e && e.message) || String(e);
        } finally {
            delete _pmPrevBusy[pk];
        }
        _pmRepaint();
    };
    var _pmPrevLoad = async function (a, file) {
        var k = _pmPrevKey(a);
        if (_pmPdf[k] || _pmPrevBusy[k] || _pmPrevFail[k]) return;
        if (!window.pdfjsLib) { _pmPrevFail[k] = _t('PDF 기능을 불러오지 못했습니다', 'PDF support unavailable'); return; }
        _pmPrevBusy[k] = true;
        try {
            var buf, office = _pmIsOffice(a);
            if (file && !office) buf = await file.arrayBuffer();
            else {
                var url = office ? _attUrl(a).replace('/doc/get?', '/doc/to-pdf?') : _attUrl(a);
                var r = await fetch(url);
                if (!r.ok) {
                    var why = 'HTTP ' + r.status;
                    try { var j = await r.json(); if (j && j.error) why = j.error; } catch (e2) {}
                    if (office && r.status === 404 && !/파일이 없/.test(why))
                        why = _t('백엔드를 재시작해야 오피스 문서 미리보기가 됩니다', 'Restart the backend to preview Office files');
                    throw new Error(why);
                }
                buf = await r.arrayBuffer();
            }
            _pmPdf[k] = await window.pdfjsLib.getDocument({ data: buf }).promise;
            _pmPages[k] = _pmPdf[k].numPages || 1;
        } catch (e) {
            _pmPrevFail[k] = (e && e.message) || String(e);
        } finally {
            delete _pmPrevBusy[k];
        }
        _pmRepaint();
    };
    var _pmWaitMsg = function (a) {
        return _pmIsOffice(a)
            ? _t('오피스 문서를 PDF 로 바꾸는 중… (처음 한 번은 20초~2분, 다음부터는 바로)', 'Converting the Office file to PDF… (first time 20 s – 2 min)')
            : _t('PDF 미리보기 준비 중…', 'Preparing PDF preview…');
    };
    var _pmPrevSeed = function (a, file) {
        if (!a || !file) return;
        if (/^image\//.test(file.type || '')) { try { _pmPrev[_pmPrevKey(a) + '#1'] = URL.createObjectURL(file); } catch (e) {} }
        else if (_pmIsPdf(a)) _pmPrevLoad(a, file);
    };
    // 쪽 고르기 — 칸에 적은 글을 그대로 저장한다(다시 열 때 같은 쪽).
    window._docPhotoPagesSet = function (id, key, idx, val) {
        var a = (_docData(id).att[key] || [])[idx];
        if (!a) return;
        var v = String(val == null ? '' : val).trim();
        if (v === '1') v = '';
        if ((a.pages || '') === v) return;
        if (v) a.pages = v; else delete a.pages;
        _markDirty(); window._docRender();
    };
    // 🔗 [2026-11-30 사용자 요청] 다른 칸 파일 쓰기 — 8~11 이 **한 PDF** 에 들어 있는 문서가 있어서,
    //    한 칸에 올린 파일을 다른 칸이 **참조만** 붙여 함께 쓴다(다시 올리지 않는다). 칸마다 보일 쪽(`pages`)·
    //    📍 표시는 따로다. 떼기는 `_attRefCount` 가 다른 칸이 쓰는 걸 보고 NAS 파일을 남긴다.
    //    후보 = 같은 문서의 **다른 사진 칸** 파일(폴더+이름으로 중복 제거), 이 칸에 이미 있는 건 뺀다.
    // 🔗 [2026-12-02 사용자 요청 "7·11 사진 칸, 라벨 부착 위치에도"] 후보를 **문서 밖으로도** 넓혔다 —
    //    같은 모델의 사진 칸(모델명세서 7~11) + 라벨사양서 부착 위치 도면(제품·포장 박스, 모든 면) 전부.
    //    다른 서식의 문서 통은 **만들지 않고 읽기만** 한다(그리기만 해도 저장이 커지면 안 된다).
    //    지금 모델(`mcActiveUnit`)의 통만 — 다른 모델 도면이 섞이면 조용한 오답이다. 회차·리비전은 전부 본다.
    var _docPeekBuckets = function (fid) {
        var docs = (window.tabData || {}).documents || {}, u = window.mcActiveUnit || '', out = [];
        Object.keys(docs).forEach(function (k) {
            var base = k.split('#')[0], unit = k.indexOf('#') >= 0 ? k.slice(k.indexOf('#') + 1) : '';
            if (base.split('@')[0] !== fid || unit !== u) return;
            var c = docs[k] || {}, rnd = base.indexOf('@') >= 0 ? base.slice(base.indexOf('@') + 1) : '';
            if (c.revisions) Object.keys(c.revisions).forEach(function (r) { out.push({ d: c.revisions[r], tag: [rnd, r].filter(Boolean).join(' ') }); });
            out.push({ d: c, tag: rnd });
        });
        return out;
    };
    var _laViewFile = function (vd) {
        if (!vd) return null;
        if (vd.src && vd.src.name) return vd.src;
        if (vd.img) return { name: vd.img, folder: vd.folder, type: 'image/png', orig: vd.img };
        return null;
    };
    // skip(o) 가 참이면 뺀다 — o = { where:'att'|'la', fid, key|scope+view, a }
    var _docFileCandidates = function (skip) {
        var seen = {}, out = [];
        var push = function (o) {
            var k = _pmPrevKey(o.a);
            if (!o.a || !o.a.name || seen[k] || (skip && skip(o))) return;
            seen[k] = 1; out.push(o);
        };
        (window.DOC_FORMS || []).forEach(function (fm) {
            (fm.sections || []).concat(_fieldAttSecs(fm)).forEach(function (sec) {
                if (sec.kind !== 'photomark' && sec.kind !== 'labelattach') return;
                _docPeekBuckets(fm.id).forEach(function (bk) {
                    var lab = (fm.label || fm.id) + (bk.tag ? ' ' + bk.tag : '') + ' ▸ ' + String(sec.title || sec.key || '').replace(/^#\s*/, '');
                    if (sec.kind === 'photomark') {
                        ((bk.d.att || {})[sec.key] || []).forEach(function (a) { push({ where: 'att', fid: fm.id, key: sec.key, a: a, from: lab }); });
                    } else {
                        var la = (bk.d.labelAttach || {})[sec.scope || 'product'];
                        if (!la || !la.views) return;
                        DOC_LABEL_ATTACH_VIEWS.forEach(function (v) {
                            var f = _laViewFile(la.views[v.key]);
                            if (f) push({ where: 'la', fid: fm.id, scope: sec.scope || 'product', view: v.key, a: f, from: lab + ' · ' + _t(v.label, v.labelEn) });
                        });
                    }
                });
            });
        });
        return out;
    };
    var _pmLinkCandidates = function (id, key) {
        var d = _docData(id), here = {};
        ((d.att || {})[key] || []).forEach(function (a) { here[_pmPrevKey(a)] = 1; });
        return _docFileCandidates(function (o) {
            return here[_pmPrevKey(o.a)] || (o.where === 'att' && o.fid === id && o.key === key);
        });
    };
    window._docPhotoLinkOpen = window._docPhotoLinkOpen || null;   // 'id|key' — 목록이 펼쳐진 칸
    window._docPhotoLinkToggle = function (id, key) {
        var k = id + '|' + key;
        window._docPhotoLinkOpen = window._docPhotoLinkOpen === k ? null : k;
        window._docRender();
    };
    var _pmLinkListHtml = function (id, key) {
        if (window._docPhotoLinkOpen !== id + '|' + key) return '';
        return _linkListBox(_pmLinkCandidates(id, key), function (i) {
            return 'window._docPhotoLinkPick(\'' + _esc(id) + '\',\'' + _esc(key) + '\',' + i + ')';
        });
    };
    // 👁 [2026-12-23 사용자 요청 "파일 이름으로 구분이 어려운데 마우스 올리면 미리보기"] 다른 칸 파일 목록의 줄에 마우스를 올리면
    //    그 파일의 그림(PDF·오피스는 그 칸에서 고른 첫 쪽)을 옆에 띄운다. 잠깐 머물 때만 읽는다 — 지나가기만 해도 전부 받지 않게,
    //    오피스는 그 PC 의 오피스로 바꾸느라 무거워 더 기다린다. 이미 그려 둔 그림은 바로 나온다.
    var PM_PEEK = { delay: 180, officeDelay: 700, w: 420, h: 420, maxMB: 60, keep: 20 };
    var _peek = { files: {}, key: null, timer: 0, seq: 0, el: null };
    var _peekHide = function () {
        clearTimeout(_peek.timer); _peek.seq++; _peek.key = null;
        if (_peek.el) _peek.el.style.display = 'none';
    };
    var _peekShow = function (row, html) {
        if (!_peek.el) {
            _peek.el = document.createElement('div');
            _peek.el.id = 'pm-peek';
            _peek.el.className = 'doc-noprint';
            document.body.appendChild(_peek.el);
        }
        var el = _peek.el;
        el.innerHTML = html;
        el.style.display = 'block';
        var place = function () {
            if (!row.isConnected || el.style.display === 'none') return;
            var r = row.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, gap = 10;
            // 오른쪽 → 왼쪽 → 둘 다 모자라면 줄의 아래·위 중 넓은 쪽(그 줄의 열기·삭제 단추를 안 가리게, 그림은 그 높이에 맞춰 줄인다)
            if (r.right + gap + w > window.innerWidth && r.left - gap - w < 0) {
                var below = window.innerHeight - r.bottom, up = r.top > below, im0 = el.querySelector('img');
                if (im0) { im0.style.maxHeight = Math.max(80, Math.min(PM_PEEK.h, (up ? r.top : below) - 50)) + 'px'; w = el.offsetWidth; h = el.offsetHeight; }
                el.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + 40)) + 'px';
                el.style.top = (up ? r.top - h - 4 : r.bottom + 4) + 'px';
                return;
            }
            var x = r.right + gap + w <= window.innerWidth ? r.right + gap : r.left - gap - w;
            el.style.left = Math.max(6, x) + 'px';
            el.style.top = Math.max(6, Math.min(window.innerHeight - h - 6, r.top - 20)) + 'px';
        };
        place();
        var im = el.querySelector('img');
        if (im) {
            im.onload = place;
            im.onerror = function () { el.innerHTML = '<div class="pm-peek-msg">' + _esc(_t('그림을 불러오지 못했습니다', 'Could not load the image')) + '</div>'; place(); };
        }
    };
    // 목록 줄에 붙일 속성 — 다른 파일(PARTS 비교표 js/22e · NAS 파일 목록 js/48)도 이것 하나로 붙인다.
    //    a = {folder, name, type?, orig?, pages?, size?} · quiet 면 미리보기가 없는 형식엔 아무것도 안 붙인다
    var _peekIsImg = function (a) { return /^image\//.test(a.type || '') || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(a.name || ''); };
    var _peekAttr = function (a, quiet) {
        if (!a || !a.name || !a.folder && quiet) return '';
        if (quiet && !_peekIsImg(a) && !_pmIsPdf(a)) return '';
        var key = _pmPrevKey(a) + '#' + (a.pages || '');
        _peek.files[key] = a;
        return ' data-pm-peek="' + _esc(key) + '"';
    };
    window._pmPeekAttr = function (a) { return _peekAttr(a, true); };
    // NAS 목록을 훑으면 PDF 가 메모리에 계속 쌓인다 — 여기서 받은 것은 최근 keep 개만(지운 것은 다시 볼 때 다시 받는다)
    var _peekLoaded = [], _peekOffice = null;   // _peekOffice = 지금 변환 중인 오피스 문서
    var _peekTrim = function () {
        while (_peekLoaded.length > PM_PEEK.keep) {
            var k = _peekLoaded.shift();
            Object.keys(_pmPrev).forEach(function (x) { if (x.indexOf(k + '#') === 0) delete _pmPrev[x]; });
            try { if (_pmPdf[k] && _pmPdf[k].destroy) _pmPdf[k].destroy(); } catch (e) { /* 이미 닫힘 */ }
            delete _pmPdf[k]; delete _pmPages[k];
        }
    };
    var _peekRun = async function (row, a, seq) {
        var nm = a.orig || a.name;
        var msg = function (t) { if (seq === _peek.seq) _peekShow(row, '<div class="pm-peek-msg">' + _esc(t) + '</div>'); };
        var pic = function (src, sub) {
            if (seq !== _peek.seq) return;
            _peekShow(row, '<img src="' + _esc(src) + '" alt="" style="max-width:' + PM_PEEK.w + 'px; max-height:' + PM_PEEK.h + 'px;">'
                + '<div class="pm-peek-sub">' + _esc(nm + (sub ? ' · ' + sub : '')) + '</div>');
        };
        var k = _pmPrevKey(a);
        if (!_pmIsPdf(a)) {
            if (_peekIsImg(a)) pic(_pmPrev[k + '#1'] || _attUrl(a), ''); else msg(_t('미리보기가 없는 형식입니다', 'No preview for this file type'));
            return;
        }
        if (!_pmPdf[k] && !_pmPrevFail[k]) {
            if (a.size > PM_PEEK.maxMB * 1048576) { msg(_t('큰 파일(' + Math.round(a.size / 1048576) + 'MB)이라 미리보기를 만들지 않습니다 — 열어서 확인해 주세요', 'Too large to preview — open it instead')); return; }
            // 오피스 변환은 하나에 20초~2분(실측) — 목록을 훑는다고 줄을 세우지 않는다. 하나가 도는 동안은 기다렸다가 그때 보고 있는 것만 시작
            var office = _pmIsOffice(a);
            if (office && _peekOffice) {
                msg(_t('다른 문서를 바꾸는 중입니다 — 끝나면 이 문서를 시작합니다', 'Converting another document — this one is next'));
                while (_peekOffice && seq === _peek.seq) await new Promise(function (r) { setTimeout(r, 300); });
                if (seq !== _peek.seq) return;
            }
            msg(_pmWaitMsg(a)); await _pmWaitIdle(k);
            if (!_pmPdf[k]) {
                if (office) _peekOffice = k;
                try { await _pmPrevLoad(a); } finally { if (office) _peekOffice = null; }
                if (_pmPdf[k]) { _peekLoaded.push(k); _peekTrim(); }
            }
        }
        if (!_pmPdf[k]) { msg('⚠ ' + (_pmPrevFail[k] || _t('미리보기를 만들지 못했습니다', 'Preview failed'))); return; }
        var n = _pmPages[k] || 1, p = _pmParsePages(a.pages, n)[0];
        if (seq !== _peek.seq) return;
        if (!_pmPrev[k + '#' + p]) { await _pmWaitIdle(k + '#' + p); await _pmRenderPage(k, p); }
        if (_pmPrev[k + '#' + p]) pic(_pmPrev[k + '#' + p], _t(p + '쪽 / 전체 ' + n + '쪽', 'Page ' + p + ' of ' + n));
        else msg('⚠ ' + (_pmPrevFail[k + '#' + p] || _t('미리보기를 만들지 못했습니다', 'Preview failed')));
    };
    document.addEventListener('mouseover', function (ev) {
        var row = ev.target && ev.target.closest && ev.target.closest('[data-pm-peek]');
        if (!row || ev.target.closest('button')) { if (_peek.key) _peekHide(); return; }   // 줄 안 단추(열기·삭제) 위에서는 비킨다
        var key = row.getAttribute('data-pm-peek');
        if (key === _peek.key) return;
        _peekHide();
        var a = _peek.files[key];
        if (!a) return;
        _peek.key = key;
        var seq = _peek.seq;
        _peek.timer = setTimeout(function () { _peekRun(row, a, seq); }, _pmIsOffice(a) && !_pmPdf[_pmPrevKey(a)] ? PM_PEEK.officeDelay : PM_PEEK.delay);
    });
    ['pointerdown', 'wheel', 'keydown'].forEach(function (nm) { document.addEventListener(nm, function () { if (_peek.key) _peekHide(); }, { capture: true, passive: true }); });
    document.documentElement.addEventListener('mouseleave', _peekHide);
    var _linkListBox = function (c, onPick) {
        var h = '<div style="margin-top:6px; border:1px solid #ced4da; border-radius:6px; padding:4px; background:#fff; max-width:560px;">';
        if (!c.length) return h + '<div style="padding:6px 8px; font-size:11.5px; color:#868e96;">'
            + _esc(_t('다른 칸(같은 모델의 사진 칸·라벨 부착 위치 도면)에 올린 파일이 아직 없습니다.', 'No files in other sections yet.')) + '</div></div>';
        c.forEach(function (o, i) {
            h += '<div onclick="' + onPick(i) + '"' + _peekAttr(o.a)
               + ' class="ui-hover-rows" style="display:flex; gap:8px; align-items:center; padding:5px 8px; cursor:pointer; border-radius:4px; font-size:12px;">'
               + '<span>' + (_pmIsPdf(o.a) ? '📄' : '🖼') + '</span>'
               + '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + _esc(o.a.orig || o.a.name) + '</span>'
               + '<span style="color:#888; font-size:11px; white-space:nowrap;">' + _esc(o.from) + '</span></div>';
        });
        return h + '</div>';
    };
    window._docPhotoLinkPick = function (id, key, i) {
        var o = _pmLinkCandidates(id, key)[i];
        window._docPhotoLinkOpen = null;
        if (!o) { window._docRender(); return; }
        var src = o.a, d = _docData(id);
        d.att[key] = d.att[key] || [];
        // 참조만 — 같은 NAS 파일(폴더+이름). 표시·쪽은 이 칸 것으로 새로 시작한다.
        var ref = { name: src.name, orig: src.orig || '', size: src.size || 0, type: src.type || '',
                    at: new Date().toISOString(), folder: src.folder || (_projFolder(_ctx()) + '/attach') };
        d.att[key].push(ref);
        _markDirty(); window._docRender();
        _toast('🔗 ' + _t('같은 파일을 이 칸에서도 씁니다 — 보일 쪽은 이 칸에서 따로 고르세요.', 'Linked — pick pages for this section.'), 'success');
    };
    // 🔢 쪽 하나 켜고 끄기 — 지금 고른 쪽들에 더하거나 뺀다(하나도 안 남으면 그대로 둔다).
    window._docPhotoPageToggle = function (id, key, idx, pg) {
        var a = (_docData(id).att[key] || [])[idx];
        if (!a) return;
        var n = _pmPages[_pmPrevKey(a)] || pg;
        var sel = _pmParsePages(a.pages, n);
        var at = sel.indexOf(pg);
        if (at >= 0) { if (sel.length === 1) return; sel.splice(at, 1); }
        else sel.push(pg);
        sel.sort(function (x, y) { return x - y; });
        window._docPhotoPagesSet(id, key, idx, sel.length === n && n > 1 ? '전부' : sel.join(','));
    };
    // 이미 다른 곳(화면 그리기)에서 읽는/그리는 중이면 끝날 때까지 기다린다(최대 20초)
    var _pmWaitIdle = async function (key) {
        for (var t = 0; t < 200 && _pmPrevBusy[key]; t++) await new Promise(function (r) { setTimeout(r, 100); });
    };
    // 📗🖼 [2026-11-30 사용자 요청] 엑셀 원본저장에도 사진 미리보기 — 화면에 보이는 그대로(고른 쪽·📍 번호·설명 글)
    //    한 장씩 그림으로 만들어 백엔드(`/doc/model-spec-xlsx` 의 photos)에 보낸다. 백엔드는 양식 빈 자리에 놓기만 한다.
    //    미리보기가 없는 파일(엑셀 등)은 보내지 않는다. 그리지 못한 그림은 빼고 그 수를 돌려준다.
    var _pmLoadImg = function (src) {
        return new Promise(function (res, rej) {
            var im = new Image();
            if (!/^(blob|data):/.test(src)) im.crossOrigin = 'anonymous';   // ⚠️ src 보다 먼저 — 아니면 캔버스가 오염돼 내보내기가 막힌다
            im.onload = function () { res(im); };
            im.onerror = function () { rej(new Error('image load failed')); };
            im.src = src;
        });
    };
    var _pmComposeOne = function (im, marks, pg) {
        var maxW = 1600;
        var sc = Math.min(1, maxW / (im.naturalWidth || maxW));
        var w = Math.max(1, Math.round((im.naturalWidth || 1) * sc)), hImg = Math.max(1, Math.round((im.naturalHeight || 1) * sc));
        var mine = [];
        (marks || []).forEach(function (m, mi) { if ((m.p || 1) === pg) mine.push({ m: m, n: mi + 1 }); });
        var fs = Math.max(16, Math.round(w / 55)), lh = Math.round(fs * 1.45);
        var cv = document.createElement('canvas'), g = cv.getContext('2d');
        g.font = fs + 'px sans-serif';
        // 설명 글은 그림 아래 띠에 — 폭을 넘으면 줄을 바꾼다
        var lines = [];
        mine.forEach(function (o) {
            var words = (o.n + '. ' + String(o.m.text || '')).split(''), cur = '';
            words.forEach(function (ch) {
                if (g.measureText(cur + ch).width > w - 2 * fs && cur) { lines.push(cur); cur = '   ' + ch; } else cur += ch;
            });
            lines.push(cur);
        });
        var band = lines.length ? lines.length * lh + fs : 0;
        cv.width = w; cv.height = hImg + band;
        g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(im, 0, 0, w, hImg);
        var rr = Math.max(12, Math.round(w / 70));
        mine.forEach(function (o) {
            var x = o.m.x * w, y = o.m.y * hImg;
            g.beginPath(); g.arc(x, y, rr + 3, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
            g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fillStyle = '#e03131'; g.fill();
            g.fillStyle = '#fff'; g.font = 'bold ' + Math.round(rr * 1.1) + 'px sans-serif';
            g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(o.n), x, y + 1);
        });
        if (lines.length) {
            g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = '#222'; g.font = fs + 'px sans-serif';
            lines.forEach(function (t, i) { g.fillText(t, fs, hImg + fs / 2 + i * lh); });
        }
        return cv.toDataURL('image/jpeg', 0.9);
    };
    window._docPhotoExportPngs = async function (formId) {
        var form = _formById(formId);
        var out = {}, pct = {}, want = 0, got = 0, errs = [];
        var secs = (form ? _docSectionsOf(form).concat(_fieldAttSecs(form)) : []).filter(function (s) { return s.kind === 'photomark'; });
        for (var si = 0; si < secs.length; si++) {
            var key = secs[si].key, list = (_docData(formId).att[key]) || [];
            for (var i = 0; i < list.length; i++) {
                var a = list[i], k = _pmPrevKey(a);
                var isImg = /^image\//.test(a.type || '') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(a.name || '');
                var pages = [];
                if (isImg) pages = [1];
                else if (_pmIsPdf(a)) {
                    await _pmWaitIdle(k); await _pmPrevLoad(a); await _pmWaitIdle(k);
                    if (!_pmPages[k]) { want++; errs.push((a.orig || a.name) + ': ' + (_pmPrevFail[k] || _t('미리보기 실패', 'preview failed'))); continue; }
                    pages = _pmParsePages(a.pages, _pmPages[k]).slice(0, PM_MAX_PAGES);
                } else continue;
                for (var pi = 0; pi < pages.length; pi++) {
                    var pg = pages[pi];
                    want++;
                    try {
                        var src = _pmPrev[k + '#' + pg];
                        if (!src && !isImg) { await _pmWaitIdle(k + '#' + pg); await _pmRenderPage(k, pg); await _pmWaitIdle(k + '#' + pg); src = _pmPrev[k + '#' + pg]; }
                        if (!src) src = _attUrl(a);
                        var im = await _pmLoadImg(src);
                        (out[key] = out[key] || []).push(_pmComposeOne(im, a.marks, pg));
                        (pct[key] = pct[key] || []).push(a.wpct || 100);   // 칸 폭 대비 크기(photos 와 같은 순서)
                        got++;
                    } catch (e) {
                        // ⚠️ [2026-12-09 원본저장 점검] 예전엔 조용히 삼켜 '사진이 하나도 없는' 엑셀만 나왔다 → 이유를 모은다
                        errs.push((a.orig || a.name) + (pages.length > 1 ? ' p' + pg : '') + ': ' + ((e && e.message) || e));
                    }
                }
            }
        }
        return { photos: out, pct: pct, want: want, got: got, errs: errs };
    };

    // ── 📍 [2026-11-19, 모델명세서] 사진 위에 번호 표시 — 라벨사양서의 `labelattach`는 미리
    //    만들어 둔 "라벨 목록" 위의 항목을 도면에 배치하는 기능이라, 라벨 목록이 없는 사진
    //    (Sample Picture·Packing·Pallet·Container·2D Drawing)에는 그대로 못 쓴다. 여기는
    //    사진 자체에 **그 자리에서 새로 적는** 번호 핀 + 설명을 붙인다 — 핀은 사진(`att`
    //    첨부 항목)의 `marks` 배열에 그대로 얹혀서(따로 저장소를 안 둠) 사진을 떼면 같이 없어진다.
    window._docPhotoMarkPlacing = window._docPhotoMarkPlacing || null;   // {id, key, idx} | null
    window._docPhotoMarkArm = function (id, key, idx) {
        window._docPhotoMarkPlacing = { id: id, key: key, idx: idx };
        window._docPhotoCropState = null;   // 자르기와 표시 찍기는 동시에 하지 않는다
        window._docRender();
    };
    window._docPhotoMarkDisarm = function () {
        window._docPhotoMarkPlacing = null;
        window._docRender();
    };
    window._docPhotoMarkImgClick = function (ev, id, key, idx, pg) {
        var p = window._docPhotoMarkPlacing;
        if (!p || p.id !== id || p.key !== key || p.idx !== idx) return;   // 그냥 보는 중이면 클릭은 아무 일도 안 한다
        var rect = ev.target.getBoundingClientRect();
        var x = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
        var y = Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height));
        var text = prompt(_t('이 위치에 대한 설명을 입력하세요.', 'Enter a note for this spot.'));
        window._docPhotoMarkPlacing = null;
        if (text == null || !text.trim()) { window._docRender(); return; }
        var list = _docData(id).att[key] || [];
        var a = list[idx];
        if (!a) { window._docRender(); return; }
        a.marks = a.marks || [];
        var mk = { x: x, y: y, text: text.trim() };
        if (pg && pg > 1) mk.p = pg;   // PDF 여러 쪽 — 어느 쪽 위 표시인지(1쪽은 안 적는다: 옛 표시와 같다)
        a.marks.push(mk);
        _markDirty(); window._docRender();
    };
    window._docPhotoMarkNoteDel = function (id, key, idx, mi) {
        var list = _docData(id).att[key] || [];
        var a = list[idx];
        if (!a || !a.marks || !a.marks[mi]) return;
        if (!confirm(_t('이 표시를 지웁니다.', 'Delete this mark?'))) return;
        a.marks.splice(mi, 1);
        _markDirty(); window._docRender();
    };
    var _docPhotoMarkMarkersHtml = function (marks, pg) {
        return (marks || []).map(function (m, mi) {
            if (pg && (m.p || 1) !== pg) return '';
            return '<span style="position:absolute; left:' + (m.x * 100) + '%; top:' + (m.y * 100) + '%;'
                + ' transform:translate(-50%,-50%); display:flex; width:20px; height:20px; border-radius:50%;'
                + ' background:#e03131; color:#fff; font-weight:bold; align-items:center; justify-content:center;'
                + ' font-size:11px; box-shadow:0 0 0 2px #fff; z-index:1;" title="' + _esc(m.text) + '">'
                + (mi + 1) + '</span>';
        }).join('');
    };

    // ── 📐✂️ [2026-12-08 사용자 요청 "크기 조절 및 여백 삭제 기본 기능"] 사진 칸(📍 photomark —
    //    설계입력기준서·PRODUCT SPEC·모델명세서 사진·고객 도면) 그림마다:
    //    ① 크기 — 오른쪽 아래 손잡이를 끌면 칸 폭의 % (`a.wpct`, 10~100, 없으면 100). 원본저장(.docx)에도
    //       `scale` 로 실려 양식 그림 상자에 맞춘 크기에 곱해진다(백엔드 `_ps_fill_images`).
    //    ② ✂️ 여백 자르기 — 바깥의 흰(또는 투명) 여백을 한 번에 깎는다.
    //    ③ ✂️ 직접 자르기 — 끌어서 고른 영역만 남긴다(라벨 부착 위치 도면 `_docLabelAttachCrop*` 와 같은 식).
    //    자른 결과는 **새 PNG 파일**로 올려 그 첨부만 바꾼다 — 같은 파일을 다른 칸·리비전이 같이 쓸 수 있어
    //    덮어쓰지 않는다(옛 파일은 아무도 안 쓰면 지운다). PDF·오피스는 **보이는 그 쪽 한 장**이 PNG 가 된다.
    //    📍 표시는 잘린 범위 안의 것만 새 비율로 옮기고 나머지(다른 쪽 포함)는 지운다.
    var PM_SIZE_MIN = 10;   // % — 이보다 작으면 칸에서 안 보인다
    window._docPhotoCropState = window._docPhotoCropState || null;   // {id,key,idx,pg,sel} | null
    var _pmAttOf = function (id, key, idx) { return ((_docData(id).att || {})[key] || [])[idx] || null; };
    window._docPhotoSizeStart = function (ev, id, key, idx) {
        ev.preventDefault(); ev.stopPropagation();
        var a = _pmAttOf(id, key, idx);
        var wrap = ev.target.closest('[data-pm-size]');
        var cell = wrap && wrap.parentElement;
        if (!a || !wrap || !cell) return;
        var tag = wrap.getAttribute('data-pm-size');
        var cellW = cell.getBoundingClientRect().width || 1;
        var startX = ev.clientX, startW = wrap.getBoundingClientRect().width, moved = false, pct = a.wpct || 100;
        var onMove = function (e) {
            moved = true;
            pct = Math.round(Math.min(100, Math.max(PM_SIZE_MIN, (startW + (e.clientX - startX)) / cellW * 100)));
            [].slice.call(document.querySelectorAll('[data-pm-size="' + tag + '"]')).forEach(function (w) { w.style.width = pct + '%'; });
            var lb = document.querySelector('[data-pm-size-lbl="' + tag + '"]');
            if (lb) lb.textContent = pct + '%';
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (!moved) return;
            if (pct >= 100) delete a.wpct; else a.wpct = pct;
            _markDirty(); window._docRender();
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    };
    window._docPhotoSizeReset = function (id, key, idx) {
        var a = _pmAttOf(id, key, idx);
        if (!a || !a.wpct) return;
        delete a.wpct;
        _markDirty(); window._docRender();
    };
    // ⊞ [2026-12-09 사용자 요청 "페이지 안에서 이미지를 사방으로 맞춤" → "사진 칸 안 맞춤"] 그림마다 9칸 맞춤 —
    //    `a.align` = 세로(t 위·m 가운데·b 아래) + 가로(l·c·r), 없으면 'tl'(예전 그대로). 가로는 칸 폭 안에서,
    //    세로는 위가 아니면 **한 쪽 높이의 틀**(종이 안쪽 180×267mm 의 85% — 인쇄 '사진 맞춤'과 같은 비율) 안에서 —
    //    칸 폭에 비례하는 틀(aspect-ratio)이라 화면과 인쇄에서 같은 자리가 된다. 그림이 틀보다 크면 틀이 늘어난다.
    //    ⚠️ 원본저장(.docx·.xlsx)은 양식 그림 상자 자리에 그대로 들어간다(맞춤은 화면·브라우저 인쇄만).
    var PM_ALIGN_FRAME = '180 / 227';   // 종이 안쪽 폭 : 높이×0.85 (mm)
    var _pmAlignOf = function (a) { var v = String((a && a.align) || 'tl'); return /^[tmb][lcr]$/.test(v) ? v : 'tl'; };
    var _pmAlignWrap = function (a, inner) {
        var al = _pmAlignOf(a);
        if (al === 'tl') return inner;
        var v = { t: 'flex-start', m: 'center', b: 'flex-end' }[al[0]], hz = { l: 'flex-start', c: 'center', r: 'flex-end' }[al[1]];
        return '<div class="doc-pm-frame" data-pm-align="' + al + '" style="display:flex; flex-direction:column; justify-content:' + v + '; align-items:' + hz + ';'
             + (al[0] === 't' ? '' : ' aspect-ratio:' + PM_ALIGN_FRAME + ';') + ' width:100%; box-sizing:border-box;">' + inner + '</div>';
    };
    var _pmAlignPickHtml = function (a, args) {
        var cur = _pmAlignOf(a), names = { t: '위', m: '가운데', b: '아래' }, namesH = { l: '왼쪽', c: '가운데', r: '오른쪽' };
        var cells = '';
        ['t', 'm', 'b'].forEach(function (v) {
            ['l', 'c', 'r'].forEach(function (hz) {
                var k = v + hz, on = k === cur;
                var bar = '<i style="position:absolute; ' + (hz === 'l' ? 'left:2px;' : hz === 'r' ? 'right:2px;' : 'left:50%; margin-left:-3px;')
                    + (v === 't' ? 'top:2px;' : v === 'b' ? 'bottom:2px;' : 'top:50%; margin-top:-2px;') + ' width:6px; height:4px; border-radius:1px;'
                    + ' background:' + (on ? '#fff' : 'var(--ui-accent, #00707d)') + ';"></i>';
                cells += '<button type="button" class="doc-pm-al' + (on ? ' on' : '') + '" onclick="window._docPhotoAlignSet(' + args + ',\'' + k + '\')"'
                    + ' title="' + _esc(_t(names[v] + ' · ' + namesH[hz] + ' 맞춤', 'Align ' + k)) + '">' + bar + '</button>';
            });
        });
        return '<span class="doc-pm-align" title="' + _esc(_t('칸 안 그림 맞춤 — 세로(위·가운데·아래)는 한 쪽 높이 틀 안에서', 'Align the image in the cell')) + '">' + cells + '</span>';
    };
    // ➕ [2026-12-09 사용자 요청 "첨부와 같은 페이지를 더 넣고 싶으면 쪽 추가 → 11-1, 11-2 형태로 창이 추가"]
    //    사진 칸 구역(photomark)마다 '＋ 쪽 추가' — 같은 기능의 사진 칸이 바로 아래 `11-1. 제목`·`11-2. 제목` 으로 붙는다.
    //    저장: 문서 통 `pmPages[원래 열쇠] = [id…]`(중간 것을 빼도 나머지 첨부가 안 섞이게 번호가 아닌 id),
    //    첨부는 `att['<원래 열쇠>__x<id>']`. 서식(DOC_FORMS)은 안 바꾸고 그릴 때 구역 목록을 펼친다(`_docSectionsOf`).
    //    ⚠️ 원본저장은 양식에 그 쪽 자리가 없어 아직 안 들어간다(화면·브라우저 인쇄·엑셀 저장 DATA 만).
    var _pmExtraIds = function (formId, baseKey) { var m = _docData(formId).pmPages; return (m && m[baseKey]) || []; };
    var _pmExtraTitle = function (base, n) {
        var t = String(base.title || ''), m = t.match(/^(#\s*)?(\d+)\.\s*(.*)$/);
        return m ? (m[1] || '') + m[2] + '-' + n + '. ' + m[3] : t + ' (' + (n + 1) + ')';
    };
    // 📎 [2026-12-23] 글 칸에 딸린 첨부(칸 정의 `att`) — 사진 칸(photomark)과 같은 모양의 가짜 구역으로 돌려준다.
    //    화면은 그 칸 아래에 그리고(_docRender), 다른 칸 파일 쓰기·원본저장·엑셀은 이 목록으로 같이 돈다.
    var _fieldAttSecs = function (form) {
        var out = [];
        ((form && form.sections) || []).forEach(function (s) {
            (s.fields || []).forEach(function (f) {
                if (f.att) out.push({ title: s.title + ' · ' + (f.label || f.key), kind: 'photomark', key: f.att, inCell: true,
                                      hint: _t('참고 사진·문서를 끌어다 놓거나 아래 버튼으로 올려 주세요.', 'Drop reference files here.') });
            });
        });
        return out;
    };
    var _docSectionsOf = function (form) {
        var out = [];
        (form.sections || []).forEach(function (s) {
            out.push(s);
            if (s.kind !== 'photomark' || !s.key) return;
            _pmExtraIds(form.id, s.key).forEach(function (id, n) {
                out.push({ title: _pmExtraTitle(s, n + 1), kind: 'photomark', key: s.key + '__x' + id, hint: s.hint, chapter: s.chapter, pmBase: s.key, pmExtraId: id });
            });
        });
        return out;
    };
    window._docSectionsOf = _docSectionsOf;
    window._docPhotoPageAdd = function (formId, baseKey) {
        var d = _docData(formId);
        d.pmPages = d.pmPages || {};
        var ids = d.pmPages[baseKey] = d.pmPages[baseKey] || [];
        var id = 1; ids.forEach(function (x) { if (+x >= id) id = +x + 1; });
        ids.push(String(id));
        _markDirty(); window._docRender();
        if (window.showToast) window.showToast(_t('쪽을 하나 더했습니다 — 아래 새 칸에 사진·파일을 넣어 주세요', 'Page added below'), 'success');
    };
    window._docPhotoPageDel = function (formId, baseKey, id) {
        var d = _docData(formId), ids = (d.pmPages && d.pmPages[baseKey]) || [];
        var k = baseKey + '__x' + id, n = ((d.att || {})[k] || []).length;
        if (n && !confirm(_t('이 쪽의 첨부 ' + n + '개를 문서에서 뗍니다(NAS 파일은 남습니다). 뺄까요?', 'Remove this page and its ' + n + ' attachment(s)?'))) return;
        d.pmPages[baseKey] = ids.filter(function (x) { return String(x) !== String(id); });
        if (!d.pmPages[baseKey].length) delete d.pmPages[baseKey];
        if (!Object.keys(d.pmPages).length) delete d.pmPages;
        if (d.att) delete d.att[k];
        _markDirty(); window._docRender();
    };
    window._docPhotoAlignSet = function (id, key, idx, v) {
        var a = _pmAttOf(id, key, idx);
        if (!a || !/^[tmb][lcr]$/.test(v)) return;
        if (v === 'tl') delete a.align; else a.align = v;
        _markDirty(); window._docRender();
    };
    window._docPhotoCropArm = function (id, key, idx, pg) {
        window._docPhotoMarkPlacing = null;
        window._docPhotoCropState = { id: id, key: key, idx: idx, pg: pg || 1, sel: null };
        window._docRender();
    };
    window._docPhotoCropCancel = function () { window._docPhotoCropState = null; window._docRender(); };
    // 자르는 중인 그림 위에서 끌기 — 다 끌면 다시 그려 [적용] 을 보인다(끄는 동안엔 안 그린다)
    window._docPhotoCropDown = function (ev, id, key, idx, pg) {
        var st = window._docPhotoCropState;
        if (!st || st.id !== id || st.key !== key || st.idx !== idx || st.pg !== pg) return;
        ev.preventDefault(); ev.stopPropagation();
        var img = ev.target, wrap = img.parentElement, box = null;
        var toFrac = function (e) {
            var r = img.getBoundingClientRect();
            return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
        };
        var start = toFrac(ev);
        var onMove = function (e) {
            var p = toFrac(e);
            var x0 = Math.min(start.x, p.x), x1 = Math.max(start.x, p.x), y0 = Math.min(start.y, p.y), y1 = Math.max(start.y, p.y);
            if (!box) {
                box = document.createElement('div');
                box.className = 'doc-noprint';
                box.style.cssText = 'position:absolute; border:2px dashed #1971c2; background:rgba(25,113,194,.15); pointer-events:none; z-index:3;';
                wrap.appendChild(box);
            }
            box.style.left = (x0 * 100) + '%'; box.style.top = (y0 * 100) + '%';
            box.style.width = ((x1 - x0) * 100) + '%'; box.style.height = ((y1 - y0) * 100) + '%';
            st.sel = { x0: x0, y0: y0, x1: x1, y1: y1 };
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (box) window._docRender();
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    };
    // 그 첨부의 그 쪽을 그림으로 — 그림 파일은 방금 올린 로컬 사본(있으면)·없으면 NAS, PDF·오피스는 그려 둔 쪽
    // ⚠️ [2026-12-09 원본저장 점검] 이름이 위 `_pmLoadImg(src)` 와 같아 그 함수를 덮어썼다(같은 범위의 var) —
    //    원본저장의 사진 만들기가 첨부 대신 주소를 넘겨 매번 null → 엑셀에 사진이 하나도 안 들어갔다. 이름을 따로 둔다.
    var _pmLoadAttImg = async function (a, pg) {
        var k = _pmPrevKey(a), isImg = /^image\//.test(a.type || '') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(a.name || '');
        var url = _pmPrev[k + '#' + (pg || 1)] || (isImg ? _attUrl(a) + '&_cb=' + Date.now() : '');
        if (!url) return null;
        var img = new Image();
        img.crossOrigin = 'anonymous';   // ⚠️ src 보다 먼저 — 안 주면 canvas.toBlob 이 SecurityError(앱·백엔드 포트가 다르다)
        var ok = await new Promise(function (res) { img.onload = function () { res(true); }; img.onerror = function () { res(false); }; img.src = url; });
        return ok && img.naturalWidth ? img : null;
    };
    // 🔍 바깥 여백 찾기 — 흰색에 가까운(세 채널 모두 기준 이상) 또는 거의 투명한 화소만 여백으로 본다.
    var PM_TRIM = { white: 245, alpha: 16, padPx: 4 };   // 데이터 — 회색 바탕 스캔이면 white 를 낮춘다
    var _pmTrimBox = function (img) {
        var w = img.naturalWidth, h = img.naturalHeight;
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var g = c.getContext('2d'); g.drawImage(img, 0, 0);
        var px = g.getImageData(0, 0, w, h).data;
        var ink = function (i) { return px[i + 3] >= PM_TRIM.alpha && (px[i] < PM_TRIM.white || px[i + 1] < PM_TRIM.white || px[i + 2] < PM_TRIM.white); };
        var x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (var y = 0; y < h; y++) {
            for (var x = 0; x < w; x++) {
                if (ink((y * w + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
            }
        }
        if (x1 < 0) return null;   // 전부 여백 — 빈 그림
        var p = PM_TRIM.padPx;
        x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(w - 1, x1 + p); y1 = Math.min(h - 1, y1 + p);
        return { x0: x0 / w, y0: y0 / h, x1: (x1 + 1) / w, y1: (y1 + 1) / h };
    };
    window._docPhotoTrimBox = _pmTrimBox;   // 하네스용
    var _pmCropTo = async function (id, key, idx, pg, sel, img) {
        var a = _pmAttOf(id, key, idx);
        if (!a) return false;
        var sx = Math.round(sel.x0 * img.naturalWidth), sy = Math.round(sel.y0 * img.naturalHeight);
        var sw = Math.max(1, Math.round((sel.x1 - sel.x0) * img.naturalWidth)), sh = Math.max(1, Math.round((sel.y1 - sel.y0) * img.naturalHeight));
        var cv = document.createElement('canvas'); cv.width = sw; cv.height = sh;
        cv.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
        var blob = await new Promise(function (res) { cv.toBlob(res, 'image/png'); });
        if (!blob) { _toast('⚠️ ' + _t('자르기에 실패했습니다.', 'Crop failed.'), 'error'); return false; }
        if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return false; }
        var base = String(a.name || 'photo').replace(/\.[a-z0-9]+$/i, '').replace(/_crop\d*$/, '');
        var nm = (base + '_crop' + Date.now().toString(36) + '.png').replace(/[\\/:*?"<>|]/g, '-');
        var oldFolder = a.folder || (_projFolder(_ctx()) + '/attach'), oldName = a.name;
        _toast('⏳ ' + _t('잘라서 올리는 중…', 'Cropping…'), 'info');
        var r = await window._dgUploadBlob(oldFolder, nm, blob);
        if (!r.ok) { _toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Could not save: ') + (r.error || ''), 'error'); return false; }
        a = _pmAttOf(id, key, idx) || a;   // 올리는 동안 다시 그려졌어도 같은 기록
        a.name = r.name || nm; a.folder = oldFolder; a.type = 'image/png'; a.size = blob.size;
        a.at = new Date().toISOString();
        delete a.pages; delete a.cx; delete a.cy;   // 비율이 바뀌었다 — 불러온 원본 크기는 더 안 맞는다
        var kept = [], dropped = 0;
        (a.marks || []).forEach(function (m) {
            if ((m.p || 1) === (pg || 1) && m.x >= sel.x0 && m.x <= sel.x1 && m.y >= sel.y0 && m.y <= sel.y1) {
                kept.push({ x: (m.x - sel.x0) / (sel.x1 - sel.x0), y: (m.y - sel.y0) / (sel.y1 - sel.y0), text: m.text });
            } else dropped++;
        });
        if (a.marks) a.marks = kept;
        _pmPrevSeed(a, blob);
        if (oldName && oldName !== a.name && _attRefCount(oldFolder, oldName) === 0) {
            fetch(BACKEND + '/doc/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ folder: oldFolder, name: oldName }) }).catch(function () { /* 고아 파일만 남는다 */ });
        }
        _markDirty();
        _toast('✅ ' + _t('잘라서 저장했습니다' + (dropped ? ' (표시 ' + dropped + '개는 범위 밖이라 지웠습니다)' : '.'), 'Cropped and saved.'), 'success');
        return true;
    };
    window._docPhotoTrim = async function (id, key, idx, pg) {
        try {
            var a = _pmAttOf(id, key, idx);
            if (!a) return false;
            var img = await _pmLoadAttImg(a, pg);
            if (!img) { _toast('⚠️ ' + _t('그림을 불러오지 못했습니다 — 미리보기가 다 그려진 뒤 다시 해 주세요.', 'Could not load the image.'), 'error'); return false; }
            var b = _pmTrimBox(img);
            if (!b) { _toast('⚠️ ' + _t('그림 전체가 여백입니다.', 'The image is blank.'), 'error'); return false; }
            if (b.x0 <= 0.002 && b.y0 <= 0.002 && b.x1 >= 0.998 && b.y1 >= 0.998) {
                _toast('ℹ️ ' + _t('깎을 여백이 없습니다.', 'No margin to trim.'), 'info'); return false;
            }
            var ok = await _pmCropTo(id, key, idx, pg, b, img);
            window._docRender();
            return ok;
        } catch (e) {
            _toast('⚠️ ' + _t('여백 자르기 중 오류: ', 'Trim failed: ') + (e && e.message || e), 'error');
            return false;
        }
    };
    window._docPhotoCropApply = async function () {
        var st = window._docPhotoCropState;
        if (!st || !st.sel) return false;
        var sel = st.sel;
        if ((sel.x1 - sel.x0) < 0.02 || (sel.y1 - sel.y0) < 0.02) {
            _toast('⚠️ ' + _t('선택한 영역이 너무 작습니다 — 다시 끌어 주세요.', 'Selection too small.'), 'error'); return false;
        }
        try {
            var a = _pmAttOf(st.id, st.key, st.idx);
            var img = a && await _pmLoadAttImg(a, st.pg);
            if (!img) { _toast('⚠️ ' + _t('그림을 불러오지 못했습니다.', 'Could not load the image.'), 'error'); return false; }
            var ok = await _pmCropTo(st.id, st.key, st.idx, st.pg, sel, img);
            if (ok) window._docPhotoCropState = null;
            window._docRender();
            return ok;
        } catch (e) {
            _toast('⚠️ ' + _t('자르기 중 오류: ', 'Crop failed: ') + (e && e.message || e), 'error');
            return false;
        }
    };

    // ── 🗺️📦 [2026-11-13, 사용자 요청] 부착 위치 — 도면(제품 또는 포장 박스) 위에 위 라벨
    //    목록의 각 라벨이 어디에 붙는지 표시한다. 두 종류(`scope`: 'product'|'box')가
    //    **완전히 독립**된 도면·표시 세트를 갖되 **같은 엔진 하나**를 돌린다(복제 아님) —
    //    복제했으면 다음 버그 수정을 두 곳에 똑같이 해야 했을 것. 도면은 첨부와 같은
    //    방식으로 NAS 에 올리고(공용 아님 — 프로젝트 전용 `attach` 폴더), 표시는 라벨
    //    도안의 "표시"와 같은 끌기 틀을 재사용한다.
    window._docLabelAttachPlacing = window._docLabelAttachPlacing || null;   // {id, scope, labelIdx} | null
    var _docLabelAttachData = function (id, scope) {
        var d = _docData(id);
        d.labelAttach = d.labelAttach || {};
        // 🗺️🗺️ 기본값은 '전체' — 한 장짜리 도면만 쓰는 제품이 더 흔할 것(면별 구분이 필요한
        //    제품만 전면·후면·측면으로 넘어가면 된다).
        d.labelAttach[scope] = d.labelAttach[scope] || { view: 'all', views: {} };
        var la = d.labelAttach[scope];
        if (!la.view) la.view = 'all';
        la.views = la.views || {};
        DOC_LABEL_ATTACH_VIEWS.forEach(function (v) {
            la.views[v.key] = la.views[v.key] || { img: null, folder: null, marks: [] };
        });
        // 🗂️🗂️ [2026-12-04, 사용자 신고 "전체가 전후측 모두 보여주는 기능인데 동작 안됨 /
        //    아니면 전후측 중복 선택도 가능하게"] 단일 선택(`la.view`)을 다중 선택
        //    (`la.viewSel`)으로 — 옛 데이터가 들고 있던 하나는 그대로 선택된 것 하나로
        //    들여온다(화면이 안 바뀐다). 적어도 하나는 항상 선택돼 있게 보장.
        if (!la.viewSel) la.viewSel = {};
        if (!DOC_LABEL_ATTACH_VIEWS.some(function (v) { return la.viewSel[v.key]; })) la.viewSel[la.view] = true;
        return la;
    };
    window._docLabelAttachViewToggle = function (id, scope, view) {
        var la = _docLabelAttachData(id, scope);
        var on = !!la.viewSel[view];
        var selCount = DOC_LABEL_ATTACH_VIEWS.filter(function (v) { return la.viewSel[v.key]; }).length;
        if (on && selCount <= 1) {
            _toast('⚠️ ' + _t('적어도 하나는 선택돼 있어야 합니다.', 'At least one view must stay selected.'), 'error');
            return;
        }
        la.viewSel[view] = !on;
        if (!on) la.view = view;   // 새로 켠 면이 '표시할 라벨' 등 기본 작업 대상이 된다
        window._docLabelAttachPlacing = null;
        window._docLabelAttachPointPlacing = null;
        _markDirty(); window._docRender();
    };
    window._docLabelAttachPick = function (id, scope, view) {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*,.pdf,application/pdf,.doc,.docx,.xls,.xlsx,.xlsm,.ppt,.pptx';
        inp.onchange = function () { if (inp.files && inp.files[0]) window._docLabelAttachUploadApply(id, scope, view, inp.files[0]); };
        inp.click();
    };
    // 📄 PDF 는 pdf.js 로 1페이지를 PNG 로 — `_docLabelPickPdfPage` 와 같은 변환, 다만 여기는
    //    서버에서 받아오는 게 아니라 **사람이 고른 로컬 파일**이라 `file.arrayBuffer()` 로 직접 읽는다.
    window._docLabelAttachUploadApply = async function (id, scope, view, file) {
        if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
        var la = _docLabelAttachData(id, scope);
        // 📄 [2026-12-02 사용자 요청 "중복 선택"] PDF 는 **원본 그대로** 올린다(예전엔 1쪽만 그림으로 바꿨다) —
        //    사진 칸과 같은 미리보기 엔진(`_pmPrevLoad`/`_pmRenderPage`)으로 그리고 쪽을 여러 개 고른다.
        var ext = (String(file.name || '').split('.').pop() || 'png').toLowerCase();
        var isPdf = ext === 'pdf' || file.type === 'application/pdf';
        var isOffice = PM_OFFICE_EXT.test('.' + ext);   // 오피스는 원본 그대로 두고 미리보기만 PDF 로(백엔드 변환)
        if (!isPdf && !isOffice && !/^(png|jpg|jpeg|gif|webp|bmp)$/.test(ext)) ext = 'png';
        var folder = _attFolder(_ctx());
        var fname = _today() + '_' + _safe(id) + '_attach_' + scope + '_' + view + '.' + (isPdf ? 'pdf' : ext);
        _toast('⏳ ' + _t('올리는 중…', 'Uploading…'), 'info');
        var res = await window._dgUploadBlob(folder, fname, file, { forceOverwrite: true });
        if (!res.ok) { _toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Could not save: ') + (res.error || ''), 'error'); return; }
        var vd = la.views[view];
        vd.src = { name: res.name || fname, orig: file.name || '', size: file.size || 0,
                   type: isPdf ? 'application/pdf' : (isOffice ? (file.type || '') : (file.type || 'image/' + ext)), at: new Date().toISOString(), folder: folder };
        vd.img = null; vd.folder = null; delete vd.pages;
        vd.marks = vd.marks || [];
        // 같은 이름으로 덮어썼으니 예전 미리보기 그림은 버린다
        var pk = _pmPrevKey(vd.src);
        Object.keys(_pmPrev).forEach(function (k) { if (k === pk || k.indexOf(pk + '#') === 0) delete _pmPrev[k]; });
        delete _pmPages[pk]; delete _pmPdf[pk]; delete _pmPrevFail[pk];
        _pmPrevSeed(vd.src, file);   // 방금 고른 파일로 바로 그린다(NAS 에서 다시 받지 않는다)
        _markDirty(); window._docRender();
    };
    // 📋 [2026-12-04, 사용자 요청 "도면 올리기에서 그림 복사 붙여넣기도 바로 적용되도록"] 파일
    //    고르기(`_docLabelAttachPick`)와 같은 적용 함수를 Ctrl+V 로도 — 화면에 "📤 도면
    //    올리기" 버튼(= 아직 그 면의 도면이 없는 자리)이 보이면 거기로 바로 붙여넣는다.
    //    공용 클립보드 헬퍼(`js/73`)가 파일 item 만 뽑아 이름을 지어 돌려준다.
    document.addEventListener('paste', function (ev) {
        var btn = document.querySelector('[data-la-pick]');
        if (!btn) return;
        var files = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(ev, 'drawing') : [];
        if (!files.length) return;
        ev.preventDefault(); ev.stopPropagation();
        var parts = (btn.getAttribute('data-la-pick') || '').split('|');
        if (parts.length < 3) return;
        window._docLabelAttachUploadApply(parts[0], parts[1], parts[2], files[0]);
    });
    // 🔗 부착 위치에서 다른 칸 파일 쓰기 — 사진 칸(7~11)·다른 면·다른 도면 파일을 참조로 붙인다(다시 올리지 않음)
    window._docLabelAttachLinkOpen = window._docLabelAttachLinkOpen || null;
    window._docLabelAttachLinkToggle = function (id, scope, view) {
        var k = id + '|' + scope + '|' + view;
        window._docLabelAttachLinkOpen = window._docLabelAttachLinkOpen === k ? null : k;
        window._docRender();
    };
    var _laLinkCandidates = function (id, scope, view) {
        var la = _docLabelAttachData(id, scope), cur = _laViewFile(la.views[view]);
        var curK = cur ? _pmPrevKey(cur) : '';
        return _docFileCandidates(function (o) {
            return _pmPrevKey(o.a) === curK || (o.where === 'la' && o.fid === id && o.scope === scope && o.view === view);
        });
    };
    window._docLabelAttachLinkPick = function (id, scope, view, i) {
        var o = _laLinkCandidates(id, scope, view)[i];
        window._docLabelAttachLinkOpen = null;
        if (!o) { window._docRender(); return; }
        var la = _docLabelAttachData(id, scope), vd = la.views[view];
        var src = o.a;
        vd.src = { name: src.name, orig: src.orig || '', size: src.size || 0, type: src.type || '',
                   at: new Date().toISOString(), folder: src.folder || (_projFolder(_ctx()) + '/attach') };
        vd.img = null; vd.folder = null; delete vd.pages;
        vd.marks = vd.marks || [];
        _markDirty(); window._docRender();
        _toast('🔗 ' + _t('같은 파일을 이 면 도면으로 씁니다 — 보일 쪽은 여기서 따로 고르세요.', 'Linked — pick pages here.'), 'success');
    };
    var _laLinkBtnHtml = function (id, scope, view, replace) {
        return '<button class="doc-noprint" onclick="window._docLabelAttachLinkToggle(\'' + _esc(id) + '\',\'' + _esc(scope) + '\',\'' + _esc(view) + '\')"'
             + ' title="' + _esc(_t('다른 칸에 이미 올린 파일(모델명세서 사진 칸·다른 면 도면)을 다시 올리지 않고 함께 씁니다 — 보일 쪽은 여기서 따로 고릅니다.',
                                   'Reuse a file from another section — pick pages here.')) + '"'
             + ' style="margin-left:' + (replace ? '0' : '6px') + '; padding:5px 12px; font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0;'
             + ' background:#fff; color:#00707d; border-radius:5px; font-weight:bold;">🔗 '
             + _esc(replace ? _t('다른 칸 파일로 바꾸기', 'Replace with file from another section') : _t('다른 칸 파일 쓰기', 'Use file from another section')) + '</button>';
    };
    var _laLinkListHtml = function (id, scope, view) {
        return '<div class="doc-noprint">' + _linkListBox(_laLinkCandidates(id, scope, view), function (i) {
            return 'window._docLabelAttachLinkPick(\'' + _esc(id) + '\',\'' + _esc(scope) + '\',\'' + _esc(view) + '\',' + i + ')';
        }) + '</div>';
    };
    window._docLabelAttachPagesSet = function (id, scope, view, v) {
        var la = _docLabelAttachData(id, scope), vd = la.views[view];
        v = String(v == null ? '' : v).trim();
        if (v === '1') v = '';
        if ((vd.pages || '') === v) return;
        if (v) vd.pages = v; else delete vd.pages;
        _markDirty(); window._docRender();
    };
    window._docLabelAttachPageToggle = function (id, scope, view, pg) {
        var la = _docLabelAttachData(id, scope), vd = la.views[view], f = _laViewFile(vd);
        if (!f) return;
        var n = _pmPages[_pmPrevKey(f)] || pg;
        var sel = _pmParsePages(vd.pages, n), at = sel.indexOf(pg);
        if (at >= 0) { if (sel.length === 1) return; sel.splice(at, 1); } else sel.push(pg);
        sel.sort(function (x, y) { return x - y; });
        window._docLabelAttachPagesSet(id, scope, view, sel.length === n && n > 1 ? '전부' : sel.join(','));
    };
    window._docLabelAttachReset = function (id, scope, view) {
        var la = _docLabelAttachData(id, scope);
        if (!confirm(_t('이 면의 도면·표시를 모두 지웁니다(NAS 원본 파일은 그대로 둡니다).', 'Clear this view\'s drawing and marks?'))) return;
        la.views[view] = { img: null, folder: null, marks: [] };
        _markDirty(); window._docRender();
    };
    // 📐 [2026-12-04, 사용자 요청 "그림 크기도 늘리고 줄일수 있도록"] 도면의 보이는 크기 — 라벨
    //    도안 편집기의 `_docLabelSizeWire`와 같은 손잡이 방식(비율 고정 체크도 같은 전역을
    //    공유), 다만 저장은 별도 캐시가 아니라 그 면의 데이터(`vd.size`)에 바로 둔다 — 이미
    //    프로젝트 파일에 같이 저장되는 자리라 `_markDirty()` 하나로 충분하다.
    window._docLabelAttachSizeReset = function (id, scope, view) {
        var la = _docLabelAttachData(id, scope);
        la.views[view].size = null;
        _markDirty(); window._docRender();
    };
    window._docLabelAttachSizeWire = function (handle, img, id, scope, view) {
        var startX, startY, startW, startH, ratio, moved = false;
        var onMove = function (ev) {
            moved = true;
            var w = Math.max(80, startW + (ev.clientX - startX));
            var h = window._docLabelAspectLock ? Math.max(60, Math.round(w / ratio))
                                                : Math.max(60, startH + (ev.clientY - startY));
            img.style.width = w + 'px'; img.style.height = h + 'px';
            img.style.maxWidth = 'none'; img.style.maxHeight = 'none';
            var la = _docLabelAttachData(id, scope);
            la.views[view].size = { w: Math.round(w), h: Math.round(h) };
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) _markDirty();
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            startX = ev.clientX; startY = ev.clientY;
            var r = img.getBoundingClientRect();
            startW = r.width; startH = r.height;
            ratio = (img.naturalWidth && img.naturalHeight) ? (img.naturalWidth / img.naturalHeight) : (startW / startH || 1);
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // ✂️ [2026-12-04, 사용자 요청 "여백도 자를수 있도록"] 라벨 도안 편집기의 자르기
    //    (`_docLabelCropWire`/`_docLabelCropApply`)와 같은 식 — 다만 코드(code) 하나가 아니라
    //    (id,scope,view) 세 조각이 이 도면의 정체다. 여러 쪽(PDF)은 **한 쪽만 보일 때**만
    //    잘라서 애매함을 없앤다(`canCrop2`, 렌더 쪽) — 자른 결과는 항상 PNG 한 장으로 그
    //    면의 도면을 통째로 바꾼다(쪽 선택은 사라진다).
    window._docLabelAttachCropState = window._docLabelAttachCropState || null;   // {id, scope, view, sel} | null
    window._docLabelAttachCropArm = function (id, scope, view) {
        window._docLabelAttachPlacing = null;
        window._docLabelAttachPointPlacing = null;
        window._docLabelAttachCropState = { id: id, scope: scope, view: view, sel: null };
        window._docRender();
    };
    window._docLabelAttachCropCancel = function () {
        window._docLabelAttachCropState = null;
        window._docRender();
    };
    // 렌더 직후 매번 불린다 — `state` 가 이 (id,scope,view) 와 다르면 조용히 건너뛴다(라벨
    // 도안의 `_docLabelCropWire`와 같은 규칙).
    window._docLabelAttachCropWire = function (img, id, scope, view) {
        var state = window._docLabelAttachCropState;
        if (!state || state.id !== id || state.scope !== scope || state.view !== view) return;
        var wrap = img.parentElement;
        var box = null, start = null;
        var toFrac = function (ev) {
            var r = img.getBoundingClientRect();
            return { x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)),
                     y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)) };
        };
        var onMove = function (ev) {
            if (!start) return;
            var p = toFrac(ev);
            var x0 = Math.min(start.x, p.x), x1 = Math.max(start.x, p.x);
            var y0 = Math.min(start.y, p.y), y1 = Math.max(start.y, p.y);
            if (!box) {
                box = document.createElement('div');
                box.className = 'doc-noprint';
                box.style.cssText = 'position:absolute; border:2px dashed #1971c2; border-radius:3px; background:rgba(25,113,194,.15); pointer-events:none; z-index:4;';
                wrap.appendChild(box);
            }
            box.style.left = (x0 * 100) + '%'; box.style.top = (y0 * 100) + '%';
            box.style.width = ((x1 - x0) * 100) + '%'; box.style.height = ((y1 - y0) * 100) + '%';
            state.sel = { x0: x0, y0: y0, x1: x1, y1: y1 };
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            var hadSel = start && box;
            start = null;
            if (hadSel) window._docRender();   // "적용" 버튼을 보이게 — 드래그 중엔 다시 안 그린다(끊기지 않게)
        };
        img.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            start = toFrac(ev);
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // ⚠️⚠️ [라벨 도안 11차와 같은 교훈] try/catch 없이 두면 어느 단계든(fetch·로딩·canvas·업로드)
    //    예외가 나면 토스트 한 줄 없이 조용히 멈춘다 — 뭐가 나든 토스트로 드러낸다.
    window._docLabelAttachCropApply = async function () {
        var state = window._docLabelAttachCropState;
        if (!state || !state.sel) return;
        var id = state.id, scope = state.scope, view = state.view, sel = state.sel;
        if ((sel.x1 - sel.x0) < 0.02 || (sel.y1 - sel.y0) < 0.02) {
            _toast('⚠️ ' + _t('선택한 영역이 너무 작습니다 — 다시 드래그해 주세요.', 'Selection too small — drag again.'), 'error');
            return;
        }
        if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
        var la = _docLabelAttachData(id, scope), vd = la.views[view];
        var laF = _laViewFile(vd);
        if (!laF) { _toast('⚠️ ' + _t('도면을 찾을 수 없습니다.', 'Drawing not found.'), 'error'); return; }
        _toast('⏳ ' + _t('자르는 중…', 'Cropping…'), 'info');
        try {
            var isPdf = _pmIsPdf(laF);
            var srcUrl;
            if (isPdf) {
                var laK = _pmPrevKey(laF);
                var pgs = _pmParsePages(vd.pages, _pmPages[laK] || 1);
                srcUrl = _pmPrev[laK + '#' + pgs[0]];   // 지금 보이는(한 쪽만 골랐을 때의) 그 쪽
                if (!srcUrl) { _toast('⚠️ ' + _t('아직 그려지지 않았습니다 — 잠시 후 다시 시도하세요.', 'Still rendering — try again shortly.'), 'error'); return; }
            } else {
                // ⚠️ 캔버스로 읽으려면 브라우저 캐시의 옛 그림이 아니라 지금 파일이어야 한다
                srcUrl = _attUrl(laF) + '&_cb=' + Date.now();
            }
            var img = new Image();
            // ⚠️⚠️ `crossOrigin` 을 `src` **전에** 안 주면 — 백엔드가 CORS 헤더를 이미 돌려주고
            //    있어도(전역 CORS) — 브라우저가 이 이미지를 "오염된" 것으로 표시해
            //    `canvas.toBlob()` 이 SecurityError 로 죽는다(앱과 백엔드가 다른 포트).
            img.crossOrigin = 'anonymous';
            var loaded = await new Promise(function (resolve) {
                img.onload = function () { resolve(true); };
                img.onerror = function () { resolve(false); };
                img.src = srcUrl;
            });
            if (!loaded) { _toast('⚠️ ' + _t('이미지를 불러오지 못했습니다.', 'Could not load the image.'), 'error'); return; }
            var sx = Math.round(sel.x0 * img.naturalWidth), sy = Math.round(sel.y0 * img.naturalHeight);
            var sw = Math.max(1, Math.round((sel.x1 - sel.x0) * img.naturalWidth));
            var sh = Math.max(1, Math.round((sel.y1 - sel.y0) * img.naturalHeight));
            var canvas = document.createElement('canvas');
            canvas.width = sw; canvas.height = sh;
            canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
            var blob = await new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
            if (!blob) { _toast('⚠️ ' + _t('자르기에 실패했습니다.', 'Crop failed.'), 'error'); return; }
            var folder = _attFolder(_ctx());
            var fname = _today() + '_' + _safe(id) + '_attach_' + scope + '_' + view + '_crop.png';
            var res = await window._dgUploadBlob(folder, fname, blob, { forceOverwrite: true });
            if (!res.ok) { _toast('⚠️ ' + _t('저장하지 못했습니다: ', 'Could not save: ') + (res.error || ''), 'error'); return; }
            vd.src = { name: res.name || fname, orig: (laF.orig || laF.name) || '', size: blob.size || 0,
                       type: 'image/png', at: new Date().toISOString(), folder: folder };
            vd.img = null; vd.folder = null; delete vd.pages;
            // 같은 (id,scope,view) 자리를 늘 같은 이름(`..._crop.png`)으로 덮어쓰므로 예전 미리보기는 버린다
            var pk = _pmPrevKey(vd.src);
            Object.keys(_pmPrev).forEach(function (k) { if (k === pk || k.indexOf(pk + '#') === 0) delete _pmPrev[k]; });
            delete _pmPages[pk]; delete _pmPdf[pk]; delete _pmPrevFail[pk];
            // 📍 잘린 범위 밖으로 나간 핀은 지운다(안쪽은 새 비율로 다시 맞춘다) — 핀에 딸린
            //    정확한 부착 지점(`m.pt`)도 같이 옮기되, 범위를 살짝 벗어나면 0~1 로 눌러 담는다
            //    (지점만 따로 지우면 "핀은 있는데 지점이 사라진" 어색한 상태가 된다).
            var marks = vd.marks || [];
            var kept = [], dropped = 0;
            marks.forEach(function (m) {
                if (m.x >= sel.x0 && m.x <= sel.x1 && m.y >= sel.y0 && m.y <= sel.y1) {
                    var nm = { labelIdx: m.labelIdx, x: (m.x - sel.x0) / (sel.x1 - sel.x0), y: (m.y - sel.y0) / (sel.y1 - sel.y0) };
                    if (m.wpx) nm.wpx = m.wpx;
                    if (m.pt) nm.pt = { x: Math.min(1, Math.max(0, (m.pt.x - sel.x0) / (sel.x1 - sel.x0))),
                                        y: Math.min(1, Math.max(0, (m.pt.y - sel.y0) / (sel.y1 - sel.y0))) };
                    kept.push(nm);
                } else dropped++;
            });
            vd.marks = kept;
            vd.size = null;   // 잘렸으니 가로세로 비율이 달라진다 — 기본 크기로
            window._docLabelAttachCropState = null;
            _markDirty();
            _toast('✅ ' + _t('잘라서 저장했습니다' + (dropped ? ' (표시 ' + dropped + '개는 범위 밖이라 지워졌습니다)' : '.'),
                              'Cropped and saved.'), 'success');
            window._docRender();
        } catch (e) {
            _toast('⚠️ ' + _t('자르기 중 오류가 났습니다: ', 'Crop failed: ') + (e && e.message || e), 'error');
        }
    };
    window._docLabelAttachArm = function (id, scope, view, labelIdx) {
        window._docLabelAttachPlacing = { id: id, scope: scope, view: view, labelIdx: labelIdx };
        window._docRender();
    };
    window._docLabelAttachDisarm = function () {
        window._docLabelAttachPlacing = null;
        window._docRender();
    };
    // 🎯 [2026-12-04, 사용자 요청(스크린샷) "이런 표시를 넣을수 있는 기능을 추가해줘 라벨 위치
    //    표시하기"] 핀(라벨 그림)은 읽기 좋은 빈 자리에 두고, **정확한 부착 지점**은 따로
    //    찍어 그 둘을 빨간 선으로 잇는다(실제 조립도면의 지시선과 같은 방식). 지점은 핀의
    //    `mark.pt = {x,y}` 하나뿐 — 핀 자체(`mark.x/y`)는 그대로 둔다.
    window._docLabelAttachPointPlacing = window._docLabelAttachPointPlacing || null;   // {id, scope, view, mi} | null
    window._docLabelAttachPointArm = function (id, scope, view, mi, ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        window._docLabelAttachPointPlacing = { id: id, scope: scope, view: view, mi: mi };
        window._docRender();
    };
    window._docLabelAttachPointDisarm = function () {
        window._docLabelAttachPointPlacing = null;
        window._docRender();
    };
    window._docLabelAttachPointDel = function (id, scope, view, mi) {
        var la = _docLabelAttachData(id, scope);
        var list = la.views[view].marks || [];
        if (!list[mi] || !list[mi].pt) return;
        delete list[mi].pt;
        _markDirty(); window._docRender();
    };
    // 🎯 [2026-12-04 2차, 사용자 요청 "타겟을 누르면 삭제/추가 할수 있는 기능으로 변경해줘"]
    //    핀의 🎯 하나로 추가·삭제를 겸한다 — 아직 지점이 없으면 찍기 모드로 무장하고,
    //    이미 있으면 바로 지운다(점을 직접 눌러 지우던 예전 방식은 없앴다 — 헷갈리지
    //    않게 "찍고 지우는 건 항상 이 🎯 하나로"가 규칙).
    window._docLabelAttachPointToggle = function (id, scope, view, mi, ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        var la = _docLabelAttachData(id, scope);
        var mk = (la.views[view].marks || [])[mi];
        if (mk && mk.pt) { window._docLabelAttachPointDel(id, scope, view, mi); return; }
        window._docLabelAttachPointArm(id, scope, view, mi, null);
    };
    window._docLabelAttachImgClick = function (ev, id, scope, view, pg) {
        var pp = window._docLabelAttachPointPlacing;
        if (pp && pp.id === id && pp.scope === scope && pp.view === view) {
            var rect2 = ev.target.getBoundingClientRect();
            var px = Math.min(1, Math.max(0, (ev.clientX - rect2.left) / rect2.width));
            var py = Math.min(1, Math.max(0, (ev.clientY - rect2.top) / rect2.height));
            var la2 = _docLabelAttachData(id, scope);
            var mk2 = (la2.views[view].marks || [])[pp.mi];
            if (mk2) { mk2.pt = { x: px, y: py }; _markDirty(); }
            window._docLabelAttachPointPlacing = null;
            window._docRender();
            return;
        }
        var p = window._docLabelAttachPlacing;
        if (!p || p.id !== id || p.scope !== scope || p.view !== view) return;   // 그냥 보는 중이면 클릭은 아무 일도 안 한다
        var rect = ev.target.getBoundingClientRect();
        var x = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
        var y = Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height));
        var la = _docLabelAttachData(id, scope);
        var mk = { labelIdx: p.labelIdx, x: x, y: y };
        if (pg && pg > 1) mk.p = pg;
        la.views[view].marks.push(mk);
        window._docLabelAttachPlacing = null;
        _markDirty(); window._docRender();
    };
    window._docLabelAttachMarkDel = function (id, scope, view, idx) {
        var la = _docLabelAttachData(id, scope);
        var list = la.views[view].marks || [];
        if (!list[idx]) return;
        if (!confirm(_t('이 표시를 지웁니다.', 'Delete this mark?'))) return;
        list.splice(idx, 1);
        _markDirty(); window._docRender();
    };
    // 🔍 [2026-12-04, 사용자 요청 "그 라벨의 디테일을 볼수 있도록 라벨 클릭하면 모달 띄워주면
    //    좋겠음"] 핀의 그림을 누르면 그 라벨의 "라벨 도안" 편집기(`_docLabelArtModalOpen`)를
    //    그대로 연다 — `idx` 는 이미 `labelItems` 안의 자리(`m.labelIdx`)라 그 함수가 바로
    //    받는 인자와 같다.
    window._docLabelAttachJustMoved = false;
    window._docLabelAttachMarkImgClick = function (ev, id, idx) {
        if (window._docLabelAttachJustMoved) { window._docLabelAttachJustMoved = false; return; }
        if (ev && ev.stopPropagation) ev.stopPropagation();
        window._docLabelArtModalOpen(id, idx);
    };
    // 🖱️ 끌기 — QR·바코드와 같은 "몸통 전체가 손잡이" 방식(크기조절 손잡이·✕ 위를 누른 건
    //    그쪽이 먼저 처리).
    // ⚠️ [2026-11-19, 사용자 요청] "도면에 라벨 위치를 변경하면 '위치를 변경하시겠습니까?'
    //    물어봐줘 — 너무 쉽게 이동되면 나중에 실수로 위치 이동되어 저장될 수 있을 것 같음" —
    //    끄는 동안엔 그대로 눈으로 보여주되(기존과 동일), **놓을 때** 한 번 확인창을 띄운다.
    //    취소하면 원래 자리(끌기 시작 전 x/y)로 데이터·화면 둘 다 되돌리고 저장하지 않는다.
    window._docLabelAttachMarkDragWire = function (wrap, img, id, scope, view, idx) {
        var moved = false, origX, origY;
        // 🧵 [2026-12-04, 사용자 신고 "라벨 위치 이동하면 선이 따라 와야 하는데"] 정확한 부착
        //    지점으로 잇는 지시선은 `m.x/m.y`(핀)→`m.pt`(지점) 두 끝점을 잇는데, 핀을 끄는
        //    동안 지금까지 끝점(x1,y1)을 안 고쳐서 선은 그대로 두고 핀만 움직이는 것처럼
        //    보였다 — `_docLabelAttachPointDragWire`(지점 쪽 끝 고치기)와 같은 식으로 이
        //    끝점도 같이 고친다(전체를 다시 그리지 않아 끄는 손맛이 끊기지 않는다).
        var _lineEl = function () {
            var svg = wrap.parentElement && wrap.parentElement.querySelector('svg');
            return svg && svg.querySelector('[data-attach-line-idx="' + idx + '"]');
        };
        var onMove = function (ev) {
            moved = true;
            var r = img.getBoundingClientRect();
            var x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
            var y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
            wrap.style.left = (x * 100) + '%'; wrap.style.top = (y * 100) + '%';
            var la = _docLabelAttachData(id, scope);
            var list = la.views[view].marks || [];
            if (list[idx]) { list[idx].x = x; list[idx].y = y; }
            var line = _lineEl();
            if (line) { line.setAttribute('x1', x * 100); line.setAttribute('y1', y * 100); }
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (!moved) return;
            // 🔍🖱️ [2026-12-04] 핀 그림을 눌러 라벨 상세 모달을 바로 여는 클릭(아래
            //    `_docLabelAttachMarkImgClick`)이 **이 드래그 끝의 클릭과 같은 클릭**이다 —
            //    옮긴 직후(확인/취소 묻는 중에도) 모달이 따라 뜨지 않게 그 클릭 한 번을 삼킨다.
            window._docLabelAttachJustMoved = true;
            // ⚠️ 마우스를 놓은 자리가 그 핀 그림 밖이면 click 이 안 떠 이 깃발을 아무도 안 끈다
            //    — 다음 틱에 한 번 더 꺼서 보증한다(마퀴 선택과 같은 안전장치).
            setTimeout(function () { window._docLabelAttachJustMoved = false; }, 0);
            var la = _docLabelAttachData(id, scope);
            var list = la.views[view].marks || [];
            var it = list[idx];
            if (!it) return;
            if (confirm(_t('위치를 변경하시겠습니까?', 'Change the position?'))) {
                _markDirty();
            } else {
                it.x = origX; it.y = origY;
                wrap.style.left = (origX * 100) + '%'; wrap.style.top = (origY * 100) + '%';
                var line2 = _lineEl();
                if (line2) { line2.setAttribute('x1', origX * 100); line2.setAttribute('y1', origY * 100); }
            }
        };
        wrap.onmousedown = function (ev) {
            if (ev.target && ev.target.closest && ev.target.closest('a, [data-attach-mark-resize]')) return;
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            var la0 = _docLabelAttachData(id, scope);
            var it0 = (la0.views[view].marks || [])[idx];
            origX = it0 ? it0.x : 0; origY = it0 ? it0.y : 0;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 📏 [2026-11-13, 사용자 요청] "가져온 라벨 크기를 조정해서 안착해야 하니 크기 조절 기능
    //    넣어주세요" — 도안 이미지를 끌어서 너비만 조절(세로는 원본 비율대로 자동, 라벨은
    //    원래 비율을 유지해야 알아볼 수 있다). 번호 원 대체(artFile 없음)일 땐 크기조절이
    //    의미 없어 손잡이를 안 둔다.
    window._docLabelAttachMarkResizeWire = function (handle, wrap, id, scope, view, idx) {
        var startX, startW, zoom = 1, moved = false;
        var onMove = function (ev) {
            moved = true;
            var w = Math.max(24, Math.min(400, startW + (ev.clientX - startX) / zoom));
            var img2 = wrap.querySelector('img');
            if (img2) img2.style.width = w + 'px';
            var la = _docLabelAttachData(id, scope);
            var list = la.views[view].marks || [];
            if (list[idx]) list[idx].wpx = Math.round(w);
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) _markDirty();
        };
        handle.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            startX = ev.clientX;
            var img2 = wrap.querySelector('img');
            startW = (img2 && img2.offsetWidth) || 80;
            zoom = (img2 && img2.offsetWidth && img2.getBoundingClientRect().width / img2.offsetWidth) || 1;   // 문서 확대(js/107)·종이 배율만큼 나눈다
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 🎯🎯 [2026-12-04 2차] 정확한 부착 지점 끌기 — 좌표는 핀이 아니라 **도면 전체** 기준
    //    (`img`, data-attach-img)이다. 끄는 동안은 그 지점의 wrap 과 이어진 `<line>` 끝점만
    //    직접 고친다(전체를 다시 그리면 끄는 손맛이 끊긴다). 지우기는 이제 핀의 🎯 로만
    //    하므로(`_docLabelAttachPointToggle`) 그냥 누르기(안 끌기)는 아무 일도 안 한다.
    window._docLabelAttachPointDragWire = function (wrap, img, id, scope, view, idx) {
        var moved = false, startClientX, startClientY;
        var onMove = function (ev) {
            if (!moved && Math.abs(ev.clientX - startClientX) < 3 && Math.abs(ev.clientY - startClientY) < 3) return;
            moved = true;
            var r = img.getBoundingClientRect();
            var x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
            var y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
            wrap.style.left = (x * 100) + '%'; wrap.style.top = (y * 100) + '%';
            var la = _docLabelAttachData(id, scope);
            var list = la.views[view].marks || [];
            if (list[idx] && list[idx].pt) { list[idx].pt.x = x; list[idx].pt.y = y; }
            var svg = wrap.parentElement && wrap.parentElement.querySelector('svg');
            var line = svg && svg.querySelector('[data-attach-line-idx="' + idx + '"]');
            if (line) { line.setAttribute('x2', x * 100); line.setAttribute('y2', y * 100); }
        };
        var onUp = function () {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (moved) _markDirty();
        };
        wrap.onmousedown = function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            moved = false;
            startClientX = ev.clientX; startClientY = ev.clientY;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        };
    };
    // 🖼️ [2026-11-13, 사용자 신고 "지금은 동그라미 숫자가 올라가고 있는데 잘못된 방향임"] —
    //    번호 원 대신 **그 라벨의 실제 도안 이미지**를 도면 위에 작게 올린다(어떤 라벨이
    //    거기 붙는지 그림으로 바로 보여야 한다는 지적). NO 는 구석 작은 배지로만 — 표의
    //    NO 열과 맞춰 보는 용도. 도안이 아직 없는 라벨은(코드 미입력 등) 옛 번호 원으로 대신.
    //    🔵 [2차, 사용자 요청] "동그라미 번호 크기 통일해서 적당한 크기로" — 16px → 20px 고정
    //    (표 쪽 번호 원과 같은 이유로 "고정값 하나"가 항상 통일되게 유지하기 가장 쉽다).
    // 🔢 쪽 번호 버튼(1~5 + 전부) — 누를 때마다 그 쪽을 켜고 끈다. 사진 칸·부착 위치가 같이 쓴다.
    var _pageBtnsHtml = function (n, pages, toggleCall, allCall) {
        var quick = [['1', '1']];
        for (var q = 2; q <= Math.min(n, 5); q++) quick.push([String(q), String(q)]);
        quick.push([_t('전부', 'All'), '전부']);
        var sel = _pmParsePages(pages, n), all = sel.length === n, h = '';
        quick.forEach(function (qq) {
            var isAll = qq[1] === '전부', on = isAll ? all : sel.indexOf(+qq[1]) >= 0;
            h += '<button type="button" onclick="' + (isAll ? allCall : toggleCall(+qq[1])) + '"'
               + ' title="' + _esc(isAll ? _t('모든 쪽', 'All pages') : _t('누를 때마다 이 쪽을 켜고 끕니다(여러 쪽 고르기)', 'Toggle this page')) + '"'
               + ' style="' + (window._uiPillStyle ? window._uiPillStyle(on) : '') + '">' + _esc(qq[0]) + '</button>';
        });
        return h;
    };
    var _docLabelAttachMarkersHtml = function (marks, draggable, id, scope, view, litems, pg) {
        // 🎯🧵 [2026-12-04, 사용자 요청(스크린샷) "이런 표시를 넣을수 있는 기능을 추가해줘 라벨
        //    위치 표시하기"] 핀과 정확한 부착 지점(`m.pt`)을 잇는 지시선 — 두 점이 각각
        //    서로 다른 가로·세로 축척(%)이라 보통 CSS 로 바로 그으면 각도가 틀어진다. SVG
        //    `viewBox="0 0 100 100"` + `preserveAspectRatio="none"` 를 쓰면 가로축·세로축이
        //    각자 그 컨테이너의 실제 폭·높이에 맞게 따로 늘어나 핀의 `left:%`/`top:%` 와
        //    똑같은 셈법이 된다(그래서 좌표를 그대로 0~100 으로 넣으면 된다).
        var lineSvg = (marks || []).map(function (m, mi0) {
            if (pg && (m.p || 1) !== pg) return '';
            if (!m.pt) return '';
            // `data-attach-line-idx` 로 지점을 끄는 동안(`_docLabelAttachPointDragWire`) 이 선의
            // 끝점만 바로 찾아 고친다 — 전체를 다시 그리지 않는다(끄는 손맛이 끊기지 않게).
            // 🖊️ [2026-12-04 3차, 사용자 요청 "선 굵기는 더 굵었으면"] 0.35 → 0.9.
            return '<line data-attach-line-idx="' + mi0 + '" x1="' + (m.x * 100) + '" y1="' + (m.y * 100)
                + '" x2="' + (m.pt.x * 100) + '" y2="' + (m.pt.y * 100)
                + '" stroke="#e03131" stroke-width="0.9" vector-effect="non-scaling-stroke"></line>';
        }).join('');
        var out = lineSvg ? ('<svg style="position:absolute; left:0; top:0; width:100%; height:100%; pointer-events:none; z-index:0;"'
            + ' viewBox="0 0 100 100" preserveAspectRatio="none">' + lineSvg + '</svg>') : '';
        out += (marks || []).map(function (m, mi) {
            if (pg && (m.p || 1) !== pg) return '';
            var it = litems[m.labelIdx] || {};
            var itCode = String(it.code || '').trim();
            var title = (it.code || it.size || '-') + (it.position ? ' / ' + it.position : '');
            var artGroup = (window._docLabelArtGroups && itCode) ? (window._docLabelArtGroups[itCode] || []) : [];
            var pickedStillThere = it.artFile && artGroup.some(function (g) { return g.name === it.artFile; });
            var artFile = pickedStillThere ? it.artFile : ((window._docLabelArtIndex && itCode) ? window._docLabelArtIndex[itCode] : null);
            var wrapStyle = 'position:absolute; left:' + (m.x * 100) + '%; top:' + (m.y * 100) + '%; transform:translate(-50%,-50%);'
                + ' z-index:1;' + (draggable ? ' cursor:grab;' : '');
            // 🖼️📝 [2026-12-04, 사용자 요청 "도면에 라벨 도안만 이미지로 올라오는데 적어놓은
            //    내용도 같이 올라오면 좋겠음" + "라벨 클릭하면 모달 띄워주면"] 이 핀은 여태
            //    **원본 도안 파일 그대로**(`_docLabelArtSrc`)만 보여줘서 "라벨 도안" 편집기에서
            //    찍어 둔 표시(TXT)·마크·박스·QR/바코드가 하나도 안 보였다 — 표 썸네일(위
            //    `thumbSnap`)과 **같은 평평하게 구운 그림**(`_docLabelArtSnapshotPng`)을 쓰면
            //    같은 코드를 또 안 짜도 저절로 같이 보인다(굽기 전이면 원본 그림을 먼저
            //    보여주고 뒤에서 구워지면 다시 그린다 — 표 썸네일과 같은 과정).
            if (itCode && window._docLabelNotesCache[itCode] === undefined) {
                window._docLabelNotesLoad(itCode).then(function () { if (window._docRender) window._docRender(); });
            }
            var ovNotes = (itCode && window._docLabelNotesCache[itCode]) || [];
            var ovMarks = (itCode && window._docLabelMarksCache[itCode]) || [];
            var ovBoxes = (itCode && window._docLabelBoxesCache[itCode]) || [];
            var ovCodes = (itCode && window._docLabelCodesCache[itCode]) || [];
            var ovLines = (itCode && window._docLabelLinesCache[itCode]) || [];
            var hasOverlay = !!(ovNotes.length || ovMarks.length || ovBoxes.length || ovCodes.length || ovLines.length);
            var thumbSnap = hasOverlay ? window._docLabelThumbSnapCache[itCode] : undefined;
            if (hasOverlay && thumbSnap === undefined && window._docLabelThumbSnapEnsure) window._docLabelThumbSnapEnsure(itCode);
            var pinSrc = (artFile && hasOverlay && typeof thumbSnap === 'string') ? thumbSnap : (artFile ? _docLabelArtSrc(itCode, artFile) : '');
            // 🔍 [2026-12-04, 같은 요청 2차] "그 라벨의 디테일을 볼수 있도록 라벨 클릭하면
            //    모달 띄워주면 좋겠음" — 핀 그림을 누르면 이 라벨의 "라벨 도안" 편집기
            //    (`_docLabelArtModalOpen`)를 그대로 연다. 끌어서 위치를 옮긴 그 클릭은
            //    (위 `_docLabelAttachMarkDragWire`의 `_docLabelAttachJustMoved`) 건너뛴다.
            var inner = artFile
                ? '<img src="' + _esc(pinSrc) + '" draggable="false" ondragstart="return false;"'
                  + ' onclick="window._docLabelAttachMarkImgClick(event,\'' + _esc(id) + '\',' + m.labelIdx + ');return false;"'
                  + ' style="display:block; width:' + (m.wpx || 80) + 'px; height:auto; border:1px solid #495057; border-radius:2px;'
                  + ' background:#fff; box-shadow:0 1px 4px rgba(0,0,0,.35); cursor:pointer;">'
                  + (hasOverlay && thumbSnap === 'pending' ? '<span style="position:absolute; left:1px; top:1px; font-size:9px; color:#868e96;'
                    + ' background:rgba(255,255,255,.85); padding:0 3px; border-radius:2px;">' + _esc(_t('그리는 중…', 'rendering…')) + '</span>' : '')
                : '<span style="display:flex; width:20px; height:20px; border-radius:50%; background:#e03131; color:#fff;'
                  + ' font-weight:bold; align-items:center; justify-content:center; font-size:11px; box-shadow:0 0 0 2px #fff;">'
                  + (m.labelIdx + 1) + '</span>';
            return '<span data-attach-mark-wrap data-attach-mark-idx="' + mi + '" title="' + _esc(title) + '" style="' + wrapStyle + '">'
                + inner
                // 도안 이미지일 때만 구석에 NO 배지(위 표의 NO 열과 맞춰 보는 용도) — 번호 원
                // 대체(artFile 없음)일 땐 그 원 자체가 이미 번호라 또 달면 중복이다.
                + (artFile ? '<span style="position:absolute; left:-7px; top:-7px; width:20px; height:20px; line-height:20px;'
                  + ' text-align:center; background:#1971c2; color:#fff; border-radius:50%; font-size:11px; font-weight:bold;'
                  + ' box-shadow:0 0 0 1px #fff;">' + (m.labelIdx + 1) + '</span>' : '')
                // 🧹 [2026-11-19, 사용자 요청] "여기도" — 다른 크기조절 손잡이와 같은 방식으로
                //    보이는 사각형만 없앤다(끌 수 있는 영역은 투명하게 그대로).
                + (draggable && artFile ? '<span class="doc-noprint" data-attach-mark-resize title="' + _esc(_t('끌어서 크기 조절', 'drag to resize')) + '"'
                  + ' style="position:absolute; right:-7px; bottom:-7px; width:14px; height:14px;'
                  + ' background:transparent; cursor:nwse-resize; z-index:2; pointer-events:auto;"></span>' : '')
                + (draggable ? '<a class="doc-noprint" href="#" onclick="window._docLabelAttachMarkDel(\'' + _esc(id) + '\',\'' + _esc(scope) + '\',\'' + _esc(view) + '\',' + mi + ');return false;"'
                  + ' style="position:absolute; right:-7px; top:-7px; width:20px; height:20px; line-height:20px; text-align:center;'
                  + ' background:#b1432f; color:#fff; border-radius:50%; font-size:11px; font-weight:bold; text-decoration:none;'
                  + ' box-shadow:0 0 0 1px #fff; pointer-events:auto; z-index:2;">✕</a>' : '')
                // 🎯🎯 [2026-12-04 2차, 사용자 요청 "타겟을 누르면 삭제/추가 할수 있는 기능으로
                //    변경해줘"] 🎯 하나로 추가·삭제를 겸한다 — 지점이 없으면 찍기모드로
                //    무장, 있으면 `_docLabelAttachPointToggle` 이 바로 지운다.
                + (draggable && artFile ? '<a class="doc-noprint" href="#" onclick="window._docLabelAttachPointToggle(\'' + _esc(id) + '\',\'' + _esc(scope) + '\',\'' + _esc(view) + '\',' + mi + ',event);return false;"'
                  + ' title="' + _esc(m.pt ? _t('정확한 부착 지점 지우기', 'Remove the exact attach point')
                                            : _t('정확한 부착 지점 찍기', 'Mark the exact attach point')) + '"'
                  + ' style="position:absolute; left:-7px; bottom:-7px; width:16px; height:16px; line-height:16px; text-align:center;'
                  + ' background:#495057; color:#fff; border-radius:50%; font-size:10px; text-decoration:none;'
                  + ' box-shadow:0 0 0 1px #fff; pointer-events:auto; z-index:2;">🎯</a>' : '')
                + '</span>'
                // 🔵 [2026-12-04 3차, 사용자 요청 "빨간 점 말고 파란 번호가 좋겠어" / "크기는
                //    줄이지말아줘"] 핀과 같은 파란 번호 배지로 — 빨간 점+✕ 는 없앴다. 크기는
                //    처음 그대로(16px) 유지, 지우기는 이제 🎯 로만(점 자체 클릭 삭제는 없앰).
                //    지정된 지점 자체는 핀 wrap **밖**(형제)에 둔다 — 핀은 보기 좋은 자리에,
                //    지점은 실제 위치에 따로 있어서 좌표계가 다르다.
                + (m.pt ? ('<span data-attach-point-wrap data-attach-point-idx="' + mi + '"'
                    + ' title="' + _esc(_t('정확한 부착 지점 — 끌어서 옮기기', 'Exact attach point — drag to move')) + '"'
                    + ' style="position:absolute; left:' + (m.pt.x * 100) + '%; top:' + (m.pt.y * 100) + '%; transform:translate(-50%,-50%);'
                    + ' width:16px; height:16px; border-radius:50%; background:#1971c2; color:#fff; font-size:10px; font-weight:bold;'
                    + ' display:flex; align-items:center; justify-content:center; box-shadow:0 0 0 2px #fff; z-index:3;'
                    + (draggable ? ' cursor:grab;' : '') + '">' + (m.labelIdx + 1) + '</span>') : '');
        }).join('');
        return out;
    };

    // ── 🔬 광학 측정 이력 (Gamma 리포트 zip, 바코드별) ────────────────────
    //  2026-11-12 요청 — 샘플 광학 측정 이력을 Gamma tuning 로그로 남긴다. Final_Report.txt 는
    //  완전 고정 포맷이라 **AI 없이** 백엔드 정규식 파서(`/doc/parse-optical-zip`)로 구조화한다
    //  (실측 16개 샘플 전부 같은 라벨·같은 표 모양). Log_File.txt(원시 보정 로그)는 파싱하지
    //  않고 증적으로만 같이 보관한다. ⚠️ 미리보기 승인 전엔 저장하지 않는다(이 앱의 모든
    //  가져오기와 같은 규칙) · ⚠️ NAS 업로드는 **기존 `_dgUploadBlob`(/doc/put) 재사용** —
    //  쓰기 경로를 두 벌로 만들지 않는다.
    // 🔁 [2026-12-07 사용자 요청 "광측정 결과 리뉴얼"] TXT 를 **하나씩 또는 여러 개** 골라도, zip 으로 골라도 같은 길.
    //    · TXT 는 브라우저에서 바로 읽는다(Gamma 장비 파일은 UTF-16 — BOM 이 없을 때도 있어 NUL 바이트로 본다).
    //    · zip 은 백엔드(`/doc/parse-optical-zip`)가 풀어 원문(reportText)을 돌려주고, **해석은 아래 한 함수**
    //      (`_gammaParseReport`)가 한다 — TXT·zip 이 같은 해석을 거쳐야 같은 파일이 다른 값이 되지 않는다.
    //    · 리포트에서 읽는 것: 보정 결과 표의 **맨 끝 줄(Index 255)** R/G/B LUT·X/Y/Lv, PWM(=Dimming),
    //      ColorGamut 의 R/G/B 삼원색 좌표·%NTSC, PQ 판정. 9포인트 균일도는 리포트에 **없다**(사람이 적는다).
    var OPT_FILE_RE = /^(.*?)_(Final_Report|Log_File)\.txt$/i;
    var _optDecode = function (buf) {
        var u8 = new Uint8Array(buf), enc = 'utf-8';
        if (u8.length >= 2 && u8[0] === 0xFF && u8[1] === 0xFE) enc = 'utf-16le';
        else if (u8.length >= 2 && u8[0] === 0xFE && u8[1] === 0xFF) enc = 'utf-16be';
        else {
            var nul = 0, n = Math.min(u8.length, 400);
            for (var i = 1; i < n; i += 2) if (u8[i] === 0) nul++;
            if (n && nul > n / 4) enc = 'utf-16le';
        }
        try { return new TextDecoder(enc).decode(u8); } catch (e) { return new TextDecoder('utf-8').decode(u8); }
    };
    /** Final_Report.txt 글 → 구조화(AI 없음). 모르는 모양이면 null — 빈 값을 섞어 조용한 오답을 만들지 않는다. */
    window._gammaParseReport = function (text, fallbackBarcode) {
        text = String(text || '');
        var g = function (re) { return re.exec(text); };
        var model = g(/MODEL NAME\s*::\s*(.+)/), bc = g(/BARCODE NUM\s*::\s*(\S+)/);
        if (!model && !bc) return null;
        var st = g(/Start Time\s*::\s*([0-9.]+\s+[0-9:]+)/), en = g(/End Time\s*::\s*([0-9.]+\s+[0-9:]+)/);
        var tg = g(/Target Color Coordinates[\s\S]*?X\s*:\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)[\s\S]*?Y\s*:\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)/);
        var nat = g(/Measured Panel Native Color Coordinates[\s\S]*?X\s*:\s*([0-9.]+)\s*\n[\s\S]*?Y\s*:\s*([0-9.]+)/);
        var lum = g(/Max PWM LV\s*:\s*([0-9.]+)[\s\S]*?Default PWM LV\s*:\s*([0-9.]+)/);
        var pwm = g(/(?:^|\n)\s*PWM\s*=\s*([0-9.]+)/);
        // 보정 결과 표 — 'Calibratoin  Result'(장비 오타 그대로) 아래, ColorGamut 위. 가장 큰 Index 줄 하나.
        var calib = (text.split(/Calibra\w*\s+Result/i)[1] || '').split(/ColorGamut/i)[0];
        var lut = null;
        (calib.match(/^\s*\|\s*\d+\s*\|.*$/gm) || []).forEach(function (line) {
            var c = line.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
            if (c.length < 7) return;
            var idx = parseInt(c[0], 10);
            if (!lut || idx >= lut.idx) lut = { idx: idx, r: c[1], g: c[2], b: c[3], x: c[4], y: c[5], lv: c[6] };
        });
        var gm = g(/ColorGamut[\s\S]*?X\s*:\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)[\s\S]*?Y\s*:\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)/);
        var gp = g(/Color Gamut\s*\(%NTSC\)\s*::\s*([0-9.]+)\s*%/);
        var pqT = 0, pqP = 0;
        if (text.indexOf('LNW PQ Check') >= 0) {
            var res = text.split('LNW PQ Check')[1].match(/\|\s*(PASS|FAIL)\s*$/gm) || [];
            pqT = res.length; pqP = res.filter(function (r) { return /PASS/.test(r); }).length;
        }
        var trim = function (m, i) { return m ? String(m[i]).replace(/\s+/g, ' ').trim() : ''; };
        return {
            barcode: bc ? bc[1] : (fallbackBarcode || ''), model: trim(model, 1),
            startTime: trim(st, 1), endTime: trim(en, 1),
            targetX: tg ? { min: tg[1], typ: tg[2], max: tg[3] } : null,
            targetY: tg ? { min: tg[4], typ: tg[5], max: tg[6] } : null,
            nativeX: nat ? nat[1] : '', nativeY: nat ? nat[2] : '',
            maxPwmLv: lum ? lum[1] : '', defaultPwmLv: lum ? lum[2] : '',
            dimming: pwm ? pwm[1] : '',
            lutR: lut ? lut.r : '', lutG: lut ? lut.g : '', lutB: lut ? lut.b : '',
            x: lut ? lut.x : '', y: lut ? lut.y : '', lv: lut ? lut.lv : '',
            primaries: gm ? { Rx: gm[1], Gx: gm[2], Bx: gm[3], Ry: gm[4], Gy: gm[5], By: gm[6] } : null,
            gamutPct: gp ? gp[1] : '',
            pqTotal: pqT, pqPass: pqP, pqFail: pqT - pqP
        };
    };
    window._docOpticalPick = function (formId) {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.multiple = true; inp.accept = '.txt,.zip';
        inp.onchange = function () { if (inp.files && inp.files.length) window._docOpticalImportFiles(formId, Array.prototype.slice.call(inp.files)); };
        inp.click();
    };
    // 옛 입구(zip 하나) — 이름 그대로 둔다
    window._docOpticalImport = function (formId, file) { return window._docOpticalImportFiles(formId, [file]); };
    window._docOpticalImportFiles = async function (formId, files) {
        var zips = files.filter(function (f) { return /\.zip$/i.test(f.name); });
        var txts = files.filter(function (f) { return /\.txt$/i.test(f.name); });
        var skipped = files.length - zips.length - txts.length;
        var items = [], warnings = [];
        // ① TXT — 바코드 접두어로 Final_Report·Log_File 짝을 맞춘다
        var groups = {};
        for (var i = 0; i < txts.length; i++) {
            var f = txts[i], m = OPT_FILE_RE.exec(f.name), text = _optDecode(await f.arrayBuffer());
            var prefix = m ? m[1] : f.name.replace(/\.txt$/i, '');
            var kind = m ? (/final/i.test(m[2]) ? 'report' : 'log') : (/MODEL NAME\s*::/.test(text) ? 'report' : 'log');
            var gq = groups[prefix] = groups[prefix] || {};
            gq[kind] = { name: f.name, text: text };
        }
        Object.keys(groups).sort().forEach(function (pf) {
            var gq = groups[pf];
            if (!gq.report) { warnings.push(pf + ': ' + _t('Final_Report.txt 가 없습니다', 'no Final_Report.txt')); return; }
            var p = window._gammaParseReport(gq.report.text, pf);
            if (!p) { warnings.push(gq.report.name + ': ' + _t('알려진 리포트 모양이 아닙니다', 'unknown format')); return; }
            p.reportFileName = gq.report.name; p.reportText = gq.report.text;
            p.logFileName = gq.log ? gq.log.name : ''; p.logText = gq.log ? gq.log.text : '';
            items.push(p);
        });
        // ② zip — 백엔드가 풀고, 해석은 같은 함수로
        for (var z = 0; z < zips.length; z++) {
            _toast('⏳ ' + _esc(zips[z].name) + ' ' + _t('zip 을 열어 읽는 중…', 'reading zip…'), 'info');
            var fd = new FormData(); fd.append('file', zips[z], zips[z].name);
            var body = null;
            try {
                var res = await fetch(BACKEND + '/doc/parse-optical-zip', { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) });
                body = await res.json();
            } catch (e) { warnings.push(zips[z].name + ': ' + (e.message || e)); continue; }
            if (!body || !body.ok) { warnings.push(zips[z].name + ': ' + ((body && body.error) || '?')); continue; }
            (body.items || []).forEach(function (it) {
                var p = window._gammaParseReport(it.reportText, it.barcode) || it;
                p.reportFileName = it.reportFileName; p.reportText = it.reportText;
                p.logFileName = it.logFileName; p.logText = it.logText;
                items.push(p);
            });
            (body.warnings || []).forEach(function (w) { warnings.push(w); });
        }
        if (skipped) warnings.push(skipped + _t('개 파일은 TXT·zip 이 아니라 건너뜀', ' non-TXT/zip file(s) skipped'));
        if (!items.length) {
            _toast('⚠️ ' + _t('읽을 수 있는 Final_Report 가 없습니다. ', 'No readable Final_Report. ') + warnings.slice(0, 3).join(' · '), 'error');
            return;
        }
        // 같은 바코드가 TXT·zip 양쪽에 있으면 한 번만
        var seen = {};
        items = items.filter(function (it) { if (seen[it.barcode]) return false; seen[it.barcode] = 1; return true; });
        window._docOpticalPending = { formId: formId, items: items, picked: items.map(function () { return true; }) };
        if (warnings.length) _toast('ℹ️ ' + warnings.length + _t('건은 건너뛰었습니다: ', ' skipped: ') + warnings.slice(0, 2).join(' · '), 'info');
        _docOpticalPreview();
    };
    var _docOpticalPreview = function () {
        var p = window._docOpticalPending; if (!p) return;
        var existing = {};
        (_docData(p.formId).opticalLogs || []).forEach(function (it) { existing[it.barcode] = true; });
        var ov = document.getElementById('docopt-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'docopt-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
            ov.innerHTML = '<div id="docopt-box" style="pointer-events:all; position:fixed; left:50%; top:8%;'
                + ' transform:translateX(-50%); width:min(760px,94vw); max-height:82vh; display:flex; flex-direction:column;'
                + ' background:#fff; border:1px solid #a3d9e0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18);'
                + ' overflow:hidden;">'
                + '<div id="docopt-head" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
                + ' padding:9px 12px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d;'
                + ' font-weight:bold; font-size:13px; cursor:grab;"><span id="docopt-title"></span>'
                + '<button onclick="window._docOpticalCancel()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
                + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
                + '<div id="docopt-body" style="flex:1; min-height:0; overflow-y:auto; padding:10px 12px;"></div>'
                + '<div style="flex-shrink:0; display:flex; justify-content:flex-end; gap:6px; padding:9px 12px; border-top:1px solid #e9ecef;">'
                + '<button onclick="window._docOpticalCancel()" style="padding:6px 12px; background:#f1f3f5; color:#555;'
                + ' border:1px solid #dee2e6; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;">'
                + _esc(_t('취소', 'Cancel')) + '</button>'
                + '<button id="docopt-apply-btn" onclick="window._docOpticalApply()" style="padding:6px 12px; background:#e6f6ea; color:#1f7a3d;'
                + ' border:1px solid #a8dab8; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;">✅ '
                + _esc(_t('선택한 항목 가져오기', 'Import selected')) + '</button></div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('docopt-box', 'docopt-head'); } catch (e) { /* 〃 */ } }
            if (window._bindClickToFront) { try { window._bindClickToFront('docopt-overlay'); } catch (e) { /* 〃 */ } }
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) { try { window.bringModalToFront('docopt-overlay'); } catch (e) { /* 〃 */ } }
        document.getElementById('docopt-title').textContent =
            '📥 ' + _t('광학 측정 이력 가져오기 — ', 'Import optical history — ') + p.items.length + _t('건', ' item(s)');
        var rows = p.items.map(function (it, i) {
            var dup = !!existing[it.barcode];
            var pqOk = it.pqFail === 0;
            return '<tr' + (dup ? ' style="opacity:.55;"' : '') + '>'
                + '<td style="text-align:center;"><input type="checkbox" ' + (p.picked[i] && !dup ? 'checked' : '')
                + (dup ? ' disabled' : '') + ' onchange="window._docOpticalTogglePick(' + i + ',this.checked)"></td>'
                + '<td>' + _esc(it.barcode) + (dup ? ' <span style="font-size:10px; color:#b1432f;">('
                  + _esc(_t('이미 있음', 'already have')) + ')</span>' : '') + '</td>'
                + '<td style="font-size:11px;">' + _esc(it.startTime) + '</td>'
                + '<td>' + _esc([it.lutR, it.lutG, it.lutB].join(' / ')) + '</td>'
                + '<td>' + _esc(it.dimming) + '</td>'
                + '<td>' + _esc(it.x) + ' / ' + _esc(it.y) + ' / ' + _esc(it.lv) + '</td>'
                + '<td>' + _esc(it.gamutPct) + '%</td>'
                + '<td style="color:' + (pqOk ? '#1f7a3d' : '#b1432f') + '; font-weight:bold;">'
                + (pqOk ? 'PASS' : it.pqFail + '/' + it.pqTotal + ' FAIL') + '</td></tr>';
        }).join('');
        document.getElementById('docopt-body').innerHTML =
            '<div style="font-size:11.5px; color:#868e96; margin-bottom:8px;">'
            + _esc(_t('이미 있는 바코드는 다시 가져오지 않습니다(회색, 선택 불가). 값은 보정 결과 표의 Index 255 줄·PWM·ColorGamut 에서 읽습니다. Log_File.txt 는 원본 증적으로 같이 보관됩니다.',
                      'Already-imported barcodes are skipped.')) + '</div>'
            + '<table class="doc-t"><tr><th style="width:30px;"></th><th>' + _esc(_t('바코드', 'Barcode')) + '</th>'
            + '<th>' + _esc(_t('측정일시', 'Measured')) + '</th><th>R / G / B</th><th>Dimming</th><th>X / Y / Lv</th><th>Gamut</th><th>PQ</th></tr>'
            + rows + '</table>';
    };
    window._docOpticalTogglePick = function (i, v) {
        if (window._docOpticalPending) window._docOpticalPending.picked[i] = v;
    };
    window._docOpticalCancel = function () {
        window._docOpticalPending = null;
        var ov = document.getElementById('docopt-overlay');
        if (ov) ov.style.display = 'none';
    };
    window._docOpticalApply = async function () {
        var p = window._docOpticalPending; if (!p) return;
        var d = _docData(p.formId);
        d.opticalLogs = d.opticalLogs || [];
        var existing = {};
        d.opticalLogs.forEach(function (it) { existing[it.barcode] = true; });
        var picked = p.items.filter(function (it, i) { return p.picked[i] && !existing[it.barcode]; });
        if (!picked.length) { window._docOpticalCancel(); return; }
        var btn = document.getElementById('docopt-apply-btn');
        if (btn) { btn.disabled = true; btn.textContent = _t('올리는 중…', 'uploading…'); }
        var ctx = _ctx(), folder = _attFolder(ctx, _formById(p.formId));
        var roundSafe = String(window._docState.round || '').replace(/[\\/:*?"<>|]/g, '-');

        // ── 올릴 파일 목록(바코드별 report+log)을 먼저 만든다 ──────────────────
        var uploads = []; // { pIdx, kind:'report'|'log', name, blob }
        picked.forEach(function (it, pIdx) {
            var reportName = roundSafe + '_' + (it.reportFileName || (it.barcode + '_Final_Report.txt'));
            uploads.push({ pIdx: pIdx, kind: 'report', name: reportName, blob: new Blob([it.reportText || ''], { type: 'text/plain' }) });
            if (it.logFileName) {
                var logName = roundSafe + '_' + it.logFileName;
                uploads.push({ pIdx: pIdx, kind: 'log', name: logName, blob: new Blob([it.logText || ''], { type: 'text/plain' }) });
            }
        });
        // ── NAS 에 올린다 — 확인창(confirm) 없이 끝까지 간다 ──────────────────────────
        //    (2026-12-07 사용자 신고 "TXT 여러 개 올리면 올리는 중으로 멈춤": 같은 이름이 이미 있으면
        //     끝에 '전부 덮어쓸까요?' confirm 을 띄웠고, 거기서 화면이 멈춰 보였다.)
        //    · 같은 이름·같은 크기 = 같은 측정 리포트 → 다시 올리지 않고 그 파일을 쓴다
        //    · 같은 이름인데 크기가 다르면(재측정) 덮어쓰지 않고 `_2`·`_3` 을 붙여 따로 올린다(팀 공유라 지우지 않는다)
        var up1 = {}; // key = pIdx+'|'+kind → {ok,name}
        var have = {}; // 폴더에 이미 있는 파일 이름 → 크기 (한 번만 묻는다)
        try {
            var lr = await fetch(BACKEND + '/doc/list?folder=' + encodeURIComponent(folder), { signal: AbortSignal.timeout(20000) });
            var lj = await lr.json();
            (lj.files || []).forEach(function (fl) { have[fl.name] = fl.size; });
        } catch (e) { /* 목록을 못 받으면 올리기 결과(409)로 판단한다 */ }
        var failed = [], reused = 0;
        try {
            for (var u = 0; u < uploads.length; u++) {
                var upl = uploads[u];
                if (btn) btn.textContent = _t('올리는 중… ', 'uploading… ') + (u + 1) + '/' + uploads.length;
                var nm = upl.name;
                if (Object.prototype.hasOwnProperty.call(have, nm)) {
                    if (have[nm] === upl.blob.size) { up1[upl.pIdx + '|' + upl.kind] = { ok: true, name: nm }; reused++; continue; }
                    var dot = nm.lastIndexOf('.'), base = dot > 0 ? nm.slice(0, dot) : nm, ext = dot > 0 ? nm.slice(dot) : '';
                    for (var k = 2; Object.prototype.hasOwnProperty.call(have, nm); k++) nm = base + '_' + k + ext;
                }
                var r = await window._dgUploadBlob(folder, nm, upl.blob, { forceOverwrite: false });
                if (r.ok) { up1[upl.pIdx + '|' + upl.kind] = r; have[r.name || nm] = upl.blob.size; }
                else if (r.exists) { up1[upl.pIdx + '|' + upl.kind] = { ok: true, name: nm }; reused++; }
                else failed.push(nm + ' — ' + (r.error || '?'));
            }
        } catch (e) {
            failed.push(String(e && e.message || e));
        }

        var okCount = 0;
        for (var i = 0; i < picked.length; i++) {
            var it = picked[i];
            var files = [];
            var rr = up1[i + '|report'];
            if (rr && rr.ok) files.push({ name: rr.name, folder: folder, kind: 'report' });
            var rl = up1[i + '|log'];
            if (rl && rl.ok) files.push({ name: rl.name, folder: folder, kind: 'log' });
            d.opticalLogs.push({
                src: 'auto',
                barcode: it.barcode, model: it.model, startTime: it.startTime, endTime: it.endTime,
                targetX: it.targetX, targetY: it.targetY, nativeX: it.nativeX, nativeY: it.nativeY,
                maxPwmLv: it.maxPwmLv, defaultPwmLv: it.defaultPwmLv, gamutPct: it.gamutPct,
                pqTotal: it.pqTotal, pqPass: it.pqPass, pqFail: it.pqFail, pqManual: '',
                // 🔬 리포트의 Index 255 줄·PWM·삼원색 — 9포인트 균일도는 리포트에 없다(사람이 적는다).
                lutR: it.lutR || '', lutG: it.lutG || '', lutB: it.lutB || '', dimming: it.dimming || '',
                x: it.x || '', y: it.y || '', lv: it.lv || '',
                grade: '', remark: '', category: '', aging: '', label: '',
                points: ['', '', '', '', '', '', '', '', ''], pointsX: [], pointsY: [],
                primaries: it.primaries || { Rx: '', Ry: '', Gx: '', Gy: '', Bx: '', By: '' },
                files: files, importedAt: new Date().toISOString()
            });
            okCount++;
        }
        _markDirty();
        window._docOpticalCancel();
        _toast('✅ ' + okCount + _t('건을 가져왔습니다.', ' item(s) imported.')
            + (reused ? ' ' + _t('(NAS 에 이미 있던 같은 파일 ' + reused + '개는 그대로 연결)', '(' + reused + ' existing file(s) linked)') : ''), 'success');
        if (failed.length) _toast('⚠️ ' + _t('NAS 에 못 올린 파일 ' + failed.length + '개 — 값은 가져왔고 원본 파일 연결만 빠졌습니다: ',
            failed.length + ' file(s) not uploaded: ') + failed.slice(0, 2).join(' · '), 'warning');
        window._docRender();
    };
    window._docOpticalRemove = function (formId, idx) {
        var d = _docData(formId);
        var list = d.opticalLogs || [];
        if (idx < 0 || idx >= list.length) return;
        // ⚠️ NAS 파일은 지우지 않는다 — 다른 첨부와 같은 규칙(팀 공유라 되돌릴 수 없다).
        if (!confirm(_t('이 측정 이력을 지웁니다(NAS 원본 파일은 그대로 둡니다):\n\n' + list[idx].barcode,
                        'Remove this record?'))) return;
        list.splice(idx, 1);
        _markDirty(); window._docRender();
    };
    window._docOpticalToggleAll = function () {
        window._docState.opticalAllRounds = !window._docState.opticalAllRounds;
        window._docRender();
    };

    // ── 🔬🔬 [2026-11-12 2차] 손으로 재는 9포인트 균일도 + R/G/B 색재현율 ───────
    //  사용자 확인: 9포인트 Lv(1~9, 3x3)·R/G/B 삼원색 좌표는 **장비 로그가 없어 직접 입력**해야
    //  한다. 공식은 실제 예시 표를 역산해 맞춘 것 — 첨부(RGB 수동조절 시뮬레이터)의 "NTSC" 프리셋
  //  숫자는 **그대로 쓰면 95%가 아니라 125%대가 나와 안 맞았고**, 국제 표준 NTSC(1953)
    //  삼원색(R 0.67,0.33 / G 0.21,0.71 / B 0.14,0.08)을 써야 실제 표(95%)와 맞았다(사용자 승인).
    //  ⚠️ "PQ"(26포인트 감마/컬러트래킹)와는 **다른 개념** — zip 없이 9포인트만 적은 행은 26포인트
    //  원본이 없어 진짜 PQ를 계산할 수 없으므로, 그 행은 PQ 를 **비워 두고 사람이 직접 입력**한다
    //  (사용자 결정 — Uniformity/Gamut 기준 충족으로 자동 판정하면 다른 개념이 한 칸에 섞인다).
    window.DOC_NTSC1953 = window.DOC_NTSC1953 || { Rx: 0.67, Ry: 0.33, Gx: 0.21, Gy: 0.71, Bx: 0.14, By: 0.08 };
    var _triArea = function (x1, y1, x2, y2, x3, y3) {
        return 0.5 * Math.abs(x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
    };
    var _NTSC53_AREA = _triArea(window.DOC_NTSC1953.Rx, window.DOC_NTSC1953.Ry, window.DOC_NTSC1953.Gx,
                                 window.DOC_NTSC1953.Gy, window.DOC_NTSC1953.Bx, window.DOC_NTSC1953.By);
    /** 9포인트(또는 그 이하) Lv → Uniformity% = min/max×100. 숫자 2개 미만이면 못 구한다(null). */
    var _opticalUniformity = function (points) {
        var nums = (points || []).map(function (v) { return parseFloat(v); }).filter(function (v) { return !isNaN(v) && v > 0; });
        if (nums.length < 2) return null;
        var min = Math.min.apply(null, nums), max = Math.max.apply(null, nums);
        if (max <= 0) return null;
        return { pct: Math.round((min / max) * 100), min: min, max: max };
    };
    window._opticalUniformity = _opticalUniformity;
    /** R/G/B 삼원색(x,y) → Color Gamut(%NTSC) = 측정 삼각형 넓이 ÷ NTSC(1953) 표준 삼각형 넓이 × 100.
     *  셋 중 하나라도 비었으면 null(빈 값으로 지어내지 않는다). */
    var _opticalGamut = function (prim) {
        if (!prim) return null;
        var rx = parseFloat(prim.Rx), ry = parseFloat(prim.Ry), gx = parseFloat(prim.Gx), gy = parseFloat(prim.Gy),
            bx = parseFloat(prim.Bx), by = parseFloat(prim.By);
        if ([rx, ry, gx, gy, bx, by].some(function (v) { return isNaN(v); })) return null;
        var area = _triArea(rx, ry, gx, gy, bx, by);
        return { area: area, pct: Math.round((area / _NTSC53_AREA) * 10000) / 100 };
    };
    window._opticalGamut = _opticalGamut;
    // ── 🔬🔬 [2026-11-12 3차] Uniformity/Gamut PASS·FAIL — Customer SPEC 최소 기준과 대조 ──
    //  Customer SPEC(`tabData.briefSpec`, 지금 모델을 가리키는 별칭 — js/43)의 TYPE 은 **지어내지
    //  않는다**: js/55 `PL_CHECK_SPEC_FIELDS` 가 실측해 둔 그 문자열('Uniformity(%)'/'Color Gamut')
    //  과 정확히 같은 이름만 찾는다. 값은 "80% Min"처럼 자유 서술형이라 **첫 숫자를 하한**으로 본다
    //  (이 두 스펙은 관례상 항상 '이상이면 합격'이라 최댓값 스펙과 다르다). PQ 는 그 로그 안에
    //  이미 PASS/FAIL 이 있어 대조가 필요 없지만, 이 둘은 **스펙 자체가 앱 밖(Customer SPEC)에만
    //  있어서** 대조가 필요하다 — 그래서 PQ 와 달리 이 둘만 배지를 매긴다.
    var _opticalSpecValue = function (exactType) {
        var bs = (window.tabData && window.tabData.briefSpec) || [];
        if (!Array.isArray(bs)) return '';
        var want = String(exactType).trim().toLowerCase();
        for (var i = 0; i < bs.length; i++) {
            var t = String((bs[i] && bs[i].type) || '').trim().toLowerCase();
            if (t === want) return String((bs[i] && bs[i].modelA) || '').trim();
        }
        return '';
    };
    /** 측정값(%) vs Customer SPEC 최소 기준 → {pass,min,specText} | null(스펙이 없거나 숫자를
     *  못 읽으면 **판정하지 않는다** — 기준 없이 PASS/FAIL 을 지어내지 않음). */
    var _opticalSpecCheck = function (exactType, measuredPct) {
        if (measuredPct == null || measuredPct === '' || isNaN(measuredPct)) return null;
        var specText = _opticalSpecValue(exactType);
        if (!specText) return null;
        var m = specText.match(/[\d.]+/);
        if (!m) return null;
        var min = parseFloat(m[0]);
        return { pass: measuredPct >= min, min: min, specText: specText };
    };
    window._opticalSpecCheck = _opticalSpecCheck;
    /** {pass,min,specText}|null → 칸에 바로 붙일 수 있는 작은 PASS/FAIL 배지 HTML(없으면 ''). */
    var _opticalBadgeHtml = function (chk) {
        if (!chk) return '';
        return ' <span style="font-size:9px; font-weight:bold; color:' + (chk.pass ? '#1f7a3d' : '#b1432f')
             + ';" title="' + _esc(_t('Customer SPEC 기준', 'Customer SPEC threshold') + ' ' + chk.specText) + '">'
             + (chk.pass ? '✅' : '⚠️') + '</span>';
    };
    window._opticalBadgeHtml = _opticalBadgeHtml;

    window._docOpticalAddManual = function (formId) {
        var d = _docData(formId);
        d.opticalLogs = d.opticalLogs || [];
        d.opticalLogs.push(_optBlankRow());
        _markDirty(); window._docRender();
    };
    window._docOpticalClearAll = function (formId) {
        var d = _docData(formId);
        var n = (d.opticalLogs || []).length;
        if (!n) return;
        if (!confirm(_t('이 회차의 광학 측정 이력 ' + n + '건을 전부 지웁니다(NAS 원본 파일은 그대로 둡니다). 되돌릴 수 없습니다.',
                        'Delete all ' + n + ' optical records for this round? NAS files are kept.'))) return;
        d.opticalLogs = [];
        _markDirty(); window._docRender();
    };
    // ── 🔁 [2026-12-07 리뉴얼] 엑셀(광측정결과 시트) 모양 표 — 도우미 ─────────────────────
    //  · 한 샘플 = SPL.n 한 묶음. 왼쪽(R G B · Dimming · X Y Lv · 등급 · 비고 · 구분 · aging · 라벨)은 묶음 높이로 합친 칸,
    //    오른쪽(9포인트 X/Y/Lv · R G B 삼원색 x/y)은 줄마다 — 엑셀과 같은 배치.
    //  · 9포인트는 기본 **접힘**(리포트에 없고 사람이 재는 값) — 펼치면 X/Y/Lv 세 줄, 접으면 x/y 두 줄.
    //  · 작성 표시: `src:'auto'`(TXT/zip 에서 읽음 — 측정값 칸은 읽기 전용) / `'manual'`(손으로 적음 — 모든 칸 입력).
    //    옛 행은 `manual:true` 면 수동, 아니면 자동으로 본다.
    var _optBlankRow = function () {
        return {
            src: 'manual', barcode: '', model: '', startTime: '', endTime: '',
            nativeX: '', nativeY: '', maxPwmLv: '', defaultPwmLv: '', gamutPct: '',
            pqTotal: 0, pqPass: 0, pqFail: 0, pqManual: '',
            lutR: '', lutG: '', lutB: '', dimming: '', x: '', y: '', lv: '',
            grade: '', remark: '', category: '', aging: '', label: '',
            points: ['', '', '', '', '', '', '', '', ''], pointsX: [], pointsY: [],
            primaries: { Rx: '', Ry: '', Gx: '', Gy: '', Bx: '', By: '' },
            files: [], manual: true, importedAt: new Date().toISOString()
        };
    };
    window._optBlankRow = _optBlankRow;
    var _optIsAuto = function (it) { return it && (it.src ? it.src === 'auto' : !it.manual); };
    window._optIsAuto = _optIsAuto;
    var _optNum = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isNaN(n) ? null : n; };
    // 색좌표는 0.3055 로도 305.5 로도 적는다(엑셀은 ×1000 으로 보인다) — 계산은 늘 0.xxxx 로.
    var _optXY = function (v) { var n = _optNum(v); return n == null ? null : (n > 1 ? n / 1000 : n); };
    var _optFmt1000 = function (v) {
        var n = _optXY(v); if (n == null) return '';
        return String(Math.round(n * 10000) / 10);
    };
    // 측정값 칸(자동 행은 읽기 전용)
    var OPT_MEAS = ['lutR', 'lutG', 'lutB', 'dimming', 'x', 'y', 'lv'];
    // 회차별 목록 — 모델(제품구분자) 꼬리까지 붙여 _dataKey 와 같은 열쇠로 찾는다
    var _optRoundList = function (rd) {
        var u = window.mcActiveUnit || '';
        var k = 'sample-report@' + rd + (u ? '#' + u : '');
        var d = (window.tabData && window.tabData.documents && window.tabData.documents[k]) || {};
        return d.opticalLogs || [];
    };
    window._optRoundList = _optRoundList;
    var _optRowOf = function (formId, idx, round) {
        var list = (round && round !== window._docState.round) ? _optRoundList(round) : (_docData(formId).opticalLogs || []);
        return list[idx] || null;
    };

    // ── SPEC 줄 — 사람이 적은 값(`opticalSpec`)이 먼저, 비면 Customer SPEC → 리포트 타겟 ──
    //    엑셀: X 305 ±0.015 · Y 335 ±0.015 · Lv 300-350(Min-max).
    var _optSpecAuto = function (formId) {
        var out = { x: '', y: '', xTol: '', yTol: '', lv: '', src: {} };
        var cxy = _specVal('specXY');
        var raw = String((cxy && cxy.v) || '');
        if (raw) {
            var parts = raw.split(/\/|,/).map(function (s) { return s.trim(); });
            var numIn = function (s) { var m = /([0-9]*\.?[0-9]+)/.exec(s || ''); return m ? m[1] : ''; };
            var tolIn = function (s) { var m = /±\s*([0-9]*\.?[0-9]+)/.exec(s || ''); return m ? m[1] : ''; };
            out.x = numIn(parts[0]); out.y = numIn(parts[1]);
            out.xTol = tolIn(parts[0]) || tolIn(raw); out.yTol = tolIn(parts[1]) || tolIn(raw);
            if (out.x) out.src.x = out.src.y = 'Customer SPEC ▸ ' + ((cxy && cxy.src) || '').replace(/^Customer SPEC ▸ /, '');
        }
        var lv = _specVal('specLv');
        if (lv && lv.v) { out.lv = String(lv.v).trim(); out.src.lv = lv.src; }
        // 리포트 타겟(MIN/TYP/MAX) — Customer SPEC 에 없을 때만
        var first = (_docData(formId).opticalLogs || []).filter(function (it) { return it.targetX && it.targetY; })[0];
        if (first) {
            var half = function (t) { var a = _optNum(t.min), b = _optNum(t.max); return (a != null && b != null) ? String(Math.round((b - a) / 2 * 10000) / 10000) : ''; };
            if (!out.x) { out.x = first.targetX.typ; out.src.x = _t('Gamma 리포트 타겟', 'Gamma report target'); }
            if (!out.y) { out.y = first.targetY.typ; out.src.y = _t('Gamma 리포트 타겟', 'Gamma report target'); }
            if (!out.xTol) out.xTol = half(first.targetX);
            if (!out.yTol) out.yTol = half(first.targetY);
        }
        return out;
    };
    var _specVal = function (alias) {
        try { return _autoOf(_ctx(), alias); } catch (e) { return null; }
    };
    var _optSpec = function (formId) {
        var a = _optSpecAuto(formId), s = _docData(formId).opticalSpec || {};
        var r = {};
        ['x', 'y', 'xTol', 'yTol', 'lv'].forEach(function (k) { r[k] = String(s[k] || '').trim() || String(a[k] || ''); r[k + 'Own'] = !!String(s[k] || '').trim(); });
        r.auto = a;
        return r;
    };
    window._optSpec = _optSpec;
    // 측정값이 SPEC 밖이면 true(빨강), 판정 못 하면 null
    var _optOutOfSpec = function (spec, k, v) {
        if (k === 'x' || k === 'y') {
            var c = _optXY(spec[k]), tol = _optNum(spec[k + 'Tol']), m = _optXY(v);
            if (c == null || tol == null || m == null) return null;
            return Math.abs(m - c) > tol + 1e-9;
        }
        if (k === 'lv') {
            var nums = (String(spec.lv || '').match(/[0-9]*\.?[0-9]+/g) || []).map(parseFloat);
            var lv = _optNum(v);
            if (!nums.length || lv == null) return null;
            if (nums.length >= 2 && /[-~]/.test(spec.lv)) return lv < Math.min(nums[0], nums[1]) || lv > Math.max(nums[0], nums[1]);
            return /max/i.test(spec.lv) ? lv > nums[0] : lv < nums[0];
        }
        return null;
    };
    window._optOutOfSpec = _optOutOfSpec;
    var _optGamutOf = function (it) {
        var g = _opticalGamut(it.primaries);
        if (g) return { pct: g.pct, calc: true };
        var p = _optNum(it.gamutPct);
        return p == null ? null : { pct: p, calc: false };
    };
    window._optGamutOf = _optGamutOf;
    var _optPq = function (it) {
        if (it.pqTotal > 0) return { txt: it.pqFail === 0 ? 'PASS' : it.pqFail + '/' + it.pqTotal + ' FAIL', ok: it.pqFail === 0, auto: true };
        return { txt: it.pqManual || '', ok: it.pqManual === 'PASS' ? true : it.pqManual === 'FAIL' ? false : null, auto: false };
    };
    window._optPq = _optPq;

    // 📐 9포인트는 **표 폭을 안 바꾼다**(2026-12-07 사용자 요청 "접고 펼치면 도표가 깨진다 — 문서 너비는 그대로")
    //    — 열을 늘리지 않고 그 샘플 바로 아래 한 줄(전체 폭)에 X/Y/Lv × 1~9 작은 표를 펼친다.
    //    머리글 ▸ = 전부, 샘플마다 Uniformity 칸의 ▸ 9P = 그 샘플만.
    var CHK_PROTO_PRE = '시제품:';   // 점검표 시제품담당자 열쇠 접두어(보증은 옛 열쇠 그대로)
    window._docOpticalTogglePts = function () {
        window._docState.opticalPtsOpen = !window._docState.opticalPtsOpen;
        window._docState.opticalPtsRows = {};
        window._docRender();
    };
    window._docOpticalTogglePtsRow = function (idx) {
        var m = window._docState.opticalPtsRows = window._docState.opticalPtsRows || {};
        var open = !!window._docState.opticalPtsOpen || !!m[idx];
        if (window._docState.opticalPtsOpen && open) {   // 전부 펼침에서 하나만 접으면 → 나머지는 펼친 채로
            window._docState.opticalPtsOpen = false;
            (_docData(window._docState.formId).opticalLogs || []).forEach(function (x, j) { m[j] = j !== idx; });
        } else m[idx] = !open;
        window._docRender();
    };
    // 🧩 NO 칸 ↑↓＋− 팝업(앱 공용) — 줄 추가는 손으로 적는 빈 줄
    var _optRowOps = function (formId, i) {
        return function () {
            var list = _docData(formId).opticalLogs || [];
            if (!list[i]) return {};
            var key = function (j) { return 'o:' + formId + ':' + j; };
            var swap = function (j) { var t = list[i]; list[i] = list[j]; list[j] = t; _markDirty(); window._docRender(); return key(j); };
            return {
                up: i > 0 ? function () { return swap(i - 1); } : null,
                down: i < list.length - 1 ? function () { return swap(i + 1); } : null,
                add: function () { list.splice(i + 1, 0, _optBlankRow()); _markDirty(); window._docRender(); return key(i + 1); },
                del: function () { window._docOpticalRemove(formId, i); return null; }
            };
        };
    };
    // ⚡ 칸을 고칠 때 **전체 다시 그리지 않는다**(타이핑 중 포커스가 날아간다) — 계산 칸만 고쳐 칠한다.
    window._docOpticalRepaint = function (idx) {
        var fid = window._docState.formId;
        var row = (_docData(fid).opticalLogs || [])[idx]; if (!row) return;
        var uni = _opticalUniformity(row.points);
        var gam = _optGamutOf(row);
        var uEl = document.getElementById('opt-uni-' + idx);
        if (uEl) uEl.innerHTML = (uni ? uni.pct + '%' : '') + _opticalBadgeHtml(_opticalSpecCheck('Uniformity(%)', uni ? uni.pct : null));
        var gEl = document.getElementById('opt-gamut-' + idx);
        if (gEl) {
            gEl.innerHTML = (gam ? gam.pct + '%' : '') + _opticalBadgeHtml(_opticalSpecCheck('Color Gamut', gam ? gam.pct : null));
            gEl.classList.toggle('opt-gamut-link', !!(gam && gam.calc));
        }
        var spec = _optSpec(fid);
        ['x', 'y', 'lv'].forEach(function (k) {
            var el = document.querySelector('#doc-page-body [data-doc-opt="' + idx + '|' + k + '"]')
                  || document.getElementById('opt-' + k + '-' + idx);
            if (el) el.classList.toggle('opt-out', _optOutOfSpec(spec, k, row[k]) === true);
        });
    };

    // ── 🎨 CIE1931 크로마시티 팝업 — Color Gamut 값을 누르면 측정 삼각형 vs NTSC(1953) 를 그린다 ──
    //    ⚠️ Delta E·SPD 등은 안 옮긴다(여긴 "이 샘플의 색재현율이 어떤 모양인가"만 보여주는 자리).
    //    스펙트럼 궤적(물리 상수, CIE1931)은 색 공간을 보여주는 배경선이라 그대로 재사용했다.
    // 🌈 CIE 1931 2° 스펙트럼 궤적 — 380~700nm, 5nm 간격(표준 색도 좌표). 2026-12-07 사용자 요청 "곡선으로":
    //    예전엔 21점(일부 값 어긋남 — 570nm 근처가 오목했다)이라 꺾인 선이었다. 그리기는 점 사이를 곡선으로 잇는다(_docCieLocusPath).
    var DOC_SPECTRUM_LOCUS = [
        { x: 0.1741, y: 0.0050 }, { x: 0.1740, y: 0.0050 }, { x: 0.1738, y: 0.0049 }, { x: 0.1736, y: 0.0049 }, { x: 0.1733, y: 0.0048 },
        { x: 0.1730, y: 0.0048 }, { x: 0.1726, y: 0.0048 }, { x: 0.1721, y: 0.0048 }, { x: 0.1714, y: 0.0051 }, { x: 0.1703, y: 0.0058 },
        { x: 0.1689, y: 0.0069 }, { x: 0.1669, y: 0.0086 }, { x: 0.1644, y: 0.0109 }, { x: 0.1611, y: 0.0138 }, { x: 0.1566, y: 0.0177 },
        { x: 0.1510, y: 0.0227 }, { x: 0.1440, y: 0.0297 }, { x: 0.1355, y: 0.0399 }, { x: 0.1241, y: 0.0578 }, { x: 0.1096, y: 0.0868 },
        { x: 0.0913, y: 0.1327 }, { x: 0.0687, y: 0.2007 }, { x: 0.0454, y: 0.2950 }, { x: 0.0235, y: 0.4127 }, { x: 0.0082, y: 0.5384 },
        { x: 0.0039, y: 0.6548 }, { x: 0.0139, y: 0.7502 }, { x: 0.0389, y: 0.8120 }, { x: 0.0743, y: 0.8338 }, { x: 0.1142, y: 0.8262 },
        { x: 0.1547, y: 0.8059 }, { x: 0.1929, y: 0.7816 }, { x: 0.2296, y: 0.7543 }, { x: 0.2658, y: 0.7243 }, { x: 0.3016, y: 0.6923 },
        { x: 0.3373, y: 0.6589 }, { x: 0.3731, y: 0.6245 }, { x: 0.4087, y: 0.5896 }, { x: 0.4441, y: 0.5547 }, { x: 0.4788, y: 0.5202 },
        { x: 0.5125, y: 0.4866 }, { x: 0.5448, y: 0.4544 }, { x: 0.5752, y: 0.4242 }, { x: 0.6029, y: 0.3965 }, { x: 0.6270, y: 0.3725 },
        { x: 0.6482, y: 0.3514 }, { x: 0.6658, y: 0.3340 }, { x: 0.6801, y: 0.3197 }, { x: 0.6915, y: 0.3083 }, { x: 0.7006, y: 0.2993 },
        { x: 0.7079, y: 0.2920 }, { x: 0.7140, y: 0.2859 }, { x: 0.7190, y: 0.2809 }, { x: 0.7230, y: 0.2770 }, { x: 0.7260, y: 0.2740 },
        { x: 0.7283, y: 0.2717 }, { x: 0.7300, y: 0.2700 }, { x: 0.7311, y: 0.2689 }, { x: 0.7320, y: 0.2680 }, { x: 0.7327, y: 0.2673 },
        { x: 0.7334, y: 0.2666 }, { x: 0.7340, y: 0.2660 }, { x: 0.7344, y: 0.2656 }, { x: 0.7346, y: 0.2654 }, { x: 0.7347, y: 0.2653 }
    ];
    window._docOpticalShowCIE = function (formId, idx, round) {
        var row = _optRowOf(formId, idx, round); if (!row) return;
        var gam = _opticalGamut(row.primaries);
        var ov = document.getElementById('doccie-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'doccie-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9550; pointer-events:none; background:none;';
            ov.innerHTML = '<div id="doccie-box" style="pointer-events:all; position:fixed; left:50%; top:8%;'
                + ' transform:translateX(-50%); width:min(560px,94vw); max-height:86vh; display:flex; flex-direction:column;'
                + ' background:#fff; border:1px solid #a3d9e0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
                + '<div id="doccie-head" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
                + ' padding:9px 12px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d; font-weight:bold; font-size:13px; cursor:grab;">'
                + '<span id="doccie-title"></span>'
                + '<button onclick="document.getElementById(\'doccie-overlay\').style.display=\'none\'" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg);'
                + ' border:1px solid var(--modal-icon-border); color:var(--modal-icon-text); border-radius:6px; font-size:16px;'
                + ' cursor:pointer; width:28px; height:28px;">✕</button></div>'
                + '<div style="flex:1; min-height:0; overflow:auto; padding:12px; text-align:center;">'
                + '<canvas id="doccie-canvas" width="480" height="440" style="max-width:100%; background:#fff; border:1px solid #e9ecef; border-radius:6px;"></canvas>'
                + '<div id="doccie-note" style="margin-top:8px; font-size:11.5px; color:#555; text-align:left;"></div>'
                + '</div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('doccie-box', 'doccie-head'); } catch (e) { /* 〃 */ } }
            if (window._bindClickToFront) { try { window._bindClickToFront('doccie-overlay'); } catch (e) { /* 〃 */ } }
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) { try { window.bringModalToFront('doccie-overlay'); } catch (e) { /* 〃 */ } }
        document.getElementById('doccie-title').textContent =
            '🎨 CIE 1931 — ' + _t('색재현율 vs NTSC', 'Color Gamut vs NTSC') + ' · SPL.' + (idx + 1) + (round ? ' · ' + round : '')
            + (row.barcode ? ' (' + row.barcode + ')' : '');
        var P = row.primaries || {}, N = window.DOC_NTSC1953;
        var cmp = gam ? '<table style="border-collapse:collapse; margin-top:6px; font-size:11.5px;">'
            + '<tr><th style="padding:2px 8px; text-align:left;"></th><th style="padding:2px 8px;">R x / y</th><th style="padding:2px 8px;">G x / y</th><th style="padding:2px 8px;">B x / y</th></tr>'
            + '<tr><td style="padding:2px 8px; color:#0b3d91; font-weight:bold;">' + _esc(_t('측정', 'Measured')) + '</td>'
            + ['R', 'G', 'B'].map(function (c) { return '<td style="padding:2px 8px; text-align:center;">' + _esc(P[c + 'x']) + ' / ' + _esc(P[c + 'y']) + '</td>'; }).join('') + '</tr>'
            + '<tr><td style="padding:2px 8px; color:#b00020; font-weight:bold;">NTSC(1953)</td>'
            + ['R', 'G', 'B'].map(function (c) { return '<td style="padding:2px 8px; text-align:center;">' + N[c + 'x'] + ' / ' + N[c + 'y'] + '</td>'; }).join('') + '</tr></table>' : '';
        document.getElementById('doccie-note').innerHTML = gam
            ? _esc(_t('측정 삼각형 넓이 ' + gam.area.toFixed(4) + ' ÷ NTSC(1953) 표준 ' + _NTSC53_AREA.toFixed(4)
                      + ' × 100 = ', 'Measured area ' + gam.area.toFixed(4) + ' ÷ NTSC(1953) standard ' + _NTSC53_AREA.toFixed(4) + ' × 100 = '))
              + '<b>' + gam.pct + '% NTSC</b>'
              + (_optNum(row.gamutPct) != null ? ' <span style="color:#868e96;">(' + _esc(_t('리포트 값', 'report')) + ' ' + _esc(row.gamutPct) + '%)</span>' : '')
              + cmp
            : _esc(_t('R/G/B 삼원색 좌표를 전부 입력해야 그려집니다.', 'Enter all R/G/B primary coordinates to draw.'));
        _docCieDraw(row.primaries, gam);
    };
    var _docCieDraw = function (prim, gam) {
        var cv = document.getElementById('doccie-canvas'); if (!cv) return;
        var ctx = cv.getContext('2d'), w = cv.width, h = cv.height, margin = 40;
        ctx.clearRect(0, 0, w, h);
        var toX = function (x) { return margin + (x / 0.8) * (w - 2 * margin); };
        var toY = function (y) { return h - margin - (y / 0.9) * (h - 2 * margin); };
        // 축 + 격자
        ctx.strokeStyle = '#e9ecef'; ctx.lineWidth = 1; ctx.font = '10px sans-serif'; ctx.fillStyle = '#868e96';
        for (var gx = 0; gx <= 0.8; gx += 0.1) {
            ctx.beginPath(); ctx.moveTo(toX(gx), toY(0)); ctx.lineTo(toX(gx), toY(0.9)); ctx.stroke();
            ctx.fillText(gx.toFixed(1), toX(gx) - 8, h - margin + 14);
        }
        for (var gy = 0; gy <= 0.9; gy += 0.1) {
            ctx.beginPath(); ctx.moveTo(toX(0), toY(gy)); ctx.lineTo(toX(0.8), toY(gy)); ctx.stroke();
            ctx.fillText(gy.toFixed(1), margin - 26, toY(gy) + 3);
        }
        // 궤적 — 점 사이를 곡선(중점을 잇는 2차 곡선)으로, 380↔700nm 보라선은 직선
        var locusPath = function () {
            var L = DOC_SPECTRUM_LOCUS, n = L.length;
            ctx.moveTo(toX(L[0].x), toY(L[0].y));
            for (var k = 1; k < n - 1; k++) {
                var mx = (L[k].x + L[k + 1].x) / 2, my = (L[k].y + L[k + 1].y) / 2;
                ctx.quadraticCurveTo(toX(L[k].x), toY(L[k].y), toX(mx), toY(my));
            }
            ctx.lineTo(toX(L[n - 1].x), toY(L[n - 1].y));
        };
        // 🌈 [2026-12-07 사용자 요청 "색도도를 배경으로"] 궤적 안을 그 좌표의 색으로 칠한다 — 그림 파일 대신
        //    좌표에서 계산(x,y → XYZ(Y=1) → sRGB, 범위 밖은 흰색을 섞고 가장 큰 값으로 맞춤)이라 눈금과 정확히 맞는다.
        ctx.save();
        ctx.beginPath();
        locusPath();
        ctx.closePath(); ctx.clip();
        ctx.drawImage(_docCieFill(w, h, margin), 0, 0);
        ctx.restore();
        // CIE1931 스펙트럼 궤적(윤곽선)
        ctx.strokeStyle = '#222'; ctx.lineWidth = 1.4; ctx.beginPath();
        locusPath();
        ctx.closePath(); ctx.stroke();
        // 색 바탕 위에서도 보이게 — 선·점·글자 밑에 흰 테두리(halo)를 먼저 깐다
        var drawTri = function (p, color, label, dashed) {
            var path = function () {
                ctx.beginPath(); ctx.moveTo(toX(p.Rx), toY(p.Ry)); ctx.lineTo(toX(p.Gx), toY(p.Gy));
                ctx.lineTo(toX(p.Bx), toY(p.By)); ctx.closePath();
            };
            path(); ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 4.5; ctx.stroke();
            path(); ctx.strokeStyle = color; ctx.lineWidth = 2;
            if (dashed) ctx.setLineDash([6, 4]); else ctx.setLineDash([]);
            ctx.stroke(); ctx.setLineDash([]);
            [['R', p.Rx, p.Ry], ['G', p.Gx, p.Gy], ['B', p.Bx, p.By]].forEach(function (v) {
                ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(toX(v[1]), toY(v[2]), 4.5, 0, 2 * Math.PI); ctx.fill();
                ctx.fillStyle = color; ctx.beginPath(); ctx.arc(toX(v[1]), toY(v[2]), 3, 0, 2 * Math.PI); ctx.fill();
            });
            ctx.font = 'bold 11px sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
            ctx.strokeText(label, toX(p.Rx) + 5, toY(p.Ry) - 5);
            ctx.fillStyle = color; ctx.fillText(label, toX(p.Rx) + 5, toY(p.Ry) - 5);
        };
        drawTri(window.DOC_NTSC1953, '#b00020', 'NTSC(1953)', true);
        if (gam) drawTri(prim, '#0b3d91', _t('측정', 'Measured'), false);
    };
    // 색도도 색칠 한 장 — 크기별로 한 번만 계산해 둔다(48만 칸 계산을 창을 열 때마다 하지 않게)
    var _docCieFillCache = {};
    var _docCieFill = function (w, h, margin) {
        var ck = w + 'x' + h + 'x' + margin;
        if (_docCieFillCache[ck]) return _docCieFillCache[ck];
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var c2 = cv.getContext('2d'), img = c2.createImageData(w, h), px = img.data;
        var gam = function (v) { return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; };
        for (var j = 0; j < h; j++) {
            var y = (h - margin - j) / (h - 2 * margin) * 0.9;
            for (var i = 0; i < w; i++) {
                var x = (i - margin) / (w - 2 * margin) * 0.8;
                if (y <= 0.001 || x < 0) continue;
                var X = x / y, Y = 1, Z = (1 - x - y) / y;
                var r = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
                var g = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
                var b = 0.0557 * X - 0.2040 * Y + 1.0570 * Z;
                var mn = Math.min(r, g, b); if (mn < 0) { r -= mn; g -= mn; b -= mn; }
                var mx = Math.max(r, g, b); if (mx <= 0) continue;
                var o = (j * w + i) * 4;
                px[o] = Math.round(255 * gam(r / mx)); px[o + 1] = Math.round(255 * gam(g / mx)); px[o + 2] = Math.round(255 * gam(b / mx)); px[o + 3] = 255;
            }
        }
        c2.putImageData(img, 0, 0);
        _docCieFillCache[ck] = cv;
        return cv;
    };

    // 🎨 문서 모양 서식은 **styles.css** 에 있다(`#doc-page-body .doc-*`).
    //   ⚠️⚠️ 여기서 `<style>` 을 심지 않는다 — 색을 두 군데서 정하면 팔레트(js/21 `_cpApplyLive`)가
    //      덮어도 주입 스타일이 이겨서 "테마를 바꿔도 이 페이지만 안 바뀐다" 가 된다.
    //      색을 고칠 땐 **styles.css 와 js/21 두 곳을 같이** 고친다(js/59 가 겪은 그 사고).
    var _ensureCss = function () { /* styles.css 가 맡는다 */ };

    // ── 그리기 ─────────────────────────────────────────────────────────
    // 📅 [2026-11-09 요청] 날짜 칸은 **앱 공용 달력 모달**로 고른다 — `showGenericCalendar`.
    //   ⚠️ 새 달력을 만들지 않는다. 앱 전체가 이 하나(js/04i)를 쓴다(간트·Summary·공휴일…).
    // ⌨️ [2026-11-30 사용자 요청] 날짜는 직접 쳐 넣고(글자 칸 — 다른 칸과 같은 글꼴), 옆 📅 로 앱 공용 달력.
    //    쳐 넣은 글은 칸을 떠날 때 YYYY-MM-DD 로 맞춘다(`_docNormDate`, 2026.11.30 · 20261130 · 26-11-30 · 11/30).
    //    예전엔 type=date + readonly(클릭=달력, 더블클릭=직접 입력)라 직접 쓰기 어렵고 글꼴도 달랐다.
    var _dateAttrs = function () {
        return ' data-doc-date="1" placeholder="YYYY-MM-DD" autocomplete="off" maxlength="10"';
    };
    // 날짜 칸 = 글자 칸 + 📅 버튼(.ms-cal-btn — 달력의 '바깥 클릭 닫기'가 이 버튼은 빼 준다)
    var _dateWrap = function (inputHtml, wrapStyle) {
        return '<span class="doc-date-wrap"' + (wrapStyle ? ' style="' + wrapStyle + '"' : '') + '>' + inputHtml
            + '<button type="button" class="ms-cal-btn doc-cal-btn doc-noprint" tabindex="-1" title="' + _esc(_t('달력', 'Calendar')) + '"'
            + ' onclick="window.showGenericCalendar && window.showGenericCalendar(this.previousElementSibling)">📅</button></span>';
    };
    window._docNormDate = function (v) {
        var t = String(v || '').trim(); if (!t) return '';
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var ok = function (y, m, d) {
            var dt = new Date(y, m - 1, d);
            return (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) ? y + '-' + pad(m) + '-' + pad(d) : null;
        };
        var m;
        if ((m = t.match(/^(\d{4})(\d{2})(\d{2})$/))) return ok(+m[1], +m[2], +m[3]) || t;
        if ((m = t.match(/^(\d{2}|\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\.?$/))) {
            var y = +m[1]; if (y < 100) y += 2000; return ok(y, +m[2], +m[3]) || t;
        }
        if ((m = t.match(/^(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?$/))) return ok(new Date().getFullYear(), +m[1], +m[2]) || t;
        return t;   // 못 읽으면 쓴 그대로 둔다(지어내지 않는다)
    };
    // 📝 [2026-12-02] 긴 글 칸 — 서식 칸에 `area:true`(js/91 개발발의서 '배경 및 의미' 처럼 여러 줄 자동값).
    //    저장·출처·되돌리기는 한 줄 칸과 같다(같은 data-doc-key · 같은 출처 줄). Enter 는 줄바꿈, 다음 칸은 Ctrl+Enter.
    var _areaCell = function (id, key, value, own, src, hint, span, rows) {
        return '<td' + (span ? ' colspan="' + span + '"' : '') + '>'
            + '<textarea data-doc-key="' + _esc(key) + '" rows="' + (rows || 4) + '" placeholder="' + _esc(hint || '')
            + '" class="doc-in' + (own ? ' own' : '') + '" style="resize:vertical; width:100%;">' + _esc(value) + '</textarea>'
            + '<div class="doc-src doc-src-field' + (own ? ' own' : '') + '" data-doc-src="' + _esc(src || '') + '">'
            + _srcFieldHtml(id, key, own, src) + '</div></td>';
    };
    // 🧾 [2026-12-09] 서식이 그리는 구역(kind:'custom')·표 덧열(extraCols)이 쓰는 칸 만들기 —
    //    inp(칸 열쇠) = 그 서식 칸(구역 fields 에 등록된 것)의 입력칸, calc(자동값 from) = 계산 칸.
    //    계산 칸은 `data-doc-calc-from` 을 달아 아무 칸을 고쳐도 `_docRefreshCalc` 가 다시 계산한다(등록 없이).
    var _docRenderApi = function (form, ctx) {
        var addAttrs = function (h, o) {
            var a = (o.cls ? ' class="' + o.cls + '"' : '') + (o.style ? ' style="' + o.style + '"' : '') + (o.rs ? ' rowspan="' + o.rs + '"' : '');
            return a ? h.replace(/^<td/, '<td' + a) : h;
        };
        return {
            formId: form.id, ctx: ctx, esc: _esc, t: _t,
            inp: function (key, o) {
                o = o || {};
                var f = _findField(form.id, key) || { key: key };
                var own = _hasOwn(form.id, key), a = _autoOf(ctx, f.from);
                var h = _inputCell(form.id, key, own ? _docData(form.id).fields[key] : a.v, own, a.src, o.hint || f.hint, o.span || 0, !!f.date);
                if (o.align) h = h.replace('<input type="text"', '<input type="text" style="text-align:' + o.align + ';"');
                return addAttrs(h, o);
            },
            calc: function (from, o) {
                o = o || {};
                var a = _autoOf(ctx, from);
                return '<td class="doc-calc' + (o.cls ? ' ' + o.cls : '') + '" data-doc-calc-from="' + _esc(from) + '"'
                    + (o.span ? ' colspan="' + o.span + '"' : '') + (o.rs ? ' rowspan="' + o.rs + '"' : '')
                    + ' title="' + _esc(a.src || '') + '" style="text-align:' + (o.align || 'right') + ';' + (o.style || '') + '">'
                    + '<span class="doc-calc-v">' + _esc(a.v) + '</span></td>';
            },
            auto: function (from) { return _autoOf(ctx, from); }
        };
    };
    // 🧮 [2026-12-09] 계산 칸 — 사람이 적지 않는다(값 = 자동값). `data-doc-calc` 로 `_docRefreshCalc` 가 다시 적는다.
    var _calcCell = function (id, key, a) {
        return '<td class="doc-calc" data-doc-calc="' + _esc(key) + '" style="text-align:center; font-weight:600;">'
            + '<span class="doc-calc-v">' + _esc(a.v) + '</span>'
            + '<div class="doc-src doc-src-field" data-doc-src="' + _esc(a.src || '') + '">' + _srcFieldHtml(id, key, false, a.src) + '</div></td>';
    };
    var _inputCell = function (id, key, value, own, src, hint, span, isDate) {
        var inp = '<input type="text" value="' + _esc(value) + '"'
            + (isDate ? _dateAttrs() : ' placeholder="' + _esc(hint || '') + '"')
            + ' data-doc-key="' + _esc(key) + '" class="doc-in' + (own ? ' own' : '') + '">';
        return '<td' + (span ? ' colspan="' + span + '"' : '') + '>'
            + (isDate ? _dateWrap(inp) : inp)
            + '<div class="doc-src doc-src-field' + (own ? ' own' : '') + '" data-doc-src="' + _esc(src || '') + '">'
            + _srcFieldHtml(id, key, own, src)
            + '</div>' + _cellCheckHtml(id, key, value) + '</td>';
    };
    // 🔽 [2026-12-01] 고르는 칸 — 서식이 `options` 를 주면 입력칸 대신 드롭다운. 맨 위는 늘 "자동"(앱이 정한 값 + 근거),
    //    그 아래가 고를 수 있는 값. 자동을 고르면 사람 값을 지운다(`_docSetField` 가 '' 를 지움으로 받는다).
    //    고른 값의 설명은 칸 아래 한 줄로 — 사용자 지적 "옵션을 알려주지도 나열해주지도 않는다"(출력 설정 칸이 글자칸이었다).
    var _selectCell = function (id, key, value, own, src, span, f, autoV) {
        var opts = f.options || [];
        var cur = own ? String(value == null ? '' : value).trim() : '';
        var hit = opts.filter(function (o) { return String(o.v).toLowerCase() === cur.toLowerCase(); })[0];
        if (own && cur && !hit) opts = opts.concat([{ v: cur, label: cur, desc: _t('목록에 없는 값 — 자동으로 되돌리거나 목록에서 고르세요', 'not in the list') }]);
        var autoLab = _t('자동', 'Auto') + (autoV ? ' — ' + autoV : '');
        var sel = '<select data-doc-key="' + _esc(key) + '" class="doc-in doc-sel' + (own ? ' own' : '') + '"'
            + ' title="' + _esc(f.hint || '') + '" style="max-width:100%; font-size:12.5px; padding:2px 4px;">'
            + '<option value=""' + (own ? '' : ' selected') + '>' + _esc(autoLab) + '</option>';
        opts.forEach(function (o) {
            var on = own && String(o.v).toLowerCase() === cur.toLowerCase();
            sel += '<option value="' + _esc(o.v) + '"' + (on ? ' selected' : '') + '>' + _esc(o.label || o.v) + '</option>';
        });
        sel += '</select>';
        var pick = own ? (hit || opts[opts.length - 1]) : null;
        var desc = pick ? pick.desc : (f.autoDesc || '');
        return '<td' + (span ? ' colspan="' + span + '"' : '') + '>' + sel
            + (desc ? '<div class="doc-src doc-noprint" style="color:#555;">' + _esc(desc) + '</div>' : '')
            + '<div class="doc-src doc-src-field' + (own ? ' own' : '') + '" data-doc-src="' + _esc(src || '') + '">'
            + _srcFieldHtml(id, key, own, src) + '</div></td>';
    };
    // 📅 [2026-11-30] 기간 칸 — 시작·끝 두 날짜를 앱 공용 달력으로(값은 'YYYY-MM-DD ~ YYYY-MM-DD' 한 줄로 저장)
    var _rangeCell = function (id, key, value, own, src, span) {
        var pr = String(value || '').split('~');
        var one = function (i) {
            return _dateWrap('<input type="text" value="' + _esc(_firstYmd(pr[i])) + '"' + _dateAttrs()
                 + ' data-doc-range="' + _esc(key) + '|' + i + '" class="doc-in' + (own ? ' own' : '') + '">', 'flex:1; min-width:0;');
        };
        return '<td' + (span ? ' colspan="' + span + '"' : '') + ' data-doc-range-td="' + _esc(key) + '">'
            + '<div style="display:flex; align-items:center; gap:4px;">' + one(0) + '<span>~</span>' + one(1) + '</div>'
            + '<div class="doc-src doc-src-field' + (own ? ' own' : '') + '" data-doc-src="' + _esc(src || '') + '">'
            + _srcFieldHtml(id, key, own, src) + '</div></td>';
    };
    // 🔗 [2026-11-30] 출고 요청 일자·출고 수량은 의뢰서에 있다 — 지금 회차 줄의 의뢰서를 그 자리에서 연다
    var _reqLinkHtml = function () {
        var rr = _curHistRow();
        var has = rr && (String(rr.row.doc || '').trim() || rr.row.docId);
        return '<div class="doc-src doc-noprint">'
            + (has ? '<a href="#" onclick="window._docOpenReq(' + rr.i + ');return false;" style="color:var(--ui-accent, #00707d);">🔗 '
                     + _esc(_t('의뢰서 열기', 'Open request')) + '</a> ' + _esc(_t('— 의뢰서에서 확인해 적어 주세요', '— copy from the request'))
                   : _esc(_t('샘플 출고 이력에서 이 회차의 의뢰서를 고르면 여기서 열 수 있습니다', 'Pick the request in the shipping history')))
            + '</div>';
    };
    // ✍️ [2026-11-26] 칸 아래 출처 글 — 그릴 때와 **고친 직후**(여백 메모 갱신, `_docDeskSetup`)가 같은 글을 쓴다.
    var _srcFieldHtml = function (id, key, own, src) {
        return own
            ? '✏️ ' + _esc(_t('직접 적음', 'edited'))
              + ' <a href="#" class="doc-noprint" onclick="window._docResetField(\'' + _esc(id) + '\',\'' + _esc(key) + '\');return false;"'
              + ' style="color:var(--ui-accent, #00707d);">↺ ' + _esc(_t('앱 값으로', 'reset')) + '</a>'
            : (src ? (/없음|empty|not in/.test(src) ? '⚠️ ' : '📘 ') + _esc(src) : '&nbsp;');
    };
    // ── ➕ 행 추가·삭제·이동 공통 모양 — [2026-12-01 사용자 요청 "첨부 UI 계승 · 다음부터 같은 UI 로 통일"]
    //   NO 칸을 누르면 ↑↓＋− 팝업(js/22h `_rowOpsOpen`, Customer SPEC·M.C No. 칸 메뉴와 같은 모양).
    //   동작은 `_rowOpsReg[열쇠]` = 누른 그 순간의 데이터로 {up,down,add,del} 을 만드는 함수(없는 동작은 흐리게).
    //   각 동작은 다시 그린 뒤 **다시 고를 행의 열쇠**를 돌려주면 팝업이 따라가고, 없으면 닫힌다.
    //   표 아래 '＋ 추가' 링크는 **행이 하나도 없을 때만**(누를 NO 칸이 없으니).
    var _rowOpsReg = {};
    var _rowNoHtml = function (n, opsKey) {
        // 🎨 [2026-12-01 사용자 요청 "NO 열도 색 채워줘"] NO 칸은 라벨 칸과 같은 색(doc-lab) — 폭·정렬은 NO 칸대로
        if (!opsKey) return '<td class="doc-lab" style="text-align:center; vertical-align:middle; font-weight:bold; width:auto;">' + _esc(String(n)) + '</td>';
        return '<td data-rowops="' + _esc(opsKey) + '" onclick="window._docRowOpsClick(this)"'
            + ' title="' + _esc(_t('눌러서 행 이동·추가·삭제', 'Click to move / add / delete row')) + '"'
            + ' class="doc-lab" style="text-align:center; vertical-align:middle; font-weight:bold; cursor:pointer; user-select:none; width:auto;">' + _esc(String(n)) + '</td>';
    };
    var _rowOpsFor = function (key) {
        var f = _rowOpsReg[key];
        if (typeof f !== 'function') return null;
        var o = f() || {}, wrap = {};
        ['up', 'down', 'add', 'del'].forEach(function (n) {
            if (!o[n]) return;
            wrap[n] = function () {
                var nk = o[n]();
                return nk ? document.querySelector('[data-rowops="' + String(nk).replace(/"/g, '') + '"]') : null;
            };
        });
        wrap.refresh = function (el) { return _rowOpsFor(el.getAttribute('data-rowops')); };
        return wrap;
    };
    window._docRowOpsClick = function (td) {
        if (!td || !window._rowOpsOpen) return;
        window._rowOpsOpen(td, _rowOpsFor(td.getAttribute('data-rowops')));
    };
    var _rowAddHtml = function (colspan, onclick, label) {
        return '<tr class="doc-noprint"><td colspan="' + colspan + '" style="border:none; padding:6px 0 0;">'
            + '<a href="#" onclick="' + onclick + ';return false;" style="color:var(--ui-accent, #00707d); font-size:11.5px; font-weight:bold;">＋ '
            + _esc(label) + '</a></td></tr>';
    };

    // 📜 [2026-12-01 사용자 요청] REVISION HISTORY — 줄 하나 = 헤더의 리비전 하나(R1·R2…).
    //   칸 열쇠는 예전 '이 리비전' 칸과 같다 → 그 리비전 fields 에 그대로 산다(`_docRevisionFields`).
    window.DOC_REVHIST_COLS = window.DOC_REVHIST_COLS || [
        { k: '변경일자', label: 'Date', w: '15%', date: true },
        { k: '적용 Page', label: 'Page', w: '9%', hint: '예: ALL' },
        { k: '변경 내용', label: 'Description', w: '', hint: '예: 최초 등록' },
        { k: 'ECO #', label: 'ECO #', w: '17%', eco: true, hint: '예: ECO2610YH02' },
        { k: '담당', label: 'In charge', w: '11%' }
    ];
    var _revHistHtml = function (form) {
        var id = form.id, cols = window.DOC_REVHIST_COLS;
        var revs = window._docRevisions(id), cur = _docActiveRevision(id) || 'R1';
        var h = '</table><table class="doc-t" style="table-layout:fixed; width:100%;">'
            + '<tr><th style="width:44px;">NO</th><th style="width:52px;">REV</th>'
            + cols.map(function (c) { return '<th' + (c.w ? ' style="width:' + c.w + ';"' : '') + '>' + _esc(c.label) + '</th>'; }).join('')
            + '</tr>';
        revs.forEach(function (rv, i) {
            var f = window._docRevisionFields(id, rv) || {};
            var on = rv === cur;
            // 리비전 순서는 번호(R1·R2…)라 이동은 없다 — ＋ = 다음 리비전, − = 이 리비전(마지막 하나는 못 지움)
            var rk = 'r:' + id + ':' + rv;
            _rowOpsReg[rk] = (function (rv0) {
                return function () {
                    return {
                        add: function () { window._docRevAdd(id); return null; },
                        del: window._docRevisions(id).length > 1 ? function () { window._docRevDelete(id, rv0); return null; } : null
                    };
                };
            })(rv);
            h += '<tr' + (on ? ' class="doc-hist-now"' : '') + '>'
               + _rowNoHtml(i + 1, rk)
               + '<td style="text-align:center;"><a href="#" onclick="window._docSetRevision(\'' + _esc(id) + '\',\'' + rv + '\');return false;"'
               + ' title="' + _esc(_t('이 리비전으로 넘기기', 'Switch to this revision')) + '"'
               + ' style="font-weight:' + (on ? 'bold' : 'normal') + '; text-decoration:' + (on ? 'none' : 'underline dotted') + ';">'
               + rv + '</a></td>';
            cols.forEach(function (c) {
                var v = f[c.k] == null ? '' : String(f[c.k]);
                var inp = '<input type="text" class="doc-in' + (v ? ' own' : '') + '" value="' + _esc(v) + '"'
                    + ' data-doc-rev="' + rv + '|' + _esc(c.k) + '"'
                    + (c.date ? _dateAttrs() : ' placeholder="' + _esc(c.hint || '') + '"')
                    + (c.eco ? ' style="width:0; flex:1 1 60px; min-width:40px;"' : '') + '>';
                if (c.date) inp = _dateWrap(inp);
                if (c.eco) {
                    inp = '<div style="display:flex; align-items:center; gap:3px;">' + inp
                        + '<button type="button" class="doc-noprint" tabindex="-1" onclick="window._docEcoPick(\'' + _esc(id) + '\',\'' + rv + '\')"'
                        + ' title="' + _esc(_t('그룹웨어 E.C.O 결재 문서에서 고르기', 'Pick from groupware E.C.O documents')) + '"'
                        + ' style="padding:2px 5px; font-size:11px; line-height:1; cursor:pointer; border:1px solid #cfd8e3;'
                        + ' border-radius:4px; background:#fff;">🔍</button></div>';
                }
                h += '<td>' + inp + '</td>';
            });
            h += '</tr>';
        });
        return h;
    };
    // 리비전 이력 칸 쓰기 — 지금 보는 리비전이 아니어도 그 줄의 리비전에 적는다(빈 값은 지운다)
    var _revFieldSet = function (id, rev, key, value) {
        var c = _docContainer(id);
        c.revisions = c.revisions || {};
        var d = c.revisions[rev] = c.revisions[rev] || {};
        d.fields = d.fields || {};
        if (String(value || '').trim()) d.fields[key] = value; else delete d.fields[key];
        d.savedAt = new Date().toISOString();
        _markDirty();
    };
    window._docRevFieldSet = _revFieldSet;

    // ✍️ [2026-12-01 사용자 요청 → 결정 "이름 적으면 누구든"] 승인란 성명 → 서명 그림.
    //   서명 사전은 팀 공용 NAS 파일 하나(`DOC_SIGN_STORE`) — 그룹웨어 결재선(`/gw/approval/signers`, gw_bridge
    //   `approval_signers`)에서 모은다. 그림은 결재선이 쓰는 그대로(45×40 jpeg). 저장소(GitHub)엔 절대 안 넣는다.
    //   · 찾기는 **이름 그대로** — 같은 이름이 둘 이상이면 이름 뒤에 부서·직함을 적어 가린다(`박성준 개발3팀`),
    //     그래도 둘 이상이면 서명을 **붙이지 않는다**(엉뚱한 사람 서명이 나가는 것보다 빈 칸이 낫다).
    //   · 모으기는 최근 문서부터 한 번에 `DOC_SIGN_SCAN.perClick` 개, 40개씩 — 훑은 문서 id 를 적어 두어 다음엔 이어서 한다.
    window.DOC_SIGN_STORE = window.DOC_SIGN_STORE || 'App_Config/Signatures.json';
    window.DOC_SIGN_SCAN = window.DOC_SIGN_SCAN || { perClick: 600, batch: 40 };
    var _sign = { data: null, loading: false, failedAt: 0, scanning: false, note: '' };
    var _signLoad = function () {
        if (_sign.data || _sign.loading || (Date.now() - _sign.failedAt) < 15000) return;
        if (!window.nasAppFile || !window.nasAppFile.get) return;
        _sign.loading = true;
        window.nasAppFile.get(window.DOC_SIGN_STORE, { json: true }).then(function (d) {
            _sign.data = (d && d.people) ? d : { people: {}, scanned: [], updatedAt: '' };
        }).catch(function () { _sign.failedAt = Date.now(); }).then(function () {
            _sign.loading = false; _signRepaintAll();
        });
    };
    var _signNorm = function (v) { return String(v || '').replace(/\s+/g, '').toLowerCase(); };
    /** 성명 칸 글 → { p: 사람 } | { amb: [사람…] } | { none: true } | null(빈 칸) */
    window._docSignFind = function (text) {
        var t = String(text || '').trim();
        if (!t) return null;
        var people = (_sign.data && _sign.data.people) || {};
        var m = t.match(/^([가-힣]{2,4}|[A-Za-z][A-Za-z.\- ]*?)(?=$|[\s(\/,])/);
        var name = m ? m[1].trim() : t;
        var rest = _signNorm(t.slice(name.length)).replace(/[()\/,]/g, '');
        var cands = Object.keys(people).map(function (k) { return people[k]; })
            .filter(function (p) { return _signNorm(p.name) === _signNorm(name) && p.img; });
        if (cands.length > 1 && rest) {
            // ① 부서(+직함)로 → ② 그래도 못 가리면 직함만으로(팀을 옮긴 사람은 사전의 부서가 옛 부서일 수 있다 — 2026-12-01 박성준 팀장)
            var tries = [
                function (p) { var q = _signNorm((p.dept || '') + (p.position || '')); return q.indexOf(rest) >= 0 || (!!p.dept && rest.indexOf(_signNorm(p.dept)) >= 0); },
                function (p) { return !!p.position && rest.indexOf(_signNorm(p.position)) >= 0; }
            ];
            for (var ti = 0; ti < tries.length; ti++) {
                var narrowed = cands.filter(tries[ti]);
                if (narrowed.length === 1) { cands = narrowed; break; }
                if (narrowed.length > 1 && ti === 0) cands = narrowed;
            }
        }
        if (cands.length === 1) return { p: cands[0] };
        if (cands.length > 1) return { amb: cands };
        return { none: true };
    };
    // 성명 칸에 **보이는 값** — 사람이 적은 값, 없으면 그 칸의 자동값(작성-1 = PM 처럼 `from` 이 있는 칸)
    var _signNameOf = function (formId, key) {
        if (_hasOwn(formId, key)) return _docData(formId).fields[key];
        var f = _findField(formId, key);
        if (!f || !f.from || !window._dgCollect) return '';
        // 자동값이 부서·직함을 알면(주소록 팀장) 서명 찾기에만 꼬리로 붙인다 — 칸에 보이는 값은 이름 그대로
        try { var a = _autoOf(window._dgCollect(), f.from); return a.v ? (a.v + (a.signHint ? ' ' + a.signHint : '')) : ''; } catch (e) { return ''; }
    };
    var _signCellInner = function (formId, key) {
        _signLoad();
        var v = _signNameOf(formId, key);
        var r = window._docSignFind(v);
        if (!r) return '';
        if (r.p) return '<img src="' + r.p.img + '" alt="" title="' + _esc(r.p.name + ' · ' + (r.p.dept || '') + ' ' + (r.p.position || '')) + '"'
                      + ' style="max-height:40px; max-width:100%; display:block; margin:0 auto;">';   // block — 글자 줄 아래 틈(≈5px)이 줄 높이를 늘리지 않게
        if (!_sign.data) return '<span class="doc-noprint" style="font-size:10.5px; color:#888;">…</span>';
        if (r.amb) return '<span class="doc-noprint" style="font-size:10.5px; color:#b1432f; cursor:pointer; text-decoration:underline dotted;" onclick="window._docSignAmbOpen(\'' + _esc(key) + '\')" title="'
                      + _esc(r.amb.map(function (p) { return p.name + ' ' + (p.dept || '') + ' ' + (p.position || ''); }).join('\n')) + '">⚠️ '
                      + _esc(_t('같은 이름 ' + r.amb.length + '명 — 눌러서 고르세요', r.amb.length + ' people share this name — click to pick')) + '</span>';
        return '<span class="doc-noprint" style="font-size:10.5px; color:#888;">' + _esc(_t('서명 없음', 'no signature')) + '</span>';
    };
    var _signStatusHtml = function () {
        var n = _sign.data ? Object.keys(_sign.data.people || {}).filter(function (k) { return _sign.data.people[k].img; }).length : 0;
        var sc = _sign.data ? (_sign.data.scanned || []).length : 0;
        return '✍️ ' + _esc(_sign.data ? _t('서명 사전 ' + n + '명 (결재 문서 ' + sc + '건 훑음' + (_sign.data.total ? ' / ' + _sign.data.total : '') + ')',
                                            n + ' signatures') : _t('서명 사전을 불러오는 중…', 'loading signatures…'))
            + (_sign.note ? ' · ' + _esc(_sign.note) : '')
            + ' <a href="#" onclick="window._docSignHarvest();return false;" style="color:var(--ui-accent, #00707d);">'
            + (_sign.scanning ? _esc(_t('모으는 중…', 'collecting…')) : '🔄 ' + _esc(_t('그룹웨어에서 서명 모으기', 'Collect from groupware'))) + '</a>';
    };
    var _signRepaintAll = function () {
        var body = document.getElementById('doc-page-body');
        var fid = window._docState && window._docState.formId;
        if (!body || !fid) return;
        [].slice.call(body.querySelectorAll('[data-sign-of]')).forEach(function (td) { td.innerHTML = _signCellInner(fid, td.getAttribute('data-sign-of')); });
        var st = document.getElementById('doc-sign-status');
        if (st) st.innerHTML = _signStatusHtml();
    };
    window._docSignRepaint = _signRepaintAll;

    // 👥 [2026-12-01 사용자 요청 "동명이인 자동완성"] 성명 칸에 치면 서명 사전에서 사람을 골라 준다.
    //   같은 이름이 둘 이상이면 부서(그래도 같으면 직함까지)를 붙여 넣는다 — `_docSignFind` 가 그 꼬리로 한 명을 가린다.
    //   서명이 있는 사람만 보인다(목록은 서명 사전 하나 — 고르면 곧 그 서명이 붙는다).
    var _signAc = { el: null, list: [], idx: 0 };
    var _signAcBox = function () {
        var dd = document.getElementById('doc-sign-ac');
        if (!dd) {
            dd = document.createElement('div');
            dd.id = 'doc-sign-ac';
            dd.className = 'doc-noprint';
            dd.style.cssText = 'position:absolute; z-index:100000; display:none; background:#fff; border:1px solid #ced4da;'
                + ' border-radius:8px; padding:6px; box-shadow:0 4px 14px rgba(0,0,0,.15); max-height:300px; overflow-y:auto;';
            document.body.appendChild(dd);
            dd.addEventListener('mousedown', function (ev) {
                var it = ev.target.closest && ev.target.closest('[data-sac]');
                if (!it) return;
                ev.preventDefault();
                _signAcPick(+it.getAttribute('data-sac'));
            });
        }
        return dd;
    };
    var _signAcHide = function () {
        var dd = document.getElementById('doc-sign-ac');
        if (dd) dd.style.display = 'none';
        _signAc.el = null; _signAc.list = [];
    };
    // 고를 사람마다 넣을 글 — 이름이 유일하면 이름만, 아니면 부서(그래도 겹치면 직함까지)
    var _signAcText = function (p, all) {
        var same = all.filter(function (q) { return _signNorm(q.name) === _signNorm(p.name); });
        if (same.length < 2) return p.name;
        var sameDept = same.filter(function (q) { return _signNorm(q.dept) === _signNorm(p.dept); });
        if (p.dept && sameDept.length < 2) return p.name + ' ' + p.dept;
        return (p.name + ' ' + (p.dept || '') + ' ' + (p.position || '')).replace(/\s+/g, ' ').trim();
    };
    var _signAcShow = function (el) {
        _signLoad();
        var people = (_sign.data && _sign.data.people) || {};
        var all = Object.keys(people).map(function (k) { return people[k]; }).filter(function (p) { return p.img && p.name; });
        var t = String(el.value || '').trim();
        var m = t.match(/^([가-힣]{1,4}|[A-Za-z][A-Za-z.\- ]*?)(?=$|[\s(\/,])/);
        var q = _signNorm(m ? m[1] : t);
        if (!q || !all.length) { _signAcHide(); return; }
        var list = all.filter(function (p) { return _signNorm(p.name).indexOf(q) >= 0; });
        list.sort(function (a, b) {
            var ea = _signNorm(a.name) === q ? 0 : 1, eb = _signNorm(b.name) === q ? 0 : 1;
            return ea - eb || String(a.name).localeCompare(String(b.name), 'ko') || String(a.dept || '').localeCompare(String(b.dept || ''), 'ko');
        });
        list = list.slice(0, 12);
        // 이미 한 명으로 정해졌고 그 글이 그대로면 목록을 띄우지 않는다(다 친 뒤 자꾸 덮지 않게)
        var cur = window._docSignFind(t);
        if (!list.length || (cur && cur.p && list.filter(function (p) { return _signAcText(p, all) === t; }).length === 1)) { _signAcHide(); return; }
        _signAc.el = el; _signAc.list = list.map(function (p) { return { p: p, text: _signAcText(p, all) }; }); _signAc.idx = 0;
        var dd = _signAcBox();
        dd.innerHTML = _signAc.list.map(function (o, i) {
            var p = o.p;
            var dup = o.text !== p.name;
            return '<div data-sac="' + i + '" style="display:flex; align-items:center; gap:8px; padding:5px 8px; border-radius:6px; cursor:pointer; font-size:12.5px;'
                + (i === 0 ? ' background:var(--modal-hdr-bg, #e0f5f7);' : '') + '">'
                + '<img src="' + p.img + '" alt="" style="height:24px; width:27px; object-fit:contain; flex:none; background:#fff;">'
                + '<b>' + _esc(p.name) + '</b>'
                + '<span style="color:#555;">' + _esc(p.dept || '') + '</span>'
                + '<span style="color:#888;">' + _esc(p.position || '') + '</span>'
                + (dup ? '<span style="margin-left:auto; color:#b1432f; font-size:11px;">' + _esc(_t('동명이인', 'same name')) + '</span>' : '')
                + '</div>';
        }).join('');
        var r = el.getBoundingClientRect();
        dd.style.left = (r.left + window.scrollX) + 'px';
        dd.style.top = (r.bottom + window.scrollY + 2) + 'px';
        dd.style.minWidth = Math.max(r.width, 260) + 'px';
        dd.style.display = 'block';
    };
    var _signAcMark = function () {
        var dd = document.getElementById('doc-sign-ac');
        if (!dd) return;
        [].slice.call(dd.querySelectorAll('[data-sac]')).forEach(function (it, i) {
            it.style.background = i === _signAc.idx ? 'var(--modal-hdr-bg, #e0f5f7)' : '';
            if (i === _signAc.idx) it.scrollIntoView({ block: 'nearest' });
        });
    };
    var _signAcPick = function (i) {
        var o = _signAc.list[i], el = _signAc.el;
        _signAcHide();
        if (!o || !el) return;
        el.value = o.text;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        _signAcHide();
    };
    window._docSignAcShow = _signAcShow;
    document.addEventListener('keydown', function (e) {
        if (!_signAc.el || e.target !== _signAc.el || !_signAc.list.length) return;
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'ArrowDown') { _signAc.idx = Math.min(_signAc.list.length - 1, _signAc.idx + 1); _signAcMark(); e.preventDefault(); e.stopPropagation(); }
        else if (e.key === 'ArrowUp') { _signAc.idx = Math.max(0, _signAc.idx - 1); _signAcMark(); e.preventDefault(); e.stopPropagation(); }
        else if (e.key === 'Enter' || e.key === 'Tab') { _signAcPick(_signAc.idx); if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); } }
        else if (e.key === 'Escape') { _signAcHide(); e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('focusin', function (e) {
        var el = e.target;
        var k = el && el.getAttribute && el.getAttribute('data-doc-key');
        if (k && /\|성명$/.test(k)) { if (String(el.value || '').trim()) _signAcShow(el); }
        else if (_signAc.el) _signAcHide();
    });
    document.addEventListener('focusout', function (e) {
        if (_signAc.el && e.target === _signAc.el) setTimeout(function () { if (document.activeElement !== _signAc.el) _signAcHide(); }, 150);
    });
    // 같은 이름 경고를 누르면 그 성명 칸으로 가서 목록을 연다
    window._docSignAmbOpen = function (key) {
        var el = document.querySelector('#doc-page-body [data-doc-key="' + key + '"]');
        if (!el) return;
        el.focus();
        _signAcShow(el);
    };
    window._docSignHarvest = async function () {
        if (_sign.scanning) return;
        if (window._gwEnsureLogin) {
            var g = await window._gwEnsureLogin();
            if (!g || !g.ok) { _toast('🔒 ' + ((g && g.message) || _t('그룹웨어 로그인이 필요합니다.', 'Groupware login required.')), 'error'); return; }
        }
        _sign.scanning = true; _sign.note = ''; _signRepaintAll();
        var added = 0, done = 0;
        try {
            if (!_sign.data) {
                var cur0 = null;
                try { cur0 = await window.nasAppFile.get(window.DOC_SIGN_STORE, { json: true }); } catch (e0) { throw new Error(_t('NAS 에서 서명 사전을 못 읽었습니다 — 덮어쓰지 않으려고 멈춥니다.', 'Could not read the signature file.')); }
                _sign.data = (cur0 && cur0.people) ? cur0 : { people: {}, scanned: [] };
            }
            var lr = await fetch(BACKEND + '/gw/approval/doclist?box=all&duration=all&limit=5000');
            var lj = await lr.json();
            var docs = (lj && lj.docs) || [];
            docs.sort(function (a, b) { return String(b.draftedAt || '').localeCompare(String(a.draftedAt || '')); });
            var seen = {}; (_sign.data.scanned || []).forEach(function (x) { seen[x] = 1; });
            var todo = docs.map(function (x) { return x.id; }).filter(function (x) { return x && !seen[x]; }).slice(0, window.DOC_SIGN_SCAN.perClick);
            for (var i = 0; i < todo.length; i += window.DOC_SIGN_SCAN.batch) {
                var ids = todo.slice(i, i + window.DOC_SIGN_SCAN.batch);
                var known = Object.keys(_sign.data.people).map(function (k) { return _sign.data.people[k].img ? _sign.data.people[k].signPath : ''; }).filter(Boolean);
                var rr = await fetch(BACKEND + '/gw/approval/signers', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                                         body: JSON.stringify({ ids: ids, known: known }) });
                var rj = await rr.json();
                if (!rj || !rj.ok) throw new Error((rj && rj.message) || ('HTTP ' + rr.status));
                Object.keys(rj.people || {}).forEach(function (k) {
                    var np = rj.people[k], op = _sign.data.people[k];
                    if (!op) { if (np.img) added++; _sign.data.people[k] = np; return; }
                    // 같은 사람 — 서명·이름·부서·직함은 **결재 시각(at)이 더 늦은 쪽**으로.
                    //   ⚠️ [2026-12-01 사용자 신고 "개발3팀장이 맞는데 개발1팀 팀장으로 나온다"] 최근 문서부터 훑으므로
                    //   예전엔 뒤에 오는 **옛 문서**가 부서를 덮어써서 팀을 옮긴 사람이 옛 부서로 남았다.
                    var newer = !!np.at && (!op.at || String(np.at) > String(op.at));
                    if (!op.img && np.img) { op.img = np.img; op.signPath = np.signPath; added++; }
                    else if (newer && np.img && np.signPath !== op.signPath) { op.img = np.img; op.signPath = np.signPath; }
                    if (newer) { op.name = np.name || op.name; op.dept = np.dept || op.dept; op.position = np.position || op.position; op.at = np.at; }
                    else { op.name = op.name || np.name; op.dept = op.dept || np.dept; op.position = op.position || np.position; }
                });
                _sign.data.scanned = (_sign.data.scanned || []).concat(rj.scanned || []);
                done += ids.length;
                _sign.data.total = docs.length;
                _sign.note = _t(done + '/' + todo.length + '건', done + '/' + todo.length);
                _signRepaintAll();
            }
            // 쓰기 직전 다시 읽어 합친다 — 다른 PC 가 그 사이 모은 사람을 지우지 않게
            var cur = null;
            try { cur = await window.nasAppFile.get(window.DOC_SIGN_STORE, { json: true }); }
            catch (e1) { throw new Error(_t('NAS 를 다시 읽지 못해 저장을 멈춥니다(남이 모은 서명을 덮지 않으려고).', 'Could not re-read the signature file.')); }
            if (cur && cur.people) {
                Object.keys(cur.people).forEach(function (k) { if (!_sign.data.people[k]) _sign.data.people[k] = cur.people[k]; });
                var sset = {}; (_sign.data.scanned || []).concat(cur.scanned || []).forEach(function (x) { sset[x] = 1; });
                _sign.data.scanned = Object.keys(sset).map(Number);
            }
            _sign.data.updatedAt = new Date().toISOString();
            await window.nasAppFile.put(window.DOC_SIGN_STORE, _sign.data);
            _sign.note = '';
            _toast('✍️ ' + _t('서명 ' + added + '명을 새로 모았습니다 (문서 ' + done + '건 훑음).', added + ' new signatures.'), 'success');
        } catch (e) {
            _sign.note = '⚠️ ' + (e && e.message || e);
            _toast('⚠️ ' + _t('서명 모으기 실패: ', 'Collect failed: ') + (e && e.message || e), 'error');
            // 그때까지 모은 것은 남긴다(다시 읽어 합친 뒤) — 몇 분 훑은 게 통째로 날아가지 않게
            if (done > 0 && _sign.data) {
                try {
                    var cur2 = await window.nasAppFile.get(window.DOC_SIGN_STORE, { json: true });
                    if (cur2 && cur2.people) Object.keys(cur2.people).forEach(function (k) { if (!_sign.data.people[k]) _sign.data.people[k] = cur2.people[k]; });
                    _sign.data.updatedAt = new Date().toISOString();
                    await window.nasAppFile.put(window.DOC_SIGN_STORE, _sign.data);
                } catch (e2) { /* 못 남겼다 — 다음에 처음부터 */ }
            }
        }
        _sign.scanning = false;
        _signRepaintAll();
    };
    // 엑셀 원본저장 — 승인란 서명 그림(dataURL)을 칸 이름별로
    // 🤖 [2026-12-14 실측] AI 문답 "모델명세서 승인란 서명 다 들어갔어?" — 읽을 길이 없어 결재 문서를 찾으러 갔다.
    //    지금 모델·리비전의 승인란 네 칸 — 보이는 이름과 서명 사전에서 찾았는지(화면과 같은 _docSignFind)
    window._docSignStatus = async function (formId) {
        formId = formId || 'model-spec';
        _signLoad();
        for (var w = 0; w < 30 && _sign.loading; w++) await new Promise(function (r) { setTimeout(r, 200); });
        var LBL = { apv1: '작성-1 (PM)', apv2: '작성-2 (기구)', apv3: '검토', apv4: '승인 (팀장)' };
        var rows = ['apv1', 'apv2', 'apv3', 'apv4'].map(function (k) {
            var nm = _signNameOf(formId, k + '|성명'), r = window._docSignFind(nm);
            var st = !nm ? '성명 비어 있음' : r && r.p ? '서명 있음' : r && r.amb ? '동명이인 ' + r.amb.length + '명 — 부서를 같이 적어야 붙음' : '서명 사전에 없음';
            return { 칸: LBL[k], 성명: String(nm || '').replace(/\s+\S*(팀|부|실)\S*$/, ''), 서명: st, 일자: _signNameOf(formId, k + '|일자') || '' };
        });
        var ok = rows.filter(function (r) { return r.서명 === '서명 있음'; }).length;
        return { rows: rows, ok: ok, loaded: !!_sign.data, unit: window.mcActiveUnit || '', rev: (window._docActiveRevision ? window._docActiveRevision(formId) : '') };
    };
    window._docSignImages = function (formId) {
        var out = {};
        ['apv1', 'apv2', 'apv3', 'apv4'].forEach(function (k) {
            var r = window._docSignFind(_signNameOf(formId, k + '|성명'));
            if (r && r.p && r.p.img) out[k] = r.p.img;
        });
        return out;
    };

    // ➕ [2026-12-01 사용자 요청] 표에 사람이 줄을 더 적는다 — 줄 목록은 `d.xrows[표열쇠]`(만들 때 정한 열쇠 — 번호로 두면
    //   앞 줄을 지울 때 값이 밀린다), 칸 값은 다른 칸과 같은 fields(`x|<표열쇠>|<줄열쇠>|<열번호>`) — 엑셀·VS·출처 표시가 그대로 돈다.
    // 🧩 [2026-12-01 사용자 요청 "행 추가·삭제·이동 버튼은 모든 도표에 — 첫 열은 NO"] `kind:'table'` 표는 **전부**
    //   첫 열이 NO 이고(서식에 NO 열이 없으면 앞에 붙인다), NO 칸 ↑↓＋− 팝업으로 줄을 옮기고·더하고·뺀다.
    //   줄 순서 = 서식 줄 'f<번호>' + 사람 줄 'r…' 를 한 목록(`d.tblOrder[표열쇠]`)으로 — 서식 줄 빼기는 숨김(`d.tblHide`,
    //   칸 값은 남는다 → '↺ 빠진 기본 줄 되돌리기'). 화면·내보내기(`_docToAoa`)가 같은 `_tblRowList` 를 쓴다.
    var _xrowsList = function (formId, xid, make) {
        var d = _docData(formId);
        if (!d.xrows) { if (!make) return []; d.xrows = {}; }
        if (!d.xrows[xid]) { if (!make) return []; d.xrows[xid] = []; }
        return d.xrows[xid];
    };
    var _tblSid = function (s) {
        return (s.addRows && s.addRows.id) || s.rowsId || ('t_' + String(s.title || '').replace(/[^0-9A-Za-z가-힣]+/g, '_'));
    };
    var _tblHasNo = function (s) { return /^NO\.?$/i.test(String((s.columns || [])[0] || '').trim()); };
    // 🐛 [2026-12-14 사용자 신고 — PRODUCT SPEC 표 맨 위에 'NO' 만 있는 빈 줄 + 진짜 머리글이 1번 줄]
    //    PRODUCT SPEC(js/76)은 열 이름(columns)이 비어 있고 **첫 서식 줄이 머리글**이다(원본 .docx 표 그대로).
    //    그런 표는 빈 머리글 줄을 그리지 않고 첫 줄을 머리글로 — NO 칸은 'NO', 번호는 그다음 줄부터 1, 옮기기·빼기 없음.
    var _tblHeadIn = function (s) {
        if ((s.columns || []).length || !(s.rows || []).length) return false;
        var c0 = s.rows[0].cells || [];
        // 머리글 줄 = 칸이 전부 글자이거나, 적는 칸이 '…Label'(고객사마다 다른 머리글 이름, 예 Cover 의 Customer PN 칸)뿐인 줄.
        //   Viewing Angle·타이밍 표처럼 첫 줄이 값 줄이면 머리글로 안 본다.
        return c0.length > 0 && c0.some(function (c) { return c.fixed !== undefined; })
            && c0.every(function (c) { return c.fixed !== undefined || /Label$/i.test(String(c.key || '')); });
    };
    var _tblRows = function (formId, s) {
        var d = _docData(formId), sid = _tblSid(s);
        var all = (s.rows || []).map(function (r, i) { return 'f' + i; }).concat(_xrowsList(formId, sid, false));
        var ord = ((d.tblOrder || {})[sid] || []).filter(function (id) { return all.indexOf(id) >= 0; });
        all.forEach(function (id) {
            if (ord.indexOf(id) >= 0) return;
            // 처음 보는 서식 줄은 바로 앞 서식 줄 뒤에(서식이 줄을 늘려도 제자리), 사람 줄은 맨 뒤
            var m = /^f(\d+)$/.exec(id), at = -1;
            if (m) for (var k = +m[1] - 1; k >= 0 && at < 0; k--) at = ord.indexOf('f' + k);
            if (m && at >= 0) ord.splice(at + 1, 0, id); else if (m) ord.unshift(id); else ord.push(id);
        });
        var hide = (d.tblHide || {})[sid] || {};
        if (_tblHeadIn(s)) { ord = ord.filter(function (id) { return id !== 'f0'; }); ord.unshift('f0'); delete hide.f0; }   // 머리글 줄은 늘 맨 위·숨김 없음
        return { sid: sid, all: ord, vis: ord.filter(function (id) { return !hide[id]; }),
                 hidden: ord.filter(function (id) { return hide[id]; }).length };
    };
    var _xrowsBaseNo = function (s) {
        var mx = 0;
        (s.rows || []).forEach(function (r) { var n = parseInt(r.cells[0] && r.cells[0].fixed, 10); if (n > mx) mx = n; });
        return mx;
    };
    // 화면·내보내기가 같이 쓰는 줄 목록 — [{ id, fixed:서식줄|null, no:NO 칸 글 }]
    var _tblRowList = function (formId, s) {
        var R = _tblRows(formId, s), hasNo = _tblHasNo(s), base = _xrowsBaseNo(s), nUser = 0, headIn = _tblHeadIn(s);
        return R.vis.map(function (id, i) {
            var m = /^f(\d+)$/.exec(id), fr = m ? s.rows[+m[1]] : null;
            if (headIn && id === 'f0') return { id: id, fixed: fr, no: 'NO', head: true };
            var no = hasNo ? (fr ? String(fr.cells[0].fixed == null ? '' : fr.cells[0].fixed) : String(base + (++nUser))) : String(headIn ? i : i + 1);
            return { id: id, fixed: fr, no: no };
        });
    };
    var _tblRowOps = function (formId, s, id) {
        return function () {
            var R = _tblRows(formId, s), sid = R.sid, vis = R.vis, i = vis.indexOf(id);
            if (i < 0) return {};
            var d = _docData(formId);
            var key = function (x) { return 'x:' + formId + ':' + sid + ':' + x; };
            var save = function () { d.tblOrder = d.tblOrder || {}; d.tblOrder[sid] = R.all; _markDirty(); window._docRender(); };
            var swap = function (j) {
                var a = R.all.indexOf(vis[i]), b = R.all.indexOf(vis[j]), t = R.all[a];
                R.all[a] = R.all[b]; R.all[b] = t; save(); return key(id);
            };
            var top = _tblHeadIn(s) ? 1 : 0;   // 머리글 줄 위로는 못 올린다
            return {
                up: i > top ? function () { return swap(i - 1); } : null,
                down: i < vis.length - 1 ? function () { return swap(i + 1); } : null,
                add: function () {
                    var xl = _xrowsList(formId, sid, true), nr = _xrowNewId(xl);
                    xl.push(nr);
                    _tblDupRow(formId, s, sid, id, nr);
                    R.all.splice(R.all.indexOf(id) + 1, 0, nr); save(); return key(nr);
                },
                del: function () {
                    if (id.charAt(0) === 'f') {
                        var fr = s.rows[+id.slice(1)], has = fr && fr.cells.some(function (c) { return c.key && _hasOwn(formId, c.key); });
                        if (has && !confirm(_t('이 줄을 표에서 뺄까요? 적어 둔 값은 남고 "↺ 빠진 기본 줄 되돌리기"로 다시 보입니다.',
                                               'Hide this row? Values are kept — restore with "Restore hidden rows".'))) return null;
                        d.tblHide = d.tblHide || {}; d.tblHide[sid] = d.tblHide[sid] || {}; d.tblHide[sid][id] = 1;
                        save(); return null;
                    }
                    window._docXrowDel(formId, sid, id); return null;
                }
            };
        };
    };
    // 📑 [2026-12-01 사용자 요청 "행추가 하면 선택한 행과 동일하게 복제 — 항목 끝에 번호만 늘려주고"]
    //   새 줄은 고른 줄의 **칸 모양**(라벨·날짜·첨부)을 물려받고(`d.xtpl[표][새줄] = 서식줄`), 보이던 값을 그대로 옮긴다.
    //   항목(첫 칸) 끝 숫자는 표 안 같은 앞말 중 가장 큰 번호 +1 (AD F/W VER2 → VER3), 숫자가 없으면 ' 2' 를 붙인다.
    //   ⚠️ 첨부는 옮기지 않는다 — 첨부 ✕ 가 NAS 파일까지 지우므로, 두 줄이 한 파일을 가리키면 한쪽 삭제에 다른 쪽이 깨진다.
    var _tblTplOf = function (d, s, sid, rid) {
        var t = /^f\d+$/.test(rid) ? rid : ((d.xtpl || {})[sid] || {})[rid];
        var m = t && /^f(\d+)$/.exec(t);
        return m ? { id: t, row: s.rows[+m[1]] } : null;
    };
    var _tblCellText = function (formId, s, sid, rid, ci, ctx) {
        var d = _docData(formId), m = /^f(\d+)$/.exec(rid);
        if (m) {
            var c = (s.rows[+m[1]] || { cells: [] }).cells[ci];
            if (!c || c.attach || c.sign) return '';
            if (c.fixed !== undefined) return String(c.fixed == null ? '' : c.fixed);
            if (_hasOwn(formId, c.key)) return String(d.fields[c.key] == null ? '' : d.fields[c.key]);
            return c.from ? String((_autoOf(ctx, c.from) || {}).v || '') : '';
        }
        var v = d.fields['x|' + sid + '|' + rid + '|' + ci];
        return v == null ? '' : String(v);
    };
    var _tblDupRow = function (formId, s, sid, src, nr) {
        var d = _docData(formId), hasNo = _tblHasNo(s), ctx = _ctx(), c0 = hasNo ? 1 : 0;
        var tpl = _tblTplOf(d, s, sid, src);
        if (tpl) { d.xtpl = d.xtpl || {}; d.xtpl[sid] = d.xtpl[sid] || {}; d.xtpl[sid][nr] = tpl.id; }
        for (var ci = c0; ci < s.columns.length; ci++) {
            var tc = tpl && tpl.row.cells[ci];
            if (tc && (tc.attach || tc.sign)) continue;
            var v = _tblCellText(formId, s, sid, src, ci, ctx);
            if (ci === c0) {
                var mm = /^(.*?)(\d+)(\s*)$/.exec(v), pre = mm ? mm[1] : (v ? v + ' ' : ''), mx = mm ? +mm[2] : 1;
                if (v) {
                    _tblRows(formId, s).all.forEach(function (rid) {
                        var t = _tblCellText(formId, s, sid, rid, c0, ctx), q = /^(.*?)(\d+)\s*$/.exec(t);
                        if (q && q[1].trim() === pre.trim() && +q[2] > mx) mx = +q[2];
                    });
                    v = pre + (mx + 1);
                }
            }
            if (String(v).trim()) d.fields['x|' + sid + '|' + nr + '|' + ci] = v;
        }
    };
    // 💬 [2026-12-01 사용자 요청 "셀 크기를 넘기면 말풍선"] 칸 글·입력칸 값이 칸보다 길 때만 title 을 단다(마우스를 올리는 순간 잰다).
    //   capture 로 먼저 달아야 앱 공용 말풍선(#app-tip)이 그 title 을 읽는다. 짧은 칸엔 말풍선이 안 뜬다.
    document.addEventListener('mouseover', function (e) {
        var el = e.target && e.target.closest && e.target.closest('#doc-page-body .doc-clip, #doc-page-body input.doc-in');
        if (!el) return;
        var txt = el.tagName === 'INPUT' ? el.value : el.textContent;
        var over = el.scrollWidth > el.clientWidth + 1;
        if (over && txt) { el.title = txt; el.setAttribute('data-clip-tip', '1'); }
        else if (el.getAttribute('data-clip-tip')) { el.removeAttribute('title'); el.removeAttribute('data-clip-tip'); }
    }, true);
    window._docTblUnhide = function (formId, sid) {
        var d = _docData(formId);
        if (d.tblHide) delete d.tblHide[sid];
        _markDirty(); window._docRender();
    };
    // 표 한 줄 — NO 칸(팝업 입구) + 칸들. 서식 줄은 서식대로, 사람 줄은 글칸.
    var _tblRowHtml = function (form, s, row, ctx) {
        var sid = _tblSid(s), hasNo = _tblHasNo(s), d = _docData(form.id);
        var rk = 'x:' + form.id + ':' + sid + ':' + row.id;
        if (row.head) {   // 머리글 줄(첫 서식 줄) — 옮기기·빼기 없음, 칸은 머리글 모양(적는 머리글 칸은 입력칸 그대로)
            return '<tr>' + '<th style="width:44px;">NO</th>' + row.fixed.cells.map(function (c) {
                if (c.fixed !== undefined) return '<th>' + _esc(c.fixed) + '</th>';
                var own0 = _hasOwn(form.id, c.key), a0 = _autoOf(ctx, c.from);
                return _inputCell(form.id, c.key, own0 ? d.fields[c.key] : a0.v, own0, a0.src, c.hint, 0, false)
                    .replace('<td', '<td class="doc-lab"').replace('<input type="text"', '<input type="text" style="text-align:center; font-weight:bold;"');
            }).join('') + '</tr>';
        }
        _rowOpsReg[rk] = _tblRowOps(form.id, s, row.id);
        var h = '<tr>' + _rowNoHtml(row.no, rk);
        // 📐 [2026-12-01 사용자 요청] 승인란 성명은 가운데
        var center = s.signs ? ' style="text-align:center;"' : '';
        if (row.fixed) {
            row.fixed.cells.forEach(function (c, ci) {
                if (hasNo && ci === 0) return;
                if (c.fixed !== undefined) { h += '<td class="doc-lab" style="text-align:center;">' + _esc(c.fixed) + '</td>'; return; }
                if (c.attach) { h += _attCellHtml(form.id, c.attach); return; }
                if (c.sign) { h += '<td class="doc-sign" data-sign-of="' + _esc(c.sign) + '" style="text-align:center; vertical-align:middle; height:49px;">'   // 서명 그림(최대 40px + 칸 여백 8 + 선 1 — 실측) 없는 줄도 같은 높이(2026-12-02, 칸 높이는 여백 포함)
                                + _signCellInner(form.id, c.sign) + '</td>'; return; }
                var own = _hasOwn(form.id, c.key), a = _autoOf(ctx, c.from);
                var cell = _inputCell(form.id, c.key, own ? d.fields[c.key] : a.v, own, a.src, c.hint, 0, !!c.date);
                if (center && !c.date) cell = cell.replace('<input type="text"', '<input type="text"' + center);
                h += cell;
            });
        } else {
            var tpl = _tblTplOf(d, s, sid, row.id);
            for (var ci = hasNo ? 1 : 0; ci < s.columns.length; ci++) {
                var k = 'x|' + sid + '|' + row.id + '|' + ci;
                var v = d.fields[k] == null ? '' : d.fields[k];
                var tc = tpl && tpl.row.cells[ci];
                if (tc && tc.attach) { h += _attCellHtml(form.id, k); continue; }
                if (tc && tc.fixed !== undefined) {
                    h += '<td class="doc-lab"><input type="text" class="doc-in' + (v ? ' own' : '') + '" style="text-align:center; font-weight:bold;"'
                       + ' value="' + _esc(v) + '" data-doc-key="' + _esc(k) + '"></td>';
                    continue;
                }
                if (tc && tc.date) {
                    h += '<td>' + _dateWrap('<input type="text" value="' + _esc(v) + '"' + _dateAttrs() + ' data-doc-key="' + _esc(k)
                       + '" class="doc-in' + (v ? ' own' : '') + '">') + '</td>';
                    continue;
                }
                h += '<td><input type="text" class="doc-in' + (v ? ' own' : '') + '"' + center + ' value="' + _esc(v) + '" data-doc-key="' + _esc(k) + '"></td>';
            }
        }
        if (s.extraCols) {
            var api = _docRenderApi(form, ctx);
            // 덧열 칸 — 글자 = 계산 칸(from), { key } = 적을 수 있는 칸(서식 `fieldOf` 가 자동값을 준다)
            (s.extraCols.froms(row.id) || []).forEach(function (fr) {
                h += !fr ? '<td></td>' : (typeof fr === 'object' ? api.inp(fr.key, { align: fr.align || 'center' }) : api.calc(fr, { align: 'center' }));
            });
        }
        return h + '</tr>';
    };
    var _tblHtml = function (form, s, ctx) {
        var hasNo = _tblHasNo(s), headIn = _tblHeadIn(s), ncol = (headIn ? s.rows[0].cells.length : s.columns.length) + (hasNo ? 0 : 1);
        var h = '';
        if (s.colWidths || !hasNo) h += '</table><table class="doc-t" style="table-layout:fixed; width:100%;">';
        // 열 이름이 없는 표(PRODUCT SPEC)는 'NO' 만 있는 빈 머리글 줄을 그리지 않는다
        // 덧열 머리글 — 글자 또는 { t, width, solo }(solo = 묶음 밖 열, 예: 비고). extraCols.group() 이 글을 주면
        //  원본 엑셀처럼 두 줄 머리글(위 = 묶음 이름, 아래 = 열 이름)로 그린다(2026-12-23 개발발의서 참여 인력)
        var exH = s.extraCols ? (s.extraCols.heads() || []).map(function (x) { return typeof x === 'object' ? x : { t: x }; }) : [];
        var exIn = exH.filter(function (x) { return !x.solo; }), grp = exIn.length && s.extraCols.group ? s.extraCols.group() : '';
        var rs = grp ? ' rowspan="2"' : '';
        var exTh = function (x) { var w = x.width || s.extraCols.width; return '<th' + (x.solo ? rs : '') + ' style="' + (w ? 'width:' + w + ';' : '') + '">' + _esc(x.t) + '</th>'; };
        if (grp) h += '<colgroup>' + (hasNo ? '' : '<col style="width:44px;">')   // 고정 배치는 첫 줄로 폭을 정한다 — 묶음 칸이 있으면 열마다 따로 준다
            + s.columns.map(function (c, ci) { var w = s.colWidths && s.colWidths[ci]; return '<col' + (w ? ' style="width:' + w + ';"' : '') + '>'; }).join('')
            + exH.map(function (x) { var w = x.width || s.extraCols.width; return '<col' + (w ? ' style="width:' + w + ';"' : '') + '>'; }).join('') + '</colgroup>';
        if (!headIn && (s.columns || []).length) h += '<tr>' + (hasNo ? '' : '<th' + rs + ' style="width:44px;">NO</th>') + s.columns.map(function (c, ci) {
            var w = s.colWidths && s.colWidths[ci];
            return '<th' + rs + (w ? ' style="width:' + w + ';"' : '') + '>' + _esc(c) + '</th>';
        }).join('') + (grp ? '<th colspan="' + exIn.length + '">' + _esc(grp) + '</th>' + exH.filter(function (x) { return x.solo; }).map(exTh).join('') + '</tr><tr>' + exIn.map(exTh).join('')
                           : exH.map(exTh).join('')) + '</tr>';
        var list = _tblRowList(form.id, s);
        list.forEach(function (row) { h += _tblRowHtml(form, s, row, ctx); });
        // 🧮 [2026-12-09] 덧열(계산 칸) 합계 줄 — 서식이 from 목록을 준다
        if (s.extraCols && typeof s.extraCols.foot === 'function' && list.length) {
            var ap = _docRenderApi(form, ctx), ft = s.extraCols.foot(list.map(function (r) { return r.id; })) || {};
            h += '<tr class="doc-sum-row"><td class="doc-lab" colspan="' + ncol + '" style="text-align:center;">' + _esc(ft.label || '') + '</td>'
               + (ft.froms || []).map(function (fr) { return fr ? ap.calc(fr, { align: 'center' }) : '<td></td>'; }).join('') + '</tr>';
        }
        var R = _tblRows(form.id, s);
        if (!list.length) h += _rowAddHtml(ncol, "window._docXrowAdd('" + _esc(form.id) + "','" + _esc(R.sid) + "')",
                                           _t((s.addRows && s.addRows.label) || '행 추가', 'Add row'));
        if (R.hidden) h += '<tr class="doc-noprint"><td colspan="' + ncol + '" style="border:none; padding:6px 0 0;">'
            + '<a href="#" onclick="window._docTblUnhide(\'' + _esc(form.id) + '\',\'' + _esc(R.sid) + '\');return false;"'
            + ' style="color:var(--ui-accent, #00707d); font-size:11.5px;">↺ ' + _esc(_t('빠진 기본 줄 ' + R.hidden + '개 되돌리기', 'Restore ' + R.hidden + ' hidden rows')) + '</a></td></tr>';
        if (s.signs) h += '<tr class="doc-noprint"><td colspan="' + ncol + '" style="border:none; padding:6px 0 0;">'
            + '<span id="doc-sign-status" style="font-size:11px; color:#888;">' + _signStatusHtml() + '</span></td></tr>';
        return h;
    };
    // 🔢 [2026-12-08] 새 줄 번호 — 시각만 쓰면 **같은 밀리초에 두 줄**을 넣을 때(기존 문서 불러오기) 번호가 같아져
    //    둘째가 첫째 줄을 덮어썼다(dev-docs 하네스 '파일에만 있는 두 사람' → 1줄). 목록에 없는 번호가 나올 때까지 꼬리를 붙인다.
    var _xrowNewId = function (list) {
        var base = 'r' + Date.now().toString(36), id = base, n = 0;
        while ((list || []).indexOf(id) >= 0) id = base + (++n).toString(36);
        return id;
    };
    window._docXrowAdd = function (formId, xid) {
        var list = _xrowsList(formId, xid, true);
        list.push(_xrowNewId(list));
        _markDirty(); window._docRender();
    };
    window._docXrowDel = function (formId, xid, rid) {
        var list = _xrowsList(formId, xid, false), i = list.indexOf(rid);
        if (i < 0) return;
        var d = _docData(formId), pre = 'x|' + xid + '|' + rid + '|';
        var has = Object.keys(d.fields).some(function (k) { return k.indexOf(pre) === 0 && String(d.fields[k] || '').trim(); });
        if (has && !confirm(_t('이 줄을 뺄까요? 적어 둔 값도 같이 지워집니다.', 'Remove this row and its values?'))) return;
        Object.keys(d.fields).forEach(function (k) { if (k.indexOf(pre) === 0) delete d.fields[k]; });
        list.splice(i, 1);
        if (d.xtpl && d.xtpl[xid]) delete d.xtpl[xid][rid];
        if (d.tblOrder && d.tblOrder[xid]) d.tblOrder[xid] = d.tblOrder[xid].filter(function (x) { return x !== rid; });
        _markDirty(); window._docRender();
    };
    // 표의 사람이 더한 줄(화면 순서) — 원본 양식 출력·하네스가 읽는다
    window._docXrowsValues = function (formId, s) {
        if (!s) return [];
        var d = _docData(formId), sid = _tblSid(s), hasNo = _tblHasNo(s);
        return _tblRowList(formId, s).filter(function (r) { return !r.fixed; }).map(function (r) {
            var row = [r.no];
            for (var ci = hasNo ? 1 : 0; ci < s.columns.length; ci++) row.push(d.fields['x|' + sid + '|' + r.id + '|' + ci] || '');
            return row;
        });
    };
    // 내보내기(`_docToAoa`) — 화면과 같은 줄 순서·NO 열. 첫 줄은 머리글.
    window._docTblAoa = function (formId, s, cellVal) {
        var hasNo = _tblHasNo(s), d = _docData(formId), sid = _tblSid(s);
        var ex = s.extraCols, ctxE = ex ? window._dgCollect() : null;
        var noCols = !(s.columns || []).length, out = (_tblHeadIn(s) || noCols) ? [] : [(hasNo ? [] : ['NO']).concat(s.columns.slice(), ex ? (ex.heads() || []).map(function (x) { return typeof x === 'object' ? x.t : x; }) : [])];
        if (noCols && !_tblHeadIn(s)) out.noHead = true;   // 머리글 없는 표 — 첫 줄도 값 줄
        _tblRowList(formId, s).forEach(function (r) {
            var row = [r.no];
            if (r.fixed) r.fixed.cells.forEach(function (c, ci) { if (!(hasNo && ci === 0)) row.push(cellVal(c)); });
            else for (var ci = hasNo ? 1 : 0; ci < s.columns.length; ci++) row.push(d.fields['x|' + sid + '|' + r.id + '|' + ci] || '');
            if (ex) (ex.froms(r.id) || []).forEach(function (fr) {
                if (fr && typeof fr === 'object') { var ef = _findField(formId, fr.key) || {}; row.push(_hasOwn(formId, fr.key) ? d.fields[fr.key] : _autoOf(ctxE, ef.from).v); }
                else row.push(fr ? _autoOf(ctxE, fr).v : '');
            });
            out.push(row);
        });
        if (ex && typeof ex.foot === 'function' && out.length > 1) {
            var ft = ex.foot(_tblRowList(formId, s).map(function (r) { return r.id; })) || {}, fr0 = [ft.label || ''];
            for (var z = 1; z < (hasNo ? 0 : 1) + s.columns.length; z++) fr0.push('');
            out.push(fr0.concat((ft.froms || []).map(function (fr) { return fr ? _autoOf(ctxE, fr).v : ''; })));
        }
        return out;
    };

    // 🔌 [2026-11-24] 칸 값 대조 — 서식 파일이 `DOC_CELL_CHECK[서식id](칸, 값)` 으로 경고 글을 돌려주면 칸 아래에 붙인다
    //    (js/76 PRODUCT SPEC: 적힌 커넥터 품번·제조사가 BOM 과 다르면 BOM 값을 보여 준다). 고치지는 않는다 — 사람이 본다.
    var _cellCheckHtml = function (id, key, value) {
        var fn = window.DOC_CELL_CHECK && window.DOC_CELL_CHECK[id];
        if (typeof fn !== 'function') return '';
        var w = '';
        try { w = fn(key, value) || ''; } catch (e) { w = ''; }
        return w ? '<div class="doc-src doc-warn doc-noprint" style="color:#b1432f;">⚠️ ' + _esc(w) + '</div>' : '';
    };

    // ── ✍️ 2단계 [2026-11-26 사용자 요청] 작성 보기의 책상 — 왼쪽 목차 · 종이 · 오른쪽 여백 메모 ──
    //   목차 = 종이 안 장 제목(.doc-sec)을 **그린 뒤 DOM 에서** 읽어 만든다(서식 데이터를 따로 훑지 않는다 —
    //          점검표 시트 제목처럼 kind 마다 다르게 그려지는 제목도 그대로 잡힌다). 누르면 그 장으로 이동,
    //          ▸/▾ 는 그 장 제목의 접기 버튼을 **그대로 누른다**(접기 상태는 기존 `_docState` 한 곳).
    //   여백 메모 = 커서가 들어간 칸의 출처(.doc-src-field)·칸 경고(.doc-warn)를 **복사해** 그 칸 높이에 띄운다.
    //          ↺ 앱 값으로 링크도 같은 HTML 이라 그대로 동작한다. 칸 안의 원본 글은 숨겨 둘 뿐 지우지 않는다.
    //   폭이 모자라면 목차부터 빼고, 더 모자라면 여백도 빼서 1단계(칸 아래 쪽지)로 돌아간다 — 클래스 둘
    //   (`doc-has-outline`·`doc-has-memo`)만 바꾸고 다시 그리지 않는다.
    //   ⚠️ 점검 보기에선 목차·여백을 CSS 로 숨긴다(예전 화면 그대로).
    var DOC_DESK = { outlineW: 176, memoW: 224, gap: 14, paperMin: 860 };   // 수치는 데이터 — 화면 폭 판정에만 쓴다
    var _docDeskFit = function (body) {
        if (!body) return;
        var write = body.classList.contains('doc-mode-write');
        var w = body.clientWidth - 32;
        var memoRoom = write && w >= DOC_DESK.paperMin + DOC_DESK.gap + DOC_DESK.memoW;
        // 👆 [2026-12-09 사용자 요청 "오른쪽 여백도 목차처럼 접고 펴기"] 여백을 접으면 그 자리만큼 목차가 들어갈 수 있다
        var mgFold = memoRoom && !!(window._pdOutlineFoldGet && window._pdOutlineFoldGet('docmemo'));
        var memo = memoRoom && !mgFold;
        var outl = memo ? (w >= DOC_DESK.paperMin + DOC_DESK.gap * 2 + DOC_DESK.memoW + DOC_DESK.outlineW)
                        : (mgFold && w >= DOC_DESK.paperMin + DOC_DESK.gap + DOC_DESK.outlineW);
        // 👆 [2026-12-09 사용자 요청 "문서 목차도 접고 펴기"] 넓을 때도 사람이 접는다 — 기억은 js/103 공용(`gantt_pd_outline_fold_v1`.doc)
        var fold = outl && !!(window._pdOutlineFoldGet && window._pdOutlineFoldGet('doc'));
        body.classList.toggle('doc-has-memo', memo);
        body.classList.toggle('doc-has-outline', outl && !fold);
        body.classList.toggle('doc-ol-folded', fold);
        body.classList.toggle('doc-mg-folded', mgFold);
    };
    // 목차 ◂ 접기 / 종이 제목 줄의 `목차 ▸` 펴기 — 목차를 다시 그려도 그대로 듣게 문서 한 곳에서 받는다
    document.addEventListener('click', function (e) {
        var b = e.target && e.target.closest && e.target.closest('[data-doc-ol-hide], [data-doc-ol-show], [data-doc-mg-hide], [data-doc-mg-show]');
        if (!b || !window._pdOutlineFoldSet) return;
        e.preventDefault(); e.stopPropagation();
        if (b.hasAttribute('data-doc-mg-hide') || b.hasAttribute('data-doc-mg-show')) window._pdOutlineFoldSet('docmemo', b.hasAttribute('data-doc-mg-hide'));
        else window._pdOutlineFoldSet('doc', b.hasAttribute('data-doc-ol-hide'));
        _docDeskFit(document.getElementById('doc-page-body'));
    }, true);
    var _docSecText = function (sec) {
        var sp = sec.querySelector('span');
        if (!sp) return (sec.textContent || '').trim();
        return ((sp.firstChild && sp.firstChild.nodeType === 3) ? sp.firstChild.textContent : sp.textContent).trim();
    };
    // 📅 [2026-11-30] 다른 칸으로 계산되는 기간 칸(사람이 안 고친 것)을 그 자리에서 다시 채운다 — 통째로 다시 그리면 포커스가 날아간다
    var _docRefreshCalc = function (body, formId) {
        var ctx0 = null;
        [].slice.call(body.querySelectorAll('[data-doc-range-td]')).forEach(function (td) {
            var k = td.getAttribute('data-doc-range-td');
            var f = _findField(formId, k);
            if (!f || !f.from || _hasOwn(formId, k)) return;
            if (!ctx0) ctx0 = window._dgCollect ? window._dgCollect() : {};
            var a = _autoOf(ctx0, f.from), pr = String(a.v || '').split('~');
            var ins = td.querySelectorAll('[data-doc-range]');
            if (ins[0] && document.activeElement !== ins[0]) ins[0].value = _firstYmd(pr[0]);
            if (ins[1] && document.activeElement !== ins[1]) ins[1].value = _firstYmd(pr[1]);
            var sd = td.querySelector('[data-doc-src]');
            if (sd) { sd.setAttribute('data-doc-src', a.src || ''); sd.innerHTML = _srcFieldHtml(formId, k, false, a.src); }
        });
        [].slice.call(body.querySelectorAll('[data-doc-calc]')).forEach(function (td) {
            var k = td.getAttribute('data-doc-calc'), f = _findField(formId, k);
            if (!f || !f.from) return;
            if (!ctx0) ctx0 = window._dgCollect ? window._dgCollect() : {};
            var a = _autoOf(ctx0, f.from);
            var sv = td.querySelector('.doc-calc-v'); if (sv) sv.textContent = a.v || '';
            var sd = td.querySelector('[data-doc-src]');
            if (sd) { sd.setAttribute('data-doc-src', a.src || ''); sd.innerHTML = _srcFieldHtml(formId, k, false, a.src); }
        });
        // 🧾 서식이 그린 계산 칸(`_docRenderApi().calc`) — 칸 등록 없이 from 으로 바로
        [].slice.call(body.querySelectorAll('[data-doc-calc-from]')).forEach(function (td) {
            if (!ctx0) ctx0 = window._dgCollect ? window._dgCollect() : {};
            var a = _autoOf(ctx0, td.getAttribute('data-doc-calc-from'));
            var sv = td.querySelector('.doc-calc-v'); if (sv && sv.textContent !== (a.v || '')) sv.textContent = a.v || '';
        });
        // 자동값이 다른 칸에 따라 바뀌는 입력칸(서식 칸 `live:true`) — 사람이 안 적은 칸만 새 자동값으로
        [].slice.call(body.querySelectorAll('input[data-doc-key]')).forEach(function (el) {
            var k = el.getAttribute('data-doc-key'), f = _findField(formId, k);
            if (!f || !f.live || _hasOwn(formId, k) || document.activeElement === el) return;
            if (!ctx0) ctx0 = window._dgCollect ? window._dgCollect() : {};
            var v = _autoOf(ctx0, f.from).v || '';
            if (el.value !== v) el.value = v;
        });
    };
    var _docDeskSetup = function (body, formId) {
        var paper = body.querySelector('.doc-paper');
        var nav = body.querySelector('.doc-outline');
        var margin = body.querySelector('.doc-margin');
        if (!paper || !nav || !margin) return;
        _docDeskFit(body);

        // ── 목차 ──
        var secs = [].slice.call(paper.querySelectorAll('.doc-sec'));
        // ⌨️ [2026-11-30 사용자 요청] 단축키 안내는 목차 머리에 — 예전엔 없앤 ✍️ 작성 버튼의 말풍선에만 있었다.
        var oh = '<div class="doc-ol-head">' + _esc(_t('목차', 'Contents'))
               + '<button type="button" class="pd-ol-fold doc-ol-hide" data-doc-ol-hide title="' + _esc(_t('목차 접기', 'Hide contents')) + '">◂</button>'
               + '<div class="doc-ol-keys" title="' + _esc(_t('Enter = 다음 칸 · Shift+Enter = 앞 칸 · 긴 글 칸은 Ctrl+Enter 로 다음 칸(Enter 는 줄바꿈) · 출처는 칸에 커서를 두면 오른쪽 여백에',
                   'Enter = next field · Shift+Enter = previous · in long text Ctrl+Enter moves on (Enter = new line) · sources show in the right margin for the focused field')) + '">'
               + _esc(_t('Enter 다음 칸 · Shift+Enter 앞 칸', 'Enter next · Shift+Enter prev')) + '<br>'
               + _esc(_t('긴 글 칸은 Ctrl+Enter', 'Ctrl+Enter in long text')) + '</div></div>'
               + '<div class="doc-ol-row"><span class="doc-ol-caret"></span>'
               + '<a href="#" class="doc-ol-item doc-ol-top" data-doc-ol="-1">' + _esc(_t('문서 처음', 'Top')) + '</a></div>';
        secs.forEach(function (sec, i) {
            sec.setAttribute('data-doc-sec-i', String(i));
            var sub = sec.classList.contains('doc-sec-sub');
            var col = sec.classList.contains('doc-sec-collapsed');
            var hasBtn = !!sec.querySelector('button');
            oh += '<div class="doc-ol-row' + (sub ? ' sub' : '') + '">'
                + (hasBtn ? '<button class="doc-ol-caret" data-doc-ol-fold="' + i + '" title="'
                    + _esc(col ? _t('펼치기', 'Expand') : _t('접기', 'Collapse')) + '">' + (col ? '▶' : '▼') + '</button>'
                          : '<span class="doc-ol-caret"></span>')
                + '<a href="#" class="doc-ol-item' + (col ? ' collapsed' : '') + '" data-doc-ol="' + i + '">'
                + _esc(_docSecText(sec)) + '</a></div>';
        });
        nav.innerHTML = oh;
        nav.onclick = function (e) {
            var f = e.target.closest && e.target.closest('[data-doc-ol-fold]');
            if (f) {
                e.preventDefault();
                var s = secs[Number(f.getAttribute('data-doc-ol-fold'))];
                var b = s && s.querySelector('button');
                if (b) b.click();             // 기존 접기 함수 그대로(다시 그리면 목차도 새로 만들어진다)
                return;
            }
            var a = e.target.closest && e.target.closest('[data-doc-ol]');
            if (!a) return;
            e.preventDefault();
            var n = Number(a.getAttribute('data-doc-ol'));
            if (n < 0) { body.scrollTop = 0; return; }
            var t = secs[n];
            if (t) body.scrollTop += t.getBoundingClientRect().top - body.getBoundingClientRect().top - 12;
        };
        var markActive = function () {
            var top = body.getBoundingClientRect().top + 40, cur = -1;
            for (var i = 0; i < secs.length; i++) {
                if (secs[i].getClientRects().length && secs[i].getBoundingClientRect().top <= top) cur = i;
            }
            [].forEach.call(nav.querySelectorAll('.doc-ol-item'), function (a) {
                a.classList.toggle('active', Number(a.getAttribute('data-doc-ol')) === cur);
            });
        };
        body.onscroll = markActive;       // 이 본문 상자의 스크롤은 여기 한 곳만 쓴다
        markActive();

        // ── 여백 메모 ──
        var memo = margin.querySelector('.doc-memo');
        var ownCells = function () {
            return [].slice.call(paper.querySelectorAll('.doc-in.own')).filter(function (el) { return el.getClientRects().length > 0; });
        };
        var warnCells = function () {
            return [].slice.call(paper.querySelectorAll('.doc-warn')).map(function (w) { return w.closest('td'); })
                .filter(function (td) { return td && td.getClientRects().length > 0; });
        };
        var renderSummary = function () {
            var no = ownCells().length, nw = warnCells().length;
            var sh = '<div class="doc-mg-sum">'
                + '<button type="button" class="pd-ol-fold doc-mg-hide" data-doc-mg-hide title="' + _esc(_t('수정·확인 접기', 'Hide review panel')) + '">▸</button>'
                + '<a href="#" data-doc-jump="own"' + (no ? '' : ' class="off"') + ' title="' + _esc(_t('누를 때마다 다음 칸으로', 'Next on each click')) + '">✏️ '
                + _esc(_t('직접 고친 칸', 'Edited')) + ' <b>' + no + '</b></a>'
                + '<a href="#" data-doc-jump="warn"' + (nw ? '' : ' class="off"') + ' title="' + _esc(_t('누를 때마다 다음 칸으로', 'Next on each click')) + '">⚠️ '
                + _esc(_t('확인할 칸', 'Warnings')) + ' <b>' + nw + '</b></a>'
                + '</div>';
            var old = margin.querySelector('.doc-mg-sum');
            if (old) old.outerHTML = sh; else margin.insertAdjacentHTML('afterbegin', sh);
        };
        renderSummary();
        var jumpIdx = { own: -1, warn: -1 };
        margin.onclick = function (e) {
            var j = e.target.closest && e.target.closest('[data-doc-jump]');
            if (!j) return;
            e.preventDefault();
            var kind = j.getAttribute('data-doc-jump');
            var list = kind === 'own' ? ownCells() : warnCells();
            if (!list.length) return;
            jumpIdx[kind] = (jumpIdx[kind] + 1) % list.length;
            var el = list[jumpIdx[kind]];
            var inp = (el.matches && el.matches('input,textarea')) ? el : el.querySelector('input,textarea');
            body.scrollTop += el.getBoundingClientRect().top - body.getBoundingClientRect().top - body.clientHeight / 3;
            if (inp) { try { inp.focus({ preventScroll: true }); } catch (er) { inp.focus(); } }
        };
        var showMemo = function (td) {
            var src = td.querySelector('.doc-src-field');
            var warns = [].slice.call(td.querySelectorAll('.doc-warn'));
            var srcHtml = src ? src.innerHTML.replace(/&nbsp;/g, '').trim() : '';
            if (!srcHtml && !warns.length) { memo.style.display = 'none'; return; }
            var prev = td.previousElementSibling;
            var lab = (prev && prev.classList.contains('doc-lab')) ? (prev.textContent || '').trim() : '';
            if (!lab) {                       // 표 칸이면 같은 열 머리글
                var tbl = td.closest('table'), tr0 = tbl && tbl.rows[0];
                var th = tr0 && tr0.cells[td.cellIndex];
                if (th && th.tagName === 'TH') lab = (th.textContent || '').trim();
            }
            memo.innerHTML = (lab ? '<div class="doc-memo-lab">' + _esc(lab) + '</div>' : '')
                + (srcHtml ? '<div class="doc-memo-src' + (src.classList.contains('own') ? ' own' : '') + '">' + srcHtml + '</div>' : '')
                + warns.map(function (w) { return '<div class="doc-memo-warn">' + w.innerHTML + '</div>'; }).join('');
            memo.style.display = 'block';
            var y = td.getBoundingClientRect().top - margin.getBoundingClientRect().top;
            var sum = margin.querySelector('.doc-mg-sum');
            memo.style.top = Math.max(sum ? sum.offsetHeight + 10 : 0, y) + 'px';
        };
        memo.style.display = 'none';
        // ⚠️ `paper.onfocusin = …` 은 크롬에서 **안 불린다**(focusin 은 on- 속성이 없다, 실측) — addEventListener 로.
        //    종이는 그릴 때마다 새 요소라 리스너가 겹치지 않는다.
        paper.addEventListener('focusin', function (e) {
            if (!body.classList.contains('doc-has-memo')) return;
            var td = e.target.closest && e.target.closest('td');
            if (td && paper.contains(td)) showMemo(td);
        });
        //    칸을 고치고 나가면 그 칸의 '직접 고침' 표시(노란 줄·출처 글)를 **그 자리에서** 다시 칠하고 숫자를 다시 센다
        //    — 고칠 때마다 문서 전체를 다시 그리면 다음 칸으로 간 커서가 날아간다.
        paper.addEventListener('focusout', function (e) {
            var el = e.target, k = el && el.getAttribute && el.getAttribute('data-doc-key');
            if (k && formId) {
                var own = _hasOwn(formId, k);
                if (el.classList.contains('own') !== own) {
                    el.classList.toggle('own', own);
                    var sd = el.parentNode && el.parentNode.querySelector('.doc-src-field');
                    if (sd) { sd.classList.toggle('own', own); sd.innerHTML = _srcFieldHtml(formId, k, own, sd.getAttribute('data-doc-src') || ''); }
                }
            }
            setTimeout(renderSummary, 0);
        });
        // ⌨️ 3단계 [2026-11-26] 키보드로 이어 쓰기 — 한 줄 칸에서 Enter = 다음 칸, Shift+Enter = 앞 칸.
        //    긴 글 칸(textarea)은 Enter 가 줄바꿈이라 Ctrl+Enter 로 넘어간다. Tab 은 브라우저 기본 그대로.
        //    ⚠️ 한글 입력 중의 Enter(isComposing / keyCode 229)는 **글자를 확정하는 Enter** 라 건드리지 않는다 —
        //       안 거르면 마지막 글자가 확정되기 전에 다음 칸으로 넘어가 글자가 깨진다.
        //    순서는 화면에 보이는 칸의 DOM 순서(접힌 장·숨은 칸은 건너뛴다). 커서는 칸 **끝**에 둔다(통째 선택하면 덮어쓰기 사고).
        paper.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.altKey) return;
            var el = e.target;
            if (!el || !el.classList || !el.classList.contains('doc-in')) return;
            var ta = el.tagName === 'TEXTAREA';
            if (ta && !(e.ctrlKey || e.metaKey)) return;
            e.preventDefault();
            var list = [].slice.call(paper.querySelectorAll('input.doc-in, textarea.doc-in')).filter(function (x) {
                return !x.disabled && x.type !== 'hidden' && x.getClientRects().length > 0;
            });
            var nx = list[list.indexOf(el) + (e.shiftKey ? -1 : 1)];
            if (!nx) return;
            nx.focus();
            try { if (nx.type === 'text' || nx.tagName === 'TEXTAREA') { var L = (nx.value || '').length; nx.setSelectionRange(L, L); } } catch (er) { /* date 등 */ }
        });
        // 📏 긴 글 칸은 적는 만큼 늘어난다(작성 보기) — 손잡이로 끌어 늘리지 않아도 글이 다 보이게.
        //    ⚠️ 접힌 장 안의 칸은 높이를 잴 수 없어(0) 건너뛴다 — 펼치면 다시 그려지면서 그때 맞춘다.
        var grow = function (t) {
            if (!t.getClientRects().length) return;
            t.style.height = 'auto';
            t.style.height = (t.scrollHeight + 2) + 'px';
        };
        if (body.classList.contains('doc-mode-write')) {
            [].forEach.call(paper.querySelectorAll('textarea.doc-in'), grow);
            paper.addEventListener('input', function (e) {
                var t = e.target;
                if (t && t.tagName === 'TEXTAREA' && t.classList.contains('doc-in') && body.classList.contains('doc-mode-write')) grow(t);
            });
        }
        if (!window._docDeskResizeBound) {
            window._docDeskResizeBound = true;
            window.addEventListener('resize', function () { _docDeskFit(document.getElementById('doc-page-body')); });
        }
    };
    window._docDeskFit = _docDeskFit;

    //    `window._docRenderGen` — 지금 그리는 중이면 그 회차 번호(밖에선 0). js/76 PRODUCT SPEC 의 BOM 부품 찾기가
    //    같은 그리기 동안만 결과를 기억하는 데 쓴다.
    var _docRenderSeq = 0;
    window._docRenderGen = 0;
    // 📍 [2026-12-03] 사진 칸(photomark) 그리기를 함수로 뗐다 — 모델명세서 사진 칸과 **고객 사양 하단 '고객 도면 · 파일'**
    //    (js/43 화면, 숨은 서식 `cust-drawing`)이 같은 코드를 쓴다(📍 표시·PDF/오피스 미리보기·쪽 고르기·다른 칸 파일 쓰기).
    //    돌려주는 것은 `<tr><td>…</td></tr>` 한 줄 — 부르는 쪽이 표로 감싼다.
    var _pmSectionHtml = function (formId, s) {
        var form = { id: formId }, h = '';
        // 📍 [2026-11-19, 모델명세서] 파일 올리기(옛 '사진 올리기')는 'attach'와 같은 저장소(`att[key]`)를
        //    그대로 쓰고(`_docAttachAdd`/`_docAttachPick`/`_docAttachRemove` 재사용),
        //    사진마다 전체 크기로 보여주며 클릭으로 번호 표시(📍)를 더하는 점만 다르다.
        var pmList = (_docData(form.id).att[s.key]) || [];
        h += '<tr><td style="padding:8px;"><div class="doc-att' + (s.inCell ? ' doc-att-cell' + (pmList.length ? '' : ' doc-noprint') : '') + '" data-doc-att="' + _esc(s.key) + '">';
        if (!pmList.length) {
            h += '<div style="color:#868e96; font-size:11.5px; padding:' + (s.inCell ? '2px' : '14px') + ' 6px;">'
               + _esc(s.hint || _t('사진을 끌어다 놓거나 아래 버튼으로 올려 주세요.', 'Drop photos here.')) + '</div>';
        }
        pmList.forEach(function (a, i) {
            // 🖼 [2026-11-30] 미리보기는 칸 폭을 **꽉 채운다**(세로는 비율대로) · PDF 는 고른 쪽들을 차례로.
            var isImg = /^image\//.test(a.type || '') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(a.name || '');
            var pmKey = _pmPrevKey(a);
            var isPdfPM = !isImg && _pmIsPdf(a);
            var armedPM = !!(window._docPhotoMarkPlacing && window._docPhotoMarkPlacing.id === form.id
                && window._docPhotoMarkPlacing.key === s.key && window._docPhotoMarkPlacing.idx === i);
            var pmArgs = '\'' + _esc(form.id) + '\',\'' + _esc(s.key) + '\',' + i;
            var pmTag = _esc(form.id + '|' + s.key + '|' + i);
            var pmCrop = window._docPhotoCropState;
            var pmCropHere = !!(pmCrop && pmCrop.id === form.id && pmCrop.key === s.key && pmCrop.idx === i);
            var pmShownPgs = [];   // 이 첨부에서 지금 그림으로 보이는 쪽(자르기는 한 쪽만 보일 때 그 쪽)
            var pmImg = function (src, pg) {
                pmShownPgs.push(pg);
                var cropPg = pmCropHere && pmCrop.pg === pg;
                var sel = cropPg && pmCrop.sel;
                return _pmAlignWrap(a, '<div data-pm-size="' + pmTag + '" style="position:relative; width:' + (a.wpct || 100) + '%;">'
                     + '<img src="' + _esc(src) + '" draggable="false" style="width:100%; height:auto; display:block; border:1px solid ' + (cropPg ? '#1971c2' : '#dee2e6') + ';'
                     + ' border-radius:3px;' + (armedPM || cropPg ? ' cursor:crosshair;' : ' cursor:default;') + '"'
                     + (cropPg ? ' onmousedown="window._docPhotoCropDown(event,' + pmArgs + ',' + pg + ')"' : '')
                     + ' onclick="window._docPhotoMarkImgClick(event,' + pmArgs + ',' + pg + ')">'
                     + _docPhotoMarkMarkersHtml(a.marks, pg)
                     + (sel ? '<div class="doc-noprint" style="position:absolute; left:' + (sel.x0 * 100) + '%; top:' + (sel.y0 * 100) + '%; width:' + ((sel.x1 - sel.x0) * 100)
                            + '%; height:' + ((sel.y1 - sel.y0) * 100) + '%; border:2px dashed #1971c2; background:rgba(25,113,194,.15); pointer-events:none; z-index:3;"></div>' : '')
                     + (cropPg ? '' : '<span class="doc-noprint" data-pm-size-handle onmousedown="window._docPhotoSizeStart(event,' + pmArgs + ')"'
                            + ' title="' + _esc(_t('끌어서 크기 조절', 'Drag to resize')) + '"'
                            + ' style="position:absolute; right:-6px; bottom:-6px; width:14px; height:14px; background:#fff; border:2px solid var(--ui-accent, #00707d);'
                            + ' border-radius:3px; cursor:nwse-resize; z-index:2;"></span>')
                     + '</div>');
            };
            var pmBox = function (msg, wait, hgt) {
                return '<div' + (wait ? ' data-doc-pm-wait="1"' : '') + ' style="height:' + (hgt || 120) + 'px; display:flex; flex-direction:column;'
                     + ' align-items:center; justify-content:center; gap:4px; border:1px dashed #ced4da; border-radius:4px;'
                     + ' color:#868e96; font-size:11.5px; text-align:center; padding:0 8px;">'
                     + '<span style="font-size:26px;">📄</span>' + _esc(msg) + '</div>';
            };
            var pmMulti = false, pmN = 0;
            h += '<div style="margin-bottom:16px; width:100%;">';
            if (isImg) {
                h += pmImg(_pmPrev[pmKey + '#1'] || _attUrl(a), 1);
            } else if (isPdfPM) {
                var pmFail = _pmPrevFail[pmKey];
                pmN = _pmPages[pmKey] || 0;
                if (pmFail) {
                    h += pmBox(_t('미리보기를 못 만들었습니다 — 열기로 확인해 주세요 (', 'Preview failed — use Open (') + pmFail + ')', false);
                } else if (!pmN) {
                    _pmPrevLoad(a);
                    h += pmBox(_pmWaitMsg(a), true);
                } else {
                    var pmPgs = _pmParsePages(a.pages, pmN);
                    var pmCut = pmPgs.length > PM_MAX_PAGES;
                    if (pmCut) pmPgs = pmPgs.slice(0, PM_MAX_PAGES);
                    pmMulti = pmN > 1;
                    if (pmMulti) {
                        h += '<div class="doc-noprint" style="display:flex; align-items:center; flex-wrap:wrap; gap:4px; margin-bottom:6px; font-size:11.5px; color:#555;">'
                           + '<span>' + _esc(_t('미리보기 쪽', 'Pages')) + '</span>'
                           + '<input type="text" class="doc-in" value="' + _esc(a.pages || '1') + '"'
                           + ' title="' + _esc(_t('예) 1 · 1,3 · 2-5 · 전부 — Enter 또는 칸을 떠나면 적용', 'e.g. 1 · 1,3 · 2-5 · all')) + '"'
                           + ' style="width:110px;" data-doc-pm-pages="1"'
                           + ' onkeydown="if(event.key===\'Enter\'){this.blur();}"'
                           + ' onchange="window._docPhotoPagesSet(' + pmArgs + ',this.value)">'
                           + '<span style="color:#888;">/ ' + _esc(_t('전체 ', 'of ') + pmN + _t('쪽', '')) + '</span>';
                        h += _pageBtnsHtml(pmN, a.pages, function (pg) { return 'window._docPhotoPageToggle(' + pmArgs + ',' + pg + ')'; },
                                           'window._docPhotoPagesSet(' + pmArgs + ',\'전부\')');
                        h += '</div>';
                    }
                    pmPgs.forEach(function (pg) {
                        var src = _pmPrev[pmKey + '#' + pg];
                        if (pmMulti && pmPgs.length > 1) {
                            h += '<div style="font-size:10.5px; color:#888; margin:' + (pg === pmPgs[0] ? '0' : '10px') + ' 0 2px;">'
                               + _esc(pg + _t('쪽', ' p') + ' / ' + pmN) + '</div>';
                        }
                        if (src) h += pmImg(src, pg);
                        else if (_pmPrevFail[pmKey + '#' + pg]) h += pmBox(pg + _t('쪽을 그리지 못했습니다: ', ' p failed: ') + _pmPrevFail[pmKey + '#' + pg], false);
                        else { _pmRenderPage(pmKey, pg); h += pmBox(pg + _t('쪽 그리는 중…', ' p rendering…'), true); }
                    });
                    if (pmCut) h += '<div style="font-size:11px; color:#b1432f; margin-top:4px;">'
                        + _esc(_t('한 번에 ' + PM_MAX_PAGES + '쪽까지만 보여 줍니다 — 쪽 번호로 골라 주세요.', 'Showing the first ' + PM_MAX_PAGES + ' pages only.')) + '</div>';
                }
            } else {
                var pmExt = ((a.orig || a.name || '').match(/\.([a-z0-9]+)$/i) || [])[1] || '';
                h += pmBox((pmExt ? pmExt.toUpperCase() + ' — ' : '') + _t('미리보기가 없는 파일입니다 · 열기로 확인', 'no preview — use Open'), false, 76);
            }
            var pmCanMark = isImg || (isPdfPM && pmN > 0 && !_pmPrevFail[pmKey]);
            h += '<div style="font-size:10px; word-break:break-all; margin-top:3px;">' + _esc(a.orig || a.name) + '</div>';
            if ((a.marks || []).length) {
                h += '<div style="margin-top:4px; font-size:11px;">' + a.marks.map(function (m, mi) {
                    return '<div style="padding-left:1.1em; text-indent:-1.1em; display:flex; justify-content:space-between; gap:6px;">'
                         + '<span>' + (mi + 1) + '. ' + (pmMulti ? '<span style="color:#888;">(' + (m.p || 1) + _esc(_t('쪽', 'p')) + ')</span> ' : '')
                         + _esc(m.text) + '</span>'
                         + '<a href="#" class="doc-noprint" onclick="window._docPhotoMarkNoteDel(' + pmArgs + ',' + mi + ');return false;" style="color:#b1432f;">✕</a></div>';
                }).join('') + '</div>';
            }
            // ✂️ 자르기는 그림 한 장이 보일 때만(여러 쪽이면 어느 쪽인지 애매하다 — 쪽을 하나로 고르면 된다)
            var pmCanCrop = pmShownPgs.length === 1;
            var pmLk = 'font-size:10px; color:var(--ui-accent, #00707d); margin-right:8px;';
            if (pmCropHere) {
                h += '<div class="doc-noprint" style="margin-top:4px; font-size:11px; color:#1971c2;">✂️ '
                   + _esc(_t('남길 영역을 그림 위에서 끌어 고르세요', 'Drag over the image to choose the area to keep')) + ' · '
                   + (pmCrop.sel ? '<a href="#" onclick="window._docPhotoCropApply();return false;" style="color:#1971c2; font-weight:bold;">✂️ ' + _esc(_t('적용', 'Apply')) + '</a> · ' : '')
                   + '<a href="#" onclick="window._docPhotoCropCancel();return false;" style="color:#868e96;">' + _esc(_t('취소', 'Cancel')) + '</a></div>';
            }
            h += '<div class="doc-noprint" style="margin-top:4px;">'
               + (pmShownPgs.length ? '<span data-pm-size-lbl="' + pmTag + '" style="font-size:10px; color:#888; margin-right:4px;"'
                    + ' title="' + _esc(_t('칸 폭 대비 크기 — 그림 오른쪽 아래 손잡이를 끌어 바꿉니다. 원본저장에도 이 비율로 들어갑니다.', 'Size vs. cell width — drag the handle at the bottom-right.')) + '">'
                    + (a.wpct || 100) + '%</span>'
                    + (a.wpct ? '<a href="#" onclick="window._docPhotoSizeReset(' + pmArgs + ');return false;" style="' + pmLk + '">↺ ' + _esc(_t('원래 크기', 'Reset size')) + '</a>' : '')
                    + _pmAlignPickHtml(a, pmArgs) : '')
               + (pmCanCrop && !pmCropHere
                    ? '<a href="#" onclick="window._docPhotoTrim(' + pmArgs + ',' + pmShownPgs[0] + ');return false;" style="' + pmLk + '"'
                        + ' title="' + _esc(_t('바깥의 흰 여백을 한 번에 깎습니다 (새 그림으로 저장)', 'Trim white margins (saved as a new image)')) + '">✂️ ' + _esc(_t('여백 자르기', 'Trim margins')) + '</a>'
                      + '<a href="#" onclick="window._docPhotoCropArm(' + pmArgs + ',' + pmShownPgs[0] + ');return false;" style="' + pmLk + '"'
                        + ' title="' + _esc(_t('끌어서 고른 영역만 남깁니다', 'Keep only the dragged area')) + '">✂️ ' + _esc(_t('직접 자르기', 'Crop')) + '</a>'
                    : '')
               + (window._bdEditLinkHtml ? window._bdEditLinkHtml(form.id, s.key, i, a) : '')
               + (pmCanMark ? ('<a href="#" onclick="window._docPhotoMarkArm(' + pmArgs + ');return false;"'
                    + ' style="font-size:10px; color:var(--ui-accent, #00707d); margin-right:8px;">📍 '
                    + _esc(_t('표시 추가', 'Add mark')) + '</a>') : '')
               + '<a href="' + _esc(_attUrl(a)) + '" target="_blank" style="font-size:10px; color:var(--ui-accent, #00707d); margin-right:8px;">'
               + _esc(_t('열기', 'Open')) + '</a>'
               + '<a href="#" onclick="window._docAttachRemove(' + pmArgs + ');return false;"'
               + ' style="font-size:10px; color:#b1432f;">🗑️ ' + _esc(_t('삭제', 'Delete')) + '</a>'
               + '</div></div>';
        });
        h += '</div><div class="doc-noprint" style="margin-top:6px;">'
           + '<button onclick="window._docAttachPick(\'' + _esc(form.id) + '\',\'' + _esc(s.key) + '\')"'
           + ' style="padding:4px 10px; font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0;'
           + ' background:#e0f5f7; color:#00707d; border-radius:5px; font-weight:bold;">📎 '
           + _esc(_t('파일 올리기', 'Upload file')) + '</button>'
           + (window._bdSlotBtnHtml ? window._bdSlotBtnHtml(form.id, s.key) : '')
           + (true
               ? '<button onclick="window._docPhotoLinkToggle(\'' + _esc(form.id) + '\',\'' + _esc(s.key) + '\')"'
                 + ' title="' + _esc(_t('다른 칸에 이미 올린 파일(예: 8~11 이 한 PDF 인 문서)을 다시 올리지 않고 함께 씁니다 — 이 칸에서 보일 쪽은 따로 고릅니다.',
                                       'Reuse a file already uploaded in another section — pick pages per section.')) + '"'
                 + ' style="margin-left:6px; padding:4px 10px; font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0;'
                 + ' background:#fff; color:#00707d; border-radius:5px; font-weight:bold;">🔗 '
                 + _esc(_t('다른 칸 파일 쓰기', 'Use file from another section')) + '</button>'
               : '')
           // ➕ 같은 칸을 한 쪽 더(11-1, 11-2 …) · 더한 쪽은 🗑 로 뺀다 — 서식에 그 구역이 있을 때만(고객 도면 등 숨은 서식 칸도 된다)
           + (s.inCell ? '' : '<button onclick="window._docPhotoPageAdd(\'' + _esc(form.id) + '\',\'' + _esc(s.pmBase || s.key) + '\')"'
           + ' title="' + _esc(_t('같은 칸을 바로 아래에 한 쪽 더 (' + _pmExtraTitle(s.pmBase ? { title: s.title.replace(/^(#\s*)?(\d+)-\d+\./, '$1$2.').replace(/ \(\d+\)$/, '') } : s, _pmExtraIds(form.id, s.pmBase || s.key).length + 1).replace(/^#\s*/, '') + ')',
                                 'Add another page of this section below')) + '"'
           + ' style="margin-left:6px; padding:4px 10px; font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0;'
           + ' background:#fff; color:#00707d; border-radius:5px; font-weight:bold;">＋ ' + _esc(_t('쪽 추가', 'Add page')) + '</button>')
           + (s.pmBase ? '<button onclick="window._docPhotoPageDel(\'' + _esc(form.id) + '\',\'' + _esc(s.pmBase) + '\',\'' + _esc(s.pmExtraId) + '\')"'
               + ' style="margin-left:6px; padding:4px 10px; font-size:11.5px; cursor:pointer; border:1px solid #f1c0b9;'
               + ' background:#fff; color:#b1432f; border-radius:5px; font-weight:bold;">🗑️ ' + _esc(_t('이 쪽 빼기', 'Remove page')) + '</button>' : '')
           + '<span style="margin-left:8px; font-size:11px; color:#868e96;">'
           + _esc(_t('끌어다 놓기 · Ctrl+V 붙여넣기도 됩니다. 사진을 누르면 위치 표시(📍)를 추가합니다.',
                     'Drag & drop or paste. Click a photo to add a numbered mark.')) + '</span>'
           + _pmLinkListHtml(form.id, s.key)
           + '</div></td></tr>';
        return h;
    };
    window._docPhotomarkHtml = _pmSectionHtml;
    // ➕ [2026-12-23 사용자 요청 "제품 사진 쪽 추가"] Document 밖 사진 상자(제품 사진·고객 도면·LED BAR 도면)의 본문 —
    //    첫 칸만 그리던 때는 '쪽 추가' 를 눌러도 더한 쪽이 안 보였다. 더한 쪽은 제목 줄과 함께 바로 아래에.
    var _pmBoxHtml = function (formId) {
        return '<table class="bs-cd-tbl"><tbody>' + _docSectionsOf(_formById(formId)).map(function (s) {
            return (s.pmBase ? '<tr><td><div class="pm-page-t">' + _esc(s.title) + '</div></td></tr>' : '') + _pmSectionHtml(formId, s);
        }).join('') + '</tbody></table>';
    };
    var _pmBoxCount = function (formId) {
        var att = _docData(formId).att || {};
        return _docSectionsOf(_formById(formId)).reduce(function (n, s) { return n + (att[s.key] || []).length; }, 0);
    };
    /** Ctrl+V 받을 칸 — 마우스가 올라간 칸 → 방금 더해 아직 빈 마지막 쪽 → 첫 칸 */
    var _pmBoxPasteZone = function (sel) {
        var zones = [].slice.call(document.querySelectorAll(sel + ' [data-doc-att]'));
        var over = zones.filter(function (z) { return z.matches(':hover'); })[0];
        var last = zones[zones.length - 1];
        return over || (last && !last.querySelector('[data-pm-size], [data-doc-pm-wait], [data-doc-pm-pages]') ? last : zones[0]);
    };
    window._docRender = function () {
        var outer = !_docRevMemo;
        if (outer) { _docRevMemo = {}; window._docRenderGen = ++_docRenderSeq; }
        try { return _docRenderNow.apply(this, arguments); }
        finally { if (outer) { _docRevMemo = null; window._docRenderGen = 0; } }
    };
    var _docRenderNow = function () {
        var body = document.getElementById('doc-page-body');
        var tools = document.getElementById('doc-header-tools');
        if (!body || !tools) return;
        _ensureCss();

        // 🙈 처음 고르는 것도 **보이는 서식에서만** — 안 그러면 숨긴 문서가 열린 채로 뜨고
        //    드롭다운엔 그게 없어서 "내가 지금 보는 게 목록에 없다"가 된다.
        //    ⚠️ 마지막으로 본 서식(`gantt_doc_last_form`)이 숨겨졌을 때도 같다.
        var forms = window._docVisibleForms(), st = window._docState;
        if (!st.formId) {
            var last = '';
            try { last = localStorage.getItem('gantt_doc_last_form') || ''; } catch (e) { /* 무시 */ }
            st.formId = (forms.filter(function (f) { return f.id === last; })[0] || forms[0] || {}).id || null;
        }
        var form = _formById(st.formId);
        // 📦 회차 — 목록에 없는 회차를 들고 있으면 되돌린다(이력에서 지운 회차일 수 있다)
        var rounds = _docRounds();
        if (!st.round || rounds.indexOf(st.round) < 0) st.round = rounds[rounds.length - 1];
        var ctx = window._dgCollect ? window._dgCollect()
            : { meta: {}, overview: {}, milestones: { plan: {}, actual: {}, missing: [] }, members: [], spec: [], materials: [] };

        // ── 헤더 — PARTS 와 같은 드롭다운 + 출력(문서 형식이 기본, 엑셀은 옵션) ──
        // 🎨 헤더 버튼은 **한 벌**이다 — 원본저장·엑셀·불러오기·NAS 가 같은 모양·같은 팔레트.
        //   ⚠️⚠️ `background:#00707d`(darkText)를 쓰지 말 것 — js/21 은 그 hex 를 **글자색 역할**로만
        //      매핑해서(`textRoles`), 배경으로 쓰면 테마를 바꿔도 **그 버튼만 청록으로 굳는다**
        //      (사용자 신고 2026-11-11). 배경으로 다시 칠해지는 건 `bgRoles` 에 있는 hex 뿐이다
        //      (`bg #e0f5f7` · `headerTint` · `zebraB` · `hoverBg`).
        // 높이 31px 고정 — 다른 페이지 헤더 버튼(js/42·53)과 같은 값. 줄 높이에 맡기면 📁 만 29px 가 된다.
        var OPT = 'margin:0 4px 0 0; height:31px; box-sizing:border-box; padding:0 12px; display:inline-flex; align-items:center;'
                + ' background:#e0f5f7; color:#00707d; border:none;'
                + ' border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer;';
        var th = '<div id="doc-form-toggle" style="position:relative; display:flex; align-items:center; flex-shrink:0;">'
            + '<button id="doc-form-trigger" onclick="window._toggleDocFormDropdown(event)"'
            + ' title="' + _esc(_t('문서 종류를 고릅니다', 'Pick a document type')) + '"'
            + ' style="display:flex; align-items:center; gap:4px; font-size:15px; font-weight:bold; cursor:pointer;'
            + ' color:#00707d; background:none; border:none; padding:0; margin:0; user-select:none;">'
            + '<span id="doc-form-trigger-label">' + (form ? (form.icon || '📄') + ' ' + _esc(form.label) : '📄 ' + _esc(_t('문서', 'Document')))
            + '</span><span style="font-size:11px;">▾</span></button>'
            + '<div id="doc-form-dropdown" class="row-action-popup" style="min-width:220px; padding:6px;"></div></div>';
        // 🏷 모델(제품구분자) 바 — 모델을 하나도 안 늘린 프로젝트는 숨긴다(BOM·Customer SPEC 과 같은 규칙).
        var _docUnits = window.getMcUnits ? window.getMcUnits() : [];
        if (_docUnits.length) {
            var _docUnitCur = window.mcActiveUnit || _docUnits[0];
            th += '<span style="display:inline-block; width:1px; height:16px; background:#ddd; margin:0 8px;"></span>'
                + '<button id="doc-unit-trigger" class="doc-pick-btn ep-theme-hover-btn" onclick="window._docUnitPick(event, this)" title="'
                + _esc(_t('모델 고르기 — 모델마다 문서가 따로입니다', 'Pick a model — each model keeps its own documents')) + '"'
                + ' style="height:31px; box-sizing:border-box; padding:0 12px; display:inline-flex; align-items:center; gap:4px; background:#e0f5f7; color:#00707d; border:none; border-radius:6px; cursor:pointer;'
                + ' font-size:13px; font-weight:bold; flex-shrink:0; white-space:nowrap;">'
                + _esc(_docUnitCur) + '<span style="font-size:10px;">▾</span></button>';
        }
        // 📦 [2026-11-17 3차, "샘플 리포트도 동일 기능 상속"] 회차 바 — 리비전 바와 **같은
        //    모양**(M.C 제품구분자 패널): [회차 순환 버튼] [▶/◀ 토글] [열리면 ✏️➕🗑️ 슬라이드].
        //    회차마다 문서가 따로인 서식에서만 보인다.
        if (form && form.perRound) {
            var _docRoundCur = st.round || rounds[0] || '-';
            var _docRoundMgOpen = !!window._docState.roundManageOpen;
            th += '<span style="display:inline-block; width:1px; height:16px; background:#ddd; margin:0 8px;"></span>'
                + '<div id="doc-round-bar" style="display:flex; align-items:center; gap:2px; flex-shrink:0;">'
                + '<button id="doc-round-trigger" class="doc-pick-btn ep-theme-hover-btn" onclick="window._docRoundPick(event, this)" title="'
                + _esc(_t('회차 고르기 — 회차마다 문서가 따로입니다', 'Pick a round — each round keeps its own document')) + '"'
                + ' style="height:31px; box-sizing:border-box; padding:0 12px; display:inline-flex; align-items:center; gap:4px; background:#e0f5f7; color:#00707d; border:none; border-radius:6px; cursor:pointer;'
                + ' font-size:13px; font-weight:bold; flex-shrink:0; white-space:nowrap;">📦 ' + _esc(_docRoundCur) + '<span style="font-size:10px;">▾</span></button>'
                + '<button id="doc-round-actions-toggle" onclick="window._docRoundToggleManage()" title="'
                + _esc(_docRoundMgOpen ? _t('접기', 'Collapse') : _t('회차 관리(이름변경/추가/삭제)', 'Manage rounds (rename/add/delete)')) + '"'
                + ' style="margin:0 2px; padding:6px 8px; min-width:auto; border:none; background:' + (_docRoundMgOpen ? '#e9ecef' : 'none')
                + '; color:#555; cursor:pointer; font-size:12px;">' + (_docRoundMgOpen ? '◀' : '▶') + '</button>'
                + '<div id="doc-round-actions-panel" class="' + (_docRoundMgOpen ? 'doc-round-actions-open' : '') + '">'
                + '<button onclick="window._docRoundRename(\'' + _esc(_docRoundCur) + '\')" title="'
                + _esc(_t('회차 이름(단계) 바꾸기', 'Rename this round (stage)')) + '"'
                + ' style="margin:0 2px 0 6px; padding:6px 8px; min-width:auto; border:none; border-radius:4px; background:#e0f5f7; color:#00707d; cursor:pointer; font-size:13px;">✏️</button>'
                + '<button onclick="window._docRoundAdd()" title="' + _esc(_t('회차 추가 — 새 문서가 생깁니다', 'Add a round')) + '"'
                + ' style="margin:0 2px; padding:6px 8px; min-width:auto; border:none; background:none; color:#2c5f8a; cursor:pointer; font-size:13px;">➕</button>'
                + '<button onclick="window._docRoundDelete(\'' + _esc(_docRoundCur) + '\')" title="' + _esc(_t('현재 회차 삭제(출고 이력)', 'Delete this round (shipping record)')) + '"'
                + ' style="margin:0 2px; padding:6px 8px; min-width:auto; border:none; background:none; color:#e03131; cursor:pointer; font-size:13px;">🗑️</button>'
                + '</div></div>';
        }
        // 🏷🏷 [2026-11-17 2차, "MC TABLE 기능 상속해줘"] 리비전 바(R1/R2/R3…) — M.C 의
        //    제품구분자 바와 **글자 그대로 같은 모양**: [R-순환 버튼] [▶/◀ 토글] [열리면
        //    ✏️➕🗑️ 가 슬라이드로 나왔다 들어간다]. `perRevision` 서식에서만 보인다
        //    (지금은 라벨사양서 하나). VS 는 그 옆에 별도로, 리비전이 2개 이상 **내용
        //    있게** 있을 때만 뜻이 있어 그때만 보인다(M.C 에도 없는, Document 만의 보탬).
        if (form && form.perRevision) {
            var _docRevList = window._docRevisions(form.id);
            var _docRevCur = _docActiveRevision(form.id) || 'R1';
            var _docRevWithData = _docRevList.filter(function (r) { return window._docRevisionHasData(form.id, r); });
            var _docRevMgOpen = !!window._docState.revManageOpen;
            th += '<span style="display:inline-block; width:1px; height:16px; background:#ddd; margin:0 8px;"></span>'
                + '<div id="doc-rev-bar" style="display:flex; align-items:center; gap:2px; flex-shrink:0;">'
                + '<button id="doc-rev-trigger" class="doc-pick-btn ep-theme-hover-btn" onclick="window._docRevPick(event, this, \'' + _esc(form.id) + '\')" title="'
                + _esc(_t('리비전 고르기 — 리비전마다 내용이 따로입니다', 'Pick a revision — each revision keeps its own content')) + '"'
                + ' style="height:31px; box-sizing:border-box; padding:0 12px; display:inline-flex; align-items:center; gap:4px; background:#e0f5f7; color:#00707d; border:none; border-radius:6px; cursor:pointer;'
                + ' font-size:13px; font-weight:bold; flex-shrink:0; white-space:nowrap;">' + _esc(_docRevCur) + '<span style="font-size:10px;">▾</span></button>'
                + '<button id="doc-rev-actions-toggle" onclick="window._docRevToggleManage()" title="'
                + _esc(_docRevMgOpen ? _t('접기', 'Collapse') : _t('리비전 관리(이름변경/추가/삭제)', 'Manage revisions (rename/add/delete)')) + '"'
                + ' style="margin:0 2px; padding:6px 8px; min-width:auto; border:none; background:' + (_docRevMgOpen ? '#e9ecef' : 'none')
                + '; color:#555; cursor:pointer; font-size:12px;">' + (_docRevMgOpen ? '◀' : '▶') + '</button>'
                + '<div id="doc-rev-actions-panel" class="' + (_docRevMgOpen ? 'doc-rev-actions-open' : '') + '">'
                + '<button onclick="window._docRevRename(\'' + _esc(form.id) + '\',\'' + _esc(_docRevCur) + '\')" title="'
                + _esc(_t('리비전 번호 바꾸기', 'Rename this revision')) + '"'
                + ' style="margin:0 2px 0 6px; padding:6px 8px; min-width:auto; border:none; border-radius:4px; background:#e0f5f7; color:#00707d; cursor:pointer; font-size:13px;">✏️</button>'
                + '<button onclick="window._docRevAdd(\'' + _esc(form.id) + '\')" title="' + _esc(_t('리비전 추가 — R 번호가 하나 늘어납니다', 'Add a revision')) + '"'
                + ' style="margin:0 2px; padding:6px 8px; min-width:auto; border:none; background:none; color:#2c5f8a; cursor:pointer; font-size:13px;">➕</button>'
                + '<button onclick="window._docRevDelete(\'' + _esc(form.id) + '\')" title="' + _esc(_t('현재 리비전 삭제', 'Delete this revision')) + '"'
                + ' style="margin:0 2px; padding:6px 8px; min-width:auto; border:none; background:none; color:#e03131; cursor:pointer; font-size:13px;">🗑️</button>'
                + '</div>';
            if (_docRevWithData.length >= 2) {
                th += '<button onclick="window._docRevVsOpen(\'' + _esc(form.id) + '\')" title="'
                    + _esc(_t('리비전끼리 무엇이 달라졌는지 비교합니다', 'Compare what changed between revisions')) + '"'
                    + ' style="margin-left:4px; padding:6px 10px; min-width:auto; border:1px solid #e3a8a8; border-radius:5px;'
                    // 🆚 아이콘 없이 글자만(사용자 요청 2026-11-13 3차).
                    + ' background:#fdeaea; color:#a83232; cursor:pointer; font-size:12px; font-weight:bold;">VS</button>';
            }
            th += '</div>';
        }
        th += ''
            // 📌 [2026-11-09 사용자 요청] 출력 버튼은 **오른쪽 끝**에 붙인다 — PARTS 와 같은
            //    장치인 `.btn-group`(styles.css 에서 `margin-left:auto`)을 그대로 쓴다.
            //    ⚠️ 직접 `margin-left:auto` 를 쓰지 않는다 — 한 곳에서 정하게 둔다.
            + '<span class="btn-group">'
            // 💾 [2026-11-09 요청] 인쇄 버튼은 **없앴다** — 브라우저 인쇄(Ctrl+P)로 대체.
            //    대신 **원본 문서 모양(.docx)** 으로 저장한다(실측 원본과 같은 Word 파일).
            // 🗂 [2026-12-01 사용자 결정] 출력은 모든 문서가 두 개뿐이다 —
            //    💾 원본저장 = 사람이 쓰던 **원본 양식 그대로**(원본이 엑셀이면 엑셀·워드면 워드·PPT 면 PPT, 서식의 `original`)
            //    📊 엑셀 저장 = **기본 DATA 파일**(칸 이름·값을 표로 나열, 원본 양식 아님 — 원본이 엑셀인 문서도 마찬가지)
            //    PPT 저장 버튼은 없앴다(DR/DVR 은 원본이 PPT 라 원본저장이 PPT 다).
            + '<button onclick="window._docSaveDocx()" title="' + _esc(_t('원본 양식(' + window._docOriginalFmtLabel(form) + ')으로 저장 — 사람이 쓰던 원본 서식과 같은 파일',
                                                                      'Save in the original template (' + window._docOriginalFmtLabel(form) + ')')) + '"'
            + ' style="' + OPT + '">💾 ' + _esc(_t('원본저장', 'Save original'))
            // 🏷 [2026-12-09 사용자 요청 "각 원본저장 실제 원본 확장자 표시"] 버튼에 원본 형식(.xlsx·.docx·.pptx)을 같이
            + ' <span style="font-size:11px; opacity:.8;">(.' + _esc(window._docOriginalFmt(form) || 'docx') + ')</span></button>'
            + '<button onclick="window._docExport(\'xlsx\')" title="' + _esc(_t('기본 DATA 엑셀 — 칸 이름과 값을 표로 나열한 파일(원본 양식 아님)',
                                                                             'Basic data workbook (not the original template)')) + '"'
            + ' style="' + OPT + '">📊 ' + _esc(_t('엑셀 저장', 'Excel')) + '</button>';
        // 📂 불러오기 — 다른 페이지와 **같은 뜻**이다: 파일을 읽어 이 페이지 칸을 채운다.
        // 📁 NAS — 다른 페이지와 **같은 뜻**이다: 자료실 탐색기를 연다(올리기·열기는 거기서).
        //   ⚠️ 예전엔 NAS 버튼이 "엑셀을 NAS 에 올리기"였다 — 같은 글자가 페이지마다 다른 일을
        //      하면 사람이 매번 눌러 보고 알아내야 한다(사용자 지적 2026-11-09).
        th += '<button onclick="window._docImportPick()" style="' + OPT + '">📂 ' + _esc(_t('불러오기', 'Import')) + '</button>'
            + '<button onclick="window._docOpenNas()" style="' + OPT + '">📁 ' + _esc(_t('NAS', 'NAS')) + '</button>'
            + '</span>';
        tools.innerHTML = th;

        if (!form) { body.innerHTML = '<div style="padding:12px; color:#b1432f;">'
            + _esc(_t('문서 서식이 없습니다.', 'No document forms.')) + '</div>'; return; }

        // ── 본문 — 흰 종이 위의 문서 ──
        // ⚠️ [2026-11-09 사용자 요청] 프로젝트 경로 줄(`📁 고객사 > 모델`)과 서식 안내(ℹ️)는
        //    **두지 않는다** — 문서 위에 앱 안내가 얹히면 문서처럼 안 보인다.
        //    프로젝트가 안 열렸을 때만 한 줄 경고한다(그건 값이 안 채워지는 이유라 숨기면 안 된다).
        // ✍️ 2단계: 종이를 책상(.doc-desk)으로 감싼다 — 왼쪽 목차·오른쪽 여백은 `_docDeskSetup` 이 그린 뒤 채운다.
        var h = '<div class="doc-desk"><nav class="doc-outline doc-noprint"></nav><div class="doc-paper">';
        if (!ctx.meta.고객사 && !ctx.meta.모델명) {
            h += '<div class="doc-noprint" style="margin:0 0 8px; font-size:12px; color:#b1432f;">⚠️ '
               + _esc(_t('프로젝트가 열려 있지 않습니다 — 자동으로 채울 값이 없습니다.', 'No project open.')) + '</div>';
        }
        h += '<div class="doc-title"><button type="button" class="pd-ol-open doc-ol-open doc-noprint" data-doc-ol-show title="'
           + _esc(_t('목차 펼치기', 'Show contents')) + '">' + _esc(_t('목차', 'Contents')) + ' ▸</button>'
           + '<button type="button" class="pd-ol-open doc-mg-open doc-noprint" data-doc-mg-show title="'
           + _esc(_t('수정·확인(직접 고친 칸·확인할 칸·출처 메모) 펼치기', 'Show review panel')) + '">◂ ' + _esc(_t('수정·확인', 'Review')) + '</button>'
           + _esc(form.label) + '</div>';
        // 🧭 [2026-12-04] 처음 쓰는 문서(사람이 적은 값이 하나도 없음)면 — 이전 리비전·다른 모델·유사 프로젝트 문서에서 시작하라는 띠
        if (window._docStartBannerHtml) h += window._docStartBannerHtml(form);
        // 🏢 [2026-12-08] 서식이 제 줄을 문서 위에 둘 수 있다(js/91 개발발의서·기준서 — '개발 의뢰서' 가져오기 줄, 화면 전용)
        if (typeof form.topHtml === 'function') { try { h += form.topHtml(ctx) || ''; } catch (e) { /* 줄 하나 실패로 문서를 막지 않는다 */ } }
        if (form.stages) {
            h += '<div class="doc-noprint" style="margin-bottom:10px; font-size:12px;">' + _esc(_t('단계', 'Stage')) + ': ';
            form.stages.forEach(function (sv) {
                var on = st.stage === sv;
                h += '<button onclick="window._docSetStage(\'' + _esc(sv) + '\')" style="margin-right:4px;'
                   + ' padding:3px 10px; font-size:11px; cursor:pointer; border-radius:12px;'
                   + ' border:1px solid ' + (on ? '#52a5af' : '#cfe3e5') + ';'
                   + ' background:' + (on ? '#e0f5f7' : '#fff') + '; font-weight:' + (on ? 'bold' : 'normal') + ';">'
                   + _esc(sv) + '</button>';
            });
            h += '</div>';
        }

        // 🔘 [2026-11-12 5차 요청] 접기/펼치기 버튼은 **한 스타일**만 쓴다(삼각형·폰트 크기가
        //    섹션 제목용과 시트 제목용에서 갈라지지 않게 — 작은 쪽으로 통일).
        var _COLLAPSE_BTN_STYLE = 'padding:3px 9px; font-size:11px; cursor:pointer;'
            + ' border:1px solid #a3d9e0; border-radius:5px; font-weight:bold; background:#fff; color:#00707d;'
            + ' flex-shrink:0;';
        // 🗂 [2026-12-02 사용자 요청 "PRODUCT SPEC 도 구역 제목 줄로"] 구역에 `chapter` 가 있으면 장이 바뀔 때마다
        //    장 제목 줄(.doc-chapter — 고객 사양·모델명세서·PARTS 와 같은 살구색 줄)을 하나 세우고, 그 아래 구역은
        //    한 단계 들인 제목(.doc-sec-sub)으로 그린다. 목차도 그 DOM 을 읽어 장 아래로 들인다. 지금은 PRODUCT SPEC(js/76)만 쓴다.
        var _lastChap = null;
        _docSectionsOf(form).forEach(function (s) {
            if (s.chapter && s.chapter !== _lastChap) {
                // 두 줄 장 머리(설계입력기준서 '2. 설계 입력 사항' / '2.1 회로 설계 사양')는 줄바꿈 그대로
                h += '<div class="doc-sec doc-chapter">' + _esc(s.chapter).split('\n').join('<br>') + '</div>';
            }
            _lastChap = s.chapter || null;
            // 📂 [2026-11-12 4차 요청] 섹션 제목(.doc-sec) 전부에 접기/펴기 버튼을 오른쪽 정렬로
            //    단다(사용자: "하늘색 박스 전부"). kind 마다 내용 모양이 달라 **통째로 감싸는 div
            //    하나**만 display:none 으로 접는다 — kind별 분기 코드는 안 건드린다.
            //    ⚠️ [2026-11-12 5차] 'check'(SPL Check sheet)는 제목 줄 자체를 **안 그린다** —
            //    시트마다 이미 제 접기 버튼이 있어 위에 한 겹 더 두면 군더더기다(사용자 지시).
            var secCollapsed = !!(window._docState.secCollapsed && window._docState.secCollapsed[s.title]);
            if (s.kind !== 'cover' && s.kind !== 'check') {
                h += '<div class="doc-sec' + (s.chapter ? ' doc-sec-sub' : '') + (secCollapsed ? ' doc-sec-collapsed' : '') + '" style="display:flex; align-items:center; justify-content:space-between; gap:8px;">'
                   + '<span>' + _esc(s.title) + '</span>'
                   + '<button class="doc-noprint" onclick="window._docToggleSectionCollapse(\''
                   + _esc(s.title).replace(/'/g, "\\'") + '\')" style="' + _COLLAPSE_BTN_STYLE + '">'
                   // 🔺🔻 [2026-11-13 5차, 사용자 신고 "여전히 폰트 크기가 다름"] `_COLLAPSE_BTN_STYLE`
                   //    한 벌을 똑같이 쓰는데도 달라 보인 진짜 원인 — ▶·▼·▲ 삼각형 글자는 폰트
                   //    대체(fallback)에 따라 **같은 font-size 라도 글자 자신의 실제 그려지는
                   //    크기가 서로 다르다**(이모지/기호 폰트가 글자마다 다른 내부 비율을 쓴다).
                   //    글자색·굵기가 똑같아도 이 삼각형만 유독 커 보였던 이유. 삼각형만 따로
                   //    더 작은 font-size 로 눌러 둬 어느 글자든 일정하게 보이게 한다.
                   + (secCollapsed ? '<span style="font-size:0.78em;">▶</span> ' + _esc(_t('펼치기', 'Expand'))
                                   : '<span style="font-size:0.78em;">▼</span> ' + _esc(_t('접기', 'Collapse'))) + '</button>'
                   + '</div>';
            }
            h += '<div class="doc-sec-wrap"' + (secCollapsed ? ' style="display:none;"' : '') + '>';
            h += '<table class="doc-t">';

            if (s.kind === 'attach') {
                var list = (_docData(form.id).att[s.key]) || [];
                h += '<tr><td style="padding:8px;"><div class="doc-att" data-doc-att="' + _esc(s.key) + '">';
                if (!list.length) {
                    h += '<div style="color:#868e96; font-size:11.5px; padding:14px 6px;">'
                       + _esc(s.hint || _t('파일을 끌어다 놓거나 아래 버튼으로 올려 주세요.', 'Drop files here.')) + '</div>';
                }
                list.forEach(function (a, i) {
                    var isImg = /^image\//.test(a.type || '') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(a.name || '');
                    h += '<div class="thumb">'
                       + (isImg ? '<img src="' + _esc(_attUrl(a)) + '" alt="">'
                                : '<div style="height:76px; display:flex; align-items:center; justify-content:center; font-size:26px;">📄</div>')
                       + '<div style="font-size:10px; word-break:break-all; margin-top:3px;">' + _esc(a.orig || a.name) + '</div>'
                       + '<div class="doc-noprint" style="text-align:right;">'
                       + (window._bdEditLinkHtml ? window._bdEditLinkHtml(form.id, s.key, i, a) : '')
                       + '<a href="' + _esc(_attUrl(a)) + '" target="_blank" style="font-size:10px; color:var(--ui-accent, #00707d);">열기</a> '
                       + '<a href="#" onclick="window._docAttachRemove(\'' + _esc(form.id) + '\',\'' + _esc(s.key) + '\',' + i + ');return false;"'
                       + ' style="font-size:10px; color:#b1432f;">🗑️ ' + _esc(_t('삭제', 'Delete')) + '</a></div></div>';
                });
                h += '</div><div class="doc-noprint" style="margin-top:6px;">'
                   + '<button onclick="window._docAttachPick(\'' + _esc(form.id) + '\',\'' + _esc(s.key) + '\')"'
                   + ' style="padding:4px 10px; font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0;'
                   + ' background:#e0f5f7; color:#00707d; border-radius:5px; font-weight:bold;">📎 '
                   + _esc(_t('파일 올리기', 'Upload file')) + '</button>'
                   + (window._bdSlotBtnHtml ? window._bdSlotBtnHtml(form.id, s.key) : '')
                   + '<span style="margin-left:8px; font-size:11px; color:#868e96;">'
                   + _esc(_t('끌어다 놓기 · Ctrl+V 붙여넣기도 됩니다. 파일은 NAS 에 올라가고 문서엔 참조만 남습니다.',
                             'Drag & drop or paste.')) + '</span></div></td></tr>';
            } else if (s.kind === 'labelref') {
                // 🔖 [2026-11-30] 같은 회차 라벨사양서의 라벨 목록(읽기만) — 고치는 곳은 라벨사양서 하나다.
                var lsr = window._labelSpecOfRound();
                var lsArt = window._docLabelArtIndex || {};
                if (window._docLabelArtIndex === null && !window._docLabelArtLoading && window._docLabelArtLoad
                    && (Date.now() - (window._docLabelArtLoadFailedAt || 0)) > 5000) window._docLabelArtLoad();
                h += '<tr><td style="padding:8px;">';
                if (!lsr.items.length) {
                    h += '<div style="color:#868e96; font-size:11.5px; padding:6px;">'
                       + _esc(_t('라벨사양서의 ' + lsr.round + ' 회차에 라벨이 아직 없습니다.', 'No labels for ' + lsr.round + ' yet.')) + '</div>';
                } else {
                    h += '<div style="font-size:11px; color:#888; margin-bottom:4px;">🔖 ' + _esc(lsr.round + ' · ' + lsr.rev) + '</div>'
                       + '<table class="doc-t" style="width:100%;"><thead><tr><th style="width:36px;">No</th><th style="width:90px;">'
                       + _esc(_t('도안', 'Art')) + '</th><th>' + _esc(_t('라벨규격', 'Size')) + '</th><th>' + _esc(_t('라벨품목코드', 'Code'))
                       + '</th><th>' + _esc(_t('부착위치', 'Position')) + '</th><th>' + _esc(_t('비고', 'Note')) + '</th></tr></thead><tbody>';
                    lsr.items.forEach(function (it, i) {
                        var cd = String(it.code || '').trim(), art = cd && lsArt[cd];
                        h += '<tr><td style="text-align:center;">' + (i + 1) + '</td><td style="text-align:center;">'
                           + (art ? '<img src="' + _esc(BACKEND + '/doc/get?folder=' + encodeURIComponent('라벨도안') + '&name=' + encodeURIComponent(art))
                                  + '" style="max-width:80px; max-height:60px; display:inline-block;">' : '')
                           + '</td><td>' + _esc(it.size || '') + '</td><td>' + _esc(cd) + '</td><td>' + _esc(it.position || '')
                           + '</td><td>' + _esc(it.note || '') + '</td></tr>';
                    });
                    h += '</tbody></table>';
                }
                h += '<div class="doc-noprint" style="margin-top:6px;"><a href="#" onclick="window._docPick(\'label-spec\');return false;" style="font-size:11.5px;">🔖 '
                   + _esc(_t('라벨사양서에서 보기·고치기 (' + lsr.round + ')', 'Open label spec (' + lsr.round + ')')) + '</a></div></td></tr>';
            } else if (s.kind === 'photomark') {
                h += _pmSectionHtml(form.id, s);
            } else if (s.kind === 'check') {
                // ✅ SPL Check sheet — 6장·167항목. 체크는 **라디오가 아니라 칸 클릭**이다
                //    (원본이 O 를 손으로 적는 표라, 같은 모양으로 눌러 O 를 켠다).
                //    저장 열쇠: `chk|<시트>|<번호>|<열>` · 비고는 `chk|<시트>|<번호>|note`
                var sheets = window.DOC_CHECK_SHEETS || [];
                if (!sheets.length) {
                    h += '<tr><td style="color:#b1432f;">'
                       + _esc(_t('점검표 데이터(js/68)를 불러오지 못했습니다.', 'check sheet data missing')) + '</td></tr>';
                }
                var hideNA = window._docState.hideNA !== false;
                // 🗑️ [2026-11-12 5차 요청] "SPL Check sheet" 제목 줄은 완전히 없앴다(위에서
                //    kind==='check' 를 건너뛴다) — 시트 헤더 버튼이 접기/펼치기1(점검요청만)/
                //    펼치기2(전체)를 전부 맡는다. hideNA 는 '전체' 상태에서만 뜻이 있고 그 아래
                //    '🙈 N건 접힘 · 펴기' 링크로 계속 켜고 끌 수 있다.
                // 시트 제목·표는 종이 바로 아래에 둔다 — 상자 안에 있으면 화면 종이 나누기(js/107 landView)가 시트마다 못 가른다
                h += '</table></div>';
                sheets.forEach(function (sh) {
                    var itemsAll = _sheetItems(sh, form.id);
                    // 📂 [2026-11-12 5차 요청] 시트 헤더 버튼 하나가 3단을 순환한다:
                    //    접기 → 펼치기1(점검요청 켠 것만) → 펼치기2(전체, 해당없음은 기존처럼 접음) → 접기…
                    var state = (window._docState.chkSheetState && window._docState.chkSheetState[sh.key]) || 'all';
                    var items = itemsAll, naCount = 0, reqCount = 0;
                    if (state === 'req') {
                        items = itemsAll.filter(function (it) {
                            var hit = _docData(form.id).fields['chk|' + sh.key + '|' + it.id + '|점검요청'] === 'O';
                            if (hit) reqCount++;
                            return hit;
                        });
                    } else if (state === 'all' && hideNA) {
                        items = itemsAll.filter(function (it) {
                            if (RES_GROUPS.indexOf(it.g) >= 0) return true;
                            if (_docData(form.id).fields['chk|' + sh.key + '|' + it.id + '|해당없음'] === 'O') {
                                naCount++; return false;
                            }
                            return true;
                        });
                    }
                    // 🔺🔻 [2026-11-13 5차] 섹션 쪽과 같은 이유로 삼각형만 작게(0.78em) — 셋 다
                    //    같은 비율이라야 상태가 바뀌어도(collapsed/req/all) 크기가 안 흔들린다.
                    var arrow = '<span style="font-size:0.78em;">' + (state === 'collapsed' ? '▶' : (state === 'req' ? '▼' : '▲')) + '</span>';
                    var label = state === 'collapsed' ? _t('펼치기', 'Expand')
                              : (state === 'req' ? _t('전체 보기', 'Show all') : _t('접기', 'Collapse'));
                    var badge = state === 'collapsed' ? '(' + itemsAll.length + _t('개 항목', ' items') + ')'
                              : (state === 'req' ? '(' + reqCount + '/' + itemsAll.length + _t('개 항목', ' items') + ')' : '');
                    h += '<div class="doc-sec doc-sec-sub' + (state === 'collapsed' ? ' doc-sec-collapsed' : '') + '"'
                       // 쪽 정리 열쇠(js/107) — 제목 글엔 '(3/24개 항목)' 이 붙었다 떨어져 열쇠가 흔들린다. 접은 시트는 새 쪽을 만들지 않는다
                       + ' data-pf-key="' + _esc((state === 'collapsed' ? '접힘 ' : '') + sh.key) + '" style="display:flex; align-items:center; justify-content:space-between; gap:8px;">'
                       + '<span>' + _esc(sh.key) + (badge ? '<span class="doc-noprint" style="font-weight:normal;'
                           + ' color:#868e96; margin-left:8px;">' + _esc(badge) + '</span>' : '')
                       + '</span>'
                       + '<button class="doc-noprint" onclick="window._docToggleSheetCollapse(\''
                       + _esc(sh.key).replace(/'/g, "\\'") + '\')" style="' + _COLLAPSE_BTN_STYLE + '">'
                       + arrow + ' ' + _esc(label) + '</button>'
                       + '</div>';
                    if (state === 'collapsed') return;
                    // V [2026-12-23 사용자 요청] 담당자 칸은 좁은 V 칸 여덟 개, 남는 폭은 전부 내역. 전체 선택 줄은 없애고
                    //  머리글의 `점검 V` 를 누르면 그 열 전체 선택/해제(보이는 줄만). 줄 높이는 styles.css `.doc-chkt` 만 예외로 촘촘하다.
                    var CHK_COLS = [
                        { who: _t('개발담당자', 'Dev'), pre: '', cols: [['점검요청', _t('점검', 'Req'), 37], ['해당없음', 'N/A', 34]] },
                        { who: _t('시제품담당자', 'Proto'), pre: CHK_PROTO_PRE, cols: [['합격', _t('합', 'OK'), 27], ['불합격', _t('불', 'NG'), 27], ['N/A', 'N/A', 34]] },
                        { who: _t('제품보증담당자', 'QA'), pre: '', cols: [['합격', _t('합', 'OK'), 27], ['불합격', _t('불', 'NG'), 27], ['N/A', 'N/A', 34]] }
                    ];
                    var chkOn = function (id, k) { return _docData(form.id).fields['chk|' + sh.key + '|' + id + '|' + k] === 'O'; };
                    h += '<table class="doc-t doc-chkt" style="table-layout:fixed;"><colgroup><col style="width:84px"><col>'
                       + CHK_COLS.map(function (g) { return g.cols.map(function (c) { return '<col style="width:' + c[2] + 'px">'; }).join(''); }).join('')
                       + '</colgroup><tr><th rowspan="2">' + _esc(_t('항목', 'Group')) + '</th><th rowspan="2">' + _esc(_t('내역', 'Item')) + '</th>'
                       + CHK_COLS.map(function (g) { return '<th colspan="' + g.cols.length + '" class="doc-chk-who">' + _esc(g.who) + '</th>'; }).join('') + '</tr><tr>'
                       + CHK_COLS.map(function (g) {
                           return g.cols.map(function (c) {
                               var k = g.pre + c[0], all = items.length && items.every(function (it) { return chkOn(it.id, k); });
                               return '<th class="doc-chkall' + (all ? ' on' : '') + '" data-doc-chkall="' + _esc(sh.key + '\u0001' + k) + '"'
                                    + ' title="' + _esc(_t(g.who + ' ‘' + c[0] + '’ 열 전체 선택 / 다시 누르면 전체 해제', 'Select / clear the whole column')) + '">'
                                    + _esc(c[1]) + '<b class="doc-noprint">V</b></th>';
                           }).join('');
                       }).join('') + '</tr>';
                    // 🧩 [2026-11-09 요청] 항목(묶음)은 **한 칸으로 묶는다**(rowspan).
                    //    ⚠️ 항목마다 줄이 **둘**(점검 줄 + Note 줄)이라 묶는 높이는 개수 × 2 다.
                    var span = {};
                    for (var a = 0; a < items.length;) {
                        var b = a;
                        while (b + 1 < items.length && items[b + 1].g === items[a].g) b++;
                        span[a] = (b - a + 1) * 2;
                        a = b + 1;
                    }
                    if (!items.length) {
                        h += '<tr><td colspan="10" style="color:#b1432f;">'
                           + (state === 'req' ? _esc(_t('‘점검요청’ 으로 표시된 항목이 없습니다.', 'No items requested.'))
                              : naCount ? _esc(_t('이 장은 전부 ‘해당없음’ 으로 접혀 있습니다.', 'All items are N/A (hidden).'))
                                        : _esc(_t('이 장에 점검할 항목이 없습니다.', 'No items.')))
                           + '</td></tr>';
                    }
                    items.forEach(function (it, n) {
                        var base = 'chk|' + sh.key + '|' + it.id + '|';
                        // ⚠️ [2026-12-07] 시제품·보증 두 묶음이 같은 열쇠(`…|합격`)를 써서 한쪽을 누르면 다른 쪽도 켜졌다.
                        //    보증은 옛 열쇠 그대로(원본저장 Word 의 qa 칸이 그걸 읽는다), 시제품만 `시제품:` 을 붙인다.
                        var cells = CHK_COLS.map(function (g) {
                            return g.cols.map(function (c) {
                                var k = base + g.pre + c[0], on = _docData(form.id).fields[k] === 'O';
                                // ⚠️ 색은 인라인이 아니라 **클래스**(`.doc-chk` / `.on`)로 — 팔레트가 먹어야 한다
                                return '<td class="doc-chk' + (on ? ' on' : '') + '" data-doc-chk="' + _esc(k) + '"'
                                     + ' title="' + _esc(g.who + ' · ' + c[0]) + '">' + (on ? 'V' : '') + '</td>';
                            }).join('');
                        }).join('');
                        // ✏️ [2026-11-09 요청] 내역은 **고칠 수 있다**. 기본값은 카탈로그(js/68)이고
                        //    사람이 고친 것만 저장한다 — 기본값과 같아지면 뺀다(다른 칸과 같은 규칙).
                        //    ⚠️ js/68 을 손으로 고치지 말라는 규칙은 그대로다. 여기 고친 값은 **이 프로젝트**
                        //       것이고, 원본을 다시 뽑아도 안 지워진다.
                        var tkey = base + 'text';
                        var tv = _hasOwn(form.id, tkey) ? _docData(form.id).fields[tkey] : it.q;
                        // ⚠️ 묶음 칸은 **줄바꿈**(`doc-grp`) — `Appearance Inspection`·`조립 성 및 Rework`
                        //    같은 긴 이름이 110px 칸을 삐져나갔다(사용자 지적).
                        // ➕ 그 칸 밑에 **행 추가**를 둔다 — 줄을 하나 더 끼우면 rowspan 셈이 틀어진다.
                        h += '<tr>'
                           + (span[n] ? '<td class="doc-lab doc-grp" style="vertical-align:middle;"'
                                        + ' rowspan="' + span[n] + '">' + _esc(it.g)
                                        + (state === 'req' ? '' :
                                           '<div class="doc-noprint" style="margin-top:3px; font-weight:normal;">'
                                           + '<a href="#" onclick="window._docCheckAddRow(\'' + _esc(form.id) + '\',\''
                                           + _esc(sh.key).replace(/'/g, "\\'") + '\',\'' + _esc(it.g).replace(/'/g, "\\'")
                                           + '\');return false;" style="color:var(--ui-accent, #00707d); font-size:10.5px;">＋ '
                                           + _esc(_t('행 추가', 'Add row')) + '</a></div>')
                                        + '</td>' : '')
                           + '<td><input type="text" class="doc-in' + ((it.added || _hasOwn(form.id, tkey)) ? ' own' : '') + '"'
                           + (it.added ? ' data-doc-add="' + _esc(sh.key) + '\u0001' + _esc(it.g) + '\u0001' + _esc(it.id) + '"'
                                       : ' data-doc-text="' + _esc(tkey) + '" data-doc-def="' + _esc(it.q) + '"')
                           + ' value="' + _esc(tv) + '"' + (it.added ? ' style="width:calc(100% - 20px);"' : '')
                           + (it.added ? ' placeholder="' + _esc(_t('보탤 점검 내역을 적으세요', 'new item')) + '"'
                              : (it.empty ? ' placeholder="' + _esc(_t('지원 해상도에서 고르면 여기에 나옵니다', 'pick resolutions above')) + '"' : ''))
                           + '>'
                           + (it.added ? '<a href="#" onclick="window._docCheckDelRow(\'' + _esc(form.id) + '\',\''
                                         + _esc(sh.key).replace(/'/g, "\\'") + '\',\'' + _esc(it.g).replace(/'/g, "\\'")
                                         + '\',\'' + _esc(it.id) + '\');return false;"'
                                         + ' class="doc-noprint" title="' + _esc(_t('이 줄 빼기', 'remove'))
                                         + '" style="color:#b1432f; margin-left:4px;">✕</a>' : '')
                           + '</td>'
                           + cells
                           + '</tr>'
                           // 📝 확인자 의견 줄 — 원본이 항목마다 하나씩 들고 있다.
                           //   ⚠️ [2026-11-09 요청] 굵은 `Note` 글자는 **지웠다**(항목 칸은 위에서 묶인다)
                           //      — 빈 라벨이 줄마다 끼면 묶음이 끊겨 보인다. 대신 무엇을 적는 칸인지
                           //      **안내 글**로 말한다("비고" 로는 누가 무엇을 적는지 알 수 없다).
                           + '<tr><td colspan="9"><input type="text" class="doc-in" data-doc-key="' + _esc(base + 'note') + '"'
                           + ' value="' + _esc(_docData(form.id).fields[base + 'note'] || '') + '"'
                           + ' placeholder="' + _esc(_t('확인자 의견 란 — 의견을 자유롭게 기재해주세요',
                                                        'Reviewer comment — write freely')) + '"></td></tr>';
                    });
                    h += '</table>';
                    if (naCount) {
                        h += '<div class="doc-noprint" style="margin:2px 0 8px; font-size:11px; color:#868e96;">🙈 '
                           + _esc(_t(naCount + '건은 ‘해당없음’ 으로 접혀 있습니다.', naCount + ' item(s) hidden (N/A).'))
                           + ' <a href="#" onclick="window._docToggleHideNA();return false;"'
                           + ' style="color:var(--ui-accent, #00707d);">' + _esc(_t('펴기', 'show')) + '</a></div>';
                    }
                    if ((sh.items || []).some(function (x) { return RES_GROUPS.indexOf(x.g) >= 0; })) {
                        h += '<div class="doc-noprint" style="margin:2px 0 8px; font-size:11px; color:#868e96;">🖥 '
                           + _esc(_t('이 장의 항목은 위 [# 지원 해상도]에서 고른 것만 나옵니다.',
                                     'Items come from the picked resolutions.'))
                           + ' <a href="#" onclick="window.resOpenPicker && window.resOpenPicker();return false;"'
                           + ' style="color:var(--ui-accent, #00707d);">' + _esc(_t('해상도 고르기', 'pick')) + '</a></div>';
                    }
                });
                h += '<div class="doc-sec-wrap" style="display:none;"><table style="display:none;">';
            } else if (s.kind === 'history') {
                // 📦 샘플 출고 이력 — 회차·출고일자·수량·그룹웨어 의뢰서
                //   ⚠️ 회차는 **적는 값**이다(기본값만 넣어 준다) — 거래선마다 PROTO/ES/PP 가 달라
                //      고르는 목록으로 막으면 새 거래선이 못 들어온다(사용자 결정 2026-11-09).
                var hist = _hist();
                // 📦 단계(PROTO A…) 와 회차(1,2,3…)는 **다른 것**이다 — 한 단계에서 여러 번 만든다.
                h += '<tr><th style="width:90px;">' + _esc(_t('단계', 'Stage')) + '</th>'
                   + '<th style="width:50px;">' + _esc(_t('회차', 'Run')) + '</th>'
                   + '<th style="width:120px;">' + _esc(_t('출고 일자', 'Shipped')) + '</th>'
                   + '<th style="width:80px;">' + _esc(_t('수량', 'Qty')) + '</th>'
                   + '<th>' + _esc(_t('샘플/시제품 의뢰서', 'Sample request')) + '</th>'
                   // 🔗 [2026-11-09 요청] 여기는 원래 `보고서`(지금 보고 있는 그 리포트)라 뜻이 없었다
                   //    — 의뢰서를 **그룹웨어에서 바로 여는 자리**로 바꿨다.
                   + '<th class="doc-noprint" style="width:90px;">' + _esc(_t('열람', 'Open')) + '</th>'
                   + '<th class="doc-noprint" style="width:44px;"></th></tr>';
                if (!hist.length) {
                    h += '<tr><td colspan="7" style="color:#868e96;">'
                       + _esc(_t('아직 출고 이력이 없습니다 — 아래 [＋ 단계 추가]를 누르세요.', 'No shipping history yet.'))
                       + '</td></tr>';
                }
                // ⚠️ 같은 단계·회차가 두 줄이면 **같은 문서**를 가리킨다 — 조용히 두지 않고 드러낸다.
                var labCount = {};
                hist.forEach(function (r) {
                    var L = window._docRoundLabel(r);
                    if (L) labCount[L] = (labCount[L] || 0) + 1;
                });
                hist.forEach(function (r, i) {
                    var rlab = window._docRoundLabel(r);
                    var ron = rlab && window._docState.round === rlab;
                    // 📦 [2026-11-09 사용자 요청] **지금 보고 있는 회차 줄을 표시한다**
                    //   🎨 색은 테마색이 아니라 **보색**이다(사용자 지시) — 캘린더 핀셋 알람·일일보고
                    //      '미작성' 과 같은 규칙이라, 어떤 테마를 골라도 대비되는 색이 자동으로 나온다.
                    //   ⚠️⚠️ 그래서 **인라인이 아니라 클래스**(`doc-hist-now`)다. 인라인 hex 는 js/21 이
                    //      `[style*="#hex"]` 로 테마색만 갈아 끼우므로 보색을 못 만든다.
                    //      기본값은 styles.css, 라이브는 js/21 `_cpApplyLive` — **두 곳을 같이** 고칠 것.
                    //   ⚠️ 인쇄에도 남긴다: 이 보고서가 몇 회차의 것인지가 한눈에 보여야 한다.
                    h += '<tr' + (ron ? ' class="doc-hist-now"' : '') + '>'
                       + '<td><input type="text" class="doc-in' + (ron ? ' doc-hist-now-txt' : '')
                       + '" data-doc-hist="' + i + '|stage" value="' + _esc(r.stage || '') + '">'
                       + (ron ? '<div class="doc-src doc-hist-now-txt">● '
                                + _esc(_t('현재 문서', 'current document')) + '</div>' : '')
                       + (rlab && labCount[rlab] > 1
                          ? '<div class="doc-src" style="color:#b1432f;">⚠️ '
                            + _esc(_t('같은 단계·회차가 둘 — 문서가 하나로 합쳐집니다', 'duplicate stage/run')) + '</div>'
                          : '')
                       + '</td>'
                       // 📦 회차 — 비우거나 1 이면 단계 이름이 곧 문서 이름이다(옛 문서가 그대로 열린다)
                       + '<td><input type="text" class="doc-in" data-doc-hist="' + i + '|seq" value="' + _esc(r.seq || '') + '"'
                       + ' placeholder="1" style="text-align:center;"></td>'
                       + '<td>' + _dateWrap('<input type="text" class="doc-in" data-doc-hist="' + i + '|date" value="' + _esc(r.date || '') + '"' + _dateAttrs() + '>') + '</td>'
                       + '<td><input type="text" class="doc-in" data-doc-hist="' + i + '|qty" value="' + _esc(r.qty || '') + '"'
                       + ' placeholder="' + _esc(_t('예: 24', 'e.g. 24')) + '"></td>'
                       + '<td><input type="text" class="doc-in" data-doc-hist="' + i + '|doc" value="' + _esc(r.doc || '') + '"'
                       + ' placeholder="' + _esc(_t('그룹웨어 문서번호', 'doc no.')) + '">'
                       + '<div class="doc-src doc-noprint">'
                       + '<a href="#" onclick="window._docGwPick(' + i + ');return false;" style="color:var(--ui-accent, #00707d);">🔍 '
                       + _esc(_t('그룹웨어에서 찾기', 'find in groupware')) + '</a>'
                       // 💬 [2026-11-30 사용자 요청] 의뢰서 제목은 20자까지만 — 전체는 말풍선(title)
                       + (r.docTitle ? (function (tt) {
                             var ch = Array.from(String(tt)), cut = ch.length > 20 ? ch.slice(0, 20).join('') + '…' : String(tt);
                             return ' <span style="opacity:.8;" title="' + _esc(tt) + '">' + _esc(cut) + '</span>';
                         })(r.docTitle) : '')
                       + '</div></td>'
                       // 📦 이 회차의 Sample Report 로 — 회차마다 보고서가 따로 생긴다
                       // 🔗 그룹웨어에서 그 의뢰서를 연다 (전용 크롬 — 사람이 로그인해 둔 곳)
                       + '<td class="doc-noprint" style="text-align:center; font-size:11px;">'
                       + (String(r.doc || '').trim() || r.docId
                          ? '<a href="#" onclick="window._docOpenReq(' + i + ');return false;" style="color:var(--ui-accent, #00707d);">🔗 '
                            + _esc(_t('의뢰서 열기', 'Open')) + '</a>'
                          : '<span style="color:#868e96;">' + _esc(_t('의뢰서를 고르세요', 'pick a document')) + '</span>')
                       + '</td>'
                       + '<td class="doc-noprint" style="text-align:center;">'
                       + '<a href="#" onclick="window._docHistDel(' + i + ');return false;" style="color:#b1432f; font-size:11px;">'
                       + _esc(_t('삭제', 'del')) + '</a></td></tr>';
                });
                var ADDBTN = 'padding:4px 10px; font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0;'
                           + ' background:#e0f5f7; color:#00707d; border-radius:5px; font-weight:bold; margin-right:6px;';
                h += '</table><div class="doc-noprint" style="margin-top:6px;">'
                   + '<button onclick="window._docHistAdd()" title="'
                   + _esc(_t('다음 단계 1차 (PROTO A → B → C → ES → PP)', 'next stage')) + '" style="' + ADDBTN + '">＋ '
                   + _esc(_t('단계 추가', 'Add stage')) + '</button>'
                   + '<button onclick="window._docHistAdd(true)" title="'
                   + _esc(_t('같은 단계의 다음 회차 (PROTO A 1차 → PROTO A 2차)', 'next run of the same stage'))
                   + '" style="' + ADDBTN + '">＋ ' + _esc(_t('회차 추가', 'Add run')) + '</button>'
                   + '<span style="margin-left:2px; font-size:11px; color:#868e96;">'
                   + _esc(_t('단계·회차마다 Sample Report 가 따로 생깁니다. 한 단계에서 여러 번 만들면 회차(2,3,4…)를 올리세요 — 1차는 단계 이름 그대로입니다.',
                             'A report per stage/run.')) + '</span></div>'
                   + '<table style="display:none;">';
            } else if (s.kind === 'resolution') {
                // 🖥 지원 해상도 — 고르기는 팝업(js/69), 여기는 **고른 줄만** 보여 준다.
                //   ⚠️ 포트 이름은 `RES_PORTS`(데이터) 한 곳에서 온다. 옛 문서의 `PC` 는 `RGB` 다.
                var rports = window.RES_PORTS || [];
                var rrows = window.resSelectedRows ? window.resSelectedRows() : [];
                h += '<tr><th style="width:44px;">NO</th><th style="text-align:left;">RESOLUTION</th>'
                   + rports.map(function (p) {
                       return '<th title="' + _esc(p.title || p.label) + '" style="width:62px;">' + _esc(p.label) + '</th>';
                   }).join('') + '</tr>';
                if (!rrows.length) {
                    h += '<tr><td colspan="' + (2 + rports.length) + '" style="color:#b1432f;">'
                       + _esc(_t('아직 고른 해상도가 없습니다 — 아래 [🖥 해상도 고르기]를 누르세요.',
                                 'No resolution selected yet.')) + '</td></tr>';
                }
                rrows.forEach(function (r, i) {
                    h += '<tr><td style="text-align:center;">' + (i + 1) + '</td><td>' + _esc(r.label) + '</td>'
                       + rports.map(function (p) {
                           return '<td style="text-align:center;">' + (r.ports[p.key] ? 'O' : '') + '</td>';
                       }).join('') + '</tr>';
                });
                h += '</table><div class="doc-noprint" style="margin-top:6px;">'
                   + '<button onclick="window.resOpenPicker && window.resOpenPicker()"'
                   + ' style="padding:4px 10px; font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0;'
                   + ' background:#e0f5f7; color:#00707d; border-radius:5px; font-weight:bold;">🖥 '
                   + _esc(_t('해상도 고르기', 'Pick resolutions')) + '</button>'
                   + '<span style="margin-left:8px; font-size:11px; color:#868e96;">'
                   + _esc(window.resSummary && window.resSummary()
                          ? window.resSummary()
                          : _t('VESA·CTA 표준 목록에서 고르거나 직접 적어 넣을 수 있습니다.',
                               'Pick from VESA/CTA list or type your own.')) + '</span></div>'
                   + '<table style="display:none;">';
            } else if (s.kind === 'labelitems') {
                // 🏷 [2026-11-12] 라벨 목록 — 개수가 모델마다 다르다(실측 3~5개) → 'check' kind 와
                //    같은 add/del-row 로 받는다. 코드 옆 🔍 는 C:\SAP_DMS\원자재승인원 을 파일명으로
                //    훑는 라우트(`/sap-label-search`)를 부른다(그 폴더는 이름 규칙이 들쭉날쭉해서
                //    6자리 코드가 파일명 어딘가에 있다는 것만 믿고 찾는다).
                // 🖼 [2026-11-12 2차] 원본 문서는 왼쪽 큰 칸에 **라벨 도안 이미지**가 박혀 있다
                //    (실측: 승인원 엑셀 안에 PNG/JPEG 로 그대로 들어있다). "찾기" 결과에서 미리보기
                //    썸네일을 펼쳐 사람이 하나 고르면 그 즉시 저장된다.
                //    ⚠️⚠️ [사용자 지적] 라벨 도안은 **라벨품목코드가 주인**이지 이 프로젝트 것이 아니다
                //    — 같은 코드(예: 124291)를 다른 프로젝트도 쓸 수 있다. 그래서 프로젝트 폴더
                //    (`DOCUMENT/<프로젝트>/...`)가 아니라 **공용 라이브러리**(`라벨도안/<코드>.<ext>`,
                //    PARTS/PANEL 과 같은 성격의 공용 폴더)에 코드 하나당 파일 하나로 둔다 — 한 번
                //    찾아 저장하면 **다른 프로젝트에서도 같은 코드면 바로 보인다**(재검색 불필요).
                //    ⚠️ 한 파일에 로고·치수도면 등 10개 넘게 섞여 있어 자동으로 고르지 않는다.
                var litems = _docData(form.id).labelItems = _docData(form.id).labelItems || [];
                try { _labelNotesRefreshAll(form.id, litems); } catch (e) { /* 비고 갱신 실패가 화면을 막지 않게 */ }
                var lsFrom = (form.perRound && !(window._docStartBannerHtml && window._docStartBannerHtml(form))) ? _labelRoundCopySource() : '';
                if (lsFrom) {
                    h += '<tr><td class="doc-noprint" style="padding:6px 8px; background:#fff8e1; font-size:12px;">'
                       + _esc(_t('이 회차(' + ((window._docState && window._docState.round) || '') + ')는 아직 비어 있습니다.', 'This stage is empty.'))
                       + ' <a href="#" onclick="window._docLabelRoundCopy(\'' + _esc(lsFrom) + '\');return false;">📋 '
                       + _esc(_t(lsFrom + ' 라벨 사양 가져오기', 'Copy from ' + lsFrom)) + '</a></td></tr>';
                }
                if (window._docLabelArtIndex === null && !window._docLabelArtLoading
                    && (Date.now() - window._docLabelArtLoadFailedAt) > 5000) window._docLabelArtLoad();
                // ⚠️⚠️ [2026-11-13, 사용자 신고 "붉은색 표시 항목들이 열 너비에 맞춰지지 않고 넘침"] 이
                //    표가 쓰던 공용 `<table class="doc-t">`(고정폭 아님, auto layout)는 셀 **내용**이
                //    길면 그 칸을 밀어 열 폭이 흐트러진다(폭 지정은 그냥 "희망값"일 뿐이었다) — 기재내용
                //    글상자·긴 표시 목록이 들어오면서 실제로 넘쳤다. **이 표만** `table-layout:fixed`
                //    (전체 % 합 100) 로 바꿔 셀 내용이 아무리 길어도 열 폭 자체는 절대 안 바뀌게 한다
                //    (대신 칸 안에서 줄바꿈·세로로만 늘어난다 — 넘치지 않는다).
                // 📐 [2026-11-13, 사용자 요청: 150%→정정 130%] "라벨 도안 열 너비 130% 늘려줘" —
                //    32%→42%(1.3배), 나머지 5칸은 원래 비율 그대로 줄여서(68% 를 58% 에) 합이 다시 100%.
                // 🔢 [2026-11-13, 사용자 요청] "라벨 도안 왼쪽에 NO 열 추가합시다" — 도면 위
                //    핀(아래 labelattach)이 이 번호로 어느 라벨인지 가리킨다.
                h += '</table><table class="doc-t" style="table-layout:fixed; width:100%;">'
                   // 📐 [2026-11-13 3차, 사용자 요청] "코드는 6자리 고정이니 줄이고 규격을 늘려줘 /
                   //    부착위치도 제품·포장 박스 5글자면 되니 줄여줘 / X 버튼 열 없애고 NO 열
                   //    위로" — ✕ 전용 열을 없애 그만큼(3%)을 포함해 재배분.
                   + '<tr><th style="width:5%;">NO</th>'
                   // 🖨 [2026-12-09, 사용자 신고(인쇄 화면)] 도안 열·도면이 통째로 doc-noprint 라 Ctrl+P 에 안 찍혔다 —
                   //    열·그림은 찍고, 그 안의 조작(크게 보기·올리기·고르기·크기 손잡이)만 doc-noprint.
                   + '<th style="width:40%;">' + _esc(_t('라벨 도안', 'Artwork')) + '</th>'
                   + '<th style="width:15%;">' + _esc(_t('라벨규격', 'Size')) + '</th>'
                   + '<th style="width:8%;">' + _esc(_t('라벨품목코드', 'Code')) + '</th>'
                   + '<th style="width:6%;">' + _esc(_t('부착위치', 'Position')) + '</th>'
                   + '<th style="width:26%;">' + _esc(_t('비고', 'Note')) + '</th></tr>';
                if (!litems.length) {
                    h += '<tr><td colspan="6" style="color:#868e96;">'
                       + _esc(_t('아직 라벨이 없습니다 — 아래 [＋ 라벨 추가]를 누르거나 모델명세서_라벨 엑셀을 불러오세요.',
                                 'No labels yet — add one or import the label spec sheet.')) + '</td></tr>';
                }
                litems.forEach(function (it, i) {
                    var found = window._docLabelFindResult && window._docLabelFindResult[form.id + '|' + i];
                    var itCode = String(it.code || '').trim();
                    var artGroup = (window._docLabelArtGroups && itCode) ? (window._docLabelArtGroups[itCode] || []) : [];
                    // 🗂️ [2026-11-13, 사용자 요청] 이 줄이 고른 적 있으면(`it.artFile`) 그걸, 없으면
                    //    기본(가장 최근 등록분)을 — 단 고른 파일이 그 사이 지워졌을 수 있으니 그룹
                    //    목록에 실제로 있는지 확인한다.
                    var pickedStillThere = it.artFile && artGroup.some(function (g) { return g.name === it.artFile; });
                    var artFile = pickedStillThere ? it.artFile
                        : ((window._docLabelArtIndex && itCode) ? window._docLabelArtIndex[itCode] : null);
                    // ⚠️ [2026-11-13] 비고 열에서도 표시 목록을 보여주려면 artFile 유무와 상관없이 필요하다
                    //    — if/else 안에서만 선언하면 도안 없는 줄에선 `notes` 가 비어 쓰레기값(undefined).
                    // 🔁 [2026-11-19, 사용자 신고 "수정사항 동기화 — 도안 클릭하면 양쪽 모두
                    //    동기화되어야 함"] 이 표 줄은 **지금 당장**(fetch 가 끝나기 전) 그려지므로
                    //    `notes`/`codes` 등이 아직 빈 채다 — 모달을 열 때는 그 사이 fetch 가 이미
                    //    끝나 있어 모달엔 보이는데, 표 썸네일은 그 뒤로 **다시 그려진 적이 없어**
                    //    QR 을 추가해도 영영 안 보였다. fetch 가 끝나면 표를 한 번 더 그린다.
                    if (itCode && window._docLabelNotesCache[itCode] === undefined) {
                        window._docLabelNotesLoad(itCode).then(function () { if (window._docRender) window._docRender(); });
                    }
                    var notes = (itCode && window._docLabelNotesCache[itCode]) || [];
                    var marks = (itCode && window._docLabelMarksCache[itCode]) || [];
                    var boxes = (itCode && window._docLabelBoxesCache[itCode]) || [];
                    var codes = (itCode && window._docLabelCodesCache[itCode]) || [];
                    var lines = (itCode && window._docLabelLinesCache[itCode]) || [];
                    var artCell;
                    // 📤 [2026-11-13, 사용자 요청] "PPT 등으로 완성한 이미지를 바로 올릴 수 있나" — 코드만
                    //    있으면 SAP 검색 없이도 로컬 파일을 바로 공용 도안으로 올린다(크기·회전과 같이
                    //    `_docLabelArtUploadPick` 한 곳).
                    var uploadLink = '<a href="#" onclick="window._docLabelArtUploadPick(\'' + _esc(itCode) + '\',\''
                        + _esc(form.id) + '\',' + i + ');return false;" class="doc-noprint" style="color:#7a5210; font-size:11px;">📤 '
                        + _esc(_t('파일 올리기', 'Upload file')) + '</a>';
                    // 🗂️ [2026-11-13, 사용자 요청] "등록된 여러개 중 선택해서 사용" — 한 코드에 2개
                    //    이상 등록돼 있으면 고르기 줄을 보여준다. 연 상태는 `formId|idx` 로 따로 기억.
                    var artPickKey = form.id + '|' + i;
                    var artPickLink = '';
                    if (artGroup.length > 1) {
                        var artOpen = window._docLabelArtPickOpen && window._docLabelArtPickOpen[artPickKey];
                        artPickLink = '<div class="doc-noprint" data-art-pick style="margin-top:3px; font-size:11px;">'
                            + '<a href="#" onclick="window._docLabelArtPickToggle(\'' + _esc(artPickKey) + '\',event);return false;"'
                            + ' style="color:#7a5210; font-weight:bold;">📚 ' + artGroup.length + _esc(_t('개 등록됨 · 선택', ' registered · choose'))
                            + '</a>' + (artOpen ? '<div style="margin-top:4px; display:flex; flex-wrap:wrap; gap:6px;">'
                                + artGroup.map(function (g) {
                                    var sel = g.name === artFile;
                                    // 🗑️ [2026-11-13, 사용자 요청] "상제(삭제)도 가능하게 해줘 직접등록 후" —
                                    //    썸네일마다 ✕ 를 올려 완전히 지울 수 있게(공용 자료 — 확인창에서 경고).
                                    return '<div style="position:relative; display:inline-block;">'
                                        + '<img src="' + _esc(_docLabelArtSrc(itCode, g.name)) + '" title="' + _esc(g.name)
                                        + '" onclick="window._docLabelArtPick(\'' + _esc(form.id) + '\',' + i + ',\'' + _esc(g.name).replace(/'/g, "\\'")
                                        + '\');return false;" style="max-width:70px; max-height:60px; border-radius:3px; cursor:pointer; display:block;'
                                        + (sel ? ' border:2px solid #1971c2;' : ' border:1px solid #dee2e6;') + '">'
                                        + '<a href="#" title="' + _esc(_t('이 도안 삭제', 'Delete this artwork')) + '"'
                                        + ' onclick="window._docLabelArtDelete(\'' + _esc(itCode) + '\',\'' + _esc(g.name).replace(/'/g, "\\'")
                                        + '\');return false;" style="position:absolute; right:-0.4em; top:-0.4em; width:1.1em; height:1.1em;'
                                        + ' line-height:1.1em; text-align:center; background:#b1432f; color:#fff; border-radius:50%;'
                                        + ' font-size:11px; font-weight:bold; text-decoration:none; box-shadow:0 0 0 1px #fff;">✕</a></div>';
                                }).join('') + '</div>' : '') + '</div>';
                    }
                    if (window._docLabelArtIndex === null) {
                        artCell = '<div style="color:#adb5bd; font-size:10.5px;">' + _esc(_t('불러오는 중…', 'loading…')) + '</div>';
                    } else if (artFile) {
                        // 🖼️🔍 [2026-11-12 11차, 사용자 요청 "문서 기본 양식 반영해서 수정해줘"] 실제
                        //    문서(스크린샷)는 도안 칸이 **작고** 규격/코드/부착위치가 좁은 글자 칸으로
                        //    옆에 나란하다 — 5배로 키운 이미지를 이 표 안에 직접 넣었더니 그 열 폭이
                        //    통째로 깨졌다(사용자 신고: "이미지는 커졌는데 도표는 조정되지 않음").
                        //    표시·자르기·크기조절(모달 전용)은 그대로 **별도 모달**(`_docLabelArtModalOpen`)
                        //    에서만 하되, ⚠️ [2026-11-13, 사용자 요청] 표 썸네일 자체의 **보이는 크기**는
                        //    여기서도 끌어서 조절할 수 있다(`thumbSize`, 모달 `size` 와는 별도 칸) — 가로는
                        //    430px 로 묶어 열 폭(450px)을 못 넘게 한다(11차 사고 재발 방지).
                        var thumbSz = window._docLabelThumbSizeCache && window._docLabelThumbSizeCache[itCode];
                        // ⚠️ [2026-11-13] `max-width:100%` 는 **항상** 둔다 — 고정 폭(`thumbSz`)을 골라도
                        //    표 칸 자체가 더 좁으면(예: 좁은 창) 그 안으로 다시 줄어들어야 넘치지 않는다.
                        var thumbImgStyle = 'border:1px solid #dee2e6; border-radius:3px; display:block; margin:0 auto; cursor:pointer; max-width:100%;'
                            + ((thumbSz && thumbSz.w && thumbSz.h)
                               ? (' width:' + thumbSz.w + 'px; height:' + thumbSz.h + 'px; max-height:none;')
                               : ' max-height:400px;');
                        // 🖼️🖼️ [2026-12-03, 사용자 요청 "엑셀 원본 문서에서처럼 라벨을 그림으로
                        //    표시해주는데 썸네일도 그림으로 표시해줘 / TXT 크기 위치가 맞지 않아서
                        //    썸네일 라벨이 엉망으로 표시됨"] 작은 표 썸네일에서는 글자상자(note)의
                        //    `em` 글자 크기가 **최소 9px 바닥**(`_docLabelNoteFontPx`)에 걸려 이미지
                        //    폭에 안 맞게 커져 버린다 — 라이브 HTML 오버레이 대신, 원본저장 엑셀과
                        //    **같은 함수**(`_docLabelArtSnapshotPng`)로 도안+표시를 한 장의 그림으로
                        //    평평하게 구워 그 그림만 보여준다(그리는 규칙 한 벌 — 화면·엑셀이 항상 같다).
                        //    아직 안 구워졌으면 원본 그림만(오버레이 없이) 먼저 보여주고 뒤에서 굽는다.
                        var hasOverlay = !!(notes.length || marks.length || boxes.length || codes.length || lines.length);
                        var thumbSnap = hasOverlay ? window._docLabelThumbSnapCache[itCode] : undefined;
                        if (hasOverlay && thumbSnap === undefined && window._docLabelThumbSnapEnsure) {
                            window._docLabelThumbSnapEnsure(itCode);
                        }
                        // 굽기에 실패했으면(snap===null) 예전처럼 라이브 오버레이로 대신 보여준다.
                        var useLiveOverlay = hasOverlay && thumbSnap === null;
                        var thumbSrc = (hasOverlay && typeof thumbSnap === 'string') ? thumbSnap : _docLabelArtSrc(itCode, artFile);
                        artCell = '<div style="position:relative; display:inline-block;">'
                                + '<img data-thumb-img="' + _esc(itCode) + '" src="' + _esc(thumbSrc)
                                + '" style="' + thumbImgStyle + '"'
                                + ' onclick="window._docLabelArtModalOpen(\'' + _esc(form.id) + '\',' + i + ');return false;">'
                                + (useLiveOverlay ? (
                                      _docLabelNoteMarkersHtml(notes, false, itCode)
                                    + _docLabelMarkMarkersHtml(marks, false, itCode)
                                    + _docLabelBoxMarkersHtml(boxes, false, itCode)
                                    + _docLabelCodeMarkersHtml(codes, false, itCode)
                                  ) : '')
                                + (hasOverlay && thumbSnap === 'pending' ? '<div class="doc-noprint" style="position:absolute; left:2px; top:2px;'
                                  + ' font-size:10px; color:#868e96; background:rgba(255,255,255,.85); padding:1px 4px; border-radius:3px;">'
                                  + _esc(_t('그리는 중…', 'rendering…')) + '</div>' : '')
                                // 🧹 [2026-11-19, 사용자 요청] "썸네일 오른쪽 하단 모서리 사각형도
                                //    삭제" — 다른 크기조절 손잡이와 같은 방식(보이는 사각형만
                                //    없애고, 끌 수 있는 영역은 그대로 투명하게 남긴다).
                                + '<div data-thumb-resize="' + _esc(itCode) + '" title="' + _esc(_t('끌어서 크기 조절', 'drag to resize')) + '"'
                                + ' class="doc-noprint" style="position:absolute; right:2px; bottom:2px; width:13px; height:13px;'
                                + ' background:transparent; cursor:nwse-resize; z-index:2;"></div></div>'
                                + '<div class="doc-noprint" style="margin-top:3px;"><a href="#" onclick="window._docLabelArtModalOpen(\''
                                + _esc(form.id) + '\',' + i + ');return false;" style="color:var(--ui-accent, #00707d); font-weight:bold; font-size:11px;">🔍 '
                                + _esc(_t('크게 보기', 'View / edit')) + (notes.length ? ' (' + notes.length + ')' : '') + '</a>'
                                + (thumbSz ? ' · <a href="#" onclick="window._docLabelThumbSizeReset(\'' + _esc(itCode)
                                  + '\');return false;" class="doc-noprint" style="color:#495057; font-size:11px;">↺ '
                                  + _esc(_t('기본 크기', 'Reset size')) + '</a>' : '')
                                + ' · <a href="#" onclick="window._docLabelArtCopy(\'' + _esc(itCode) + '\');return false;" class="doc-noprint" style="color:#495057; font-size:11px;" title="' + _esc(_t('표시까지 한 장의 그림으로 클립보드에 — 다른 곳에 Ctrl+V', 'Copy as image (with marks) — paste anywhere')) + '">📋 ' + _esc(_t('그림 복사', 'Copy image')) + '</a>'
                                + ' · ' + uploadLink + '</div>' + artPickLink;
                    } else {
                        artCell = '<div style="width:100%; max-width:400px; height:300px; margin:0 auto; display:flex; align-items:center;'
                            + ' justify-content:center; background:#f8fbfb; border:1px dashed #cfe3e5; border-radius:4px;'
                            + ' box-sizing:border-box; color:#adb5bd; font-size:11px;" class="doc-noprint">' + _esc(_t('도안 없음', 'no artwork')) + '</div>'
                            + '<div class="doc-noprint" style="margin-top:3px;">' + uploadLink + '</div>' + artPickLink;
                    }
                    // 🔍 [2026-11-12 10차, 사용자 요청] "도안 찾기" 글자는 지우고 아이콘만 남긴다 —
                    //    같은 아이콘을 **규격 칸**에도 달아, 코드를 몰라도 규격(예: "75 X 70")만으로
                    //    찾을 수 있게 한다(서버가 파일명에서 공백 무시 부분일치로 찾는다).
                    var _findIconBtn = 'padding:3px 6px; font-size:12px; line-height:1; cursor:pointer;'
                        + ' border:1px solid #a3d9e0; border-radius:4px; background:#e0f5f7; color:#00707d;'
                        + ' font-weight:bold; vertical-align:middle;';
                    // ⚠️⚠️ [2026-11-13, 사용자 신고] input+button 을 `white-space:nowrap` 으로 한 줄에
                    //    묶었더니(고정 폭 76~86px + 버튼) 좁아진 열(10%) 을 넘쳤다 — `flex-wrap:wrap` 으로
                    //    바꿔 모자라면 버튼이 **다음 줄로** 내려가게 한다(열 폭 자체는 절대 안 넘친다).
                    // 🗑️ [2026-11-13 3차, 사용자 요청] "X 버튼 열은 삭제하고 NO 숫자 열 상단으로" —
                    //    전용 열 없애고 이 칸 안에서 ✕(위) · 번호(아래)로 쌓는다.
                    // 🗑️🗑️ [2026-11-13 4차, 사용자 요청] "숫자 왼쪽으로 X 박스로 만들어서 배치해줘" —
                    //    위아래 쌓기 대신 가로로 [✕ 박스] [번호] 로, ✕ 는 테두리 있는 작은 박스로.
                    // ⚠️ NO 숫자는 인쇄에도 남아야 하니 `<td>` 자체엔 doc-noprint 를 안 주고,
                    //    ✕ 버튼에만 준다(인쇄 땐 버튼만 사라지고 번호는 그대로).
                    // 🧩 [2026-12-01] ✕ 상자 → NO 칸 ↑↓＋− 팝업(앱 공용 모양, `_rowNoHtml`)
                    var lk = 'l:' + form.id + ':' + i;
                    _rowOpsReg[lk] = _labelRowOps(form.id, i);
                    h += '<tr>'
                       + _rowNoHtml(i + 1, lk)
                       + '<td style="text-align:center; vertical-align:middle; padding:5px;">' + artCell + '</td>'
                       // 📋 [2026-11-13, 사용자 요청] "라벨 규격은 자동으로 내역이 적용되는 구조이니
                       //    돋보기는 필요 없을것 같은데 사용자 작성란은 아래로 이동 배치해줘" — 코드로
                       //    찾을 때 같이 받아온 SAP 자재내역(`it.sapDesc`, MAKTX)을 **먼저**(읽기 전용,
                       //    규격을 몰라도 코드만 있으면 자동으로 채워짐), 사람이 직접 쓰는 입력칸은
                       //    **그 아래**(비고 칸과 같은 순서). 규격 전용 돋보기(크기로 찾기)는 뺐다 —
                       //    코드 조회가 이미 내역을 자동으로 보여주므로 중복.
                       + '<td>' + (it.sapDesc ? '<div class="doc-noprint" style="font-size:10px; color:#495057;'
                         + ' white-space:normal; word-break:break-all; margin-bottom:4px;" title="' + _esc(_t('SAP 자재내역', 'SAP material description'))
                         + '">🏭 ' + _esc(it.sapDesc) + '</div>' : '')
                       + '<input type="text" class="doc-in" data-doc-litem="' + i + '|size" value="' + _esc(it.size || '')
                       + '" placeholder="예: 75 X 70" style="font-size:11.5px; width:100%; box-sizing:border-box;"></td>'
                       + '<td><div style="display:flex; flex-wrap:wrap; align-items:center; gap:3px;">'
                       + '<input type="text" class="doc-in" data-doc-litem="' + i + '|code"'
                       + ' value="' + _esc(it.code || '') + '" placeholder="예: 124291"'
                       + ' style="font-size:11.5px; width:0; flex:1 1 64px; min-width:52px;">'
                       + '<button class="doc-noprint" title="' + _esc(_t('코드로 도안 찾기', 'Find artwork by code')) + '"'
                       + ' onclick="window._docLabelFind(\'' + _esc(form.id) + '\',' + i + ')" style="' + _findIconBtn + '">🔍</button>'
                       // 🤖 [2026-11-13, 사용자 요청] "코드를 넣지 않는 경우는 AI 문답 창을 띄워서 찾도록 유도"
                       + (it.code ? '' : '<a href="#" onclick="window._docLabelAskAiCode(\'' + _esc(form.id) + '\',' + i
                         + ');return false;" class="doc-noprint" title="' + _esc(_t('AI 문답으로 코드 찾기', 'Ask AI to find the code'))
                         + '" style="' + _findIconBtn + '">🤖</a>')
                       + '</div></td>'
                       + '<td><input type="text" class="doc-in" data-doc-litem="' + i + '|position" value="'
                       + _esc(it.position || '') + '" placeholder="예: 제품 / C.T BOX" style="font-size:11.5px;"></td>'
                       // 📋 [2026-11-13, 사용자 요청] "비고 사용자 작성란은 아래로 이동" — 도안 위 표시
                       //    내용(읽기 전용 "1. 2. 3." 요약)을 **먼저**, 사람이 직접 쓰는 textarea 는 **그 아래**.
                       // 📐 [2026-11-13, 사용자 요청 "아래와 같이 정렬되게 해줘"] 한 항목의 글이
                       //    여러 줄(`\n`)이면 이어지는 줄이 "1. " 글자 뒤(= 실제 내용 시작 위치)에
                       //    맞춰 들여써지게 — 전형적인 매달린 들여쓰기(hanging indent) 기법:
                       //    `padding-left` 로 모든 줄을 밀어 두고 `text-indent` 음수로 **첫 줄만**
                       //    도로 왼쪽 끝까지 당긴다(번호는 첫 줄에만 있으니).
                       + '<td>' + (notes.length ? '<div style="font-size:10.5px; color:#495057; text-align:left;'
                         + ' margin-bottom:4px;">'
                         // 📐 [2026-11-13, 사용자 요청] "한칸만 왼쪽으로 이동하면 좋을것 같음" — 들여쓰기
                         //    1.4em 은 너무 멀었다. 1.1em 으로 한 칸만큼 당김.
                         + notes.map(function (n, ni) {
                             return '<div style="padding-left:1.1em; text-indent:-1.1em; white-space:pre-line;">'
                                 + (ni + 1) + '. ' + _esc(_labelMarkShow(itCode, n)) + '</div>';
                           }).join('') + '</div>' : '')
                       // ⚠️ [2026-11-13, 사용자 요청] 비고도 기재내용과 같은 이유로 textarea — 한 줄
                       //    `<input>` 은 Enter 로 줄을 못 나눈다.
                       + '<textarea class="doc-in" data-doc-litem="' + i + '|note" rows="2"'
                       + ' style="font-size:11.5px; width:100%; box-sizing:border-box; text-align:left; resize:vertical; font-family:inherit;">'
                       + _esc(it.note || '') + '</textarea>'
                       + '</td>'
                       + '</tr>';
                    if (found) {
                        h += '<tr><td colspan="6" class="doc-noprint" style="font-size:11px; color:#495057;'
                           + ' background:#f8fbfb; padding:3px 8px; position:relative;">'
                           + '<a href="#" onclick="window._docLabelFindResultClose(\'' + _esc(form.id) + '|' + i + '\');return false;"'
                           + ' title="' + _esc(_t('닫기', 'close')) + '" style="position:absolute; right:4px; top:3px; color:#b1432f;'
                           + ' font-weight:bold; text-decoration:none;">✕</a>' + found + '</td></tr>';
                    }
                });
                h += '</table><div class="doc-noprint" style="margin-top:6px; display:flex; align-items:center; gap:14px;">'
                   + (litems.length ? '' : '<a href="#" onclick="window._docLabelItemAdd(\'' + _esc(form.id) + '\');return false;"'
                   + ' style="color:var(--ui-accent, #00707d); font-size:11.5px; font-weight:bold;">＋ ' + _esc(_t('라벨 추가', 'Add label'))
                   + '</a>')
                   // 📐 [2026-11-13, 사용자 요청] 썸네일을 끌어서 늘일 때 비율을 지킬지 — 모달의 체크와
                   //    같은 전역 값을 공유한다(둘 다 같은 `_docLabelAspectLock` 을 본다).
                   + '<label style="font-size:11px; color:#495057; cursor:pointer; font-weight:normal;">'
                   + '<input type="checkbox" ' + (window._docLabelAspectLock ? 'checked' : '')
                   + ' onchange="window._docLabelAspectLock=this.checked;" style="vertical-align:middle; margin-right:3px;">'
                   + _esc(_t('도안 크기조절 비율 고정', 'Lock aspect ratio when resizing artwork')) + '</label>'
                   + '</div><table style="display:none;">';
            } else if (s.kind === 'labelattach') {
                // 🗺️📦 [2026-11-13, 사용자 요청] "인증·정격 표시 항목은 삭제하고 도면 추가해서
                //    부착 위치 표현하는 기능을 추가" + "제품 도면과 동일한 기능으로 포장 박스도" —
                //    도면(제품 또는 포장 박스, `s.scope`) 위에 위 라벨 목록의 라벨이 어디 붙는지 표시.
                var scope2 = s.scope || 'product';
                var la2 = _docLabelAttachData(form.id, scope2);
                var litems2 = _docData(form.id).labelItems || [];
                // 🗂️🗂️ [2026-12-04, 사용자 신고(스크린샷) "전체가 전후측 모두 보여주는 기능인데
                //    동작 안됨 / 아니면 전후측 중복 선택도 가능하게"] 탭(단일 선택)을 토글
                //    (다중 선택)로 — 고른 면을 전부 아래에 차례로 보여준다. 2개 이상 고르면
                //    각자 제 사진 위에서 그대로 표시·지점을 찍고 끌 수 있다(각자 독립된 데이터라
                //    `view2` 를 그 블록 안 모든 호출에 같이 실어 보낸다).
                h += '<tr><td style="padding:8px;">'
                   + '<div class="doc-noprint" style="margin-bottom:8px;">' + DOC_LABEL_ATTACH_VIEWS.map(function (v) {
                       var on = !!la2.viewSel[v.key];
                       return '<a href="#" onclick="window._docLabelAttachViewToggle(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\''
                           + _esc(v.key) + '\');return false;" style="margin-right:8px; padding:3px 12px; border-radius:5px; text-decoration:none;'
                           + ' font-weight:bold;' + (on ? ' background:#1971c2; color:#fff;' : ' background:#f1f3f5; color:#000;') + '">'
                           + _esc(_t(v.label, v.labelEn)) + '</a>';
                   }).join('')
                   + '<span style="font-size:10.5px; color:#868e96; font-weight:normal;">'
                   + _esc(_t('(여러 면을 함께 고를 수 있습니다)', '(pick more than one to show them together)')) + '</span>'
                   + '</div>';
                if (!litems2.length) {
                    h += '<div class="doc-noprint" style="color:#868e96; font-size:11.5px;">'
                       + _esc(_t('위 라벨 목록에 라벨을 먼저 추가하세요.', 'Add labels in the list above first.')) + '</div>';
                } else {
                    var selViews2 = DOC_LABEL_ATTACH_VIEWS.filter(function (v) { return la2.viewSel[v.key]; });
                    selViews2.forEach(function (vv2, vi2) {
                        var view2 = vv2.key;
                        var vd2 = la2.views[view2];
                        var placing2 = (window._docLabelAttachPlacing && window._docLabelAttachPlacing.id === form.id
                            && window._docLabelAttachPlacing.scope === scope2 && window._docLabelAttachPlacing.view === view2)
                            ? window._docLabelAttachPlacing.labelIdx : null;
                        // 🎯 [2026-12-04, 사용자 요청] 핀 배치와 같은 식의 "도면을 클릭하세요" 대기 상태 —
                        //    정확한 부착 지점을 찍는 중인지.
                        var pointPlacing2 = (window._docLabelAttachPointPlacing && window._docLabelAttachPointPlacing.id === form.id
                            && window._docLabelAttachPointPlacing.scope === scope2 && window._docLabelAttachPointPlacing.view === view2)
                            ? window._docLabelAttachPointPlacing.mi : null;
                        // ✂️ [2026-12-04, 사용자 요청 "여백도 자를수 있도록"] 지금 이 자리에서
                        //    범위를 드래그해 고르는 중인지 — 핀·지점 찍기와 같은 틀(하나만).
                        var cropping2 = !!(window._docLabelAttachCropState && window._docLabelAttachCropState.id === form.id
                            && window._docLabelAttachCropState.scope === scope2 && window._docLabelAttachCropState.view === view2);
                        // 🏷️ 2개 이상 함께 보일 때만 그 면 이름을 작게 끼워 "지금 보는 게 어느 면인지" 알려준다.
                        if (selViews2.length > 1) h += '<div style="font-size:12px; font-weight:bold; color:#000; margin:' + (vi2 ? '16px' : '0') + ' 0 4px;'
                            + ' padding-top:' + (vi2 ? '10px' : '0') + ';' + (vi2 ? ' border-top:1px dashed #dee2e6;' : '') + '">'
                            + _esc(_t(vv2.label, vv2.labelEn)) + '</div>';
                        if (!_laViewFile(vd2)) {
                            h += '<div class="doc-noprint" style="color:#868e96; font-size:11.5px; margin-bottom:8px;">'
                               + _esc(_t('이 면의 도면(PDF·이미지)을 올리면 라벨을 어디에 붙일지 표시할 수 있습니다. (Ctrl+V 로 붙여넣기도 됩니다)',
                                         'Upload this view\'s drawing (PDF/image) to mark where each label attaches. (Ctrl+V paste also works)')) + '</div>'
                               // 📋 [2026-12-04, 사용자 요청 "도면 올리기에서 그림 복사 붙여넣기도 바로
                               //    적용되도록"] `data-la-pick` 에 지금 이 자리의 id·scope·면을 실어 둬서
                               //    아래 전역 paste 리스너가 "지금 보이는, 아직 도면이 없는 자리"를 찾는다.
                               + '<button class="doc-noprint" data-la-pick="' + _esc(form.id) + '|' + _esc(scope2) + '|' + _esc(view2) + '" onclick="window._docLabelAttachPick(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\')" style="padding:5px 12px;'
                               + ' font-size:11.5px; cursor:pointer; border:1px solid #a3d9e0; background:#e0f5f7; color:#000; border-radius:5px; font-weight:bold;">📤 '
                               + _esc(_t('파일 올리기', 'Upload file')) + '</button>'
                               + _laLinkBtnHtml(form.id, scope2, view2)
                               + (window._docLabelAttachLinkOpen === form.id + '|' + scope2 + '|' + view2 ? _laLinkListHtml(form.id, scope2, view2) : '');
                        } else {
                            var laF = _laViewFile(vd2), laK = _pmPrevKey(laF);
                            var laIsPdf = _pmIsPdf(laF), laN = 0, laPgs = [1], laSrc = {};
                            var laWait = '';
                            if (laIsPdf) {
                                laN = _pmPages[laK] || 0;
                                if (_pmPrevFail[laK]) laWait = _t('미리보기를 못 만들었습니다 (', 'Preview failed (') + _pmPrevFail[laK] + ')';
                                else if (!laN) { _pmPrevLoad(laF); laWait = _pmWaitMsg(laF); }
                                else {
                                    laPgs = _pmParsePages(vd2.pages, laN).slice(0, PM_MAX_PAGES);
                                    laPgs.forEach(function (pg) {
                                        laSrc[pg] = _pmPrev[laK + '#' + pg];
                                        if (!laSrc[pg] && !_pmPrevFail[laK + '#' + pg]) _pmRenderPage(laK, pg);
                                    });
                                }
                            } else laSrc[1] = _attUrl(laF);
                            // ✂️ [2026-12-04] 여러 쪽이 한꺼번에 보이면 "어느 쪽을 자르는 건지"가
                            //    애매해진다 — 한 쪽만 고른 PDF 또는 평범한 이미지일 때만 자를 수 있다.
                            var canCrop2 = !laIsPdf || laPgs.length === 1;
                            if (laIsPdf && laN > 1) {
                                h += '<div class="doc-noprint" style="display:flex; align-items:center; flex-wrap:wrap; gap:4px; margin-bottom:6px; font-size:11.5px; color:#555;">'
                                   + '<span>' + _esc(_t('보일 쪽', 'Pages')) + '</span>'
                                   + '<span style="color:#888;">/ ' + _esc(_t('전체 ', 'of ') + laN + _t('쪽', '')) + '</span>'
                                   + _pageBtnsHtml(laN, vd2.pages,
                                        function (pg) { return 'window._docLabelAttachPageToggle(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\',' + pg + ')'; },
                                        'window._docLabelAttachPagesSet(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\',\'전부\')')
                                   + '</div>';
                            }
                            if (laWait) {
                                h += '<div data-doc-pm-wait="1" style="height:120px; display:flex; align-items:center; justify-content:center; border:1px dashed #ced4da;'
                                   + ' border-radius:4px; color:#868e96; font-size:11.5px;">📄 ' + _esc(laWait) + '</div>';
                            }
                            if (!laWait) laPgs.forEach(function (pg, pi) {
                                if (laPgs.length > 1) h += '<div style="font-size:10.5px; color:#888; margin:' + (pi ? '10px' : '0') + ' 0 2px;">'
                                    + _esc(pg + _t('쪽', ' p') + ' / ' + laN) + '</div>';
                                if (!laSrc[pg]) {
                                    h += '<div data-doc-pm-wait="1" style="height:120px; display:flex; align-items:center; justify-content:center; border:1px dashed #ced4da;'
                                       + ' border-radius:4px; color:#868e96; font-size:11.5px;">📄 ' + _esc(pg + _t('쪽 그리는 중…', ' p rendering…')) + '</div>';
                                    return;
                                }
                                h += '<div style="position:relative; display:inline-block;">'
                                   + '<img data-attach-img data-attach-img-id="' + _esc(form.id) + '" data-attach-img-scope="' + _esc(scope2)
                                   + '" data-attach-img-view="' + _esc(view2) + '"'
                                   + ' src="' + _esc(laSrc[pg])
                                   // 📐 [2026-12-04, 사용자 요청 "그림 크기도 늘리고 줄일수 있도록"] 고른 크기(`vd2.size`)가
                                   //    있으면 그걸 쓰고, 없으면 예전처럼 화면에 맞춰 자동으로 줄어든다.
                                   + '" style="' + (vd2.size ? ('width:' + vd2.size.w + 'px; height:' + vd2.size.h + 'px; ') : 'max-width:100%; max-height:70vh; ')
                                   + 'display:block; border:1px solid #dee2e6; border-radius:3px;'
                                   + (placing2 != null || pointPlacing2 != null || cropping2 ? ' cursor:crosshair;' : ' cursor:default;')
                                   + '" onclick="window._docLabelAttachImgClick(event,\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\',' + pg + ')">'
                                   + _docLabelAttachMarkersHtml(vd2.marks, placing2 == null && pointPlacing2 == null, form.id, scope2, view2, litems2, laIsPdf ? pg : 0)
                                   // 📐 끌어서 크기 조절 — 자르는 중엔 선택 드래그와 겹치지 않게 숨긴다.
                                   + (cropping2 ? '' : '<span class="doc-noprint" data-attach-size-handle title="' + _esc(_t('끌어서 크기 조절', 'drag to resize'))
                                       + '" style="position:absolute; right:-5px; bottom:-5px; width:14px; height:14px; background:#fff;'
                                       + ' border:1px solid #868e96; border-radius:2px; cursor:nwse-resize; z-index:3;"></span>')
                                   + '</div>';
                            });
                            h += '<div class="doc-noprint" style="font-size:10px; word-break:break-all; margin-top:3px; color:#555;">' + _esc(laF.orig || laF.name) + '</div>'
                               + '<div class="doc-noprint" style="margin-top:6px; font-size:11.5px;">'
                               + (placing2 != null
                                  ? '<span style="color:#e03131; font-weight:bold;">' + _esc(_t('도면을 클릭하세요…', 'Click the drawing…')) + '</span>'
                                    + ' <a href="#" onclick="window._docLabelAttachDisarm();return false;" style="color:#000;">'
                                    + _esc(_t('취소', 'cancel')) + '</a>'
                                  : pointPlacing2 != null
                                  ? '<span style="color:#e03131; font-weight:bold;">' + _esc(_t('정확한 부착 지점을 클릭하세요…', 'Click the exact attach point…')) + '</span>'
                                    + ' <a href="#" onclick="window._docLabelAttachPointDisarm();return false;" style="color:#000;">'
                                    + _esc(_t('취소', 'cancel')) + '</a>'
                                  // ✂️ [2026-12-04, 사용자 요청 "여백도 자를수 있도록"] 핀·지점 찍기와 같은 틀 —
                                  //    범위를 고르기 전엔 취소만, 고르고 나면 적용도 같이 보인다.
                                  : cropping2
                                  ? '<span style="color:#e03131; font-weight:bold;">' + _esc(_t('드래그해서 자를 범위를 고르세요…', 'Drag to select the crop area…')) + '</span>'
                                    + (window._docLabelAttachCropState.sel
                                       ? ' <a href="#" onclick="window._docLabelAttachCropApply();return false;" style="color:#1971c2; font-weight:bold;">✂️ ' + _esc(_t('적용', 'Apply')) + '</a>'
                                       : '')
                                    + ' <a href="#" onclick="window._docLabelAttachCropCancel();return false;" style="color:#000;">'
                                    + _esc(_t('취소', 'cancel')) + '</a>'
                                  : '<span style="color:#000;">' + _esc(_t('표시할 라벨: ', 'Mark label: ')) + '</span>'
                                    + litems2.map(function (it, li) {
                                        return '<a href="#" onclick="window._docLabelAttachArm(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\',' + li + ');return false;"'
                                            + ' title="' + _esc((it.code || it.size || '-') + (it.position ? ' / ' + it.position : '')) + '"'
                                            + ' style="margin-right:8px; color:#000; font-weight:bold;">📍' + (li + 1) + '</a>';
                                      }).join('')
                                    + ' · <a href="#" onclick="window._docLabelAttachPick(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\');return false;" style="color:#000;">↺ '
                                    + _esc(_t('도면 바꾸기', 'Replace drawing')) + '</a>'
                                    + (canCrop2 ? ' · <a href="#" onclick="window._docLabelAttachCropArm(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\');return false;" style="color:#000;">✂️ '
                                        + _esc(_t('여백 자르기', 'Crop margins')) + '</a>' : '')
                                    + (vd2.size ? ' · <a href="#" onclick="window._docLabelAttachSizeReset(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\');return false;" style="color:#000;">↺ '
                                        + _esc(_t('원본 크기', 'Original size')) + '</a>' : '')
                                    + ' · <a href="#" onclick="window._docLabelAttachReset(\'' + _esc(form.id) + '\',\'' + _esc(scope2) + '\',\'' + _esc(view2) + '\');return false;" style="color:#b1432f;">🗑️ '
                                    + _esc(_t('삭제', 'Delete')) + '</a>')
                               + '</div>'
                               + (placing2 == null ? '<div class="doc-noprint" style="margin-top:6px;">' + _laLinkBtnHtml(form.id, scope2, view2, true) + '</div>' : '')
                               + (window._docLabelAttachLinkOpen === form.id + '|' + scope2 + '|' + view2 ? _laLinkListHtml(form.id, scope2, view2) : '');
                        }
                    });
                }
                h += '</td></tr>';
            } else if (s.kind === 'text') {
                var tv = _hasOwn(form.id, s.key) ? _docData(form.id).fields[s.key] : '';
                h += '<tr><td><textarea data-doc-key="' + _esc(s.key) + '" rows="3" placeholder="' + _esc(s.hint || '')
                   + '" class="doc-in" style="resize:vertical;">' + _esc(tv) + '</textarea></td></tr>';
            } else if (s.kind === 'revhist') {
                h += _revHistHtml(form);
            } else if (s.kind === 'custom' && typeof s.render === 'function') {
                // 🧾 [2026-12-09] 서식이 그리는 구역(원본 엑셀 시트 모양 — 병합·소계 줄) — 입력칸·계산 칸은 `_docRenderApi` 로만.
                //    render 는 자기 `<table …>` 를 열고 닫지 않는다(바깥이 닫는다, optical 과 같은 방식).
                h = h.replace(/<table class="doc-t">$/, '');
                try { h += s.render(_docRenderApi(form, ctx)); } catch (e) { h += '<table class="doc-t"><tr><td style="color:#b1432f;">' + _esc(String(e && e.message || e)) + '</td></tr>'; }
            } else if (s.kind === 'table') {
                // 📐 열 폭은 데이터(`colWidths`) · 🧩 첫 열 NO + 줄 ↑↓＋− 팝업 — `_tblHtml` 한 곳
                h += _tblHtml(form, s, ctx);
            } else if (s.kind === 'optical') {
                // 🔬 [2026-12-07 리뉴얼] 엑셀 '광측정결과' 시트 모양 — SPL.1, SPL.2 … 누적, 왼쪽 묶음 칸 + 오른쪽 9포인트·삼원색 줄.
                //   기본은 이 회차만(편집), 토글로 전체 회차를 모아 본다(읽기 전용 — 저장은 회차별 그대로).
                h = h.replace(/<table class="doc-t">$/, '');
                var showAll = !!window._docState.opticalAllRounds;
                var ptsAll = !!window._docState.opticalPtsOpen, ptsRows = window._docState.opticalPtsRows || {};
                var span = 2;
                var spec = _optSpec(form.id);
                var rowsToShow = [];
                if (showAll) {
                    _docRounds().forEach(function (rd) {
                        _optRoundList(rd).forEach(function (it, ri) { rowsToShow.push({ it: it, round: rd, no: ri + 1, idx: ri }); });
                    });
                } else {
                    (_docData(form.id).opticalLogs || []).forEach(function (it, ri) { rowsToShow.push({ it: it, round: st.round, no: ri + 1, idx: ri }); });
                }
                var IN = function (key, val, cls, ph) {
                    return '<input type="text" class="opt-in' + (cls ? ' ' + cls : '') + '" data-doc-opt="' + key + '" value="' + _esc(val == null ? '' : val) + '"'
                        + (ph ? ' placeholder="' + _esc(ph) + '"' : '') + '>';
                };
                var nLeft = 12 + (showAll ? 1 : 0);   // 비고는 열이 아니라 샘플 아래 넓은 칸(2026-12-07 사용자 요청)
                var nCols = nLeft + 1 + 3 + 3;
                // 📏 오른쪽 10열(구분~PQ)은 같은 폭 — 그 아래 9P Lv 10칸과 등간격으로 맞는다(2026-12-07 사용자 요청)
                var EQ = 'width:42px; min-width:42px;';
                var TH = function (label, tip, style, rawLabel) {
                    return '<th' + (style ? ' style="' + style + '"' : '') + ' title="' + _esc(tip) + '">' + (rawLabel ? label : _esc(label)) + '</th>';
                };
                h += '<div class="opt-wrap"><table class="doc-t doc-opt"><thead><tr>'
                   + (showAll ? '<th>' + _esc(_t('회차', 'Round')) + '</th>' : '')
                   // 🏷 [2026-12-07 사용자 요청] 머리글은 짧게, 풀이는 말풍선(title)
                   + TH('NO', _t('샘플 번호 — 눌러서 행 이동·추가·삭제', 'Sample no.'), 'min-width:46px;')
                   + TH('R', _t('R LUT — 보정 결과 표 Index 255 줄', 'R LUT (Index 255)')) + TH('G', _t('G LUT — Index 255 줄', 'G LUT (Index 255)'))
                   + TH('B', _t('B LUT — Index 255 줄', 'B LUT (Index 255)')) + TH('Dim', _t('Dimming — 리포트의 PWM 값', 'Dimming (report PWM)'))
                   + TH('X', _t('색좌표 x ×1000 (0.305 = 305)', 'x ×1000')) + TH('Y', _t('색좌표 y ×1000', 'y ×1000'))
                   + TH('Lv', _t('휘도 cd/m² — Index 255 줄', 'Luminance cd/m²'))
                   + TH(_t('등급', 'Grade'), _t('등급', 'Grade'))
                   + TH(_t('구분', 'Type'), _t('구분', 'Type'), EQ) + TH('Aging<br>(min)', _t('Aging 시간(분)', 'Aging time (min)'), EQ + ' white-space:nowrap; word-break:normal;', true)
                   + TH(_t('라벨', 'Label'), _t('라벨', 'Label'), EQ)
                   + '<th class="opt-axis-h" style="' + EQ + '"><a href="#" class="doc-noprint" onclick="window._docOpticalTogglePts();return false;"'
                   + ' title="' + _esc(ptsAll ? _t('9포인트 모두 접기', 'Fold all 9 points') : _t('9포인트(균일도) 모두 펼치기 — 손으로 적는 값, 샘플 아래 줄에 펼쳐져 표 폭은 그대로', 'Unfold all 9 points (manual) — opens below each sample')) + '">'
                   + (ptsAll ? '▾ 9P' : '▸ 9P') + '</a></th>';
                h += TH('R', _t('R 원색 좌표 (위 x · 아래 y)', 'Red primary x / y'), EQ) + TH('G', _t('G 원색 좌표 (위 x · 아래 y)', 'Green primary x / y'), EQ)
                   + TH('B', _t('B 원색 좌표 (위 x · 아래 y)', 'Blue primary x / y'), EQ)
                   + TH('Unif.', _t('Uniformity(균일도) = 9포인트 Lv 최소/최대', 'Uniformity = 9-point Lv min/max'), EQ)
                   + TH('Gamut', _t('Color Gamut (%NTSC) — 누르면 NTSC 대비 CIE 그래프', 'Color Gamut (%NTSC)'), EQ)
                   + TH('PQ', _t('LNW PQ Check — 리포트 판정', 'LNW PQ check'), EQ)
                   + '</tr></thead><tbody>';
                // ── SPEC 줄(엑셀 F6~H8) — 사람이 적으면 그 값, 비우면 Customer SPEC → 리포트 타겟 ──
                var SP = function (k, w, ph) {
                    return '<input type="text" class="opt-in" style="width:' + w + 'px;" data-doc-optspec="' + k + '"'
                        + ' value="' + _esc(spec[k + 'Own'] ? spec[k] : '') + '" placeholder="' + _esc(ph || '') + '"'
                        + (showAll ? ' disabled' : '') + ' title="' + _esc(spec.auto.src[k] || _t('비우면 Customer SPEC · 리포트 타겟', 'blank = Customer SPEC / report target')) + '">';
                };
                var spX = spec.auto.x ? _optFmt1000(spec.auto.x) : '', spY = spec.auto.y ? _optFmt1000(spec.auto.y) : '';
                h += '<tr class="opt-spec"><td colspan="' + (5 + (showAll ? 1 : 0)) + '" class="doc-lab" style="text-align:center;">SPEC'
                   + '<div style="font-size:9.5px; font-weight:normal; color:#868e96;">' + _esc(_t('Auto calibration 후 값', 'after auto calibration')) + '</div></td>'
                   + '<td>' + SP('x', 36, spX) + '<div>±' + SP('xTol', 34, spec.auto.xTol) + '</div></td>'
                   + '<td>' + SP('y', 36, spY) + '<div>±' + SP('yTol', 34, spec.auto.yTol) + '</div></td>'
                   + '<td>' + SP('lv', 46, spec.auto.lv || 'Min-max') + '<div style="font-size:9.5px; color:#868e96;">Min-max</div></td>'
                   + '<td colspan="' + (nCols - 8 - (showAll ? 1 : 0)) + '"></td></tr>';
                if (!rowsToShow.length) {
                    h += '<tr><td colspan="' + nCols + '" style="color:#868e96; text-align:left;">'
                       + _esc(_t('아직 측정 이력이 없습니다 — 아래 [📂 리포트 불러오기](Final_Report TXT 하나씩·여러 개·zip) 또는 [✍️ 수동 작성]을 눌러 주세요.',
                                 'No records yet — use [Load reports] (TXT or zip) or [Write manually] below.')) + '</td></tr>';
                }
                rowsToShow.forEach(function (r, gi) {
                    var it = r.it, idx = r.idx, auto = _optIsAuto(it), ro = showAll;
                    var key = function (f) { return idx + '|' + f; };
                    var uni = _opticalUniformity(it.points);
                    var gam = _optGamutOf(it);
                    var pq = _optPq(it);
                    var rs = ' rowspan="' + span + '"';
                    // 9P 를 펼치면 왼쪽 묶음(NO~비고)은 9P 두 줄까지 내려 세로줄이 끊기지 않게(2026-12-07 사용자 요청)
                    var ptsOpen = ptsAll || !!ptsRows[idx];
                    var rsL = ' rowspan="' + (span + (ptsOpen ? 2 : 1)) + '"';   // NO 칸은 아래 비고·9P 줄까지
                    var meas = function (k) {
                        var v = it[k];
                        if (k === 'x' || k === 'y') {
                            var out = _optOutOfSpec(spec, k, v) === true ? ' opt-out' : '';
                            if (auto || ro) return '<td' + rs + ' id="opt-' + k + '-' + idx + '" class="opt-rs' + out + '" title="' + _esc(v) + '">' + _esc(_optFmt1000(v)) + '</td>';
                            return '<td' + rs + ' class="opt-rs">' + IN(key(k), v, out.trim(), k === 'x' ? '305' : '335') + '</td>';
                        }
                        if (k === 'lv') {
                            var outL = _optOutOfSpec(spec, 'lv', v) === true ? ' opt-out' : '';
                            var nL = _optNum(v);
                            if (auto || ro) return '<td' + rs + ' id="opt-lv-' + idx + '" class="opt-rs' + outL + '" title="' + _esc(v) + '">' + (nL == null ? '' : Math.round(nL * 10) / 10) + '</td>';
                            return '<td' + rs + ' class="opt-rs">' + IN(key('lv'), v, outL.trim()) + '</td>';
                        }
                        if (auto || ro) return '<td' + rs + ' class="opt-rs">' + _esc(v) + '</td>';
                        return '<td' + rs + ' class="opt-rs">' + IN(key(k), v) + '</td>';
                    };
                    var free = function (k, cls) {
                        var rsF = rs;
                        if (ro) return '<td' + rsF + ' class="opt-rs' + (k === 'remark' ? ' opt-remark' : '') + '">' + _esc(it[k]) + '</td>';
                        return '<td' + rsF + ' class="opt-rs">' + IN(key(k), it[k], cls) + '</td>';
                    };
                    var rk = 'o:' + form.id + ':' + idx;
                    if (!ro) _rowOpsReg[rk] = _optRowOps(form.id, idx);
                    var noCell = '<td' + rsL + (ro ? '' : ' data-rowops="' + _esc(rk) + '" onclick="if(!/^(INPUT|A)$/.test(event.target.tagName))window._docRowOpsClick(this)"'
                          + ' title="' + _esc(_t('눌러서 행 이동·추가·삭제', 'Click to move / add / delete row')) + '" style="cursor:pointer;"')
                        + ' class="doc-lab opt-rs opt-no">SPL.' + r.no
                        + '<div><span class="opt-src ' + (auto ? 'auto' : 'manual') + '">' + _esc(auto ? _t('자동 작성', 'auto') : _t('수동 작성', 'manual')) + '</span></div>'
                        + (it.barcode ? '<div class="opt-bc" title="' + _esc((it.model || '') + (it.startTime ? ' · ' + it.startTime : '')) + '">' + _esc(it.barcode) + '</div>' : '')
                        + ((it.files || []).length ? '<div class="opt-files doc-noprint">' + it.files.map(function (fl) {
                            return '<a href="' + _esc(_attUrl(fl)) + '" target="_blank" onclick="event.stopPropagation()" title="' + _esc(fl.name) + '">' + (fl.kind === 'log' ? '🧾' : '📄') + '</a>';
                        }).join(' ') + '</div>' : '')
                        + '</td>';
                    var tr1 = '<tr class="' + (gi % 2 ? 'opt-alt' : '') + '">' + (showAll ? '<td' + rsL + ' class="opt-rs">' + _esc(r.round) + '</td>' : '') + noCell
                        + meas('lutR') + meas('lutG') + meas('lutB') + meas('dimming') + meas('x') + meas('y') + meas('lv')
                        + free('grade', 'sm') + free('category', 'sm') + free('aging', 'sm') + free('label', 'sm');
                    var axisRow = function (axis, ptsArrKey, primAxis) {
                        var c = '<td class="opt-axis">' + axis + '</td>';
                        ['R', 'G', 'B'].forEach(function (ch) {
                            if (!primAxis) { c += '<td></td>'; return; }
                            var pk = ch + primAxis, pv = (it.primaries || {})[pk] || '';
                            c += '<td>' + ((auto || ro) ? _esc(pv) : IN(key('primaries|' + pk), pv, 'xy', '0.' + (primAxis === 'x' ? 'xx' : 'yy'))) + '</td>';
                        });
                        return c;
                    };
                    tr1 += axisRow('X', 'pointsX', 'x');
                    var gamLink = gam && gam.calc;
                    tr1 += '<td' + rs + ' class="opt-rs"><span id="opt-uni-' + idx + '">' + (uni ? uni.pct + '%' : '') + _opticalBadgeHtml(_opticalSpecCheck('Uniformity(%)', uni ? uni.pct : null)) + '</span>'
                        + '<div class="doc-noprint"><a href="#" class="opt-pts-btn" onclick="window._docOpticalTogglePtsRow(' + idx + ');return false;"'
                        + ' title="' + _esc(ptsOpen ? _t('9포인트 접기', 'Fold 9 points') : _t('9포인트(균일도) 펼치기 — 이 샘플 아래 줄에', 'Unfold 9 points below this sample')) + '">'
                        + (ptsOpen ? '▾ 9P' : '▸ 9P') + '</a></div></td>'
                        + '<td' + rs + ' id="opt-gamut-' + idx + '" class="opt-rs' + (gamLink ? ' opt-gamut-link' : '') + '"'
                        + ' title="' + _esc(gamLink ? _t('누르면 NTSC 대비 CIE1931 그래프', 'Click for CIE1931 vs NTSC') : _t('R/G/B 좌표를 다 적으면 그래프를 볼 수 있습니다', 'Enter R/G/B coordinates to see the chart')) + '"'
                        + ' onclick="if(this.classList.contains(\'opt-gamut-link\'))window._docOpticalShowCIE(\'' + _esc(form.id) + '\',' + idx + (ro ? ',\'' + _esc(r.round) + '\'' : '') + ')">'
                        + (gam ? gam.pct + '%' : '') + _opticalBadgeHtml(_opticalSpecCheck('Color Gamut', gam ? gam.pct : null)) + '</td>';
                    if (pq.auto || ro) {
                        tr1 += '<td' + rs + ' class="opt-rs" style="white-space:normal; line-height:1.2; font-weight:bold; color:' + (pq.ok === true ? '#1f7a3d' : pq.ok === false ? '#c92a2a' : '#868e96') + ';"'
                            + (pq.auto ? ' title="' + _esc(_t('Gamma 리포트 PQ Check ', 'report PQ check ') + it.pqPass + '/' + it.pqTotal) + '"' : '') + '>' + _esc(pq.txt) + '</td>';
                    } else {
                        tr1 += '<td' + rs + ' class="opt-rs"><select class="opt-in" data-doc-opt="' + key('pqManual') + '">'
                            + ['', 'PASS', 'FAIL'].map(function (v) { return '<option value="' + v + '"' + (it.pqManual === v ? ' selected' : '') + '>' + (v || '-') + '</option>'; }).join('')
                            + '</select></td>';
                    }
                    tr1 += '</tr>';
                    h += tr1 + '<tr class="' + (gi % 2 ? 'opt-alt' : '') + '">' + axisRow('Y', 'pointsY', 'y') + '</tr>';
                    // 📝 [2026-12-07 사용자 요청] 비고 = 샘플 아래 넓은 칸(R~등급 폭). 9P 를 접으면 그 줄 전체 폭.
                    var rmkSpan = nLeft - 4 - (showAll ? 1 : 0);   // R~등급(NO·구분·Aging·라벨 제외)
                    var rmkCell = function (cs, rsp) {
                        return '<td class="opt-rmk" colspan="' + cs + '"' + (rsp ? ' rowspan="' + rsp + '"' : '') + '>'
                            + (ro ? _esc(it.remark || '') : '<textarea class="opt-in opt-rmk-in" rows="1" data-doc-opt="' + key('remark') + '" placeholder="'
                                + _esc(_t('비고', 'Remark')) + '">' + _esc(it.remark || '') + '</textarea>') + '</td>';
                    };
                    if (!ptsOpen) h += '<tr class="opt-rmk-row' + (gi % 2 ? ' opt-alt' : '') + '">' + rmkCell(rmkSpan + 10) + '</tr>';
                    if (ptsOpen) {
                        // 📐 [2026-12-07 사용자 요청 "10칸 등간격"] 9P 표를 따로 그리지 않고 바깥 표의 마지막 10열
                        //    (구분·Aging·라벨·9P·R·G·B·Unif.·Gamut·PQ)에 그대로 얹는다 → 위 칸과 열이 맞는다, 표 폭은 그대로.
                        //    2026-12-07 "X/Y는 비우고 Lv만 입력" — Lv 한 줄만(예전 X/Y 값은 저장에 남고 엑셀 자리는 비워 둔다)
                        var leftSpan = nCols - 10, alt = gi % 2 ? ' opt-alt' : '';
                        var arrP = it.points || [];
                        var hr = '<tr class="opt-pts-row' + alt + '">' + rmkCell(rmkSpan, 2)   // NO 칸은 rowspan 으로 내려와 있다
                            + '<th class="opt-pts-h" title="' + _esc(_t('9포인트 휘도 — Uniformity = Lv 최소/최대', '9-point luminance — uniformity = Lv min/max')) + '">9P</th>';
                        for (var hp = 1; hp <= 9; hp++) hr += '<th class="opt-pts-h">' + hp + '</th>';
                        hr += '</tr><tr class="opt-pts-row2' + alt + '"><th class="opt-pts-h">Lv</th>';
                        for (var p = 0; p < 9; p++) hr += '<td class="opt-pt">' + (ro ? _esc(arrP[p] || '') : IN(key('points|' + p), arrP[p] || '', 'pt')) + '</td>';
                        h += hr + '</tr>';
                    }
                });
                h += '</tbody></table></div>';
                if (showAll) {
                    var byRound = {};
                    rowsToShow.forEach(function (r) { (byRound[r.round] = byRound[r.round] || []).push(r.it); });
                    h += '<div class="doc-noprint" style="display:flex; flex-wrap:wrap; gap:8px; margin:6px 0;">';
                    _docRounds().forEach(function (rd) {
                        var arr = byRound[rd]; if (!arr || !arr.length) return;
                        var passN = arr.filter(function (it) { return _optPq(it).ok === true; }).length;
                        var lvs = arr.map(function (it) { return _optNum(it.lv); }).filter(function (v) { return v != null; });
                        var gams = arr.map(function (it) { var g = _optGamutOf(it); return g ? g.pct : null; }).filter(function (v) { return v != null; });
                        var avg = function (a, d) { return a.length ? (a.reduce(function (x, y) { return x + y; }, 0) / a.length).toFixed(d) : '-'; };
                        h += '<span style="font-size:11px; color:#555; padding:4px 8px; background:#f8f9fa; border:1px solid #e9ecef; border-radius:5px;"><b>'
                           + _esc(rd) + '</b> ' + arr.length + _esc(_t('개', ' ea')) + ' · PQ PASS ' + passN + '/' + arr.length
                           + ' · ' + _esc(_t('평균', 'avg')) + ' Lv ' + avg(lvs, 1) + ' · Gamut ' + avg(gams, 2) + '%</span>';
                    });
                    h += '</div>';
                }
                var BTN = 'padding:4px 10px; font-size:11.5px; cursor:pointer; border-radius:5px; font-weight:bold;';
                h += '<div class="doc-noprint" style="margin-top:6px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">';
                if (!showAll) {
                    h += '<button onclick="window._docOpticalPick(\'' + _esc(form.id) + '\')" style="' + BTN + ' border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d;"'
                       + ' title="' + _esc(_t('Gamma 장비의 *_Final_Report.txt(+ *_Log_File.txt)를 하나씩·여러 개, 또는 zip 으로', 'Final_Report TXT files or a zip')) + '">📂 '
                       + _esc(_t('리포트 불러오기 (TXT·zip)', 'Load reports (TXT/zip)')) + '</button>'
                       + '<button onclick="window._docOpticalAddManual(\'' + _esc(form.id) + '\')" style="' + BTN + ' border:1px solid #ffd8a8; background:#fff4e6; color:#d9480f;">✍️ '
                       + _esc(_t('수동 작성', 'Write manually')) + '</button>'
                       + '<button onclick="window._docOpticalClearAll(\'' + _esc(form.id) + '\')" style="' + BTN + ' border:1px solid #f0b4ad; background:#fdecea; color:#a3281c;">🗑️ '
                       + _esc(_t('전체 삭제', 'Delete all')) + '</button>';
                }
                h += '<button onclick="window._docOpticalToggleAll()" style="' + BTN + ' border:1px solid #cfe3e5; background:#fff; color:#555;">'
                   + (showAll ? '📦 ' + _esc(_t('이 회차만', 'This round only')) : '📈 ' + _esc(_t('전체 회차 보기', 'All rounds'))) + '</button>'
                   + '<span style="font-size:11px; color:#868e96;">'
                   + _esc(_t('자동 작성 = 리포트의 Index 255 줄·PWM·삼원색·PQ · 9포인트(균일도)는 ▶ 9P 를 펼쳐 손으로 · Color Gamut 을 누르면 NTSC 대비 그래프 · X/Y 는 ×1000(0.305 = 305), SPEC 밖은 빨간 글씨 · 비운 SPEC 칸은 Customer SPEC → 리포트 타겟',
                             'Auto = report Index 255 row, PWM, primaries, PQ · 9 points by hand (▶ 9P) · click Color Gamut for NTSC chart · X/Y ×1000, out-of-spec red')) + '</span></div>'
                   + '<table style="display:none;">';
            } else if (s.kind === 'milestones') {
                h += '<tr><th>' + _esc(_t('구분', 'Stage')) + '</th>'
                   + (window.DOC_MILESTONES || []).map(function (m) { return '<th>' + _esc(m.label) + '</th>'; }).join('') + '</tr>';
                ['plan', 'actual'].forEach(function (k) {
                    h += '<tr><td class="doc-lab">' + _esc(k === 'plan' ? _t('계획', 'Plan') : _t('실적', 'Actual')) + '</td>'
                       + (window.DOC_MILESTONES || []).map(function (m) {
                           var v = ctx.milestones[k][m.stage] || '';
                           return '<td style="text-align:center;' + (v ? '' : 'color:#b1432f;') + '">' + _esc(v || '-') + '</td>';
                       }).join('') + '</tr>';
                });
            } else if (s.kind === 'members') {
                h += '<tr><th style="width:170px;">' + _esc(_t('구분', 'Role')) + '</th><th>' + _esc(_t('성명', 'Name')) + '</th></tr>';
                (ctx.members.length ? ctx.members : [{ role: '-', name: '-' }]).forEach(function (m) {
                    h += '<tr><td class="doc-lab">' + _esc(m.role) + '</td><td>' + _esc(m.name) + '</td></tr>';
                });
            } else if (s.kind === 'spec' && s.specGroup) {
                // 🔗 Customer SPEC 표의 정해진 줄들을 **그대로**(TYPE·ITEM·값·Note) — 고치는 곳은 Customer SPEC 탭
                var sg = _specGroupRows(ctx, s);
                h += '</table><table class="doc-t" style="table-layout:fixed; width:100%;">'
                   + '<tr><th style="width:46px;">NO</th><th style="width:17%;">TYPE</th><th style="width:21%;">ITEM</th><th>SPECIFICATION</th><th style="width:22%;">NOTE</th></tr>';
                if (!ctx.spec.length) h += '<tr><td colspan="5" style="color:#b1432f;">'
                    + _esc(_t('Customer SPEC 이 비어 있습니다 — Customer SPEC 탭에서 입력해 주세요.', 'Customer SPEC is empty.')) + '</td></tr>';
                // 🗂 [2026-12-01 사용자 요청 "모델명세서도 구역 제목 줄로"] 고객 사양 표와 같은 구역 제목 줄(js/43 `BS_SECTIONS`, 같은 살구색).
                //    구역은 **고객사양 전체 순서**로 정한다(접혀서 시작 줄이 빠져도 그 구역 줄이 남아 있으면 제목이 나온다). 화면 전용.
                var _secNorm = function (x) { return String(x || '').replace(/\s+/g, '').toUpperCase(); };
                var _secStart = {}, _secOf = {}, _secCur = '', _secLast = '';
                (window.BS_SECTIONS || []).forEach(function (x) { _secStart[_secNorm(x.start)] = x.title; });
                (ctx.spec || []).forEach(function (x) { var t = _secStart[_secNorm(x.label)]; if (t) _secCur = t; _secOf[x.idx] = _secCur; });
                sg.forEach(function (r, i) {
                    var _sec = _secOf[r.idx] || '';
                    if (_sec && _sec !== _secLast) {
                        h += '<tr class="doc-spec-sec"><td colspan="5" style="background:#fff8e6; color:#7a5210; font-weight:bold; padding:5px 10px; text-align:left;">['
                           + _esc(_sec) + ']</td></tr>';
                    }
                    _secLast = _sec;
                    var dim = (r.fold || r.empty) && sg.expanded;
                    h += '<tr data-spec-idx="' + r.idx + '"' + (r.fold ? ' data-fold="1"' : '') + (dim ? ' style="opacity:.5;"' : '')
                       + '>'
                       + '<td class="doc-lab" style="text-align:center; font-weight:bold; white-space:nowrap; padding-left:2px; padding-right:2px;"'
                       + (r.fold ? ' title="' + _esc(_t('접으면 숨는 줄', 'hidden when collapsed')) + '"' : '') + '>' + (i + 1) + '</td>'
                       + '<td class="doc-lab doc-clip doc-spec-dot-td">' + _docSpecDotHtml(r) + _esc(r.showGroup ? r.group : '') + '</td>'
                       + '<td class="doc-lab doc-clip">' + _esc(r.sub || '') + '</td>'
                       + '<td class="doc-clip" style="text-align:center;">' + _esc(r.value) + '</td><td class="doc-clip">' + _esc(r.note) + '</td></tr>';
                });
                h += '<tr class="doc-noprint"><td colspan="5" style="border:none; padding:6px 0 0; font-size:11.5px; color:#888;">📘 '
                   + _esc(_t('Customer SPEC 표 그대로 — ', 'Straight from the Customer SPEC table — '))
                   + '<a href="#" onclick="window.switchTab(\'briefspec\');return false;" style="color:var(--ui-accent, #00707d);">'
                   + _esc(_t('고객 사양에서 고치기', 'Edit in Customer SPEC')) + '</a>'
                   + (sg.missing.length ? ' · <span style="color:#b1432f;">' + _esc(_t('고객 사양에 값 없음: ', 'Empty in Customer SPEC: ') + sg.missing.join(', ')) + '</span>' : '')
                   + ' · <a href="#" onclick="window._docSpecToggle();return false;" style="color:var(--ui-accent, #00707d); font-weight:bold;">'
                   + (sg.expanded ? '🔼 ' + _esc(_t('접기', 'Collapse')) : '🔽 ' + _esc(_t('펼치기', 'Expand')) + (sg.hiddenCount ? ' (' + _esc(_t('숨은 줄 ', 'hidden ')) + sg.hiddenCount + ')' : '')) + '</a>'
                   + ' · ' + _esc(_t('줄 숨기기 = 고객 사양 표의 줄 왼쪽 점', 'hide a row = the dot in Customer SPEC'))
                   + '</td></tr>';
            } else if (s.kind === 'spec') {
                h += '<tr><th style="width:50px;">NO</th><th>TYPE</th><th>Description</th><th>KTK Note</th></tr>';
                if (!ctx.spec.length) h += '<tr><td colspan="4" style="color:#b1432f;">'
                    + _esc(_t('Customer SPEC 이 비어 있습니다 — Customer SPEC 탭에서 입력해 주세요.', 'Customer SPEC is empty.')) + '</td></tr>';
                ctx.spec.forEach(function (r, i) {
                    h += '<tr><td style="text-align:center;">' + (i + 1) + '</td><td>' + _esc(r.label) + '</td>'
                       + '<td>' + _esc(r.value) + '</td><td>' + _esc(r.note) + '</td></tr>';
                });
            } else if (s.kind === 'materials') {
                h += '<tr><th style="width:150px;">' + _esc(_t('구분', 'Category')) + '</th><th style="width:110px;">'
                   + _esc(_t('코드', 'PN')) + '</th><th>' + _esc(_t('내역', 'Description')) + '</th></tr>';
                if (!ctx.materials.length) h += '<tr><td colspan="3" style="color:#b1432f;">'
                    + _esc(_t('Summary 탭 ▸ 주요 자재가 비어 있습니다.', 'No key materials.')) + '</td></tr>';
                ctx.materials.forEach(function (m) {
                    h += '<tr><td class="doc-lab">' + _esc(m.cat) + '</td><td style="text-align:center;">' + _esc(m.pn)
                       + '</td><td>' + _esc(m.desc) + '</td></tr>';
                });
            } else if (s.horiz) {
                // ↔ [2026-12-09 사용자 요청 "개발 일정 및 기간 도표 가로 형태로"] 머리글 한 줄 + 값 한 줄.
                //    `calc` 칸은 입력칸이 아니라 계산 결과(자동값)만 — 다른 칸을 고치면 `_docRefreshCalc` 가 다시 적는다.
                var hf = s.fields || [];
                h += '<tr>' + hf.map(function (f) {
                    return '<td class="doc-lab" style="text-align:center;">' + _esc(f.label || f.key) + '</td>';
                }).join('') + '</tr><tr>';
                hf.forEach(function (f) {
                    var a2 = _autoOf(ctx, f.from);
                    if (f.calc) { h += _calcCell(form.id, f.key, a2); return; }
                    var own2 = _hasOwn(form.id, f.key);
                    h += _inputCell(form.id, f.key, own2 ? _docData(form.id).fields[f.key] : a2.v, own2, a2.src, f.hint, 0, !!f.date);
                });
                h += '</tr>';
            } else {
                // 표지/일반 칸 — 좁으면 1열로 떨어뜨린다(라벨이 세로로 깨지는 걸 막는다)
                var cols = s.cols || 2;
                if ((body.clientWidth || 0) > 0 && body.clientWidth < 760) cols = 1;
                // 🐛 [2026-12-14 사용자 신고 — DR/DVR PROJECT SUMMARY 오른쪽 칸이 비었다] 줄을 여닫는 기준이 칸 번호(i % cols)라
                //    넓은 칸(wide) 뒤로 짝이 어긋나 <tr> 없이 칸이 나가거나 반쪽 줄이 생겼다 → 지금 줄에 몇 칸 찼는지(pos)로 센다.
                //    넓은 칸이 반쯤 찬 줄 뒤에 오면 남은 자리를 빈 칸으로 메우고 줄을 닫는다.
                var pos = 0;
                var padRow = function () {
                    if (pos > 0) { h += '<td colspan="' + ((cols - pos) * 2) + '"></td></tr>'; pos = 0; }
                };
                for (var i = 0; i < s.fields.length; i++) {
                    var f = s.fields[i];
                    var wide = f.wide || cols === 1;
                    if (wide) padRow();
                    if (pos === 0) h += '<tr>';
                    var own = _hasOwn(form.id, f.key), a = _autoOf(ctx, f.from);
                    var fv = own ? _docData(form.id).fields[f.key] : a.v;
                    var cellH = f.calc ? _calcCell(form.id, f.key, a).replace(/^<td/, '<td' + (wide ? ' colspan="' + (cols * 2 - 1) + '"' : ''))
                              : f.area ? _areaCell(form.id, f.key, fv, own, a.src, f.hint, wide ? (cols * 2 - 1) : 0, f.rows)
                              : f.options ? _selectCell(form.id, f.key, fv, own, a.src, wide ? (cols * 2 - 1) : 0, f,
                                                        f.autoNow !== undefined ? f.autoNow : a.v)
                              : f.range ? _rangeCell(form.id, f.key, fv, own, a.src, wide ? (cols * 2 - 1) : 0)
                                        : _inputCell(form.id, f.key, fv, own, a.src, f.hint, wide ? (cols * 2 - 1) : 0, !!f.date);
                    // 📎 글 아래 첨부 칸 — 사진 칸 그리기를 그대로 쓰고 표 껍데기(<tr><td>)만 벗긴다
                    if (f.att) {
                        var fas = _fieldAttSecs(form).filter(function (x) { return x.key === f.att; })[0];
                        cellH = cellH.replace(/<\/td>$/, '') + _pmSectionHtml(form.id, fas).replace(/^<tr><td[^>]*>/, '').replace(/<\/td><\/tr>$/, '') + '</td>';
                    }
                    if (f.reqLink) cellH = cellH.replace(/<\/td>$/, _reqLinkHtml() + '</td>');
                    // 🔽 고르기 목록(datalist) — 목록에서 고르거나 그대로 적는다(새 프로젝트 등록 고객사 칸과 같은 방식)
                    if (f.list && !f.options) {
                        cellH = cellH.replace('data-doc-key="', 'list="' + _esc(f.list) + '" autocomplete="off" data-doc-key="');
                        if (f.list === 'customer-options' && window.refreshCustomerDatalist) { try { window.refreshCustomerDatalist(); } catch (e) { /* 무시 */ } }
                    }
                    h += '<td class="doc-lab">' + _esc(f.label || f.key) + '</td>' + cellH;
                    pos = wide ? cols : pos + 1;
                    if (pos >= cols) { h += '</tr>'; pos = 0; }
                }
                padRow();
            }
            h += '</table>';
            h += '</div>'; // .doc-sec-wrap 닫기 — 섹션 전체 접기/펴기가 이 한 줄에 달려 있다
        });
        h += '</div><aside class="doc-margin doc-noprint"><div class="doc-memo"></div></aside></div>';

        body.classList.toggle('doc-mode-write', window._docView() === 'write');
        body.innerHTML = h;
        _docDeskSetup(body, form.id);
        body.oninput = function (e) {
            var el = e.target;
            if (!el || !el.getAttribute) return;
            var rk = el.getAttribute('data-doc-range');
            if (rk) {
                var rKey = rk.split('|')[0], td0 = el.closest('td');
                var ins = td0 ? td0.querySelectorAll('[data-doc-range]') : [];
                var va = ins[0] ? ins[0].value : '', vb = ins[1] ? ins[1].value : '';
                window._docSetField(form.id, rKey, (va || vb) ? (va + ' ~ ' + vb) : '');
                _docRefreshCalc(body, form.id);
                return;
            }
            // 📜 리비전 이력 줄 — `<리비전>|<칸>`, 그 줄의 리비전에 적는다
            var rvk = el.getAttribute('data-doc-rev');
            if (rvk) {
                var rvp = rvk.split('|');
                _revFieldSet(form.id, rvp[0], rvp.slice(1).join('|'), el.value);
                el.classList.toggle('own', !!String(el.value || '').trim());
                return;
            }
            var key = el.getAttribute('data-doc-key');
            if (key) {
                window._docSetField(form.id, key, el.value); _docRefreshCalc(body, form.id);
                if (/\|성명$/.test(key)) { _signRepaintAll(); _signAcShow(el); }     // ✍️ 이름을 치는 대로 서명 칸이 따라온다 · 👥 사람 고르기 목록
                return;
            }
            // ➕ 사람이 보탠 점검 내역 — 그 줄 자체에 적는다(기본값이 없다)
            var ak = el.getAttribute('data-doc-add');
            if (ak) {
                var ap = ak.split('\u0001');
                _checkAdd(form.id, ap[0], ap[1]).forEach(function (row) {
                    if (row.id === ap[2]) row.q = el.value;
                });
                _markDirty();
                return;
            }
            // ✏️ 점검표 내역 — 기본값(카탈로그)과 같아지면 **저장에서 뺀다**
            var tk = el.getAttribute('data-doc-text');
            if (tk) {
                var d = _docData(form.id);
                if (el.value === (el.getAttribute('data-doc-def') || '')) delete d.fields[tk];
                else d.fields[tk] = el.value;
                d.savedAt = new Date().toISOString();
                _markDirty();
                return;
            }
            // 📦 출고 이력 칸 — `<행번호>|<칸>` 으로 들어온다
            var hk = el.getAttribute('data-doc-hist');
            if (hk) {
                var pp = hk.split('|'), list = _hist(), row = list[Number(pp[0])];
                if (row) { row[pp[1]] = el.value; _markDirty(); }
                return;
            }
            // 🔬 광학 측정 이력 수동 칸 — `<행번호>|<칸>` 또는 `<행번호>|points|<0~8>` 또는
            //    `<행번호>|primaries|<Rx 등>`. 전체 다시 그리지 않는다(타이핑 중 포커스 보존).
            var ok = el.getAttribute('data-doc-opt');
            if (ok) {
                var op = ok.split('|');
                var od = _docData(form.id), olist = od.opticalLogs || [], orow = olist[Number(op[0])];
                if (orow) {
                    if (op[1] === 'points' || op[1] === 'pointsX' || op[1] === 'pointsY') { orow[op[1]] = orow[op[1]] || []; orow[op[1]][Number(op[2])] = el.value; }
                    else if (op[1] === 'primaries') { orow.primaries = orow.primaries || {}; orow.primaries[op[2]] = el.value; }
                    else orow[op[1]] = el.value;
                    _markDirty();
                    window._docOpticalRepaint(Number(op[0]));
                }
            }
            // 🔬 광학 SPEC 줄(x·xTol·y·yTol·lv) — 비우면 자동값(Customer SPEC → 리포트 타겟). SPEC 이 바뀌면 빨간 표시가 달라지니 다시 그린다(칸을 떠날 때).
            var osk = el.getAttribute('data-doc-optspec');
            if (osk) {
                var osd = _docData(form.id);
                osd.opticalSpec = osd.opticalSpec || {};
                osd.opticalSpec[osk] = el.value;
                _markDirty();
                (_docData(form.id).opticalLogs || []).forEach(function (o, oi) { window._docOpticalRepaint(oi); });
            }
            // 🏷 라벨 목록 칸 — `<행번호>|<size|code|position|note>`
            var lk = el.getAttribute('data-doc-litem');
            if (lk) {
                var lpp = lk.split('|'), llist2 = _docData(form.id).labelItems || [], lrow2 = llist2[Number(lpp[0])];
                if (lrow2) { lrow2[lpp[1]] = el.value; _markDirty(); }
                return;
            }
            // 🏷 인증/정격 표 글자 칸 — `<c|r>|<행번호>|<name|printType|spec>`
            var lck = el.getAttribute('data-doc-lcert');
            if (lck) {
                var lcp = lck.split('|'), lc3 = _docData(form.id).labelCerts || {};
                var llist3 = lcp[0] === 'c' ? lc3.certs : lc3.ratings, lrow3 = llist3 && llist3[Number(lcp[1])];
                if (lrow3) { lrow3[lcp[2]] = el.value; _markDirty(); }
                return;
            }
        };
        // ✅ 점검표 칸 켜고 끄기 — 위임으로 받는다(167항목 × 8칸에 핸들러를 달지 않는다)
        var chkPaint = function (x, on) { x.classList.toggle('on', on); x.textContent = on ? 'V' : ''; };   // 색은 클래스가 정한다(팔레트 대응)
        var chkColCells = function (th) {   // 머리글 V 가 맡는 칸 — 그 표에 지금 보이는 같은 열
            var cp = th.getAttribute('data-doc-chkall').split('\u0001'), tail = '|' + cp[1], head = 'chk|' + cp[0] + '|';
            return [].filter.call(th.closest('table').querySelectorAll('[data-doc-chk]'), function (x) {
                var kk = x.getAttribute('data-doc-chk');
                return kk.indexOf(head) === 0 && kk.slice(-tail.length) === tail && kk.slice(head.length).split('|').length === 2;
            });
        };
        var chkHeads = function (tbl) {     // 열이 다 켜져 있으면 머리글 V 도 켜진 모습
            [].forEach.call(tbl.querySelectorAll('[data-doc-chkall]'), function (th) {
                var cs = chkColCells(th);
                th.classList.toggle('on', cs.length > 0 && cs.every(function (x) { return x.classList.contains('on'); }));
            });
        };
        body.onclick = function (e) {
            // ☑ 열 전체 선택/해제 — 그 표에 지금 보이는 같은 열 칸만. 다 켜져 있으면 전부 끄고, 아니면 전부 켠다.
            var ca = e.target && e.target.closest ? e.target.closest('[data-doc-chkall]') : null;
            if (ca) {
                var cells = chkColCells(ca);
                if (!cells.length) return;
                var dd = _docData(form.id);
                var allOn = cells.every(function (x) { return dd.fields[x.getAttribute('data-doc-chk')] === 'O'; });
                cells.forEach(function (x) {
                    var kk = x.getAttribute('data-doc-chk');
                    if (allOn) delete dd.fields[kk]; else dd.fields[kk] = 'O';
                    chkPaint(x, !allOn);
                });
                chkHeads(ca.closest('table'));
                _markDirty();
                return;
            }
            var el = e.target && e.target.closest ? e.target.closest('[data-doc-chk]') : null;
            if (el) {
                var k = el.getAttribute('data-doc-chk');
                var d = _docData(form.id);
                if (d.fields[k] === 'O') delete d.fields[k]; else d.fields[k] = 'O';
                _markDirty();
                // 누른 칸만 다시 칠한다 — 167항목을 통째로 다시 그리면 눈에 띄게 느리다
                chkPaint(el, d.fields[k] === 'O');
                chkHeads(el.closest('table'));
                return;
            }
            // 🏷 라벨 인증/정격 표의 O↔X 토글 — `<c|r>|<행번호>|<check|print>`, 플랫 fields 가 아니라
            //    `labelCerts` 배열 안에 산다(이름·규격값과 같은 행 객체에 같이 둬야 내보내기가 쉽다).
            var lt = e.target && e.target.closest ? e.target.closest('[data-doc-ltoggle]') : null;
            if (lt) {
                var lp = lt.getAttribute('data-doc-ltoggle').split('|');
                var lc2 = _docData(form.id).labelCerts || {};
                var llist = lp[0] === 'c' ? lc2.certs : lc2.ratings;
                var lrow = llist && llist[Number(lp[1])];
                if (lrow) {
                    lrow[lp[2]] = (lrow[lp[2]] === 'O') ? '' : 'O';
                    _markDirty();
                    var lon = lrow[lp[2]] === 'O';
                    lt.classList.toggle('on', lon);
                    lt.textContent = lon ? 'O' : 'X';
                }
            }
        };
        // 📎 끌어다 놓기 — 첨부 구역에 떨어뜨린 것만 받는다(앱 전역 드롭과 겹치지 않게 막는다)
        [].slice.call(body.querySelectorAll('[data-doc-att]')).forEach(function (zone) {
            zone.addEventListener('dragover', function (ev) { ev.preventDefault(); ev.stopPropagation(); zone.style.background = '#eef7ff'; });
            zone.addEventListener('dragleave', function () { zone.style.background = ''; });
            zone.addEventListener('drop', function (ev) {
                ev.preventDefault(); ev.stopPropagation(); zone.style.background = '';
                window._docAttachAdd(form.id, zone.getAttribute('data-doc-att'), ev.dataTransfer.files);
            });
        });
        // 📎 표 안 Attachment 칸 — 붙여넣기(Ctrl+V)의 '첫 첨부 구역' 에 안 잡히게 속성을 따로 쓴다
        [].slice.call(body.querySelectorAll('[data-doc-att-cell]')).forEach(function (zone) {
            zone.addEventListener('dragover', function (ev) { ev.preventDefault(); ev.stopPropagation(); zone.style.background = '#eef7ff'; });
            zone.addEventListener('dragleave', function () { zone.style.background = ''; });
            zone.addEventListener('drop', function (ev) {
                ev.preventDefault(); ev.stopPropagation(); zone.style.background = '';
                window._docAttachAdd(form.id, zone.getAttribute('data-doc-att-cell'), ev.dataTransfer.files);
            });
        });
        // 🗺️📦 부착 위치 — 도면 위 표시 끌기·크기조절. 제품·포장 박스 **두 섹션이 동시에** 보일
        //    수 있어 도면 이미지가 여러 개일 수 있다(각자 제 섹션 안의 표시만 와이어링한다).
        [].slice.call(body.querySelectorAll('[data-attach-img]')).forEach(function (attachImg) {
            var attachId = attachImg.getAttribute('data-attach-img-id');
            var attachScope = attachImg.getAttribute('data-attach-img-scope');
            // 🗂️ [2026-12-04] 전후측 중복 선택 — 같은 scope 안에 면마다 자기 `<img>` 가 따로
            //    있을 수 있어(각자 `data-attach-img-view`) 표시도 각자 제 면으로 와이어링한다.
            var attachView = attachImg.getAttribute('data-attach-img-view');
            var attachBox = attachImg.parentElement;   // 그 도면 하나만 담은 wrap
            if (!attachBox) return;
            [].slice.call(attachBox.querySelectorAll('[data-attach-mark-wrap]')).forEach(function (wrap) {
                var aidx = Number(wrap.getAttribute('data-attach-mark-idx'));
                window._docLabelAttachMarkDragWire(wrap, attachImg, attachId, attachScope, attachView, aidx);
                var rHandle = wrap.querySelector('[data-attach-mark-resize]');
                if (rHandle) window._docLabelAttachMarkResizeWire(rHandle, wrap, attachId, attachScope, attachView, aidx);
            });
            // 🎯 [2026-12-04, 사용자 요청] 정확한 부착 지점 — 끌기/지우기.
            [].slice.call(attachBox.querySelectorAll('[data-attach-point-wrap]')).forEach(function (pwrap) {
                var pidx = Number(pwrap.getAttribute('data-attach-point-idx'));
                window._docLabelAttachPointDragWire(pwrap, attachImg, attachId, attachScope, attachView, pidx);
            });
            // 📐 [2026-12-04, 사용자 요청 "그림 크기도 늘리고 줄일수 있도록"] 도면 크기조절 손잡이.
            var attachSizeHandle = attachBox.querySelector('[data-attach-size-handle]');
            if (attachSizeHandle) window._docLabelAttachSizeWire(attachSizeHandle, attachImg, attachId, attachScope, attachView);
            // ✂️ [2026-12-04, 사용자 요청 "여백도 자를수 있도록"] 자르기 모드일 때만 안에서 자신이
            //    맞는 (id,scope,view) 인지 보고 거는다 — 아니면 조용히 아무 일도 안 한다.
            window._docLabelAttachCropWire(attachImg, attachId, attachScope, attachView);
        });
        // 🏷 라벨 사양서 — 표 썸네일 크기조절 손잡이(렌더마다 다시 그려지므로 매번 새로 건다)
        //    + 마커 글자 크기를 썸네일 폭에 맞춘다(모달과 같은 계산, `_docLabelNotesApplyFont`).
        [].slice.call(body.querySelectorAll('[data-thumb-resize]')).forEach(function (handle) {
            var tcode = handle.getAttribute('data-thumb-resize');
            var twrap = handle.parentElement;
            var timg = twrap && twrap.querySelector('[data-thumb-img]');
            if (!timg) return;
            window._docLabelThumbSizeWire(handle, timg, tcode, function (wPx) {
                window._docLabelNotesApplyFont(twrap, timg, tcode, wPx);
                window._docLabelLinesApply(twrap, timg, tcode, false);
                window._docLabelCodesApply(twrap, tcode);
                window._docLabelMarksApply(twrap);
            });
            window._docLabelNotesApplyFont(twrap, timg, tcode);
            window._docLabelLinesApply(twrap, timg, tcode, false);
            window._docLabelCodesApply(twrap, tcode);
            window._docLabelMarksApply(twrap);
            if (!timg.complete) {
                timg.addEventListener('load', function () {
                    window._docLabelNotesApplyFont(twrap, timg, tcode);
                    window._docLabelLinesApply(twrap, timg, tcode, false);
                    window._docLabelCodesApply(twrap, tcode);
                    window._docLabelMarksApply(twrap);
                }, { once: true });
            }
        });
    };

    // 📋 Ctrl+V — Document 탭이 보일 때만, 첫 첨부 구역으로 받는다
    // 🔧 [2026-11-17] 클립보드에서 파일을 뽑는 부분을 공용 헬퍼(js/73)로 바꿨다 — 스크린샷에
    //    이름이 없을 때(`image.png`/`blob`) 날짜로 지어 주는 로직까지 같이 딸려 온다.
    // 🎯 [2026-12-08 사용자 신고 "Ctrl+V 하면 2.1.1 Monitor Block Diagram 으로만 붙여짐"] 예전엔
    //    문서의 **첫** 첨부 칸으로만 받았다(설계입력기준서는 첫 칸이 블록 다이어그램). 이제
    //    ① 마우스를 올려 둔 칸 → ② 마지막으로 누른 칸 → ③ 화면 가운데에 가장 가까운 보이는 칸.
    //    칸은 다시 그려지면 요소가 바뀌므로 요소가 아니라 칸 열쇠(data-doc-att)를 기억한다.
    var _docPasteHoverKey = null, _docPasteClickKey = null;
    var _docPasteKeyOf = function (t) {
        var root = document.getElementById('doc-page-body');
        for (var el = t; el && el !== root && el !== document.body; el = el.parentElement) {
            if (!el.querySelectorAll) continue;
            if (el.matches && el.matches('[data-doc-att]')) return el.getAttribute('data-doc-att');
            var zs = el.querySelectorAll('[data-doc-att]');
            if (zs.length === 1) return zs[0].getAttribute('data-doc-att');
            if (zs.length > 1) return null;   // 칸 여러 개를 품은 큰 덩어리 — 어느 칸인지 모른다
        }
        return null;
    };
    var _docPasteInBody = function (t) { var b = document.getElementById('doc-page-body'); return !!(b && t && b.contains(t)); };
    document.addEventListener('mouseover', function (ev) {
        _docPasteHoverKey = _docPasteInBody(ev.target) ? _docPasteKeyOf(ev.target) : null;
    }, true);
    document.addEventListener('pointerdown', function (ev) {
        if (_docPasteInBody(ev.target)) _docPasteClickKey = _docPasteKeyOf(ev.target) || _docPasteClickKey;
    }, true);
    var _docPasteZone = function () {
        var body = document.getElementById('doc-page-body');
        if (!body) return null;
        var zones = [].slice.call(body.querySelectorAll('[data-doc-att]'));
        if (!zones.length) return null;
        var byKey = function (k) {
            if (!k) return null;
            for (var i = 0; i < zones.length; i++) if (zones[i].getAttribute('data-doc-att') === k) return zones[i];
            return null;
        };
        var z = byKey(_docPasteHoverKey) || byKey(_docPasteClickKey);
        if (z) return z;
        var mid = window.innerHeight / 2, best = null, bestD = Infinity;
        zones.forEach(function (el) {
            var r = el.getBoundingClientRect();
            if (!r.width || !r.height || r.bottom < 0 || r.top > window.innerHeight) return;
            var d = Math.abs((r.top + r.bottom) / 2 - mid);
            if (d < bestD) { bestD = d; best = el; }
        });
        return best || zones[0];
    };
    document.addEventListener('paste', function (ev) {
        if (ev.defaultPrevented) return;   // 라벨 부착 위치 도면 등 다른 칸이 이미 받았다
        var tab = document.getElementById('tab-document');
        if (!tab || !tab.classList.contains('active')) return;
        var files = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(ev, 'doc') : [];
        if (!files.length) return;
        var zone = _docPasteZone();
        if (!zone) return;
        ev.preventDefault();
        ev.stopPropagation();
        window._docAttachAdd(window._docState.formId, zone.getAttribute('data-doc-att'), files);
    });

    // ── 📦 샘플 출고 이력 ───────────────────────────────────────────────
    // 📦 출고 이력은 **문서마다가 아니라 프로젝트마다 하나**다 — 어느 서식을 보고 있든 같은 목록.
    //   ⚠️ 예전엔 지금 열린 서식에 붙였다. 그 구역은 시제품 제작의뢰서와 Sample Report 가
    //      **같이 쓰는 표**(`_protoReqSections`)라, 서식을 바꾸면 이력이 빈 것처럼 보였다.
    var _hist = function () {
        var d = _docData(HIST_FORM);
        if (!d.history) {
            // 옛 데이터 구하기 — 다른 서식 밑에 적혀 있던 이력을 한 번만 가져온다.
            var docs = (window.tabData && window.tabData.documents) || {};
            var old = null;
            Object.keys(docs).forEach(function (k) {
                if (k !== HIST_FORM && docs[k] && docs[k].history && docs[k].history.length && !old) old = docs[k].history;
            });
            d.history = old ? old.slice() : [];
        }
        return d.history;
    };
    /**
     * 이력 한 줄 더하기.
     *  - 기본: **다음 단계** 1차 (PROTO A → B → C → ES → PP)
     *  - `sameStage` 를 주면: **그 단계의 다음 회차** (PROTO A 1차 → PROTO A 2차)
     *    사용자 요청(2026-11-09): "각 단계에서 1,2,3,4,5 회차로 제작할 수 있는 경우가 있으니".
     */
    window._docHistAdd = function (sameStage) {
        var list = _hist();
        var norm = function (v) { return String(v || '').trim().toUpperCase(); };
        var base = String(sameStage || '').trim();
        if (base === 'true' || sameStage === true) {
            // 지금 보고 있는 회차의 단계 — 없으면 마지막 줄의 단계
            var cur = (list.filter(function (r) { return _roundLabel(r) === window._docState.round; })[0]
                       || list[list.length - 1] || {});
            base = String(cur.stage || '').trim();
        }
        var row = { stage: '', seq: '1', date: '', qty: '', doc: '', docTitle: '' };
        if (base) {
            row.stage = base;
            var mx = 0;
            list.forEach(function (r) {
                if (norm(r.stage) !== norm(base)) return;
                mx = Math.max(mx, parseInt(r.seq, 10) || 1);
            });
            row.seq = String(mx + 1);
        } else {
            // 아직 안 쓴 단계 중 첫 번째. 전부 썼으면 비워 둔다(사람이 적는다).
            var used = list.map(function (r) { return norm(r.stage); });
            row.stage = (window.DOC_SAMPLE_STAGES || []).filter(function (s) {
                return used.indexOf(norm(s)) === -1;
            })[0] || '';
        }
        list.push(row);
        _markDirty(); window._docRender();
        return _roundLabel(row);
    };
    window._docHistDel = function (i) {
        var list = _hist();
        if (i < 0 || i >= list.length) return;
        var r = list[i];
        // ⚠️ 출고 이력은 **기록**이다 — 실수로 지우면 언제 몇 개를 냈는지가 사라진다. 한 번 묻는다.
        if (!confirm(_t('이 출고 이력을 지웁니다:\n\n' + (_roundLabel(r) || '(회차 없음)')
                        + ' / ' + (r.date || '(일자 없음)') + ' / ' + (r.qty || '-') + '\n\n지울까요?',
                        'Delete this shipping record?'))) return;
        list.splice(i, 1);
        _markDirty(); window._docRender();
    };

    // 🔍 그룹웨어에서 **이 프로젝트의** 샘플/시제품 의뢰서를 찾아 고른다.
    //   ⚠️ 찾는 법은 js/47 `_apvFindProjectDocs` **한 곳**이 정한다 — 여기서 다시 구현하지 않는다.
    //      (프로젝트 키워드로 거르는 규칙이 두 벌이 되면 한쪽만 고쳐진다)
    window._docGwPick = async function (rowIdx) {
        if (!window._apvFindProjectDocs) {
            _toast('⚠️ ' + _t('기안 조회 기능을 불러오지 못했습니다(js/47).', 'Approval lookup unavailable.'), 'error');
            return;
        }
        if (window._gwEnsureLogin) {
            var g = await window._gwEnsureLogin();
            if (!g || !g.ok) {
                _toast('🔒 ' + ((g && g.message) || _t('그룹웨어 로그인이 필요합니다.', 'Groupware login required.')), 'error');
                return;
            }
        }
        _toast('🔍 ' + _t('그룹웨어에서 의뢰서를 찾는 중…', 'Searching…'), 'info');
        var r;
        try { r = await window._apvFindProjectDocs(window.DOC_REQ_FORMS || []); }
        catch (e) { _toast('⚠️ ' + (e && e.message || e), 'error'); return; }
        // 🔍 [2026-11-09 사용자 신고: "그룹웨어 조회 안되는데?"]
        //    못 찾았을 때 **그냥 끝내지 않는다**. 프로젝트 키워드(메일키워드·모델명)가 문서 제목과
        //    안 맞으면 0건이 나오는데, 그때 사람이 할 수 있는 일이 없었다.
        //    → 창은 열고, **직접 검색**할 수 있게 한다(검색어는 사람이 정한다).
        window._docGwPending = {
            rowIdx: rowIdx, docs: r.docs, keyword: r.keyword, total: r.total, scope: 'project'
        };
        _docGwShow();
        if (!r.docs.length) {
            _toast('ℹ️ ' + _t('이 프로젝트의 의뢰서를 못 찾았습니다'
                   + (r.keyword ? ' (검색어 "' + r.keyword + '", 전체 ' + r.total + '건)'
                                : ' — Summary 의 메일키워드/모델명이 비어 검색어를 못 만들었습니다')
                   + ' — 창에서 직접 검색해 보세요.',
                   'Not found — search manually in the dialog.'), 'info');
        }
    };

    /** 창 안에서 사람이 직접 검색한다 — 비우면 **양식 이름**으로 전건을 훑는다. */
    window._docGwSearch = async function () {
        var p = window._docGwPending; if (!p) return;
        var el = document.getElementById('docgw-q');
        var term = el ? String(el.value || '').trim() : '';
        var forms = p.forms || (window.DOC_REQ_FORMS || []);
        var url = BACKEND + '/gw/approval/doclist?box=all&duration=all&limit=80'
                + (term ? '&searchtype=title&keyword=' + encodeURIComponent(term)
                        : '&searchtype=formName&keyword=' + encodeURIComponent(forms[0] || ''));
        var body = document.getElementById('docgw-body');
        if (body) body.innerHTML = '<div style="padding:16px; color:#868e96;">🔍 ' + _esc(_t('찾는 중…', 'Searching…')) + '</div>';
        var docs = [];
        try {
            var res = await fetch(url);
            var d = await res.json();
            docs = (d && d.docs) || [];
        } catch (e) {
            if (body) body.innerHTML = '<div style="padding:16px; color:#b1432f;">⚠️ ' + _esc(e && e.message || e) + '</div>';
            return;
        }
        // 양식으로 한 번 거른다 — 의뢰서가 아닌 문서까지 고르게 두면 엉뚱한 번호가 적힌다.
        var norm = function (v) { return String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase(); };
        var want = forms.map(norm);
        var hit = docs.filter(function (x) {
            var key = window._apvFormKey ? window._apvFormKey(x.formName, x.title) : x.formName;
            return want.indexOf(norm(x.formName)) >= 0 || want.indexOf(norm(key)) >= 0;
        });
        hit.sort(function (a, b) { return String(b.draftedAt || '').localeCompare(String(a.draftedAt || '')); });
        p.docs = hit; p.keyword = term || (forms[0] || ''); p.total = docs.length;
        p.scope = 'manual';     // ⚠️ 이 목록은 **이 프로젝트 것만이 아니다** — 창에 그렇게 적는다
        _docGwShow();
        var q = document.getElementById('docgw-q');
        if (q) { q.value = term; q.focus(); }
    };

    // 📜 [2026-12-01 사용자 요청] REVISION HISTORY 의 ECO # — 그룹웨어 E.C.O 결재 문서에서 고른다(AI 0회, 읽기만).
    //   찾기는 의뢰서와 같은 입구(js/47 `_apvFindProjectDocs`, 이 프로젝트 키워드로 거른다), 창도 같은 창.
    //   실측: E.C.O 문서 번호는 제목 앞 대괄호(`[ECO2610YH02] GAME_LNW STELLAR 32inch … > 변경 내용 + 베트남어`).
    //   → ECO # = 대괄호 안, 변경 내용 = 제목의 한글 부분까지(뒤 베트남어 번역은 뗀다), 일자·담당 = 기안일·기안자.
    //   ECO # 는 고른 값으로 바꾸고, 나머지는 **비어 있을 때만** 채운다(사람이 적은 걸 덮지 않는다).
    window.DOC_ECO_FORMS = window.DOC_ECO_FORMS || ['E.C.O'];
    window._docEcoParse = function (d) {
        var title = String((d && d.title) || '').trim();
        var m = title.match(/^\s*\[([^\]]+)\]\s*/);
        var eco = m ? m[1].trim() : String((d && d.docNum) || '');
        var rest = m ? title.slice(m[0].length) : title;
        var km = rest.match(/^[\s\S]*[가-힣][^가-힣\s]*/);     // 마지막 한글(+ 붙은 괄호)까지
        var desc = (km ? km[0] : rest).trim();
        return { eco: eco, desc: desc, date: String((d && d.draftedAt) || '').slice(0, 10),
                 who: String((d && d.drafterName) || ''), docNum: String((d && d.docNum) || '') };
    };
    window._docEcoPick = async function (formId, rev) {
        if (!window._apvFindProjectDocs) {
            _toast('⚠️ ' + _t('기안 조회 기능을 불러오지 못했습니다(js/47).', 'Approval lookup unavailable.'), 'error'); return;
        }
        if (window._gwEnsureLogin) {
            var g = await window._gwEnsureLogin();
            if (!g || !g.ok) { _toast('🔒 ' + ((g && g.message) || _t('그룹웨어 로그인이 필요합니다.', 'Groupware login required.')), 'error'); return; }
        }
        _toast('🔍 ' + _t('그룹웨어에서 E.C.O 문서를 찾는 중…', 'Searching E.C.O…'), 'info');
        var r;
        try { r = await window._apvFindProjectDocs(window.DOC_ECO_FORMS); }
        catch (e) { _toast('⚠️ ' + (e && e.message || e), 'error'); return; }
        window._docGwPending = {
            docs: r.docs, keyword: r.keyword, total: r.total, scope: 'project',
            forms: window.DOC_ECO_FORMS, title: 'E.C.O — ' + rev,
            onChoose: function (d) {
                var x = window._docEcoParse(d), f = window._docRevisionFields(formId, rev) || {};
                var empty = function (k) { return !String(f[k] || '').trim(); };
                _revFieldSet(formId, rev, 'ECO #', x.eco);
                if (x.desc && empty('변경 내용')) _revFieldSet(formId, rev, '변경 내용', x.desc);
                if (x.date && empty('변경일자')) _revFieldSet(formId, rev, '변경일자', x.date);
                if (x.who && empty('담당')) _revFieldSet(formId, rev, '담당', x.who);
                window._docRender();
                _toast('📜 ' + rev + ' ← ' + x.eco + (x.docNum ? ' (' + x.docNum + ')' : ''), 'success');
            }
        };
        _docGwShow();
        if (!r.docs.length) {
            _toast('ℹ️ ' + _t('이 프로젝트의 E.C.O 문서를 못 찾았습니다' + (r.keyword ? ' (검색어 "' + r.keyword + '")' : '')
                   + ' — 창에서 비우고 [찾기] 를 누르면 E.C.O 전체가 나옵니다.', 'Not found — search in the dialog.'), 'info');
        }
    };

    /** 다른 서식이 이 고르기 창을 빌려 쓴다(js/91 개발의뢰서) — { docs, keyword, total, scope, forms, title, onChoose, footHtml } */
    window._docGwOpen = function (pending) { window._docGwPending = pending; _docGwShow(); };
    var _docGwShow = function () {
        var p = window._docGwPending; if (!p) return;
        var ov = document.getElementById('docgw-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'docgw-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
            ov.innerHTML = '<div id="docgw-box" style="pointer-events:all; position:fixed; left:50%; top:10%;'
                + ' transform:translateX(-50%); width:min(820px,94vw); max-height:74vh; display:flex; flex-direction:column;'
                + ' background:#fff; border:1px solid #a3d9e0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18);'
                + ' overflow:hidden;">'
                + '<div id="docgw-head" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
                + ' padding:9px 12px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d;'
                + ' font-weight:bold; font-size:13px; cursor:grab;"><span id="docgw-title"></span>'
                + '<button onclick="window._docGwClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
                + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
                + '<div id="docgw-body" style="flex:1; min-height:0; overflow-y:auto; padding:10px 12px;"></div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('docgw-box', 'docgw-head'); } catch (e) { /* 〃 */ } }
            if (window._bindClickToFront) { try { window._bindClickToFront('docgw-overlay'); } catch (e) { /* 〃 */ } }
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) { try { window.bringModalToFront('docgw-overlay'); } catch (e) { /* 〃 */ } }
        document.getElementById('docgw-title').textContent =
            '🔍 ' + (p.title || _t('샘플/시제품 의뢰서', 'Sample request docs'))
            + (p.keyword ? ' — "' + p.keyword + '"' : '') + ' (' + p.docs.length + _t('건', '') + ')';
        // 🔍 직접 검색 줄 — 프로젝트 키워드가 안 맞을 때 사람이 손으로 찾는다(막다른 길 방지).
        var h = '<div style="display:flex; align-items:center; gap:6px; margin-bottom:8px;">'
              + '<input id="docgw-q" type="text" placeholder="'
              + _esc(p.title ? _t('제목으로 검색 (비우고 [찾기] = ' + p.title + ' 전체)', 'search by title')
                             : _t('제목으로 검색 (비우고 [찾기] = 의뢰서 전체)', 'search by title')) + '"'
              + ' onkeydown="if(event.key===\'Enter\'){window._docGwSearch();}"'
              + ' style="flex:1; padding:4px 8px; border:1px solid #cfe3e5; border-radius:5px; font-size:12px;">'
              + '<button onclick="window._docGwSearch()" style="padding:4px 12px; font-size:12px; cursor:pointer;'
              + ' border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:5px; font-weight:bold;">🔍 '
              + _esc(_t('찾기', 'Search')) + '</button></div>';
        if (p.footHtml) h += '<div style="margin-bottom:8px; font-size:11.5px; color:#555;">' + p.footHtml + '</div>';   // 빌려 쓰는 쪽이 주는 한 줄(js/91 '저장한 파일로')
        if (p.scope === 'ranked') {
            // ⭐ 이 프로젝트 이름(모델·키워드·고객사)이 제목에 든 것을 위로 올렸다 — 나머지는 다른 프로젝트일 수 있다(js/91)
            var nHit = p.docs.filter(function (d) { return d._hit > 0; }).length;
            h += '<div style="margin-bottom:8px; font-size:11.5px; color:' + (nHit ? '#555' : '#b1432f') + ';">'
               + (nHit ? '⭐ ' + _esc(_t('= 이 프로젝트 이름이 제목에 든 것(' + nHit + '건, 위로 올림) — 나머지는 다른 프로젝트일 수 있으니 제목을 보고 고르세요.',
                                         '= title matches this project'))
                       : '⚠️ ' + _esc(_t('제목에 이 프로젝트 이름이 든 것이 없습니다 — 최근 순 전체입니다. 제목을 보고 고르세요.',
                                         'No title matches this project — check the title.')))
               + (p.hitWords && p.hitWords.length ? ' <span style="color:#888;">(' + _esc(_t('찾은 말: ', 'words: ') + p.hitWords.join(', ')) + ')</span>' : '')
               + '</div>';
        }
        if (p.scope === 'manual') {
            // ⚠️ 이건 **이 프로젝트 것만이 아니다** — 숨기면 남의 프로젝트 번호가 조용히 적힌다.
            h += '<div style="margin-bottom:8px; font-size:11.5px; color:#b1432f;">⚠️ '
               + _esc(_t('이 목록은 프로젝트로 거르지 않았습니다 — 제목을 보고 고르세요.',
                         'Not filtered by project — check the title.')) + '</div>';
        }
        if (!p.docs.length) {
            h += '<div style="padding:14px 4px; color:#868e96; font-size:12px;">'
               + _esc(_t('조건에 맞는 의뢰서가 없습니다. 검색어를 바꾸거나 비우고 [찾기] 를 눌러 보세요.',
                         'No matching documents.')) + '</div>';
        }
        h += '<table style="border-collapse:collapse; width:100%; font-size:11.5px;"><tr>'
              + '<th style="border:1px solid #cfe3e5; padding:4px; background:#eef6f7; text-align:center;">' + _esc(_t('문서번호', 'No.')) + '</th>'
              + '<th style="border:1px solid #cfe3e5; padding:4px; background:#eef6f7; text-align:center;">' + _esc(_t('기안 일자', 'Date')) + '</th>'
              + '<th style="border:1px solid #cfe3e5; padding:4px; background:#eef6f7; text-align:center;">' + _esc(_t('기안자', 'Drafter')) + '</th>'
              + '<th style="border:1px solid #cfe3e5; padding:4px; background:#eef6f7; text-align:center;">' + _esc(_t('제목', 'Title')) + '</th></tr>';
        p.docs.forEach(function (d, i) {
            h += '<tr onclick="window._docGwChoose(' + i + ')" style="cursor:pointer;"'
               + ' onmouseover="this.style.background=\'#eef6f7\';" onmouseout="this.style.background=\'\';">'
               + '<td style="border:1px solid #cfe3e5; padding:3px 6px; white-space:nowrap; font-weight:bold;">'
               + (d._hit > 0 ? '⭐ ' : '') + _esc(d.docNum || ('id:' + d.id)) + '</td>'
               + '<td style="border:1px solid #cfe3e5; padding:3px 6px; white-space:nowrap;">' + _esc(String(d.draftedAt || '').slice(0, 10)) + '</td>'
               + '<td style="border:1px solid #cfe3e5; padding:3px 6px; white-space:nowrap;">' + _esc(d.drafterName || '') + '</td>'
               + '<td style="border:1px solid #cfe3e5; padding:3px 6px;">' + _esc(d.title || '') + '</td></tr>';
        });
        document.getElementById('docgw-body').innerHTML = h + '</table>';
    };
    window._docGwClose = function () {
        var ov = document.getElementById('docgw-overlay'); if (ov) ov.style.display = 'none';
        window._docGwPending = null;
    };
    window._docGwChoose = function (i) {
        var p = window._docGwPending; if (!p) return;
        var d = p.docs[i]; if (!d) return;
        // 다른 칸이 이 창을 빌려 쓸 때(📜 ECO 등) — 고른 문서를 그쪽에 넘기고 끝
        if (typeof p.onChoose === 'function') { var fn = p.onChoose; window._docGwClose(); fn(d); return; }
        var list = _hist();
        if (p.rowIdx < 0 || p.rowIdx >= list.length) { window._docGwClose(); return; }
        list[p.rowIdx].doc = d.docNum || ('id:' + d.id);
        list[p.rowIdx].docTitle = d.title || '';
        // 🔗 여는 데 필요한 것도 같이 적어 둔다 — 문서번호만으로는 매번 결재함을 뒤져야 한다
        //   (채번 전 문서는 `docNum` 이 비어 있어 **id 가 유일한 손잡이**다)
        list[p.rowIdx].docId = String(d.id || '');
        list[p.rowIdx].docUrl = d.url || '';
        // 출고 일자가 비어 있으면 **기안일로 채워 준다**(사람이 고칠 수 있다) — 보통 그 무렵이다.
        if (!list[p.rowIdx].date && d.draftedAt) list[p.rowIdx].date = String(d.draftedAt).slice(0, 10);
        _markDirty(); window._docGwClose(); window._docRender();
        _toast('🔍 ' + (d.docNum || '') + _t(' 를 넣었습니다.', ' linked.'), 'success');
    };

    // ── 📁 NAS — 다른 페이지와 같은 자료실 탐색기 ────────────────────────
    window._docOpenNas = function () {
        var form = _formById(window._docState.formId);
        if (!window._dsOpenBrowser) {
            _toast('⚠️ ' + _t('문서 저장소 기능을 불러오지 못했습니다.', 'Document store unavailable.'), 'error'); return;
        }
        // 이 프로젝트의 폴더를 연다 — 없으면 백엔드가 만들면서 연다(`_docstore_dir` 이 makedirs).
        // 🗂 프로젝트 폴더를 열어 **문서 폴더들을 한눈에** 보여 준다(한 문서 안이 아니라)
        window._docEnsureFolders();
        // 📁 [2026-11-11 신고 "헤더에 적히는 폴더 명이 이상"] 탭·제목은 **다른 페이지와 같은 장치**
        //    (`_dsProjectAwareFolders`, js/48)가 만든다 — 그래야 `📌 <프로젝트>` / `📁 DOCUMENT (전체)`
        //    로 CUSTOMER·MC 와 같은 말이 나온다. 전엔 제목이 그냥 `Document` 한 마디였다.
        var tabs = window._dsProjectAwareFolders ? window._dsProjectAwareFolders(DOC_ROOT) : null;
        window._dsOpenBrowser(_projFolder(_ctx()), {
            title: DOC_ROOT,
            folders: tabs || undefined
        });
    };

    // ── 📂 불러오기 — 문서를 읽어 이 페이지 칸을 채운다 ──────────────────
    //  ⚠️ **AI 를 안 쓴다**(결정론). 서식의 칸 이름으로 `라벨 → 값` 을 찾는다:
    //    · 엑셀이면 시트를 표로 읽어 `[라벨, 값]` 쌍을 만든다(이 페이지가 내보낸 모양 그대로)
    //    · 그 외(docx/pdf/txt/html)는 글자를 뽑아 **줄 단위**로 라벨을 찾는다
    //  ⚠️ 바로 적용하지 않는다 — **무엇을 어디에 넣을지 보여주고 사람이 승인**해야 들어간다
    //    (틀린 값이 문서에 조용히 박히는 게 제일 나쁘다).
    var _impNorm = function (s) {
        return String(s == null ? '' : s).replace(/[\s:：·.]/g, '').toLowerCase();
    };
    var _formFieldList = function (form) {
        var out = [];
        (form.sections || []).forEach(function (s) {
            if (s.kind === 'check' || s.kind === 'attach' || s.kind === 'optical' || s.kind === 'photomark') return;
            (s.fields || []).forEach(function (f) { out.push({ key: f.key, label: f.label || f.key }); });
            (s.rows || []).forEach(function (r) {
                (r.cells || []).forEach(function (c) { if (c.key) out.push({ key: c.key, label: c.key }); });
            });
            if (s.kind === 'text' && s.key) out.push({ key: s.key, label: s.title.replace(/^#\s*/, '') });
        });
        return out;
    };

    window._docImportPick = function () {
        // 🔌 [2026-12-02] 서식이 제 고르기를 들고 있으면 그걸 연다(js/91 개발발의서·기준서 — 그룹웨어에서 의뢰서 고르기)
        var form = _formById(window._docState.formId);
        // 🗂 [2026-12-03] 불러오기 = 다른 리비전·모델·프로젝트 문서 고르기 창 — 파일(·서식의 고르기)은 그 창 위 '📄 파일에서'
        if (window._docCopyOpen) { window._docCopyOpen(); return; }
        if (form && typeof form.importPick === 'function') { form.importPick(); return; }
        window._docImportFilePick();
    };
    /** 파일 고르기 창 — 서식의 고르기가 "파일로" 를 고를 때도 이것 */
    window._docImportFilePick = function () {
        var inp = document.createElement('input');
        inp.type = 'file';
        inp.onchange = function () { if (inp.files && inp.files[0]) window._docImportFile(inp.files[0]); };
        inp.click();
    };

    window._docImportFile = async function (file) {
        var form = _formById(window._docState.formId);
        if (!form) return;
        // 🏷 라벨사양서는 "라벨 | 값" 짝짓기가 아니라 반복 행(라벨마다 규격·코드·부착위치) +
        //    인증/정격 표라서 모양이 전혀 다르다 — 전용 파서(js/72)로 먼저 보낸다.
        if (form.id === 'label-spec' && window._labelSpecImportFile) {
            await window._labelSpecImportFile(file, form.id);
            return;
        }
        // 🔌 [2026-11-24] 서식이 제 불러오기를 들고 있으면 그걸 쓴다(js/76 PRODUCT SPEC — 기존 사양서 .docx)
        if (typeof form.importFile === 'function') {
            await form.importFile(file);
            return;
        }
        if (window._docCanRead && !window._docCanRead(file.name)) {
            _toast('⚠️ ' + (window._docReadHint ? window._docReadHint(file.name)
                : _t('이 종류는 아직 못 읽습니다.', 'Cannot read this type.')), 'error');
            return;
        }
        _toast('⏳ ' + _t('문서를 읽는 중…', 'Reading…'), 'info');
        var pairs = [];
        try {
            var isWb = window._docIsWorkbook && window._docIsWorkbook(file.name);
            if (isWb && typeof XLSX !== 'undefined') {
                var wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
                (wb.SheetNames || []).forEach(function (n) {
                    XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }).forEach(function (row) {
                        // 한 줄에 `라벨 | 값` 또는 `라벨 | 값 | 라벨 | 값` 이 올 수 있다
                        for (var i = 0; i + 1 < row.length; i += 2) {
                            var a = String(row[i] || '').trim(), b = String(row[i + 1] || '').trim();
                            if (a && b) pairs.push([a, b]);
                        }
                    });
                });
            } else {
                var txt = await window._pxExtractText(file, null);
                String(txt || '').split(/\r?\n/).forEach(function (ln) {
                    // `라벨 : 값` · `라벨 <탭/2칸이상> 값` 둘 다 받는다
                    var m = ln.match(/^\s*([^:\t]{1,30}?)\s*[:：]\s*(.+?)\s*$/)
                         || ln.match(/^\s*(.{1,30}?)(?:\t|\s{2,})(.+?)\s*$/);
                    if (m && m[1].trim() && m[2].trim()) pairs.push([m[1].trim(), m[2].trim()]);
                });
            }
        } catch (e) {
            _toast('⚠️ ' + _t('읽지 못했습니다: ', 'Could not read: ') + (e && e.message || e), 'error');
            return;
        }

        // 라벨로 짝짓기 — 먼저 나온 값이 이긴다(문서 앞쪽이 본문이다)
        var byLabel = {};
        pairs.forEach(function (p) { var k = _impNorm(p[0]); if (k && !byLabel[k]) byLabel[k] = p[1]; });
        var hits = [];
        _formFieldList(form).forEach(function (f) {
            var v = byLabel[_impNorm(f.label)] || byLabel[_impNorm(f.key)];
            if (v === undefined || v === '') return;
            var cur = _hasOwn(form.id, f.key) ? _docData(form.id).fields[f.key] : '';
            if (String(cur) === String(v)) return;   // 이미 같은 값이면 보여줄 것도 없다
            hits.push({ key: f.key, label: f.label, now: cur, next: v });
        });
        if (!hits.length) {
            _toast('ℹ️ ' + _t('이 문서에서 채울 칸을 못 찾았습니다(라벨이 서식과 달라 보입니다). 파일: ',
                              'No matching fields. ') + (file.name || ''), 'info');
            return;
        }
        window._docImportPending = { formId: form.id, hits: hits, file: file.name || '' };
        _docImportPreview();
    };

    var _docImportPreview = function () {
        var p = window._docImportPending; if (!p) return;
        var ov = document.getElementById('docimp-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'docimp-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
            ov.innerHTML = '<div id="docimp-box" style="pointer-events:all; position:fixed; left:50%; top:9%;'
                + ' transform:translateX(-50%); width:min(760px,94vw); max-height:78vh; display:flex; flex-direction:column;'
                + ' background:#fff; border:1px solid #a5c8f0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18);'
                + ' overflow:hidden;">'
                + '<div id="docimp-head" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
                + ' padding:9px 12px; background:#e7f3ff; border-bottom:1px solid #a5c8f0; color:#1971c2;'
                + ' font-weight:bold; font-size:13px; cursor:grab;"><span id="docimp-title"></span>'
                + '<button onclick="window._docImportClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
                + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
                + '<div id="docimp-body" style="flex:1; min-height:0; overflow-y:auto; padding:10px 12px;"></div>'
                + '<div style="flex-shrink:0; display:flex; justify-content:flex-end; gap:6px; padding:9px 12px; border-top:1px solid #e9ecef;">'
                + '<button onclick="window._docImportClose()" style="padding:6px 12px; background:#f1f3f5; color:#555;'
                + ' border:1px solid #dee2e6; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;">'
                + _esc(_t('취소', 'Cancel')) + '</button>'
                + '<button onclick="window._docImportApply()" style="padding:6px 12px; background:#e6f6ea; color:#1f7a3d;'
                + ' border:1px solid #a8dab8; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;">✅ '
                + _esc(_t('이대로 채우기', 'Apply')) + '</button></div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('docimp-box', 'docimp-head'); } catch (e) { /* 〃 */ } }
            if (window._bindClickToFront) { try { window._bindClickToFront('docimp-overlay'); } catch (e) { /* 〃 */ } }
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) { try { window.bringModalToFront('docimp-overlay'); } catch (e) { /* 〃 */ } }
        document.getElementById('docimp-title').textContent =
            '📂 ' + _t('불러오기 — ', 'Import — ') + p.file + ' (' + p.hits.length + _t('칸', '') + ')';
        var h = '<div style="margin-bottom:8px; font-size:11.5px; color:#868e96;">'
              + _esc(_t('문서에서 찾은 값입니다. 체크된 칸만 채웁니다 — 기존 값은 덮어씁니다.',
                        'Checked fields will be filled.')) + '</div>'
              + '<table style="border-collapse:collapse; width:100%; font-size:11.5px;"><tr>'
              + '<th style="border:1px solid #e9ecef; padding:4px; width:26px;"></th>'
              + '<th style="border:1px solid #e9ecef; padding:4px; text-align:center;">' + _esc(_t('칸', 'Field')) + '</th>'
              + '<th style="border:1px solid #e9ecef; padding:4px; text-align:center;">' + _esc(_t('지금', 'Now')) + '</th>'
              + '<th style="border:1px solid #e9ecef; padding:4px; text-align:center;">' + _esc(_t('문서에서', 'From file')) + '</th></tr>';
        p.hits.forEach(function (x, i) {
            h += '<tr><td style="border:1px solid #e9ecef; padding:3px; text-align:center;">'
               + '<input type="checkbox" id="docimp-c-' + i + '" checked></td>'
               + '<td style="border:1px solid #e9ecef; padding:3px 6px; font-weight:bold; white-space:nowrap;">' + _esc(x.label) + '</td>'
               + '<td style="border:1px solid #e9ecef; padding:3px 6px; color:#868e96;">' + _esc(x.now || '-') + '</td>'
               + '<td style="border:1px solid #e9ecef; padding:3px 6px; color:#1f7a3d; font-weight:bold;">' + _esc(x.next) + '</td></tr>';
        });
        document.getElementById('docimp-body').innerHTML = h + '</table>';
    };
    window._docImportClose = function () {
        var ov = document.getElementById('docimp-overlay'); if (ov) ov.style.display = 'none';
        window._docImportPending = null;
    };
    window._docImportApply = function () {
        var p = window._docImportPending; if (!p) return;
        var n = 0;
        p.hits.forEach(function (x, i) {
            var c = document.getElementById('docimp-c-' + i);
            if (c && !c.checked) return;
            window._docSetField(p.formId, x.key, x.next); n++;
        });
        window._docImportClose();
        window._docRender();
        _toast('📂 ' + _t(n + '칸을 채웠습니다.', 'Filled ' + n + ' field(s).'), 'success');
    };

    // ── 🗂 다른 문서에서 가져오기 (2026-12-03 사용자 요청) ─────────────────────
    //  "같은 프로젝트에서 R1,2,3,4,5 / 또는 MVD,TVD,TPR 를 불러와서 수정하거나 다른 유사한 프로젝트 문서를 불러오면 좋을것 같음"
    //  → 📂 불러오기가 이 창을 연다. 같은 서식의 문서를 **이 프로젝트**(다른 모델·회차·리비전)나
    //    **다른 프로젝트**에서 골라 지금 보고 있는 문서(지금 모델·회차·리비전)에 담는다. 파일 불러오기는 창 위 버튼.
    //  ⚠️ 출처 문서는 **읽기만** 한다(다른 프로젝트 파일은 절대 안 쓴다 — 열어 둔 앱이 옛 값으로 되돌린다).
    //  ⚠️ 기본은 "빈 칸만 채우기" — 지금 문서에 사람이 적은 값은 안 건드린다. "통째로 바꾸기"만 확인을 묻는다.
    //  ⚠️ 출고 이력(`history`)·리비전 목록 자체는 안 옮긴다 — 프로젝트마다의 기록이다.
    var DOC_COPY_SKIP_KEYS = ['history', 'revisions', '_roundMoved', '_startDismissed', 'savedAt'];
    var _docCopyEmpty = function (v) {
        if (v == null) return true;
        if (typeof v === 'string') return !v.trim();
        if (Array.isArray(v)) return !v.length;
        if (typeof v === 'object') return !Object.keys(v).some(function (k) { return !_docCopyEmpty(v[k]); });
        return false;
    };
    // 한 문서(잎)에 적힌 양 — 목록에 "N칸" 으로 보인다. 빈 문서는 후보에서 뺀다.
    var _docCopyCount = function (leaf) {
        var n = 0;
        Object.keys(leaf || {}).forEach(function (k) {
            if (DOC_COPY_SKIP_KEYS.indexOf(k) >= 0) return;
            var v = leaf[k];
            // 🏷 [2026-12-07 사용자 신고 "라벨 사양서만 '처음 쓰는 문서' 띠가 안 뜸"] 화면을 그리기만 해도 생기는 빈 틀은 세지 않는다
            //    — 부착 위치(`labelAttach`)는 그릴 때 {view:'all', views:{…}} 를 만들어 두고, 라벨 행은 ＋ 만 눌러도 메모가 자동으로 찬다.
            //    도면 그림·표시가 있는 면, 규격·코드·부착위치 중 하나라도 적힌 행만 센다.
            if (k === 'labelAttach' && v && typeof v === 'object') {
                Object.keys(v).forEach(function (sc) {
                    var views = (v[sc] && v[sc].views) || {};
                    Object.keys(views).forEach(function (vk) {
                        var w = views[vk] || {};
                        if (w.img || (w.marks && w.marks.length)) n++;
                    });
                });
                return;
            }
            if (k === 'labelItems' && Array.isArray(v)) {
                v.forEach(function (it) {
                    if (it && (String(it.size || '').trim() || String(it.code || '').trim() || String(it.position || '').trim())) n++;
                });
                return;
            }
            if (v && typeof v === 'object' && !Array.isArray(v)) {
                Object.keys(v).forEach(function (s) { if (!_docCopyEmpty(v[s])) n++; });
            } else if (!_docCopyEmpty(v)) n += Array.isArray(v) ? v.length : 1;
        });
        return n;
    };
    // 어느 프로젝트의 documents 에서 이 서식의 문서들을 모두 꺼낸다 — 열쇠 `<서식>[@회차][#모델]`, 리비전 서식은 리비전마다.
    var _docCopyCandidates = function (docs, formId) {
        var form = _formById(formId), out = [];
        Object.keys(docs || {}).forEach(function (k) {
            var m = k.match(/^([^@#]+)(?:@([^#]*))?(?:#(.*))?$/);
            if (!m || m[1] !== formId) return;
            var c = docs[k] || {};
            if (c._roundMoved) return;     // 회차로 옮겨 간 옛 통 — 같은 내용이 회차 쪽에 있다
            var push = function (rev, leaf) {
                var n = _docCopyCount(leaf);
                if (n) out.push({ key: k, round: m[2] || '', unit: m[3] || '', rev: rev || '', leaf: leaf, n: n });
            };
            if (form && form.perRevision && c.revisions) {
                Object.keys(c.revisions).filter(function (r) { return /^R\d+$/.test(r); })
                    .sort(function (a, b) { return parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10); })
                    .forEach(function (r) { push(r, c.revisions[r]); });
            } else {
                push('', c);
            }
        });
        return out;
    };
    var _docCopyHere = function (formId) {
        var form = _formById(formId);
        return { key: _dataKey(formId), rev: (form && form.perRevision) ? (_docActiveRevision(formId) || 'R1') : '' };
    };
    // 담기 — mode 'fill'(빈 칸만) / 'replace'(통째로). 돌려주는 값: 바뀐 칸 수.
    window._docCopyApply = function (formId, srcLeaf, mode) {
        var form = _formById(formId);
        var src = JSON.parse(JSON.stringify(srcLeaf || {}));
        DOC_COPY_SKIP_KEYS.forEach(function (k) { delete src[k]; });
        // 🏷 [2026-12-09 사용자 신고 "다른 모델 문서를 가져와도 그 모델 정보가 그대로"] **앱 자동값이 있는 칸**(모델명·KTK PN·고객·
        //    회차·일자…)은 가져오지 않는다 — 출처 문서에서 사람이 고쳐 둔 값(불러오기로 들어온 값 포함)이 따라오면 이 모델에도 그 모델
        //    값이 박혀 앱 값이 안 따라간다. 자동값이 비는 칸(사람만 적는 칸)은 그대로 가져온다.
        if (src.fields && typeof src.fields === 'object') {
            var ctxC = window._dgCollect ? window._dgCollect() : {};
            Object.keys(src.fields).forEach(function (k) {
                var fd = _findField(formId, k);
                if (!fd || !fd.from) return;
                var av = '';
                try { av = String((_autoOf(ctxC, fd.from) || {}).v || '').trim(); } catch (e) { av = ''; }
                if (av) delete src.fields[k];
            });
        }
        var n = 0;
        if (mode === 'replace') {
            n = _docCopyCount(src);
            if (form && form.perRevision) {
                var c = _docContainer(formId);
                c.revisions = c.revisions || {};
                c.revisions[_docActiveRevision(formId) || 'R1'] = src;
            } else {
                var d = _docContainer(formId);
                Object.keys(d).forEach(function (k) { if (DOC_COPY_SKIP_KEYS.indexOf(k) < 0) delete d[k]; });
                Object.keys(src).forEach(function (k) { d[k] = src[k]; });
            }
        } else {
            var t = _docData(formId);
            Object.keys(src).forEach(function (k) {
                var v = src[k];
                if (v && typeof v === 'object' && !Array.isArray(v)) {
                    t[k] = (t[k] && typeof t[k] === 'object' && !Array.isArray(t[k])) ? t[k] : {};
                    Object.keys(v).forEach(function (s) {
                        if (_docCopyEmpty(v[s]) || !_docCopyEmpty(t[k][s])) return;
                        t[k][s] = v[s]; n++;
                    });
                } else if (!_docCopyEmpty(v) && _docCopyEmpty(t[k])) {
                    t[k] = v; n += Array.isArray(v) ? v.length : 1;
                }
            });
        }
        if (n) _markDirty();
        return n;
    };
    var _docCopyLabel = function (x) {
        var parts = [];
        if (x.unit) parts.push('🏷 ' + x.unit);
        if (x.round) parts.push('📦 ' + x.round);
        if (x.rev) parts.push(x.rev);
        return parts.join(' · ') || _t('(모델 구분 없음)', '(no model)');
    };
    // ── 🧭 처음 쓰는 문서 — "비슷한 문서를 가져와 고쳐 쓰기" 띠 · 📂 불러오기 창 (2026-12-04 사용자 요청) ──────
    //  "문서를 최초 작성할 때 유사한 모델 및 현재 프로젝트 이전 Rev 문서를 가져와서 수정하는 방식으로"
    //  [2026-12-07] 띠·고르기 창·유사 프로젝트 점수는 **공용 엔진**(js/98-start-similar.js)으로 옮겼다 —
    //    Customer SPEC·지원 해상도·M.C 도 같은 띠를 쓴다(docs/start-from-similar-review.md). 여기는 Document 어댑터만:
    //    빈 판정 `_docCopyCount` · 후보 `_docCopyCandidates` · 가져오기 `_docCopyApply`(위, 그대로).
    //  ⚠️ 출처 문서는 **읽기만** 한다(엔진에 다른 프로젝트 쓰기 길이 없다). 기본은 '빈 칸만 채우기'.
    var _docFormNow = function () { return _formById((window._docState || {}).formId); };
    window.START_SIMILAR = window.START_SIMILAR || {};
    window.START_SIMILAR['doc'] = {
        get label() { var f = _docFormNow(); return f ? (f.label || f.id) : 'Document'; },
        other: true,
        get pickText() { return _t('다른 문서 고르기…', 'Pick another…'); },
        get bannerText() { return _t('처음 쓰는 문서입니다 — 비슷한 문서를 가져와 바뀐 곳만 고치세요.', 'New document — start from a similar one and edit what changed.'); },
        foldable: true,   // 📂 [2026-12-09] 적힌 문서에선 접힌 한 줄 — 눌러 펼쳐 다시 가져올 수 있다(js/98 _ssIsOpen)
        get foldText() { return _t('비슷한 문서 가져오기', 'Start from a similar document'); },
        noBanner: function () { var f = _docFormNow(); return !f || !!f.noStartBanner; },
        dismissed: function () { var f = _docFormNow(); return !!(f && _docData(f.id)._startDismissed); },
        dismiss: function () {
            var f = _docFormNow(); if (!f) return;
            _docData(f.id)._startDismissed = true;
            _markDirty();
        },
        here: function () {
            var f = _docFormNow(), h = _docCopyHere(f.id);
            return { key: h.key, unit: window.mcActiveUnit || '', round: f.perRound ? ((window._docState && window._docState.round) || '') : '', rev: h.rev };
        },
        hereLabel: function () { var h = this.here(); return _docCopyLabel(h); },
        hereCount: function () { var f = _docFormNow(); return f ? _docCopyCount(_docData(f.id)) : 0; },
        candidates: function (td) {
            var f = _docFormNow(); if (!f) return [];
            return _docCopyCandidates((td || {}).documents, f.id).map(function (x) { x.data = x.leaf; return x; });
        },
        apply: function (cand, mode) {
            var f = _docFormNow(); if (!f) return 0;
            var n = window._docCopyApply(f.id, cand.data, mode);
            window._docRender();
            return n;
        },
        rerender: function () { window._docRender(); },
        labelOf: function (x) { return _docCopyLabel(x); },
        fileImport: function () {
            var f = _docFormNow();
            if (f && typeof f.importPick === 'function') { f.importPick(); return; }
            window._docImportFilePick();
        },
        // 🏷 [2026-12-04 라벨사양서] 회차·리비전을 같이 쓰는 서식은 **이 회차가 통째로 비었을 때** 이전 회차를 리비전째(R1·R2…) 가져오는 단추가 먼저
        //    (예전엔 표 안에 따로 '이 회차는 아직 비어 있습니다' 줄이 떴다 — 띠와 두 번 묻지 않게 그 줄은 띠가 있을 땐 안 띄운다)
        extraHtml: function (btn) {
            var f = _docFormNow();
            var roundFrom = (f && f.perRound && f.perRevision && f.id === 'label-spec') ? _labelRoundCopySource() : '';
            if (!roundFrom) return '';
            return '<button onclick="window._docLabelRoundCopy(\'' + _esc(roundFrom) + '\')" title="' + _esc(_t(roundFrom + ' 의 리비전 전부(R1·R2…)를 이 회차로 가져옵니다', 'Copy all revisions of ' + roundFrom)) + '" style="' + btn + '">📦 '
               + _esc(_t(roundFrom + ' 전체(리비전째) 가져오기', 'Copy all of ' + roundFrom)) + '</button>';
        }
    };
    // 옛 입구 이름은 그대로 둔다(📂 불러오기 단추·표 안 회차 줄·인쇄 정리가 부른다)
    window._docStartBannerHtml = function () { return window._ssBannerHtml ? window._ssBannerHtml('doc') : ''; };
    window._docCopyOpen = function () { if (window._ssOpen) window._ssOpen('doc'); };
    window._docCopyClose = function () { if (window._ssClose) window._ssClose(); };
    window._docCopyFile = function () { if (window._ssFile) window._ssFile(); };
    window._docStartDismiss = function () { if (window._ssDismiss) window._ssDismiss('doc'); };

    // ── 💾 원본저장 (.docx) ─────────────────────────────────────────────
    //  [2026-11-09 사용자 요청] "문서 출력 버튼은 브라우저 인쇄로 대체할 거니까 삭제하고,
    //   원본저장 버튼을 만들어서 첨부와 동일한 형태(원본문서)로 저장되게".
    //  실측 원본(`260929_LNW_S32_…_Proto B_Sample Report_V00.docx`)은 표 19개짜리 Word 문서다.
    //
    //  ⚠️⚠️ 내용은 **`_docToAoa` 한 곳**에서 온다 — 화면·엑셀·워드가 같은 목록을 쓴다.
    //     여기서 따로 조립하면 구역을 하나 늘릴 때마다 세 곳을 고쳐야 하고, 곧 갈라진다.
    //  ⚠️ 만드는 일은 **백엔드**가 한다(python-docx). 브라우저엔 Word 를 만들 수단이 없다.
    //  ⚠️ 백엔드 재시작 전엔 404 — 그때는 "엑셀 저장"으로 받으라고 정직하게 안내한다.
    // 📑 [2026-11-19] Sample Report 전용 — 백엔드 `/doc/sample-report-docx`(원본 .docx 양식
    //    채우기)가 기대하는 모양으로 칸·체크시트·첨부를 모아 준다. `_docToAoa` 와 **같은
    //    `_sheetItems` 호출**을 써서(두 벌로 안 둔다) 체크시트를 펼친다.
    window._docSampleReportFields = function (formId) {
        var ctx = window._dgCollect(), d = _docData(formId);
        var val = function (key, from) { return _hasOwn(formId, key) ? d.fields[key] : _autoOf(ctx, from).v; };
        var fields = {
            customer: val('Customer', 'meta.고객사'), projectName: val('Project Name', 'meta.프로젝트명'),
            modelName: val('Model Name', 'meta.KTK모델명'),
            '프로젝트 코드': val('프로젝트 코드', 'meta.프로젝트코드'), '모델 담당자': val('모델 담당자', 'meta.프로젝트담당자'),
            '기구 담당자': val('기구 담당자', 'meta.기구담당자'), 'FW 담당자': val('FW 담당자', 'meta.FW담당자'),
            '제품 코드': val('제품 코드', 'meta.제품코드'), '모 델 명': val('모 델 명', 'meta.모델풀네임'),
            'B U Y E R': val('B U Y E R', 'meta.고객사'), '출고 요청일': val('출고 요청일'),
            '총 제작수량': val('총 제작수량'), '조립 예상일': val('조립 예상일'), '출고 수량': val('출고 수량'),
            '제작 기간': val('제작 기간', 'calc:period'), '개발 단계': val('개발 단계', 'round:stage'), '제작 회차': val('제작 회차', 'round:seq'),
            X: val('X', 'specX'), Y: val('Y', 'specY'), Lv: val('Lv', 'specLv'),
            'FW Ver': val('FW Ver', 'specFw'), 'EDID CHECK SUM': val('EDID CHECK SUM', 'edid:ALL:sum'),
            '요청사항': val('요청사항'), '라벨 인쇄 사양': val('라벨 인쇄 사양'), '부착 위치': val('부착 위치'),
            '작 성 일': val('작 성 일', 'today'), '작 성 부 서': val('작 성 부 서'), '작 성 자': val('작 성 자'),
            '제품 출고일': val('제품 출고일'), '제 목': val('제 목'), '요청부서': val('요청부서', 'meta.팀'),
            'PM 담당자': val('PM 담당자', 'meta.프로젝트담당자'),
            '총 제작수량(검토)': val('총 제작수량(검토)'), '출고 수량(검토)': val('출고 수량(검토)'),
            '접수일': val('접수일'), '검사일자': val('검사일자'), 'Label No.': val('Label No.'),
            '검사자': val('검사자'), '부적합 내역': val('부적합 내역'), '계측기': val('계측기'),
            '제작특이사항': val('제작특이사항'),
            '디버깅 제목': val('디버깅 제목'), '발생 부문': val('발생 부문'), '발생 일자': val('발생 일자'),
            '디버깅 담당자': val('디버깅 담당자'), '문제 발생': val('문제 발생'), '발생 요인': val('발생 요인'),
            '해결 방법': val('해결 방법'),
            mat: {}
        };
        ['opt|x1', 'opt|x2', 'opt|xn', 'opt|y1', 'opt|y2', 'opt|yn', 'opt|lv1', 'opt|lv2', 'opt|lvn']
            .forEach(function (k) { fields[k] = val(k); });
        ['LCM(Panel)', 'A/D Board', 'Converter', 'TSP(Glass)', 'TSP CTRL'].forEach(function (item) {
            fields.mat[item] = { code: val(item + '|코드'), desc: val(item + '|부품명') };
        });
        // 체크시트 — _sheetItems 가 이미 화면·엑셀과 같은 순서로 펼쳐 준다(해상도 묶음 포함).
        var checksheets = {};
        (window.DOC_CHECK_SHEETS || []).forEach(function (sh) {
            checksheets[sh.key] = _sheetItems(sh, formId).map(function (it) {
                var base = 'chk|' + sh.key + '|' + it.id + '|';
                var markCols = function (cols) {
                    return cols.filter(function (c) { return d.fields[base + c] === 'O'; });
                };
                return {
                    res: !!it.res, text: it.q,
                    // 시제품은 2026-12-07 부터 `시제품:` 열쇠 — 백엔드는 proto 가 있으면 시제품 칸을 그것으로 채운다
                    marks: { dev: markCols(['점검요청', '해당없음']), qa: markCols(['합격', '불합격', 'N/A']),
                             proto: markCols(['합격', '불합격', 'N/A'].map(function (c) { return CHK_PROTO_PRE + c; }))
                                 .map(function (c) { return c.slice(CHK_PROTO_PRE.length); }) },
                    note: d.fields[base + 'note'] || ''
                };
            });
        });
        var attachments = {};
        ['att_out', 'att_in', 'att_issue'].forEach(function (key) {
            attachments[key] = (d.att[key] || []).map(function (a) { return { folder: a.folder, name: a.name }; });
        });
        // 🔖 [2026-11-30] 라벨 표 — 같은 회차 라벨사양서(화면의 '라벨 사양 (라벨사양서)' 표와 같은 것)
        var lsR = window._labelSpecOfRound ? window._labelSpecOfRound() : { items: [] };
        var labels = (lsR.items || []).map(function (it) {
            return { size: it.size || '', code: String(it.code || '').trim(), position: it.position || '', note: it.note || '' };
        });
        // 🔬 [2026-12-07] 광학 측정 이력 — 엑셀 「광측정결과」 시트와 같은 내용(_docOpticalAoa)을 그대로 보낸다(0번 줄 제목은 뗀다)
        var optical = null, oa = window._docOpticalAoa ? window._docOpticalAoa(formId) : null;
        if (oa && (d.opticalLogs || []).length) {
            var sh1 = function (x) { return { r: x.r - 1, c: x.c }; };
            optical = { title: String(oa[0][0] || ''), rows: oa.slice(1),
                        merges: (oa.__merges || []).map(function (m) { return { s: sh1(m.s), e: sh1(m.e) }; }),
                        hdrCells: (oa.__hdrCells || []).map(sh1) };
        }
        return { fields: fields, checksheets: checksheets, attachments: attachments, optical: optical,
                 labels: labels, labelsRef: lsR.items && lsR.items.length ? (lsR.round + ' · ' + lsR.rev) : '' };
    };

    // 📊 [2026-11-19] DR/DVR 발표자료 전용 — `_dgBuildStageDeck`(js/66, 기존 pptxgenjs 조립기)와
    //    **똑같은 계산**(titleLine/subLine/stageName)을 그대로 베껴 쓴다 — 두 경로가 다른 문구를
    //    내면 "새로 조립 PPT 와 원본 양식 PPT 가 서로 다른 제목"이라는 조용한 불일치가 생긴다.
    window._docStageDrFields = function (ctx, opt) {
        var stageName = (opt && opt.stage) || 'DR';
        var titleLine = [ctx.meta.고객사, ctx.meta.모델명].filter(Boolean).join(' > ')
                      + (ctx.meta.인치 ? (' ' + ctx.meta.인치 + '"') : '');
        var subLine = 'Project No : ' + (ctx.meta.프로젝트코드 || '-')
                    + '   /   Model No : ' + (ctx.meta.제품코드 || '-')
                    + '   /   Model : ' + (ctx.meta.모델풀네임 || '-');
        var overview = [];
        if (ctx.overview.purpose) overview.push('· ' + _t('적용 목적: ', 'Purpose: ') + ctx.overview.purpose);
        if (ctx.overview.volume) overview.push('· ' + _t('연간 수요량: ', 'Annual demand: ') + ctx.overview.volume);
        if (ctx.overview.mpDate) overview.push('· ' + _t('목표 양산 일정: ', 'MP target: ') + ctx.overview.mpDate);
        if (ctx.overview.background) overview.push('· ' + _t('추진 배경: ', 'Background: ') + ctx.overview.background);
        var mh = [], mp = [], ma = [];
        (window.DOC_MILESTONES || []).forEach(function (m) {
            mh.push(m.label); mp.push(ctx.milestones.plan[m.stage] || ''); ma.push(ctx.milestones.actual[m.stage] || '');
        });
        return {
            titleLine: titleLine, subLine: subLine, stageName: stageName,
            dateStr: window._dgEnDate ? window._dgEnDate() : '',
            summary: [ctx.meta.프로젝트코드, ctx.meta.제품코드, ctx.meta.모델풀네임, ctx.meta.고객사, ctx.overview.volume],
            overview: overview,
            members: (ctx.members || []).map(function (m) { return { role: m.role, name: m.name }; }),
            milestoneHeader: mh, milestonePlan: mp, milestoneActual: ma,
            spec: (ctx.spec || []).map(function (r, i) { return { no: i + 1, label: r.label, value: r.value, note: r.note }; }),
            materials: (ctx.materials || []).map(function (m) { return { cat: m.cat, pn: m.pn, desc: m.desc }; })
        };
    };

    // 🗂 [2026-12-01] 원본 양식의 형식 — 서식 데이터 `original`(xlsx/docx/pptx). 없으면 PPT 조립기가 있는 서식은 PPT, 그 외 워드.
    window._docOriginalFmt = function (form) {
        var f = form && String(form.original || '').toLowerCase();
        if (f === 'xlsx' || f === 'docx' || f === 'pptx') return f;
        return form && form.builder ? 'pptx' : 'docx';
    };
    window._docOriginalFmtLabel = function (form) {
        return ({ xlsx: _t('엑셀', 'Excel'), docx: _t('워드', 'Word'), pptx: 'PPT' })[window._docOriginalFmt(form)];
    };

    // 💾 원본저장 — 이름은 옛 그대로(`_docSaveDocx`, 하네스·다른 파일이 부른다)지만 **원본 형식을 따라간다**.
    window._docSaveDocx = async function () {
        var st = window._docState, form = _formById(st.formId);
        if (!form) { _toast('⚠️ ' + _t('문서를 고르세요.', 'Pick a document.'), 'error'); return; }
        var pop = document.getElementById('doc-form-dropdown');
        if (pop) pop.style.display = 'none';
        var oFmt = window._docOriginalFmt(form);
        // 🔌 [2026-12-02] 서식이 제 원본저장(`originalSave`)을 들고 있으면 형식과 상관없이 그걸 쓴다
        //    (js/91 개발발의서 .xlsx · 설계입력기준서 .docx — 양식 채우기를 그 파일이 들고 있다). true = 끝.
        if (typeof form.originalSave === 'function') {
            var ctx0 = window._dgCollect();
            var base0 = form.nameOf(ctx0, { stage: st.stage }).replace(/\.(pptx|xlsx|docx)$/i, '');
            if (await form.originalSave(ctx0, base0 + '.' + oFmt)) return;
        }
        if (oFmt === 'xlsx') return window._docExport('original');   // 원본이 엑셀 — 원본 양식 엑셀(모델명세서·라벨사양서)
        if (oFmt === 'pptx') return window._docExport('pptx');       // 원본이 PPT — 원본 양식 PPT(DR/DVR)
        var ctx = window._dgCollect(), opt = { stage: st.stage };
        var name = form.nameOf(ctx, opt).replace(/\.(pptx|xlsx|docx)$/i, '') + '.docx';
        _toast('⏳ ' + _t('원본 문서를 만드는 중…', 'Building…'), 'info');

        // 🔌 [2026-11-24] 서식이 제 원본저장을 들고 있으면 그걸 쓴다(js/76 PRODUCT SPEC — 원본 .docx 양식 채우기).
        //    true 를 돌려주면 끝(성공이든 실패 안내든 그 서식이 말했다).
        if (typeof form.docxSave === 'function') {
            if (await form.docxSave(ctx, name)) return;
        }

        // 📑 [2026-11-19] Sample Report 는 **원본 .docx 양식**을 그대로 쓴다(표 19개·체크시트
        //    6장·사진 실제 삽입). 백엔드가 재시작 전이면(404) 기존 일반 `/doc/docx` 로 조용히
        //    돌아간다(헤딩+표 나열이라 모양은 다르지만 적어도 만들어지긴 한다).
        if (form.id === 'sample-report') {
            var srRes, srBlob = null, srWhy = '';
            try {
                var srPayload = window._docSampleReportFields(form.id);
                srPayload.name = name;
                // 📎 디버깅 내역 세 칸의 참고 자료 — 화면에 보이는 그대로(고른 쪽·📍) 그림으로, 미리보기가 없는 파일은 이름만
                var srSecs = _fieldAttSecs(form), srAtt = (_docData(form.id).att) || {};
                if (srSecs.some(function (x) { return (srAtt[x.key] || []).length; })) {
                    _toast('⏳ ' + _t('참고 자료를 그림으로 만드는 중…', 'Preparing attachments…'), 'info');
                    var srPh = await window._docPhotoExportPngs(form.id);
                    srPayload.cellFiles = {};
                    srSecs.forEach(function (x) {
                        srPayload.cellFiles[x.key] = { photos: srPh.photos[x.key] || [], pct: srPh.pct[x.key] || [],
                                                       names: (srAtt[x.key] || []).map(function (a) { return a.orig || a.name; }) };
                    });
                    if (srPh.got < srPh.want) _toast('⚠️ ' + _t('참고 자료 ' + (srPh.want - srPh.got) + '장은 그림으로 못 만들어 이름만 적습니다', (srPh.want - srPh.got) + ' attachment image(s) skipped')
                        + (srPh.errs.length ? ' — ' + srPh.errs[0] : ''), 'error');
                }
                srRes = await fetch(BACKEND + '/doc/sample-report-docx', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(srPayload)
                });
                if (srRes.ok) { srBlob = await srRes.blob(); }
                else { try { srWhy = (await srRes.json()).error || ''; } catch (e0) { /* HTML 404 */ } }
            } catch (eSr) { srWhy = (eSr && eSr.message) || String(eSr); }
            if (srBlob) {
                var srUrl = URL.createObjectURL(srBlob);
                var srA = document.createElement('a');
                srA.href = srUrl; srA.download = name;
                document.body.appendChild(srA); srA.click(); srA.remove();
                setTimeout(function () { URL.revokeObjectURL(srUrl); }, 10000);
                _toast('💾 ' + name + ' (' + Math.round(srBlob.size / 1024) + 'KB, ' + _t('원본 양식', 'original template') + ')', 'success');
                return;
            }
            _toast('ℹ️ ' + _t('원본 양식을 못 써서(' + (srWhy || '백엔드 응답 없음') + ') 일반 문서로 대신 만듭니다.',
                              'Could not use the original template — falling back to a plain document.'), 'info');
        }

        var res;
        try {
            res = await fetch(BACKEND + '/doc/docx', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: name, rows: window._docToAoa(form.id) })
            });
        } catch (e) {
            _toast('⚠️ ' + _t('백엔드에 닿지 못했습니다: ', 'Backend unreachable: ') + (e && e.message || e), 'error');
            return;
        }
        if (!res.ok) {
            var why = '';
            try { why = (await res.json()).error || ''; } catch (e2) { /* HTML 404 면 본문이 JSON 이 아니다 */ }
            _toast('⚠️ ' + (why || (res.status === 404
                    ? _t('백엔드를 재시작해야 쓸 수 있습니다(원본저장). 지금은 [📊 엑셀 저장]을 쓰세요.',
                         'Restart the backend to use this.')
                    : _t('만들지 못했습니다.', 'Failed.'))), 'error');
            return;
        }
        var blob = await res.blob();
        // 받기 — `<a download>` 로 **이름을 붙여** 내려받는다(blob: 주소엔 이름이 안 실린다)
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        _toast('💾 ' + name + ' (' + Math.round(blob.size / 1024) + 'KB)', 'success');
    };

    // ── 📗📊📁 옵션 출력 ───────────────────────────────────────────────
    // 📦 [2026-12-02] 서식 값 한 벌(화면에 보이는 그대로) — `{ f:{칸:값}, t:{표열쇠:[{id, no, cells:[글…]}]}, att:{칸:[첨부…]} }`.
    //    칸 값은 사람이 적은 값 → 자동값 순서(`_docToAoa` 와 같은 규칙), 표 줄은 사람이 더하고·옮기고·뺀 그대로(`_tblRowList`).
    //    표 열쇠는 서식의 `rowsId`(없으면 제목에서) — js/91 이 원본 양식 칸에 옮겨 적는다.
    window._docFormValues = function (formId) {
        var form = _formById(formId), ctx = window._dgCollect(), d = _docData(formId);
        var out = { f: {}, t: {}, att: {} };
        if (!form) return out;
        var val = function (key, from) { return _hasOwn(formId, key) ? d.fields[key] : _autoOf(ctx, from).v; };
        _docSectionsOf(form).forEach(function (s) {
            (s.fields || []).forEach(function (f) { out.f[f.key] = String(val(f.key, f.from) == null ? '' : val(f.key, f.from)); });
            if (s.kind === 'text' && s.key) out.f[s.key] = String(_hasOwn(formId, s.key) ? d.fields[s.key] : '');
            if (s.kind === 'table') {
                var sid = _tblSid(s), hasNo = _tblHasNo(s);
                out.t[sid] = _tblRowList(formId, s).map(function (row) {
                    var cells = [];
                    for (var ci = hasNo ? 1 : 0; ci < s.columns.length; ci++) cells.push(_tblCellText(formId, s, sid, row.id, ci, ctx));
                    return { id: row.id, no: row.no, cells: cells };
                });
            }
            if ((s.kind === 'photomark' || s.kind === 'attach') && s.key) out.att[s.key] = (d.att && d.att[s.key]) || [];
        });
        _fieldAttSecs(form).forEach(function (x) { out.att[x.key] = (d.att && d.att[x.key]) || []; });
        return out;
    };

    window._docToAoa = function (formId) {
        var form = _formById(formId), ctx = window._dgCollect(), d = _docData(formId);
        var val = function (key, from) {
            return _hasOwn(formId, key) ? d.fields[key] : _autoOf(ctx, from).v;
        };
        // 📗 [2026-11-19, 사용자 요청 "출력 엑셀 문서는 원본과 동일한 모양으로"] 엑셀 전용 스타일
        //    입히기(`_docBuildStyledSheet`)가 "이 줄이 제목인지·구역띠인지·표머리글인지"를 알아야
        //    색·병합·테두리를 입힐 수 있다. 내용(`rows`)은 그대로 두고 **`rows` 에 안 보이는
        //    꼬리표**(`rows.__kinds`, 배열 인덱스가 아니라 추가 속성이라 `JSON.stringify` 로 보내는
        //    .docx 경로에는 안 실린다 — 숫자 인덱스만 직렬화된다)만 같이 쌓는다. 내용 생성 로직은
        //    **한 벌만**(여기) — 엑셀용과 화면/워드용을 따로 만들면 다음 구역 추가 때 한쪽만 고쳐진다.
        var rows = [], kinds = [], xMerges = [], xHdrCells = [];
        var push = function (row, kind) { rows.push(row); kinds.push(kind || 'kv'); };
        // 표 안 병합·머리글 칸(엑셀 전용 꼬리표) — r 은 rows 기준 절대 줄 번호
        var mergeAt = function (r0, c0, r1, c1) { if (r1 > r0 || c1 > c0) xMerges.push({ s: { r: r0, c: c0 }, e: { r: r1, c: c1 } }); };
        push([form.label], 'title');
        push([(ctx.meta.고객사 || '') + ' ' + (ctx.meta.모델명 || ''), '', '', _t('출력일', 'date') + ': ' + _todayDash()], 'subtitle');
        push([], 'gap');
        var _lastChapX = null;
        _docSectionsOf(form).forEach(function (s) {
            if (s.chapter && s.chapter !== _lastChapX) push([s.chapter], 'sect');   // 🗂 장 제목 줄(화면과 같은 차례)
            _lastChapX = s.chapter || null;
            push([s.title], 'sect');
            if (s.kind === 'history') {
                push([_t('회차', 'Stage'), _t('출고 일자', 'Shipped'), _t('수량', 'Qty'),
                      _t('샘플/시제품 의뢰서', 'Sample request'), _t('제목', 'Title')], 'thead');
                _hist().forEach(function (r) {
                    push([r.stage || '', r.date || '', r.qty || '', r.doc || '', r.docTitle || ''], 'tdata');
                });
            } else if (s.kind === 'check') {
                (window.DOC_CHECK_SHEETS || []).forEach(function (sh) {
                    push([sh.key], 'subsect');
                    push([_t('항목', 'Group'), _t('내역', 'Item'), _t('개발', 'Dev'),
                          _t('시제품', 'Proto'), _t('보증', 'QA'), _t('확인자 의견', 'Comment')], 'thead');
                    // ⚠️ 화면과 **같은 목록**(해상도 연결·내역 수정 포함)을 쓴다 — 두 벌로 두면 갈라진다
                    _sheetItems(sh, formId).forEach(function (it) {
                        var base = 'chk|' + sh.key + '|' + it.id + '|';
                        var on = function (cols) {
                            return cols.filter(function (c) { return d.fields[base + c] === 'O'; }).join(',');
                        };
                        var tkey = base + 'text';
                        push([it.g, _hasOwn(formId, tkey) ? d.fields[tkey] : it.q,
                              on(['점검요청', '해당없음']),
                              on(['합격', '불합격', 'N/A'].map(function (c) { return CHK_PROTO_PRE + c; })).replace(new RegExp(CHK_PROTO_PRE, 'g'), ''),
                              on(['합격', '불합격', 'N/A']),
                              d.fields[base + 'note'] || ''], 'tdata');
                    });
                    push([], 'gap');
                });
            } else if (s.kind === 'resolution') {
                var xports = window.RES_PORTS || [];
                push(['NO', 'RESOLUTION'].concat(xports.map(function (p) { return p.label; })), 'thead');
                (window.resSelectedRows ? window.resSelectedRows() : []).forEach(function (r, i) {
                    push([i + 1, r.label].concat(xports.map(function (p) { return r.ports[p.key] ? 'O' : ''; })), 'tdata');
                });
            } else if (s.kind === 'labelitems') {
                push([_t('라벨규격', 'Size'), _t('라벨품목코드', 'Code'), _t('부착위치', 'Position'), _t('비고', 'Note'),
                      _t('마크', 'Marks'), _t('도안 표시사항', 'Artwork notes')], 'thead');
                (d.labelItems || []).forEach(function (it) {
                    // 📍 도안 위 표시(화면의 번호 목록)·인증마크도 같이 — 불러온 적 없으면 빈칸(강제로 불러오진 않는다)
                    var codeKey = String(it.code || '').trim();
                    var notes = (window._docLabelNotesCache && window._docLabelNotesCache[codeKey]) || [];
                    var marksHere = (window._docLabelMarksCache && window._docLabelMarksCache[codeKey]) || [];
                    push([it.size || '', it.code || '', it.position || '', it.note || '',
                          marksHere.map(function (m) { return m.key; }).join(' / '),
                          notes.map(function (n, ni) { return (ni + 1) + '. ' + _labelMarkShow(codeKey, n); }).join(' / ')], 'tdata');
                });
            } else if (s.kind === 'labelcerts') {
                var lc = d.labelCerts || {};
                push([_t('인증 항목', 'Certifications')], 'subsect');
                push([_t('항목', 'Item'), 'Check', _t('인쇄 적용', 'Printed'), _t('인쇄 구분', 'Print type')], 'thead');
                (lc.certs || []).forEach(function (r) {
                    push([r.name || '', r.check || '', r.print || '', r.printType || ''], 'tdata');
                });
                push([], 'gap');
                push([_t('정격 표시', 'Rating spec')], 'subsect');
                push([_t('항목', 'Item'), _t('규격값', 'Spec'), _t('인쇄 적용', 'Printed')], 'thead');
                (lc.ratings || []).forEach(function (r) {
                    push([r.name || '', r.spec || '', r.print || ''], 'tdata');
                });
            } else if (s.kind === 'attach') {
                var list = (d.att[s.key] || []);
                push([_t('첨부', 'attachments') + ' ' + list.length + _t('건', '')], 'subsect');
                list.forEach(function (a) { push(['', a.orig || a.name], 'tdata'); });
            } else if (s.kind === 'labelref') {
                var lsr2 = window._labelSpecOfRound();
                push([lsr2.round + (lsr2.rev ? ' · ' + lsr2.rev : '')], 'subsect');
                push(['No', _t('라벨규격', 'Size'), _t('라벨품목코드', 'Code'), _t('부착위치', 'Position'), _t('비고', 'Note')], 'thead');
                lsr2.items.forEach(function (it, i) {
                    push([String(i + 1), it.size || '', it.code || '', it.position || '', it.note || ''], 'tdata');
                });
            } else if (s.kind === 'photomark') {
                var pmList3 = (d.att[s.key] || []);
                push([_t('사진', 'Photos') + ' ' + pmList3.length + _t('장', '')], 'subsect');
                pmList3.forEach(function (a) {
                    push(['', a.orig || a.name], 'tdata');
                    (a.marks || []).forEach(function (m, mi) { push(['', '', (mi + 1) + '. ' + m.text], 'tdata'); });
                });
            } else if (s.kind === 'text') {
                push([val(s.key, null) || ''], 'text');
            } else if (s.kind === 'revhist') {
                var rhCols = window.DOC_REVHIST_COLS;
                push(['NO', 'REV'].concat(rhCols.map(function (c) { return c.label; })), 'thead');
                window._docRevisions(form.id).forEach(function (rv, i) {
                    var rf = window._docRevisionFields(form.id, rv) || {};
                    push([String(i + 1), rv].concat(rhCols.map(function (c) { return rf[c.k] || ''; })), 'tdata');
                });
            } else if (s.kind === 'table') {
                window._docTblAoa(form.id, s, function (c) {
                    if (c.fixed !== undefined) return c.fixed;
                    if (c.attach) return ((_docData(form.id).att[c.attach]) || []).map(function (a) { return a.orig || a.name; }).join(', ');
                    if (c.sign) { var sr = window._docSignFind(val(c.sign)); return (sr && sr.p) ? '(' + _t('서명', 'signed') + ')' : ''; }
                    return val(c.key, c.from);
                }).forEach(function (row, ri, all) { push(row, (ri || all.noHead) ? 'tdata' : 'thead'); });
            } else if (s.kind === 'optical') {
                // 🔬 화면과 같은 모양은 따로 '광측정결과' 시트(_docOpticalAoa) — 이 시트엔 안내 한 줄만(열 폭이 다른 구역과 섞이지 않게)
                push([_t('→ 「광측정결과」 시트 (샘플 ', '→ sheet "광측정결과" (') + ((d.opticalLogs || []).length) + _t('개)', ' samples)')], 'text');
            } else if (s.kind === 'milestones') {
                push([_t('구분', 'Stage')].concat((window.DOC_MILESTONES || []).map(function (m) { return m.label; })), 'thead');
                ['plan', 'actual'].forEach(function (k) {
                    push([k === 'plan' ? _t('계획', 'Plan') : _t('실적', 'Actual')]
                        .concat((window.DOC_MILESTONES || []).map(function (m) { return ctx.milestones[k][m.stage] || ''; })), 'tdata');
                });
            } else if (s.kind === 'members') {
                push([_t('구분', 'Role'), _t('성명', 'Name')], 'thead');
                ctx.members.forEach(function (m) { push([m.role, m.name], 'tdata'); });
            } else if (s.kind === 'spec' && s.specGroup) {
                push(['NO', 'TYPE', 'ITEM', 'SPECIFICATION', 'NOTE'], 'thead');
                _specGroupRows(ctx, s).forEach(function (r, i) { push([i + 1, r.showGroup ? r.group : '', r.sub || '', r.value, r.note], 'tdata'); });
            } else if (s.kind === 'spec') {
                push(['NO', 'TYPE', 'Description', 'KTK Note'], 'thead');
                ctx.spec.forEach(function (r, i) { push([i + 1, r.label, r.value, r.note], 'tdata'); });
            } else if (s.kind === 'materials') {
                push([_t('구분', 'Category'), _t('코드', 'PN'), _t('내역', 'Description')], 'thead');
                ctx.materials.forEach(function (m) { push([m.cat, m.pn, m.desc], 'tdata'); });
            } else if (s.kind === 'custom' && typeof s.aoa === 'function') {
                // 🧾 서식이 그린 구역 — 서식이 화면과 같은 줄을 준다(v = 칸 값, c = 계산 값)
                s.aoa({ v: function (k) { var f = _findField(form.id, k); return val(k, f && f.from); },
                        c: function (fr) { return _autoOf(ctx, fr).v; } }).forEach(function (r) { push(r.cells, r.kind || 'tdata'); });
            } else if (s.horiz) {
                // ↔ [2026-12-09] 가로 표 구역 — 화면과 같이 머리글 한 줄 + 값 한 줄
                push((s.fields || []).map(function (f) { return f.label || f.key; }), 'thead');
                push((s.fields || []).map(function (f) { return f.calc ? _autoOf(ctx, f.from).v : val(f.key, f.from); }), 'tdata');
            } else {
                (s.fields || []).forEach(function (f) {
                    push([f.label || f.key, val(f.key, f.from)], f.wide ? 'kv-wide' : 'kv');
                    ((f.att && d.att[f.att]) || []).forEach(function (a) {   // 📎 칸에 딸린 참고 자료 — 파일 이름과 📍 설명
                        push(['', '📎 ' + (a.orig || a.name)], 'kv-wide');
                        (a.marks || []).forEach(function (m, mi) { push(['', '    ' + (mi + 1) + '. ' + m.text], 'kv-wide'); });
                    });
                });
            }
            push([], 'gap');
        });
        rows.__kinds = kinds;
        rows.__merges = xMerges;
        rows.__hdrCells = xHdrCells;
        return rows;
    };

    // ── 📗📊 엑셀만 — 원본 문서처럼 제목띠·구역띠·표머리글·2단 라벨|값 에 색·테두리·병합을
    //    입힌다(.docx·화면은 그대로). 색은 js/42 와 같은 원칙으로 **현재 테마 팔레트**
    //    (`_cpXlsxRole`)에서 가져온다 — 팔레트를 바꾸면 이 엑셀도 같이 바뀐다.
    var _dxRole = function (k, fb) { try { return window._cpXlsxRole(k) || fb; } catch (e) { return fb; } };
    var _dxFill = function (hex) { return { patternType: 'solid', fgColor: { rgb: hex } }; };
    var _dxFont = function (sz, bold, color) { return { name: '맑은 고딕', sz: sz, bold: !!bold, color: { rgb: color || '1F2937' } }; };
    var _dxBorderAll = function (hex) {
        var e = { style: 'thin', color: { rgb: hex } };
        return { top: e, bottom: e, left: e, right: e };
    };

    // 🔬 [2026-12-07 사용자 요청 "엑셀 저장도 화면과 같은 모양"] 광학 측정 이력 전용 시트 내용 — _docBuildStyledSheet 가 그대로 입힌다.
    //    한 시트에 모든 구역을 쌓으면 다른 표 때문에 열 폭이 엉켜서(R 열이 넓어짐) 원본 엑셀처럼 시트를 따로 둔다.
    window._docOpticalAoa = function (formId) {
        var form = _formById(formId); if (!form) return null;
        var d = _docData(formId);
        if (!(form.sections || []).some(function (x) { return x.kind === 'optical'; })) return null;
        var rows = [], kinds = [], xMerges = [], xHdrCells = [], xNotes = {};
        var push = function (row, kind) { rows.push(row); kinds.push(kind || 'kv'); };
        var mergeAt = function (r0, c0, r1, c1) { if (r1 > r0 || c1 > c0) xMerges.push({ s: { r: r0, c: c0 }, e: { r: r1, c: c1 } }); };
        var form_id = formId;
        push(['🔬 ' + _t('광학 측정 이력', 'Optical history') + ' — ' + (window._docState.round || '')], 'title');
                // 🔬 이 문서(=이 회차)의 측정 이력만 — 엑셀 '광측정결과' 시트와 같은 배치(샘플 하나 = X/Y/Lv 세 줄, 왼쪽 값은 첫 줄에)
                var oSpec = window._optSpec ? window._optSpec(form_id) : {};
                var f1000 = function (v) { var n = parseFloat(v); if (isNaN(n)) return ''; return n > 1 ? n : Math.round(n * 10000) / 10; };
                // 📐 [2026-12-07 사용자 요청 "엑셀 저장도 화면과 같은 모양"] 화면 표와 같은 19열:
                //    NO · R G B · Dim · X Y Lv · 등급 · 구분 · Aging(min) · 라벨 · (X/Y·9P) · R G B(원색) · Unif. · Gamut · PQ
                //    샘플 하나 = 4줄: X줄 · Y줄(왼쪽 값은 두 줄 병합) · 비고(R~등급, 두 줄 병합) + 9P 번호 · Lv 9칸.
                //    화면은 9P 를 접어 둘 수 있지만 엑셀은 늘 다 싣는다(값이 빠지면 안 된다).
                // 머리글은 화면처럼 짧게 — 풀이는 엑셀 메모(말풍선, __notes). 워드는 메모가 없어 짧은 이름만.
                push(['NO', 'R', 'G', 'B', 'Dim', 'X', 'Y', 'Lv', _t('등급', 'Grade'), _t('구분', 'Type'), 'Aging\n(min)', _t('라벨', 'Label'), '',
                      'R', 'G', 'B', 'Unif.', 'Gamut', 'PQ'], 'thead');
                xNotes[(rows.length - 1) + ',0'] = _t('샘플 번호 · 자동/수동 작성 · 바코드', 'Sample no. / source / barcode');
                [[1, _t('R LUT — 보정 결과 표 Index 255 줄', 'R LUT (Index 255)')], [2, _t('G LUT — Index 255 줄', 'G LUT (Index 255)')],
                 [3, _t('B LUT — Index 255 줄', 'B LUT (Index 255)')], [4, _t('Dimming — 리포트의 PWM 값', 'Dimming (report PWM)')],
                 [5, _t('색좌표 x ×1000 (0.305 = 305)', 'x ×1000')], [6, _t('색좌표 y ×1000', 'y ×1000')], [7, _t('휘도 cd/m² — Index 255 줄', 'Luminance cd/m²')],
                 [10, _t('Aging 시간(분)', 'Aging time (min)')], [12, _t('X/Y = 원색 좌표 줄 · 9P = 9포인트 휘도 줄', 'X/Y primaries rows · 9P luminance rows')],
                 [13, _t('R 원색 좌표 (위 x · 아래 y)', 'Red primary x / y')], [14, _t('G 원색 좌표 (위 x · 아래 y)', 'Green primary x / y')],
                 [15, _t('B 원색 좌표 (위 x · 아래 y)', 'Blue primary x / y')], [16, _t('Uniformity(균일도) = 9포인트 Lv 최소/최대', 'Uniformity = 9-point Lv min/max')],
                 [17, _t('Color Gamut (%NTSC)', 'Color Gamut (%NTSC)')], [18, _t('LNW PQ Check — 리포트 판정', 'LNW PQ check')]]
                    .forEach(function (n) { xNotes[(rows.length - 1) + ',' + n[0]] = n[1]; });
                var rSpec = rows.length;
                push(['SPEC\n' + _t('Auto calibration 후 값', 'after auto calibration'), '', '', '', '',
                      (oSpec.x ? f1000(oSpec.x) : '') + (oSpec.xTol ? '\n±' + oSpec.xTol : ''),
                      (oSpec.y ? f1000(oSpec.y) : '') + (oSpec.yTol ? '\n±' + oSpec.yTol : ''), oSpec.lv || ''], 'tdata');
                mergeAt(rSpec, 0, rSpec, 4); mergeAt(rSpec, 8, rSpec, 18);
                (d.opticalLogs || []).forEach(function (it, oi) {
                    var uni = window._opticalUniformity ? window._opticalUniformity(it.points) : null;
                    var gam = window._optGamutOf ? window._optGamutOf(it) : null;
                    // 🔬 Customer SPEC 최소 기준과 대조해 PASS/FAIL 을 값 뒤에 붙인다(화면 배지와 같은 판정 — _opticalSpecCheck 한 곳).
                    var uChk = window._opticalSpecCheck ? window._opticalSpecCheck('Uniformity(%)', uni ? uni.pct : null) : null;
                    var gChk = window._opticalSpecCheck ? window._opticalSpecCheck('Color Gamut', gam ? gam.pct : null) : null;
                    var pq = window._optPq ? window._optPq(it) : { txt: '' };
                    var auto = window._optIsAuto ? window._optIsAuto(it) : !it.manual;
                    var P = it.primaries || {};
                    var pts = function (k) { var a = it[k] || []; var o = []; for (var q = 0; q < 9; q++) o.push(a[q] || ''); return o; };
                    var r0 = rows.length;
                    var lvN = parseFloat(it.lv);
                    push(['SPL.' + (oi + 1) + '\n' + (auto ? _t('자동 작성', 'auto') : _t('수동 작성', 'manual')) + (it.barcode ? '\n' + it.barcode : ''),
                          it.lutR || '', it.lutG || '', it.lutB || '', it.dimming || '',
                          f1000(it.x), f1000(it.y), isNaN(lvN) ? (it.lv || '') : Math.round(lvN * 10) / 10,
                          it.grade || '', it.category || '', it.aging || '', it.label || '', 'X',
                          P.Rx || '', P.Gx || '', P.Bx || '',
                          (uni ? uni.pct + '%' : '') + (uChk ? (uChk.pass ? ' (PASS)' : ' (FAIL)') : ''),
                          (gam ? gam.pct + '%' : '') + (gChk ? (gChk.pass ? ' (PASS)' : ' (FAIL)') : ''), pq.txt], 'tdata');
                    push(['', '', '', '', '', '', '', '', '', '', '', '', 'Y', P.Ry || '', P.Gy || '', P.By || '', '', '', ''], 'tdata');
                    push(['', it.remark || '', '', '', '', '', '', '', '', '9P', '1', '2', '3', '4', '5', '6', '7', '8', '9'], 'tdata');
                    push(['', '', '', '', '', '', '', '', '', 'Lv'].concat(pts('points')), 'tdata');
                    mergeAt(r0, 0, r0 + 3, 0);                                                  // NO
                    for (var mc = 1; mc <= 11; mc++) mergeAt(r0, mc, r0 + 1, mc);               // R ~ 라벨
                    for (var mc2 = 16; mc2 <= 18; mc2++) mergeAt(r0, mc2, r0 + 1, mc2);         // Unif. · Gamut · PQ
                    mergeAt(r0 + 2, 1, r0 + 3, 8);                                              // 비고(R~등급)
                    for (var hc = 9; hc <= 18; hc++) xHdrCells.push({ r: r0 + 2, c: hc });     // 9P 번호 줄
                    xHdrCells.push({ r: r0 + 3, c: 9 });
                });
        rows.__kinds = kinds; rows.__merges = xMerges; rows.__hdrCells = xHdrCells; rows.__center = true;
        rows.__notes = xNotes;
        // 9포인트가 얹히는 오른쪽 10열(구분~PQ)은 같은 폭 — 화면과 같은 등간격
        rows.__colW = {}; for (var eqc = 9; eqc <= 18; eqc++) rows.__colW[eqc] = 8;
        return rows;
    };
    window._docBuildStyledSheet = function (formId, rowsIn) {
        var rows = rowsIn || window._docToAoa(formId), kinds = rows.__kinds || [];
        var dark = _dxRole('darkText', '00707D'), tint = _dxRole('bg', 'E0F5F7');
        var head = _dxRole('hoverBg', 'A3D9E0'), line = _dxRole('border', 'CFE3E5');
        var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 1);
        var ws = window.XLSX.utils.aoa_to_sheet(rows);
        var rowsMeta = [], merges = [], colW = [];
        // 여러 열에 걸친 병합 칸(비고·SPEC 라벨)은 열 폭 계산에서 뺀다 — 안 빼면 첫 열이 그 글 길이만큼 넓어진다
        var wideCell = {};
        (rows.__merges || []).forEach(function (m) {
            if (m.e.c > m.s.c) for (var mr = m.s.r; mr <= m.e.r; mr++) for (var mc = m.s.c; mc <= m.e.c; mc++) wideCell[mr + ',' + mc] = m.e.r > m.s.r ? 2 : 1;
        });
        kinds.forEach(function (kind, r) {
            if (kind === 'title' || kind === 'sect' || kind === 'subsect' || kind === 'text') {
                merges.push({ s: { r: r, c: 0 }, e: { r: r, c: Math.max(0, width - 1) } });
            } else if (kind === 'subtitle') {
                merges.push({ s: { r: r, c: 0 }, e: { r: r, c: 1 } });
            }
            var nLines = 1; (rows[r] || []).forEach(function (v) { nLines = Math.max(nLines, String(v == null ? '' : v).split('\n').length); });
            rowsMeta[r] = { hpt: kind === 'title' ? 26 : (kind === 'sect' ? 20 : (kind === 'gap' ? 6 : Math.max(18, nLines * 13 + 4))) };
            for (var c = 0; c < width; c++) {
                var addr = window.XLSX.utils.encode_cell({ r: r, c: c });
                var cell = ws[addr];
                if (!cell) { ws[addr] = cell = { t: 's', v: '' }; }
                var txt = String(cell.v == null ? '' : cell.v);
                var w = 0;   // 여러 줄 칸은 가장 긴 줄 기준
                txt.split('\n').forEach(function (ln) { var lw = 0; for (var ci = 0; ci < ln.length; ci++) lw += /[가-힣ㄱ-ㅎ]/.test(ln.charAt(ci)) ? 2 : 1; w = Math.max(w, lw); });
                if (kind !== 'title' && kind !== 'sect' && kind !== 'subsect' && !wideCell[r + ',' + c]) {
                    colW[c] = Math.min(46, Math.max(colW[c] || 8, w + 2));
                }
                if (kind === 'title') {
                    cell.s = { font: _dxFont(14, true, 'FFFFFF'), fill: _dxFill(dark),
                               alignment: { vertical: 'center', horizontal: 'left', indent: 1 } };
                } else if (kind === 'subtitle') {
                    cell.s = { font: _dxFont(9, false, '495057'), alignment: { vertical: 'center' } };
                } else if (kind === 'sect') {
                    cell.s = { font: _dxFont(11.5, true, 'FFFFFF'), fill: _dxFill(head),
                               alignment: { vertical: 'center', horizontal: 'left', indent: 1 } };
                } else if (kind === 'subsect') {
                    cell.s = { font: _dxFont(10.5, true, dark), fill: _dxFill(tint),
                               alignment: { vertical: 'center', horizontal: 'left', indent: 1 } };
                } else if (kind === 'gap') {
                    cell.s = { border: {} };
                } else if (kind === 'thead') {
                    cell.s = { font: _dxFont(10, true, 'FFFFFF'), fill: _dxFill(dark),
                               alignment: { vertical: 'center', horizontal: 'center', wrapText: true },
                               border: _dxBorderAll(line) };
                } else if (kind === 'tdata') {
                    cell.s = { font: _dxFont(10), fill: _dxFill('FFFFFF'),
                               alignment: { vertical: 'center', wrapText: true }, border: _dxBorderAll(line) };
                    // 화면처럼 가운데 정렬(광측정결과 시트) — 여러 열 병합 칸(비고 등)은 왼쪽 위
                    if (rows.__center) cell.s.alignment = wideCell[r + ',' + c] === 2
                        ? { vertical: 'top', horizontal: 'left', wrapText: true } : { vertical: 'center', horizontal: 'center', wrapText: true };
                } else if (kind === 'text') {
                    cell.s = { font: _dxFont(10), fill: _dxFill('FFFFFF'),
                               alignment: { vertical: 'top', wrapText: true }, border: _dxBorderAll(line) };
                } else {   // kv · kv-wide — 라벨|값 2열
                    var isLabel = (c === 0);
                    cell.s = { font: _dxFont(10, isLabel, isLabel ? dark : '1F2937'),
                               fill: _dxFill(isLabel ? tint : 'FFFFFF'),
                               alignment: { vertical: 'center', wrapText: kind === 'kv-wide' },
                               border: _dxBorderAll(line) };
                }
            }
        });
        // 표 안 병합·머리글 칸(광학 측정 이력처럼 화면과 같은 모양이 필요한 구역이 _docToAoa 에서 실어 보낸다)
        (rows.__merges || []).forEach(function (m) { merges.push(m); });
        (rows.__hdrCells || []).forEach(function (hc) {
            var a = window.XLSX.utils.encode_cell({ r: hc.r, c: hc.c });
            if (ws[a]) ws[a].s = { font: _dxFont(9.5, true, dark), fill: _dxFill(tint),
                                   alignment: { vertical: 'center', horizontal: 'center' }, border: _dxBorderAll(line) };
        });
        ws['!merges'] = merges;
        ws['!rows'] = rowsMeta;
        ws['!cols'] = [];
        for (var c2 = 0; c2 < width; c2++) ws['!cols'].push({ wch: (rows.__colW && rows.__colW[c2]) || colW[c2] || 14 });
        // 머리글 메모(말풍선) — 마우스를 올리면 풀이가 뜬다
        Object.keys(rows.__notes || {}).forEach(function (k) {
            var rc = k.split(','), na = window.XLSX.utils.encode_cell({ r: +rc[0], c: +rc[1] });
            if (!ws[na]) return;
            ws[na].c = [{ a: 'KORTEK PM', t: rows.__notes[k] }];
            ws[na].c.hidden = true;
        });
        return ws;
    };

    // 📘 [2026-11-19] 모델명세서 전용 — 화면 칸 값을 백엔드 `/doc/model-spec-xlsx`(원본 양식
    //    채우기, `_MODEL_SPEC_CELLS`)가 기대하는 이름으로 모아 준다. PART NUMBER/MODEL NAME 은
    //    표지와 "1. Model Description" 블록 **둘 다**에 쓰인다(원본도 같은 값을 두 번 적는다).
    window._docModelSpecFields = function (formId) {
        var ctx = window._dgCollect(), d = _docData(formId);
        // 🔗 [2026-12-04 원본저장 점검] 자동값 출처는 서식 정의(화면과 같은 `from`)가 먼저 — 아래 적힌 출처는 서식에 없는 칸의 폴백
        var fromOf = {};
        ((_formById(formId) || {}).sections || []).forEach(function (s) { (s.fields || []).forEach(function (f) { if (f.key && f.from) fromOf[f.key] = f.from; }); });
        var val = function (key, from) { return _hasOwn(formId, key) ? d.fields[key] : _autoOf(ctx, fromOf[key] || from).v; };
        var sv = function (from) { return _autoOf(ctx, from).v; };
        var pn = val('PART NUMBER', 'meta.제품코드'), mn = val('MODEL NAME', 'meta.모델풀네임');
        var reportDate = val('REPORTING DATE', 'today');
        return {
            partNumber: pn, modelName: mn, docDate: reportDate,
            apv1Name: val('apv1|성명', 'meta.프로젝트담당자'), apv1Date: val('apv1|일자', 'today'),
            apv2Name: val('apv2|성명', 'meta.기구담당자'), apv2Date: val('apv2|일자', 'today'),
            apv3Name: val('apv3|성명'), apv3Date: val('apv3|일자'),
            apv4Name: val('apv4|성명', 'addr:teamLeader'), apv4Date: val('apv4|일자', 'today'),
            // 📜 [2026-12-01] 리비전 이력은 R1·R2… 줄 전부 — 백엔드가 양식 53행 아래 줄(54~64)에 차례로 쓴다
            revRows: window._docRevisions(formId).map(function (rv) {
                var rf = window._docRevisionFields(formId, rv) || {};
                return { rev: rv, date: rf['변경일자'] || '', page: rf['적용 Page'] || '', desc: rf['변경 내용'] || '',
                         eco: rf['ECO #'] || '', who: rf['담당'] || '' };
            }),
            mdModelName: mn, mdRevNo: val('REV. NO', 'revision'),
            mdProductCode: pn, mdReportDate: reportDate,
            mdBuyer: val('BUYER NAME', 'meta.고객사'), mdDrafterHwFw: val('DRAFTER (HW/FW)', 'members:프로젝트담당자/FW담당자/기구담당자'),
            mdDesign: val('DESIGN', 'meta.기구담당자'), mdNote: val('NOTE'),
            // 🔗 [2026-12-01] 전기·광학·OSD 는 Customer SPEC 한 곳에서만(문서에 예전에 적어 둔 값은 안 쓴다 — 화면에 안 보이는 값이 이기면 안 된다)
            elecPower: sv('specVolt'), elecCert: sv('specCert'),
            // 🔗 [2026-12-02] Certification 줄의 NOTE(규격 글) — 양식 AB145 칸. 비면 백엔드가 양식 글을 그대로 둔다
            elecCertNote: (function () {
                var rows = (window.tabData && window.tabData.briefSpec) || [];
                for (var i = 0; i < rows.length; i++) {
                    var r = rows[i] || {};
                    if (String(String(r.sub || '').trim() || r.type || '').replace(/\s+/g, '').toUpperCase() === 'CERTIFICATION')
                        return String(r.note || '').trim();
                }
                return '';
            })(),
            elecEsdAir: sv('specEsdAir'), elecEsdContact: sv('specEsdContact'),
            elecLeakage: sv('specLeakage'), elecHipot: sv('specHipot'),
            optX: sv('specX'), optY: sv('specY'), optTemp: sv('specTemp'), optLv: sv('specLv'),
            optUniformity: sv('specUniformity'), optGamut: sv('specGamut'),
            osdBrightness: sv('specOsdBright'), osdContrast: sv('specOsdContrast'),
            osdColorTemp: sv('specOsdTemp'), osdRgb: sv('specOsdRgb'),
            swAdDate1: val('swAdDate1'), swAdFile1: val('swAdFile1', 'specFw'),
            swTspDate1: val('swTspDate1'), swTspFile1: val('swTspFile1', 'specTouchFw'),
            edidAnalogSum: val('edidAnalogSum', 'edid:RGB:sum'), edidAnalogFile: val('edidAnalogFile', 'edid:RGB:file'), edidAnalogNote: val('edidAnalogNote', 'edid:RGB:note'),
            edidDviSum: val('edidDviSum', 'edid:DVI:sum'), edidDviFile: val('edidDviFile', 'edid:DVI:file'), edidDviNote: val('edidDviNote', 'edid:DVI:note'),
            edidDpSum: val('edidDpSum', 'edid:DP:sum'), edidDpFile: val('edidDpFile', 'edid:DP:file'), edidDpNote: val('edidDpNote', 'edid:DP:note')
        };
    };

    // 🏷 [2026-11-19] 라벨사양서 전용 — 백엔드 `/doc/label-spec-xlsx`(원본 라벨 블록 + 실제
    //    도안 이미지)가 기대하는 모양으로 라벨 목록·인증/정격을 모아 준다.
    // 🖼 [2026-12-02 사용자 요청 "원본저장 엑셀 라벨사양서에도 같은 크기로"] 원본저장 엑셀엔 도안 **원본 파일만**
    //    들어가고 그 위 표시(글상자)·인증마크·박스·QR·바코드·직선은 빠졌다 — 화면 그대로를 그림 한 장으로 만든다.
    //    방법: 화면 밖에 도안 창과 **같은 마커 HTML**(같은 함수)을 그리고, 그림을 전부 dataURL 로 바꾼 뒤
    //    SVG foreignObject 로 캔버스에 찍는다(그리는 규칙을 두 벌 두지 않는다 — 화면을 고치면 엑셀도 따라온다).
    //    글자 크기는 화면처럼 **그림 폭 기준 비율**(_docLabelNotesApplyFont)이라 폭(SNAP_W)을 바꿔도 모양은 같다.
    //    실패하면 null — 백엔드가 예전처럼 원본 파일을 넣는다.
    var _blobToDataUrl = function (b) {
        return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(b); });
    };
    var _urlToDataUrl = async function (u) {
        if (!u || /^data:/.test(u)) return u;
        var r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status);
        return _blobToDataUrl(await r.blob());
    };
    // 📋 [2026-12-11 사용자 요청 "라벨 도안을 복사하면 그림으로 복사되어 다른 곳에 붙여넣기"] 도안 + 표시(📍·글자)를 원본저장 엑셀과
    //    **같은 함수**(_docLabelArtSnapshotPng)로 한 장의 PNG 로 구워 클립보드에 넣는다 — 워드·PPT·메일·메신저에 Ctrl+V.
    //    클립보드 쓰기가 막힌 브라우저(보안 연결 아님·권한 거부)면 같은 그림을 파일로 내려받는다(조용히 실패하지 않게).
    window._docLabelArtCopy = async function (code) {
        code = String(code || '').trim();
        var toast = function (m, k) { try { window.showToast && window.showToast(m, k); } catch (e) { /* 안내 실패 무시 */ } };
        try {
            var url = await window._docLabelArtSnapshotPng(code);
            if (!url) { toast(_t('복사할 도안이 없습니다', 'No artwork to copy'), 'warning'); return false; }
            var blob = await (await fetch(url)).blob();
            if (navigator.clipboard && window.ClipboardItem) {
                try {
                    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                    toast(_t('라벨 도안 ' + code + ' 를 그림으로 복사했습니다 — 붙여넣을 곳에서 Ctrl+V', 'Copied label ' + code + ' as image — paste with Ctrl+V'), 'success');
                    return true;
                } catch (eClip) { /* 아래 내려받기로 */ }
            }
            var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '라벨도안_' + code + '.png';
            document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
            toast(_t('이 브라우저는 그림 복사를 막아서 PNG 파일로 받았습니다', 'Clipboard blocked — saved as PNG instead'), 'info');
            return true;
        } catch (e) {
            toast(_t('그림 복사 실패: ', 'Copy failed: ') + (e && e.message || e), 'error');
            try { window._issueLog && window._issueLog({ kind: 'label-art-copy-fail', code: code, msg: String(e && e.message || e) }); } catch (e2) { /* 기록 실패 무시 */ }
            return false;
        }
    };
    window._docLabelArtSnapshotPng = async function (code) {
        code = String(code || '').trim();
        if (!code) return null;
        var host = null;
        try {
            if (!window._docLabelArtIndex && window._docLabelArtLoad) await window._docLabelArtLoad();
            var artFile = window._docLabelArtIndex && window._docLabelArtIndex[code];
            if (!artFile) return null;
            if (window._docLabelNotesCache[code] === undefined && window._docLabelNotesLoad) await window._docLabelNotesLoad(code);
            var artUrl = await _urlToDataUrl(_docLabelArtSrc(code, artFile));
            var nat = await new Promise(function (res) { var im = new Image(); im.onload = function () { res([im.naturalWidth, im.naturalHeight]); }; im.onerror = function () { res(null); }; im.src = artUrl; });
            if (!nat || !nat[0]) return null;
            var size = window._docLabelSizeCache && window._docLabelSizeCache[code];
            var ratio = (size && size.w && size.h) ? size.h / size.w : nat[1] / nat[0];   // 도안 창에서 늘려 둔 비율 그대로
            var SNAP_W = 800, W = SNAP_W, H = Math.max(1, Math.round(W * ratio));
            host = document.createElement('div');
            host.style.cssText = 'position:fixed; left:-30000px; top:0; width:' + W + 'px; pointer-events:none;';
            var ff = getComputedStyle(document.body).fontFamily;
            // 🎨🎨 [2026-12-03, 사용자 신고 "썸네일 글씨는 갈색으로 보여주네 .. 보색이 아니고"]
            //    `var(--doc-label-mark,#800d00)` 를 쓰는 **CSS**(글자색·테두리 — CB 같은 글자만
            //    배지·박스/QR 테두리·직선)는 이 함수가 `data:image/svg+xml` 로 띄우는 **분리된
            //    문서**(foreignObject) 안에서 렌더링되는데, 그 문서는 메인 페이지의 `:root` 에
            //    달린 변수를 못 본다 — 그래서 변수가 안 풀려 **매번 대체값(#800d00, 갈색)으로
            //    떨어졌다**(캔버스로 직접 칠하는 인증마크·QR·바코드는 직렬화 전에 이미 그려 둬서
            //    괜찮았다). 지금 실제 보색을 이 subtree 의 조상(data-snap-root)에 인라인으로 다시
            //    선언해 두면 그 변수가 **같이 직렬화**되어 분리된 문서 안에서도 그대로 상속된다.
            host.innerHTML = '<div data-snap-root style="position:relative; width:' + W + 'px; height:' + H + 'px; overflow:hidden;'
                + ' background:#fff; font-family:' + _esc(ff).replace(/&quot;/g, "'") + '; text-align:left; color:#000;'
                + ' --doc-label-mark:' + _esc(_docLabelMarkColor()) + ';">'
                + '<img data-snap-img src="' + artUrl + '" style="display:block; width:' + W + 'px; height:' + H + 'px;">'
                + _docLabelNoteMarkersHtml(window._docLabelNotesCache[code] || [], false, code)
                + _docLabelMarkMarkersHtml(window._docLabelMarksCache[code] || [], false, code)
                + _docLabelBoxMarkersHtml(window._docLabelBoxesCache[code] || [], false, code)
                + _docLabelCodeMarkersHtml(window._docLabelCodesCache[code] || [], false, code)
                + '</div>';
            document.body.appendChild(host);
            var root = host.firstChild, img = root.querySelector('[data-snap-img]');
            try { await img.decode(); } catch (eD) { /* 이미 불러왔으면 그냥 간다 */ }
            window._docLabelNotesApplyFont(root, img, code, W);
            window._docLabelLinesApply(root, img, code, false);
            window._docLabelCodesApply(root, code);
            window._docLabelMarksApply(root);
            await new Promise(function (res) { setTimeout(res, 60); });   // QRCode.js·인증마크 캔버스가 채워지는 틈
            // 캔버스 → 그림, 그림 주소 → dataURL(foreignObject 는 바깥 주소를 못 불러온다)
            [].slice.call(root.querySelectorAll('canvas')).forEach(function (cv) {
                var r = cv.getBoundingClientRect(), im = document.createElement('img');
                try { im.src = cv.toDataURL('image/png'); } catch (eC) { return; }
                im.style.cssText = cv.style.cssText + ';width:' + r.width + 'px;height:' + r.height + 'px;';
                if (cv.style.display === 'none') im.style.display = 'none';
                cv.parentNode.replaceChild(im, cv);
            });
            var imgs = [].slice.call(root.querySelectorAll('img'));
            for (var ii = 0; ii < imgs.length; ii++) {
                var su = imgs[ii].getAttribute('src') || '';
                if (su && !/^data:/.test(su)) { try { imgs[ii].setAttribute('src', await _urlToDataUrl(imgs[ii].src)); } catch (eI) { imgs[ii].removeAttribute('src'); } }
            }
            var xhtml = new XMLSerializer().serializeToString(root);
            var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '">'
                + '<foreignObject x="0" y="0" width="' + W + '" height="' + H + '">' + xhtml + '</foreignObject></svg>';
            var svgImg = await new Promise(function (res, rej) {
                var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('svg')); };
                im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
            });
            var cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = H;
            var g = cv2.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(svgImg, 0, 0);
            return cv2.toDataURL('image/png');
        } catch (e) {
            try { console.warn('[label-snap]', code, e); } catch (e2) {}
            return null;
        } finally {
            if (host && host.parentNode) host.parentNode.removeChild(host);
        }
    };
    // 🖼️ [2026-12-03] 표 썸네일이 쓰는 입구 — 한 번에 하나씩만 굽는다('pending' 가드), 끝나면
    //    표를 한 번 더 그려서 평평한 그림으로 바꿔 끼운다. `_docLabelBumpVer`/`_docLabelNotesSave`
    //    가 캐시를 지우면 다음 렌더에서 다시 불린다.
    window._docLabelThumbSnapEnsure = function (code) {
        if (!code || window._docLabelThumbSnapCache[code] !== undefined) return;
        window._docLabelThumbSnapCache[code] = 'pending';
        window._docLabelArtSnapshotPng(code).then(function (dataUrl) {
            window._docLabelThumbSnapCache[code] = dataUrl || null;
            if (window._docRender) window._docRender();
        }).catch(function () {
            window._docLabelThumbSnapCache[code] = null;
            if (window._docRender) window._docRender();
        });
    };
    // 🎨 [2026-12-04, 사용자 신고 "팔렛트 색상 바꾸면 보색으로 안바뀌는데 — 라벨 글씨 로고
    //    바코드...기타"] `--doc-label-mark`(js/21 `_cpApplyLive`) 자체는 팔레트를 바꿀 때마다
    //    바로 갱신되지만, 그걸로 충분한 건 **순수 CSS**(글씨·박스 테두리·표시 손잡이, var() 참조라
    //    자동 재적용)뿐이다. 인증마크(PNG)·QR·바코드는 `_docLabelMarksApply`/`_docLabelCodesApply`
    //    가 **그 순간** 캔버스/SVG 에 색을 구워 넣으므로, 팔레트가 바뀐 뒤에도 다시 불러 그려주지
    //    않으면 옛 색 그대로 남는다 — 부착 위치 핀 미리보기의 구운 썸네일(`_docLabelThumbSnapCache`)
    //    도 구운 그 순간 색으로 고정된다. js/21 이 팔레트를 바꿀 때마다 이 한 곳을 부른다.
    window._docLabelOnPaletteChange = function () {
        if (window._docLabelThumbSnapCache) {
            Object.keys(window._docLabelThumbSnapCache).forEach(function (k) { delete window._docLabelThumbSnapCache[k]; });
        }
        var m = window._docLabelArtModal;
        if (m && m.code) {
            var bodyEl = document.getElementById('doclabelart-body');
            if (bodyEl) {
                if (window._docLabelCodesApply) window._docLabelCodesApply(bodyEl, m.code);
                if (window._docLabelMarksApply) window._docLabelMarksApply(bodyEl);
            }
        }
        // 문서 페이지가 열려 있으면 다시 그려 부착 위치 핀 썸네일도 새 색으로 다시 굽는다
        // (닫혀 있으면 `_docRenderNow` 가 `#doc-page-body` 를 못 찾아 조용히 건너뛴다).
        if (window._docRender) { try { window._docRender(); } catch (e) { /* 무시 */ } }
    };

    // 🗺️ [2026-12-09 사용자 요청 "부착 위치 도면도 원본저장 엑셀에"] 화면에 그려진 부착 위치 도면(도면 + 라벨 핀 +
    //    지시선)을 **보이는 그대로** 그림 한 장으로 굽는다 — 그리는 규칙을 또 짜지 않으려고 화면 DOM 을 복제해
    //    foreignObject 로 찍는다(`_docLabelArtSnapshotPng` 와 같은 방식). 도면이 아직 안 그려진 면(PDF 쪽 대기)은 빠진다.
    //    돌려주는 것: [{ title, img(dataURL) }…] — 백엔드 `/doc/label-spec-xlsx` 의 `attach`.
    window._docLabelAttachSnapshots = async function (formId) {
        var body = document.getElementById('doc-page-body');
        if (!body) return [];
        var scopeLabel = { product: _t('부착 위치 (제품 도면)', 'Attach position (product)'), box: _t('부착 위치 (포장 박스)', 'Attach position (box)') };
        var viewLabel = {};
        DOC_LABEL_ATTACH_VIEWS.forEach(function (v) { viewLabel[v.key] = _t(v.label, v.labelEn); });
        var imgs = [].slice.call(body.querySelectorAll('img[data-attach-img][data-attach-img-id="' + formId + '"]'));
        var out = [];
        for (var i = 0; i < imgs.length; i++) {
            var src = imgs[i], wrap = src.parentNode;
            try {
                try { await src.decode(); } catch (eD) { /* 이미 불러옴 */ }
                if (!src.naturalWidth) continue;   // 못 불러온 도면(NAS 없음·깨짐)은 빈 그림 대신 뺀다
                var rc = wrap.getBoundingClientRect(), W = Math.round(rc.width), H = Math.round(rc.height);
                if (!W || !H) continue;
                var cl = wrap.cloneNode(true);
                cl.style.margin = '0';
                // 편집 단추(✕ 지우기·🎯 지점·크기 손잡이)는 종이에 안 찍는다
                [].slice.call(cl.querySelectorAll('[data-attach-size-handle], [data-attach-mark-resize], a[onclick]')).forEach(function (el) { el.remove(); });
                var ci = [].slice.call(cl.querySelectorAll('img'));
                for (var k = 0; k < ci.length; k++) {
                    var su = ci[k].getAttribute('src') || '';
                    if (su && !/^data:/.test(su)) { try { ci[k].setAttribute('src', await _urlToDataUrl(ci[k].src)); } catch (eI) { ci[k].removeAttribute('src'); } }
                }
                var host = document.createElement('div');
                host.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
                host.style.cssText = 'position:relative; width:' + W + 'px; height:' + H + 'px; background:#fff; font-family:'
                    + getComputedStyle(document.body).fontFamily.replace(/"/g, "'") + ';';
                host.appendChild(cl);
                var S = 2, xhtml = new XMLSerializer().serializeToString(host);
                var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + (W * S) + '" height="' + (H * S) + '" viewBox="0 0 ' + W + ' ' + H + '">'
                    + '<foreignObject x="0" y="0" width="' + W + '" height="' + H + '">' + xhtml + '</foreignObject></svg>';
                var svgImg = await new Promise(function (res, rej) {
                    var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { rej(new Error('svg')); };
                    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
                });
                var cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S;
                var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(svgImg, 0, 0, cv.width, cv.height);
                var sc = src.getAttribute('data-attach-img-scope'), vw = src.getAttribute('data-attach-img-view');
                out.push({ title: (scopeLabel[sc] || sc) + ' — ' + (viewLabel[vw] || vw), img: cv.toDataURL('image/png') });
            } catch (e) {
                try { console.warn('[label-attach-snap]', e); } catch (e2) {}
            }
        }
        return out;
    };
    window._docLabelSpecFields = function (formId) {
        var ctx = window._dgCollect(), d = _docData(formId);
        // 🔗 [2026-12-04 원본저장 점검] 자동값 출처는 **서식 정의(화면과 같은 `from`)** 에서 읽는다 — 여기 따로 적어 둔 출처가
        //    화면과 달라서 REV 는 늘 빈칸(화면은 'revision' = R2), MODEL 은 다른 값('meta.모델풀네임' vs 화면 'label:modelNoCode')이 나갔다.
        var fromOf = {};
        ((_formById(formId) || {}).sections || []).forEach(function (s) { (s.fields || []).forEach(function (f) { if (f.key && f.from) fromOf[f.key] = f.from; }); });
        var val = function (key, from) { return _hasOwn(formId, key) ? d.fields[key] : _autoOf(ctx, fromOf[key] || from).v; };
        var lc = d.labelCerts || {};
        var certs = (lc.certs || []).map(function (r) { return { name: r.name || '', value: r.check || '' }; })
            .concat((lc.ratings || []).map(function (r) { return { name: r.name || '', value: r.spec || '' }; }));
        return {
            fields: {
                buyer: val('BUYER', 'meta.고객사'), model: val('MODEL', 'meta.모델풀네임'),
                itemCode: val('품목코드', 'meta.제품코드'), rev: val('REV'), date: val('작성일자', 'today')
            },
            items: (d.labelItems || []).map(function (it) {
                return { size: it.size || '', code: it.code || '', position: it.position || '' };
            }),
            certs: certs
        };
    };

    window._docExport = async function (how) {
        var st = window._docState, form = _formById(st.formId);
        if (!form) { _toast('⚠️ ' + _t('문서를 고르세요.', 'Pick a document.'), 'error'); return; }
        var ctx = window._dgCollect(), opt = { stage: st.stage };

        if (how === 'pptx') {
            if (!form.builder || !window._dgBuildStageDeck) {
                _toast('⚠️ ' + _t('이 문서는 PPT 출력이 없습니다.', 'No PPT builder.'), 'error'); return;
            }
            // 📊 [2026-11-19, 사용자 요청] DR/DVR 발표자료도 원본 파일을 그대로 양식으로 —
            //    백엔드 `/doc/stage-dr-pptx`가 `templates/DR_발표자료_양식.pptx`에 값만 채운다.
            //    백엔드가 없거나 재시작 전이면(404) 기존 pptxgenjs 조립(`_dgBuildStageDeck`)으로
            //    **조용히 돌아간다**.
            if (form.id === 'stage-dr') {
                var drName = form.nameOf(ctx, opt) + '.pptx';
                var drBlob = null, drWhy = '';
                try {
                    var drRes = await fetch(BACKEND + '/doc/stage-dr-pptx', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ name: drName, fields: window._docStageDrFields(ctx, opt) })
                    });
                    if (drRes.ok) { drBlob = await drRes.blob(); }
                    else { try { drWhy = (await drRes.json()).error || ''; } catch (eJ) { /* HTML 404 */ } }
                } catch (eF) { drWhy = (eF && eF.message) || String(eF); }
                if (drBlob) {
                    var drUrl = URL.createObjectURL(drBlob);
                    var drA = document.createElement('a');
                    drA.href = drUrl; drA.download = drName;
                    document.body.appendChild(drA); drA.click(); drA.remove();
                    setTimeout(function () { URL.revokeObjectURL(drUrl); }, 10000);
                    _toast('📊 ' + drName + ' (' + _t('원본 양식', 'original template') + ')', 'success');
                    return;
                }
                _toast('ℹ️ ' + _t('원본 양식을 못 써서(' + drWhy + ') 새로 조립한 PPT 로 대신 만듭니다.',
                                  'Could not use the original template — falling back to a built-from-scratch deck.'), 'info');
            }
            try {
                var pptx = window._dgBuildStageDeck(ctx, opt);
                await pptx.writeFile({ fileName: form.nameOf(ctx, opt) + '.pptx' });
                _toast('📊 ' + form.label, 'success');
            } catch (e) { _toast('⚠️ ' + (e && e.message || e), 'error'); }
            return;
        }
        // 🗂 [2026-12-01] 'xlsx' = 엑셀 저장(기본 DATA) — 원본 양식을 안 쓴다. 이름에 `_DATA` 를 붙여 원본저장 엑셀과 갈린다.
        //    'original' = 원본저장(원본이 엑셀인 문서) · 'nas' = NAS 올리기 → 아래 원본 양식 채우기를 먼저 시도한다.
        var useTpl = how === 'original' || how === 'nas';
        var name = form.nameOf(ctx, opt).replace(/\.(pptx|xlsx|docx)$/i, '') + (how === 'xlsx' ? '_DATA' : '') + '.xlsx';

        // 📘🏷 [2026-11-19, 사용자 요청 "첨부해준 엑셀 문서랑 똑같이 못 만들어?"] 일부 서식은
        //    **원본 파일을 그대로 양식으로** 쓴다(새로 조립하면 병합·레이아웃이 반드시 달라진다).
        //    백엔드가 `templates/*.xlsx`(고객·제품·담당자 값은 전부 지운 빈 양식)를 열어 값만
        //    채워 돌려준다. 백엔드가 없거나 재시작 전이면(404) 일반 스타일 엑셀로 **조용히
        //    돌아간다**(둘 다 안 되는 건 아니다) — 그래서 이 한 함수가 성공 여부를 돌려준다.
        var _tplFill = async function (endpoint, payload) {
            var blob = null, why = '';
            try {
                var res = await fetch(BACKEND + endpoint, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (res.ok) {
                    blob = await res.blob();
                    // 🖼 사진 칸 — 백엔드가 놓은 수/보낸 수(또는 Pillow 없음)를 알려 준다. 조용히 빠지지 않게.
                    var pn = res.headers.get('X-Doc-Photo-Note') || '';
                    if (/^no-pillow/.test(pn)) _toast('⚠️ ' + _t('이 PC 백엔드에 Pillow 가 없어 사진을 넣지 못했습니다 — 명령창에서 pip install pillow 후 백엔드를 다시 켜 주세요.', 'Photos skipped: install Pillow on the backend.'), 'error');
                    else if (/^\d+\/\d+$/.test(pn) && pn.split('/')[0] !== pn.split('/')[1]) _toast('⚠️ ' + _t('사진 ' + pn + '장만 넣었습니다(일부 그림을 읽지 못함).', 'Placed ' + pn + ' photos.'), 'error');
                }
                else { try { why = (await res.json()).error || ''; } catch (e0) { /* HTML 404 */ } }
            } catch (e1) { why = (e1 && e1.message) || String(e1); }
            if (!blob) return why || _t('백엔드 응답 없음', 'no backend response');
            if (how === 'nas') {
                if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return true; }
                _toast('⏳ ' + _t('NAS 에 올리는 중…', 'Uploading…'), 'info');
                var r = await window._dgUploadBlob(_docFolder(ctx), name, blob);
                if (r.ok) _toast('📁 ' + _docFolder(ctx) + '/' + r.name + ' (' + Math.round((r.size || 0) / 1024) + 'KB)', 'success');
                else if (r.skipped) _toast(_t('올리지 않았습니다.', 'Not uploaded.'), 'info');
                else _toast('⚠️ ' + _t('올리지 못했습니다: ', 'Upload failed: ') + r.error, 'error');
                return true;
            }
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url; a.download = name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
            _toast('📗 ' + name + ' (' + _t('원본 양식', 'original template') + ')', 'success');
            return true;
        };
        if (useTpl && form.id === 'model-spec') {
            var msPay = { name: name, fields: window._docModelSpecFields(form.id) };
            msPay.signs = window._docSignImages(form.id);      // ✍️ 승인란 서명(이름으로 찾은 것만)
            try {
                _toast('⏳ ' + _t('사진 미리보기를 그림으로 만드는 중…', 'Preparing photos…'), 'info');
                var msPh = await window._docPhotoExportPngs(form.id);
                msPay.photos = msPh.photos;
                // 📐 [2026-12-03 사용자 요청] 고객 사양 하단 '고객 도면 · 파일'(같은 모델) — 백엔드가 2D 다음 쪽을 만들어 놓는다
                var cdPh = await window._docPhotoExportPngs('cust-drawing');
                var pgAll = function (ph) { return Object.keys(ph).reduce(function (o, k) { return o.concat(ph[k]); }, []); };   // 더한 쪽까지 차례로
                if (pgAll(cdPh.photos).length) msPay.photos.att_cust_drawing = pgAll(cdPh.photos);
                msPh.want += cdPh.want; msPh.got += cdPh.got;
                // 💡 [2026-12-08 사용자 요청] LED BAR 상세 SPEC 창의 LED 도면(같은 모델) — 고객 도면 다음 쪽
                var lbPh = await window._docPhotoExportPngs('led-bar');
                if (pgAll(lbPh.photos).length) msPay.photos.att_led_bar = pgAll(lbPh.photos);
                msPh.want += lbPh.want; msPh.got += lbPh.got;
                var msErrs = (msPh.errs || []).concat(cdPh.errs || [], lbPh.errs || []);
                if (msErrs.length) console.warn('[원본저장] 빠진 사진', msErrs);
                if (msPh.got < msPh.want) _toast('⚠️ ' + _t('사진 ' + (msPh.want - msPh.got) + '장은 그리지 못해 빠졌습니다', (msPh.want - msPh.got) + ' photo(s) skipped')
                    + (msErrs.length ? ' — ' + msErrs[0] + (msErrs.length > 1 ? ' 외 ' + (msErrs.length - 1) : '') : '.'), 'error');
            } catch (ePh) {
                _toast('⚠️ ' + _t('사진을 만들지 못해 사진 없이 저장합니다: ', 'Saving without photos: ') + ((ePh && ePh.message) || ePh), 'error');
            }
            var msR2 = await _tplFill('/doc/model-spec-xlsx', msPay);
            if (msR2 === true) return;
            _toast('ℹ️ ' + _t('원본 양식을 못 써서(' + msR2 + ') 일반 엑셀로 대신 만듭니다.',
                              'Could not use the original template — falling back to a plain export.'), 'info');
        } else if (useTpl && form.id === 'label-spec') {
            var payload2 = window._docLabelSpecFields(form.id);
            payload2.name = name;
            // 🖼 도안은 화면 그대로(표시·마크 포함) 그림으로 — 못 만들면 그 줄은 비워 두고 백엔드가 원본 파일을 넣는다
            for (var lsi = 0; lsi < payload2.items.length; lsi++) {
                if (payload2.items[lsi].code) payload2.items[lsi].art = await window._docLabelArtSnapshotPng(payload2.items[lsi].code);
            }
            try { payload2.attach = await window._docLabelAttachSnapshots(form.id); } catch (eLa) { payload2.attach = []; }
            var lsR = await _tplFill('/doc/label-spec-xlsx', payload2);
            if (lsR === true) return;
            _toast('ℹ️ ' + _t('원본 양식을 못 써서(' + lsR + ') 일반 엑셀로 대신 만듭니다.',
                              'Could not use the original template — falling back to a plain export.'), 'info');
        }

        if (typeof XLSX === 'undefined') {
            _toast('⚠️ ' + _t('엑셀 라이브러리를 불러오지 못했습니다.', 'XLSX not loaded.'), 'error'); return;
        }
        var wb = XLSX.utils.book_new();
        var ws = window._docBuildStyledSheet(form.id);
        XLSX.utils.book_append_sheet(wb, ws, String(form.label).replace(/[:\\\/?*\[\]]/g, '-').slice(0, 28));   // 🐛 [2026-12-01] 'DR / DVR 발표자료' 의 '/' 는 시트 이름에 못 쓴다 — 엑셀 저장이 오류로 멈췄다
        var optRows = window._docOpticalAoa(form.id);
        if (optRows && (_docData(form.id).opticalLogs || []).length) XLSX.utils.book_append_sheet(wb, window._docBuildStyledSheet(form.id, optRows), '광측정결과');

        if (how !== 'nas') { XLSX.writeFile(wb, name); _toast('📗 ' + name, 'success'); return; }
        if (!window._dgUploadBlob) { _toast('⚠️ ' + _t('업로드 기능을 불러오지 못했습니다.', 'Upload unavailable.'), 'error'); return; }
        var buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        _toast('⏳ ' + _t('NAS 에 올리는 중…', 'Uploading…'), 'info');
        var r = await window._dgUploadBlob(_docFolder(ctx), name, blob);
        if (r.ok) _toast('📁 ' + _docFolder(ctx) + '/' + r.name + ' (' + Math.round((r.size || 0) / 1024) + 'KB)', 'success');
        else if (r.skipped) _toast(_t('올리지 않았습니다.', 'Not uploaded.'), 'info');
        else _toast('⚠️ ' + _t('올리지 못했습니다: ', 'Upload failed: ') + r.error, 'error');
    };

    // 🏷 다른 탭(M.C·BOM·Customer SPEC·JIRA)에서 모델을 바꿔도 **지금 Document 탭이 열려
    //    있으면** 바로 따라간다 — 안 감싸면 탭을 한 번 나갔다 들어와야만(`_docOnTabShown`)
    //    새 모델의 문서가 보인다. js/43 이 Brief SPEC 에 쓰는 것과 같은 감싸기 방식.
    // ⚡ [2026-12-02 시작 측정 18:50] Document 탭이 **안 보일 때도** 프로젝트를 열 때마다(populateTabData)·모델을 바꿀 때마다·
    //    라이브러리/참고 사양서를 다 받을 때마다 문서를 통째로 다시 그렸다 — 앱을 켠 첫 10초에 14번(합 0.76초 + 그때마다
    //    `_dgCollect` 의 collectTabData). 숨은 탭은 아무도 안 보고, 탭에 들어올 땐 `_docOnTabShown` 이 **늘** 다시 그린다
    //    (js/23 switchTab). 그래서 저절로 도는 다시 그리기만 "보일 때만" 으로 — 사람·하네스가 직접 부르는 `_docRender` 는 그대로.
    window._docShown = function () { var t = document.getElementById('tab-document'); return !t || t.classList.contains('active'); };
    //    단 숨은 탭이라도 **프로젝트·모델마다 한 번은** 그려 둔다 — 그 그리기가 양식·부품 라이브러리·참고 사양서 받기를 시작해서,
    //    안 그리면 처음 탭에 들어갈 때 내용이 0.3~2초에 걸쳐 두세 번 바뀌며 채워졌다(저장 막은 브라우저 실측).
    var _docWarmKey = null;
    window._docRenderIfShown = function () {
        if (window._docShown()) return window._docRender();
        var k = String(window.currentDriveFileId || '') + '|' + String(window.mcActiveUnit || '');
        if (_docWarmKey === k) return;
        _docWarmKey = k;
        return window._docRender();
    };
    (function () {
        var orig = window.mcSwitchUnit;
        if (typeof orig !== 'function' || orig.__docWrapped) return;
        var wrapped = function () {
            var r = orig.apply(this, arguments);
            try { if (window._docRender) window._docRenderIfShown(); } catch (e) { /* 문서 탭이 안 열려 있을 수 있다 */ }
            return r;
        };
        wrapped.__docWrapped = true;
        window.mcSwitchUnit = wrapped;
    })();

    window._docOnTabShown = function () {
        window._docSpecExpanded = false;   // 🗂 탭에 들어올 때마다 고객사양 구역은 표준(접힌) 보기로
        try { window._docRender(); } catch (e) { /* 그리기 실패가 탭을 막지 않게 */ }
        // 🗂 탭에 들어오면 이 프로젝트의 문서 폴더들을 만들어 둔다(없으면 NAS 가 텅 비어 보인다).
        //   ⚠️ 기다리지 않는다 — 폴더 만들기가 화면을 붙잡으면 안 된다.
        try { window._docEnsureFolders(); } catch (e) { /* 〃 */ }
    };
    // ⚡ [2026-11-13, 사용자 신고 "처음 프로젝트 파일 로드하면 실시간 반영 안되고 다른 페이지
    //    갔다와야 반영됨"] — 이 탭의 다시 그리기는 `switchTab('document')`(js/23) 한 곳에서만
    //    불렸다. **Document 탭이 이미 열려 있는 채로** 다른 프로젝트를 불러오면(`populateTabData`,
    //    project list/백업복원/새 프로젝트 전부 여길 지난다) `switchTab` 이 다시 안 돌아 탭을
    //    떠났다 와야만(그때 비로소 `switchTab` 이 불려) 새 값이 보였다. 다른 페이지(M.C/BOM
    //    등)들도 `populateTabData` 를 **같은 방식으로 감싸** 자기 탭을 다시 그린다 — 여기도
    //    같은 선례를 따른다.
    (function () {
        var orig = window.populateTabData;
        if (typeof orig !== 'function') return;
        window.populateTabData = function () {
            var r = orig.apply(this, arguments);
            try { window._docRenderIfShown(); } catch (e) { /* 그리기 실패가 데이터 적재를 막지 않게 */ }
            return r;
        };
    })();
    // 🎨 [2026-11-25] 날짜 칸 글자색 — 일요일·공휴일=빨강, 토요일=파랑, 평일=회색(다른 페이지와 같은 규칙, 색은 styles.css/js/21).
    //   날짜 칸은 구역마다(칸·출고 이력·마일스톤…) 여러 곳에서 그려지므로 그리는 코드를 고치지 않고,
    //   페이지 본문이 다시 그려질 때마다(MutationObserver) + 값이 바뀔 때(input/change) 클래스만 다시 단다. 클래스 변경은 childList 가 아니라 루프가 없다.
    var _dateCols = ['date-day-hol', 'date-day-sat', 'date-day-wk'];
    var _colorizeDates = function () {
        var host = document.getElementById('doc-page-body'); if (!host || !window._dateDayCls) return;
        host.querySelectorAll('input[data-doc-date]').forEach(function (inp) {
            var c = window._dateDayCls(inp.value);
            _dateCols.forEach(function (x) { if (x !== c) inp.classList.remove(x); });
            if (c && !inp.classList.contains(c)) inp.classList.add(c);
        });
    };
    window._docColorizeDates = _colorizeDates;
    (function () {
        var host = document.getElementById('doc-page-body'), pend = false;
        var later = function () { if (pend) return; pend = true; requestAnimationFrame(function () { pend = false; try { _colorizeDates(); } catch (e) { /* 색만 */ } }); };
        ['input', 'change'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (e.target && e.target.closest && e.target.closest('#doc-page-body')) later(); }, true); });
        document.addEventListener('change', function (e) {
            var el = e.target;
            if (!el || !el.hasAttribute || !el.hasAttribute('data-doc-date') || !el.closest('#doc-page-body')) return;
            var nv = window._docNormDate(el.value);
            if (nv !== el.value) { el.value = nv; el.dispatchEvent(new Event('input', { bubbles: true })); }
        }, true);
        var hook = function () {
            var h = document.getElementById('doc-page-body'); if (!h || h._dateObs) return;
            h._dateObs = new MutationObserver(later); h._dateObs.observe(h, { childList: true, subtree: true }); later();
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
    })();
    // ── 📐 [2026-12-03 사용자 요청] 고객 사양 맨 아래 '고객 도면 · 파일' ─────────────────────
    //  "제일 하단에 고객 도면 또는 문서 그림 첨부하는 기능 — 모델명세서 기능을 상속" → 모델명세서 사진 칸(photomark)을
    //  **그대로** 쓴다: 끌어다 놓기·Ctrl+V·PDF/오피스 미리보기·쪽 고르기·📍 번호 표시·다른 칸 파일 쓰기.
    //  · 저장은 Document 엔진의 숨은 서식 `cust-drawing`(목록엔 안 보임) — 모델(제품구분자)마다 따로(`_docData`),
    //    바이트는 NAS `DOCUMENT/<프로젝트>/CUSTOMER DRAWING/attach`(`ownFolder`), 문서엔 참조만.
    //  · 화면은 고객 사양 탭 표 아래 상자 `#bs-cust-drawing` — 그 탭이 보일 때 엔진의 다시 그리기(`_docRender`)는
    //    Document 본문 대신 이 상자만 그린다(숨은 Document 를 사진 하나 표시할 때마다 통째로 그리지 않게,
    //    Document 탭에 들어갈 땐 `_docOnTabShown` 이 늘 다시 그린다).
    var CUST_DRAWING_FORM = 'cust-drawing';
    if (!window.DOC_FORMS.some(function (f) { return f.id === CUST_DRAWING_FORM; })) {
        window.DOC_FORMS.push({
            id: CUST_DRAWING_FORM, icon: '📐', label: '고객 도면·파일', folder: 'CUSTOMER DRAWING',
            hidden: true, ownFolder: true,
            sections: [{ title: '고객 도면 · 파일', kind: 'photomark', key: 'att_cust_drawing',
                         hint: _t('고객 도면·파일(그림·PDF·오피스)을 끌어다 놓거나 Ctrl+V 로 붙여 주세요. 그림을 누르면 번호 표시(📍)를 추가할 수 있습니다.',
                                  'Drop or paste customer drawings / document images. Click an image to add a numbered mark.') }]
        });
    }
    var _bsTabActive = function () { var t = document.getElementById('tab-briefspec'); return !!(t && t.classList.contains('active')); };
    var _bscdBox = function () {
        var box = document.getElementById('bs-cust-drawing');
        if (box) return box;
        // ⚠️ 표 스크롤 상자 **안**, 표 바로 아래에 둔다 — 바깥(구역 상자)은 높이가 고정·overflow:hidden 이라
        //    거기 두면 표 영역이 0px 로 짓눌렸다(실측). 표를 끝까지 내리면 나오는 '제일 하단' 이다.
        var scroller = document.getElementById('briefspec-table-scroll');
        if (!scroller) return null;
        box = document.createElement('div');
        box.id = 'bs-cust-drawing';
        scroller.appendChild(box);
        return box;
    };
    window._bsCustDrawingRender = function () {
        var box = _bscdBox();
        if (!box) return;
        var n = _pmBoxCount(CUST_DRAWING_FORM);
        var unit = window.mcActiveUnit || '';
        box.innerHTML = '<div class="bs-cd-head">📐 ' + _esc(_t('고객 도면 · 파일', 'Customer drawings · files'))
            + (unit ? ' <span class="bs-cd-sub">— ' + _esc(unit) + '</span>' : '')
            + (n ? ' <span class="bs-cd-sub">(' + n + ')</span>' : '') + '</div>'
            + _pmBoxHtml(CUST_DRAWING_FORM);
        [].slice.call(box.querySelectorAll('[data-doc-att]')).forEach(function (zone) {
            zone.addEventListener('dragover', function (ev) { ev.preventDefault(); ev.stopPropagation(); zone.style.background = '#eef7ff'; });
            zone.addEventListener('dragleave', function () { zone.style.background = ''; });
            zone.addEventListener('drop', function (ev) {
                ev.preventDefault(); ev.stopPropagation(); zone.style.background = '';
                window._docAttachAdd(CUST_DRAWING_FORM, zone.getAttribute('data-doc-att'), ev.dataTransfer.files);
            });
        });
    };
    (function () {
        var orig = window._docRender;
        window._docRender = function () {
            if (_bsTabActive() && !window._docShown()) {
                try { window._bsCustDrawingRender(); } catch (e) { console.warn('[cust-drawing] 그리기 실패', e); }
                return;
            }
            if (_sumTabActive() && !window._docShown()) {
                try { window._renderProductImageSlots(); } catch (e) { console.warn('[prod-photo] 그리기 실패', e); }
                return;
            }
            return orig.apply(this, arguments);
        };
        var later = function () { if (_bsTabActive()) { try { window._bsCustDrawingRender(); } catch (e) { /* 그림 상자만 */ } } };
        ['switchTab', 'mcSwitchUnit', 'populateTabData'].forEach(function (nm) {
            var o = window[nm];
            if (typeof o !== 'function') return;
            window[nm] = function () { var r = o.apply(this, arguments); later(); return r; };
        });
        // 📋 Ctrl+V — 고객 사양 탭이 보일 때, 입력칸에 글자를 붙이는 중이 아니면 이 상자로
        document.addEventListener('paste', function (ev) {
            if (!_bsTabActive()) return;
            var files = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(ev, 'drawing') : [];
            if (!files.length) return;
            var zone = _pmBoxPasteZone('#bs-cust-drawing');
            if (!zone) return;
            ev.preventDefault(); ev.stopPropagation();
            window._docAttachAdd(CUST_DRAWING_FORM, zone.getAttribute('data-doc-att'), files);
        });
    })();
    // ── 📷 [2026-12-11 사용자 요청] Summary 맨 아래 '제품 사진' = Document 첨부 칸 상속 ─────────────────────
    //  "SUMMARY 맨 하단에 제품 사진 넣는 곳은 문서 페이지의 첨부 기능 상속해줘" → 고객 도면 상자와 같은 사진 칸(photomark):
    //  끌어다 놓기·Ctrl+V·PDF/오피스 미리보기·쪽 고르기·자르기·📍 표시·다른 칸 파일 쓰기.
    //  · 저장은 숨은 서식 `prod-photo`(목록엔 안 보임) — **프로젝트에 하나**(`perProject`, 모델 따라 안 갈림).
    //    바이트는 예전 그대로 NAS `SUMMARY/<프로젝트>/PHOTOS`(`attFolder`) — 옛 사진이 그 자리에 있다.
    //  · ⚠️ `tabData.productImages` 는 **거울로 남긴다** — 주간보고 PPT(js/20)·엑셀(js/04k·42)·AI 문답 그림(js/101)이
    //    그걸 읽는다. 그릴 때마다 첨부 중 그림만 그 모양({data,w,h,nasFolder,nasName})으로 다시 만든다.
    //  · 옛 사진(NAS 에 있는 것)은 처음 볼 때 첨부로 옮긴다 — 한 번 옮긴 파일은 `_absorbed` 에 적어, 사람이 지운 뒤
    //    거울에 남은 옛 값이 되살리지 않게 한다. 옛 base64(프로젝트 파일 안) 사진은 js/22i `_prodImgMigrateLegacy`
    //    가 NAS 로 옮긴 뒤에 같은 길로 들어온다(그 전엔 거울에만 남아 PPT 에는 계속 나간다).
    var PROD_PHOTO_FORM = 'prod-photo';
    if (!window.DOC_FORMS.some(function (f) { return f.id === PROD_PHOTO_FORM; })) {
        window.DOC_FORMS.push({
            id: PROD_PHOTO_FORM, icon: '📷', label: '제품 사진', folder: 'PHOTOS', hidden: true, perProject: true,
            attFolder: function () { return window._prodImgFolder ? window._prodImgFolder() : null; },
            sections: [{ title: '제품 사진', kind: 'photomark', key: 'att_prod_photo',
                         hint: _t('제품 사진·파일(그림·PDF·오피스)을 끌어다 놓거나 Ctrl+V 로 붙여 주세요. 그림을 누르면 번호 표시(📍)를 추가할 수 있습니다.',
                                  'Drop or paste product photos / files. Click an image to add a numbered mark.') }]
        });
    }
    var _sumTabActive = function () { var t = document.getElementById('tab-summary'); return !!(t && t.classList.contains('active')); };
    var _ppIsImg = function (a) { return /^image\//.test(a.type || '') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(a.name || ''); };
    var _ppKey = function (folder, name) { return String(folder || '') + '|' + String(name || ''); };
    var _ppMeasure = function (a) {
        Object.defineProperty(a, '_measuring', { value: true, enumerable: false, configurable: true });   // 저장에 안 실린다
        var img = new Image();
        img.onload = function () {
            if (!img.naturalWidth) return;
            a.w = img.naturalWidth; a.h = img.naturalHeight;
            (window.tabData.productImages || []).forEach(function (e) {
                if (e && e.nasFolder === a.folder && e.nasName === a.name) { e.w = a.w; e.h = a.h; }
            });
            _markDirty();
        };
        img.src = _attUrl(a);
    };
    /** 옛 productImages(NAS 참조) → 첨부로 한 번 옮기고, 첨부 → productImages 거울을 다시 만든다. 바뀌었으면 true */
    window._prodPhotoSync = function () {
        window.tabData = window.tabData || {};
        var old = (window.tabData.productImages || []).filter(Boolean);
        var d = _docData(PROD_PHOTO_FORM);
        var c = _docContainer(PROD_PHOTO_FORM);
        var sec = _formById(PROD_PHOTO_FORM).sections[0];
        var list = d.att[sec.key] = d.att[sec.key] || [];
        c._absorbed = c._absorbed || [];
        // 더한 쪽(2쪽~)의 사진도 거울(PPT·엑셀)에 같은 순서로 들어간다
        var allOf = function () { return _docSectionsOf(_formById(PROD_PHOTO_FORM)).reduce(function (o, s) { return o.concat(d.att[s.key] || []); }, []); };
        var all = allOf();
        var changed = false;
        old.forEach(function (e) {
            if (!e || typeof e !== 'object' || !e.nasFolder || !e.nasName) return;
            var k = _ppKey(e.nasFolder, e.nasName);
            if (c._absorbed.indexOf(k) >= 0) return;
            c._absorbed.push(k);
            changed = true;
            if (all.some(function (a) { return _ppKey(a.folder, a.name) === k; })) return;
            var ext = (String(e.nasName).match(/\.([a-z0-9]+)$/i) || [])[1] || '';
            list.push({ name: e.nasName, orig: String(e.nasName).replace(/^\d{10,}_/, ''), size: 0,
                        type: ext ? 'image/' + ext.toLowerCase().replace('jpg', 'jpeg') : '', at: new Date().toISOString(),
                        folder: e.nasFolder, w: e.w || 0, h: e.h || 0 });
        });
        // 거울 — 아직 NAS 로 못 옮긴 옛 base64 + 첨부 중 그림
        var prevBy = {};
        old.forEach(function (e) { if (e && e.nasFolder) prevBy[_ppKey(e.nasFolder, e.nasName)] = e; });
        var mirror = [];
        allOf().forEach(function (a) {
            if (!_ppIsImg(a)) return;
            // 거울에 실은 순간 '옮긴 것' 으로 적는다 — 올리자마자 지우거나 쪽째 뺀 사진이 거울의 옛 값으로 되살아나지 않게
            var ak = _ppKey(a.folder, a.name);
            if (a.folder && c._absorbed.indexOf(ak) < 0) c._absorbed.push(ak);
            if (mirror.some(function (e) { return _ppKey(e.nasFolder, e.nasName) === ak; })) return;   // 같은 파일을 두 쪽에서 쓰면 한 번만
            var pv = prevBy[_ppKey(a.folder, a.name)] || {};
            if (!a.w && pv.w) { a.w = pv.w; a.h = pv.h; }
            if (!a.w && !a._measuring) _ppMeasure(a);   // PPT 가 비율을 쓴다(js/20) — 새로 올린 사진은 한 번 잰다
            mirror.push({ data: _attUrl(a), w: a.w || 0, h: a.h || 0, nasFolder: a.folder, nasName: a.name });
        });
        old.forEach(function (e) { if (e && !e.nasFolder) mirror.push(e); });
        var sig = function (arr) { return arr.map(function (e) { return (e.nasFolder || '') + '|' + (e.nasName || (e.data || '').length); }).join(','); };
        if (sig(mirror) !== sig(old)) { window.tabData.productImages = mirror; }
        if (changed) _markDirty();
        return changed;
    };
    window._renderProductImageSlots = function () {
        var list = document.getElementById('prod-img-list');
        if (!list) return;
        try { window._prodPhotoSync(); } catch (e) { console.warn('[prod-photo] 옮기기 실패', e); }
        list.innerHTML = '<div id="sum-prod-att">' + _pmBoxHtml(PROD_PHOTO_FORM) + '</div>';
        [].slice.call(list.querySelectorAll('[data-doc-att]')).forEach(function (zone) {
            zone.addEventListener('dragover', function (ev) { ev.preventDefault(); ev.stopPropagation(); zone.style.background = '#eef7ff'; });
            zone.addEventListener('dragleave', function () { zone.style.background = ''; });
            zone.addEventListener('drop', function (ev) {
                ev.preventDefault(); ev.stopPropagation(); zone.style.background = '';
                window._docAttachAdd(PROD_PHOTO_FORM, zone.getAttribute('data-doc-att'), ev.dataTransfer.files);
            });
        });
        // 🔍 [2026-12-11 사용자 요청 "Summary 제품 사진도 크게 보기"] 그냥 누르면(표시 추가·자르기 중이 아닐 때)
        //    PARTS 와 같은 크게 보기 창(js/22e `_openImageLightbox`) — 지금 보이는 그림 전부(PDF 는 그려 둔 쪽)를 ‹ › 로 넘긴다.
        //    ⚠️ 판단은 **캡처 단계**(그림의 onclick 보다 먼저)에서 — 표시 추가 onclick 이 먼저 돌면 '찍는 중' 표시를 지워
        //       같은 클릭에 크게 보기까지 열렸다(실측).
        var _ppLb = function () { return !window._docPhotoMarkPlacing && !window._docPhotoCropState; };
        [].slice.call(list.querySelectorAll('[data-pm-size] > img')).forEach(function (img) {
            if (_ppLb()) { img.style.cursor = 'zoom-in'; img.title = _t('누르면 크게 보기', 'Click to zoom in'); }
        });
        if (!list._ppZoomBound) {
            list._ppZoomBound = true;
            list.addEventListener('click', function (ev) {
                var img = ev.target && ev.target.closest && ev.target.closest('[data-pm-size] > img');
                if (!img || !_ppLb() || !window._openImageLightbox) return;
                var all = [].slice.call(list.querySelectorAll('[data-pm-size] > img'));
                var shots = all.map(function (im) { return { data: im.src }; });
                window._openImageLightbox(shots, Math.max(0, all.indexOf(img)), _t('제품 사진', 'Product Photo'));
            }, true);
        }
        // 옛 base64 사진이 남아 있으면 NAS 로 옮긴다(js/22i) — 옮긴 뒤 이 함수를 다시 불러 첨부로 들어온다
        if (window._prodImgMigrateLegacy) setTimeout(function () { window._prodImgMigrateLegacy(); }, 3000);
    };
    // 📋 Ctrl+V — Summary 탭이 보이고 입력칸에 글자를 붙이는 중이 아니면 제품 사진으로
    document.addEventListener('paste', function (ev) {
        if (!_sumTabActive()) return;
        var t = ev.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        var files = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(ev, 'product') : [];
        if (!files.length) return;
        var zone = _pmBoxPasteZone('#sum-prod-att');
        if (!zone) return;
        ev.preventDefault(); ev.stopPropagation();
        window._docAttachAdd(PROD_PHOTO_FORM, zone.getAttribute('data-doc-att'), files);
    });
    // ── 💡 [2026-12-08 사용자 요청] LED BAR 상세 SPEC 창 ─────────────────────────────────────────────
    //  "LED BAR 상세 SPEC 을 적을 수 있는 모달 + LED 도면 저장 + LED String 전압·전류 행에 여는 버튼".
    //  · 표는 사람이 적는 칸(노랑 — LED 수량·String 수·PKG 전류·전압)과 계산 칸(Bar 당/String 내 PKG 수량·Total 전류·
    //    Total 전압·소비전력)으로 나뉜다. 계산: String 내 PKG = LED ÷ String · Total 전류 = String × PKG 전류 ·
    //    Total 전압 = String 내 PKG × PKG 전압 · 소비전력 = Total 전류 × Total 전압(AI 0회).
    //  · 저장은 모델(제품구분자)마다 `tabData.ledBarSpecByUnit[모델].rows` · 도면은 고객 도면과 같은 사진 칸(photomark)을
    //    숨은 서식 `led-bar` 로 — 바이트는 NAS `DOCUMENT/<프로젝트>/LED BAR/attach`, 📍 표시·PDF 미리보기 그대로.
    //  · 여는 버튼은 고객 사양 표에서 줄 이름이 `LED_BAR_SPEC_ROWS`(데이터)인 줄에 단다.
    var LED_BAR_FORM = 'led-bar';
    window.LED_BAR_SPEC_ROWS = window.LED_BAR_SPEC_ROWS || ['LED String Current', 'LED String Voltage'];
    if (!window.DOC_FORMS.some(function (f) { return f.id === LED_BAR_FORM; })) {
        window.DOC_FORMS.push({
            id: LED_BAR_FORM, icon: '💡', label: 'LED BAR 도면', folder: 'LED BAR', hidden: true, ownFolder: true,
            sections: [{ title: 'LED 도면', kind: 'photomark', key: 'att_led_bar',
                         hint: _t('LED BAR 도면(그림·PDF·오피스)을 끌어다 놓거나 Ctrl+V 로 붙여 주세요. 그림을 누르면 번호 표시(📍)를 추가할 수 있습니다.',
                                  'Drop or paste LED bar drawings. Click an image to add a numbered mark.') }]
        });
    }
    // 열 — in: 사람이 적는 칸(key 면 노랑), calc: 계산 칸
    window.LED_BAR_COLS = window.LED_BAR_COLS || [
        { k: 'name', ko: '구분', en: 'LED', inp: 'text', w: 74 },
        { k: 'led', ko: 'LED\n수량', en: 'LED\nqty', inp: 'num', key: true },
        { k: 'bar', ko: 'Bar\n수량', en: 'Bar\nqty', inp: 'num' },
        { k: 'perBar', ko: 'Bar 당\nPKG 수량', en: 'PKG\nper bar', calc: true },
        { k: 'str', ko: 'String\n수', en: 'String\nqty', inp: 'num', key: true },
        { k: 'perStr', ko: 'String 내\nPKG 수량', en: 'PKG\nper string', calc: true },
        { k: 'i', ko: 'PKG\n전류(A)', en: 'PKG\ncurrent(A)', inp: 'num', key: true },
        { k: 'v', ko: 'PKG\n전압(V)', en: 'PKG\nvoltage(V)', inp: 'num', key: true },
        { k: 'ti', ko: 'Total\n전류(A)', en: 'Total\ncurrent(A)', calc: true },
        { k: 'tv', ko: 'Total\n전압(V)', en: 'Total\nvoltage(V)', calc: true },
        { k: 'w', ko: '소비전력\n(W)', en: 'Power\n(W)', calc: true },
        { k: 'note', ko: '비고', en: 'Note', inp: 'text', w: 120 }
    ];
    var _ledNum = function (v) {
        var m = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
        return m ? parseFloat(m[0]) : NaN;
    };
    var _ledFmt = function (x) {
        if (!isFinite(x)) return '';
        return String(Math.round(x * 10000) / 10000);
    };
    /** 한 줄 계산 — { perBar, perStr, ti, tv, w, uneven:{perBar,perStr} } (못 셈 = NaN) */
    window._ledBarCalc = function (r) {
        var led = _ledNum(r.led), bar = _ledNum(r.bar), str = _ledNum(r.str), i = _ledNum(r.i), v = _ledNum(r.v);
        var o = { uneven: {} };
        o.perBar = bar > 0 ? led / bar : NaN;
        o.perStr = str > 0 ? led / str : NaN;
        o.ti = str * i;
        o.tv = o.perStr * v;
        o.w = o.ti * o.tv;
        o.uneven.perBar = isFinite(o.perBar) && Math.abs(o.perBar - Math.round(o.perBar)) > 1e-9;
        o.uneven.perStr = isFinite(o.perStr) && Math.abs(o.perStr - Math.round(o.perStr)) > 1e-9;
        return o;
    };
    var _ledUnit = function () { return window.mcActiveUnit || '_'; };
    var _ledStore = function () {
        window.tabData = window.tabData || {};
        var td = window.tabData;
        td.ledBarSpecByUnit = td.ledBarSpecByUnit || {};
        var u = _ledUnit();
        td.ledBarSpecByUnit[u] = td.ledBarSpecByUnit[u] || { rows: [] };
        if (!Array.isArray(td.ledBarSpecByUnit[u].rows)) td.ledBarSpecByUnit[u].rows = [];
        return td.ledBarSpecByUnit[u];
    };
    /** 읽기만(없으면 만들지 않는다 — 그리기만 해도 저장이 커지지 않게) */
    window._ledBarRows = function (unit) {
        var td = window.tabData || {}, by = td.ledBarSpecByUnit || {};
        var st = by[unit || _ledUnit()];
        return (st && Array.isArray(st.rows)) ? st.rows : [];
    };
    var _ledDirty = function () { if (typeof window._markNonGanttDirty === 'function') window._markNonGanttDirty(); };
    var _ledOpen = function () { var ov = document.getElementById('ledbar-overlay'); return !!(ov && ov.style.display !== 'none'); };

    var _ledEnsureCss = function () {
        if (document.getElementById('ledbar-css')) return;
        var st = document.createElement('style');
        st.id = 'ledbar-css';
        st.textContent = '#ledbar-tbl { border-collapse:collapse; width:100%; font-size:12.5px; }'
            + '#ledbar-tbl th { background:var(--ui-head-tint, #e0f5f7); color:var(--ui-accent, #00707d); font-weight:600; padding:6px 4px;'
            + ' border:1px solid var(--ui-cell-line, #cfd8e3); text-align:center; white-space:pre-line; line-height:1.25; }'
            + '#ledbar-tbl td { border:1px solid var(--ui-cell-line, #cfd8e3); padding:0; text-align:center; height:30px; }'
            + '#ledbar-tbl td.ledbar-no { width:34px; color:#888; font-size:11.5px; cursor:pointer; }'
            + '#ledbar-tbl td.ledbar-no:hover { background:var(--ui-zebra, #f3f6f8); }'
            + '#ledbar-tbl td input { width:100%; box-sizing:border-box; border:0; background:transparent; text-align:center;'
            + ' font:inherit; color:#333; padding:6px 4px; outline-offset:-2px; }'
            + '#ledbar-tbl td.ledbar-key { background:#fff3bf; }'
            + '#ledbar-tbl td.ledbar-calc { background:#f8f9fa; color:#333; padding:6px 6px; text-align:right; }'
            + '#ledbar-tbl td.ledbar-calc.ledbar-warn { color:#d9480f; font-weight:600; }'
            + '#ledbar-tbl td.ledbar-txt input { text-align:left; }'
            + '#ledbar-tbl tfoot td { background:var(--ui-zebra, #f3f6f8); font-weight:600; padding:6px; }'
            + '#ledbar-draw .bs-cd-tbl { width:100%; border-collapse:collapse; }'
            // 값 칸 오른쪽 끝, 튀지 않는 글자 버튼(2026-12-08 사용자 요청 — 칩 말고 TXT, TYPE 칸 글자를 가리지 않게)
            + '.bs-ledbar-btn { position:absolute; right:6px; top:0; bottom:0; margin:auto 0; height:18px; padding:0 2px; border:0; background:none;'
            + ' color:#888; font-size:11px; line-height:18px; cursor:pointer; z-index:2; white-space:nowrap; }'
            + '.bs-ledbar-btn:hover { color:var(--ui-accent, #00707d); text-decoration:underline; }'
            + '.bs-ledbar-btn.bs-ledbar-has { color:var(--ui-accent, #00707d); }'
            + 'td.bs-ledbar-td { position:relative; }'
            + 'td.bs-ledbar-td input[data-field="modelA"] { padding-right:64px !important; padding-left:64px !important; box-sizing:border-box; }';
        document.head.appendChild(st);
    };

    var _ledRowHtml = function (r, i) {
        var c = window._ledBarCalc(r);
        var h = '<tr data-led-i="' + i + '"><td class="ledbar-no" data-led-no="' + i + '" title="' + _esc(_t('눌러서 행 이동·추가·삭제', 'Click to move / add / delete row')) + '">' + (i + 1) + '</td>';
        window.LED_BAR_COLS.forEach(function (col) {
            if (col.calc) {
                h += '<td class="ledbar-calc' + (c.uneven[col.k] ? ' ledbar-warn' : '') + '" data-led-calc="' + col.k + '"'
                    + (c.uneven[col.k] ? ' title="' + _esc(_t('나누어떨어지지 않습니다 — 수량을 확인해 주세요', 'Not evenly divisible — check the quantities')) + '"' : '')
                    + '>' + _esc(_ledFmt(c[col.k])) + '</td>';
            } else {
                h += '<td class="' + (col.key ? 'ledbar-key' : '') + (col.inp === 'text' ? ' ledbar-txt' : '') + '"'
                    + (col.w ? ' style="width:' + col.w + 'px;"' : '') + '><input data-led-k="' + col.k + '" value="' + _esc(r[col.k] == null ? '' : r[col.k]) + '"'
                    + (col.inp === 'num' ? ' inputmode="decimal"' : '') + '></td>';
            }
        });
        return h + '</tr>';
    };
    var _ledFootHtml = function (rows) {
        if (rows.length < 2) return '';
        var sumW = 0, sumI = 0, any = false;
        rows.forEach(function (r) { var c = window._ledBarCalc(r); if (isFinite(c.w)) { sumW += c.w; any = true; } if (isFinite(c.ti)) sumI += c.ti; });
        if (!any) return '';
        var span = window.LED_BAR_COLS.length + 1;
        return '<tfoot><tr><td colspan="' + span + '" style="text-align:right;">'
            + _esc(_t('합계 — Total 전류 ', 'Total — current ')) + _esc(_ledFmt(sumI)) + ' A · '
            + _esc(_t('소비전력 ', 'power ')) + _esc(_ledFmt(sumW)) + ' W</td></tr></tfoot>';
    };
    var _ledTableRender = function () {
        var wrap = document.getElementById('ledbar-tblwrap');
        if (!wrap) return;
        var rows = window._ledBarRows();
        var view = rows.length ? rows : [{}];   // 빈 줄 하나는 보여만 준다(적으면 그때 저장)
        var h = '<table id="ledbar-tbl"><thead><tr><th>No.</th>';
        window.LED_BAR_COLS.forEach(function (col) { h += '<th>' + _esc(_t(col.ko, col.en || col.ko)) + '</th>'; });
        h += '</tr></thead><tbody>' + view.map(_ledRowHtml).join('') + '</tbody>' + _ledFootHtml(rows) + '</table>'
            + '<div style="font-size:11px; color:#888; margin-top:6px;">'
            + _esc(_t('노란 칸을 적으면 나머지는 계산됩니다 — String 내 PKG = LED ÷ String · Total 전류 = String × PKG 전류 · Total 전압 = String 내 PKG × PKG 전압 · 소비전력 = Total 전류 × Total 전압',
                      'Fill the yellow cells; the rest is calculated.')) + '</div>';
        wrap.innerHTML = h;
    };
    var _ledDrawRender = function () {
        var box = document.getElementById('ledbar-draw');
        if (!box) return;
        var n = _pmBoxCount(LED_BAR_FORM);
        box.innerHTML = '<div style="font-weight:600; color:var(--ui-accent, #00707d); margin:14px 0 6px;">📐 '
            + _esc(_t('LED 도면', 'LED drawings')) + (n ? ' <span style="color:#888; font-weight:normal;">(' + n + ')</span>' : '') + '</div>'
            + _pmBoxHtml(LED_BAR_FORM);
        [].slice.call(box.querySelectorAll('[data-doc-att]')).forEach(function (zone) {
            zone.addEventListener('dragover', function (ev) { ev.preventDefault(); ev.stopPropagation(); zone.style.background = '#eef7ff'; });
            zone.addEventListener('dragleave', function () { zone.style.background = ''; });
            zone.addEventListener('drop', function (ev) {
                ev.preventDefault(); ev.stopPropagation(); zone.style.background = '';
                window._docAttachAdd(LED_BAR_FORM, zone.getAttribute('data-doc-att'), ev.dataTransfer.files);
            });
        });
    };
    var _ledTitle = function () {
        var el = document.getElementById('ledbar-title');
        var u = window.mcActiveUnit || '';
        if (el) el.textContent = '💡 ' + _t('LED BAR 상세 SPEC', 'LED BAR detail spec') + (u ? ' — ' + u : '');
    };
    window.ledBarSpecOpen = function () {
        _ledEnsureCss();
        var ov = document.getElementById('ledbar-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'ledbar-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9600; pointer-events:none; background:none;';
            ov.innerHTML = '<div id="ledbar-box" style="pointer-events:all; position:fixed; left:50%; top:6%;'
                + ' transform:translateX(-50%); width:min(1100px,95vw); max-height:88vh; display:flex; flex-direction:column;'
                + ' background:#fff; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
                + '<div id="ledbar-head" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
                + ' padding:13px 18px; font-weight:bold; font-size:13px; cursor:grab;"><span id="ledbar-title"></span>'
                + '<button onclick="window.ledBarSpecClose()" title="' + _esc(_t('닫기', 'Close')) + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
                + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
                + '<div id="ledbar-body" style="flex:1; min-height:0; overflow:auto; padding:14px 18px;">'
                + '<div id="ledbar-tblwrap"></div><div id="ledbar-draw"></div></div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) { try { window._makeDraggable('ledbar-box', 'ledbar-head'); } catch (e) { /* 〃 */ } }
            if (window._bindClickToFront) { try { window._bindClickToFront('ledbar-overlay'); } catch (e) { /* 〃 */ } }
            var tw = ov.querySelector('#ledbar-tblwrap');
            tw.addEventListener('input', function (e) {
                var inp = e.target.closest && e.target.closest('input[data-led-k]');
                if (!inp) return;
                var tr = inp.closest('tr[data-led-i]');
                var i = +tr.getAttribute('data-led-i');
                var st = _ledStore();
                while (st.rows.length <= i) st.rows.push({});
                st.rows[i][inp.getAttribute('data-led-k')] = inp.value;
                _ledDirty();
                var c = window._ledBarCalc(st.rows[i]);
                [].slice.call(tr.querySelectorAll('[data-led-calc]')).forEach(function (td) {
                    var k = td.getAttribute('data-led-calc');
                    td.textContent = _ledFmt(c[k]);
                    td.classList.toggle('ledbar-warn', !!c.uneven[k]);
                });
                var tbl = document.getElementById('ledbar-tbl'), ft = tbl && tbl.querySelector('tfoot');
                var nh = _ledFootHtml(st.rows);
                if (ft) ft.outerHTML = nh || ''; else if (nh && tbl) tbl.insertAdjacentHTML('beforeend', nh);
                if (window._bsPaintStdDots) window._bsPaintStdDots();
            });
            tw.addEventListener('click', function (e) {
                var no = e.target.closest && e.target.closest('td[data-led-no]');
                if (!no || !window._rowOpsOpen) return;
                var cellAt = function (i) { return document.querySelector('#ledbar-tbl td[data-led-no="' + i + '"]'); };
                var opsFor = function (i0) {
                    var cur = i0;
                    var run = function (fn) { var st = _ledStore(); if (!st.rows.length) st.rows.push({}); var n = fn(st.rows); _ledDirty(); _ledTableRender(); return n == null ? null : cellAt(n); };
                    return {
                        up: function () { return run(function (r) { if (cur <= 0) return cur; var t = r[cur]; r[cur] = r[cur - 1]; r[cur - 1] = t; cur--; return cur; }); },
                        down: function () { return run(function (r) { if (cur >= r.length - 1) return cur; var t = r[cur]; r[cur] = r[cur + 1]; r[cur + 1] = t; cur++; return cur; }); },
                        add: function () { return run(function (r) { r.splice(cur + 1, 0, {}); cur++; return cur; }); },
                        del: function () { return run(function (r) { r.splice(cur, 1); return null; }); }
                    };
                };
                window._rowOpsOpen(no, opsFor(+no.getAttribute('data-led-no')));
            });
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) { try { window.bringModalToFront('ledbar-overlay'); } catch (e) { /* 〃 */ } }
        _ledTitle(); _ledTableRender(); _ledDrawRender();
    };
    window.ledBarSpecClose = function () {
        var ov = document.getElementById('ledbar-overlay');
        if (ov) ov.style.display = 'none';
        if (window._rowOpsClose) { try { window._rowOpsClose(); } catch (e) { /* 〃 */ } }
    };
    if (window.PAGE_PARK_MODALS && window.PAGE_PARK_MODALS.indexOf('ledbar-overlay') < 0) window.PAGE_PARK_MODALS.push('ledbar-overlay');
    (function () {
        var orig = window._docRender;
        window._docRender = function () {
            if (_ledOpen()) { try { _ledDrawRender(); } catch (e) { console.warn('[led-bar] 도면 그리기 실패', e); } }
            return orig.apply(this, arguments);
        };
        var later = function () { if (_ledOpen()) { try { _ledTitle(); _ledTableRender(); _ledDrawRender(); } catch (e) { /* 창만 */ } } };
        ['mcSwitchUnit', 'populateTabData'].forEach(function (nm) {
            var o = window[nm];
            if (typeof o !== 'function') return;
            window[nm] = function () { var r = o.apply(this, arguments); later(); return r; };
        });
        // 📋 Ctrl+V — 창이 열려 있으면 그림은 LED 도면으로(고객 도면 상자보다 먼저 받는다, 글자 붙여넣기는 그대로)
        document.addEventListener('paste', function (ev) {
            if (!_ledOpen()) return;
            var files = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(ev, 'led') : [];
            if (!files.length) return;
            var zone = _pmBoxPasteZone('#ledbar-draw');
            if (!zone) return;
            ev.preventDefault(); ev.stopPropagation();
            window._docAttachAdd(LED_BAR_FORM, zone.getAttribute('data-doc-att'), files);
        }, true);
        // 🔘 고객 사양 표 — LED String 전류·전압 줄에 '상세 SPEC' 버튼(점 칠하기 뒤에 같이 단다)
        var normL = function (x) { return String(x || '').replace(/\s+/g, '').toUpperCase(); };
        var paint = function () {
            var tb = document.getElementById('briefspec-body');
            if (!tb) return;
            _ledEnsureCss();
            var want = (window.LED_BAR_SPEC_ROWS || []).map(normL);
            var rows = window._ledBarRows(), sumW = 0, any = false;
            rows.forEach(function (r) { var c = window._ledBarCalc(r); if (isFinite(c.w)) { sumW += c.w; any = true; } });
            Array.prototype.forEach.call(tb.rows, function (tr) {
                var ti = tr.querySelector('input[data-field="type"]');
                if (!ti) return;
                var si = tr.querySelector('input[data-field="sub"]');
                var lab = normL((si && String(si.value || '').trim()) || ti.value);
                // 버튼 자리 = 값 칸(옛 자리 TYPE 칸에 남은 버튼은 치운다)
                var oldTd = (si || ti).closest('td'), oldBtn = oldTd && oldTd.querySelector('.bs-ledbar-btn');
                if (oldBtn) { oldBtn.remove(); oldTd.classList.remove('bs-ledbar-td'); }
                var vi = tr.querySelector('input[data-field="modelA"]');
                if (!vi) return;
                var td = vi.closest('td');
                var btn = td.querySelector('.bs-ledbar-btn');
                if (want.indexOf(lab) < 0) { if (btn) { btn.remove(); td.classList.remove('bs-ledbar-td'); } return; }
                td.classList.add('bs-ledbar-td');
                if (!btn) {
                    btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'bs-ledbar-btn';
                    btn.textContent = _t('상세 SPEC', 'Detail');
                    td.appendChild(btn);
                }
                btn.classList.toggle('bs-ledbar-has', rows.length > 0);
                btn.title = _t('LED BAR 상세 SPEC · 도면 열기', 'Open LED BAR detail spec · drawings')
                    + (any ? _t(' — 소비전력 ', ' — power ') + _ledFmt(sumW) + ' W' : '');
            });
        };
        var o = window._bsPaintStdDots;
        if (typeof o === 'function') window._bsPaintStdDots = function () { var r = o.apply(this, arguments); try { paint(); } catch (e) { /* 버튼만 */ } return r; };
        document.addEventListener('click', function (e) {
            var b = e.target && e.target.closest && e.target.closest('#briefspec-body .bs-ledbar-btn');
            if (!b) return;
            e.preventDefault(); e.stopPropagation();
            window.ledBarSpecOpen();
        }, true);
        setTimeout(paint, 0);
    })();
    var boot = function () {
        if (!document.getElementById('doc-page-body')) return;
        try { window._docRenderIfShown(); } catch (e) { /* 〃 */ }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
