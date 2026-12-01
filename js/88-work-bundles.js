// 📦 업무 묶음 (Work Bundles) — 1단계 (2026-12-01 사용자 요청)
//
// "일일보고가 그날 한 일 정리에 그치지 않고, 프로젝트 안에서 특정 업무를 계획해 어떻게 진행하는지 이어 보고 싶다.
//  AI 키워드로 자동 묶기는 엉뚱한 게 겹친다 — 사람이 쉽게 묶되, 일일이 손으로 체크하지는 않게."
//
// ■ 묶는 법 (AI 0회)
//   ① 조건 — 프로젝트 · 단계(ES·Proto·PP·MP) · 기간 · 구분 · 종류(메일 분석 머리말) · 찾을 말 · 자재 코드. 맞는 업무가 **저절로** 들어온다.
//   ② 이어진 업무 — 한 업무에서 같은 메일 스레드(🧵) · 같은 자재 코드(📦) · 같은 JIRA 번호(🎫)인 업무를 근거와 함께 펼쳐 한 번에 넣는다.
//      정확히 같은 것만 쓴다(업무명 낱말 유사도는 안 쓴다). 한 번만 건너간다(눈덩이 방지).
//   ③ 사람은 예외만 ✕ — 뺀 업무는 기억해 다시 안 들어온다.
// ■ 저장 — 사람마다 파일 하나 `App_Config/WorkBundles/<계정id>.json`(일일보고와 같은 규칙: 쓰는 사람은 늘 한 명). 간트·프로젝트 파일엔 안 쓴다.
// ■ 업무 모으기 — 열린 프로젝트(지금 간트) + 내가 맡은 다른 프로젝트(js/59 `dailyScanMyProjects` — 일일보고와 같은 훑기·같은 캐시).
// 설계·실측 근거 → docs/work-bundles.md
(function () {
    'use strict';
    var T = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var toast = function (m, k, ms) { if (window.showToast) window.showToast(m, k || 'info', ms); };

    // ── 데이터(정책) — 규칙은 여기 한 곳 ──────────────────────────────────────────
    window.WORK_BUNDLE_POLICY = window.WORK_BUNDLE_POLICY || {
        dir: 'App_Config/WorkBundles',
        stages: ['ES', 'Proto', 'PP', 'MP'],                      // JIRA Milestone 칸과 같은 말(최근 6개월 86% 가 이 넷)
        // 간트 맨 위 줄(단계) 이름 → ES·Proto·PP·MP. **위에서부터** 먼저 맞는 것. 33개 프로젝트가 같은 틀(docs/work-bundles.md)
        stageMap: [
            { code: 'MP', re: /^MP\b|MASS\s*PROD/i },
            { code: 'PP', re: /DVR|PRA|\bP0\b|\bP1\b|PILOT|\bPP\b/i },
            { code: 'ES', re: /^ES\b|\bE3\b/i },
            { code: 'Proto', re: /PROTO|RFQ|KICK\s*OFF|DESIGN|TOOLING|IMPROVEMENT|RELIABILITY|CERTIFICATION|발의서|의뢰서/i }
        ],
        genericSubjectMinProjects: 2,   // 이만큼의 프로젝트에 같은 제목이 나오면 흔한 제목 — 같은 제목만으로는 안 잇는다
        genericSubjectMinLen: 8,        // 이보다 짧은 제목도 흔한 제목으로 본다
        codeRe: /(?:^|[^\d])(\d{6})(?=[^\d]|$)/g,                   // 자재 코드(6자리)
        dateLikeCode: /^(2[0-9]|3[0-5])(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/,   // YYMMDD 처럼 생긴 6자리는 코드가 아니라 날짜(260909)
        jiraRe: /\b([A-Z][A-Z0-9]{2,9}-\d{1,6})\b/g,
        rescanMs: 5 * 60 * 1000,
        flowMonths: 3                   // 흐름 보기에서 내 일일보고를 읽을 달 수(최근)
    };
    var P = window.WORK_BUNDLE_POLICY;
    var STATUSES = ['진행', '대기', '완료'];

    // ── 업무 모으기 ────────────────────────────────────────────────────────────
    function nameOfRow(row) {
        if (!row) return '';
        var L = row._level, n = L === 0 ? row._origDev : (L >= 1 && L <= 4 ? row['_origT' + L] : '');
        return String(n || '').replace(/\s*＊AI📧?\s*$/, '').replace(/\s*＊AI\s*$/, '').replace(/\*+$/, '').trim();
    }
    function stageCodeOf(name) {
        name = String(name || '').replace(/\*+$/, '').trim();
        for (var i = 0; i < P.stageMap.length; i++) if (P.stageMap[i].re.test(name)) return P.stageMap[i].code;
        return '';
    }
    function tsOf(v) {
        if (!v) return 0;
        if (typeof v === 'number') return v;
        var m = String(v).match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
        return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : 0;
    }
    function ymdOf(ts) { if (!ts) return ''; var d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function normSubj(s) {
        s = String(s || '').trim();
        s = s.replace(/^\s*((re|fw|fwd|회신|전달|답장)\s*[:：]\s*)+/i, '');
        s = s.replace(/^\s*(\[[^\]]*\]\s*)+/, '');
        return s.replace(/\s+/g, ' ').trim().toLowerCase();
    }
    function codesOf(text) {
        var out = {}, m, re = new RegExp(P.codeRe.source, 'g');
        while ((m = re.exec(text))) { if (!P.dateLikeCode.test(m[1])) out[m[1]] = 1; }
        return Object.keys(out);
    }
    function jiraOf(text) {
        var out = {}, m, re = new RegExp(P.jiraRe.source, 'g');
        while ((m = re.exec(text))) out[m[1]] = 1;
        return Object.keys(out);
    }
    /** 한 프로젝트의 리프 업무들 → 업무 기록. ctx = { rows, ci, project } (js/59 훑기와 같은 모양). */
    function tasksFromCtx(ctx) {
        var gd = (ctx && ctx.rows) || [], ci = (ctx && ctx.ci) || {}, pj = String((ctx && ctx.project) || '').replace(/\.json$/i, '').trim();
        var out = [], stage = '';
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row || typeof row._level !== 'number') continue;
            var nm = nameOfRow(row);
            if (row._level === 0) stage = nm;
            var nx = gd[i + 1];
            if (nx && typeof nx._level === 'number' && nx._level > row._level) continue;   // 리프만
            if (!nm) continue;
            var content = (ci.content != null && ci.content !== -1) ? String(row[ci.content] || '') : '';
            var p = window._mailContentParse ? window._mailContentParse(content) : {};
            var mr = row._mailRaw || {};
            var s = row._calcStartTs || ((ci.start != null && ci.start !== -1) ? tsOf(row[ci.start]) : 0);
            var e = row._calcPlanTs || ((ci.plan != null && ci.plan !== -1) ? tsOf(row[ci.plan]) : 0);
            var d = (window._psFactDate ? window._psFactDate(row, content, ci) : null);
            var cat = String(row._담당구분 || '').trim();
            if (cat && window._normalizeWbsDiscipline) cat = String(window._normalizeWbsDiscipline(cat) || cat).trim();
            var subj = String(mr.subject || '');
            out.push({
                id: pj + '\u0001' + (row._rowUid ? 'u:' + row._rowUid : 'n:' + nm), p: pj, u: row._rowUid || '', n: nm, idx: i,
                stage: stage, stageCode: stageCodeOf(stage), cat: cat, kind: String(p.type || '').trim(),
                core: String(p.core || '').replace(/\s+/g, ' ').trim(), todo: String(p.todo || '').replace(/\s+/g, ' ').trim(), issue: String(p.issue || '').trim(),
                start: s || 0, end: e || 0, date: d ? d.getTime() : (s || 0),
                status: (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '') : '',
                subj: normSubj(subj), mkey: String(mr.key || ''), refs: Array.isArray(mr.refs) ? mr.refs.slice() : [],
                codes: codesOf(content + ' ' + subj), jira: jiraOf(content + ' ' + subj), mailRaw: row._mailRaw || null
            });
        }
        return out;
    }
    function openProject() { return String(window.currentDriveFileName || '').replace(/\.json$/i, '').trim(); }

    var _tasks = null, _tasksAt = 0, _scan = { busy: false, done: 0, total: 0, errs: [] };
    var _gen = null;   // 흔한 제목 { subj: true }
    function buildGeneric(all) {
        var by = {};
        all.forEach(function (t) { if (t.subj) (by[t.subj] = by[t.subj] || {})[t.p] = 1; });
        _gen = {};
        Object.keys(by).forEach(function (s) {
            if (Object.keys(by[s]).length >= P.genericSubjectMinProjects || s.length < P.genericSubjectMinLen) _gen[s] = 1;
        });
    }
    var _scope = 'mine';   // 'team' — 팀원 묶음을 볼 땐 팀 프로젝트까지 모은다(그 사람 프로젝트가 내 것이 아닐 수 있다)
    var _again = false;
    async function collectTasks(force) {
        if (_scan.busy) { if (force) _again = true; return; }   // 모으는 중에 다시 요청(예: 팀원 묶음으로 바꿈) — 끝나면 한 번 더
        if (!force && _tasks && Date.now() - _tasksAt < P.rescanMs) return;
        var scope = _scope;
        _scan = { busy: true, done: 0, total: 0, errs: [] };
        var open = openProject(), all = [];
        var gd = (typeof globalData !== 'undefined' && globalData) ? globalData : (window.globalData || []);
        var ci = (typeof colIdx !== 'undefined' && colIdx) ? colIdx : (window.colIdx || {});
        if (open && gd.length > 1) all = tasksFromCtx({ rows: gd, ci: ci, project: open });
        _tasks = all; _tasksAt = Date.now(); buildGeneric(all); paint();
        if (typeof window.dailyScanMyProjects === 'function') {
            try {
                var st = await window.dailyScanMyProjects(scope === 'team' ? 'wbteam' : 'wb', function (ctx) { return tasksFromCtx(ctx); },
                    function (o) { _scan.done = o.done; _scan.total = o.total; paintScan(); }, scope === 'team' ? { onlyMyProjects: false } : undefined);
                (st.results || []).forEach(function (r) { if (Array.isArray(r)) all = all.concat(r.filter(function (t) { return t.p !== open; })); });
                _scan.errs = st.errs || [];
            } catch (e) { _scan.errs = [e.message]; }
        }
        _tasks = all; _tasksAt = Date.now(); buildGeneric(all);
        _scan.busy = false;
        _idx = null;
        paint(); notifyTables();
        if (_again) { _again = false; collectTasks(true); }
    }

    // ── 묶음 판정 ──────────────────────────────────────────────────────────────
    function refOf(t, why) { var r = { p: t.p, u: t.u || '', n: t.n }; if (why) r.why = why; return r; }
    function sameRef(r, t) { return r.p === t.p && ((r.u && t.u) ? r.u === t.u : r.n === t.n); }
    function ruleEmpty(r) {
        r = r || {};
        return !((r.projects && r.projects.length) || (r.stages && r.stages.length) || r.from || r.to || (r.cats && r.cats.length) || (r.kinds && r.kinds.length) || r.q || r.codes);
    }
    function matchRule(t, r) {
        if (r.projects && r.projects.length && r.projects.indexOf(t.p) < 0) return false;
        if (r.stages && r.stages.length && r.stages.indexOf(t.stageCode) < 0) return false;
        var d = ymdOf(t.date || t.start);
        if (r.from && (!d || d < r.from)) return false;
        if (r.to && (!d || d > r.to)) return false;
        if (r.cats && r.cats.length && r.cats.indexOf(t.cat) < 0) return false;
        if (r.kinds && r.kinds.length && r.kinds.indexOf(t.kind) < 0) return false;
        if (r.codes) {
            var want = String(r.codes).split(/[\s,]+/).filter(Boolean);
            if (want.length && !want.some(function (c) { return t.codes.indexOf(c) >= 0; })) return false;
        }
        if (r.q) {
            var hay = [t.n, t.core, t.todo, t.issue, t.p].join(' \u0001 ');
            var toks = window._searchTokens ? window._searchTokens(r.q) : [String(r.q).toLowerCase()];
            if (toks.length && !(window._searchMatchAll ? window._searchMatchAll(hay, toks) : hay.toLowerCase().indexOf(toks[0]) >= 0)) return false;
        }
        return true;
    }
    /** 이 업무와 **정확히** 이어진 업무(한 번만 건너간다). 결과: [{t, why:['thread'|'code:…'|'jira:…']}] */
    function linkedOf(seed) {
        var out = [];
        (_tasks || []).forEach(function (t) {
            if (t.id === seed.id) return;
            var why = [];
            var keyLink = seed.mkey && t.mkey && (t.mkey === seed.mkey || t.refs.indexOf(seed.mkey) >= 0 || seed.refs.indexOf(t.mkey) >= 0 ||
                          seed.refs.some(function (k) { return t.refs.indexOf(k) >= 0; }));
            if (keyLink || (seed.subj && t.subj === seed.subj && !(_gen && _gen[seed.subj]))) why.push('thread');
            seed.codes.forEach(function (c) { if (t.codes.indexOf(c) >= 0) why.push('code:' + c); });
            seed.jira.forEach(function (k) { if (t.jira.indexOf(k) >= 0) why.push('jira:' + k); });
            if (why.length) out.push({ t: t, why: why });
        });
        return out.sort(function (a, b) { return (a.t.date || 0) - (b.t.date || 0); });
    }
    /** 묶음의 업무 = 조건에 맞는 것 ∪ 넣은 것 − 뺀 것. [{t, why:[…]}] */
    function membersOf(b) {
        var map = {}, list = [];
        var add = function (t, why) {
            if ((b.exclude || []).some(function (r) { return sameRef(r, t); })) return;
            if (!map[t.id]) { map[t.id] = { t: t, why: [] }; list.push(map[t.id]); }
            if (map[t.id].why.indexOf(why) < 0) map[t.id].why.push(why);
        };
        var tasks = _tasks || [];
        if (!ruleEmpty(b.rule)) tasks.forEach(function (t) { if (matchRule(t, b.rule)) add(t, 'rule'); });
        (b.include || []).forEach(function (r) {
            var t = tasks.filter(function (x) { return sameRef(r, x); })[0];
            if (t) add(t, r.why || 'manual');
        });
        return list.sort(function (a, b2) { return (a.t.date || 0) - (b2.t.date || 0); });
    }
    window._wbInternals = { tasksFromCtx: tasksFromCtx, stageCodeOf: stageCodeOf, codesOf: codesOf, membersOf: membersOf, linkedOf: linkedOf, matchRule: matchRule };

    // ── 저장 — 내 파일 하나 ──────────────────────────────────────────────────────
    var _doc = null, _loadErr = '', _saveT = null, _saveState = '';
    function myKey() { return (window._dailyMyKey ? window._dailyMyKey() : '') || String(window._appUserKey || window._nasAccount || '').trim(); }
    function relOf(key) { return P.dir + '/' + key + '.json'; }
    async function load() {
        _loadErr = '';
        var k = myKey();
        if (!k && window.dailyEnsureIdentity) { try { await window.dailyEnsureIdentity(); } catch (e) { /* 아래에서 말한다 */ } k = myKey(); }
        if (!k) { _loadErr = T('NAS 계정으로 로그인해야 내 묶음을 저장할 수 있습니다.', 'Log in with your NAS account to save bundles.'); _doc = null; return; }
        try {
            var d = await window.nasAppFile.get(relOf(k), { json: true });
            _doc = (d && Array.isArray(d.bundles)) ? d : { v: 1, key: k, bundles: [] };
            _doc.key = k; _idx = null;
        } catch (e) { _loadErr = T('내 묶음을 읽지 못했습니다: ', 'Could not read bundles: ') + e.message; _doc = null; }
    }
    function saveSoon() {
        if (!_doc) return;
        _idx = null; notifyTables();
        clearTimeout(_saveT);
        _saveState = 'dirty'; paintSave();
        _saveT = setTimeout(saveNow, 700);
    }
    async function saveNow() {
        if (!_doc || !_doc.key) return;
        _saveState = 'saving'; paintSave();
        try {
            _doc.savedAt = new Date().toISOString();
            await window.nasAppFile.put(relOf(_doc.key), _doc);
            _saveState = 'saved';
        } catch (e) {
            _saveState = 'err';
            toast('⚠️ ' + T('업무 묶음을 저장하지 못했습니다: ', 'Could not save bundles: ') + e.message, 'error', 8000);
        }
        paintSave();
    }
    window._wbFlush = saveNow;

    // ── 화면 ──────────────────────────────────────────────────────────────────
    var _sel = null, _view = 'list', _linkFor = null, _flowDaily = null;
    var _who = '', _whoDoc = null, _whoErr = '', _people = null;   // 👀 팀원 묶음 보기(읽기 전용) — _who = 그 사람 계정, '' = 나
    function shownDoc() { return _who ? _whoDoc : _doc; }
    function cur() { var d = shownDoc(); return (d && d.bundles || []).filter(function (b) { return b.id === _sel; })[0] || null; }
    function newId() { return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    var pill = function (on, extra) { return (window._uiPillStyle ? window._uiPillStyle(!!on) : '') + (extra || ''); };
    var selSt = function (on) { return (window._uiSelectStyle ? window._uiSelectStyle(!!on) : '') + ' max-width:150px;'; };
    var inpSt = function () { return window._uiInputStyle ? window._uiInputStyle() : ''; };
    var btnSt = function (k) { return window._uiBtnStyle ? window._uiBtnStyle(k) : ''; };
    var SEP = '<span style="display:inline-block; width:1px; height:16px; background:var(--ui-cell-line, #cfd8e3); margin:0 4px;"></span>';
    function whyChip(w) {
        var m = { rule: ['🔎', T('조건', 'rule'), '#2c5f8a'], thread: ['🧵', T('같은 메일', 'thread'), '#7048e8'], manual: ['✋', T('직접', 'manual'), '#666'] };
        var k = w.split(':')[0];
        var a = m[k] || (k === 'code' ? ['📦', w.slice(5), '#e8590c'] : k === 'jira' ? ['🎫', w.slice(5), '#1971c2'] : ['•', w, '#666']);
        return '<span style="' + (window._uiBadgeStyle ? window._uiBadgeStyle() : '') + ' color:' + a[2] + '; border:1px solid currentColor; background:#fff; margin-right:2px;" title="' + esc(T('들어온 까닭', 'why')) + '">' + a[0] + ' ' + esc(a[1]) + '</span>';
    }
    function distinct(f) { var o = {}; (_tasks || []).forEach(function (t) { var v = f(t); if (v) o[v] = (o[v] || 0) + 1; }); return Object.keys(o).sort(); }

    function listHtml() {
        var bs = (shownDoc() && shownDoc().bundles) || [];
        var items = bs.map(function (b) {
            var mem = membersOf(b), seen = b.seen || [], nNew = _tasks ? mem.filter(function (m) { return seen.indexOf(m.t.id) < 0; }).length : 0;
            var on = b.id === _sel;
            return '<div onclick="window._wbSelect(\'' + b.id + '\')" style="cursor:pointer; padding:7px 9px; border-radius:6px; margin-bottom:4px; border:1px solid ' + (on ? 'var(--ui-accent, #00707d)' : 'var(--ui-cell-line, #e3e6ea)') + '; background:' + (on ? 'var(--modal-hdr-bg, #e0f5f7)' : '#fff') + ';">' +
                '<div style="font-weight:bold; font-size:12.5px; color:#2c5f8a; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(b.title || T('(이름 없음)', '(untitled)')) + '</div>' +
                '<div style="font-size:11px; color:#888; margin-top:2px; display:flex; gap:6px; flex-wrap:wrap;">' +
                  (b.stage ? '<span>' + esc(b.stage) + '</span>' : '') + '<span>' + esc(b.status || '진행') + '</span>' +
                  (_tasks ? '<span>' + T('업무 ', '') + mem.length + T('건', ' tasks') + '</span>' : '') +
                  (nNew && seen.length ? '<span style="color:#e03131; font-weight:bold;">' + T('새로 ', 'new ') + nNew + '</span>' : '') +
                  (b.due ? '<span>~' + esc(b.due.slice(5)) + '</span>' : '') +
                  ((b.jira || []).length ? '<span title="' + esc(b.jira.join(', ')) + '">🎫 ' + b.jira.length + '</span>' : '') +
                '</div></div>';
        }).join('');
        return whoSelHtml() +
            (_who ? '<div style="font-size:11px; color:#888; margin:0 0 8px; line-height:1.5;">👀 ' + esc(T('읽기 전용 — 고치는 건 그 사람이', 'Read-only')) + '</div>'
                  : '<button onclick="window._wbNew()" style="' + btnSt('accent') + ' width:100%; margin-bottom:8px;">＋ ' + esc(T('새 묶음', 'New bundle')) + '</button>') +
            (_who && _whoErr ? '<div style="color:#b1432f; font-size:12px;">⚠️ ' + esc(_whoErr) + '</div>' : '') +
            (items || '<div style="color:#999; font-size:12px; padding:12px 4px; text-align:center;">' + esc(T('아직 묶음이 없습니다', 'No bundles yet')) + '</div>');
    }
    function ruleBarHtml(b) {
        var r = b.rule || (b.rule = {});
        var opt = function (list, curV, all) { return '<option value="">' + esc(all) + '</option>' + list.map(function (v) { return '<option value="' + esc(v) + '"' + (v === curV ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join(''); };
        var stages = P.stages.map(function (s) {
            var on = (r.stages || []).indexOf(s) >= 0;
            return '<button onclick="window._wbRuleStage(\'' + s + '\')" style="' + pill(on) + '">' + esc(s) + '</button>';
        }).join('');
        return '<div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">' +
            '<span style="font-size:11px; color:#888; white-space:nowrap;">' + esc(T('조건', 'Rule')) + '</span>' +
            '<select onchange="window._wbRuleSet(\'projects\', this.value ? [this.value] : [])" title="' + esc(T('프로젝트', 'Project')) + '" style="' + selSt((r.projects || []).length) + '">' + opt(distinct(function (t) { return t.p; }), (r.projects || [])[0] || '', T('프로젝트 전체', 'All projects')) + '</select>' +
            SEP + stages + SEP +
            '<input type="date" value="' + esc(r.from || '') + '" onchange="window._wbRuleSet(\'from\', this.value)" title="' + esc(T('기간 시작', 'From')) + '" style="' + inpSt() + ' width:118px; padding:0 4px;">' +
            '<span style="color:#aaa; font-size:11px;">~</span>' +
            '<input type="date" value="' + esc(r.to || '') + '" onchange="window._wbRuleSet(\'to\', this.value)" title="' + esc(T('기간 끝', 'To')) + '" style="' + inpSt() + ' width:118px; padding:0 4px;">' + SEP +
            '<select onchange="window._wbRuleSet(\'cats\', this.value ? [this.value] : [])" title="' + esc(T('구분', 'Role')) + '" style="' + selSt((r.cats || []).length) + '">' + opt(distinct(function (t) { return t.cat; }), (r.cats || [])[0] || '', T('구분 전체', 'All roles')) + '</select>' +
            '<select onchange="window._wbRuleSet(\'kinds\', this.value ? [this.value] : [])" title="' + esc(T('종류 — 메일 분석 머리말(요청/문의·검토요청…)', 'Kind')) + '" style="' + selSt((r.kinds || []).length) + '">' + opt(distinct(function (t) { return t.kind; }), (r.kinds || [])[0] || '', T('종류 전체', 'All kinds')) + '</select>' +
            '<input value="' + esc(r.q || '') + '" placeholder="' + esc(T('찾을 말', 'Words')) + '" onchange="window._wbRuleSet(\'q\', this.value)" onkeydown="if(event.key===\'Enter\'){this.blur();}" style="' + inpSt() + ' width:110px;">' +
            '<input value="' + esc(r.codes || '') + '" placeholder="' + esc(T('자재 코드', 'Codes')) + '" onchange="window._wbRuleSet(\'codes\', this.value)" onkeydown="if(event.key===\'Enter\'){this.blur();}" title="' + esc(T('6자리 코드 — 여러 개는 쉼표로', '6-digit codes, comma-separated')) + '" style="' + inpSt() + ' width:90px;">' +
            (ruleEmpty(r) ? '' : '<button onclick="window._wbRuleClear()" title="' + esc(T('조건 지우기 — 넣은 업무는 남는다', 'Clear rule')) + '" style="' + btnSt('danger') + '">↺</button>') +
            '</div>';
    }
    function headFormHtml(b) {
        return '<div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">' +
            '<input value="' + esc(b.title || '') + '" placeholder="' + esc(T('묶음 이름 — 예: 글래스 브라켓 금형 수정', 'Bundle name')) + '" onchange="window._wbField(\'title\', this.value)" style="' + inpSt() + ' flex:1 1 220px; font-weight:bold; font-size:12.5px;">' +
            '<select onchange="window._wbField(\'stage\', this.value)" title="' + esc(T('마일스톤', 'Milestone')) + '" style="' + selSt(b.stage) + '"><option value="">' + esc(T('마일스톤', 'Milestone')) + '</option>' + P.stages.map(function (s) { return '<option' + (b.stage === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
            '<input type="date" value="' + esc(b.due || '') + '" onchange="window._wbField(\'due\', this.value)" title="' + esc(T('기한', 'Due')) + '" style="' + inpSt() + ' width:118px; padding:0 4px;">' +
            '<select onchange="window._wbField(\'status\', this.value)" title="' + esc(T('상태', 'Status')) + '" style="' + selSt(false) + '">' + STATUSES.map(function (s) { return '<option' + ((b.status || '진행') === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
            '<button onclick="window._wbDelete()" title="' + esc(T('이 묶음 지우기(업무는 그대로)', 'Delete bundle')) + '" style="' + btnSt('danger') + '">🗑️</button>' +
            '</div>' +
            '<input value="' + esc(b.goal || '') + '" placeholder="' + esc(T('목표·계획 — 예: 12/15 까지 T1 금형 수정 완료, 샘플 5대 출고', 'Goal / plan')) + '" onchange="window._wbField(\'goal\', this.value)" style="' + inpSt() + ' width:100%; box-sizing:border-box; margin-bottom:6px;">';
    }
    function membersTableHtml(b, mem) {
        var open = openProject(), gdNow = (typeof globalData !== 'undefined' && globalData) ? globalData : (window.globalData || []);
        var liveStatus = function (t) {
            if (t.p !== open) return t.status;
            var row = gdNow[t.idx], ci = (typeof colIdx !== 'undefined' && colIdx) ? colIdx : (window.colIdx || {});
            return (row && nameOfRow(row) === t.n && ci.status != null && ci.status !== -1) ? String(row[ci.status] || '') : t.status;
        };
        var cfg = {
            empty: ruleEmpty(b.rule) && !(b.include || []).length
                ? T('조건을 고르거나(위 줄), 업무 하나에서 🔗 이어진 업무로 모으세요.', 'Pick conditions above, or gather linked tasks with 🔗.')
                : T('조건에 맞는 업무가 없습니다.', 'No tasks match.'),
            repaint: paint,
            rowAttr: function (m) { return 'data-wb-id="' + esc(m.t.id) + '"'; },
            cols: [
                { id: 'why', label: T('근거', 'Why'), w: '96px', html: function (m) { return m.why.map(whyChip).join(''); } },
                { id: 'date', label: T('날짜', 'Date'), w: '78px', nowrap: true, firstDir: -1, sort: function (m) { return m.t.date || 0; }, html: function (m) { return esc(ymdOf(m.t.date).slice(2)); } },
                { id: 'stage', label: T('단계', 'Stage'), w: '52px', nowrap: true, align: 'center', sort: function (m) { return m.t.stageCode; }, html: function (m) { return '<span title="' + esc(m.t.stage) + '">' + esc(m.t.stageCode || '-') + '</span>'; } },
                { id: 'cat', label: T('구분', 'Role'), w: '50px', nowrap: true, align: 'center', sort: function (m) { return m.t.cat; }, html: function (m) { return esc(m.t.cat || ''); } },
                { id: 'proj', label: T('프로젝트', 'Project'), sort: function (m) { return m.t.p; }, html: function (m) { return window._rr && window._rr.projHtml ? window._rr.projHtml(m.t.p, m.t.p === open, '', '') : esc(m.t.p); } },
                { id: 'task', label: T('업무', 'Task'), w: '24%', sort: function (m) { return m.t.n; }, html: function (m) {
                    return '<b style="color:#2c5f8a;">' + esc(m.t.n) + '</b>' + (m.t.kind ? ' <span style="color:#888; font-size:11px;">[' + esc(m.t.kind) + ']</span>' : '');
                } },
                { id: 'text', label: T('내용', 'Content'), w: '34%', html: function (m) {
                    return (m.t.core ? '<div style="color:#222;">' + esc(m.t.core) + '</div>' : '') +
                           (m.t.todo ? '<div style="color:#1971c2; margin-top:2px;">To do: ' + esc(m.t.todo) + '</div>' : '') +
                           (m.t.issue ? '<div style="color:#b1432f; margin-top:2px;">⚠️ ' + esc(m.t.issue) + '</div>' : '');
                } },
                { id: 'stat', label: T('현황', 'Status'), w: '60px', nowrap: true, align: 'center', html: function (m) { var s = liveStatus(m.t); return (s && window._ganttStatusChipHtml) ? window._ganttStatusChipHtml(s) : esc(s || ''); } },
                { id: 'ops', label: '', w: '58px', nowrap: true, align: 'center', html: function (m) {
                    return '<button onclick="event.stopPropagation(); window._wbLinkAt(' + mem.indexOf(m) + ')" title="' + esc(T('이어진 업무 — 같은 메일·코드·JIRA', 'Linked tasks')) + '" style="' + btnSt() + ' height:20px; padding:0 5px;">🔗</button> ' +
                           '<button onclick="event.stopPropagation(); window._wbExcludeAt(' + mem.indexOf(m) + ')" title="' + esc(T('이 묶음에서 빼기(다시 안 들어온다)', 'Remove from bundle')) + '" style="' + btnSt('danger') + ' height:20px; padding:0 5px;">✕</button>';
                } }
            ]
        };
        if (_who) cfg.cols = cfg.cols.filter(function (c) { return c.id !== 'ops'; });
        window._wbMem = mem;   // 🔗·✕ 는 이 배열의 자리로 집는다(업무 이름에 따옴표가 있을 수 있어 onclick 에 이름을 안 싣는다)
        return window._ft.build('wb-members', cfg, mem).html;
    }
    function linkPanelHtml(b, mem) {
        if (!_linkFor) return '';
        var seed = (_tasks || []).filter(function (t) { return t.id === _linkFor; })[0];
        if (!seed) return '';
        var inIds = {}; mem.forEach(function (m) { inIds[m.t.id] = 1; });
        var ex = function (t) { return (b.exclude || []).some(function (r) { return sameRef(r, t); }); };
        var links = linkedOf(seed).filter(function (l) { return !inIds[l.t.id]; });
        var rows = links.map(function (l, i) {
            return '<div style="display:flex; gap:6px; align-items:flex-start; padding:4px 0; border-top:1px dashed #e3e6ea;">' +
                '<button onclick="window._wbAddLinked(' + i + ')" style="' + btnSt('accent') + ' height:20px; padding:0 6px; flex:0 0 auto;">＋</button>' +
                '<span style="flex:0 0 auto;">' + l.why.map(whyChip).join('') + '</span>' +
                '<span style="flex:0 0 auto; color:#888; font-size:11px;">' + esc(ymdOf(l.t.date).slice(2)) + '</span>' +
                '<span style="flex:1 1 auto; min-width:0;"><b style="color:#2c5f8a;">' + esc(l.t.n) + '</b>' + (ex(l.t) ? ' <span style="color:#b1432f; font-size:11px;">(' + esc(T('뺐던 업무', 'excluded')) + ')</span>' : '') +
                (l.t.core ? '<div style="color:#555; font-size:11.5px;">' + esc(l.t.core) + '</div>' : '') + '</span>' +
                '<span style="flex:0 0 auto; color:#888; font-size:11px;">' + esc(l.t.p) + '</span></div>';
        }).join('');
        window._wbLinkCand = links;
        return '<div style="margin:0 0 8px; padding:8px 10px; border:1px solid #d0bfff; background:#f8f6ff; border-radius:6px;">' +
            '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">' +
              '<b style="font-size:12px; color:#5f3dc4;">🔗 ' + esc(T('이어진 업무 — ', 'Linked — ')) + esc(seed.n) + '</b>' +
              '<span style="font-size:11px; color:#888;">' + esc(T('같은 메일 스레드·자재 코드·JIRA 번호만(낱말 유사도 안 씀)', 'Exact thread / code / JIRA only')) + '</span>' +
              '<span style="flex:1;"></span>' +
              (links.length ? '<button onclick="window._wbAddLinked(-1)" style="' + btnSt('accent') + '">' + esc(T('모두 묶기 ' + links.length + '건', 'Add all ' + links.length)) + '</button>' : '') +
              '<button onclick="window._wbLink(null)" style="' + btnSt() + '">' + esc(T('닫기', 'Close')) + '</button>' +
            '</div>' +
            (rows || '<div style="color:#999; font-size:12px; padding:6px 0;">' + esc(T('더 이어진 업무가 없습니다.', 'No more linked tasks.')) + '</div>') +
            '</div>';
    }
    function flowHtml(b, mem) {
        // 날짜순 — 업무(메일 핵심·To do) + 내 일일보고(한 일·할 일·막힌 일). 일일보고는 업무 이름+프로젝트가 같은 항목
        var ev = [];
        mem.forEach(function (m) { ev.push({ d: ymdOf(m.t.date || m.t.start), kind: 'task', m: m }); });
        var key = function (p, n) { return String(p || '').replace(/\.json$/i, '').trim() + '\u0001' + String(n || '').trim(); };
        var want = {}; mem.forEach(function (m) { want[key(m.t.p, m.t.n)] = m; });
        (_flowDaily || []).forEach(function (doc) {
            (doc.items || []).forEach(function (it) {
                if (!want[key(it.project, it.name)] && !(it.alsoProjects || []).some(function (p) { return want[key(p, it.name)]; })) return;
                ev.push({ d: doc.date, kind: 'daily', it: it });
            });
        });
        ev.sort(function (a, b2) { return a.d < b2.d ? -1 : a.d > b2.d ? 1 : (a.kind === 'task' ? -1 : 1); });
        if (!ev.length) return '<div style="color:#999; font-size:12.5px; padding:24px 10px; text-align:center;">' + esc(T('흐름에 보일 것이 없습니다.', 'Nothing to show.')) + '</div>';
        var lastD = '';
        return ev.map(function (e) {
            var head = e.d !== lastD ? '<div style="margin-top:10px; font-weight:bold; color:#555; font-size:12px; border-bottom:1px solid var(--ui-cell-line, #e3e6ea); padding-bottom:2px;">' + esc(e.d || T('(날짜 없음)', '(no date)')) + '</div>' : '';
            lastD = e.d;
            if (e.kind === 'task') {
                var t = e.m.t;
                return head + '<div style="padding:4px 0 2px 10px; font-size:12px;">📧 <b style="color:#2c5f8a;">' + esc(t.n) + '</b> <span style="color:#888; font-size:11px;">' + esc(t.p) + (t.kind ? ' · ' + esc(t.kind) : '') + '</span>' +
                    (t.core ? '<div style="color:#333; margin-left:18px;">' + esc(t.core) + '</div>' : '') +
                    (t.todo ? '<div style="color:#1971c2; margin-left:18px;">To do: ' + esc(t.todo) + '</div>' : '') + '</div>';
            }
            var it = e.it, f = function (lab, v, col) { return v ? '<div style="color:' + col + '; margin-left:18px;">' + esc(lab) + ' ' + esc(v) + '</div>' : ''; };
            return head + '<div style="padding:4px 0 2px 10px; font-size:12px;">📔 <b style="color:#2f9e44;">' + esc(_who ? T('일일보고', 'Daily report') : T('내 일일보고', 'My daily report')) + '</b> · ' + esc(it.name) +
                f(T('한 일:', 'Done:'), it.note, '#222') + f(T('할 일:', 'To do:'), it.next, '#1971c2') + f(T('막힌 일:', 'Blocked:'), it.issue, '#b1432f') + '</div>';
        }).join('');
    }
    function scanText() {
        if (_scan.busy) return '⏳ ' + T('내 프로젝트 업무를 모으는 중… ', 'Gathering tasks… ') + _scan.done + ' / ' + _scan.total;
        if (!_tasks) return '';
        return T('업무 ', 'Tasks ') + _tasks.length + T('건에서', '') + (_scan.errs && _scan.errs.length ? ' · ⚠️ ' + T('못 읽은 프로젝트 ', 'unreadable ') + _scan.errs.length : '');
    }
    function detailHtml() {
        if (_loadErr && !_who) return '<div style="color:#b1432f; padding:20px;">⚠️ ' + esc(_loadErr) + '</div>';
        var b = cur();
        if (!b) return '<div style="color:#888; font-size:12.5px; padding:30px 10px; text-align:center; line-height:1.8;">' +
            esc(_who ? T('왼쪽에서 묶음을 고르세요.', 'Pick a bundle on the left.') : T('왼쪽에서 묶음을 고르거나 ＋ 새 묶음을 만드세요.', 'Pick a bundle on the left or create a new one.')) + '<br>' +
            '<span style="font-size:11.5px;">' + esc(T('조건(기간·종류·코드…)을 고르면 업무가 저절로 모이고, 아닌 것만 ✕ 로 빼면 됩니다.', 'Pick conditions; matching tasks gather by themselves — remove the odd ones with ✕.')) + '</span></div>';
        var mem = membersOf(b);
        var nNew = (b.seen || []).length ? mem.filter(function (m) { return (b.seen || []).indexOf(m.t.id) < 0; }).length : 0;
        var form = headFormHtml(b) + jiraRowHtml(b, mem) + ruleBarHtml(b);
        if (_who) form = '<fieldset disabled style="border:0; padding:0; margin:0; min-width:0;">' + form + '</fieldset>';
        return form +
            '<div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">' +
              '<button onclick="window._wbView(\'list\')" style="' + pill(_view === 'list') + '">' + esc(T('업무 ', 'Tasks ') + mem.length) + '</button>' +
              '<button onclick="window._wbView(\'flow\')" style="' + pill(_view === 'flow') + '">' + esc(T('흐름(날짜순)', 'Flow')) + '</button>' +
              (nNew ? '<span style="color:#e03131; font-size:11px; font-weight:bold;">' + esc(T('새로 들어옴 ' + nNew, nNew + ' new')) + '</span>' : '') +
              '<span id="wb-scan" style="font-size:11px; color:#888; margin-left:6px;">' + esc(scanText()) + '</span>' +
              '<span style="flex:1;"></span>' +
              '<button onclick="window._wbRescan()" title="' + esc(T('프로젝트 업무를 다시 모은다', 'Gather again')) + '" style="' + btnSt() + '">🔄</button>' +
            '</div>' +
            linkPanelHtml(b, mem) +
            '<div id="wb-body" style="flex:1 1 auto; min-height:0; overflow:auto;">' + (_view === 'flow' ? flowHtml(b, mem) : membersTableHtml(b, mem)) + '</div>';
    }
    function paintScan() { var s = document.getElementById('wb-scan'); if (s) s.textContent = scanText(); }
    function paintSave() {
        var s = document.getElementById('wb-save');
        if (!s) return;
        s.textContent = _saveState === 'saving' ? T('저장 중…', 'Saving…') : _saveState === 'saved' ? T('저장됨', 'Saved') : _saveState === 'dirty' ? T('저장 대기', 'Pending') : _saveState === 'err' ? T('⚠️ 저장 실패', '⚠️ Save failed') : '';
    }
    function paint() {
        var l = document.getElementById('wb-list'), d = document.getElementById('wb-detail');
        if (l) l.innerHTML = listHtml();
        if (d) d.innerHTML = detailHtml();
        markSeen();
    }
    function markSeen() {
        var b = cur();
        if (_who || !b || !_tasks || _scan.busy) return;
        var ids = membersOf(b).map(function (m) { return m.t.id; });
        var seen = b.seen || [];
        if (ids.length === seen.length && ids.every(function (x) { return seen.indexOf(x) >= 0; })) return;
        b.seen = ids; saveSoon();
    }

    function render() {
        var wrap = document.getElementById('wb-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'wb-modal';
            wrap.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9380; pointer-events:none; background:none;';
            document.body.appendChild(wrap);
        }
        wrap.innerHTML =
'<div id="wb-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(1100px,95vw); height:86vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
  '<div id="wb-drag" style="flex-shrink:0; padding:13px 18px; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:grab; user-select:none;">' +
    '<span>📦 ' + esc(T('업무 묶음', 'Work bundles')) + ' <span id="wb-save" style="margin-left:8px; font-size:11px; font-weight:normal; opacity:.75;"></span></span>' +
    '<button onclick="window.wbClose()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button>' +
  '</div>' +
  '<div style="flex:1; min-height:0; display:flex; gap:10px; padding:10px 14px;">' +
    '<div id="wb-list" style="flex:0 0 200px; overflow-y:auto;"></div>' +
    '<div id="wb-detail" style="flex:1 1 auto; min-width:0; display:flex; flex-direction:column;"></div>' +
  '</div>' +
'</div>';
        wrap.style.display = 'flex';
        paint(); paintSave();
        if (window._makeDraggable) window._makeDraggable('wb-box', 'wb-drag');
        if (window.bringModalToFront) window.bringModalToFront('wb-modal');
    }

    // ── 동작 ──────────────────────────────────────────────────────────────────
    window.wbOpen = async function () {
        render();
        if (!_people) loadPeople();
        if (!_doc) { await load(); if (!_sel && _doc && _doc.bundles.length) _sel = _doc.bundles[0].id; paint(); }
        collectTasks(false);
    };
    window.wbClose = function () { var m = document.getElementById('wb-modal'); if (m) m.style.display = 'none'; if (_saveState === 'dirty') saveNow(); };
    function isOpen() { var m = document.getElementById('wb-modal'); return !!m && getComputedStyle(m).display !== 'none'; }
    window.wbToggle = function () { if (isOpen()) { window.wbClose(); return; } return window.wbOpen(); };
    window._wbSelect = function (id) { _sel = id; _linkFor = null; paint(); };
    window._wbNew = function () {
        if (_who) return;
        if (!_doc) { toast(_loadErr || T('내 묶음 파일을 아직 못 읽었습니다.', 'Bundles not loaded.'), 'warning'); return; }
        var b = { id: newId(), title: '', goal: '', stage: '', due: '', status: '진행', rule: {}, include: [], exclude: [], seen: [], jira: [], createdAt: new Date().toISOString() };
        _doc.bundles.unshift(b); _sel = b.id; _linkFor = null; _view = 'list';
        saveSoon(); paint();
        var inp = document.querySelector('#wb-detail input'); if (inp) inp.focus();
    };
    window._wbDelete = function () {
        if (_who) return; var b = cur(); if (!b) return;
        if (!confirm(T('이 묶음을 지울까요? 묶여 있던 업무(간트·일일보고)는 그대로 남습니다.', 'Delete this bundle? Tasks stay as they are.'))) return;
        _doc.bundles = _doc.bundles.filter(function (x) { return x.id !== b.id; });
        _sel = _doc.bundles[0] ? _doc.bundles[0].id : null; saveSoon(); paint();
    };
    window._wbField = function (k, v) { if (_who) return; var b = cur(); if (!b) return; b[k] = String(v || '').trim(); b.updatedAt = new Date().toISOString(); saveSoon(); paint(); };
    window._wbRuleSet = function (k, v) { if (_who) return; var b = cur(); if (!b) return; (b.rule = b.rule || {})[k] = v; b.updatedAt = new Date().toISOString(); saveSoon(); paint(); };
    window._wbRuleStage = function (s) {
        if (_who) return; var b = cur(); if (!b) return; var r = b.rule = b.rule || {}; var a = r.stages = r.stages || [];
        var i = a.indexOf(s); if (i >= 0) a.splice(i, 1); else a.push(s);
        saveSoon(); paint();
    };
    window._wbRuleClear = function () { if (_who) return; var b = cur(); if (!b) return; b.rule = {}; saveSoon(); paint(); };
    window._wbView = function (v) {
        _view = v; paint();
        if (v === 'flow' && !_flowDaily) loadFlowDaily().then(function () { if (_view === 'flow') paint(); });
    };
    window._wbRescan = function () { collectTasks(true); };
    /** 하네스용 — 읽어 둔 것을 버려 다음 열기에서 파일부터 다시 읽게 한다(화면 동작과 무관). */
    window._wbReset = function () { _doc = null; _tasks = null; _tasksAt = 0; _sel = null; _linkFor = null; _flowDaily = null; _view = 'list'; _idx = null; _bg = 0; _who = ''; _whoDoc = null; _people = null; _scope = 'mine'; _jira = {}; };
    function taskById(id) { return (_tasks || []).filter(function (t) { return t.id === id; })[0]; }
    window._wbExclude = function (id) {
        if (_who) return; var b = cur(), t = taskById(id); if (!b || !t) return;
        (b.exclude = b.exclude || []).push(refOf(t));
        b.include = (b.include || []).filter(function (r) { return !sameRef(r, t); });
        saveSoon(); paint();
    };
    window._wbLink = function (id) { _linkFor = id || null; paint(); };
    window._wbLinkAt = function (n) { var m = (window._wbMem || [])[n]; if (m) window._wbLink(m.t.id); };
    window._wbExcludeAt = function (n) { var m = (window._wbMem || [])[n]; if (m) window._wbExclude(m.t.id); };
    window._wbAddLinked = function (i) {
        if (_who) return; var b = cur(); if (!b) return;
        var list = window._wbLinkCand || [];
        (i < 0 ? list : [list[i]]).forEach(function (l) {
            if (!l) return;
            b.exclude = (b.exclude || []).filter(function (r) { return !sameRef(r, l.t); });
            if (!(b.include || []).some(function (r) { return sameRef(r, l.t); })) (b.include = b.include || []).push(refOf(l.t, l.why[0].split(':')[0]));
        });
        if (i < 0) _linkFor = null;
        saveSoon(); paint();
    };
    /** 흐름 보기 — 내 일일보고(최근 P.flowMonths 달). 목록 1콜 + 그 달 내 파일만 읽는다. */
    async function loadFlowDaily() {
        _flowDaily = [];
        var k = _who || myKey(); if (!k || !window.dailyLoadMonth || !window.dailyLoad) return;
        var now = new Date();
        for (var mi = 0; mi < P.flowMonths; mi++) {
            var d = new Date(now.getFullYear(), now.getMonth() - mi, 1);
            var ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
            try {
                var by = await window.dailyLoadMonth(ds);
                var mine = Object.keys(by || {}).filter(function (x) { return x.toLowerCase() === k.toLowerCase(); })[0];
                var dates = mine ? Object.keys(by[mine]) : [];
                for (var j = 0; j < dates.length; j++) {
                    try { var doc = await window.dailyLoad(dates[j], mine); if (doc) { if (!doc.date) doc.date = dates[j]; _flowDaily.push(doc); } } catch (e) { /* 한 날짜 실패는 건너뛴다 */ }
                }
            } catch (e) { /* 그 달 목록 실패 — 다른 달은 계속 */ }
        }
    }

    // ══ 2단계 — 다른 표(일일보고·프로젝트 리뷰)에서 묶음 보이기·거르기·📦 묶기 · JIRA · 팀원 묶음 ══════════
    // ⚠️ 표마다 따로 만들지 않는다 — 표는 `wbCellHtml(프로젝트, 업무명)`·`wbFilterCol(…)` 두 개만 부른다.
    //    묶음 판정은 위 membersOf 한 곳(조건 ∪ 넣은 것 − 뺀 것). 업무는 **프로젝트 + 업무 이름**으로 맞춘다(표의 행엔 _rowUid 가 없다).
    var _idx = null, _bg = 0, _notifyT = null;
    function pnKey(p, n) { return String(p || '').replace(/\.json$/i, '').trim() + '\u0001' + String(n || '').trim(); }
    function buildIdx() {
        _idx = {};
        if (!_doc || !_tasks) return _idx;
        (_doc.bundles || []).forEach(function (b) {
            membersOf(b).forEach(function (m) { var k = pnKey(m.t.p, m.t.n); (_idx[k] = _idx[k] || []).push(b); });
        });
        return _idx;
    }
    /** 표가 처음 그려질 때 한 번 — 내 묶음 파일을 읽고, 묶음이 하나라도 있을 때만 업무를 모은다(묶음이 없으면 훑지 않는다). */
    async function ensureBg() {
        if (_bg) return;
        _bg = 1;
        try {
            if (!_doc) await load();
            if (_doc && (_doc.bundles || []).length && !_tasks) await collectTasks(false);
        } catch (e) { /* 표는 묶음 없이도 그려진다 */ }
        _bg = 2; _idx = null; notifyTables();
    }
    /** 내 묶음이 바뀌면(넣기·빼기·조건·업무 다시 모음) 열려 있는 표를 다시 그린다. 짧게 모아 한 번. */
    function notifyTables() {
        clearTimeout(_notifyT);
        _notifyT = setTimeout(function () {
            if (typeof window._dailyRepaint === 'function') { try { window._dailyRepaint(); } catch (e) { /* 다른 표는 계속 */ } }
            var ps = document.getElementById('tab-psummary');
            if (ps && ps.classList.contains('active') && window._renderAiProjectSummaryBody) { try { window._renderAiProjectSummaryBody(); } catch (e) { /* 무시 */ } }
        }, 120);
    }
    /** 이 업무가 든 내 묶음들. 아직 못 읽었으면 [] 를 주고 뒤에서 읽는다(다 읽으면 표를 다시 그린다). */
    window.wbTagsOf = function (p, n) {
        if (_bg !== 2) { ensureBg(); if (!_doc || !_tasks) return []; }
        if (!_idx) buildIdx();
        return (_idx && _idx[pnKey(p, n)]) || [];
    };
    var _reg = {}, _regArr = [];
    function regId(p, n) {
        var k = pnKey(p, n);
        if (_reg[k] == null) { _reg[k] = _regArr.length; _regArr.push({ p: String(p || '').replace(/\.json$/i, '').trim(), n: String(n || '').trim() }); }
        return _reg[k];
    }
    /** 업무 칸 꼬리 — 든 묶음 이름표(누르면 그 묶음 열기) + 📦 단추(묶음에 넣기·빼기). onclick 엔 이름을 안 싣고 자리 번호만(따옴표 사고 방지). */
    window.wbCellHtml = function (p, n) {
        if (!p || !n) return '';
        var tags = window.wbTagsOf(p, n), rid = regId(p, n);
        var badge = window._uiBadgeStyle ? window._uiBadgeStyle() : '';
        return tags.map(function (b) {
            return ' <span class="wb-tag" onclick="event.stopPropagation(); window.wbOpenBundle(\'' + b.id + '\')" title="' + esc(T('업무 묶음 — 눌러서 열기', 'Work bundle — click to open')) + '" style="' + badge +
                ' cursor:pointer; background:#f3f0ff; color:#5f3dc4; border:1px solid #d0bfff; max-width:140px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; vertical-align:middle;">📦 ' + esc(b.title || T('(이름 없음)', '(untitled)')) + '</span>';
        }).join('') +
            ' <span class="wb-pick-btn" onclick="event.stopPropagation(); window.wbPick(event, ' + rid + ')" title="' + esc(T('업무 묶음에 넣기·빼기', 'Add to / remove from a work bundle')) + '" style="cursor:pointer; opacity:' + (tags.length ? '.9' : '.45') + '; font-size:11px;">📦</span>';
    };
    /** 표 엔진의 거르기 상자(칸 없이) — members(row) → [[프로젝트, 업무명], …](묶음 대표 줄이면 안의 업무 전부). */
    window.wbFilterCol = function (members) {
        return { id: 'wb', label: T('묶음', 'Bundle'), minOpts: 1, opt: function (r) {
            var out = [];
            (members(r) || []).forEach(function (pn) { window.wbTagsOf(pn[0], pn[1]).forEach(function (b) { var t = b.title || T('(이름 없음)', '(untitled)'); if (out.indexOf(t) < 0) out.push(t); }); });
            return out;
        } };
    };
    window.wbOpenBundle = function (id) { closePick(); _who = ''; _sel = id; _linkFor = null; _view = 'list'; return window.wbOpen(); };

    // ── 📦 고르기 창 — 내 묶음마다 ✓ 넣기/빼기, 새 묶음 ──
    function closePick() { var x = document.getElementById('wb-pick-pop'); if (x) x.remove(); document.removeEventListener('mousedown', onPickOutside, true); }
    function onPickOutside(e) { var x = document.getElementById('wb-pick-pop'); if (x && !x.contains(e.target)) closePick(); }
    window.wbPick = async function (ev, rid) {
        closePick();
        var pn = _regArr[rid]; if (!pn) return;
        var x0 = ev ? ev.clientX : 200, y0 = ev ? ev.clientY : 200;
        if (!_doc) await load();
        if (!_doc) { toast(_loadErr || T('내 묶음 파일을 못 읽었습니다.', 'Bundles not loaded.'), 'warning'); return; }
        if (!_tasks && !_scan.busy) collectTasks(false);
        var pop = document.createElement('div');
        pop.id = 'wb-pick-pop';
        pop.style.cssText = 'position:fixed; z-index:99990; background:#fff; border:1px solid #ced4da; border-radius:8px; padding:6px; box-shadow:0 4px 14px rgba(0,0,0,.15); min-width:220px; max-width:320px; max-height:60vh; overflow-y:auto; font-size:12.5px;';
        var tags = window.wbTagsOf(pn.p, pn.n);
        var item = 'display:flex; gap:6px; align-items:center; padding:7px 10px; border-radius:6px; cursor:pointer;';
        pop.innerHTML = '<div style="padding:4px 10px 6px; color:#888; font-size:11px; border-bottom:1px solid #eee; margin-bottom:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(pn.p + ' · ' + pn.n) + '">📦 ' + esc(pn.n) + '</div>' +
            (_doc.bundles || []).map(function (b, i) {
                var on = tags.indexOf(b) >= 0;
                return '<div data-wb-i="' + i + '" style="' + item + '" onmouseover="this.style.background=\'#f3f0ff\'" onmouseout="this.style.background=\'\'">' +
                    '<span style="width:14px; color:#5f3dc4; font-weight:bold;">' + (on ? '✓' : '') + '</span>' +
                    '<span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + esc(b.title || T('(이름 없음)', '(untitled)')) + '</span>' +
                    (b.stage ? '<span style="color:#888; font-size:11px;">' + esc(b.stage) + '</span>' : '') + '</div>';
            }).join('') +
            '<div data-wb-i="new" style="' + item + ' color:var(--ui-accent, #00707d); border-top:1px solid #eee; margin-top:4px;" onmouseover="this.style.background=\'#f3f0ff\'" onmouseout="this.style.background=\'\'">＋ ' + esc(T('이 업무로 새 묶음', 'New bundle from this task')) + '</div>';
        pop.onclick = function (e) {
            var el = e.target.closest('[data-wb-i]'); if (!el) return;
            var v = el.getAttribute('data-wb-i');
            if (v === 'new') window.wbNewFromTask(pn.p, pn.n); else window.wbToggleTask(+v, pn.p, pn.n);
            closePick();
        };
        document.body.appendChild(pop);
        var r = pop.getBoundingClientRect();
        pop.style.left = Math.max(4, Math.min(x0, window.innerWidth - r.width - 8)) + 'px';
        pop.style.top = Math.max(4, Math.min(y0 + 6, window.innerHeight - r.height - 8)) + 'px';
        setTimeout(function () { document.addEventListener('mousedown', onPickOutside, true); }, 0);
    };
    function taskRefPN(p, n) {
        var t = (_tasks || []).filter(function (x) { return x.p === p && x.n === n; })[0];
        return t || { p: p, u: '', n: n, id: p + '\u0001n:' + n };
    }
    /** 묶음 i(내 목록 자리)에 이 업무를 넣거나 뺀다. 조건으로 들어온 업무를 빼면 ✕ 와 같다(다시 안 들어온다). */
    window.wbToggleTask = function (i, p, n) {
        var b = _doc && _doc.bundles[i]; if (!b) return;
        var t = taskRefPN(p, n), inB = window.wbTagsOf(p, n).indexOf(b) >= 0;
        if (inB) {
            b.include = (b.include || []).filter(function (r) { return !sameRef(r, t); });
            // 조건으로 들어온 업무면 ✕ 와 같게 '뺀 것' 으로 기억(안 그러면 조건이 바로 다시 넣는다). t.codes 가 없으면 모아 둔 업무가 아니다 — 조건 판정 불가
            if (t.codes && !ruleEmpty(b.rule) && matchRule(t, b.rule)) (b.exclude = b.exclude || []).push(refOf(t));
            toast('📦 ' + T('"' + (b.title || '') + '" 에서 뺐습니다', 'Removed from "' + (b.title || '') + '"'), 'info');
        } else {
            b.exclude = (b.exclude || []).filter(function (r) { return !sameRef(r, t); });
            if (!(b.include || []).some(function (r) { return sameRef(r, t); })) (b.include = b.include || []).push(refOf(t, 'manual'));
            toast('📦 ' + T('"' + (b.title || '') + '" 에 넣었습니다', 'Added to "' + (b.title || '') + '"'), 'success');
        }
        b.updatedAt = new Date().toISOString();
        saveSoon(); paint();
    };
    window.wbNewFromTask = function (p, n) {
        if (!_doc) return;
        var t = taskRefPN(p, n);
        var b = { id: newId(), title: n, goal: '', stage: t.stageCode || '', due: '', status: '진행', rule: {}, include: [refOf(t, 'manual')], exclude: [], seen: [], jira: [], createdAt: new Date().toISOString() };
        _doc.bundles.unshift(b);
        saveSoon(); paint();
        toast('📦 ' + T('새 묶음 "' + n + '" 을 만들었습니다 — 하단 바 업무 묶음에서 조건을 더 고를 수 있습니다', 'Created "' + n + '"'), 'success', 5000);
    };

    // ── 🎫 JIRA 연결 — 묶음에 이슈 번호를 달고 상태를 본다(읽기만, 로그인은 시도하지 않는다) ──
    var JIRA_BASE = 'http://127.0.0.1:5000', JIRA_TTL = 10 * 60 * 1000;
    var _jira = {};   // key → { at, ok, status, summary, msg } | { busy }
    function jiraStatusColor(name) {
        var s = String(name || '').toLowerCase();
        if (/closed|done|complete|resolved|해결|완료|종료/.test(s)) return ['#e6f4ea', '#1f7a3d'];
        if (/progress|진행/.test(s)) return ['#fff4e0', '#8b5a00'];
        if (/reopen|재오픈/.test(s)) return ['#fdecea', '#a3281c'];
        return ['#eef1f4', '#555'];
    }
    async function jiraLoad(keys) {
        var todo = keys.filter(function (k) { var c = _jira[k]; return !c || (!c.busy && Date.now() - c.at > JIRA_TTL); });
        if (!todo.length) return;
        todo.forEach(function (k) { _jira[k] = { busy: true }; });
        // ⚠️ 키마다 따로 — `key in (…)` 은 없는 키 하나로 전체가 400(js/70 실측)
        await Promise.all(todo.map(async function (k) {
            try {
                var r = await fetch(JIRA_BASE + '/jira/issue/' + encodeURIComponent(k));
                var d = await r.json();
                _jira[k] = (d && d.ok !== false && d.issue)
                    ? { at: Date.now(), ok: true, status: d.issue.status || '', summary: d.issue.summary || '', assignee: d.issue.assignee || '' }
                    : { at: Date.now(), ok: false, msg: (d && d.message) || 'failed' };
            } catch (e) { _jira[k] = { at: Date.now(), ok: false, msg: e.message }; }
        }));
        paint();
    }
    function jiraRowHtml(b, mem) {
        var keys = b.jira || [];
        if (keys.length) jiraLoad(keys);
        var chips = keys.map(function (k, i) {
            var c = _jira[k] || {}, col = jiraStatusColor(c.status);
            var tip = c.ok ? (c.summary + (c.assignee ? ' · ' + c.assignee : '')) : (c.busy || !c.at ? T('읽는 중…', 'Loading…') : T('JIRA 를 못 읽었습니다 — JIRA 탭에서 로그인했는지 보세요: ', 'Could not read JIRA: ') + (c.msg || ''));
            return '<span data-wb-jira="' + esc(k) + '" data-wb-jira-state="' + (c.ok ? 'ok' : c.ok === false ? 'err' : 'wait') + '" style="display:inline-flex; align-items:center; gap:3px; border:1px solid #c5d6ea; border-radius:10px; padding:0 4px 0 8px; height:20px; font-size:11.5px; background:#fff; max-width:320px;">' +
                '<span onclick="window._jiraOpenIssueModal && window._jiraOpenIssueModal(\'' + esc(k) + '\')" title="' + esc(tip) + '" style="cursor:pointer; color:#1971c2; font-weight:bold; white-space:nowrap;">🎫 ' + esc(k) + '</span>' +
                (c.ok ? '<span style="background:' + col[0] + '; color:' + col[1] + '; border-radius:8px; padding:0 6px; font-size:10.5px; white-space:nowrap;">' + esc(c.status || '?') + '</span>' +
                        '<span style="color:#555; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0;" title="' + esc(tip) + '">' + esc(c.summary) + '</span>'
                      : '<span style="color:#aaa; font-size:10.5px;">' + (c.ok === false ? '⚠️' : '…') + '</span>') +
                (_who ? '' : '<span onclick="window._wbJiraDel(' + i + ')" title="' + esc(T('연결 끊기(JIRA 이슈는 그대로)', 'Unlink')) + '" style="cursor:pointer; color:#b1432f; padding:0 2px;">✕</span>') +
                '</span>';
        }).join(' ');
        // 묶음 업무 글에 나온 번호 — 사람이 누르면 연결(저절로 달지 않는다)
        var seen = {}, sug = [];
        mem.forEach(function (m) { m.t.jira.forEach(function (k) { if (keys.indexOf(k) < 0 && !seen[k]) { seen[k] = 1; sug.push(k); } }); });
        return '<div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">' +
            '<span style="font-size:11px; color:#888; white-space:nowrap;">JIRA</span>' + chips +
            (_who ? '' : '<input id="wb-jira-in" placeholder="' + esc(T('이슈 번호 예: GABJO-7', 'Issue key')) + '" onkeydown="if(event.key===\'Enter\'){window._wbJiraAdd(this.value);}" style="' + inpSt() + ' width:130px;">' +
                         '<button onclick="window._wbJiraAdd(document.getElementById(\'wb-jira-in\').value)" title="' + esc(T('이 묶음에 JIRA 이슈 연결', 'Link a JIRA issue')) + '" style="' + btnSt() + '">＋</button>') +
            (sug.length && !_who ? '<span style="font-size:11px; color:#888; margin-left:4px;">' + esc(T('업무에 나온 번호', 'Mentioned')) + '</span>' +
                sug.slice(0, 6).map(function (k) { return '<button onclick="window._wbJiraAdd(\'' + esc(k) + '\')" title="' + esc(T('눌러서 연결', 'Click to link')) + '" style="' + pill(false) + '">＋ ' + esc(k) + '</button>'; }).join('') : '') +
            '</div>';
    }
    window._wbJiraAdd = function (v) {
        if (_who) return; var b = cur(); if (!b) return;
        var k = String(v || '').trim().toUpperCase();
        if (!new RegExp('^' + P.jiraRe.source.replace(/\\b/g, '') + '$').test(k)) { toast(T('JIRA 이슈 번호 모양이 아닙니다 — 예: GABJO-7', 'Not a JIRA key — e.g. GABJO-7'), 'warning'); return; }
        var a = b.jira = b.jira || [];
        if (a.indexOf(k) < 0) a.push(k);
        b.updatedAt = new Date().toISOString(); saveSoon(); paint();
    };
    window._wbJiraDel = function (i) { if (_who) return; var b = cur(); if (!b) return; (b.jira || []).splice(i, 1); saveSoon(); paint(); };

    // ── 👀 팀원 묶음 보기(읽기 전용) — 사람마다 파일 하나라 목록 1콜 + 그 사람 파일 1콜 ──
    async function loadPeople() {
        _people = [];
        try {
            var items = await window.nasAppFile.list(P.dir);
            var roster = [];
            try { roster = (window.dailyLoadRoster ? await window.dailyLoadRoster() : []) || []; } catch (e) { /* 이름 없이 계정으로 */ }
            var me = String(myKey() || '').toLowerCase();
            _people = (items || []).map(function (it) { return String((it && it.name) || ''); })
                .filter(function (n) { return /\.json$/i.test(n); })
                .map(function (n) { var k = n.replace(/\.json$/i, ''); var m = roster.filter(function (x) { return String(x.key || '').toLowerCase() === k.toLowerCase(); })[0]; return { key: k, name: (m && m.name) || k }; })
                .filter(function (x) { return x.key.toLowerCase() !== me; })
                .sort(function (a, b) { return a.name < b.name ? -1 : 1; });
        } catch (e) { _people = []; }
        paint();
    }
    function whoSelHtml() {
        if (!_people || !_people.length) return '';
        return '<select onchange="window._wbWho(this.value)" title="' + esc(T('누구의 묶음을 볼까', 'Whose bundles')) + '" style="' + selSt(!!_who) + ' width:100%; max-width:none; margin-bottom:6px;">' +
            '<option value="">' + esc(T('📦 내 묶음', '📦 My bundles')) + '</option>' +
            _people.map(function (p) { return '<option value="' + esc(p.key) + '"' + (p.key === _who ? ' selected' : '') + '>👀 ' + esc(p.name) + '</option>'; }).join('') + '</select>';
    }
    window._wbWho = async function (key) {
        _who = String(key || ''); _whoDoc = null; _whoErr = ''; _sel = null; _linkFor = null; _flowDaily = null; _view = 'list';
        if (_who) {
            try {
                var d = await window.nasAppFile.get(relOf(_who), { json: true });
                _whoDoc = (d && Array.isArray(d.bundles)) ? d : { bundles: [] };
            } catch (e) { _whoDoc = { bundles: [] }; _whoErr = T('그 사람 묶음을 읽지 못했습니다: ', 'Could not read: ') + e.message; }
            if (_whoDoc.bundles[0]) _sel = _whoDoc.bundles[0].id;
            // 그 사람 프로젝트가 내 것이 아닐 수 있다 — 팀 프로젝트까지 모은다(한 번)
            if (_scope !== 'team') { _scope = 'team'; paint(); collectTasks(true); return; }
        } else if (_doc && _doc.bundles[0]) _sel = _doc.bundles[0].id;
        paint();
    };

    // ── 입구: 하단 바 고정 칩 ────────────────────
    // ⚠️ 여백 맞춤(MODAL_FIT_WIDE)에는 넣지 않는다 — 오른쪽 절반(1366px 화면에서 ≈600px)에선 9칸 표가 짓눌려 업무 칸이 한 글자 폭이 됐다(실측). 가운데 넓은 창으로 연다.
    if (Array.isArray(window.MODAL_MIN_AS_CLOSE) && window.MODAL_MIN_AS_CLOSE.indexOf('wb-box') < 0) window.MODAL_MIN_AS_CLOSE.push('wb-box');
    function init() {
        // ⚠️ 일일 보고 헤더에 단추를 두지 않는다 — 1366px 에서 헤더가 넘쳐 다른 단추 글자가 세로로 깨졌다(실측). 입구는 하단 바 칩 하나.
        if (window._taskbarLauncher) {
            window._taskbarLauncher({ id: 'wb', label: T('업무 묶음', 'Work bundles'), ti: 'packages', isOpen: isOpen, toggle: function () { return window.wbToggle(); } });
            var watch = function () {
                var m = document.getElementById('wb-modal');
                if (m && !m._mtlObs) {
                    m._mtlObs = new MutationObserver(function () { var c = document.getElementById('mtl-wb'); if (c && c._mtlRefresh) c._mtlRefresh(); });
                    m._mtlObs.observe(m, { attributes: true, attributeFilter: ['style', 'class'] });
                }
            };
            new MutationObserver(watch).observe(document.body, { childList: true });
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(init, 480); });
    else setTimeout(init, 480);
})();
