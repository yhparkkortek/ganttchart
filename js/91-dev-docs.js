/* 📝 개발발의서 · 설계입력기준서 — Document 서식 2개 (2026-12-02 사용자 요청)
 *
 *  "개발의뢰서가 접수되면 작성하는 문서" — 영업이 그룹웨어로 올린 **개발의뢰서**(결재 문서)를 받으면 PM 이
 *  모델(UPPER·LOWER·TOPPER …)마다 **개발발의서(.xlsx)** 와 **설계입력기준서(.docx)** 를 쓴다
 *  (연구개발과제 발의서 결재에 둘을 첨부한다 — gw_bridge `approval_dev_plan` 이 그 엑셀을 읽는다).
 *
 *  · 화면은 js/67 Document 페이지 엔진 그대로(서식 데이터 `DOC_FORMS` 에 둘을 더한다) — 모델(제품구분자)마다 문서가 따로다.
 *  · 값: Summary(프로젝트·일정·멤버·개요) · Customer SPEC · 주요자재 · 주소록(직급·부서) · **개발의뢰서**.
 *    개발의뢰서는 [📂 불러오기]로 그룹웨어에서 저장한 의뢰서(.html)를 읽어 **프로젝트에 한 번**(`tabData.devRequest`)
 *    — 세 모델·두 문서가 같이 쓴다(예상판매가처럼 모델별로 적힌 값은 지금 모델 몫만 고른다, `DEV_REQ_UNIT_ALIAS`).
 *  · 💾 원본저장 = 실제 양식 그대로(백엔드 `/doc/xlsx-fill` · `/doc/docx-fill`, 양식은 `tools/build-dev-docs-templates.py`).
 *    어느 칸에 무엇을 쓰는지는 아래 데이터(`DEV_DOC_XLSX`·`DI_DOCX`) 한 곳 — 📊 엑셀 저장(기본 DATA)은 js/67 이 그대로.
 *  · AI 0회.
 */
