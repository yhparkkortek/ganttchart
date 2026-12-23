// ═══════════════════════════════════════════════════════════════════
// 🧱 [2026-10-15 신규] BOM 탭 — Customer SPEC과 M.C Table 사이.
//    SAP ZPP033(단일)/ZPP038(복수) "BOM 전개"를 조회해 모델(제품구분자)별로 보관한다.
//
//  설계 근거(실측 2026-10-15, 자재 502572 / 플랜트 1000):
//   · `/sap-bom`은 이미 있던 엔드포인트 — 새로 만들지 않고 그대로 쓴다(sap_bridge_32.fetch_bom).
//   · 결과는 `source:'grid'`일 때 **탭 구분 텍스트 표**로 온다(메타헤더 → 빈 줄 → 헤더행 → 데이터행).
//     컬럼: STUFE IDNRK OJTXP MMSTA MENGE MMEIN WGBEZ60 MTSTB (레이아웃 /STD_MC 기준)
//   · STUFE 포맷이 `[ 1     ]` / `[   2   ]` — **대괄호 안 숫자 위치가 레벨**이라 숫자만 뽑으면 된다.
//   · 다단계(explosion=multi)는 정상 동작 확인: single 68행 → multi 239행(레벨2가 170행).
//     깊이 우선 순서라 `[1]` 뒤에 붙는 `[2]`들이 그 자식 — 접기/펴기로 재구성 가능.
//   · STUFE가 빈 행이 두 종류 섞여 온다: **맨 앞 1행 = 모체 자재 자신**, **맨 끝 몇 행 = 단위별 합계**.
//     둘 다 일반 구성품이 아니므로 분리해서 다룬다.
//   · `_sap_dump_grid`는 500행 상한이라 초과 시 `... (총 N행 중 500행만 표시)` 한 줄이 붙는다 →
//     파싱에서 걸러내고 사용자에게 "잘렸음"을 공개한다(조용히 삼키지 말 것 — CLAUDE.md).
//   · 간헐적으로 `source:'fields'`(선택화면을 읽음)가 나온다 — 고정 sleep 기반 네비게이션의 한계.
//     그래서 grid가 아니면 1회 자동 재시도한다.
//
//  컬럼 라벨은 `window._SAP_FIELD_LABEL_MAP`(js/04h), 순서는 `window.SAP_RESULT_LAYOUT.bom`(js/32)
//  — 둘 다 데이터라 레이아웃이 바뀌어도 이 파일은 손대지 않는다(CLAUDE.md "규칙은 데이터로").
//
//  모델(제품구분자)은 M.C Table과 **같은 체계**를 그대로 쓴다(getMcUnits/mcActiveUnit/mcSwitchUnit)
//  — BOM 전용 모델 목록을 따로 만들지 않는다. 저장은 tabData.bomByUnit[unit].
// ═══════════════════════════════════════════════════════════════════

