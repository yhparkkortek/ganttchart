// ⏱ 111-insa-guide.js — 인사관리 명령의 첫 안내(가이드 칩 질문) (2026-12-14 사용자 요청)
//
//  사용자: "처음 사용자가 인사관리 명령 내릴 때 가이드 잡아줘 — 몇 시까지 연장근무 하실 계획이세요? 오늘인가요?
//          20시까지 주로 하셨는데 20시로 설정해 드릴까요? 식사 하시나요? 신청사유는 (간트 일일 업무에서 찾아서) 이런
//          업무로 적어 드릴까요? 등등 가이드 칩 질문 적용해줘"
//
//  왜: "연장근무 신청해줘" 한 마디는 날짜·종료시각·식사·사유가 다 빠져 있다. 그대로 AI 도구 루프에 넘기면 AI 가
//      지어내지 말라는 규칙(js/41 insa_fill_overtime desc)과 부딪혀 되묻거나, 엉뚱한 값을 채운다.
//  어떻게: 빠진 칸만 하나씩 **칩**으로 묻는다(칩을 누르면 그 값이 입력창으로 들어가 다시 이 파일로 온다 — 기존 공용
//      `_ganttQaShowConfirmButtons` 그대로, 새 UI 없음). 칩 대신 글로 답해도 된다(텔레그램도 그래서 된다).
//      ① 날짜 — 오늘/내일, 그 날 이미 진행 중인 연장근무 신청서가 있으면 알린다(인사관리 '연장근무 신청내역', 읽기만)
//      ② 종료 시각 — 인사관리 근무 달력의 **실제 퇴근 시각**에서 30분 단위로 가장 잦은 값을 먼저 권한다(지어내지 않음)
//      ③ 저녁 식사 — 식사/해당없음 (점심은 묻지 않는다 — 안 주면 도구가 기존값을 유지)
//      ④ 사유 — 그 날 일일보고에 적은 업무 → 없으면 간트에서 그 날 내 업무(js/63 dailyDraftQa, AI 0회)
//      다 모이면 쓰기 초안(insa_fill_overtime)을 **바로** 만든다(AI 0회) — [실행]을 눌러도 칸만 채우고 [등록]은 사람이 누른다.
//  "인사관리" 처럼 막연한 말이면 할 수 있는 일을 칩으로 보여 준다.
//  데이터: INSA_GUIDE. 끄기 localStorage gantt_insa_guide_off=1.
(function () {
    'use strict';
    if (window._insaGuideInstalled) return;
    window._insaGuideInstalled = true;
    var T = function (k, e) { return window._t ? window._t(k, e) : k; };
    var BACKEND = 'http://127.0.0.1:5000';

    window.INSA_GUIDE = window.INSA_GUIDE || {
        otWord: /(연장\s*근무|야근|잔업|특근)/,
        otAct: /신청|올려|올리|등록|하려|할\s*거|할게|할래|해야|채워|작성|넣어|잡아/,
        otRead: /내역|목록|현황|보여|조회|몇\s*(건|시간)|확인해|알려/,
        vague: /^\s*(인사\s*관리|근태|인사\s*시스템)\s*(뭐|어떻게|도와|메뉴|기능|할\s*수|사용|쓰는|좀|해줘|\?|$)/,
        stepMin: 30,          // 종료 시각 칩 간격(인사관리는 분 00/30 만 받는다)
        overMin: '18:30',     // 이보다 늦게 나간 날만 '연장근무 한 날' 로 센다
        // 🗓 근무계획 수정(2026-12-14 사용자 요청 "근무계획 수정 신청에도 가이드 칩")
        wpWord: /근무\s*계획|근무\s*시간|출근\s*시간|퇴근\s*시간|출퇴근\s*시간|조기\s*퇴근|일찍\s*(퇴근|나가)|늦게\s*(출근|나와)|조퇴|지각\s*신청/,
        wpAct: /수정|변경|바꿔|바꾸|조정|당겨|늦춰|앞당|미뤄|신청|하려|할\s*거|할게|해야/,
        wpStarts: ['08:00', '08:30', '09:00', '09:30', '10:00'],
        wpEnds: ['16:00', '17:00', '18:00'],
        wpReasons: ['개인 사정', '병원 진료', '업무 일정 조정', '외근·출장 일정'],
        wpSubject: '근무계획 수정 신청',
        timeChips: 4,
        reasonChips: 4,
        reasonMax: 80,
        ttlMin: 15,           // 가이드가 이만큼 묵으면 버린다
        menu: [
            ['⏱ 오늘 연장근무 신청', '오늘 연장근무 신청해줘'],
            ['🗓 근무계획 수정 신청', '근무계획 수정 신청해줘'],
            ['📅 이번 달 근무 달력', '인사관리 근무 계획 화면 보여줘'],
            ['🧾 연장근무 신청내역', '연장근무 신청내역 보여줘'],
            ['🌴 연차 사용 계획 현황', '내 연차휴가 사용계획 현황 알려줘']
        ]
    };
    var P = window.INSA_GUIDE;
    var CHIP = /^\s*⏱\s*(날짜|종료|출근|퇴근|저녁|사유|직접|취소)\s*(.*)$/;

    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function dayName(s) { var d = new Date(s + 'T00:00:00'); return ['일', '월', '화', '수', '목', '금', '토'][d.getDay()]; }
    function mmdd(s) { return (+s.slice(5, 7)) + '/' + (+s.slice(8, 10)) + '(' + dayName(s) + ')'; }
    function toMin(hm) { var m = /^(\d{1,2}):(\d{2})$/.exec(hm || ''); return m ? (+m[1]) * 60 + (+m[2]) : -1; }
    function fromMin(n) { return pad(Math.floor(n / 60)) + ':' + pad(n % 60); }

    /** 말에서 날짜를 읽는다 — 오늘/내일/모레/12-15/12/15/15일 */
    window._insaGuideDateOf = function (q) {
        var now = new Date(), d = null, m;
        if (/모레/.test(q)) { d = new Date(now); d.setDate(d.getDate() + 2); }
        else if (/내일/.test(q)) { d = new Date(now); d.setDate(d.getDate() + 1); }
        else if (/오늘|금일/.test(q)) d = now;
        else if ((m = /(20\d\d)[-./](\d{1,2})[-./](\d{1,2})/.exec(q))) d = new Date(+m[1], +m[2] - 1, +m[3]);
        else if ((m = /(?:^|[^\d])(\d{1,2})\s*[/.월-]\s*(\d{1,2})\s*일?(?!\d)/.exec(q))) d = new Date(now.getFullYear(), +m[1] - 1, +m[2]);
        else if ((m = /(?:^|[^\d:])(\d{1,2})\s*일(?![가-힣])/.exec(q))) d = new Date(now.getFullYear(), now.getMonth(), +m[1]);
        return d && !isNaN(d) ? ymd(d) : '';
    };
    /** 말에서 종료 시각을 읽는다 — 21:30 · 21시 · 21시 반 · 9시(저녁 말이면 +12). 분은 30분 단위로 맞춘다 */
    window._insaGuideTimeOf = function (q) {
        var m = /(\d{1,2})\s*:\s*(\d{2})/.exec(q) || /(\d{1,2})\s*시\s*(반|30\s*분?|00\s*분?)?/.exec(q);
        if (!m) return '';
        var h = +m[1], mi = m[2] === '반' || /^30/.test(m[2] || '') ? 30 : (+(m[2] || 0) || 0);
        if (h < 12 && h >= 1 && h <= 11 && (/저녁|밤|오후/.test(q) || h <= 11)) h += 12;
        if (h > 24) return '';
        mi = mi >= 30 ? 30 : 0;
        return pad(h) + ':' + pad(mi);
    };
    /** 출근 쪽 시각 — 아침 시각은 +12 하지 않는다(10시 출근 = 10:00) */
    function startOf(q) {
        var m = /(\d{1,2})\s*:\s*(\d{2})/.exec(q) || /(\d{1,2})\s*시\s*(반|30\s*분?)?/.exec(q);
        if (!m) return '';
        var h = +m[1], mi = (m[2] === '반' || /^30/.test(m[2] || '')) ? 30 : (+(m[2] || 0) >= 30 ? 30 : 0);
        if (h >= 1 && h <= 5) h += 12;
        return h <= 23 ? pad(h) + ':' + pad(mi) : '';
    }
    /** 근무계획 말에서 출근·퇴근을 가른다 — "출근 10시" / "16시 퇴근" / "10시~16시" / 시각 하나뿐이면 퇴근 */
    window._insaGuideWpTimes = function (q) {
        var out = {}, m;
        if ((m = /(\d{1,2}(?::\d{2}|\s*시(?:\s*반)?))\s*[~\-부터]+\s*(\d{1,2}(?::\d{2}|\s*시(?:\s*반)?))/.exec(q))) { out.start = startOf(m[1]); out.end = window._insaGuideTimeOf(m[2]); return out; }
        var sm = /출근\D{0,6}(\d{1,2}(?::\d{2}|\s*시(?:\s*반)?))|(\d{1,2}(?::\d{2}|\s*시(?:\s*반)?))\s*(?:에|까지)?\s*출근/.exec(q);
        var em = /퇴근\D{0,6}(\d{1,2}(?::\d{2}|\s*시(?:\s*반)?))|(\d{1,2}(?::\d{2}|\s*시(?:\s*반)?))\s*(?:에|까지)?\s*(퇴근|까지)/.exec(q);
        if (sm) out.start = startOf(sm[1] || sm[2]);
        if (em) out.end = window._insaGuideTimeOf(em[1] || em[2]);
        if (!sm && !em) { var t = window._insaGuideTimeOf(q); if (t) out.end = t; }
        return out;
    };
    /** 근무 달력 글에서 그 날짜의 계획 시각 */
    function planOf(calText, date) {
        if (!calText || date.slice(0, 7) !== ymd(new Date()).slice(0, 7)) return '';
        var d = +date.slice(8, 10);
        var re = new RegExp('(?:^|\\n)\\s*(?:[^\\n\\d]*\\s)?' + d + '\\s*\\n(?:[^\\n]*\\n){0,2}?\\s*계획\\s*(\\d{1,2}:\\d{2})\\s*~\\s*(\\d{1,2}:\\d{2})');
        var m = re.exec(calText);
        return m ? m[1] + '~' + m[2] : '';
    }
    function mealOf(q) {
        if (/안\s*(먹|함|해)|해당\s*없|굶|아니|없이|안\s*하/.test(q)) return '해당없음';
        if (/식사|먹|네|예|응|함\b|할게|합니다/.test(q)) return '식사';
        return '';
    }

    // ── 인사관리 읽기(조회만) ──────────────────────────────────────────────
    async function insaScreen(code) {
        try {
            var r = await fetch(BACKEND + '/insa/screen?code=' + encodeURIComponent(code), { cache: 'no-store' });
            var j = await r.json();
            return j && j.ok ? String(j.text || '') : '';
        } catch (e) { return ''; }
    }
    /** 근무 달력 글에서 지난 날의 실제 퇴근 시각 → 30분 단위로 내린 값의 빈도 */
    window._insaGuideEndStats = function (calText) {
        var today = ymd(new Date()), cnt = {}, n = 0;
        var thisM = today.slice(0, 7);
        // 날짜 칸: "14\n⊙ 선택근무\n계획 09:00 ~ 18:00\n출퇴근 08:56 ~ :" — 숫자 줄 다음 "출퇴근 HH:MM ~ HH:MM"
        var re = /(?:^|\n)\s*(?:[^\n\d]*\s)?(\d{1,2})\s*\n(?:[^\n]*\n){0,3}?\s*출퇴근\s*(\d{1,2}:\d{2})?\s*~\s*(\d{1,2}:\d{2})/g, m;
        while ((m = re.exec(calText))) {
            var day = +m[1], out = m[3];
            if (!out || day < 1 || day > 31) continue;
            var ds = thisM + '-' + pad(day);
            if (ds >= today) continue;               // 지난 날만(오늘·앞날의 '출퇴근 ~ 18:00' 은 예정 표시)
            var mn = toMin(out);
            if (mn <= toMin(P.overMin)) continue;    // 정시 퇴근은 연장근무가 아니다
            var k = fromMin(Math.floor(mn / P.stepMin) * P.stepMin);
            cnt[k] = (cnt[k] || 0) + 1; n++;
        }
        var top = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || toMin(b) - toMin(a); });
        return { n: n, cnt: cnt, top: top };
    };
    /** 연장근무 신청내역 글에서 그 날짜의 진행 중 문서번호 */
    function pendingOt(listText, date) {
        var out = [], re = /(OW-\d{8}-\d+)\s+(\S+)\s+(\d{4}-\d{2}-\d{2})/g, m;
        while ((m = re.exec(listText))) if (m[3] === date) out.push(m[1] + ' ' + m[2]);
        return out;
    }

    // ── 대화 ───────────────────────────────────────────────────────────────
    function inp() { return document.getElementById('gantt-qa-input'); }
    function say(userText, aiText, buttons) {
        var H = window._ganttQaHistory = window._ganttQaHistory || [];
        if (userText) H.push({ role: 'user', text: userText });
        var i = inp(); if (i) i.value = '';
        if (buttons && buttons.length && window._ganttQaShowConfirmButtons) { window._ganttQaShowConfirmButtons(aiText, buttons); _myBtnId = window._ganttQaPendingConfirmButtons && window._ganttQaPendingConfirmButtons.id; }
        else H.push({ role: 'ai', text: aiText });
        if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
    }
    function chip(label, value, style) { return { label: label, value: value, style: style || 'neutral' }; }
    function cancelChip() { return chip(T('그만두기', 'Cancel'), '⏱ 취소', 'cancel'); }

    var G = null;   // { date, end, dinner, reason, hist, pend, step, at, first }
    var _myBtnId = null;
    /** 가이드를 접을 때 내가 띄운 칩도 거둔다 — 남겨 두면 다음 질문이 그 칩의 단계로 붙잡혀 같은 질문(저녁 식사?)이 다시 떴다(2026-12-14 실측) */
    function drop() {
        G = null;
        var pb = window._ganttQaPendingConfirmButtons;
        if (pb && _myBtnId && pb.id === _myBtnId) window._ganttQaPendingConfirmButtons = null;
        _myBtnId = null;
    }
    function alive() { return G && Date.now() - G.at < P.ttlMin * 60000; }

    async function loadHistory() {
        if (G.hist !== undefined) return;
        G.hist = null; G.pendText = '';
        var gate = window._insaEnsureLogin ? await window._insaEnsureLogin(function () {}) : { ok: true };
        if (!gate || !gate.ok) { G.loginMsg = (gate && gate.message) || T('인사관리 로그인 실패', 'HR login failed'); return; }
        // ⚠️ 차례로 — 백엔드는 인사관리 탭 하나로 메뉴를 눌러 읽어서, 동시에 부르면 한쪽이 다른 화면 글을 받는다(실측)
        var cal = await insaScreen('11');
        G.cal = cal || '';
        if (cal) G.hist = window._insaGuideEndStats(cal);
        G.pendText = (await insaScreen('OW')) || '';
    }

    async function next(userText) {
        G.at = Date.now();
        if (G.kind === 'wp') return nextWp(userText);
        var head = '';
        if (G.first) {
            head = T('👋 인사관리 연장근무 신청을 도와 드릴게요. 빠진 것만 하나씩 여쭙고, 끝나면 신청서 **칸만 채운 초안**을 만듭니다 — [등록]은 인사관리 화면에서 직접 누르세요. 칩 대신 글로 답해도 됩니다.\n\n',
                     '👋 I will help with an overtime request — one question at a time, then a draft that only fills the form (you press Register).\n\n');
            G.first = false;
        }
        // ① 날짜
        if (!G.date) {
            var t0 = new Date(), t1 = new Date(); t1.setDate(t1.getDate() + 1);
            var a = ymd(t0), b = ymd(t1);
            say(userText, head + '📅 ' + T('언제 연장근무 하실 계획인가요? 오늘인가요?', 'Which day? Today?'),
                [chip('오늘 ' + mmdd(a), '⏱ 날짜 ' + a, 'confirm'), chip('내일 ' + mmdd(b), '⏱ 날짜 ' + b), cancelChip()]);
            return;
        }
        // ② 종료 시각
        if (!G.end) {
            await loadHistory();
            var L = [head + '🕘 ' + T(mmdd(G.date) + ' — 몇 시까지 연장근무 하실 계획이세요?', 'Until what time on ' + G.date + '?')];
            var pend = pendingOt(G.pendText || '', G.date);
            if (pend.length) L.push('⚠️ ' + T('이 날짜로 이미 진행 중인 연장근무 신청서가 있습니다: ', 'Already in progress for this date: ') + pend.join(', ') + T(' — 시간을 바꾸려면 그 문서를 먼저 확인하세요.', ''));
            var tops = (G.hist && G.hist.top) || [];
            var btn = [];
            if (tops.length) {
                L.push(T('최근 근무 달력에서 연장근무 한 날 ' + G.hist.n + '일 중 **' + tops[0] + '** 퇴근이 ' + G.hist.cnt[tops[0]] + '번으로 가장 많았습니다 — ' + tops[0] + ' 로 설정해 드릴까요?',
                         'Your most common end time recently: ' + tops[0]));
                tops.slice(0, P.timeChips).forEach(function (k, i) { btn.push(chip((i ? '' : '⭐ ') + k + (i ? '' : T(' (주로)', ' (usual)')), '⏱ 종료 ' + k, i ? 'neutral' : 'confirm')); });
            } else {
                L.push(G.loginMsg ? 'ℹ️ ' + G.loginMsg + T(' — 지난 퇴근 시각을 못 봐서 흔한 시각만 보여 드립니다.', ' — showing common times.')
                                  : T('지난 퇴근 기록을 찾지 못해 흔한 시각만 보여 드립니다.', 'No history found.'));
                ['20:00', '20:30', '21:00', '21:30'].forEach(function (k) { btn.push(chip(k, '⏱ 종료 ' + k)); });
            }
            L.push(T('다른 시각이면 "21시 반까지" 처럼 적어 주세요.', 'Or type e.g. "21:30".'));
            btn.push(cancelChip());
            say(userText, L.join('\n'), btn);
            return;
        }
        // ③ 저녁 식사
        if (!G.dinner) {
            say(userText, head + '🍚 ' + T(G.end + ' 까지 — 저녁 식사 하시나요?', 'Dinner?'),
                [chip(T('식사함', 'Yes'), '⏱ 저녁 식사', 'confirm'), chip(T('식사 안 함', 'No'), '⏱ 저녁 해당없음'), cancelChip()]);
            return;
        }
        // ④ 사유
        if (!G.reason) {
            var cands = [];
            try {
                var d = window.dailyDraftQa ? await window.dailyDraftQa(G.date) : null;
                var saved = d && d.saved && d.saved.items || [];
                saved.forEach(function (it) { if (it && it.name) cands.push(it.name); });
                ((d && d.items) || []).forEach(function (it) { if (it && it.name && cands.indexOf(it.name) < 0) cands.push(it.name); });
                G.reasonSrc = saved.length ? T('그 날 일일보고', 'daily report') : T('간트의 그 날 내 업무', 'your Gantt tasks');
            } catch (e) { /* 후보 없이 */ }
            // 일일보고·열린 프로젝트에 없으면 내 프로젝트 전부의 간트에서 그 날에 걸친 내 업무(js/99, AI 0회) — 그 날 시작한 것 먼저, 짧은 것 먼저
            if (!cands.length && window._qaGanttDatesParse && window._qaAllSourcesFor && window._qaGanttDatesPick) {
                try {
                    var pz = window._qaGanttDatesParse('오늘 내 업무 일정'), d0 = new Date(G.date + 'T00:00:00'), d1 = new Date(G.date + 'T23:59:59');
                    pz.range = [d0, d1]; pz.period = null; pz.mine = true;
                    var gs = await window._qaAllSourcesFor('내 업무'), rows = [];
                    (gs.srcs || []).forEach(function (sx) {
                        var pj = String(sx.label || '').split(' · ')[0];
                        ((window._qaGanttDatesPick(pz, new Date(), sx) || {}).rows || []).forEach(function (x) {
                            rows.push({ t: String(x.name || '').replace(/^📧\s*/, '').replace(/\*+$/, '').trim(), pj: pj, s0: x.start === d0.getTime() ? 0 : 1, span: (x.end || x.start) - (x.start || x.end) });
                        });
                    });
                    rows.sort(function (a, b) { return a.s0 - b.s0 || a.span - b.span; });
                    rows.forEach(function (r) { var c = (r.pj ? r.pj.slice(0, 24) + ' — ' : '') + r.t; if (r.t && cands.indexOf(c) < 0) cands.push(c); });
                    if (rows.length) G.reasonSrc = T('간트의 그 날 내 업무', 'your Gantt tasks');
                } catch (e) { /* 후보 없이 */ }
            }
            cands = cands.map(function (s) { return String(s).replace(/\s+/g, ' ').trim().slice(0, P.reasonMax); }).filter(Boolean).slice(0, P.reasonChips);
            var L2 = [head + '📝 ' + T('신청 사유는 뭐라고 적을까요?', 'What reason should I write?')];
            if (cands.length) L2.push(T(G.reasonSrc + '에서 찾은 업무입니다 — 이 업무로 적어 드릴까요?', 'From ' + G.reasonSrc + ':'));
            else L2.push(T('그 날 일일보고·간트에서 내 업무를 찾지 못했습니다 — 사유를 그대로 적어 주세요.', 'No tasks found — type the reason.'));
            L2.push(T('직접 적으려면 입력창에 사유를 그대로 쓰세요.', 'Or type your own.'));
            var b2 = cands.map(function (c, i) { return chip('📌 ' + c, '⏱ 사유 ' + c, i ? 'neutral' : 'confirm'); });
            b2.push(cancelChip());
            say(userText, L2.join('\n'), b2);
            return;
        }
        // ⑤ 초안
        var args = { date: G.date, end: G.end, dinner: G.dinner, remark: G.reason };
        var q = T('연장근무 신청 — ', 'Overtime — ') + mmdd(G.date) + ' ~' + G.end + ' · ' + T('저녁 ', 'dinner ') + G.dinner + ' · ' + T('사유: ', 'reason: ') + G.reason;
        var dr = window._qaMakeWriteDraft ? window._qaMakeWriteDraft('insa_fill_overtime', args, { question: q }) : null;
        G = null;
        if (dr && dr.ok) {
            say(userText, window._qaWriteDraftText(dr) + '\n\nℹ️ ' + T('[실행]을 눌러도 인사관리 신청서 **칸만 채웁니다** — 화면을 확인하고 [등록]은 직접 누르세요. 시작 시각은 그 날 기존 계획을 그대로 둡니다.', 'Run only fills the form; press Register yourself.'),
                [{ label: '✅ ' + T('실행', 'Run'), value: '쓰기확정 ' + dr.nonce, style: 'confirm' }, { label: T('취소', 'Cancel'), value: '쓰기취소', style: 'cancel' }]);
        } else {
            say(userText, '⚠️ ' + ((dr && dr.message) || T('초안을 만들지 못했습니다.', 'Could not make a draft.')));
        }
    }

    // ── 🗓 근무계획 수정 ──────────────────────────────────────────────────
    async function nextWp(userText) {
        var head = '';
        if (G.first) {
            head = T('👋 근무계획 수정 신청을 도와 드릴게요. 빠진 것만 하나씩 여쭙고, 끝나면 신청서 **칸만 채운 초안**을 만듭니다 — [등록]은 인사관리 화면에서 직접 누르세요. 칩 대신 글로 답해도 됩니다.\n\n',
                     '👋 I will help with a work-plan change — one question at a time, then a draft that only fills the form.\n\n');
            G.first = false;
        }
        if (!G.date) {
            var t0 = new Date(), btn = [];
            for (var k = 0; k < 3; k++) { var d = new Date(t0); d.setDate(d.getDate() + k); var s1 = ymd(d); btn.push(chip((k === 0 ? '오늘 ' : k === 1 ? '내일 ' : '모레 ') + mmdd(s1), '⏱ 날짜 ' + s1, k ? 'neutral' : 'confirm')); }
            btn.push(cancelChip());
            say(userText, head + '📅 ' + T('어느 날 근무계획을 바꾸시나요? (다른 날이면 "12/18" 처럼 적어 주세요)', 'Which day? (or type e.g. 12/18)'), btn);
            return;
        }
        if (!G.start && !G.end) {
            await loadHistory();
            var plan = planOf(G.cal, G.date);
            var L = [head + '🕘 ' + T(mmdd(G.date) + ' — 어떻게 바꾸실 건가요?', 'How should ' + G.date + ' change?')];
            L.push(plan ? T('지금 계획은 **' + plan + '** 입니다.', 'Current plan: ' + plan) : (G.loginMsg ? 'ℹ️ ' + G.loginMsg : T('그 날 지금 계획은 확인하지 못했습니다.', 'Could not read the current plan.')));
            L.push(T('바꿀 쪽만 고르면 다른 쪽은 지금 계획을 그대로 둡니다. 둘 다면 "10시~16시" 처럼 적어 주세요.', 'Pick one side, or type e.g. 10:00~16:00.'));
            var cur = plan.split('~'), btn2 = [];
            P.wpEnds.forEach(function (e) { if (e !== cur[1]) btn2.push(chip(T('퇴근 ', 'End ') + e, '⏱ 퇴근 ' + e)); });
            ((G.hist && G.hist.top) || []).slice(0, 1).forEach(function (e) { if (e !== cur[1]) btn2.push(chip(T('퇴근 ', 'End ') + e + T(' (연장 때 주로)', ' (usual OT)'), '⏱ 퇴근 ' + e)); });
            P.wpStarts.forEach(function (s2) { if (s2 !== cur[0]) btn2.push(chip(T('출근 ', 'Start ') + s2, '⏱ 출근 ' + s2)); });
            btn2.push(cancelChip());
            say(userText, L.join('\n'), btn2);
            return;
        }
        if (G.end && toMin(G.end) > toMin(P.overMin) && !G.dinner) {
            say(userText, '🍚 ' + T(G.end + ' 퇴근이면 저녁 시간이 걸립니다 — 저녁 식사 하시나요?', 'Dinner?'),
                [chip(T('식사함', 'Yes'), '⏱ 저녁 식사', 'confirm'), chip(T('식사 안 함', 'No'), '⏱ 저녁 해당없음'), cancelChip()]);
            return;
        }
        if (!G.reason) {
            say(userText, '📝 ' + T('신청 사유는 뭐라고 적을까요? (직접 적어도 됩니다)', 'Reason? (or type your own)'),
                P.wpReasons.map(function (r, i) { return chip('📌 ' + r, '⏱ 사유 ' + r, i ? 'neutral' : 'confirm'); }).concat([cancelChip()]));
            return;
        }
        var args = { date: G.date, subject: P.wpSubject, content: G.reason };
        if (G.start) args.start = G.start;
        if (G.end) args.end = G.end;
        if (G.dinner) args.dinner = G.dinner;
        var q = T('근무계획 수정 — ', 'Work plan — ') + mmdd(G.date) + ' ' + (G.start || '') + '~' + (G.end || '') + ' · ' + T('사유: ', 'reason: ') + G.reason;
        var dr = window._qaMakeWriteDraft ? window._qaMakeWriteDraft('insa_fill_workplan', args, { question: q }) : null;
        G = null;
        if (dr && dr.ok) {
            say(userText, window._qaWriteDraftText(dr) + '\n\nℹ️ ' + T('[실행]을 눌러도 인사관리 신청서 **칸만 채웁니다** — 화면을 확인하고 [등록]은 직접 누르세요. 안 적은 쪽 시각은 그 날 기존 계획을 그대로 둡니다.', 'Run only fills the form; press Register yourself.'),
                [{ label: '✅ ' + T('실행', 'Run'), value: '쓰기확정 ' + dr.nonce, style: 'confirm' }, { label: T('취소', 'Cancel'), value: '쓰기취소', style: 'cancel' }]);
        } else {
            say(userText, '⚠️ ' + ((dr && dr.message) || T('초안을 만들지 못했습니다.', 'Could not make a draft.')));
        }
    }

    function fillFrom(q) {
        if (G.kind === 'wp') {
            if (!G.date) G.date = window._insaGuideDateOf(q);
            var tw = window._insaGuideWpTimes(q); if (tw.start) G.start = tw.start; if (tw.end) G.end = tw.end;
            if (!G.dinner && /식사|밥|저녁/.test(q)) G.dinner = mealOf(q) || undefined;
            var rw = /사유\s*[:：는은]?\s*(.+)$/.exec(q); if (!G.reason && rw) G.reason = rw[1].trim().slice(0, 200);
            return;
        }
        if (!G.date) G.date = window._insaGuideDateOf(q);
        if (!G.end) { var t = /까지|종료|퇴근|\d\s*시|\d:\d\d/.test(q) ? window._insaGuideTimeOf(q) : ''; if (t) G.end = t; }
        if (!G.dinner && /식사|밥|저녁/.test(q)) G.dinner = mealOf(q);
        var rm = /사유\s*[:：는은]?\s*(.+)$/.exec(q); if (!G.reason && rm) G.reason = rm[1].trim().slice(0, 200);
    }

    /** 이 질문을 가이드가 맡는가 — 맡으면 true(답을 이미 그렸다) */
    // ── 🏥 의료비 신청서 (2026-12-30 사용자 요청 "직접 작성 못하는거?") ─────────────
    /** 붙여 넣은 표 → {rows, bad: 못 읽은 줄, sum: 적힌 합계}. 금액과 이름은 AI 를 거치지 않는다 */
    window._insaMedParse = function (text) {
        var out = { rows: [], bad: [], sum: 0 }, D = '(20\\d\\d)\\s*[-./]\\s*(\\d{1,2})\\s*[-./]\\s*(\\d{1,2})', p2 = function (n) { return ('0' + n).slice(-2); };
        var re = new RegExp('(본인|배우자|자녀)[\\s|·]+([가-힣A-Za-z]{2,20})[\\s|·]+' + D + '(?:[\\s|~]+' + D + ')?[\\s|]+(.+?)[\\s|]+([\\d,]+)\\s*원?[\\s|]*$');
        String(text || '').split(/\n/).forEach(function (l) {
            var s = l.replace(/\s+$/, ''), t = /^[\s|]*(합계|총계|계)\D*([\d,]+)/.exec(s), m = re.exec(s);
            if (t) { out.sum = +t[2].replace(/,/g, ''); return; }
            if (!m) { if (/(본인|배우자|자녀)[\s|·]/.test(s) && /\d{1,3}(,\d{3})+|20\d\d/.test(s)) out.bad.push(s.trim().slice(0, 60)); return; }
            var c = m[9].split(/\s*[\t|]\s*/).filter(Boolean); if (c.length < 2) { var k = /^(.+?)\s+(\S+)$/.exec(m[9].trim()); c = k ? [k[1], k[2]] : c; }
            if (!/[\t|]/.test(m[9]) && m[9].trim().split(/\s+/).length > 2) c = [];   // 띄어쓰기로만 나눈 줄은 병원 이름이 어디까지인지 모른다
            if (c.length !== 2) { out.bad.push(s.trim().slice(0, 60)); return; }
            var a = m[3] + '-' + p2(m[4]) + '-' + p2(m[5]); out.rows.push({ who: m[1], name: m[2], start: a, end: m[6] ? m[6] + '-' + p2(m[7]) + '-' + p2(m[8]) : a, place: c[0].trim(), item: c[1].trim(), cost: +m[10].replace(/,/g, '') });
        });
        return out;
    };
    var MED9 = 0;
    /** 진료 내역으로 보이는 글인가 — 가족 이름과 병원이 든 글이라, 못 읽는 줄뿐이어도 AI 로 넘기지 않는다 */
    function medTable(q) {
        var R = window._insaMedParse(q), on = MED9 && Date.now() - MED9 < P.ttlMin * 6e4, n = String(q).split(/\n/).filter(function (l) { return /\d/.test(l) && /(20\d\d|\d{1,2}[-./월]\s*\d{1,2})/.test(l); }).length;
        if (R.rows.length || R.bad.length) return on || /병원|의원|약국|치료|진료/.test(q); return !!on && n > 0 && !/[?？]|언제|뭐|알려|메일/.test(q);
    }
    async function medical(q) {
        var R = window._insaMedParse(q), won = function (n) { return n.toLocaleString('en-US') + '원'; };
        if (!R.rows.length && !R.bad.length && MED9 && /\d/.test(q) && !/작성|신청/.test(q)) { say(q, '⚠️ 붙여 넣으신 글에서 진료 내역을 읽지 못했습니다. 줄마다 구분(본인·배우자·자녀), 이름, 날짜, 병원, 과목, 금액이 있는지 봐 주세요. 엑셀에서 복사하시면 칸이 잘 나뉩니다. 그만두시려면 아래를 누르세요.\n\n_(이 글은 AI 로 보내지 않았습니다)_', [cancelChip()]); return true; }
        if (!R.rows.length && !R.bad.length) {
            MED9 = Date.now(); say(q, '🏥 **의료비 신청서의 칸을 채워 드릴게요.** 진료 내역 표를 복사해 붙여 넣어 주세요. 한 줄에 한 건, 이런 차례입니다.\n\n구분(본인·배우자·자녀) · 치료대상자 · 시작일 · 종료일 · 치료장소 · 진료과목 · 본인부담금\n\n영수증의 비급여 금액은 신청할 수 없으니 빼고 적어 주세요.', [cancelChip()]); return true;
        }
        if (R.bad.length) { MED9 = Date.now(); say(q, '⚠️ 읽지 못한 줄이 ' + R.bad.length + '개 있어 채우지 않았습니다. 빠진 칸을 적어 표를 다시 붙여 넣어 주세요. 엑셀에서 복사하시면 칸이 잘 나뉩니다.\n\n' + R.bad.slice(0, 8).map(function (x) { return '- ' + x; }).join('\n')); return true; }
        MED9 = 0; var tot = R.rows.reduce(function (a, x) { return a + x.cost; }, 0), by = {}, mon = {}; R.rows.forEach(function (x) { var k = x.who + ' ' + x.name; by[k] = by[k] || { n: 0, c: 0 }; by[k].n++; by[k].c += x.cost; mon[x.start.slice(0, 7)] = 1; });
        if (R.sum && R.sum !== tot) { say(q, '⚠️ 줄을 더하면 ' + won(tot) + '인데 표의 합계는 ' + won(R.sum) + '이라 채우지 않았습니다. 표를 확인해 주세요.'); return true; }
        var up = await fetch('http://127.0.0.1:5000/insa/fill-medical', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"rows":[]}' }).then(function (x) { return x.status; }).catch(function () { return 0; });
        if (up !== 200) { say(q, up ? '⚠️ 의료비 신청서를 채우는 기능은 이 PC 의 백엔드를 업데이트하고 다시 시작한 뒤에 됩니다.' : '⚠️ 이 PC 의 백엔드에 연결하지 못했습니다.'); return true; }
        var ms = Object.keys(mon).sort(), sj = ms.length === 1 ? ms[0].slice(0, 4) + '년 ' + (+ms[0].slice(5)) + '월 의료비 신청' : '의료비 신청', dr = window._qaMakeWriteDraft('insa_fill_medical', { rows: R.rows, subject: sj }, { question: q });
        if (!dr || !dr.ok) { say(q, '⚠️ ' + ((dr && dr.message) || '초안을 만들지 못했습니다.')); return true; }
        say(q, '🏥 **의료비 신청서에 ' + R.rows.length + '건, ' + won(tot) + '을 채울까요?**\n\n' + Object.keys(by).map(function (k) { return '- ' + k + ': ' + by[k].n + '건 ' + won(by[k].c); }).join('\n') + '\n- 제목: ' + sj + (ms.length > 1 ? '\n\n⚠️ 여러 달(' + ms.join(', ') + ')의 진료가 섞여 있습니다. 한 달씩 신청하는지 확인해 주세요.' : '') + '\n\n[실행]을 누르면 인사관리 신청서를 새 탭에 열어 **칸만 채웁니다.** 증빙서류 첨부와 [등록]은 직접 하셔야 합니다. 비급여 금액이 들어 있으면 빼 주세요.\n\n_(표에 적힌 그대로 — AI 호출 0회)_',
            [{ label: '✅ 실행', value: '쓰기확정 ' + dr.nonce, style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]);
        return true;
    }

    window._insaGuideHandle = async function (q) {
        if (localStorage.getItem('gantt_insa_guide_off') === '1') return false;
        q = String(q || '').trim();
        if (!q) return false;
        if (q === '⏱ 취소') MED9 = 0;
        if (/의료비/.test(q.slice(0, 200)) && /작성|신청|입력|채워|올려|등록/.test(q.slice(0, 200)) && !/내역\s*(보|조회|알)|얼마|언제|어떻게|방법|한도|규정/.test(q.split('\n')[0]) && q.split('\n')[0].length < 60
            || medTable(q)) return await medical(q);

        var m = CHIP.exec(q);
        if (m) {
            if (m[1] === '취소') { drop(); say(q, T('인사관리 안내를 그만둡니다.', 'Cancelled.')); return true; }
            if (!alive()) { say(q, T('안내가 오래되어 끝났습니다 — "연장근무 신청해줘"·"근무계획 수정 신청해줘" 로 다시 시작해 주세요.', 'Guide expired — start again.')); return true; }
            var v = m[2].trim();
            if (m[1] === '날짜') G.date = v;
            else if (m[1] === '종료' || m[1] === '퇴근') G.end = v;
            else if (m[1] === '출근') G.start = v;
            else if (m[1] === '저녁') G.dinner = v;
            else if (m[1] === '사유') G.reason = v.slice(0, 200);
            await next(q);
            return true;
        }
        if (G && !alive()) drop();
        // 가이드 중에 글로 답한 경우 — 지금 묻는 칸만 받는다
        if (alive() && q.length <= 120 && !P.otRead.test(q)) {
            // ⚠️ 받은 값이 있을 때만 넣는다 — 빈 값('')을 넣으면 undefined→'' 로 '바뀜' 이 되어 엉뚱한 질문("SHUFFLER 4.3 JIRA…")까지 붙잡았다(2026-12-14 실측)
            var got = '';
            if (G.kind === 'wp') {
                if (!G.date) { got = q.length <= 20 ? window._insaGuideDateOf(q) : ''; if (got) G.date = got; }
                else if (!G.start && !G.end) { var tw2 = q.length <= 30 ? window._insaGuideWpTimes(q) : {}; if (tw2.start) G.start = tw2.start; if (tw2.end) G.end = tw2.end; got = tw2.start || tw2.end || ''; }
                else if (G.end && toMin(G.end) > toMin(P.overMin) && !G.dinner) { got = mealOf(q); if (got) G.dinner = got; }
                else if (!G.reason && !/[?？]$/.test(q) && !/[A-Z]{2,}[A-Z0-9]*-\d+|이슈|조회|보여|알려|찾아/.test(q)) { got = q.slice(0, 200); G.reason = got; }
                if (got) { await next(q); return true; }
                drop();
            }
            else if (!G.date) { got = q.length <= 20 ? window._insaGuideDateOf(q) : ''; if (got) G.date = got; }
            else if (!G.end) { got = window._insaGuideTimeOf(q); if (got) G.end = got; }
            else if (!G.dinner) { got = mealOf(q); if (got) G.dinner = got; }
            else if (!G.reason && !/[?？]$/.test(q) && !/[A-Z]{2,}[A-Z0-9]*-\d+|이슈|조회|보여|알려|찾아/.test(q)) { got = q.slice(0, 200); G.reason = got; }
            if (got) { await next(q); return true; }
            drop();   // 다른 이야기 — 가이드를 접고 원래 길로
        }
        // 막연한 "인사관리" — 할 수 있는 일 칩
        if (P.vague.test(q)) {
            say(q, '🧑‍💼 ' + T('인사관리에서 이런 걸 도와 드릴 수 있어요. 쓰기(신청서)는 **칸만 채우고** [등록]은 직접 누르시면 됩니다.', 'Here is what I can do in HR:'),
                P.menu.map(function (x) { return chip(x[0], x[1]); }));
            return true;
        }
        // 근무계획 수정 — 연장근무 말이 없을 때
        if (!P.otWord.test(q) && P.wpWord.test(q) && P.wpAct.test(q) && !P.otRead.test(q) && !/#G\d+/.test(q)) {
            G = { kind: 'wp', at: Date.now(), first: localStorage.getItem('gantt_insa_guide_seen_wp') !== '1' };
            try { localStorage.setItem('gantt_insa_guide_seen_wp', '1'); } catch (e) { /* 무시 */ }
            fillFrom(q);
            await next(q);
            return true;
        }
        // 연장근무 신청 — 빠진 칸이 있으면 가이드
        if (P.otWord.test(q) && P.otAct.test(q) && !P.otRead.test(q) && !/#G\d+/.test(q)) {
            G = { at: Date.now(), first: localStorage.getItem('gantt_insa_guide_seen') !== '1' };
            try { localStorage.setItem('gantt_insa_guide_seen', '1'); } catch (e) { /* 무시 */ }
            fillFrom(q);
            await next(q);
            return true;
        }
        return false;
    };

    // 가장 바깥에서 감싼다(js/109 보다 늦게 로드)
    (function wrap() {
        var orig = window.sendGanttQaMessage;
        if (!orig) { setTimeout(wrap, 400); return; }
        if (orig._insaGuide) return;
        var w = async function () {
            var i = inp(), q = i ? i.value.trim() : '';
            var done = false;
            try { done = await window._insaGuideHandle(q); } catch (e) { done = false; if (window._issueLog) { try { window._issueLog('insa-guide-fail', String(e && e.message || e)); } catch (e2) { /* 무시 */ } } }
            if (done) return;
            return orig.apply(this, arguments);
        };
        w._insaGuide = true;
        Object.keys(orig).forEach(function (k) { if (!(k in w)) w[k] = orig[k]; });
        window.sendGanttQaMessage = w;
    })();
})();
