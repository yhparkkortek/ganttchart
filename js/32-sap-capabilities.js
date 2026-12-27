/* ════════════════════════════════════════════════════════════════════
   Phase 11 — SAP 기능 카탈로그 (2026-09-21)
   설계: docs/qa-router-and-sap-learning.md

   "지금 이 앱이 SAP로 할 수 있는 일"의 기계가 읽는 단일 원본(source of truth).
   쓰임새
   1) 질문 라우터(33번)가 SAP 여부를 판정할 때의 어휘집
   2) "아직 지원하지 않는 SAP 요청"에 대한 안내(지원 목록/가장 비슷한 기능)
   3) 학습 적립(31번)이 새 요청이 기존 기능의 변형인지 신규 후보인지 판정할 때의 비교 대상
   기능을 새로 구현하면 여기에 항목을 추가한다 — 그러면 이후 비슷한 요청은 "구현됨 이후 재요청"으로 추적된다.
   kw는 "그 기능만의 구체적인 단어"만 넣을 것(조회/자재/문서 같은 일반어는 프로젝트 질문과 섞여 오분류를 만든다).
   verified: live(실환경 검증) | partial(일부만) | unverified(구현만, 실환경 미검증)
   ════════════════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    // 📜 [2026-09-22 신규] 문서 별칭 사전(데이터) — 사람이 "문서 타입 코드" 대신 부르는 이름.
    //    "119531 승인원 조회해서 저장해줘"가 "문서/파일" 단어·P01 코드가 없어서 SAP 로컬 명령에 안 걸리고
    //    AI로 새던 문제(할당량만 소모). js/04h의 문서 열기/목록/배치/모호성 판정이 전부 이 목록을 읽는다
    //    — 새 별칭(예: "성적서"→Q11)이 확인되면 코드가 아니라 여기에 한 줄 추가.
    //    docType: 이 별칭이 가리키는 SAP 문서 타입(승인원=P01, docs/sap-lookup.md 패턴 다운로드 절에서 확인).
    window.SAP_DOC_ALIASES = window.SAP_DOC_ALIASES || [
        { word: '승인원', docType: 'P01' }
    ];

    // 📥 [2026-11-09 사용자 요청 "문서 번호가 아니라 문서 이름으로도 동작하게"]
    //    위 별칭은 "사람이 코드 대신 쓰는 말" 이고, **문서 종류의 정식 이름**(아래
    //    `SAP_DOC_TYPES` 의 label — '수입검사 기준서', '기구도' …)은 이미 데이터로 있다.
    //    그 이름으로도 문서를 집을 수 있게 **라벨을 별칭으로 재사용**한다 — 이름 목록을
    //    두 번 적지 않는다(두 벌이 되면 한쪽만 늘어나 조용히 어긋난다).
    //    ⚠️ 같은 이름이 미사용(inactive) 코드와 겹친다('원자재 승인 결과서' = C04(미사용)
    //    /P01, '회로도' = D02(미사용)/P08) → **사용 중인 코드가 이긴다**.
    //    ⚠️ 긴 이름부터 본다('제품 규격서' 가 '규격서' 보다 먼저 맞아야 한다).
    //    ⚠️ 두 글자 이하 라벨은 쓰지 않는다(아무 문장에나 걸린다).
    window.SAP_DOC_NAME_MIN_LEN = window.SAP_DOC_NAME_MIN_LEN || 3;
    window._sapDocNameAliases = function () {
        if (window._sapDocNameAliasCache) return window._sapDocNameAliasCache;
        var flat = function (s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); };
        var types = (window.SAP_DOC_TYPES || []).slice();
        // 사용 중(inactive 아님) 먼저, 그 다음 라벨 긴 것 먼저
        types.sort(function (a, b) {
            var ia = a.inactive ? 1 : 0, ib = b.inactive ? 1 : 0;
            if (ia !== ib) return ia - ib;
            return String(b.label || '').length - String(a.label || '').length;
        });
        var out = [], seen = {};
        types.forEach(function (t) {
            var lbl = String(t.label || '').trim();
            if (!t.code || lbl.length < window.SAP_DOC_NAME_MIN_LEN) return;
            var k = flat(lbl);
            if (!k || seen[k]) return;         // 같은 이름은 먼저 온(= 사용 중) 코드가 이긴다
            seen[k] = 1;
            out.push({ word: lbl, flat: k, docType: t.code, fromLabel: true });
        });
        window._sapDocNameAliasCache = out;
        return out;
    };

    // 🎙️ [2026-11-09 실사용 제보] `"*LABEL*로 조회된 아이템 …` 처럼 **따옴표·조사가 붙은 채**
    //    패턴 토큰이 SAP 으로 나갔다 — SAP 은 0건을 주고, 그 0건이 검색도움말 라벨이 하나도
    //    없는 화면이 되어 `"자재" 열을 찾지 못했습니다 — 헤더: []` 로 보고됐다(사람은 ALV
    //    레이아웃을 의심하게 된다). 패턴에서 떼어낼 군더더기는 **데이터**로 둔다.
    window.SAP_PATTERN_TRIM = window.SAP_PATTERN_TRIM || {
        // 앞뒤에서 떼는 기호(따옴표·괄호·문장부호)
        chars: '"\'\u201c\u201d\u2018\u2019`()[]{}<>,.!?:;·…',
        // 끝에 붙는 한국어 조사 — 떼고 나서도 `*` 가 남을 때만 뗀다
        suffixes: ['으로', '로서', '로', '에서', '에게', '에', '의', '와', '과', '이랑', '랑',
                   '까지', '부터', '처럼', '이면', '라면', '은', '는', '이', '가', '을', '를']
    };
    /** 와일드카드 패턴 토큰에서 따옴표·조사 같은 군더더기를 떼어낸다(결정론, AI 없음). */
    window._sapCleanWildcardPattern = function (tok) {
        var t = String(tok || '').trim();
        var cfg = window.SAP_PATTERN_TRIM;
        var isTrim = function (ch) { return cfg.chars.indexOf(ch) !== -1; };
        for (var guard = 0; guard < 8; guard++) {
            var before = t;
            while (t.length && isTrim(t[0])) t = t.slice(1);
            while (t.length && isTrim(t[t.length - 1])) t = t.slice(0, -1);
            for (var i = 0; i < cfg.suffixes.length; i++) {
                var s = cfg.suffixes[i];
                if (t.length > s.length && t.slice(-s.length) === s) {
                    var cut = t.slice(0, -s.length);
                    // 떼고 나서도 패턴다워야 한다 — 아니면 그건 조사가 아니라 패턴의 일부다
                    if (cut.indexOf('*') !== -1 && cut.length >= 2) { t = cut; break; }
                }
            }
            if (t === before) break;
        }
        return t;
    };

    // ⏱ [2026-11-09] 문서 일괄 다운로드의 **클라이언트 쪽 상한**(ms) — 건수에 비례.
    //    백엔드 예산(`SAP_DOC_BATCH_LIMITS`, kortek_backend.py)보다 넉넉해야 한다.
    //    안 그러면 백엔드가 "몇 건까지 받았다"를 돌려주려는 순간 프런트가 먼저 끊는다.
    window.SAP_DOC_BATCH_CLIENT = window.SAP_DOC_BATCH_CLIENT || {
        baseMs: 180000, eachMs: 28000, capMs: 3900000, pollMs: 2000
    };

    // 🎙️ [2026-11-04 신규, 사용자 요청] SAP 와일드카드 패턴("*KT*55*LNW*")은 음성으로 "별표"를
    //    매번 말하기 어렵다 — 이 단어들을 토큰 사이에서 말하면 "*"로 바꿔 이어붙인다
    //    (js/04h `_ganttQaNormalizeSapWildcard`). "별표"는 기호 이름 그대로라 가장 직관적이고,
    //    "엔드"는 사용자가 처음 제안한 말. "그리고"/"점"은 평소 문장에도 자연스럽게 섞여 나오는
    //    흔한 말이라 오탐 위험이 커서 일부러 뺐다 — 새 구분자 말이 필요하면 여기 한 줄만 추가.
    window.SAP_WILDCARD_SEPARATORS = window.SAP_WILDCARD_SEPARATORS || ['별표', '엔드'];

    // 📋 [2026-09-29 신규] 회사 SAP DMS 문서 종류 목록 (데이터) — 사용자가 제공한 화면 기준.
    //    inactive: true = "(미사용)" 항목. 새 종류가 추가/변경되면 코드가 아니라 이 목록만 갱신.
    //    — 트리거 인식(_sapHasDocCode), 드롭다운(_ganttQaShowDocTypeDropdown) 모두 이 목록 사용.
    window.SAP_DOC_TYPES = window.SAP_DOC_TYPES || [
        { code: 'C01', label: '부품포 (BOM)',         inactive: true  },
        { code: 'C02', label: '유체적 BOM',           inactive: true  },
        { code: 'C03', label: '거래선 스펙',           inactive: true  },
        { code: 'C04', label: '원자재 승인 결과서',     inactive: true  },
        { code: 'C05', label: '신뢰성 시험 의뢰서',     inactive: true  },
        { code: 'C06', label: '신뢰성 시험 결과서',     inactive: true  },
        { code: 'C07', label: '서비스 매뉴얼',         inactive: true  },
        { code: 'C08', label: '동작 매뉴얼',           inactive: true  },
        { code: 'C09', label: '제품 규격서',           inactive: true  },
        { code: 'C10', label: '규격 인증 요청서',       inactive: true  },
        { code: 'C11', label: '규격 인증 체크리스트',   inactive: true  },
        { code: 'C12', label: '규격 인증 완료 자료',    inactive: true  },
        { code: 'C13', label: '고객 요구사항 정리 자료', inactive: true  },
        { code: 'C14', label: '로크메락 스펙(제품)',    inactive: true  },
        { code: 'C15', label: 'CE Report',            inactive: true  },
        { code: 'C16', label: 'RM Template',          inactive: true  },
        { code: 'C17', label: 'ECR',                  inactive: true  },
        { code: 'C18', label: 'ECO',                  inactive: true  },
        { code: 'D02', label: '회로도',               inactive: true  },
        { code: 'D03', label: 'PCB Gerber Data',      inactive: true  },
        { code: 'D04', label: 'PCB JOB Data',         inactive: true  },
        { code: 'D05', label: '기구도',               inactive: true  },
        { code: 'D06', label: '조립도',               inactive: true  },
        { code: 'E01', label: 'SOP',                  inactive: false },
        { code: 'E02', label: 'JIG',                  inactive: false },
        { code: 'M01', label: '업재등록관리',           inactive: false },
        { code: 'P01', label: '원자재 승인 결과서',     inactive: false },
        { code: 'P02', label: '서비스 매뉴얼',         inactive: false },
        { code: 'P03', label: '동작 매뉴얼',           inactive: false },
        { code: 'P04', label: '제품 규격서',           inactive: false },
        { code: 'P05', label: '규격 인증 완료 자료',    inactive: false },
        { code: 'P06', label: '제품 로크메락 스펙',     inactive: false },
        { code: 'P07', label: 'ECO',                  inactive: false },
        { code: 'P08', label: '회로도',               inactive: false },
        { code: 'P09', label: 'PCB Gerber Data',      inactive: false },
        { code: 'P10', label: '기구도',               inactive: false },
        { code: 'P11', label: '최종 F/W',             inactive: false },
        { code: 'P12', label: '최종 EDID',            inactive: false },
        { code: 'P13', label: 'SOP',                  inactive: false },
        { code: 'Q11', label: '수입검사 기준서',        inactive: false },
        { code: 'Q12', label: '출하검사 기준서',        inactive: false },
        { code: 'S01', label: 'S/W, F/W 소스코드',    inactive: true  },
        { code: 'S02', label: 'S/W 라이브러리',        inactive: true  },
        { code: 'S03', label: 'S/W, F/W 요구상세스펙', inactive: true  },
        { code: 'S04', label: 'S/W, F/W 테스트문서',  inactive: true  },
        { code: 'S05', label: '양산 F/W',             inactive: true  },
        { code: 'S06', label: 'EDID',                 inactive: true  }
    ];

    // 🗂 [2026-09-28 신규, 사용자 지정] MB21의 사내 정식 업무는 **"계정대체청구"**다 — 프로젝트
    //    코드 조회는 그 화면을 빌려 쓰는 부수 용도일 뿐이고, 본 용도는 개발용 자재를 청구/반납해
    //    계정을 대체하는 것. 사람이 부르는 이름이 여러 개라 **코드가 아니라 이 표(데이터)**로 둔다 —
    //    새 표현이 나오면 여기 한 줄만 추가하면 로컬 명령/라우터가 같이 따라온다.
    //    ⚠️ 이동유형은 사내 설정값이라 표준 SAP 관례로 추측하면 틀린다(261을 넣었다가 SAP이
    //    "261에 대한 예약이 불가능합니다"로 거절한 실사례 — docs/sap-lookup.md 참고).
    //    [2026-10-02] title은 MB21 신규품목 화면(521)의 KM07R-BTEXT가 실제로 보여주는 문구로 맞췄다.
    //    defaultLgort = 그 이동유형의 기본 저장위치(951 원자재 청구=1000 자재창고 / 907 반납=5000).
    //    사용자가 자재 보관함에서 바꿀 수 있고(datalist), 비워 두면 이 값이 적용된다.
    window.SAP_MB21_MOVEMENT_TYPES = window.SAP_MB21_MOVEMENT_TYPES || [
        { bwart: '951', title: '연구개발 출고', titleEn: 'R&D goods issue', defaultLgort: '1000',
          kw: ['계정대체청구서', '계정대체', '자재청구서', '자재청구', '자재출고'] },
        { bwart: '907', title: '개발 입고처리', titleEn: 'Dev goods receipt', defaultLgort: '5000',
          kw: ['자재입고', '자재반납', '반납입고'] }
    ];

    // 🚚 [2026-10-02 사용자 제공] MB21 이동유형 전체 목록(데이터) — 보관함 드롭다운이 이걸 그대로 쓴다.
    //    '- 취소' 쌍은 되돌리기용이라 같이 담아 두되, 기본 선택은 자재청구=951 / 자재입고=907.
    //    새 유형이 생기면 코드가 아니라 여기에 한 줄만 추가할 것.
    window.SAP_MOVEMENT_TYPES = window.SAP_MOVEMENT_TYPES || [
        { code: '311', label: '저장 위치 간 고객 재고 원 스텝 이전 전기' },
        { code: '312', label: '이전전기: 저장위치 (한단계 절차) - 취소' },
        { code: '901', label: '무상 입고' },
        { code: '902', label: '무상 입고 - 취소' },
        { code: '905', label: '기타(고객사급,위탁)입고:보류재고' },
        { code: '906', label: '기타(고객사급,위탁)입고:보류재고 - 취소' },
        { code: '907', label: '연구개발 자재 반납 입고' },
        { code: '908', label: '연구개발자재반납입고 - 취소' },
        { code: '909', label: '해체후 입고' },
        { code: '910', label: '해체후 입고 - 취소' },
        { code: '911', label: 'RMA 재고이전' },
        { code: '912', label: 'RMA 재고이전 - 취소' },
        { code: '913', label: '이전전기: RMA 현물보상 - 취소' },
        { code: '914', label: '이전전기: RMA 현물보상 (가용재고->보류재고)' },
        { code: '915', label: '이전전기: RMA 현물보상 부적합 (보류재고->가용재고)' },
        { code: '916', label: '이전전기: RMA 현물보상 부적합 - 취소' },
        { code: '917', label: '장기재고 검사 의뢰' },
        { code: '918', label: '장기재고 검사 의뢰-취소' },
        { code: '919', label: '소모자재 반납 입고' },
        { code: '920', label: '소모자재 반납 입고 - 취소' },
        { code: '924', label: '고객사급품 반품' },
        { code: '925', label: '고객사급품 반품 - 취소' },
        { code: '931', label: '유상사급 출고 : 납품' },
        { code: '932', label: 'RE 유상사급 출고 : 납품' },
        { code: '933', label: 'A/S 출고(국내) : 납품' },
        { code: '934', label: 'RE A/S 출고(국내) : 납품' },
        { code: '935', label: 'A/S 출고(해외) : 납품' },
        { code: '936', label: 'RE A/S 출고(해외) : 납품' },
        { code: '937', label: '견본품 출고 : 납품' },
        { code: '938', label: 'RE 견본품 출고 : 납품' },
        { code: '939', label: '전시회 출고' },
        { code: '940', label: '전시회 출고 - 취소' },
        { code: '941', label: '연구개발 출고 : 납품' },
        { code: '942', label: 'RE 연구개발 출고 : 납품' },
        { code: '943', label: '제품수리출고(해외) : 납품' },
        { code: '944', label: 'RE 제품수리출고(해외) : 납품' },
        { code: '951', label: '연구개발 출고' },
        { code: '952', label: '연구개발출고 - 취소' },
        { code: '953', label: '소모자재출고(제조)' },
        { code: '954', label: '소모자재출고 (제조) - 취소' },
        { code: '955', label: '소모자재출고 (판관)' },
        { code: '956', label: '소모자재 출고 (판관) - 취소' },
        { code: '957', label: '소모자재 출고 (개발)' },
        { code: '958', label: '소모자재 출고 (개발) - 취소' },
        { code: '959', label: '자재 폐기 출고' },
        { code: '960', label: '자재 폐기 출고 - 취소' },
        { code: '961', label: '창고에서 오더에 대한 소비' },
        { code: '962', label: '창고에서 오더에 대한 소비 - 취소' },
        { code: '963', label: '소모품비_치공구 출고 (제조)' },
        { code: '964', label: '소모품비_치공구 출고 (제조) - 취소' },
        { code: '965', label: '창고에서 자산에 대한 소비' },
        { code: '966', label: '창고에서 자산에 대한 소비 - 취소' },
        { code: '967', label: '시험검사 출고' },
        { code: '968', label: '시험검사 출고 - 취소' },
        { code: '969', label: 'A/S 출고(국내)' },
        { code: '970', label: 'A/S 출고(국내) - 취소' },
        { code: '971', label: 'A/S 출고(해외)' },
        { code: '972', label: 'A/S 출고(해외) - 취소' },
        { code: '973', label: '비정상 손실' },
        { code: '974', label: '비정상 손실 - 취소' },
        { code: '975', label: '생산소모품(벌크자재) 출고' },
        { code: '976', label: '생산소모품(벌크자재) 출고 - 취소' },
        { code: '977', label: '제품수리출고' },
        { code: '978', label: '제품수리출고 - 취소' },
        { code: '979', label: 'A/S 출고반품(국내)' },
        { code: '980', label: 'A/S 출고반품(국내) - 취소' },
        { code: '981', label: 'A/S 출고반품(해외)' },
        { code: '982', label: 'A/S 출고반품(해외) - 취소' },
        { code: '983', label: '자재 매각 출고' },
        { code: '984', label: '자재 매각 출고 - 취소' },
        { code: '985', label: '견본비 출고 반품' },
        { code: '986', label: '견본비 출고 반품 - 취소' },
        { code: '987', label: '광고선전 제품 출고' },
        { code: '988', label: '광고선전 제품 출고 - 취소' },
        { code: '989', label: 'A/S 출고(해외) : VMI' },
        { code: '990', label: 'RE A/S 출고(해외) : VMI' },
        { code: '991', label: '견본비 출고 : VMI' },
        { code: '992', label: 'RE 견본비 출고 : VMI' },
        { code: '993', label: '유상사급 출고반품 : 납품' },
        { code: '994', label: 'RE 유상사급 출고반품 : 납품' },
        { code: '995', label: '기부금 출고' },
        { code: '996', label: 'RE 기부금 출고' },
        { code: '997', label: '기부금 출고 반품' },
        { code: '998', label: 'RE 기부금 출고 반품' },
    ];

    // 🏢 [2026-10-02] 코스트센터(조직) 카탈로그 — 보관함 드롭다운.
    //    ⚠️ 지금은 실화면으로 확인된 1건뿐이다(ZMM019/MB21 덤프의 1008E030 = 개발3팀(판)).
    //       나머지 개발1~10팀 코드는 **추측하지 않는다** — 확인되는 대로 여기에 한 줄씩 추가.
    //       목록에 없으면 보관함에서 직접 입력할 수 있다.
    //    [2026-10-02 사용자 제공] 사내 코스트센터 전체에서 **[미사용]·DUMMY·중복을 걸러낸 69건**.
    //    (제공 목록 144행 중 75행이 [미사용]/DUMMY/중복이었다 — 쓰면 안 되는 값이라 뺐다)
    //    이름순 정렬. 목록에 없으면 보관함에서 직접 입력할 수 있다.
    window.SAP_COST_CENTERS = window.SAP_COST_CENTERS || [
        { code: '10090000', label: 'G.O 본부(제)' },
        { code: '10097014', label: 'GAME-공통' },
        { code: '99000101', label: 'GAME-제조가공비' },
        { code: '10096000', label: 'GML팀(제)' },
        { code: '10096010', label: 'GML팀-관리(제)' },
        { code: '10096020', label: 'GML팀-자재/출하(제)' },
        { code: '1008E000', label: 'Gaming 개발부문(판)' },
        { code: '10901000', label: 'KORTEK-VINA(판)' },
        { code: '99000202', label: 'MEDICAL-제조가공비' },
        { code: '10172000', label: 'MP금형팀(제)' },
        { code: '99000201', label: 'PD/Specialty-제조가공비' },
        { code: '99000304', label: 'VINA(Cabinet)-제조가공비' },
        { code: '99000303', label: 'VINA(G)-제조가공비' },
        { code: '99000302', label: 'VINA(LED)-제조가공비' },
        { code: '99000301', label: 'VINA(PD)-제조가공비' },
        { code: '10097013', label: 'VINA-Cabinet(제)' },
        { code: '10097050', label: 'VINA-G(제)' },
        { code: '10097043', label: 'VINA-LED(제)' },
        { code: '10097040', label: 'VINA-공통(제)' },
        { code: '10040000', label: '감사(판)' },
        { code: '1008E010', label: '개발1팀(판)' },
        { code: '1008E020', label: '개발2팀(판)' },
        { code: '1008E030', label: '개발3팀(판)' },
        { code: '10084000', label: '개발4팀(판)' },
        { code: '10086000', label: '개발6팀(판)' },
        { code: '10087100', label: '개발7팀(판)' },
        { code: '10111000', label: '개발구매팀(제)' },
        { code: '10120000', label: '경영관리본부(판)' },
        { code: '10123000', label: '경영기획팀(판)' },
        { code: '10103000', label: '고객만족팀(판)' },
        { code: '10110000', label: '구매본부(제)' },
        { code: '10095000', label: '구매팀(제)' },
        { code: '10071000', label: '국내영업본부(판)' },
        { code: '10070000', label: '국내영업본부장(판)' },
        { code: '10102030', label: '기술연구소-제품보증팀(제)' },
        { code: '10093000', label: '기술팀(제)' },
        { code: '10030000', label: '사외이사(판)' },
        { code: '10094000', label: '생산운영팀(제)' },
        { code: '10097000', label: '생산팀(제)' },
        { code: '10097012', label: '생산팀-G' },
        { code: '10097032', label: '생산팀-M' },
        { code: '10097022', label: '생산팀-P/S' },
        { code: '1008E001', label: '시제품팀(판)' },
        { code: '10083000', label: '연구관리팀(판)' },
        { code: '10080000', label: '연구소(판)' },
        { code: '10050000', label: '영업1본부(판)' },
        { code: '10053000', label: '영업1팀(판)' },
        { code: '10053020', label: '영업1팀-구주(판)' },
        { code: '10053010', label: '영업1팀-미주/아시아(판)' },
        { code: '10060000', label: '영업2본부(판)' },
        { code: '10062030', label: '영업2본부-Kortek Vina(판)' },
        { code: '10062020', label: '영업2본부-사업기획팀-SMART(판)' },
        { code: '10062010', label: '영업2본부-사업기획팀-공통(판)' },
        { code: '10063000', label: '영업2본부-시장개척팀(판)' },
        { code: '10064000', label: '영업2본부-커머셜영업팀(판)' },
        { code: '10054000', label: '영업2팀(판)' },
        { code: '10054010', label: '영업2팀-본사(판)' },
        { code: '10055000', label: '영업3팀(판)' },
        { code: '10058000', label: '영업기획팀(판)' },
        { code: '10124000', label: '인사팀(판)' },
        { code: '10130000', label: '임원실(판)' },
        { code: '10121000', label: '재경팀(판)' },
        { code: '10000001', label: '전사 공통' },
        { code: '10125000', label: '총무팀(판)' },
        { code: '10100000', label: '품질경영본부(제)' },
        { code: '10102000', label: '품질보증팀(제)' },
        { code: '10102010', label: '품질보증팀-부품품질(제)' },
        { code: '10102020', label: '품질보증팀-제품품질(제)' },
        { code: '10010000', label: '회장(판)' },
    ];

    // 🏭 [2026-10-02 사용자 확인] 플랜트는 1000 고정 — 보관함 입력칸에서 뺐다.
    //    해외(VINA 7000) 건이 생기면 이 값을 데이터로 다시 열어 주면 된다.
    window.SAP_PLANT_FIXED = window.SAP_PLANT_FIXED || '1000';

    // 🏭 [2026-10-02] 플랜트 / 저장위치 드롭다운 후보(데이터).
    //    자재 보관함은 이 목록을 <datalist>로 띄우므로 **목록에 없는 코드도 직접 입력**할 수 있다
    //    (해외 공장 등). 새 코드가 확정되면 코드가 아니라 여기에 한 줄만 추가할 것.
    //    ⚠️ VINA(해외) 플랜트 코드는 아직 확인 전 — 확인되면 아래에 추가.
    window.SAP_PLANTS = window.SAP_PLANTS || [
        { code: '1000', label: '코텍 송도 공장', labelEn: 'Kortek Songdo' },
        { code: '7000', label: 'VINA (해외 공장)', labelEn: 'VINA (overseas)' }
    ];
    // [2026-10-02] SAP 저장위치 전체 목록(사용자 제공 화면 기준). 951 기본=1000, 907 기본=5000.
    window.SAP_STORAGE_LOCATIONS = window.SAP_STORAGE_LOCATIONS || [
        { code: '1000', label: '자재창고 (951 기본)',  labelEn: 'Material store (951 default)' },
        { code: '1001', label: '전략비축-1사업',       labelEn: 'Strategic stock 1' },
        { code: '1002', label: '전략비축-2사업',       labelEn: 'Strategic stock 2' },
        { code: '1003', label: '외부보관',             labelEn: 'External storage' },
        { code: '1004', label: 'EOL관리자재',          labelEn: 'EOL material' },
        { code: '1005', label: 'MP 자재',              labelEn: 'MP material' },
        { code: '1800', label: '연구소창고',           labelEn: 'R&D store' },
        { code: '1901', label: 'RMA판정완료',          labelEn: 'RMA judged' },
        { code: '1902', label: 'RMA출고완료',          labelEn: 'RMA issued' },
        { code: '1903', label: 'RMA불가',              labelEn: 'RMA rejected' },
        { code: '1999', label: 'AS 수리 창고',         labelEn: 'AS repair' },
        { code: '2000', label: '생산창고',             labelEn: 'Production' },
        { code: '2001', label: 'MP 기구물',            labelEn: 'MP mechanical' },
        { code: '2002', label: 'MP 생산창고',          labelEn: 'MP production' },
        { code: '2900', label: '재작업 창고',          labelEn: 'Rework' },
        { code: '5000', label: '제품창고 (907 기본)',  labelEn: 'Finished goods (907 default)' },
        { code: '5001', label: '선적창고',             labelEn: 'Shipping' },
        { code: '5900', label: '반출 창고',            labelEn: 'Outbound' },
        { code: '5901', label: '반품 창고-해외',       labelEn: 'Returns (overseas)' },
        { code: '6000', label: 'C/S창고',              labelEn: 'C/S' },
        { code: '6001', label: 'C/S미주창고',          labelEn: 'C/S Americas' },
        { code: '6002', label: 'A/S(CKS HQ)',          labelEn: 'A/S(CKS HQ)' },
        { code: '6003', label: 'A/S(CKS WEST)',        labelEn: 'A/S(CKS WEST)' },
        { code: '6004', label: 'A/S(ETC)',             labelEn: 'A/S(ETC)' },
        { code: '6005', label: 'A/S(E-service)',       labelEn: 'A/S(E-service)' },
        { code: '6006', label: 'A/S(Westview)',        labelEn: 'A/S(Westview)' },
        { code: '6007', label: 'A/S(QUEST DE)',        labelEn: 'A/S(QUEST DE)' },
        { code: '6008', label: 'A/S(JVP Service)',     labelEn: 'A/S(JVP Service)' },
        { code: '6009', label: 'A/S(KORTEK AU)',       labelEn: 'A/S(KORTEK AU)' },
        { code: '6010', label: 'A/S(DAEWOO)',          labelEn: 'A/S(DAEWOO)' },
        { code: '6011', label: 'A/S(REDINFO)',         labelEn: 'A/S(REDINFO)' },
        { code: '6012', label: 'A/S(플러스서비스)',     labelEn: 'A/S(Plus Service)' },
        { code: '6013', label: 'A/S(금영)',            labelEn: 'A/S(Kumyoung)' },
        { code: '6014', label: 'A/S(Barco)',           labelEn: 'A/S(Barco)' },
        { code: '6015', label: 'RMA Service',          labelEn: 'RMA Service' },
        { code: '6100', label: 'CS 안전재고 창고',      labelEn: 'CS safety stock' },
        { code: '7000', label: 'VINA 완제품창고',       labelEn: 'VINA finished goods' },
        { code: '7001', label: 'VINA CS창고',          labelEn: 'VINA CS' },
        { code: '7002', label: 'VINA CS 안전재고 창고', labelEn: 'VINA CS safety stock' },
        { code: '7100', label: 'VINA PO 창고',          labelEn: 'VINA PO' },
        { code: '7200', label: 'VINA 자재 창고',        labelEn: 'VINA material' },
        { code: '7901', label: 'RMA판정(VINA)',         labelEn: 'RMA judged (VINA)' },
        { code: '7902', label: 'RMA출고(VINA)',         labelEn: 'RMA issued (VINA)' },
        { code: '7903', label: 'RMA불가(VINA)',         labelEn: 'RMA rejected (VINA)' }
    ];

    // 📏 [2026-10-02 정정] MB21 신규품목 화면(521)의 품목 입력칸은 **43행**(RSPOS 1~43, 인덱스 0~42).
    //    ⚠️ 처음에 28로 넣었던 건 덤프 출력이 중간에 잘린 걸 보고 센 값이라 틀렸다 — 실제 덤프에서
    //       RESB-MATNR[42,7]까지 확인됨. 보관함이 이보다 많으면 예약을 나눠 생성한다.
    window.SAP_RESERVATION_MAX_ITEMS = window.SAP_RESERVATION_MAX_ITEMS || 43;

    // 🎯 [2026-10-02 실화면] MB21 " 기타" → "코딩 블록" 팝업의 **목적**(YYDEVTYPE). 필수 입력이며
    //    ZMM019 결과의 YYDEVTYPE 컬럼으로 그대로 나온다. 새 코드가 생기면 여기에 한 줄 추가.
    window.SAP_RESERVATION_PURPOSES = window.SAP_RESERVATION_PURPOSES || [
        { code: 'P01', label: '유상샘플',   labelEn: 'Paid sample' },
        { code: 'P02', label: '무상샘플',   labelEn: 'Free sample' },
        { code: 'P03', label: 'E3 자재',    labelEn: 'E3 material' },
        { code: 'P04', label: '내부검토용', labelEn: 'Internal review' },
        { code: 'P05', label: '기타',       labelEn: 'Other' }
    ];
    /** 문장에서 MB21 이동유형을 고른다(없으면 null) — 결정론적, AI 호출 없음. */
    window._sapMb21MovementType = function (text) {
        var q = String(text || '').toLowerCase();
        var best = null;
        window.SAP_MB21_MOVEMENT_TYPES.forEach(function (m) {
            m.kw.forEach(function (k) {
                // 더 긴 표현이 더 구체적이므로 우선(예: "자재청구서" > "자재청구")
                if (q.indexOf(k.toLowerCase()) >= 0 && (!best || k.length > best.kwLen)) {
                    best = { bwart: m.bwart, title: m.title, kw: k, kwLen: k.length };
                }
            });
        });
        return best;
    };

    // 📐 [2026-10-02 신규, 사용자 요청] SAP 조회 결과 표시 레이아웃 — **데이터**.
    //    제보: "구매정보 레코드·변경이력처럼 출력이 사용자가 볼 수 없는 형태로 나와 뭐가 뭔지 모르겠다."
    //    원인은 표 모양이 아니라 **형태 선택**이었다 — 36컬럼 1행을 가로로 눕히면 어떻게 꾸며도 안 읽힌다.
    //    규칙(_ganttQaFormatSapRecord): 행 1건 && 컬럼 CARD_MIN_COLS 초과 → 세로 카드, 그 외 → 가로 표.
    //    primary = 카드/표에서 먼저 보여줄 컬럼 순서. 나머지는 "전체 보기"로 접힌다.
    //    새 SAP 조회가 생기면 코드가 아니라 여기에 한 줄만 추가할 것.
    // 🧾 [2026-12-07] "자재 정보" 에 덧붙이는 ZMM009 칸(열코드, 라벨) — 같은 조회 결과에서 읽는다(추가 SAP 호출 0)
    window.SAP_MATINFO_KEYS = window.SAP_MATINFO_KEYS || [
        ['MTART', '자재유형'], ['WGBEZ60', '자재그룹'], ['MEINS', '기본단위'], ['MMSTA', '자재상태'],
        ['STPRS1', '표준가'], ['BESKZ', '조달 유형'], ['NAME1', '업체'], ['FERTH', '생산/검사 메모'],
        ['ZPROJ', '프로젝트 코드'], ['WERKS', '플랜트']
    ];
    window.SAP_RESULT_LAYOUT = window.SAP_RESULT_LAYOUT || {
        CARD_MIN_COLS: 8,
        // ⚠️ [2026-10-02 실데이터 확인] ZMM006 출력에서 실제 단가가 들어오는 칸은 NETPR_G이고
        //    NETPR·KBETR은 비어 있었다 — NETPR만 우선 컬럼에 두면 **단가가 접힌 영역으로 숨는다**.
        //    셋 다 앞에 둔다(빈 값은 렌더러가 자동으로 감춘다).
        purchaseinfo: { title: '구매정보 레코드', primary: [
            'LIFNR', 'NAME1', 'NETPR_G', 'NETPR', 'KBETR', 'WAERS', 'PEINH', 'BPRME', 'MEINS',
            'DATAB', 'DATBI', 'EKGRP', 'EKNAM', 'MATKL', 'WGBEZ',
            'APLFZ', 'NORBM', 'MINBM', 'WERKS', 'EKORG', 'ESOKZ_T',
            'INFNR', 'TELF1', 'ERDAT', 'CHDAT'] },
        chghist: { title: '상태변경이력', primary: [
            'OBJECTID', 'MAKTX', 'MTART', 'VALUE_NEW', 'UDATE'] },
        // 🧱 [2026-10-15 실측] ZPP033 `/STD_MC` 레이아웃의 실제 컬럼 순서 (BOM 탭 js/38도 이걸 읽는다)
        bom: { title: 'BOM 전개', primary: [
            'STUFE', 'IDNRK', 'OJTXP', 'MENGE', 'MMEIN', 'MMSTA', 'WGBEZ60', 'MTSTB'] }
    };

    window.SAP_CAPABILITIES = [
        { id: 'matcart', title: '자재 보관함 → 계정대체 청구서(MB21)', titleEn: 'Material cart → reservation (MB21)',
          tcode: 'MB21 → ZMM019', mode: 'write', verified: 'unverified',
          kw: ['자재 보관함', '자재보관함', '계정대체청구서', '자재청구서', '자재청구', '자재출고', '자재입고', '자재반납', '장바구니'],
          needs: '담아둔 자재 + 오더 + 코스트센터', ex: '🧺 담기로 모은 뒤 "청구서 만들기"' },
        { id: 'bom', title: 'BOM 전개', titleEn: 'BOM explosion', tcode: 'ZPP033 / ZPP038', mode: 'read', verified: 'live',
          kw: ['bom', '구성품', '부품구성', '전개', 'explosion'], needs: '자재번호', ex: '502572 BOM 보여줘' },
        // 🔍 [2026-11-02] "999001 제품에 사용된 패널명 확인해줘" — BOM 에서 **특정 부품 종류만** 집어 준다.
        //    ⚠️ 반드시 다단계 전개다. 패널은 완제품 바로 아래가 아니라 5단계 아래에 있다(실측).
        //    부품 종류 어휘는 `BOM_PART_KINDS`(js/56, 데이터)에 따로 있다 — 여긴 "무엇이 쓰였나"라는 의도만 본다.
        { id: 'bom_part', title: 'BOM 부품 찾기', titleEn: 'Find a part in the BOM', tcode: 'ZPP033', mode: 'read', verified: 'live',
          kw: ['사용된', '사용한', '사용되는', '쓰인', '쓴', '들어간', '들어가는', '적용된', '적용한', '뭐 쓰', '뭐쓰', 'used in', 'which'],
          notKw: ['가격', '단가', '재고', '납기', '사용처', '역전개', '비교', '변경이력'],
          needs: '자재번호 + 부품 종류(패널·터치·BLU·보드…)', ex: '999001 제품에 사용된 패널명 확인해줘' },
        { id: 'whereused', title: '사용처(역전개)', titleEn: 'Where-used', tcode: 'CS15 / ZPP046', mode: 'read', verified: 'live',
          kw: ['사용처', '역전개', '어디에 쓰', '어디 쓰', '어떤 제품에', '어느 제품에', '어떤 모델에 들어', '어디에 들어가', 'where-used', 'whereused'], needs: '자재번호', ex: '104446 사용처 조회해줘' },
        { id: 'matlist', title: '자재 리스트 조회', titleEn: 'Material list', tcode: 'ZMM009', mode: 'read', verified: 'live',
          kw: ['자재 리스트', '자재리스트', '자재 목록', 'zmm009'], needs: '자재번호(복수 가능)', ex: '133025,133026 조회해줘 / 303410 303409 ZMM009로 도표로 보여줘' },
        { id: 'mardstock', title: '재고 수량 조회 (MB52+MM03)', titleEn: 'Stock quantity (MB52+MM03)', tcode: 'MB52 / MM03→회계1', mode: 'read', verified: 'unverified',
          // [2026-12-11 실측] "303373 재고 얼마나 있어" — 자연스러운 말이 빠져 앱 자료 찾기로 갔다
          kw: ['재고 수량', '재고수량', '재고 확인', '재고확인', '재고 조회', '재고조회', '가용 재고', '가용재고', 'lbkum', '일반평가', '수량 확인', '수량확인',
               '재고 얼마', '재고 몇', '재고 있어', '재고 남', '재고는', '재고 알려', '재고 보여', '재고 수', '재고?'],
          // [2026-12-14 실측] "131769 재고" — 자재번호 + '재고' 한 낱말로 끝나면 위 어휘에 안 걸려 저장된 BOM 답이 나왔다(아래 kwRe)
          kwRe: /^\s*\d{6}(\s*[,/]\s*\d{6})*\s*(의\s*)?재고\s*\??\s*$/,
          needs: '자재번호(복수 쉼표 가능)', ex: '301966 재고수량 확인해줘 / 301966,301967 재고 확인' },
        { id: 'matdocs', title: '자재 문서 열람(SAP 뷰어)', titleEn: 'Material documents (SAP viewer)', tcode: 'MM03', mode: 'read', verified: 'live',
          kw: ['문서 열', '문서 열람', '문서 목록', '첨부문서', 'p01 문서', '문서데이터', '원본 파일', '열람'], needs: '자재번호 (+문서타입 P01 등)', ex: '106188 P01 문서 열어줘 / 106188 P01 문서 열람' },
        { id: 'docbatch', title: '문서 저장(ZDMSR004 → C:\\SAP_DMS)', titleEn: 'Document save via ZDMSR004', tcode: 'ZDMSR004', mode: 'read', verified: 'live',
          kw: ['문서 저장', '문서 다운로드', '일괄 다운로드', '문서 일괄', '승인원 다운로드', '저장해줘', '받아줘'], needs: '자재번호 (단일 또는 복수)', ex: '133012 P01 문서 저장해줘 / 133012, 133010 문서 다운로드해줘' },
        { id: 'dms_lookup', title: 'DMS 문서번호 조회(ZDMSR004 조회전용)', titleEn: 'DMS document number lookup (ZDMSR004 read-only)', tcode: 'ZDMSR004', mode: 'read', verified: 'live',
          kw: ['문서번호 확인', '문서번호 조회', '문서 번호', '문서 있는지', '문서 없는', '문서 없음', '문서 있음', '문서 조회', 'dms 조회', 'cv04'],
          needs: '자재번호 (단수 또는 복수, 쉼표 구분) + 문서 타입(P01/P02 등)', ex: '501362 P02 문서번호 확인해줘 / 501362,501363 P02 문서 있는지 확인해줘 / P02 문서 없는 코드 알려줘' },
        { id: 'descpattern', title: '자재내역 패턴 조회 / 일괄 다운로드', titleEn: 'Description pattern search', tcode: 'MM60 (F4 검색도움말)', mode: 'read', verified: 'partial', wildcard: true,
          kw: ['패턴', '와일드카드', '자재내역', '조회된 아이템', '내역으로 검색'], needs: '패턴(예: SMAJ12A*)', ex: 'SMAJ12A* 조회해줘 / *01+01*150*로 조회된 아이템 승인원 다운로드해줘' },
        { id: 'itemdesc', title: '품목 내역(품목/품목2)', titleEn: 'Item description', tcode: 'ZMM009 (품목2 요청 시 MM03)', mode: 'read', verified: 'live',
          kw: ['품목 내역', '품목내역', '품명', '자재 내역', '자재내역 보여', '품목2'], needs: '자재번호', ex: '133025 품목 내역 보여줘' },
        { id: 'approval', title: '승인원 표지 생성', titleEn: 'Approval cover sheet', tcode: 'MM03', mode: 'write-file', verified: 'live',
          kw: ['승인원 표지', '표지 생성', '가승인원', '승인원 만들'], needs: '자재번호', ex: '104446 승인원 표지 만들어줘' },
        { id: 'excel', title: '조회 결과 엑셀 저장', titleEn: 'Export lookup to Excel', tcode: '-', mode: 'write-file', verified: 'live',
          kw: ['엑셀로', 'excel', 'xlsx', '엑셀 출력', '엑셀 저장'], needs: '직전 조회 결과 또는 자재번호', ex: '엑셀로 저장해줘' },
        { id: 'po', title: '구매오더 요청(PDF → 발주)', titleEn: 'Purchase order request', tcode: 'ZMMR060 / ZMM018', mode: 'write', verified: 'partial',
          kw: ['구매오더', '발주', '세금계산서', '거래명세서', '견적서', '발주서'], needs: 'PDF 첨부', ex: '(세금계산서 PDF 첨부 후 전송)' },
        { id: 'screen', title: '현재 SAP 화면 읽기', titleEn: 'Read current SAP screen', tcode: '(열려 있는 화면)', mode: 'read', verified: 'live',
          kw: ['지금 화면', '현재 화면', '열려있는 화면', '열려 있는 화면', '화면 내용', '화면에 보이는'], needs: '없음(SAP에 미리 로그인)', ex: 'SAP 지금 화면 내용 요약해줘' },
        { id: 'teambudget', title: '팀 운영비/복리후생비 조회', titleEn: 'Team budget lookup', tcode: 'ZCO021', mode: 'read', verified: 'live',
          kw: ['팀비', '팀운영비', '팀 운영비', '복리후생비'], needs: '팀 이름(없으면 드롭다운으로 물어봄)', ex: '개발3팀 팀운영비 확인해줘' },
        { id: 'goodsreceipt', title: '자재 입고 처리', titleEn: 'Goods receipt processing', tcode: 'ZMM062', mode: 'write', verified: 'live',
          kw: ['입고 처리', '입고처리'],
          needs: '구매오더 번호(틀렸거나 없으면 수령인=현재 접속자 이름으로 ZMM062를 조회해 고르게 한다. 그래도 없으면 "구매오더 정보를 확인해 주세요"로 끝내고 대기)',
          ex: '9100019479 입고 처리해줘 / 입고처리해줘' },
        { id: 'goodsreceiptbyrecipient', title: '수령인별 입고대상 구매오더 조회', titleEn: 'Goods receipt targets by recipient', tcode: 'ZMM062', mode: 'read', verified: 'live',
          kw: ['수령인', '내 입고', '내가 받을', '입고할 거', '입고 대상', '입고대상'],
          needs: '수령인 이름(기본값: 현재 접속자 이름)',
          ex: '내 입고 대상 보여줘 / 수령인으로 입고할 구매오더 찾아줘' },
        { id: 'goodsreceiptstatus', title: '입고 처리 상태 조회', titleEn: 'Goods receipt status check', tcode: 'ZMM062', mode: 'read', verified: 'live',
          kw: ['입고 확인', '입고확인', '입고 조회', '입고 상태', '입고 됐', '입고 되었', '입고처리 확인', '입고처리 조회'],
          needs: '구매오더 번호(없으면 직전 발주 목록에서 고르거나 물어봄) + 선택사항(미완료/완료/전체, 기본 전체)',
          ex: '9100019756 입고 확인해줘 / 9100019756 입고 처리 됐는지 확인해줘' },
        // 🗣 [2026-09-28] 트리거 어휘는 **여기(데이터)에만** 둔다 — 예전엔 js/04h 안에 정규식으로
        //    박혀 있어서 "SAP 덤프해줘"처럼 조금만 달리 말하면 못 알아들었다(사용자 지적).
        //    새 표현이 나오면 이 kw 배열에 한 줄만 추가하면 로컬 명령이 바로 따라온다.
        { id: 'screendump', title: '화면 구조 덤프(개발용 진단)', titleEn: 'Screen tree dump (dev diagnostic)', tcode: '(열려 있는 화면)', mode: 'read', verified: 'live',
          kw: ['덤프', 'dump', '화면 구조', '화면구조', '화면 구성', '필드 id', '필드아이디', '필드 아이디', '컨트롤 id'],
          needs: '없음(SAP에 미리 로그인 + 대상 화면 열어둠)', ex: 'SAP 화면 덤프해줘 / SAP 덤프해줘' },
        // 🪟 [2026-10-02 사용자 요청] 위 screendump의 **Windows 판**. ZMM019 인쇄/저장 창처럼
        //    SAP 창이 아닌 Win32 대화상자(#32770)는 SAP 트리 덤프에 아예 안 나온다.
        //    ⚠️ kw에 '덤프'만 있는 screendump가 먼저 걸리지 않도록, js/04h에서 **이 블록을 먼저**
        //    검사한다(어휘는 여기 데이터로 두되 우선순위는 호출 순서로 준다).
        { id: 'windump', title: 'Windows 대화상자 덤프(개발용 진단)', titleEn: 'Windows dialog dump (dev diagnostic)',
          tcode: '(떠 있는 Windows 창)', mode: 'read', verified: 'unverified',
          kw: ['윈도우 덤프', '윈도우덤프', '윈도우 화면 덤프', '윈도우화면덤프', 'windows 덤프', 'win 덤프',
               '대화상자 덤프', '대화상자덤프', '창 덤프', '창덤프', '팝업 덤프', '팝업덤프',
               '인쇄창 덤프', '저장창 덤프', '인쇄 창 덤프', '저장 창 덤프',
               '윈도우 창 덤프', '네이티브 창', '윈도우 대화상자'],
          needs: '없음(덤프하려는 Windows 창을 띄워둔 상태에서 실행)',
          ex: '윈도우 화면 덤프해줘 / 대화상자 덤프해줘 / 저장창 덤프해줘' },
        { id: 'materialprice', title: '표준가격/기간별단가 조회', titleEn: 'Standard/period price lookup', tcode: 'MM03', mode: 'read', verified: 'unverified',
          kw: ['표준가격', '표준 가격', '기간별단가', '기간별 단가', '기간별간가',
               '현재가격', '현재 가격', '이동평균가', '이동 평균가',
               '가격 확인', '가격확인', '단가 확인', '단가확인', '단가 조회', '단가조회',
               '가격 조회', '가격조회', '가격 알려', '단가 알려'],
          needs: '자재번호(또는 BOM에서 조회된 이름)', ex: '106437 표준가격 확인해줘 / BY1 현재가격 확인해줘' },
        { id: 'projectcode', title: '프로젝트 코드(내부오더) 패턴 조회', titleEn: 'Project code lookup', tcode: 'MB21 (계정대체청구)', mode: 'read', verified: 'live',
          // 🗣 [2026-10-12 제보 "프로젝트 조회가 잘 안된다"] "*G26* 프로젝트 조회해줘"가 어휘에
          //    없어 로컬 명령을 못 잡고 라우터의 **자재내역** 조회로 새어나갔다
          //    ("검색 결과에서 자재 열을 찾지 못했습니다 — 헤더: []"). 새 표현은 여기에만 추가한다.
          kw: ['프로젝트 코드', '프로젝트코드', '프로젝트 번호', '프로젝트명', '프로젝트 이름', '내부오더',
               '프로젝트 조회', '프로젝트조회', '프로젝트 검색', '프로젝트검색',
               '프로젝트 내역', '프로젝트내역', '프로젝트 설명', '프로젝트 찾', '프로젝트 확인',
               '오더 코드', '오더코드'],
          // 🚫 [2026-12-10 실측] "STELLAR TPR 모델 프로젝트 코드 뭐야" — SAP 검색 5건을 늘어놓고 TPR 을 집지 못했다. 모델을 말하면 모델 카드의 프로젝트 코드(프로젝트 정보 도구)
          notKw: ['MVD', 'TVD', 'TPR', 'PTD', '모델', 'model'],
          needs: '패턴(예: *G26* / *STELLAR*) — 코드(오더) 또는 프로젝트명(내역)으로 검색, 대소문자 구분',
          ex: '*G26* 26년도 프로젝트 코드 조회해줘 / *STELLAR* 프로젝트명으로 찾아줘' },
        // 반납 입고 전체 자동화 (MB21 907 → F00151 실전기, 2026-10-01 구현)
        { id: 'returnreceipt', title: '반납 입고 (MB21 907 + F00151 전기)', titleEn: 'Return goods receipt', tcode: 'MB21+F00151', mode: 'write', verified: 'live',
          kw: ['반납 입고', '반납입고', '자재 반납', '자재반납'],
          needs: '자재번호+수량(+단위/저장위치)+내부오더번호 (+텍스트 선택)',
          ex: '502573, 502574 각 2EA 반납 입고 — 오더 G2610OB, 저장위치 5000, 텍스트 LNW>STELLAR_32>반납',
          endpoint: '/sap-return-receipt' },
        // ⛔ 아직 미구현(적립용) — MB21 출고(951) 쪽. 반납(907)은 위 returnreceipt로 구현됨.
        { id: 'mb21posting', title: '계정대체청구(개발 자재 출고 951)', titleEn: 'Account reassignment request (issue)', tcode: 'MB21 (계정대체청구)', mode: 'write', verified: 'planned',
          kw: ['계정대체청구서', '계정대체', '자재청구서', '자재청구', '자재출고'],
          needs: '프로젝트코드·자재·수량 (출고 951)', ex: '(미구현) G2610OB 자재청구서 만들어줘' },
        { id: 'sapcancel', title: '진행 중인 SAP 작업 중단', titleEn: 'Cancel a running SAP operation', tcode: '-', mode: 'control', verified: 'live',
          kw: ['중단', '그만', '멈춰', '스톱', '패스', '완료', '다음', 'stop', 'cancel', 'pass', 'done', 'next'], needs: '없음(자재 여러 건 조회처럼 오래 걸리는 작업이 진행 중일 때)', ex: '그만' },
        { id: 'openfolder', title: 'SAP 저장 경로 폴더 열기', titleEn: 'Open SAP save folder', tcode: '-', mode: 'control', verified: 'live',
          kw: ['저장경로', '저장 경로', '저장위치', '저장 위치', '저장폴더', '저장 폴더', '어디 저장', '폴더 열', '경로 열', '폴더 위치',
               '저장된 거 확인', '파일 어디', '어디 있어', '어디 있나'],
          needs: '없음(컨텍스트로 폴더 자동 선택 — 승인원/발주서/BOM/P01 등 문서 코드 포함)',
          ex: '승인원 저장경로 열어줘 / 발주서 폴더 / P01 저장경로 열어줘 / P01 파일 어디 있어 / Q11 확인해줘' },
        // ── 2026-10-01 개발3팀 SAP 메뉴 미구현 항목 ──────────────────────────
        { id: 'bom_compare', title: 'BOM 비교 (CS14)', titleEn: 'BOM comparison (CS14)', tcode: 'CS14', mode: 'read', verified: 'live',
          kw: ['bom 비교', 'bom비교', '비교 bom', '두 자재 비교', '부품 비교', '구성품 비교', 'cs14'],
          needs: '자재번호 2개 (쉼표 구분)', ex: '502574, 502575 BOM 비교해줘' },
        { id: 'zco006a', title: '활동원가 구성별 표준원가 (ZCO006A)', titleEn: 'Standard cost by activity (ZCO006A)', tcode: 'ZCO006A', mode: 'read', verified: 'unverified',
          kw: ['표준원가', '활동원가', '원가 구성', '원가구성', 'zco006', '표준 원가'],
          needs: '자재번호 또는 패턴', ex: '502574 표준원가 확인해줘' },
        { id: 'mb23', title: '예약 조회 (MB23)', titleEn: 'Reservation display (MB23)', tcode: 'MB23', mode: 'read', verified: 'live',
          kw: ['예약 조회', '예약조회', '예약 확인', '예약확인', '예약 번호', '예약번호', '청구서 조회', 'mb23'],
          needs: '예약 번호 또는 프로젝트코드', ex: '1234567 예약 조회해줘' },
        { id: 'mm019', title: '자재 예약 리스트 (MM019)', titleEn: 'Material reservation list (MM019)', tcode: 'MM019', mode: 'read', verified: 'unverified',
          kw: ['예약 리스트', '예약리스트', '계정대체 출력', '청구서 목록', '청구서 리스트', 'mm019'],
          needs: '프로젝트코드 또는 조회 조건', ex: 'G2610OB 예약 리스트 출력해줘' },
        { id: 'migo', title: '자재 이동 (MIGO)', titleEn: 'Goods movement (MIGO)', tcode: 'MIGO', mode: 'write', verified: 'unverified',
          kw: ['자재 이동', '자재이동', '이동 유형', '이동유형', 'migo', '자재 전기'],
          needs: '이동 유형 + 자재번호 + 수량', ex: '(미구현) MIGO 자재 이동' },
        { id: 'mb22', title: '예약 변경 (MB22)', titleEn: 'Reservation change (MB22)', tcode: 'MB22', mode: 'write', verified: 'unverified',
          kw: ['예약 변경', '예약변경', '예약 수정', '예약수정', 'mb22'],
          needs: '예약 번호', ex: '(미구현) 1234567 예약 변경해줘' },
        { id: 'zmmr060b', title: 'VINA 연구소 구매오더 생성 (ZMMR060B)', titleEn: 'VINA lab PO creation (ZMMR060B)', tcode: 'ZMMR060B', mode: 'write', verified: 'unverified',
          kw: ['vina', '비나', '연구소 발주', '베트남 발주', 'zmmr060b'],
          needs: 'PDF 첨부', ex: '(미구현) VINA 연구소 구매오더 만들어줘' },
        { id: 'zcor054', title: '개발비 집계 Report (ZCOR054)', titleEn: 'R&D cost summary (ZCOR054)', tcode: 'ZCOR054', mode: 'read', verified: 'unverified',
          kw: ['개발비', '개발비 집계', '개발비집계', 'zcor054', 'co 개발비', '연구개발비'],
          needs: '프로젝트코드 또는 기간', ex: 'G2610OB 개발비 집계 확인해줘' },
        { id: 'zpp023', title: '자재마스터 유통형황 조회 (ZPP023)', titleEn: 'Material master distribution (ZPP023)', tcode: 'ZPP023', mode: 'read', verified: 'unverified',
          kw: ['유통 형황', '유통형황', '유통 현황', '유통현황', 'zpp023'],
          needs: '자재번호', ex: '502574 유통형황 확인해줘' },
        { id: 'zco037', title: '자재마스터 변경이력 (ZCO037)', titleEn: 'Material master change history (ZCO037)', tcode: 'ZCO037', mode: 'read', verified: 'live',
          kw: ['변경이력', '변경 이력', '자재 이력', '자재이력', '마스터 변경', 'zco037'],
          needs: '자재번호', ex: '502574 변경이력 확인해줘' },
        { id: 'co03', title: '생산 오더 조회 (CO03)', titleEn: 'Production order display (CO03)', tcode: 'CO03', mode: 'read', verified: 'live',
          kw: ['생산오더', '생산 오더', '제조오더', '제조 오더', 'co03'],
          needs: '생산 오더 번호 또는 자재번호', ex: '1000012345 생산오더 조회해줘' },
        { id: 'coois', title: '생산오더정보시스템 (COOIS)', titleEn: 'Production order information system (COOIS)', tcode: 'COOIS', mode: 'read', verified: 'live',
          kw: ['생산 정보', '생산정보', '오더 현황', '오더현황', 'coois', '생산오더 목록', '생산오더목록'],
          needs: '자재번호 또는 기간', ex: '502574 생산오더 현황 확인해줘' },
        { id: 'zsd027', title: '납품 내역 관리 (ZSD027)', titleEn: 'Delivery history (ZSD027)', tcode: 'ZSD027', mode: 'read', verified: 'live',
          kw: ['납품', '납품내역', '납품 내역', '출하', '출하내역', '판매납품', 'zsd027'],
          needs: '판매오더 번호 또는 자재번호', ex: '502574 납품 내역 확인해줘' },
        { id: 'zmm005', title: '공급업체 리스트 (ZMM005)', titleEn: 'Vendor list (ZMM005)', tcode: 'ZMM005', mode: 'read', verified: 'unverified',
          kw: ['공급업체', '공급 업체', '공급자', '협력사', '벤더', 'vendor', 'zmm005'],
          needs: '자재번호 또는 업체명/사업자번호', ex: '502574 공급업체 조회해줘' },
        { id: 'zmm006', title: '구매 정보 레코드 조회 (ZMM006)', titleEn: 'Purchasing info record (ZMM006)', tcode: 'ZMM006', mode: 'read', verified: 'live',
          kw: ['구매 정보', '구매정보', '구매정보레코드', '구매 정보 레코드', '인포레코드', 'zmm006', '최근 납품가'],
          needs: '자재번호', ex: '502574 구매 정보 레코드 조회해줘' }
    ];

    /** 🆕 [2026-09-28] 어떤 기능의 트리거 어휘(kw)가 문장에 있는지 — 로컬 명령이 **정규식을 코드에
     *  박는 대신** 이 함수로 카탈로그(데이터)를 읽게 하기 위한 공용 판정기.
     *  공백 유무 차이("화면 덤프"/"화면덤프")는 양쪽 공백을 지워서 함께 인정한다. */
    window._sapCapKwHit = function (text, capId) {
        var q = String(text || '').toLowerCase();
        var qFlat = q.replace(/\s+/g, '');
        var cap = (window.SAP_CAPABILITIES || []).find(function (c) { return c.id === capId; });
        if (!cap) return false;
        var has = function (k) {
            var kk = String(k).toLowerCase();
            return q.indexOf(kk) >= 0 || qFlat.indexOf(kk.replace(/\s+/g, '')) >= 0;
        };
        // 🚫 [2026-11-02] `notKw`(데이터) — 그 말이 있으면 이 기능이 아니다.
        //    "사용된/확인" 같은 일반어를 kw 로 쓰는 기능은 이게 없으면 남의 질문까지 가로챈다
        //    ("999001 패널 **가격**" 은 가격 조회지 BOM 부품 찾기가 아니다).
        if ((cap.notKw || []).some(has)) return false;
        if (cap.kwRe && cap.kwRe.test(String(text || ''))) return true;   // 어휘로 못 적는 짧은 모양(데이터)
        return cap.kw.some(has);
    };

    var STOP = {};
    ('해줘 해주세요 해봐 알려줘 알려주세요 보여줘 보여주세요 조회 조회해줘 조회해 좀 그리고 하고 이거 그거 저거 있어 없어 뭐야 뭔가 대해 대한 관련 정보 내용 확인 해줄래 줄래 주세요 the a an of to')
        .split(' ').forEach(function (w) { STOP[w] = 1; });

    /** 질문과 각 기능의 유사도(0~1). 구체적 키워드 일치 수 기반 — 결정론적이라 AI 호출이 없다. */
    window._qaMatchCapabilities = function (text) {
        var q = String(text || '').toLowerCase();
        var hasWild = /[^\s,]*\*[^\s,]*/.test(q) && q.replace(/[^\s,]*\*[^\s,]*/g, '').length < q.length;
        var out = [];
        window.SAP_CAPABILITIES.forEach(function (c) {
            var m = 0;
            c.kw.forEach(function (k) { if (q.indexOf(k) >= 0) m++; });
            if (c.wildcard && hasWild) m += 1.5;
            if (m > 0) out.push({ id: c.id, title: c.title, score: Math.min(1, Math.round(m / 2 * 100) / 100) });
        });
        out.sort(function (a, b) { return b.score - a.score; });
        return out;
    };

    /** "같은 종류의 요청"끼리 묶기 위한 의도 시그니처 — 부품번호/패턴/숫자는 자리표시자로 바꿔서
     *  "SMAJ12A* 조회"와 "SMBJ5.0A* 조회"가 같은 요청으로 묶이게 한다. */
    window._qaIntentSig = function (text) {
        var t = String(text || '').toLowerCase();
        t = t.replace(/[^\s,]*\*[^\s,]*/g, ' 〈패턴〉 ').replace(/[a-z]*\d[a-z0-9_.\-+]*/g, ' 〈코드〉 ').replace(/#+/g, ' 〈번호〉 ');
        var seen = {}, words = [];
        t.split(/[\s,.!?~()\[\]"'`:;\/]+/).forEach(function (w) {
            if (!w || STOP[w]) return;
            if (w.length < 2 && w.charAt(0) !== '〈') return;
            if (!seen[w]) { seen[w] = 1; words.push(w); }
        });
        return words.sort().slice(0, 5).join('+');
    };

    /** 사람이 읽는 지원 목록(안내문/AI 프롬프트용). */
    window._qaCapabilityListText = function (en) {
        return window.SAP_CAPABILITIES.map(function (c) {
            return '• ' + (en ? (c.titleEn || c.title) : c.title) + ' [' + c.tcode + '] — ' + (en ? 'e.g. ' : '예) ') + c.ex;
        }).join('\n');
    };
    window._qaCapabilityCompactJson = function () {
        return JSON.stringify(window.SAP_CAPABILITIES.map(function (c) { return { id: c.id, title: c.title, tcode: c.tcode, needs: c.needs, mode: c.mode, verified: c.verified }; }));
    };

    // ── 앱 전체(SAP 외) 기능 카탈로그 + 연결(chain) 의도 표 — 2026-09-21, 사용자 요청 ────────────────────────
    // 🚩 신고의 "SAP 외 새 기능/연결 요청"과 자동 감지된 연결 요청(chain_unsupported)이 "이미 있는 앱 기능과 얼마나 비슷한가"를
    // 판정할 때 쓰는 비교 대상. 기능을 새로 만들면 여기에 한 줄 추가한다(→ 이후 재요청이 추적됨). SAP 기능은 SAP_CAPABILITIES 참고.
    // 🏢 [2026-10-16 신규] 그룹웨어(다우오피스) 기능 카탈로그 — SAP_CAPABILITIES와 같은 구조.
    //    트리거 어휘는 **여기 데이터로만** 관리한다(코드에 정규식 박지 말 것 — CLAUDE.md).
    //    mode:'write'는 그룹웨어에 실제로 쓰는 기능 → 반드시 사람 확인을 거친다.
    // ⚠️ [2026-10-20] kw/notKw 적는 규칙 — 상세는 docs/qa-router-and-sap-learning.md
    //   ① **띄어쓰기 변형을 적지 말 것.** `_gwCapKwHit`이 원문과 공백 제거본 양쪽으로 비교하므로
    //      '그룹웨어 게시판' 하나로 "그룹웨어게시판"도 잡힌다 — 이번에 '그룹웨어게시판',
    //      '기안작성', '받은 메일함' 같은 손으로 적은 중복을 걷어냈다.
    //   ② **04h 결정론 블록이 하는 일과 같은 뜻만 넣을 것.** kw가 걸리면 04h가 먼저 처리하고
    //      도구 루프(js/40)까지 가지 않는다. 04h가 하는 건 "기간 다이제스트"와 "기안 임시저장"
    //      뿐이다 — 게시판 목록·개별 글 본문·결재함·키워드 검색은 도구 루프가 더 잘하므로
    //      그걸 뜻하는 말은 **일부러 넣지 않는다**(gw_board_list / gw_board_post / 검색).
    //   ③ **공유 단어는 한정사 + notKw로 막을 것.** 조회 어휘는 발송·등록 요청의 앞부분과
    //      자주 겹친다. 긍정 어휘만으로는 못 막는다(실측 사고 — `_gwCapKwHit` 주석 참고).
    //   ④ **조사 변형도 적지 말 것** — `_gwCapKwHit`이 토큰 사이 2자까지 벌어져도 잡으므로
    //      '기안 등록' 하나로 "기안**을** 등록해줘", "게시판**에서** 최근 글"까지 걸린다.
    //      규칙 ①과 같은 이유다(변형 흡수는 코드가 한다). 자세한 건 `_qaKwSeqHit` 주석.
    window.GW_CAPABILITIES = window.GW_CAPABILITIES || [
        { id: 'gw_approval_draft', title: '전자결재 기안 임시저장', titleEn: 'Approval draft (temp save)',
          mode: 'write', verified: 'live',
          form: '원자재 승인 결과서',
          // 🧭 [2026-10-16] SAP '승인원 **표지**' 기능과 "승인원"을 공유한다 — 구분 신호는
          //    **기안/결재/상신/전자결재**(업무 흐름 문서)냐 **표지**(붙일 파일)냐다.
          //    둘 다 아닌 모호한 표현("승인원 작성해줘")은 04h에서 사람에게 되묻는다.
          // ⚠️ [2026-10-27 실사용 제보] 예전엔 '전자결재' 가 **토큰 하나짜리** kw 로 있었다 —
          //    한 토큰 kw 는 공백 제거 문자열에 그냥 substring 매치라(769행), "내 전자결재**함**에
          //    뭐가 있어?"(결재함 **조회**, gw_approval_box 가 맞는 요청)까지 걸려 기안 작성
          //    흐름(되묻기)으로 샜다. 다른 항목은 전부 '명사+동사' 두 토큰이라 안 걸리는데
          //    이것만 혼자 토큰 하나였다 — 빼도 '승인원 전자결재'/'결재 올려' 등이 실제 쓰기
          //    의도는 그대로 잡는다.
          kw: ['원자재 승인원', '원자재 승인 결과서', '승인 결과서',
               '승인원 기안', '승인원 올려', '승인원 상신', '승인원 임시저장', '승인원 전자결재',
               '기안 작성', '기안해줘', '기안 올려', '기안 등록', '기안 만들', '기안 띄워',
               '기안 저장', '기안 초안', '임시저장 기안',
               '결재 올려', '결재 상신', '결재 요청', '결재 띄워',
               '상신해줘', '상신 준비'],
          //    '표지'가 있으면 SAP 쪽 기능이다. 코드(04h)에도 같은 판정이 있었지만, 데이터로도
          //    박아 둬야 04h:8561의 "그룹웨어가 매칭되면 양보" 분기가 표지 요청을 안 가져간다.
          notKw: ['표지'],
          // 🧭 [2026-10-22] kw 만으로 결정론 실행에 들어가면 안 된다 — kw 에 '기안 작성'·'전자결재'
          //    같은 **일반적인 말**이 있어서 어떤 기안 요청이든 이 양식(원자재 승인 결과서)으로 샌다.
          //    실제로 "502573 제품코드 등록기안 작성해줘"가 승인원으로 만들어졌다(문서 220176).
          //    strongKw = **이 양식을 특정하는 말**. 이게 있을 때만 04h 가 결정론으로 처리하고,
          //    없으면 도구 루프(js/40·41)로 넘겨 AI 가 어느 기안인지 고르게 한다.
          strongKw: ['승인원', '원자재', '승인 결과서'],
          needs: '자재번호', ex: '102202 원자재 승인원 기안 작성해줘' },
        // 🗓 일정 조회 — ⚠️ 이 kw는 지금 **소비처가 없다.** 04h에 일정 블록이 없어서 일정
        //    질문은 도구 루프(js/40 `gw_calendar`)로 간다. 거기가 기간 인자까지 다루므로 그게
        //    맞다. 여기 어휘는 카탈로그(기능 목록·학습 비교)용으로만 둔다 — 04h 블록을 새로
        //    만들 때 notKw까지 그대로 쓸 수 있게 미리 적어 둔다.
        { id: 'gw_calendar', title: '그룹웨어 일정 조회', titleEn: 'Groupware calendar',
          mode: 'read', verified: 'live',
          kw: ['그룹웨어 일정', '회사 일정', '전사 일정', '사내 일정',
               '사내 캘린더', '회사 캘린더', '그룹웨어 캘린더', '그룹웨어 스케줄'],
          notKw: ['등록', '추가', '잡아', '예약'],   // 일정 **생성**은 js/41(쓰기, 사람 확인 경로)
          needs: '기간(선택)', ex: '그룹웨어 일정 보여줘' },
        // 📰 [2026-10-19 신규] 게시판 읽기 — 전수 조사로 확정한 /api/board/myhome/all 사용.
        //    읽기 전용이다(글 작성·댓글·삭제는 백엔드에 라우트조차 만들지 않았다).
        { id: 'gw_board_recent', title: '그룹웨어 게시판 조회/요약', titleEn: 'Groupware board digest',
          mode: 'read', verified: 'live',
          kw: ['그룹웨어 게시판', '사내 게시판', '회사 게시판', '게시판 게시물',
               '게시판 요약', '게시판 글', '공지사항 요약', '사내 공지', '그룹웨어 공지',
               '게시판 열어', '게시판 보여', '게시물 요약', '게시글 요약',
               '게시판 최근', '게시판 새 글', '게시판 올라온', '게시판 확인',
               '게시판 뭐 올라', '게시판 소식', '공지 올라온'],
          //    ⚠️ 맨 '공지'·'공지사항'은 넣지 않는다 — APP_CAPABILITIES의 notice(공지 **등록**)와
          //       겹친다. 그래도 '사내 공지'가 "사내 공지 등록해줘"를 가로채던 걸 실측했으므로
          //       쓰기 동사를 notKw로 막는다. 이 기능은 읽기 전용이라 막는 게 맞다.
          //    ⚠️ '목록'·'검색'·'찾아'는 **도구 루프 몫**이다(gw_board_list / gw_board_post /
          //       키워드 검색). 04h는 기간 다이제스트만 하므로 그 질문을 가져가면 답이 엉뚱해진다.
          //       "게시판 글 검색해줘"는 간격 매칭 전에도 이미 04h가 가져가고 있었고(토큰이
          //       붙어 있어서), "게시판 목록 보여줘"는 간격 매칭으로 새로 걸렸다 — 둘 다 여기서 막는다.
          notKw: ['등록', '올려', '게시해', '작성', '삭제', '댓글', '목록', '검색', '찾아'],
          needs: '기간(선택: 오늘/어제/이번주/지난주/최근 N일)',
          ex: '그룹웨어 게시판 지난주 게시물 요약해줘' },
        // 📧 [2026-10-19 신규] 그룹웨어 **웹메일** 조회/요약 — 앱의 메일 서버 탭(POP3/IMAP)과 다른 경로다.
        //    ⚠️ 메일을 **열지 않는다**(열면 서버가 읽음 처리 → 안읽음 배지가 조용히 줄어든다).
        //       목록의 preview(본문 발췌)로 요약한다.
        { id: 'gw_mail_recent', title: '그룹웨어 메일 조회/요약', titleEn: 'Groupware mail digest',
          mode: 'read', verified: 'live',
          kw: ['그룹웨어 메일', '사내 메일', '회사 메일', '그룹웨어 메일함',
               '받은메일함', '메일함 요약', '메일 요약', '메일함 확인', '메일함 보여',
               '메일함 열어', '안읽은 메일', '읽지 않은 메일', '미확인 메일', '새 메일',
               '수신메일', '메일 몇 통', '메일 왔',
               // 🧭 [2026-11-09 실측] 가장 자연스러운 말들이 **전부 빠져 있었다** —
               //    "메일 목록 보여줘"·"받은 메일 보여줘"·"오늘 받은 메일 목록 보여줘" 는
               //    이 블록에 안 걸려 **도구 루프로 떨어져 AI 2~3회**를 썼다(무료 키 하루 20회).
               //    '받은메일함'은 붙여쓰기라 "받은 메일"을 못 잡았고, '메일함 보여'는 '함'이
               //    있어야 했다. 라우팅 하네스(tests/qa-routing.browser.js)가 잡아낸 자리.
               '메일 목록', '메일 보여', '받은 메일', '메일 확인', '메일 조회',
               // 폴더 이름만 말해도 조회로 간다.
               '보낸메일함', '임시보관함', '휴지통'],
          //    ⚠️⚠️ [2026-10-20 실측 사고] 원래 방어는 "kw에 '보내'를 안 넣는다"였는데, kw가
          //       문장 **앞부분**만 맞아도 걸리기 때문에 못 막았다 — "새 메일 **보내**줘",
          //       "회사 메일**로 보내**줘"가 전부 이 조회 블록에 걸려 **발송이 실행되지 않았다**
          //       (APP_CAPABILITIES의 mail_draft로 가야 했다). 그래서 발송 어휘를 notKw로 막는다.
          //       '보낸메일함'은 '보낸'이라 '보내'와 겹치지 않는다(바꿀 때마다 확인할 것).
          //    🧭⚠️ [2026-11-09 실측] **지시어가 붙으면 조회가 아니다** — "아래 메일을 요약해줘"는
          //      '메일 요약'에 걸려(간격 2가 '을'을 흡수) 오늘 메일 **17건을 다시 조회**했다.
          //      2026-11-02에 칩(`_gmAct==='Ask'`) 경로만 고쳤고 **사람이 직접 타는 길은 그대로**였다
          //      (목록을 보고 "아래 메일을…"이라고 쓰는 건 가장 자연스러운 반응이다).
          //      ⚠️ '이 메일'·'그 메일을' 같은 1자 토큰은 **쓰지 말 것** — 간격 2 때문에
          //      "이번 주 메일 보여줘"까지 막는다(실측으로 확인하고 뺐다).
          notKw: ['보내', '발송', '전송', '답장', '회신',
                  '아래 메일', '위 메일', '위의 메일', '방금 메일', '그 메일',
                  // [2026-12-11 실측] "LNW 프로젝트별 이번 주 새 메일 건수" 가 메일함 80건 목록으로 — 프로젝트별로 세는 건 간트 메일 업무
                  '프로젝트별', '프로젝트 별', '안 한', '안한', '미회신'],
          needs: '기간(선택) / 폴더(선택) / 검색어(선택)',
          ex: '그룹웨어 오늘 메일 요약해줘' }
    ];

    // 📧 메일 폴더/안읽음 어휘 → 조회 범위. **데이터로 관리**한다(코드 정규식 금지 — CLAUDE.md).
    //    위에서부터 먼저 걸리는 항목이 이긴다. 안읽음이 폴더보다 앞 — "안읽은 받은메일"처럼
    //    둘이 같이 나오면 받은메일함은 어차피 기본값이라 안읽음 쪽을 잡아야 한다.
    window.GW_MAIL_SCOPES = window.GW_MAIL_SCOPES || [
        { kw: ['안읽은', '안 읽은', '읽지 않은', '미확인', '새 메일', '새메일'],
          folder: 'Inbox', unread: true, label: '안읽은' },
        // notIf: 보낸 쪽이 고객·협력사면 내 보낸메일함이 아니다(2026-12-15 실측 "LANDMARK 고객사 이번 달 보낸 메일")
        { kw: ['보낸메일함', '보낸 메일', '보낸메일', '내가 보낸'], folder: 'Sent',   label: '보낸', notIf: '(고객|고객사|거래처|협력사|업체|바이어)[^\\n]{0,15}보낸' },
        { kw: ['임시보관함', '임시 보관', '임시저장 메일'],          folder: 'Drafts', label: '임시보관' },
        { kw: ['휴지통', '삭제한 메일'],                            folder: 'Trash',  label: '휴지통' },
        { kw: ['받은메일함', '받은 메일함', '받은 메일'],            folder: 'Inbox',  label: '받은' }
    ];

    // 📅 기간 어휘 → 날짜 범위. **데이터로 관리**한다(코드 정규식에 박지 말 것 — CLAUDE.md).
    //    위에서부터 먼저 걸리는 항목이 이긴다(긴 표현을 앞에).
    //    ⚠️ kind를 쓰는 이유: "지난주"를 `days: 14` 롤링으로 바꾸면 **이번 주 글이 섞인다.**
    //       달력 주(월~일)로 끊어야 사용자가 생각하는 "지난주"와 같아진다.
    window.GW_PERIOD_WORDS = window.GW_PERIOD_WORDS || [
        { kw: ['지난주', '저번주', '지난 주', '전주'],   kind: 'lastWeek',  label: '지난주' },
        { kw: ['이번주', '금주', '이번 주'],             kind: 'thisWeek',  label: '이번주' },
        { kw: ['어제', '전날'],                          kind: 'yesterday', label: '어제' },
        { kw: ['오늘', '금일'],                          kind: 'today',     label: '오늘' },
        { kw: ['지난달', '저번달'],                       kind: 'lastMonth', label: '지난달' },
        { kw: ['이번달', '당월', '이번 달'],              kind: 'thisMonth', label: '이번달' },
        { kw: ['한달', '한 달'],                          kind: 'days', days: 31, label: '최근 한 달' },
        { kw: ['보름', '2주', '이주'],                   kind: 'days', days: 15, label: '최근 2주' }
    ];

    // 기간 어휘/숫자를 **명시적인 from~to 날짜**로 바꾼다. 서버에 기간 필터가 없어
    // 범위를 코드가 책임져야 하므로, 여기서 한 번만 계산해 백엔드에 넘긴다.
    window._gwPeriodRange = function (text, fallbackDays) {
        var q = String(text || '');
        var pad = function (n) { return (n < 10 ? '0' : '') + n; };
        var ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
        var today = new Date(); today.setHours(0, 0, 0, 0);
        var mk = function (from, to, label) { return { from: ymd(from), to: ymd(to), label: label }; };
        // 월요일 시작 — 일요일(getDay()==0)은 그 주의 7번째 날이다
        var monday = function (base) {
            var d = new Date(base); var dow = d.getDay(); var back = (dow === 0) ? 6 : (dow - 1);
            d.setDate(d.getDate() - back); return d;
        };

        // ① "최근 N일" / "N일" 처럼 숫자가 직접 적힌 경우가 어휘표보다 우선
        var m = q.match(/(\d{1,3})\s*일/);
        if (m) {
            var n = parseInt(m[1], 10);
            if (n >= 1 && n <= 365) {
                var f = new Date(today); f.setDate(f.getDate() - (n - 1));
                return mk(f, today, '최근 ' + n + '일');
            }
        }
        // ② 어휘표
        var list = window.GW_PERIOD_WORDS || [];
        for (var i = 0; i < list.length; i++) {
            for (var j = 0; j < list[i].kw.length; j++) {
                if (q.indexOf(list[i].kw[j]) < 0) continue;
                var it = list[i], a, b;
                if (it.kind === 'lastWeek') {
                    b = monday(today); b.setDate(b.getDate() - 1);          // 지난주 일요일
                    a = new Date(b); a.setDate(a.getDate() - 6);            // 지난주 월요일
                    return mk(a, b, it.label);
                }
                if (it.kind === 'thisWeek')  return mk(monday(today), today, it.label);
                if (it.kind === 'yesterday') { a = new Date(today); a.setDate(a.getDate() - 1); return mk(a, a, it.label); }
                if (it.kind === 'today')     return mk(today, today, it.label);
                if (it.kind === 'lastMonth') {
                    a = new Date(today.getFullYear(), today.getMonth() - 1, 1);
                    b = new Date(today.getFullYear(), today.getMonth(), 0);  // 지난달 마지막 날
                    return mk(a, b, it.label);
                }
                if (it.kind === 'thisMonth') return mk(new Date(today.getFullYear(), today.getMonth(), 1), today, it.label);
                a = new Date(today); a.setDate(a.getDate() - ((it.days || 7) - 1));
                return mk(a, today, it.label);
            }
        }
        // ③ 기간 표현이 없으면 기본값
        var fd = fallbackDays || 7;
        var d0 = new Date(today); d0.setDate(d0.getDate() - (fd - 1));
        return mk(d0, today, '최근 ' + fd + '일');
    };

    // ⚠️ [2026-10-20] `notKw`(제외 어휘) 지원 추가. 왜 필요했나 — 실측으로 확인한 사고:
    //    "새 메일 **보내**줘", "회사 메일**로 보내**줘"가 전부 gw_mail_recent(조회)에 걸려
    //    04h 메일 다이제스트가 돌고 **발송이 아예 실행되지 않았다**. "사내 공지 **등록**해줘"도
    //    같은 식으로 게시판 조회로 샜다. 원래 방어는 "kw에 '보내'를 안 넣는다"였지만,
    //    kw가 문장의 **앞부분**만 맞아도 걸리기 때문에 그걸로는 막히지 않는다.
    //    → 긍정 어휘(kw)만으로는 부족하고, **아니라는 신호(notKw)도 데이터로** 있어야 한다.
    //    판정 순서: notKw가 하나라도 걸리면 그 즉시 false(kw는 보지도 않는다).
    // ⚠️ [2026-10-20] 매칭을 **토큰 순서 + 짧은 간격**으로 바꿨다. 왜 —
    //    부분문자열 비교는 어휘의 토큰이 붙어 있어야만 걸려서, 한국어 조사가 끼면 놓쳤다:
    //      "게시판 새 글 있어?" ✅ / "게시판**에** 새 글 있어?" ❌
    //      "메일함 열어줘"      ✅ / "메일함**을** 열어줘"      ❌
    //      "기안 등록해줘"      ✅ / "기안**을** 등록해줘"      ❌
    //    조사 변형을 kw에 쌓는 건 띄어쓰기 변형과 같은 이유로 끝이 없다 — 코드가 흡수한다.
    //
    //    규칙: 공백 제거본에서 kw의 토큰이 **순서대로** 나타나고, 이웃 토큰 사이 간격이
    //    GAP 이내여야 한다. 2자면 조사 '에/을/를/의/로/가/은/는'(1자)과 '에서/으로/에는'(2자)
    //    을 흡수하고, 그보다 벌어진 건 **다른 이야기**로 본다.
    //    ⚠️⚠️ **GAP을 키우면 전혀 다른 질문이 걸린다.** "게시판 목록에서 글 찾아줘"처럼
    //      도구 루프(js/40)가 더 잘하는 질문을 04h가 빼앗고, 모호한 "승인원" 요청을 되묻지
    //      않고 그룹웨어 기안으로 끌어오던 실사용 사고가 재발할 수 있다. 늘리기 전에
    //      반드시 그 두 경계를 다시 재 볼 것(2026-10-20에 2자로 실증해 정했다).
    var GW_KW_GAP = 2;

    // 한 어휘가 문장에 걸리는지. 다른 매처에서도 쓸 수 있게 노출한다(검증·재사용).
    window._qaKwSeqHit = function (text, kw, gap) {
        var q = String(text || '').toLowerCase().replace(/\s+/g, '');
        var toks = String(kw || '').toLowerCase().split(/\s+/).filter(function (t) { return t; });
        if (!toks.length) return false;
        if (toks.length === 1) return q.indexOf(toks[0]) >= 0;   // 한 토큰이면 간격 개념이 없다
        var g = (typeof gap === 'number') ? gap : GW_KW_GAP;
        // 첫 토큰의 **모든 출현**을 앵커로 시도한다 — 앞쪽 출현에서 실패해도 뒤쪽에서 성립할 수 있다.
        for (var s = q.indexOf(toks[0]); s >= 0; s = q.indexOf(toks[0], s + 1)) {
            var from = s + toks[0].length, ok = true;
            for (var i = 1; i < toks.length; i++) {
                var at = q.indexOf(toks[i], from);
                if (at < 0 || at - from > g) { ok = false; break; }
                from = at + toks[i].length;
            }
            if (ok) return true;
        }
        return false;
    };

    window._gwCapKwHit = function (text, capId) {
        var cap = (window.GW_CAPABILITIES || []).find(function (c) { return c.id === capId; });
        if (!cap) return false;
        var hit = function (k) { return window._qaKwSeqHit(text, k); };
        if ((cap.notKw || []).some(hit)) return false;   // notKw도 같은 규칙(걸리면 더 안전한 쪽)
        return cap.kw.some(hit);
    };

    // 그 기능을 **특정하는** 말이 있는가 — 결정론으로 바로 실행해도 되는지의 판단 기준.
    // strongKw 를 안 적은 기능은 기존대로 kw 만으로 판정한다(동작 안 바뀜).
    window._gwCapStrongHit = function (text, capId) {
        var cap = (window.GW_CAPABILITIES || []).find(function (c) { return c.id === capId; });
        if (!cap) return false;
        if (!cap.strongKw || !cap.strongKw.length) return window._gwCapKwHit(text, capId);
        if ((cap.notKw || []).some(function (k) { return window._qaKwSeqHit(text, k); })) return false;
        return cap.strongKw.some(function (k) { return window._qaKwSeqHit(text, k); });
    };

    // 💬 [2026-11-02 신규, 사용자 제보 "텔레그램으로 요약본 보내줘가 실행 안 된다"]
    //    "방금 그 답변을 텔레그램으로 보내줘" 어휘 — **데이터**로 관리한다(코드 정규식 금지).
    //  왜 결정론(04h)인가: 보낼 내용은 **직전 답변 전문**이다. 도구 루프(js/40)에 맡기면
    //    프롬프트에 실리는 최근 대화가 **250자로 잘려** 있어(_qaToolStepPrompt) 메일 10건
    //    표를 통째로 다시 만들 수가 없다 — 실측에선 루프가 gw_mail_send(메일 발송)를 집었고
    //    조회 태그로는 못 부르는 도구라 "지원하지 않습니다"로 끝났다.
    //  ⚠️ kw는 토큰 2개 이상으로 적는다 — `_qaKwSeqHit`이 토큰 사이 gap자까지 벌어져도 잡으므로
    //    '텔레그램 보내' 하나로 "텔레그램으로 요약본 보내줘"·"텔레그램에 좀 보내줘"까지 걸린다.
    //    조사·띄어쓰기 변형을 손으로 적지 말 것(변형 흡수는 코드가 한다).
    window.QA_TELEGRAM_SEND = window.QA_TELEGRAM_SEND || {
        gap: 8,
        kw: ['텔레그램 보내', '텔레그램 전송', '텔레그램 발송', '텔레그램 알려', '텔레그램 공유',
             '텔레그램 쏴', '텔레그램 넣어', 'telegram 보내', 'telegram 전송', 'telegram 공유'],
        // 알람 **설정**은 다른 기능이다(알람 탭) — 보내기 명령으로 가져오지 않는다.
        notKw: ['알람 설정', '알람 켜', '알람 꺼', '알람 해제', 'id 등록', '아이디 등록', '봇 토큰'],
        // "요약본만" → 답변의 🤖 요약 절만 보낸다(표 전체가 아니라)
        summaryKw: ['요약'],
        // 아래 말만 남으면 "직전 답변을 그대로 보내라"는 뜻 → 확인 없이 바로 보낸다.
        // 다른 말이 남아 있으면(예: "오늘 일정 텔레그램으로 알려줘") 무엇을 보낼지 확인을 받는다.
        filler: ['텔레그램', 'telegram', '요약본', '요약', '내용', '본문', '전문', '답변', '결과',
                 '이거', '이걸', '이것', '그거', '그걸', '그것', '위', '방금', '아까', '전체',
                 '다시', '그대로', '지금', '좀', '바로', '부탁', '보내', '전송', '발송', '알려',
                 '공유', '쏴', '넣어', '나한테', '나에게', '내게', '저한테', '저에게', '제게',
                 '본인', '나', '저', '내', '제', '메시지', '메세지', '톡', '으로', '로', '에게',
                 '한테', '에', '을', '를', '은', '는', '이', '가', '의', '도', '만', '해', '줘',
                 '주세요', '해줘', '요']
    };
    // 걸렸으면 { kw, rest, bare, summaryOnly } — rest는 어휘·filler·이름을 뗀 나머지(없으면 bare).
    //  ⚠️ 이름 제거는 호출부(04h)가 주소록 기준으로 한다(여기서 사람 이름을 알 수 없다).
    window._qaTelegramCmdHit = function (text, dropWords) {
        var cfg = window.QA_TELEGRAM_SEND || {};
        var q = String(text || '').toLowerCase();
        if (!q.trim()) return null;
        var hit = function (k) { return window._qaKwSeqHit(text, k, cfg.gap); };
        if ((cfg.notKw || []).some(hit)) return null;
        var kwHit = (cfg.kw || []).filter(hit);
        if (!kwHit.length) return null;
        var rest = q.replace(/\s+/g, '');
        // ⚠️ 긴 말부터 뗀다 — '요약'을 먼저 떼면 '요약본'이 '본'만 남아 bare 판정이 깨진다.
        (dropWords || []).concat(cfg.filler || []).slice().sort(function (a, b) {
            return String(b).length - String(a).length;
        }).forEach(function (w) {
            var ww = String(w || '').toLowerCase().replace(/\s+/g, '');
            if (ww) rest = rest.split(ww).join('');
        });
        rest = rest.replace(/[^0-9a-z가-힣]/g, '');
        return { kw: kwHit[0], rest: rest, bare: rest.length === 0,
                 summaryOnly: (cfg.summaryKw || []).some(function (w) { return q.indexOf(w) >= 0; }) };
    };

    window.APP_CAPABILITIES = window.APP_CAPABILITIES || [
        { id: 'mail_draft',  title: '메일 작성/발송(AI 문답 초안 → 확인 → 발송)', kw: ['메일 보내', '메일로 보내', '메일 작성', '메일 발송', '이메일 보내'], how: 'AI 문답 [[ACTION:MAIL_DRAFT]] → SEND_MAIL' },
        { id: 'gantt_add',   title: 'Gantt 업무 추가(초안 → 확인)',              kw: ['간트에 추가', '간트에 등록', '업무 추가', '업무 등록', 'gantt에 추가'], how: 'AI 문답 GANTT_ADD_DRAFT → APPLY_GANTT_ADD' },
        { id: 'gantt_edit',  title: 'Gantt 업무 수정(초안 → 확인)',              kw: ['업무 수정', '일정 변경', '담당자 변경', '상태 변경', '마감일 변경'], how: 'AI 문답 GANTT_EDIT_DRAFT → APPLY_GANTT_EDIT' },
        // 💬 [2026-11-02] "텔레그램으로 보내줘" — 직전 답변(표·요약 포함)을 내 텔레그램으로.
        //    어휘는 QA_TELEGRAM_SEND(위)에 있고, 여기 kw는 "이 기능이 있나?" 판정용이다.
        { id: 'telegram_send', title: '직전 답변을 텔레그램으로 보내기', kw: ['텔레그램으로 보내', '텔레그램 보내', '텔레그램으로 전송', '텔레그램 공유'], how: 'AI 문답에 "텔레그램으로 보내줘" → 직전 답변을 텔레그램으로 발송(상대 지정 시 확인 1회). 수신자는 주소록 텔레그램 ID, 없으면 알람 설정의 기본 Chat ID' },
        { id: 'alarm',       title: '알람 설정/해제(업무별)',                  kw: ['알람 설정', '알람 켜', '알람 꺼', '알람 해제'], how: 'AI 문답 SET_ALARM / CLEAR_ALARM' },
        // 📔 [2026-11-04] 일일 업무보고(js/59) — 사이드바 Daily Report 탭 + 어디서든 열리는 모달.
        //    초안은 메일 분석이 써 둔 [핵심내용]/[To do] 를 꺼내 채운다(AI 호출 없음).
        { id: 'daily_report', title: '일일 노트 작성/조회',                     kw: ['일일 노트', '일일노트', '업무 플래너', '일일보고', '일일 보고', '일일업무보고', '데일리 보고', '오늘 보고', '일보'], how: '사이드바 업무 플래너 → 일일 노트 → [✏️ 내 노트 쓰기] (사람 × 날짜 파일 1개로 NAS 저장)' },
        { id: 'notice',      title: '공지 등록',                                 kw: ['공지 등록', '공지 올려', '공지사항'], how: 'AI 문답 NOTICE_DRAFT → REGISTER_NOTICE' },
        { id: 'project_open',title: '다른 프로젝트 조회/열기',                    kw: ['다른 프로젝트', '프로젝트 열어', '프로젝트 전환'], how: 'AI 문답 질문 대상 선택 / OPEN_PROJECT_TO_EDIT' },
        { id: 'inbox',       title: '업무 보관함 → 프로젝트 배분(다중 선택)',      kw: ['보관함', '다른 프로젝트로 전송', '배분'], how: 'AI 업무 보관함 [다른 프로젝트로 전송]' },
        { id: 'excel_save',  title: '조회 결과 엑셀 저장(C:\\SAP_DMS\\SAP조회)',   kw: ['엑셀로 저장', '엑셀 출력', '엑셀로 출력'], how: 'AI 문답 SAP 엑셀 내보내기(로컬 명령)' },
        // 🔑 [2026-10-20] 그룹웨어 로그인도 앱 기능이다 — 이게 없어서 "그룹웨어 로그인"이
        //    미구현 기능 요청으로 잡히고, AI는 "IT 지원 부서에 문의하세요"라고 답했다.
        //    상태 조회 자체는 QA_TOOLS의 gw_status 도구가 한다(js/40).
        //    ⚠️ 어휘는 **전부 '그룹웨어'/'다우오피스'/'gw'로 한정한다.** 맨 '로그인'·'세션
        //    만료'·'로그인 풀렸' 같은 말은 SAP 로그인(🔑 같은 모달, js/36)과 공유하는
        //    단어다 — 어느 쪽인지 안 밝힌 질문을 이쪽으로 끌어오면 "승인원"이 SAP 표지와
        //    그룹웨어 기안 사이에서 샜던 것과 같은 사고가 난다. 모호하면 되묻는 게 맞다.
        //    띄어쓰기 변형은 적지 않는다 — _qaMatchAppCapabilities가 흡수한다.
        { id: 'gw_login',    title: '그룹웨어 로그인(🔑 등록 → 명령 시 1회 자동 로그인)',
          kw: ['그룹웨어 로그인', '그룹웨어 로그아웃', '그룹웨어 로긴', '그룹웨어 접속',
               '그룹웨어 연결', '그룹웨어 세션', '그룹웨어 인증', '그룹웨어 계정',
               '그룹웨어 상태', '그룹웨어 끊', '그룹웨어 풀렸', '그룹웨어 안 돼',
               '그룹웨어 들어가', '그룹웨어 붙어',
               '다우오피스 로그인', '다우오피스 접속', '다우오피스 연결', 'gw 로그인'],
          how: 'AI 문답 창 🔑에서 아이디·비밀번호 저장(DPAPI) → 그룹웨어 명령 시 _gwEnsureLogin이 1회 자동 로그인(실패해도 재시도 안 함). 상태 확인은 gw_status 도구.' }
    ];
    // ⚠️ [2026-10-20] 띄어쓰기를 무시해 비교한다 — `_sapCapKwHit`/`_gwCapKwHit`와 같은 방식.
    //    그전까지 **여기만** 생짜 `q.indexOf(k)`여서, 같은 말을 붙여 쓰면("그룹웨어로그인")
    //    못 잡았다. 그래서 항목마다 띄어쓰기 변형을 손으로 적어 넣고 있었다 —
    //    어휘는 데이터로 두고 **변형 흡수는 코드가** 한다(하드코딩 지양).
    //    세 매처가 같은 규칙을 쓰므로, 하나를 고치면 나머지도 같이 볼 것.
    window._qaMatchAppCapabilities = function (text) {
        var q = String(text || '').toLowerCase(), out = [];
        var qFlat = q.replace(/\s+/g, '');
        window.APP_CAPABILITIES.forEach(function (c) {
            var m = 0;
            c.kw.forEach(function (k) {
                var kk = String(k).toLowerCase();
                if (q.indexOf(kk) >= 0 || qFlat.indexOf(kk.replace(/\s+/g, '')) >= 0) m++;
            });
            if (m > 0) out.push({ id: c.id, title: c.title, score: Math.min(1, Math.round(m / 2 * 100) / 100) });
        });
        return out.sort(function (a, b) { return b.score - a.score; });
    };
    window._qaAppCapabilityCompactJson = function () {
        return JSON.stringify(window.APP_CAPABILITIES.map(function (c) { return { id: c.id, title: c.title, how: c.how }; }));
    };

    // 연결(chain) 의도 — "SAP 조회한 결과를 메일로/프로젝트에 등록" 같이 로컬 명령의 결과를 다른 기능으로 이어 달라는 표현.
    // 로컬 명령(엑셀 저장·패턴 조회 등)은 앞부분만 처리하고 뒷부분을 조용히 무시했다 — 그 뒷부분을 감지해 적립하는 데 쓴다.
    window.QA_CHAIN_INTENTS = window.QA_CHAIN_INTENTS || [
        { id: 'mail',     label: '메일로 보내기',            labelEn: 'Send by email',        re: /(메일|이메일|e-?mail)\s*(로|을|를)?\s*(좀\s*)?(보내|전송|발송|첨부)|(보내|전송|발송).{0,6}(메일|이메일)|메일로/i },
        { id: 'register', label: '프로젝트/Gantt에 등록',    labelEn: 'Register to project/Gantt', re: /(프로젝트|간트|gantt|업무\s*보관함).{0,10}(등록|추가|반영|올려|넣어)(?!\s*(요청서|신청서|의뢰서|요청\s*서|신청\s*서))/i },   // [2026-12-14] 'JIRA 프로젝트 등록 요청서'·'프로젝트코드 등록 신청서' 는 결재 양식 이름이다
        { id: 'notify',   label: '알람/공지로 연결',          labelEn: 'Link to alarm/notice', re: /(알람|공지|텔레그램|telegram).{0,8}(등록|설정|보내|올려|알려\s*줘)/i }
    ];
    // ⭐ [2026-09-23 신규] 앱 범위 밖 주제 카탈로그 — AI를 부르지 않고 즉답할 질문들.
    //    근거(Phase 10 학습 자료 digest_20260923): "오늘 날씨 확인해줘"가 재질문 4회로 1위권
    //    클러스터였다. AI가 매번 "인터넷 검색을 이용하세요"라고 답했는데, 사람 입장에선 답이
    //    아니라서 계속 다시 물었고 그때마다 AI 호출(=하루 할당량)이 소진됐다.
    //    → 이런 주제는 "못 한다"가 이미 확정된 사실이므로, 데이터로 적어 두고 즉시 답한다.
    //    ⚠️ 하드코딩이 아니라 카탈로그다 — 새 주제가 생기면 여기 한 줄만 추가하고,
    //       반대로 앱이 그 기능을 갖게 되면 이 줄을 지우면 된다(코드는 그대로).
    //    오탐 방지: kw가 실제 업무 맥락(자재번호·#G·프로젝트/SAP 단어)과 같이 오면 발동하지 않고,
    //    질문이 짧을 때(기본 30자 이하)만 본다 — "날씨 때문에 납기 지연" 같은 문장은 통과시킨다.
    window.QA_OUT_OF_SCOPE = window.QA_OUT_OF_SCOPE || [
        { id: 'weather', kw: ['날씨', '기온', '미세먼지', '비 와', '비와', 'weather'],
          ko: '날씨는 이 앱이 다루지 않습니다 — 프로젝트 데이터·SAP·메일만 조회할 수 있어서 인터넷 날씨 서비스를 이용해주세요.',
          en: 'Weather is out of scope — this app only looks at project data, SAP and mail. Please use a weather service.' },
        { id: 'market', kw: ['환율', '주식', '주가 알려', '주가 얼마', '주가지수', '주식 시세', '코스피', '비트코인'],
          ko: '환율·시세는 이 앱이 다루지 않습니다 — 프로젝트 데이터·SAP·메일만 조회할 수 있습니다.',
          en: 'Exchange rates and market prices are out of scope — this app only looks at project data, SAP and mail.' },
        { id: 'news', kw: ['뉴스', '오늘 이슈', '속보'],
          ko: '뉴스는 이 앱이 다루지 않습니다 — 프로젝트 데이터·SAP·메일만 조회할 수 있습니다.',
          en: 'News is out of scope — this app only looks at project data, SAP and mail.' }
    ];
    // 이 단어들이 같이 있으면 "업무 맥락"으로 보고 범위 밖 판정을 하지 않는다
    // [2026-12-11 실측] "환율 오르면 우리 재료비에 어떤 영향" — 시세를 묻는 게 아니라 영향을 추론하는 질문인데 '환율' 로 막혔다. 원가·영향 말이 있으면 AI 로
    var _OOS_WORK_HINT = /#?G\d|\d{5,}|자재|재료비|원가|단가|판가|프로젝트|업무|일정|간트|gantt|sap|메일|발주|구매|재고|알람|공지|보고|영향|미치|대응|리스크|전망|우리/i;

    /** 범위 밖 질문이면 즉답 문구를, 아니면 null. (AI 호출 전에 확인) */
    window._qaOutOfScopeAnswer = function (text) {
        var q = String(text || '').trim();
        if (!q || q.length > 30) return null;          // 긴 문장은 업무 맥락일 가능성이 커서 건드리지 않음
        if (_OOS_WORK_HINT.test(q)) return null;
        var en = window._currentLang === 'en';
        for (var i = 0; i < window.QA_OUT_OF_SCOPE.length; i++) {
            var t = window.QA_OUT_OF_SCOPE[i];
            for (var j = 0; j < t.kw.length; j++) {
                if (q.toLowerCase().indexOf(String(t.kw[j]).toLowerCase()) !== -1) {
                    // 💡 [2026-11-16 사용자 요청] "그래도 물어보고 싶다"는 선택은 본인 몫으로 남긴다 —
                    //    분류 선택 상자에서 "💡 추론"을 고르거나 "#추론 " 접두어를 쓰면 이 즉답을
                    //    건너뛰고 AI가 실제로 답한다(04h `_qaOosForced` 가드).
                    // 🔴 [2026-11-17 실측 확정] 추론 모드로 넘어가도 날씨처럼 실시간 정보가 필요한
                    //    질문은 "Grounding with Google Search"가 필요한데, 이 기능 자체가 무료
                    //    등급 키엔 할당량 0으로 막혀 있다(구글 정책 — 코드로 못 푸는 제약). 겪어보고
                    //    당황하지 않게 미리 적어 둔다(gas/Code.gs `callGemini_`가 실제로 거부되면
                    //    같은 안내를 답변에도 또 붙인다).
                    return (en ? t.en : t.ko) + (en
                        ? '\n\n(Answered without calling the AI — this saves your daily quota. Want an answer anyway? Pick "💡 General" in the 🏷 Type box above the input, or start your question with "#general ", then ask again. Note: real-time info like weather needs Google Search grounding, which free-tier API keys don\'t have quota for by Google policy — it only works on a paid-tier key.)'
                        : '\n\n(AI를 부르지 않고 바로 답했습니다 — 하루 사용량을 아끼기 위함입니다. 그래도 답을 듣고 싶으면 입력창 위 🏷 분류 상자에서 "💡 추론"을 고르거나, 질문 앞에 "#추론 "을 붙여 다시 물어보세요. 단, 날씨처럼 실시간 정보가 필요한 질문은 추론 모드로도 못 받을 수 있습니다 — 그 기능(Google 웹검색 연동)은 구글 정책상 무료 등급 키엔 할당량이 0이라 유료 등급 키에서만 됩니다.)');
                }
            }
        }
        return null;
    };

    window._qaDetectChain = function (text) {
        var q = String(text || '');
        return window.QA_CHAIN_INTENTS.filter(function (c) { return c.re.test(q); }).map(function (c) { return { id: c.id, label: c.label, labelEn: c.labelEn }; });
    };

    /** 같은 종류의 요청 시그니처 — 받는 사람·자재번호처럼 요청마다 달라지는 값에 흔들리지 않게, 가능하면 "연결 종류 + 매칭된 기능 id"로 만든다.
     *  (단어 기반 시그니처는 "박용훈에게 메일"과 "김철수에게 메일"을 다른 요청으로 갈랐다.) 매칭이 없으면 단어 기반으로 폴백. */
    window._qaSigFor = function (maskedQ, caps, chainIds) {
        var ids = (caps || []).filter(function (c) { return c.score >= 0.3; }).slice().sort(function (a, b) { return b.score - a.score || (a.id < b.id ? -1 : 1); })
            .slice(0, 2).map(function (c) { return c.id; }).sort().join('+');
        if (chainIds && chainIds.length) return 'chain:' + chainIds.slice().sort().join('+') + (ids ? '|' + ids : '');
        if (ids) return 'cap:' + ids;
        return window._qaIntentSig ? window._qaIntentSig(maskedQ) : '';
    };
})();
