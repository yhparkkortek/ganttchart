// 📑 명단 메일에서 내 몫 찾기 (2026-12-28, PM 에이전트 2단계 — docs/pm-agent-direction.md)
//   승인원 미등록 자재 알림·원가 업데이트처럼 표 안에 담당자 이름이 적혀 오는 메일은 할 일이 글자 그대로 적혀 있다.
//   ① 표에서 내 이름 줄을 뽑고 ② 같은 명단이 거듭 오면 가장 최근 것만 ③ 그 뒤 올라간 결재 제목의 코드·내 답장과 맞춰 이미 한 것을 뺀다.
//   짐작하지 않는다 — 이름이 칸에 적힌 줄만. AI 0회, 읽기만.
//   (문서를 낸 순서로 다음 문서를 맞히는 방식은 재 보니 찍는 것과 같아 만들지 않았다: 맞은 비율 27~39%, 바탕 34~38%)
var PRIV_SJ = typeof window !== 'undefined' && window.PRIV_SJ || /(?!)/;   // 데이터는 js/04a 한 곳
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
        try { (root._qaCards ? root._qaCards() : root.TaskInbox.load()).forEach(function (x) { put(x.mailRaw); }); } catch (e) { /* 보관함 없이 */ }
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
    /** 표에서 제출은 ● 인데 바로 옆 승인 칸이 빈 것 → {묶음: [제품]}, 합계 줄 → [글]. 날짜가 없어 아직 안 끝난 칸에서 빠졌다 */
    var subOnly9 = function (rows) {
        var o = { g: {}, sum: [] }; if (rows.length < 3) return o; var H = rows[0].map(function (c, i) { for (var k = i; k >= 0; k--) if (sp(rows[0][k])) return sp(rows[0][k]); return ''; }), h2 = rows[1].map(sp), last = '';
        rows.slice(2).forEach(function (r) { if (sp(r[0])) last = sp(r[0]); if (/^(completed|open|total)$/i.test(last)) { var c = r.slice(1).map(sp).filter(Boolean); if (c.length) o.sum.push(last + ' ' + c.join(' / ')); return; } for (var i = 0; i + 1 < r.length; i++) if (/submit|제출/i.test(h2[i]) && /approv|승인/i.test(h2[i + 1]) && /^●$/.test(sp(r[i])) && !sp(r[i + 1])) (o.g[H[i]] = o.g[H[i]] || []).push(sp(r[2] || r[1] || last)); }); return o;
    };
    /** 제품 이름 → 우리 프로젝트. L = [{f, k(찾을 글), pm}] — 이름의 낱말이 가장 많이 맞고 하나뿐일 때만 */
    var match = function (n, L) {
        var W = (n.toLowerCase().match(/[a-z]+\d*[a-z]*|\d+(?:\.\d+)?/g) || []).filter(function (w, i, a) { return a.indexOf(w) === i; }); if (!W.length) return null;
        /* 앞 낱말이 제품 이름이다 — 뒤의 흔한 말만 겹친 다른 제품으로 이었다. 끝 글자 하나는 다를 수 있다(K9T ↔ K9) */ var head = W.filter(function (w) { return /^[a-z]/.test(w); })[0] || '', alt = /\d[a-z]$/.test(head) ? head.slice(0, -1) : '';
        var sc = L.map(function (p) { var k0 = p.k.toLowerCase(), k1 = k0.replace(/(^|[^\d.])0+(\d+\.\d)/g, '$1$2'), k = ' ' + [k0, k1, k1.replace(/(\d+)\.0(?!\d)/g, '$1'), k1.replace(/([a-z])(\d)/g, '$1 $2')].join(' ') + ' ', has = function (w) { return new RegExp('(^|[^a-z0-9.])' + w.replace('.', '\\.') + '($|[^a-z0-9.])').test(k.replace(/_/g, ' ')); }; if (head && !has(head) && !(alt && has(alt))) return 0; return W.reduce(function (s, w) { return s + (has(w) || w === head ? (/^\d/.test(w) ? 1 : 1.2) : 0); }, 0); }), mx = Math.max.apply(null, sc.concat(0));
        var H = L.filter(function (p, i) { return sc[i] === mx; }); return mx >= 2 && H.length === 1 ? H[0] : null;
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.prep = { find: find, parse: parse, pickSlides: pickSlides, sched: sched, openCells: openCells, subOnly9: subOnly9, match: match };

    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    var ts = function (s) { return Date.parse(String(s || '').replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d)/, '$1T$2')) || 0; };
    var mails = function () { var L = []; try { L = (root.TaskInbox && (root._qaCards ? root._qaCards() : root.TaskInbox.load())) || []; } catch (e) { L = []; } L = Array.isArray(L) ? L : L.items || []; var R = L.map(function (c) { return c && c.mailRaw; }).concat((root.globalData || []).map(function (r) { return r && r._mailRaw; })), S = {}; return R.filter(function (m) { return m && m.subject && !m.approval; }).map(function (m) { return { t: ts(m.date), sj: String(m.subject), se: String(m.sender || ''), raw: m }; }).filter(function (m) { var k = m.t + m.se; if (S[k]) return false; S[k] = 1; return true; }); };
    /** "그 자료 팀원들한테 뭐 물어봐야 돼" → 묻는 말을 뗀 나머지. 묻는 말이 아니면 '' */
    var askQ9 = function (q) {
        var s = String(q || '').trim(); if (s.length > 40 || !/물어|여쭤|여쭐/.test(s) || !/자료|준비/.test(s) || !/누구|팀원|팀|사람|뭐|무엇/.test(s)) return '';
        var z = s.replace(/(팀원|팀|사람|담당자|다른\s*분)(들)?(한테|에게|께)?|누구(누구)?(한테|에게|께)?|(뭐|무엇|뭘)(를|을)?|(물어|여쭤|여쭐)\S*|돼|되지|되나|해야|하지|거|것|좀|[?？.!]/g, ' ').replace(/\s+/g, ' ').trim(); return words(z).length ? z + ' 준비' : '';
    };
    /** "그 자료에 이슈로 뭐 적으면 좋을까" → 자료를 가리키는 말만. 아니면 '' */
    var issAsk9 = function (q) {
        var s = String(q || '').trim(); if (s.length > 40 || !/이슈|안건|논의/.test(s) || !/뭐|무엇|뭘|추천|골라|적|넣|올릴|꺼낼/.test(s) || /카드|JIRA|지라|메일|회의록|몇\s*건/i.test(s)) return '';
        var z = s.replace(/(주요\s*)?(이슈|안건|논의)\S*[\s\S]*$/, ' ').replace(/(에|에는|의|용|때)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim(); return words(z).length ? z + ' 준비' : '';
    };
    /** 이슈 알림 메일에서 지금 닫혀 있는 것 — 번호마다 마지막 알림이 닫은 것일 때만. L = [{t, sj, b}] */
    var closedJ9 = function (L) {
        var K = {}; (L || []).forEach(function (m) { var b = String(m.b || ''), k = (/\(([A-Z][A-Z0-9]+-\d+)\)/.exec(m.sj) || /님이\s+([A-Z][A-Z0-9]+-\d+)/.exec(b) || [])[1]; if (!k || !/님이\s+[A-Z][A-Z0-9]+-\d+/.test(b)) return; var c = /닫았습니다/.test(b), o = /다시\s*열었|재오픈/.test(b.split('닫았습니다')[0]); if (!c && !o) return; if (!K[k] || m.t >= K[k].t) K[k] = { k: k, t: m.t, c: c && !o, n: String(m.sj).replace(/^.*?\([A-Z][A-Z0-9]+-\d+\)\s*/, '').slice(0, 60) }; });
        return Object.keys(K).map(function (k) { return K[k]; }).filter(function (x) { return x.c; }).sort(function (a, b) { return b.t - a.t; });
    };
    /** 재료 — 고객 회의록에서 내 제품 구역, 약속과 생산이 어긋난 것, 메일에 적힌 문제 */
    root._qaPrepIss9 = async function () {
        var lim = function (f, ms) { return Promise.race([Promise.resolve().then(f).catch(function () { return ''; }), new Promise(function (z) { setTimeout(function () { z(''); }, ms); })]); };
        root._qaMa9 = { k: 'why', q: '' }; var A = await Promise.all([lim(function () { return root._qaMinAsk9(); }, 30000), lim(function () { return root._qaRisks('이번 달 제일 큰 리스크'); }, 35000), lim(function () { return root._qaSourcesFor('모든 프로젝트 업무'); }, 20000)]);
        var me = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', mb = root._qaMinBody9 || {}, H = {}, FM = [], N = ((A[2] && A[2].srcs) || []).filter(function (s) { return me && String((s.meta || {})['프로젝트담당자'] || '').indexOf(me) >= 0; }).map(function (s) { return String(s.file).replace(/\.json$/i, ''); });
        var sec = N.map(function (n) { var t = mb.b && root._qaMinSec9 ? String(root._qaMinSec9(mb.b, [n]) || '') : ''; if (!t || H[t]) return ''; H[t] = 1; FM.push((/[A-Za-z]{4,}/.exec(n.replace(/^[A-Za-z]+_/, '')) || [])[0]); return '## ' + n + '\n' + t.slice(-6500); }).filter(Boolean); if (!sec.length && !A[1]) return null;
        var JM = [], JH = {}; ((A[2] && A[2].srcs) || []).forEach(function (s) { if (N.indexOf(String(s.file).replace(/\.json$/i, '')) < 0) return; (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || !/JIRA/.test(m.subject || '')) return; var t = ts(m.date), k = t + m.subject; if (JH[k] || Date.now() - t > 60 * DAY) return; JH[k] = 1; JM.push({ t: t, sj: String(m.subject), b: String(m.body2000 || '') }); }); });
        var CJ = closedJ9(JM), EC = await Promise.all(FM.filter(function (f, i, l) { return f && l.indexOf(f) === i; }).slice(0, 2).map(function (f) { return lim(function () { return root._qaBomChg9(f + ' 부품표에서 바뀐 거'); }, 25000); }));
        return '[오늘] ' + md(Date.now()) + '\n[고객 회의록 ' + (mb.t ? md(mb.t) : '못 읽음') + ' 에서 내 제품 구역 — 지난 줄도 남아 있는 글이라 같은 일은 뒤쪽 줄이 새 것이다]\n' + (sec.join('\n\n') || '- 없음') + '\n\n[고객에게 말한 날과 생산이 어긋난 것, 메일에 적힌 문제]\n' + (String(A[1] || '').replace(/^🔖\s*/, '') || '- 못 찾음') + '\n\n[이미 닫힌 이슈 — 답을 못 낸 문제로 적지 마라]\n' + (CJ.map(function (x) { return '- ' + md(x.t) + ' ' + x.k + ' ' + x.n; }).join('\n') || '- 못 찾음') + '\n\n[설계변경 문서 — 완료된 것의 문제는 대책이 끝난 것이다]\n' + (EC.map(function (x) { return String(x || '').replace(/^🔖\s*/, '').slice(0, 2500); }).filter(Boolean).join('\n') || '- 못 찾음');
    };
    var issQ9 = function (q) { return String(q).trim() + ' — 고객과 여는 분기 회의 자료에 적을 이슈를 고르는 일이다. 아래 자료에서만 고르고 간트의 단계 날짜는 쓰지 마라. 첫 줄에 가장 먼저 적을 것 하나와 까닭 — 아래 "고객과 이야기할 것" 가운데서만 고른다(시험 불량, 협력사가 보증을 거절한 것, 우리 일정이 늦는 것은 첫 줄에 올리지 마라). 그다음 **고객과 이야기할 것** 셋까지: 고객이 정하거나 답해야 풀리는 것만, 한 줄에 제품 · 무엇 · 고객에게 바라는 것. 그다음 **회사에서 먼저 정할 것** 셋까지: 고객에게 말한 날보다 생산이 늦는 것, 시험 불량처럼 우리가 아직 답을 못 낸 것(아래에 닫혔거나 설계변경이 완료된 것은 빼고, 고객이 이미 아는지는 자료에 없으면 모른다고 한다) — 자료에 바로 적지 말고 경영진 보고 전에 영업과 정하라고 한다. 이미 끝났다고 적힌 것(shipped, delivered, approved, 완료)은 빼라. 까닭과 날짜는 자료에 있는 것만 쓰고 지어내지 마라. 모두 15줄 안으로, "~습니다" 로. 끝에 한 줄: 이미 닫혔는지는 확인하지 못했습니다.\n⟦바로답:_qaPrepIss9⟧'; };
    /** 정리한 답 글에서 물을 분·담당 없는 것·온 답만 */
    var askOf9 = function (t) {
        var S = String(t || ''), pick = function (re) { var m = re.exec(S); return m ? m[1].trim() : ''; }, due = pick(/\*\*기한은 ([^*]+)\*\*/), A = pick(/\*\*여쭤볼 것\*\*\n([\s\S]*?)(?:\n\n|$)/), re = pick(/- 팀에 부탁한 뒤 온 답: ([^\n]+)/), O = [], x, g = /\*\*([^*\n]+)\*\* \([^)\n]*쪽\) — 지난번에 날짜로만[^\n]*\n((?:- [^\n]+\n?)+)/g;
        while ((x = g.exec(S))) O.push({ n: x[1], L: x[2].trim().split('\n').map(function (l) { return l.replace(/^- /, '').split(':')[0]; }) }); return { due: due, ask: A ? A.split('\n') : [], re: re, open: O };
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.prep.askQ9 = askQ9; module.exports.prep.issAsk9 = issAsk9; module.exports.prep.closedJ9 = closedJ9; module.exports.prep.askOf9 = askOf9; }
    root._qaPrepAsk9 = async function (q) {
        var z = askQ9(q), t = z ? await root._qaPrepAns9(z) : ''; if (!t) return null; var o = askOf9(t), P2 = o.ask.filter(function (l) { return / 님: /.test(l); }), NO = o.ask.filter(function (l) { return !/ 님: /.test(l); });
        return '🔖 🙋 **' + (P2.length ? '여쭤볼 분은 ' + P2.length + '명입니다' : '이름을 정해 여쭤볼 분은 찾지 못했습니다') + '**' + (o.due ? ' — 자료 기한 ' + o.due : '') + (P2.length ? '\n\n' + P2.join('\n') : '') + (NO.length ? '\n\n**누구에게 물을지 먼저 정할 것**\n' + NO.join('\n') : '') + o.open.map(function (x) { return '\n\n**' + x.n + '** — 제품마다 지금 상태를 물어야 하는데 담당이 자료에 적혀 있지 않습니다\n- ' + x.L.join(', '); }).join('') + (o.re ? '\n\n이미 팀에 부탁하셨고, 온 답: ' + o.re : '') + '\n\n지난 자료와 지금 일정을 견주어 날짜가 비거나 어긋난 것만 골랐습니다. 제품마다 지난번 날짜는 "' + (words(z)[0] || '') + ' 자료 준비해줘" 에 있습니다.';
    };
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
            } else { var oc = [].concat.apply([], sl.map(function (s) { return openCells(s.rows); })); h += '\n\n**' + x.n + '** (' + pg + ')' + (oc.length ? ' — 지난번에 날짜로만 적어 둔 것, 지금 상태로 고쳐야 합니다\n' + oc.map(function (o) { return '- ' + o.n + ': ' + o.c.join(' · '); }).join('\n') : '\n- 지난번 글: ' + sl[0].x.slice(0, 200)); var so = sl.map(function (s) { return subOnly9(s.rows); }), g9 = {}; so.forEach(function (z) { Object.keys(z.g).forEach(function (k) { g9[k] = (g9[k] || []).concat(z.g[k]); }); }); var gk = Object.keys(g9), sm = [].concat.apply([], so.map(function (z) { return z.sum; }));
                if (gk.length) h += '\n\n지난번에 **제출 표시만 있고 고객 승인 칸이 빈 것** — 그 뒤 승인이 났는지 확인할 것\n' + gk.map(function (k) { return '· ' + k + ': ' + g9[k].join(', '); }).join('\n'); if (sm.length) h += '\n\n표 아래 합계 줄(' + sm.join(' · ') + ')도 같이 고쳐야 합니다.'; }
        });
        var ex9 = /[^.\n]{0,40}(이슈|안건|논의)[^.\n]{0,30}(있으면|있으시면|있을\s*경우|있는\s*경우)[^.\n]{0,60}/.exec(sp(String((full && full.body) || O.raw.body2000 || '').split(/\n\s*(?:From|보낸\s*사람)\s*:/)[0])); if (ex9) h += '\n\n요청 메일에 이런 말도 있습니다: "' + sp(ex9[0]).replace(/^.*?(?=(상기|위|이|그)\s*(항목\s*)?(외|밖)에|기타\s|추가로)/, '').replace(/^[A-Za-z]*\s*/, '') + '"';
        var K = Object.keys(ask).filter(function (k) { return k !== '?'; }); if (K.length || ask['?']) h += '\n\n**여쭤볼 것**' + K.map(function (k) { return '\n- ' + k + ' 님: ' + ask[k].join(', ') + ' 날짜 확인'; }).join('') + (ask['?'] ? '\n- 담당을 앱에서 찾지 못한 제품: ' + ask['?'].join(', ') : '');
        return h + '\n\n생산 예정은 메일의 공장 일정입니다. 고객 자료의 양산 시작과 같은 뜻인지는 확인하고 적으세요. 발표자료 파일은 고치지 않았습니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = null; try { r = root._deckPrep(q); } catch (e) { r = null; } if (!r) try { var is9 = issAsk9(q); if (is9 && root._deckPrep(is9)) return { agent: 1, q: issQ9(q) }; } catch (e) { /* 원래 길 */ } if (!r) try { if (askQ9(q) && root._deckPrep(askQ9(q))) return { direct: '_qaPrepAsk9', q: String(q) }; } catch (e) { /* 원래 길 */ } return r ? { direct: '_qaPrepAns9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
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
        /* 시험 표의 "1번 결과 어떻게 됐어" · "2번은 누가 의뢰했어" — 번호 뒤에 말이 붙으면 목록을 보여준 적이 없다고 했다. 물어볼 분과 메일은 js/146 것 */
        if (/^(one|run|apv)$/.test(last.k) && (m = /^(?:그럼|그러면|그)?\s*(\d{1,2})\s*번\s*(?:은|건은|건|거|의|이|시험)?\s*(.{2,16})$/.exec(s)) && /결과|보고서|누가\s*(의뢰|올)|의뢰한|언제|기간|상태|결재|끝났/.test(m[2]) && !/메일|써\s*줘|물어|연락|재촉/.test(m[2])) return last.rows && last.rows[m[1] - 1] ? { row: +m[1] - 1 } : null;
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
        LAST = { k: 'plan', at: Date.now(), rows: R }; var PM = [], fk = function (f) { return String(f || '').replace(/\.json$/i, '').toLowerCase(); };
        if (ship && root._pmAgent && root._pmAgent.promise) try { PM = ((await root._pmAgent.promise()) || []).filter(function (x) { return (!x.past || x.due > Date.now() - 30 * DAY) && R.some(function (y) { return y.f && fk(y.f) === fk(x.f); }); }).sort(function (a, b) { return a.due - b.due; }).slice(0, 5); } catch (e) { PM = []; }
        var said = PM.length ? '\n\n**고객과 말한 출하일** (' + md(PM[0].t) + ' 회의록)\n' + PM.map(function (x) { return '- **' + md(x.due) + '** ' + x.nm + (x.n ? ' ' + x.n + '대' : '') + (x.gone ? ' — 나갔다고 적음(들으신 말)' : +x.some ? ' — ' + x.some + '대만 나갔거나 나간다고 적음' + (+x.re ? ', 남은 것은 ' + md(+x.re) : ', 남은 것이 나가는 날은 모름') : x.fix ? ' → 다시 정한 날 **' + md(x.fix) + '** (말씀하신 것)' + (x.fix < +new Date(new Date().setHours(0, 0, 0, 0)) ? ' — 이날도 지났습니다. 나갔는지 확인해 주세요' : x.told ? ' · 고객께 알렸다고 적음' : ' — 고객께 알렸는지 확인하세요') : x.due < +new Date(new Date().setHours(0, 0, 0, 0)) ? ' — **지난 날짜입니다.** 나갔는지는 메일에서 확인되지 않으니 직접 확인해 주세요' : '') + (x.warn && x.pd && !x.fix && !x.gone && !+x.some ? ' — ⚠️ 우리 생산일(' + md(x.pd) + ')보다 앞섭니다' : ''); }).join('\n') : '';
        /* 들으신 말로 적은 출하 — 메일의 약속과 섞지 않고 따로 적는다 */ if (ship && root._pmAgent && root._pmAgent.heardShips) try { var HS9 = (root._pmAgent.heardShips() || []).filter(function (h) { return R.some(function (y) { return String(h.s).indexOf(String(y.r.no)) >= 0; }) || PM.some(function (x) { return md(x.due) === h.d && String(h.s).indexOf(String(x.nm).split(' ')[0]) >= 0; }); }); if (HS9.length) said += '\n\n**들으셨다고 적은 것** (메일로 확인된 것은 아닙니다)\n' + HS9.slice(0, 3).map(function (h) { return '- ' + md(+new Date(h.at)) + ' "' + h.say + '" — ' + h.d + ' ' + h.s + (+h.some ? ' 가운데 ' + h.some + '대만' + (+h.re ? ' · 남은 것은 ' + md(+h.re) : '') : ''); }).join('\n'); } catch (e) { /* 들은 말 없이 */ }
        return '🔖 🏭 ' + (ship ? '**양산품이 나가는 날은 일정표에 없고, 생산 예정은 이렇게 적혀 있습니다.**' : '**생산 예정은 이렇게 적혀 있습니다.**') + '\n\n' + R.map(one).join('\n') + said + '\n\n생산은 ' + md(T.t) + ' ' + T.w + ' 님 일정 메일 기준입니다.' + (nw ? ' ⚠️ **그 뒤 ' + md(Date.parse(nw.at)) + ' 에 새 일정 메일("' + String(nw.subject).slice(0, 50) + '")이 왔습니다.** 여기에는 반영되지 않았으니 열어 확인해 주세요.' : ' 그 뒤 바뀌었을 수 있습니다.') + (ship ? ' 샘플이 나가는 일정은 여기에 없습니다.' : '');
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
    }, ecoFill = async function (L) { for (var i = 0; i < L.length; i += 8) await Promise.all(L.slice(i, i + 8).map(async function (d) { try { if (!ECOB[d.id] || d.wait) { var h9 = root._pmAgent && root._pmAgent._in && root._pmAgent._in.apvHt9, j = null; /* js/146 이 이미 받은 결재 본문을 같이 쓴다 — 같은 글을 겹쳐 받아 첫 답이 늦었다 */ if (h9) { try { j = await h9(d.id); } catch (e) { j = null; } } if (!j || !j.html) j = await (await fetch(G + 'body-html?docId=' + d.id)).json(); if (j && j.html) ECOB[d.id] = Object.assign(ecoOf(j.html), { html: j.html, txt: pl(j.html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ') }); } } catch (e) { /* 본문 없이 */ } d.b = ECOB[d.id] || null; if (d.wait && !d.turn && d.b && d.b.left.length) d.turn = d.b.left.join(', '); })); };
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
            var cd = []; try { cd = (root.TaskInbox && (root._qaCards ? root._qaCards() : root.TaskInbox.load())) || []; cd = Array.isArray(cd) ? cd : cd.items || []; } catch (e) { cd = []; } /* 아직 프로젝트에 안 들어간 메일은 보관함 카드에만 있다 */
            gv.srcs.concat([{ label: '업무 보관함', gd: cd.map(function (c) { var m = c && c.mailRaw; return m && !m.approval && !PRIV_SJ.test(m.subject || '') && !(root.QA_PRIVATE_SENDER && root.QA_PRIVATE_SENDER.test(m.sender || '')) ? { _mailRaw: m } : null; }) }]).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, id = m && m.subject + String(m.date).slice(0, 16); if (!m || Sv[id]) return; Sv[id] = 1; var t = Date.parse(String(m.date).replace(' ', 'T')) || 0; if (nv - t < 30 * DAY) Mv.push({ t: t, sj: String(m.subject || ''), w: String(m.sender || ''), x: m.body2000 || '', f: s.label }); }); });
            await ecoFill(R.L); var V = vowOf(Mv, R.L), no = V.filter(function (v) { return !v.eco; }), ye = V.filter(function (v) { return v.eco; }), li = function (v) { return '- ' + md(v.t) + ' ' + v.who + ' 님: "' + v.s + '"'; };
            return '🔖 🔧 **올리겠다고 했는데 아직 안 보이는 설계변경은 ' + no.length + '건입니다** (최근 30일 메일)' + (no.length ? '\n\n' + no.map(li).join('\n') : '') + (ye.length ? '\n\n**그 뒤에 올라온 것으로 보이는 것**\n' + ye.map(function (v) { return li(v) + ' → ' + noT(v.eco.title) + ' (' + md(v.eco.t) + ', ' + (v.eco.wait ? '결재 중' + (v.eco.turn ? ', ' + v.eco.turn + ' 님 차례' : '') : '완료') + ')' + (v.sure ? '' : v.also.length ? ' 또는 ' + v.also.map(function (d) { return noT(d.title) + ' (' + md(d.t) + ', ' + (d.wait ? '결재 중' : '완료') + ')'; }).join(' 또는 ') + ' · 같은 분이 뒤에 올린 것 가운데 하나로 보임' : ' · 같은 분이 뒤에 올린 것이라 맞는지 확인'); }).join('\n') : '') + '\n\n앱에 저장된 메일에서 "올릴 예정·올리겠다" 고 적은 글만 찾았습니다. 다른 말로 적은 약속은 빠질 수 있습니다.';
        }
        if (k === 'ecocnt') {
            var n0 = new Date(), mo = /지난\s*달/.test(q) ? n0.getMonth() - 1 : n0.getMonth(), a = +new Date(n0.getFullYear(), mo, 1), b = +new Date(n0.getFullYear(), mo + 1, 1), C = R.L.filter(function (d) { return d.t >= a && d.t < b; }), dn = C.filter(function (d) { return !d.wait; }), wt = C.filter(function (d) { return d.wait; }); LAST = { k: 'eco', at: Date.now(), rows: C };
            var mi = C.filter(function (d) { return d.who === my; }), ask = /올렸|올린\s*(거|것|게)|내가|나는/.test(q) && !/팀|전체|모두|올라온/.test(q); await ecoFill(wt); return '🔖 🔧 ' + (ask ? '**' + (new Date(a).getMonth() + 1) + '월에 내가 올린 설계변경은 ' + mi.length + '건입니다.**' + (mi.length ? ' ' + mi.slice(0, 4).map(function (d) { return noT(d.title); }).join(', ') : '') + '\n\n나에게 보이는 전체로는 — ' : '') + '**' + (new Date(a).getMonth() + 1) + '월에 올라온 설계변경은 ' + C.length + '건이고, 결재 완료 ' + dn.length + '건, 결재 중 ' + wt.length + '건입니다.** (올린 날 기준, 결재가 끝난 날은 목록에 없습니다)\n\n| 번호 | 올린 날 | 설계변경 | 올린 분 | 상태 |\n|---|---|---|---|---|\n' + C.map(function (d, i) { return '| ' + (i + 1) + ' | ' + md(d.t) + ' | ' + noT(d.title) + ' ' + koT(d.title) + ' | ' + who(d) + ' | ' + ecoSt(d) + ' |'; }).join('\n') + (R.cut ? '\n\n그룹웨어 검색이 일부만 주어 빠진 것이 있을 수 있습니다.' : '');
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
    /** 설계변경 본문 → '변경 내용' 대목만(베트남어 줄은 남아 있어도 된다). 못 찾으면 '' */
    var chgOf = function (tx) { tx = String(tx || ''); try { if (typeof document !== 'undefined' && document.createElement) { var ta = document.createElement('textarea'); ta.innerHTML = tx; tx = ta.value || tx; } } catch (e) { /* 그대로 */ } var m = /세부\s*변경\s*내용([\s\S]*?)(?:\(3\)\s*적용\s*시점|$)/.exec(tx); return m ? m[1].replace(/Nội dung thay đổi( chi tiết)?|변경 내용 \d|이미지|Hình ảnh|첨부 파일 참조|Thay đổi BOM|\/ Tham[^.]*\./g, ' ').replace(/\s+/g, ' ').trim() : ''; };
    /** 생산 자료를 달라고 하거나 건넨 글인가 — 제품 번호 없이 파일 이름만 적어 보내는 분이 많다 */
    var docHand = function (f, sj, x) { var z = sj + ' ' + x; return !/jira/i.test(f) && /시방서|\bSOP\b|GWB|Auto\s*Cal|모델\s*파일|도면|설명서|Lay\s*out|레이아웃|포장\s*3D|명세서|사양서|\bSTE?P\b/i.test(z) && /요청|부탁|송부|공유|전달|첨부|attach|진행\s*바랍/i.test(z); };
    /** 생산 자료의 종류(데이터) — like = 이름은 다르지만 같은 것일 수 있는 글 */
    var DOC_KINDS9 = [{ n: '작업시방서', re: /시방서/, like: /\bSOP\b|조립\s*설명서/i }, { n: 'Auto GWB 파일', re: /GWB|Auto\s*Cal|모델\s*파일/i }, { n: '포장 도면', re: /포장[^\n.]{0,8}(도면|3D)|Packing/i }, { n: '조립 설명서', re: /조립\s*설명서/ }, { n: '모델명세서', re: /모델\s*명세서/ }, { n: '라벨사양서', re: /라벨\s*사양서/ }];
    /** 요청받은 자료 × 제품 → [{code, item, asked, by, at, sj, like}] — 같은 물음에 답이 매번 달라 보냄·못 찾음은 코드가 정한다.
        L = [{t, f, sj, x, ask, pc:[이 글이 속한 프로젝트의 제품 번호]}], U = {제품 번호: 모델 이름} */
    var docGrid = function (L, codes, U) {
        var six = /(?<!\d)5\d{5}(?!\d)/g, A = {}, who = {}, give = function (x) { return /첨부|송부|전달|공유|보냈|보냅|Attachment|진행\s*바랍/i.test(x) && !/(다시|재)\s*(보내|송부|전달)|보내\s*주/.test(x); }, own = function (m, c) { var z = m.sj + ' ' + m.x, C = z.match(six); if (C) return C.indexOf(c) >= 0; if ((m.pc || []).indexOf(c) < 0) return false; var N = m.pc.map(function (k) { return U[k]; }).filter(function (u) { return u && z.toUpperCase().indexOf(String(u).toUpperCase()) >= 0; }); return !N.length || N.indexOf(U[c]) >= 0; };
        L.filter(function (m) { return m.ask; }).forEach(function (m) { who[m.f] = 1; m.x.split(/(?=(?:^|\s)\d\s*[.)]\s)|\n\s*\n/).forEach(function (g) { var C = g.match(six) || []; DOC_KINDS9.forEach(function (k) { if (k.re.test(g)) C.forEach(function (c) { if (codes.indexOf(c) >= 0) { A[c] = A[c] || {}; if (!(A[c][k.n] && A[c][k.n].t >= m.t)) A[c][k.n] = { t: m.t, f: m.f }; } }); }); }); });
        var o = []; codes.forEach(function (c) { DOC_KINDS9.forEach(function (k) { if (!(A[c] || {})[k.n]) return; var P = L.filter(function (m) { return !m.ask && give(m.x) && own(m, c); }).sort(function (a, b) { return b.t - a.t; }), h = P.filter(function (m) { return !who[m.f] && k.re.test(m.sj + ' ' + m.x); })[0], l = !h && k.like ? P.filter(function (m) { return k.like.test(m.sj + ' ' + m.x); }).slice(0, 2) : []; /* 보낸 분께 요청하신 분이 다시 달라고 한 글 — 이름을 불렀을 때만 */ var rq = h && L.filter(function (m) { return who[m.f] && m.t > h.t && /(다시|재)\s*(보내|송부|전달)|안\s*열/.test(m.x) && (k.re.test(m.x) || k.n === '포장 도면' && /\bSTE?P\b|3D/i.test(m.x)) && m.x.indexOf(String(h.f).replace(/[^가-힣]/g, '').slice(0, 3) || '\u0000') >= 0; }).sort(function (a, b) { return b.t - a.t; })[0]; o.push({ code: c, item: k.n, asked: A[c][k.n].t, from: A[c][k.n].f, re: rq ? rq.t : 0, stp: !!(rq && /\bSTE?P\b/i.test(rq.x)), by: h ? h.f : '', at: h ? h.t : 0, sj: h ? h.sj : '', like: l.map(function (m) { return { by: m.f, at: m.t, sj: m.sj }; }) }); }); }); return o;
    };
    /** 요청받았는데 그 이름으로 보낸 글이 없거나 다시 달라고 한 자료 → 한 주 계획에 넣을 줄 */
    var docWeek = function (G) {
        var B = {}, o = []; (G || []).forEach(function (g) { if (g.at && !g.re) return; var k = g.item + '|' + (g.re ? 'r' + g.by : g.like.length ? g.like[0].sj : ''); (B[k] = B[k] || { g: g, c: [] }).c.push(g.code); });
        Object.keys(B).forEach(function (k) { var b = B[k], g = b.g, nm = function (x) { return String(x || '').trim(); }; o.push(b.c.join('·') + ' ' + g.item + ' — ' + (g.re ? nm(g.from) + ' 님이 ' + (g.stp ? 'STP 파일로 ' : '') + '다시 보내 달라고 함(처음 보낸 분 ' + nm(g.by) + ')' : g.like.length ? nm(g.like[0].by) + ' 님의 "' + String(g.like[0].sj).replace(/^\s*((re|fw)\s*:\s*)+/i, '').slice(0, 40) + '" 로 되는지 ' + (nm(g.from) || '요청하신 분') + ' 님께 확인' + (g.rep ? ' (' + g.rep + ' 회신이 있으니 먼저 보세요)' : '') : '보낸 메일을 찾지 못함. 요청하신 분 ' + nm(g.from))); }); return o;
    };
    /** 새 것부터 열네 통, 단 자료를 달라고 한 글은 오래됐어도 넷까지 남긴다 — 요청이 밀려나면 무엇이 빠졌는지 견줄 수 없다 */
    var docPick = function (L) { L = L.slice().sort(function (a, b) { return b.t - a.t; }); var A = L.filter(function (m) { return m.ask; }).slice(0, 4), B = L.filter(function (m) { return A.indexOf(m) < 0; }).slice(0, 18 - A.length); return L.filter(function (m) { return A.indexOf(m) >= 0 || B.indexOf(m) >= 0; }); };
    /** 설계변경 문서의 부품표 표 → [{top, code, desc, b, a, kind}] — 두 가지 모양. T = 줄마다 칸의 글 */
    var bomRows = function (T) {
        var o = [], six = /(?<!\d)\d{6}(?!\d)/, cur = null, kd = function (x) { return /수량/.test(x) ? 'qty' : /삭제|Xóa/i.test(x) && !/추가/.test(x) ? 'del' : /추가|Thêm/i.test(x) && !/삭제/.test(x) ? 'add' : ''; }; T.forEach(function (c) {
            if (c.length >= 20 && /^\d+$/.test(c[0]) && /^\d{6}$/.test(c[1]) && /^\d{6}$/.test(c[2])) { var kt = c.slice(20).join(' ').trim(), k = kd(kt) || (/변경/.test(kt) ? 'chg' : c[5] && !c[11] ? 'del' : !c[5] && c[11] ? 'add' : 'chg'), ko = function (x) { return String(x || '').replace(/[A-Za-zÀ-ỹ].*$/, '').trim() || String(x || ''); }, df = [['우선순위', 6, 12], ['상태', 8, 14], ['도/사급', 9, 15]].filter(function (f) { return c[f[1]] && c[f[2]] && c[f[1]] !== c[f[2]]; }).map(function (f) { return f[0] + ' ' + ko(c[f[1]]) + ' → ' + ko(c[f[2]]); }).join(', '); o.push({ top: c[1], code: c[2], desc: c[3], b: c[5] || '', a: c[11] || '', kind: k, note: k === 'chg' ? df || (/우선순위/.test(kt) && c[12] ? '우선순위 ' + c[12] + '순위로' : kt.replace(/[A-Za-zÀ-ỹ].*$/, '').trim()) : '', ho: c[18] || '', vn: c[19] || '' }); return; }
            var z = c.join(' | '); if (/상위\s*(모델|CODE)/i.test(z) && six.test(z)) { cur = { top: six.exec(z)[0], code: '', code2: '', desc: '', kind: 'chg', b: '', a: '', note: '' }; return; } if (!cur) return;
            if (/^CODE\s*NO/i.test(c[0])) { var N = c.slice(1).filter(function (x) { return /^\d{6}$/.test(x); }); cur.code = N[0] || ''; cur.code2 = N[1] || ''; if (/급\s*(>|→)|급\s*변경/.test(c[c.length - 1])) cur.note = c[c.length - 1].replace(/\s*Thay đổi.*$/i, '').replace(/>/, ' → '); } else if (/^Description/i.test(c[0])) { var D = c.slice(1).filter(Boolean); cur.desc = D[0] || ''; cur.desc2 = D[1] || ''; if (cur.code || cur.code2) { if (cur.code && cur.code2 && cur.code !== cur.code2) { o.push({ top: cur.top, code: cur.code, desc: cur.desc, b: '', a: '', kind: 'del' }, { top: cur.top, code: cur.code2, desc: cur.desc2, b: '', a: '', kind: 'add' }); } else o.push(cur); } cur = null; }
        }); return o;
    };
    /** 같은 문서·같은 상위에서 빠진 것과 들어간 것을 종류(> 앞)로 짝짓는다 */
    var bomPair = function (R) {
        var hd = function (d) { return String(d || '').split(/[>,]/)[0].trim().toUpperCase(); }, A = R.filter(function (x) { return x.kind === 'add'; }), o = [], us = []; R.filter(function (x) { return x.kind === 'del'; }).forEach(function (d) { var h = A.filter(function (x) { return us.indexOf(x) < 0 && x.top === d.top && hd(x.desc) === hd(d.desc); })[0]; if (h) { us.push(h); o.push({ from: d, to: h, top: d.top }); } else o.push({ from: d, to: null, top: d.top }); });
        A.forEach(function (x) { if (us.indexOf(x) < 0) o.push({ from: null, to: x, top: x.top }); }); R.forEach(function (x) { if (x.kind === 'qty' || x.kind === 'chg') o.push({ same: x, top: x.top }); }); return o;
    };
    var bomOf = function (d) { if (!d.b || !d.b.html || typeof DOMParser === 'undefined') return []; if (d.b.rows) return d.b.rows; var o = [], dc = new DOMParser().parseFromString(d.b.html, 'text/html'); [].slice.call(dc.querySelectorAll('table')).forEach(function (t) { if (t.querySelector('table')) return; o = o.concat(bomRows([].slice.call(t.rows).map(function (r) { return [].slice.call(r.cells).map(function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); }); }))); }); return (d.b.rows = o); };
    /** 문장에 "번호 : 옛 내역 => 새 내역" 으로만 적은 규격 변경 — 아래 표에는 번호가 같게 나와 빠졌다(2026-12-31). [{code, a, b}] 번호마다 하나 */
    var specChg9 = function (t) {
        var N = '(?:(?!=+>|→|⇒)[^\\n])', re = new RegExp('(?<!\\d)([1-4]\\d{5})\\s*[:/]?\\s*([A-Z]' + N + '{0,30}>' + N + '{3,120}?)\\s*(?:=+>|→|⇒)\\s*(?:\\d{6}\\s*[:/]?\\s*)?([A-Z]' + N + '{0,30}>' + N + '{3,120})', 'g'), H = {}, o = [], m, cl = function (x) { return x.replace(/\s*\((?=[^)]*[가-힣])[\s\S]*$/, '').replace(/\s+\d\)[\s\S]*$/, '').replace(/\s+/g, ' ').trim(); }, hd = function (x) { return x.split('>')[0].trim().toUpperCase(); };
        while ((m = re.exec(String(t || '')))) { var a = cl(m[2]), b = cl(m[3]); if (H[m[1]] || hd(a) !== hd(b) || a.replace(/\s/g, '') === b.replace(/\s/g, '')) continue; H[m[1]] = 1; o.push({ code: m[1], a: a, b: b }); } return o;
    };
    /** 결재가 끝난 설계변경의 수량과 저장된 부품표의 수량이 다른 부품 — 박스가 열 배로 들어가 있었다(2026-12-31).
     *  L = [{code, qty, t}](제품 바로 아래에 넣은 것만), rows = 부품표, at = 부품표를 받은 때. 부품표는 소수 셋째 자리까지라 그만큼은 봐준다 */
    var qtyOff9 = function (L, rows, at) {
        var N = {}, o = [], num = function (x) { var v = parseFloat(String(x == null ? '' : x).replace(/,/g, '')); return v > 0 ? v : 0; }; (L || []).forEach(function (x) { if (x.t <= at && num(x.qty) && (!N[x.code] || N[x.code].t < x.t)) N[x.code] = x; });
        Object.keys(N).forEach(function (c) { var R = (rows || []).filter(function (r) { return String(r.IDNRK || '').trim() === c && (r._level == null || +r._level === 1) && num(r.MENGE); }); if (!R.length) return; var b = R.reduce(function (a, r) { return a + num(r.MENGE); }, 0), a = num(N[c].qty); if (Math.abs(a - b) <= 0.0006 || Math.abs(a - b) / Math.max(a, b) < 0.01) return; var k = Math.max(a, b) / Math.min(a, b); o.push({ code: c, eco: a, bom: b, x: k >= 1.9 && Math.abs(k - Math.round(k)) < 0.02 ? Math.round(k) : 0, big: b > a ? 'bom' : 'eco' }); }); return o;
    };
    /** 두 내역에서 달라진 자리만 — 앞에서 자르면 바뀐 곳이 안 보인다 */
    var descDiff9 = function (a, b) {
        var A = String(a || '').split(','), B = String(b || '').split(','), D = []; if (A.length !== B.length || A.length < 2) return ''; A.forEach(function (x, i) { if (x.replace(/\s/g, '') !== B[i].replace(/\s/g, '')) D.push(x.trim() + ' → ' + B[i].trim()); }); if (!D.length || D.length > 3) return ''; var h = A[0].trim().slice(0, 26); return (D[0].indexOf(A[0].trim() + ' →') === 0 ? '' : h + ' … ') + D.join(' · ');
    };
    var specOf = function (d) { if (!d.b || !d.b.html || typeof DOMParser === 'undefined') return []; if (d.b.spec) return d.b.spec; var x = new DOMParser().parseFromString(String(d.b.html).replace(/<(br|\/p|\/div|\/tr|\/td|\/li)[^>]*>/gi, function (z) { return z + '\n'; }), 'text/html'); return (d.b.spec = specChg9(x.body ? x.body.textContent.replace(/\u00a0/g, ' ') : '')); };
    /** 물은 제품 → {F, codes, BM: {제품 번호: {t, at, u}}}. 이름을 댔는데 못 찾으면 codes 가 비어 있다(내 제품으로 새지 않는다) */
    /** 제품 이름 없이 모델 구분만 말하면(예: TPR) 열린 프로젝트에서 그 모델 하나의 품번. 못 정하면 '' */
    var unitOnly9 = function (q, M) { var u = (/(?:^|[^A-Za-z])(MVD|TVD|TPR|PTD|BTN)(?![A-Za-z])/i.exec(String(q || '')) || [])[1], L = u ? (M || []).filter(function (m) { return new RegExp('^' + u + '(?![A-Za-z])', 'i').test(String(m.unitId || '').trim()); }).map(function (m) { return (/\d{6}/.exec(String(m.KTKPN || '')) || [''])[0]; }).filter(Boolean) : []; return L.length === 1 ? L[0] : ''; };
    var scopeOf = function (q, g) {
        q = String(q).replace(/(\d)(에서|에는|에도|에|은|는|의|이|가|용)(?=\s|$)/g, '$1 '); /* "4.3에" 는 크기로 안 읽혀 이름이 같은 다른 크기까지 걸렸다 */
        var cd = CODE.exec(q), W = prod(q).filter(function (w) { return !/^(vina|bom|flat|mvd|tvd|tpr|ptd|btn)$/.test(w); }), N = toks(q).n.slice(), vm = /(\d{2})\s*([CJF])(?![A-Za-z가-힣])/i.exec(q), my = myN(), S = (g && g.srcs) || []; if (vm && N.indexOf(vm[1]) < 0) N.push(vm[1]); var vr = vm ? ({ C: /[_ ]c-/, J: /[_ ]j-/, F: /flat/ })[vm[2].toUpperCase()] : /flat|평면/i.test(q) ? /flat/ : null;
        var cOf = function (s) { var m = s.meta || {}; return (JSON.stringify([m.KTKPN, m.models]) || '').match(/(?<!\d)5\d{5}(?!\d)/g) || []; }, F = S.filter(function (s) { var f = String(s.file).toLowerCase(); return cd ? cOf(s).indexOf(cd[0]) >= 0 : W.length ? W.every(function (w) { return f.indexOf(w) >= 0; }) && (!N.length || N.some(function (n) { return new RegExp('(^|[^\\d.])0?' + n.replace('.', '\\.') + '(\\.0)?(?![\\d.])').test(f); })) && (!vr || vr.test(f)) : my && String((s.meta || {}).프로젝트담당자 || '').indexOf(my) >= 0; }), codes = cd ? [cd[0]] : []; if (!cd) F.forEach(function (s) { cOf(s).forEach(function (c) { if (codes.indexOf(c) < 0) codes.push(c); }); });
        if (!cd && !W.length) { var ut = unitOnly9(q, S.filter(function (s) { return s.open; }).map(function (s) { return (root.tabData || {}).projectModels || s.td && s.td.projectModels || []; })[0]); if (ut) codes = [ut]; }
        var BM = {}; S.forEach(function (s) { var B = ((s.open ? root.tabData : s.td) || {}).bomByUnit || {}; Object.keys(B).forEach(function (u) { var c = String((B[u] || {}).material || ''); if (codes.indexOf(c) >= 0) BM[c] = { t: JSON.stringify(B[u].rows || []), at: Date.parse(B[u].fetchedAt || '') || 0, u: u }; }); }); return { F: F, S: S, codes: codes, BM: BM, named: !!(cd || W.length) };
    };
    /* 🧱 "○○ 부품표에서 바뀐 거" — 설계변경 문서의 표를 그대로 읽는다(AI 없음). AI 는 다른 제품 전용 부품을 섞고 옛 번호와 새 번호를 바꿔 말했다 */
    /* 못 읽은 것을 null 로 돌려주면 AI 가 이어받아 하나만 바뀌었다고 답했다 → 한 번 더 읽고, 그래도 안 되면 못 읽었다고 말한다 */
    /** 저장된 부품표 하나를 결재 끝난 설계변경의 수량과 견준다 → [{code, eco, bom, x, big}], 문서를 못 읽으면 null */
    root._qaQtyCheck9 = async function (c, bom) {
        var E = await ecoDocs(4); if (!E) return null; var at = Date.parse((bom || {}).fetchedAt || '') || 0; if (!at) return []; await ecoFill(E.L); var L = [];
        E.L.filter(function (d) { return !d.wait; }).forEach(function (d) { bomPair(bomOf(d).filter(function (x) { return x.top === c; })).forEach(function (o) { var z = o.to || (o.same && o.same.kind === 'qty' ? o.same : null); if (z) L.push({ code: z.code, qty: z.a, t: d.t }); }); });
        return qtyOff9(L, bom.rows || [], at);
    };
    /** 부품 번호 → 수량이 어긋난 것 [{top, code, eco, bom, x, big, at}] — 그 부품이 든 부품표만 본다 */
    var bomsAll9 = async function (codes) {
        var g = await root._qaSourcesFor('모든 프로젝트 업무'), o = [], B = [], H = {}; ((g && g.srcs) || []).forEach(function (s) { var U = ((s.open ? root.tabData : s.td) || {}).bomByUnit || {}; Object.keys(U).forEach(function (u) { var b = U[u] || {}, c = String(b.material || ''); if (c && !H[c] && (b.rows || []).some(function (r) { return codes.indexOf(String(r.IDNRK || '').trim()) >= 0; })) { H[c] = 1; B.push([c, b]); } }); });
        for (var i = 0; i < B.length; i++) { var R = await root._qaQtyCheck9(B[i][0], B[i][1]); (R || []).forEach(function (z) { if (codes.indexOf(z.code) >= 0) o.push({ top: B[i][0], code: z.code, eco: z.eco, bom: z.bom, x: z.x, big: z.big, at: Date.parse(B[i][1].fetchedAt) }); }); } return o;
    };
    /** "N대면 몇 개" 답에 붙일 줄. a = 원래 답 */
    var qtyWarn9 = function (a, W) { var N = +((/([\d,]+)대분/.exec(a) || [])[1] || '').replace(/,/g, ''); return (W || []).map(function (z) { return '- ' + z.code + '(' + z.top + '): 설계변경 문서는 한 대에 ' + z.eco + ', 저장된 부품표는 ' + z.bom + (N ? ' → ' + N.toLocaleString('en-US') + '대면 문서대로 **' + Math.ceil(z.eco * N - 1e-6).toLocaleString('en-US') + '개**, 부품표대로 ' + Math.ceil(z.bom * N - 1e-6).toLocaleString('en-US') + '개' : ''); }).join('\n'); };
    var soon9 = function (p) { return Promise.race([p.catch(function () { return []; }), new Promise(function (z) { setTimeout(function () { z([]); }, 20000); })]); };
    var bc9 = root._qaBomCalc; if (typeof bc9 === 'function') root._qaBomCalc = async function () {
        var a = await bc9.apply(this, arguments); if (!/^🧮 \*\*[^\n]*대분/.test(String(a || ''))) return a; var C = (String(a).match(/— \d{6}(?!\d)/g) || []).map(function (x) { return x.slice(2); }); if (!C.length) return a;
        var W = await soon9(bomsAll9(C)); return W.length ? '⚠️ **부품표의 수량이 설계변경 문서와 달라 아래 개수를 그대로 쓰면 안 됩니다**\n' + qtyWarn9(a, W) + '\n어느 쪽이 맞는지 SAP 에서 지금 값을 보고 정하세요.\n\n' + a : a;
    };
    var dq9 = root._qaDraftMat9; if (typeof dq9 === 'function') root._qaDraftMat9 = async function (q) {
        var C = /수량|몇\s*개/.test(String(q)) ? String(q).match(/(?:^|[^\d])\d{6}(?!\d)/g) || [] : []; if (!C.length) return await dq9.apply(this, arguments); C = C.map(function (x) { return x.slice(-6); });
        var R = await Promise.all([dq9.apply(this, arguments), soon9(bomsAll9(C))]); return R[1].length ? '[수량이 어긋난 부품 — 이 메일은 이것을 묻는 글이다. 두 숫자를 다 적고 어느 쪽이 맞는지 물어라. 어느 쪽이 맞다고 단정하지 마라]\n' + qtyWarn9('', R[1]) + '\n부품표는 ' + md(R[1][0].at) + ' 에 SAP 에서 받은 것이라 그 뒤 고쳤을 수 있다\n\n' + String(R[0] || '') : R[0];
    };
    root._qaBomChg9 = async function (q) {
        for (var i = 0; i < 2; i++) { try { var a = await root._qaBomChgOne9(q); if (a) return a; } catch (e) { try { if (root._issueLog) root._issueLog('qa-bomchg-fail', { err: String(e && e.message || e).slice(0, 160) }); } catch (e2) { /* 기록 없이 */ } } if (!i) await new Promise(function (z) { setTimeout(z, 1500); }); }
        return '🔖 🧱 부품표에서 바뀐 것을 이번에 읽지 못했습니다. 바뀐 것이 없다는 뜻은 아닙니다. 제품 번호 6자리로 한 번 더 물어 주세요.';
    };
    /** 결재 칸의 도장 날짜 가운데 가장 늦은 것 = 끝난 날. 목록의 날짜는 올린 날이라 '끝났습니다 — 올린 날' 로 읽혔다(2027-01-01 원문 대조). 못 읽으면 0 */
    var okDate9 = function (h) { var t = String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').slice(0, 2500), re = /[가-힣]{2,6}\s+(20\d\d)\/(\d\d)\/(\d\d)/g, m, x = 0; while ((m = re.exec(t))) x = Math.max(x, +new Date(+m[1], m[2] - 1, +m[3])); return x; };
    var fin9 = function (d) { return d.wait ? 0 : d.ok9 === undefined ? (d.ok9 = okDate9(d.b && d.b.html)) : d.ok9; }, whenS = function (d) { var k = fin9(d); return md(d.t) + ' 올림' + (k ? ', **' + md(k) + ' 끝남**' : d.wait ? '' : ', 끝난 날은 못 읽음'); };
    /** 부품을 부르는 말 → 부품 이름 앞머리('>' 앞). "○○ 박스 설계변경 끝났어" 는 제목에 박스가 없어 못 찾았다(2027-01-01 대조) */
    root.QA_PART_HEAD9 = root.QA_PART_HEAD9 || [['박스', /박스|상자/, /^BOX|CARTON/i], ['라벨', /라벨|스티커/, /^LABEL/i], ['폼테이프', /폼\s*테이프|\b폼\b/, /^FOAM/i], ['테이프', /테이프/, /TAPE/i], ['나사', /나사|스크류|볼트/, /SCREW|BOLT|^NUT/i], ['비닐백', /비닐|봉투|\bBAG\b/i, /^BAG/i], ['하네스·케이블', /하네스|케이블/, /HARNESS|CABLE|WIRE/i], ['컨버터', /컨버터/, /CNV|CONVERTER/i], ['완충재', /완충|\bEPS\b/i, /^PAD|EPS|CUSHION/i], ['클램프', /클램프/, /CLAMP/i], ['패널', /패널/, /^PANEL|^LCD|LCM/i], ['유리', /유리|글라스/, /GLASS/i], ['브라켓', /브라켓|브래킷/, /BRKT|BRACKET/i], ['렌즈·디퓨저', /렌즈|디퓨저/, /LENS|DIFFUSER/i], ['캐스팅', /캐스팅/, /CASTING|\(D\)$/i], ['파렛트', /파렛트|팔레트/, /PALLET/i], ['트림', /트림/, /TRIM/i], ['커버', /커버/, /^COVER/i]];
    var partEcoAsk9 = function (q) { var t = String(q || '').trim(); if (t.length > 45 || !/설계\s*변경|\bECO\b/i.test(t) || !/끝났|승인|됐|완료|결재|났/.test(t) || /고객|써\s*줘|초안|왜|언제\s*(까지|쯤|끝나|승인돼|되|돼)|#G|\d{6}/.test(t)) return null; return root.QA_PART_HEAD9.filter(function (x) { return x[1].test(t); })[0] || null; };
    var PF = null, headOf = function (x) { return [x.from, x.to, x.same].map(function (z) { return z ? String(z.desc || '').split('>')[0].trim() : ''; }); };
    root._qaPartEco9 = async function (q) {
        var k = partEcoAsk9(q), old = function () { return root._qaDoneYet ? root._qaDoneYet(q) : null; }; if (!k) return old(); var F = PF = { k: k, H: [] }, t = null; try { t = await root._qaBomChgOne9(q, F); } catch (e) { t = null; } PF = null; if (t && !F.H.length && F.n && (F.codes || []).length) return '🔖 🧱 **' + (F.codes.length > 4 ? '내 제품 ' + F.codes.length + '가지' : F.codes.join(', ')) + ' — 최근 넉 달 설계변경 문서의 부품 표에 "' + k[0] + '" 변경은 없습니다**\n\n설계변경 문서 ' + F.n + '건의 표를 봤습니다.' + ((/ 문서 \d+건은 이번에 읽지 못했습니다\./.exec(t) || [''])[0]) + ' 아직 문서로 올리지 않은 요청이나 JIRA 의 이야기는 여기 없습니다. 그쪽은 "' + k[0] + ' 어떻게 됐어" 로 물어 주세요.'; if (!t || !F.H.length) return old();
        var W = F.H.filter(function (o) { return o.d.wait; }), L = (W.length ? W : F.H).slice().sort(function (a, b) { return b.d.t - a.d.t; }), o = L[0];
        return '🔖 ' + (W.length ? '⏳ **' + k[0] + ' 설계변경은 아직 결재 중입니다** — ' + o.nm + ' (' + whenS(o.d) + ')' + (o.d.turn ? ', 지금 ' + o.d.turn + ' 님 차례' : '') : '✅ **' + k[0] + ' 설계변경은 결재가 끝났습니다** — ' + o.nm + ' (' + whenS(o.d).replace(/\*\*/g, '') + ')') + '\n\n' + t.replace(/^🔖 🧱 /, '') + '\n결재가 끝난 것과 새 부품이 들어온 것은 다릅니다. 발주와 입고는 따로 확인하세요.';
    };
    root._qaBomChgOne9 = async function (q, F9) {
        try { q = String((root._qaNorm && root._qaNorm(q)) || q); } catch (e) { /* 그대로 */ } var A = await Promise.all([Promise.race([Promise.resolve(root._qaAllSourcesFor('모든 프로젝트')).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, 25000); })]), ecoDocs(4)]), sc = scopeOf(q, A[0]); if (F9) { F9.codes = sc.codes; F9.n = A[1] ? A[1].L.length : 0; } if (!sc.codes.length) return null; if (!A[1]) return '🔖 🧱 설계변경 문서를 이번에 읽지 못했습니다. 그룹웨어 로그인을 확인하고 다시 물어 주세요.';
        var OT = {}; await Promise.all([ecoFill(A[1].L)].concat(sc.codes.slice(0, 4).map(async function (c) { try { var j = await (await fetch(G + 'search?onlyApprovalForm=0&keyword=' + c)).json(); OT[c] = (j && j.items || []).filter(function (x) { return !/E\.?C\.?O/i.test(x.formName) && /(자재|부품|BOM)[^\n]{0,14}(추가|삭제|변경|수정|교체)/i.test(x.title) && Date.now() - Date.parse(x.at + 'T09:00') < 125 * DAY; }).slice(0, 6).map(function (x) { return '- ' + md(Date.parse(x.at + 'T09:00')) + ' ' + pl(x.title) + ' (' + pl(x.drafter) + ', ' + (/COMPLETE/.test(x.status) ? '완료' : '결재 중') + ')'; }); } catch (e) { OT[c] = []; } }))); var one = function (v, n) { v = String(v || '').replace(/\|/g, '/'); return v.length > n ? v.slice(0, n) + '…' : v; }, out = [], un = A[1].L.filter(function (d) { return !d.b; }).length;
        sc.codes.slice(0, F9 ? 40 : 4).forEach(function (c) {
            var bm = sc.BM[c], G = { done: [], wait: [], txt: [] }; A[1].L.forEach(function (d) {
                var R = bomOf(d).filter(function (x) { return x.top === c || bm && x.top[0] !== '5' && bm.t.indexOf(x.top) >= 0; }), nm = noT(d.title); if (R.length) { bomPair(R).forEach(function (x) { G[d.wait ? 'wait' : 'done'].push({ d: d, x: x, nm: nm }); }); return; }
                if (d.b && (d.b.codes.indexOf(c) >= 0 || d.title.indexOf(c) >= 0) && !bomOf(d).some(function (x) { return x.top[0] === '5'; })) G.txt.push('- ' + md(d.t) + ' ' + nm + ' ' + koT(d.title) + ' (' + d.who + ', ' + (d.wait ? '결재 중' : '완료') + ')' + (function () { var z = bomOf(d); return z.length ? ' — 표에는 상위 ' + z.map(function (x) { return x.top; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 3).join(', ') + ' 의 ' + z.map(function (x) { return x.code; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 4).join(', ') + ' 로 적혀 있습니다. 이 제품에 드는지는 확인이 필요합니다' : ' — 부품 표 없음(첨부나 본문을 보세요)'; })());
            });
            var KN = {}, SP = {}; G.done.concat(G.wait).forEach(function (o) { [o.x.from, o.x.to, o.x.same].forEach(function (z) { if (z && z.code) KN[z.code] = 1; }); });
            A[1].L.forEach(function (d) { specOf(d).forEach(function (z) { if (!KN[z.code] && !(bm && bm.t.indexOf(z.code) >= 0)) return; var g = G[d.wait ? 'wait' : 'done']; if (!d.wait && (!SP[z.code] || SP[z.code].t < d.t)) SP[z.code] = { t: d.t }; if (g.some(function (o) { return o.d === d && o.x.same && o.x.same.code === z.code && o.x.same.kind !== 'qty'; })) return; g.unshift({ d: d, nm: noT(d.title), x: { top: c, same: { code: z.code, kind: 'chg', note: '규격 변경', desc: z.a, desc2: z.b } } }); }); });
            var row = function (o) { var x = o.x, f = x.from, t = x.to, w = x.same, sub = x.top !== c ? ' (상위 ' + x.top + ')' : ''; return '| ' + (w ? w.code + (w.kind === 'qty' ? ' 수량 ' + (w.b || '?') + ' → ' + (w.a || '?') : ' ' + (w.note || '내역 변경')) : f && t ? '**' + f.code + ' → ' + t.code + '**' : f ? f.code + ' 빠짐' : '**' + t.code + '** 추가') + sub + ' | ' + (w && w.desc2 && w.desc2 !== w.desc && descDiff9(w.desc, w.desc2) ? one(descDiff9(w.desc, w.desc2), 110) : one(w ? (w.desc2 && w.desc2 !== w.desc ? w.desc + ' → ' + w.desc2 : w.desc) : (t || f).desc, 60)) + (t && SP[t.code] && SP[t.code].t > o.d.t ? ' — **그 뒤 규격이 바뀜**' : '') + ' | ' + (w ? '' : f && t && f.b !== t.a ? f.b + ' → ' + t.a : t ? t.a : f.b) + ' | ' + o.nm + ' · ' + o.d.who + (o.d.wait && o.d.turn ? ' · ' + o.d.turn + ' 님 차례' : '') + ' · ' + whenS(o.d).replace(/\*\*/g, '') + ' |'; }, tb = function (L) { return '\n| 바뀐 것 | 부품 | 수량 | 설계변경 |\n|---|---|---|---|\n' + L.slice(0, 25).map(row).join('\n') + (L.length > 25 ? '\n\n그 밖에 ' + (L.length - 25) + '가지' : ''); }, n = 0; if (F9) { ['done', 'wait'].forEach(function (g) { G[g] = G[g].filter(function (o) { return headOf(o.x).some(function (h) { return h && F9.k[2].test(h); }) || root._qaPartNamed9 && [o.x.from, o.x.to, o.x.same].some(function (z) { return z && z.code && root._qaPartNamed9(o.d.b && o.d.b.txt, z.code, F9.k); }); }); G[g].forEach(function (o) { F9.H.push(o); }); }); G.txt = []; OT[c] = []; if (!(G.done.length + G.wait.length)) return; } n = G.done.length + G.wait.length;
            var QF = []; try { QF = bm && bm.at ? qtyOff9(G.done.filter(function (o) { return o.x.top === c && (o.x.to || o.x.same && o.x.same.kind === 'qty'); }).map(function (o) { var z = o.x.to || o.x.same; return { code: z.code, qty: z.a, t: o.d.t }; }), JSON.parse(bm.t), bm.at) : []; } catch (e) { QF = []; }
            var qf = QF.length ? '\n\n⚠️ **수량이 설계변경 문서와 부품표에서 다릅니다 — 어느 쪽이 맞는지 확인하세요**\n' + QF.map(function (z) { return '- ' + z.code + ': 문서 ' + z.eco + ' · 부품표 ' + z.bom + (z.x ? ' (' + (z.big === 'bom' ? '부품표가 ' : '문서가 ') + z.x + '배)' : ''); }).join('\n') + '\n부품표는 ' + md(bm.at) + ' 에 받은 것이라 그 뒤 고쳤을 수 있습니다. SAP 에서 지금 값을 보세요.' : '';
            out.push('**' + c + (bm && bm.u ? ' (' + bm.u + ')' : '') + ' — ' + (F9 ? F9.k[0] + ' ' : '') + (n ? '바뀐 것 ' + n + '가지, 결재 완료 ' + G.done.length + ' · 결재 중 ' + G.wait.length : '표에 적힌 부품 변경은 찾지 못했습니다') + '**' + qf + (G.wait.length ? '\n\n**결재 중 — 아직 부품표에 안 들어감**\n' + tb(G.wait) : '') + (G.done.length ? '\n\n**결재 완료**\n' + tb(G.done) : '') + (G.txt.length ? '\n\n**이 제품이 적혀 있지만 표에서 이 제품의 줄을 찾지 못한 설계변경**\n' + G.txt.slice(0, 6).join('\n') : '') + ((OT[c] || []).length ? '\n\n**설계변경이 아닌 결재로 요청한 것** (무엇이 바뀌는지는 문서를 열어 보세요)\n' + OT[c].join('\n') : '') + '\n\n' + (bm ? '앱에 저장된 ' + c + ' 부품표는 ' + (bm.at ? md(bm.at) + ' 에 받은 것입니다' : '받은 날을 모릅니다') + (bm.at && G.done.some(function (o) { return (fin9(o.d) || o.d.t) > bm.at; }) ? '. **그 뒤 끝난 변경이 있으니 SAP 에서 새로 받아 보세요.**' : '.') : '앱에 저장된 ' + c + ' 부품표가 없어, 하위 조립품에서 바뀐 것은 빠졌을 수 있습니다.'));
        });
        return '🔖 🧱 ' + out.join('\n\n') + '\n\n최근 넉 달 설계변경 문서의 표를 그대로 옮긴 것입니다.' + (un ? ' 문서 ' + un + '건은 이번에 읽지 못했습니다.' : '');
    };
    /** 'bom' = 부품표에서 바뀐 것 · 'make' = 생산·조립을 앞둔 준비 · '' */
    var makeAsk = function (q) {
        var s = String(q || '').trim(); if (s.length > 60 || /메일\s*(써|작성|보내)|써\s*줘|초안|기안|#G|출하|단가|가격|원가/.test(s)) return '';
        if (/부품표|BOM|비오엠|자재|부품/i.test(s) && /바뀐|바뀌|달라진|변경된|바꾼/.test(s) && (CODE.test(s) || prod(s).filter(function (w) { return w !== 'bom'; }).length)) return 'bom';
        if (/VINA|비나/i.test(s) && /서류|챙겨|챙길/.test(s) && /뭐|무엇|있/.test(s)) return 'make';
        return /생산|조립|양산/.test(s) && (/VINA|비나|현장|공장/i.test(s) || /서류|자료|챙겨|챙길|자재\S*\s*.{0,8}(들어|입고|준비)|문제\s*(가\s*)?생기/.test(s)) && /뭐|무엇|누구|있|다\s|어디|해야|들어왔/.test(s) ? 'make' : '';
    };
    var ecoTellAsk9 = function (q) { var t = String(q || '').trim(); return t.length < 50 && /(설계|부품|사양|도면)\S*\s*(변경|바뀐|바꾼|바뀌)|\bECO\b/i.test(t) && /고객\S*\s*.{0,6}(알려|알릴|통보|말해야|공유)/.test(t) && !/써\s*줘|초안|\d{6}|ECO\d/.test(t); };
    /** 고객이 보거나 인증에 걸릴 수 있는 변경인가 — 제목의 말로만 */
    root.QA_ECO_SEE9 = root.QA_ECO_SEE9 || [['라벨', /라벨|label|명판/i], ['패널', /패널|panel|LCM|O\/C/i], ['터치·유리', /터치|touch|TSP|glass|유리/i], ['펌웨어·EDID', /펌웨어|firmware|F\/W|EDID/i], ['인증 부품', /인증|안전|전원|power|CNV|converter|컨버터|fuse/i], ['겉모양', /외관|cover|커버|bezel|trim|색상|color/i]];
    var ecoSee9 = function (t) { return root.QA_ECO_SEE9.filter(function (x) { return x[1].test(String(t || '')); }).map(function (x) { return x[0]; }).join(', '); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.rel.ecoTellAsk9 = ecoTellAsk9; module.exports.rel.ecoSee9 = ecoSee9; module.exports.rel.chgOf = chgOf; module.exports.rel.specChg9 = specChg9; module.exports.rel.descDiff9 = descDiff9; module.exports.rel.qtyOff9 = qtyOff9; module.exports.rel.qtyWarn9 = qtyWarn9; module.exports.rel.unitOnly9 = unitOnly9; module.exports.rel.partEcoAsk9 = partEcoAsk9; module.exports.rel.okDate9 = okDate9; module.exports.rel.makeAsk = makeAsk; module.exports.rel.bomRows = bomRows; module.exports.rel.bomPair = bomPair; module.exports.rel.docHand = docHand; module.exports.rel.docPick = docPick; module.exports.rel.docGrid = docGrid; module.exports.rel.docWeek = docWeek; } root._qaDocWeek9 = docWeek;
    /** 📦 포장 부품이 설계변경으로 무엇이 바뀌었나 — "포장 어떻게 하기로 했어" 를 메일만 보고 답해 바뀐 백과 박스 번호가 빠졌다(2027-01-01 원문 대조). AI 답의 재료, 못 찾으면 '' */
    root._qaPackChg9 = async function (q) { var F = { k: ['포장', /포장/, /^BAG|BOX|CARTON|CUSHION|^PALLET|^PAD|SILICA|DESICCANT/i], H: [] }, t = null; try { t = await root._qaBomChgOne9(q, F); } catch (e) { t = null; } return t && F.H.length ? '\n\n[포장 부품의 설계변경 — 결재 문서의 표 그대로다. 결재 완료는 정해진 것이니 앞에 적고 번호를 그대로 옮겨라. 메일 이야기는 그 뒤에]\n' + t.replace(/^🔖 🧱 /, '').slice(0, 5000) + '\n' : ''; };
    /** 🏭 생산이 가장 가까운 내 제품의 번호들(어제 시작한 것부터 석 주 안, 첫 생산에서 사흘 안의 것까지) */
    root._qaNearCodes9 = async function () {
        var td = null, o = [], d0 = new Date(), t0 = +new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()); try { td = await root._pmAgent.todo(); } catch (e) { td = null; }
        var P = ((td && td.items) || []).filter(function (x) { return x.kind === 'plan' && x.due >= t0 - 864e5 && x.due < t0 + 21 * 864e5; }).sort(function (a, b) { return a.due - b.due; }); P.filter(function (x) { return x.due < P[0].due + 3 * 864e5; }).forEach(function (x) { (String(x.sj).match(/(?<!\d)5\d{5}(?!\d)/g) || []).forEach(function (c) { if (o.indexOf(c) < 0) o.push(c); }); });
        /* 어제 시작해 오늘도 만드는 것은 할 일 목록에서 빠진다 → 생산 일정표에서 오늘이 든 내 제품을 앞에 */
        try { var pt = root._qaPlanTbl9 ? await root._qaPlanTbl9() : null, g = pt && pt.R ? await root._qaAllSourcesFor('모든 프로젝트') : null, me = myN(), M = {}; ((g && g.srcs) || []).forEach(function (s) { var m = s.meta || {}; if (me && String(m.프로젝트담당자 || '').indexOf(me) >= 0) (JSON.stringify([m.KTKPN, m.models]).match(/(?<!\d)5\d{5}(?!\d)/g) || []).forEach(function (c) { M[c] = 1; }); }); var on = Object.keys(M).filter(function (c) { return pt && pt.R[c] && root._qaMakingNow9(pt.R[c].prod, Date.now()) && o.indexOf(c) < 0; }); o = on.concat(o); } catch (e) { /* 할 일 목록 것만 */ } return o;
    };
    /** "이번 생산에서 바뀐 부품"·"출하 전에 남은 시험" — 제품을 안 적으면 온 프로젝트를 훑었다(2027-01-01 원문 대조) → 가장 가까운 생산의 제품으로 좁혀 원래 있던 답을 부른다 */
    root._qaNearMake9 = async function (q) {
        var k = root._qaNearAsk9(q), C = await root._qaNearCodes9(), t = '', i; if (!k || !C.length) return null; var hd = '📅 제품을 안 적으셔서 생산이 가장 가까운 내 제품 ' + C.join(', ') + ' 로 봤습니다.\n\n';
        if (k === 'part') { for (i = 0; i < Math.min(C.length, 4); i++) { var a = await root._qaBomChg9(C[i] + ' 부품표에서 바뀐 거 뭐 있어'); t += (i ? '\n\n' : '') + String(a || '').replace(/^🔖 🧱 /, ''); } return '🔖 🧱 ' + hd + t; }
        var g = await root._qaAllSourcesFor('모든 프로젝트'), N = []; ((g && g.srcs) || []).forEach(function (s) { var m = s.meta || {}, z = JSON.stringify([m.KTKPN, m.models]) || ''; if (C.some(function (c) { return z.indexOf(c) >= 0; })) { var w = (String(s.file).replace(/\.json$/i, '').match(/[A-Za-z]{4,}\d*/g) || []).pop(); if (w && N.indexOf(w) < 0) N.push(w); } });
        for (i = 0; i < Math.min(N.length, 2); i++) { var q2 = N[i] + ' 신뢰성 시험 언제 끝나'; if (root._qaRelAns9) { var b = await root._qaRelAns9(q2); if (b) t += (t ? '\n\n' : '') + String(b).replace(/^🔖 /, ''); } } if (t && g) { var U = {}; g.srcs.forEach(function (s) { (((s.open ? root.tabData : s.td) || {}).projectModels || []).forEach(function (m) { if (C.some(function (c) { return String(m.KTKPN || '').indexOf(c) >= 0; })) U[String(m.unitId || '')] = 1; }); }); var ot = root._qaOtherUnit9(t, Object.keys(U)); if (ot) t = ot + '\n\n' + t; } return t ? '🔖 ' + hd + t : null;
    };
    /** 🏷 "이번에 나가는 제품에 들어가는 라벨 뭐야" — 저장된 부품표에 끝난 설계변경을 날짜순으로 얹고, 결재 중인 변경은 따로 적는다. 제품을 안 적으면 생산이 가장 가까운 내 제품. AI 0회 */
    root._qaLabUse9 = async function (q) {
        try { q = String((root._qaNorm && root._qaNorm(q)) || q); } catch (e) { /* 그대로 */ } var A = await Promise.all([root._qaAllSourcesFor('모든 프로젝트'), ecoDocs(6)]), sc = scopeOf(q, A[0]), codes = sc.named ? sc.codes.slice() : [], why = '', one = sc.named ? unitOnly9(q, [].concat.apply([], sc.F.map(function (s) { return ((s.open ? root.tabData : s.td) || {}).projectModels || []; }))) : ''; if (one) codes = [one];
        if (!codes.length && !sc.named && root._pmAgent && root._pmAgent.todo) { codes = await root._qaNearCodes9(); why = '생산이 가장 가까운 내 제품으로 봤습니다.'; if (codes.length) sc = scopeOf(codes[0], A[0]); }
        if (!codes.length || codes.length > 6) return null; if (!A[1]) return '🔖 🏷 그룹웨어 결재함을 읽지 못해 라벨이 바뀌었는지 볼 수 없습니다. 로그인을 확인하고 다시 물어 주세요.';
        await ecoFill(A[1].L); var isL = function (d) { return /^\s*LABEL/i.test(String(d || '')); }, BM = {}; A[0].srcs.forEach(function (s) { var B = ((s.open ? root.tabData : s.td) || {}).bomByUnit || {}; Object.keys(B).forEach(function (u) { var c = String((B[u] || {}).material || ''); if (codes.indexOf(c) >= 0) BM[c] = B[u]; }); }); var any = false, specOf = function (c) { for (var i = 0; i < A[0].srcs.length; i++) { var td = (A[0].srcs[i].open ? root.tabData : A[0].srcs[i].td) || {}, m = (td.projectModels || []).filter(function (x) { return String(x.KTKPN || '').indexOf(c) >= 0; })[0]; if (m && td.documents) { var z = root._qaLabSpec9(td.documents, String(m.unitId || '')); if (z) return z; } } return null; };
        var T = codes.map(function (c) {
            var bm = BM[c], at = Date.parse((bm || {}).fetchedAt || '') || 0, E = A[1].L.map(function (d) { return { d: d, k: fin9(d), R: bomOf(d).filter(function (x) { return x.top === c && isL(x.desc); }) }; }).filter(function (x) { return x.R.length; }), r = root._qaLabMix9((bm || {}).rows || [], E.filter(function (x) { return !x.d.wait && !(at && x.k && x.k + 864e5 <= at); }).sort(function (a, b) { return a.k - b.k; }).map(function (x) { return { R: x.R, n: noT(x.d.title) + ' ' + (x.k ? md(x.k) + ' 끝남' : md(x.d.t) + ' 올림') }; })), W = E.filter(function (x) { return x.d.wait; }); if (r.length || W.length) any = true;
            return '**' + c + '**' + (at ? ' (부품표는 ' + md(at) + ' 에 받은 것)' : ' (저장된 부품표 없음)') + (r.length ? '\n\n| 라벨 | 내역 | 수량 | 근거 |\n|---|---|---|---|\n' + r.map(function (x) { return '| ' + x.code + ' | ' + x.desc.replace(/\|/g, '/').slice(0, 70) + ' | ' + (x.qty || '-') + ' | ' + x.src + ' |'; }).join('\n') : '\n\n- 결재가 끝난 라벨은 못 찾았습니다.') + W.map(function (x) { return '\n\n⚠️ **결재 중인 라벨 변경** ' + noT(x.d.title) + ' (' + md(x.d.t) + ' 올림' + (x.d.turn ? ', 지금 ' + x.d.turn + ' 님 차례' : '') + ')\n' + bomPair(x.R).map(function (o) { return '- ' + (o.same ? o.same.code + ' ' + o.same.desc.slice(0, 50) + (o.same.b || o.same.a ? ' 수량 ' + o.same.b + ' → ' + o.same.a : ' 변경') : o.from && o.to ? o.from.code + ' → **' + o.to.code + '** ' + o.to.desc.slice(0, 60) : o.to ? '**' + o.to.code + '** 추가 ' + o.to.desc.slice(0, 60) : o.from.code + ' 삭제'); }).join('\n'); }).join('') + (function () { var z = r.length ? specOf(c) : null, C = r.map(function (x) { return x.code; }), a = z ? z.codes.filter(function (x) { return C.indexOf(x) < 0; }) : [], b = z ? C.filter(function (x) { return z.codes.indexOf(x) < 0; }) : []; return a.length || b.length ? '\n\n🔎 **라벨사양서(' + z.n + ')와 번호가 다릅니다** — ' + [a.length ? '사양서에만 ' + a.join(', ') : '', b.length ? '설계변경·부품표에만 ' + b.join(', ') : ''].filter(Boolean).join(' · ') + '. 어느 쪽이 맞는지는 앱이 모르니 확인해 주세요.' : ''; })();
        }); if (!any) return null;
        return '🔖 🏷 **' + codes.join(', ') + '에 들어가는 라벨**' + (why ? ' — ' + why : '') + '\n\n' + T.join('\n\n') + '\n\n저장된 부품표와 나에게 보이는 최근 6개월 설계변경으로 셌습니다. SAP 의 지금 부품표가 최종입니다.';
    };
    /** ✅ "12월에 끝난 설계변경 뭐 있어" — 결재가 끝난 날(문서의 마지막 결재 날짜)로 센다. 올린 달로 세면 두 달 전에 올려 이번 달에 끝난 것이 빠진다. AI 0회 */
    root._qaEcoEnd9 = async function (q) {
        try { q = String((root._qaNorm && root._qaNorm(q)) || q); } catch (e) { /* 그대로 */ } var w = root._qaEcoEndSpan9(q, Date.now()), E = await ecoDocs(6); if (!E) return '🔖 ✅ 그룹웨어 결재함을 읽지 못했습니다. 그룹웨어 로그인을 확인하고 다시 물어 주세요.';
        var L = E.L.filter(function (d) { return !d.wait && d.t < w.b; }), sc = null; if (/[A-Za-z]{4,}|\d{6}/.test(q.replace(/\bECO\b/ig, ''))) { sc = scopeOf(q, await root._qaAllSourcesFor('모든 프로젝트')); if (!sc.named || !sc.codes.length) sc = null; } await ecoFill(L);
        if (sc) L = L.filter(function (d) { return sc.codes.some(function (c) { var bm = sc.BM[c]; return d.title.indexOf(c) >= 0 || d.b && d.b.codes.indexOf(c) >= 0 || bomOf(d).some(function (x) { return x.top === c || bm && x.top[0] === '3' && bm.t.indexOf(x.top) >= 0; }); }); });
        var bad = L.filter(function (d) { return !fin9(d); }).length, R = L.filter(function (d) { var k = fin9(d); return k >= w.a && k < w.b; }).sort(function (a, b) { return fin9(b) - fin9(a) || b.t - a.t; }), dep = function (n) { try { var a = root._addrFindByName && root._addrFindByName(n); return a && a.name === n && a.dept || ''; } catch (e) { return ''; } }, my = dep(myN()), us = my ? R.filter(function (d) { return dep(d.who) === my; }) : [], ot = R.filter(function (d) { return us.indexOf(d) < 0; });
        var wh = sc ? sc.codes.join(', ') + ' ' : '', foot = '\n\n나에게 보이는 결재 문서만 셌고, 최근 6개월에 올린 것입니다.' + (bad ? ' 끝난 날을 못 읽은 것이 ' + bad + '건 있습니다.' : '') + (E.cut ? ' 문서가 많아 일부는 못 받았을 수 있습니다.' : '');
        if (!R.length) return '🔖 ✅ **' + w.n + '에 결재가 끝난 ' + wh + '설계변경은 못 찾았습니다**' + foot;
        var tb = function (T, A) { return A.length ? '\n\n**' + T + ' ' + A.length + '건**\n\n| 끝난 날 | 설계변경 | 올린 분 | 올린 날 |\n|---|---|---|---|\n' + A.slice(0, 30).map(function (d) { return '| ' + md(fin9(d)) + ' | ' + noT(d.title) + ' ' + koT(d.title) + ' | ' + d.who + ' | ' + md(d.t) + (new Date(d.t).getMonth() !== new Date(fin9(d)).getMonth() ? ' (앞선 달)' : '') + ' |'; }).join('\n') + (A.length > 30 ? '\n\n외 ' + (A.length - 30) + '건' : '') : ''; };
        return '🔖 ✅ **' + w.n + '에 결재가 끝난 ' + wh + '설계변경은 ' + R.length + '건입니다**' + (us.length ? tb(my, us) + tb('다른 팀', ot) : tb('목록', R)) + foot;
    };
    /** 📋 이 제품에 걸린 설계변경이 끝났는지(최근 넉 달) — 상황 요약의 재료. 끝난 것을 "진행 중", 올라간 것을 "올렸는지 모름" 이라 적었다(2027-01-01 원문 대조). 못 읽으면 '' */
    root._qaEcoState9 = async function (q) {
        try { q = String((root._qaNorm && root._qaNorm(q)) || q); } catch (e) { /* 그대로 */ } var A = await Promise.all([root._qaAllSourcesFor('모든 프로젝트'), ecoDocs(4)]), sc = scopeOf(q, A[0]); if (!A[1] || !sc.named || !sc.codes.length || sc.codes.length > 6) return ''; await ecoFill(A[1].L);
        var hit = function (d) { return sc.codes.filter(function (c) { var bm = sc.BM[c]; return d.title.indexOf(c) >= 0 || d.b && d.b.codes.indexOf(c) >= 0 || bomOf(d).some(function (x) { return x.top === c || bm && x.top[0] === '3' && bm.t.indexOf(x.top) >= 0; }); }); };
        var L = A[1].L.map(function (d) { return { d: d, c: hit(d) }; }).filter(function (x) { return x.c.length; }); if (!L.length) return '';
        return '\n\n[이 제품의 설계변경 — 결재함에서 읽은 지금 상태다. 메일의 "진행 중·올릴 예정" 보다 이것이 맞다. "결재 끝남" 인 것을 진행 중이나 안 올렸다고 적지 마라]\n' + L.slice(0, 12).map(function (x) { return '- ' + noT(x.d.title) + ' ' + koT(x.d.title) + ' (' + x.c.join(', ') + ') — ' + (x.d.wait ? '결재 중(' + md(x.d.t) + ' 올림' + (x.d.turn ? ', 지금 ' + x.d.turn + ' 님 차례' : '') + ')' : '결재 끝남(' + (fin9(x.d) ? md(fin9(x.d)) : md(x.d.t) + ' 올림') + ')') + ' · 올린 분 ' + x.d.who; }).join('\n') + '\n';
    };
    root._qaMakeAsk9 = makeAsk; root._qaScope9 = scopeOf; root._qaOkDate9 = okDate9; root._qaPartEcoAsk9 = function (q) { var k9 = partEcoAsk9(q); return !!k9 && (!/^(라벨|컨버터)$/.test(k9[0]) /* 이 둘은 제품을 안 적어도 js/146 이 생산 앞둔 것을 답한다 */ || !!(prod(root._qaNorm ? root._qaNorm(String(q)) : q).filter(function (x) { return !/^(eco|bom|vina)$/.test(x); }).length)); };
    /* 📣 "설계 바뀐 거 고객한테 알려야 되는 거 있어"(2026-12-31) — 열린 프로젝트 하나만 보고 없다고 했다. 내 제품의 설계변경마다 고객께 쓴 글에 그 번호가 있는지 맞댄다.
       알려야 하는지는 앱이 정하지 않고, 고객 눈에 보이거나 인증에 걸릴 수 있는 것만 표시한다. AI 0회 */
    root._qaEcoTell9 = async function () {
        var X = await Promise.all([ecoDocs(3), root._qaMyCodes9(), root._qaSourcesFor('모든 프로젝트 업무')]), my = X[1] || {}, g = X[2]; if (!X[0]) return '🔖 ⚠️ 결재함을 읽지 못했습니다. 그룹웨어 로그인을 확인해 주세요.';
        var E = X[0].L.filter(function (d) { return Date.now() - d.t < 75 * DAY; }); await ecoFill(E); var un = E.filter(function (d) { return !d.b; }).length;
        E = E.map(function (d) { var c = Object.keys(my).filter(function (k) { return d.title.indexOf(k) >= 0 || d.b && d.b.codes.indexOf(k) >= 0; }); return { d: d, c: c }; }).filter(function (x) { return x.c.length; }).sort(function (a, b) { return b.d.t - a.d.t; });
        var DM = ((root._qaOutCust9 && root._qaOutCust9().doms) || []).concat(Object.keys(root.QA_CUST_DOM || {}).map(function (k) { return root.QA_CUST_DOM[k]; }), ((g && g.srcs) || []).map(function (s) { return String(s.file).split(/[_\s]/)[0]; })).map(function (z) { return String(z).toLowerCase(); }).filter(function (z) { return z.length > 2 && !/^(kortek|game|test)$/.test(z); }), OUT = [], had = {};
        ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval || had[m.date + m.subject] || !/@kortek/i.test(m.sender || '')) return; had[m.date + m.subject] = 1; var to = (String(m.to || '') + ' ' + String(m.cc || '')).toLowerCase().match(/@[\w.\-]+/g) || []; if (to.some(function (a) { return DM.some(function (z) { return a.indexOf(z) >= 0; }); })) OUT.push({ t: +new Date(String(m.date).replace(' ', 'T')), sj: String(m.subject || ''), x: String(m.subject || '') + ' ' + String(m.body2000 || '') }); }); });
        var A = [], B = []; E.forEach(function (x) { var d = x.d, no = (/ECO\d{4}[A-Z]{2}\d{2}/.exec(d.title) || [''])[0], pc = (d.b && d.b.parts || []).filter(function (c) { return !/^5/.test(c); }), hit = OUT.filter(function (m) { return m.t > d.t - 30 * DAY && (no && m.x.indexOf(no) >= 0 || pc.some(function (c) { return m.x.indexOf(c) >= 0; })); })[0], dsc = (function () { try { return bomOf(d).map(function (y) { return [y.desc, y.desc2].filter(Boolean).join(' '); }).filter(Boolean); } catch (e) { return []; } })(), see = ecoSee9(d.title + ' ' + dsc.join(' ')), pt = dsc.filter(function (v) { return ecoSee9(v); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).slice(0, 3).map(function (v) { return v.slice(0, 50); }), t = '- **' + noT(d.title) + '** ' + koT(d.title) + '\n  - ' + x.c.join(', ') + ' · ' + md(d.t) + ' ' + d.who + ' · ' + (d.wait ? '결재 중' : '결재 완료') + (see ? ' · **' + see + '**' : '') + (pt.length ? '\n  - 바뀐 부품: ' + pt.join(' / ') : '') + '\n  - ' + (hit ? '고객께 쓴 글에 나옴: ' + md(hit.t) + ' "' + hit.sj.slice(0, 70) + '"' : '고객께 쓴 글에서 이 번호나 바뀐 부품 코드를 못 찾음'); (see && !hit ? A : B).push(t); });
        if (!E.length) return '🔖 📣 최근 75일에 내 제품의 설계변경 문서를 찾지 못했습니다.';
        return '🔖 📣 **내 제품의 설계변경 ' + E.length + '건 가운데, 고객께 알릴지 먼저 보실 것은 ' + A.length + '건입니다**' + (A.length ? '\n\n' + A.slice(0, 8).join('\n') : '') + (B.length ? '\n\n**나머지**\n' + B.slice(0, 8).join('\n') + (B.length > 8 ? '\n- 외 ' + (B.length - 8) + '건' : '') : '') + '\n\n제목이나 바뀐 부품에 라벨·패널·터치·유리·펌웨어·인증처럼 고객이 보거나 인증에 걸릴 수 있는 말이 있는 것을 앞에 두었습니다. 알려야 하는지는 고객과 맺은 변경 통보 약속을 영업에 확인하고 정하세요.' + (un ? ' 문서 ' + un + '건은 이번에 읽지 못했습니다.' : '');
    };
    var oT = root._qaFollowupResolve; if (typeof oT === 'function') { var wT = function (q) { return ecoTellAsk9(q) ? { direct: '_qaEcoTell9', q: String(q) } : oT.apply(this, arguments); }; Object.keys(oT).forEach(function (k) { wT[k] = oT[k]; }); root._qaFollowupResolve = wT; }
    var syT = root._qaClaudeAgentSynth; if (typeof syT === 'function') root._qaClaudeAgentSynth = function (q) { return ecoTellAsk9(q) ? false : syT.apply(this, arguments); };
    /* 🏭 생산·조립을 앞두고 — 일정표, 걸린 설계변경의 변경 내용, 부품이 어느 제품에 드는지, VINA 분들 */
    root._qaMakeMat9 = async function (q) {
        var lim = function (p, ms) { return Promise.race([Promise.resolve(p).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, ms); })]); }, one = function (v, n) { v = String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n) + '…' : v; };
        try { q = String((root._qaNorm && root._qaNorm(q)) || q); } catch (e) { /* 그대로 */ } var A = await Promise.all([lim(root._qaAllSourcesFor('모든 프로젝트'), 25000), lim(root._qaPlanTbl9 ? root._qaPlanTbl9() : null, 25000), lim(ecoDocs(3), 28000), lim(root._pmAgent && root._pmAgent.todo ? root._pmAgent.todo({ max: 60 }) : null, 25000), lim(root._qaBoxLater9 ? root._qaBoxLater9(Date.now() - 28 * DAY) : null, 28000)]), g = A[0], my = myN(), cd = CODE.exec(q), W = prod(q).filter(function (w) { return !/^(vina|bom)$/.test(w); }), N = toks(q).n;
        var sc = scopeOf(q, g), F = sc.F, S = sc.S, codes = sc.codes; if (!sc.named && A[1] && A[1].t) codes = codes.filter(function (c) { return A[1].R[c]; }); if (!codes.length) return '';
        var P = A[1] && A[1].t ? codes.map(function (c) { return A[1].R[c]; }).filter(Boolean).map(function (x) { return '- ' + x.no + ' ' + one(x.name, 40) + ': 생산 ' + (x.prod || '안 적힘') + (x.prep && x.prep !== x.prod ? ' · 사전 조립 ' + x.prep : '') + (x.n ? ' · ' + x.n + '대' : '') + (x.note ? ' · ' + x.note : ''); }) : [], BM = {}; Object.keys(sc.BM).forEach(function (c) { BM[c] = sc.BM[c].t; });
        var E = A[2] ? A[2].L.filter(function (d) { return Date.now() - d.t < 75 * DAY; }) : []; if (A[2]) await ecoFill(E); E = E.filter(function (d) { return d.b && d.b.codes.some(function (c) { return codes.indexOf(c) >= 0; }) || codes.some(function (c) { return d.title.indexOf(c) >= 0; }) || d.b && !d.b.codes.length && !CODE.test(d.title) && (d.b.parts || []).some(function (x) { return Object.keys(BM).some(function (c) { return BM[c].indexOf(x) >= 0; }); }); }).slice(0, 10);
        var EL = E.map(function (d) { return '- ' + md(d.t) + ' ' + noT(d.title) + ' ' + koT(d.title) + ' (' + d.who + ') · ' + (d.wait ? '결재 중' + (d.turn ? ', ' + d.turn + ' 님 차례' : '') + ' — 아직 부품표에 안 들어갔을 수 있다' : '결재 완료') + (ecoAp(d) ? ' · ' + ecoAp(d).replace(/\*\*/g, '') : '') + '\n  변경 내용: ' + (function () { var R = bomOf(d), L = R.filter(function (x) { return codes.indexOf(x.top) >= 0 || x.top[0] !== '5' && Object.keys(BM).some(function (c) { return BM[c].indexOf(x.top) >= 0; }); }); if (!R.length) return one(chgOf(d.b && d.b.txt), 900) || '못 읽음'; if (!L.length) return '이 제품에 해당하는 줄 없음(다른 제품 것)'; return bomPair(L).slice(0, 20).map(function (x) { var w = x.same; return x.top + ': ' + (w ? w.code + ' ' + (w.kind === 'qty' ? '수량 ' + w.b + '→' + w.a : w.note || '내역 변경') : (x.from ? x.from.code + ' 빠짐' : '') + (x.from && x.to ? ' → ' : '') + (x.to ? x.to.code + ' 추가' : '')) + ' ' + one((w || x.to || x.from).desc, 40); }).join(' / '); })(); });
        var TD = ((A[3] && A[3].items) || []).filter(function (x) { return codes.some(function (c) { return String(x.line).indexOf(c) >= 0; }) || x.kind === 'apv' && (x.ecos || []).some(function (e) { return E.some(function (d) { return String(d.id) === String(e.id); }); }); }).map(function (x) { return one(x.line, 260); }), V = {}, M = [], had = {}, DR = [], CC = {}, pcOf = function (s) { return (JSON.stringify([(s.meta || {}).KTKPN, (s.meta || {}).models]) || '').match(/(?<!\d)5\d{5}(?!\d)/g) || []; }, wide = function (z) { return String(z).replace(/(5\d{4})(\d)\s*[~\-]\s*(\d)(?!\d)/g, function (m0, h, a, b) { var L = []; for (var i = +a; i <= +b; i++) L.push(h + i); return L.length ? L.join(', ') : m0; }); };   /* '…3 ~ 4' 는 두 제품이다 */
        F.concat(S.filter(function (s) { return F.indexOf(s) < 0; })).forEach(function (s) { var far = sc.named && F.indexOf(s) < 0;   /* 여러 제품을 한 통에 적은 요청은 다른 프로젝트에만 들어 있기도 하다 — 이 제품 번호가 적힌 글만 본다 */
            (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, t = m && +new Date(String(m.date).replace(' ', 'T')); if (!m || m.approval || !(Date.now() - t < 30 * DAY) || PRIV_SJ.test(m.subject || '')) return; var vn = /@kortek\.vn/i.test(m.sender || ''), z = wide(m.subject + ' ' + m.body2000), on = codes.some(function (c) { return z.indexOf(c) >= 0; }); var ow = root._qaMailOwn ? root._qaMailOwn(m.body2000 || '') || m.body2000 : m.body2000, hand = (F.indexOf(s) >= 0 && codes.some(function (c) { return JSON.stringify([(s.meta || {}).KTKPN, (s.meta || {}).models]).indexOf(c) >= 0; }) || codes.some(function (c) { return wide(m.subject + ' ' + ow).indexOf(c) >= 0; })) && docHand(m.sender, m.subject, ow), work = (far ? on : 1) && vn || on && /생산|조립|자재|입고|production|assembly/i.test(z); if (!work && !hand || far && !on) return; if (!on && !F.length) return; var k = m.subject + m.date; if (had[k]) return; had[k] = 1; if (hand) DR.push({ t: t, f: m.sender, x: ow, sj: m.subject, p: String(s.file || '').replace(/\.json$/i, ''), pc: pcOf(s) }); if (on && /생산|조립|NPI/i.test(z)) (String((m.to || '') + ',' + (m.cc || '')).match(/[^,<>]{2,60}<[^<>@]+@kortek\.vn>/gi) || []).forEach(function (a) { a = a.replace(/["']/g, '').trim(); CC[a] = (CC[a] || 0) + 1; }); if (vn && (on || F.indexOf(s) >= 0)) { var w = one(m.sender, 60); V[w] = V[w] || { n: 0, t: 0 }; V[w].n++; if (t > V[w].t) V[w] = { n: V[w].n, t: t, sj: m.subject }; } if (on && work) M.push({ t: t, f: m.sender, sj: m.subject, x: ow }); }); });
        /* 📬 앱에는 아직 안 들어온 편지함의 글 — 사흘 전에 온 자료를 "못 찾았다" 고 했다. 이 제품 번호·이름이 있거나 같은 줄기일 때만 */
        var tk9 = function (x) { x = String(x || ''); var p0; do { p0 = x; x = x.replace(/^\s*(re|fw|fwd|답장|전달|회신)\s*[:：]\s*/i, ''); } while (p0 !== x); return x.replace(/[\s>]+/g, '').toLowerCase().slice(0, 40); }, K9 = {}, T9 = {}, NW = [], NP = {}; DR.concat(M).forEach(function (m) { T9[tk9(m.sj) + Math.round(m.t / 3e5)] = 1; if (DR.indexOf(m) >= 0) K9[tk9(m.sj)] = m.pc || []; });
        F.forEach(function (s) { if (!codes.some(function (c) { return JSON.stringify([(s.meta || {}).KTKPN, (s.meta || {}).models]).indexOf(c) >= 0; })) return; (String(s.file).toLowerCase().match(/[a-z]{5,}/g) || []).forEach(function (w) { if (NW.indexOf(w) < 0) NW.push(w); NP[w] = pcOf(s); }); });
        var OW = []; S.forEach(function (s) { (String(s.file).toLowerCase().match(/[a-z]{5,}/g) || []).forEach(function (w) { if (NW.indexOf(w) < 0 && OW.indexOf(w) < 0) OW.push(w); }); });   /* 같은 줄기라도 다른 제품 이름만 적힌 글은 이 제품 것이 아니다 */
        (A[4] || []).forEach(function (y) { var z = wide(y.sj + ' ' + y.c).toLowerCase(); if (!codes.some(function (c) { return z.indexOf(c) >= 0; }) && !NW.some(function (w) { return z.indexOf(w) >= 0; }) && OW.some(function (w) { return z.indexOf(w) >= 0; })) return; if (!docHand(y.f, y.sj, y.c) || PRIV_SJ.test(y.sj) || T9[tk9(y.sj) + Math.round(y.t / 3e5)] || !(K9[tk9(y.sj)] || codes.some(function (c) { return z.indexOf(c) >= 0; }) || NW.some(function (w) { return z.indexOf(w) >= 0; }))) return; DR.push({ t: y.t, f: y.w, x: y.c + ' (편지함에 보이는 앞부분)', sj: y.sj, p: '편지함', pc: (function () { var w = NW.filter(function (v) { return z.indexOf(v) >= 0; })[0]; return w ? NP[w] : K9[tk9(y.sj)] || []; })() }); });
        M.sort(function (a, b) { return b.t - a.t; }); var VL = Object.keys(V).sort(function (a, b) { return V[b].n - V[a].n || V[b].t - V[a].t; }).slice(0, 7).map(function (k) { return '- ' + k + ' · 최근 ' + md(V[k].t) + ' "' + one(V[k].sj, 60) + '"'; }), CL = Object.keys(CC).sort(function (a, b) { return CC[b] - CC[a]; }).slice(0, 8).map(function (k) { return '- ' + k; }), DG = (function () { DR.forEach(function (m) { m.ask = /요청\s*드립|부탁\s*드립|요청합니다/.test(m.x) && codes.some(function (c) { return wide(m.x).indexOf(c) >= 0; }); }); var Un = {}; S.forEach(function (s) { ((s.meta || {}).models || []).forEach(function (k) { var c = /(?<!\d)5\d{5}(?!\d)/.exec(String(k && k.KTKPN || '')); if (c && k.unitId) Un[c[0]] = k.unitId; }); }); Object.keys(sc.BM).forEach(function (c) { Un[c] = Un[c] || sc.BM[c].u; }); return docGrid(DR.map(function (m) { return { t: m.t, f: one(String(m.f).replace(/<.*$/, '').replace(/"/g, ''), 24), sj: m.sj, x: wide(m.x), ask: m.ask, pc: m.pc }; }), codes, Un); })(), DL = docPick(DR).map(function (m) { return '- ' + md(m.t) + ' ' + one(m.f, 26) + ' [' + one(m.p, 30) + '] "' + one(m.sj, 70) + '": ' + one(m.x, 480); }), ML = M.slice(0, 10).map(function (m) { return '- ' + md(m.t) + ' ' + one(m.f, 26) + ' "' + one(m.sj, 70) + '": ' + one(m.x, 420); });
        var all = EL.join(' ') + TD.join(' ') + ML.join(' '), NB = (all.match(/(?<!\d)[13]\d{5}(?!\d)/g) || []).filter(function (x, i, L) { return L.indexOf(x) === i; }).slice(0, 40), BL = Object.keys(BM).length ? NB.map(function (x) { var h = Object.keys(BM).filter(function (c) { return BM[c].indexOf(x) >= 0; }); return '- ' + x + ': ' + (h.length ? h.join(', ') + ' 에 들어 있음' : '저장된 부품표(' + Object.keys(BM).join(', ') + ')에 없음'); }) : [];
        root._qaMakeDocs9 = { at: Date.now(), q: q, rows: DG };   /* 이어 묻기(js/146)가 글을 풀어 읽지 않게 */
        return '[오늘] ' + md(Date.now()) + ' · [제품] ' + codes.join(', ') + '\n[생산 일정표' + (A[1] && A[1].t ? ' — ' + md(A[1].t) + ' ' + A[1].w + ' 님 메일' : '') + ']\n' + (P.length ? pastTag(P.join('\n'), Date.now()) : '- 일정표에 없음') + '\n[걸린 설계변경과 그 변경 내용 — 무엇이 무엇으로 바뀌는지는 여기 적힌 것이 맞다. 메일이 부품을 다른 이름으로 불러도 이것을 따른다]\n' + (A[2] ? EL.join('\n') || '- 최근 75일에 없음' : '- 읽지 못함(없다는 뜻이 아니다)') + '\n[부품 번호가 저장된 부품표의 어느 제품에 드는가 — 부품표를 받은 날: ' + (Object.keys(sc.BM).map(function (c) { return c + ' ' + (sc.BM[c].at ? md(sc.BM[c].at) : '모름'); }).join(', ') || '저장된 것 없음') + '. 그 뒤 바뀐 것은 없다고 나온다]\n' + (BL.join('\n') || '- 이 제품의 부품표가 앱에 저장되어 있지 않음') + '\n[내 할 일 가운데 이 제품의 것]\n' + (A[3] ? TD.slice(0, 10).join('\n') || '- 없음' : '- 읽지 못함') + '\n[VINA(생산 현장)에서 메일을 쓴 분]\n' + (VL.join('\n') || '- 찾지 못함') + '\n[이 제품의 생산 메일을 함께 받는 VINA 분 — 생산 준비를 여쭐 분은 여기서 고른다]\n' + (CL.join('\n') || '- 찾지 못함') + (DG.length ? '\n[결재 중인 설계변경의 지금 차례 — 이름을 이대로]\n' + (E.filter(function (d) { return d.wait; }).map(function (d) { return '- ' + noT(d.title) + ': ' + (d.turn || '읽지 못함'); }).join('\n') || '- 없음') + '\n[요청받은 자료와 보낸 글 — 앱이 견준 결과다. 보냄과 못 찾음은 이대로 적어라]\n' + DG.map(function (g) { return '- ' + g.code + ' · ' + g.item + ' (' + md(g.asked) + ' 요청): ' + (g.at ? '보냄 — ' + md(g.at) + ' ' + g.by + ' "' + one(g.sj, 60) + '"' + (g.re ? '. 그 뒤 ' + md(g.re) + ' ' + g.from + ' 님이 다시 보내 달라고 함' : '') : '그 이름으로 보낸 글을 못 찾음' + (g.like.length ? '. 같은 것일 수 있는 글: ' + g.like.map(function (l) { return md(l.at) + ' ' + l.by + ' "' + one(l.sj, 60) + '"'; }).join(', ') : '')); }).join('\n') : '') + '\n[생산 자료(시방서·도면·파일)를 달라고 했거나 보낸 글 — 서류를 물으면 여기 적힌 것이 답이다. 달라고 한 항목마다 제품별로 보냈는지(날짜·보낸 분) 찾지 못했는지를 빠짐없이 적어라. 제품 번호가 없는 글도 [ ] 안의 프로젝트 것이다. AutoCal(AutoCalibration) 모델파일이 곧 Auto GWB 파일이고, Packing 이 적힌 Layout 파일은 포장 도면이다. 전에 준 파일로 진행하라는 말은 이미 준 것이다. SOP 는 작업 절차서라 작업시방서와 같은 것일 수 있다 — 만들거나 검토 중인 SOP 글이 있으면 못 찾았다고만 하지 말고 누가 만들어 누가 검토했는지 함께 적어라.' + (A[4] ? '' : ' (편지함을 읽지 못해 최근 며칠 글이 빠져 있을 수 있다 — 답에도 그렇게 적어라)') + ' 못 찾은 것은 "보낸 메일을 찾지 못했다" 고만 하라]\n' + (DL.join('\n') || '- 찾지 못함') + '\n[최근 한 달 이 제품의 생산·자재 메일]\n' + (ML.join('\n') || '- 없음');
    };
    root._qaEcoTitles9 = async function () { var R = await ecoDocs(2); return R ? R.L.filter(function (d) { return !d.wait && Date.now() - d.t < 50 * DAY; }).slice(0, 24).map(function (d) { return '- ' + md(d.t) + ' ' + noT(d.title) + ' ' + koT(d.title) + ' (' + d.who + ')'; }) : null; };
    /** 오늘보다 앞선 M/D 에 (지남) 을 붙인다 — 지난 날짜를 "다음 생산" 이라고 했다. 여섯 달 넘게 앞서면 내년 것으로 본다 */
    var pastTag = function (v, now) { var n = new Date(now), T0 = +new Date(n.getFullYear(), n.getMonth(), n.getDate()); return String(v).replace(/(^|[^\d.\/\-A-Za-z])(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?![\d\/"″]|\s*\(지남)/g, function (z, a, m, d) { var t = +new Date(n.getFullYear(), m - 1, +d); return t < T0 && T0 - t < 180 * 864e5 ? z + '(지남)' : z; }); };
    if (typeof module !== 'undefined' && module.exports) module.exports.rel.pastTag = pastTag;
    /* 🗓 제품 회의에 들어가기 직전 — 결재·생산·시험·할 일·최근 글을 한 번에 */
    root._qaMeetMat9 = async function (q) {
        var keep = LAST, lim = function (p, ms) { return Promise.race([Promise.resolve(p).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, ms); })]); }, g = await lim(root._qaAllSourcesFor('모든 프로젝트'), 15000), W = prod(q).filter(function (w) { return w !== 'topper'; }), N = toks(q).n, one = function (v, n) { v = String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n) + '…' : v; };
        var F = ((g && g.srcs) || []).filter(function (s) { var f = String(s.file).toLowerCase(); return W.length && W.every(function (w) { return f.indexOf(w) >= 0; }) && (!N.length || N.some(function (n) { return new RegExp('(^|[^\\d.])0?' + n.replace('.', '\\.') + '(\\.0)?(?![\\d.])').test(f); })); }); if (!F.length) return '';
        var nm = F.map(function (s) { return String(s.file).replace(/\.json$/i, ''); }), codes = []; F.forEach(function (s) { var m = s.meta || {}; (JSON.stringify([m.KTKPN, m.models]).match(/(?<!\d)5\d{5}(?!\d)/g) || []).forEach(function (c) { if (codes.indexOf(c) < 0) codes.push(c); }); });
        var R = await Promise.all([lim(ecoAns(q, 'eco'), 20000), lim(root._pmAgent && root._pmAgent.todo ? root._pmAgent.todo({ max: 60 }) : null, 25000), lim(fixAns(q, myN()), 20000), lim(root._qaBoxLater9 ? root._qaBoxLater9(Date.now() - 14 * DAY) : null, 8000), lim(root._qaPlanTbl9 ? root._qaPlanTbl9() : null, 15000)]); LAST = keep; var PT = R[4] && R[4].t ? codes.map(function (c) { return R[4].R[c]; }).filter(Boolean).map(function (x) { return '- ' + x.no + ': 생산 ' + (x.prod || '안 적힘') + (x.prep && x.prep !== x.prod ? ' · 사전 조립 ' + x.prep : '') + (x.n ? ' · ' + x.n + '대' : '') + (x.note ? ' · ' + x.note : ''); }) : [];
        var T = ((R[1] && R[1].items) || []).filter(function (x) { var l = String(x.line).toLowerCase(); return codes.some(function (c) { return l.indexOf(c) >= 0; }) || W.length && W.every(function (w) { return l.indexOf(w) >= 0; }); }).map(function (x) { return one(x.line, 330); }), M = {}, K = function (x) { x = String(x || ''); var p; do { p = x; x = x.replace(/^\s*(re|fw|fwd|답장|전달|회신)\s*[:：]\s*/i, ''); } while (p !== x); return x.replace(/[\s>]+/g, '').toLowerCase().slice(0, 40); }, put = function (t, f, sj, x) { if (!(Date.now() - t < 100 * DAY) || PRIV_SJ.test(sj) || /jira/i.test(f) || root._qaOtherProd9 && root._qaOtherProd9(sj, nm)) return; var k = K(sj); if (!M[k] || M[k].t < t) M[k] = { t: t, f: f, sj: sj, x: x }; };
        F.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var b = String(m.body2000 || ''); try { b = root._qaMailOwn ? root._qaMailOwn(b) || b : b; } catch (e) { /* 그대로 */ } put(+new Date(String(m.date).replace(' ', 'T')), String(m.sender || ''), String(m.subject || ''), b); }); }); var hitP = function (z) { z = String(z).toLowerCase(); return codes.some(function (c) { return z.indexOf(c) >= 0; }) || W.every(function (w) { return z.indexOf(w) >= 0; }) && (!N.length || N.some(function (n) { return z.indexOf(n) >= 0; })); }; (R[3] || []).forEach(function (y) { if ((M[K(y.sj)] || hitP(y.sj)) && !/DOCTYPE/.test(y.c || '')) put(y.t, y.f || y.w || '', y.sj || '', y.c || ''); });
        var L = Object.keys(M).map(function (k) { return M[k]; }).sort(function (a, b) { return b.t - a.t; }), rc = L.filter(function (m) { return Date.now() - m.t < 30 * DAY; }), old = rc.length < 4; L = (old ? L : rc).slice(0, 14);
        return '[오늘] ' + md(Date.now()) + ' · [제품] ' + nm.join(', ') + ' ' + codes.join(', ') + '\n[이 제품의 할 일·생산 예정·출하 약속 — 앱이 정리한 것]\n' + pastTag(T.slice(0, 14).join('\n') || '- 없음', Date.now()) + '\n[이 제품의 생산 일정표' + (R[4] && R[4].t ? ' — ' + md(R[4].t) + ' ' + R[4].w + ' 님 메일' : '') + ']\n' + (PT.length ? pastTag(PT.join('\n'), Date.now()) : '- 일정표에 이 제품이 없음') + '\n[설계변경의 지금 상태 — 메일에 "올리겠다" 고 적혀 있어도 이 표가 맞다]\n' + one2(R[0]) + '\n[시험에서 나온 문제 — 아직 안 닫힌 것]\n' + one2(R[2]) + '\n[' + (old ? '최근 석 달' : '최근 한 달') + ' 메일 — 줄기마다 마지막 글, 새 것부터' + (old && L[0] ? '. 이 제품은 새 글이 드물다: 마지막 글이 ' + md(L[0].t) + ' 이다. 답에 그렇게 적어라' : '') + ']\n' + (L.map(function (m) { return '- ' + md(m.t) + ' ' + one(m.f, 24) + ' "' + one(m.sj, 80) + '": ' + pastTag(one(m.x, 380), Date.now()); }).join('\n') || '- 없음');
        function one2(v) { return v ? String(v).replace(/^🔖\s*/, '').slice(0, 3500) : '- 읽지 못함'; }
    };
    root._qaEcoOf9 = async function (nm) { var R = await ecoDocs(2); if (!R) return null; var H = R.L.filter(function (d) { return d.wait || d.who === nm; }); await ecoFill(H.filter(function (d) { return d.wait || d.who === nm; }).slice(0, 16)); return H.filter(function (d) { return d.who === nm || d.wait && d.turn === nm; }).slice(0, 8).map(function (d) { return '- ' + md(d.t) + ' ' + noT(d.title) + ' ' + koT(d.title) + ' · 올린 분 ' + d.who + ' · ' + (d.wait ? '결재 중' + (d.turn ? ', ' + d.turn + ' 님 차례' : '') : '결재 완료') + (d.b && /신뢰성\s*(시험)?\s*완료/.test(d.b.txt || '') ? ' · 문서에 "신뢰성 시험 완료" 라고 적힘(결과 보고서는 따로 확인)' : ''); }); };
    /* 편지함의 가장 새 글이 밖에서 온 물음이면 우리가 답할 차례다 — 옛 '완료' 문장이 맨 위에 나와 다 끝난 것처럼 읽혔다(2026-12-31) */
    var certTurn9 = function (L, me) { var S = (L || []).slice().sort(function (a, b) { return b.t - a.t; }), y = S[0]; if (!y || (me && String(y.w).indexOf(me) >= 0) || /kortek/i.test(String(y.f || ''))) return null; return /[?？]|(알려|회신|답변|확인|전달|제공|보내)\s*(을|를)?\s*(좀\s*)?(주시|주세|주십|부탁|요청|바랍)|could you|please|let me know/i.test(String(y.c)) && !/부재중|autoreply/i.test(y.c + (y.sj || '')) ? y : null; };
    if (typeof module !== 'undefined' && module.exports) module.exports.certTurn9 = certTurn9;
    /* 인증 답이 앱에 담긴 메일까지만 봐서 오늘 오간 성적서 글을 몰랐다 → 그 제품의 인증 메일과 같은 건(제목의 > 앞)으로 편지함에 더 온 글 */
    var certNews = async function (q, t) {
        var D9 = []; String(t || '').replace(/마지막 소식(?:은)? (\d{1,2})\/(\d{1,2})/g, function (z, a, b) { D9.push([z, a, b]); return z; }); var m = D9.sort(function (a, b) { return (b[1] - a[1]) || (b[2] - a[2]); })[0]; if (!m || !root._qaBoxLater9 || !root._qaSubjFam9) return t; try {
            var n = new Date(), last = +new Date(n.getFullYear() - (+m[1] > n.getMonth() + 1 ? 1 : 0), m[1] - 1, +m[2]) + DAY, sc = scopeOf(String(q).replace(/topper|토퍼|\b(tpr|mvd|tvd|btn)\b/gi, ' '), await root._qaAllSourcesFor('모든 프로젝트')), K = {};   /* 모델 이름은 프로젝트 파일 이름에 없다 */ if (!sc.named) return t;
            sc.F.forEach(function (s) { (s.gd || []).forEach(function (r) { var x = r && r._mailRaw, sj = x && !x.approval ? String(x.subject || '') : ''; if (/성적서|인증|\bUL\b|\bCB\b|CCC|시료/i.test(sj)) { var f = root._qaSubjFam9(sj); if (f) K[f] = 1; } }); });
            var bx = await Promise.race([root._qaBoxLater9(Math.max(last, Date.now() - 27 * DAY)), new Promise(function (z) { setTimeout(function () { z(null); }, 12000); })]), L = (bx || []).filter(function (y) { return y.t >= last && K[root._qaSubjFam9(y.sj)] && !/^\s*AUTOREPLY/i.test(y.sj); }).sort(function (a, b) { return b.t - a.t; }).filter(function (y, i, A) { var k = y.w + String(y.c).replace(/\s/g, '').slice(0, 50); return !A.slice(0, i).some(function (z) { return z.w + String(z.c).replace(/\s/g, '').slice(0, 50) === k; }); }).slice(0, 4); if (!L.length) return t;   /* 같은 글을 고쳐 여러 번 보낸 것은 한 번만 */
            var one = function (v) { v = String(v).split(/-{2,}\s*Original/i)[0].replace(/\s+/g, ' ').replace(/^\s*안녕하(세요|십니까)\s*[.!,]?\s*/, '').trim(); return v.length > 170 ? v.slice(0, 170) + '…' : v; };
            var tn = certTurn9(L, (root.getActiveUserName && root.getActiveUserName()) || ''), top9 = tn ? '\n\n👉 **우리가 답할 차례로 보입니다** — ' + md(tn.t) + ' ' + tn.w + ' 님이 묻고, 그 뒤 우리가 쓴 답은 편지함에서 못 찾았습니다. 답이 가야 시험이나 인증이 이어질 수 있습니다' : '';
            return t.replace(/마지막 소식은 \d{1,2}\/\d{1,2}/, '마지막 소식은 ' + md(L[0].t)).replace(/\n/, top9.replace(/\$/g, '$$$$') + '\n\n**📬 편지함에 더 온 글**\n' + L.map(function (y) { return '- ' + md(y.t) + ' ' + y.w + ': "' + one(y.c) + '"'; }).join('\n').replace(/\$/g, '$$$$') + '\n');
        } catch (e) { return t; }
    };
    /* "○○ 인증 뭐 남았어" 답(js/109)도 앱에 담긴 메일까지만 본다 → 같은 건으로 편지함에 더 온 글을 첫 줄 아래에 */
    setTimeout(function () { var h0 = root._qaCertStage; if (typeof h0 !== 'function' || h0._cn9) return; var h = async function (q) { var t = await h0.apply(this, arguments); return typeof t === 'string' && !/📬/.test(t) ? await certNews(q, t) : t; }; Object.keys(h0).forEach(function (k) { h[k] = h0[k]; }); h._cn9 = 1; root._qaCertStage = h; }, 0);
    root._qaRelAns9 = async function (q) {
        var fc = FORCE; if (fc && fc.row === 'turn') { FORCE = null; var wq = (LAST && LAST.rows || []).filter(function (d) { return d.wait; }); return '🔖 🔧 ' + (wq.length ? '**결재 중인 것은 ' + wq.length + '건입니다.**\n\n' + wq.map(function (d) { return '- ' + noT(d.title) + ' ' + koT(d.title) + ' — ' + (d.turn ? d.turn + ' 님 차례' : '차례를 읽지 못했습니다'); }).join('\n') : '**위 설계변경은 모두 결재가 끝났습니다.** 기다리는 분이 없습니다.'); } if (fc && fc.row != null) { FORCE = null; if (LAST && LAST.k === 'eco' && LAST.rows[fc.row]) await ecoFill([LAST.rows[fc.row]]); return LAST && LAST.rows && LAST.rows[fc.row] ? rowSay(LAST.rows[fc.row], fc.row) : null; }
        try { q = String((root._qaNorm && root._qaNorm(q)) || q); } catch (e) { /* 적은 그대로 */ } var k = FORCE && FORCE.k || kindOf(q), D = [], ok = 0, get = async function (u) { return await (await fetch(G + u)).json(); }; FORCE = null; if (!k) return null; if (k === 'fix') return await fixAns(q, myN()); if (k === 'cert') return await certNews(q, await certAns(q)); if (k === 'plan') return await planAns(q); if (/^eco/.test(k)) return await ecoAns(q, k);
        var mail = Promise.race([Promise.resolve().then(function () { return root._qaAllSourcesFor('모든 프로젝트'); }), new Promise(function (r) { setTimeout(function () { r(null); }, 12000); })]).catch(function () { return null; });
        await Promise.all(['신뢰성', '완료 결과'].map(async function (w) { for (var i9 = 0; i9 < 2; i9++) { try { var j = await get('doclist?box=all&duration=6&limit=100&keyword=' + encodeURIComponent(w)); if (j && j.docs) { D = D.concat(j.docs); ok++; return; } } catch (e) { /* 앱을 막 켜면 한 번 못 읽을 때가 있다 — 한 번 더 */ } if (!i9) await new Promise(function (z) { setTimeout(z, 2000); }); } }));
        /* 내 문서함에 없는 남의 의뢰서는 검색에만 나온다 */
        await Promise.all(['신뢰성 검토', '신뢰성 시험 의뢰서', '완료 결과'].map(async function (w) { try { var j = await get('search?onlyApprovalForm=0&keyword=' + encodeURIComponent(w)); (j && j.items || []).forEach(function (x) { D.push({ id: x.id, draftedAt: x.at + 'T09:00', formName: pl(x.formName), title: pl(x.title), drafterName: pl(x.drafter), status: /COMPLETE/.test(x.status) ? '완료' : /PROGRESS/.test(x.status) ? '진행중' : String(x.status), currentUsers: [] }); }); } catch (e) { /* 문서함 것만으로 답한다 */ } }));
        if (!ok) return '🔖 🧪 **결재 문서를 읽지 못했습니다.** 시험 의뢰서를 못 봐서 답할 수 없습니다. 그룹웨어 연결을 확인하고 다시 물어 주세요.'; /* 빈 답을 주면 AI 가 다른 이야기로 대신 답했다 */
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
        var span = function (d) { return d.per ? md(d.per.a) + '~' + md(d.per.b) : '안 적힘'; }, pick = function (s) { return L.filter(function (d) { return d.st === s; }).sort(mineF); }, tail = function (d) { return [d.st === 'over' ? Math.round((now - d.per.b) / DAY - 0.5) + '일 지남' : '', apv(d)].filter(Boolean).join(' · ') || (/완료/.test(d.status) ? '결재 끝남' : '-'); };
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
        var dy = (/\[물은 주\]\s*([^\n]+)/.exec(t) || [])[1]; if (!dy) return null; var days = dy.split(/\s*,\s*/).map(function (x) { return x.trim(); }), key = days.map(function (x) { return x.split(' ')[0]; }), td = (/\[오늘\]\s*(\d+\/\d+)/.exec(t) || [])[1] || key[0], y0 = +td.split('/')[0], num = function (d) { var p = d.split('/'), m = +p[0]; if (m < y0 - 6) m += 12; else if (m > y0 + 6) m -= 12; /* 1월에 보는 12월은 지난달 */ return m * 100 + +p[1]; }, a = num(key[0]), b = num(key[key.length - 1]), on = {}, before = [], after = [], open = [], prep = '', D = '(\\d{1,2}\\/\\d{1,2})';
        key.forEach(function (k) { on[k] = []; });
        var put = function (d, s) { var n = num(d); if (on[d]) { if (on[d].indexOf(s) < 0) on[d].push(s); } else if (n < a) before.push({ n: n, s: d + ' ' + s }); else if (n > b && n < b + 110) after.push({ n: n, s: d + ' ' + s }); }, cut = function (s, n) { s = s.replace(/\*\*/g, '').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }, m;
        var ec = (t.split(/\n\[결재 중인 설계변경/)[1] || '').split(/\n\[/)[0].split('\n').filter(function (l) { return /^\|\s*\d+\s*\|/.test(l); }).map(function (l) { var c = l.split('|').map(function (x) { return x.trim(); }); return { no: c[2], ti: c[3], turn: c[6] }; });
        t.split(/\n\[이달 일정으로 적힌 것\]/)[0].split('\n').filter(function (l) { return /^- \[/.test(l); }).forEach(function (l) {
            if (/^- \[내 제품 생산 예정\]/.test(l)) {
                var no = (/\]\s*(\S+)/.exec(l) || [])[1], pr = new RegExp('생산 \\*\\*' + D).exec(l), pp = new RegExp('사전 조립·검토 ' + D).exec(l), first = (/(\d+대) 먼저/.exec(l) || [])[1]; if (!pr) return;
                if (pp) { put(pp[1], no + ' 사전 조립·검토 (예정)'); if (num(pp[1]) >= num(td) && (!prep || num(pp[1]) < num(prep))) prep = pp[1]; } var f1 = new RegExp('\\d+대 먼저 ' + D).exec(l), gone = f1 && num(f1[1]) < num(pr[1]) && num(f1[1]) < num(td);   // 먼저 만드는 물량은 이미 지났다
                if (!gone) put(pr[1], no + ' 생산 시작 (예정' + (first ? ', 먼저 ' + first : '') + ')'); if (!pp && num(pr[1]) >= num(td) && (!prep || num(pr[1]) < num(prep))) prep = pr[1];
                if ((m = new RegExp('(\\d+대) (?:잔량|이어서) ' + D).exec(l))) put(m[2], no + ' 나머지 ' + m[1] + ' 생산 (예정)'); return;
            }
            if (/^- \[고객에게 말한 출하일\]/.test(l) && (m = new RegExp('\\]\\s*(.+?) \\([^)]*\\) (\\S+대) \\*\\*' + D + ' 출하').exec(l))) return put(m[3], '출하 약속: ' + m[1] + ' ' + m[2] + (/⚠️/.test(l) ? ' — ⚠️ 우리 생산일보다 앞섭니다' : ''));
            if (/^- \[시스템에 직접\]/.test(l)) { if ((m = new RegExp('\\*\\*' + D + ' (?:까지|기한 지남)\\*\\*').exec(l))) put(m[1], '까지: ' + cut(l.replace(/^- \[시스템에 직접\]\s*/, '').split(' · ')[0].replace(/의?\s*반납까지 \d+일 남\S*/, ' 반납'), 70) + (/연장 기안/.test(l) ? ' (계속 쓰시면 연장 기안)' : '')); else if ((m = /(\d+)번째/.exec(l))) open.push({ n: 2.5, s: '시스템에 직접: ' + cut(l.replace(/^- \[시스템에 직접\]\s*/, '').split(' · ')[0], 60) + ' (알림 ' + m[1] + '번째)' }); return; }
            if (/^- \[자리 비우는 동료가 맡긴 일\]/.test(l)) { var w = (/\]\s*\S+\s+(\S+) 님/.exec(l) || [])[1] || '동료'; (l.split(/첨부에 적힌 일[^:]*:\s*/)[1] || '').replace(/\(앱\s*안내[\s\S]*$/, '').split(' · ').forEach(function (z) { var ea = /^(\d{1,2})월 초\s+(.+)$/.exec(z.trim()); if (ea) { var h2 = ea[2].split(' — '), ed = +ea[1] + '/1'; if (num(ed) <= b && num(ed) + 9 >= a) open.push({ n: 1.2, s: w + ' 님이 맡긴 일(' + ea[1] + '월 초): ' + cut((h2[1] || h2[0]).replace(/^\d+월 초\s*/, ''), 70) }); return; } var q = new RegExp('^' + D + '(?: 또는 ' + D + ')?\\s+(.+)$').exec(z.trim()); if (!q) return; var hd = q[3].split(' — '), tx = w + ' 님이 맡긴 일: ' + (q[2] ? q[1] + ' 또는 ' + q[2] + ' ' : '') + cut((hd[0].length < 9 && hd[1] ? hd[0] + ' ' + hd[1] : hd[0]).replace(/^\d+\.\d+\s*(or|또는)\s*\d+\.\d+일?\s*/, ''), 60); put(q[1], tx); if (q[2] && on[q[2]]) put(q[2], tx); }); return; }
            if (/^- \[팀장님이 맡기신 일\]/.test(l)) { if (/아직 남은 일/.test(l)) return; var bq = /\]\s*(\S+) (\S+) 팀장님: "([\s\S]*?)"/.exec(l); if (bq) open.push({ n: 0.5, s: bq[1] + ' 팀장님이 맡기신 일: "' + cut(bq[3], 60) + '"' }); return; }
            if (/^- \[📌 기한 요청\]/.test(l)) { if ((m = new RegExp('기한 ' + D).exec(l))) put(m[1], '까지: ' + cut(l.replace(/^- \[📌 기한 요청\]\s*/, '').split(' · ')[0], 90)); return; }
            if (/^- \[✉️ 답장/.test(l)) {
                var who = (/부탁한 분 (\S+)/.exec(l) || [])[1] || '', sj = cut(l.replace(/^- \[[^\]]*\]\s*/, '').replace(/^(Fwd|FW|RE|Re)\s*:\s*/, '').split(' — ')[0], 60), away = new RegExp('✈️[^·]*?' + D + '~' + D).exec(l); if ((m = new RegExp('회사 마감 ' + D).exec(l))) return put(m[1], '까지: ' + who + ' 님이 부탁한 ' + sj + (/전표/.test(l.replace(sj, '')) && !/전표/.test(sj) ? ' — 전표처리' : ''));
                if (away && num(away[1]) >= num(td) && num(away[1]) <= b) return before.push({ n: num(away[1]), s: (num(away[1]) === num(td) ? '오늘 ' : away[1] + ' 전에 ') + who + ' 님께 답: ' + sj + (num(away[1]) === num(td) ? ' (오늘부터 자리 비움)' : ' (그날부터 자리 비움)') }); if ((m = new RegExp(D + ' (조립|생산)').exec(l)) && num(m[1]) <= b + 110) open.push({ n: 2, s: who + ' 님께 답: ' + sj + ' (' + m[1] + ' ' + m[2] + ' 앞)' }); return;
            }
            if (/^- \[🔏 고객 승인 확인\]/.test(l)) return open.push({ n: 1, s: '고객 승인 확인: ' + cut(l.replace(/^- \[[^\]]*\]\s*/, '').split(' — ')[0], 60) + ((m = /여쭤볼 분 (\S+)/.exec(l)) ? ' (' + m[1] + ' 님)' : '') });
            if (/^- \[⏰ 회신 요청[^\]]*\]/.test(l) && (m = /답을 기다리는 분 ([^·]+)/.exec(l))) { var bf = new RegExp('^- \\[⏰ 회신 요청 · ' + D + ' ([^\\]]*?)\\s*앞둔').exec(l), tx = m[1].trim() + ' 님 답 확인: ' + cut(l.replace(/^- \[[^\]]*\]\s*/, '').split(' · ')[0], 70); if (bf && num(bf[1]) >= a && num(bf[1]) <= b) before.push({ n: num(bf[1]) - 0.5, s: bf[1] + ' ' + bf[2] + ' 전에 ' + tx }); else open.push({ n: (bf ? 1.5 : 3) + open.length / 100, s: tx }); }
        });
        var by = function (x, y) { return x.n - y.n; }; var old = before.filter(function (x) { return x.n < num(td) && /님이 맡긴 일|^\S+ 까지: /.test(x.s); }).sort(by), seen = {}; old = old.filter(function (x) { var k = x.s.replace(/^\S+\s/, ''); if (seen[k]) return false; seen[k] = 1; return true; }); before = before.filter(function (x) { return !(x.n < num(td) && /님이 맡긴 일|^\S+ 까지: /.test(x.s)); }); return { past: function (k) { return num(k) < num(td); }, days: days, key: key, on: on, old: old, before: before.sort(by), after: after.sort(by), open: open.sort(by), eco: ec, prep: prep };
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
        var jd = /^(?:나\s*|내\s*|나의\s*)?(이번|금|다음|차)\s*주\s*(?:내\s*|나의\s*)?(?:주간\s*)?(?:일정|스케줄|스케쥴|계획)(?:은|이|을|표)?\s*(?:좀\s*)?(?:뭐\s*(?:야|있어|있지|있나|예요)|어떻게\s*(?:돼|되|됐)\S*|알려\s*(?:줘|주세요)|보여\s*(?:줘|주세요)|정리\s*해?\s*줘?|말해\s*줘)?\s*[?？.!]*$/.exec(String(s).trim()); if (jd) return /다음|차/.test(jd[1]) ? '다음' : '이번';
        var z = s.replace(/[?!.~,]/g, ' ').trim(), w = '', m; if (!/계획|할\s*(일|거|것)|뭐\s*부터/.test(z) || !/세워|세우|짜\s*(줘|봐|자)|잡아|만들|정리|알려|뭐\s*부터/.test(z)) return '';
        var cut = function (re) { m = re.exec(z); if (!m) return false; z = z.replace(m[0], ' '); return true; };
        if (cut(/(\d{1,2})\s*월\s*(첫|둘|셋|넷|[1-5])\s*(?:번)?\s*(?:째)?\s*(?:주차|주)(?![가-힣]*\s*(?:연속|동안))/)) w = +m[1] + '월 ' + (({ '첫': 1, '둘': 2, '셋': 3, '넷': 4 })[m[2]] || m[2]) + '째 주 할 일'; else if (cut(/(?:새해|신년|내년)\s*(?:의\s*)?첫\s*(?:째)?\s*주/)) w = '1월 1째 주 할 일'; else if (cut(/(\d{1,2})\s*\/\s*(\d{1,2})\s*(?:일)?\s*(?:이\s*있는\s*)?주(?!문)/)) w = 'd' + m[1] + '/' + m[2]; else if (cut(/다음\s*주|차\s*주/)) w = '다음'; else if (cut(/이번\s*주|금\s*주/)) w = '이번'; else if (cut(/첫\s*(?:째)?\s*주/)) w = '첫'; else if (cut(/주간/)) w = '주간'; if (!w) return '';
        z = z.replace(/업무|일정|계획(서)?|할\s*(일|거|것)들?|해야|뭐\s*부터|할\s*지|하면|순서|세워|세우|짜\s*(줘|봐|자)|잡아|만들어?|정리|알려|좀|나의|내|한번|해\s*줘|해\s*봐|줘|봐|주세요|부탁해?|간단히|간단하게|자세히/g, ' ').replace(/(^|\s)(에|에는|의|을|를|은|는|로|고|자|해|할|도)(?=\s|$)/g, ' ').replace(/\s+/g, ''); return z ? '' : w;
    };
    var weekAsk = function (q) {
        var s = String(q || '').trim(), n = /(\d{1,2})\s*월\s*(첫|둘|셋|넷|[1-5])\s*(?:번)?\s*(?:째)?\s*(?:주차|주)(?![가-힣]*\s*(?:연속|동안))/.exec(s); if (s.length > 40 || !(n || /(이번|금|다음|차)\s*주(?!말)/.test(s)) || !/날짜\s*(별|순)|요일\s*(별|순)|하루\s*씩/.test(s) || !/할\s*(일|꺼|거)|해야|계획|일정|업무|스케줄|스케쥴/.test(s) || /메일|팀|고객|보고|생산\s*일정|초안|회의|출하|프로젝트/.test(s)) return plain(s);
        return n ? +n[1] + '월 ' + (({ '첫': 1, '둘': 2, '셋': 3, '넷': 4 })[n[2]] || n[2]) + '째 주 할 일' : /다음|차\s*주/.test(s) ? '다음' : '이번';
    };
    /** 회의에서 내가 하기로 한 일을 주간 표에 — 기한이 그 주면 그 날, 지났으면 확인할 것, 없으면 '날짜는 없지만' 맨 위. t0 = 오늘 0시 */
    var weekDec = function (W, L, t0) {
        (L || []).filter(function (x) { return x && x.kind === 'dec'; }).reverse().forEach(function (x) {
            var d = x.due ? new Date(+x.due) : null, k = d && (d.getMonth() + 1) + '/' + d.getDate(), sh = String(x.short || x.sj || '').replace(/\s+/g, ' ').trim(), s = (/^적어 둔 할 일/.test(sh) ? '적어 둔 할 일: ' : '회의에서 하기로 한 일: ') + sh.replace(/^(적어 둔 할 일|회의에서 하기로 한 (것|일))\s*:\s*/, '').slice(0, 70); if (!s.split(': ')[1]) return;
            if (!d) W.open.unshift({ n: 0, s: s + ' (기한 안 정함)' }); else if (+d < t0) W.old.push({ n: 0, s: k + ' ' + s }); else if (W.on[k]) { if (W.on[k].indexOf(s) < 0) W.on[k].push(s); } else if (W.days && W.key && +d < W.lo) W.before.push({ n: 0, s: k + ' ' + s }); else W.after.push({ n: 0, s: k + ' ' + s });
        }); return W;
    };
    /** 그 주 전에 할 것 가운데 날짜가 이미 지난 것은 '지난 것'으로 — 나흘 지난 조립을 먼저 할 것이라 했다 */
    var weekLate9 = function (W, t0) { var y = new Date(t0).getFullYear(), m0 = new Date(t0).getMonth(); W.before = (W.before || []).filter(function (x) { var m = /^(\d{1,2})\/(\d{1,2})(?!\d)/.exec(String(x.s || '')); if (!m) return true; var d = +new Date(y - (+m[1] - 1 > m0 + 5 ? 1 : 0) + (+m[1] - 1 < m0 - 6 ? 1 : 0), m[1] - 1, +m[2]); if (d >= t0) return true; W.old.push(x); return false; }); return W; };
    /** 전 주에 시작해 이 주까지 이어지는 생산 — v = '1/15~18' 같은 글, days = ['1/18', …] → 이 주에 걸린 [첫날, 끝날] | null. 앞 주에 시작한 것만 */
    var weekRun9 = function (v, days) { var R = null; String(v || '').replace(/(\d{1,2})\/(\d{1,2})\s*~\s*(?:(\d{1,2})\/)?(\d{1,2})/g, function (z, m, d, m2, d2) { var k = function (x) { var p = x.split('/'); return (+p[0] < 3 && +m > 10 ? +p[0] + 12 : +p[0]) * 100 + +p[1]; }, a = +m * 100 + +d, b = k((m2 || m) + '/' + d2), H = days.filter(function (x) { return k(x) >= a && k(x) <= b; }); if (H.length && k(days[0]) > a) R = [H[0], (m2 || m) + '/' + (+d2)]; return z; }); return R; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.weekLate9 = weekLate9; module.exports.weekRun9 = weekRun9; module.exports.weekDec = weekDec; module.exports.weekOf = weekOf; module.exports.weekEv = weekEv; module.exports.weekAsk = weekAsk; return; }
    var ASK = null; root._qaWeekAns9 = async function () {
        var t = '', wd = root._qaWeekDays9(ASK || '', new Date()), iso = function (x) { var d = new Date(x); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }, EV = fetch('http://127.0.0.1:5000/gw/events?from=' + iso(wd[0]) + '&to=' + iso(wd[4])).then(function (r) { return r.json(); }).then(function (j) { return j && j.ok ? j.events : null; }).catch(function () { return null; }); try { root._pmAgent.todo({ max: 60 }).catch(function () { /* 아래에서 다시 */ }); } catch (e) { /* 없이 */ } /* 같은 결과를 나눠 쓴다 — 차례로 기다리지 않게 먼저 시작만 */ var DC = Promise.race([Promise.resolve(root._qaMakeMat9 ? root._qaMakeMat9('생산 자료') : '').then(function () { return (root._qaMakeDocs9 || {}).rows; }).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, 22000); })]); root._qaMa9 = { k: 'wplan', q: ASK || '' }; try { t = String(await root._qaMinAsk9(ASK || '') || ''); } catch (e) { t = ''; } try { /* 재료 글은 긴 줄을 자른다 — 맡긴 일은 원래 줄로 */ var cv = ((await root._pmAgent.todo()).items || []).filter(function (x) { return x.kind === 'cover'; }).map(function (x) { return x.line; }); if (cv.length) t = t.split('\n').filter(function (l) { return !/^- \[자리 비우는 동료가 맡긴 일\]/.test(l); }).join('\n').replace(/\n\[이달 일정으로 적힌 것\]|$/, function (z) { return '\n' + cv.join('\n') + z; }); } catch (e) { /* 잘린 줄로 */ } var W = weekOf(t), hol = {}; if (W) { var ys = function (k) { var p = k.split('/'), n = new Date(), y = n.getFullYear() + (+p[0] < n.getMonth() - 5 ? 1 : 0); return y + '-' + ('0' + p[0]).slice(-2) + '-' + ('0' + p[1]).slice(-2); }; W.key.forEach(function (k) { try { hol[k] = !!(root.isHoliday && root.isHoliday(ys(k))); } catch (e) { hol[k] = false; } }); weekEv(W, await Promise.race([EV, new Promise(function (r) { setTimeout(function () { r(null); }, 3000); })])); } if (!W) return '🔖 🗓 일정 자료를 읽지 못했습니다. 잠시 뒤 다시 물어 주세요.';
        try { /* 내 시간연차 — 그룹웨어 일정에는 없고 안내 메일에만 날짜가 있다 */ ((await root._qaBoxLater9(+wd[0] - 21 * 864e5)) || []).forEach(function (y) { if (!/시간연차|연차/.test(y.sj) || !/사용일\s*사전\s*안내/.test(y.sj)) return; var m = /20\d\d년\s*(\d{1,2})월\s*(\d{1,2})일/.exec(y.c), k = m && +m[1] + '/' + +m[2], x = (/시간/.test(y.sj) ? '내 시간연차' : '내 연차') + ' (안내 메일 기준)'; if (k && W.on[k] && W.on[k].indexOf(x) < 0) W.on[k].unshift(x); }); } catch (e) { /* 없이 */ }
        try { if (W.prep) { var dr9 = (await DC) || [], sk9 = function (z) { return String(z || '').replace(/^\s*((re|fw|fwd|답장|전달|회신)\s*[:：]\s*)+/i, '').replace(/\s+/g, '').toLowerCase(); }, bx9 = dr9.some(function (g) { return g.like && g.like.length; }) ? await root._qaBoxLater9(+wd[0] - 21 * 864e5) || [] : [], me9 = root.getActiveUserName ? String(root.getActiveUserName() || '') : ''; dr9.forEach(function (g) { var l = (g.like || [])[0], y = l && bx9.filter(function (b) { return b.t > l.at + 6e4 && sk9(b.sj) === sk9(l.sj) && b.w && String(b.w) !== me9 && String(l.by).indexOf(b.w) < 0; }).sort(function (a, b) { return b.t - a.t; })[0]; g.rep = y ? (new Date(y.t).getMonth() + 1) + '/' + new Date(y.t).getDate() + ' ' + y.w + ' 님' : ''; });   /* 그 글에 다른 분이 이미 답했으면 알린다 */ }
              if (W.prep) W.open = root._qaDocWeek9(dr9).slice(0, 3).concat(W.open);   /* 조립이 가까운 제품부터 */ } catch (e) { /* 자료 줄 없이 */ }
        try { var n9d = new Date(); W.lo = +wd[0]; weekDec(W, (await root._pmAgent.todo()).items, +new Date(n9d.getFullYear(), n9d.getMonth(), n9d.getDate())); if (root._pmAgent.pastShips) (await root._pmAgent.pastShips()).forEach(function (x) { if (x.n < n9d) W.old.unshift({ n: 0, s: x.d + ' 출하하기로 한 ' + x.s + (x.plan ? ' (' + x.plan + ')' : '') }); }); } catch (e) { /* 약속 줄 없이 */ }
        try { var n8 = new Date(), t8 = +new Date(n8.getFullYear(), n8.getMonth(), n8.getDate()); weekLate9(W, t8); var g8 = await root._qaSourcesFor('모든 프로젝트 업무'), my8 = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', C8 = {}; ((g8 && g8.srcs) || []).forEach(function (s) { if (!my8 || String((s.meta || {}).프로젝트담당자 || '').indexOf(my8) < 0) return; (((s.open ? root.tabData : s.td) || {}).projectModels || []).forEach(function (m) { var c = String(m.KTKPN || '').slice(0, 6); if (/^\d{6}$/.test(c)) C8[c] = 1; }); }); var T8 = ((await root._qaPlanTbl9()) || {}).R || {}; Object.keys(T8).forEach(function (c) { var o = T8[c]; if (!C8[c] || o.old) return; var h = weekRun9(o.prod, W.key) || weekRun9(o.note, W.key), k = h && W.on[h[0]] && (W.past(h[0]) ? W.key.filter(function (z) { return !W.past(z); })[0] : h[0]); if (h && k && W.on[k] && !W.on[k].some(function (z) { return String(z.s || z).indexOf(c) >= 0 && /생산/.test(String(z.s || z)); })) W.on[k].push(c + ' ' + String(o.name).replace(/"/g, '″') + ' 생산 이어짐 (' + h[1] + ' 까지, 예정)'); }); } catch (e) { /* 이어지는 생산 없이 */ }
        var li = function (L, n) { return L.slice(0, n).map(function (x) { return '- ' + (x.s || x); }).join('\n') + (L.length > n ? '\n- 그 밖에 ' + (L.length - n) + '건' : ''); }, any = W.key.some(function (k) { return W.on[k].length; }), ec = W.prep && W.eco.length;
        var k0 = W.key.filter(function (k) { return !W.past(k); })[0] || W.key[0], off = ''; try { off = root._qaWeekOff9 ? await root._qaWeekOff9(+wd[0], +wd[4], t) : ''; } catch (e) { off = ''; }
        return '🔖 🗓 **' + k0 + '~' + W.key[W.key.length - 1] + ' 할 일' + (ec ? ' — 가장 급한 것은 설계변경 ' + W.eco.length + '건의 결재입니다**\n\n' + W.prep + ' 조립·생산 전에 끝나야 합니다.\n' + W.eco.slice(0, 6).map(function (e) { return '- ' + e.no + ' ' + e.ti.replace(/^GAME[_>\s]*/, '') + ' — ' + (e.turn ? e.turn + ' 님 차례' : '차례를 읽지 못함'); }).join('\n') : any ? '**' : ' — 날짜가 정해진 일은 찾지 못했습니다**') +
            (off ? '\n\n**이 주에 자리를 비우는 분**\n' + off : '') + (W.old.length ? '\n\n**날짜가 지난 것 — 됐는지 확인하세요**\n' + li(W.old, 5) : '') + (W.before.length ? '\n\n**' + (+wd[0] <= Date.now() ? '먼저 할 것' : '그 주 전에') + '**\n' + li(W.before, 5) : '') + '\n\n' + W.days.map(function (d, i) { if (W.past(W.key[i])) return ''; return '**' + d + '**\n' + (W.on[W.key[i]].length ? li(W.on[W.key[i]], 8) : hol[W.key[i]] ? '- 휴일' : '- 정해진 일 없음'); }).filter(Boolean).join('\n\n') + (W.open.length ? '\n\n**날짜는 없지만 그 주에 볼 것**\n' + li(W.open, 9) : '') + (W.after.length ? '\n\n**그 다음에 오는 것**\n' + li(W.after, 8) : '') + '\n\n메일과 결재에 적힌 날짜를 그대로 놓은 것입니다. 생산일은 예정이라 바뀔 수 있습니다.' + (W.before.some(function (x) { return /(조립|생산)\S* 전에/.test(x.s || ''); }) ? ' "조립·생산 전에"는 메일에 적힌 기한이 아니라 생산일에 맞춰 잡은 때입니다.' : '') + (off ? ' 자리를 비우는 분은 메일에 본인이 적은 것만입니다.' : '') + (W.noEv ? ' 그룹웨어 일정은 이번에 읽지 못해 회의가 빠졌을 수 있습니다.' : '');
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
        if (/전화(가|를)?\s*(왔|와서|와\s*있|받았|받는)/.test(String(q || '')) && /언제|출하|나가|납기/.test(String(q || ''))) return ''; /* 걸려 온 전화에 날짜로 답하는 일 — 내가 걸 전화의 준비가 아니다(js/146 이 답한다) */
        var s = String(q || '').trim(), N = []; if (s.length > 50 || /메일\s*(써|작성|보내)|초안|글로|써\s*(줘|주)|언제\s*(통화|전화|만나)|예약|약속|번호|일정\s*잡/.test(s)) return ''; s.replace(/([가-힣]{2,4}?)\s*(?:책임|매니저|팀장|파트장|선임|수석|부장|과장)?\s*님/g, function (z, n) { if (!/^(고객|팀장|책임|담당|선생|사장|매니저|부장|대표)$/.test(n) && N.indexOf(n) < 0) N.push(n); return z; }); if (!N.length) { var vn = /(?:^|\s)((?:[가-힣]{1,3}\s){2,3}[가-힣]{1,3})\s*님/.exec(s), en = /(?:^|\s)([A-Za-z][a-z]{1,}\s+[A-Z][A-Za-z]{1,})\s*(?:님|씨|이랑|랑|하고|한테|께|에게|과|와)/.exec(s); if (vn && vn[1].split(' ').some(function (w) { return w.length === 1; }) && !/우리|저희|이번|다음/.test(vn[1])) N.push(vn[1]); else if (en) { N.push(en[1]); s = s.replace(en[1], en[1] + '님').replace('님님', '님').replace('님 님', '님'); } } if (N.length !== 1) return '';
        return /통화|전화|콜\s|만나|미팅|얘기하|이야기하/.test(s) && /뭐|걸린|알아야|챙길|할\s*말|못\s*준|물어/.test(s) || /님\s*(한테|께|에게)\s*(뭐\s*)?(물어\s*볼|여쭤\s*볼|여쭐|확인할)\s*(거|것|게|일|내용)?/.test(s) || /님\s*(한테|께|에게)\s*(뭐|뭘|무엇을?)\s*(를\s*)?(확인해야|물어\s*봐야|여쭤\s*봐야|확인하면|물어보면|여쭤보면)/.test(s) ? N[0] : '';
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
        var n = callAsk(q); if (!n) return ''; var from = Date.now() - 45 * DAY, nk = n.replace(/\s/g, '').toLowerCase(), isN = function (x) { return String(x).replace(/\s/g, '').toLowerCase().indexOf(nk) >= 0; }, meId = String((root._qaMailId9 && root._qaMailId9(root._appUserKey || root._nasAccount || '')) || '').toLowerCase(), R = await Promise.all([lim(root._pmAgent && root._pmAgent.todo ? root._pmAgent.todo({ max: 60 }) : null, 25000), lim(root._qaEcoOf9 ? root._qaEcoOf9(n) : null, 15000), lim(root._qaAllSourcesFor('모든 프로젝트'), 15000), lim(root._qaBoxLater9 ? root._qaBoxLater9(Date.now() - 21 * DAY) : null, 8000), lim(root._qaEcoTitles9 ? root._qaEcoTitles9() : null, 15000), lim(root._qaWaitDocs9 ? root._qaWaitDocs9() : null, 12000)]), ok0 = !!(R[0] && R[0].ok !== false), none = ok0 ? '- 없음' : '- 읽지 못함(없다는 뜻이 아니다)', T = sides(((R[0] && R[0].items) || []).map(function (x) { if (!x.ecos) return x; var E = x.ecos.filter(function (e) { return e.who === n || (e.turn || []).indexOf(n) >= 0; }); return E.length ? { kind: x.kind, line: '- [📋 결재 중인 설계변경] ' + E.map(function (e) { return e.no + ' ' + cl(e.title, 60) + ' · 올린 분 ' + e.who + ' · 지금 차례 ' + (e.turn || []).join(', '); }).join(' / ') + ' · 여쭤볼 분 ' + n + (/생산 (\d+\/\d+)/.test(x.line) ? ' · 생산 ' + RegExp.$1 + ' 전에 끝나야 함' : '') } : { kind: '', line: '' }; }), n), M = [], had = {};
        var bad = PRIV_SJ, put = function (t, f, to, sj, x) { if (!(t >= from) || bad.test(sj) || /jira/i.test(f) || root.QA_PRIVATE_SENDER && root.QA_PRIVATE_SENDER.test(f)) return; var k = Math.round(t / 6e4) + cl(sj, 200).replace(/\W/g, '').slice(-20); if (had[k]) return; had[k] = 1; M.push({ t: t, f: String(f), to: String(to), sj: sj, x: x, k: THK(sj) }); }, own = function (b) { try { return root._qaMailOwn ? root._qaMailOwn(b) || b : b; } catch (e) { return b; } };
        var each = function (m) { if (m && !m.approval && m.date) put(+new Date(String(m.date).replace(' ', 'T')), m.sender || '', (m.to || '') + ' ' + (m.cc || ''), m.subject || '', own(String(m.body2000 || ''))); }; ((R[2] && R[2].srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { each(r && r._mailRaw); }); }); try { var C = (root._qaCards ? root._qaCards() : root.TaskInbox.load()); (Array.isArray(C) ? C : C.items || []).forEach(function (c) { each(c && c.mailRaw); }); } catch (e) { /* 보관함 없이 */ }
        (R[3] || []).forEach(function (y) { if (!/DOCTYPE/.test(y.c || '')) put(y.t, y.f || y.w || '', y.to || '', y.sj || '', y.c || ''); }); M.sort(function (a, b) { return b.t - a.t; }); var tw = twins(M, n), tk = Object.keys(tw); if (tk.length > 1) {
            var bk = []; try { bk = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; bk = Array.isArray(bk) ? bk : bk.rows || []; } catch (e) { bk = []; } var dp = function (a) { var r = bk.filter(function (x) { return JSON.stringify(x).toLowerCase().indexOf(a + '@') >= 0; })[0] || {}; return [r.dept, r.position || r.title || r.rank].filter(Boolean).join(' '); }, hit = tk.filter(function (a) { var z = dp(a), w = (/(개발\s*\d팀|영업\s*\d?팀|구매|품질|생산|기구|회로)/.exec(q) || [])[1]; return /팀장/.test(q) && /팀장/.test(z) || w && z.replace(/\s/g, '').indexOf(w.replace(/\s/g, '')) >= 0; });
            if (TWIN && TWIN.pick && tk.indexOf(TWIN.pick) >= 0) hit = [TWIN.pick]; if (hit.length !== 1) TWIN = { at: Date.now(), q: String(q), ads: tk, says: tk.map(function (a) { return dp(a); }) }; else TWIN = null;
            if (hit.length !== 1) return '[같은 이름의 분이 ' + tk.length + '명] ' + n + '\n' + tk.map(function (a) { var m = tw[a][0]; return '- ' + (dp(a) || m.f.replace(/<.*/, '').trim()) + ' (메일 ' + a + ') · 최근 글 ' + md(m.t) + ' "' + cl(m.sj, 60) + '"'; }).join('\n') + '\n[지시] 다른 것은 적지 말고, 어느 분인지만 위 두 줄로 되물어라'; M = M.filter(function (m) { return m.f.toLowerCase().indexOf(hit[0] + '@') >= 0 || !isN(m.f) && m.to.toLowerCase().indexOf(hit[0] + '@') >= 0; });
        }
        var A = M.filter(function (m) { return isN(m.f); }), B = M.filter(function (m) { return !isN(m.f) && isN(m.to); }), li = function (L, k) { return L.slice(0, k).join('\n') || '- 없음'; }, ME = root.getActiveUserName ? root.getActiveUserName() : '', rel = function (m) { var z = (m.to + ' ' + m.f).toLowerCase(); return meId && z.indexOf(meId + '@') >= 0 || ME && z.indexOf(ME) >= 0 ? '' : ' 〔받는 사람·참조에 내가 없음 — 내 일이 아니다〕'; }, aft = function (m) { var y = M.filter(function (o) { return o.t > m.t + 6e4 && o.k === m.k && o !== m; })[0]; return y && !(isN(y.f) && isN(m.f)) ? ' 〔그 뒤 ' + md(y.t) + ' ' + cl(y.f, 20) + ': ' + cl(y.x, 160) + '〕' : ''; }, seenT = {}, top = function (L) { return L.filter(function (m) { var c = seenT[m.k + isN(m.f)] = (seenT[m.k + isN(m.f)] || 0) + 1; return c <= 2; }); };
        return '[그분] ' + n + ' 님\n[내가 그분께 드려야 하는 것 — 그분이 나에게 부탁했거나 맡겼고, 내 답이나 끝났다는 글을 못 찾은 것]\n' + (li(T.give, 8) === '- 없음' ? none : li(T.give, 8)) + '\n[그분께 받아야 하는 것 — 내가 그분께 부탁했고 그분의 답을 기다리는 것]\n' + (li(T.get, 8) === '- 없음' ? none : li(T.get, 8)) + '\n[그분이 나오는 다른 할 일 — 내 일이 아닌 것이 섞여 있다]\n' + li(T.etc, 5) + '\n[그분이 올렸거나 그분 차례인 설계변경]\n' + (R[1] ? li(R[1], 8) : '- 읽지 못함') + (R[4] && R[4].length ? '\n[최근 결재가 끝난 설계변경 — 글에 나온 일이 여기 있으면 이미 끝난 것이다]\n' + li(R[4], 20) : '') + (R[5] ? '\n[지금 그분 차례인 결재 문서 — 결재함에서 방금 읽음. 내 제품 것이거나 내 팀이 올린 것이면 확인할 것에 꼭 넣어라]\n' + (R[5].filter(function (d) { return isN(d.turn); }).slice(0, 8).map(function (d) { return '- ' + md(d.t) + ' ' + cl(d.title, 90) + ' (' + d.form + ') · 올린 분 ' + d.who + (d.turn.trim().split(/[\s,]+/).length > 1 ? ' · 함께 볼 분 ' + d.turn.trim() : ''); }).join('\n') || '- 없음') : '') + '\n[그분이 쓴 최근 글 — 새 것부터. 같은 일이면 가장 위의 글이 지금 상태다]\n' + (A.length ? '' : '- 최근 45일에 없음' + (function () { var z = 0; ((R[2] && R[2].srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (m && isN(m.sender) && !/jira/i.test(m.sender)) z = Math.max(z, +new Date(String(m.date).replace(' ', 'T')) || 0); }); }); return z ? '. 마지막 글은 ' + md(z) + ' 이다(답에 적어라)' : ''; })() + '\n') + li(top(A).slice(0, 14).map(function (m) { return '- ' + md(m.t) + ' "' + cl(m.sj, 80) + '" → ' + cl(m.to, 50) + ': ' + cl(m.x, 420) + aft(m) + rel(m); }), 14) + '\n[다른 분이 그분께 보낸 최근 글]\n' + li(top(B).slice(0, 10).map(function (m) { return '- ' + md(m.t) + ' ' + cl(m.f, 24) + ' "' + cl(m.sj, 70) + '": ' + cl(m.x, 260) + aft(m) + rel(m); }), 10) + (R[0] ? '' : '\n[알림] 할 일 목록을 이번에 읽지 못했다. 드릴 것이나 받을 것이 "없다" 고 쓰지 말고, 첫 줄 바로 아래에 "할 일 목록을 다 읽지 못했으니 잠시 뒤 다시 물어 주세요" 라고 적은 뒤 아래 글에서 확인되는 것만 적어라');
    };
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { try { if (callAsk(q)) return false; } catch (e) { /* 그대로 */ } return sy.apply(this, arguments); };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var n = ''; if (TWIN && !TWIN.pick && Date.now() - TWIN.at < 6e5) { var pi = pickTwin(q, TWIN.says); if (pi >= 0) { TWIN.pick = TWIN.ads[pi]; q = TWIN.q; } } try { n = callAsk(q); } catch (e) { n = ''; } if (n) return { agent: 1, q: String(q) + ' — ' + n + ' 님과 이야기하기 직전이다. 아래 재료만 보고 조회 없이 바로 답하라. 첫 줄은 가장 먼저 꺼낼 말 하나. 그다음 **드릴 것**(그분이 나에게 부탁했거나 맡긴 것)과 **받을 것·여쭐 것**(내가 그분께 부탁했거나 기다리는 것)으로 나눠 가까운 날짜부터 합쳐서 일곱 가지까지, 한 가지에 한두 줄로 날짜와 함께 적어라. 재료에 적힌 방향을 뒤집지 마라. 한쪽이 비었으면 없다고 한 줄. 같은 일은 가장 새 글을 지금 상태로 적고, 결재 완료인 것을 남은 일로 적지 마라. 〔내 일이 아니다〕 가 붙은 것은 드릴 것·받을 것에 넣지 말고 마지막 **참고** 에 누구와 누구 사이의 일인지 적어 두 줄까지만. 〔그 뒤 …〕 에 답이 왔거나 최근 끝난 설계변경에 있는 일은 끝난 것이니 빼라. 재료에 없는 것은 짐작하지 마라. 되묻는 말로 끝내지 마라.\n⟦바로답:_qaPersonMat9⟧' }; var r = o.apply(this, arguments); var mk = ''; try { mk = root._qaMakeAsk9 ? root._qaMakeAsk9(q) || root._qaMakeAsk9(root._qaNorm ? root._qaNorm(q) : q) : ''; } catch (e) { mk = ''; } if (mk === 'bom' && root._qaBomChg9) return { direct: '_qaBomChg9', q: String(q) }; if (mk && !(r && r.direct) && root._qaMakeMat9) return { agent: 1, q: String((r && r.q) || q).split(' — ')[0] + ' — 아래 재료만 보고 조회 없이 바로 답하라. ' + (mk === 'bom' ? '첫 줄은 바뀐 것이 몇 가지이고 결재가 끝났는지. 그다음 바뀐 부품마다 한 줄: 옛 번호 → 새 번호(또는 추가), 무엇인지, 까닭, 설계변경 번호와 결재 상태. 물은 제품에 해당하는 것만 적고, 다른 제품에만 드는 것은 빼라. 아직 결재 중인 것은 "아직 반영 전" 으로 따로 묶어라. ' : '첫 줄은 물은 것의 답 하나와 다음 생산일. 제품이 여럿이면 어느 제품을 두고 답하는지 밝혀라. 사람을 물으면 VINA 분과 한국의 담당을 나눠 무슨 일로 연락할 분인지 적어라. ' + (/서류|자료|파일|도면|시방서/.test(q) ? '첫 줄은 **보낸 메일을 찾지 못한 자료가 무엇인지**(없으면 다 찾았다고). 요청받은 자료를 하나도 빼지 말고 제품마다 보냄(날짜·보낸 분)과 찾지 못함으로 나눠 적어라. 하나라도 찾지 못했으면 다 보냈다고 하지 마라. 재료에 요청 글이 없으면 무엇을 요청받았는지 찾지 못했다고 첫 줄에 적어라. 자재·부품 이야기는 생산을 막는 것 한 줄만. ' : '') + '자재가 들어왔는지는 메일에 적힌 것만 말하고, 적히지 않은 것은 확인할 것으로 적어라. ') + '부품이 어느 제품에 드는지는 [부품 번호가 …] 의 표시로만 말하라. (지남) 이 붙은 날짜를 예정이라고 하지 마라. 재료에 없는 것은 짐작하지 마라. 16줄 안으로.\n⟦바로답:_qaMakeMat9⟧' }; if (r && r.direct === '_qaAgenda' && /들어가|직전|가기\s*전|가는데|앞두|전에/.test(q) && /알아야|챙길|뭐\s*(봐|챙)|준비/.test(q) && root._qaMeetMat9) return { agent: 1, q: String(r.q || q) + ' — 곧 이 제품 회의에 들어간다. 아래 재료만 보고 조회 없이 바로 답하라. 첫 줄은 회의에서 가장 먼저 정하거나 확인할 것 하나. 그다음 **정할 것·물을 것** 넷까지, **지금 상태**(다음 생산일, 결재, 안 닫힌 시험 문제) 네 줄까지, **받을 수 있는 질문** 셋까지와 그 답의 근거. 전체 18줄 안, 줄마다 날짜와 누구를 적어라. 결재 완료인 설계변경을 올릴 예정이나 남은 일로 적지 마라. 문제가 최근 글에서 풀렸으면 풀렸다고 적어라. 생산일은 예정이라고 적어라. (지남) 이 붙은 날짜는 다음 생산·예정·정할 것에 적지 마라. 꼭 필요하면 "지났고 결과를 적은 글은 못 찾음" 이라고 하라. 다음 생산은 생산 일정표에서 오늘 뒤의 것으로만 적고 제품 번호마다 한 줄. 정할 것이 완료된 설계변경의 제목과 같은 내용이면 이미 정해진 것으로 적어라. 메일 알림에 적힌 "진행 중" 은 그날의 상태일 뿐이니 지금 진행 중이라고 하지 마라. 재료에 없는 것은 짐작하지 말고, 되묻는 말로 끝내지 마라.\n⟦바로답:_qaMeetMat9⟧' }; return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 📨 "○○ 답장 왔나" · "○○ 매니저가 뭐 달래"(2026-12-30) — 최근 몇 통만 보거나 보낸이 이름을 다르게 적은 분(영문 이름·띄어 쓴 이름)을 못 찾아 "없다" 고 했다.
 *  주소록의 메일 아이디와 이름 둘 다로 편지함을 보고, 있는 그대로 새 것부터 보여 준다(AI 0회). */
(function (root) {
    /** 물음 → {n: 이름, k: 'ans'|'ask'} 또는 null */
    var whoAsk9 = function (q) {
        var s = String(q || '').trim(), l9 = s.length <= 28 && !/써\s*(줘|주)|초안|답장|고객/.test(s) && /^([가-힣]{2,5}?)\s*(?:책임|매니저|팀장|파트장|선임|수석|부장|과장|사원|이사|차장|대리)?\s*(?:님)?\s*(?:이|가|한테|한테서|께서)?\s*(?:(?:제일\s*|가장\s*)?(?:마지막|최근)(?:에|으로)?\s*(?:보낸\s*)?(?:메일|뭐\s*보냈)|메일\s*(?:언제|마지막)|언제\s*(?:마지막으로\s*)?메일\s*(?:을\s*)?(?:보냈|왔|줬|썼)|(?:요즘|최근에)?\s*뭐\s*보냈)/.exec(s); if (l9) return { n: l9[1], k: 'ans', last: 1 };
        if (s.length > 28 || /써\s*(줘|주)|보내\s*줘|초안|회의|결재|언제/.test(s)) return null;
        var m = /^([가-힣]{2,5}?)\s*(?:책임|매니저|팀장|파트장|선임|수석|부장|과장|사원|이사|차장|대리)?\s*(?:님)?\s*(?:한테|에게|께)?(?:서)?\s*(?:은|는|이|가)?\s*(?:답장|답|회신)\s*(?:이|은|을)?\s*(?:왔|온|있|했|줬|안\s*왔)/.exec(s); if (m) return { n: m[1], k: 'ans' };
        m = /^([가-힣]{2,5}?)\s*(?:책임|매니저|팀장|파트장|선임|수석|부장|과장|사원|이사|차장|대리)?\s*(?:님)?\s*(?:이|가|께서)\s*(?:나한테\s*|저한테\s*)?(?:뭐|무엇|뭘)\s*(?:를\s*)?(?:달래|달라|해\s*달|하래|부탁|요청|시켰|물어)/.exec(s); return m ? { n: m[1], k: 'ask' } : null;
    };
    /** 주소록에서 그 이름 — 띄어쓰기 없이, 앞부분만 맞아도(베트남 이름) 한 분일 때만 */
    var bookOf9 = function (B, n) {
        var k = String(n).replace(/\s/g, ''), E = (B || []).filter(function (a) { return a && a.name && a.email && String(a.name).replace(/\s/g, '') !== String(a.dept || '').replace(/\s/g, ''); }), nm = function (a) { return String(a.name).replace(/\s/g, ''); }, H = E.filter(function (a) { return nm(a) === k; }); if (!H.length && k.length >= 3) H = E.filter(function (a) { return nm(a).indexOf(k) === 0; }); if (!H.length && k.length === 2) H = E.filter(function (a) { return nm(a).length === 3 && nm(a).slice(1) === k; });   /* 성을 빼고 부른 이름 — 한 분일 때만 */
        var ids = {}; H.forEach(function (a) { ids[String(a.email).split('@')[0].toLowerCase()] = a; }); var K = Object.keys(ids); return K.length === 1 ? { id: K[0], name: ids[K[0]].name, dept: ids[K[0]].dept || '', en: H.map(function (a) { return String(a.nameEn || '').trim(); }).filter(Boolean) } : null;
    };
    /** 띄어 쓴 이름·영문 이름으로 시작하는 물음 → {n: 이름, id, name, en, rest: '가나다' 로 바꾼 물음}. 주소록에 없는 두 낱말 영문 이름은 id 없이 */
    var headOf9 = function (B, q) {
        var s = String(q || '').trim(), H = null; (B || []).forEach(function (a) { [a && a.name, a && a.nameEn].forEach(function (v) { v = String(v || '').trim().replace(/\s+/g, ' '); if ((!/\s/.test(v) && !/^[A-Z][a-z]{3,}$/.test(v)) || v.length < 4 || s.toLowerCase().indexOf(v.toLowerCase()) !== 0 || /[A-Za-z]/.test(s.charAt(v.length)) || (H && H.n.length >= v.length)) return; H = { n: v, a: a }; }); });
        if (H) { var b = H.a.email ? bookOf9(B, H.a.name) : null; return { n: H.n, id: b ? b.id : '', name: H.a.name, en: b ? b.en : [H.n], rest: '가나다' + s.slice(H.n.length) }; }
        var m = /^([A-Z][a-z]+\s[A-Z][a-z]+)(?![A-Za-z])/.exec(s); return m ? { n: m[1], id: '', name: m[1], en: [m[1]], rest: '가나다' + s.slice(m[1].length) } : null;
    };
    var GENBOX9 = /^(sales|info|admin|purchase|support|office|service|contact|marketing)$/;   // 회사가 같이 쓰는 계정 이름
    /** "○○ 언제 와" — 부재 글 [{a, b, w}](첫날 0시, 마지막 날 0시)와 오늘 → {now: 지금 부재, next: 다음 부재, back: 돌아오는 근무일, chain: 이어진 부재}.
        연차 뒤 주말을 끼고 출장이 이어지면 한 덩이로 본다 */
    var backOf9 = function (R, t, off) {
        var D = 864e5, L = (R || []).filter(function (x) { return x.b + D > t; }).sort(function (x, y) { return x.a - y.a; }), wd = function (d) { while (off(d)) d += D; return d; }; if (!L.length) return null;
        var C = [L[0]], e = L[0].b; for (var i = 1; i < L.length; i++) { if (L[i].a <= wd(e + D)) { C.push(L[i]); e = Math.max(e, L[i].b); } } return { now: L[0].a <= t, first: L[0].a, chain: C, back: wd(e + D) };
    };
    /** "휴가 중인 사람" · "1월 첫주 누구 없어" → 'now' | 'this' | 'next' | '첫주:<달>' | '' */
    var outAsk9 = function (q) {
        var s = String(q || '').trim(), mm = s.length <= 40 && !/신청|메일|써\s*(줘|주)|님/.test(s) && /출장|부재|휴가|연차|자리\S{0,2}\s*비/.test(s) && /일정|표|목록|정리|누구|누가|사람|명단|현황/.test(s) && /(\d{1,2})\s*월(?!\s*\d)|(다음|이번)\s*달/.exec(s);   /* 달로 묻는 말 — "1월 출장 일정표" 에 등록된 것이 없다며 빈 표를 그렸다(2026-12-31) */
        if (mm && !/[가-힣]{2,}/.test(s.replace(/\d{1,2}\s*월|(다음|이번)\s*달|출장|부재|휴가|연차|자리\S{0,2}|비[우워]\S*|비는|일정표?|목록|정리|명단|현황|누구|누가|사람|우리\s*팀?|팀원?|개발\S*팀|가는|가시는|있어\S*|있나|만들어|뽑아|알려|보여|줘|해|에는?|표로|표/g, ' ')))   return (mm[2] ? (mm[2] === '다음' ? '달:+1' : '달:0') : '달=' + mm[1]) + (/우리|팀/.test(s) ? ':팀' : '');
        if (s.length > 30 || /써\s*(줘|주)|메일|답|회신|결재|신청|대신|님|회의/.test(s) || !/누구|누가|사람|분/.test(s) || !/(휴가|연차|출장|부재|외근)\S{0,3}\s*(중|간|인|가는|쓰는|있|누)|(누구|누가)\s*(자리에?\s*)?(없|비)|자리\S{0,2}\s*(없|비)/.test(s)) return '';
        var m = /(\d{1,2})\s*월\s*(첫|1)\s*(째)?\s*주/.exec(s); if (m) return '첫주:' + m[1]; if (/\d/.test(s)) return ''; return /담\s*주|다음\s*주|차주/.test(s) ? 'next' : /이번\s*주|금주/.test(s) ? 'this' : /달|월/.test(s) ? '' : 'now';
    };
    /** "○○ 없으면 누구한테 물어봐" → 이름 */
    var subAsk9 = function (q) { var s = String(q || '').trim(), m = s.length <= 34 && !/써\s*(줘|주)/.test(s) && /^([가-힣]{2,5}?)\s*(?:책임|매니저|팀장|파트장|선임|수석|부장|과장|사원|이사|차장|대리)?\s*(?:님)?\s*(?:이|가)?\s*(?:없으면|없을\s*때|안\s*계시면|(?:휴가|출장|연차|부재)\S{0,2}\s*(?:때|중|동안|이면|면))\S{0,2}\s*(?:누구|누가)/.exec(s); return m ? m[1] : ''; };
    var backAsk9 = function (q) { var s = String(q || '').trim(); if (s.length > 24 || /답|메일|회신|써\s*(줘|주)|샘플|패널/.test(s)) return ''; var m = /^([가-힣]{2,5}?)\s*(?:책임|매니저|팀장|파트장|선임|수석|부장|과장|사원|이사|차장|대리)?\s*(?:님)?\s*(?:은|는|이|가)?\s*(?:언제\s*(?:와|오|돌아|복귀|나와|나오|출근)|(?:복귀|출근)\S{0,2}\s*언제|지금\s*(?:어디|있|자리)|자리에\s*있|오늘\s*(?:나와|출근|있|쉬))/.exec(s); return m ? m[1] : ''; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.outAsk9 = outAsk9; module.exports.subAsk9 = subAsk9; module.exports.backOf9 = backOf9; module.exports.backAsk9 = backAsk9; module.exports.headOf9 = headOf9; module.exports.whoAsk9 = whoAsk9; module.exports.bookOf9 = bookOf9; return; }
    var DAY = 864e5, hm = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }, thk = function (x) { x = String(x || ''); var p; do { p = x; x = x.replace(/^\s*(re|fw|fwd|답장|전달|회신)\s*[:：]\s*/i, ''); } while (p !== x); return x; }, one = function (v, n) { v = String(v || '').split(/-{2,}\s*Original/i)[0].replace(/\s+/g, ' ').replace(/^\s*안녕하(세요|십니까)\s*[.!,]?\s*/, '').trim(); return v.length > n ? v.slice(0, n) + '…' : v; }, W0 = null;
    root._qaWhoMail9 = async function () {
        var a = W0; if (!a) return null; var M = await Promise.race([root._qaBoxLater9 ? root._qaBoxLater9(Date.now() - 21 * DAY) : null, new Promise(function (z) { setTimeout(function () { z(null); }, 25000); })]); if (!M) return '🔖 📨 편지함을 이번에 읽지 못했습니다. ' + a.name + ' 님이 보낸 글이 없다는 뜻은 아닙니다. 잠시 뒤 다시 물어 주세요.';
        /* 편지함 목록에는 주소 없이 보이는 이름만 온다("Jun Kim") → 영문 이름과, 앱에 담긴 메일에서 그 주소가 쓴 이름들로 찾는다 */
        var AL = {}, sq = function (v) { return String(v || '').replace(/[\s"']/g, '').toLowerCase(); }; [a.name].concat(a.en || []).forEach(function (v) { if (sq(v).length > 2) AL[sq(v)] = 1; }); try { (((await root._qaAllSourcesFor('모든 프로젝트')) || {}).srcs || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, x = m && /^\s*"?([^"<]+?)"?\s*<([^>@]+)@/.exec(String(m.sender || '')); if (x && a.id && x[2].toLowerCase() === a.id && sq(x[1]).length > 2) AL[sq(x[1])] = 1; }); }); } catch (e) { /* 주소록 이름만으로 */ }
        var nk = a.name.replace(/\s/g, ''), me = String((root._qaMailId9 && root._qaMailId9(root._appUserKey || root._nasAccount || '')) || '').toLowerCase(), my = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', L = M.filter(function (y) { var f = String(y.f || '').toLowerCase(); return (a.id && f.indexOf(a.id + '@') >= 0 || AL[sq(y.f)] || f.replace(/\s/g, '').indexOf(nk) >= 0) && !/\(JIRA\)|JIRA 알림|AUTOREPLY/i.test(y.f + y.sj) && !/DOCTYPE/.test(y.c || ''); }).sort(function (x, y) { return y.t - x.t; });
        var gen = L.some(function (y) { return GENBOX9.test(sq(y.f)); }) ? '\n\n⚠️ 보낸이가 회사 공용 계정 이름(' + L.filter(function (y) { return GENBOX9.test(sq(y.f)); })[0].f + ')인 글이 들어 있습니다. 다른 회사의 같은 이름 계정일 수 있으니 내용으로 확인해 주세요.' : '';
        if (!L.length) return '🔖 📨 **최근 3주 편지함에서 ' + a.name + ' 님 이름으로 온 메일을 찾지 못했습니다.**\n\n찾아본 이름: ' + Object.keys(AL).join(', ') + '. 다른 이름으로 보내시는 분이면 못 찾았을 수 있습니다. 전화나 메신저로 온 것은 앱이 모릅니다.';
        var toMe = function (y) { return me && String(y.to || '').toLowerCase().indexOf(me) >= 0 || my && (String(y.to || '').indexOf(my) >= 0 || String(y.c || '').slice(0, 60).indexOf(my) >= 0); }, T = {}, R = []; L.forEach(function (y) { var k = thk(y.sj).replace(/\s/g, '').slice(0, 40); if (T[k]) { T[k].n++; return; } R.push(T[k] = { y: y, n: 1, me: toMe(y) }); });
        var row = function (r) { return '- ' + hm(r.y.t) + (r.me ? ' **나에게**' : '') + ' · **' + one(thk(r.y.sj), 70) + '**' + (r.n > 1 ? ' (' + r.n + '통)' : '') + '\n  - ' + (one(r.y.c, 170) || '본문은 원문에서 보세요'); }, A = R.filter(function (r) { return r.me; }), B = R.filter(function (r) { return !r.me; }), top = A[0] || R[0];
        if (a.k === 'ask') { var Q = A.filter(function (r) { return /요청|부탁|바랍|주세요|주십|확인|회신|검토|가능할지|\?/.test(r.y.c); }); return '🔖 📨 **' + a.name + ' 님이 ' + (Q.length ? '나에게 부탁한 것으로 보이는 글 ' + Q.length + '건' : '나를 받는 분으로 적은 부탁은 최근 3주에 보이지 않습니다') + '**\n\n' + (Q.length ? Q.slice(0, 5).map(row).join('\n') : '') + ((B.length || A.length > Q.length) ? (Q.length ? '\n\n' : '') + '**그 밖에 보낸 글**(다른 분께 보냈거나 참조)\n' + R.filter(function (r) { return Q.indexOf(r) < 0; }).slice(0, 4).map(row).join('\n') : '') + gen + '\n\n앞부분만 보입니다. 이미 답하신 것도 섞여 있을 수 있습니다.'; }
        return '🔖 📨 **' + a.name + (top.me ? ' 님이 나에게 보낸 ' : ' 님의 ') + '마지막 메일은 ' + hm(top.y.t) + ' 입니다**' + (top.me ? (R[0] !== top ? ' (다른 분께 보낸 것까지 하면 ' + hm(R[0].y.t) + ')' : '') : ' (목록에 보이는 받는 분은 다른 분입니다. 참조였을 수 있습니다)') + '\n\n' + R.slice(0, 5).map(row).join('\n') + (R.length > 5 ? '\n- 그 밖에 ' + (R.length - 5) + '건' : '') + gen + '\n\n최근 3주 편지함에서 봤고 앞부분만 보입니다. 어떤 일의 답을 기다리시는지 말씀하시면 그것만 찾습니다.';
    };
    var find = function (q) { var a = whoAsk9(q); if (!a && !/답|회신|뭐|뭘|무엇/.test(String(q))) return null; var B = ((root.tabData || {}).addressBook) || []; try { if (!B.length) B = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; B = Array.isArray(B) ? B : B.rows || []; } catch (e) { B = []; } var h = headOf9(B, q), ha = h && whoAsk9(h.rest); if (ha) return { k: ha.k, last: ha.last, id: h.id, name: h.name, en: h.en }; if (!a) return null; var w1 = String(q).trim().split(/\s/)[0], b = (/^[가-힣]{2,5}$/.test(w1) && bookOf9(B, w1)) || bookOf9(B, a.n);   /* '도투이' 의 '이' 는 조사가 아니라 이름이다 — 적은 그대로 먼저 */ return b && { k: a.k, last: a.last, id: b.id, name: b.name, en: b.en }; };
    var bookAll9 = function () { var B = ((root.tabData || {}).addressBook) || []; try { if (!B.length) B = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; return Array.isArray(B) ? B : B.rows || []; } catch (e) { return []; } }, WB9 = null, findB = function (q) { var n = backAsk9(q); return n ? bookOf9(bookAll9(), n) : null; };
    root._qaWhoBack9 = async function () {
        var w = WB9; if (!w || !root._qaAwayBook9) return null; var A = []; try { A = (await root._qaAwayBook9(true)) || []; } catch (e) { return null; } var d = new Date(), t = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), p2 = function (n) { return ('0' + n).slice(-2); }, off = function (x) { var z = new Date(x + 36e5); return z.getDay() === 0 || z.getDay() === 6 || !!(root.isHoliday && root.isHoliday(z.getFullYear() + '-' + p2(z.getMonth() + 1) + '-' + p2(z.getDate()))); }, dn = function (x) { var z = new Date(x + 36e5); return (z.getMonth() + 1) + '/' + z.getDate() + '(' + '일월화수목금토'.charAt(z.getDay()) + ')'; };
        var R = A.filter(function (x) { return String(x.e || '').split('@')[0].toLowerCase() === w.id; }), b = backOf9(R, t, off), tail = '\n\n메일에 본인이 적은 부재 글로 봤습니다. 글로 안 알린 휴가나 바뀐 일정은 앱이 모릅니다.';
        var A0 = (root._qaAway9 || {}).A || {}, PR = Object.keys(A0).filter(function (e) { return e.split('@')[0].toLowerCase() === w.id; }).reduce(function (a, e) { return a.concat(A0[e]); }, []), pb = !b && PR.filter(function (x) { return x.b < t && t - x.b < 12 * 864e5; }).sort(function (x, y) { return y.b - x.b; })[0]; if (pb) { var bk = pb.b + 864e5; while (off(bk)) bk += 864e5; return '🔖 🧳 **' + w.name + ' 님은 ' + dn(pb.b) + ' 까지 자리를 비웠고, ' + dn(bk) + ' 에 돌아오셨을 것으로 보입니다**\n\n- ' + dn(pb.a) + '~' + dn(pb.b) + ' ' + pb.w + '\n\n지금 또 자리를 비운다는 글은 찾지 못했습니다.' + tail.replace(/^\n+/, ' '); }
        if (!b) return '🔖 🧳 **' + w.name + ' 님이 자리를 비운다는 글은 찾지 못했습니다.**' + (off(t) ? ' 오늘은 쉬는 날이고, 다음 근무일은 ' + dn((function (x) { while (off(x)) x += 864e5; return x; })(t)) + ' 입니다.' : '') + tail;
        return '🔖 🧳 **' + w.name + ' 님은 ' + (b.now ? '지금 자리에 없고, ' : dn(b.first) + ' 부터 자리를 비우고, ') + dn(b.back) + ' 에 돌아오는 것으로 보입니다**\n\n' + b.chain.map(function (x) { return '- ' + dn(x.a) + '~' + dn(x.b) + ' ' + x.w + ' — "' + String(x.s || '').replace(/\s+/g, ' ').slice(0, 130) + '" (' + dn(x.t).replace(/\(.\)/, '') + ' 메일)'; }).join('\n') + tail;
    };
    var OUT9 = '', SUB9 = null, T9 = '\n\n메일에 본인이 적은 부재 글로 봤습니다. 글로 안 알린 휴가는 앱이 모릅니다.', md9 = function (x) { var z = new Date(x + 36e5); return (z.getMonth() + 1) + '/' + z.getDate(); };
    /** 같은 분의 겹치는 글은 나중에 쓴 것만 */
    var awayL9 = async function () { var A = (await root._qaAwayBook9(true)) || []; return A.filter(function (x) { return !A.some(function (y) { return y !== x && y.e === x.e && y.t > x.t && y.a <= x.b && y.b >= x.a; }); }).sort(function (x, y) { return x.a - y.a; }); }, nmOf9 = function (x) { var id = String(x.e || '').split('@')[0].toLowerCase(), H = bookAll9().filter(function (a) { return a && String(a.email || '').split('@')[0].toLowerCase() === id && /[가-힣]/.test(a.name || ''); }); return H.length ? H[0].name : String(x.n || id); };
    root._qaWhoOut9 = async function () {
        if (!OUT9 || !root._qaAwayBook9) return null; var L = null; try { L = await awayL9(); } catch (e) { return null; } var D = 864e5, d = new Date(), t = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), mon = t - ((d.getDay() + 6) % 7) * D, a = t, b = t, lb = '오늘';
        if (/^달/.test(OUT9)) {
            var m9 = /^달([:=])\+?(\d+)(:팀)?/.exec(OUT9), y9 = d.getFullYear(), k9 = m9[1] === '=' ? +m9[2] - 1 : d.getMonth() + +m9[2]; if (m9[1] === '=' && k9 < d.getMonth() - 6) y9++; a = +new Date(y9, k9, 1); b = +new Date(y9, k9 + 1, 1) - D; var dep = function (x) { var id = String(x.e || '').split('@')[0].toLowerCase(); return (bookAll9().filter(function (z) { return z && z.dept && String(z.email || '').split('@')[0].toLowerCase() === id; })[0] || {}).dept || ''; }, mine = dep({ e: String(root._appUserKey || root._nasAccount || '') }), M = L.filter(function (x) { return x.a <= b && x.b >= a; }), T1 = m9[3] && mine ? M.filter(function (x) { return dep(x) === mine; }) : M, ot = M.filter(function (x) { return T1.indexOf(x) < 0; }), ln = function (x) { return '| ' + [nmOf9(x), dep(x) || '-', md9(x.a) + '~' + md9(x.b), !/연차|휴가|반차/.test(x.w || '') && /출장/.test(String(x.s || '') + x.w) ? '출장' + (/비나|vina|베트남/i.test(x.s || '') ? '(비나)' : '') : x.w, md9(x.t) + ' 메일'].join(' | ') + ' |'; }, hd = '| 이름 | 부서 | 기간 | 까닭 | 본 곳 |\n|---|---|---|---|---|\n', nm9 = (new Date(a + 36e5).getMonth() + 1) + '월';
            return '🔖 🧳 **' + nm9 + '에 자리를 비우는 ' + (m9[3] && mine ? mine + ' ' : '') + '분 ' + T1.length + '명**' + (T1.length ? '\n\n' + hd + T1.map(ln).join('\n') : '\n\n메일에 그렇게 적은 분을 찾지 못했습니다.') + (ot.length ? '\n\n**다른 부서**\n\n' + hd + ot.map(ln).join('\n') : '') + T9;
        } else if (OUT9 === 'this') { a = mon; b = mon + 6 * D; lb = '이번 주'; } else if (OUT9 === 'next') { a = mon + 7 * D; b = a + 6 * D; lb = '다음 주'; } else if (/^첫주/.test(OUT9)) { var mo = +OUT9.split(':')[1] - 1, f = new Date(d.getFullYear() + (mo < d.getMonth() - 6 ? 1 : 0), mo, 1), p2 = function (n) { return ('0' + n).slice(-2); }; a = +f - ((f.getDay() + 6) % 7) * D; var wk = 0; for (var x = +f; x <= a + 6 * D; x += D) { var z = new Date(x + 36e5); if (z.getDay() % 6 && !(root.isHoliday && root.isHoliday(z.getFullYear() + '-' + p2(z.getMonth() + 1) + '-' + p2(z.getDate())))) wk++; } if (!wk) a += 7 * D; b = a + 6 * D; lb = (mo + 1) + '월 첫 근무 주'; }
        var H = L.filter(function (x) { return x.a <= b && x.b >= a; }), rg = a === b ? md9(a) : md9(a) + '~' + md9(b);
        return '🔖 🧳 **' + lb + '(' + rg + ')' + (H.length ? ' 자리를 비우는 분은 ' + H.length + '명입니다' : ' 자리를 비운다고 알린 분은 찾지 못했습니다') + '**' + (H.length ? '\n\n' + H.map(function (x) { return '- **' + nmOf9(x) + '** ' + md9(x.a) + '~' + md9(x.b) + ' ' + x.w + ' — "' + String(x.s || '').replace(/\s+/g, ' ').slice(0, 120) + '" (' + md9(x.t) + ' 메일)'; }).join('\n') : '') + T9;
    };
    /** 부재 글 하나 → 대신할 분 이름(글에 적힌 대로) */
    var standIn9 = function (tx) { var m = /([가-힣]{2,4}?)\s*(?:매니저|책임|선임|수석|대리|과장|차장|팀장)?\s*(?:님)?\s*(?:에게|께|한테)\s*(?:문의|연락)/.exec(String(tx || '').replace(/\s+/g, ' ')); return m && !/저|제|담당|팀장|아래|해당/.test(m[1]) ? m[1] : ''; };
    /** 그 주(월~금)에 자리를 비우는 분 — 한 분 한 줄. wk = 주간 재료 글(나에게 맡긴 일을 여기서 본다) */
    root._qaWeekOff9 = async function (a, b, wk) {
        var d = new Date(), t = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), me = String(root._appUserKey || root._nasAccount || '').toLowerCase(), L = (await awayL9()).filter(function (x) { return x.a <= b && x.b >= Math.max(a, t) && String(x.e || '').split('@')[0].toLowerCase() !== me; }), H = String(wk || '').split('\n').filter(function (l) { return /^- \[자리 비우는 동료가 맡긴 일\]/.test(l); }).join('\n');
        return L.slice(0, 5).map(function (x) { var n = nmOf9(x), s = standIn9(x.tx) || standIn9(x.s), z = String(x.s || '') + ' ' + String(x.w || ''); return '- ' + n + ' 님 ' + md9(x.a) + '~' + md9(x.b) + ' ' + (!/연차|휴가|반차/.test(x.w || '') && /출장/.test(z) ? (/비나|vina|베트남/i.test(z) ? '비나 출장' : '출장') : x.w) + (s && s !== n ? ' — 급한 일은 ' + s + ' 님께' : H.indexOf(n + ' 님') >= 0 ? ' — 나에게 맡긴 일이 있습니다' : ''); }).join('\n') + (L.length > 5 ? '\n- 그 밖에 ' + (L.length - 5) + '명' : '');
    };
    root._qaWhoSub9 = async function () {
        var w = SUB9; if (!w || !root._qaAwayBook9) return null; var L = []; try { L = (await root._qaAwayBook9(true)) || []; } catch (e) { return null; } var O = []; L.filter(function (x) { return String(x.e || '').split('@')[0].toLowerCase() === w.id; }).forEach(function (x) { String(x.tx || '').split(/\n+|(?<=[다오요]\.)\s+/).forEach(function (l) { l = l.replace(/\s+/g, ' ').trim(); if (/(에게|한테|께|로)\s*(문의|연락|요청|말씀)|대신|대행|업무\s*담당/.test(l) && !O.some(function (o) { return o.l === l; })) O.push({ l: l, x: x }); }); });
        if (!O.length) return SUB9.d ? await SUB9.d() : null; return '🔖 🧳 **' + w.name + ' 님이 메일에 적어 둔 대신할 분이 있습니다**\n\n' + O.slice(0, 3).map(function (o) { return '- "' + o.l.slice(0, 220) + '" (' + md9(o.x.t) + ' 메일, 부재 ' + md9(o.x.a) + '~' + md9(o.x.b) + ')'; }).join('\n') + '\n\n그 부재 동안의 안내입니다. 다른 때에도 같은지는 확인해 주세요.';
    };
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { try { if (find(q) || findB(q) || outAsk9(q)) return false; } catch (e) { /* 그대로 */ } return sy.apply(this, arguments); };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments), a = null; try { a = find(q); } catch (e) { a = null; } var bk = null; try { bk = findB(q); } catch (e) { bk = null; } if (bk) { WB9 = bk; return { direct: '_qaWhoBack9', q: String(q) }; } var ou = outAsk9(q); if (ou) { OUT9 = ou; return { direct: '_qaWhoOut9', q: String(q) }; } var sn = subAsk9(q), sb = sn && bookOf9(bookAll9(), sn); if (sb) { SUB9 = { id: sb.id, name: sb.name, d: r && r.direct && typeof root[r.direct] === 'function' ? function () { return root[r.direct](r.q || String(q)); } : null }; return { direct: '_qaWhoSub9', q: String(q) }; } if (r && r.direct && !(a && a.last)) return r; if (a) { W0 = a; return { direct: '_qaWhoMail9', q: String(q) }; } return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 📜 "TOPPER 인증 뭐 남았어"(2026-12-30) — 제품 이름 없이 모델만 말하면 인증 답으로 가지 않고 AI 가 자료에 없다고 했다.
 *  그 모델이 있는 내 프로젝트가 하나면 그 이름을 붙여 인증 단계 답으로 보낸다. */
(function (root) {
    /** 물음, 프로젝트 [{f, u:[모델 이름], me}] → 이름을 붙인 물음 또는 '' */
    var topAsk9 = function (q, L) {
        var s = String(q || '').trim(); if (s.length > 40 || !/인증/.test(s) || !/남|어디까지|아직|진행|안\s*(끝|된)/.test(s) || /써\s*(줘|주)|초안|메일|비용|견적/.test(s)) return ''; var m = /(?:^|\s)(topper|토퍼|tpr|mvd|tvd|btn)(?=\s|$)/i.exec(s); if (!m) return '';
        var u = /토퍼|topper/i.test(m[1]) ? 'TPR' : m[1].toUpperCase(), w = function (f) { return (String(f).match(/[A-Za-z]{5,}/g) || [])[0] || ''; }; if ((L || []).some(function (p) { return w(p.f) && s.toLowerCase().indexOf(w(p.f).toLowerCase()) >= 0; })) return '';
        var H = (L || []).filter(function (p) { return p.me && (p.u || []).indexOf(u) >= 0 && w(p.f); }); return H.length === 1 ? w(H[0].f) + ' ' + s : '';
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.topAsk9 = topAsk9; return; }
    var L9 = null, load = function () { if (!root._qaAllSourcesFor) return; Promise.resolve(root._qaAllSourcesFor('모든 프로젝트')).then(function (g) { var my = root.getActiveUserName ? String(root.getActiveUserName() || '') : ''; L9 = ((g && g.srcs) || []).map(function (s) { var m = s.meta || {}; return { f: s.file, u: (m.models || []).map(function (k) { return String(k && k.unitId || '').toUpperCase(); }), me: !!my && String(m.프로젝트담당자 || '').indexOf(my) >= 0 }; }); }).catch(function () { /* 이름 없이 */ }); };
    var one = function () { var m = root.projectMeta || {}; return [{ f: String(root.currentDriveFileName || ''), u: ((root.tabData || {}).projectModels || m.models || []).map(function (k) { return String(k && k.unitId || '').toUpperCase(); }).concat(((root.tabData || {}).mcUnits || []).map(function (x) { return String(x).toUpperCase(); })), me: true }]; };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments), z = ''; if (r && r.direct || !/인증/.test(String(q))) return r; try { z = topAsk9(q, L9 || one()); if (!L9) load(); } catch (e) { z = ''; } return z ? { direct: '_qaCertStage', q: z } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔗 짧게 이어 묻는 말 둘(2026-12-30) — 결재 답 뒤 "지금 누구 차례야" 가 다른 이야기로 가거나 본문의 도장 칸을 보고 다음 분을 짐작했고,
 *  "○○ 답 왔어" 뒤 "뭐라고 왔어" 가 안 읽은 메일 전체 요약으로 갔다. */
(function (root) {
    /** 제품을 안 적은 인증 물음 */
    var certAsk9 = function (s) { return s.length <= 30 && /^(지금\s*|우리\s*|내\s*)?(인증|UL|CE|CB|FCC|이랑|하고|랑|,|\s)+\S{0,2}\s*(뭐|뭘|무엇|남은|어디까지|어디쯤|다\s*(끝|됐))/i.test(s) && /인증|UL|CE|CB|FCC/i.test(s) && !/비용|견적|번호|메일|님|써\s*(줘|주)/.test(s); };
    /** SAP 접속 오류의 원문(COM 예외)은 사람이 읽을 말이 아니다 → 한 줄로 */
    var sapPlain9 = function (t) {
        t = String(t == null ? '' : t); if (!/-2147\d{6}|com_error|Sapgui Component|SAP Logon 접속 항목/.test(t)) return t; var n = 0;
        return t.split('\n').map(function (l) { if (!/-2147\d{6}|com_error|Sapgui Component|SAP Logon 접속 항목/.test(l)) return l; return n++ ? null : '⚠️ SAP 에 접속하지 못해 SAP 자료는 읽지 못했습니다. 회사에서 SAP GUI 에 로그인한 뒤 다시 물어 주세요.'; }).filter(function (l) { return l !== null; }).join('\n');
    };
    /** 물음, 앞 물음, 앞 답 → {f: 함수} | {q: 이어 붙인 물음} | null */
    var nextAsk9 = function (q, q0, a0) {
        var s = String(q || '').trim().replace(/[?？!.]+$/, '');
        if (s.length <= 30 && /(설계\s*변경|\bECO\b)/i.test(s) && /결재|승인/.test(s) && /(막혀|막힌|멈춰|멈춘|걸려|걸린)/.test(s) && /있|뭐|알려|보여/.test(s) && !/[A-Za-z]{4,}|\d{6}|왜|언제|메일|써\s*줘/.test(s)) return { f: '_qaEcoNow' };
        /* 제품을 안 적은 설계변경 상황은 결재 문서함으로 — 메일 요약만 보고 끝난 것을 아직이라고 했다 */
        if (s.length <= 26 && /^((지금|요즘|우리|내가\s*올린)\s*)?(ECO|이씨오|설계\s*변경)\S*\s*(승인|결재|상신|진행|상황|현황|건|들)*\S{0,2}\s*(다\s*)?(어디까지|어디쯤|어떻게\s*됐|어떻게\s*돼|끝났|됐|상황|현황)/i.test(s) && !/^내가/.test(s)) return { f: '_qaEcoNow' };
        if (s.length <= 24 && /^(ECO|이씨오|설계\s*변경)\s*(결재|승인|진행)?\s*(상황|현황)(\s*(알려|보여)\s*줘)?$/i.test(s)) return { f: '_qaEcoNow' };
        if (s.length <= 24 && /^(내|내가\s*올린|나의)\s*(ECO|이씨오|설계\s*변경)\S*\s*(결재\s*|승인\s*|다\s*)*(끝났|됐|어디까지|어떻게)/i.test(s)) return { q: '이번 달에 내가 올린 ECO 몇 개야' };
        if (s.length <= 26 && /^(내\s*|내가\s*)?((올린|상신한)\s*)?(거|것|결재|기안)\S?\s*(지금\s*)?(어디서\s*(멈|막|걸)|어디에\s*(있|걸)|누구한테\s*(있|가\s*있)|누가\s*(보고|갖고|들고|잡고))/.test(s) && /결재|기안|올린|상신/.test(s)) return { f: '_qaMyOpenDraft' };
        if (s.length <= 22 && /^(담\s*주|다음\s*주)\S{0,2}\s*(뭐|무엇|뭘)\s*(를\s*)?(해야|하면|할\s*거|하지)/.test(s)) return { q: '다음 주에 챙길 거' };
        if (certAsk9(s)) return { f: '_qaCertMine9' };
        if (s.length <= 40 && /결재|기안/.test(s) && /올린|올렸|상신/.test(s) && /안\s*(끝|된|났)|남은|진행\s*중|덜\s*된/.test(s) && !/써\s*(줘|주)|초안|팀|님/.test(s)) return { f: '_qaMyOpenDraft' };
        if (s.length <= 18 && /^(그럼\s*|그거\s*|그건\s*)?(지금\s*)?(누구\s*차례|누가\s*(잡고|갖고|들고|결재))/.test(s) && /올린 결재|결재를? 올|현재 결재자|지금 차례/.test(String(a0 || '').slice(0, 900))) return { f: '_qaMyOpenDraft' };
        /* 물음표 없이 "부품 다 들어왔어" 라고 하면 들어왔다는 보고로 읽고 업무를 닫겠다고 했다 */
        if (s.length <= 40 && /(부품|자재|재료)\S*\s*(은|는|이|가)?\s*(다|모두|전부)\s*(들어왔|왔|입고\s*됐|도착\s*했|갖춰졌|준비\s*됐)(어|나|니|나요|어요|습니까)$/.test(s)) return { q: s.replace(/(다|모두|전부)\s*(들어왔|왔|입고\s*됐|도착\s*했|갖춰졌|준비\s*됐)(어|나|니|나요|어요|습니까)$/, '다 들어왔는지 확인해줘') };
        if (s.length <= 14 && /^(그래서\s*|그럼\s*|근데\s*)?(뭐라고|뭐라|뭐래|무슨\s*내용)/.test(s) && /(답|답장|회신)\S*\s*(왔|온|있|했)/.test(String(q0 || '')) && String(q0).length <= 40) return { q: String(q0).trim().replace(/[?？!.]+$/, '') + ' 왔으면 뭐라고 왔는지 그 메일 내용을 알려줘' };
        return null;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.nextAsk9 = nextAsk9; module.exports.sapPlain9 = sapPlain9; return; }
    root._qaSapPlain9 = sapPlain9;
    /** "인증 남은 거 뭐야" — 열린 프로젝트의 간트에 남은 줄(이미 끝난 검토)을 답했다 → 내 프로젝트 가운데 인증 메일이 최근에 오간 것을 단계로 */
    root._qaCertMine9 = async function (q) {
        if (!root._qaCertStage) return null; var g = null; try { g = await root._qaAllSourcesFor('모든 프로젝트'); } catch (e) { return null; } var my = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', now = Date.now(), W = {};
        ((g && g.srcs) || []).forEach(function (s) { if (!my || String((s.meta || {}).프로젝트담당자 || '').indexOf(my) < 0) return; var w = (String(s.file || '').match(/[A-Za-z]{5,}/g) || [])[0]; if (!w) return; (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, t = m && Date.parse(String(m.date).replace(' ', 'T')); if (!t || now - t > 45 * 864e5 || !/인증|성적서|\bUL\b|\bCB\b|\bCE\b|\bFCC\b/.test(String(m.subject || '')) || /JIRA/i.test(m.subject)) return; var o = W[w.toUpperCase()] = W[w.toUpperCase()] || { w: w, n: 0, t: 0 }; o.n++; o.t = Math.max(o.t, t); }); });
        var L = Object.keys(W).map(function (k) { return W[k]; }).sort(function (a, b) { return b.n - a.n; }); if (!L.length) return null; var t = await root._qaCertStage(L[0].w + ' 인증 어디까지 됐어'); if (typeof t !== 'string') return null; var md = function (x) { var d = new Date(x); return (d.getMonth() + 1) + '/' + d.getDate(); };
        return t + (L.length > 1 ? '\n\n**인증 메일이 오간 내 다른 프로젝트**\n' + L.slice(1, 5).map(function (o) { return '- ' + o.w + ' — 최근 45일 ' + o.n + '통, 마지막 ' + md(o.t) + ' ( "' + o.w + ' 인증 어디까지 됐어" 로 물어보세요)'; }).join('\n') : '');
    };
    var last = function (role) { var H = root._ganttQaHistory || []; for (var i = H.length - 1; i >= 0; i--) { if (!H[i] || H[i].pending || H[i].rawHtml) continue; if (H[i].role === role) { return String(H[i].text || ''); } } return ''; };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) {
        var u = last('user'), x = null; try { x = nextAsk9(q, u, last('ai')); } catch (e) { x = null; }
        if (x && x.f && root[x.f]) return { direct: x.f, q: String(q) }; var r = o.apply(this, arguments); if (x && x.q && !(r && r.direct)) return { q: x.q }; return r;
    }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { try { var x = nextAsk9(q, last('user'), last('ai')); if (x && x.f) return false; } catch (e) { /* 그대로 */ } return sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔩 부품 번호를 물었는데 SAP 에 못 붙으면 오류만 나왔다(2026-12-30, 집에서) → 앱에 저장된 부품표와 메일에서 그 번호가 적힌 문장을 */
(function (root) {
    /** 메일들 [{t, w, x, p}] 에서 그 번호가 든 문장 — 새 것부터, 같은 문장은 한 번 */
    var codeSay9 = function (M, c, n) {
        var re = new RegExp('(^|\\D)' + c + '(\\D|$)'), S = {}, O = []; (M || []).slice().sort(function (a, b) { return b.t - a.t; }).forEach(function (m) {
            String(m.x || '').split(/\n+|(?<=[다요까오]\.)\s+/).forEach(function (l) { l = l.replace(/\s+/g, ' ').replace(/^[\s>\-*•]+/, '').trim(); if (!re.test(l) || l.length < 12) return; var k = l.replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 60); if (S[k]) return; S[k] = 1; O.push({ t: m.t, w: m.w, p: m.p, s: l.length > 180 ? l.slice(0, 180) + '…' : l }); }); });
        return O.slice(0, n || 5);
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.codeSay9 = codeSay9; return; }
    root._qaCodeApp9 = async function (c) {
        var g = null, out = [], bom = null; try { g = await root._qaAllSourcesFor('모든 프로젝트'); } catch (e) { g = null; } try { bom = await root._qaRunTool('qa_part_where_used', { q: c }); } catch (e) { bom = null; }
        var bs = bom && bom.data && bom.data.count ? String(bom.data.summary || '').replace(/\n*ℹ️[\s\S]*$/, '') : ''; if (bs) out.push(bs);
        var M = []; ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval || String(m.body2000 || '').indexOf(c) < 0 && String(m.subject || '').indexOf(c) < 0) return; M.push({ t: Date.parse(String(m.date).replace(' ', 'T')) || 0, w: String(m.sender || '').replace(/["']/g, '').replace(/\s*<.*$/, ''), x: String(m.subject || '') + '\n' + String(m.body2000 || ''), p: String(s.file || s.label || '').replace(/\.json$/i, '') }); }); });
        var L = codeSay9(M, c, 5), md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }; if (L.length) out.push('**메일에 적힌 것** (새 것부터)\n' + L.map(function (x) { return '- ' + md(x.t) + ' ' + x.w + ' · ' + x.p + ': "' + x.s + '"'; }).join('\n'));
        return out.join('\n\n');
    };
    setTimeout(function () { ['_qaCodeIs9', '_qaWhereUsed'].forEach(function (n) { var h0 = root[n]; if (typeof h0 !== 'function' || h0._ap9) return; var h = async function (q) {
        var t = await h0.apply(this, arguments), c = (/(?<!\d)\d{6}(?!\d)/.exec(String(q)) || [])[0]; if (typeof t !== 'string' || !c || !/조회 실패|-2147\d{6}|SAP Logon 접속/.test(t) || /🔩 앱에/.test(t)) return t;
        var a = ''; try { a = await root._qaCodeApp9(c); } catch (e) { a = ''; } return '🔩 앱에 저장된 것으로 본 **' + c + '**' + (a ? '\n\n' + a : ' — 부품표와 메일에서 찾지 못했습니다.') + '\n\n⚠️ 지금 SAP 에 접속하지 못해 자재 이름과 재고, SAP 의 사용처는 읽지 못했습니다. 회사에서 SAP GUI 에 로그인한 뒤 다시 물어 주세요.';
    }; Object.keys(h0).forEach(function (k) { h[k] = h0[k]; }); h._ap9 = 1; root[n] = h; }); }, 0);
})(typeof window !== 'undefined' ? window : globalThis);

/** 🙋 "라벨은 누구한테 물어봐"(2026-12-30) — 담당 칸이 없으면 나나 같은 팀 분을 댔다 → 최근 메일에서 그 이야기를 실제로 주고받은 분을 센다(AI 0회) */
(function (root) {
    var topicAsk9 = function (q) { var s = String(q || '').trim(), m = s.length <= 28 && /^([가-힣A-Za-z]{2,10}?)\s*(?:은|는|이|가|건은|관련은|관련)?\s*(?:누구|누)(?:한테|에게|께)\s*(?:물어|문의|연락|확인|얘기|말)/.exec(s); return m && !/님$|책임$|매니저$|팀장$|없으면|그거|이거|저거|그건|이건/.test(m[1]) ? m[1].replace(/(은|는)$/, '') : ''; };
    /** "비나 구매 담당 누구야" → '구매' — 주소록의 부서는 본사와 비나가 같은 이름이라 본사 분을 먼저 댔다 */
    var vinaAsk9 = function (q) { var s = String(q || '').trim(), m = s.length <= 26 && /^(?:코텍\s*)?(?:비나|VINA)\S{0,2}\s*(구매|자재|품질|생산|기술|출하|수입|총무|인사)\S{0,2}\s*(?:팀|파트)?\S{0,2}\s*(?:쪽\s*)?(?:담당자?\S{0,2}\s*)?(?:누구|누가)/i.exec(s); return m && !/메일|써\s*(줘|주)|물어봐줘/.test(s) ? m[1] : ''; };
    /** 메일 [{t, w, sj}] 중 제목에 그 말이 든 것 → [{w, n, t, sj}] 많은 순(같은 제목은 한 분에 한 번) */
    var topicWho9 = function (M, word, me) {
        var k = String(word).toLowerCase(), S = {}, P = {}; (M || []).forEach(function (m) { if (String(m.sj).toLowerCase().indexOf(k) < 0 || !m.w || me(m)) return; var th = String(m.sj).replace(/^\s*((re|fw|fwd|e|답장|전달|회신)\s*[:：]\s*)+/i, '').replace(/\s/g, '').slice(0, 30), id = m.w + '|' + th, o = P[m.w] = P[m.w] || { w: m.w, n: 0, c: 0, t: 0, sj: '' }; o.c++; if (!S[id]) { S[id] = 1; o.n++; } if (m.t > o.t) { o.t = m.t; o.sj = m.sj; } });
        return Object.keys(P).map(function (x) { return P[x]; }).sort(function (a, b) { return b.n - a.n || b.c - a.c || b.t - a.t; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.topicAsk9 = topicAsk9; module.exports.vinaAsk9 = vinaAsk9; module.exports.topicWho9 = topicWho9; return; }
    var X9 = null; root._qaTopicWho9 = async function () {
        var x = X9; if (!x) return null; var M = [], now = Date.now(), my = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', id = String((root._qaMailId9 && root._qaMailId9(root._appUserKey || root._nasAccount || '')) || '').toLowerCase(), B = ((root.tabData || {}).addressBook) || []; try { if (!B.length) { B = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; B = Array.isArray(B) ? B : B.rows || []; } } catch (e) { B = []; }
        var byId = {}; B.forEach(function (a) { var i = a && String(a.email || '').split('@')[0].toLowerCase(); if (i && (!byId[i] || /[가-힣]/.test(a.name || ''))) byId[i] = a; });
        try { var g = await root._qaAllSourcesFor('모든 프로젝트'), S = {}; ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, k = m && m.subject + m.date; if (!m || m.approval || S[k]) return; S[k] = 1; var t = Date.parse(String(m.date).replace(' ', 'T')) || 0; if (now - t > 60 * 864e5 || /JIRA|no-?reply/i.test(m.sender + m.subject)) return; var i = (/([\w.\-]+)@/.exec(m.sender || '') || [])[1] || ''; M.push({ t: t, w: i.toLowerCase(), sj: String(m.subject || ''), nm: String(m.sender || '').replace(/["']/g, '').replace(/\s*<.*$/, '') }); }); }); } catch (e) { return null; }
        var dd = 30, M3 = M.filter(function (m) { return now - m.t < 30 * 864e5; }), isMe = function (m) { return m.w === id; }; if (topicWho9(M3, x, isMe).length > 1) M = M3; else dd = 60;   /* 두 달 전에 많이 쓴 분보다 요즘 주고받는 분 */
        var L = topicWho9(M, x, isMe).filter(function (o) { return byId[o.w] ? String(byId[o.w].name || '') !== my : true; }).slice(0, 4), nm = {}; M.forEach(function (m) { nm[m.w] = m.nm; }); if (!L.length) return null; var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, wh = function (o) { var a = byId[o.w]; return a ? a.name + (a.dept && a.dept !== a.name ? ' (' + a.dept + ')' : '') : nm[o.w] || o.w; };
        return '🔖 🙋 **' + x + ' 이야기는 ' + wh(L[0]) + ' 님이 가장 많이 다루셨습니다** (최근 ' + dd + '일 메일 제목 기준)\n\n' + L.map(function (o) { return '- **' + wh(o) + '** 이야기 ' + o.n + '가지, 메일 ' + o.c + '통 · 마지막 ' + md(o.t) + ' "' + o.sj.replace(/^\s*((re|fw|fwd|e|답장|전달|회신)\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').slice(0, 70) + '"'; }).join('\n') + '\n\n담당이라고 정해 둔 자료가 아니라 메일을 주고받은 횟수입니다.';
    };
    /** 비나 분 = 주소가 kortek.vn 이거나, 이름이 베트남 이름(띄어 쓴 세 낱말 이상)인 그 부서 분. 최근 두 달 메일이 많은 분부터 */
    var VD9 = ''; root._qaVinaWho9 = async function () {
        var dp = VD9; if (!dp) return null; var B = ((root.tabData || {}).addressBook) || []; try { if (!B.length) { B = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; B = Array.isArray(B) ? B : B.rows || []; } } catch (e) { B = []; }
        var P = {}; B.forEach(function (a) { var em = String(a && a.email || '').toLowerCase(), i = em.split('@')[0]; if (!i) return; var vn = /\.vn$/.test(em), nm = String(a.name || '').trim(), tri = /^[가-힣]+(\s[가-힣]+){2,}$/.test(nm); if (!(vn || tri)) return; var o = P[i] = P[i] || { id: i, nm: '', dept: '', title: '', c: 0, t: 0, sj: '' }; if (tri || !o.nm) o.nm = nm; o.dept = o.dept || String(a.dept || ''); o.title = o.title || String(a.title || '').trim(); });
        var L = Object.keys(P).map(function (k) { return P[k]; }).filter(function (o) { return o.dept.indexOf(dp) >= 0; }); if (!L.length) return null; try { var g = await root._qaAllSourcesFor('모든 프로젝트'), S = {}, now = Date.now(); ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, k = m && m.subject + m.date; if (!m || S[k]) return; S[k] = 1; var t = Date.parse(String(m.date).replace(' ', 'T')) || 0, i = ((/([\w.\-]+)@/.exec(m.sender || '') || [])[1] || '').toLowerCase(); if (now - t > 60 * 864e5 || !P[i]) return; P[i].c++; if (t > P[i].t) { P[i].t = t; P[i].sj = String(m.subject || ''); } }); }); } catch (e) { /* 주소록만으로 */ }
        L.sort(function (a, b) { return b.c - a.c || (/파트장|팀장/.test(b.title) ? 1 : 0) - (/파트장|팀장/.test(a.title) ? 1 : 0); }); var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, hd = L.filter(function (o) { return /파트장|팀장/.test(o.title); })[0], one = function (o) { return '- **' + o.nm + '**' + (o.title ? ' ' + o.title : '') + (o.c ? ' · 최근 두 달 메일 ' + o.c + '통, 마지막 ' + md(o.t) + ' "' + o.sj.replace(/^\s*((re|fw|fwd|e|답장|전달|회신)\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').slice(0, 60) + '"' : ' · 최근 두 달 메일 없음'); }, T = L.slice(0, 5); if (hd && T.indexOf(hd) < 0) T.push(hd);
        return '🔖 🙋 **비나 ' + dp + ' 쪽은 ' + (L[0].c ? L[0].nm + ' 님이 메일을 가장 많이 주고받습니다' : '주소록에 ' + L.length + '명이 있습니다') + '**\n\n' + T.map(one).join('\n') + (L.length > T.length ? '\n- 그 밖에 ' + (L.length - T.length) + '명' : '') + '\n\n주소록의 부서와 이름으로 비나 분을 골랐습니다. 어떤 자재를 맡는지는 주소록에 없습니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { var vd = vinaAsk9(q); if (vd) { VD9 = vd; return { direct: '_qaVinaWho9', q: String(q) }; } var r = o.apply(this, arguments); if (r && r.direct) return r; var x = topicAsk9(q); if (x && !(root._qaIsProjWord && root._qaIsProjWord(x))) { X9 = x; return { direct: '_qaTopicWho9', q: String(q) }; } return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { if (topicAsk9(q) || vinaAsk9(q)) return false; return sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔢 "○○ 몇 대 만들어" · "생산까지 근무일 며칠"(2026-12-30) — '언제 생산해' 는 일정표로 맞게 답하면서 대수를 물으면 AI 가 견적 수량을 늘어놓거나 없다고 했다.
 *  대수와 날짜는 생산 일정표 한 곳에서, 남은 날은 달력과 휴일로 코드가 센다. */
(function (root) {
    /** 물음 → {k: 'n'|'d', w: 제품이나 품번} 또는 null */
    var planNum9 = function (q) {
        var s = String(q || '').trim(); if (s.length > 34 || /샘플|시료|단가|가격|재고|출하|나간|보낸|발주|\bPO\b|견적|불량|부품|자재|메일|회의|써\s*(줘|주)|지난|이력/i.test(s)) return null;
        var c = (/(?<!\d)50\d{4}(?!\d)/.exec(s) || [])[0], nq = /몇\s*(대|개|세트|set)|대수|수량/i.test(s), dq = /(근무일|며칠|몇\s*일|디데이|D\s*-\s*day)/i.test(s) && /생산|조립|양산/.test(s) && !/걸려|걸리|동안/.test(s);
        if (nq && (c || /생산|만들|양산|조립/.test(s))) { var w = c || s.replace(/(은|는|이|가)?\s*(이번에\s*|1월에\s*|총\s*)?(몇\s*(대|개|세트|set)|생산|만들|양산|조립|대수|수량)[\s\S]*$/i, '').trim(); return w && w.length >= 2 ? { k: 'n', w: w } : null; }
        if (dq) { var w2 = c || s.replace(/\s*(생산|조립|양산)[\s\S]*$/, '').replace(/^(우리|내|다음)\s*/, '').trim(); return w2.length >= 2 ? { k: 'd', w: w2 } : null; } return null;
    };
    /** 오늘(0시)부터 그날 전날까지의 근무일 — 오늘 포함 */
    var daysTo9 = function (t, to, off) { var n = 0, D = 864e5; for (var x = t; x < to - 36e5; x += D) if (!off(x)) n++; return n; };
    /** 대수 답 바로 뒤에 이어 묻는 말 → {k: 'one', w} | {k: 'sum'} | {k: 'in', w: 기간 말} | null */
    var numMore9 = function (q) {
        var s = String(q || '').trim().replace(/[?？!.]+$/, ''); if (s.length > 26 || /샘플|출하|재고|단가|메일|써\s*(줘|주)/.test(s)) return null; var m = /^(?:그럼\s*)?(50\d{4})\s*(은|는|도)?$/.exec(s); if (m) return { k: 'one', w: m[1] };
        if (/^(둘이|둘|셋이|셋|다|모두|전부|그거|다\s*같이)?\s*(다\s*)?(합치면|합하면|합계|더하면|합쳐서)(\s*(몇\s*대|얼마)(야|지|예요)?)?$/.test(s) || /^(총|모두|다\s*해서)\s*몇\s*대(야|지)?$/.test(s)) return { k: 'sum' };
        m = /^(?:그\s*중에?|거기서|그럼)?\s*((?:\d{1,2}\s*월|이번\s*달|다음\s*달)(?:\s*첫\s*(?:째)?\s*주)?|이번\s*주|다음\s*주|담주)\S{0,3}(?:\s*몇\s*대\S{0,2})?$/.exec(s); return m ? { k: 'in', w: m[1].replace(/\s+/g, '') } : null;
    };
    /** 일정표 한 줄 {n, prod, note} → [{n, a: '1/6'}] 나눠 만드는 묶음 */
    var lotsOf9 = function (r) { var O = [], re = /(\d[\d,]*)\s*대\s*(?:먼저|이어서)?\s*(\d{1,2}\/\d{1,2})/g, m; while ((m = re.exec(String(r.note || '')))) O.push({ n: +m[1].replace(/,/g, ''), a: m[2] }); if (O.length) return O; var d = /\d{1,2}\/\d{1,2}/.exec(String(r.prod || '')); return [{ n: +String(r.n || '').replace(/\D/g, ''), a: d ? d[0] : '' }]; };
    /** "4195원이 몇 달러야" → {n, to} */
    var fxAsk9 = function (q) { var s = String(q || '').trim(), m; if (s.length > 30) return null; if ((m = /^([\d,.]+)\s*(만)?\s*원\S{0,3}\s*(?:몇|얼마)?\s*(?:달러|불|USD|\$)/i.exec(s))) return { n: +m[1].replace(/,/g, '') * (m[2] ? 1e4 : 1), to: 'USD' }; if ((m = /^\$?\s*([\d,.]+)\s*(?:달러|불|USD|\$)?\S{0,2}\s*(?:몇|얼마)?\s*(?:원|KRW|한화)/i.exec(s)) && /달러|불|USD|\$/i.test(s)) return { n: +m[1].replace(/,/g, ''), to: 'KRW' }; return null; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.numMore9 = numMore9; module.exports.lotsOf9 = lotsOf9; module.exports.fxAsk9 = fxAsk9; module.exports.planNum9 = planNum9; module.exports.daysTo9 = daysTo9; return; }
    var SEEN9 = [], MO9 = null, FX9 = null, note9 = function (t) { (String(t).match(/^\d+\.\s*\*\*(50\d{4})/gm) || []).forEach(function (x) { var c = x.slice(-6); SEEN9 = SEEN9.filter(function (y) { return y !== c; }).concat([c]); }); }, isPlan9 = function () { var H = root._ganttQaHistory || []; for (var i = H.length - 1; i >= 0; i--) { var m = H[i]; if (!m || m.pending || m.rawHtml || m.role !== 'ai') continue; return /^🔖 🏭 \*\*(생산 대수|일정표의)/.test(String(m.text || '')); } return false; };
    root._qaPlanMore9 = async function () {
        var x = MO9; if (!x) return null; var T = null; try { T = await root._qaPlanTbl9(); } catch (e) { return null; } var R = (T && T.R) || {}, L = SEEN9.filter(function (c) { return R[c]; }).map(function (c) { return R[c]; }); if (!L.length) return null; var tail = '\n\n생산 일정표의 대수입니다. 샘플, 견적, 발주 수량은 넣지 않았습니다.', nm = function (r) { return '**' + r.no + '** ' + r.name; }, nn = function (r) { return +String(r.n || '').replace(/\D/g, ''); };
        if (x.k === 'sum') { var tot = L.reduce(function (a, r) { return a + nn(r); }, 0); return '🔖 🏭 **일정표의 대수를 합치면 ' + tot + '대입니다**\n\n' + L.map(function (r) { return '- ' + nm(r) + ': ' + r.n + '대'; }).join('\n') + tail; }
        var d = new Date(), D = 864e5, t = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), mon = t - ((d.getDay() + 6) % 7) * D, a, b, w = x.w, p2 = function (n) { return ('0' + n).slice(-2); }, md = function (v) { var z = new Date(v + 36e5); return (z.getMonth() + 1) + '/' + z.getDate(); }, m = /^(\d{1,2})월/.exec(w), mo = m ? +m[1] - 1 : /다음달/.test(w) ? d.getMonth() + 1 : d.getMonth(), y = d.getFullYear() + (m && mo < d.getMonth() - 6 ? 1 : 0);
        if (/이번주/.test(w)) { a = mon; b = mon + 6 * D; } else if (/다음주|담주/.test(w)) { a = mon + 7 * D; b = a + 6 * D; } else if (/첫/.test(w)) { var f = new Date(y, mo, 1), wk = 0; a = +f - ((f.getDay() + 6) % 7) * D; for (var v = +f; v <= a + 6 * D; v += D) { var z = new Date(v + 36e5); if (z.getDay() % 6 && !(root.isHoliday && root.isHoliday(z.getFullYear() + '-' + p2(z.getMonth() + 1) + '-' + p2(z.getDate())))) wk++; } if (!wk) a += 7 * D; b = a + 6 * D; } else { a = +new Date(y, mo, 1); b = +new Date(y, mo + 1, 0); }
        var at = function (s) { var k = s.split('/'), v = +new Date(d.getFullYear(), k[0] - 1, +k[1]); return v < t - 90 * D ? +new Date(d.getFullYear() + 1, k[0] - 1, +k[1]) : v; }, S = 0, O = L.map(function (r) { var h = lotsOf9(r).filter(function (l) { return l.a && at(l.a) >= a && at(l.a) <= b; }); h.forEach(function (l) { S += l.n; }); return '- ' + nm(r) + ': ' + (h.length ? h.map(function (l) { return l.n + '대 (' + l.a + ' 시작)'; }).join(', ') : '이 기간에 시작하는 생산 없음'); });
        return '🔖 🏭 **일정표의 ' + md(a) + '~' + md(b) + ' 생산은 ' + S + '대입니다**\n\n' + O.join('\n') + '\n\n시작하는 날로 셌습니다.' + tail.replace(/^\n\n/, ' ');
    };
    root._qaFxAns9 = async function () { var x = FX9, r = root._fxRate ? +root._fxRate() : 0; if (!x || !r) return null; var v = x.to === 'USD' ? x.n / r : x.n * r, c = function (n, k) { return n.toLocaleString('en-US', { maximumFractionDigits: k }); }; return '🔖 💱 **' + (x.to === 'USD' ? c(x.n, 0) + '원은 약 $' + c(v, v < 100 ? 3 : 2) : '$' + c(x.n, 4) + ' 는 약 ' + c(v, 0) + '원') + ' 입니다**\n\n앱 위쪽에 보이는 환율 1달러 = ' + c(r, 2) + '원으로 계산했습니다.'; };
    var X9 = null; root._qaPlanNum9 = async function () {
        var x = X9; if (!x || !root._qaRelAns9) return null; var t = await root._qaRelAns9(x.w + ' 언제 생산해'); if (typeof t !== 'string' || !/생산 예정은|생산 \*\*\d/.test(t)) return x.d ? await x.d() : null;
        if (x.k === 'n') { if (!x.more) SEEN9 = []; note9(t); }
        if (x.k === 'n') return t.replace(/^🔖 🏭 \*\*[^\n]*/, '🔖 🏭 **생산 대수는 일정표에 이렇게 적혀 있습니다**').replace(/\s*그 뒤 바뀌었을 수 있습니다\.\s*$/, ' 그 뒤 바뀌었을 수 있습니다. 샘플, 견적, 발주 수량은 여기 넣지 않았습니다.');
        var d = new Date(), t0 = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), p2 = function (n) { return ('0' + n).slice(-2); }, off = function (v) { var z = new Date(v + 36e5); return z.getDay() % 6 === 0 || !!(root.isHoliday && root.isHoliday(z.getFullYear() + '-' + p2(z.getMonth() + 1) + '-' + p2(z.getDate()))); }, dn = function (v) { var z = new Date(v + 36e5); return (z.getMonth() + 1) + '/' + z.getDate() + '(' + '일월화수목금토'.charAt(z.getDay()) + ')'; }, at = function (m, dd) { var v = +new Date(d.getFullYear(), m - 1, +dd); return v < t0 - 60 * 864e5 ? +new Date(d.getFullYear() + 1, m - 1, +dd) : v; }, O = [];
        t.split('\n').forEach(function (l) { var m = /^\d+\.\s*\*\*([^*]+)\*\*[^\n]*?생산 \*\*(\d{1,2})\/(\d{1,2})/.exec(l), pr = /사전 조립 (\d{1,2})\/(\d{1,2})/.exec(l); if (!m) return; var one = function (v) { if (v < t0) return dn(v) + ' (지난 날입니다)'; var n = daysTo9(t0, v, off); return dn(v) + ' 전날까지 근무일 **' + n + '일**' + (off(t0) ? '' : ' (오늘 포함, 내일부터면 ' + Math.max(0, n - 1) + '일)'); }; O.push('- **' + m[1] + '**: 생산 ' + one(at(m[2], m[3])) + (pr ? '\n  - 사전 조립 ' + one(at(pr[1], pr[2])) : '')); });
        return O.length ? '🔖 📅 **생산까지 남은 근무일**\n\n' + O.join('\n') + '\n\n주말과 앱에 등록된 휴일을 뺐습니다. 본인 연차와 회사 공동연차는 뺀 것이 아닙니다. ' + ((/\d{1,2}\/\d{1,2} [^\n]*일정 메일 기준입니다\./.exec(t) || [''])[0]) : t;
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { var r = o.apply(this, arguments), x = planNum9(q), fx = fxAsk9(q), mr = null; if (fx) { FX9 = fx; return { direct: '_qaFxAns9', q: String(q) }; } if (!x && isPlan9() && (mr = numMore9(q))) { if (mr.k === 'one') { x = { k: 'n', w: mr.w, more: 1 }; } else { MO9 = mr; return { direct: '_qaPlanMore9', q: String(q) }; } } if (!x) return r; X9 = { k: x.k, more: x.more, w: root._qaNorm ? root._qaNorm(x.w) : x.w, d: r && r.direct && typeof root[r.direct] === 'function' ? function () { return root[r.direct](r.q || String(q)); } : null }; return { direct: '_qaPlanNum9', q: String(q) }; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { if (planNum9(q) || fxAsk9(q) || (isPlan9() && numMore9(q))) return false; return sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🌙 "밤새 온 메일"(2026-12-30) — 프로젝트에 배치된 것만 세어 0건이라 했고, 쉬고 온 아침에는 전날 저녁부터만 봤다. 편지함에서 마지막 근무일 저녁 6시부터 오늘 아침 9시까지를 코드가 적는다. */
(function (root) {
    'use strict';
    var nightAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 32 && /^(밤새|밤\s*사이|간밤에?|어젯\s*밤에?|지난\s*밤에?)\s*(에\s*)?(나한테\s*|내게\s*)?(온|들어온|받은|도착한|메일)/.test(s) && /메일|온\s*거|온\s*것|왔/.test(s) && !/고객|답장|써\s*줘|초안|내가|프로젝트|요약/.test(s); };
    var holAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 32 && /^(연휴|휴일|주말|쉬는\s*(동안|사이|날))\s*(동안|사이|에|중에)?\s*(에)?\s*(나한테\s*)?(뭐|무슨|온|들어온|메일)/.test(s) && /메일|온\s*거|온\s*것|왔|들어왔/.test(s) && !/고객|답장|써\s*줘|초안|내가|걱정|요약/.test(s); };
    /** 지금 → [마지막 근무일 18시, 오늘 9시(아직 전이면 지금)] */
    var nightSpan9 = function (now, off) { var D = 864e5, n = new Date(now), t = +new Date(n.getFullYear(), n.getMonth(), n.getDate()), a = t - D; for (var i = 0; i < 14 && off(a); i++) a -= D; /* 주말보다 길게 쉬고 온 날은 마지막 근무일 낮부터 — 그날 일찍 들어가면 낮에 온 글이 빠졌다 */ return [a + (a < t - 3 * D - 36e5 ? 0 : 18) * 36e5, Math.min(+now, t + 9 * 36e5)]; };
    /** 목록에서 같은 글로 묶는 열쇠 — 제목 끝까지 본다(앞 42자만 봐서 다른 부탁이 하나로 합쳐졌다) */
    var nightKey9 = function (sj) { return String(sj || '').normalize('NFC').replace(/^\s*((re|fw|fwd|회신|전달|回复|答复|转发)\s*\d*\s*[:：]\s*)+/gi, '').replace(/\s+/g, '').toLowerCase(); };
    /** 답을 바라는 글로 읽히나 */
    var nightAskd9 = function (tx) { return /\?|？|문의|부탁|요청|회신|확인해|알려\s*주|please|could you|can you/i.test(String(tx || '')); };
    /** 여행·숙소·쇼핑 예약처럼 회사 일이 아닌 개인 글 — 화면을 옆 사람과 같이 볼 때 나오면 안 된다 */
    var nightOwn9 = function (tx) { return /트립닷컴|trip\.com|booking\.com|agoda|아고다|airbnb|항공편|탑승권|e-?ticket|호텔\s*예약|숙소\s*예약|배송\s*(출발|완료)|주문이?\s*(완료|접수)/i.test(String(tx || '')); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.nightOwn9 = nightOwn9; module.exports.nightKey9 = nightKey9; module.exports.nightAskd9 = nightAskd9; module.exports.nightAsk9 = nightAsk9; module.exports.holAsk9 = holAsk9; module.exports.nightSpan9 = nightSpan9; return; }
    root._qaNightKey9 = nightKey9; root._qaNightOwn9 = nightOwn9;
    root._qaNightBox9 = async function () {
        var p2 = function (n) { return ('0' + n).slice(-2); }, off = function (v) { var z = new Date(v + 36e5); return z.getDay() % 6 === 0 || !!(root.isHoliday && root.isHoliday(z.getFullYear() + '-' + p2(z.getMonth() + 1) + '-' + p2(z.getDate()))); }, now = Date.now(), R = nightSpan9(now, off), B = null; try { B = await root._qaBoxLater9(R[0]); } catch (e) { B = null; }
        if (!B) return '🔖 🌙 그룹웨어 편지함을 읽지 못했습니다. 로그인을 확인하고 다시 물어 주세요.';
        var A = root.QA_AWAY9, at = function (v) { var z = new Date(v); return (z.getMonth() + 1) + '/' + z.getDate() + ' ' + p2(z.getHours()) + ':' + p2(z.getMinutes()); }, me = String(root._appUserKey || root._nasAccount || '').toLowerCase(), nm = String((root.getActiveUserName && root.getActiveUserName()) || ''), T = {}, L = [], ad = 0, long = R[1] - R[0] > 20 * 36e5;
        B.filter(function (y) { return y.t >= R[0] && y.t < R[1] && !(me && String(y.f).toLowerCase().indexOf(me + '@') >= 0) && !(nm && y.w === nm); }).sort(function (a, b) { return b.t - a.t; }).forEach(function (y) {
            if (A.priv.test(y.sj) || nightOwn9(y.w + ' ' + y.f + ' ' + y.sj)) return; var tx = y.sj + ' ' + String(y.c).slice(0, 90); if (A.ad.test(tx) || /신간\s*보고서|스팸\s*리포트|\[AntiSpam\]|last\s*call\b.*(conference|register|expo)|webinar/i.test(y.sj)) { ad++; return; }
            var k = nightKey9(y.sj) || y.k; if (T[k]) { T[k].n++; return; } T[k] = { y: y, n: 1, sys: /^\s*AUTOREPLY|^\s*자동\s*(회신|응답)|out of office/i.test(y.sj) || A.auto.test(y.f + ' ' + y.sj) || A.sys.test(y.f + ' ' + y.sj) || /^(admin|noreply|no-reply)@/i.test(y.f), my: String(y.to).toLowerCase().indexOf(me) >= 0 && !!me || !!nm && String(y.to).indexOf(nm) >= 0 }; L.push(T[k]);
        });
        var li = function (o) { var c = /DOCTYPE|http-equiv|html, body/i.test(o.y.c) ? '' : String(o.y.c).replace(/^\s*(안녕\S*\s*[.,!]?\s*)/, '').replace(/\s+/g, ' ').slice(0, 130); return '- ' + at(o.y.t) + ' **' + o.y.w + '** — ' + String(o.y.sj).replace(/\*/g, '').slice(0, 90) + (o.n > 1 ? ' (' + o.n + '통)' : '') + (c ? '\n  - ' + c + (String(o.y.c).length > 130 ? '…' : '') : ''); }, P = L.filter(function (o) { return !o.sys; }), M = P.filter(function (o) { return o.my; }).map(function (o, i) { return [nightAskd9(o.y.sj + ' ' + o.y.c) ? 0 : 1, i, o]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; }), C = P.filter(function (o) { return !o.my; }), Y = L.filter(function (o) { return o.sys; });
        return '🔖 🌙 **' + (L.length ? (long ? '쉬는 동안' : '밤새') + ' 온 메일 ' + L.length + '건' : (long ? '쉬는 동안' : '밤새') + ' 온 메일은 없습니다') + (P.length ? ' — 사람이 보낸 것 ' + P.length + '건' : '') + '**\n' + at(R[0]) + ' ~ ' + at(R[1]) + (long ? (new Date(R[0]).getHours() ? ' (마지막 근무일 저녁부터)' : ' (마지막 근무일부터)') : '') + (M.length ? '\n\n**나에게 온 것** (묻거나 부탁하는 글부터)\n' + M.slice(0, 12).map(li).join('\n') : '') + (C.length ? '\n\n**참조나 다른 분께 온 것**\n' + C.slice(0, 12).map(li).join('\n') : '') + (Y.length ? '\n\n**시스템 알림**\n' + Y.slice(0, 6).map(li).join('\n') : '') + (M.length > 12 || C.length > 12 || Y.length > 6 ? '\n\n많아서 갈래마다 앞의 것만 적었습니다.' : '') + '\n\n' + (ad ? '광고와 스팸 알림 ' + ad + '통은 뺐습니다. ' : '') + (P[0] ? '편지함 목록의 앞부분만 읽었습니다. "' + P[0].y.w + ' 님 메일 자세히" 로 이어서 물으시면 됩니다.' : L.length ? '편지함 목록의 앞부분만 읽었습니다.' : '');
    };
    var rested = function () { var p2 = function (n) { return ('0' + n).slice(-2); }, R = nightSpan9(Date.now(), function (v) { var z = new Date(v + 36e5); return z.getDay() % 6 === 0 || !!(root.isHoliday && root.isHoliday(z.getFullYear() + '-' + p2(z.getMonth() + 1) + '-' + p2(z.getDate()))); }); return R[1] - R[0] > 20 * 36e5; };
    var na0 = nightAsk9; nightAsk9 = function (q) { return na0(q); };   /* 쉬고 온 날 "쉬는 동안 온 메일" 은 하실 일까지 묶어 주는 답으로 — 편지함 목록만 보면 휴가 낸 날의 글이 빠져 "없습니다" 라고 했다 */
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var AW = 0, w = function (q) { if (root._qaAwayBook9 && Date.now() - AW > 6e5 && /메일/.test(String(q).slice(0, 80)) && /써\s*(줘|주)|작성/.test(String(q).slice(0, 120))) { AW = Date.now(); root._qaAwayBook9(true).catch(function () { AW = 0; }); /* 받는 분 부재 — 초안이 될 때까지 읽어 둔다 */ } return nightAsk9(q) ? { direct: '_qaNightBox9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return nightAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🛠 "해 줘" 부탁 — 앱에 이미 있는 기능인데 AI 가 "못 합니다" 로 끝냈다(2026-12-30 열여섯 가지 실측).
 *  간트 업무 추가는 초안과 단추로, 알람과 공지 예약은 등록 창을 채워 열기까지, 인사 신청서와 출장 신청은 어디서 하는지 바르게.
 *  저장·등록·상신은 모두 사람이 누른다. AI 0회. 끄기 gantt_doit_off=1 */
(function (root) {
    'use strict';
    var DO = '(?:해\\s*)?(?:줘|주세요|주라|줄래|놔|놓아|라)';
    /** "… 추가해줘, 1/5까지" → 뒤에 붙인 날짜와 담당을 앞으로 */
    var tidy9 = function (q) { var s = String(q || '').trim().replace(/[.!~]+$/, ''), m = /^(.*?(?:줘|주세요))\s*[,.]?\s+((?:담당|(?:20\d\d[-./]\s*)?\d{1,2}\s*[-./월]|오늘|내일|모레|오전|오후).{0,40})$/.exec(s); return m ? m[2] + ' ' + m[1] : s; };
    /** '다음 주 월요일'·'금요일'·'월말'·'3일 뒤' → '1/4'. 못 바꾸면 오늘로 채워져 지난 시각의 알람이 됐다(2026-12-30 실측) */
    var relDay9 = function (q, now) {
        var n = new Date(now || Date.now()), y = n.getFullYear(), m = n.getMonth(), d = n.getDate(), dw = (n.getDay() + 6) % 7, WD = '월화수목금토일', f = function (x) { var t = new Date(y, m, d + x); return (t.getMonth() + 1) + '/' + t.getDate(); };
        return String(q || '').replace(/(이번\s*주|금주|다다음\s*주|다음\s*주|차주|내주)?\s*(돌아오는\s*)?([월화수목금토일])요일/g, function (a, w, z, c, at, all) { var i = WD.indexOf(c), x = i - dw; if (w) x += /다다음/.test(w) ? 14 : /다음|차주|내주/.test(w) ? 7 : 0; else if (x < 0 || (x === 0 && z)) x += 7; if (!w && /\d\s*일?\s*[(（]?\s*$/.test(all.slice(0, at))) return a; return (/^\s/.test(a) ? ' ' : '') + f(x); })
            .replace(/(\d{1,2})\s*일\s*(뒤|후)(?=\s|에|까지)/g, function (a, k) { return f(+k); }).replace(/(일주일|1주일?)\s*(뒤|후)(?=\s|에|까지)/g, f(7)).replace(/글피/g, f(3)).replace(/(이번\s*달\s*말|이달\s*말|(^|\s)월말)(?=\s|에|까지)/g, function (a) { var t = new Date(y, m + 1, 0); return (/^\s/.test(a) ? ' ' : '') + (t.getMonth() + 1) + '/' + t.getDate(); });
    };
    /** 말 → {k: 'cal'|'add'|'ok'|'alarm'|'notice'|'card'|'shift'|'trip'} | null */
    var doKind9 = function (q, pend) {
        var s = tidy9(q); if (!s || s.length > 140 || /#G\d|\?|？|어떻게|방법|했어|했나|됐|목록|내역\s*보/.test(s)) return null;
        if (pend && /^(네|응|예|그래|이대로|그대로)?[,\s]*추가\s*해?\s*(줘|주세요)$/.test(s)) return { k: 'ok' };
        if (/카드(를|도)?\s*(안|못)\s*찍(었|고)\S*$|카드\s*찍는\s*(거|것)(을|를)?\s*(깜빡|잊|까먹)/.test(s)) return { k: 'card' };
        if (/카드\s*(누락|미\s*체크|안\s*찍)/.test(s) && /사유서|작성|신청|써|올려/.test(s)) return { k: 'card' };
        if (/근무\s*변동계/.test(s) && /작성|신청|써|올려/.test(s) && !/승인/.test(s)) return { k: 'shift' };
        if (/출장\s*(신청서?|품의서?)/.test(s) && /작성|신청|써|올려|기안/.test(s) && !/보고서|메일|정산/.test(s)) return { k: 'trip' };
        if (/하라고\s*(좀\s*)?(알려|말해)\s*(줘|주세요)$/.test(s) && /\d\s*시|\d:\d\d|오늘|내일|모레|요일|\d\/\d/.test(s) && !/에게|한테|님께/.test(s)) return { k: 'alarm' };
        if (!new RegExp('(등록|추가|예약|잡아|넣어|올려|걸어|맞춰|만들어|설정|알람|공지)\\s*' + DO + '$').test(s) || /게시판|주소록|메일\s*키워드|이슈\s*카드|일일\s*(노트|보고|업무)|회의실|jira|지라/i.test(s)) return null;
        var when = /\d{1,2}\s*시|\d{1,2}:\d{2}|오늘|내일|모레|\d{1,2}\s*월\s*\d{1,2}|\d{1,2}\/\d{1,2}|요일|다음\s*주|이번\s*주/.test(s);
        if (/공지/.test(s)) return { k: 'notice' };
        if (/알람|리마인더|리마인드/.test(s)) return when && !/핀셋|간트|결재|메일\s*알람|꺼/.test(s) ? { k: 'alarm' } : null;
        if (/(간트(\s*차트)?\s*에|업무(를|로|\s*하나)?\s*(새로\s*)?(추가|등록))/.test(s) && !/캘린더|달력/.test(s)) return { k: 'add' };
        if (/일정|회의|미팅|캘린더|달력/.test(s) && when) return { k: 'cal' }; return null;
    };
    /** 간트에 넣을 이름만 남긴다. words = 프로젝트 이름 낱말 */
    var addName9 = function (q, words) {
        var s = ' ' + String(q || '').trim().replace(/[.!~]+$/, '') + ' '; (words || []).forEach(function (w) { if (w.length > 2) s = s.replace(new RegExp('\\s' + w.replace(/[^\w가-힣]/g, '.') + '(\\s*\\d+(\\.\\d+)?(인치|")?)?\\s*(프로젝트)?(에|의|에다)?(?=\\s)', 'ig'), ' '); });
        s = s.replace(/\s간트(\s*차트)?\s*에(다가?|도)?\s/g, ' ').replace(/\s간트(\s*차트)?(?=\s)/g, ' ').replace(/,?\s*담당(자)?\s*(은|는|:|이)?\s*[가-힣]{2,4}(\s*(책임|선임|매니저|팀장|님))*(\s*(으로|로))?/g, ' ').replace(/\s((20\d\d\s*[-./년]\s*)?\d{1,2}\s*[-./월]\s*\d{1,2}\s*일?|오늘|내일|모레)\s*(까지|부터|에|로)?(?=\s)/g, ' ')
            .replace(new RegExp('\\s*(이라는|라는|이라고|라고)?\\s*(업무|할\\s*일)?(을|를|로|으로|도)?\\s*(하나|한\\s*줄)?\\s*(새로)?\\s*(추가|등록|넣어|만들어|올려)\\s*' + DO + '\\s*$'), ' '); return s.replace(/["'“”]/g, '').replace(/\s+/g, ' ').trim();
    };
    /** 알람·공지에 적을 말만 */
    var sayCore9 = function (q) {
        var s = ' ' + String(q || '').trim().replace(/[.!~]+$/, '').replace(/\s*하라고\s*(좀\s*)?(알려|말해)\s*(줘|주세요)$/, '') + ' '; s = s.replace(/\s((20\d\d\s*[-./년]\s*)?\d{1,2}\s*[-./월]\s*\d{1,2}\s*일?|오늘|내일|모레)(에)?(?=\s)/g, ' ').replace(/\s(오전|오후|아침|저녁|밤)?\s*\d{1,2}(시(\s*(반|\d{1,2}\s*분))?|:\d{2})(에|쯤)*(?=\s)/g, ' ').replace(/\s(오전|오후|아침|저녁)(에)?(?=\s)/g, ' ').replace(/^\s*에(?=\s)/, ' ').replace(/\s(우리\s*)?(팀\s*전체|팀원\s*(전체|모두|전원)?|전\s*팀원)(에게|에|한테|로)?(?=\s)/g, ' ').replace(/\s(나(에게|한테)|팀(에|원들?에게)?)(?=\s)/g, ' ')
            .replace(new RegExp('\\s*(하라고|라고|으?로|을|를)?\\s*(업무\\s*)?(알람|리마인드|리마인더|공지(\\s*메일)?)(을|를|으?로)?\\s*(하나|좀)?\\s*(등록|추가|예약|넣어|올려|걸어|맞춰|만들어|설정)?\\s*' + DO + '\\s*$'), ' '); return s.replace(/["'“”]/g, '').replace(/\s+/g, ' ').trim();
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.doKind9 = doKind9; module.exports.addName9 = addName9; module.exports.tidy9 = tidy9; module.exports.sayCore9 = sayCore9; module.exports.relDay9 = relDay9; return; }
    var put = function (q, t, x) { var H = root._ganttQaHistory = root._ganttQaHistory || []; H.push({ role: 'user', text: q }); H.push(Object.assign({ role: 'ai', text: t, uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), question: q, route: { cls: 'project', local: true } }, x || {})); if (root._renderGanttQaMessages) { try { root._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } } };
    var iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }, dayOf = function (q) { var x = root._insaGuideDateOf ? root._insaGuideDateOf(q) : ''; return x && x < iso(new Date(Date.now() - 60 * 864e5)) ? (+x.slice(0, 4) + 1) + x.slice(4) : x; }, md = function (x) { return +x.slice(5, 7) + '/' + +x.slice(8, 10); };
    root._qaDayIso9 = function (q) { return dayOf(relDay9(q)); };
    var timeOf = function (q) { var t = root._insaGuideTimeOf ? root._insaGuideTimeOf(q) : '', m = /(오전|아침|오후|저녁|밤)?\s*(\d{1,2})\s*(?:시(?:\s*(반|(\d{1,2})\s*분))?|:(\d{2}))/.exec(q); if (!m) return t || ''; var h = +m[2], n = m[3] === '반' ? 30 : +(m[4] || m[5] || 0); if (/오후|저녁|밤/.test(m[1] || '') && h < 12) h += 12; return h > 23 || n > 59 ? '' : ('0' + h).slice(-2) + ':' + ('0' + n).slice(-2); };
    var form = async function (q, alarm) {
        var q0 = q, no = ''; q = relDay9(q); var c = sayCore9(q), d0 = dayOf(q), d = d0 || iso(new Date()), t = timeOf(q), nm = alarm ? '알람' : '공지'; if (c.length < 2) return '📌 무엇을 ' + (alarm ? '알려 드릴지' : '공지할지') + ' 한 줄로 적어 주세요. 예: "내일 오전 10시에 도면 보내라고 알람 해줘"';
        if (t && +t.slice(0, 2) >= 1 && +t.slice(0, 2) <= 6 && !/오전|새벽|아침|\d:\d/.test(q)) { t = (+t.slice(0, 2) + 12) + t.slice(2); no += '\n- 오전인지 오후인지 적지 않으셔서 **오후** 로 읽었습니다.'; }
        if (!d0 && /다음\s*주|이번\s*주|차주|다음\s*달/.test(q)) no += '\n- 날짜를 정확히 읽지 못해 오늘로 두었습니다. **날짜를 꼭 고쳐 주세요.**';
        else if (d === iso(new Date()) && t && t <= new Date().toTimeString().slice(0, 5)) { if (d0) no += '\n- 오늘 그 시각은 이미 지났습니다. **날짜나 시각을 고쳐 주세요.**'; else { d = iso(new Date(Date.now() + 864e5)); no += '\n- 오늘 그 시각은 이미 지나 **내일** 로 적었습니다.'; } }
        var dl = md(d) + '(' + '일월화수목금토'[new Date(d + 'T00:00:00').getDay()] + ')';
        if (root._tgqaRemote) return '📌 ' + nm + ' 등록 창은 PC 앱에서만 열립니다. PC 에서 같은 말을 해 주세요.\n\n- 내용: ' + c + '\n- 날짜: ' + dl + (t ? ' ' + t : '') + no;
        var set = function (id, v) { var e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } };
        if (alarm) await root.openTaskReminder(c, c); else { await root.openNoticeModal(); set('nm-title', c); set('nm-body', c); var r = document.getElementById('nm-mode-recur'); if (r) { r.checked = true; root._nmToggleMode(); } var g = document.getElementById('nm-datemode-range'); if (g) { g.checked = true; root._nmToggleDateMode(); } }
        set('nm-recur-start', d); set('nm-recur-end', d); if (t) set('nm-recur-send-time', t);
        return '📌 **' + nm + ' 등록 창을 채워 열었습니다.** 아직 등록하지 않았습니다.\n\n- 내용: ' + c + '\n- 날짜: ' + dl + '\n- 시각: ' + (t || '적지 않으셔서 창의 기본 시각 그대로') + '\n- 받는 분: ' + (alarm ? '나' : (/팀\s*전체|팀원|팀에/.test(q0) ? '팀 전체를 ' : '') + '창에서 골라 주세요') + no + '\n\n창에서 확인하고 **직접 저장**해 주세요. ' + (alarm ? '설정의 "업무 알람" 이 켜져 있어야 나갑니다.' : '설정의 "공지 메일" 이 켜져 있어야 나갑니다.');
    };
    var addRow = async function (q) {
        q = relDay9(q);
        var g = root._qaGanttSourcesFor ? await root._qaGanttSourcesFor(q) : null, men = root._qaProjMentioned ? await root._qaProjMentioned(q) : null, src = ((g && g.srcs) || []), open = src.filter(function (x) { return x.open; })[0], here = document.title || '';
        if (men && src.length === 1 && !src[0].open) return { t: '➕ **' + src[0].file + '** 프로젝트에 넣으려면 먼저 그 프로젝트를 열어야 합니다. "' + src[0].file + ' 열어줘" 라고 하신 뒤 같은 말을 다시 해 주세요.' };
        if (!(root.globalData || (typeof globalData !== 'undefined' && globalData) || []).length || !root._parseGanttAddDraftBlock) return { t: '➕ 열린 프로젝트가 없습니다. 프로젝트를 먼저 열어 주세요.' };
        var f = String((open && open.file) || (src[0] && src[0].file) || ''), nq = root._qaNorm ? root._qaNorm(q) : q, nm = addName9(nq, men ? (f.match(/[A-Za-z]{3,}|[가-힣]{2,}/g) || []) : []); if (nm.length < 2) return { t: '➕ 어떤 업무를 넣을지 이름을 적어 주세요. 예: "간트에 포장 도면 확인 업무 추가해줘, 1/5까지"' };
        var d = dayOf(q), td = iso(new Date()), who = (/담당(?:자)?\s*(?:은|는|:|이)?\s*([가-힣]{2,4}?)(?:\s*(?:책임|선임|매니저|팀장|님|으로|로)|[\s,.]|$)/.exec(q) || [])[1] || '';
        var D = Object.assign({ ok: true, id: 'ganttAdd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) }, root._parseGanttAddDraftBlock('업무명: ' + nm + '\n레벨: 1\n' + (who ? '담당: ' + who + '\n' : '') + '시작일: ' + (d && !/까지/.test(q) ? d : td) + '\n완료일: ' + (d || td) + '\n상태: 진행')); if (root._qaRowPin9) D._pin = root._qaRowPin9([]); root._qaWhoCell9(D); root._ganttQaPendingAddDraft = D;
        return { t: '프로젝트: **' + (f || here) + '**\n\n' + root._aiGanttAddDraftPreviewMd(D), x: { ganttAddDraftId: D.id } };
    };
    var trip = async function () {
        var L = []; try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=draft&duration=24&searchtype=formName&keyword=' + encodeURIComponent('출장') + '&limit=20')).json(); L = ((j || {}).docs || []).filter(function (x) { return /출장\s*신청/.test(String(x.formName || '') + String(x.title || '')); }); } catch (e) { L = []; }
        return '🧳 **출장 신청은 그룹웨어 전자결재에서 합니다.** 양식은 "국내 출장 신청서" 와 "해외 출장 신청서" 두 가지입니다. 앱은 아직 이 양식의 칸을 채우지 못합니다.' + (L.length ? '\n\n**지난번에 올리신 것** (그대로 복사해 고치시면 빠릅니다)\n' + L.slice(0, 3).map(function (x) { return '- ' + String(x.draftedAt || '').slice(0, 10) + ' ' + String(x.title || x.formName).slice(0, 80); }).join('\n') : '') + '\n\n**하실 곳:** 그룹웨어 ▸ 전자결재에서 "출장 신청서" 양식을 찾아 여시면 됩니다';
    };
    root._qaDoIt9 = async function (q) {
        if (localStorage.getItem('gantt_doit_off') === '1') return false; var K = doKind9(q, root._ganttQaPendingAddDraft); if (!K || K.k === 'cal') return false;
        if (K.k === 'ok') { (root._ganttQaHistory = root._ganttQaHistory || []).push({ role: 'user', text: q }); root._aiApplyPendingGanttAddDraft(root._ganttQaPendingAddDraft.id); return true; }
        if (K.k === 'add') { var a = await addRow(tidy9(q)); put(q, a.t, a.x); return true; }
        if (K.k === 'alarm' || K.k === 'notice') { put(q, await form(tidy9(q), K.k === 'alarm')); return true; }
        if (K.k === 'trip') { put(q, await trip()); return true; }
        put(q, K.k === 'card' ? '🧑‍💼 **카드누락 사유서는 인사관리에서 씁니다.** 앱은 아직 이 신청서의 칸을 채우지 못합니다.\n\n**하실 곳:** 인사관리 ▸ 카드누락사유서 내역 메뉴\n**미리 정할 것:** 빠진 날짜, 출근인지 퇴근인지, 실제 시각, 사유\n\n"카드누락사유서 내역 보여줘" 라고 하시면 지금까지 쓴 것을 읽어 드립니다.' : '🧑‍💼 **근무변동계는 인사관리에서 씁니다.** 앱은 아직 이 신청서의 칸을 채우지 못합니다.\n\n**하실 곳:** 인사관리 ▸ 근무변동계 작성내역 메뉴\n\n출퇴근 시각만 바꾸시는 것이면 "근무계획 수정 신청해줘", 늦게까지 일하신 것이면 "연장근무 신청해줘" 는 앱이 칸을 채워 드립니다.'); return true;
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { try { var k = doKind9(q, null); if (k && localStorage.getItem('gantt_doit_off') !== '1') return null;   /* 앞 단계(js/109)가 먼저 답해 버리면 여기까지 오지 않는다. 제품 이름이 든 회의를 등록하라는 말을 "그 업무가 언제냐" 로 답해 초안이 화면에서 사라졌다 */ } catch (e) { /* 그대로 */ } return o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var hook = function () {
        var s = root.sendGanttQaMessage; if (typeof s !== 'function') { setTimeout(hook, 400); return; } if (s._doit9) return;
        var f = async function () { var i = document.getElementById('gantt-qa-input'), q = i ? i.value.trim() : '', done = false; try { done = await root._qaDoIt9(q); } catch (e) { done = false; if (root._issueLog) { try { root._issueLog('doit-fail', String(e && e.message || e)); } catch (e2) { /* 무시 */ } } } if (done) { if (i && i.value.trim() === q) i.value = ''; return; } return s.apply(this, arguments); };
        Object.keys(s).forEach(function (k) { f[k] = s[k]; }); f._doit9 = true; root.sendGanttQaMessage = f;
    }; hook();
})(typeof window !== 'undefined' ? window : globalThis);

/** 📎 "언제" 를 물었는데 답에 날짜가 없거나 다른 이야기일 때 — 물음의 낱말이 가장 많이 겹치고 날짜가 적힌 메일 문장을 그대로 붙인다(2026-12-30).
 *  코드 답은 간트에 정리된 것만 봐서, 같은 일의 새 날짜가 메일이나 배치 전 보관함에 있어도 몰랐다. AI 0회. 끄기 gantt_whennote_off=1 */
(function (root) {
    'use strict';
    var DT = /\d{1,2}\/\d{1,2}|\d{1,2}\s*월\s*\d{1,2}\s*일|\b\d{1,2}(st|nd|rd|th)?\s*(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\b|\b(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?\s*\d{1,2}\b|~\d{1,2}\/\d{1,2} 주/i;
    var whenAsk9 = function (q) { var s = String(q || '').trim(); return s.length > 6 && s.length < 60 && /언제|며칠|날짜/.test(s) && !/#G|써\s*(줘|주)|초안|등록|예약|알람|메일\s*(보냈|왔|언제)|환율|연차|휴가|출근|퇴근|회의|복귀|돌아와|생산|조립|양산|단종|처음|마지막/.test(s); };
    var words = function (t) { return String(t).toLowerCase().split(/[^a-z0-9가-힣]+/).filter(function (w) { return w.length > 1 && !/^\d+$/.test(w); }); };
    /** 그 문장에 적힌 가장 늦은 날(월/일)이 오늘보다 앞인가 — 지난 예정을 앞으로의 일처럼 보이지 않게 */
    var gone9 = function (h, now) { var m, R9 = /(?:^|[^\d\/.])(\d{1,2})\/(\d{1,2})(?![\d\/])/g, mx = 0, d0 = new Date(h.ts); while ((m = R9.exec(h.text))) { if (+m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) continue; var d = new Date(d0.getFullYear(), m[1] - 1, +m[2]); if (d < +d0 - 180 * 864e5) d.setFullYear(d.getFullYear() + 1); mx = Math.max(mx, +d); } var t = new Date(now); t.setHours(0, 0, 0, 0); return !!mx && mx < +t && /예정|까지|가능|계획|expected|\bwill\b|target|by\s/i.test(h.text); };
    /** {terms, hits}, 답 글, 지금 → 붙일 문장(많아야 둘) */
    var whenPick9 = function (R, txt, now) {
        var W = (R.terms || []).filter(function (w) { return !/^(고객|신규|이번|다음|내|우리|돼|된대|준비|일정)$/.test(w); }), need = Math.max(2, Math.ceil(W.length * 0.6)); if (W.length < 2) return [];
        var L = (R.hits || []).filter(function (h) { if (!/^(📧|📥|📊)/.test(h.where) || !h.ts || h.ts > now + 864e5 || now - h.ts > 45 * 864e5 || !DT.test(h.text) || /^\[출처\]|제목\s*:|subject\s*:/i.test(h.text) || (/요청|request/i.test(h.text) && !/예정|까지|완료|가능|expected|will\b/i.test(h.text))) return false; h.k = h.terms.filter(function (w) { return W.indexOf(w) >= 0; }).length; return h.k >= need; });
        L.sort(function (a, b) { return b.k - a.k || b.ts - a.ts; }); var K = {}, O = []; L.forEach(function (h) { var x = h.text.replace(/[^A-Za-z0-9가-힣]/g, '').slice(0, 50); if (K[x] || h.k < L[0].k || O.some(function (y) { var a = words(y.text), b = words(h.text), n = a.filter(function (w) { return b.indexOf(w) >= 0; }).length; return n >= Math.min(a.length, b.length) * 0.6; })) return; K[x] = 1; O.push(h); }); O.sort(function (a, b) { return b.ts - a.ts; });
        // 이미 됐다는 새 글이 있으면 앞선 예정은 빼고 그것을 — 풀린 일을 예정으로 보여 주면 안 된다
        var DN = /되었|됐|완료|마쳤|끝났|받았습니다|도착(함|했|하였)|\breleased\b|\bcompleted\b|\bshipped\b|\barrived\b/i, NO = /\bwill\b|expected|to be |target|예정|되면|완료\s*(후|되는|시|전)|요청|문의|여부|까지|아직|않/, dn = (R.hits || []).filter(function (h) { return /^(📧|📥|📊)/.test(h.where) && h.ts && h.ts <= now + 864e5 && now - h.ts < 45 * 864e5 && DN.test(h.text) && !NO.test(h.text) && !/^\[출처\]/.test(h.text) && h.terms.filter(function (w) { return W.indexOf(w) >= 0; }).length >= need; }).sort(function (a, b) { return b.ts - a.ts; })[0];
        if (dn && (!O.length || dn.ts > O[0].ts)) O = dn.terms.filter(function (w) { return W.indexOf(w) >= 0; }).length >= (O[0] || { k: 0 }).k ? [dn] : [dn, O[0]];
        O.forEach(function (h) { h.gone = h !== dn && gone9(h, now); });
        var sq = String(txt || '').replace(/\s/g, ''); return O.filter(function (h) { return sq.indexOf(h.text.replace(/\s/g, '').slice(0, 40)) < 0; }).slice(0, 2);
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.whenAsk9 = whenAsk9; module.exports.whenPick9 = whenPick9; return; }
    var line9 = function (h) { var d = new Date(h.ts), w = h.where.replace(/^\S+\s*/, '').replace(/^[^▸]*▸\s*/, ''); return '- ' + (d.getMonth() + 1) + '/' + d.getDate() + ' "' + h.text.replace(/\*/g, '').replace(/^\s*\[[^\]]{2,6}\]\s*/, '').slice(0, 260) + '"' + (h.gone ? ' — **적힌 날이 지났습니다. 그대로 됐는지는 확인해 주세요**' : '') + ' (' + w.slice(0, 70) + (/^📥/.test(h.where) ? ', 배치 전 메일' : '') + ')'; };
    var hook = function () {
        var s = root.sendGanttQaMessage; if (typeof s !== 'function' || !s._doit9 || !s._neg9) { setTimeout(hook, 700); return; } if (s._when9) return;
        var f = async function () {
            var i = document.getElementById('gantt-qa-input'), q = i ? i.value.trim() : '', n = (root._ganttQaHistory || []).length, P = null;
            try { if (whenAsk9(q) && !/없으면\s*안|바쁜\s*날|한가한\s*날/.test(q) && root._qaAppSearchTool && localStorage.getItem('gantt_whennote_off') !== '1') P = Promise.resolve(root._qaAppSearchTool({ q: root._qaNorm ? root._qaNorm(q) : q, _raw: 1 })).catch(function () { return null; }); } catch (e) { P = null; }
            if (P) root._qaWhenEv9 = { at: Date.now(), p: P.then(function (R) { return R && R.hits ? whenPick9(R, '', Date.now()).map(line9).join('\n') : ''; }).catch(function () { return ''; }) };
            var r; try { r = await s.apply(this, arguments); } finally { if (P) root._qaWhenEv9 = null; } if (!P) return r;
            try {
                var A = (root._ganttQaHistory || []).slice(n).filter(function (m) { return m.role === 'ai' && !m.rawHtml && !m.pending; }), g = A[0]; if (!g || /📎 \*\*메일에/.test(String(g.text || ''))) return r;
                var add = P.then(function (R) { if (!R || !R.hits || (root._ganttQaHistory || []).indexOf(g) < 0) return; var L = whenPick9(R, A.map(function (m) { return m.text; }).join('\n'), Date.now()); var AT = A.map(function (m) { return m.text; }).join('\n'); if (/🔖 📜|🔖 🧪|🛫 \*\*/.test(AT)) return; /* 의뢰서·발송 안내에 날짜가 있는 답에는 안 붙인다 — 다른 제품 문장이 앞에 섰다 */ if (/에이전트\(/.test(AT)) L = L.filter(function (h) { var D = h.text.match(/\d{1,2}\/\d{1,2}/g) || []; return !D.length || D.some(function (x) { return AT.indexOf(x) < 0; }); }); if (!L.length) return; g.text = '📎 **메일에 적힌 날짜** — 물음과 낱말이 가장 많이 겹치는 문장입니다\n' + L.map(line9).join('\n') + '\n\n' + g.text; if (root._renderGanttQaMessages) root._renderGanttQaMessages(); });
                if (root._tgqaRemote) await add; else await Promise.race([add, new Promise(function (z) { setTimeout(z, 1500); })]);
            } catch (e) { /* 답은 그대로 */ } return r;
        }; Object.keys(s).forEach(function (k) { f[k] = s[k]; }); f._when9 = true; root.sendGanttQaMessage = f;
    }; setTimeout(hook, 1200);
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔒 메일에 적힌 비밀번호는 답과 AI 에 싣지 않는다(2026-12-30 실측 — 파일·사이트 비밀번호가 답에 그대로 나왔다). 메일 원문 창에는 그대로 있다.
 *  ⏱ 기다림 말풍선에 몇 초째인지 적는다(멈춘 줄 알고 다시 묻지 않게). */
(function (root) {
    'use strict';
    var V = '([A-Za-z0-9][A-Za-z0-9!@#$%^&*_.+=?~-]{2,40})', HID = '●●●';
    var hidePw9 = function (t) {
        return String(t == null ? '' : t).replace(new RegExp('((?:아이디|ID)\\s*[/·,&]\\s*(?:비밀\\s*번호|비번|PW|password)\\s*[:：=]\\s*)' + V + '\\s*[/,]\\s*' + V, 'gi'), '$1' + HID + ' / ' + HID)
            .replace(new RegExp('((?:비밀\\s*번호|비번|암호)(?:는|은|가)?\\s*(?:대문자|소문자)?\\s*[:：=(\\[]?\\s*["\'“]?)' + V + '(?!\\s*(?:자리|글자|자\\s|번째|회|개월|일마다))', 'g'), function (a, h, v) { return /^\d{1,3}$/.test(v) || v === HID ? a : h + HID; })
            .replace(new RegExp('(\\b(?:password|passwd|passcode|PW)\\b\\s*(?:is\\s+)?[:：=]\\s*["\'“]?)' + V, 'gi'), '$1' + HID).replace(/[^\s"\\]*javax\.mail\.[A-Za-z.…]*/g, '메일 서버 오류');
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.hidePw9 = hidePw9; return; }
    root._qaHidePw9 = hidePw9;
    var asking = 0;   // 무료 AI 길은 메일 분석도 쓰므로 물음에 답하는 동안의 글만 가린다(분석 결과는 간트에 남아 바꾸면 안 된다)
    var ff = root.fetch; if (typeof ff === 'function' && !ff._pw9) { var w = function (u, o) { try { if (o && typeof o.body === 'string' && (/api\.anthropic\.com/.test(String((u && u.url) || u || '')) || (asking && /script\.google\.com\/macros/.test(String((u && u.url) || u || '')) && !/개발단계/.test(o.body)))) { var b = hidePw9(o.body); if (b !== o.body) { JSON.parse(b); o = Object.assign({}, o, { body: b }); } } } catch (e) { /* 그대로 */ } return ff.call(root, u, o); }; Object.keys(ff).forEach(function (k) { w[k] = ff[k]; }); w._pw9 = 1; root.fetch = w; }
    var hook = function () {
        var s = root.sendGanttQaMessage; if (typeof s !== 'function' || !s._when9) { setTimeout(hook, 800); return; } if (s._wait9) return;
        var f = async function () {
            var i = document.getElementById('gantt-qa-input'), q = i ? i.value.trim() : '', n = (root._ganttQaHistory || []).length, at = Date.now(), T = / \(\d+초째\)$/, draw = function () { if (root._renderGanttQaMessages) try { root._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } };
            var tm = setInterval(function () { var c = Math.round((Date.now() - at) / 1000), m = (root._ganttQaHistory || []).slice(n).filter(function (x) { return x && x.pending && x.role !== 'user' && !x.rawHtml; }).pop(); if (c < 5 || c > 240 || !m || typeof m.text !== 'string') return; m.text = m.text.replace(T, '') + ' (' + c + '초째)'; draw(); }, 2000), r;
            asking++; try { r = await s.apply(this, arguments); } finally {
                asking--; clearInterval(tm); var ch = 0, ask = /비밀\s*번호|비번|암호|password|passcode/i.test(q); (root._ganttQaHistory || []).slice(n).forEach(function (m) { if (!m || m.role === 'user' || typeof m.text !== 'string') return; var x = m.pending ? m.text : m.text.replace(T, ''); if (!ask) x = hidePw9(x); if (/에이전트\([^\n]*초_/.test(x)) x = x.replace(/\n+---\s*\n📅 \*\*[^\n]*든 업무가 없습니다\.[\s\S]*$/, '');   // AI 가 답을 찾았으면 '업무 이름에 없다' 는 앞 답은 군더더기다
                    if (x !== m.text) { m.text = x; ch = 1; } }); if (ch) draw();
            } return r;
        }; Object.keys(s).forEach(function (k) { f[k] = s[k]; }); f._wait9 = true; root.sendGanttQaMessage = f;
    }; setTimeout(hook, 1500);
})(typeof window !== 'undefined' ? window : globalThis);

/** ✏️ 초안이 나온 뒤에 하는 말 — "취소" 는 "중단할 작업이 없다" 며 초안을 남겼고, 업무 초안은 화면만 바뀌고 넣을 값은 옛것이었고, 메일은 말하지 않은 참조가 빠졌다(2026-12-30 실측).
 *  저장·발송은 그대로 사람이 한다. 끄기 gantt_draftfix_off=1 */
(function (root) {
    'use strict';
    var cancelAsk9 = function (q) { return /^(아니\s*(야|요)?[,.\s]*)?(그냥\s*)?((이|그)?\s*(초안|메일|업무|추가|공지)\s*(은|는|을)?\s*)?(취소(해|할래|해\s*줘|해\s*주세요|하자)?|안\s*(할래|보낼래|넣을래)|보내지\s*(마|말아\s*줘)|지워\s*줘|없던\s*(걸|거|일)로(\s*해\s*줘)?)[.!\s]*$/.test(String(q || '').trim()); };
    var V = '\\s*(으?로)?\\s*(바꿔|변경|고쳐|수정|해|잡아|적어|맞춰)?\\s*(해)?\\s*(줘|주세요)?$';
    /** 업무 추가 초안 고치기 — {바뀐 칸} | null. day(글) → 'YYYY-MM-DD' */
    var addFix9 = function (q, day) {
        var P = String(q || '').trim().replace(/[.!]+$/, '').split(/\s*[,，]\s*/), O = {}, ok = P.length > 0 && P.length < 5 && P.every(function (x) {
            var m, d; x = x.trim(); if (x.length > 60 || /\?|뭐야|언제/.test(x)) return false;
            if ((m = new RegExp('^(시작일?|시작\\s*날짜)(은|는|을)?\\s+(.+?)' + V).exec(x))) { d = day(m[3]); if (!d) return false; O.startDate = d; return true; }
            if ((m = new RegExp('^(완료일?|끝나는\\s*날|마감일?|기한|날짜)(은|는|을)?\\s+(.+?)(까지)?' + V).exec(x))) { d = day(m[3]); if (!d) return false; O.endDate = d; return true; }
            if ((m = /^담당(자)?(은|는|을|를)?\s+([가-힣]{2,4}?)\s*(책임|선임|매니저|팀장|님)*\s*(으?로)?\s*(바꿔|변경|고쳐|해|넣어)?\s*(줘|주세요)?$/.exec(x))) { O.assignee = m[3]; return true; }
            if ((m = /^(업무\s*명|업무\s*이름|이름|제목)(은|는|을)?\s+["'“]?(.+?)["'”]?\s*(으로|로)\s*(바꿔|변경|고쳐|수정|해)?\s*(해)?\s*(줘|주세요)?$/.exec(x))) { O.taskName = m[3]; return true; }
            return false;
        }); return ok ? O : null;
    };
    /** 기다리는 메일 초안을 고쳐 달라는 말인가 */
    var mailFix9 = function (q) { var s = String(q || '').trim(); return s.length < 80 && !/\?|간트|업무\s*(추가|등록)|일정\s*(추가|등록)|알람|보여|알려\s*줘|뭐야|원문|새로\s*써|다른\s*메일|에게\s.*메일|한테\s.*메일|번\s*메일/.test(s) && (/^(전체\s*|본문\s*|메일\s*|초안\s*|이거\s*|다시\s*)*(영어|영문|한글|한국어|일본어|중국어)로\s*(좀\s*)?(바꿔|번역|써|고쳐|만들어|해)/.test(s) || /^(본문\s*|메일\s*|초안\s*|이거\s*)*(좀\s*|조금\s*)?(더\s*)?(짧게|짧은|간단히|간단하게|간결하게|길게|자세히|자세하게|공손하게|정중하게|부드럽게|딱딱하지\s*않게|강하게|줄여)(\s*(써|해|고쳐|바꿔|줘|주세요).{0,6})?$/.test(s) || /\S\s*(도\s*|를\s*|을\s*)?(넣어|추가해|빼|지워|바꿔|고쳐|수정해)\s*(줘|주세요)$/.test(s)); };
    /** 말하지 않은 칸은 앞 초안 그대로. a = 앞, b = 새 → 되돌린 인자 */
    var keepArgs9 = function (q, a, b) {
        var s = String(q || ''), O = Object.assign({}, b), tr = /(영어|영문|한글|한국어|일본어|중국어)로/.test(s), who = /받는|수신|에게|한테|께|보내는\s*(곳|분)/.test(s), cc = /참조|\bcc\b/i.test(s), put = function (k) { if (a[k] === undefined) delete O[k]; else O[k] = a[k]; };
        if (!who) put('to'); if (!cc) { if (a.cc || !who) put('cc'); } if (!/제목/.test(s) && !tr) put('subject'); if (cc && !who && !/본문|내용|글/.test(s)) put('body'); if (/^\s*제목/.test(s) && !/본문|내용/.test(s)) put('body'); return O;
    };
    /** 본문에 채우지 않은 자리 [품번] 같은 것 */
    var blanks9 = function (t) { return (String(t || '').match(/\[[^\]\n]{0,40}\]/g) || []).filter(function (x) { return !/첨부|공지|긴급|협조|내부|외부|RE|FW/i.test(x); }); };
    if (typeof module !== 'undefined' && module.exports) { Object.assign(module.exports, { cancelAsk9: cancelAsk9, addFix9: addFix9, mailFix9: mailFix9, keepArgs9: keepArgs9, blanks9: blanks9 }); return; }
    var off = function () { try { return localStorage.getItem('gantt_draftfix_off') === '1'; } catch (e) { return false; } };
    /** 간트에 담당자 칸이 없는 프로젝트는 담당이 말없이 빠진다 → 내용에 적는다 */
    root._qaWhoCell9 = function (D) { var ci = root.colIdx || (typeof colIdx !== 'undefined' ? colIdx : {}) || {}; if (!D || (ci.assignee !== undefined && ci.assignee !== -1)) return D; var c = String(D.content || '').replace(/^담당: [^\n]*\n?/, ''); D.content = D.assignee ? '담당: ' + D.assignee + (c ? '\n' + c : '') : c; return D; };
    var mailP = function () { var P = root._qaPendingWrite; return P && P.ok && P.tool && P.tool.id === 'gw_mail_send' && P.args && Date.now() - P.at < 18e5 && root._qaPhraseStale9 && (!root._qaPhraseStale9(P.tool.confirmPhrase) || shown9(P)) ? P : null; };
    /** 단추로만 보내는 글(보고 메일)에는 확인 말이 안 적혀 있다 — 바로 앞 답에 그 글이 그대로 보이면 그 초안이다 */
    var shown9 = function (P) { var H = (root._ganttQaHistory || []).filter(function (m) { return m && !m.pending; }).slice(); while (H.length && H[H.length - 1].role === 'user') H.pop(); var m = H[H.length - 1], t = String((m && m.text) || ''); return /^\s*✉️ \*\*[^\n]*보고 메일/.test(t) && t.replace(/\s/g, '').indexOf(String(P.args.body || '').replace(/\s/g, '').slice(0, 60)) >= 0; };
    var say = function (q, t, x) { var H = root._ganttQaHistory = root._ganttQaHistory || []; H.push({ role: 'user', text: q }); H.push(Object.assign({ role: 'ai', text: t, uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), question: q, route: { cls: 'project', local: true } }, x || {})); if (root._renderGanttQaMessages) root._renderGanttQaMessages(); };
    var fixAsk9 = function (q, P) { return '메일 초안 고치기: 지금 발송 확인을 기다리는 메일 초안에서 "' + String(q).trim() + '" 대로만 고쳐 발송 초안(gw_mail_send)을 다시 만들어라. 말로만 보여 주지 말고 반드시 초안을 다시 만든다. 말하지 않은 칸(받는 사람, 참조, 제목, 본문의 나머지)은 글자 그대로 둔다. 다른 언어로 바꾸라는 말이면 제목과 본문을 그 언어로 옮기고 빈칸 [ ] 도 그대로 둔다. 짧게 하라는 말이면 첫 인사 줄, 받는 분 줄, 끝 인사와 서명은 글자 그대로 두고 **가운데 항목의 말을 줄인다**: 메일 제목을 그대로 옮긴 것(">" 나 괄호로 이은 긴 이름)은 무슨 일인지 알 수 있는 짧은 말로 바꾸고, 되풀이된 제품 이름은 한 번만, 항목마다 한 줄 40자 안쪽으로. 날짜·품번·수량·부탁하는 말은 하나도 빼지 않는다. 가운데 글이 3분의 2 아래로 줄어야 한다. 자료를 더 찾지 마라. 지금 초안: ' + JSON.stringify(P.args).replace(/#G\d+[ \t]*/g, '').slice(0, 3500); };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { try { var P = !off() && !/^메일 초안 고치기:/.test(String(q)) && mailFix9(q) && mailP(); if (P) return { agent: 1, q: fixAsk9(q, P) }; } catch (e) { /* 그대로 */ } return o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var hook = function () {
        var s = root.sendGanttQaMessage; if (typeof s !== 'function' || !s._wait9) { setTimeout(hook, 900); return; } if (s._fix9) return;
        var f = async function () {
            var i = document.getElementById('gantt-qa-input'), q = i ? i.value.trim() : ''; if (!q || off()) return s.apply(this, arguments);
            if (root._qaTopic9) root._qaTopic9(q);
            var H = root._ganttQaHistory || [], busy = H.some(function (m) { return m && m.pending; }), A = root._ganttQaPendingAddDraft, P = root._qaPendingWrite, N = [];
            if (!busy && cancelAsk9(q)) {
                if (P) N.push(P.tool && P.tool.id === 'gw_mail_send' ? '메일' : (P.tool && P.tool.title) || '실행'); if (A) N.push('업무 추가'); if (root._ganttQaPendingEditDraft) N.push('업무 수정'); if (root._ganttQaPendingNoticeDraft) N.push('공지'); if (root._ganttQaPendingMailDraft) N.push('메일');
                if (N.length) { root._qaPendingWrite = null; root._ganttQaPendingAddDraft = null; root._ganttQaPendingEditDraft = null; root._ganttQaPendingNoticeDraft = null; root._ganttQaPendingMailDraft = null; root._ganttQaPendingConfirmButtons = null; i.value = ''; say(q, '🧹 **' + N.join(', ') + ' 초안을 지웠습니다.** 보내거나 저장한 것은 없습니다.'); return; }
            }
            if (!busy && A && root._qaDraftShown9 && root._qaDraftShown9('ganttAddDraftId', A.id)) {
                var F = addFix9(q, function (x) { return root._qaDayIso9 ? root._qaDayIso9(x) : ''; });
                if (F) { var D = Object.assign({}, A, F, { id: 'ganttAdd_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) }), nt = ''; if (D.startDate && D.endDate && D.startDate > D.endDate) { if (F.startDate) D.endDate = D.startDate; else D.startDate = D.endDate; nt = '\n\n시작일이 완료일보다 늦어져 같은 날로 맞췄습니다.'; } root._qaWhoCell9(D); root._ganttQaPendingAddDraft = D; i.value = ''; say(q, '✏️ **고쳤습니다.** 아직 넣지 않았습니다.\n\n' + root._aiGanttAddDraftPreviewMd(D) + nt, { ganttAddDraftId: D.id }); return; }
            }
            var ph = P && P.tool && P.tool.id === 'gw_mail_send' && P.tool.confirmPhrase, bl = ph && q === ph && !root._qaPhraseStale9(ph) && !P._bl9 ? blanks9(P.args.body) : [];
            if (bl.length) { P._bl9 = 1; i.value = ''; say(q, '🛑 **아직 보내지 않았습니다.** 본문에 채우지 않은 자리가 있습니다: ' + bl.slice(0, 6).join(', ') + '\n\n채우시려면 "본문에서 [ ] 를 … 로 바꿔줘" 처럼 말씀해 주세요. 이대로 보내시려면 한 번 더 `' + ph + '` 를 입력해 주세요.\n\n' + root._qaWriteDraftText(P)); return; }
            var K = !busy && mailP() && (mailFix9(q) || /^(받는|수신|참조|cc|제목|본문|내용|인사말|날짜|기한)/i.test(q)) ? P : null, a0 = K ? Object.assign({}, K.args) : null, n = H.length, r = null; if (K && mailFix9(q)) root._qaMailEdit9 = Date.now();   // 지금 말은 발송을 기다리는 메일을 고치는 말이다 — 업무 카드(js/146)는 이 표시가 있으면 받지 않는다
            try { r = await s.apply(this, arguments); } finally { root._qaMailEdit9 = 0; }
            if (root._qaTwinNote9 && root._qaTwinAsk9) { try { await Promise.race([root._qaTwinNote9(n), new Promise(function (z) { setTimeout(z, 2500); })]); } catch (e) { /* 알림만 못 함 */ } }
            try {
                var B = root._qaPendingWrite; if (K && B && B !== K && B.ok && B.tool && B.tool.id === 'gw_mail_send') { var t0 = root._qaWriteDraftText(B), k = keepArgs9(q, a0, B.args); if (JSON.stringify(k) !== JSON.stringify(B.args)) { B.args = k; var t1 = root._qaWriteDraftText(B); (root._ganttQaHistory || []).slice(n).forEach(function (m) { if (m && typeof m.text === 'string' && m.text.indexOf(t0) >= 0) m.text = m.text.split(t0).join(t1); }); if (root._renderGanttQaMessages) root._renderGanttQaMessages(); } }
            } catch (e) { /* 초안은 그대로 */ } return r;
        }; Object.keys(s).forEach(function (k) { f[k] = s[k]; }); f._fix9 = true; root.sendGanttQaMessage = f;
    }; setTimeout(hook, 1800);
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔗 회의에서 이어 묻는 말 — "막힌 건 없고?" 와 "보고할 한 줄로" 가 이야기하던 제품을 잃고 전체 프로젝트로 답했다(2026-12-30 실측). 앞에서 말한 제품으로 받는다. */
(function (root) {
    'use strict';
    /** 제품 이야기에만 쓰는 말(데이터) */
    var root9 = root; root.QA_CARRY_WORDS = root.QA_CARRY_WORDS || /^(혹시|그럼|그러면|근데|그래서|다음|이번|지난|이번에|처음)?\s*(에\s*)?(샘플|시료|불량|양품|발주|수량|재고|출하|출고|선적|생산|양산|조립|패널|판넬|터치|보드|컨버터|도면|금형|라벨|포장|하네스|커넥터|인증|시험|신뢰성|고객|재료비|단가|원가|이슈|납기|담당(자)?(은|는|이|가)?\s*누구|몇\s*(대|개|장))/;
    /** 이름 없이 "진행 상황 물어보는 메일 써줘" */
    var askMail9 = function (s) { return s.length <= 45 && /^(그럼\s*|그러면\s*)?(진행\s*상황|진행|현황|일정|언제|어디까지|어떻게)[^#]{0,14}(묻는|물어보는|물어볼|확인하는|문의하는|확인)\s*메일\s*(을\s*)?(하나\s*|좀\s*)?(써|작성)/.test(s) && !/전체|모든|다른|님|에게|한테|\d{6}/.test(s); };
    /** 말 → 'stuck' | 'line' | … | 'scope' | '' */
    var carry9 = function (q) {
        var s = String(q || '').trim(); if (askMail9(s)) return 'mail';   /* 이야기하던 제품을 묻는 메일인데 남의 제품 건으로 갔다(2026-12-31) */
        if (!s || s.length > 34 || /전체|모든|다른|팀에|우리\s*팀|프로젝트들|#G|메일/.test(s)) return '';
        if (/^(혹시|그럼|그러면|근데|거기|그거)?\s*(지금\s*)?(막힌|걸린|문제\s*되는)\s*(거|것|건|일|데|부분)?\s*(은|는|이|도)?\s*(없|있|뭐)/.test(s)) return 'stuck';
        if (/(한\s*줄|한\s*문장|두\s*줄)(로|만|으로)?/.test(s) && /보고|팀장|정리|요약/.test(s)) return 'line';
        if (/^(그럼|그러면|그래서)?\s*(지금|처음|그때|원래|초기|전)\s*(이랑|랑|하고|과|와|보다|에\s*비해|계획(이랑|하고|과))\s*(지금\S*\s*)?(뭐가|무엇이|어디가|어떻게)?\s*(달라|바뀌|바뀐|변했|다른)/.test(s)) return 'diff';
        if (/회의록\s*(양식|형식|서식|모양|틀)?\s*(으로|로|에\s*맞춰)/.test(s)) return 'min';
        if (/^(그럼|그러면)?\s*고객\S{0,2}\s*(요청|요구)\s*(사항)?\S?\s*(목록|리스트|정리|표|뽑|만들|뭐)/.test(s)) return 'req';
        if (/^(그럼|그러면)?\s*(다음\s*(주\s*)?)?(회의|미팅)\s*안건/.test(s)) return 'agenda';
        if (/^(그럼|그러면)?\s*(진행\s*상황|현황)\S?\s*(만\s*)?(표|정리|한눈)/.test(s)) return 'stat';
        if (/^(그럼|그러면)?\s*일정\s*만?\s*(표|정리|따로|뽑|보여)/.test(s)) return 'sched';
        // 낱말마다 더하지 않고 한 규칙으로: 제품 이야기에만 쓰는 말로 된 짧은 물음은 앞 제품 것이다
        if (s.length <= 26 && !/^(그거|이거|그건|이건|그\s|이\s|위|앞|첫|두\s|세\s|\d+\s*번)|#G|\d{6}|써\s*(줘|주)|회의|알람|등록|예약|추가|연차|출장|누가\s*없|환율|게시판|공지|결재/.test(s) && root9.QA_CARRY_WORDS.test(s) && /(몇|얼마|언제|어디|뭐|누구|어|아|야|지|니|나|냐|까|요|돼|대|써|해|나가|나와|들어와|은|는)\s*[?？]*$/.test(s)) return /양품/.test(s) ? 'good' : 'scope';
        return '';
    };
    /** 이 말이 앞 제품 이야기를 끊는가 — 'all'(전체·내 할 일) | {who} | '' (이어 가는 말) */
    var topic9 = function (q) {
        var s = String(q || '').trim(), m; if (!s || carry9(s)) return '';
        if (/전체|모든|다른\s*(프로젝트|제품)|내\s*(프로젝트|업무|일정)|내가\s*(할|맡은)|할\s*일|뭐부터|밤새|간밤|보관함|편지함|연차|휴가|근태|이번\s*주\s*(일정|계획)|퇴근|출근|결재함/.test(s)) return 'all';
        if ((m = /^([가-힣]{2,4}?)\s*(책임|선임|매니저|수석|팀장|이사|대리|과장|차장|부장|연구원)\S{0,3}\s/.exec(s + ' ')) && !/그거|이거|그건|에게|한테|메일\s*써/.test(s) && /요즘|뭐\s*(해|하)|하는\s*일|업무|맡|바빠|상황/.test(s)) return { who: m[1] }; return '';
    };
    /** 이름 앞뒤에 붙은 영문·숫자까지 — 앞의 숫자가 빠지고 뒤의 영문만 남으면 규격 이름으로 읽히는 제품이 있다. q = 물음, p = 찾은 이름 */
    var whole9 = function (q, p) {
        var T = String(q || '').replace(/(\d)\s*인치/g, '$1').replace(/["'”]/g, ' ').split(/\s+/).filter(Boolean), P = String(p || '').toLowerCase().split(/\s+/).filter(Boolean), b = function (x) { return x.replace(/[가-힣]+$/, '').toLowerCase(); }; if (!P.length) return '';
        var i = -1; for (var k = 0; k < T.length && i < 0; k++) if (b(T[k]) === P[0]) i = k; if (i < 0) return p; var ok = function (x) { return /^[A-Za-z0-9.()+-]+$/.test(x || '') && !/^(JIRA|BOM|SAP|PM|MP|PP|PO|FW|HW|ECO|UL|CE|CB)$/i.test(x); }, a = i, z = i;
        while (a > 0 && ok(T[a - 1])) a--; while (z + 1 < T.length && ok(b(T[z])) && T[z] === T[z].replace(/[가-힣]+$/, '') && ok(T[z + 1].replace(/[가-힣]+$/, ''))) z++;
        return T.slice(a, z + 1).map(function (x) { return x.replace(/[가-힣]+$/, ''); }).join(' ') || p;
    };
    /** 같은 이름이 든 다른 프로젝트 — p = 말한 이름, F = 프로젝트 파일 이름들. 고객 이름만 말했거나 하나뿐이거나 너무 많으면 [] */
    var twin9 = function (p, F) {
        var T = String(p || '').toLowerCase().split(/\s+/).filter(function (x) { return x.length > 1; }); if (!T.length) return []; var cust = {}; (F || []).forEach(function (f) { cust[String(f).toLowerCase().split(/[_\s]/)[0]] = 1; }); if (T.every(function (x) { return cust[x]; })) return [];
        var L = (F || []).filter(function (f) { var z = ' ' + String(f).toLowerCase().replace(/\.json$/, '').replace(/[_\-(),+>[\]'"]/g, ' ') + ' '; return T.every(function (x) { return /^\d/.test(x) ? new RegExp('(^|[^\\d.])0?' + x.replace(/\.0$/, '').replace('.', '\\.') + '(\\.0)?(?![\\d])').test(z) : z.indexOf(x) >= 0; }); }); var fl = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9가-힣]+/g, ' ').trim(); }, ex = L.filter(function (f) { return T.length > 1 && (' ' + fl(f) + ' ').indexOf(' ' + fl(p) + ' ') >= 0; }); if (ex.length === 1) return []; /* 말한 이름을 그대로 가진 것이 하나면 그것이다 */ return L.length > 1 && L.length <= 8 ? L : [];
    };
    /** L 가운데 답 z 에 안 나온 것 — 파일 이름 그대로가 아니라 그 프로젝트만의 낱말로 본다. 가를 낱말이 없으면 이름 전체로. 애매하면 나온 것으로 친다 */
    var COMMON = /^(button|main|upper|lower|monitor)$/;   // 일반 영어 낱말. 여러 프로젝트에 두루 붙는 말은 전체 목록 ALL 에서 센다
    var unseen9 = function (L, z, ALL) {
        var tk = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9가-힣.]+/g, ' ').split(' ').filter(Boolean); }, flat = function (x) { return String(x).toLowerCase().replace(/[^a-z0-9가-힣]+/g, ''); }, A = {}, Z = flat(z), T = (L || []).map(tk), cnt = {}; (ALL || []).forEach(function (f) { tk(f).filter(function (x, i, a) { return a.indexOf(x) === i; }).forEach(function (x) { cnt[x] = (cnt[x] || 0) + 1; }); }); tk(z).forEach(function (x) { A[x.replace(/\.+$/, '')] = 1; });
        return (L || []).filter(function (f, i) {
            if (Z.indexOf(flat(f)) >= 0) return false; var own = T[i].filter(function (x) { return x.length > 2 && /[a-z가-힣]/.test(x) && !COMMON.test(x) && !(cnt[x] > 1) && T.every(function (o, j) { return j === i || o.indexOf(x) < 0; }); });
            return own.length ? !own.some(function (x) { return A[x]; }) : Z.indexOf(flat(f.replace(/_0?\d+(\.\d+)?$/, ''))) < 0;
        });
    };
    /** 글자 한둘과 숫자로 된 짧은 제품 이름(예: P32) — 파일 이름에 그 낱말이 있을 때만 그 이름. F = 파일 이름들 */
    var codeName9 = function (q, F) {
        var K = {}; (F || []).forEach(function (f) { String(f).toUpperCase().replace(/\.JSON$/, '').split(/[_\s()\[\]>,+'"]+/).forEach(function (t) { K[t] = 1; }); });
        var L = String(q || '').match(/(?:^|[^A-Za-z0-9\-])([A-Za-z]{1,3}\d{1,3}[A-Za-z]?)(?![A-Za-z0-9\-])/g) || []; for (var i = 0; i < L.length; i++) { var c = L[i].replace(/^[^A-Za-z0-9]/, '').toUpperCase(); if (K[c]) return c; if (/\d[A-Z]$/.test(c) && K[c.slice(0, -1)]) return c.slice(0, -1); /* 끝 글자 하나는 붙여 부르기도 한다 */ } return '';
    };
    /** 대화를 지웠거나 처음 묻는 말인가 — 지운 뒤에도 20분 동안 앞 제품으로 답했다(2026-12-31 실측). H = 지금까지의 말풍선 */
    var fresh9 = function (H, q) { var s = String(q || '').trim(); return !(H || []).some(function (m) { return m && m.role === 'user' && String(m.text || '').trim() !== s; }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.fresh9 = fresh9; module.exports.codeName9 = codeName9; module.exports.unseen9 = unseen9; module.exports.twin9 = twin9; module.exports.whole9 = whole9; module.exports.carry9 = carry9; module.exports.topic9 = topic9; return; }
    // 앞에서 말한 제품은 짧은 말 몇 마디 뒤에도 남는다(전체나 내 할 일을 물으면 잊는다)
    var withQ = function (y, n) { return !y ? { q: n } : y.q ? y : Object.assign({}, y, { q: n }); };   // 고친 물음을 안 실으면 원래 말로 다시 물어 제품을 잃는다
    var P9 = null, CUT = 0, W9 = null, named = function (q) { return !!(root._qaIsProjWord && root._qaIsProjWord(q)); };
    /** 사람이 말할 때마다 한 번 — 다른 이야기를 하면 앞 제품을 잊는다(그 답이 다른 길로 가도 여기는 지난다) */
    root._qaTopic9 = function (q) { root._qaCarryP9 = null; try { if (fresh9(root._ganttQaHistory, q)) { P9 = null; W9 = null; CUT = 0; if (root._qaCtxClear9) root._qaCtxClear9(); } if (String(q).length > 160) return; q = root._qaNorm ? root._qaNorm(String(q)) : q; root._qaTwinAsk9 = null; if (!named(q) && /^(그럼\s*)?(토퍼|탑퍼|topper)(?![가-힣]*\s*(메일|초안))/i.test(String(q).trim()) && !topic9(q)) { P9 = { p: '토퍼', at: Date.now() }; CUT = 0; W9 = null; return; } var DX = (root._projectIndexCache || {}).data, FX = (Array.isArray(DX) ? DX : (DX && DX.projects) || []).map(function (e) { return e && e.file_name; }), qa9 = root._qaAlias9 ? root._qaAlias9(q) : q, cn9 = codeName9(q, FX.concat([].concat.apply([], (Array.isArray(DX) ? DX : (DX && DX.projects) || []).map(function (e) { return ((e && e.keywords) || []).filter(function (k) { return /^[A-Za-z]{1,3}\d{1,3}[A-Za-z]?$/.test(String(k)); }); })))) || (qa9 !== q && root._qaProjStr9 ? root._qaProjStr9(qa9) : ''); if (cn9 && !/전체|모든|비교/.test(q) && !(root._qaProjStr9 && root._qaProjStr9(q))) { CUT = 0; W9 = null; P9 = { p: cn9, at: Date.now() }; return; } if (named(q)) { CUT = 0; W9 = null; var np = root._qaProjStr9 ? root._qaProjStr9(String(q).replace(/(\d)\s*인치/g, '$1')) : ''; if (np) P9 = { p: whole9(root._qaNorm ? root._qaNorm(String(q)) : q, np), at: Date.now() }; if (np && !/전체|모든|비교/.test(q)) { root._qaTwinAsk9 = P9.p; if (root._listProjectFiles) root._twLoad9().catch(function () { /* 뒤에 다시 */ }); } return; } var t = topic9(q); if (t) { P9 = null; CUT = 1; W9 = t.who ? { n: t.who, at: Date.now() } : null; } } catch (e) { /* 기억만 못 함 */ } };
    /** 같은 이름의 프로젝트가 여럿인데 답이 그중 몇만 다뤘으면 끝에 한 줄로 알린다 */
    root._twLoad9 = function () { var c = root._twF9; if (!c || Date.now() - c.at > 9e5) { c = root._twF9 = { at: Date.now(), L: root._listProjectFiles().then(function (fl) { return (fl || []).map(function (f) { return String(f.name || '').replace(/\.json$/i, ''); }); }) }; c.L.catch(function () { root._twF9 = null; }); } return c.L; };
    root._qaTwinNote9 = async function (n) {
        var p = root._qaTwinAsk9; root._qaTwinAsk9 = null; if (!p || root._qaPendingWrite || root._ganttQaPendingAddDraft || !root._listProjectFiles) return; var tw = await root._twLoad9();
        var L = twin9(p, tw), A = (root._ganttQaHistory || []).slice(n).filter(function (m) { return m && m.role === 'ai' && !m.rawHtml && !m.viz && !m.pending && typeof m.text === 'string'; }), g = A[A.length - 1]; if (L.length < 2 || !g || /📎 \*\*같은 이름/.test(g.text)) return;
        var z = A.map(function (m) { return m.text; }).join('\n'), miss = unseen9(L, z, tw); if (miss.length === L.length) return; /* 하나도 안 나왔으면 답이 품번이나 다른 이름으로 적은 것이다 */ if (!miss.length) return; g.text += '\n\n📎 **같은 이름이 든 프로젝트가 ' + L.length + '개입니다.** 위 답에 안 나온 것: ' + miss.slice(0, 6).join(', ') + '. 다른 것을 물으신 것이면 이름을 붙여 다시 물어 주세요.'; if (root._renderGanttQaMessages) root._renderGanttQaMessages();
    };
    var ctx = function (q) { if (named(q)) return ''; if (P9 && Date.now() - P9.at < 12e5) return P9.p; return CUT ? '' : (root._qaCtxNow9 ? root._qaCtxNow9() : ''); }, o = root._qaFollowupResolve; if (typeof o !== 'function') return;
    var w = function (q) {
        var k = carry9(q), sn9 = String(q || '').trim(), nm9 = /메일\s*(을\s*)?(하나\s*|좀\s*)?(써|작성)/.test(sn9) ? (root._qaProjStr9 ? root._qaProjStr9(sn9) : '') || (function () { var D = (root._projectIndexCache || {}).data; return codeName9(sn9, (Array.isArray(D) ? D : (D && D.projects) || []).map(function (e) { return e && e.file_name; })); })() : ''; if (nm9 && !k) { var cut9 = sn9.replace(/^\S+(\s+\d+(\.\d+)?)?\s+/, ''); if (cut9 !== sn9 && askMail9(cut9)) { P9 = { p: nm9, at: Date.now() }; q = cut9; k = 'mail'; } } if (k === 'stuck' && W9 && Date.now() - W9.at < 12e5 && !named(q)) { var nw = W9.n + ' 막힌 일', xw = o.call(this, nw); return xw && xw.then ? xw.then(function (y) { return withQ(y, nw); }) : withQ(xw, nw); }
        var sq = String(q || '').trim(), z9 = null; if (!k && sq.length < 50 && named(sq) && /일정\s*만?\s*(좀\s*)?(표로|표\s*로|따로|뽑아|정리)/.test(sq) && !/회의|생산|시험|메일/.test(sq)) { z9 = sq.replace(/(\d{1,2}(?:\.\d)?)\s*인치/, '$1').replace(/\s*일정\s*만?\s*.*$/, ' 일정 알려줘'); return withQ(o.call(this, z9), z9); }
        if (k === 'min' && (ctx(q) || named(q))) return { agent: 1, q: '바로 앞에서 이야기한 ' + (ctx(q) ? '**' + ctx(q) + '** ' : '') + '내용을 회의록 양식으로 옮긴다(사용자의 말: "' + sq + '"). 새 회의록을 찾는 말이 아니다. 다른 프로젝트는 넣지 마라. 순서: 제목, 일시, 참석, 안건, 논의 내용, 정한 것, 할 일(표: 할 일 / 담당 / 기한). 앞 답에 없는 일시·참석·담당·기한은 지어내지 말고 [ ] 로 비운다. 앞 답에 있는 날짜는 그대로 쓴다. 논의한 적 없는 것을 정했다고 쓰지 마라.' };
        var p = k && ctx(q); if (!p && k === 'mail') return o.apply(this, arguments); if (!p) { var r0 = o.apply(this, arguments); if (r0 && r0.direct === '_qaTaskWhen' && /왜\s|누가\s*(정|결정)|(정했|결정했|정한|결정한)/.test(sq)) return { agent: 1, q: sq + ' — 무엇을 왜 그렇게 정했는지 묻는 말이다. 메일과 간트에서 그 결정이 적힌 글을 찾아 언제, 누가, 까닭을 적는다. 제안이나 검토를 정한 것처럼 쓰지 말고, 까닭이 글에 없으면 없다고 한다.' }; return r0; }
        root._qaCarryP9 = { p: p, at: Date.now() };   // 코드 답이 못 찾아 AI 로 넘어갈 때도 이 제품을 두고 묻는 말임을 알린다(js/142)
        if (k === 'mail') { P9 = { p: p, at: Date.now() }; return { agent: 1, q: '바로 앞에서 이야기한 **' + p + '** 의 일을 묻는 메일 초안을 gw_mail_send 로 만든다(사용자의 말: "' + sq + '"). 다른 제품의 일은 한 글자도 넣지 마라. 먼저 앞 답에서 아직 답이 안 왔거나 날짜가 안 정해진 일 하나를 고르고, 이 제품의 메일에서 그 일을 마지막으로 다룬 분과 그 뒤에 온 답을 찾는다. 받는 분은 그 일의 답을 줄 우리 회사 분이고, 앞 답이나 메일에 나온 분만 쓴다. 이미 답이 왔으면 초안을 만들지 말고 그 답과 날짜를 적는다. 묻는 것은 두 가지까지, 지난 글의 날짜와 함께 적고, 모르는 날짜를 지어내지 마라. 답의 첫 줄에 누구에게 무엇을 묻는 메일인지 한 줄로 적는다.' }; }
        if (k === 'diff') { P9 = { p: p, at: Date.now() }; return { agent: 1, q: '바로 앞에서 이야기한 **' + p + '** 하나만 두고 처음 정한 것과 지금이 무엇이 다른지 답한다(사용자의 말: "' + sq + '"). 다른 프로젝트는 넣지 마라. 앞 답에 나온 처음 계획과 결정에서 시작하고, 모자란 것만 이 프로젝트의 메일과 간트에서 찾는다. 첫 줄에 가장 크게 바뀐 것 하나를 굵게, 그 아래 표(항목 / 처음(날짜) / 지금(날짜) / 왜 바뀌었나). 양쪽 값이 원문에 있는 것만 싣고, 이유가 원문에 없으면 "적혀 있지 않음" 이라고 쓴다. 처음 값을 모르면 짐작하지 말고 가장 이른 기록과 그 날짜를 적는다.' }; }
        if (k === 'good') return { agent: 1, q: '바로 앞에서 이야기한 **' + p + '** 하나만 두고 답한다(사용자의 말: "' + sq + '"). 양품 수가 원문에 적혀 있으면 그 수와 날짜를 답한다. 적혀 있지 않으면 같은 차수의 만든 수와 불량 수가 **둘 다 원문에 있을 때만** 빼서 셈을 보인다. 하나라도 없으면 "양품 수는 적혀 있지 않습니다" 라고 하고 아는 것(만든 수나 예정 수)만 날짜와 함께 적는다. 다른 제품·다른 차수의 수를 섞지 말고, 만들 예정인 수를 만든 수로 쓰지 마라.' };
        if (/^(req|agenda|stat|sched|scope)$/.test(k)) { P9 = { p: p, at: Date.now() }; if (k === 'scope') root._qaTwinAsk9 = p; var n2 = k === 'sched' ? p + ' 일정 알려줘' : p + ' ' + sq.replace(/^(그럼|그러면)\s*/, ''), x2 = o.call(this, n2); return x2 && x2.then ? x2.then(function (y) { return withQ(y, n2); }) : withQ(x2, n2); }
        if (k === 'stuck') { var n = p + ' 막힌 일 뭐야', x = o.call(this, n); return x && x.then ? x.then(function (y) { return withQ(y, n); }) : withQ(x, n); }
        return { agent: 1, q: '바로 앞에서 이야기한 **' + p + '** 하나만 두고, 앞 답들에 나온 사실로 팀장님께 말로 보고할 글을 쓴다(사용자의 말: "' + String(q).trim() + '"). 다른 프로젝트는 한 글자도 넣지 마라. ' + (/두\s*줄/.test(q) ? '두 문장' : '한 문장(길어도 두 문장)') + '으로, 지금 상태 → 다음 날짜 → 걸리는 것 순서로 적고 굵게 쓴다. 그 아래에는 근거 날짜와 메일을 한 줄만 붙인다. 앞 답에서 확인하지 못했다고 한 것은 확인된 것처럼 쓰지 마라. 앞 답에 사실이 모자랄 때만 이 프로젝트를 찾아라.' };
    }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return carry9(q) && ctx(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 📎 "○○ 조립 설명서 받았어" · "최신 도면 어디 있어" · "지난주 받은 STEP"(2026-12-31) — 큰 첨부는 메일 글에 파일 이름과 받는 기한이 적혀 온다.
 *  그 이름으로 바로 찾고 가장 늦은 것과 기한을 먼저 말한다. 이름이 안 맞으면 원래 답 그대로. 낱말은 데이터 */
(function (root) {
    root.QA_FILE_WORDS9 = root.QA_FILE_WORDS9 || [
        ['조립 설명서', /(조립|설치)\s*(설명서|매뉴얼|가이드)|설명서/, /설명서|manual|instruction/i], ['포장 자료', /포장|패킹|packing/i, /packing|포장/i], ['STEP', /\bstep\b|\bstp\b|스텝|3\s*d\s*파일/i, /\.(stp|step|x_t|x_b|igs)$/i],
        ['명세서·규격서', /명세서|규격서|사양서/, /명세서|규격서|사양서|spec/i], ['성적서', /성적서|시험\s*(결과서|리포트)/, /성적서|report/i, 1], ['승인원', /승인원/, /승인원|approval/i], ['작업시방서', /시방서|\bSOP\b/i, /시방서|\bSOP\b/i], ['거버', /거버|gerber/i, /gerber|gbr|거버|_po_/i], ['도면', /도면|레이아웃|layout|drawing/i, /layout|도면|drawing|\.(stp|step|x_t|x_b|igs|dwg|dxf)$/i]];
    /** 파일을 찾는 말 → {k: 종류, T: 함께 적은 이름들, w: 때, s: 말} | null */
    var fileAsk9 = function (q) {
        var s = String(q || '').trim(); if (!s || s.length > 45 || /#G|써\s*(줘|주)|초안|올려|등록|작성|만들|양식|몇\s*(개|장|통)|왜|누가|누구|확인할|바뀐|바뀌|바꾼|변경|비교|달라|차이|요청|부탁|보내\s*(야|줘|주)|언제까지|승인\s*(났|됐|받)|검토|기한/.test(s)) return null;
        if (!/어디|찾아|받았|받은|있어|있나|있지|왔어|온\s*거|최신|최근|마지막|열어/.test(s)) return null; var K = root.QA_FILE_WORDS9.filter(function (x) { return x[1].test(s); })[0]; if (!K) return null;
        var z = s.replace(K[1], ' ').replace(/최신\s*본?|draft|드래프트|파일|자료|버전|시험|메일|어디|찾아|있어|받았|받은/gi, ' '), T = (z.match(/[A-Za-z0-9][A-Za-z0-9.\-]*/g) || []).filter(function (x) { return x.length > 1 && !/^\d{1,2}(\/\d+)?$/.test(x); });
        return { k: K[0], re: K[2], qre: K[1], sj: !!K[3], T: T, w: (/오늘|어제|그제|이번\s*주|지난\s*주|저번\s*주|이번\s*달|지난\s*달/.exec(s) || [''])[0].replace(/\s/g, ''), s: s };
    };
    /** 이름 한 낱말이 글에 있는가 — 'A12' 처럼 줄인 이름은 'Apple 12' 도 */
    var has9 = function (w, x) { x = String(x); if (x.toLowerCase().indexOf(w.toLowerCase()) >= 0) return true; var u = /^(\d{2,3})([A-Za-z])$/.exec(w); if (u) return new RegExp('(^|\\D)' + u[1] + '[\\s_"\'-]*' + u[2] + '(?![A-Za-z])', 'i').test(x); var m = /^([A-Za-z])(\d{2,3})$/.exec(w); return !!m && new RegExp('\\b' + m[1] + '[a-z]{2,}[\\s_-]*' + m[2] + '(?!\\d)', 'i').test(x); };
    var span9 = function (w, now) { var d = new Date(now), t0 = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), D = 864e5, mo = t0 - (d.getDay() + 6) % 7 * D; return w === '오늘' ? [t0, now] : w === '어제' ? [t0 - D, t0] : w === '그제' ? [t0 - 2 * D, t0 - D] : w === '이번주' ? [mo, now] : /지난주|저번주/.test(w) ? [mo - 7 * D, mo] : w === '이번달' ? [+new Date(d.getFullYear(), d.getMonth(), 1), now] : w === '지난달' ? [+new Date(d.getFullYear(), d.getMonth() - 1, 1), +new Date(d.getFullYear(), d.getMonth(), 1)] : [now - 75 * D, now]; };
    /** 큰 첨부 목록에서 맞는 것만 메일마다 묶어 새것부터 */
    var filePick9 = function (A, L, now) {
        var P = span9(A.w, now), G = {}; (L || []).forEach(function (o) { if (!o.n || o.t < P[0] || o.t >= P[1] + 1) return; var nm = o.n + ' ' + (o.sj || ''); if (!(A.re.test(o.n) || A.sj && A.re.test(o.sj || '')) || !A.T.every(function (w) { return has9(w, nm); })) return; var k = o.t + '|' + o.f, g = G[k] = G[k] || { t: o.t, f: o.f, sj: o.sj, end: o.end, est: o.est, n: [] }; if (g.n.indexOf(o.n) < 0) g.n.push(o.n); });
        return Object.keys(G).map(function (k) { return G[k]; }).sort(function (a, b) { return b.t - a.t; });
    };
    /** 바로 붙은 작은 파일은 편지함 목록에 이름이 안 온다 — 그 종류를 보냈다고 적은, 더 늦은 글을 모은다. t0 = 큰 첨부 가운데 가장 늦은 때 */
    var fileLater9 = function (A, B, t0, now) {
        var P = span9(A.w, now), S = {}; return (B || []).filter(function (y) { var x = String(y.sj || '') + ' ' + String(y.c || ''); if (y.t <= t0 || y.t < P[0] || y.t >= P[1] + 1 || /대용량\s*첨부/.test(y.c || '')) return false; if (!A.qre.test(x) && !A.re.test(String(y.sj || '')) || !/첨부|송부|보내\s*드|전달\s*드|공유\s*드|attach|enclosed/i.test(x) || !A.T.every(function (w) { return has9(w, x); })) return false; var k = y.t + '|' + y.sj; return S[k] ? false : (S[k] = 1); }).sort(function (a, b) { return b.t - a.t; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.fileLater9 = fileLater9; module.exports.fileAsk9 = fileAsk9; module.exports.filePick9 = filePick9; return; }
    var J9 = null, md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, wh = function (f) { return (/([가-힣]{2,4})/.exec(String(f)) || [])[1] || String(f).replace(/<.*$/, '').replace(/"/g, '').trim() || String(f); };
    root._qaFile9 = async function (q) {
        var J = J9; J9 = null; root._qaTwinAsk9 = null; var old = async function () { return J && J.old && typeof root[J.old.direct] === 'function' ? await root[J.old.direct](J.old.q || q) : null; }; if (!J) return null;
        // 부품 사양서는 메일이 아니라 NAS 부품 폴더에 있다 — 부품 이름을 적었으면 그 이름으로, 제품과 '패널' 처럼 적었으면 그 제품의 부품으로
        if (J.A.k === '명세서·규격서') { var pn9 = J.A.T.filter(function (x) { return x.length > 6 && /[A-Za-z]/.test(x) && /\d{2}/.test(x); })[0], sp9 = ''; try { if (pn9 && root._qaRunTool) { var rt = await root._qaRunTool('qa_part_spec_files', { q: q, names: pn9 }); sp9 = rt && rt.ok && rt.data && rt.data.count ? rt.data.summary : ''; } else if (/패널|판넬|터치|컨버터|보드|커넥터|유리|글라스|하네스/.test(J.A.s) && root._qaPartSpecAns) sp9 = await root._qaPartSpecAns(q); } catch (e) { sp9 = ''; } if (sp9 && /`[^`]+`/.test(sp9)) return '🔖 ' + sp9; }
        var M = []; try { M = filePick9(J.A, await root._qaDlList9(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 75).getTime()), Date.now()); } catch (e) { M = []; } if (!M.length) return old();
        var now = Date.now(), dl = function (g) { var e = md(g.end) + (g.est ? '쯤' : ''); return g.end + 864e5 > now ? '받는 기한 **' + e + '까지**' : '받는 기한 지남(' + e + ')'; }, row = function (g) { return '- **' + md(g.t) + ' ' + wh(g.f) + '** · ' + dl(g) + '\n' + g.n.slice(0, 5).map(function (n) { return '  - ' + n.replace(/^\d+(\.\d+)?\s*[KMG]B\s+/, ''); }).join('\n') + (g.n.length > 5 ? '\n  - 외 ' + (g.n.length - 5) + '개' : '') + '\n  - 메일 제목: ' + String(g.sj || '').replace(/\s+/g, ' ').slice(0, 70); }, dead = M[0].end + 864e5 <= now, more = '', LT = []; try { LT = fileLater9(J.A, await root._qaBoxLater9(M[0].t), M[0].t, now); } catch (e) { LT = []; }
        var ltx = LT.length ? '\n\n**그보다 늦게 온 글 ' + LT.length + '통** — 작은 파일은 이름이 목록에 안 보여, 이 가운데 더 새것이 있을 수 있습니다\n' + LT.slice(0, 5).map(function (y) { return '- ' + md(y.t) + ' ' + wh(y.f) + ' — ' + String(y.sj || '').replace(/\s+/g, ' ').slice(0, 70); }).join('\n') + (LT.length > 5 ? '\n- 외 ' + (LT.length - 5) + '통' : '') : '';
        if (J.old && /^_qa(MailFiles|PartSpecAns)$/.test(J.old.direct)) { try { more = String(await Promise.race([old(), new Promise(function (z) { setTimeout(function () { z(''); }, 9000); })]) || ''); if (/못 정했습니다/.test(more)) more = ''; } catch (e) { more = ''; } }
        return '🔖 📎 **' + J.A.k + ' — ' + (LT.length ? '큰 첨부 가운데 가장 늦은 것은 ' : M.length > 1 ? '가장 늦게 온 것은 ' : '') + md(M[0].t) + ' ' + wh(M[0].f) + ' 님이 보낸 ' + M[0].n[0] + (M[0].n.length > 1 ? ' 외 ' + (M[0].n.length - 1) + '개' : '') + '입니다**\n\n' + row(M[0]) + (root._qaBoxTail9 ? root._qaBoxTail9(M[0].sj, M[0].t) : '') + (dead ? '\n\n안 받아 두셨으면 보낸 분께 다시 부탁하셔야 합니다.' : '') + ltx + (M.length > 1 ? '\n\n**그 앞에 온 것**\n' + M.slice(1, 5).map(row).join('\n') + (M.length > 5 ? '\n- 외 ' + (M.length - 5) + '통' : '') : '') + '\n\n메일에 링크로 온 큰 첨부만 이름으로 찾은 것입니다. 메일에 바로 붙은 작은 파일은 ' + (more ? '아래에서 보세요.\n\n---\n' + more : '여기 안 나올 수 있습니다. 내려받아 두셨는지는 앱이 알 수 없습니다.');
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { var r = o.apply(this, arguments), n = q, A = null; try { n = root._qaNorm ? root._qaNorm(String(q)) : q; A = fileAsk9(r && !r.then && r.q || n); } catch (e) { A = null; } if (!A || !root._qaDlList9 || r && (r.then || r.agent)) return r; J9 = { A: A, old: r && r.direct ? r : null }; return { direct: '_qaFile9', q: r && r.q || n }; };
    Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return fileAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🏢 "영업에 메일 써줘"(2026-12-31) — 부서로 말한 받는 분을 AI 가 메일에서 골라 사외 업체 주소를 냈다. 사내 사정이 든 글이라 밖으로 나가면 안 된다.
 *  주소록의 그 부서 사람 가운데 최근 메일을 많이 주고받은 분을 앱이 정해 준다. 부서 낱말은 데이터.
 *  🙅 "적어 두겠습니다" — 도구를 부르지 않은 답이 한 일처럼 말하면 실제로 바뀐 것이 없다고 붙인다 */
(function (root) {
    root.QA_DEPT_WORDS9 = root.QA_DEPT_WORDS9 || [['영업', /영업/], ['구매', /구매/], ['품질', /품질|보증/], ['생산', /생산/], ['출하', /출하|수입수출/], ['물류', /출하|수입수출/], ['자재', /자재/], ['시제품', /시제품/], ['기술', /기술/], ['재경', /재경|재무/], ['총무', /총무/]];
    /** '○○(팀)에 … 메일 써줘' 의 부서 낱말, 아니면 null */
    var deptWord9 = function (q) {
        var s = String(q || '').split(' — ')[0]; if (!/메일|글|초안/.test(s) || !/써|작성|보내|초안/.test(s) || /고객|협력사|업체|공급사|벤더/.test(s)) return null; var m = /(?:^|\s|우리\s*)(영업|구매|품질|생산|출하|물류|자재|시제품|기술|재경|총무)\s*\d?\s*(?:팀|부서|부|쪽|담당자?)?\s*(?:분)?\s*(?:에게|에|한테|께)\s/.exec(s); if (!m) return null;
        return root.QA_DEPT_WORDS9.filter(function (x) { return x[0] === m[1]; })[0] || null;
    };
    /** 그 부서 사람을 메일 수로 — T = 물은 제품 낱말들 */
    var deptRank9 = function (B, L, re, T) {
        var P = (B || []).filter(function (a) { return a && a.name && re.test(a.dept || '') && /@/.test(a.email || ''); }).map(function (a) { return { a: a, n: 0, k: 0, id: String(a.email).split('@')[0].toLowerCase() }; });
        (L || []).forEach(function (y) { var f = (String(y.f || '') + ' ' + String(y.to || '')).toLowerCase(), hit = (T || []).some(function (w) { return String(y.sj || '').toLowerCase().indexOf(String(w).toLowerCase()) >= 0; }); P.forEach(function (p) { if (f.indexOf(p.id + '@') >= 0 || f.indexOf(String(p.a.name).toLowerCase()) >= 0) { p.n++; if (hit) p.k++; } }); });
        return P.filter(function (p) { return p.n; }).sort(function (x, y) { return y.k * 3 + y.n - x.k * 3 - x.n; });
    };
    /* 부탁이 앱의 것을 바꿔 달라는 말이고, 답의 앞 두 문장이 조건 없이 '했다/하겠다' 일 때만(지어낸 답 43개로 맞췄다) */
    var falseDone9 = function (t, q) {
        t = String(t || ''); var s = String(q || '').split(' — ')[0].trim(), LINE = '앱에 실제로 적거나 바꾼 것은 없습니다';
        if (!t || t.indexOf(LINE) >= 0 || /안녕하|^\s*\**(제목|받는\s*분|To|Subject)\**\s*[:：]/mi.test(t) || /[?？]\s*$/.test(s)) return t;
        var ever = /앞으로|항상|매번|다음부터|이제부터/.test(s) && /(해|말해|답해|써|보여|빼|넣어)\s*(줘|주세요)|하지\s*마/.test(s);
        if (!ever && (/알려\s*(줘|주세요)[.!]*$/.test(s) && !/내일|모레|아침|나중|이따|요일|\d+\s*시/.test(s) || /정리해|찾아|보여\s*(줘|주)|요약|비교해|초안|문장|글에서|표에서|칸|줄여|짧게|길게/.test(s))) return t;
        var ask = /(저장|기록|등록|메모|기억|잊지|삭제|취소|되돌|돌려|변경|반영|표시|체크|고정|추가|처리|완료|예약)|(적어|지워|바꿔|고쳐|빼|미뤄|넣어|옮겨|보내|전달해|챙겨|해)\s*(줘|주세요|둬|놔|놓아)|(내일|모레|아침|나중|이따|요일|\d+\s*시)\S*\s.*알려\s*(줘|주)|(정해졌|확정됐|바뀌었|맡기로)/.test(s);
        /* 들은 소식을 전하는 말(옮긴대, 하기로 했어)에도 적었다고 답한다 */
        var heard = s.length < 60 && /([가-힣]대|[가-힣]대요|다네|다네요|답니다|다더라|[가-힣]래|래요|들었어|기로\s*했(어|습니다|음)|기로\s*함)[.!\s]*$/.test(s) && !/(뭐|언제|누가|누구|어디|몇|왜|어떻게)/.test(s);
        if (!ask && !ever && !heard) return t;
        var L = t.split(/\n/).filter(function (l) { return !/^\s*([-|>_]|\d+[.)]|🛠|💡)/.test(l); }).join(' ').split(/(?<=[.!?])\s+/).slice(0, 2);
        var done = /(기록|저장|등록|메모|기억|반영|추가|삭제|예약|표시|체크|변경|처리|취소|고정|전달|발송|완료)(했|하였|해\s*(두었|뒀|놓았|드렸))습니다|(적어|지워|빼|바꿔|고쳐|넣어|옮겨|미뤄|보내)\s*(두었|뒀|놓았|드렸)습니다|(적었|되돌렸|돌려놓았|지웠|바꿨|고쳤|뺐|넣었|옮겼|미뤘|보냈)습니다/;
        var will = /(기록|저장|등록|메모|기억|반영|추가|삭제|예약|표시|변경|처리|취소)\S{0,2}\s*(하|두|놓|해\s*두|해\s*놓)겠습니다|(적|지우|되돌리|바꾸|빼|미루|고치|넣|보내)(어\s*두|어\s*놓)?겠습니다|(알려|챙겨|말씀)\s*(드리|드릴게)\S*/;
        var self9 = /(것으로|걸로|라고|다고|으로|로)\*{0,2}\s*(적었|적어\s*(두었|뒀|놓았)|기록했|기록해\s*(두었|뒀)|반영했|저장했|기억했)습니다/;
        var hit = L.some(function (x) { if (self9.test(x) && !/[가-힣]\s*(님|팀)(이|은|는|께서)|메일|회의록|결재|초안|않|못/.test(x)) return true; if (/않|못|없|수는|아직|시면|하면|주시|누르|초안|확인\s*(화면|후|을)/.test(x)) return false; if (/^(\*\*)?[가-힣]{2,4}\s*(님|팀)(이|에서|은|는)\s|\d+\/\d+\S*\s*(메일|에\s)/.test(x)) return false; return done.test(x) || will.test(x) || ever && /겠습니다/.test(x); });
        if (!hit) return t;
        /* 첫 줄만 읽으면 적은 줄 안다 — 안내를 맨 위에 둔다 */
        if (!ever) return 'ℹ️ **' + LINE + '.** 남겨 두려면 "기억해줘: …" 라고 하시거나 그 화면에서 직접 바꿔 주세요. 아래는 AI 가 한 말입니다.\n\n' + t;
        return t + '\n\nℹ️ ' + (ever ? '**이 대화에서만 지켜집니다.** ' + LINE + '.' : '**' + LINE + '.** 남겨 두려면 "기억해줘: …" 라고 하시거나 그 화면에서 직접 바꿔 주세요.');
    };
    /** 사내 부서에 쓰는 메일인데 답에 바깥 주소가 있으면 주소를 빼고 까닭을 적는다. in9 = 우리 회사 주소인가 */
    var deptMail9 = function (t, q, in9) {
        t = String(t || ''); var w = deptWord9(q); if (!w) return t; var n = 0, o = t.replace(/[\w.+\-]+@[\w\-]+(?:\.[\w\-]+)+/g, function (a) { if (in9(a)) return a; n++; return '(바깥 주소라 뺌)'; });
        return n ? o + '\n\n⚠️ "' + w[0] + '" 은 우리 회사 부서인데 답에 바깥 회사 주소가 ' + n + '개 있어 뺐습니다. 사내 이야기이니 받는 분 이름을 말씀해 주세요.' : t;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.deptMail9 = deptMail9; module.exports.deptWord9 = deptWord9; module.exports.deptRank9 = deptRank9; module.exports.falseDone9 = falseDone9; return; }
    root._qaDeptWord9 = deptWord9; root._qaFalseDone9 = function (t, q) { return falseDone9(deptMail9(t, q, function (a) { return /@([\w-]+\.)*kortek\.(co\.kr|vn|com)$/i.test(a); }), q); };
    root._qaDeptTo9 = async function (q) {
        q = String(q || '').split(' — ')[0];   /* 뒤에 붙은 지시문 속 낱말이 주소록 이름과 같아 이 안내가 통째로 빠지고 바깥 업체 주소를 권했다 */ var w = deptWord9(q); if (!w) return ''; var B = ((root.tabData || {}).addressBook) || []; try { if (!B.length) B = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; B = Array.isArray(B) ? B : B.rows || []; } catch (e) { B = []; }
        B = B.filter(function (a) { return a && /@([\w-]+\.)*kortek\.(co\.kr|vn|com)$/i.test(String(a.email || '').trim()); }); if (B.some(function (a) { return /^[가-힣]{2,4}$/.test(a.name || '') && String(q).indexOf(a.name) >= 0; })) return '';
        var T = [], p = root._qaProjStr9 ? root._qaProjStr9(root._qaNorm ? root._qaNorm(String(q)) : q) : ''; if (!p && root._qaCarryP9) p = root._qaCarryP9.p; if (p) T = String(p).split(/\s+/).filter(function (x) { return x.length > 2; }); var L = []; try { L = (await root._qaBoxLater9(new Date().setHours(0, 0, 0, 0) - 30 * 864e5)) || []; } catch (e) { L = []; } var R = deptRank9(B, L, w[1], T).slice(0, 4);
        return '\n\n[받는 분 — 앱이 주소록에서 정함] "' + w[0] + '" 은 우리 회사 부서다. 사외 주소를 받는 분이나 후보로 쓰지 마라. ' + (R.length ? '최근 30일에 메일을 주고받은 그 부서 분: ' + R.map(function (x) { return x.a.name + ' ' + (x.a.title || '') + '(' + (x.a.dept || '') + ') ' + x.a.email + ' ' + x.n + '통' + (T.length ? ', 이 제품 ' + x.k + '통' : ''); }).join(' / ') + '. 맨 앞 분을 받는 분으로 초안을 만들고, 답에 "다른 분이면 이름을 말씀해 주세요" 를 한 번 적는다.' : '최근 메일에서 그 부서 분을 못 찾았다. 글만 써 주고 받는 분 이름을 묻는다.');
    };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🌐 "Anna 메일 무슨 말이야"(2026-12-31) — 외국 분 메일을 물으면 AI 가 다른 날 글을 풀이하거나, 한글로 적힌 같은 분을 못 찾았고, 이미 답한 것을 모르고 약속을 썼다.
 *  그분의 가장 새 글과, 그 뒤 같은 제목에 온 답을 앱이 골라 준다. 한글 표기는 베트남 이름에 흔한 것만 데이터로 */
(function (root) {
    root.QA_VN_NAMES9 = root.QA_VN_NAMES9 || { nhan: '냔', linh: '링|린', huong: '흐엉|후엉', hang: '항|힝', trang: '짱|장', nga: '응아', thu: '투', thuy: '투이', hoa: '호아', lan: '란', mai: '마이', minh: '민', duc: '득|덕', hung: '흥', tuan: '뚜언|투안', yen: '옌|엔', phuong: '프엉|푸옹', quynh: '꾸인|퀸', thao: '타오', van: '반|번', hien: '히엔', nam: '남', long: '롱', son: '선|썬', cuong: '끄엉', doan: '도안', anh: '아인|안' };
    /** → {n: 이름, r: 답장 쓰기인가} | null */
    var mailOfAsk9 = function (q) {
        var s = String(q || '').split(' — ')[0].trim(); if (!s || s.length > 60 || /#G|\d{6}/.test(s)) return null; var m = /^([A-Z][A-Za-z]{2,}(?:\s+[A-Z][A-Za-z]+){0,2})\s*(?:님|씨)?\s*(?:이|가|의|한테서|에게서|한테|에게|께)?\s*(.*)$/.exec(s); if (!m) return null; var z = m[2];
        var rd = /무슨\s*(말|뜻|내용|소리|얘기)|뭐라|뭐래|뭔\s*(말|소리|내용)|해석|번역|요약|내용\s*(이\s*)?(뭐|알려)|뭘?\s*해\s*달라|원하는\s*(게|거|것)|요구하는/.test(z) && (/메일|편지|보낸|답/.test(z) || /나한테|우리한테|해\s*달라|원하는/.test(z)), rp = /(답장|답신|회신|reply)/i.test(z) && /써|작성|초안|영어|만들/.test(z); return rd || rp ? { n: m[1], r: rp && !rd } : null;
    };
    var isFrom9 = function (f, n) { var W = String(n).toLowerCase().split(/\s+/), x = String(f || '').toLowerCase(); if (W.every(function (w) { return new RegExp('(^|[^a-z])' + w + '([^a-z]|$)').test(x); })) return true; if (W.length === 1 && root.QA_VN_NAMES9[W[0]]) { var k = String(f || '').replace(/<.*$/, '').replace(/"/g, '').trim().split(/\s+/); return k.length > 2 && new RegExp('^(' + root.QA_VN_NAMES9[W[0]] + ')$').test(k[k.length - 1]); } return false; };
    var th9 = function (s) { return String(s || '').replace(/^\s*((re|fw|fwd|回复|回覆|转发|답장|전달|trả lời)\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 28); };
    /** 인용 앞까지 — 그분이 이번에 쓴 글만 */
    var own9 = function (x) { x = String(x || ''); var m = /\n\s*(?:-{3,}\s*original|_{5,}|from\s*:|보낸\s*사람\s*:|발신\s*:|发件人\s*[:：]|on .{5,80} wrote:)/i.exec(x); return (m && m.index > 20 ? x.slice(0, m.index) : x).replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim(); };
    var mailOf9 = function (L, n) {
        var S = {}; (L || []).forEach(function (o) { var k = Math.floor(o.t / 6e4) + '|' + th9(o.sj); if (!S[k] || String(o.x || '').length > String(S[k].x || '').length) S[k] = o; }); /* 같은 글이 앱과 편지함에 다 있으면 긴 쪽 */ var A = Object.keys(S).map(function (k) { return S[k]; }).sort(function (a, b) { return b.t - a.t; }), M = A.filter(function (o) { return isFrom9(o.f, n); }).slice(0, 4); if (!M.length) return null;
        return { M: M, after: A.filter(function (o) { return o.t > M[0].t && th9(o.sj) === th9(M[0].sj) && !isFrom9(o.f, n); }).reverse().slice(0, 3) };
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.mailOfAsk9 = mailOfAsk9; module.exports.mailOf9 = mailOf9; module.exports.mailOwn9 = own9; return; }
    var hm = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }, nm = function (f) { return String(f || '').replace(/<.*$/, '').replace(/"/g, '').trim() || String(f || ''); };
    root._qaMailOfEv9 = async function (q) {
        var a = mailOfAsk9(q); if (!a || !root._qaWorkL9 || root._qaIsProjWord && root._qaIsProjWord(a.n)) return ''; var L = await root._qaWorkL9(new Date().setHours(0, 0, 0, 0) - 45 * 864e5); try { L = L.concat(((await root._qaBoxLater9(new Date().setHours(0, 0, 0, 0) - 45 * 864e5)) || []).filter(function (y) { return isFrom9(y.f, a.n); }).map(function (y) { return { t: y.t, f: y.f, to: y.to, sj: y.sj, x: y.c }; })); } catch (e) { /* 앱 것만 */ } var R = mailOf9(L, a.n); if (!R) return ''; var me = String(root.currentUserName || (root.getActiveUserName && root.getActiveUserName()) || ''), id = String(root._appUserKey || root._nasAccount || '').toLowerCase(), B9 = ((root.tabData || {}).addressBook) || []; try { if (!B9.length) B9 = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; B9 = Array.isArray(B9) ? B9 : B9.rows || []; } catch (e) { B9 = []; } var mb = id && B9.filter(function (x) { return x && String(x.email || '').split('@')[0].toLowerCase() === id; })[0]; if (mb) me = mb.name; var mine = function (o) { var x = (String(o.to || '') + ' ' + String(o.cc || '')).toLowerCase(); return id && x.indexOf(id + '@') >= 0 || me && x.indexOf(me.toLowerCase()) >= 0; }; var cut = function (o, k) { var x = own9(o.x); return x.slice(0, k) + (x.length > k ? ' …(뒤 잘림)' : '') + (String(o.x || '').length < 175 ? ' …(편지함은 앞부분만 준다. 뒤에 더 있을 수 있다)' : ''); };
        return '\n\n[' + a.n + ' 의 메일 — 앱이 골랐다. 새 글부터]\n' + R.M.map(function (o, i) { return (i + 1) + ') ' + hm(o.t) + ' ' + nm(o.f) + ' → ' + String(o.to || '').split(/[,;]/).slice(0, 3).map(nm).join(', ') + ' · 제목 ' + String(o.sj || '').slice(0, 90) + '\n' + cut(o, i ? 700 : 2200); }).join('\n---\n') + (R.after.length ? '\n\n[1) 뒤에 같은 제목으로 온 답]\n' + R.after.map(function (o) { return '- ' + hm(o.t) + ' ' + nm(o.f) + ': ' + cut(o, 600); }).join('\n') : '\n\n[1) 뒤에 같은 제목으로 온 답은 앱에 보이지 않는다]') +
            '\n\n[나] 묻는 사람은 ' + (me || '이 앱을 쓰는 사람') + ' 이다. 1) 은 ' + (mine(R.M[0]) ? '받는 사람이나 참조에 내가 있다.' : '받는 사람에 내가 안 보인다. 누구에게 온 글인지 밝히고, 그분께 부탁한 일을 내 할 일로 적지 마라.') + ' 초안의 서명과 "I" 는 언제나 나다. 다른 분이 답했으면 "As I replied" 가 아니라 그분 이름으로 적고, 그분 이름이나 연락처로 서명하지 마라.\n\n[지킬 것] 사용자가 날짜나 제목을 말하지 않았으면 **1) 하나**를 두고 답한다. 다른 날 글과 섞지 마라. ' + (a.r ? '뒤에 온 답이 이미 그 물음에 답했으면 초안보다 먼저 "이미 ○○ 님이 (날짜)에 이렇게 답했습니다" 라고 말하고, 그래도 쓸 글이 있으면 짧게 쓴다. 원문이 묻지 않은 것, 모르는 것을 언제까지 해 주겠다고 약속하지 마라. 모르는 답은 [ ] 로 비운다. 원문의 모델 수와 이름을 그대로 세라.' : '첫 줄에 그분이 하려는 말 한 문장. 그다음 부탁한 것과 기한(원문에 있는 것만, 누구에게 한 말인지도), 우리가 할 일. 부정문과 조건은 뒤집지 마라. 뒤에 온 답이 있으면 이미 누가 답했는지 적는다. 이름이 한글로 적혀 있어도 같은 분이다. 앞부분만 보이는 글이면 그렇다고 한 줄 적는다.') + ' 도구로 다른 메일을 더 찾지 않아도 된다.';
    };
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { var a = mailOfAsk9(q); return a && !(root._qaIsProjWord && root._qaIsProjWord(a.n)) ? true : sy.apply(this, arguments); };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var a = null; try { a = mailOfAsk9(q); if (a && (a.r || root._qaIsProjWord && root._qaIsProjWord(a.n))) a = null; } catch (e) { a = null; } if (a) return { agent: 1, q: String(q).trim() }; return o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 🗣 "앞으로 답은 세 줄로만 해줘"(2026-12-31) — AI 가 "그러겠습니다" 라고만 하고 적어 두는 곳이 없어 다음 대화에서 잊었다.
 *  말한 사람의 이 PC 에만 적어 AI 가 쓰는 답에 늘 붙인다(팀 교훈이 아니다). 보기와 지우기도 말로. 앞 답이 앱이 직접 한 일이면 그것도 알린다 */
(function (root) {
    /** → {k:'add', t} | {k:'list'} | {k:'del', n} | null */
    var styleAsk9 = function (q) {
        var s = String(q || '').trim(), m; if (!s || s.length > 70 || /#G/.test(s)) return null;
        if (/^답(하는|변)?\s*(방식|스타일|규칙)\s*(좀\s*)?(보여|뭐|목록|알려)/.test(s)) return { k: 'list' }; if ((m = /^답(하는|변)?\s*(방식|스타일|규칙)\s*(\d)?\s*번?\s*(전부|모두|다)?\s*(지워|없애|취소|원래대로)/.exec(s))) return { k: 'del', n: +m[3] || 0 };
        if (!/^(앞으로|이제부터|항상|늘|매번|다음부터)(는|은|도)?\s/.test(s) || !/(줘|주세요|해라|하자|마|말고|부탁해|좋겠어)\s*[.!]*$/.test(s)) return null;
        if (/메일|알람|알림|일정|마다|매일|매주|업무|회의|보고서|등록|기억|정리해|프로젝트|고객|초안/.test(s) || !/(답|대답|답변|설명|말투|존댓말|반말|한\s*줄|[두세네]\s*줄|\d\s*줄|짧게|길게|간단|자세|표로|영어로|한국어로|이모지|결론|숫자\s*먼저)/.test(s)) return null;
        return { k: 'add', t: s.replace(/^(앞으로|이제부터|항상|늘|매번|다음부터)(는|은|도)?\s*/, '').slice(0, 60) };
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.styleAsk9 = styleAsk9; return; }
    var K = 'gantt_qa_style_v1', get = function () { try { var a = JSON.parse(root.localStorage.getItem(K) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }, put = function (a) { root.localStorage.setItem(K, JSON.stringify(a.slice(-5))); }, ASK = null;
    root._qaStyle9 = async function () {
        var a = ASK; ASK = null; if (!a) return null; var L = get(), say = function (h) { L = get(); return '🔖 🗣 **' + h + '**' + (L.length ? '\n\n' + L.map(function (x, i) { return (i + 1) + '. ' + x.t; }).join('\n') + '\n\n이 PC 에서 AI 가 글로 쓰는 답에만 듣습니다. 앱이 표로 바로 보여 드리는 답은 그대로입니다. "답하는 방식 1번 지워줘" 로 지울 수 있습니다.' : ''); };
        if (a.k === 'list') return L.length ? say('정해 두신 답하는 방식입니다') : '🔖 🗣 **정해 두신 답하는 방식이 없습니다.** "앞으로 답은 세 줄로만 해줘" 처럼 말씀하시면 적어 둡니다.';
        try { if (a.k === 'del') { if (!L.length) return '🔖 🗣 **지울 것이 없습니다.** 정해 두신 답하는 방식이 없습니다.'; if (a.n > L.length) return say(a.n + '번은 없습니다'); put(a.n ? L.filter(function (x, i) { return i !== a.n - 1; }) : []); return say(a.n ? a.n + '번을 지웠습니다' : '모두 지웠습니다. 원래대로 답합니다'); } L = L.filter(function (x) { return x.t !== a.t; }); L.push({ t: a.t, at: new Date().toISOString() }); put(L); return say('적어 두었습니다. 다음 답부터 지킵니다'); } catch (e) { return '🔖 ⚠️ **적지 못했습니다.** 브라우저 저장 공간에 쓰지 못했습니다.'; }
    };
    root._qaStyleEv9 = function () {
        var L = get(), o = ''; if (L.length) o += '\n\n[묻는 분이 정해 둔 답하는 방식 — 글의 모양에만 쓴다. 날짜·수량·주의할 것을 빼지는 마라. 서로 어긋나면 뒤의 것]\n' + L.map(function (x) { return '- ' + String(x.t).slice(0, 60); }).join('\n');
        var H = root._ganttQaHistory || [], a = null; for (var i = H.length - 1; i >= 0 && !a; i--) if (H[i] && H[i].role === 'ai' && !H[i].pending && H[i].text) a = H[i]; if (a && /^\s*(🔖\s*)?(✅|📝|⏭|↩|🧹)/.test(String(a.text))) o += '\n\n[바로 앞 답] 앱이 직접 한 일을 알린 것이다. 거기 적힌 대로 실제로 적거나 바꿨으니, 하지 않았다고 말하지 마라. 네가 그 일을 더 하거나 되돌릴 수는 없다.'; return o;
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var a = null; try { a = styleAsk9(q); } catch (e) { a = null; } if (a) { ASK = a; return { direct: '_qaStyle9', q: String(q) }; } return o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return styleAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🧮 "두 품번 합쳐 몇 대야" · "1월에 만드는 거 총 몇 대" · "그날에서 근무일 5일 당기면"(2026-12-31) — 셈을 AI 에 맡기니 하나를 빠뜨리거나 옛 메일의 수를 냈다.
 *  수는 가장 새 생산 일정표에서, 날은 달력에서 코드가 센다. 출하 수량은 여기서 다루지 않는다 */
(function (root) {
    /** 일정표 한 줄 → [{n: 대수, a: '1/6', b: '1/7'}] (먼저·이어서로 나뉘면 둘) */
    var planBits9 = function (r) {
        var O = [], re = /(\d+)대\s*(?:먼저|이어서|잔량)\s*(\d{1,2})\/(\d{1,2})(?:~(?:(\d{1,2})\/)?(\d{1,2}))?/g, m, one = function (n, mo, d, m2, d2) { O.push({ n: +n, a: +mo + '/' + +d, b: d2 ? (m2 ? +m2 : +d2 < +d ? +mo % 12 + 1 : +mo) + '/' + +d2 : +mo + '/' + +d }); };
        while ((m = re.exec(String(r.note || '')))) one(m[1], m[2], m[3], m[4], m[5]); if (!O.length && +r.n && (m = /(\d{1,2})\/(\d{1,2})(?:~(?:(\d{1,2})\/)?(\d{1,2}))?/.exec(String(r.prod || '')))) one(r.n, m[1], m[2], m[3], m[4]); return O;
    };
    var sumAsk9 = function (q, now) {
        var s = String(q || '').trim(), m, N = (s.match(/(^|\D)(\d{6})(?!\d)/g) || []).map(function (x) { return x.replace(/\D/g, ''); }).filter(function (x, i, a) { return a.indexOf(x) === i; }); if (!s || s.length > 60 || /#G|출하|선적|나갔|나간|샘플|메일|써\s*줘|불량|재고/.test(s)) return null;
        if ((m = /(?:(오늘|내일)|(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})\s*일?)\s*(?:에서|부터|보다|기준(?:으로)?)?\s*(?:(?:휴일|주말|공휴일)(?:은|을)?\s*(?:빼고|제외하고|제외|말고)\s*)?(?:근무일|영업일|평일|일하는\s*날)?\s*(?:로|으로|기준(?:으로)?)?\s*(\d{1,2})\s*(일|주)\s*(?:만|만큼|정도|을|를)?\s*(당기|앞당기|전|앞|빠르|미루|밀리|늦추|늦어지|뒤|후|지나)/.exec(s)) && /며칠|언제|날짜|무슨\s*요일|몇\s*일|몇\s*월/.test(s)) return { k: 'move', d: m[1] || +m[2] + '/' + +m[3], n: +m[4] * (m[5] === '주' ? (/근무일|영업일|평일/.test(s) ? 5 : 7) : 1), up: /당기|전|앞|빠르/.test(m[6]), wk: /근무일|영업일|평일|일하는\s*날|휴일|주말/.test(s) };
        if (!/몇\s*대|대수|수량/.test(s)) return null; if (N.length > 1 && /합치|합쳐|합계|합하|총|모두|전부|다\s*해|더하/.test(s)) return { k: 'sum', N: N };
        if (N.length === 1 && (m = /(\d{1,2})\s*\/\s*(\d{1,2})/.exec(s.replace(N[0], ' '))) && /만드|만들|생산|빼|남|에는|에\s*몇/.test(s)) return { k: 'bit', no: N[0], d: +m[1] + '/' + +m[2], cut: /빼|제외|남/.test(s) };
        if (!N.length && (m = /(\d{1,2})\s*월|이번\s*달|다음\s*달/.exec(s)) && !/\d\s*월\s*\d+\s*일/.test(s) && /만드|만들|생산/.test(s) && !(root._qaIsProjWord && root._qaIsProjWord(s))) { var mo = new Date(now || Date.now()).getMonth() + 1; return { k: 'month', mo: m[1] ? +m[1] : /다음/.test(m[0]) ? mo % 12 + 1 : mo, my: /(^|\s)(내|나의|제)\s|내가/.test(s) }; } return null;
    };
    /** t 에서 근무일(또는 날) n 만큼 앞뒤로. off(날) = 쉬는 날인가 */
    var move9 = function (t, n, up, wk, off) { var d = new Date(t), S = [], g = 0; while (n > 0 && g++ < 400) { d.setDate(d.getDate() + (up ? -1 : 1)); if (wk && off(d)) { S.push(new Date(d)); continue; } n--; } return { d: d, skip: S }; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.sumAsk9 = sumAsk9; module.exports.planBits9 = planBits9; module.exports.move9 = move9; return; }
    var A9 = null, wd = function (d) { return (d.getMonth() + 1) + '/' + d.getDate() + '(' + '일월화수목금토'.charAt(d.getDay()) + ')'; }, off = function (d) { return d.getDay() % 6 === 0 || !!(root.isHoliday && root.isHoliday(d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2))); }, sp = function (b) { return b.a + (b.b !== b.a ? '~' + (b.b.split('/')[0] === b.a.split('/')[0] ? b.b.split('/')[1] : b.b) : ''); }, cm = function (n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); };
    root._qaSum9 = async function () {
        var a = A9; A9 = null; if (!a) return null;
        if (a.k === 'move') { var n = new Date(), p = a.d.split('/'), t = /오늘|내일/.test(a.d) ? new Date(n.getFullYear(), n.getMonth(), n.getDate() + (a.d === '내일' ? 1 : 0)) : new Date(n.getFullYear() + (+p[0] < n.getMonth() - 5 ? 1 : +p[0] > n.getMonth() + 7 ? -1 : 0), p[0] - 1, +p[1]), w = move9(t, a.n, a.up, true, off), c = move9(t, a.n, a.up, false, off), dir = a.up ? '앞' : '뒤';
            return '🔖 📅 **' + wd(t) + ' 에서 ' + (a.wk ? '근무일 ' : '') + a.n + '일 ' + dir + '은 ' + wd(a.wk ? w.d : c.d) + ' 입니다**\n\n' + (a.wk ? '주말과 공휴일' + (w.skip.length ? '(' + w.skip.map(wd).reverse().join(', ') + ')' : '') + ' 은 세지 않았습니다. 휴일까지 세면 ' + wd(c.d) + ' 입니다.' : '휴일까지 센 날입니다' + (off(c.d) ? '. 그날은 쉬는 날입니다' : '') + '. 근무일로만 세면 ' + wd(w.d) + ' 입니다.'); }
        var T = null; try { T = await root._qaPlanTbl9(); } catch (e) { T = null; } if (!T || !T.R) return '🔖 🧮 생산 일정표를 읽지 못했습니다. 잠시 뒤 다시 물어 주세요.'; var src = '\n\n' + (new Date(T.t).getMonth() + 1) + '/' + new Date(T.t).getDate() + ' ' + (T.w || '') + ' 님 생산 일정 메일 기준입니다. 그 뒤 바뀌었을 수 있습니다. 샘플과 출하 수량은 넣지 않았습니다.';
        if (a.k === 'bit') { var r = T.R[a.no]; if (!r) return '🔖 🧮 **' + a.no + ' 은 생산 일정표에 없습니다.**' + src; var B = planBits9(r), k = function (x) { var z = x.split('/'); return (+z[0] < new Date(T.t).getMonth() - 5 ? 12 : 0) * 100 + +z[0] * 100 + +z[1]; }, h = B.filter(function (b) { return k(b.a) <= k(a.d) && k(b.b) >= k(a.d); })[0], tot = +r.n || B.reduce(function (x, b) { return x + b.n; }, 0), L = '\n\n' + B.map(function (b) { return '- ' + sp(b) + ': ' + cm(b.n) + '대'; }).join('\n') + '\n- 모두 ' + cm(tot) + '대';
            if (!h) return '🔖 🧮 **' + a.no + ' ' + r.name + ' 은 ' + a.d + ' 에 생산이 잡혀 있지 않습니다**' + (B.length ? L : '') + src; return '🔖 🧮 **' + (a.cut ? a.no + ' ' + r.name + ' ' + cm(tot) + '대에서 ' + sp(h) + ' 의 ' + cm(h.n) + '대를 빼면 ' + cm(tot - h.n) + '대입니다' : a.no + ' ' + r.name + ' 은 ' + sp(h) + ' 에 ' + cm(h.n) + '대입니다') + '**' + L + src; }
        if (a.k === 'sum') { var H = a.N.map(function (x) { return T.R[x]; }), ok = H.filter(function (x) { return x && +x.n; }), no = a.N.filter(function (x) { return !(T.R[x] && +T.R[x].n); }); if (!ok.length) return null; var s = ok.reduce(function (x, r) { return x + +r.n; }, 0);
            return '🔖 🧮 **' + (no.length ? '일정표에 수가 있는 것만 더하면 ' : '모두 ') + cm(s) + '대입니다** (' + ok.map(function (r) { return cm(+r.n); }).join(' + ') + ')\n\n' + ok.map(function (r) { return '- ' + r.no + ' ' + r.name + ': ' + cm(+r.n) + '대 — ' + (r.note || r.prod || ''); }).join('\n') + (no.length ? '\n- ' + no.join(', ') + ': 일정표에 대수가 없습니다' : '') + src; }
        var mine = {}; try { ((await root._pmAgent.todo({ max: 60 })).items || []).filter(function (x) { return x.kind === 'plan'; }).forEach(function (x) { (String(x.sj + ' ' + x.line).match(/\d{6}/g) || []).forEach(function (c) { mine[c] = 1; }); }); } catch (e) { mine = {}; }
        var G = [], un = [], old = []; Object.keys(T.R).forEach(function (c) { var r = T.R[c], B = planBits9(r).filter(function (b) { return +b.a.split('/')[0] === a.mo; }); if (r.old) { if (+r.n && B.length) old.push(r); return; } if (B.length) G.push({ r: r, B: B, n: B.reduce(function (x, b) { return x + b.n; }, 0), me: !!mine[c] }); else if (+r.n && !planBits9(r).length) un.push(r); });
        var me = G.filter(function (g) { return g.me; }), all = G.reduce(function (x, g) { return x + g.n; }, 0), mn = me.reduce(function (x, g) { return x + g.n; }, 0); if (!G.length) return '🔖 🧮 **생산 일정표에 ' + a.mo + '월 생산은 없습니다.**' + src; var ord = function (x, y) { return (y.me ? 1 : 0) - (x.me ? 1 : 0) || +x.B[0].a.split('/')[1] - +y.B[0].a.split('/')[1]; };
        return '🔖 🧮 **' + a.mo + '월 생산은 ' + (me.length ? '내 제품이 ' + cm(mn) + '대, 일정표 전체로는 ' : '일정표 전체로 ') + cm(all) + '대입니다**\n\n| 제품 | 날짜 | 대수 |\n|---|---|---|\n' + (a.my && me.length ? me : G).slice().sort(ord).map(function (g) { return '| ' + (g.me ? '⭐ ' : '') + g.r.no + ' ' + g.r.name.replace(/\|/g, '/') + ' | ' + g.B.map(function (b) { return sp(b) + (g.B.length > 1 ? ' ' + cm(b.n) + '대' : ''); }).join(', ') + ' | ' + cm(g.n) + ' |'; }).join('\n') + (me.length ? '\n\n⭐ 는 내 제품입니다.' : '') + (un.length + old.length ? '\n\n더하지 않은 것: ' + un.concat(old).map(function (r) { return r.no + ' ' + r.name + ' ' + r.n + '대(' + (r.old ? '새 일정에 없음' : r.prod || '날짜 없음') + ')'; }).join(', ') : '') + src;
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var a = null; try { a = sumAsk9(root._qaNorm ? root._qaNorm(String(q)) : q); } catch (e) { a = null; } if (a && (a.k === 'move' || root._qaPlanTbl9)) { A9 = a; return { direct: '_qaSum9', q: String(q) }; } return o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return sumAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🎙 받아쓴 말(2026-12-31) — "오공이…" 처럼 한글로 적힌 품번과 "이백육십대", "일월 십팔일" 을 못 알아보고 다른 답을 냈다.
 *  보내기 직전에 숫자로 바꿔 화면에도 바뀐 글이 보인다(무엇으로 알아들었는지 사람이 본다). 이름 글자(엘엔…)는 프로젝트 목록에 있는 것만 */
(function (root) {
    var D = '영일이삼사오육칠팔구', dg = function (c) { return c === '공' ? 0 : c === '륙' ? 6 : D.indexOf(c); }, X = '[영공일이삼사오육륙칠팔구]', Y = '[일이삼사오육칠팔구]';
    root.QA_SPOKEN9 = root.QA_SPOKEN9 || { L: { '에이치': 'H', '더블유': 'W', '에이': 'A', '비': 'B', '씨': 'C', '시': 'C', '디': 'D', '이': 'E', '에프': 'F', '지': 'G', '아이': 'I', '제이': 'J', '케이': 'K', '엘': 'L', '엠': 'M', '엔': 'N', '오': 'O', '피': 'P', '큐': 'Q', '알': 'R', '에스': 'S', '티': 'T', '유': 'U', '브이': 'V', '엑스': 'X', '와이': 'Y', '제트': 'Z' }, W: ['ECO', 'BOM', 'SOP', 'QBR', 'PCB', 'LED', 'EDID', 'FAI', 'SAP'] };
    /** '이백육십' → 260 */
    var num9 = function (x) { var t = 0, c = 0; for (var i = 0; i < x.length; i++) { var u = { '천': 1000, '백': 100, '십': 10 }[x[i]]; if (u) { t += (c || 1) * u; c = 0; } else c = dg(x[i]); } return t + c; };
    /** 한글로 부른 글자들 → 아는 이름이면 그 이름, 아니면 '' */
    var spell9 = function (x, K) { var P = Object.keys(root.QA_SPOKEN9.L).sort(function (a, b) { return b.length - a.length; }), go = function (r, o) { if (!r) return o.length > 1 && K[o] ? o : ''; for (var i = 0; i < P.length; i++) if (r.indexOf(P[i]) === 0) { var z = go(r.slice(P[i].length), o + root.QA_SPOKEN9.L[P[i]]); if (z) return z; } return ''; }; return x.length > 14 ? '' : go(x, ''); };
    var spoken9 = function (q, names) {
        var s = String(q || ''), K = {}; if (!s || s.length > 160 || /\n|@|https?:/.test(s) || !/[가-힣]/.test(s)) return s; root.QA_SPOKEN9.W.concat(names || []).forEach(function (w) { K[String(w).toUpperCase()] = 1; });
        s = s.replace(new RegExp(X + '(?:\\s?' + X + '){5,}', 'g'), function (m) { var c = m.replace(/\s/g, ''), n = c.length === 6 ? 6 : /^오공/.test(c) ? 6 : c.length === 7 && /^일[오육]/.test(c) ? 7 : c.length === 7 && /이$/.test(c) ? 6 : 0; return n ? c.slice(0, n).split('').map(dg).join('') + c.slice(n) : m; });
        s = s.replace(new RegExp('(\\d{3})(\\d{3})(\\s*(?:하고|이랑|랑|과|와|,)\\s*)(\\d{3}|' + X + '{3})(?!\\d|\\s*(?:대|개|장|일|월|번))', 'g'), function (m, a, b, j, c) { return a + b + j.trim() + ' ' + a + (/\d/.test(c) ? c : c.split('').map(dg).join('')) + ' '; });
        s = s.replace(new RegExp('(^|[^가-힣]|[가-힣](?=[일이삼사오육유칠팔구시십]월\\s*[일이삼사오육칠팔구십]))(십[일이]?|' + Y + '|유|시)월\\s*([이삼]?십' + Y + '?|' + Y + ')일', 'g'), function (m, h, a, b) { var mo = a === '유' ? 6 : a === '시' ? 10 : num9(a), d = num9(b); return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? h + mo + '월 ' + d + '일' : m; });
        s = s.replace(new RegExp('(수|몇)?((?:' + Y + '?천)?(?:' + Y + '?백)?(?:' + Y + '?십)?' + Y + '?)\\s*(대|개|장|매|세트|인치|명|일|주)(?=$|\\s|[^가-힣]|언제|몇|만|생산|중|은|는|이|가|을|를|에|도|로|다|당기|앞|전|뒤|후|합)', 'g'), function (m, h, n, u) { return h || !/[십백천]/.test(n) || n.length < 2 ? m : ' ' + num9(n) + u; });
        s = s.replace(new RegExp('(' + Y + ')\\s*일\\s*(만\\s*)?(?=당기|앞당|미루|미뤄|늦추|늦어|밀리)', 'g'), function (m, a) { return ' ' + (dg(a)) + '일 '; });
        s = s.replace(new RegExp('(^|\\s)(에스|케이)\\s*([이삼사오육칠팔구]?십' + Y + '?)(?=\\s|$|[은는이가의도])', 'g'), function (m, h, l, n) { return h + (l === '에스' ? 'S' : 'K') + num9(n); });
        s = s.replace(/(^|\s)([가-힣]{3,14}?)(?=(?:은|는|이|가|을|를|의|에|도|랑|하고)?(?:\s|$))/g, function (m, h, w) { var z = spell9(w, K); return z ? h + z : m; });
        return s.replace(/(\d+(?:대|개|장|일))(?=(?:언제|만들|생산|몇|총|다\s|합))/g, '$1 ').replace(/ {2,}/g, ' ').replace(/^ /, '');
    };
    /** "○○ (○대) 언제 만들어" → "○○ 생산 언제야" — 간트에서 찾다가 옛 목표일을 냈다. 일정표로 답하는 말로 바꾼다 */
    var makeWhen9 = function (q) { var m = /^(.{2,30}?)\s*(?:\d+\s*대)?\s*(?:은|는|이|가)?\s*(?:생산\s*)?언제\s*(?:부터\s*)?(?:만들(?:어|지|까|거야|기로)|만드(?:는|나|니|노)|생산(?:해|하|돼|되|할))\S{0,5}\s*[?？]?$/.exec(String(q || '').trim()); return m && !/샘플|시료|도면|문서|자료|메일|초안|지그|금형|라벨|패널|보드|하네스|부품/.test(m[1]) ? m[1].trim() + ' 생산 언제야' : ''; };
    /** 'A12' 처럼 줄여 부른 이름 → 목록에 하나뿐인 'APPLE 12'. 여럿이거나 그대로 쓰는 이름이면 안 바꾼다 */
    var short9 = function (q, F) { return String(q).replace(/(^|\s)([A-Z])(\d{2})(?=\s|$|[은는이가의도])/g, function (m, h, l, n) { var C = {}, U = (F || []).map(function (f) { return String(f).toUpperCase(); }); if (U.some(function (f) { return new RegExp('(^|[^A-Z0-9])' + l + n + '(?![0-9])').test(f); })) return m; U.forEach(function (f) { var x = new RegExp('(^|[^A-Z])(' + l + '[A-Z]{2,})[\\s_]*' + n + '(?![0-9])').exec(f); if (x) C[x[2]] = 1; }); C = Object.keys(C); return C.length === 1 ? h + C[0] + ' ' + n : m; }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.short9 = short9; module.exports.spoken9 = spoken9; module.exports.makeWhen9 = makeWhen9; return; }
    var nm = function () { try { var d = (root._projectIndexCache || {}).data, P = Array.isArray(d) ? d : (d && d.projects) || [], O = {}; P.forEach(function (e) { (String(e.file_name || '').toUpperCase().match(/[A-Z]{2,}/g) || []).forEach(function (w) { O[w] = 1; }); }); return Object.keys(O); } catch (e) { return []; } };
    root._qaSpoken9 = function (q) { try { return spoken9(q, nm()); } catch (e) { return q; } };
    var on = root._qaNorm; if (typeof on === 'function') root._qaNorm = function (q) { return on.call(this, root._qaSpoken9(q)); };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var rw = function (q) { var n = '', k = ''; try { k = root._qaNorm ? root._qaNorm(String(q)) : String(q); n = makeWhen9(k); if (n) { var pd = (root._projectIndexCache || {}).data, pl = Array.isArray(pd) ? pd : (pd && pd.projects) || []; n = short9(n, pl.map(function (e) { return e.file_name; })); } if (n && !(/\d{6}/.test(n) || root._qaIsProjWord && root._qaIsProjWord(n))) n = ''; } catch (e) { n = ''; } if (!n) return o.apply(this, arguments); var r = o.call(this, n); return r && r.direct && !r.q ? Object.assign({}, r, { q: n }) : r || o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { rw[k] = o[k]; }); root._qaFollowupResolve = rw; }
    var tr = 0, iv = setInterval(function () { var f = root.sendGanttQaMessage; if (++tr > 80) clearInterval(iv); if (typeof f !== 'function' || !f._fix9 || f._say9) return; clearInterval(iv); var w = function () { try { var i = document.getElementById('gantt-qa-input'), v = i && i.value; if (v) { var n = root._qaSpoken9(v); if (n && n !== v) i.value = n; } } catch (e) { /* 그대로 */ } return f.apply(this, arguments); }; Object.keys(f).forEach(function (k) { w[k] = f[k]; }); w._say9 = 1; root.sendGanttQaMessage = w; }, 250);
})(typeof window !== 'undefined' ? window : globalThis);

/** 🖥 "지원 목록에 4K 60Hz 있어"(2026-12-31) — 메일에서 '해상' 을 찾았다. 그 프로젝트가 고른 지원 해상도에서 있다/없다/안 골랐다로 답한다 */
(function (root) {
    var N = { '4K': [3840, 2160], '8K': [7680, 4320], 'FHD': [1920, 1080], 'QHD': [2560, 1440] };
    var resAsk9 = function (q) {
        var s = String(q || '').trim(); if (!s || s.length > 60 || /#G|메일|써\s*줘|다른\s*(프로젝트|제품)|어느\s*(프로젝트|제품)|프로젝트\s*(중|가운데)|패널/.test(s) || !/해상도|지원|목록|리스트/.test(s) || !/있어|있나|있지|돼|되나|되지|되는|지원해|지원하|들어가|나와/.test(s)) return null;
        var m = /(\d{3,4})\s*[x×*]\s*(\d{3,4})/i.exec(s), k = m ? null : /(?:^|[^A-Za-z0-9])(4K|8K|FHD|QHD)(?![A-Za-z])/i.exec(s.replace(/\d+\s*(인치)?\s*(FHD|QHD)/gi, ' ')); if (!m && !k) return null; var a = m ? [+m[1], +m[2]] : N[k[1].toUpperCase()], h = /(\d{2,3})\s*(?:hz|헤르츠|프레임)/i.exec(s) || /@\s*(\d{2,3})/.exec(s);
        return { w: a[0], h: a[1], hz: h ? +h[1] : 0, n: k ? k[1].toUpperCase() : '', pt: (/HDMI|DVI|RGB|VGA|\bDP\b/i.exec(s) || [''])[0].toUpperCase().replace('VGA', 'RGB') };
    };
    /** 고른 목록 U[모델][열쇠] 에서 찾기 → [{u, n: 고른 수, L: 맞는 것}] */
    var resHas9 = function (U, a) { return Object.keys(U || {}).filter(function (u) { return Object.keys(U[u] || {}).length; }).map(function (u) { var K = Object.keys(U[u]); return { u: u === '_' ? '' : u, n: K.length, L: K.filter(function (k) { var m = /(\d{3,5})\s*[X×x]\s*(\d{2,5})[A-Z]?\s*@\s*(\d+)/.exec(k), P = U[u][k].ports || {}; return m && +m[1] === a.w && +m[2] === a.h && (!a.hz || Math.abs(+m[3] - a.hz) < 2) && (!a.pt || P[a.pt]); }).map(function (k) { return { l: U[u][k].label || k, p: Object.keys(U[u][k].ports || {}) }; }) }; }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.resAsk9 = resAsk9; module.exports.resHas9 = resHas9; return; }
    var A9 = null; root._qaResHas9 = async function (q) {
        var a = A9; A9 = null; if (!a) return null; var bare = function (f) { return String(f || '').replace(/\.json$/i, ''); }, m = null; try { m = await root._qaProjMentioned(q); } catch (e) { m = null; } var E = (m && m.entries) || [], f = E.length ? bare(E[0].file_name) : bare(root.currentDriveFileName), g = await root._qaSourcesFor('모든 프로젝트 업무'), s = ((g && g.srcs) || []).filter(function (x) { return bare(x.file) === f; })[0]; if (!s || E.length > 1) return root._qaResOf ? await root._qaResOf(q) : null;
        var td = (s.open ? root.tabData : s.td) || {}, R = resHas9(td.resolutionSpecByUnit, a), nm = (a.n ? a.n + '(' : '') + a.w + '×' + a.h + (a.n ? ')' : '') + (a.hz ? ' ' + a.hz + 'Hz' : '') + (a.pt ? ' ' + a.pt : ''), px = [], B = td.briefSpecByUnit || { '': td.briefSpec || [] }; Object.keys(B).forEach(function (u) { (B[u] || []).forEach(function (r) { var v = String((r && r.modelA) || '').trim(); if (r && /Number of Pixel|Native Resolution/i.test(String(r.item || r.sub || '') + ' ' + String(r.type || '')) && v && v !== '-') px.push((u && u !== '_' ? u + ' ' : '') + v); }); });
        var tail = (px.length ? '\n\n고객 사양에 적힌 화면 기본 해상도: ' + px.slice(0, 4).join(' · ') + '. 지원 목록과는 다른 것입니다.' : '') + '\n\n고객 사양 화면의 "지원 해상도" 에 고른 것만 봤습니다.';
        if (!R.length) return '🔖 🖥 **' + f + ' 은 지원 해상도를 아직 고르지 않아, ' + nm + ' 가 되는지 앱 자료로는 알 수 없습니다**' + tail; var Y = R.filter(function (x) { return x.L.length; });
        return '🔖 🖥 **' + f + ' 지원 목록에 ' + nm + ' 는 ' + (Y.length === R.length ? '있습니다' : Y.length ? Y.map(function (x) { return x.u; }).join(', ') + ' 에만 있습니다' : '없습니다') + '**\n\n' + R.map(function (x) { return '- ' + (x.u || '공통') + ': ' + (x.L.length ? x.L.map(function (l) { return l.l + ' (' + (l.p.join('·') || '포트 안 고름') + ')'; }).join(', ') : '없음') + ' — 고른 해상도 ' + x.n + '개'; }).join('\n') + tail;
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var a = null; try { a = resAsk9(q); } catch (e) { a = null; } if (a) { A9 = a; return { direct: '_qaResHas9', q: String(q) }; } return o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return resAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🙋 "생산 일정은 누가 관리해" · "인증은 누구한테 물어봐야 해"(2026-12-31) — 담당으로 적힌 곳이 없다고만 하거나 일정표만 냈다.
 *  그 일로 최근 메일을 가장 많이 쓴 우리 회사 분을 센다. 정해진 담당이 아니라 메일로 본 것이라고 밝힌다. 일의 낱말은 데이터 */
(function (root) {
    root.QA_WHO_TOPICS9 = root.QA_WHO_TOPICS9 || [['인증', /인증|\bUL\b|\bCB\b/i, /인증|\bUL\b|\bCB\b|safety|성적서/i], ['생산 일정', /생산\s*(일정|계획|스케줄)/, /생산\s*(일정|계획)|production\s*plan/i], ['작업시방서', /시방서|\bSOP\b/i, /시방서|\bSOP\b/i], ['승인원', /승인원/, /승인원/], ['라벨', /라벨/, /라벨|label/i], ['포장', /포장/, /포장|packing/i], ['설계변경', /설계\s*변경|\bECO\b/i, /\bECO(?![A-Za-z])|설계\s*변경/i], ['부품표', /부품표|\bBOM\b/i, /\bBOM\b|부품표/i], ['펌웨어', /펌웨어|\bFW\b|F\/W/i, /펌웨어|F\/W|firmware|\bFW\b(?!\s*[:：])/i], ['견적', /견적/, /견적|quot/i], ['출하', /출하|선적|통관|포워더/, /출하|선적|통관|포워더|forwarder|shipment|\bETD\b/i], ['자재 입고', /입고|납기|발주/, /입고|납기|발주|\bP\.?O\b/i], ['신뢰성 시험', /신뢰성|시험/, /신뢰성|시험|test\s*report/i], ['불량', /불량|품질/, /불량|품질|\b8D\b|defect/i]];
    var whoDoes9 = function (q) {
        var s = String(q || '').trim(); if (!s || s.length > 45 || /#G|\d{6}|고객|바이어|연락처|전화번호|메일\s*(써|보내)|써\s*줘|참조|차례|보냈|보낸|받았|했어|했지|[가-힣]{2,4}\s*(님|책임|팀장|매니저)|만들었|결재/.test(s)) return null;
        if (!(/(누가|누구)\S*/.test(s) && /관리|맡|담당|물어|문의|알아|연락|해\s*줘|하는\s*사람|하는지|챙기|봐야|하지|해\s*[?？]?$/.test(s) || /담당(자)?\S{0,2}\s*(누구|알려|찾아)/.test(s))) return null; var T = root.QA_WHO_TOPICS9.filter(function (t) { return t[1].test(s); })[0]; return T ? { k: T[0], re: T[2] } : null;
    };
    /** 메일 L 에서 그 일로 글을 쓴 사람을 센다. who(보낸이) → 주소록 줄 | null */
    var whoRank9 = function (L, re, who, T) {
        var P = {}, th = function (x) { return String(x || '').replace(/^\s*((re|fw|fwd|답장|전달|trả lời)\s*[:：]\s*)+/i, '').replace(/^\[[^\]]*\]\s*/, '').replace(/\s+/g, '').slice(0, 24); }, F = {}; (L || []).forEach(function (y) { var k = th(y.sj); if (!F[k] || y.t < F[k]) F[k] = y.t; }); /* 줄기마다 처음 쓴 글 */ (L || []).forEach(function (y) { if (/^\s*(auto\s*reply|자동\s*(응답|회신))/i.test(String(y.sj || ''))) return; var a = who(y.f); if (!a) return; var j = re.test(String(y.sj || '')), x = re.test(String(y.x || '').slice(0, 400)); if (!j && !x) return; if (T && T.length && !T.some(function (w) { return (String(y.sj || '') + ' ' + String(y.x || '').slice(0, 600)).toLowerCase().indexOf(w) >= 0; })) return; var k = String(a.email).toLowerCase(), p = P[k] = P[k] || { a: a, n: 0, s: 0, o: 0, H: {}, t: 0, sj: '' }, h = th(y.sj); p.n++; if (!p.H[h]) { p.H[h] = 1; if (j) { p.s++; if (y.t === F[h]) p.o++; } } if (y.t > p.t) { p.t = y.t; p.sj = y.sj; } });
        return Object.keys(P).map(function (k) { return P[k]; }).filter(function (p) { return p.n > 1; }).map(function (p) { p.v = p.o * 4 + p.s * 2 + Math.min(p.n, 12) / 2; return p; }).sort(function (x, y) { return y.v - x.v || y.t - x.t; });   /* 답장 수보다 그 일로 먼저 글을 낸 분 */
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.whoDoes9 = whoDoes9; module.exports.whoRank9 = whoRank9; return; }
    var A9 = null, md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    root._qaWhoDoes9 = async function (q) {
        var a = A9; A9 = null; if (!a) return null; var old = async function () { return a.old && a.old.direct && typeof root[a.old.direct] === 'function' ? await root[a.old.direct](a.old.q || q) : null; }, B = ((root.tabData || {}).addressBook) || []; try { if (!B.length) B = JSON.parse(root.localStorage.getItem('gantt_address_book_shared') || '[]') || []; B = Array.isArray(B) ? B : B.rows || []; } catch (e) { B = []; }
        B = B.filter(function (x) { return x && x.name && /@([\w-]+\.)*kortek\.(co\.kr|vn|com)$/i.test(String(x.email || '').trim()); }); var I = {}, N = {}, me = String(root._appUserKey || root._nasAccount || '').toLowerCase(); B.forEach(function (x) { I[String(x.email).split('@')[0].toLowerCase()] = x; (N[x.name] = N[x.name] || []).push(x); });
        var who = function (f) { var m = /([\w.\-]+)@([\w.\-]+)/.exec(String(f)), x = null; if (m) x = /kortek/i.test(m[2]) ? I[m[1].toLowerCase()] : null; else { var n = String(f || '').replace(/["']/g, '').trim(); x = N[n] && N[n].length === 1 ? N[n][0] : null; } return x && String(x.email).split('@')[0].toLowerCase() !== me && x.name !== x.dept ? x : null; };
        var L = []; try { L = (await root._qaWorkL9(new Date().setHours(0, 0, 0, 0) - 100 * 864e5)) || []; } catch (e) { L = []; } var p = root._qaIsProjWord && root._qaIsProjWord(q) && root._qaProjStr9 ? String(root._qaProjStr9(root._qaNorm ? root._qaNorm(String(q)) : q) || '').toLowerCase().split(/\s+/).filter(function (x) { return x.length > 3; }) : [], R = p.length ? whoRank9(L, a.re, who, p) : [], all = R.length < 2; if (all) R = whoRank9(L, a.re, who, null); if (!R.length) return old();
        var myd = (I[me] || {}).dept || '', out = R.filter(function (x) { return x.a.dept !== myd; }).slice(0, 3), inn = R.filter(function (x) { return x.a.dept === myd; }).slice(0, 2), top = out[0] && (!inn[0] || out[0].v >= inn[0].v * 0.8) ? out[0] : inn[0] || out[0], aw = []; try { aw = (await root._qaAwayBook9(true)) || []; } catch (e) { aw = []; }
        var t0 = new Date().setHours(0, 0, 0, 0), away = function (x) { var h = aw.filter(function (z) { return String(z.e || '').split('@')[0].toLowerCase() === String(x.a.email).split('@')[0].toLowerCase() && z.b + 864e5 > t0 && z.a < t0 + 7 * 864e5; }).sort(function (y, z) { return y.a - z.a; })[0]; return h ? ' · ✈️ ' + md(h.a + 36e5) + '~' + md(h.b + 36e5) + ' ' + (h.w || '자리 비움') : ''; }, row = function (x) { return '- **' + x.a.name + '**' + (x.a.title ? ' ' + x.a.title : '') + (x.a.dept ? ' (' + x.a.dept + ')' : '') + ' — ' + x.n + '통, 마지막 ' + md(x.t) + ' "' + String(x.sj || '').replace(/\s+/g, ' ').replace(/^((re|fw|fwd)\s*:\s*)+/i, '').slice(0, 50) + '"' + away(x); };
        return '🔖 🙋 **' + a.k + ' 일은 ' + top.a.name + ' 님' + (top.a.dept ? '(' + top.a.dept + ')' : '') + '께 먼저 물어보시면 됩니다**' + (away(top) ? '\n\n다만' + away(top).replace(' · ✈️', '') + '입니다. 급하면 다음 분께 물어보세요.' : '') + '\n\n' + (out.length ? '**다른 부서**\n' + out.map(row).join('\n') : '') + (inn.length ? (out.length ? '\n\n' : '') + '**우리 팀**\n' + inn.map(row).join('\n') : '') + '\n\n담당으로 정해 적어 둔 곳이 있는 것은 아니고, 최근 100일 ' + (p.length && !all ? '이 제품의 ' : '') + a.k + ' 메일을 먼저 내거나 많이 쓴 순서입니다.' + (p.length && all ? ' 이 제품만으로는 메일이 적어 전체로 봤습니다.' : '');
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments), a = null; try { a = whoDoes9(q); } catch (e) { a = null; } if (a && root._qaWorkL9 && !(r && r.then)) { a.old = r; A9 = a; return { direct: '_qaWhoDoes9', q: String(q) }; } return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return whoDoes9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔬 "밝기 얼마로 나왔어" · "균일도 몇 퍼센트야"(2026-12-31) — 앱에 광학 측정 이력(Sample Report)이 있는데도 측정값이 없다고 했다.
 *  이력을 코드가 모델·회차마다 줄여 AI 재료(js/142)와 고객 사양 답 뒤에 붙인다. 기준과 잰 값을 섞지 않는다 */
(function (root) {
    var optAsk9 = function (q) { return /밝기|휘도|균일도|색\s*재현|색\s*좌표|광학|uniformity|gamut|\bnits?\b/i.test(String(q || '')); };
    /** 측정 줄 L → {n, 글}. 같은 바코드는 한 번(값이 많은 줄) */
    var optSum9 = function (L) {
        var M = {}, full = function (l) { return ['lv', 'x', 'y', 'gamutPct', 'maxPwmLv'].filter(function (k) { return num(l[k]); }).length + pts(l).length; }, num = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) && n > 0 ? n : 0; }, pts = function (l) { return (l.points || []).map(num).filter(Boolean); };
        (L || []).forEach(function (l, i) { if (!l) return; var k = l.barcode || l.label || '#' + i; if (!M[k] || full(l) > full(M[k])) M[k] = l; }); var A = Object.keys(M).map(function (k) { return M[k]; }).filter(full); if (!A.length) return null;
        var rg = function (k, d) { var V = A.map(function (l) { return num(l[k]); }).filter(Boolean); if (!V.length) return null; var a = Math.min.apply(null, V).toFixed(d), b = Math.max.apply(null, V).toFixed(d); return { t: a === b ? a : a + '~' + b, n: V.length }; }, of = function (r) { return r.n < A.length ? ' (' + r.n + '대)' : ''; };
        var U = A.map(pts).filter(function (p) { return p.length === 9; }).map(function (p) { return Math.min.apply(null, p) / Math.max.apply(null, p) * 100; }), lv = rg('lv', 0), gm = rg('gamutPct', 1), mx = rg('maxPwmLv', 0), x = rg('x', 4), y = rg('y', 4), D = A.map(function (l) { return String(l.startTime || '').slice(0, 10).replace(/\./g, '-'); }).filter(Boolean).sort(), o = [];
        if (lv) o.push('색을 맞춘 뒤 밝기 ' + lv.t + ' nit' + of(lv)); if (mx) o.push('최대로 켰을 때 ' + mx.t + ' nit' + of(mx)); if (U.length) o.push('9점 균일도 ' + U.map(function (v) { return v.toFixed(0) + '%'; }).slice(0, 5).join(', ') + ' (' + U.length + '대)'); if (gm) o.push('색재현율 ' + gm.t + '%' + of(gm)); if (x && y) o.push('색좌표 x ' + x.t + ', y ' + y.t + of(x));
        return { n: A.length, keys: Object.keys(M), t: A.length + '대' + (D.length ? '(' + (D[0] === D[D.length - 1] ? D[0] : D[0] + '~' + D[D.length - 1]) + ')' : '') + ' — ' + o.join(' · ') };
    };
    /** 프로젝트 문서 D → 회차·모델마다 한 줄 */
    var optRows9 = function (D) {
        var R = []; Object.keys(D || {}).forEach(function (k) { var m = /^sample-report(?:@([^#]*))?(?:#(.*))?$/.exec(k), s = m && optSum9(D[k] && D[k].opticalLogs); if (s) R.push({ r: m[1] || '', u: m[2] || '', n: s.n, keys: s.keys, t: s.t }); });
        return R.map(function (x) { return '- ' + [x.r, x.u].filter(Boolean).join(' ') + (x.u ? '' : ' (모델을 나눠 적지 않은 기록' + (R.some(function (y) { return y.u && y.r === x.r && y.keys.some(function (z) { return x.keys.indexOf(z) >= 0; }); }) ? ', 위아래 모델별 기록과 겹침' : '') + ')') + ': ' + x.t; });
    };
    /** 화면 이름의 짧은 조각(예: 고객>P32>아래 의 P32)을 파일 이름의 제품 이름으로. L = 색인 줄. 두 프로젝트에 나오면 안 바꾼다 */
    var alias9 = function (q, L) {
        var M = {}; (L || []).forEach(function (e) { var md = String((e && e.model) || '').trim(); if (!md || /\s/.test(md)) return; ((e.keywords || []).filter(function (k) { return /^[^>]{1,20}(>[^>]{1,20}){1,3}$/.test(String(k)); })).forEach(function (k) { String(k).split('>').forEach(function (z) { z = z.trim().toUpperCase(); if (!/^[A-Z]{1,3}\d{2,3}$/.test(z) || z === md.toUpperCase()) return; M[z] = M[z] && M[z] !== md ? '-' : md; }); }); });
        return String(q || '').replace(/(^|[^A-Za-z0-9])([A-Za-z]{1,3}\d{2,3})(?![A-Za-z0-9\-])/g, function (a, b, c) { var t = M[c.toUpperCase()]; return t && t !== '-' ? b + t : a; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.alias9 = alias9; module.exports.optAsk9 = optAsk9; module.exports.optSum9 = optSum9; module.exports.optRows9 = optRows9; return; }
    root._qaAlias9 = function (q) { var D = (root._projectIndexCache || {}).data; return alias9(q, Array.isArray(D) ? D : (D && D.projects) || []); };
    /** 물은 프로젝트(없으면 연 것)의 측정 이력 → {f, L} | null */
    var optOf9 = async function (q) {
        var bare = function (f) { return String(f || '').replace(/\.json$/i, ''); }, m = null; try { m = await root._qaProjMentioned(q); } catch (e) { m = null; } var E = ((m && m.entries) || []).map(function (e) { return bare(e.file_name); }), F = E.length ? E : [bare(root.currentDriveFileName)], g = await root._qaSourcesFor('모든 프로젝트 업무'), o = [];
        ((g && g.srcs) || []).forEach(function (s) { if (F.indexOf(bare(s.file)) < 0) return; optRows9(((s.open ? root.tabData : s.td) || {}).documents).forEach(function (l) { o.push((F.length > 1 ? l.replace(/^- /, '- ' + bare(s.file) + ' ') : l)); }); }); return { f: F, L: o };
    };
    root._qaOptEv9 = async function (q) {
        q = String(q || '').split(' — ')[0]; if (!optAsk9(q)) return ''; var r = await optOf9(q); if (!r || !r.L.length) return '';
        return '\n\n[앱에 저장된 광학 측정 이력 — Sample Report 에 올린 측정 리포트를 앱이 줄인 것. 실제로 잰 값이다. 어느 회차, 어느 모델인지 함께 적고, 메일에 적힌 다른 측정값(온도별 등)과는 나눠 적는다. 여기 있는 모델을 두고 측정값이 없다고 하지 않는다. 모델을 나눠 적지 않은 기록은 어느 모델 것이라고 하지 않는다. "색을 맞춘 뒤 밝기" 는 색을 맞추느라 밝기를 줄인 상태라, 고객 사양보다 낮다고 해서 미달이라고 하지 않는다. 밝기를 물었으면 메일에 뒤에 잰 값(온도별, 다른 모델)이 더 있는지 "휘도 측정" 으로도 찾아 함께 적는다]\n' + r.f.join(', ') + '\n' + r.L.slice(0, 12).join('\n');
    };
    var so = root._qaSpecOne; if (typeof so === 'function') root._qaSpecOne = async function (q) {   /* 잰 값을 물었는데 기준만 답하던 것 */
        var a = await so.apply(this, arguments); if (typeof a !== 'string' || !optAsk9(q) || !/나왔|나와|실제|측정|쟀|재\s*(봤|보니|니|봐)/.test(String(q))) return a; var r = null; try { r = await optOf9(q); } catch (e) { r = null; }
        return a + '\n\n' + (r && r.L.length ? '**실제로 잰 값** (Sample Report 광학 측정 이력)\n' + r.L.slice(0, 8).join('\n') : '위 값은 **기준**입니다. 실제로 잰 값은 앱의 Sample Report 에 아직 없습니다.');
    };
})(typeof window !== 'undefined' ? window : globalThis);

/** 📄 "개발발의서에 환율 얼마로 적었어" · "모델명세서에 누설전류 뭐라고 돼 있어"(2026-12-31) — 문서 칸을 읽는 길이 없어 메일 첨부 목록이나 웹에서 찾은 답이 나왔다.
 *  열린 프로젝트의 지금 모델은 화면·엑셀과 같은 목록(_docToAoa)에서, 다른 모델·프로젝트는 사람이 적은 칸에서 그 줄만 집는다. AI 0회 */
(function (root) {
    root.QA_DOC_SYN9 = root.QA_DOC_SYN9 || [/누설\s*전류|leakage/i, /내전압|하이팟|hi-?pot/i, /정전기|\bESD\b/i, /전원|정격|power|rating/i, /인증|cert/i, /밝기|휘도|brightness/i, /명암비|contrast/i, /색온도|color\s*temp/i, /펌웨어|firmware|f\/w|\bfw\b/i, /패널|panel/i, /터치|touch/i, /해상도|resolution|number of pixel/i, /균일도|uniformity/i, /수명|life/i, /커넥터|connector/i, /생산지|원산지|made in/i, /시야각|viewing/i, /온도|temperature/i, /판매가|판가|price/i, /수량|수요량|qty/i, /품번|파트\s*넘버|\bP\/?N\b|part\s*n/i, /컨버터|converter/i, /목적|용도|purpose/i, /핀\s*(배열|배치|맵)|pin\s*(map|assign)/i];
    var FORM9 = [['model-spec', '모델명세서', /모델\s*명세서|제품\s*규격서/], ['label-spec', '라벨사양서', /라벨\s*사양서/], ['product-spec', '제품 사양서', /제품\s*사양서|product\s*spec/i], ['dev-proposal', '개발발의서', /개발\s*발의서|(^|\s)발의서/], ['design-input', '설계입력기준서', /설계\s*입력\s*(기준서)?/], ['stage-dr', 'DR/DVR 발표자료', /(\bDR\b|\bDVR\b)\s*(발표)?\s*자료/i]];
    /** 묻는 문서와 찾을 낱말 → {id, lb, w: [정규식]} | null. names = 빼야 할 제품 이름 */
    var docAsk9 = function (q, names) {
        var s = String(q || '').trim(), f = FORM9.filter(function (x) { return x[2].test(s); })[0]; if (!f || s.length > 60) return null;
        if (!/뭐|무엇|얼마|몇|적었|적혀|적힌|적어\s*(놨|뒀|둔)|돼\s*있|되어\s*있|누구|어디|있어|있나/.test(s) || /써\s*줘|만들|작성|리비전|누가|안\s*쓴|다\s*썼|어디까지|퍼센트|보내|올려|올린|첨부|메일|열어|바꿔|바뀐|고쳐|언제|비교|빈\s*칸|빠진|채워|채울|파일|#G|결재|기안|엑셀|찾아/.test(s)) return null;
        var W = words9(s.replace(f[2], ' '), names); return W.length ? { id: f[0], lb: f[1], w: W } : null;
    };
    /** 물음 → 찾을 낱말 정규식(제품·모델 이름과 묻는 말은 뺀다) */
    var words9 = function (s, names) {
        var t = ' ' + s + ' '; (names || []).forEach(function (n) { if (n && n.length > 1) t = t.split(n).join(' '); }); t = t.replace(/(^|\s)(MVD|TVD|TPR|PTD)(?=\s|[가-힣])/gi, ' ');
        var W = t.split(/[\s,?!.]+/).map(function (w) { return w.replace(/(이라고|라고|으로|에는|에서|에|은|는|이|가|을|를|로|도|의)$/, ''); }).filter(function (w) { return w.length > 1 && !/^(뭐|무엇|얼마|몇|적|돼|되어|있|누구|어디|알려|보여|지금|우리|여기|거기|안|값|내용|칸|프로젝트|제품|모델|했|줘|좀|혹시|언제|있|올린|올려|어떤|무슨)/.test(w); });
        return W.slice(0, 4).map(function (w) { var y = root.QA_DOC_SYN9.filter(function (z) { return z.test(w); })[0]; return y || new RegExp(w.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'), 'i'); });
    };
    /** 문서 줄 R(각 줄 = 칸 배열, R.__kinds 있으면 줄 종류) 에서 낱말이 가장 많이 든 줄 → [{h: 구역, l: 이름, v: 글}] */
    var docHit9 = function (R, W) {
        var K = R.__kinds || [], h = '', H = null, up = ['', ''], O = [], best = 0; (R || []).forEach(function (r, i) {
            var k = K[i] || (r.length === 1 ? 'sect' : 'kv'), c = r.map(function (x) { return String(x == null ? '' : x).replace(/<[^>]+>/g, ' ').trim(); }); if (i === 0 || k === 'title' || k === 'subtitle') return; if (!c.join('')) { return; } if (r.length === 1 || /sect/.test(k)) { h = c[0]; H = null; up = ['', '']; return; } if (/head/.test(k)) { H = c; return; }
            var l, v; if (H && c.length > 2) { [0, 1].forEach(function (j) { if (H[0] === 'NO' ? c[j + 1] : c[j]) { if (!j && up[0] !== (H[0] === 'NO' ? c[1] : c[0])) up[1] = ''; up[j] = H[0] === 'NO' ? c[j + 1] : c[j]; } }); var b = H[0] === 'NO' ? 1 : 0; l = [c[b] || (c[b + 1] ? up[0] : ''), c[b + 1]].filter(Boolean).slice(0, 2).join(' ▸ '); v = c.map(function (x, j) { return x && j > b + (c.length - b > 2 ? 1 : 0) ? (H[j] ? H[j] + ' ' : '') + x : ''; }).filter(Boolean).join(' · '); } else { l = c[0]; v = c.slice(1).filter(Boolean).join(' · '); }
            if (!v) return; var n = W.filter(function (w) { return w.test(l); }).length * 2 + W.filter(function (w) { return !w.test(l) && w.test(v); }).length; if (n) { best = Math.max(best, n); O.push({ h: h, l: l, v: v, n: n }); }
        }); return O.filter(function (o) { return o.n === best; });
    };
    /** 개요의 글 칸과 프로젝트 설정 → 줄. 사람 연락처 같은 것은 넣지 않는다 */
    var sumRows9 = function (td, meta) {
        var S = (td && td.summary) || {}, M = meta || {}, o = [['']], a = function (l, v) { v = Array.isArray(v) ? v.filter(Boolean).join(', ') : v; if (typeof v === 'string' && v.trim()) o.push([l, v]); };
        a('개발 목적(적용 목적)', S.purpose); a('연간 수요량(수량)', S.volume); a('목표 양산 일정(시점)', S.mpDate); a('추진 배경', S.background); a('메일 매칭 키워드', M.메일키워드); a('메일 제외 키워드', M.메일제외키워드); a('프로젝트 코드', M.프로젝트코드); a('비교표에 올린 패널', ((td && td.panelCompare) || {}).selectedModels); return o;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.docAsk9 = docAsk9; module.exports.docHit9 = docHit9; module.exports.sumRows9 = sumRows9; module.exports.words9 = words9; return; }
    /* 예전 서식에만 있던 칸 — 값은 남아 있지만 지금 화면에는 안 보인다 */
    root.QA_DOC_OLD9 = root.QA_DOC_OLD9 || { elecLeakage: 'Leakage Current', elecHipot: 'Hi-Pot Test', elecPower: 'Power rating', elecCert: 'Certification', elecCertNote: 'Certification 비고', elecEsdAir: 'ESD (Air)', elecEsdContact: 'ESD (Contact)' };
    var lab9 = function () { var M = {}, w = function (x, d) { if (!x || d > 8) return; if (Array.isArray(x)) { x.forEach(function (y) { w(y, d + 1); }); return; } if (typeof x !== 'object') return; if (x.key && x.label && typeof x.label === 'string') M[x.key] = x.label; Object.keys(x).forEach(function (k) { if (typeof x[k] === 'object' && !(x[k] instanceof RegExp)) w(x[k], d + 1); }); }; (root.DOC_FORMS || []).forEach(function (f) { try { w(f.sections, 0); } catch (e) { /* 이름표 없이 열쇠로 */ } }); return M; };
    var raw9 = function (td, id, u) {   /* 사람이 적은 칸만 → [{u, R}] 모델마다 */
        var D = (td && td.documents) || {}, L = lab9(), O = {}; Object.keys(D).forEach(function (k) { var m = /^([a-z\-]+)(?:@([^#]+))?(?:#(.*))?$/.exec(k); if (!m || m[1] !== id || (u && m[3] !== u)) return; var B = [D[k]], V = D[k].revisions || {}; Object.keys(V).sort().forEach(function (r) { B.push(V[r]); }); B.forEach(function (b) { Object.keys((b && b.fields) || {}).forEach(function (x) { var v = b.fields[x]; if (typeof v !== 'string' || !v.trim()) return; var n = [m[2], m[3]].filter(Boolean).join(' '); var t = root.QA_DOC_OLD9[x] ? root.QA_DOC_OLD9[x] + ' (예전에 적은 칸, 지금 화면에는 안 보임)' : L[x] || (/^[a-z][A-Za-z0-9_.]*$/.test(x) ? '' : x.replace(/\|/g, ' ')); if (!t) return; (O[n] = O[n] || {})[t] = v; }); }); });
        return Object.keys(O).map(function (n) { return { u: n, R: [['']].concat(Object.keys(O[n]).map(function (x) { return [x, O[n][x]]; })) }; });
    };
    var bare = function (f) { return String(f || '').replace(/\.json$/i, ''); }, names9 = function (q) { var D = (root._projectIndexCache || {}).data, L = Array.isArray(D) ? D : (D && D.projects) || [], o = [], n = root._qaNorm ? root._qaNorm(q) : q; L.forEach(function (e) { bare(e.file_name).split(/[_\s]+/).concat((e.keywords || []).join('>').split('>')).forEach(function (w) { w = String(w).trim(); if (w.length > 1 && w.length < 20 && !/^[가-힣]+$/.test(w)) { if (q.indexOf(w) >= 0) o.push(w); } }); }); q.split(/\s+/).forEach(function (w) { if (n !== q && n.indexOf(w) < 0) o.push(w); }); return o.sort(function (a, b) { return b.length - a.length; }); };
    var A9 = null; root._qaDocVal9 = async function (q) {
        var a = A9; A9 = null; if (!a) return null; var old = async function () { return a.old && a.old.direct && typeof root[a.old.direct] === 'function' ? await root[a.old.direct](a.old.q || q) : null; }, q1 = root._qaAlias9 ? root._qaAlias9(q) : q, m = null; try { m = await root._qaProjMentioned(q1); } catch (e) { m = null; } var E = (m && m.entries) || [], f = E.length ? bare(E[0].file_name) : bare(root.currentDriveFileName), open = f === bare(root.currentDriveFileName), u = (/(^|[^A-Za-z])(MVD|TVD|TPR|PTD)(?![A-Za-z])/i.exec(q) || [])[2] || '', au = String(root.mcActiveUnit || ''), P = []; u = u.toUpperCase();
        if (open && root._docToAoa && (!u || u === au)) { try { P.push({ u: au, R: root._docToAoa(a.id), all: 1 }); } catch (e) { P = []; } }
        var g = await root._qaSourcesFor('모든 프로젝트 업무'), s = ((g && g.srcs) || []).filter(function (x) { return bare(x.file) === f; })[0]; var h0 = P[0] ? docHit9(P[0].R, a.w).length : 0; raw9(s ? (s.open ? root.tabData : s.td) : null, a.id, u).forEach(function (x) { if (!(h0 && x.u === P[0].u)) P.push(x); });
        var out = [], cut = function (v) { v = String(v); if (v.length > 320) { var L = v.split(/\n/).filter(function (z) { return a.w.some(function (w) { return w.test(z); }); }); v = L.length ? L.join(' / ') : v; } return v.replace(/\s*\n\s*/g, ' / ').slice(0, 320); }; P.forEach(function (p) { var H = docHit9(p.R, a.w); if (H.length) out.push((P.length > 1 || p.u ? '**' + (p.u || '공통') + '**\n' : '') + H.slice(0, 6).map(function (h) { return '- ' + h.l + ': **' + cut(h.v) + '**' + (h.h ? ' (' + h.h.replace(/^#\s*/, '') + ')' : ''); }).join('\n') + (H.length > 6 ? '\n- 그 밖에 ' + (H.length - 6) + '줄' : '')); });
        if (!out.length) return old(); return '🔖 📄 **' + f + ' ' + a.lb + '에 적힌 것**\n\n' + out.slice(0, 5).join('\n\n') + '\n\n문서 화면의 칸을 그대로 옮겼습니다.' + (P[0] && P[0].all && !u ? ' ' + (au ? au + ' 말고 ' : '') + '다른 모델은 사람이 직접 적은 칸만 봅니다.' : P[0] && !P[0].all ? ' 사람이 직접 적은 칸만 봤습니다.' : '');
    };
    /** AI 재료 — 문서를 안 대고 물어도 문서 칸 이름이 물음에 그대로 있으면(예: 과제등급) 그 값을 준다 */
    root._qaDocEv9 = async function (q) {
        q = String(q || '').split(' — ')[0]; if (!q || q.length > 80 || /써\s*줘|초안/.test(q)) return ''; var z = q.replace(/\s/g, ''), m = null; try { m = await root._qaProjMentioned(root._qaAlias9 ? root._qaAlias9(q) : q); } catch (e) { m = null; } var E = (m && m.entries) || [], f = E.length ? bare(E[0].file_name) : bare(root.currentDriveFileName), g = await root._qaSourcesFor('모든 프로젝트 업무'), s = ((g && g.srcs) || []).filter(function (x) { return bare(x.file) === f; })[0], o = []; if (!s) return '';
        FORM9.forEach(function (F) { raw9(s.open ? root.tabData : s.td, F[0], '').forEach(function (x) { x.R.slice(1).forEach(function (r) { var l = String(r[0]).replace(/\s/g, ''); if (/[가-힣]{4,}/.test(l) && z.indexOf(l) >= 0) o.push('- ' + F[1] + (x.u ? ' ' + x.u : '') + ' ▸ ' + r[0] + ': ' + String(r[1]).slice(0, 300)); }); }); });
        if (!/메일\s*(써|보내|왔|온)|누가|왜/.test(q)) { var W = words9(q.replace(/[?？]/g, ' '), names9(q)), td = s.open ? root.tabData : s.td, add = function (n, R) { var H = docHit9(R, W); if (!H.length || (W.length > 1 && !W.filter(function (w) { return w.test(H[0].l + ' ' + H[0].v); })[1])) return; H.slice(0, 6).forEach(function (h) { o.push('- ' + n + ' ▸ ' + (h.h ? h.h + ' ▸ ' : '') + h.l + ': ' + h.v.replace(/\s*\n\s*/g, ' / ').slice(0, 300)); }); };
            if (W.length) { add('프로젝트 개요', sumRows9(td, s.meta)); if (s.open && root._docToAoa && /커넥터|단자|핀|컨버터|보드|OSD|패널|터치|전원|펌웨어/i.test(q)) { try { add('제품 사양서 ' + (root.mcActiveUnit || ''), root._docToAoa('product-spec')); } catch (e) { /* 문서 없이 */ } } } }
        return o.length ? '\n\n[이 프로젝트의 개요와 문서에 적힌 칸 — 앱이 그대로 옮겼다. 어느 문서인지 함께 적는다. 여기 값이 있는데 없다고 하지 않는다]\n' + f + '\n' + o.slice(0, 14).join('\n') : '';
    };
    var ask = function (q) { return docAsk9(q, names9(String(q || ''))); }, o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments), a = null; try { a = ask(q); } catch (e) { a = null; } if (a && root._docToAoa && !(r && r.then)) { a.old = r; A9 = a; return { direct: '_qaDocVal9', q: String(q) }; } return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { var a = null; try { a = ask(q); } catch (e) { a = null; } return a ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🗂 "부품배치에 올린 도면 뭐 있어" · "블록 다이어그램 그려 놨어"(2026-12-31) — 앱에 올린 자료를 두고 메일 첨부를 찾아 주던 것. 기구뷰어 자료와 문서의 블록 다이어그램 칸을 그대로 센다. AI 0회 */
(function (root) {
    var viewAsk9 = function (q) {
        var s = String(q || '').trim(); if (!s || s.length > 45 || !/뭐|있어|있나|있지|목록|몇|그려\s*(놨|뒀|져)|그렸/.test(s) || /써\s*줘|메일|보내|받은|열어|그려\s*줘|만들|왜|어떻게|누가|핀|찍|누락|코드|\d{6}/.test(s)) return null;
        if (/블록\s*다이어그램|block\s*diagram/i.test(s)) return 'block'; return /부품\s*배치|기구\s*뷰어|도면\s*뷰어/.test(s) && /도면|자료|파일|3D|그림|올린|올려/i.test(s) ? 'place' : null;
    };
    var CAT9 = { photo: '사진', drawing: '도면', explode: '분해도', model3d: '3D', cad2d: '2D 도면', etc: '기타' };
    /** td → [글 줄]. k = place | block */
    var viewList9 = function (td, k, lab) {
        var o = [], P = (td && td.bomPlacementByUnit) || {}, D = (td && td.documents) || {}; if (k === 'place') { Object.keys(P).forEach(function (u) { var L = (P[u] && P[u].sheets) || []; if (!L.length) return; var C = {}; L.forEach(function (x) { var n = x.name || x.title || '이름 없음', c = CAT9[x.cat] || x.cat || '기타'; C[c] = C[c] || {}; C[c][n] = (C[c][n] || 0) + 1; }); o.push('**' + (u && u !== '_' ? u : '공통') + '** ' + L.length + '개\n' + Object.keys(C).map(function (c) { return '- ' + c + ': ' + Object.keys(C[c]).slice(0, 8).map(function (n) { return n + (C[c][n] > 1 ? ' (' + C[c][n] + '장)' : ''); }).join(' · '); }).join('\n')); }); return o; }
        var H = {}; Object.keys(D).forEach(function (key) { var m = /^([a-z\-]+)(?:@([^#]+))?(?:#(.*))?$/.exec(key); if (!m) return; [D[key]].concat(Object.keys(D[key].revisions || {}).map(function (r) { return D[key].revisions[r]; })).forEach(function (b) { Object.keys((b && b.att) || {}).forEach(function (a) { if (!/block/i.test(a) || !Array.isArray(b.att[a])) return; b.att[a].forEach(function (f) { var id = key + (f.name || ''); if (H[id]) return; H[id] = 1; o.push('- ' + (lab[m[1]] || m[1]) + (m[2] ? ' ' + m[2] : '') + (m[3] ? ' ' + m[3] : '') + ': ' + (f.diagram ? '앱에서 그린 다이어그램 1장 (고칠 수 있음)' : '올린 그림 1장')); }); }); }); }); return o;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.viewAsk9 = viewAsk9; module.exports.viewList9 = viewList9; return; }
    root._qaViewFiles9 = async function (q) {
        var k = viewAsk9(q); if (!k) return null; var bare = function (f) { return String(f || '').replace(/\.json$/i, ''); }, m = null; try { m = await root._qaProjMentioned(root._qaAlias9 ? root._qaAlias9(q) : q); } catch (e) { m = null; } var E = (m && m.entries) || [], f = E.length ? bare(E[0].file_name) : bare(root.currentDriveFileName), g = await root._qaSourcesFor('모든 프로젝트 업무'), s = ((g && g.srcs) || []).filter(function (x) { return bare(x.file) === f; })[0]; if (!s) return null;
        var lab = {}; (root.DOC_FORMS || []).forEach(function (x) { lab[x.id] = x.label; }); var L = viewList9(s.open ? root.tabData : s.td, k, lab), nm = k === 'block' ? '블록 다이어그램' : '기구뷰어(부품배치) 자료';
        return '🔖 🗂 **' + f + ' ' + nm + (L.length ? '**\n\n' + L.join(k === 'block' ? '\n' : '\n\n') + '\n\n' + (k === 'block' ? '문서 화면의 그 문서에서 보고 고칠 수 있습니다.' : '하단의 기구뷰어 칩에서 열어 볼 수 있습니다.') : '은(는) 앱에 아직 없습니다**\n\n메일로 받은 파일은 "' + (k === 'block' ? '블록 다이어그램' : '도면') + ' 파일 찾아줘" 로 찾을 수 있습니다.');
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { return viewAsk9(q) ? { direct: '_qaViewFiles9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return viewAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔤 한글로 소리 나는 대로 말한 프로젝트 이름(2026-12-31) — 이름표에 없는 이름은 못 알아듣고 열린 프로젝트로 답했다.
 *  색인의 파일 이름과 자음 뼈대를 맞춘다. 두 낱말 이상인 이름이 모두 맞을 때만 바꾼다(한 낱말은 우연히 맞는다) */
(function (root) {
    var IN = ['K', 'K', 'N', 'T', 'T', 'R', 'M', 'B', 'B', 'S', 'S', '', 'J', 'J', 'J', 'K', 'T', 'P', ''], FI = { 1: 'K', 4: 'N', 7: 'T', 8: 'R', 16: 'M', 17: 'P', 19: 'S', 21: 'N' };
    var koBone = function (w) { return String(w).replace(/[가-힣]/g, function (c) { var n = c.charCodeAt(0) - 0xAC00; return IN[Math.floor(n / 588)] + (FI[n % 28] || ''); }); };
    var enBone = function (w) { return String(w).toUpperCase().replace(/([A-Z])\1/g, '$1').replace(/C(?=[EIY])/g, 'S').replace(/PH|F/g, 'P').replace(/[CQG]/g, 'K').replace(/X/g, 'KS').replace(/V/g, 'B').replace(/L/g, 'R').replace(/D/g, 'T').replace(/Z/g, 'J').replace(/[AEIOUYWH]/g, ''); };
    /** q 의 낱말들이 어느 프로젝트 이름과 소리로 맞으면 그 영문 이름으로. L = 색인 줄 */
    var phon9 = function (q, L) {
        var W = String(q || '').split(/(\s+)/), wi = []; W.forEach(function (w, i) { if (i % 2 === 0 && w) wi.push(i); }); if (wi.length < 2) return String(q || '');
        for (var k = 0; k < (L || []).length; k++) {
            var T = String((L[k] && L[k].file_name) || '').replace(/\.json$/i, '').split('_').slice(1).join(' ').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[\s,+]+/).filter(function (w) { return /^[A-Za-z]+$/.test(w); }); if (T.length < 2 || T.length > 3 || T.map(enBone).join('').length < 3) continue;
            for (var i = 0; i + T.length <= wi.length; i++) {
                var ko = 0, ok = T.every(function (t, j) { var w = W[wi[i + j]], last = j === T.length - 1, C = last ? [w, w.replace(/(은|는|이|가|의|을|를|도|에서|에)$/, '')] : [w]; return C.some(function (x) { if (!x) return false; if (x.toUpperCase() === t.toUpperCase()) return true; if (!/^[가-힣]{2,}$/.test(x) || t.length < 3 || !enBone(t) || koBone(x) !== enBone(t)) return false; ko++; return true; }); }); if (!ok || !ko) continue;
                T.forEach(function (t, j) { W[wi[i + j]] = t; }); return W.join('');
            }
        } return String(q || '');
    };
    /* 이름표(QA_NORM.names)에 있는 한글 이름을 조금 다르게 말한 것 — 자모로 풀어 둘 이내로 다르면 그 이름으로 */
    var jamo9 = function (w) { return String(w).replace(/[가-힣]/g, function (c) { var n = c.charCodeAt(0) - 0xAC00, f = n % 28; return 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[Math.floor(n / 588)] + String.fromCharCode(0x314F + Math.floor(n % 588 / 28)) + (f ? 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'[f - 1] : ''); }); };
    var dist9 = function (a, b) { var p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j; for (i = 1; i <= a.length; i++) { var q = [i]; for (j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
    var near9 = function (q, K) {
        return String(q || '').replace(/[가-힣]{4,}/g, function (w0) { var w = w0.replace(/(에서|은|는|이|가|의|을|를)$/, function (m, a, i) { return i >= 4 ? '' : m; }), a = jamo9(w), H = w.length === 4 && /(은|는|이|가|의|을|를)$/.test(w) ? [] /* 세 글자 말에 조사가 붙은 것 */ : (K || []).filter(function (k) { return k !== w && /^[가-힣]{4,}$/.test(k) && k.length === w.length && k[0].normalize('NFD')[0] === w[0].normalize('NFD')[0] && a.length >= 9 && dist9(a, jamo9(k)) <= 2; }); return H.length ? H[0] + w0.slice(w.length) : w0; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.phon9 = phon9; module.exports.near9 = near9; return; }
    var n0 = root._qaNorm; if (typeof n0 !== 'function') return; var n1 = function (q) { var r = n0.apply(this, arguments); if (typeof r !== 'string' || !/[가-힣]/.test(r) || (root._qaIsProjWord && root._qaIsProjWord(r))) return r; var nr = near9(r, Object.keys((root.QA_NORM || {}).names || {})); if (nr !== r) { var r2 = n0.call(this, nr); if (root._qaIsProjWord && root._qaIsProjWord(r2)) return r2; } var D = (root._projectIndexCache || {}).data; return phon9(r, Array.isArray(D) ? D : (D && D.projects) || []); }; Object.keys(n0).forEach(function (k) { n1[k] = n0[k]; }); root._qaNorm = n1;
})(typeof window !== 'undefined' ? window : globalThis);

/** 💤 멈췄거나 간트를 손보지 않는 프로젝트를 "119일 지남" 이라고 하던 것(2026-12-31) — 완료 처리가 없는 간트의 지난 날짜는 늦었다는 뜻이 아니다.
 *  끝낸 업무 수와 그 프로젝트만의 메일(세 곳 넘게 함께 담긴 회의록은 뺀다)을 세어 AI 재료(js/142)에 붙인다. 문턱은 데이터 */
(function (root) {
    root.QA_STALE9 = root.QA_STALE9 || { days: 60, quiet: 30, minLeaf: 15, doneLow: 0.05 };
    /** o = {leaf, done, last(마지막 고유 메일 때), n(60일 고유 메일)} → '' | 재료 글 */
    var staleSay9 = function (o, now) {
        var P = root.QA_STALE9, md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }; if (!o || o.leaf < P.minLeaf) return ''; var low = o.done / o.leaf < P.doneLow, quiet = !o.last || now - o.last > P.quiet * 864e5; if (!low) return '';
        return '업무 ' + o.leaf + '건 가운데 한 일로 닫은 것은 ' + o.done + '건뿐이다. 이 프로젝트만의 메일은 최근 ' + P.days + '일에 ' + o.n + '통' + (o.last ? ', 마지막은 ' + md(o.last) : '') + '. ' + (quiet ? '최근 한 달 이 프로젝트만의 메일이 없어 지금은 움직이지 않는 프로젝트로 보인다. 첫 줄에 그렇게 적고, 지난 마감을 늦었다거나 지연이라고 하지 말고, 다시 시작할지 담당과 확인하라고 한다.' : '간트를 완료로 닫지 않고 쓰는 프로젝트라, 지난 마감이 있어도 늦었다고 단정하지 말고 "간트에 안 닫힌 업무" 라고 한다. 실제 진행은 최근 메일로 말한다.');
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.staleSay9 = staleSay9; return; }
    root._qaStaleEv9 = async function (q) {
        q = String(q || '').split(' — ')[0]; if (!q || q.length > 80 || !/어떻게|상황|현황|진행|다음|늦|지연|할\s*일|뭐\s*(해|하)|요약|정리|위험|리스크/.test(q) || /써\s*줘|초안/.test(q)) return '';
        var bare = function (f) { return String(f || '').replace(/\.json$/i, ''); }, m = null, q1 = root._qaNorm ? root._qaNorm(q) : q; try { m = await root._qaProjMentioned(root._qaAlias9 ? root._qaAlias9(q1) : q1); } catch (e) { m = null; } var E = ((m && m.entries) || []).map(function (e) { return bare(e.file_name); }); if (!E.length || E.length > 3) return '';
        var g = await root._qaSourcesFor('모든 프로젝트 업무'), now = Date.now(), CN = {}, key = function (x) { return String(x.subject || '').replace(/^\s*((re|fw|fwd)\s*:\s*)+/i, '').slice(0, 80) + '|' + String(x.date || '').slice(0, 16); }, o = []; ((g && g.srcs) || []).forEach(function (s) { var H = {}; (s.gd || []).forEach(function (r) { if (r && r._mailRaw) H[key(r._mailRaw)] = 1; }); Object.keys(H).forEach(function (k) { CN[k] = (CN[k] || 0) + 1; }); });
        ((g && g.srcs) || []).forEach(function (s) {
            if (E.indexOf(bare(s.file)) < 0) return; var G = s.gd || [], ci = s.ci || {}, leaf = 0, done = 0, L = {}, last = 0; G.forEach(function (r, i) { if (!i || !Array.isArray(r)) return; var nx = G[i + 1]; if (!(nx && (nx._level || 0) > (r._level || 0))) { leaf++; if (/완료/.test(String(ci.status >= 0 ? r[ci.status] : ''))) done++; } var x = r._mailRaw, t = x ? Date.parse(String(x.date || '').replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d).*/, '$1T$2')) : 0; if (!x || !t || CN[key(x)] >= 3) return; if (t > last) last = t; if (now - t < root.QA_STALE9.days * 864e5) L[key(x)] = 1; });
            var t = staleSay9({ leaf: leaf, done: done, last: last, n: Object.keys(L).length }, now); if (t) o.push(bare(s.file) + ': ' + t);
        });
        return o.length ? '\n\n[간트를 얼마나 손보고 있는지 — 앱이 센 것. 지난 마감을 말하기 전에 이것부터 본다]\n' + o.join('\n') : '';
    };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔁 "K9 이번에 뭐 바뀌는 거야"(2026-12-31) — 메일에 부품 교체가 적혀 있는데 못 정하겠다고 했다. 그 프로젝트만의 메일에서 바꾸는 문장을 새것부터 AI 재료(js/142)로 */
(function (root) {
    var chgAsk9 = function (q) { q = String(q || '').split(' — ')[0]; return q.length <= 60 && /바뀌|바뀐|바꾸|변경|달라지|교체/.test(q) && /뭐|무엇|어떤|뭘|내용|정리|알려|어디까지|어떻게\s*(됐|되|돼)/.test(q) && !/써\s*줘|초안|바꿔\s*줘|왜|#G/.test(q); };
    /** 글 → 바꾸는 이야기 문장들 */
    var chgPick9 = function (t) { return String(t || '').split(/\n|(?<=[다요음함임됨])[.]\s+/).map(function (z) { return z.replace(/\s+/g, ' ').replace(/^[\s·\-*]+/, '').trim(); }).filter(function (z) { return z.length >= 10 && /변경|교체|전환|대체|바꾸|바뀌|신규\s*\(?\s*EC|\bEC\b|EOL|단종/i.test(z) && !/일정\s*변경|회의|주소\s*변경|담당자?\s*변경/.test(z); }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.chgAsk9 = chgAsk9; module.exports.chgPick9 = chgPick9; return; }
    root._qaChgEv9 = async function (q) {
        if (!chgAsk9(q)) return ''; q = String(q).split(' — ')[0]; var bare = function (f) { return String(f || '').replace(/\.json$/i, ''); }, q1 = root._qaNorm ? root._qaNorm(q) : q, m = null; try { m = await root._qaProjMentioned(root._qaAlias9 ? root._qaAlias9(q1) : q1); } catch (e) { m = null; } var E = ((m && m.entries) || []).map(function (e) { return bare(e.file_name); }); if (!E.length || E.length > 2) return '';
        var g = await root._qaSourcesFor('모든 프로젝트 업무'), CN = {}, key = function (x) { return String(x.subject || '').replace(/^\s*((re|fw|fwd)\s*:\s*)+/i, '').slice(0, 80) + '|' + String(x.date || '').slice(0, 16); }, A = [], H = {}; ((g && g.srcs) || []).forEach(function (s) { var o = {}; (s.gd || []).forEach(function (r) { if (r && r._mailRaw) o[key(r._mailRaw)] = 1; }); Object.keys(o).forEach(function (k) { CN[k] = (CN[k] || 0) + 1; }); });
        ((g && g.srcs) || []).forEach(function (s) { if (E.indexOf(bare(s.file)) < 0) return; (s.gd || []).forEach(function (r) { var x = r && r._mailRaw; if (!x || CN[key(x)] >= 4) return; var c = String((s.ci && r[s.ci.content]) || ''), y = root._mailContentParse ? root._mailContentParse(c) || {} : {}; chgPick9([y.core, x.subject].filter(Boolean).join('\n')).slice(0, 2).forEach(function (z) { var k = z.replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 40); if (H[k]) return; H[k] = 1; A.push({ t: String(x.date || '').slice(0, 10), z: z }); }); }); });
        A.sort(function (a, b) { return a.t < b.t ? 1 : -1; }); return A.length ? '\n\n[' + E.join(', ') + ' 메일에서 바뀐다고 적힌 문장 — 앱이 모든 프로젝트 파일을 읽어 새것부터 옮겼다(파일이 안 열려 있어도 읽힌다). 첫 문장에 무엇이 무엇으로 바뀌는지 한 줄로 답하고, 되풀이해서 나오는 부품을 앞에 둔다. 어디까지 왔는지 물었으면 가장 새 문장의 상태와 남은 것을 답한다. 여기 있는데 글이 없다거나 확정할 수 없다거나 파일이 안 열려 있다고 하지 않는다. 바뀐다는 문장만 고른 것이니, 누가 답을 안 했다고 여기서 단정하지 않는다]\n' + A.slice(0, 14).map(function (a) { return '- ' + a.t + ' ' + a.z.slice(0, 220); }).join('\n') : '';
    };
})(typeof window !== 'undefined' ? window : globalThis);

/** 📦 생산 일정표에 없는 제품을 "언제 나가" 로 물으면(2026-12-31) — 이미 나간 샘플이 메일에 있는데 일정이 없다고만 했다. 그 프로젝트 메일의 출하 문장을 새것부터 붙인다 */
(function (root) {
    /** 글 → 몇 대를 내보낸다·보냈다는 문장 */
    var sentPick9 = function (t) { return String(t || '').split(/\n|(?<=[다요음함임됨])[.]\s+/).map(function (z) { return z.replace(/\[[^\]]{1,12}\]/g, '').replace(/\s+/g, ' ').trim(); }).filter(function (z) { return z.length >= 10 && /출하|출고|발송|납품/.test(z) && /\d+\s*(대|개|세트|sets?|ea|units?|pcs)(?![A-Za-z])/i.test(z) && !/성적서|라벨|펌웨어|메일\s*발송|부품\s*출고/.test(z); }); };
    /** 크기가 적혔는데 모두 다른 크기면 다른 제품 이야기다 */
    var sizeOk9 = function (z, file) { var n = parseFloat((/_(\d+(?:\.\d+)?)$/.exec(String(file || '')) || [])[1]), L = String(z).match(/\d+(?:\.\d+)?(?=\s*(?:["”″]|인치|inch))/gi) || []; return !n || !L.length || L.some(function (x) { return Math.abs(parseFloat(x) - n) < 0.6; }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.sentPick9 = sentPick9; module.exports.sizeOk9 = sizeOk9; return; }
    var o = root._qaRelAns9; if (typeof o !== 'function') return; var w = async function (q) {
        var a = await o.apply(this, arguments), m = /^🔖 🏭 \*\*(\S+) 은\(는\) 생산 일정표에 없습니다/.exec(String(a || '')); if (!m) return a;
        try {
            var g = await root._qaSourcesFor('모든 프로젝트 업무'), L = [], H = {}; ((g && g.srcs) || []).forEach(function (s) { if (String(s.file || '').replace(/\.json$/i, '') !== m[1]) return; (s.gd || []).forEach(function (r) { var x = r && r._mailRaw, t = x && +new Date(String(x.date || '').replace(' ', 'T')); if (!x || !(Date.now() - t < 150 * 864e5)) return; var y = root._mailContentParse ? root._mailContentParse(String((s.ci && r[s.ci.content]) || '')) || {} : {}; sentPick9([].concat(y.core || []).join('\n')).filter(function (z) { return sizeOk9(z, m[1]); }).slice(0, 1).forEach(function (z) { var k = z.replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 40); if (H[k]) return; H[k] = 1; L.push({ t: t, z: z }); }); }); });
            if (!L.length) return a; L.sort(function (x, y) { return y.t - x.t; }); var i = String(a).indexOf('\n\n'), md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, add = '\n\n**메일에 적힌 이 제품의 출하** (새것부터)\n' + L.slice(0, 5).map(function (x) { return '- ' + md(x.t) + ' 메일: ' + (x.z.length > 170 ? x.z.slice(0, 170) + '…' : x.z); }).join('\n');
            return i < 0 ? a + add : a.slice(0, i) + add + a.slice(i);
        } catch (e) { return a; }
    }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaRelAns9 = w;
})(typeof window !== 'undefined' ? window : globalThis);

/** 🏷 고객이 부르는 다른 이름으로 물은 것(2026-12-31) — 프로젝트의 메일 키워드에 그 이름이 있는데도 못 찾았다고 했다.
 *  키워드가 "이름 크기" 꼴이고 그 크기가 프로젝트 화면 크기와 같을 때만 제품 이름으로 본다(회사·부품 이름도 키워드에 있다). "언제 나가·상황" 을 물을 때만 파일 이름으로 바꾼다. 이름은 여기 적지 않는다 — 사람이 넣은 메일 키워드가 데이터다 */
(function (root) {
    /** q, L = 색인 줄 → 바꾼 글 | q */
    var kwName9 = function (q, L) {
        var s = String(q || '').trim(), m = /^([A-Za-z가-힣][A-Za-z가-힣]{2,17}?)(?:\s*(\d+(?:\.\d+)?)\s*(?:인치|["”])?)?(?:은|는|이|가)?\s+(?=(?:지금\s*|요즘\s*|이번에?\s*)?(?:언제|상황|현황|어디까지|어떻게|몇\s*대|생산|출하|양산|일정|이슈|문제|패널|담당)\S*)/.exec(s); if (!m || s.length > 60) return String(q || '');
        var w = m[1].toUpperCase(), H = (L || []).filter(function (e) { var z0 = parseFloat((/_(\d+(?:\.\d+)?)(?:\.json)?$/.exec(String((e && e.file_name) || '')) || [])[1]); return e && !e.completed && z0 && (e.keywords || []).some(function (k) { var x = /^(\S+)\s+(\d+(?:\.\d+)?)\s*(?:인치|["”])?$/.exec(String(k).trim()); return x && x[1].toUpperCase() === w && Math.abs(parseFloat(x[2]) - z0) < 0.6; }); }); if (H.length !== 1) return String(q || '');
        if ((L || []).some(function (e) { return String((e && e.file_name) || '').toUpperCase().split(/[_\s.]+/).indexOf(w) >= 0; })) return String(q || '');   /* 이미 파일 이름에 있는 낱말 */
        var P = String(H[0].file_name || '').replace(/\.json$/i, '').split('_'), z = P.length > 2 && /^\d+(\.\d+)?$/.test(P[P.length - 1]) ? parseFloat(P.pop()) : 0, nm = P.slice(1).join(' ').trim(); if (!nm || !/[A-Za-z]{3,}/.test(nm) || m[2] && z && Math.abs(parseFloat(m[2]) - z) >= 0.6) return String(q || '');
        return nm + (z && nm.indexOf(String(Math.floor(z))) < 0 ? ' ' + (z % 1 ? z : z.toFixed(z < 10 ? 1 : 0)) : '') + ' ' + s.slice(m[0].length);
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.kwName9 = kwName9; return; }
    var n0 = root._qaNorm; if (typeof n0 !== 'function') return; var n1 = function (q) { var r = n0.apply(this, arguments); if (typeof r !== 'string') return r; var D = (root._projectIndexCache || {}).data; return kwName9(r, Array.isArray(D) ? D : (D && D.projects) || []); }; Object.keys(n0).forEach(function (k) { n1[k] = n0[k]; }); root._qaNorm = n1;
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var D = (root._projectIndexCache || {}).data, s = String(q), n = kwName9(s, Array.isArray(D) ? D : (D && D.projects) || []); if (n === s) return o.apply(this, arguments); var r = o.call(this, n); return r && !r.q ? Object.assign({}, r, { q: n }) : r || { q: n }; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** ✅ "이번 주 생산하는 거 결재 끝났어" · "1/6 에 생산하는 거 결재 됐어"(2026-12-31) — 제목에서 날짜 글자를 찾다가 결재가 없다고 했다.
 *  생산 일정표에서 그날 만드는 제품을 고르고, 결재함에서 아직 안 끝난 문서 가운데 그 제품 것을 보여 준다(AI 0회, 읽기만) */
(function (root) {
    var DAY = 864e5, md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    /** 물음 → {a, b, say} (그날들) | null */
    var prodApv9 = function (q, now) {
        var s = String(q || '').trim(); if (s.length > 45 || !/결재|설계\s*변경|승인/.test(s) || !/생산|만드는|만들|조립/.test(s) || !/끝|됐|되었|완료|남|안\s*된|다\s*났|상태|걸린|막/.test(s) || /써\s*(줘|주)|초안|메일|올려|5\d{5}/.test(s)) return null;
        var n = new Date(now), t0 = +new Date(n.getFullYear(), n.getMonth(), n.getDate()), mo = t0 - ((n.getDay() + 6) % 7) * DAY, m = /(?:^|[^\d\/])(1[0-2]|0?[1-9])\s*(?:\/|월)\s*(3[01]|[12]\d|0?[1-9])(?!\d)/.exec(s); if (m) { var t = +new Date(n.getFullYear(), m[1] - 1, +m[2]); if (t < t0 - 150 * DAY) t = +new Date(n.getFullYear() + 1, m[1] - 1, +m[2]); return { a: t, b: t, say: md(t) }; }
        return /이번\s*주/.test(s) ? { a: mo, b: mo + 6 * DAY, say: '이번 주' } : /다음\s*주/.test(s) ? { a: mo + 7 * DAY, b: mo + 13 * DAY, say: '다음 주' } : /내일/.test(s) ? { a: t0 + DAY, b: t0 + DAY, say: '내일' } : /오늘/.test(s) ? { a: t0, b: t0, say: '오늘' } : null;
    };
    /** '1/6~7' · '1/30~2/3' 가운데 그날들에 드는가. 여러 토막(메모)도 본다 */
    var inDays9 = function (v, a, b) { var y = new Date(a).getFullYear(), ok = false; String(v || '').replace(/(\d{1,2})\/(\d{1,2})(?:\s*~\s*(?:(\d{1,2})\/)?(\d{1,2}))?/g, function (z, m, d, m2, d2) { var x = +new Date(y, m - 1, +d), e = d2 ? +new Date(y, (m2 || m) - 1, +d2) : x; if (e < x) e = +new Date(y + 1, (m2 || m) - 1, +d2); if (x <= b && e >= a) ok = true; return z; }); return ok; };
    /** 문서 제목이 이 제품들 것인가. P = [{no, name}] */
    var docOf9 = function (title, P) {
        var T = String(title || ''), l = T.toLowerCase(), num = l.match(/\d+(?:\.\d+)?/g) || [], cs = T.match(/(?<!\d)5\d{5}(?!\d)/g) || []; if (cs.length) return P.some(function (p) { return cs.indexOf(p.no) >= 0; });
        return P.some(function (p) { var W = (String(p.name).toLowerCase().match(/[a-z]{5,}/g) || []), z = (/(\d+(?:\.\d+)?)\s*["”″]/.exec(p.name) || [])[1], tp = W.indexOf('topper') >= 0; W = W.filter(function (w) { return w !== 'topper'; }); if (!W.length || !W.every(function (w) { return l.indexOf(w) >= 0; }) || z && num.length && !num.some(function (x) { return Math.abs(parseFloat(x) - parseFloat(z)) < 0.6; })) return false; return /topper|토퍼|(^|[^a-z])tpr([^a-z]|$)/.test(l) === tp || !/topper|토퍼|(^|[^a-z])tpr([^a-z]|$)/.test(l); });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.prodApv9 = prodApv9; module.exports.inDays9 = inDays9; module.exports.docOf9 = docOf9; return; }
    root._qaDocOf9 = docOf9;
    /** 아직 안 끝난 결재 문서(여섯 달) [{t, title, form, who, turn, id}] | null */
    root._qaWaitDocs9 = async function () {
        try { var R = await Promise.all([6].map(async function (p) { try { return await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&limit=400&duration=' + p)).json(); } catch (e) { return null; } })), H = {}, L = [], ok = 0; R.forEach(function (j) { if (!j || !j.docs) return; ok++; j.docs.forEach(function (d) { if (H[d.id] || !/진행/.test(String(d.status || '')) || (root.PRIV_SJ && root.PRIV_SJ.test(d.title || ''))) return; H[d.id] = 1; L.push({ id: d.id, t: +new Date(d.draftedAt), title: String(d.title || '').replace(/<[^>]*>/g, '').split(' / ')[0], full: String(d.title || ''), form: String(d.formName || ''), who: String(d.drafterName || ''), turn: [].concat(d.currentUsers || []).map(function (u) { return u && u.name || u; }).join(' ').trim() }); }); }); return ok ? L.sort(function (a, b) { return b.t - a.t; }) : null; } catch (e) { return null; }
    };
    /** 내가 맡은 프로젝트의 품번 {품번: 1} */
    root._qaMyCodes9 = async function () { var C = {}, my = root.getActiveUserName ? String(root.getActiveUserName() || '') : ''; try { (((await root._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs || []).forEach(function (s) { if (!my || String((s.meta || {}).프로젝트담당자 || '').indexOf(my) < 0) return; (((s.open ? root.tabData : s.td) || {}).projectModels || []).forEach(function (m) { var c = String(m.KTKPN || '').slice(0, 6); if (/^\d{6}$/.test(c)) C[c] = 1; }); }); } catch (e) { /* 모르면 빈 채로 */ } return C; };
    root._qaProdApv9 = async function (q) {
        var A = prodApv9(q, Date.now()); if (!A) return null; var X = await Promise.all([root._qaPlanTbl9 ? root._qaPlanTbl9() : null, root._qaWaitDocs9(), root._qaMyCodes9()]), MC = X[2] || {}, anyMine = Object.keys(MC).length, T = X[0], D = X[1]; if (!T || !T.R) return null;
        var pick = function () { return Object.keys(T.R).map(function (k) { return T.R[k]; }).filter(function (p) { return !p.old && (inDays9(p.prod, A.a, A.b) || inDays9(p.note, A.a, A.b)); }); }, P = pick(), none9 = ''; if (!P.length && /주|오늘|내일/.test(A.say)) { var s9 = A.say; for (var w9 = 1; w9 < 3 && !P.length; w9++) { A = { a: A.a + 7 * DAY, b: A.b + 7 * DAY, say: s9 === '이번 주' && w9 === 1 ? '다음 주' : '그 뒤 ' + (w9 + 0) + '주' }; if (!/주/.test(s9)) A.b = A.a + 6 * DAY, A.a -= 6 * DAY; P = pick(); } if (P.length) none9 = s9 + '에는 생산이 없어 **' + A.say + '** 것을 봤습니다.\n\n'; } var src = '\n\n생산은 ' + md(T.t) + ' ' + T.w + ' 님 일정 메일, 결재는 지금 결재함에서 봤습니다. 나에게 보이는 문서만입니다.'; if (!P.length) return '🔖 ✅ **' + A.say + '에 생산이 잡힌 제품이 일정표에 없습니다.**' + src;
        if (anyMine) P.sort(function (a, b) { return (MC[a.no] ? 0 : 1) - (MC[b.no] ? 0 : 1); }); var pl = '\n\n**' + A.say + '에 만드는 것**\n' + P.map(function (p) { return '- ' + p.no + ' ' + p.name + ' · 생산 ' + p.prod + (p.note && !inDays9(p.prod, A.a, A.b) ? ' (' + p.note + ')' : '') + (anyMine && !MC[p.no] ? ' · 다른 분 제품' : ''); }).join('\n'); if (!D) return '🔖 ⚠️ **결재함을 읽지 못해 결재가 끝났는지 말씀드리지 못합니다.** 그룹웨어 로그인을 확인해 주세요.' + pl + src;
        var L = D.filter(function (d) { return docOf9(d.full, P); }), E = L.filter(function (d) { return /E\.?C\.?O|설계\s*변경|승인/i.test(d.form + ' ' + d.title); }), O = L.filter(function (d) { return E.indexOf(d) < 0; }), row = function (d) { return '| ' + md(d.t) + ' | ' + d.title.replace(/\|/g, '/') + ' | ' + d.who + ' | **' + (d.turn || '읽지 못함') + '** |'; }, hd = '| 올린 날 | 문서 | 올린 분 | 지금 차례 |\n|---|---|---|---|\n';
        return '🔖 ' + (none9 ? '🗓 ' + none9 : '') + (L.length ? '⏳ **아직 안 끝난 결재가 ' + L.length + '건 있습니다.**' + (E.length ? '\n\n' + hd + E.map(row).join('\n') : '') + (O.length ? '\n\n**그 밖의 결재**\n\n' + hd + O.map(row).join('\n') : '') + (E.some(function (d) { return !/E\.?C\.?O|설계\s*변경/i.test(d.form + ' ' + d.title); }) ? '\n\n승인원 결재가 생산 전에 꼭 끝나야 하는지는 앱이 모릅니다. 올린 분께 확인해 주세요.' : '') : '✅ **안 끝난 결재는 찾지 못했습니다.**') + pl + src;
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { return prodApv9(q, Date.now()) ? { direct: '_qaProdApv9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return prodApv9(q, Date.now()) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔤 이름 끝에 글자 하나를 붙여 부른 제품(예: P9T ↔ P9)과, JIRA 번호처럼 생긴 제품 이름(예: ABC-4)(2026-12-31) — 앞은 못 찾아 열린 프로젝트로, 뒤는 JIRA 를 찾다가 실패로 답했다 */
(function (root) {
    var toks = function (f) { return String(f || '').toUpperCase().replace(/\.JSON$/, '').split(/[_\s()\[\]>,+'"]+/).filter(Boolean); };
    /** F = 파일 이름들. 그대로인 이름이 없고, 끝 글자를 뗀 이름이 꼭 한 프로젝트에만 있을 때만 */
    var tail9 = function (q, F) {
        return String(q || '').replace(/(^|[^A-Za-z0-9\-])([A-Za-z]{1,2}\d{1,2})([A-Za-z])(?![A-Za-z0-9\-])/g, function (a, x, c, t) { var full = (c + t).toUpperCase(), n = 0; for (var i = 0; i < (F || []).length; i++) { var T = toks(F[i]); if (T.indexOf(full) >= 0) return a; if (T.indexOf(c.toUpperCase()) >= 0) n++; } return n === 1 ? x + c.toUpperCase() : a; });
    };
    /** 괄호 안에만 적힌 짧은 이름(예: POT DUAL(P27))보다, 그 이름을 풀어 쓴 프로젝트(POTTER27)가 하나 있으면 그쪽 — 옛 프로젝트로만 답했다 */
    var paren9 = function (q, F) {
        return String(q || '').replace(/(^|[^A-Za-z0-9\-])([A-Za-z])(\d{2,3})(?![A-Za-z0-9\-])/g, function (a, x, c, n) { var k = (c + n).toUpperCase(), inP = 0, H = []; for (var i = 0; i < (F || []).length; i++) { var f = String(F[i] || '').toUpperCase().replace(/\.JSON$/, ''), out = f.replace(/\([^)]*\)/g, ' '); if (toks(out).indexOf(k) >= 0) return a; if (f.indexOf('(' + k + ')') >= 0) inP++; toks(out).forEach(function (t) { if (new RegExp('^' + c.toUpperCase() + '[A-Z]{3,}' + n + '$').test(t) && H.indexOf(t) < 0) H.push(t); }); } return inP && H.length === 1 ? x + H[0] : a; });
    };
    /** → 'stat' | 'dwg' | 'who' | '' */
    var dashAsk9 = function (q, F) {
        var s = String(q || '').trim(), m = /(^|[^A-Za-z0-9\-])([A-Za-z]{3,5}-\d{1,2})(?![A-Za-z0-9\-])/.exec(s); if (!m || s.length > 45 || !(F || []).some(function (f) { return toks(f).indexOf(m[2].toUpperCase()) >= 0; }) || /메일|써\s*줘|견적|결재|이슈|jira|지라|댓글|#G|원인|비교/i.test(s)) return '';
        return /도면/.test(s) && /바뀐|바뀌|변경|개정/.test(s) ? 'dwg' : /담당/.test(s) && /누구|누가/.test(s) ? 'who' : /(어디까지|상황|현황|어때|어떻게\s*(됐|되|돼)|진행)/.test(s) ? 'stat' : '';
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.tail9 = tail9; module.exports.paren9 = paren9; module.exports.dashAsk9 = dashAsk9; return; }
    var files = function () { var D = (root._projectIndexCache || {}).data; return (Array.isArray(D) ? D : (D && D.projects) || []).map(function (e) { return e && e.file_name; }); };
    var n0 = root._qaNorm; if (typeof n0 === 'function') { var n1 = function (q) { var r = n0.apply(this, arguments); return typeof r === 'string' ? paren9(tail9(r, files()), files()) : r; }; Object.keys(n0).forEach(function (k) { n1[k] = n0[k]; }); root._qaNorm = n1; }
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) {
        var s = String(q), F = files(), k = dashAsk9(s, F); if (k === 'stat') return { direct: '_qaProjStatusView', q: s }; if (k === 'dwg') return { direct: '_qaDwgChange', q: s }; if (k === 'who') return { agent: 1, q: s + ' — 여기 적힌 영문과 숫자는 JIRA 번호가 아니라 우리 프로젝트 이름이다. JIRA 를 찾지 말고 그 프로젝트의 담당자(프로젝트 총괄과 역할별)를 답한다. 비어 있는 역할은 비어 있다고 한 줄로.' };
        var t = paren9(tail9(s, F), F); if (t === s) return o.apply(this, arguments); var x = o.call(this, t); return x && x.then ? x : x && x.q ? x : Object.assign({}, x || {}, { q: t }); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔩 단종 목록 뒤에 이어 묻기 · 🚪 "차주 월요일(14일)" 의 진짜 날짜(2026-12-31) — "대체품은 뭐래" 가 목록 끝 글의 품번으로 새었고, 지난 방문을 "언제인지 모른다" 고 했다 */
(function (root) {
    /** 달 없이 적힌 "14일" 은 글을 쓴 날 뒤로 처음 오는 14일. 요일이 같이 적혔는데 안 맞으면 모른다고 둔다 */
    var visitDay9 = function (s, t) {
        var m = /(?:(?:차주|다음\s*주|이번\s*주|금주|오는)\s*)?(?:([월화수목금토일])요일)?\s*[(]?\s*(?<![\d월\/.\-]\s?)(\d{1,2})일(?!\s*(?:간|동안|이내|전|후|정도|째|안에))\s*[)]?/.exec(String(s || '')); if (!m || !m[1] && !/차주|다음\s*주|이번\s*주|금주|오는/.test(m[0])) return [];
        var a = new Date(t), d = +m[2], x = null; for (var i = 0; i < 3 && !x; i++) { var c = new Date(a.getFullYear(), a.getMonth() + i, d); if (c.getDate() === d && +c >= +new Date(a.getFullYear(), a.getMonth(), a.getDate())) x = c; } if (!x || +x - +a > 40 * 864e5 || m[1] && '일월화수목금토'.charAt(x.getDay()) !== m[1]) return []; return [+x];
    };
    /** 앞 답이 단종 목록일 때 → 'alt'(대체품) | 'which'(그거가 여럿) | '' */
    var eolNext9 = function (q, last) {
        var s = String(q || '').trim(); if (!/^\s*🔖[\s\S]*\*\*단종\(EOL\)이 적힌/.test(String(last || '')) || s.length > 30 || /\d\s*번|메일|써\s*줘|#G|(?=[A-Za-z0-9\-.]*\d)[A-Za-z0-9][A-Za-z0-9\-.]{5,}/.test(s)) return '';
        return /대체\s*(품|재|패널|부품|모델|할|되는)|대신\s*(쓸|쓰는|뭐)|바꿀\s*(거|것|부품|패널)/.test(s) ? 'alt' : /^(그거|그건|그\s*(부품|패널)|이거)/.test(s) && /쓰는|쓰이|들어가|언제|재고|얼마|누가/.test(s) ? 'which' : '';
    };
    /** "2028-03-31" · "27.03.01" · "2026.08.31" → 때. 못 읽으면 0 */
    var eolDay9 = function (v) { var m = /(20\d\d|\d\d)[.\-\/]\s?(\d{1,2})[.\-\/]\s?(\d{1,2})/.exec(String(v || '')); return m ? +new Date(m[1].length === 2 ? 2000 + +m[1] : +m[1], m[2] - 1, +m[3]) : 0; };
    /** 단종 알림 결재의 표 — 줄마다 칸 글자 배열을 받아, 머리글 이름으로 칸을 찾는다 → [{cd, nm, mk, lbo, lts, alt}] */
    var eolRows9 = function (R) {
        var H = null, O = [], at = function (r, re) { for (var i = 0; i < H.length; i++) if (re.test(H[i])) return String(r[i] || '').trim(); return ''; };
        (R || []).forEach(function (r) { if (r.some(function (c) { return /^자재\s*코드$/.test(c); })) { H = r; return; } if (!H || r.length < 5) return; var cd = at(r, /자재\s*코드/), n = at(r, /자재\s*규격|품명/); if (!/\d{6}/.test(cd) && !n) return; O.push({ cd: cd, nm: n, mk: at(r, /제\s*조\s*사/), lbo: eolDay9(at(r, /LBO/i)), lts: eolDay9(at(r, /LTS/i)), alt: at(r, /대체/) }); }); return O;
    };
    /** 마지막 물량을 사 두기로 한 품의의 표 → [{cd, qty}] */
    var ltbRows9 = function (R) { var H = null, O = []; (R || []).forEach(function (r) { var a = -1, b = -1; r.forEach(function (c, i) { if (/^자재(\s*코드)?$/.test(c)) a = i; if (/LTB\s*수량|^수량$/.test(c)) b = i; }); if (a >= 0 && b >= 0) { H = [a, b]; return; } if (H && /^\d{6}$/.test(r[H[0]] || '')) O.push({ cd: r[H[0]], qty: String(r[H[1]] || '') }); }); return O; };
    /** 문장에 대체 이야기가 적힌 것만 */
    var eolAlt9 = function (L) { return (L || []).map(function (x, i) { return { i: i + 1, x: x }; }).filter(function (o) { return /대체|(으?로|에서)\s*변경|변경되|대신|\bALT\b|alternative|\bEC\b/i.test(o.x.z || ''); }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.visitDay9 = visitDay9; module.exports.eolNext9 = eolNext9; module.exports.eolAlt9 = eolAlt9; module.exports.eolRows9 = eolRows9; module.exports.eolDay9 = eolDay9; module.exports.ltbRows9 = ltbRows9; return; }
    root._qaVisitDay9 = visitDay9;
    /** 📋 구매팀이 결재로 올린 단종 알림(원자재 EOL Notice) — 마지막 주문 기한이 표로 적혀 있는데 메일만 보고 답했다. 읽기만 */
    var EB9 = {}, day = function (t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
    var rowsOf = async function (id) { var b = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + id)).json(), x = new DOMParser().parseFromString(b.html || '', 'text/html'); return [].slice.call(x.querySelectorAll('tr')).filter(function (r) { return !r.querySelector('tr'); }).map(function (r) { return [].slice.call(r.children).map(function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); }); }); };
    /** 기한이 지났어도 마지막 물량을 이미 사 두기로 한 것이 있다 — 그걸 빼고 "지남" 만 보이면 위험하게 읽힌다 */
    var ltbMap = async function () { var M = {}; try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=all&limit=30&keyword=' + encodeURIComponent('Special PO'))).json(); await Promise.all((j.docs || []).filter(function (d) { return /Special\s*PO/i.test(d.formName || '') && !/반려|취소/.test(d.status || '') && Date.now() - +new Date(d.draftedAt) < 1100 * 864e5; }).slice(0, 8).map(async function (d) { try { var k = 'L' + d.id; if (!EB9[k]) EB9[k] = ltbRows9(await rowsOf(d.id)); EB9[k].forEach(function (r) { M[r.cd] = { qty: r.qty, at: +new Date(d.draftedAt), st: d.status || '' }; }); } catch (e) { /* 그 품의만 모름 */ } })); } catch (e) { M.bad = 1; } return M; };
    root._qaEolDocs9 = async function () {
        var LM = ltbMap();
        var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=all&limit=40&keyword=EOL')).json(); if (!j || !j.docs) return null;
        var D = j.docs.filter(function (d) { return /EOL\s*Notice/i.test(d.formName || '') && !/반려|취소/.test(d.status || '') && Date.now() - +new Date(d.draftedAt) < 540 * 864e5; }).slice(0, 12), O = [], bad = 0;
        await Promise.all(D.map(async function (d) { try { if (!EB9[d.id]) EB9[d.id] = eolRows9(await rowsOf(d.id)); if (!EB9[d.id].length) bad++; EB9[d.id].forEach(function (r) { O.push(Object.assign({ at: +new Date(d.draftedAt), by: d.drafterName || '', st: d.status || '' }, r)); }); } catch (e) { bad++; } }));
        var g = root._qaSourcesFor ? await root._qaSourcesFor('모든 프로젝트 업무') : null; LM = await LM; O.forEach(function (r) { r.use = []; r.ml = []; var l = LM[(/\d{6}/.exec(r.cd) || [])[0]]; if (l && l.at > r.at - 90 * 864e5) r.ltb = l; }); ((g && g.srcs) || []).forEach(function (s) {
            var td = (s.open ? root.tabData : s.td) || {}, t = '', nm = String(s.file || '').replace(/\.json$/i, ''), m = ''; try { t = JSON.stringify([td.bomByUnit, td.elecBomByType, td.projectModels, td.projectMaterials]); } catch (e) { t = ''; } (s.gd || []).forEach(function (w) { var x = w && w._mailRaw; if (x) m += ' ' + (x.subject || '') + ' ' + (x.body2000 || ''); });
            O.forEach(function (r) { var c = (/\d{6}/.exec(r.cd) || [])[0]; if (!c) return; var re = new RegExp('(^|\\D)' + c + '(\\D|$)'); if (re.test(t)) r.use.push(nm); else if (re.test(m)) r.ml.push(nm); });
        });
        var n = Date.now(); O.sort(function (a, b) { var p = function (r) { return !r.lbo ? 1 : r.lbo < n ? 2 : 0; }; return p(a) - p(b) || (p(a) === 2 ? b.lbo - a.lbo : a.lbo - b.lbo); }); O.bad = bad; return O;
    };
    var ep0 = root._qaEolParts; if (typeof ep0 === 'function') root._qaEolParts = async function (q) {
        var X = await Promise.all([ep0.apply(this, arguments), root._qaEolDocs9().catch(function () { return null; })]), a = X[0], D = X[1]; if (!a) return a; root._qaEolDocL9 = [];
        if (!D) return a.replace(/^🔖 /, '🔖 ⚠️ 결재함을 읽지 못해 구매팀의 단종 알림은 빠졌습니다.\n\n'); var P = /패널|판넬/.test(q) ? D.filter(function (r) { return /LCM|FOG|PNL|PANEL|OPEN\s*CELL|O\/C/i.test(r.nm); }) : /IC|칩|메모리/i.test(q) ? D.filter(function (r) { return /^IC|RAM|FLASH/i.test(r.nm); }) : D; root._qaEolDocL9 = P; if (!P.length && !D.bad) return a; var n = Date.now(), c = function (v) { return String(v || '').replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 60); };
        return '🔖 📋 **구매팀이 결재로 알린 단종 ' + P.length + '가지** (최근 1년 반)\n\n' + (P.length ? '| 자재 | 제조사 | 마지막 주문 기한 | 제안된 대체품 | 앱에서 찾은 제품 | 알린 날 |\n|---|---|---|---|---|---|\n' + P.map(function (r) { return '| **' + c(r.cd) + '** ' + c(r.nm) + ' | ' + c(r.mk) + ' | ' + (r.lbo ? (r.lbo < n ? day(r.lbo) + ' (지남)' : '**' + day(r.lbo) + '**') : '못 읽음') + (r.ltb ? ' · 마지막 물량 ' + c(r.ltb.qty) + ' 품의 ' + (/완료/.test(r.ltb.st) ? '완료' : '중') + '(' + day(r.ltb.at).slice(2) + ')' : '') + ' | ' + (c(r.alt) || '안 적힘') + ' | ' + (r.use.length ? r.use.slice(0, 3).join(', ') + (r.use.length > 3 ? ' 외 ' + (r.use.length - 3) : '') : r.ml.length ? '메일에만: ' + r.ml.slice(0, 2).join(', ') : '못 찾음') + ' | ' + day(r.at).slice(2) + ' ' + r.by + ' |'; }).join('\n') : '') + (D.bad ? '\n\n표를 읽지 못한 알림 ' + D.bad + '건은 그룹웨어에서 직접 보세요.' : '') + '\n\n부품표가 앱에 저장된 프로젝트가 많지 않아 "못 찾음" 이 안 쓴다는 뜻은 아닙니다. 전체는 SAP 사용처로 확인해 주세요. 기한이 지난 것도 이미 바꿨거나 재고로 쓰는 중일 수 있습니다.\n\n' + a.replace(/^🔖 /, '');
    };
    var nm = function (x) { return (x.tk || []).join(', ') || String(x.n || '').slice(0, 40); }, lastA = function () { try { for (var i = _ganttQaHistory.length - 1; i >= 0; i--) if (_ganttQaHistory[i].role === 'ai') return String(_ganttQaHistory[i].text || ''); } catch (e) { /* 없음 */ } return ''; };
    root._qaEolAlt9 = async function () {
        var E = root._qaEolLast9; if (!E || !E.L) return null; var A = eolAlt9(E.L), rest = E.L.length - A.length;
        var DA = (root._qaEolDocL9 || []).filter(function (r) { return r.alt; }); return '🔖 ' + (DA.length ? '**구매팀 단종 알림에 적힌 대체품**\n' + DA.map(function (r) { return '- **' + r.cd + '** ' + r.nm + ' → ' + (/^(없음|-)$/.test(r.alt) ? '**없음**' : r.alt); }).join('\n') + '\n\n' : '') + '**대체 이야기가 적힌 것 ' + A.length + '건** (앞 단종 목록의 번호 그대로)\n\n' + (A.length ? A.map(function (o) { return '- **' + o.i + '번 ' + nm(o.x) + '** — ' + o.x.p + '\n  - ' + String(o.x.z).replace(/\s+/g, ' ').slice(0, 260); }).join('\n') : '- 없음') + (rest ? '\n\n나머지 ' + rest + '건은 앞 목록의 글에 대체품이 적혀 있지 않습니다. 다른 글에 있을 수는 있습니다.' : '') + '\n\n메일 문장을 그대로 옮긴 것입니다. 검토 중인 후보와 정해진 대체품을 앱이 가르지는 못합니다.\n이어서 "' + (A.length ? A[0].i : 1) + '번 쓰는 제품 뭐야".';
    };
    root._qaEolWhich9 = async function () { var E = root._qaEolLast9; if (!E || !E.L) return null; return '🔖 **몇 번 부품인지 번호로 말씀해 주세요.** 앞 목록에 ' + E.L.length + '가지가 있습니다.\n\n' + E.L.map(function (x, i) { return (i + 1) + '. ' + nm(x) + ' — ' + x.p; }).join('\n') + '\n\n예: "1번 쓰는 제품 뭐야".'; };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var k = eolNext9(q, lastA()); return k ? { direct: k === 'alt' ? '_qaEolAlt9' : '_qaEolWhich9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return eolNext9(q, lastA()) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🧱 저장해 둔 부품표가 낡았나 — 저장한 뒤 끝난 설계변경이 있으면 SAP 에서 새로 받아야 한다(2026-12-31). 읽기만, 받는 일은 사람이 */
(function (root) {
    var bomOldAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 60 && /부품표|\bBOM\b|비오엠/i.test(s) && /(새로|다시)\s*(받|조회|불러|업데이트)|(업데이트|갱신)\S*\s*(해야|할|필요)|낡은|오래된|예전\s*(거|것)|최신(이야|인지|이\s*아닌|으로\s*(받|바꿔))/.test(s) && !/써\s*줘|메일|#G|\d{6}|방법|어떻게/.test(s); };
    /** "1/6~7" · "2월 초 예상" → 차례를 세울 숫자(달*100+날). 없으면 0 */
    var prodKey9 = function (v, now) { var s = String(v || ''), m = /(\d{1,2})\/(\d{1,2})/.exec(s), w = m ? null : /(\d{1,2})\s*월\s*(초|중순|말)?/.exec(s); if (!m && !w) return 0; var mo = +(m || w)[1], d = m ? +m[2] : w[2] === '말' ? 25 : w[2] === '중순' ? 15 : 1, n = new Date(now); return (mo < n.getMonth() - 4 ? mo + 12 : mo) * 100 + d; };
    /** docs = [{t, title, st}] 중 이 자재의 부품표를 저장한 뒤 올라온 설계변경 → {done, ing} */
    var bomEco9 = function (docs, no, name, at, docOf, ids, board) { var L = (docs || []).filter(function (d) { if (d.t <= at) return false; var a = d.app || []; if (a.indexOf(no) >= 0 || a.some(function (c) { return (ids || {})[c]; })) return true; if (board) return (d.all || []).indexOf(no) >= 0; return a.length ? false : docOf(d.title, [{ no: no, name: name }]); }); return { done: L.filter(function (d) { return /완료/.test(d.st); }), ing: L.filter(function (d) { return /진행/.test(d.st); }) }; };
    /** 설계변경 본문의 줄들 → {app: 적용 제품 코드, all: 본문에 나온 자재 코드 전부}. 제목에 품번이 없는 설계변경(보드 하나만 바꾼 것)을 놓쳤다 */
    var ecoCodes9 = function (R) { var app = [], all = [], six = function (v, L) { (String(v || '').match(/(?<!\d)\d{6}(?!\d)/g) || []).forEach(function (c) { if (L.indexOf(c) < 0) L.push(c); }); }; (R || []).forEach(function (r) { six(r.join(' '), all); if (/^적용\s*제품\s*코드/.test(r[0] || '')) six(r[1], app); }); return { app: app, all: all }; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.ecoCodes9 = ecoCodes9; module.exports.bomOldAsk9 = bomOldAsk9; module.exports.prodKey9 = prodKey9; module.exports.bomEco9 = bomEco9; return; }
    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, no9 = function (t) { return (/ECO\d{4}[A-Z]{2}\d{2}/.exec(t) || [t.slice(0, 24)])[0]; };
    var EC9 = {}, body9 = async function (d) { if (EC9[d.id]) { d.app = EC9[d.id].app; d.all = EC9[d.id].all; return; } try { var b = await (await fetch('http://127.0.0.1:5000/gw/approval/body-html?docId=' + d.id)).json(), x = new DOMParser().parseFromString(b.html || '', 'text/html'), e = ecoCodes9([].slice.call(x.querySelectorAll('tr')).filter(function (r) { return !r.querySelector('tr'); }).map(function (r) { return [].slice.call(r.children).map(function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); }); })); if (b.html) EC9[d.id] = e; d.app = e.app; d.all = e.all; } catch (e) { d.bad = 1; } };
    root._qaBomOld9 = async function () {
        var my = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', X = await Promise.all([root._qaSourcesFor('모든 프로젝트 업무'), fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&searchtype=title&duration=6&limit=200&keyword=ECO').then(function (r) { return r.json(); }).catch(function () { return null; }), root._qaPlanTbl9 ? root._qaPlanTbl9().catch(function () { return null; }) : null]), g = X[0], T = (X[2] && X[2].R) || {}; if (!g || !my) return null;
        var docs = X[1] && X[1].docs ? X[1].docs.filter(function (d) { return /E\.?C\.?O/i.test(d.formName || ''); }).map(function (d) { return { id: d.id, t: +new Date(d.draftedAt), title: String(d.title || '').replace(/<[^>]*>/g, '').split(' / ')[0], st: String(d.status || '') }; }) : null, A = [], N = [], R = [], mine = g.srcs.filter(function (s) { return String((s.meta || {}).프로젝트담당자 || '').indexOf(my) >= 0; }), t0 = Infinity; mine.forEach(function (s) { var td = (s.open ? root.tabData : s.td) || {}; [td.bomByUnit, td.elecBomByType].forEach(function (B) { Object.keys(B || {}).forEach(function (u) { var b = B[u]; if (b && b.fetchedAt && (b.rows || []).length) t0 = Math.min(t0, +new Date(b.fetchedAt)); }); }); });
        if (docs) { docs = docs.filter(function (d) { return d.t > t0 && /완료|진행/.test(d.st); }).slice(0, 60); for (var i9 = 0; i9 < docs.length; i9 += 6) await Promise.all(docs.slice(i9, i9 + 6).map(body9)); }
        mine.forEach(function (s) {
            var td = (s.open ? root.tabData : s.td) || {}, f = String(s.file || '').replace(/\.json$/i, ''), W = (f.replace(/^[A-Za-z]+_/, '').match(/[A-Za-z]{5,}/g) || []).join(' '), B = td.bomByUnit || {}, P = {}; (td.projectModels || []).forEach(function (m) { if (/^\d{6}/.test(m.KTKPN || '')) P[String(m.KTKPN).slice(0, 6)] = m.unitId || ''; }); var H = {};
            Object.keys(B).forEach(function (u) { var b = B[u]; if (!b || !(b.rows || []).length || !b.fetchedAt) return; var no = String(b.material || '').slice(0, 6), at = +new Date(b.fetchedAt), pr = T[no] || {}; H[no] = 1; if (Object.keys(P).length ? !(no in P) : 1) { R.push({ f: f, no: no, at: at }); return; } var ids = {}; b.rows.forEach(function (z) { var c = String((z && z.IDNRK) || '').trim(); if (/^3\d{5}$/.test(c)) ids[c] = 1; }); var e = docs ? bomEco9(docs, no, W, at, root._qaDocOf9, ids) : { done: [], ing: [] }; A.push({ f: f, u: u, no: no, at: at, e: e, prod: pr.prod || '', k: prodKey9(pr.prod, Date.now()) || 9999 }); });
            var EB = td.elecBomByType || {}, seen = {}; Object.keys(EB).forEach(function (u) { var b = EB[u]; if (!b || !(b.rows || []).length || !b.fetchedAt) return; var no = String(b.material || u.split('@')[1] || '').slice(0, 6), at = +new Date(b.fetchedAt); if (!/^\d{6}$/.test(no) || seen[no] || !docs) return; seen[no] = 1; var e = bomEco9(docs, no, '', at, root._qaDocOf9, null, true); if (e.done.length || e.ing.length) A.push({ f: f, u: ({ adbd: 'AD 보드', convbd: '컨버터', touchbd: '터치 보드' }[u.split('@')[0]] || u.split('@')[0]), no: no, at: at, e: e, prod: '', bd: 1, k: 5000 }); });
            Object.keys(P).forEach(function (no) { if (!H[no]) N.push({ f: f, no: no, u: P[no] }); }); if (!Object.keys(P).length && !Object.keys(B).length) N.push({ f: f, no: '', u: '' });
        });
        if (!A.length && !N.length) return null; A.sort(function (a, b) { return a.k - b.k || a.at - b.at; }); var need = A.filter(function (x) { return x.e.done.length; }), wait = A.filter(function (x) { return !x.e.done.length && x.e.ing.length; }), ok = A.filter(function (x) { return !x.e.done.length && !x.e.ing.length; }), eco = function (L) { return L.length ? L.map(function (d) { return no9(d.title) + '(' + md(d.t) + ')'; }).join(', ') : '-'; }, row = function (x, i) { return '| ' + (i + 1) + ' | **' + x.no + '** | ' + x.f + (x.u ? ' ' + x.u : '') + ' | ' + md(x.at) + ' | ' + eco(x.e.done) + ' | ' + eco(x.e.ing) + ' | ' + (x.prod || (x.bd ? '-' : '못 찾음')) + ' |'; }, hd = '| | 자재 코드 | 제품 | 저장한 날 | 그 뒤 끝난 설계변경 | 아직 결재 중 | 생산 |\n|---|---|---|---|---|---|---|\n';
        return '🔖 🧱 ' + (docs ? '**SAP 에서 새로 받을 부품표 ' + need.length + '개**' + (need.length ? ' (생산이 가까운 차례)\n\n' + hd + need.map(row).join('\n') : '\n\n저장한 뒤 끝난 설계변경이 있는 부품표는 찾지 못했습니다.') : '⚠️ **결재함을 읽지 못해 설계변경이 있었는지 모릅니다.** 저장한 날만 적습니다.\n\n' + A.map(function (x) { return '- ' + x.no + ' ' + x.f + ' ' + x.u + ' · ' + md(x.at); }).join('\n')) + (wait.length ? '\n\n**결재가 끝난 뒤 받을 것**\n' + wait.map(function (x) { return '- ' + x.no + ' ' + x.f + ' ' + x.u + ' · 결재 중 ' + eco(x.e.ing); }).join('\n') : '') + (need.some(function (x) { return x.e.ing.length; }) ? '\n\n"아직 결재 중" 이 있는 것은 그 결재가 끝난 뒤 한 번 더 받으셔야 합니다.' : '') + (docs && ok.length ? '\n\n**그대로 쓰셔도 되는 것으로 보이는 것**\n' + ok.map(function (x) { return '- ' + x.no + ' ' + x.f + ' ' + x.u + ' · ' + md(x.at) + ' 저장'; }).join('\n') : '') + (N.length ? '\n\n**부품표가 앱에 없는 것**\n' + N.map(function (x) { return '- ' + x.f + (x.no ? ' ' + x.no : ' (자재 코드가 아직 없음)'); }).join('\n') : '') + (R.length ? '\n\n**이 제품 것이 아닌 부품표가 들어 있는 것**\n' + R.filter(function (x, i) { return R.map(function (y) { return y.f + y.no; }).indexOf(x.f + x.no) === i; }).map(function (x) { return '- ' + x.f + ' : ' + x.no + ' 의 것'; }).join('\n') : '') + '\n\n설계변경은 결재 본문의 적용 제품 코드가 이 제품이거나 이 부품표 안의 보드인 것을 셌고, 날짜는 올린 날입니다.' + (docs && docs.some(function (d) { return d.bad; }) ? ' 본문을 읽지 못한 설계변경이 있어 빠진 것이 있을 수 있습니다.' : '') + ' 받는 것은 **BOM** 화면에서 그 모델을 고르고 자재 코드로 조회하시면 됩니다(회사에서만).';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { return bomOldAsk9(q) ? { direct: '_qaBomOld9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return bomOldAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🧪 "시험 의뢰해야 할 거 있어" — 남의 제품 시험까지 늘어놓고, 이미 올린 의뢰서와 견주지 않았다(2026-12-31). 내 제품의 의뢰서를 결재함에서 읽고, 시험 이야기가 남은 글을 따로 보인다 */
(function (root) {
    var testReqAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 50 && /시험|신뢰성|테스트/.test(s) && /의뢰/.test(s) && /(해야|올려야|올릴|할\s*(거|것|게)|남은|안\s*(올린|한)|필요한)/.test(s) && !/메일|써\s*줘|작성|만들|#G|\d{6}|님/.test(s); };
    /** 시험이나 개선 샘플 확인이 아직 남았다고 읽히는 문장 */
    var testSay9 = function (z) { z = String(z || ''); if (z.length < 12 || /기안\s|완료(됨|했|함|되)|의뢰서\s*[·_]/.test(z)) return false; return /(재시험|신뢰성|고온|고습|진동|낙하|시험)/.test(z) && /(의뢰|재시험|투입|시료|시험)/.test(z) && /(필요|예정|해야|진행할|검토\s*(중|필요)|대기|판단)/.test(z) || /(개선|대책|변경)\S*\s*.{0,14}(샘플|시료)/.test(z) && /(입고|평가|검증|홀딩|보류|회신)/.test(z) && /(예정|대기|필요|요청|홀딩|보류)/.test(z) || /(샘플|시료)/.test(z) && /(입고\s*(일정|일)|신뢰성\s*(시험\s*)?결과)/.test(z) && /(회신|문의|요청|대기)/.test(z) || /(장기\s*수명|수명\s*시험|챔버|고온|고습|진동|낙하|방치|에이징)/.test(z) && /(발생|불량|무너|들뜸)/.test(z) && !/해결|개선됨/.test(z); };
    /** 의뢰서 제목이 내 제품 것인가 — 이름이 같아도 적힌 크기가 다르면 남의 것 */
    var testMine9 = function (t, W) { t = String(t || '').toLowerCase(); var z = (t.match(/\d+(?:\.\d+)?(?=\s*(?:["”″]|inch|인치))/g) || []).map(parseFloat); return W.some(function (w) { return t.indexOf(w.w) >= 0 && (!z.length || !w.z || z.some(function (x) { return Math.abs(x - w.z) < 1; })); }); };
    /** 그 줄기의 뒤 글이 일을 끝냈다고 말하나 — 이미 보낸 신청서를 남은 일로 보였다 */
    var testDone9 = function (b) { return /(신청서|의뢰서|성적서|결과\S*|리포트|보고서)\S*\s*[^.\n]{0,12}(보내\s*드립|송부\s*드립|전달\s*드립|첨부\s*드립|제출했)|(시험|재시험|검증)\S*\s*[^.\n]{0,10}(완료\s*(했|되었|하였|됐)|통과했|합격)/.test(String(b || '')); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.testDone9 = testDone9; module.exports.testMine9 = testMine9; module.exports.testReqAsk9 = testReqAsk9; module.exports.testSay9 = testSay9; return; }
    var DAY = 864e5, md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    root._qaTestReq9 = async function () {
        var my = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', get = function (p) { return fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&duration=6&limit=200&' + p).then(function (r) { return r.json(); }).catch(function () { return null; }); }, X = await Promise.all([root._qaSourcesFor('모든 프로젝트 업무'), get('searchtype=formName&keyword=' + encodeURIComponent('신뢰성'))]), g = X[0], J = X[1]; if (!g || !my) return null;
        var mine = g.srcs.filter(function (s) { return String((s.meta || {}).프로젝트담당자 || '').indexOf(my) >= 0; }), W = []; mine.forEach(function (s) { var w = (String(s.file || '').replace(/^[A-Za-z]+_/, '').match(/[A-Za-z]{5,}/g) || [])[0]; if (w && !/^(panel|scaler|mediatek)$/i.test(w)) W.push({ w: w.toLowerCase(), z: parseFloat((/_(\d+(?:\.\d+)?)(?:\.json)?$/i.exec(String(s.file || '')) || [])[1]) || 0 }); });
        var D = J && J.docs ? J.docs.filter(function (d) { var t = String(d.title || '').toLowerCase(); return /의뢰서/.test(d.formName || '') && Date.now() - +new Date(d.draftedAt) < 60 * DAY && !/반려|취소/.test(d.status || '') && (d.drafterName === my || testMine9(t, W)); }).map(function (d) { return { t: +new Date(d.draftedAt), n: String(d.title || '').replace(/<[^>]*>/g, '').split(' / ')[0].replace(/^\[?(ECO\s*)?신뢰성\s*(시험|검토)\s*의뢰서\]?\s*[:_]?\s*/, ''), by: d.drafterName || '', st: String(d.status || '') }; }).sort(function (a, b) { return b.t - a.t; }) : null, L = [], H = {}, E9 = {};
        mine.forEach(function (s) { (s.gd || []).forEach(function (r) { var x = r && r._mailRaw; if (!x || !s.ci || x.approval) return; var t = +new Date(String(x.date || '').replace(' ', 'T')); if (!t || Date.now() - t > 45 * DAY) return; var p = root._mailContentParse ? root._mailContentParse(String(r[s.ci.content] || '')) || {} : {}; var z = [p.todo, p.issue, p.core].join('\n').split(/\n|(?<=[다요음함임됨])[.]\s+/).map(function (y) { return y.replace(/^[-•\s]+/, '').trim(); }).filter(testSay9)[0]; var k = String(x.subject || '').replace(/^\s*((re|fw|fwd)\s*[:：]\s*|\[[^\]]*\]\s*)+/gi, '').replace(/\s/g, '').toLowerCase().slice(0, 30), o = H[k], b9 = String(x.body2000 || '').split(/-{3,}\s*Original|From\s*:|보낸\s*사람\s*:/)[0]; if (k) { var e9 = E9[k] = E9[k] || []; e9.push({ t: t, done: testDone9(b9) }); } if (!z) return; if (o) { if (t > o.t) { o.t = t; o.z = z; } return; } H[k] = o = { t: t, z: z, f: String(s.file || '').replace(/\.json$/i, '') }; L.push(o); }); }); Object.keys(H).forEach(function (k) { if ((E9[k] || []).some(function (e) { return e.done && e.t > H[k].t; })) H[k].over = 1; }); L = L.filter(function (x) { return !x.over; }); L.sort(function (a, b) { return b.t - a.t; });
        var ing = (D || []).filter(function (d) { return /진행/.test(d.st); }), fin = (D || []).filter(function (d) { return !/진행/.test(d.st); }), li = function (d) { return '- ' + md(d.t) + ' **' + d.n + '** (' + d.by + ')'; };
        return '🔖 🧪 ' + (D ? '**지금 새로 올려야 한다고 정해진 시험 의뢰서는 앱에서 알 수 없습니다.** 아래에서 골라 주세요.' : '⚠️ **결재함을 읽지 못해 이미 올린 의뢰서는 모릅니다.**') + (D && ing.length ? '\n\n**결재 중인 의뢰서** ' + ing.length + '건\n' + ing.map(li).join('\n') : '') + '\n\n**시험이나 개선 샘플 확인이 남은 것으로 읽히는 이야기** ' + L.length + '가지 (내 제품, 최근 45일)\n' + (L.length ? L.slice(0, 9).map(function (x) { return '- ' + md(x.t) + ' ' + x.f + '\n  - ' + x.z.replace(/\s+/g, ' ').slice(0, 180); }).join('\n') + (L.length > 9 ? '\n- 외 ' + (L.length - 9) + '건' : '') : '- 찾지 못함') + (D ? '\n\n**이미 올라간 의뢰서** ' + fin.length + '건 (최근 두 달)\n' + (fin.length ? fin.slice(0, 10).map(li).join('\n') : '- 없음') : '') + '\n\n남은 글이 이미 올라간 의뢰서에 들어 있을 수 있습니다. 설계변경에 시험이 필요한지는 그 결재의 등급을 보고 정하세요.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { return testReqAsk9(q) ? { direct: '_qaTestReq9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return testReqAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** ✏️ "지금 결재 중인 설계변경 뭐 있어"(2026-12-31) — 시험 의뢰서를 섞고, 누구 차례인지 안 말하고 "기다리면 됨" 이라고 했다. 내 제품 전부에서 설계변경만, 지금 차례와 생산일을 코드가 적는다 */
(function (root) {
    var ecoIngAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 45 && /설계\s*변경|\bE\.?C\.?O\b/i.test(s) && /결재\s*(중|진행|안\s*끝난|대기|안\s*된|남은|돌고)|안\s*끝난|진행\s*중|미결/.test(s) && !/메일|써\s*줘|#G|ECO\s?\d{4}|\d{6}|왜|어떻게|님/i.test(s); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.ecoIngAsk9 = ecoIngAsk9; return; }
    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    root._qaEcoIng9 = async function () {
        var my = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', X = await Promise.all([root._qaSourcesFor('모든 프로젝트 업무'), root._qaWaitDocs9 ? root._qaWaitDocs9() : null, root._qaPlanTbl9 ? root._qaPlanTbl9().catch(function () { return null; }) : null]), g = X[0], D = X[1], T = (X[2] && X[2].R) || {}; if (!g || !my) return null;
        if (!D) return '🔖 ⚠️ **결재함을 읽지 못해 결재 중인 설계변경을 말씀드리지 못합니다.** 그룹웨어 로그인을 확인해 주세요.';
        var P = []; g.srcs.forEach(function (s) { if (String((s.meta || {}).프로젝트담당자 || '').indexOf(my) < 0) return; var td = (s.open ? root.tabData : s.td) || {}, W = (String(s.file || '').replace(/\.json$/i, '').replace(/^[A-Za-z]+_/, '').match(/[A-Za-z]{5,}/g) || []).join(' '), M = (td.projectModels || []).filter(function (m) { return /^\d{6}/.test(m.KTKPN || ''); }); if (!M.length && W) P.push({ no: '-', name: W }); M.forEach(function (m) { P.push({ no: String(m.KTKPN).slice(0, 6), name: W }); }); });
        var E = D.filter(function (d) { return /E\.?C\.?O/i.test(d.form); }), L = E.filter(function (d) { return root._qaDocOf9(d.title, P); }), li = function (d) {
            var cs = (d.title.match(/(?<!\d)5\d{5}(?!\d)/g) || []), pr = P.filter(function (p) { return cs.length ? cs.indexOf(p.no) >= 0 : root._qaDocOf9(d.title, [p]); }).map(function (p) { return p.no; }).filter(function (n, i, a) { return a.indexOf(n) === i && T[n] && T[n].prod && !T[n].old; }).map(function (n) { return n + ' ' + T[n].prod; }), no = (/ECO\d{4}[A-Z]{2}\d{2}/.exec(d.title) || [''])[0];
            return '- **' + (no || '번호 없음') + '** ' + d.title.replace(/^\s*\[?ECO\d{4}[A-Z]{2}\d{2}\]?_?\s*/, '') + '\n  - 지금 **' + (d.turn || '읽지 못함') + '** 님 차례 · ' + md(d.t) + ' ' + d.who + ' 님이 올림' + (pr.length ? ' · 생산 ' + pr.join(', ') : ''); };
        return '🔖 ✏️ **결재 중인 설계변경은 ' + L.length + '건입니다** (내 제품)\n\n' + (L.length ? L.map(li).join('\n') : '내 제품의 것은 찾지 못했습니다.') + (E.length > L.length ? '\n\n다른 분 제품의 것이 ' + (E.length - L.length) + '건 더 있습니다.' : '') + '\n\n나에게 보이는 문서를 지금 결재함에서 읽었습니다.' + (L.length ? ' 무엇을 바꾸는지는 "' + ((/ECO\d{4}[A-Z]{2}\d{2}/.exec(L[0].title) || ['그거'])[0]) + ' 뭐 바뀌는 거야" 로 물어 주세요.' : '');
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { return ecoIngAsk9(q) ? { direct: '_qaEcoIng9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return ecoIngAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🧳 쉬고 온 날 "쉬는 동안 온 메일" 의 뒤쪽(2026-12-31) — AI 가 고르고 풀어 쓰니 물을 때마다 달라졌고, 우리가 업체에 시정을 요구한 글을 고객이 요구했다고 했다. 내 제품 이야기를 코드가 골라 제목 그대로 적는다 */
(function (root) {
    /** 내가 보낸 때들과 지금 사이에서 가장 길게 빈 곳의 시작 */
    var backFrom9 = function (S, now) { var a = (S || []).slice().sort(function (x, y) { return x - y; }).concat([now]), g = 0, f = 0; a.forEach(function (t, i) { if (i && t - a[i - 1] > g) { g = t - a[i - 1]; f = a[i - 1]; } }); return f; };
    /** 이 글이 내 제품 이야기인가 — W 이름 낱말, C 품번, K 내 프로젝트에 이미 들어온 메일 줄기 */
    var backMine9 = function (sj, key, W, C, K) { var l = String(sj || '').toLowerCase(); return !!(K && K[key]) || (C || []).some(function (c) { return l.indexOf(c) >= 0; }) || (W || []).some(function (w) { return new RegExp('(^|[^a-z0-9])' + w.replace(/[^a-z0-9]/g, '\\$&') + '([^a-z]|$)').test(l); }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.backFrom9 = backFrom9; module.exports.backMine9 = backMine9; return; }
    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, BROAD = /^(narrow|slim|panel|curved|flexible|game|lower|upper|topper|proto|sample|inch|https?)$/i;
    root._qaBackAns9 = async function (q) {
        var now = Date.now(), DAY = 864e5, A = root.QA_AWAY9, B = null; try { B = await root._qaBoxLater9(now - 21 * DAY); } catch (e) { B = null; } if (!B || !A) return '🔖 그룹웨어 편지함을 읽지 못했습니다. 로그인을 확인하고 다시 물어 주세요.';
        var me = String(root._appUserKey || root._nasAccount || '').toLowerCase(), nm = String((root.getActiveUserName && root.getActiveUserName()) || ''), isMe = function (y) { return !!me && String(y.f).toLowerCase().indexOf(me + '@') >= 0 || !!nm && y.w === nm; }, m = /(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?\s*(부터|이후)/.exec(String(q || '')), fr = 0;
        if (m) { fr = +new Date(new Date(now).getFullYear(), m[1] - 1, +m[2]); if (fr > now) fr = +new Date(new Date(now).getFullYear() - 1, m[1] - 1, +m[2]); } else fr = backFrom9(B.filter(isMe).map(function (y) { return y.t; }), now) || now - 7 * DAY;
        var X = await Promise.all([(async function () { /* 앱을 막 연 첫 물음은 자료를 받느라 오래 걸려 "못 만들었습니다" 라고 했다 — 넉넉히 기다리고 한 번 더 */ for (var n = 0; n < 2; n++) { try { var x = String(await root._pmAgent.backList(fr, 40000) || ''); if (x && (n ? !/^⚠️/.test(x) : x.indexOf('⚠️ ') < 0)) return x; } catch (e) { /* 한 번 더 */ } } return ''; })(), root._qaSourcesFor('모든 프로젝트 업무').catch(function () { return null; })]), bl = X[0], W = [], C = [], K = {}, key = function (z) { return root._qaNightKey9(z).slice(0, 40); }, D = (root._projectIndexCache || {}).data, P = Array.isArray(D) ? D : (D && D.projects) || [];
        ((X[1] && X[1].srcs) || []).forEach(function (s) { if (!nm || String((s.meta || {}).프로젝트담당자 || '').indexOf(nm) < 0) return; var td = (s.open ? root.tabData : s.td) || {}, f = String(s.file || '').replace(/\.json$/i, ''); (td.projectModels || []).forEach(function (o) { var c = String(o.KTKPN || '').slice(0, 6); if (/^\d{6}$/.test(c)) C.push(c); }); (f.replace(/^[A-Za-z]+_/, '').match(/[A-Za-z]{5,}|[A-Z]\d{2}(?!\d)|[A-Z]{3}-\d/g) || []).forEach(function (w) { W.push(w.toLowerCase()); }); P.filter(function (e) { return String(e.file_name || '').replace(/\.json$/i, '') === f; }).forEach(function (e) { (e.keywords || []).forEach(function (k) { if (/^[A-Za-z]{5,}$|^[A-Z]{2}-\d(\s|$)/.test(k)) W.push(k.toLowerCase().replace(/\s.*$/, '')); }); }); (s.gd || []).forEach(function (r) { var x = r && r._mailRaw, t = x && +new Date(String(x.date || '').replace(' ', 'T')); if (x && t > now - 60 * DAY) { var k = key(x.subject); if (k.length > 11) K[k] = 1; } }); });
        W = W.filter(function (w, i, a) { return !BROAD.test(w) && a.indexOf(w) === i; }); var T = {}, L = [], ot = 0, sy = 0; B.filter(function (y) { return y.t > fr && !isMe(y); }).sort(function (a, b) { return b.t - a.t; }).forEach(function (y) {
            if (A.priv.test(y.sj) || root._qaNightOwn9(y.w + ' ' + y.f + ' ' + y.sj)) return; if (A.ad.test(y.sj + ' ' + String(y.c).slice(0, 90)) || A.auto.test(y.f + ' ' + y.sj) || A.sys.test(y.f + ' ' + y.sj) || /^\s*AUTOREPLY|^\s*자동\s*(회신|응답)|^(admin|noreply|no-reply)@/i.test(y.sj + ' ' + y.f)) { sy++; return; }
            var k = key(y.sj); if (T[k]) { T[k].n++; if (T[k].who.indexOf(y.w) < 0) T[k].who.push(y.w); return; } var o = T[k] = { y: y, n: 1, who: [y.w], k: k }; if (backMine9(y.sj, k, W, C, K)) L.push(o); else ot++; });
        var inBl = function (o) { var z = String(o.y.sj).replace(/\s+/g, ''), b = bl.replace(/\s+/g, ''); return b.indexOf(z.slice(0, 16)) >= 0 || b.indexOf(z.replace(/^((re|fw|fwd)[:：])+/i, '').slice(0, 16)) >= 0; }, MT = {}; B.filter(isMe).forEach(function (y) { var k = key(y.sj); MT[k] = Math.max(MT[k] || 0, y.t); }); var N = L.filter(function (o) { return !inBl(o); }).map(function (o, i) { o.my = (MT[o.k] || 0) > o.y.t; o.i = i; return o; }).sort(function (a, b) { return (a.my ? 1 : 0) - (b.my ? 1 : 0) || a.i - b.i; });
        return '🔖 ' + (bl || '⚠️ 하실 일 목록을 만들지 못했습니다. "오늘 할 일" 로 따로 물어 주세요.') + '\n\n**내 제품 이야기로 온 그 밖의 메일** ' + N.length + '가지\n' + (N.length ? N.slice(0, 14).map(function (o) { return '- ' + md(o.y.t) + ' **' + o.who.slice(0, 3).join(', ') + '** — ' + String(o.y.sj).replace(/\*/g, '').replace(/\s+/g, ' ').slice(0, 100) + (o.n > 1 ? ' (' + o.n + '통)' : '') + (o.my ? ' · 그 뒤 내가 답함' : ''); }).join('\n') + (N.length > 14 ? '\n- 외 ' + (N.length - 14) + '가지' : '') : '- 찾지 못했습니다') + '\n\n' + md(fr) + (m ? ' 부터' : ' 뒤로') + ' 온 메일을 편지함 목록에서 봤습니다. 다른 분들의 일 ' + ot + '가지와 시스템 알림, 광고 ' + sy + '통은 뺐습니다. 제목만 보고 골랐으니 자세한 것은 "' + (N[0] ? N[0].y.w + ' 님 메일 자세히' : '밤새 온 메일') + '" 로 이어서 물어 주세요.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return r && r.agent && /앱이 답 맨 앞에 이미 붙이는 목록/.test(String(r.q || '')) && String(q).length < 60 && root._pmAgent && root._pmAgent.backList ? { direct: '_qaBackAns9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** ✅ 말만 "결재 끝났어" (2026-12-31) — 내 기안함 몇 건만 보고 "특정할 수 없다" 고 했다. 곧 만드는 내 제품이 있으면 그 결재를, 그리고 내가 올린 것 가운데 안 끝난 것을 답한다 */
(function (root) {
    var apvDone9 = function (q) { return /^(그럼\s*|아\s*|근데\s*)?(그\s*)?결재\s*(는\s*|가\s*|들?\s*)?(다\s*|전부\s*|모두\s*)?(끝났|났|됐|되었|완료\s*(됐|되었)|떨어졌)\S{0,3}\s*\??$/.test(String(q || '').trim()); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.apvDone9 = apvDone9; return; }
    root._qaApvDone9 = async function () {
        var DAY = 864e5, d = new Date(), t0 = +new Date(d.getFullYear(), d.getMonth(), d.getDate()), md = function (t) { var x = new Date(t); return (x.getMonth() + 1) + '/' + x.getDate(); }, my = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', X = await Promise.all([root._qaProdApv9 ? root._qaProdApv9('이번 주 생산하는 거 결재 끝났어').catch(function () { return null; }) : null, root._qaWaitDocs9 ? root._qaWaitDocs9() : null, root._qaPlanTbl9 ? root._qaPlanTbl9().catch(function () { return null; }) : null]), a = X[0], W = X[1], T = (X[2] && X[2].R) || {};
        var soon = Object.keys(T).some(function (k) { var o = T[k], m = !o.old && /(\d{1,2})\/(\d{1,2})/.exec(o.prod || ''); if (!m) return false; var y = d.getFullYear() + (+m[1] - 1 < d.getMonth() - 6 ? 1 : 0), t = +new Date(y, m[1] - 1, +m[2]); return t >= t0 - DAY && t <= t0 + 8 * DAY; }), M = W ? W.filter(function (x) { return my && x.who === my; }) : null;
        var mine = M ? '**내가 올린 것 가운데 안 끝난 결재** ' + M.length + '건\n' + (M.length ? M.map(function (x) { return '- ' + md(x.t) + ' ' + x.title + ' — 지금 **' + (x.turn || '읽지 못함') + '** 님 차례'; }).join('\n') : '- 없음') : '⚠️ 결재함을 읽지 못했습니다. 그룹웨어 로그인을 확인해 주세요.';
        return a && soon ? a + '\n\n' + mine : '🔖 🧾 ' + mine + '\n\n다른 결재를 물으신 것이면 문서 이름이나 제품을 같이 말씀해 주세요.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); if (!apvDone9(q)) return r; var la = ''; try { for (var i = _ganttQaHistory.length - 1; i >= 0; i--) if (_ganttQaHistory[i].role === 'ai') { la = String(_ganttQaHistory[i].text || '').slice(0, 400); break; } } catch (e) { la = ''; } return !(r && r.direct && (r.direct !== '_qaApprStatus' || /결재|기안|의뢰서|품의/.test(la))) ? { direct: '_qaApvDone9', q: String(q) } : r; /* 방금 어떤 문서 이야기를 했으면 그 문서로 답하는 원래 길 */ }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return apvDone9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🚚 "1월에 몇 대 나가" · "○○ 어디로 보내는 거야" (2026-12-31) — 회의록에 있는데 못 찾았다고 했다. 고객과 말한 출하일(js/146 promise)과 그 회의록에서 목적지가 적힌 문장을 그대로, AI 0회 */
(function (root) {
    /** → {k:'many'|'where', m:달(0=안 말함)} | null */
    var shipAsk9 = function (q, now) {
        var s = String(q || '').trim(), d = new Date(now), cm = d.getMonth() + 1, m = /(\d{1,2})\s*월/.exec(s), mo = m ? +m[1] : /(이번|이)\s*달/.test(s) ? cm : /(다음|담)\s*달/.test(s) ? cm % 12 + 1 : 0; if (s.length > 40 || /샘플|메일|만들|생산|부품|자재|입고|파일|초안|써\s*줘|언제|왜|지난|작년|저번|했어|했지|나갔|보냈/.test(s) || mo > 12) return null;
        if (mo && (mo - cm + 12) % 12 > 6) return null;   // 지난 달을 물은 것
        if (mo && /몇\s*대|수량|얼마나/.test(s) && /나가|나갈|출하|보내/.test(s)) return { k: 'many', m: mo };
        if (/(어디로|어느\s*나라로?|어디)\s*(보내|나가|나갈|출하|가는|가나|가\s*\??$)/.test(s) && /\d+\s*대|출하|나가|제품/.test(s) || /(배송지|납품처|도착지|목적지)/.test(s) && /어디|알려|뭐|\?$/.test(s)) return { k: 'where', m: mo }; return null;
    };
    /** 말에 든 제품 이름·대수로 줄을 고른다. 없으면 전부 */
    var shipPick9 = function (q, P) { var U = String(q || '').toUpperCase(), T = (U.match(/[A-Z]{4,}|(?<!\d)\d{6}(?!\d)/g) || []), n = +((/(\d+)\s*대/.exec(U) || [])[1] || 0), A = T.length ? P.filter(function (p) { var z = (p.nm + ' ' + p.f).toUpperCase(); return T.some(function (t) { return z.indexOf(t) >= 0; }); }) : P, B = n ? A.filter(function (p) { return +p.n === n; }) : A; return { L: B.length ? B : A, named: T.length > 0 }; };
    /** 회의록 글에서 그 출하 문장 둘레의 목적지 문장 — 고르기만 하고 풀이하지 않는다 */
    var shipPlace9 = function (body, qs, others) {
        var b = String(body || '').replace(/\s+/g, ' '), o = []; qs.forEach(function (q) { var i = b.indexOf(String(q).replace(/\s+/g, ' ').slice(0, 24)); if (i < 0) return; var lo = Math.max(0, i - 1800), hi = i + 300; (others || []).forEach(function (x) { var h = String(x).replace(/\s+/g, ' ').slice(0, 24), j = b.indexOf(h); if (j >= 0 && j < i) lo = Math.max(lo, j + h.length); else if (j > i) hi = Math.min(hi, j); });   /* 다른 제품의 줄은 넘어가지 않는다 */ var z = b.slice(lo, hi); (z.match(/Deliver\w*\s[^.:]{0,30}?\bto\s+[A-Z][^.:]{2,50}|[A-Za-z]*\s?ETD\s*KTK\s*\d+\/\d+,?\s*ETA\s+[A-Z][A-Za-z]+\s+\d+\/\d+/g) || []).forEach(function (x) { x = x.trim().replace(/^[a-z]+(?=[A-Z][a-z]+ ETD)/, ''); if (o.indexOf(x) < 0 && !qs.some(function (y) { return String(y).replace(/\s+/g, ' ').indexOf(x) >= 0; })) o.push(x); }); }); return o.slice(0, 4);
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.shipAsk9 = shipAsk9; module.exports.shipPick9 = shipPick9; module.exports.shipPlace9 = shipPlace9; return; }
    root._qaShipTo9 = async function (q) {
        var md = function (t) { var x = new Date(t); return (x.getMonth() + 1) + '/' + x.getDate(); }, A = shipAsk9(q, Date.now()) || { k: 'many', m: 0 }, P = []; try { P = (await root._pmAgent.promise()) || []; } catch (e) { P = null; } if (!P) return '🔖 🚚 ⚠️ 회의록에서 출하 일정을 읽지 못했습니다. 잠시 뒤 다시 물어 주세요.';
        P = P.filter(function (p) { return !p.past && (!A.m || new Date(p.due).getMonth() + 1 === A.m); }); var K = shipPick9(root._qaNorm ? root._qaNorm(q) : q, P), L = K.L, tail = ' 이름 앞의 날짜는 우리 회사에서 나가는 날입니다. 회의 뒤에 전화나 다른 메일로 바뀐 것은 앱이 모릅니다.';
        if (!L.length) return '🔖 🚚 **' + (A.m ? A.m + '월에 나가기로 한 ' : '나가기로 한 ') + (K.named ? '그 제품을' : '제품을') + ' 고객 회의록에서 찾지 못했습니다.**' + (P.length ? '\n\n같은 때 나가는 다른 것\n' + P.slice(0, 5).map(function (p) { return '- ' + md(p.due) + ' ' + p.nm + ' ' + p.n + '대'; }).join('\n') : '') + '\n\n영업에서 따로 정한 출하는 영업 담당께 확인해 주세요.';
        var sum = L.reduce(function (a, p) { return a + (+p.n || 0); }, 0), src = L.map(function (p) { return md(p.t); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', '), warn = L.filter(function (p) { return p.warn; });
        if (A.k === 'many') return '🔖 🚚 **' + (A.m ? A.m + '월에 ' : '앞으로 ') + '고객께 나가기로 한 것은 ' + sum + '대입니다**\n\n| 나가는 날 | 제품 | 대수 |\n|---|---|---|\n' + L.map(function (p) { return '| ' + md(p.due) + ' | ' + p.nm + ' | ' + p.n + (p.warn ? ' ⚠️' : '') + ' |'; }).join('\n') + (warn.length ? '\n\n⚠️ ' + warn.map(function (p) { return p.nm + ' 는 생산이 ' + (p.pd ? md(p.pd) + ' 이라' : '더 늦어') + ' ' + md(p.due) + ' 에 나가기 어렵습니다.'; }).join(' ') : '') + '\n\n' + src + ' 고객 회의록에 적힌 것이고 샘플은 뺐습니다. 만드는 대수는 이와 다릅니다. "' + (A.m || new Date().getMonth() + 1) + '월에 몇 대 만들어" 라고 물어 주세요.';
        var body = ''; try { var hd = String(L[0].q).replace(/\s+/g, ' ').slice(0, 24), g = await root._qaSourcesFor('모든 프로젝트 업무'), C = []; ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, t = m && +new Date(String(m.date).replace(' ', 'T')); if (t && Math.abs(t - L[0].t) < 2 * 864e5 && !C.some(function (c) { return c.date === m.date && c.subject === m.subject; })) C.push(m); }); }); C = C.filter(function (m) { return /weekly|minutes?|meet|update|회의/i.test(m.subject || ''); }).slice(0, 6); for (var i = 0; i < C.length && !body; i++) { var f = root._mbFullBody ? await root._mbFullBody(C[i]) : C[i].body2000; f = String(typeof f === 'string' ? f : (f && (f.body || f.text)) || ''); if (f.replace(/\s+/g, ' ').indexOf(hd) >= 0) body = f; } } catch (e) { body = ''; }
        var W = shipPlace9(body, L.map(function (p) { return p.q; }), P.filter(function (p) { return L.indexOf(p) < 0; }).map(function (p) { return p.q; })), eta = L.filter(function (p) { return /ETA\s+[A-Z]/.test(p.q); });
        return '🔖 🚚 **' + (W.length || eta.length ? '고객 회의록에 적힌 도착지입니다' : '도착지는 고객 회의록에서 찾지 못했습니다') + '**\n\n' + L.slice(0, 6).map(function (p) { return '- ' + md(p.due) + ' ' + p.nm + ' ' + p.n + '대 — "' + String(p.q).slice(0, 110) + '"'; }).join('\n') + (W.length ? '\n\n**같은 회의록에서 받는 곳이 적힌 문장**\n' + W.map(function (x) { return '- "' + x + '"'; }).join('\n') : '') + '\n\n' + src + ' 회의록 문장 그대로입니다. 정확한 주소와 운송 방법은 영업 담당께 확인해 주세요.' + tail;
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return shipAsk9(q, Date.now()) && (!(r && r.direct) || r.direct === '_qaShipQty') ? { direct: '_qaShipTo9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return shipAsk9(q, Date.now()) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🎑 "설 전에 끝내야 하는 거 뭐야" (2026-12-31) — 간트 틀 줄을 읽고 출하·생산·자료 기한을 빠뜨렸다. 쉬기 시작하는 날은 앱 공휴일과 회사 일정(공동연차)에서, 할 일은 js/146 목록에서. AI 0회 */
(function (root) {
    var DAY = 864e5, preHol9 = function (q) { var s = String(q || '').trim(), m = /(설날|설|구정|추석|한가위)\s*(연휴\s*)?(쉬기\s*|되기\s*)?전(까지|에는|에|엔)?/.exec(s); return m && s.length < 40 && /할\s*(일|거|것|꺼)|해야|끝내|끝낼|마무리|챙길|챙겨|처리할/.test(s) && !/메일|초안|고객|팀원|팀은|공지|선물/.test(s) ? (/추석|한가위/.test(m[1]) ? '추석' : '설') : ''; };
    /** rest(날짜 0시) → 쉬는 날인가. 돌려주는 것: {a: 쉬기 시작, b: 마지막 쉬는 날, w: 쉬기 전 마지막 근무일} | null */
    var preSpan9 = function (k, now, hol, rest) {
        var n = new Date(now), t0 = +new Date(n.getFullYear(), n.getMonth(), n.getDate()), off = function (t) { var d = new Date(t).getDay(); return d === 0 || d === 6 || hol(t) || rest(t); }, nx = function (t, i) { var d = new Date(t); return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + i); };
        for (var i = 1; i < 330; i++) { var t = nx(t0, i), d = new Date(t), md = (d.getMonth() + 1) * 100 + d.getDate(); if (k === '설' ? md < 120 || md > 225 : md < 907 || md > 1012) continue; if (!hol(t) || !hol(nx(t, 1))) continue; /* 이틀 넘게 이어지는 쉬는 날 */ var a = t, b = t; while (off(nx(a, -1)) && nx(a, -1) > t0) a = nx(a, -1); while (off(nx(b, 1))) b = nx(b, 1); return { a: a, b: b, w: nx(a, -1) }; } return null;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.preHol9 = preHol9; module.exports.preSpan9 = preSpan9; return; }
    root._qaPreHol9 = async function (q) {
        var k = preHol9(q) || '설', ys = function (t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }, md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, wd = function (t) { return '일월화수목금토'.charAt(new Date(t).getDay()); }, hol = function (t) { try { return !!root.isHoliday(ys(t)); } catch (e) { return false; } }, p0 = preSpan9(k, Date.now(), hol, function () { return false; });
        if (!p0) return '🔖 🎑 앱 공휴일에서 ' + k + ' 쉬는 날을 찾지 못했습니다. 쉬기 시작하는 날짜를 넣어 물어 주세요.'; var EV = null, R = {}; try { var j = await Promise.race([fetch('http://127.0.0.1:5000/gw/events?from=' + ys(p0.a - 5 * DAY) + '&to=' + ys(p0.b + 5 * DAY)).then(function (r) { return r.json(); }), new Promise(function (z) { setTimeout(function () { z(null); }, 6000); })]); EV = j && j.ok ? j.events : null; } catch (e) { EV = null; }
        (EV || []).forEach(function (e) { if (!e.allDay || !/공동\s*연차|연휴|대체\s*공휴일|창립|휴무/.test(e.title || '')) return; var a = +new Date(String(e.start).slice(0, 10) + 'T00:00:00'), b = +new Date(String(e.end || e.start).slice(0, 10) + 'T00:00:00'); for (var t = a, n = 0; t <= b && n < 12; t += DAY, n++) R[ys(t)] = 1; }); var sp = preSpan9(k, Date.now(), hol, function (t) { return !!R[ys(t)]; }) || p0;
        var L = null, I = null; try { L = await root._pmAgent.monthLines({ max: 60, ms: 30000 }); I = await root._pmAgent.todo({ max: 80, ms: 30000 }); } catch (e) { /* 아래에서 말한다 */ } L = (L && (L.items || L)) || []; I = (I && I.items) || []; if (!L.length && !I.length) return '🔖 🎑 ' + k + ' 쉬기 전 마지막 근무일은 ' + md(sp.w) + '(' + wd(sp.w) + ')입니다.\n\n⚠️ 할 일 목록을 만들지 못했습니다. 한 번 더 물어 주세요.';
        var seen = {}, D = [], N = [], X = [], tx = function (z) { return String(z || '').replace(/^\d{1,2}\/\d{1,2}(~\d{1,2}\/\d{1,2})?\s*(?=생산|출하)/, '').replace(/ \(기한 \d+\/\d+\)$/, ''); }, add = function (due, t) { var key = String(t).replace(/\s+/g, '').slice(0, 30); if (seen[key]) return; seen[key] = 1; if (due && due < sp.a) D.push({ d: due, t: tx(t) }); else if (due && due <= sp.b + 7 * DAY) X.push('- ' + md(due) + ' ' + tx(t)); else if (!due && new RegExp('^' + (new Date(sp.a).getMonth() + 1) + '월 초').test(t)) X.push('- ' + t); else if (!due) N.push('- ' + t); };
        L.forEach(function (x) { var m = !x.due && /^(\d{1,2})\/(\d{1,2})/.exec(x.text || ''), y = new Date().getFullYear(), at = m ? +new Date(y + (+m[1] < new Date().getMonth() - 5 ? 1 : 0), m[1] - 1, +m[2]) : 0; add(+x.due || at, x.text); }); var PD = [], d0 = new Date().setHours(0, 0, 0, 0); I.forEach(function (x) { if (/^(sys|due)$/.test(x.kind) && x.due && +x.due < d0 && PD.length < 6) PD.push('- **' + md(+x.due) + ' 지남** ' + tx(x.short)); });   /* 이미 지난 기한이 목록에 없었다 */ I.forEach(function (x) { if (x.kind === 'nudge' && x.at && x.at < sp.a) add(+x.at, x.short); }); D = D.filter(function (x) { return !(PD.length && x.d < d0); }); D.sort(function (a, b) { return a.d - b.d; });
        return '🔖 🎑 **' + k + ' 쉬기 전 마지막 근무일은 ' + md(sp.w) + '(' + wd(sp.w) + ')이고, 그 전에 날짜가 정해진 일은 ' + D.length + '건입니다**\n쉬는 날 ' + md(sp.a) + '~' + md(sp.b) + (EV ? '' : ' (회사 일정을 읽지 못해 공동연차가 빠졌을 수 있습니다)') + (PD.length ? '\n\n**기한이 이미 지난 것** (끝내셨으면 넘기세요)\n' + PD.join('\n') : '') + '\n\n' + (D.length ? D.slice(0, 16).map(function (x) { return '- **' + md(x.d) + '** ' + x.t; }).join('\n') : '- 날짜가 정해진 일을 찾지 못했습니다') + (X.length ? '\n\n**쉬는 날에 걸릴 수 있는 것 — 날짜를 먼저 확인하세요**\n' + X.slice(0, 5).join('\n') : '') + (N.length ? '\n\n**날짜는 없지만 남아 있는 것**\n' + N.slice(0, 6).join('\n') + (N.length > 6 ? '\n- 그 밖에 ' + (N.length - 6) + '건' : '') : '') + '\n\n메일, 결재, 고객 회의록에 적힌 것입니다. 생산일은 예정이라 바뀔 수 있습니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return preHol9(q) && !(r && r.direct) ? { direct: '_qaPreHol9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return preHol9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** ☎ "이번 주에 누구랑 통화해야 돼" (2026-12-31) — '통화' 라는 낱말이 든 지난 메일을 찾아 두 달 전 일을 꼭 통화하라고 했다. 하실 일 목록(js/146)을 사람별로 모은다, AI 0회 */
(function (root) {
    var callAsk9 = function (q) { var s = String(q || '').replace(/[?？!.~]+$/, '').trim(); return s.length < 34 && /^((오늘|내일|지금|이번\s*주(에)?)\s*)?((내가|나)\s*)?(누구(누구)?\s*(랑|하고|와|한테|에게)?\s*(통화|전화|연락)\s*(를\s*)?(해야|하면|할)\S*(\s*(해|돼|되|되나|하나|할까|지|돼요))?|(통화|전화|연락)\s*(해야\s*)?(할|하는|되는)\s*(사람|분|데|곳)\S*(\s*(누구|있어|있나|알려\s*줘|정리해?\s*줘)\S*)?)$/.test(s); };
    /** 할 일 줄 → 사람별 [{n, d:가장 이른 날, L:[까닭]}]. 날짜 있는 분 먼저 */
    var callRows9 = function (I) {
        var P = {}; (I || []).forEach(function (x) {
            if (!/^(nudge|reply|apv)$/.test(x.kind)) return; var N = String(x.who || '').split(/\s*,\s*/).filter(Boolean), d = +x.at || +x.due || 0; if (!N.length || N.length > 3) return; var why = String(x.short || '').replace(/^\S+ 님( 외 \d+명)?\s*(께|이|의)?\s*/, '').replace(/^\d+\/\d+\s*(?=생산 전 확인)/, '').replace(/^께\s*/, ''); if (x.ecos && x.ecos.length) return x.ecos.forEach(function (e) { var p = P[e.who] = P[e.who] || { n: e.who, d: 0, L: [] }; if (d && (!p.d || d < p.d)) p.d = d; p.L.push('설계변경 ' + e.no + ' 결재를 생산 전에 끝낼 수 있는지' + (e.turn && e.turn.length ? ' (지금 ' + e.turn.join(', ') + ' 님 차례)' : '')); });
            N.forEach(function (n) { var p = P[n] = P[n] || { n: n, d: 0, L: [] }; if (d && (!p.d || d < p.d)) p.d = d; p.L.push(why); });
        }); return Object.keys(P).map(function (k) { return P[k]; }).sort(function (a, b) { return (a.d || 9e15) - (b.d || 9e15); });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.callAsk9 = callAsk9; module.exports.callRows9 = callRows9; return; }
    root._qaCall9 = async function () {
        var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, X = await Promise.all([root._pmAgent.todo({ max: 80, ms: 40000 }).catch(function () { return null; }), root._qaAwayBook9 ? root._qaAwayBook9(true).catch(function () { return []; }) : []]), I = (X[0] && X[0].items) || []; if (!X[0] || X[0].ok === false) return '🔖 ☎ 하실 일 목록을 만들지 못했습니다. 한 번 더 물어 주세요.';
        var R = callRows9(I), now = Date.now(), aw = {}; (X[1] || []).forEach(function (o) { if (o.a <= now && o.b + 864e5 > now) aw[o.n] = md(o.b) + ' 까지 ' + o.w; }); var A = R.filter(function (p) { return p.d; }), B = R.filter(function (p) { return !p.d; }), S = I.filter(function (x) { return x.kind === 'ship' && /안 맞음/.test(x.short || ''); });
        var bk = []; try { bk = root.AddressBook.load() || []; } catch (e) { bk = []; } var tel = function (n) { var L = bk.filter(function (x) { return x && x.name === n && x.name !== x.dept; }); return L.length === 1 ? L[0].mobile || L[0].phone || '' : ''; };   /* 같은 이름이 둘이면 번호를 적지 않는다 */
        var li = function (p) { return '- **' + p.n + ' 님**' + (tel(p.n) ? ' ' + tel(p.n) : '') + (p.d ? ' (' + md(p.d) + ' 생산·조립 전에)' : '') + (aw[p.n] ? ' ✈️ ' + aw[p.n] + ', 메일이 낫습니다' : '') + '\n' + p.L.slice(0, 3).map(function (z) { return '  - ' + z; }).join('\n'); };
        return '🔖 ☎ **' + (S.length ? '가장 먼저 영업 담당께 출하일을 맞춰 보세요**\n' + S.slice(0, 2).map(function (x) { return '- ' + String(x.short).replace(/ \(생산 일정과 안 맞음, 확인\)/, '') + ' — 생산 일정과 안 맞습니다'; }).join('\n') : R.length ? '연락하실 분은 ' + R.length + '명입니다**' : '꼭 연락하실 분은 찾지 못했습니다**') + (A.length ? '\n\n**생산·조립 전에 연락하실 분**\n' + A.slice(0, 6).map(li).join('\n') : '') + (B.length ? '\n\n**급하지 않지만 남아 있는 분**\n' + B.slice(0, 6).map(li).join('\n') + (B.length > 6 ? '\n- 그 밖에 ' + (B.length - 6) + '명' : '') : '') + '\n\n메일과 결재에서 답을 기다리거나 답하실 것을 사람별로 모은 것입니다. 이미 전화로 끝난 일은 앱이 모릅니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return callAsk9(q) && (!(r && r.direct) || r.direct === '_qaTopicWho9') ? { direct: '_qaCall9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return callAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🏷 "○○ 라벨 어떻게 됐어" · "라벨 준비됐어" (2026-12-31) — 프로젝트에 든 옛 글만 보고 답했다. 더 새 글이 업무 보관함에서 배치를 기다리고 있으면 그 글들로 답하고, 없으면 원래 길로. AI 0회 */
(function (root) {
    var LATE_ITEM9 = /라벨|스티커|지그|하네스|케이블|필름|브라켓|브래킷|글라스|박스/;
    var lateAsk9 = function (q) { var s = String(q || ''), m = LATE_ITEM9.exec(s); return m && s.length < 40 && /어떻게\s*(됐|되|돼)|준비\s*(는|가)?\s*(다|전부)?\s*(됐|되었|끝)|어디까지|진행\s*(상황|되고|중)/.test(s) && !/메일|초안|써\s*줘|만들|규격|사이즈|종류|결재/.test(s) ? m[0] : ''; };
    /** "○○ ○○ 어떻게 됐어" 의 알맹이 낱말. 둘 이상일 때만 — 한 낱말로는 엉뚱한 줄기를 고른다 */
    var lateToks9 = function (q) { var s = String(q || '').split(' — ')[0].trim(); if (s.length > 46 || !/(어떻게\s*(됐|되|돼)\S*|어디까지\s*(됐|왔|갔)\S*|준비\s*(다\s*)?(됐|되었)\S*)\s*[?？.!]*$/.test(s) || /메일|초안|써\s*줘|만들|규격|사이즈|종류|프로젝트|일정|오늘|이번|지난|하면|거야/.test(s)) return []; return s.replace(/(어떻게|어디까지|준비)[\s\S]*$/, '').split(/[\s,·]+/).map(function (x) { return x.replace(/(은|는|이|가|을|를|건)$/, function (z, a, i) { return i > 1 ? '' : z; }).replace(/^(\d+(?:\.\d+)?)\s*(인치|")$/, '$1').toUpperCase(); }).filter(function (x, i, a) { return x.length > 1 && !/^(지금|그거|우리|내가|관련|진행|고객|제품|업체)$/.test(x) && a.indexOf(x) === i; }); };
    /** 우리말로 물어도 영문 제목을 찾게(데이터) — 새 낱말은 한 줄 */
    var LATE_SYN9 = { '버튼': 'BUTTON', '업그레이드': 'UPGRADE', '브라켓': 'BRACKET', '브래킷': 'BRACKET', '캐스팅': 'CASTING', '에이징': 'AGING', '보드': 'BOARD', '커넥터': 'CONNECTOR', '패널': 'PANEL', '터치': 'TOUCH', '라벨': 'LABEL', '빛샘': 'LIGHT LEAK', '샘플': 'SAMPLE', '견적': 'QUOTATION|QUOTE|RFQ', '잔사': 'RESIDUE', '납기': 'L/T|LEAD TIME', '포장': 'PACKING|PACKAGING', '하네스': 'HARNESS', '렌즈': 'LENS', '금형': 'MOLD|TOOLING', '토퍼': 'TOPPER', '케이블': 'CABLE', '도면': 'DRAWING', '발주서': 'PO', 'PO': 'PO', '전원': 'POWER', '필름': 'FILM', '글라스': 'GLASS', '인증': 'CERTIF', '조명': 'LIGHTING' };
    /** 글자 하나만 다른 긴 영문 낱말(받은 제목의 오타) */
    var near9 = function (a, b) { if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false; var i = 0; while (i < a.length && a.charAt(i) === b.charAt(i)) i++; var j = 0; while (j < a.length - i && j < b.length - i && a.charAt(a.length - 1 - j) === b.charAt(b.length - 1 - j)) j++; return Math.max(a.length, b.length) - i - j <= 1; };
    var lateHit9 = function (k, u) { return [k].concat(LATE_SYN9[k] ? LATE_SYN9[k].split('|') : []).some(function (v) { if (/^[A-Z]{1,3}$/.test(v)) return new RegExp('(^|[^A-Z])' + v + '([^A-Z]|$)').test(u); var i = u.indexOf(v); if (i >= 0) return !(/^\d/.test(v) && /\d/.test(u.charAt(i - 1) || '')); return /^[A-Z]{7,}$/.test(v) && (u.match(/[A-Z]{6,}/g) || []).some(function (w) { return near9(v, w); }); }); };
    /** 보관함에서 기다리는 글(제목)로 줄기 하나 고르기 → 제목 | ''. TT = 같은 물음의 낱말 묶음들(그대로·다듬은 것) */
    var latePick9 = function (C, TT, now) {
        var best = null; C.forEach(function (m) { if (!m.t || now - m.t > 40 * 864e5) return; var u = String(m.sj).toUpperCase(); TT.forEach(function (T) { if (T.length < 2) return; var M = T.filter(function (k) { return lateHit9(k, u); }), n = M.length; if (n < (T.length > 3 ? 3 : 2) || !M.some(function (k) { return /[가-힣]/.test(k) || LATE_SYN9[k]; })) return;   /* 제품 이름·크기만 맞은 것은 고르지 않는다 */ var sc = n / T.length; if (!best || sc > best.sc + 0.01 || Math.abs(sc - best.sc) <= 0.01 && m.t > best.t) best = { sc: sc, t: m.t, sj: m.sj }; }); }); return best ? best.sj : '';
    };
    var sjKey9 = function (z) { return String(z || '').replace(/^(\s*(re|fw|fwd|e|답장|전달|회신|回复|答复|转发|trả lời)\s*[:：>]\s*)+/i, '').replace(/\s+/g, '').toLowerCase().slice(0, 60); };
    /** 같은 줄기인가 — 답장하며 제목 뒤에 말을 덧붙인 것도 */
    var sameSj9 = function (a, b) { var x = sjKey9(a), y = sjKey9(b), n = Math.min(x.length, y.length); return x === y || n >= 24 && x.slice(0, n) === y.slice(0, n); };
    /** 그 글에서 새로 쓴 부분의 알맹이 — 인용과 인사는 뺀다 */
    var newText9 = function (b, n) { var z = String(b || '').split(/-{2,}\s*Original Message|\n\s*(?:From|보낸\s*사람|발신)\s*[:：]|Thanks?\s*(?:&|and)\s*Best|Best\s*Regards|\*{10,}/i)[0].split(/\n+/).map(function (l) { return l.replace(/\s+/g, ' ').trim().replace(/^(hi|dear|hello)\s+[^,:]{1,25}[,:]\s*/i, ''); }).filter(function (l) { return l && !(l.length < 160 && /\bCorp(oration)?\b|\(ZIP|^[A-Z][a-z]+ Team \/|^(Sr\. )?Sales (&|and|Manager)/i.test(l)) && !(l.length < 45 && /^(안녕|수고|감사|dear|hi\b|hello|best|thank|kính|xin|trân|---|===|\*{3})/i.test(l)) && !/^\S{2,12}\s*(님|책임님?|매니저님?|팀장님?|선임님?)[.,]?$/.test(l) && !/^(tel|mobile|e-?mail|fax|address|연락처)\b/i.test(l) && !/^(\(주\)|㈜)|^연락처|광역시|https?:|^www\./.test(l); }).join(' '); return z.length > n ? z.slice(0, n) + '…' : z; };
    /** L=[{t,w,sj,b,wait}] → 줄기별(새 것 먼저), 가장 새 글이 보관함 것일 때만. P = 제품 낱말(없으면 []) */
    var lateRows9 = function (L, item, P, now) {
        var T = {}, U = {}; L.forEach(function (x) { if (!x.t || x.t > now + 864e5 || now - x.t > 40 * 864e5) return; var id = Math.round(x.t / 6e4) + sjKey9(x.sj); if (U[id]) { U[id].wait = U[id].wait && x.wait; return; } U[id] = x; var k = sjKey9(x.sj); (T[k] = T[k] || []).push(x); });
        return Object.keys(T).map(function (k) { return T[k].sort(function (a, b) { return b.t - a.t; }); }).filter(function (A) { var h = A.map(function (x) { return x.sj + ' ' + String(x.b).slice(0, 900); }).join(' ').toUpperCase(); return (A[0].sj.toUpperCase().indexOf(item.toUpperCase()) >= 0 || item === '라벨' && /label/i.test(A[0].sj)) && (!P.length || P.some(function (p) { return h.indexOf(p) >= 0; })); }).sort(function (a, b) { return b[0].t - a[0].t; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.lateAsk9 = lateAsk9; module.exports.lateRows9 = lateRows9; module.exports.lateToks9 = lateToks9; module.exports.latePick9 = latePick9; module.exports.newText9 = newText9; return; }
    var BACK9 = null, RAW9 = null, nq = root._qaNorm; if (typeof nq === 'function') { var nw = function (q) { RAW9 = { q: String(q || ''), at: Date.now() }; return nq.apply(this, arguments); }; Object.keys(nq).forEach(function (k) { nw[k] = nq[k]; }); root._qaNorm = nw; }   /* 다듬기 전 말도 본다 — 다듬으며 제품 이름이 바뀐다 */ root._qaPartLate9 = async function (q) {
        var late0 = false, boxN = 0, bk = BACK9 || {}, go = function () { var f = bk.d && root[bk.d]; return f ? f.call(root, bk.q || q) : ''; }, item = lateAsk9(q), one = bk.sj || ''; if (!item && !one) return go(); var L = [], nm = function (se) { var e = (/[\w.+-]+@[\w.-]+/.exec(se || '') || [''])[0].toLowerCase(), b = []; try { b = root.AddressBook.load() || []; } catch (x) { b = []; } var h = e && b.filter(function (p) { return p && p.name !== p.dept && String(p.email || '').toLowerCase() === e; })[0]; return h ? h.name : String(se || '').replace(/["<].*$|<.*$/g, '').trim() || e; }, add = function (m, w) { if (!m || m.approval || !m.date || root._isPrivMail && root._isPrivMail(m.subject)) return; L.push({ t: +new Date(String(m.date).replace(' ', 'T')), w: nm(m.sender), sj: m.subject || '', b: m.reply || m.body2000 || '', wait: w }); };
        try { (((await root._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs || []).forEach(function (s) { (s.gd || []).forEach(function (r) { if (r) add(r._mailRaw, false); }); }); (root._qaCards() || []).forEach(function (c) { if (c) add(c.mailRaw, c.status === '대기'); }); } catch (e) { return go(); }
        if (one) try { /* 배치도 안 된 더 새 글이 편지함에 있으면 앞부분이라도 */ var nt = L.filter(function (x) { return sameSj9(x.sj, one); }).reduce(function (a, x) { return Math.max(a, x.t); }, 0), bx = await Promise.race([root._qaBoxLater9(Date.now() - 20 * 864e5), new Promise(function (z) { setTimeout(function () { z(null); }, 6000); })]); late0 = !bx; (bx || []).forEach(function (y) { if (y.t > nt + 18e4 && sameSj9(y.sj, one)) { L.push({ t: y.t, w: /@/.test(y.f || '') ? nm('<' + y.f + '>') : y.w || y.f || '보낸 분 모름', sj: y.sj || '', b: String(y.c || ''), wait: true }); boxN++; } }); } catch (e) { late0 = true; }
        var Q = String(root._qaNorm ? root._qaNorm(q) : q).toUpperCase(), R = one ? lateRows9(L.filter(function (x) { return sameSj9(x.sj, one); }).map(function (x) { return { t: x.t, w: x.w, sj: one, b: x.b, wait: x.wait }; }), '', [], Date.now()) : lateRows9(L, item, (Q.match(/[A-Z]{4,}|(?<!\d)\d{6}(?!\d)/g) || []), Date.now()); if (!R.length || !one && !R[0][0].wait) return go();
        var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, N = R[0][0], cnt = R.slice(0, 3).reduce(function (a, A) { return a + A.filter(function (x) { return x.wait; }).length; }, 0);
        var aw = null; try { aw = ((await root._qaAwayBook9(false)) || []).filter(function (z) { /* 앱에 든 메일로 — 막 연 첫 물음에 편지함까지 읽으면 30초 */ return z.a <= Date.now() && z.b + 864e5 > Date.now() && R[0].slice(0, 4).some(function (x) { return x.w === z.n; }); })[0]; } catch (e) { aw = null; }
        return '🔖 🏷 **' + (one ? '그 ' : item + ' ') + '이야기의 가장 새 글은 ' + md(N.t) + ' ' + N.w + ' 님이 쓴 것입니다**\n\n' + R.slice(0, 2).filter(function (A, i) { return !i || N.t - A[0].t < 14 * 864e5; }).map(function (A, i) { return '**' + A[0].sj.replace(/^(\s*(re|fw|fwd|e)\s*[:：]\s*)+/i, '').slice(0, 80) + '** (' + A.length + '통, 새 것부터)\n' + A.slice(0, i ? 1 : 4).map(function (x, j) { return '- ' + md(x.t) + ' ' + x.w + ': "' + (newText9(root._qaMaskSecret ? root._qaMaskSecret(x.b) : x.b, i ? 90 : !j ? 700 : 170) || '(글 없음, 첨부만)') + '"'; }).join('\n'); }).join('\n\n') + (boxN ? '\n\n가장 새 글 ' + boxN + '통은 편지함에서 앞부분만 읽었습니다. 원문을 열어 보세요.' : late0 ? '\n\n⚠️ 편지함은 제때 읽지 못해 더 새 글이 있을 수 있습니다.' : '') + '\n\n이 가운데 ' + Math.max(0, cnt - boxN) + '통은 업무 보관함에서 배치를 기다리고 있어 프로젝트에는 아직 없습니다. 메일 문장을 그대로 옮긴 것이고, 다 끝났는지는 앱이 정하지 않았습니다. 마지막으로 쓰신 분께 확인해 주세요.' + (aw ? ' ' + aw.n + ' 님은 ' + md(aw.b) + ' 까지 ' + aw.w + '입니다.' : '');
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); var one = ''; if (!r || r.agent || /^_qa(Hist5W|DoneYet|AnyTopic|TopicStatus|ProjStatusView)$/.test(r.direct || '')) { var T1 = lateToks9(q); if (T1.length > 1) { try { one = latePick9((root._qaCards() || []).filter(function (c) { return c && c.status === '대기' && c.mailRaw && !c.mailRaw.approval && !(root._isPrivMail && root._isPrivMail(c.mailRaw.subject)); }).map(function (c) { return { t: +new Date(String(c.mailRaw.date).replace(' ', 'T')), sj: c.mailRaw.subject || '' }; }), [T1, lateToks9(root._qaNorm ? root._qaNorm(q) : q)].concat(RAW9 && Date.now() - RAW9.at < 4000 ? [lateToks9(RAW9.q)] : []), Date.now()); } catch (e) { one = ''; } } if (one) { BACK9 = { sj: one, d: r && r.direct, q: r && r.q || q }; return { direct: '_qaPartLate9', q: String(q) }; } }
        if (!lateAsk9(q) || r && r.direct && !/^_qa(Hist5W|DoneYet|ProjStatusView|TopicStatus)$/.test(r.direct) || !(r && r.direct)) return r; BACK9 = { d: r.direct, q: r.q || q }; return { direct: '_qaPartLate9', q: String(q) }; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 🌱 "새로 시작하는 개발 뭐 있어" · "다음 개발 뭐 시작해" (2026-12-31) — 프로젝트 목록만 보고 못 찾았다고 했다. 새 개발은 결재함의 개발 의뢰서·프로젝트 코드·발의서로 시작한다. 읽기만, AI 0회 */
(function (root) {
    var newDevAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 40 && /((새로|새|신규|다음)\s*(로\s*)?(시작\S*\s*)?(개발|과제)|개발\s*의뢰)/.test(s) && /(뭐|있어|있나|있지|시작해|시작하|들어왔|들어온|왔어|온\s*거|알려|보여)/.test(s) && !/메일|초안|써\s*줘|작성|만들|일정|부품|코드|코스트|단가|누가|담당|왜|언제|빠진|비슷/.test(s); };
    /** 문서 → 종류별로 묶어 새 것부터. days 안의 것만 */
    var newDevRows9 = function (D, now, days) {
        var K = [['개발 의뢰서', /^개발\s*의뢰서/], ['프로젝트 코드', /프로젝트\s*코드/], ['발의서', /발의서/]], H = {}; return K.map(function (k) { return { k: k[0], L: (D || []).filter(function (d) { var t = +new Date(d.draftedAt); if (H[d.id] || !k[1].test(d.formName || '') || !(now - t < days * 864e5)) return false; H[d.id] = 1; return true; }).map(function (d) { return { t: +new Date(d.draftedAt), ti: String(d.title || '').replace(/<[^>]*>/g, '').replace(/^\s*\[[^\]]*(발의서|신청서)\]\s*|^\s*(프로젝트\s*코드\s*등록\s*신청서|개발\s*의뢰서)\s*[_:\s]*|\s*개발\s*의뢰서\s*$/g, '').replace(/^\((.*)\)$/, '$1').trim(), w: d.drafterName || '', dp: d.drafterDept || '', st: /완료/.test(d.status || '') ? '' : d.status || '' }; }).sort(function (a, b) { return b.t - a.t; }) }; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.newDevAsk9 = newDevAsk9; module.exports.newDevRows9 = newDevRows9; return; }
    root._qaNewDev9 = async function () {
        var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, D = [], ok = 0; await Promise.all(['개발 의뢰서', '프로젝트코드', '발의서'].map(async function (k) { try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&size=60&searchtype=formName&keyword=' + encodeURIComponent(k))).json(); if (j && j.docs) { ok++; D = D.concat(j.docs); } } catch (e) { /* 아래에서 말한다 */ } })); if (!ok) return '🔖 🌱 ⚠️ 결재함을 읽지 못해 새 개발을 말씀드리지 못합니다. 그룹웨어 로그인을 확인해 주세요.';
        var R = newDevRows9(D, Date.now(), 150), A = R[0].L, li = function (x) { return '- ' + md(x.t) + ' **' + x.ti + '** — ' + x.w + ' 님' + (x.dp ? '(' + x.dp + ')' : '') + (x.st ? ' · ' + x.st : ''); }, rest = R.slice(1).filter(function (g) { return g.L.length; });
        return '🔖 🌱 **' + (A.length ? '가장 새로 의뢰된 개발은 ' + md(A[0].t) + ' ' + A[0].ti + ' 입니다' : '다섯 달 안에 올라온 개발 의뢰서를 찾지 못했습니다') + '**' + (A.length ? '\n\n**개발 의뢰서** (영업이 새 개발을 부탁한 것)\n' + A.slice(0, 6).map(li).join('\n') : '') + rest.map(function (g) { return '\n\n**' + (g.k === '발의서' ? '연구개발과제 발의서' : '프로젝트 코드 신청') + '** (개발팀이 시작한 것)\n' + g.L.slice(0, 5).map(li).join('\n'); }).join('') + (ok < 3 ? '\n\n⚠️ 결재함 일부를 읽지 못해 빠진 것이 있을 수 있습니다.' : '') + '\n\n결재함에서 다섯 달 안의 것을 봤고, 나에게 보이는 문서만입니다. 아직 의뢰서가 없는 개발은 앱이 모르니 영업이나 팀장님께 확인해 주세요.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return newDevAsk9(q) && !(r && r.direct) ? { direct: '_qaNewDev9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return newDevAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** ⏱ "점심 전에 끝낼 수 있는 거 뭐야" · "금방 끝나는 거" (2026-12-31) — 간트에서 이름만 있는 줄을 권했다. 하실 일(js/146)에서 눌러서 끝나는 것과 메일 한 통이면 되는 것만. 걸리는 시간은 모르니 적지 않는다 */
(function (root) {
    var quickAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 40 && /(점심\s*(시간\s*)?전|금방|빨리|잠깐|짬|\d+\s*분\s*(안|만)에|회의\s*전)\S*/.test(s) && /(끝낼|끝나는|할|해치울|처리할)\s*(수\s*(있는|있을)\s*)?(만한\s*)?(거|것|일|꺼)/.test(s) && !/메일|초안|보고|고객|생산|준비|써\s*줘/.test(s); };
    var quickSplit9 = function (I) { var O = { sys: [], mail: [], big: [] }; (I || []).forEach(function (x) { var t = String(x.short || ''); if (x.kind === 'sys') O.sys.push(x); else if (x.kind === 'reply' || x.kind === 'nudge' || x.kind === 'apv') O.mail.push(x); else if (/^(boss|cover|due|dec)$/.test(x.kind) && t) O.big.push(x); }); O.mail.sort(function (a, b) { return (+a.at || +a.due || 9e15) - (+b.at || +b.due || 9e15); }); return O; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.quickAsk9 = quickAsk9; module.exports.quickSplit9 = quickSplit9; return; }
    root._qaQuick9 = async function () {
        var r = null; try { r = await root._pmAgent.todo({ max: 80, ms: 40000 }); } catch (e) { r = null; } if (!r || r.ok === false) return '🔖 ⏱ 하실 일 목록을 만들지 못했습니다. 한 번 더 물어 주세요.'; var O = quickSplit9(r.items), md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, li = function (x) { var d = +x.at || 0; return '- ' + String(x.short).replace(/^시스템 입력:\s*/, '') + (d && !/^\d+\/\d+/.test(x.short) ? ' · ' + md(d) + ' 전에' : ''); }, n = Math.min(O.sys.length, 4) + Math.min(O.mail.length, 4);
        return '🔖 ⏱ **' + (n ? '짧게 끝낼 수 있는 것은 ' + n + '가지입니다' : '짧게 끝낼 만한 것은 찾지 못했습니다') + '**' + (O.sys.length ? '\n\n**시스템에서 누르면 끝나는 것**\n' + O.sys.slice(0, 4).map(li).join('\n') : '') + (O.mail.length ? '\n\n**메일이나 전화 한 번이면 되는 것** (급한 것부터)\n' + O.mail.slice(0, 4).map(li).join('\n') + (O.mail.length > 4 ? '\n- 그 밖에 ' + (O.mail.length - 4) + '건' : '') : '') + (O.big.length ? '\n\n**시간을 따로 잡으셔야 하는 것**\n' + O.big.slice(0, 4).map(li).join('\n') : '') + '\n\n메일, 결재, 시스템 알림에서 모은 하실 일입니다. 이미 하신 것은 "오늘 할 일" 답에서 끝냈다고 말씀해 주시면 빠집니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return quickAsk9(q) && !(r && r.direct) ? { direct: '_qaQuick9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return quickAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🧳 "3/6 생산에 누가 가 있어" · "이번 주 비나 현장에 누구 있어" (2026-12-31) — 출장 기간은 메일에만 있어 모른다고 했다. 본인이 적은 출장 기간과 그날 만드는 내 제품을 잇는다. 읽기만, AI 0회 */
(function (root) {
    var DAY = 864e5;
    /** → {a, b, say} | null */
    var siteAsk9 = function (q, now) {
        var s = String(q || '').trim(); if (s.length > 40 || !/생산|비나|VINA|베트남|현장|공장/i.test(s) || !/(누가|누구|누군가)\s*(가\s*있|나가\s*있|있|가\b|가나|가\s*\??$|와\s*있|남)/.test(s) || /메일|초안|문의|담당|물어|연락|전화|언제/.test(s)) return null;
        var n = new Date(now), t0 = +new Date(n.getFullYear(), n.getMonth(), n.getDate()), mo = +new Date(n.getFullYear(), n.getMonth(), n.getDate() - (n.getDay() + 6) % 7), m = /(?:^|[^\d\/])(1[0-2]|0?[1-9])\s*(?:\/|월)\s*(3[01]|[12]\d|0?[1-9])(?!\d)/.exec(s); if (m) { var t = +new Date(n.getFullYear(), m[1] - 1, +m[2]); if (t < t0 - 150 * DAY) t = +new Date(n.getFullYear() + 1, m[1] - 1, +m[2]); return { a: t, b: t, say: +m[1] + '/' + +m[2] }; }
        return /다음\s*주/.test(s) ? { a: mo + 7 * DAY, b: mo + 11 * DAY, say: '다음 주' } : /이번\s*주/.test(s) ? { a: mo, b: mo + 4 * DAY, say: '이번 주' } : /내일/.test(s) ? { a: t0 + DAY, b: t0 + DAY, say: '내일' } : { a: t0, b: t0, say: '오늘' };
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.siteAsk9 = siteAsk9; return; }
    root._qaOnSite9 = async function (q) {
        var A = siteAsk9(q, Date.now()) || siteAsk9('오늘 비나에 누가 있어', Date.now()), md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, X = await Promise.all([root._qaAwayBook9(false).catch(function () { return null; }), root._qaPlanTbl9 ? root._qaPlanTbl9().catch(function () { return null; }) : null, root._qaMyCodes9(), root._qaSourcesFor('모든 프로젝트 업무').catch(function () { return null; })]); if (!X[0]) return '🔖 🧳 출장 메일을 읽지 못했습니다. 잠시 뒤 다시 물어 주세요.';
        var bk = []; try { bk = root.AddressBook.load() || []; } catch (e) { bk = []; } var VN = /VINA|비나|베트남|vietnam/i, T = X[0].filter(function (o) { return /출장/.test(o.w) && o.a <= A.b && o.b >= A.a; }), S = T.filter(function (o) { return VN.test([o.sj, o.s, o.tx].join(' ')); }), E = T.filter(function (o) { return S.indexOf(o) < 0; }), M = [], add = function (m) { if (m && !m.approval && m.date) M.push(m); };
        ((X[3] && X[3].srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { if (r) add(r._mailRaw); }); }); try { (root._qaCards() || []).forEach(function (c) { if (c) add(c.mailRaw); }); } catch (e) { /* 보관함 없이 */ }
        var why = function (o) { var L = M.filter(function (m) { var t = +new Date(String(m.date).replace(' ', 'T')); return t > o.a - 40 * DAY && t < o.b + DAY && String(m.sender || '').toLowerCase().indexOf(o.e) >= 0 && /출장/.test(m.subject || '') && /지원|대응|생산/.test(m.subject || ''); }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); })[0]; return L ? String(L.subject).replace(/^(\s*(re|fw|fwd)\s*:\s*)+/i, '').slice(0, 90) : ''; }, li = function (o) { var h = bk.filter(function (p) { return p && p.name !== p.dept && String(p.email || '').toLowerCase() === o.e; })[0], w = why(o); return '- **' + (h ? h.name : o.n) + ' 님** ' + md(o.a) + '~' + md(o.b) + (h && (h.mobile || h.phone) ? ' · ' + (h.mobile || h.phone) : '') + (w ? '\n  - 출장 메일: "' + w + '"' : ''); };
        var R = (X[1] && X[1].R) || {}, C = X[2] || {}, inn = function (v) { var hit = false; String(v || '').replace(/(\d{1,2})\/(\d{1,2})(?:\s*~\s*(?:(\d{1,2})\/)?(\d{1,2}))?/g, function (z, m, d, m2, d2) { var y = new Date(A.a).getFullYear(), a = +new Date(y, m - 1, +d), b = d2 ? +new Date(y, (m2 || m) - 1, +d2) : a; if (a <= A.b && b >= A.a) hit = true; return z; }); return hit; }, P = Object.keys(R).filter(function (k) { return C[k] && !R[k].old && (inn(R[k].prod) || inn(R[k].note)); });
        return '🔖 🧳 **' + A.say + ' 비나에 가 계신 분은 ' + (S.length ? S.length + '명입니다' : '메일에서 찾지 못했습니다') + '**' + (S.length ? '\n\n' + S.map(li).join('\n') : '') + (P.length ? '\n\n**그때 만드는 내 제품**\n' + P.map(function (k) { return '- ' + k + ' ' + R[k].name + ' · ' + (R[k].note || R[k].prod); }).join('\n') : '') + (E.length ? '\n\n**어디로 가는지 안 적힌 출장**\n' + E.slice(0, 5).map(li).join('\n') : '') + '\n\n메일에 본인이 적은 출장만입니다. 비나 현지 직원과, 메일로 안 알린 출장은 앱이 모릅니다. 그 제품을 맡아 가신 것인지도 확인해 주세요.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return siteAsk9(q, Date.now()) && (!r || r.agent || !r.direct || r.direct === '_qaTripWhen') ? { direct: '_qaOnSite9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return siteAsk9(q, Date.now()) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🗂 "○○ 지금까지 불량 뭐 있었어" (2026-12-31) — 같은 뜻의 "불량 이력 정리해줘" 는 번호를 고르는 짧은 표인데 이 말만 긴 글로 답했다 → 같은 길로 */
(function (root) {
    var badSay9 = function (q) { var m = /^(.{2,24}?)\s*(지금까지|그동안|여태(까지)?|이제까지|최근에?)?\s*(에|에서|의|은|는)?\s*(불량|이슈|품질\s*문제|문제)(는|은|가|이)?\s*(뭐|뭐뭐|어떤\s*(거|게)|무슨\s*일)\s*(가\s*)?(있었|나왔|생겼|났었)\S*\s*[?？.]*$/.exec(String(q || '').trim()); if (!m || /오늘|어제|이번|지난|고객|현장|비나|메일/.test(m[1])) return ''; return m[1].replace(/\s*(지금까지|그동안|여태까지|여태|이제까지|최근)\s*$/, '').trim() + ' 불량 이력 정리해줘'; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.badSay9 = badSay9; return; }
    var nq = root._qaNorm; if (typeof nq === 'function') { var w = function (q) { var z = badSay9(q); return nq.call(this, z || q); }; Object.keys(nq).forEach(function (k) { w[k] = nq[k]; }); root._qaNorm = w; }
})(typeof window !== 'undefined' ? window : globalThis);

/** 🏭 "○○ 2월 생산 되는 거 맞아" (2026-12-31) — 같은 말이 든 다른 분 프로젝트로 답했다. 내 제품을 먼저 보고 일정표·고객과 말한 출하일·쉬는 날을 나란히 놓는다. 읽기만, AI 0회 */
(function (root) {
    var DAY = 864e5, ALIAS = { '토퍼': 'TOPPER', '탑퍼': 'TOPPER', 'TPR': 'TOPPER' };
    /** → {w:[제품 낱말], m:달} | null */
    var planChk9 = function (q) {
        var s = String(q || '').replace(/[?？!.~]+$/, '').trim(); if (s.length > 40 || !/생산|만드/.test(s) || !/(맞아|맞나|맞지|확정|되는\s*거야|하는\s*거야|그대로야|변동\s*없)\S*$/.test(s) || /메일|초안|결재|몇\s*대|누가|왜/.test(s)) return null;
        var m = /(\d{1,2})\s*월/.exec(s), W = (s.replace(/(\d{1,2})\s*월\s*(초|중순|말)?(에)?|생산|만드\S*|되는|하는|거|게|맞\S*|확정\S*|일정|날짜|그대로\S*|변동\s*없\S*|이야|야$|진짜|정말/g, ' ').match(/[A-Za-z][A-Za-z0-9]{1,}|\d{6}|\d{1,2}\.\d|[가-힣]{2,}/g) || []).map(function (x) { x = x.replace(/(은|는|이|가)$/, '').toUpperCase(); return ALIAS[x] || x; }); return W.some(function (x) { return !/^\d{1,2}\.\d$/.test(x); }) ? { w: W, m: m ? +m[1] : 0 } : null;
    };
    /** 출하 약속 한 줄에 붙일 말 — 우리 생산이 더 늦은 것, 회의록에 덧붙은 말(늘어남·기다림) */
    var shipNote9 = function (x) { var m = /[-–]\s*((?:increas|decreas|reduc|waiting|hold|pend|TBD|delay)[A-Za-z0-9&' ]{0,40})/i.exec(String(x.q || '')); return (x.warn && x.pd ? ' · ⚠️ 우리 생산 예정 ' + (new Date(x.pd).getMonth() + 1) + '/' + new Date(x.pd).getDate() + ' 이 더 늦음' : '') + (m ? ' · 회의록에 덧붙은 말 "' + m[1].trim() + '"' : ''); };
    root._qaShipNote9 = shipNote9;
    /** 고객 회의록 앞머리의 생산·출하 줄 → 한 줄씩. 공장 일정과 달라도 어느 쪽이 맞다고 하지 않는다 */
    var mpSay9 = function (L, files, tp) { var d9 = function (t) { return new Date(t).getMonth() + 1 + '/' + new Date(t).getDate(); }; return (L || []).filter(function (x) { return x && x.mp && (x.mp.prod || x.mp.etd) && (x.f || []).some(function (f) { return files.indexOf(String(f).replace(/\.json$/, '')) >= 0; }) && (!tp || /topper/i.test(x.name)); }).map(function (x) { return '- ' + x.name + ': ' + [x.mp.parts ? '마지막 부품 ' + d9(x.mp.parts) : '', x.mp.prod ? '생산 시작 ' + d9(x.mp.prod) : '', x.mp.etd ? '출하 ' + d9(x.mp.etd) : ''].filter(Boolean).join(' · ') + (x.t ? ' (' + d9(x.t) + ' 회의록)' : ''); }); };
    /** 내 프로젝트인데 일정표에 줄이 없나 */
    var planMine9 = function (C, W) { return Object.keys(C || {}).some(function (k) { var z = (k + ' ' + (C[k] !== 1 ? C[k] : '')).toUpperCase(); return C[k] && W.every(function (w) { return z.indexOf(w) >= 0; }); }); };
    /** 일정표 줄에서 낱말이 모두 맞는 내 제품. '생산 때' 가 옛 일정표에만 있으면 old */
    var planRows9 = function (R, C, W) { return Object.keys(R || {}).filter(function (k) { var z = (k + ' ' + R[k].name + ' ' + (C[k] && C[k] !== 1 ? C[k] : '')).toUpperCase(); return C[k] && W.every(function (w) { return z.indexOf(w) >= 0; }); }).map(function (k) { return R[k]; }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.planChk9 = planChk9; module.exports.planRows9 = planRows9; module.exports.shipNote9 = shipNote9; module.exports.mpSay9 = mpSay9; module.exports.planMine9 = planMine9; return; }
    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    root._qaPlanChk9 = async function (q) {
        var A = planChk9(root._qaPlanChkQ9 || q) || planChk9(q), X = await Promise.all([root._qaPlanTbl9().catch(function () { return null; }), root._qaMyCodes9(), root._pmAgent.promise().catch(function () { return []; })]), T = X[0], C = X[1] || {}; if (!T || !T.R || !A) return '🔖 🏭 생산 일정표를 읽지 못했습니다. 잠시 뒤 다시 물어 주세요.';
        try { (((await root._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs || []).forEach(function (s) { (((s.open ? root.tabData : s.td) || {}).projectModels || []).forEach(function (m) { var c = String(m.KTKPN || '').slice(0, 6); if (C[c]) C[c] = String(s.file || ''); }); }); } catch (e) { /* 파일 이름 없이 */ }
        var P = planRows9(T.R, C, A.w); if (!P.length) return '🔖 🏭 **생산 일정표(' + md(T.t) + ')에 이 제품은 없습니다**\n\n아직 확정된 생산 날짜를 찾지 못했습니다. ' + T.w + ' 님이 보내신 일정 메일을 본 것이라, 그 뒤 정해졌는지는 그분께 확인해 주세요.';
        var tp = P.every(function (p) { return /topper/i.test(p.name); }), S = (X[2] || []).filter(function (x) { return !x.past && P.some(function (p) { return String(C[p.no]).replace(/\.json$/, '') === String(x.f).replace(/\.json$/, ''); }) && (!tp || /topper/i.test(x.nm)); }), mp9 = mpSay9((X[2] || []).mp, P.map(function (p) { return String(C[p.no]).replace(/\.json$/, ''); }), tp), old = P.filter(function (p) { return p.old; }), m0 = A.m || 0, hol = [], y = new Date().getFullYear(), mo = new Date().getMonth() + 1; if (m0) { for (var d = 1; d < 29; d++) { var t = new Date(y + (m0 < mo - 5 ? 1 : 0), m0 - 1, d), k = t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + d).slice(-2); try { if (root.isHoliday(k)) hol.push(md(+t)); } catch (e) { break; } } }
        return '🔖 🏭 **' + (old.length === P.length ? '아직 확정으로 보기 어렵습니다. 가장 새 일정표(' + md(T.t) + ')에는 없습니다' : '생산 일정표에 있습니다. ' + P.filter(function (p) { return !p.old; }).map(function (p) { return p.no + ' ' + p.prod; }).join(', ')) + '**\n\n' + P.map(function (p) { return '- ' + p.no + ' ' + p.name + ' · 생산 ' + (p.prod || '날짜 없음') + (p.note ? ' (' + p.note + ')' : ''); }).join('\n') + (S.length ? '\n\n**고객에게 말한 출하** (회의록)\n' + S.slice(0, 12).map(function (x) { return '- ' + md(x.due) + ' ' + x.nm + ' ' + x.n + '대' + shipNote9(x); }).join('\n') : '') + (mp9.length ? '\n\n**같은 회의록에 따로 적힌 생산 날짜**\n' + mp9.join('\n') + '\n공장 일정이나 위 출하일과 다르면 어느 쪽이 맞는지 고객·생산에 확인하셔야 합니다.' : '') + (hol.length > 1 ? '\n\n⚠️ ' + m0 + '월에는 ' + hol[0] + '~' + hol[hol.length - 1] + ' 이 쉬는 날입니다. 회사와 비나의 공동연차까지 더하면 더 깁니다.' : '') + '\n\n생산 날짜는 일정 메일을 보내신 ' + T.w + ' 님께 확인하시면 됩니다.' + (function () { try { var h = root._pmAgent.heard ? String(root._pmAgent.heard(P.map(function (p) { return p.no; })) || '').trim() : ''; return h ? '\n\n' + h : ''; } catch (e) { return ''; } })(); // 사용자가 들은 말로 적어 둔 날짜(js/146)
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); if (!planChk9(q) || r && r.direct && !/^_qa(DoneYet|AnyTopic|TopicStatus|WhenTopic)$/.test(r.direct)) return r; var T = root._qaPlanT9; /* 표를 읽어 둔 뒤에만 내 제품인지 안다 */ var W9 = planChk9(q).w; if (T && !planRows9(T.R, T.C, W9).length && !planMine9(T.C, W9)) return r; return T ? { direct: '_qaPlanChk9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { var a = planChk9(q), T = root._qaPlanT9; return a && T && (planRows9(T.R, T.C, a.w).length || planMine9(T.C, a.w)) ? false : sy.apply(this, arguments); };
    // 물음에 '생산 … 맞아' 가 들면 보내기 전에 표를 읽어 둔다
    var hk = function () { var sd = root.sendGanttQaMessage; if (typeof sd !== 'function' || !sd._say9 || !sd._when9) { setTimeout(hk, 500); return; } if (sd._plan9) return; /* 바깥 길들이 갈래를 정하기 전에 표를 읽어야 하므로 맨 바깥에 둔다 */ var ws = async function () { try { var el = root.document.getElementById('gantt-qa-input'), v = el && el.value; if (v && planChk9(v)) { var g = await Promise.race([Promise.all([root._qaPlanTbl9(), root._qaMyCodes9()]), new Promise(function (z) { setTimeout(function () { z(null); }, 30000); })]); if (g && g[0]) { var C = g[1] || {}; (((await root._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs || []).forEach(function (s) { (((s.open ? root.tabData : s.td) || {}).projectModels || []).forEach(function (m) { var c = String(m.KTKPN || '').slice(0, 6); if (C[c]) C[c] = String(s.file || ''); }); }); root._qaPlanT9 = { R: g[0].R, C: C }; } } } catch (e) { /* 원래 길로 */ } return sd.apply(this, arguments); }; Object.keys(sd).forEach(function (k) { ws[k] = sd[k]; }); ws._plan9 = 1; root.sendGanttQaMessage = ws; }; if (root.document) hk();
})(typeof window !== 'undefined' ? window : globalThis);

/** 📅 "1월에 나 없으면 안 되는 날 언제야" (2026-12-31) — 간트 틀 줄의 마감일로 답했다. 생산·조립·출하·자료 기한이 있는 날과 비교적 비는 날을 가른다. AI 0회 */
(function (root) {
    var busyAsk9 = function (q, now) { var s = String(q || '').trim(), m = /(\d{1,2})\s*월/.exec(s), c = new Date(now).getMonth() + 1; if (s.length > 40 || !/(나|내가|제가)\s*(꼭\s*)?(없으면\s*안|있어야\s*(되|하))|(제일|가장)\s*바쁜\s*날|(비는|한가한)\s*날/.test(s) || /메일|초안|팀|동료/.test(s)) return 0; return m ? +m[1] : /다음\s*달/.test(s) ? c % 12 + 1 : c; };
    /** '1/18~19'·'1/15~18' → 그 사이 날짜들 */
    var spanDays9 = function (v, y) { var O = [], re = /(\d{1,2})\/(\d{1,2})\s*~\s*(?:(\d{1,2})\/)?(\d{1,2})(?!\d)/g, m; while ((m = re.exec(String(v || '')))) { var a = +new Date(y, m[1] - 1, +m[2]), b = +new Date(y, (m[3] || m[1]) - 1, +m[4]); for (var t = a, i = 0; t <= b && i < 15; i++, t = +new Date(new Date(t).getFullYear(), new Date(t).getMonth(), new Date(t).getDate() + 1)) O.push(t); } return O; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.busyAsk9 = busyAsk9; module.exports.spanDays9 = spanDays9; return; }
    root._qaBusy9 = async function (q) {
        var used = {}, loose = [], n = new Date(), t0 = +new Date(n.getFullYear(), n.getMonth(), n.getDate()), mo = busyAsk9(q, Date.now()) || n.getMonth() + 1, y = n.getFullYear() + (mo < n.getMonth() - 4 ? 1 : 0), DAY = 864e5, H = {}, add = function (t, x) { var d = new Date(t); if (!t || d.getMonth() + 1 !== mo || t < t0) return; var k = d.getDate(); H[k] = H[k] || []; if (H[k].indexOf(x) < 0) H[k].push(x); }, X = await Promise.all([root._pmAgent.todo({ max: 80, ms: 40000 }).catch(function () { return null; }), root._qaPlanTbl9().catch(function () { return null; }), root._qaMyCodes9(), root._pmAgent.promise().catch(function () { return []; })]), I = X[0] && X[0].items; if (!I) return '🔖 📅 하실 일 목록을 만들지 못했습니다. 한 번 더 물어 주세요.';
        var R = (X[1] && X[1].R) || {}, C = X[2] || {}; Object.keys(R).forEach(function (k) { var o = R[k]; if (!C[k]) return; if (o.old) { if (new RegExp('(^|\\D)' + mo + '\\s*(월|/)').test(o.prod)) loose.push(k + ' ' + o.name + ' 생산 ' + o.prod + ' (새 일정표에는 없음)'); return; } var seen = {}; [o.prod, o.note].forEach(function (v) { spanDays9(v, y).forEach(function (t) { var d = new Date(t); if (d.getMonth() + 1 === mo) used[d.getDate()] = 1; }); }); [o.prep || '', o.prod, o.note].forEach(function (v, i) { String(v || '').replace(/(\d{1,2})\/(\d{1,2})/g, function (z, a, b, at, all) { if (/~\s*$/.test(all.slice(0, at)) || seen[z]) return z; seen[z] = 1; add(+new Date(y, a - 1, +b), k + (i > 1 ? ' 이어서 생산' : i ? ' 생산 시작' : ' 사전 조립')); return z; }); }); });
        I.forEach(function (x) { if (/^(due|dec)$/.test(x.kind)) add(+x.due, String(x.short).replace(/^\d+\/\d+\s*/, '').replace(/ \(기한 [^)]*\)$/, '').slice(0, 60)); });
        (X[3] || []).forEach(function (x) { if (!x.past) add(+x.due, '출하 약속: ' + x.nm + ' ' + x.n + '대' + (root._qaShipNote9 ? root._qaShipNote9(x) : '')); }); // 할 일 목록은 가까운 날만 담으므로 회의록 약속에서 바로 읽는다
        var ks = Object.keys(H).map(Number).sort(function (a, b) { return a - b; }), fr = [], dn = '일월화수목금토', last = new Date(y, mo, 0).getDate(); for (var d = 1; d <= last; d++) { var t = new Date(y, mo - 1, d), iso = y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2), off = t.getDay() % 6 === 0; try { off = off || root.isHoliday(iso); } catch (e) { /* 주말만 */ } if (!off && +t >= t0 && !H[d] && !used[d]) fr.push(d); }
        var run = [], cur = null; fr.forEach(function (d) { if (cur && d - cur.b === 1) cur.b = d; else { cur = { a: d, b: d }; run.push(cur); } });
        return '🔖 📅 **' + mo + '월에 자리를 지키셔야 할 날은 ' + ks.length + '일입니다**\n\n' + (ks.length ? ks.map(function (d) { return '- **' + mo + '/' + d + '(' + dn.charAt(new Date(y, mo - 1, d).getDay()) + ')** ' + H[d].slice(0, 4).join(', '); }).join('\n') : '- 생산·출하·자료 기한이 잡힌 날을 찾지 못했습니다') + (loose.length ? '\n\n**날짜가 아직 안 정해진 것** (아래 비는 날에 들어올 수 있습니다)\n- ' + loose.join('\n- ') : '') + (run.length ? '\n\n**비교적 비는 날**\n' + run.map(function (r) { return mo + '/' + r.a + (r.b > r.a ? '~' + r.b : ''); }).join(', ') : '') + '\n\n내 제품의 생산 일정, 고객과 말한 출하일, 자료 기한으로 본 것입니다. 생산일은 예정이라 바뀔 수 있고, 말로만 정한 약속과 회의 참석은 앱이 모릅니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); var b = busyAsk9(q, Date.now()), a = b ? (b - new Date().getMonth() - 1 + 12) % 12 : 0; /* 지난 달의 '바쁜 날' 은 메일을 세는 원래 길 */ return b && (a < 6 || !(r && r.direct)) ? { direct: '_qaBusy9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return busyAsk9(q, Date.now()) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 📐 "고객 승인 도면 최신 리비전" (2026-12-31) — 도면을 물었다고 큰 첨부 목록을 냈다. 개요의 모델 카드에 적힌 고객 번호·Rev 를 먼저, 메일에 나온 Rev 를 그 아래. AI 0회 */
(function (root) {
    var dwgAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 45 && /도면/.test(s) && /리비전|리비젼|\brev\b|레브/i.test(s) && !/첨부|파일|이력|바뀐|바뀌|변경|차이|써\s*줘|초안|메일|라벨|승인원|결재|\d{6,}/i.test(s); };
    /** 모델 카드 글 "PN : 990001-VAR REV A  REF PN : …" → {no, rev, ref} */
    var cardRev9 = function (t) { var L = [], re = /(\d{6,8}(?:-[A-Z0-9]+)*)\s*REV\.?\s*([A-Z0-9.]{1,4})/gi, m; while ((m = re.exec(String(t || '')))) L.push({ no: m[1], rev: m[2].toUpperCase() }); return L; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.dwgAsk9 = dwgAsk9; module.exports.cardRev9 = cardRev9; return; }
    root._qaDwgCard9 = async function (q) {
        var g = await root._qaSourcesFor(q), R = []; ((g && g.srcs) || []).slice(0, 4).forEach(function (s) { (((s.open ? root.tabData : s.td) || {}).projectModels || []).forEach(function (m) { cardRev9(m['고객모델명']).forEach(function (x, i) { R.push('| ' + [m.unitId || '-', String(m.KTKPN || '').slice(0, 6) || '-', x.no, x.rev, i ? '참고 번호' : '제품 번호'].join(' | ') + ' |'); }); }); });
        var t = ''; try { t = String(await root._qaDwgRev(((g && g.srcs) || []).length && g.srcs.length < 3 ? g.srcs.map(function (s) { return String(s.file).replace(/\.json$/i, ''); }).join(' ') + ' 도면 리비전' : q) || ''); } catch (e) { t = ''; } if (!R.length && !t) return '';
        return '🔖 📐 **' + (R.length ? '개요에 적힌 고객 번호와 Rev 입니다' : '개요에는 고객 번호의 Rev 가 적혀 있지 않습니다') + '**' + (R.length ? '\n\n| 모델 | 우리 품번 | 고객 번호 | Rev | |\n|---|---|---|---|---|\n' + R.join('\n') : '') + (t ? '\n\n' + t.replace(/^📐\s*/, '**메일에 나온 Rev** · ') : '') + '\n\n개요의 Rev 는 사람이 적은 값입니다. 고객이 승인한 최신 도면인지는 고객 시스템이나 영업에 확인하셔야 합니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return dwgAsk9(q) && !(r && r.direct && !/^_qa(File9|DocRev|AnyTopic|TopicStatus)$/.test(r.direct)) ? { direct: '_qaDwgCard9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return dwgAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🕸 "내 제품 중에 손 놓고 있는 거 뭐야" (2026-12-31) — 거의 안 고치는 간트 상태로 완료율을 견줬다. 그 제품 이야기가 메일에 마지막으로 오간 날과 내가 마지막으로 쓴 날로 본다. AI 0회 */
(function (root) {
    var DAY = 864e5, quietAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 45 && /(손\s*(을\s*)?놓|방치|묵혀|신경\s*(을\s*)?(못|안)|챙기지\s*못|못\s*챙|조용한|소식\s*(이\s*)?(없|끊)|멈춰)/.test(s) && /(내|제|우리)\s*(제품|프로젝트|모델|거|것)|제품|프로젝트/.test(s) && /뭐|있|어떤|어느|알려|보여/.test(s) && !/써\s*줘|메일\s*(써|초안)|업체|협력사|고객이|팀원|[A-Z]{4,}/.test(s); };
    /** 순수 — P = [{n 이름, M:[{t, me 내가 씀, w 쓴 사람, sj, k 담긴 프로젝트 수}]}] → 오래 조용한 것부터. 네 곳 넘게 담긴 글은 그 제품 이야기로 치지 않는다 */
    var quietRows9 = function (P, now) { return P.map(function (p) { var L = p.M.filter(function (m) { return m.k < 4 && m.t <= now; }).sort(function (a, b) { return b.t - a.t; }), me = L.filter(function (m) { return m.me; })[0]; return { n: p.n, last: L[0] || null, me: me || null, d: L[0] ? Math.floor((now - L[0].t) / DAY) : 9999, c: L.filter(function (m) { return now - m.t < 30 * DAY; }).length }; }).sort(function (a, b) { return b.d - a.d; }); };
    /** "○○ 님이 나한테 부탁한 거 중에 안 한 거" — 거꾸로 그분의 할 일을 냈다. 그분이 나에게 쓴 부탁마다 내 답이 있는지 보는 답(js/109)으로 */
    var leftOfHim9 = function (q) { var s = String(q || '').trim(); return s.length < 50 && /[가-힣]{2,4}\s*(책임|선임|매니저|팀장|수석)?\s*님?(이|가|께서)\s*(나|저|내)\s*(한테|에게|께)\s*(부탁|요청|시킨|시켰|물어본|물은|달라)/.test(s) && /안\s*(한|했|된|해)|못\s*한|남은|답\s*안|아직/.test(s) && !/고객|써\s*줘/.test(s); };
    var personDoAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 40 && /^[가-힣]{2,4}\s*(책임매니저|책임|선임|매니저|팀장|수석)?\s*님?(이|은|는|께서)?\s*(요즘|요새|최근(에)?|지금)\s*(은\s*)?(뭐|무슨\s*일|어떤\s*일)\s*(을\s*)?(하|해|맡)/.test(s) && !/나한테|저한테|부탁|써\s*줘/.test(s) && !/^(우리|내가|제가|나는|팀장|고객|업체)/.test(s); };
    /** "○○ 님께 뭐라고 답하면 돼" 의 받을 분 — 이름이나 회사 이름을 적었을 때만. 고객·팀장처럼 누구인지 모르는 말은 뺀다 */
    var replyTo9 = function (q) { var s = String(q || '').trim(); if (s.length > 45 || /써\s*줘|초안|번역|#G|했어|했지|했나|영어/.test(s) || !/(뭐라고|뭐라|어떻게)\s*(답|회신|대답)(을|장|해|하|드|변)/.test(s)) return ''; var m = /^(?:그럼\s*|근데\s*)?([가-힣]{2,4}|[A-Za-z][A-Za-z.&]{1,15})\s*(?:차장|부장|과장|대리|책임매니저|책임|선임|매니저|수석|이사)?\s*(?:님)?\s*(?:메일)?\s*(?:한테|에게|께|쪽에|에)(?:는|서\s*온\s*(?:거|메일)(?:에)?)?\s*(?:뭐라고|뭐라|어떻게)/.exec(s), n = m && m[1]; return !n || /^(고객|업체|팀장|거기|여기|이거|그거|이분|그분|영업|품질|구매|메일|협력사|공급사|시장|본사|생산|비나|답장|내용|질문|결재|이슈)/.test(n) || /^(JIRA|QBR|PO|RFQ|ECO)$/i.test(n) ? '' : n; };
    root._qaReplyTo9 = replyTo9;
    /** 📦 "1월 출하 다 맞출 수 있어" — 50초 걸려 간트를 뒤지고도 약속보다 늦은 생산을 빠뜨렸다(2026-12-31). 고객과 말한 날과 생산 예정을 바로 견준다 */
    var shipOkQ9 = function (q, now) { var s = String(q || '').trim(), m = s.length < 34 && !/메일|써\s*줘|샘플|왜|누가|지난/.test(s) && /^(?:(\d{1,2})\s*월|이번\s*달|이달|(다음\s*달))\s*(?:에\s*)?(?:나가는\s*거|나갈\s*거|출하|선적)\S{0,2}\s*(?:약속\S?\s*)?(?:전부|모두|다)?\s*(?:맞출|맞춰|맞나|맞아|지킬|지켜|문제\s*없|괜찮|가능)/.exec(s); if (!m) return null; var d = new Date(now || Date.now()), M = m[1] ? +m[1] - 1 : d.getMonth() + (m[2] ? 1 : 0), y = d.getFullYear() + (m[1] && M < d.getMonth() - 6 ? 1 : 0); return M > 11 && m[1] ? null : { a: +new Date(y, M, 1), b: +new Date(y, M + 1, 1), m: (M % 12) + 1 }; };
    root._qaMonthShip9 = async function (q) {
        var r = shipOkQ9(q), md9 = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, L = r && root._pmAgent && root._pmAgent.promise ? await Promise.race([Promise.resolve(root._pmAgent.promise()).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, 40000); })]) : null; if (!L) return '🔖 📦 고객과 말한 출하일을 읽지 못했습니다. 잠시 뒤 다시 물어 주세요.';
        var P = L.filter(function (x) { return x.due >= r.a && x.due < r.b; }).sort(function (x, y) { return x.due - y.due; }), t0 = +new Date(new Date().setHours(0, 0, 0, 0)); if (!P.length) return '🔖 📦 **' + r.m + '월에 고객과 말한 출하 약속은 못 찾았습니다.** 고객 회의록에서 내 제품만 봤습니다. 메일로만 말한 날짜는 빠졌을 수 있습니다.';
        var no = P.filter(function (x) { return !x.gone && !+x.some && !x.fix && x.pd && x.pd > x.due; });
        return '🔖 📦 **' + r.m + '월 출하 약속 ' + P.length + '건' + (no.length ? ' 가운데 ' + no.length + '건은 지금 날짜로는 못 맞춥니다**' : '에서 생산이 약속보다 늦은 것은 못 찾았습니다**') + '\n\n' + P.map(function (x) { return '- **' + md9(x.due) + '** ' + x.nm + (x.n ? ' ' + x.n + '대' : '') + (x.gone ? ' — 나갔다고 적음(들으신 말)' : +x.some ? ' — ' + x.some + '대만 나갔거나 나간다고 적음' + (+x.re ? ', 남은 것은 ' + md9(+x.re) : ', 남은 것이 나가는 날은 모름') : x.fix ? ' → 다시 정한 날 **' + md9(x.fix) + '**' + (x.told ? '' : ' — 고객께 알렸는지 확인하세요') : !x.pd ? ' — 늦는다는 표시는 못 찾았습니다. 이 물량의 생산 날짜는 확인이 필요합니다' : x.pd > x.due ? ' — ⚠️ 생산이 ' + md9(x.pd) + ' 예정이라 **약속보다 늦습니다**' : ' — 생산이 ' + md9(x.pd) + '부터라 날짜는 앞섭니다') + (!x.gone && !+x.some && !x.fix && x.due < t0 ? ' · 지난 날짜입니다, 나갔는지 확인하세요' : ''); }).join('\n') + '\n\n날짜만 견준 것입니다. 자재가 다 왔는지와 결재 중인 설계변경은 여기에 없습니다 — "생산 준비 다 됐어" 로 보실 수 있습니다.' + (no.length ? ' 늦는 것은 "고객한테 뭐라고 해" 로 이어서 물어보세요.' : '') + '\n\n_(고객 회의록과 생산 일정 메일 — AI 호출 0회)_';
    };
    /** 🔁 "출하 일정 바뀐 거 있어" — 지난 샘플 선적을 늘어놓았다(2026-12-31). 앞으로의 약속에서 다시 정한 날과 어긋난 날을 본다 */
    var shipChgQ9 = function (q) { return /^\s*(?:고객\s*)?(?:출하|선적|납기)\s*(?:일정|날짜|일)?\S{0,2}\s*(?:바뀐|변경된|밀린|달라진|늦어진)\s*(?:거|것|게|건)\s*(?:뭐\s*)?(?:있|뭐|없)\S{0,4}\s*[?？]?\s*$/.test(String(q || '')); };
    root._qaShipChg9 = async function () {
        var md9 = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, L = root._pmAgent && root._pmAgent.promise ? await Promise.race([Promise.resolve(root._pmAgent.promise()).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, 40000); })]) : null; if (!L) return '🔖 🔁 고객과 말한 출하일을 읽지 못했습니다. 잠시 뒤 다시 물어 주세요.';
        var P = L.filter(function (x) { return !x.gone && x.due > Date.now() - 14 * 864e5; }).sort(function (a, b) { return a.due - b.due; }), nm9 = function (x) { return x.nm + (x.n ? ' ' + x.n + '대' : ''); }, F = P.filter(function (x) { return x.fix && x.fix !== x.due; }), W = P.filter(function (x) { return !x.fix && !+x.some && x.pd && x.pd > x.due; });
        return '🔖 🔁 **' + (F.length ? '다시 정한 출하일이 ' + F.length + '건 있습니다**\n' + F.map(function (x) { return '- ' + nm9(x) + ': ' + md9(x.due) + ' → **' + md9(x.fix) + '**' + (x.told ? '' : ' — 고객께 알렸는지 확인하세요'); }).join('\n') : '고객과 다시 정한 출하일은 못 찾았습니다**') + (W.length ? '\n\n⚠️ **그런데 생산이 약속보다 늦어 바꿔야 할 것이 ' + W.length + '건 있습니다**\n' + W.map(function (x) { return '- ' + nm9(x) + ': 약속 ' + md9(x.due) + ' · 생산 예정 ' + md9(x.pd); }).join('\n') + '\n\n이어서 "고객한테 뭐라고 해"' : '') + '\n\n내 제품 가운데 앞으로 나갈 것만 봤습니다' + (P.length ? '(' + P.length + '건)' : '') + '.\n\n_(고객 회의록과 생산 일정 메일 — AI 호출 0회)_';
    };
    /** 🏷 "라벨에 펌웨어 뭐라고 적어" — 업무 일정을 답했다(2026-12-31) */
    var labFw9 = function (q) { var s = String(q || '').trim(); return s.length < 50 && /라벨|label/i.test(s) && /펌웨어|F\/?W|firmware|버전/i.test(s) && /(뭐|무엇|어떻게|어떤|몇|무슨)/.test(s) && /(적어|적나|적지|적을|적으|써야|쓰나|쓰지|쓰면|표기|들어가|넣어|넣나|넣지)/.test(s) && !/메일|써\s*줘|적어\s*줘/.test(s); };
    /** 🏭 "○○ 라벨 바뀐 거 공장에 알렸어" — 간트 일정을 답했다(2026-12-31) */
    var toldAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 50 && /(공장|비나|VINA|현장)\S{0,2}\s*(에|에도|한테|쪽에|측에)\s*(다\s*)?(알렸|알려\s*줬|말했|얘기했|전달했|전달됐|통보했|공유했)(어|나|니|지|는지|던가|나요)?\s*[?？]?\s*$/i.test(s) && !/메일|써\s*줘|누가|고객/.test(s); };
    /* 바뀐 것은 메일보다 설계변경 문서로 생산하는 곳에 간다 — 부품표에서 바뀐 것(설계변경)을 메일 앞에 붙인다 */
    root._qaToldAll9 = async function (q) {
        var p = String(q || '').split(' — ')[0].replace(/(크기|재질|색|모양|위치)?\s*(바뀐|바꾼|변경된|변경한|새로)[\s\S]*$/, '').trim(), lim = function (f, ms) { return Promise.race([Promise.resolve().then(f).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, ms); })]); };
        var A = await Promise.all([lim(function () { return root._qaTold9(q); }, 45000), lim(function () { return root._qaBomChg9((/\s/.test(p) ? p.split(/\s+/).slice(0, -1).join(' ') : p) /* 제품만 말하면 그대로 — 이름을 지워 열린 프로젝트 것으로 답했다 */ + ' 부품표에서 바뀐 거'); }, 30000)]), b = String(A[1] || '').replace(/^🔖\s*/, '');
        if (!A[0] && !b) return null; return '[설계변경 문서 — 부품표에서 바뀐 것]\n' + (b ? b.slice(0, 5000) : '이번에 읽지 못했습니다') + '\n\n[메일]\n' + (A[0] || '찾지 못했습니다');
    };
    var toldQ9 = function (q) { return String(q).trim() + ' — 아래 글에서만 답한다. 부품을 말하지 않았으면 되묻지 말고, 첫 줄에 설계변경 문서의 바뀐 것 가운데 몇 가지가 결재 완료이고 몇 가지가 결재 중인지로 답한다. 첫 줄에 물은 것이 생산하는 곳에 전해졌는지. 공식으로 전하는 길은 설계변경 문서다 — 물은 부품의 설계변경이 결재 완료면 그 문서 번호와 바꾸는 내용(옛 번호 → 새 번호)을 대고 설계변경으로 전해졌다고 하고, 결재 중이면 아직이라고 하라. 메일로 누가 언제 말했는지는 그다음. 설계변경에도 메일에도 물은 변경이 없을 때만 "그 변경을 알린 글은 못 찾았습니다" 라고 하고, 같은 부품으로 오간 이야기가 있으면 그것이라고 갈라 적는다. 그다음 지금 어디까지 왔는지(가장 새 글 기준, 시험 결과나 승인원이 있으면) 두세 줄, 남은 일과 누가 할 차례인지. 앞 글의 문제가 뒤 글에서 풀렸으면 풀렸다고 적어라. 품번이 여럿이면 섞지 말고, 글에 품번이 없으면 어느 품번 이야기인지 모른다고 적어라. 글에 없는 말은 하지 마라. 마지막에 확인할 것 한 줄.\n⟦바로답:_qaToldAll9⟧'; };
    /** 🗓 "주간 업무 보고할 거 정리해줘" — 두 달 지난 틀 업무를 늘어놓고 다음 주 생산을 빠뜨렸다(2026-12-31). "주간 보고 정리해줘" 와 같은 물음이다 */
    var weekRep9 = function (q) { var s = String(q || '').trim(), m = /^(?:(이번|지난)\s*주\s*)?(?:(주간)\s*)?(?:업무\s*)?보고\s*(?:할\s*(?:거|것|내용|거리)|내용|거리)\S{0,2}\s*(?:좀\s*)?(?:정리|뽑아|써|만들|작성|알려|뭐|있)\S{0,4}\s*(?:해\s*)?(?:줘|주세요|줄래|있\S*)?\s*[?？.]?$/.exec(s); return m && (m[1] || m[2]) && s.length < 34 ? (m[1] || '이번') + ' 주 주간 보고 써줘' : ''; };
    /** 🤝 "○○ 고객한테 하기로 한 거 뭐 남았어" — 생산 전에 남은 일을 답했다(2026-12-31). 회의록에서 우리가 하기로 한 것 */
    var vowLeft9 = function (q) { var s = String(q || '').trim(); return s.length < 50 && /[A-Za-z]{3,}/.test(s) && /(고객|거래선)\S{0,3}\s*(한테|에게|께|과|와|이랑|하고)?\s*(우리가\s*)?(하기로|해\s*주기로|주기로|보내기로|약속)\S{0,4}\s*(거|것|게|일|건)?\S{0,2}\s*.{0,8}(남|아직|안\s*(한|했|끝)|뭐|있)/.test(s) && !/날짜|못\s*지|안\s*지킨|지난|이번|어제|오늘|메일|써\s*줘|누가/.test(s); };
    var vowLeftQ9 = function (q) { return String(q).trim() + ' — 아래 자료에서만 답한다. 전체를 20줄 안으로 짧게. 첫 줄에 우리가 하기로 하고 끝났다는 글을 못 찾은 것이 몇 가지인지와 가장 급한 것 하나 — 출하 약속이 [우리 생산 일정표]의 생산보다 앞서면 그것이 가장 급한 것이다(회의록 안에 적힌 옛 생산 시작 날짜로 늦는다고 하지 마라 — 그것은 끝에 "회의록 안에서 날짜가 어긋난 줄" 로만). 회의록에 Complete, received, approved, ATD 라고 이어 적힌 것은 끝난 것이다. 그다음 **우리가 할 것**: 여섯 줄까지, 한 줄에 하나씩 짧게(할 일, 날짜). 날짜가 지난 방문이나 회의, 사내 일(라벨·승인원·부품 입고)은 빼라. **고객 답을 기다리는 것**: 여섯 줄까지. 고객이 아닌 업체나 사내 분의 답은 넣지 마라. **끝난 것**: 최근 것 여섯 개만 이름으로 한 줄. 회의록에서 같은 일의 뒤쪽 줄이 완료·승인·출하됐다고 하면 끝난 것이다. 날짜가 서로 어긋난 줄이 있으면 어긋났다고 적어라. 끝났다는 글이 안 보이는 것은 "못 찾았습니다" 라고 하고 안 했다고 하지 마라. 회의록에 담당자 이름이 없으면 지어내지 마라. 마지막에 회의록 날짜와 본 범위 한 줄.\n⟦바로답:_qaMinVow9⟧'; };
    var labFwQ9 = function (q) { return String(q).trim() + ' — 아래 메일에서만 답한다. 첫 줄에 라벨에 적을 화면 펌웨어 이름을 한 가지로 말할 수 있으면 그것을, 글마다 다르면 "글마다 이름이 달라 정하셔야 합니다" 라고 하고 다른 이름들을 굵게 적는다. 그다음 있는 것만 한 줄씩: 라벨 견본에 적힌 이름(날짜) · 고객이 승인한 이름(날짜, 누가) · 정식 배포 이름(날짜) · 터치 펌웨어 버전. 끝 글자나 날짜 꼬리가 다르면 어디가 다른지 짚고, 같은 것이라고 짐작하지 마라. 라벨 크기나 줄 수가 있으면 한 줄. 글에 검토용과 배포용이 갈려 적혀 있으면 그것을 두 번째 줄에. 아래에 안 보이는 것은 "못 찾았습니다" 라고만 하고 메일에 없다고 하지 마라. 이름을 다 늘어놓지 말고 라벨을 정하는 데 쓰는 것만. 글에 없는 말은 하지 마라. 마지막에 누구에게 무엇을 확인할지 한 줄.\n⟦바로답:_qaLabelFw9⟧'; };
    if (root._qaRisks && !root._qaRisks._drisk9) { var rk0 = root._qaRisks, rk9 = async function (q) {
        var A = await Promise.all([rk0.apply(this, arguments), /이번\s*달|이달|\d\s*월|이번\s*주|요즘|지금|제일|가장/.test(String(q || '')) && !/[A-Z]{3,}/.test(String(q || '')) && root._pmAgent && root._pmAgent.promise ? Promise.race([Promise.resolve(root._pmAgent.promise()).catch(function () { return []; }), new Promise(function (z) { setTimeout(function () { z([]); }, 30000); })]) : []]), md9 = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, W = (A[1] || []).filter(function (x) { return !x.gone && !+x.some && !x.fix && x.pd && x.pd > x.due && x.due > Date.now() - 10 * 864e5 && x.due < Date.now() + 45 * 864e5; });
        return W.length ? '🔖 ⚠️ **먼저 볼 것 — 고객과 말한 날보다 생산이 늦습니다**\n' + W.map(function (x) { return '- **' + md9(x.due) + '** ' + x.nm + (x.n ? ' ' + x.n + '대' : '') + ' — 생산 예정 ' + md9(x.pd); }).join('\n') + (A[0] ? '\n\n**메일에 적힌 문제**\n' + String(A[0]).replace(/^🔖\s*/, '') : '') : A[0];
    }; Object.keys(rk0).forEach(function (k) { rk9[k] = rk0[k]; }); rk9._drisk9 = 1; root._qaRisks = rk9; }
    /** 📅 "○○ 일정 어떻게 돼" — 간트에서 "어떻게" 라는 업무를 찾다가 빈 답이 나왔다(2026-12-31). 일정 답으로 보내고, 일정 답 앞에는 생산·출하 날짜를 붙인다 */
    var schedQ9 = function (q) { var s = String(q || '').trim(), m = s.length < 30 && !/되면|우리|금형|메일|써\s*줘|이번|다음|오늘|내일|지난|회의|시험|출장|휴가|샘플|납기|고객|팀|바뀌|바꿔|\d\s*(월|일|주)/.test(s) && /^(\S.{0,18}?)\s*(?:전체\s*)?일정\s*(?:이|은|좀)?\s*(?:어떻게\s*(?:돼|되나|되지|되니)|어때|어떤가)/.exec(s); return m && !/^(내|나|제|생산|양산|개발|출하)$/.test(m[1]) ? m[1].replace(/\s*(생산|양산|개발|출하)$/, '') : ''; };
    if (root._qaProjSched && !root._qaProjSched._sched9) { var ps0 = root._qaProjSched, ps9 = async function (q) {
        var p = String(q || '').split(/\s*(?:전체\s*)?일정/)[0].trim(), A = await Promise.all([ps0.apply(this, arguments), p && p.length < 24 && root._qaRelAns9 ? Promise.race([Promise.resolve(root._qaRelAns9(p + ' 언제 나가')).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, 30000 /* 앱을 막 켜면 자료를 읽느라 12초를 넘긴다 */); })]) : null]), a = String(A[1] || ''), h = '🔖 🏭 **양산품이 나가는 날은';
        if (!A[0] || a.indexOf(h) !== 0) return A[0]; var b = a.slice(a.indexOf('\n')).replace(/\s*샘플이 나가는 일정은 여기에 없습니다\.\s*$/, '').trim();
        return '🔖 🏭 **생산과 출하** (메일과 고객 회의록 기준)\n\n' + b + '\n\n**개발 단계** (간트 기준)\n' + String(A[0]).replace(/^🔖\s*/, '');
    }; Object.keys(ps0).forEach(function (k) { ps9[k] = ps0[k]; }); ps9._sched9 = 1; root._qaProjSched = ps9; }
    /** 🚢 "○○ ETD 언제야" — 옛 글의 낱말을 뒤져 못 찾았다고 했다(2026-12-31). "○○ 언제 나가" 와 같은 물음이다 */
    var etdQ9 = function (q) { var s = String(q || '').trim(), m = s.length < 32 && !/샘플|메일|써\s*줘|\d\s*대|알렸|바꿔|정리|정해|왜|누가|지난/.test(s) && /^(\S.*?)\s*(?:ETD|출하일|선적일|출하\s*날짜|선적\s*날짜)\s*(?:이|은|는|가)?\s*(?:언제|며칠|어떻게\s*돼|알려|뭐야)/i.exec(s); return m ? m[1] + ' 언제 나가' : ''; };
    /** 🔩 "○○ 툴링 언제 시작해" — 개발 단계 일정이나 일반 답으로 갔다(2026-12-31). 금형 이야기가 적힌 글에서 답한다 */
    var moldAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 40 && /금형|툴링|tooling/i.test(s) && /언제\s*(시작|착수|들어가|만들|파)|시작\s*(했|됐|돼|하나|한\s*거)|착수\s*(했|됐)/.test(s) && !/비용|금형비|얼마|단가|견적|메일|써\s*줘|초안|누가|누구/.test(s); };
    var moldQ9 = function (q) { return String(q).trim() + ' — 아래 메일에서만 답한다. 물은 부품 이야기만 쓴다. 첫 줄에 금형을 시작했는지, 아니면 무엇을 기다리는지(시작했다는 글이 없으면 "시작했다는 글은 찾지 못했습니다"). 그다음 있는 것만 한 줄씩: 고객에게 물은 것과 날짜, 답은 아래에 있을 때만 있다고 하고 없으면 못 찾았다고 적기 · 금형 의뢰서나 결재를 부탁한 글(누가 → 누구에게, 날짜) · 금형을 언제 만들기로 했다는 조건(예: 주문이 오면) · 금형 전에 먼저 만드는 물량은 무엇으로 만드는지와 수량. 화살표 뒤가 받는 사람이다. 받는 사람이 다른 분이면 내 일이라고 하지 마라. 날짜가 없으면 지어내지 마라. 견적 숫자는 적지 마라. 마지막에 다음에 할 일 한 가지(누구에게 무엇을 확인할지).\n⟦바로답:_qaMold9⟧'; };
    /** 🌍 "내일 비나 쉬어" — 되물었다. 나라 공휴일 답(js/109)으로 */
    var offCo9 = function (q) { var s = String(q || '').trim(); return s.length < 30 && /(비나|VINA|베트남|중국)/i.test(s) && /(쉬어|쉬나|쉬니|쉰대\?|쉬는\s*날|쉬는지|노나|일해|일하나|근무해|휴무야|휴일이야)\s*[?？]?$/.test(s) && !/나는|내가|저는|우리|협력사|업체|고객|메일|써\s*줘|왜/.test(s); };
    var replyQ9 = function (q) { return String(q).trim() + ' — 아래 메일에서만 답한다. 줄기 1만 다룬다. 첫 줄에 그분이 마지막으로 무엇을 묻거나 부탁했는지와 날짜. 재료 첫 줄이 답을 안 한 것이 없다고 하면, 첫 줄에 **지금 답하실 것은 못 찾았습니다** 라고 적고 그분이 최근에 쓴 것 하나만 누구에게 쓴 글인지와 함께 한 줄로 알린 뒤 끝내라(정하실 것과 답장 글은 쓰지 마라). 그다음 **정하실 것**: 그분의 물음에서 내가 골라야 하는 것과 글에 적힌 고를 거리(추천은 근거가 글에 있을 때만 하고 근거를 같이 적어라. 안 된다고 적힌 물건이 우리 것인지 그쪽 것인지 가려라 — 우리 것이 안 된다는 글로 그쪽 것까지 안 된다고 하지 마라). 마지막에 **이렇게 보내시면 됩니다**: 바로 붙여 넣을 짧은 답장 글 3~5줄. 내가 정해야 하는 자리는 [ ] 로 비워 두고, 글에 없는 사정이나 날짜를 지어내지 마라. 그분 글이 중간에 잘렸으면 잘렸으니 원문을 보시라고 적어라. 줄기 2, 3 도 〈나에게 온 글, 내 답이 안 보임〉 이면 끝에 한 줄로만 알려라. 조회하지 마라.\n⟦바로답:_qaReplyWhat9⟧'; };
    var sopAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 50 && /(SOP|시방서|조립\s*설명서|작업\s*지도서)\S*\s*(은|는|이|가|을|를)?\s*(누가|어디까지|어떻게|언제|만들|받았|왔|보냈|나왔|됐|있어)/i.test(s) && !/써\s*줘|만들어\s*줘|보내\s*줘|메일|찾아|파일/.test(s); };
    var vinaNewAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 30 && /^(오늘|어제|밤사이|간밤에)?\s*(비나|VINA|베트남|현지)(에서|쪽에서|한테서|쪽)?\s*(뭐|무슨|새로|연락|소식|메일)\S*\s*(좀\s*)?(연락\s*|소식\s*|메일\s*)?(왔|온\s*거|있어|없어|들어왔)/i.test(s) && !/문제|불량|샘플|자재|부품/.test(s); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.vinaNewAsk9 = vinaNewAsk9; module.exports.sopAsk9 = sopAsk9; module.exports.personDoAsk9 = personDoAsk9; module.exports.replyTo9 = replyTo9; module.exports.offCo9 = offCo9; module.exports.moldAsk9 = moldAsk9; module.exports.etdQ9 = etdQ9; module.exports.schedQ9 = schedQ9; module.exports.shipOkQ9 = shipOkQ9; module.exports.shipChgQ9 = shipChgQ9; module.exports.labFw9 = labFw9; module.exports.toldAsk9 = toldAsk9; module.exports.vowLeft9 = vowLeft9; module.exports.weekRep9 = weekRep9; module.exports.leftOfHim9 = leftOfHim9; module.exports.quietAsk9 = quietAsk9; module.exports.quietRows9 = quietRows9; return; }
    root._qaQuiet9 = async function () {
        var my = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', g = await root._qaSourcesFor('모든 프로젝트 업무'), S = (g && g.srcs) || [], CN = {}, md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, one = function (v, n) { v = String(v || '').replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n) + '…' : v; }; if (!my || !S.length) return null;
        var mk = String(root._appUserKey || root._nasAccount || '').toLowerCase(), key = function (m) { return String(m.date || '').slice(0, 16) + '|' + String(m.subject || '').slice(0, 40); }, newest = 0;
        S.forEach(function (s) { var H = {}; (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var k = key(m); if (H[k]) return; H[k] = 1; CN[k] = (CN[k] || 0) + 1; }); });
        var P = S.filter(function (s) { return String((s.meta || {}).프로젝트담당자 || '').indexOf(my) >= 0; }).map(function (s) { var H = {}, M = []; (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var k = key(m), t = +new Date(String(m.date || '').replace(' ', 'T')) || 0; if (H[k] || !t) return; H[k] = 1; if (t > newest) newest = t; M.push({ t: t, me: String(m.sender || '').indexOf(my) >= 0 || !!mk && String(m.sender || '').toLowerCase().indexOf(mk + '@') >= 0, w: String(m.sender || '').replace(/<[^>]*>|"/g, '').trim() || (/([\w.+-]+)@/.exec(m.sender || '') || [0, '모름'])[1], sj: String(m.subject || ''), k: CN[k] }); }); return { n: String(s.file || '').replace(/\.json$/i, ''), M: M }; });
        if (!P.length) return null; var base = Math.min(Date.now(), newest || Date.now()), R = quietRows9(P, base), Q = R.filter(function (x) { return x.d >= 14; });
        var row = function (x) { return '- **' + x.n + '** — ' + (x.last ? '마지막 글 ' + md(x.last.t) + ' ' + one(x.last.w, 20) + ' "' + one(x.last.sj, 50) + '" · ' + (x.me ? '내가 쓴 마지막 글 ' + md(x.me.t) : '내가 쓴 글은 못 찾음') + ' · 최근 30일 ' + x.c + '통' : '이 제품만의 메일을 못 찾음'); };
        return '🔖 🕸 **내 프로젝트 ' + P.length + '개 가운데, 두 주 넘게 메일이 안 오간 것은 ' + Q.length + '개입니다**' + (Q.length ? '\n\n' + Q.map(row).join('\n') : '') + '\n\n**요즘 오간 것**\n' + (R.filter(function (x) { return x.d < 14; }).reverse().map(row).join('\n') || '- 없음') + '\n\n앱에 저장된 가장 새 메일(' + md(base) + ')을 기준으로 셌습니다. 여러 프로젝트에 함께 담긴 글은 뺐습니다. 조용하다고 일이 멈춘 것은 아니니, 끝났거나 기다리는 중인 것은 빼고 보세요. 간트의 완료 표시는 거의 고치지 않아 쓰지 않았습니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var e9 = etdQ9(q), r9 = e9 && o.call(this, e9); if (r9 && r9.direct === '_qaRelAns9') return r9; var p9 = schedQ9(q), g9 = p9 && o.call(this, p9 + ' 일정 알려줘'); if (g9 && g9.direct === '_qaProjSched') return g9; var k9 = weekRep9(q), r0 = k9 && o.call(this, k9); if (r0 && r0.agent) return r0; if (shipOkQ9(q)) return { direct: '_qaMonthShip9', q: String(q) }; if (shipChgQ9(q)) return { direct: '_qaShipChg9', q: String(q) }; if (labFw9(q)) return { agent: 1, q: labFwQ9(q) }; if (toldAsk9(q)) return { agent: 1, q: toldQ9(q) }; if (vowLeft9(q)) return { agent: 1, q: vowLeftQ9(q) }; return offCo9(q) ? { direct: '_qaCountryOff', q: String(q) } : moldAsk9(q) ? { agent: 1, q: moldQ9(q) } : replyTo9(q) ? { agent: 1, q: replyQ9(q) } : quietAsk9(q) ? { direct: '_qaQuiet9', q: String(q) } : leftOfHim9(q) ? { direct: '_qaFromPerson9', q: String(q) } : personDoAsk9(q) ? { direct: '_qaPersonDo9', q: String(q) } : sopAsk9(q) ? { direct: '_qaSopWho9', q: String(q) } : vinaNewAsk9(q) ? { direct: '_qaVinaNew9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return shipOkQ9(q) || shipChgQ9(q) || etdQ9(q) || offCo9(q) || quietAsk9(q) || leftOfHim9(q) || personDoAsk9(q) || sopAsk9(q) || vinaNewAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);

/** 🔢 "○○ 270대 어디까지 얘기됐어"·"○○ 60대 추가 주문 확정됐어" — 고객 회의록에 있는데 간트와 메일 제목만 뒤져 없다고 했다(2026-12-31).
 *  수량이 적힌 대목을 회의록과 메일 본문에서 모아 준다. 다른 답이 이미 받는 말은 받지 않는다. 읽기만 */
(function (root) {
    'use strict';
    var DAY = 864e5, md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    /** 진행을 묻는 말에 든 수량. 아니면 '' */
    var qtyAsk9 = function (q) {
        var s = String(q || '').trim(), m = /(?<![\d\/.,-])(\d{2,4})\s*(?:대|세트|sets?|units?|EA)(?!\s*씩)/i.exec(s); if (!m || s.length > 50) return '';
        if (!/어디까지|확정|정해\s*(졌|진)|얘기|이야기|결정|답\s*(이\s*)?(왔|있|받)|어떻게\s*(됐|돼|되)|진행/.test(s) || /써\s*줘|초안|왜|재고|재작업|얼마|단가|금액|부품|자재|불량|내가|나눠/.test(s)) return ''; return m[1];
    };
    /** 글에서 그 수량이 나온 대목 — 앞뒤를 같이, 겹치면 잇는다. 날짜·번호 속 숫자는 아니다 */
    var around9 = function (t, n, w) {
        var x = String(t || '').replace(/\s+/g, ' '), re = new RegExp('(?<![\\d/.,#-])' + n + '(?![\\d/%]|\\.\\d|\\s*(?:mm|cm|nit|cd|V|W|Hz|°))', 'g'), R = [], m; while ((m = re.exec(x))) { var a = Math.max(0, m.index - w), b = Math.min(x.length, m.index + w), l = R[R.length - 1]; if (l && a <= l[1]) l[1] = b; else R.push([a, b]); } return R.map(function (r) { return x.slice(r[0], r[1]).trim(); });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.qtyAsk9 = qtyAsk9; module.exports.around9 = around9; }
    root._qaQtyTalk9 = async function (q) {
        var n = qtyAsk9(q); if (!n) return null; var lim = function (f, ms) { return Promise.race([Promise.resolve().then(f).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, ms); })]); };
        root._qaMa9 = { k: 'why', q: '' }; var A = await Promise.all([lim(function () { return root._qaMinAsk9(); }, 30000), lim(function () { return root._qaSourcesFor('모든 프로젝트 업무'); }, 20000), lim(function () { return root._qaBoxLater9(Date.now() - 21 * DAY); }, 25000)]);
        var mb = root._qaMinBody9 || {}, me = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', S = (A[1] && A[1].srcs) || [], nm = (String(q).match(/[A-Za-z]{4,}/g) || []).filter(function (w) { return !/^(sets?|units?)$/i.test(w); }), hit = function (f) { return !nm.length || nm.some(function (w) { return f.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); };
        var P = S.filter(function (s) { return hit(String(s.file)) && (nm.length || me && String((s.meta || {})['프로젝트담당자'] || '').indexOf(me) >= 0); }), H = {}, M = [], sec = [];
        P.forEach(function (s) { var f = String(s.file).replace(/\.json$/i, ''), t = mb.b && root._qaMinSec9 ? String(root._qaMinSec9(mb.b, [f]) || '') : ''; if (t && !H[t]) { H[t] = 1; around9(t, n, 320).slice(-6).forEach(function (x) { sec.push('- (' + f + ') …' + x + '…'); }); } });
        P.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval || root._isPrivMail && root._isPrivMail(m.subject, m.body2000) || /minutes/i.test(m.subject || '')) return; var t = +new Date(String(m.date || '').replace(' ', 'T')) || 0, k = t + '|' + m.subject; if (H[k] || Date.now() - t > 120 * DAY) return; H[k] = 1; var o = around9(String(m.body2000 || '').split(/\bFrom\s*:|보낸\s*사람\s*:|-{2,}\s*Original/i)[0], n, 220); if (o.length) M.push({ t: t, w: String(m.sender || '').replace(/<.*|"/g, '').trim(), sj: String(m.subject), x: o.slice(0, 2).join(' … ') }); }); });
        (Array.isArray(A[2]) ? A[2] : []).forEach(function (y) { var o = around9(y.sj + ' ' + (y.c || ''), n, 160); if (o.length && !M.some(function (z) { return Math.abs(z.t - y.t) < 12e4; })) M.push({ t: y.t, w: y.w || y.f || '', sj: String(y.sj), x: '(앞부분만) ' + o[0] }); });
        if (!sec.length && !M.length) return '[고객 회의록과 최근 넉 달 메일에서 ' + n + ' 이 적힌 대목을 찾지 못했다]';
        return '[고객 회의록 ' + (mb.t ? md(mb.t) : '못 읽음') + ' 에서 ' + n + ' 이 나온 대목 — 지난 줄도 남아 있는 글이라 뒤쪽이 새 것이다]\n' + (sec.join('\n') || '- 없음') + '\n\n[메일에서 ' + n + ' 이 나온 대목, 새 것부터]\n' + (M.sort(function (a, b) { return b.t - a.t; }).slice(0, 12).map(function (x) { return '- ' + md(x.t) + ' ' + x.w + ' "' + x.sj.slice(0, 70) + '": ' + x.x; }).join('\n') || '- 없음');
    };
    var qtyQ9 = function (q) { return String(q).trim() + ' — 아래 대목에서만 답한다. 물은 제품의 이야기만 쓰고, 숫자만 같고 다른 제품이나 다른 일이면 버려라. 첫 줄에 확정됐는지, 아직이면 누구의 무엇을 기다리는지와 그 글의 날짜. 그다음 있는 것만 한 줄씩: 고객이 바란 것 · 우리가 말한 날짜와 수량(\"increasing to N\" 은 바로 앞에 적힌 수량을 N 으로 늘린다는 뜻이다. 그 아래에 다른 날짜로 적힌 수량은 따로이니 더하지 마라) · 정해지지 않은 것. 앞에 적힌 조건이나 제한이 뒤에서 complete, good to order 처럼 풀렸으면 앞의 것은 쓰지 마라. 맞는 대목이 없으면 첫 줄에 못 찾았다고만 하고 비슷한 다른 이야기를 늘어놓지 마라. 여덟 줄 안으로, "~습니다" 로. 무엇을 기록하겠다거나 바꾸겠다고 하지 마라. 끝에 한 줄: 회의록 뒤에 말로 정한 것은 모릅니다.\n⟦바로답:_qaQtyTalk9⟧'; };
    /** "○○ PO 받았어" — 고객에게 받는 발주를 물었는데 협력사 승인원을 답했다(2026-12-31) */
    var poAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 32 && /(^|\s)(고객\s*)?PO\s*(는|은|가|를)?\s*(아직\s*)?(안\s*)?(받았|받은|왔|온|들어왔|나왔|나온|언제\s*(나|온|와|받|들))/i.test(s) && !/협력사|업체|공급사|우리가|냈|보냈|써\s*줘|메일|자재|부품|번호|\d{4,}|SAP/i.test(s); };
    /** "○○가 답 준다는 거 뭐였지"·"고객이 확인해 준다고 한 거" — 우리 직원 이름이면 받지 않는다(이름은 성 한 글자로 어림) */
    var custSay9 = function (q) { var s = String(q || '').trim(), m = /^(\S{1,6}?)(이|가)\s*(답|회신|확인|검토|알려)\S*\s*(해\s*)?(준다|준대|준다고|주기로|한다|하기로)\S*\s*(한\s*)?(거|것|게|일)\S*\s*(뭐|있|알려|정리)?/.exec(s); return !!m && s.length < 40 && (/^고객/.test(m[1]) || !/^[김이박최정조서장오임전홍황송한윤권신류양손배백허남노하문강안유심][가-힣]{1,2}$/.test(m[1])) && !/협력사|업체|팀장|팀$|비나|공장/.test(m[1]) && !/메일|써\s*줘/.test(s); };
    /** 회의록의 "앞 이야기 -이름 to 하기로 한 일" 을 짝짓는다 — 줄바꿈이 사라져 뒤의 표를 이어 읽었다. 하기로 한 일은 소문자 낱말이 이어지는 데까지만 */
    var owePair9 = function (t) {
        var x = String(t || '').replace(/\s+/g, ' '), re = /-\s?([A-Z][a-z]+(?:\s(?:and|&)\s[A-Z][a-z]+)?)\s+to\s+((?:[a-z][a-z'’]*[ ,]*){1,14})/g, R = [], m, last = 0; while ((m = re.exec(x))) { var a = Math.max(last, m.index - 260), pre = x.slice(a, m.index).trim(); if (a > last) pre = pre.replace(/^\S*\s/, ''); R.push({ w: m[1], d: m[2].trim(), pre: pre }); last = m.index + m[0].length; } return R;
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.owePair9 = owePair9;
    root._qaMinWait149 = async function (q) {
        var po = poAsk9(q), re = po ? /\bP(?:HP)?O\b|발주/g : /\bto (?:review|advise|confirm|provide|share|follow up|send|check|update|issue)\b|\bwill (?:advise|confirm|provide|share|send|review|update)\b|waiting (?:for|on)/gi, lim = function (f, ms) { return Promise.race([Promise.resolve().then(f).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, ms); })]); };
        root._qaMa9 = { k: 'why', q: '' }; var A = await Promise.all([lim(function () { return root._qaMinAsk9(); }, 30000), lim(function () { return root._qaSourcesFor('모든 프로젝트 업무'); }, 20000)]), mb = root._qaMinBody9 || {}, me = root.getActiveUserName ? String(root.getActiveUserName() || '') : '', nm = (String(q).match(/[A-Za-z]{4,}/g) || []);
        var P = ((A[1] && A[1].srcs) || []).filter(function (s) { return nm.length ? nm.some(function (w) { return String(s.file).toLowerCase().indexOf(w.toLowerCase()) >= 0; }) : me && String((s.meta || {})['프로젝트담당자'] || '').indexOf(me) >= 0; }), H = {}, sec = [], M = [];
        P.forEach(function (s) { var f = String(s.file).replace(/\.json$/i, ''), t = mb.b && root._qaMinSec9 ? String(root._qaMinSec9(mb.b, [f]) || '').replace(/\s+/g, ' ') : ''; if (!t || H[t]) return; H[t] = 1; if (!po) { var OP = owePair9(t); if (OP.length) { sec.push('## ' + f + '\n' + OP.map(function (o) { return '- ' + o.w + ' 이(가) 하기로 한 일: "' + o.d + '" ← 무엇에 대해: "…' + o.pre + '"'; }).join('\n').slice(-9000)); } return; } var R = [], m; re.lastIndex = 0; while ((m = re.exec(t))) { var a = Math.max(0, m.index - 230), b = Math.min(t.length, m.index + 200), l = R[R.length - 1]; if (l && a <= l[1]) l[1] = b; else R.push([a, b]); } if (R.length) sec.push('## ' + f + '\n' + R.map(function (r) { return '- …' + t.slice(r[0], r[1]) + '…'; }).join('\n').slice(-9000)); });
        if (po) P.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval || /minutes/i.test(m.subject || '') || root._isPrivMail && root._isPrivMail(m.subject, m.body2000)) return; var t = +new Date(String(m.date || '').replace(' ', 'T')) || 0, k = t + '|' + m.subject, own = String(m.body2000 || '').split(/\bFrom\s*:|보낸\s*사람\s*:|-{2,}\s*Original/i)[0].replace(/\s+/g, ' '), i = own.search(/고객\s*(사\s*)?PO|\bPHPO\b|PO\s*(입수|접수|수령)|\bPO\b[^.]{0,40}(issue|release|cut|receiv)/i); if (H[k] || i < 0 || Date.now() - t > 150 * DAY) return; H[k] = 1; M.push('- ' + md(t) + ' ' + String(m.sender || '').replace(/<.*|"/g, '').trim() + ' "' + String(m.subject).slice(0, 70) + '": …' + own.slice(Math.max(0, i - 120), i + 220) + '…'); M[M.length - 1] = [t, M[M.length - 1]]; }); });
        return '[고객 회의록 ' + (mb.t ? md(mb.t) : '못 읽음') + ' — 지난 줄도 남아 있는 글이라 뒤쪽이 새 것이다]\n' + (sec.join('\n\n') || '- 맞는 대목 없음') + (po ? '\n\n[고객 PO 를 말한 메일, 새 것부터]\n' + (M.sort(function (a, b) { return b[0] - a[0]; }).slice(0, 10).map(function (x) { return x[1]; }).join('\n') || '- 없음') : '');
    };
    var poQ9 = function (q) { return String(q).trim() + ' — 고객이 우리에게 낸 발주(PO)를 묻는 말이다. 아래 글에서만 답하고, 우리가 협력사에 냈거나 낼 발주(우리 직원이 업체에 발주서를 나중에 주겠다고 쓴 것)나 승인원 이야기는 쓰지 마라. issued, received, cut 이라고 적힌 것은 받은 것이고, in process of issuing 이나 waiting 은 아직이다. 한 번호가 두 물건에 적혔으면 그렇다고 적어라. 첫 줄에 받은 것과 아직인 것을 한 문장으로. 그다음 한 줄씩: 받은 PO(물건 · 수량 · 번호가 적혔으면 번호) · 아직 기다리는 PO(물건 · 수량 · 누가 내기로 했는지) · PO 가 나와야 시작되는 일. 여덟 줄 안으로, "~습니다" 로, 글에 없으면 못 찾았다고만. 끝에 한 줄: 회의록 뒤에 온 PO 는 영업에 확인하세요.\n⟦바로답:_qaMinWait149⟧'; };
    var custQ9 = function (q) { return String(q).trim() + ' — 고객이 답이나 확인을 주기로 한 것을 묻는 말이다. 아래 회의록에서만 답한다. 외국 이름은 한글로 소리만 적었을 수 있으니 소리가 같은 영어 이름으로 읽어라. 사람을 말했으면 그 사람이 하기로 한 것만, "고객" 이라고만 했으면 고객 쪽 사람들이 하기로 한 것. 우리 회사가 하기로 한 것은 빼라. 무엇을 검토하고 알려 주기로 했는지는 "무엇에 대해" 의 **맨 끝 문장**에 있다. 앞쪽 글은 다른 이야기일 수 있다. 우리 회사 사람이 하기로 한 것은 빼라. 두 사람이 같이 하기로 한 것도 넣어라. 첫 줄에 몇 가지인지와 가장 급한 것 하나. 그다음 한 줄씩: 제품 · 무엇을 답하기로 했는지 · 그래서 우리가 기다리는 것. 같은 일의 앞 줄이 뒤 줄에서 끝났으면 빼라. 여덟 줄 안으로, "~습니다" 로. 그 사람이 없으면 못 찾았다고만. 끝에 한 줄: 회의록 뒤에 온 답은 보지 못했을 수 있습니다.\n⟦바로답:_qaMinWait149⟧'; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.poAsk9 = poAsk9; module.exports.custSay9 = custSay9; }
    /** ☎ "언제 나가" 답 끝에 전화로 들으신 말 — 답에 나온 제품 번호의 것만, 종류마다 가장 새 것. 정해진 날짜로는 적지 않는다 */
    var telAdd9 = function (t, L) {
        var K = {}; (L || []).forEach(function (x) { if (!x || x.k !== 'pull' && x.k !== 'ok' || !(x.no || []).some(function (n) { return String(t).indexOf(n) >= 0; })) return; var k = x.k + x.no.join(); if (!K[k] || x.at > K[k].at) K[k] = x; });
        var R = Object.keys(K).map(function (k) { return K[k]; }).sort(function (a, b) { return b.at - a.at; }); return R.length ? String(t) + '\n\n**들으신 말** — 글로 확인된 것은 아닙니다\n' + R.map(function (x) { return '- ' + md(x.at) + ' "' + String(x.s).slice(0, 80) + '"'; }).join('\n') : t;
    };
    if (typeof module !== 'undefined' && module.exports) module.exports.telAdd9 = telAdd9;
    if (typeof root._qaRelAns9 === 'function' && !root._qaRelAns9._tel9) { var ra0 = root._qaRelAns9, ra9 = async function () { var t = await ra0.apply(this, arguments); try { return typeof t === 'string' && root._pmAgent && root._pmAgent.heardTel ? telAdd9(t, root._pmAgent.heardTel()) : t; } catch (e) { return t; } }; Object.keys(ra0).forEach(function (k) { ra9[k] = ra0[k]; }); ra9._tel9 = 1; root._qaRelAns9 = ra9; }
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); try { var own9 = root._pmAgent && root._pmAgent.owns && root._pmAgent.owns(q); if (poAsk9(q) && !own9 && (!r || !r.agent && /^_qa(DoneYet|TaskWhen|TaskAll)$/.test(r.direct || '_qaDoneYet'))) return { agent: 1, q: poQ9(r && r.direct !== '_qaTaskAll' && r.q || q) }; if (custSay9(q) && !own9 && !(r && (r.direct || r.agent))) return { agent: 1, q: custQ9(q) }; if (qtyAsk9(q) && !(r && (r.direct || r.agent) && !/^_qa(DoneYet|TopicStatus)$/.test(r.direct || '')) /* 이 둘은 낱말로만 찾아 엉뚱한 메일을 냈다 */ && !(root._pmAgent && root._pmAgent.owns && root._pmAgent.owns(q))) return { agent: 1, q: qtyQ9((r && r.q) || q) }; } catch (e) { /* 원래 길 */ } return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
})(typeof window !== 'undefined' ? window : globalThis);
/** 🤝 "○○ 님 출장 동안 그 일은 누가 봐"(2026-12-31) — 맡긴 글이 없다는 말만 하고, AI 가 그분 일을 다른 일로 지어냈다.
 *  개요의 담당자 칸으로 그분이 맡은 제품과 같은 일을 하는 분을 보여 준다. 누구께 맡길지는 정하지 않는다. AI 0회. */
(function (root) {
    /** → 이름 | '' */
    var coverAsk9 = function (q) {
        var s = String(q || '').trim(); if (s.length > 60 || /써\s*줘|초안|메일|비나에|내가|제가/.test(s) || !/출장|휴가|연차|부재|자리\s*(를\s*)?비|없는\s*동안|안\s*계신/.test(s) || !/누가\s*(대신|맡|챙|봐|보|하|해)|대신\s*(누가|누구)|누구\S{0,2}\s*(한테|에게|께)\s*(물|연락|부탁|맡)/.test(s)) return '';
        var m = /([가-힣]{2,4}?)\s*(?:책임매니저|책임|선임|수석|매니저|파트장|부장|차장|과장)?\s*님/.exec(s); return m && !/^(고객|팀장|책임|담당|부장|대표|사장)$/.test(m[1]) ? m[1] : '';
    };
    /** P = [{n: 프로젝트, pm, roles: {기구: [이름]}}], my = 내 이름, away(이름) → '1/4~1/12 출장' | '' */
    var coverSay9 = function (name, P, my, away) {
        var R = {}, mine = [], etc = [], o = {}, pm = (P || []).filter(function (p) { return p.pm === name; }).map(function (p) { return p.n; }); (P || []).forEach(function (p) { Object.keys(p.roles || {}).forEach(function (r) { if (p.roles[r].indexOf(name) < 0) return; R[r] = 1; (p.pm === my ? mine : etc).push(p.n + ' (' + r + ')'); }); });
        (P || []).forEach(function (p) { Object.keys(R).forEach(function (r) { (p.roles[r] || []).forEach(function (w) { if (w === name) return; var z = o[w] = o[w] || { r: {}, n: [] }; z.r[r] = 1; if (p.pm === my) z.n.push(p.n); }); }); });
        var K = Object.keys(o), a = away(name), L = []; if (a) L.push('- ' + name + ' 님: ' + a);
        if (mine.length) L.push('- 내 프로젝트에서 맡은 것: ' + mine.join(', ')); else if (Object.keys(R).length) L.push('- 내 프로젝트 개요에는 담당으로 적혀 있지 않습니다'); if (etc.length) L.push('- 다른 분 프로젝트에서 맡은 것 ' + etc.length + '건');
        if (pm.length) L.push('- PM 인 프로젝트 ' + pm.length + '건: ' + pm.slice(0, 6).join(', ') + (pm.length > 6 ? ' 외' : '')); else if (!Object.keys(R).length) L.push('- 프로젝트 개요의 담당자 칸에서 이름을 찾지 못해, 무슨 일을 맡은 분인지는 앱이 모릅니다');
        return L.join('\n') + (K.length ? '\n\n**같은 일(' + Object.keys(R).join(', ') + ')을 맡고 있는 다른 분** — 프로젝트 개요에 적힌 분들입니다\n' + K.sort(function (x, y) { return (away(x) ? 1 : 0) - (away(y) ? 1 : 0) || o[y].n.length - o[x].n.length; }).slice(0, 5).map(function (w) { var z = away(w); return '- ' + w + ' 님' + (o[w].n.length ? ' · 내 프로젝트 ' + o[w].n.join(', ') : '') + (z ? ' · ✈️ ' + z : ''); }).join('\n') : '') + '\n\n누가 대신 보는지는 앱이 정하지 않습니다. 본인이나 팀장님께 확인하세요.';
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.coverAsk9 = coverAsk9; module.exports.coverSay9 = coverSay9; return; }
    var cv = root._qaCover9; if (typeof cv === 'function') root._qaCover9 = async function (q) {
        var name = coverAsk9(q), X = await Promise.all([cv.apply(this, arguments), name ? root._qaSourcesFor('모든 프로젝트 업무').catch(function () { return null; }) : null, name && root._qaAwayBook9 ? root._qaAwayBook9(false).catch(function () { return []; }) : null]); if (!name || !X[1]) return X[0];
        var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, my = ''; try { my = (root.AddressBook.load() || []).filter(function (p) { return p && p.name !== p.dept && String(p.email || '').split('@')[0].toLowerCase() === String(root._appUserKey || root._nasAccount || '').toLowerCase(); })[0].name; } catch (e) { my = ''; }
        var P = X[1].srcs.map(function (s) { var m = (s.open ? root.projectMeta : s.meta) || {}, r = {}; Object.keys(m).forEach(function (k) { if (!/담당자$/.test(k) || k === '프로젝트담당자') return; var v = String(m[k] || '').split(/[,;/]/).map(function (z) { return z.trim(); }).filter(Boolean); if (v.length) r[k.replace(/담당자$/, '')] = v; }); return { n: String(s.file || s.label || '').replace(/\.json$/i, ''), pm: String(m['프로젝트담당자'] || '').trim(), roles: r }; });
        var aw = function (n) { var o = (X[2] || []).filter(function (z) { return z.n === n; })[0]; return o ? md(o.a) + '~' + md(o.b) + ' ' + o.w : ''; }, t = coverSay9(name, P, my, aw), a = String(X[0] || '');
        return a && !/찾지 못했습니다\*\*/.test(a) ? a : '🔖 🤝 **' + name + ' 님이 누구에게 맡겼는지 적힌 글은 최근 45일 메일에서 찾지 못했습니다**\n\n' + t;
    };
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return coverAsk9(q) && (!r || r.agent || !r.direct) ? { direct: '_qaCover9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return coverAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/** 🧱 "부품표 언제 받은 거야" · "부품표 새로 받아야 돼"(2026-12-31) — 날짜가 없다고 틀리게 답했다. 답은 이미 있는 _qaBomOld9 */
(function (root) {
    var bomAgeAsk9 = function (q) { var s = String(q || '').trim(); return s.length < 40 && /부품표|\bBOM\b|비오엠/i.test(s) && (/언제\s*(받|거|꺼|것|조회|불러)|최신|옛날|오래|며칠/.test(s) || /(새로|다시)\s*(받아야|받을|조회해야)/.test(s)) && !/메일|보내|바뀐|변경|패널|커넥터|고객|써\s*줘|\d{6}/.test(s); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.bomAgeAsk9 = bomAgeAsk9; return; }
    var o = root._qaFollowupResolve; if (typeof o === 'function') { var w = function (q) { var r = o.apply(this, arguments); return bomAgeAsk9(q) && (!r || r.agent || !r.direct) ? { direct: '_qaBomOld9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w; }
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return bomAgeAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🏢 간트에 담긴 결재 글은 들어온 날의 상태다 — 이미 끝난 결재를 '결재 중' 이라 했다(2027-01-01 원문 대조) → 결재함의 지금 상태로 바꿔 적는다(읽기만) */
(function (root) {
    /** 글 속 '진행중 / 진행중' 을 같은 줄 뒤에 적힌 문서의 지금 상태로. M = {문서번호:{status,who}} */
    var apvNow9 = function (t, M) {
        return String(t).replace(/진행중\s*\/\s*진행중((?:(?!진행중\s*\/\s*진행중)[^\n]){0,200}?\/approval\/document\/(\d+))/g, function (a, rest, id) { var d = (M || {})[id]; if (!d) return a; return (/완료/.test(d.status) ? '지금은 결재 완료' : /반려/.test(d.status) ? '지금은 반려됨' : /진행/.test(d.status) ? '지금도 결재 진행 중' + (d.who ? '(' + d.who + ' 차례)' : '') : '지금 ' + d.status) + rest; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.apvNow9 = apvNow9; return; }
    var C = null;
    root._qaApvNow9 = async function (t) {
        if (typeof t !== 'string' || !/진행중\s*\/\s*진행중[^\n]{0,200}\/approval\/document\/\d/.test(t)) return t;
        if (!C || Date.now() - C.at > 3e5) { var c = { at: Date.now() }; c.p = Promise.race([fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&duration=12&limit=1000').then(function (r) { return r.json(); }), new Promise(function (z) { setTimeout(function () { z(null); }, 6000); })]).then(function (j) { var M = {}, L = (j && j.docs) || []; L.forEach(function (d) { M[d.id] = { status: String(d.status || ''), who: [].concat(d.currentUsers || []).map(function (u) { return (u && u.name) || (typeof u === 'string' ? u.trim() : ''); }).filter(Boolean).slice(0, 2).join(', ') }; }); if (!L.length) C = null; return M; }).catch(function () { C = null; return {}; }); C = c; }
        try { return apvNow9(t, await C.p); } catch (e) { return t; }
    };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🗓 "○○ 금형 다 됐어" 에 간트의 금형 단계가 내년인데 말하지 않았다(2027-01-01 대조) → 묻는 일이 간트 단계로 있으면 그 계획을 함께 적는다. 낱말은 데이터 */
(function (root) {
    root.QA_STAGE_WORDS9 = root.QA_STAGE_WORDS9 || [['금형', /금형|툴링/, /TOOL|금형/i]];
    /** V = [{name, ms:[{name, at, end}]}] → 붙일 글(없으면 ''). 아직 시작 안 한 것과 지금 하는 것만 */
    var stageOf9 = function (q, V, now) {
        var K = root.QA_STAGE_WORDS9.filter(function (k) { return k[1].test(String(q || '')); })[0]; if (!K) return ''; var d8 = function (t) { var d = new Date(t + 36e5); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
        return (V || []).map(function (v) { var M = (v.ms || []).filter(function (m) { return K[2].test(m.name || '') && m.at && m.end; }).sort(function (a, b) { return a.at - b.at; }), n = M.filter(function (m) { return m.end >= now; })[0]; if (!n) return ''; return '\n- **간트 계획: ' + v.name + ' 의 ' + n.name + ' 은(는) ' + d8(n.at) + ' ~ ' + d8(n.end) + '**' + (n.at > now ? (M[0] === n ? ' — 아직 시작 전입니다' : '') : ' — 지금 하는 때입니다') + '. 계획 날짜라 실제 발주와 다를 수 있습니다'; }).join('');
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.stageOf9 = stageOf9; return; }
    root._qaStageOf9 = stageOf9;
})(typeof window !== 'undefined' ? window : globalThis);
/* 🧱 "○○ 박스 설계변경 끝났어" → 설계변경 문서의 부품 표로(제품을 짚었을 때만, 못 찾으면 원래 답) */
(function (root) {
    if (typeof module !== 'undefined' && module.exports) return; var ask = root._qaPartEcoAsk9, o = root._qaFollowupResolve; if (typeof o !== 'function' || !ask) return;
    var w = function (q) { var r = o.apply(this, arguments); return ask(q) && (!r || !r.then && (/^_qa(DoneYet|TaskAll|BomChg9|RelAns9)$/.test(r.direct || '') || !r.direct && !r.agent)) ? Object.assign({ q: String(q) }, r || {}, { direct: '_qaPartEco9' }) : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { try { if (ask(q)) return false; } catch (e) { /* 그대로 */ } return sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🛒 "발주 들어갔어" — 부품 몇 가지를 발주한 글을 보고 제품 전체를 발주한 것처럼 답했다(2027-01-01 원문 대조).
   발주서를 보냈다고 적은 글마다 무엇을, 누구에게, 어느 제품 부품표의 것인지 가른다. AI 0회 */
(function (root) {
    /** 물건을 짚지 않고 우리가 낸 발주를 묻는 말. rest = 제품 이름과 묻는 말을 뺀 나머지 낱말들 */
    var poOutAsk9 = function (q, rest) { var s = String(q || '').trim(); return s.length < 34 && /(발주|\bPO\b)\S{0,2}\s*(는|은|가)?\s*(다\s*|벌써\s*|이미\s*)?(들어갔|나갔|했어|했나|했지|됐|냈|넣었|어디까지|뭐뭐\s*했)/i.test(s) && !/고객|받|왔|접수|\d{6}|#G|써\s*줘|초안|누가|누구|언제|얼마|몇|안\s*(한|했|된|됐)|못/.test(s) && !(rest || []).length; };
    /** 발주서를 보냈거나 발주했다고 적은 문장. 부탁·접수·검토는 아니다 */
    var poLine9 = function (t) { return String(t || '').split(/\n|(?<=[다요])\.\s+/).map(function (z) { return z.replace(/\s+/g, ' ').trim(); }).filter(function (z) { return z.length < 160 && z.indexOf('│') < 0 && /발주[^.]{0,16}(전송|송부|발행|진행\s*하였|완료|넣었|나갔|했습니다|하였습니다)/i.test(z) && !/요청|접수|결재|여부|예정|필요|문의|도움말|고객|기준|하겠/.test(z); })[0] || ''; };
    /** 샘플 것인가 양산 것인가 — 글에 적힌 말로만. 둘 다거나 없으면 '' */
    var poKind9 = function (z, sj) { var mp = /양산|선행\s*발주/.test(z), sp = /proto|샘플|시제품|sample/i.test(z + ' ' + sj); return mp ? '양산' : sp ? '샘플' : ''; };
    /** 글에 적힌 납품일 → 그 해의 날(0 = 없음). t = 글 쓴 때 */
    var poDue9 = function (x, t) { var m = /(\d{1,2})\s*월\s*(\d{1,2})\s*일[^\n]{0,8}(?:납품|입고)|(?:납품|입고)[^\n\d]{0,12}(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(String(x || '')); if (!m) return 0; var mo = +(m[1] || m[3]), d = +(m[2] || m[4]), y = new Date(t).getFullYear(), r = +new Date(y, mo - 1, d); return r < t - 60 * 864e5 ? +new Date(y + 1, mo - 1, d) : r; };
    /** 글에 적힌 부품 번호와 이름(표의 '번호 │ 이름') */
    var poPart9 = function (t) { var O = {}, L = []; String(t || '').replace(/(?<!\d)(1\d{5})(?!\d)\s*(?:│\s*([A-Z][A-Z0-9 \/]{1,20}))?/g, function (z, c, n) { if (!O[c]) { O[c] = { c: c, n: '' }; L.push(O[c]); } if (n && !O[c].n) O[c].n = n.trim(); return z; }); return L; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.poOutAsk9 = poOutAsk9; module.exports.poLine9 = poLine9; module.exports.poPart9 = poPart9; module.exports.poKind9 = poKind9; module.exports.poDue9 = poDue9; return; }
    var DAY = 864e5, md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); }, nm = function (f) { return (/([가-힣]{2,4})(?![가-힣])/.exec(String(f || '').replace(/^\s*["']?(구매|영업|생산|품질|물류|자재|개발)(?=[가-힣]{3})/, '')) || [])[1] || String(f || '').replace(/<.*/, '').replace(/["']/g, '').trim(); };
    var OLD9 = null; root._qaPoOut9 = async function (q) {
        var od = OLD9; OLD9 = null;
        var g = await root._qaAllSourcesFor('모든 프로젝트'), nq = root._qaNorm ? root._qaNorm(String(q)) : q, sc = root._qaScope9(nq, g), F = sc.named ? sc.F : ((g && g.srcs) || []).filter(function (s) { return s.open; }), S = {}, L = []; if (!F.length) return null;
        F.forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw, t = m && !m.approval ? +new Date(String(m.date || '').replace(' ', 'T')) : 0; if (!t || t < Date.now() - 75 * DAY || !/@([\w-]+\.)*kortek\./i.test(m.sender || '')) return; var own = root._qaMailOwn ? root._qaMailOwn(m.body2000 || '') : String(m.body2000 || ''), z = poLine9(own), k = Math.round(t / 6e4) + nm(m.sender); if (!z || S[k]) return; S[k] = 1; L.push({ t: t, f: nm(m.sender), to: nm(m.to), sj: String(m.subject || ''), z: z, m: m, own: own }); }); });
        var pn = F.slice(0, 2).map(function (s) { return String(s.file || '').replace(/\.json$/i, ''); }).join(', '); L.sort(function (a, b) { return b.t - a.t; });
        if (!L.length && od && typeof root[od.direct] === 'function') return root[od.direct](od.q || q); if (!L.length) return '🔖 🛒 **' + pn + ' — 최근 75일 메일에 발주서를 보냈다는 글을 찾지 못했습니다**\n\n발주를 안 했다는 뜻은 아닙니다. SAP 구매오더로만 냈으면 메일에 없습니다. 부품을 짚어 물으시면 그 부품 이야기를 찾습니다(예: "컨버터 발주했어").';
        await Promise.all(L.slice(0, 8).map(async function (x) { try { var b = root._mbFullBody ? await Promise.race([root._mbFullBody(x.m), new Promise(function (z) { setTimeout(function () { z(null); }, 6000); })]) : null; x.b = String((b && b.body) || b || x.m.body2000 || ''); } catch (e) { x.b = String(x.m.body2000 || ''); } }));
        var U = []; F.forEach(function (s) { var B = ((s.open ? root.tabData : s.td) || {}).bomByUnit || {}; Object.keys(B).forEach(function (u) { var c = String((B[u] || {}).material || ''); if (c) U.push({ c: c, u: u, t: JSON.stringify((B[u].rows || []).map(function (r) { return r.IDNRK; })) }); }); }); var all = {}, SEEN = {}, TL = {}; /* 납품일이 지났으면 같은 건의 마지막 글도 — 그 뒤 일정이 다시 이야기됐을 수 있다 */ try { await Promise.race([root._qaBoxLater9(Date.now() - 27 * DAY), new Promise(function (z) { setTimeout(z, 8000); })]); } catch (e) { /* 편지함 없이 */ }
        var ln = L.slice(0, 8).map(function (x) {
            var P = poPart9(x.b), ow = poPart9(x.own), W = {}, H = U.filter(function (u) { var n = P.filter(function (p) { return u.t.indexOf(p.c) >= 0; }).length; if (n) W[u.c] = n; return n; }); H.forEach(function (u) { all[u.c] = 1; });
            var key = P.map(function (p) { return p.c; }).join(), same = !ow.length && P.length && SEEN[key]; if (!ow.length && P.length) SEEN[key] = 1;
            return '- **' + md(x.t) + ' ' + x.f + ' → ' + (x.to || '?') + '**' + (poKind9(x.z, x.sj) ? ' (' + poKind9(x.z, x.sj) + ')' : '') + ' "' + x.z.slice(0, 110) + '"' + (function (d) { return d ? '\n  - 납품 ' + md(d) + (d + DAY <= Date.now() ? ' — **날이 지났습니다. 들어왔는지 확인하세요**' + (TL[x.sj] ? '' : (TL[x.sj] = 1, root._qaBoxTail9 ? root._qaBoxTail9(x.sj, x.t) : '')) : '') : ''; })(poDue9(x.own, x.t)) + (same ? '' : '\n  - ' + (P.length ? (ow.length ? '부품 ' : '어느 부품인지는 첨부에 있습니다. 앞서 발주를 부탁한 글의 표는 ') + P.length + '가지: ' + P.slice(0, 5).map(function (p) { return p.c + (p.n ? ' ' + p.n : ''); }).join(', ') + (P.length > 5 ? ' 외 ' + (P.length - 5) : '') + (H.length ? ' (부품표에 있는 것: ' + H.map(function (u) { return u.c + (u.u ? ' ' + u.u : '') + ' ' + W[u.c] + '가지'; }).join(', ') + ')' : '') : '무엇을 발주했는지는 첨부에 있습니다. 메일 제목: ' + x.sj.replace(/^((re|fw|fwd)\s*:\s*)+/i, '').slice(0, 70)));
        }).join('\n'), no = U.filter(function (u) { return !all[u.c]; });
        return '🔖 🛒 **' + pn + ' — 발주서를 보냈다는 글은 ' + L.length + '건입니다. 부품마다 따로 낸 것이라 제품 전체가 발주된 것은 아닙니다**\n\n' + ln + (L.length > 8 ? '\n- 외 ' + (L.length - 8) + '건' : '') + (no.length && no.length < U.length ? '\n\n**' + no.map(function (u) { return u.c + (u.u ? '(' + u.u + ')' : ''); }).join(', ') + ' 의 부품이라고 적힌 발주 글은 못 찾았습니다.**' : '') + '\n\n최근 75일 메일만 봤습니다. SAP 구매오더로만 낸 것과 구매팀이 따로 낸 것은 여기 없습니다. 부품을 짚어 물으시면 더 찾습니다(예: "컨버터 발주했어").';
    };
    var ask = function (q) { if (!root._qaBuyW9) return false; var s = root._qaNorm ? root._qaNorm(String(q || '')) : String(q || ''), rest = root._qaBuyW9(s.replace(/\bPO\b/gi, ' ')).filter(function (w) { return !/^(들어갔|나갔|했|됐|냈|넣었|다|벌써|이미|뭐뭐|MVD|TVD|TPR|PTD|BTN|\d)/i.test(w) && !(root._qaIsProjWord && root._qaIsProjWord(w)); }); return poOutAsk9(s, rest); };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { var r = o.apply(this, arguments); if (ask(q) && (!r || !r.then && (/^_qa(DoneYet|ProjAsk)$/.test(r.direct || '') || !r.direct && !r.agent))) { OLD9 = r && r.direct === '_qaProjAsk' ? r : null; return { direct: '_qaPoOut9', q: String(q) }; } return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { try { if (ask(q)) return false; } catch (e) { /* 그대로 */ } return sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🗃 "펌웨어 언제 등록됐어" · "모델명세서 등록됐어"(2027-01-01) — 등록 날짜가 없다고 했지만 등록 신청 결재에 올린 날과 끝난 날이 있다.
   문서 종류는 제목의 번호(P11 등)로 가린다. AI 0회, 읽기만 */
(function (root) {
    root.QA_DMS_KIND9 = root.QA_DMS_KIND9 || [['펌웨어', /펌웨어|firmware|\bF\/?W\b|\bP11\b/i, /P11|firmware|펌웨어/i], ['EDID', /\bEDID\b|\bP12\b/i, /P12|EDID/i], ['모델명세서', /모델\s*명세서|규격서|\bP04\b/i, /P04|모델\s*명세서/i], ['제품 사양서', /제품\s*사양서|\bP03\b/i, /P03/i], ['검사 기준서', /검사\s*기준|\bIIS\b|\bP06\b/i, /P06|IIS/i], ['P05', /\bP05\b/i, /P05/i], ['P02', /\bP02\b/i, /P02/i], ['P09', /\bP09\b/i, /P09/i]];
    /** 그 문서가 등록됐는지, 언제였는지 묻는 말 → 종류 | null */
    var regAsk9 = function (q) { var s = String(q || '').trim(); if (s.length > 40 || !/등록\s*(은|이)?\s*(다\s*)?(됐|했|끝났|된|완료|언제)|언제\s*등록/.test(s) || /해\s*줘|해야|할\s|안\s*(한|된|했|됐)|못|빠진|남은|누가|어떻게|왜|메일|주소|고객사|써|\d{6}/.test(s)) return null; return root.QA_DMS_KIND9.filter(function (k) { return k[1].test(s); })[0] || null; };
    /** 제목에 그 이름이 있는가 — 한 글자 빠뜨린 것까지(긴 이름만) */
    var nearName9 = function (w, t) { w = String(w).toLowerCase(); t = String(t).toLowerCase(); if (t.indexOf(w) >= 0) return true; if (w.length < 7) return false; for (var i = 1; i < w.length; i++) if (t.indexOf(w.slice(0, i) + w.slice(i + 1)) >= 0) return true; return false; };
    /** 이 제목이 그 프로젝트 파일의 제품 것인가 — 이름이 같아도 크기가 다르면 다른 제품이다. 제목에 크기가 없으면 이름만 */
    var ofFile9 = function (file, t) {
        file = String(file || '').replace(/\.json$/i, ''); var W = (file.match(/[A-Za-z]{5,}/g) || []).filter(function (w) { return !/^(content|developers|upright|landscape|curved|button|topper|display|panel|ideck)$/i.test(w); }), nz = function (x) { return parseFloat(x); }, Z = (file.match(/(?<![A-Za-z\d.])\d{1,2}(?:\.\d)?(?![\d.])/g) || []).map(nz), T = (String(t).match(/(?<![A-Za-z\d.])\d{1,2}(?:\.\d)?(?![\d.])/g) || []).map(nz);
        return W.some(function (w) { return nearName9(w, t); }) && (!T.length || !Z.length || T.some(function (x) { return Z.indexOf(x) >= 0; }));
    };
    /** 이 제목이 어느 제품 것인가 — 품번이 적혔으면 품번으로만, 아니면 이름과 크기로. F = [{file, codes}] */
    var ownFile9 = function (t, F) { var c = (String(t).match(/(?<!\d)5\d{5}(?!\d)/g) || []), H = c.length ? F.filter(function (f) { return f.codes.some(function (x) { return c.indexOf(x) >= 0; }); }) : []; return H.length ? H : F.filter(function (f) { return ofFile9(f.file, t); }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.regAsk9 = regAsk9; module.exports.nearName9 = nearName9; module.exports.ofFile9 = ofFile9; module.exports.ownFile9 = ownFile9; return; }
    var G = 'http://127.0.0.1:5000/gw/approval/', md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); };
    root._qaOwnFile9 = ownFile9;
    root._qaDmsReg9 = async function (q) {
        var nq = root._qaNorm ? root._qaNorm(String(q)) : String(q), k = regAsk9(q) || regAsk9(nq); if (!k) return null; var R = await Promise.all([fetch(G + 'doclist?box=all&duration=12&limit=1000').then(function (r) { return r.json(); }).catch(function () { return null; }), root._qaAllSourcesFor('모든 프로젝트')]), D = R[0] && R[0].docs; if (!D) return '🔖 🗃 그룹웨어 결재 문서를 이번에 읽지 못했습니다. 로그인을 확인하고 다시 물어 주세요.';
        var sc = root._qaScope9(nq.replace(k[1], ' '), R[1]);
        var tc = /터치|touch/i.test(q), L = D.filter(function (d) { var t = String(d.title || ''); return /DMS/.test(String(d.formName) + t) && k[2].test(t) && (!tc || /터치|touch/i.test(t)) && (sc.codes.some(function (c) { return t.indexOf(c) >= 0; }) || sc.F.some(function (f) { return ofFile9(f.file, t); })); }).sort(function (a, b) { return String(b.draftedAt).localeCompare(String(a.draftedAt)); }).slice(0, 8);
        var FC = sc.F.map(function (s) { var m = s.meta || {}; return { file: String(s.file || '').replace(/\.json$/i, ''), codes: (JSON.stringify([m.KTKPN, m.models]) || '').match(/(?<!\d)5\d{5}(?!\d)/g) || [] }; }), many = sc.named && FC.length > 1, GOT = {}; L.forEach(function (d) { d.o9 = ownFile9(d.title, FC); d.o9.forEach(function (f) { GOT[f.file] = 1; }); });
        var none = many ? FC.filter(function (f) { return !GOT[f.file]; }).map(function (f) { return f.file; }) : [], who = sc.named ? (many ? FC.filter(function (f) { return GOT[f.file]; }) : FC).slice(0, 4).map(function (f) { return f.file; }).join(', ') || FC.map(function (f) { return f.file; }).join(', ') : '내 제품'; if (!L.length) return '🔖 🗃 **' + who + ' — 최근 1년 결재에서 ' + k[0] + ' 등록 신청서를 찾지 못했습니다**\n\n제목에 문서 번호나 제품 이름이 없는 신청서는 못 찾습니다. 나에게 보이는 결재만 봤습니다.';
        await Promise.all(L.map(async function (d) { d.k9 = 0; if (!/완료/.test(d.status)) return; try { var j = await (await fetch(G + 'body-html?docId=' + d.id)).json(); d.k9 = root._qaOkDate9(j && j.html); } catch (e) { d.k9 = 0; } }));
        var op = L.filter(function (d) { return !/완료/.test(d.status); }), ln = function (d) { return '- **' + md(new Date(d.draftedAt)) + ' 올림' + (/완료/.test(d.status) ? d.k9 ? ', ' + md(d.k9) + ' 끝남' : ', 완료(끝난 날은 못 읽음)' : ', 결재 중' + (d.currentUsers ? ' · ' + [].concat(d.currentUsers).join(', ').trim() + ' 님 차례' : '')) + '** — ' + String(d.title).replace(/^\s*\[?DMS[^\]\[]*\]?\s*/, '').replace(/\s+/g, ' ').slice(0, 90) + ' (' + d.drafterName + ')' + (many && d.o9.length ? ' → ' + d.o9.map(function (f) { return f.file; }).join(', ') : ''); };
        return '🔖 🗃 **' + who + ' — ' + k[0] + ' 등록 신청은 ' + L.length + '건이고, ' + (op.length ? op.length + '건이 아직 결재 중입니다' : '모두 결재가 끝났습니다') + '**\n\n' + L.map(ln).join('\n') + (none.length ? '\n\n**신청서를 못 찾은 제품:** ' + none.slice(0, 5).join(', ') : '') + '\n\n등록 신청서의 결재 날짜입니다. DMS 에 실제로 올라갔는지는 DMS 에서 확인하세요. 최근 1년, 나에게 보이는 결재만 봤습니다.';
    };
    var ask = function (q) { return !!regAsk9(q); }, o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { var r = o.apply(this, arguments); return ask(q) && (!r || !r.then) ? { direct: '_qaDmsReg9', q: String(q) } : r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return ask(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🧭 제품 이름 없이 "신뢰성 시험 언제 끝나" · "샘플 언제 나갔어"(2027-01-01) — 이름을 넣으면 맞는 답이 있는데 안 넣으면 다른 제품 일정이나 문서 기록만 봤다.
   열린 프로젝트 이름을 넣어 있는 답으로 잇는다. 새로 계산하지 않는다 */
(function (root) {
    var relEnd9 = function (q) { return /^(지금\s*|이번\s*)?(신뢰성\s*)?시험\s*(은|이)?\s*언제\s*(쯤\s*)?(끝나|끝날)\S{0,4}\s*[?？]?$/.test(String(q || '').trim()); };
    /** "시험 뭐 남았어" · "○○ 신뢰성 시험 남은 거" → 앞에 적힌 제품 말('' = 이름 없이) | null */
    var relLeft9 = function (q) { var s = String(q || '').trim(), m = s.length <= 34 && /^(.{0,18}?)\s*(?:신뢰성\s*)?시험\s*(?:은|이|중에)?\s*(?:아직\s*)?(?:(?:뭐|어떤\s*거|몇\s*개|얼마나)\s*(?:가|이)?\s*(?:더\s*)?남(?:았|아)|남은\s*(?:거|것|게))/.exec(s); return !m || /인증|불량|문제|이슈|메일|써\s*줘/.test(s) ? null : m[1].replace(/(은|는|의)$/, '').trim(); };
    /** 우리가 보낸 샘플의 날짜를 묻는 말 → 앞에 적힌 말('' = 이름 없이) | null */
    var shipWhen9 = function (q) { var m = /^(.{0,24}?)\s*(?:샘플|시료)\s*(?:은|이)?\s*언제\s*(?:나갔|나간|보냈|출하\s*(?:했|됐)|출고\s*(?:했|됐)|발송\s*(?:했|됐))\S{0,4}\s*[?？]?$/.exec(String(q || '').trim()); return !m || /업체|공급|협력|에서|한테|에게|가$|님/.test(m[1]) ? null : m[1].trim(); };
    /** 파일 이름에서 제품 이름 한 낱말 */
    var openW9 = function (f) { return (String(f || '').match(/[A-Za-z]{5,}/g) || [])[0] || ''; };
    if (typeof module !== 'undefined' && module.exports) { module.exports.relEnd9 = relEnd9; module.exports.shipWhen9 = shipWhen9; module.exports.openW9 = openW9; module.exports.relLeft9 = relLeft9; return; }
    root._qaRelLeftAsk9 = function (q) { return relLeft9(q) != null; }; /* js/146 이 이 말은 받지 않게 */
    /** 발송 안내가 있으면 그것, 없으면 예전 답(단계 일정) */
    root._qaShipWhen9 = async function (q) { var t = null; try { t = root._qaShipNotice ? await root._qaShipNotice(q) : null; } catch (e) { t = null; } return typeof t === 'string' && /🛫 \*\*/.test(t) && /\n- \*\*\d{1,2}\/\d{1,2} /.test(t) ? t : root._qaStageWhen ? root._qaStageWhen(q) : t; };
    var ask = function (q) { return relEnd9(q) || shipWhen9(q) != null || relLeft9(q) != null; }, o = root._qaFollowupResolve; if (typeof o !== 'function') return;
    var w = function (q) {
        var r = o.apply(this, arguments), n = openW9(root.currentDriveFileName), h = shipWhen9(q);
        if (relEnd9(q) && n && root._relAsk9 && root._relAsk9(n + ' ' + q) === 'one' && (!r || !r.then && !/^_qaRelAns9$/.test(r.direct || ''))) return { direct: '_qaRelAns9', q: n + ' ' + q };
        var lf = relLeft9(q); if (lf != null && root._relAsk9 && (!r || !r.then)) { var nm = lf ? (root._qaNorm ? root._qaNorm(lf) : lf) : n, q2 = nm + ' 신뢰성 시험 언제 끝나'; if (nm && root._relAsk9(q2) === 'one') return { direct: '_qaRelAns9', q: q2 }; }
        if (h != null && (h || n) && (!r || !r.then && (!r.direct || !h || /^_qa(StageWhen|ShipNotice)$/.test(r.direct)))) return { direct: '_qaShipWhen9', q: h ? (r && r.q) || String(q) : n + ' ' + q };
        return r;
    }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return ask(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🗃 등록 날짜 답 뒤 "○○ 은 왜 없어"(2027-01-01) — 바로 앞 답에 '신청서를 못 찾은 제품' 이 있을 때만. AI 가 길게 돌며 관계없는 문서를 붙였다.
   까닭은 결재로 알 수 없으니 지어내지 않고, 있을 수 있는 경우와 확인할 곳만 적는다 */
(function (root) {
    /** 바로 앞 답(last)과 이어 묻는 말 → {kind, miss:[제품]} | null */
    var dmsWhy9 = function (q, last) {
        var s = String(q || '').trim(), t = String(last || ''), m = /\*\*신청서를 못 찾은 제품:\*\* ([^\n]+)/.exec(t), k = /— (\S+) 등록 신청은/.exec(t); if (!m || !k || s.length > 30 || !/왜\s*(없|안)|없는\s*(거|이유|까닭)|안\s*올렸/.test(s)) return null;
        var A = m[1].split(', ').map(function (x) { return x.trim(); }), W = (s.match(/[A-Za-z]{4,}|\d{1,2}(?:\.\d)?/g) || []).map(function (w) { return w.toLowerCase(); }), H = W.length ? A.filter(function (a) { return W.some(function (w) { return /\d/.test(w) ? (a.match(/\d{1,2}(?:\.\d)?/g) || []).some(function (n) { return parseFloat(n) === parseFloat(w); }) : a.toLowerCase().indexOf(w) >= 0; }); }) : A;
        return H.length ? { kind: k[1], miss: H } : null;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.dmsWhy9 = dmsWhy9; return; }
    var last9 = function () { var h = (root._ganttQaHistory || []).filter(function (m) { return m && m.role === 'ai' && !m.pending && m.text; }); return h.length ? h[h.length - 1].text : ''; }, HIT = null;
    root._qaDmsWhy9 = async function (q) { var x = HIT || dmsWhy9(q, last9()); HIT = null; if (!x) return null; return '🔖 🗃 **' + x.miss.join(', ') + ' — ' + x.kind + ' 등록 신청서가 나에게 보이는 최근 1년 결재에 없습니다. 왜 없는지는 결재로 알 수 없습니다**\n\n있을 수 있는 경우\n- 아직 올리지 않았습니다\n- 다른 분이 올려 나에게 안 보입니다\n- 1년보다 전에 올렸습니다\n\nDMS 에서 품번으로 찾아보시면 바로 가려집니다.'; };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { var x = dmsWhy9(q, last9()); if (x) { HIT = x; return { direct: '_qaDmsWhy9', q: String(q) }; } return o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return dmsWhy9(q, last9()) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🔩 "○○ 금형 언제 나와"(2027-01-01) — AI 가 다른 프로젝트 간트 날짜를 늘어놓았다. 금형을 정말 시작했는지는 금형 의뢰서 결재로,
   언제인지는 그 제품 간트의 TOOLING 줄로만 답한다. AI 0회, 읽기만. 토퍼는 js/146 이 먼저 답한다 */
(function (root) {
    /** 금형이 언제인지, 시작했는지 묻는 말인가 */
    var toolAsk9 = function (q) { var s = String(q || '').trim(); return s.length <= 34 && /(금형|툴링)\s*(은|이|제작)?\s*(다\s*)?(언제|시작\s*(했|됐)|어디까지|나왔)/.test(s) && !/금형비|견적|단가|메일|써\s*줘|수정|왜|누가|누구/.test(s); };
    /** 간트에서 금형 단계와 그 아래 품목 → [{n, a, b, sub:[{n, a, b}]}] (날짜가 있는 것만) */
    var toolRows9 = function (gd, ci) {
        var O = [], cur = null, c = function (r, k) { return ci[k] >= 0 ? String(r[ci[k]] || '').slice(0, 10) : ''; };
        (gd || []).forEach(function (r) { if (!r) return; var lv = +r._level || 0, dv = String(r._origDev || ''); if (lv === 0) { cur = /TOOL|금형/i.test(dv) && !/tooled/i.test(dv) && c(r, 'start') && c(r, 'plan') ? { n: dv.replace(/\*/g, ''), a: c(r, 'start'), b: c(r, 'plan'), sub: [] } : null; if (cur) O.push(cur); } else if (lv === 1 && cur && r._origT1 && c(r, 'plan')) cur.sub.push({ n: String(r._origT1).replace(/\*/g, ''), a: c(r, 'start'), b: c(r, 'plan') }); });
        return O;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.toolAsk9 = toolAsk9; module.exports.toolRows9 = toolRows9; return; }
    var G = 'http://127.0.0.1:5000/gw/approval/', md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); }, OLD = null;
    root._qaToolWhen9 = async function (q) {
        var od = OLD; OLD = null; var nq = root._qaNorm ? root._qaNorm(String(q)) : String(q), R = await Promise.all([fetch(G + 'doclist?box=all&duration=12&limit=1000&keyword=' + encodeURIComponent('금형')).then(function (r) { return r.json(); }).catch(function () { return null; }), root._qaAllSourcesFor('모든 프로젝트')]), sc = R[1] && root._qaScope9 ? root._qaScope9(nq.replace(/금형|툴링/g, ' '), R[1]) : null;
        if (!sc || !sc.named || !sc.F.length || sc.F.length > 5 || !root._qaOwnFile9) return od && typeof root[od.direct] === 'function' ? root[od.direct](od.q || q) : null;
        var bad = !(R[0] && R[0].docs), DC = bad ? [] : R[0].docs.filter(function (d) { return /금형/.test(d.title) && /의뢰|요청/.test(d.title) && !/출장|E\.C\.O/.test(d.formName); }), TD = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), any = 0, wait = 0, sh = function (x) { return x.slice(0, 4) === TD.slice(0, 4) ? md(x) : x.slice(0, 4) + '년 ' + md(x); };
        var FC = sc.F.map(function (s) { var m = s.meta || {}; return { file: String(s.file || '').replace(/\.json$/i, ''), s: s, codes: (JSON.stringify([m.KTKPN, m.models]) || '').match(/(?<!\d)5\d{5}(?!\d)/g) || [] }; });
        var tx = FC.map(function (f) {
            var D = DC.filter(function (d) { return root._qaOwnFile9(d.title, [f]).length; }), T = toolRows9(f.s.gd, f.s.ci), n = T.filter(function (t) { return t.b >= TD; })[0]; any += D.length; if (n && n.a > TD) wait++;
            return '**' + f.file + '**\n' + (D.length ? D.slice(0, 5).map(function (d) { return '- 의뢰서 ' + sh(String(d.draftedAt).slice(0, 10)) + ' — ' + d.title + ' (' + d.drafterName + ', ' + (/완료/.test(d.status) ? '결재 끝남' : '결재 중') + ')'; }).join('\n') : bad ? '- 결재 문서를 읽지 못해 의뢰서가 있는지 모릅니다' : '- 금형 의뢰서를 못 찾았습니다') + '\n' + (n ? '- 간트 계획 ' + n.n + ': **' + sh(n.a) + ' ~ ' + sh(n.b) + '**' + (D.length && n.a > TD ? ' (의뢰서보다 뒤 날짜입니다. 간트가 실제와 안 맞을 수 있습니다)' : n.a > TD ? ' (아직 시작 전)' : ' (지금 하는 때)') + n.sub.slice(0, 5).map(function (x) { return '\n   - ' + x.n + ' ' + sh(x.a) + ' ~ ' + sh(x.b); }).join('') : T.length ? '- 간트의 금형 계획은 모두 지났습니다 (마지막 ' + sh(T[T.length - 1].b) + ')' : '- 간트에 날짜가 적힌 금형 계획이 없습니다');
        });
        return '🔖 🔩 **' + (any ? '금형 의뢰서는 있습니다. 금형이 나온 날은 결재로 알 수 없습니다' : bad ? '결재 문서를 읽지 못해 간트 계획만 봤습니다' : wait ? '아직 금형을 시작했다는 문서가 없습니다. 아래는 간트에 적힌 계획입니다' : '금형을 시작했다는 문서를 못 찾았습니다') + '**\n\n' + tx.join('\n\n') + '\n\n간트 날짜는 표준 일정으로 잡은 계획이라 실제 발주와 다를 수 있습니다. 결재는 최근 1년, 나에게 보이는 것만 봤습니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { var r = o.apply(this, arguments); if (toolAsk9(q) && (!r || !r.then && (!r.direct || /^_qa(WhenTopic|TaskAll|Hist5W|AnyTopic|DoneYet)$/.test(r.direct)))) { OLD = r && r.direct ? r : null; return { direct: '_qaToolWhen9', q: String(q) }; } return r; }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return toolAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🗓 그날 회의를 적은 줄(2027-01-01) — 띄어쓰기 없이 붙은 글과 날짜 둘을 빗금으로 이은 글, 답장 안에 인용된 글에서도 찾는다.
   제목 줄은 뺀다(지난 회의 날짜가 제목에 남아 있다). 순수 함수, js/109 의 오늘 회의 답이 부른다 */
(function (root) {
    var meetLines9 = function (body, m, d) {
        var R = new RegExp('(?<!\\d)(?<!\\d[/.])0?' + m + '\\s*(?:/|월\\s*|\\.)\\s*0?' + d + '(?![\\d.]|\\s*일?\\s*주차|\\s*(?:대|개|EA)(?![가-힣]))', 'i'), H = {};
        return String(body || '').replace(/<[^>]{1,200}>/g, ' ').replace(/&nbsp;/g, ' ').split(/\r?\n|(?<=[다요]\.)\s*/).reduce(function (A, x) {   /* "3/2(화):가3/3(수):나" 처럼 이어 붙은 일정표는 날짜마다 자른다 — 보고와 발표도 회의로 본다 */
            var P = x.split(/(?=(?<!\d)\d{1,2}\s*[\/월]\s*\d{1,2}\s*일?\s*\([월화수목금토일]\)\s*[:：])/); if (P.length < 3) { A.push(x); return A; } P.forEach(function (y) { A.push(/보고|QBR|발표/i.test(y) && !/회의/.test(y) ? y + ' (회의)' : y); }); return A;
        }, []).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(function (x) {
            if (x.length < 8 || x.length > 400 || /^(subject|제목|sent|date|from|to|cc|보낸|받는)\s*[:：]/i.test(x) || !/회의|미팅|meeting|컨콜|conference\s*call|화상/i.test(x) || !R.test(x) || /취소|연기|cancel|postpone/i.test(x)) return false;
            var k = x.replace(/\s/g, '').slice(0, 60); if (H[k]) return false; H[k] = 1; return true;
        }).map(function (x) { return x.replace(/ \(회의\)$/, ''); });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.meetLines9 = meetLines9; return; }
    root._qaMeetLines9 = meetLines9;
})(typeof window !== 'undefined' ? window : globalThis);
/* 🗓 "이번 주 회의 뭐 있어" · "다음 주 회의"(2027-01-01) — AI 가 답해 메일로만 잡은 회의를 빠뜨렸다. 그룹웨어 일정과 메일 글을 날마다 본다. AI 0회, 읽기만 */
(function (root) {
    /** 어느 주 회의를 묻는가 → 0(이번 주) · 1(다음 주) · null */
    var meetWeekAsk9 = function (q) { var s = String(q || '').trim(), m = /^(이번\s*주|금주|다음\s*주|차주)\s*(에|의)?\s*(회의|미팅)\s*(은|는|이|가|들)?\s*(뭐|무슨|언제|있|몇|일정|알려|정리|다\s|$)/.exec(s); return !m || s.length > 26 || /준비|회의록|써\s*줘|잡아|예약|실\s/.test(s) ? null : /다음|차주/.test(m[1]) ? 1 : 0; };
    /** 매주 하던 회의 — 제목에 weekly 가 있고 본문 첫머리에 회의 날짜(M/D/YYYY)가 적힌 회의록에서. L = [{t, sj, x}] → [{sj, wd, last, n}]. 같은 요일로 세 번 이상, 마지막이 24일 안 */
    var weekly9 = function (L, now) {
        var K = {}; (L || []).forEach(function (o) { var sj = String(o.sj || '').replace(/^((re|fw|fwd|회신|전달)\s*:\s*)+/i, '').trim(), m = /\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/.exec(String(o.x || '').slice(0, 900)); if (!/weekly|주간\s*회의/i.test(sj) || !/meet|call|회의/i.test(sj) || /^cancel/i.test(sj) || !m) return; var t = new Date(+m[3], m[1] - 1, +m[2]).getTime(); if (!(o.t - t >= 0 && o.t - t < 4 * 864e5)) return; var k = sj.split(/\s+[\/|>]\s+/)[0].replace(/\s+/g, ' ').slice(0, 24).toLowerCase().trim(); K[k] = K[k] || { sj: sj, D: {} }; if (sj.length < K[k].sj.length) K[k].sj = sj; K[k].D[t] = 1; /* 회차마다 제목 뒤에 말이 붙기도 한다 */ });
        return Object.keys(K).map(function (k) { var T = Object.keys(K[k].D).map(Number).sort(function (a, b) { return b - a; }), wd = new Date(T[0]).getDay(), n = T.filter(function (t) { return new Date(t).getDay() === wd; }).length; return { sj: K[k].sj, wd: wd, last: T[0], n: n }; }).filter(function (w) { return w.n >= 3 && now - w.last < 28 * 864e5; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.meetWeekAsk9 = meetWeekAsk9; module.exports.weekly9 = weekly9; return; }
    var DAY = 864e5, p2 = function (n) { return ('0' + n).slice(-2); }, ymd = function (t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }, WD = '일월화수목금토', cut = function (x, n) { x = String(x || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };
    root._qaMeetWeek9 = async function (q) {
        var wk = meetWeekAsk9(q); if (wk == null) return null; var n = new Date(), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), mon = t0 - ((n.getDay() + 6) % 7) * DAY + wk * 7 * DAY, from = wk ? mon : t0, to = mon + 6 * DAY;
        var R = await Promise.all([(root._gwEnsureLogin ? Promise.resolve(root._gwEnsureLogin(function () {})).catch(function () { return null; }) : Promise.resolve(null)).then(function (l) { return l && l.ok === false ? null : fetch('http://127.0.0.1:5000/gw/events?from=' + ymd(from) + '&to=' + ymd(to)).then(function (r) { return r.json(); }); }).catch(function () { return null; }), root._qaWorkL9 ? root._qaWorkL9(from - 60 * DAY).catch(function () { return null; }) : null]);
        var E = R[0] && R[0].ok ? (R[0].events || []).filter(function (e) { return /회의|미팅|meeting|리뷰|review|QBR|DR\b|세미나|교육/i.test(e.title) && !/휴일/.test(e.calendar || ''); }) : null, M = R[1], out = [], cnt = 0, SQ = {}, W9 = weekly9((M || []).map(function (o) { return { t: o.t, sj: o.sj, x: String(o.rb || '') || o.x }; }), Date.now());
        for (var d = from; d <= to; d += DAY) {
            var x = new Date(d), L = []; (E || []).forEach(function (e) { var a = new Date(e.start), b = new Date(e.end || e.start); if (a.getTime() < d + DAY && (b.getTime() > d || a.getTime() >= d)) L.push('- ' + (e.allDay ? '종일' : p2(a.getHours()) + ':' + p2(a.getMinutes())) + ' **' + cut(e.title, 80) + '**' + (e.location ? ' · ' + cut(e.location, 30) : '') + ' (그룹웨어, ' + (e.creator || e.calendar || '') + ')'); });
            (M || []).forEach(function (o) { if (o.t >= d + DAY || o.t < d - 42 * DAY) return; root._qaMeetLines9(String(o.rb || '') + '\n' + String(o.x || ''), x.getMonth() + 1, x.getDate()).forEach(function (z) { var k = ymd(d) + String(o.sj).replace(/^((re|fw|fwd|회신|전달)\s*:\s*)+/i, '').replace(/[\s\d()\[\]/]/g, '').slice(0, 16).toLowerCase(); /* 답장과 전달로 같은 회의가 여러 번 */ if (SQ[k]) return; SQ[k] = 1; var a = new Date(o.t); L.push('- **' + cut(String(o.sj).replace(/^((re|fw|fwd|회신|전달)\s*:\s*)+/i, ''), 60) + '** (메일 ' + (a.getMonth() + 1) + '/' + a.getDate() + ' ' + cut(String(o.f).replace(/<[^>]*>/g, '').replace(/["']/g, ''), 20) + ')\n   - "' + cut(z, 170) + '"'); }); });
            W9.forEach(function (w) { if (w.wd !== x.getDay() || w.last >= d) return; L.push('- **' + cut(w.sj, 60) + '** (매주 하던 회의)\n   - 최근 두 달 회의록 ' + w.n + '번이 모두 ' + WD[w.wd] + '요일 날짜입니다. 마지막은 ' + (new Date(w.last).getMonth() + 1) + '/' + new Date(w.last).getDate() + ' 입니다. 이날 하는지는 글에 없습니다'); });
            if (L.length) { cnt += L.length; out.push('**' + (x.getMonth() + 1) + '/' + x.getDate() + '(' + WD[x.getDay()] + ')**' + (d === t0 ? ' 오늘' : '') + '\n' + L.join('\n')); }
        }
        var sp = (new Date(from).getMonth() + 1) + '/' + new Date(from).getDate() + '~' + (new Date(to).getMonth() + 1) + '/' + new Date(to).getDate();
        return '🔖 🗓 **' + (wk ? '다음 주' : '이번 주') + '(' + sp + ') 회의 ' + (cnt ? cnt + '건' : '는 못 찾았습니다') + '**' + (out.length ? '\n\n' + out.join('\n\n') : '') + '\n\n' + (E === null ? '**그룹웨어 일정은 읽지 못했습니다.** ' : '') + (M === null ? '**메일은 읽지 못했습니다.** ' : '') + '그룹웨어 일정과 메일 글(6주 치)을 봤습니다. ' + (cnt ? '준비할 것은 "그 회의 준비할 거 뭐야" 로 물어보세요. ' : '') + '메일로만 잡은 회의는 그대로 하는지 확인하세요. 말로만 잡은 회의와 회의실 예약만 한 것은 안 나옵니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { return meetWeekAsk9(q) != null ? { direct: '_qaMeetWeek9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return meetWeekAsk9(q) != null ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 📅 그날(0시) 바로 앞의 근무일(2027-01-01) — 월요일이면 사흘 전으로 못 박아 두면 연휴 앞날에 온 글이 빠졌다. 열흘까지만 거슬러 간다 */
(function (root) {
    var lastDuty9 = function (t, hol) { var d = new Date(t); for (var i = 0; i < 10; i++) { d.setDate(d.getDate() - 1); var w = d.getDay(), s = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); if (w && w !== 6 && !hol(s)) break; } return d.getTime(); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.lastDuty9 = lastDuty9; return; }
    root._qaLastDuty9 = function (t) { return lastDuty9(t, function (s) { return root.isHoliday ? !!root.isHoliday(s) : false; }); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🗓 회의 답 뒤의 "그 회의 준비할 거 뭐야"(2027-01-01) — 앞 답에 나온 회의 메일의 줄기에서 준비하라고 적힌 문장만 모은다. AI 가 30초 넘게 걸렸다. AI 0회, 읽기만 */
(function (root) {
    var key9 = function (x) { return String(x || '').replace(/^((re|fw|fwd|회신|전달|답장)\s*[:>]\s*)+/i, '').replace(/^\[[^\]]{1,14}\]\s*/, '').replace(/…$/, '').replace(/[\s"'*]/g, '').toLowerCase().slice(0, 24); };
    /** 회의 답에서 메일로 잡힌 회의 제목들(그룹웨어 일정 줄은 뺀다) */
    var meetNames9 = function (t) { var O = []; if (!/🗓 \*\*(이번 주|다음 주|오늘|내일|모레)\(/.test(String(t || ''))) return O; String(t).split('\n').forEach(function (l) { var m = /^- (?:#G\d+ )?\*\*(.{4,}?)\*\*/.exec(l); if (m && !/\(그룹웨어,/.test(l) && !O.some(function (x) { return key9(x) === key9(m[1]); })) O.push(m[1]); }); return O; };
    var meetPrepAsk9 = function (q) { var s = String(q || '').trim(); return s.length <= 26 && /^(그|이|그럼|이번|저)?\s*(회의|미팅)\s*(에|때|들)?\s*(뭐\s*)?(준비|필요|가져)/.test(s) && !/써\s*줘|메일|해\s*줘/.test(s); };
    /** 같은 글이 원문·인용·잘린 앞글로 되풀이된다 — 짧은 것부터 남기고, 열여섯 글자가 겹치거나 품은 것은 뺀다. 차례는 처음 나온 대로 */
    var uniqSay9 = function (A) { var q = function (x) { return x.z.replace(/[\s"'().,:]/g, ''); }, K = []; A.map(function (x, i) { x.i9 = i; return x; }).sort(function (a, b) { return q(a).length - q(b).length; }).forEach(function (x) { var c = q(x); if (K.some(function (y) { var d = q(y); if (c.indexOf(d) >= 0) return true; for (var i = 0; i + 16 <= d.length; i++) if (c.indexOf(d.slice(i, i + 16)) >= 0) return true; return false; })) return; K.push(x); }); return K.sort(function (a, b) { return a.i9 - b.i9; }); };
    /** 준비하라고 적힌 문장 */
    var prepSay9 = function (b) { var H = {}; return String(b || '').replace(/<[^>]{1,200}>/g, ' ').split(/\r?\n|(?<=[다요]\.)\s*/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(function (x) { if (x.length < 6 || x.length > 260 || /^(subject|제목|sent|from|to|cc|보낸|받는)\s*[:：]/i.test(x) || !/준비|초안|자료.{0,14}(부탁|요청|필요|작성|회신|송부|보내)|작성.{0,20}(부탁|회신|바랍)|까지.{0,24}(회신|제출|송부|부탁)/.test(x) || /첨부\s*(드|하여|파일\s*참고)|(송부|보내)\s*드(립|리)|^\d+\.\s*안건/.test(x)) return false; var k = x.replace(/\s/g, '').slice(0, 50); if (H[k]) return false; H[k] = 1; return true; }); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.meetNames9 = meetNames9; module.exports.meetPrepAsk9 = meetPrepAsk9; module.exports.prepSay9 = prepSay9; module.exports.uniqSay9 = uniqSay9; return; }
    var last = function () { var h = (root._ganttQaHistory || []).filter(function (m) { return m && m.role === 'ai' && !m.pending && m.text; }); return h.length ? h[h.length - 1].text : ''; }, N9 = null, md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); };
    root._qaMeetPrep9 = async function () {
        var N = N9 || meetNames9(last()); N9 = null; if (!N.length || !root._qaWorkL9) return null; var M = await root._qaWorkL9(Date.now() - 45 * 864e5);
        var tx = N.slice(0, 5).map(function (n) {
            var k = key9(n), T = M.filter(function (o) { return key9(o.sj).indexOf(k.slice(0, 20)) === 0; }), L = []; T.forEach(function (o) { prepSay9(String(o.x || '') + '\n' + String(o.rb || '')).forEach(function (z) { L.push({ z: z, s: '- "' + z.slice(0, 200) + '" (' + md(o.t) + ' ' + String(o.f).replace(/<[^>]*>/g, '').replace(/["']/g, '').trim().slice(0, 20) + ' 글)' }); }); }); L = uniqSay9(L).map(function (x) { return x.s; });
            return '**' + n + '**\n' + (L.length ? L.slice(0, 6).join('\n') + (L.length > 6 ? '\n- 외 ' + (L.length - 6) + '문장' : '') : '- 준비하라고 적힌 문장을 못 찾았습니다' + (T.length ? '' : ' (메일 줄기도 못 찾았습니다)')) + (/QBR/i.test(n) ? '\n- 내가 채울 항목은 "QBR 자료 준비해줘" 로 물어보세요' : '');
        });
        return '🔖 🗓 **회의마다 메일에 적힌 준비할 것**\n\n' + tx.join('\n\n') + '\n\n문장을 그대로 옮긴 것이라 다른 분께 부탁한 것도 있습니다. 그룹웨어 일정에만 있는 회의는 준비할 것이 적혀 있지 않아 뺐습니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var on = function (q) { var n = meetPrepAsk9(q) ? meetNames9(last()) : []; return n.length ? n : null; };
    var w = function (q) { var n = on(q); if (n) { N9 = n; return { direct: '_qaMeetPrep9', q: String(q) }; } return o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return on(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🤝 내 약속이 설계변경으로 끝났는지(2027-01-01) — 같은 제목의 뒤 글만 봐서, 설계변경 결재로 끝낸 약속을 "소식 없음" 이라 했다. 그 제품의 뒤 문서를 "끝냈을 수 있다" 로만 붙인다 */
(function (root) {
    /** o = {t, sj, v, cs}, D = [{title, at, ok}] → 붙일 글 | '' */
    var vowEco9 = function (o, D) {
        var x = (o.v || []).join(' ') + ' ' + (/ECO|설계\s*변경/i.test(o.sj) ? o.sj : ''); if (!/ECO|설계\s*변경|라벨.{0,14}변경|BOM/i.test(x) || !(o.cs || []).length) return '';
        var P = [[/컨버터|\bCONV\b|\bCNV\b/i, /CNV|CONV|컨버터/i], [/303\d{3}|PBA/, /PBA/i]].filter(function (p) { return p[0].test(x); })[0], L = D.filter(function (d) { return d.at >= o.t - 432e5 && d.at < o.t + 45 * 864e5 && o.cs.some(function (c) { return d.title.indexOf(c) >= 0; }) && (!P || P[1].test(d.title)); }).sort(function (a, b) { return a.at - b.at; });
        if (!L.length) return ''; var d = L[0], a = new Date(d.at); return '그 뒤 이 제품의 설계변경 ' + ((/ECO\d{4}[A-Z]{2}\d{2}/.exec(d.title) || [])[0] || '') + ' 이 ' + (a.getMonth() + 1) + '/' + a.getDate() + ' 에 올라갔습니다' + (d.ok ? '(결재 끝남)' : '(결재 중)') + ' — 이미 끝냈을 수 있습니다';
    };
    /** "내가 언제까지 준다고 한 거 있어" */
    var vowWhenAsk9 = function (q) { var s = String(q || '').trim(); return s.length <= 32 && /^(내가|제가)\s.{0,8}언제까지\s*.{0,6}(준다고|주기로|주겠다|보낸다고|보내기로|한다고|하기로)\s*(한|했)/.test(s) && !/메일|써\s*줘/.test(s); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.vowEco9 = vowEco9; module.exports.vowWhenAsk9 = vowWhenAsk9; return; }
    root._qaVowEco9 = async function (A) { var N = A.filter(function (o) { return vowEco9(o, [{ title: 'PBA CNV ' + (o.cs || []).join(' '), at: o.t, ok: 1 }]); }); if (!N.length) return; var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&duration=3&limit=1000&keyword=ECO')).json(), D = ((j && j.docs) || []).filter(function (d) { return /ECO\d{4}/.test(d.title); }).map(function (d) { return { title: String(d.title), at: Date.parse(d.draftedAt) || 0, ok: /완료/.test(d.status) }; }); N.forEach(function (o) { o.ec9 = vowEco9(o, D); }); };
    root._qaVowWhen9 = function () { return root._qaMyVow9({ dated: 1 }); };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { return vowWhenAsk9(q) && root._qaMyVow9 ? { direct: '_qaVowWhen9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return vowWhenAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 💱 "고객한테 낸 견적 중에 답 없는 거" · "○○ 견적 어디까지 갔어"(2027-01-01) — 낱말이 든 글이나 열린 프로젝트로 답해, 이미 낸 견적을 "아직 안 냈다" 고 했다.
   우리가 바깥으로 보낸 글에서 견적을 건넨 문장이 있을 때만 "냈다" 로 본다. 금액은 옮기지 않는다(다른 제품 값과 원가가 섞였다). AI 0회, 읽기만 */
(function (root) {
    /** 견적을 건넨 문장 — 앞으로 내겠다는 말은 아니다 */
    var quoteGive9 = function (t) {
        return String(t || '').replace(/[ \t]+/g, ' ').split(/\n+|(?<=[.!?])\s+/).map(function (x) { return x.trim(); }).filter(function (x) { return /(enclosed|attached|please\s+(refer\s+to|find|see)|like\s+to\s+submit|we\s+submit|here\s+is)[^.]{0,90}(quot|pric(e|ing)|budgetary)|(quot\w*|pricing)[^.]{0,40}(is\s+|are\s+)?(attached|enclosed|as\s+below)|견적(서|을)?\S{0,3}\s*(첨부|송부|제출)\s*(드립|합)/i.test(x) && !/will\s+submit|can\s+submit|could\s+submit|hours\s+to|delay|asap|by\s+the\s+due|please\s+(send|give|provide|submit)|부탁|예정/i.test(x); })[0] || '';
    };
    /** 줄기 이름 — "> Kortek2(…)" 나 날짜 토막을 떼고 가장 긴 토막 */
    var quoteBase9 = function (sj) { var A = String(sj || '').replace(/^((re|fw|fwd|회신|전달|답장)\s*:\s*)+/i, '').replace(/^\[[^\]]{1,20}\]\s*/, '').split(/\s*>\s*/).map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^kortek\s*\d/i.test(x) && !/^[a-z]{3,9}\.?\s*\d{1,2}$/i.test(x); }); return A.sort(function (a, b) { return b.length - a.length; })[0] || String(sj || ''); };
    var quoteOutAsk9 = function (q) {
        var s = String(q || '').trim(); if (s.length > 40 || !/견적|단가|quot/i.test(s) || /업체|공급|협력|부품사|메일|써\s*줘|초안|\d{6}|왔|받은|받았|온\s*거|뽑아|만들|준비|왜/.test(s.replace(/답\S*\s*(안\s*)?(온|왔)|안\s*온/g, ''))) return false;
        return /(고객|바이어)\S{0,3}\s*(한테|에게|께)?\s*(이미\s*)?(낸|보낸|제출한|준)/.test(s) || /(견적|단가).{0,14}(답|회신)\S*\s*(이|을|은)?\s*(아직\s*)?(없|안|못)/.test(s) || /(견적|단가)\S{0,2}\s*(얼마로\s*|언제\s*|이미\s*|다\s*)?(냈|보냈|제출했|나갔)/.test(s) || /견적\S?\s*(지금\s*)?어디까지/.test(s);
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.quoteGive9 = quoteGive9; module.exports.quoteBase9 = quoteBase9; module.exports.quoteOutAsk9 = quoteOutAsk9; return; }
    root._qaQuoteGive9 = quoteGive9; root._qaQuoteBase9 = quoteBase9; var md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); };
    root._qaQuoteOut9 = async function (q) {
        var L = root._qaQuoteL9 ? await root._qaQuoteL9(60) : null; if (!L) return '🔖 💱 **메일을 읽지 못해 답할 수 없습니다.** 잠시 뒤 다시 물어 주세요.';
        var nq = root._qaNorm ? root._qaNorm(String(q)) : String(q), W = (nq.match(/[A-Za-z]{4,}/g) || []).map(function (w) { return w.toLowerCase(); }).filter(function (w) { return !/^(quote|quotation|kortek)$/.test(w); }), named = W.length > 0, hit = function (x, w) { return (x.base + ' ' + x.dom + ' ' + x.g).toLowerCase().indexOf(w) >= 0; }, H = named ? L.filter(function (x) { return W.every(function (w) { return hit(x, w); }); }) : L, wait = /(답|회신)\S*\s*(이|을|은)?\s*(아직\s*)?(없|안|못)/.test(q), sib = [];
        if (named && !H.length) { try { var sc = root._qaScope9(nq, await root._qaAllSourcesFor('모든 프로젝트')), cu = {}; sc.F.forEach(function (s) { (String((s.meta || {}).고객사 || s.file).match(/[A-Za-z]{3,}/g) || []).slice(0, 1).forEach(function (w) { cu[w.toLowerCase()] = 1; }); }); sib = L.filter(function (x) { return Object.keys(cu).some(function (w) { return x.dom.indexOf(w) >= 0; }); }); } catch (e) { sib = []; } }
        var ln = function (x) { return '- **' + md(x.t) + ' ' + x.w + ' → ' + x.c + ' (' + x.dom + ')** ' + x.base.slice(0, 80) + (x.n > 1 ? ' · 모두 ' + x.n + '번 보냄' : '') + '\n   - "' + x.g.slice(0, 150) + '"\n   - ' + (x.rp ? (x.rp.ask ? '**고객이 되물었습니다** ' : '그 뒤 고객 글 ') + md(x.rp.t) + ': "' + x.rp.s + '"' + (x.rp.ask && !x.rp.back ? '\n   - 이 물음에 우리가 답한 글은 못 찾았습니다' : '') : '**고객 답을 못 찾았습니다**'); }, no = H.filter(function (x) { return !x.rp; });
        var tail = '\n\n최근 60일 메일에서 우리가 바깥으로 보낸 견적 글만 봤습니다. 영업에서 나에게 참조를 안 넣고 보낸 견적은 앱이 모릅니다. 금액은 첨부와 원문에서 확인하세요.';
        if (named && !H.length) return '🔖 💱 **' + W.join(' ').toUpperCase() + ' — 고객에게 견적을 보냈다는 글을 못 찾았습니다**' + (sib.length ? '\n\n**같은 고객에게 낸 다른 견적**\n' + sib.slice(0, 4).map(ln).join('\n') : '') + tail;
        if (!L.length) return '🔖 💱 **고객에게 견적을 보냈다는 글을 못 찾았습니다**' + tail;
        return '🔖 💱 **' + (wait ? '낸 견적 ' + H.length + '건 가운데 고객 답을 못 찾은 것은 ' + no.length + '건입니다' : (named ? W.join(' ').toUpperCase() + ' — ' : '') + '고객에게 낸 견적은 ' + H.length + '건입니다' + (no.length ? '. 답을 못 찾은 것 ' + no.length + '건' : '')) + '**\n\n' + (wait ? no.map(ln).join('\n') + (H.length > no.length ? '\n\n**답이 온 것**\n' + H.filter(function (x) { return x.rp; }).slice(0, 5).map(ln).join('\n') : '') : H.slice(0, 8).map(ln).join('\n')) + tail;
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { return quoteOutAsk9(q) ? { direct: '_qaQuoteOut9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return quoteOutAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 👤 사람 이름으로 물을 때(2027-01-01) — 받는 사람 칸만 봐서 다른 분을 부른 글을 나에게 한 부탁으로 세고, JIRA 에서 한 일은 "쓴 글 0가지" 라고 했다. 고객 물음에는 다른 제목으로 낸 견적이 안 보였다 */
(function (root) {
    /** 글 첫머리에서 부른 이름(내가 아니고, 내 이름이 앞부분에 없을 때만) | '' */
    var callTo9 = function (x, my) { var t = String(x || '').replace(/\s+/g, ' ').trim(), m = /^(?:안녕하\S*\s*[.,!]?\s*|수신\s*:\s*)?([가-힣]{2,4}?)\s*(책임매니저|책임|선임|매니저|팀장|수석|그룹장|부장|차장|과장)\s*님/.exec(t); return m && my && m[1] !== my && t.slice(0, 400).indexOf(my) < 0 && t.slice(0, 400).indexOf(my.slice(1) + ' ') < 0 ? m[1] : ''; };
    /** JIRA 알림에서 그분이 한 일 — [{key, title, t, did}] 이슈마다 하나, 새것부터 */
    var jiraBy9 = function (L, name) {
        var K = {}; (L || []).slice().sort(function (a, b) { return a.t - b.t; }).forEach(function (r) {
            var tx = String((r.mr && r.mr.body2000) || r.b || '').replace(/\s+/g, ' ').trim(), k = (/\(([A-Z][A-Z0-9]{2,9}-\d+)\)/.exec(r.sj) || [])[1]; if (!k || !/JIRA/i.test(r.sj) || tx.indexOf(name) !== 0) return; var h = tx.slice(0, 90), v = /만들었/.test(h) ? '만듦' : /닫았/.test(h) ? '닫음' : /다시\s*열/.test(h) ? '다시 엶' : /댓글/.test(h) ? '댓글' : /해결/.test(h) ? '해결로 바꿈' : '고침', o = K[k] = K[k] || { key: k, title: r.sj.replace(/^.*?\)\s*/, ''), D: [] };
            o.t = r.t; if (o.D[o.D.length - 1] !== v) o.D.push(v);
        });
        return Object.keys(K).map(function (k) { var o = K[k], D = o.D.filter(function (v) { return v !== '고침'; }); o.did = (D.length ? D : o.D).slice(-2).join(' → '); return o; }).sort(function (a, b) { return b.t - a.t; });
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.callTo9 = callTo9; module.exports.jiraBy9 = jiraBy9; return; }
    root._qaCallTo9 = callTo9; root._qaJiraBy9 = jiraBy9;
    var as = root._qaAsked; if (typeof as === 'function') root._qaAsked = async function (q) {
        var r = await as.apply(this, arguments); if (typeof r !== 'string' || !root._qaQuoteL9 || !/quot|견적/i.test(r.slice(0, 1500))) return r;
        try { var L = (await root._qaQuoteL9(60) || []).filter(function (x) { return r.indexOf('(' + x.dom + ')') >= 0; }).slice(0, 3), md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); }, i = r.indexOf('\n\n'); if (!L.length || i < 0) return r; return r.slice(0, i) + '\n\n💱 **이 고객에게 낸 견적**: ' + L.map(function (x) { return md(x.t) + ' ' + x.base.slice(0, 60); }).join(' · ') + r.slice(i); } catch (e) { return r; }
    };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🧷 "○○ 라벨 뭐가 바뀌었어" · "○○ 브라켓 어떻게 되고 있어"(2027-01-01 원문 대조) — 메일만 보고 "확정 기록이 없다" 고 했는데 설계변경은 이미 끝나 있었다.
   부품을 짚어 바뀐 것을 물으면 설계변경 문서의 표와 '변경 사유' 칸을 먼저 옮기고, 메일·JIRA 이야기는 그 아래 붙인다. AI 0회 */
(function (root) {
    /** 문서 설명에 "BRKT(품번)" 처럼 부품 말 바로 뒤에 그 번호가 적혔나 — 표의 부품 이름이 다른 말일 때 */
    var partNamed9 = function (tx, code, k) { return !!tx && !!k && new RegExp('(?:' + k[1].source + '|' + k[2].source.replace(/\^/g, '') + ')[^()\\d]{0,10}\\(\\s*' + code + '(?!\\d)', 'i').test(tx); };
    /** '변경 사유 서술' 칸의 한국어 글 | '' */
    var whyOf9 = function (tx) {
        var m = /변경\s*사유\s*서술([\s\S]{10,2500}?)변경\s*사유\s*1/.exec(String(tx || '').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&')); if (!m) return '';
        var z = m[1].replace(/\S*&[A-Za-z]+;\S*/g, '|').replace(/\S*[À-ÖØ-öø-ỹĐđ]\S*/g, '|').replace(/\s+/g, ' ');
        return (z.match(/(?:\d\)\s*)?[가-힣A-Z][가-힣A-Za-z0-9 .,()~%:\-]*[가-힣]\.?/g) || []).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 7; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(' ').slice(0, 170);
    };
    var partChgAsk9 = function (q) {
        var t = String(q || '').trim(); if (t.length > 40 || /설계\s*변경|\bECO\b|메일|써\s*줘|초안|고객|단가|가격|재고|발주|입고|언제|#G|\d{6}|부품표|BOM/i.test(t) || !/바뀌|바뀐|바꼈|바꾼|바꿨|바꾸(는|나|려|기로)|변경|달라진|어떻게\s*(되고|돼\s*가|진행)/.test(t)) return null;
        return (root.QA_PART_HEAD9 || []).filter(function (x) { return x[1].test(t); })[0] || null;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.partNamed9 = partNamed9; module.exports.whyOf9 = whyOf9; module.exports.partChgAsk9 = partChgAsk9; return; }
    root._qaPartNamed9 = partNamed9; var PRE = null, md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); };
    /** 그 부품의 설계변경을 한 줄씩(없으면 '') — js/146 의 부품 답이 불러 쓴다. "- 📋 설계변경 ECO…: 990001 추가 — 결재 중(12/18 올림, 지금 ○○ 님 차례). 문서의 까닭 "…"" */
    root._qaPartEcoLine9 = async function (q) {
        var k = (root.QA_PART_HEAD9 || []).filter(function (x) { return x[1].test(String(q || '')); })[0], F = { k: k, H: [] }, D = [], M = {}; if (!k) return ''; try { await root._qaBomChgOne9(String(q), F); } catch (e) { return ''; }
        F.H.sort(function (a, b) { return b.d.t - a.d.t; }).forEach(function (o) { var x = o.x, c = x.from && x.to ? x.from.code + ' → ' + x.to.code : x.to ? x.to.code + ' 추가' : x.from ? x.from.code + ' 빠짐' : x.same.code + ' ' + (x.same.kind === 'qty' ? '수량 바뀜' : '내역 바뀜'); if (D.indexOf(o.d) < 0) { D.push(o.d); M[o.d.id] = { nm: o.nm, L: [] }; } if (M[o.d.id].L.indexOf(c) < 0) M[o.d.id].L.push(c); });
        return D.slice(0, 3).map(function (d) { var f = !d.wait && root._qaOkDate9 ? root._qaOkDate9(d.b && d.b.html) : 0, y = whyOf9(d.b && d.b.txt); return '- 📋 설계변경 ' + M[d.id].nm + ': ' + M[d.id].L.slice(0, 4).join(', ') + ' — ' + (d.wait ? '결재 중(' + md(d.t) + ' 올림' + (d.turn ? ', 지금 ' + d.turn + ' 님 차례' : '') + ')' : '결재 끝남(' + (f ? md(f) : md(d.t) + ' 올림') + ')') + (y ? '. 문서의 까닭 "' + y.slice(0, 110) + '"' : ''); }).join('\n');
    };
    root._qaPartChg9 = async function (q) {
        var k = partChgAsk9(q), pre = PRE && PRE.at > Date.now() - 6e4 ? PRE : null, F = { k: k, H: [] }, R = await Promise.all([k ? Promise.resolve(root._qaBomChgOne9(q, F)).catch(function () { return null; }) : null, pre && pre.f && typeof root[pre.f] === 'function' ? Promise.resolve(root[pre.f](pre.q)).catch(function () { return null; }) : null]), t = R[0], old = typeof R[1] === 'string' ? R[1] : '';
        if (!t || !F.H.length) return old || null; if (/찾지 못했습니다|못 찾았습니다|번호로 답해 주세요/.test(old.slice(0, 500))) old = ''; /* 고르라는 목록은 이 답 밑에 붙이지 않는다 */ var H = F.H.slice().sort(function (a, b) { return b.d.t - a.d.t; }), W = H.filter(function (o) { return o.d.wait; }), o = W[0] || H[0], D = [], fin = !o.d.wait && root._qaOkDate9 ? root._qaOkDate9(o.d.b && o.d.b.html) : 0; H.forEach(function (x) { if (D.indexOf(x.d) < 0) D.push(x.d); });
        var why = D.slice(0, 4).map(function (d) { var y = whyOf9(d.b && d.b.txt); return y ? '- ' + ((/ECO\d{4}[A-Z]{0,3}\d{2}/i.exec(d.title) || [''])[0]) + ': "' + y + '"' : ''; }).filter(Boolean);
        return '🔖 ' + (W.length ? '⏳ **' + k[0] + ' 변경은 아직 결재 중입니다** — ' + o.nm + ' (' + md(o.d.t) + ' 올림' + (o.d.turn ? ', 지금 ' + o.d.turn + ' 님 차례' : '') + ')' : '✅ **' + k[0] + ' 변경은 설계변경 결재가 끝났습니다** — 가장 새 것 ' + o.nm + ' (' + md(o.d.t) + ' 올림' + (fin ? ', ' + md(fin) + ' 끝남' : '') + ')') + (why.length ? '\n\n**문서에 적힌 까닭** (그 문서 전체의 까닭이라 다른 부품 것도 섞여 있을 수 있습니다)\n' + why.join('\n') : '\n\n문서에서 까닭을 읽지 못했습니다.') + '\n\n' + String(t).replace(/^🔖 🧱 /, '') + (old ? '\n\n---\n**메일과 JIRA 에서 찾은 이야기**\n' + old.replace(/^🔖\s*/, '') : '');
    };
    var o0 = root._qaFollowupResolve; if (typeof o0 !== 'function') return; var prod = function (q) { try { return root._qaScope9 ? (root._qaNorm ? root._qaNorm(String(q)) : String(q)) : ''; } catch (e) { return String(q); } };
    var w = function (q) { var r = o0.apply(this, arguments); if (!partChgAsk9(q) || r && (r.then || r.agent || /^_qa(PartEco9|BomChg9|PartChg9)$/.test(r.direct || '')) || !/[A-Za-z]{3,}|\d{6}/.test(prod(q))) return r; PRE = { f: r && r.direct || '', q: r && r.q || String(q), at: Date.now() }; return { direct: '_qaPartChg9', q: String(q) }; };
    Object.keys(o0).forEach(function (k) { w[k] = o0[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return partChgAsk9(q) && /[A-Za-z]{3,}/.test(prod(q)) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* ☎ "생산 현장에 누구한테 연락하면 돼"(2027-01-01 원문 대조) — AI 가 35초 걸려 부품과 도면 이야기를 늘어놓고, 그 생산을 보러 가 계신 분을 빠뜨렸다.
   출장 신청서의 날짜별 일정에서 오늘 가 계신 분을 첫 줄로, 현지에서 최근에 글을 쓴 분을 그 아래. AI 0회 */
(function (root) {
    /** 출장 신청서 글 → {who:[이름], a, b, today:[오늘 일정 줄]} | null. 변경 신청의 기간 칸은 늘어난 날만이라, 일정 줄의 날짜까지 합쳐 본다 */
    var tripDay9 = function (tx, now) {
        tx = String(tx || ''); var d0 = new Date(now), t0 = +new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()), who = [], a = 0, b = 0, today = [], see = function (x, y) { if (!a || x < a) a = x; if (y > b) b = y; }, m;
        var re = /\n([가-힣]{2,4})\n[^\n]{1,12}\n(20\d\d)-(\d\d)-(\d\d)[^\n~]*~\s*(20\d\d)-(\d\d)-(\d\d)/g; while ((m = re.exec(tx))) { if (who.indexOf(m[1]) < 0) who.push(m[1]); see(+new Date(+m[2], m[3] - 1, +m[4]), +new Date(+m[5], m[6] - 1, +m[7])); }
        if (!who.length) return null; var Y = new Date(b).getFullYear(), day = function (mo, dd) { var t = +new Date(Y, mo - 1, dd); return t - b > 180 * 864e5 ? +new Date(Y - 1, mo - 1, dd) : b - t > 300 * 864e5 ? +new Date(Y + 1, mo - 1, dd) : t; };
        tx.split('\n').forEach(function (l) { var k = /^[-·*]\s*(\d{1,2})\/(\d{1,2})(?:\s*~\s*(\d{1,2})\/(\d{1,2}))?\s*[:：]\s*(.+)$/.exec(l.trim()); if (!k) return; var x = day(+k[1], +k[2]), y = k[3] ? day(+k[3], +k[4]) : x; see(x, y); if (x <= t0 && y >= t0) today.push(k[1] + '/' + k[2] + (k[3] ? '~' + k[3] + '/' + k[4] : '') + ' ' + k[5].trim()); });
        return { who: who, a: a, b: b, today: today };
    };
    var siteWhoAsk9 = function (q) { var s = String(q || '').trim(); return s.length <= 36 && /현장|비나|VINA|공장/i.test(s) && /누구|누가|연락할\s*(사람|분)/.test(s) && /연락|전화|담당자/.test(s) && !/메일|써\s*줘|초안|고객|#G|결재|\d{6}/.test(s); };
    if (typeof module !== 'undefined' && module.exports) { module.exports.tripDay9 = tripDay9; module.exports.siteWhoAsk9 = siteWhoAsk9; return; }
    var md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); }, G = 'http://127.0.0.1:5000/gw/approval/';
    root._qaSiteWho9 = async function () {
        var now = Date.now(), d0 = new Date(now), t0 = +new Date(d0.getFullYear(), d0.getMonth(), d0.getDate()), j = null; try { j = await (await fetch(G + 'doclist?box=all&duration=3&limit=300&keyword=' + encodeURIComponent('출장'))).json(); } catch (e) { j = null; }
        if (!j || !j.docs) return '🔖 ☎ **출장 신청서를 읽지 못해 지금 현장에 계신 분을 말할 수 없습니다.** 잠시 뒤 다시 물어 주세요.';
        var D = j.docs.filter(function (x) { return /출장\s*(변경\s*)?신청/.test(x.title) && /VINA|비나|베트남/i.test(x.title) && !/반려|회수|임시/.test(x.status || '') && now - Date.parse(x.draftedAt) < 60 * 864e5; }).sort(function (a, b) { return Date.parse(b.draftedAt) - Date.parse(a.draftedAt); }).slice(0, 6), un = 0;
        var L = (await Promise.all(D.map(async function (x) { try { var h = (await (await fetch(G + 'body-html?docId=' + x.id)).json()).html, o = tripDay9(root._qaTripText9(h), now); if (o) { o.wait = !/완료/.test(x.status); o.title = String(x.title).replace(/^\[?해외\s*출장\s*신청서\]?\s*[-:]?\s*/, '').replace(/\s+/g, ' ').slice(0, 90); } else un++; return o; } catch (e) { un++; return null; } }))).filter(Boolean).filter(function (o, i, A) { return !A.slice(0, i).some(function (n) { return n.a <= o.b && n.b >= o.a && o.who.every(function (w) { return n.who.indexOf(w) >= 0; }); }); }); /* 새 신청서가 앞 — 같은 분들의 겹치는 옛 신청서는 뺀다 */
        var ON = L.filter(function (o) { return o.a <= t0 && o.b >= t0; }), NX = L.filter(function (o) { return o.a > t0; }).sort(function (a, b) { return a.a - b.a; }), nm = function (A) { return A.reduce(function (z, o) { o.who.forEach(function (w) { if (z.indexOf(w) < 0) z.push(w); }); return z; }, []); }, ln = function (o) { return '- **' + o.who.join(', ') + ' 님** ' + md(o.a) + '~' + md(o.b) + (o.wait ? ' (신청서 결재 중)' : '') + ' — ' + o.title + (o.today.length ? '\n' + o.today.map(function (x) { return '   - 오늘 일정: ' + x; }).join('\n') : ''); }, LC = [];
        try { var S = {}; (await root._qaWorkL9(t0 - 14 * 864e5)).forEach(function (o) { if (!(root.QA_VINA_DOM || /@kortek\.vn/i).test(o.f)) return; var n = String(o.f).replace(/<.*$/, '').replace(/["']/g, '').trim() || o.f; if (!S[n]) { S[n] = 1; LC.push('- ' + n + ' — ' + md(o.t) + ' "' + String(o.sj).replace(/^((re?|e|fwd?)\s*:\s*)+/i, '').slice(0, 60) + '"'); } }); } catch (e) { /* 현지 분 없이 */ }
        return '🔖 ☎ ' + (ON.length ? '**오늘(' + md(t0) + ') 비나에 가 계신 분은 ' + nm(ON).join(', ') + ' 님입니다**\n\n' + ON.map(ln).join('\n') : '**오늘(' + md(t0) + ') 비나에 가 계신 분은 출장 신청서에서 못 찾았습니다**') + (NX.length ? '\n\n**곧 가시는 분**\n' + NX.slice(0, 3).map(ln).join('\n') : '') + (LC.length ? '\n\n**현지에서 최근 2주에 글을 보낸 분**\n' + LC.slice(0, 4).join('\n') : '') + '\n\n나에게 보이는 출장 신청서로만 봤습니다.' + (un ? ' ' + un + '건은 날짜를 읽지 못했습니다.' : '') + ' 출발이 미뤄졌는지는 신청서에 없을 수 있습니다. 전화번호는 주소록에 있습니다.';
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { return siteWhoAsk9(q) ? { direct: '_qaSiteWho9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return siteWhoAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🔬 "불량 분석 결과 왔어"(2027-01-01 원문 대조) — 결과가 본문에 적혀 와 있는데 "도착했다는 글이 없다" 고 했다. 물건이 아니라 글로 오는 것이다.
   결과를 건넨 글과 주겠다고만 한 글을 갈라, 줄기마다 가장 새 것으로 답한다. AI 0회 */
(function (root) {
    var anaAsk9 = function (q) { var s = String(q || '').trim(); return s.length <= 42 && /(분석|레포트|리포트|보고서|8D)/i.test(s) && /(불량|분석|8D)/i.test(s) && /(왔|나왔|받았|도착|나온|들어왔|온\s*(거|것))/.test(s) && !/신뢰성|시험|성적서|메일|써\s*줘|초안|언제|보냈|고객(한테|에게)|#G|원가|재고|단가/.test(s); };
    /** 글 한 통 → {k:'give'|'wait', s:문장} | null. 달라고 하거나 시킨 글은 세지 않는다 */
    var anaSay9 = function (x) {
        var L = String(x || '').replace(/\r/g, '').split(/\n+|(?<=[.!?])\s+/).map(function (z) { return z.replace(/\s+/g, ' ').trim(); }).filter(Boolean), W = /불량\s*분석|분석\s*결과|결과\s*분석|(분석|불량)\S*\s*(레포트|리포트|보고서|report)|\b8D\b|레포트|failure\s*analysis/i, wait = null, i, z;
        for (i = 0; i < L.length; i++) { z = L[i]; if (!W.test(z) || /변경\s*(레포트|리포트|보고서|report)/i.test(z) || /부탁|요청|바랍|주세요|주십|있나요|언제|\?|진행\s*중|제출을|작성\s*및|을\s*위해|결과를?\s*(보면|보니|봤)|이해됩니다/.test(z)) continue; /* 결과를 읽고 의견을 낸 글은 건넨 글이 아니다 */ if (/예정|까지|차주|다음\s*주|곧|받는\s*대로|계획/.test(z) && !/첨부|공유\s*드|송부\s*드/.test(z)) { wait = wait || { k: 'wait', s: z }; continue; } if (/첨부|공유\s*드|송부\s*드|기재|분석\s*결과\s*[\],:：]|확인되|판명|attached/i.test(z)) return { k: 'give', s: (z.length < 26 && L[i + 1] ? z + ' ' + L[i + 1] : z).slice(0, 230) }; }
        return wait;
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.anaAsk9 = anaAsk9; module.exports.anaSay9 = anaSay9; return; }
    var md = function (t) { var d = new Date(t); return d.getMonth() + 1 + '/' + d.getDate(); }, nm = function (f) { return String(f).replace(/<.*$/, '').replace(/["']/g, '').replace(/\(.*$/, '').trim() || String(f); };
    root._qaAnaCame9 = async function (q) {
        var L = root._qaWorkL9 ? await root._qaWorkL9(Date.now() - 60 * 864e5) : null; if (!L) return null; var me = String(root._nasAccount || root._appUserKey || '').split('@')[0].toLowerCase(), nq = root._qaNorm ? root._qaNorm(String(q)) : String(q), W = (nq.match(/[A-Za-z]{4,}/g) || []).map(function (w) { return w.toLowerCase(); }), T = {};
        L.forEach(function (o) {
            var fm = String(o.f).toLowerCase(); if (me && fm.indexOf(me + '@') >= 0 || /JIRA/i.test(o.sj)) return; var tx = (o.sj + ' ' + o.x).toLowerCase(); if (!W.every(function (w) { return tx.indexOf(w) >= 0; })) return; var r = anaSay9(o.x); if (!r) return;
            var k = String(o.sj).replace(/^((re?|fwd?|회신|전달|답장)\s*:\s*|\[[^\]]{1,14}\]\s*)+/i, '').split(/\s*>\s*Kortek/i)[0].replace(/[\s>]+/g, '').slice(0, 60).toLowerCase(), g = T[k] = T[k] || { L: [], mine: false }; g.L.push({ t: o.t, f: nm(o.f) + (/^[\w .\-]+$/.test(nm(o.f)) && /@/.test(o.f) && !/@([\w-]+\.)*kortek\./i.test(o.f) ? '(' + (/@([\w.-]+)/.exec(o.f) || ['', ''])[1] + ')' : ''), sj: o.sj, r: r }); if (me && String(o.to || '').toLowerCase().indexOf(me + '@') >= 0) g.mine = true;
        });
        var A = Object.keys(T).map(function (k) { var g = T[k]; g.L.sort(function (a, b) { return b.t - a.t; }); g.o = g.L.filter(function (x) { return x.r.k === 'give'; })[0] || g.L[0]; g.w = g.L[0].r.k === 'wait' && g.o !== g.L[0] ? g.L[0] : null; return g; }), M = A.filter(function (g) { return g.mine; }), S = (M.length ? M : A).sort(function (a, b) { return b.o.t - a.o.t; }), G = S.filter(function (g) { return g.o.r.k === 'give'; }), P = S.filter(function (g) { return g.o.r.k === 'wait'; }), sub = function (o) { return String(o.sj).replace(/^((re?|fwd?)\s*:\s*)+/i, '').slice(0, 80); };
        if (!S.length) return '🔖 🔬 **' + (W.length ? W.join(' ').toUpperCase() + ' ' : '') + '분석 결과를 보낸 글은 최근 60일 메일에서 못 찾았습니다**\n\n카톡이나 전화로 받은 것, 첨부 파일 안의 내용은 앱이 모릅니다.';
        var ln = function (g) { return '- **' + md(g.o.t) + ' ' + g.o.f + ' 님** — ' + sub(g.o) + '\n   - "' + g.o.r.s + '"' + (g.w ? '\n   - 그 뒤 ' + md(g.w.t) + ' 더 준다고 함: "' + g.w.r.s.slice(0, 120) + '"' : ''); };
        return '🔖 🔬 **' + (G.length ? '분석 결과가 온 것은 ' + G.length + '건입니다. 가장 새 것은 ' + md(G[0].o.t) + ' ' + G[0].o.f + ' 님입니다' : '아직입니다. 주겠다는 글만 있습니다') + '**' + (G.length ? '\n\n**온 것**\n' + G.slice(0, 5).map(ln).join('\n') : '') + (P.length ? '\n\n**주겠다고만 한 것**\n' + P.slice(0, 4).map(ln).join('\n') : '') + '\n\n' + (M.length ? '최근 60일에 나에게 온 글만 봤습니다.' : '나에게 온 것이 없어, 참조로 받았거나 프로젝트에 있는 글에서 찾았습니다.') + ' 자세한 내용은 원문과 첨부에서 확인하세요.';
    };
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { return anaAsk9(q) ? { direct: '_qaAnaCame9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return anaAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* ✅ "N월에 끝난 설계변경"(2027-01-01 원문 대조) — AI 가 결재함을 안 보고 메일로 세어 거의 다 빠뜨렸다. 묻는 말과 기간만 여기서 가른다 */
(function (root) {
    var ecoEndAsk9 = function (q) { var s = String(q || '').trim(); return s.length <= 42 && /설계\s*변경|\bECO\b|E\.C\.O/i.test(s) && /(끝난|끝났|완료\s*(된|됐)|결재\s*(난|된|됐)|승인\s*(난|된|됐))/.test(s) && /(뭐|있|알려|보여|몇|목록|정리)/.test(s) && !/안\s*(끝난|된|됐|난)|아직|ECO\d|#G|메일|써\s*줘|초안|언제|어떻게|왜|적용|누가|올린\s*(거|것)|고객|BOM|부품표/i.test(s); };
    /** 묻는 말의 기간 → {a, b(그 앞까지), n 이름}. 앞으로 올 달은 지난해로, 기간이 없으면 최근 30일 */
    var ecoEndSpan9 = function (q, now) {
        var d = new Date(now), y = d.getFullYear(), m = d.getMonth(), M = /(\d{1,2})\s*월/.exec(q), day = +new Date(y, m, d.getDate()), mo = function (a, b, n) { return { a: +new Date(y, a, 1), b: +new Date(y, b, 1), n: n }; }, wk = day - ((d.getDay() + 6) % 7) * 864e5;
        if (M && +M[1] >= 1 && +M[1] <= 12) { var k = M[1] - 1 - (M[1] - 1 > m || /작년|지난해/.test(q) ? 12 : 0); return mo(k, k + 1, M[1] + '월'); }
        if (/(지난|저번)\s*달/.test(q)) return mo(m - 1, m, '지난달(' + (new Date(y, m - 1, 1).getMonth() + 1) + '월)'); if (/이번\s*달/.test(q)) return mo(m, m + 1, '이번 달');
        if (/(지난|저번)\s*주/.test(q)) return { a: wk - 7 * 864e5, b: wk, n: '지난주' }; if (/이번\s*주/.test(q)) return { a: wk, b: wk + 7 * 864e5, n: '이번 주' }; return { a: day - 30 * 864e5, b: day + 864e5, n: '최근 30일' };
    };
    if (typeof module !== 'undefined' && module.exports) { module.exports.ecoEndAsk9 = ecoEndAsk9; module.exports.ecoEndSpan9 = ecoEndSpan9; return; }
    root._qaEcoEndSpan9 = ecoEndSpan9;
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { return ecoEndAsk9(q) ? { direct: '_qaEcoEnd9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return ecoEndAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🏷 "○○에 들어가는 라벨 뭐야"(2027-01-01 원문 대조) — 라벨 목록이 자료에 없다며 다른 모델의 라벨사양서를 보여 주고 39초 걸렸다. 묻는 말과 얹는 셈만 여기서 */
(function (root) {
    var labUseAsk9 = function (q) { var s = String(q || '').trim(); return s.length <= 42 && /라벨/.test(s) && /(들어가|들어간|붙는|붙이|쓰는|쓰나|써\??$|사용)/.test(s) && /(뭐|어떤|무슨|알려|보여|목록|종류|몇)/.test(s) && !/펌웨어|F\/?W|버전|도안|도면|위치|어디|사양서|누구|언제|왜|바뀌|바뀐|변경|써\s*줘|메일|재고|단가|얼마|#G|적어|문구|내용/i.test(s); };
    /** 부품표 줄 rows 와 날짜순 설계변경 E[{R, n}] → 지금 라벨 [{code, desc, qty, src}] */
    var labMix9 = function (rows, E) {
        var M = {}, K = []; var put = function (c, o) { if (!M[c]) K.push(c); M[c] = o; };
        (rows || []).forEach(function (r) { var d = String(r.OJTXP || r.MAKTX || ''), c = String(r.IDNRK || '').trim(); if (/^\s*LABEL/i.test(d) && /^\d{6}$/.test(c)) put(c, { code: c, desc: d, qty: String(r.MENGE || '').trim(), src: '부품표' }); });
        (E || []).forEach(function (e) { e.R.forEach(function (x) { if (x.kind === 'del') { delete M[x.code]; K = K.filter(function (c) { return c !== x.code; }); } }); e.R.forEach(function (x) { if (x.kind === 'del') return; put(x.code, { code: x.code, desc: String(x.desc || (M[x.code] || {}).desc || ''), qty: String(x.a || x.b || (M[x.code] || {}).qty || ''), src: e.n }); }); });
        return K.map(function (c) { return M[c]; });
    };
    /** 문서 묶음에서 그 모델의 가장 뒤 회차 라벨사양서 → {n, codes} | null. 회차가 없는 옛 사본은 회차 문서가 있으면 안 본다 */
    var labSpec9 = function (D, unit) {
        var O = ['PROTO A', 'PROTO B', 'ES', 'PP', 'MP'], L = []; Object.keys(D || {}).forEach(function (k) {
            var m = /^label-spec(?:@([^#]+))?(?:#(.*))?$/.exec(k); if (!m || (m[2] || '') !== (unit || '')) return; var R = (D[k] || {}).revisions || {}, v = Object.keys(R).filter(function (r) { return (R[r].labelItems || []).some(function (x) { return /\d{6}/.test(x.code || ''); }); }).sort(function (a, b) { return a.slice(1) - b.slice(1); }).pop(); if (!v) return;
            var nm = m[1] || '', i = O.reduce(function (a, o, j) { return nm.toUpperCase().indexOf(o) === 0 ? j : a; }, -1); L.push({ i: nm ? i : -2, nm: nm, n: (nm ? nm + ' ' : '') + v, codes: R[v].labelItems.map(function (x) { return (/\d{6}/.exec(x.code || '') || [''])[0]; }).filter(function (c, j, z) { return c && z.indexOf(c) === j; }) });
        }); L.sort(function (a, b) { return b.i - a.i || (a.nm < b.nm ? 1 : -1); }); return L.length ? { n: L[0].n, codes: L[0].codes } : null;
    };
    root._qaLabSpec9 = labSpec9;
    if (typeof module !== 'undefined' && module.exports) { module.exports.labSpec9 = labSpec9; module.exports.labUseAsk9 = labUseAsk9; module.exports.labMix9 = labMix9; return; }
    root._qaLabMix9 = labMix9;
    var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { return labUseAsk9(q) ? { direct: '_qaLabUse9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return labUseAsk9(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
/* 🏭 제품 없이 "이번 생산"·"출하 전" 을 물은 말만 가른다 → 'part' | 'test' | '' */
(function (root) {
    var nearAsk9 = function (q) {
        var s = String(q || '').trim(); if (s.length > 34 || /[A-Za-z]{3,}|\d{6}|메일|써\s*줘|초안|#G|왜|언제|누구|고객|지난|다음/.test(s) || !/(뭐|있|알려|보여|거$|것$)/.test(s)) return '';
        if (/이번\s*(생산|양산)|이번에\s*(생산|만드|만들)/.test(s) && /(부품|자재)/.test(s) && /(바뀐|바뀌|변경|달라진)/.test(s)) return 'part';
        return /(출하|생산|양산)\s*전/.test(s) && /시험/.test(s) && /(남은|남았|안\s*끝난|덜\s*끝난)/.test(s) ? 'test' : '';
    };
    /** 일정표의 "1/6~7"·"1/18~2/2" 안에 오늘이 드나 — 하루짜리는 할 일 목록이 이미 준다 */
    var makingNow9 = function (v, now) { var m = /(\d{1,2})\/(\d{1,2})\s*[~\-–]\s*(?:(\d{1,2})\/)?(\d{1,2})/.exec(String(v || '')); if (!m) return false; var n = new Date(now), y = n.getFullYear(), t = +new Date(y, n.getMonth(), n.getDate()), a = +new Date(y, m[1] - 1, +m[2]), b = +new Date(y, (m[3] || m[1]) - 1, +m[4]); return a <= t && t <= b; };
    /** 표 줄 가운데 다른 모델 이름만 적힌 것의 번호를 알린다 — 줄은 빼지 않는다(세어 둔 건수와 어긋난다) */
    var otherUnit9 = function (t, U) { var N = [], K = []; if (!U || !U.filter(Boolean).length) return ''; String(t || '').split('\n').forEach(function (l) { var m = /^\| (\d+) \|/.exec(l), H = l.match(/(?:^|[^A-Za-z])(MVD|TVD|TPR|PTD|BTN)(?![A-Za-z])/g); if (!m || !H) return; H = H.map(function (x) { return x.slice(-3); }); if (H.some(function (x) { return U.indexOf(x) >= 0; })) return; N.push(m[1]); if (K.indexOf(H[0]) < 0) K.push(H[0]); }); return N.length ? '표의 ' + N.join(', ') + '번은 ' + K.join('·') + ' 의 것이라 이번에 만드는 ' + U.join('·') + ' 와는 따로입니다.' : ''; };
    root._qaOtherUnit9 = otherUnit9;
    root._qaMakingNow9 = makingNow9;
    if (typeof module !== 'undefined' && module.exports) { module.exports.nearAsk9 = nearAsk9; module.exports.makingNow9 = makingNow9; module.exports.otherUnit9 = otherUnit9; return; }
    var nameIn = function (q) { try { return /[A-Za-z]{3,}|\d{6}/.test(root._qaNorm ? root._qaNorm(String(q)) : q); } catch (e) { return false; } }, on = function (q) { var k = nearAsk9(q); return k && !nameIn(q) ? k : ''; };   /* 한글로 적은 제품 이름도 이름이다 */
    root._qaNearAsk9 = on; var o = root._qaFollowupResolve; if (typeof o !== 'function') return; var w = function (q) { return on(q) ? { direct: '_qaNearMake9', q: String(q) } : o.apply(this, arguments); }; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); root._qaFollowupResolve = w;
    var sy = root._qaClaudeAgentSynth; if (typeof sy === 'function') root._qaClaudeAgentSynth = function (q) { return on(q) ? false : sy.apply(this, arguments); };
})(typeof window !== 'undefined' ? window : globalThis);
