/* ============================================================================
   📚 js/104-approval-learn.js — 전자결재 양식 학습: 지난 결재 문서를 보고 "칸 ← 앱 정보" 규칙을 배운다 (2026-12-09)

   왜: 기안 대신 쓰기(js/47)는 양식마다 사람이 칸 이름과 출처를 손으로 적어야 돌았다(12개 양식).
       사내 양식은 97개라 손으로는 안 끝난다 — docs/groupware.md 8-0-8 이 "문서를 읽어 스스로 제안하고,
       코드가 검증하고, 사람이 승인하는 구조" 를 다음 단계로 적어 두었다. 이 파일이 그 단계다.

   어떻게(AI 0회):
     ① 지금 열린 프로젝트의 그 양식 문서(최근 maxDocs 건)를 그룹웨어에서 **읽기만** 한다(/gw/approval/read).
     ② 칸 값마다 앱 정보(projectMeta · Customer SPEC · Summary · 주요자재 · 사용자)와 **글자로** 맞댄다.
        '502574_KTS320DPS01' → `{meta:KTKPN}_{meta:KTK모델명}` · '박용훈(PM), 서경인(ME)' →
        `{meta:프로젝트담당자}(PM), {meta:기구담당자}(ME)` 처럼 **틀(tpl)** 을 만든다.
        날짜는 작성일과 같으면 '오늘', 다르면 '비움'(이번 요청의 날짜). 체크 칸(□■)은 원본 유지.
        두 문서에서 앱에 없는 값이 서로 다르면 '비움'(요청마다 다른 값), 같으면 원본 유지.
     ③ 미리보기 창에서 **사람이 칸마다 승인**해야 팀 공용 파일(App_Config/ApprovalLearned.json)에 적힌다.
     ④ 적힌 규칙은 APPROVAL_FIELD_SOURCES 에 얹힌다 — **손으로 적은 규칙이 이긴다**(덮어쓰지 않는다).
        양식 카탈로그(APPROVAL_DOC_TYPES)에도 이름으로 올려 "인증추진 요청서 기안 작성해줘" 가 그 양식을 집는다.
     ⑤ 기안 작성(apvComposeByForm)은 **이 프로젝트의 그 양식 문서**를 먼저 틀로 쓴다(남의 프로젝트 값이 덜 남는다).
   ⚠️ 상신·임시저장은 여기서 하지 않는다 — 미리보기(js/47)에서 사람이 누른다.
   ⚠️ 남의 프로젝트 문서로는 배우지 않는다 — 그 값은 지금 열린 프로젝트의 앱 정보와 맞댈 수 없다.
   문답: "전자결재 학습 현황" · "인증추진 요청서 학습해줘" · "다음 양식 학습해줘". 끄기 gantt_apv_learn_off=1
   ============================================================================ */
