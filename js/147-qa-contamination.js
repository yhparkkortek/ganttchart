// js/147-qa-contamination.js
// 🧫 [2026-12-28 사용자 요청 "메일을 아무리 잘 분리해도 완전히 안전하지 않으니, AI 문답 분석할 때 오염을 찾아 재배치·제거"]
//  프로젝트에 잘못 들어온 메일을 **코드가**(AI 0회) 찾는다. 판정 근거는 셋뿐 — ① 제목의 고유 모델명·관리번호(js/74 판정기, 본문은 안 봄)
//  ② 오간 주소의 고객사 ③ 같은 제목 스레드가 쌓인 곳. 본문 낱말로는 판정하지 않는다(js/100 사고: 본문 근거 44건이 틀렸다).
//  '확실' 은 두 근거가 겹칠 때만 — 문답 분석에서 빼고(질문이 그 프로젝트일 때), '의심' 은 알리기만 한다.
//  고치는 것은 사람이 누를 때만: [옮기기](먼저 저쪽에 넣고 성공한 뒤 뺌) · [빼기] · [여기 맞음](기억 + js/74 배치 기록에 사람 확인).
//  행을 고치는 건 **지금 열린 프로젝트만**. 되돌리기: Ctrl+Z 또는 카드의 [↩ 되돌리기]. 끄기: localStorage gantt_qa_contam_off=1
(function () {
    'use strict';
    var T = function (ko, en) { return (window._t ? window._t(ko, en) : ko); };
    var C = window.QA_CONTAM = window.QA_CONTAM || {
        offKey: 'gantt_qa_contam_off',
        ask: /(섞인|섞여|오염|잘못\s*(들어|온|배치|분류)|다른\s*프로젝트).{0,12}(메일|업무)|(메일|업무).{0,8}(오염|잘못\s*(들어|온|배치|분류))/,
        allAsk: /전체|모든|다\s*찾|프로젝트\s*별/,
        listMax: 8,                         // 카드에 보이는 줄
        // '의심' 순서 — 2026-12-28 원문 40건: 주소 5/5 · 제목+같은 제목 8/9 · 제목 11/14 · 같은 제목이 다른 곳에 있다는 것뿐 1~2/12
        doubtRank: { R: -0.5, A: 0, W: 0.5, ST: 1, S: 2, B: 3, T: 4 },   // R = 배치 근거가 흔한 낱말(40건 가운데 확실 36·애매 3·틀림 1)
        fold: [],                           // 접어 두는 의심
        // 2026-12-28 원문 대조(C-124·130·151): 다른 고객 주소 8/8 → 확실 · 같은 제목이 다른 곳에 있다는 것뿐 1~2/14 → 보이지 않음
        promote: ['A'], hide: ['T'],
        strongBases: ['identifier', 'common_identifier', 'name_size'],
        strongNum: /^(50\d{4}|1\d{6})$/,   // 제품 관리번호·고객 PN(자재 코드 30xxxx 등은 여러 제품이 같이 쓴다)
        nameMin: 7,                          // 제품 이름이 이만큼 길어야 통째 일치를 믿는다
        ownMin: 3,
        candMax: 3,                         // 옮길 곳을 모를 때 보이는 후보 수
        ownShare: 0.5,                      // 고객사 칸으로 알 수 없는 프로젝트에서 그 고객 주소가 이 비율 이상이면 제 고객
        // 섞인 메일 안내는 프로젝트 상황을 분석한 답 뒤에만 — 일 시키는 말(초안·답장·기안·예약·찾기 …) 뒤엔 안 붙인다
        noteAsk: /상황|현황|정리|요약|분석|이슈|리스크|위험|진행|지연|막힌|점검|원인|대책|히스토리|이력|알려|어때|어떻게|왜|남은/,
        noteNot: /써\s*(줘|주|드)|작성|초안|답장|회신\s*(써|보내)|메일\s*(로\s*)?(써|보내)|보내\s*줘|기안|결재|상신|예약|등록|알람|추가|삭제|바꿔|수정|찾아|열어|보관함|일일|회의록|번역/,
        noteMin: 200,                       // 이보다 짧은 답(못 찾음·되묻기)엔 안 붙인다
        threadMin: 2,                       // 같은 제목이 다른 곳에 이만큼 있고 여기엔 이것뿐
        // 팀 공통 일(월간 정리·마감자료·달력·실적 갱신 …) — 의심이면 한 제품으로 보내라고 하지 않는다(보관함으로만). 제품 여러 곳에 퍼져 있다는 것은 단서가 아니다(한 제품 메일도 그렇다)
        teamWords: /월간|주간\s*(업무|보고|회의)|마감\s*자료|과제\s*(실적|현황)|경영\s*계획|정리\s*대상|업데이트\s*요청|calendar|달력|회의록|weekly|roadmap|list\s*(요청|정리)|리스트\s*(요청|정리)/i,
        // 2026-12-31: 넓은 메일 키워드(Slim·Narrow·1500R…)로 들어온 옛 배치 — 지금 판정기는 안 쓰지만 이미 들어온 것이 남는다.
        // 제목에 이 프로젝트의 넓은 키워드가 있고, 제목·본문 어디에도 이 프로젝트 이름·번호가 없을 때(같은 제목 줄기에도 없을 때)
        // 제목이 다른 고객을 부르면 '확실', 모양을 말하는 낱말뿐이면 '의심'까지만(2026-12-31 원문 대조: 같은 패널을 두 프로젝트가 같이 본다).
        shapeWords: /^(c\s*)?(slim|narrow|curved|flat|\d{3,4}r)$/i,
        notName: /^(mvd|tvd|tpr|lcm|main|topper|btn|button|display|monitor)$/,
        minutes: /meeting\s*(note|minutes)|minutes|회의록/i,
        panelNo: /\b[A-Z]{1,3}\d{3}[A-Z]{3}\d{0,2}/g,   // 패널·부품 번호(P550QAR01, DV550QUB …)
        keepKey: 'gantt_qa_contam_keep_v1', // [여기 맞음] 기억
        logKey: 'gantt_qa_contam_log_v1',   // 옮김·뺌 기록(되돌리기)
        keepMax: 800, logMax: 100, cacheMs: 300000
    };
    var off = function () { try { return localStorage.getItem(C.offKey) === '1'; } catch (e) { return false; } };
    var load = function (k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } };
    var store = function (k, v, max) { try { localStorage.setItem(k, JSON.stringify(v.slice(-max))); } catch (e) { /* 꽉 참 */ } };
    var norm = function (s) { return String(s || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, ''); };
    var subjKey = function (s) { return norm(String(s || '').replace(/^\s*((re|fw|fwd|回复|答复|转发|답장|회신|전달)\s*(\[\d+\])?\s*[:：]\s*)+/ig, '')); };
    var mkey = function (mr) { return (window.mailKeyOf ? window.mailKeyOf(mr || {}) : '') || ('s:' + subjKey(mr && mr.subject) + '|' + String((mr && mr.date) || '').slice(0, 16)); };
    var rootOf = function (c) { return norm(String((c && c.customer) || '').split('>')[0]); };
    var alpha = function (r) { var m = /^[a-z]{3,}/.exec(r || ''); return m ? m[0] : ''; };   // 고객사 칸 앞의 영문 낱말
    var bare = function (f) { return String(f || '').replace(/\.json$/i, ''); };
    var nameOfRow = function (row) { var v = ''; ['_origT4', '_origT3', '_origT2', '_origT1', '_origDev'].some(function (f) { var x = String(row[f] || '').trim(); if (x) { v = x; return true; } return false; }); return v.replace(/\s*＊AI📧\s*$/, ''); };
    var fileNameOf = function (c) { return bare(c && (c.file_name || c.model)); };

    async function candidates() {
        var cands = [];
        try { cands = (await window._msLoadProjectIndex()) || []; if (window._msFilterCandidateProjects) cands = window._msFilterCandidateProjects(cands); } catch (e) { cands = []; }
        return cands.filter(function (c) { return c && c.drive_file_id; });
    }

    /** 판정에 필요한 것 — 후보, 고객 낱말, 같은 제목 메일이 쌓인 곳, 사람이 이리 넣은 메일 */
    /** 지금 규칙으로는 근거가 아닌 낱말로 들어간 배치와, 그것만 뿌리인 같은 제목을 따라 들어간 배치 — {메일열쇠|fid: 'stale'|'follow'} */
    function deadRoots(cands) {
        var out = {}, stale = window._mailRouteRootStale;
        if (!stale || !window._mailRoutes) return out;
        var E = window._mailRoutes().filter(function (e) { return e && e.type === 'placed'; }), bad = {}, good = {};
        var follows = function (e) { return /thread$/.test(String((e.routing || {}).basis || '')); };
        E.forEach(function (e) { var k = e.subj + '|' + e.fid; if (stale(e, cands)) bad[k] = 1; else if (!follows(e)) good[k] = 1; });
        E.forEach(function (e) {
            if (!e.key || e.how === 'human') return;
            var k = e.subj + '|' + e.fid, s = stale(e, cands);
            if (s || (follows(e) && bad[k] && !good[k])) out[e.key + '|' + e.fid] = s ? 'stale' : 'follow';
        });
        // 배치 기록이 없는 같은 줄기의 메일도 뿌리가 무효면 따라온 것으로 본다(사람이 넣은 줄기는 good 이라 빠진다)
        var rec = {}; E.forEach(function (e) { rec[e.key + '|' + e.fid] = 1; });
        E.forEach(function (e) { var k = e.subj + '|' + e.fid; if (e.s && bad[k] && !good[k]) out['s:' + subjKey(e.s) + '|' + e.fid] = 'follow'; });
        out.recorded = rec;
        return out;
    }

    async function context(srcs) {
        var cands = await candidates();
        var catchAll = function (c) { return !!(window._mailRouteIsCatchAll && window._mailRouteIsCatchAll(c)); };
        var tokens = {};
        cands.forEach(function (c) { var a = alpha(rootOf(c)); if (a && a !== 'kortek' && !catchAll(c)) tokens[a] = 1; });
        var byFile = {}, byFid = {};
        cands.forEach(function (c) { byFile[bare(c.file_name)] = c; byFid[c.drive_file_id] = c; });
        var candOf = function (s) { return s.open ? byFid[String(window.currentDriveFileId || '')] || byFile[s.file] : (byFid[s.fid] || byFile[s.file]); };
        var addrs = {};     // 바깥 주소 → {fid: 통 수} — 옮길 곳을 모를 때 후보를 고르는 근거
        (srcs || []).forEach(function (s) {
            var c = candOf(s); if (!c || catchAll(c)) return;
            (s.gd || []).forEach(function (r) {
                var m = r && r._mailRaw; if (!m || m.approval) return;
                external(m).forEach(function (a) { var o = addrs[a] = addrs[a] || {}; o[c.drive_file_id] = (o[c.drive_file_id] || 0) + 1; });
            });
        });
        var shares = {};
        (srcs || []).forEach(function (s) {
            var c = candOf(s); if (!c) return;
            var n = 0, hit = {};
            (s.gd || []).forEach(function (r) {
                var m = r && r._mailRaw; if (!m || m.approval) return;
                var d = ([m.sender, m.to, m.cc].join(' ').toLowerCase().match(/@[\w.-]+/g) || []).filter(function (x) { return x.indexOf('kortek') < 0; }).join(' ');
                if (!d) return; n++;
                Object.keys(tokens).forEach(function (t) { if (d.indexOf(t) >= 0) hit[t] = (hit[t] || 0) + 1; });
            });
            Object.keys(hit).forEach(function (t) { hit[t] /= n; });
            if (n < C.ownMin) return;   // 몇 통 안 되면 비율이 뜻이 없다
            shares[c.drive_file_id] = hit;
        });
        var threads = {}, keys = {};     // 제목열쇠 → {fid: {메일열쇠:1}} · 메일열쇠 → {fid:1}
        (srcs || []).forEach(function (s) {
            var c = candOf(s); if (!c) return;
            (s.gd || []).forEach(function (r) {
                var m = r && r._mailRaw; if (!m || m.approval) return;
                var k = subjKey(m.subject), mk = mkey(m), fid = c.drive_file_id;
                (keys[mk] = keys[mk] || {})[fid] = 1;
                if (k.length >= 8) { var t = threads[k] = threads[k] || {}; (t[fid] = t[fid] || {})[mk] = 1; }
            });
        });
        if (window._mailRoutesReload) { try { await window._mailRoutesReload(); } catch (e) { /* 기록 없이 */ } }
        var humanHere = {};
        (window._mailRoutes ? window._mailRoutes() : []).forEach(function (e) {
            if (!e) return;
            var f = e.type === 'placed' && e.how === 'human' ? e.fid : (e.type === 'correct' ? e.toFid : '');
            if (!f) return;
            if (e.key) humanHere[e.key + '|' + f] = 1;
            if (e.s) humanHere['s:' + subjKey(e.s) + '|' + f] = 1;
        });
        var dead = deadRoots(cands);
        var keep = {}; load(C.keepKey).forEach(function (x) { keep[x] = 1; });
        var gdByFid = {};
        (srcs || []).forEach(function (s) { var c = candOf(s); if (c) gdByFid[c.drive_file_id] = s.gd || []; });
        return { gdByFid: gdByFid, broad: {}, cands: cands, dead: dead, addrs: addrs, shares: shares, tokens: Object.keys(tokens), candOf: candOf, threads: threads, keys: keys, humanHere: humanHere, keep: keep, catchAll: catchAll, byFid: byFid, memo: {} };
    }

    var external = function (m) { return ([m.sender, m.to, m.cc].join(' ').toLowerCase().match(/[\w.+-]+@[\w.-]+/g) || []).filter(function (a, i, L) { return a.indexOf('kortek') < 0 && L.indexOf(a) === i; }); };

    /** 옮길 곳을 모를 때 — 같은 바깥 주소와 메일이 많이 오간, 그 고객의 다른 프로젝트 */
    function nearby(ctx, mr, me, other) {
        var n = {};
        external(mr).forEach(function (a) { var o = (ctx.addrs || {})[a] || {}; Object.keys(o).forEach(function (f) { n[f] = (n[f] || 0) + o[f]; }); });
        return Object.keys(n).filter(function (f) {
            var c = ctx.byFid[f], r = c && alpha(rootOf(c));
            return c && f !== me.drive_file_id && r && other.some(function (t) { return t.indexOf(r) === 0 || r.indexOf(t) === 0; });
        }).sort(function (a, b) { return n[b] - n[a]; }).slice(0, C.candMax).map(function (f) { return fileNameOf(ctx.byFid[f]); });
    }

    function addressOf(ctx, mr, me) {
        var text = [mr.sender, mr.to, mr.cc].join(' ').toLowerCase();
        var doms = (text.match(/@[\w.-]+/g) || []).filter(function (d) { return d.indexOf('kortek') < 0; }).join(' ');
        var mine = alpha(rootOf(me)), own = false, other = [];
        // 프로젝트 이름·메일 키워드에 그 낱말이 있으면 그 고객과도 일하는 프로젝트다
        var self = norm([me.customer, me.model, me.file_name].concat(me.keywords || []).join(' '));
        ctx.tokens.forEach(function (t) {
            if (doms.indexOf(t) < 0) return;
            if ((mine && (t.indexOf(mine) === 0 || mine.indexOf(t) === 0)) || self.indexOf(t) >= 0) own = true; else other.push(t);
        });
        // 고객사 칸이 비었거나 그 낱말이 제 메일 주소에 한 번도 안 나오면(칸에 코드만 적음) 바깥 주소 가운데 많은 쪽이 그 고객이다
        var sh = (ctx.shares || {})[me.drive_file_id] || {};
        var seen = mine && Object.keys(sh).some(function (t) { return t.indexOf(mine) === 0 || mine.indexOf(t) === 0; });
        if (!seen && other.some(function (t) { return sh[t] >= C.ownShare; })) { own = true; other = []; }
        return { own: own, other: other };
    }

    /** JIRA 알림 제목의 이슈 키가 딱 한 프로젝트에만 등록돼 있으면 그 프로젝트 */
    function jiraOwner(subject, cands) {
        var m = /jira/i.test(subject) && /\(([A-Z]{3,10})-\d+\)/.exec(subject);
        if (!m) return null;
        var k = m[1].toLowerCase(), o = cands.filter(function (c) { return (c.keywords || []).some(function (x) { return String(x).toLowerCase() === k; }); });
        return o.length === 1 ? o[0] : null;
    }

    /** 제목에 c 의 제품 번호(관리번호·고객 PN)나 제품 이름이 통째로 있나 — other 도 같이 가진 말은 안 센다 */
    function inSubject(subject, c, other) {
        var s = norm(subject), has = function (x, v) { return (x.keywords || []).some(function (k) { return String(k).replace(/\D/g, '') === v; }); };
        var nums = (String(subject).match(/(?<!\d)\d{6,7}(?!\d)/g) || []).filter(function (n) { return C.strongNum.test(n) && has(c, n) && !has(other, n); });
        if (nums.length) return true;
        var o = norm([other.model, other.customer].concat(other.keywords || []).join(' '));
        var names = [c.model].concat(String(c.customer || '').split('>').slice(1)).map(norm).filter(function (n) { return n.length >= C.nameMin && o.indexOf(n) < 0; });
        return names.some(function (n) { return s.indexOf(n) >= 0; });
    }

    function judge(mail, cands) { try { return window.mailRouteJudge(mail, cands, null); } catch (e) { return null; } }
    var baseOf = function (j) { return String((j && j.basis) || '').replace(/^subject_/, ''); };

    /** 프로젝트의 넓은 키워드(그 낱말만으론 판정기가 안 고르는 것)와, 그 프로젝트를 부르는 말 — 처음 한 번 */
    function broadOf(ctx, me) {
        var b = ctx.broad[me.drive_file_id];
        if (b) return b;
        var loose = [], own = [];
        (me.keywords || []).forEach(function (k) {
            var t = String(k || '').trim(); if (t.length < 2) return;
            var j = judge({ subject: t, sender: '', body: '', refs: [], noThread: true }, [me]);
            if (j && j.decision === 'auto' && C.strongBases.indexOf(baseOf(j)) >= 0) own.push(t); else loose.push(t);
        });
        bare(me.file_name).replace(/_[\d.]+$/, '').split(/[_\s>()\[\]'"-]+/).concat(String(me.customer || '').split('>'), [me.model]).forEach(function (w) { own.push(w); });
        own = own.map(norm).filter(function (w) { return w.length >= 3 && !/^(\d{1,3}|x+)$/.test(w) && !C.notName.test(w); });
        b = ctx.broad[me.drive_file_id] = { loose: loose, own: own, threads: null };
        // 짧은 영문 이름(kgp 등)은 낱말 첫머리에서만 — 붙여 놓고 찾으면 낱말 사이가 우연히 이어진다
        b.claims = function (m) {
            var raw = String(m.subject || '') + ' ' + String(m.body2000 || ''), t = norm(raw);
            return b.own.some(function (w) { return /^[a-z]{1,4}$/.test(w) ? new RegExp('(^|[^a-z])' + w, 'i').test(raw) : t.indexOf(w) >= 0; });
        };
        return b;
    }
    /** 넓은 키워드로 들어온 것 — 걸린 낱말, 아니면 '' */
    function broadHit(ctx, me, mr, otherNamed) {
        var b = broadOf(ctx, me), subject = String(mr.subject || '');
        var hit = b.loose.filter(function (k) {
            var head = /^\d{3,4}r$/i.test(k) ? '(^|[^a-z0-9]|(^|[^a-z0-9])c)' : '(^|[^a-z0-9])';   // C1500R = 곡률 1500R
            return (otherNamed || C.shapeWords.test(k)) && new RegExp(head + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9])', 'i').test(subject);
        })[0];
        if (!hit || C.teamWords.test(subject) || C.minutes.test(subject) || b.claims(mr)) return '';   // 회의록은 여러 제품을 같이 적는다
        if (!b.threads) {
            b.threads = {};
            (ctx.gdByFid[me.drive_file_id] || []).forEach(function (r) { var m = r && r._mailRaw; if (m && b.claims(m)) b.threads[subjKey(m.subject)] = 1; });
        }
        return b.threads[subjKey(subject)] ? '' : hit;
    }

    /** 이 메일의 패널·부품 번호 가운데 이 프로젝트 이름이 분명한 다른 메일에도 있는 것 — 두 곳이 같이 보는 부품 */
    function sharedPart(ctx, me, mr) {
        var b = broadOf(ctx, me), up = function (m) { return (String(m.subject || '') + ' ' + String(m.body2000 || '')).toUpperCase().match(C.panelNo) || []; };
        if (!b.parts) {
            b.parts = {};
            (ctx.gdByFid[me.drive_file_id] || []).forEach(function (r) { var m = r && r._mailRaw; if (m && b.claims(m)) up(m).forEach(function (p) { b.parts[p] = 1; }); });
        }
        return up(mr).filter(function (p) { return b.parts[p]; })[0] || '';
    }

    /** 행 하나의 판정 — null = 문제 없음, {level:'sure'|'doubt', to, why[]} */
    function verdict(ctx, me, mr) {
        var fid = me.drive_file_id, mk = mkey(mr), sk = subjKey(mr.subject);
        if (ctx.keep[mk + '|' + fid] || ctx.keep['s:' + sk + '|' + fid]) return null;
        if (ctx.humanHere[mk + '|' + fid] || ctx.humanHere['s:' + sk + '|' + fid]) return null;
        var mail = { subject: String(mr.subject || ''), sender: String(mr.sender || ''), body: '', refs: [], noThread: true };
        var mm = ctx.memo[fid + '|' + mail.subject + '|' + mail.sender];
        if (mm === undefined) {
            var j = judge(mail, ctx.cands), to = [], here = false;
            if (j && j.decision === 'auto' && j.target) {
                var all = [j.target].concat(j.extra || []);
                here = all.some(function (t) { return t.drive_file_id === fid; });
                if (!here && C.strongBases.indexOf(baseOf(j)) >= 0) { to = all; }
            }
            // 이 프로젝트만 놓고 봐도 제목에 이 프로젝트의 고유 단서가 있나 / 가족(고객·제품군) 말이라도 있나
            var alone = judge(mail, [me]);
            var meId = !!(alone && alone.decision === 'auto' && C.strongBases.indexOf(baseOf(alone)) >= 0);
            var meAny = !!(alone && alone.decision === 'auto');
            mm = ctx.memo[fid + '|' + mail.subject + '|' + mail.sender] = { j: j, to: to, here: here, meId: meId, meAny: meAny };
        }
        if (mm.here || mm.meId) return null;
        var ad = addressOf(ctx, mr, me);
        var th = ctx.threads[sk] || {};
        var hereN = Object.keys(th[fid] || {}).filter(function (x) { return x !== mk; }).length;
        var elseFid = '', elseN = 0;
        Object.keys(th).forEach(function (f) { if (f === fid) return; var n = Object.keys(th[f]).filter(function (x) { return x !== mk; }).length; if (n > elseN) { elseN = n; elseFid = f; } });
        var to0 = mm.to[0] || null;
        var why = [], level = '';
        var toRoot = to0 ? alpha(rootOf(to0)) : '';
        var addrFor = !!(to0 && toRoot && ad.other.some(function (t) { return t.indexOf(toRoot) === 0 || toRoot.indexOf(t) === 0; }));
        var subjNamesCust = ad.other.filter(function (t) { return norm(mr.subject).indexOf(t) >= 0; });
        // 제목에 저쪽의 제품 번호나 이름이 통째로 있고, 이 프로젝트의 것은 하나도 없다
        var strong = !!(to0 && inSubject(mr.subject, to0, me) && !inSubject(mr.subject, me, to0));
        // 본문(이번에 쓴 글)에 이 프로젝트의 번호·이름이 있으면 두 곳을 같이 다루는 메일일 수 있다 — 확실에서 의심으로 **낮추기만** 한다
        var own = window._qaMailOwn ? String(window._qaMailOwn(mr.body2000 || '') || '') : String(mr.body2000 || '').slice(0, 600);
        var alsoBody = !!(to0 && inSubject(own, me, to0));
        if (to0) why.push(T('제목이 ', 'subject points to ') + fileNameOf(to0) + T(' 를 가리킴(', ' (') + String(mm.j.reason || '').replace(/^제목:\s*/, '').replace(/^식별자 일치[^:]*:\s*/, '') + ')');
        if (ad.other.length && !ad.own) why.push(T('주고받은 주소가 ', 'addresses belong to ') + ad.other.join('·').toUpperCase() + T(' 쪽', ''));
        if (elseN >= C.threadMin && !hereN) why.push(T('같은 제목 메일 ', 'same-subject mails: ') + elseN + T('통이 ', ' in ') + fileNameOf(ctx.byFid[elseFid]) + T(' 에 있고 여기엔 이것뿐', ', only this one here'));

        if (to0 && !ad.own && addrFor) level = 'sure';                                  // 제목 + 주소
        else if (to0 && !ad.own && strong) level = 'sure';                               // 제목의 저쪽 제품 번호·이름
        else if (!ad.own && ad.other.length === 1 && subjNamesCust.length && !mm.meAny) { level = 'sure'; }   // 주소 + 제목의 고객 이름
        else if (to0 && !ad.own) level = 'doubt';
        else if (!ad.own && ad.other.length && !mm.meAny) level = 'doubt';
        else if (elseN >= C.threadMin && !hereN && !ad.own && !mm.meAny) level = 'doubt';
        var jo = jiraOwner(String(mr.subject || ''), ctx.cands);
        if (jo && jo.drive_file_id !== fid) {
            to0 = jo; level = 'sure'; alsoBody = !!inSubject(own, me, jo);
            why.unshift(T('JIRA 이슈 키가 ', 'JIRA issue belongs to ') + fileNameOf(jo) + T(' 에만 등록된 것', ''));
        }
        // 공통 건(회의록·roadmap 등)은 여러 프로젝트에 같이 두는 것이 정상 — 남의 고객 주소가 아니면 의심으로 띄우지 않는다
        if (level === 'doubt' && !(ad.other.length && !ad.own) && window._mailRouteIsCommonSubject && window._mailRouteIsCommonSubject(mr.subject)) level = '';
        if (level === 'sure' && alsoBody) { level = 'doubt'; why.push(T('본문엔 이 프로젝트 것도 적혀 있음', 'this project is also mentioned in the body')); }
        var D0 = ctx.dead || {}, dead = D0[mk + '|' + fid] || ((D0.recorded || {})[mk + '|' + fid] ? '' : D0['s:' + sk + '|' + fid]);
        if (dead && level !== 'sure' && !inSubject(mr.subject, me, to0 || {})) {
            level = 'doubt';
            why.unshift(dead === 'stale' ? T('들어올 때 근거가 흔한 낱말이었고 지금 규칙으로는 이 프로젝트 것이 아님', 'placed on a generic word') : T('흔한 낱말로 잘못 들어간 같은 제목을 따라 들어옴', 'followed a wrongly placed thread'));
        } else dead = '';
        var wide = '';
        if (level !== 'sure' && !mm.meAny) {
            var mine0 = alpha(rootOf(me)), named = !ad.own && ctx.tokens.some(function (t) { return norm(mr.subject).indexOf(t) >= 0 && !(mine0 && (t.indexOf(mine0) === 0 || mine0.indexOf(t) === 0)) && broadOf(ctx, me).own.join(' ').indexOf(t) < 0; });
            wide = broadHit(ctx, me, mr, named);
            if (wide && named) { level = 'sure'; why.unshift(T('제목이 다른 고객을 부르고 ‘' + wide + '’ 은 넓은 말 — 이 프로젝트 이름·번호는 어디에도 없음', 'subject names another customer; came in on the broad word "' + wide + '"')); }
            else if (wide) {
                var part = sharedPart(ctx, me, mr);
                level = 'doubt';
                why.unshift(part ? T('패널 번호 ' + part + ' 가 이 프로젝트 메일에도 있음 — 여러 곳에 걸친 것 같음', 'part ' + part + ' also appears in this project — likely shared')
                    : T('‘' + wide + '’ 은 모양을 말하는 넓은 말이고 이 프로젝트 이름·번호는 없음 — 다른 근거는 없음', 'only the broad shape word "' + wide + '"'));
            }
        }
        if (!level) return null;
        // 넓은 말로 걸린 것은 제목이 한 프로젝트를 가리킬 때만 옮길 곳을 권한다
        var target = to0 || (!wide && elseN >= C.threadMin && !hereN ? ctx.byFid[elseFid] : null);
        if (target && ctx.catchAll(target)) target = null;
        var bySubject = !!to0, byThread = elseN >= C.threadMin && !hereN;
        var team = level === 'doubt' && C.teamWords.test(String(mr.subject || '')) && !inSubject(mr.subject, target || {}, me);
        if (team) { target = null; why.push(T('팀 공통 일로 보여 옮길 곳은 정하지 않음', 'team-wide mail — no destination suggested')); }
        var kind = wide ? 'W' : dead ? 'R' :alsoBody && level === 'doubt' && bySubject ? 'B' : bySubject ? (byThread ? 'ST' : 'S') : (ad.other.length && !ad.own) ? 'A' : 'T';
        if (level === 'doubt' && C.hide.indexOf(kind) >= 0) return null;
        if (level === 'doubt' && !team && C.promote.indexOf(kind) >= 0) level = 'sure';
        return { level: level, kind: kind, to: target, cands: !team && !target && !ad.own && ad.other.length ? nearby(ctx, mr, me, ad.other) : [], why: why, alsoThere: !!(target && (ctx.keys[mk] || {})[target.drive_file_id]) };
    }

    var order = function (f) { return f.level === 'sure' ? -1 : C.doubtRank[f.kind] === undefined ? 9 : C.doubtRank[f.kind]; };
    var folded = function (f) { return f.level !== 'sure' && C.fold.indexOf(f.kind) >= 0; };

    /** srcs 중 names(파일 이름, 없으면 전부)를 훑는다 — 읽기만 */
    async function scan(srcs, names, ctx0) {
        var ctx = ctx0 || await context(srcs);
        var out = [], looked = 0, byMail = {};
        (srcs || []).forEach(function (s) {
            if (names && names.indexOf(s.file) < 0) return;
            var me = ctx.candOf(s); if (!me || ctx.catchAll(me)) return;
            (s.gd || []).forEach(function (r, i) {
                var m = r && r._mailRaw; if (!m || m.approval || !m.subject) return;
                looked++;
                var v = verdict(ctx, me, m); if (!v) return;
                var gk = s.file + '|' + mkey(m);
                if (byMail[gk]) { byMail[gk].ats.push(i); byMail[gk].n++; return; }   // 같은 메일에서 나온 업무는 한 건으로
                out.push(byMail[gk] = { row: r, at: i, ats: [i], n: 1, src: s.file, fid: me.drive_file_id, open: !!s.open, key: mkey(m), subject: m.subject, date: m.date, sender: m.sender, to: m.to, cc: m.cc,
                           level: v.level, kind: v.kind, toFid: v.to ? v.to.drive_file_id : '', toName: v.to ? fileNameOf(v.to) : '', toFile: v.to ? v.to.file_name : '', why: v.why, cands: v.cands, alsoThere: v.alsoThere, task: nameOfRow(r) });
            });
        });
        out.sort(function (a, b) { return order(a) - order(b) || String(b.date || '').localeCompare(String(a.date || '')); });
        return { found: out, looked: looked, ctx: ctx };
    }
    window._qaContamScan = scan;

    /** 진행 중 프로젝트 전체 미리보기(쓰기 0) */
    window.qaContamPreview = async function () {
        var g = await window._qaAllSourcesFor('모든 프로젝트 업무');
        return scan(g.srcs, null);
    };

    // ── 문답 분석에서 빼기 ─────────────────────────────────────────────────
    //  자리(#G 번호)가 밀리면 안 되므로 행을 지우지 않고 **빈 행으로 바꾼 사본**을 넘긴다. 원본 표는 건드리지 않는다.
    var _active = null;   // 지금 답하는 질문 — {found:{}}
    var _scanCache = {};
    var _targets = [];
    function blankRow(r) { var n = []; for (var i = 0; i < r.length; i++) n.push(''); if (r._level !== undefined) n._level = r._level; return n; }
    async function screen(g, targets) {
        if (!g || !g.srcs || off()) return g;
        // 질문이 말한 프로젝트만 거른다. 이름이 없으면 전체 조회는 건드리지 않는다 — 거기서 빼면 그 메일이 어디에서도 안 보인다
        var names = targets.length ? targets : (g.all ? [] : g.srcs.map(function (s) { return s.file; }));
        var mine = g.srcs.filter(function (s) { return names.indexOf(s.file) >= 0; });
        if (!mine.length) return g;
        var ck = names.join('|') + '#' + mine.map(function (s) { return s.file + (s.gd || []).length; }).join(',');
        var r = _scanCache[ck];
        if (!r || Date.now() - r.at > C.cacheMs) {
            // 같은 질문 안에서 여러 번 불려도 판정은 한 번(약속을 담아 둔다)
            r = _scanCache[ck] = { at: Date.now(), res: (async function () {
                var all = await window._qaAllSourcesFor('모든 프로젝트 업무');   // 스레드가 어디에 쌓였는지는 전체를 봐야 안다
                return scan(mine, null, await context(all.srcs));
            })() };
        }
        var found = (await r.res).found;
        if (!found.length) return g;
        if (_active) found.forEach(function (f) { _active[f.src + '|' + f.key] = f; });
        var drop = {}; found.forEach(function (f) { if (f.level === 'sure') f.ats.forEach(function (i) { (drop[f.src] = drop[f.src] || []).push(i); }); });
        if (!Object.keys(drop).length) return g;
        return Object.assign({}, g, { srcs: g.srcs.map(function (s) {
            var d = drop[s.file]; if (!d || !s.gd) return s;
            // 같은 표에는 같은 사본을 돌려준다 — 새로 만들면 답 쪽이 표를 기준으로 기억한 색인을 매번 다시 만든다(100초 넘게 걸렸다)
            var sig = d.join(','), hit = _copies.get(s.gd);
            if (!hit || hit.sig !== sig) {
                var set = {}; d.forEach(function (i) { set[i] = 1; });
                _copies.set(s.gd, hit = { sig: sig, gd: s.gd.map(function (row, i) { return set[i] ? blankRow(row) : row; }) });
            }
            return Object.assign({}, s, { gd: hit.gd });
        }) });
    }
    var _copies = new WeakMap();
    (function wrapSources(tries) {
        var orig = window._qaSourcesFor;
        if (typeof orig !== 'function') { if (tries > 0) setTimeout(function () { wrapSources(tries - 1); }, 500); return; }
        if (orig._contamWrapped) return;
        window._qaSourcesFor = async function (q) {
            var g = await orig.apply(this, arguments);
            if (!_active) return g;                           // 문답이 아닐 때(상황판 등)는 손대지 않는다
            try { return await screen(g, _targets); } catch (e) { console.warn('[섞인 메일] 판정 실패:', e && e.message); return g; }
        };
        window._qaSourcesFor._contamWrapped = true;
        if (orig._noted) window._qaSourcesFor._noted = 1;
    })(40);

    // ── 카드 ────────────────────────────────────────────────────────────────
    var BRIEF = { W: ['넓은 키워드로 들어옴', 'came in on a broad keyword'], R:['흔한 낱말로 들어옴', 'placed on a generic word'], A: ['다른 고객 주소', 'other customer address'], S: ['제목이 다른 제품', 'subject names another'], ST: ['제목·같은 제목', 'subject + thread'], B: ['본문엔 여기 것도', 'body mentions this'], T: ['같은 제목이 다른 곳', 'same subject elsewhere'] };
    var _items = {};   // id → found
    var _seq = 0;
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    function btn(label, act, id) {
        return '<button type="button" onclick="window._qaContamAct(\'' + act + '\',\'' + id + '\')" style="font-family:inherit;font-size:11px;height:22px;padding:0 9px;margin-right:4px;border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:11px;background:#fff;color:var(--ui-accent,#00707d);cursor:pointer;">' + label + '</button>';
    }
    function cardHtml(found, head) {
        var sure = found.filter(function (f) { return f.level === 'sure'; }).length;
        var h = '<div class="qa-contam" style="font-size:12.5px;line-height:1.5;"><div style="font-weight:600;margin-bottom:4px;">' + esc(head) + '</div>';
        h += '<div style="color:#888;font-size:11px;margin-bottom:6px;">' + T('확실 ', 'certain ') + sure + T('건 · 의심 ', ' · doubtful ') + (found.length - sure) + T('건 — 버튼을 누를 때만 바뀝니다', ' — nothing changes unless you press') + '</div>';
        var sid = 's' + (++_seq), S = _sets[sid] = { found: found, ids: {}, gone: {}, undo: null };
        if (found.length > 1) h += '<div data-contam-bulk="' + sid + '" style="margin-bottom:6px;">' + bulkHtml(sid) + '<!--e--></div>';
        var all = group(found), groups = all.filter(function (g) { return !g.every(folded); }), weak = all.filter(function (g) { return g.every(folded); });
        var card = function (g) {
            var id = 'c' + (++_seq), f = g[0], many = g.length > 1; _items[id] = g; S.ids[id] = 1;
            var sureN = g.filter(function (x) { return x.level === 'sure'; }).length, tasks = g.reduce(function (n, x) { return n + x.n; }, 0);
            var allThere = g.every(function (x) { return x.alsoThere; }), someThere = g.filter(function (x) { return x.alsoThere; }).length;
            var lv = sureN === g.length ? T('확실', 'certain') : sureN ? T('확실 ' + sureN + '·의심 ' + (g.length - sureN), 'certain ' + sureN + ' · doubtful ' + (g.length - sureN)) : T('의심', 'doubtful');
            // 접힌 두 줄: 제목 · 갈 곳과 짧은 까닭 + 단추. 긴 까닭은 제목 줄을 눌러 펼친다
            var brief = sureN ? '' : T.apply(null, BRIEF[f.kind] || BRIEF.T), dest = f.toName || (f.cands && f.cands.length ? T('후보 ', 'maybe ') + f.cands.join(', ') : T('옮길 곳 모름', 'destination unknown'));
            h += '<div data-contam="' + id + '" style="border-top:1px solid var(--ui-cell-line,#e5e9ef);padding:5px 0;">'
                + '<div style="display:flex;gap:5px;align-items:flex-start;"><input type="checkbox" data-contam-pick="' + id + '" style="width:14px;height:14px;margin:2px 0 0;flex:none;"><details style="flex:1;min-width:0;"><summary style="cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><b>' + lv + '</b> · ' + esc(String(f.date || '').slice(5, 10)) + ' · ' + esc(f.subject) + '</summary>'
                + '<div style="color:#555;font-size:11.5px;">' + esc(f.subject) + (many ? T(' · 같은 제목 ' + g.length + '통', ' · ' + g.length + ' mails') : '') + (tasks > 1 ? T(' · 업무 ' + tasks + '개', ' · ' + tasks + ' tasks') : '') + '<br>' + esc(f.src) + ' · ' + esc(f.why.join(' / ')) + (!f.toFid && f.cands && f.cands.length ? esc(T(' · 후보: ', ' · maybe: ') + f.cands.join(', ')) : '') + (allThere ? T(' · 저쪽에 이미 있음', ' · already there') : someThere ? T(' · ' + someThere + '통은 저쪽에 이미 있음', ' · ' + someThere + ' already there') : '') + '</div></details></div>'
                + '<div data-contam-btns style="margin-top:2px;"><span style="color:#888;font-size:11px;margin-right:6px;">' + esc(f.src) + ' → ' + esc(dest) + (many ? T(' · ' + g.length + '통', ' · ' + g.length) : '') + (brief ? ' · ' + brief : '') + (allThere ? T(' · 저쪽에 있음', ' · already there') : '') + '</span>'
                + (f.toFid ? btn(allThere ? (many ? T('모두 여기서 빼기(저쪽에 있음)', 'remove all (already there)') : T('여기서 빼기(저쪽에 있음)', 'remove (already there)')) : (many ? T('모두 옮기기', 'move all') : T('옮기기', 'move')), 'move', id) : '')
                + (sureN === g.length && f.toFid ? '' : allThere ? '' : btn(many ? T('모두 보관함으로', 'all to inbox') : T('보관함으로', 'to inbox'), 'box', id))
                + (allThere && f.toFid ? '' : btn(many ? T('모두 빼기', 'remove all') : T('빼기', 'remove'), 'remove', id)) + btn(many ? T('모두 여기 맞음', 'all belong here') : T('여기 맞음', 'belongs here'), 'keep', id) + '<!--e--></div></div>';
        };
        groups.slice(0, C.listMax).forEach(card);
        if (groups.length > C.listMax) h += '<div style="color:#888;font-size:11px;">' + T('…외 ', '… +') + (groups.length - C.listMax) + T('묶음 — 위를 처리한 뒤 "섞인 메일 찾아줘" 로 이어 보세요', ' more') + '</div>';
        if (weak.length) {
            h += '<details style="margin-top:4px;"><summary style="cursor:pointer;color:#888;font-size:11px;">' + T('근거가 약한 의심 ' + weak.length + '묶음 — 같은 제목이 다른 곳에 있다는 것뿐(대개 여러 곳이 같이 받는 메일)', weak.length + ' weak doubts') + '</summary>';
            weak.slice(0, C.listMax).forEach(card);
            h += '</details>';
        }
        return h + '</div>';
    }
    /** 같은 프로젝트의 같은 제목·같은 옮길 곳 = 한 묶음(처음 나온 순서 그대로) */
    function group(found) {
        var by = {}, out = [];
        found.forEach(function (f) { var k = f.src + '|' + (subjKey(f.subject) || f.key) + '|' + f.toFid; if (!by[k]) out.push(by[k] = []); by[k].push(f); });
        return out;
    }
    function say(text, raw) {
        var H = window._ganttQaHistory = window._ganttQaHistory || [];
        H.push({ role: 'ai', text: text, rawHtml: !!raw, route: { cls: 'project', local: true } });
        if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
    }

    // ── 사람이 누른 것 ──────────────────────────────────────────────────────
    function placedHere(f) {
        // js/74 배치 기록에 '사람 확인' — 메일 원문 파일 이동 같은 딸린 일은 하지 않는다(확인일 뿐 새 배치가 아니다)
        if (!window._mailRoutePlaced) return;
        var sig = window._tpAppendMailSignal;
        try { window._tpAppendMailSignal = null; window._mailRoutePlaced(f.fid, f.src + '.json', { '업무명': f.task || f.subject }, f.row._mailRaw, 'human'); }
        finally { window._tpAppendMailSignal = sig; }
    }
    function isOpenRow(f) {
        return typeof globalData !== 'undefined' && globalData && String(window.currentDriveFileId || '') === f.fid;
    }
    /** 그 메일에서 나온 이 프로젝트의 업무 전부 — 표에서 다시 찾는다 */
    function findRows(f) {
        var out = [];
        for (var i = 1; i < globalData.length; i++) { var r = globalData[i]; if (r && r._mailRaw && mkey(r._mailRaw) === f.key) out.push(i); }
        return out;
    }
    function hasChildren(i) { var n = globalData[i + 1]; return !!(n && typeof n._level === 'number' && typeof globalData[i]._level === 'number' && n._level > globalData[i]._level); }
    async function commit(msg) {
        try { if (typeof logChange === 'function') logChange(1, -1, '없음', msg); } catch (e) { /* 무시 */ }
        try { if (window.recalculateSchedules) window.recalculateSchedules(); } catch (e) { console.warn('[섞인 메일] 재계산 실패', e); }
        try { if (window.renderGantt) window.renderGantt(); } catch (e) { /* 다음 렌더 */ }
        var ok = true;
        if (window.saveToGoogleDrive) ok = await window.saveToGoogleDrive({ suppressAlert: true });
        _scanCache = {};
        return !!ok;
    }
    var _busy = {};
    var note = function (t) { return '<span style="color:#888;font-size:11px;">' + t + '</span>'; };
    /** 그 메일의 업무 여럿 → 업무 하나(저쪽·보관함은 같은 메일을 한 번만 받는다 — 하나만 옮기고 나머지를 잃지 않게) */
    function taskOf(f, rows) {
        var row = rows[0], ci = colIdx, detail = function (r) { return ci.content !== -1 ? String(r[ci.content] || '') : ''; };
        return { '업무명': nameOfRow(row) || f.subject,
                 '상세내용': rows.map(function (r, k) { return k ? '■ ' + nameOfRow(r) + '\n' + detail(r).replace(/\[출처\][^\n]*/g, '').trim() : detail(r); }).join('\n\n'),
                 '시작일': row._aiOrigStart || (ci.start !== -1 ? row[ci.start] : '') || '',
                 '완료일': row._aiOrigPlan || (ci.plan !== -1 ? row[ci.plan] : '') || '', '담당구분': row._담당구분 || '', '개발단계': '', 'wbs레벨': row._level || 4 };
    }
    var BOXSRC = '🧫 섞인 메일(프로젝트에서 뺌)';
    /** 업무 보관함에 '대기' 카드로 — 이 프로젝트는 다시 고르지 않게(excludedFids). 카드가 확인돼야 uid, 아니면 '' */
    function toBox(f, rows) {
        var B = window.TaskInbox;
        if (!B || !B.add || (B.isReady && !B.isReady())) return '';
        var mr = rows[0]._mailRaw, cands = (f.cands || []).concat(f.toName ? [f.toName] : []);
        var same = function (x) { return x && x.status === '대기' && x.source === BOXSRC && x.mailRaw && mkey(x.mailRaw) === f.key; };
        B.add(taskOf(f, rows), { source: BOXSRC, mailRaw: mr, matchedProject: { status: 'ambiguous', candidates: [], extraCandidates: [], confidence: '',
            matchBasis: f.src + ' 에서 뺌 — ' + f.why.join(' / ') + (cands.length ? ' · 후보: ' + cands.join(', ') : ''), ambiguousReason: 'contamination' } });
        var L = B.load(), card = L.filter(same)[0];
        if (!card) return '';
        card.excludedFids = (card.excludedFids || []).concat([f.fid]);
        B.save(L);
        return card.uid;
    }

    /** 저쪽에 넣기 — 여럿이면 한꺼번에 보내야 파일마다 한 번 받아 한 번 쓴다(js/15b 묶음 쓰기) */
    async function send(f) {
        var ats = findRows(f);
        if (!ats.length) return { why: 'missing' };
        if (ats.some(hasChildren)) return { why: 'children' };
        if (!f.toFid || typeof window._msAutoRegisterToProject !== 'function') return { why: 'nodest' };
        var rows = ats.map(function (i) { return globalData[i]; });
        try {
            var res = await window._msAutoRegisterToProject(null, taskOf(f, rows), f.toFid, f.toFile, rows[0]._mailRaw, 0, false, { byHuman: true, noTopicRegen: true });
            if (!res || !(res.ok || res.alreadyPlaced)) return { why: 'fail' };
            return { why: '', there: !!res.alreadyPlaced };
        } catch (e) { console.warn('[섞인 메일] 저쪽에 넣기 실패', e); return { why: 'error', msg: e && e.message }; }
    }
    /** 여기 표에서 빼기(저장은 부르는 쪽에서 한 번) */
    function take(f, act, there) {
        if (String(window.currentDriveFileId || '') !== f.fid) return { why: 'switched' };
        var ats = findRows(f);                       // 기다리는 동안 표가 다시 읽혔을 수 있다 — 지금 표에서 다시 찾는다
        if (!ats.length) return { why: act === 'move' ? 'gone' : 'missing' };
        if (ats.some(hasChildren)) return { why: 'children' };
        var rows = ats.map(function (i) { return globalData[i]; }), row = rows[0], box = '';
        if (act === 'box') { box = toBox(f, rows); if (!box) return { why: 'box' }; }
        var taken = [];
        rows.forEach(function (r) { var at = globalData.indexOf(r); if (at < 1) return; var prev = globalData[at - 1]; taken.push({ row: r, at: at, prevUid: (prev && prev._rowUid) || '', f: f }); globalData.splice(at, 1); });
        if (!taken.length) return { why: 'gone' };
        if (window.mailRouteCorrect) window.mailRouteCorrect(f.fid, row._mailRaw, act === 'move' ? 'contamination_move' : act === 'box' ? 'contamination_inbox' : 'contamination_remove', act === 'move' ? f.toFid : '');
        var L = load(C.logKey); L.push({ at: new Date().toISOString(), act: act, fid: f.fid, toFid: act === 'move' ? f.toFid : '', n: taken.length, subject: String(f.subject).slice(0, 200) }); store(C.logKey, L, C.logMax);
        return { why: 'ok', taken: taken, copied: act === 'move' && !there, box: box };
    }
    /** list(모두 열린 프로젝트의 메일)를 act 로 — 넣기는 한꺼번에, 빼기는 차례로, 저장 한 번 */
    async function run(list, act) {
        var R = { done: [], taken: [], boxed: [], copied: 0, left: [], ok: true };
        var sent = act === 'move' ? await Promise.all(list.map(send)) : list.map(function () { return { why: '' }; });
        list.forEach(function (f, i) {
            var x = sent[i];
            if (x.why) { R.left.push({ f: f, why: x.why, msg: x.msg }); return; }
            var r;
            try { r = take(f, act, x.there); } catch (e) { console.warn('[섞인 메일] 처리 실패', e); r = { why: 'error', msg: e && e.message }; }
            if (r.why !== 'ok') { R.left.push({ f: f, why: r.why, msg: r.msg }); return; }
            R.done.push(f); if (r.copied) R.copied++; if (r.box) R.boxed.push(r.box); R.taken = R.taken.concat(r.taken);
        });
        if (R.done.length) {
            var f0 = R.done[0];
            R.ok = await commit('섞인 메일 업무 ' + R.taken.length + '건을 ' + (R.copied ? (R.done.every(function (f) { return f.toName === f0.toName; }) ? f0.toName + ' 로' : '다른 프로젝트로') + ' 옮김: ' : R.boxed.length ? '업무 보관함으로: ' : '뺌: ') + String(f0.subject).slice(0, 60) + (R.done.length > 1 ? ' 외 ' + (R.done.length - 1) + '통' : ''));
        }
        return R;
    }
    var WHY = {
        missing: ['표에서 그 업무를 못 찾았습니다(이미 바뀐 것 같습니다)', 'task not found', 'warning'], children: ['하위 업무가 있어 자동으로 빼지 않습니다 — 간트에서 직접 정리해 주세요', 'has sub-tasks', 'warning'],
        nodest: ['옮길 곳이 없습니다', 'no destination', 'warning'], fail: ['저쪽에 넣지 못해 여기 것은 그대로 두었습니다', 'could not add there — left as is', 'error'],
        switched: ['저쪽에는 넣었지만 프로젝트가 바뀌어 여기서는 안 뺐습니다', 'added there; project changed', 'warning'], gone: ['저쪽에는 있고, 여기 표에서는 이미 사라졌습니다', 'already gone here', 'info'],
        box: ['보관함에 넣지 못해 여기 것은 그대로 두었습니다(보관함을 불러온 뒤 다시 눌러 주세요)', 'could not add to inbox — left as is', 'error'],
        error: ['처리하지 못했습니다', 'failed', 'error']
    };
    var _sets = {}, _undo = {};   // 카드 묶음 · 되돌릴 것(카드 id 또는 묶음 id 마다)
    var cssEsc = function (x) { return x.replace(/[^\w-]/g, ''); };
    /** 화면과 대화 기록의 같은 자리를 바꾼다(다시 그려도 남게) */
    function put(attr, id, open, html) {
        var box = document.querySelector('[' + attr + '="' + cssEsc(id) + '"]' + (attr === 'data-contam' ? ' [data-contam-btns]' : ''));
        if (box) box.innerHTML = html;
        (window._ganttQaHistory || []).forEach(function (m) {
            if (!m || !m.rawHtml || m.text.indexOf(attr + '="' + id + '"') < 0) return;
            m.text = m.text.replace(new RegExp('(' + attr + '="' + id + '"' + open + ')[\\s\\S]*?(<!--e-->)'), function (_, a, b) { return a + html + b; });
        });
    }
    var done = function (id, t) { put('data-contam', id, '[\\s\\S]*?<div data-contam-btns[^>]*>', t); };
    var bulkSay = function (sid, t) { put('data-contam-bulk', sid, '[^>]*>', t); };
    var toast = function (t, k) { if (window.showToast) window.showToast(t, k || 'info', 8000); };
    function whyText(left, n) { var w = WHY[left[0].why] || WHY.error; return T(w[0], w[1]) + (n > 1 ? T(' (' + n + '통)', '') : '') + (left[0].why === 'error' && left[0].msg ? ': ' + left[0].msg : ''); }
    var doneWord = function (R) { return R.copied ? T('✓ 옮겼습니다', '✓ moved') : R.boxed.length ? T('✓ 업무 보관함으로 보냈습니다', '✓ sent to inbox') : T('✓ 뺐습니다', '✓ removed'); };
    var saveNote = function (R) { return R.ok ? '' : T(' (저장 안 됨 — 저장을 확인해 주세요)', ' (not saved)'); };

    /** 새로고침 뒤에도 대화에 남는 카드의 단추 — 아무 일도 안 하면 고장처럼 보인다 */
    function stale() { toast(T('예전 화면의 카드라 누를 수 없습니다 — "섞인 메일 찾아줘" 를 다시 해 주세요', 'This card is from before the reload — ask again'), 'warning'); }
    window._qaContamAct = async function (act, id) {
        var g = _items[id];
        if (!g) { stale(); return; }
        if (_busy.run) return;
        _busy.run = 1;
        try {
            var f = g[0];
            if (act === 'keep') {
                var K = load(C.keepKey); g.forEach(function (x) { K.push(x.key + '|' + x.fid, 's:' + subjKey(x.subject) + '|' + x.fid); }); store(C.keepKey, K, C.keepMax);
                g.forEach(placedHere); _scanCache = {};
                done(id, note(T('✓ 여기 맞음으로 기억했습니다', '✓ remembered') + (g.length > 1 ? ' (' + g.length + T('통', '') + ')' : '')));
                return;
            }
            if (act === 'undo') { if (await undo(_undo[id], toast, function (t) { done(id, note(t)); })) delete _undo[id]; return; }
            if (!isOpenRow(f)) { toast(T('이 업무는 ' + f.src + ' 에 있습니다 — 그 프로젝트를 열고 "섞인 메일 찾아줘" 를 다시 해 주세요', 'Open ' + f.src + ' first'), 'warning'); return; }
            var R = await run(g, act);
            if (!R.done.length) {
                toast(whyText(R.left, g.length), (WHY[R.left[0].why] || WHY.error)[2]);
                if (R.left[0].why === 'gone') done(id, note(T('✓ 여기엔 이미 없습니다', '✓ already gone')));
                return;
            }
            _undo[id] = R;
            var rest = R.left.length;
            if (rest) toast(T(R.done.length + '통은 처리했고 ' + rest + '통은 여기 남았습니다 — ' + (WHY[R.left[0].why] || WHY.error)[0], R.done.length + ' done, ' + rest + ' left here'), 'warning');
            done(id, note(doneWord(R) + (g.length > 1 ? T(' ' + R.done.length + '통', ' ' + R.done.length) + (rest ? T(' · ' + rest + '통은 남음', ' · ' + rest + ' left') : '') : R.taken.length > 1 ? ' (' + R.taken.length + ')' : '') + saveNote(R) + ' ') + btn(T('↩ 되돌리기', 'undo'), 'undo', id));
        } catch (e) {
            console.warn('[섞인 메일] 처리 실패', e); toast(T('처리하지 못했습니다: ', 'failed: ') + (e && e.message), 'error');
        } finally { _busy.run = 0; }
    };

    // ── 묶음으로 ──
    var isThere = function (f) { return f.level === 'sure' && f.toFid && f.alsoThere; }, isMove = function (f) { return f.level === 'sure' && f.toFid && !f.alsoThere; };
    function pickList(sid, act) {
        var S = _sets[sid], list = [];
        if (act === 'there') list = S.found.filter(isThere);
        else if (act === 'move-sure') list = S.found.filter(isMove);
        else {   // 체크한 줄
            [].forEach.call(document.querySelectorAll('[data-contam-pick]'), function (c) { if (c.checked && S.ids[c.getAttribute('data-contam-pick')]) list = list.concat(_items[c.getAttribute('data-contam-pick')]); });
        }
        return list.filter(function (f) { return !S.gone[f.src + '|' + f.key]; });
    }
    window._qaContamBulk = async function (act, sid) {
        var S = _sets[sid];
        if (!S) { stale(); return; }
        if (_busy.run) return;
        _busy.run = 1;
        try {
            if (act === 'undo') {
                var ok = await undo(S.undo, toast, function () {});
                if (!ok) return;
                Object.keys(S.ids).forEach(function (id) { if (_items[id].some(function (f) { return S.gone[f.src + '|' + f.key]; })) done(id, note(T('↩ 되돌렸습니다 — 다시 하려면 "섞인 메일 찾아줘"', '↩ restored'))); });
                S.gone = {}; var u = S.undo; S.undo = null;
                bulkSay(sid, bulkHtml(sid) + note(T(' ↩ ' + u.taken.length + '건을 되돌렸습니다', ' ↩ restored ' + u.taken.length)));
                return;
            }
            var all = pickList(sid, act);
            if (!all.length) { toast(T('고른 것이 없습니다', 'nothing selected'), 'info'); return; }
            var mine = all.filter(isOpenRow);
            if (!mine.length) { toast(T('열려 있는 프로젝트의 업무가 아닙니다 — 그 프로젝트를 열고 눌러 주세요', 'open that project first'), 'warning'); return; }
            var kind = act === 'there' || act === 'move-sure' || act === 'move' ? 'move' : act;
            // 옮길 곳이 없는 줄은 '옮기기' 에서 뺀다
            var go = kind === 'move' ? mine.filter(function (f) { return f.toFid; }) : mine;
            var skipped = mine.length - go.length;
            var R = await run(go, kind);
            R.done.forEach(function (f) { S.gone[f.src + '|' + f.key] = 1; });
            if (R.done.length) S.undo = S.undo ? { done: S.undo.done.concat(R.done), taken: S.undo.taken.concat(R.taken), boxed: S.undo.boxed.concat(R.boxed), copied: S.undo.copied + R.copied } : R;
            Object.keys(S.ids).forEach(function (id) {
                var n = _items[id].filter(function (f) { return R.done.indexOf(f) >= 0; }).length;
                if (n) done(id, note(doneWord(R) + (_items[id].length > 1 ? ' ' + n + '/' + _items[id].length : '')));
            });
            var msg = (R.done.length ? doneWord(R) + T(' ' + R.done.length + '통(업무 ' + R.taken.length + '건)', ' ' + R.done.length) : T('처리한 것이 없습니다', 'nothing done'))
                + (R.left.length ? T(' · ' + R.left.length + '통은 남음: ', ' · ' + R.left.length + ' left: ') + whyText(R.left, 1) : '')
                + (skipped ? T(' · 옮길 곳 없는 ' + skipped + '통은 건너뜀', ' · ' + skipped + ' skipped') : '')
                + (all.length > mine.length ? T(' · 다른 프로젝트 ' + (all.length - mine.length) + '통은 안 건드림', ' · other projects untouched') : '') + saveNote(R);
            toast(msg, R.left.length ? 'warning' : 'success');
            bulkSay(sid, bulkHtml(sid) + note(' ' + esc(msg)));
        } catch (e) {
            console.warn('[섞인 메일] 묶음 처리 실패', e); toast(T('처리하지 못했습니다: ', 'failed: ') + (e && e.message), 'error');
        } finally { _busy.run = 0; }
    };
    function bulkHtml(sid) {
        var S = _sets[sid], left = S.found.filter(function (f) { return !S.gone[f.src + '|' + f.key]; }), mine = left.filter(isOpenRow);
        var a = mine.filter(isThere).length, b = mine.filter(isMove).length, other = left.length - mine.length;
        var bb = function (label, act) { return '<button type="button" onclick="window._qaContamBulk(\'' + act + '\',\'' + sid + '\')" style="font-family:inherit;font-size:11px;height:22px;padding:0 9px;margin:2px 4px 0 0;border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:11px;background:#fff;color:var(--ui-accent,#00707d);cursor:pointer;">' + label + '</button>'; };
        var h = '<div style="font-size:11.5px;color:#555;">' + T('열린 프로젝트: 확실하고 저쪽에도 있음 ' + a + '통 · 확실한데 저쪽에 없음 ' + b + '통 · 그 밖 ' + (mine.length - a - b) + '통', 'open project: ' + a + ' / ' + b + ' / ' + (mine.length - a - b)) + (other ? T(' — 다른 프로젝트 ' + other + '통은 그 프로젝트를 열어야 바꿉니다', ' — ' + other + ' in other projects') : '') + '</div>';
        if (mine.length) h += (a ? bb(T('모두 여기서 빼기 ' + a, 'remove all ' + a), 'there') : '') + (b ? bb(T('모두 옮기기 ' + b, 'move all ' + b), 'move-sure') : '')
            + '<span style="color:#888;font-size:11px;margin:0 6px;">' + T('체크한 줄:', 'checked:') + '</span>' + bb(T('옮기기', 'move'), 'move') + bb(T('빼기', 'remove'), 'remove') + bb(T('보관함으로', 'to inbox'), 'box');
        if (S.undo) h += bb(T('↩ 모두 되돌리기', '↩ undo all'), 'undo');
        return h;
    }
    /** 뺀 순서의 반대로 넣으면 자리가 그대로 돌아온다. 간트 Ctrl+Z 로 이미 돌아온 것은 다시 넣지 않는다 */
    async function undo(U, toast, say) {
        if (!U || !U.taken.length) return false;
        var f = U.taken[0].f;
        if (!isOpenRow(f)) { toast(T('그 프로젝트를 다시 열고 눌러 주세요', 'open that project first'), 'warning'); return false; }
        var back = [];
        U.taken.slice().reverse().forEach(function (u) {
            var name = nameOfRow(u.row);
            if (globalData.indexOf(u.row) >= 0 || globalData.some(function (r) { return r && (u.row._rowUid ? r._rowUid === u.row._rowUid : r._mailRaw && mkey(r._mailRaw) === u.f.key && nameOfRow(r) === name); })) return;
            var at = Math.min(u.at, globalData.length);
            if (u.prevUid) for (var j = 1; j < globalData.length; j++) if (globalData[j] && globalData[j]._rowUid === u.prevUid) { at = j + 1; break; }
            globalData.splice(at, 0, u.row); back.push(u.f);
        });
        // 보관함 카드는 아직 '대기' 일 때만 지운다(사람이 거기서 이미 정했으면 둔다)
        var boxKept = 0;
        (U.boxed || []).forEach(function (uid) {
            var c = window.TaskInbox && window.TaskInbox.load().filter(function (x) { return x.uid === uid; })[0];
            if (c && c.status === '대기') window.TaskInbox.remove(uid); else if (c) boxKept++;
        });
        if (!back.length) { say(T('이미 돌아와 있습니다', 'already back')); return true; }
        back.filter(function (x, i) { return back.indexOf(x) === i; }).forEach(placedHere);
        var ok = await commit('섞인 메일 처리를 되돌림: ' + String(f.subject).slice(0, 60));
        say(T('↩ 되돌렸습니다', '↩ restored') + (U.copied ? T(' (' + (U.done.length > 1 ? '저쪽' : f.toName) + ' 에 넣은 사본은 그 프로젝트에 남습니다)', ' (copies stay in the other project)') : '') + (boxKept ? T(' (보관함에서 이미 정한 카드는 그대로 둡니다)', ' (placed inbox card kept)') : '') + (ok ? '' : T(' (저장 안 됨)', ' (not saved)')));
        return true;
    }

    // ── 문답 입구 ───────────────────────────────────────────────────────────
    async function answerAsk(q) {
        var all = await window._qaAllSourcesFor('모든 프로젝트 업무');
        var names = null, label = T('진행 중 프로젝트 전체', 'all active projects');
        if (!C.allAsk.test(q)) {
            var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null;
            if (men && men.entries && men.entries.length) names = men.entries.map(function (e) { return bare(e.file_name); });
            else if (window.currentDriveFileName) names = [bare(window.currentDriveFileName)];
            if (names) label = names.join(', ');
        }
        var res = await scan(all.srcs, names);
        if (!res.found.length) return say('🧫 **' + label + '** — ' + T('다른 프로젝트 것으로 보이는 메일이 없습니다(메일 업무 ' + res.looked + '건을 제목·주소·스레드로 봤습니다).', 'No mail that looks like another project (' + res.looked + ' checked).'));
        if (C.allAsk.test(q) && !names) { say(sumHtml(res, label), true); return; }
        say(cardHtml(res.found, '🧫 ' + label + ' — ' + T('다른 프로젝트 메일로 보이는 것 ', 'looks like another project: ') + res.found.length + T('건', '')), true);
    }
    // ── 전체: 프로젝트마다 몇 건인지부터 ──
    function sumHtml(res, label) {
        var by = {}, L = [];
        res.found.forEach(function (f) {
            var p = by[f.src];
            if (!p) L.push(p = by[f.src] = { name: f.src, found: [], sure: 0, doubt: 0, weak: 0, fid: f.fid, file: ((res.ctx.byFid[f.fid] || {}).file_name) || f.src + '.json' });
            p.found.push(f); if (f.level === 'sure') p.sure++; else if (folded(f)) p.weak++; else p.doubt++;
        });
        L.sort(function (a, b) { return b.sure - a.sure || b.doubt - a.doubt || b.found.length - a.found.length || a.name.localeCompare(b.name); });
        var sid = 'p' + (++_seq); _sets[sid] = { projects: L };
        var sure = L.reduce(function (a, p) { return a + p.sure; }, 0);
        var pb = function (t, act, i) { return '<button type="button" onclick="window._qaContamProj(\'' + act + '\',\'' + sid + '\',' + i + ')" style="font-family:inherit;font-size:11px;height:20px;padding:0 8px;margin-left:4px;border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:10px;background:#fff;color:var(--ui-accent,#00707d);cursor:pointer;">' + t + '</button>'; };
        var row = function (p, i) {
            var open = String(window.currentDriveFileId || '') === p.fid;
            return '<div style="border-top:1px solid var(--ui-cell-line,#d9dee3);padding:4px 0;display:flex;align-items:center;gap:4px;"><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>' + esc(p.name) + '</b></span>'
                + '<span style="white-space:nowrap;font-size:11.5px;color:#555;">' + T('확실 ', 'sure ') + p.sure + T(' · 의심 ', ' · doubt ') + p.doubt + (p.weak ? T(' · 약함 ', ' · weak ') + p.weak : '') + '</span>'
                + pb(T('보기', 'show'), 'show', i) + (open ? '' : pb(T('열기', 'open'), 'open', i)) + '</div>';
        };
        var shown = L.filter(function (p) { return p.sure; }), rest = L.filter(function (p) { return !p.sure; });
        return '<div style="font-size:12.5px;"><div style="font-weight:600;margin-bottom:2px;">🧫 ' + esc(label) + T(' — 프로젝트 ' + L.length + '곳 · 확실 ' + sure + '건', ' — ' + L.length + ' projects · ' + sure + ' certain') + '</div>'
            + '<div style="color:#888;font-size:11px;margin-bottom:4px;">' + T('확실이 많은 곳부터입니다. 옮기거나 빼려면 [열기] 하세요.', 'Most certain first. Open a project to change it.') + '</div>'
            + L.map(function (p, i) { return p.sure ? row(p, i) : ''; }).join('')
            + (rest.length ? '<details><summary style="cursor:pointer;color:#888;font-size:11.5px;">' + T('의심만 있는 ' + rest.length + '곳', rest.length + ' with doubts only') + '</summary>' + L.map(function (p, i) { return p.sure ? '' : row(p, i); }).join('') + '</details>' : '') + '</div>';
    }
    window._qaContamProj = async function (act, sid, i) {
        var p = _sets[sid] && _sets[sid].projects[i];
        if (!p) { stale(); return; }
        if (_busy.run) return;
        _busy.run = 1;
        try {
            if (act === 'open') {
                if (String(window.currentDriveFileId || '') !== p.fid) await window.executeLoadFile(p.fid, p.file, true);
                if (String(window.currentDriveFileId || '') !== p.fid) { if (window.showToast) window.showToast(T(p.name + ' 를 열지 못했습니다', 'could not open ' + p.name), 'error'); return; }
                var all = await window._qaAllSourcesFor('모든 프로젝트 업무'), res = await scan(all.srcs, [p.name]);
                if (!res.found.length) { say('🧫 **' + p.name + '** — ' + T('지금은 섞인 것으로 보이는 메일이 없습니다.', 'nothing left.')); return; }
                p.found = res.found;
            }
            say(cardHtml(p.found, '🧫 ' + p.name + ' — ' + T('다른 프로젝트 메일로 보이는 것 ', 'looks like another project: ') + p.found.length + T('건', '')), true);
        } catch (e) {
            console.warn('[섞인 메일] 프로젝트 보기 실패', e); if (window.showToast) window.showToast(T('열지 못했습니다: ', 'failed: ') + (e && e.message), 'error');
        } finally { _busy.run = 0; }
    };

    // ── "잘못 배치된 메일 정리해줘" — 지금 규칙이 다른 곳을 가리키는 옛 배치를 '있는 곳 → 갈 곳' 쌍으로 ─────
    //  [2026-12-28 사용자 요청] 처음엔 아무것도 고르지 않는다. 옮기기·되돌리기는 위의 run/undo(열린 프로젝트의 행만) 그대로.
    //  확실 = 제목의 이름이 갈 곳 이름에도 있을 때. 부품 번호·업체 이름·공용 자료 이름이 근거면 '확인 필요', 휠 제품은 물어보는 중(권하지 않음).
    C.pairAsk = C.pairAsk || /(잘못\s*배치|오\s*배치)\S{0,4}\s*(메일|업무).{0,8}(정리|옮)/;
    C.pairHold = C.pairHold || /wheel|휠/i;
    C.pairRows = C.pairRows || 40;
    // 여러 제품이 한 메일에 적히는 글(회의록·주간·취합·인증 준비…)과 제품을 더해 적은 제목(A + B)은 이름이 맞아도 '확실' 이 아니다
    C.pairMulti = C.pairMulti || /회의록|minutes|weekly|주간|취합|인증\s*준비|과제\s*실적|roadmap|로드맵|series|시리즈|\s\+\s|[A-Za-z]{4,}\s*[\/,]\s*[A-Za-z]{4,}|\d["”]?\s*\/\s*\d+(\.\d)?["”]/i;
    // 제품 일반 낱말만 맞은 것은 갈 곳 이름의 다른 낱말도 제목에 있어야 확실
    C.pairGeneric = C.pairGeneric || /^(marquee|console|button|btn|monitor|display|topper|upright|profile|dual|slim|flat|curved)$/i;
    var _pairMemo = { sig: '', map: {} };   // 판정은 메일당 한 번 — 후보·배치 기록이 바뀌면 버린다
    var pairTier = function (tokens, to, subject, fromSubject, names) {
        if (C.pairHold.test(subject || '') || tokens.some(function (t) { return C.pairHold.test(t); })) return 'hold';
        if (!to || !fromSubject || C.pairMulti.test(subject || '') || names > 1) return 'check';   // 이름이 본문에만 있거나 여러 제품이 적힌 메일
        var name = norm(fileNameOf(to) + ' ' + (to.model || ''));
        var others = (fileNameOf(to) + ' ' + (to.model || '')).split(/[^A-Za-z가-힣]+/).filter(function (w) { return w.length >= 4 && !C.pairGeneric.test(w); });
        var alsoNamed = others.some(function (w) { return norm(subject).indexOf(norm(w)) >= 0; });
        return tokens.some(function (t) { var n = norm(t); return n.length >= 4 && !/^\d+$/.test(n) && name.indexOf(n) >= 0 && (alsoNamed || !C.pairGeneric.test(t)); }) ? 'sure' : 'check';
    };
    async function pairScan(srcs) {
        var ctx = await context(srcs), human = {}, placed = {}, list = [], byKey = {}, i = 0, at = Date.now();
        if (window._mailRoutes) window._mailRoutes().forEach(function (e) { if (e && e.type === 'placed' && e.how === 'human') human[e.key + '|' + e.fid] = 1; });
        var keep = load(C.keepKey);
        (srcs || []).forEach(function (s) {
            var me = ctx.candOf(s); if (!me || ctx.catchAll(me)) return;
            var seen = {};
            (s.gd || []).forEach(function (r) {
                var m = r && r._mailRaw; if (!m || m.approval || !m.subject) return;
                var k = mkey(m); (placed[k] = placed[k] || {})[me.drive_file_id] = 1;
                if (seen[k]) return;
                var at9 = { row: r, src: s.file, fid: me.drive_file_id };
                if (!byKey[k]) list.push(byKey[k] = { key: k, m: m, row: r, src: s.file, fid: me.drive_file_id, n: 1, all: [] });
                byKey[k].all.push(seen[k] = at9);   // 같은 메일이 여러 프로젝트에 있으면 한 줄
            });
        });
        var out = [], sig = (window._mailRouteCandSig ? window._mailRouteCandSig(ctx.cands) : ctx.cands.length) + '|' + (window._mailRoutes ? window._mailRoutes().length : 0);
        if (_pairMemo.sig !== sig) _pairMemo = { sig: sig, map: {} };
        for (; i < list.length; i++) {
            var x = list[i], m = x.m;
            var spots = x.all.filter(function (a) { return !human[x.key + '|' + a.fid] && keep.indexOf(x.key + '|' + a.fid) < 0; });
            if (!spots.length) continue;
            var v = _pairMemo.map[x.key];
            if (v === undefined) {
                v = _pairMemo.map[x.key] = judge({ subject: m.subject, sender: m.sender, to: m.to, cc: m.cc, body2000: m.body2000 || '', body: m.body2000 || '', refs: [], key: 'pair' + i, date: m.date }, ctx.cands) || null;
                if (Date.now() - at > 50) { await new Promise(function (z) { setTimeout(z, 0); }); at = Date.now(); }
            }
            if (!v || v.decision !== 'auto' || !v.target || !/identifier|name_size|inch/.test(String(v.basis || ''))) continue;
            var to = [v.target].concat(v.extra || []);
            var toIds = to.map(function (c) { return c.drive_file_id; });
            spots = spots.filter(function (a) { return toIds.indexOf(a.fid) < 0; });
            var there9 = toIds.some(function (f9) { return placed[x.key][f9]; });
            if (!spots.length || (there9 && to.length > 1)) continue;   // 갈 곳에만 있거나, 갈 곳 여럿 가운데 일부에 있으면 그대로 둔다
            var tm = /식별자 일치[^:]*:\s*([^()·]+)/.exec(String(v.reason || '')), tokens = tm ? tm[1].split(',').map(function (t) { return t.trim(); }) : [];
            var one = to.length === 1 ? to[0] : null, names = 0;
            if (window.mailRouteNamedIn) { try { names = (window.mailRouteNamedIn({ subject: m.subject, sender: m.sender, to: m.to, cc: m.cc, body: '' }, ctx.cands) || []).length; } catch (e) { names = 0; } }
            // 본문에 다른 프로젝트의 품번이 적혀 있고 갈 곳의 품번은 없으면 확실하지 않다
            var other = false;
            if (one) {
                var text9 = String(m.subject) + '\n' + String(m.body2000 || ''), pn = function (c) { return (c.keywords || []).filter(function (k) { return /^\d{6}$/.test(String(k).trim()); }).map(function (k) { return String(k).trim(); }); };
                var mine9 = pn(one), has9 = function (n) { return new RegExp('(^|\\D)' + n + '(\\D|$)').test(text9); };
                if (!mine9.some(has9)) other = ctx.cands.some(function (c) { return c !== one && pn(c).some(function (n) { return mine9.indexOf(n) < 0 && has9(n); }); });
            }
            out.push({ row: spots[0].row, src: spots.map(function (a) { return a.src; }).join(' + '), fid: spots[0].fid, spots: spots, there: there9, key: x.key, n: x.n, subject: m.subject, date: m.date, level: 'doubt', kind: 'P', cands: [], tokens: tokens,
                why: [String(v.reason || '')], toFid: one ? one.drive_file_id : '', toFile: one ? one.file_name : '', toName: to.map(fileNameOf).join(' + '),
                tier: pairTier(tokens, one, m.subject, /^subject_/.test(String(v.basis || '')) || /^제목:/.test(String(v.reason || '')), names) });
            var o9 = out[out.length - 1];
            if (o9.tier !== 'hold') o9.tier = there9 ? 'there' : (other ? 'check' : o9.tier);   // 갈 곳에도 있는 것은 따로 — 여기서 빼면 한쪽에서 사라진다
        }
        return out;
    }
    window._qaPairScan = pairScan;
    function pairGroups(found) {
        var by = {}, L = [], rank = { sure: 0, check: 1, hold: 2, there: 3 };
        found.forEach(function (f) {
            var k = f.tier + '|' + f.src + '|' + f.toName, p = by[k];
            if (!p) L.push(p = by[k] = { tier: f.tier, src: f.src, fid: f.fid, to: f.toName, movable: !!f.toFid, rows: [] });
            p.rows.push(f);
        });
        L.forEach(function (p) { p.rows.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); }); });
        return L.sort(function (a, b) { return rank[a.tier] - rank[b.tier] || b.rows.length - a.rows.length; });
    }
    var TIER = { sure: ['가능성이 큰 쌍', 'likely right'], check: ['확인 필요 — 근거가 부품 번호·업체·공용 자료 이름', 'check first'], hold: ['물어보는 중 — 권하지 않음', 'on hold — not recommended'], there: ['갈 곳에도 있음 — 빼기 전에 두 곳 다 필요한지 확인', 'also at destination — check before removing'] };
    var pbtn = function (label, act, sid, i) { return '<button type="button" onclick="window._qaPairAct(\'' + act + '\',\'' + sid + '\',' + i + ')" style="font-family:inherit;font-size:11px;height:22px;padding:0 9px;margin:2px 4px 0 0;border:1px solid var(--ui-cell-line,#cfd8e3);border-radius:11px;background:#fff;color:var(--ui-accent,#00707d);cursor:pointer;">' + label + '</button>'; };
    function pairCard(found) {
        var sid = 'q' + (++_seq), P = pairGroups(found), tier = '', nSure = P.filter(function (p) { return p.tier === 'sure'; }).length, top = P[0];
        var line = (found.length - found.filter(function (f) { return f.tier === 'there'; }).length) + '통 · 가능성이 큰 쌍 ' + nSure + '개' + (top ? ' · 먼저 볼 쌍: ' + top.src.replace(/_[\d.]+$/, '') + ' → ' + top.to.replace(/_[\d.]+$/, '') + ' ' + top.rows.length + '통' : '');
        var h = '<div style="font-size:12.5px;line-height:1.5;"><div style="font-weight:600;">🧫 ' + T('다른 곳으로 보이는 메일 ' + line, found.length + ' mails · ' + nSure + ' likely pairs') + '</div>'
            + '<div style="color:#888;font-size:11px;margin-bottom:4px;">' + T('아무것도 골라 두지 않았습니다. 쌍을 펼쳐 옮길 줄만 고른 뒤 [선택 옮기기] 를 누르세요(지금 있는 프로젝트를 열어야 합니다). 판정이 틀릴 수 있습니다.', 'Nothing is preselected. Open a pair, tick rows, then move.') + '</div>';
        _sets[sid] = { pairs: P };
        var nThere = found.filter(function (f) { return f.tier === 'there'; }).length, folded = false;
        P.forEach(function (p, i) {
            if (p.tier === 'there' && !folded) { folded = true; tier = p.tier; h += '<details data-pair-there style="margin-top:6px;"><summary style="cursor:pointer;font-weight:600;font-size:12px;color:#555;">' + T.apply(null, TIER.there) + ' · ' + nThere + T('통', '') + '</summary>'; }
            if (p.tier !== tier) { tier = p.tier; h += '<div style="margin-top:6px;font-weight:600;font-size:12px;color:#555;">' + T.apply(null, TIER[tier]) + '</div>'; }
            var ex = p.rows.slice(0, 3).map(function (f) { return '· ' + esc(String(f.subject).slice(0, 60)) + ' <span style="color:#888;">— ' + esc(String(f.why[0]).slice(0, 60)) + '</span>'; }).join('<br>');
            h += '<details style="border-top:1px solid var(--ui-cell-line,#e5e9ef);padding:4px 0;"><summary style="cursor:pointer;"><b>' + esc(p.src) + ' → ' + esc(p.to) + '</b> · ' + p.rows.length + T('통', '') + '<div style="font-size:11.5px;color:#555;padding-left:14px;">' + ex + '</div></summary><div data-pair-rows="' + sid + '-' + i + '">'
                + p.rows.slice(0, C.pairRows).map(function (f, j) { return '<label style="display:flex;gap:5px;align-items:flex-start;font-size:11.5px;"><input type="checkbox" data-pair-pick="' + sid + '-' + i + '" value="' + j + '" style="width:14px;height:14px;margin:2px 0 0;flex:none;"><span style="min-width:0;">' + esc(String(f.date || '').slice(5, 10)) + ' ' + esc(f.subject) + (f.there ? ' <b style="color:#b06000;">' + T('— 갈 곳에도 있음', '— also there') + '</b>' : '') + '</span></label>'; }).join('')
                + (p.rows.length > C.pairRows ? '<div style="color:#888;font-size:11px;">' + T('…외 ' + (p.rows.length - C.pairRows) + '통 — 처리한 뒤 다시 물어 보세요', (p.rows.length - C.pairRows) + ' more') + '</div>' : '')
                + '</div><div>' + (p.movable ? pbtn(p.rows.every(function (f) { return f.there; }) ? T('선택 여기서 빼기', 'remove checked here') : T('선택 옮기기', 'move checked'), 'move', sid, i) : '<span style="color:#888;font-size:11px;">' + T('갈 곳이 여럿이라 여기서 옮기지 않습니다 ', 'several targets ') + '</span>') + pbtn(T('선택은 여기 맞음', 'checked belong here'), 'keep', sid, i)
                + (String(window.currentDriveFileId || '') === p.fid ? '' : pbtn(T('이 프로젝트 열기', 'open'), 'open', sid, i)) + pbtn(T('↩ 되돌리기', 'undo'), 'undo', sid, i) + ' <span data-pair-note="' + sid + '-' + i + '" style="color:#888;font-size:11px;"></span></div></details>';
        });
        return h + (folded ? '</details>' : '') + '</div>';
    }
    var pairNote = function (sid, i, t) { var el = document.querySelector('[data-pair-note="' + sid + '-' + i + '"]'); if (el) el.textContent = t; };
    window._qaPairAct = async function (act, sid, i) {
        var S = _sets[sid], p = S && S.pairs && S.pairs[i];
        if (!p) { toast(T('예전 화면의 카드라 누를 수 없습니다 — "잘못 배치된 메일 정리해줘" 를 다시 해 주세요', 'Ask again — this card is old'), 'warning'); return; }
        if (_busy.run) return;
        _busy.run = 1;
        try {
            if (act === 'open') {
                if (String(window.currentDriveFileId || '') !== p.fid) await window.executeLoadFile(p.fid, p.rows[0].spots[0].src + '.json', true);
                pairNote(sid, i, String(window.currentDriveFileId || '') === p.fid ? T('열었습니다 — 고른 뒤 [선택 옮기기]', 'opened') : T('열지 못했습니다', 'could not open'));
                return;
            }
            if (act === 'undo') {
                if (!p.undo) { pairNote(sid, i, T('되돌릴 것이 없습니다', 'nothing to undo')); return; }
                if (await undo(p.undo, toast, function (t) { pairNote(sid, i, t); })) p.undo = null;
                return;
            }
            var pick = [].filter.call(document.querySelectorAll('[data-pair-pick="' + sid + '-' + i + '"]'), function (c) { return c.checked && !c.disabled; }), list = pick.map(function (c) { return p.rows[+c.value]; });
            if (!list.length) { toast(T('고른 것이 없습니다', 'nothing selected'), 'info'); return; }
            if (act === 'keep') {
                var K = load(C.keepKey); list.forEach(function (x) { K.push(x.key + '|' + x.fid); }); store(C.keepKey, K, C.keepMax);
                pick.forEach(function (c) { c.disabled = true; }); _scanCache = {};
                pairNote(sid, i, T(list.length + '통은 여기 맞음으로 기억했습니다', list.length + ' remembered'));
                return;
            }
            // 같은 메일이 여러 곳에 있으면 지금 열린 프로젝트의 자리를 처리한다
            list.forEach(function (f) { var a = (f.spots || []).filter(function (z) { return String(window.currentDriveFileId || '') === z.fid; })[0]; if (a) { f.row = a.row; f.fid = a.fid; f.src = a.src; } });
            if (!list.every(isOpenRow)) { toast(T(p.src + ' 를 열고 눌러 주세요', 'open ' + p.src + ' first'), 'warning'); return; }
            var R = await run(list, 'move');
            R.done.forEach(function (f) { var j = p.rows.indexOf(f); pick.forEach(function (c) { if (+c.value === j) { c.disabled = true; c.checked = false; } }); });
            if (R.done.length) p.undo = p.undo ? { done: p.undo.done.concat(R.done), taken: p.undo.taken.concat(R.taken), boxed: p.undo.boxed, copied: p.undo.copied + R.copied } : R;
            var msg = (R.done.length ? T('✓ ' + R.done.length + '통 옮겼습니다', '✓ moved ' + R.done.length) + saveNote(R) : T('옮긴 것이 없습니다', 'nothing moved')) + (R.left.length ? T(' · ' + R.left.length + '통은 남음: ', ' · left: ') + whyText(R.left, 1) : '');
            pairNote(sid, i, msg); toast(msg, R.left.length ? 'warning' : 'success');
        } catch (e) {
            console.warn('[섞인 메일] 쌍 처리 실패', e); toast(T('처리하지 못했습니다: ', 'failed: ') + (e && e.message), 'error');
        } finally { _busy.run = 0; }
    };
    async function pairAsk() {
        var all = await window._qaAllSourcesFor('모든 프로젝트 업무'), found = await pairScan(all.srcs);
        if (!found.length) return say('🧫 ' + T('지금 규칙으로 다른 곳이 확실한 배치는 없습니다.', 'No mail that clearly belongs elsewhere.'));
        say(pairCard(found), true);
        var H = window._ganttQaHistory; if (H && H.length) H[H.length - 1].confirm = true;   // 목록 답 — 바깥의 AI 요약(깊은 답)을 덧붙이지 않는다
    }

    // 답이 메일을 근거로 썼다는 표시 — 간트 줄 번호·메일 아이콘·[출처]·'받은 메일'·날짜와 함께 적은 메일 ("메일로 회신하세요" 같은 조언은 아님)
    //  간트 줄 번호(#G)만으로는 메일을 쓴 것이 아니다. 코드가 바로 답한 것(route.local — 결재·간트 정리 등)은 메일을 물었을 때만 붙인다.
    C.noteMail = C.noteMail || /📧|📮|\[출처\]|(받은|보낸|최근|수신)\s*메일|메일\s*(원문|내용|기준|에서|에\s*따르면|에\s*의하면|\d+\s*(통|건))|\d{1,2}[\/.]\d{1,2}[^\n]{0,20}메일|메일[^\n]{0,20}\d{1,2}[\/.]\d{1,2}/i;
    /** 이 답 뒤에 섞인 메일 안내를 붙일까 — 분석 답일 때, 같은 대화에서 처음일 때만 */
    function noteWorthy(q, added, history) {
        if (C.noteNot.test(q) || !C.noteAsk.test(q)) return false;
        if (window._qaPendingWrite || window._ganttQaPendingNoticeDraft) return false;
        if (history.some(function (m) { return m && m.contamNote; })) return false;
        var ai = added.filter(function (m) { return m && m.role === 'ai'; });
        if (ai.length && ai.every(function (m) { return m.route && m.route.local; }) && !/메일|mail/i.test(q)) return false;
        var t = ai.map(function (m) { return String(m.text || '').replace(/<[^>]*>/g, ' '); }).join('\n');
        return t.replace(/\s+/g, ' ').length >= C.noteMin && !/(^|\n)\s*(Subject|제목)\s*:/i.test(t)
            && (/메일|mail/i.test(q) || C.noteMail.test(t));   // M.C·고객 사양만 보고 낸 답 밑엔 안 붙인다
    }
    (function wrapSend(tries) {
        var orig = window.sendGanttQaMessage;
        if (typeof orig !== 'function') { if (tries > 0) setTimeout(function () { wrapSend(tries - 1); }, 500); return; }
        if (orig._contamWrapped) return;
        window.sendGanttQaMessage = async function () {
            var input = document.getElementById('gantt-qa-input');
            var q = input ? input.value.trim() : '';
            if (!q || off() || _active) return orig.apply(this, arguments);
            var F = window.GANTT_FOREIGN_CLEANUP || {};
            var theirs = ['qaPreview', 'qaRestore', 'qaRedo', 'qaCopies'].some(function (k) { return F[k] && F[k].test(q); });
            var pairs = C.pairAsk.test(q);
            if (!theirs && (pairs || C.ask.test(q))) {
                var H = window._ganttQaHistory = window._ganttQaHistory || [];
                if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
                input.value = ''; H.push({ role: 'user', text: q });
                try { await (pairs ? pairAsk() : answerAsk(q)); } catch (e) { say('⚠️ ' + T('섞인 메일을 찾지 못했습니다: ', 'failed: ') + (e && e.message)); }
                return;
            }
            var mine = _active = {}, before = (window._ganttQaHistory || []).length;
            _targets = [];
            try { var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null; if (men && men.entries) _targets = men.entries.map(function (e) { return bare(e.file_name); }); } catch (e) { /* 이름 없음 */ }
            try { return await orig.apply(this, arguments); }
            finally {
                _active = null;
                var found = Object.keys(mine).map(function (k) { return mine[k]; });
                var sure = found.filter(function (f) { return f.level === 'sure'; });
                var H = window._ganttQaHistory || [];
                if (sure.length && noteWorthy(q, H.slice(before), H.slice(0, before))) {
                    found.sort(function (a, b) { return (a.level === 'sure' ? 0 : 1) - (b.level === 'sure' ? 0 : 1); });
                    var line = '🧫 ' + T('확실히 다른 프로젝트 메일 ' + sure.length + '건은 빼고 답했습니다', sure.length + ' mail(s) from another project left out');
                    say('<details><summary style="cursor:pointer;font-size:12px;color:#555;">' + line + ' — <span style="color:var(--ui-accent,#00707d);">' + T('[보기]', '[show]') + '</span></summary>'
                        + cardHtml(sure, '🧫 ' + T('빼고 답한 메일 ', 'left out: ') + sure.length + T('건', '')) + '</details>', true);
                    window._ganttQaHistory[window._ganttQaHistory.length - 1].contamNote = true;
                }
            }
        };
        Object.keys(orig).forEach(function (k) { if (!(k in window.sendGanttQaMessage)) window.sendGanttQaMessage[k] = orig[k]; });   // 앞 표시를 잃으면 뒤에 붙는 기능이 영영 기다린다
        window.sendGanttQaMessage._contamWrapped = true;
        ['_gdWrapped', '_psWrapped', '_ddWrapped', '_gfcWrapped'].forEach(function (k) { if (orig[k]) window.sendGanttQaMessage[k] = orig[k]; });
    })(40);
})();