(function () {
    'use strict';

    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var _esc = function (v) { return window.escapeHtml ? window.escapeHtml(String(v == null ? '' : v)) : String(v == null ? '' : v); };

    // 🧱 표 컬럼 정의(데이터) — 순서/헤더/폭을 여기서만 고친다.
    //    ZPP033이 주는 컬럼: IDNRK OJTXP MMSTA MENGE MMEIN WGBEZ60 (MTSTB는 MMSTA와 중복이라 제외)
    //    ZMM009 보강으로 붙는 컬럼: ZTEXT(자재내역2) STPRS1·PEINH1(→단가) MFRPN(제조사) FERTH(담당자)
    //    `_UNITPRICE`는 STPRS1÷PEINH1로 계산하는 가상 컬럼.
    //  폭은 "글자수가 고정인 열"(구성부품 6자리·담당자·수량·단위·상태)을 최대한 좁혀서,
    //  40자가 반드시 다 보여야 하는 구성부품내역(310px)과 맨 끝 비고가 같이 들어가게 맞췄다.
    //  비고는 폭을 지정하지 않아 남는 공간을 그대로 가져간다(가로 스크롤 없이 항상 보이게).
    //  🆕 [2026-10-16] 구성부품내역·자재내역2는 데이터 칸만 왼쪽 정렬(`align:'left'`) —
    //  헤더는 `thS`가 가운데 정렬이라 그대로 유지된다(사용자 요청 "헤더는 제외").
    var BOM_COLUMNS = [
        { key: 'IDNRK',      ko: '구성부품',     en: 'Component',     w: '60px',  mono: true },
        { key: 'OJTXP',      ko: '구성부품내역', en: 'Description',   w: '220px', nowrap: true, align: 'left' },
        { key: 'ZTEXT',      ko: '자재내역2',    en: 'Description 2', w: '100px', nowrap: true, align: 'left' },
        { key: '_LOC',       ko: 'Loc.',         en: 'Loc.',          w: '46px',  loc: true },
        { key: 'MENGE',      ko: '수량',         en: 'Qty',           w: '48px',  align: 'right' },
        { key: 'MMEIN',      ko: '단위',         en: 'Unit',          w: '36px',  align: 'center' },
        { key: '_UNITPRICE', ko: 'KRW',          en: 'KRW',           w: '78px',  align: 'right' },
        { key: '_USD',       ko: 'USD',          en: 'USD',           w: '74px',  align: 'right', usd: true },
        { key: 'MMSTA',      ko: '상태',         en: 'Status',        w: '40px',  align: 'center' },
        { key: 'WGBEZ60',    ko: 'Group2',       en: 'Group2',        w: '118px', nowrap: true },
        { key: 'MFRPN',      ko: '제조사',       en: 'Manufacturer',  w: '92px',  nowrap: true },
        { key: 'FERTH',      ko: '담당자',       en: 'Person',        w: '72px',  nowrap: true }
    ];

    // ── USD 환산 환율 ──────────────────────────────────────────────────
    //  ⚠️ [2026-10-16 실측] SAP 표준가격(STPRS1)은 전사 통화(KRW) 고정이고 ZMM009 119개 컬럼에
    //    통화 컬럼이 아예 없다 — 그래서 USD는 SAP에서 받는 값이 아니라 **환율로 나눠 계산**한다.
    //    기본값은 AI 문답 BOM 옵션의 기준환율 기본값(js/04h, 1360)과 맞췄다. 사람이 고치면
    //    localStorage에 남아 두 BOM 표(메인 탭·전자부품 서브뷰)가 같은 값을 쓴다.
    var USD_RATE_KEY = 'gantt_bom_usd_rate';
    var USD_RATE_DEFAULT = 1360;
    //  💱 [2026-12-22] 이제 환율은 헤더 칩(js/141 `_fxRate`) 하나 — BOM 칸을 고치면 그 값을 고정한다(모든 문서 같이).
    window._bomUsdRate = function () {
        if (typeof window._fxRate === 'function') return window._fxRate();
        var v = 0;
        try { v = parseFloat(localStorage.getItem(USD_RATE_KEY) || ''); } catch (e) {}
        return isFinite(v) && v > 0 ? v : USD_RATE_DEFAULT;
    };
    window._bomSetUsdRate = function (el) {
        var v = parseFloat(String(el && el.value || '').replace(/,/g, ''));
        if (isFinite(v) && v > 0 && typeof window._fxSetManual === 'function') {
            if (Math.abs(v - window._fxRate()) > 1e-9) window._fxSetManual(v);   // 다시 그리기는 js/141 이
            return;
        }
        if (isFinite(v) && v > 0) { try { localStorage.setItem(USD_RATE_KEY, String(v)); } catch (e) {} }
        if (window.bomRender) window.bomRender();
        if (window._elecBomType && window._elecBomRender) window._elecBomRender();
    };

    // USD 값과 표시 자리수 — 화면과 엑셀이 같은 반올림을 쓰도록 한 곳에서 정한다.
    //  기본 소수 2자리. 2자리로는 `0.00`이 되어 버리는 작은 값만 유효숫자가 보일 때까지
    //  자릿수를 늘린다(사용자 요청: `$0.000289` → 반올림 `$0.00029`).
    var _usdParts = function (row) {
        var s = String(row.STPRS1 == null ? '' : row.STPRS1).trim();
        if (!s) return null;
        var krw = parseFloat(s.replace(/,/g, ''));
        if (!isFinite(krw)) return null;
        var unit = parseInt(row.PEINH1 || '1', 10) || 1;
        var v = (krw / unit) / window._bomUsdRate();
        if (!isFinite(v)) return null;
        if (v === 0) return { v: 0, d: 2 };
        if (parseFloat(v.toFixed(2)) !== 0) return { v: v, d: 2 };
        return { v: v, d: Math.min(8, Math.ceil(-Math.log10(Math.abs(v))) + 1) };
    };
    var _usdCell = function (row) {
        var p = _usdParts(row);
        if (!p) return '';
        var s = p.v.toFixed(p.d);
        if (p.d > 2) s = s.replace(/0+$/, '').replace(/\.$/, '');  // 늘린 자리의 끝 0은 지운다
        return '$' + s;
    };
    // 엑셀은 숫자로 넣어 계산이 되게 한다(표시와 같은 자리수로 반올림).
    var _usdNum = function (row) {
        var p = _usdParts(row);
        return p ? parseFloat(p.v.toFixed(p.d)) : '';
    };

    // ── 헤더 클릭 정렬 ─────────────────────────────────────────────────
    //  `st._sort = {key, dir}` 이면 그 열 기준으로 정렬하고, null이면 SAP이 준 원래
    //  순서(계층 트리/레벨 블록)로 돌아간다. 레벨 헤더가 "초기값으로 되돌리기" 역할을 한다.
    //  ⚠️ [2026-11-18 사용자 제보] 계층이 정상인 동안은 정렬도 모자 관계를 보존한다 —
    //  **형제(같은 부모 밑)끼리만** 정렬값으로 다시 줄 세우고, 부모 바로 다음에 그 자식들이
    //  오는 건 그대로 둔다(`_bomVisibleWalk`). 예전엔 전체를 평면 정렬해서 부모·자식이 각자
    //  정렬값대로 흩어졌다. 계층이 이미 깨진 응답(ALV 정렬)에서만 모자 관계 자체가 의미 없으니
    //  기존처럼 완전 평면 정렬로 폴백한다.
    var _sortVal = function (st, r, c) {
        if (c.key === '_UNITPRICE') {
            var p = parseFloat(String(r.STPRS1 || '').replace(/,/g, ''));
            var u = parseInt(r.PEINH1 || '1', 10) || 1;
            return isFinite(p) ? p / u : null;
        }
        if (c.usd) { var q = _usdParts(r); return q ? q.v : null; }
        if (c.key === 'MENGE') {
            var m = parseFloat(String(r.MENGE || '').replace(/,/g, ''));
            return isFinite(m) ? m : null;
        }
        if (c.loc) return _locOf(st, r) || '';
        return r[c.key] || '';
    };
    // ⚠️⚠️ [2026-11-05 사용자 제보 "모 품목·자 품목 연결이 뒤죽박죽"] 계층(모자 관계)이 성립하는지를
    //   **저장된 플래그가 아니라 행에서 직접** 판정한다. 파서는 2026-10-20부터 `hierarchyOk`를
    //   계산하고 있었고 렌더러도 그걸 읽고 있었는데, **정작 조회가 그 값을 store에 안 실어 줘서**
    //   화면에선 항상 `undefined`(= "계층 정상")였다 — 그래서 ALV에 정렬이 걸린 응답을 받아도
    //   경고 한 줄 없이 **남의 부모 밑에 자식을 그렸다**(조용한 오답). 같은 실수를 또 하지 않도록,
    //   판정은 한 곳에서 `st.rows`를 보고 그 자리에서 한다(이미 저장된 옛 프로젝트 파일도 같이 고쳐짐).
    //   정상(깊이 우선)이면 ① 첫 데이터가 레벨1, ② 레벨이 한 번에 2 이상 깊어지지 않는다.
    window._bomHierarchyOk = function (rows) {
        var firstDataLevel = 0, ok = true, prevLevel = 0;
        (rows || []).forEach(function (r) {
            if (typeof r._level !== 'number') return;
            if (!firstDataLevel) { firstDataLevel = r._level; if (r._level !== 1) ok = false; }
            else if (r._level > prevLevel + 1) ok = false;
            prevLevel = r._level;
        });
        return ok;
    };
    window._bomHierOk = function (st) {
        return (!st || !st.rows) ? true : window._bomHierarchyOk(st.rows);
    };
    // 계층이 깨졌을 때의 "뷰 상태" — 레벨 블록으로만 묶는다(bomRender의 폴백 렌더와 같은 규칙).
    // ⚠️ 이 모드에서 `_collapsed` 키는 **행 인덱스가 아니라 레벨**이다(`bomToggleLevel`).
    //    트리 필터를 그대로 쓰면 레벨 2가 접혔을 때 **행 인덱스 2**가 접힌 것으로 읽혀 엉뚱한
    //    행이 엑셀에서 사라진다 — 화면과 엑셀이 조용히 어긋나는 그 사고(CLAUDE.md js/38 항목).
    // 🔍 [2026-11-24 사용자 요청] BOM 검색 — 앱 공용 규칙(js/04a `_searchMatchAll`: 낱말 AND·공백/기호 무시).
    //    검색은 **뷰 상태의 한 줄기**(`_bomVisibleWalk`/`_bomTreeRows`/`_bomLevelGroups` → `_bomVisibleRows`)
    //    안에서 거른다 — 그래서 화면 렌더 2곳과 엑셀 2곳이 손 안 대고 같이 따라온다(따로 거르면 어긋난다).
    //    낱말은 store 에 **열거 안 되는 속성**(`_searchToks`)으로 단다 — store 는 프로젝트 파일에 저장되므로
    //    검색어가 파일에 실리면 안 된다(JSON.stringify 가 건너뛴다).
    var _bomSearchToks = function (st) { return (st && st._searchToks) || []; };
    var _bomRowHit = function (st, r) {
        var toks = _bomSearchToks(st);
        if (!toks.length) return true;
        var hay = BOM_COLUMNS.map(function (c) { return c.loc ? _locOf(st, r) : (r[c.key] == null ? '' : r[c.key]); });
        hay.push((st.notes && st.notes[r.IDNRK]) || '');
        return window._searchMatchAll(hay.join(' \u0001 '), toks);
    };
    window._bomLevelGroups = function (st) {
        var byLevel = {};
        var searching = _bomSearchToks(st).length > 0;
        (st && st.rows || []).forEach(function (r) {
            if (searching && !_bomRowHit(st, r)) return;   // 계층이 깨진 모드는 모자 관계가 없으니 걸린 행만
            (byLevel[r._level] = byLevel[r._level] || []).push(r);
        });
        var levels = Object.keys(byLevel).map(Number).sort(function (a, b) { return a - b; });
        return { byLevel: byLevel, levels: levels };
    };
    var _bomLevelBlockRows = function (st) {
        var collapsed = st._collapsed || {};
        var g = window._bomLevelGroups(st), out = [];
        g.levels.forEach(function (lv) { if (!collapsed[lv]) out = out.concat(g.byLevel[lv]); });
        return out;
    };
    // 접힘을 반영한 "화면에 보이는 행" — 정렬과 무관한 순수 트리 필터.
    // ⚠️ 접힌 가지의 자식은 뺀다. 이 규칙은 bomRender / _elecBomRender 의 가시행 루프와
    //    **같아야 한다** — 한쪽만 고치면 화면과 엑셀이 조용히 어긋난다.
    var _bomTreeRows = function (st) {
        if (!st || !st.rows) return [];
        if (!window._bomHierOk(st)) return _bomLevelBlockRows(st);
        // 🔍 검색 중이면 아래 트리 걷기(_bomVisibleWalk)가 걸러 준 순서를 그대로 — 규칙을 두 벌로 두지 않는다
        if (_bomSearchToks(st).length) return (_bomVisibleWalk(st) || []).map(function (x) { return x.row; });
        var collapsed = st._collapsed || {};
        var out = [], hidden = -1;
        st.rows.forEach(function (r, i) {
            if (hidden !== -1) {
                if (r._level > hidden) return;      // 접힌 가지의 자식 → 건너뜀
                hidden = -1;
            }
            var next = st.rows[i + 1];
            var hasChild = !!(next && next._level > r._level);
            if (hasChild && collapsed[i]) hidden = r._level;
            out.push(r);
        });
        return out;
    };
    // 빈 값은 방향과 무관하게 항상 뒤로. 문자는 숫자 섞인 값을 자연 정렬(R2 < R10, 101099 < 132487).
    var _bomRowComparator = function (st, c) {
        var desc = st._sort.dir === 'desc';
        return function (x, y) {
            var a = _sortVal(st, x, c), b = _sortVal(st, y, c);
            var ae = (a === null || a === ''), be = (b === null || b === '');
            if (ae || be) return (ae && be) ? 0 : (ae ? 1 : -1);
            var r = (typeof a === 'number' && typeof b === 'number')
                ? (a - b)
                : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
            return desc ? -r : r;
        };
    };
    // ⚠️⚠️ [2026-11-18 사용자 제보 "그룹 정렬하면 하위 자재가 사라지거나 모자 관계가 풀림"]
    //   예전엔 st.rows(또는 보이는 행) **전체**를 한 번에 평면 정렬해서, 부모와 자식이 각자
    //   자기 정렬값에 따라 뿔뿔이 흩어졌다(부모는 'BD 반제품' 묶음에, 그 자식은 'HARNESS'·
    //   'TAPE' 등 전혀 다른 묶음에 — 펼쳐 보면 자식이 부모 옆이 아니라 표 반대편에 가 있었다).
    //   → 이제 **형제(같은 부모 밑에 있는 애들)끼리만** 정렬값으로 다시 줄 세우고, 부모 바로
    //   다음에 그 자식들이 오는 모자 관계 자체는 전혀 건드리지 않는다(재귀적으로 모든 깊이에).
    var _bomBuildTree = function (rows) {
        var roots = [], stack = [];
        rows.forEach(function (r, i) {
            var node = { row: r, idx: i, children: [] };
            while (stack.length && stack[stack.length - 1].level >= r._level) stack.pop();
            (stack.length ? stack[stack.length - 1].node.children : roots).push(node);
            stack.push({ level: r._level, node: node });
        });
        return roots;
    };
    var _bomSortSiblings = function (nodes, rowCmp) {
        var nodeCmp = function (a, b) { return rowCmp(a.row, b.row); };
        var ordered = nodes.slice().sort(nodeCmp);
        ordered.forEach(function (n) { if (n.children.length) n.children = _bomSortSiblings(n.children, rowCmp); });
        return ordered;
    };
    // 계층이 정상일 때 "지금 보이는 순서"를 모자 관계·접힘을 전부 반영해 만든다 — 정렬이 없으면
    // SAP 깊이우선 그대로, 있으면 위 설명대로 형제끼리만 재배열. 계층이 깨졌으면 null(호출 쪽이
    // 레벨 블록 폴백을 쓰라는 신호 — 그 경우는 모자 관계 자체가 의미 없어 기존처럼 평면 정렬한다).
    var _bomVisibleWalk = function (st) {
        if (!st || !st.rows || !window._bomHierOk(st)) return null;
        var tree = _bomBuildTree(st.rows);
        var sortCol = null;
        if (st._sort) {
            for (var k = 0; k < BOM_COLUMNS.length; k++) { if (BOM_COLUMNS[k].key === st._sort.key) { sortCol = BOM_COLUMNS[k]; break; } }
        }
        if (sortCol) tree = _bomSortSiblings(tree, _bomRowComparator(st, sortCol));
        var collapsed = st._collapsed || {};
        var out = [];
        // 🔍 검색 중: 걸린 부품 + 그 **상위 부품들**(어디에 쓰였는지 보이게)만 남기고, 접힘은 무시한다
        //    (접힌 가지 안의 부품도 찾아야 한다). 검색을 지우면 접힘 상태는 그대로 돌아온다(안 건드림).
        if (_bomSearchToks(st).length) {
            var keep = function (n) {
                var kids = n.children.filter(keep);
                n._kept = kids;
                return _bomRowHit(st, n.row) || kids.length > 0;
            };
            var roots = tree.filter(keep);
            (function walkS(nodes) {
                nodes.forEach(function (n) {
                    out.push({ row: n.row, idx: n.idx, hasChild: n._kept.length > 0, collapsed: false });
                    walkS(n._kept);
                });
            })(roots);
            return out;
        }
        (function walk(nodes) {
            nodes.forEach(function (n) {
                var hasChild = n.children.length > 0;
                var isCollapsed = hasChild && !!collapsed[n.idx];
                out.push({ row: n.row, idx: n.idx, hasChild: hasChild, collapsed: isCollapsed });
                if (hasChild && !isCollapsed) walk(n.children);
            });
        })(tree);
        return out;
    };
    // ⚠️⚠️ [2026-10-19 사용자 제보] 예전엔 `st.rows` **전체**를 정렬해서, 레벨1만 보이게
    //   접어둔 상태에서 열 머리글을 누르면 **다단계가 통째로 펼쳐지며** 정렬됐다.
    //   정렬은 보기 방식이지 펼치기 명령이 아니다 → **보이는 행만** 정렬한다.
    //   (접은 상태는 접은 대로, 펼친 상태는 펼친 대로.)
    var _sortRows = function (st) {
        if (!st || !st._sort) return null;
        if (window._bomHierOk(st)) {
            var w = _bomVisibleWalk(st);
            return w ? w.map(function (x) { return x.row; }) : null;
        }
        // 계층이 깨졌으면 모자 관계가 의미 없으니 기존처럼 전체를 평면 정렬한다.
        var c = null;
        for (var i = 0; i < BOM_COLUMNS.length; i++) {
            if (BOM_COLUMNS[i].key === st._sort.key) { c = BOM_COLUMNS[i]; break; }
        }
        if (!c) return null;
        return _bomTreeRows(st).slice().sort(_bomRowComparator(st, c));
    };
    var _sortStoreOf = function (scope) {
        return scope === 'elec' ? window._elecBomGetStore(window._elecBomType) : window._bomStore();
    };
    var _sortRerender = function (scope) {
        if (scope === 'elec') { if (window._elecBomRender) window._elecBomRender(); }
        else if (window.bomRender) window.bomRender();
    };
    window.bomSortBy = function (key, scope) {
        var st = _sortStoreOf(scope);
        if (!st) return;
        if (st._sort && st._sort.key === key) st._sort.dir = (st._sort.dir === 'asc' ? 'desc' : 'asc');
        else st._sort = { key: key, dir: 'asc' };
        _sortRerender(scope);
    };
    window.bomResetSort = function (scope) {
        var st = _sortStoreOf(scope);
        if (!st || !st._sort) return;
        st._sort = null;
        _sortRerender(scope);
    };

    // Location(설치지점) — SAP ZPP033의 `EBORT`가 원본이고, 사람이 칸을 고쳐 적은 값이 있으면
    // 그게 이긴다. EBORT는 `/LOC` 레이아웃 + "Location Information" 옵션을 켜야 들어온다
    // (실측 2026-10-16: PBA 보드에서 R96·U4·Q1·SW1처럼 PCB 부품 위치가 그대로 채워짐).
    var _locOf = function (st, row) {
        var manual = st && st.locations ? st.locations[row.IDNRK] : '';
        if (manual != null && String(manual).trim()) return manual;
        return row.EBORT || '';
    };

    // KRW 단가 표시 — 원화 기호(₩)를 붙인다($와 짝이 되게).
    var _priceCell = function (row) {
        var v = _unitPrice(row.STPRS1, row.PEINH1);
        return v ? '₩' + v : '';
    };

    var _matKey = function (v) { return String(v || '').trim().replace(/^0+/, ''); };

    // 단가 = 표준가격 ÷ 가격단위 (ZMM009 패턴 조회 표와 같은 규칙)
    var _unitPrice = function (stprs, peinh) {
        var s = String(stprs == null ? '' : stprs).trim();
        if (!s) return '';
        var p = parseFloat(s.replace(/,/g, ''));
        if (!isFinite(p)) return '';
        var u = parseInt(peinh || '1', 10) || 1;
        var val = p / u;
        return val % 1 === 0 ? val.toLocaleString('ko-KR') : val.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
    };

    // 모델 키 — 제품구분자를 안 쓰는 프로젝트는 빈 문자열('') 하나로 동작한다(M.C Table과 동일 규칙)
    window._bomActiveUnit = function () {
        var units = window.getMcUnits ? window.getMcUnits() : [];
        if (!units.length) return '';
        return window.mcActiveUnit || units[0];
    };

    window._bomStore = function (unit) {
        window.tabData = window.tabData || {};
        window.tabData.bomByUnit = window.tabData.bomByUnit || {};
        var k = unit === undefined ? window._bomActiveUnit() : unit;
        return window.tabData.bomByUnit[k] || null;
    };

    // 이 모델(제품구분자)에 대응하는 Summary 모델 카드의 KTK PN(=SAP 자재번호)을 기본 자재번호로 제안.
    // ⚠️ [2026-10-15] tabData.projectModels는 collectTabData() 시점(저장할 때)에만 갱신된다 —
    //    Summary에서 PN을 고치고 바로 BOM 탭으로 오면 저장 전이라 옛 값이 잡혔다.
    //    그래서 화면에 모델 카드가 있으면 **지금 입력돼 있는 값**을 먼저 읽는다(숨은 탭이어도 DOM엔 있음).
    var _ktkToMatnr = function (raw) {
        raw = String(raw || '').trim();
        var us = raw.indexOf('_');            // "502574_MVD>KTS320DPS01" → 앞부분이 자재번호
        return us === -1 ? raw : raw.slice(0, us);
    };
    window._bomDefaultMaterial = function (unit) {
        var cards = document.querySelectorAll('.sum-model-card');
        var card = null;
        for (var i = 0; i < cards.length; i++) {
            if ((cards[i].dataset.unitId || '') === (unit || '')) { card = cards[i]; break; }
        }
        if (!card && cards.length) card = cards[0];
        if (card) {
            var el = card.querySelector('[data-model-field="KTK"]');
            if (el && el.value.trim()) return _ktkToMatnr(el.value);
        }
        var models = (window.tabData && window.tabData.projectModels) || [];
        var m = models.find(function (x) { return (x.unitId || '') === (unit || ''); }) || models[0];
        return (m && m.KTKPN ? String(m.KTKPN).trim() : '');
    };

    // 사람이 자재번호 칸을 직접 고쳤는지(= Summary 기본값을 덮어썼는지) 모델별로 기억한다.
    // 런타임 전용 — 저장하지 않는다(프로젝트를 다시 열면 again Summary 기준으로 시작).
    window._bomManualMaterial = window._bomManualMaterial || {};
    window.bomMarkManualMaterial = function () {
        window._bomManualMaterial[window._bomActiveUnit()] = true;
    };

    // ─── SAP 응답(탭 구분 텍스트) 파싱 ─────────────────────────────────
    // 반환: { cols, parent, rows, totals, truncated, totalRows }  (표가 아니면 null)
    window._bomParseSapText = function (text) {
        var t = String(text || '').replace(/\r/g, '').trim();
        if (!t) return null;
        // 메타헤더(탭 없는 첫 덩어리) 분리 — _ganttQaFormatSapRecord와 같은 규칙
        var body = t, sp = t.indexOf('\n\n');
        if (sp !== -1 && t.slice(0, sp).indexOf('\t') === -1) body = t.slice(sp + 2);

        var truncated = false, totalRows = 0;
        var lines = body.split('\n').filter(function (l) {
            var m = l.match(/총\s*([0-9]+)\s*행\s*중\s*([0-9]+)\s*행만\s*표시/);
            if (m) { truncated = true; totalRows = Number(m[1]) || 0; return false; }
            return l.trim().length > 0;
        });
        if (lines.length < 2 || lines[0].indexOf('\t') === -1) return null;

        var cols = lines[0].split('\t').map(function (c) { return c.trim(); });
        var iStufe = cols.indexOf('STUFE');
        var raw = lines.slice(1).map(function (l) {
            var cells = l.split('\t');
            var o = {};
            cols.forEach(function (c, i) { o[c] = (cells[i] || '').trim(); });
            return o;
        });

        var parent = null, rows = [], totals = [];
        var locOverflow = 0;   // 수량 초과로 못 붙인 설치지점 행 수(부품과 어긋났다는 신호)
        raw.forEach(function (o) {
            var stufe = iStufe === -1 ? '' : (o.STUFE || '');
            var lv = (stufe.match(/(\d+)/) || [])[1];
            if (lv) {
                o._level = Number(lv);
                rows.push(o);
                return;
            }
            // 📍 [2026-10-20] 설치지점이 여러 곳인 부품은 ALV가 **행을 쪼개서** 준다 —
            //    첫 행에만 구성부품·레벨이 들어 있고, 나머지는 EBORT만 있는 빈 행이다.
            //    실측(export.XLSX, 자재 303222): 수량 17짜리 저항 100916이
            //      R17 / R24 / R28 / R29 / R33 / R35 … 처럼 한 줄에 하나씩, 65개 부품이 264행.
            //    예전엔 이 행들이 레벨도 IDNRK도 없어서 아래 두 분기 중 어디에도 제대로
            //    못 들어가고(수량이 '0'으로 와서 totals로 새기까지 했다) 버려졌다 —
            //    그래서 **첫 설치지점 하나만** 살아남았다.
            //    → 앞 부품의 EBORT에 쉼표로 이어 붙인다. 행을 늘리지 않으므로 표가
            //      부풀지 않고, 열 너비도 그대로 둔 채 말풍선(title)과 엑셀에서 전부 보인다.
            //    ⚠️ 이 분기가 아래 totals 분기보다 **먼저** 와야 한다(위 이유).
            if (!o.IDNRK && o.EBORT && String(o.EBORT).trim() && rows.length) {
                var prevRow = rows[rows.length - 1];
                var curLoc = String(prevRow.EBORT || '').trim();
                var addLoc = String(o.EBORT).trim();
                // ⚠️⚠️ [2026-10-20 실측] **수량보다 많이 붙으면 그건 앞 부품 것이 아니다.**
                //   정렬이 걸린 레이아웃(`/LOC`)에서는 연속 행이 부품에서 떨어져 나와 맨 뒤로
                //   전부 몰린다 — 그대로 두면 마지막 부품 하나가 199개를 다 먹는다(실측: 자재
                //   303222에서 101454가 설치지점 200개, 수량은 20). 연속 행에는 EBORT 말고
                //   아무 값도 없어서 주인을 되찾을 방법이 없다.
                //   → 수량만큼 찼으면 **붙이지 않고 세어만 둔다.** 틀린 값을 조용히 보여주는
                //     것보다 "어긋났다"고 알리는 게 낫다(CLAUDE.md: 조용히 삼키지 말 것).
                //   정상 경로(화면 기본 레이아웃, layout=none)에서는 지점 수 = 수량이 정확히
                //   맞아떨어져서 이 가드에 걸리지 않는다(64개 부품 전부 실측 확인).
                var need = parseInt(String(prevRow.MENGE || '0').replace(/,/g, ''), 10) || 0;
                var have = curLoc ? curLoc.split(',').length : 0;
                if (need && have >= need) { locOverflow++; return; }
                // 같은 지점이 두 번 오면 무시(중복 방지)
                if ((',' + curLoc + ',').indexOf(',' + addLoc + ',') === -1) {
                    prevRow.EBORT = curLoc ? curLoc + ',' + addLoc : addLoc;
                }
                return;
            }
            // 레벨 없는 행: 구성품번호가 있으면 모체 자재(맨 앞 1행), 없으면 단위별 합계(맨 끝)
            if (o.IDNRK) { if (!parent) parent = o; }
            else if (o.MENGE || o.MMEIN) totals.push(o);
        });
        // 계층 성립 여부 — ALV에 정렬이 걸려 있으면 순서가 섞여 모자 관계를 못 쓴다.
        // 판정은 `_bomHierarchyOk` 한 곳(위 선언부 주석 참고)에서만 한다.
        return { cols: cols, parent: parent, rows: rows, totals: totals, truncated: truncated,
                 totalRows: totalRows, hierarchyOk: window._bomHierarchyOk(rows), locOverflow: locOverflow };
    };

    // 🆕 [2026-11-12, 사용자 요청] AI 문답의 일반 "BOM 보여줘" 경로(js/04h `_aiFetchSapContext`)는
    // 백엔드가 돌려준 원본 텍스트를 그대로 AI에게 넘겨서, 계층이 깨지면(기본 레이아웃 자동
    // 보정 뒤에도 드물게 남을 수 있음) BOM 탭처럼 레벨 블록으로라도 다시 묶지 않고 뒤섞인
    // 순서를 그대로 보냈다. BOM 탭의 폴백(`_bomLevelGroups`)과 **같은 규칙**으로 텍스트를
    // 다시 조립한다 — 파싱은 `_bomParseSapText` 재사용, 새 판정 로직을 만들지 않는다.
    // 정상(hierarchyOk)이면 손대지 않고 원본을 그대로 돌려준다(불필요한 변형 금지).
    window._bomReorderTextForHierarchy = function (text) {
        var parsed = window._bomParseSapText(text);
        if (!parsed || parsed.hierarchyOk) return text;
        var g = window._bomLevelGroups(parsed), ordered = [];
        g.levels.forEach(function (lv) { ordered = ordered.concat(g.byLevel[lv]); });
        var lineOf = function (o) { return parsed.cols.map(function (c) { return o[c] || ''; }).join('\t'); };
        var body = [parsed.cols.join('\t')];
        if (parsed.parent) body.push(lineOf(parsed.parent));
        ordered.forEach(function (o) { body.push(lineOf(o)); });
        (parsed.totals || []).forEach(function (o) { body.push(lineOf(o)); });
        // 메타 헤더(탭 없는 첫 덩어리 — "[SAP BOM 전개...]"/"[⚠️ 계층 깨짐...]" 등, 백엔드가
        // 이미 경고를 담아 보낸 줄들)는 그대로 보존한다 — `_bomParseSapText`와 같은 분리 규칙.
        var t = String(text || '').replace(/\r/g, '');
        var sp = t.indexOf('\n\n');
        var metaHead = (sp !== -1 && t.slice(0, sp).indexOf('\t') === -1) ? t.slice(0, sp) + '\n\n' : '';
        return metaHead + body.join('\n') +
            '\n[ℹ️ 레벨별로 다시 묶어 표시함 — 원래 순서에 정렬이 걸려 있어 상·하위(모자) 관계는 보장되지 않습니다]';
    };

    // ─── ZMM009 보강 ───────────────────────────────────────────────────
    // ZPP033 BOM엔 자재내역2·단가·제조사·담당자가 없다. 구성부품 번호를 모아
    // `/sap-material-rows`(ZMM009 복수선택 조회, 포크 세션 2026-10-15 신규)로 한 번에 받아 합친다.
    // 한 번에 200건까지라 나눠서 호출하고, 실패해도 BOM 자체는 그대로 보여준다(보강만 생략).
    window._bomEnrichFromZmm009 = async function (rows, onProgress) {
        var codes = [];
        var seen = {};
        rows.forEach(function (r) {
            var k = _matKey(r.IDNRK);
            if (k && !seen[k]) { seen[k] = 1; codes.push(String(r.IDNRK).trim()); }
        });
        if (!codes.length) return { ok: true, matched: 0, total: 0 };

        // ⏱ [2026-11-24 실측] 200개씩이면 한 번 호출이 백엔드 제한 시간(90초)을 넘긴다 — 124개를 한 번에 보내니
        //    타임아웃으로 보강이 통째로 실패했다(제조사·단가가 빈 BOM). 30개 = 16.6초 실측 → 40개씩(약 25초).
        // ⏱ [2026-12-04 실측] 40 → 80. 11-24 의 "124개 → 90초 초과"는 개수 탓이 아니라 가끔 자재 조건이
        //    빠져 저장위치 전체(33,858건)를 조회한 사고였다(백엔드에 가드 추가). 대기를 신호 확인으로
        //    바꾼 뒤 실측은 docs/sap-lookup.md "ZMM009 보강 — 묶음 크기별 실측 (2026-12-04)".
        var CHUNK = 80;
        var byMat = {}, failed = 0;
        for (var i = 0; i < codes.length; i += CHUNK) {
            var part = codes.slice(i, i + CHUNK);
            if (onProgress) onProgress(Math.min(i + part.length, codes.length), codes.length);
            try {
                var res = await fetch('http://127.0.0.1:5000/sap-material-rows?materials=' + encodeURIComponent(part.join(',')));
                var d = await res.json();
                if (d && d.ok && d.materials) {
                    d.materials.forEach(function (m) { if (m && m.MATNR) byMat[_matKey(m.MATNR)] = m; });
                } else { failed++; }
            } catch (e) { failed++; }
        }

        var matched = 0;
        rows.forEach(function (r) {
            var m = byMat[_matKey(r.IDNRK)];
            if (!m) return;
            matched++;
            r.ZTEXT = m.ZTEXT || '';
            r.STPRS1 = m.STPRS1 || '';
            r.PEINH1 = m.PEINH1 || '';
            r.MFRPN = m.MFRPN || '';
            r.FERTH = m.FERTH || '';
            // 표준가격의 통화 — ZMM009 레이아웃에 통화 컬럼이 있을 때만 채워진다(없으면 '').
            r.WAERS = m.WAERS || '';
            // Group2는 BOM 그리드에 이미 있으면 그대로 두고, 없을 때만(`/LOC` 레이아웃) 채운다.
            if (!String(r.WGBEZ60 || '').trim()) r.WGBEZ60 = m.WGBEZ60 || '';
        });
        return { ok: failed === 0, matched: matched, total: codes.length, failedChunks: failed };
    };

    // ─── SAP 조회 ──────────────────────────────────────────────────────
    // 🚦 조회 중인 것(모델·자재) — 단추는 잠그지 않고 진행 중인 개수만 보인다
    window._bomInflight = window._bomInflight || {};
    window._bomBusyMark = function (key, on, btn, prefix) {
        if (on) window._bomInflight[key] = 1; else delete window._bomInflight[key];
        if (!btn) return;
        var n = Object.keys(window._bomInflight).filter(function (k) { return k.indexOf(prefix) === 0; }).length;
        btn.disabled = false;
        btn.textContent = n ? _t('⏳ 조회 중', '⏳ Loading') + (n > 1 ? ' ' + n : '…') : _t('🔄 SAP 조회', '🔄 Fetch from SAP');
        btn.title = n ? _t('조회 중에도 다른 자재를 넣고 또 누를 수 있습니다 — SAP 은 차례로 처리합니다.', 'You can queue another material — SAP runs them in order.') : '';
    };
    window.bomFetchFromSap = async function () {
        var unit = window._bomActiveUnit();
        var matEl = document.getElementById('bom-material');
        var material = (matEl ? matEl.value : '').trim();
        if (!material) {
            if (window.showToast) window.showToast(_t('자재번호를 입력해주세요.', 'Enter a material number.'), 'warning');
            if (matEl) matEl.focus();
            return;
        }
        var explosion = (document.getElementById('bom-explosion') || {}).value || 'multi';
        var layout = (document.getElementById('bom-layout') || {}).value || '';
        var btn = document.getElementById('bom-fetch-btn');
        // 🚦 [2026-12-22 사용자 요청 "BOM 조회하고 연속으로 다른 BOM 조회"] 조회 중에도 다른 자재·모델은 또 누를 수 있다 —
        //    백엔드가 SAP 작업을 들어온 순서대로 줄 세운다(kortek_backend.py 🚦). 같은 모델·자재를 두 번은 안 보낸다.
        var key = 'bom:' + unit + '|' + material;
        if (window._bomInflight[key]) {
            if (window.showToast) window.showToast(_t('이 자재는 이미 조회 중입니다 — 끝나면 표가 바뀝니다.', 'Already fetching this material.'), 'info');
            return;
        }
        var setBusy = function (on) { window._bomBusyMark(key, on, btn, 'bom:'); };
        // 백엔드 주소는 앱 전체가 로컬 고정(127.0.0.1:5000)을 그대로 쓴다 — js/04h의 다른 /sap-* 호출과 동일
        // `show_location=1` = ZPP033 초기화면 Option의 "Location Information" 체크 — 이걸 켜야
        // 설치지점(EBORT)이 들어온다. 단, 그 열을 실제로 보여주는 레이아웃을 골라야 한다
        // (기본이던 `/STD_MC`엔 EBORT가 없다 — 실측 2026-10-16). 🆕 [2026-10-27] 드롭다운
        // 기본 선택을 `/KTK_LOC`(EBORT 포함, 전자부품 BOM과 동일)로 바꿔서 메인 BOM 탭도
        // 처음 조회부터 Location을 받아온다 — 예전엔 `/STD_MC`가 기본이라 메인 BOM 탭만
        // Location이 안 나온다는 제보가 있었다(js/04h `_SAP_BOM_LAYOUT_OPTIONS`).
        // 켜두면 손해는 없고, 레이아웃에 열이 있을 때만 `_locOf`가 그 값을 쓴다.
        var url = 'http://127.0.0.1:5000/sap-bom?material=' + encodeURIComponent(material)
            + '&plant=1000&explosion=' + encodeURIComponent(explosion)
            + '&show_location=1'
            + (layout ? '&layout=' + encodeURIComponent(layout) : '');

        setBusy(true);
        window._bomSetStatus(_t('SAP에서 BOM을 전개하는 중입니다…', 'Exploding BOM in SAP…'), 'busy');
        try {
            var data = null, parsed = null, attempt = 0;
            // 간헐적으로 결과화면 대신 선택화면(source:'fields')을 읽어오므로 1회 재시도한다
            while (attempt < 2) {
                attempt++;
                var res = await fetch(url);
                data = await res.json();
                if (!data || !data.ok) throw new Error((data && data.error) || _t('조회 실패', 'Lookup failed'));
                if (data.source === 'grid') { parsed = window._bomParseSapText(data.text); if (parsed) break; }
                if (attempt < 2) window._bomSetStatus(_t('결과 화면을 못 읽어 재시도합니다…', 'Could not read result screen — retrying…'), 'busy');
            }
            if (!parsed) {
                throw new Error(_t('SAP가 BOM 결과 표 대신 다른 화면을 돌려줬습니다(source: ' + (data && data.source) + '). 자재번호를 확인하거나 잠시 뒤 다시 시도해주세요.',
                    'SAP returned a non-table screen (source: ' + (data && data.source) + '). Check the material number or retry.'));
            }

            // 자재내역2·단가·제조사·담당자는 BOM 화면에 없으므로 ZMM009로 보강한다(실패해도 BOM은 유지)
            window._bomSetStatus(_t('구성품 정보를 ZMM009로 보강하는 중입니다…', 'Enriching components via ZMM009…'), 'busy');
            var enrich = await window._bomEnrichFromZmm009(parsed.rows, function (done, total) {
                window._bomSetStatus(_t('구성품 정보 보강 중… ' + done + '/' + total, 'Enriching components… ' + done + '/' + total), 'busy');
            });

            // 다단계는 기본 접힘 — 레벨1(모체 직속)만 먼저 보이고, 필요한 가지만 펼쳐 본다.
            var initCollapsed = {};
            if (explosion === 'multi') {
                if (parsed.hierarchyOk) {
                    parsed.rows.forEach(function (r, i) {
                        var n = parsed.rows[i + 1];
                        if (n && n._level > r._level) initCollapsed[i] = true;
                    });
                } else {
                    parsed.rows.forEach(function (r) { if (r._level > 1) initCollapsed[r._level] = true; });
                }
            }

            var prev = window._bomStore(unit) || {};
            window.tabData.bomByUnit[unit] = {
                enrich: enrich,
                _collapsed: initCollapsed,
                material: material, plant: '1000', explosion: explosion,
                layout: layout || (data.layoutRequested || ''), layoutApplied: data.layoutApplied,
                // ⚠️ [2026-11-05] 아래 세 신호를 **반드시 들고 있는다.** 전엔 파서가 계산해 준
                //    `hierarchyOk`/`locOverflow`를 여기서 통째로 버려서, 정렬된 응답이 와도
                //    화면이 아무 말 없이 "계층 정상"으로 그렸다(모자 관계가 뒤섞인 표).
                //    렌더러는 이제 행에서 직접 판정하지만(`_bomHierOk`), 메타 줄은 이 값들로 말한다.
                hierarchyOk: parsed.hierarchyOk,
                locOverflow: parsed.locOverflow || 0,
                layoutDiag: data.layoutDiag || '',
                // 계층이 깨졌을 때 백엔드가 SAP 레이아웃에서 **직접 읽어 온** 정렬 기준
                // (sap_bridge_32.py `_sap_read_alv_sort`). 정상 조회에선 null이다.
                sortInfo: data.sortInfo || null, sortDiag: data.sortDiag || '',
                tcode: data.tcode || '', fetchedAt: new Date().toISOString(),
                cols: parsed.cols, parent: parsed.parent, rows: parsed.rows, totals: parsed.totals,
                truncated: parsed.truncated, totalRows: parsed.totalRows,
                notes: prev.notes || {},      // 사람이 쓴 비고는 재조회해도 보존(구성부품번호 기준)
                locations: prev.locations || {} // Location 정보도 재조회 후 보존
            };
            // 💾 [2026-11-24 실측 버그] 저장할 변경으로 표시 — BOM 탭은 그동안 한 번도 표시하지 않아서, SAP 에서 새로 받은
            //    BOM·적은 비고가 자동저장에서 빠졌다(저장 버튼을 직접 누를 때만 실렸다). 앱의 표시는 `_markNonGanttDirty`(js/04a).
            if (window._markNonGanttDirty) window._markNonGanttDirty();
            window._bomSetStatus('', ''); // 직전 실패 메시지가 성공 후에도 남지 않도록 비운다
            window.bomRender();
            if (window.showToast) window.showToast(_t('BOM ' + parsed.rows.length + '건을 가져왔습니다.', 'Fetched ' + parsed.rows.length + ' BOM rows.'), 'success');
        } catch (e) {
            window._bomSetStatus('⚠️ ' + (e && e.message ? e.message : String(e)), 'error');
            if (window.showToast) window.showToast('⚠️ ' + (e && e.message ? e.message : String(e)), 'error');
        } finally {
            setBusy(false);
        }
    };

    window._bomSetStatus = function (msg, kind) {
        var el = document.getElementById('bom-status');
        if (!el) return;
        var color = kind === 'error' ? '#b1432f' : (kind === 'busy' ? '#00707d' : '#666');
        el.style.color = color;
        el.innerHTML = msg ? _esc(msg) : '';
    };

    // ─── 비고(메모) — 구성부품번호 기준으로 보관해서 재조회해도 유지 ──────
    window.bomSetNote = function (el) {
        var unit = window._bomActiveUnit();
        var st = window._bomStore(unit);
        el.title = el.value;   // 마우스를 올리면 전체 내용이 말풍선으로 보이게
        if (!st) return;
        st.notes = st.notes || {};
        if (el.value && el.value.trim()) st.notes[el.dataset.bomNote] = el.value;
        else delete st.notes[el.dataset.bomNote];
        if (window._markNonGanttDirty) window._markNonGanttDirty();
    };

    window.bomSetLocation = function (el) {
        var unit = window._bomActiveUnit();
        var st = window._bomStore(unit);
        el.title = el.value;
        if (!st) return;
        st.locations = st.locations || {};
        if (el.value && el.value.trim()) st.locations[el.dataset.bomLoc] = el.value;
        else delete st.locations[el.dataset.bomLoc];
        if (window._markNonGanttDirty) window._markNonGanttDirty();
    };

    // 비고/Location 칸은 좁아서 긴 메모를 쓰기 어렵다 — 쓰는 동안만 넓은 입력창으로 띄우고(절대배치라
    // 표 레이아웃은 그대로), 다 쓰고 포커스를 떠나면 원래 너비로 되돌린다.
    window._bomNoteFocus = function (el) {
        el.style.position = 'absolute';
        el.style.right = '2px';
        el.style.top = '1px';
        el.style.width = '340px';
        el.style.zIndex = '20';
        el.style.background = '#fff';
        el.style.border = '1px solid #52a5af';
        el.style.borderRadius = '4px';
        el.style.padding = '2px 5px';
        el.style.boxShadow = '0 2px 8px rgba(0,0,0,.18)';
    };
    window._bomNoteBlur = function (el) {
        el.style.position = '';
        el.style.right = '';
        el.style.top = '';
        el.style.width = '100%';
        el.style.zIndex = '';
        el.style.background = 'transparent';
        el.style.border = 'none';
        el.style.borderRadius = '';
        el.style.padding = '';
        el.style.boxShadow = '';
    };

    // ─── 행 클릭 → AI 문답 칩 버튼("무엇을 조회할까요?") ─────────────────
    // ZMM009 조회 표(js/33 runPatternLookup)와 완전히 같은 흐름을 쓴다 — 거기선 AI 문답 창이
    // 이미 열려 있는 상태라 `_sapSelectMaterial`만 부르면 됐지만, BOM 탭은 창이 닫혀 있을 수
    // 있으므로 먼저 모달을 연다. `_sapSelectMaterial`이 자재유형(1원자재/3반제품/5완제품)에 따라
    // BOM·사용처·재고·가격·승인원·공급업체·구매정보·담기 버튼을 알아서 걸러준다.
    window.bomSelectComponent = function (matnr) {
        matnr = String(matnr || '').trim();
        if (!matnr) return;
        if (window.openGanttQaModal) window.openGanttQaModal();
        var go = function () {
            if (window._sapSelectMaterial) window._sapSelectMaterial(matnr);
            else if (window.showToast) window.showToast(_t('AI 문답을 불러오지 못했습니다.', 'Could not load AI Q&A.'), 'warning');
        };
        // 모달을 방금 처음 만든 경우 입력칸이 아직 없을 수 있어 한 틱 기다렸다 호출
        if (document.getElementById('gantt-qa-input')) go();
        else setTimeout(go, 60);
    };

    // ─── 레벨 블록 접기/펴기 ────────────────────────────────────────────
    // ⚠️⚠️ [2026-10-15 버그수정] 예전엔 "결과가 깊이 우선 순서라 레벨1 바로 뒤의 레벨2가 그 자식"
    //   이라고 보고 부모-자식 묶음을 그렸는데 **완전히 틀렸다**. ZPP033이 돌려주는 행은
    //   구성부품내역(OJTXP) 역순으로 **정렬된 상태**로 온다 — 실측(자재 502572, 다단계):
    //     idx0~4 = 레벨2, idx5 = 모체, idx6 = 레벨2, idx7~ = 레벨1 …
    //   레이아웃을 바꿔도(/STD_MC·/HC·미적용) 순서가 같아 정렬은 프로그램/사용자 ALV 기본값에
    //   박혀 있고, 그리드 컬럼에도 부모를 가리키는 필드가 없다(STUFE POSNR MMSTA MTSTB MATKL
    //   IDNRK OJTXP MENGE MENGE_Y LABST MMEIN ALPGR ALPRF EWAHR BSTMI EKGRP EKNAM SORTF AENNR PLIFZ).
    //   → 이 출력만으로는 모자 관계를 복원할 수 없다. 틀린 묶음을 보여주느니 **레벨 블록**으로만
    //   묶고, 모자 관계를 알 수 없다는 사실을 화면에 명시한다(조용히 틀리게 두지 말 것).
    //   진짜 계층이 필요하면 단일 레벨 조회를 자재마다 재귀 호출해야 한다(행 클릭 → BOM 조회).
    // 계층이 정상일 때 — 그 행의 하위 가지만 접었다 편다
    window.bomToggleBranch = function (rowIdx) {
        var st = window._bomStore();
        if (!st) return;
        st._collapsed = st._collapsed || {};
        st._collapsed[rowIdx] = !st._collapsed[rowIdx];
        window.bomRender();
    };

    window.bomToggleLevel = function (level) {
        var st = window._bomStore();
        if (!st) return;
        st._collapsed = st._collapsed || {};
        st._collapsed[level] = !st._collapsed[level];
        window.bomRender();
    };

    // 버튼 하나로 "레벨2 이하 모두 접기 ↔ 모두 펼치기"
    //    🪟 [2026-11-30] 규칙은 `_bomCollapseAll(st, collapse)` 한 벌 — 메인 BOM 탭과 PARTS ▸ BOM 모달이 같이 쓴다.
    window.bomToggleAll = function (collapse) {
        if (window._bomCollapseAll(window._bomStore(), collapse)) window.bomRender();
    };
    window._bomCollapseAll = function (st, collapse) {
        if (!st || !st.rows) return false;
        if (collapse === undefined) {
            collapse = !Object.keys(st._collapsed || {}).some(function (k) { return st._collapsed[k]; });
        }
        st._collapsed = {};
        if (collapse) {
            if (window._bomHierOk(st)) {
                // 계층 모드: 자식을 가진 행(= 그 다음 행이 더 깊은 레벨)을 모두 접는다
                st.rows.forEach(function (r, i) {
                    var next = st.rows[i + 1];
                    if (next && next._level > r._level) st._collapsed[i] = true;
                });
            } else {
                st.rows.forEach(function (r) { if (r._level > 1) st._collapsed[r._level] = true; });
            }
        }
        return true;
    };
    // 🪟 [2026-11-30 사용자 요청 "BOM 에도 SPEC 있던 기능 상속"] PARTS ▸ BOM 모달의 🔽 펼치기 — SPEC 헤더의 펼치기와 같은 자리·모양
    window._elecBomToggleAll = function (collapse) {
        var type = window._elecBomType;
        if (!type) return;
        if (window._bomCollapseAll(window._elecBomGetStore(type), collapse)) window._elecBomRender();
        window._elecBomSyncToggleBtn();
    };
    window._elecBomSyncToggleBtn = function () {
        var btn = document.getElementById('ep-bom-toggle-btn');
        if (!btn) return;
        var st = window._elecBomType ? window._elecBomGetStore(window._elecBomType) : null;
        var anyCollapsed = !!(st && st._collapsed && Object.keys(st._collapsed).some(function (k) { return st._collapsed[k]; }));
        btn.textContent = anyCollapsed ? _t('🔽 펼치기', '🔽 Expand') : _t('🔼 접기', '🔼 Collapse');
        btn.title = anyCollapsed ? _t('하위 레벨 모두 펼치기', 'Expand all levels') : _t('하위 레벨 모두 접기', 'Collapse lower levels');
    };
    // 📁 NAS — SPEC 헤더 📁 NAS 와 같은 폴더(PARTS/<구분>)를 연다. BOM 은 불러오기가 없어 열기·올리기만(js/48 탐색기)
    window._elecBomOpenNas = function () {
        var type = window._elecBomType;
        if (!window._dsOpenBrowser || !window._elecNasFolder) {
            if (window.showToast) window.showToast('⚠️ ' + _t('문서 저장소 기능을 불러오지 못했습니다.', 'The document store is not available.'), 'error');
            return;
        }
        var opt = window._elecOptionOf ? window._elecOptionOf(type) : null;
        window._dsOpenBrowser(window._elecNasFolder(type), { title: 'PARTS · ' + ((opt && opt.label) || String(type || '').toUpperCase()) });
    };

    // 토글 버튼의 글자/툴팁을 현재 상태에 맞춘다(렌더 끝에서 호출)
    window._bomSyncToggleBtn = function () {
        var btn = document.getElementById('bom-toggle-btn');
        if (!btn) return;
        var st = window._bomStore();
        var anyCollapsed = !!(st && st._collapsed && Object.keys(st._collapsed).some(function (k) { return st._collapsed[k]; }));
        btn.textContent = anyCollapsed ? _t('🔽 펼치기', '🔽 Expand') : _t('🔼 접기', '🔼 Collapse');
        btn.title = anyCollapsed ? _t('하위 레벨 모두 펼치기', 'Expand all levels') : _t('하위 레벨 모두 접기', 'Collapse lower levels');
    };

    // ⚠️⚠️ [2026-10-19 사용자 요청] 화면에 **보이는 행을, 보이는 순서대로** 돌려준다.
    //   엑셀이 뷰 상태를 그대로 따라가게 하려고 뽑아낸 헬퍼다(접어서 레벨1만 보이면 엑셀도
    //   단일 레벨, 펼쳐져 있으면 다단계).
    //   정렬이 켜져 있으면 `_sortRows`가 **이미 가시행만** 정렬해서 돌려주므로(그 주석 참고)
    //   여기서 접힘을 또 거를 필요가 없다 — 순서까지 화면과 같아진다.
    window._bomVisibleRows = function (st) {
        if (!st || !st.rows) return [];
        return _sortRows(st) || _bomTreeRows(st);
    };

    // ─── 엑셀 출력 ─────────────────────────────────────────────────────
    // ZMM009 조회 표(js/33 _sapExportMatRows)와 같은 방식 — 화면에 그린 행을 그대로 쓰므로
    // SAP 재조회가 없고, 저장 위치도 같은 C:\SAP_DMS\SAP조회.
    // ⚠️ [2026-10-19] 예전엔 위 주석과 달리 `st.rows` **전체**를 내보내서, 가지를 접어놔도
    //    엑셀엔 접힌 하위가 다 들어갔다. 이제 `_bomVisibleRows`로 뷰 상태를 따라간다.
    window.bomExportExcel = async function () {
        var st = window._bomStore();
        if (!st || !st.rows || !st.rows.length) {
            if (window.showToast) window.showToast(_t('내보낼 BOM이 없습니다 — 먼저 조회해주세요.', 'No BOM to export — run a lookup first.'), 'warning');
            return;
        }
        var visibleRows = window._bomVisibleRows(st);
        if (!visibleRows.length) {
            if (window.showToast) window.showToast(_t('화면에 보이는 행이 없습니다 — 펼친 뒤 다시 시도해주세요.', 'No visible rows — expand the tree and try again.'), 'warning');
            return;
        }
        try {
            if (typeof XLSX === 'undefined') throw new Error(_t('엑셀 라이브러리를 불러오지 못했습니다.', 'The Excel library is not loaded.'));
            var en = window._currentLang === 'en';
            var head = [_t('레벨', 'Level')].concat(BOM_COLUMNS.map(function (c) { return en ? c.en : c.ko; }));
            head.splice(head.length - 0, 0); // (순서 유지용 noop)
            head.push(_t('비고', 'Note'));
            var aoa = [head];
            if (st.parent) {
                aoa.push([0].concat(BOM_COLUMNS.map(function (c) {
                    if (c.loc) return '';
                    if (c.usd) return _usdNum(st.parent);
                    return c.key === '_UNITPRICE' ? _unitPrice(st.parent.STPRS1, st.parent.PEINH1) : (st.parent[c.key] || '');
                })).concat(['']));
            }
            // 대상은 `st.rows` 전체가 아니라 **보이는 행**(위 `_bomVisibleRows`) 이다.
            // 헤더 정렬 중이면 그 정렬 순서가 곧 화면 순서이므로 **그대로 쓴다**.
            // 아닐 때만 기존처럼 레벨 블록끼리 묶는다(안정 정렬, 레벨 안에선 SAP 순서 유지).
            var ordered = _sortRows(st)
                ? visibleRows
                : visibleRows.map(function (r, i) { return { r: r, i: i }; })
                    .sort(function (a, b) { return (a.r._level - b.r._level) || (a.i - b.i); })
                    .map(function (x) { return x.r; });
            ordered.forEach(function (r) {
                aoa.push([r._level].concat(BOM_COLUMNS.map(function (c) {
                    if (c.key === '_UNITPRICE') {
                        var p = parseFloat(String(r.STPRS1 || '').replace(/,/g, ''));
                        var u = parseInt(r.PEINH1 || '1', 10) || 1;
                        return isNaN(p) ? '' : Math.round(p / u * 100) / 100;   // 숫자로 넣어 엑셀에서 계산 가능하게
                    }
                    if (c.key === 'MENGE') {
                        var q = parseFloat(String(r.MENGE || '').replace(/,/g, ''));
                        return isNaN(q) ? (r.MENGE || '') : q;
                    }
                    if (c.usd) return _usdNum(r);
                    if (c.loc) return _locOf(st, r);
                    return r[c.key] || '';
                })).concat([(st.notes && st.notes[r.IDNRK]) || '']));
            });

            var wb = XLSX.utils.book_new();
            var ws = XLSX.utils.aoa_to_sheet(aoa);
            // 레벨·구성부품·내역·내역2·Loc·수량·단위·KRW·USD·상태·Group2·제조사·담당자·비고
            ws['!cols'] = [{ wch: 6 }, { wch: 11 }, { wch: 36 }, { wch: 20 }, { wch: 8 }, { wch: 8 }, { wch: 6 },
                           { wch: 12 }, { wch: 12 }, { wch: 7 }, { wch: 18 }, { wch: 16 }, { wch: 13 }, { wch: 24 }];
            XLSX.utils.book_append_sheet(wb, ws, 'BOM');
            if (typeof applyExcelStyles === 'function') applyExcelStyles(wb);
            // 파일명에 뷰 상태를 박아둔다 — 같은 자재를 접은 채/펼친 채 두 번 뽑아도 구분된다.
            // 판정은 드롭다운이 아니라 **실제로 내보낸 행**의 최대 레벨로 한다(내용과 항상 일치).
            var maxLv = ordered.reduce(function (m, r) { return Math.max(m, r._level || 0); }, 0);
            var modeTag = maxLv > 1 ? _t('다단계', 'multi') : _t('단일', 'single');
            var fileName = 'SAP_BOM_' + (st.material || '') + '_' + modeTag + '_'
                + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '.xlsx';
            var res = await fetch('http://127.0.0.1:5000/sap-save-export', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fileName: fileName, dataBase64: XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) })
            });
            var d = await res.json();
            if (window.showToast) {
                // 몇 행을 어떤 상태로 내보냈는지 같이 알린다 — 접어둔 걸 모르고 뽑았을 때
                // "왜 행이 적지?" 하고 헤매지 않도록(접힌 하위는 의도적으로 빠진다).
                var hiddenCnt = st.rows.length - visibleRows.length;
                var okMsg = (d.message || _t('BOM을 엑셀로 저장했습니다.', 'Saved the BOM to Excel.'))
                    + ' (' + modeTag + ', ' + ordered.length + _t('행', ' rows')
                    + (hiddenCnt > 0 ? _t(' · 접힌 ' + hiddenCnt + '행 제외', ' · ' + hiddenCnt + ' collapsed rows excluded') : '') + ')';
                window.showToast(d.ok ? ('📊 ' + okMsg)
                                      : ('⚠️ ' + (d.error || _t('엑셀 저장 실패', 'Excel save failed'))), d.ok ? 'success' : 'error');
            }
        } catch (e) {
            if (window.showToast) window.showToast('⚠️ ' + (e && e.message ? e.message : String(e)), 'error');
        }
    };

    // ─── 렌더 ──────────────────────────────────────────────────────────
    window.bomRender = function () {
        var tbody = document.getElementById('bom-body');
        var thead = document.getElementById('bom-thead');
        if (!tbody || !thead) return;
        var en = window._currentLang === 'en';
        var unit = window._bomActiveUnit();
        var st = window._bomStore(unit);

        // 모델 전환 바 + 조회 조건 칸 동기화
        window.bomRenderUnitBar();
        var matEl = document.getElementById('bom-material');
        // 자재번호 칸은 Summary의 KTK PN을 따라간다 — 사람이 직접 고친 모델만 그 값을 유지한다.
        // 예전엔 st.material(마지막 조회값)이 무조건 이겨서, Summary에서 PN을 바꿔도 BOM은 계속 옛 값이었다.
        var defMat = window._bomDefaultMaterial(unit);
        if (matEl && document.activeElement !== matEl) {
            if (window._bomManualMaterial[unit]) {
                // 직접 고친 모델은 그 값을 그대로 둔다(비어 있을 때만 채워줌)
                if (!matEl.value) matEl.value = (st && st.material) || defMat || '';
            } else {
                matEl.value = defMat || (st && st.material) || '';
            }
        }
        var rateEl = document.getElementById('bom-usd-rate');
        if (rateEl && document.activeElement !== rateEl) rateEl.value = window._bomUsdRate();
        var expEl = document.getElementById('bom-explosion');
        if (expEl && st && st.explosion) expEl.value = st.explosion;
        var layEl = document.getElementById('bom-layout');
        // 🆕 [2026-10-27, 실사용 제보] 이미 한 번 조회해본 자재는 st.layout에 그날의 기본값이
        //    그대로 저장돼 있어, 오늘 드롭다운 기본값을 /STD_MC → /KTK_LOC로 바꿔도 여기서
        //    매번 옛 값으로 되돌려 써서 전혀 안 먹혔다(실사용 재현: LNW_STELLAR_32.0/502574).
        //    /STD_MC는 그 자체로 "사람이 일부러 고른 레이아웃"이 아니라 "예전 자동 기본값"일
        //    뿐이므로, 복원 대신 새 기본값(/KTK_LOC)을 **명시적으로** 채운다 — "그냥 안 건드리기"로는
        //    부족했다(드롭다운이 이미 다른 자재의 값을 보여주고 있던 상태라면 그 값이 그대로
        //    남는 사고가 재현됨). 그 외(사람이 실제로 다른 레이아웃을 골랐던 기록)는 그대로 복원.
        if (layEl && st && st.layout) layEl.value = (st.layout === '/STD_MC') ? '/KTK_LOC' : st.layout;

        // 컴팩트 규격 — 한 화면에 더 많은 행이 들어가도록 패딩/글자를 줄인다
        // 💡 [2026-10-15] 비고 <input>이 있는 행은 24px, 없는 모체·Σ 행은 21px로 높이가 달랐다.
        //    모든 칸에 box-sizing:border-box + height를 줘서(표에서 height는 최소높이로 동작) 통일.
        var ROW_H = '24px';
        // 💡 [2026-10-15] 제브라 색 쌍을 **레벨별로** 따로 둔다. 레벨1을 단색 틴트로 칠했더니
        //    기본 접힘 상태나 단일 레벨 조회처럼 레벨1만 모이면 전부 같은 색이라 제브라가
        //    무용지물이었다(사용자 지적). 레벨1은 청록 계열 두 톤, 레벨2 이하는 흰색 계열 두 톤으로
        //    교대 — 레벨 구분(색 계열)과 행 구분(명암)을 동시에 얻는다.
        //    색은 styles.css의 .bom-row-* 클래스에 있고, 팔레트 변경 시 _cpApplyLive가 덮어쓴다.
        var zebraClass = function (level, pos) {
            return level === 1 ? (pos % 2 ? 'bom-row-l1-alt' : 'bom-row-l1')
                               : (pos % 2 ? 'bom-row-sub-alt' : 'bom-row-sub');
        };
        var TD = 'padding:2px 5px; border:1px solid #cfe3e5; font-size:11.5px; box-sizing:border-box; height:' + ROW_H + ';';
        var thS = 'padding:3px 5px; border:1px solid #cfe3e5; text-align:center; white-space:nowrap; font-size:11.5px;';
        var cellStyle = function (c, extra) {
            return TD
                + (c.align ? ' text-align:' + c.align + ';' : '')
                + (c.mono ? ' font-family:monospace;' : '')
                + (c.nowrap ? ' white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:' + c.w + ';' : '')
                + (extra || '');
        };
        var valueOf = function (row, c) {
            if (c.key === '_UNITPRICE') return _priceCell(row);
            if (c.usd) return _usdCell(row);
            if (c.loc) return _locOf(st, row);
            return row[c.key] || '';
        };

        var sortInd = function (c) {
            if (!st || !st._sort || st._sort.key !== c.key) return '';
            return window._uiSortMark(st._sort.dir === 'asc');
        };
        var sorted = st ? !!st._sort : false;
        thead.innerHTML = '<tr>'
            + '<th style="' + thS + ' width:46px; cursor:pointer;" onclick="window.bomResetSort()"'
            + ' title="' + _esc(_t('원래 순서(SAP 계층)로 되돌리기', 'Reset to original SAP order')) + '">'
            + _esc(_t('레벨', 'Level')) + (sorted ? '<span style="color:#00707d;"> ↺</span>' : '') + '</th>'
            + BOM_COLUMNS.map(function (c) {
                return '<th style="' + thS + ' width:' + c.w + '; cursor:pointer;"'
                    + ' onclick="window.bomSortBy(\'' + c.key + '\')"'
                    + ' title="' + _esc(_t('클릭: 오름/내림차순 정렬', 'Click to sort asc/desc')) + '">'
                    + _esc(en ? c.en : c.ko) + sortInd(c) + '</th>';
            }).join('')
            // ⚠️ .concept-table은 table-layout:fixed라 min-width가 무시된다 — 반드시 width로 줄 것
            //    (min-width만 줬더니 비고 열이 0px로 찌그러져 안 보였다, 2026-10-15)
            + '<th style="' + thS + ' width:130px;">' + _esc(_t('비고', 'Note')) + '</th>'
            + '</tr>';

        var colCount = BOM_COLUMNS.length + 2;
        if (!st || !st.rows || !st.rows.length) {
            tbody.innerHTML = '<tr><td colspan="' + colCount + '" style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px; border:1px solid #cfe3e5;">'
                + _esc(_t('아직 조회한 BOM이 없습니다. 위에서 자재번호를 확인하고 "🔄 SAP 조회"를 누르세요.',
                    'No BOM yet. Check the material number above and press "🔄 Fetch from SAP".'))
                + '</td></tr>';
            window._bomRenderMeta(st);
            return;
        }

        st._collapsed = st._collapsed || {};
        var html = '';
        // 💡 [2026-10-16 사용자 요청] SAP이 표 끝에 붙여주는 단위별 합계(Σ) 행은 **그리지 않는다**.
        //    `st.totals`에는 그대로 담아 두므로(파서 변경 없음) 나중에 되살리려면 여기만 고치면 된다.

        // 모체 자재 행(레벨 없이 맨 앞에 오는 행) — 표 맨 위에 강조해서 고정
        if (st.parent) {
            var pEsc = String(st.parent.IDNRK || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            // 글자는 다른 행과 같게 두고 배경색(.bom-row-top)만으로 구분한다 — 예전엔 bold+청록이라
            // 혼자 폰트가 다른 것처럼 보였다(2026-10-15 사용자 지적). "모체" 라벨 칸만 강조 유지.
            html += '<tr class="bom-row bom-row-top" style="cursor:pointer;"'
                + ' onclick="window.bomSelectComponent(\'' + pEsc + '\')">'
                + '<td style="' + TD + ' text-align:center; color:#00707d; font-weight:bold;">0</td>'
                + BOM_COLUMNS.map(function (c) {
                    if (c.loc) return '<td style="' + cellStyle(c) + '"></td>';
                    return '<td style="' + cellStyle(c) + '">' + _esc(valueOf(st.parent, c)) + '</td>';
                }).join('')
                + '<td style="' + TD + '"></td>'
                + '</tr>';
        }

        // ── 계층 정상 — 모자 관계를 그린다(정렬 중이어도 동일: 형제끼리만 재배열,
        //    부모 바로 다음에 그 자식들이 오는 건 그대로다 — 2026-11-18 사용자 제보 대응) ──
        var walk = _bomVisibleWalk(st);
        if (walk) {
            // 💡 [2026-10-15] 레벨1 행은 테마 틴트로 경계 역할을 하고, 그 아래 하위 행들은
            //    제브라로 읽기를 돕는다. 제브라는 **실제로 화면에 그려지는 행** 기준이라
            //    가지를 접었다 펴도 줄무늬가 어긋나지 않는다(행 인덱스 기준이면 숨은 행 때문에 깨짐).
            var visIdx = 0;
            walk.forEach(function (item) {
                var r = item.row, i = item.idx, hasChild = item.hasChild, collapsed = item.collapsed;
                var zcls = zebraClass(r._level, visIdx);
                visIdx++;
                var sp = '';
                var ind = (r._level - 1) * 12;
                // 🆕 [2026-10-27, 실사용 요청] 클릭 영역이 글자 그대로의 좁은 히트박스였음 —
                // display:inline-block + 고정 width/height로 실제 클릭 가능 영역을 넓힌다
                // (글자 자체도 13px로 키움). ROW_H(24px) 안에 들어가게 20px로 제한.
                var tw = hasChild
                    ? '<span onclick="event.stopPropagation(); window.bomToggleBranch(' + i + ')" title="' + _esc(_t('하위 구성품 접기/펴기', 'Collapse/expand children')) + '" style="cursor:pointer; color:#00707d; user-select:none; display:inline-block; width:20px; height:20px; line-height:20px; text-align:center; font-size:13px; vertical-align:middle;">' + (collapsed ? '▸' : '▾') + '</span>'
                    : '<span style="color:#cfe3e5;">·</span>';
                var nt = (st.notes && st.notes[r.IDNRK]) || '';
                var me = String(r.IDNRK || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

                html += '<tr class="bom-row ' + zcls + '" style="cursor:pointer;"'
                    + ' onclick="window.bomSelectComponent(\'' + me + '\')">'
                    + '<td style="' + TD + sp + ' white-space:nowrap;">'
                    + '<span style="display:inline-block; width:' + ind + 'px;"></span>' + tw
                    + ' <span style="color:#666;">' + r._level + '</span></td>'
                    + BOM_COLUMNS.map(function (c) {
                        if (c.loc) {
                            var lv = valueOf(r, c);
                            return '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + ';' + sp + ' position:relative;" onclick="event.stopPropagation()">'
                                + '<input type="text" value="' + _esc(lv) + '" data-bom-loc="' + _esc(r.IDNRK) + '" title="' + _esc(lv) + '" '
                                + 'oninput="window.bomSetLocation(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                                + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>';
                        }
                        var v = valueOf(r, c);
                        var pad = (c.key === 'OJTXP') ? ' padding-left:' + (5 + ind) + 'px;' : '';
                        return '<td style="' + cellStyle(c, sp + pad) + '" title="' + _esc(v) + '">' + _esc(v) + '</td>';
                    }).join('')
                    + '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + ';' + sp + ' position:relative;" onclick="event.stopPropagation()">'
                    + '<input type="text" value="' + _esc(nt) + '" data-bom-note="' + _esc(r.IDNRK) + '" title="' + _esc(nt) + '" '
                    + 'oninput="window.bomSetNote(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                    + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>'
                    + '</tr>';
            });
            tbody.innerHTML = html;
            window._bomSyncToggleBtn();
            window._bomRenderMeta(st);
            return;
        }

        // ── 계층이 깨진 상태에서 정렬까지 걸려 있으면 — 모자 관계가 의미 없으니 평면으로
        //    그린다(기존 동작 그대로, 계층 정상일 땐 위 분기에서 이미 return 했다) ──────
        var sortedRows = _sortRows(st);
        if (sortedRows) {
            sortedRows.forEach(function (r, vi) {
                var note = (st.notes && st.notes[r.IDNRK]) || '';
                var mEsc = String(r.IDNRK || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                html += '<tr class="bom-row ' + zebraClass(r._level, vi) + '" style="cursor:pointer;"'
                    + ' onclick="window.bomSelectComponent(\'' + mEsc + '\')">'
                    + '<td style="' + TD + ' text-align:center; color:#666;">' + r._level + '</td>'
                    + BOM_COLUMNS.map(function (c) {
                        if (c.loc) {
                            var lv = valueOf(r, c);
                            return '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + '; position:relative;" onclick="event.stopPropagation()">'
                                + '<input type="text" value="' + _esc(lv) + '" data-bom-loc="' + _esc(r.IDNRK) + '" title="' + _esc(lv) + '" '
                                + 'oninput="window.bomSetLocation(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                                + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>';
                        }
                        var v = valueOf(r, c);
                        return '<td style="' + cellStyle(c) + '" title="' + _esc(v) + '">' + _esc(v) + '</td>';
                    }).join('')
                    + '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + '; position:relative;" onclick="event.stopPropagation()">'
                    + '<input type="text" value="' + _esc(note) + '" data-bom-note="' + _esc(r.IDNRK) + '" title="' + _esc(note) + '" '
                    + 'oninput="window.bomSetNote(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                    + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>'
                    + '</tr>';
            });
            tbody.innerHTML = html;
            window._bomSyncToggleBtn();
            window._bomRenderMeta(st);
            return;
        }

        // ── 계층이 깨진 경우(ALV 정렬) — 레벨 블록으로만 묶는다 ──────────────
        //    묶는 규칙은 `_bomLevelGroups` 한 곳 — 엑셀(`_bomVisibleRows`)도 같은 걸 쓴다.
        var _g = window._bomLevelGroups(st), byLevel = _g.byLevel, levels = _g.levels;

        var visIdx2 = 0;
        levels.forEach(function (lv) {
            var list = byLevel[lv];
            var collapsed = !!st._collapsed[lv];

            // 레벨 구분 머리행 — 클릭하면 그 레벨 전체를 접었다 편다
            html += '<tr class="bom-lvhdr" style="cursor:pointer;" onclick="window.bomToggleLevel(' + lv + ')"'
                + ' title="' + _esc(_t('이 레벨 접기/펴기', 'Collapse/expand this level')) + '">'
                + '<td colspan="' + colCount + '" style="padding:3px 8px; border:1px solid #cfe3e5;'
                + ' box-sizing:border-box; height:' + ROW_H + '; font-size:11.5px; font-weight:bold; color:#00707d;">'
                + (collapsed ? '▸' : '▾') + ' ' + _esc(_t('레벨 ', 'Level ') + lv)
                + ' <span style="font-weight:normal; color:#5b8a90;">(' + list.length + (en ? ' rows' : '건') + ')</span>'
                + '</td></tr>';
            if (collapsed) return;

            list.forEach(function (r) {
                var note = (st.notes && st.notes[r.IDNRK]) || '';
                var mnEsc = String(r.IDNRK || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                // 제브라는 화면에 실제로 그려지는 행 기준(레벨 블록을 접어도 줄무늬가 안 깨짐)
                var zcls2 = zebraClass(r._level, visIdx2);
                visIdx2++;
                html += '<tr class="bom-row ' + zcls2 + '" style="cursor:pointer;"'
                    + ' onclick="window.bomSelectComponent(\'' + mnEsc + '\')">'
                    + '<td style="' + TD + ' text-align:center; color:#666;">' + r._level + '</td>'
                    + BOM_COLUMNS.map(function (c) {
                        if (c.loc) {
                            var lv2 = valueOf(r, c);
                            return '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + '; position:relative;" onclick="event.stopPropagation()">'
                                + '<input type="text" value="' + _esc(lv2) + '" data-bom-loc="' + _esc(r.IDNRK) + '" title="' + _esc(lv2) + '" '
                                + 'oninput="window.bomSetLocation(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                                + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>';
                        }
                        var v = valueOf(r, c);
                        return '<td style="' + cellStyle(c) + '" title="' + _esc(v) + '">' + _esc(v) + '</td>';
                    }).join('')
                    // 비고 칸은 입력용이라 행 클릭(AI 문답 열기)이 끼어들면 안 된다
                    + '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + '; position:relative;" onclick="event.stopPropagation()">'
                    + '<input type="text" value="' + _esc(note) + '" data-bom-note="' + _esc(r.IDNRK) + '" '
                    + 'title="' + _esc(note) + '" '
                    + 'oninput="window.bomSetNote(this)" '
                    + 'onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                    + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" '
                    + 'placeholder="-"></td>'
                    + '</tr>';
            });
        });

        tbody.innerHTML = html;
        window._bomSyncToggleBtn();
        window._bomRenderMeta(st);
    };

    window._bomRenderMeta = function (st) {
        var el = document.getElementById('bom-meta');
        if (!el) return;
        if (!st || !st.rows) { el.innerHTML = ''; return; }
        var en = window._currentLang === 'en';
        var when = '';
        try { when = new Date(st.fetchedAt).toLocaleString(en ? 'en-US' : 'ko-KR'); } catch (e) { when = st.fetchedAt || ''; }
        var lv = {};
        st.rows.forEach(function (r) { lv[r._level] = (lv[r._level] || 0) + 1; });
        var lvTxt = Object.keys(lv).sort().map(function (k) { return (en ? 'L' : '레벨') + k + ' ' + lv[k]; }).join(' · ');

        var parts = [
            '<b>' + _esc(st.material) + '</b>' + (st.parent && st.parent.OJTXP ? ' <span style="color:#555;">' + _esc(st.parent.OJTXP) + '</span>' : ''),
            (st.tcode || '') + ' · ' + (st.explosion === 'multi' ? _t('다단계', 'Multi-level') : _t('단일 레벨', 'Single level')),
            _t('총 ', 'Total ') + st.rows.length + (en ? ' rows' : '건') + (lvTxt ? ' (' + lvTxt + ')' : ''),
            when
        ];
        // ⚠️⚠️ [2026-11-09] 여기는 **요청한 이름이 아니라 실제로 적용된 것**을 말해야 한다.
        //    예전엔 `layoutApplied === false` 일 때만 경고를 붙여서, **아예 적용하지 않은 경우**
        //    (`null`, 복수 자재 ZPP038·layout=none)에도 "레이아웃 /KTK_LOC" 라고 찍혔다.
        //    그러면 결과가 정렬돼 와도 사람이 멀쩡한 /KTK_LOC 를 고치러 간다(2026-11-09 실제 발생).
        if (st.layout) {
            parts.push(_t('레이아웃 ', 'Layout ') + _esc(st.layout)
                + (st.layoutApplied === true ? ' ✅' : '')
                + (st.layoutApplied === false ? ' ⚠️' + _t('적용 실패 — SAP 화면 기본값 사용', ' not applied — SAP screen default used') : '')
                + (st.layoutApplied === null || st.layoutApplied === undefined
                    ? ' ⚠️' + _t('지정 안 함 — SAP 화면 기본값으로 조회됨', ' not requested — SAP screen default used') : ''));
        }
        // 자재내역2·단가·제조사·담당자는 ZMM009 보강으로 채워지므로, 몇 건이 붙었는지 함께 보여준다
        if (st.enrich && st.enrich.total) {
            parts.push(_t('ZMM009 보강 ', 'ZMM009 enrich ') + st.enrich.matched + '/' + st.enrich.total
                + (st.enrich.ok ? '' : ' ⚠️' + _t('일부 실패', ' partly failed')));
        }
        var html = '<div style="font-size:11.5px; color:#666; display:flex; gap:10px; flex-wrap:wrap; align-items:center;">'
            + parts.filter(Boolean).map(function (p) { return '<span>' + p + '</span>'; }).join('<span style="color:#cfe3e5;">|</span>')
            + '</div>';
        // 화면에 떠 있는 표가 지금 자재번호 칸의 값과 다르면(= Summary에서 PN을 바꿨거나 직접 고쳤는데
        // 아직 다시 조회를 안 한 상태) 조용히 옛 결과를 보여주지 않고 분명히 알린다.
        var _curMat = (document.getElementById('bom-material') || {}).value;
        if (_curMat && st.material && String(_curMat).trim() !== String(st.material).trim()) {
            html += '<div style="font-size:11px; color:#b1432f; margin-top:2px;">⚠️ '
                + _esc(_t('아래 표는 ' + st.material + ' 조회 결과입니다. 지금 자재번호(' + String(_curMat).trim() + ')로 보려면 "🔄 SAP 조회"를 다시 누르세요.',
                    'The table below is for ' + st.material + '. Press "Fetch from SAP" again to load ' + String(_curMat).trim() + '.'))
                + '</div>';
        }
        // 계층이 깨진 경우에만 경고 — ALV에 정렬이 걸려 있으면 모자 관계를 복원할 수 없다.
        if (!window._bomHierOk(st)) {
            // ⚠️ 원인을 **구체적으로** 적는다 — 2026-11-05 제보("모 품목·자 품목 연결이 뒤죽박죽")에서
            //    레이아웃은 `/KTK_LOC`로 제대로 적용됐는데도 결과가 정렬돼 있었다. SAP ID가 팀 공용이라
            //    레이아웃은 **계정 기준으로 SAP에 저장된 상태**이고, 누가 그 레이아웃에 정렬을 넣으면
            //    다음 조회부터 모두에게 그대로 반영된다(docs/sap-lookup.md "/KTK_LOC 레이아웃 신설").
            // ⚠️⚠️ [2026-11-09] **적용되지 않은 레이아웃을 범인으로 지목하지 말 것.**
            //    실제 사고: 결과가 정렬돼 왔고 이 문구가 "/KTK_LOC 에 정렬이 걸렸을 수 있다"고 해서
            //    사람이 그 레이아웃을 뜯어고쳤는데, 정작 그 조회는 레이아웃을 **적용하지 않은** 채
            //    화면 기본값(팀 공용 계정에 마지막으로 남은 것)을 읽고 있었다. 실측으로 확인:
            //    레이아웃 목록 59개에 `/KTK_LOC` 는 **하나뿐**(중복 없음)이고 그때도 멀쩡했다.
            if (st.layoutApplied !== true) {
                html += '<div style="font-size:11px; color:#8a6d1f; margin-top:2px;">⚠️ '
                    + _esc(_t('이 조회는 레이아웃을 적용하지 못했습니다'
                            + (st.layoutDiag ? '(' + st.layoutDiag + ')' : '')
                            + ' — SAP 화면에 마지막으로 남아 있던 기본 레이아웃으로 읽었고, 그게 정렬된 것이라 상·하위 관계가 깨졌습니다. '
                            + '팀 공용 계정이라 누가 다른 레이아웃을 쓰고 나가면 그게 기본값으로 남습니다. 다시 조회하면 됩니다.',
                        'This lookup could not apply a layout'
                            + (st.layoutDiag ? ' (' + st.layoutDiag + ')' : '')
                            + ' — it read whatever layout was last left on the SAP screen, and that one was sorted. '
                            + 'The SAP account is shared, so whatever a colleague used last stays as the default. Just run the lookup again.'))
                    + '</div>';
            }
            var _lay = st.layout || '/KTK_LOC';
            // 🆕 [2026-11-05] 백엔드가 SAP 레이아웃에서 직접 읽어 온 정렬 기준이 있으면 **그걸 보여준다** —
            //    없으면(구버전 백엔드·읽기 실패) 아래 추측 문구만 나온다. 추측과 실측을 섞지 말 것.
            if (st.sortInfo && st.sortInfo.length) {
                html += '<div style="font-size:11px; color:#8a6d1f; margin-top:2px;">⚠️ '
                    + _esc(_t('SAP 레이아웃 "' + _lay + '"에 걸린 정렬: ', 'Sort applied in SAP layout "' + _lay + '": '))
                    + '<b>' + _esc(st.sortInfo.join(' ; ')) + '</b>'
                    + _esc(_t(' — 이걸 지워야 상·하위 관계가 돌아옵니다([레이아웃 변경…] ▸ "정렬 순서" 탭 비우고 같은 이름으로 저장).',
                        ' — clear it to restore the hierarchy ([Change Layout…] ▸ "Sort Order", then save under the same name).'))
                    + '</div>';
            }
            // 레이아웃을 **실제로 적용한** 조회에서만 그 레이아웃을 의심한다(위 블록 주석 참고).
            html += '<div style="font-size:11px; color:#8a6d1f; margin-top:2px;">⚠️ '
                + _esc(st.layoutApplied === true
                    ? _t('SAP 결과가 정렬된 상태로 와서 상·하위 관계를 복원할 수 없어 레벨별로만 묶었습니다'
                            + '. 레이아웃 "' + _lay + '"에 정렬이 걸렸을 수 있습니다 — 팀 공용 SAP 계정이라 누가 레이아웃을 바꾸면 모두에게 반영됩니다. '
                            + 'SAP ALV에서 [레이아웃 변경…] ▸ "정렬 순서" 탭을 비우고 같은 이름(' + _lay + ')으로 저장한 뒤 다시 조회하세요.',
                        'The SAP result came back sorted, so parent-child links cannot be restored and rows are grouped by level only. '
                            + 'Layout "' + _lay + '" may now carry a sort — the SAP account is shared, so a layout change by anyone applies to everyone. '
                            + 'In SAP ALV open [Change Layout…] ▸ "Sort Order", clear it, save under the same name (' + _lay + '), then re-run the lookup.')
                    : _t('SAP 결과가 정렬된 상태로 와서 상·하위 관계를 복원할 수 없어 레벨별로만 묶었습니다.',
                        'The SAP result came back sorted, so parent-child links cannot be restored and rows are grouped by level only.'))
                + '</div>';
        }
        // 📍 [2026-11-05] "설치지점이 접혀 있어 안 보인다"는 안내 줄을 **일부러 넣지 않는다**(사용자 요청).
        //    사실관계: 설치지점은 레벨2(부품)에만 있고(실측 레벨1 61행 0건 / 레벨2 157행 140건)
        //    다단계는 기본 접힘이라 레벨1만 그려진다 — 접힘 62행 → Loc 0칸, 펼치면 219행 → 140칸.
        //    한 번 안내를 붙였다가 뺐다: 머리글 바로 옆에 [🔽 펼치기] 버튼이 이미 있어서, 같은 말을
        //    두 번 하는 줄이 된다. 다시 넣고 싶어지면 이 주석을 먼저 읽을 것.
        // 설치지점(EBORT) 연속 행이 주인을 못 찾은 경우 — 같은 "정렬이 걸렸다"의 다른 증상이다.
        // (전엔 전자부품 BOM에만 이 경고가 있었다 — 메인 탭은 값을 저장조차 안 했다.)
        if (st.locOverflow) {
            html += '<div style="font-size:11px; color:#8a6d1f; margin-top:2px;">⚠️ '
                + _esc(_t('설치지점 ' + st.locOverflow + '건이 어느 부품 것인지 확인되지 않아 버렸습니다 — 그리드에 정렬이 걸린 레이아웃일 수 있습니다. 표의 설치지점은 부품별 수량만큼만 채워져 있습니다.',
                    st.locOverflow + ' location rows could not be matched to a component (the grid layout may be sorted); shown locations are capped at each component quantity.'))
                + '</div>';
        }
        if (st.truncated) {
            // ⚠️ [2026-10-19 정정] 예전 문구는 "SAP 응답이 잘렸다"고 했는데 **틀렸다.**
            //    500행은 SAP의 제한이 아니라 **우리 브릿지의 응답 크기 상한**이다
            //    (`sap_bridge_32.py`의 `_sap_dump_grid`: `row_count = min(total_rows, 500)`).
            //    SAP은 전체 행수(`shell.RowCount`)를 제대로 보고하며, 스크롤 시간이 모자라서
            //    못 가져오는 것도 아니다(스크롤 루프엔 시간 예산이 없다).
            //    원인을 SAP에 돌리면 엉뚱한 곳을 디버깅하게 되므로 출처를 분명히 적는다.
            html += '<div style="margin-top:4px; font-size:11.5px; color:#b1432f;">⚠️ '
                + _esc(_t('결과가 500행에서 잘렸습니다(SAP은 전체 ' + (st.totalRows || '?') + '행으로 보고). '
                        + '500행은 SAP 제한이 아니라 앱 브릿지의 응답 크기 상한입니다. '
                        + '전개 단계를 "단일 레벨"로 줄이거나 자재를 나눠서 조회하세요.',
                    'Result truncated at 500 rows (SAP reports ' + (st.totalRows || '?') + ' in total). '
                        + 'The 500-row cap is this app\'s bridge limit, not a SAP limit. '
                        + 'Use single-level explosion or split the lookup.'))
                + '</div>';
        }
        el.innerHTML = html;
    };

    // ─── 모델(제품구분자) 전환 바 — M.C Table과 같은 체계를 공유 ─────────
    window.bomRenderUnitBar = function () {
        var bar = document.getElementById('bom-unit-bar');
        if (!bar) return;
        var units = window.getMcUnits ? window.getMcUnits() : [];
        if (!units.length) { bar.style.display = 'none'; bar.innerHTML = ''; return; }
        var cur = window._bomActiveUnit();
        bar.style.display = 'flex';
        // 🔽 [2026-12-04] 누르면 모델 목록이 열린다(js/19b `_unitPickDropdown`) — 모양·색은 `.unit-cycle-btn`(styles.css·js/21)이 정한다.
        bar.innerHTML = '<button id="bom-unit-trigger" class="unit-cycle-btn" onclick="window.bomUnitPick(event, this)" title="' + _esc(_t('모델 고르기', 'Pick a model')) + '">'
            + _esc(cur) + '<span class="ucb-dd">▾</span></button>';
    };
    window.bomUnitPick = function (ev, el) {
        window._unitPickDropdown(ev, el, function () { window.bomRender(); });
    };

    window.bomCycleUnit = function () {
        var units = window.getMcUnits ? window.getMcUnits() : [];
        if (!units.length) return;
        var cur = window._bomActiveUnit();
        var next = units[(units.indexOf(cur) + 1) % units.length];
        // M.C Table과 같은 전환 함수를 쓴다(그쪽 리비전/견적 포인터까지 같이 맞춰져야 하므로)
        if (window.mcSwitchUnit) window.mcSwitchUnit(next);
        else window.mcActiveUnit = next;
        window.bomRender();
    };

    // ─── 언어 전환 ────────────────────────────────────────────────────
    // ⚠️ docs/ui-conventions.md: "함수 자체가 이중언어여도 toggleLang()이 다시 안 부르면 옛 언어로 남는다".
    //    정적 HTML에 박힌 문구(라벨/셀렉트 옵션/버튼)는 여기서 한 번에 맞추고, toggleLang()에서 호출한다.
    window.bomRefreshLang = function () {
        var en = window._currentLang === 'en';
        var set = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
        // [2026-10-19] "자재번호" 라벨은 헤더 줄바꿈 때문에 삭제했다(HTML). 설명은 입력칸
        //   title 툴팁으로 옮겼고, 정적 HTML에 박으면 영문 전환이 안 되므로 여기서 설정한다.
        var matIn = document.getElementById('bom-material');
        if (matIn) matIn.title = _t('자재번호 — Summary 모델 카드의 KTK PN이 기본값',
                                    'Material number — defaults to the KTK PN on the Summary model card');
        var btn = document.getElementById('bom-fetch-btn');
        if (btn && !Object.keys(window._bomInflight || {}).some(function (k) { return k.indexOf('bom:') === 0; })) btn.textContent = _t('🔄 SAP 조회', '🔄 Fetch from SAP');
        var exp = document.getElementById('bom-explosion');
        if (exp && exp.options.length >= 2) {
            exp.options[0].textContent = _t('다단계', 'Multi-level');
            exp.options[1].textContent = _t('단일 레벨', 'Single level');
        }
        var lay = document.getElementById('bom-layout');
        if (lay && lay.options.length) lay.options[0].textContent = _t('(SAP 기본 레이아웃)', '(SAP default layout)');
        var mat = document.getElementById('bom-material');
        if (mat) mat.placeholder = en ? 'e.g. 502572' : '예: 502572';
        window._bomSyncToggleBtn();
        if (window.bomRender) window.bomRender();   // 헤더/빈 메시지/메타줄은 렌더에서 이중언어 처리됨
    };

    // ─── Elec Parts 내장 BOM ─────────────────────────────────────────
    // Panel/AD BD/CONV BD/Touch Ctrl 뷰의 "BOM" 버튼 → 해당 타입 BOM 서브뷰로 전환.
    // 저장: tabData.elecBomByType['<구분>@<자재번호>'] — 부품마다 하나. 재조회 시 locations/notes 보존.
    //   [2026-12-17 사용자 요청 "등록 부품이 여러 개면 BOM 도 여러 개"] 전엔 구분마다 하나('<구분>')라 다른 부품을 조회하면 덮였다.
    //   옛 열쇠는 처음 읽을 때 옮긴다. 이 표를 통째로 훑는 곳(js/75·94·109)은 값의 material·rows 만 보므로 그대로 돈다.
    //   지금 보는 부품 = tabData.elecBomPick[구분].
    window._elecBomType = null;

    var _elecBomBag = function (type) {
        var td = window.tabData = window.tabData || {}, bag = td.elecBomByType = td.elecBomByType || {};
        var pick = td.elecBomPick = td.elecBomPick || {}, old = type && bag[type];
        if (old) {
            var mat = String(old.material || '').trim(), key = type + '@' + mat, cur = bag[key];
            if (!cur || String(cur.fetchedAt || '') < String(old.fetchedAt || '')) bag[key] = old;
            delete bag[type];
            // 옛 자동입력값(모델 완제품 코드)으로 받은 것은 사람이 고른 부품이 아니다 — 칩으로만 남긴다
            if (mat && !pick[type] && mat !== (window._bomDefaultMaterial() || '')) pick[type] = mat;
        }
        return bag;
    };
    window._elecBomGetStore = function (type) {
        var bag = _elecBomBag(type);
        return bag[type + '@' + (window.tabData.elecBomPick[type] || '')] || null;
    };

    // 이 구분에서 BOM 을 볼 수 있는 부품 — 비교표의 부품 순서대로, 그 뒤에 비교표엔 없지만 조회해 둔 것
    window._elecBomParts = function (type) {
        var bag = _elecBomBag(type), td = window.tabData, out = [], seen = {}, panel = type === 'panel';
        var sel = ((panel ? td.panelCompare : (td.elecCompare || {})[type]) || {}).selectedModels || [];
        var lib = panel ? window._panelCompareLibCache : (window._epLibCache || {})[type];
        sel.forEach(function (m) {
            var e = null;
            try { e = lib ? (panel ? window.findPanelInLibrary(lib, m) : window.findElecPartInLibrary(lib, m)) : null; } catch (x) { e = null; }
            var sp = (e && e.specs) || {}, name = String(m);
            var code = (name.match(/^\s*(\d{6})(?!\d)/) || String(sp['Item Code'] || '').match(/(?:^|\D)(\d{6})(?!\d)/) || [])[1] || '';
            if (!code || seen[code]) return;
            seen[code] = 1;
            name = (window._epPartNameOf && e && !panel && window._epPartNameOf(sp)) || name.replace(/^\s*\d{6}[_\s]*/, '');
            out.push({ code: code, name: name === code ? '' : name, st: bag[type + '@' + code] || null, listed: true });
        });
        Object.keys(bag).forEach(function (k) {
            var code = k.indexOf(type + '@') === 0 ? k.slice(type.length + 1) : '';
            if (!code || seen[code]) return;
            out.push({ code: code, name: ((bag[k].parent || {}).OJTXP) || '', st: bag[k], listed: false });
        });
        return out;
    };
    window._elecBomPickPart = function (code) {
        var type = window._elecBomType;
        if (!type) return;
        _elecBomBag(type);
        window.tabData.elecBomPick[type] = code;
        var matEl = document.getElementById('ep-bom-material');
        if (matEl) matEl.value = code;
        window._elecBomSetStatus('', '');
        window._elecBomRender();
        window._elecBomSyncToggleBtn();
    };
    window._elecBomDropPart = function (code) {
        var type = window._elecBomType;
        if (!type || !confirm(_t('조회해 둔 ' + code + ' BOM 을 지울까요? (비고·Loc. 도 같이 지워집니다)', 'Delete the saved BOM of ' + code + '? (notes and Loc. too)'))) return;
        delete _elecBomBag(type)[type + '@' + code];
        if (window._markNonGanttDirty) window._markNonGanttDirty();
        if (window.tabData.elecBomPick[type] !== code) { window._elecBomRenderParts(); return; }
        var first = window._elecBomParts(type)[0];
        window._elecBomPickPart(first ? first.code : '');
    };
    // 표 위 부품 칩 줄 — 채움 = 지금 보는 부품, 흐림 = 아직 조회 안 함
    window._elecBomRenderParts = function () {
        var view = document.getElementById('elec-view-bom'), type = window._elecBomType;
        if (!view || !type) return;
        var box = document.getElementById('ep-bom-parts');
        if (!box) {
            box = document.createElement('div');
            box.id = 'ep-bom-parts';
            box.onclick = function (e) {
                var x = e.target.closest('[data-bom-drop]'), b = e.target.closest('[data-bom-part]');
                if (x) window._elecBomDropPart(x.getAttribute('data-bom-drop'));
                else if (b) window._elecBomPickPart(b.getAttribute('data-bom-part'));
            };
            view.insertBefore(box, view.firstChild);
        }
        var now = (window.tabData.elecBomPick || {})[type] || '', parts = window._elecBomParts(type);
        box.style.cssText = 'flex-shrink:0; flex-wrap:wrap; gap:4px; align-items:center; display:' + (parts.length ? 'flex' : 'none') + ';';
        box.innerHTML = parts.map(function (p) {
            var when = '';
            if (p.st) { try { when = new Date(p.st.fetchedAt).toLocaleString(window._currentLang === 'en' ? 'en-US' : 'ko-KR'); } catch (e) { when = ''; } }
            var tip = p.code + (p.name ? ' · ' + p.name : '') + '\n' + (p.st ? (p.st.rows || []).length + _t('건 · ', ' rows · ') + when
                : _t('아직 조회하지 않았습니다 — 고른 뒤 [SAP 조회]', 'Not fetched yet — pick it, then [Fetch from SAP]'));
            return '<button type="button" data-bom-part="' + _esc(p.code) + '" title="' + _esc(tip) + '" style="' + window._uiPillStyle(p.code === now)
                + ' font-family:inherit; max-width:240px; overflow:hidden; text-overflow:ellipsis;' + (p.st ? '' : ' border-style:dashed; font-weight:normal;') + '">'
                + _esc(p.code + (p.name ? ' ' + p.name : '')) + (p.st ? '' : ' · ' + _t('미조회', 'not fetched'))
                + (p.listed ? '' : ' <span data-bom-drop="' + _esc(p.code) + '" title="' + _esc(_t('비교표에 없는 부품 — 조회해 둔 BOM 지우기', 'Not in the table — delete this saved BOM')) + '" style="margin-left:4px;">✕</span>')
                + '</button>';
        }).join('');
    };

    // 🆕 [2026-10-20] 이 부품 타입의 item code — Summary '주요자재' 표에서 가져온다.
    //    그전엔 _bomDefaultMaterial()(= 그 모델의 **완제품** KTK 코드)이 들어가 있어서,
    //    AD BD BOM을 열어도 자재번호 칸에 완제품 번호가 적혀 있었다. 부품 BOM을 보려는
    //    건데 완제품을 조회하게 되니 열 때마다 사람이 손으로 고쳐야 했다.
    //    ⚠️ 카테고리명을 여기에 박지 말 것 — ELEC_CATEGORY_TO_VIEW(js/23, 데이터)를
    //       **거꾸로** 쓴다. 뷰가 늘어나면 거기 한 줄만 추가하면 이쪽도 따라온다.
    window._elecBomItemCode = function (type) {
        var map = window.ELEC_CATEGORY_TO_VIEW || {};
        var cats = Object.keys(map).filter(function (c) { return map[c] === type; });
        if (!cats.length) return '';

        // 어느 모델의 주요자재인지 — BOM 탭이 보고 있는 모델을 따른다.
        var unit = window._bomActiveUnit ? window._bomActiveUnit() : '';
        var models = (window.tabData && window.tabData.projectModels) || [];
        var idx = 0;
        for (var i = 0; i < models.length; i++) {
            if ((models[i].unitId || '') === (unit || '')) { idx = i; break; }
        }

        // 화면에 떠 있는 값이 가장 최신이다(저장 전 편집 포함) — 없으면 저장된 값으로.
        var rows = [];
        try {
            if (window.collectMaterialRows && document.getElementById('sum-materials-rows-a-' + idx)) {
                rows = window.collectMaterialRows(true, idx) || [];
            }
        } catch (e) { rows = []; }
        if (!rows.length) rows = (models[idx] && models[idx].materials) || [];

        for (var j = 0; j < rows.length; j++) {
            if (cats.indexOf(String(rows[j].category || '').trim()) === -1) continue;
            var code = _ktkToMatnr(rows[j].ktkPn || '');   // "502574_MVD>..." → 앞 자재번호만
            if (code) return code;
        }
        return '';
    };

    // 🪟 [2026-11-30 사용자 요청 "BOM 버튼을 누르면 여백 모달로 — SPEC 과 BOM 을 비교해서 볼 수 있도록"]
    //    예전엔 BOM 을 누르면 SPEC 비교표를 **숨기고** 그 자리에 BOM 을 그렸고 제목도 'PANEL BOM' 으로 바꿨다.
    //    이제 SPEC 화면·제목('PANEL')은 그대로 두고, BOM 은 페이지 여백 맞춤 모달(js/19 MODAL_FIT_WIDE —
    //    오른쪽 절반에 붙고 페이지가 왼쪽으로 비킨다)에 띄운다.
    //    ⚠️ BOM 코드를 복제하지 않는다 — HTML 의 `#eh-bom-btns`(자재번호·다단계·SAP 조회·환율·🔍·엑셀)와
    //    `#elec-view-bom`(표) 요소를 **id 그대로 모달 안으로 옮긴다**. 그래서 `_elecBomRender`·`_elecBomFetch`·
    //    `_elecBomExportExcel`·검색(`_BOM_SEARCH.elec`)·뷰 상태 줄기(`_bomVisibleRows`)가 손 안 대고 그대로 돈다.
    //    ⚠️ 옮긴 뒤엔 `#tab-elecparts` 밖이라 그 탭 범위 CSS 가 안 닿는다 → styles.css·js/21 에 `#elec-bom-box` 를 같이 적었다.
    var _ELEC_BOM_OV = 'elec-bom-overlay', ELEC_BOM_ONE_ROW_W = 1060;   // 이보다 좁으면 도구를 둘째 줄로
    window._elecBomIsOpen = function () {
        var ov = document.getElementById(_ELEC_BOM_OV);
        return !!(ov && ov.style.display !== 'none' && !ov.classList.contains('page-parked'));
    };
    var _elecBomEnsureModal = function () {
        var ov = document.getElementById(_ELEC_BOM_OV);
        if (ov) return ov;
        ov = document.createElement('div');
        ov.id = _ELEC_BOM_OV;
        ov.style.cssText = 'display:none; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
        ov.innerHTML = '<div id="elec-bom-box" style="pointer-events:all; position:fixed; left:50%; top:8%;'
            + ' transform:translateX(-50%); width:min(1100px,94vw); height:80vh; display:flex; flex-direction:column;'
            + ' background:#fff; border:1px solid #a3d9e0; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
            + '<div id="elec-bom-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between;'
            + ' padding:13px 18px; background:#e0f5f7; border-bottom:1px solid #a3d9e0; color:#00707d; font-weight:bold; font-size:15px; cursor:grab;">'
            + '<span id="elec-bom-title" style="flex-shrink:0; white-space:nowrap;"></span>'
            // 🪟 [2026-11-30 사용자 요청 "이동 배치"] 자재번호·전개·SAP 조회·환율·🔍·엑셀 줄은 따로 한 줄을 두지 않고
            //    머리 줄(제목과 ✕ 사이)에 둔다 — 표에 세로 자리를 더 준다. 입력칸·선택상자 위에서 누르면 창이 안 끌린다(js/19).
            + '<div id="elec-bom-tools" style="flex:1; min-width:0; display:flex; align-items:center; margin:0 10px 0 14px;'
            + ' font-weight:normal; font-size:13px; color:#333; cursor:default;"></div>'
            + '<button onclick="window._elecBomClose()" title="' + _t('닫기', 'Close') + '" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border);'
            + ' color:var(--modal-icon-text); border-radius:6px; font-size:16px; cursor:pointer; width:28px; height:28px;">✕</button></div>'
            + '<div id="elec-bom-mbody" style="flex:1; min-height:0; display:flex; flex-direction:column; padding:8px 12px 12px;"></div></div>';
        document.body.appendChild(ov);
        // 헤더의 BOM 도구 묶음과 표를 **그대로** 옮긴다(id·이벤트·입력값 유지)
        var btns = document.getElementById('eh-bom-btns');
        if (btns) {
            document.getElementById('elec-bom-tools').appendChild(btns);
            btns.style.cssText = 'display:flex; align-items:center; row-gap:4px; flex:1; min-width:0; white-space:nowrap;';
            // SPEC 헤더에 있던 🔽 펼치기·📁 NAS 를 같은 모양으로(엑셀 저장 뒤에 — 🔍 는 엑셀 바로 앞에 붙는다)
            var BTN = 'padding:6px 12px; background:#e0f5f7; color:#00707d; border:none; border-radius:6px; font-size:13px;'
                    + ' font-weight:bold; cursor:pointer; transition:background .15s; margin-left:4px; white-space:nowrap;';
            [['ep-bom-toggle-btn', 'window._elecBomToggleAll()', _t('🔼 접기', '🔼 Collapse'), _t('하위 레벨 모두 접기', 'Collapse lower levels')],
             ['ep-bom-nas-btn', 'window._elecBomOpenNas()', '📁 NAS', _t('이 부품 구분의 NAS 폴더(PARTS)', 'NAS folder of this part category (PARTS)')]
            ].forEach(function (d) {
                var b = document.createElement('button');
                b.id = d[0]; b.setAttribute('onclick', d[1]); b.textContent = d[2]; b.title = d[3]; b.style.cssText = BTN;
                btns.appendChild(b);
            });
            // 🎨 [2026-11-30 사용자 요청 "SAP 조회 호버가 여전히 파랑"] 모달로 옮긴 버튼의 hover 는 인라인 onmouseover 가
            //    옛 청록(#b8e0e8·#a3d9e0)을 칠했는데, 그걸 팔레트로 바꾸는 규칙이 페이지 헤더 범위라 모달 안엔 안 닿았다
            //    → 앱 공용 hover 클래스(ep-theme-hover-btn — js/21 이 테마색을 준다)로 바꾸고 인라인 hover 는 뗀다.
            Array.prototype.forEach.call(btns.querySelectorAll('button'), function (bt) {
                bt.classList.add('ep-theme-hover-btn');
                bt.removeAttribute('onmouseover'); bt.removeAttribute('onmouseout');
                bt.onmouseover = null; bt.onmouseout = null;
            });
        }
        var view = document.getElementById('elec-view-bom');
        if (view) {
            document.getElementById('elec-bom-mbody').appendChild(view);
            view.style.flex = '1';
            view.style.minHeight = '0';
        }
        if (window._makeDraggable) { try { window._makeDraggable('elec-bom-box', 'elec-bom-drag'); } catch (e) { /* 모달 틀 실패가 BOM 을 막지 않게 */ } }
        if (window._bindClickToFront) { try { window._bindClickToFront(_ELEC_BOM_OV); } catch (e) { /* 〃 */ } }
        // 📐 [2026-12-23] 도구가 제목·창 단추와 한 줄에 안 들어가는 폭(여백 맞춤 창은 600px)이면 제목 밑 둘째 줄로 — 좁은 가운데 칸에서 세 줄로 접혀 윗줄이 잘렸다.
        //    그래도 모자라면 단추 글자를 접는 것은 페이지 헤더와 같은 js/89(`#elec-bom-tools`).
        var box = document.getElementById('elec-bom-box');
        if (window.ResizeObserver) new ResizeObserver(function () { box.classList.toggle('bom-narrow', box.offsetWidth < ELEC_BOM_ONE_ROW_W); }).observe(box);
        if (window._hdrFitScan) window._hdrFitScan();
        return ov;
    };

    window._elecBomOpen = function (type) {
        window._elecBomType = type;
        var ov = _elecBomEnsureModal();
        // ⚠️ 옮긴 뒤에도 `_switchElecView`(js/23)의 선택자(`#elec-view-bom`·`[id^="eh-"][id$="-btns"]`)에 걸려
        //    숨겨질 수 있다 — 열 때마다 다시 보이게 한다.
        var bomEl = document.getElementById('elec-view-bom');
        if (bomEl) bomEl.style.display = 'flex';
        var bomBtns = document.getElementById('eh-bom-btns');
        if (bomBtns) bomBtns.style.display = 'flex';
        // 전용 도표가 없는 구분은 ELEC_VIEW_META에 없다 — 등록된 부품 종류에서 받는다(js/50).
        var meta = (window.ELEC_VIEW_META && window.ELEC_VIEW_META[type])
                || (window.ELEC_PART_TYPES && window.ELEC_PART_TYPES[type]);
        var tEl = document.getElementById('elec-bom-title');
        if (tEl) tEl.textContent = '🧱 BOM — ' + (meta ? (meta.icon + ' ' + meta.label) : String(type || '').toUpperCase());
        var matEl = document.getElementById('ep-bom-material');
        if (matEl) {
            var parts = window._elecBomParts(type), pk = window.tabData.elecBomPick;
            var saved = parts.some(function (p) { return p.code === pk[type]; }) ? pk[type] : '';   // 마지막에 보던 부품
            var itemCode  = window._elecBomItemCode(type) || '';
            var legacyAuto = window._bomDefaultMaterial() || '';  // 옛 자동입력값(= 모델 완제품 코드)

            // ⚠️⚠️ [2026-10-20 당일 수정] 처음엔 `saved`를 무조건 앞세웠는데, 그러면 이 기능이
            //    **이미 한 번 열어본 프로젝트에선 영원히 안 보인다** — 옛 코드가 완제품 코드를
            //    자동으로 넣고 그대로 저장해 뒀기 때문이다(사용자 제보: "업데이트가 미적용").
            //    사람이 직접 고른 값은 지켜야 하지만, 저장된 값이 **옛 자동입력값과 똑같으면**
            //    그건 사람의 선택이 아니라 기계가 넣은 것이므로 부품 코드로 바꾼다.
            //    (완제품 코드를 일부러 보려던 경우는 칸을 직접 고치면 그 값이 유지된다.)
            if (saved && itemCode && saved === legacyAuto && itemCode !== saved) saved = '';

            matEl.value = saved || itemCode || (parts[0] && parts[0].code) || legacyAuto || '';
            pk[type] = matEl.value;
            window._elecBomSetStatus('', '');
        }
        ov.classList.remove('page-parked');
        ov.style.display = 'block';
        if (window.bringModalToFront) { try { window.bringModalToFront(_ELEC_BOM_OV); } catch (e) { /* 무시 */ } }
        window._elecBomRender();
        if (window._elecBomSyncToggleBtn) window._elecBomSyncToggleBtn();
        if (window._elecUpdateModeToggle) window._elecUpdateModeToggle('bom');
        // 🧭 [2026-11-26] PARTS 에 다시 들어오면 BOM 으로 열리게(js/23 switchTab 이 읽는다)
        try { localStorage.setItem('gantt_elec_mode', 'bom'); } catch (e) { /* 무시 */ }
    };

    // 닫기 — SPEC 화면은 원래 뒤에 그대로 있으므로 모달만 닫고 토글을 SPEC 으로 돌린다.
    window._elecBomClose = function () {
        window._elecBomType = null;
        var ov = document.getElementById(_ELEC_BOM_OV);
        if (ov) ov.style.display = 'none';
        // js/04c 의 '보이는 BOM 이면 다시 그린다' 판정이 닫힌 모달을 열린 것으로 보지 않게
        var bomEl = document.getElementById('elec-view-bom');
        if (bomEl) bomEl.style.display = 'none';
        if (window._elecUpdateModeToggle) window._elecUpdateModeToggle('spec');
        try { localStorage.setItem('gantt_elec_mode', 'spec'); } catch (e) { /* 무시 */ }
    };

    window._elecBomSetStatus = function (msg, kind) {
        var el = document.getElementById('ep-bom-status');
        if (!el) return;
        var color = kind === 'error' ? '#b1432f' : (kind === 'busy' ? '#00707d' : '#666');
        el.style.color = color;
        el.innerHTML = msg ? _esc(msg) : '';
    };

    window._elecBomSetNote = function (el) {
        var type = window._elecBomType;
        if (!type) return;
        var st = window._elecBomGetStore(type);
        el.title = el.value;
        if (!st) return;
        st.notes = st.notes || {};
        if (el.value && el.value.trim()) st.notes[el.dataset.bomNote] = el.value;
        else delete st.notes[el.dataset.bomNote];
        if (window._markNonGanttDirty) window._markNonGanttDirty();
    };

    window._elecBomSetLoc = function (el) {
        var type = window._elecBomType;
        if (!type) return;
        var st = window._elecBomGetStore(type);
        el.title = el.value;
        if (!st) return;
        st.locations = st.locations || {};
        if (el.value && el.value.trim()) st.locations[el.dataset.bomLoc] = el.value;
        else delete st.locations[el.dataset.bomLoc];
        if (window._markNonGanttDirty) window._markNonGanttDirty();
    };

    window._elecBomExportExcel = async function () {
        var type = window._elecBomType;
        if (!type) return;
        var st = window._elecBomGetStore(type);
        if (!st || !st.rows || !st.rows.length) {
            if (window.showToast) window.showToast(_t('내보낼 BOM이 없습니다 — 먼저 조회해주세요.', 'No BOM to export — run a lookup first.'), 'warning');
            return;
        }
        // [2026-10-19] 메인 BOM 탭과 같은 규칙 — 뷰 상태(접힘/정렬)를 그대로 따라간다.
        //   같은 "📊 엑셀 저장" 버튼인데 탭마다 다르게 동작하면 안 된다.
        var visibleRows = window._bomVisibleRows(st);
        if (!visibleRows.length) {
            if (window.showToast) window.showToast(_t('화면에 보이는 행이 없습니다 — 펼친 뒤 다시 시도해주세요.', 'No visible rows — expand the tree and try again.'), 'warning');
            return;
        }
        try {
            if (typeof XLSX === 'undefined') throw new Error(_t('엑셀 라이브러리를 불러오지 못했습니다.', 'Excel library not loaded.'));
            var en = window._currentLang === 'en';
            var head = [_t('레벨', 'Level')].concat(BOM_COLUMNS.map(function (c) { return en ? c.en : c.ko; })).concat([_t('비고', 'Note')]);
            var aoa = [head];
            if (st.parent) {
                aoa.push([0].concat(BOM_COLUMNS.map(function (c) {
                    if (c.loc) return '';
                    if (c.usd) return _usdNum(st.parent);
                    return c.key === '_UNITPRICE' ? _unitPrice(st.parent.STPRS1, st.parent.PEINH1) : (st.parent[c.key] || '');
                })).concat(['']));
            }
            var ordered = _sortRows(st)
                ? visibleRows
                : visibleRows.map(function (r, i) { return { r: r, i: i }; })
                    .sort(function (a, b) { return (a.r._level - b.r._level) || (a.i - b.i); })
                    .map(function (x) { return x.r; });
            ordered.forEach(function (r) {
                aoa.push([r._level].concat(BOM_COLUMNS.map(function (c) {
                    if (c.key === '_UNITPRICE') { var p = parseFloat(String(r.STPRS1 || '').replace(/,/g, '')); var u = parseInt(r.PEINH1 || '1', 10) || 1; return isNaN(p) ? '' : Math.round(p / u * 100) / 100; }
                    if (c.key === 'MENGE') { var q = parseFloat(String(r.MENGE || '').replace(/,/g, '')); return isNaN(q) ? (r.MENGE || '') : q; }
                    if (c.usd) return _usdNum(r);
                    if (c.loc) return _locOf(st, r);
                    return r[c.key] || '';
                })).concat([(st.notes && st.notes[r.IDNRK]) || '']));
            });
            var wb = XLSX.utils.book_new();
            var ws = XLSX.utils.aoa_to_sheet(aoa);
            // 레벨·구성부품·내역·내역2·Loc·수량·단위·KRW·USD·상태·Group2·제조사·담당자·비고
            ws['!cols'] = [{ wch: 6 }, { wch: 11 }, { wch: 36 }, { wch: 20 }, { wch: 8 }, { wch: 8 }, { wch: 6 },
                           { wch: 12 }, { wch: 12 }, { wch: 7 }, { wch: 18 }, { wch: 16 }, { wch: 13 }, { wch: 24 }];
            XLSX.utils.book_append_sheet(wb, ws, 'BOM');
            if (typeof applyExcelStyles === 'function') applyExcelStyles(wb);
            // 메인 BOM 탭과 같은 규칙 — 내보낸 행의 최대 레벨로 단일/다단계를 판정해 파일명에 박는다.
            var maxLv = ordered.reduce(function (m, r) { return Math.max(m, r._level || 0); }, 0);
            var modeTag = maxLv > 1 ? _t('다단계', 'multi') : _t('단일', 'single');
            var fileName = 'SAP_BOM_' + type.toUpperCase() + '_' + (st.material || '') + '_' + modeTag + '_'
                + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '.xlsx';
            var res = await fetch('http://127.0.0.1:5000/sap-save-export', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fileName: fileName, dataBase64: XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) })
            });
            var d = await res.json();
            if (window.showToast) {
                var hiddenCnt = st.rows.length - visibleRows.length;
                var okMsg = (d.message || _t('BOM을 엑셀로 저장했습니다.', 'Saved BOM to Excel.'))
                    + ' (' + modeTag + ', ' + ordered.length + _t('행', ' rows')
                    + (hiddenCnt > 0 ? _t(' · 접힌 ' + hiddenCnt + '행 제외', ' · ' + hiddenCnt + ' collapsed rows excluded') : '') + ')';
                window.showToast(d.ok ? ('📊 ' + okMsg) : ('⚠️ ' + (d.error || _t('엑셀 저장 실패', 'Failed'))), d.ok ? 'success' : 'error');
            }
        } catch (e) {
            if (window.showToast) window.showToast('⚠️ ' + (e && e.message ? e.message : String(e)), 'error');
        }
    };

    window._elecBomToggle = function (idx) {
        var type = window._elecBomType;
        if (!type) return;
        var st = window._elecBomGetStore(type);
        if (!st) return;
        st._collapsed = st._collapsed || {};
        st._collapsed[idx] = !st._collapsed[idx];
        window._elecBomRender();
        if (window._elecBomSyncToggleBtn) window._elecBomSyncToggleBtn();
    };

    // 전자부품 BOM 전용 ALV 레이아웃 — 설치지점(EBORT)과 레벨(STUFE)을 같이 주는 레이아웃.
    // 🆕 [2026-10-27] "none"(화면 기본값 그대로)은 SAP ID가 팀 공용이라 누가 그 화면에서
    //    레이아웃을 바꿔버리면 EBORT가 통째로 사라지는 사고가 또 났다(사용자 제보, 301782).
    //    `none`은 "저장된 적 없는 그 순간의 화면 상태"라 이름으로 복구할 방법이 없었다 —
    //    그래서 그 상태(STUFE+EBORT, 정렬 없음)를 그대로 **이름 붙여 저장**했다: `/KTK_LOC`
    //    (SAP "레이아웃 변경" 다이얼로그에서 설치지점을 표시 열로 옮기고 정렬 탭은 비워 둔 채
    //    저장, 전역/비기본값으로 — 팀원 기본 화면은 안 건드림, 2026-10-27 라이브 세션에서
    //    직접 저장·검증). 이제 조회마다 이 이름을 **강제 선택**하므로, 누가 화면 기본값을
    //    또 바꿔도 다음 조회는 영향받지 않는다. 상세: docs/sap-lookup.md.
    var _ELEC_BOM_LAYOUT = '/KTK_LOC';

    window._elecBomFetch = async function () {
        var type = window._elecBomType;
        if (!type) return;
        var matEl = document.getElementById('ep-bom-material');
        var material = (matEl ? matEl.value : '').trim();
        if (!material) {
            if (window.showToast) window.showToast(_t('자재번호를 입력해주세요.', 'Enter a material number.'), 'warning');
            if (matEl) matEl.focus();
            return;
        }
        var explosion = (document.getElementById('ep-bom-explosion') || {}).value || 'multi';
        var btn = document.getElementById('ep-bom-fetch-btn');
        var key = 'ep:' + type + '|' + material;      // 🚦 위 bomFetchFromSap 와 같은 규칙
        if (window._bomInflight[key]) {
            if (window.showToast) window.showToast(_t('이 자재는 이미 조회 중입니다 — 끝나면 표가 바뀝니다.', 'Already fetching this material.'), 'info');
            return;
        }
        var setBusy = function (on) { window._bomBusyMark(key, on, btn, 'ep:'); };
        // 🆕 [2026-10-20 실측으로 정정] 전자부품 BOM은 설치지점이 핵심인데, 예전엔 `/LOC`을 썼다.
        //  ⚠️ `/LOC`은 EBORT를 주긴 하지만 **정렬이 걸려 있다.** 설치지점이 여러 곳인 부품은
        //     ALV가 행을 쪼개 주는데(첫 행에만 구성부품, 나머지는 EBORT만), 정렬되면 그
        //     '나머지 행'들이 전부 뒤로 몰려 **어느 부품 것인지 알 수 없게 된다** — 연속 행엔
        //     EBORT 말고 아무 값도 없다(실측). 자재 303222에서 101454 하나가 199개를 다 먹었다.
        //  ✅ 화면 기본 레이아웃('none')은 STUFE·EBORT를 둘 다 주면서 **자연 순서**라 연속 행이
        //     제 부품 바로 뒤에 온다. 실측: 264행(부품 65 + 연속 199), 사용자 엑셀 export와
        //     순서 일치, 64개 부품 전부 '지점 수 = 수량' 정확히 맞음.
        //  · `show_location=1` = ZPP033 초기화면 Option의 "Location Information" 체크박스
        //  · `/LOC`은 STUFE(레벨)와 EBORT(설치지점)를 같이 주는 유일한 레이아웃 — 기본 `/STD_MC`엔
        //    EBORT가 아예 없고, `/SEOK_설치지점_재`는 EBORT는 있지만 STUFE가 없어 계층을 못 만든다
        //    (세 레이아웃 실측 비교 2026-10-16).
        //  · `/LOC`엔 WGBEZ60(Group2)이 없지만 ZMM009 보강이 같은 값을 채워주므로 손실 없음.
        var url = 'http://127.0.0.1:5000/sap-bom?material=' + encodeURIComponent(material)
            + '&plant=1000&explosion=' + encodeURIComponent(explosion)
            + '&show_location=1&layout=' + encodeURIComponent(_ELEC_BOM_LAYOUT);
        setBusy(true);
        // 조회하는 부품으로 화면을 먼저 옮긴다. 받는 동안 다른 부품을 골라도 결과는 조회한 부품 자리에 들어간다.
        _elecBomBag(type);
        window.tabData.elecBomPick[type] = material;
        window._elecBomRender();
        var mine = function () { return window._elecBomType === type && window.tabData.elecBomPick[type] === material; };
        var say = function (msg, kind) { if (mine()) window._elecBomSetStatus(msg, kind); };
        say(_t('SAP에서 BOM을 전개하는 중입니다…', 'Exploding BOM in SAP…'), 'busy');
        try {
            var data = null, parsed = null, attempt = 0;
            while (attempt < 2) {
                attempt++;
                var res = await fetch(url);
                data = await res.json();
                if (!data || !data.ok) throw new Error((data && data.error) || _t('조회 실패', 'Lookup failed'));
                if (data.source === 'grid') { parsed = window._bomParseSapText(data.text); if (parsed) break; }
                if (attempt < 2) say(_t('결과 화면을 못 읽어 재시도합니다…', 'Retrying…'), 'busy');
            }
            if (!parsed) {
                throw new Error(_t('SAP가 BOM 결과 표 대신 다른 화면을 돌려줬습니다(source: ' + (data && data.source) + ').', 'SAP returned a non-table screen (source: ' + (data && data.source) + ').'));
            }
            say(_t('구성품 정보를 ZMM009로 보강하는 중입니다…', 'Enriching via ZMM009…'), 'busy');
            var enrich = await window._bomEnrichFromZmm009(parsed.rows, function (done, total) {
                say(_t('구성품 정보 보강 중… ' + done + '/' + total, 'Enriching… ' + done + '/' + total), 'busy');
            });
            var initCollapsed = {};
            if (explosion === 'multi' && parsed.hierarchyOk) {
                parsed.rows.forEach(function (r, i) {
                    var n = parsed.rows[i + 1];
                    if (n && n._level > r._level) initCollapsed[i] = true;
                });
            }
            window.tabData = window.tabData || {};
            var bag = _elecBomBag(type), prev = bag[type + '@' + material] || {};
            bag[type + '@' + material] = {
                enrich: enrich, _collapsed: initCollapsed,
                material: material, plant: '1000', explosion: explosion,
                tcode: data.tcode || '', fetchedAt: new Date().toISOString(),
                // ⚠️⚠️ [2026-10-20] 레이아웃 적용 여부를 **반드시 들고 있는다.** 전엔 이 값을
                //    버려서, `/LOC`이 안 먹어도 화면에 아무 말이 없었다 — 설치지점만 빈 채로
                //    "조회 성공"처럼 보였다(사용자 제보: "loc는 그대로"). 메인 BOM 탭엔 원래
                //    이 표시가 있었는데 여기만 빠져 있었다. 조용히 삼키지 말 것(CLAUDE.md).
                layout: _ELEC_BOM_LAYOUT, layoutApplied: data.layoutApplied,
                // 설치지점이 제대로 붙었는지 판단할 신호 두 가지.
                hasEbort: (parsed.cols || []).indexOf('EBORT') >= 0,
                locOverflow: parsed.locOverflow || 0,
                hierarchyOk: parsed.hierarchyOk,
                layoutDiag: data.layoutDiag || '',
                cols: parsed.cols, parent: parsed.parent, rows: parsed.rows, totals: parsed.totals,
                truncated: parsed.truncated, totalRows: parsed.totalRows,
                notes: prev.notes || {},
                locations: prev.locations || {}
            };
            if (window._markNonGanttDirty) window._markNonGanttDirty();
            say('', '');
            if (mine()) { window._elecBomRender(); window._elecBomSyncToggleBtn(); } else window._elecBomRenderParts();
            if (window.showToast) window.showToast(_t(material + ' BOM ' + parsed.rows.length + '건을 가져왔습니다.', 'Fetched ' + parsed.rows.length + ' BOM rows of ' + material + '.'), 'success');
        } catch (e) {
            say('⚠️ ' + (e && e.message ? e.message : String(e)), 'error');
            if (window.showToast) window.showToast('⚠️ ' + (e && e.message ? e.message : String(e)), 'error');
        } finally {
            setBusy(false);
        }
    };

    window._elecBomRender = function () {
        var tbody = document.getElementById('ep-bom-body');
        var thead = document.getElementById('ep-bom-thead');
        if (!tbody || !thead) return;
        var en = window._currentLang === 'en';
        var type = window._elecBomType;
        if (!type) return;
        var st = window._elecBomGetStore(type);
        window._elecBomRenderParts();

        var ROW_H = '24px';
        var zebraClass = function (level, pos) {
            return level === 1 ? (pos % 2 ? 'bom-row-l1-alt' : 'bom-row-l1') : (pos % 2 ? 'bom-row-sub-alt' : 'bom-row-sub');
        };
        var epRateEl = document.getElementById('ep-bom-usd-rate');
        if (epRateEl && document.activeElement !== epRateEl) epRateEl.value = window._bomUsdRate();

        var TD = 'padding:2px 5px; border:1px solid #cfe3e5; font-size:11.5px; box-sizing:border-box; height:' + ROW_H + ';';
        var thS = 'padding:3px 5px; border:1px solid #cfe3e5; text-align:center; white-space:nowrap; font-size:11.5px;';
        var cellStyle = function (c, extra) {
            return TD + (c.align ? ' text-align:' + c.align + ';' : '') + (c.mono ? ' font-family:monospace;' : '')
                + (c.nowrap ? ' white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:' + c.w + ';' : '') + (extra || '');
        };
        var valueOf = function (row, c) {
            if (c.key === '_UNITPRICE') return _priceCell(row);
            if (c.usd) return _usdCell(row);
            if (c.loc) return _locOf(st, row);
            return row[c.key] || '';
        };
        // Elec Parts 탭의 SPEC 표 규칙이 `text-align:center !important`라 인라인으로는 못 이긴다 —
        // 열의 align을 클래스로 넘겨 styles.css의 `#elec-view-bom ... td.bom-al-*`가 받게 한다.
        var alCls = function (c) { return ' class="bom-al-' + (c.align || 'center') + '"'; };
        var renderLocCell = function (r, extra) {
            var lv = _locOf(st, r);
            return '<td class="bom-al-left" style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + ';' + (extra || '') + ' position:relative;" onclick="event.stopPropagation()">'
                + '<input type="text" value="' + _esc(lv) + '" data-bom-loc="' + _esc(r.IDNRK) + '" title="' + _esc(lv) + '" '
                + 'oninput="window._elecBomSetLoc(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>';
        };

        var sortInd = function (c) {
            if (!st || !st._sort || st._sort.key !== c.key) return '';
            return window._uiSortMark(st._sort.dir === 'asc');
        };
        var colCount = BOM_COLUMNS.length + 2;
        thead.innerHTML = '<tr>'
            + '<th style="' + thS + ' width:46px; cursor:pointer;" onclick="window.bomResetSort(\'elec\')"'
            + ' title="' + _esc(_t('원래 순서(SAP 계층)로 되돌리기', 'Reset to original SAP order')) + '">'
            + _esc(_t('레벨', 'Level')) + ((st && st._sort) ? '<span style="color:#00707d;"> ↺</span>' : '') + '</th>'
            + BOM_COLUMNS.map(function (c) {
                return '<th style="' + thS + ' width:' + c.w + '; cursor:pointer;"'
                    + ' onclick="window.bomSortBy(\'' + c.key + '\', \'elec\')"'
                    + ' title="' + _esc(_t('클릭: 오름/내림차순 정렬', 'Click to sort asc/desc')) + '">'
                    + _esc(en ? c.en : c.ko) + sortInd(c) + '</th>';
            }).join('')
            + '<th style="' + thS + ' width:100px;">' + _esc(_t('비고', 'Note')) + '</th>'
            + '</tr>';

        if (!st || !st.rows || !st.rows.length) {
            var mEl = document.getElementById('ep-bom-meta');
            if (mEl) mEl.innerHTML = '';   // 앞에 보던 부품의 자재번호·건수가 남지 않게
            tbody.innerHTML = '<tr><td colspan="' + colCount + '" style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px; border:1px solid #cfe3e5;">'
                + _esc(_t('아직 조회한 BOM이 없습니다. 위에서 자재번호를 확인하고 "SAP 조회"를 누르세요.', 'No BOM yet. Enter a material number and press "Fetch from SAP".'))
                + '</td></tr>';
            return;
        }

        st._collapsed = st._collapsed || {};
        var html = '';

        if (st.parent) {
            html += '<tr class="bom-row bom-row-top">'
                + '<td style="' + TD + ' text-align:center; color:#00707d; font-weight:bold;">0</td>'
                + BOM_COLUMNS.map(function (c) {
                    if (c.loc) return '<td' + alCls(c) + ' style="' + cellStyle(c) + '"></td>';
                    return '<td' + alCls(c) + ' style="' + cellStyle(c) + '">' + _esc(valueOf(st.parent, c)) + '</td>';
                }).join('')
                + '<td style="' + TD + '"></td></tr>';
        }

        // ── 계층 정상 — 모자 관계를 그린다(정렬 중이어도 동일: 형제끼리만 재배열,
        //    부모 바로 다음에 그 자식들이 오는 건 그대로다 — 2026-11-18 사용자 제보 대응,
        //    메인 BOM 탭과 같은 규칙) ──────────────────────────────────────
        var walk = _bomVisibleWalk(st);
        if (walk) {
            var visIdx3 = 0;
            walk.forEach(function (item) {
                var r = item.row, i = item.idx, hasChild = item.hasChild, collapsed = item.collapsed;
                var zcls = zebraClass(r._level, visIdx3);
                visIdx3++;
                var ind = (r._level - 1) * 12;
                var tw = hasChild
                    ? '<span onclick="event.stopPropagation(); window._elecBomToggle(' + i + ')" title="' + _esc(_t('하위 구성품 접기/펴기', 'Collapse/expand')) + '" style="cursor:pointer; color:#00707d; user-select:none; display:inline-block; width:20px; height:20px; line-height:20px; text-align:center; font-size:13px; vertical-align:middle;">' + (collapsed ? '&#9658;' : '&#9660;') + '</span>'
                    : '<span style="color:#cfe3e5;">&#183;</span>';
                var nt = (st.notes && st.notes[r.IDNRK]) || '';
                var meH = String(r.IDNRK || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                html += '<tr class="bom-row ' + zcls + '" style="cursor:pointer;"'
                    + ' onclick="window.bomSelectComponent(\'' + meH + '\')">'
                    + '<td style="' + TD + ' white-space:nowrap;">'
                    + '<span style="display:inline-block; width:' + ind + 'px;"></span>' + tw
                    + ' <span style="color:#666;">' + r._level + '</span></td>'
                    + BOM_COLUMNS.map(function (c) {
                        if (c.loc) return renderLocCell(r, '');
                        var v = valueOf(r, c);
                        var pad = (c.key === 'OJTXP') ? ' padding-left:' + (5 + ind) + 'px;' : '';
                        return '<td' + alCls(c) + ' style="' + cellStyle(c, pad) + '" title="' + _esc(v) + '">' + _esc(v) + '</td>';
                    }).join('')
                    + '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + '; position:relative;" onclick="event.stopPropagation()">'
                    + '<input type="text" value="' + _esc(nt) + '" data-bom-note="' + _esc(r.IDNRK) + '" title="' + _esc(nt) + '" '
                    + 'oninput="window._elecBomSetNote(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                    + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>'
                    + '</tr>';
            });
            tbody.innerHTML = html;
            _elecBomRenderMeta(st, en);
            return;
        }

        // ── 계층이 깨진 상태에서 정렬까지 걸려 있으면 — 평면으로 그린다(기존 동작 그대로,
        //    계층 정상일 땐 위 분기에서 이미 return 했다) ──────────────────────
        var epSorted = _sortRows(st);
        if (epSorted) {
            epSorted.forEach(function (r, vi) {
                var n2 = (st.notes && st.notes[r.IDNRK]) || '';
                // 🔗 [2026-10-20] 행 클릭 → AI 문답 조회 칩. 메인 BOM 탭엔 처음부터 있었는데
                //    Elec Parts 내장 BOM에만 빠져 있었다(여기서 조회를 더 자주 쓰는데도).
                //    Loc./비고 칸은 각자 stopPropagation을 하고 있어 편집과 안 겹친다.
                var meS = String(r.IDNRK || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                html += '<tr class="bom-row ' + zebraClass(r._level, vi) + '" style="cursor:pointer;"'
                    + ' onclick="window.bomSelectComponent(\'' + meS + '\')">'
                    + '<td style="' + TD + ' text-align:center; color:#666;">' + r._level + '</td>'
                    + BOM_COLUMNS.map(function (c) {
                        if (c.loc) return renderLocCell(r, '');
                        var v = valueOf(r, c);
                        return '<td' + alCls(c) + ' style="' + cellStyle(c) + '" title="' + _esc(v) + '">' + _esc(v) + '</td>';
                    }).join('')
                    + '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + '; position:relative;" onclick="event.stopPropagation()">'
                    + '<input type="text" value="' + _esc(n2) + '" data-bom-note="' + _esc(r.IDNRK) + '" title="' + _esc(n2) + '" '
                    + 'oninput="window._elecBomSetNote(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                    + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>'
                    + '</tr>';
            });
            tbody.innerHTML = html;
            _elecBomRenderMeta(st, en);
            return;
        }

        // ⚠️ [2026-11-05] 계층이 깨진 응답(ALV에 정렬이 걸린 경우)에서는 **모자 관계를 그리지 않는다** —
        //    접기 화살표와 들여쓰기가 곧 "이 행이 저 행의 자식"이라는 주장이라, 그대로 두면
        //    메인 BOM 탭에서 났던 그 조용한 오답(뒤섞인 모자 관계)이 여기서 그대로 재현된다.
        //    (여기 도달했다는 건 이미 계층이 깨졌다는 뜻 — _hier 는 항상 false)
        var _hier = window._bomHierOk(st);
        var hidden = -1, visIdx = 0;
        st.rows.forEach(function (r, i) {
            if (hidden !== -1) { if (r._level > hidden) return; hidden = -1; }
            var next = st.rows[i + 1];
            var hasChild = _hier && !!(next && next._level > r._level);
            var collapsed = !!st._collapsed[i];
            if (hasChild && collapsed) hidden = r._level;
            var zcls = zebraClass(r._level, visIdx);
            visIdx++;
            var ind = _hier ? (r._level - 1) * 12 : 0;
            // 🆕 [2026-10-27, 실사용 요청] 메인 BOM 탭과 같은 이유로 클릭 영역 확대(js/38 878행 참고)
            var tw = hasChild
                ? '<span onclick="event.stopPropagation(); window._elecBomToggle(' + i + ')" title="' + _esc(_t('하위 구성품 접기/펴기', 'Collapse/expand')) + '" style="cursor:pointer; color:#00707d; user-select:none; display:inline-block; width:20px; height:20px; line-height:20px; text-align:center; font-size:13px; vertical-align:middle;">' + (collapsed ? '&#9658;' : '&#9660;') + '</span>'
                : '<span style="color:#cfe3e5;">&#183;</span>';
            var nt = (st.notes && st.notes[r.IDNRK]) || '';
            var meH = String(r.IDNRK || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            html += '<tr class="bom-row ' + zcls + '" style="cursor:pointer;"'
                + ' onclick="window.bomSelectComponent(\'' + meH + '\')">'
                + '<td style="' + TD + ' white-space:nowrap;">'
                + '<span style="display:inline-block; width:' + ind + 'px;"></span>' + tw
                + ' <span style="color:#666;">' + r._level + '</span></td>'
                + BOM_COLUMNS.map(function (c) {
                    if (c.loc) return renderLocCell(r, '');
                    var v = valueOf(r, c);
                    var pad = (c.key === 'OJTXP') ? ' padding-left:' + (5 + ind) + 'px;' : '';
                    return '<td' + alCls(c) + ' style="' + cellStyle(c, pad) + '" title="' + _esc(v) + '">' + _esc(v) + '</td>';
                }).join('')
                + '<td style="padding:1px 3px; border:1px solid #cfe3e5; box-sizing:border-box; height:' + ROW_H + '; position:relative;" onclick="event.stopPropagation()">'
                + '<input type="text" value="' + _esc(nt) + '" data-bom-note="' + _esc(r.IDNRK) + '" title="' + _esc(nt) + '" '
                + 'oninput="window._elecBomSetNote(this)" onfocus="window._bomNoteFocus(this)" onblur="window._bomNoteBlur(this)" '
                + 'style="border:none; width:100%; box-sizing:border-box; background:transparent; font-size:11.5px;" placeholder="-"></td>'
                + '</tr>';
        });

        // 단위별 합계(Σ) 행은 그리지 않는다 — 메인 BOM 탭과 같은 규칙(2026-10-16 사용자 요청).

        tbody.innerHTML = html;
        _elecBomRenderMeta(st, en);
    };

    function _elecBomRenderMeta(st, en) {
        var metaEl = document.getElementById('ep-bom-meta');
        if (metaEl && st.material) {
            var when = '';
            try { when = new Date(st.fetchedAt).toLocaleString(en ? 'en-US' : 'ko-KR'); } catch (e2) { when = ''; }
            metaEl.innerHTML = '<span style="font-size:11.5px; color:#666;"><b>' + _esc(st.material) + '</b>'
                + (st.parent && st.parent.OJTXP ? ' <span style="color:#555;">' + _esc(st.parent.OJTXP) + '</span>' : '')
                + ' &middot; ' + st.rows.length + _t('건', ' rows') + ' &middot; ' + _esc(when) + '</span>';
        }
        if (st.truncated) {
            // [2026-10-19 정정] 500행은 SAP이 아니라 앱 브릿지(_sap_dump_grid)의 상한이다. 위 주석 참고.
            window._elecBomSetStatus('⚠️ ' + _t('결과가 500행에서 잘렸습니다(SAP 제한이 아니라 앱 브릿지 상한). 단일 레벨 조회를 시도하세요.', 'Result truncated at 500 rows (this app\'s bridge cap, not a SAP limit). Try single-level explosion.'), 'error');
        }
        // 📍 레이아웃 적용 여부를 메타에 같이 보여준다 — 설치지점이 비는 이유가 여기 있기 때문이다.
        if (metaEl && st.layout) {
            metaEl.innerHTML += '<span style="font-size:11.5px; color:' + (st.layoutApplied === false ? '#b1432f' : '#666') + ';"> &middot; '
                + _t('레이아웃 ', 'Layout ') + _esc(st.layout)
                + (st.layoutApplied === false ? ' ⚠️' + _t('적용 실패', ' not applied') : '') + '</span>';
        }
        // ⚠️ 이 뷰는 **설치지점이 목적**이므로, 레이아웃이 안 먹었으면 조용히 넘기지 않고
        //    무엇을 해야 하는지까지 말해준다. `/LOC`은 ZPP033(단일 레벨)에서 확인된 레이아웃이고,
        //    레이아웃 목록은 tcode마다 다르다(ZPP038엔 아예 없을 수 있음 — CLAUDE.md).
        if (!window._bomHierOk(st)) {
            // 계층이 깨진 건 설치지점 문제보다 **먼저** 말한다 — 표 자체를 믿으면 안 되는 상태다.
            var _lay2 = st.layout || '/KTK_LOC';
            window._elecBomSetStatus('⚠️ ' + _t(
                'SAP 결과가 정렬된 채로 와서 상·하위 관계를 복원할 수 없습니다(레벨만 믿을 수 있습니다). 레이아웃 "' + _lay2 + '"에 정렬이 걸렸을 수 있습니다 — SAP ALV [레이아웃 변경…] ▸ "정렬 순서" 탭을 비우고 같은 이름으로 저장한 뒤 다시 조회하세요.',
                'The SAP result came back sorted, so parent-child links cannot be restored (only levels are trustworthy). Layout "' + _lay2 + '" may carry a sort — in SAP ALV open [Change Layout…] ▸ "Sort Order", clear it, save under the same name, then re-run.'), 'error');
        } else if (st.layoutApplied === false) {
            window._elecBomSetStatus('⚠️ ' + _t(
                '설치지점(Loc.)은 "' + st.layout + '" 레이아웃이 있어야 나오는데 적용에 실패해 SAP 기본 레이아웃으로 조회됐습니다'
                    + (st.layoutDiag ? ' (' + st.layoutDiag + ')' : '')
                    + '. 전개 방식을 "단일 레벨"로 바꿔 다시 조회해보세요 — 레이아웃 목록은 ZPP033/ZPP038이 서로 다릅니다.',
                'Location needs the "' + st.layout + '" layout, but it could not be applied'
                    + (st.layoutDiag ? ' (' + st.layoutDiag + ')' : '')
                    + '. Try single-level explosion — ZPP033 and ZPP038 have different layout catalogs.'), 'error');
        } else if (st.hasEbort === false) {
            window._elecBomSetStatus('⚠️ ' + _t(
                '이 레이아웃에는 설치지점(EBORT) 열이 없습니다 — Loc. 칸이 빈 것은 조회 실패가 아니라 열 자체가 없어서입니다.',
                'This layout has no location (EBORT) column — empty Loc. cells mean the column is absent, not a failed lookup.'), 'error');
        } else if (st.locOverflow) {
            // 수량보다 많은 설치지점 행이 들어왔다 = 연속 행이 부품에서 떨어져 나왔다는 뜻.
            window._elecBomSetStatus('⚠️ ' + _t(
                '설치지점 ' + st.locOverflow + '건이 어느 부품 것인지 확인되지 않아 버렸습니다 — 그리드에 정렬이 걸린 레이아웃일 수 있습니다. 표에 보이는 설치지점은 부품별 수량만큼만 채워져 있습니다.',
                st.locOverflow + ' location rows could not be matched to a component (the grid layout may be sorted); shown locations are capped at each component quantity.'), 'error');
        } else if (st.layoutApplied === true && !st.truncated) {
            // 직전 조회의 레이아웃 경고가 **성공한 뒤에도 남아 있던** 문제(2026-10-20 검증 중 발견).
            // 조회 경로(_elecBomFetch)는 렌더 전에 상태를 비우지만, 뷰를 다시 열기만 해도
            // _elecBomRender가 단독 호출되므로 여기서도 지워야 한다.
            window._elecBomSetStatus('', '');
        }
    }

    // 레이아웃 드롭다운 — 04h의 BOM 레이아웃 카탈로그(데이터)를 그대로 재사용
    window.bomFillLayoutOptions = function () {
        var sel = document.getElementById('bom-layout');
        if (!sel || sel.dataset.filled === '1') return;
        var opts = window._SAP_BOM_LAYOUT_OPTIONS || [];
        if (!opts.length) return;
        // 🆕 [2026-10-27] 기본 선택을 /STD_MC → /KTK_LOC로 변경 — EBORT(설치지점) 열이 있는
        // 레이아웃이라 메인 BOM 탭도 처음 조회부터 Location을 받아온다(전자부품 BOM과 동일 레이아웃).
        sel.innerHTML = '<option value="">' + _esc(_t('(SAP 기본 레이아웃)', '(SAP default layout)')) + '</option>'
            + opts.map(function (o) {
                return '<option value="' + _esc(o.value) + '"' + (o.value === '/KTK_LOC' ? ' selected' : '') + '>' + _esc(o.label) + '</option>';
            }).join('');
        sel.dataset.filled = '1';
    };

    // ─── 🔍 [2026-11-24] BOM 검색칸 — BOM 탭과 PARTS ▸ BOM 두 곳 ───────────────────────
    //    헤더는 여유가 7px 뿐이라(CLAUDE.md js/38) **표 위 줄**에 둔다(22px, `_uiInputStyle`).
    //    거르는 일은 위 뷰 상태 줄기가 하고, 여기선 ① 입력칸 → store 낱말 ② 렌더 뒤 걸린 칸 강조·개수만.
    var _BOM_SEARCH = {
        bom:  { input: 'bom-search-input', count: 'bom-search-count', tbody: 'bom-body', store: function () { return window._bomStore(); },
                excel: function () { return document.getElementById('bom-excel-btn'); } },
        elec: { input: 'ep-bom-search-input', count: 'ep-bom-search-count', tbody: 'ep-bom-body',
                excel: function () { var g = document.getElementById('eh-bom-btns'); return g ? g.querySelector('button[onclick*="_elecBomExportExcel"]') : null; },
                store: function () { return window._elecBomType ? window._elecBomGetStore(window._elecBomType) : null; } }
    };
    var _bomSearchEnsure = function (scope) {
        var cfg = _BOM_SEARCH[scope];
        if (document.getElementById(cfg.input)) return;
        // 🔍 [2026-11-24 "검색 UI 를 헤더로"] 헤더의 📊 엑셀 저장 **바로 앞**에 🔍 버튼(js/22b `_hdrFindWidget`).
        //    엑셀 버튼이 `margin-left:auto` 로 오른쪽 끝에 붙어 있었으므로 그 auto 를 🔍 가 넘겨받는다
        //    (둘이 같이 오른쪽으로 붙는다). ⚠️ BOM 탭 헤더는 nowrap 에 여유가 7px 뿐이라 자재번호·레이아웃
        //    칸을 줄여 31px 자리를 냈다(kortek_pm.html).
        var excel = cfg.excel();
        if (!excel || !excel.parentNode || !window._hdrFindWidget) return;
        var w = window._hdrFindWidget({ id: cfg.input + '-wrap', inputId: cfg.input, countId: cfg.count,
            ko: '🔍 부품 검색 — 코드·내역·자재그룹·비고…', en: '🔍 Search parts — code, description, group, note…',
            titleKo: '부품 검색', titleEn: 'Search parts',
            inputTitle: _t('여러 낱말 가능 — 한 부품 행에 낱말이 모두 있으면 걸리고, 그 상위 부품도 같이 보입니다. 엑셀도 이 결과대로 저장됩니다.',
                           'Several words OK — a part matches when all words appear; its parents stay visible. Excel export follows this view.') });
        w.el.style.marginLeft = 'auto';
        w.el.style.marginRight = '6px';   // 📐 [2026-11-30] 다른 페이지와 같은 6px 틈
        excel.parentNode.insertBefore(w.el, excel);
        excel.style.marginLeft = '0';
        var inp = w.input;
        var t = null;
        inp.oninput = function () { clearTimeout(t); t = setTimeout(function () { _sortRerender(scope); }, 150); };
        inp.onkeydown = function (e) { if (e.key === 'Escape' && inp.value) { inp.value = ''; _sortRerender(scope); } };
    };
    var _bomSearchBefore = function (scope) {
        _bomSearchEnsure(scope);
        var cfg = _BOM_SEARCH[scope], st = cfg.store();
        if (!st) return;
        var inp = document.getElementById(cfg.input);
        var toks = (inp && window._searchTokens) ? window._searchTokens(inp.value) : [];
        // 열거 안 되는 속성 — store 가 저장될 때 검색어가 파일에 실리지 않게
        Object.defineProperty(st, '_searchToks', { value: toks, enumerable: false, writable: true, configurable: true });
    };
    var _bomSearchAfter = function (scope) {
        var cfg = _BOM_SEARCH[scope], st = cfg.store();
        var countEl = document.getElementById(cfg.count);
        var toks = _bomSearchToks(st);
        if (countEl) {
            if (!toks.length || !st || !st.rows) countEl.textContent = '';
            else {
                var n = st.rows.filter(function (r) { return _bomRowHit(st, r); }).length;
                countEl.textContent = n + ' / ' + st.rows.length + _t('개 부품', ' parts');
            }
        }
        var tbody = document.getElementById(cfg.tbody);
        if (!tbody || !toks.length) return;
        Array.prototype.forEach.call(tbody.querySelectorAll('td'), function (td) {
            var inp = td.querySelector('input');
            var txt = inp ? inp.value : td.textContent;
            if (txt && window._searchMatchAny(txt, toks)) td.classList.add('search-hit');
        });
    };
    var _bomWrapRender = function (name, scope) {
        var orig = window[name];
        if (typeof orig !== 'function') return;
        window[name] = function () {
            _bomSearchBefore(scope);
            var r = orig.apply(this, arguments);
            try { _bomSearchAfter(scope); } catch (e) { /* 강조 실패가 표를 막지 않게 */ }
            return r;
        };
    };
    _bomWrapRender('bomRender', 'bom');
    _bomWrapRender('_elecBomRender', 'elec');
    // 시험용 — 뷰 상태 줄기를 그대로 부른다
    window._bomSearchInternals = { rowHit: _bomRowHit, walk: function (st) { return _bomVisibleWalk(st); } };
})();