(function () {
    'use strict';
    if (localStorage.getItem('gantt_apv_learn_off') === '1') return;
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var esc = function (s) { return window.escapeHtml ? window.escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var nz = function (s) { return String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase(); };
    var BACKEND = 'http://127.0.0.1:5000';

    window.APV_LEARN = window.APV_LEARN || {
        maxDocs: 3,
        myLimit: 300,                                 // 내 기안함에서 볼 최근 문서 수(목록 조회 1회)
        qaMine: /내\s*이름|내가\s*(쓴|작성|올린|기안|만든)|내\s*기안|나의\s*기안|내\s*결재\s*문서|내\s*문서/,
        maxKeywords: 8,                               // 이 프로젝트 문서를 찾을 검색어 수 상한(검색어 하나 = 목록 조회 1회)
        genericWords: /전자\s*결재|결재|문서|기안|양식|학습|해\s*줘|해줘|배워|배우|좀|이|이번|프로젝트|현황|다음|하나씩|모두|전부|모든|[?？!.]/g,                                   // 양식 하나에 읽을 지난 문서 수(문서 하나 읽기 실측 약 15초)
        rel: 'App_Config/ApprovalLearned.json',       // 팀 공용 — 누가 배워도 모두가 쓴다
        lsKey: 'gantt_apv_learned_rules_v1',          // NAS 가 아닐 때(Drive 모드)
        sysLabels: ['문서번호', '작성일', '작성부서', '작성자', '제목', '기안부서', '기안자', '기안일'],
        checkRe: /[□■☐☑✔✓]/,
        dateRe: /^\s*(\d{4})[-.\/](\d{1,2})[-.\/](\d{1,2})/,
        leftoverMax: 0.4,                             // 틀에서 앱 값이 아닌 글자 비율 상한(넘으면 틀로 안 씀)
        userLabelRe: /요청자|신청자|의뢰자|작성자|기안자/,
        qaStatus: /(전자\s*결재|결재\s*문서|기안|양식).{0,12}(학습\s*(현황|상태|목록|결과)|배운\s*(것|거|양식)|뭐\s*배웠)/,
        qaLearn: /(학습|배워|배우|익혀)/,
        qaNext: /다음\s*(양식|기안|문서|결재).{0,8}(학습|배워)/,
        qaAll: /(모든|전부|전체|다)\s*(양식|기안|결재\s*문서).{0,10}(학습|배워)|(양식|기안).{0,6}(전부|모두|다)\s*(학습|배워)/,
        allMax: 40,                                   // 한 번에 학습할 양식 수 상한(양식 하나 약 30~60초)
        // 칸 이름 ↔ 앱 칸(값이 바뀌어도 이름이 같으면 같은 칸) — 열쇠는 칸 이름을 공백·* 빼고 소문자로
        labelAlias: {
            '해상도': ['spec:Number of Pixel', 'spec:Native Resolution', 'spec:Resolution'],
            '패널사이즈': ['meta:인치'], '패널인치': ['meta:인치'], '인치': ['meta:인치'],
            '색온도': ['spec:Color Temperature(K)'], '색좌표': ['spec:Color coordinate(x/y)'],
            '밝기': ['spec:Brightness(Centre. Min)'], '휘도': ['spec:Brightness(Centre. Min)'],
            'adboard': ['spec:AD Board'], 'converter': ['spec:Converter'], '패널': ['spec:Panel'],
            '프로젝트코드': ['meta:프로젝트코드'], '과제코드': ['meta:프로젝트코드'],
            '제품코드': ['meta:KTKPN'], '모델명': ['meta:KTK모델명'], 'buyer': ['meta:고객사#0'], '고객': ['meta:고객사#0'], '고객사': ['meta:고객사#0']
        },
        // 선택지·안내 글이 그대로 든 칸(라디오 칸을 읽으면 이렇게 나온다) — 값으로 맞대지 않는다
        placeholderRe: /\(\s*\)|준함|^\(|선택\s*하|입력\s*하|기재/,
        splitPeopleKey: /담당자$/,
        qaScope: /전자\s*결재|결재|기안|양식|신청서|요청서|의뢰서|품의서|보고서|결과서|회의록|E\.?C\.?O/i
    };
    var P = window.APV_LEARN;

    // ── 앱 정보(사실) — 맞댈 재료 ───────────────────────────────────────────────
    //   ref 는 저장되는 열쇠다: meta:키 · meta:키#n('>' 로 나눈 n번째 조각) · meta:키#,n(쉼표 n번째) ·
    //   spec:라벨 · summary:키 · mat:구분.칸 · user
    //   ctx 를 주면 그 프로젝트 파일(읽기만)의 값 — 다른 프로젝트 문서는 **그 프로젝트** 정보와 맞댄다
    function factList(ctx) {
        ctx = ctx || {};
        var out = [], pm = ctx.pm || window.projectMeta || {}, td = ctx.td || window.tabData || {};
        var push = function (ref, v, label, pri) { v = String(v == null ? '' : v).trim(); if (v.length >= 2 && v !== '-') out.push({ ref: ref, v: v, label: label, pri: pri }); };
        Object.keys(pm).forEach(function (k) {
            var v = pm[k];
            if (/이메일$|키워드$/.test(k) || v == null || typeof v === 'object') return;
            v = String(v).trim();
            push('meta:' + k, v, T('프로젝트 > ', 'project > ') + k, 0);
            if (v.indexOf('>') > 0) v.split('>').forEach(function (p, i) { push('meta:' + k + '#' + i, p, T('프로젝트 > ', 'project > ') + k + ' (' + (i + 1) + T('번째 조각)', ')'), 1); });
            if (P.splitPeopleKey.test(k) && /[,，]/.test(v)) v.split(/[,，]/).forEach(function (p, i) { push('meta:' + k + '#,' + i, p, T('프로젝트 > ', 'project > ') + k + ' (' + (i + 1) + T('번째 사람)', ')'), 1); });
        });
        Object.keys(td.summary || {}).forEach(function (k) {
            var v = td.summary[k]; if (v == null || typeof v === 'object') return;
            push('summary:' + k, v, T('개요 > ', 'summary > ') + k, 2);
        });
        var bsu = td.briefSpecByUnit || {}, bs = (!ctx.td && td.briefSpec) || bsu[ctx.unit || ''] || bsu[Object.keys(bsu)[0]] || td.briefSpec || [];
        bs.forEach(function (r) {
            var lab = String(r.sub || r.type || '').trim(); if (!lab) return;
            push('spec:' + lab, r.modelA || r.modelB || r.modelC, T('고객 사양 > ', 'spec > ') + lab, 3);
        });
        var models = td.projectModels || [], au = ctx.td ? (ctx.unit || '') : (window.mcActiveUnit || '');
        var m = models.find(function (x) { return x && x.unitId === au; }) || models[0];
        ((m && m.materials) || td.projectMaterials || []).forEach(function (r) {
            if (!r || !r.category) return;
            ['ktkPn', 'description'].forEach(function (k) { push('mat:' + r.category + '.' + k, r[k], T('주요자재 > ', 'materials > ') + r.category + (k === 'ktkPn' ? ' 코드' : ' 내역'), 4); });
        });
        // 모델 카드가 여럿이면 '502572 / 502573 / 502574' 처럼 나열한 칸이 있다 — 모델 값 목록을 따로 들고 간다
        out.models = {};
        ['KTKPN', 'KTK모델명', '고객모델명', 'unitId'].forEach(function (k) {
            var vs = models.map(function (x) { return String((x || {})[k] == null ? '' : x[k]).trim(); }).filter(function (x) { return x.length >= 2; });
            if (vs.length >= 2) out.models[k] = vs;
        });
        var u = String(window.currentUserName || '').trim();
        if (u && !/비로그인/.test(u)) push('user', u, T('지금 사용자', 'current user'), 5);
        // 긴 값부터(짧은 값이 긴 값 안에 먼저 걸리지 않게), 같은 길이면 우선순위
        var mods = out.models;
        out.sort(function (a, b) { return (b.v.length - a.v.length) || (a.pri - b.pri); });
        out.models = mods;
        return out;
    }
    function factMap(facts) { var o = {}; (facts || factList()).forEach(function (f) { if (!(f.ref in o)) o[f.ref] = f; }); return o; }
    window._apvFactList = factList;

    // ── 칸 값 하나 → 규칙 후보 ─────────────────────────────────────────────────
    function isoOf(m) { var p = function (n) { return (n < 10 ? '0' : '') + n; }; return m[1] + '-' + p(+m[2]) + '-' + p(+m[3]); }
    function learnValue(label, v, facts, draftIso) {
        v = String(v == null ? '' : v).trim();
        if (!v) return { kind: 'empty' };
        if (P.checkRe.test(v) || P.placeholderRe.test(v)) return { kind: 'choice' };
        // 모델 목록 칸 — 모든 모델 값이 들어 있고 나머지가 구분자뿐이면 '{models:키|구분자}'
        var mk = Object.keys(facts.models || {});
        for (var mi = 0; mi < mk.length; mi++) {
            var mv = facts.models[mk[mi]], rest = v, ok = mv.every(function (x) { var at = rest.indexOf(x); if (at < 0) return false; rest = rest.slice(0, at) + '\u0002' + rest.slice(at + x.length); return true; });
            if (!ok) continue;
            var segs = rest.split('\u0002'), seps = segs.slice(1, -1);
            if (seps.length && !segs[0].trim() && !segs[segs.length - 1].trim() && seps.every(function (s) { return s === seps[0] && /^[\s\/,，·&+~-]{1,5}$/.test(s); })) {
                // 문서가 작은 값부터 적었으면 그 순서로(모델 카드 순서와 다를 수 있다)
                var docOrd = mv.slice().sort(function (a, b) { return v.indexOf(a) - v.indexOf(b); });
                var asc = docOrd.every(function (x, i) { return !i || String(docOrd[i - 1]).localeCompare(String(x), undefined, { numeric: true }) <= 0; });
                return { kind: 'rule', rule: { from: 'tpl', tpl: '{models:' + mk[mi] + '|' + seps[0] + (asc ? '|asc' : '') + '}' }, why: T('모델 ' + mv.length + '개의 ' + mk[mi] + ' 를 "' + seps[0].trim() + '" 로 나열', 'all models listed') };
            }
        }
        var dm = v.match(P.dateRe);
        if (dm && v.replace(P.dateRe, '').replace(/\([^)]*\)/g, '').replace(/[~\s]|까지/g, '').length <= 2) {
            if (draftIso && isoOf(dm) === draftIso) return { kind: 'rule', rule: { from: 'today' }, why: T('지난 문서에서 작성일과 같은 날', 'same as the draft date') };
            return { kind: 'date', v: v };
        }
        var tpl = v, used = [];
        facts.forEach(function (f) {
            var low = tpl.toLowerCase(), fv = f.v.toLowerCase(), at = -1, from = 0;
            while ((at = low.indexOf(fv, from)) >= 0) {
                var a = low.charAt(at - 1), b = low.charAt(at + fv.length);
                var shortTok = f.v.length <= 3 && /^[0-9a-z]+$/i.test(f.v);
                var shortNum = /^\d{1,4}$/.test(f.v);
                var bad = (shortTok || shortNum) && (/[0-9a-z]/i.test(a) || /[0-9a-z]/i.test(b));
                if (!bad && !/[\u0000\u0001]/.test(low.substr(at, fv.length))) break;
                from = at + 1; at = -1;
            }
            if (at < 0) return;
            if (shortNumOnly(f.v) && tpl.length > f.v.length + 2) return;      // '32' 같은 짧은 숫자는 그 칸이 거의 그 값일 때만
            used.push(f);
            tpl = tpl.slice(0, at) + '\u0000' + (used.length - 1) + '\u0001' + tpl.slice(at + f.v.length);
        });
        if (!used.length) return byLabel(label, v, facts) || { kind: 'none', v: v };
        var left = tpl.replace(/\u0000\d+\u0001/g, '');
        var letters = left.replace(/[^0-9A-Za-z가-힣]/g, '').length, total = v.replace(/[^0-9A-Za-z가-힣]/g, '').length || 1;
        if (letters / total > P.leftoverMax) return byLabel(label, v, facts) || { kind: 'partial', v: v, used: used };
        // 사람 칸: 지금 사용자와 같은 이름이면 '지금 사용자'(다른 팀원이 써도 맞게)
        if (used.length === 1 && left.trim() === '' && P.userLabelRe.test(label) && window.currentUserName && used[0].v === String(window.currentUserName).trim()) {
            return { kind: 'rule', rule: { from: 'user' }, why: T('지난 문서의 이 칸 = 작성한 사람', 'the author') };
        }
        var out = tpl.replace(/\u0000(\d+)\u0001/g, function (m0, i) { return '{' + used[+i].ref + '}'; });
        return { kind: 'rule', rule: { from: 'tpl', tpl: out }, why: used.map(function (f) { return '"' + f.v + '" = ' + f.label; }).join(' · ') };
    }
    // 값은 달라도 칸 이름이 앱 칸과 같으면(지난 문서 뒤로 사양이 바뀐 경우) 그 앱 칸을 제안 — 사람이 두 값을 보고 고른다
    function byLabel(label, v, facts) {
        var k = nz(label).replace(/[*＊:：]/g, '');
        var refs = (P.labelAlias || {})[k] ? P.labelAlias[k].slice() : [];
        var map = factMap(facts);
        if (!refs.length) Object.keys(map).forEach(function (r) { if (/^spec:/.test(r) && nz(r.slice(5)) === k) refs.push(r); });
        for (var i = 0; i < refs.length; i++) {
            var f = map[refs[i]];
            if (!f) continue;
            return { kind: 'rule', rule: { from: 'tpl', tpl: '{' + refs[i] + '}' }, byLabel: true, v: v,
                     why: T('칸 이름이 ' + f.label + ' 와 같음 — 지난 값 "' + v.slice(0, 30) + '" · 그 프로젝트 앱 값 "' + f.v.slice(0, 30) + '"', 'same field name as ' + f.label) };
        }
        return null;
    }
    function shortNumOnly(s) { return /^\d{1,3}$/.test(s); }

    // ── 문서 여러 건 → 칸마다 최종 제안 ───────────────────────────────────────
    function decide(label, perDoc) {
        var rules = perDoc.filter(function (x) { return x.kind === 'rule'; });
        var vals = perDoc.map(function (x) { return x.v; }).filter(Boolean);
        // 띄어쓰기·대소문자만 다른 값은 같은 값('해당 사항 없음' = '해당사항 없음', 실측 E.C.O)
        var keys = vals.map(nz);
        var distinct = vals.filter(function (v, i) { return keys.indexOf(keys[i]) === i; });
        if (rules.length && rules.length === perDoc.filter(function (x) { return x.kind !== 'empty'; }).length) {
            var js = rules.map(function (x) { return JSON.stringify(x.rule); });
            if (js.every(function (s) { return s === js[0]; })) return { kind: 'rule', byLabel: rules.some(function (x) { return x.byLabel; }), rule: rules[0].rule, why: rules[0].why + (rules.length > 1 ? T(' · 문서 ' + rules.length + '건 모두 같음', ' · all ' + rules.length + ' docs agree') : ''), sure: rules.length > 1 };
            return { kind: 'keep', why: T('문서마다 규칙이 달라 원본 유지', 'docs disagree — keep source') };
        }
        if (perDoc.some(function (x) { return x.kind === 'choice'; })) return { kind: 'keep', why: T('선택(체크) 칸 — 원본 유지, 미리보기에서 고르기', 'checkbox field — keep source') };
        if (perDoc.some(function (x) { return x.kind === 'date'; })) return { kind: 'rule', dateBlank: true, rule: { from: 'blank', why: T('이번 요청의 날짜 — 사람이 정할 칸', 'date for this request') }, why: T('지난 값 ' + distinct.join(' / ') + ' — 요청마다 다른 날짜', 'per-request date') };
        if (perDoc.some(function (x) { return x.kind === 'partial'; })) return { kind: 'keep', why: T('앱 값이 일부만 들어 있음 — 원본 유지, 미리보기에서 확인', 'partly app values — keep source') };
        if (distinct.length >= 2) return { kind: 'rule', rule: { from: 'blank', why: T('요청마다 다른 값 — 사람이 적을 칸', 'differs per request') }, why: T('지난 값이 문서마다 다름: ', 'differs: ') + distinct.slice(0, 2).map(function (s) { return '"' + s.slice(0, 20) + '"'; }).join(' / ') };
        if (distinct.length === 1 && perDoc.length >= 2) return { kind: 'keep', why: T('문서마다 같은 값 — 양식 고정값으로 보고 원본 유지', 'same in all docs — keep source') };
        return { kind: 'keep', why: distinct.length ? T('앱에 없는 값(문서 1건만 봄) — 원본 유지, 미리보기에서 확인', 'not in app (1 doc) — keep source') : T('빈 칸', 'empty') };
    }

    function isSys(label) {
        var k = nz(label).split('/')[0];
        // 숫자만 있는 칸 이름('1'·'2')은 문서 리더가 라벨을 잘못 읽은 자리다(실측 해외 출장 신청서) — 배우지 않는다
        return P.sysLabels.indexOf(k) >= 0 || /^\d+$/.test(nz(label));
    }
    function formKeyOf(d) { return window._apvFormKey ? window._apvFormKey(d.formName, d.title) : d.formName; }
    // '기안서' 는 봉투 — 제목 접두어로 열쇠를 만든다(카탈로그에 없어도)
    function learnKeyOf(d) {
        var k = formKeyOf(d);
        if (String(d.formName || '').trim() === '기안서' && k === '기안서') {
            var m = String(d.title || '').match(/^\s*\[([^\]]+)\]/);
            if (m) k = '기안서[' + m[1].trim() + ']';
        }
        return k;
    }

    // ── 저장소 ────────────────────────────────────────────────────────────────
    var _store = { v: 1, forms: {} };
    var _mode = 'project';   // 마지막으로 본 현황이 '내 기안' 이면 '다음 양식' 도 내 기안 목록 순서로
    async function load() {
        var d = null;
        try { if (window._storageMode && window._storageMode() === 'nas' && window.nasAppFile) d = await window.nasAppFile.get(P.rel, { json: true }); } catch (e) { d = null; }
        if (!d) { try { d = JSON.parse(localStorage.getItem(P.lsKey) || 'null'); } catch (e) { d = null; } }
        _store = (d && d.forms) ? d : { v: 1, forms: {} };
        apply();
        return _store;
    }
    async function saveForm(key, entry) {
        var cur = null, nas = window._storageMode && window._storageMode() === 'nas' && window.nasAppFile;
        try { if (nas) cur = await window.nasAppFile.get(P.rel, { json: true }); } catch (e) { cur = null; }   // 쓰기 직전 다시 읽어 남의 학습을 안 지운다
        if (!cur) { try { cur = JSON.parse(localStorage.getItem(P.lsKey) || 'null'); } catch (e) { cur = null; } }
        cur = (cur && cur.forms) ? cur : { v: 1, forms: {} };
        cur.forms[key] = entry;
        if (nas) await window.nasAppFile.put(P.rel, cur);
        localStorage.setItem(P.lsKey, JSON.stringify(cur));
        _store = cur; apply();
    }
    // 배운 규칙을 기안 작성 카탈로그에 얹는다 — 손으로 적은 규칙은 그대로(덮어쓰지 않는다)
    function apply() {
        var src = window.APPROVAL_FIELD_SOURCES = window.APPROVAL_FIELD_SOURCES || {};
        var types = window.APPROVAL_DOC_TYPES = window.APPROVAL_DOC_TYPES || [];
        Object.keys(_store.forms || {}).forEach(function (key) {
            var e = _store.forms[key] || {}, f = e.fields || {};
            var map = src[key] = src[key] || {};
            Object.keys(f).forEach(function (lab) {
                if (map[lab] && !map[lab]._learned) return;
                if (isSys(lab)) return;      // 예전에 저장된 숫자 칸 이름 규칙도 쓰지 않는다
                var r = {}; for (var k in f[lab]) r[k] = f[lab][k]; r._learned = true; map[lab] = r;
            });
            var m = key.match(/^(.+?)\[([^\]]+)\]$/), form = m ? m[1] : key, pre = m ? m[2] : '';
            var have = window._apvDocTypeByForm ? window._apvDocTypeByForm(form, pre ? '[' + pre + ']' : '') : null;
            // 이름이 **정확히** 같은 항목만 '이미 있음' — '시험 의뢰서' 가 '신뢰성 시험 의뢰서' 에 포함된다고 건너뛰면 말로 못 집는다(하네스가 잡음)
            if (have && nz(have.form) === nz(form) && (!pre || ((have.titlePrefix || [])[0] === pre))) return;
            if (types.some(function (x) { return x.learned && nz(x.form) === nz(form) && ((x.titlePrefix || [])[0] || '') === pre; })) return;
            var base = pre || form, kw = [base];
            var short = base.replace(/\s*(신청서|요청서|의뢰서|품의서|보고서|결과서|회의록)$/, '').trim();
            if (short.length >= 3 && short !== base) kw.push(short + ' 기안');
            var t = { form: form, kw: kw, needs: T('지난 문서에서 배운 규칙(📚)', 'learned rules'), sampled: (e.from || [])[0] || '', fields: Object.keys(e.labels || f), learned: true };
            if (pre) t.titlePrefix = [pre];
            types.push(t);
        });
    }
    window._apvLearnedStore = function () { return _store; };
    window._apvLearnLoad = load;

    // js/47 이 `from:'tpl'` 칸을 풀 때 부른다 — 하나라도 앱에 없으면 반쪽 값을 내지 않는다
    window._apvResolveTpl = function (rule, srcValue) {
        var map = factMap(), miss = [], labs = [];
        var out = String(rule.tpl || '').replace(/\{([^}]+)\}/g, function (m0, ref) {
            var mm = ref.match(/^models:([^|]+)\|([^|]*)(\|asc)?$/);
            if (mm) {
                var mv = (factList().models || {})[mm[1]];
                if (!mv || !mv.length) { miss.push(T('모델 카드 ' + mm[1], 'model ' + mm[1])); return ''; }
                labs.push(T('모델 카드 ' + mv.length + '개 > ', 'models > ') + mm[1]);
                if (mm[3]) mv = mv.slice().sort(function (a, b) { return String(a).localeCompare(String(b), undefined, { numeric: true }); });
                return mv.join(mm[2]);
            }
            var f = map[ref];
            if (!f) { miss.push(ref.replace(/^\w+:/, '')); return ''; }
            labs.push(f.label); return f.v;
        });
        if (miss.length) return { value: '', from: T('📚 학습 규칙 — 앱에 ', '📚 learned — missing ') + miss.join('·') + T(' 없음', ''), kind: 'miss' };
        return { value: out, from: '📚 ' + labs.join(' + '), kind: 'app' };
    };

    // ── 학습 실행 ─────────────────────────────────────────────────────────────
    async function ensureLogin(say) {
        if (!window._gwEnsureLogin) return true;
        var g = await window._gwEnsureLogin(say);
        return !!(g && g.ok);
    }
    // 이 프로젝트의 결재 문서 — 검색어 후보(메일키워드·모델명…)를 **모두** 써서 합친다.
    //  [2026-12-09 실측] 첫 검색어("STELLAR32")로만 찾으니 5건 — "STELLAR" 로는 42건이었다(제목에 쓰는 말이 문서마다 다르다)
    var _pdCache = null;
    async function projectDocs() {
        var kws = window._apvProjectKeywords ? window._apvProjectKeywords() : [];
        var sig = (window.currentDriveFileId || '') + '|' + kws.join(',');
        if (_pdCache && _pdCache.sig === sig && Date.now() - _pdCache.at < 10 * 60000) return _pdCache.r;
        var seen = {}, docs = [], used = [];
        for (var i = 0; i < kws.length && i < P.maxKeywords; i++) {
            try {
                var res = await fetch(BACKEND + '/gw/approval/doclist?box=all&duration=all&searchtype=title&limit=80&keyword=' + encodeURIComponent(kws[i]));
                var d = await res.json(), n = 0;
                ((d && d.docs) || []).forEach(function (x) { if (!seen[x.id]) { seen[x.id] = 1; docs.push(x); n++; } });
                if (n) used.push(kws[i] + ' ' + n);
            } catch (e) { /* 다음 검색어 */ }
        }
        var r = { keyword: used.join(', '), docs: docs };
        _pdCache = { sig: sig, at: Date.now(), r: r };
        return r;
    }
    function groupByForm(docs) {
        var g = {};
        (docs || []).forEach(function (d) { var k = learnKeyOf(d); (g[k] = g[k] || []).push(d); });
        Object.keys(g).forEach(function (k) { g[k].sort(function (a, b) { return String(b.draftedAt || '').localeCompare(String(a.draftedAt || '')); }); });
        return g;
    }
    // 👤 [2026-12-09 사용자 요청 "내 이름으로 작성된 기안부터 훑어줘"] 내 기안함(box=draft)을 양식별로 — 문서마다 어느 프로젝트 것인지
    //    제목을 프로젝트 색인의 낱말(모델·파일 이름·고객사 조각·메일 키워드, 4자 이상)과 맞대 정한다. 여러 프로젝트에 흔한 낱말은 뺀다.
    var _myCache = null, _idxTok = null, _fileCache = {};
    async function myDrafts() {
        if (_myCache && Date.now() - _myCache.at < 10 * 60000) return _myCache.docs;
        var res = await fetch(BACKEND + '/gw/approval/doclist?box=draft&duration=all&limit=' + P.myLimit);
        var d = await res.json();
        if (!d || d.ok === false) throw new Error((d && d.message) || T('내 기안함을 읽지 못했습니다', 'could not read my drafts'));
        _myCache = { at: Date.now(), docs: d.docs || [], total: d.total || 0 };
        return _myCache.docs;
    }
    async function indexTokens() {
        if (_idxTok) return _idxTok;
        var idx = [];
        try { idx = window._msLoadProjectIndex ? (await window._msLoadProjectIndex()) || [] : []; } catch (e) { idx = []; }
        var list = idx.map(function (e) {
            var raw = [e.model, String(e.file_name || '').replace(/\.json$/i, '')].concat(String(e.customer || '').split('>'));
            String(e.file_name || '').replace(/\.json$/i, '').split(/[_\s]+/).forEach(function (x) { raw.push(x); });
            var kw = e.keywords; if (typeof kw === 'string') { try { kw = JSON.parse(kw.replace(/'/g, '"')); } catch (er) { kw = kw.split(','); } }
            (kw || []).forEach(function (x) { raw.push(x); });
            var toks = {};
            raw.forEach(function (x) { x = nz(x); if (x.length >= 4 && /[a-z가-힣]/.test(x) && x.length <= 40) toks[x] = 1; });
            return { e: e, toks: Object.keys(toks) };
        });
        var freq = {};
        list.forEach(function (it) { it.toks.forEach(function (k) { freq[k] = (freq[k] || 0) + 1; }); });
        var lim = Math.max(2, Math.ceil(list.length * 0.15));
        list.forEach(function (it) { it.toks = it.toks.filter(function (k) { return freq[k] <= lim; }); });
        _idxTok = list;
        return list;
    }
    function projectOf(doc, list) {
        var title = nz(doc.title), best = null, bestS = 0, tie = false;
        list.forEach(function (it) {
            var s = 0; it.toks.forEach(function (k) { if (title.indexOf(k) >= 0) s += k.length; });
            if (s > bestS) { bestS = s; best = it.e; tie = false; } else if (s && s === bestS && best && best.file_name !== it.e.file_name) tie = true;
        });
        return (best && !tie) ? best : null;
    }
    async function ctxOf(entry) {
        if (!entry) return null;
        if (window.currentDriveFileId && entry.drive_file_id === window.currentDriveFileId) return { open: true, label: (window.projectMeta || {}).프로젝트명 || entry.file_name };
        var rel = (entry.team ? entry.team + '/' : '') + entry.file_name;
        if (_fileCache[rel] !== undefined) return _fileCache[rel];
        var d = null;
        try { d = window.nasAppFile ? await window.nasAppFile.get(rel, { json: true }) : null; } catch (e) { d = null; }
        var c = d ? { open: false, pm: d.projectMeta || {}, td: d.tabData || {}, label: (d.projectMeta || {}).프로젝트명 || entry.file_name } : null;
        if (c) { var u = (c.td.projectModels || [])[0]; c.unit = (u && u.unitId) || ''; }
        _fileCache[rel] = c;
        return c;
    }
    window.apvLearnMine = async function (say) {
        if (!(await ensureLogin(say))) return { ok: false, message: T('그룹웨어 로그인이 필요합니다.', 'Groupware login required.') };
        (say || function () {})(T('내 기안함을 읽는 중…', 'Reading my drafts…'));
        var docs = await myDrafts(), list = await indexTokens();
        var g = groupByForm(docs);
        var rows = Object.keys(g).map(function (k) {
            var s = stateOf(k), pc = {};
            g[k].forEach(function (d) { var e = projectOf(d, list); var nm = e ? String(e.customer || e.model || e.file_name) : T('(프로젝트 모름)', '(unknown)'); pc[nm] = (pc[nm] || 0) + 1; });
            var projs = Object.keys(pc).sort(function (a, b) { return pc[b] - pc[a]; });
            return { key: k, n: g[k].length, latest: g[k][0], hand: s.hand, learned: s.learned, pc: pc, projects: projs.slice(0, 2).map(function (x) { return x + ' ' + pc[x]; }).join(', ') + (projs.length > 2 ? T(' 외 ' + (projs.length - 2), ' +' + (projs.length - 2)) : '') };
        });
        rows.sort(function (a, b) { return b.n - a.n; });
        try { saveSurvey(rows, docs.length, (_myCache || {}).total || docs.length); } catch (e) { /* 저장은 덤 */ }
        return { ok: true, mine: true, rows: rows, total: docs.length, all: (_myCache || {}).total || docs.length };
    };

    // 💾 [2026-12-14 사용자 요청 "결재 문서를 훑어 어떤 문서들이 있는지 리스트 저장 및 응답 참고용"] 훑은 결과를 저장하고 AI 문답이 참고한다.
    //    이 PC(localStorage) + NAS App_Config/ApprovalSurvey/<계정>.json(쓰는 사람 한 명). 양식마다 건수·프로젝트별 건수·최근 문서번호·제목만(본문 없음).
    var SURVEY_KEY = 'gantt_apv_survey_v1';
    function saveSurvey(rows, total, all) {
        var sv = { at: new Date().toISOString(), user: String(window.currentUserName || ''), total: total, all: all,
                   forms: rows.map(function (r) { return { form: r.key, n: r.n, projects: r.pc || {}, latest: { docNum: (r.latest || {}).docNum || '', title: String((r.latest || {}).title || '').slice(0, 120), draftedAt: String((r.latest || {}).draftedAt || '').slice(0, 10) } }; }) };
        try { localStorage.setItem(SURVEY_KEY, JSON.stringify(sv)); } catch (e) { /* 공간 부족 */ }
        var key = window._appUserKey || window._nasAccount || '';
        if (key && window.nasAppFile && window.nasAppFile.put) { try { window.nasAppFile.put('App_Config/ApprovalSurvey/' + key + '.json', JSON.stringify(sv)); } catch (e) { /* 이 탭에선 못 쓸 수 있다 */ } }
        return sv;
    }
    window._apvSurveyLoad = function () { try { return JSON.parse(localStorage.getItem(SURVEY_KEY) || 'null'); } catch (e) { return null; } };
    // AI 프롬프트용 짧은 글 — 양식마다 "건수 · 주로 쓴 프로젝트 · 최근 문서번호"
    window._apvSurveyText = function (maxForms) {
        var sv = window._apvSurveyLoad();
        if (!sv || !sv.forms || !sv.forms.length) return '';
        var L = ['[내 결재 문서 목록 — ' + String(sv.at).slice(0, 10) + ' 훑음, 내 기안 최근 ' + sv.total + '건(전체 ' + sv.all + '건) 양식별. 기안 작성·양식 고르기·"어떤 결재 문서가 있나" 질문의 참고. 이 목록에 없는 양식·번호를 지어내지 마라]'];
        sv.forms.slice(0, maxForms || 25).forEach(function (f) {
            var pj = Object.keys(f.projects || {}).sort(function (a, b) { return f.projects[b] - f.projects[a]; }).slice(0, 3).map(function (k) { return k + ' ' + f.projects[k]; }).join(', ');
            L.push('- ' + f.form + ' ' + f.n + '건' + (pj ? ' (' + pj + ')' : '') + (f.latest && f.latest.docNum ? ' · 최근 ' + f.latest.docNum + ' "' + f.latest.title.slice(0, 50) + '"' : ''));
        });
        return L.join('\n');
    };

    var _noFields = {};   // 이번 세션에 읽어 보니 칸이 없던 양식 — '다음 양식' 에서 건너뛴다
    function pickable(r, cur) { return r.key !== cur && r.key !== '기안서' && !_noFields[r.key] && r.hand + r.learned === 0 && !(_store.forms || {})[r.key]; }
    // 칸 있는 양식이 나올 때까지(최대 3개) — 칸 없는 양식은 그 사실만 모아 알린다
    async function learnNext(st, cur, say) {
        var skipped = [];
        for (var n = 0; n < 3; n++) {
            var nx = st.rows.find(function (r) { return pickable(r, cur); });
            if (!nx) break;
            var res = await window.apvLearnForm(nx.key, say);
            if (res.ok) { res.skipped = skipped; return res; }
            if (res.empty) { skipped.push(nx.key); continue; }
            res.skipped = skipped; return res;
        }
        return { ok: false, skipped: skipped, message: T('배울 칸이 있는 양식이 더 없습니다(규칙 없는 양식은 칸 없는 자유 서식뿐).', 'No more forms with fields.') };
    }
    function skippedNote(res) { return (res && res.skipped && res.skipped.length) ? T('ℹ️ 칸이 없는 자유 서식이라 건너뜀: ', 'ℹ️ Skipped (no fields): ') + res.skipped.join(', ') + '\n\n' : ''; }
    function stateOf(key) {
        var map = (window.APPROVAL_FIELD_SOURCES || {})[key] || {};
        var hand = 0, learned = 0;
        Object.keys(map).forEach(function (l) { if (map[l] && map[l]._learned) learned++; else hand++; });
        return { hand: hand, learned: learned, at: ((_store.forms || {})[key] || {}).at || '' };
    }

    window.apvLearnStatus = async function (say) {
        if (!(await ensureLogin(say))) return { ok: false, message: T('그룹웨어 로그인이 필요합니다.', 'Groupware login required.') };
        if (window.collectTabData) { try { window.collectTabData(); } catch (e) { /* 있는 값으로 */ } }
        var pd = await projectDocs(), g = groupByForm(pd.docs);
        var rows = Object.keys(g).map(function (k) { var s = stateOf(k); return { key: k, n: g[k].length, latest: g[k][0], hand: s.hand, learned: s.learned }; });
        rows.sort(function (a, b) { return (a.hand + a.learned > 0) - (b.hand + b.learned > 0) || b.n - a.n; });
        return { ok: true, keyword: pd.keyword, rows: rows, total: (pd.docs || []).length };
    };

    window.apvLearnForm = async function (key, say) {
        say = say || function () {};
        if (!(await ensureLogin(say))) return { ok: false, message: T('그룹웨어 로그인이 필요합니다.', 'Groupware login required.') };
        if (window.collectTabData) { try { window.collectTabData(); } catch (e) { /* 있는 값으로 */ } }
        var pd = await projectDocs(), g = groupByForm(pd.docs);
        var mineG = {}, list = [];
        try { mineG = groupByForm(await myDrafts()); list = await indexTokens(); } catch (e) { mineG = {}; }
        var keyOf = function (gg) { return Object.keys(gg).find(function (k) { return nz(k) === nz(key); }) || Object.keys(gg).find(function (k) { return nz(k).indexOf(nz(key)) >= 0; }); };
        if (!g[key] && !mineG[key]) { var alt = keyOf(g) || keyOf(mineG); if (alt) key = alt; }
        // 열린 프로젝트 문서 먼저, 그다음 내 기안(프로젝트를 알아낸 것만) — 각 문서는 **그 문서의 프로젝트** 정보와 맞댄다
        var cand = [], seenId = {};
        (g[key] || []).forEach(function (d) { if (!seenId[d.id]) { seenId[d.id] = 1; cand.push({ d: d, entry: null, open: true }); } });
        (mineG[key] || []).forEach(function (d) { if (seenId[d.id]) return; var e = projectOf(d, list); if (e) { seenId[d.id] = 1; cand.push({ d: d, entry: e }); } });
        var docs = cand.map(function (c) { return c.d; });
        if (!docs || !docs.length) return { ok: false, message: T('"' + key + '" 문서를 이 프로젝트와 내 기안함(최근 ' + P.myLimit + '건, 프로젝트를 알아낸 것)에서 찾지 못했습니다 — 그 양식을 쓴 프로젝트를 열고 학습해 주세요.', 'No documents of this form found.') };
        var reads = [], tried = 0;
        for (var i = 0; i < cand.length && reads.length < P.maxDocs && tried < P.maxDocs + 3; i++) {
            var d = cand[i].d, cx = cand[i].open ? { open: true, label: (window.projectMeta || {}).프로젝트명 || '' } : await ctxOf(cand[i].entry);
            if (!cx) continue;
            tried++;
            say('📜 ' + (d.docNum || ('id:' + d.id)) + T(' 읽는 중… (' + (reads.length + 1) + '/' + Math.min(P.maxDocs, docs.length) + ')', ' reading…'));
            try {
                var r = await fetch(BACKEND + '/gw/approval/read?' + (d.docNum ? 'docNum=' + encodeURIComponent(d.docNum) : 'docId=' + encodeURIComponent(d.id)));
                var j = await r.json();
                if (!j || !j.ok) continue;
                var f = {}; Object.keys(j.bodyFields || {}).forEach(function (k) { f[k] = j.bodyFields[k]; }); Object.keys(j.fields || {}).forEach(function (k) { f[k] = j.fields[k]; });
                reads.push({ doc: d, fields: f, draftIso: String(d.draftedAt || '').slice(0, 10), facts: cx.open ? factList() : factList(cx), proj: cx.label });
            } catch (e) { /* 다음 문서 */ }
        }
        if (!reads.length) return { ok: false, message: T('문서를 읽지 못했습니다(그룹웨어 응답 없음).', 'Could not read documents.') };
        var labels = [];
        reads.forEach(function (rd) { Object.keys(rd.fields).forEach(function (l) { if (!isSys(l) && labels.indexOf(l) < 0) labels.push(l); }); });
        if (!labels.length) {
            _noFields[key] = 1;
            return { ok: false, empty: true, key: key, message: T('"' + key + '" 은 칸이 없는 양식입니다(본문이 자유 서식) — 배울 칸이 없습니다. 기안 작성 때는 지난 문서 본문을 그대로 틀로 가져오니 미리보기에서 고쳐 주세요.', 'This form has no fields (free-form body).') };
        }
        var cat = (window.APPROVAL_FIELD_SOURCES || {})[key] || {};
        var items = labels.map(function (l) {
            var per = reads.map(function (rd) { return l in rd.fields ? learnValue(l, rd.fields[l], rd.facts, rd.draftIso) : { kind: 'empty' }; });
            var vals = reads.map(function (rd) { return String(rd.fields[l] == null ? '' : rd.fields[l]); });
            var hand = cat[l] && !cat[l]._learned ? cat[l] : null;
            var dcs = hand ? { kind: 'hand', why: T('손으로 적은 규칙이 있음(그대로 씀)', 'hand-written rule exists') } : decide(l, per);
            return { label: l, vals: vals, d: dcs };
        });
        var projs = reads.map(function (r) { return r.proj; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
        return { ok: true, key: key, docs: reads.map(function (r) { return r.doc; }), items: items, project: projs.join(', '), projects: projs };
    };

    // ── 미리보기·승인 창 ───────────────────────────────────────────────────────
    function ruleText(r) {
        if (!r) return '';
        if (r.from === 'tpl') return '📚 ' + r.tpl.replace(/\{([^}]+)\}/g, function (m0, ref) { return '⟨' + ref.replace(/^models:([^|]+)\|.*$/, T('모든 모델 ', 'all ') + '$1').replace(/^(\w+):/, '') + '⟩'; });
        if (r.from === 'today') return T('📅 오늘 날짜', 'today');
        if (r.from === 'user') return T('👤 지금 사용자', 'current user');
        if (r.from === 'blank') return T('⬜ 비움', 'blank');
        return r.from;
    }
    window._apvLearnOpen = function (res) {
        window._apvLearnCur = res;
        var ov = document.getElementById('apvlearn-overlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'apvlearn-overlay';
            ov.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9450; pointer-events:none;';
            ov.innerHTML = '<div id="apvlearn-box" style="pointer-events:all; position:fixed; left:50%; top:7%; transform:translateX(-50%); width:min(1100px,95vw); max-height:84vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 28px rgba(0,0,0,.18); overflow:hidden;">'
                + '<div id="apvlearn-drag" style="flex-shrink:0; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:13px 18px; cursor:grab; user-select:none; font-weight:bold; font-size:13px;"><span id="apvlearn-title"></span>'
                + '<button onclick="window._apvLearnClose()" title="' + T('닫기', 'Close') + '" style="width:28px; height:28px; font-size:16px; border:none; background:transparent; cursor:pointer;">✕</button></div>'
                + '<div id="apvlearn-body" style="flex:1; min-height:0; overflow:auto; padding:12px 18px;"></div>'
                + '<div id="apvlearn-foot" style="flex-shrink:0; display:flex; flex-wrap:wrap; gap:8px; justify-content:flex-end; align-items:center; padding:10px 18px; border-top:1px solid var(--ui-cell-line,#dde3ea);"></div></div>';
            document.body.appendChild(ov);
            if (window._makeDraggable) window._makeDraggable('apvlearn-box', 'apvlearn-drag');
            if (window._bindClickToFront) window._bindClickToFront('apvlearn-overlay');
        }
        ov.style.display = 'flex';
        if (window.bringModalToFront) window.bringModalToFront('apvlearn-overlay');
        document.getElementById('apvlearn-title').textContent = '📚 ' + T('양식 학습 — ', 'Learn form — ') + res.key;
        var docs = res.docs.map(function (d) { return esc(d.docNum || ('id:' + d.id)); }).join(', ');
        var h = '<div style="font-size:12px; color:#555; margin-bottom:8px;">' + T('지난 문서 ' + docs + ' (프로젝트: ' + esc(res.project) + ') 를 읽고 칸마다 <b>그 문서의 프로젝트</b> 앱 정보와 맞댔습니다(AI 0회). 체크한 규칙만 팀 공용으로 저장되고, 손으로 적은 규칙은 그대로 둡니다. 저장해도 그룹웨어엔 아무것도 쓰지 않습니다.', 'Read past documents and matched each field against app data. Only checked rules are saved.') + '</div>';
        h += '<table class="concept-table" style="width:100%; table-layout:fixed;"><thead><tr><th style="width:36px;">' + T('적용', 'Use') + '</th><th style="width:20%;">' + T('칸', 'Field') + '</th><th style="width:26%;">' + T('지난 문서 값', 'Past value') + '</th><th style="width:24%;">' + T('제안', 'Proposal') + '</th><th>' + T('근거', 'Why') + '</th></tr></thead><tbody>';
        res.items.forEach(function (it, i) {
            var d = it.d, can = d.kind === 'rule';
            var prop = d.kind === 'rule' ? ruleText(d.rule) : d.kind === 'hand' ? T('✋ 손 규칙', 'hand rule') : T('↺ 원본 유지', 'keep source');
            var vals = it.vals.filter(Boolean).map(function (v) { return esc(v.length > 60 ? v.slice(0, 60) + '…' : v); }).join('<br><span style="color:#aaa">─</span><br>');
            h += '<tr><td style="text-align:center;">' + (can ? '<input type="checkbox" data-apvl="' + i + '"' + (d.rule.from === 'tpl' || d.rule.from === 'today' || d.rule.from === 'user' ? ' checked' : '') + ' style="display:block; margin:0 auto; width:14px; height:14px;">' : '') + '</td>'
                + '<td style="word-break:break-all;">' + esc(it.label) + '</td><td style="font-size:11.5px; color:#555; word-break:break-all;">' + (vals || '<span style="color:#aaa">' + T('(빈 칸)', '(empty)') + '</span>') + '</td>'
                + '<td style="word-break:break-all; ' + (can ? 'color:var(--ui-accent,#00707d); font-weight:600;' : 'color:#888;') + '">' + esc(prop) + '</td>'
                + '<td style="font-size:11.5px; color:#666; word-break:break-all;">' + esc(d.why || '') + '</td></tr>';
        });
        h += '</tbody></table>';
        document.getElementById('apvlearn-body').innerHTML = h;
        var nRule = res.items.filter(function (x) { return x.d.kind === 'rule'; }).length;
        document.getElementById('apvlearn-foot').innerHTML = '<span id="apvlearn-msg" style="margin-right:auto; font-size:12px; color:#666;">' + T('제안 규칙 ' + nRule + '칸 · 원본 유지 ' + (res.items.length - nRule) + '칸', nRule + ' proposals') + '</span>'
            + '<button class="concept-add-row-btn" onclick="window._apvLearnSave()">' + T('✅ 체크한 규칙 저장', '✅ Save checked') + '</button>'
            + '<button class="concept-add-row-btn" onclick="window._apvLearnCompose()">' + T('📝 이 양식으로 기안 미리보기', '📝 Preview a draft') + '</button>'
            + '<button class="concept-add-row-btn" onclick="window._apvLearnNext()">' + T('⏭ 다음 양식 학습', '⏭ Next form') + '</button>';
    };
    window._apvLearnClose = function () { var o = document.getElementById('apvlearn-overlay'); if (o) o.style.display = 'none'; };
    window._apvLearnSave = async function () {
        var res = window._apvLearnCur; if (!res) return;
        var fields = {}, labels = {};
        res.items.forEach(function (it, i) {
            labels[it.label] = it.d.kind;
            var cb = document.querySelector('#apvlearn-body input[data-apvl="' + i + '"]');
            if (cb && cb.checked && it.d.rule) fields[it.label] = it.d.rule;
        });
        var msg = document.getElementById('apvlearn-msg');
        try {
            await saveForm(res.key, { fields: fields, labels: labels, from: res.docs.map(function (d) { return d.docNum || ('id:' + d.id); }), project: res.project, by: window._appUserKey || window.currentUserName || '', at: new Date().toISOString() });
            if (msg) msg.textContent = '✅ ' + T('저장했습니다 — 규칙 ' + Object.keys(fields).length + '칸. 이제 "' + res.key + ' 기안 작성해줘" 로 쓸 수 있습니다.', 'Saved.');
            if (window.showToast) window.showToast('📚 ' + res.key + T(' 규칙 ' + Object.keys(fields).length + '칸 저장', ' saved'), 'success');
        } catch (e) {
            if (msg) msg.textContent = '⚠️ ' + T('저장 실패: ', 'Save failed: ') + (e && e.message || e);
            if (window._issueLog) { try { window._issueLog('apv-learn-save', { key: res.key, err: String(e && e.message || e) }); } catch (e2) { /* 기록 실패 무시 */ } }
        }
    };
    window._apvLearnCompose = async function () {
        var res = window._apvLearnCur; if (!res || !res.docs.length) return;
        var d = res.docs[0];
        if (window.apvComposeFrom) window.apvComposeFrom(d.docNum, d.docNum ? {} : { docId: d.id });
    };
    window._apvLearnNext = async function () {
        var msg = document.getElementById('apvlearn-msg');
        var say = function (m) { if (msg) msg.textContent = m; };
        var st = _mode === 'mine' ? await window.apvLearnMine(say) : await window.apvLearnStatus(say);
        if (!st.ok) { say('⚠️ ' + st.message); return; }
        var cur = window._apvLearnCur && window._apvLearnCur.key;
        var res = await learnNext(st, cur, say);
        if (res.ok) window._apvLearnOpen(res); else say('⚠️ ' + skippedNote(res) + res.message);
    };

    // ── 기안 작성은 이 프로젝트의 그 양식 문서를 먼저 틀로 ─────────────────────────
    function wrapCompose() {
        var orig = window.apvComposeByForm;
        if (!orig || orig._learnWrapped) return;
        window.apvComposeByForm = async function (form, opts) {
            opts = opts || {};
            try {
                var type = window._apvDocTypeByForm ? window._apvDocTypeByForm(form) : null;
                var name = (type && window._apvTypeKey) ? window._apvTypeKey(type) : String(form || '').trim();
                if (name && name !== '기안서' && (await ensureLogin(opts.onStep))) {
                    var pd = await projectDocs(), g = groupByForm(pd.docs), docs = g[name];
                    var d = docs && docs[0];
                    if (d && d.docNum && window.apvComposeFrom) {
                        var bf9 = window._apvPending; await window.apvComposeFrom(d.docNum, { material: String(opts.material || '') });
                        if (!window._apvPending || window._apvPending === bf9) return { ok: false, form: name, message: '틀로 쓸 문서(' + d.docNum + ')를 읽지 못해 기안 창을 열지 못했습니다. 그룹웨어 로그인 상태를 확인한 뒤 다시 말해 주세요.' };
                        return { ok: true, form: name, docNum: d.docNum, subject: d.title, mapped: !!(window.APPROVAL_FIELD_SOURCES || {})[name], fromProject: true };
                    }
                }
            } catch (e) { /* 옛 경로로 */ }
            return orig.apply(this, arguments);
        };
        window.apvComposeByForm._learnWrapped = true;
    }

    // ── AI 문답 입구 ──────────────────────────────────────────────────────────
    function statusText(st) {
        if (st.mine) {
            var M = ['📚 **' + T('내 기안 양식', 'My drafts by form') + '** — ' + String(window.currentUserName || '') + T(' 님 기안 최근 ' + st.total + '건(전체 ' + st.all + '건)', ': ' + st.total + ' recent'), '',
                     '| ' + T('양식', 'Form') + ' | ' + T('내 문서', 'Docs') + ' | ' + T('주로 쓴 프로젝트', 'Projects') + ' | ' + T('규칙', 'Rules') + ' |', '|---|---|---|---|'];
            st.rows.forEach(function (r) {
                var rule = r.key === '기안서' ? T('✉️ 봉투(종류 모름)', 'envelope') : r.hand ? T('✋ 손 규칙 ' + r.hand + '칸', 'hand ' + r.hand) + (r.learned ? ' · 📚 ' + r.learned : '') : r.learned ? '📚 ' + T('학습 ' + r.learned + '칸', 'learned ' + r.learned) : T('⬜ 없음', 'none');
                M.push('| ' + String(r.key).replace(/\|/g, '／') + ' | ' + r.n + ' | ' + String(r.projects || '').replace(/\|/g, '／') + ' | ' + rule + ' |');
            });
            var n0 = st.rows.filter(function (r) { return pickable(r, ''); });
            M.push('', n0.length ? T('💡 "다음 양식 학습해줘" 로 많이 쓴 양식부터 하나씩 배웁니다(문서마다 그 프로젝트 정보와 맞댐, 읽기만). 첫 차례: ' + n0[0].key, 'Ask "learn next form".')
                                 : T('✅ 내가 쓴 양식은 모두 규칙이 있습니다.', 'All your forms have rules.'));
            return M.join('\n');
        }
        var L = ['📚 **' + T('전자결재 양식 학습 현황', 'Approval form learning') + '** — ' + String((window.projectMeta || {}).프로젝트명 || '') + T(' 결재 문서 ' + st.total + '건 (검색어별 ' + st.keyword + ')', ' ' + st.total + ' docs'), '',
                 '| ' + T('양식', 'Form') + ' | ' + T('문서', 'Docs') + ' | ' + T('최근', 'Latest') + ' | ' + T('규칙', 'Rules') + ' |', '|---|---|---|---|'];
        st.rows.forEach(function (r) {
            var rule = r.key === '기안서' ? T('✉️ 봉투 — 제목 [접두어] 가 없어 종류를 모름', 'envelope') : r.hand ? T('✋ 손 규칙 ' + r.hand + '칸', 'hand ' + r.hand) + (r.learned ? ' · 📚 ' + r.learned : '') : r.learned ? '📚 ' + T('학습 ' + r.learned + '칸', 'learned ' + r.learned) : T('⬜ 없음', 'none');
            L.push('| ' + String(r.key).replace(/\|/g, '／') + ' | ' + r.n + ' | ' + (r.latest.docNum || '-') + ' | ' + rule + ' |');
        });
        var none = st.rows.filter(function (r) { return r.key !== '기안서' && r.hand + r.learned === 0; });
        L.push('', none.length ? T('💡 "' + none[0].key + ' 학습해줘" 로 지난 문서에서 규칙을 배웁니다(읽기만, AI 0회). "다음 양식 학습해줘" 로 하나씩 이어 갈 수 있습니다.', 'Ask "learn ' + none[0].key + '".')
                                : T('✅ 모든 양식에 규칙이 있습니다 — "<양식> 기안 작성해줘" 로 미리보기를 엽니다.', 'All forms have rules.'));
        return L.join('\n');
    }
    function learnText(res) {
        var n = res.items.filter(function (x) { return x.d.kind === 'rule'; });
        var L = ['📚 **' + String(res.key) + '** ' + T('— 지난 문서 ', '— past docs ') + res.docs.map(function (d) { return d.docNum; }).join(', ') + T('에서 칸 ' + res.items.length + '개를 맞댔습니다', ': ' + res.items.length + ' fields'), '',
                 '| ' + T('칸', 'Field') + ' | ' + T('제안', 'Proposal') + ' | ' + T('근거', 'Why') + ' |', '|---|---|---|'];
        res.items.forEach(function (it) {
            var p = it.d.kind === 'rule' ? ruleText(it.d.rule) : it.d.kind === 'hand' ? T('✋ 손 규칙', 'hand') : T('↺ 원본 유지', 'keep');
            L.push('| ' + String(it.label).replace(/\|/g, '／') + ' | ' + p.replace(/\|/g, '／') + ' | ' + String(it.d.why || '').replace(/\|/g, '／').slice(0, 80) + ' |');
        });
        L.push('', T('👉 열린 **양식 학습** 창에서 규칙을 확인하고 [✅ 체크한 규칙 저장]을 눌러야 적용됩니다(앱 정보 규칙 ' + n.length + '칸). 그룹웨어엔 아무것도 쓰지 않았습니다.', '👉 Approve in the window to apply.'));
        return L.join('\n');
    }
    function findFormInQ(q, keys) {
        var nq = nz(q), best = '';
        keys.forEach(function (k) {
            var cands = [k], m = k.match(/\[([^\]]+)\]$/); if (m) cands.push(m[1]);
            cands.forEach(function (c) { var s = nz(c); if (s.length >= 3 && nq.indexOf(s) >= 0 && s.length > nz(best).length) best = k; });
        });
        if (!best && window._apvDocTypeHit) { var t = window._apvDocTypeHit(q); if (t && window._apvTypeKey) best = window._apvTypeKey(t); }
        return best;
    }
    function wrapQa() {
        var orig = window.sendGanttQaMessage;
        if (!orig || orig._apvLearnWrapped) return;
        window.sendGanttQaMessage = async function () {
            var input = document.getElementById('gantt-qa-input');
            var q0 = input ? input.value.trim() : '', q = q0.replace(/\s*\((보내는|받는)\s*사람은[^)]*\)\s*$/, '');   // 메일 부탁 뒤에 붙인 내 이름을 '내 문서' 로 읽어 회의록 메일이 기안 양식 표로 샜다(2026-12-28 실측)
            if (/메일/.test(q) && /(써|작성|보내|만들)/.test(q) && !/기안|상신/.test(q)) return orig.apply(this, arguments);
            var me = String(window.currentUserName || '').trim();
            var isMine = P.qaScope.test(q) && (P.qaMine.test(q) || (me.length >= 2 && q.indexOf(me) >= 0)) && /훑|보여|목록|현황|학습|배워|정리|알려/.test(q);
            var isAll = P.qaAll.test(q);
            if (isAll) isMine = false;
            var isStatus = P.qaStatus.test(q), isNext = P.qaNext.test(q), isLearn = !isStatus && !isMine && !isAll && P.qaLearn.test(q) && P.qaScope.test(q);
            // 📝 [2026-12-09 실측] "인증추진 요청서 기안 작성해줘" — 카탈로그에 없는 양식이라 되묻기만 했다.
            //    이 프로젝트(없으면 내 기안함)에 그 양식 문서가 있으면 그걸 틀로 초안(표 + 문서 모양)을 연다. 손 카탈로그 양식은 옛 경로.
            var isCompose = !isStatus && !isMine && !isLearn && !isNext && q.length <= 80 && /기안|결재|신청서|요청서|의뢰서|품의서|보고서/.test(q)
                && /작성|써\s*줘|써줘|만들어|초안/.test(q) && !(window._qaIsReplyAsk && window._qaIsReplyAsk(q)) && !(window._apvDocTypeHit && window._apvDocTypeHit(q));
            if (isCompose) {
                var keyC = '', cand = null, where = '';
                try {
                    var stp = await window.apvLearnStatus();
                    if (stp.ok) { keyC = findFormInQ(q, stp.rows.map(function (r) { return r.key; })); if (keyC) { cand = (stp.rows.find(function (r) { return r.key === keyC; }) || {}).latest; where = T('이 프로젝트', 'this project'); } }
                    if (!keyC) {
                        var stm = await window.apvLearnMine();
                        if (stm.ok) { keyC = findFormInQ(q, stm.rows.map(function (r) { return r.key; })); if (keyC) { cand = (stm.rows.find(function (r) { return r.key === keyC; }) || {}).latest; where = T('내 기안함', 'my drafts'); } }
                    }
                } catch (e) { keyC = ''; }
                if (!keyC || !cand || keyC === '기안서') return orig.apply(this, arguments);
                var Hc = window._ganttQaHistory = window._ganttQaHistory || [];
                if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
                input.value = '';
                Hc.push({ role: 'user', text: q });
                var bf8 = window._apvPending; if (window.apvComposeFrom) await window.apvComposeFrom(cand.docNum || '', cand.docNum ? {} : { docId: cand.id });
                if (!window._apvPending || window._apvPending === bf8) { Hc.push({ role: 'ai', route: { cls: 'groupware', local: true }, text: '⚠️ 틀로 쓸 문서(' + (cand.docNum || cand.id) + ')를 읽지 못해 기안 창을 열지 못했습니다. 그룹웨어 로그인 상태를 확인한 뒤 다시 말해 주세요.' }); if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } } return; }
                var sc = stateOf(keyC);
                Hc.push({ role: 'ai', route: { cls: 'groupware', local: true }, text: '📝 **' + keyC + '** ' + T('초안을 열었습니다 — 틀: ', 'draft opened — template: ') + (cand.docNum || ('id:' + cand.id)) + ' (' + where + ', ' + String(cand.draftedAt || '').slice(0, 10) + ')\n\n'
                    + (sc.hand + sc.learned ? T('앱 값으로 채우는 규칙 ' + (sc.hand + sc.learned) + '칸, 나머지는 지난 문서 값 그대로입니다.', (sc.hand + sc.learned) + ' fields from app data.')
                                            : T('⚠️ 이 양식은 아직 규칙이 없어 **지난 문서 값 그대로**입니다 — "' + keyC + ' 학습해줘" 로 앱 정보 칸을 배워 두면 다음부터 채워집니다.', '⚠️ No rules yet — values are copied from the old document.'))
                    + '\n\n' + T('📄 **문서 모양** 창에서 바뀌는 칸(노랑)·사람이 적을 칸(점선)을 보고, 표 창에서 고친 뒤 **이대로 임시저장**은 직접 눌러 주세요(상신은 하지 않습니다).', 'Check the document view, then save the draft yourself.') });
                if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
                return;
            }
            if (!q || q.length > 80 || !(isStatus || isNext || isLearn || isMine || isAll)) return orig.apply(this, arguments);
            var H = window._ganttQaHistory = window._ganttQaHistory || [];
            var render = function () { if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } } };
            if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
            input.value = '';
            H.push({ role: 'user', text: q });
            var wait = { role: 'ai', text: '⏳ ' + T('결재 문서를 보는 중…', 'Reading approval documents…'), route: { cls: 'groupware', local: true } };
            H.push(wait); render();
            var say = function (m) { wait.text = '⏳ ' + m; render(); };
            var text;
            try {
                if (!window.currentDriveFileId && !(window.projectMeta || {}).프로젝트명) text = T('⚠️ 열린 프로젝트가 없습니다 — 학습은 그 프로젝트의 결재 문서를 그 프로젝트 정보와 맞대는 일이라 프로젝트를 먼저 열어 주세요.', '⚠️ Open a project first.');
                else {
                    if (isAll) { var ra = await window.apvLearnAll(say); text = allText(ra); throw { _done: true }; }
                    if (isMine) _mode = 'mine';
                    else if (isStatus) _mode = 'project';
                    var st = (_mode === 'mine' && !isLearn) ? await window.apvLearnMine(say) : await window.apvLearnStatus(say);
                    if (!st.ok) text = '⚠️ ' + st.message;
                    else if (isMine && !/학습|배워/.test(q)) text = statusText(st);
                    else if (isMine) { var r0 = await learnNext(st, '', say); text = r0.ok ? (window._apvLearnOpen(r0), skippedNote(r0) + learnText(r0)) : skippedNote(r0) + '⚠️ ' + r0.message; }
                    else if (isStatus) text = statusText(st);
                    else {
                        var key = isNext ? '' : findFormInQ(q, st.rows.map(function (r) { return r.key; }));
                        var named = !isNext && q.replace(P.genericWords, '').replace(/\s+/g, '').length >= 2;
                        if (!key && named) {
                            wait.text = T('⚠️ 이 프로젝트의 결재 문서에서 그 양식을 찾지 못했습니다 — 학습은 이 프로젝트 문서로만 합니다(남의 프로젝트 값은 맞댈 수 없음). 그 양식을 쓴 프로젝트를 열거나, 아래 양식 중에서 골라 주세요.', '⚠️ That form is not among the documents of this project.') + '\n\n' + statusText(st);
                            wait.route = { cls: 'groupware', local: true }; render(); if (input) input.focus(); return;
                        }
                        var res = key ? await window.apvLearnForm(key, say) : await learnNext(st, '', say);
                        if (!res.ok) text = skippedNote(res) + (res.empty ? 'ℹ️ ' : '⚠️ ') + res.message;
                        else { window._apvLearnOpen(res); text = skippedNote(res) + learnText(res); }
                    }
                }
            } catch (e) {
                if (e && e._done) { /* 모든 양식 학습 — text 가 이미 정해졌다 */ } else {
                text = '⚠️ ' + T('양식 학습 중 오류: ', 'Error: ') + (e && e.message || e);
                if (window._issueLog) { try { window._issueLog('apv-learn', { q: q, err: String(e && e.message || e) }); } catch (e2) { /* 무시 */ } }
                }
            }
            wait.text = text; wait.route = { cls: 'groupware', local: true };
            render(); if (input) input.focus();
        };
        Object.keys(orig).forEach(function (k) { if (!(k in window.sendGanttQaMessage)) window.sendGanttQaMessage[k] = orig[k]; });   // 앞 표시를 잃으면 뒤에 붙는 기능이 영영 기다린다
        window.sendGanttQaMessage._apvLearnWrapped = true;
    }

    // 🗂 [2026-12-09 사용자 위임 "이어서 모든 양식 전부 학습해줘 / 난 퇴근"] 규칙 없는 양식을 차례로 학습해 **안전한 규칙만** 저장한다.
    //    저장: 앱 값으로 채우는 틀(값이 문서와 같았던 것 · 칸 이름이 고객 사양과 같은 것)·오늘·작성자·날짜 비우기.
    //    저장 안 함(사람이 창에서 볼 것): 문서마다 값이 달라 비우자는 제안 · 별칭으로만 맞은 프로젝트 칸(과제코드 = 프로젝트코드 같은 것).
    //    저장한 양식에는 by: 'auto' 와 review(보류 제안)를 같이 적어 "<양식> 학습해줘" 로 다시 열어 고칠 수 있다.
    function safeRule(d) {
        if (!d || d.kind !== 'rule' || !d.rule) return false;
        if (d.dateBlank) return true;
        if (d.rule.from === 'today' || d.rule.from === 'user') return true;
        if (d.rule.from !== 'tpl') return false;
        return !d.byLabel || /^\{spec:[^}]+\}$/.test(d.rule.tpl);
    }
    window.apvLearnAll = async function (say) {
        say = say || function () {};
        var mine = await window.apvLearnMine(say), proj = await window.apvLearnStatus(say);
        var rows = [], seen = {};
        [mine, proj].forEach(function (st) { ((st && st.ok && st.rows) || []).forEach(function (r) { if (!seen[r.key]) { seen[r.key] = 1; rows.push(r); } }); });
        var todo = rows.filter(function (r) { return pickable(r, ''); }).slice(0, P.allMax);
        var done = [], skipped = [], failed = [];
        for (var i = 0; i < todo.length; i++) {
            var key = todo[i].key;
            say('📚 ' + (i + 1) + '/' + todo.length + ' ' + key + T(' 학습 중…', ' learning…'));
            var res;
            try { res = await window.apvLearnForm(key, function (m) { say('📚 ' + (i + 1) + '/' + todo.length + ' ' + key + ' — ' + m); }); } catch (e) { res = { ok: false, message: String(e && e.message || e) }; }
            if (!res.ok) { (res.empty ? skipped : failed).push({ key: key, why: res.message }); continue; }
            var fields = {}, review = {}, labels = {};
            res.items.forEach(function (it) {
                labels[it.label] = it.d.kind;
                if (it.d.kind !== 'rule') return;
                if (safeRule(it.d)) fields[it.label] = it.d.rule; else review[it.label] = it.d.rule;
            });
            try {
                await saveForm(res.key, { fields: fields, review: review, labels: labels, from: res.docs.map(function (d) { return d.docNum || ('id:' + d.id); }), project: res.project,
                                          by: 'auto(' + (window._appUserKey || window.currentUserName || '') + ' 위임)', at: new Date().toISOString() });
                done.push({ key: res.key, n: Object.keys(fields).length, r: Object.keys(review).length, docs: res.docs.length, projects: res.project });
            } catch (e) { failed.push({ key: res.key, why: T('저장 실패: ', 'save failed: ') + (e && e.message || e) }); }
        }
        return { ok: true, done: done, skipped: skipped, failed: failed, total: todo.length };
    };
    function allText(r) {
        var L = ['📚 **' + T('모든 양식 학습 결과', 'Learned all forms') + '** — ' + T('양식 ' + r.total + '개 중 저장 ' + r.done.length + ' · 칸 없음 ' + r.skipped.length + ' · 못 함 ' + r.failed.length, r.done.length + ' saved'), '',
                 '| ' + T('양식', 'Form') + ' | ' + T('저장한 규칙', 'Saved') + ' | ' + T('사람이 볼 제안', 'To review') + ' | ' + T('읽은 문서', 'Docs') + ' | ' + T('프로젝트', 'Projects') + ' |', '|---|---|---|---|---|'];
        r.done.forEach(function (d) { L.push('| ' + String(d.key).replace(/\|/g, '／') + ' | ' + d.n + T('칸', '') + ' | ' + d.r + T('칸', '') + ' | ' + d.docs + ' | ' + String(d.projects || '').replace(/\|/g, '／').slice(0, 60) + ' |'); });
        if (r.skipped.length) L.push('', T('ℹ️ 칸이 없는 자유 서식(배울 칸 없음): ', 'ℹ️ No fields: ') + r.skipped.map(function (x) { return x.key; }).join(', '));
        if (r.failed.length) L.push('', T('⚠️ 못 한 양식: ', '⚠️ Failed: ') + r.failed.map(function (x) { return x.key + '(' + String(x.why || '').slice(0, 60) + ')'; }).join(' · '));
        L.push('', T('저장한 것은 앱 값으로 채우는 칸·오늘 날짜·작성자·날짜 비우기뿐입니다. 문서마다 값이 달라 "비움" 을 제안한 칸과 별칭으로만 맞은 칸은 저장하지 않았습니다 — "<양식> 학습해줘" 로 창을 열어 보고 고를 수 있습니다. 그룹웨어엔 아무것도 쓰지 않았습니다.', 'Only safe rules were saved.'));
        return L.join('\n');
    }

    // 🛠 AI 문답 도구(js/40 QA_TOOLS 'gw_approval_learn') — 읽기만: 이 프로젝트 결재 양식마다 대신 쓸 수 있는 칸 수
    window._apvLearnTool = async function () {
        var st = await window.apvLearnStatus();
        if (!st.ok) return { ok: false, message: st.message };
        return { count: st.rows.length, summary: statusText(st),
                 rows: st.rows.map(function (r) { return { 양식: r.key, 문서수: r.n, 최근: r.latest.docNum || '', 손규칙칸: r.hand, 학습칸: r.learned }; }) };
    };

    // 🗣 [2026-12-28 실측] 기안 창을 말로 열 수는 있는데 "시료수는 3대로 넣어줘" 에 '이 도구로는 넣을 수 없다' 고 했다
    //    → 창이 열려 있으면 말한 칸에 값을 넣는다(AI 0회). 칸이 하나로 안 정해지면 되묻고, 임시저장·상신은 사람이 누른다.
    window.APV_VOICE = window.APV_VOICE || { verb: /(넣어|채워|채우|적어|써|추가해?|입력|바꿔|고쳐|수정|변경|비워|지워|체크해?|표시해?|(으로|로)\s*해)\S*\s*(줘|주세요|줄래|줘요)?\s*[.!]?$/, clear: /(비워|지워)\S*\s*(줘|주세요)?\s*[.!]?$/,
        add: /추가해?\S*\s*(줘|주세요)?\s*[.!]?$/, box: /[☐☑□■☒]/, rel: /(다음|이번|다다음|지난)\s*(주|달)|내일|모레|글피|오늘|[월화수목금토일]요일|\d+\s*(주|일|개월)\s*(간|동안|뒤|후)?$/,
        left: /(빈|비어|남은|남았|안\s*채운|못\s*채운|더\s*채울|뭐\s*(더\s*)?(넣|채우|적))/, read: /(읽어|보여|알려|뭐라고|어떻게)/ };
    var nzL = function (t) { return String(t || '').toLowerCase().replace(/[\s()\[\]·.,:*_\-\/]/g, ''); };
    /** 말 → { set:[{i,label,v,add}], ask:[{key,labels}], miss:[key], odd:[label](일부만 지우라는 말), box:[label](체크 칸), date:[label](날짜로 못 바꿈) }. rows = [{label, srcValue}]
     *  확실한 것만 넣는다 — 값 안에 다른 칸 이름이 나와도(따옴표·'~라고'·쉼표 없이 이어진 말) 그 칸을 건드리지 않는다 */
    window._apvVoiceParse = function (text, rows, now) {
        var V = window.APV_VOICE, s = String(text || '').trim(), out = { set: [], ask: [], miss: [], odd: [], box: [], date: [] }, clear = V.clear.test(s), add = V.add.test(s), tick = /(체크|표시)해?\S*\s*(줘|주세요)?\s*[.!]?$/.test(s);
        s = s.replace(/^(기안|결재|문서)\S*\s*(에|에서)\s+/, '').replace(V.verb, '').trim();
        var Q = []; s = s.replace(/["“']([^"”']+)["”']/g, function (z, t) { Q.push(t); return '\u0002' + (Q.length - 1) + '\u0003'; }); var back = function (t) { return String(t).replace(/\u0002(\d+)\u0003/g, function (z, n) { return Q[+n]; }); };
        var L = []; rows.forEach(function (r, i) { var z = nzL(r.label), sh = nzL(String(r.label).replace(/\([^)]*\)/g, '')); if (z.length > 1) L.push({ i: i, label: r.label, z: z }); if (sh !== z && sh.length > 1) L.push({ i: i, label: r.label, z: sh, sh: 1 }); });
        L = L.filter(function (x) { return !x.sh || !L.some(function (y) { return y.i !== x.i && y.z === x.z; }); }).sort(function (a, b) { return b.z.length - a.z.length; });
        var P0 = '[\\s()\\[\\]·.,:*_\\-\\/]*', esc = function (c) { return c.replace(/[^0-9a-z가-힣]/gi, '\\$&'); };
        // 말의 맨 앞에 온 칸 이름 — {x, rest(이름 뒤), p(조사)}
        var headOf = function (t) { for (var k = 0; k < L.length; k++) { var m = new RegExp('^\\s*' + L[k].z.split('').map(esc).join(P0) + (L[k].sh ? '' : '\\)?') + '\\s*(칸)?\\s*(에는|에|은|는|을|를|이(?=\\s)|가(?=\\s)|:|=)?(?=\\s|$|\\u0002|(?<=[에은는을를:=]))', 'i').exec(t); if (m) return { x: L[k], rest: t.slice(m[0].length), p: m[2] || '' }; } return null; };
        var clean = function (v) { v = back(String(v).replace(/^[\s,，]+|[\s,，]+$/g, '').replace(/\s*(그리고|이고|하고)$/, '').replace(/\s*(이라고|라고)$/, '')).trim(); return /^[가-힣]로$/.test(v) ? v : v.replace(/(으로|로)$/, '').trim(); };
        var put = function (x, raw) {
            var src = String(rows[x.i].srcValue || ''), v = clean(raw); if (out.set.some(function (z) { return z.i === x.i; })) return;
            if (V.box.test(src) || (tick && !v)) { out.box.push(x.label); return; }
            if (clear) { if (v) out.odd.push(x.label); else out.set.push({ i: x.i, label: x.label, v: '' }); return; } if (!v) return;
            var d = window._apvVoiceDate(v, src, now); if (/\d{4}[-.\/]\s?\d{1,2}[-.\/]/.test(src) && !/\d{4}[-.\/]\s?\d{1,2}/.test(d) && V.rel.test(v)) { out.date.push(x.label); return; }
            out.set.push({ i: x.i, label: x.label, v: d, add: add });
        };
        // 줄여 부른 칸("기간은 …") — 그 말이 든 칸이 하나뿐일 때만
        var partOf = function (t) { var m = /^\s*(\S(?:.{0,18}?\S)?)\s*(?:은|는|을|를|칸에|칸은|에|:)\s+(\S.*)$/.exec(t); if (!m) return null; var k = nzL(m[1]), C = k.length < 2 ? [] : L.filter(function (x) { return !x.sh && x.z.indexOf(k) >= 0; }); return { key: m[1].trim(), C: C, rest: m[2] }; };
        // 한 값으로 묶인 말("비고에 … 라고 적어줘")이면 뒤의 칸 이름도 값이다
        var whole = /(이라고|라고)$/.test(s), cur = null, flush = function () { if (cur) put(cur.x, cur.v); cur = null; };
        s.split(whole ? /\u0001/ : /([,，]\s*|\s+그리고\s+|(?:이고|하고)\s+)/).forEach(function (g, n) {
            if (n % 2) { if (cur) cur.v += g; return; } if (!g.trim()) return; var h = headOf(g);
            if (h && (!cur || h.rest.trim())) { flush(); cur = { x: h.x, v: h.rest }; return; }
            var b = partOf(g); if (b && b.C.length === 1) { flush(); cur = { x: b.C[0], v: b.rest }; return; }
            if (b && b.C.length > 1 && (!cur || /\S(은|는)\s/.test(g))) { flush(); out.ask.push({ key: b.key, labels: b.C.slice(0, 5).map(function (x) { return x.label; }) }); return; }
            if (cur) { cur.v += g; return; } if (b) out.miss.push(b.key);
            else { var t9 = L.filter(function (x) { return nzL(g).indexOf(x.z) >= 0; }); if (tick || V.box.test(String((rows[(t9[0] || {}).i] || {}).srcValue || ''))) t9.forEach(function (x) { if (out.box.indexOf(x.label) < 0) out.box.push(x.label); }); }
        }); flush();
        // "가랑 나 체크로" — 체크 칸 이름이 이어진 말
        if (/체크|표시/.test(s + (tick ? '체크' : ''))) L.forEach(function (x) { if (!x.sh && nzL(s).indexOf(x.z) >= 0 && V.box.test(String(rows[x.i].srcValue || '')) && out.box.indexOf(x.label) < 0) out.box.push(x.label); });
        return out;
    };
    /** "1/11~1/29" 를 그 칸의 원본이 쓰던 날짜 모양으로(원본이 날짜가 아니면 말한 그대로) */
    window._apvVoiceDate = function (v, src, now) {
        var f = /(\d{4})([-.\/])\s?(\d{1,2})\2\s?(\d{1,2})/.exec(String(src || '')); if (!f || /\d{4}/.test(v)) return v; now = now ? new Date(now) : new Date(); var p2 = function (x) { return ('0' + x).slice(-2); };
        return String(v).replace(/(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})\s*일?/g, function (z, m, d) { if (+m < 1 || +m > 12 || +d < 1 || +d > 31) return z; var y = now.getFullYear(), t = new Date(y, m - 1, +d); if (now - t > 180 * 864e5) y++; else if (t - now > 300 * 864e5) y--; return y + f[2] + p2(m) + f[2] + p2(d); }).replace(/\s*(부터)\s*/g, ' ~ ').replace(/\s*까지/g, '');
    };
    /** 기안 창이 열려 있을 때의 말인가 — 'fill' | 'left' | '' */
    window._apvVoiceKind = function (q) {
        var p = window._apvPending, V = window.APV_VOICE, s = String(q || '').trim(); if (!p || !(p.rows || []).length || s.length > 200 || /#G|메일|\?$/.test(s) && !V.left.test(s)) return ''; if (!document.getElementById('apv-v-0')) return '';
        if (V.left.test(s) && /칸|거|것|항목|뭐|기안/.test(s) && s.length < 40 && !/사양|문서|프로젝트|메일/.test(s)) return 'left'; if (/기안/.test(s) && V.read.test(s) && s.length < 30 && !/목록|올려|내가|찾아/.test(s)) return 'left';
        if (!V.verb.test(s) || /메일|간트|노트|카드|보관함|업무|상태|일정에/.test(s)) return ''; var r = window._apvVoiceParse(s, p.rows); return r.set.length || r.ask.length || r.odd.length || r.box.length || r.date.length ? 'fill' : '';
    };
    window._qaApvVoice = async function (q) {
        var p = window._apvPending; if (!p) return null; var kind = window._apvVoiceKind(q), val = function (i) { var e = document.getElementById('apv-v-' + i); return e ? e.value : p.rows[i].value; }, cut = function (t) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 59) + '…' : t; }, out = [], R = { set: [], ask: [], miss: [], odd: [], box: [], date: [] };
        if (kind === 'fill') {
            R = window._apvVoiceParse(q, p.rows); var did = [];
            R.set.forEach(function (x) { var e = document.getElementById('apv-v-' + x.i); if (!e) return; var was = e.value; if (x.add && was.trim()) x.v = was.replace(/\s+$/, '') + ', ' + x.v; e.value = x.v; ['input', 'change'].forEach(function (t) { e.dispatchEvent(new Event(t, { bubbles: true })); }); did.push('- **' + x.label + '**: ' + (cut(was) || '(빈칸)') + ' → **' + (cut(x.v) || '(비움)') + '**'); });
            if (did.length) out.push('📝 **' + p.form + '** 기안에 넣었습니다.\n' + did.join('\n'));
            R.ask.forEach(function (a) { out.push('"' + a.key + '" 이(가) 들어간 칸이 여럿입니다. 어느 칸인가요?\n' + a.labels.map(function (l, i) { return (i + 1) + '. ' + l; }).join('\n')); });
            if (R.odd.length) out.push('⚠️ **' + R.odd.join(', ') + '** 칸은 그대로 두었습니다. 일부만 지우려면 고친 글 전체를 말해 주세요. 칸을 통째로 비우려면 "' + R.odd[0] + ' 비워줘" 라고 하시면 됩니다.');
            if (R.box.length) out.push('☑️ **' + R.box.join(', ') + '** 은(는) 체크 칸이라 말로 넣지 않았습니다. 창에서 직접 표시해 주세요.');
            if (R.date.length) out.push('📅 **' + R.date.join(', ') + '** 은(는) 날짜로 말해 주세요. 예: "1/11~1/29"');
            if (R.miss.length) out.push('⚠️ 이 기안에서 찾지 못한 칸: ' + R.miss.join(', '));
        }
        var left = p.rows.map(function (r, i) { return { r: r, v: String(val(i) || '').trim() }; }).filter(function (x) { return !x.v && !x.r.isSubject; });
        if (kind !== 'fill') out.push('📝 **' + p.form + '** 기안 — ' + (left.length ? '비어 있는 칸 ' + left.length + '개' : '비어 있는 칸이 없습니다') + (/읽어|보여|어떻게|뭐라고/.test(q) ? '\n' + p.rows.map(function (r, i) { return '- ' + r.label + ': ' + (cut(val(i)) || '**(빈칸)**'); }).slice(0, 40).join('\n') : ''));
        if (left.length && !(kind !== 'fill' && /읽어|보여|어떻게|뭐라고/.test(q))) out.push((kind === 'fill' ? '**아직 빈 칸 ' + left.length + '개**\n' : '') + left.slice(0, 15).map(function (x) { return '- ' + x.r.label + (x.r.srcValue ? ' (지난 문서에는 ' + cut(x.r.srcValue) + ')' : ''); }).join('\n') + (left.length > 15 ? '\n- 외 ' + (left.length - 15) + '개' : ''));
        out.push('임시저장은 하지 않았습니다. 창에서 확인한 뒤 [이대로 임시저장]을 직접 눌러 주세요.' + (left.length ? '\n\n💡 이어서: "' + left[0].r.label + ': … 넣어줘"' : '')); return out.join('\n\n');
    };

    function boot() { wrapCompose(); wrapQa(); load().catch(function () { /* 다음 기회 */ }); }
    if (document.readyState === 'complete') setTimeout(boot, 1500); else window.addEventListener('load', function () { setTimeout(boot, 1500); });
})();
