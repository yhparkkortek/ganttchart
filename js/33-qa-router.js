/* ════════════════════════════════════════════════════════════════════
   Phase 11 — AI 문답 질문 라우터 + SAP 적립학습 수집 (2026-09-21)
   설계: docs/qa-router-and-sap-learning.md

   문제: 질문이 SAP 조회인지/프로젝트 JSON 분석인지/일반 추론인지 구분을 못 해서, 예를 들어 "SMAJ12A* 조회해줘"가
   프로젝트 데이터 답변("데이터에서 확인되지 않습니다 … AI 추론")으로 새는 일이 있었다.

   3단계 라우터 — 규칙 우선, 확실할 때만 동작을 바꾸고 애매하면 기존 경로(legacy)를 그대로 쓴다.
     0) 명시 지정: "자주 쓰는 질문" 줄의 분류 선택 상자(자동/SAP/프로젝트/추론) 또는 "#sap ", "#프로젝트 ", "#추론 " 접두어
     1) 규칙 점수(AI 호출 없음): SAP 신호(SAP 단어/tcode/자재번호/와일드카드 패턴/기능 키워드) vs 프로젝트 신호
        (업무·일정·담당자 어휘 + "질문 속 부품번호가 실제 프로젝트 데이터에 있는가" 존재 확인) vs 일반 추론 …
     2) (예정) 애매할 때만 AI 분류 — 데이터가 쌓인 뒤
   분류 결과는 답변 위 배지로 보이고, 사람이 한 번 클릭해 다른 분류로 다시 실행할 수 있다(→ reroute 이벤트로
   수집되어 규칙 개선의 정답 데이터가 된다).

   적립학습: 지원하지 않는 SAP 요청은 가짜 답변을 만들지 않고 안내 + "새 SAP 기능 후보"로 적립(sap_unsupported 이벤트,
   기존 기능과의 유사도 포함) — 31번 리포트의 "🧠 SAP 학습 적립"에서 수요순으로 보고 AI 추론/상태 관리를 한다.
   ════════════════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    var API = 'http://127.0.0.1:5000';
    function T(ko, en) { return window._t ? window._t(ko, en) : ko; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

    var CLASSES = {
        sap:     { icon: '🏭', ko: 'SAP 조회',        en: 'SAP lookup' },
        project: { icon: '📊', ko: '프로젝트 데이터', en: 'Project data' },
        action:  { icon: '⚙️', ko: '앱 동작',        en: 'App action' },
        general: { icon: '💡', ko: '일반 추론',       en: 'General' },
        other:   { icon: '💬', ko: '기타',            en: 'Other' },
        auto:    { icon: '🏷', ko: '자동(불확실 — 기존 방식)', en: 'Auto (unsure — legacy)' }
    };
    var PREFIX_RE = /^#(sap|프로젝트|project|추론|일반|general)\s+/i;
    var PREFIX_CLS = { sap: 'sap', '프로젝트': 'project', project: 'project', '추론': 'general', '일반': 'general', general: 'general' };
    var PREFIX_KEY = { sap: 'sap', project: '프로젝트', general: '추론' };

    // ── 신호 추출 ──────────────────────────────────────────────────────
    var TCODE_RE = /\b(?:Z[A-Z]{2,4}\d{2,4}|MM0[1-3]|MM60|MMBE|MB5[12B]|CS1[1-5]|CS0[1-3]|ME2[1-3]N|ME2[A-Z]|ME5[1-3]N|MIGO|MIRO|VA0[1-3]|VL0[1-3]N|FB0[1-3]|FBL[1-5]N|CO0[1-3]|CA0[1-3]|MD0[1-4]|SE1[1-6]|SM\d{2}|SU\d{2}|SPRO)\b/g;
    var PROJECT_CUE_RE = /(#g\d+|wbs|업무|일정|담당자|담당|지연|마감|진행률|진척|프로젝트|간트|시작일|종료일|완료|미완료|고객사|모델명|summary|customer\s*spec|m\.c|elec\s*parts|이번\s*주|다음\s*주|이번\s*달|캘린더|공지|알람|메일|결재|기안|보관함|일일\s*보고|주간\s*보고|jira|이슈\s*카드|e\.?c\.?o\b|승인\s*결과서|신청서|의뢰서|요청서|품의서|발의서)/gi;   // 📧 [2026-12-10 실측] "오늘 들어온 메일 중 중요한 거 뭐야" 가 일반 추론으로 가 도구 없이 "프로젝트 데이터가 필요합니다" 로 끝났다
    var ACTION_RE = /((알람|공지|메일).*(보내|켜|꺼|해제|등록|삭제|작성|발송))|((삭제|이동|수정|변경|추가|등록|바꿔|올려|내려)\s*(해|줘|해줘|주세요|해주세요))|(탭\s*(으로|전환|이동))/;
    // 🌐 바깥(웹) 정보 질문 신호 — 규격 이름(뒤 숫자는 자재번호 아님)·최신/시장/업계 말. 우리 프로젝트 말(우리·이 프로젝트·간트·메일·SAP)이 같이 있으면 아님
    window.QA_WEB_CUES = window.QA_WEB_CUES || {
        stdRe: 'IEC|UL|EN|ISO|CISPR|FCC|KC|IEEE|ANSI|JIS|GB|VESA|HDMI|DP',
        re: /(최신\s*(개정|버전|판|동향|규격)|개정판|개정\s*내용|시장|트렌드|동향|업계|일반적으로|보통\s*(며칠|몇|얼마)|평균\s*(기간|가격|비용)|요즘\s*(나오|유행|많이)|출시\s*(일|예정)|가격\s*(동향|추이))/,
        not: /(우리|이\s*프로젝트|간트|메일|sap|bom|재료비|m\.?c|발주|일정\s*표)/i
    };
    var GENERAL_CUE_RE = /(뭐야|뭔가요|뭐예요|무엇|무슨\s*뜻|의미|차이|왜\s|원리|어떻게\s*(동작|작동|되|하|쓰)|설명해|개념|정의|장단점|비교|추천|what\s+is|why\s|how\s+does|difference)/i;
    var OTHER_RE = /^\s*(안녕|하이|hello|hi\b|고마워|감사|도움말|사용법|뭘\s*할\s*수|무엇을\s*할\s*수|help\b)/i;
    var SCREEN_RE = /(화면|보이는|지금|현재|열려)/;
    // 자재코드 목록을 ZMM009 구조화 조회(renderMatRows 표)로 처리할 SAP 기능 id.
    // 이 밖의 기능(가격·재고·BOM·문서 등)이 어휘로 이기면 기존 경로를 그대로 둔다.
    var ZMM009_ROW_CAPS = ['matlist', 'itemdesc', 'descpattern'];

    // 📌 [2026-11-09] "기능은 있는데 인자가 없다"를 미지원과 가르는 기준(데이터).
    //  minScore: `_qaMatchCapabilities`는 kw 1개 일치에 0.5를 준다 — 그 아래는 그냥 닮은 말이다.
    //  idRe/wildRe: SAP 기능이 받는 **식별자**가 질문에 하나라도 있는지(자재·오더번호, 와일드카드).
    //    ⚠️ 어느 인자가 빠졌는지 `needs` 문구를 파싱하지 않는다 — 자연어를 코드가 해석하기
    //    시작하면 42개 기능마다 규칙이 생긴다. "식별자가 아예 없다"만 본다.
    window.SAP_NEEDS_PROMPT = window.SAP_NEEDS_PROMPT || {
        minScore: 0.5,
        idRe: /\d{4,}/,
        wildRe: /[^\s,]*\*[^\s,]*/
    };
    var KO_STOP = /^(조회|알려|보여|해줘|해주|있어|없어|이거|그거|정보|내용|관련|대해|대한|확인|이번|다음|지금|현재|전체|모든|업무|일정|담당|프로젝트|진행|완료|지연|마감|설명|무엇)/;

    function patternOf(q) {
        var m = String(q || '').match(/[A-Za-z0-9가-힣_+\-.\/]*\*[A-Za-z0-9가-힣_+\-.\/*]*/g) || [];
        return m.filter(function (p) { return p.replace(/\*/g, '').length >= 2; });
    }
    function materialNumbers(q) {
        var s = String(q || ''), out = [], re = /\b\d{5,8}\b/g, m;
        while ((m = re.exec(s))) {
            var n = m[0], before = s.slice(Math.max(0, m.index - 2), m.index);
            if (/#?g$/i.test(before)) continue;                                              // #G 인덱스
            if (n.length === 8 && /^(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(n)) continue; // 날짜
            out.push(n);
        }
        return out;
    }
    var _hay = null, _hayAt = 0;
    /** 프로젝트 데이터 전체를 소문자 한 덩어리로(30초 캐시) — "질문 속 토큰이 프로젝트에 실제로 있는가" 확인용. */
    function haystack() {
        var now = Date.now();
        if (_hay !== null && now - _hayAt < 30000) return _hay;
        var parts = [];
        try {
            var gd = (typeof globalData !== 'undefined' ? globalData : window.globalData) || [];
            gd.forEach(function (r) {
                if (!r) return;
                Object.keys(r).forEach(function (k) { if (k.charAt(0) === '_') return; var v = r[k]; if (typeof v === 'string' || typeof v === 'number') parts.push(String(v)); });
            });
        } catch (e) { /* ignore */ }
        try { if (window.tabData) parts.push(JSON.stringify(window.tabData).slice(0, 2000000)); } catch (e) { /* ignore */ }
        _hay = parts.join('\n').toLowerCase(); _hayAt = now;
        return _hay;
    }
    window._qaInvalidateHay = function () { _hay = null; };
    /** 부품번호/모델명처럼 "특정성이 높은" 토큰(영문+숫자 혼합 또는 대문자 3자↑) — 프로젝트 존재 확인 대상. */
    function specificTokens(q) {
        var out = [], seen = {}, s = String(q || '').replace(TCODE_RE, ' ');
        (s.match(/[A-Za-z][A-Za-z0-9_.\-+]{2,}/g) || []).forEach(function (t) {
            var base = t.replace(/[.\-+]+$/, '');
            var ok = /\d/.test(base) || (/^[A-Z]{3,}$/.test(base));
            var k = base.toLowerCase();
            if (ok && !seen[k] && k.length >= 3) { seen[k] = 1; out.push(k); }
        });
        return out;
    }

    /** 1단계 분류 — 순수 함수(테스트 가능). hay를 넘기면 그걸로 존재 확인. */
    window._qaClassify = function (question, hayOverride) {
        var q = String(question || '');
        var sc = { sap: 0, project: 0, action: 0, general: 0, other: 0 };
        var why = { sap: [], project: [], action: [], general: [], other: [] };
        function add(c, n, r) { sc[c] += n; why[c].push(r); }
        var hay = hayOverride != null ? String(hayOverride).toLowerCase() : haystack();

        if (/sap/i.test(q)) add('sap', 5, 'SAP 언급');
        var tc = q.match(TCODE_RE); if (tc) add('sap', 4, '트랜잭션 ' + tc[0]);
        var wild = patternOf(q); if (wild.length) add('sap', 4, '와일드카드 패턴 ' + wild[0]);
        var mats = materialNumbers(q);
        // 🌐 [2026-12-15 실측] "IEC 62368-1 최신 개정판 주요 변경점" 이 62368 을 자재번호로, IEC·변경점을 프로젝트 말로 보고 프로젝트 질문이 됐다(답: "앱 자료에서 확인 못 함").
        //    규격 이름 바로 뒤 숫자는 자재번호가 아니고, 바깥 세상 최신 정보를 묻는 말(최신 개정·시장·트렌드·업계·보통 며칠…)이면 웹검색 추론 쪽 — 어휘는 데이터(QA_WEB_CUES)
        var _std = window.QA_WEB_CUES && window.QA_WEB_CUES.stdRe;
        if (_std) mats = mats.filter(function (m) { return !new RegExp('(' + _std + ')[\\s-]*' + m).test(q.toUpperCase()); });
        var _webCue = window.QA_WEB_CUES && window.QA_WEB_CUES.re && window.QA_WEB_CUES.re.test(q) && !(window.QA_WEB_CUES.not && window.QA_WEB_CUES.not.test(q));
        if (_webCue) add('general', localStorage.getItem('tavily_api_key') ? 8 : 4, '바깥 최신 정보');
        if (mats.length) {
            add('sap', 3, '자재번호 형태 ' + mats[0]);
            if (hay && hay.indexOf(mats[0]) >= 0) add('project', 2, '이 번호가 프로젝트 데이터에도 있음');
            // 🔢 [2026-12-11 자동 신호] 6자리 숫자 하나만 보냈더니 '자동' 으로 빠져 AI 가 "의미를 파악하기 어려운 숫자"
            //    라고 답했고, 사람이 분류를 SAP 로 바꾸고서야 ZMM009 표+자재 메뉴가 나왔다. 번호만 보낸 질문은 자재 조회다.
            if (/^[\s,;\/]*(\d{5,8}[\s,;\/]*)+$/.test(q) && q.replace(/\D/g, '').length === mats.join('').length) add('sap', 3, '자재번호만 입력');
        }
        var caps = window._qaMatchCapabilities ? window._qaMatchCapabilities(q) : [];
        if (caps.length && caps[0].score >= 0.5) add('sap', Math.min(4, Math.round(caps[0].score * 4)), 'SAP 기능 키워드: ' + caps[0].title);

        var pc = (q.match(PROJECT_CUE_RE) || []).map(function (x) { return x.toLowerCase(); });
        var uniqCue = pc.filter(function (x, i) { return pc.indexOf(x) === i; });
        if (uniqCue.length) add('project', Math.min(8, uniqCue.length * 2), '프로젝트 어휘: ' + uniqCue.slice(0, 3).join(','));
        var found = 0, foundList = [];
        specificTokens(q).forEach(function (t) { if (hay && hay.indexOf(t) >= 0) { found++; foundList.push(t); } });
        if (found) add('project', Math.min(6, found * 3), '프로젝트 데이터에 존재: ' + foundList.slice(0, 2).join(','));
        // 한글 고유명(사람/고객사/부품명 등) — 3자 이상 토큰의 조사를 떼고 프로젝트 데이터에 실제로 있는지 확인
        var koFound = [];
        (q.match(/[가-힣]{3,}/g) || []).forEach(function (w) {
            var base = w.replace(/(으로|에서|에게|이랑|까지|부터|처럼|보다|님|은|는|이|가|을|를|의|에|와|과|도|만|로)$/, '');
            if (base.length < 3 || KO_STOP.test(base)) return;
            if (hay && hay.indexOf(base) >= 0 && koFound.indexOf(base) < 0) koFound.push(base);
        });
        if (koFound.length) add('project', Math.min(4, koFound.length * 2), '프로젝트 데이터에 존재: ' + koFound.slice(0, 2).join(','));

        // 📁 [2026-12-14 실측] "Obsidian Digital Wheel 고온 이슈 원인 뭐야" 가 '일반' 으로 분류돼 일반 지식으로 답했다 — 열린 프로젝트가 아니면 이름이 hay 에 없다.
        //    프로젝트 색인(이미 받아 둔 것, 동기)의 이름·모델·고객에 질문의 영문 낱말(4자 이상)이 있으면 프로젝트 질문이다
        try {
            var pcd = window._projectIndexCache && window._projectIndexCache.data;
            var pix = Array.isArray(pcd) ? pcd : ((pcd && pcd.projects) || []);
            if (pix.length) {
                var lw = (q.match(/[A-Za-z][A-Za-z0-9]{3,}/g) || []).map(function (w) { return w.toLowerCase(); }).filter(function (w) { return !/^(sap|bom|jira|spec|panel|mail|todo|this|week|next|last|what|when|show)$/.test(w); });
                var pHit = lw.filter(function (w) { return pix.some(function (e) { return (String(e.file_name || '') + ' ' + String(e.model || '') + ' ' + String(e.customer || '')).toLowerCase().indexOf(w) >= 0; }); });
                if (pHit.length) add('project', 6, '프로젝트 이름: ' + pHit.slice(0, 2).join(','));
            }
        } catch (e0) { /* 색인이 없으면 넘어감 */ }
        // 🧭 [2026-12-07 실측] "고객 사양에서 비어 있는 항목 뭐야" 가 '일반 추론' 으로 분류돼 도구를 한 번도 못 불렀다.
        //    앱 조회 도구가 먼저 읽기로 정해 둔 질문(js/40 QA_TOOL_PREFETCH, 데이터)이면 프로젝트 질문이다.
        var pf = (window.QA_TOOL_PREFETCH || []).filter(function (p) { return p && p.re && p.re.test(q) && !(p.not && p.not.test(q)); });
        if (pf.length) add('project', 6, '앱 조회 도구: ' + pf[0].id);
        if (ACTION_RE.test(q)) add('action', uniqCue.length ? 4 : 1, '앱 동작 표현');
        if (GENERAL_CUE_RE.test(q)) add('general', 2, '일반 질문 표현');
        if (sc.sap <= 1 && sc.project <= 1 && sc.action <= 1 && q.replace(/\s+/g, '').length > 6) add('general', 2, 'SAP·프로젝트 신호 없음');
        if (OTHER_RE.test(q)) add('other', 5, '인사/도움말');

        var order = Object.keys(sc).sort(function (a, b) { return sc[b] - sc[a]; });
        var top = order[0], second = order[1];
        var confident = sc[top] >= 4 && (sc[top] - sc[second]) >= 3;
        // 일반 추론은 특히 보수적으로 — 프로젝트/SAP 신호가 조금이라도 있으면 확정하지 않는다(오분류 시 프로젝트 질문이 데이터 없이 답변됨)
        if (top === 'general' && (sc.project > 0 || sc.sap > 1) && !(_webCue && sc.project <= sc.general - 3 && sc.sap <= 1)) confident = false;
        return { cls: top, confident: confident, scores: sc, reasons: why, patterns: wild, materials: mats, tcodes: tc || [], caps: caps.slice(0, 3) };
    };

    window._qaParsePrefix = function (q) {
        var m = PREFIX_RE.exec(String(q || ''));
        if (!m) return null;
        return { cls: PREFIX_CLS[m[1].toLowerCase()] || PREFIX_CLS[m[1]], question: String(q).slice(m[0].length).trim() };
    };

    // ── 이벤트 기록(Phase 10 수집기로) ────────────────────────────────
    function maskQ(q) { return window._issueMask ? window._issueMask(q, 160) : ''; }
    function logRoute(kind, q, extra) {
        try {
            if (!window._issueLog) return;
            var caps = window._qaMatchCapabilities ? window._qaMatchCapabilities(q).slice(0, 3) : [];
            window._issueLog({ domain: kind === 'reroute' ? 'qa' : 'sap', kind: kind, rid: '', route: '',
                params: Object.assign({ q: maskQ(q), qLen: String(q || '').length, sig: window._qaIntentSig ? window._qaIntentSig(maskQ(q)) : '', caps: caps }, extra || {}) });
        } catch (e) { /* 수집 실패는 무시 */ }
    }
    window._qaLogRoute = logRoute;

    // ── 🎨 분류별 색(데이터) — 2026-09-21, 사용자 지시: 자동=파랑(현재색) / 프로젝트=초록 / 추론=살구 / SAP=빨강 (기본 파스텔 R·G·B + 살구) ──
    // userBg/userFg: 내 질문 말풍선, aiBg: 답변 말풍선(더 연하게), accent: 테두리, sel*: 분류 선택 상자. 색을 바꾸고 싶으면 이 표만 고치면 된다.
    window._qaClassPalette = window._qaClassPalette || {
        // 🎨 [2026-11-30 "문답 모달 UI 통일"] 자동 = '현재 테마색'(그때 파랑이라 파랑으로 박혀 있었다) → 팔레트 변수. 나머지 셋은 사용자가 정한 역할색이라 그대로.
        auto:    { userBg: 'var(--modal-hdr-bg)', userFg: 'var(--modal-hdr-text)', aiBg: '#f1f3f5', accent: 'var(--modal-hdr-line)', selBg: 'var(--modal-hdr-bg)', selFg: 'var(--modal-hdr-text)', selBorder: 'var(--modal-hdr-line)' },
        project: { userBg: '#dff3e4', userFg: '#1f6b3a', aiBg: '#f0faf2', accent: '#9ccfab', selBg: '#e6f6ea', selFg: '#1f7a3d', selBorder: '#a8dab8' },
        general: { userBg: '#ffe6d1', userFg: '#9a4a12', aiBg: '#fff4ea', accent: '#f2b98a', selBg: '#ffeedd', selFg: '#a24a12', selBorder: '#f2b98a' },
        sap:     { userBg: '#fde3e1', userFg: '#a8322a', aiBg: '#fff1f0', accent: '#eea59f', selBg: '#fbe4e2', selFg: '#b1432f', selBorder: '#eeb0ac' }
    };
    /** 말풍선 색을 바꿀 분류만 팔레트를 돌려준다(auto/other/action은 null → 기존 파랑·회색 그대로). */
    window._qaPaletteFor = function (cls) { return (cls === 'sap' || cls === 'project' || cls === 'general') ? window._qaClassPalette[cls] : null; };

    // ── 분류 지정(0단계) — "자주 쓰는 질문" 줄 오른쪽의 작은 선택 상자 ─────────────────────
    // 🧹 [2026-09-21 UI 정리] 예전엔 입력창 위에 칩 4개 줄을 따로 띄웠는데 화면을 너무 차지해서 드롭다운으로 합쳤고, 지금은 입력창 바로 위
    //    3칸 줄(질문 대상 / 자주 쓰는 질문 / 분류)의 세 번째 칸(#gantt-qa-route-col, js/04h)에 들어간다.
    window._qaForceClass = '';
    var CHIPS = [['', '자동', 'Auto'], ['sap', '🏭 SAP', '🏭 SAP'], ['project', '📊 프로젝트', '📊 Project'], ['general', '💡 추론', '💡 General']];
    window._qaSetForce = function (cls) { window._qaForceClass = cls || ''; ensureChips(); var i = document.getElementById('gantt-qa-input'); if (i) i.focus(); };
    function ensureChips() {
        try {
            var col = document.getElementById('gantt-qa-route-col');   // 입력창 위 3칸(질문 대상/자주 쓰는 질문/분류) 중 세 번째 칸
            var freq = document.getElementById('gantt-qa-freq-select');
            if (!col && (!freq || !freq.parentNode)) return;
            var oldRow = document.getElementById('gantt-qa-route-chips'); if (oldRow && oldRow.parentNode) oldRow.parentNode.removeChild(oldRow);   // 이전 버전의 칩 줄 정리
            var row = col || freq.parentNode;
            var lab = document.getElementById('gantt-qa-route-label'), sel = document.getElementById('gantt-qa-route-select');
            if (!sel) {
                lab = document.createElement('label'); lab.id = 'gantt-qa-route-label'; lab.htmlFor = 'gantt-qa-route-select';
                lab.style.cssText = 'font-size:10.5px; color:#888; white-space:nowrap;' + (col ? '' : ' margin-left:6px;');
                sel = document.createElement('select'); sel.id = 'gantt-qa-route-select';
                sel.style.cssText = 'display:block; width:100%; height:100%; min-width:0; box-sizing:border-box; font-size:12.5px; font-weight:bold; padding:2px 4px; border:1px solid #ccc; border-radius:6px;' + (col ? ' text-align:center; text-align-last:center;' : ' max-width:120px;');
                sel.onchange = function () { window._qaSetForce(sel.value); };
                if (col) { lab = null; row.appendChild(sel); } else { row.appendChild(lab); row.appendChild(sel); }   // 3칸 줄에서는 라벨 없이 선택 상자만
            }
            var tipTxt = T('질문을 어떻게 이해할지 직접 지정합니다. 입력창에 #sap / #프로젝트 / #추론 을 앞에 붙여도 됩니다.', 'Choose how the question is understood. You can also prefix #sap / #project / #general.');
            if (lab) { lab.textContent = '🏷 ' + T('분류', 'Type'); lab.title = tipTxt; }
            sel.title = tipTxt;
            var cur = window._qaForceClass || '';
            sel.innerHTML = CHIPS.map(function (c) { return '<option value="' + c[0] + '"' + (c[0] === cur ? ' selected' : '') + '>' + esc(T(c[1], c[2])) + '</option>'; }).join('');
            var pal = window._qaClassPalette[cur || 'auto'] || window._qaClassPalette.auto;      // 🎨 값별 파스텔(자동=파랑/SAP=빨강/프로젝트=초록/추론=살구)
            sel.style.borderColor = pal.selBorder; sel.style.background = pal.selBg; sel.style.color = pal.selFg; sel.style.fontWeight = 'bold';
            if (sel._selFace) sel._selFace.style.color = pal.selFg;   // 아이콘 겉면(js/19)은 처음 색만 베껴 둔다 — 분류를 바꾸면 같이 칠한다
            Array.prototype.forEach.call(sel.options, function (o) { var op = window._qaClassPalette[o.value || 'auto']; o.style.background = op.selBg; o.style.color = op.selFg; });
        } catch (e) { /* ignore */ }
    }
    (function wrapOpen(tries) {
        if (typeof window.openGanttQaModal === 'function' && !window.openGanttQaModal._qaWrapped) {
            var orig = window.openGanttQaModal;
            window.openGanttQaModal = function () { var r = orig.apply(this, arguments); setTimeout(ensureChips, 0); return r; };
            window.openGanttQaModal._qaWrapped = true;
        } else if (tries < 20) { setTimeout(function () { wrapOpen(tries + 1); }, 500); }
    })(0);

    // ── 답변 아래 분류 표시(한 줄, 왼쪽) + ⇄ 다시 분류(펼침) ──────────────────────────────
    window._qaRouteInlineHtml = function (m) {
        var r = m && m.route; if (!r) return '';
        var meta = CLASSES[r.cls] || CLASSES.auto;
        var tip = (r.forced ? T('직접 지정', 'Chosen by you') : T('자동 판단', 'Auto')) + (r.reasons && r.reasons.length ? ' — ' + r.reasons.join(' / ') : '');
        var short = r.cls === 'auto' ? T('자동', 'Auto') : T(meta.ko, meta.en);
        var _lp = window._qaPaletteFor(r.cls);
        return '<span style="display:inline-flex; align-items:center; gap:4px; font-size:10.5px; color:' + (_lp ? _lp.userFg : '#999') + ';">' +
            '<span title="' + esc(tip) + '">' + meta.icon + ' ' + esc(short) + (r.forced ? ' ' + esc(T('(지정)', '(set)')) : '') + '</span>' +
            '<button onclick="window._qaToggleReroute(\'' + esc(m.uid) + '\')" title="' + esc(T('다른 분류로 다시 답변받기', 'Re-answer as another type')) + '" style="font-size:11px; padding:0 5px; border:1px solid #dde3ea; background:#fff; color:#888; border-radius:9px; cursor:pointer; line-height:16px;">⇄</button></span>';
    };
    window._qaRerouteRowHtml = function (m) {
        var r = m && m.route; if (!r) return '';
        var btns = ['sap', 'project', 'general'].filter(function (c) { return c !== r.cls; }).map(function (c) {
            var mm = CLASSES[c];
            return '<button onclick="window._qaReroute(\'' + esc(m.uid) + '\',\'' + c + '\')" style="font-size:10.5px; padding:1px 8px; border:1px solid #ccd6e0; background:#fff; color:#555; border-radius:9px; cursor:pointer;">' + mm.icon + ' ' + esc(T(mm.ko, mm.en)) + esc(T('로', '')) + '</button>';
        }).join(' ');
        return '<div id="qa-reroute-' + esc(m.uid) + '" style="display:none; justify-content:flex-end; align-items:center; gap:6px; margin-top:3px; font-size:10.5px; color:#888; flex-wrap:wrap;">' +
            '<span>' + esc(T('다시 분류:', 'Retry as:')) + '</span>' + btns + '</div>';
    };
    // 🏷 [2026-12-11 사용자 요청] 답변 아래 한 줄 — 왼쪽: 분류 칩 셋(🏭 SAP · 📊 프로젝트 · 💡 추론, 지금 분류는 채워서) · 오른쪽: 🚩 이슈 리포트.
    //    다른 칩을 누르면 같은 질문을 그 분류로 다시 답한다(⇄ 를 눌러 펼치던 단계·👍👎 는 없앴다)
    window._qaChipRowHtml = function (m, idx, shownCls) {
        var H = window._ganttQaHistory || [], q = m.question || '';
        if (!q) for (var k = idx - 1; k >= 0; k--) { if (H[k] && H[k].role === 'user') { q = H[k].text; break; } }
        q = String(q || '').replace(PREFIX_RE, '');
        // 말풍선 색과 같은 분류(04g 가 짐작까지 해서 칠한 것)를 채운다 — route.cls 만 보면 'AI 추론' 답이 추론 색인데 칩은 비어 있었다(2026-12-11 사용자 지적)
        var cur = shownCls || (m.route && m.route.cls) || (window._qaClsAt ? window._qaClsAt(idx) : '') || '';
        var chips = q ? ['sap', 'project', 'general'].map(function (c) {
            var mm = CLASSES[c], pal = window._qaPaletteFor(c), on = c === cur;
            return '<button ' + (on ? 'aria-current="true" ' : 'onclick="window._qaRerouteAt(' + idx + ',\'' + c + '\')" ') + 'title="' + esc(on ? T('지금 이 분류로 답했습니다', 'Answered as this type') : T('이 분류로 다시 답변받기', 'Re-answer as this type')) + '" '
                + 'style="font-size:10.5px; padding:1px 8px; border-radius:9px; cursor:' + (on ? 'default' : 'pointer') + '; border:1px solid ' + (pal ? pal.selBorder : '#ccd6e0') + '; '
                + 'background:' + (on ? (pal ? pal.selBorder : '#888') : '#fff') + '; color:' + (on ? '#fff' : (pal ? pal.selFg : '#555')) + '; font-weight:' + (on ? '700' : '400') + '; opacity:1;">' + (on ? '✓ ' : '') + mm.icon + ' ' + esc(T(mm.ko, mm.en)) + '</button>';
        }).join('') : '';
        var flag = '<button onclick="window._issueOpenReport && window._issueOpenReport(\'' + esc(m.uid || ('qaidx_' + idx)) + '\')" title="' + esc(T('문제 신고 — 팀 이슈 리포트에 기록됩니다', 'Report an issue')) + '" style="font-size:11px; padding:1px 8px; border:1px solid #ffe08a; background:#fff8e6; color:#8a6d00; border-radius:9px; cursor:pointer;">🚩</button>';
        return '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:4px; flex-wrap:wrap;"><span style="display:inline-flex; gap:4px; flex-wrap:wrap;">' + chips + '</span>' + flag + '</div>';
    };
    // 🧭 [2026-12-14 자동 신호] 분류 드롭다운을 '💡 추론' 에 둔 채로 "A043FAN01.0 IIS 찾아줘"·"연관 JIRA 이슈 찾아줘" 를 물어
    //    세 번 연속 "프로젝트 데이터가 필요한 질문입니다" 만 받고, 매번 칩으로 프로젝트를 다시 골랐다(드롭다운은 그대로라 다음 질문도 또 추론).
    //    고정해 둔 분류에서 칩으로 다른 분류를 고르면 = 그 고정이 틀렸다는 뜻 → 드롭다운을 '자동' 으로 되돌린다.
    //    그 재전송은 사람이 같은 질문을 되풀이한 게 아니라서 '같은 질문 다시' 신호로 세지 않게 표시한다(js/30).
    function rerouteSideEffects(m, q, cls) {
        try {
            var r = (m && m.route) || {};
            if (r.forced && window._qaForceClass && window._qaForceClass === r.cls && cls !== r.cls) {
                window._qaSetForce('');
                if (window.showToast) window.showToast(T("분류를 '자동' 으로 되돌렸습니다 — 고정이 필요하면 분류 칸에서 다시 고르세요", "Type set back to Auto"), 'info');
            }
        } catch (e) { /* ignore */ }
        window._qaRerouteMark = { q: q, at: Date.now() };
    }
    window._qaRerouteAt = function (idx, cls) {
        try {
            if (window._ganttQaSending) return;
            var H = window._ganttQaHistory || [], m = H[idx]; if (!m) return;
            var q = m.question || ''; if (!q) for (var k = idx - 1; k >= 0; k--) { if (H[k] && H[k].role === 'user') { q = H[k].text; break; } }
            q = String(q || '').replace(PREFIX_RE, ''); if (!q) return;
            logRoute('reroute', q, { from: (m.route && m.route.cls) || '', to: cls, forcedBefore: !!(m.route && m.route.forced) });
            rerouteSideEffects(m, q, cls);
            var input = document.getElementById('gantt-qa-input'); if (!input) return;
            input.value = '#' + PREFIX_KEY[cls] + ' ' + q;
            window.sendGanttQaMessage();
        } catch (e) { console.warn('[QA 라우터] 다시 분류 실패:', e); }
    };
    window._qaToggleReroute = function (uid) {
        try { var el = document.getElementById('qa-reroute-' + uid); if (el) el.style.display = (el.style.display === 'none' || !el.style.display) ? 'flex' : 'none'; } catch (e) { /* ignore */ }
    };
    window._qaReroute = function (uid, cls) {
        try {
            if (window._ganttQaSending) return;
            var m = (window._ganttQaHistory || []).find(function (x) { return x.uid === uid; });
            if (!m || !m.question) return;
            logRoute('reroute', m.question, { from: (m.route && m.route.cls) || '', to: cls, forcedBefore: !!(m.route && m.route.forced) });
            rerouteSideEffects(m, m.question, cls);
            var input = document.getElementById('gantt-qa-input'); if (!input) return;
            input.value = '#' + PREFIX_KEY[cls] + ' ' + m.question;
            window.sendGanttQaMessage();
        } catch (e) { console.warn('[QA 라우터] 다시 분류 실패:', e); }
    };

    // ── 응답 도우미 ──────────────────────────────────────────────────
    function newUid() { return 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6); }
    function pushUser(question, input, route) { window._ganttQaHistory.push({ role: 'user', text: question, route: route }); if (input) input.value = ''; }
    function pushAi(text, question, route, extra) {
        window._ganttQaHistory.push(Object.assign({ role: 'ai', text: text, uid: newUid(), question: question, route: route }, extra || {}));
    }
    function finish(input) { window._renderGanttQaMessages(); if (input) input.focus(); }

    // ── ZMM009 조회 결과 표(패턴 조회·자재코드 복수 조회 공용) ───────────
    // 백엔드 `_ZMM009_PATTERN_COLS`가 돌려주는 구조화 컬럼을 그대로 렌더링한다. 두 경로가
    // 같은 표를 쓰므로 컬럼을 바꿀 때 여기 한 곳만 고치면 된다.
    // 🐛 [2026-10-28 버그 수정, 실사용 제보 "엑셀도 150건만 보여줌"] exportRows 추가 — 표에는 여전히
    //    (보통 잘라낸) rows만 그리지만, "엑셀로 열기" 버튼은 exportRows(생략 시 rows)를 통째로 저장한다.
    //    예전엔 호출부가 잘라낸 표시용 rows를 그대로 _qaMatRowsStore에 넣어서, 화면 150건 제한이
    //    엑셀 파일까지 그대로 옮겨붙었다 — 채팅 표는 보기 편하게 자르더라도 엑셀은 자를 이유가 없다.
    function renderMatRows(rows, exportRows) {
        var _esc = function (v) { return (v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
        var _tr = function (v, n) { var s = v || ''; return s.length > n ? s.slice(0, n) + '…' : s; };
        var _unitPrice = function (stprs, peinh) {
            var p = parseFloat((stprs || '').replace(/,/g, '')) || 0;
            var u = parseInt(peinh || '1', 10) || 1;
            var val = p / u;
            return val % 1 === 0 ? val.toLocaleString('ko-KR') : val.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
        };
        var _thS = 'padding:5px 8px; text-align:center; border-bottom:1px solid #cdd7e3; white-space:nowrap; position:sticky; top:0; background:#eef3fa;';
        var _tdS = 'padding:5px 8px; border-bottom:1px solid #eef0f3;';
        var tbl = '<div style="max-height:300px; overflow-x:auto; overflow-y:auto; border:1px solid #dde4ec; border-radius:5px;">'
            + '<table style="border-collapse:collapse; font-size:12px; white-space:nowrap;">'
            + '<thead><tr style="background:#eef3fa;">'
            + '<th style="' + _thS + '">' + T('자재번호', 'Material No.') + '</th>'
            + '<th style="' + _thS + '">' + T('자재내역', 'Description') + '</th>'
            + '<th style="' + _thS + '">' + T('자재내역2', 'Description 2') + '</th>'
            + '<th style="' + _thS + ' text-align:center;">' + T('단가(KRW)', 'Unit Price') + '</th>'
            + '<th style="' + _thS + '">' + T('자재상태', 'Status') + '</th>'
            + '<th style="' + _thS + '">' + T('제조사', 'Manufacturer') + '</th>'
            + '<th style="' + _thS + '">' + T('담당자', 'Person') + '</th>'
            + '</tr></thead><tbody>';
        rows.forEach(function (x, i) {
            var mn = (x.MATNR || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            var bg = i % 2 === 0 ? '#fff' : '#f7f9fc';
            tbl += '<tr style="background:' + bg + '; cursor:pointer;" '
                + 'onclick="window._sapSelectMaterial(\'' + mn + '\')" '
                + 'onmouseover="this.style.background=\'#d4eaf8\'" onmouseout="this.style.background=\'' + bg + '\'">'
                + '<td style="' + _tdS + ' font-family:monospace;">' + _esc(x.MATNR) + '</td>'
                + '<td style="' + _tdS + '" title="' + _esc(x.MAKTX) + '">' + _esc(_tr(x.MAKTX, 42)) + '</td>'
                + '<td style="' + _tdS + '" title="' + _esc(x.ZTEXT) + '">' + _esc(_tr(x.ZTEXT, 42)) + '</td>'
                + '<td style="' + _tdS + ' text-align:right;">' + _unitPrice(x.STPRS1, x.PEINH1) + '</td>'
                + '<td style="' + _tdS + ' text-align:center;">' + _esc(x.MMSTA) + '</td>'
                + '<td style="' + _tdS + '" title="' + _esc(x.MFRPN) + '">' + _esc(_tr(x.MFRPN, 10)) + '</td>'
                + '<td style="' + _tdS + '">' + _esc(x.FERTH) + '</td>'
                + '</tr>';
        });
        tbl += '</tbody></table></div>';
        // 📊 엑셀로 열기 — BOM 조회와 동일한 위치/스타일. 표에 쓴 구조화 행을 그대로 쓰므로
        //    AI 재호출도 SAP 재조회도 없다(BOM 쪽은 입력창에 명령을 넣어 다시 보내는 방식).
        var exId = 'matrows_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        window._qaMatRowsStore = window._qaMatRowsStore || {};
        window._qaMatRowsStore[exId] = exportRows || rows;
        tbl += '<div style="margin-top:5px; text-align:right;">'
            + '<button onclick="window._sapExportMatRows(\'' + exId + '\')" '
            + 'style="font-size:11.5px; padding:3px 10px; border:1px solid #bbb; border-radius:4px; background:#f5f7fa; cursor:pointer;">📊 '
            + T('엑셀로 열기', 'Open as Excel') + '</button></div>';
        return tbl;
    }

    /** 표에 보여준 ZMM009 행을 엑셀로 저장 — C:\SAP_DMS\SAP조회\ (다른 SAP 기능과 동일 경로). */
    window._sapExportMatRows = async function (key) {
        var rows = (window._qaMatRowsStore || {})[key];
        if (!rows || !rows.length) {
            window._ganttQaHistory.push({ role: 'ai', text: '⚠️ ' + T('내보낼 조회 결과가 없습니다 — 다시 조회해주세요.', 'No lookup result to export — please run the lookup again.') });
            window._renderGanttQaMessages();
            return;
        }
        var reply;
        try {
            if (typeof XLSX === 'undefined') throw new Error(T('엑셀 라이브러리를 불러오지 못했습니다.', 'The Excel library is not loaded.'));
            // 표에서 잘라 보여준 값(42자/10자)이 아니라 원본 전체를 넣는다.
            var aoa = [[T('자재번호', 'Material No.'), T('자재내역', 'Description'), T('자재내역2', 'Description 2'),
                        T('표준가격', 'Std.Price'), T('가격단위', 'Price Unit'), T('단가(KRW)', 'Unit Price'),
                        T('자재상태', 'Status'), T('제조사', 'Manufacturer'), T('담당자', 'Person')]];
            rows.forEach(function (x) {
                var p = parseFloat((x.STPRS1 || '').replace(/,/g, ''));
                var u = parseInt(x.PEINH1 || '1', 10) || 1;
                aoa.push([x.MATNR || '', x.MAKTX || '', x.ZTEXT || '',
                          isNaN(p) ? '' : p, u, isNaN(p) ? '' : Math.round(p / u * 100) / 100,
                          x.MMSTA || '', x.MFRPN || '', x.FERTH || '']);
            });
            var wb = XLSX.utils.book_new();
            var ws = XLSX.utils.aoa_to_sheet(aoa);
            ws['!cols'] = [{ wch: 12 }, { wch: 44 }, { wch: 22 }, { wch: 12 }, { wch: 9 }, { wch: 12 }, { wch: 9 }, { wch: 16 }, { wch: 14 }];
            XLSX.utils.book_append_sheet(wb, ws, 'ZMM009');
            if (typeof applyExcelStyles === 'function') applyExcelStyles(wb);
            var fileName = 'SAP_ZMM009_' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '.xlsx';
            var p2 = fetch(API + '/sap-save-export', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fileName: fileName, dataBase64: XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }) })
            });
            var res = await (window._withTimeout ? window._withTimeout(p2, 20000, T('SAP 엑셀 저장 시간 초과', 'Saving the Excel file timed out')) : p2);
            var d = await res.json();
            reply = d.ok
                ? '📊 ' + (d.message || T('조회 결과를 엑셀로 저장했습니다.', 'Saved the lookup result to Excel.'))
                : '⚠️ ' + T('엑셀 저장에 실패했습니다: ', 'Failed to save the Excel file: ') + (d.error || T('알 수 없는 오류', 'unknown error'));
        } catch (e) {
            reply = '⚠️ ' + T('엑셀 내보내기에 실패했습니다: ', 'Failed to export to Excel: ') + (e && e.message ? e.message : e);
        }
        window._ganttQaHistory.push({ role: 'ai', text: reply });
        window._renderGanttQaMessages();
    };
    /** 자재번호 → 자재내역 캐시. 자재 보관함(js/35)이 칩에서 번호만 받아 담을 때 내역을 채워준다. */
    function cacheDesc(list) {
        try {
            window._sapLastPatternDesc = window._sapLastPatternDesc || {};
            list.forEach(function (x) { if (x && x.MATNR) window._sapLastPatternDesc[x.MATNR] = x.MAKTX || ''; });
        } catch (e) { /* 캐시 실패는 기능에 영향 없음 */ }
    }

    // ── 자재번호 복수 조회(6자리 코드 목록) ──────────────────────────
    // 🛡 [2026-10-15] 코드 목록을 AI에 넘기면 ZMM009 덤프 텍스트로 없는 값(납기일·제조사)을
    //    만들어내는 환각이 나왔다. 패턴 조회와 똑같이 백엔드가 구조화한 컬럼만 표로 보여준다.
    async function runMaterialRowsLookup(question, mats, input, route) {
        pushUser(question, input, route);
        if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
        window._ganttQaHistory.push({ role: 'ai', pending: true, text: '⏳ ' + T('SAP(ZMM009)에서 자재 ' + mats.length + '건을 조회하는 중...', 'Looking up ' + mats.length + ' material(s) in SAP (ZMM009)...') });
        window._renderGanttQaMessages();
        var reply = null, list = [], missing = [];
        try {
            var p = fetch(API + '/sap-material-rows?materials=' + encodeURIComponent(mats.join(',')));
            var res = await (window._withTimeout ? window._withTimeout(p, 100000, T('SAP 자재 조회 시간 초과', 'SAP material lookup timed out')) : p);
            if ((res.headers.get('content-type') || '').indexOf('json') < 0) throw new Error(T('백엔드가 구버전이거나 꺼져 있습니다 — kortek_backend.bat을 다시 실행해주세요.', 'Backend is outdated or offline — restart kortek_backend.bat.'));
            var d = await res.json();
            if (!d.ok) throw new Error(d.error || T('알 수 없는 오류', 'unknown error'));
            list = d.materials || [];
            missing = d.missing || [];
            if (!list.length) reply = '🔍 ' + T('자재 ' + mats.join(', ') + '의 ZMM009 조회 결과가 없습니다 — 자재번호를 확인해주세요.', 'No ZMM009 rows for ' + mats.join(', ') + ' — check the material numbers.');
        } catch (e) {
            reply = '⚠️ ' + T('SAP 자재 조회에 실패했습니다: ', 'SAP material lookup failed: ') + (e && e.message ? e.message : e);
        }
        window._ganttQaHistory.pop();
        if (reply !== null) { pushAi(reply, question, route); finish(input); return; }
        cacheDesc(list);
        var hdr = '<div style="font-size:12px; margin-bottom:6px;">🏭 '
            + T('ZMM009 자재 조회 ' + list.length + '건', 'ZMM009 material lookup — ' + list.length + ' row(s)')
            + '</div>'
            + '<div style="font-size:11px; color:#5577aa; margin-bottom:5px;">💡 '
            + T('행을 클릭하면 조회 기능을 선택할 수 있습니다', 'Click a row to select an action')
            + '</div>';
        var tail = missing.length
            ? '<div style="margin-top:6px; font-size:11px; color:#b06a00;">⚠️ '
                + T('조회되지 않은 자재: ', 'Not found: ') + missing.join(', ')
                + T(' (저장위치 1000에 자재 마스터가 없을 수 있습니다)', ' (may have no material master in storage location 1000)')
                + '</div>'
            : '';
        window._ganttQaHistory.push({ role: 'ai', text: hdr + renderMatRows(list) + tail, rawHtml: true });
        finish(input);
    }

    // ── 자재내역 패턴 조회(새 로컬 명령) ─────────────────────────────
    async function runPatternLookup(question, pattern, input, route) {
        pushUser(question, input, route);
        // 🐛 [2026-09-23] "자주 쓰는 질문" 저장 버그 — 이 라우터 경로도 AI 호출 없이 바로 답하고
        // 끝나서(js/04h의 여러 🚫🤖 SAP 로컬 명령과 같은 원인) 빈도 기록이 안 되고 있었다.
        if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);
        window._ganttQaHistory.push({ role: 'ai', text: '⏳ ' + T('SAP에서 자재내역 "' + pattern + '" 패턴을 검색하는 중...', 'Searching SAP for description pattern "' + pattern + '"...'), pending: true });
        window._renderGanttQaMessages();
        var reply;
        try {
            var p = fetch(API + '/sap-material-pattern?pattern=' + encodeURIComponent(pattern));
            var res = await (window._withTimeout ? window._withTimeout(p, 100000, T('SAP 패턴 조회 시간 초과', 'SAP pattern lookup timed out')) : p);
            if ((res.headers.get('content-type') || '').indexOf('json') < 0) throw new Error(T('백엔드가 구버전이거나 꺼져 있습니다 — kortek_backend.bat을 다시 실행해주세요.', 'Backend is outdated or offline — restart kortek_backend.bat.'));
            var d = await res.json();
            if (!d.ok) throw new Error(d.error || T('알 수 없는 오류', 'unknown error'));
            var list = d.materials || [];
            // ⚡ [2026-12-14 실측] "SAP 자재에서 FET 50V 찾아줘" — 패턴은 *FET* 만 써서 30V·200V·FELT(UFET) 까지 72줄이 나왔다. 질문의 규격 말(50V·2A·SOT23…)이 패턴에 없으면
            //    내역에 그 말이 든 줄만 남긴다(숫자 앞이 숫자면 아님 — 50V 가 150V 에 안 걸리게). 다 걸러지면 거르지 않고 그 사실을 적는다
            var specT = (String(question || '').match(/-?\d+(?:\.\d+)?\s*(?:V|A|mA|W|uF|nF|pF|K|M|Ω|R)\b|SOT-?\d+|SOP-?\d+|TO-?\d+[A-Z]?|DPAK|QFN\d*/gi) || [])
                .map(function (x) { return x.replace(/\s+/g, '').toUpperCase(); })
                .filter(function (x) { return String(pattern).toUpperCase().replace(/\s+/g, '').indexOf(x.replace(/^-/, '')) < 0; });
            var specNote = '';
            if (specT.length && list.length) {
                var hay = function (m) { return String((m.MAKTX || m.maktx || m.desc || '') + ' ' + (m.MAKTX2 || m.desc2 || m.ZTEXT || '') + ' ' + JSON.stringify(m)).toUpperCase().replace(/\s+/g, ''); };
                var okRow = function (m) { var h = hay(m); return specT.every(function (t) { var core = t.replace(/^-/, '').replace(/-/g, '-?'); return new RegExp('(^|[^0-9.])-?' + core.replace(/\./g, '\\.') + '(?![0-9])').test(h); }); };
                var kept = list.filter(okRow);
                specNote = kept.length ? T('규격 "' + specT.join(' ') + '" 이 내역에 든 것만 ' + kept.length + '건 (패턴 전체 ' + list.length + '건)', 'filtered by ' + specT.join(' ') + ': ' + kept.length + '/' + list.length)
                                       : T('규격 "' + specT.join(' ') + '" 이 내역에 든 자재가 없어 패턴 전체를 보여 줍니다', 'no row has ' + specT.join(' ') + ' — showing all');
                if (kept.length) list = kept;
            }
            if (!list.length) {
                reply = '🔍 ' + T('자재내역 "' + pattern + '" 패턴에 매치되는 자재가 없습니다. 앞뒤에 *를 붙여 범위를 넓혀보세요(예: *' + pattern.replace(/\*/g, '') + '*).', 'No materials match "' + pattern + '". Try widening it with * on both sides.');
            } else {
                reply = null; // 클릭 가능한 HTML 표로 대체
            }
        } catch (e) {
            reply = '⚠️ ' + T('SAP 패턴 조회에 실패했습니다: ', 'SAP pattern lookup failed: ') + (e && e.message ? e.message : e);
        }
        window._ganttQaHistory.pop();
        if (reply !== null) {
            pushAi(reply, question, route);
        } else {
            // 행을 클릭하면 조회 기능 선택 드롭다운이 표시되는 인터랙티브 표
            // 🐛 [2026-10-28 버그 수정, 실사용 제보 "실제 DATA 대비 적은 수량만 보여주네 / 엑셀도
            //    150건만 보여주고"] 채팅 표는 너무 길면 스크롤이 불편해 여전히 자르지만(500건 —
            //    기존 150은 160건짜리 평범한 조회도 잘릴 만큼 낮았다. 이 표는 차트/대량 DOM 조작이
            //    없는 평범한 <tr> 나열이라 500건도 1000행 간트표 재렌더(c8edee5 실측)보다 훨씬 가볍다),
            //    "엑셀로 열기"는 renderMatRows의 두 번째 인자로 **잘리지 않은 전체 list**를 넘겨 자른
            //    적이 없는 것처럼 전부 내보낸다.
            var _MAT_SHOW_CAP = 500;
            var shown = list.slice(0, _MAT_SHOW_CAP);
            cacheDesc(list);
            var hdr = '<div style="font-size:12px; margin-bottom:6px;">🔍 '
                + T('자재내역 "' + pattern + '" 패턴 매치 ' + list.length + '건', 'Description pattern "' + pattern + '" matched ' + list.length + ' material(s)')
                + (specNote ? ' · ' + specNote : '')
                + (list.length > shown.length ? ' ' + T('(화면엔 ' + _MAT_SHOW_CAP + '건만 표시 — 엑셀은 전체 포함)', ' (showing first ' + _MAT_SHOW_CAP + ' — Excel export includes all)') : '')
                + '</div>'
                + '<div style="font-size:11px; color:#5577aa; margin-bottom:5px;">💡 '
                + T('행을 클릭하면 조회 기능을 선택할 수 있습니다', 'Click a row to select an action')
                + '</div>';
            var tbl = renderMatRows(shown, list);
            var apInfo = '<div style="margin-top:6px; font-size:11px; color:#888;">💡 '
                + T('승인원(P01): "' + pattern + '로 조회된 아이템 승인원 다운로드해줘"', 'P01 docs: "download approval docs for items matching ' + pattern + '"')
                + '</div>';
            window._ganttQaHistory.push({ role: 'ai', text: hdr + tbl + apInfo, rawHtml: true });
        }
        finish(input);
    }

    // ── 지원하지 않는 SAP 요청: mcp-sap-gui 동적 탐색 먼저 시도 → 실패 시 안내 + 적립 ──
    async function runUnsupported(question, input, route, cls) {
        pushUser(question, input, route);
        // 🐛 [2026-10-01] runPatternLookup와 같은 이유 — handled:true로 04h 기록 지점(6467줄)에
        //    도달 못 하므로 여기서 직접 기록해야 한다.
        if (window._ganttQaRecordQuestionFreq) window._ganttQaRecordQuestionFreq(question);

        // [2026-10-02] A안: mcp-sap-gui 런타임 탐색 제거 — 바로 "미지원 안내 + 적립"으로 간다.
        //   새 SAP 기능은 PC의 Claude Code + MCP로 화면을 탐색해 sap_bridge_32.py 함수로
        //   승격시키고 SAP_CAPABILITIES(js/32)에 항목을 추가하는 방식으로 늘린다.

        // 폴백: 기존 "지원하지 않음" 안내 + 적립
        var en = window._currentLang === 'en';
        var caps = window._qaMatchCapabilities ? window._qaMatchCapabilities(question).slice(0, 2) : [];

        // ── 📌 [2026-11-09 실측] **기능은 있는데 인자가 없는 것**을 "미지원"으로 답하지 않는다 ──
        //  재현: "ZMM009 자재코드 목록 조회" → "아직 이 유형은 직접 조회하지 못합니다" 였다.
        //  ZMM009 는 **구현돼 있고**(`matlist`, `/sap-material-rows`) 그 기능이 뭘 필요로 하는지도
        //  데이터에 적혀 있다(`needs: '자재번호(복수 가능)'`). 그런데 자재번호가 없으면 조회할 게
        //  없어 이 폴백까지 와서, 사람에게 **"그 기능이 없다"고 거짓을 말하고** 있었다.
        //  더 나쁜 건 같은 자리에서 "새 SAP 기능 후보"로 **적립**까지 한 것 — 이미 구현된 기능이
        //  구현 요청으로 쌓여 우선순위 신호가 오염된다.
        //  → 비슷한 기능이 분명하고(점수) 질문에 **식별자가 하나도 없으면** 필요한 인자를 묻는다.
        //  ⚠️ 식별자가 있으면(자재번호·패턴) 손대지 않는다 — 그건 정말 모양이 다른 요청일 수 있다.
        var _np = window.SAP_NEEDS_PROMPT;
        var _top = caps[0];
        var _full = _top ? (window.SAP_CAPABILITIES || []).find(function (c) { return c.id === _top.id; }) : null;
        var _hasId = _np.idRe.test(question) || _np.wildRe.test(question);
        if (_full && _full.needs && _top.score >= _np.minScore && !_hasId) {
            var _ex = String(_full.ex || '').split('/')[0].trim();
            var _nm = (en && _full.titleEn) ? _full.titleEn : _full.title;
            var _ask = '🏭 ' + T('"' + _nm + '"' + (_full.tcode ? '(' + _full.tcode + ')' : '') + ' 기능은 있습니다 — 다만 ',
                                 'The "' + _nm + '"' + (_full.tcode ? ' (' + _full.tcode + ')' : '') + ' capability exists — it just needs ')
                + '**' + _full.needs + '**' + T(' 가 필요합니다.', '.')
                + (_ex ? '\n\n' + T('예) ', 'e.g. ') + _ex : '');
            pushAi(_ask, question, route);
            // 🧾 "기능이 없다"(sap_unsupported)와 **다른 신호**로 적립한다 — 구현 요청으로 쌓이면
            //    이미 있는 기능이 후보 목록 상위에 올라가 우선순위를 망친다.
            logRoute('sap_needs_arg', question, { cls: cls || 'sap', cap: _full.id, needs: _full.needs });
            finish(input);
            return;
        }

        var msg = '🏭 ' + T('SAP 요청으로 이해했지만, 아직 이 유형은 직접 조회하지 못합니다. (SAP에 없는 정보를 지어내지 않기 위해 프로젝트 데이터로 추측해 답하지 않았습니다.)',
            'Understood as a SAP request, but this type is not supported yet. (I did not guess from project data to avoid making things up.)');
        if (route && route.reasons && route.reasons.length) msg += '\n' + T('이해한 근거: ', 'Why: ') + route.reasons.join(' / ');
        if (caps.length) msg += '\n\n' + T('가장 비슷한 기능: ', 'Closest capability: ') + caps.map(function (c) { return c.title + ' (' + Math.round(c.score * 100) + '%)'; }).join(', ');
        msg += '\n\n' + T('지금 가능한 SAP 요청:', 'Supported SAP requests now:') + '\n' + window._qaCapabilityListText(en);
        msg += '\n\n📌 ' + T('이 요청을 "새 SAP 기능 후보"로 적립했습니다. 같은 요청이 쌓이면 우선순위로 반영됩니다. 어느 화면(tcode)에서 어떻게 하시는지 🚩 신고에 적어주시면 구현이 훨씬 빨라집니다.',
            'This request was logged as a "new SAP capability candidate". If the same request repeats it gets prioritized. Telling us the screen (tcode) and steps via 🚩 speeds it up.');
        pushAi(msg, question, route);
        logRoute('sap_unsupported', question, { cls: cls || 'sap', reasons: (route && route.reasons) || [] });
        finish(input);
    }

    // ── 연결(chain) 요청 자동 감지 — 2026-09-21, 사용자 요청 ─────────────────────────────────────────
    // 사례: "엑셀로 출력해서 박용훈 한테 메일로 보내줘" → 엑셀 저장(로컬 명령)만 하고 "메일로 보내기"는 조용히 무시됐다.
    // 로컬 명령(엑셀 저장/SAP 패턴 조회/문서 다운로드 등)이 끝난 답변에 뒷부분(메일/등록/알람 연결)이 요청돼 있었는데 처리되지
    // 않았으면, 그 사실을 답변에 알리고 "새 기능/연결 요청(chain_unsupported)"으로 적립한다(리포트 학습 탭에서 수요순으로 보임).
    // AI가 직접 답한 경로(route가 있고 local이 아님)는 대상이 아니다 — 그쪽은 AI가 메일 초안 등을 스스로 처리할 수 있다.
    function localFlowDone() {
        return !(window._ganttQaPoDraft || window._ganttQaBomDraft || window._ganttQaApprovalDraft || window._ganttQaSapDocClarify ||
            window._ganttQaPendingChoiceDropdown || window._ganttQaPendingConfirmButtons);
    }
    window._qaAfterSend = function (rawQuestion, histLenBefore) {
        var pf = window._qaParsePrefix(rawQuestion), q = pf ? pf.question : String(rawQuestion || '');
        var chain = window._qaDetectChain ? window._qaDetectChain(q) : [];
        // 💬 [2026-12-07] "텔레그램으로 보내줘" 는 그 자체가 텔레그램 보내기 명령(04h, QA_TELEGRAM_SEND)이라
        //    이미 처리됐다 — 그런데 여기서 '텔레그램 … 보내' 를 '알람/공지 연결' 로 다시 읽어 성공한 답 끝에
        //    "아직 지원하지 않아 앞부분만 처리" 를 붙이고 미지원으로 적립했다(자동 신호 7건, 2026-11-17).
        if (window._qaTelegramCmdHit && window._qaTelegramCmdHit(q)) chain = chain.filter(function (c) { return c.id !== 'notify'; });
        if (!chain.length) return false;
        var h = window._ganttQaHistory || [], m = null;
        for (var i = h.length - 1; i >= histLenBefore; i--) { if (h[i].role === 'ai' && !h[i].pending && !h[i].error) { m = h[i]; break; } }
        if (!m || m.chainNoted) return false;
        if (m.route && !m.route.local) return false;      // AI가 직접 답한 경로
        if (!localFlowDone()) return false;               // 여러 턴 draft가 아직 진행 중
        var en = window._currentLang === 'en';
        var labels = chain.map(function (c) { return en ? c.labelEn : c.label; }).join(', ');
        m.text += '\n\n📌 ' + T('요청하신 "' + labels + '" 연결은 아직 지원하지 않아 앞부분만 처리했습니다. 이 연결 요청을 "새 기능 요청"으로 적립했습니다 — 같은 요청이 쌓이면 우선순위로 반영됩니다.',
            'The follow-up "' + labels + '" is not supported yet, so only the first part was done. It was logged as a new feature request and will be prioritized if it repeats.');
        m.chainNoted = true;
        try {
            if (window._issueLog) {
                var mq = window._issueMask ? window._issueMask(q, 160) : '';
                window._issueLog({ domain: 'qa', kind: 'chain_unsupported', rid: '', route: '',
                    params: { q: mq, qLen: q.length, sig: window._qaSigFor(mq, (window._qaMatchCapabilities ? window._qaMatchCapabilities(q) : []).concat(window._qaMatchAppCapabilities ? window._qaMatchAppCapabilities(q) : []), chain.map(function (c) { return c.id; })), chain: chain.map(function (c) { return c.id; }),
                        caps: window._qaMatchAppCapabilities ? window._qaMatchAppCapabilities(q).slice(0, 3) : [], prevRoute: m.route ? m.route.cls : 'local' } });
            }
        } catch (e) { /* 수집 실패는 무시 */ }
        window._renderGanttQaMessages();
        return true;
    };
    (function wrapSend(tries) {
        if (typeof window.sendGanttQaMessage === 'function' && !window.sendGanttQaMessage._chainWrapped) {
            var orig = window.sendGanttQaMessage;
            window.sendGanttQaMessage = async function () {
                var inp = document.getElementById('gantt-qa-input'), q = inp ? inp.value.trim() : '', n = (window._ganttQaHistory || []).length;
                var r = await orig.apply(this, arguments);
                try { window._qaAfterSend(q, n); } catch (e) { /* 라우터 부가 기능 실패는 무시 */ }
                return r;
            };
            window.sendGanttQaMessage._chainWrapped = true;
        } else if (tries < 20) { setTimeout(function () { wrapSend(tries + 1); }, 500); }
    })(0);

    // ── 일반 추론용 가벼운 프롬프트(프로젝트 JSON을 싣지 않음) ────────────
    // 🔍 [2026-11-17] searchResults(선택) — Tavily로 직접 검색한 결과([{title,url,content}]).
    //    LLM 자체 그라운딩(전부 유료 확인됨, docs/ai-qa.md)과 달리, 검색은 04h가 미리 해서
    //    텍스트로 넘겨준다 — AI는 이 결과만 보고 답하고 지어내지 않는다(RAG).
    window._qaBuildGeneralPrompt = function (question, hist, searchResults) {
        var en = window._currentLang === 'en';
        var h = (hist || []).filter(function (m) { return m && !m.pending && m.text; }).slice(-6)
            .map(function (m) { return (m.role === 'user' ? 'User: ' : 'AI: ') + String(m.text).slice(0, 600); }).join('\n');
        var rules = en
            ? 'You are the in-app assistant of the KORTEK Gantt Chart web app. This question was classified as a general knowledge/reasoning question that does NOT need the project data or live SAP data. Do not pretend to have project data or SAP lookup results. If you are unsure, say so. Always explain the part that general knowledge can answer first (terms, concepts, principles). If some part needs our own project or SAP data, add one sentence after the explanation saying so; never reply with that sentence alone. Answer concisely in English.'
            : '당신은 KORTEK 간트차트 웹앱의 AI 문답 도우미입니다. 이 질문은 프로젝트 데이터나 SAP 실데이터가 필요 없는 일반 지식/추론 질문으로 분류되었습니다. 프로젝트 데이터나 SAP 조회 결과를 가진 것처럼 답하지 마세요. 확실하지 않으면 확실하지 않다고 말하고, 용어·개념·원리처럼 일반 지식으로 답할 수 있는 부분은 반드시 먼저 설명하세요. 우리 제품·자료를 봐야 아는 부분이 섞여 있으면 설명 뒤에 그 부분만 한 문장으로 "이 부분은 앱 자료를 따로 물어봐 주세요" 라고 덧붙이세요(그 문장만 답하고 끝내지 마세요). 우리 회사·우리 제품이 그것을 쓴다거나 왜 쓰는지는 자료를 본 적이 없으니 절대 지어내지 마세요. 약어의 원래 말이 확실하지 않으면 풀어 쓰지 마세요. 핵심 위주로 간결하게 한국어로 답하세요.';
        var searchBlock = '';
        if (searchResults && searchResults.length) {
            var lines = searchResults.map(function (r, i) {
                return (i + 1) + '. ' + (r.title || '') + ' (' + (r.url || '') + ')' + (r.published_date ? ' [자료 날짜 ' + String(r.published_date).slice(0, 10) + ']' : '') + '\n' + (r.content || '');
            }).join('\n\n');
            searchBlock = en
                ? '\n\n[Live web search results — base your answer on these (may include today\'s date/weather/current info). If they don\'t cover the question, say so instead of guessing.]\n' + lines
                : '\n\n[실시간 웹검색 결과 — 이 내용을 바탕으로 답하세요(오늘 날짜/날씨/현재 정보가 포함될 수 있습니다). 이 결과로 답이 안 되면 추측하지 말고 그렇다고 말하세요.]\n' + lines;
        }
        // 📅 [2026-12-15 실측] 날짜가 없어 "오늘(2026-01-12) 인천…" 처럼 검색 결과의 옛 날짜를 오늘로 말했다 — 오늘 날짜와 근거 표시를 붙인다
        var _d = new Date(), _dStr = _d.getFullYear() + '-' + String(_d.getMonth() + 1).padStart(2, '0') + '-' + String(_d.getDate()).padStart(2, '0') + '(' + '일월화수목금토'[_d.getDay()] + ')';
        var dateRule = en
            ? '\n\n[Today] ' + _dStr + ' — when you give a figure (weather, rate, price, version), name the source site and the date that source shows; if that date is not today, say "latest found: <date>". Never call another date "today".'
            : '\n\n[오늘] ' + _dStr + ' — 날씨·환율·가격·버전 같은 값을 말할 땐 그 값이 나온 사이트 이름과 그 자료의 날짜를 같이 적어라. 자료 날짜가 오늘이 아니면 "찾은 최신 자료: <날짜>" 라고 밝혀라. 다른 날짜를 "오늘" 이라고 쓰지 마라. 검색 결과에 날짜가 없으면 "자료 날짜 확인 안 됨" 이라고 적어라.';
        return rules + dateRule + searchBlock + (h ? '\n\n[대화 기록]\n' + h : '') + '\n\n[질문]\n' + question;
    };

    // ── 라우팅 진입점(04h가 로컬 명령 이후, AI 호출 직전에 부른다) ─────────
    window._qaRouteAndMaybeHandle = async function (question, input) {
        var forced = window._qaTurnForced || window._qaForceClass || '';
        window._qaTurnForced = null;                       // 접두어 지정은 그 턴에만 적용(칩은 유지)
        var res = window._qaClassify(question);
        var cls = forced || (res.confident ? res.cls : 'auto');
        var route = { cls: cls, forced: !!forced, conf: res.confident, scores: res.scores, reasons: (res.reasons[cls] || []).slice(0, 4) };
        window._qaLastRoute = route;
        if (cls === 'sap') {
            route.local = true;                                   // 라우터가 직접 처리(로컬 명령) — 연결 요청 감지 대상
            // 🛡 [2026-10-12] 프로젝트 질문이 **자재내역** 조회로 새어나가지 않게.
            //    위 ②로 이미 로컬 명령에서 잡히지만, 어휘가 또 빠지면 같은 사고가 난다 —
            //    와일드카드만 보고 자재로 단정하기 전에 프로젝트 어휘를 한 번 더 확인한다.
            var _isProj = !!(window._sapCapKwHit && window._sapCapKwHit(question, 'projectcode'));
            if (res.patterns.length && !_isProj) { await runPatternLookup(question, res.patterns[0], input, route); return { handled: true, route: route }; }
            // 🛡 [2026-10-15] 6자리 자재코드 목록도 패턴 조회와 같은 ZMM009 구조화 조회로.
            //    예전엔 AI에 화면 덤프 텍스트를 넘겨 읽게 했는데 없는 값(납기일·제조사)을
            //    만들어내는 환각이 나왔다. 다른 SAP 기능 어휘가 이기면 기존 경로를 유지한다
            //    (가격·재고·BOM 등은 04h 로컬 명령이나 SAP 컨텍스트가 담당).
            var _isScreen = (/sap/i.test(question) || res.tcodes.length) && SCREEN_RE.test(question);
            var _topCap = (res.caps && res.caps.length) ? res.caps[0].id : '';
            if (res.materials.length && !_isProj && !_isScreen && (!_topCap || ZMM009_ROW_CAPS.indexOf(_topCap) >= 0)) {
                await runMaterialRowsLookup(question, res.materials, input, route);
                return { handled: true, route: route };
            }
            if (res.materials.length || _isScreen) { route.local = false; route.useSapContext = true; return { handled: false, route: route }; }
            runUnsupported(question, input, route, cls);
            return { handled: true, route: route };
        }
        if (cls === 'general') route.skipProject = true;
        return { handled: false, route: route };
    };

    // 미지원 SAP 질문 처리("미지원 안내 + 적립")를 외부에서 강제로 부르는 공개 진입점.
    window._qaRunUnsupported = function(question, input, route, cls) {
        return runUnsupported(question, input, route || { cls: 'sap', forced: true, conf: true, scores: {}, reasons: ['forced'] }, cls || 'sap');
    };
})();
