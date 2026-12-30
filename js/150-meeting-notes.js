// 🗓 주간 회의 준비 (2026-12-28, PM 에이전트 — docs/pm-agent-direction.md)
//   고객이 매주 같은 회의 노트에 덧붙여 보내면(한 통 1만 자) 무엇이 새로 적혔고 우리가 할 일이 무엇인지 사람이 눈으로 골라야 한다.
//   ① 되풀이되는 노트를 찾고(제목이 같고 글이 많이 겹치는 것) ② 바로 앞 노트와 견줘 새로 적힌 말만 ③ 항목의 마지막 상태로 우리 몫·고객 몫·끝난 것을 가르고
//   ④ 노트 뒤에 온 우리 메일을 붙여 회의에서 할 말을 준비한다. ①~③은 코드(AI 0회), ④의 글만 AI 1회 — 근거 없는 줄은 버린다.
//   누구 편인지는 이름표를 코드에 두지 않고 그 메일의 보낸 사람·받는 사람 주소에서 읽는다. 보내지 않는다 — 읽기만.
(function (root) {
    var P = root.MEET_NOTES = root.MEET_NOTES || {
        minLen: 1500, minTimes: 3, overlap: 0.35, lookDays: 100, gap: [5, 16], itemMax: 12, newMax: 14, evMax: 3, askMax: 6,
        own: /@([\w.-]*kortek[\w.-]*)/i, ownWords: ['kortek', 'ktk'],
        done: /\b(completed?|closed|cancell?ed|no longer|not necessary|delivered)\b|\b(units?|po|quote|tooling)\b[^.]{0,20}\breceived\b|\b(estimated?|quote)\s+(was\s+)?provided\b/i,
        act: /\b((?<!due )(?<!up )(?<!prior )to (?!be\b|the\b|tooling|have\b)[a-z][a-z-]{2,}|will|needs? to|able to|is (?:checking|working|preparing|requesting)|(?:are|is) still|still (?:waiting|awaiting|working)|(?:is )?waiting|going to|working on|targeting)\b/i,
        wait: /\b(await(?:ing)?|waiting (?:on|for)?)\b/i,
        granted: /\b(approved|authori[sz]ed|cleared|permitted)\s+to\s+[a-z]+$/i,   // 허락받은 일은 할 일이 아니다
        pastDays: 3, staleAge: 4,                                                     // 적힌 날짜가 이만큼 지남 · 이만큼 넘게 같은 말
        rosterMin: 3, notName: /^(team|sales|engineering|quality|purchasing|design|support|service|center|group|korea|admin|info|customer|technical|product|project|manager|dev|moving|iqc|vqa|account|system|office)$/,
        loadFirst: 4, loadOverlap: 0.25,                                              // 먼저 몇 통만 전문을 읽고 겹치는 묶음만 더 읽는다
        sub: /^(schedule|production schedule|eco release|forecast)\b/i, subWithin: 6, notHead: /\b(schedule|release|forecast|launch|pilot|meeting|notes)\b/i,
        headStop: /^(content|developers?|flat|curved|dual|upright|scaler|button|console|standalone|narrow|slim|slot|prime|deluxe|profile|review|change|design|meeting|weekly|updates?)$/, // 제목 판정에 안 쓰는 흔한 말
        boxStop: /^(team|will|with|from|that|this|have|been|provide|update|send|sent|working|checking|sample|samples|units|unit|proto|order|quote|date|today|week|next|once|also|they|their|need|needs|waiting|shared|issue|sets|released|updated|existing|using|feedback|necessary|confirm|review)$/
    };
    var DAY = 864e5, MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
    var nz = function (s) { return String(s || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, ''); };
    var one = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
    function series(s) { var x = one(s).toLowerCase(), p; do { p = x; x = x.replace(/^((re|fw|fwd|canceled|updated|답장|전달|회신)\s*[:：]\s*)+/i, ''); } while (p !== x); return x.split(/[>\/]/)[0].replace(/[^a-z가-힣]+/g, ''); }
    /** 전달 머리글을 떼고 노트 글만 — 아래 붙은 지난 메일은 버린다 */
    function own(b) {
        b = String(b || '').replace(/\r\n(?=\s*[a-z(])/g, ' ').replace(/\r/g, '')
            .replace(/(\b(?:and|or|of|the|from|to|with|for|by))[ \t]*\n[ \t]*(?![-–•*]|\d+[.)])/gi, '$1 ');   // 말이 끊긴 채 줄이 바뀐 것은 잇는다
        var f = /^\s*(?:-{2,}[^\n]*\n)?\s*From\s*:[\s\S]*?\nSubject\s*:[^\n]*\n/i.exec(b); if (f) b = b.slice(f[0].length);
        b = b.split(/-{2,}\s*Original Message|\n\s*(?:From|发件人|寄件者|Từ|보낸\s*사람)\s*[:：]|\n_{10,}|\nOn [^\n]{8,90}wrote:/i)[0];
        // 맨 끝의 맺음말 아래(이름·직함·전화)는 노트가 아니다 — 끝부분에 있을 때만 자른다
        var g = /\n[ \t]*(?:best regards|kind regards|warm regards|regards|respectfully|sincerely)[ ,!.]*(?=\n)/ig, m, at = -1; while ((m = g.exec(b))) at = m.index;
        return at > 0 && b.length - at < 500 ? b.slice(0, at) : b;
    }
    /** 며칠 간격으로 되풀이되나 — 오가는 답장 줄기(하루에도 몇 통)는 회의 노트가 아니다 */
    function regular(T) {
        var D = T.map(function (t) { return Math.floor(t / DAY); }).sort(function (a, b) { return a - b; }).filter(function (d, i, a) { return !i || d - a[i - 1] > 1; }), g = D.slice(1).map(function (d, i) { return d - D[i]; }).sort(function (a, b) { return a - b; });
        if (D.length < P.minTimes) return false; var md = g[Math.floor(g.length / 2)]; return md >= P.gap[0] && md <= P.gap[1];
    }
    /** 한 줄에 붙어 버린 글을 가른다: 줄바꿈 · " -다음 말" · 문장 끝 · "...itemsNext" 처럼 붙은 자리 */
    function lines(t) {
        return [].concat.apply([], t.split('\n').map(function (raw) { return titleLine(one(raw)) ? [one(raw)] : split(raw); }));   // 제목처럼 생긴 짧은 줄은 'DeckMate' 같은 붙은 이름을 가르지 않는다
    }
    /** 첫 글자가 모두 대문자인 두세 낱말짜리 짧은 줄(마침표·숫자 없음) */
    function titleLine(l) {
        var W = l.replace(/\s*:$/, '').split(' ');
        return W.length > 1 && W.length < 6 && l.length <= 45 && !/[.,!?;:\d]/.test(l.replace(/\s*:$/, '')) && W.every(function (w) { return /^[A-Z(“"&\/-]/.test(w); });
    }
    function split(t) {
        return t.replace(/([a-z)\d:.])(?=[A-Z][a-z]+[\s:\/])/g, function (m, a, i, s) { return /\s/.test(s[i + 1]) ? m : m + '\n'; }).replace(/([a-z)]|\d[.:]|[a-z]\.)(?=[A-Z]{3,}\b)/g, '$1\n').replace(/([a-z]{2}[.!?])(?=[A-Z])/g, '$1\n').replace(/([a-z)])\.(?=x\d)/g, '$1.\n').split('\n').map(one).filter(function (l) { return l.length > 3; });
    }
    var HEAD = /^[A-Z][\w .&\/-]{2,40}\s*\([^)]{2,60}\)\s*:?$|^[A-Z][a-z]+(?: [A-Z]\w+)? \d{2}["”']?\s*:?$/;
    /** 프로젝트 파일 이름들 → 제품 낱말(소문자). 앞 조각(고객사)과 흔한 말은 뺀다 — 이름은 코드에 적지 않고 목록에서 읽는다 */
    function headWords(files) {
        var o = {};
        (files || []).forEach(function (f) {
            var S = String(f || '').replace(/\.json$/i, '').split(/[_>]/);
            (S.length > 1 ? S.slice(1) : S).join(' ').split(/[^A-Za-z]+/).forEach(function (w) { w = w.toLowerCase(); if (w.length >= 4 && !P.headStop.test(w)) o[w] = 1; });
        });
        return Object.keys(o);
    }
    /** 괄호 없는 제목 줄("○○ Displays") — 첫 글자가 모두 대문자인 짧은 줄에 프로젝트 목록의 이름이 든 것 */
    function isHead(l) {
        if (HEAD.test(l)) return true;
        var W = l.replace(/\s*:$/, '').split(/\s+/);
        if (!P.heads || l.length > 45 || W.length > 5 || /[.,!?;]|\d\/\d|\b(ETD|ETA|ATD|PO)\b/.test(l) || !W.every(function (w) { return /^[A-Z0-9(“"'&\/-]/.test(w); })) return false;
        return W.some(function (w) { return P.heads.indexOf(w.toLowerCase().replace(/[^a-z]/g, '')) >= 0; });
    }
    /** 프로젝트 목록에 없는 이름의 절 — 제목 같은 줄 바로 아래에 다른 제품 절과 같은 소제목(일정·ECO·수요 예측)이 다시 시작된다. 앞 제품 것이라고 하지 않고 그 줄을 제목으로 둔다 */
    function unknownHead(L, i) {
        return titleLine(L[i]) && !P.sub.test(L[i]) && !P.notHead.test(L[i]) && L.slice(i + 1, i + 1 + P.subWithin).some(function (x) { return P.sub.test(x); });
    }
    /** 노트 → 항목 [{h: 제품, parts:[이어 적은 말…]}] */
    function items(t) {
        var h = '', out = [];
        lines(t).forEach(function (l, i, L) {
            if ((isHead(l) || (h && unknownHead(L, i))) && !P.act.test(l)) { h = l; return; }
            var ps = l.split(/\s+[-–]+\s*(?=[A-Z])|(?<=[a-z)\d]{2}[.!?])\s+(?=[A-Z])/).map(function (x) { return one(x).replace(/^[-–.\s]+|[-–\s]+$/g, ''); }).filter(function (x) { return nz(x).length > 3; });
            if (!ps.length) return;
            if (/^\s*[-–]/.test(l) && out.length && out[out.length - 1].h === h) out[out.length - 1].parts = out[out.length - 1].parts.concat(ps); else out.push({ h: h, parts: ps });
        });
        return out;
    }
    /** 메일 머리글 → 우리 쪽·저쪽 이름(영문 첫 이름) */
    function people(m) {
        var o = { us: P.ownWords.slice(), them: [] }, A = [m.sender, m.to, m.cc].join(', ').match(/"?[^<>;"]{2,40}"?\s*<[^<>\s]+@[^<>\s]+>/g) || [];
        A.forEach(function (x) {
            var n = one(x.replace(/<.*/, '').replace(/["',]/g, function (c) { return c === ',' ? ',' : ''; })).replace(/^,\s*/, ''), f = n.indexOf(',') > 0 ? one(n.split(',')[1]) : n; f = (f.match(/^[A-Za-z]{3,}/) || [])[0];
            if (!f) return; var L = P.own.test(x) ? o.us : o.them; f = f.toLowerCase(); if (L.indexOf(f) < 0) L.push(f);
        });
        o.us = o.us.filter(function (x) { return o.them.indexOf(x) < 0; }); return o;   // 두 쪽에 다 있는 이름은 고객 쪽 — 노트를 쓴 사람이 성 없이 부르는 것은 제 동료다
    }
    /** 메일 머리글에서 영문 첫 이름 → 주소. 한 이름에 주소가 여럿이면 비운다(누군지 모른다) */
    function addressOf(mails) {
        var A = {};
        mails.forEach(function (m) {
            ([m.sender, m.to, m.cc].join(', ').match(/"?[^<>;"]{2,40}"?\s*<[^<>\s]+@[^<>\s]+>/g) || []).forEach(function (x) {
                var n = one(x.replace(/<.*/, '').replace(/["']/g, '')).replace(/^,\s*/, ''), f = n.indexOf(',') > 0 ? one(n.split(',')[1]) : n; f = (f.match(/^[A-Za-z]{3,}/) || [])[0];
                if (!f) return; var e = (/<([^<>\s]+@[^<>\s]+)>/.exec(x) || [])[1].toLowerCase(), k = f.toLowerCase(); (A[k] = A[k] || {})[e] = 1;
            });
        });
        var o = {}; Object.keys(A).forEach(function (k) { var E = Object.keys(A[k]); if (E.length === 1) o[k] = E[0]; });
        return o;
    }
    /** "12/21"·"Dec 24th" → 날짜. 해는 노트 날짜에서 */
    function dates(s, t) {
        var o = [], re = /(?<![\d#\/.-])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d\/])|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi, m, y = new Date(t).getFullYear();
        while ((m = re.exec(s))) { var mo = m[4] ? MON.indexOf(m[4].toLowerCase()) : +m[1] - 1, d = +(m[5] || m[2]); if (mo < 0 || mo > 11 || d < 1 || d > 31) continue; var x = +new Date(m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : y, mo, d); if (!m[3]) { if (x < t - 200 * DAY) x = +new Date(y + 1, mo, d); else if (x > t + 200 * DAY) x = +new Date(y - 1, mo, d); } o.push(x); }
        return o;
    }
    /** 한 말에서 누구 일인지 — 동작이 여럿이면 이름이 붙은 첫 동작 */
    function turn(p, us, them) {
        var re = new RegExp(P.act.source, 'gi'), m, w = P.wait.test(p);
        while ((m = re.exec(p))) {
            var a = m.index, k = ''; re.lastIndex = a + 1;
            if (P.granted.test(p.slice(0, a + m[0].length))) continue;
            if (/\bdue to\b/i.test(p.slice(0, a))) continue;   // 까닭을 적은 말 안의 'to …' 는 할 일이 아니다
            var to = /^to\s+([A-Za-z-]+)/i.exec(p.slice(a));   // to 뒤가 대문자 약칭·사람 이름이면 동작이 아니라 가는 곳
            if (to && (to[1] === to[1].toUpperCase() || us.test(to[1]) || them.test(to[1]))) continue;
            var before = p.slice(0, a).replace(/\b(by|with|from|for)\s+\w+/gi, '').slice(-60);
            if (w) { var f = /\b(?:from|for|on)\s+(.{0,40})/i.exec(p.slice(a).replace(/^.*?wait\w*/i, '')); k = f && them.test(f[1]) ? 'theirs' : f && us.test(f[1]) ? 'ours' : us.test(before) ? 'theirs' : them.test(before) ? 'ours' : ''; }
            else { var u = before.search(us), v = before.search(them); k = u >= 0 && (v < 0 || u > v) ? 'ours' : v >= 0 ? 'theirs' : ''; }
            if (k) return k;
        }
        return '';
    }
    /** 순수 함수 — 이번 노트 + 앞 노트 → {ours, theirs, news}. 항목의 **마지막 말**로 누구 차례인지 본다. older: 더 앞 노트들(가까운 것 먼저) */
    function compare(cur, prev, who, t, older) {
        var A = nz(prev), I = items(cur), us = new RegExp('\\b(' + who.us.join('|') + ')\\b', 'i'), them = who.them.length ? new RegExp('\\b(' + who.them.join('|') + ')\\b', 'i') : /$^/, r = { ours: [], theirs: [], news: [], n: 0 };
        var O = [A].concat((older || []).map(nz)), age = function (p) { var z = nz(p), n = 0; while (n < O.length && O[n].indexOf(z) >= 0) n++; return n; };
        I.forEach(function (it) {
            var isNew = it.parts.map(function (p) { r.n++; return A.indexOf(nz(p)) < 0; });
            it.parts.forEach(function (p, i) { if (isNew[i] && !/^meeting notes/i.test(p)) r.news.push({ h: it.h, x: p }); });
            // 뒤에서부터: 끝났다는 말이 나오면 그만, 할 일이 적힌 말이 나오면 그것이 지금 차례
            for (var i = it.parts.length - 1; i >= 0; i--) {
                var p = it.parts[i]; if (P.done.test(p) && !/\bnot\b|\bpending\b/i.test(p)) break; if (!P.act.test(p) || /^on track$/i.test(p)) continue;
                var k = turn(p, us, them); if (!k) continue;
                var bd = /\b(?:by|before|due|deadline|target\w*)\b(.{0,18})/i.exec(p), D = bd ? dates(bd[1], t) : [];   // 'by 12/21' 만 기한 — 지난 도착일(ATA)은 아니다
                var all = dates(p, t), past = all.length > 0 && Math.max.apply(null, all) < t - P.pastDays * DAY;      // 적힌 날짜가 전부 지났다
                r[k].push({ h: it.h, x: p, isNew: isNew[i], due: D[0] || 0, past: past, age: age(p), tail: it.parts.slice(i + 1).join(' · '), ctx: i ? it.parts[0] : '' }); break;
            }
        });
        var s = function (a, b) { return (a.past ? 1 : 0) - (b.past ? 1 : 0) || (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || (a.due || 9e15) - (b.due || 9e15); }; r.ours.sort(s); r.theirs.sort(s); return r;
    }
    /** 여러 메일 머리글에서 우리 쪽 영문 이름 — 노트 메일의 받는 사람에 없는 동료도 노트에는 적힌다 */
    function roster(mails) {
        var n = {};
        mails.forEach(function (m) { people(m).us.forEach(function (x) { if (P.ownWords.indexOf(x) < 0 && !P.notName.test(x)) n[x] = (n[x] || 0) + 1; }); });
        return Object.keys(n).filter(function (x) { return n[x] >= P.rosterMin; });
    }
    /** 노트에 사람 이름처럼(첫 글자 대문자) 적힌 동료만 우리 쪽에 보탠다 — 흔한 낱말과 겹치는 이름이 섞이지 않게 */
    function addRoster(who, names, text) {
        names.forEach(function (x) { if (who.them.indexOf(x) < 0 && who.us.indexOf(x) < 0 && new RegExp('\\b' + x.charAt(0).toUpperCase() + x.slice(1) + '\\b').test(text)) who.us.push(x); });
        return who;
    }
    /** 편지함 메일 제목이 그 할 일을 말하나 — 제품 낱말이 모두 있고, 할 일의 낱말·번호도 하나는 겹쳐야 */
    function sameTask(o, sj) {
        var W = (o.h.replace(/\(.*/, '').match(/[A-Za-z]{4,}/g) || []).map(function (w) { return w.toLowerCase(); }), z = String(sj || '').toLowerCase();
        if (!W.length || !W.every(function (w) { return z.indexOf(w) >= 0; })) return false;
        return ((o.x + ' ' + (o.ctx || '')).toLowerCase().match(/[a-z]{4,}|\d{5,}/g) || []).some(function (w) { return W.indexOf(w) < 0 && !P.boxStop.test(w) && P.ownWords.indexOf(w) < 0 && z.indexOf(w) >= 0; });
    }
    /** 회의에서 할 말의 근거 메일이 그 할 일을 말하나 — 할 일의 낱말이나 번호가 하나는 있어야 한다(사람 이름·흔한 말은 빼고) */
    function sayFits(o, refs, names) {
        var skip = (names || []).concat(P.ownWords), W = ((o.x + ' ' + (o.ctx || '')).toLowerCase().match(/[a-z]{4,}|\d{4,}/g) || []).filter(function (w) { return !P.boxStop.test(w) && skip.indexOf(w) < 0; });
        var z = (refs || []).map(function (m) { return (m.sj + ' ' + own(m.body)).toLowerCase(); }).join(' ');
        return W.some(function (w) { return z.indexOf(w) >= 0; });
    }
    /** 먼저 읽을 몇 통 — 서로 사흘 넘게 떨어진 것(같은 노트의 답장·전달만 고르지 않게). L 은 최근 먼저 */
    function spaced(L, n) {
        var o = [];
        L.forEach(function (m) { if (o.length < n && (!o.length || o[o.length - 1].t - m.t >= 3 * DAY)) o.push(m); });
        return o;
    }
    /** 이 묶음이 이어 쓰는 글일 수 있나 — 며칠 떨어진 두 통의 글이 겹치나 */
    function likely(L) {
        var T = L.map(function (m) { var b = own(m.body); return { t: m.t, b: b, z: nz(b) }; });
        return T.some(function (a) { return a.b.length >= P.minLen && T.some(function (b) { if (a.t - b.t < 3 * DAY) return false; var n = 0, h = 0; items(a.b).forEach(function (it) { it.parts.forEach(function (p) { n++; if (b.z.indexOf(nz(p)) >= 0) h++; }); }); return n > 0 && h / n >= P.loadOverlap; }); });
    }
    /** 메일들 → 되풀이되는 노트 [{key, sj, L:[최근 먼저]}] */
    function findSeries(mails) {
        var G = {}; mails.forEach(function (m) { var b = own(m.body); if (b.length < P.minLen) return; var k = series(m.sj); if (k.length < 6) return; (G[k] = G[k] || []).push(Object.assign({ txt: b, z: nz(b) }, m)); });
        return Object.keys(G).map(function (k) {
            var L = G[k].sort(function (a, b) { return a.t - b.t; }), U = [];
            L.forEach(function (m) { var p = U[U.length - 1]; if (p && (p.z.slice(0, 400) === m.z.slice(0, 400) || p.z === m.z)) { return; } U.push(m); });      // 같은 노트의 전달본
            if (U.length < P.minTimes || !regular(U.map(function (x) { return x.t; }))) return null; var a = U[U.length - 1], b = U[U.length - 2], I = items(a.txt), n = 0, h = 0; I.forEach(function (it) { it.parts.forEach(function (p) { n++; if (b.z.indexOf(nz(p)) >= 0) h++; }); });
            return n && h / n >= P.overlap ? { key: k, sj: a.sj, L: U.reverse() } : null;
        }).filter(Boolean).sort(function (a, b) { return b.L[0].t - a.L[0].t; });
    }
    /** 질문에 적힌 이름이 있는 정기 글을 고른다(제목의 낱말 — 흔한 회의 말은 빼고). 없으면 첫째 */
    var COMMON = /^(weekly|meet(ing)?|updates?|call|minutes|kortek|notes?|review|2026|2027|회의|주간|고객|준비|노트|이번|다음)$/i;
    function pick(S, q) {
        var W = String(q || '').toLowerCase().match(/[a-z]{3,}|[가-힣]{2,}|\d{2,}[a-z-]*/g) || [];
        W = W.filter(function (w) { return !COMMON.test(w); });
        var hit = W.length ? S.filter(function (x) { var z = x.sj.toLowerCase(); return W.some(function (w) { return z.indexOf(w) >= 0; }); })[0] : null;
        return hit || S[0];
    }
    /** 그 줄에서 '누가 ~한다' 로 적힌 이름 — 없으면 ''(짐작하지 않는다) */
    var named = function (o, names) {
        var best = '', at = 1e9;
        (names || []).forEach(function (n) { if (P.ownWords.indexOf(n) >= 0 || P.notName.test(n)) return; var m = new RegExp('(?<!by |from |with )\\b' + n.charAt(0).toUpperCase() + n.slice(1) + '\\b(?=[^.]{0,40}\\b(to|will|is|needs?)\\b)').exec(o.x); if (m && m.index < at) { at = m.index; best = m[0]; } });
        return best;
    };
    /** "A and B to …"·"A & B will …" — 함께 적힌 동료 이름(같은 쪽 명단에 있는 것만) */
    function partners(x, first, names) {
        return (names || []).filter(function (n) {
            var c = n.charAt(0).toUpperCase() + n.slice(1);
            return c.toLowerCase() !== first.toLowerCase() && P.ownWords.indexOf(n) < 0 && new RegExp('\\b(?:' + first + '\\s*(?:and|&|,)\\s*' + c + '|' + c + '\\s*(?:and|&|,)\\s*' + first + ')\\b(?=[^.]{0,40}\\b(to|will|are|need)\\b)').test(x);
        }).map(function (n) { return n.charAt(0).toUpperCase() + n.slice(1); });
    }
    /** 순수 함수 — 열려 있는 일을 적힌 이름마다 묶는다 → {people:[{who,us,items}], us:[이름 없는 우리 일], them:[이름 없는 고객 일]} */
    function byOwner(r, who) {
        var P2 = {}, order = [], R = { people: [], us: [], them: [] };
        [['ours', true], ['theirs', false]].forEach(function (k) {
            r[k[0]].forEach(function (o) {
                var names = k[1] ? who.us : who.them, n = named(o, names);
                if (!n) { (k[1] ? R.us : R.them).push(o); return; }
                [n].concat(partners(o.x, n, names)).forEach(function (x) {
                    var id = x.toLowerCase(); if (!P2[id]) { P2[id] = { who: x, us: k[1], items: [] }; order.push(id); }
                    P2[id].items.push(o);
                });
            });
        });
        R.people = order.map(function (id) { return P2[id]; }).sort(function (a, b) { return (b.us ? 1 : 0) - (a.us ? 1 : 0) || b.items.length - a.items.length; });
        return R;
    }
    var BYOWNER = /(회의록|회의\s*노트|미팅\s*노트|회의|미팅).{0,24}(사람|담당자|인원)\s*(별|마다)|(사람|담당자|인원)\s*(별|마다).{0,16}(할\s*일|액션).{0,16}(회의|미팅)/;
    function asksByOwner(q) { q = String(q || '').trim(); return q.length < 60 && BYOWNER.test(q) && !/써\s*줘|초안|작성|만들|번역|#G|예약|회의실/.test(q); }
    /** 질문의 날짜(12/11, 12월 11일)에 해당하는 노트 자리 — 없으면 0(가장 최근). L 은 최근 먼저 */
    function noteAt(L, q) {
        var m = /(\d{1,2})\s*(?:\/|월\s*)\s*(\d{1,2})/.exec(String(q || '')); if (!m) return 0;
        for (var i = 0; i < L.length; i++) { var d = new Date(L[i].t); if (d.getMonth() + 1 === +m[1] && d.getDate() === +m[2]) return i; }
        return -1;
    }
    /** "1번 사람 것만" · "기한 지난 것만" — n 번 사람, over: 기한·적힌 날짜가 지난 것만 */
    function narrow(R, f, today) {
        var late = function (o) { return o.due ? o.due + 864e5 < today : !!o.past; }, cut9 = function (a) { return f.over ? a.filter(late) : a; };
        var P4 = R.people.map(function (p, i) { return { who: p.who, us: p.us, no: i + 1, items: cut9(p.items) }; }).filter(function (p) { return (!f.n || p.no === f.n) && p.items.length; });
        return { people: P4, us: f.n ? [] : cut9(R.us), them: f.n ? [] : cut9(R.them) };
    }
    var NARROW = /^\s*(?:(\d{1,2})\s*번\s*(?:사람|분)?\s*(?:것|거|일|할\s*일)?\s*만|(?:그\s*중|거기서)?\s*(?:기한|마감)?\s*(?:이)?\s*지난\s*(?:것|거|일)?\s*만)(?:\s*(?:보여\s*줘?|알려\s*줘?|정리\S*))?\s*$/;
    function asksNarrow(q) { var m = NARROW.exec(String(q || '').trim()); return m ? (m[1] ? { n: +m[1] } : { over: true }) : null; }
    /** 순수 함수 — 답 글 */
    function byOwnerText(R, t, sj, today, mail) {
        var d = function (x) { var a = new Date(x); return (a.getMonth() + 1) + '/' + a.getDate(); }; var cut = function (x, n) { x = one(x).replace(/\|/g, '/'); return x.length > n ? x.slice(0, n - 1) + '…' : x; };
        var line = function (o) {
            var due = o.due ? ' · 기한 ' + d(o.due) + (o.due + 864e5 < today ? ' (**' + Math.floor((today - o.due) / 864e5) + '일 지남**)' : '') : o.past ? ' *(적힌 날짜 지남)*' : '';
            return '   - ' + (o.ctx && nz(o.ctx) !== nz(o.x) ? cut(o.ctx, 80) + ' → ' : '') + cut(o.x, 170) + due + (o.h ? ' — ' + cut(o.h, 36) : '');
        };
        var n = 0, L = ['👥 **회의록의 사람별 할 일** — ' + d(t) + ' 노트 "' + cut(sj, 60) + '" 의 열려 있는 일' + (R.note ? ' · ' + R.note : '')];
        var block = function (title, P3) { if (!P3.length) return; L.push('', '### ' + title); P3.forEach(function (p) { var e = (mail || {})[p.who.toLowerCase()]; L.push((p.no || ++n) + '. **' + p.who + '**' + (e ? ' <' + e + '>' : '') + ' — ' + p.items.length + '건'); p.items.forEach(function (o) { L.push(line(o)); }); }); };
        block('우리 쪽', R.people.filter(function (p) { return p.us; }));
        block('고객 쪽', R.people.filter(function (p) { return !p.us; }));
        var rest = function (title, a) { if (a.length) L.push('', '### ' + title + ' ' + a.length + '건 (담당 이름이 적혀 있지 않음)', a.slice(0, 12).map(line).join('\n').replace(/^   - /gm, '- ')); };
        rest('우리 쪽', R.us); rest('고객 쪽', R.them);
        L.push('', '이름은 노트에 "누가 ~한다" 로 적힌 것만 달았고 짐작하지 않았습니다. "1번 사람한테 확인 메일 써줘" 로 이어서 시킬 수 있습니다(보내지 않고 글만 만듭니다).');
        return L.join('\n');
    }
    /** 순수 함수 — 다음 회의의 회의록 틀. 지난 노트의 모양(머리 · 날짜 · 제품 머리글 · 줄)을 따르고, 열려 있는 일마다 결정·할 일·담당·기한 빈칸. cur 는 지난 노트 글 */
    function minutes(r, cur, t, us, who) {
        var d = new Date(t + 7 * DAY), L = ['Meeting Notes', (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear(), 'Attendees: '], z = nz(cur), G = {}, order = [];
        r.ours.map(function (o) { return { o: o, who: us || 'Us' }; }).concat(r.theirs.map(function (o) { return { o: o, who: 'Customer' }; }))
            .sort(function (a, b) { return z.indexOf(nz(a.o.x)) - z.indexOf(nz(b.o.x)); })
            .forEach(function (x) { var h = x.o.h || 'Other'; if (!G[h]) { G[h] = []; order.push(h); } G[h].push(x); });
        // 담당 이름 — 그 줄에서 할 일 앞에 적힌 같은 편 이름(없으면 편만)
        order.forEach(function (h) {
            L.push('', h);
            G[h].forEach(function (x) {
                var o = x.o, due = o.due ? (new Date(o.due).getMonth() + 1) + '/' + new Date(o.due).getDate() : '';
                L.push('- ' + (o.ctx && nz(o.ctx) !== nz(o.x) ? one(o.ctx) + ' → ' : '') + one(o.x) + (o.past ? '  (date passed — done?)' : ''), '  Decision: ', '  Action: ', '  Owner: ' + x.who + (function (n) { return n ? ' (' + n + ')' : ''; })(named(o, who && (x.who === 'Customer' ? who.them : who.us))), '  Due: ' + due);
            });
        });
        L.push('', 'New items', '- ', '  Decision: ', '  Action: ', '  Owner: ', '  Due: ');
        return L.join('\n');
    }
    /** 순수 함수 — 노트 뒤에 우리가 바깥에 보낸 글에서 답·확인을 청한 줄. 회의에서 꺼낼 말이다. 인용된 지난 글은 보지 않는다 */
    var ASK = /\bplease\s+(?:let\s+(?:us|me)\s+know|confirm|advise)\b[^\n]{0,140}/i;
    function asked(mails, t) {
        var o = [], seen = {};
        (mails || []).filter(function (m) {
            var out = (String([m.to, m.cc].join(' ')).match(/@[\w.-]+/g) || []).some(function (d) { return !P.own.test(d); });
            return m.t > t && P.own.test(m.sender) && out;
        }).sort(function (a, b) { return b.t - a.t; }).forEach(function (m) {
            var head = '';
            own(m.body).split('\n').forEach(function (l) {
                var h = /^\s*\d{1,2}[.)]\s*([^:]{3,60}?)[,:]?\s*$/.exec(l); if (h) { head = one(h[1]); return; }
                var a = ASK.exec(l); if (!a) return; var line = one(a[0]), k = nz(head + line);
                if (seen[k] || o.length >= P.askMax) return; seen[k] = 1; o.push({ h: head, x: line, m: m });
            });
        });
        return o;
    }
    /** 순수 함수 — 보내는 일이 이미 끝났다는 글을 찾는다. ① 같은 줄에 받은 쪽 도착(ATA)이 적힘 ② 지난 노트 뒤에 오간 글(인용 포함)에 "all N …s shipped" 가 있고 수량·물건이 맞음. 돌려주는 것은 근거 글('' = 모름) */
    function shippedEv(o, mails) {
        var all = one(o.x + ' ' + (o.tail || '')), ctx = one((o.ctx || '') + ' ' + o.x);
        if (!/\b(ship|send|deliver)/i.test(ctx)) return null;
        var a = /\bATA\s+(?!KTK\b)[A-Z][\w&]{1,8}(?:\s+[A-Z]{2,3})?\s+\d{1,2}\/\d{1,2}/.exec(all); if (a) return { x: '같은 줄에 도착(' + a[0] + ')이 적혀 있습니다' };
        var q = 0; ctx.replace(/\bx?\s?(\d{1,4})\s*(?:units?|sets?|ea|pcs)\b/gi, function (m, n) { q += +n; });
        for (var i = 0; i < (mails || []).length; i++) {
            var s = /\ball\s+(\d{1,4})\s+([a-z]{3,}?)s?\s+(?:(?:have|has|were|are)\s+)?(?:been\s+)?shipped\b[^.\n]{0,40}/i.exec(String(mails[i].body || ''));
            if (s && +s[1] === q && (ctx + ' ' + (o.h || '')).toLowerCase().indexOf(s[2].toLowerCase()) >= 0) return { x: one(s[0]), m: mails[i] };
        }
        return null;
    }
    var API = { shippedEv: shippedEv, asked: asked,minutes: minutes, items: items, regular: regular, people: people, roster: roster, addRoster: addRoster, sameTask: sameTask, sayFits: sayFits, likely: likely, spaced: spaced, dates: dates, compare: compare, findSeries: findSeries, own: own, series: series };
    API.headWords = headWords; API.P = P; API.pick = pick; API.byOwner = byOwner; API.asksByOwner = asksByOwner; API.byOwnerText = byOwnerText; API.addressOf = addressOf; API.noteAt = noteAt; API.narrow = narrow; API.asksNarrow = asksNarrow;
    if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
    root._meetNotes = API;

    var tOf = function (d) { return +new Date(/^\d{4}-\d\d-\d\d \d/.test(String(d || '')) ? String(d).replace(' ', 'T') : d) || 0; };
    var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, cut = function (s, n) { s = one(s).replace(/\|/g, '/'); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
    var nm = function (s) { return one(String(s || '').replace(/<[^>]*>/g, '').replace(/["']/g, '')); };
    async function gather() {
        var g = await root._qaSourcesFor('모든 프로젝트 업무'), seen = {}, M = [], from = Date.now() - P.lookDays * DAY, put = function (m, f) {
            if (!m || m.approval || !m.subject) return; var t = tOf(m.date); if (!t || t < from) return; var k = m.subject + '|' + String(m.date).slice(0, 16); if (seen[k]) return; seen[k] = 1;
            M.push({ t: t, sj: m.subject, sender: m.sender || '', to: m.to || '', cc: m.cc || '', body: m.body2000 || '', raw: m, f: f });
        };
        P.heads = headWords(((g && g.srcs) || []).map(function (s) { return (s.file && s.file.name) || s.file; }));
        ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { put(r && r._mailRaw, s.file); }); });
        try { (root._qaCards ? root._qaCards() : root.TaskInbox.load()).forEach(function (x) { put(x.mailRaw, ''); }); } catch (e) { /* 보관함 없이 */ } // 🔒 읽기만 — 개인 메일 카드는 빠진다
        return M;
    }
    /** 되풀이될 만한 제목(바깥에서 온 것 3통 이상)만 전문을 읽는다 */
    async function load(M) {
        var G = {}; M.forEach(function (m) { if (m.body.length < P.minLen) return; var k = series(m.sj); if (k.length >= 6) (G[k] = G[k] || []).push(m); });
        var K = Object.keys(G).filter(function (k) { return regular(G[k].map(function (m) { return m.t; })) && G[k].some(function (m) { return !P.own.test(m.sender); }); });
        K.forEach(function (k) { G[k].sort(function (a, b) { return b.t - a.t; }); });
        var full = async function (L) { for (var i = 0; i < L.length; i += 8) await Promise.all(L.slice(i, i + 8).map(async function (m) { if (m.full) return; try { var b = (await root._mbFullBody(m.raw)).body; if (b && b.length > m.body.length) m.body = b; } catch (e) { /* 앞부분만 */ } m.full = 1; })); };
        await full([].concat.apply([], K.map(function (k) { return spaced(G[k], P.loadFirst); })));
        var L = [].concat.apply([], K.filter(function (k) { return likely(spaced(G[k], P.loadFirst)); }).map(function (k) { return G[k].slice(0, 14); }));
        await full(L);
        return findSeries(L);
    }
    /** 노트 뒤에 온 관련 메일 — 항목의 드문 낱말·번호가 겹치는 순 */
    function after(M, s, ours) {
        var W = {}; ours.forEach(function (o) { (o.x + ' ' + o.ctx + ' ' + o.h).toLowerCase().replace(/[a-z]{5,}|\d{5,}/g, function (w) { W[w] = 1; }); });
        var pr = ((root.PM_AGENT || {}).pairs || []).filter(function (re) { return ours.some(function (o) { return re.test(o.x); }); }), k = s.key, dom = (/@([\w.-]+)/.exec(s.L.map(function (x) { return x.sender; }).filter(function (x) { return !P.own.test(x); })[0] || '') || [])[1] || '', cu = dom.split('.')[0];
        return M.filter(function (m) { return m.t > s.L[0].t && series(m.sj) !== k; }).map(function (m) {
            var b = m.sj + ' ' + own(m.body).slice(0, 900), l = b.toLowerCase(), n = 0; Object.keys(W).forEach(function (w) { if (l.indexOf(w) >= 0) n += /^\d/.test(w) ? 3 : 1; }); pr.forEach(function (re) { if (re.test(b)) n += 2; }); if (cu && (l + m.f + m.sender + m.to).toLowerCase().indexOf(cu) >= 0) n += 2;
            return { m: m, n: n, x: one(b) };
        }).filter(function (x) { return x.n >= 3 && (!cu || (x.x + ' ' + x.m.f + ' ' + x.m.sender + ' ' + x.m.to + ' ' + x.m.cc).toLowerCase().indexOf(cu) >= 0); }).sort(function (a, b) { return b.n - a.n || b.m.t - a.m.t; }).slice(0, 24);
    }
    var nums = function (s) { return String(s || '').match(/\d[\d,.]*/g) || []; };
    /** 순수에 가까운 검사 — AI 글의 숫자가 근거에 다 있어야 통과 */
    function grounded(t, src) { var z = src.replace(/,/g, ''); return nums(t).every(function (n) { n = n.replace(/,/g, '').replace(/[.]$/, ''); return n.length < 2 || z.indexOf(n) >= 0; }); }
    async function answer(s, r, E, names) {
        var ours = r.ours.slice(0, P.itemMax), news = r.news.slice(0, 40);
        var sys = '너는 카지노 디스플레이 개발 PM 의 비서다. 고객과의 주간 회의를 준비한다. JSON 만 적어라: {"items":[{"n":번호,"ko":"우리가 할 일 한국어 한 문장","say":"회의에서 할 영어 한두 문장","ref":[메일번호]}],"news":[{"ko":"이번 주에 새로 적힌 것 한국어 한 문장","ref":[새말번호]}]}\n규칙: 짧게 쓴다. items 에는 모든 번호를 적는다. say 는 [메일]에 그 일의 진행이 실제로 적혀 있을 때만 쓰고 그 메일 번호를 ref 에 적는다. 없으면 say 는 빈 글, ref 는 빈 배열. 짐작·약속·새 날짜 금지. news 는 중요한 것부터 최대 6개, 같은 제품의 같은 일만 묶고(다른 표의 날짜·수량을 한 문장에 섞지 마라), 반드시 새말 번호를 적는다. 제품 이름과 사람 이름은 원문 그대로.';
        var tx = '[우리 할 일]\n' + ours.map(function (o, i) { return (i + 1) + '. (' + o.h + ') ' + (o.ctx ? o.ctx.slice(0, 120) + ' → ' : '') + o.x.slice(0, 300); }).join('\n') + '\n\n[새말]\n' + news.map(function (o, i) { return (i + 1) + '. (' + o.h + ') ' + o.x.slice(0, 260); }).join('\n') + '\n\n[메일 — 노트 뒤에 온 것]\n' + (E.map(function (e, i) { return (i + 1) + '. ' + md(e.m.t) + ' ' + nm(e.m.sender) + ': ' + e.x.slice(0, 420); }).join('\n') || '없음');
        var out = await root._qaPlainAi9(sys, tx, 8000); if (!out) throw new Error('AI 답이 비었습니다'); var j = JSON.parse((/\{[\s\S]*\}/.exec(out) || ['{}'])[0]), R = { items: {}, news: [] };
        (j.items || []).forEach(function (x) { var o = ours[x.n - 1]; if (!o) return; var ref = (x.ref || []).filter(function (k) { return E[k - 1]; }), src = o.x + ' ' + o.ctx + ' ' + o.h + ' ' + ref.map(function (k) { return E[k - 1].x + ' ' + md(E[k - 1].m.t); }).join(' '); var fits = ref.length && sayFits(o, ref.map(function (k) { return E[k - 1].m; }), names);
            if (!fits) ref = [];
            R.items[x.n - 1] = { ko: grounded(x.ko, src) ? one(x.ko) : '', say: fits && x.say && grounded(x.say, src) ? one(x.say) : '', ref: ref.map(function (k) { return E[k - 1].m; }) }; });
        (j.news || []).slice(0, 6).forEach(function (x) { var ref = (x.ref || []).filter(function (k) { return news[k - 1]; }); if (ref.length && x.ko && grounded(x.ko, ref.map(function (k) { return news[k - 1].x + ' ' + news[k - 1].h; }).join(' '))) R.news.push({ ko: one(x.ko), h: news[ref[0] - 1].h }); });
        return R;
    }
    /** "주간 회의록 초안" — AI 0회, 저장·발송 없음. 복사만 */
    async function draftAnswer() {
        var M = await gather(), S = await load(M); if (!S.length) return { text: '🗓 매주 이어 쓰는 회의 노트를 찾지 못해 회의록 틀을 만들 수 없습니다.' };
        var s = S[0], c = s.L[0], p = s.L[1], who = people(c); addRoster(who, roster(M), c.txt);
        var r = compare(c.txt, p.txt, who, c.t, s.L.slice(2).map(function (x) { return x.txt; })), t = minutes(r, c.txt, c.t, 'Kortek', who);
        var e = function (x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); };
        return { plain: t, raw: true, text: '<div class="qa-minutes" style="font-size:12.5px;line-height:1.5;"><div style="font-weight:600;">📝 회의록 초안 — ' + e(md(c.t)) + ' 노트의 열려 있는 일 ' + (r.ours.length + r.theirs.length) + '건</div>'
            + '<div style="color:#888;font-size:11px;margin-bottom:4px;">저장·발송하지 않습니다. 칸을 고친 뒤 복사해 쓰세요. 담당은 노트의 마지막 말로 가린 것이라 확인이 필요합니다.</div>'
            + '<textarea spellcheck="false" style="width:100%;height:300px;box-sizing:border-box;font-family:inherit;font-size:12px;">' + e(t) + '</textarea>'
            + '<button type="button" onclick="var a=this.previousElementSibling;navigator.clipboard.writeText(a.value).then(function(){if(window.showToast)window.showToast(\'복사했습니다\',\'success\')})" style="font-family:inherit;font-size:11px;height:22px;padding:0 10px;border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:11px;background:#fff;color:var(--ui-accent,#00707d);cursor:pointer;">📋 복사</button></div>' };
    }
    var DRAFT = /회의록\s*(초안|틀|양식)/;
    function asksDraft(q, hasLast) { return DRAFT.test(q) && !/기안|결재|그룹웨어|회의실/.test(q) && (hasLast || /주간|고객|위클리|weekly|meeting/i.test(q)); }
    root._meetAsksDraft = asksDraft;
    (function wrapSend(tries) {
        if (typeof document === 'undefined') return;
        var orig = root.sendGanttQaMessage;
        if (typeof orig !== 'function') { if (tries > 0) setTimeout(function () { wrapSend(tries - 1); }, 500); return; }
        if (orig._meetWrapped) return;
        root.sendGanttQaMessage = async function () {
            var input = document.getElementById('gantt-qa-input'), q = input ? input.value.trim() : '';
            if (!q || !asksDraft(q, !!LAST)) return orig.apply(this, arguments);
            var H = root._ganttQaHistory = root._ganttQaHistory || [], a;
            if (root._ganttQaRecordQuestionFreq) { try { root._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
            input.value = ''; H.push({ role: 'user', text: q });
            try { a = await draftAnswer(); } catch (e) { a = { text: '⚠️ 회의록 틀을 만들지 못했습니다: ' + (e && e.message) }; }
            H.push({ role: 'ai', text: a.text, rawHtml: !!a.raw, tgText: a.plain, route: { cls: 'project', local: true } });
            if (root._renderGanttQaMessages) { try { root._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
        };
        Object.keys(orig).forEach(function (k) { root.sendGanttQaMessage[k] = orig[k]; });
        Object.keys(orig).forEach(function (k) { if (!(k in root.sendGanttQaMessage)) root.sendGanttQaMessage[k] = orig[k]; });   // 앞 표시를 잃으면 뒤에 붙는 기능이 영영 기다린다
        root.sendGanttQaMessage._meetWrapped = true;
    })(40);
    // 앞 답이 알려 준 다른 노트를 이름으로 부른 것 — 프로젝트 이름이 든 말은 다른 답으로 새므로 여기서 먼저 잡는다
    var SERIES = [];
    (function wrapRoute(tries) {
        if (typeof document === 'undefined') return;
        var o = root._qaFollowupResolve;
        if (typeof o !== 'function') { if (tries > 0) setTimeout(function () { wrapRoute(tries - 1); }, 500); return; }
        if (o._meetRoute) return;
        root._qaFollowupResolve = function (q) {
            var t = String(q || '').trim();
            if (asksByOwner(t) || (/^\s*\d{1,2}\s*번\s*회의\s*(사람|담당)/.test(t))) return { direct: '_meetByOwnerAns' };
            if (asksNarrow(t) && afterOwn()) return { direct: '_meetNarrowAns' };
            if (SERIES.length && t.length < 45 && /(주간|고객|정기|위클리|weekly).{0,12}(회의|미팅|콜|meeting).{0,8}준비/i.test(t) && pick(SERIES, t) !== SERIES[0]) return { direct: '_meetAns' };
            return o.apply(this, arguments);
        };
        Object.keys(o).forEach(function (k) { root._qaFollowupResolve[k] = o[k]; });
        root._qaFollowupResolve._meetRoute = true;
    })(40);
    var LAST = null; root._meetLast = function () { return LAST; };
    /** "회의록에서 사람별 할 일" — AI 0회. 정기 노트가 여럿이면 번호로 고르게 한다 */
    var OWN = null;
    root._meetByOwnerAns = async function (q) {
        var M = await gather(), S = await load(M); if (!S.length) return '🗓 매주 이어 쓰는 회의 노트를 찾지 못해 사람별로 나눌 수 없습니다.';
        var no = /(\d{1,2})\s*번\s*회의/.exec(q || ''), named9 = pick(S, q), s = no ? S[+no[1] - 1] : (S.length > 1 && named9 === S[0] && !namesOne(S[0], q) ? null : named9);
        if (!s) return no ? '🗓 그 번호의 회의는 없습니다. 1번부터 ' + S.length + '번까지입니다.' : '🗓 매주 이어 쓰는 회의 노트가 ' + S.length + '개입니다. 어느 회의인지 골라 주세요.\n\n' + S.map(function (x, i) { return (i + 1) + '. **' + cut(x.sj.replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), 70) + '** — 최근 ' + md(x.L[0].t); }).join('\n') + '\n\n"1번 회의 사람별 할 일" 처럼 말하면 됩니다.';
        var at = noteAt(s.L, q); if (at < 0) return '🗓 그 날짜의 노트를 찾지 못했습니다. 있는 노트: ' + s.L.slice(0, 6).map(function (x) { return md(x.t); }).join(' · ');
        var c = s.L[at], p = s.L[at + 1] || { txt: '' }, who = people(c); addRoster(who, roster(M), c.txt);
        var r = compare(c.txt, p.txt, who, c.t, s.L.slice(at + 2).map(function (x) { return x.txt; }));
        OWN = { R: byOwner(r, who), t: c.t, sj: c.sj.replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), mail: addressOf(M), at: Date.now() };
        return byOwnerText(OWN.R, OWN.t, OWN.sj, Date.now(), OWN.mail);
    };
    var namesOne = function (x, q) { return /[a-z]{3,}|\d+번/i.test(q) && pick([{ sj: '' }, x], q) === x; };
    root._meetNarrowAns = async function (q) {
        var f = asksNarrow(q); if (!f || !OWN) return null;
        var R = narrow(OWN.R, f, Date.now()), n = R.people.reduce(function (a, p) { return a + p.items.length; }, 0) + R.us.length + R.them.length;
        if (!n) return f.n ? '👥 ' + f.n + '번 사람은 없거나 그 일이 없습니다.' : '👥 기한이 지난 것은 없습니다.';
        R.note = f.n ? f.n + '번만' : '기한 지난 것만';
        return byOwnerText(R, OWN.t, OWN.sj, Date.now(), OWN.mail);
    };
    /** 앞 답이 방금 낸 사람별 목록일 때만 "…것만" 을 받는다 */
    function afterOwn() {
        if (!OWN || Date.now() - OWN.at > 18e5) return false;
        var H = root._ganttQaHistory || []; for (var i = H.length - 1; i >= 0; i--) if (H[i] && H[i].role === 'ai') return String(H[i].text || '').indexOf('회의록의 사람별 할 일') >= 0;
        return false;
    }
    /** "주간 회의 준비해줘" */
    root._meetAns = async function (q) {
        var M = await gather(), S = await load(M); if (!S.length) return '🗓 최근 ' + P.lookDays + '일 메일에서 매주 이어 쓰는 회의 노트를 찾지 못했습니다(같은 제목으로 ' + P.minTimes + '번 넘게 오고, 글이 앞 노트와 겹치는 메일).';
        SERIES = S;
        var s = pick(S, q), c = s.L[0], p = s.L[1], who = people(c);
        addRoster(who, roster(M), c.txt);
        var others = S.filter(function (x) { return x !== s; }).slice(0, 3).map(function (x) { return '"' + cut(x.sj.replace(/^((re|fw|fwd)\s*:\s*)+/i, ''), 50) + '"'; });
        var r = compare(c.txt, p.txt, who, c.t, s.L.slice(2).map(function (x) { return x.txt; })), E = after(M, s, r.ours), ai = null, err = ''; LAST = { s: s, r: r, E: E };
        // 앱에 아직 안 들어온 메일(편지함) — 제목만 알 수 있다. 여기서 이미 끝났을 수 있으니 꼭 알린다
        var had = {}, BX = []; M.forEach(function (m) { had[nz(m.sj).slice(0, 60) + '|' + Math.floor(m.t / 6e4)] = 1; });
        try { BX = ((root._qaBoxLater9 && await root._qaBoxLater9(c.t)) || []).filter(function (y) { return y.t > c.t && series(y.sj) !== s.key && !had[nz(y.sj).slice(0, 60) + '|' + Math.floor(y.t / 6e4)]; }); } catch (e) { /* 편지함 없이 */ }
        var boxOf = function (o) { return BX.filter(function (y) { return sameTask(o, y.sj); }).sort(function (a, b) { return b.t - a.t; }).slice(0, 2); };
        var inner = function (m) { return (String([m.sender, m.to, m.cc].join(' ')).match(/@[\w.-]+/g) || []).every(function (d) { return P.own.test(d); }); };
        if (r.ours.length + r.news.length && root._qaPlainAi9) try { ai = await answer(s, r, E, who.us.concat(who.them)); } catch (e) { err = String(e && e.message || e).slice(0, 80); } LAST.ai = ai;
        // 노트 뒤에 우리가 바깥에 보낸 글 — 끝난 일 표시와 "청한 것" 에 쓴다
        var cust = M.filter(function (m) { return m.t > c.t && P.own.test(m.sender) && !inner(m); });
        await Promise.all(cust.map(async function (m) { if (m.full) return; try { var b = (await root._mbFullBody(m.raw)).body; if (b && b.length > m.body.length) m.body = b; } catch (e) { /* 앞부분만 */ } m.full = 1; }));
        var since = M.filter(function (m) { return m.t > p.t && series(m.sj) !== s.key; }).sort(function (a, b) { return b.t - a.t; });
        var t0 = new Date(); t0 =+new Date(t0.getFullYear(), t0.getMonth(), t0.getDate()); var due = function (o) { if (!o.due) return ''; var d = Math.round((o.due - t0) / DAY); return ' · 기한 ' + md(o.due) + (d < 0 ? ' (**' + -d + '일 지남**)' : d === 0 ? ' (**오늘**)' : ' (' + d + '일 남음)'); };
        var row = function (o, i) {
            var a = ai && ai.items[i] || {}, t = '\n' + (i + 1) + '. **' + cut(a.ko || o.x, 170) + '**' + due(o) + (o.h ? ' — ' + cut(o.h.replace(/\(.*/, ''), 40) : '') + (o.age >= P.staleAge ? ' · ' + (o.age + 1) + '번째 노트까지 같은 말' : '');
            if (a.ko) t += '\n   - 원문: ' + cut(o.x, 220);
            var ev = shippedEv(o, since); if (ev) return t + '\n   - ✅ 끝난 일로 보입니다: ' + (ev.m ? '*' + cut(ev.x, 120) + '* (' + md(ev.m.t) + ' ' + nm(ev.m.sender) + ' 메일)' : ev.x) + ' — 맞으면 노트에서 지워 달라고 하세요';
            return t + (a.say ?'\n   - 회의에서 할 말: *' + cut(a.say, 320) + '*\n   - 근거: ' + a.ref.map(function (m) { return md(m.t) + ' ' + nm(m.sender) + ' "' + cut(m.sj, 60) + '"'; }).join(' · ') + (a.ref.every(inner) ? '\n   - ⚠️ 근거가 사내 메일입니다 — 고객에게 말해도 되는 내용인지 먼저 확인해 주세요' : '') : !o.isNew ? '' : boxOf(o).length ? '\n   - 앱에는 없지만 편지함에 뒤에 온 메일이 있습니다. 여기서 처리됐는지 열어 확인해 주세요: ' + boxOf(o).map(function (y) { return md(y.t) + ' ' + nm(y.f) + ' "' + cut(y.sj, 80) + '"'; }).join(' · ') : '\n   - 노트 뒤에 온 메일에서 진행을 찾지 못했습니다 — 직접 확인해 주세요');
        };
        var N = r.ours.slice(0, P.itemMax), a1 = N.filter(function (o) { return o.isNew && !o.past; }), a2 = N.filter(function (o) { return !o.isNew && !o.past; }), a3 = N.filter(function (o) { return o.past; });
        var h = '🔖 🗓 **고객 주간 회의 준비** — ' + md(c.t) + ' 노트를 ' + md(p.t) + ' 노트와 견줬습니다. 이번에 새로 적힌 말 ' + r.news.length + '줄 · 우리 할 일 ' + r.ours.length + '건 · 고객 차례 ' + r.theirs.length + '건\n"' + cut(c.sj, 80) + '" (' + nm(c.sender) + ')';
        if (ai && ai.news.length) h += '\n\n**이번에 달라진 것**\n' + ai.news.map(function (x) { return '- ' + x.ko + (x.h ? ' — ' + cut(x.h, 40) : ''); }).join('\n');
        else if (r.news.length) h += '\n\n**이번에 새로 적힌 말**\n' + r.news.slice(0, P.newMax).map(function (x) { return '- ' + cut(x.x, 200) + (x.h ? ' — ' + cut(x.h, 40) : ''); }).join('\n');
        if (a1.length) h += '\n\n### 우리가 할 일 — 이번에 새로\n' + a1.map(function (o) { return row(o, N.indexOf(o)); }).join(''); if (a2.length) h += '\n\n### 우리가 할 일 — 지난 노트부터 그대로(이미 끝났으면 고객에게 지워 달라고 하세요)\n' + a2.map(function (o) { return row(o, N.indexOf(o)); }).join('');
        if (a3.length) h += '\n\n### 적힌 날짜가 지난 것 — 끝났는지 확인하고, 끝났으면 지워 달라고 하세요\n' + a3.map(function (o) { return row(o, N.indexOf(o)); }).join('');
        // 노트에는 없어도 그 뒤에 우리가 청한 것 — 회의에서 답을 받을 것
        var want = asked(cust, c.t);
        if (want.length) h += '\n\n### 노트 뒤에 우리가 청한 것(답을 받았는지 회의에서 확인)\n' + want.map(function (w) { return '- ' + (w.h ? w.h + ' — ' : '') + '*' + cut(w.x, 160) + '* (' + md(w.m.t) + ' ' + nm(w.m.sender) + ' "' + cut(w.m.sj, 50) + '")'; }).join('\n');
        if (r.theirs.length) h += '\n\n### 고객이 할 차례(물어볼 것)\n' + r.theirs.slice(0, 8).map(function (o) { return '- ' + (o.isNew ? '**새로** ' : '') + (o.ctx && nz(o.ctx) !== nz(o.x) ? cut(o.ctx, 90) + ' → ' : '') + cut(o.x, 180) + (o.past ? ' *(적힌 날짜 지남)*' : '') + (o.h ? ' — ' + cut(o.h, 40) : ''); }).join('\n');
        return h + '\n\n누구 차례인지는 노트에 적힌 이름과 마지막 말로 가렸습니다. 오래된 줄은 고객이 지우지 않은 것일 수 있습니다. 회의 뒤에 "회의록 초안" 이라고 하면 적어 넣을 틀을 만듭니다.' + (err ? '\n⚠️ 한국어 정리와 회의에서 할 말은 만들지 못했습니다(' + err + ').' : '') + (others.length ? '\n다른 노트: ' + others.join(' · ') + ' — 이름을 넣어 "OOO 주간 회의 준비" 라고 하면 그것으로 만듭니다' : '')
    };
})(typeof window !== 'undefined' ? window : globalThis);
