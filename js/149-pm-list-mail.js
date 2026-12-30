// 📑 명단 메일에서 내 몫 찾기 (2026-12-28, PM 에이전트 2단계 — docs/pm-agent-direction.md)
//   승인원 미등록 자재 알림·원가 업데이트처럼 표 안에 담당자 이름이 적혀 오는 메일은 할 일이 글자 그대로 적혀 있다.
//   ① 표에서 내 이름 줄을 뽑고 ② 같은 명단이 거듭 오면 가장 최근 것만 ③ 그 뒤 올라간 결재 제목의 코드·내 답장과 맞춰 이미 한 것을 뺀다.
//   짐작하지 않는다 — 이름이 칸에 적힌 줄만. AI 0회, 읽기만.
//   (문서를 낸 순서로 다음 문서를 맞히는 방식은 재 보니 찍는 것과 같아 만들지 않았다: 맞은 비율 27~39%, 바탕 34~38%)
/** 답에 절대 싣지 않는 개인 메일 제목 — 보관함까지 읽는 길이 늘어 한 곳에 둔다 */
var PRIV_SJ = /인사\s*(평가|고과)|평가\s*(결과|면담|등급)|고과|연봉|급여|성과급|인센티브|상여|법인\s*카드|건강\s*검진|항공권|여행/;
(function (root) {
    var P = root.PM_LIST = root.PM_LIST || {
        days: 45, minRows: 3, minCells: 4,
        done: /^(y|yes|완료|상신|등록|회신\s*완료|해당\s*없음)$/i,      // 이 값만 적힌 칸이 있으면 끝난 줄
        askSubject: /요청|회신|까지|업데이트|미\s*등록|미\s*상신|확인|이월|전환|제출|취합/
    };
    var DAY = 864e5;
    var norm = function (s) { return String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim(); };
    /** 거듭 오는 같은 명단의 열쇠 — 답장 꼬리표·날짜·숫자를 뺀 제목 */
    function series(s) { var x = norm(s).toLowerCase(), p; do { p = x; x = x.replace(/^((re|fw|fwd|답장|전달|회신)\s*[:：]\s*)+/i, ''); } while (p !== x); return x.replace(/\d+/g, '').replace(/[^a-z가-힣]+/g, ''); }
    /** 순수 함수 — 본문에서 표를 읽어 내 줄만. 인용된 옛 메일의 표는 보지 않는다 */
    function rowsOf(body, name) {
        var b = String(body || '').split(/-{2,}\s*Original Message|\n\s*From\s*:|\n\s*보낸\s*사람\s*:/i)[0];
        var R = b.split('\n').filter(function (l) { return l.indexOf('│') >= 0; }).map(function (l) { return l.split('│').map(norm); }).filter(function (r) { return r.length >= P.minCells; });
        if (R.length < P.minRows || !name) return { head: [], rows: [], n: R.length };
        // '3팀 홍길동'·'홍길동 책임' 은 내 줄, 긴 글 속에 이름이 섞인 칸은 아니다
        var re = new RegExp('^(\\S{1,8}\\s+)?' + name + '(\\s*(책임|매니저|팀장|선임|수석|님)\\S*)?$');
        var mine = R.filter(function (r) { return r.some(function (c) { return re.test(c); }) && !r.some(function (c) { return P.done.test(c); }); });
        var head = R.filter(function (r) { return r.some(function (c) { return /담당|코드|자재|내역|품명|제품/.test(c); }) && !r.some(function (c) { return /^\d{5,}$/.test(c); }); })[0] || [];
        return { head: head, rows: mine, n: R.length };
    }
    /** 표 밖에 적힌 부탁·조건 문장 — "두 가지 모두 해당할 때만" 같은 단서를 빼고 할 일이라고 하지 않게 */
    function askOf(body) {
        var b = String(body || '').split(/-{2,}\s*Original Message|\n\s*From\s*:|\n\s*보낸\s*사람\s*:/i)[0];
        return b.split('\n').filter(function (l) { return l.indexOf('│') < 0; }).map(norm).filter(function (l) { return l.length > 6 && l.length < 160 && (/요청\s*드|부탁|바랍|주세요|주시|제출|상신/.test(l) || /경우|충족|해당\s*(사항|시)|이상|이하|예정인|제외/.test(l)); }).slice(0, 6);
    }
    // 코드는 줄에서 처음 나오는 칸 하나에서만 — 뒤쪽 금액(300000)도 여섯 자리라, 다 읽으면 남의 결재와 맞아 끝난 것으로 빠진다
    var codesOf = function (r) { var o = []; r.forEach(function (c) { if (o.length) return; (c.match(/(?<!\d)\d{6}(?!\d)/g) || []).forEach(function (x) { if (o.indexOf(x) < 0) o.push(x); }); }); return o; };
    /** 회신 기한 — 제목에 적힌 것만("12/21 까지"·"~12/21"). 해는 메일 날짜에서 */
    function dueOf(subject, t) {
        var m = /(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?\s*(?:\([^)]*\)\s*)?(?:\d{1,2}시\s*)?까지|[~∼]\s*(\d{1,2})\/(\d{1,2})/.exec(String(subject || '')); if (!m) return 0;
        var a = +(m[1] || m[3]), b = +(m[2] || m[4]); if (a < 1 || a > 12 || b < 1 || b > 31) return 0;
        var d = new Date(t), x = +new Date(d.getFullYear(), a - 1, b); return x < t - 180 * DAY ? +new Date(d.getFullYear() + 1, a - 1, b) : x;
    }
    /** 순수 함수 — 명단 메일들 + 결재 + 내가 쓴 메일 → 남은 것. mails:[{t,sj,from,body}] docs:[{t,title,num}] sent:[{t,sj}] */
    function pick(mails, docs, sent, name) {
        var S = {}; mails.forEach(function (m) { if (!P.askSubject.test(m.sj)) return; var k = series(m.sj); if (!S[k] || S[k].t < m.t) S[k] = m; });
        return Object.keys(S).map(function (k) {
            var m = S[k], x = rowsOf(m.body, name); if (!x.rows.length) return null;
            var L = x.rows.map(function (r) {
                var C = codesOf(r), d = docs.filter(function (d) { return d.t > m.t - DAY && C.some(function (c) { return new RegExp('(^|\\D)' + c + '(\\D|$)').test(d.title); }); })[0];
                return { cells: r, codes: C, code: C[0] || '', doc: d || null };
            });
            var ans = sent.filter(function (y) { return y.t > m.t + 6e4 && series(y.sj).indexOf(k) >= 0; })[0] || null;
            return { key: k, ask: askOf(m.body), t: m.t, sj: m.sj, from: m.from, due: dueOf(m.sj, m.t), head: x.head, rows: L, open: L.filter(function (r) { return !r.doc; }), answered: ans, m: m };
        }).filter(Boolean).sort(function (a, b) { return (a.due || 9e15) - (b.due || 9e15) || b.t - a.t; });
    }
    if (typeof module !== 'undefined' && module.exports) { module.exports = { rowsOf: rowsOf, askOf: askOf, pick: pick, dueOf: dueOf, series: series }; return; }
    root._pmListIn = { rowsOf: rowsOf, askOf: askOf, pick: pick, dueOf: dueOf, series: series };

    var tOf = function (d) { return +new Date(String(d || '').replace(' ', 'T')) || 0; };
    var nmOf = function (s) { return norm(String(s || '').replace(/<[^>]*>/g, '').replace(/["']/g, '')); };
    /** 앱 자료·보관함 대기·결재 문서함·보낸 메일을 모아 남은 것을 준다. {items, apvOk} — 결재를 못 읽었으면 apvOk:false(끝났는지 모른다) */
    root._pmListItems = async function () {
        var me = (root.getActiveUserName && root.getActiveUserName()) || '', id = String((root._qaMailId9 && root._qaMailId9(root._appUserKey || root._nasAccount || '')) || '').toLowerCase();
        if (!/^[가-힣]{2,4}$/.test(me)) return { items: [], apvOk: false, noName: true };
        var seen = {}, M = [], sent = [], from = Date.now() - P.days * DAY, put = function (m) {
            if (!m || m.approval || !m.subject || PRIV_SJ.test(m.subject)) return; var t = tOf(m.date); if (!t || t < from) return; var k = m.subject + '|' + String(m.date).slice(0, 16); if (seen[k]) return; seen[k] = 1;
            if (id && String(m.sender).toLowerCase().indexOf(id + '@') >= 0) { sent.push({ t: t, sj: m.subject }); return; }
            if (P.askSubject.test(m.subject) && String(m.body2000 || '').indexOf('│') >= 0) M.push({ t: t, sj: m.subject, from: nmOf(m.sender), body: m.body2000 || '', raw: m });
        };
        var g = root._qaSourcesFor ? await root._qaSourcesFor('모든 프로젝트 업무') : null; ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { put(r && r._mailRaw); }); });
        try { root.TaskInbox.load().forEach(function (x) { put(x.mailRaw); }); } catch (e) { /* 보관함 없이 */ }
        // 앞 2,000자에 내 줄이 안 보일 수 있다 → 명단마다 가장 최근 것만 전문을 읽는다
        var last = {}; M.forEach(function (m) { var k = series(m.sj); if (!last[k] || last[k].t < m.t) last[k] = m; }); M = Object.keys(last).map(function (k) { return last[k]; });
        var bxP = Promise.resolve().then(function () { return root._qaBoxLater9 ? root._qaBoxLater9(Date.now() - P.days * DAY) : []; }).catch(function () { return []; });
        for (var i = 0; i < M.length; i += 8) await Promise.all(M.slice(i, i + 8).map(async function (m) { if (m.body.length < 1990) return; /* 잘리지 않은 글 */ try { var f = root._mbFullBody ? (await root._mbFullBody(m.raw)).body : ''; if (f && f.length > m.body.length) m.body = f; } catch (e) { /* 앞부분만 */ } }));
        if (!M.some(function (m) { return rowsOf(m.body, me).rows.length; })) return { items: [], apvOk: true };
        var docs = [], ok = 0; await Promise.all(['draft', 'approve', 'viewer'].map(async function (b) { try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=3&limit=100&box=' + b)).json(); if (!j || j.ok === false || !j.docs) return; ok++; j.docs.forEach(function (d) { if (!/반려|회수|반송|임시/.test((d.status || '') + (d.apprStatus || ''))) docs.push({ t: tOf(d.draftedAt), title: String(d.title || ''), num: d.docNum || '', who: d.drafterName || '', st: d.status || '' }); }); } catch (e) { /* 아래에서 못 읽었다고 적는다 */ } }));
        try { var bx = await bxP; (bx || []).forEach(function (y) { if (id && String(y.f).toLowerCase().indexOf(id + '@') >= 0 || nmOf(y.f).indexOf(me) >= 0) sent.push({ t: y.t, sj: y.sj }); }); } catch (e) { /* 답장 확인 없이 */ }
        return { items: pick(M, docs, sent, me), apvOk: ok === 3 };
    };
    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, cell = function (s, n) { return String(s || '').replace(/\|/g, '/').slice(0, n || 60); };
    /** 문답 답 — "명단에서 내 거 뭐 남았어"·"승인원 안 올린 자재 있어" */
    root._pmListAns = async function () {
        var r = await root._pmListItems(); if (r.noName) return '📑 로그인한 분의 이름을 몰라 명단에서 찾지 못했습니다 — 왼쪽 위에서 로그인해 주세요.';
        var t0 = new Date(); t0 = +new Date(t0.getFullYear(), t0.getMonth(), t0.getDate());
        var O = r.items.filter(function (x) { return x.open.length && !x.answered; }), D = r.items.filter(function (x) { return O.indexOf(x) < 0; });
        var h = '🔖 📑 **명단 메일에서 내 이름이 적힌 것** — 남은 것 ' + O.length + '건 (최근 ' + P.days + '일)';
        O.forEach(function (x, i) {
            var late = x.due ? Math.round((t0 - x.due) / DAY) : 0;
            h += '\n\n**' + (i + 1) + '. ' + cell(x.sj) + '** — ' + x.from + ', ' + md(x.t) + (x.due ? ' · 기한 ' + md(x.due) + (late > 0 ? ' (**' + late + '일 지남**)' : late === 0 ? ' (**오늘**)' : ' (' + -late + '일 남음)') : '');
            if (x.ask.length) h += '\n' + x.ask.map(function (l) { return '> ' + cell(l, 150); }).join('\n') + '\n';
            x.open.slice(0, 10).forEach(function (y) { h += '\n- ' + (y.code ? '**' + y.code + '** ' : '') + cell(y.cells.filter(function (c) { return c !== y.code && /[가-힣A-Za-z]{2}/.test(c) && c.indexOf('팀') < 0; }).sort(function (a, b) { return b.length - a.length; })[0]); });
            if (x.open.length > 10) h += '\n- 외 ' + (x.open.length - 10) + '줄';
            if (x.rows.length > x.open.length) h += '\n- 이미 결재가 올라간 ' + (x.rows.length - x.open.length) + '줄은 뺐습니다';
        });
        if (D.length) h += '\n\n**끝난 것으로 보고 뺀 명단** ' + D.length + '건\n' + D.slice(0, 5).map(function (x) { var d = (x.rows.filter(function (y) { return y.doc; })[0] || {}).doc; return '- ' + md(x.t) + ' ' + cell(x.sj) + ' — ' + (d ? md(d.t) + ' 결재 "' + cell(d.title) + '" (' + d.who + ', ' + d.st + ')' : x.answered ? md(x.answered.t) + ' 답장함' : ''); }).join('\n');
        return h + '\n\n표의 칸에 이름이 그대로 적힌 줄만 봅니다. 첨부 파일 안의 명단은 보지 못하고, 메일에 적힌 조건에 해당하는지는 직접 보셔야 합니다.' + (r.apvOk ? '' : '\n⚠️ 결재 문서함을 다 읽지 못해, 이미 올린 것이 섞여 있을 수 있습니다.');
    };
})(typeof window !== 'undefined' ? window : globalThis);

/** 📊 자료 요청 메일 → 우리 팀 몫 준비(2026-12-30) — "○○ 자료 준비해줘"·"○○ 언제까지야". 요청 원문에서 기한·일정·담당 항목을 뽑고,
 *  같이 온 지난 발표자료(.pptx)에서 우리 팀 항목의 쪽을 찾아 지난번에 적은 날짜와 지금을 나란히 놓는다. AI 0회·읽기만.
 *  맞는 요청 메일이 앱에 있을 때만 받는다(다른 물음을 가로채지 않게). */
(function (root) {
    var DAY = 864e5, MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    var P = root.DECK_PREP = root.DECK_PREP || { days: 60, subj: /자료\s*(요청|취합|준비|제출|작성)|준비\s*및\s*제출|작성\s*요청/, ask: /언제까지|기한|마감|준비|정리|작성|채워|뭐\s*(해|내|적|써|넣)|어디까지|누가/, stop: /^(자료|언제까지|언제까지야|기한|마감|준비|준비해줘|정리|정리해줘|작성|작성해줘|어디까지|됐어|뭐|해야|해|누가|이번|다음|우리|회의|시험|발표|좀|현황|초안)$/ };
    var sp = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
    var words = function (q) { return (String(q || '').match(/[A-Za-z][A-Za-z0-9]{2,}|[가-힣]{2,}/g) || []).map(function (w) { return /^[가-힣]/.test(w) ? w.replace(/(은|는|을|를|이|가|의)$/, '') : w; }).filter(function (w) { return w.length > 1 && !P.stop.test(w) && !/해\s*줘$|해야/.test(w); }); };
    /** 물은 낱말이 모두 제목에 있는 자료 요청 메일 — M = [{t, sj, se, …}] 새것부터 */
    var find = function (q, M, now) {
        if (String(q).length > 40 || !P.ask.test(q) || /메일\s*(을\s*)?(써|작성)|#G|\d{6}/.test(q)) return []; var W = words(q); if (!W.length) return [];
        return M.filter(function (m) { return now - m.t < P.days * DAY && P.subj.test(m.sj) && W.every(function (w) { return m.sj.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); }).sort(function (a, b) { return a.t - b.t; });
    };
    /** 원문에서 기한·일정·담당 항목 */
    var OWN = '(?:[가-힣]+\\d?팀|[가-힣]{2,4}\\s*(?:책임|매니저|팀장|선임|부장|과장|차장|수석))';
    var parse = function (body) {
        var b = sp(body), D = [], I = [], m, re = /(\d{1,2})\/(\d{1,2})\s*\(\s*[월화수목금토일]\s*\)\s*:?\s*(.{2,60}?)(?=\d{1,2}\/\d{1,2}\s*\(|감사합니다|수고|$)/g; while ((m = re.exec(b))) D.push({ m: +m[1], d: +m[2], x: sp(m[3]) });
        var du = /(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(?:\([^)]*\))?\s*까지\s*([가-힣\d]*팀)?/.exec(b) || /(\d{1,2})\/(\d{1,2})\s*(?:\([^)]*\))?\s*까지\s*([가-힣\d]*팀)?/.exec(b);
        var ri = new RegExp('([A-Za-z가-힣][^:]{1,48}?)\\s*:\\s*(' + OWN + '(?:\\s*[·,&/]\\s*' + OWN + ')*)', 'g'); while ((m = ri.exec(b))) { var n = sp(m[1]).replace(/^.*(담당\s*\(안\)|담당|항목)\s+/, '').replace(/^(님|책임|매니저|팀장)\s*/, ''); if (!/까지|일정|드립/.test(n)) I.push({ n: n, w: m[2].split(/\s*[·,&/]\s*/).map(sp) }); }
        return { days: D, due: du ? { m: +du[1], d: +du[2], to: du[3] || '' } : null, items: I };
    };
    /** 발표자료의 쪽 가운데 이 항목의 쪽 — 이름이 통째로 든 쪽, 없으면 낱말이 가장 많이 겹친 쪽(둘 이상) */
    var pickSlides = function (item, S) {
        var n = sp(item).toLowerCase(), hit = S.filter(function (s) { return s.x.toLowerCase().indexOf(n) >= 0; }); if (hit.length && n.length > 5) return hit;
        var W = (item.match(/[A-Za-z]{2,}|[가-힣]{2,}/g) || []).filter(function (w) { return !/^등$/.test(w); }), sc = S.map(function (s) { return W.filter(function (w) { return new RegExp('(^|[^a-z])' + w.toLowerCase() + '($|[^a-z])').test(s.x.toLowerCase()); }).length + (s.rows.length > 3 ? 0.5 : 0); }), mx = Math.max.apply(null, sc.concat(0)); return mx >= 2 ? S.filter(function (s, i) { return sc[i] === mx; }).slice(0, 2) : [];
    };
    /** 자리로 제품과 날짜를 짝짓기 — boxes = [{x, y, t}] (y 는 쪽 높이에 대한 비율) */
    var sched = function (B) {
        var MS = [], N = []; B.forEach(function (b) { var m = /^(.{3,30}?)\s+(?:((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\.?,?\s*(\d{4})|(skipped))$/i.exec(sp(b.t)); if (m) MS.push({ y: b.y, x: b.x, n: sp(m[1]), mo: m[2] ? MON.indexOf(m[2].slice(0, 3).toLowerCase()) : -1, yr: +m[3] || 0 }); else N.push(b); });
        if (!MS.length) return []; var x0 = Math.min.apply(null, MS.map(function (z) { return z.x; })) + 0.03, R = N.filter(function (b) { return b.x < x0 && !/^\d+\.\s/.test(sp(b.t)) && sp(b.t).length < 50; }).sort(function (a, b) { return a.y - b.y; }).map(function (b) { return { n: sp(b.t), y: b.y, ms: [] }; });
        MS.forEach(function (z) { var o = R.filter(function (r) { return r.y <= z.y + 0.01; }).pop(); if (o) o.ms.push(z); }); return R.filter(function (r) { return r.ms.length; }).map(function (r) { r.ms.sort(function (a, b) { return a.x - b.x; }); return r; });
    };
    /** 표에서 아직 안 끝난 칸만 — 빈칸과 ● 는 뺀다 */
    var openCells = function (rows) {
        if (rows.length < 3) return []; var H = rows[0].map(function (c, i) { for (var k = i; k >= 0; k--) if (sp(rows[0][k])) return sp(rows[0][k]); return ''; }), h2 = rows[1], last = '', O = [];
        rows.slice(2).forEach(function (r) { if (sp(r[0])) last = sp(r[0]); if (/^(completed|open|total)$/i.test(last)) return; var c = []; r.forEach(function (v, i) { v = sp(v); if (i > 2 && v && /[A-Za-z]{3}|\d/.test(v) && !/^●$/.test(v)) c.push(H[i] + (h2[i] && sp(h2[i]) !== H[i] ? ' ' + sp(h2[i]) : '') + ' ' + v); }); if (c.length) O.push({ n: sp(r[2] || r[1] || last), c: c }); }); return O;
    };
    /** 제품 이름 → 우리 프로젝트. L = [{f, k(찾을 글), pm}] — 이름의 낱말이 가장 많이 맞고 하나뿐일 때만 */
    var match = function (n, L) {
        var W = (n.toLowerCase().match(/[a-z]+\d*[a-z]*|\d+(?:\.\d+)?/g) || []).filter(function (w, i, a) { return a.indexOf(w) === i; }); if (!W.length) return null;
        /* 앞 낱말이 제품 이름이다 — 뒤의 흔한 말만 겹친 다른 제품으로 이었다. 끝 글자 하나는 다를 수 있다(K9T ↔ K9) */ var head = W.filter(function (w) { return /^[a-z]/.test(w); })[0] || '', alt = /\d[a-z]$/.test(head) ? head.slice(0, -1) : '';
        var sc = L.map(function (p) { var k0 = p.k.toLowerCase(), k1 = k0.replace(/(^|[^\d.])0+(\d+\.\d)/g, '$1$2'), k = ' ' + [k0, k1, k1.replace(/(\d+)\.0(?!\d)/g, '$1'), k1.replace(/([a-z])(\d)/g, '$1 $2')].join(' ') + ' ', has = function (w) { return new RegExp('(^|[^a-z0-9.])' + w.replace('.', '\\.') + '($|[^a-z0-9.])').test(k.replace(/_/g, ' ')); }; if (head && !has(head) && !(alt && has(alt))) return 0; return W.reduce(function (s, w) { return s + (has(w) || w === head ? (/^\d/.test(w) ? 1 : 1.2) : 0); }, 0); }), mx = Math.max.apply(null, sc.concat(0));
        var H = L.filter(function (p, i) { return sc[i] === mx; }); return mx >= 2 && H.length === 1 ? H[0] : null;
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.prep = { find: find, parse: parse, pickSlides: pickSlides, sched: sched, openCells: openCells, match: match };

    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    var ts = function (s) { return Date.parse(String(s || '').replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d)/, '$1T$2')) || 0; };
    var mails = function () { var L = []; try { L = (root.TaskInbox && root.TaskInbox.load()) || []; } catch (e) { L = []; } L = Array.isArray(L) ? L : L.items || []; var R = L.map(function (c) { return c && c.mailRaw; }).concat((root.globalData || []).map(function (r) { return r && r._mailRaw; })), S = {}; return R.filter(function (m) { return m && m.subject && !m.approval; }).map(function (m) { return { t: ts(m.date), sj: String(m.subject), se: String(m.sender || ''), raw: m }; }).filter(function (m) { var k = m.t + m.se; if (S[k]) return false; S[k] = 1; return true; }); };
    root._deckPrep = function (q) { var F = find(String(q || '').trim(), mails(), Date.now()); return F.length ? F : null; };
    var zipOf = async function () { if (root.JSZip) return root.JSZip; var m = await import('https://esm.sh/jszip@3.10.1'); return m.default || m; };
    /** .pptx → [{no, x(모든 글), boxes, rows}] */
    var readDeck = async function (url) {
        var u8 = await (await fetch(url)).arrayBuffer(), Z = await (await zipOf()).loadAsync(u8), xml = async function (p) { var f = Z.file(p); return f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null; }, all = function (n, t) { return [].slice.call(n.getElementsByTagName(t)); };
        var pr = await xml('ppt/presentation.xml'), rl = await xml('ppt/_rels/presentation.xml.rels'); if (!pr || !rl) return []; var R = {}; all(rl, 'Relationship').forEach(function (r) { R[r.getAttribute('Id')] = r.getAttribute('Target'); });
        var sz = all(pr, 'p:sldSz')[0], W = +(sz && sz.getAttribute('cx')) || 1, H = +(sz && sz.getAttribute('cy')) || 1, S = [], txt = function (n) { return all(n, 'a:p').map(function (p) { return all(p, 'a:t').map(function (t) { return t.textContent; }).join(''); }).join(' '); };
        var ids = all(pr, 'p:sldId'); for (var i = 0; i < ids.length; i++) { var d = await xml('ppt/' + String(R[ids[i].getAttribute('r:id')] || '').replace(/^\/?(ppt\/)?/, '')); if (!d) continue; var B = all(d, 'p:sp').map(function (s) { var o = all(s, 'a:off')[0]; return { x: o ? +o.getAttribute('x') / W : 0, y: o ? +o.getAttribute('y') / H : 0, t: txt(s) }; }).filter(function (b) { return sp(b.t); }), T = []; all(d, 'a:tr').forEach(function (r) { T.push(all(r, 'a:tc').map(txt)); }); S.push({ no: i + 1, boxes: B, rows: T, x: sp(B.map(function (b) { return b.t; }).join(' ') + ' ' + T.map(function (r) { return r.join(' '); }).join(' ')) }); }
        return S;
    };
    root._qaPrepAns9 = async function (q) {
        var F = root._deckPrep(q); if (!F) return null; var me = String(root._appUserKey || root._nasAccount || '').toLowerCase(), mine = function (m) { return me && m.se.toLowerCase().indexOf(me + '@') >= 0; };
        var O = null, full = null, R = null; for (var i = 0; i < F.length && !O; i++) { if (mine(F[i])) continue; var f = null; try { f = await root._mbFullBody(F[i].raw); } catch (e) { f = null; } var b = (f && f.body) || F[i].raw.body2000 || ''; b = String(b).split(/\n\s*(?:From|보낸\s*사람)\s*:/)[0]; var r = parse(b); if (r.due || r.items.length) { O = F[i]; full = f; R = r; } } if (!O) return null;
        var dir = []; try { var ab = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]'); dir = Array.isArray(ab) ? ab : ab.rows || ab.list || ab.data || []; } catch (e) { dir = []; } var who = function (se) { var a = (/[\w.+-]+@[\w.-]+/.exec(se) || [''])[0].toLowerCase(), h = dir.filter(function (p) { return String(p.email || '').toLowerCase() === a && p.name; })[0]; return h || { name: se.replace(/<.*|"/g, '').trim(), dept: '' }; };
        var my = dir.filter(function (p) { return me && String(p.email || '').toLowerCase().indexOf(me + '@') === 0; })[0] || {}, dept = sp(my.dept).replace(/^.*?([가-힣]+\d?팀).*$/, '$1'), due = R.due, left = '';
        if (due) { var y = new Date(O.t).getFullYear(), dt = +new Date(y + (due.m - 1 < new Date(O.t).getMonth() - 6 ? 1 : 0), due.m - 1, due.d), n0 = new Date(); left = Math.round((dt - +new Date(n0.getFullYear(), n0.getMonth(), n0.getDate())) / DAY); }
        var h = '🔖 📊 **' + sp(O.sj).slice(0, 80) + '**\n\n' + (due ? '**기한은 ' + due.m + '/' + due.d + (due.to ? ', ' + due.to + '에 회신' : '') + '**' + (left > 0 ? ' (' + left + '일 남음)' : left === 0 ? ' (**오늘**)' : ' (**' + -left + '일 지남**)') + '\n' : '기한은 메일에서 찾지 못했습니다.\n') + '- 요청한 분: ' + who(O.se).name + ' 님, ' + md(O.t) + (R.days.length ? '\n- 일정: ' + R.days.map(function (d) { return d.m + '/' + d.d + ' ' + d.x; }).join(' → ') : '');
        var M = R.items.filter(function (x) { return x.w.some(function (w) { return dept && w === dept || my.name && w.indexOf(my.name) === 0; }); }); if (M.length) h += '\n- **우리 몫**: ' + M.map(function (x) { return x.n + (x.w.length > 1 ? ' (' + x.w.join('·') + ')' : ''); }).join(' / ');
        var A = F.filter(function (m) { return m.t > O.t && !mine(m) && m.se !== O.se; }), al = A.map(function (m) { var t = sp(String(m.raw.body2000 || '').split(/\n\s*(?:From|보낸\s*사람)\s*:/)[0]).replace(/^.*?안녕하(십니까|세요)[.,\s]*/, '').split(/감사합니다|수고/)[0]; return { p: who(m.se).name, t: m.t, x: sp(t).slice(0, 70) }; });
        if (F.some(mine)) h += '\n- 팀에 부탁한 뒤 온 답: ' + (al.length ? al.map(function (a) { return a.p + ' 님(' + md(a.t) + ') "' + a.x + '"'; }).join(', ') : '아직 못 찾음');
        if (/언제까지|기한|마감|누가/.test(q) && !/준비|작성|정리/.test(q)) return h + '\n\n"' + (words(q)[0] || '') + ' 자료 준비해줘" 라고 하시면 지난번 자료와 견주어 채울 것을 정리합니다.';
        var at = ((full && full.nas && full.nas.attachments) || []).filter(function (a) { return /\.pptx$/i.test(a.name); })[0], S = []; if (at) try { S = await readDeck(root._dsMailAttachUrl(O.raw.fileName, at.idx, O.raw)); } catch (e) { S = []; }
        if (!at) return h + '\n\n요청 메일에 지난 발표자료가 붙어 있지 않아 무엇을 고칠지는 견주지 못했습니다.'; if (!S.length) return h + '\n\n지난 발표자료("' + at.name + '")를 열지 못했습니다.';
        var L = [], plan = []; try { L = (((await root._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs || []).map(function (s) { var m = s.meta || {}; return { f: String(s.file).replace(/\.json$/i, ''), k: [s.file, m['프로젝트명'], m['고객모델명']].join(' '), pm: sp(m['프로젝트담당자']), no: [m['KTKPN']].concat((m.models || []).map(function (x) { return x && x.KTKPN; })).map(function (v) { return (/(?<!\d)5\d{5}(?!\d)/.exec(String(v || '')) || [])[0]; }).filter(Boolean) }; }); } catch (e) { L = []; } var tbl = { R: {}, t: 0 }; try { tbl = (await root._qaPlanTbl9()) || tbl; } catch (e) { tbl = { R: {}, t: 0 }; } try { plan = ((await root._pmAgent.todo({ max: 60, ms: 15000 })).items || []).filter(function (x) { return x.kind === 'plan'; }); } catch (e) { plan = []; }
        var ask = {}, now = new Date(); h += '\n\n**지난 자료(' + at.name.replace(/\.pptx$/i, '') + ')에서 우리 몫의 쪽**';
        M.forEach(function (x) {
            var sl = pickSlides(x.n, S); if (!sl.length) { h += '\n\n**' + x.n + '** — 지난 자료에서 해당 쪽을 찾지 못했습니다.'; return; } var pg = sl.map(function (s) { return s.no; }).join('·') + '쪽', Q = [].concat.apply([], sl.map(function (s) { return sched(s.boxes); }));
            if (Q.length) {
                h += '\n\n**' + x.n + '** (' + pg + ')\n\n| 제품 | 지난번에 적은 날짜 | 담당 | 지금 볼 것 |\n|---|---|---|---|\n' + Q.map(function (r) {
                    var p = match(r.n, L), e = r.ms[r.ms.length - 1], end = e.yr ? +new Date(e.yr, e.mo + 1, 1) : 0, V = p ? plan.filter(function (z) { return String(z.f || '').replace(/\.json$/i, '') === p.f; }) : [], fst = V.filter(function (z) { return z.due; }).sort(function (a, b) { return a.due - b.due; })[0], an = p && al.filter(function (a) { return p.pm && a.p === p.pm; })[0], c;
                    if (fst) c = '공장 생산 예정 ' + V.map(function (z) { return z.due ? md(z.due) : z.say || ''; }).filter(Boolean).join(', ') + (end && fst.due >= end ? ' — **지난번 ' + e.n + ' 보다 늦음**' : ' — ' + e.n + ' 과 맞음'); else if (end && end <= +now) c = '**' + e.n + ' 때가 지남** — 실제로 시작했는지'; else c = '앱에 생산 예정이 없음'; /* 공장 일정표는 제품 번호로 잇는다. 아직 검증 생산이면 양산을 시작했다고 적으면 안 된다 */ var fr = !fst && p ? p.no.map(function (n) { return tbl.R[n]; }).filter(Boolean)[0] : null, odd = fr && end && end <= +now; if (fr) c = '공장 일정표(' + md(tbl.t) + ')에 생산 ' + (fr.prod || '미정') + (fr.note ? ', "' + fr.note + '"' : '') + (odd ? ' — **지난번 ' + e.n + ' 때가 지났는데 아직 이 상태**' : '');
                    var past = r.ms.slice(0, -1).filter(function (z) { return z.yr && +new Date(z.yr, z.mo + 1, 1) <= +now && +new Date(z.yr, z.mo + 1, 1) > O.t - 150 * DAY; }).map(function (z) { return z.n; }); if (past.length && !(end && end <= +now)) c += ' · ' + past.join(', ') + ' 실제 날짜로'; if (an) c += ' · ' + p.pm + ' 님 답 "' + an.x + '"' + (odd ? ' 과 어긋남' : '');
                    if (p && p.pm && p.pm !== my.name && (!an || end && end <= +now)) (ask[p.pm] = ask[p.pm] || []).push(r.n); if (!p) (ask['?'] = ask['?'] || []).push(r.n);
                    return '| ' + [r.n, r.ms.map(function (z) { return z.n + ' ' + (z.yr ? "'" + String(z.yr).slice(2) + '.' + (z.mo + 1) : '건너뜀'); }).join(' · '), p ? p.pm || '?' : '모름', c].map(function (v) { return String(v).replace(/\|/g, '/'); }).join(' | ') + ' |';
                }).join('\n');
            } else { var oc = [].concat.apply([], sl.map(function (s) { return openCells(s.rows); })); h += '\n\n**' + x.n + '** (' + pg + ')' + (oc.length ? ' — 지난번에 날짜로만 적어 둔 것, 지금 상태로 고쳐야 합니다\n' + oc.map(function (o) { return '- ' + o.n + ': ' + o.c.join(' · '); }).join('\n') : '\n- 지난번 글: ' + sl[0].x.slice(0, 200)); }
        });
        var K = Object.keys(ask).filter(function (k) { return k !== '?'; }); if (K.length || ask['?']) h += '\n\n**여쭤볼 것**' + K.map(function (k) { return '\n- ' + k + ' 님: ' + ask[k].join(', ') + ' 날짜 확인'; }).join('') + (ask['?'] ? '\n- 담당을 앱에서 찾지 못한 제품: ' + ask['?'].join(', ') : '');
        return h + '\n\n생산 예정은 메일의 공장 일정입니다. 고객 자료의 양산 시작과 같은 뜻인지는 확인하고 적으세요. 발표자료 파일은 고치지 않았습니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = null; try { r = root._deckPrep(q); } catch (e) { r = null; } return r ? { direct: '_qaPrepAns9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 🧪 신뢰성 시험 현황(2026-12-30) — "지금 시험 들어가 있는 제품"·"의뢰서 올리고 결재 안 된 거"·"○○ 신뢰성 시험 언제 끝나".
 *  결재 문서의 의뢰서와 종합 결과 보고서를 제품 이름과 크기로 잇는다. AI 0회·읽기만. 챔버에 실제로 들어갔는지는 문서로 알 수 없어 그렇게 적는다. */
(function (root) {
    var DAY = 864e5, P = root.REL_TEST = root.REL_TEST || { days: 100, alias: { topper: 'tpr' }, test: /시험|신뢰성|일반\s*성능|ESD|환경|진동|고온|저온|pull/i, qa: /보증/, sym: /빛샘|황변|현상|불량|파손|깨짐|노이즈|얼룩|무너|변형|탄화|오류|dead/i, req: /의뢰서/, rep: /결과\s*보고/, rel: /신뢰성/, review: /검토\s*의뢰서|문서\s*변경/, stop: /^(eco|the|and|for|new|bom|panel|main|issue|flicker|conv|multi|diode|pba|vina|lcm|ass|anemone|lavender|touch|controller|mvd|tvd|btn)$/ };
    var CODE = /(?<!\d)5\d{5}(?!\d)/;
    var kindOf = function (q) {
        var s = String(q || '').trim(); if (/설계\s*변경|(^|[^a-z])e\.?c\.?o(?![a-z\d])|이씨오/i.test(s) && s.length <= 40 && !/써\s*줘|초안|작성|메일|왜|까닭|이유|방법|양식|올리는\s*법|ECO\d|시험|의뢰서|답장/i.test(s)) {
            if (/몇\s*(건|개)/.test(s) && /이번\s*달|지난\s*달/.test(s)) return 'ecocnt'; if (/올리기로|올린다|올리겠|상신\s*(예정|하기로|한다|하겠)/.test(s) && /안|아직|못|남은/.test(s)) return 'ecovow'; if (!/올리기로|올린다|상신|몇\s*(건|개)|남은|비교|비용|금액/.test(s) && /뭐|있|언제|적용|목록|걸린|진행|어디|보여|알려|현황/.test(s) && (prod(s).length || CODE.test(s))) return 'eco'; return '';
        } if (s.length <= 45 && /시험|신뢰성/.test(s) && (/대책|조치|해결/.test(s) && /안\s*(나온|나왔|된|됐)|없는|못|아직|나왔/.test(s) || /문제|불량|이슈/.test(s) && /남은|남았|안\s*(끝|닫)|아직/.test(s)) && !/인증|왜|원인/.test(s) && !/회신|답장|보내|달라|써\s*줘|초안|메일|\d{6}|[A-Z]{3,}-\d/.test(s)) return 'fix'; if (s.length <= 40 && /인증|성적서|(^|\s)ul(\s|$)/i.test(s) && /언제|어디까지|어디쯤|나왔|끝났|진행\s*상황/.test(s) && !/비용|견적|번호|메일|초안|써\s*줘|만료|막힌|남은|담당|누구|왜|#G|\d{6}/.test(s) && prod(s).filter(function (w) { return !/^(emc|safety|cert|draft|sabs|nofa|rohs|fcc|ccc|noa)$/.test(w); }).length) return 'cert'; if (s.length <= 40 && /언제/.test(s) && /생산|양산|출하|나가|조립/.test(s) && !/샘플|시료|시제품|proto|메일|왜|부품|자재|패널|#G|\d\s*(대|개|set|ea)(?![가-힣])|나갔|했|됐|써\s*줘|고객|까지|끝나면|시험|인증/i.test(s) && (prod(s).length || CODE.test(s))) return 'plan'; if (s.length > 45 || /메일|써\s*줘|초안|방법|어떻게\s*해|규격|기준|#G|\d{6}|왜|원인|불합격|떨어진|실패/.test(s)) return '';
        if (/의뢰서/.test(s) && /신뢰성|시험/.test(s) && /결재|승인/.test(s) && /안\s*(된|끝|났)|못|아직|중인|대기|어디/.test(s)) return 'apv';
        if (/시험\s*(실|중|하고|돌|진행|들어)|시험에\s*(들어|걸)|신뢰성\s*(돌|하고)|챔버/.test(s) && /제품|모델|뭐|어떤|무엇|있|목록/.test(s) && /지금|현재|요즘|들어|돌고|돌리고|돌아가|진행\s*중|시험\s*중/.test(s) && !/결과|일정/.test(s)) return 'run';
        if (/신뢰성|시험/.test(s) && !/인증|끝나면/.test(s) && /언제\s*(끝|나와|나오)|끝났|결과\s*나왔|어디까지/.test(s) && prod(s).length) return 'one';
        return '';
    };
    /** 제품을 가르는 낱말 — 영문 이름과 크기 */
    var toks = function (t) { t = String(t || '').toLowerCase().replace(/[_>()\[\]\/,]/g, ' '); var A = (t.match(/[a-z][a-z0-9]{2,}/g) || []).map(function (w) { return w.replace(/(\d+)$/, function (m) { return ' ' + m; }).split(' ')[0]; }).filter(function (w) { return w.length > 2 && !P.stop.test(w); }), N = (t.replace(/\d{5,}/g, ' ').match(/(?<![\d.a-z-])\d{1,2}(?:\.\d)?(?=\s*(?:"|”|''|인치|inch|flat|c-|j-|\s|$))/g) || []).concat((/[a-z]{3,}(\d{2})(?!\d)/.exec(t) || []).slice(1)); return { a: A.filter(function (w, i) { return A.indexOf(w) === i; }), n: N.map(function (x) { return x.replace(/\.0$/, ''); }) }; };
    var prod = function (q) { return toks(String(q).replace(/토퍼/g, ' topper ')).a; };
    /** 이 의뢰의 결과 보고서 — 뒤에 올라왔고 크기가 같고 이름이 겹친 것 */
    var repOf = function (r, R) { var x = toks(r.title), one = function (p) { var y = toks(p.title); if (!(p.t > r.t)) return false; if (x.n.length && y.n.length && !x.n.some(function (n) { return y.n.indexOf(n) >= 0; })) return false; return x.a.filter(function (w) { return y.a.indexOf(w) >= 0; }).length >= 2; }; return R.filter(one).sort(function (a, b) { return a.t - b.t; })[0] || null; };
    var build = function (D, now) {
        var S = {}, L = D.filter(function (d) { return d && P.rel.test(d.title + d.formName) && !S[d.id] && (S[d.id] = 1); }).map(function (d) { return Object.assign({ t: Date.parse(d.draftedAt) || 0 }, d); }), R = L.filter(function (d) { return P.rep.test(d.formName) || /결과\]?\s*보고/.test(d.title); });
        return { rep: R, req: L.filter(function (d) { return P.req.test(d.formName + d.title) && R.indexOf(d) < 0 && now - d.t < 200 * DAY; }).map(function (d) { d.review = P.review.test(d.title); d.done = repOf(d, R); d.wait = /진행|대기/.test(d.status); return d; }).sort(function (a, b) { return b.t - a.t; }) };
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.rel = { kindOf: kindOf, build: build, toks: toks };
    root._relAsk9 = kindOf;
    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, cl = function (s) { return String(s || '').replace(/\[?신뢰성\s*시험\s*의뢰서\]?|신뢰성\s*검토\s*의뢰서|^ECO\s/g, ' ').replace(/^[\s_>:\-]+|\\/g, '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim().slice(0, 90); };
    /** 제품보증팀이 의뢰서에 적은 시험 기간 — {a, b} 또는 null */
    var perOf = function (h) {
        var s = String(h || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' '), m = /시험\s*기간\s*(\d{4}-\d\d-\d\d)[^~\d]{0,8}~\s*(\d{4}-\d\d-\d\d)/.exec(s);
        return m ? { a: Date.parse(m[1] + 'T00:00'), b: Date.parse(m[2] + 'T00:00') } : null;
    };
    /** run 지금 시험 중 · soon 시작 전 · over 기간은 지났는데 보고서 없음 · none 기간이 안 적힘 */
    var stOf = function (p, now) { return !p ? 'none' : now < p.a ? 'soon' : now < p.b + DAY ? 'run' : 'over'; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.rel.perOf = perOf; module.exports.rel.stOf = stOf; }
    var myN = function () { var me = String(root._appUserKey || root._nasAccount || '').toLowerCase(); try { return ((JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []).filter(function (p) { return me && String(p.email || '').toLowerCase().indexOf(me + '@') === 0; })[0] || {}).name || ''; } catch (e) { return ''; } };
    var BODY = {}, pl = function (v) { return String(v || '').replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').trim(); }, G = 'http://127.0.0.1:5000/gw/approval/';
    /** 이어 묻기 — "2번은?"(표의 그 줄) · "그럼 토퍼는?"(같은 물음을 다른 제품으로). 바로 앞 답이 이 파일의 답일 때만 */
    var LAST = null, FORCE = null, followOf = function (q, last) {
        var s = String(q || '').trim(), m; if (!last || s.length > 26) return null; if ((m = /^(?:그럼|그러면|그)?\s*(\d{1,2})\s*번\s*(?:은|건|째|거)?\s*(?:자세히|뭐야|뭔데|내용|알려\s*줘|보여\s*줘|설명(?:해\s*줘)?|어떻게\s*됐어)*\s*[?？]*$/.exec(s))) return last.rows && last.rows[m[1] - 1] ? { row: +m[1] - 1 } : null;
        if (last.k === 'eco' && /^(그럼|그러면|그거|이거)?\s*(지금\s*)?(누구|누가)\s*(차례|결재)/.test(s)) return { row: 'turn' };
        if ((m = /^(?:그럼|그러면)\s*(.{2,16}?)(?:은|는)\s*[?？]*$/.exec(s)) || (m = /^(5\d{5}|[A-Za-z][\w .]{2,14}|[가-힣]{2,6}(?:\s*\d+(?:\.\d)?)?)(?:은|는)\s*[?？]*$/.exec(s))) return /^(그건|그거|이건|저건|나|내일|오늘|다음|언제|누구|메일|결재)/.test(m[1]) ? null : { w: m[1].trim(), k: last.k, q: m[1].trim() + { plan: ' 언제 생산해', cert: ' 인증 어디까지 됐어', fix: ' 시험에서 대책 안 나온 거 있어', one: ' 신뢰성 시험 어디까지 됐어', run: ' 신뢰성 시험 어디까지 됐어', apv: ' 신뢰성 시험 어디까지 됐어', eco: ' 설계변경 뭐 있어' }[last.k] };
        return null;
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.rel.followOf = followOf;
    var rowSay = function (x, i) {
        var h = '🔖 🔎 **' + (i + 1) + '번 — '; if (x.title && x.wait != null && !x.formName) { var wy = ''; try { wy = x.b && x.b.html && root._qaEcoText9 ? String(root._qaEcoText9(x.b.html) || '') : ''; } catch (e) { wy = ''; } return h + noT(x.title) + ' ' + koT(x.title) + '**\n\n- 올린 분: ' + x.who + ' 님, ' + md(x.t) + '\n- 상태: ' + ecoSt(x) + '\n- 적용: ' + ecoAp(x) + (x.b && x.b.codes.length ? '\n- 제품: ' + x.b.codes.join(', ') : '') + (wy ? '\n\n**문서에 적힌 까닭과 바꾸는 것**\n' + wy.slice(0, 1200) : ''); } if (x.r) return h + x.r.no + ' ' + String(x.r.name).replace(/"/g, '″') + '**\n\n- 생산 ' + x.r.prod + (x.r.prep ? '\n- 사전 조립 ' + x.r.prep : '') + (x.r.n ? '\n- ' + x.r.n + '대' : '') + (x.r.note ? '\n- ' + x.r.note : '') + '\n\n"' + x.r.no + ' 생산 전에 남은 일 뭐야" 라고 물으시면 걸린 것을 보여 드립니다.';
        if (x.k) return h + x.k + ' ' + x.title + '**\n\n' + (x.pj ? '- 제품: ' + x.pj + '\n' : '') + '- 담당: ' + (x.own || '알림에 안 적힘') + (x.by ? ' · 올린 분: ' + x.by : '') + '\n- 처음 알림 ' + md(x.t0) + ', 마지막 알림 ' + md(x.t) + '\n\n' + (x.c ? '**마지막 글** (' + md(x.c.t) + ' ' + x.c.who + ')\n> ' + x.c.x.slice(0, 900) : '답글이 온 알림은 찾지 못했습니다.') + '\n\n닫혔다는 알림은 없습니다.';
        if (x.sj) return h + x.sj + '**\n\n' + md(x.t) + ' 메일입니다.\n> ' + pl(String(x.x)).split(/-{3,}\s*Original|From\s*:/)[0].replace(/\s+/g, ' ').trim().slice(0, 900);
        return h + cl(x.title) + '**\n\n- 의뢰: ' + md(x.t) + ' ' + x.drafterName + ' 님\n- 결재: ' + x.status + '\n- 시험 기간: ' + (x.per ? md(x.per.a) + '~' + md(x.per.b) : '의뢰서에 안 적힘') + '\n- 완료 보고서: ' + (x.done ? md(x.done.t) + ' 올라옴' : '찾지 못함') + (x.docNum ? '\n- 문서 번호: ' + x.docNum : '');
    };
    /** 저장된 JIRA 알림을 이슈마다 모으기 — 닫힘·담당자·마지막 댓글(글자 그대로) */
    var issOf = function (M) {
        var K = {}; M.slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (m) {
            var h = /\(([A-Z]{3,7}-\d{1,5})\)\s*(.*)$/.exec(m.sj), re = !h && /\[JIRA\]\s*\[([A-Z]{3,7}-\d{1,5})\]\s*(.*)$/.exec(m.sj); if (re) h = re; else if (h && !/automatically\s*generated|님이\s*[A-Z]{3,7}-\d/i.test(String(m.x)) && /안녕하|Original\s*Message|From\s*:/i.test(String(m.x))) re = h; /* 알림 제목으로 주고받은 메일 */ if (!h || !/JIRA/i.test(m.sj + m.f)) return; var j = K[h[1]] = K[h[1]] || { k: h[1], title: h[2].trim(), t0: m.t, c: null, done: false, own: '', pj: '', lb: '' }, x = pl(String(m.x)).replace(/\s+/g, ' ').replace(/This message is automatically.*$/, ''), z;
            j.t = m.t; j.lb += ' ' + (m.lb || ''); if (re) { /* 이슈 제목으로 오간 메일도 답이다 */ z = x.replace(/^안녕하\S*\s*(?:[^.\n]{0,24}입니다\.?\s*)?/, '').split(/감사합니다|수고하십|-{3}\s*Original|From\s*:/)[0].trim(); if (z.length > 8) j.c = { t: m.t, who: '메일', x: z }; return; } if ((z = /^\s*(.{2,20}?)\s*님이\s*\S+\s*만들었습니다/.exec(x)) || (z = /보고자:\s*│?\s*([가-힣]{2,3})/.exec(x))) j.by = z[1].trim(); if ((z = /담당자:\s*│?\s*([가-힣]{2,8})/.exec(x))) j.own = z[1].length > 4 ? z[1].slice(-3) : z[1].slice(0, 3); /* '앞사람뒷사람' 은 담당자가 바뀐 것 */ if ((z = /프로젝트:\s*│?\s*(.{2,60}?)\s+우선순위/.exec(x))) j.pj = z[1];
            if (/님이\s*\S+\s*.{2,20}?(으)?로\s*닫았습니다/.test(x)) j.done = true; if (/다시\s*열었습니다/.test(x)) j.done = false;
            if ((z = /^\s*(.{2,20}?)\s*님이\s*\S+(?:에|의)\s*댓글을\s*(?:달았|수정했)습니다\.?\s*(.*)$/.exec(x))) j.c = { t: m.t, who: z[1], x: z[2].replace(j.title, '').trim() };
        }); return Object.keys(K).map(function (k) { return K[k]; }).filter(function (j) { return !j.done; });
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.rel.issOf = issOf;
    /** 안 닫힌 시험 문제 — W: 제품 낱말(영문 소문자, 없으면 전부). {iss: [{k, title, own, pj, t, c}], mail: [{t, sj}]} 또는 null(못 읽음). opt.all 이면 시험이 아닌 이슈도 주고 tst(시험이면 1)로 가른다 */
    var openOf = root._relOpen9 = async function (W, opt) {
        var g = null; try { g = await Promise.race([root._qaAllSourcesFor('모든 프로젝트'), new Promise(function (r) { setTimeout(function () { r(null); }, 15000); })]); } catch (e) { g = null; } if (!g || !g.srcs) return null;
        var M = [], S = {}; g.srcs.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m) return; var sj = String(m.subject || ''), id = sj + m.date; if (S[id]) { S[id].lb += ' ' + s.label; return; } M.push(S[id] = { t: Date.parse(String(m.date).replace(' ', 'T')) || 0, sj: sj, f: String(m.from || ''), x: m.body2000 || m.body || '', lb: s.label || '' }); }); });
        var qa = {}; try { (JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []).forEach(function (p) { if (P.qa.test(p.dept || '')) qa[p.name] = 1; }); } catch (e) { qa = {}; } var now = Date.now(), on = function (s) { s = String(s).toLowerCase(); return W.every(function (w) { return s.indexOf(w) >= 0; }); };
        var J = issOf(M).filter(function (j) { return now - j.t < 90 * DAY && ((j.tst = P.test.test(j.title) || qa[j.by] ? 1 : 0) || (opt && opt.all)) && on(j.title + ' ' + j.pj + ' ' + j.lb); });
        /* 이슈로 안 올라간 것 — 시험 이야기에 현상 이름이 적힌 메일 */
        var T = {}; M.forEach(function (m) { if (now - m.t > 45 * DAY || /JIRA|의뢰서|결과\]?\s*보고/i.test(m.sj) || !P.test.test(m.sj) || !P.sym.test(m.sj) || /[A-Z]{3,7}-\d/.test(m.sj) || !on(m.sj + ' ' + m.lb)) return; var k = m.sj.replace(/^(\s*(re|fw|fwd|회신|전달)\s*:|\s*\[[^\]]*\])+/gi, '').replace(/\s/g, '').toLowerCase(); if (!T[k] || T[k].t < m.t) T[k] = m; });
        return { iss: J, mail: Object.keys(T).map(function (k) { return T[k]; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 8) };
    };
    /** 이 문제의 대책으로 보이는 설계변경 — 문제 뒤에 올라왔고, 같은 현상 이름이 본문에 있고, 적용 제품이 같다 */
    var SYM = [/flicker|플리커|깜박|깜빡/i, /빛샘/, /황변|탄화/, /노이즈|noise/i, /무너짐|전도/, /\bESD\b/i], ecoTie = function (j, E, codes) {
        var y = SYM.filter(function (r) { return r.test(j.title); })[0]; if (!y || !codes.length) return null;
        return E.filter(function (d) { var b = d.b; return b && d.t >= j.t0 - 864e5 && b.codes.some(function (c) { return codes.indexOf(c) >= 0; }) && y.test(d.title + ' ' + (b.txt || '')); }).sort(function (a, b) { return b.t - a.t; })[0] || null;
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.rel.ecoTie = ecoTie;
    var fixAns = async function (q, my) {
        var ep = ecoDocs(3).then(async function (e) { if (e) await ecoFill(e.L); return e; }).catch(function () { return null; }), tieOk = 0; /* 이슈를 읽는 동안 함께 읽는다 */
        var R = await openOf(prod(q)); if (!R) return null; var J = R.iss, L = R.mail, one = function (s, n) { s = String(s).replace(/\|/g, '/').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }, mf = function (a, b) { return (b.own === my) - (a.own === my) || b.t - a.t; }, no = J.filter(function (j) { return !j.c; }).sort(mf), yes = J.filter(function (j) { return j.c; }).sort(mf), TE = {}; try { await Promise.race([(async function () { var e = await ep, g = await root._qaAllSourcesFor('모든 프로젝트'), mp = {}; if (!e) return; (g.srcs || []).forEach(function (s) { var m = s.meta || {}, z = ''; try { z = JSON.stringify([m.KTKPN, m.models]) || ''; } catch (x) { z = ''; } mp[s.label] = z.match(/(?<!\d)5\d{5}(?!\d)/g) || []; }); J.forEach(function (j) { var cs = []; Object.keys(mp).forEach(function (l) { if (l && j.lb.indexOf(l) >= 0) cs = cs.concat(mp[l]); }); TE[j.k] = ecoTie(j, e.L, cs); }); tieOk = 1; })(), new Promise(function (r) { setTimeout(r, 12000); })]); } catch (e) { TE = {}; } var tie = function (j) { var d = TE[j.k]; return d ? ' · **설계변경 ' + noT(d.title) + '** ' + (d.wait ? '결재 중' : '완료') + (/신뢰성\s*(시험)?\s*완료/.test(d.b.txt || '') ? ', 문서에 "신뢰성 시험 완료" 라고 적힘(결과 보고서는 따로 확인)' : '') : ''; }, who = function (j) { return j.own === my ? '**나**' : j.own || '안 적힘'; }, pn = function (j) { return j.pj ? one(j.pj, 40) + ' · ' : ''; };
        if (!J.length && !L.length) return null; var ROW = [], num = function (x) { ROW.push(x); return ROW.length; }; LAST = { k: 'fix', at: Date.now(), rows: ROW };
        return '🔖 🧯 **시험에서 나온 문제 가운데 아직 안 닫힌 것 ' + J.length + '건** (최근 90일)' + (no.length ? '\n\n**답이 안 보이는 것 ' + no.length + '건**\n| 번호 | 이슈 | 문제 | 담당 | 마지막 알림 |\n|---|---|---|---|---|\n' + no.slice(0, 15).map(function (j) { return '| ' + num(j) + ' | ' + j.k + ' | ' + pn(j) + one(j.title, 60) + ' | ' + who(j) + ' | ' + md(j.t) + tie(j) + ' |'; }).join('\n') : '') + (yes.length ? '\n\n**답은 있지만 안 닫힌 것 ' + yes.length + '건**\n| 번호 | 이슈 | 문제 | 담당 | 마지막 글 |\n|---|---|---|---|---|\n' + yes.slice(0, 15).map(function (j) { return '| ' + num(j) + ' | ' + j.k + ' | ' + pn(j) + one(j.title, 60) + ' | ' + who(j) + ' | ' + md(j.c.t) + ' ' + j.c.who + ': ' + one(j.c.x, 130) + tie(j) + ' |'; }).join('\n') : '') + (L.length ? '\n\n**이슈 번호 없이 메일로 오간 것**\n' + L.map(function (m) { return num(m) + '. ' + md(m.t) + ' ' + one(m.sj, 90); }).join('\n') : '') + '\n\nJIRA 에서 온 알림 메일로 봤습니다. 알림이 오지 않은 댓글이나 닫힘은 빠질 수 있습니다. 대책이 충분한지는 마지막 글을 보고 판단해 주세요.' + (tieOk ? '' : ' 이번에는 설계변경 문서를 읽지 못해 대책으로 올라온 설계변경은 잇지 못했습니다.');
    };
    /** 📜 인증 — 메일 원문에서 진행을 말한 문장만 뽑는다(요약하지 않는다). when = 앞으로의 날·기간을 말한 문장 */
    var certOf = function (M) {
        var out = []; M.slice().sort(function (a, b) { return b.t - a.t; }).forEach(function (m) {
            var x = pl(String(m.x)).split(/-{3,}\s*Original|(?:^|\n)\s*From\s*:|-{12,}|보낸\s*사람\s*:/)[0].replace(/\r/g, '').replace(/^(\s*안녕하\S*[^\n.]{0,30}[.\n])?/, '');
            var L = x.split(/\n+|(?<=[다요까오])[.?]\s+/).map(function (s) { return s.replace(/\s+/g, ' ').replace(/^[\s\-*.\d)]+(?=[가-힣A-Z])/, '').trim(); }).filter(function (s) { return s.length > 12 && s.length < 260 && !/[│|].*[│|]/.test(s) && /시험|인증|성적서|시료|신청서|draft|report|certif|NofA|\bNOA\b/i.test(s); });
            var sc = function (s) { return (/완료|발행|발급|수령|전달받|특이\s*사항|통과|승인|합격|나왔|송부/.test(s) ? 2 : 0) + (/예정|소요|까지|차주|이번\s*주|다음\s*주|일정|진행/.test(s) ? 2 : 0) + (/요청|부탁|문의|바랍니다/.test(s) ? -1 : 0); };
            var b = L.map(function (s) { return { s: s, n: sc(s) }; }).sort(function (a, c) { return c.n - a.n; })[0]; if (!b || b.n < 1) return; var w = L.filter(function (s) { return /소요|예정|까지\s*완료|\d\s*~\s*\d\s*주/.test(s) && /\d|주|월|일/.test(s); })[0] || ''; out.push({ t: m.t, s: b.s, when: w });
        }); return out;
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.rel.certOf = certOf;
    var CW = /^(emc|safety|cert|draft|sabs|nofa|rohs|fcc|ccc|noa)$/, cprod = function (q) { return prod(q).filter(function (w) { return !CW.test(w); }); };
    var certAns = async function (q) {
        var g = null; try { g = await Promise.race([root._qaAllSourcesFor('모든 프로젝트'), new Promise(function (r) { setTimeout(function () { r(null); }, 15000); })]); } catch (e) { g = null; } if (!g || !g.srcs) return null;
        var W = cprod(q), N = toks(q).n, S = {}, M = [], now = Date.now(); if (!W.length) return null; var al = function (h, w) { return h.indexOf(w) >= 0 || (P.alias[w] && h.indexOf(P.alias[w]) >= 0); };
        g.srcs.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, sj = String(m && m.subject || ''); if (!m || S[sj + m.date] || !/인증|성적서|\bUL\b|\bCB\b|\bCE\b|\bEMC\b|\bFCC\b|\bCCC\b|SABS|NofA/i.test(sj) || /JIRA/i.test(sj)) return; var h = (sj + ' ' + (s.label || '')).toLowerCase(), t = Date.parse(String(m.date).replace(' ', 'T')) || 0; if (now - t > 75 * DAY || !W.every(function (w) { return al(h, w); }) || (N.length && !N.some(function (n) { return h.indexOf(n) >= 0; }))) return; S[sj + m.date] = 1; M.push({ t: t, sj: sj, x: m.body2000 || m.body || '' }); }); });
        var C = certOf(M); if (!C.length) return null; var had = {}, one = function (s) { return s.length > 170 ? s.slice(0, 170) + '…' : s; }, uq = function (s) { var k = s.replace(/\W|\s/g, '').slice(0, 40) || s.replace(/\s/g, '').slice(0, 40); return had[k] ? false : (had[k] = 1, true); };
        var wh = C.filter(function (c) { return c.when && now - c.t < 45 * DAY && uq(c.when); }).slice(0, 5), re = C.filter(function (c) { return uq(c.s); }).slice(0, 9);
        LAST = { k: 'cert', at: Date.now(), rows: null };
        return '🔖 📜 **' + W.join(' ').toUpperCase() + (N.length ? ' ' + N.join(' ') : '') + ' 인증 — 마지막 소식은 ' + md(C[0].t) + '**\n\n' + (wh.length ? '**날짜나 기간을 말한 글** (메일에 적힌 그대로, 쓴 날 기준)\n' + wh.map(function (c) { return '- ' + md(c.t) + ' "' + one(c.when) + '"'; }).join('\n') : '인증서가 나오는 날을 적은 글은 찾지 못했습니다.') + (re.length ? '\n\n**그 밖에 오간 소식** (최근 것부터)\n' + re.map(function (c) { return '- ' + md(c.t) + ' "' + one(c.s) + '"'; }).join('\n') : '') + '\n\n앱에 저장된 메일로 봤습니다. 인증서가 나오는 날은 인증 담당자께 확인해 주세요.';
    };
    /** 생산 일정표에서 물은 제품의 줄 고르기 — P: {품번: {no, name, prod…}}, F: [{f: 프로젝트 이름, k: 품번이 적힌 글}] */
    var planOf = function (q, P, F) {
        var W = prod(q), N = toks(q).n, rows = Object.keys(P || {}).map(function (n) { return P[n]; }), al = function (w) { return Object.keys(P0.alias).filter(function (a) { return a === w || P0.alias[a] === w; }).concat([w]); }, has = function (s, w) { return al(w).some(function (a) { return s.indexOf(a) >= 0; }); };
        var cd = CODE.exec(q); if (cd) return P && P[cd[0]] ? [{ r: P[cd[0]], f: '' }] : []; if (!W.length) return [];
        var R = rows.map(function (r) { var f = (F || []).filter(function (x) { return x.k.indexOf(r.no) >= 0; }).map(function (x) { return x.f; }).join(' '), nm = String(r.name).toLowerCase(), all = (nm + ' ' + f).toLowerCase(); return { r: r, f: f, nm: nm, n: W.filter(function (w) { return has(all, w); }).length, ok: !N.length || N.some(function (n) { return new RegExp('(^|[^\\d.])0?' + n.replace('.', '\\.') + '(\\.0)?(?![\\d.])').test(all); }) }; }).filter(function (x) { return x.n && x.ok; });
        var mx = Math.max.apply(null, R.map(function (x) { return x.n; }).concat([0])); return R.filter(function (x) { return x.n === mx && mx === W.length; });
    }, P0 = P;
    if (typeof module !== 'undefined' && module.exports) module.exports.rel.planOf = planOf;
    var PREV = null, planAns = async function (q) {
        var T = null, g = null; try { T = await root._qaPlanTbl9(); g = await Promise.race([root._qaAllSourcesFor('모든 프로젝트'), new Promise(function (r) { setTimeout(function () { r(null); }, 12000); })]); } catch (e) { T = T || null; }
        var F = ((g && g.srcs) || []).map(function (s) { var m = s.meta || {}, k = ''; try { k = JSON.stringify([m.KTKPN, m.models]) || ''; } catch (e) { k = ''; } return { f: String(s.file), k: k }; }), R = T && T.t ? planOf(q, T.R, F) : [];
        if (!R.length && T && T.t && F.length) { var W2 = prod(q), N2 = toks(q).n, me2 = F.filter(function (x) { var f = x.f.toLowerCase(); return W2.length && W2.every(function (w) { return f.indexOf(w) >= 0; }) && (!N2.length || N2.some(function (n) { return new RegExp('(^|[^\\d.])0?' + n.replace('.', '\\.') + '(\\.0)?(?![\\d.])').test(f); })); }); if (me2.length === 1) return '🔖 🏭 **' + me2[0].f + ' 은(는) 생산 일정표에 없습니다.** ' + md(T.t) + ' ' + T.w + ' 님 일정 메일에 이 제품 줄이 없으니, 생산 날짜는 아직 정해지지 않았거나 다른 곳에 있습니다.\n\n일정표에 있는 것: ' + Object.keys(T.R).map(function (k) { return T.R[k].name.replace(/"/g, '″') + ' ' + T.R[k].prod; }).join(' · '); }
        if (!R.length) { var p = PREV; PREV = null; return p && typeof root[p.direct] === 'function' ? await root[p.direct](p.q || q) : null; }
        var nw = null; try { var a = new Date(Math.max(T.t, Date.now() - 20 * DAY)), j = await Promise.race([fetch('http://127.0.0.1:5000/gw/mail/recent?limit=400&folder=Inbox&from=' + a.getFullYear() + '-' + ('0' + (a.getMonth() + 1)).slice(-2) + '-' + ('0' + a.getDate()).slice(-2)).then(function (r) { return r.json(); }), new Promise(function (r) { setTimeout(function () { r(null); }, 6000); })]); nw = ((j && j.mails) || []).filter(function (m) { return String(m.from).indexOf(T.w) >= 0 && /생산\s*일정|NPI/i.test(m.subject || '') && !/^\s*re\s*:/i.test(m.subject) && Date.parse(m.at) > T.t + 6e5; }).sort(function (x, y) { return Date.parse(y.at) - Date.parse(x.at); })[0] || null; } catch (e) { nw = null; }
        var ship = /출하|나가/.test(q), one = function (x, i) { var r = x.r; return (i + 1) + '. **' + r.no + ' ' + (/>/.test(r.name) && x.f ? x.f.split(' ')[0].replace(/_/g, ' ') : r.name).replace(/"/g, '″') + '**: 생산 **' + (r.prod || '안 적힘') + '**' + (r.prep && r.prep !== r.prod ? ' · 사전 조립 ' + r.prep : '') + (r.n ? ' · ' + r.n + '대' : '') + (r.note ? ' · ' + r.note : ''); };
        LAST = { k: 'plan', at: Date.now(), rows: R };
        return '🔖 🏭 ' + (ship ? '**양산품이 나가는 날은 일정표에 없고, 생산 예정은 이렇게 적혀 있습니다.**' : '**생산 예정은 이렇게 적혀 있습니다.**') + '\n\n' + R.map(one).join('\n') + '\n\n' + md(T.t) + ' ' + T.w + ' 님 일정 메일 기준입니다.' + (nw ? ' ⚠️ **그 뒤 ' + md(Date.parse(nw.at)) + ' 에 새 일정 메일("' + String(nw.subject).slice(0, 50) + '")이 왔습니다.** 여기에는 반영되지 않았으니 열어 확인해 주세요.' : ' 그 뒤 바뀌었을 수 있습니다.') + (ship ? ' 샘플이 나가는 일정은 여기에 없습니다.' : '');
    };
    /** 🔧 설계변경 본문에서 적용 제품·시행일·적용 방식(고른 칸만 — 안 고른 칸은 display:none)·등급·남은 결재자 */
    var ecoOf = function (h) {
        h = String(h || ''); var vis = h.replace(/<span[^>]*data-type="(?:checkbox|radio)"[^>]*>[^<]*<\/span>/g, function (t) { return /display\s*:\s*none/i.test(t.split('>')[0]) ? ' ' : t; }), tx = function (s) { return pl(s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(td|th|p|div|tr)>|<br[^>]*>/gi, ' ¦ ')).replace(/&nbsp;/g, ' ').replace(/\s+/g, ' '); }, t = tx(vis), hd = t.split(/문서\s*번호/)[0];
        var seg = function (a, b) { var i = t.search(a); if (i < 0) return ''; var s = t.slice(i), j = s.slice(4).search(b); return j < 0 ? s.slice(0, 200) : s.slice(0, j + 4); }, how = seg(/적용\s*방식/, /목적\s*구분/), gr = seg(/등급/, /1\.\s*내\s*용/), day = /요구\s*시행일[^\d]{0,60}(\d{4})-(\d\d)-(\d\d)/.exec(t), left = [];
        hd.replace(/(?:팀장|파트장|본부장|소장|이사|상무|전무|대표|부장|차장|과장|매니저|책임)\s*([가-힣]{2,4})(?=\s|¦|$|\d)\s*(\d{4}\/\d\d\/\d\d)?/g, function (_, n, d) { if (!d && !/^(팀장|매니저|결재|합의)$/.test(n)) left.push(n); return ''; });
        return { codes: (seg(/적용\s*제품\s*코드/, /Type/).match(/(?<!\d)5\d{5}(?!\d)/g) || []), day: day ? Date.parse(day[1] + '-' + day[2] + '-' + day[3] + 'T00:00') : 0, parts: (seg(/적용\s*제품\s*코드/, /Type/).match(/(?<!\d)[13]\d{5}(?!\d)/g) || []).concat(t.match(/(?<!\d)1[0-4]\d{4}(?!\d)/g) || []), how: /즉시\s*적용/.test(how) ? '결재 후 바로' : /Running/i.test(how) ? '생산하면서 바꿈' : /ECR\s*발행\s*이후/.test(how) ? '새 수주분부터' : /PO\s*No/i.test(how) ? 'PO 지정' : '', cust: /A\s*\(\s*고객/.test(gr), left: left };
    };
    var koT = function (t) { return pl(String(t)).replace(/\[?ECO\d{4}[A-Z]{0,3}\d{2}\]?/i, '').split(/\s\/\s/)[0].replace(/\s*(?:Thay|Them|Sua)?\s*\S*[À-ÖØ-öø-ỹĐđ][\s\S]*$/, '').replace(/^[\s_>:\-]*(?:GAME[_>\s\/]*)?/i, '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim().slice(0, 80); }, noT = function (t) { return (/ECO\d{4}[A-Z]{0,3}\d{2}/i.exec(String(t)) || [''])[0].toUpperCase(); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.rel.ecoOf = ecoOf; module.exports.rel.koT = koT; }
    var ECOB = {}, ecoDocs = async function (nM) {
        var E = {}, cut = 0, ok = 0, d0 = new Date(), K = []; for (var i = 0; i < nM; i++) { var d = new Date(d0.getFullYear(), d0.getMonth() - i, 1); K.push('ECO' + String(d.getFullYear()).slice(2) + ('0' + (d.getMonth() + 1)).slice(-2)); }
        await Promise.all(K.map(async function (w) { try { var j = await (await fetch(G + 'search?onlyApprovalForm=0&keyword=' + w)).json(); if (!j || !j.items) return; ok++; if (+j.total > j.items.length) cut = 1; j.items.forEach(function (x) { if (/E\.?C\.?O/i.test(pl(x.formName))) E[x.id] = { id: x.id, t: Date.parse(x.at + 'T09:00') || 0, title: pl(x.title), who: pl(x.drafter), wait: !/COMPLETE/.test(x.status), turn: '' }; }); } catch (e) { /* 아래에서 */ } }));
        try { var j2 = await (await fetch(G + 'doclist?box=all&duration=3&limit=100&keyword=ECO')).json(); (j2 && j2.docs || []).forEach(function (x) { if (!/E\.?C\.?O/i.test(x.formName) || /임시|반려|회수/.test(x.status || '')) return; E[x.id] = E[x.id] || { id: x.id, t: Date.parse(x.draftedAt) || 0, title: x.title, who: x.drafterName }; E[x.id].wait = !/완료/.test(x.status); E[x.id].turn = [].concat(x.currentUsers || []).map(function (u) { return u && u.name || u; }).join(', ').trim(); }); ok++; } catch (e) { /* 검색 것만 */ }
        return ok ? { L: Object.keys(E).map(function (k) { return E[k]; }).sort(function (a, b) { return b.t - a.t || b.id - a.id; }), cut: cut } : null;
    }, ecoFill = async function (L) { for (var i = 0; i < L.length; i += 8) await Promise.all(L.slice(i, i + 8).map(async function (d) { try { if (!ECOB[d.id] || d.wait) { var j = await (await fetch(G + 'body-html?docId=' + d.id)).json(); if (j && j.html) ECOB[d.id] = Object.assign(ecoOf(j.html), { html: j.html, txt: pl(j.html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ') }); } } catch (e) { /* 본문 없이 */ } d.b = ECOB[d.id] || null; if (d.wait && !d.turn && d.b && d.b.left.length) d.turn = d.b.left.join(', '); })); };
    var ecoSt = function (d) { return d.wait ? '**결재 중**' + (d.turn ? ' (' + d.turn + ' 님 차례)' : '') : '결재 완료'; }, ecoAp = function (d) { return d.b ? [d.b.how, d.b.day ? '시행 요청 ' + md(d.b.day) : '', d.b.cust ? '**고객 승인 뒤 적용**' : ''].filter(Boolean).join(' · ') || '안 적힘' : '못 읽음'; };
    /** 메일에서 "설계변경을 올리겠다" 고 한 문장 ↔ 그 뒤에 올라온 문서. sure = 품번이나 부품 번호가 같다 */
    var vowOf = function (M, E) {
        var had = {}; return M.slice().sort(function (a, b) { return b.t - a.t; }).map(function (m) {
            var x = pl(m.x).split(/-{3,}\s*Original|(?:^|\n)\s*From\s*:|보낸\s*사람\s*:/)[0].replace(/안녕하(십니까|세요)[.,]?/g, ' '), s = x.split(/\n+|(?<=[다요음함임니])[.]\s*/).map(function (z) { return z.replace(/\s+/g, ' ').replace(/^[\s\-*.,>\d)]+(?=[가-힣A-Z])/, '').trim(); }).filter(function (z) { return z.length < 260 && /(E\.?C\.?O|설계\s*변경)[^\n]{0,40}(예정|하겠|드리겠|하도록|올리겠|올릴\s)/i.test(z) && !/부탁|바랍|이시면|이면\s|라면|주시면|했습니다|완료/.test(z); })[0]; if (!s) return null; var bf = x.replace(/\s+/g, ' '), ix = bf.indexOf(s.slice(0, 20)); if (ix > 0 && /(으?시면|이면|다면|라면)[\s,./]*$/.test(bf.slice(Math.max(0, ix - 30), ix))) return null; /* 조건을 단 말은 약속이 아니다 */
            var who = (/([가-힣]{2,4})\s*(?:\(|<|$)/.exec(m.w.replace(/["']/g, '').replace(/\/.*/, '')) || [])[1] || (/([가-힣]{2,4})\s*(?:책임|매니저|팀장|파트장|연구원)?\s*입니다/.exec(x) || [])[1] || '', k = who + s.replace(/\W|\s/g, '').slice(0, 30) + s.slice(0, 12); if (had[k]) return null; had[k] = 1;
            var C = ((s + ' ' + m.sj).match(/(?<!\d)[135]\d{5}(?!\d)/g) || []), L = E.filter(function (d) { return d.t > m.t - 12 * 36e5; }).sort(function (a, b) { return a.t - b.t; }), hit = function (d) { var b = d.b || {}, z = d.title + ' ' + (b.codes || []).join(' ') + ' ' + (b.parts || []).join(' '); return C.some(function (c) { return z.indexOf(c) >= 0; }); }, e = L.filter(function (d) { return hit(d) && (!who || d.who === who); })[0] || L.filter(hit)[0], mine = who ? L.filter(function (d) { return d.who === who; }) : [], e2 = e || mine[0]; return { t: m.t, who: who || '보낸 분 모름', s: s.slice(0, 170), eco: e2 || null, sure: !!e, also: e ? [] : mine.slice(1, 4) };
        }).filter(Boolean);
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.rel.vowOf = vowOf;
    var ecoAns = async function (q, k) {
        var R = await ecoDocs(k === 'ecocnt' ? 2 : 4); if (!R) return null; var my = myN(), who = function (d) { return d.who === my ? '**나**' : d.who; };
        if (k === 'ecovow') {
            var gv = null; try { gv = await Promise.race([root._qaAllSourcesFor('모든 프로젝트'), new Promise(function (r) { setTimeout(function () { r(null); }, 15000); })]); } catch (e) { gv = null; } if (!gv || !gv.srcs) return null; var Mv = [], Sv = {}, nv = Date.now();
            var cd = []; try { cd = (root.TaskInbox && root.TaskInbox.load()) || []; cd = Array.isArray(cd) ? cd : cd.items || []; } catch (e) { cd = []; } /* 아직 프로젝트에 안 들어간 메일은 보관함 카드에만 있다 */
            gv.srcs.concat([{ label: '업무 보관함', gd: cd.map(function (c) { var m = c && c.mailRaw; return m && !m.approval && !PRIV_SJ.test(m.subject || '') && !(root.QA_PRIVATE_SENDER && root.QA_PRIVATE_SENDER.test(m.sender || '')) ? { _mailRaw: m } : null; }) }]).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, id = m && m.subject + String(m.date).slice(0, 16); if (!m || Sv[id]) return; Sv[id] = 1; var t = Date.parse(String(m.date).replace(' ', 'T')) || 0; if (nv - t < 30 * DAY) Mv.push({ t: t, sj: String(m.subject || ''), w: String(m.sender || ''), x: m.body2000 || '', f: s.label }); }); });
            await ecoFill(R.L); var V = vowOf(Mv, R.L), no = V.filter(function (v) { return !v.eco; }), ye = V.filter(function (v) { return v.eco; }), li = function (v) { return '- ' + md(v.t) + ' ' + v.who + ' 님: "' + v.s + '"'; };
            return '🔖 🔧 **올리겠다고 했는데 아직 안 보이는 설계변경은 ' + no.length + '건입니다** (최근 30일 메일)' + (no.length ? '\n\n' + no.map(li).join('\n') : '') + (ye.length ? '\n\n**그 뒤에 올라온 것으로 보이는 것**\n' + ye.map(function (v) { return li(v) + ' → ' + noT(v.eco.title) + ' (' + md(v.eco.t) + ', ' + (v.eco.wait ? '결재 중' + (v.eco.turn ? ', ' + v.eco.turn + ' 님 차례' : '') : '완료') + ')' + (v.sure ? '' : v.also.length ? ' 또는 ' + v.also.map(function (d) { return noT(d.title) + ' (' + md(d.t) + ', ' + (d.wait ? '결재 중' : '완료') + ')'; }).join(' 또는 ') + ' · 같은 분이 뒤에 올린 것 가운데 하나로 보임' : ' · 같은 분이 뒤에 올린 것이라 맞는지 확인'); }).join('\n') : '') + '\n\n앱에 저장된 메일에서 "올릴 예정·올리겠다" 고 적은 글만 찾았습니다. 다른 말로 적은 약속은 빠질 수 있습니다.';
        }
        if (k === 'ecocnt') {
            var n0 = new Date(), mo = /지난\s*달/.test(q) ? n0.getMonth() - 1 : n0.getMonth(), a = +new Date(n0.getFullYear(), mo, 1), b = +new Date(n0.getFullYear(), mo + 1, 1), C = R.L.filter(function (d) { return d.t >= a && d.t < b; }), dn = C.filter(function (d) { return !d.wait; }), wt = C.filter(function (d) { return d.wait; }); LAST = { k: 'eco', at: Date.now(), rows: C };
            await ecoFill(wt); return '🔖 🔧 **' + (new Date(a).getMonth() + 1) + '월에 올라온 설계변경은 ' + C.length + '건이고, 결재 완료 ' + dn.length + '건, 결재 중 ' + wt.length + '건입니다.** (올린 날 기준, 결재가 끝난 날은 목록에 없습니다)\n\n| 번호 | 올린 날 | 설계변경 | 올린 분 | 상태 |\n|---|---|---|---|---|\n' + C.map(function (d, i) { return '| ' + (i + 1) + ' | ' + md(d.t) + ' | ' + noT(d.title) + ' ' + koT(d.title) + ' | ' + who(d) + ' | ' + ecoSt(d) + ' |'; }).join('\n') + (R.cut ? '\n\n그룹웨어 검색이 일부만 주어 빠진 것이 있을 수 있습니다.' : '');
        }
        var g = null; try { g = await Promise.race([root._qaAllSourcesFor('모든 프로젝트'), new Promise(function (r) { setTimeout(function () { r(null); }, 12000); })]); } catch (e) { g = null; }
        var cd = CODE.exec(q), W = prod(q).filter(function (w) { return w !== 'topper'; }), N = toks(q).n, top = /토퍼|topper/i.test(q), F = ((g && g.srcs) || []).filter(function (s) { var f = String(s.file).toLowerCase(); return W.length && W.every(function (w) { return f.indexOf(w) >= 0; }) && (!N.length || N.some(function (n) { return new RegExp('(^|[^\\d.])0?' + n.replace('.', '\\.') + '(\\.0)?(?![\\d.])').test(f); })); }), codes = cd ? [cd[0]] : [];
        if (!cd) F.forEach(function (s) { var m = s.meta || {}, z = ''; try { z = JSON.stringify([m.KTKPN, m.models]) || ''; } catch (e) { z = ''; } codes = codes.concat(z.match(/(?<!\d)5\d{5}(?!\d)/g) || []); });
        if (top) { try { var T = await root._qaPlanTbl9(), c2 = Object.keys(T.R).filter(function (n) { return /topper/i.test(T.R[n].name) && (!codes.length || codes.indexOf(n) >= 0); }); if (c2.length) codes = c2; } catch (e) { /* 이름으로 */ } }
        var bom = ''; try { ((g && g.srcs) || []).forEach(function (s) { var B = ((s.open ? root.tabData : s.td) || {}).bomByUnit || {}; Object.keys(B).forEach(function (u) { if (codes.indexOf(String((B[u] || {}).material || '')) >= 0) bom += JSON.stringify(B[u].rows || []); }); }); } catch (e) { bom = ''; }
        await ecoFill(R.L); var H = R.L.filter(function (d) { var t = String(d.title).toLowerCase(); return (d.b && d.b.codes.some(function (c) { return codes.indexOf(c) >= 0; })) || codes.some(function (c) { return t.indexOf(c) >= 0; }) || (!cd && !top && !N.length && W.length && W.every(function (w) { return t.indexOf(w) >= 0; })) || (d.b && !d.b.codes.length && !CODE.test(d.title) && bom && (d.b.parts || []).some(function (c) { return bom.indexOf(c) >= 0; }) && (d.bm = 1)); });
        var nm = cd ? cd[0] : (W.join(' ') + (N.length ? ' ' + N.join(' ') : '') + (top ? ' Topper' : '')).toUpperCase().trim(); LAST = { k: 'eco', at: Date.now(), rows: H };
        if (!H.length) return codes.length ? '🔖 🔧 **' + nm + ' 에 걸린 설계변경은 최근 넉 달 결재 문서에서 찾지 못했습니다.** (제품 번호 ' + codes.filter(function (c, i) { return codes.indexOf(c) === i; }).join(', ') + ' 로 찾음)' : null;
        var w3 = H.filter(function (d) { return d.wait; }).length; return '🔖 🔧 **' + nm + ' 설계변경 ' + H.length + '건 — ' + (w3 ? '결재 중 ' + w3 + '건' : '모두 결재 완료') + '** (최근 넉 달)\n\n| 번호 | 올린 날 | 설계변경 | 올린 분 | 상태 | 적용 |\n|---|---|---|---|---|---|\n' + H.sort(function (a, b) { return (b.wait ? 1 : 0) - (a.wait ? 1 : 0) || b.t - a.t; }).slice(0, 15).map(function (d, i) { return '| ' + (i + 1) + ' | ' + md(d.t) + ' | ' + noT(d.title) + ' ' + koT(d.title) + ' | ' + who(d) + ' | ' + ecoSt(d) + ' | ' + ecoAp(d) + (d.bm ? ' · 부품표로 이음' : '') + ' |'; }).join('\n') + (H.length > 15 ? '\n\n그 밖에 ' + (H.length - 15) + '건' : '') + '\n\n적용은 문서에 고른 칸 그대로입니다. "몇 대 소진 뒤 적용" 같은 조건은 메일로 따로 정했을 수 있습니다.' + (R.cut ? ' 그룹웨어 검색이 일부만 주어 빠진 것이 있을 수 있습니다.' : '');
    };
    /* 메일 초안의 재료에 설계변경 상태를 넣는다 — 결재 검색이 제품 이름만 봐서, 끝난 것을 "진행 중" 이라고 썼다 */
    var dm9 = root._qaDraftMat9; if (typeof dm9 === 'function') root._qaDraftMat9 = async function (q) {
        if (!/ECO|설계\s*변경/i.test(String(q))) return await dm9.apply(this, arguments); var keep = LAST, R = await Promise.all([dm9.apply(this, arguments), Promise.race([ecoAns(String(q), 'eco').catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, 20000); })])]), pn = (R[1] && LAST && LAST.k === 'eco' && LAST.rows || []).map(function (d) { var P = (d.b && d.b.parts || []).filter(function (c, i, A) { return A.indexOf(c) === i; }).slice(0, 14); return P.length ? '- ' + noT(d.title) + ': ' + P.join(', ') : ''; }).filter(Boolean).join('\n'); LAST = keep;
        return R[1] && R[0] ? String(R[0]) + '\n\n[설계변경의 지금 상태 — 메일에 "올리겠다" 고 적혀 있어도 이 표가 맞다. 결재 완료인 것을 진행 중이라고 쓰지 말고, 표에 있는 것을 못 찾았다고 쓰지 마라]\n' + String(R[1]).replace(/^🔖\s*/, '') + (pn ? '\n\n[그 문서에 적힌 부품 번호 — 메일의 부품 번호와 같으면 그 건이다]\n' + pn : '') : String(R[0] || '') + (R[0] ? '\n\n[알림] 설계변경 결재 상태를 이번에 읽지 못했다. 결재가 끝났는지 단정하지 마라' : '');
    };
    root._qaEcoTitles9 = async function () { var R = await ecoDocs(2); return R ? R.L.filter(function (d) { return !d.wait && Date.now() - d.t < 50 * DAY; }).slice(0, 24).map(function (d) { return '- ' + md(d.t) + ' ' + noT(d.title) + ' ' + koT(d.title) + ' (' + d.who + ')'; }) : null; };
    /* 🗓 제품 회의에 들어가기 직전 — 결재·생산·시험·할 일·최근 글을 한 번에 */
    root._qaMeetMat9 = async function (q) {
        var keep = LAST, lim = function (p, ms) { return Promise.race([Promise.resolve(p).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, ms); })]); }, g = await lim(root._qaAllSourcesFor('모든 프로젝트'), 15000), W = prod(q).filter(function (w) { return w !== 'topper'; }), N = toks(q).n, one = function (v, n) { v = String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n) + '…' : v; };
        var F = ((g && g.srcs) || []).filter(function (s) { var f = String(s.file).toLowerCase(); return W.length && W.every(function (w) { return f.indexOf(w) >= 0; }) && (!N.length || N.some(function (n) { return new RegExp('(^|[^\\d.])0?' + n.replace('.', '\\.') + '(\\.0)?(?![\\d.])').test(f); })); }); if (!F.length) return '';
        var nm = F.map(function (s) { return String(s.file).replace(/\.json$/i, ''); }), codes = []; F.forEach(function (s) { var m = s.meta || {}; (JSON.stringify([m.KTKPN, m.models]).match(/(?<!\d)5\d{5}(?!\d)/g) || []).forEach(function (c) { if (codes.indexOf(c) < 0) codes.push(c); }); });
        var R = await Promise.all([lim(ecoAns(q, 'eco'), 20000), lim(root._pmAgent && root._pmAgent.todo ? root._pmAgent.todo({ max: 60 }) : null, 25000), lim(fixAns(q, myN()), 20000), lim(root._qaBoxLater9 ? root._qaBoxLater9(Date.now() - 14 * DAY) : null, 8000)]); LAST = keep;
        var T = ((R[1] && R[1].items) || []).filter(function (x) { var l = String(x.line).toLowerCase(); return codes.some(function (c) { return l.indexOf(c) >= 0; }) || W.length && W.every(function (w) { return l.indexOf(w) >= 0; }); }).map(function (x) { return one(x.line, 330); }), M = {}, K = function (x) { x = String(x || ''); var p; do { p = x; x = x.replace(/^\s*(re|fw|fwd|답장|전달|회신)\s*[:：]\s*/i, ''); } while (p !== x); return x.replace(/[\s>]+/g, '').toLowerCase().slice(0, 40); }, put = function (t, f, sj, x) { if (!(Date.now() - t < 30 * DAY) || PRIV_SJ.test(sj) || /jira/i.test(f) || root._qaOtherProd9 && root._qaOtherProd9(sj, nm)) return; var k = K(sj); if (!M[k] || M[k].t < t) M[k] = { t: t, f: f, sj: sj, x: x }; };
        F.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var b = String(m.body2000 || ''); try { b = root._qaMailOwn ? root._qaMailOwn(b) || b : b; } catch (e) { /* 그대로 */ } put(+new Date(String(m.date).replace(' ', 'T')), String(m.sender || ''), String(m.subject || ''), b); }); }); (R[3] || []).forEach(function (y) { if (M[K(y.sj)] && !/DOCTYPE/.test(y.c || '')) put(y.t, y.f || y.w || '', y.sj || '', y.c || ''); });
        var L = Object.keys(M).map(function (k) { return M[k]; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 14);
        return '[오늘] ' + md(Date.now()) + ' · [제품] ' + nm.join(', ') + ' ' + codes.join(', ') + '\n[이 제품의 할 일·생산 예정·출하 약속 — 앱이 정리한 것]\n' + (T.slice(0, 14).join('\n') || '- 없음') + '\n[설계변경의 지금 상태 — 메일에 "올리겠다" 고 적혀 있어도 이 표가 맞다]\n' + one2(R[0]) + '\n[시험에서 나온 문제 — 아직 안 닫힌 것]\n' + one2(R[2]) + '\n[최근 한 달 메일 — 줄기마다 마지막 글, 새 것부터]\n' + (L.map(function (m) { return '- ' + md(m.t) + ' ' + one(m.f, 24) + ' "' + one(m.sj, 80) + '": ' + one(m.x, 380); }).join('\n') || '- 없음');
        function one2(v) { return v ? String(v).replace(/^🔖\s*/, '').slice(0, 3500) : '- 읽지 못함'; }
    };
    root._qaEcoOf9 = async function (nm) { var R = await ecoDocs(2); if (!R) return null; var H = R.L.filter(function (d) { return d.wait || d.who === nm; }); await ecoFill(H.filter(function (d) { return d.wait || d.who === nm; }).slice(0, 16)); return H.filter(function (d) { return d.who === nm || d.wait && d.turn === nm; }).slice(0, 8).map(function (d) { return '- ' + md(d.t) + ' ' + noT(d.title) + ' ' + koT(d.title) + ' · 올린 분 ' + d.who + ' · ' + (d.wait ? '결재 중' + (d.turn ? ', ' + d.turn + ' 님 차례' : '') : '결재 완료') + (d.b && /신뢰성\s*(시험)?\s*완료/.test(d.b.txt || '') ? ' · 문서에 "신뢰성 시험 완료" 라고 적힘(결과 보고서는 따로 확인)' : ''); }); };
    root._qaRelAns9 = async function (q) {
        var fc = FORCE; if (fc && fc.row === 'turn') { FORCE = null; var wq = (LAST && LAST.rows || []).filter(function (d) { return d.wait; }); return '🔖 🔧 ' + (wq.length ? '**결재 중인 것은 ' + wq.length + '건입니다.**\n\n' + wq.map(function (d) { return '- ' + noT(d.title) + ' ' + koT(d.title) + ' — ' + (d.turn ? d.turn + ' 님 차례' : '차례를 읽지 못했습니다'); }).join('\n') : '**위 설계변경은 모두 결재가 끝났습니다.** 기다리는 분이 없습니다.'); } if (fc && fc.row != null) { FORCE = null; if (LAST && LAST.k === 'eco' && LAST.rows[fc.row]) await ecoFill([LAST.rows[fc.row]]); return LAST && LAST.rows && LAST.rows[fc.row] ? rowSay(LAST.rows[fc.row], fc.row) : null; }
        try { q = String((root._qaNorm && root._qaNorm(q)) || q); } catch (e) { /* 적은 그대로 */ } var k = FORCE && FORCE.k || kindOf(q), D = [], ok = 0, get = async function (u) { return await (await fetch(G + u)).json(); }; FORCE = null; if (!k) return null; if (k === 'fix') return await fixAns(q, myN()); if (k === 'cert') return await certAns(q); if (k === 'plan') return await planAns(q); if (/^eco/.test(k)) return await ecoAns(q, k);
        var mail = Promise.race([Promise.resolve().then(function () { return root._qaAllSourcesFor('모든 프로젝트'); }), new Promise(function (r) { setTimeout(function () { r(null); }, 12000); })]).catch(function () { return null; });
        await Promise.all(['신뢰성', '완료 결과'].map(async function (w) { try { var j = await get('doclist?box=all&duration=6&limit=100&keyword=' + encodeURIComponent(w)); if (j && j.docs) { D = D.concat(j.docs); ok++; } } catch (e) { /* 아래에서 알린다 */ } }));
        /* 내 문서함에 없는 남의 의뢰서는 검색에만 나온다 */
        await Promise.all(['신뢰성 검토', '신뢰성 시험 의뢰서', '완료 결과'].map(async function (w) { try { var j = await get('search?onlyApprovalForm=0&keyword=' + encodeURIComponent(w)); (j && j.items || []).forEach(function (x) { D.push({ id: x.id, draftedAt: x.at + 'T09:00', formName: pl(x.formName), title: pl(x.title), drafterName: pl(x.drafter), status: /COMPLETE/.test(x.status) ? '완료' : /PROGRESS/.test(x.status) ? '진행중' : String(x.status), currentUsers: [] }); }); } catch (e) { /* 문서함 것만으로 답한다 */ } }));
        if (!ok) return null;
        /* 완료 보고서는 결재 알림 메일에만 남아 있기도 하다 */
        var M = await mail; ((M && M.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, t = m && String(m.subject || ''); if (t && P.rel.test(t) && /완료\s*결과\]?\s*보고/.test(t)) D.push({ id: 'm' + t.replace(/\s/g, ''), draftedAt: m.date, formName: '신뢰성 시험 결과 보고서', title: t, drafterName: '', status: '완료' }); }); });
        var now = Date.now(), B = build(D, now), my = myN();
        var who = function (d) { return d.drafterName === my ? '**나**' : d.drafterName; }, cur = function (d) { return [].concat(d.currentUsers || []).map(function (u) { return u && u.name || u; }).join(', ').trim(); }, apv = function (d) { return d.wait ? '결재 중' + (cur(d) ? ' (' + cur(d) + ' 님 차례)' : '') : ''; }, mineF = function (a, b) { return (b.drafterName === my) - (a.drafterName === my) || b.t - a.t; };
        if (k === 'apv') { var W = B.req.filter(function (d) { return d.wait; }).sort(mineF); return '🔖 🧪 **결재가 안 끝난 신뢰성 의뢰서 — ' + (W.length ? W.length + '건**\n\n| 의뢰한 날 | 제품과 까닭 | 의뢰한 분 | 결재 |\n|---|---|---|---|\n' + W.map(function (d) { return '| ' + md(d.t) + ' | ' + cl(d.title) + ' | ' + who(d) + ' | ' + apv(d) + ' |'; }).join('\n') : '없습니다**') + '\n\n최근 6개월, 나에게 보이는 결재 문서에서 봤습니다.'; }
        var L, A = null;
        if (k === 'one') {
            var ttl = B.req.map(function (d) { return d.title.toLowerCase(); }).join(' '), W1 = prod(q).map(function (w) { return P.alias[w] || w; }).filter(function (w) { return ttl.indexOf(w) >= 0; }), N1 = toks(q).n; if (!W1.length) return null;
            A = B.req.filter(function (d) { if (d.review) return false; var x = toks(d.title); return W1.every(function (w) { return x.a.indexOf(w) >= 0 || d.title.toLowerCase().indexOf(w) >= 0; }) && (!N1.length || N1.some(function (n) { return x.n.indexOf(n) >= 0; })); }); if (!A.length) return null;
            L = A.filter(function (d) { return !d.done; });
        } else L = B.req.filter(function (d) { return !d.review && !d.done && now - d.t < P.days * DAY; });
        L = L.slice(0, 24); for (var i = 0; i < L.length; i += 8) await Promise.all(L.slice(i, i + 8).map(async function (d) { try { if (BODY[d.id] == null) { var j = await get('body-html?docId=' + d.id); if (j && (j.html || j.bodyHtml)) BODY[d.id] = perOf(j.html || j.bodyHtml) || 0; } d.per = BODY[d.id] || null; } catch (e) { d.per = null; } d.st = stOf(d.per, now); }));
        var span = function (d) { return d.per ? md(d.per.a) + '~' + md(d.per.b) : '안 적힘'; }, pick = function (s) { return L.filter(function (d) { return d.st === s; }).sort(mineF); }, tail = function (d) { return [d.st === 'over' ? Math.round((now - d.per.b) / DAY - 0.5) + '일 지남' : '', apv(d)].filter(Boolean).join(' · ') || '-'; };
        var ROW = [], num = function (x) { ROW.push(x); return ROW.length; }; LAST = { k: k, at: now, rows: ROW }; var tb = function (T) { return '| 번호 | 의뢰한 날 | 제품과 까닭 | 의뢰한 분 | 시험 기간 | 상태 |\n|---|---|---|---|---|---|\n' + T.map(function (d) { return '| ' + num(d) + ' | ' + md(d.t) + ' | ' + cl(d.title) + ' | ' + who(d) + ' | ' + span(d) + ' | ' + tail(d) + ' |'; }).join('\n'); };
        var run = pick('run').concat(pick('soon')), over = pick('over'), non = pick('none'), out = [], end = function (T) { return md(Math.max.apply(null, T.map(function (d) { return d.per.b; }))); };
        if (k === 'one') out.push('🔖 🧪 ' + (run.length ? '**지금 시험 중이고, 적힌 끝나는 날은 ' + end(run) + ' 입니다.**' : over.length ? '**적힌 시험 기간은 ' + end(over) + ' 에 끝났는데 완료 보고서가 아직 안 보입니다.**' : non.length ? '**시험 기간이 아직 안 적혔습니다.** 끝나는 날을 알 수 없습니다.' : '**완료 보고서가 올라왔습니다.**') + (non.length && (run.length || over.length) ? ' 시험 기간이 아직 안 적힌 의뢰도 ' + non.length + '건 있습니다.' : ''));
        else out.push('🔖 🧪 **' + (run.length ? '지금 시험 중인 것 ' + run.length + '건' : '적힌 시험 기간이 오늘을 지나는 것은 없습니다') + '** (최근 ' + P.days + '일 의뢰)');
        if (run.length) out.push(tb(run)); if (over.length) out.push('**시험 기간은 지났는데 완료 보고서가 안 보이는 것 ' + over.length + '건**\n' + tb(over)); if (non.length) out.push('**시험 기간이 안 적힌 것 ' + non.length + '건** (아직 시작 전이거나 시험이 필요 없다고 본 것일 수 있습니다)\n' + tb(non));
        var fin = (A ? A.filter(function (d) { return d.done; }) : B.req.filter(function (d) { return d.done && now - d.done.t < P.days * DAY; })); if (fin.length) out.push('**완료 보고서가 올라온 것**\n' + fin.map(function (d) { return '- ' + md(d.t) + ' ' + cl(d.title) + ' → ' + md(d.done.t) + ' 결과 보고' + (d.done.drafterName ? ' (' + d.done.drafterName + ' 님)' : ''); }).join('\n'));
        out.push('시험 기간은 제품보증팀이 의뢰서에 적은 것입니다. 기간이 지난 것은 시험이 길어졌는지, 보고서만 남았는지 문서로는 알 수 없습니다.' + (M ? '' : ' 저장된 메일을 다 읽지 못해 완료 보고서가 빠졌을 수 있습니다.')); return out.join('\n\n');
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var k = '', f = null; FORCE = null; try { var H = typeof _ganttQaHistory !== 'undefined' ? _ganttQaHistory : [], la = H.filter(function (m) { return m.role === 'ai'; }).slice(-1)[0]; if (LAST && Date.now() - LAST.at < 18e5 && la && /^\s*🔖 (🏭 \*\*(생산 예정|양산품)|🧪 |🧯 \*\*시험에서|📜 |🔧 \*\*|🔎 \*\*\d)/.test(String(la.text || ''))) f = followOf(q, LAST); } catch (e) { f = null; }
        if (f) { if (f.row != null) FORCE = f; return { direct: '_qaRelAns9', q: f.q || String(q) }; } try { k = kindOf(q); if (!k && /시험|신뢰성|인증|성적서|언제|설계\s*변경|eco/i.test(q) && root._qaNorm) { k = kindOf(root._qaNorm(q)); if (!/^(one|fix|cert|plan|eco)$/.test(k)) k = ''; } } catch (e) { k = ''; } if (k === 'plan') { PREV = o.apply(this, arguments); if (!PREV || !PREV.direct || PREV.direct === '_qaRelAns9') PREV = null; } if (k) return { direct: '_qaRelAns9', q: String(q) }; var r = o.apply(this, arguments); /* 한글 제품 이름은 앞 길이 영문으로 바꿔 준다 */ if (r && r.q && r.q !== q && !r.agent && /^(one|fix)$/.test(kindOf(r.q))) return { direct: '_qaRelAns9', q: r.q }; return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 🗓 주간 계획을 앱이 직접 날짜에 놓는다(2026-12-30) — 같은 재료를 AI 가 다시 쓰니 물을 때마다 빠지는 것이 달랐고, 있는 일정을 "없음" 이라 했다.
 *  재료는 js/109 `_qaMinAsk9`(wplan) 의 글 그대로. 줄마다 적힌 날짜를 읽어 놓기만 하고 뜻을 바꾸지 않는다. */
(function (root) {
    /** 재료 글 → {days, on: {날짜: [글]}, before, after, open, top} */
    var weekOf = function (t) {
        var dy = (/\[물은 주\]\s*([^\n]+)/.exec(t) || [])[1]; if (!dy) return null; var days = dy.split(/\s*,\s*/).map(function (x) { return x.trim(); }), key = days.map(function (x) { return x.split(' ')[0]; }), td = (/\[오늘\]\s*(\d+\/\d+)/.exec(t) || [])[1] || key[0], y0 = +td.split('/')[0], num = function (d) { var p = d.split('/'), m = +p[0]; if (m < y0 - 6) m += 12; return m * 100 + +p[1]; }, a = num(key[0]), b = num(key[key.length - 1]), on = {}, before = [], after = [], open = [], prep = '', D = '(\\d{1,2}\\/\\d{1,2})';
        key.forEach(function (k) { on[k] = []; });
        var put = function (d, s) { var n = num(d); if (on[d]) { if (on[d].indexOf(s) < 0) on[d].push(s); } else if (n < a) before.push({ n: n, s: d + ' ' + s }); else if (n > b && n < b + 110) after.push({ n: n, s: d + ' ' + s }); }, cut = function (s, n) { s = s.replace(/\*\*/g, '').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }, m;
        var ec = (t.split(/\n\[결재 중인 설계변경/)[1] || '').split(/\n\[/)[0].split('\n').filter(function (l) { return /^\|\s*\d+\s*\|/.test(l); }).map(function (l) { var c = l.split('|').map(function (x) { return x.trim(); }); return { no: c[2], ti: c[3], turn: c[6] }; });
        t.split(/\n\[이달 일정으로 적힌 것\]/)[0].split('\n').filter(function (l) { return /^- \[/.test(l); }).forEach(function (l) {
            if (/^- \[내 제품 생산 예정\]/.test(l)) {
                var no = (/\]\s*(\S+)/.exec(l) || [])[1], pr = new RegExp('생산 \\*\\*' + D).exec(l), pp = new RegExp('사전 조립·검토 ' + D).exec(l), first = (/(\d+대) 먼저/.exec(l) || [])[1]; if (!pr) return;
                if (pp) { put(pp[1], no + ' 사전 조립·검토 (예정)'); if (num(pp[1]) >= num(td) && (!prep || num(pp[1]) < num(prep))) prep = pp[1]; } put(pr[1], no + ' 생산 시작 (예정' + (first ? ', 먼저 ' + first : '') + ')'); if (!pp && num(pr[1]) >= num(td) && (!prep || num(pr[1]) < num(prep))) prep = pr[1];
                if ((m = new RegExp('(\\d+대) (?:잔량|이어서) ' + D).exec(l))) put(m[2], no + ' 나머지 ' + m[1] + ' 생산 (예정)'); return;
            }
            if (/^- \[고객에게 말한 출하일\]/.test(l) && (m = new RegExp('\\]\\s*(.+?) \\([^)]*\\) (\\S+대) \\*\\*' + D + ' 출하').exec(l))) return put(m[3], '출하 약속: ' + m[1] + ' ' + m[2] + (/⚠️/.test(l) ? ' — ⚠️ 우리 생산일보다 앞섭니다' : ''));
            if (/^- \[시스템에 직접\]/.test(l)) { if ((m = new RegExp('\\*\\*' + D + ' 까지\\*\\*').exec(l))) put(m[1], '까지: ' + cut(l.replace(/^- \[시스템에 직접\]\s*/, '').split(' · ')[0].replace(/의?\s*반납까지 \d+일 남\S*/, ' 반납'), 70) + (/연장 기안/.test(l) ? ' (계속 쓰시면 연장 기안)' : '')); return; }
            if (/^- \[자리 비우는 동료가 맡긴 일\]/.test(l)) { var w = (/\]\s*\S+\s+(\S+) 님/.exec(l) || [])[1] || '동료'; (l.split(/첨부에 적힌 일[^:]*:\s*/)[1] || '').replace(/\(앱\s*안내[\s\S]*$/, '').split(' · ').forEach(function (z) { var ea = /^(\d{1,2})월 초\s+(.+)$/.exec(z.trim()); if (ea) { var h2 = ea[2].split(' — '), ed = +ea[1] + '/1'; if (num(ed) <= b && num(ed) + 9 >= a) open.push({ n: 1.2, s: w + ' 님이 맡긴 일(' + ea[1] + '월 초): ' + cut((h2[1] || h2[0]).replace(/^\d+월 초\s*/, ''), 70) }); return; } var q = new RegExp('^' + D + '(?: 또는 ' + D + ')?\\s+(.+)$').exec(z.trim()); if (!q) return; var hd = q[3].split(' — '), tx = w + ' 님이 맡긴 일: ' + (q[2] ? q[1] + ' 또는 ' + q[2] + ' ' : '') + cut((hd[0].length < 9 && hd[1] ? hd[0] + ' ' + hd[1] : hd[0]).replace(/^\d+\.\d+\s*(or|또는)\s*\d+\.\d+일?\s*/, ''), 60); put(q[1], tx); if (q[2] && on[q[2]]) put(q[2], tx); }); return; }
            if (/^- \[📌 기한 요청\]/.test(l)) { if ((m = new RegExp('기한 ' + D).exec(l))) put(m[1], '까지: ' + cut(l.replace(/^- \[📌 기한 요청\]\s*/, '').split(' · ')[0], 90)); return; }
            if (/^- \[✉️ 답장/.test(l)) {
                var who = (/부탁한 분 (\S+)/.exec(l) || [])[1] || '', sj = cut(l.replace(/^- \[[^\]]*\]\s*/, '').replace(/^(Fwd|FW|RE|Re)\s*:\s*/, '').split(' — ')[0], 60), away = new RegExp('✈️[^·]*?' + D + '~' + D).exec(l); if ((m = new RegExp('회사 마감 ' + D).exec(l))) return put(m[1], '까지: ' + who + ' 님이 부탁한 ' + sj + (/전표/.test(l.replace(sj, '')) && !/전표/.test(sj) ? ' — 전표처리' : ''));
                if (away && num(away[1]) >= num(td) && num(away[1]) <= b) return before.push({ n: num(away[1]), s: away[1] + ' 전에 ' + who + ' 님께 답: ' + sj + ' (그날부터 자리 비움)' }); if ((m = new RegExp(D + ' (조립|생산)').exec(l)) && num(m[1]) <= b + 110) open.push({ n: 2, s: who + ' 님께 답: ' + sj + ' (' + m[1] + ' ' + m[2] + ' 앞)' }); return;
            }
            if (/^- \[🔏 고객 승인 확인\]/.test(l)) return open.push({ n: 1, s: '고객 승인 확인: ' + cut(l.replace(/^- \[[^\]]*\]\s*/, '').split(' — ')[0], 60) + ((m = /여쭤볼 분 (\S+)/.exec(l)) ? ' (' + m[1] + ' 님)' : '') });
            if (/^- \[⏰ 회신 요청[^\]]*\]/.test(l) && (m = /답을 기다리는 분 ([^·]+)/.exec(l))) { var bf = new RegExp('^- \\[⏰ 회신 요청 · ' + D + ' ([^\\]]*?)\\s*앞둔').exec(l), tx = m[1].trim() + ' 님 답 확인: ' + cut(l.replace(/^- \[[^\]]*\]\s*/, '').split(' · ')[0], 70); if (bf && num(bf[1]) >= a && num(bf[1]) <= b) before.push({ n: num(bf[1]) - 0.5, s: bf[1] + ' ' + bf[2] + ' 전에 ' + tx }); else open.push({ n: (bf ? 1.5 : 3) + open.length / 100, s: tx }); }
        });
        var by = function (x, y) { return x.n - y.n; }; return { past: function (k) { return num(k) < num(td); }, days: days, key: key, on: on, before: before.sort(by), after: after.sort(by), open: open.sort(by), eco: ec, prep: prep };
    };
    /** 그룹웨어 일정에서 회의만 그 날 맨 앞에 — 사사로운 일정은 싣지 않는다 */
    var weekEv = function (W, E) {
        if (!E) { W.noEv = true; return W; } E.slice().sort(function (a, b) { return String(b.start).localeCompare(String(a.start)); }).forEach(function (e) {
            var m = /^\d{4}-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(String(e.start || '')), ti = String(e.title || '').trim(), k = m && +m[1] + '/' + +m[2]; if (!m || !W.on[k] || !/회의|미팅|meeting|리뷰|review|교육|세미나|워크샵/i.test(ti) || /면담|평가|병원|여행/.test(ti)) return;
            var x = (e.allDay || !m[3] ? '' : m[3] + ' ') + ti.slice(0, 60) + (/company/.test(e.type || '') ? ' (전사 일정)' : ''); if (W.on[k].indexOf(x) < 0) W.on[k].unshift(x);
        }); return W;
    };
    /** "이번·다음 주", "1월 2주차" + 날짜 순서로 달라는 말 → "1월 2째 주 할 일". 모르면 '' */
    /** "1월 첫 주 계획 세워줘" — 날짜별이라는 말이 없어도 때와 계획 말만 있으면 같은 답으로. 다른 낱말(제품·휴가·메일…)이 하나라도 남으면 받지 않는다 */
    var plain = function (s) {
        var z = s.replace(/[?!.~,]/g, ' ').trim(), w = '', m; if (!/계획|할\s*(일|거|것)|뭐\s*부터/.test(z) || !/세워|세우|짜\s*(줘|봐|자)|잡아|만들|정리|알려|뭐\s*부터/.test(z)) return '';
        var cut = function (re) { m = re.exec(z); if (!m) return false; z = z.replace(m[0], ' '); return true; };
        if (cut(/(\d{1,2})\s*월\s*(첫|둘|셋|넷|[1-5])\s*(?:번)?\s*(?:째)?\s*(?:주차|주)(?![가-힣]*\s*(?:연속|동안))/)) w = +m[1] + '월 ' + (({ '첫': 1, '둘': 2, '셋': 3, '넷': 4 })[m[2]] || m[2]) + '째 주 할 일'; else if (cut(/(?:새해|신년|내년)\s*(?:의\s*)?첫\s*(?:째)?\s*주/)) w = '1월 1째 주 할 일'; else if (cut(/(\d{1,2})\s*\/\s*(\d{1,2})\s*(?:일)?\s*(?:이\s*있는\s*)?주(?!문)/)) w = 'd' + m[1] + '/' + m[2]; else if (cut(/다음\s*주|차\s*주/)) w = '다음'; else if (cut(/이번\s*주|금\s*주/)) w = '이번'; else if (cut(/첫\s*(?:째)?\s*주/)) w = '첫'; else if (cut(/주간/)) w = '주간'; if (!w) return '';
        z = z.replace(/업무|일정|계획(서)?|할\s*(일|거|것)들?|해야|뭐\s*부터|할\s*지|하면|순서|세워|세우|짜\s*(줘|봐|자)|잡아|만들어?|정리|알려|좀|나의|내|한번|해\s*줘|해\s*봐|줘|봐|주세요|부탁해?|간단히|간단하게|자세히/g, ' ').replace(/(^|\s)(에|에는|의|을|를|은|는|로|고|자|해|할|도)(?=\s|$)/g, ' ').replace(/\s+/g, ''); return z ? '' : w;
    };
    var weekAsk = function (q) {
        var s = String(q || '').trim(), n = /(\d{1,2})\s*월\s*(첫|둘|셋|넷|[1-5])\s*(?:번)?\s*(?:째)?\s*(?:주차|주)(?![가-힣]*\s*(?:연속|동안))/.exec(s); if (s.length > 40 || !(n || /(이번|금|다음|차)\s*주(?!말)/.test(s)) || !/날짜\s*(별|순)|요일\s*(별|순)|하루\s*씩/.test(s) || !/할\s*(일|꺼|거)|해야|계획|일정|업무|스케줄|스케쥴/.test(s) || /메일|팀|고객|보고|생산\s*일정|초안|회의|출하|프로젝트/.test(s)) return plain(s);
        return n ? +n[1] + '월 ' + (({ '첫': 1, '둘': 2, '셋': 3, '넷': 4 })[n[2]] || n[2]) + '째 주 할 일' : /다음|차\s*주/.test(s) ? '다음' : '이번';
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.weekOf = weekOf; module.exports.weekEv = weekEv; module.exports.weekAsk = weekAsk; return; }
    var ASK = null; root._qaWeekAns9 = async function () {
        var t = '', wd = root._qaWeekDays9(ASK || '', new Date()), iso = function (x) { var d = new Date(x); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }, EV = fetch('http://127.0.0.1:5000/gw/events?from=' + iso(wd[0]) + '&to=' + iso(wd[4])).then(function (r) { return r.json(); }).then(function (j) { return j && j.ok ? j.events : null; }).catch(function () { return null; }); root._qaMa9 = { k: 'wplan', q: ASK || '' }; try { t = String(await root._qaMinAsk9(ASK || '') || ''); } catch (e) { t = ''; } try { /* 재료 글은 긴 줄을 자른다 — 맡긴 일은 원래 줄로 */ var cv = ((await root._pmAgent.todo()).items || []).filter(function (x) { return x.kind === 'cover'; }).map(function (x) { return x.line; }); if (cv.length) t = t.split('\n').filter(function (l) { return !/^- \[자리 비우는 동료가 맡긴 일\]/.test(l); }).join('\n').replace(/\n\[이달 일정으로 적힌 것\]|$/, function (z) { return '\n' + cv.join('\n') + z; }); } catch (e) { /* 잘린 줄로 */ } var W = weekOf(t), hol = {}; if (W) { var ys = function (k) { var p = k.split('/'), n = new Date(), y = n.getFullYear() + (+p[0] < n.getMonth() - 5 ? 1 : 0); return y + '-' + ('0' + p[0]).slice(-2) + '-' + ('0' + p[1]).slice(-2); }; W.key.forEach(function (k) { try { hol[k] = !!(root.isHoliday && root.isHoliday(ys(k))); } catch (e) { hol[k] = false; } }); weekEv(W, await Promise.race([EV, new Promise(function (r) { setTimeout(function () { r(null); }, 3000); })])); } if (!W) return '🔖 🗓 일정 자료를 읽지 못했습니다. 잠시 뒤 다시 물어 주세요.';
        var li = function (L, n) { return L.slice(0, n).map(function (x) { return '- ' + (x.s || x); }).join('\n') + (L.length > n ? '\n- 그 밖에 ' + (L.length - n) + '건' : ''); }, any = W.key.some(function (k) { return W.on[k].length; }), ec = W.prep && W.eco.length;
        return '🔖 🗓 **' + W.key[0] + '~' + W.key[W.key.length - 1] + ' 할 일' + (ec ? ' — 가장 급한 것은 설계변경 ' + W.eco.length + '건의 결재입니다**\n\n' + W.prep + ' 조립·생산 전에 끝나야 합니다.\n' + W.eco.slice(0, 6).map(function (e) { return '- ' + e.no + ' ' + e.ti.replace(/^GAME[_>\s]*/, '') + ' — ' + (e.turn ? e.turn + ' 님 차례' : '차례를 읽지 못함'); }).join('\n') : any ? '**' : ' — 날짜가 정해진 일은 찾지 못했습니다**') +
            (W.before.length ? '\n\n**그 주 전에**\n' + li(W.before, 5) : '') + '\n\n' + W.days.map(function (d, i) { if (W.past(W.key[i])) return ''; return '**' + d + '**\n' + (W.on[W.key[i]].length ? li(W.on[W.key[i]], 8) : hol[W.key[i]] ? '- 휴일' : '- 정해진 일 없음'); }).filter(Boolean).join('\n\n') + (W.open.length ? '\n\n**날짜는 없지만 그 주에 볼 것**\n' + li(W.open, 5) : '') + (W.after.length ? '\n\n**그 다음에 오는 것**\n' + li(W.after, 8) : '') + '\n\n메일과 결재에 적힌 날짜를 그대로 놓은 것입니다. 생산일은 예정이라 바뀔 수 있습니다.' + (W.noEv ? ' 그룹웨어 일정은 이번에 읽지 못해 회의가 빠졌을 수 있습니다.' : '');
    };
    /** "다음 주 할 일 날짜별로" → "1월 1째 주" 처럼 js/109 가 아는 말로 */
    var weekSay = function (q) {
        var s = weekAsk(q); if (!s || !root._qaWeekDays9) return ''; if (/월/.test(s)) return s; var n = new Date(), dd = /^d(\d+)\/(\d+)$/.exec(s), nx = s === '다음' || s === '주간' && (n.getDay() > 2 || !n.getDay()), b = dd ? new Date(n.getFullYear() + (+dd[1] < n.getMonth() - 5 ? 1 : 0), dd[1] - 1, +dd[2]) : n; if (s === '첫') { for (var c = 0; c < 2; c++) { var f1 = new Date(n.getFullYear(), n.getMonth() + c, 1).getMonth() + 1 + '월 1째 주 할 일'; if (root._qaWeekDays9(f1, n)[4] + 864e5 > +n) return f1; } return ''; } var m = new Date(b.getFullYear(), b.getMonth(), b.getDate() - (b.getDay() + 6) % 7 + (nx ? 7 : 0));
        for (var a = 0; a < 2; a++) for (var i = 1; i < 6; i++) { var mo = new Date(m.getFullYear(), m.getMonth() + a, 1).getMonth() + 1, t = mo + '월 ' + i + '째 주 할 일'; if (Math.abs(root._qaWeekDays9(t, n)[0] - m) < 36e5) return t; } return '';
    };
    /* "계획 세워줘" 는 판단 질문으로 분류되어 앱의 답을 건너뛰었다 — 앱이 답을 가진 물음은 뺀다 */
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { try { if (weekSay(q)) return false; } catch (e) { /* 그대로 */ } return sy.apply(this, arguments); };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var ws = ''; try { ws = weekSay(q); } catch (e) { ws = ''; } if (ws) { ASK = ws; return { direct: '_qaWeekAns9', q: String(q) }; } var r = o.apply(this, arguments); if (r && r.agent && /재료의 \[물은 주\] 다섯 날/.test(String(r.q || ''))) { ASK = String((root._qaMa9 || {}).q || q); return { direct: '_qaWeekAns9', q: String(q) }; } return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** ☎️ "○○ 님이랑 통화하는데 걸린 거 뭐야" · "○○ 님한테 물어볼 거"(2026-12-30) — AI 가 스스로 찾으니 답할 부탁이 빠지고, 내가 받을 것과 줄 것이 뒤집혔다.
 *  방향은 앱이 정한다: 할 일 목록(부탁한 분 / 답을 기다리는 분) · 그분이 올렸거나 그분 차례인 결재 · 주고받은 최근 글. */
(function (root) {
    /** 한 분의 이름과 통화·만남·물어볼 말이 함께 있을 때만 이름을 돌려준다 */
    var callAsk = function (q) {
        var s = String(q || '').trim(), N = []; if (s.length > 50 || /메일\s*(써|작성|보내)|초안|언제\s*(통화|전화|만나)|예약|약속|번호|일정\s*잡/.test(s)) return ''; s.replace(/([가-힣]{2,4}?)\s*(?:책임|매니저|팀장|파트장|선임|수석|부장|과장)?\s*님/g, function (z, n) { if (!/^(고객|팀장|책임|담당|선생|사장|매니저|부장|대표)$/.test(n) && N.indexOf(n) < 0) N.push(n); return z; }); if (!N.length) { var vn = /(?:^|\s)((?:[가-힣]{1,3}\s){2,3}[가-힣]{1,3})\s*님/.exec(s), en = /(?:^|\s)([A-Za-z][a-z]{1,}\s+[A-Z][A-Za-z]{1,})\s*(?:님|씨|이랑|랑|하고|한테|께|에게|과|와)/.exec(s); if (vn && vn[1].split(' ').some(function (w) { return w.length === 1; }) && !/우리|저희|이번|다음/.test(vn[1])) N.push(vn[1]); else if (en) { N.push(en[1]); s = s.replace(en[1], en[1] + '님').replace('님님', '님').replace('님 님', '님'); } } if (N.length !== 1) return '';
        return /통화|전화|콜\s|만나|미팅|얘기하|이야기하/.test(s) && /뭐|걸린|알아야|챙길|할\s*말|못\s*준|물어/.test(s) || /님\s*(한테|께|에게)\s*(뭐\s*)?(물어\s*볼|여쭤\s*볼|여쭐|확인할)\s*(거|것|게|일|내용)?/.test(s) ? N[0] : '';
    };
    /** 두 분 가운데 고른 말 → 자리(0부터), 아니면 -1. says = 그때 보여 준 소속 */
    var pickTwin = function (q, says) { var s = String(q || '').trim(), m = /^([1-9])\s*번?\s*(이요|요|이에요|님|분)?[.!]?$/.exec(s) || /^(첫|두|세)\s*번째\s*(분|사람)?(이요|요)?$/.exec(s); if (m) { var i = ({ '첫': 1, '두': 2, '세': 3 })[m[1]] || +m[1]; return i <= says.length ? i - 1 : -1; } if (s.length > 16) return -1; var H = says.map(function (z, i) { return z.split(/\s+/).some(function (w) { return w.length > 1 && s.replace(/\s/g, '').indexOf(w) >= 0; }) ? i : -1; }).filter(function (i) { return i >= 0; }); return H.length === 1 ? H[0] : -1; };
    /** 할 일 줄을 방향으로 가른다 */
    var sides = function (L, n) {
        var o = { give: [], get: [], etc: [] }; L.forEach(function (x) { var l = String(x.line || ''); if (l.indexOf(n) < 0) return; if (x.kind === 'mate') { o.etc.push(l); return; } if (new RegExp('부탁한 분 ' + n).test(l) || x.kind === 'boss' && new RegExp('^[^:]*' + n + '[^:]*:').test(l)) o.give.push(l); else if (x.kind === 'nudge' || new RegExp('(기다리는 분|여쭤볼 분)[^·]*' + n).test(l)) o.get.push(l); else o.etc.push(l); }); return o;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.callAsk = callAsk; module.exports.pickTwin = pickTwin; module.exports.sides = sides; return; }
    var lim = function (p, ms) { return Promise.race([Promise.resolve(p).catch(function () { return null; }), new Promise(function (r) { setTimeout(function () { r(null); }, ms); })]); }, DAY = 864e5, md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); }, cl = function (s, n) { s = String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
    var TWIN = null; root._qaCallAsk9 = callAsk; var THK = function (x) { x = String(x || ''); var p; do { p = x; x = x.replace(/^\s*(re|fw|fwd|답장|전달|회신|回复)\s*[:：]\s*/i, ''); } while (p !== x); return x.replace(/[\s>]+/g, '').toLowerCase().slice(0, 40); };
    /** 같은 이름의 사내 분이 둘이면 [{ad, say}] — 주소가 다르면 다른 분이다 */
    var twins = function (M, n) { var A = {}; M.forEach(function (m) { if (m.f.replace(/\s/g, '').toLowerCase().indexOf(n.replace(/\s/g, '').toLowerCase()) < 0) return; var a = (/<?([\w.\-]+)@kortek\./i.exec(m.f) || [])[1]; if (a && !/jira/i.test(a)) (A[a.toLowerCase()] = A[a.toLowerCase()] || []).push(m); }); return A; };
    root._qaPersonMat9 = async function (q) {
        var n = callAsk(q); if (!n) return ''; var from = Date.now() - 45 * DAY, nk = n.replace(/\s/g, '').toLowerCase(), isN = function (x) { return String(x).replace(/\s/g, '').toLowerCase().indexOf(nk) >= 0; }, meId = String((root._qaMailId9 && root._qaMailId9(root._appUserKey || root._nasAccount || '')) || '').toLowerCase(), R = await Promise.all([lim(root._pmAgent && root._pmAgent.todo ? root._pmAgent.todo({ max: 60 }) : null, 25000), lim(root._qaEcoOf9 ? root._qaEcoOf9(n) : null, 15000), lim(root._qaAllSourcesFor('모든 프로젝트'), 15000), lim(root._qaBoxLater9 ? root._qaBoxLater9(Date.now() - 21 * DAY) : null, 8000), lim(root._qaEcoTitles9 ? root._qaEcoTitles9() : null, 15000)]), ok0 = !!(R[0] && R[0].ok !== false), none = ok0 ? '- 없음' : '- 읽지 못함(없다는 뜻이 아니다)', T = sides(((R[0] && R[0].items) || []).map(function (x) { if (!x.ecos) return x; var E = x.ecos.filter(function (e) { return e.who === n || (e.turn || []).indexOf(n) >= 0; }); return E.length ? { kind: x.kind, line: '- [📋 결재 중인 설계변경] ' + E.map(function (e) { return e.no + ' ' + cl(e.title, 60) + ' · 올린 분 ' + e.who + ' · 지금 차례 ' + (e.turn || []).join(', '); }).join(' / ') + ' · 여쭤볼 분 ' + n + (/생산 (\d+\/\d+)/.test(x.line) ? ' · 생산 ' + RegExp.$1 + ' 전에 끝나야 함' : '') } : { kind: '', line: '' }; }), n), M = [], had = {};
        var bad = PRIV_SJ, put = function (t, f, to, sj, x) { if (!(t >= from) || bad.test(sj) || /jira/i.test(f) || root.QA_PRIVATE_SENDER && root.QA_PRIVATE_SENDER.test(f)) return; var k = Math.round(t / 6e4) + cl(sj, 200).replace(/\W/g, '').slice(-20); if (had[k]) return; had[k] = 1; M.push({ t: t, f: String(f), to: String(to), sj: sj, x: x, k: THK(sj) }); }, own = function (b) { try { return root._qaMailOwn ? root._qaMailOwn(b) || b : b; } catch (e) { return b; } };
        var each = function (m) { if (m && !m.approval && m.date) put(+new Date(String(m.date).replace(' ', 'T')), m.sender || '', (m.to || '') + ' ' + (m.cc || ''), m.subject || '', own(String(m.body2000 || ''))); }; ((R[2] && R[2].srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { each(r && r._mailRaw); }); }); try { var C = root.TaskInbox.load(); (Array.isArray(C) ? C : C.items || []).forEach(function (c) { each(c && c.mailRaw); }); } catch (e) { /* 보관함 없이 */ }
        (R[3] || []).forEach(function (y) { if (!/DOCTYPE/.test(y.c || '')) put(y.t, y.f || y.w || '', y.to || '', y.sj || '', y.c || ''); }); M.sort(function (a, b) { return b.t - a.t; }); var tw = twins(M, n), tk = Object.keys(tw); if (tk.length > 1) {
            var bk = []; try { bk = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; bk = Array.isArray(bk) ? bk : bk.rows || []; } catch (e) { bk = []; } var dp = function (a) { var r = bk.filter(function (x) { return JSON.stringify(x).toLowerCase().indexOf(a + '@') >= 0; })[0] || {}; return [r.dept, r.position || r.title || r.rank].filter(Boolean).join(' '); }, hit = tk.filter(function (a) { var z = dp(a), w = (/(개발\s*\d팀|영업\s*\d?팀|구매|품질|생산|기구|회로)/.exec(q) || [])[1]; return /팀장/.test(q) && /팀장/.test(z) || w && z.replace(/\s/g, '').indexOf(w.replace(/\s/g, '')) >= 0; });
            if (TWIN && TWIN.pick && tk.indexOf(TWIN.pick) >= 0) hit = [TWIN.pick]; if (hit.length !== 1) TWIN = { at: Date.now(), q: String(q), ads: tk, says: tk.map(function (a) { return dp(a); }) }; else TWIN = null;
            if (hit.length !== 1) return '[같은 이름의 분이 ' + tk.length + '명] ' + n + '\n' + tk.map(function (a) { var m = tw[a][0]; return '- ' + (dp(a) || m.f.replace(/<.*/, '').trim()) + ' (메일 ' + a + ') · 최근 글 ' + md(m.t) + ' "' + cl(m.sj, 60) + '"'; }).join('\n') + '\n[지시] 다른 것은 적지 말고, 어느 분인지만 위 두 줄로 되물어라'; M = M.filter(function (m) { return m.f.toLowerCase().indexOf(hit[0] + '@') >= 0 || !isN(m.f) && m.to.toLowerCase().indexOf(hit[0] + '@') >= 0; });
        }
        var A = M.filter(function (m) { return isN(m.f); }), B = M.filter(function (m) { return !isN(m.f) && isN(m.to); }), li = function (L, k) { return L.slice(0, k).join('\n') || '- 없음'; }, ME = root.getActiveUserName ? root.getActiveUserName() : '', rel = function (m) { var z = (m.to + ' ' + m.f).toLowerCase(); return meId && z.indexOf(meId + '@') >= 0 || ME && z.indexOf(ME) >= 0 ? '' : ' 〔받는 사람·참조에 내가 없음 — 내 일이 아니다〕'; }, aft = function (m) { var y = M.filter(function (o) { return o.t > m.t + 6e4 && o.k === m.k && o !== m; })[0]; return y && !(isN(y.f) && isN(m.f)) ? ' 〔그 뒤 ' + md(y.t) + ' ' + cl(y.f, 20) + ': ' + cl(y.x, 160) + '〕' : ''; }, seenT = {}, top = function (L) { return L.filter(function (m) { var c = seenT[m.k + isN(m.f)] = (seenT[m.k + isN(m.f)] || 0) + 1; return c <= 2; }); };
        return '[그분] ' + n + ' 님\n[내가 그분께 드려야 하는 것 — 그분이 나에게 부탁했거나 맡겼고, 내 답이나 끝났다는 글을 못 찾은 것]\n' + (li(T.give, 8) === '- 없음' ? none : li(T.give, 8)) + '\n[그분께 받아야 하는 것 — 내가 그분께 부탁했고 그분의 답을 기다리는 것]\n' + (li(T.get, 8) === '- 없음' ? none : li(T.get, 8)) + '\n[그분이 나오는 다른 할 일 — 내 일이 아닌 것이 섞여 있다]\n' + li(T.etc, 5) + '\n[그분이 올렸거나 그분 차례인 설계변경]\n' + (R[1] ? li(R[1], 8) : '- 읽지 못함') + (R[4] && R[4].length ? '\n[최근 결재가 끝난 설계변경 — 글에 나온 일이 여기 있으면 이미 끝난 것이다]\n' + li(R[4], 20) : '') + '\n[그분이 쓴 최근 글 — 새 것부터. 같은 일이면 가장 위의 글이 지금 상태다]\n' + li(top(A).slice(0, 14).map(function (m) { return '- ' + md(m.t) + ' "' + cl(m.sj, 80) + '" → ' + cl(m.to, 50) + ': ' + cl(m.x, 420) + aft(m) + rel(m); }), 14) + '\n[다른 분이 그분께 보낸 최근 글]\n' + li(top(B).slice(0, 10).map(function (m) { return '- ' + md(m.t) + ' ' + cl(m.f, 24) + ' "' + cl(m.sj, 70) + '": ' + cl(m.x, 260) + aft(m) + rel(m); }), 10) + (R[0] ? '' : '\n[알림] 할 일 목록을 이번에 읽지 못했다. 드릴 것이나 받을 것이 "없다" 고 쓰지 말고, 첫 줄 바로 아래에 "할 일 목록을 다 읽지 못했으니 잠시 뒤 다시 물어 주세요" 라고 적은 뒤 아래 글에서 확인되는 것만 적어라');
    };
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { try { if (callAsk(q)) return false; } catch (e) { /* 그대로 */ } return sy.apply(this, arguments); };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var n = ''; if (TWIN && !TWIN.pick && Date.now() - TWIN.at < 6e5) { var pi = pickTwin(q, TWIN.says); if (pi >= 0) { TWIN.pick = TWIN.ads[pi]; q = TWIN.q; } } try { n = callAsk(q); } catch (e) { n = ''; } if (n) return { agent: 1, q: String(q) + ' — ' + n + ' 님과 이야기하기 직전이다. 아래 재료만 보고 조회 없이 바로 답하라. 첫 줄은 가장 먼저 꺼낼 말 하나. 그다음 **드릴 것**(그분이 나에게 부탁했거나 맡긴 것)과 **받을 것·여쭐 것**(내가 그분께 부탁했거나 기다리는 것)으로 나눠 가까운 날짜부터 합쳐서 일곱 가지까지, 한 가지에 한두 줄로 날짜와 함께 적어라. 재료에 적힌 방향을 뒤집지 마라. 한쪽이 비었으면 없다고 한 줄. 같은 일은 가장 새 글을 지금 상태로 적고, 결재 완료인 것을 남은 일로 적지 마라. 〔내 일이 아니다〕 가 붙은 것은 드릴 것·받을 것에 넣지 말고 마지막 **참고** 에 누구와 누구 사이의 일인지 적어 두 줄까지만. 〔그 뒤 …〕 에 답이 왔거나 최근 끝난 설계변경에 있는 일은 끝난 것이니 빼라. 재료에 없는 것은 짐작하지 마라. 되묻는 말로 끝내지 마라.\n⟦바로답:_qaPersonMat9⟧' }; var r = o.apply(this, arguments); if (r && r.direct === '_qaAgenda' && /들어가|직전|가기\s*전|가는데|앞두|전에/.test(q) && /알아야|챙길|뭐\s*(봐|챙)|준비/.test(q) && root._qaMeetMat9) return { agent: 1, q: String(r.q || q) + ' — 곧 이 제품 회의에 들어간다. 아래 재료만 보고 조회 없이 바로 답하라. 첫 줄은 회의에서 가장 먼저 정하거나 확인할 것 하나. 그다음 **정할 것·물을 것** 넷까지, **지금 상태**(다음 생산일, 결재, 안 닫힌 시험 문제) 네 줄까지, **받을 수 있는 질문** 셋까지와 그 답의 근거. 전체 18줄 안, 줄마다 날짜와 누구를 적어라. 결재 완료인 설계변경을 올릴 예정이나 남은 일로 적지 마라. 문제가 최근 글에서 풀렸으면 풀렸다고 적어라. 생산일은 예정이라고 적어라. 재료에 없는 것은 짐작하지 말고, 되묻는 말로 끝내지 마라.\n⟦바로답:_qaMeetMat9⟧' }; return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);
