// 🧮 값 점검 (2026-12-31) — 고객 사양·주요자재·모델 카드·개요 마일스톤이 부품표(bomByUnit)·메일과 어긋나는 곳을 찾는다.
//   "○○ 값 어긋난 데 있어" · "고객 사양이랑 부품표랑 맞아" · "○○ 사양 점검해줘". AI 0회, 읽기만 — 값을 고치지 않는다.
//   빈 칸은 어긋난 것으로 세지 않는다. 비교 규칙 낱말은 VALUE_CHECK(데이터).
(function (root) {
    var P = root.VALUE_CHECK = root.VALUE_CHECK || {
        kinds: {   // 부품표 품목 내역 → 부품 종류
            panel: /^(LCM|TFT|LCD|OPEN\s?CELL|FOG(?!\s?DB))\b/i, ad: /^PBA-AD\b/i, conv: /^PBA-CNV\b/i, tsp: /^(TSP|FOG\s?DB)\b/i, touchPart: /^(PBA-T\b|IC_TCH)/i,
            glass: /^GLASS\b/i, light: /^PBA-LED\b|^LED[_ ]?BD\b|WS2811/i
        },
        matKind: { PANEL: 'panel', 'AD BOARD': 'ad', CONVERTER: 'conv', 'TSP/GLASS': 'tsp' },
        kindName: { panel: '패널', ad: 'AD 보드', conv: '컨버터', tsp: '터치 센서', glass: '유리' },
        minRows: 10,          // 부품표 줄이 이보다 적으면 "없다" 를 근거로 쓰지 않는다
        pairs: [['기획Start', '기획Finish'], ['ESStart', 'ESEnd'], ['PPStart', 'PPEnd']],
        maxProjects: 5,
        alt: /대체|이원화|다원화|alternat|multi|멀티|2nd|second\s?source/i, altNear: 200   // 부품 이름 가까이에 이런 말이 있으면 대체 부품일 수 있다
    };
    var one = function (s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); };
    var nz = function (s) { return String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); };
    var cut = function (s, n) { s = one(s).replace(/\|/g, '/'); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
    var empty = function (s) { var x = one(s); return !x || /^(-|—|n\/?a)$/i.test(x); };
    /** 값에서 부품 이름 — "[제조사] 이름-파생 …" 의 첫 덩어리(이름과 첫 파생까지만 본다: 끝 리비전 글자는 다를 수 있다) */
    function partName(v) {
        var s = one(v).replace(/^\[[^\]]*\]\s*/, ''), m = /[A-Za-z0-9]{3,}(?:[-.][A-Za-z0-9]+)?/.exec(s);
        return m && /[A-Za-z]/.test(m[0]) ? m[0] : '';
    }
    /** 내역 글에서 형번 — 글자와 숫자가 섞인 6자 이상(-.로 이어진 것은 첫 파생까지) */
    function modelToken(d) {
        var T = one(d).match(/[A-Za-z0-9]+(?:[-.][A-Za-z0-9]+)*/g) || [];
        for (var i = 0; i < T.length; i++) if (/[A-Za-z]/.test(T[i]) && /\d/.test(T[i]) && nz(T[i]).length >= 6) return T[i].split('-').slice(0, 2).join('-');
        return '';
    }
    var rowsOfKind = function (rows, k) { return (rows || []).filter(function (r) { return P.kinds[k].test(one(r.OJTXP)); }); };
    var code = function (s) { return (String(s || '').match(/(?<!\d)\d{6}(?!\d)/) || [])[0] || ''; };
    var show = function (r) { return String(r.IDNRK || '').replace(/^0+/, '') + ' ' + cut(r.OJTXP, 46); };
    var spec = function (list, name) {
        var hit = (list || []).filter(function (r) { return one(r.sub || r.type).toLowerCase() === name.toLowerCase() && !empty(r.modelA); })[0];
        return hit ? one(hit.modelA) : '';
    };
    /** 메일에 그 이름(첫 낱말)이 대체 부품 이야기 가까이에 있나 */
    function altSeen(name, mails) {
        var w = String(name || '').split(/[-.]/)[0].toUpperCase(); if (w.length < 4) return false;
        return (mails || []).some(function (t) { var u = String(t).toUpperCase(), i = u.indexOf(w); while (i >= 0) { if (P.alt.test(t.slice(Math.max(0, i - P.altNear), i + P.altNear))) return true; i = u.indexOf(w, i + 1); } return false; });
    }
    /** 순수 함수 — {td, mails:[글], qty:{모델: [수량 어긋남]|null}} → {bad:[줄], ask:[줄], seen:{units, bomUnits}} */
    function check(d) {
        var td = d.td || {}, bad = [], ask = [], boms = td.bomByUnit || {}, specs = td.briefSpecByUnit || {};
        var rowsOf = function (u) { var b = boms[u] || (Object.keys(boms).length === 1 && Object.keys(specs).length <= 1 ? boms[Object.keys(boms)[0]] : null); return (b && b.rows) || []; };
        var units = Object.keys(specs).filter(function (u) { return (specs[u] || []).some(function (r) { return !empty(r.modelA); }); }), lightUnits = Object.keys(boms).filter(function (u) { return rowsOfKind(boms[u].rows, 'light').length; });
        var add = function (L, unit, item, where, what) { L.push({ unit: unit, item: item, where: where, what: what }); };
        var compared = 0;
        units.forEach(function (u) {
            var S = specs[u] || [], rows = rowsOf(u); if (!rows.length) return; compared++;
            [['Panel', 'panel'], ['AD Board', 'ad'], ['Converter', 'conv']].forEach(function (x) {
                var v = spec(S, x[0]), n = partName(v), B = rowsOfKind(rows, x[1]);
                if (!n || !B.length || B.some(function (r) { return nz(r.OJTXP).indexOf(nz(n)) >= 0; })) return;
                var alt = altSeen(n, d.mails);
                add(alt ? ask : bad, u, P.kindName[x[1]], '고객 사양 "' + cut(v, 46) + '" ↔ 부품표 ' + B.slice(0, 2).map(show).join(' · '), alt ? '메일에 "' + n.split(/[-.]/)[0] + '" 가 대체 부품 이야기로 적혀 있습니다 — 일부러 다른 것인지 확인' : '맞아 보이는 쪽: 부품표 — 고칠 곳: 고객 사양');
            });
            var tg = spec(S, 'Touch or Glass'), tsp = rowsOfKind(rows, 'tsp'), ic = rowsOfKind(rows, 'touchPart'), gl = rowsOfKind(rows, 'glass');
            if (tg) {
                var says = /without|no\s*touch|none|glass|무/i.test(tg) ? 'glass' : /touch|pct|ir\b|터치|유/i.test(tg) ? 'touch' : '';
                var ps = ((td.documents || {})['product-spec#' + u] || {}), pv = ps.revisions ? ps.revisions[Object.keys(ps.revisions).sort().pop()] : ps, ht = one(((pv || {}).fields || {}).hasTouch);
                if (says === 'touch' && !tsp.length && !ic.length && gl.length) add(bad, u, '터치', '고객 사양 "' + cut(tg, 30) + '" ↔ 부품표에는 유리만(' + show(gl[0]) + ')' + (/^no$/i.test(ht) ? ' · 제품 사양서도 터치 없음' : ''), '맞아 보이는 쪽: 터치 없음 — 고칠 곳: 고객 사양');
                else if (says === 'glass' && tsp.length) add(bad, u, '터치', '고객 사양 "' + cut(tg, 30) + '" ↔ 부품표에 터치 센서(' + show(tsp[0]) + ')', '맞아 보이는 쪽: 터치 있음 — 고칠 곳: 고객 사양');
                else if (says === 'touch' && !tsp.length && !ic.length && rows.length >= P.minRows) add(ask, u, '터치', '고객 사양 "' + cut(tg, 30) + '" 인데 부품표에 터치 센서가 없습니다', '부품표(SAP)가 덜 채워졌는지 확인');
            }
            var lt = spec(S, 'Light');
            if (/\d\s*[VAW]\b/i.test(lt) && rows.length >= P.minRows && !rowsOfKind(rows, 'light').length) {
                var other = lightUnits.filter(function (x) { return x !== u; });
                add(other.length ? bad : ask, u, '장식 LED', '고객 사양 Light "' + cut(lt, 40) + '" ↔ 이 모델 부품표에 LED 보드 없음' + (other.length ? '(LED 보드는 ' + other.join('·') + ' 부품표에만)' : ''), other.length ? '맞아 보이는 쪽: 부품표 — 고칠 곳: 고객 사양(Light · Total)' : '부품표(SAP)가 덜 채워졌는지 확인');
            }
        });
        // 주요자재 ↔ 부품표: 품번의 종류 · 설명의 형번
        var models = td.projectModels || [];
        models.forEach(function (m, mi) {
            var u = one(m.unitId), rows = rowsOf(u); if (!rows.length) return;
            (m.materials || []).forEach(function (mt) {
                var cat = one(mt.category).toUpperCase(), kind = P.matKind[cat], c = code(mt.ktkPn) || code(mt.description); if (!kind || !c) return;
                var hit = rows.filter(function (r) { return String(r.IDNRK || '').replace(/^0+/, '') === c; })[0], B = rowsOfKind(rows, kind), who = u || ('모델 ' + (mi + 1));
                if (!hit) { if (B.length) add(bad, who, cat, '주요자재 ' + c + ' ' + cut(mt.description, 36) + ' ↔ 부품표 ' + B.slice(0, 2).map(show).join(' · '), '맞아 보이는 쪽: 부품표 — 고칠 곳: 개요 ▸ 주요자재'); return; }
                var is = Object.keys(P.kinds).filter(function (k) { return P.kinds[k].test(one(hit.OJTXP)); })[0];
                if (is === 'touchPart') is = null;
                if (is && is !== kind && !(kind === 'tsp' && is === 'glass')) { add(bad, who, cat, '주요자재 ' + cat + ' 칸의 ' + c + ' 는 부품표에서 ' + P.kindName[is] + '(' + cut(hit.OJTXP, 40) + ')' + (B.length ? ' — 부품표의 ' + P.kindName[kind] + ': ' + show(B[0]) : ''), '고칠 곳: 개요 ▸ 주요자재'); return; }
                var t = modelToken(mt.description);
                if (t && modelToken(hit.OJTXP) && nz(hit.OJTXP).indexOf(nz(t)) < 0) add(bad, who, cat, '주요자재 ' + c + ' 설명 "' + cut(mt.description, 36) + '" ↔ 부품표 "' + cut(hit.OJTXP, 40) + '"', '맞아 보이는 쪽: 부품표(' + t + ' / ' + modelToken(hit.OJTXP) + ') — 고칠 곳: 개요 ▸ 주요자재');
            });
        });
        // 모델 카드 모델명 ↔ 메일: 뒤 숫자·글자는 같은데 앞 글자만 다른 것
        var mails = (d.mails || []).join('\n');
        models.forEach(function (m, mi) {
            var name = one(m['KTK모델명']), x = /^([A-Z]{2,4})(\d{2,3}[A-Z]{1,4}\d{2,})$/.exec(name); if (!x) return;
            var re = new RegExp('(?<![A-Z])([A-Z]{2,4})' + x[2] + '(?![0-9A-Z])', 'g'), n = {}, h;
            while ((h = re.exec(mails))) if (h[1] !== x[1]) n[h[1] + x[2]] = (n[h[1] + x[2]] || 0) + 1;
            Object.keys(n).forEach(function (o) { add(ask, one(m.unitId) || ('모델 ' + (mi + 1)), '모델명', '모델 카드 "' + name + '" ↔ 메일에 "' + o + '" ' + n[o] + '곳', '어느 이름이 맞는지 확인(서류·인증서에 적히는 이름입니다)'); });
        });
        // 개요 마일스톤: 끝이 시작보다 앞
        var ms = ((td.summary || {}).milestones) || {};
        P.pairs.forEach(function (p) {
            [['date', '계획', bad], ['actualDate', '실적', ask]].forEach(function (k) {
                var a = one((ms[p[0]] || {})[k[0]]), b = one((ms[p[1]] || {})[k[0]]);
                if (k[0] === 'actualDate' && a === one((ms[p[0]] || {}).date) && b === one((ms[p[1]] || {}).date)) return;   // 계획 칸과 같은 값이면 한 번만 적는다
                if (a && b && b < a) add(k[2], '', '마일스톤', k[1] + ' 칸: ' + p[0] + ' ' + a + ' 인데 ' + p[1] + ' ' + b, '끝이 시작보다 앞 — 고칠 곳: 개요 ▸ 마일스톤');
            });
        });
        // 결재 끝난 설계변경의 수량 ↔ 저장된 부품표의 수량(비교는 js/149 가 한다). 어느 쪽이 맞는지는 모르므로 '확인할 것' 맨 위
        var qty = d.qty || {}, noQty = Object.keys(qty).filter(function (u) { return qty[u] === null; }), Q = [];
        Object.keys(qty).forEach(function (u) { (qty[u] || []).forEach(function (z) { add(Q, u, '부품 수량', z.code + ' — 결재 끝난 설계변경 ' + z.eco + ' ↔ 저장된 부품표 ' + z.bom + (z.x ? ' (' + (z.big === 'bom' ? '부품표가 ' : '문서가 ') + z.x + '배)' : ''), '어느 쪽이 맞는지 SAP 에서 지금 값을 확인'); }); });
        ask = Q.concat(ask);
        var got = Object.keys(boms).map(function (k) { return boms[k] && boms[k].rows && boms[k].rows.length ? String(boms[k].fetchedAt || '') : ''; }).filter(Boolean).sort()[0] || '';
        return { bad: merge(bad), ask: merge(ask), seen: { units: units.length, compared: compared, bomAt: got, noQty: noQty.length } };
    }
    /** 같은 말이 모델마다 되풀이되면 한 줄로(모델 이름을 모은다) */
    function merge(L) {
        var M = {}, out = [];
        L.forEach(function (x) { var k = x.item + '|' + x.where + '|' + x.what; if (M[k]) { if (x.unit && M[k].units.indexOf(x.unit) < 0) M[k].units.push(x.unit); return; } M[k] = { item: x.item, where: x.where, what: x.what, units: x.unit ? [x.unit] : [] }; out.push(M[k]); });
        return out;
    }
    function text(label, r) {
        var line = function (x, i) { return (i + 1) + '. **' + x.item + '**' + (x.units.length ? ' (' + x.units.join(' · ') + ')' : '') + ' — ' + x.where + '\n   - ' + x.what; };
        var L = ['### ' + label];
        if (r.seen.units > r.seen.compared) L.push('_고객 사양 모델 ' + r.seen.units + '개 중 ' + r.seen.compared + '개만 부품표와 견줬습니다. 걸린 것이 없어도 모두 맞다는 뜻은 아닙니다._');
        if (r.seen.bomAt) { var t = new Date(r.seen.bomAt), days = Math.floor((Date.now() - t) / 864e5); if (!isNaN(days)) L.push('_부품표 받은 날 ' + (t.getMonth() + 1) + '/' + t.getDate() + ' (' + days + '일 전) — 그 뒤 설계변경은 빠져 있을 수 있습니다._'); }
        if (r.seen.noQty) L.push('_설계변경 문서를 읽지 못해 부품 수량은 견주지 못했습니다(어긋난 것이 없다는 뜻은 아닙니다)._');
        if (r.bad.length) L.push('**어긋난 것 ' + r.bad.length + '건**', r.bad.map(line).join('\n'));
        if (r.ask.length) L.push('**사람이 확인할 것 ' + r.ask.length + '건**', r.ask.map(line).join('\n'));
        if (!r.bad.length && !r.ask.length) L.push(r.seen.compared ? '비교한 값에서는 어긋난 것을 찾지 못했습니다.' : '고객 사양과 견줄 부품표가 없어 부품 비교는 하지 못했습니다. 다른 항목에서도 어긋난 것은 없었습니다.');
        else if (!r.seen.compared) L.push('_고객 사양과 견줄 부품표가 없어 부품 비교는 빠졌습니다._');
        return L.join('\n\n');
    }
    /** 여러 프로젝트 — 어긋난 수가 많은 순서로 한 줄씩. list: [{label, r}] */
    function summary(list) {
        var L = list.slice().sort(function (a, b) { return b.r.bad.length - a.r.bad.length || b.r.ask.length - a.r.ask.length; });
        var hit = L.filter(function (x) { return x.r.bad.length || x.r.ask.length; }), none = L.length - hit.length;
        var rows = hit.map(function (x, i) { var at = x.r.seen.bomAt ? new Date(x.r.seen.bomAt) : null; return (i + 1) + '. **' + x.label + '** — 어긋남 ' + x.r.bad.length + ' · 확인 ' + x.r.ask.length + (x.r.bad.length || x.r.ask.length ? ' (' + x.r.bad.concat(x.r.ask).map(function (y) { return y.item; }).filter(function (v, k, a) { return a.indexOf(v) === k; }).join(', ') + ')' : '') + (x.r.seen.units > x.r.seen.compared ? ' · 모델 ' + x.r.seen.compared + '/' + x.r.seen.units + ' 견줌' : '') + (at && !isNaN(at) ? ' · 부품표 ' + (at.getMonth() + 1) + '/' + at.getDate() : x.r.seen.compared ? '' : ' · 부품표 없음'); });
        return (rows.length ? rows.join('\n') : '어긋나거나 확인할 것이 있는 프로젝트가 없습니다.') + (none ? '\n\n나머지 ' + none + '개 프로젝트는 걸린 것이 없습니다(부품표가 없거나 이름이 맞지 않는 모델은 견주지 못해, 모두 맞다는 뜻은 아닙니다).' : '') + '\n\n이름을 넣어 "○○ 값 점검" 이라고 하면 자세히 보여 드립니다.';
    }
    var MANY = /(내|우리|모든|전체)\s*(가\s*)?(맡은\s*)?(프로젝트|플젝)|(프로젝트|플젝)\s*(전부|전체|모두|다\s)/;
    var ASK = /(값|사양|스펙|데이터).{0,10}(어긋|안\s*맞|서로\s*다른|불일치|틀린\s*(데|곳|것|거))|(고객\s*사양|사양서?|스펙).{0,8}(부품표|BOM).{0,10}(맞|같|다르|비교|대조)|(사양|스펙|값)\s*(점검|대조)/i;
    var NOT = /메일|jira|지라|이슈|기안|결재|EDID|해상도|체크\s*섬|주요\s*자재|개요|엑셀|파일|첨부|초안|보내|번역|다른\s*프로젝트|#G/i;
    // "부품표 수량 이상한 거" — 수량만 답한다. 일반 AI 는 설계변경 문서와 견주지 않고 "없다" 고 했다(2026-12-31). 모델끼리의 비교는 받지 않는다
    var QTY = /(부품표|BOM|비오엠).{0,8}수량.{0,8}(이상|안\s*맞|틀린|틀렸|틀리|다른|다르|어긋)/i, QTYNOT = /(MVD|TVD|TPR|PTD|BTN)\S{0,3}\s*(랑|와|과|하고)/i;
    function qtyAsk(q) { q = one(q); return q.length < 45 && QTY.test(q) && !QTYNOT.test(q) && !NOT.test(q); }
    function asks(q) { q = one(q); return qtyAsk(q) || q.length < 45 && ASK.test(q) && !NOT.test(q); }
    /** 수량만 물었을 때 — list: [{label, qty: {모델: [어긋남]|null}}] */
    function qtyText(list) {
        var L = [], hit = 0, fail = 0, seen = 0;
        list.forEach(function (x) {
            var r = check({ td: {}, qty: x.qty }); seen += Object.keys(x.qty).length; fail += r.seen.noQty;
            if (r.ask.length) { hit += r.ask.length; L.push('### ' + x.label, r.ask.map(function (y, i) { return (i + 1) + '. ' + (y.units.length ? '(' + y.units.join(' · ') + ') ' : '') + y.where; }).join('\n')); }
        });
        var head = !seen ? '견줄 부품표가 앱에 저장되어 있지 않아 수량을 견주지 못했습니다.' : hit ? '**설계변경 문서와 수량이 다른 부품 ' + hit + '건** — 어느 쪽이 맞는지 SAP 에서 지금 값을 확인해 주세요.' : fail === seen ? '설계변경 문서를 읽지 못해 수량을 견주지 못했습니다(이상이 없다는 뜻이 아닙니다).' : '견준 부품에서는 수량이 다른 것을 찾지 못했습니다.';
        return '🧮 ' + head + (L.length ? '\n\n' + L.join('\n\n') : '') + (fail && fail < seen ? '\n\n설계변경 문서를 못 읽어 빠진 부품표가 있습니다.' : '')
            + '\n\n견준 범위: 최근 넉 달의 결재 끝난 설계변경 중 부품표를 받기 전 것, 제품 바로 아래 부품만. 값은 고치지 않았습니다.';
    }
    var API = { qtyAsk: qtyAsk, qtyText: qtyText, check: check, summary: summary, many: function (q) { return MANY.test(one(q)); }, asks: asks, partName: partName, modelToken: modelToken, text: text, P: P };
    if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
    root._valueCheck = API;

    root._qaValueAns = async function (q) {
        var many = MANY.test(String(q || '')), g = await (many && root._qaMineSourcesFor ? root._qaMineSourcesFor(q) : root._qaSourcesFor(q)), S = ((g && g.srcs) || []), out = [], all = [], only = qtyAsk(q), Q = [];
        for (var s of S.slice(0, many ? S.length : P.maxProjects)) {
            var td = s.td || (s.open ? (root.tabData || {}) : null); if (!td) continue;
            var qty = {}, boms = td.bomByUnit || {};
            if (only && !root._qaQtyCheck9) return '🧮 수량 비교 기능을 아직 불러오지 못했습니다. 새로고침 뒤 다시 물어 주세요.';
            if (root._qaQtyCheck9) for (var u of Object.keys(boms)) { var b = boms[u] || {}; if (!b.material || !(b.rows || []).length) continue; try { qty[u] = await root._qaQtyCheck9(String(b.material), b); } catch (e) { qty[u] = null; } }
            var mails = (s.gd || []).map(function (r) { var m = r && r._mailRaw; return m ? (m.subject || '') + ' ' + (m.body2000 || '') : ''; });
            var label = s.label || String(s.file || '').replace(/\.json$/i, '');
            if (only) { Q.push({ label: label, qty: qty }); continue; }
            var res = check({ td: td, mails: mails, qty: qty });
            if (many) all.push({ label: label, r: res }); else out.push(text(label, res));
        }
        if (only && Q.length) return qtyText(Q) + (g.note ? '\n' + g.note : '');
        if (many && all.length) return '🧮 **값 점검 — ' + all.length + '개 프로젝트** (읽기만, AI 0회)\n\n' + summary(all) + (g.note ? '\n' + g.note : '') + '\n\n값은 고치지 않았습니다.';
        if (!out.length) return '🧮 점검할 프로젝트 자료를 읽지 못했습니다. 프로젝트 이름을 넣어 다시 물어 주세요.';
        return '🧮 **값 점검** — 고객 사양·주요자재·모델명·마일스톤을 부품표·메일과 견줬습니다(읽기만, AI 0회).\n\n' + out.join('\n\n')
            + (S.length > P.maxProjects ? '\n\n프로젝트가 많아 ' + P.maxProjects + '개만 봤습니다.' : '') + (g.note ? '\n' + g.note : '')
            + '\n\n값은 고치지 않았습니다. 빈 칸은 세지 않았습니다.';
    };
    (function wrap(tries) {
        if (typeof document === 'undefined') return;
        var o = root._qaFollowupResolve;
        if (typeof o !== 'function') { if (tries > 0) setTimeout(function () { wrap(tries - 1); }, 500); return; }
        if (o._valueRoute) return;
        root._qaFollowupResolve = function (q) { return asks(q) ? { direct: '_qaValueAns' } : o.apply(this, arguments); };
        Object.keys(o).forEach(function (k) { root._qaFollowupResolve[k] = o[k]; });
        var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return qtyAsk(q) ? false : sy.apply(this, arguments); };
        root._qaFollowupResolve._valueRoute = true;
    })(40);
})(typeof window !== 'undefined' ? window : globalThis);
