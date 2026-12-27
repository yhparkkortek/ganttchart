// 📘 AI 문답 교훈 노트 (2026-12-27 사용자 요청 "시중 에이전트들의 학습법 … 우리도 빠른 성능 개선")
//   사람이 "아니야, 그게 아니라 …" 처럼 답을 바로잡으면 그 말을 한 줄 교훈으로 다듬어 "배워 둘까요?" 를 묻고, 누르면 팀 공용으로 남긴다.
//   다음부터 관련 질문의 AI 답(깊은 답·에이전트, js/142)에 그 교훈이 같이 들어간다. (Devin 의 Knowledge 제안 → 사람 승인과 같은 방식)
//   "배워: <내용>" 이면 묻지 않고 바로 확인 단계 · "배운 것 보여줘" · "배운 것 2번 지워줘".
//   저장: App_Config/QaLessons/<계정>.json — 쓰는 사람은 파일마다 한 명, 읽기는 모두. 사람 승인 없이는 안 배운다. 끄기 gantt_qa_lessons_off=1
(function () {
    'use strict';
    window.QA_LESSONS = window.QA_LESSONS || {
        folder: 'App_Config/QaLessons', reloadMin: 10, maxUse: 8, maxChars: 240,
        // 앞 답을 바로잡는 말(첫머리) · 바로잡는 게 아닌 말
        fix: /^\s*(아니야|아니에요|아닙니다|아니,|아냐|그게\s*아니|그건\s*아니|틀렸|틀린\s*답|잘못\s*(됐|된|알)|사실은|정확히는|정정|실제로는)/,
        notFix: /^\s*(아니야|아니에요|아냐|아닙니다|틀렸어|틀렸|잘못됐어)\s*[.!?]*\s*$/,
        teach: /^\s*(배워|학습해|배워\s*둬|기억하고\s*답해)\s*[:：]\s*/,
        show: /^\s*배운\s*(것|거|교훈)\s*(들)?\s*(좀)?\s*(보여\s*줘|알려\s*줘|목록|뭐\s*있어|뭐야)?\s*[?？.]?\s*$/,
        drop: /^\s*배운\s*(?:것|거|교훈)\s*(?:중(?:에)?\s*)?(\d{1,3})\s*번?\s*(?:은|을|를)?\s*(지워|삭제|빼|잊어)\s*(줘)?\s*[.]?\s*$/
    };
    var INST = 0, P = window.QA_LESSONS, C = { at: 0, L: [] }, PEND = null, LIST = null;
    function on() { try { return localStorage.getItem('gantt_qa_lessons_off') !== '1' && !!window.nasAppFile; } catch (e) { return false; } }
    function me() { return String((window._dailyMyKey && window._dailyMyKey()) || window._appUserKey || window._nasAccount || '').toLowerCase().replace(/[^a-z0-9._-]/g, ''); }
    function own(k) { return P.folder + '/' + k + '.json'; }

    async function load(force) {
        if (!on()) return [];
        if (!force && C.at && Date.now() - C.at < P.reloadMin * 6e4) return C.L;
        var F = await window.nasAppFile.list(P.folder), out = [];
        for (var i = 0; i < F.length; i++) {
            var n = String(F[i].name || ''); if (!/^[a-z0-9._-]+\.json$/i.test(n)) continue;
            try { var d = await window.nasAppFile.get(P.folder + '/' + n, { json: true }); (d && d.items || []).forEach(function (x) { if (x && x.t) out.push(Object.assign({ by: n.replace(/\.json$/, '') }, x)); }); } catch (e) { /* 한 사람 파일을 못 읽어도 나머지는 쓴다 */ }
        }
        C = { at: Date.now(), L: out }; return out;
    }
    window._qaLessonsLoad = load;

    var norm = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); };
    /** 질문(과 자료)에 맞는 교훈 — 낱말이 하나라도 질문에 있으면. 낱말 없는 교훈은 늘. 최근 것 먼저 */
    window._qaLessonsPick = function (q, L) {
        var h = norm(q);
        return (L || C.L).map(function (x) { var k = (x.kw || []).filter(function (w) { return norm(w).length >= 2; }); return { x: x, n: k.length ? k.filter(function (w) { return h.indexOf(norm(w)) >= 0; }).length : 0.5 }; })
            .filter(function (o) { return o.n > 0; }).sort(function (a, b) { return b.n - a.n || String(b.x.at).localeCompare(String(a.x.at)); }).slice(0, P.maxUse).map(function (o) { return o.x; });
    };
    /** AI 에 줄 글. 없으면 빈 글 */
    window._qaLessonsText = async function (q) {
        try { var L = window._qaLessonsPick(q, await load()); return L.length ? '[팀이 확인한 교훈 — 앱 자료와 다르면 교훈을 따르되, 더 최근 자료가 뒤집었으면 그렇다고 적어라]\n' + L.map(function (x) { return '- ' + x.t + ' (' + String(x.at).slice(0, 10) + ')'; }).join('\n') : ''; }
        catch (e) { return ''; }
    };

    // 한 줄로 다듬기 — AI 가 안 되면 사람이 적은 말 그대로
    async function shape(q, a, fix) {
        var raw = { t: (q && !P.teach.test(fix) ? '"' + q.slice(0, 60) + '" 질문: ' : '') + fix.replace(P.teach, '').trim(), kw: [] };
        try {
            var pr = '사내 업무 문답 앱이 틀린 답을 했고 사용자가 바로잡았다. 다음에 같은 실수를 안 하게 교훈 한 줄로 적어라.\n'
                + '규칙: 사용자가 말한 사실만 쓴다(덧붙이지 마라). ' + P.maxChars + '자 이내 한국어 한 문장. kw 는 이 교훈이 필요한 질문에 나올 낱말 1~4개(프로젝트·부품·사람·주제 이름).\n'
                + 'JSON 하나만: {"t":"...","kw":["..."]}\n\n[질문] ' + String(q || '-').slice(0, 300) + '\n[앱의 답] ' + String(a || '-').slice(0, 1200) + '\n[사용자의 말] ' + fix.slice(0, 600);
            var key = window.getActiveAiKey && window.getActiveAiKey(); if (!key || !window.callAiBackend) return raw;
            var r = await window.callAiBackend(key, pr, { feature: '📘 문답 교훈', question: fix }); if (!r || !r.ok) return raw;
            var m = /\{[\s\S]*\}/.exec(window._extractGanttQaAiText(r)), j = m && JSON.parse(m[0]); if (!j || !j.t) return raw;
            var src = norm(q + a + fix), nums = String(j.t).match(/\d{2,}/g) || [];
            if (nums.some(function (n) { return src.indexOf(n) < 0; })) return raw;   // 없던 숫자를 만들었으면 사람 말 그대로
            return { t: String(j.t).slice(0, P.maxChars), kw: (j.kw || []).map(String).filter(function (w) { return w.length >= 2 && w.length < 30 && src.indexOf(norm(w)) >= 0; }).slice(0, 4) };
        } catch (e) { return raw; }
    }
    window._qaLessonShape = shape;

    function push(role, text) { window._ganttQaHistory = window._ganttQaHistory || []; window._ganttQaHistory.push({ role: role, text: text }); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); }
    function ask(x) {
        PEND = x;
        window._ganttQaShowConfirmButtons('📘 **이 내용을 배워 둘까요?**\n\n> ' + x.t + (x.kw.length ? '\n\n이 말이 든 질문에 씁니다: ' + x.kw.join(', ') : '\n\n모든 질문에 씁니다.') + '\n\n배우면 팀 모두의 AI 답에 들어갑니다. "배워" 또는 "아니" 라고 답하셔도 됩니다.',
            [{ label: '📘 배우기', value: '배워', style: 'confirm' }, { label: '안 배움', value: '배우지 마', style: 'cancel' }]);
        if (window._renderGanttQaMessages) window._renderGanttQaMessages();
    }
    async function save(edit) {
        var k = me(); if (!k) throw new Error('누구인지 알 수 없어 저장하지 않았습니다(NAS 로그인 필요)');
        var d = await window.nasAppFile.get(own(k), { json: true });   // 읽기에 실패하면 던진다 — 못 읽고 덮어쓰지 않는다
        d = d && Array.isArray(d.items) ? d : { items: [] }; edit(d.items); d.savedAt = new Date().toISOString();
        await window.nasAppFile.put(own(k), d); C.at = 0; await load(true);
    }

    async function handle(q) {
        if (PEND && /^\s*(배워|배우기|응|네|예|그래|좋아|ㅇㅇ|ok)\s*[.!]?\s*$/i.test(q)) {
            var x = PEND; PEND = null; push('user', q);
            try { await save(function (L) { L.push({ id: Date.now().toString(36), t: x.t, kw: x.kw, q: x.q || '', at: new Date().toISOString() }); }); push('ai', '📘 배웠습니다. 다음 답부터 씁니다.\n\n"배운 것 보여줘" 로 확인하고 "배운 것 1번 지워줘" 로 지울 수 있습니다.'); }
            catch (e) { push('ai', '⚠️ 배운 내용을 저장하지 못했습니다 — ' + String(e && e.message || e).slice(0, 160)); }
            return true;
        }
        if (PEND && /^\s*(배우지\s*마|안\s*배움|아니|아니요|아니오|됐어|취소)\s*[.!]?\s*$/.test(q)) { PEND = null; push('user', q); push('ai', '배우지 않았습니다.'); return true; }
        if (PEND) PEND = null;   // 다른 말을 했으면 접는다
        if (P.show.test(q)) {
            push('user', q); LIST = (await load(true)).slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
            push('ai', LIST.length ? '📘 **배운 것 ' + LIST.length + '개**\n\n| 번호 | 내용 | 쓰는 질문 | 누가 | 날짜 |\n|---|---|---|---|---|\n' + LIST.slice(0, 40).map(function (x, i) { return '| ' + [i + 1, x.t, (x.kw || []).join(', ') || '모두', x.by, String(x.at).slice(5, 10)].map(function (v) { return String(v).replace(/\|/g, '/'); }).join(' | ') + ' |'; }).join('\n') + '\n\n내가 가르친 것은 "배운 것 1번 지워줘" 로 지웁니다.' : '📘 아직 배운 것이 없습니다.\n\n답이 틀렸을 때 "아니야, … 이 맞아" 라고 하시거나 "배워: …" 라고 적어 주세요.');
            return true;
        }
        var dm = P.drop.exec(q);
        if (dm) {
            push('user', q); if (!LIST) LIST = (await load(true)).slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
            var t = LIST[+dm[1] - 1]; if (!t) { push('ai', '그 번호가 없습니다. "배운 것 보여줘" 로 번호를 확인해 주세요.'); return true; }
            if (t.by !== me()) { push('ai', '그 내용은 ' + t.by + ' 님이 가르친 것이라 그분만 지울 수 있습니다.'); return true; }
            try { await save(function (L) { var i = L.findIndex(function (y) { return y.id === t.id; }); if (i >= 0) L.splice(i, 1); }); LIST = null; push('ai', '📘 지웠습니다: ' + t.t); } catch (e) { push('ai', '⚠️ 지우지 못했습니다 — ' + String(e && e.message || e).slice(0, 160)); }
            return true;
        }
        if (P.teach.test(q) && q.replace(P.teach, '').trim().length >= 5) { push('user', q); var s = await shape('', '', q); s.q = ''; ask(s); return true; }
        return false;
    }

    (function install() {
        var f = window.sendGanttQaMessage;
        if (typeof f !== 'function' || !f._deepQ || !window._ganttQaShowConfirmButtons) { INST++; if (INST < 40) setTimeout(install, 1500); return; }
        if (f._lesson) return;
        var w = async function () {
            var inp = document.getElementById('gantt-qa-input'), q = inp ? inp.value.trim() : '';
            if (!q || window._ganttQaSending || !on()) return f.apply(this, arguments);
            var pre = null;
            if (P.fix.test(q) && !P.notFix.test(q) && q.length >= 8 && q.length < 400) {
                var H = window._ganttQaHistory || [], a = null, u = null;
                for (var i = H.length - 1; i >= 0 && i > H.length - 8; i--) { if (!a && H[i].role === 'ai' && !H[i].confirmButtonsId) a = H[i]; else if (a && H[i].role === 'user') { u = H[i]; break; } }
                if (a && u) pre = { q: String(u.text || ''), a: String(a.tgText || a.text || '') };
            }
            if (PEND || P.show.test(q) || P.drop.test(q) || P.teach.test(q)) { if (inp) inp.value = ''; if (await handle(q)) return; if (inp) inp.value = q; }
            var ret = await f.apply(this, arguments);
            // 다듬는 1~2초 사이에 다음 질문을 적었으면 제안을 접는다 — 답을 만드는 중에 끼어들면 '생각 중' 말풍선이 남았다(2026-12-27 실측)
            if (pre) { var n9 = (window._ganttQaHistory || []).length; try { var s = await shape(pre.q, pre.a, q); s.q = pre.q.slice(0, 120); if (!window._ganttQaSending && (window._ganttQaHistory || []).length === n9) ask(s); } catch (e) { /* 제안은 덤 — 답에는 영향 없음 */ } }
            return ret;
        };
        Object.keys(f).forEach(function (k) { w[k] = f[k]; }); w._lesson = 1; window.sendGanttQaMessage = w;
        setTimeout(function () { load().catch(function () { }); }, 20000);
    })();
})();
