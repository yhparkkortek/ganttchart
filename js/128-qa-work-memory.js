// 🧠 128-qa-work-memory.js — 요청한 업무·요청받은 업무를 대신 기억하고 알람까지 (2026-12-16 사용자 요청)
//
//  사용자: "공급사에 요청한 업무, 요청받은 업무 / 타부서에 … / 고객사에 … 추가로 알람 설정해드릴까요?
//          며칠 후에 알람을 몇 시에? 반복 주기는 며칠 몇 시간으로? 업무를 대신 기억해주고 관리해주는 기능 필요해"
//
//  ① 목록 — 간트에 들어온 메일의 [보낸 사람 → 받는 사람] 주소로 여섯 칸을 가른다(AI 0회).
//     고객사 = 주소 도메인에 우리 프로젝트 고객사 이름이 든 곳, 타부서 = 사내 주소인데 주소록 부서가 다른 사람,
//     공급사·협력사 = 그 밖의 회사. 틀린 곳은 사람이 "○○.com 은 고객사야" 로 고치면 팀 공용으로 기억한다(FILE_PARTY).
//     같은 제목으로 상대(내가 요청했을 때)·우리(요청받았을 때)가 나중에 보낸 메일이 있으면 '답 옴/답함' 으로 본다.
//  ② 알람 — 며칠 후 → 몇 시 → 반복(며칠·몇 시간마다) → 언제까지를 칩으로 하나씩 묻고, [등록] 을 눌러야만 저장한다.
//     저장은 기존 업무 알람 그대로(백엔드 /schedule, personal:true, 나에게만). 새 스케줄러를 만들지 않는다.
//  ③ 기억 — 고른 업무는 App_Config/WorkMemory/<계정>.json(쓰는 사람 한 명)에 남는다. "기억한 업무 보여줘",
//     "기억 2번 끝났어"(알람도 같이 지움), "기억해줘: 금요일까지 도면 보내기".
//  데이터: WORK_MEMORY. 끄기 localStorage gantt_work_memory_off=1.
(function () {
    'use strict';
    if (window._workMemoryInstalled) return;
    window._workMemoryInstalled = true;
    var B = 'http://127.0.0.1:5000', DAY = 86400000;

    window.WORK_MEMORY = window.WORK_MEMORY || {
        folder: 'App_Config/WorkMemory', partyFile: 'App_Config/WorkMemory_Party.json',
        days: 30,             // 최근 며칠의 메일을 보나
        show: 10,             // 한 번에 보여 줄 수
        ttlMin: 30,           // 묻다 만 안내를 버리는 시간
        req: /요청|문의|부탁|요망|회신|바랍니다|필요|확인\s*후|request|please|could you/i,
        skipSender: /no-?reply|jira|mailer|notification|hometax/i,
        // 요청받은 것에서 빼는 글 — 참고·안내·끝난 일, 여러 사람에게 한꺼번에 돌린 공지
        // 새로 쓴 글에 부탁이나 물음이 있나 — 없으면 내가 물은 것에 온 답이다
        ask: /[?？]|부탁|요청|회신|바랍니다|바라며|해\s*주(세요|시|십|셔)|주실|주시|please|could you|can you|need you|let (me|us) know|kindly/i,
        fyi: /참고\s*(요망|바람|바랍|하여)|참조\s*(및|요망|바람)|참석\s*요망|추가\s*조치\s*사항\s*없음|예정(임)?\.?$|완료함|대기\.?$|수령\s*및\s*확인/,
        mass: /(각|모든|전|관련)\s*(개발)?\s*(팀|부서|담당|연구원|개발)|수신자|관계자|참여자/,
        freeMail: /^(naver|hanmail|daum|nate|gmail|korea)\.(com|net)$/i,     // 회사를 알 수 없는 주소 — 공급사로 보되 그렇게 적는다
        days0: [['오늘', 0], ['내일', 1], ['3일 후', 3], ['7일 후', 7]],
        times: ['09:00', '13:00', '16:00', '17:30'],
        repeats: [['한 번만', 0, 0], ['매일', 1, 0], ['2일마다', 2, 0], ['7일마다', 7, 0], ['매일 2시간마다', 1, 2], ['매일 4시간마다', 1, 4]],
        until: [['1주 동안', 7], ['2주 동안', 14], ['한 달 동안', 30], ['끝났다고 할 때까지', 365]],
        hourLast: '18:00'     // 몇 시간마다 반복하는 날의 마지막 시각
    };
    var P = window.WORK_MEMORY;
    var KIND = { sup: '공급사·협력사', dept: '타부서', cust: '고객사' };

    // ── 작은 도구 ─────────────────────────────────────────────────────────
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function ymd(t) { var d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function md(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }
    function dow(t) { return '일월화수목금토'.charAt(new Date(t).getDay()); }
    function t00() { var d = new Date(); return +new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
    function cut(s, n) { s = String(s || '').replace(/[|\s]+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }
    function bare(s) { return String(s || '').replace(/\.json$/i, ''); }
    function myKey() { return String((window._dailyMyKey && window._dailyMyKey()) || window._appUserKey || window._nasAccount || '').toLowerCase(); }
    function book() { return (window.tabData || {}).addressBook || []; }
    function emails(s) { return (String(s || '').match(/[\w.\-+']+@[\w.\-]+/g) || []).map(function (x) { return x.toLowerCase().replace(/^'+|[.']+$/g, ''); }); }
    function domOf(e) { return String(e).split('@')[1] || ''; }
    function isOurs(e) { return /(^|\.)kortek\./.test(domOf(e)); }
    function nsubj(s) { var x = String(s || ''), p; do { p = x; x = x.replace(/^\s*(\[[^\]]{1,12}\]\s*)?(re|fw|fwd|aw|답장|회신|전달)\s*[:：]\s*/i, ''); } while (x !== p); return x.replace(/\s+/g, ' ').trim().toLowerCase(); }
    function mailTime(r) { var s = String((r._mailRaw || {}).date || ''), m = /(20\d\d)[-.\/](\d{1,2})[-.\/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/.exec(s); var t = m ? +new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : Date.parse(s); return t > 1e12 ? t : 0; }
    function rowName(r) { var k = ['_origDev', '_origT1', '_origT2', '_origT3', '_origT4'][r._level] || ''; return String((k ? r[k] : '') || (window._dailyRowName ? window._dailyRowName(r) : '') || '').replace(/^📧\s*/, '').replace(/\s*＊AI📧?\s*$/, '').trim(); }
    /** 메일에서 새로 쓴 글만(인용·서명 앞까지) */
    function newest(b) { return String(b || '').split(/-{4,}\s*(?:Original|원본)|\n\s*(?:From|보낸\s*사람|발신)\s*[:：]|-{20,}|={20,}|_{20,}|\n\s*(?:TEL|Tel|FAX|H\.P|E-?mail)\b/)[0].slice(0, 900).trim(); }
    function nameOfMail(s) { return String(s || '').replace(/\s*<.*$/, '').replace(/"/g, '').trim(); }

    // ── 상대가 누구인가 ──────────────────────────────────────────────────
    var _party = null;       // { 도메인: 'cust'|'sup' } — 사람이 고친 것(팀 공용)
    async function loadParty() {
        if (_party) return _party;
        try { _party = (window._storageMode && window._storageMode() === 'nas' && window.nasAppFile ? await window.nasAppFile.get(P.partyFile, { json: true }) : null) || {}; } catch (e) { _party = {}; }
        return _party;
    }
    window._workParty = loadParty;
    function custStems(srcs) {
        var o = {}; srcs.forEach(function (s) { [String((s.meta || {}).고객사 || '').split('>')[0], bare(s.file).split(/[_\s]/)[0]].forEach(function (x) { x = x.toLowerCase().replace(/[^a-z0-9]/g, ''); if (x.length >= 3 && x !== 'kortek') o[x] = 1; }); }); return Object.keys(o);
    }
    function kindOf(email, stems, my) {
        if (isOurs(email)) { var d = my.byMail[email]; if (email === my.email) return 'me'; return d && my.dept && d.dept && String(d.dept).replace(/\s/g, '') === my.dept ? 'team' : 'dept'; }
        var dm = domOf(email), set = _party || {}; if (set[dm]) return set[dm];
        var h = dm.split('.')[0].replace(/[^a-z0-9]/g, ''); return stems.some(function (x) { return h.indexOf(x) >= 0; }) ? 'cust' : 'sup';
    }

    // ── 여섯 칸 모으기 ───────────────────────────────────────────────────
    /** kind cust|sup|dept · dir out(요청한)|in(요청받은) · scope mine|team|kortek(우리 회사 누구든) → [{name,project,who,t,ask,done,doneAt,idx,subject}] */
    window._workReqCollect = async function (scope) {
        await loadParty();
        if (window.dailyEnsureIdentity) { try { await window.dailyEnsureIdentity(); } catch (e) { /* 아래에서 주소 없이 */ } }
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), srcs = (g && g.srcs) || [], stems = custStems(srcs), my = { email: '', dept: '', name: '', byMail: {} }, k = myKey();
        book().forEach(function (a) { var e = String(a.email || '').trim().toLowerCase(); if (e) my.byMail[e] = a; if (k && e.split('@')[0] === k && isOurs(e)) { my.email = e; my.dept = String(a.dept || '').replace(/\s/g, ''); my.name = a.name || ''; } });
        if (!my.email && k) my.email = k + '@kortek.co.kr';
        var from = t00() - P.days * DAY, M = [], seen = {}, TH = {};
        srcs.forEach(function (s) {
            (s.gd || []).forEach(function (r, i) {
                if (!i || !r || !r._mailRaw) return; var m = r._mailRaw, t = mailTime(r); if (!t || t < from || P.skipSender.test(m.sender || '')) return;
                var se = emails(m.sender)[0]; if (!se) return; var sub = nsubj(m.subject), uk = (m.key || (sub + '|' + t + '|' + se)) + '|' + rowName(r), idx = s.open ? i : -1;
                if (seen[uk]) { if (seen[uk].ps.indexOf(bare(s.file)) < 0) seen[uk].ps.push(bare(s.file)); if (idx >= 0) seen[uk].idx = idx; return; }
                var x = (window._mailContentParse && window._mailContentParse(r[(s.ci || {}).content])) || {}, o = { t: t, se: se, sn: nameOfMail(m.sender), to: emails(m.to), cc: emails(m.cc), subject: m.subject || '', body: m.body2000 || '', sub: sub, name: rowName(r) || cut(m.subject, 50), core: x.core || '', todo: x.todo || '', ps: [bare(s.file)], idx: idx, st: String(r[(s.ci || {}).status] || '').trim() };
                seen[uk] = o; M.push(o); if (sub.length >= 6) (TH[sub] = TH[sub] || []).push(o);
            });
        });
        var out = { cust: { out: [], in: [] }, sup: { out: [], in: [] }, dept: { out: [], in: [] }, my: my, scope: scope, unknownTo: 0 }, ours = function (e) { var z = kindOf(e, stems, my); return z === 'me' || (scope === 'team' && z === 'team') || (scope === 'kortek' && isOurs(e)); };
        M.forEach(function (o) {
            if (o.st === '완료' || !P.req.test(o.name + ' ' + o.core + ' ' + o.todo)) return;
            var th = TH[o.sub] || [o], sk = kindOf(o.se, stems, my);
            if (ours(o.se)) {                                     // 내가(우리 팀이) 보낸 요청 — 받는 사람마다 어느 칸인지
                if (!o.to.length) { out.unknownTo++; return; } o.to = o.to.filter(function (e) { return !P.skipSender.test(e); });
                var by = {}; o.to.forEach(function (e) { var z = kindOf(e, stems, my); if (KIND[z]) (by[z] = by[z] || []).push(e); });
                Object.keys(by).forEach(function (z) { var a = th.filter(function (y) { return y.t > o.t && kindOf(y.se, stems, my) === z; }).sort(function (p, q2) { return p.t - q2.t; })[0]; out[z].out.push(item(o, by[z].map(function (e) { return who(e, my); }).filter(function (v, i, A) { return A.indexOf(v) === i; }).join(', '), a)); });
            } else if (KIND[sk]) {                                // 상대가 보낸 요청 — 나(우리 팀)에게 온 것만
                var tome = o.to.some(ours) || (my.name && (o.todo + o.core).indexOf(my.name) >= 0); if (!tome) { if (o.cc.some(ours)) out[sk].cc = (out[sk].cc || 0) + 1; return; }   /* [2026-12-21] 참조로만 받은 것은 세어서 밝힌다 — 고객 메일은 PM 이 참조인 경우가 많아 '0건' 만 보였다 */
                /* [2026-12-28 실측] "지금 뭐부터 봐야 돼" 가 고른 3건이 모두 부탁이 아니었다 — 사내 사람이 바깥에 보낸 메일 · 내가 물은 것에 온 답 · 같이 받은 사람이 이미 답한 것 */
                var top = newest(o.body), nameMe = my.name && o.todo.indexOf(my.name) >= 0;
                if (/수신자\s*제위|전파\s*(드립|드리|합니|하오)/.test(String(o.body).slice(0, 400)) && !nameMe) { out[sk].skip = (out[sk].skip || 0) + 1; return; }
                if (isOurs(o.se) && !nameMe && o.to.some(function (e) { return !isOurs(e); })) { out[sk].skip = (out[sk].skip || 0) + 1; return; }
                if (sk !== 'cust' && top && !P.ask.test(top) && th.some(function (y) { return y.t < o.t && ours(y.se); })) { out[sk].skip = (out[sk].skip || 0) + 1; return; }
                // 할 일에 내 이름이 있으면 나에게 온 것. 없으면 — 참고용·전체 공지·다른 사람 이름이 적힌 것은 뺀다(뺀 수는 밝힌다)
                var named = scope === 'team' ? teamNames(my) : [my.name], hitMe = named.some(function (n) { return n && o.todo.indexOf(n) >= 0; });
                var only = o.to.filter(isOurs).length === 1 && o.to.some(ours);      /* 우리 쪽 받는 사람이 나 하나면 '수신자' 는 나다 */
                if (!hitMe && only && !P.fyi.test(o.todo)) hitMe = true;
                if (!hitMe && (!o.todo || P.fyi.test(o.todo) || P.mass.test(o.todo) || /[가-힣]{2,4}\s*(책임|매니저|팀장|담당|파트장|이사|부장|과장|대리)|[A-Z][a-z]+(\s[A-Z][a-z]+)?\s*(은|는|이|가)/.test(o.todo))) { out[sk].skip = (out[sk].skip || 0) + 1; return; }
                if (/(완료|종료)\s*$/.test(o.name)) { out[sk].skip = (out[sk].skip || 0) + 1; return; }      /* '발행 완료' 처럼 끝났다고 알려 준 것 */
                if (hitMe && P.fyi.test(o.todo) && !/회신|제출|송부|검토|확인/.test(o.todo)) { out[sk].skip = (out[sk].skip || 0) + 1; return; }
                var b = th.filter(function (y) { return y.t > o.t && (ours(y.se) || (!isOurs(o.se) && isOurs(y.se) && y.to.indexOf(o.se) >= 0) || (y.se !== o.se && isOurs(y.se) && o.to.indexOf(y.se) >= 0 && (!nameMe || o.todo.indexOf((my.byMail[y.se] || {}).name || '\u0000') >= 0))); }).sort(function (p, q2) { return p.t - q2.t; })[0]; out[sk].in.push(item(o, who(o.se, my, o.sn), b));
            }
        });
        // 같은 제목으로 여러 번 오간 것은 가장 최근 한 건만
        Object.keys(KIND).forEach(function (z) { ['out', 'in'].forEach(function (dr) { var u = {}; out[z][dr].sort(function (a, b) { return b.t - a.t; }); out[z][dr] = out[z][dr].filter(function (x) { var kk = x.sub.length >= 6 ? x.sub : x.name; if (u[kk]) return false; u[kk] = 1; return true; }); }); });
        return out;
    };
    function teamNames(my) { return book().filter(function (a) { return a.name && a.email && my.dept && String(a.dept || '').replace(/\s/g, '') === my.dept && a.name !== String(a.dept || ''); }).map(function (a) { return a.name; }); }
    function who(e, my, nm) { var a = my.byMail[e]; return a ? a.name + (a.dept ? '(' + String(a.dept).split(',')[0] + ')' : isOurs(e) ? '' : ' (' + domOf(e) + ')') : (nm && !/@/.test(nm) ? cut(nm, 24) + ' (' + domOf(e) + ')' : e); }
    function item(o, w, ans) { return { name: o.name, project: o.ps.slice(0, 2).join(', ') + (o.ps.length > 2 ? ' 외 ' + (o.ps.length - 2) : ''), who: w, t: o.t, ask: o.todo || o.core, done: !!ans, doneAt: ans ? ans.t : 0, idx: o.idx, subject: o.subject, sub: o.sub }; }

    // ── 대화 ─────────────────────────────────────────────────────────────
    var F = null, LIST = null, _btn = null;       // F = 알람 안내 진행 상태, LIST = 방금 보여 준 목록
    function inp() { return document.getElementById('gantt-qa-input'); }
    function say(user, text, buttons) {
        var H = window._ganttQaHistory = window._ganttQaHistory || []; if (user) H.push({ role: 'user', text: user }); var i = inp(); if (i) i.value = '';
        if (buttons && buttons.length && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(text, buttons); _btn = (window._ganttQaPendingConfirmButtons || {}).id; } else H.push({ role: 'ai', text: text });
        if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
    }
    function chip(label, value, style) { return { label: label, value: value, style: style || 'neutral' }; }
    function drop() { F = null; var pb = window._ganttQaPendingConfirmButtons; if (pb && _btn && pb.id === _btn) window._ganttQaPendingConfirmButtons = null; _btn = null; }
    function alive() { return F && Date.now() - F.at < P.ttlMin * 60000; }
    var STOP = function () { return chip('그만두기', '⏰ 그만', 'cancel'); };

    function pjWait(q) { return /프로젝트/.test(q) && /고객/.test(q) && /기다리|대기/.test(q); }
    function partyIn(q) { return /공급\s*(사|업체|처)|협력\s*(사|업체)|업체|벤더|supplier|vendor/i.test(q) ? 'sup' : /타\s*부서|[가-힣]{2,5}팀(이|은|에서|가)\s*(우리|나|답)?\S*\s*기다|다른\s*(부서|팀)|유관\s*부서|사내\s*(부서|다른)/.test(q) ? 'dept' : /고객(사|들|님)?|거래선|customer/i.test(q) ? 'cust' : ''; }
    function dirIn(q) { return /(기다리|기다린|기다려)/.test(q) ? (/(이|가|은|는|에서)\s*(우리|나|내|답)?\S*\s*기다/.test(q) && !/우리가|내가/.test(q) ? 'in' : 'out') : /요청\s*받|문의\s*받|부탁\s*받|(에서|가|이|한테서)\s*(나한테|우리한테|내게)?\s*(온|요청한|요청|문의한|부탁한)|받은\s*(요청|업무|일)|온\s*요청/.test(q) ? 'in' : /(에|에게|한테|께)\s*(내가|우리가)?\s*(요청|문의|부탁)|요청\s*(한|했던|해\s*둔|보낸)|보낸\s*요청|부탁\s*(한|했던)|문의\s*(한|했던)/.test(q) ? 'out' : ''; }

    /** 질문에 남은 말(부서·사람·회사·프로젝트·업무 낱말)로 거른다 */
    function extraOf(q) {
        return (String(q).match(/[가-힣]{2,}|[A-Za-z][A-Za-z0-9\-]+|\d{5,}/g) || []).map(function (w) { return w.replace(/(.{2,}?)(에게서|한테서|에게|한테|에서|으로|은|는|이|가|을|를|의|에|만|랑|과|와|께)$/, '$1').replace(/(님|쪽|측)$/, ''); }).filter(function (w) {
            return w.length >= 2 && !/^(공급|협력|업체|벤더|supplier|vendor|customer|타부서|다른|부서|사내|유관|고객|거래선|요청|문의|부탁|업무|목록|현황|정리|보여|알려|내가|우리|팀이|팀원|전체|전부|모두|답|최근|이번|지난|오늘|우리팀|받은|한테|나한|것만|중에|있어|해줘|해둔|보낸|했던|거만|확인|쪽만|부터|까지|기다|나를|나한|뭐야|뭐가|있나|휴무|휴가|연휴|명절|연말|동안|기간|쉬는|크리스마스|설날)/i.test(w);
        });
    }
    function narrow(L, W) { if (!W.length) return L; return L.filter(function (x) { var h = (x.who + ' ' + x.name + ' ' + x.project + ' ' + x.ask + ' ' + x.subject).toLowerCase(); return W.every(function (w) { return h.indexOf(w.toLowerCase()) >= 0; }); }); }
    function listText(z, dr, L, all, sc, skip, W) {
        var op = L.filter(function (x) { return !x.done; }), shown = (all ? L : op).slice(0, P.show), T0 = t00();
        var head = (dr === 'out' ? '📤 **' + KIND[z] + '에 ' + (sc === 'team' ? '우리 팀이' : '내가') + ' 요청한 업무**' : '📥 **' + KIND[z] + '에서 ' + (sc === 'team' ? '우리 팀이' : '내가') + ' 요청받은 업무**') + (W && W.length ? ' (' + W.join(' · ') + ')' : '') + ' — 최근 ' + P.days + '일 ' + L.length + '건 중 ' + (dr === 'out' ? '답이 안 온 것 ' : '아직 답하지 않은 것 ') + op.length + '건';
        LIST = { items: shown, title: KIND[z] + (dr === 'out' ? '에 요청한 일' : '에서 요청받은 일'), dir: dr, kind: z };
        return head + (shown.length ? '\n\n| 번호 | 날짜 | 업무 | ' + (dr === 'out' ? '받은 사람' : '보낸 사람') + ' | 프로젝트 | ' + (dr === 'out' ? '답' : '내 답') + ' |\n|---|---|---|---|---|---|\n' + shown.map(function (x, i) { var n = Math.round((T0 - new Date(x.t).setHours(0, 0, 0, 0)) / DAY); return '| ' + [i + 1, md(x.t), (x.idx >= 0 ? '#G' + x.idx + ' ' : '') + cut(x.name, 42), cut(x.who, 46), cut(x.project, 46), x.done ? '✅ ' + md(x.doneAt) : (n ? n + '일째 없음' : '오늘')].join(' | ') + ' |'; }).join('\n') + ((all ? L : op).length > shown.length ? '\n\n외 ' + ((all ? L : op).length - shown.length) + '건' : '') : '\n\n없습니다.') + (skip ? '\n\n나에게 온 메일 중 참고·전체 공지·다른 사람에게 부탁한 것 ' + skip + '건은 뺐습니다.' : '');
    }
    var NOTE = '\n\n간트에 들어온 메일만 봅니다. 같은 제목으로 오간 메일이 있으면 답한 것으로 보기 때문에, 전화나 다른 제목으로 답한 것은 안 된 것으로 나옵니다.';

    function askWhich(user, text) {
        var n = LIST.items.length, b = []; if (!n) return say(user, text + NOTE);
        LIST.items.slice(0, 6).forEach(function (x, i) { b.push(chip('⏰ ' + (i + 1) + '번 ' + cut(x.name, 16), '⏰ 알람 ' + (i + 1), i ? 'neutral' : 'confirm')); });
        if (n > 1) b.push(chip('⏰ ' + n + '건 한꺼번에', '⏰ 알람 전체')); b.push(chip('괜찮아요', '⏰ 그만', 'cancel')); F = { step: 'pick', at: Date.now() };
        say(user, text + NOTE + '\n\n**⏰ 잊지 않게 알람을 설정해 드릴까요?** 번호를 고르거나 "2번, 3번 알람" 처럼 적어 주세요.', b);
    }

    function dayOf(q) {
        var m, d = new Date(t00()); if (/오늘|지금/.test(q)) return +d; if (/모레/.test(q)) return +d + 2 * DAY; if (/내일/.test(q)) return +d + DAY;
        if ((m = /(\d{1,3})\s*일\s*(후|뒤|있다)/.exec(q))) return +d + (+m[1]) * DAY; if ((m = /(\d{1,2})\s*주\s*(일)?\s*(후|뒤)/.exec(q)) || /다음\s*주$/.test(q.trim())) return +d + (m ? +m[1] : 1) * 7 * DAY;
        if ((m = /(20\d\d)[-.\/](\d{1,2})[-.\/](\d{1,2})/.exec(q))) return +new Date(+m[1], m[2] - 1, +m[3]);
        if ((m = /(?:^|\D)(\d{1,2})\s*(?:\/|월)\s*(\d{1,2})/.exec(q))) { var y = new Date(d.getFullYear(), m[1] - 1, +m[2]); if (+y < +d) y.setFullYear(y.getFullYear() + 1); return +y; }
        if ((m = /(이번|다음)?\s*주?\s*([월화수목금토일])요일/.exec(q))) { var w = '일월화수목금토'.indexOf(m[2]), n = (w - d.getDay() + 7) % 7; if (m[1] === '다음') n = n + (n + ((d.getDay() + 6) % 7) >= 7 ? 0 : 7); return +d + n * DAY; }
        return 0;
    }
    function timeOf(q) {
        var m = /(\d{1,2})\s*:\s*(\d{2})/.exec(q) || /(\d{1,2})\s*시(?!\s*간)\s*(반|\d{1,2}\s*분)?/.exec(q); if (!m) return ''; var h = +m[1], mi = m[2] === '반' ? 30 : parseInt(m[2] || '0', 10) || 0;
        if (/오후|저녁|밤/.test(q) && h < 12) h += 12; else if (!/오전|아침|새벽/.test(q) && !/:/.test(m[0]) && h >= 1 && h <= 6) h += 12; return h < 24 && mi < 60 ? pad(h) + ':' + pad(mi) : '';
    }
    function repeatOf(q) {
        var hit = P.repeats.filter(function (r) { return q.trim() === r[0]; })[0]; if (hit) return [hit[1], hit[2]]; if (/한\s*번|반복\s*(안|없)|안\s*해/.test(q)) return [0, 0];
        var d = /(\d{1,2})\s*일\s*(마다|간격|에\s*한)/.exec(q), w = /(\d{1,2})?\s*주\s*(마다|에\s*한)|매주/.exec(q), h = /(\d{1,2})\s*시간\s*(마다|간격)?/.exec(q), all = /매일|날마다/.test(q);
        if (!d && !w && !h && !all) return null; return [d ? +d[1] : w ? 7 * (+(w[1] || 1)) : 1, h ? +h[1] : 0];
    }
    function untilOf(q) { var hit = P.until.filter(function (r) { return q.trim() === r[0]; })[0]; if (hit) return hit[1]; var m = /(\d{1,3})\s*일/.exec(q); if (m) return +m[1]; if ((m = /(\d{1,2})\s*주/.exec(q))) return +m[1] * 7; if ((m = /(\d{1,2})\s*(달|개월)/.exec(q))) return +m[1] * 30; if (/끝|계속/.test(q)) return 365; var d = dayOf(q); return d && F && F.day ? Math.max(1, Math.round((d - F.day) / DAY)) : 0; }
    function repText(r) { return !r || (!r[0] && !r[1]) ? '한 번만' : (r[0] === 1 ? '매일' : r[0] + '일마다') + (r[1] ? ' ' + r[1] + '시간 간격(' + F.time + '~' + lastHour() + ')' : ''); }
    function lastHour() { return F.rep && F.rep[1] ? (F.time < P.hourLast ? P.hourLast : '22:00') : F.time; }
    function pickText() { return F.sel.length === 1 ? '**' + cut(F.sel[0].name, 60) + '**' : '**' + F.sel.length + '건** (' + cut(F.sel.map(function (x) { return x.name; }).join(' · '), 110) + ')'; }

    function ask(user) {
        F.at = Date.now();
        if (!F.day) { F.step = 'day'; return say(user, '⏰ ' + pickText() + '\n\n**며칠 후부터 알려 드릴까요?** "5일 후", "12/20", "금요일" 처럼 적어도 됩니다.', P.days0.map(function (d, i) { return chip(d[0] + ' (' + md(t00() + d[1] * DAY) + ' ' + dow(t00() + d[1] * DAY) + ')', '⏰ ' + (d[1] ? d[1] + '일 후' : '오늘'), i === 1 ? 'confirm' : 'neutral'); }).concat([STOP()])); }
        if (!F.time) { F.step = 'time'; return say(user, '🕘 **' + md(F.day) + '(' + dow(F.day) + ') 몇 시에 알려 드릴까요?** "10시 반" 처럼 적어도 됩니다.' + (/[토일]/.test(dow(F.day)) ? '\n\n쉬는 날입니다. 날짜를 바꾸려면 다음 확인 화면에서 [날짜 바꾸기]를 눌러 주세요.' : ''), P.times.filter(function (t) { return F.day > t00() || t > pad(new Date().getHours()) + ':' + pad(new Date().getMinutes()); }).map(function (t, i) { return chip(t, '⏰ ' + t, i ? 'neutral' : 'confirm'); }).concat([STOP()])); }
        if (!F.rep) { F.step = 'rep'; return say(user, '🔁 **반복은 며칠마다, 몇 시간마다 할까요?** "3일마다", "매일 3시간마다" 처럼 적어도 됩니다.', P.repeats.map(function (r, i) { return chip(r[0], '⏰ ' + r[0], i ? 'neutral' : 'confirm'); }).concat([STOP()])); }
        if (F.rep[0] && !F.until) { F.step = 'until'; return say(user, '📅 **언제까지 반복할까요?**', P.until.map(function (u, i) { return chip(u[0], '⏰ ' + u[0], i === 1 ? 'confirm' : 'neutral'); }).concat([STOP()])); }
        F.step = 'ok'; var me = window._nmMe ? window._nmMe() : {}, end = F.rep[0] ? F.day + (F.until - 1) * DAY : F.day;
        F.end = end; var ch = [me.telegramId ? '텔레그램' : '', me.email ? '메일' : ''].filter(Boolean).join('·');
        say(user, '⏰ **이렇게 등록할까요?**\n- 업무: ' + pickText() + '\n- 시작: ' + ymd(F.day) + '(' + dow(F.day) + ') ' + F.time + '\n- 반복: ' + repText(F.rep) + (F.rep[0] ? '\n- 끝: ' + ymd(end) + '(' + dow(end) + ')' + (F.until >= 365 ? ' — 그 전에 "기억 ○번 끝났어" 라고 하시면 바로 멈춥니다' : '') : '') + '\n- 받는 곳: ' + (ch ? '나에게만 (' + ch + ')' : '⚠️ 주소록에서 내 메일·텔레그램을 찾지 못했습니다'), ch ? [chip('✅ 등록', '⏰ 등록', 'confirm'), chip('날짜 바꾸기', '⏰ 날짜 다시'), chip('시각 바꾸기', '⏰ 시각 다시'), chip('반복 바꾸기', '⏰ 반복 다시'), STOP()] : [STOP()]);
    }

    // ── 기억(계정마다 파일 하나) ─────────────────────────────────────────
    function rel() { var k = myKey(); return k ? P.folder + '/' + k.replace(/[^a-z0-9._-]/g, '_') + '.json' : ''; }
    async function readMem() { var r = rel(); if (!r || !window.nasAppFile) throw new Error('NAS 에 로그인돼 있지 않습니다'); var d = await window.nasAppFile.get(r, { json: true }); return d && Array.isArray(d.items) ? d : { items: [] }; }
    async function writeMem(d) { d.key = myKey(); d.savedAt = new Date().toISOString(); await window.nasAppFile.put(rel(), d); }
    window._workMemRead = readMem;
    window._workPartyMap = loadParty;   // js/109 연락처 답이 사람이 고친 고객사·공급사 구분을 같이 쓴다

    async function register(user) {
        var me = window._nmMe ? window._nmMe() : {}, S = F.sel, one = S.length === 1, title = (one ? (S[0].project ? '[' + S[0].project + '] ' : '') + S[0].name : (F.title || '기억할 일') + ' ' + S.length + '건').slice(0, 120);
        var msg = S.map(function (x, i) { return (one ? '' : (i + 1) + '. ') + x.name + (x.project && !one ? ' — ' + x.project : '') + (x.who ? '\n   · ' + (x.dir === 'in' ? '보낸 사람: ' : '상대: ') + x.who + (x.t ? ' · ' + md(x.t) : '') : '') + (x.ask ? '\n   · ' + cut(x.ask, 160) : ''); }).join('\n') + '\n\n끝났으면 앱 AI 문답에 "기억한 업무 보여줘" 라고 하고 끝났다고 알려 주세요.';
        var pay = { type: 'notice', personal: true, title: title, message: msg, recipients: [{ name: me.name, email: me.email || '', telegramId: me.telegramId || '', emailOn: !!me.email, tgOn: !!me.telegramId }], dateMode: 'range', startDate: ymd(F.day), endDate: ymd(F.end), specificDates: [], dayInterval: F.rep[0] || 1, hourStart: F.time, hourEnd: lastHour(), hourInterval: F.rep[1] || 1, enabled: true };
        if (F.ruleId) pay.id = F.ruleId; var desc = ymd(F.day) + ' ' + F.time + ' · ' + repText(F.rep), j = null;
        try { var r = await fetch(B + '/schedule', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pay) }); j = await r.json(); if (!r.ok || !j.ok) throw new Error((j && j.error) || 'HTTP ' + r.status); }
        catch (e) { return say(user, '⚠️ 알람을 저장하지 못했습니다: ' + (e && e.message || e) + '\n\n이 PC 의 백엔드(kortek_backend)가 켜져 있어야 합니다. 켠 뒤 [등록] 을 다시 눌러 주세요.', [chip('✅ 다시 등록', '⏰ 등록', 'confirm'), STOP()]); }
        var memo = ''; try { var d = await readMem(); S.forEach(function (x) { var old = d.items.filter(function (y) { return !y.done && (x.id ? y.id === x.id : y.name === x.name && y.project === x.project); })[0]; if (old) { old.ruleId = j.id; old.alarm = desc; } else d.items.push({ id: 'wm' + Date.now() + Math.random().toString(36).slice(2, 5), name: x.name, project: x.project || '', who: x.who || '', dir: x.dir || '', kind: x.kind || '', ask: cut(x.ask, 300), sub: x.sub || '', t: x.t || 0, added: Date.now(), ruleId: j.id, alarm: desc, done: false }); }); await writeMem(d); memo = '기억 목록에도 넣었습니다.'; } catch (e2) { memo = '⚠️ 기억 목록에는 저장하지 못했습니다(' + cut(e2 && e2.message || e2, 80) + '). 알람은 등록됐습니다.'; }
        var off = false, old2 = !j.personal; try { var sw = await (await fetch(B + '/schedule/switch')).json(); off = sw && sw.ok && sw.task !== true; } catch (e3) { /* 모르면 막혔다고 하지 않는다 */ }
        drop(); if (window.loadScheduleRulesFromBackend) { try { window.loadScheduleRulesFromBackend(); } catch (e4) { /* 화면 없음 */ } }
        say(user, '✅ **알람을 등록했습니다** — ' + desc + '\n- ' + title + '\n- ' + memo + (off ? '\n\n⚠️ **지금은 업무 알람 스위치가 꺼져 있어 이 알람이 나가지 않습니다.** 켜 드릴까요? 켜면 저장된 업무 알람이 모두 나갑니다.' : old2 ? '\n\n⚠️ 백엔드가 옛 버전이라 다시 시작해야 업무 알람으로 나갑니다.' : '') + '\n\n이 PC 의 백엔드가 켜져 있는 동안에만 나갑니다.', off ? [chip('🔔 업무 알람 켜기', '⏰ 스위치 켜기', 'confirm'), chip('나중에', '⏰ 그만', 'cancel')] : [chip('🧠 기억한 업무 보기', '기억한 업무 보여줘')]);
    }

    async function showMem(user) {
        var d; try { d = await readMem(); } catch (e) { return say(user, '⚠️ 기억 목록을 읽지 못했습니다: ' + cut(e && e.message || e, 120)); }
        var L = d.items.filter(function (x) { return !x.done; }), dn = d.items.length - L.length; if (!L.length) { LIST = null; return say(user, '🧠 기억하고 있는 업무가 없습니다.' + (dn ? ' 끝난 것 ' + dn + '건은 따로 남아 있습니다.' : '') + '\n\n"기억해줘: 금요일까지 도면 보내기" 처럼 맡기거나, 요청 업무 목록에서 알람을 걸면 여기에 쌓입니다.', menuChips()); }
        var ans = {}; try { var C = await window._workReqCollect('mine'); Object.keys(KIND).forEach(function (z) { ['out', 'in'].forEach(function (dr) { C[z][dr].forEach(function (x) { if (x.done && x.sub) ans[dr + x.sub] = x.doneAt; }); }); }); } catch (e2) { /* 답 확인 없이 */ }
        LIST = { items: L.map(function (x) { return x; }), title: '기억한 일', mem: true };
        var b = []; L.slice(0, 4).forEach(function (x, i) { b.push(chip('✅ ' + (i + 1) + '번 끝났어', '기억 ' + (i + 1) + '번 끝났어')); }); b.push(chip('⏰ 1번 알람 바꾸기', '⏰ 알람 1')); F = { step: 'pick', at: Date.now() };
        say(user, '🧠 **기억하고 있는 업무 ' + L.length + '건**' + (dn ? ' (끝난 것 ' + dn + '건)' : '') + '\n\n| 번호 | 업무 | 상대 | 프로젝트 | 알람 | 상황 |\n|---|---|---|---|---|---|\n' + L.slice(0, 20).map(function (x, i) { var a = ans[(x.dir || 'out') + x.sub], n = Math.round((Date.now() - (x.t || x.added)) / DAY); return '| ' + [i + 1, cut(x.name, 42), cut(x.who, 30) || '-', cut(x.project, 30) || '-', x.alarm || '없음', a && a > x.t ? '✉️ ' + md(a) + ' 답이 오감 — 끝났는지 확인' : n + '일째'].join(' | ') + ' |'; }).join('\n') + '\n\n끝난 것은 "기억 2번 끝났어" 라고 하시면 알람까지 같이 멈춥니다.', b);
    }
    async function closeMem(user, n) {
        var d; try { d = await readMem(); } catch (e) { return say(user, '⚠️ 기억 목록을 읽지 못했습니다: ' + cut(e && e.message || e, 120)); }
        var L = d.items.filter(function (x) { return !x.done; }), x = LIST && LIST.mem && LIST.items[n - 1] ? L.filter(function (y) { return y.id === LIST.items[n - 1].id; })[0] : L[n - 1]; if (!x) return say(user, '기억 목록에 ' + n + '번이 없습니다. "기억한 업무 보여줘" 로 번호를 확인해 주세요.');
        x.done = true; x.doneAt = Date.now(); var share = x.ruleId && d.items.some(function (y) { return !y.done && y.ruleId === x.ruleId; }), al = '';
        try { await writeMem(d); } catch (e2) { return say(user, '⚠️ 저장하지 못했습니다: ' + cut(e2 && e2.message || e2, 120)); }
        if (x.ruleId && !share) { try { var r = await (await fetch(B + '/schedule/' + encodeURIComponent(x.ruleId), { method: 'DELETE' })).json(); al = r && r.ok ? ' 알람도 멈췄습니다.' : ' ⚠️ 알람은 지우지 못했습니다.'; } catch (e3) { al = ' ⚠️ 백엔드가 꺼져 있어 알람은 지우지 못했습니다.'; } } else if (share) al = ' 같은 알람에 다른 업무가 남아 있어 알람은 그대로 둡니다.';
        LIST = null; say(user, '✅ **' + cut(x.name, 60) + '** 을(를) 끝난 일로 바꿨습니다.' + al + ' 간트의 업무 상태는 바꾸지 않았습니다.', [chip('🧠 남은 것 보기', '기억한 업무 보여줘')]);
    }
    function menuChips(C) { var o = []; ['sup', 'dept', 'cust'].forEach(function (z) { ['out', 'in'].forEach(function (dr) { var n = C ? C[z][dr].filter(function (x) { return !x.done; }).length : ''; o.push(chip((dr === 'out' ? '📤 ' : '📥 ') + KIND[z] + (dr === 'out' ? '에 요청한 것' : '에서 요청받은 것') + (C ? ' ' + n : ''), KIND[z] + (dr === 'out' ? '에 요청한 업무' : '에서 요청받은 업무') + (C && C.scope === 'team' ? ' 우리 팀' : ''))); }); }); o.push(chip('🧠 기억한 업무', '기억한 업무 보여줘')); return o; }

    // ── 입구 ─────────────────────────────────────────────────────────────
    window._workMemHandle = async function (q) {
        if (localStorage.getItem('gantt_work_memory_off') === '1') return false; q = String(q || '').trim(); if (!q) return false; var m;
        if (/^⏰/.test(q)) {                                       // 내가 띄운 칩
            var v = q.replace(/^⏰\s*/, '');
            if (v === '그만') { drop(); say(q, '알겠습니다. 알람은 설정하지 않았습니다.'); return true; }
            if (v === '스위치 켜기') { try { var r = await (await fetch(B + '/schedule/switch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"task":true}' })).json(); say(q, r && r.ok && r.task ? '🔔 업무 알람을 켰습니다. 설정 메뉴의 업무 알람에서 언제든 끌 수 있습니다.' : '⚠️ 켜지 못했습니다. 설정 메뉴의 업무 알람에서 켜 주세요.'); if (window._notifySwitchRefresh) window._notifySwitchRefresh(); } catch (e) { say(q, '⚠️ 백엔드에 연결하지 못했습니다.'); } return true; }
            if ((m = /^알람\s*(전체|[\d,\s번]+)/.exec(v))) return await pick(q, m[1]);
            if (!alive() || !F.sel) { say(q, '안내가 오래되어 끝났습니다. 목록부터 다시 불러 주세요.', menuChips()); return true; }
            if (v === '등록') { if (F.step !== 'ok') { ask(q); return true; } await register(q); return true; }
            if ((m = /^(날짜|시각|반복)\s*다시/.exec(v))) { if (m[1] === '날짜') F.day = 0; else if (m[1] === '시각') F.time = ''; else { F.rep = null; F.until = 0; } ask(q); return true; }
            return answer(q, v);
        }
        if ((m = /^([a-z0-9.\-]+\.[a-z]{2,})\s*(?:은|는|이|가)?\s*(고객|공급|협력|업체)/i.exec(q))) {   // "cirsa.com 은 고객사야"
            var dm = m[1].toLowerCase().replace(/^@/, ''), z = m[2] === '고객' ? 'cust' : 'sup';
            try { var cur = (await window.nasAppFile.get(P.partyFile, { json: true })) || {}; cur[dm] = z; await window.nasAppFile.put(P.partyFile, cur); _party = cur; say(q, '✅ 앞으로 **' + dm + '** 은(는) ' + KIND[z] + '로 봅니다. 우리 팀 모두에게 적용됩니다.'); } catch (e2) { say(q, '⚠️ 저장하지 못했습니다: ' + cut(e2 && e2.message || e2, 120)); } return true;
        }
        if (/^(내가\s*)?(기억한|기억하고\s*있는|맡긴|기억해\s*둔)\s*(업무|일|거|것|목록)|^기억\s*(목록|보여)/.test(q)) { drop(); await showMem(q); return true; }
        if ((m = /^기억\s*(\d{1,2})\s*번\s*(?:은|는)?\s*(끝|완료|다\s*했|했어|처리|지워|그만)/.exec(q))) { drop(); await closeMem(q, +m[1]); return true; }
        if ((m = /^(?:이거|이것)?\s*기억해\s*(?:줘|둬|주세요)?\s*[:：,]\s*(.{2,200})$/.exec(q) || /^(.{4,200}?)\s*(?:을|를)?\s*(?:꼭\s*)?기억해\s*(?:줘|둬|주세요)\s*$/.exec(q)) && !/#G\d|규칙|앞으로/.test(q)) {
            if (/^(이|그|저|위|방금|지금|앞)\s*(의\s*)?(순서|거|것|건|내용|말|답|목록|얘기|이야기)\s*(대로|들)?$/.test(m[1].trim())) { say(q, '무엇을 기억할지 글로 적어 주셔야 나중에 알아볼 수 있습니다. 아직 아무것도 적지 않았습니다.\n\n예: "기억해줘: 라벨 승인 확인 먼저, 그다음 포장 도면"'); return true; }
            var tx = m[1].trim(), it = { id: 'wm' + Date.now() + Math.random().toString(36).slice(2, 5), name: tx, project: '', who: '', dir: '', kind: '', ask: '', sub: '', t: 0, added: Date.now(), alarm: '', done: false };
            try { var d = await readMem(); d.items.push(it); await writeMem(d); } catch (e3) { say(q, '⚠️ 기억 목록에 저장하지 못했습니다: ' + cut(e3 && e3.message || e3, 120)); return true; }
            F = { sel: [it], title: '기억할 일', at: Date.now(), day: dayOf(tx) }; if (F.day && F.day < t00()) F.day = 0; F.time = timeOf(tx); ask(q); var H = window._ganttQaHistory, la = H[H.length - 1]; if (la && la.role === 'ai') la.text = '🧠 기억했습니다: **' + cut(tx, 80) + '**\n\n' + la.text; if (window._renderGanttQaMessages) window._renderGanttQaMessages(); return true;
        }
        if (alive() && q.length <= 40) {                            // 칩 대신 글로 답함
            if (F.step === 'pick' && LIST && (m = /^([\d,\s번]+|전체|모두)\s*(알람|알림|설정)?/.exec(q)) && /\d|전체|모두/.test(m[1]) && /^(([\d,\s번]|전체|모두)+)\s*(알람|알림|설정|해|줘|로|요|\s)*$/.test(q)) return await pick(q, /전체|모두/.test(m[1]) ? '전체' : m[1]);
            if (F.sel) { if (F.step === 'ok' && /^(응|네|예|등록|좋아|그래|ok)/i.test(q)) { await register(q); return true; } if (/^(그만|취소|아니|괜찮)/.test(q)) { drop(); say(q, '알겠습니다. 알람은 설정하지 않았습니다.'); return true; } if (F.step !== 'ok' && answer(q, q, true)) return true; }
            else if (F.step === 'pick' && /^(괜찮|아니|그만|취소)/.test(q)) { drop(); say(q, '알겠습니다.'); return true; }
        }
        if (F && !alive()) drop();
        var pz = partyIn(q), dr2 = dirIn(q), team = /우리\s*팀|팀\s*전체|팀원/.test(q), bad = /밤\s*사이|간밤|퇴근|승인\S*\s*(을|를|이)?\s*기다|써\s*줘|초안|보내\s*줘|메일\s*작성|#G\d|[A-Z]{3,}-\d|jira|지라|몇\s*시|구매\s*오더/i.test(q), W = extraOf(q);
        if (pjWait(q)) bad = true;      // "고객 답만 기다리는 프로젝트" 는 프로젝트별 집계(js/109 _qaCustPending)
        if (/[A-Za-z]{3,}/.test(q) && !/업무/.test(q)) bad = true;      // "KGI 고객이 요청한 거" 는 프로젝트 질문(js/109)
        if (!bad && q.length <= 50 && ((pz && dr2 && /업무|일|거|것|목록|현황|요청|보여|정리|기다/.test(q)))) {
            var C = await window._workReqCollect(team ? 'team' : 'mine'), all = /전부|모두|답\s*온|전체\s*보/.test(q); askWhich(q, listText(pz, dr2, narrow(C[pz][dr2], W), all, C.scope, dr2 === 'in' && !W.length ? C[pz].skip : 0, W) + (dr2 === 'in' && C[pz].cc ? '\n\n' + (team ? '우리 팀이' : '내가') + ' **참조(CC)로만** 받은 ' + KIND[pz] + ' 요청 메일 ' + C[pz].cc + '건은 세지 않았습니다.' + (team ? '' : ' 팀 전체로 보려면 "' + KIND[pz].split('·')[0] + '에서 우리 팀이 요청받은 업무" 라고 물어보세요.') : '')); LIST.items = LIST.items.map(function (x) { return Object.assign({ dir: dr2, kind: pz }, x); }); return true;
        }
        if (!bad && q.length <= 40 && (/(요청|부탁)\s*(한|받은)?\s*(업무|일|거|것)?\s*(관리|챙겨|정리|현황|모아)/.test(q) && !/[A-Za-z]{3,}|[가-힣]{3}(책임|매니저|팀장|이|가)\s/.test(q) || /(업무|일)\s*(좀\s*)?(챙겨|관리해|기억해|대신\s*(기억|관리))\s*(줘|주)/.test(q) || /^(업무\s*비서|요청\s*업무|요청\s*현황)/.test(q))) {
            drop(); var C2 = await window._workReqCollect(team ? 'team' : 'mine'), n2 = function (z, d) { var L = C2[z][d]; return L.filter(function (x) { return !x.done; }).length + ' / ' + L.length; };
            say(q, '🧠 **' + (team ? '우리 팀' : '내') + ' 요청 업무** — 최근 ' + P.days + '일 (답이 없는 것 / 전체)\n\n| 상대 | 📤 요청한 업무 | 📥 요청받은 업무 |\n|---|---|---|\n' + Object.keys(KIND).map(function (z) { return '| ' + KIND[z] + ' | ' + n2(z, 'out') + ' | ' + n2(z, 'in') + ' |'; }).join('\n') + NOTE + '\n\n어느 것을 볼까요? 목록에서 알람까지 걸어 드립니다.', menuChips(C2)); return true;
        }
        return false;
    };
    async function pick(user, spec) {
        if (!LIST || !LIST.items.length) { say(user, '먼저 목록을 불러 주세요.', menuChips()); return true; } var S = /전체/.test(spec) ? LIST.items.slice() : (spec.match(/\d+/g) || []).map(function (n) { return LIST.items[n - 1]; }).filter(Boolean); if (!S.length) { say(user, '그 번호가 목록에 없습니다. 1~' + LIST.items.length + '번에서 골라 주세요.'); return true; }
        F = { sel: S, title: LIST.title, at: Date.now(), ruleId: LIST.mem && S.length === 1 && S[0].ruleId || '' }; ask(user); return true;
    }
    /** 지금 묻는 칸의 답만 받는다. 못 알아들으면 — 칩이면 다시 묻고, 글이면 원래 길로 넘긴다 */
    function answer(user, v, soft) {
        var ok = false, x; if (F.step === 'day') { x = dayOf(v); if (x && x >= t00()) { F.day = x; ok = true; var t = timeOf(v); if (t) F.time = t; } } else if (F.step === 'time') { x = timeOf(v); if (x) { F.time = x; ok = true; } } else if (F.step === 'rep') { x = repeatOf(v); if (x) { F.rep = x; ok = true; } } else if (F.step === 'until') { x = untilOf(v); if (x) { F.until = x; ok = true; } }
        if (!ok && soft) return false; if (ok) ask(user); else say(user, '잘 알아듣지 못했습니다. 칩에서 골라 주시거나 다시 적어 주세요.'); return true;
    }
    /** js/109 가 나중에 더 바깥을 감싸므로, 내 질문이면 거기서 먼저 넘겨받는다 */
    window._workMemMine = function (q) { q = String(q || '').trim(); return /^⏰/.test(q) || !!(q.length <= 50 && partyIn(q) && dirIn(q) && !pjWait(q) && !/밤\s*사이|간밤|퇴근|승인\S*\s*(을|를|이)?\s*기다|써\s*줘|초안|#G|[A-Z]{3,}-\d/.test(q) && !(/[A-Za-z]{3,}/.test(q) && !/업무/.test(q))); };
    window._workMemState = function () { return { F: F, LIST: LIST }; };

    (function wrap() {
        var orig = window.sendGanttQaMessage; if (!orig) { setTimeout(wrap, 400); return; } if (orig._workMem) return;
        var w = async function () { var i = inp(), q = i ? i.value.trim() : '', done = false; try { done = await window._workMemHandle(q); } catch (e) { done = false; if (window._issueLog) { try { window._issueLog('work-memory-fail', String(e && e.message || e)); } catch (e2) { /* 무시 */ } } } if (done) return; return orig.apply(this, arguments); };
        w._workMem = true; Object.keys(orig).forEach(function (k) { if (!(k in w)) w[k] = orig[k]; }); window.sendGanttQaMessage = w;
    })();
})();