(function () {
    'use strict';
    var BACKEND = window.BACKEND_URL || 'http://127.0.0.1:5000';
    var _t = window._t || function (ko) { return ko; };
    var _toast = function (m, k) { if (window.showToast) window.showToast(m, k || 'info'); };
    var _norm = function (s) { return String(s == null ? '' : s).replace(/[\s* ]+/g, '').toLowerCase(); };
    var _str = function (v) { return String(v == null ? '' : v).trim(); };
    var _pad = function (n) { return (n < 10 ? '0' : '') + n; };

    // ── 데이터 ─────────────────────────────────────────────────────────────────────
    // 모델 이름 ↔ 의뢰서에 적힌 줄임말(예상판매가 'UPR $269 / LWR $324 / TPR $343' 에서 지금 모델 몫만 고른다)
    window.DEV_REQ_UNIT_ALIAS = window.DEV_REQ_UNIT_ALIAS || {
        UPR: ['UPR', 'UPPER', 'TVD', 'UP'],
        LWR: ['LWR', 'LOWER', 'MVD', 'MAIN', 'LOW'],
        TPR: ['TPR', 'TOPPER', 'TOP']
    };
    // 특징 및 요구사항 · 2.1.2 Electrical Spec 글머리 — Customer SPEC 줄 이름(앞쪽이 먼저)
    window.DEV_FEATURE_LINES = window.DEV_FEATURE_LINES || [
        { label: 'Input Signal', spec: ['Video input', 'Input Signal'] },
        { label: 'Panel', spec: ['Panel'], req: ['모델명'] },
        { label: 'Resolution', spec: ['Number of Pixel', 'Native Resolution', 'Resolution'], req: ['해상도'] },
        { label: 'Viewing Angle', spec: ['Viewing Angle (typ.)', 'Viewing Angle'] },
        { label: 'White Luminance', spec: ['Brightness(Centre. Min)', 'Brightness', 'Luminance'], req: ['밝기기타사양'] },
        { label: 'Color Temperature', spec: ['Color Temperature(K)', 'Color Temp'] },
        { label: 'Color Coordinate', spec: ['Color coordinate(x/y)'] },
        { label: 'Contrast Ratio', spec: ['Contrast Ratio'] },
        { label: 'Color Gamut', spec: ['Color Gamut'], req: ['색좌표기타사양'] }
    ];   // req = Customer SPEC 에 없을 때 개발의뢰서 칸(js 열쇠 — 공백·* 뺀 소문자)
    // 1.2 규격 인증 — 양식 기본 줄(공통 규격 이름 — 프로젝트마다 고친다)
    window.DI_COMPLIANCE_DEFAULTS = window.DI_COMPLIANCE_DEFAULTS || [
        ['CB safety', 'CB IEC62368-1 (with EN62368-1 Latest)'],
        ['CE EMC / FCC', 'EN55032/24/35'],
        ['RoHS', 'Directive/2015/863/EU'],
        ['cUL(US)', 'UL/CSA 62368-1']
    ];

    // ── 개발의뢰서(그룹웨어 저장 .html) 읽기 — 라벨 칸·값 칸 짝 ──────────────────────
    //   ⚠️ 체크 칸은 고른 것만(`data-select-option="true"`) · 글 칸은 data-value · 머리글만 있는 줄(패널 '모델명/SUFFIX 명')은
    //      다음 줄의 남는 값 칸에 차례로 붙인다 · 세로로 합친 라벨(rowspan, '패널 종류'·'밝기')은 묶음 이름 · '기타 사양' 은 앞 라벨 꼬리.
    var _cellValue = function (td) {
        var spans = td.querySelectorAll('[data-type]');
        if (!spans.length) return _str(td.textContent);
        var out = [];
        [].forEach.call(spans, function (sp) {
            var ty = sp.getAttribute('data-type');
            if (ty === 'checkbox' || ty === 'radio') {
                if (sp.getAttribute('data-select-option') === 'true') out.push(_str(sp.getAttribute('data-label') || sp.textContent));
            } else if (ty === 'textarea') {
                // 여러 줄 칸 — data-value 엔 줄바꿈이 없다(실측) → 화면 글에서 <br>·문단을 줄로
                var tmp = sp.cloneNode(true);
                [].forEach.call(tmp.querySelectorAll('br'), function (b) { b.replaceWith('\n'); });
                [].forEach.call(tmp.querySelectorAll('p,div'), function (b) { b.append('\n'); });
                // 줄 끝 빈칸은 뗀다 — 저장한 .html 과 그룹웨어 원문이 빈칸 자리만 달랐다(실측)
                var tv = _str(tmp.textContent.split('\n').map(function (l) { return l.replace(/\s+$/, ''); }).join('\n')).replace(/\n{2,}/g, '\n');
                if (!tv) tv = _str(sp.getAttribute('data-value'));
                if (tv) out.push(tv);
            } else {
                var v = sp.getAttribute('data-value');
                v = _str(v == null ? sp.textContent : v);
                if (v) out.push(v);
            }
        });
        return out.join(' / ');
    };
    var _isLabel = function (td) { return /\b(subjectColumn|heiSu120)\b/.test(td.className || ''); };
    var _isValue = function (td) { return /\b(detailColumn|hei120)\b/.test(td.className || ''); };
    window.devRequestParseHtml = function (html) {
        var doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
        var pairs = [], queue = [], seen = {};
        var push = function (label, value) {
            var k = _norm(label).replace(/[*]/g, '');
            if (!k) return;
            seen[k] = (seen[k] || 0) + 1;
            pairs.push({ label: _str(label).replace(/\*/g, ''), key: seen[k] > 1 ? k + '#' + seen[k] : k, value: value });
        };
        var lastMain = '';
        [].forEach.call(doc.querySelectorAll('tr'), function (tr) {
            if (tr.querySelector('tr')) return;          // 바깥 표 줄은 건너뛴다(안쪽 줄에서 본다)
            var pending = null;
            [].forEach.call(tr.children, function (td) {
                if (td.tagName !== 'TD') return;
                var txt = _str(td.textContent).replace(/\s+/g, ' ');
                if (_isLabel(td)) {
                    if (pending && !pending.group) queue.push(pending.label);
                    var group = (+td.getAttribute('rowspan') || 1) > 1 && !/특징/.test(txt) ? true : false;
                    var lab = txt.replace(/\*/g, '').trim();
                    if (/^기타\s*사양$/.test(lab) && lastMain) lab = lastMain + ' 기타 사양';
                    pending = { label: lab, group: group };
                } else if (_isValue(td)) {
                    var v = _cellValue(td);
                    if (pending) {
                        push(pending.label, v);
                        if (!/기타 사양$/.test(pending.label)) lastMain = pending.label;
                        pending = null;
                    } else if (queue.length) {
                        push(queue.shift(), v);
                    }
                }
            });
            if (pending && !pending.group) queue.push(pending.label);
        });
        var map = {};
        pairs.forEach(function (p) { if (!(p.key in map)) map[p.key] = p.value; });
        return { pairs: pairs, map: map, docNo: map['문서번호'] || '', title: map['제목'] || '' };
    };
    var _req = function () { return (window.tabData && window.tabData.devRequest) || null; };
    var _reqGet = function (names) {
        var r = _req();
        if (!r || !r.map) return '';
        for (var i = 0; i < names.length; i++) {
            var v = r.map[_norm(names[i])];
            if (v != null && _str(v)) return _str(v);
        }
        return '';
    };
    var _reqSrc = function (label) {
        var r = _req();
        return r ? _t('개발의뢰서 ▸ ', 'Dev request ▸ ') + label + (r.docNo ? ' (' + r.docNo + ')' : '')
                 : _t('개발의뢰서를 [📂 불러오기]로 읽으면 자동', 'Import the dev request (.html)');
    };
    // 지금 모델의 줄임말(UPR/LWR/TPR) — 제품구분자 → 프로젝트명 끝 낱말 순서로
    var _unitWord = function (ctx) {
        var cands = [window.mcActiveUnit || '', _str((ctx.meta || {}).프로젝트명).split(/[>\/\s]+/).pop()];
        var A = window.DEV_REQ_UNIT_ALIAS || {};
        for (var i = 0; i < cands.length; i++) {
            var c = _str(cands[i]).toUpperCase();
            if (!c) continue;
            for (var k in A) { if (A[k].indexOf(c) >= 0) return k; }
        }
        return '';
    };
    // 'UPR $269 / LWR $324 / TPR $343' → 지금 모델 몫. 모델을 모르거나 나눠 적지 않았으면 통째로.
    var _pickUnitPart = function (ctx, text) {
        var t = _str(text), u = _unitWord(ctx);
        if (!t || !u) return t;
        var A = (window.DEV_REQ_UNIT_ALIAS || {})[u] || [u];
        var parts = t.split(/\s*[\/,]\s*/);
        if (parts.length < 2) return t;
        for (var i = 0; i < parts.length; i++) {
            var m = parts[i].match(/^([A-Za-z]+)\s*[:=]?\s*(.+)$/);
            if (m && A.indexOf(m[1].toUpperCase()) >= 0) return _str(m[2]);
        }
        return t;
    };

    // ── 자동값 훅 `dp:<무엇>` (js/67 `DOC_AUTO_HOOKS`) ─────────────────────────────────
    var _specRow = function (ctx, names) {
        var want = names.map(_norm);
        var row = (ctx.spec || []).filter(function (r) { return want.indexOf(_norm(r.label)) >= 0 && _str(r.value); })[0];
        return row ? { v: _str(row.value), label: row.label } : null;
    };
    var _addrOf = function (name) {
        var ab = (window.tabData && window.tabData.addressBook) || [];
        if (!Array.isArray(ab) || !ab.length) { try { ab = (window.AddressBook && window.AddressBook.load) ? window.AddressBook.load() : []; } catch (e) { ab = []; } }
        var n = _norm(name);
        if (!n) return null;
        var hits = ab.filter(function (p) { return p && _norm(p.name) === n && _str(p.name) !== _str(p.dept); });
        return hits.length === 1 ? hits[0] : null;     // 동명이인이면 고르지 않는다
    };
    var _members = function (ctx) {
        var out = [];
        (window.DOC_MEMBER_ROLES || []).forEach(function (r) {
            var raw = _str((ctx.meta || {})[r.metaKey]);
            if (!raw) return;
            raw.split(/\s*[,/]\s*/).forEach(function (nm) {
                if (!nm) return;
                if (out.some(function (o) { return _norm(o.name) === _norm(nm); })) return;
                var a = _addrOf(nm);
                out.push({ name: nm, role: r.role, metaKey: r.metaKey, dept: a ? _str(a.dept) : '', title: a ? _str(a.title) : '' });
            });
        });
        return out;
    };
    var _ymdOf = function (v) { var m = _str(v).match(/(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : ''; };
    // 🖐️ [2026-12-08 사용자 요청 "고객 사양에 없으면 주요부품에서도 찾아봐줘"] 2.4.1 Touch (Glass) Spec 의 빈 칸은
    //    주요자재 TSP/GLASS 부품의 PARTS 라이브러리(tspglass) 기록에서 — 공급사 = Brand, 강화 = Structure 의 COVER GLASS
    //    토막(예 'COVER GLASS T=3.0 mm Sodalime' → Sodalime), 두께 = Thickness (Tolerance) → 없으면 그 토막의 T=.
    //    훅은 동기라 라이브러리는 세션 캐시(`_epLibCache.tspglass`)만 본다 — 없으면 한 번 받아 두고 다 받으면 다시 그린다.
    var _tgLoading = false;
    var _tgRec = function (ctx) {
        var mat = (ctx.materials || []).filter(function (m) { return /^TSP\s*\/?\s*GLASS/i.test(m.cat || ''); })[0] || null;
        if (!mat) return { mat: null, rec: null };
        var lib = window._epLibCache && window._epLibCache.tspglass;
        if (!lib) {
            if (!_tgLoading && window.loadElecPartLibrary) {
                _tgLoading = true;
                window.loadElecPartLibrary('tspglass').then(function (l) {
                    var tab = document.getElementById('tab-document');
                    if (l && l.items && l.items.length && tab && tab.classList.contains('active') && window._docRender) window._docRender();
                }, function () { /* 못 받으면 주요자재 이름만 */ });
            }
            return { mat: mat, rec: null };
        }
        var names = [];
        if (mat.pn && mat.desc && mat.desc.indexOf(mat.pn) !== 0) names.push(mat.pn + '_' + mat.desc);
        if (mat.desc) names.push(mat.desc);
        if (mat.pn) names.push(mat.pn);
        for (var i = 0; i < names.length; i++) {
            var r = window.findElecPartInLibrary ? window.findElecPartInLibrary(lib, names[i]) : null;
            if (r && r.specs) return { mat: mat, rec: r };
        }
        return { mat: mat, rec: null };
    };
    var _tgNone = function (v) { v = _str(v); return !v || /^[-–—]$|^n\/?a$|^tbd$/i.test(v) ? '' : v; };
    // Structure 에서 커버유리 토막 — '/' 로 나눈 층 중 'COVER GLASS' 또는 'GLASS' 로 시작하는 첫 층
    var _tgCoverLayer = function (rec) {
        var st = _tgNone(rec && rec.specs && rec.specs['Structure']);
        var layers = st.split(/\s*\/\s*/);
        for (var i = 0; i < layers.length; i++) if (/^(COVER\s+)?GLASS\b/i.test(layers[i])) return layers[i];
        return '';
    };
    var TG_GET = {
        // 'Brand / 부품 이름' — 이름은 Customer SPEC 'Touch Sensor' → 라이브러리 Part Name → 주요자재 Description
        supplier: function (ctx, rec, mat) {
            var b = _tgNone(rec && rec.specs && rec.specs['Brand']);
            var ts = _specRow(ctx, ['Touch Sensor', 'TSP/Glass']);
            var n = (ts && ts.v) || _tgNone(rec && window._epPartNameOf ? window._epPartNameOf(rec.specs) : '')
                    || _str(mat && mat.desc).replace(/^\d{6}_/, '');
            return [b, n].filter(Boolean).join(' / ');
        },
        method: function (ctx, rec) { return _tgNone(rec && rec.specs && rec.specs['Touch Type']); },
        transmittance: function (ctx, rec) { return _tgNone(rec && rec.specs && rec.specs['Transmittance']); },
        tempered: function (ctx, rec, mat) {
            var cg = _tgCoverLayer(rec).replace(/^(COVER\s+)?GLASS\b/i, '').replace(/\bT\s*=\s*[\d.]+\s*mm\b/i, '').trim();
            if (cg) return cg;
            var m = _str((rec && rec.specs && rec.specs['Item Description']) || (mat && mat.desc)).match(/^\s*GLASS\s+([A-Z]+)/i);
            return m ? ((window.GLASS_TYPE_WORDS || {})[m[1].toUpperCase()] || '') : '';
        },
        thickness: function (ctx, rec) {
            var t = _tgNone(rec && rec.specs && rec.specs['Thickness (Tolerance)']);
            if (t) return t;
            var m = _tgCoverLayer(rec).match(/\bT\s*=\s*([\d.]+)\s*mm\b/i);
            return m ? m[1] + 'mm' : '';
        }
    };
    var TG_SRC = { supplier: 'Brand', method: 'Touch Type', transmittance: 'Transmittance', tempered: 'Structure (COVER GLASS)', thickness: 'Thickness (Tolerance) · Structure' };
    var _tgValue = function (ctx, what) {
        var t = _tgRec(ctx), fn = TG_GET[what];
        if (!fn || !t.mat) return null;
        var v = fn(ctx, t.rec, t.mat);
        if (!v) return null;
        return { v: v, src: _t('주요부품 ▸ TSP/GLASS ', 'PARTS ▸ TSP/GLASS ') + (t.rec ? '▸ ' + TG_SRC[what] : _t('(주요자재 이름)', '(material name)')) };
    };
    window._diTouchFromParts = _tgValue;   // 하네스용
    window.DOC_AUTO_HOOKS = window.DOC_AUTO_HOOKS || {};
    window.DOC_AUTO_HOOKS.dp = function (ctx, what) {
        var meta = ctx.meta || {}, ov = ctx.overview || {};
        var parts = String(what || '').split(':');
        var kind = parts[0];
        if (kind === 'const') return { v: parts.slice(1).join(':'), src: _t('양식 기본값', 'template default') };
        // 💱 [2026-12-22] 환율 — 헤더 칩(js/141) 하나를 모든 문서가 같이 쓴다(문서에 적으면 그 문서만 그 값)
        if (kind === 'fx') { var fx = window._fxRate ? window._fxRate() : 0; return fx ? { v: String(fx), src: window._fxSrcText ? window._fxSrcText() : '' } : null; }
        if (kind === 'spec') {
            // 'dp:spec:<SPEC 줄>|<SPEC 줄>|req=<의뢰서 칸>' — Customer SPEC 먼저, 없으면 개발의뢰서
            var all = parts.slice(1).join(':').split('|');
            //   '|tg=<무엇>' — 둘 다 없으면 주요부품 TSP/GLASS 라이브러리(`TG_GET`)
            var specN = all.filter(function (x) { return x.indexOf('req=') !== 0 && x.indexOf('tg=') !== 0; });
            var reqN = all.filter(function (x) { return x.indexOf('req=') === 0; }).map(function (x) { return x.slice(4); });
            var tgN = all.filter(function (x) { return x.indexOf('tg=') === 0; }).map(function (x) { return x.slice(3); })[0];
            var r = specN.length ? _specRow(ctx, specN) : null;
            if (r) return { v: r.v, src: 'Customer SPEC ▸ ' + r.label };
            var rv = reqN.length ? _reqGet(reqN) : '';
            if (rv) return { v: rv, src: _reqSrc(reqN[0]) };
            var tgv = tgN ? _tgValue(ctx, tgN) : null;
            if (tgv) return tgv;
            if (!specN.length) return { v: '', src: _t('주요부품 TSP/GLASS 에 없음', 'not in PARTS TSP/GLASS') };
            return { v: '', src: _t('Customer SPEC 에 없음 (', 'not in Customer SPEC (') + specN[0] + ')' };
        }
        if (kind === 'req') {
            var names = parts.slice(1).join(':').split('|');
            return { v: _reqGet(names), src: _reqSrc(names[0]) };
        }
        if (kind === 'price') {
            var pr = _reqGet(['예상판매가']);
            return { v: _pickUnitPart(ctx, pr).replace(/^\$\s*/, ''), src: _reqSrc(_t('예상판매가(지금 모델 몫)', 'expected price')) };
        }
        if (kind === 'factory') {
            var f = _reqGet(['제품생산지']);
            if (f) return { v: f, src: _reqSrc('제품생산지') };
            var pn = _str(meta.KTKPN).replace(/\D/g, ''), rows = (window._plData && window._plData.rows) || [];
            for (var i = 0; pn && i < rows.length; i++) {
                if (_str(rows[i].ktkPn).replace(/\D/g, '') === pn && _str(rows[i].factory)) return { v: _str(rows[i].factory), src: 'Project list ▸ Factory' };
            }
            return { v: '', src: _reqSrc('제품생산지') };
        }
        if (kind === 'mem') {      // dp:mem:<metaKey>:<name|title|dept|nameTitle>
            var nm = _str(meta[parts[1]]).split(/\s*[,/]\s*/)[0];
            var a = _addrOf(nm), part = parts[2] || 'name';
            var v = part === 'name' ? nm : part === 'title' ? (a ? _str(a.title) : '') : part === 'dept' ? (a ? _str(a.dept) : _str(meta.팀))
                  : (nm + (a && a.title ? ' ' + _str(a.title) : ''));
            return { v: v, src: part === 'name' ? 'Summary ▸ 프로젝트 멤버' : (a ? _t('주소록 ▸ ', 'Address book ▸ ') + nm : _t('주소록에서 못 찾음 — 직접 적어 주세요', 'not found in address book')) };
        }
        if (kind === 'team') {     // dp:team:<n>:<name|dept|title|role> — 프로젝트 멤버 n 번째(주소록으로 직급·부서)
            var ms = _members(ctx), mm = ms[+parts[1]];
            if (!mm) return { v: '', src: '' };
            return { v: mm[parts[2] || 'name'] || '', src: parts[2] === 'role' ? 'Summary ▸ 프로젝트 멤버' : (parts[2] === 'name' ? 'Summary ▸ 프로젝트 멤버' : _t('주소록', 'Address book')) };
        }
        if (kind === 'background') {
            var L = [];
            var add = function (lab, v) { if (_str(v)) L.push(' - ' + lab + ': ' + _str(v)); };
            add(_t('프로젝트명', 'Project'), meta.프로젝트명);
            add(_t('적용 목적', 'Purpose'), ov.purpose || _reqGet(['제품적용/활용']));
            add(_t('연간 수요량', 'Annual demand'), ov.volume || _reqGet(['예상판매대수(초기3년간)', '예상판매대수']));
            add(_t('목표 양산 일정', 'MP target'), ov.mpDate);
            var bg = _str(ov.background) || _reqGet(['제품개발개요']);
            var v2 = L.join('\n') + (bg ? (L.length ? '\n\n' : '') + bg.split(/\n/).map(function (x) { return /^\s*-/.test(x) ? x : ' - ' + x; }).join('\n') : '');
            return { v: v2, src: 'Summary ▸ ' + _t('프로젝트 개요', 'overview') + (_req() ? ' · ' + _t('개발의뢰서', 'dev request') : '') };
        }
        if (kind === 'features' || kind === 'elec') {
            var lines = [];
            if (kind === 'elec') {
                var adb = _specRow(ctx, ['AD Board']);
                var adm = (ctx.materials || []).filter(function (m) { return /^AD/i.test(m.cat || ''); })[0];
                var adv = adb ? adb.v : (adm ? (adm.desc || adm.pn) : '');
                if (!adv) adv = _reqGet(['AD Board']);
                if (adv) lines.push('ADB : ' + adv);
            }
            (window.DEV_FEATURE_LINES || []).forEach(function (fl) {
                var r2 = _specRow(ctx, fl.spec);
                var v3 = r2 ? r2.v : (fl.req ? _reqGet(fl.req) : '');
                if (v3) lines.push((kind === 'features' ? ' - ' : '') + fl.label + ' : ' + v3);
            });
            return { v: lines.join('\n'), src: lines.length ? 'Customer SPEC' : _t('Customer SPEC 이 비어 있음', 'Customer SPEC is empty') };
        }
        if (kind === 'screen') {
            var sr = _specRow(ctx, ['Screen Size', 'Panel size', 'Screen size']);
            if (sr) return { v: sr.v, src: 'Customer SPEC ▸ ' + sr.label };
            var rq = _reqGet(['패널사이즈']);
            if (rq) return { v: rq, src: _reqSrc('패널 사이즈') };
            return { v: meta.인치 ? _str(meta.인치) + '"' : '', src: 'Summary ▸ ' + _t('인치', 'inch') };
        }
        if (kind === 'touchGlass') {
            var tg = _specRow(ctx, ['Touch or Glass']), th = _specRow(ctx, ['Thickness of Glass']);
            var tv = [tg && tg.v, th && th.v].filter(Boolean).join(' / ');
            return { v: tv, src: tv ? 'Customer SPEC ▸ Touch or Glass · Thickness of Glass' : _t('Customer SPEC 에 없음', 'not in Customer SPEC') };
        }
        if (kind === 'mat') {      // dp:mat:<구분 앞말>:<pn|desc>
            var mt = (ctx.materials || []).filter(function (m) { return new RegExp('^' + parts[1], 'i').test(m.cat || ''); })[0];
            return mt ? { v: _str(parts[2] === 'pn' ? mt.pn : mt.desc), src: 'Summary ▸ ' + _t('주요자재', 'materials') + ' (' + mt.cat + ')' }
                      : { v: '', src: _t('주요자재에 없음', 'not in materials') };
        }
        if (kind === 'ms') {       // dp:ms:<단계> — Summary 마일스톤 계획
            return { v: _ymdOf((ctx.milestones && ctx.milestones.plan || {})[parts[1]]), src: 'Summary ▸ ' + _t('마일스톤 계획', 'milestone plan') };
        }
        if (DP_CALC[kind]) return DP_CALC[kind](ctx, parts);   // 🧾 3번·4번·첨부1 계산 칸
        if (kind === 'devdays') {  // dp:devdays — 개발기간(일) = DVR − 기획 Start(원본 엑셀 I13 `=G13-D13` 과 같은 식, 달력일)
            var dfid = (window._docState && window._docState.formId) || '';
            var dfd = (dfid && window._docDataOf) ? (window._docDataOf(dfid).fields || {}) : {};
            var dplan = (ctx.milestones && ctx.milestones.plan) || {};
            var dA = _ymdOf(dfd['기획 Start'] || dplan['기획Start']), dB = _ymdOf(dfd['DVR'] || dplan['DVR']);
            var dHow = _t('DVR − 기획 Start (달력일, 원본 엑셀과 같은 식)', 'DVR − Planning start (calendar days)');
            if (!dA || !dB) return { v: '', src: _t('기획 Start·DVR 일자가 있으면 자동 계산 — ', 'needs both dates — ') + dHow };
            var dn = Math.round((Date.parse(dB + 'T00:00:00Z') - Date.parse(dA + 'T00:00:00Z')) / 86400000);
            return { v: String(dn), src: dHow };
        }
        if (kind === 'mcrev') {    // dp:mcrev:<a|b> — 3번 시트 열 이름 = M.C 리비전 이름(목표 = 가장 최근, 비교 = 그 앞)
            var rv = _mcRevPick()[parts[1] === 'b' ? 1 : 0];
            return { v: rv ? rv.rev : '', src: rv ? 'M.C Table ▸ ' + rv.rev : _t('M.C Table 에 리비전 없음', 'no M.C revision') };
        }
        if (kind === 'mc') {       // dp:mc:<a|b>:<엑셀 줄> — 3번 시트 한 칸 = 그 리비전 M.C 줄의 합(대응은 DEV_MC_MAP)
            return _mcCell(parts[1], parts[2]);
        }
        if (kind === 'tim') {      // dp:tim:<모드 열쇠>:<열> — 2.4.2 타이밍 표 한 칸(지원 해상도·EDID)
            return _timCell(parts[1], +parts[2]);
        }
        return { v: '', src: '' };
    };

    // ── 💲 M.C Table → 3. 추정재료비목표 (2026-12-02 사용자 요청) ──────────────────────
    //   실측(개발발의서 원본의 R2(VE)·R1 시트 → 3번 시트)으로 맞춘 대응표 — 엑셀 줄 → 그 줄에 더할 M.C 줄 조건.
    //   type/item 은 **앞 줄 값을 이어받는다**(M.C 원본은 병합 칸이라 가져오면 첫 줄에만 글이 있다).
    //   ⚠️ 원본 3번 시트의 'BLU Driver' = M.C 의 CONVERTER, 'OPTION PARTS' = MECH 의 ETC(실측 값으로 확인).
    //   what: 'cost'(기본) · 'nre' · 'both'. 조건이 없는 줄(FRONT PARTS 등 — M.C 에 그 묶음이 없다)은 자동값 없음.
    window.DEV_MC_MAP = window.DEV_MC_MAP || {
        8:  { type: 'H/W', item: ['BD 반제품'], group: 'PBA-AD' },              // AD Board
        9:  { type: 'H/W', item: ['BD 반제품'], notGroup: 'PBA-AD' },           // Sub Board
        10: { type: 'H/W', item: ['CONVERTER'] },                               // BLU Driver
        12: { type: 'H/W', item: ['HARNESS'] },                                 // Harness
        13: { type: 'H/W', item: ['BD 반제품(LED)'] },                          // LED Assy
        14: { type: 'H/W', item: ['CABLE', 'POWER'] },                          // Accessory
        15: { type: 'H/W', item: ['ETC', 'DC FAN', 'SPEAKER'] },                // Others
        21: { type: 'MECH', item: ['METAL'] },
        22: { type: 'MECH', item: ['PACKING PARTS'] },
        23: { type: 'MECH', item: ['MOLD-1', 'MOLD-2', 'MOLD'] },
        24: { type: 'MECH', item: ['ETC'] },                                    // OPTION PARTS
        27: { type: 'PANEL' },
        28: { type: 'BLU', notItem: ['PRESS TOOL', 'MOLD TOOL', 'NRE'] },
        29: { type: 'TOUCH', notItem: ['NRE'] },
        30: { type: 'SLIMMING' },                                               // 기타 (e) — 슬리밍·커팅
        36: { item: ['PRESS TOOL'], what: 'both' },
        37: { item: ['MOLD TOOL'], what: 'both' },
        38: { item: ['PACKAING TOOL', 'PACKAGING TOOL'], what: 'both' },
        39: { type: 'BLU', what: 'nre' }                                        // 금형비 BLU = BLU 줄의 NRE
    };
    var _mcNorm = function (s) { return String(s == null ? '' : s).replace(/\s+/g, '').toUpperCase(); };
    var _mcNum = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
    // 지금 모델의 M.C 리비전 — 내용 있는 것만, 번호순. [가장 최근, 그 앞]
    var _mcRevPick = function () {
        var td = window.tabData || {}, unit = window.mcActiveUnit || '';
        var src = ((td.mcRevisionsByUnit || {})[unit]) || td.mcRevisions || {};
        var revs = Object.keys(src).filter(function (k) { return /^R\d+/i.test(k) && Array.isArray(src[k]) && src[k].length; })
            .sort(function (a, b) { return parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10); });
        return revs.reverse().slice(0, 2).map(function (k) { return { rev: k, rows: src[k] }; });
    };
    var _mcCell = function (which, rowNo) {
        var rule = (window.DEV_MC_MAP || {})[rowNo];
        if (!rule) return { v: '', src: '' };
        var rv = _mcRevPick()[which === 'b' ? 1 : 0];
        if (!rv) return { v: '', src: which === 'b' ? '' : _t('M.C Table 이 비어 있음', 'M.C Table is empty') };
        // MP 열이 Proto A 열만큼 적혀 있으면 MP(양산 재료비), 아니면 Proto A.
        //   ⚠️ "하나라도 있으면 MP" 로 하면 안 된다 — 원가 한 쌍짜리 M.C(발의서의 R1·R2 시트)를 가져오면 Note 열의 숫자가
        //      mpCost 로 들어가(실측: BLU 줄) MP 로 잘못 넘어가 전부 0 이 됐다.
        var filled = function (k) { return rv.rows.filter(function (r) { return _str(r[k]) !== ''; }).length; };
        var useMp = filled('mpCost') > 0 && filled('mpCost') * 2 >= filled('protoCost');
        var cK = useMp ? 'mpCost' : 'protoCost', nK = useMp ? 'mpNre' : 'protoNre';
        var ty = '', it = '', sum = 0, hit = 0;
        var items = (rule.item || []).map(_mcNorm), notItems = (rule.notItem || []).map(_mcNorm);
        rv.rows.forEach(function (r) {
            if (_str(r.type)) { ty = _mcNorm(r.type); it = ''; }
            if (_str(r.item)) it = _mcNorm(r.item);
            var g = _mcNorm(r.group);
            if (rule.type && ty.indexOf(_mcNorm(rule.type)) !== 0) return;
            if (items.length && items.indexOf(it) < 0) return;
            if (notItems.length && notItems.indexOf(it) >= 0) return;
            if (rule.group && g.indexOf(_mcNorm(rule.group)) < 0) return;
            if (rule.notGroup && g.indexOf(_mcNorm(rule.notGroup)) >= 0) return;
            hit++;
            var w = rule.what || 'cost';
            if (w === 'cost' || w === 'both') sum += _mcNum(r[cK]);
            if (w === 'nre' || w === 'both') sum += _mcNum(r[nK]);
        });
        if (!hit) return { v: '', src: 'M.C Table ▸ ' + rv.rev + _t(' — 해당 줄 없음', ' — no matching rows') };
        return { v: String(Math.round(sum * 100) / 100),
                 src: 'M.C Table ▸ ' + rv.rev + ' (' + (useMp ? 'MP' : 'Proto A') + (rule.what === 'nre' ? ' NRE' : '') + ', ' + hit + _t('줄', ' rows') + ')' };
    };
    window._devMcCell = _mcCell;   // 하네스용

    // ── 🕒 2.4.2 Video Timing Chart ← 지원 해상도 · EDID (2026-12-02 사용자 요청) ─────────────────────
    //   줄 = 이 모델이 고른 지원 해상도(js/69) — 고른 게 없으면 불러 둔 EDID 의 모드. 원본 기준서처럼 큰 해상도부터.
    //   숫자 = 그 모드가 EDID 에 **상세 타이밍으로** 있으면 EDID 값(가장 정확) → 없으면 표준 타이밍 표(js/76 PS_STD_TIMINGS)
    //   → 그것도 없으면 X·Y·주사율만 적고 나머지는 비운다(지어내지 않는다 — 사람이 적는다).
    //   ⚠️ 표준 표는 RB(감축 블랭킹)인지까지 같아야 쓴다 — 'VESA 1920×1200@60' 에 RB 숫자를 넣으면 틀린 표가 된다.
    //   자동값이라 저장하지 않는다(해상도·EDID 를 바꾸면 따라간다). 사람이 고친 칸은 모드 열쇠로 남아 줄이 늘어도 제 줄을 따라간다.
    var TIM_COLS = 11, TIM_MAX = 24;   // 양식 2.4.2 표의 줄 수(tools/build-dev-docs-templates.py)
    var _timMemo = { sig: null, list: null, edid: null };
    var _timModeOf = function (label) {
        var s = _str(label), m = s.match(/(\d{3,5})\s*[x×X]\s*(\d{2,5})\s*([ipIP])?\s*@\s*([\d.]+)/);
        if (!m) return null;
        return { w: +m[1], h: +m[2], i: /i/i.test(m[3] || ''), hz: m[4], rb: /\(RB\)|\bRB\b/i.test(s) };
    };
    var _timData = function () {
        var sel = window.resSelectedRows ? window.resSelectedRows() : [];
        var saved = (window.resEdidSaved && window.resEdidSaved()) || {};
        var ports = Object.keys(saved).filter(function (p) { return saved[p] && saved[p].hex; });
        var sig = (window.resActiveUnit ? window.resActiveUnit() : '') + '|' + sel.map(function (r) { return r.key; }).join(',')
                + '|' + ports.map(function (p) { return p + ':' + saved[p].hex.length + ':' + saved[p].hex.slice(-8); }).join(',');
        if (_timMemo.sig === sig) return _timMemo;
        // EDID 상세 타이밍 — 모드 열쇠(js/69 resKeyOf 와 같은 모양) → 타이밍. 포트 순서는 PRODUCT SPEC 과 같은 데이터
        var edid = {}, edidModes = [];
        var order = (window.PS_EDID_PORTS || []).concat(ports).filter(function (p, i, a) { return ports.indexOf(p) >= 0 && a.indexOf(p) === i; });
        order.forEach(function (p) {
            var res = null;
            try { res = window.EDID ? window.EDID.parse(saved[p].hex) : null; } catch (e) { res = null; }
            if (!res || !res.ok) return;
            res.modes.forEach(function (m) {
                var k = m.w + 'X' + m.h + (m.i ? 'I' : '') + '@' + Math.round(m.hz) + (m.rb ? 'RB' : '');
                if (m.timing && !edid[k]) edid[k] = { t: m.timing, port: p, src: (m.srcs || [m.src]).join('·'), file: saved[p].file || '' };
                edidModes.push({ key: k, w: m.w, h: m.h, i: !!m.i, hz: String(Math.round(m.hz * 100) / 100), rb: !!m.rb });
            });
        });
        var list = [], seen = {};
        if (sel.length) {
            sel.forEach(function (r) {
                if (seen[r.key]) return;
                seen[r.key] = 1;
                var md = _timModeOf(r.label) || {};
                list.push({ key: r.key, label: r.label, w: md.w || 0, h: md.h || 0, i: !!md.i, hz: md.hz || '', rb: !!md.rb, from: 'sel' });
            });
        } else {
            edidModes.forEach(function (m) { if (!seen[m.key]) { seen[m.key] = 1; m.from = 'edid'; list.push(m); } });
        }
        list.sort(function (a, b) { return (b.w * b.h) - (a.w * a.h) || (parseFloat(b.hz) || 0) - (parseFloat(a.hz) || 0); });
        _timMemo = { sig: sig, list: list, edid: edid };
        return _timMemo;
    };
    var _timCell = function (key, col) {
        var D = _timData(), m = null;
        D.list.forEach(function (x) { if (x.key === key) m = x; });
        if (!m) return { v: '', src: '' };
        var rowSrc = m.from === 'sel' ? _t('Customer SPEC ▸ 지원 해상도 ▸ ', 'Supported resolutions ▸ ') + m.label
                                      : 'EDID ▸ ' + _t('모드 목록', 'modes');
        if (!m.w) return col === 0 ? { v: m.label, src: rowSrc } : { v: '', src: _t('해상도 모양을 못 읽음 — 직접 적으세요', 'unreadable resolution') };
        if (col === 0) return { v: '"' + m.w + 'x' + m.h + (m.i ? 'i' : '') + '"' + (m.rb ? ' (RB)' : ''), src: rowSrc };
        var e = D.edid[key];
        if (e) {
            var t = e.t, vAct = t.vTotal - t.vFront - t.vSync - t.vBack, src = 'EDID ▸ ' + e.port + (e.file ? ' ▸ ' + e.file : '') + ' ▸ ' + e.src;
            var ev = [String(Math.round(t.pclkMHz * 1000) / 1000), m.w, m.w + t.hFront, m.w + t.hFront + t.hSync, t.hTotal,
                      vAct, vAct + t.vFront, vAct + t.vFront + t.vSync, t.vTotal, String(Math.round(t.hz * 100) / 100)];
            if (col === 6 && m.i) return { v: String(m.h), src: src };
            return { v: String(ev[col - 1]), src: src };
        }
        var hzR = Math.round(parseFloat(m.hz) || 0);
        var st = (window.PS_STD_TIMINGS || {})[m.w + 'x' + m.h + '@' + hzR];
        if (st && !m.i && /\bRB\b/.test(st.std) === m.rb) {
            var ssrc = _t('표준 타이밍 ▸ ', 'standard timing ▸ ') + st.std + _t(' (실제 EDID 와 다를 수 있음)', ' (may differ from EDID)');
            var sv = [st.clk, st.h[0], st.h[1], st.h[2], st.h[3], st.v[0], st.v[1], st.v[2], st.v[3], m.hz];
            return { v: String(sv[col - 1]), src: ssrc };
        }
        var none = _t('EDID·표준 타이밍 표에 없음 — 직접 적으세요', 'not in EDID or the standard table');
        if (col === 2) return { v: String(m.w), src: rowSrc };
        if (col === 6) return { v: String(m.h), src: rowSrc };
        if (col === 10) return { v: m.hz, src: rowSrc };
        return { v: '', src: none };
    };
    // 표의 서식 줄 — 읽을 때마다 지금 데이터로(js/67 이 s.rows 를 그릴 때·내보낼 때 읽는다)
    var _timRows = function () {
        return _timData().list.map(function (m) {
            var cells = [];
            for (var ci = 0; ci < TIM_COLS; ci++) cells.push({ key: 'tim|' + m.key + '|c' + ci, from: 'dp:tim:' + m.key + ':' + ci });
            return { cells: cells };
        });
    };
    window._devTimData = _timData;   // 하네스용

    // ── 서식 ─────────────────────────────────────────────────────────────────────
    var _ord = function (d) { return d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'); };
    var _enDate = function () {
        var d = new Date(), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return M[d.getMonth()] + ' ' + _ord(d.getDate()) + ' ' + d.getFullYear();
    };
    var _fileKey = function (ctx) {
        var m = ctx.meta || {};
        return _str(m.프로젝트명 || m.모델명 || 'project').replace(/[>\/\\:*?"<|]+/g, '_').replace(/\s+/g, ' ');
    };
    var REV_TABLE = function (id, hist) {
        return {
            title: '# Revision', kind: 'table', rowsId: id,
            columns: ['Date', 'Revision', 'Page', 'History'], colWidths: ['140px', '90px', '90px', ''],
            rows: [{ cells: [{ key: 'rev|date', from: 'today', date: true }, { key: 'rev|rev', from: 'dp:const:00' },
                             { key: 'rev|page', from: 'dp:const:ALL' }, { key: 'rev|hist', from: 'dp:const:' + hist }] }]
        };
    };
    // 3. 추정재료비목표 — (구분, 항목, 엑셀 줄)
    window.DEV_COST_ROWS = window.DEV_COST_ROWS || [
        ['회로', 'AD Board', 8], ['회로', 'Sub Board', 9], ['회로', 'BLU Driver', 10], ['회로', 'Converter Board', 11],
        ['회로', 'Harness', 12], ['회로', 'LED Assy', 13], ['회로', 'Accessory', 14], ['회로', 'Others', 15],
        ['기구', 'FRONT PARTS', 17], ['기구', 'REAR PARTS', 18], ['기구', 'FRAME PARTS', 19], ['기구', 'INNER BKT PARTS', 20],
        ['기구', 'METAL', 21], ['기구', 'PACKING PARTS', 22], ['기구', 'MOLD', 23], ['기구', 'OPTION PARTS', 24], ['기구', 'BLU PARTS', 25],
        ['Panel', 'Panel', 27], ['BLU', 'BLU', 28], ['Touch', 'Touch', 29], ['기타', '기타', 30], ['판가', '영업판가', 33],
        ['금형비', 'PRESS TOOL', 36], ['금형비', 'MOLD TOOL', 37], ['금형비', 'PACKAGING TOOL', 38], ['금형비', 'BLU', 39]
    ];
    // 1. 발의서 시트 — 칸 이름 → 엑셀 칸(원본저장·불러오기가 같이 쓴다)
    var DP_S1_CELLS = { '작성자': 'D8', '등록일자': 'H8', '프로젝트 코드': 'D9', '과제등급': 'H9', '개발 과제명': 'D10', '개발 모델명': 'D11',
                        'Buyer': 'H11', '기획 Start': 'D13', '기획 Finish': 'E13', 'Proto DR': 'F13', 'DVR': 'G13', 'PRA': 'H13',
                        '총판매수량': 'I15', '제품 생산지': 'D17', '과제리더': 'D19', '과제리더 직급': 'E19', '과제리더 부서': 'F19',
                        '배경 및 의미': 'D20', '특징 및 요구사항': 'D21', '기타': 'D22' };
    var PEOPLE_MAX = 14;       // 첨부1 인건비 줄(9~22행)
    var MONTHS_MAX = 16;       // 첨부1 월 칸(F~U)

    // ── 🧾 [2026-12-09 사용자 요청 "첨부 문서와 양식을 맞춰서"] 3번·4번·첨부1 시트 모양 그대로 ─────────────────
    //   칸 열쇠는 예전 그대로(cost|<줄>|G/H/I · inv|<엑셀 칸> · ppl|<n>|…) — 저장된 값·원본저장·불러오기가 그대로 돈다.
    //   소계·₩ 환산·금액 칸은 원본 엑셀 수식과 같은 식으로 화면이 계산한다(원본저장 엑셀은 양식 수식이 다시 계산).
    var DP_FORM_ID = 'dev-proposal';
    var _dpKeyFrom = {};        // 칸 열쇠 → 자동값 from (계산이 사람이 안 적은 칸의 자동값을 쓰려고)
    var _dpReg = function (fields) { fields.forEach(function (f) { if (f.from) _dpKeyFrom[f.key] = f.from; }); return fields; };
    var _dv = function (ctx, key) {
        var fd = (window._docDataOf ? (window._docDataOf(DP_FORM_ID) || {}).fields : null) || {};
        if (Object.prototype.hasOwnProperty.call(fd, key) && _str(fd[key]) !== '') return fd[key];
        var fr = _dpKeyFrom[key];
        if (fr && fr.indexOf('dp:') === 0) { var r = window.DOC_AUTO_HOOKS.dp(ctx, fr.slice(3)); return r ? r.v : ''; }
        return '';
    };
    var _nz = function (v) { var n = parseFloat(_str(v).replace(/[,\s$₩원%]/g, '')); return isFinite(n) ? n : 0; };
    var _fUsd = function (n) { return (!isFinite(n) || !n) ? '' : (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }); };
    var _fKrw = function (n) { return (!isFinite(n) || !n) ? '' : Math.round(n).toLocaleString('en-US'); };
    //  💱 환율은 헤더 환율 하나(2026-12-22 사용자 요청으로 문서 안 환율 줄 삭제) — 예전에 이 문서에 따로 적어 둔 값은 이제 안 쓴다(화면에 없어 못 고치니까)
    var _rate = function () { return window._fxRate ? window._fxRate() : 0; };

    // 3. 추정재료비목표 — 화면 줄 차례(원본 시트 8~40행)
    var COST_LAYOUT = [
        { grp: '회로', rows: [8, 9, 10, 11, 12, 13, 14, 15] }, { sum: 16, label: '회로 합계 (a)' },
        { grp: '기구', rows: [17, 18, 19, 20, 21, 22, 23, 24, 25] }, { sum: 26, label: '기구 합계 (b)' },
        { one: 27, label: 'Panel (c)' }, { one: 28, label: 'BLU (d)' }, { one: 29, label: 'Touch (d)' }, { one: 30, label: '기타 (e)' },
        { sum: 31, label: '총 합계 (a+b+c+d+e)' }, { ratio: 32, label: '재료 비율' }, { one: 33, label: '영업판가' },
        { gap: true },
        { grp: '금형비', rows: [36, 37, 38, 39] }, { sum: 40, label: '금형비 합계' }
    ];
    var COST_SUMS = { 16: [8, 9, 10, 11, 12, 13, 14, 15], 26: [17, 18, 19, 20, 21, 22, 23, 24, 25], 31: [16, 26, 27, 28, 29, 30], 40: [36, 37, 38, 39] };
    var _costItemLabel = function (r) { var x = window.DEV_COST_ROWS.filter(function (q) { return q[2] === r; })[0]; return x ? x[1] : ''; };
    var _costG = function (ctx, col, r) {     // 목표(G)·비교(H) 달러
        if (COST_SUMS[r]) return COST_SUMS[r].reduce(function (s, x) { return s + _costG(ctx, col, x); }, 0);
        return _nz(_dv(ctx, 'cost|' + r + '|' + col));
    };
    var _costCalc = function (ctx, parts) {    // dp:cc:<F|G|H>:<줄>
        var col = parts[1], r = +parts[2];
        if (r === 32) {                        // 재료 비율 = 총 합계 / 영업판가 (F 는 같은 비율)
            var c2 = col === 'F' ? 'G' : col, den = _costG(ctx, c2, 33);
            return { v: den ? (Math.round(_costG(ctx, c2, 31) / den * 1000) / 10) + '%' : '', src: _t('총 합계 ÷ 영업판가', 'total ÷ price') };
        }
        if (col === 'F') {
            var rt = _rate(ctx);
            if (!rt) return { v: '', src: _t('환율을 적으면 계산합니다', 'needs exchange rate') };
            return { v: _fKrw(_costG(ctx, 'G', r) * rt), src: _t('목표 × 환율', 'target × rate') };
        }
        return { v: _fUsd(_costG(ctx, col, r)), src: _t('합계', 'sum') };
    };
    var COST_COLGROUP = '<colgroup><col style="width:70px"><col style="width:40px"><col style="width:150px"><col style="width:120px"><col style="width:100px"><col style="width:100px"><col></colgroup>';
    var _costRender = function (api) {
        var e = api.esc, h = '<table class="doc-t doc-xl" style="table-layout:fixed; width:100%;">'
            + COST_COLGROUP;
        // 💱 [2026-12-22 사용자 요청] 환율 줄은 뺐다 — 앱 전체가 헤더 환율 하나(js/141), 원본저장 엑셀엔 그 값이 들어간다
        h += '<tr><th>' + e(_t('구분', 'Group')) + '</th><th>No</th><th>' + e(_t('항목', 'Item')) + '</th><th>'
           + e(_t('영업 판가 재료비 (₩)', 'Material cost (₩)')) + '</th>'
           + api.inp('목표 열 이름', { cls: 'doc-lab', align: 'center', hint: _t('목표 ($)', 'Target ($)') })
           + api.inp('비교 열 이름', { cls: 'doc-lab', align: 'center', hint: _t('비교 ($)', 'Compare ($)') })
           + '<th>' + e(_t('비고', 'Note')) + '</th></tr>';
        var line = function (r) { return api.calc('dp:cc:F:' + r) + api.inp('cost|' + r + '|G', { align: 'right' }) + api.inp('cost|' + r + '|H', { align: 'right' }) + api.inp('cost|' + r + '|I'); };
        COST_LAYOUT.forEach(function (L) {
            // 원본 시트처럼 금형비는 따로 떨어진 표 — 한 표 안의 빈 줄로 두면 바깥 테두리가 빈 줄을 지나 이어져 깨져 보였다(2026-12-21 사용자 신고 "영업판가 아래는 버그")
            if (L.gap) { h += '</table><table class="doc-t doc-xl" style="table-layout:fixed; width:100%; margin-top:14px;">' + COST_COLGROUP; return; }
            if (L.grp) {
                L.rows.forEach(function (r, i) {
                    h += '<tr>' + (i ? '' : '<td class="doc-lab" rowspan="' + L.rows.length + '" style="text-align:center;">' + e(L.grp) + '</td>')
                       + '<td style="text-align:center;">' + (i + 1) + '</td><td>' + e(_costItemLabel(r)) + '</td>' + line(r) + '</tr>';
                });
                return;
            }
            var lab = '<td class="doc-lab" colspan="3" style="text-align:center;">' + e(L.label) + '</td>';
            if (L.one) { h += '<tr>' + lab + line(L.one) + '</tr>'; return; }
            var r2 = L.sum || L.ratio;
            h += '<tr class="doc-sum-row">' + lab + ['F', 'G', 'H'].map(function (c) { return api.calc('dp:cc:' + c + ':' + r2, { style: 'font-weight:600;' }); }).join('') + '<td></td></tr>';
        });
        return h;
    };
    var _costAoa = function (x) {
        var out = [{ cells: [_t('구분', 'Group'), 'No', _t('항목', 'Item'), _t('영업 판가 재료비 (₩)', 'Material cost (₩)'), x.v('목표 열 이름') || _t('목표', 'Target'), x.v('비교 열 이름') || _t('비교', 'Compare'), _t('비고', 'Note')], kind: 'thead' }];
        COST_LAYOUT.forEach(function (L) {
            if (L.gap) return;
            var it = function (g, no, lab, r) { out.push({ cells: [g, no, lab, x.c('dp:cc:F:' + r), x.v('cost|' + r + '|G'), x.v('cost|' + r + '|H'), x.v('cost|' + r + '|I')] }); };
            if (L.grp) { L.rows.forEach(function (r, i) { it(i ? '' : L.grp, i + 1, _costItemLabel(r), r); }); return; }
            if (L.one) { it(L.label, '', '', L.one); return; }
            var r2 = L.sum || L.ratio;
            out.push({ cells: [L.label, '', ''].concat(['F', 'G', 'H'].map(function (c) { return x.c('dp:cc:' + c + ':' + r2); })) });
        });
        return out;
    };
    var COST_FIELDS = _dpReg([
        { key: '환율 (원/$)', from: 'dp:fx', hint: '비우면 헤더 환율(웹 기준환율) — 경영계획 환율을 쓰려면 적으세요. 3번·4번 시트 환산에 같이 씁니다' },
        { key: '목표 열 이름', from: 'dp:mcrev:a', hint: '예: R2(VE)' },
        { key: '비교 열 이름', from: 'dp:mcrev:b', hint: '예: R1' }
    ].concat([].concat.apply([], window.DEV_COST_ROWS.map(function (r) {
        // 목표 = M.C 가장 최근 리비전, 비교 = 그 앞(DEV_MC_MAP) · 영업판가(33줄) 목표 = 개발의뢰서 예상판매가
        var gFrom = r[2] === 33 ? 'dp:price' : 'dp:mc:a:' + r[2], hFrom = r[2] === 33 ? '' : 'dp:mc:b:' + r[2];
        return [{ key: 'cost|' + r[2] + '|G', from: gFrom }, { key: 'cost|' + r[2] + '|H', from: hFrom || undefined }, { key: 'cost|' + r[2] + '|I' }];
    }))));

    // 4. 제품개발투자비용 — 원본 시트 11~47행. lab = 그 줄에서 **시작하는** 구분 칸 [글, rowspan, colspan, 세로글?](B~F 다섯 칸)
    //   h: 'in' 사람이 적음 · 'c' 3번 시트 소계(INV_COST_LINK) · 's' 계산 / i: 'a' = M.C × 환율 × 수량 · 'in' 원 단위로 적음 · 's'·'labor' 계산
    //   k: 'in' 사람이 적음 · 글 = 양식 고정 / l: 'in' 수량
    var INV_LAYOUT = [
        { r: 11, lab: [['총 연구개발 투자비', 34, 1, 1], ['연구개발비', 25, 1, 1], ['인건비', 1, 3]], i: 'labor', j: '인사팀 의뢰산출', k: '"첨부1. 인건비 산출양식"' },
        { r: 12, lab: [['', 24, 1], ['자재비', 14, 1], ['원재료-회로자재']], g: 'AD Board, Sub Board, Harness 등', h: 'c', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 13, lab: [['원재료-기구자재']], g: 'Front Parts, Rear Parts, Frame Parts 등', h: 'c', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 14, lab: [['원재료-BLU']], h: 'c', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 15, lab: [['원재료-Touch']], h: 'c', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 16, lab: [['원재료-Panel']], h: 'c', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 17, lab: [['원재료-SLIMMING']], h: 'c', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 18, lab: [['원재료-기타']], h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 19, lab: [['반제품']], h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 20, lab: [['제품', 2, 1]], h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 21, lab: [], h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 22, lab: [['자재/제품 반납']], g: '신규자재', h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 23, lab: [['목업']], h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 24, lab: [['외주설계비']], g: 'PCB ART WORK 비용 외', h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 25, lab: [['자재비 계']], i: 's', j: '자동산출', k: '판매수량 비용제외. 내부만 투자비용 계산' },
        { r: 26, lab: [['외주가공비', 1, 2]], g: 'SMT 외주가공비(도급자재비 포함)외', h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 27, lab: [['재료비 계', 1, 2]], i: 's', j: '자동산출' },
        { r: 28, lab: [['인증비', 3, 1], ['당사지급']], g: '제품 인증비관련 제비용(인증관련 시험비 포함)', h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 29, lab: [['고객지급']], g: '제품 인증비관련 제비용중 고객이 후정산 하기로 한 금액', h: 'in', i: 'a', j: '해당금액 입력', k: 'in', l: 'in' },
        { r: 30, lab: [['인증비 계']], i: 's', j: '자동산출' },
        { r: 31, lab: [['신뢰성시험비', 1, 2]], g: 'LAB사용료(인증비관련 시험비 제외)', h: 'in', i: 'a', j: '551912 지급수수료-신뢰성비용(개발)', k: 'in', l: 'in' },
        { r: 32, lab: [['위탁개발비', 1, 2]], g: '외부기관 위탁개발비', h: 'in', i: 'a', j: '551915 지급수수료-위탁개발비(개발)', k: 'in', l: 'in' },
        { r: 33, lab: [['지급수수료 계', 1, 2]], i: 's', j: '자동산출' },
        { r: 34, lab: [['기타', 1, 2]], g: '도서인쇄비, 문서수발신비, 해외송금수수료, 매뉴얼 번역료, 접대비외', h: 'in', i: 'a', j: '기타 계정', k: 'in', l: 'in' },
        { r: 35, lab: [['기타 경비 계', 1, 2]], i: 's', j: '자동산출' },
        { r: 36, lab: [['', 1, 1], ['연구개발비 계', 1, 3]], i: 's', j: '자동산출' },
        { r: 37, lab: [['시설 투자비', 7, 1, 1], ['', 7, 1], ['금형수정비', 1, 2]], i: 's', j: '소모품비-기타 입력기준', k: '금형비 * 3%' },
        { r: 38, lab: [['금형비', 3, 1], ['당사지급']], g: '금형 제작관련 당사지급 제비용', h: 'c', i: 'a', j: '자산마스터의 내부오더 입력기준', k: 'in', l: 'in' },
        { r: 39, lab: [['고객지급']], g: '금형 제작관련 제비용중 고객이 후정산 하기로 한 금액', h: 's', i: 's', j: '910911 금형비-고객부담(개발)', k: '고객 부담 50%' },
        { r: 40, lab: [['금형비 계']], i: 's', j: '자동산출' },
        { r: 41, lab: [['치공구', 1, 2]], i: 'in', j: '자산마스터의 내부오더', k: 'in' },
        { r: 42, lab: [['계측기', 1, 2]], i: 'in', j: '자산마스터의 내부오더', k: 'in' },
        { r: 43, lab: [['기타', 1, 2]], i: 'in', j: '자산마스터의 내부오더', k: 'in' },
        { r: 44, lab: [['', 1, 1], ['시설 투자비 계', 1, 3]], i: 's', j: '자동산출' },
        { r: 45, lab: [['', 3, 3], ['당사지급', 1, 2]], h: 's', i: 's' },
        { r: 46, lab: [['고객지급', 1, 2]], h: 's', i: 's' },
        { r: 47, lab: [['연구개발비 계', 1, 2]], h: 's', i: 's' }
    ];
    window.DEV_INVEST_LAYOUT = INV_LAYOUT;
    var INV_COST_LINK = { 12: 16, 13: 26, 14: 28, 15: 29, 16: 27, 17: 30, 38: 40 };   // 원본 H12='3. 추정재료비목표'!G16 …
    var INV_QTY_ONE = [24, 26, 28, 29, 31, 32, 34, 38];                                // 수량 기본 1(한 번 드는 비용 — 원본 실측)
    var _ivH = function (ctx, r) {
        if (INV_COST_LINK[r]) return _costG(ctx, 'G', INV_COST_LINK[r]);
        if (r === 39 || r >= 45) { var rt = _rate(ctx); return rt ? _ivI(ctx, r) / rt : 0; }
        return _nz(_dv(ctx, 'inv|H' + r));
    };
    var _ivI = function (ctx, r) {
        var I = function (x) { return _ivI(ctx, x); }, rng = function (a, b) { var s = 0; for (var x = a; x <= b; x++) s += I(x); return s; };
        switch (r) {
            case 11: var j4 = _nz(_dv(ctx, '개발인건비 (원)')); return j4 + (j4 / 14) * 2;
            case 25: return rng(12, 24);
            case 27: return I(25) + I(26);
            case 30: return I(28) - I(29);
            case 33: return rng(30, 32);
            case 35: return I(34);
            case 36: return I(11) + I(30) + I(27) + I(33) + I(35);     // 원본 수식 그대로(I30 이 I33 에도 들어 있다)
            case 37: return I(38) * 0.03;
            case 39: return I(38) / 2;
            case 40: return I(38) - I(39) + I(37);
            case 41: case 42: case 43: return _nz(_dv(ctx, 'inv|I' + r));
            case 44: return I(40) + I(41) + I(42) + I(43);
            case 45: return I(37) + I(38) + I(28);
            case 46: return -(I(39) + I(29));
            case 47: return I(36) + I(44);
        }
        return _ivH(ctx, r) * _rate(ctx) * _nz(_dv(ctx, 'inv|L' + r));
    };
    var _ivCalc = function (ctx, parts) {      // dp:iv:<H|I>:<줄>
        var col = parts[1], r = +parts[2];
        if (col === 'H') return { v: _fUsd(_ivH(ctx, r)), src: INV_COST_LINK[r] ? _t('3. 추정재료비목표 ▸ 목표 소계', '3. cost sheet subtotal') : _t('금액 ÷ 환율', 'amount ÷ rate') };
        if (r === 11) return { v: _fKrw(_ivI(ctx, 11)), src: _t('첨부1 개발인건비 + 개발인건비/14 × 2', 'labor + labor/14 × 2') };
        if (!_rate(ctx) && r !== 41 && r !== 42 && r !== 43) return { v: '', src: _t('환율을 적으면 계산합니다', 'needs exchange rate') };
        return { v: _fKrw(_ivI(ctx, r)), src: _t('원본 엑셀과 같은 식', 'same formula as the template') };
    };
    var INV_FIELDS = _dpReg([].concat.apply([], INV_LAYOUT.map(function (L) {
        var out = [];
        if (L.h === 'in') out.push({ key: 'inv|H' + L.r });
        if (L.i === 'in') out.push({ key: 'inv|I' + L.r });
        if (L.k === 'in') out.push({ key: 'inv|K' + L.r });
        if (L.l === 'in') out.push({ key: 'inv|L' + L.r, from: INV_QTY_ONE.indexOf(L.r) >= 0 ? 'dp:const:1' : undefined });
        return out;
    })));
    var _invLabelOf = function (L) { var t = (L.lab || []).map(function (c) { return c[0]; }).filter(Boolean); return t.length ? t[t.length - 1] : ''; };
    var _invRender = function (api) {
        var e = api.esc;
        var h = '<div class="doc-xl-wrap" style="overflow-x:auto;"><table class="doc-t doc-xl" style="table-layout:fixed; width:100%; min-width:980px;">'
            + '<colgroup><col style="width:30px"><col style="width:30px"><col style="width:20px"><col style="width:70px"><col style="width:110px">'
            + '<col style="width:170px"><col style="width:90px"><col style="width:110px"><col style="width:150px"><col><col style="width:50px"></colgroup>';
        h += '<tr><th colspan="5">' + e(_t('구분', 'Group')) + '</th><th>' + e(_t('구성부품', 'Components')) + '</th><th>' + e(_t('추정 M.C ($)', 'Est. M.C ($)'))
           + '</th><th>' + e(_t('금액 (원단위)', 'Amount (KRW)')) + '</th><th>' + e(_t('산출기준', 'Basis')) + '</th><th>' + e(_t('비 고', 'Note'))
           + '</th><th>' + e(_t('수량', 'Qty')) + '</th></tr>';
        INV_LAYOUT.forEach(function (L) {
            var sum = L.i === 's' || L.i === 'labor';
            h += '<tr' + (sum && L.r !== 37 && L.r !== 39 ? ' class="doc-sum-row"' : '') + '>';
            (L.lab || []).forEach(function (c) {
                h += '<td class="doc-lab"' + (c[1] > 1 ? ' rowspan="' + c[1] + '"' : '') + (c[2] > 1 ? ' colspan="' + c[2] + '"' : '')
                   + ' style="text-align:center;' + (c[3] ? ' writing-mode:vertical-rl; letter-spacing:2px;' : '') + '">' + e(c[0]) + '</td>';
            });
            h += '<td style="font-size:11.5px; color:#555;">' + e(L.g || '') + '</td>';
            h += L.h === 'in' ? api.inp('inv|H' + L.r, { align: 'right' }) : (L.h ? api.calc('dp:iv:H:' + L.r) : '<td></td>');
            h += L.i === 'in' ? api.inp('inv|I' + L.r, { align: 'right' }) : (L.i ? api.calc('dp:iv:I:' + L.r, sum ? { style: 'font-weight:600;' } : null) : '<td></td>');
            h += '<td style="font-size:11.5px; color:#555;">' + e(L.j || '') + '</td>';
            h += L.k === 'in' ? api.inp('inv|K' + L.r) : '<td style="font-size:11.5px; color:#555;">' + e(L.k || '') + '</td>';
            h += L.l === 'in' ? api.inp('inv|L' + L.r, { align: 'center' }) : '<td></td>';
            h += '</tr>';
        });
        // ⚠️ 바깥(js/67)은 `</table></div>` 만 붙인다 — 여기서 연 가로 스크롤 상자(doc-xl-wrap)를 닫지 않으면 그 `</div>` 가 이 상자를 닫아
        //  구역 상자가 열린 채로 남고 **뒤 구역(첨부1·참여 인력)이 이 구역 안으로 들어갔다**(실측: 인쇄에서 4번 배율이 첨부1 까지 먹었다).
        //  그래서 표와 상자를 여기서 닫고, 바깥이 닫을 빈 표 하나를 열어 둔다.
        return h + '<tr><td colspan="11" style="border:none; font-size:11.5px; color:#888;">' + e(_t('작성시 원화기준으로 작성', 'Write in KRW')) + '</td></tr>'
            + '</table></div><table class="doc-t" style="display:none;">';
    };
    var _invAoa = function (x) {
        var out = [{ cells: [_t('구분', 'Group'), _t('구성부품', 'Components'), _t('추정 M.C ($)', 'Est. M.C ($)'), _t('금액 (원단위)', 'Amount (KRW)'), _t('산출기준', 'Basis'), _t('비 고', 'Note'), _t('수량', 'Qty')], kind: 'thead' }];
        INV_LAYOUT.forEach(function (L) {
            out.push({ cells: [_invLabelOf(L) || (L.r === 21 ? '제품' : ''), L.g || '',
                L.h === 'in' ? x.v('inv|H' + L.r) : (L.h ? x.c('dp:iv:H:' + L.r) : ''),
                L.i === 'in' ? x.v('inv|I' + L.r) : (L.i ? x.c('dp:iv:I:' + L.r) : ''),
                L.j || '', L.k === 'in' ? x.v('inv|K' + L.r) : (L.k || ''), L.l === 'in' ? x.v('inv|L' + L.r) : ''] });
        });
        return out;
    };

    // 첨부1 — 참여 인력 월 칸(원본 F~U열). [2026-12-09 사용자 요청 "참여율 달마다 따로"] 달 칸마다 적을 수 있다 —
    //    칸 열쇠 `pplm|<줄 id>|<YYYY-MM>`(달 번호가 아니라 연월이라 참여 기간을 바꿔도 적은 값이 다른 달로 밀리지 않는다),
    //    안 적은 달은 그 사람의 '참여율 (%)' 칸 값을 따른다(자동값, 참여율을 고치면 같이 바뀐다).
    _dpKeyFrom['참여 시작 월'] = 'dp:ms:기획Start'; _dpKeyFrom['참여 끝 월'] = 'dp:ms:DVR';   // 아래 첨부1 칸의 자동값과 같다
    //    📅 [2026-12-23 사용자 지적 "월 표시가 없어졌다"] 일정 날짜(기획 Start·DVR)가 비면 달 열이 말없이 통째로 사라졌다 →
    //    늘 보인다: 시작이 없으면 올해 1월부터, 끝이 없거나 시작보다 앞이면 원본 양식과 같은 16달. 임시 달이면 묶음 머리글에 적는다.
    var _pplRange = function (ctx) {
        var a = _dv(ctx, '참여 시작 월'), b = _dv(ctx, '참여 끝 월'), ya = _ymdOf(a), yb = _ymdOf(b), guess = !ya || !yb || yb.slice(0, 7) < ya.slice(0, 7);
        if (!ya) a = new Date().getFullYear() + '-01-01';
        var all = _monthsBetween(a, b);
        if (guess) all.forEach(function (m) { m.inRange = true; });
        return { all: all, guess: guess };
    };
    var _pplMonths = function (ctx) { return _pplRange(ctx).all.filter(function (m) { return m.inRange; }); };
    var _pplYm = function (m) { return m.y + '-' + (m.m < 10 ? '0' : '') + m.m; };
    var _pplPctKey = function (rowId) { return /^f\d+$/.test(rowId) ? 'ppl|' + rowId.slice(1) + '|pct' : 'x|dp_people|' + rowId + '|4'; };
    var _pplMonthKey = function (rowId, ym) { return 'pplm|' + rowId + '|' + ym; };
    var _pplFmt = function (p) { return p ? (Math.round(p * 1000) / 10) + '%' : ''; };
    // 그 사람의 그 달 참여율(0~1) — 사람이 그 달에 적은 값이 먼저, 없으면 참여율 칸
    var _pplMonthPct = function (ctx, rowId, ym) {
        var fd = (window._docDataOf ? (window._docDataOf(DP_FORM_ID) || {}).fields : null) || {}, k = _pplMonthKey(rowId, ym);
        if (Object.prototype.hasOwnProperty.call(fd, k) && _str(fd[k]) !== '') return +(_pct(fd[k]) || 0);
        return +(_pct(_dv(ctx, _pplPctKey(rowId))) || 0);
    };
    var _pplCalc = function (ctx, parts) {     // dp:pplm:<줄 id>:<YYYY-MM>(달 칸 자동값) · dp:ppls:<YYYY-MM>:<보이는 줄 id,…>(합계)
        if (parts[0] === 'pplm') return { v: _pplFmt(+(_pct(_dv(ctx, _pplPctKey(parts[1]))) || 0)), src: _t('참여율 (%) 칸 — 이 달만 다르면 고쳐 적으세요', 'rate column — overwrite for this month') };
        var s = 0;
        String(parts[2] || '').split(',').filter(Boolean).forEach(function (rid) { s += _pplMonthPct(ctx, rid, parts[1]); });
        return { v: _pplFmt(s), src: _t('그 달 참여율 합', 'monthly sum') };
    };
    var _pplCtx = function () { return window._dgCollect ? window._dgCollect() : { meta: {} }; };
    var PEOPLE_EXTRA = {
        width: '48px',   // 16달이 가로 종이 한 장에 읽을 크기로 들어가게(62px 면 인쇄 배율 0.67 — 실측)
        // 원본 7~8행 — 달들 위에 '개발기간별 참여율' 묶음, 맨 끝에 비고(V열)
        group: function () { return _t('개발기간별 참여율', 'Monthly participation') + (_pplRange(_pplCtx()).guess ? _t(' (개발 일정이 비어 임시 달 — 참여 시작 월·끝 월을 적으면 맞춰집니다)', ' (temporary months — fill start/end month)') : ''); },
        heads: function () { return _pplMonths(_pplCtx()).map(function (m) { return String(m.y).slice(2) + '년 ' + m.m + '월'; }).concat([{ t: _t('비고', 'Note'), width: '80px', solo: true }]); },
        froms: function (rowId) { return _pplMonths(_pplCtx()).map(function (m) { return { key: _pplMonthKey(rowId, _pplYm(m)) }; }).concat([{ key: 'ppln|' + rowId, align: 'left' }]); },
        foot: function (rowIds) { var ids = (rowIds || []).join(','); return { label: _t('합   계', 'Total'), froms: [].concat(_pplMonths(_pplCtx()).map(function (m) { return 'dp:ppls:' + _pplYm(m) + ':' + ids; }), ['']) }; }
    };
    var DP_CALC = { cc: _costCalc, iv: _ivCalc, pplm: _pplCalc, ppls: _pplCalc,
        rate: function (ctx) { var r = _rate(ctx); return { v: r ? r.toLocaleString('en-US') : '', src: _t('헤더 환율', 'header rate') }; },
        labor: function (ctx) { return { v: _fKrw(_ivI(ctx, 11)), src: _t('개발인건비 + 개발인건비/14 × 2 (원본 H4)', 'labor + labor/14 × 2') }; } };

    var DP_FORM = {
        id: 'dev-proposal', icon: '📝', label: '개발발의서', folder: '개발발의서', original: 'xlsx',
        perRevision: true,   // 🏷 [2026-12-09 사용자 요청] 라벨사양서처럼 R1/R2… 리비전 바·VS(옛 문서는 R1 으로, js/67 `_docContainer`)
        note: '개발의뢰서가 접수되면 모델마다 씁니다. 프로젝트·일정·멤버·개요는 Summary 에서, 특징은 Customer SPEC 에서 자동으로 들어오고,'
            + ' 헤더 [📂 불러오기]로 그룹웨어에서 저장한 개발의뢰서(.html)를 읽으면 예상판매가·판매수량·생산지가 채워집니다(세 모델·설계입력기준서가 같이 씁니다).'
            + ' [💾 원본저장]은 실제 개발발의서 엑셀 양식(시트 5장·수식 그대로)으로 나옵니다.',
        nameOf: function (ctx) { return '개발발의서_' + _fileKey(ctx) + '_' + _enDate(); },
        // 등록 안 된 칸 열쇠 → 칸(js/67 `_findField` 가 마지막에 묻는다) — 참여 인력 달 칸
        fieldOf: function (key) {
            if (/^ppln\|/.test(key || '')) return { key: key };   // 비고
            var m = /^pplm\|([^|]+)\|(\d{4}-\d{2})$/.exec(key || '');
            return m ? { key: key, from: 'dp:pplm:' + m[1] + ':' + m[2], live: true, hint: '%' } : null;
        },
        // 🖨 print — 인쇄 기본 쪽 정리(js/107, 데이터): newPage 새 쪽에서 시작 · land 가로 종이 · onePage 다음 새 쪽 앞까지 한 장에 맞춤.
        //  [2026-12-21 사용자 요청] 원본 엑셀이 시트마다 한 장(한 페이지에 맞춤)이라 같은 묶음으로, 4번·첨부1 은 가로.
        //  사람이 쪽 보기의 ⤓ 새 쪽·가로/세로 칩으로 바꾸면 그 문서에만 덮인다.
        sections: [
            {
                title: '개발의뢰서 (접수)', cols: 2, print: { onePage: true },
                fields: [
                    { key: 'req|docNo', label: '의뢰서 문서번호', from: 'dp:req:문서번호' },
                    { key: 'req|date', label: '작성일', from: 'dp:req:작성일' },
                    { key: 'req|writer', label: '작성자(영업)', from: 'dp:req:작성자' },
                    { key: 'req|buyer', label: 'BUYER', from: 'dp:req:BUYER명' },
                    { key: 'req|region', label: '판매지역', from: 'dp:req:판매지역' },
                    { key: 'req|due', label: '개발완료 희망시기', from: 'dp:req:개발완료희망시기' },
                    { key: 'req|overview', label: '제품개발 개요', from: 'dp:req:제품개발개요', wide: true },
                    { key: 'req|notes', label: '특징/특이사항', from: 'dp:req:특징/특이사항', wide: true, area: true, rows: 4 }
                ]
            },
            {
                title: '1. 발의서', cols: 2,
                fields: [
                    { key: '작성자', from: 'meta.프로젝트담당자' },
                    { key: '등록일자', from: 'today', date: true },
                    { key: '프로젝트 코드', from: 'meta.프로젝트코드' },
                    { key: '과제등급', hint: '예: A / B / C' },
                    { key: '개발 과제명', from: 'meta.프로젝트명' },
                    { key: '개발 모델명', from: 'meta.KTK모델명' },   // 원본 D11 = KTK 모델명('TVD>…' — PN 없이)
                    { key: 'Buyer', from: 'meta.고객사', list: 'customer-options' },
                    { key: '제품 생산지', from: 'dp:factory' },
                    { key: '예상판매가 ($)', from: 'dp:price', hint: '3. 추정재료비목표 ▸ 영업판가로 들어갑니다' },
                    { key: '총판매수량', from: 'dp:req:예상판매대수(초기3년간)|예상판매대수', hint: '예: 20K대(연간)' },
                    { key: '과제리더', from: 'meta.프로젝트담당자' },
                    { key: '과제리더 직급', from: 'dp:mem:프로젝트담당자:title' },
                    { key: '과제리더 부서', from: 'meta.팀' }
                ]
            },
            {
                // ↔ [2026-12-09 사용자 요청] 가로 표(원본 엑셀 12~13행 모양) + 개발기간(일) 계산 칸
                title: '개발 일정 및 기간', horiz: true,
                fields: [
                    { key: '기획 Start', from: 'dp:ms:기획Start', date: true },
                    { key: '기획 Finish', from: 'dp:ms:기획Finish', date: true },
                    { key: 'Proto DR', from: 'dp:ms:ProtoDR', date: true },
                    { key: 'DVR', from: 'dp:ms:DVR', date: true },
                    { key: 'PRA', from: 'dp:ms:PRA', date: true },
                    { key: '개발기간(일)', from: 'dp:devdays', calc: true }
                ]
            },
            {
                title: '과제개요', cols: 1,
                fields: [
                    { key: '배경 및 의미', from: 'dp:background', wide: true, area: true, rows: 7 },
                    { key: '특징 및 요구사항', from: 'dp:features', wide: true, area: true, rows: 7 },
                    { key: '기타', wide: true, area: true, rows: 2, hint: '예: 26년 상반기 1450원(경영계획) 환율 적용' }
                ]
            },
            Object.assign(REV_TABLE('dp_rev', 'First Release'), { print: { newPage: true } }),
            { title: '3. 추정재료비목표', print: { newPage: true, onePage: true }, kind: 'custom', fields: COST_FIELDS, render: _costRender, aoa: _costAoa },
            { title: '4. 제품개발투자비용', print: { newPage: true, land: true, onePage: true }, kind: 'custom', fields: INV_FIELDS, render: _invRender, aoa: _invAoa },
            {
                title: '첨부1. 인건비 산출 (개인별 수행업무 및 참여율)', cols: 2, print: { newPage: true, land: true, onePage: true },
                fields: [
                    { key: 'a1|code', label: '프로젝트코드', from: 'meta.프로젝트코드', calc: true },
                    { key: 'a1|name', label: '프로젝트 명', from: 'meta.프로젝트명', calc: true },
                    { key: 'a1|days', label: '개발 기간 (일)', from: 'dp:devdays', calc: true },
                    { key: '개발인건비 (원)', hint: '인사팀 산출 금액' },
                    { key: 'a1|labor', label: '개발인건비 계 (원)', from: 'dp:labor', calc: true },
                    { key: '참여 시작 월', from: 'dp:ms:기획Start', date: true, hint: '월 칸 첫 달' },
                    { key: '참여 끝 월', from: 'dp:ms:DVR', date: true, hint: '이 달까지 참여율을 채웁니다' }
                ]
            },
            {
                title: '# 참여 인력', print: { land: true }, kind: 'table', rowsId: 'dp_people', addRows: { id: 'dp_people', label: '사람 추가' },
                columns: ['소속', '성명', '직급', '수행업무', '참여율 (%)'], colWidths: ['90px', '80px', '90px', '110px', '70px'],
                extraCols: PEOPLE_EXTRA,   // 🧾 원본 F~U열 — 달마다 참여율(적을 수 있음, 안 적으면 참여율 칸) + 합계 줄
                rows: []    // 아래 getter — Summary 멤버 수만큼(빈 줄을 늘어놓지 않는다)
            }
        ]
    };
    // 👥 참여 인력 줄 수 = 지금 Summary 프로젝트 멤버 수(최소 1) — 줄 열쇠 'f<번호>' 는 그대로라 사람이 적은 참여율이 밀리지 않는다
    Object.defineProperty(DP_FORM.sections[DP_FORM.sections.length - 1], 'rows', {
        enumerable: true,
        get: function () {
                    var n = Math.max(1, _members({ meta: window.projectMeta || {} }).length);
                    var out = [];
                    for (var i = 0; i < n; i++) {
                        out.push({ cells: [{ key: 'ppl|' + i + '|dept', from: 'dp:team:' + i + ':dept' }, { key: 'ppl|' + i + '|name', from: 'dp:team:' + i + ':name' },
                                           { key: 'ppl|' + i + '|title', from: 'dp:team:' + i + ':title' }, { key: 'ppl|' + i + '|role', from: 'dp:team:' + i + ':role' },
                                           { key: 'ppl|' + i + '|pct' }] });
                    }
                    return out;
        }
    });

    var DI_CH1 = '1. 설계 요구 사항 (Design Requirements)', DI_CH2 = '2. 설계 입력 사항 (Design Input Lists)';
    var DI_FORM = {
        id: 'design-input', icon: '📐', label: '설계입력기준서', folder: '설계입력기준서', original: 'docx',
        perRevision: true,   // 🏷 [2026-12-09 사용자 요청] 라벨사양서처럼 R1/R2… 리비전 바·VS
        note: '개발의뢰서가 접수되면 모델마다 씁니다. 요구 사항·회로 사양은 Customer SPEC 에서, 표지는 Summary 에서 자동으로 들어옵니다.'
            + ' 블록 다이어그램·기구·BM·터치 그림은 칸에 올리면 원본저장 워드의 그 자리에 들어갑니다(없으면 그 그림 자리는 비웁니다).'
            + ' [💾 원본저장]은 실제 설계입력기준서 워드 양식 그대로 나옵니다.',
        nameOf: function (ctx) { return '설계입력기준서_' + _fileKey(ctx) + '_' + _enDate(); },
        sections: [
            {
                title: '설계 입력 기준서', cols: 2,
                fields: [
                    { key: '프로젝트 코드', from: 'meta.프로젝트코드' },
                    { key: '과제명', from: 'meta.프로젝트명' },
                    { key: '프로젝트 팀', from: 'meta.팀' },
                    { key: '작성자', from: 'dp:mem:프로젝트담당자:nameTitle' }
                ]
            },
            REV_TABLE('di_rev', 'Initial Data'),
            {
                // 🗂 [2026-12-08 사용자 신고 "각 항목의 타이틀 제목이 정확하게 반영 되지 않았음"] 제목·장 줄은 실제 문서 그대로
                //    (설계입력기준서 원본의 두 줄 머리 — 'N. 장' / 'N.N 절' — 은 장 제목 줄 `chapter` 로, 그 아래 항목은 구역 제목).
                chapter: DI_CH1,
                title: '1.1 제품 요구 사항 (Monitor Requirements)', kind: 'table', rowsId: 'di_req',
                columns: ['Item', 'Requirement Spec', 'Remark'], colWidths: ['190px', '', '160px'],
                rows: [
                    ['Screen Size', 'dp:screen'], ['Resolution', 'dp:spec:Number of Pixel|Native Resolution|req=해상도'],
                    ['Orientation', 'dp:spec:Radius / Orientation|Orientation'], ['휘도(Brightness)', 'dp:spec:Brightness(Centre. Min)|Brightness|req=밝기기타사양'],
                    ['색 좌표(Color Coordinate)', 'dp:spec:Color coordinate(x/y)'], ['Color Gamut(NTSC)', 'dp:spec:Color Gamut|req=색좌표기타사양'],
                    ['Uniformity', 'dp:spec:Uniformity(%)|Uniformity'], ['Power Input', 'dp:spec:Input voltage'],
                    ['Signal Input', 'dp:spec:Video input|Input Signal'], ['Touch/GLASS', 'dp:touchGlass']
                ].map(function (r, i) {
                    return { cells: [{ fixed: r[0] }, { key: 'req|r' + (i + 1) + '|c2', from: r[1] }, { key: 'req|r' + (i + 1) + '|c3' }] };
                })
            },
            {
                chapter: DI_CH1,
                title: '1.2 규격 인증 및 환경 (Compliance Regulation & Environmental Requirements)', kind: 'table', rowsId: 'di_cmp',
                columns: ['Item', 'Requirement Spec', 'Remark'], colWidths: ['190px', '', '160px'],
                rows: window.DI_COMPLIANCE_DEFAULTS.map(function (r, i) {
                    return { cells: [{ key: 'cmp|r' + (i + 1) + '|c1', from: 'dp:const:' + r[0] }, { key: 'cmp|r' + (i + 1) + '|c2', from: 'dp:const:' + r[1] },
                                     { key: 'cmp|r' + (i + 1) + '|c3' }] };
                })
            },
            { chapter: DI_CH2 + '\n2.1 회로 설계 사양 (Electrical Design Specification)',
              title: '2.1.1 Monitor Block Diagram', kind: 'photomark', key: 'att_di_block', hint: '블록 다이어그램 그림을 올려 주세요.' },
            {
                chapter: DI_CH2 + '\n2.1 회로 설계 사양 (Electrical Design Specification)',
                title: '2.1.2 Electrical Spec', cols: 1,
                fields: [{ key: 'Electrical Spec', from: 'dp:elec', wide: true, area: true, rows: 10,
                           hint: '한 줄에 하나씩 — 원본저장 워드의 글머리 한 줄씩이 됩니다' }]
            },
            { chapter: DI_CH2 + '\n2.2 기구 설계 사양 (Mechanical Design Specification)',
              title: '2.2.1 Concept', kind: 'photomark', key: 'att_di_mech', hint: '기구 컨셉 그림을 올려 주세요.' },
            { chapter: DI_CH2 + '\n2.3 BM 설계 사양 (BM Design Specification)',
              title: '2.3.1 Concept', kind: 'photomark', key: 'att_di_bm', hint: 'BM 컨셉 그림을 올려 주세요.' },
            {
                // 📐 [2026-12-08 사용자 신고 "BM 설계 요구사항 / NOTE 열이 페이지와 분리되어 있음"] Note 는 표의 넷째 열(원본과 같이).
                //    원본 양식은 Note 칸이 네 줄 한 칸(세로 병합)이라 원본저장엔 적힌 값들을 한 칸에 모은다(`_bmNote`).
                //    첫 줄 Note 의 저장 열쇠는 옛 그대로 'bm|note'(이미 적어 둔 값 유지).
                chapter: DI_CH2 + '\n2.3 BM 설계 사양 (BM Design Specification)',
                title: '2.3.2 설계 요구사항', kind: 'table', rowsId: 'di_bm',
                columns: ['Item', 'Description', 'Note'], colWidths: ['190px', '', '160px'],
                rows: [['Luminance', 'dp:spec:Brightness(Centre. Min)|Brightness|req=밝기기타사양'], ['Color Gamut', 'dp:spec:Color Gamut|req=색좌표기타사양'],
                       ['Uniformity (5P)', 'dp:spec:Uniformity(%)|Uniformity'], ['White color balance', 'dp:spec:Color coordinate(x/y)']]
                    .map(function (r, i) { return { cells: [{ fixed: r[0] }, { key: 'bm|r' + (i + 1) + '|c2', from: r[1] },
                                                            { key: i ? 'bm|r' + (i + 1) + '|c3' : 'bm|note' }] }; })
            },
            {
                // 🖐️ 빈 칸은 Customer SPEC → 개발의뢰서 → 주요부품 TSP/GLASS 라이브러리(`tg=`, 2026-12-08)
                chapter: DI_CH2 + '\n2.4 Option 설계 사양 (Option Design Specification)',
                title: '2.4.1 Touch (Glass) Spec', kind: 'table', rowsId: 'di_touch',
                columns: ['Item', 'Specification', 'Note'], colWidths: ['190px', '', '160px'],
                rows: [['Supplier / Model', 'dp:spec:tg=supplier'], ['Method', 'dp:spec:Touch Technology|Touch or Glass|req=터치방식|tg=method'],
                       ['Touch Point', 'dp:spec:Multi touch|Touch Point|req=터치기능'], ['Transmittance', 'dp:spec:Transmittance|tg=transmittance'],
                       ['Tempered', 'dp:spec:Cover Glass Type|Tempered|tg=tempered'], ['Thickness', 'dp:spec:Thickness of Glass|tg=thickness']]
                    .map(function (r, i) { return { cells: [{ fixed: r[0] }, { key: 'tch|r' + (i + 1) + '|c2', from: r[1] }, { key: 'tch|r' + (i + 1) + '|c3' }] }; })
            },
            { chapter: DI_CH2 + '\n2.4 Option 설계 사양 (Option Design Specification)',
              title: '2.4.1 Touch (Glass) 그림', kind: 'photomark', key: 'att_di_touch', hint: '터치(유리) 그림을 올려 주세요.' },
            {
                chapter: DI_CH2 + '\n2.4 Option 설계 사양 (Option Design Specification)',
                title: '2.4.2 Video Timing Chart (Customer Special Timing)', kind: 'table', rowsId: 'di_tim',
                addRows: { id: 'di_tim', label: '타이밍 줄 추가' },
                columns: ['Native Resolution', 'Dot Clock (MHz)', 'X', 'Hsync Start', 'Hsync End', 'H Total', 'Y', 'Vsync Start', 'Vsync End', 'V Total', 'Refresh (Hz)'],
                colWidths: ['128px', '64px'],   // 해상도 이름('"2560x1440" (RB)')이 잘리지 않게 — 나머지 숫자 칸은 나눠 가진다
                // 줄은 지원 해상도·EDID 에서 그때그때(_timRows) — 사람 줄(＋)은 그 뒤에
                get rows() { return _timRows(); }
            }
        ]
    };

    // ── 💾 원본저장 ───────────────────────────────────────────────────────────────
    var _download = function (blob, name) {
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    };
    var _post = async function (path, payload, name) {
        var res, blob = null, why = '';
        try {
            res = await fetch(BACKEND + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
            if (res.ok) blob = await res.blob();
            else { try { why = (await res.json()).error || ''; } catch (e0) { why = 'HTTP ' + res.status; } }
        } catch (e) { why = (e && e.message) || String(e); }
        if (!blob) {
            _toast('⚠️ ' + (res && res.status === 404
                ? _t('백엔드를 업데이트·재시작해야 이 원본 양식을 쓸 수 있습니다. 지금은 [📊 엑셀 저장]을 쓰세요.', 'Restart the backend to use this template.')
                : _t('만들지 못했습니다: ', 'Failed: ') + why), 'error');
            return null;
        }
        _download(blob, name);
        return res;
    };
    // 참여율 글 → 엑셀 값(0.05). '5' · '5%' · '0.05' 다 받는다.
    var _pct = function (v) {
        var t = _str(v).replace(/%$/, '');
        if (!t || isNaN(+t)) return '';
        var x = +t;
        return String(x > 1 ? Math.round(x * 100) / 10000 : x);
    };
    var _monthsBetween = function (a, b) {
        var ma = _ymdOf(a), mb = _ymdOf(b);
        if (!ma) return [];
        var y = +ma.slice(0, 4), m = +ma.slice(5, 7), out = [];
        var ey = mb ? +mb.slice(0, 4) : y, em = mb ? +mb.slice(5, 7) : m;
        while (out.length < MONTHS_MAX) {
            out.push({ y: y, m: m, inRange: (y < ey || (y === ey && m <= em)) });
            m++; if (m > 12) { m = 1; y++; }
        }
        return out;
    };
    var _colOf = function (n) { var s = ''; n++; while (n > 0) { var r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };

    /** 개발발의서 → 칸 목록(`/doc/xlsx-fill`). 순수하게 값만 — 하네스가 이걸 직접 본다. */
    window._devProposalCells = function () {
        var V = window._docFormValues('dev-proposal'), f = V.f, cells = [];
        var S1 = '1. 발의서', S2 = '2. Revision', S3 = '3. 추정재료비목표', S4 = '4, 제품개발투자비용', S5 = '첨부1. 인건비 산출양식';
        var put = function (s, r, v) { if (_str(v)) cells.push({ s: s, r: r, v: /\n/.test(String(v)) ? String(v) : _str(v) }); };   // 여러 줄 칸은 앞 ' - ' 를 살린다(원본 모양)
        var M1 = DP_S1_CELLS;
        Object.keys(M1).forEach(function (k) { put(S1, M1[k], f[k]); });
        (V.t.dp_rev || []).slice(0, 20).forEach(function (row, i) {
            ['B', 'C', 'D', 'E'].forEach(function (col, ci) { put(S2, col + (9 + i), row.cells[ci]); });
        });
        var _fxNow = _rate(); put(S3, 'F6', _fxNow ? String(_fxNow) : ''); put(S4, 'K8', _fxNow ? String(_fxNow) : '');   // 원본 엑셀 수식이 이 칸을 쓴다
        put(S3, 'G7', f['목표 열 이름']); put(S3, 'H7', f['비교 열 이름']);
        // 추정재료비 — 서식 줄은 엑셀 줄이 정해져 있다(사람이 더한 줄은 양식에 자리가 없어 안 나간다)
        window.DEV_COST_ROWS.forEach(function (r) {
            ['G', 'H', 'I'].forEach(function (c) { put(S3, c + r[2], f['cost|' + r[2] + '|' + c]); });
        });
        // 4번 시트 — 사람이 적는 칸만(소계·금액은 양식 수식이 계산한다)
        INV_FIELDS.forEach(function (fd) { put(S4, fd.key.slice(4), f[fd.key]); });
        put(S5, 'J4', f['개발인건비 (원)']);
        var months = _pplRange(_pplCtx()).all;   // 화면과 같은 달
        months.forEach(function (mo, i) { put(S5, _colOf(5 + i) + '8', (String(mo.y).slice(2)) + '년 ' + mo.m + '월'); });
        var people = (V.t.dp_people || []).filter(function (row) { return _str(row.cells[1]); }).slice(0, PEOPLE_MAX);
        var totalMM = 0, ctxP = _pplCtx(), fdP = (window._docDataOf(DP_FORM_ID) || {}).fields || {};
        people.forEach(function (row, i) {
            var r = 9 + i;
            put(S5, 'B' + r, row.cells[0]); put(S5, 'C' + r, row.cells[1]); put(S5, 'D' + r, row.cells[2]); put(S5, 'E' + r, row.cells[3]); put(S5, 'V' + r, fdP['ppln|' + row.id]);
            months.forEach(function (mo, mi) {     // 달마다 — 그 달에 적은 값, 없으면 참여율 칸
                if (!mo.inRange) return;
                var p = _pplMonthPct(ctxP, row.id, _pplYm(mo));
                if (p) { p = Math.round(p * 10000) / 10000; put(S5, _colOf(5 + mi) + r, String(p)); totalMM += p; }
            });
        });
        if (people.length) put(S1, 'H19', String(people.length));
        if (totalMM) put(S1, 'I19', String(Math.round(totalMM * 100) / 100));
        return cells;
    };
    /** 설계입력기준서 → 표식 값·그림(`/doc/docx-fill`). */
    window._designInputPayload = function () {
        var V = window._docFormValues('design-input'), f = V.f, vals = {}, images = {};
        vals.code = f['프로젝트 코드']; vals.title = f['과제명']; vals.team = f['프로젝트 팀']; vals.writer = f['작성자'];
        (V.t.di_rev || []).slice(0, 6).forEach(function (row, i) { row.cells.forEach(function (c, ci) { vals['rev.r' + (i + 1) + '.c' + ci] = c; }); });
        (V.t.di_req || []).slice(0, 10).forEach(function (row, i) { vals['req.r' + (i + 1) + '.c2'] = row.cells[1]; vals['req.r' + (i + 1) + '.c3'] = row.cells[2]; });
        (V.t.di_cmp || []).slice(0, 4).forEach(function (row, i) { [1, 2, 3].forEach(function (c) { vals['cmp.r' + (i + 1) + '.c' + c] = row.cells[c - 1]; }); });
        (V.t.di_bm || []).slice(0, 4).forEach(function (row, i) { vals['bm.r' + (i + 1) + '.c2'] = row.cells[1]; });
        // 원본 양식 Note 는 네 줄 한 칸(세로 병합) — 적힌 값을 겹치지 않게 모아 한 칸에
        var _bmNote = [];
        (V.t.di_bm || []).slice(0, 4).forEach(function (row) { var v = _str(row.cells[2]); if (v && _bmNote.indexOf(v) < 0) _bmNote.push(v); });
        if (!_bmNote.length && _str(f['bm|note'])) _bmNote.push(_str(f['bm|note']));   // 옛 값(표 밖 칸이던 때)
        vals['bm.r1.c3'] = _bmNote.join(' / ');
        (V.t.di_touch || []).slice(0, 6).forEach(function (row, i) { vals['tch.r' + (i + 1) + '.c2'] = row.cells[1]; vals['tch.r' + (i + 1) + '.c3'] = row.cells[2]; });
        var timAll = (V.t.di_tim || []).filter(function (row) { return row.cells.some(function (c) { return _str(c); }); });
        var tim = timAll.slice(0, TIM_MAX);
        tim.forEach(function (row, i) { row.cells.forEach(function (c, ci) { vals['tim.r' + (i + 1) + '.c' + ci] = c; }); });
        _str(f['Electrical Spec']).split(/\n/).map(_str).filter(Boolean).slice(0, 14)
            .forEach(function (ln, i) { vals['elec.l' + (i + 1)] = ln; });
        [['img_block', 'att_di_block'], ['img_mech', 'att_di_mech'], ['img_bm', 'att_di_bm'], ['img_touch', 'att_di_touch']].forEach(function (p) {
            var a = (V.att[p[1]] || []).filter(function (x) { return x && x.folder && x.name && /\.(png|jpe?g|gif|bmp)$/i.test(x.name); });
            if (a.length) images[p[0]] = a.map(function (x) {
                var o = { folder: x.folder, name: x.name };
                if (x.wpct > 0 && x.wpct < 100) o.scale = x.wpct / 100;   // 📐 사진 칸 크기 손잡이(js/67) — 양식 그림 상자에 맞춘 크기에 곱한다
                return o;
            });
        });
        return { template: 'design-input', values: vals, images: images, trim: { tim: tim.length }, timDropped: timAll.length - tim.length };
    };
    DP_FORM.originalSave = async function (ctx, name) {
        _toast('⏳ ' + _t('원본 양식을 채우는 중…', 'Filling the template…'), 'info');
        var res = await _post('/doc/xlsx-fill', { template: 'dev-proposal', name: name, cells: window._devProposalCells() }, name);
        if (res) _toast('💾 ' + name + ' (' + _t('원본 양식', 'original template') + ')', 'success');
        return true;
    };
    DI_FORM.originalSave = async function (ctx, name) {
        _toast('⏳ ' + _t('원본 양식을 채우는 중…', 'Filling the template…'), 'info');
        // 🖐️ 터치 빈 칸이 주요부품 라이브러리에서 오려면 그 라이브러리가 받아져 있어야 한다(훅은 캐시만 본다)
        if (_tgRec(ctx || window._dgCollect()).mat && !(window._epLibCache && window._epLibCache.tspglass) && window.loadElecPartLibrary) {
            try { await window.loadElecPartLibrary('tspglass'); } catch (e) { /* 못 받으면 주요자재 이름만 */ }
        }
        var p = window._designInputPayload(), dropped = p.timDropped || 0;
        delete p.timDropped;
        p.name = name;
        // 양식의 타이밍 표는 24줄 — 넘치는 줄은 조용히 버리지 않고 알린다
        if (dropped) _toast('⚠️ ' + _t('타이밍 표는 양식에 ' + TIM_MAX + '줄까지 — 뒤 ' + dropped + '줄은 빠졌습니다(지원 해상도를 줄이거나 줄을 빼 주세요)',
            'The timing table holds ' + TIM_MAX + ' rows — ' + dropped + ' row(s) were left out'), 'warning');
        var res = await _post('/doc/docx-fill', p, name);
        if (!res) return true;
        var note = res.headers.get('X-Doc-Photo-Note') || '';
        var mm = /^(\d+)\/(\d+)$/.exec(note), empty = mm ? (+mm[2] - +mm[1]) : 0;
        _toast('💾 ' + name + ' (' + _t('원본 양식', 'original template') + ')'
            + (empty ? ' — ' + _t('그림 없는 자리 ' + empty + '곳은 비웠습니다', empty + ' image slot(s) left empty') : ''), empty ? 'warning' : 'success');
        return true;
    };

    // ── 📂 기존 개발발의서(.xlsx)·설계입력기준서(.docx) 불러오기 (2026-12-02 사용자 요청) ─────────────
    //   원본저장의 **거꾸로** — 같은 칸 지도(DP_S1_CELLS·DEV_COST_ROWS·DEV_INVEST_LAYOUT / 양식의 {{칸}} 자리)로 읽는다.
    //   · 발의서는 브라우저에서(SheetJS) · 기준서는 백엔드 `/doc/docx-fill-parse`(양식 표식 자리로 원본을 읽는다).
    //   · 넣기 전에 무엇을 넣는지 한 번 묻는다. 파일에서 빈 칸은 넣지 않는다(앱 자동값을 지우지 않게).
    //   · 넣는 건 `_docSetField` — 자동값과 같으면 저장하지 않는다(원래 규칙). 표에 줄이 모자라면 사람 줄(＋)로 더한다.
    //   · 타이밍 표: 지원 해상도·EDID 로 만든 줄과 해상도가 같은 줄은 그 줄의 칸으로, 아닌 줄([IDECK] 같은 묶음 제목 포함)은 사람 줄로.
    //   ⚠️ 그림(블록 다이어그램 등)은 안 가져온다. 지금 모델의 문서에 넣는다(파일 제목과 다르면 확인창에서 보인다).
    var _ymd = function (y, m, d) { return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d; };
    var _xlsxCell = function (ws, ref) {
        var c = ws && ws[ref];
        if (!c || c.v == null || c.v === '') return '';
        if (c.v instanceof Date) return _ymd(c.v.getFullYear(), c.v.getMonth() + 1, c.v.getDate());
        if (c.t === 'n' && c.z && window.XLSX && XLSX.SSF && XLSX.SSF.is_date(c.z)) {
            var p = XLSX.SSF.parse_date_code(c.v);
            if (p) return _ymd(p.y, p.m, p.d);
        }
        if (typeof c.v === 'number') return String(Math.round(c.v * 1e6) / 1e6);
        // 여러 줄 칸은 앞 빈칸을 살린다(원본 모양 ' - 프로젝트명: …' — 원본저장도 그대로 쓴다), 한 줄 칸은 양끝을 뗀다
        var sv = String(c.v);
        return /\n/.test(sv) ? sv.replace(/\s+$/, '') : sv.replace(/^\s+|\s+$/g, '');
    };
    var _monthOf = function (t) {     // '26년 1월' → [2026, 1]
        var m = String(t || '').match(/(\d{2,4})\s*년\s*(\d{1,2})\s*월/);
        if (!m) return null;
        var y = +m[1]; if (y < 100) y += 2000;
        return [y, +m[2]];
    };
    // 넣을 것 묶음 — { formId, fields:[[key,val]], rows:{sid:[[cells…]]}, label, title }
    var _importPlan = function (formId, label) { return { formId: formId, label: label, fields: [], rows: {}, title: '' }; };
    var _pf = function (plan, key, v) { if (_str(v) !== '') plan.fields.push([key, v]); };
    var _pr = function (plan, sid, cells) {
        if (!cells.some(function (c) { return _str(c) !== ''; })) return;
        (plan.rows[sid] = plan.rows[sid] || []).push(cells);
    };
    // 사람 줄이 '같은 줄' 인지 가르는 열쇠 — 참여 인력은 이름(소속은 모두 같다), Revision 은 일자+리비전, 나머지는 첫 칸
    var _revKey = function (c) { return (_str(c[0]) || _str(c[1])) ? _str(c[0]) + '|' + _str(c[1]) : _str(c[3]); };
    var ROW_KEY = {
        dp_people: function (c) { return _str(c[1]); },
        dp_rev: function (c) { return _revKey(c); }, di_rev: function (c) { return _revKey(c); },
        _: function (c) { return _str(c[0]); }
    };
    var _applyPlan = function (plan, srcName) {
        var nRows = 0;
        Object.keys(plan.rows).forEach(function (k) { nRows += plan.rows[k].length; });
        var unit = window.mcActiveUnit || '';
        var msg = plan.label + ' ' + srcName + '\n'
            + (plan.title ? _t('파일 제목: ', 'File title: ') + plan.title + '\n' : '')
            + (unit ? _t('넣을 곳: 지금 모델 ', 'Into model ') + unit + '\n' : '')
            + _t('칸 ' + plan.fields.length + '개 · 표 줄 ' + nRows + '개를 넣습니다. 같은 칸에 지금 적힌 값은 파일 값으로 바뀝니다(파일에서 빈 칸은 그대로). 넣을까요?',
                 plan.fields.length + ' fields · ' + nRows + ' table rows. Existing values in those cells will be replaced. Import?');
        if (!plan.fields.length && !nRows) { _toast('⚠️ ' + _t('읽은 값이 없습니다 — 원본 양식의 문서인지 확인해 주세요.', 'Nothing read.'), 'error'); return false; }
        if (!confirm(msg)) return false;
        plan.fields.forEach(function (kv) { window._docSetField(plan.formId, kv[0], kv[1]); });
        // 사람 줄 — 이미 같은 첫 칸 글의 사람 줄이 있으면 그 줄을 고친다(두 번 불러와도 줄이 늘지 않게)
        Object.keys(plan.rows).forEach(function (sid) {
            plan.rows[sid].forEach(function (cells) {
                var V = window._docFormValues(plan.formId), rows = (V.t[sid] || []).filter(function (r) { return /^r/.test(r.id); });
                var kf = ROW_KEY[sid] || ROW_KEY._, kv = kf(cells);
                var hit = kv ? rows.filter(function (r) { return kf(r.cells) === kv; })[0] : null;
                var rid = hit ? hit.id : null;
                if (!rid) {
                    window._docXrowAdd(plan.formId, sid);
                    var after = (window._docFormValues(plan.formId).t[sid] || []).filter(function (r) { return /^r/.test(r.id); });
                    rid = after.length ? after[after.length - 1].id : null;
                }
                if (!rid) return;
                cells.forEach(function (v, ci) { if (_str(v) !== '') window._docSetField(plan.formId, 'x|' + sid + '|' + rid + '|' + ci, v); });
                Object.keys(cells.months || {}).forEach(function (ym) { window._docSetField(plan.formId, _pplMonthKey(rid, ym), cells.months[ym]); });   // 참여 인력 — 달마다 다른 참여율
            });
        });
        if (window._docRender) window._docRender();
        _toast('📂 ' + plan.label + ' — ' + _t('칸 ' + plan.fields.length + '개 · 표 줄 ' + nRows + '개를 넣었습니다.', plan.fields.length + ' fields · ' + nRows + ' rows imported.'), 'success');
        return true;
    };
    // 지금 보이는 표 줄의 값(서식 줄) — 사람 이름으로 참여 인력 줄을 맞출 때
    var _rowsNow = function (formId, sid) { return (window._docFormValues(formId).t[sid] || []); };

    /** 기존 개발발의서(.xlsx) → 넣을 것 묶음(순수하게 읽기만 — 하네스가 직접 본다) */
    window.devProposalReadXlsx = function (wb) {
        var plan = _importPlan('dev-proposal', _t('개발발의서', 'Dev proposal'));
        var sh = function (n) { return wb.Sheets[n] || null; };
        var S1 = sh('1. 발의서'), S2 = sh('2. Revision'), S3 = sh('3. 추정재료비목표'), S4 = sh('4, 제품개발투자비용'), S5 = sh('첨부1. 인건비 산출양식');
        if (!S1) return plan;
        plan.title = _xlsxCell(S1, 'D10');
        Object.keys(DP_S1_CELLS).forEach(function (k) { _pf(plan, k, _xlsxCell(S1, DP_S1_CELLS[k])); });
        if (S2) {
            for (var i = 0; i < 20; i++) {
                var rv = ['B', 'C', 'D', 'E'].map(function (c) { return _xlsxCell(S2, c + (9 + i)); });
                if (i === 0) { ['rev|date', 'rev|rev', 'rev|page', 'rev|hist'].forEach(function (k, ci) { _pf(plan, k, rv[ci]); }); }
                else _pr(plan, 'dp_rev', rv);
            }
        }
        if (S3) {
            _pf(plan, '환율 (원/$)', _xlsxCell(S3, 'F6'));
            _pf(plan, '목표 열 이름', _xlsxCell(S3, 'G7')); _pf(plan, '비교 열 이름', _xlsxCell(S3, 'H7'));
            window.DEV_COST_ROWS.forEach(function (r) {
                ['G', 'H', 'I'].forEach(function (c) { _pf(plan, 'cost|' + r[2] + '|' + c, _xlsxCell(S3, c + r[2])); });
            });
            _pf(plan, '예상판매가 ($)', _xlsxCell(S3, 'G33'));
        }
        if (S4) {
            INV_FIELDS.forEach(function (fd) { _pf(plan, fd.key, _xlsxCell(S4, fd.key.slice(4))); });
        }
        if (S5) {
            _pf(plan, '개발인건비 (원)', _xlsxCell(S5, 'J4'));
            var colL = function (n) { return _colOf(n); };
            var months = [];
            for (var mi = 0; mi < MONTHS_MAX; mi++) months.push(_monthOf(_xlsxCell(S5, colL(5 + mi) + '8')));
            var lastUsed = -1, dept = '';
            var people = [];
            for (var r = 9; r < 9 + PEOPLE_MAX; r++) {
                var name = _xlsxCell(S5, 'C' + r), own = _xlsxCell(S5, 'B' + r);
                dept = own || dept;     // 소속은 합친 칸이라 첫 줄에만 있다 — 새 사람 줄에만 이어받는다(멤버 줄은 앱 값 그대로)
                if (!name) continue;
                var mv = {}, cnt = {}, pct = '', best = 0, first = -1, last = -1;
                for (var mj = 0; mj < MONTHS_MAX; mj++) {
                    var pv = _xlsxCell(S5, colL(5 + mj) + r);
                    if (pv !== '' && !isNaN(+pv) && +pv > 0) {
                        var pc = String(Math.round(+pv * 1000) / 10);
                        mv[mj] = pc; cnt[pc] = (cnt[pc] || 0) + 1;
                        if (first < 0) first = mj; last = mj;
                        if (mj > lastUsed) lastUsed = mj;
                    }
                }
                // 참여율 칸 = 가장 많이 나온 값, 그와 다른 달(사이의 빈 달은 0)만 달 칸으로 — 모든 달이 같으면 달 칸은 안 적는다
                Object.keys(cnt).forEach(function (pc) { if (cnt[pc] > best) { best = cnt[pc]; pct = pc; } });
                var odd = {};
                for (var mk = first; first >= 0 && mk <= last; mk++) {
                    var vv = mv[mk] || '0';
                    if (vv !== pct && months[mk]) odd[_pplYm({ y: months[mk][0], m: months[mk][1] })] = vv;
                }
                var prow = [dept, name, _xlsxCell(S5, 'D' + r), _xlsxCell(S5, 'E' + r), pct];
                prow.months = odd;
                people.push({ own: own, row: prow, note: _xlsxCell(S5, 'V' + r) });
            }
            var ms = function (k, mo) {     // 참여 시작/끝 월 — 지금 자동값과 같은 달이면 넣지 않는다(날짜만 다른 같은 달)
                if (!mo) return;
                var cur = _str((DOC_AUTO_FN_MS(k)) || '');
                if (cur.slice(0, 7) === _ymd(mo[0], mo[1], 1).slice(0, 7)) return;
                _pf(plan, k, _ymd(mo[0], mo[1], 1));
            };
            ms('참여 시작 월', months[0]);
            ms('참여 끝 월', lastUsed >= 0 ? months[lastUsed] : null);
            // 참여 인력 — Summary 멤버 줄과 이름이 같으면 그 줄의 칸으로, 아니면 사람 줄로
            var now = _rowsNow('dev-proposal', 'dp_people');
            people.forEach(function (pp) {
                var p = pp.row, at = -1;
                now.forEach(function (row, i) { if (/^f\d+$/.test(row.id) && _str(row.cells[1]) === p[1]) at = +row.id.slice(1); });
                if (at >= 0) {
                    var mine = [pp.own].concat(p.slice(1));
                    ['dept', 'name', 'title', 'role', 'pct'].forEach(function (k, ci) { _pf(plan, 'ppl|' + at + '|' + k, mine[ci]); });
                    Object.keys(p.months || {}).forEach(function (ym) { _pf(plan, _pplMonthKey('f' + at, ym), p.months[ym]); });
                    _pf(plan, 'ppln|f' + at, pp.note);
                } else _pr(plan, 'dp_people', p);
            });
        }
        return plan;
    };
    // 참여 시작/끝 월의 지금 자동값(Summary 마일스톤) — 같은 달이면 넣지 않으려고
    var DOC_AUTO_FN_MS = function (k) {
        var ctx = window._dgCollect ? window._dgCollect() : { meta: {} };
        var r = window.DOC_AUTO_HOOKS.dp(ctx, k === '참여 시작 월' ? 'ms:기획Start' : 'ms:DVR');
        return r && r.v;
    };

    /** 기존 설계입력기준서 — 백엔드가 양식 {{칸}} 자리로 읽은 값 → 넣을 것 묶음 */
    // 'tim.r<N>.c0' 처럼 있는 줄 번호를 전부(사이가 비어도) 차례대로
    var _rowNums = function (v, prefix, tail) {
        var rx = new RegExp('^' + prefix.replace(/\./g, '\\.') + '(\\d+)' + tail.replace(/\./g, '\\.') + '$'), out = [];
        Object.keys(v || {}).forEach(function (k) { var m = rx.exec(k); if (m) out.push(+m[1]); });
        return out.sort(function (a, b) { return a - b; });
    };
    window.designInputPlanFromValues = function (v) {
        var plan = _importPlan('design-input', _t('설계입력기준서', 'Design input'));
        plan.title = v.title || '';
        _pf(plan, '프로젝트 코드', v.code); _pf(plan, '과제명', v.title); _pf(plan, '프로젝트 팀', v.team); _pf(plan, '작성자', v.writer);
        _rowNums(v, 'rev.r', '.c0').forEach(function (n) {
            var rv = [0, 1, 2, 3].map(function (c) { return v['rev.r' + n + '.c' + c] || ''; });
            if (n === 1) ['rev|date', 'rev|rev', 'rev|page', 'rev|hist'].forEach(function (k, ci) { _pf(plan, k, rv[ci]); });
            else _pr(plan, 'di_rev', rv);
        });
        for (var q = 1; q <= 10; q++) { _pf(plan, 'req|r' + q + '|c2', v['req.r' + q + '.c2']); _pf(plan, 'req|r' + q + '|c3', v['req.r' + q + '.c3']); }
        for (var c = 1; c <= 4; c++) [1, 2, 3].forEach(function (k) { _pf(plan, 'cmp|r' + c + '|c' + k, v['cmp.r' + c + '.c' + k]); });
        for (var b = 1; b <= 4; b++) _pf(plan, 'bm|r' + b + '|c2', v['bm.r' + b + '.c2']);
        _pf(plan, 'bm|note', v['bm.r1.c3']);
        for (var t = 1; t <= 6; t++) { _pf(plan, 'tch|r' + t + '|c2', v['tch.r' + t + '.c2']); _pf(plan, 'tch|r' + t + '|c3', v['tch.r' + t + '.c3']); }
        var elec = [];
        _rowNums(v, 'elec.l', '').forEach(function (e) { if (_str(v['elec.l' + e])) elec.push(v['elec.l' + e]); });
        _pf(plan, 'Electrical Spec', elec.join('\n'));
        // 타이밍 — 지원 해상도·EDID 줄과 해상도가 같으면 그 줄의 칸, 아니면 사람 줄
        var auto = {};
        _timData().list.forEach(function (m) { auto[m.key] = 1; });
        _rowNums(v, 'tim.r', '.c0').forEach(function (r) {
            var cells = [];
            for (var ci = 0; ci < TIM_COLS; ci++) cells.push(v['tim.r' + r + '.c' + ci] || '');
            var md = String(cells[0]).match(/(\d{3,5})\s*[x×X]\s*(\d{2,5})/);
            var key = (md && cells[10] && window.resKeyOf) ? window.resKeyOf(md[1] + 'x' + md[2] + '@' + cells[10] + (/\bRB\b/i.test(cells[0]) ? ' (RB)' : '')) : '';
            if (key && auto[key]) cells.forEach(function (cv, k) { _pf(plan, 'tim|' + key + '|c' + k, cv); });
            else _pr(plan, 'di_tim', cells);
        });
        return plan;
    };
    var _importProposalXlsx = async function (file) {
        if (!window.XLSX) { _toast('⚠️ ' + _t('엑셀 읽기 라이브러리가 없습니다.', 'XLSX library missing.'), 'error'); return; }
        var wb;
        try { wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellNF: true }); }   // cellNF — 날짜 칸을 날짜 서식으로 알아보려고(없으면 46101 같은 숫자)
        catch (e) { _toast('⚠️ ' + _t('엑셀을 읽지 못했습니다: ', 'Could not read: ') + ((e && e.message) || e), 'error'); return; }
        if (!wb.Sheets['1. 발의서']) {
            _toast('⚠️ ' + _t('개발발의서 양식이 아닙니다(\'1. 발의서\' 시트 없음).', 'Not a dev proposal workbook.'), 'error'); return;
        }
        _applyPlan(window.devProposalReadXlsx(wb), file.name);
    };
    var _importDesignDocx = async function (file) {
        var fd = new FormData();
        fd.append('template', 'design-input'); fd.append('file', file, file.name);
        var j = null, status = 0;
        try { var res = await fetch(BACKEND + '/doc/docx-fill-parse', { method: 'POST', body: fd }); status = res.status; j = await res.json(); }
        catch (e) { j = { ok: false, error: (e && e.message) || String(e) }; }
        if (!j || !j.ok) {
            _toast('⚠️ ' + (status === 404 && !(j && j.error)
                ? _t('백엔드를 업데이트·재시작해야 기존 설계입력기준서를 읽을 수 있습니다.', 'Restart the backend to import .docx.')
                : _t('설계입력기준서를 읽지 못했습니다: ', 'Could not read: ') + ((j && j.error) || '')), 'error');
            return;
        }
        if ((j.missing || []).length) _toast('ℹ️ ' + _t('원본에서 못 찾은 부분: ', 'Not found in the file: ') + j.missing.join(', '), 'warning');
        _applyPlan(window.designInputPlanFromValues(j.values || {}), file.name);
    };

    // ── 📂 불러오기 — 개발의뢰서(.html) · 기존 발의서(.xlsx) · 기존 기준서(.docx) ─────────────────
    var _importFile = async function (file) {
        var nm = file.name || '';
        if (/\.xlsx?$|\.xlsm$/i.test(nm)) return _importProposalXlsx(file);
        if (/\.docx$/i.test(nm)) return _importDesignDocx(file);
        if (!/\.html?$/i.test(nm)) {
            _toast('⚠️ ' + _t('넣을 수 있는 파일: 개발의뢰서(.html) · 개발발의서(.xlsx) · 설계입력기준서(.docx)', 'Import .html request · .xlsx proposal · .docx design input'), 'error');
            return;
        }
        _applyDevRequest(await file.text(), file.name, _t('그룹웨어 개발의뢰서를 저장한 파일인지 확인해 주세요.', 'Check the file.'));
    };
    // 읽은 의뢰서를 프로젝트에 한 번 넣는다 — 파일·그룹웨어 두 입구가 같이 쓴다
    var _applyDevRequest = function (html, srcName, hint, meta) {
        var r = window.devRequestParseHtml(html);
        if (!r.pairs.length || !/의뢰/.test(html)) {
            _toast('⚠️ ' + _t('개발의뢰서 칸을 찾지 못했습니다 — ', 'No dev request fields found — ') + (hint || ''), 'error');
            return false;
        }
        var old = _req();
        if (old && old.docNo && r.docNo && old.docNo !== r.docNo
            && !confirm(_t('이 프로젝트엔 다른 개발의뢰서(' + old.docNo + ')가 들어 있습니다. ' + r.docNo + ' 로 바꿀까요?', 'Replace the dev request?'))) return false;
        window.tabData = window.tabData || {};
        window.tabData.devRequest = { file: srcName, importedAt: new Date().toISOString(), docNo: r.docNo, title: r.title, map: r.map, pairs: r.pairs };
        if (meta && meta.docId) window.tabData.devRequest.gwDocId = String(meta.docId);   // 그룹웨어에서 가져왔으면 그 문서 id(다시 열 때)
        if (window._markNonGanttDirty) window._markNonGanttDirty();
        if (window._docRender) window._docRender();
        _toast('📥 ' + _t('개발의뢰서 ', 'Dev request ') + (r.docNo || '') + ' — ' + r.pairs.length + _t('칸을 읽었습니다(세 모델·두 문서가 같이 씁니다).', ' fields read.'), 'success');
        return true;
    };
    DP_FORM.importFile = _importFile;
    DI_FORM.importFile = _importFile;

    // ── 🏢 그룹웨어에서 바로 가져오기 (2026-12-02 사용자 요청) ─────────────────────────────
    //   [📂 불러오기] → 이 프로젝트의 개발 의뢰서 목록(js/47 `_apvFindProjectDocs` — 프로젝트 키워드로 거르는 규칙은 거기 한 곳)
    //   → 고르면 백엔드 `/gw/approval/body-html`(읽기 전용, **그룹웨어 탭을 이동시키지 않는다**)로 문서 한 장의 HTML 을 받아
    //   파일과 **같은 파서**로 읽는다. 실측: 같은 의뢰서를 저장 파일·그룹웨어 원문으로 읽어 76칸이 글자까지 같았다.
    //   창 안 '📄 저장한 파일(.html)로' 는 그룹웨어가 안 될 때의 길(로그인 실패면 바로 파일 고르기로 간다).
    //   양식 이름은 그룹웨어가 돌려주는 그대로(데이터) — 실측 '개발 의뢰서'(띄어쓰기 있음).
    window.DEV_REQ_GW_FORMS = window.DEV_REQ_GW_FORMS || ['개발 의뢰서'];
    var _fileLink = function () {
        return '📄 <a href="#" onclick="window._docGwClose(); window._docImportFilePick(); return false;">'
             + _t('파일로 불러오기 — 저장한 의뢰서(.html) · 기존 개발발의서(.xlsx) · 기존 설계입력기준서(.docx)', 'Import a file — .html request · .xlsx proposal · .docx design input') + '</a>';
    };
    window.devRequestGwChoose = async function (d) {
        _toast('📥 ' + _t('그룹웨어에서 의뢰서를 읽는 중… ', 'Reading the request… ') + (d.docNum || ''), 'info');
        var j = null, status = 0;
        try { var res = await fetch(BACKEND + '/gw/approval/body-html?docId=' + encodeURIComponent(d.id)); status = res.status; j = await res.json(); }
        catch (e) { j = { ok: false, message: status === 404 ? 'HTTP 404' : ((e && e.message) || String(e)) }; }
        if (!j || !j.ok || !j.html) {
            _toast('⚠️ ' + (status === 404
                ? _t('백엔드를 업데이트·재시작해야 그룹웨어에서 바로 가져올 수 있습니다 — 지금은 저장한 .html 파일로 불러오세요.', 'Restart the backend — use a saved .html for now.')
                : _t('의뢰서를 읽지 못했습니다: ', 'Could not read: ') + ((j && j.message) || '')), 'error');
            return false;
        }
        return _applyDevRequest(j.html, _t('그룹웨어 ', 'groupware ') + (j.docNum || d.docNum || ''),
                                _t('그룹웨어 문서가 개발 의뢰서인지 확인해 주세요.', 'Check the document.'), { docId: d.id });
    };
    // 🏢 [2026-12-08 사용자 신고 "그룹웨어 검색해서 채워주는 기능이 아무것도 안 됐다"]
    //   예전 찾기는 프로젝트 키워드 **하나**로 제목 검색 → 그중 의뢰서만 걸렀다. 첫 키워드(메일키워드 'STELLAR')가
    //   다른 문서(E.C.O 등)에 걸리면 거기서 멈추고, 의뢰서 제목은 'LNW S32 UPR/LWR/TPR 개발 의뢰서' 라 0건이 됐다.
    //   → 개발 의뢰서를 **양식 이름으로 전부**(실측 32건, 한 번 조회) 받아 이 프로젝트 말이 제목에 든 것을 위로 올린다(⭐).
    //   점수 어휘: 모델·키워드·프로젝트명 = 3, 제품구분자(UPR·TPR…)·인치 = 2, 고객사 = 1 (데이터 DEV_REQ_RANK).
    window.DEV_REQ_RANK = window.DEV_REQ_RANK || { strong: 3, unit: 2, customer: 1, minLen: 3, listLimit: 80 };
    var _rankWords = function () {
        var R = window.DEV_REQ_RANK, pm = window.projectMeta || {}, out = [];
        var cust = String(pm.고객사 || '').split(/[>\/,]/).map(_norm).filter(Boolean);
        var add = function (s, w) {
            s = _str(s); if (!s) return;
            var n = _norm(s); if (!n) return;
            if (w === R.strong && cust.indexOf(n) >= 0) w = R.customer;   // 'LNW>STELLAR32' 의 'LNW' 는 고객사 — 강한 말이 아니다
            if (n.length < R.minLen && w !== R.unit) return;   // 짧은 말은 남의 프로젝트를 통째로 건다 — 제품구분자만 예외
            if (out.some(function (x) { return x.n === n; })) return;
            out.push({ s: s, n: n, w: w });
        };
        var kws = window._apvProjectKeywords ? window._apvProjectKeywords() : [];
        kws.forEach(function (k) {
            add(k, R.strong);
            // 'LNW>STELLAR32' · 'STELLAR32 32"' 같은 말은 조각으로도 본다
            String(k).split(/[>\/,\s"“”()]+/).forEach(function (t) { if (_norm(t).length >= R.minLen && !/^\d+$/.test(t)) add(t, R.strong); });
        });
        var units = [];
        try { units = (window.getMcUnits ? window.getMcUnits() : (window.tabData && window.tabData.mcUnits)) || []; } catch (e) { units = []; }
        units.forEach(function (u) { if (_norm(u).length >= 2) add(u, R.unit); });
        var inch = String(pm.인치 || pm.사이즈 || '').match(/\d+(\.\d+)?/);
        if (inch) add(inch[0] + '"', R.unit);
        String(pm.고객사 || '').split(/[>\/,]/).forEach(function (c) { add(c, R.customer); });
        return out;
    };
    window.devRequestRank = function (docs, words) {
        words = words || _rankWords();
        var used = [];
        (docs || []).forEach(function (d) {
            var t = _norm(d.title), raw = String(d.title || '').toLowerCase(), sc = 0, strong = false;
            words.forEach(function (w) {
                // 영숫자로만 된 말은 **낱말 경계**로 — 'UPR' 이 'Upright' 안에서 걸리지 않게
                var hit = /^[a-z0-9."]+$/.test(w.n)
                    ? new RegExp('(^|[^a-z0-9])' + w.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])').test(raw.replace(/\s+/g, ' '))
                    : t.indexOf(w.n) >= 0;
                if (!hit) return;
                sc += w.w;
                if (w.w >= window.DEV_REQ_RANK.strong) strong = true;
                if (w.w > window.DEV_REQ_RANK.customer && used.indexOf(w.s) === -1) used.push(w.s);
            });
            // ⭐ 는 모델·키워드(강한 말)가 맞았을 때만 — 고객사·제품구분자·인치만 맞은 것은 순서에만 쓴다(같은 고객 의뢰서가 수십 건이다)
            d._score = sc;
            d._hit = strong ? sc : 0;
        });
        docs.sort(function (a, b) {
            return (b._score - a._score) || String(b.draftedAt || '').localeCompare(String(a.draftedAt || ''));
        });
        return { docs: docs, hitWords: used };
    };
    var _importPick = async function () {
        if (!window._docGwOpen) { window._docImportFilePick(); return; }
        if (window._gwEnsureLogin) {
            var g = await window._gwEnsureLogin();
            if (!g || !g.ok) {
                _toast('🔒 ' + ((g && g.message) || _t('그룹웨어 로그인이 필요합니다.', 'Groupware login required.'))
                       + _t(' — 저장한 .html 파일로 불러옵니다.', ' — pick a saved .html file.'), 'warning');
                window._docImportFilePick();
                return;
            }
        }
        _toast('🔍 ' + _t('그룹웨어에서 개발 의뢰서를 찾는 중…', 'Searching…'), 'info');
        var forms = window.DEV_REQ_GW_FORMS, all = [], errs = [];
        for (var i = 0; i < forms.length; i++) {
            try {
                var res = await fetch(BACKEND + '/gw/approval/doclist?box=all&duration=all&searchtype=formName'
                    + '&limit=' + encodeURIComponent(window.DEV_REQ_RANK.listLimit) + '&keyword=' + encodeURIComponent(forms[i]));
                var j = await res.json();
                if (j && j.ok === false) { errs.push(j.message || ('HTTP ' + res.status)); continue; }
                ((j && j.docs) || []).forEach(function (d) {
                    if (_norm(d.formName) !== _norm(forms[i])) return;          // 양식 이름이 정확히 같은 것만
                    if (d.readable === false) return;                           // 열람 권한 없는 문서는 못 읽는다
                    if (!all.some(function (x) { return String(x.id) === String(d.id); })) all.push(d);
                });
            } catch (e) { errs.push((e && e.message) || String(e)); }
        }
        if (!all.length && errs.length) {
            _toast('⚠️ ' + _t('그룹웨어 조회 실패: ', 'Groupware lookup failed: ') + errs[0] + _t(' — 저장한 파일로 불러오세요.', ''), 'error');
            window._docImportFilePick();
            return;
        }
        var rk = window.devRequestRank(all);
        var cur = _req();
        window._docGwOpen({
            docs: rk.docs, keyword: '', total: all.length, scope: 'ranked', hitWords: rk.hitWords,
            forms: forms, title: _t('개발 의뢰서', 'Dev request') + (cur && cur.docNo ? ' (' + _t('지금: ', 'now: ') + cur.docNo + ')' : ''),
            footHtml: _fileLink(),
            onChoose: function (d) { window.devRequestGwChoose(d); }
        });
    };
    window.devRequestGwPick = _importPick;
    // 이미 가져온 의뢰서를 그룹웨어에서 다시 읽는다(의뢰서가 고쳐졌을 때) — 고르기 없이 그 문서 id 로
    window.devRequestGwReload = function () {
        var r = _req();
        if (!r || !r.gwDocId) { _importPick(); return; }
        window.devRequestGwChoose({ id: r.gwDocId, docNum: r.docNo || '' });
    };
    // 🏢 문서 위 한 줄(화면 전용) — 의뢰서를 가져왔는지·무엇인지 보이고, 바로 찾기·다시 가져오기
    var _topHtml = function () {
        var r = _req();
        var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
        var btn = 'padding:3px 10px; font-size:11.5px; cursor:pointer; border:1px solid var(--ui-accent, #00707d); border-radius:6px;'
                + ' background:#fff; color:var(--ui-accent, #00707d); font-weight:600; white-space:nowrap;';
        var h = '<div class="doc-noprint dev-req-bar" style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin:0 0 10px;'
              + ' padding:7px 10px; border:1px solid var(--ui-cell-line, #cfe3e5); border-radius:6px; background:var(--ui-zebra, #f7fbfb); font-size:12px;">'
              + '<b style="color:var(--ui-accent, #00707d); white-space:nowrap;">🏢 ' + esc(_t('개발 의뢰서', 'Dev request')) + '</b>';
        if (r && (r.pairs || []).length) {
            h += '<span style="flex:1; min-width:200px; color:#333;">' + esc(r.docNo || '') + ' · ' + esc(r.title || r.file || '')
               + ' <span style="color:#888;">(' + (r.pairs || []).length + _t('칸', ' fields')
               + (r.importedAt ? ' · ' + esc(String(r.importedAt).slice(0, 10)) + _t(' 가져옴', '') : '') + ')</span></span>';
            if (r.gwDocId) h += '<button style="' + btn + '" onclick="window.devRequestGwReload()" title="' + esc(_t('같은 의뢰서를 그룹웨어에서 다시 읽습니다(의뢰서가 고쳐졌을 때)', 'Re-read the same request')) + '">🔄 ' + esc(_t('다시 가져오기', 'Reload')) + '</button>';
            h += '<button style="' + btn + '" onclick="window.devRequestGwPick()">🔍 ' + esc(_t('다른 의뢰서 고르기', 'Pick another')) + '</button>';
        } else {
            h += '<span style="flex:1; min-width:200px; color:#555;">' + esc(_t('아직 안 가져왔습니다 — 그룹웨어에서 이 프로젝트의 개발 의뢰서를 찾아 고르면 배경·목표·사양·판매가 칸이 채워집니다(세 모델·두 문서 공용).',
                                                                              'Not imported yet — pick the request from groupware to fill the fields.')) + '</span>'
               + '<button style="' + btn + ' background:var(--ui-accent, #00707d); color:#fff;" onclick="window.devRequestGwPick()">🏢 ' + esc(_t('그룹웨어에서 찾기', 'Find in groupware')) + '</button>'
               + '<button style="' + btn + '" onclick="window._docImportFilePick()">📄 ' + esc(_t('파일로', 'From file')) + '</button>';
        }
        return h + '</div>';
    };
    DP_FORM.topHtml = _topHtml;
    DI_FORM.topHtml = _topHtml;
    DP_FORM.importPick = _importPick;
    DI_FORM.importPick = _importPick;

    // 💱 [2026-12-22 사용자 요청] 금액 칸에 다른 통화로 적으면 이 문서 환율로 바꾼다 — M.C Table 과 같은 규칙.
    //   달러 칸(3번 목표·비교, 4번 추정 M.C)에 `12000원`·`₩12,000` → 달러, 원 칸(4번 금액, 개발인건비)에 `$100`·`100 USD` → 원.
    //   환율 = 헤더 환율(`_rate`). 원래 금액·환율은 그 칸의 말풍선(`fx|<칸>` 에 저장, 비고는 안 씀).
    //   ⚠️ 문서 칸은 `input` 마다 저장(js/67 body.oninput) — 칸을 벗어날 때(change) 값을 바꾸고 input 을 다시 보낸다.
    //   ⚠️ 그대로 두면 `_nz` 가 기호를 떼어 `12000원` 을 12,000 달러로 셌다.
    window.DP_MONEY_CELLS = window.DP_MONEY_CELLS || {
        usd: [/^cost\|\d+\|[GH]$/, /^inv\|H\d+$/],
        krw: [/^inv\|I\d+$/, /^개발인건비 \(원\)$/]
    };
    var USD_MARK2 = /\$|\busd\b|달러/i;
    var _dpRateNow = function () {
        return _rate();
    };
    var _dpPaintTips = function () {
        var fd = (window._docDataOf ? (window._docDataOf(DP_FORM_ID) || {}).fields : null) || {};
        [].forEach.call(document.querySelectorAll('#doc-page-body input[data-doc-key]'), function (el) {
            var memo = fd['fx|' + el.getAttribute('data-doc-key')];
            if (memo) { el.classList.add('fx-conv'); el.title = _t('원래 금액 ', 'Entered as ') + memo.replace(' @', _t(' · 환율 ', ' · rate ')); }
        });
    };
    (function () {   // 문서가 다시 그려질 때마다(js/67 은 본문을 통째로 다시 쓴다)
        var go = function () {
            var host = document.getElementById('doc-page-body'); if (!host || host._fxTipObs) return;
            var pend = false;
            host._fxTipObs = new MutationObserver(function () { if (pend) return; pend = true; setTimeout(function () { pend = false; _dpPaintTips(); }, 40); });
            host._fxTipObs.observe(host, { childList: true });
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    })();
    document.addEventListener('change', function (e) {
        var el = e.target, key = el && el.getAttribute && el.getAttribute('data-doc-key');
        if (!key || !el.closest || !el.closest('#doc-page-body')) return;
        var M = window.DP_MONEY_CELLS, hit = function (arr) { return arr.some(function (re) { return re.test(key); }); };
        var toUsd = hit(M.usd), toKrw = !toUsd && hit(M.krw);
        if (!toUsd && !toKrw) return;
        var s = String(el.value || ''), krwM = (window.FX_KRW_MARK || /[원₩￦]|\bkrw\b/i).test(s), usdM = USD_MARK2.test(s);
        if (krwM === usdM || (toUsd && !krwM) || (toKrw && !usdM)) {   // 표시가 칸 통화와 같거나 없음 → 그대로(옛 원화 기록은 뗀다)
            var fd0 = (window._docDataOf ? (window._docDataOf(DP_FORM_ID) || {}).fields : null) || {};
            if (fd0['fx|' + key] && window._docSetField) { window._docSetField(DP_FORM_ID, 'fx|' + key, ''); el.classList.remove('fx-conv'); el.removeAttribute('title'); }
            return;
        }
        var n = parseFloat(s.replace(/[^0-9.\-]+/g, '')), r = _dpRateNow();
        if (!isFinite(n) || !(r > 0)) return;
        var rTxt = r.toLocaleString('en-US', { maximumFractionDigits: 2 });
        var memo = toUsd ? '₩' + Math.round(n).toLocaleString('en-US') + ' @' + rTxt : '$' + n.toLocaleString('en-US', { maximumFractionDigits: 4 }) + ' @' + rTxt;
        var out = toUsd ? String(Math.round(n / r * 100) / 100) : Math.round(n * r).toLocaleString('en-US');
        el.value = out;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        //   🗨 원래 금액은 비고가 아니라 그 칸의 말풍선(2026-12-22 사용자 지적) — 저장은 숨은 열쇠 `fx|<칸>`
        if (window._docSetField) window._docSetField(DP_FORM_ID, 'fx|' + key, memo);
        _dpPaintTips();
        if (window.showToast) window.showToast((toUsd ? _t('원화 → 달러 환산: ', 'KRW → USD: ') : _t('달러 → 원화 환산: ', 'USD → KRW: ')) + memo + ' = ' + (toUsd ? '$' : '₩') + out, 'info');
    }, true);

    window.DOC_FORMS = window.DOC_FORMS || [];
    [DP_FORM, DI_FORM].forEach(function (fm) {
        if (!window.DOC_FORMS.some(function (f) { return f.id === fm.id; })) window.DOC_FORMS.push(fm);
    });
})();
