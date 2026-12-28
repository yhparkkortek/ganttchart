// 📑 명단 메일에서 내 몫 찾기 (2026-12-28, PM 에이전트 2단계 — docs/pm-agent-direction.md)
//   승인원 미등록 자재 알림·원가 업데이트처럼 표 안에 담당자 이름이 적혀 오는 메일은 할 일이 글자 그대로 적혀 있다.
//   ① 표에서 내 이름 줄을 뽑고 ② 같은 명단이 거듭 오면 가장 최근 것만 ③ 그 뒤 올라간 결재 제목의 코드·내 답장과 맞춰 이미 한 것을 뺀다.
//   짐작하지 않는다 — 이름이 칸에 적힌 줄만. AI 0회, 읽기만.
//   (문서를 낸 순서로 다음 문서를 맞히는 방식은 재 보니 찍는 것과 같아 만들지 않았다: 맞은 비율 27~39%, 바탕 34~38%)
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
            if (!m || m.approval || !m.subject) return; var t = tOf(m.date); if (!t || t < from) return; var k = m.subject + '|' + String(m.date).slice(0, 16); if (seen[k]) return; seen[k] = 1;
            if (id && String(m.sender).toLowerCase().indexOf(id + '@') >= 0) { sent.push({ t: t, sj: m.subject }); return; }
            if (P.askSubject.test(m.subject) && String(m.body2000 || '').indexOf('│') >= 0) M.push({ t: t, sj: m.subject, from: nmOf(m.sender), body: m.body2000 || '', raw: m });
        };
        var g = root._qaSourcesFor ? await root._qaSourcesFor('모든 프로젝트 업무') : null; ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { put(r && r._mailRaw); }); });
        try { root.TaskInbox.load().forEach(function (x) { put(x.mailRaw); }); } catch (e) { /* 보관함 없이 */ }
        // 앞 2,000자에 내 줄이 안 보일 수 있다 → 명단마다 가장 최근 것만 전문을 읽는다
        var last = {}; M.forEach(function (m) { var k = series(m.sj); if (!last[k] || last[k].t < m.t) last[k] = m; }); M = Object.keys(last).map(function (k) { return last[k]; });
        for (var i = 0; i < M.length; i += 8) await Promise.all(M.slice(i, i + 8).map(async function (m) { try { var f = root._mbFullBody ? (await root._mbFullBody(m.raw)).body : ''; if (f && f.length > m.body.length) m.body = f; } catch (e) { /* 앞부분만 */ } }));
        if (!M.some(function (m) { return rowsOf(m.body, me).rows.length; })) return { items: [], apvOk: true };
        var docs = [], ok = 0; await Promise.all(['draft', 'approve', 'viewer'].map(async function (b) { try { var j = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=3&limit=100&box=' + b)).json(); if (!j || j.ok === false || !j.docs) return; ok++; j.docs.forEach(function (d) { if (!/반려|회수|반송|임시/.test((d.status || '') + (d.apprStatus || ''))) docs.push({ t: tOf(d.draftedAt), title: String(d.title || ''), num: d.docNum || '', who: d.drafterName || '', st: d.status || '' }); }); } catch (e) { /* 아래에서 못 읽었다고 적는다 */ } }));
        try { var bx = root._qaBoxLater9 ? await root._qaBoxLater9(Date.now() - P.days * DAY) : []; (bx || []).forEach(function (y) { if (id && String(y.f).toLowerCase().indexOf(id + '@') >= 0 || nmOf(y.f).indexOf(me) >= 0) sent.push({ t: y.t, sj: y.sj }); }); } catch (e) { /* 답장 확인 없이 */ }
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
