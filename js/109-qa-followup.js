// 🔗 [2026-12-11 사용자 요청 "꼬리에 꼬리를 물고 업무 파악"] AI 문답 이어지는 질문 — 앞 답의 표·목록을 가리키는 말을 푼다(AI 0회)
//    실측(62차): "OBSIDIAN 27 JIRA 열린 이슈" 다음 "그 중 황변 이슈 자세히" 가 간트를 새로 뒤져 STELLAR 황변 업무를 냈고,
//    "위 표에서 HW 담당 것만" 은 다른 조회를 다시 했고, "그 중 첫 번째 업무 메일 원문 요약해줘" 는 그룹웨어 메일함 36건을 냈다.
//    → 앞 답(안내 줄 빼고 마지막 진짜 답)의 표·번호 목록에서 줄을 집어
//      ① "위 표에서 X 만" = 그 줄들만 다시 보여 주고(AI 0회)
//      ② "그 중 X / 첫 번째 / 3번" = 그 줄의 #G·JIRA 키로 질문을 바꿔 써서 원래 길로 넘기고
//      ③ "그 담당자·그 사람" = 앞 답(또는 방금 집은 줄)의 담당자 이름으로 바꾼다.
//    모르면(줄을 못 집으면) 질문을 그대로 넘긴다 — 추측해서 바꾸지 않는다. 끄기: localStorage gantt_qa_followup_off=1
(function () {
    'use strict';
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    window.QA_FOLLOWUP = window.QA_FOLLOWUP || {
        // 앞 답을 가리키는 말
        ref: /(그\s*(결재|문서|메일|이슈|업무|목록|자재|부품)\s*(들\s*)?중(에서|에)?|그\s*중(에서|에)?|이\s*중(에서|에)?|위\s*(표|목록|결과|답|리스트)(에서|중에?|의)?|방금\s*(표|목록|답|결과)?(에서|중에?)?|앞\s*(표|목록|답)(에서|중에?)?|목록에서|표에서)/,
        // 걸러 보이기(그 줄들만)
        only: /(것|거|건|줄|업무|이슈)?\s*만\s*(보여\s*줘|추려\s*줘|골라\s*줘|줘|알려\s*줘)?\s*[?？.]?\s*$|만\s*(남겨|필터)/,
        ord: { '첫': 1, '두': 2, '세': 3, '네': 4, '다섯': 5, '여섯': 6, '일곱': 7, '여덟': 8, '아홉': 9, '열': 10 },
        who: /그\s*(담당자|사람|분|담당)|해당\s*담당자/,
        stop: /^(그|중|중에|중에서|이|위|표|표에서|목록|목록에서|결과|답|방금|앞|에서|것|거|건|만|것만|거만|보여줘|보여|줘|알려줘|추려줘|골라줘|담당|담당자|업무|이슈|자세히|상세|내용|좀|해줘)$/
    };
    /** 못 읽은 프로젝트가 있으면 답에 적는다 — 절반 넘게 못 읽었으면 맨 앞에(그 숫자는 믿을 수 없다) */
    function missNote(t) {
        var m = window._qaScanMiss, s = String(window._qaScanNote || ''); window._qaScanMiss = null; window._qaScanNote = ''; if (!m) return s && t.indexOf(s) < 0 ? t + '\n\n' + s : t;
        if (m.n > m.got) return '⚠️ **프로젝트 ' + (m.n + m.got) + '개 중 ' + m.n + '개를 읽지 못해 아래 숫자는 믿을 수 없습니다.** 새로고침한 뒤 다시 물어봐 주세요. (' + m.e + ')\n\n---\n\n' + t;
        return t + '\n\n⚠️ 프로젝트 ' + (m.n + m.got) + '개 중 ' + m.n + '개는 읽지 못해 빠져 있습니다 (' + m.e + ')';
    }
    window._qaMissNote = missNote;
    window._qaLastAnswer = lastAnswer;      // 아래 플래너 묶음도 같은 '앞 답' 을 본다
    function lastAnswer() {
        var H = window._ganttQaHistory || [];
        for (var i = H.length - 1; i >= 0; i--) {
            var m = H[i];
            if (!m || m.role !== 'ai' || m.pending || m.error || m.viz || m.tgResult) continue;   // 그림 말풍선·텔레그램 안내는 답이 아니다
            var t = String(m.text || '');
            if (/^\s*(📄|📱|📂|⏳)/u.test(t)) continue;
            return { m: m, i: i, text: t };
        }
        return null;
    }
    // 앞 답의 줄(표 행·번호 목록·글머리 중 #G/JIRA 키가 있는 것)
    function rowsOf(a) {
        var rows = [], head = null, t = a.text;
        if (a.m.rawHtml) {
            try {
                var d = new DOMParser().parseFromString(t, 'text/html');
                d.querySelectorAll('tr').forEach(function (tr, k) {
                    var cells = [].map.call(tr.children, function (c) { return c.textContent.replace(/\s+/g, ' ').trim(); });
                    if (tr.querySelector('th')) { head = head || cells; return; }
                    rows.push({ cells: cells, text: cells.join(' | ') });
                });
            } catch (e) { /* 표 없음 */ }
            return { rows: rows, head: head };
        }
        var lines = t.split('\n'), skipped = false;
        for (var k = 0; k < lines.length; k++) {
            var raw = lines[k], l = raw.trim();
            if (/^(💡|⚡|🩺|---\s*$|🛠)/.test(l)) break;   // 제안·칩·조회 기록 줄은 답의 줄이 아니다(실측: 💡 의 #G 를 '그거' 로 집었다)
            // 번호 줄 아래 들여 쓴 줄(제목·설명)은 그 번호 줄에 붙인다 — "1. **GABKD-5** [열림] …\n   - [E3] 황변 발생"
            if (skipped && /^\s{2,}[-*•]?\s*\S/.test(raw)) continue;      // 줄로 안 잡힌 글머리의 설명이 앞줄에 붙어 남의 할 일이 섞였다(246차 실측)
            if (/^[-*•]\s/.test(raw)) skipped = false;
            if (rows.length && !rows[rows.length - 1].cells && /^\s{2,}[-*•]?\s*\S/.test(raw) && !/^\s*\d{1,2}[.)]\s/.test(raw)) { rows[rows.length - 1].text += ' ' + l.replace(/^[-*•]\s*/, '').replace(/\*\*/g, ''); continue; }
            if (/^\|.*\|$/.test(l)) {
                if (/^\|[\s:|-]+\|$/.test(l)) continue;
                var cells = l.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.replace(/\*\*/g, '').trim(); });
                var nx = (lines[k + 1] || '').trim();
                if (!head && /^\|[\s:|-]+\|$/.test(nx)) { head = cells; continue; }
                rows.push({ cells: cells, text: cells.join(' | ') });
            // [2026-12-14 실측] "그 중 가장 최근 ECO 문서" — 글머리 줄 '- **[ECO2612MH01] …**' 이 #G·JIRA 키가 없어 줄로 안 잡혀 제목을 잃었다. 결재 문서 번호([ECO…]·RD3-2612-024)도 줄 열쇠로
            } else if (/^(\d{1,2})[.)]\s+/.test(l) || (/^[-*•]\s+/.test(l) && /#G\d+|\b[A-Z][A-Z0-9]{1,9}-\d+\b|\[[A-Z]{2,6}\d{4}[A-Z]{0,3}\d{0,3}\]|\b[A-Z]{1,3}\d-\d{4}-\d{3}\b|\*\*[^*]+\*\* —/.test(l))) {
                rows.push({ cells: null, text: l.replace(/^(\d{1,2}[.)]|[-*•])\s+/, '').replace(/\*\*/g, '') });
            } else if (/^[-*•]\s+/.test(raw)) skipped = true;
        }
        // [2026-12-15 실측] "위 표에서 SAL 것만" 이 "2건 / 14건" — 표는 9줄인데 위 '주요 업무 한눈에' 글머리 5줄(#G 가 같다)도 줄로 셌다. 표가 있으면 표에 있는 #G 의 글머리 줄은 뺀다
        var tblIds = {}; rows.forEach(function (r) { if (r.cells) { var i = idOf(r); if (i) tblIds[i] = 1; } });
        if (Object.keys(tblIds).length) rows = rows.filter(function (r) { if (r.cells) return true; var i = idOf(r); return !(i && tblIds[i]); });
        return { rows: rows, head: head };
    }
    function idOf(r) {
        var m = /#G\d+/.exec(r.text) || /\b[A-Z][A-Z0-9]{1,9}-\d+\b/.exec(r.text);
        return m ? m[0] : '';
    }
    function nameOf(r) {
        if (r.cells) {   // 가장 긴 칸(번호·날짜·상태 말고)이 이름
            var c = r.cells.filter(function (x) { return x && !/^(#G\d+|[A-Z][A-Z0-9]{1,9}-\d+|\d{1,2}|\d{1,2}\/\d{1,2}.*|할 일|한 일|막힌 일|결정·요청|열림|닫힘|진행.*)$/.test(x); });
            c.sort(function (a, b) { return b.length - a.length; });
            return String(c[0] || '').replace(/^📧\s*/, '').slice(0, 60);
        }
        return r.text.replace(/#G\d+|\[?\b[A-Z][A-Z0-9]{1,9}-\d+\b\]?/g, '').replace(/\(.*$/, '').trim().slice(0, 60);
    }
    function whoOfRow(r, head) {
        if (r.cells && head) {
            var hi = head.findIndex(function (h) { return /담당/.test(h); });
            if (hi >= 0 && r.cells[hi]) { var nm = (/\(([가-힣]{2,4})/.exec(r.cells[hi]) || /([가-힣]{2,4})/.exec(r.cells[hi]) || [])[1]; if (nm) return nm; }
        }
        var m = /담당(자)?\s*[:：]?\s*([가-힣]{2,4})/.exec(r.text);
        return m ? m[2] : '';
    }
    function termsOf(q) {
        return q.replace(QA_FOLLOWUP.ref, ' ').replace(/[?？!.,~·"'()]/g, ' ').split(/\s+/)
            .map(function (w) { return w.replace(/(것만|거만|만|에서|으로|로|의|을|를|이|가|은|는|인|인것|인거)$/, ''); })
            .filter(function (w) { return w && !QA_FOLLOWUP.stop.test(w); });
    }
    // 🛒 [2026-12-14 사용자 요청 "디지키에서 FET 50V 제품 찾아줘"] — 앱이 일반 상식(선정 요령)만 늘어놓았다. 유통사 사이트는 봇 차단(Cloudflare)·API 는 회사 키가 필요해
    //    앱이 직접 결과를 긁지는 못한다. 대신 질문의 부품 말로 **바로 열리는 검색 주소**를 만들어 주고, 사내 SAP 자재에 이미 있는지 볼 칩을 단다(AI 0회).
    //    유통사·말 바꾸기는 데이터(QA_DISTRIBUTORS / QA_PART_WORDS)
    window.QA_DISTRIBUTORS = window.QA_DISTRIBUTORS || [
        { re: /디지\s*키|digi\s*-?\s*key/i, name: 'Digi-Key', url: function (k) { return 'https://www.digikey.kr/ko/products/result?keywords=' + encodeURIComponent(k); } },
        { re: /마우저|mouser/i, name: 'Mouser', url: function (k) { return 'https://www.mouser.kr/c/?q=' + encodeURIComponent(k); } },
        { re: /엘리먼트\s*14|element\s*14|farnell|파넬/i, name: 'element14', url: function (k) { return 'https://kr.element14.com/search?st=' + encodeURIComponent(k); } },
        { re: /lcsc|엘씨에스씨/i, name: 'LCSC', url: function (k) { return 'https://www.lcsc.com/search?q=' + encodeURIComponent(k); } },
        { re: /아로우|arrow/i, name: 'Arrow', url: function (k) { return 'https://www.arrow.com/en/products/search?q=' + encodeURIComponent(k); } }
    ];
    window.QA_PART_WORDS = window.QA_PART_WORDS || { 'fet': 'MOSFET', '모스펫': 'MOSFET', '전계효과': 'MOSFET', '커넥터': 'connector', '저항': 'resistor', '콘덴서': 'capacitor', '캐패시터': 'capacitor',
        '다이오드': 'diode', '트랜지스터': 'transistor', '레귤레이터': 'regulator', 'ldo': 'LDO regulator', '인덕터': 'inductor', '크리스탈': 'crystal', '퓨즈': 'fuse', '하네스': 'cable assembly', '케이블': 'cable' };
    window._qaDistributorSearch = function (q) {
        var s = String(q || '');
        var hits = window.QA_DISTRIBUTORS.filter(function (d) { return d.re.test(s); });
        if (!hits.length || !/찾아|검색|있어|알려|보여|추천|목록|뭐\s*있/.test(s)) return null;
        var rest = s; window.QA_DISTRIBUTORS.forEach(function (d) { rest = rest.replace(new RegExp(d.re.source, 'gi'), ' '); });
        rest = rest.replace(/(에서|에|의|로|으로)(?=\s|$)/g, ' ').replace(/찾아\s*줘|찾아|검색해\s*줘|검색|있어\??|알려\s*줘|보여\s*줘|추천해\s*줘|추천|목록|제품|부품|좀|사이트/g, ' ');
        var toks = rest.split(/\s+/).filter(Boolean).map(function (w) { var k = w.toLowerCase(); return window.QA_PART_WORDS[k] || w; });
        var kw = toks.join(' ').replace(/\s+/g, ' ').trim();
        if (!kw) return null;
        var L = ['🛒 **' + kw + '** — ' + hits.map(function (d) { return d.name; }).join(' · ') + ' 검색', ''];
        hits.forEach(function (d) { L.push('- [' + d.name + ' 에서 "' + kw + '" 검색 열기](' + d.url(kw) + ')'); });
        var others = window.QA_DISTRIBUTORS.filter(function (d) { return hits.indexOf(d) < 0; }).slice(0, 2);
        if (others.length) L.push('- 다른 곳: ' + others.map(function (d) { return '[' + d.name + '](' + d.url(kw) + ')'; }).join(' · '));
        L.push('', 'ℹ️ 유통사 사이트는 자동 조회를 막고(봇 확인) 공식 API 는 회사 계정 키가 있어야 해서, 앱이 결과 목록을 직접 가져오지는 않습니다 — 위 링크를 누르면 그 조건으로 검색된 화면이 열립니다. 전압·전류 같은 조건은 사이트의 필터(예: Drain-Source 전압 50V 이상)로 좁히세요.');
        L.push('', '💡 같이 보면 좋은 것', '- SAP 자재에서 ' + kw.replace(/MOSFET/, 'FET') + ' 찾아줘', '- 이 프로젝트 BOM 에서 ' + (/mosfet/i.test(kw) ? 'FET' : toks[0]) + ' 몇 종류');
        L.push('', '_(검색 주소를 만들어 드렸습니다 — AI 호출 0회)_');
        return L.join('\n');
    };
    // 🧑‍💼 [2026-12-14 사용자 요청 "장영익 업무 리뷰 / 보고자료 정리 — 한 일·할 일·막힌 일·요청 구분해서"] 사람 한 명의 기간 업무 리뷰(AI 0회)
    //    실측: "장영익 지난주 업무 요약" 은 일일보고(29건, Amusnet), "…한 일·할 일로 나눠서" 는 열린 STELLAR 간트로 가서 두 답이 서로 다른 사람·자료를 말했다.
    //    → 그 사람의 일일보고(그 기간 날마다 dailyLoadDay)를 한 일(note)·할 일(next)·막힌 일(issue)·결정·요청(요청·승인·결재·결정 말이 든 줄)으로 나눠 프로젝트별로
    window.QA_PERSON_REVIEW = window.QA_PERSON_REVIEW || {
        trig: /(업무|일|보고|한\s*일|활동)[^?]{0,14}(요약|정리|리뷰|보고\s*자료|구분|나눠|분류)|업무\s*리뷰|보고\s*자료/,
        // [같은 날 실측] "정민희 오늘 한 일" 이 간트 '완료' 0건 — 사람 이름 + 기간 + 한 일·할 일·막힌 일 이면 일일보고로
        trig2: /(오늘|어제|이번\s*주|금주|지난\s*주|전주|이번\s*달|지난\s*달)[^?]{0,6}(한\s*일|할\s*일|막힌\s*일|뭐\s*했|뭐\s*하|무슨\s*일|하고\s*있)/,
        // [2026-12-14 실측] "조익현 님 이번 달 일일 노트에서 반복해서 나온 막힌 일" — 기간과 '막힌 일' 사이가 길어 못 받고 주간 보고 1주치로 답했다
        trig3: /(일일\s*(노트|보고)|데일리)[^?]{0,20}(한\s*일|할\s*일|막힌|이슈|반복|자주)/,
        repRe: /반복|자주|여러\s*번|계속\s*(나온|나오|적은)|되풀이/,
        reqRe: /결정|승인|결재|요청|회신\s*(부탁|필요|바랍)|검토\s*부탁|확인\s*부탁/,
        maxPer: 25
    };
    window._qaPersonReview = async function (q) {
        var PR = window.QA_PERSON_REVIEW;
        if (!(PR.trig.test(q) || (PR.trig2 && PR.trig2.test(q)) || (PR.trig3 && PR.trig3.test(q))) || typeof window.dailyLoadDay !== 'function' || !window._addrFindByName) return null;
        var nm = (/^\s*([가-힣]{2,4}?)(?:\s*(?:책임|선임|매니저|팀장|파트장|수석|님))?\s*(?:의|이|가)?\s/.exec(q) || [])[1];
        if (!nm || !window._addrFindByName(nm)) return null;
        var pd = function (n) { return (n < 10 ? '0' : '') + n; }, fmt = function (d) { return d.getFullYear() + '-' + pd(d.getMonth() + 1) + '-' + pd(d.getDate()); };
        var t = new Date(); t.setHours(0, 0, 0, 0);
        var mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7));
        var from, to, label;
        if (/오늘|금일/.test(q)) { from = to = new Date(t); label = T('오늘', 'today'); }
        else if (/어제/.test(q)) { from = new Date(t); from.setDate(t.getDate() - 1); to = from; label = T('어제', 'yesterday'); }
        else if (/이번\s*달|금월/.test(q)) { from = new Date(t.getFullYear(), t.getMonth(), 1); to = t; label = T('이번 달', 'this month'); }
        else if (/지난\s*달|전월/.test(q)) { from = new Date(t.getFullYear(), t.getMonth() - 1, 1); to = new Date(t.getFullYear(), t.getMonth(), 0); label = T('지난달', 'last month'); }
        else {
            var last = /지난\s*주|전주/.test(q) || (!/이번\s*주|금주/.test(q) && (t - mon) < 2 * 86400000);
            from = new Date(mon); if (last) from.setDate(from.getDate() - 7);
            to = new Date(from); to.setDate(from.getDate() + 6); if (to > t) to = new Date(t);
            label = last ? T('지난주', 'last week') : T('이번 주', 'this week');
        }
        if (window.dailyEnsureIdentity) { try { await window.dailyEnsureIdentity(); } catch (e) { /* 무시 */ } }
        var DOW = ['일', '월', '화', '수', '목', '금', '토'], rows = [], days = {};
        for (var d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
            var ds = fmt(d), docs = [];
            try { docs = (await window.dailyLoadDay(ds)) || []; } catch (e) { docs = []; }
            docs.forEach(function (doc) {
                if (String(doc.name || '').indexOf(nm) < 0) return;
                days[ds] = 1;
                (doc.items || []).forEach(function (it) { rows.push({ d: ds.slice(5).replace('-', '/') + '(' + DOW[new Date(ds + 'T00:00:00').getDay()] + ')', name: String(it.name || '').trim(), pj: String(it.project || '').replace(/\.json$/, ''), note: String(it.note || '').trim(), next: String(it.next || '').trim(), issue: String(it.issue || '').trim() }); });
            });
        }
        var range = fmt(from) + (fmt(from) === fmt(to) ? '' : ' ~ ' + fmt(to));
        // 이번 주 월·화에 아직 쓴 날이 없으면 지난주로 한 번 더(실측: 월요일 오전 "조익현 이번 주 업무 정리" 가 0일)
        if (!rows.length && /이번\s*주|금주/.test(q) && (t - mon) < 2 * 86400000 && !q._prv) {
            var q2 = new String(q.replace(/이번\s*주|금주/, '지난주')); q2._prv = 1;
            var alt = await window._qaPersonReview(String(q2));
            if (alt && typeof alt === 'string' && !/일일보고가 없습니다/.test(alt)) return T('ℹ️ 이번 주(' + range + ')에는 아직 쓴 일일보고가 없어 **지난주**를 보여 드립니다.\n\n', 'No reports this week yet — showing last week.\n\n') + alt;
        }
        // 일일보고가 없으면 간트에서 그 사람의 그 기간 업무로(메일 업무 포함, js/99) — 바꾼 질문을 돌려준다
        if (!rows.length && /막힌|막혀|막혔|이슈|문제/.test(q)) {
            // [2026-12-14 실측] "조익현 이번 달 일일 노트에서 반복해서 나온 막힌 일" — 일일 노트가 없어 간트로 넘어갔는데 그 사실도, 반복도 말하지 않았다
            window._qaFuNote = T('ℹ️ ' + nm + ' 님은 ' + label + '(' + range + ') 이 앱 일일 노트가 없어 간트의 막힌 업무로 답했습니다.', 'No daily notes — answered from Gantt.');
            window._qaFuRepeat = !!(PR.repRe && PR.repRe.test(q));
            return { fallbackQ: nm + ' ' + label + ' 막힌 업무' };
        }   // [2026-12-14 실측] 기간을 빼고 넘겨 "조익현 이번 주 막힌 일" 이 21일치 30건이었다   // 막힌 일을 물었으면 간트의 막힌 일·[문제점]
        if (!rows.length && !/오늘|어제/.test(q)) {
            // [2026-12-15 실측] "권혁성 지난주 한 일" 에 간트 예정 27건이 아무 말 없이 나왔다 — 한 일이 아니라 그 기간에 걸친 업무라고 밝힌다
            window._qaFuNote = T('ℹ️ ' + nm + ' 님이 ' + label + '(' + range + ') 이 앱 일일보고를 쓰지 않아, **실제로 한 일이 아니라** 그 기간에 잡힌 간트 업무를 보여 드렸습니다.', 'No daily report — showing scheduled gantt tasks, not work done.');
            return { fallbackQ: nm + ' ' + label + ' 업무 일정' };
        }
        if (!rows.length) return '🧑‍💼 **' + nm + ' ' + label + '(' + range + ') ' + T('업무 리뷰', 'work review') + '** — ' + T('그 기간에 이 앱 일일보고가 없습니다(작성한 날 0일). 간트 업무로 보려면 "' + nm + ' 담당 업무" 로 물어 주세요.', 'No daily reports in that period.');
        var cut = function (s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
        var line = function (r, txt) { return '- ' + r.d + ' ' + (r.pj ? '[' + cut(r.pj, 24) + '] ' : '') + '**' + cut(r.name || txt, 50) + '**' + (txt && txt !== r.name ? ' — ' + cut(txt, 110) : ''); };
        var done = [], todo = [], blk = [], req = [];
        // 프로젝트끼리 모아 날짜 순
        rows.sort(function (a, b) { return a.pj === b.pj ? (a.d < b.d ? -1 : a.d > b.d ? 1 : 0) : (a.pj < b.pj ? -1 : 1); });
        rows.forEach(function (r) {
            // [2026-12-14 실측] "박용훈 오늘 한 일" 이 한 일 0건 — 업무 이름의 '검토 요청'·'승인' 때문에 오늘 한 일(note)까지 통째로 결정·요청으로 빠졌다.
            //    결정·요청은 아직 남은 쪽(업무 이름·할 일)만 보고, 오늘 한 일 칸은 그 말이 없으면 한 일에도 둔다
            if (r.issue) blk.push(line(r, r.issue));
            var isReq = PR.reqRe.test(r.name + ' ' + r.next);
            if (isReq) req.push(line(r, r.next || r.note));
            if (r.next && !isReq) todo.push(line(r, r.next));
            if ((r.note && !PR.reqRe.test(r.note)) || (!isReq && !r.note && !r.next && !r.issue)) done.push(line(r, r.note));
        });
        var pjs = {}; rows.forEach(function (r) { if (r.pj) pjs[r.pj] = (pjs[r.pj] || 0) + 1; });
        var sec = function (title, arr) { var o = ['', '■ **' + title + '** — ' + arr.length + T('건', '')]; if (!arr.length) o.push('- ' + T('없음', 'none')); arr.slice(0, PR.maxPer).forEach(function (x) { o.push(x); }); if (arr.length > PR.maxPer) o.push('- … ' + T('외 ', '') + (arr.length - PR.maxPer) + T('건', ' more')); return o; };
        var L = ['🧑‍💼 **' + nm + ' ' + label + '(' + range + ') ' + T('업무 리뷰', 'work review') + '** — ' + T('일일보고 ' + Object.keys(days).length + '일 · 항목 ' + rows.length + '건', Object.keys(days).length + ' days · ' + rows.length + ' items'),
                 T('프로젝트: ', 'Projects: ') + Object.keys(pjs).sort(function (a, b) { return pjs[b] - pjs[a]; }).map(function (k) { return k + ' ' + pjs[k]; }).join(' · ')];
        // 🔁 '반복해서 나온 막힌 일' — 막힌 일 칸의 글을 업무 이름(같으면 한 묶음)으로 모아 2번 이상 나온 것만, 많이 나온 순
        if (PR.repRe && PR.repRe.test(q)) {
            var grp = {};
            rows.forEach(function (r) { if (!r.issue) return; var k = (r.pj || '') + '|' + String(r.name || r.issue).replace(/\s+/g, ' ').trim().toLowerCase(); (grp[k] = grp[k] || { r: r, n: 0, days: [] }).n++; grp[k].days.push(r.d); grp[k].last = r.issue; });
            var reps = Object.keys(grp).map(function (k) { return grp[k]; }).filter(function (g) { return g.n >= 2; }).sort(function (a, b) { return b.n - a.n; });
            var LR = ['🔁 **' + nm + ' ' + label + '(' + range + ') ' + T('일일보고에 반복해서 나온 막힌 일', 'repeated blockers') + '** — ' + T('일일보고 ' + Object.keys(days).length + '일 · 막힌 일 적은 항목 ' + rows.filter(function (r) { return r.issue; }).length + '건', '')];
            if (!reps.length) LR.push('', T('2번 이상 나온 막힌 일은 없습니다.', 'None repeated.') + (blk.length ? T(' 한 번씩 나온 막힌 일:', ' Single ones:') : ''), blk.slice(0, PR.maxPer).join('\n'));
            else reps.forEach(function (g) { LR.push('- **' + cut(g.r.name || g.last, 50) + '** ' + (g.r.pj ? '[' + cut(g.r.pj, 24) + '] ' : '') + '— ' + g.n + T('번', 'x') + ' (' + g.days.join(', ') + ') · ' + T('마지막: ', 'last: ') + cut(g.last, 100)); });
            LR.push('', T('_(일일보고의 막힌 일 칸을 업무 이름으로 묶어 셌습니다 — AI 호출 0회)_', '_(Counted from daily notes — no AI call.)_'));
            return LR.join('\n');
        }
        L = L.concat(sec(T('한 일', 'Done'), done), sec(T('할 일', 'To do'), todo), sec(T('막힌 일', 'Blocked'), blk), sec(T('결정·요청', 'Decision/Request'), req));
        L.push('', T('_(' + nm + ' 님이 이 앱 일일보고에 적은 그대로 나눴습니다 — AI 호출 0회. 결정·요청은 요청·승인·결재·결정 말이 든 항목입니다. 간트 업무로 보려면 "' + nm + ' 담당 업무", 회의용 요약은 프로젝트 리뷰 화면.)_', '_(Split from the daily reports as written — no AI call.)_'));
        return L.join('\n');
    };
    function push(q, text) {
        var H = window._ganttQaHistory = window._ganttQaHistory || [];
        var inp = document.getElementById('gantt-qa-input');
        if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
        if (inp) inp.value = '';
        H.push({ role: 'user', text: window._qaFuOrigQ || q }); window._qaFuOrigQ = null;
        if (window._qaMaskCard) text = window._qaMaskCard(text); H.push({ role: 'ai', text: text, route: { cls: 'project', local: true } });
        if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
        if (inp) inp.focus();
    }
    // 반환: { local: text } 이면 바로 답, { q: 새 질문 } 이면 바꿔 넘김, null 이면 그대로
    window._qaFollowupResolve = function (q) {
        q = String(q || '').trim();
        if (!q || q.length > 80) return null;
        // 🪐 프로젝트 이슈를 상태·낱말·사람·이번 달로 고르기 — 19건을 AI 에 주고 고르라 했다가 한도로 실패하면 전부 쏟아냈다(2026-12-15 qa-chain 실측)
        if (/(jira|지라|이슈)/i.test(q) && /프로젝트\s*별|프로젝트마다/.test(q) && /(이번|지난)\s*(달|주)|올해/.test(q) && !/카드|막힌/.test(q)) return { direct: '_qaJiraByProj' };
        if (/(리스크|위험|risk)/i.test(q) && /(뭐|뭔|꼽|정리|알려|있|말해|요약|[한두세네]\s*줄|세\s*가지|\d+\s*개|top)/i.test(q) && !/메일|카드|등록|비교/.test(q)) return { direct: '_qaRisks' };
        if (/작년/.test(q) && /(이맘때|이때|\d{1,2}\s*월)/.test(q) && /프로젝트|업무|일|뭐/.test(q)) return { direct: '_qaLastYear' };
        var due1 = /^(그|이)\s*(업무|일|건|거)(은|는|이)?\s*(언제까지|마감|기한)/.test(q) && lastAnswer(), dg = due1 && (/#G(\d+)/.exec(String(due1.text || '')) || [])[1], dr = dg && gdRow(+dg);
        if (dr) { var dc = window.colIdx || {}; return { local: '📅 **#G' + dg + '** 마감은 **' + (dr[dc.plan] || '안 적힘') + '** 입니다 (시작 ' + (dr[dc.start] || '-') + ' · ' + (window._ganttStatusLabel ? window._ganttStatusLabel(String(dr[dc.status] || '')) : dr[dc.status]) + ').' + (window._ganttRowIsMail && window._ganttRowIsMail(dr, dc) ? '\n\n메일에서 들어온 업무라 날짜는 메일 분석이 잡은 것입니다. 실제 기한은 메일 원문을 확인해 주세요.' : '') + '\n\n_(간트 칸 그대로 — AI 호출 0회)_' }; }
        // 18회차 — JIRA 가 여럿 나온 답 다음의 "그 이슈 지금 상태"
        if (/^(그|이|위)\s*(이슈|지라|jira)(들)?/i.test(q) && /상태|어때|어떻게\s*됐|진행/.test(q) && !/[A-Z]{3,}-\d+/.test(q)) { var li = lastAnswer(), lk = ((li && String(li.text || '').match(/\b[A-Z]{3,}-\d+\b/g)) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }); if (lk.length > 1) return { direct: '_qaIssuesNow' }; }
        // 16회차 — 부품 종류별 프로젝트 · 아직 안 들어온 자재
        if (/(AD\s*(보드|board|bd)|컨버터|converter|터치\s*컨트롤러|패널|panel)/i.test(q) && /(별로|종류별|마다|같은\s*(거|것|걸)?.{0,8}(쓰는|사용)|묶어)/.test(q) && /프로젝트/.test(q)) return { direct: '_qaPartGroup' };
        if (/(입고|도착|납품)/.test(q) && /(대기|기다리|예정|안\s*들어온|남은|언제)/.test(q) && !/\d{6}|구매\s*오더|PO\b|SAP|메일/i.test(q)) return { direct: '_qaIncoming' };
        // 15회차 — 열린 이슈 많은 프로젝트 · 같이 쓰는 부품 · #G 메일 보낸이
        if (/(jira|지라|이슈)/i.test(q) && /프로젝트/.test(q) && /(제일|가장)\s*많|많은\s*순|프로젝트\s*별|몇\s*개씩/.test(q) && !/카드|막힌|(이번|지난)\s*(달|주)|올해|비교/.test(q)) return { direct: '_qaJiraOpenProj' };
        if (/(같은|공통|겹치는|공용|같이\s*쓰)/.test(q) && /부품|자재|BOM/i.test(q) && /(이랑|랑|하고|와|과|vs)\s/i.test(q) && !/\d{6}/.test(q)) return { direct: '_qaCommonParts' };
        if (/#G\d+/.test(q) && /(누가|누구|어디서|언제).{0,8}(보낸|보냈|온|왔|썼)|보낸\s*사람|발신자|받는\s*사람|수신자|참조/.test(q)) return { direct: '_qaRowMailWho' };
        // 👥 14회차 — 사람·빠진 담당자·패널 제조사·결재 종류·바뀐 사양·그 달에 들어가는 단계
        if (/(업무|일).{0,8}(제일|가장)\s*많|(제일|가장)\s*(바쁜|많은)\s*사람|사람별\s*업무/.test(q) && /사람|누구|누가|팀원/.test(q) && !/메일|이슈|jira|지라|막힌/i.test(q)) return { direct: '_qaTopWorker' };
        if (/담당자?|PM|팀장/.test(q) && /(안\s*적|비어|빈|없는|빠진|미지정|안\s*정해)/.test(q) && /프로젝트/.test(q) && !/업무|이슈/.test(q)) return { direct: '_qaNoMember' };
        if (/패널|panel/i.test(q) && /\b(BOE|AUO|CSOT|LGD?|INNOLUX|INX|SHARP|SAMSUNG)\b|중화|이노룩스/i.test(q) && /프로젝트/.test(q)) return { direct: '_qaPanelMaker' };
        if (/결재|기안/.test(q) && /종류\s*별|양식\s*별|유형\s*별/.test(q)) return { direct: '_qaApprKinds' };
        if (/사양|스펙|spec/i.test(q) && /바뀐|변경된|고친|수정된|변경\s*이력/.test(q) && !/메일|요청|jira/i.test(q)) return { direct: '_qaSpecChanges' };
        if (/\d{1,2}\s*월/.test(q) && /(proto|프로토|\bES\b|\bPP\b|양산|DVR|PRA)/i.test(q) && /프로젝트/.test(q)) return { direct: '_qaStageMonth' };
        // 🏁 "PP 들어간 프로젝트 뭐 있어" · "K43 지금 무슨 단계야" — 마일스톤 날짜로(13회차: 낱말 'PP' 를 프로젝트 이름에서 찾았다)
        if (/(무슨|어느|어떤|몇)\s*단계/.test(q) && !/#G\d|만들|왜/.test(q) || /프로젝트/.test(q) && /(기획|proto|프로토|\bES\b|\bPP\b|\bMP\b|양산)\s*(단계|들어간|들어가|중인|진입|중)/i.test(q) && !/재료비|자재|언제|업무|메일/.test(q) || /단계\s*별/.test(q) && /프로젝트/.test(q)) return { direct: '_qaStageNow' };
        if (/(완료|끝난|종료|마친)(된|한)?\s*프로젝트/.test(q) && /뭐|무엇|있어|목록|몇|알려|보여/.test(q) && !/업무|비율/.test(q)) return { direct: '_qaDoneProj' };
        if (/메일/.test(q) && /프로젝트\s*별|프로젝트마다/.test(q) && /최근|이번|오늘|어제|지난|새로/.test(q)) return { direct: '_qaMailByProj' };
        if (/#G\d+/.test(q) && /다음에?\s*(뭐|무엇|할|해야)|다음\s*(단계|업무|할\s*일)/.test(q)) return { direct: '_qaRowNext' };
        // ⚖️ "LNW 랑 ZITRO 프로젝트 이슈 수 비교" — 고객사끼리 견주기(ZITRO 만 답했다)
        if (/비교|차이|어디가|더\s*많/.test(q) && /(이랑|랑|하고|와|과|vs)\s/i.test(q) && /프로젝트|고객사?|이슈|업무|지연|막힌/.test(q) && !/마일스톤|사양|재료비|판가|BOM/i.test(q) && !/#G\d|20\d\d-/.test(q)) return { direct: '_qaCustCompare' };
        if (/(jira|지라|이슈)/i.test(q) && !/비슷|유사|#G\d|이슈\s*카드|그\s*이슈|[A-Z]{3,}-\d+/.test(q) && /(닫힌|닫은|열린|미해결|해결된|안\s*닫힌|남은)|관련|(이번|지난)\s*(달|주)|새로\s*생긴|(제일|가장)\s*(오래|최근|먼저|늦)/.test(q) && !/등록|만들어|닫아|바꿔|메일|원인|왜|비슷|유사|비교|요약해|정리해|막힌|급한|중요|우선순위/.test(q)) return { direct: '_qaJiraPick' };
        // 🏭 "132466 어느 제품에 들어가" — SAP 표를 AI 가 다시 쓰며 'TPR(전원 공급)' 같은 없는 뜻을 붙였다(2026-12-15 실측) → 표 그대로
        if (/\b\d{6}\b/.test(q) && (q.match(/\b\d{6}\b/g) || []).length <= 3 && /(어느|어떤|무슨)\s*(제품|모델)|사용처|어디에?\s*(쓰|들어|사용)/.test(q) && !/재고|단가|가격|자재명|패널|터치|엑셀|메일|텔레그램|프로젝트/.test(q)) return { direct: '_qaWhereUsed' };
        // 🚧 "이번 주 막힌 일 있는 팀원" — 열린 프로젝트 간트만 보고 "없습니다" 라 했다 → 팀 일일보고의 막힌 일 칸을 모은다
        if (/(막힌|막혀)/.test(q) && /팀원|팀에|누가|누구|사람/.test(q) && !/이슈\s*카드|jira|지라/i.test(q)) return { direct: '_qaTeamBlocked' };
        // 🔁 "GABHN-31 비슷한 이슈 다른 프로젝트에도" · "#G1043 관련 JIRA 이슈" — JIRA 화면의 유사 이슈 찾기(js/70, AI 0회)를 문답에서도
        if ((/\b[A-Z]{3,}-\d+\b/.test(q) && /비슷|유사|같은\s*(이슈|문제|현상)/.test(q)) || (/#G\d+/.test(q) && /jira|지라/i.test(q) && /관련|비슷|유사|있어|연결/.test(q) && !/등록|만들|댓글/.test(q))) return { direct: '_qaJiraSimilar' };
        // 🔎 "FANTASY 55 고온동작 중력 무라 지금 어떻게 됐어" — 그 프로젝트 업무·메일에서 그 말이 든 것을 날짜순으로(AI 한도로 실패하던 물음, 2026-12-15)
        if (/(어떻게|어디까지)\s*(됐|되|돼|진행)|진행\s*(상황|상태)/.test(q) && !/결재|[A-Z]{3,}-\d+|#G\d|그\s|이슈\s*카드|마일스톤|빌드|재고|발주|메일\s*(원문|보내)/.test(q)) return { direct: '_qaTopicStatus' };
        // 🙋 "#G1062 누가 처리해야 해" — 담당 구분 칸(SAL)이 있는데 AI 가 "지정 안 됨" 이라 했다(2026-12-15)
        if (/#G\d+/.test(q) && /누가.{0,8}(처리|해야|할|맡|답|회신|확인)|담당(자)?(가|는|이)?\s*누구/.test(q)) return { direct: '_qaRowWho' };
        // 📦 "샘플 지금까지 몇 대 나갔어" — 받는 NCT 샘플까지 더해 11개라고 했다 → 샘플 출고 이력(Document)이 원본
        if (/샘플|시제품|시료/.test(q) && /(몇|수량|얼마나|총|현황|이력).{0,12}(나갔|나간|출고|출하|보냈|발송)|(나갔|나간|출고|출하|보냈|발송).{0,12}(몇|수량|얼마|이력|현황)/.test(q)) return { direct: '_qaSampleOut' };
        // 📊 "다음 주에 마감인 업무가 제일 많은 프로젝트"
        if (/마감/.test(q) && /프로젝트/.test(q) && /(제일|가장)\s*많|많은\s*(순|프로젝트)|프로젝트\s*별/.test(q)) return { direct: '_qaDueByProj' };
        // 🪐 "이번 달 새로 만든 JIRA 이슈 프로젝트별로" — AI 가 25건을 20건으로 셌다
        // 📅 "올해 남은 근무일이 며칠이야" — AI 가 요일을 틀리게 적고 공휴일을 안 뺐다(2026-12-15) → 앱 휴일표로 센다
        if (/(근무일|영업일|일하는\s*날|워킹\s*데이)/.test(q) && /며칠|몇\s*일|얼마|남은|계산/.test(q)) return { direct: '_qaWorkDays' };
        // 🏢 "우리 팀 진행 중 프로젝트 고객사별로 몇 개야"
        if (/프로젝트/.test(q) && /(고객사?|PM|담당자|팀)\s*별/.test(q) && /몇|개수|수|현황|나눠|정리|알려|보여/.test(q) && !/지연|업무|막힌|이슈|재료비|마일스톤|메일/.test(q)) return { direct: '_qaProjCount' };
        // 📧 "132928 관련 메일 있어" — 열린 프로젝트만 찾고 AI 로 다듬다 실패했다(2026-12-15) → 진행 중 프로젝트 전부의 메일 업무에서
        if (/\b\d{6}\b/.test(q) && /메일/.test(q) && /관련|있어|있나|찾아|나온|언급/.test(q) && !/보내|써\s*줘|초안|답장|원문|요약|그룹웨어/.test(q)) return { direct: '_qaMailAbout' };
        // 🧩 "SHUFFLER 4.3 BOM 커넥터 뭐 쓰여" — 저장된 BOM 에서 찾은 부품을 AI 없이 표로(2026-12-15 실측: 찾고도 AI 한도로 원자료만 쏟아냈다)
        if (/\bbom\b|비오엠/i.test(q) && /뭐|무엇|어떤|무슨|목록|알려|보여|있어|쓰/.test(q) && !/비교|차이|다른|비싼|재료비|원가|합계|얼마|몇|제조사|메이커|단가|가격|재고|메일|엑셀|왜|대체|비어|빈|없는|누락|SAP|새로|다시|받아|조회|레벨|어디|설치|배치|도면/i.test(q)) return { direct: '_qaBomParts' };
        // 📦 재고 + 단가를 한 번에 — 둘을 같이 물으면 어느 SAP 조회도 못 고르고 Project list 만 뒤졌다(2026-12-15 실측)
        if (/\b\d{6}\b/.test(q) && /재고/.test(q) && /단가|가격/.test(q) && !/바꿔|등록|엑셀|메일/.test(q)) return { direct: '_qaStockPrice' };
        // 📋 "○○ 건 결재 어디까지 갔어·누가 들고 있어" — 문서 제목으로 찾아 지금 결재자를 그대로(AI 0회, 목록만 읽음 — 그룹웨어 화면은 안 움직인다)
        if (/결재.{0,30}(어디까지|어디\s*있|누가|누구|어떻게\s*됐|됐어|끝났|진행\s*(상황|상태)|상태)/.test(q) && !/기안\s*해|상신|올려|작성|써\s*줘|[A-Z]{2,}\d*-\d{4}-\d+|^\s*(내|나)\s/.test(q)) return { direct: '_qaApprStatus' };
        // 🪐 이슈 번호 하나를 콕 집어 묻는 말(해결·상태·댓글·내용·담당…) — 프로젝트 자료에서 찾다 "없다" 고 했다(GABJO-14, 2026-12-15 실측)
        if (/[A-Z]{3,6}-\d/.test(q) && /재촉|독촉|닦달/.test(q)) return { direct: '_qaNudge' };
        if ((q.match(/[A-Z]{3,}-\d+/g) || []).length === 1 && /해결|어떻게|상태|내용|댓글|뭐야|무슨|어떤|담당|누가|왜|원인|자세히|상세|요약/.test(q) && !/메일|초안|써\s*줘|등록|바꿔|변경해|닫아|추가해|유사|비슷|비교|간트|업무로/.test(q)) return { direct: '_qaJiraIssueBrief' };
        if (/(jira|지라|이슈)/i.test(q) && /댓글.{0,4}(달린|있는|올라온|남긴|추가)/.test(q) && /(내|나의|나한테|내가\s*맡은)(\s|$)/.test(q) && !/[A-Z]{3,}-\d+/.test(q)) return { direct: '_qaJiraCommented' };
        // 🏭 [2026-12-11 실측] "STELLAR TVD 패널 자재코드 알려줘" → "그 자재 재고 얼마야" 가 ZMM062·BOM 을 뒤지고 "조회할 수 없다" 로 끝났다 —
        //    '그 자재·부품·코드·품목' 은 앞 답의 6자리 자재코드(굵게 쓴 것 먼저, 하나뿐일 때)로 바꿔 쓴다 → "131769 재고 얼마야" 는 SAP 재고 조회로
        // 🪐 [2026-12-14 실측] "SHUFFLER 4.3 JIRA 열린 이슈 중 가장 급한 거"(→ GABKH-2) 다음 "그 이슈 담당자한테 보낼 메일 초안" 이 내 이슈 카드 9장을 훑었다 —
        //    '그·이·해당 이슈' 는 앞 답의 JIRA 키(굵게 쓴 것 먼저, 하나뿐일 때)로 바꾼다
        // 📧 [2026-12-14 실측] "Amusnet 55Series TSP 입고 일정 지연 사유" 다음 "그 메일 원문 보여줘" 가 같은 시리즈의 다른 메일(TSP 도면 수정 확인)을 열었다 —
        //    앞 답에 #G·JIRA 키가 없으면 앞 질문의 말(사유·뭐야 같은 묻는 말 뺀 것)을 붙여 그 메일을 찾게 한다
        // 🏢 [2026-12-14 실측] "COSMIC 프로젝트 고객사 누구야" 다음 "그 고객사 다른 프로젝트도 있어?" 가 Project list 의 COSMIC 코드만 늘어놓았다 —
        //    앞 답의 고객사(‘고객사 LNW’ 또는 ‘LNW>…’ 앞부분, 하나뿐일 때)로 프로젝트 색인에서 그 고객사 프로젝트를 바로 늘어놓는다(AI 0회)
        if (/^\s*(그|이|해당)\s*고객(사)?\b|^\s*(그|이|해당)\s*고객사/.test(q) && /프로젝트|모델|제품|뭐\s*있|다른|또/.test(q)) {
            var HMc = window._ganttQaHistory || [], txC = '';
            for (var hc = HMc.length - 1; hc >= 0; hc--) { var mc0 = HMc[hc]; if (!mc0) continue; if (mc0.role === 'user') break; txC = String(mc0.text || '') + '\n' + txC; }
            var cs = {}, mC, reC = /고객사\s*(?:는|은|가|이|[:：])?\s*\**\s*([A-Za-z][A-Za-z0-9&.\-]{1,20})\s*(?=>|\*|\(|·|\n|$|\s|입니|이에)/g;
            while ((mC = reC.exec(txC))) { var cn = mC[1].trim(); if (cn && !/^(없|-)/.test(cn)) cs[cn.toUpperCase()] = cn; }
            var cks = Object.keys(cs);
            var idxC = window._projectIndexCache && window._projectIndexCache.data;
            idxC = Array.isArray(idxC) ? idxC : ((idxC && idxC.projects) || []);
            if (cks.length === 1 && idxC.length) {
                var cu = cks[0], hitC = idxC.filter(function (e) { return String(e.customer || '').split('>')[0].trim().toUpperCase() === cu; });
                if (hitC.length) {
                    var Lc = ['🏢 **' + cs[cu] + '** ' + T('고객사 프로젝트', 'projects') + ' — ' + hitC.length + T('개 (프로젝트 색인)', ' (project index)'), '', '| ' + T('프로젝트', 'Project') + ' | ' + T('고객사>프로젝트명', 'Customer>Name') + ' | PM | ' + T('팀', 'Team') + ' |', '|---|---|---|---|'];
                    hitC.sort(function (a, b) { return String(a.customer || '').localeCompare(String(b.customer || '')); }).forEach(function (e) {
                        Lc.push('| ' + String(e.file_name || '').replace(/\.json$/i, '') + ' | ' + String(e.customer || '').replace(/\|/g, '/') + ' | ' + (e.assignee || '-') + ' | ' + (e.team || '-') + ' |');
                    });
                    Lc.push('', T('_(프로젝트 색인의 고객사 칸 앞부분으로 골랐습니다 — AI 호출 0회. 제품(모델) 전체는 "' + cs[cu] + ' Project list 제품 목록" 으로)_', '_(From the project index — no AI call.)_'));
                    return { local: Lc.join('\n') };
                }
            }
        }
        // 📄 [2026-12-14 실측] "결재 진행 중인 내 기안 중 제일 오래된 거"(id: 224340) → "그 문서 지금 누구한테 있어?" 가 도구 설명의 예시 번호 RD3-2610-050 을 읽었다 —
        //    '그·이·해당 문서/기안/결재' 는 앞 답의 문서번호(굵게 먼저) 하나, 없으면 id 하나로 바꿔 쓴다
        var docRef = /^\s*(그|이|해당|위)\s*(문서|기안|결재\s*문서|결재|서류)/.exec(q);
        if (docRef) {
            var HMd = window._ganttQaHistory || [], txD = '';
            for (var hd = HMd.length - 1; hd >= 0; hd--) { var md0 = HMd[hd]; if (!md0) continue; if (md0.role === 'user') break; txD = String(md0.text || '') + '\n' + txD; }
            txD = txD.split(/\n💡|\n---/)[0];   // 같이 보면 좋은 것·조회한 것 꼬리는 빼고
            var uq = function (a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); };
            var dn = uq(txD.match(/\b[A-Z]{2,4}\d?-\d{4}-\d{3}\b/g) || []);
            var di = uq((txD.match(/\bid\s*[:：]\s*(\d{5,7})\b/gi) || []).map(function (x) { return x.replace(/\D/g, ''); }));
            if (dn.length === 1) return { q: q.replace(docRef[0], dn[0] + ' 문서').trim() };
            if (!dn.length && di.length === 1) return { q: q.replace(docRef[0], '전자결재 문서(문서번호 없음, docId ' + di[0] + ')').trim() };
        }
        var mailRef = /^\s*(그|이|해당|위)\s*메일\s*(원문|전문|본문|내용)?/.exec(q);
        // 👤 [2026-12-14 실측] "HORIZON 75 담당자 누구야"(사람 12명) → "그 사람 이번 주 막힌 일" 이 열린 STELLAR 의 박용훈 업무를 냈다 —
        //    앞 답의 사람 이름(주소록에 있는 것)이 하나면 그 사람, 여럿이면 '총괄·PM' 줄의 사람(그렇다고 밝힘), 그마저 없으면 누구인지 묻는다
        var whoRef2 = /^\s*(그|이|해당)\s*(사람|분|담당자|담당)(이|가|은|는|의|한테)?\s/.exec(q + ' ');
        if (whoRef2 && window._addrFindByName && !/메일|초안|써\s*줘|보내|연락처|전화/.test(q)) {
            var HMw = window._ganttQaHistory || [], txW = '', puW = '';
            for (var hw = HMw.length - 1; hw >= 0; hw--) { var mw0 = HMw[hw]; if (!mw0) continue; if (mw0.role === 'user') { puW = String(mw0.text || ''); break; } txW = String(mw0.text || '') + '\n' + txW; }
            txW = txW.split(/\n💡|\n---/)[0];
            var nmsW = [];
            (txW.match(/[가-힣]{2,4}/g) || []).forEach(function (t) { if (nmsW.indexOf(t) < 0 && !/^(담당|프로젝트|총괄|개발|설계|비어|있음|기구|금형|이번|업무|모델)$/.test(t) && window._addrFindByName(t)) nmsW.push(t); });
            var pick = '', why = '';
            if (nmsW.length === 1) pick = nmsW[0];
            else if (nmsW.length > 1) {
                var lnPm = txW.split('\n').filter(function (l) { return /총괄|\bPM\b/.test(l); })[0] || '';
                var pmN = nmsW.filter(function (n) { return lnPm.indexOf(n) >= 0; });
                if (pmN.length === 1) { pick = pmN[0]; why = T('(앞 답의 사람이 ' + nmsW.length + '명이라 총괄 ' + pick + ' 님으로 봤습니다 — 다른 사람이면 이름으로 물어 주세요)', '(took the PM)'); }
                else return { local: T('👤 앞 답에 사람이 ' + nmsW.length + '명 있습니다(' + nmsW.slice(0, 12).join(', ') + ') — 누구인지 이름으로 말해 주세요. 예: "' + nmsW[0] + ' ' + q.replace(whoRef2[0], '').trim() + '"', 'Which person?') };
            }
            if (pick) {
                if (why) window._qaFuNote = why;
                return { q: (pick + ' ' + q.replace(whoRef2[0], '')).trim() };
            }
        }
        // 🖥 [2026-12-14 실측] "INTRALOT 32 고객 사양 해상도 뭐야"(값 없음) → "그 해상도 지원하는 다른 프로젝트 있어?" 가 '해상도' 낱말로 찾아 '해상 배송' 업무를 늘어놓았다 —
        //    앞 답의 해상도 값(가로x세로)이 하나면 그 값으로, 없으면 찾지 않고 그렇다고 말한다
        if (/^\s*(그|이|해당)\s*해상도/.test(q)) {
            var HMr = window._ganttQaHistory || [], txR = '';
            var puR = '';
            for (var hr = HMr.length - 1; hr >= 0; hr--) { var mr0 = HMr[hr]; if (!mr0) continue; if (mr0.role === 'user') { puR = String(mr0.text || ''); break; } txR = String(mr0.text || '') + '\n' + txR; }
            var pjR = (puR.match(/[A-Z][A-Za-z0-9]{2,}(\s+\d+(\.\d)?)?/) || [''])[0];
            // 앞 답이 '데이터 없음 + AI 추론' 이면 그 안의 해상도는 짐작이다 — 값으로 쓰지 않는다
            if (/AI 추론\(데이터 아님/.test(txR)) txR = '';
            var resA = (txR.split(/\n💡|\n---/)[0].match(/\b\d{3,4}\s*[x×X*]\s*\d{3,4}\b/g) || []).map(function (x) { return x.replace(/\s+/g, '').replace(/[×X*]/, 'x'); });
            resA = resA.filter(function (v, i) { return resA.indexOf(v) === i; });
            if (resA.length === 1) return { q: q.replace(/^\s*(그|이|해당)\s*해상도/, resA[0] + ' 해상도') + (pjR && /다른/.test(q) ? ' (' + pjR + ' 와 그 모델들은 빼고)' : '') };
            if (resA.length > 1) return { local: T('🖥 앞 답에 해상도가 ' + resA.length + '개 있습니다(' + resA.join(', ') + ') — 어느 것인지 숫자로 말해 주세요. 예: "' + resA[0] + ' 해상도 쓰는 다른 프로젝트"', 'Which resolution?') };
            if (!resA.length) return { local: T('🖥 앞 답에 해상도 값이 없습니다(그 프로젝트 고객 사양의 해상도 칸이 비어 있음) — 찾을 해상도를 숫자로 말해 주세요. 예: "2560x1440 해상도 쓰는 다른 프로젝트"', 'No resolution in the previous answer — give it as e.g. 2560x1440.') };
        }
        // ✉️ "1번 메일 답장 초안 써줘" — 앞 답의 번호 매긴 메일 목록에서 그 줄의 제목으로 바꿔 쓴다
        // [2026-12-15 실측] 메일 목록(최신순) 뒤의 "거기서 가장 최근 거 원문 요약" — '거기서' 를 몰라 AI 로 샜다. 최신순 메일 목록이면 가장 최근 = 1번 메일
        var lastMailRec = /^\s*(거기서|여기서|그\s*(중|목록)\s*(에서|중)?|이\s*(중|목록)\s*(에서|중)?|위\s*(목록|메일)\s*(에서|중)?)?\s*(가장|제일)\s*(최근|최신|마지막으로\s*온)\s*(거|것|건|메일)?\s*/.exec(q);
        if (lastMailRec && lastMailRec[0].trim()) {
            var aLM = lastAnswer();
            if (aLM && /메일 날짜 최신순/.test(String(aLM.text || '')) && /^\s*1\.\s+\*\*/m.test(String(aLM.text || ''))) q = '1번 메일 ' + q.slice(lastMailRec[0].length);
        }
        var nthMail = /^\s*(\d+)\s*번\s*(째\s*)?메일|^\s*(첫|두|세|네|다섯)\s*번째\s*메일/.exec(q);
        if (nthMail) {
            var HMn = window._ganttQaHistory || [], txN = '', puN = '';
            // 번호 매긴 메일 목록이 있는 답을 최근 10개 안에서 찾고, 그 답을 낳은 질문에서 프로젝트 말을 얻는다(사이에 '그 메일…' 되묻기가 끼어도 된다)
            for (var hn = HMn.length - 1; hn >= 0 && hn >= HMn.length - 10; hn--) {
                var mn0 = HMn[hn]; if (!mn0) continue;
                if (mn0.role === 'user') { if (txN) { puN = String(mn0.text || ''); break; } continue; }
                if (!txN && /^\s*\d+\.\s+\*\*/m.test(String(mn0.text || ''))) txN = String(mn0.text || '');
            }
            var nIdx = nthMail[1] ? +nthMail[1] : ({ '첫': 1, '두': 2, '세': 3, '네': 4, '다섯': 5 })[nthMail[3]];
            var itemsN = txN.match(/^\s*\d+\.\s+\*\*([^*\n]+)\*\*/gm) || [];
            if (nIdx && itemsN[nIdx - 1]) {
                // [2026-12-15 실측] "지난주 메일 몇 통 → 거기서 가장 최근 거 원문 요약" — 제목을 따옴표로 넣어 다시 물으면 찾는 길이 없어 '최근 메일 5통' 이 나왔다.
                //   목록 줄에 '- 업무:' 가 있고 머리(📧 **… · 파일**)에 프로젝트가 있으면 그 업무 줄을 바로 읽는다(AI 0회)
                var blk = (txN.split(/^\s*\d+\.\s+\*\*/m)[nIdx] || ''), tkN = (/^\s*-\s*업무:\s*(.+)$/m.exec(blk) || [])[1];
                var hmN = /^📧\s*\*\*([^*]+)\*\*/m.exec(txN), pjM = hmN ? (/·\s*([^·]+_[^·]+)\s*$/.exec(hmN[1]) || [null, ''])[1].trim() : '';
                if (tkN && pjM && !/^\[결재\]/.test(tkN.trim())) return { detail: { pj: pjM, tk: tkN.replace(/…\s*$/, '').trim(), mode: /보낸|발신|수신|참조/.test(q) ? 'mail' : undefined } };
                var ttl = itemsN[nIdx - 1].replace(/^\s*\d+\.\s+\*\*|\*\*$/g, '').replace(/^(re|fw|fwd)\s*:\s*/ig, '').trim().slice(0, 60);
                var pjN = (puN.match(/[A-Z][A-Za-z0-9]{2,}(\s+\d+(\.\d)?)?/) || [''])[0];
                return { q: ((pjN ? pjN + ' ' : '') + '"' + ttl + '" 메일 ' + q.replace(nthMail[0], '').trim()).trim() };
            }
        }
        if (mailRef) {
            var HMl = window._ganttQaHistory || [], txM = [], puM = '';
            for (var hl = HMl.length - 1; hl >= 0; hl--) { var mm0 = HMl[hl]; if (!mm0) continue; if (mm0.role === 'user') { puM = String(mm0.text || ''); break; } txM.unshift(String(mm0.text || '')); }
            // ✉️ [2026-12-14 실측] "SHUFFLER 4.3 최근 메일 뭐 왔어"(5통) → "그 메일 답장 초안 써줘" 가 아무 메일이나 골라 없는 주소(chano@kortek.vn)를 지어냈다 —
            //    앞 답에 번호 매긴 메일이 둘 이상이고 몇 번째인지 안 말했으면 고르지 말고 번호를 묻는다(AI 0회)
            var mailItems = (txM.join('\n').match(/^\s*\d+\.\s+\*\*[^*\n]+\*\*/gm) || []);
            if (mailItems.length >= 2 && !/\d+\s*번|첫\s*번째|두\s*번째|세\s*번째|마지막/.test(q)) {
                return { local: T('✉️ 앞 답에 메일이 ' + mailItems.length + '통 있습니다 — 어느 메일인지 번호로 말해 주세요. 예: "1번 메일 ' + q.replace(mailRef[0], '').trim() + '"', 'Which mail? Say its number.') + '\n\n' + mailItems.slice(0, 8).map(function (x) { return '- ' + x.trim().replace(/\*\*/g, ''); }).join('\n') };
            }
            if (puM && !/#G\d+|\b[A-Z][A-Z0-9]{1,9}-\d+\b/.test(txM.join('\n'))) {
                var core = puM.replace(/(가|이|은|는)?\s*(뭐야|뭔가요|무엇|알려\s*줘|있어|어때)\s*[?？]*\s*$/, '').replace(/[?？]/g, '').replace(/\s*(발생한|생긴)?\s*(사유|이유|원인)\s*$/, '').trim();
                if (core) return { q: core + ' ' + q.replace(mailRef[0], '메일 ' + (mailRef[2] || '원문')).trim() };
            }
        }
        // 🔗 [2026-12-14 실측] "ZITRO ICONIC 고객 사양에서 휘도랑 해상도" 다음 "그 값이 PANEL 라이브러리 사양이랑 맞아?" 가 열린 STELLAR 의 값(400~450nit)으로 답했다 —
        //    '그 값·그거·그 사양…' 으로 시작하고 프로젝트 이름(영문 대문자 낱말)이 없으면 앞 질문의 프로젝트 말(대문자 낱말 + 뒤 숫자)을 앞에 붙인다
        // [같은 날 실측] "SHUFFLER 4.3 양산 언제야" → "그때까지 남은 마일스톤" 이 열린 STELLAR 로 답했다 — 때·날·일정·업무도 같은 규칙
        var thatRef = /^\s*(그|이|저|위)\s*(값|거|것|사양|스펙|숫자|결과|내용|자료|프로젝트|모델|때|날|일정|업무)(이|가|은|는|을|를|도|이랑|하고|까지|에|부터|전까지)?\s/.exec(q);
        if (thatRef && !/[A-Z][A-Za-z0-9.]{3,}/.test(q.replace(/PANEL|BOM|JIRA|SPEC|PARTS|LIBRARY/gi, ''))) {
            var HT = window._ganttQaHistory || [], pu = '';
            for (var ht = HT.length - 1; ht >= 0; ht--) { if (HT[ht] && HT[ht].role === 'user') { pu = String(HT[ht].text || ''); break; } }
            var STOPW = /^(PANEL|BOM|JIRA|SPEC|PARTS|SAP|LCM|PCB|EDID|OSD|LED|USB|HDMI|MAIL|TODO|NIT|NITS)$/i;
            // 앞 숫자도 같이("27 UHD" — 실측: 'UHD' 만 붙여 열린 STELLAR 로 답했다)
            var pw = (pu.match(/(\b\d{2}(\.\d)?\s+)?\b[A-Z][A-Za-z0-9]{2,}(-[A-Z0-9]+)*\b(\s+\d{1,2}(\.\d)?\b)?/g) || []).filter(function (w) { var hd = w.replace(/^\d{2}(\.\d)?\s+/, '').split(/\s+/)[0]; return !STOPW.test(hd) && /^[A-Z0-9 .-]+$/.test(w); });
            if (pw.length) return { q: pw.join(' ') + ' ' + q.trim() };
        }
        // 🏁 [2026-12-14 실측] "OBSIDIAN 27 다음 마일스톤 언제야"(→ ES End 2027-03-24) 다음 "그 단계까지 남은 내 업무" 가 열린 STELLAR 이번 주 업무를 냈다 —
        //    '그 단계·마일스톤까지' 는 앞 답의 '다음 마일스톤: X — 계획 날짜' 로 바꾸고, 앞 답이 한 프로젝트면 그 이름도 붙인다
        var msRef = /(그|이|해당|다음)\s*(단계|마일스톤|milestone)\s*(?:(?:으로|로|에)?\s*(?:들어가기|넘어가기|가기|진입하기|진입|넘어가)\s*)?(까지|전까지|전에)/i.exec(q);
        if (msRef) {
            var HM = window._ganttQaHistory || [], tm = [];
            for (var hm = HM.length - 1; hm >= 0 && HM[hm] && HM[hm].role !== 'user'; hm--) tm.unshift(String(HM[hm].text || ''));
            var tmx = tm.join('\n'), nx = [], rm2 = /다음 마일스톤:\s*\*\*([^*]+)\*\*\s*—\s*계획\s*(20\d\d-\d\d-\d\d)/g, mm2;
            while ((mm2 = rm2.exec(tmx))) nx.push({ st: mm2[1], d: mm2[2] });
            if (nx.length === 1) {
                var pjs = (tmx.match(/🏁 \*\*([^*]+)\*\* 마일스톤/g) || []).map(function (x) { return x.replace(/🏁 \*\*|\*\* 마일스톤/g, ''); });
                // 프로젝트는 앞 질문에 쓴 말 그대로(파일 이름을 붙이면 그 이름이 업무 찾을 말로 남아 0건이었다)
                var pq = HM[hm] && HM[hm].role === 'user' ? String(HM[hm].text || '') : '';
                var pre = pq.replace(/다음|마일스톤|milestone|단계|언제(야|예요|인가요)?|일정|날짜|알려\s*줘|은|는|[?？]/gi, ' ').replace(/\s+/g, ' ').trim();
                pre = pre ? pre + ' ' : '';
                return { q: (pre + q.replace(msRef[0], nx[0].d + '까지 마감')).replace(/마감\s*남은/, '마감').trim() };
            }
            // 🏁 [2026-12-14 실측] "STELLAR 다음 단계 들어가기 전에 꼭 끝내야 할 업무" — 앞 답이 마일스톤이 아니면 프로젝트 점검 목록으로 일반론이 됐다.
            //    '다음 단계 … 전에' 면 마일스톤 길('다음 마일스톤까지 남은 업무')로 — 다음 마일스톤 날짜까지 마감인 끝나지 않은 업무
            if (!nx.length && msRef[1] === '다음') {
                var rest0 = q.replace(msRef[0], ' ').replace(/꼭|반드시|먼저|끝내야\s*할|해야\s*할|처리해야\s*할|마쳐야\s*할|업무|일|것|거|뭐야|뭐|있어|알려\s*줘|[?？]/g, ' ').replace(/\s+/g, ' ').trim();
                return { q: (rest0 ? rest0 + ' ' : '') + '다음 마일스톤까지 남은 업무' };
            }
        }
        // ⏳ [2026-12-14 실측] "GABJO JIRA 열린 이슈 몇 개야"(줄마다 날짜) 다음 "그 중 제일 오래된 거" 가 날짜가 가장 늦은 GABJO-1 을 냈다 —
        //    앞 답 줄의 날짜로 가장 이른/늦은 것을 골라 그 줄로 바로 답한다(AI 0회). 날짜가 여럿이면 앞의 것(등록·시작일)을 쓴다
        var oldM = /^\s*(그\s*중|그중|위\s*(표|목록)?에서|이\s*중)\s*(에서)?\s*(제일|가장|젤)\s*(오래된|오래\s*된|먼저|예전|최근|최신|늦은|새로운)/.exec(q);
        if (oldM) {
            var HO = window._ganttQaHistory || [], to = [];
            for (var ho = HO.length - 1; ho >= 0 && HO[ho] && HO[ho].role !== 'user'; ho--) if (!HO[ho].viz) to.unshift(String(HO[ho].text || ''));
            var cand = [];
            to.join('\n').split('\n').forEach(function (ln) {
                var d = ln.match(/(20\d\d)-(\d{1,2})-(\d{1,2})/) || ln.match(/\|\s*(\d{1,2})\/(\d{1,2})\s*\|/);
                if (!d || !/^\s*([-*•]|\|)/.test(ln) || /^\s*\|\s*(#G|업무|단계|프로젝트)\s*\|/.test(ln)) return;
                var ts = d.length === 4 ? new Date(+d[1], +d[2] - 1, +d[3]).getTime() : new Date(new Date().getFullYear(), +d[1] - 1, +d[2]).getTime();
                cand.push({ ts: ts, ln: ln.trim() });
            });
            if (cand.length >= 2) {
                var newest = /최근|최신|늦은|새로운/.test(oldM[5]);
                var best = cand.reduce(function (a, b) { return (newest ? b.ts > a.ts : b.ts < a.ts) ? b : a; });
                var ties = cand.filter(function (c) { return c.ts === best.ts; });
                return { local: T((newest ? '🆕 앞 답에서 날짜가 가장 늦은 것' : '⏳ 앞 답에서 날짜가 가장 이른 것') + (ties.length > 1 ? '(같은 날 ' + ties.length + '건)' : '') + ':\n\n', (newest ? 'Newest' : 'Oldest') + ' in the previous answer:\n\n')
                    + ties.map(function (c) { return c.ln.charAt(0) === '|' ? '- ' + c.ln.replace(/^\|\s*|\s*\|$/g, '').replace(/\s*\|\s*/g, ' · ') : c.ln; }).join('\n')
                    + T('\n\n_(앞 답의 날짜로 바로 골랐습니다 — AI 호출 0회)_', '\n\n_(Picked by date from the previous answer — no AI call.)_') };
            }
        }
        // 🪐 [2026-12-14 실측] "GABJO-13 이슈 댓글 요약해줘" 다음 "그 이슈 담당자 이번 주 다른 업무는?" 이 댓글 작성자를 담당자로 냈다 —
        //    앞 질문·답에 JIRA 키가 하나뿐이면 '그 이슈' 를 그 키로 바꿔 원래 길(JIRA 이슈의 담당자 칸)로 보낸다
        var issRef = /(그|이|해당)\s*(이슈|jira\s*이슈|지라\s*이슈)/i.exec(q);
        if (issRef && !/\b[A-Z][A-Z0-9]{1,9}-\d+\b/.test(q)) {
            var HJ = window._ganttQaHistory || [], tj = '';
            for (var hj = HJ.length - 1; hj >= 0; hj--) { var mj = HJ[hj]; if (!mj) continue; tj = String(mj.text || '') + '\n' + tj; if (mj.role === 'user') break; }
            var keysJ = (tj.split(/\n💡|\n---/)[0].match(/\b[A-Z][A-Z0-9]{1,9}-\d{1,5}\b/g) || []).filter(function (k, i, a) { return a.indexOf(k) === i && !/^(RD\d|ECO|E\d)/.test(k); });
            if (keysJ.length === 1) return { q: q.replace(issRef[0], 'JIRA ' + keysJ[0] + ' 이슈').trim() };
        }
        // 🙋 [2026-12-14 실측] "COSMIC BTN Resin UL 이슈 어떻게 됐어"(앞 답: 담당자별 조치 — 오성열·이선우·김대환) 다음 "그 이슈 누가 맡고 있어" 가
        //    그룹웨어 메일을 다시 뒤져 엉뚱한 기안자들을 냈다 → 앞 답에 '이름 직급: 할 일' 줄이 있으면 그 줄들로 바로 답한다(AI 0회)
        if (/(그|이|저|해당)\s*(이슈|건|문제|일|업무)\s*(은|는)?\s*(누가|누구|담당자?)/.test(q) && !/\b[A-Z][A-Z0-9]{1,9}-\d+\b/.test(q) && !/메일|초안|써\s*줘|보내|회신/.test(q)) {
            var HW = window._ganttQaHistory || [], tw = [];
            for (var hw = HW.length - 1; hw >= 0 && HW[hw] && HW[hw].role !== 'user'; hw--) if (!HW[hw].viz) tw.unshift(String(HW[hw].text || ''));
            var who = [];
            tw.join('\n').split('\n').forEach(function (ln) {
                var m = ln.match(/^\s*[-*•]\s*\**\s*([가-힣]{2,4})\s*(책임|선임|수석|매니저|팀장|파트장|과장|대리|사원|님)?\s*\**\s*[:：]\s*(.+)$/);
                if (m) who.push('- **' + m[1] + (m[2] ? ' ' + m[2] : '') + '**: ' + m[3].replace(/\*\*/g, '').trim());
            });
            if (who.length) return { local: T('🙋 앞 답 기준으로 이 건을 맡은 사람은 다음과 같습니다.\n\n', 'Owners from the previous answer:\n\n') + who.join('\n')
                + T('\n\n_(앞 답의 담당자별 조치에서 바로 읽었습니다 — AI 호출 0회)_', '\n\n_(From the previous answer — no AI call.)_') };
        }
        // 👤 [2026-12-14 실측] "Amusnet 55C TSP 입고 일정"(앞 답: 담당 개발구매팀 정준석) 다음 "그 건 담당자한테 확인 메일 초안" 이 STELLAR 김충식에게 썼다 —
        //    앞 답에 '담당: 이름' 이 한 사람이면 '그 건 담당자' 를 '<앞 질문 주제> 담당 <이름>' 으로 바꾼다
        var ownRef = /(그|이|해당)\s*(건|이슈|문제|일|업무)\s*(의\s*)?(담당자|담당|책임자)/.exec(q);
        if (ownRef) {
            var HN = window._ganttQaHistory || [], tn = [], pqn = '';
            for (var hn = HN.length - 1; hn >= 0; hn--) { if (!HN[hn]) continue; if (HN[hn].role === 'user') { pqn = String(HN[hn].text || ''); break; } if (!HN[hn].viz) tn.unshift(String(HN[hn].text || '')); }
            // 앞 답에서 처음 나온 담당자(역할 줄임말·팀 이름은 건너뜀) — 여럿이면 먼저 적힌 사람
            var nms = []; (tn.join('\n').match(/담당(자)?\s*[:：]\s*(?:[A-Za-z]{2,5}\s+)?(?:[가-힣A-Za-z0-9]+팀\s*)?[가-힣]{2,4}/g) || []).forEach(function (x) { var mm = /([가-힣]{2,4})\s*$/.exec(x); if (mm && !/^(매니저|책임|선임|수석)$/.test(mm[1]) && nms.indexOf(mm[1]) < 0) nms.push(mm[1]); });
            if (nms.length > 1) nms = [nms[0]];
            var coreN = pqn.replace(/\s*(은|는|이|가)?\s*(어떻게\s*(됐|되었|돼|되고|진행)[^\s]*|어디까지[^\s]*|다시\s*언제[^\s]*|언제[^\s]*|뭐야|알려\s*줘|정리해\s*줘|왜[^\s]*|사유[^\s]*|이유[^\s]*|확인해\s*줘|있어\??|됐어\??)[\s\S]*$/, '').trim();
            if (nms.length === 1) return { q: q.replace(ownRef[0], (coreN ? coreN + ' 건 ' : '') + nms[0]).trim() };
            // [2026-12-14 실측] "LNW K2 Image Sticking 이슈 어떻게 됐어" 다음 "그 건 담당자 누구야" 가 열린 STELLAR 담당자 표를 냈다 — 앞 답에 담당자가 없으면 앞 질문 주제로 바꿔 묻는다
            if (!nms.length && coreN.length >= 4) return { q: q.replace(ownRef[0], coreN + ' ' + ownRef[4]).trim() };
        }
        var isRef = /(그|이|저|위|해당)\s*(이슈|지라\s*이슈|jira\s*이슈|티켓)/i.exec(q);
        if (isRef && !/\b[A-Z][A-Z0-9]{1,9}-\d+\b/.test(q)) {
            // 앞 답은 말풍선 여럿(글 + 칩 표 + 그림)이다 — 마지막 사람 말 뒤의 답 말풍선을 다 모아 본다(마지막 것만 보면 칩 표의 키 3개라 못 골랐다)
            var HJ0 = window._ganttQaHistory || [], tx = [];
            for (var hj = HJ0.length - 1; hj >= 0 && HJ0[hj] && HJ0[hj].role !== 'user'; hj--) { if (!HJ0[hj].viz && !/^\s*(📄|📱|📂|⏳)/u.test(String(HJ0[hj].text || ''))) tx.unshift(String(HJ0[hj].text || '')); }
            var aJ = tx.length ? { text: tx.join('\n') } : lastAnswer();
            if (aJ) {
                var uq = function (arr) { return arr.filter(function (v, i) { return arr.indexOf(v) === i; }); };
                var bk = uq((aJ.text.match(/\*\*\s*`?([A-Z][A-Z0-9]{1,9}-\d+)`?\s*\*\*/g) || []).map(function (x) { return x.replace(/[*`\s]/g, ''); }));
                var ak = uq(aJ.text.match(/\b[A-Z][A-Z0-9]{1,9}-\d+\b/g) || []);
                var kc = bk.length === 1 ? bk : ak;
                if (kc.length === 1) return { q: q.replace(isRef[0], kc[0] + ' 이슈').trim() };
            }
            // 🧷 [2026-12-14 실측] "Unidesa Harlem 무선충전기 공간 문제 어떻게 됐어" → "그 이슈 담당자한테 확인 메일 초안" 이 열린 STELLAR 이름으로 메일을 썼다.
            //    앞 답에 JIRA 키가 없으면 앞 질문의 주제(묻는 말을 뗀 것)로 '그 이슈' 를 바꾼다
            if (kc === undefined || !kc || kc.length !== 1) {
                var HI = window._ganttQaHistory || [], pq = '';
                for (var hi2 = HI.length - 1; hi2 >= 0; hi2--) { if (HI[hi2] && HI[hi2].role === 'user') { pq = String(HI[hi2].text || ''); break; } }
                var core = pq.replace(/\s*(은|는|이|가)?\s*(어떻게\s*(됐|되었|돼|되고|진행)[^\s]*|어디까지[^\s]*|뭐야|뭐였어|알려\s*줘|정리해\s*줘|왜[^\s]*|사유[^\s]*|이유[^\s]*|확인해\s*줘|있어\??|됐어\??)[\s\S]*$/, '').trim();
                if (core.length >= 4 && core !== pq.trim() || (core.length >= 4 && /이슈|문제|불량|지연|부족/.test(core))) return { q: q.replace(isRef[0], core).trim() };
            }
        }
        var matRef = /(그|이|저|위|해당)\s*(자재|부품|코드|품목|자재\s*코드|패널|터치|컨버터|보드|커넥터|케이블|하네스|유리|글라스)/.exec(q);
        if (matRef && !/\b\d{6}\b/.test(q)) {
            var aM = lastAnswer();
            if (aM) {
                var bold = (aM.text.match(/\*\*\s*`?(\d{6})`?\s*\*\*/g) || []).map(function (x) { return x.replace(/\D/g, ''); });
                var all = (aM.text.match(/(?:^|[^\d#])(\d{6})(?!\d)/g) || []).map(function (x) { return x.replace(/\D/g, ''); });
                var uniq = function (arr) { return arr.filter(function (v, i) { return arr.indexOf(v) === i; }); };
                // '자재코드' 라고 적힌 줄의 코드가 하나면 그것(실측: 같은 답에 KTK PN 502573 이 같이 있어 후보가 둘이라 못 바꿨다)
                var lab = []; aM.text.split('\n').forEach(function (ln) { if (/자재\s*코드|자재번호|품목\s*코드|material/i.test(ln)) (ln.match(/(?:^|[^\d#])(\d{6})(?!\d)/g) || []).forEach(function (x) { lab.push(x.replace(/\D/g, '')); }); });
                // [2026-12-11 실측] "SHUFFLER 4.3 BOM 터치 컨트롤러" → "그 부품 단가" 가 제품 코드 502541(KTK PN)의 단가를 냈다 — 부품을 물으면 제품 코드(50xxxx)는 뺀다
                var notProd = function (arr) { var u = uniq(arr); if (!/부품|자재|품목|패널|터치|컨버터|보드|커넥터|케이블|하네스|유리|글라스/.test(matRef[0])) return u; var np = u.filter(function (c) { return !/^50\d{4}$/.test(c); }); return np.length ? np : u; };
                bold = notProd(bold); lab = notProd(lab); all = notProd(all);
                var cand = uniq(bold).length === 1 ? uniq(bold) : uniq(lab).length === 1 ? uniq(lab) : uniq(all);
                // [2026-12-14 실측] "UNIDESA BTN 패널 뭐야"(**P1400HFH1MA00**, 6자리 코드 없음) → "그 패널 대체품 후보" 가 제품 코드 502504 로 바뀌었다 —
                //    부품을 묻는데 후보가 제품 코드(50xxxx)뿐이면 앞 답의 굵은 부품 모델명(하나뿐일 때)과 앞 질문의 프로젝트 말로 바꾼다
                if (/패널|터치|컨버터|보드|커넥터|케이블|하네스|유리|글라스|부품/.test(matRef[0]) && (!cand.length || cand.every(function (c) { return /^50\d{4}$/.test(c); }))) {
                    var mdl = uniq((aM.text.split(/\n💡|\n---/)[0].match(/\*\*\s*`?([A-Z0-9][A-Z0-9\-_.]{6,})`?\s*\*\*/g) || []).map(function (x) { return x.replace(/[*`\s]/g, ''); }).filter(function (x) { return /[A-Z]/.test(x) && /\d/.test(x) && !/^50\d{4}/.test(x); }));
                    if (mdl.length === 1) {
                        var HPm = window._ganttQaHistory || [], pqm = '';
                        for (var hp = HPm.length - 1; hp >= 0; hp--) { if (HPm[hp] && HPm[hp].role === 'user') { pqm = String(HPm[hp].text || ''); break; } }
                        var pjm = (pqm.match(/[A-Z][A-Za-z0-9]{2,}(\s+[A-Z0-9]{2,})?/) || [''])[0];
                        return { q: ((pjm ? pjm + ' ' : '') + q.replace(matRef[0], matRef[2] + ' ' + mdl[0])).trim() };
                    }
                    if (!cand.some(function (c) { return !/^50\d{4}$/.test(c); })) cand = [];
                }
                // "그 자재 재고" → "131769 재고" 만으로는 SAP 재고 어휘(재고 얼마·재고 알려…)에 안 걸려 BOM 찾기로 샜다 — 끝이 맨 이름씨면 '알려줘' 를 붙인다
                // [2026-12-14 실측] "SHUFFLER 4.3 패널 뭐야"(133025) → "그 패널 다른 프로젝트에도 써?" 가 열린 STELLAR BOM·Project list 만 뒤져 '없음' —
                //    다른 데서도 쓰냐는 물음은 SAP 사용처(그 부품이 들어간 상위 제품)로 묻는다
                if (cand.length === 1 && /다른\s*(프로젝트|제품|모델)|어디(에|서)?\s*(도\s*)?(쓰|사용)|쓰는\s*(곳|제품|모델|프로젝트)|사용\s*(하는|된|되는)\s*(곳|제품|모델|프로젝트)|공용|같이\s*써/.test(q)) return { q: cand[0] + ' 사용처 조회해줘' };
                if (cand.length === 1) { var nq = q.replace(matRef[0], cand[0]).trim(); if (/(재고|가격|단가|납기|사용처|공급업체|제조사)$/.test(nq)) nq += ' 알려줘'; return { q: nq }; }
            }
        }
        // 📇 [2026-12-11 실측] "ZITRO 출하 일정 이슈" → "그거 관련 담당자 연락처" 가 고객사(Zitro) 연락처 목록을 냈다 — 앞 답에 나온 사람(주소록에 있는 이름)으로 바꿔 묻는다
        if (/(그거|그것|그\s*건|그\s*이슈|위|이)?\s*관련\s*(담당자|자|된\s*사람|사람)/.test(q) && /연락처|전화|번호|메일\s*주소|이메일/.test(q) && window._addrFindByName) {
            var aC = lastAnswer();
            if (aC) {
                var bodyC = String(aC.text || '').split(/\n\s*(💡|---|🛠)/)[0];
                var nmC = (bodyC.match(/[가-힣]{2,4}/g) || []).map(function (x) { return x.replace(/(책임|선임|수석|매니저|님|팀장|부장|과장|대리|사원)$/, ''); })
                    .filter(function (x, i, arr) { return x.length >= 2 && arr.indexOf(x) === i; })
                    .filter(function (x) { var e = window._addrFindByName(x); return e && e.name === x; });
                if (nmC.length && nmC.length <= 6) return { q: nmC.join(', ') + ' 연락처' };
            }
        }
        // "STELLAR 지연 업무 중에 가장 오래된 것" → "그거 왜 늦어졌어" — 앞 질문이 가장·제일·첫 을 물었으면 앞 답 첫 줄, 줄이 하나면 그 줄
        var itM = /^(그거|그것|그\s*업무|그\s*건|이거|이것)\s*/.exec(q);
        // [2026-12-15 실측] 다른 프로젝트 업무 '자세히'(📄) 바로 뒤의 "그 업무 메일 보낸 사람 누구야" — 그 앞 표(3줄)를 보고 되물었다. 방금 자세히 본 업무를 가리킨다
        var LD = window._qaFuLastDetail;
        if (itM && LD && !(window._ganttQaHistory || []).slice(LD.at).some(function (m) { return m && m.role === 'user'; })) {
            if (/보낸|발신|누가\s*보냈|받은\s*사람|수신|참조|cc/i.test(q)) return { detail: { pj: LD.pj, tk: LD.tk, mode: 'mail' } };
            if (/자세히|상세|내용/.test(q)) return { detail: { pj: LD.pj, tk: LD.tk } };
        }
        if (itM && !/#G\d+/.test(q)) {
            var aI = lastAnswer();
            if (aI) {
                var HI = window._ganttQaHistory || [], pq = '';
                for (var k = aI.i - 1; k >= 0; k--) { if (HI[k] && HI[k].role === 'user') { pq = String(HI[k].text || ''); break; } }
                var RI = rowsOf(aI).rows, pick = null;
                if (RI.length === 1) pick = RI[0]; else if (RI.length && /가장|제일|최고|첫|맨\s*위|top/i.test(pq)) pick = RI[0];
                var pid = pick ? idOf(pick) : '';
                if (pid) return { q: q.replace(itM[0], pid + ' ') };
                // ❓ [2026-12-11 실측] 앞 답이 0건인데 "그거 담당자한테 메일 초안" → 엉뚱한 메일(사외 견적 회신) 초안이 나왔다 — 가리킬 줄이 없으면 되묻는다
                if (RI.length > 1) return { local: T('앞 답에 업무가 ' + RI.length + '개라 "' + itM[1] + '" 가 어느 것인지 모르겠습니다 — "' + RI.slice(0, 3).map(function (r) { return idOf(r) || nameOf(r) || ''; }).filter(Boolean).join('", "') + '" 처럼 번호를 적거나 "첫 번째" 라고 해 주세요.', 'Which one? Please give the #G number.') };
                if (!RI.length && /—\s*0\s*(건|통)|없습니다/.test(String(aI.text || ''))) return { local: T('앞 답에 업무·메일이 없어 "' + itM[1] + '" 가 무엇인지 모르겠습니다 — #G 번호나 업무 이름을 같이 적어 주세요.', 'The previous answer had no rows — please name the task (#G number).') };
            }
        }
        // 🕘 [2026-12-11 실측] "그 중 가장 최근 것 메일 원문 요약해줘" — 그룹웨어 최근 메일 57건으로 샜다. 앞 답 줄 중 날짜가 가장 늦은 줄(날짜를 못 읽으면 첫 줄)
        var recM = /(가장|제일)\s*(최근|최신|늦게\s*온|나중)\s*(것|거|건|업무|메일|이슈)?|최신\s*(것|거|건)|마지막\s*(것|거|건|줄)/.exec(q);
        if (recM && QA_FOLLOWUP.ref.test(q) && !/#G\d+/.test(q)) {
            var aR = lastAnswer();
            if (aR) {
                var RR = rowsOf(aR).rows.filter(function (r) { return idOf(r); });
                var yr = new Date().getFullYear();
                var dOf = function (r) { var m2 = /(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})/.exec(r.text); if (!m2) return 0; return m2[1] ? +new Date(+m2[1], +m2[2] - 1, +m2[3]) : +new Date(yr, +m2[4] - 1, +m2[5]); };
                if (RR.length) {
                    var best = RR[0], bd = dOf(best);
                    RR.forEach(function (r) { var d2 = dOf(r); if (d2 > bd) { bd = d2; best = r; } });
                    var rest2 = q.replace(QA_FOLLOWUP.ref, ' ').replace(recM[0], ' ').replace(/\s+/g, ' ').trim();
                    return { q: (idOf(best) + ' ' + (rest2 || '자세히')).trim() };
                }
            }
        }
        // 🕰 [2026-12-11 실측] JIRA 열린 이슈 10건 → "그 중 가장 오래된 것" 이 STELLAR 간트의 가장 묵은 할 일(#G2)로 샜다 — 앞 답 줄 중 날짜가 가장 이른 줄,
        //    날짜가 없으면 JIRA 키 번호가 가장 작은 줄(번호는 만든 순서)
        var oldM = /(가장|제일)\s*(오래된|오래\s*된|오래\s*묵은|예전|처음|먼저\s*생긴)\s*(것|거|건|업무|메일|이슈)?/.exec(q);
        if (oldM && QA_FOLLOWUP.ref.test(q) && !/#G\d+/.test(q)) {
            var aO = lastAnswer();
            if (aO) {
                var RO = rowsOf(aO).rows.filter(function (r) { return idOf(r); }), yrO = new Date().getFullYear();
                var dO = function (r) { var m2 = /(\d{4})-(\d{2})-(\d{2})|(\d{1,2})\/(\d{1,2})/.exec(r.text); if (!m2) return 0; return m2[1] ? +new Date(+m2[1], +m2[2] - 1, +m2[3]) : +new Date(yrO, +m2[4] - 1, +m2[5]); };
                var kO = function (r) { var m3 = /-(\d+)$/.exec(idOf(r)); return m3 ? +m3[1] : Infinity; };
                if (RO.length) {
                    var hasD = RO.some(function (r) { return dO(r) > 0; }), bO = RO[0];
                    RO.forEach(function (r) { if (hasD ? (dO(r) && dO(r) < (dO(bO) || Infinity)) : kO(r) < kO(bO)) bO = r; });
                    var restO = q.replace(QA_FOLLOWUP.ref, ' ').replace(oldM[0], ' ').replace(/\s+/g, ' ').trim();
                    return { q: (idOf(bO) + ' ' + (restO || '자세히')).trim() };
                }
            }
        }
        var hasRef = QA_FOLLOWUP.ref.test(q), hasWho = QA_FOLLOWUP.who.test(q);
        var ordM = /(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(번째|번\s*째)|(\d{1,2})\s*번\s*(째|업무|이슈|줄|항목|것|거)?(?![0-9])/.exec(q);
        if (!hasRef && !hasWho && !(ordM && /번째|번\s*(업무|이슈|줄|항목)/.test(q))) return null;
        if (/^A\d+\s*대화/.test(q)) return null;   // "A8 대화 5번" 은 기존 턴+행 참조(js/04h)가 푼다
        var a = lastAnswer(); if (!a) return null;
        var R = rowsOf(a), rows = R.rows;
        // ③ 그 담당자 — 방금 집은 줄 → 앞 답이 한 건짜리 상세면 그 담당자
        if (hasWho && !hasRef && !ordM) {
            var nm = '';
            if (window._qaFuLast && a.i >= window._qaFuLast.at - 1 && window._qaFuLast.who) nm = window._qaFuLast.who;
            if (!nm) { var ws = {}; (a.text.match(/담당(자)?\s*[:：]\s*\**\s*([가-힣]{2,4})/g) || []).forEach(function (s) { ws[s.replace(/.*[:：]\s*\**\s*/, '')] = 1; }); var k = Object.keys(ws); if (k.length === 1) nm = k[0]; }
            if (!nm && rows.length === 1) nm = whoOfRow(rows[0], R.head);
            return nm ? { q: q.replace(QA_FOLLOWUP.who, nm) } : null;
        }
        if (!rows.length) return null;
        // ② 몇 번째
        if (ordM) {
            var n = ordM[1] ? QA_FOLLOWUP.ord[ordM[1]] : +ordM[3];
            // [2026-12-15 실측] "OBSIDIAN 27 다음 마일스톤까지 남은 업무 → 그 중 첫 번째 자세히" — 마일스톤 표의 첫 줄을 집어 열린 프로젝트 날짜까지 섞어 답했다.
            //   그 답의 물음은 '남은 업무' 라 아래 업무 목록에서 집는다('단계' 를 물으면 표 그대로)
            var msH = /^🏁\s*\*\*([^*]+)\*\*/m.exec(a.text), msT = msH && !/단계|마일스톤/.test(q) ? (a.text.split(/미완료 업무[^\n]*\n/)[1] || '').split('\n').map(function (l) { return (/^\s*-\s+(?:📧\s*)?(.+?)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*$/.exec(l) || [])[1]; }).filter(Boolean) : [];
            if (msH && !msT.length && rows[n - 1] && rows[n - 1].cells && R.head && /단계/.test(R.head[0] || '') && /자세히|상세|내용/.test(q)) {
                var mc0 = rows[n - 1].cells.map(function (x) { return String(x || '').replace(/\*\*|▶/g, '').trim(); });
                return { local: '🏁 **' + mc0[0] + '** — ' + msH[1].trim() + '\n- 계획: ' + (mc0[1] || '-') + ' · 실적: ' + (mc0[2] === '-' ? '안 적힘' : mc0[2]) + '\n- 현황: ' + (mc0[3] || '-') + (/지연/.test(mc0[3] || '') && mc0[2] === '-' ? '\n\n이미 끝난 단계라면 프로젝트 개요 ▸ 마일스톤에 실적 날짜를 적으면 지연 표시가 없어집니다.' : '') + '\n\n_(앞 답에서 그대로 — AI 호출 0회)_' };
            }
            if (msT.length && /자세히|상세|내용/.test(q) && !/메일|원문/.test(q)) {
                if (!msT[n - 1]) return { local: T('⚠️ 앞 답의 남은 업무는 ' + msT.length + '건입니다.', 'Only ' + msT.length + ' tasks.') };
                var mg = /#G\d+/.exec(msT[n - 1]), mf = (/·\s*([^·]+_[^·]+)\s*$/.exec(msH[1]) || [null, msH[1]])[1].trim();
                return mg ? { q: mg[0] + ' 자세히' } : { detail: { pj: mf, tk: msT[n - 1].replace(/\*\*/g, '').trim() } };
            }
            var r = rows[n - 1]; if (!r) return { local: T('⚠️ 앞 답에는 ' + rows.length + '줄뿐이라 ' + n + '번째가 없습니다.', 'Only ' + rows.length + ' rows.') };
            var id = idOf(r), nmR = nameOf(r);
            window._qaFuLast = { at: (window._ganttQaHistory || []).length + 1, who: whoOfRow(r, R.head), id: id };
            var rest = q.replace(QA_FOLLOWUP.ref, ' ').replace(ordM[0], ' ').replace(/\s+/g, ' ').trim();
            // 줄이 업무가 아니라 프로젝트(고객>프로젝트>모델 · 파일)면 따옴표 없이 프로젝트 이름만 — 따옴표로 넣으면 찾을 말로 잡혀 0건이었다
            // 다른 프로젝트 표(#G 없음, 첫 열 프로젝트·업무 열 있음) — 프로젝트 이름 + "업무 이름" 으로 바꿔 쓴다(실측: '그 중 첫 번째 자세히' 가 프로젝트 전체 요약으로 샜다)
            if (!id && r.cells && R.head && /프로젝트|project/i.test(R.head[0] || '') && R.head.some(function (h) { return /^업무$|task/i.test(h); }) && /자세히|상세|내용|메일|원문/.test(q)) {
                var wi = R.head.findIndex(function (h) { return /^업무$|task/i.test(h); });
                var pj = String(r.cells[0] || '').replace(/\s*·.*$/, '').trim(), tk = String(r.cells[wi] || '').replace(/^📧\s*/, '').trim();
                if (tk && /자세히|상세|내용/.test(q) && !/메일|원문|요약|정리/.test(q)) return { detail: { pj: pj, tk: tk, mode: { file: (String(r.cells[0] || '').split('·')[1] || '').trim() } } };
                if (tk) return { q: (pj + ' "' + tk + '" 업무 ' + rest).trim() };
            }
            // [2026-12-15 실측] "AMUSNET 55C 이번 주 마감 업무 → HW 것만 → 그 중 첫 번째 자세히" — 다른 프로젝트 한 개의 표는 프로젝트 열이 없고 #G 도 없어 AI 로 샜다.
            //   답 머리 줄(📅 **고객>프로젝트 · 파일 이름**)에서 프로젝트를 꺼내 같은 꼴로 바꿔 쓴다
            if (!id && r.cells && R.head && !/프로젝트|project/i.test(R.head[0] || '') && R.head.some(function (h) { return /^업무$|task/i.test(h); }) && /자세히|상세|내용|메일|원문/.test(q)) {
                var wi2 = R.head.findIndex(function (h) { return /^업무$|task/i.test(h); }), tk2 = String(r.cells[wi2] || '').replace(/^📧\s*/, '').trim();
                var aSrcText = '', HH = window._ganttQaHistory || [];
                for (var hk = a.i; hk >= 0 && hk >= a.i - 8; hk--) { var ht = HH[hk] && HH[hk].role === 'ai' ? String(HH[hk].text || '') : ''; if (/^📅\s*\*\*/m.test(ht)) { aSrcText = ht; break; } }
                var hm = /^📅\s*\*\*([^*]+)\*\*/m.exec(aSrcText);
                var pj2 = hm ? (/·\s*([^·]+_[^·]+)\s*$/.exec(hm[1]) || [null, hm[1]])[1].trim() : '';
                if (tk2 && pj2 && !/앞 답에서/.test(pj2)) return /자세히|상세|내용/.test(q) && !/메일|원문|요약|정리/.test(q) ? { detail: { pj: pj2, tk: tk2 } } : { q: (pj2 + ' "' + tk2 + '" 업무 ' + rest).trim() };
            }
            // 표의 첫 열이 '프로젝트' 면 그 칸(괄호 안 파일 이름이 있으면 그것 — 화면 이름보다 정확히 한 프로젝트를 가리킨다)
            if (!id && r.cells && R.head && /프로젝트|project/i.test(R.head[0] || '')) {
                var c0 = String(r.cells[0] || '').replace(/\*\*/g, '').trim(), fm = /\(([^()]*_[^()]*)\)\s*$/.exec(c0);
                var pn0 = (fm ? fm[1] : c0).replace(/\.json$/i, '').trim();
                if (pn0) return { q: (pn0 + ' ' + rest.replace(/^(프로젝트|project)\s*(의|에서)?\s*/i, '')).trim() };
            }
            var projM = !id && /([^\s*>|]+>[^·(|]+)/.exec(r.text.replace(/\*\*/g, ''));
            if (projM) { var pn = projM[1].trim(); return { q: (pn + ' ' + rest.replace(/^(프로젝트|project)\s*(의|에서)?\s*/i, '')).trim() }; }
            // ✉️ [2026-12-14 실측] "그 중 두 번째 메일 답장 초안" — 2번(Le Doan 견적 메일)인데 같은 제목 스레드의 김호영 메일로 답장이 써졌다. 줄에 보낸 사람·시각이 있으면 같이 넘긴다
            var sndM = !id && /메일|답장|회신|원문/.test(rest) ? /보낸\s*(사람|이)\s*[:：]?\s*\**\s*([^*()\-\n|]{2,40}?)\s*(\(|\*|-|\||$)/.exec(r.text) : null;
            var whenM = !id && sndM ? /(20\d\d-\d\d-\d\d)(\s+\d{1,2}:\d\d)?/.exec(r.text) : null;
            if (sndM) return { q: ((nmR ? '"' + nmR + '" ' : '') + sndM[2].trim() + ' 가 보낸' + (whenM ? ' ' + whenM[0] : '') + ' ' + rest).trim() };
            return { q: ((id ? id + ' ' : '') + (nmR ? '"' + nmR + '" ' : '') + rest).trim() };
        }
        // ⏰ [2026-12-14 실측] "SHUFFLER 3.0 이번 달 마감 업무 몇 건"(17건 표) → "그 중 지난 거" 가 주간 돌아보기·STELLAR 업무 60여 건을 늘어놓았다 —
        //    앞 표에 '마감' 열이 있으면 마감일이 오늘보다 앞이고 끝나지 않은(한 일·완료 아님) 줄만 바로 고른다(AI 0회)
        if (/지난|지연|밀린|넘긴|늦은|기한\s*(넘|지)|마감\s*지/.test(q) && R.head && rows.length && rows[0].cells) {
            var dueI = R.head.findIndex(function (h) { return /마감|due|완료\s*예정|기한/i.test(h); });
            var stI = R.head.findIndex(function (h) { return /상태|status/i.test(h); });
            if (dueI >= 0) {
                var td0 = new Date(); td0.setHours(0, 0, 0, 0);
                var dOf = function (v) { var m = /(?:(20\d\d)[-./])?(\d{1,2})[/.-](\d{1,2})/.exec(String(v || '')); if (!m) return null; var y = m[1] ? +m[1] : td0.getFullYear(), d = new Date(y, +m[2] - 1, +m[3]); if (!m[1] && d - td0 > 180 * 86400000) d.setFullYear(y - 1); return d; };
                var late = rows.filter(function (r) { var d = dOf(r.cells[dueI]); var st = stI >= 0 ? String(r.cells[stI] || '') : ''; return d && d < td0 && !/한\s*일|완료|done|닫힘|해결/i.test(st); });
                var L0 = ['⏰ **' + T('앞 표에서 마감이 지났는데 끝나지 않은 것', 'Past due and not done in the previous table') + '** — ' + late.length + T('건 / ' + rows.length + '건', ' of ' + rows.length) + ' (' + T('오늘 ', 'today ') + (td0.getMonth() + 1) + '/' + td0.getDate() + ')', ''];
                if (late.length) { L0.push('| ' + R.head.join(' | ') + ' |', '|' + '---|'.repeat(R.head.length)); late.forEach(function (r) { L0.push('| ' + r.cells.join(' | ') + ' |'); }); }
                else L0.push(T('마감이 지난 미완료 업무가 없습니다.', 'None.'));
                L0.push('', T('_(앞 표에서 바로 골랐습니다 — AI 호출 0회. 메일에서 들어온 📧 업무는 사건 기록이라 간트 \'지연\' 집계에선 빠집니다.)_', '_(Filtered from the previous table — no AI call.)_'));
                return { local: L0.join('\n') };
            }
        }
        var terms = termsOf(q);
        if (!terms.length) return null;
        var hit = rows.filter(function (r) { var t = r.text.toLowerCase(); return terms.every(function (w) { return t.indexOf(w.toLowerCase()) >= 0; }); });
        // "그 중 저온 노이즈 이슈에 진행 상황 묻는 댓글 초안 써줘" — 줄에 없는 말(진행·댓글…)이 섞여도, 어느 줄에든 든 말만으로 가장 많이 맞는 한 줄을 고른다
        if (!hit.length && !QA_FOLLOWUP.only.test(q)) {
            var known = terms.filter(function (w) { return rows.some(function (r) { return r.text.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); });
            if (known.length) {
                var sc = rows.map(function (r) { var t = r.text.toLowerCase(); return known.filter(function (w) { return t.indexOf(w.toLowerCase()) >= 0; }).length; });
                var best = Math.max.apply(null, sc), nb = sc.filter(function (x) { return x === best; }).length;
                if (best > 0 && nb === 1) hit = [rows[sc.indexOf(best)]];
            }
        }
        // ① 걸러 보이기
        if (QA_FOLLOWUP.only.test(q)) {
            // 🧠 [2026-12-11 실측] "그 중 고객 관련된 것만" — 글자가 그대로 든 줄이 없다고 끝났다. 뜻으로 골라야 하니 앞 답 줄을 붙여 AI 가 고르게(추론 — 도구 안 부름)
            // 뜻으로 가르는 말(고객·사내·외부·품질·급한·중요…)은 글자가 든 줄 하나만 집으면 틀린다(실측: '고객' 이 글자로 든 한 줄만 나옴) — 처음부터 뜻으로
            if (/고객|바이어|사내|외부|협력사|업체|품질|신뢰성|일정|비용|원가|급한|중요|위험|이슈|문제/.test(terms.join(' ')) && hit.length !== rows.length) hit = [];
            // 🧩 [2026-12-14 실측] "STELLAR 그 결재 중 이 프로젝트 관련된 것만" — 결재 대기 2건(Customer Approval Sheet 133495·133364)을 두고 STELLAR 결재 20건을 새로 검색했다.
            //    '이 프로젝트·<프로젝트> 관련' 이면 줄의 6자리 자재 코드가 열린 프로젝트 BOM 에 있는지 + 프로젝트 이름 낱말로 가른다(AI 0회)
            if (/(이|그|우리)\s*프로젝트|관련/.test(q) && rows.some(function (r) { return /(?<!\d)\d{6}(?!\d)/.test(r.text); })) {
                var td9 = window.tabData || {}, bomC = {}, pm9 = window.projectMeta || {};
                Object.keys(td9.bomByUnit || {}).forEach(function (u) { var st = td9.bomByUnit[u] || {}; (st.rows || []).forEach(function (b) { var c = String(b.IDNRK || b.code || b.idnrk || b.matnr || '').replace(/^0+/, ''); if (/^\d{6}$/.test(c)) bomC[c] = u || 1; }); });
                (((td9.bom || {}).rows) || []).forEach(function (b) { var c = String(b.IDNRK || b.code || b.idnrk || '').replace(/^0+/, ''); if (/^\d{6}$/.test(c)) bomC[c] = bomC[c] || 1; });
                var pw = String((pm9.프로젝트명 || '') + ' ' + (window.currentDriveFileName || '')).toLowerCase().split(/[^a-z0-9가-힣]+/).filter(function (w) { return w.length >= 4 && !/^(lnw|json|mvd|tvd|tpr)$/.test(w); });
                if (Object.keys(bomC).length) {
                    var rel = [], why = [];
                    rows.forEach(function (r) {
                        var t = r.text.toLowerCase(), cs = (r.text.match(/(?<!\d)\d{6}(?!\d)/g) || []).filter(function (c) { return bomC[c]; }), nw = pw.filter(function (w) { return t.indexOf(w) >= 0; });
                        if (cs.length || nw.length) { rel.push(r); why.push(cs.length ? 'BOM 코드 ' + cs.join(',') : '이름 ' + nw[0]); }
                    });
                    var Lp = ['🧩 **' + T('앞 답에서 이 프로젝트(' + (pm9.프로젝트명 || window.currentDriveFileName || '') + ') 관련 줄만', 'Rows related to this project') + '** — ' + rel.length + T('건 / ' + rows.length + '건', ' of ' + rows.length), ''];
                    rel.forEach(function (r, k) { Lp.push((k + 1) + '. ' + String(r.text).replace(/\s+/g, ' ').slice(0, 200) + ' — ' + why[k]); });
                    if (!rel.length) Lp.push(T('앞 답 줄의 6자리 자재 코드가 이 프로젝트 BOM 에 없고, 프로젝트 이름도 들어 있지 않습니다 — 관련 없는 것으로 봅니다.', 'None match this project BOM or name.'));
                    Lp.push('', T('_(열린 프로젝트의 저장된 BOM 코드와 이름으로 골랐습니다 — AI 호출 0회)_', '_(Matched by saved BOM codes — no AI call)_'));
                    return { local: Lp.join('\n') };
                }
            }
            //    (질문으로 다시 넘기면 붙인 줄의 말이 다른 길(SAP 납품 등)에 걸린다 — 실측. 그래서 AI 를 여기서 한 번만 직접 부른다)
            if (!hit.length) return { aiFilter: { terms: terms, rows: rows.slice(0, 40).map(function (r) { return String(r.text).slice(0, 240); }) } };
            var L = ['🔗 **' + T('앞 답에서 "' + terms.join(' ') + '" 줄만', 'Rows with "' + terms.join(' ') + '"') + '** — ' + hit.length + T('건 / ' + rows.length + '건', ' of ' + rows.length), ''];
            if (R.head && hit[0].cells) {
                L.push('| ' + R.head.join(' | ') + ' |', '|' + '---|'.repeat(R.head.length));
                hit.forEach(function (r) { L.push('| ' + r.cells.join(' | ') + ' |'); });
            } else hit.forEach(function (r, k) { L.push((k + 1) + '. ' + r.text); });
            L.push('', T('_(앞 답에서 바로 골랐습니다 — AI 호출 0회. 이어서 "그 중 첫 번째 …" 처럼 물을 수 있습니다.)_', '_(Filtered from the previous answer — no AI call.)_'));
            return { local: L.join('\n') };
        }
        // ② 그 중 X — 한 줄이면 그 줄로 바꿔 쓴다
        if (hasRef && hit.length === 1) {
            var r1 = hit[0], id1 = idOf(r1);
            window._qaFuLast = { at: (window._ganttQaHistory || []).length + 1, who: whoOfRow(r1, R.head), id: id1 };
            var rest1 = q.replace(QA_FOLLOWUP.ref, ' ').replace(/\s+/g, ' ').trim();
            return id1 ? { q: id1 + ' ' + rest1 } : { q: '"' + nameOf(r1) + '" ' + rest1 };
        }
        return null;
    };
    // 📧 "#G1043 … 메일 원문 요약해줘" — 열린 프로젝트 줄의 메일 머리·메일 분석 내용·원문 앞부분(AI 0회). 그룹웨어 메일함으로 새지 않게
    window._qaRowMailAnswer = function (q) {
        var m = /#G(\d+)/.exec(q);
        if (!m || !/메일|원문|mail/i.test(q) || !/요약|원문|보여|내용|알려|자세히|상세/.test(q)) return null;
        var gd = window.globalData || [], ci = window.colIdx || {}, row = gd[+m[1]];
        if (!row || !row._mailRaw) return null;
        var mr = row._mailRaw, c = ci.content >= 0 ? String(row[ci.content] || '') : '';
        var L = ['📧 **#G' + m[1] + T(' 업무의 메일', ' mail') + '**', '',
                 '- ' + T('제목', 'Subject') + ': ' + String(mr.subject || '').slice(0, 120),
                 '- ' + T('보낸 사람', 'From') + ': ' + String(mr.sender || '').slice(0, 80) + (mr.to ? ' → ' + String(mr.to).slice(0, 80) : ''),
                 '- ' + T('날짜', 'Date') + ': ' + String(mr.date || '').slice(0, 25)];
        if (c) { L.push('', '**' + T('메일 분석(간트 상세내용)', 'Mail analysis') + '**'); c.split('\n').forEach(function (l) { l = l.trim(); if (l) L.push('- ' + l.slice(0, 300)); }); }
        var b = String(mr.body2000 || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
        if (b) { var cut = b.search(/\n\s*(-----Original Message|From:|보낸 사람:|-----원본 메시지|On .{5,60} wrote:)/); if (cut > 80) b = b.slice(0, cut); L.push('', '**' + T('원문 앞부분', 'Body (start)') + '**', '> ' + b.slice(0, 700).replace(/\n/g, '\n> ') + (b.length > 700 ? ' …' : '')); }
        L.push('', T('_(간트 줄의 메일에서 바로 읽었습니다 — AI 호출 0회. 원문 전체는 #G' + m[1] + ' 의 📧 를 누르세요.)_', '_(From the Gantt row mail — no AI call.)_'));
        return L.join('\n');
    };
    // 📌 [2026-12-11 사용자 지적 "도표만 보여주고 끝 — 상세정보·꼬리 질문·요약이 없어 모르는 사람은 못 알아본다"]
    //    ① "#G1043 자세히" = 그 업무 한 줄의 담당·상태·기간·메일 머리·내용(AI 0회)
    function gdRow(g) { var gd = window.globalData || []; return gd[g] || null; }
    function coreOf(row) {
        var ci = window.colIdx || {}, c = ci.content >= 0 ? String(row[ci.content] || '') : '';
        // [2026-12-11 실측] _mailContentParse 에는 core 가 없어 첫 줄 머리('[회신/답변][누구 → 누구] 날짜')가 그대로 나왔다 — 칸 글에서 [핵심내용] 을 직접 꺼낸다
        var km = /\[핵심내용\]\s*([^\[]+)/.exec(c), mc = km ? { core: km[1] } : null;
        var t = (mc && mc.core) || c.split('\n').filter(function (l) { return l.trim() && !/^\[(출처|담당구분)\]/.test(l); })[0] || '';
        return String(t).replace(/^\[[^\]]*\]\s*/, '').replace(/\s+/g, ' ').trim();
    }
    // ✉️❓ [2026-12-11 실측] "#G1058 담당자한테 확인 메일 초안 써줘" → "#G1058 로 검색 0건" · "그거 왜 늦어졌어" → 일반 지식 답.
    //    '#G번호 + 메일 초안' 은 담당자 이름·업무 이름·핵심 내용을 채운 문장으로, '#G번호 + 왜·원인' 은 그 줄의 기간·상태·내용을 붙여 넘긴다(AI 는 그 사실로 답한다)
    // ⚡ [2026-12-11 사용자 요청 "확인된 정보를 알람 공지 할까요? 관련자에게 답변 쓸까요? 일일 보고로 등록? 할일·한일·막힌일·요청 설정? 캘린더 등록? — 제안 질문 칩"]
    //    #G 업무가 나온 답 아래에 '⚡ 바로 하기' 칩 — 누르면 기존 쓰기 도구로 **초안**만 만들고, 사람이 확인해야 실행된다(목록은 데이터)
    // 🎯 [2026-12-11 사용자 지적 "무조건 칩을 다 보여주지 말고 맥락을 파악해서 — 칩이 많아지면 화면이 꽉 찬다"]
    //    칩마다 그 업무·질문에 맞는 정도(점수)를 매겨 **맞는 것만, 많아야 QA_ACTION_MAX 개** 보인다. 점수 규칙은 칩 옆 when(데이터).
    //    점검에서 오류(다른 프로젝트·날짜 거꾸로)가 보이면 그 칩만 보인다(js/109 _qaCheckChips).
    window.QA_ACTION_MAX = window.QA_ACTION_MAX || 3;
    window.QA_ACTION_CHIPS = window.QA_ACTION_CHIPS || [
        { id: 'done',    label: '✅ 한 일로 닫을까요?',       cmd: '#G{g} 상태 한 일로 바꿔줘',
          when: function (c) { return c.done ? 0 : c.overdue ? 9 : c.q.doneW ? 8 : 0; } },
        { id: 'blocked', label: '🚧 막힌 일로 표시할까요?',   cmd: '#G{g} 상태 막힌 일로 바꿔줘',
          when: function (c) { return c.done || c.st === '지연' ? 0 : c.problem && !c.fix ? 6 : c.q.blockW ? 7 : 0; } },
        { id: 'decide',  label: '🙋 결정·요청으로 둘까요?',   cmd: '#G{g} 상태 결정·요청으로 바꿔줘',
          when: function (c) { return c.done || c.st === '대기' ? 0 : c.asks ? 5 : 0; } },
        { id: 'mail',    label: '✉️ 관련자에게 메일 쓸까요?', cmd: '#G{g} 담당자한테 확인 메일 초안 써줘',
          when: function (c) { return c.done ? 0 : c.q.mailW ? 9 : (c.asks && c.mail) ? 5 : 0; } },
        { id: 'pin',     label: '🔔 알람 켤까요?',            cmd: '#G{g} 알람 켜줘',
          when: function (c) { return c.pinned || c.done ? 0 : c.q.pinW ? 9 : (c.dueIn >= 0 && c.dueIn <= 3) ? 4 : 0; } },
        { id: 'cal',     label: '📅 캘린더에 넣을까요?',       cmd: '#G{g} 마감일을 캘린더에 등록해줘',
          when: function (c) { return c.done ? 0 : c.q.calW ? 9 : (c.dueIn >= 1 && c.dueIn <= 14 && !c.mail) ? 3 : 0; } },
        { id: 'daily',   label: '📔 일일 보고에 넣을까요?',   cmd: '#G{g} 오늘 일일보고에 넣어줘',
          when: function (c) { return c.q.dailyW ? 9 : (c.touchToday && !c.done) ? 3 : 0; } },
        { id: 'notice',  label: '📢 공지 올릴까요?',          cmd: '#G{g} 앱 공지로 등록해줘',
          when: function (c) { return c.q.noticeW ? 9 : 0; } }
    ];
    function actionCtx(g, q) {
        var row = gdRow(+g); if (!row || row._level === undefined) return null;
        var ci = window.colIdx || {}, c = ci.content >= 0 ? String(row[ci.content] || '') : '';
        var st = ci.status >= 0 ? String(row[ci.status] || '') : '', st2 = window._ganttStatusStore ? window._ganttStatusStore(st) : st;
        var d0 = new Date(); d0.setHours(0, 0, 0, 0);
        var e = row._calcPlanTs || 0, s0 = row._calcStartTs || 0, day = 86400000;
        q = String(q || '');
        return {
            st: st2, done: st2 === '완료', pinned: !!row._알림, mail: !!row._mailRaw,
            overdue: !!(window._ganttIsOverdue && window._ganttIsOverdue(row, ci, Date.now())),
            dueIn: e ? Math.round((e - d0.getTime()) / day) : -999,
            touchToday: (s0 && Math.abs(s0 - d0.getTime()) < day) || (e && Math.abs(e - d0.getTime()) < day),
            problem: /\[문제점\]\s*\S/.test(c), fix: /\[대책\]\s*\S/.test(c),
            asks: /요청|회신|확인\s*바|검토\s*바|결정|승인|문의/.test(c),
            q: { doneW: /완료|끝났|닫|마무리/.test(q), blockW: /막힌|막혀|이슈|문제/.test(q), mailW: /메일|답장|회신|연락/.test(q),
                 pinW: /알람|알림|챙겨|잊지/.test(q), calW: /캘린더|일정\s*(등록|추가)/.test(q), dailyW: /일일\s*보고|보고에/.test(q), noticeW: /공지|공유해|알려\s*줘\s*팀/.test(q) }
        };
    }
    window._qaActionBlock = function (g, q) {
        var ctx = actionCtx(g, q); if (!ctx) return '';
        var picks = window.QA_ACTION_CHIPS.map(function (ch) { var sc = 0; try { sc = ch.when ? ch.when(ctx) : 1; } catch (e) { sc = 0; } return { ch: ch, sc: sc }; })
            .filter(function (x) { return x.sc > 0; }).sort(function (a, b) { return b.sc - a.sc; }).slice(0, window.QA_ACTION_MAX || 3);
        if (!picks.length) return '';
        return ['', '⚡ 바로 하기'].concat(picks.map(function (x) { return '- ' + x.ch.label + ' ⟹ ' + x.ch.cmd.replace('{g}', g); })).join('\n');
    };
    // 📢 [2026-12-11] "#G… 앱 공지로 등록해줘" — 이 앱 알람/공지 탭의 공지 초안(📢 공지 등록 · 이대로 등록/취소 버튼)을 AI 없이 바로 만든다.
    //    AI 에 맡기면 그룹웨어 전사 게시판 글 초안으로 갔다(실측). 기준일 = 업무 마감일, 수신인 = 담당 칸의 사람, 등록은 사람이 누를 때만
    window._qaRowNoticeDraft = function (q) {
        var m = /#G(\d+)/.exec(q);
        if (!m || !/공지/.test(q) || !/등록|올려|초안|만들어|써/.test(q) || /게시판|그룹웨어/.test(q)) return null;
        if (!window._parseNoticeDraftBlock || !window._aiBuildNoticeDraftFromParsed || !window._aiNoticeDraftPreviewMd) return null;
        var g = +m[1], row = gdRow(g); if (!row || row._level === undefined) return null;
        var ci = window.colIdx || {}, nm = window._qaRowNameOf ? window._qaRowNameOf(row, ci) : '';
        var who = window._qaWhoOf ? window._qaWhoOf(row, ci, { open: true, meta: window.projectMeta || {}, members3: (window.tabData && window.tabData.projectMembers3) || [] }) : '';
        var names = (String(who).match(/[가-힣]{2,4}/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; });
        var ts = row._calcPlanTs || row._calcStartTs || Date.now(), x = new Date(ts);
        var dd = x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
        var c = ci.content >= 0 ? String(row[ci.content] || '') : '', tg = function (k) { var r = new RegExp('\\[' + k + '\\]\\s*([^\\[]+)').exec(c); return r ? r[1].trim() : ''; };
        var body = [tg('핵심내용'), tg('To do') ? 'To do: ' + tg('To do') : '', tg('문제점') ? '문제점: ' + tg('문제점') : ''].filter(Boolean).join('\n') || coreOf(row);
        var pm = window.projectMeta || {};
        var blk = ['제목: [' + (pm.프로젝트명 || pm.모델명 || '프로젝트') + '] ' + nm, '기준일: ' + dd, 'D-day: 0', names.length ? '수신인: ' + names.join(', ') : '', '내용:', body + '\n(간트 #G' + g + ')'].filter(Boolean).join('\n');
        var draft = window._aiBuildNoticeDraftFromParsed(window._parseNoticeDraftBlock(blk));
        window._ganttQaPendingNoticeDraft = draft;
        return { text: window._aiNoticeDraftPreviewMd(draft) + '\n\n' + T('_(간트 #G' + g + ' 에서 바로 만든 앱 알람/공지 탭 공지 초안입니다 — 그룹웨어 게시판이 아닙니다. 아래 [이대로 등록]을 눌러야 등록됩니다.)_', '_(App notice draft — press Register to save.)_'), id: draft.id };
    };
    window._qaRowContextRewrite = function (q) {
        if (/^\s*#(추론|sap|프로젝트)/i.test(String(q || ''))) return null;
        var m = /#G(\d+)/.exec(q); if (!m) return null;
        var mailW = /메일|이메일|mail/i.test(q) && /초안|써|작성|보내/.test(q) && !/공지/.test(q), whyW = /왜|원인|이유|늦어|밀린|지연된/.test(q);
        var calW = /캘린더|일정/.test(q) && /등록|추가|넣어/.test(q), notW = /공지/.test(q) && /등록|올려|초안|써/.test(q);
        if (!mailW && !whyW && !calW && !notW) return null;
        var g = +m[1], row = gdRow(g); if (!row || row._level === undefined) return null;
        var ci = window.colIdx || {}, nm = window._qaRowNameOf ? window._qaRowNameOf(row, ci) : '';
        var who = window._qaWhoOf ? window._qaWhoOf(row, ci, { open: true, meta: window.projectMeta || {}, members3: (window.tabData && window.tabData.projectMembers3) || [] }) : '';
        var core = coreOf(row);
        // 날짜는 계산된 시작·마감(간트 화면과 같은 값) — 칸 이름은 start·plan(마감)이다(end 칸은 없다, 실측 캘린더 초안이 시작일로 잡혔다)
        var ymd0 = function (ts) { if (!ts) return ''; var x = new Date(ts); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); };
        var dE0 = ymd0(row._calcPlanTs) || (ci.plan >= 0 ? String(row[ci.plan] || '').slice(0, 10) : ''), dS0 = ymd0(row._calcStartTs) || (ci.start >= 0 ? String(row[ci.start] || '').slice(0, 10) : '');
        if (calW) return q + ' — 일정 제목: "' + nm + '" · 날짜: ' + (dE0 || dS0) + ' 종일 · 상세: ' + core.slice(0, 160) + ' (간트 #G' + g + ')';
        // ⚠️ 실측: '공지 등록 초안' 이 그룹웨어 **전사 게시판** 글 초안으로 갔다 — 공지 칩은 뺐고, 여기서도 게시판이 아님을 못 박는다
        if (notW) return q + ' — 그룹웨어 게시판(gw_board_write)이 아니라 이 앱 알람/공지 탭 공지 초안이다. 공지 제목: "' + nm + '" · 내용: ' + core.slice(0, 300) + ' · 마감: ' + (dE0 || '-') + ' · 담당: ' + (who || '-') + ' (간트 #G' + g + '). 앱 공지 초안(NOTICE_DRAFT)으로 보여 주고 확인을 받아라.';
        if (mailW) {
            // 받는 사람: 메일 분석이 적은 '[보낸이 → 받는이]' 의 받는이 먼저(실측 #G1058 담당 칸은 PM 본인이었다), 없으면 담당 칸 — 질문한 본인은 뺀다
            var cAll = ci.content >= 0 ? String(row[ci.content] || '') : '';
            var arrow = /→\s*([^\]\n]+)\]/.exec(cAll);
            var me = String(window.currentUserName || '').replace(/\s+/g, '');
            var pickNames = function (t) { return (String(t || '').match(/[가-힣]{2,4}/g) || []).map(function (x) { return x.replace(/(책임|선임|수석|매니저|님|외)$/, ''); })
                .filter(function (x, i, a) { return x.length >= 2 && a.indexOf(x) === i && x !== me && !/^(수신자|미지정|담당|외부|고객)$/.test(x); }); };
            var names = arrow ? pickNames(arrow[1]) : [];
            if (!names.length) names = pickNames(who);
            if (!names.length) return null;
            // 주소는 주소록에서 바로(사람이 한 명으로 정해질 때만) — 없으면 AI 가 주소를 지어내 수신자 검사에 걸렸다(실측 junkim@kor…)
            var addrs = names.map(function (n) { var e = window._addrFindByName ? window._addrFindByName(n) : null; return e && e.email ? n + ' <' + e.email + '>' : ''; }).filter(Boolean);
            return q.replace(/#G\d+\s*(업무\s*)?(의\s*)?(담당자?\s*)?(한테|에게|께)?/, names.join(', ') + ' 에게 #G' + g + ' "' + nm + '" 건 ')
                + (core ? ' (업무 내용: ' + core.slice(0, 140) + ')' : '') + (addrs.length ? ' 받는 사람 주소: ' + addrs.join(', ') : ' 받는 사람 주소는 사내 주소록에서 찾아 써라');
        }
        var st = ci.status >= 0 ? String(row[ci.status] || '') : '', stL = window._ganttStatusLabel ? window._ganttStatusLabel(st) : st;
        var dS = dS0, dE = dE0;
        var cont = ci.content >= 0 ? String(row[ci.content] || '').replace(/\s+/g, ' ').slice(0, 300) : '';
        return q + ' — [#G' + g + ' "' + nm + '" · 담당 ' + (who || '-') + ' · 기간 ' + dS + '~' + dE + ' · 상태 ' + (stL || '-') + (cont ? ' · 상세: ' + cont : ' · 상세내용 칸 비어 있음') + ']'
            + ' 이 사실과 같은 단계의 앞뒤 업무만 근거로 답하고, 기록에 이유가 없으면 "간트에 늦어진 이유가 적혀 있지 않다" 고 먼저 말한 뒤 짐작은 "추정" 으로 표시해라.';
    };
    window._qaRowDetailAnswer = function (q) {
        if (/^\s*#(추론|sap|프로젝트)/i.test(String(q || ''))) return null;   // 분류를 정해 넘긴 질문(앞 답 줄을 붙인 추론 등)은 상세로 가로채지 않는다
        var m = /#G(\d+)/.exec(q);
        if (!m || !/자세히|상세|내용|설명|정보|뭐야|어떤|알려/.test(q) || /대응|방안|대책|해결|어떻게|조치|메일|원문|알람|핀셋|완료로|바꿔|삭제|지워|왜|원인|이유|늦어|캘린더|일정|공지|등록|초안|넣어|써\s*줘/.test(q)) return null;
        var g = +m[1], row = gdRow(g); if (!row || row._level === undefined) return null;
        var ci = window.colIdx || {}, nm = window._qaRowNameOf ? window._qaRowNameOf(row, ci) : '';
        var who = window._qaWhoOf ? window._qaWhoOf(row, ci, { open: true, meta: window.projectMeta || {}, members3: (window.tabData && window.tabData.projectMembers3) || [] }) : '';
        var st = ci.status >= 0 ? String(row[ci.status] || '') : '', stL = window._ganttStatusLabel ? window._ganttStatusLabel(st) : st;
        var d = function (ts, v) { if (ts) { var x = new Date(ts); return (x.getMonth() + 1) + '/' + x.getDate(); } return String(v || '').slice(0, 10); };
        var L = ['📌 **#G' + g + ' ' + nm + '**', '',
                 '- ' + T('담당', 'Owner') + ': ' + (who || '-') + ' · ' + T('상태', 'Status') + ': ' + (stL || '-') + (row._알림 ? ' · 🔔 ' + T('핀셋 알람 켜짐', 'pinned') : ''),
                 '- ' + T('기간', 'Period') + ': ' + d(row._calcStartTs, ci.start >= 0 ? row[ci.start] : '') + ' ~ ' + d(row._calcPlanTs, ci.plan >= 0 ? row[ci.plan] : '')];
        var mr = row._mailRaw;
        if (mr) L.push('- ' + T('메일', 'Mail') + ': ' + String(mr.subject || '').slice(0, 100) + ' (' + String(mr.sender || '').replace(/<.*$/, '').trim().slice(0, 40) + ', ' + String(mr.date || '').slice(0, 16) + ')');
        var c = ci.content >= 0 ? String(row[ci.content] || '') : '';
        if (c) { L.push('', '**' + T('내용', 'Details') + '**'); c.split('\n').forEach(function (l) { l = l.trim(); if (l && !/^\[(출처|담당구분)\]/.test(l)) L.push('- ' + l.slice(0, 300)); }); }
        var nmWho = (/\(([가-힣]{2,4})/.exec(who) || [])[1];
        L.push('', '💡 ' + T('같이 보면 좋은 것', 'Related'));
        if (mr) L.push('- #G' + g + ' ' + T('메일 원문 요약해줘', 'mail summary'));
        if (nmWho) L.push('- ' + nmWho + ' ' + T('이번 주 담당 업무', 'tasks this week'));
        L.push('', T('_(간트 줄에서 바로 읽었습니다 — AI 호출 0회)_', '_(From the Gantt row — no AI call.)_'));
        L.push(window._qaActionBlock(g, q));
        return L.join('\n');
    };
    //    ② 표로 끝난 결정론 답(간트 표)에 요약·주요 업무 한눈에·이어서 물어보기를 붙인다(AI 0회)
    function enrichTable(m) {
        var t = String(m.text || '');
        if (m.rawHtml || m.viz || m._fuEnriched || !/\|\s*#G\s*\|/.test(t) || /💡/.test(t)) return false;
        var R = rowsOf({ m: m, text: t }), rows = R.rows, head = R.head || [];
        if (rows.length < 2 || !head.length) return false;
        var iWho = head.findIndex(function (h) { return /담당/.test(h); }), iSt = head.findIndex(function (h) { return /상태/.test(h); }), iEnd = head.findIndex(function (h) { return /마감/.test(h); });
        var byRole = {}, bySt = {}, mailN = 0, ends = [];
        rows.forEach(function (r) {
            var c = r.cells || [];
            if (iWho >= 0) { var role = String(c[iWho] || '').replace(/\(.*$/, '').trim() || '-'; byRole[role] = (byRole[role] || 0) + 1; }
            if (iSt >= 0) { var s1 = String(c[iSt] || '-'); bySt[s1] = (bySt[s1] || 0) + 1; }
            if (/📧/.test(r.text)) mailN++;
            if (iEnd >= 0 && c[iEnd]) ends.push(c[iEnd]);
        });
        var top = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 4).map(function (k) { return k + ' ' + o[k]; }).join(' · '); };
        var totalM = /—\s*(\d+)\s*건/.exec(t), more = /… 외 (\d+)건/.exec(t);
        var S = ['📝 **' + T('요약', 'Summary') + '**: ' + T('표에 ' + rows.length + '건', rows.length + ' rows') + (more ? T(' (전체 ' + (rows.length + +more[1]) + '건)', '') : '')
                 + (Object.keys(byRole).length ? ' · ' + T('담당 ', 'owners ') + top(byRole) : '')
                 + (Object.keys(bySt).length > 1 ? ' · ' + T('상태 ', 'status ') + top(bySt) : '')
                 + (mailN ? ' · ' + T('메일에서 온 업무 ' + mailN + '건', mailN + ' from mail') : '')];
        // 주요 업무 한눈에 — 열린 프로젝트 줄이면 메일 분석 핵심 한 줄
        var brief = [];
        rows.slice(0, 5).forEach(function (r) {
            var id = (/#G(\d+)/.exec(r.text) || [])[1], row = id ? gdRow(+id) : null, core = row ? coreOf(row) : '';
            if (id && core) brief.push('- #G' + id + ' ' + nameOf(r) + ' — ' + core.slice(0, 90));
        });
        if (brief.length) S.push('', '**' + T('주요 업무 한눈에', 'At a glance') + '**', brief.join('\n'));
        S.push('');
        var lines = t.split('\n'), at = lines.findIndex(function (l) { return /^\s*\|/.test(l); });
        if (at < 0) return false;
        lines.splice(at, 0, S.join('\n'));
        var firstId = (/#G\d+/.exec(rows[0].text) || [])[0], roleTop = Object.keys(byRole).sort(function (a, b) { return byRole[b] - byRole[a]; })[0];
        var fu = ['', '💡 ' + T('같이 보면 좋은 것', 'Related')];
        if (firstId) fu.push('- ' + firstId + ' ' + T('자세히', 'details'));
        if (firstId && /📧/.test(rows[0].text)) fu.push('- ' + firstId + ' ' + T('메일 원문 요약해줘', 'mail summary'));
        if (roleTop && roleTop !== '-' && Object.keys(byRole).length > 1) fu.push('- ' + T('위 표에서 ' + roleTop + ' 것만', 'only ' + roleTop));
        if (fu.length > 2) lines.push(fu.join('\n'));
        m.text = lines.join('\n'); m._fuEnriched = true;
        return true;
    }
    // ⚡ 답에 #G 업무가 1~3개 나오면(표·초안·그림 말풍선 제외) 첫 업무로 '바로 하기' 칩을 붙인다
    function addActions(m) {
        var t = String(m.text || '');
        if (!m || m.role !== 'ai' || m.rawHtml || m.viz || m.tgResult || m.pending || m.error || /⚡\s*바로\s*하기/.test(t) || /✍️|초안\*\*|되돌릴 수 없는 작업/.test(t) || /\|\s*#G\s*\|/.test(t)) return false;
        var ids = (t.match(/#G\d+/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; });
        if (!ids.length || ids.length > 3 || /^\s*[🔎🔍]\s*AI\s*추론/u.test(t)) return false;   // 회사 밖 추론 답엔 업무 조작 칩이 안 맞다
        // 🛑 [2026-12-14 실측] "GameStation INTRALOT 프로젝트 현황" 답의 #G3(그 프로젝트 파일 행)에 "#G3 상태 한 일로 바꿔줘" 칩이 붙었다 — 누르면 **열린 STELLAR** 의 #G3 이 바뀐다.
        //    칩은 열린 프로젝트의 그 번호 업무 이름이 답에 실제로 있을 때만(다른 프로젝트 행 번호면 안 붙인다)
        var r0 = (window.globalData || [])[+ids[0].slice(2)], ci0 = window.colIdx || {};
        var nm0 = r0 && window._qaRowNameOf ? String(window._qaRowNameOf(r0, ci0) || '').trim() : '';
        if (!nm0 || t.indexOf(nm0.slice(0, 12)) < 0) return false;
        // 템플릿 업무(같은 이름이 여러 프로젝트에 있음)도 있어 이름만으론 부족하다 — 질문·답에 열린 프로젝트가 아닌 프로젝트 이름만 나오면 붙이지 않는다
        try {
            var pcd0 = window._projectIndexCache && window._projectIndexCache.data, pix0 = Array.isArray(pcd0) ? pcd0 : ((pcd0 && pcd0.projects) || []);
            var openF = String(window.currentDriveFileName || ''), hayQ = (String(m.question || '') + ' ' + t).toLowerCase();
            var toks = function (e) { return (String(e.file_name || '').replace(/\.json$/i, '') + ' ' + String(e.model || '')).toLowerCase().split(/[^a-z0-9가-힣]+/).filter(function (w) { return (w.length >= 5 || (/^[a-z]+\d+$/.test(w) && w.length >= 4)) && !/^(lower|upper|model|monitor)$/.test(w); }); };
            var hitOther = pix0.some(function (e) { return e.file_name !== openF && toks(e).some(function (w) { return hayQ.indexOf(w) >= 0; }); });
            var openE = pix0.filter(function (e) { return e.file_name === openF; })[0];
            var hitOpen = openE ? toks(openE).some(function (w) { return hayQ.indexOf(w) >= 0; }) : false;
            if (hitOther && !hitOpen) return false;
        } catch (e0) { /* 판단 못 하면 그대로 */ }
        var blk = window._qaActionBlock(ids[0].slice(2), m.question || ''); if (!blk) return false;
        m.text = t + '\n' + blk; return true;
    }
    window._qaEnrichTables = function (from) {
        var H = window._ganttQaHistory || [], ch = false;
        for (var i0 = Math.max(0, from || 0); i0 < H.length; i0++) { try { if (localStorage.getItem('gantt_qa_actions_off') !== '1' && addActions(H[i0])) ch = true; } catch (e) { /* 칩은 덤 */ } }
        for (var i = Math.max(0, from || 0); i < H.length; i++) { var m = H[i]; if (m && m.role === 'ai' && m.route && m.route.local) { try { if (enrichTable(m)) ch = true; } catch (e) { /* 덧붙임이라 실패해도 원래 답 그대로 */ } } }
        if (ch && window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
    };
    // 🧊 [2026-12-11 사용자 요청 "제품 3D 열어서 AD BD 형상 보여줘"] — 부품 말은 주요자재 구분으로(데이터), 코드·이름은 지금 모델의 주요자재에서
    window.QA_3D_PARTS = window.QA_3D_PARTS || [
        { cat: 'AD BOARD',   re: /ad\s*(bd|board|보드)|adb\b|스케일러|scaler|메인\s*보드/i, words: ['ad bd', 'adb', 'ad board', 'scaler', 'main'] },
        { cat: 'CONVERTER',  re: /컨버터|converter|conv\s*(bd|board)?|인버터/i,              words: ['conv', 'converter', 'led driver'] },
        { cat: 'TOUCH CTRL', re: /터치\s*(컨트롤러|보드|ctrl)|touch\s*(ctrl|controller|bd)/i,   words: ['touch', 'tcon', 'ctrl'] },
        { cat: 'TSP/GLASS',  re: /tsp|터치\s*(패널|센서|스크린)|글라스|glass|커버\s*유리/i,      words: ['tsp', 'glass', 'touch'] },
        { cat: 'PANEL',      re: /패널|panel|lcm|lcd/i,                                     words: ['panel', 'lcm', 'lcd', 'module'] }
    ];
    window._qa3dAnswer = async function (q) {
        if (!/(3\s*d|입체|형상|모델링|step)/i.test(q) || !/(보여|열어|띄워|보기|찾아)/.test(q) || !window.bomPlacementShow3DPart) return null;
        var hit = window.QA_3D_PARTS.find(function (x) { return x.re.test(q); });
        if (!hit) return null;
        var mats = []; try { mats = (window._dgCollect && window._dgCollect().materials) || []; } catch (e) { mats = []; }
        var m = mats.find(function (x) { return String(x.cat || '').toUpperCase() === hit.cat; }) || {};
        var words = hit.words.slice(); var d0 = String(m.desc || '').split(/[\s>,\-]/)[0]; if (d0 && d0.length >= 3) words.unshift(d0);
        var r = await window.bomPlacementShow3DPart({ code: m.pn || '', words: words });
        var unit = window.mcActiveUnit || '';
        if (!r.ok) {
            if (r.why === 'no3d') return T('🧊 ' + (unit ? unit + ' 모델의 ' : '') + '부품배치에 3D(STEP) 자료가 없습니다. 기구뷰어 창에서 🧊3D 로 STEP 파일을 올리거나 🔄 자동 가져오기를 눌러 주세요.', 'No 3D file.');
            if (r.why === 'loading') return T('🧊 3D 자료(' + r.sheet + ')를 여는 데 오래 걸립니다 — 부품배치 창에서 다 열린 뒤 다시 물어 주세요.', 'Still loading.');
            return T('🧊 3D 자료(' + r.sheet + ')를 열었지만 ' + hit.cat + (m.pn ? '(' + m.pn + ' ' + (m.desc || '') + ')' : '') + ' 에 맞는 부품을 못 찾았습니다. 창의 🔍 부품 목록에서 이름으로 찾아 고르고, 왼쪽 BOM 목록을 누르면 코드가 붙어 다음부터 바로 찾습니다.', 'Part not found.');
        }
        return ['🧊 **' + T('3D 에서 ' + hit.cat + ' 형상을 보여 드립니다', 'Showing ' + hit.cat + ' in 3D') + '**', '',
            '- ' + T('자료', 'File') + ': ' + r.sheet + (unit ? ' (' + unit + ')' : ''),
            '- ' + T('부품', 'Part') + ': ' + r.name + (r.code ? ' · BOM ' + r.code : '') + (m.pn ? T(' · 주요자재 ', ' · main ') + m.pn + ' ' + (m.desc || '') : ''),
            '- ' + (r.byCode ? T('BOM 코드로 지정된 부품을 골랐습니다.', 'Matched by BOM code.') : T('⚠️ 코드가 지정되지 않아 이름으로 고른 부품입니다 — 맞지 않으면 🔍 부품 목록에서 다시 고르세요.', '⚠️ Matched by name.')),
            '', T('기구뷰어 창에서 그 부품만 진하게, 나머지는 반투명입니다. 같은 부품을 목록에서 다시 누르면 전체로 돌아갑니다.', 'Others are translucent.'),
            '', '💡 ' + T('이어서 물어보기', 'Follow-ups'), '- ' + (r.code || m.pn || hit.cat) + T(' 재고 얼마야', ' stock'), '- ' + T('3D 에서 컨버터 보여줘', 'show converter in 3D'),
            '', T('_(부품배치 3D 에서 바로 골랐습니다 — AI 호출 0회)_', '_(No AI call)_')].join('\n');
    };
    // 🩺 [2026-12-11 사용자 요청 "날짜 순서가 맞지 않거나 다른 프로젝트가 오매칭돼 자리를 잡고 있으면 이동·삭제 판단을 제안 / 각종 오류를 발견하면 제안"]
    //    '⚡ 바로 하기' 를 단 답의 그 업무를 점검해 걸린 것만 칩으로 — 날짜 거꾸로 · 다른 프로젝트 판정(js/100 과 같은 규칙) · 마감 지난 할 일. 누르면 초안(확인해야 실행)
    window._qaCheckChips = async function (from) {
        var H = window._ganttQaHistory || [], ch = false;
        for (var i = Math.max(0, from || 0); i < H.length; i++) {
            var m = H[i], t = String((m && m.text) || '');
            if (!m || m.role !== 'ai' || /🩺/.test(t) || !(/⚡\s*바로\s*하기/.test(t) || /^📌 \*\*#G\d+/.test(t))) continue;   // 맞는 제안이 없어 ⚡ 가 없어도 업무 상세면 점검은 한다
            var gm = /⚡[\s\S]*?#G(\d+)/.exec(t) || /^📌 \*\*#G(\d+)/.exec(t); if (!gm) continue;
            var gi = +gm[1], row = gdRow(gi); if (!row) continue;
            var L = [], s0 = row._calcStartTs || 0, e0 = row._calcPlanTs || 0, ci = window.colIdx || {};
            if (s0 && e0 && s0 > e0) L.push('- 📆 시작이 마감보다 늦어요 — 간트에서 볼까요? ⟹ #G' + gi + ' 간트에서 열어줘');
            var st = ci.status >= 0 ? String(row[ci.status] || '') : '';

            var vd = null; try { vd = window._gfcVerdictForRow ? await window._gfcVerdictForRow(gi) : null; } catch (e) { vd = null; }
            if (vd) {
                L.push('- 🚚 ' + String(vd.target).replace(/\.json$/i, '').slice(0, 30) + ' 업무로 보여요 — 옮길까요? ⟹ #G' + gi + ' 를 다른 프로젝트로 옮겨줘');
                L.push('- 🗑 이 프로젝트에 필요 없으면 삭제할까요? ⟹ #G' + gi + ' 간트에서 삭제해줘');
            }
            if (!L.length) continue;
            // 오류가 보이면 그 칩만 — 일반 제안(⚡)은 걷어 낸다(화면이 칩으로 꽉 차지 않게)
            m.text = t.replace(/\n*⚡\s*바로\s*하기[\s\S]*$/, '') + '\n\n🩺 점검해 보니\n' + L.slice(0, window.QA_ACTION_MAX || 3).join('\n'); ch = true;
        }
        if (ch && window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
    };
    // 📆 "#G… 간트에서 열어줘" — 간트 탭의 그 줄로(연 자리 칩은 js/83) — AI 0회
    window._qaRowJump = function (q) {
        var m = /#G(\d+)/.exec(q);
        if (!m || !/간트에서\s*(열어|보여|찾아|이동)|간트로\s*(가|이동)/.test(q) || !window._aiJumpToRow) return null;
        var g = +m[1]; if (!gdRow(g)) return null;
        try { window._aiJumpToRow(g); } catch (e) { return null; }
        return T('📍 간트차트 #G' + g + ' 줄로 옮겼습니다 — 날짜·상태를 고친 뒤 아래 `↩ 돌아가기` 칩으로 문답 자리로 돌아올 수 있습니다.', 'Jumped to #G' + g + ' in the Gantt.');
    };
    // 🧠 앞 답 줄을 뜻으로 거르기 — AI 1회, 줄에 있는 것만(번호 그대로), 없으면 없다고
    window._qaAiFilterRows = async function (f) {
        var key = window.getActiveAiKey ? window.getActiveAiKey() : null;
        if (!key || !window.callAiBackend) return T('AI 키가 없어 뜻으로 거를 수 없습니다 — 줄에 든 말로 다시 물어 주세요.', 'No AI key.');
        var prompt = '아래는 앞 답의 줄 목록이다. 이 중 "' + f.terms.join(' ') + '" 에 해당하는 줄만 뜻으로 골라라.\n'
            + '- 줄을 그대로 옮겨 적고(#G 번호·이름 유지), 고르지 않은 줄은 쓰지 마라. 줄에 없는 내용을 지어내지 마라.\n'
            + '- 맨 앞 한 줄: "🔗 앞 답 ' + f.rows.length + '줄 중 \'' + f.terms.join(' ') + '\' 에 해당하는 N줄" (N 은 고른 줄 수). 해당하는 줄이 없으면 그렇게만 말하라.\n'
            + '- 각 줄 끝에 왜 해당하는지 괄호로 짧게.\n\n[줄 목록]\n' + f.rows.map(function (r, i) { return (i + 1) + '. ' + r; }).join('\n');
        try {
            var res = await window.callAiBackend(key, prompt, { feature: 'qa-followup-filter' });
            var t = window._extractGanttQaAiText ? window._extractGanttQaAiText(res) : '';
            if (!t) t = (res && res.data && res.data.result && res.data.result.candidates && res.data.result.candidates[0] && res.data.result.candidates[0].content && res.data.result.candidates[0].content.parts && res.data.result.candidates[0].content.parts[0].text) || '';
            return t ? String(t).trim() + '\n\n' + T('_(앞 답 줄에서 뜻으로 골랐습니다 — AI 1회)_', '_(Filtered by meaning — 1 AI call)_') : T('AI 가 답하지 않았습니다.', 'No AI answer.');
        } catch (e) { return T('뜻으로 거르지 못했습니다: ', 'Filter failed: ') + ((e && e.message) || e); }
    };
    // 📄 [2026-12-15 실측] 다른 프로젝트 업무 줄 '자세히' — 그 프로젝트 파일에서 그 줄을 찾아 상세내용·날짜·담당·메일을 그대로(AI 0회)
    // 🪐 [2026-12-15 실측] "최근 일주일 안에 댓글 달린 내 이슈" — 이 JIRA(5.2)는 댓글로 검색이 안 돼 AI 가 없는 문법을 만들고 댓글 내용까지 지어냈다.
    //    그동안 바뀐 내 이슈를 찾아 이슈마다 댓글 날짜를 직접 본다(AI 0회, 읽기만)
    window._qaJiraPick = async function (q) {
        if (window._jiraEnsureLogin) { var g = await window._jiraEnsureLogin(function () {}); if (g && g.ok === false) return null; }
        var r = await window._qaRunTool('jira_project_issues', { q: q, maxResults: 50 }), all = (r && r.ok && r.data && r.data.issues) || (r && r.rows) || [];
        // [2026-12-15 실측] "장영익 열린 JIRA 이슈" — 프로젝트를 안 말했는데 열린 프로젝트만 봐서 0건. 사람만 말하면 JIRA 전체에서 그 사람 것을
        var men0 = null; try { men0 = window._qaProjMentioned ? await window._qaProjMentioned(q) : null; } catch (e) { men0 = null; }
        var pn0 = !men0 && (q.match(/[가-힣]{2,4}/g) || []).map(function (w) { return w.replace(/(님|이|가|의|은|는)$/, ''); }).concat(q.match(/[가-힣]{3}/g) || []).filter(function (w) { return w.length >= 2 && !/이슈|지라|담당|보고|열린|닫힌|관련/.test(w) && window._addrFindByName && window._addrFindByName(w); })[0];
        if (!pn0 && !men0) pn0 = (/^([가-힣]{2,4}?)\s*(님|책임|선임|매니저)?\s*(이|가)?\s*(담당|보고)/.exec(q) || [])[1];      // 주소록에 없는 이름도 JIRA 엔 있을 수 있다
        if (/^(내|나|우리|제가)$/.test(pn0 || '')) pn0 = '';
        if (pn0) {
            try {
                var da = await (await fetch('http://127.0.0.1:5000/jira/search?maxResults=50&jql=' + encodeURIComponent((/보고|제기|올린/.test(q) ? 'reporter' : 'assignee') + ' = "' + pn0 + '"' + (/닫힌|해결된|전체|전부/.test(q) || !/열린|미해결|남은|안\s*닫힌|(제일|가장)\s*(오래|먼저)/.test(q) ? ' ORDER BY updated DESC' : ' AND resolution = Unresolved ORDER BY created ASC')))).json();
                if (da && da.issues && da.issues.length) { all = da.issues; r = { ok: true, data: { project: pn0 + ' 님 전체 (모든 프로젝트)' } }; }
                else if (da && (Array.isArray(da.issues) || da.ok === false)) return '🪐 JIRA 전체에서 ' + (/보고|제기|올린/.test(q) ? '보고자' : '담당자') + '가 **' + pn0 + '** 인 ' + (/닫힌|해결된|전체|전부/.test(q) ? '' : /열린|미해결|남은/.test(q) ? '열린 ' : '') + '이슈를 찾지 못했습니다' + (da.ok === false ? '(JIRA 에 그 이름의 사용자가 없는 것 같습니다: ' + String(da.message || '').slice(0, 120) + ')' : '') + '.\n\n_(열린 프로젝트만이 아니라 JIRA 전체를 봤습니다 — AI 호출 0회)_';
            } catch (e) { /* 이름으로 못 찾으면 열린 프로젝트 것만 */ }
        }
        if (!r || !r.ok || !all.length) return null;                       // 연결된 JIRA 가 없으면 원래 길로
        var done = function (x) { return !!x.resolution || /닫힘|해결|완료|closed|resolved/i.test(String(x.status || '')); }, cond = [], L = all.slice();
        if (/안\s*닫힌|열린|미해결|남은/.test(q)) { L = L.filter(function (x) { return !done(x); }); cond.push('열린 것'); }
        else if (/닫힌|닫은|해결된/.test(q)) { L = L.filter(done); cond.push('닫힌 것'); }
        var now = new Date(), ms = function (v) { return +new Date(String(v || '').replace(/\+(\d\d)(\d\d)$/, '+$1:$2')); }, mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
        var pr = /이번\s*달/.test(q) ? [+new Date(now.getFullYear(), now.getMonth(), 1), 9e15, '이번 달'] : /지난\s*달/.test(q) ? [+new Date(now.getFullYear(), now.getMonth() - 1, 1), +new Date(now.getFullYear(), now.getMonth(), 1), '지난달'] : /이번\s*주/.test(q) ? [+mon, 9e15, '이번 주'] : /지난\s*주/.test(q) ? [+mon - 6048e5, +mon, '지난주'] : null;
        if (pr) { var f = /닫힌|해결된|바뀐|수정/.test(q) ? 'updated' : 'created'; L = L.filter(function (x) { var t = ms(x[f]); return t >= pr[0] && t < pr[1]; }); cond.push(pr[2] + (f === 'created' ? ' 만든 것' : ' 바뀐 것')); }
        var ppl = {}; all.forEach(function (x) { [x.assignee, x.reporter].forEach(function (n) { if (n && q.indexOf(n) >= 0) ppl[n] = 1; }); });
        Object.keys(ppl).forEach(function (n) { var rep = /보고|제기|올린/.test(q); L = L.filter(function (x) { return (rep ? x.reporter : x.assignee) === n; }); cond.push((rep ? '보고 ' : '담당 ') + n); });
        // 남은 낱말(프로젝트 이름·물음말·사람 빼고) — 제목에 있는 것, 없으면 설명·댓글까지 JIRA 로 찾는다
        var pj = String((r.data && (r.data.project || '')) + ' ' + all.map(function (x) { return String(x.key).split('-')[0]; }).join(' ')).toLowerCase().replace(/[^a-z0-9가-힣]+/g, ' ');
        var kw = (q.match(/[A-Za-z][A-Za-z0-9.]+|[가-힣]{2,}/g) || []).map(function (w) { return w.replace(/(에서|이랑|은|는|이|가|을|를|의|도)$/, ''); }).filter(function (w) {
            return w.length >= 2 && !ppl[w] && pj.indexOf(w.toLowerCase()) < 0 && !/^(jira|지라|이슈|닫힌|닫은|열린|미해결|해결된|남은|관련|이번|지난|지난주|지난달|새로|생긴|있어|있나|있는|뭐야|뭐|목록|알려|알려줘|보여|보여줘|담당|보고|보고한|제기|올린|몇|건|개|프로젝트|것|거|전부|모두|만든|바뀐|제일|가장|오래|최근|먼저|늦|담당자별|사람별|보고자별|상태별|우선순위별)/i.test(w); });
        var deep = '';
        if (kw.length) {
            var t1 = L.filter(function (x) { var s = String(x.summary || '').toLowerCase(); return kw.some(function (k) { return s.indexOf(k.toLowerCase()) >= 0; }); });
            var keys = all.map(function (x) { return String(x.key).split('-')[0]; }).filter(function (k, i, a) { return a.indexOf(k) === i; }), hit = {};
            try { var d = await (await fetch('http://127.0.0.1:5000/jira/search?maxResults=50&jql=' + encodeURIComponent('project in (' + keys.join(',') + ') AND (' + kw.slice(0, 3).map(function (k) { return 'text ~ "' + k.replace(/["\\]/g, '') + '"'; }).join(' OR ') + ')'))).json(); (d.issues || []).forEach(function (x) { hit[x.key] = 1; }); } catch (e) { /* 제목만 */ }
            var t2 = L.filter(function (x) { return hit[x.key] && t1.indexOf(x) < 0; });
            L = t1.concat(t2); if (t2.length) deep = t2.map(function (x) { return x.key; }).join('·') + ' 는 제목이 아니라 설명·댓글에 그 말이 있습니다.';
            cond.push('"' + kw.join('·') + '"');
        }
        var ord = /(제일|가장)\s*(오래|먼저)/.test(q) ? 1 : /(제일|가장)\s*(최근|늦)/.test(q) ? -1 : 0;
        if (ord) {
            if (!/닫힌|해결된|전체|전부/.test(q)) { L = L.filter(function (x) { return !done(x); }); if (cond.indexOf('열린 것') < 0) cond.push('열린 것'); }
            L.sort(function (x, y) { return ord * (ms(x.created) - ms(y.created)); }); cond.push(ord > 0 ? '만든 날 오래된 순' : '만든 날 최근 순');
        }
        if (!cond.length) return null;
        var cut = function (s, n) { s = String(s || '').replace(/[|\s]+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
        var head = '🪐 ' + ((r.data && r.data.project) || '') + ' JIRA — ' + cond.join(' · ') + ': **' + L.length + '건** (' + (Object.keys(ppl).length ? '그 사람 이슈 ' : '전체 ') + all.length + (all.length >= 50 ? '건 이상' : '건') + ' 중)' + (all.length >= 50 ? ' — JIRA 에서 50건까지만 받아 봤습니다' : '');
        if (!L.length) return head + '\n\n_(JIRA 목록을 코드로 골랐습니다 — AI 호출 0회)_';
        // "담당자별로·상태별로" 면 그 순서로 모으고 건수 줄을 앞에
        var gk = /담당자?\s*별|사람\s*별/.test(q) ? 'assignee' : /보고자?\s*별/.test(q) ? 'reporter' : /상태\s*별/.test(q) ? 'status' : /우선순위\s*별/.test(q) ? 'priority' : '';
        if (gk) { var cn = {}; L.forEach(function (x) { var k = x[gk] || '없음'; cn[k] = (cn[k] || 0) + 1; }); L.sort(function (x, y) { var a = x[gk] || '없음', b = y[gk] || '없음'; return cn[b] - cn[a] || (a < b ? -1 : a > b ? 1 : 0); }); head += '\n' + Object.keys(cn).sort(function (a, b) { return cn[b] - cn[a]; }).map(function (k) { return '**' + k + '** ' + cn[k] + '건'; }).join(' · '); }
        return head + '\n\n| 이슈 | 제목 | 상태 | 담당 | 보고 | 만든 날 | 마지막 수정 |\n|---|---|---|---|---|---|---|\n' + L.slice(0, 30).map(function (x) { return '| ' + x.key + ' | ' + cut(x.summary, 60) + ' | ' + (x.status || '') + ' | ' + (x.assignee || '-') + ' | ' + (x.reporter || '-') + ' | ' + (String(x.created || '').slice(0, 10) || '-') + ' | ' + String(x.updated || '').slice(0, 10) + ' |'; }).join('\n') + (L.length > 30 ? '\n\n외 ' + (L.length - 30) + '건' : '') + (deep ? '\n\n' + deep : '') + '\n\n_(JIRA 목록을 코드로 골랐습니다 — AI 호출 0회)_';
    };
    window._qaWhereUsed = async function (q) {
        var codes = (q.match(/\b\d{6}\b/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }), out = [];
        for (var i = 0; i < codes.length; i++) {
            var d; try { d = await (await fetch('http://127.0.0.1:5000/sap-where-used?material=' + codes[i])).json(); } catch (e) { d = { ok: false, error: e && e.message || String(e) }; }
            if (!d.ok) { out.push('🏭 **' + codes[i] + '** — ⚠️ 사용처 조회 실패: ' + (d.error || d.message || '')); continue; }
            var ls = String(d.text || '').split('\n'), hi = ls.findIndex(function (l) { return /(^|\t)OBJIC(\t|$)/.test(l); });
            if (hi < 0) { if (/없|0건|not found/i.test(d.text || '')) { out.push('🏭 **' + codes[i] + '** — ' + (/^50\d{4}$/.test(codes[i]) ? '50으로 시작하는 완제품 코드라 이 코드를 부품으로 쓰는 제품이 SAP 에 없습니다(정상). 이 제품에 들어가는 부품은 BOM 으로 물어 주세요.' : '이 자재를 쓰는 제품이 SAP 에 없습니다.')); continue; } return null; }
            var H = ls[hi].split('\t'), at = function (c, k) { var n = H.indexOf(k); return n < 0 ? '' : String(c[n] || '').trim(); };
            var rows = ls.slice(hi + 1).map(function (l) { return l.split('\t'); }).filter(function (c) { return at(c, 'DOBJT') || at(c, 'OBJIC'); });
            out.push('🏭 **' + codes[i] + '** 을 쓰는 제품·반제품: **' + rows.length + '건**' + (rows.length ? '\n\n| 단계 | 코드 | 내역 | 쓰는 수량 | 상태 |\n|---|---|---|---|---|\n' + rows.slice(0, 40).map(function (c) { return '| ' + at(c, 'DSTUF') + ' | ' + (at(c, 'DOBJT') || at(c, 'OBJIC')) + ' | ' + at(c, 'OJTXB').replace(/\|/g, '/') + ' | ' + at(c, 'MENGE') + ' ' + at(c, 'EMEIH') + ' | ' + at(c, 'MMSTA') + ' |'; }).join('\n') + (rows.length > 40 ? '\n\n외 ' + (rows.length - 40) + '건' : '') : ''));
        }
        return out.join('\n\n') + '\n\n_(SAP CS15 그대로 — 단계 1 은 바로 위 제품입니다. AI 호출 0회)_';
    };
    window._qaTeamBlocked = async function (q) {
        if (!window.dailyLoadDay) return null;
        var n = new Date(), day = 86400000, t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()), mon = +t0 - ((n.getDay() + 6) % 7) * day;
        var rg = /오늘/.test(q) ? [+t0, +t0, '오늘'] : /어제/.test(q) ? [+t0 - day, +t0 - day, '어제'] : /지난\s*주/.test(q) ? [mon - 7 * day, mon - day, '지난주'] : /이번\s*달/.test(q) ? [+new Date(n.getFullYear(), n.getMonth(), 1), +t0, '이번 달'] : [mon, +t0, '이번 주'];
        var ymd = function (t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }, by = {}, wrote = {}, bad = 0;
        for (var t = rg[0]; t <= rg[1]; t += day) {
            var docs; try { docs = await window.dailyLoadDay(ymd(t)); } catch (e) { bad++; continue; }
            (docs || []).forEach(function (x) { var nm = x.name || x.key; wrote[nm] = 1; (x.items || []).forEach(function (it) { var s = String(it.issue || '').replace(/\s+/g, ' ').trim(); if (s && !/^(없음|없습니다|-|x)$/i.test(s)) (by[nm] = by[nm] || []).push('- ' + ymd(t).slice(5).replace('-', '/') + ' **' + String(it.name || '(제목 없음)') + '**' + (it.project ? ' [' + it.project + ']' : '') + ' — ' + s.slice(0, 160)); }); });
        }
        var P = Object.keys(by), W = Object.keys(wrote), range = ymd(rg[0]) + (rg[0] === rg[1] ? '' : ' ~ ' + ymd(rg[1]));
        var head = '🚧 **' + rg[2] + '(' + range + ') 막힌 일을 적은 팀원: ' + P.length + '명** — 일일보고를 쓴 ' + W.length + '명(' + W.join(', ') + ') 중';
        return head + (P.length ? '\n\n' + P.map(function (k) { return '**' + k + '** — ' + by[k].length + '건\n' + by[k].slice(0, 8).join('\n'); }).join('\n\n') : '\n\n일일보고의 막힌 일 칸을 채운 사람이 없습니다. 보고를 안 쓴 사람은 알 수 없습니다.') + (bad ? '\n\n⚠️ ' + bad + '일치는 읽지 못했습니다.' : '') + '\n\n_(팀 일일보고 그대로 — AI 호출 0회. 이슈 카드의 막힌 것은 "막힌 이슈 카드", 간트는 "임희철 막힌 업무" 처럼 물어 주세요.)_';
    };
    function rowNm(r, c) { return [r._origT4, r._origT3, r._origT2, r._origT1, r._origDev, r[(c || {}).wbs]].map(function (v) { return String(v || '').replace(/＊AI📧?/g, '').replace(/\*+$/, '').trim(); }).filter(Boolean)[0] || ''; }
    var STG = [['기획Start', '제품 기획'], ['ProtoDR', 'Proto(Proto DR 이후)'], ['ESStart', 'ES'], ['PPStart', 'PP'], ['PRA', '양산(PRA 이후)']];
    function stageOf(td, today) {      // 실적이 있으면 실적, 없으면 계획 날짜로 — 어느 쪽인지 같이 돌려준다
        var M = ((td || {}).summary || {}).milestones || {}, r = null, nx = null, ac = null;
        STG.forEach(function (s, i) { var o = M[s[0]] || {}, a = String(o.actualDate || '').slice(0, 10), p = String(o.date || '').slice(0, 10), use = a || p; if (a && a <= today) ac = { i: i, d: a }; if (!use) return; if (use <= today) r = { i: i, d: use, real: !!a }; else if (!nx) nx = { i: i, d: use }; });
        return { cur: r, act: ac, nx: nx && (!r || nx.i > r.i) ? nx : null };
    }
    window._qaStageNow = async function (q) {
        var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null, want = /양산|\bMP\b/i.test(q) ? 4 : /\bPP\b/i.test(q) ? 3 : /\bES\b/i.test(q) ? 2 : /proto|프로토/i.test(q) ? 1 : /기획/.test(q) ? 0 : -1, one = (men && men.entries && men.entries.length) || !/프로젝트들|프로젝트\s*(뭐|몇|목록|별)|단계\s*별|모든|전체|우리\s*팀/.test(q) && want < 0;
        var g = await window._qaSourcesFor(one ? q : '모든 프로젝트 업무'), n = new Date(), today = n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2);
        var R = (g && g.srcs || []).map(function (s) { return { f: s.file, s: stageOf(s.td || (s.open ? window.tabData : null), today) }; }); if (!R.length) return null;
        var GS = {}; if (one && window._qaGanttStage) { try { GS = await window._qaGanttStage(); } catch (e) { GS = {}; } }      // 개요 마일스톤이 빈 프로젝트가 많아 간트 단계를 같이 적는다
        if (one) return R.slice(0, 12).map(function (x) {
            var c = x.s.cur, a = x.s.act, nx = x.s.nx, gs = GS[String(x.f || '').replace(/\.json$/i, '').trim()];
            if (gs) return '🏁 **' + x.f + '** — 간트 일정으로는 **' + gs + '**\n- 개요 마일스톤: ' + (c ? STG[c.i][1] + (c.real ? ' (' + c.d + ' 실적)' : ' (계획 ' + c.d + ', 실적 안 적힘)') : '시작한 단계 없음') + (nx ? ' · 다음 ' + STG[nx.i][1] + ' ' + nx.d : ' · 다음 단계 날짜 안 적힘');
            return '🏁 **' + x.f + '** — ' + (!c ? '아직 시작한 단계가 없습니다(날짜가 안 적혔거나 모두 앞날).' : '지금 **' + STG[c.i][1] + '** 단계' + (c.real ? '입니다 (' + c.d + ' 실적).' : '로 보입니다 — 계획일(' + c.d + ')이 지났지만 실적 날짜는 안 적혀 있어 확정은 아닙니다.' + (a ? ' 실적으로 확인되는 마지막 단계는 ' + STG[a.i][1] + '(' + a.d + ')입니다.' : ''))) + (nx ? '\n- 다음: ' + STG[nx.i][1] + ' · ' + nx.d : '\n- 다음 단계 날짜는 안 적혀 있습니다.');
        }).join('\n\n') + (R.length > 12 ? '\n\n외 ' + (R.length - 12) + '개' : '') + '\n\n_(간트의 단계 일정과 프로젝트 개요 ▸ 마일스톤 날짜로 본 것입니다. 전체 표는 "' + R[0].f + ' 마일스톤" — AI 호출 0회)_';
        var row = function (x) { return '| ' + x.f.replace(/\|/g, '/') + ' | ' + x.s.cur.d + ' | ' + (x.s.nx ? STG[x.s.nx.i][1] + ' ' + x.s.nx.d : '-') + ' |'; }, H = '\n\n| 프로젝트 | 들어간 날 | 다음 |\n|---|---|---|\n', ft = '\n\n_(진행 중 프로젝트 ' + R.length + '개의 마일스톤 날짜 — AI 호출 0회)_', on = R.filter(function (x) { return x.s.cur; });
        if (want >= 0) {
            var W = on.filter(function (x) { return x.s.cur.i === want; }), A = W.filter(function (x) { return x.s.cur.real; }), B = W.filter(function (x) { return !x.s.cur.real; }), nxt = R.filter(function (x) { return x.s.nx && x.s.nx.i === want; }).sort(function (a, b) { return a.s.nx.d < b.s.nx.d ? -1 : 1; });
            return '🏁 지금 **' + STG[want][1] + '** 단계인 프로젝트 — 실적으로 확인된 것 **' + A.length + '개**, 계획일만 지난 것 ' + B.length + '개' + (A.length ? '\n\n**실적 날짜가 적힌 것**' + H + A.map(row).join('\n') : '') + (B.length ? '\n\n**계획일은 지났지만 실적이 안 적힌 것** (정말 들어갔는지는 확인이 필요합니다)' + H + B.map(row).join('\n') : '') + (nxt.length ? '\n\n다음 차례로 들어갈 프로젝트: ' + nxt.slice(0, 6).map(function (x) { return x.f + ' (' + x.s.nx.d + ')'; }).join(', ') : '') + ft;
        }
        return '🏁 단계별 진행 중 프로젝트\n\n| 단계 | 실적 확인 | 계획일만 지남 | 프로젝트 |\n|---|---|---|---|\n' + STG.map(function (s, i) { var W = on.filter(function (x) { return x.s.cur.i === i; }), a = W.filter(function (x) { return x.s.cur.real; }).length; return '| ' + s[1] + ' | ' + a + ' | ' + (W.length - a) + ' | ' + W.slice(0, 8).map(function (x) { return x.f; }).join(', ').replace(/\|/g, '/') + (W.length > 8 ? ' 외 ' + (W.length - 8) : '') + ' |'; }).join('\n') + (on.length < R.length ? '\n\n날짜가 안 적힌 프로젝트 ' + (R.length - on.length) + '개' : '') + ft;
    };
    window._qaDoneProj = async function (q) {
        var idx = []; try { idx = (await window._msLoadProjectIndex()) || []; } catch (e) { idx = []; } if (!idx.length) return null;
        var sf = {}, D = idx.filter(function (e) { var k = e.team + '/' + e.file_name; if (sf[k]) return false; sf[k] = 1; return e.completed === true || String(e.completed) === 'true'; });
        return '✅ 완료로 표시된 프로젝트: **' + D.length + '개**' + (D.length ? '\n\n| 프로젝트 | PM | 팀 | 마지막 저장 |\n|---|---|---|---|\n' + D.map(function (e) { return '| ' + [String(e.file_name || '').replace(/\.json$/i, ''), e.assignee || '-', e.team || '-', String(e.updated_at || '').slice(0, 10)].map(function (v) { return String(v).replace(/\|/g, '/'); }).join(' | ') + ' |'; }).join('\n') + '\n\n앱에는 완료한 날짜가 따로 안 남아서 "올해" 처럼 기간으로는 나눌 수 없습니다(마지막 저장일만 있습니다).' : '\n끝난 프로젝트가 있어도 프로젝트 개요에서 완료로 바꾸지 않으면 여기 안 나옵니다.') + '\n\n_(프로젝트 목록의 완료 표시 그대로 — AI 호출 0회)_';
    };
    window._qaMailByProj = async function (q) {
        var n = new Date(), d0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()), day = 86400000, a, b = +d0 + day - 1, lab, mo = +d0 - ((n.getDay() + 6) % 7) * day, m = /최근\s*(\d+)\s*일/.exec(q);
        if (m) { a = +d0 - (+m[1] - 1) * day; lab = '최근 ' + m[1] + '일'; } else if (/오늘/.test(q)) { a = +d0; lab = '오늘'; } else if (/어제/.test(q)) { a = +d0 - day; b = +d0 - 1; lab = '어제'; } else if (/지난\s*주/.test(q)) { a = mo - 7 * day; b = mo - 1; lab = '지난주'; } else if (/이번\s*주/.test(q)) { a = mo; lab = '이번 주'; } else if (/이번\s*달/.test(q)) { a = +new Date(n.getFullYear(), n.getMonth(), 1); lab = '이번 달'; } else { a = +d0 - 6 * day; lab = '최근 7일'; }
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), tot = 0, f = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
        var R = (g && g.srcs || []).map(function (s) { var c = s.ci || {}, L = []; s.gd.forEach(function (r) { if (!Array.isArray(r)) return; var t = r._mailRaw && r._mailRaw.date, o = /\[출처\][^\n]*_(20\d\d-\d\d-\d\d)/.exec(String(r[c.content] || '')), v = t ? +new Date(t) : o ? +new Date(o[1] + 'T12:00:00') : 0; if (v >= a && v <= b) L.push([v, rowNm(r, c)]); }); L.sort(function (x, y) { return y[0] - x[0]; }); tot += L.length; return { f: s.file, L: L }; }).filter(function (x) { return x.L.length; }).sort(function (x, y) { return y.L.length - x.L.length; });
        if (!R.length) return '📧 ' + lab + '(' + f(a) + '~' + f(b) + ') 간트에 들어온 메일 업무가 없습니다. _(진행 중 프로젝트 ' + g.srcs.length + '개 — AI 호출 0회)_';
        return '📧 ' + lab + '(' + f(a) + '~' + f(b) + ') 간트에 들어온 메일 업무 **' + tot + '건** — 프로젝트 ' + R.length + '개\n\n| 프로젝트 | 건수 | 최근 업무 |\n|---|---|---|\n' + R.slice(0, 20).map(function (x) { return '| ' + x.f.replace(/\|/g, '/') + ' | ' + x.L.length + ' | ' + x.L.slice(0, 3).map(function (y) { return f(y[0]) + ' ' + y[1].slice(0, 32); }).join(', ').replace(/\|/g, '/') + ' |'; }).join('\n') + (R.length > 20 ? '\n\n외 ' + (R.length - 20) + '개 프로젝트' : '') + '\n\n_(메일 보낸 날 기준, 진행 중 프로젝트 ' + g.srcs.length + '개. 한 메일이 여러 프로젝트에 배분되면 각각 셉니다 — AI 호출 0회)_';
    };
    window._qaRowNext = async function (q) {
        var g = +(/#G(\d+)/.exec(q) || [])[1], row = gdRow(g), gd = window.globalData || [], ci = window.colIdx || {}; if (!row) return null;
        var c = String(row[ci.content] || ''), todo = (/\[To ?do\]\s*([^\n]+)/i.exec(c) || [])[1] || '', lv = +row._level, N = [], lb = function (v) { return window._ganttStatusLabel ? window._ganttStatusLabel(v) : v; };
        for (var i = g + 1; i < gd.length && N.length < 3; i++) { if (+gd[i]._level < lv) break; if (+gd[i]._level === lv && String(gd[i][ci.status]) !== '완료') N.push('#G' + i + ' ' + rowNm(gd[i], ci) + ' (' + String(gd[i][ci.start] || '-') + ' ~ ' + String(gd[i][ci.plan] || '-') + ')'); }
        var late = window._ganttIsOverdue && window._ganttIsOverdue(row, ci, Date.now());
        return '➡️ **#G' + g + ' ' + rowNm(row, ci) + '** — ' + lb(String(row[ci.status] || '')) + ' · ' + String(row[ci.start] || '-') + ' ~ ' + String(row[ci.plan] || '-') + '\n' + (todo ? '- 메일에 적힌 할 일: ' + todo.trim() : '- 상세내용에 할 일이 안 적혀 있습니다.') + (late ? '\n- 마감이 지났습니다 — 이미 끝났다면 "#G' + g + ' 상태 한 일로 바꿔줘", 아니면 날짜를 다시 잡으세요.' : '') + (N.length ? '\n\n**같은 묶음에서 이어지는 안 끝난 업무**\n- ' + N.join('\n- ') : '\n\n같은 묶음에서 이어지는 안 끝난 업무는 없습니다.') + '\n\n_(간트 순서 그대로 — AI 호출 0회)_';
    };
    function leafs(s, fn) { (s.gd || []).forEach(function (r, i) { if (!Array.isArray(r)) return; var nx = s.gd[i + 1]; if (nx && +nx._level > +r._level) return; fn(r, i); }); }
    function cellX(v) { return String(v == null ? '' : v).replace(/\|/g, '/').replace(/\s+/g, ' ').trim(); }
    // ⚠️ 리스크 — 최근 메일의 [문제점] 과 열린 JIRA 를 주제로 묶어 많이·최근에 나온 순(주제 낱말은 데이터)
    window.QA_RISK_THEMES = window.QA_RISK_THEMES || [
        { n: '비포장 진동 시험 — 화면 황변·탄화·LGP 마모', re: /진동|황변|탄화|LGP|yellowish/i }, { n: '플리커(화면 깜박임)', re: /flicker|플리커|깜[박빡]/i }, { n: '휘도 저하·얼룩', re: /휘도|밝기|mura|얼룩|멍|빛\s*샘/i },
        { n: '인증·성적서', re: /\b(UL|CB|CE|FCC)\b|인증|성적서/ }, { n: '수량·발주·자재 일정', re: /수량|발주|납기|입고|재고|수급|조달|지연/ }, { n: '터치(TSP)·테이프', re: /TSP|터치|테이프|tape/i }, { n: 'ESD·노이즈', re: /ESD|노이즈|EMI/i },
        { n: '포장·라벨', re: /포장|라벨|박스|파렛트|pallet/i }, { n: '펌웨어·EDID', re: /펌웨어|F\/?W|firmware|EDID|MCCS/i }, { n: '금형·기구 조립', re: /금형|사출|조립|체결|갭|gap|도면/i }, { n: '단가·비용', re: /단가|비용|견적|원가|판가/ } ];
    window._qaRisks = async function (q) {
        var g = await window._qaSourcesFor(q), s = (g && g.srcs || [])[0]; if (!s || (g.srcs.length > 2)) return null; var c = s.ci || {}, n = new Date(), DAYS = 21, d0 = new Date(+n - DAYS * 864e5), lim = d0.getFullYear() + '-' + ('0' + (d0.getMonth() + 1)).slice(-2) + '-' + ('0' + d0.getDate()).slice(-2), P = [], J = [], want = +(/(\d+)\s*(개|가지)/.exec(q) || [])[1] || (/두\s*가지/.test(q) ? 2 : /다섯/.test(q) ? 5 : 3);
        leafs(s, function (r, i) { if (String(c.status >= 0 ? r[c.status] : '') === '완료') return; var t = String(r[c.content] || ''), m = /\[문제점\]\s*([^\n]+)/.exec(t), d = (/(20\d\d-\d\d-\d\d)/.exec(t) || [])[1] || ''; if (m && d >= lim && !/^(없음|-|해당)/.test(m[1])) P.push({ d: d, t: m[1].trim(), g: s.open ? '#G' + i : '' }); });
        var L = (s.td || (s.open ? window.tabData : null) || {}).jiraLinksByUnit || {}, ks = Object.keys(L).map(function (u) { return String((L[u] || {}).projectKey || '').trim().toUpperCase(); }).filter(function (k, i, a) { return /^[A-Z]{2,}[A-Z0-9]*$/.test(k) && a.indexOf(k) === i; });
        if (ks.length) { try { var lg = window._jiraEnsureLogin ? await window._jiraEnsureLogin(function () {}) : { ok: true }; if (!lg || lg.ok !== false) { var d = await (await fetch('http://127.0.0.1:5000/jira/search?maxResults=50&jql=' + encodeURIComponent('project in (' + ks.join(',') + ') AND resolution = Unresolved ORDER BY priority DESC'))).json(); J = d.issues || []; } } catch (e) { J = []; } }
        var T = window.QA_RISK_THEMES.map(function (t) { return { n: t.n, re: t.re, p: [], j: [] }; }); P.forEach(function (x) { var t = T.filter(function (y) { return y.re.test(x.t); })[0]; if (t) t.p.push(x); }); J.forEach(function (x) { var t = T.filter(function (y) { return y.re.test(x.summary || ''); })[0]; if (t) t.j.push(x); });
        T.forEach(function (t) { t.p.sort(function (a, b) { return a.d < b.d ? 1 : -1; }); t.s = t.p.length + t.j.length * 1.5 + (t.j.some(function (x) { return /크리티컬|critical|blocker|major|highest/i.test(x.priority || ''); }) ? 2 : 0); }); T = T.filter(function (t) { return t.s > 0; }).sort(function (a, b) { return b.s - a.s; });
        if (!T.length) return '⚠️ **' + s.file + '** — 최근 ' + DAYS + '일 메일에 문제점으로 적힌 것도, 열린 JIRA 이슈도 없습니다.\n\n_(리스크가 없다는 뜻이 아니라 앱에 기록이 없다는 뜻입니다 — AI 호출 0회)_';
        return '⚠️ **' + s.file + '** 리스크 ' + Math.min(want, T.length) + '가지 — 최근 ' + DAYS + '일 메일의 문제점과 열린 JIRA 이슈에 많이 나온 순\n\n' + T.slice(0, want).map(function (t, i) { return '**' + (i + 1) + '. ' + t.n + '** — 메일 ' + t.p.length + '건 · 열린 JIRA ' + t.j.length + '건\n' + t.p.slice(0, 2).map(function (x) { return '- ' + x.d + ' ' + (x.g ? x.g + ' ' : '') + x.t.slice(0, 140); }).concat(t.j.slice(0, 3).map(function (x) { return '- JIRA ' + x.key + ' ' + String(x.summary || '').slice(0, 60) + ' (' + (x.priority || '-') + ', 담당 ' + (x.assignee || x.assigneeName || '-') + ')'; })).join('\n'); }).join('\n\n') + (T.length > want ? '\n\n그 밖에: ' + T.slice(want).map(function (t) { return t.n + ' ' + (t.p.length + t.j.length) + '건'; }).join(', ') : '') + '\n\n_(많이 나온 순서이지 심각한 순서는 아닙니다. 판단은 원문을 보고 해 주세요 — AI 호출 0회)_';
    };
    window._qaLastYear = async function (q) {
        var n = new Date(), y = n.getFullYear() - 1, mo = +(/(\d{1,2})\s*월/.exec(q) || [])[1] || n.getMonth() + 1, a = +new Date(y, mo - 1, 1), b = +new Date(y, mo, 0), g = await window._qaSourcesFor('모든 프로젝트 업무 완료 포함'), ts = function (v) { var m = /(20\d\d)\D(\d{1,2})\D(\d{1,2})/.exec(String(v || '')); return m ? +new Date(+m[1], m[2] - 1, +m[3]) : 0; }, first = 9e15;
        var R = (g && g.srcs || []).map(function (s) { var c = s.ci || {}, L = []; leafs(s, function (r) { var x = ts(r[c.start]), z = ts(r[c.plan]) || x; x = x || z; if (!x) return; if (r._mailRaw && x < first) first = x; if (x <= b && z >= a) L.push({ n: rowNm(r, c), w: z - x }); }); L.sort(function (p, r) { return p.w - r.w; }); return { f: s.file, L: L }; }).filter(function (x) { return x.L.length; }).sort(function (x, z) { return z.L.length - x.L.length; });
        return '📅 ' + y + '년 ' + mo + '월에 업무가 잡혀 있던 프로젝트: **' + R.length + '개**' + (R.length ? '\n\n| 프로젝트 | 업무 | 예 |\n|---|---|---|\n' + R.slice(0, 20).map(function (x) { return '| ' + [x.f, x.L.length, x.L.slice(0, 4).map(function (o) { return o.n; }).join(', ')].map(cellX).join(' | ') + ' |'; }).join('\n') : '') + '\n\n이 앱에 남아 있는 일정만 본 것입니다.' + (first < 9e15 && first > b ? ' 메일 기록은 ' + new Date(first).getFullYear() + '년 ' + (new Date(first).getMonth() + 1) + '월부터 있어서 그때 실제로 한 일과는 다를 수 있습니다.' : '') + ' 앱에 안 올린 예전 프로젝트는 나오지 않습니다.\n\n_(프로젝트 ' + g.srcs.length + '개의 간트 날짜 — AI 호출 0회)_';
    };
    window._qaPartGroup = async function (q) {
        var D = /컨버터|converter/i.test(q) ? ['컨버터', /^converter$/i, /^converter$/i] : /터치/.test(q) ? ['터치 컨트롤러', /^touch ctrl$/i, /^touch controller$/i] : /패널|panel/i.test(q) ? ['패널', /^panel$/i, /^panel$/i] : ['AD 보드', /^ad board$/i, /^ad board$/i], g = await window._qaSourcesFor('모든 프로젝트 업무'), G = {}, blank = 0;
        var key = function (v) { var s = String(v || '').replace(/\[[^\]]*\]/g, ' ').replace(/^\s*\d{6}[\s_]*/, '').trim(); var m = /PBA[^>]*>\s*(?:VIDEO\s*,)?\s*([A-Z0-9\-]+)/i.exec(s); return (m ? m[1] : s.split(/[\s,(\n\/]/)[0]).toUpperCase(); };
        (g && g.srcs || []).forEach(function (s) { var td = s.td || (s.open ? window.tabData : null) || {}, V = {}; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (D[1].test(String(x.category || '').trim()) && x.description && !/^[-\s]*$/.test(x.description)) { var k = key(x.description); if (k.length >= 3) (V[k] = V[k] || {})[m.unitId || ''] = x.ktkPn || ''; } }); }); Object.keys(td.briefSpecByUnit || {}).forEach(function (u) { (td.briefSpecByUnit[u] || []).forEach(function (r) { if (r && D[2].test(String(r.category || '').trim()) && r.modelA) { var k = key(r.modelA); if (k.length >= 3) { V[k] = V[k] || {}; if (!(u in V[k])) V[k][u] = ''; } } }); });
            var ks = Object.keys(V).filter(function (k) { return !/^\d+(\.\d+)?["”″]?$/.test(k); }); if (!ks.length) { blank++; return; } ks.forEach(function (k) { var us = Object.keys(V[k]).filter(Boolean), pn = us.map(function (u) { return V[k][u]; }).filter(Boolean)[0]; (G[k] = G[k] || { p: [], pn: '' }).p.push(s.file + (us.length ? ' (' + us.join('·') + ')' : '')); if (pn && !G[k].pn) G[k].pn = pn; }); });
        var K = Object.keys(G).sort(function (a, b) { return G[b].p.length - G[a].p.length || (a < b ? -1 : 1); }); if (!K.length) return null;
        return '🧩 진행 중 프로젝트가 쓰는 **' + D[0] + '** — ' + K.length + '종\n\n| ' + D[0] + ' | 코드 | 프로젝트 수 | 프로젝트 |\n|---|---|---|---|\n' + K.slice(0, 40).map(function (k) { return '| ' + [k, G[k].pn || '-', G[k].p.length, G[k].p.join(', ')].map(cellX).join(' | ') + ' |'; }).join('\n') + '\n\n개요의 주요자재에도 고객 사양에도 ' + D[0] + '가 안 적힌 프로젝트 ' + blank + '개는 빠졌습니다.\n\n_(진행 중 프로젝트 ' + g.srcs.length + '개 — AI 호출 0회)_';
    };
    window._qaIncoming = async function (q) {
        var g = await window._qaSourcesFor(q), n = new Date(), y = n.getFullYear(), t0 = +new Date(y, n.getMonth(), n.getDate()), R = [], lim = t0 + 120 * 864e5;
        (g && g.srcs || []).forEach(function (s) { var c = s.ci || {}; leafs(s, function (r, i) {
            if (String(c.status >= 0 ? r[c.status] : '') === '완료') return; var ct = String(r[c.content] || ''), md = (/\[출처\][^\n]*_(20\d\d)-(\d\d)-(\d\d)/.exec(ct) || []), sd = /(20\d\d)\D(\d{1,2})/.exec(String(r[c.start] || '')) || [], my = +md[1] || +sd[1] || y, mm = +md[2] || +sd[2] || n.getMonth() + 1, best = null;
            (ct.replace(/\[출처\][\s\S]*$/, '').match(/[^\n.]+(?:\.(?=\d)[^\n.]+)*/g) || []).forEach(function (st) { if (!/입고|납품|도착|수령/.test(st)) return; var re = /(?:(20\d\d)[\-.년]\s*)?(\d{1,2})\s*(?:월\s*|[\/\-]|\.(?=\d{1,2}\s*(?:일|\()))(\d{1,2})(?![\dA-Za-z.])/g, m; while ((m = re.exec(st))) { if (+m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) continue; var af = st.slice(m.index, m.index + 60); if (!/입고|납품|도착|수령/.test(af)) continue; var d = +new Date(m[1] ? +m[1] : (+m[2] < mm - 6 ? my + 1 : my), m[2] - 1, +m[3]); if (d >= t0 && d <= lim && (!best || d < best.d)) best = { d: d, t: st.replace(/^\s*\[[^\]]*\]/, '').trim() }; } });
            if (best) R.push({ d: best.d, t: best.t, nm: (s.open ? '#G' + i + ' ' : '') + rowNm(r, c), f: s.file }); }); });
        R.sort(function (a, b) { return a.d - b.d; }); var f = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, mul = (g && g.srcs || []).length > 1, one = (g && g.srcs || []).map(function (s) { return s.file; }).slice(0, 2).join(', ');
        return '🚚 ' + (mul ? '진행 중 프로젝트 ' + g.srcs.length + '개' : '**' + one + '**') + '에서 앞으로 들어올 예정이라고 적힌 자재: **' + R.length + '건**' + (R.length ? '\n\n| 들어올 날 | 업무 |' + (mul ? ' 프로젝트 |' : '') + ' 메일 내용 |\n|---|---|' + (mul ? '---|' : '') + '---|\n' + R.slice(0, 30).map(function (x) { return '| ' + [f(x.d), x.nm].concat(mul ? [x.f] : []).concat([x.t.slice(0, 120)]).map(cellX).join(' | ') + ' |'; }).join('\n') : '') + '\n\n- 메일 내용에서 입고·납품·도착 날짜가 오늘 이후인 것만 골랐습니다. 이미 들어왔는지는 앱에 안 남아 있습니다.' + (mul ? '' : '\n- 다른 프로젝트까지 보려면 "모든 프로젝트 입고 예정 자재".') + '\n- SAP 구매오더의 미입고분은 "내 미입고 구매오더" 로 물어 주세요.\n\n_(AI 호출 0회)_';
    };
    window._qaJiraOpenProj = async function (q) {
        if (window._jiraEnsureLogin) { var lg = await window._jiraEnsureLogin(function () {}); if (lg && lg.ok === false) return null; }
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), K = {}, nm = {}, B = 'http://127.0.0.1:5000/jira', noK = 0;
        (g && g.srcs || []).forEach(function (s) { var L = (s.td || (s.open ? window.tabData : null) || {}).jiraLinksByUnit || {}, h = 0; Object.keys(L).forEach(function (u) { var k = String((L[u] || {}).projectKey || '').trim().toUpperCase(); if (/^[A-Z]{2,}[A-Z0-9]*$/.test(k)) { h = 1; (K[k] = K[k] || []).push(s.file + (u ? ' · ' + u : '')); } }); if (!h) noK++; });
        var ks = Object.keys(K); if (!ks.length) return null;
        try { var pl = await (await fetch(B + '/projects')).json(); (pl.projects || []).forEach(function (p) { nm[p.key] = p.name; }); } catch (e) { /* 이름 없이 */ }
        var R = [], bad = [], i = 0; async function w() { while (i < ks.length) { var k = ks[i++]; try { var d = await (await fetch(B + '/search?maxResults=1&jql=' + encodeURIComponent('project = ' + k + ' AND resolution = Unresolved ORDER BY created ASC'))).json(); if (!d || d.ok === false) bad.push(k); else R.push({ k: k, n: +d.total || 0, o: (d.issues || [])[0] }); } catch (e) { bad.push(k); } } }
        await Promise.all([w(), w(), w(), w()]); if (!R.length) return null; R.sort(function (a, b) { return b.n - a.n; });
        return '🪐 열린(미해결) JIRA 이슈가 가장 많은 프로젝트: **' + K[R[0].k].map(cellX).join(', ') + '** — ' + R[0].n + '건\n\n| 앱 프로젝트 · 모델 | JIRA | 열린 이슈 | 가장 오래된 것 |\n|---|---|---|---|\n' + R.map(function (x) { return '| ' + [K[x.k].join(', '), x.k + (nm[x.k] ? ' ' + nm[x.k] : ''), x.n, x.o ? x.o.key + ' ' + String(x.o.summary || '').slice(0, 35) + ' (' + String(x.o.created || '').slice(0, 10) + ')' : '-'].map(cellX).join(' | ') + ' |'; }).join('\n') + (noK ? '\n\nJIRA 코드가 등록 안 된 진행 중 프로젝트 ' + noK + '개는 빠졌습니다(프로젝트 개요 ▸ 모델 카드 ▸ JIRA 코드).' : '') + (bad.length ? '\n조회하지 못한 코드: ' + bad.join(', ') : '') + '\n\n_(AI 호출 0회)_';
    };
    window._qaCommonParts = async function (q) {
        var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null; if (!men || !men.entries || men.entries.length < 2) return null;
        var S = []; for (var i = 0; i < Math.min(2, men.entries.length); i++) { var fn = String(men.entries[i].file_name || '').replace(/\.json$/i, ''), g = await window._qaSourcesFor(fn), s = (g && g.srcs || []).filter(function (x) { return x.file === fn; })[0]; if (!s) { g = await window._qaSourcesFor('모든 프로젝트 업무'); s = (g && g.srcs || []).filter(function (x) { return x.file === fn; })[0]; } if (!s) return null; S.push(s); }
        if (S[0].file === S[1].file) return null;
        var get = function (s) { var td = s.td || (s.open ? window.tabData : null) || {}, M = {}, nb = 0; Object.keys(td.bomByUnit || {}).forEach(function (u) { ((td.bomByUnit[u] || {}).rows || []).forEach(function (r) { var c = String(r.IDNRK || '').trim(); if (!/^\d{6}$/.test(c)) return; nb++; if (!M[c]) M[c] = { d: r.OJTXP || '', g: r.WGBEZ60 || '', u: [], m: r.MFRPN || '' }; if (M[c].u.indexOf(u) < 0) M[c].u.push(u); }); }); var mt = 0; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { var c = (/\d{6}/.exec(String(x.ktkPn || '')) || [])[0]; if (!c) return; mt++; if (!M[c]) M[c] = { d: x.description || '', g: x.category || '', u: [m.unitId || ''], m: '' }; }); }); return { M: M, nb: nb, mt: mt }; };
        var A = get(S[0]), Bb = get(S[1]), C = Object.keys(A.M).filter(function (c) { return Bb.M[c]; }), GR = {}; C.forEach(function (c) { var k = String(A.M[c].g || '기타').split('/')[0]; GR[k] = (GR[k] || 0) + 1; }); C.sort(function (a, b) { return String(A.M[a].g) < String(A.M[b].g) ? -1 : 1; });
        var st = function (s, x) { return s.file + ': 저장된 BOM ' + x.nb + '줄 · 주요자재 코드 ' + x.mt + '개'; }, thin = [[S[0], A], [S[1], Bb]].filter(function (z) { return z[1].nb < 30; });
        return '🔩 **' + S[0].file + '** 와 **' + S[1].file + '** 가 같이 쓰는 부품: **' + C.length + '개**' + (C.length ? ' (' + Object.keys(GR).map(function (k) { return k + ' ' + GR[k]; }).join(' · ') + ')\n\n| 코드 | 내역 | 자재그룹 | 제조사 |\n|---|---|---|---|\n' + C.slice(0, 40).map(function (c) { var x = A.M[c]; return '| ' + [c, x.d, x.g, x.m].map(cellX).join(' | ') + ' |'; }).join('\n') + (C.length > 40 ? '\n\n외 ' + (C.length - 40) + '개' : '') : '') + '\n\n- ' + st(S[0], A) + '\n- ' + st(S[1], Bb) + (thin.length ? '\n- ⚠️ ' + thin.map(function (z) { return z[0].file; }).join(', ') + ' 은(는) 저장된 BOM 이 거의 없어 결과가 실제보다 훨씬 적습니다 — 그 프로젝트 BOM 탭에서 SAP 조회를 한 번 하면 채워집니다.' : '') + '\n\n_(6자리 코드가 똑같은 것만 — AI 호출 0회)_';
    };
    window._qaRowMailWho = async function (q) {
        var g = +(/#G(\d+)/.exec(q) || [])[1], row = gdRow(g); if (!row) return null; var m = row._mailRaw || {}, ci = window.colIdx || {}, src = (/\[출처\]\s*([^\n]+)/.exec(String(row[ci.content] || '')) || [])[1] || ''; if (!m.sender && !m.from && !src) return '📧 #G' + g + ' ' + rowNm(row, ci) + ' — 메일에서 온 업무가 아니어서 보낸 사람이 없습니다.';
        var ls = function (v) { var L = String(v || '').split(/[,;]\s*/).filter(Boolean); return L.length ? L.slice(0, 6).join(', ').replace(/[<>]/g, ' ') + (L.length > 6 ? ' 외 ' + (L.length - 6) + '명' : '') : '-'; };
        return '📧 **#G' + g + ' ' + rowNm(row, ci) + '**\n- 보낸 사람: **' + (String(m.sender || m.from || '').replace(/[<>"]/g, ' ').trim() || '(기록 없음)') + '**\n- 보낸 때: ' + (m.date || '-') + '\n- 받는 사람: ' + ls(m.to) + '\n- 참조: ' + ls(m.cc) + '\n- 제목: ' + (m.subject || src) + '\n\n_(간트 줄에 담긴 메일 머리말 그대로 — AI 호출 0회)_';
    };
    window._qaTopWorker = async function (q) {
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), W = {}, now = Date.now(), none = 0, my = String((window.projectMeta || {}).팀 || '').trim(), team = /우리\s*팀|팀원|내\s*팀/.test(q);
        (g && g.srcs || []).forEach(function (s) { var c = s.ci || {}; leafs(s, function (r) { if (String(c.status >= 0 ? r[c.status] : '') === '완료') return; var who = String(r._담당자 || '') || (r._담당구분 && window._dailyCatAssignee ? window._dailyCatAssignee(r._담당구분, s.meta || {}, s.members3 || []) : ''); var L = String(who || '').split(/[,.\/]/).map(function (x) { return x.trim(); }).filter(Boolean); if (!L.length) { var pn = !r._담당구분 && String((s.meta || {}).프로젝트담당자 || '').split(/[,\/]/)[0].trim(); if (pn) { var o0 = W[pn] = W[pn] || { n: 0, m: 0, l: 0, b: 0, p: {} }; o0.b = (o0.b || 0) + 1; } else none++; return; } var ml = window._ganttRowIsMail && window._ganttRowIsMail(r, c), lt = window._ganttIsOverdue && window._ganttIsOverdue(r, c, now); L.forEach(function (n) { var o = W[n] = W[n] || { n: 0, m: 0, l: 0, p: {} }; o.n++; if (ml) o.m++; if (lt) o.l++; o.p[s.file] = 1; }); }); });
        var D = function (n) { var a = window._addrFindByName && window._addrFindByName(n); return (a && a.dept) || '-'; }, all = Object.keys(W).map(function (n) { return { n: n, o: W[n], d: D(n) }; }).sort(function (a, b) { return b.o.n - a.o.n; }), R = team && my ? all.filter(function (x) { return x.d === my; }) : all; if (!R.length) R = all; if (!R.length) return null;
        return '👥 끝나지 않은 업무가 가장 많은 사람' + (team && my ? '(' + my + ')' : '') + ': **' + R[0].n + '** ' + R[0].o.n + '건\n\n| 이름 | 부서 | 업무 | 메일에서 온 것 | 지연 | 구분 없는 업무(PM 몫) | 프로젝트 |\n|---|---|---|---|---|---|---|\n' + R.slice(0, 15).map(function (x) { return '| ' + [x.n, x.d, x.o.n, x.o.m, x.o.l, x.o.b || 0, Object.keys(x.o.p).length + '개'].map(cellX).join(' | ') + ' |'; }).join('\n') + '\n\n- 한 업무에 담당자가 둘이면 두 사람에게 모두 셉니다.\n- 담당 구분이 빈 업무(대부분 처음 일정표에 깔린 계획 업무)는 그 프로젝트 PM 몫으로 따로 적고 순위에는 안 넣었습니다.\n- 구분은 있는데 이름을 알 수 없는 업무 ' + none + '건은 뺐습니다.' + (R !== all && all[0] !== R[0] ? '\n- 다른 부서까지 보면 ' + all.slice(0, 3).map(function (x) { return x.n + '(' + x.d + ') ' + x.o.n + '건'; }).join(', ') + ' 순입니다.' : '') + '\n\n_(진행 중 프로젝트 ' + g.srcs.length + '개의 담당 구분 → 프로젝트 멤버. 끝난 업무를 닫지 않으면 많게 나옵니다 — AI 호출 0회)_';
    };
    window._qaNoMember = async function (q) {
        var RL = [['영업', /영업/], ['기구', /기구/], ['HW', /HW|하드웨어|회로/i], ['FW', /FW|펌웨어/i], ['PM', /PM|프로젝트\s*담당/i], ['TSP', /TSP|터치/i], ['LCM', /LCM/i], ['Module', /module|모듈/i], ['Tooling', /tooling|금형/i], ['FA', /\bFA\b/], ['CS', /\bCS\b/]], want = RL.filter(function (x) { return x[1].test(q); }).map(function (x) { return x[0]; }); if (!want.length) want = ['PM', '기구', 'HW', 'FW', '영업'];
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), out = want.map(function (k) { var M = (g && g.srcs || []).filter(function (s) { return !(window._dailyCatAssignee && window._dailyCatAssignee(k === 'Module' ? 'BLU' : k, s.meta || {}, s.members3 || [])); }).map(function (s) { return s.file + ' (PM ' + ((s.meta || {}).프로젝트담당자 || '-') + ')'; }); return { k: k, M: M }; });
        return '🙋 담당자 칸이 빈 프로젝트 (진행 중 ' + g.srcs.length + '개 중)\n\n' + out.map(function (o) { return '**' + o.k + ' 담당자** — ' + (o.M.length ? o.M.length + '개\n' + o.M.slice(0, out.length > 1 ? 6 : 40).map(function (x) { return '- ' + x; }).join('\n') + (o.M.length > (out.length > 1 ? 6 : 40) ? '\n- 외 ' + (o.M.length - (out.length > 1 ? 6 : 40)) + '개' : '') : '빈 곳 없음(모두 적혀 있음)'); }).join('\n\n') + '\n\n_(프로젝트 개요 ▸ 프로젝트 멤버 그대로 — AI 호출 0회)_';
    };
    // 패널 제조사 — 고객 사양의 [BOE] 표시가 먼저, 없으면 모델 이름 앞글자(데이터)로 짐작
    window.QA_PANEL_PREFIX = window.QA_PANEL_PREFIX || { BOE: '^(MV|DV|GV|EV|NV)\\d{3}', AUO: '^[PMGATB]\\d{3}[A-Z]{2,3}\\d', CSOT: '^(ST|MT|SG)\\d{4}', LG: '^(LC|LD|LM|LP)\\d{3}', INNOLUX: '^(V|M|G|S)\\d{3}[A-Z]{2,3}-' };
    window._qaPanelMaker = async function (q) {
        var mk = (/(BOE|AUO|CSOT|LG|INNOLUX|INX|SHARP|SAMSUNG)/i.exec(q.replace(/중화|이노룩스/, 'INNOLUX')) || [])[1]; if (!mk) return null; mk = mk.toUpperCase().replace('INX', 'INNOLUX');
        var re = window.QA_PANEL_PREFIX[mk] ? new RegExp(window.QA_PANEL_PREFIX[mk]) : null, g = await window._qaSourcesFor('모든 프로젝트 업무'), R = [], blank = 0;
        (g && g.srcs || []).forEach(function (s) { var td = s.td || (s.open ? window.tabData : null) || {}, V = [], B = td.briefSpecByUnit || { '': td.briefSpec || [] };
            Object.keys(B).forEach(function (u) { (Array.isArray(B[u]) ? B[u] : []).forEach(function (r) { if (/^panel$/i.test(String(r && r.category || '').trim()) && r.modelA && /[A-Z]{1,2}\d{3}/.test(r.modelA)) V.push([u, String(r.modelA).trim(), '고객 사양']); }); });
            (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (/^panel$/i.test(x.category || '') && (x.description || x.ktkPn)) V.push([m.unitId || '', String(x.description || x.ktkPn).trim(), '주요자재' + (x.ktkPn ? ' ' + x.ktkPn : '')]); }); });
            if (!V.length) { blank++; return; } var seen = {};
            V.forEach(function (v) { var tag = /\[([A-Za-z]+)\]/.exec(v[1]), nm = v[1].replace(/\[[^\]]*\]\s*/, ''), sure = tag && tag[1].toUpperCase().indexOf(mk) >= 0, g2 = !tag && re && re.test(nm); if (!sure && !g2) return; var k = nm.split(/[\s(+]/)[0]; if (seen[k]) { if (v[0] && seen[k].u.indexOf(v[0]) < 0) seen[k].u.push(v[0]); if (sure) seen[k].s = 1; return; } seen[k] = { f: s.file, u: v[0] ? [v[0]] : [], n: nm, s: sure, w: v[2], pm: (s.meta || {}).프로젝트담당자 }; R.push(seen[k]); }); });
        var np = {}; R.forEach(function (x) { np[x.f] = 1; });
        return '🖥 **' + mk + ' 패널**을 쓰는 진행 중 프로젝트: **' + Object.keys(np).length + '개**' + (R.length ? '\n\n| 프로젝트 | 모델 | 패널 | 어디서 | PM |\n|---|---|---|---|---|\n' + R.slice(0, 40).map(function (x) { return '| ' + [x.f, x.u.join('·') || '-', x.n + (x.s ? '' : ' (이름으로 짐작)'), x.w, x.pm || '-'].map(cellX).join(' | ') + ' |'; }).join('\n') : '') + '\n\n고객 사양에도 주요자재에도 패널이 안 적힌 프로젝트가 **' + blank + '개** 있어 실제로는 더 많을 수 있습니다. 양산 제품까지 보려면 "Project list 에서 ' + mk + ' 패널 쓰는 제품" 으로 물어 주세요.\n\n_(진행 중 프로젝트 ' + g.srcs.length + '개 — AI 호출 0회)_';
    };
    window._qaApprKinds = async function (q) {
        if (window._gwEnsureLogin) { var lg = await window._gwEnsureLogin(function () {}); if (lg && lg.ok === false) return '🏢 그룹웨어에 로그인되어 있지 않아 확인하지 못했습니다.'; }
        var n = new Date(), d0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()), mo = +d0 - ((n.getDay() + 6) % 7) * 864e5, a = /지난\s*주/.test(q) ? mo - 7 * 864e5 : /이번\s*달/.test(q) ? +new Date(n.getFullYear(), n.getMonth(), 1) : /오늘/.test(q) ? +d0 : mo, b = /지난\s*주/.test(q) ? mo : 9e15, lab = /지난\s*주/.test(q) ? '지난주' : /이번\s*달/.test(q) ? '이번 달' : /오늘/.test(q) ? '오늘' : '이번 주', all = {}, full = 0, B = ['approve', 'draft', 'viewer'];
        for (var i = 0; i < B.length; i++) { try { var d = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=1&limit=100&box=' + B[i])).json(), L = d.items || d.docs || []; if (L.length >= 100 && +new Date(L[L.length - 1].draftedAt) >= a) full = 1; L.forEach(function (x) { all[x.id] = x; }); } catch (e) { /* 다음 문서함 */ } }
        var D = Object.keys(all).map(function (k) { return all[k]; }).filter(function (x) { var t = +new Date(x.draftedAt); return t >= a && t < b; }), G = {}; D.forEach(function (x) { var k = cellX(x.formName) || '(양식 모름)'; (G[k] = G[k] || []).push(x); });
        var K = Object.keys(G).sort(function (x, y) { return G[y].length - G[x].length; }); if (!K.length) return '📋 ' + lab + ' 내 결재함·기안함·참조함에 올라온 문서가 없습니다. _(AI 호출 0회)_';
        return '📋 ' + lab + ' 올라온 결재 문서 **' + D.length + '건** — 양식 ' + K.length + '종' + (full ? ' (문서함마다 최근 100건까지만 봐서 더 있을 수 있습니다)' : '') + '\n\n| 양식 | 건수 | 문서 |\n|---|---|---|\n' + K.map(function (k) { return '| ' + k + ' | ' + G[k].length + ' | ' + G[k].slice(0, 3).map(function (x) { return cellX(x.title).slice(0, 45) + ' (' + (x.drafterName || '-') + ')'; }).join(', ') + (G[k].length > 3 ? ' 외 ' + (G[k].length - 3) : '') + ' |'; }).join('\n') + '\n\n_(내 결재함·기안함·참조함에 보이는 문서만 — AI 호출 0회)_';
    };
    window._qaSpecChanges = async function (q) {
        var g = await window._qaSourcesFor(q), CL = window.BS_COL_LABELS || {}, pd = function (t) { var m = /(\d{4})\. ?(\d{1,2})\. ?(\d{1,2})\.? ?(오전|오후)? ?(\d{1,2})?:?(\d{2})?/.exec(String(t || '')); return m ? +new Date(+m[1], m[2] - 1, +m[3], (+m[5] || 0) % 12 + (m[4] === '오후' ? 12 : 0), +m[6] || 0) : 0; };
        var out = (g && g.srcs || []).slice(0, 4).map(function (s) { var td = s.td || (s.open ? window.tabData : null) || {}, L = (td.bsChangeLog || []).map(function (x) { return { t: pd(x.time), x: x }; }).sort(function (a, b) { return b.t - a.t; });
            var M = []; s.gd.forEach(function (r) { if (!Array.isArray(r)) return; var c = String(r[(s.ci || {}).content] || ''), k = (/\[핵심내용\]\s*([^\n]+)/.exec(c) || [])[1] || ''; if (/(사양|스펙|spec)/i.test(k) && /(변경|수정|정정|추가|바로잡)/.test(k)) M.push([(/(20\d\d-\d\d-\d\d)/.exec(c) || [])[1] || '', k]); }); M.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; });
            return '📝 **' + s.file + '** 사양 변경\n\n' + (L.length ? '**고객 사양 표에서 고친 칸** (전체 ' + L.length + '건 중 최근 ' + Math.min(12, L.length) + ')\n\n| 날짜 | 항목 | 전 | 후 | 누가 |\n|---|---|---|---|---|\n' + L.slice(0, 12).map(function (o) { var d = new Date(o.t), x = o.x; return '| ' + [(d.getMonth() + 1) + '/' + d.getDate(), x.row === '행' ? '(항목 이름 안 남음)' : x.row, String(x.oldVal || '(빈칸)').slice(0, 45), String(x.newVal || '(지움)').slice(0, 45), x.userName].map(cellX).join(' | ') + ' |'; }).join('\n') : '고객 사양 표의 변경 기록이 없습니다.') + (M.length ? '\n\n**메일에 나온 사양 변경** (최근 ' + Math.min(5, M.length) + ')\n' + M.slice(0, 5).map(function (m) { return '- ' + m[0] + ' ' + m[1].slice(0, 170); }).join('\n') : ''); });
        return out.length ? out.join('\n\n---\n\n') + '\n\n_(고객 사양 변경 이력과 간트 메일 그대로 — AI 호출 0회)_' : null;
    };
    window._qaStageMonth = async function (q) {
        var n = new Date(), mo = +(/(\d{1,2})\s*월/.exec(q) || [])[1]; if (!mo || mo > 12) return null; var y = /내년/.test(q) || mo < n.getMonth() + 1 ? n.getFullYear() + 1 : n.getFullYear(), ym = y + '-' + ('0' + mo).slice(-2), st = /DVR/i.test(q) ? ['DVR', 'DVR'] : /PRA|양산/i.test(q) ? ['PRA', '양산(PRA)'] : /\bPP\b/i.test(q) ? ['PPStart', 'PP'] : /\bES\b/i.test(q) ? ['ESStart', 'ES'] : ['ProtoDR', 'Proto DR'], g = await window._qaSourcesFor('모든 프로젝트 업무'), now = Date.now(), oth = [];
        var R = (g && g.srcs || []).map(function (s) { var o = (((s.td || (s.open ? window.tabData : null) || {}).summary || {}).milestones || {}), m = o[st[0]] || {}, d = String(m.actualDate || m.date || '').slice(0, 10); if (d.slice(0, 7) !== ym) { if (d > ym) oth.push([d, s.file]); return null; } var c = s.ci || {}, N = 0, L = 0, B = 0, D = 0; leafs(s, function (r) { N++; var t = String(c.status >= 0 ? r[c.status] : ''); if (t === '완료') { D++; return; } if (t === '지연' || t === '보류') B++; if (window._ganttIsOverdue && window._ganttIsOverdue(r, c, now)) L++; }); var pv = (window.DOC_MILESTONES || []).map(function (x) { return [x.stage, x.label]; }), ix = pv.map(function (x) { return x[0]; }).indexOf(st[0]), miss = pv.slice(0, ix).filter(function (x) { return (o[x[0]] || {}).date && !((o[x[0]] || {}).actualDate); }).map(function (x) { return x[1] + '(' + o[x[0]].date + ')'; }); return { f: s.file, d: d, N: N, L: L, B: B, D: D, miss: miss, pm: (s.meta || {}).프로젝트담당자 }; }).filter(Boolean).sort(function (a, b) { return a.d < b.d ? -1 : 1; });
        oth.sort();
        return '🏁 ' + y + '년 ' + mo + '월에 ' + st[1] + ' 예정인 프로젝트: **' + R.length + '개**' + (R.length ? '\n\n' + R.map(function (x) { return '**' + x.f + '** — ' + x.d + ' · PM ' + (x.pm || '-') + '\n- 업무 ' + x.N + '건 중 끝난 것 ' + x.D + ' · 지연 ' + x.L + ' · 막힌 일 ' + x.B + '\n- 앞 단계 중 실적이 안 적힌 것: ' + (x.miss.join(', ') || '없음'); }).join('\n\n') : '') + (oth.length ? '\n\n그 뒤 예정: ' + oth.slice(0, 5).map(function (x) { return x[1] + ' (' + x[0] + ')'; }).join(', ') : '') + '\n\n_(프로젝트 개요 ▸ 마일스톤과 간트 칸 — AI 호출 0회)_';
    };
    window._qaRowWho = async function (q) {
        var g = +(/#G(\d+)/.exec(q) || [])[1], row = gdRow(g); if (!row) return null;
        var ci = window.colIdx || {}, pm = window.projectMeta || {}, cat = String(row._담당구분 || '').trim(), c = String(row[ci.content] || ''), todo = (/\[To ?do\]\s*([^\n]+)/i.exec(c) || [])[1] || '', A = cat.split(/[,/]/).map(function (x) { return x.trim(); }).filter(Boolean).map(function (k) { var n = window._dailyCatAssignee ? window._dailyCatAssignee(k, pm, (window.tabData || {}).projectMembers3) : ''; return '**' + k + '**' + (k === 'SAL' ? '(영업)' : k === 'ME' ? '(기구)' : '') + ' → ' + (n || '이 프로젝트에 그 구분의 담당자 이름이 안 적혀 있음'); });
        if (!A.length && !todo) return null;
        return '🙋 **#G' + g + ' ' + rowNm(row, ci) + '**\n- 담당 구분: ' + (A.join(' · ') || '안 적힘') + (todo ? '\n- 할 일에 적힌 사람·일: ' + todo.trim() : '') + '\n- PM: ' + (pm.프로젝트담당자 || '-') + (todo && A.length ? '\n\n할 일 문장의 사람과 담당 구분이 다르면, 메일 내용에서 온 **할 일 쪽**이 실제로 움직일 사람일 때가 많습니다.' : '') + '\n\n_(간트 담당 구분 칸과 메일 분석의 할 일 그대로 — AI 호출 0회)_';
    };
    window._qaSampleOut = async function (q) {
        var g = await window._qaSourcesFor(q), out = [];
        (g && g.srcs || []).slice(0, 4).forEach(function (s) {
            var D = (s.td || (s.open ? window.tabData : null) || {}).documents || {}, K = Object.keys(D).filter(function (k) { return /^proto-req(#|$)/.test(k); }), U = K.filter(function (k) { return k.indexOf('#') > 0; }), R = [], sum = 0, no = 0, today = new Date().toISOString().slice(0, 10);
            (U.length ? U : K).forEach(function (k) { (D[k].history || []).forEach(function (h) { if (!h.date && !h.qty) return; var n = parseInt(h.qty, 10), fut = h.date > today; if (!fut) { if (n) sum += n; else no++; } R.push('| ' + (k.split('#')[1] || '-') + ' | ' + (h.stage || '-') + (h.seq ? ' ' + h.seq + '차' : '') + ' | ' + (h.date || '-') + (fut ? ' (예정)' : '') + ' | ' + (h.qty || '안 적힘') + ' | ' + (h.doc || '-') + ' |'); }); });
            var ci = s.ci || {}, M = []; s.gd.forEach(function (r) { if (!Array.isArray(r)) return; var t = String(r[ci.content] || ''), c = (/\[핵심내용\]\s*([^\n]+)/.exec(t) || [])[1] || ''; if (/샘플|sample|proto/i.test(c) && /출고|발송|shipp|ETD/i.test(c) && /\d+\s*(대|units?|세트|sets?|EA|개)/i.test(c) && !/입고|견적|제작\s*요청|본사|HQ|항공\s*배송|전달\s*예정|박스|BOX|펌웨어/i.test(c)) M.push([(/(20\d\d-\d\d-\d\d)/.exec(t) || [])[1] || '', c]); });
            M.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; });
            out.push('📦 **' + s.file + '** 샘플 출고\n\n' + (R.length ? '출고 이력에 수량이 적힌 것은 합쳐서 **' + sum + '대**입니다.' + (no ? ' 이미 나간 것 중 ' + no + '줄은 수량이 비어 있어 실제로는 더 많을 수 있습니다.' : '') + '\n\n| 모델 | 단계 | 출고일 | 수량 | 의뢰서 |\n|---|---|---|---|---|\n' + R.join('\n') : '샘플 출고 이력이 안 적혀 있어 수량을 알 수 없습니다.') + (M.length ? '\n\n**출고 이야기가 있는 메일** (위 수량에 더하지 않았습니다)\n' + M.slice(0, 5).map(function (x) { return '- ' + x[0] + ' ' + x[1].slice(0, 180); }).join('\n') : ''));
        });
        return out.length ? out.join('\n\n---\n\n') + '\n\n_(문서 ▸ Sample Report 의 샘플 출고 이력 그대로 — 비어 있는 수량은 거기서 채울 수 있습니다. AI 호출 0회)_' : null;
    };
    window._qaDueByProj = async function (q) {
        var n = new Date(), y = n.getFullYear(), mo = new Date(y, n.getMonth(), n.getDate() - ((n.getDay() + 6) % 7)), a, b, lab, day = 86400000;
        if (/다음\s*주/.test(q)) { a = +mo + 7 * day; b = a + 6 * day; lab = '다음 주'; } else if (/이번\s*주/.test(q)) { a = +mo; b = a + 6 * day; lab = '이번 주'; } else if (/다음\s*달/.test(q)) { a = +new Date(y, n.getMonth() + 1, 1); b = +new Date(y, n.getMonth() + 2, 0); lab = '다음 달'; } else if (/이번\s*달/.test(q)) { a = +new Date(y, n.getMonth(), 1); b = +new Date(y, n.getMonth() + 1, 0); lab = '이번 달'; } else return null;
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), ts = function (v) { var m = /(20\d\d)\D(\d{1,2})\D(\d{1,2})/.exec(String(v || '')); return m ? +new Date(+m[1], m[2] - 1, +m[3]) : 0; }, f = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
        var R = (g && g.srcs || []).map(function (s) { var c = s.ci || {}, w = 0, ml = 0, nm = []; s.gd.forEach(function (r, i) { if (!Array.isArray(r)) return; var nx = s.gd[i + 1]; if ((nx && +nx._level > +r._level) || String(c.status >= 0 ? r[c.status] : '') === '완료') return; var d = ts(r[c.plan]); if (d < a || d > b) return; if (window._ganttRowIsMail && window._ganttRowIsMail(r, c)) ml++; else w++; nm.push(rowNm(r, c)); }); return { f: s.file, w: w, ml: ml, nm: nm.filter(Boolean) }; }).filter(function (x) { return x.w + x.ml; }).sort(function (x, z) { return (z.w + z.ml) - (x.w + x.ml) || z.w - x.w; });
        if (!R.length) return '📊 ' + lab + '(' + f(a) + '~' + f(b) + ')에 마감인 업무가 있는 프로젝트가 없습니다. _(진행 중 프로젝트 ' + g.srcs.length + '개 — AI 호출 0회)_';
        var tot = function (x) { return x.w + x.ml; }, T1 = R.filter(function (x) { return tot(x) === tot(R[0]); });
        return '📊 ' + lab + '(' + f(a) + '~' + f(b) + ') 마감 업무가 가장 많은 프로젝트: **' + T1.slice(0, 4).map(function (x) { return x.f; }).join(', ') + (T1.length > 4 ? ' 외 ' + (T1.length - 4) : '') + '** — ' + tot(R[0]) + '건\n\n| 프로젝트 | 합계 | 계획한 업무 | 메일 업무 | 업무 |\n|---|---|---|---|---|\n' + R.slice(0, 15).map(function (x) { return '| ' + [x.f, tot(x), x.w, x.ml, x.nm.slice(0, 3).join(', ') + (x.nm.length > 3 ? ' 외 ' + (x.nm.length - 3) : '')].map(function (v) { return String(v).replace(/\|/g, '/'); }).join(' | ') + ' |'; }).join('\n') + (R.length > 15 ? '\n\n외 ' + (R.length - 15) + '개 프로젝트' : '') + '\n\n_(진행 중 프로젝트 ' + g.srcs.length + '개의 간트 완료일, 끝난 업무 제외 — AI 호출 0회)_';
    };
    window._qaJiraByProj = async function (q) {
        if (window._jiraEnsureLogin) { var lg = await window._jiraEnsureLogin(function () {}); if (lg && lg.ok === false) return null; }
        var P = /지난\s*달/.test(q) ? ['지난달', 'F >= startOfMonth(-1) AND F < startOfMonth()'] : /이번\s*달/.test(q) ? ['이번 달', 'F >= startOfMonth()'] : /지난\s*주/.test(q) ? ['지난주', 'F >= startOfWeek(-1w) AND F < startOfWeek()'] : /이번\s*주/.test(q) ? ['이번 주', 'F >= startOfWeek()'] : ['올해', 'F >= startOfYear()'], cl = /닫힌|해결된|닫은/.test(q), up = /바뀐|수정/.test(q), B = 'http://127.0.0.1:5000/jira', nm = {};
        var d; try { d = await (await fetch(B + '/search?maxResults=100&jql=' + encodeURIComponent(P[1].replace(/F /g, (cl ? 'resolved' : up ? 'updated' : 'created') + ' ') + ' ORDER BY created DESC'))).json(); } catch (e) { return null; }
        if (!d || !Array.isArray(d.issues)) return null;
        try { var pl = await (await fetch(B + '/projects')).json(); (pl.projects || []).forEach(function (p) { nm[p.key] = p.name; }); } catch (e) { /* 이름 없이 */ }
        var G = {}, open = 0; d.issues.forEach(function (x) { var k = String(x.key).split('-')[0]; (G[k] = G[k] || []).push(x); if (!x.resolution && !/닫힘|해결|완료|closed|resolved/i.test(String(x.status || ''))) open++; });
        var K = Object.keys(G).sort(function (x, z) { return G[z].length - G[x].length || (x < z ? -1 : 1); }), tot = +d.total || d.issues.length;
        return '🪐 JIRA ' + P[0] + ' ' + (cl ? '해결된' : up ? '바뀐' : '새로 만든') + ' 이슈 **' + tot + '건** — 프로젝트 ' + K.length + '곳' + (tot > d.issues.length ? ' (최근 ' + d.issues.length + '건만 나눴습니다)' : '') + ' · 아직 열린 것 ' + open + '건\n\n| 프로젝트 | 건수 | 이슈 |\n|---|---|---|\n' + K.slice(0, 30).map(function (k) { return '| ' + String(nm[k] ? nm[k] + ' (' + k + ')' : k).replace(/\|/g, '/') + ' | ' + G[k].length + ' | ' + G[k].slice(0, 6).map(function (x) { return x.key + ' ' + String(x.summary || '').replace(/\|/g, '/').slice(0, 30); }).join(', ') + (G[k].length > 6 ? ' 외 ' + (G[k].length - 6) : '') + ' |'; }).join('\n') + '\n\n_(회사 JIRA 전체입니다 — AI 호출 0회)_';
    };
    var custOf = function (e) { var c = String(e.customer || '').split('>')[0].trim(), f = String(e.file_name || ''); return (c || (/_/.test(f) ? f.split('_')[0] : '')).toUpperCase(); };
    window._qaCustIn = async function (q) {      // 질문에 홀로 적힌 고객사 이름(뒤에 모델 이름이 바로 붙으면 프로젝트 얘기라 뺀다)
        var idx = []; try { idx = window._msLoadProjectIndex ? (await window._msLoadProjectIndex()) || [] : []; } catch (e) { idx = []; }
        var S = {}; idx.forEach(function (e) { var c = custOf(e); if (c.length >= 2 && c !== 'KORTEK') S[c] = 1; });
        return Object.keys(S).filter(function (c) { return new RegExp('(^|[^A-Z0-9])' + c.replace(/[^A-Z0-9가-힣]/g, '\\$&') + '\\s*(이랑|랑|하고|와|과|은|는|이|가|의|,|vs|프로젝트|고객|중|이슈|업무|지연|막힌|비교|$)', 'i').test(q); });
    };
    window._qaCustCompare = async function (q) {
        var C = await window._qaCustIn(q); if (C.length < 2) return /지연|밀린|늦/.test(q) ? await window._qaCmpLate(q) : null; var g = await window._qaSourcesFor('모든 프로젝트 업무'), idx = (await window._msLoadProjectIndex()) || [], n = new Date(), t0 = +new Date(n.getFullYear(), n.getMonth(), n.getDate()), of = {};
        idx.forEach(function (e) { of[String(e.file_name || '').replace(/\.json$/i, '')] = custOf(e); });
        var R = C.map(function (c) { var o = { c: c, p: 0, n: 0, late: 0, blk: 0, dec: 0, done: 0, top: '', tn: -1 };
            (g.srcs || []).forEach(function (s) { if (of[s.file] !== c) return; o.p++; var ci = s.ci || {}, l0 = 0; s.gd.forEach(function (r, i) { if (!Array.isArray(r)) return; var nx = s.gd[i + 1]; if (nx && +nx._level > +r._level) return; o.n++; var st = String(ci.status >= 0 ? r[ci.status] : ''); if (st === '완료') { o.done++; return; } if (st === '지연' || st === '보류') o.blk++; if (st === '대기') o.dec++; if (window._ganttIsOverdue && window._ganttIsOverdue(r, ci, t0)) { o.late++; l0++; } }); if (l0 > o.tn) { o.tn = l0; o.top = s.file; } });
            return o; }).filter(function (o) { return o.p; });
        if (R.length < 2) return null;
        return '⚖️ 고객사 비교 — ' + R.map(function (o) { return o.c; }).join(' · ') + ' (진행 중 프로젝트)\n\n| 고객사 | 프로젝트 | 업무 | 막힌 일 | 결정·요청 | 지연 | 프로젝트당 지연 | 지연이 가장 많은 프로젝트 |\n|---|---|---|---|---|---|---|---|\n' + R.map(function (o) { return '| ' + [o.c, o.p, o.n, o.blk, o.dec, o.late, (o.late / o.p).toFixed(1), o.tn > 0 ? o.top + ' (' + o.tn + ')' : '-'].join(' | ') + ' |'; }).join('\n') + '\n\n_(간트 칸을 센 것입니다. JIRA 이슈 수는 여기 안 들어 있습니다 — "이번 달 JIRA 이슈 프로젝트별로". AI 호출 0회)_';
    };
    window._qaWorkDays = async function (q) {
        var n = new Date(), y = n.getFullYear(), t0 = new Date(y, n.getMonth(), n.getDate()), a = t0, b, lab, m;
        if ((m = /(\d{1,2})\s*(월|\/)\s*(\d{1,2})\s*일?\s*까지/.exec(q))) { b = new Date(y, m[1] - 1, +m[3]); if (b < t0) b = new Date(y + 1, m[1] - 1, +m[3]); lab = m[1] + '/' + m[3] + ' 까지'; }
        else if (/다음\s*달/.test(q)) { a = new Date(y, n.getMonth() + 1, 1); b = new Date(y, n.getMonth() + 2, 0); lab = '다음 달(' + (a.getMonth() + 1) + '월)'; }
        else if (/이번\s*달/.test(q)) { b = new Date(y, n.getMonth() + 1, 0); lab = '이번 달 남은'; }
        else if ((m = /(내년\s*)?(\d{1,2})\s*월/.exec(q))) { var yy = m[1] || +m[2] < n.getMonth() + 1 ? y + 1 : y; a = new Date(yy, m[2] - 1, 1); b = new Date(yy, +m[2], 0); lab = yy + '년 ' + m[2] + '월'; if (a < t0 && b >= t0) a = t0; }
        else if (/올해|금년|연말/.test(q)) { b = new Date(y, 11, 31); lab = '올해 남은'; } else return null;
        var W = ['일', '월', '화', '수', '목', '금', '토'], f = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }, cnt = 0, hol = [], K = window.KOR_HOLIDAYS || [], years = K.some(function (h) { return String(h).slice(0, 4) === String(b.getFullYear()); });
        for (var d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) { var w = d.getDay(); if (w === 0 || w === 6) continue; if (window.isHoliday ? window.isHoliday(f(d)) : K.indexOf(f(d)) >= 0) { hol.push((d.getMonth() + 1) + '/' + d.getDate() + '(' + W[w] + ')'); continue; } cnt++; }
        var tdW = +a === +t0 && t0.getDay() % 6 !== 0 && !(window.isHoliday && window.isHoliday(f(t0)));
        return '📅 ' + lab + ' 근무일: **' + cnt + '일**' + (tdW ? ' (오늘 ' + (t0.getMonth() + 1) + '/' + t0.getDate() + '(' + W[t0.getDay()] + ') 포함 — 내일부터면 ' + (cnt - 1) + '일)' : '') + '\n- 기간: ' + f(a) + ' ~ ' + f(b) + '\n- 뺀 것: 주말' + (hol.length ? ', 휴일 ' + hol.join('·') : ', 평일 휴일 없음') + (years ? '' : '\n- ⚠️ ' + b.getFullYear() + '년 공휴일은 앱에 없어 주말만 뺐습니다.') + '\n\n_(앱 휴일표(캘린더 ▸ 휴일 등록)로 센 것이라, 회사 공동연차는 거기 등록돼 있어야 빠집니다 — AI 호출 0회)_';
    };
    window._qaProjCount = async function (q) {
        var idx = []; try { idx = window._msLoadProjectIndex ? (await window._msLoadProjectIndex()) || [] : []; } catch (e) { idx = []; } if (!idx.length) return null;
        var my = String((window.projectMeta || {}).팀 || (window.projectMeta || {}).개발팀 || '').trim(), team = /우리\s*팀|내\s*팀/.test(q) ? my : '', by = /PM|담당자/.test(q.match(/(고객사?|PM|담당자|팀)\s*별/)[0]) ? 'PM' : /팀\s*별/.test(q.match(/(고객사?|PM|담당자|팀)\s*별/)[0]) ? '팀' : '고객사', sf = {}, G = {};
        var L = idx.filter(function (e) { var k = e.team + '/' + e.file_name; if (sf[k]) return false; sf[k] = 1; return (/완료/.test(q) || !(e.completed === true || String(e.completed) === 'true')) && (!team || String(e.team || '') === team); });
        L.forEach(function (e) { var fn = String(e.file_name || '').replace(/\.json$/i, ''), c = String(e.customer || '').split('>')[0].trim(), k = by === 'PM' ? (e.assignee || '(PM 안 적힘)') : by === '팀' ? (e.team || '(팀 없음)') : (c || (/_/.test(fn) ? fn.split('_')[0] : '(고객사 안 적힘)')).toUpperCase(); (G[k] = G[k] || []).push(fn); });
        var K = Object.keys(G).sort(function (a, b) { return G[b].length - G[a].length || (a < b ? -1 : 1); });
        return '🏢 ' + (team ? team + ' ' : '') + (/완료/.test(q) ? '' : '진행 중 ') + '프로젝트 **' + L.length + '개** — ' + by + '별 ' + K.length + '곳\n\n| ' + by + ' | 개수 | 프로젝트 |\n|---|---|---|\n' + K.map(function (k) { return '| ' + k.replace(/\|/g, '/') + ' | ' + G[k].length + ' | ' + G[k].slice(0, 12).join(', ').replace(/\|/g, '/') + (G[k].length > 12 ? ' 외 ' + (G[k].length - 12) : '') + ' |'; }).join('\n') + '\n\n_(프로젝트 목록의 ' + by + ' 칸 그대로' + (by === '고객사' ? ', 비어 있으면 파일 이름 앞부분' : '') + ' — AI 호출 0회)_';
    };
    // 🚨 프로젝트 목록 다음의 "그 중 제일 급한 거" — 그 프로젝트들의 지연·막힌 일·가까운 마감을 세어 견준다
    window._qaProjUrgent = async function () {
        var la = lastAnswer(), a = la ? String(la.text || '') : '';
        var hd = (a.match(/^\|.*\|\s*마감\s*\|.*$/m) || [])[0];
        if (hd && !/^🗂|^🏁/.test(a)) {      // 업무 표 — 마감이 가장 오래 지난(없으면 가장 가까운) 줄
            var H = hd.split('|').slice(1, -1).map(function (x) { return x.trim(); }), iM = H.indexOf('마감'), iN = H.indexOf('업무'), iP = H.indexOf('프로젝트'), iG = H.indexOf('#G'), n1 = new Date(), t1 = +new Date(n1.getFullYear(), n1.getMonth(), n1.getDate());
            var RR = a.split('\n').filter(function (l) { return /^\|/.test(l) && l !== hd && !/^\|\s*-/.test(l); }).map(function (l) { var c = l.split('|').slice(1, -1).map(function (x) { return x.replace(/\*\*|📧/g, '').trim(); }), m = /(?:(20\d\d|\d\d)[\-.])?(\d{1,2})[\/\-.](\d{1,2})/.exec(c[iM] || ''); if (!m) return null; var y = m[1] ? +(m[1].length === 2 ? '20' + m[1] : m[1]) : n1.getFullYear(), t = +new Date(y, m[2] - 1, +m[3]); if (!m[1] && t < t1 - 200 * 864e5) t = +new Date(y + 1, m[2] - 1, +m[3]); return { c: c, t: t }; }).filter(Boolean).sort(function (x, y) { return x.t - y.t; });
            if (iN >= 0 && RR.length) { var dd = Math.round((RR[0].t - t1) / 864e5), tie = RR.filter(function (x) { return x.t === RR[0].t; }); return '🚨 앞 표 ' + RR.length + '건 중 마감이 가장 급한 것: ' + (tie.length > 1 ? '같은 날 ' + tie.length + '건' : '') + '\n' + tie.slice(0, 5).map(function (x) { return '- **' + (iG >= 0 && /#G\d/.test(x.c[iG]) ? x.c[iG] + ' ' : '') + x.c[iN] + '**' + (iP >= 0 ? ' — ' + x.c[iP] : '') + ' · 마감 ' + x.c[iM]; }).join('\n') + '\n\n' + (dd < 0 ? '마감이 ' + (-dd) + '일 지났습니다.' : dd === 0 ? '오늘이 마감입니다.' : '마감까지 ' + dd + '일 남았습니다.') + '\n\n_(앞 표의 마감일만 본 것입니다 — AI 호출 0회)_'; }
        }
        if (/^🏁/.test(a) && /\| 단계 \|/.test(a)) {
            var ml = a.split('\n').filter(function (l) { return /^\|/.test(l) && /지연\s*\d+일|▶/.test(l); }).map(function (l) { return l.split('|').slice(1, -1).map(function (x) { return x.replace(/\*\*|▶/g, '').trim(); }); });
            if (ml.length) { var lt = ml.filter(function (c) { return /지연/.test(c[3]); }), k = lt.length ? lt[lt.length - 1] : ml[0]; return '🚨 ' + (a.split('\n')[0].replace(/^🏁\s*/, '')) + ' 에서 가장 급한 단계: **' + k[0] + '** (계획 ' + k[1] + ', ' + k[3].trim() + ')' + (lt.length > 1 ? '\n- 계획일이 지났는데 실적이 안 적힌 단계가 ' + lt.length + '개입니다: ' + lt.map(function (c) { return c[0]; }).join(' → ') : '') + '\n\n_(앞 답의 표에서 — 이미 끝난 단계라면 실적 날짜를 적으면 빠집니다. AI 호출 0회)_'; }
        }
        if (!/^🗂 \*\*.+맡은 진행 중 프로젝트/.test(a)) return null;
        var fs = a.split('\n').filter(function (l) { return /^\| (?!프로젝트|-)/.test(l); }).map(function (l) { return l.split('|')[1].trim(); }), g = await window._qaSourcesFor('모든 프로젝트 업무'), now = new Date(), t0 = +new Date(now.getFullYear(), now.getMonth(), now.getDate());
        var ts = function (v) { var m = /(20\d\d)\D(\d{1,2})\D(\d{1,2})/.exec(String(v || '')); return m ? +new Date(+m[1], m[2] - 1, +m[3]) : 0; };
        var R = (g && g.srcs || []).filter(function (s) { return s && s.gd && fs.indexOf(String(s.file || '').replace(/\.json$/i, '').replace(/\|/g, '/')) >= 0; }).map(function (s) {
            var c = s.ci || {}, late = 0, blk = 0, dec = 0, soon = 0;
            s.gd.forEach(function (r, i) { if (!Array.isArray(r)) return; var nx = s.gd[i + 1]; if (nx && +nx._level > +r._level) return; var st = String(c.status >= 0 ? r[c.status] : ''); if (st === '완료') return; if (window._ganttIsOverdue && window._ganttIsOverdue(r, c, t0)) late++; if (st === '지연' || st === '보류') blk++; if (st === '대기') dec++; var d = ts(r[c.plan]); if (d >= t0 && d <= t0 + 7 * 86400000) soon++; });
            return { f: String(s.file || '').replace(/\.json$/i, ''), late: late, blk: blk, dec: dec, soon: soon }; });
        if (R.length < 2) return null;
        R.sort(function (x, y) { return y.blk - x.blk || y.late - x.late || y.soon - x.soon; });
        return '🚨 앞 목록 ' + fs.length + '개 중 ' + R.length + '개를 견줬습니다 — 막힌 일, 그다음 지연 업무가 많은 순입니다.\n\n| 프로젝트 | 막힌 일 | 지연 | 7일 안 마감 | 결정·요청 |\n|---|---|---|---|---|\n' + R.slice(0, 15).map(function (x) { return '| ' + x.f.replace(/\|/g, '/') + ' | ' + x.blk + ' | ' + x.late + ' | ' + x.soon + ' | ' + x.dec + ' |'; }).join('\n') + '\n\n_(간트 칸을 센 것입니다. 끝난 업무를 닫지 않은 프로젝트는 지연이 많게 나옵니다 — AI 호출 0회)_';
    };
    // ⚖️ "STELLAR32 랑 AMUSNET 55J 비교" — 이름 찾기가 낱말이 더 많이 맞은 하나만 골라 STELLAR32 가 빠졌다(2026-12-15 실측) → 잇는 말로 나눠 따로 찾는다
    (function () {
        var o = window._qaProjMentioned; if (typeof o !== 'function' || o._split) return;
        var w = async function (q) {
            // 파일 이름을 그대로 적었으면(제안 칩이 그렇게 적는다) 그게 답이다 — "KGI_75.0" 을 못 알아봤다(2026-12-15 실측)
            var all = [], left = ' ' + String(q || '').toLowerCase() + ' ', full = []; try { all = (await window._msLoadProjectIndex()) || []; } catch (e) { all = []; }
            all.map(function (e) { return { e: e, n: String(e.file_name || '').toLowerCase().replace(/\.json$/, '').trim() }; }).filter(function (x) { return x.n.length >= 6 && /[_.\s]/.test(x.n); }).sort(function (a, b) { return b.n.length - a.n.length; }).forEach(function (x) {
                var i = left.indexOf(x.n); if (i < 0 || /[a-z0-9가-힣]/.test(left.charAt(i - 1)) || /[a-z0-9]/.test(left.charAt(i + x.n.length))) return; full.push(x.e); left = left.split(x.n).join(' ');
            });
            if (full.length) return { entries: full, more: 0 };
            var r = await o.apply(this, arguments);
            // 고객사 이름만 적은 질문("KGI 고객이 요구한 거") — 못 알아보면 열린 프로젝트(STELLAR32) 내용으로 답했다(2026-12-16 실측). 그 고객사의 진행 중 프로젝트가 넷 이하일 때만
            if (!(r && r.entries && r.entries.length)) {
                var tk = (String(q || '').match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).map(function (x) { return x.toUpperCase(); });
                var ce = tk.length ? all.filter(function (e) { return !e.completed && tk.indexOf(String(e.customer || String(e.file_name || '').split(/[_\s]/)[0]).split('>')[0].trim().toUpperCase()) >= 0; }) : [];
                if (ce.length && ce.length <= 4) return { entries: ce, more: 0 };
                // "OBSIDIAN55" 처럼 모델과 인치를 붙여 적은 것 — 파일 이름에 둘 다 있는 프로젝트가 하나일 때만
                var an = /([A-Za-z]{4,})[\s\-]?(\d{2})(?!\d)/.exec(String(q || '')), ae = an ? all.filter(function (e) { var f = ' ' + String(e.file_name || '').replace(/\.json$/i, '').replace(/[_\s]+/g, ' ').toUpperCase() + ' '; return !e.completed && f.indexOf(' ' + an[1].toUpperCase() + ' ') >= 0 && new RegExp(' 0?' + an[2] + '(\\.0)? ').test(f); }) : [];
                if (ae.length === 1) return { entries: ae, more: 0 };
            }
            var P = String(q || '').split(/(?:이랑|랑|하고|와|과|\bvs\.?|,|&)\s+/i);
            if (P.length < 2 || P.length > 5 || !/비교|차이|둘|각각|vs|견줘|(이랑|랑|하고|와|과)\s/i.test(q)) return r;
            var E = [], seen = {};
            for (var i = 0; i < P.length; i++) { var x = P[i].trim().length >= 2 ? await o.call(this, P[i]) : null;
                if (P[i].trim().length >= 2) {      // 이름이 똑같은 파일이 있으면 그게 이긴다 — "LNW 32" 가 STELLAR32 로 잡혔다 — 파일 이름이 그 말로 시작하고 그 뒤에 아무것도 없는 것(LNW_32.0)
                    var nz = function (v) { return String(v || '').toLowerCase().replace(/\.json$/, '').replace(/\.0\b/g, '').replace(/[^a-z0-9가-힣.]+/g, ' ').trim(); }, p0 = nz(P[i]), ix = []; try { ix = (await window._msLoadProjectIndex()) || []; } catch (e) { ix = []; }
                    var ex = ix.filter(function (e) { var f = nz(e.file_name); return f && (p0 === f || p0.indexOf(f + ' ') === 0); }).sort(function (a, b) { return String(b.file_name).length - String(a.file_name).length; });
                    if (ex.length) x = { entries: [ex[0]], more: 0 };
                }
                if (x && x.entries && x.entries.length <= 2) x.entries.forEach(function (e) { var k = e.drive_file_id || e.file_name; if (!seen[k]) { seen[k] = 1; E.push(e); } }); }
            return E.length >= 2 && E.length > ((r && r.entries) || []).length ? { entries: E, more: 0 } : r;
        };
        w._split = 1; Object.keys(o).forEach(function (k) { w[k] = o[k]; }); window._qaProjMentioned = w;
    })();
    window._qaPersonMention = async function (nm, blocked) {
        var idx = []; try { idx = window._msLoadProjectIndex ? (await window._msLoadProjectIndex()) || [] : []; } catch (e) { idx = []; }
        var isM = function (e) { return (e.members || []).some(function (m) { return String(m).indexOf(nm) >= 0; }); }, isP = function (e) { return String(e.assignee || '').indexOf(nm) >= 0; };
        if (!blocked) {      // PM·멤버로 적힌 진행 중 프로젝트 — 목록(색인) 그대로
            var act = idx.filter(function (e) { return !(e.completed === true || String(e.completed) === 'true') && (isP(e) || isM(e)); }).sort(function (a, b) { return (isP(b) ? 1 : 0) - (isP(a) ? 1 : 0) || (String(a.updated_at || '') < String(b.updated_at || '') ? 1 : -1); });
            var sf = {}; act = act.filter(function (e) { var k = e.team + '/' + e.file_name; if (sf[k]) return false; sf[k] = 1; return true; });
            if (act.length) { var np = act.filter(isP).length; return '🗂 **' + nm + '** 님이 맡은 진행 중 프로젝트 **' + act.length + '개** (PM ' + np + ' · 멤버 ' + (act.length - np) + ')\n\n| 프로젝트 | 역할 | PM | 팀 |\n|---|---|---|---|\n' + act.slice(0, 40).map(function (e) { return '| ' + String(e.file_name || '').replace(/\.json$/i, '').replace(/\|/g, '/') + ' | ' + (isP(e) ? 'PM' : '멤버') + ' | ' + (e.assignee || '-') + ' | ' + (e.team || '-') + ' |'; }).join('\n') + '\n\n_(프로젝트 개요의 PM·멤버 칸 그대로 — AI 호출 0회)_'; }
        }
        if (!idx.length || idx.some(function (e) { return !(e.completed === true || String(e.completed) === 'true') && (String(e.assignee || '').indexOf(nm) >= 0 || (e.members || []).some(function (m) { return String(m).indexOf(nm) >= 0; })); })) return null;      // 멤버면 원래 길
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), SS = (g && g.srcs || []).filter(function (s) { return s && s.gd; }), pj = {}, B = [], now = Date.now();
        SS.forEach(function (s) { var c = s.ci || {}; s.gd.forEach(function (r) {
            if (!Array.isArray(r)) return; var ct = c.content >= 0 ? String(r[c.content] || '') : '', td = (/\[To do\]\s*([^\n]+)/i.exec(ct) || [])[1] || '', pb = (/\[문제점\]\s*([^\n]+)/.exec(ct) || [])[1] || '';
            if (td.indexOf(nm) < 0) return; var f = s.file || s.label, d = String((r._mailRaw && r._mailRaw.date) || r[c.start] || '').slice(0, 10), x = pj[f] = pj[f] || { n: 0, d: '' }; x.n++; if (d > x.d) x.d = d;
            if (pb && String(c.status >= 0 ? r[c.status] : '') !== '완료' && now - (+new Date(d) || 0) < 45 * 86400000) B.push({ f: f, d: d, pb: pb, td: td, nm: String([r._origT4, r._origT3, r._origT2, r._origT1].filter(function (y) { return y && String(y).trim(); })[0] || '').replace(/\s*＊AI📧\s*$/, '').trim() }); }); });
        var cell = function (v, n) { return String(v || '').replace(/[|\s]+/g, ' ').trim().slice(0, n); }, ab = window._addrFindByName(nm) || {}, hd = nm + (ab.dept ? '(' + ab.dept + ')' : ''), K = Object.keys(pj).sort(function (a, b) { return pj[a].d < pj[b].d ? 1 : -1; });
        if (blocked) {
            var sn = {}; B = B.filter(function (b) { var k = b.nm + b.d + b.pb; if (sn[k]) return false; sn[k] = 1; return true; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; });
            return '🚧 **' + hd + '** 님은 프로젝트 멤버로 적혀 있지 않아, 할 일에 이름이 적혀 있고 문제점이 있는 업무를 찾았습니다 — 최근 45일 **' + B.length + '건** (진행 중 프로젝트 ' + SS.length + '개)' + (B.length ? '\n\n| 날짜 | 업무 | 프로젝트 | 문제점 | 할 일 |\n|---|---|---|---|---|\n' + B.slice(0, 12).map(function (b) { return '| ' + b.d.slice(5).replace('-', '/') + ' | ' + cell(b.nm, 40) + ' | ' + cell(b.f, 30) + ' | ' + cell(b.pb, 90) + ' | ' + cell(b.td, 90) + ' |'; }).join('\n') + (B.length > 12 ? '\n\n외 ' + (B.length - 12) + '건' : '') : '') + '\n\n_(메일에서 들어온 업무 그대로 — 이미 풀린 것도 닫지 않았으면 나옵니다. AI 호출 0회)_';
        }
        return '🗂 **' + hd + '** 님이 PM·멤버로 적힌 진행 중 프로젝트는 없습니다.' + (K.length ? ' 대신 할 일에 이름이 적힌 프로젝트 **' + K.length + '개**:\n\n| 프로젝트 | 이름이 적힌 업무 | 가장 최근 |\n|---|---|---|\n' + K.slice(0, 20).map(function (k) { return '| ' + cell(k, 50) + ' | ' + pj[k].n + '건 | ' + pj[k].d + ' |'; }).join('\n') + (K.length > 20 ? '\n\n외 ' + (K.length - 20) + '개' : '') : '') + '\n\n_(프로젝트 목록과 간트 할 일에서 — AI 호출 0회)_';
    };
    window.QA_JIRA_PRIORITY = window.QA_JIRA_PRIORITY || [['블로커', 'blocker'], ['크리티컬', 'critical'], ['주요', '메이저', 'major'], ['minor', '마이너'], ['trivial', '사소'], ['comments']];   // 높은 것부터(JIRA 실측 이름)
    window._qaIssuesNow = async function () {
        var la = lastAnswer(), ks = ((la && String(la.text || '').match(/\b[A-Z]{3,}-\d+\b/g)) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 20); if (ks.length < 2) return null;
        var d = await (await fetch('http://127.0.0.1:5000/jira/search?maxResults=50&jql=' + encodeURIComponent('key in (' + ks.join(',') + ')'))).json(); if (!d || !Array.isArray(d.issues) || !d.issues.length) return null;
        return '🪐 앞 답에 나온 이슈 ' + d.issues.length + '건의 지금 상태입니다.\n\n| 이슈 | 제목 | 상태 | 담당 | 마지막 수정 |\n|---|---|---|---|---|\n' + d.issues.map(function (x) { return '| ' + [x.key, x.summary, x.status + (x.resolution ? ' (' + x.resolution + ')' : ''), x.assignee || '-', String(x.updated || '').slice(0, 10)].map(function (v) { return String(v || '').replace(/\|/g, '/'); }).join(' | ') + ' |'; }).join('\n') + '\n\n하나만 자세히 보려면 "' + d.issues[0].key + ' 자세히" 처럼 번호로 물어 주세요.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    window._qaJiraUrgent = async function () {
        var la = lastAnswer(), a = la ? String(la.text || '') : '';
        var ks = (a.match(/^\|\s*\**([A-Z]{3,}-\d+)/gm) || []).map(function (x) { return x.replace(/[|*\s]/g, ''); }).filter(function (x, j, r) { return r.indexOf(x) === j; }); if (ks.length < 2) return null;
        var d = await (await fetch('http://127.0.0.1:5000/jira/search?maxResults=50&jql=' + encodeURIComponent('key in (' + ks.slice(0, 50).join(',') + ')'))).json(); if (!d || !Array.isArray(d.issues)) return null;
        var rk = function (p) { var s = String(p || '').toLowerCase(), k = window.QA_JIRA_PRIORITY.findIndex(function (g) { return g.indexOf(s) >= 0; }); return k < 0 ? 99 : k; }, op = d.issues.filter(function (x) { return !x.resolution && !/닫힘|해결/.test(x.status || ''); }); if (!op.length) return '🚨 앞 목록의 이슈는 모두 닫혀 있습니다.\n\n_(AI 호출 0회)_';
        op.sort(function (x, y) { return rk(x.priority) - rk(y.priority) || (String(x.created) < String(y.created) ? -1 : 1); });
        var same = op.filter(function (x) { return rk(x.priority) === rk(op[0].priority); });
        return '🚨 앞 목록의 열린 이슈 ' + op.length + '건 중 JIRA 우선순위가 가장 높은 것은 **' + (op[0].priority || '없음') + '** ' + same.length + '건입니다' + (same.length > 1 ? '(먼저 만든 것부터)' : '') + '.\n\n| 이슈 | 제목 | 우선순위 | 담당 | 만든 날 |\n|---|---|---|---|---|\n' + same.slice(0, 10).map(function (x) { return '| ' + x.key + ' | ' + String(x.summary || '').replace(/\|/g, '/') + ' | ' + (x.priority || '-') + ' | ' + (x.assignee || '-') + ' | ' + String(x.created || '').slice(0, 10) + ' |'; }).join('\n') + '\n\n_(JIRA 우선순위 칸만 본 것이고 납기는 안 봤습니다 — AI 호출 0회)_';
    };
    window._qaPersonPlan = async function (nm, per) {
        if (!window._qaSourcesFor) return null;
        var n = new Date(), DAY = 86400000, t0 = +new Date(n.getFullYear(), n.getMonth(), n.getDate()), mon = t0 - ((n.getDay() + 6) % 7) * DAY;
        var rg = per === '오늘' ? [t0, t0] : per === '내일' ? [t0 + DAY, t0 + DAY] : per === '이번달' ? [+new Date(n.getFullYear(), n.getMonth(), 1), +new Date(n.getFullYear(), n.getMonth() + 1, 0)] : per === '다음주' ? [mon + 7 * DAY, mon + 13 * DAY] : [mon, mon + 6 * DAY];
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), SS = (g && g.srcs || []).filter(function (s) { return s && s.gd; }), A = [], M = [], ts = function (v) { var m = /(20\d\d)\D(\d{1,2})\D(\d{1,2})/.exec(String(v || '')); return m ? +new Date(+m[1], m[2] - 1, +m[3]) : 0; };
        SS.forEach(function (s) { var c = s.ci || {}; s.gd.forEach(function (r, i) {
            if (!Array.isArray(r)) return; var nx = s.gd[i + 1]; if (nx && +nx._level > +r._level) return;                  // 묶음 줄은 뺀다
            var a = ts(r[c.start]), b = ts(r[c.plan]) || a; a = a || b; if (!a || b < rg[0] || a > rg[1]) return;
            if (String(c.status >= 0 ? r[c.status] : '') === '완료') return;
            var name = String([r._origT4, r._origT3, r._origT2, r._origT1].filter(function (x) { return x && String(x).trim(); })[0] || r[c.wbs] || '').replace(/\s*＊AI📧\s*$/, '').trim(), ct = c.content >= 0 ? String(r[c.content] || '') : '', td = (/\[To do\]\s*([^\n]+)/i.exec(ct) || [])[1] || '';
            var who = r._담당구분 && window._dailyCatAssignee ? String(window._dailyCatAssignee(r._담당구분, s.meta || {}, s.members3 || []) || '') : '', o = { f: s.file || s.label, name: name, a: a, b: b, td: td };
            if (who.indexOf(nm) >= 0 || String(r._담당구분 || '').indexOf(nm) >= 0) A.push(o); else if (td.indexOf(nm) >= 0) M.push(o); }); });
        var md = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); }, by = function (x, y) { return x.b - y.b; }, row = function (o) { return '| ' + o.name.replace(/\|/g, '/').slice(0, 50) + ' | ' + md(o.a) + '~' + md(o.b) + ' | ' + String(o.f).slice(0, 32) + ' | ' + o.td.replace(/[|\s]+/g, ' ').slice(0, 110) + ' |'; };
        var lab = { '이번주': '이번 주', '다음주': '다음 주', '이번달': '이번 달' }[per] || per, H = '\n\n| 업무 | 기간 | 프로젝트 | 할 일 |\n|---|---|---|---|\n', t = '🗓 **' + nm + ' ' + lab + '(' + md(rg[0]) + (rg[0] === rg[1] ? '' : '~' + md(rg[1])) + ')** — 담당 업무 ' + A.length + '건 · 할 일에 이름이 적힌 업무 ' + M.length + '건 (진행 중 프로젝트 ' + SS.length + '개에서)';
        if (A.length) t += '\n\n**담당 업무**' + H + A.sort(by).slice(0, 20).map(row).join('\n') + (A.length > 20 ? '\n\n외 ' + (A.length - 20) + '건' : '');
        if (M.length) t += '\n\n**할 일에 이름이 적힌 업무**' + H + M.sort(by).slice(0, 15).map(row).join('\n') + (M.length > 15 ? '\n\n외 ' + (M.length - 15) + '건' : '');
        if (!A.length && !M.length) t += '\n\n그 기간에 잡힌 업무가 없습니다. 메일에서 들어온 업무는 보통 받은 날 앞뒤 하루이틀로만 잡혀 있어, 다음 주 일이 있어도 여기 안 나올 수 있습니다.';
        return t + '\n\n_(간트 칸 그대로 — AI 호출 0회. 회의·휴가는 그룹웨어 캘린더를 봐야 합니다: "' + nm + ' 그룹웨어 일정")_';
    };
    /** 없는 이슈 번호를 물었을 때 — 없다고 말하고 그 프로젝트에 있는 번호를 보여 준다(JIRA 가 답을 안 줬으면 null → 원래 길) */
    window._qaJiraNoKey = async function (k) {
        var p = String(k).split('-')[0], d = null; try { d = await (await fetch('http://127.0.0.1:5000/jira/search?maxResults=30&jql=' + encodeURIComponent('project = ' + p + ' ORDER BY key DESC'))).json(); } catch (e) { return null; }
        if (!d || !Array.isArray(d.issues) || !d.issues.length) return null; var I = d.issues; if (I.some(function (x) { return x.key === k; })) return null;
        return '🪐 **' + k + '** 는 JIRA 에 없는 번호입니다(지워졌거나 볼 권한이 없을 수 있습니다). ' + p + ' 에 있는 이슈 ' + (d.total || I.length) + '건 중 최근 것입니다.\n\n| 이슈 | 제목 | 상태 | 담당 |\n|---|---|---|---|\n' + I.slice(0, 12).map(function (x) { return '| ' + x.key + ' | ' + String(x.summary || '').replace(/[|\s]+/g, ' ').slice(0, 70) + ' | ' + (x.status || '') + ' | ' + (x.assignee || '-') + ' |'; }).join('\n');
    };
    window._qaJiraSimilar = async function (q) {
        if (!window._jiraSimTerms || !window._jiraSimGroups) return null;
        if (window._jiraEnsureLogin) { var lg = await window._jiraEnsureLogin(function () {}); if (lg && lg.ok === false) return '🪐 JIRA 에 로그인되어 있지 않아 확인하지 못했습니다 — ' + (lg.message || ''); }
        var B = 'http://127.0.0.1:5000/jira', k = (/\b[A-Z]{3,}-\d+\b/.exec(q) || [])[0], gm = /#G(\d+)/.exec(q), base = '', head = '', mine = k ? k.split('-')[0] : '';
        if (k) { var d0 = await (await fetch(B + '/issue/' + encodeURIComponent(k))).json(), it0 = d0.issue || d0; if (!it0 || !it0.summary) return await window._qaJiraNoKey(k); base = it0.summary; head = '**' + k + ' ' + it0.summary + '**'; }
        else { var row = gdRow(+gm[1]); if (!row) return null; var nm = String([row._origT4, row._origT3, row._origT2, row._origT1].filter(function (x) { return x && String(x).trim(); })[0] || '').replace(/\s*＊AI📧\s*$/, ''), ci = window.colIdx || {}; base = nm + ' ' + ((/\[핵심내용\]\s*([^\n]+)/.exec(String(row[ci.content] || '')) || [])[1] || ''); head = '**#G' + gm[1] + ' ' + nm + '**'; }
        var groups = window._jiraSimGroups(window._jiraSimTerms(base)).filter(function (g) { return g.length > 1 || !/^[a-z0-9]{1,2}$/.test(g[0]); }).slice(0, 10), words = []; if (!groups.length) return null;
        // 증상 말(온도·떨어짐·무라…)을 먼저 — 부품 이름(panel)이 든 최근 50건만 받아 온도 이슈를 놓쳤다(2026-12-15)
        var CP = (window.JIRA_SIMILAR_POLICY || {}).commonParts || [], WK = (window.JIRA_SIMILAR_POLICY || {}).weakAlone || [], weak = function (g) { return g.some(function (w) { return WK.indexOf(w) >= 0; }); }, isPart = function (g) { return g.some(function (w) { return CP.indexOf(w) >= 0; }); }, sym = groups.filter(function (g) { return !isPart(g); });
        if (sym.length) groups = sym.concat(groups.filter(isPart));
        var wg = sym.length ? sym : groups; wg.forEach(function (g) { words.push(g[0]); }); wg.forEach(function (g) { g.slice(1).forEach(function (w) { if (words.indexOf(w) < 0) words.push(w); }); }); words = words.slice(0, 12);
        var pool = [];
        if (gm && !k) { var r = await window._qaRunTool('jira_project_issues', { maxResults: 50 }); pool = (r && r.ok && r.data && r.data.issues) || []; if (!pool.length) return null; }
        else { var d = await (await fetch(B + '/search?maxResults=50&jql=' + encodeURIComponent('project != ' + mine + ' AND (' + words.map(function (w) { return 'text ~ "' + w.replace(/["\\]/g, '') + '*"'; }).join(' OR ') + ') ORDER BY updated DESC'))).json(); if (!d || !Array.isArray(d.issues)) return null; pool = d.issues; }
        var L = pool.map(function (x) { var s = String(x.summary || '').toLowerCase(), m = [], sy = 0; groups.forEach(function (g) { var w = g.filter(function (y) { return /^[a-z0-9\-]{1,4}$/.test(y) ? new RegExp('(^|[^a-z0-9])' + y.replace(/-/g, '\\-') + '([^a-z0-9]|$)').test(s) : s.indexOf(y) >= 0; })[0]; if (w) { m.push(w); if (g.length > 1 && !isPart(g) && !weak(g)) sy = 1; } }); return { x: x, m: m, sy: sy }; });
        // 찾은 것의 3분의 1 넘게 든 말(panel 등)은 어디에나 있는 말이라 반만 친다 — 그 말만 겹친 것은 비슷한 이슈가 아니다
        var df = {}; L.forEach(function (o) { o.m.forEach(function (w) { df[w] = (df[w] || 0) + 1; }); });
        L.forEach(function (o) { o.sc = o.m.reduce(function (s, w) { return s + (CP.indexOf(w) >= 0 ? 0.3 : df[w] > L.length / 3 ? 0.4 : 1); }, 0) + (o.sy ? 0.5 : 0); });
        L = L.filter(function (o) { return o.sc >= (groups.length > 2 ? 1.4 : 1); }).sort(function (a, b) { return b.sc - a.sc || (b.x.resolution ? 1 : 0) - (a.x.resolution ? 1 : 0); });
        var cut = function (s, n) { s = String(s || '').replace(/[|\s]+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
        var t = '🔁 ' + head + (k ? ' 와 비슷한 다른 프로젝트 이슈' : ' 와 이어지는 이 프로젝트 JIRA 이슈') + ': **' + L.length + '건**';
        if (!L.length) t += '\n\n제목에 같은 말(' + groups.map(function (g) { return g[0]; }).join(', ') + ')이 겹치는 이슈를 찾지 못했습니다.';
        else t += '\n\n| 이슈 | 제목 | 상태 | 담당 | 만든 날 | 겹친 말 |\n|---|---|---|---|---|---|\n' + L.slice(0, 10).map(function (o) { return '| ' + o.x.key + ' | ' + cut(o.x.summary, 60) + ' | ' + (o.x.status || '') + (o.x.resolution ? '(' + o.x.resolution + ')' : '') + ' | ' + (o.x.assignee || '-') + ' | ' + String(o.x.created || '').slice(0, 10) + ' | ' + o.m.join(', ') + ' |'; }).join('\n') + (L.length > 10 ? '\n\n외 ' + (L.length - 10) + '건' : '');
        return t + '\n\n_(제목의 낱말이 겹치는지로 찾았습니다 — 같은 원인인지는 열어서 확인해 주세요. AI 호출 0회)_';
    };
    window._qaMailAbout = async function (q) { return await window._qaMailFrom(null, (q.match(/\b\d{6}\b/) || [])[0]); };
    window._qaMailFrom = async function (nm, code) {
        if (!window._qaSourcesFor) return null;
        var g = await window._qaSourcesFor('모든 프로젝트 메일'), SS = (g && g.srcs || []).filter(function (s) { return s && s.gd; }), by = {}, apv = {};
        // 보낸 사람이 영문(David Kim <kimdh@…>)으로 적히는 분이 있어 주소록 메일 주소로도 본다(2026-12-15 실측: 김대환 0통)
        var ab = nm && window._addrFindByName ? window._addrFindByName(nm) : null, em = String(ab && ab.email || '').toLowerCase().trim();
        var isFrom = function (s) { s = String(s || ''); return s.indexOf(nm) >= 0 || (em.indexOf('@') > 0 && s.toLowerCase().indexOf(em) >= 0); };
        SS.forEach(function (s) { var c = s.ci || {}; s.gd.forEach(function (r) {
            var m = Array.isArray(r) && r._mailRaw; if (!m || (code ? ![m.subject, m.body2000, c.content >= 0 ? r[c.content] : ''].some(function (t) { return new RegExp('(^|\\D)' + code + '(\\D|$)').test(String(t || '')); }) : !isFrom(m.sender))) return;
            if (!code && /\/approval\/document\//.test(c.content >= 0 ? String(r[c.content] || '') : '')) { apv[String(m.subject || '')] = 1; return; }      // 결재 문서는 메일 모양으로 들어와도 '보낸 메일' 이 아니다
            var k = String(m.subject || '') + '|' + String(m.date || '').slice(0, 16), x = by[k] = by[k] || { m: m, src: s, pj: [], tk: String([r._origT4, r._origT3, r._origT2, r._origT1].filter(function (y) { return y && String(y).trim(); })[0] || '').replace(/\s*＊AI📧\s*$/, '').trim(), ct: c.content >= 0 ? String(r[c.content] || '') : '' }, f = s.file || s.label;
            if (x.pj.indexOf(f) < 0) x.pj.push(f); }); });
        var L = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return String(a.m.date) < String(b.m.date) ? 1 : -1; });
        if (!L.length && !code) return '📧 **' + nm + '** 님이 보낸 메일이 진행 중 프로젝트 ' + SS.length + '개의 간트 메일 업무에 없습니다(이름' + (em ? '과 주소 ' + em : '') + ' 로 찾음).' + (Object.keys(apv).length ? ' 올린 결재 문서는 ' + Object.keys(apv).length + '건 있습니다.' : '') + '\n\n_(AI 호출 0회. 메일함 전체는 "그룹웨어 최근 메일" 로 물어 주세요.)_';
        if (!L.length) return code ? '📧 **' + code + '** 이(가) 적힌 메일이 진행 중 프로젝트 ' + SS.length + '개의 간트 메일 업무에 없습니다(제목·본문 앞부분·상세내용에서 찾음).\n\n_(AI 호출 0회)_' : null;
        window._qaLastMails = L.slice(0, 8).map(function (x) { return { pj: x.pj[0], tk: x.tk, src: x.src }; });       // "거기서 가장 최근 거 내용" 이 여기서 집는다
        var one = function (t, k) { var m = new RegExp('\\[' + k + '\\]\\s*([^\\n]+)').exec(t); return m ? m[1].trim().slice(0, 200) : ''; };
        return '📧 **' + (code ? code + '** 이(가) 적힌 메일' : nm + '** 님이 보낸 메일') + ' — 간트에 들어온 ' + L.length + '통 중 최근 ' + Math.min(8, L.length) + '통 (진행 중 프로젝트 ' + SS.length + '개)\n\n' + L.slice(0, 8).map(function (x, i) {
            var a = one(x.ct, '핵심내용'), b = one(x.ct, 'To do');
            return (i + 1) + '. **' + (x.m.subject || '') + '** (' + String(x.m.date || '').slice(0, 16).replace('T', ' ') + (code ? ' · ' + String(x.m.sender || '').replace(/\s*<.*$/, '') : '') + ' · ' + x.pj.slice(0, 3).join(', ') + (x.pj.length > 3 ? ' 외 ' + (x.pj.length - 3) : '') + ')' + (a ? '\n   - 핵심: ' + a : '') + (b ? '\n   - 할 일: ' + b : ''); }).join('\n')
            + (Object.keys(apv).length ? '\n\nℹ️ 이 사람이 올린 결재 문서 ' + Object.keys(apv).length + '건은 메일이 아니라 뺐습니다.' : '') + '\n\n_(메일 분석이 간트에 넣은 메일만입니다 — AI 호출 0회. 메일함 전체는 "그룹웨어 최근 메일" 로 물어 주세요.)_';
    };
    window._qaTopicStatus = async function (q, ALL) {
        var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null; if (!men || !window._qaSourcesFor) return null;   // 프로젝트를 안 말했으면 원래 길
        var g = await window._qaSourcesFor(ALL ? '모든 프로젝트 업무' : q), SS = (g && g.srcs || []).filter(function (s) { return s && s.gd; }); if (!SS.length) return null;
        if (ALL) ALL.n = SS.length;
        var lab = ALL ? ALL.lab : SS.map(function (s) { return s.label + ' ' + (s.file || ''); }).join(' ').toLowerCase();
        var ws = (q.match(/[A-Za-z][A-Za-z0-9.\-]+|[가-힣]{2,}/g) || []).map(function (w) { return w.toLowerCase().replace(/(에서|으로|이랑|은|는|이|가|을|를|의|건)$/, ''); }).filter(function (w) {
            return w.length >= 2 && lab.indexOf(w) < 0 && !/^(지금|현재|어떻게|어디까지|됐어|되었|되고|돼|진행|상황|상태|이슈|문제|알려|있어|요즘|최근|그거|프로젝트|업무)/.test(w); });
        if (!ws.length) return null;
        // 한글·영문 같은 뜻(터치=touch, 교체=대체) — "KONAMI 19 터치 교체" 가 'Touch Controller 교체' 를 못 찾고 다른 건을 답했다(2026-12-15). 어휘는 js/70 묶음 + 여기 몇 개
        var SYNS = ((window.JIRA_SIMILAR_POLICY || {}).synonyms || []).concat(window.QA_TOPIC_SYNONYMS || (window.QA_TOPIC_SYNONYMS = [['터치', 'touch', 'tsp'], ['교체', '대체', 'replace'], ['유리', '글라스', 'glass'], ['라벨', 'label'], ['포장', 'packing'], ['샘플', 'sample'], ['펌웨어', 'firmware', 'f/w'], ['인증', 'certification'], ['도면', 'drawing'], ['금형', 'tooling', 'mold'], ['케이블', 'cable'], ['로고', 'logo'], ['배송', '출하', 'shipping']]));
        var hits = [], plain = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); };
        var inHay = function (h, w) { var p = plain(w); if (h.indexOf(p) >= 0) return true; return SYNS.some(function (g) { return g.some(function (x) { return plain(x) === p; }) && g.some(function (x) { return h.indexOf(plain(x)) >= 0; }); }); };
        SS.forEach(function (s) { var c = s.ci || {}; s.gd.forEach(function (r, i) {
            if (!Array.isArray(r)) return;
            var nm = String([r._origT4, r._origT3, r._origT2, r._origT1].filter(function (x) { return x && String(x).trim(); })[0] || r[c.wbs] || '').replace(/\s*＊AI📧\s*$/, '').trim(), ct = c.content >= 0 ? String(r[c.content] || '') : '';
            var body = ct.replace(/\[출처\][\s\S]*$/, ''), hay = plain(nm + ' ' + body + ' ' + (r._mailRaw && r._mailRaw.subject || '')).replace(/계정대체/g, ''), hn = plain(nm).replace(/계정대체/g, ''), nh = ws.filter(function (w) { return inHay(hn, w); }).length, n = ws.filter(function (w) { return inHay(hay, w); }).length;
            if (n) hits.push({ nh: nh, s: s, r: r, i: i, nm: nm, ct: body, n: n, d: String((r._mailRaw && r._mailRaw.date) || r[c.start] || '').slice(0, 16).replace('T', ' '), st: c.status >= 0 ? r[c.status] : '' }); }); });
        // [2026-12-15 실측] "AMUSNET 55J 자석 JIG 지금 어떻게 됐어" — 그 건은 55C 프로젝트에 있었다. 말한 프로젝트에 없으면 다른 프로젝트에서 찾아 그렇다고 말한다
        var other = async function () { return ALL || ws.length < 2 ? null : await window._qaTopicStatus(q, { lab: lab, from: SS.map(function (s) { return s.file || s.label; }).slice(0, 2).join(', ') }); };
        if (!hits.length) return await other();
        var mx = Math.max.apply(null, hits.map(function (h) { return h.n; })); if (ALL && mx < ws.length) return null; if (mx < Math.ceil(ws.length * 0.6)) return await other();     // 절반 넘게 맞는 업무가 없으면 엉뚱한 답이 되니 원래 길로
        var T1 = hits.filter(function (h) { return h.n === mx; }).sort(function (a, b) { return b.nh - a.nh || (a.d < b.d ? 1 : -1); }), seen = {};
        T1 = T1.filter(function (h) { var k = h.s.file + '|' + h.nm + '|' + h.d; if (seen[k]) return false; seen[k] = 1; return true; });
        var part = function (t, k) { var m = new RegExp('\\[' + k + '\\]\\s*([^\\n]*(?:\\n(?!\\s*\\[)[^\\n]*)*)').exec(t); return m ? m[1].replace(/\s+/g, ' ').trim() : ''; }, cut = function (s, n) { return s.length > n ? s.slice(0, n) + '…' : s; };
        var lb = function (v) { return window._ganttStatusLabel && v ? window._ganttStatusLabel(v) : (v || '-'); };
        var miss = ws.filter(function (w) { return !T1.some(function (h) { return inHay(plain(h.nm + ' ' + h.ct + ' ' + (h.r._mailRaw && h.r._mailRaw.subject || '')), w); }); });
        var top = T1.slice(0, 5).map(function (h, k) {
            var o = ['**' + (k + 1) + '. ' + h.nm + '** — ' + (h.d || '날짜 없음') + ' · 상태: ' + lb(h.st) + (h.r._담당구분 ? ' · 담당: ' + h.r._담당구분 : '') + (SS.length > 1 ? ' · ' + (h.s.file || h.s.label) : '')];
            [['핵심내용', '내용'], ['문제점', '막힌 일'], ['대책', '대책'], ['To do', '할 일']].forEach(function (p) { var v = part(h.ct, p[0]); if (v) o.push('- ' + p[1] + ': ' + cut(v, 220)); });
            return o.join('\n');
        });
        return (ALL ? 'ℹ️ ' + ALL.from + ' 에는 "' + ws.join(' ') + '" 업무가 없어, 다른 진행 중 프로젝트 ' + ALL.n + '개에서 찾았습니다.\n\n' : '') + '🔎 **' + (ALL ? T1.map(function (h) { return h.s.file || h.s.label; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 4).join(' / ') : SS.map(function (s) { return s.label; }).slice(0, 3).join(' / ')) + '** — "' + ws.join(' ') + '" 관련 업무 ' + T1.length + '건 (업무 이름에 그 말이 많이 든 것 먼저, 그다음 최근 순)\n\n' + top.join('\n\n') + (T1.length > 5 ? '\n\n외 ' + (T1.length - 5) + '건' : '') + (miss.length ? '\n\nℹ️ "' + miss.join('·') + '" 이(가) 든 업무는 없습니다.' : '')
            + '\n\n_(간트에 들어온 메일·업무 그대로, AI 호출 0회. 상태 칸은 사람이 바꾸지 않으면 \'할 일\' 로 남아 있습니다.)_';
    };
    window._qaBomParts = async function (q) {
        var r = await window._qaRunTool('qa_project_bom', { q: q }), d = r && r.ok && r.data;
        if (d && !d.hits && /저장된\s*BOM\s*이\s*없/.test(String(d.summary || '')) && String(d.summary).length < 400) return '🧩 **' + (/^프로젝트\s+(.+?)\s*에\s*저장된/.exec(d.summary) || ['', '이 프로젝트'])[1] + '** 에는 저장된 BOM 이 없습니다. BOM 탭에서 그 모델을 SAP 조회하면 저장되고, 그때부터 여기서 부품을 찾을 수 있습니다.\n\n_(AI 호출 0회)_';
        if (!d || !d.hits || !d.hits.length || !(d.words || []).length || (d.dropped || []).length) return null;   // 못 찾았거나 모르는 말이 있으면 원래 길로
        var by = {}, K = [];
        d.hits.forEach(function (h) { var c = String(h.r.IDNRK || h.r.OJTXP || '').trim(), n = parseFloat(String(h.r.MENGE || '').replace(/[^0-9.]/g, '')) || 0; if (!by[c]) { by[c] = { r: h.r, u: {}, loc: [] }; K.push(c); } by[c].u[h.u] = (by[c].u[h.u] || 0) + n; if (h.r.EBORT && by[c].loc.indexOf(h.r.EBORT) < 0) by[c].loc.push(h.r.EBORT); });
        var us = Object.keys(d.hits.reduce(function (o, h) { o[h.u] = 1; return o; }, {})), cut = function (s, n) { s = String(s || '').replace(/[|\s]+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
        return '🧩 **' + d.label + '** 저장된 BOM — "' + d.words.join(' ') + '" 부품 **' + K.length + '종**' + (us.length > 1 ? ' (모델 ' + us.join('·') + ')' : ' (모델 ' + us[0] + ')') + '\n\n| 코드 | 내역 | 수량 | 설치지점 | 제조사 | 자재그룹 |\n|---|---|---|---|---|---|\n'
            + K.slice(0, 40).map(function (c) { var x = by[c], v = us.map(function (u) { return x.u[u] || 0; }); return '| ' + c + ' | ' + cut(x.r.OJTXP, 50) + ' | ' + (us.length < 2 || v.every(function (y) { return y === v[0]; }) ? v[0] : us.map(function (u, i) { return u + ' ' + v[i]; }).join(' / ')) + ' ' + (x.r.MMEIN || '') + ' | ' + cut(x.loc.join(', '), 40) + ' | ' + cut(x.r.MFRPN, 24) + ' | ' + cut(x.r.WGBEZ60, 24) + ' |'; }).join('\n')
            + (K.length > 40 ? '\n\n외 ' + (K.length - 40) + '종' : '') + '\n\n_(SAP 에서 받아 둔 BOM(' + (d.hits[0].at || '날짜 모름') + ') 그대로 — AI 호출 0회. 새로 받으려면 BOM 탭에서 조회하세요.)_';
    };
    window._qaStockPrice = async function (q) {
        var codes = (q.match(/\b\d{6}\b/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 3), out = [];
        for (var i = 0; i < codes.length; i++) {
            var get = async function (u, what) { try { var d = await (await fetch('http://127.0.0.1:5000/' + u + codes[i])).json(); return d.ok ? String(d.text || '').trim() : '⚠️ ' + what + ' 조회 실패 — ' + (d.error || d.message || ''); } catch (e) { return '⚠️ ' + what + ' 조회 실패 — ' + (e && e.message || e); } };
            out.push('🏭 **' + codes[i] + '**\n\n**재고**\n' + await get('sap-mard-stock?material=', '재고') + '\n\n**단가**\n' + await get('sap-material-price?material=', '단가'));
        }
        return out.length ? out.join('\n\n---\n\n') + '\n\n_(SAP 에서 그대로 읽었습니다 — AI 호출 0회)_' : null;
    };
    window._qaApprStatus = async function (q) {
        var ws = (q.replace(/결재/g, ' ').match(/[가-힣]{2,}|[A-Za-z0-9.\-]{2,}/g) || []).map(function (w) { return w.replace(/(에서|이랑|랑|은|는|이|가|을|를|의|건)$/, ''); })
            .filter(function (w) { return w.length >= 2 && !/^(어디|어디까지|누가|누구|갔어|갔나|됐어|끝났|진행|상황|상태|지금|알려|문서|들고|있어|현재|중인|중|남은|대기)/.test(w); });
        if (!ws.length) return null;
        if (window._gwEnsureLogin) { var g = await window._gwEnsureLogin(function () {}); if (g && g.ok === false) return '🏢 그룹웨어에 로그인되어 있지 않아 확인하지 못했습니다 — ' + (g.message || ''); }
        var all = {}, B = ['approve', 'draft', 'viewer'];
        for (var i = 0; i < B.length; i++) { try { var d = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=3&limit=100&box=' + B[i])).json(); (d.items || d.docs || []).forEach(function (x) { all[x.id] = x; }); } catch (e) { /* 다음 문서함 */ } }
        // 내 문서함에 없는 문서(다른 사람이 올린 판가 품의서 등)는 전사 검색으로 — 결재자 이름은 안 오므로 모른다고 적는다(2026-12-15 실측: 진행 중 문서를 놓치고 완료 문서를 답함)
        try { var ds = await (await fetch('http://127.0.0.1:5000/gw/approval/search?onlyApprovalForm=0&duration=3&limit=20&keyword=' + encodeURIComponent(ws.slice(0, 3).join(' ')))).json();
            (ds.items || []).forEach(function (x) { if (all[x.id]) return; var nt = function (v) { return String(v || '').replace(/<[^>]+>/g, ''); }; all[x.id] = { id: x.id, title: nt(x.title), formName: nt(x.formName), drafterName: x.drafter || '', draftedAt: x.at, docNum: x.docNum, status: /INPROGRESS/i.test(x.status) ? '진행중' : /RETURN|REJECT/i.test(x.status) ? '반려' : /COMPLETE/i.test(x.status) ? '완료' : x.status, url: 'https://gw.kortek.co.kr/app/approval/document/' + x.id, ext: 1 }; }); } catch (e) { /* 검색 못 하면 내 문서함만 */ }
        var SYN = { '펌웨어': 'firmware', '컨트롤러': 'controller', '승인원': 'approval', '라벨': 'label' };
        var L = Object.keys(all).map(function (k) { var x = all[k], t = (x.title + ' ' + x.formName + ' ' + x.drafterName).toLowerCase(), n = 0; ws.forEach(function (w) { var lw = w.toLowerCase(); if (t.indexOf(lw) >= 0 || (SYN[w] && t.indexOf(SYN[w]) >= 0)) n++; }); return { x: x, n: n, on: /진행/.test(x.status) ? 1 : 0 }; })
            .filter(function (o) { return o.n >= Math.max(1, Math.ceil(ws.length / 2)); }).sort(function (a, b) { return b.n - a.n || b.on - a.on || (String(a.x.draftedAt) < String(b.x.draftedAt) ? 1 : -1); });
        if (!L.length) return null;
        var top = L.filter(function (o) { return o.n === L[0].n; }), show = top.some(function (o) { return o.on; }) ? top.filter(function (o) { return o.on; }) : top.slice(0, 1), days = function (v) { var t = +new Date(v); return t ? Math.floor((Date.now() - t) / 86400000) : null; };
        var R = show.slice(0, 5).map(function (o) { var x = o.x, dd = days(x.draftedAt); return (o.on ? (x.ext ? '⏳ **진행 중** (내 문서함에 없는 문서라 지금 결재자는 여기서 알 수 없습니다 — 원문에서 확인)' : '⏳ 지금 **' + (String(x.currentUsers || '').trim() || '확인 안 됨') + '** 님 차례') : '✅ ' + x.status) + ' — ' + x.title + '\n- 양식: ' + x.formName + ' · 기안: ' + x.drafterName + ' ' + String(x.draftedAt || '').slice(0, 10) + (o.on && dd != null ? ' (' + dd + '일째)' : '') + (x.docNum ? ' · 문서번호 ' + x.docNum : '') + '\n- 원문: ' + x.url; });
        var rest = top.length - show.slice(0, 5).length, tt = show.map(function (o) { return (o.x.title + ' ' + o.x.formName + ' ' + o.x.drafterName).toLowerCase(); }).join(' ');
        var miss = ws.filter(function (w) { return tt.indexOf(w.toLowerCase()) < 0 && !(SYN[w] && tt.indexOf(SYN[w]) >= 0); });
        if (miss.length) R.unshift('ℹ️ 제목에 "' + miss.join('·') + '" 이(가) 든 문서는 없어, 나머지 말이 맞는 문서를 보여 드립니다.');
        return '📋 **결재 진행 상황**\n\n' + R.join('\n\n') + (rest > 0 ? '\n\n제목이 비슷한 다른 문서 ' + rest + '건은 ' + (show[0].on ? '끝났거나 더 있습니다.' : '더 있습니다.') : '') + '\n\n_(내 결재함·기안함·참조함과 전자결재 검색, 최근 3개월 — AI 호출 0회)_';
    };
    window._qaJiraIssueBrief = async function (q) {
        var key = (/[A-Z]{3,}-\d+/.exec(q) || [])[0]; if (!key) return null;
        if (window._jiraEnsureLogin) { var g = await window._jiraEnsureLogin(function () {}); if (g && g.ok === false) return '🪐 JIRA 에 로그인되어 있지 않아 ' + key + ' 를 확인하지 못했습니다 — ' + (g.message || ''); }
        var r = await (await fetch('http://127.0.0.1:5000/jira/issue/' + encodeURIComponent(key))).json(), it = r.issue || r;
        if (!it || !it.key) return '🪐 JIRA 에서 **' + key + '** 를 찾지 못했습니다' + (r && r.message ? ' — ' + r.message : '.');
        var d = function (v) { return String(v || '').slice(0, 10); }, who = function (c) { return String((c.author && (c.author.displayName || c.author.name)) || c.author || ''); };
        var L = ['🪐 **' + it.key + ' ' + (it.summary || '') + '**', '- 상태: ' + (it.status || '-') + (it.resolution ? ' · 해결: ' + it.resolution : ' · 아직 해결 안 됨') + ' · 우선순위: ' + (it.priority || '-'),
                 '- 담당: ' + (it.assignee || '-') + ' · 보고: ' + (it.reporter || '-') + ' · 만든 날: ' + d(it.created) + ' · 마지막 수정: ' + d(it.updated)];
        var ds = String(it.description || '').trim(); if (ds && !/댓글/.test(q)) L.push('', '**설명**', '> ' + ds.slice(0, 600).replace(/\r?\n/g, '\n> ') + (ds.length > 600 ? '…' : ''));
        var cs = it.comments || [], show = cs.slice(-5);
        L.push('', '**댓글 ' + cs.length + '개**' + (cs.length > show.length ? ' (최근 ' + show.length + '개)' : ''));
        show.forEach(function (c) { var b = String(c.body || '').trim(); L.push('- ' + d(c.created) + ' ' + who(c) + ': ' + b.slice(0, 700).replace(/\s*\r?\n\s*/g, ' / ') + (b.length > 700 ? '…' : '')); });
        if (!cs.length) L.push('- 없음');
        L.push('', '_(JIRA 에서 그대로 읽었습니다 — AI 호출 0회)_');
        return L.join('\n');
    };
    // 📰 [2026-12-15 실측] "휴무계획 공지 내용에서 내년 설 연휴 며칠" — 게시판 본문은 안 읽고 앱 자료만 찾아 "없음" 이라 했다. 최근 60일 게시물에서 제목이 맞는 것의 본문을 읽는다(읽기만)
    window._qaBoardRead = async function (args) {
        var q = String((args && args.q) || ''), from = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
        var d = await (await fetch('http://127.0.0.1:5000/gw/board/recent?limit=80&from=' + from)).json();
        if (!d || !d.ok) return { count: 0, summary: '게시판을 읽지 못했습니다' + (d && d.message ? ' — ' + d.message : '') };
        var ws = (q.match(/[가-힣]{2,}|[A-Za-z0-9]{2,}/g) || []).map(function (w) { return w.replace(/(에서|에는|에|은|는|이|가|을|를|의|로)$/, ''); }).filter(function (w) { return w.length >= 2 && !/^(공지|게시판|게시글|내용|본문|안내|알려|뭐라|며칠|언제|요약|자세히|내년|올해)/.test(w); });
        var sc = (d.posts || []).map(function (p) { var t = String(p.title || '').replace(/\s+/g, ''), n = 0; ws.forEach(function (w) { if (t.indexOf(w) >= 0) n += w.length; }); return { p: p, n: n }; }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; });
        if (!sc.length) return { count: 0, summary: '최근 60일 게시물 ' + (d.posts || []).length + '건 중 제목에 "' + ws.join('·') + '" 가 든 것이 없습니다.' };
        var out = [];
        for (var i = 0; i < Math.min(sc.length, sc[1] && sc[1].n === sc[0].n ? 2 : 1); i++) {
            var p = sc[i].p, b = await (await fetch('http://127.0.0.1:5000/gw/board/post?boardId=' + p.boardId + '&postId=' + (p.id || p.postId))).json();
            var ta = document.createElement('textarea'); ta.innerHTML = String(b.body || ''); var body = ta.value.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean).reduce(function (a, x) { if (a.length && x.length <= 6) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []).join('\n');
            out.push('📰 **' + (p.title || '') + '** (' + String(p.createdAt || '').slice(0, 10) + ' · ' + (p.boardName || '') + ' · ' + (p.writer || '') + ')\n' + (body ? body.slice(0, 3500) : '본문이 글자가 아닙니다' + (b.bodyNote ? ' — ' + b.bodyNote : '')) + '\n원문: ' + (b.url || ''));
        }
        return { count: out.length, summary: out.join('\n\n') };
    };
    window._qaJiraCommented = async function (q) {
        if (window._jiraEnsureLogin) { var g = await window._jiraEnsureLogin(function () {}); if (g && g.ok === false) return '🪐 JIRA 에 로그인되어 있지 않아 확인하지 못했습니다 — ' + (g.message || ''); }
        var m = /(\d+)\s*(일|주|개월|달)/.exec(q), days = m ? (+m[1]) * (m[2] === '일' ? 1 : m[2] === '주' ? 7 : 30) : /한\s*달|이번\s*달|지난\s*달/.test(q) ? 30 : /오늘/.test(q) ? 1 : /어제/.test(q) ? 2 : 7;
        days = Math.min(days, 90);
        var B = 'http://127.0.0.1:5000/jira', d = await (await fetch(B + '/search?maxResults=30&jql=' + encodeURIComponent('assignee = currentUser() AND updated >= -' + days + 'd ORDER BY updated DESC'))).json();
        if (!d || !Array.isArray(d.issues)) return null;
        var from = Date.now() - days * 86400000, L = [], failed = 0;
        for (var i = 0; i < d.issues.length; i++) {
            try {
                var r = await (await fetch(B + '/issue/' + encodeURIComponent(d.issues[i].key))).json(), it = r.issue || r;
                var cs = (it.comments || []).filter(function (c) { return +new Date(String(c.created || '').replace(/\+(\d\d)(\d\d)$/, '+$1:$2')) >= from; });
                if (cs.length) L.push({ it: it, n: cs.length, c: cs[cs.length - 1] });
            } catch (e) { failed++; }
        }
        var cut = function (s, n) { s = String(s || '').replace(/[|\s]+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
        var who = function (c) { return String((c.author && (c.author.displayName || c.author.name)) || c.author || ''); };
        var head = '🪐 최근 ' + days + '일 안에 **댓글이 달린 내 담당 이슈** — ' + L.length + '건 (그동안 바뀐 내 이슈 ' + d.issues.length + '건의 댓글을 직접 확인' + (failed ? ', ' + failed + '건은 못 읽음' : '') + ')';
        if (!L.length) return head + '\n\n그동안 바뀐 이슈: ' + (d.issues.map(function (x) { return x.key + ' ' + cut(x.summary, 30) + '(' + x.priority + ')'; }).join(' · ') || '없음') + '\n_(AI 호출 0회)_';
        return head + '\n\n| 이슈 | 제목 | 우선순위 | 상태 | 댓글 | 마지막 댓글 |\n|---|---|---|---|---|---|\n'
            + L.map(function (x) { return '| ' + x.it.key + ' | ' + cut(x.it.summary, 50) + ' | ' + (x.it.priority || '') + ' | ' + (x.it.status || '') + ' | ' + x.n + ' | ' + String(x.c.created).slice(0, 10) + ' ' + who(x.c) + ': ' + cut(x.c.body, 80) + ' |'; }).join('\n') + '\n_(AI 호출 0회)_';
    };
    window._qaFuRowDetail = async function (pj, tk, mode) {
        if (!window._qaSourcesFor) return null;
        var g = mode && mode.src ? { srcs: [mode.src] } : await window._qaSourcesFor(pj), SS = (g && g.srcs || []).filter(function (s) { return s && s.gd; }), src = SS[0]; if (!src) return null;
        if (SS.length > 1) {   // 이름이 여러 프로젝트에 걸리면 그 업무가 있는 파일(파일 이름 조각이 맞는 쪽 먼저)
            var has = function (s) { var c = s.ci || {}, k = String(tk).replace(/\s+/g, ' ').trim(); return s.gd.some(function (r) { return Array.isArray(r) && [r._origT4, r._origT3, r._origT2, r._origT1, r[c.wbs]].some(function (x) { return String(x || '').replace(/\s*＊AI📧\s*$/, '').replace(/\s+/g, ' ').trim() === k; }); }); };
            var fr = String(mode && mode.file || '').toLowerCase(), own = SS.filter(has); if (!own.length) return null;
            src = own.filter(function (s) { return fr && String(s.file || s.label || '').toLowerCase().indexOf(fr) >= 0; })[0] || own[0];
        }
        var ci = src.ci || {}, nm = function (r) { return String([r._origT4, r._origT3, r._origT2, r._origT1].filter(function (x) { return x && String(x).trim(); })[0] || r[ci.wbs] || '').replace(/\s*＊AI📧\s*$/, '').trim(); };
        var key = String(tk).replace(/\s+/g, ' ').trim(), row = null;
        for (var i = 0; i < src.gd.length; i++) { var r = src.gd[i]; if (Array.isArray(r) && nm(r) === key) { row = r; break; } }
        if (!row) for (var j = 0; j < src.gd.length; j++) { var r2 = src.gd[j]; if (Array.isArray(r2) && nm(r2).indexOf(key) >= 0) { row = r2; break; } }
        if (!row) return null;
        var d = function (v) { return String(v || '').slice(0, 10); };
        if (mode === 'mail') {
            var m0 = row._mailRaw;
            if (!m0) return '📄 **' + nm(row) + '** — ' + T('메일에서 들어온 업무가 아니라 보낸 사람이 없습니다.', 'Not a mail task.');
            return ['📧 **' + nm(row) + '** ' + T('메일', 'mail') + ' — ' + src.label,
                    '- ' + T('제목', 'Subject') + ': ' + (m0.subject || ''),
                    '- ' + T('보낸 사람', 'From') + ': ' + (m0.sender || '-'),
                    '- ' + T('받는 사람', 'To') + ': ' + (m0.to || '-') + (m0.cc ? '\n- ' + T('참조', 'Cc') + ': ' + m0.cc : ''),
                    '- ' + T('날짜', 'Date') + ': ' + (m0.date || ''),
                    '', T('_(그 프로젝트 파일의 간트 줄 메일 머리에서 읽었습니다 — AI 호출 0회)_', '_(From the mail header — no AI.)_')].join('\n');
        }
        var L = ['📄 **' + nm(row) + '** — ' + src.label + T(' (그 프로젝트 파일에서)', ' (from that project file)'),
                 '- ' + T('기간', 'Dates') + ': ' + d(row[ci.start]) + ' ~ ' + d(row[ci.plan]) + (ci.status >= 0 && row[ci.status] ? ' · ' + T('상태', 'Status') + ': ' + (window._ganttStatusLabel ? window._ganttStatusLabel(row[ci.status]) : row[ci.status]) : '')
                 + (row._담당구분 ? ' · ' + T('담당 구분', 'Role') + ': ' + row._담당구분 : '')];
        var mr = row._mailRaw;
        if (mr) L.push('- ' + T('메일', 'Mail') + ': ' + (mr.subject || '') + ' (' + (mr.date || '') + ' · ' + String(mr.sender || '').replace(/\s*<.*$/, '') + ')');
        var c = ci.content >= 0 ? String(row[ci.content] || '').trim() : '';
        if (c) L.push('', T('**상세내용**', '**Details**'), c.split('\n').map(function (x) { return '> ' + x; }).join('\n'));
        L.push('', T('_(그 프로젝트 파일의 간트 줄을 그대로 읽었습니다 — AI 호출 0회. 메일 원문은 "그 업무 메일 원문 요약해줘" 로)_', '_(Read from the gantt row — no AI.)_'));
        return L.join('\n');
    };
    function wrap() {
        var orig = window.sendGanttQaMessage;
        if (typeof orig !== 'function' || orig._fuWrapped) return;
        var w = async function () {
            var inp = document.getElementById('gantt-qa-input');
            var q = inp ? inp.value.trim() : '';
            window._qaFuOrigQ = null;   // 앞 질문에서 남은 '친 질문' 이 다음 질문 말풍선에 새지 않게(실제로 샜다)
            if (q && localStorage.getItem('gantt_qa_followup_off') !== '1') {
                var a3d = null; try { a3d = await window._qa3dAnswer(q); } catch (e) { a3d = null; }
                if (a3d) { push(q, a3d); return; }
                var res = null; try { res = window._qaFollowupResolve(q); } catch (e) { res = null; }
                // 📧 보낸 메일·코드 적힌 메일 목록 다음의 "거기서 가장 최근 거 내용"·"두 번째 메일 자세히"
                var lm = lastAnswer();
                if (lm && window._qaLastMails && /^📧 \*\*.+(님이 보낸 메일|적힌 메일) — 간트에/.test(lm.text) && /내용|자세히|상세|뭐라|무슨|보낸\s*사람/.test(q) && !/초안|답장|써\s*줘|보내\s*줘/.test(q)) {
                    var no = /(가장|제일)\s*최근|첫\s*번?째/.test(q) ? 1 : (function (o) { return o ? (o[2] ? +o[2] : QA_FOLLOWUP.ord[o[1]]) : 0; })(/(두|세|네|다섯|여섯|일곱|여덟)\s*번째|(\d)\s*번/.exec(q)), mt = window._qaLastMails[no - 1];
                    if (mt && mt.tk) { var md0 = null; try { md0 = await window._qaFuRowDetail(mt.pj, mt.tk, { src: mt.src }); } catch (e) { md0 = null; } if (md0) { push(q, md0); return; } }
                }
                // 🙋 프로젝트 멤버로 안 적힌 사람의 "막힌 일"·"맡은 프로젝트" — 열린 프로젝트만 보고 0건이라 했다(2026-12-15) → 할 일·막힌 일에 이름이 적힌 업무로
                var pw = !res && /^([가-힣]{2,4}?)\s*(님|책임|선임|매니저)?\s*(이|가|의)?\s*(막힌\s*일|(맡은|담당)\s*프로젝트)/.exec(q);
                if (pw && window._addrFindByName && window._addrFindByName(pw[1])) { var pt = null; try { pt = await window._qaPersonMention(pw[1], /막힌/.test(pw[4])); } catch (e) { pt = null; } if (pt) { push(q, pt); return; } }
                // 🚨 JIRA 목록 다음의 "그 중 제일 급한 거" — 우선순위로 줄 세운다(AI 한도로 실패하던 물음, 2026-12-15)
                if (/^(그|이|위)?\s*(중|중에|중에서|것\s*중)?\s*(에서)?\s*(제일|가장)\s*(급한|중요한|시급한|우선)/.test(q)) { var ug = null; try { ug = (await window._qaJiraUrgent()) || (await window._qaProjUrgent()); } catch (e) { ug = null; } if (ug) { push(q, ug); return; } }
                // 📧 "노태헌 최근에 보낸 메일" — '최근에' 가 끼면 보낸 사람 찾기가 안 걸려 AI 로 갔다(2026-12-15) → "노태헌 이 보낸 메일"
                var sm = !res && /^([가-힣]{2,4}?)\s*(님|책임|선임|매니저)?\s*(이|가)?\s*(최근에?|요즘|요새|마지막에?|마지막으로)\s*보낸\s*메일(.*)$/.exec(q);
                if (sm && !/^(내|우리|고객|누)/.test(sm[1]) && !/원문|요약|답장|회신|번역/.test(sm[5])) { var mf = null; try { mf = await window._qaMailFrom(sm[1]); } catch (e) { mf = null; } if (mf) { push(q, mf); return; } res = { q: sm[1] + '이 보낸 메일' + sm[5] }; }
                // 🗓 "이다겸 다음 주 일정" — 열린 프로젝트 전체의 돌아보기가 나왔다(2026-12-15) → 그 사람 담당 업무로
                var ps = !res && /^([가-힣]{2,4}?)\s*(님|책임|선임|매니저)?\s*(의)?\s*(이번\s*주|다음\s*주|오늘|내일|이번\s*달)\s*(일정|스케줄|할\s*일)(\s*(알려\s*줘|뭐야|보여\s*줘))?\s*\??$/.exec(q);
                if (ps && window._addrFindByName && window._addrFindByName(ps[1])) { var pp = null; try { pp = await window._qaPersonPlan(ps[1], ps[4].replace(/\s+/g, '')); } catch (e) { pp = null; } if (pp) { push(q, pp); return; } }
                // 🏭 "132997 어느 업체 거야·누가 납품해" — 낱말이 '공급업체' 가 아니라 AI 가 "정보 없음" 이라 했다(2026-12-15 실측, SAP 엔 있다) → SAP 공급업체 조회로
                var vq = (res && res.q) || (!res ? q : ''), vc = /\b(\d{6})\b/.exec(vq);
                if (vc && /(어느|어디|무슨|어떤)\s*(업체|회사|거래처|협력사)|납품\s*(하는|업체|처)|어디서\s*(사|구매|들여)/.test(vq) && !/공급업체|메일|재고|단가|가격/.test(vq)) res = { q: vc[1] + ' 공급업체 조회해줘' };
                // 꼬리말("그 이슈 지금 상태")을 번호로 바꾼 질문도 AI 없이 답하는 길이 있으면 그리로 — 전엔 바꾼 뒤 바로 AI 로 갔다(2026-12-15 실측)
                var dq = q;
                if (res && res.q && res.q !== q) { var r2 = null; try { r2 = window._qaFollowupResolve(res.q); } catch (e) { r2 = null; } if (r2 && r2.direct) { dq = res.q; res = { direct: r2.direct, q: res.q }; } }
                if (res && res.local) { push(q, res.local); return; }
                if (res && res.direct && typeof window[res.direct] === 'function') { var dx = null; try { window._qaScanMiss = null; window._qaScanNote = ''; dx = await window[res.direct](dq); } catch (e) { dx = null; } if (dx) { push(q, missNote(dx)); return; } res = res.q ? { q: res.q } : null; }
                if (res && res.detail) { var dt = null; try { dt = await window._qaFuRowDetail(res.detail.pj, res.detail.tk, res.detail.mode); } catch (e) { dt = null; } if (dt) { push(q, dt); window._qaFuLastDetail = { pj: res.detail.pj, tk: res.detail.tk, at: (window._ganttQaHistory || []).length }; return; } inp.value = res.detail.pj + ' "' + res.detail.tk + '" 업무 자세히'; }
                // 📦 [2026-12-14 실측] "STELLAR TVD 주요자재 패널 재고" — 패널 코드(131769)를 찾고도 재고는 ZMM062(구매오더)로 새 "오류". 부품 종류 + 재고·단가·납기 말이고 6자리 코드가 없으면
                //    그 프로젝트·모델의 주요자재에서 코드를 찾아 "<코드> 재고 알려줘" 로 바꿔 SAP 길로(코드가 하나일 때만)
                // [2026-12-14 실측] "STELLAR TVD M.C에서 패널 단가가 전체에서 몇 % 차지해?" 가 SAP 단가(131769)로 샜다 — M.C·재료비·비중 질문은 M.C 표로(원래 길)
                if (!res && !/\b\d{6}\b/.test(q) && /재고|단가|가격|납기/.test(q) && !/m\.?\s*c\b|재료비|원가|견적|비중|차지|몇\s*%|퍼센트|비율/i.test(q) && window._qaRunTool) {
                    // 📦 [2026-12-14 실측] "SAP에서 STELLAR MVD 완제품 재고 있어?" — 코드를 몰라 'AI 추론' 으로 끝났다. 완제품·제품 재고면 그 모델의 KTK PN(6자리)으로 바꿔 SAP 길로
                    if (/완제품|제품\s*(재고|단가|가격)|세트\s*재고|\bset\b\s*재고/i.test(q) && inp) {
                        try {
                            var rf = await window._qaRunTool('qa_project_info', { q: q });
                            var smf = rf && rf.ok && rf.data && String(rf.data.summary || '');
                            var mdf = (q.match(/\b[A-Z]{2,4}\b/g) || []).filter(function (w) { return smf && new RegExp('모델 ' + w + ':').test(smf); })[0];
                            var pns = {};
                            (smf || '').split('\n').forEach(function (ln) { var mm = /^- 모델 ([^:]*): KTK PN (\d{6})/.exec(ln); if (mm && (!mdf || mm[1] === mdf)) pns[mm[2]] = 1; });
                            var pl = Object.keys(pns);
                            if (pl.length === 1) { window._qaFuOrigQ = q; inp.value = pl[0] + ' ' + (q.match(/재고|단가|가격|납기/) || ['재고'])[0] + ' 알려줘'; }
                        } catch (e) { /* 원래 길로 */ }
                    }
                    var MATK = { '패널': /^PANEL/i, '터치': /^(TSP|TOUCH)/i, '컨트롤러': /^TOUCH\s*CTRL/i, '보드': /^AD\s*BOARD/i, 'ad\s*bd': /^AD\s*BOARD/i, '컨버터': /^CONVERTER/i, '유리': /^(TSP\/GLASS|GLASS)/i, '글라스': /^(TSP\/GLASS|GLASS)/i };
                    var kk = Object.keys(MATK).find(function (k) { return new RegExp(k, 'i').test(q); });
                    if (kk) {
                        try {
                            // [2026-12-14 실측] "KGP-4 고객 사양 해상도" 다음 "그 패널 재고" 가 열린 STELLAR 패널(131769) 재고를 냈다 — '그/이/해당' 이면 앞 질문의 프로젝트 낱말을 붙인다
                            var qPI = q;
                            if (/^\s*(그|이|해당|저)\s/.test(q) && !/[A-Z][A-Za-z0-9-]{2,}/.test(q)) {
                                var HP = window._ganttQaHistory || [], pq2 = '';
                                for (var hp = HP.length - 1; hp >= 0; hp--) { if (HP[hp] && HP[hp].role === 'user') { pq2 = String(HP[hp].text || ''); break; } }
                                var pw2 = (pq2.match(/(\b\d{2}(\.\d)?\s+)?\b[A-Z][A-Za-z0-9]{1,}(-[A-Z0-9]+)*\b/g) || []).filter(function (w) { return !/^(PANEL|BOM|JIRA|SPEC|SAP|MVD|TVD|TPR|CAP|BTN)$/.test(w); });
                                if (pw2.length) qPI = pw2.join(' ') + ' ' + q;
                            }
                            var ri = await window._qaRunTool('qa_project_info', { q: qPI });
                            var sm = ri && ri.ok && ri.data && String(ri.data.summary || '');
                            if (sm) {
                                var mdl = (q.match(/\b[A-Z]{2,4}\b/g) || []).filter(function (w) { return new RegExp('모델 ' + w + ':').test(sm); })[0];
                                var lines = sm.split('\n'), codes = {};
                                for (var li = 0; li < lines.length; li++) {
                                    if (mdl && /^- 모델 /.test(lines[li]) && lines[li].indexOf('모델 ' + mdl + ':') < 0) { li++; continue; }
                                    if (!/주요자재:/.test(lines[li])) continue;
                                    lines[li].replace(/^.*주요자재:\s*/, '').split('|').forEach(function (seg) { var m2 = /^\s*([^=]+?)\s*=\s*(\d{6})/.exec(seg); if (m2 && MATK[kk].test(m2[1])) codes[m2[2]] = 1; });
                                }
                                var cl = Object.keys(codes);
                                if (cl.length === 1 && inp) { window._qaFuOrigQ = q; inp.value = cl[0] + ' ' + (q.match(/재고|단가|가격|납기/) || ['재고'])[0] + ' 알려줘'; }
                                // [2026-12-14 실측] "그 패널 재고"(KGP-4) — 주요자재에 코드 없이 이름(DV550QU2-B00)만 있어 열린 STELLAR 패널 재고로 샜다 → 그 이름과 코드를 찾는 길을 알린다
                                if (!cl.length && qPI !== q || (!cl.length && /\b[A-Z][A-Za-z0-9-]{2,}\b/.test(q))) {
                                    var nm0 = '', prj0 = '';
                                    for (var lj = 0; lj < lines.length; lj++) {
                                        if (!/주요자재:/.test(lines[lj])) continue;
                                        lines[lj].replace(/^.*주요자재:\s*/, '').split('|').forEach(function (seg) { var m3 = /^\s*([^=]+?)\s*=\s*(.+?)\s*$/.exec(seg); if (m3 && !nm0 && MATK[kk].test(m3[1])) nm0 = m3[2]; });
                                    }
                                    var mP = /^■\s*([^(\n]+?)\s*\(/m.exec(sm); if (mP) prj0 = mP[1].trim();
                                    if (nm0 && !/\b\d{6}\b/.test(nm0)) {
                                        var key0 = nm0.split(/[-\s]/)[0];
                                        push(q, T('📦 **' + (prj0 || '그 프로젝트') + '** 주요자재의 ' + kk + (((kk.charCodeAt(kk.length - 1) - 0xAC00) % 28) ? '은' : '는') + ' **' + nm0 + '** 로 적혀 있고 SAP 자재코드(6자리)가 없어 재고를 바로 볼 수 없습니다.\n\n'
                                            + '- 코드 찾기: "*' + key0 + '* 자재 찾아줘" → 나온 코드로 "<코드> 재고"\n- 코드를 알면 프로젝트 개요 ▸ 주요자재 ' + kk + ' 칸에 `코드_이름` 으로 적어 두면 다음부터 바로 봅니다.\n\n_(주요자재에서 바로 읽었습니다 — AI 호출 0회)_',
                                            'No SAP code for ' + nm0 + ' — search "*' + key0 + '*" first.'));
                                        return;
                                    }
                                }
                            }
                        } catch (e) { /* 원래 길로 */ }
                    }
                }
                if (!res) { var prv = null; try { prv = await window._qaPersonReview(q); } catch (e) { prv = null; }
                    if (prv && prv.fallbackQ && inp) { window._qaFuOrigQ = q; inp.value = prv.fallbackQ; }
                    else if (prv) { push(q, prv); return; } }
                if (!res) { var dsA = null; try { dsA = window._qaDistributorSearch(q); } catch (e) { dsA = null; } if (dsA) { push(q, dsA); return; } }
                // 🧩 [2026-12-12 실측] "502541 BOM 에서 커넥터 몇 종류" — 도구 루프를 안 타고 SAP·일반 AI 가 "확인되지 않는다" 로 답했다(저장된 BOM 에 5종 있다).
                //    제품 코드(50xxxx) + BOM + 부품 종류 말 + 묻는 말이면 저장된 BOM 찾기를 바로 돌려 그 결과로 답한다(AI 0회). '다시·새로·SAP' 이면 원래 길(SAP 조회)
                if (!res && /\b50\d{4}\b/.test(q) && /bom|비오엠/i.test(q) && !/다시|새로|재조회|sap|전개해|조회해/i.test(q)
                    && Object.keys(window.QA_BOM_WORD_ALIASES || {}).some(function (k) { return q.indexOf(k) >= 0; }) && (q.length <= 30 || /몇|종류|뭐|어떤|찾아|있어|제조사|단가|목록|알려|보여/.test(q)) && window._qaRunTool) {
                    try {
                        var rb = await window._qaRunTool('qa_project_bom', { q: q });
                        var sb = rb && rb.ok && rb.data && rb.data.summary;
                        if (sb && rb.data.count) {
                            sb = sb.replace(/\s*—\s*이 숫자를 그대로 쓸 것/g, '').replace(/\s*—\s*"몇 종류" 는 (\d+)종이다\(같은 코드가 설치지점마다 여러 줄\)/g, ' (같은 코드가 설치지점마다 여러 줄)');
                            push(q, '🧩 ' + sb + '\n\n' + T('_(저장된 BOM 에서 바로 셌습니다 — AI 호출 0회. SAP 에서 새로 받으려면 "502541 BOM 다시 조회해줘")_', '_(Counted from the saved BOM — no AI call.)_').replace('502541', (q.match(/\b50\d{4}\b/) || [''])[0]));
                            return;
                        }
                    } catch (e) { /* 원래 길로 */ }
                }
                if (res && res.aiFilter) { push(q, await window._qaAiFilterRows(res.aiFilter)); return; }
                // 👤 [2026-12-12 실측] "GABJO-13 담당자 바꿔줘 조재준으로" — 간트 업무 고치기로 새 "업무명 없음" 으로 끝났다. JIRA 키 + 담당 바꾸기 → JIRA 담당자 초안(확인해야 실행)
                var jaM = /\b([A-Z][A-Z0-9]{1,9}-\d+)\b/.exec(q), jaP = /담당(자)?\s*(을|를)?\s*(바꿔|변경|지정|넘겨)/.test(q) || /(에게|한테)\s*(넘겨|배정|할당)/.test(q);
                if (jaM && jaP && !/#G\d+/.test(q) && window._qaMakeWriteDraft && window._ganttQaShowConfirmButtons) {
                    var pm = /([가-힣]{2,4}?)\s*(으로|로|에게|한테)(?![가-힣])/.exec(q) || /(?:담당(?:자)?\s*(?:을|를)?\s*)([가-힣]{2,4})(?:\s|$)/.exec(q);
                    if (pm) {
                        var drJ = window._qaMakeWriteDraft('jira_assign', { key: jaM[1], person: pm[1] }, { question: q });
                        var HJ = window._ganttQaHistory = window._ganttQaHistory || [];
                        if (inp) inp.value = '';
                        HJ.push({ role: 'user', text: q });
                        if (drJ && drJ.ok) window._ganttQaShowConfirmButtons(window._qaWriteDraftText(drJ), [{ label: '✅ ' + T('실행', 'Run'), value: '쓰기확정 ' + drJ.nonce, style: 'confirm' }, { label: T('취소', 'Cancel'), value: '쓰기취소', style: 'cancel' }]), window._renderGanttQaMessages && window._renderGanttQaMessages();
                        else { HJ.push({ role: 'ai', text: '⚠️ ' + ((drJ && drJ.message) || T('초안을 만들지 못했습니다.', 'Could not make a draft.')) }); if (window._renderGanttQaMessages) window._renderGanttQaMessages(); }
                        return;
                    }
                }
                if (res && res.q && res.q !== q && inp) {
                    window._qaFuOrigQ = q;
                    inp.value = res.q;
                }
                // ✉️ [2026-12-14 실측] "GABKH-2 이슈 담당자한테 보낼 메일 초안" 이 보고자(전찬호) 이름으로 서명된 초안을 냈다 — 메일 초안은 '보내는 사람 = 나' 를 붙여 보낸다
                // [같은 날 실측] "STELLAR 이번 주 받은 메일 중 회신 안 한 거"(조회)에도 붙어 0통 — 쓰는 말(초안·써 줘·작성)이 있을 때만, 회신 '안 한·했는지' 는 조회
                if (inp && /메일|이메일|mail/i.test(inp.value) && /초안|써\s*줘|작성해|작성\s*해\s*줘|(답장|회신)\s*(써|작성|보내|초안)/.test(inp.value) && !/안\s*한|안한|했는지|없는|몇\s*(통|건)/.test(inp.value) && !/보내는\s*사람|발신자|서명/.test(inp.value)) {
                    var meN = (window.getActiveUserName && window.getActiveUserName()) || (window._dailyMyNames ? (Object.keys(window._dailyMyNames() || {}).filter(function (n) { return /[가-힣]/.test(n); })[0] || '') : '');
                    if (meN && !/비로그인/.test(meN)) { if (!window._qaFuOrigQ) window._qaFuOrigQ = q; inp.value = inp.value.trim() + T(' (보내는 사람은 나 — ' + meN + ', 서명도 ' + meN + ')', ' (sender is me — ' + meN + ')'); }
                }
                var ntc = null; try { ntc = window._qaRowNoticeDraft(inp ? inp.value.trim() : q); } catch (e) { ntc = null; }
                if (ntc) {
                    var HN = window._ganttQaHistory = window._ganttQaHistory || [];
                    if (inp) inp.value = '';
                    HN.push({ role: 'user', text: q });
                    HN.push({ role: 'ai', text: ntc.text, noticeDraftId: ntc.id, uid: 'qamsg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), question: q, route: { cls: 'project', local: true } });
                    if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
                    return;
                }
                // 🛑 [2026-12-14 실측] "CRYSTAL2 #G5 자세히" · "SHUFFLER 4.3 #G539 자세히" 가 **열린 STELLAR 의 #G5·#G539** 를 답하고 닫기·삭제·옮기기 칩까지 붙였다.
                //    #G 번호는 프로젝트 파일마다 따로다 — 질문이 열린 프로젝트가 아닌 프로젝트 하나를 가리키면 그 파일의 줄을 읽기만 하고(칩 없음), 그 밖의 요청은 업무 이름으로 바꿔 넘긴다
                try {
                    var qF = inp ? inp.value.trim() : q, mF = /#G(\d+)/.exec(qF);
                    if (mF && window._qaProjMentioned && window._qaAllSourcesFor) {
                        var menF = await window._qaProjMentioned(qF.replace(/#G\d+/g, ' '));
                        var openFN = String(window.currentDriveFileName || '');
                        if (menF && menF.entries && menF.entries.length === 1 && menF.entries[0].file_name !== openFN) {
                            var gotF = await window._qaAllSourcesFor(qF.replace(/#G\d+/g, ' '));
                            var eF = menF.entries[0], fnF = String(eF.file_name || '').replace(/\.json$/i, '');
                            var srcF = ((gotF && gotF.srcs) || []).filter(function (s4) { return !s4.open && s4.gd && ((eF.drive_file_id && s4.fid === eF.drive_file_id) || String(s4.file || s4.label || '').indexOf(fnF) >= 0); })[0];
                            if (!srcF) { push(qF, T('⚠️ **' + fnF + '** 파일을 읽지 못해 #G' + mF[1] + ' 를 볼 수 없습니다 — 열린 프로젝트의 같은 번호와는 다른 업무입니다. 그 프로젝트를 열고 다시 물어 주세요.', 'Could not read that project file.')); return; }
                            var rowF = srcF && srcF.gd[+mF[1]], ciF = (srcF && srcF.ci) || {};
                            if (!rowF || rowF._level === undefined) { push(qF, T('⚠️ **' + ((srcF && srcF.label) || menF.entries[0].file_name) + '** 에는 #G' + mF[1] + ' 줄이 없습니다. #G 번호는 프로젝트 파일마다 따로입니다 — 그 프로젝트를 열고 보거나 업무 이름으로 물어 주세요.', 'No such row in that project.')); return; }
                            var nmF = window._qaRowNameOf ? window._qaRowNameOf(rowF, ciF) : '';
                            if (/자세히|상세|내용|설명|정보|뭐야|어떤|알려/.test(qF) && !/메일|초안|써\s*줘|바꿔|삭제|옮겨|알람|캘린더|공지/.test(qF)) {
                                var whoF = window._qaWhoOf ? window._qaWhoOf(rowF, ciF, srcF) : '';
                                var stF = ciF.status >= 0 ? String(rowF[ciF.status] || '') : '';
                                var dF = function (ts, v) { if (ts) { var x = new Date(ts); return (x.getMonth() + 1) + '/' + x.getDate(); } return String(v || '').slice(0, 10); };
                                var LF = ['📌 **' + srcF.label + ' · #G' + mF[1] + ' ' + nmF + '**', '',
                                    '- ' + T('담당', 'Owner') + ': ' + (whoF || '-') + ' · ' + T('상태', 'Status') + ': ' + ((window._ganttStatusLabel ? window._ganttStatusLabel(stF) : stF) || '-'),
                                    '- ' + T('기간', 'Period') + ': ' + dF(rowF._calcStartTs, ciF.start >= 0 ? rowF[ciF.start] : '') + ' ~ ' + dF(rowF._calcPlanTs, ciF.plan >= 0 ? rowF[ciF.plan] : '')];
                                var cF = ciF.content >= 0 ? String(rowF[ciF.content] || '') : '';
                                if (cF) { LF.push('', '**' + T('내용', 'Details') + '**'); cF.split('\n').forEach(function (l) { l = l.trim(); if (l && !/^\[(출처|담당구분)\]/.test(l)) LF.push('- ' + l.slice(0, 300)); }); }
                                LF.push('', T('_(그 프로젝트 파일의 간트 줄에서 읽었습니다 — 열린 프로젝트가 아니라 고치기 칩은 없습니다. 고치려면 그 프로젝트를 여세요.)_', '_(Read from that project file — open it to edit.)_'));
                                push(qF, LF.join('\n')); return;
                            }
                            // [2026-12-14 실측] "SHUFFLER 4.3 #G539 상태 한 일로 바꿔줘" → '켤 업무 번호가 없습니다' — 다른 프로젝트 업무는 이 창에서 고치지 않는다고 바로 말한다
                            if (/바꿔|변경|삭제|지워|옮겨|이동|알람|핀셋|켜\s*줘|꺼\s*줘|완료로|상태|닫아|날짜|마감\s*(을|를)?\s*\d/.test(qF) && !/메일|초안|써\s*줘|답장|회신/.test(qF)) {
                                push(qF, T('🔒 **' + srcF.label + ' · #G' + mF[1] + ' ' + nmF + '** 는 지금 열린 프로젝트가 아니라 여기서 고칠 수 없습니다 — 그 프로젝트를 열고 다시 말해 주세요(같은 번호라도 열린 프로젝트에서는 다른 업무입니다).', 'That task is in another project — open it to edit.'));
                                return;
                            }
                            if (inp && nmF) {
                                var whoF2 = window._qaWhoOf ? String(window._qaWhoOf(rowF, ciF, srcF) || '') : '';
                                if (!window._qaFuOrigQ) window._qaFuOrigQ = q;
                                // 담당자도 같이 적는다(실측: 담당자한테 메일이 업무를 요청한 고객에게 갔다 — 담당은 HW 이기준)
                                inp.value = qF.replace(/#G\d+/, '"' + nmF + '" 업무(' + srcF.label + (whoF2 ? ', 간트 담당 ' + whoF2 : '') + ')');
                            }
                        }
                    }
                } catch (eF) { /* 못 가리면 원래 길 */ }
                var rwC = null; try { rwC = window._qaRowContextRewrite(inp ? inp.value.trim() : q); } catch (e) { rwC = null; }
                if (rwC && inp) { if (!window._qaFuOrigQ) window._qaFuOrigQ = q; inp.value = rwC; }
                var q2 = inp ? inp.value.trim() : q, mailAns = null, detAns = null;
                if (!/초안|작성해|써\s*줘|보내|답장|회신해/.test(q2)) { try { mailAns = window._qaRowMailAnswer(q2); } catch (e) { mailAns = null; } }
                if (mailAns) { push(q2, mailAns); return; }
                try { detAns = window._qaRowDetailAnswer(q2); } catch (e) { detAns = null; }
                if (detAns) { push(q2, detAns); try { await window._qaCheckChips((window._ganttQaHistory || []).length - 1); } catch (e) { /* 칩은 덤 */ } return; }
                var jmp = null; try { jmp = window._qaRowJump(q2); } catch (e) { jmp = null; }
                if (jmp) { push(q2, jmp); return; }
            }
            var n0 = (window._ganttQaHistory || []).length;
            var sentQ = inp ? inp.value.trim() : '', shownQ = window._qaFuOrigQ; window._qaFuOrigQ = null;
            var ret = await orig.apply(this, arguments);
            try { await quotaFallback(n0, shownQ || sentQ); } catch (eQ) { /* 원래 오류 글 그대로 */ }
            if (window._qaFuNote) {   // 꼬리 질문을 어떻게 풀었는지 답 끝에 한 줄(예: 사람이 여럿이라 총괄로 봤다)
                var HN2 = window._ganttQaHistory || [], la = HN2[HN2.length - 1];
                // 🔁 '반복' 을 물었으면 표의 업무 이름(— ⚠️ 앞)으로 묶어 2번 이상 나온 것을 덧붙인다(AI 0회)
                if (window._qaFuRepeat && la && typeof la.text === 'string') {
                    var rg2 = {};
                    la.text.split('\n').forEach(function (ln) {
                        if (!/^\|/.test(ln) || /^\|\s*(프로젝트|#G|---)/.test(ln)) return;
                        var cs = ln.split('|').map(function (x) { return x.trim(); });
                        var nmT = (cs[3] || '').split(' — ')[0].trim(); if (!nmT) return;
                        (rg2[nmT] = rg2[nmT] || { n: 0, pj: [] }).n++; if (rg2[nmT].pj.indexOf(cs[1]) < 0) rg2[nmT].pj.push(cs[1]);
                    });
                    var rk = Object.keys(rg2).filter(function (k) { return rg2[k].n >= 2; }).sort(function (a, b) { return rg2[b].n - rg2[a].n; });
                    window._qaFuNote += '\n\n🔁 ' + T('반복해서 나온 막힌 일', 'Repeated') + (rk.length ? ':\n' + rk.slice(0, 8).map(function (k) { return '- **' + k + '** — ' + rg2[k].n + T('번', 'x') + ' (' + rg2[k].pj.join(', ') + ')'; }).join('\n') : ': ' + T('2번 이상 나온 것은 없습니다.', 'none.'));
                }
                window._qaFuRepeat = false;
                if (la && la.role !== 'user' && typeof la.text === 'string') { la.text += '\n\n' + window._qaFuNote; if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } } }
                window._qaFuNote = null;
            }
            // 바꿔 쓴 긴 문장(담당자·업무 내용·지시를 채운 것)은 AI 에만 — 말풍선에는 사람이 친 질문을 그대로 보인다
            if (shownQ && sentQ && shownQ !== sentQ) {
                var HQ = window._ganttQaHistory || [], fixed = false;
                for (var j = n0; j < HQ.length; j++) if (HQ[j] && HQ[j].role === 'user' && HQ[j].text === sentQ) { HQ[j].text = shownQ; fixed = true; }
                if (fixed && window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } }
            }
            if (localStorage.getItem('gantt_qa_followup_off') !== '1') { window._qaEnrichTables(n0); if (localStorage.getItem('gantt_qa_actions_off') !== '1') { try { await window._qaCheckChips(n0); } catch (e) { /* 칩은 덤 */ } } }
            return ret;
        };
        w._fuWrapped = true;
        // 앞서 감싼 함수의 표식은 그대로(다른 감싸기가 다시 감싸지 않게)
        Object.keys(orig).forEach(function (k) { if (k !== '_fuWrapped') { try { w[k] = orig[k]; } catch (e) { /* 무시 */ } } });
        window.sendGanttQaMessage = w;
    }
    // 🪫 [2026-12-16 실측] AI 무료 한도가 떨어지면 사용량 표까지 든 긴 오류만 나왔다 — 그 질문을 앱 자료 찾기(AI 0회)로 대신 답한다
    async function quotaFallback(n0, q) {
        var H = window._ganttQaHistory || [], m = null; for (var i = H.length - 1; i >= n0; i--) if (H[i] && H[i].role !== 'user' && /^⚠️/.test(String(H[i].text || '')) && /무료 한도|쿨다운 중|free quota|in cooldown|AI 요약은 실패했습니다/i.test(H[i].text)) { m = H[i]; break; }
        if (!m || !window._qaAppSearchTool) return;
        var sys = /(^|[^A-Za-z])sap([^A-Za-z]|$)|연차|휴가|근태|근무\s*계획|급여|인사|그룹웨어|결재|메일함|쪽지|설문/i.test(q);      /* 다른 시스템에 물은 것 — 메일에서 찾으면 엉뚱한 글이 나온다 */
        var soft = /AI 요약은 실패했습니다/.test(m.text), pa = null; if (!sys) try { pa = window._qaProjAsk ? await window._qaProjAsk(q) : null; } catch (e0) { pa = null; } if (!pa && !sys && window._qaAnyTopic) { try { pa = await window._qaAnyTopic(q); } catch (e1) { pa = null; } } if (soft && !pa) return;      /* 조회한 원자료는 있으니 그대로 둔다 */ var until = Object.keys(window._aiProviderCooldownUntil || {}).map(function (k) { return window._aiProviderCooldownUntil[k]; }).filter(function (t) { return t > Date.now(); }).sort()[0], d = until ? new Date(until) : null;
        // 써 달라·잡아 달라는 말에 메일 검색 결과를 붙이면 엉뚱하다 — 지금 못 한다고만 말한다
        var mk9 = /(써|적어|작성해|만들어|잡아|예약해|등록해|달아|번역해|보내)\s*(줘|주세요|달라)|초안|영어로\s*(바꿔|써|적어|알려|번역|옮겨|말해)/.test(q); if (mk9) { pa = null; sys = true; }
        var r = null; if (sys) r = { count: 0 }; else if (pa) r = { count: 1, summary: pa.replace(/\n+_\([^\n]*\)_\s*$/, '') }; else try { r = await window._qaAppSearchTool({ q: q }); } catch (e) { r = null; }
        var body = r && r.count ? String(r.summary || '').split('\n').filter(function (l) { return !/^(ℹ️|⚠️ 질문)/.test(l.trim()); }).join('\n').trim() : ''; if (window._qaMaskCard) body = window._qaMaskCard(body);
        if (window._qaAiBlockedForTest) m.text = '🧪 **이 창은 문답 시험 중이라 AI 를 잠시 막아 두었습니다** — 한도와는 상관없습니다. 새로고침하면 풀립니다.' + (mk9 ? '\n\n글을 쓰거나 예약하는 일은 AI 가 있어야 해서 지금은 초안을 만들 수 없습니다.' : body ? '\n\n질문과 말이 겹치는 앱 자료를 그대로 보여 드립니다. 정리된 답은 아닙니다.\n\n' + body : ''); else
        m.text = '🪫 **지금은 AI 를 쓸 수 없습니다** — 무료 한도를 다 썼습니다' + (d ? '(' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ' 이후 다시 됩니다)' : '') + '. 등록된 다른 AI 로는 자동으로 넘어가 보았고 모두 막혀 있습니다. 설정에 다른 AI(Mistral·OpenRouter 등) 키를 하나 더 등록해 두면 자동으로 넘어갑니다.' + (body ? '\n\n질문과 말이 겹치는 앱 자료를 그대로 보여 드립니다. 정리된 답은 아닙니다.\n\n' + body : mk9 ? '\n\n글을 쓰거나 예약하는 일은 AI 가 있어야 해서 지금은 초안을 만들 수 없습니다.' : sys ? '\n\n이 질문은 SAP·그룹웨어·인사관리에서 읽어야 하는 것이라 앱 자료로는 대신 답할 수 없습니다.' : '\n\n앱 자료에서도 겹치는 글을 찾지 못했습니다.') + '\n\nAI 없이 되는 질문은 그대로 됩니다 — 예: "이번 주 마감 업무", "막힌 프로젝트", "공급사에 요청한 업무", "내 상황판".';
        if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e2) { /* 화면 없음 */ } }
    }
    // 다른 파일들이 load 뒤 1.5초 안팎에 감싼다 — 그 뒤에 가장 바깥에서 감싸고, 누가 다시 덮으면 한 번 더(1분까지)
    var tries = 0;
    function tick() { wrap(); if (++tries < 20) setTimeout(tick, 3000); }
    if (document.readyState === 'complete') setTimeout(tick, 3000); else window.addEventListener('load', function () { setTimeout(tick, 3000); });
})();

// ──────────────────────────────────────────────────────────────────────────────
// 🗂🚦 [2026-12-15 사용자 요청 "새로 만든 업무 플래너·프로젝트 현황도 접근해서 학습해줘"]
//    화면과 **같은 계산**(js/116 digest·build, js/59 _dailyIsMine, js/88 wbSummaries)을 불러 글로 답한다 — 읽기만, AI 0회
// ──────────────────────────────────────────────────────────────────────────────
(function () {
    'use strict';
    var DAY = 864e5, B = 'http://127.0.0.1:5000';
    window.QA_PLANNER = window.QA_PLANNER || {
        cacheMin: 3, top: 5, noteDays: 14,
        help: [      // 사용법 질문의 답(데이터)
            { re: /신호등|상태등|빨강|빨간|노랑|노란|초록|기준|판단/, t: '🚦 프로젝트 현황의 상태등은 규칙으로 정합니다.\n- 🔴 **막힘 있음**: 막힘 상태인 이슈 카드, 팀원 일일 노트의 막힌 일, 간트의 막힌 일 중 하나라도 있을 때\n- 🟡 **주의**: 최근 30일 안이 마감인 지연이나 결정할 것이 있을 때\n- 🟢 **순조**: 둘 다 없을 때\n- ⚪ **판단 못 함**: 막힌 것은 없는데 다음 단계 날짜가 안 적혀 있을 때' },
            { re: /다른\s*사람|남의|팀원|동료/, t: '👀 상황판 머리의 `👤 나 ▾` 에서 팀원을 고르면 그 사람 상황판을 읽기만 할 수 있습니다. 문답에서는 "장영익 상황판" 처럼 물으면 됩니다.' },
            { re: /기간|지난\s*주|이번\s*달|누적/, t: '📅 상황판 머리의 `이번 주 ▾` 에서 지난 주·이번 달·최근 3개월·전체·직접 고르기·개발 구간을 고를 수 있습니다.' },
            { re: /현황/, t: '🚦 **프로젝트 현황**은 사이드바 아래쪽 메뉴입니다. 프로젝트마다 일정 막대 한 줄로 단계·오늘 위치·다음 단계까지 남은 날·막힘/결정/지연 수를 보여 주고, 줄을 누르면 항목이 펼쳐집니다. 업무를 누르면 오른쪽에 상세 창(메일 원문까지)이 열립니다. 처음엔 나·열린 프로젝트만 보이니, 머리에서 범위와 사람을 바꾸세요.' },
            { re: /./, t: '🗂 **업무 플래너**는 사이드바 메뉴이고 첫 화면이 **상황판**입니다. 숫자 6칸(막힌 것·결정·요청·이번 주 마감·지연·메일 업무·JIRA)과 카드로 이번 주를 한눈에 봅니다. 업무를 누르면 오른쪽에 상세 창이 열리고, 일일 노트·주간 정리·캘린더·프로젝트 리뷰·JIRA·이슈 카드도 여기서 엽니다.' }
        ]
    };
    var P = window.QA_PLANNER;
    function bare(n) { return String(n || '').replace(/\.json$/i, '').trim(); }
    function lastAnswer() { return window._qaLastAnswer ? window._qaLastAnswer() : null; }
    function t00() { var d = new Date(); d.setHours(0, 0, 0, 0); return +d; }
    function ymd(t) { var d = new Date(t); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    function md(t) { var d = new Date(t); return t ? (d.getMonth() + 1) + '/' + d.getDate() : '-'; }
    function cell(v) { return String(v == null ? '' : v).replace(/\|/g, '/').replace(/\s+/g, ' ').trim(); }
    function cut(v, n) { v = cell(v); return v.length > n ? v.slice(0, n) + '…' : v; }
    function names(v) { return (window._addrSplitNames ? window._addrSplitNames(v) : String(v || '').split(',')).map(function (x) { return String(x || '').trim().toLowerCase(); }).filter(Boolean); }
    async function ident() {
        if (window.dailyEnsureIdentity) { try { await window.dailyEnsureIdentity(); } catch (e) { /* 이름만으로 */ } }
        if (window.dailyLoadRoster) { try { await window.dailyLoadRoster(); } catch (e) { /* 주소록만으로 */ } }
    }
    function roster() { return (window._dailyRoster ? window._dailyRoster() : []) || []; }
    function meKey() { return String((window._dailyMyKey ? window._dailyMyKey() : '') || window._appUserKey || '').toLowerCase(); }
    /** 말에 있는 팀원 — 없으면 나 */
    function person(q) {
        var m = roster().filter(function (r) { return r && r.name && q.indexOf(r.name) >= 0; })[0]; if (m) return String(m.key || '').toLowerCase() === meKey() && meKey() ? Object.assign({}, m, { me: true }) : m;      // 내 이름으로 물어도 '내 상황판' 과 같은 범위
        var w = (q.match(/[가-힣]{3}/g) || []).filter(function (x) { return window._addrFindByName && window._addrFindByName(x); })[0]; if (w) return { name: w, key: '', missing: true };
        var k = meKey(); return Object.assign({}, roster().filter(function (r) { return String(r.key || '').toLowerCase() === k; })[0] || { key: k, name: '' }, { me: true });
    }
    function nameSet(p) { var o = {}; [p.key, p.name].concat(p.aliases || []).forEach(function (n) { n = String(n || '').trim().toLowerCase(); if (n) o[n] = 1; }); return o; }
    function pName(r) { var k = ['_origDev', '_origT1', '_origT2', '_origT3', '_origT4'][r._level] || ''; return String((k ? r[k] : '') || (window._dailyRowName ? window._dailyRowName(r) : '') || '').replace(/\s*＊AI📧?\s*$/, '').trim(); }
    /** 열린 프로젝트(화면 값) + 나머지(파일) — 상황판과 같은 길 */
    // ⚠️ [2026-12-16 실측] 앱 파일 하나가 안 내려와 다른 프로젝트를 하나도 못 읽었는데 "0건" 이라고 자신 있게 답했다 → 못 읽은 수를 남겨 답에 붙이고, 많이 못 읽었으면 기억해 두지 않는다
    if (typeof window._qaSourcesFor === 'function' && !window._qaSourcesFor._noted) { var _sf0 = window._qaSourcesFor; window._qaSourcesFor = async function (q) { var g = await _sf0(q); if (g && /^⚠️/.test(String(g.note || ''))) window._qaScanNote = String(g.note); return g; }; window._qaSourcesFor._noted = 1; }
    function missed(errs, got) { if (errs && errs.length) window._qaScanMiss = { n: errs.length, got: got, e: String(errs[0] || '').slice(0, 90) }; }
    async function scan(tag, fn, mineOnly) {
        var out = [], on = bare(window.currentDriveFileName);
        if (on && window.globalData) out.push(fn({ project: on, rows: window.globalData, ci: window.colIdx, meta: window.projectMeta || {}, members3: (window.tabData || {}).projectMembers3 || [], open: true, jiraKeys: window._jiraProjectKeysOf ? window._jiraProjectKeysOf((window.tabData || {}).jiraLinksByUnit) : [] }));
        var r = await window.dailyScanMyProjects(tag, fn, function () {}, mineOnly ? {} : { onlyMyProjects: false });
        (r.results || []).forEach(function (x) { if (x && x.project && !out.some(function (y) { return y.project === x.project; })) out.push(x); });
        missed(r.errs, out.length); return { list: out, errs: r.errs || [] };
    }
    async function jiraOpen(jql, n) {
        try {
            if (window._jiraEnsureLogin) { var l = await window._jiraEnsureLogin(function () {}); if (l && l.ok === false) return null; }
            var d = await (await fetch(B + '/jira/search?maxResults=' + (n || 100) + '&jql=' + encodeURIComponent(jql))).json();
            return d && Array.isArray(d.issues) ? d : null;
        } catch (e) { return null; }
    }

    // ── 🚦 프로젝트 현황 ────────────────────────────────────────────────
    var _pj = null;
    async function views() {
        if (_pj && Date.now() - _pj.at < ((_pj.errs || []).length > 2 ? 0.5 : P.cacheMin) * 6e4) { missed(_pj.errs, _pj.V.length); return _pj; }
        var PS = window._projStatus; if (!PS || !PS.build) return null;
        await ident();
        var s = await scan('qa:status', function (c) {
            var ow = {}, m = c.meta || {}, add = function (v) { names(v).forEach(function (n) { ow[n] = 1; }); };
            add((c.entry || {}).assignee); Object.keys(m).forEach(function (k) { if (/담당자$/.test(k)) add(m[k]); }); (c.members3 || []).forEach(function (x) { if (x) add(x.name); });
            return { project: bare(c.project), digest: PS.digest(c.rows, c.ci), pm: String(m.프로젝트담당자 || (c.entry || {}).assignee || '').trim(), keys: c.jiraKeys || [], ow: ow, meta: m, m3: c.members3 || [] };
        });
        var cards = []; try { cards = ((await window.wbSummaries(undefined, '')) || {}).rows || []; } catch (e) { cards = []; }
        var map = {}; s.list.forEach(function (p) { (p.keys || []).forEach(function (k) { k = String(k).toUpperCase(); (map[k] = map[k] || []).push(p.project); }); });
        var ks = Object.keys(map), by = {}, J = ks.length ? await jiraOpen('project in (' + ks.join(',') + ') AND resolution = Unresolved ORDER BY updated DESC', 100) : null;
        ((J && J.issues) || []).forEach(function (i) { (map[String(i.key).split('-')[0]] || []).forEach(function (n) { (by[n] = by[n] || []).push(i); }); });
        var win = { from: t00() - (P.noteDays - 1) * DAY, to: t00() + DAY - 1 };
        var ctx = { cards: cards, jira: by, jiraWait: function (i) { return window._jiraWaitDays ? window._jiraWaitDays(i) : -1; }, isWeek: function () { return true; }, range: function () { return win; }, repaint: function () {} };
        try { await PS.loadNotes(ctx, win.from, win.to); } catch (e) { /* 노트 없이 */ }
        var V = s.list.map(function (p) { var v = PS.build(p.project, p.digest, ctx, win); v.pm = p.pm; v.ow = p.ow; v.keys = p.keys; v.meta = p.meta; v.m3 = p.m3; v.pg = PS.progress ? PS.progress(v) : null; return v; });
        V.sort(function (a, b) { return PS.lamps[a.lamp][2] - PS.lamps[b.lamp][2] || (a.dleft == null ? 1e9 : a.dleft) - (b.dleft == null ? 1e9 : b.dleft) || (a.name < b.name ? -1 : 1); });
        return (_pj = { at: Date.now(), V: V, errs: s.errs });
    }
    var EM = { red: '🔴', yellow: '🟡', green: '🟢', none: '⚪' }, NM = { red: '막힘 있음', yellow: '주의', green: '순조', none: '판단 못 함' };
    function dn(n) { return n == null ? '' : n > 0 ? 'D-' + n : n === 0 ? '오늘' : '진행 중'; }
    function nextTx(v) { return v.next ? v.next.name + ' ' + md(v.next.at) + ' (' + dn(v.dleft) + ')' : '날짜 없음'; }
    function item(x) {
        return '- ' + (x.kind === 'card' ? '🎯 카드 ' : x.kind === 'note' ? '📔 ' + (x.who || '') + ' 노트 ' : x.kind === 'jira' ? '🪐 ' : '') + cut(x.name || x.title, 60) + (x.text ? ' — ' + cut(x.text, 100) : '')
            + (x.end ? ' (마감 ' + md(x.end) + ')' : '') + (x.days > 0 ? ' · ' + x.days + '일째' : '') + (x.wait > 0 ? ' · 미응답 ' + x.wait + '일' : '');
    }
    function part(t, L, n) { return '**' + t + '** ' + L.length + '건' + (L.length ? '\n' + L.slice(0, n).map(item).join('\n') + (L.length > n ? '\n- 외 ' + (L.length - n) + '건' : '') : ''); }
    function detail(v, n) {
        return '🚦 **' + v.name + '** — ' + EM[v.lamp] + ' ' + NM[v.lamp] + ' · PM ' + (v.pm || '-') + '\n- ' + (v.dleft != null && v.dleft <= 0 ? '지금 단계' : '다음 단계') + ': ' + nextTx(v)
            + (v.pg ? '\n- 전체 일정 ' + ymd(v.pg.first) + ' ~ ' + ymd(v.pg.last) + ' 중 **' + v.pg.pct + '%** 지남 · 끝난 단계 ' + v.pg.done + '/' + v.pg.all + ' (날짜 기준이지 끝낸 일의 양은 아닙니다)' : '')
            + '\n\n' + [part('지금 막힌 것', v.blocked, n), part('결정할 것', v.decide, n) + (v.oldDecide ? '\n- 한 달 넘은 것 ' + v.oldDecide + '건은 뺐습니다' : ''),
                part(v.next ? v.next.name + ' 까지 남은 일' : '남은 일', v.left, n), part('마감 지난 것', v.late, n) + (v.oldLate ? '\n- 한 달 넘은 것 ' + v.oldLate + '건은 뺐습니다' : ''),
                v.link.length ? part('진행 중 카드 · JIRA', v.link, n) : ''].filter(Boolean).join('\n\n');
    }
    window._qaProjStatusView = async function (q) {
        var d = await views(); if (!d || !d.V.length) return null;
        var V = d.V, men = /전체|모든|우리\s*팀/.test(q) ? null : (window._qaProjMentioned ? await window._qaProjMentioned(q) : null);
        var ft = '\n\n_(화면 **프로젝트 현황**과 같은 계산 — AI 호출 0회)_' + (d.errs.length ? '\nℹ️ 못 읽은 프로젝트 ' + d.errs.length + '개' : '');
        if (men && men.entries && men.entries.length && men.entries.length <= 3) {
            var pick = men.entries.map(function (e) { return V.filter(function (v) { return v.name === bare(e.file_name); })[0]; }).filter(Boolean);
            if (pick.length) return pick.map(function (v) { return detail(v, pick.length > 1 ? 2 : P.top); }).join('\n\n---\n\n') + ft + '\n\n💡 같이 보면 좋은 것\n- ' + pick[0].name + ' 리스크 세 가지\n- 막힌 프로젝트 뭐야';
        }
        var lab = '우리 팀 진행 중 프로젝트', L = V, pn = person(q);
        if (!pn.me || /(^|\s)(내|제|나의)\s/.test(q)) {
            var who = nameSet(pn); L = L.filter(function (v) { return Object.keys(v.ow).some(function (o) { return who[o]; }); }); lab = (pn.me ? '내' : pn.name + ' 님') + ' 프로젝트';
        }
        var base = L, want = /막힌|막힘|막혀|빨간|빨강|위험/.test(q) ? 'red' : /주의|노란|노랑/.test(q) ? 'yellow' : /순조|초록|괜찮/.test(q) ? 'green' : /판단|날짜\s*없/.test(q) ? 'none' : '';
        if (want) L = L.filter(function (v) { return v.lamp === want; });
        var cnt = function (k) { return base.filter(function (v) { return v.lamp === k; }).length; };
        return '🚦 **프로젝트 현황** — ' + lab + ' ' + base.length + '개: 🔴 막힘 ' + cnt('red') + ' · 🟡 주의 ' + cnt('yellow') + ' · 🟢 순조 ' + cnt('green') + ' · ⚪ 판단 못 함 ' + cnt('none')
            + (L.length ? '\n\n| 상태 | 프로젝트 | 지금·다음 단계 | 일정 지남 | 막힘 | 결정 | 지연 | PM |\n|---|---|---|---|---|---|---|---|\n' + L.slice(0, 25).map(function (v) { return '| ' + [EM[v.lamp], v.name, nextTx(v), v.pg ? v.pg.pct + '%' : '-', v.blocked.length, v.decide.length, v.late.length, v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 25 ? '\n\n외 ' + (L.length - 25) + '개' : '') : (want ? '\n\n' + EM[want] + ' ' + NM[want] + '인 프로젝트가 없습니다.' : ''))
            + (want === 'red' && L.length ? '\n\n**막힌 내용**\n' + L.slice(0, 8).map(function (v) { return '- **' + v.name + '**: ' + v.blocked.slice(0, 2).map(function (x) { return cut(x.name || x.title, 45) + (x.text ? ' (' + cut(x.text, 60) + ')' : ''); }).join(' / ') + (v.blocked.length > 2 ? ' 외 ' + (v.blocked.length - 2) : ''); }).join('\n') : '')
            + '\n\n결정·지연은 최근 30일 안이 마감인 것만 셌습니다.' + ft + (L[0] ? '\n\n💡 같이 보면 좋은 것\n- ' + L[0].name + ' 프로젝트 현황\n- 신호등 기준이 뭐야' : '');
    };

    // ── 🗂 상황판 ───────────────────────────────────────────────────────
    window._qaBoardView = async function (q) {
        await ident(); var p = person(q);
        if (p.missing) return '🗂 **' + p.name + '** 님은 일일 노트 명단에 없어 상황판이 없습니다.\n\n명단에 있는 사람: ' + roster().filter(function (r) { return r.active !== false; }).map(function (r) { return r.name; }).join(', ');
        var t0 = t00(), dw = (new Date().getDay() + 6) % 7, off = /지난\s*주/.test(q) ? -7 : 0, from = t0 + (off - dw) * DAY, to = from + 7 * DAY - 1, set = nameSet(p), key = String(p.key || '').toLowerCase();
        var s = await scan('qa:board:' + key, function (c) {
            var out = [], ctx = { rows: c.rows, ci: c.ci, meta: c.meta || {}, members3: c.members3 || [], names: p.me ? undefined : set };
            (c.rows || []).forEach(function (r, i) {
                if (!i || !r || r._level === undefined) return;
                var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return;
                var a = r._calcStartTs || 0, e = r._calcPlanTs || 0; if (!a && !e) return;
                if (String(r[c.ci.status] || '').trim() === '완료' || !window._dailyIsMine(r, ctx)) return;
                var n = pName(r); if (!n) return;
                out.push({ p: bare(c.project), n: n, i: c.open ? i : -1, a: a || e, e: e || a, mail: !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)),
                    skip: !!(window._ganttMailSkipped && window._ganttMailSkipped(r, c.ci)), late: !!(window._ganttIsOverdue && window._ganttIsOverdue(r, c.ci, t0)) });
            });
            return { project: bare(c.project), L: out };
        }, p.me);      // 화면도 내 상황판은 내가 멤버인 프로젝트만 본다(다른 사람은 전부)
        var T = []; s.list.forEach(function (x) { T = T.concat(x.L || []); });
        var byE = function (a, b) { return a.e - b.e; };
        var due = T.filter(function (x) { return !(x.mail && x.skip) && x.e >= (off ? from : t0) && x.e <= to; }).sort(byE), late = T.filter(function (x) { return x.late; }).sort(byE);
        var mail = T.filter(function (x) { return x.mail && x.a >= from && x.a <= to; }).sort(function (a, b) { return b.a - a.a; });
        var cards = []; try { cards = ((await window.wbSummaries(undefined, p.me ? '' : key)) || {}).rows || []; } catch (e) { cards = []; }
        cards = cards.filter(function (c) { return c.status !== '완료' && !c.autoKey; });
        var notes = [];
        try { for (var d = from; d <= Math.min(to, t0 + DAY - 1); d += DAY) { var day = ymd(d + 36e5), doc = await window.dailyLoad(day, key); if (doc && (doc.items || []).length) notes.push({ d: day, it: doc.items }); } } catch (e) { /* 노트 없음 */ }
        var iss = []; notes.forEach(function (n) { if (!off && n.d !== ymd(t0)) return; n.it.forEach(function (x) { if (String(x.issue || '').trim()) iss.push({ d: n.d, n: x.name, t: x.issue }); }); });      // '막힌 것' 은 화면처럼 오늘 노트 기준
        var J = key ? await jiraOpen('assignee = "' + key.replace(/[^a-z0-9._-]/g, '') + '" AND resolution = Unresolved ORDER BY updated DESC', 20) : null;
        var bl = cards.filter(function (c) { return c.status === '막힘'; }), dc = cards.filter(function (c) { return c.status === '대기'; });
        var ln = function (x, f) { return '- ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + cut(x.n, 50) + ' — ' + cut(x.p, 34) + ' · ' + f; };
        var sec = function (t, L, f, n) { n = n || 4; return L.length ? '**' + t + '** ' + L.length + '건\n' + L.slice(0, n).map(f).join('\n') + (L.length > n ? '\n- 외 ' + (L.length - n) + '건' : '') : ''; };
        var body = [
            sec('막힌 것', bl.map(function (c) { return { c: c }; }).concat(iss), function (x) { return x.c ? '- 🎯 ' + cut(x.c.title, 60) + ' · ' + (x.c.statusDays || 0) + '일째' + (x.c.ask ? ' — ' + cut(x.c.ask, 80) : '') : '- 📔 ' + x.d.slice(5) + ' 노트 ' + cut(x.n, 40) + ' — ' + cut(x.t, 90); }),
            sec('결정·요청', dc, function (c) { return '- 🎯 ' + cut(c.title, 60) + ' · ' + (c.statusDays || 0) + '일째'; }),
            sec((off ? '지난 주' : '이번 주') + ' 마감', due, function (x) { return ln(x, '마감 ' + md(x.e)); }, 6),
            sec('지연', late, function (x) { return ln(x, '마감 ' + md(x.e)); }),
            sec('메일 업무', mail, function (x) { return ln(x, md(x.a)); }, 5),
            J && J.issues.length ? '**담당 JIRA** ' + (J.total || J.issues.length) + '건\n' + J.issues.slice(0, 4).map(function (i) { var w = window._jiraWaitDays ? window._jiraWaitDays(i) : -1; return '- ' + i.key + ' ' + cut(i.summary, 50) + (w > 0 ? ' · 미응답 ' + w + '일' : ''); }).join('\n') : '',
            '**일일 노트** ' + (notes.length ? notes.length + '일 작성 (' + notes.map(function (n) { return n.d.slice(5); }).join(', ') + ')' : (off ? '지난 주' : '이번 주') + '에 적은 것이 없습니다')
        ].filter(Boolean).join('\n\n');
        return '🗂 **' + (p.me ? '내' : p.name + ' 님') + ' 상황판** — ' + (off ? '지난 주' : '이번 주') + ' ' + md(from) + '~' + md(to)
            + '\n\n| 막힌 것 | 결정·요청 | 마감 | 지연 | 메일 업무 | 담당 JIRA |\n|---|---|---|---|---|---|\n| ' + [bl.length + iss.length, dc.length, due.length, late.length, mail.length, J ? (J.total || J.issues.length) : '확인 못 함'].join(' | ') + ' |\n\n' + body
            + '\n\n_(화면 **상황판**과 같은 판정, ' + (p.me ? '내가 멤버인 ' : '') + '프로젝트 ' + s.list.length + '개 — AI 호출 0회. 화면의 JIRA 칸은 기본이 "프로젝트 전체"라 숫자가 다를 수 있습니다)_' + (s.errs.length ? '\nℹ️ 못 읽은 프로젝트 ' + s.errs.length + '개' : '') + '\n\n💡 같이 보면 좋은 것\n- 프로젝트 현황\n- 막힌 프로젝트 뭐야';
    };
    /** 그 줄의 담당자 — 줄에 적힌 사람, 없으면 역할로 그 프로젝트의 사람 */
    function rowWho(r, meta, m3) {
        if (!r) return ''; var d = String(r._담당자 || '').trim(); if (d) return d; var o = [];
        String(r._담당구분 || '').split(',').forEach(function (k) { k = k.trim(); if (!k || !window._dailyCatAssignee) return; String(window._dailyCatAssignee(k, meta || {}, m3 || []) || '').split(',').forEach(function (n) { n = n.trim(); if (n && o.indexOf(n) < 0) o.push(n); }); });
        return o.join(', ');
    }
    // ⏳ 담당자가 아직 답하지 않은 JIRA 이슈 — 오래된 것부터
    window._qaJiraNoReply = async function (q) {
        var d = await views(); if (!d) return null; var V = d.V, men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null, pn = person(q), lab = '우리 팀 진행 중 프로젝트';
        if (men && men.entries && men.entries.length && men.entries.length <= 3) { var ns = men.entries.map(function (e) { return bare(e.file_name); }); V = V.filter(function (v) { return ns.indexOf(v.name) >= 0; }); lab = ns.join(', '); }
        var ks = [], own = {}; V.forEach(function (v) { (v.keys || []).forEach(function (k) { k = String(k).toUpperCase(); if (ks.indexOf(k) < 0) ks.push(k); own[k] = own[k] || v.name; }); }); if (!ks.length) return '⏳ ' + lab + '에는 JIRA 프로젝트 코드가 적혀 있지 않아 미응답 이슈를 찾을 수 없습니다.';
        var J = await jiraOpen('project in (' + ks.join(',') + ') AND resolution = Unresolved ORDER BY created ASC', 300); if (!J) return null;
        var L = J.issues; if (!pn.me || /(^|\s)(내|제|나의)\s/.test(q)) { var nm = String(pn.name || '').trim(); L = L.filter(function (i) { return nm && String(i.assignee || '').indexOf(nm) >= 0; }); lab = (pn.me ? '내' : nm + ' 님') + ' 담당'; }
        var need = L.filter(function (i) { return i.answered !== true && i.answered !== false; }).slice(0, 150), nt = function (s) { return String(s || '').replace(/\s+/g, ''); };      // 백엔드가 응답 여부를 안 주면 이슈마다 댓글을 읽어 같은 규칙으로 판정
        for (var bi = 0; bi < need.length; bi += 6) await Promise.all(need.slice(bi, bi + 6).map(async function (i) { try { var x = await (await fetch(B + '/jira/issue/' + encodeURIComponent(i.key))).json(); x = x.issue || x; if (!Array.isArray(x.comments)) return; var a = nt(i.assignee), r = nt(i.reporter || x.reporter); i.answered = x.comments.some(function (c) { var n = nt(c.author); return a ? n === a : n && n !== r; }); } catch (e) { /* 모름으로 둔다 */ } }));
        var unk = L.filter(function (i) { return i.answered !== true && i.answered !== false; }).length; if (unk && unk === L.length) return '⏳ JIRA 이슈의 댓글을 읽지 못해 응답 여부를 알 수 없습니다.';
        var W = L.map(function (i) { return { i: i, w: window._jiraWaitDays ? window._jiraWaitDays(i) : -1 }; }).filter(function (x) { return x.w >= 0; }).sort(function (a, b) { return b.w - a.w; }), by = {}; W.forEach(function (x) { var a = x.i.assignee || '담당 없음'; by[a] = (by[a] || 0) + 1; });
        return '⏳ **미응답 JIRA 이슈** — ' + lab + ': 미해결 ' + L.length + '건 중 **' + W.length + '건**' + (W.length ? '\n- 담당자별: ' + Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (k) { return k + ' ' + by[k]; }).join(' · ') + '\n\n| 이슈 | 제목 | 미응답 | 담당 | 프로젝트 |\n|---|---|---|---|---|\n' + W.slice(0, 25).map(function (x) { return '| ' + [x.i.key, cut(x.i.summary, 55), x.w + '일', x.i.assignee || '-', own[String(x.i.key).split('-')[0]] || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (W.length > 25 ? '\n\n외 ' + (W.length - 25) + '건' : '') : '') + (unk ? '\n\nℹ️ 응답 여부를 못 읽은 이슈 ' + unk + '건은 뺐습니다.' : '') + (J.total > J.issues.length ? '\n\n⚠️ 미해결 ' + J.total + '건 중 오래된 ' + J.issues.length + '건만 봤습니다.' : '') + '\n\n미응답은 등록 뒤 담당자 댓글이 한 번도 없는 이슈입니다. 메일이나 말로 답한 것은 알 수 없습니다.\n\n_(화면의 미응답 표시와 같은 판정 — AI 호출 0회)_';
    };
    // 📅 우리 팀 이번 주 마감인데 안 끝난 업무 — 사람별
    window._qaTeamDue = async function (q) {
        await ident(); var t0 = t00(), dw = (new Date().getDay() + 6) % 7, off = /다음\s*주/.test(q) ? 7 : /지난\s*주/.test(q) ? -7 : 0, a = /오늘/.test(q) ? t0 : t0 + (off - dw) * DAY, b = /오늘/.test(q) ? t0 + DAY - 1 : a + 7 * DAY - 1;
        var s = await scan('qa:teamdue:' + a, function (c) {
            var out = [], ms = 0; (c.rows || []).forEach(function (r, i) {
                if (!i || !r || r._level === undefined) return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return;
                var e = r._calcPlanTs || r._calcStartTs || 0; if (!e || e < a || e > b || String(r[c.ci.status] || '').trim() === '완료') return; var n = pName(r); if (!n) return;
                if (window._ganttMailSkipped && window._ganttMailSkipped(r, c.ci)) { ms++; return; }
                out.push({ p: bare(c.project), n: n, i: c.open ? i : -1, e: e, w: rowWho(r, c.meta, c.members3) || (String((c.meta || {}).프로젝트담당자 || '').trim() ? String(c.meta.프로젝트담당자).trim() + ' (PM)' : '담당 미지정') });
            }); return { project: bare(c.project), L: out, ms: ms };
        });
        var T = [], M = 0, by = {}; s.list.forEach(function (x) { T = T.concat(x.L || []); M += x.ms || 0; }); T.sort(function (x, y) { return x.e - y.e; }); T.forEach(function (x) { (by[x.w] = by[x.w] || []).push(x); });
        var ks = Object.keys(by).sort(function (x, y) { return by[y].length - by[x].length; });
        return '📅 **' + (/오늘/.test(q) ? '오늘' : off > 0 ? '다음 주' : off < 0 ? '지난 주' : '이번 주') + ' 마감(' + md(a) + '~' + md(b) + ')인데 안 끝난 업무** — 진행 중 프로젝트 ' + s.list.length + '개에서 **' + T.length + '건**' + (T.length ? '\n- 담당자별: ' + ks.map(function (k) { return k + ' ' + by[k].length; }).join(' · ') + '\n\n| 마감 | 업무 | 담당 | 프로젝트 |\n|---|---|---|---|\n' + T.slice(0, 30).map(function (x) { return '| ' + [md(x.e), (x.i >= 0 ? '#G' + x.i + ' ' : '') + cut(x.n, 45), x.w, x.p].map(cell).join(' | ') + ' |'; }).join('\n') + (T.length > 30 ? '\n\n외 ' + (T.length - 30) + '건' : '') : '') + (M ? '\n\n메일에서 들어온 업무 ' + M + '건은 뺐습니다. 날짜를 메일 분석이 정한 것이라 실제 마감이 아닐 수 있습니다.' : '') + (s.errs.length ? '\nℹ️ 못 읽은 프로젝트 ' + s.errs.length + '개' : '') + '\n\n담당이 안 적힌 업무는 그 프로젝트의 PM 으로 적고 (PM) 을 붙였습니다.\n\n_(간트 날짜와 상태 그대로 — AI 호출 0회)_';
    };
    // 👥 다음 단계까지 남은 일을 담당자별로
    window._qaLeftByWho = async function (q) {
        var d = await views(); if (!d) return null; var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null, n = men && men.entries && men.entries.length ? bare(men.entries[0].file_name) : bare(window.currentDriveFileName), v = d.V.filter(function (x) { return x.name === n; })[0]; if (!v) return null;
        if (!v.next) return '👥 **' + v.name + '** 는 간트에 다음 단계 날짜가 없어 남은 일을 셀 수 없습니다.';
        var by = {}, put = function (x, late) { var w = rowWho(x.row, v.meta, v.m3) || '담당이 안 적힌 업무 (PM ' + (v.pm || '-') + ')'; (by[w] = by[w] || []).push({ x: x, late: late }); }; v.late.forEach(function (x) { put(x, 1); }); v.left.forEach(function (x) { if (v.late.indexOf(x) < 0) put(x, 0); });
        var ks = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length; }), op = v.name === bare(window.currentDriveFileName), mb = {}, mt = 0;
        (v.mail || []).slice().sort(function (a, b) { return (b.start || 0) - (a.start || 0); }).forEach(function (x) { var w = rowWho(x.row, v.meta, v.m3) || '담당 모름'; (mb[w] = mb[w] || []).push(x); mt++; }); var mk = Object.keys(mb).sort(function (a, b) { return mb[b].length - mb[a].length; }).slice(0, 8);
        return '👥 **' + v.name + '** — ' + v.next.name + ' ' + md(v.next.at) + (v.next.end > v.next.at ? '~' + md(v.next.end) : '') + ' 까지 남은 일 ' + v.left.length + '건, 이미 지난 것 ' + v.late.length + '건' + (ks.length ? '\n\n' + ks.map(function (k) { return '**' + k + '** ' + by[k].length + '건\n' + by[k].slice(0, 6).map(function (o) { return '- ' + (o.late ? '🔴 ' : '') + (op && o.x.idx > 0 ? '#G' + o.x.idx + ' ' : '') + cut(o.x.name, 50) + ' · 마감 ' + md(o.x.end); }).join('\n') + (by[k].length > 6 ? '\n- 외 ' + (by[k].length - 6) + '건' : ''); }).join('\n\n') : '\n\n그때까지 마감인 업무가 없습니다.') + (v.oldLate ? '\n\n한 달 넘게 지난 것 ' + v.oldLate + '건은 뺐습니다.' : '') + (mk.length ? '\n\n---\n\n📧 **최근 메일에서 들어온 일** ' + mt + '건 — 마감은 메일 분석이 정한 것이라 참고만 하세요\n\n' + mk.map(function (k) { return '**' + k + '** ' + mb[k].length + '건\n' + mb[k].slice(0, 4).map(function (x) { return '- ' + (op && x.idx > 0 ? '#G' + x.idx + ' ' : '') + cut(x.name, 50) + ' · 마감 ' + md(x.end); }).join('\n') + (mb[k].length > 4 ? '\n- 외 ' + (mb[k].length - 4) + '건' : ''); }).join('\n\n') : '') + '\n\n간트의 단계 기준이고, 개요의 마일스톤 날짜와 다를 수 있습니다.\n\n_(화면 **프로젝트 현황**과 같은 계산 — AI 호출 0회)_';
    };
    // 📔 팀 노트의 막힌 일
    window._qaNoteIssues = async function (q) {
        await ident(); var t0 = t00(), dw = (new Date().getDay() + 6) % 7, days = []; if (/이번\s*주|요즘|최근/.test(q)) for (var d = t0 - dw * DAY; d <= t0; d += DAY) days.push(ymd(d + 36e5)); else days.push(ymd((/어제/.test(q) ? t0 - DAY : t0) + 36e5));
        var R = [], W = {}; for (var i = 0; i < days.length; i++) { var D = await window.dailyLoadDay(days[i]) || []; D.forEach(function (o) { var k = String(o.key || o.userKey || o.account || '').toLowerCase(), r = roster().filter(function (x) { return String(x.key || '').toLowerCase() === k; })[0], n = (r && r.name) || o.name || o.userName || k; if ((o.items || []).length) W[n] = 1; (o.items || []).forEach(function (x) { if (String(x.issue || '').trim()) R.push({ d: days[i], n: n, t: x.name, p: x.project, i: x.issue }); }); }); }
        var wn = Object.keys(W);
        return '📔 **팀 일일 노트의 막힌 일** (' + days.map(function (x) { return x.slice(5); }).join(', ') + ') — **' + R.length + '건**\n- 노트를 적은 사람 ' + wn.length + '명: ' + (wn.join(', ') || '없음') + (R.length ? '\n\n| 날짜 | 이름 | 업무 | 막힌 일 | 프로젝트 |\n|---|---|---|---|---|\n' + R.slice(0, 25).map(function (x) { return '| ' + [x.d.slice(5), x.n, cut(x.t, 40), cut(x.i, 120), bare(x.p) || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n적은 사람들의 막힌 일 칸은 비어 있습니다. 안 적은 사람에게 막힌 일이 없다는 뜻은 아닙니다.') + '\n\n_(일일 노트 그대로 — AI 호출 0회)_';
    };
    // 🎯 새로 만든 이슈 카드
    window._qaNewCards = async function (q) {
        await ident(); var t0 = t00(), dw = (new Date().getDay() + 6) % 7, from = /이번\s*달/.test(q) ? +new Date(new Date().getFullYear(), new Date().getMonth(), 1) : /오늘/.test(q) ? t0 : t0 - dw * DAY - (/지난\s*주/.test(q) ? 7 * DAY : 0), to = /지난\s*주/.test(q) ? t0 - dw * DAY - 1 : t0 + DAY - 1, R = [], n = 0;
        var fs = await window.nasAppFile.list('App_Config/WorkBundles') || [];
        for (var i = 0; i < fs.length; i++) { var f = String((fs[i] || {}).name || ''); if (!/\.json$/i.test(f)) continue; var x; try { x = await window.nasAppFile.get('App_Config/WorkBundles/' + f, { json: true }); } catch (e) { continue; } n++; var k = f.replace(/\.json$/i, '').toLowerCase(), r = roster().filter(function (y) { return String(y.key || '').toLowerCase() === k; })[0]; ((x && x.bundles) || []).forEach(function (b) { var t = Date.parse(b.createdAt || ''); if (t >= from && t <= to && b.auto !== 'jira' && String(b.title || '').trim()) R.push({ t: t, n: (r && r.name) || k, b: b }); }); }
        R.sort(function (a, b) { return b.t - a.t; });
        return '🎯 **' + md(from) + '~' + md(to) + ' 에 새로 만든 이슈 카드**: **' + R.length + '장**' + (R.length ? '\n\n| 만든 날 | 카드 | 상태 | 만든 사람 |\n|---|---|---|---|\n' + R.slice(0, 25).map(function (x) { return '| ' + [md(x.t), cut(x.b.title, 60), { '대기': '결정·요청', '완료': '해결', '진행': '진행 중' }[x.b.status] || x.b.status || '-', x.n].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n팀원 ' + n + '명의 카드 파일을 봤습니다. JIRA 에서 저절로 생긴 카드는 뺐습니다.\n\n_(AI 호출 0회)_';
    };
    // 💰 금형비 — M.C 의 TOOL 줄 개발비(NRE)
    window._qaTooling = async function (q) {
        var g = await window._qaSourcesFor(q), out = [], num = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }, usd = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
        (g && g.srcs || []).slice(0, 3).forEach(function (s) {
            var td = s.open ? window.tabData : s.td, U = (td || {}).mcRevisionsByUnit || { '': (td || {}).mcRevisions || {} }, T = [], last = [];
            Object.keys(U).forEach(function (u) { var rs = Object.keys(U[u] || {}).filter(function (k) { return /^R\d+$/.test(k); }).sort(function (a, b) { return a.slice(1) - b.slice(1); }), keep = null;
                rs.forEach(function (rv) { var sum = 0, ty = ''; (U[u][rv] || []).forEach(function (x) { if (!x || typeof x !== 'object') return; ty = x.type || ty; var it = String(x.item || ''); if (!/tool|금형|mold/i.test(it + ' ' + ty)) return; var m = 0; Object.keys(x).forEach(function (k) { if (/nre/i.test(k)) m = Math.max(m, num(x[k])); }); if (!m) return; sum += m; T.push([u || '-', rv, ty || '-', it || '-', usd(m), x.note || '']); }); if (sum) keep = [u || '-', rv, sum]; }); if (keep) last.push(keep); });
            out.push('💰 **' + s.file + '** 금형비' + (T.length ? '\n\n' + last.map(function (x) { return '- **' + x[0] + '**: 금액이 적힌 가장 최근 ' + x[1] + ' 기준 **' + usd(x[2]) + '**'; }).join('\n') + '\n\n| 모델 | 리비전 | 분류 | 항목 | 금형비 | 비고 |\n|---|---|---|---|---|---|\n' + T.map(function (r) { return '| ' + r.map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n재료비(M.C)의 금형 줄에 금액이 적힌 것이 없습니다.'));
        });
        return out.length ? out.join('\n\n---\n\n') + '\n\n재료비(M.C)에 적힌 견적·예상 금액이고, 실제로 지출한 금액은 앱에 없습니다.\n\n_(재료비(M.C) 표 그대로 — AI 호출 0회)_' : null;
    };
    // 📆 [2026-12-16 실측] "지지난주" 를 지난주로, "지난 금요일"·"3일 전" 을 무시하고 답했다 → 날짜 말은 여기 한 곳에서 읽는다(못 읽으면 null). past = 지난 일(메일 등)을 묻나
    function dayRange(q, past) {
        var s = String(q || ''), t = t00(), n = new Date(t), dw = (n.getDay() + 6) % 7, D7 = '월화수목금토일', sh = function (k) { var d = new Date(t); d.setDate(d.getDate() + k); return d.getTime(); }, one = function (a, l) { var dd = new Date(a); return [a, a + DAY - 1, l + '(' + '일월화수목금토'.charAt(dd.getDay()) + ')']; }, m;
        var ymdT = function (mo, da) { var y = n.getFullYear(), x = +new Date(y, mo - 1, da), g = (x - t) / DAY; if (g > 200 && past) x = +new Date(y - 1, mo - 1, da); else if (g < -200 && !past) x = +new Date(y + 1, mo - 1, da); return x; };
        if ((m = /(?<![\d.\/])(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})\s*일?\s*(?:부터|~|-|에서)\s*(?:(\d{1,2})\s*(?:월|\/)\s*)?(\d{1,2})\s*일?\s*(?:까지)?/.exec(s)) && +m[1] <= 12) { var a = ymdT(+m[1], +m[2]), b = ymdT(+(m[3] || m[1]), +m[4]); if (b >= a) return [a, b + DAY - 1, md(a) + '~' + md(b)]; }
        if ((m = /(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(전|이전|까지)/.exec(s)) && +m[1] <= 12) { var e8 = ymdT(+m[1], +m[2]) + (m[3] === '까지' ? DAY : 0); if (e8 > t) return [t, e8 - 1, '오늘부터 ' + md(e8 - DAY)]; }
        if (/글피/.test(s)) return one(sh(3), '글피'); if (/모레/.test(s)) return one(sh(2), '모레'); if (/내일/.test(s)) return one(sh(1), '내일'); if (/그끄저께/.test(s)) return one(sh(-3), '그끄저께'); if (/그저께|그제|엊그제/.test(s)) return one(sh(-2), '그저께'); if (/어제/.test(s)) return one(sh(-1), '어제');
        if ((m = /(?<![\d.])(\d{1,2}|하루|이틀|사흘|나흘)\s*(?:일)?\s*(전|뒤|후)(?!\s*(까지|부터))/.exec(s)) && (/일\s*(전|뒤|후)|하루|이틀|사흘|나흘/.test(m[0]))) { var k = { 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4 }[m[1]] || +m[1]; return one(sh(m[2] === '전' ? -k : k), k + '일 ' + m[2]); }
        var W = { 지지난: -2, 저저번: -2, 지난: -1, 저번: -1, 이번: 0, 금: 0, 다음: 1, 다다음: 2 }, wm = /(지지난|저저번|다다음|지난|저번|이번|다음)\s*주\s*(?:에\s*)?(?:([월화수목금토일])요일)?/.exec(s);
        if (wm) { var mo0 = sh(-dw + W[wm[1]] * 7); if (wm[2]) { var x0 = new Date(mo0); x0.setDate(x0.getDate() + D7.indexOf(wm[2])); return one(x0.getTime(), wm[1] + ' 주 '); } if (/^(지지난|저저번|다다음)$/.test(wm[1])) { var e0 = new Date(mo0); e0.setDate(e0.getDate() + 7); return [mo0, e0.getTime() - 1, wm[1] === '다다음' ? '다다음 주' : '지지난주']; } if (wm[1] === '이번' && /주\s*까지/.test(s)) return [t, sh(6 - dw) + DAY - 1, '오늘부터 이번 주까지']; return null; }
        if ((m = /(지난|저번|이번|다음|오는)?\s*([월화수목금토일])요일/.exec(s))) { var i = D7.indexOf(m[2]), g0 = i - dw; if (/지난|저번/.test(m[1] || '')) { if (g0 >= 0) g0 -= 7; } else if (m[1] === '다음') g0 += 7; else if (past && g0 > 0) g0 -= 7; else if (!past && g0 < 0) g0 += 7; return one(sh(g0), (m[1] ? m[1] + ' ' : '')); }
        if (/(이번\s*달|이달|월)\s*말\s*까지|월말까지/.test(s)) return [t, +new Date(n.getFullYear(), n.getMonth() + 1, 1) - 1, '오늘부터 이번 달 말까지']; if (/연말\s*까지|올해\s*안/.test(s)) return [t, +new Date(n.getFullYear() + 1, 0, 1) - 1, '오늘부터 연말까지'];
        if ((m = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(s)) && +m[1] <= 12) { var y0 = ymdT(+m[1], +m[2]); return one(y0, md(y0)); } return null;
    }
    window._qaDayRange = dayRange;
    function week(q) { var dr = null; try { dr = dayRange(q, /왔|온|보낸|보냈|생긴|닫힌|했|한\s*(일|거|것)|메일/.test(String(q))); } catch (e) { dr = null; } if (dr) return dr; var t0 = t00(), dw = (new Date().getDay() + 6) % 7, n = new Date(); if (/오늘/.test(q)) return [t0, t0 + DAY - 1, '오늘']; var hf = /(상|하)\s*반기/.exec(q); if (hf) { var yh = n.getFullYear() + (/내년/.test(q) ? 1 : 0), h2 = hf[1] === '하'; return [+new Date(yh, h2 ? 6 : 0, 1), +new Date(yh, h2 ? 12 : 6, 1) - 1, yh + '년 ' + hf[1] + '반기']; } var mN = /(^|[^\d])(1[0-2]|[1-9])\s*월(?!\s*\d{1,2}\s*일)/.exec(q); if (mN) { var mi = +mN[2] - 1, yN = n.getFullYear() + (mi < n.getMonth() - 6 ? 1 : mi > n.getMonth() + 6 ? -1 : 0); return [+new Date(yN, mi, 1), +new Date(yN, mi + 1, 1) - 1, (yN !== n.getFullYear() ? yN + '년 ' : '') + (mi + 1) + '월']; } if (/내일/.test(q)) return [t0 + DAY, t0 + 2 * DAY - 1, '내일']; if (/이번\s*달/.test(q)) return [+new Date(n.getFullYear(), n.getMonth(), 1), +new Date(n.getFullYear(), n.getMonth() + 1, 1) - 1, '이번 달']; if (/(지난|저번)\s*달/.test(q)) return [+new Date(n.getFullYear(), n.getMonth() - 1, 1), +new Date(n.getFullYear(), n.getMonth(), 1) - 1, '지난달']; if (/다음\s*달/.test(q)) return [+new Date(n.getFullYear(), n.getMonth() + 1, 1), +new Date(n.getFullYear(), n.getMonth() + 2, 1) - 1, '다음 달']; var o = /다음\s*주/.test(q) ? 7 : /(지난|저번)\s*주/.test(q) ? -7 : 0; return [t0 + (o - dw) * DAY, t0 + (o - dw + 7) * DAY - 1, o > 0 ? '다음 주' : o ? '지난주' : '이번 주']; }
    // 📦 기간 안에 나가는(출고·납품) 프로젝트
    window._qaShipNext = async function (q) {
        var w = week(q), a = w[0], b = w[1], MS = /(DELIVERY|EX-?\s*WORK|\bETD\b|\bETA\b|SHIP)/i, KO = /(샘플|시제품|제품|sample|proto).{0,12}(출고|발송|납품|선적)|출고\s*(예정|일)/i;
        var s = await scan('qa:ship:' + a + ':' + b, function (c) { var L = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined || String(r[c.ci.status] || '').trim() === '완료') return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; var n = pName(r), e = r._calcPlanTs || 0, st = r._calcStartTs || e, mail = !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)); if (!n) return; if (!mail && MS.test(n) && e >= a && e <= b) L.push({ n: n, t: e, k: '간트 일정', i: c.open ? i : -1 }); else if (mail && KO.test(n) && Math.max(e, st) >= t00() - 14 * DAY) { var x = window._mailContentParse && c.ci.content >= 0 ? window._mailContentParse(r[c.ci.content]) || {} : {}; L.push({ n: n, t: st, k: '메일', i: c.open ? i : -1, c: x.core || '' }); } }); return { project: bare(c.project), L: L }; });
        var G = [], M = []; s.list.forEach(function (x) { (x.L || []).forEach(function (y) { (y.k === '메일' ? M : G).push(Object.assign({ p: x.project }, y)); }); }); G.sort(function (x, y) { return x.t - y.t; }); M.sort(function (x, y) { return y.t - x.t; });
        return '📦 **' + w[2] + ' (' + md(a) + '~' + md(b) + ') 출고·납품 일정** — 간트 기준 **' + G.length + '건**' + (G.length ? '\n\n| 날짜 | 프로젝트 | 일정 |\n|---|---|---|\n' + G.slice(0, 25).map(function (x) { return '| ' + [md(x.t), x.p, (x.i >= 0 ? '#G' + x.i + ' ' : '') + x.n].map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n그 기간이 날짜인 출고·납품 일정은 간트에 없습니다.') + (M.length ? '\n\n**최근 2주 메일에 나온 출고 이야기** ' + M.length + '건 (날짜는 내용을 확인해 주세요)\n' + M.slice(0, 8).map(function (x) { return '- ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + x.p + ' · ' + cut(x.n, 40) + (x.c ? ' — ' + cut(x.c, 110) : ''); }).join('\n') : '') + '\n\n간트의 출고 날짜는 표준 일정에서 계산된 것이 많아 실제 출고일과 다를 수 있습니다.\n\n_(진행 중 프로젝트 ' + s.list.length + '개 — AI 호출 0회)_';
    };
    // 🏅 인증 진행 중인 프로젝트
    window._qaCertNow = async function (q) {
        var t0 = t00(), CT = /^(UL|CE|CB|FCC|KC|PSE|CCC|EMC|SABS|RoHS|BIS|CERTIFICATION|인증)\b|^인증/i, CM = /성적서|인증|\bUL\b|\bCB\b|\bFCC\b|\bEMC\b/i;
        var s = await scan('qa:cert', function (c) { var L = [], M = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var nx = c.rows[i + 1], leaf = !(nx && typeof nx._level === 'number' && nx._level > r._level); if (!leaf) return; var n = pName(r), st = r._calcStartTs || 0, e = r._calcPlanTs || st, dn0 = String(r[c.ci.status] || '').trim() === '완료'; if (!n) return; if (window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)) { if (CM.test(n) && st >= t0 - 14 * DAY && st <= t0 + DAY) M.push({ n: n, t: st, i: c.open ? i : -1 }); } else if (!dn0 && CT.test(n) && st && st <= t0 + DAY) L.push({ n: n.replace(/\*$/, ''), s: st, e: e }); }); M.sort(function (a, b) { return b.t - a.t; }); return { project: bare(c.project), L: L, M: M, pm: String((c.meta || {}).프로젝트담당자 || '') }; });
        var R = s.list.map(function (x) { var now = x.L.filter(function (y) { return y.e >= t0; }), late = x.L.filter(function (y) { return y.e < t0; }); return { p: x.project, pm: x.pm, now: now, late: late, M: x.M || [] }; }), A = R.filter(function (x) { return x.now.length; }).sort(function (a, b) { return b.M.length - a.M.length || a.now[0].e - b.now[0].e; }), B2 = R.filter(function (x) { return !x.now.length && x.M.length; }).sort(function (a, b) { return b.M.length - a.M.length; }), O = R.filter(function (x) { return !x.now.length && !x.M.length && x.late.length; });
        var nm = function (L) { var o = []; L.forEach(function (y) { var t = y.n + ' ~' + md(y.e); if (o.indexOf(t) < 0) o.push(t); }); return o.slice(0, 4).join(', ') + (o.length > 4 ? ' 외 ' + (o.length - 4) : ''); }, ml = function (x) { return x.M.length ? x.M.length + '건 · ' + md(x.M[0].t) + ' ' + cut(x.M[0].n, 36) : '-'; };
        return '🏅 **인증 일정이 지금 걸쳐 있는 프로젝트: ' + A.length + '개**' + (A.length ? '\n\n| 프로젝트 | 간트 인증 일정 | 최근 2주 인증 메일 | PM |\n|---|---|---|---|\n' + A.slice(0, 25).map(function (x) { return '| ' + [x.p, nm(x.now), ml(x), x.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + (B2.length ? '\n\n**간트 일정은 안 걸치지만 최근 인증 메일이 오간 프로젝트** ' + B2.length + '개\n' + B2.slice(0, 10).map(function (x) { return '- ' + x.p + ' — ' + ml(x) + (x.late.length ? ' (간트 인증 일정은 ' + nm(x.late.slice(0, 2)) + ' 로 지남, 완료 표시 없음)' : ''); }).join('\n') : '') + (O.length ? '\n\n간트 인증 일정이 지났는데 완료 표시가 없는 프로젝트가 ' + O.length + '개 더 있습니다: ' + O.slice(0, 10).map(function (x) { return x.p; }).join(', ') + (O.length > 10 ? ' 외' : '') : '') + '\n\n인증이 실제로 끝났는지는 간트 상태를 바꿔야 앱이 압니다.\n\n_(진행 중 프로젝트 ' + s.list.length + '개 — AI 호출 0회)_';
    };
    // 👤 그 고객사를 우리 팀에서 맡은 사람
    window._qaCustOwner = async function (q) {
        var d = await views(); if (!d) return null; var cu = window._qaCustIn ? await window._qaCustIn(q) : '', cn = String((cu && cu.name) || cu || '').trim() || ((q.match(/[A-Za-z][A-Za-z0-9&]{2,}/) || [])[0] || ''); if (!cn) return null;
        var re = new RegExp('(^|[^a-z0-9])' + cn.replace(/[^\w&]/g, '') + '([^a-z0-9]|$)', 'i'), V = d.V.filter(function (v) { return re.test(String((v.meta || {}).고객사 || '')) || re.test(v.name.replace(/_/g, ' ')); }); if (!V.length) return null;
        var R = ['프로젝트담당자', '기구담당자', 'HW담당자', 'FW담당자', '영업담당자'], pm = {}; V.forEach(function (v) { var k = v.pm || '안 적힘'; pm[k] = (pm[k] || 0) + 1; }); var role = function (v, re2) { var m = v.meta || {}, k = Object.keys(m).filter(function (x) { return /담당자$/.test(x) && re2.test(x) && String(m[x] || '').trim(); })[0]; return k ? m[k] : '-'; };
        return '👤 **' + cn + '** 진행 중 프로젝트 ' + V.length + '개 — PM: ' + Object.keys(pm).sort(function (a, b) { return pm[b] - pm[a]; }).map(function (k) { return '**' + k + '** ' + pm[k] + '개'; }).join(' · ') + '\n\n| 프로젝트 | PM | 기구 | 회로 | 영업 |\n|---|---|---|---|---|\n' + V.slice(0, 20).map(function (v) { return '| ' + [v.name, v.pm || '-', role(v, /기구/), role(v, /회로|HW|H\/W|하드/i), role(v, /영업/)].map(cell).join(' | ') + ' |'; }).join('\n') + (V.length > 20 ? '\n\n외 ' + (V.length - 20) + '개' : '') + '\n\n_(프로젝트 개요의 멤버 그대로 — AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + V[0].name + ' 프로젝트 현황';
    };
    // 🕘 그 프로젝트에 최근 있었던 일
    window._qaProjRecent = async function (q) {
        var d = await views(); if (!d) return null; var n = (await projNames(q, d.V))[0] || ''; if (!n) return null; var v = d.V.filter(function (x) { return x.name === n; })[0]; if (!v) return null;
        var s = await scan('qa:recent:' + n, function (c) { if (bare(c.project) !== n) return { project: bare(c.project), L: [] }; var L = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined || !(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci))) return; var x = window._mailContentParse ? window._mailContentParse(r[c.ci.content]) || {} : {}, t = r._calcStartTs || 0; if (t && t <= t00() + DAY) L.push({ n: pName(r), t: t, i: c.open ? i : -1, c: x.core || '', b: x.issue || '', w: rowWho(r, c.meta, c.members3) }); }); L.sort(function (a, b) { return b.t - a.t; }); return { project: bare(c.project), L: L.slice(0, 300) }; });
        var L = ((s.list.filter(function (x) { return x.project === n; })[0] || {}).L || []), R = L.filter(function (x) { return x.t >= t00() - 14 * DAY; }), lab = '최근 2주'; if (!R.length) { R = L.slice(0, 5); lab = '가장 최근'; }
        return '🕘 **' + n + '** ' + lab + ' — ' + EM[v.lamp] + ' ' + NM[v.lamp] + ' · ' + (v.dleft != null && v.dleft <= 0 ? '지금' : '다음') + ' ' + nextTx(v) + ' · PM ' + (v.pm || '-') + '\n\n' + (R.length ? '**메일에서 들어온 일** ' + R.length + '건\n' + R.slice(0, 8).map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + '**' + cut(x.n, 45) + '**' + (x.w ? ' (' + x.w + ')' : '') + (x.c ? ' — ' + cut(x.c, 150) : '') + (x.b ? '\n  - 막힌 일: ' + cut(x.b, 110) : ''); }).join('\n') + (R.length > 8 ? '\n- 외 ' + (R.length - 8) + '건' : '') : '메일에서 들어온 일이 없습니다.') + '\n\n' + [v.blocked.length ? part('지금 막힌 것', v.blocked, 3) : '', v.decide.length ? part('결정할 것', v.decide, 3) : '', v.link.length ? part('진행 중 카드 · JIRA', v.link, 4) : ''].filter(Boolean).join('\n\n') + '\n\n_(간트의 메일 업무와 프로젝트 현황 — AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + n + ' 프로젝트 현황\n- ' + n + ' 리스크 세 가지';
    };
    /** 프로젝트 → 지금 걸쳐 있는 간트 단계 글 */
    window._qaGanttStage = async function () { var d = await views(), o = {}; if (d) d.V.forEach(function (v) { if (v.next) o[v.name] = cell(v.next.name) + ' ' + md(v.next.at) + (v.next.end > v.next.at ? '~' + md(v.next.end) : '') + ' (' + dn(v.dleft) + ')'; }); return o; };
    // 📄 가승인원(정식 승인원 안 올라온) 자재 — SAP 이 매주 보내는 전사 목록 메일을 그 프로젝트 BOM·담당자와 맞댄다
    window._qaProvApproval = async function (q) {
        await ident(); var s = await scan('qa:prov', function (c) { var M = []; (c.rows || []).forEach(function (r) { if (r && r._mailRaw && /가승인원 자재 확인/.test(String(r[c.ci.content] || ''))) M.push({ t: r._calcStartTs || 0, mr: r._mailRaw }); }); M.sort(function (a, b) { return b.t - a.t; }); return { project: bare(c.project), M: M.slice(0, 1) }; });
        var best = null; s.list.forEach(function (x) { (x.M || []).forEach(function (m) { if (!best || m.t > best.t) best = m; }); }); if (!best) return null;
        var o = window._mbFullBody ? await window._mbFullBody(best.mr) : null, body = String((o && o.body) || best.mr.body2000 || ''), T = body.split(/\r?\n/).map(function (l) { return l.split(/[│|]/).map(function (x) { return x.trim(); }); }).filter(function (r) { return /^\d{6}$/.test(r[0] || '') && r.length >= 8; }).map(function (r) { return { code: r[0], name: r[2], dev: r[6], ok: r[7], late: parseInt(r[8], 10) || 0 }; }); if (!T.length) return null;
        var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null, pn = person(q), L = T, lab = '전사', note = '', tm = /(\d)\s*팀/.exec(q);
        if (men && men.entries && men.entries.length) {
            var g = await window._qaSourcesFor(q), src = (g && g.srcs || [])[0], td = src ? (src.open ? window.tabData : src.td) || {} : {}, set = {}; (JSON.stringify([td.bomByUnit || {}, td.elecBomByType || {}]).match(/(?:^|[^0-9])(\d{6})(?![0-9])/g) || []).forEach(function (x) { set[x.replace(/\D/g, '')] = 1; });
            var n = Object.keys(set).length; lab = src ? src.file : ''; if (!n) return '📄 **' + lab + '** 에는 앱에 저장된 BOM 이 없어 가승인원 자재를 골라낼 수 없습니다. BOM 을 한 번 조회하면 볼 수 있습니다.';
            L = T.filter(function (x) { return set[x.code]; }); note = '저장된 BOM 의 자재와 코드로 맞댔습니다.';
        } else if (tm || /우리\s*팀/.test(q)) { var tn = tm ? tm[1] : ((String((roster().filter(function (r) { return String(r.key || '').toLowerCase() === meKey(); })[0] || {}).team || '').match(/\d/) || [])[0] || ''); L = T.filter(function (x) { return tn && x.dev.indexOf(tn + '팀') >= 0; }); lab = tn + '팀'; }
        else if (!pn.me || /(^|\s)(내|제|나)\s/.test(q)) { L = T.filter(function (x) { return pn.name && x.dev.indexOf(pn.name) >= 0; }); lab = pn.name + ' 님 담당'; }
        L.sort(function (a, b) { return b.late - a.late; }); var row = function (x) { return '| ' + [x.code, cut(x.name, 48), x.dev, x.late + '일'].map(cell).join(' | ') + ' |'; };
        return '📄 **' + lab + ' 가승인원 자재** (정식 승인원이 아직 안 올라온 것) — **' + L.length + '건**' + (L.length ? '\n\n| 자재 | 내역 | 개발 담당 | 지연 |\n|---|---|---|---|\n' + L.slice(0, 25).map(row).join('\n') + (L.length > 25 ? '\n\n외 ' + (L.length - 25) + '건' : '') : '\n\nSAP 이 ' + md(best.t) + ' 에 보낸 전사 목록(' + T.length + '건)에 해당하는 자재가 없습니다.') + '\n\n근거: SAP 가승인원 알림 메일 ' + md(best.t) + ' 자, 전사 ' + T.length + '건.' + (note ? ' ' + note : '') + ' 승인원을 한 번도 안 올린 자재는 이 목록에 안 나올 수 있습니다.\n\n_(AI 호출 0회)_';
    };
    // 📐 크기로 찾는 프로젝트 목록
    window._qaInchList = async function (q) {
        var m = /(\d{1,3}(?:\.\d)?)\s*(인치|inch|")/i.exec(q), d = await views(); if (!m || !d) return null; var n = parseFloat(m[1]), ix = []; try { ix = (await window._msLoadProjectIndex()) || []; } catch (e) { ix = []; }
        var sz = {}; ix.forEach(function (e) { sz[bare(e.file_name)] = e.inch; }); var hit = function (v) { return (String(sz[v.name] || '').match(/\d+(\.\d+)?/g) || []).concat((v.name.match(/_(\d{1,3}(\.\d)?)$/) || []).slice(1, 2)).some(function (x) { var y = parseFloat(x); return m[1].indexOf('.') >= 0 ? Math.abs(y - n) < 0.05 : Math.abs(y - n) < 0.6; }); };
        var L = d.V.filter(hit), no = d.V.filter(function (v) { return !String(sz[v.name] || '').trim() && !/_(\d{1,3}(\.\d)?)$/.test(v.name); });
        return '📐 진행 중인 **' + m[1] + '인치** 프로젝트: **' + L.length + '개**' + (L.length ? '\n\n| 프로젝트 | 크기 | 지금·다음 단계 | PM |\n|---|---|---|---|\n' + L.map(function (v) { return '| ' + [v.name, sz[v.name] || '-', nextTx(v), v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + (no.length ? '\n\n크기가 안 적힌 프로젝트 ' + no.length + '개는 확인하지 못했습니다: ' + no.slice(0, 8).map(function (v) { return v.name; }).join(', ') + (no.length > 8 ? ' 외' : '') : '') + '\n\n_(프로젝트 개요의 인치 칸 — AI 호출 0회)_';
    };
    // 📈 JIRA 이슈가 늘었나 — 이번 달과 지난달(같은 날까지)
    window._qaJiraTrend = async function (q) {
        var d = await views(); if (!d) return null; var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null, V = d.V, lab = '우리 팀 진행 중 프로젝트'; if (men && men.entries && men.entries.length && men.entries.length <= 3) { var ns = men.entries.map(function (e) { return bare(e.file_name); }); V = V.filter(function (v) { return ns.indexOf(v.name) >= 0; }); lab = ns.join(', '); }
        var own = {}, ks = []; V.forEach(function (v) { (v.keys || []).forEach(function (k) { k = String(k).toUpperCase(); if (ks.indexOf(k) < 0) { ks.push(k); own[k] = v.name; } }); }); if (!ks.length) return null;
        var n = new Date(), a = +new Date(n.getFullYear(), n.getMonth(), 1), p = +new Date(n.getFullYear(), n.getMonth() - 1, 1), J = await jiraOpen('project in (' + ks.join(',') + ') AND created >= "' + ymd(p) + '" ORDER BY created DESC', 500), R = await jiraOpen('project in (' + ks.join(',') + ') AND resolved >= "' + ymd(p) + '"', 500); if (!J) return null;
        var day = n.getDate(), T = J.issues.map(function (i) { var t = Date.parse(String(i.created).slice(0, 10) + 'T00:00:00'); return { k: String(i.key).split('-')[0], now: t >= a, same: t >= a || new Date(t).getDate() <= day, i: i }; }), N = T.filter(function (x) { return x.now; }), O = T.filter(function (x) { return !x.now; }), Os = O.filter(function (x) { return x.same; }), by = {}; T.forEach(function (x) { var o = by[x.k] = by[x.k] || [0, 0]; if (x.now) o[0]++; else if (x.same) o[1]++; });
        var df = N.length - Os.length; return '📈 **JIRA 새 이슈** — ' + lab + '\n\n- 이번 달 (1~' + day + '일): **' + N.length + '건**\n- 지난달 같은 기간 (1~' + day + '일): **' + Os.length + '건** · 지난달 전체 ' + O.length + '건\n- 같은 기간끼리 견주면 **' + (df > 0 ? df + '건 늘었습니다' : df < 0 ? -df + '건 줄었습니다' : '같습니다') + '**' + (R ? '\n- 지난달 1일부터 지금까지 해결된 것: ' + (R.total || R.issues.length) + '건' : '') + '\n\n| 프로젝트 | 이번 달 | 지난달 같은 기간 |\n|---|---|---|\n' + Object.keys(by).sort(function (x, y) { return by[y][0] - by[x][0] || by[y][1] - by[x][1]; }).slice(0, 15).map(function (k) { return '| ' + [own[k] + ' (' + k + ')', by[k][0], by[k][1]].map(cell).join(' | ') + ' |'; }).join('\n') + (J.total > J.issues.length ? '\n\n⚠️ ' + J.total + '건 중 최근 ' + J.issues.length + '건만 셌습니다.' : '') + '\n\n_(JIRA 등록일로 셈 — AI 호출 0회)_';
    };
    // 🧩 두 프로젝트가 같은 주요자재를 쓰나
    window._qaSameMat = async function (q) {
        q = await pairQ(q);
        var g = await window._qaSourcesFor(q), S2 = (g && g.srcs || []).slice(0, 4); if (S2.length < 2) return null; var K = [['패널', /^panel$/i, /패널|panel/i], ['AD 보드', /^ad board$/i, /ad\s*(보드|board|bd)/i], ['컨버터', /^converter$/i, /컨버터|converter/i], ['터치 컨트롤러', /^touch ctrl$/i, /터치\s*컨트롤러|touch\s*c/i], ['터치·글라스', /^tsp/i, /글라스|glass|tsp|터치\s*(센서|패널)/i]], W = K.filter(function (k) { return k[2].test(q); }); if (!W.length) W = K;
        var get = function (s, k) { var td = (s.open ? window.tabData : s.td) || {}, o = []; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (k[1].test(String(x.category || '').trim()) && x.description && !/^[-\s]*$/.test(x.description)) o.push({ u: m.unitId || '', pn: ((String(x.ktkPn || '') + ' ' + x.description).match(/\b\d{6}\b/) || [])[0] || '', d: String(x.description).replace(/^\s*\d{6}[\s_]*/, '') }); }); }); return o; };
        return W.map(function (k) { var A = S2.map(function (s) { return { f: s.file, L: get(s, k) }; }), c = {}; A.forEach(function (a) { var seen = {}; a.L.forEach(function (x) { var id = x.pn || x.d.toUpperCase().replace(/\s+/g, ''); if (!seen[id]) { seen[id] = 1; (c[id] = c[id] || []).push(a.f); } }); }); var same = Object.keys(c).filter(function (x) { return c[x].length > 1; }), miss = A.filter(function (a) { return !a.L.length; }); return '🧩 **' + k[0] + '** — ' + (miss.length ? miss.map(function (a) { return a.f; }).join(', ') + ' 에 안 적혀 있어 견줄 수 없습니다' : same.length ? '**같은 것을 씁니다** (' + same.join(', ') + ')' : '**서로 다릅니다**') + '\n' + A.map(function (a) { return '- ' + a.f + ': ' + (a.L.length ? a.L.map(function (x) { return (x.u ? x.u + ' ' : '') + (x.pn ? x.pn + ' ' : '') + cut(x.d, 60); }).join(' / ') : '안 적힘'); }).join('\n'); }).join('\n\n') + '\n\n_(프로젝트 개요의 주요자재, 자재코드로 견줌 — AI 호출 0회)_';
    };
    // 🏷 자재 제조사·담당·단가 — 저장된 BOM(모든 프로젝트)에서 먼저, 없으면 SAP
    window._qaMatMaker = async function (q) {
        var codes = (q.match(/\b\d{6}\b/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 5), g = await window._qaSourcesFor('모든 프로젝트 업무'), F = {}; if (!codes.length) return null;
        (g && g.srcs || []).forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}; [td.bomByUnit || {}, td.elecBomByType || {}].forEach(function (U) { Object.keys(U).forEach(function (u) { ((U[u] || {}).rows || []).forEach(function (r) { var c = String((r && r.IDNRK) || '').trim(); if (codes.indexOf(c) < 0) return; var o = F[c] = F[c] || { r: r, p: [], at: (U[u] || {}).fetchedAt }; if (!String(o.r.MFRPN || '').trim() && String(r.MFRPN || '').trim()) o.r = r; if (o.p.indexOf(s.file) < 0) o.p.push(s.file); }); }); }); });
        var out = []; for (var i = 0; i < codes.length; i++) {
            var c = codes[i], o = F[c], r = o && o.r, src = '저장된 BOM'; if (!r || !String(r.MFRPN || '').trim()) { try { var d = await (await fetch(B + '/sap-material-rows?materials=' + c)).json(), x = ((d && (d.materials || d.rows)) || [])[0]; if (x) { r = Object.assign({}, r || {}, x); src = 'SAP'; } } catch (e) { /* BOM 값만 */ } }
            if (!r) { out.push('🏷 **' + c + '** — 저장된 BOM 과 SAP 에서 찾지 못했습니다.'); continue; } var num = function (v) { return parseFloat(String(v || '').replace(/,/g, '')) || 0; }, pr = num(r.STPRS1) / (num(r.PEINH1) || 1);
            out.push('🏷 **' + c + '** ' + cell(String(r.OJTXP || r.MAKTX || '').replace(/=$/, '') + (r.ZTEXT || '')) + '\n- 제조사: **' + (String(r.MFRPN || '').trim() || '안 적혀 있음') + '**' + (r.WGBEZ60 ? '\n- 자재그룹: ' + cell(r.WGBEZ60) : '') + (r.FERTH ? '\n- 개발 담당: ' + cell(r.FERTH) : '') + (pr ? '\n- 표준단가: ' + pr.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' KRW' : '') + (o ? '\n- 쓰는 프로젝트(저장된 BOM): ' + o.p.join(', ') : '') + '\n- 근거: ' + src);
        }
        return out.join('\n\n') + '\n\n_(AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + codes[0] + ' 재고랑 단가';
    };
    // 🔢 앞 답 표에서 N번째 프로젝트
    function nthProj(q) {
        var m = /(첫|두|세|네|다섯|\d+|마지막)\s*(번?째|번)?/.exec(q), la = lastAnswer(), T = String((la && la.text) || '').split('\n').filter(function (l) { return /^\s*\|/.test(l); }); if (!m || T.length < 3) return ''; var H = T[0].split('|').map(function (x) { return x.trim(); }), c = H.indexOf('프로젝트'); if (c < 0 || H.indexOf('업무') >= 0 || H.indexOf('이슈') >= 0 || H.indexOf('일정') >= 0) return '';
        var R = []; for (var i = 2; i < T.length; i++) { var x = T[i].split('|').map(function (y) { return y.trim(); }); if (x.length !== H.length) break; R.push(x[c]); } var n = { '첫': 1, '두': 2, '세': 3, '네': 4, '다섯': 5 }[m[1]] || (m[1] === '마지막' ? R.length : +m[1]); return R[n - 1] || '';
    }
    window._qaNthProj = async function (q) { var n = nthProj(q); return n ? await window._qaProjStatusView(n + ' 프로젝트 현황') : null; };
    // ❓ JIRA 증감 답 다음의 "왜" — 까닭은 자료에 없으므로 무엇이 등록됐는지만
    window._qaTrendWhy = async function () {
        var t = String((lastAnswer() || {}).text || ''), ks = (t.match(/\(([A-Z]{3,})\)/g) || []).map(function (x) { return x.replace(/[()]/g, ''); }).filter(function (x, i, a) { return a.indexOf(x) === i; }); if (!ks.length) return null; var n = new Date(), p = new Date(n.getFullYear(), n.getMonth() - 1, 1), J = await jiraOpen('project in (' + ks.join(',') + ') AND created >= "' + ymd(+p) + '" ORDER BY created DESC', 100); if (!J) return null;
        return '❓ 왜 늘거나 줄었는지는 JIRA 에 적혀 있지 않아 **알 수 없습니다.** 대신 그 기간에 무엇이 등록됐는지 보여 드립니다. 신뢰성 시험 기간에 몰려 등록되는 일이 많으니 시험 일정과 맞춰 보세요.\n\n| 등록일 | 이슈 | 제목 | 등록한 사람 |\n|---|---|---|---|\n' + J.issues.slice(0, 20).map(function (i) { return '| ' + [String(i.created).slice(0, 10), i.key, cut(i.summary, 55), i.reporter || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (J.issues.length > 20 ? '\n\n외 ' + (J.issues.length - 20) + '건' : '') + '\n\n_(JIRA 등록 기록 — AI 호출 0회)_';
    };
    // 📅 두 프로젝트 일정 차이 — 같은 이름의 단계끼리
    window._qaSchedDiff = async function (q) {
        q = await pairQ(q);
        var d = await views(), men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null; if (!d || !men || !men.entries || men.entries.length < 2) return null;
        var A = men.entries.slice(0, 2).map(function (e) { return d.V.filter(function (v) { return v.name === bare(e.file_name); })[0]; }).filter(Boolean); if (A.length < 2) return null;
        var k = function (n) { return String(n || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }, M = A.map(function (v) { var o = {}; (v.ms || []).forEach(function (m) { if (!o[k(m.name)]) o[k(m.name)] = m; }); return o; }), N = []; (A[0].ms || []).concat(A[1].ms || []).forEach(function (m) { if (N.indexOf(k(m.name)) < 0) N.push(k(m.name)); }); N.sort(function (x, y) { return Math.min((M[0][x] || M[1][x]).at, (M[1][x] || M[0][x]).at) - Math.min((M[0][y] || M[1][y]).at, (M[1][y] || M[0][y]).at); });
        var f = function (m) { return m ? ymd(m.at).slice(2) + (m.end > m.at ? ' ~ ' + ymd(m.end).slice(2) : '') : '-'; }, same = N.filter(function (n) { return M[0][n] && M[1][n]; }), R = N.map(function (n) { var a = M[0][n], b = M[1][n], g = a && b ? Math.round((b.end - a.end) / DAY) : null; return '| ' + [n, f(a), f(b), g == null ? '-' : g === 0 ? '같음' : g > 0 ? '+' + g + '일' : g + '일'].map(cell).join(' | ') + ' |'; });
        var id = same.length > 3 && same.every(function (n) { return M[0][n].at === M[1][n].at && M[0][n].end === M[1][n].end; });
        return '📅 **일정 차이**\n\n' + A.map(function (v) { return '- **' + v.name + '**: 지금 ' + nextTx(v) + (v.pg ? ' · 전체 ' + ymd(v.pg.first) + ' ~ ' + ymd(v.pg.last) + ' (' + v.pg.pct + '% 지남)' : ''); }).join('\n') + '\n\n| 단계 | ' + cell(A[0].name) + ' | ' + cell(A[1].name) + ' | 끝나는 날 차이 |\n|---|---|---|---|\n' + R.slice(0, 30).join('\n') + '\n\n' + (id ? '⚠️ 같은 이름의 단계 ' + same.length + '개의 날짜가 모두 똑같습니다. 일정표를 복사한 뒤 아직 안 고친 것일 수 있습니다.\n\n' : '') + '+ 는 뒤 프로젝트가 늦는다는 뜻입니다.\n\n_(간트의 단계 일정 — AI 호출 0회)_';
    };
    // 🎯 그 사람이 요즘 일이 몰린 프로젝트
    window._qaPersonFocus = async function (q) {
        await ident(); var p = person(q), set = nameSet(p), t0 = t00(); if (p.missing) return null;
        var s = await scan('qa:focus:' + (p.key || p.name), function (c) { var ctx = { rows: c.rows, ci: c.ci, meta: c.meta || {}, members3: c.members3 || [], names: set }, m = 0, l = 0, L = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; if (!window._dailyIsMine(r, ctx)) return; var st = r._calcStartTs || 0; if (window._ganttIsOverdue && window._ganttIsOverdue(r, c.ci, t0)) l++; if (window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci) && st >= t0 - 14 * DAY && st <= t0 + DAY) { m++; L.push({ n: pName(r), t: st }); } }); L.sort(function (a, b) { return b.t - a.t; }); return { project: bare(c.project), m: m, l: l, L: L.slice(0, 3) }; });
        var nt = {}; try { for (var i = 0; i < 10; i++) { var doc = await window.dailyLoad(ymd(t0 - i * DAY + 36e5), String(p.key || '').toLowerCase()); ((doc && doc.items) || []).forEach(function (x) { var k = bare(x.project); if (k) nt[k] = (nt[k] || 0) + 1; }); } } catch (e) { /* 노트 없이 */ }
        var R = s.list.map(function (x) { x.k = nt[x.project] || 0; return x; }).filter(function (x) { return x.m || x.k; }).sort(function (a, b) { return (b.m + b.k * 2) - (a.m + a.k * 2); }); if (!R.length) return '🎯 **' + p.name + '** 님이 최근 2주 동안 메일이나 일일 노트에 나온 프로젝트가 없습니다.';
        return '🎯 **' + (p.name || '나') + '** 님이 최근 2주에 일이 가장 많은 프로젝트: **' + R[0].project + '**\n\n| 프로젝트 | 메일 업무 | 노트에 적은 줄 | 지연 | 최근 일 |\n|---|---|---|---|---|\n' + R.slice(0, 10).map(function (x) { return '| ' + [x.project, x.m, x.k, x.l, (x.L || []).map(function (y) { return cut(y.n, 26); }).join(', ') || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n맡은 메일 업무와 일일 노트 줄 수로 본 것이라, 실제로 무엇에 마음을 쓰는지는 알 수 없습니다.\n\n_(AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + (p.name || '내') + ' 상황판';
    };
    // 🕰 가장 먼저 시작한 프로젝트
    window._qaOldProj = async function (q) {
        var d = await views(); if (!d) return null; var nw = /최신|최근|새로|늦게/.test(q), L = d.V.filter(function (v) { return v.pg && v.pg.first; }).sort(function (a, b) { return nw ? b.pg.first - a.pg.first : a.pg.first - b.pg.first; }); if (!L.length) return null;
        return '🕰 우리 팀 진행 중 프로젝트 중 ' + (nw ? '가장 늦게' : '가장 먼저') + ' 시작한 것: **' + L[0].name + '** (간트 첫 일정 ' + ymd(L[0].pg.first) + ', ' + Math.round((t00() - L[0].pg.first) / DAY).toLocaleString('en-US') + '일 전)\n\n| 시작 | 프로젝트 | 지금·다음 단계 | 일정 지남 | PM |\n|---|---|---|---|---|\n' + L.slice(0, 10).map(function (v) { return '| ' + [ymd(v.pg.first), v.name, nextTx(v), v.pg.pct + '%', v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n간트의 첫 단계 날짜로 본 것입니다. 일정이 다 지났는데 완료 처리를 안 한 프로젝트가 섞여 있을 수 있습니다.\n\n_(진행 중 프로젝트 ' + d.V.length + '개 — AI 호출 0회)_';
    };
    /** 낱말 → 같은 뜻 묶음(js/70 JIRA_SIMILAR_POLICY.synonyms, 데이터) */
    // 한글로 적은 영어 말 ↔ 메일에 실제로 적힌 영어(데이터) — "트레이서빌리티" 로 물으면 Traceability 메일을 못 찾았다(2026-12-16)
    window.QA_LOANWORDS = window.QA_LOANWORDS || [['트레이서빌리티', '추적성', 'traceability'], ['스플래시', '스플래쉬', 'splash'], ['지그', 'jig'], ['패킹', '포장', 'packing', 'packaging'], ['브라켓', '브래킷', 'bracket', 'bkt'], ['레진', 'resin'], ['에이질', '아질', 'agile'], ['하네스', '하니스', 'harness'], ['커넥터', 'connector'], ['컨버터', 'converter'], ['가스켓', '개스킷', 'gasket'], ['토퍼', 'topper'], ['컨트롤러', 'controller'], ['스케일러', 'scaler'], ['펌웨어', 'firmware', 'f/w'], ['잔상', 'image sticking', 'burn-in'], ['빛샘', 'light leak'], ['플리커', '깜박임', 'flicker'], ['툴링', '금형', 'tooling'], ['인보이스', 'invoice'], ['워런티', '보증 기간', 'warranty'], ['셧다운', 'shutdown'], ['번들거림', '글레어', 'glare']];
    function synOf(w) { w = String(w).toLowerCase(); var LW = (window.QA_LOANWORDS || []).filter(function (g) { return g.some(function (x) { return x === w || (x.length >= 3 && w.indexOf(x) >= 0); }); })[0]; if (LW) return LW.concat(w).filter(function (x, i, a) { return a.indexOf(x) === i; }); var S = ((window.JIRA_SIMILAR_POLICY || {}).synonyms || []).filter(function (g) { return g.some(function (x) { return x === w || (x.length >= 2 && w.indexOf(x) >= 0); }); })[0]; return S ? S.map(function (x) { return x.toLowerCase(); }).concat(w).filter(function (x, i, a) { return a.indexOf(x) === i; }) : [w]; }
    /** 말에 있는 프로젝트 이름들 — 이름으로 못 찾으면 고객사 이름으로(그 고객사 프로젝트가 셋 이하일 때만) */
    async function projNames(q, V) {
        var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null; var M0 = men && men.entries ? men.entries.map(function (e) { return bare(e.file_name); }) : [];
        var ts = (String(q).match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).filter(function (w) { return !/^(jira|led|adb|pcb|bom|eco|the|and)$/i.test(w); });
        var U3 = []; for (var i = 0; i < ts.length; i++) { var re = new RegExp('(^|[^a-z0-9])' + ts[i].replace(/[^\w&]/g, '') + '([^a-z0-9]|$)', 'i'), L = V.filter(function (v) { return re.test(v.name.replace(/_/g, ' ')) || re.test(String((v.meta || {}).고객사 || '')); }); if (M0.length && L.some(function (v) { return M0.indexOf(v.name) >= 0; })) continue; if (L.length && L.length <= 4) L.forEach(function (v) { if (U3.indexOf(v.name) < 0) U3.push(v.name); }); }
        if (!M0.length && !U3.length) (String(q).match(/(^|[^A-Za-z0-9])[A-Za-z]\d{1,2}(?![A-Za-z0-9])/g) || []).forEach(function (x) { var k = x.replace(/[^A-Za-z0-9]/g, ''), L = V.filter(function (v) { return new RegExp('(^|[^a-z0-9])' + k + '([^a-z0-9]|$)', 'i').test(v.name.replace(/_/g, ' ')); }); if (L.length && L.length <= 4) L.forEach(function (v) { U3.push(v.name); }); });
        return M0.concat(U3);
    }
    /** "AMUSNET 55C 랑 55J" 처럼 줄여 부른 두 프로젝트 → 파일 이름으로 바꾼 글. 못 찾으면 원래 글 */
    async function pairQ(q) {
        var d = await views(); if (!d) return q; var cu = ((String(q).match(/[A-Za-z]{3,}/) || [])[0] || '').toLowerCase(), out = [];
        String(q).split(/(?:이랑|랑|하고|와|과|\bvs\.?)\s+/i).slice(0, 2).forEach(function (p) { var m = /(\d{2,3})\s*(?:인치)?\s*[-_]?\s*([A-Za-z])(?![A-Za-z0-9])|(?:^|\s)([A-Za-z])\s*(\d{2,3})(?!\d)/.exec(p); if (!m) return; var n = m[1] || m[4], L = (m[2] || m[3]).toUpperCase(), H = d.V.filter(function (v) { return new RegExp('(^|[_\\s])' + L + '[-_]', 'i').test(v.name) && new RegExp('_' + n + '(\\.0)?$').test(v.name) && (!cu || v.name.toLowerCase().indexOf(cu) >= 0); }); if (H.length === 1) out.push(H[0].name); });
        return out.length === 2 && out[0] !== out[1] ? out.join(' 이랑 ') + ' ' + String(q).replace(/^[\s\S]*?(?=뭐가|무엇|어떻게|어디가|차이|일정|같은|패널|컨버터|보드)/, '') : q;
    }
    // 🔎 "KGI 유리 깨짐 이슈 어떻게 됐어" — 그 프로젝트 JIRA + 간트 메일에서
    window._qaTopicIssue = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length || ns.length > 3) return null; var V = d.V.filter(function (v) { return ns.indexOf(v.name) >= 0; }); if (!V.length) return null;
        var skip = ns.join(' ').toLowerCase(), ws = (q.match(/\d자(?=\s|불량|현상)|[가-힣]{2,}|[A-Za-z][A-Za-z0-9\-]{1,}/g) || []).map(function (w) { return w.replace(/^(무너|떨어|찢어|깨|휘어|갈리|벌어)\S*$/, '$1').replace(/(에서|으로|이랑|은|는|이|가|을|를|의|도)$/, ''); }).filter(function (w) { return (w.length >= 2 || w === '깨') && !/^(하기로|했어|했나|했는지|대책|조치|결론|결정)/.test(w) && skip.indexOf(w.toLowerCase()) < 0 && !/^(이슈|문제|불량|현상|건|통과|합격|어떻게|됐어|됐나|되고|상태|해결|진행|상황|지금|어디까지|알려|정리|원인|뭐래|뭐야|뭔데|무엇|뭐였|나는|생긴|생겨|왜|jira|지라|관련|프로젝트|있었|있어)/i.test(w); }); if (!ws.length) return null; var sw = (window.JIRA_SIMILAR_POLICY || {}).stopwords || [], w2 = ws.filter(function (w) { return sw.indexOf(w.toLowerCase()) < 0; }); if (w2.length) ws = w2;      // '시험·조립' 같은 흔한 말은 조건에서 뺀다
        var G = ws.map(synOf), sc = function (t) { t = String(t || '').toLowerCase(); return G.filter(function (g) { return g.some(function (x) { for (var p = t.indexOf(x); p >= 0; p = t.indexOf(x, p + 1)) if (!/[비미무불]/.test(t.charAt(p - 1))) return true; return false; }); }).length; }, ks = []; /* '포장' 이 '비포장' 에 걸리지 않게 */ V.forEach(function (v) { ks = ks.concat((v.keys || []).map(function (k) { return String(k).toUpperCase(); })); }); var J = ks.length ? await jiraOpen('project in (' + ks.join(',') + ') ORDER BY created DESC', 300) : null, need = Math.max(1, G.length > 2 ? 2 : G.length);
        var I = ((J && J.issues) || []).map(function (i) { return { i: i, n: sc(i.summary + ' ' + (i.description || '')) }; }).filter(function (x) { return x.n >= need; }).sort(function (a, b) { return b.n - a.n || (a.i.resolution ? 1 : 0) - (b.i.resolution ? 1 : 0); }).slice(0, 8);
        var nm = V[0].name, s = await scan('qa:topicrows:' + nm, function (c) { var L = []; if (bare(c.project) === nm) (c.rows || []).forEach(function (r, i) { if (i && r && window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)) { var x = window._mailContentParse(r[c.ci.content]) || {}; L.push({ t: r._calcStartTs || 0, n: pName(r), c: x.core || '', b: x.issue || '', i: c.open ? i : -1 }); } }); return { project: bare(c.project), L: L }; });
        var M = ((s.list.filter(function (x) { return x.project === nm; })[0] || {}).L || []).map(function (x) { return { x: x, n: sc(x.n + ' ' + x.c + ' ' + x.b) }; }).filter(function (x) { return x.n >= need; }).sort(function (a, b) { return b.n - a.n || b.x.t - a.x.t; }).slice(0, 5); if (!I.length && !M.length) return null;
        var last = ''; if (I.length) { try { var dt = await (await fetch(B + '/jira/issue/' + I[0].i.key)).json(); dt = dt.issue || dt; var cm = (dt.comments || []).slice(-1)[0]; if (cm) last = '\n\n**' + I[0].i.key + ' 마지막 댓글** (' + String(cm.created).slice(0, 10) + ' ' + cm.author + ')\n' + cut(cm.body, 400); if (/원인|왜/.test(q)) { var cs = (dt.comments || []).slice(-5, -1).filter(function (c) { return /원인|때문|분석|확인|결과/.test(c.body || ''); }); if (cs.length) last += '\n\n**그 앞 댓글 중 원인·확인 내용**\n' + cs.map(function (c) { return '- ' + String(c.created).slice(0, 10) + ' ' + c.author + ': ' + cut(c.body, 300); }).join('\n'); } } catch (e) { /* 댓글 없이 */ } }
        var op = I.filter(function (x) { return !x.i.resolution; }).length;
        return '🔎 **' + (V.length > 1 ? V.map(function (v) { return v.name; }).join(', ') : nm) + '** 에서 "' + ws.join(' ') + '" 관련' + (I.length ? '\n\n**JIRA** ' + I.length + '건 — 열림 ' + op + ' · 해결 ' + (I.length - op) + '\n\n| 이슈 | 제목 | 상태 | 담당 | 마지막 수정 |\n|---|---|---|---|---|\n' + I.map(function (x) { return '| ' + [x.i.key, cut(x.i.summary, 60), x.i.status + (x.i.resolution ? ' (' + x.i.resolution + ')' : ''), x.i.assignee || '-', String(x.i.updated || '').slice(0, 10)].map(cell).join(' | ') + ' |'; }).join('\n') + last : '\n\nJIRA 에는 맞는 이슈가 없습니다.') + (M.length ? '\n\n**간트·메일** ' + M.length + '건\n' + M.map(function (x) { return '- ' + md(x.x.t) + ' ' + (x.x.i >= 0 ? '#G' + x.x.i + ' ' : '') + cut(x.x.n, 40) + ' — ' + cut(x.x.b || x.x.c, 130); }).join('\n') : '') + '\n\n같은 뜻의 말(' + G[0].slice(0, 4).join('·') + ')로도 찾았습니다.\n\n_(AI 호출 0회)_';
    };
    // 🔁 "컨버터 바뀐 이유" — 추측하지 않고 변경·원인이 적힌 업무를 보여 준다
    window._qaWhyChange = async function (q) {
        var P2 = [['컨버터', /컨버터|converter|\bconv\b|\bcnv\b|KCB-/i], ['패널', /패널|panel|\bO\/?C\b/i], ['AD 보드', /AD\s*(보드|B\/?D|board)|adonis|peony|스케일러|scaler/i], ['터치', /터치|touch|\bTSP\b/i], ['유리', /유리|글라스|glass/i], ['라벨', /라벨|label/i], ['포장', /포장|박스|box|packing/i], ['펌웨어', /펌웨어|firmware|\bF\/?W\b/i], ['커버', /커버|cover/i], ['케이블', /케이블|cable|harness|하네스/i], ['LED', /\bLED\b/i]].filter(function (x) { return x[1].test(q); })[0]; if (!P2) return null;
        var g = await window._qaSourcesFor(q), s = (g && g.srcs || [])[0]; if (!s) return null; var ci = s.ci || {}, L = [], CH = /변경|교체|전환|교환|대체|단종|EOL|바뀌|바꾸|적용/i, WHY = /원인|이유|때문|이슈|불량|문제|개선|대책|위해|목적|단종|EOL|GAB[A-Z]{2}-\d+/i;
        s.gd.forEach(function (r, i) { if (!Array.isArray(r) || !i) return; var x = window._mailContentParse && ci.content >= 0 ? window._mailContentParse(r[ci.content]) || {} : {}, t = [x.core, x.issue, x.plan || x.fix].filter(Boolean).join(' '); if (!t) return; var hit = t.split(/(?<=[.。])\s+|\n/).filter(function (z) { return P2[1].test(z) && CH.test(z); }); if (!hit.length) return; var w = hit.filter(function (z) { return WHY.test(z); }).length, st = r._calcStartTs || Date.parse(String(r[ci.start] || '')) || 0; L.push({ i: s.open ? i : -1, n: pName(r), t: st, c: hit.join(' '), w: w }); });
        L.sort(function (a, b) { return (b.w ? 1 : 0) - (a.w ? 1 : 0) || b.t - a.t; });
        return '🔁 **' + s.file + '** ' + P2[0] + ' 변경 — ' + (L.length ? '"이 이유로 바꿨다" 고 정리된 칸은 없어, 변경과 까닭이 함께 나온 업무를 보여 드립니다.\n\n' + L.slice(0, 7).map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + '**' + cut(x.n, 40) + '** — ' + cut(x.c, 240); }).join('\n') + (L.length > 7 ? '\n- 외 ' + (L.length - 7) + '건' : '') : '변경 이야기가 간트·메일 업무에 없습니다. 이유를 알 수 없습니다.') + '\n\n_(간트에 들어온 메일·업무 그대로, 추측 없음 — AI 호출 0회)_' + (L.length && L[0].i >= 0 ? '\n\n💡 같이 보면 좋은 것\n- #G' + L[0].i + ' 자세히' : '');
    };
    // 🌴 휴가·출장 — 일일 노트의 종류 칸
    window._qaAway = async function (q) {
        await ident(); var t0 = t00(), dw = (new Date().getDay() + 6) % 7, days = [], NM2 = { leave: '휴가', half: '반차', trip: '출장', training: '교육' }, R = []; if (/(이번|다음)\s*주/.test(q)) for (var off7 = /다음\s*주/.test(q) ? 7 : 0, d = t0 + (off7 - dw) * DAY; d < t0 + (off7 + 5 - dw) * DAY; d += DAY) days.push(ymd(d + 36e5)); else days.push(ymd((/어제/.test(q) ? t0 - DAY : /내일/.test(q) ? t0 + DAY : t0) + 36e5)); var W = {};
        for (var i = 0; i < days.length; i++) (await window.dailyLoadDay(days[i]) || []).forEach(function (o) { var k = String(o.key || o.userKey || '').toLowerCase(), r = roster().filter(function (x) { return String(x.key || '').toLowerCase() === k; })[0], n = (r && r.name) || o.name || k; W[n] = 1; if (NM2[o.dayType]) R.push(days[i].slice(5) + ' ' + n + ' — ' + NM2[o.dayType]); });
        return '🌴 일일 노트 기준 ' + days.map(function (x) { return x.slice(5); }).join(', ') + ' 휴가·반차·출장·교육: **' + R.length + '건**' + (R.length ? '\n' + R.map(function (x) { return '- ' + x; }).join('\n') : '') + '\n\n' + (/다음\s*주/.test(q) ? '아직 오지 않은 날이라 미리 적어 둔 것만 나옵니다. ' : '') + (Object.keys(W).length ? '노트를 적은 사람은 ' + Object.keys(W).join(', ') + ' 뿐입니다. ' : '그 날 노트를 적은 사람이 아직 없습니다. ') + '**노트를 안 적은 사람이 휴가인지는 여기서 알 수 없습니다** — 인사관리나 그룹웨어에서 확인해 주세요.\n\n_(일일 노트의 종류 칸 — AI 호출 0회)_';
    };
    async function matRows(codes) { try { var d = await (await fetch(B + '/sap-material-rows?materials=' + codes.join(','))).json(); return (d && d.materials) || []; } catch (e) { return []; } }
    function unitPrice(r) { var n = function (v) { return parseFloat(String(v || '').replace(/,/g, '')) || 0; }; return n(r.STPRS1) / (n(r.PEINH1) || 1); }
    // 💵 자재끼리 단가 견주기
    window._qaPriceCmp = async function (q) {
        var codes = (q.match(/\b\d{6}\b/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 6); if (codes.length < 2) return null; var R = await matRows(codes); if (!R.length) return '💵 SAP 에서 단가를 읽지 못했습니다.';
        var L = R.map(function (r) { return { r: r, p: unitPrice(r) }; }).sort(function (a, b) { return b.p - a.p; }), ok = L.filter(function (x) { return x.p > 0; }), won = function (n) { return n.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' KRW'; }, miss = codes.filter(function (c) { return !R.some(function (r) { return String(r.MATNR).replace(/^0+/, '') === c; }); });
        return '💵 ' + (ok.length >= 2 ? '**' + ok[0].r.MATNR + '** 이(가) 가장 비쌉니다 — ' + won(ok[0].p) + (ok.length === 2 ? ' (' + ok[1].r.MATNR + ' 보다 ' + won(ok[0].p - ok[1].p) + ', ' + (ok[0].p / ok[1].p).toFixed(1) + '배)' : '') : '단가가 있는 자재가 하나 이하라 견줄 수 없습니다.') + '\n\n| 자재 | 내역 | 표준단가 | 제조사 |\n|---|---|---|---|\n' + L.map(function (x) { return '| ' + [x.r.MATNR, cut(String(x.r.MAKTX || '').replace(/=$/, '') + (x.r.ZTEXT || ''), 55), x.p ? won(x.p) : '없음', x.r.MFRPN || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (miss.length ? '\n\nSAP 에 없는 코드: ' + miss.join(', ') : '') + '\n\nSAP 표준단가(개당)이고 실제 구매가와 다를 수 있습니다.\n\n_(SAP 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📦 프로젝트 주요자재의 재고
    window._qaNoStock = async function (q) {
        var g = await window._qaSourcesFor(q), s = (g && g.srcs || [])[0]; if (!s) return null; var td = (s.open ? window.tabData : s.td) || {}, M = {};
        (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { var c = ((String(x.ktkPn || '') + ' ' + String(x.description || '')).match(/\b\d{6}\b/) || [])[0]; if (c) { M[c] = M[c] || { cat: x.category, d: String(x.description || '').replace(/^\s*\d{6}[\s_]*/, ''), u: [] }; if (m.unitId && M[c].u.indexOf(m.unitId) < 0) M[c].u.push(m.unitId); } }); });
        var ks = Object.keys(M).slice(0, 12); if (!ks.length) return '📦 **' + s.file + '** 개요의 주요자재에 자재코드가 없어 재고를 볼 수 없습니다. 코드를 알면 "132933 재고" 처럼 물어 주세요.\n\n_(AI 호출 0회)_'; var R = [];
        for (var i = 0; i < ks.length; i++) { var x = null; try { var d = await (await fetch(B + '/sap-mard-stock?material=' + ks[i])).json(); x = d && d.ok ? (d.results || [])[0] : null; } catch (e) { x = null; } R.push({ c: ks[i], m: M[ks[i]], s: x ? Number(x.mb52Labst != null ? x.mb52Labst : x.labst) : null, t: x ? x.mm03Lbkum : null }); }
        var Z = R.filter(function (r) { return r.s === 0; }), U2 = R.filter(function (r) { return r.s == null; }); R.sort(function (a, b) { return (a.s == null ? 1e9 : a.s) - (b.s == null ? 1e9 : b.s); });
        return '📦 **' + s.file + '** 주요자재 ' + ks.length + '종 중 가용재고가 없는 것: **' + Z.length + '종**\n\n| 자재 | 구분 | 내역 | 모델 | 가용재고 | 전체 평가재고 |\n|---|---|---|---|---|---|\n' + R.map(function (r) { return '| ' + [r.c, r.m.cat || '-', cut(r.m.d, 42), r.m.u.join('·') || '-', r.s == null ? '조회 실패' : r.s + (r.s === 0 ? ' ⚠️' : ''), r.t == null ? '-' : r.t].map(cell).join(' | ') + ' |'; }).join('\n') + (U2.length ? '\n\n' + U2.length + '종은 조회하지 못했습니다.' : '') + '\n\n플랜트 1000 기준이고, BOM 전체가 아니라 개요의 주요자재만 봤습니다. 오더에 이미 묶인 수량은 빠질 수 있습니다.\n\n_(SAP 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📅 "다음 주 월요일까지 · 금요일까지 · 12월 20일까지" 끝내야 하는 내 업무
    window._qaDueBy = async function (q) {
        var t0 = t00(), dw = (new Date().getDay() + 6) % 7, m, to = 0, lab = '', W = '월화수목금토일'; if ((m = /(\d{1,2})\s*[월\/.]\s*(\d{1,2})\s*일?\s*까지/.exec(q))) { var n = new Date(), y = n.getFullYear(); if (+m[1] < n.getMonth() - 5) y++; to = +new Date(y, +m[1] - 1, +m[2]); } else if ((m = /(이번\s*주|다음\s*주|다다음\s*주)?\s*([월화수목금토일])요일\s*까지/.exec(q))) { var k = W.indexOf(m[2]), o = /다다음/.test(m[1] || '') ? 14 : /다음/.test(m[1] || '') ? 7 : 0; to = t0 + (k - dw + o) * DAY; if (!m[1] && to < t0) to += 7 * DAY; } else if (/내일까지/.test(q)) to = t0 + DAY; else if (/오늘까지/.test(q)) to = t0; else if (/이번\s*주\s*까지/.test(q)) to = t0 + (6 - dw) * DAY; else if (/다음\s*주\s*까지/.test(q)) to = t0 + (13 - dw) * DAY; else if (/이번\s*달\s*까지/.test(q)) to = +new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0); if (!to) return null;
        await ident(); var p = person(q), set = nameSet(p), all = /우리\s*팀|모두|전체/.test(q), end = to + DAY - 1; lab = md(to) + '(' + W.charAt((new Date(to).getDay() + 6) % 7) + ')';
        var s = await scan('qa:dueby:' + (all ? 'all' : p.key || p.name) + ':' + to, function (c) { var ctx = { rows: c.rows, ci: c.ci, meta: c.meta || {}, members3: c.members3 || [], names: p.me ? undefined : set }, L = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; if (String(r[c.ci.status] || '').trim() === '완료') return; var e = r._calcPlanTs || r._calcStartTs || 0; if (!e || e < t0 || e > end) return; if (!all && !window._dailyIsMine(r, ctx)) return; var nm = pName(r); if (nm) L.push({ n: nm, e: e, p: bare(c.project), i: c.open ? i : -1, mail: !!(window._ganttMailSkipped && window._ganttMailSkipped(r, c.ci)) }); }); return { project: bare(c.project), L: L }; }, p.me && !all);
        var T = []; s.list.forEach(function (x) { T = T.concat(x.L || []); }); T.sort(function (a, b) { return a.e - b.e; }); var D = T.filter(function (x) { return !x.mail; }), M = T.filter(function (x) { return x.mail; }), ln = function (x) { return '- ' + md(x.e) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + cut(x.n, 48) + ' — ' + x.p; };
        return '📅 **오늘부터 ' + lab + ' 까지 마감** — ' + (all ? '우리 팀' : p.me ? '내' : p.name + ' 님') + ' 업무\n\n**간트 업무** ' + D.length + '건' + (D.length ? '\n' + D.slice(0, 15).map(ln).join('\n') + (D.length > 15 ? '\n- 외 ' + (D.length - 15) + '건' : '') : '') + '\n\n**메일에서 들어온 일** ' + M.length + '건 (마감은 메일 분석이 정한 날짜)' + (M.length ? '\n' + M.slice(0, 12).map(ln).join('\n') + (M.length > 12 ? '\n- 외 ' + (M.length - 12) + '건' : '') : '') + '\n\n이미 지난 것은 "내 지연 업무" 로 물어 주세요.\n\n_(프로젝트 ' + s.list.length + '개의 간트 날짜 — AI 호출 0회)_';
    };
    // 🔧 그 프로젝트에서 이번 달(주) 바뀐 것
    window._qaChanged = async function (q) {
        var d = await views(); if (!d) return null; var nm = (await projNames(q, d.V))[0]; if (!nm) return null; var w = /지난\s*달/.test(q) ? (function () { var n = new Date(); return [+new Date(n.getFullYear(), n.getMonth() - 1, 1), +new Date(n.getFullYear(), n.getMonth(), 1) - 1, '지난달']; })() : week(q), to = Math.min(w[1], t00() + DAY - 1), RX = /ECO|E\.C\.O|변경|REV(ISION)?\b|교체|(?:^|[^정])\s?대체(?!\s*가능)|수정|전환|추가\s*적용|삭제/i;
        var s = await scan('qa:changed:' + nm, function (c) { var L = []; if (bare(c.project) === nm) (c.rows || []).forEach(function (r, i) { if (!i || !r || !(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci))) return; var x = window._mailContentParse(r[c.ci.content]) || {}, n = pName(r); L.push({ t: r._calcStartTs || 0, n: n, c: x.core || '', i: c.open ? i : -1 }); }); return { project: bare(c.project), L: L }; });
        var A = ((s.list.filter(function (x) { return x.project === nm; })[0] || {}).L || []).filter(function (x) { return x.t >= w[0] && x.t <= to; }), H = A.filter(function (x) { return RX.test(x.n.replace(/계정\s*대체/g, '')) || /ECO\d|ECO\s*(발행|상신|결재|적용|완료)|변경\s*(적용|완료|확정|승인)|로\s*변경/i.test(x.c); }).sort(function (a, b) { return b.t - a.t; });
        return '🔧 **' + nm + '** ' + w[2] + '(' + md(w[0]) + '~' + md(to) + ') 변경 이야기 — **' + H.length + '건** (메일 업무 ' + A.length + '건 중)' + (H.length ? '\n' + H.slice(0, 12).map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + '**' + cut(x.n, 42) + '** — ' + cut(x.c, 150); }).join('\n') + (H.length > 12 ? '\n- 외 ' + (H.length - 12) + '건' : '') : '\n\n변경·ECO·리비전 이야기가 든 메일 업무가 없습니다.') + '\n\n변경을 검토 중인 것과 확정된 것이 섞여 있습니다. 앱에서 누가 칸을 고쳤는지는 "' + nm + ' 수정 이력" 으로 물어 주세요.\n\n_(간트에 들어온 메일 그대로 — AI 호출 0회)_';
    };
    window._qaAskedByName = async function (q) { var me9 = await window._qaAskedMe(q); if (me9) return me9; var m = /([가-힣]{3})\s*(?:책임|선임|매니저|수석|팀장|님|이|가|은|는)?/.exec(q); return m && window._qaMailFrom ? await window._qaMailFrom(m[1]) : null; };
    // 🔎 "SMBus 우리 제품에 쓰여?" — 사양·BOM·메일에 그 말이 있는지 센다
    window._qaUsedHere = async function (q) {
        var w = (q.match(/[A-Za-z][A-Za-z0-9+\-.\/]{1,}/g) || []).filter(function (x) { return !/^(pdf|app)$/i.test(x); })[0]; if (!w) return null; var g = await window._qaSourcesFor('모든 프로젝트 업무'), re = new RegExp('(^|[^A-Za-z0-9])' + w.split(/[^A-Za-z0-9]+/).filter(Boolean).join('[^A-Za-z0-9]?') + '([^A-Za-z0-9]|$)', 'i'), P2 = [], B2 = {}, jt = w.replace(/[^A-Za-z0-9]/g, ''), JJ = null; try { JJ = await jiraOpen('text ~ "' + jt + '" ORDER BY created DESC', 30); } catch (e) { JJ = null; } var mats = function (td) { var o = []; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (re.test(String(x.description || '')) && !/^[-\s]*$/.test(x.description)) { var z = '주요자재 ' + (m.unitId ? m.unitId + ' ' : '') + (x.category || '') + ': ' + cut(x.description, 45); if (o.indexOf(z) < 0) o.push(z); } }); }); return o; }, J1 = ((JJ && JJ.issues) || []).filter(function (i) { return re.test(i.summary) || re.test(String(i.description || '')); });
        (g && g.srcs || []).forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}, ci = s.ci || {}, sp = mats(td), ml = 0, ex = ''; Object.keys(td.briefSpecByUnit || {}).forEach(function (u) { (td.briefSpecByUnit[u] || []).forEach(function (r) { var t = [r.category, r.item, r.type, r.modelA, r.note].filter(Boolean).join(' '); if (re.test(t)) sp.push((u ? u + ' ' : '') + cut([r.category || r.type, r.modelA].filter(Boolean).join(': '), 60)); }); }); Object.keys(td.bomByUnit || {}).forEach(function (u) { ((td.bomByUnit[u] || {}).rows || []).forEach(function (r) { var t = String(r.OJTXP || '') + ' ' + String(r.ZTEXT || ''); if (re.test(t)) B2[r.IDNRK] = cut(t, 60); }); }); (s.gd || []).forEach(function (r) { if (!Array.isArray(r)) return; var t = String(ci.content >= 0 ? r[ci.content] || '' : ''); if (re.test(t)) { ml++; if (!ex) ex = cut((/\[핵심내용\]\s*([^\n]+)/.exec(t) || [])[1] || '', 110); } }); if (sp.length || ml) P2.push({ p: s.file, sp: sp, ml: ml, ex: ex }); });
        P2.sort(function (a, b) { return b.sp.length - a.sp.length || b.ml - a.ml; }); var bk = Object.keys(B2);
        return '🔎 **' + w + '** — 우리 앱 자료에서 찾은 곳' + (P2.length || bk.length || J1.length ? (P2.length ? '\n\n| 프로젝트 | 주요자재·고객 사양 | 메일·업무 |\n|---|---|---|\n' + P2.slice(0, 12).map(function (x) { return '| ' + [x.p, x.sp.slice(0, 2).join(' / ') || '-', x.ml ? x.ml + '건' + (x.ex ? ' · ' + x.ex : '') : '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (P2.length > 12 ? '\n\n외 ' + (P2.length - 12) + '개 프로젝트' : '') : '') + (bk.length ? '\n\n**저장된 BOM** ' + bk.length + '종: ' + bk.slice(0, 5).map(function (k) { return k + ' ' + cell(B2[k]); }).join(' / ') : '') + (J1.length ? '\n\n**JIRA** ' + J1.length + '건: ' + J1.slice(0, 5).map(function (i) { return i.key + ' ' + cut(i.summary, 50) + ' (' + String(i.created || '').slice(0, 4) + '년)'; }).join(' / ') : '') : ': **없습니다.** 진행 중 프로젝트 ' + (g && g.srcs || []).length + '개의 고객 사양·저장된 BOM·메일 업무와 JIRA 에 그 말이 안 나옵니다. 회로도나 부품 사양서 안에는 있을 수 있습니다.') + '\n\n_(글자로 찾은 것 — AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + w + ' 가 뭐야';
    };
    // ✉️ 내가 답장해야 할 메일 — 할 일에 회신·확인 요청이 있고, 그 뒤로 내가 같은 제목으로 보낸 것이 없는 것
    window._qaReplyDue = async function (q) {
        await ident(); var t0 = t00(), nz = function (s) { var x = String(s || ''), p; do { p = x; x = x.replace(/^\s*(\[[^\]]{1,12}\]\s*)?(re|fw|fwd|답장|회신|전달)\s*[:：]\s*/i, ''); } while (x !== p); return x.replace(/\s+/g, ' ').trim().toLowerCase(); }, pr = person(q), me = String(pr.key || '').toLowerCase(), nm = pr.name || '', set = nameSet(pr), who = pr.me ? '내' : nm + ' 님'; if (pr.missing) return null;
        var s = await scan('qa:reply:' + (me || nm), function (c) { var ctx = { rows: c.rows, ci: c.ci, meta: c.meta || {}, members3: c.members3 || [], names: pr.me ? undefined : set }, L = [], M = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw) return; var m = r._mailRaw, st = r._calcStartTs || 0; if (st < t0 - 21 * DAY || st > t0 + DAY) return; var sd = String(m.sender || '').toLowerCase(), mine = (me && sd.indexOf(me + '@') >= 0) || (nm && sd.indexOf(nm) >= 0); if (mine) { M.push({ s: nz(m.subject), d: String(m.date || '') }); return; } if (/noreply|jira/i.test(sd) || String(r[c.ci.status] || '').trim() === '완료') return; var x = window._mailContentParse(r[c.ci.content]) || {}, td = String(x.todo || ''); if (!/회신|답변|답장|피드백|의견|확인.{0,12}(요청|부탁|바랍|필요|주시)|reply|feedback/i.test(td)) return; var named = nm && td.indexOf(nm) >= 0; if (!named && !window._dailyIsMine(r, ctx)) return; L.push({ i: c.open ? i : -1, p: bare(c.project), s: m.subject, k: nz(m.subject), d: String(m.date || ''), f: String(m.sender || '').replace(/\s*<.*$/, '').replace(/"/g, ''), t: td, nmd: named }); }); return { project: bare(c.project), L: L, M: M }; });
        var L = [], M = [], sn = {}; s.list.forEach(function (x) { L = L.concat(x.L || []); M = M.concat(x.M || []); }); L = L.filter(function (x) { var k = x.k + '|' + x.d.slice(0, 16); if (sn[k]) return false; sn[k] = 1; return !M.some(function (m) { return m.s === x.k && m.d > x.d; }); }).sort(function (a, b) { return (b.nmd ? 1 : 0) - (a.nmd ? 1 : 0) || (a.d < b.d ? 1 : -1); });
        var A = L.filter(function (x) { return x.nmd; }), R = L.filter(function (x) { return !x.nmd; }), ln = function (x) { return '- **' + cut(x.s, 70) + '** (' + x.d.slice(5, 16).replace('T', ' ') + ' · ' + x.f + ' · ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + x.p + ')\n  - 할 일: ' + cut(x.t, 160); };
        return '✉️ **답장이 필요해 보이는 메일** (최근 3주) — ' + who + ' 이름이 적힌 것 **' + A.length + '건**, ' + who + ' 담당 업무로 들어온 것 ' + R.length + '건' + (A.length ? '\n\n**' + who + ' 이름이 할 일에 적힌 것**\n' + A.slice(0, 6).map(ln).join('\n') + (A.length > 6 ? '\n- 외 ' + (A.length - 6) + '건' : '') : '') + (R.length ? '\n\n**' + who + ' 담당 업무로 들어온 것**\n' + R.slice(0, 5).map(ln).join('\n') + (R.length > 5 ? '\n- 외 ' + (R.length - 5) + '건' : '') : '') + '\n\n간트에 들어온 메일만 봤고, ' + (pr.me ? '내가' : nm + ' 님이') + ' 보낸 답장이 간트에 안 들어왔으면 이미 답한 것이 섞일 수 있습니다.\n\n_(메일 분석의 할 일 칸 — AI 호출 0회)_' + (L.length && L[0].i >= 0 ? '\n\n💡 같이 보면 좋은 것\n- #G' + L[0].i + ' 메일 원문 요약해줘' : '');
    };
    // ⚖️ 두 프로젝트 뭐가 달라 — 단계·주요자재·고객 사양
    window._qaProjDiff = async function (q) {
        q = await pairQ(q);
        var d = await views(), g = await window._qaSourcesFor(q), S2 = (g && g.srcs || []).slice(0, 2); if (!d || S2.length < 2) return null; var V = S2.map(function (s) { return d.V.filter(function (v) { return v.name === bare(s.file); })[0] || {}; }), mat = window._qaSameMat ? await window._qaSameMat(q) : ''; if (mat) { var MB = mat.replace(/\n\n_\([\s\S]*$/, '').split('\n\n'), bl0 = MB.filter(function (b) { return (b.match(/: 안 적힘/g) || []).length >= 2; }); if (bl0.length) mat = (MB.filter(function (b) { return bl0.indexOf(b) < 0; }).join('\n\n') + (bl0.length === MB.length ? '두 프로젝트 모두 개요에 주요자재가 안 적혀 있어 견줄 수 없습니다.' : '\n\n둘 다 안 적힌 것: ' + bl0.map(function (b) { return (/\*\*([^*]+)\*\*/.exec(b) || [])[1]; }).join(', '))).trim(); }
        var spec = S2.map(function (s) { var td = (s.open ? window.tabData : s.td) || {}, U = td.briefSpecByUnit || {}, o = {}, n = 0; Object.keys(U).forEach(function (u) { (U[u] || []).forEach(function (r) { var v = String((r && r.modelA) || '').trim(); if (!v || /^[-\s]*$/.test(v)) return; n++; var k = [r.item2 || r.type2 || r.item, r.category || r.type].filter(Boolean).join(' ▸ ').trim(); if (k && !o[k]) o[k] = v; }); }); return { o: o, n: n }; });
        var K = Object.keys(spec[0].o).filter(function (k) { return spec[1].o[k] && spec[0].o[k].toLowerCase().replace(/\s+/g, '') !== spec[1].o[k].toLowerCase().replace(/\s+/g, ''); });
        return '⚖️ **' + S2[0].file + '** 와 **' + S2[1].file + '**\n\n**지금 단계**\n' + S2.map(function (s, i) { return '- ' + s.file + ': ' + (V[i].name ? nextTx(V[i]) + ' · PM ' + (V[i].pm || '-') : '-'); }).join('\n') + '\n\n**고객 사양**\n' + (spec[0].n && spec[1].n ? (K.length ? '값이 다른 항목 ' + K.length + '개\n\n| 항목 | ' + cell(S2[0].file) + ' | ' + cell(S2[1].file) + ' |\n|---|---|---|\n' + K.slice(0, 20).map(function (k) { return '| ' + [k, cut(spec[0].o[k], 60), cut(spec[1].o[k], 60)].map(cell).join(' | ') + ' |'; }).join('\n') + (K.length > 20 ? '\n\n외 ' + (K.length - 20) + '개' : '') : (function (n) { return n ? '둘 다 적힌 항목 ' + n + '개는 값이 같습니다(' : '둘 다 적힌 같은 항목이 없어 견줄 수 없습니다('; })(Object.keys(spec[0].o).filter(function (k) { return spec[1].o[k]; }).length) + '적힌 칸 ' + spec[0].n + '개 · ' + spec[1].n + '개).') : S2.filter(function (s, i) { return !spec[i].n; }).map(function (s) { return s.file; }).join(', ') + ' 의 고객 사양이 비어 있어 견줄 수 없습니다.') + (mat ? '\n\n**주요자재**\n\n' + mat.replace(/\n\n_\([\s\S]*$/, '') : '') + '\n\n_(앱에 적힌 값끼리 글자로 견줌 — AI 호출 0회)_';
    };
    // 🆕 이번 달(주) 새로 시작한 것 — 프로젝트와 단계
    window._qaStarted = async function (q) {
        var d = await views(); if (!d) return null; var w = week(q), a = w[0], b = w[1], N = d.V.filter(function (v) { return v.pg && v.pg.first >= a && v.pg.first <= b; }), P2 = []; d.V.forEach(function (v) { if (N.indexOf(v) >= 0) return; (v.ms || []).forEach(function (m) { if (m.at >= a && m.at <= b) P2.push({ p: v.name, n: m.name, t: m.at, pm: v.pm }); }); }); P2.sort(function (x, y) { return x.t - y.t; });
        return '🆕 **' + w[2] + '(' + md(a) + '~' + md(b) + ')에 ' + (a > t00() ? '시작할' : '시작한') + ' 것** — 새 프로젝트 **' + N.length + '개**, 새 단계 **' + P2.length + '개**' + (N.length ? '\n\n**새 프로젝트**\n' + N.map(function (v) { return '- ' + md(v.pg.first) + ' ' + v.name + ' (PM ' + (v.pm || '-') + ')'; }).join('\n') : '') + (P2.length ? '\n\n**하던 프로젝트의 새 단계**\n\n| 시작 | 프로젝트 | 단계 | PM |\n|---|---|---|---|\n' + P2.slice(0, 25).map(function (x) { return '| ' + [md(x.t) + (x.t > t00() ? ' (예정)' : ''), x.p, x.n, x.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n간트 일정의 시작 날짜로 본 것이라 실제 착수와 다를 수 있습니다.\n\n_(진행 중 프로젝트 ' + d.V.length + '개 — AI 호출 0회)_';
    };
    // 📨 내가 보냈는데 답이 안 온 메일
    window._qaNoAnswer = async function (q) {
        await ident(); var t0 = t00(), pr = person(q), me = String(pr.key || '').toLowerCase(), nm = pr.name || '', nz = function (s) { var x = String(s || ''), p; do { p = x; x = x.replace(/^\s*(\[[^\]]{1,12}\]\s*)?(re|fw|fwd|답장|회신|전달)\s*[:：]\s*/i, ''); } while (x !== p); return x.replace(/\s+/g, ' ').trim().toLowerCase(); }; if (pr.missing || (!me && !nm)) return null;
        var s = await scan('qa:noanswer:' + (me || nm), function (c) { var A = [], O = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw) return; var m = r._mailRaw, st = r._calcStartTs || 0; if (st < t0 - 30 * DAY || st > t0 + DAY) return; var sd = String(m.sender || '').toLowerCase(), o = { k: nz(m.subject), d: String(m.date || '') }; if ((me && sd.indexOf(me + '@') >= 0) || (nm && sd.indexOf(nm) >= 0)) { if (/jira/i.test(sd) || /\/approval\/document\//.test(String(r[c.ci.content] || ''))) return; var x = window._mailContentParse(r[c.ci.content]) || {}; A.push(Object.assign(o, { s: m.subject, p: bare(c.project), i: c.open ? i : -1, to: String(m.to || m.recipients || '').replace(/<[^>]*>/g, '').replace(/["']/g, '').split(',').map(function (y) { return y.trim(); }).filter(Boolean).join(', '), t: x.todo || x.core || '' })); } else O.push(o); }); return { project: bare(c.project), A: A, O: O }; });
        var A = [], O = [], sn = {}; s.list.forEach(function (x) { A = A.concat(x.A || []); O = O.concat(x.O || []); }); A.sort(function (a, b) { return a.d < b.d ? 1 : -1; }); var all = 0; A = A.filter(function (x) { if (sn[x.k]) return false; sn[x.k] = 1; all++; return !O.some(function (o) { return o.k === x.k && o.d > x.d; }); }); var ask = A.filter(function (x) { return /요청|부탁|회신|확인|문의|검토|필요/.test(x.t); });
        return '📨 **' + (pr.me ? '내가' : nm + ' 님이') + ' 보낸 메일 중 그 뒤로 답이 안 보이는 것** (최근 30일) — 보낸 제목 ' + all + '개 중 **' + A.length + '개**, 그중 상대에게 요청이 있는 것 **' + ask.length + '개**' + (ask.length ? '\n' + ask.slice(0, 10).map(function (x) { return '- **' + cut(x.s, 70) + '** (' + x.d.slice(5, 16).replace('T', ' ') + (x.to ? ' · 받는 사람 ' + cut(x.to, 40) : '') + ' · ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + x.p + ')\n  - ' + cut(x.t, 150); }).join('\n') + (ask.length > 10 ? '\n- 외 ' + (ask.length - 10) + '개' : '') : '') + '\n\n간트에 들어온 메일끼리 제목으로 맞춘 것입니다. 말이나 다른 제목으로 답했거나 답장이 간트에 안 들어왔으면 여기 남습니다.\n\n_(AI 호출 0회)_';
    };
    // 🗓 "신뢰성 시험 언제 해" — 간트 단계와 최근 메일
    window._qaStageWhen = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length) ns = [bare(window.currentDriveFileName)]; var T = [['신뢰성 시험', /신뢰성/, /RELIAB|신뢰성/i], ['인증', /인증/, /CERTIF|인증/i], ['금형', /금형|툴링/, /TOOL|금형/i], ['설계', /설계|디자인/, /DESIGN|설계/i], ['개선', /개선/, /IMPROV|개선/i], ['프로토 DR', /프로토\s*DR|proto\s*dr/i, /PROTO DR/i], ['샘플(시제품)', /샘플|시제품/, /PROTO [A-Z](?![A-Za-z])|SPL|SAMPLE|샘플|시제품/i]].filter(function (x) { return x[1].test(q); })[0]; if (!T) return null;
        var out = ns.slice(0, 3).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0]; if (!v) return ''; var M = (v.ms || []).filter(function (m) { return T[2].test(m.name); }), t0 = t00(); if (T[0] === '샘플(시제품)' && M.length > 4) { var M9 = M.filter(function (m) { return m.end >= t0; }); M = (M9.length ? M9 : M.slice(-4)).slice(0, 4); } return '🗓 **' + n + '** ' + T[0] + (M.length ? '\n' + M.map(function (m) { return '- ' + cell(m.name) + ': **' + ymd(m.at) + ' ~ ' + ymd(m.end) + '** (' + (m.at > t0 ? Math.round((m.at - t0) / DAY) + '일 뒤 시작' : m.end >= t0 ? '지금 진행 중, ' + Math.round((m.end - t0) / DAY) + '일 남음' : '날짜가 지남') + ')'; }).join('\n') : '\n- 간트에 그 이름의 단계가 없습니다.'); }).filter(Boolean); if (!out.length) return null;
        var nm = ns[0], s = await scan('qa:stagewhen:' + nm + T[0], function (c) { var L = []; if (bare(c.project) === nm) (c.rows || []).forEach(function (r, i) { if (i && r && window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)) { var n = pName(r), x = window._mailContentParse(r[c.ci.content]) || {}; if (T[1].test(n) || T[2].test(n)) L.push({ t: r._calcStartTs || 0, n: n, c: x.core || '', i: c.open ? i : -1 }); } }); L.sort(function (a, b) { return b.t - a.t; }); return { project: bare(c.project), L: L.slice(0, 5) }; }), L = (s.list.filter(function (x) { return x.project === nm; })[0] || {}).L || [];
        return out.join('\n\n') + (L.length ? '\n\n**최근 메일**\n' + L.map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + cut(x.n, 40) + ' — ' + cut(x.c, 130); }).join('\n') : '') + '\n\n간트 날짜는 표준 일정이라 실제 시험·인증은 메일 쪽이 더 정확할 수 있습니다.\n\n_(AI 호출 0회)_';
    };
    // 🏁 JIRA 를 많이 닫은 사람
    window._qaJiraCloser = async function (q) {
        var d = await views(); if (!d) return null; var ks = [], own = {}; d.V.forEach(function (v) { (v.keys || []).forEach(function (k) { k = String(k).toUpperCase(); if (ks.indexOf(k) < 0) { ks.push(k); own[k] = v.name; } }); }); if (!ks.length) return null; var w = /올해|금년/.test(q) ? [+new Date(new Date().getFullYear(), 0, 1), t00() + DAY - 1, '올해'] : /지난\s*달/.test(q) ? (function () { var n = new Date(); return [+new Date(n.getFullYear(), n.getMonth() - 1, 1), +new Date(n.getFullYear(), n.getMonth(), 1) - 1, '지난달']; })() : week(q);
        var J = await jiraOpen('project in (' + ks.join(',') + ') AND resolved >= "' + ymd(w[0]) + '" AND resolved <= "' + ymd(w[1] + 1) + '" ORDER BY updated DESC', 300); if (!J) return null; var by = {}; J.issues.forEach(function (i) { var a = i.assignee || '담당 없음'; (by[a] = by[a] || []).push(i.key); }); var K = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length; });
        return '🏁 ' + w[2] + '에 해결된 JIRA 이슈 **' + J.issues.length + '건**' + (K.length ? ' — 담당자 기준으로 **' + K[0] + '** 이(가) ' + by[K[0]].length + '건으로 가장 많습니다\n\n| 담당 | 해결 | 이슈 |\n|---|---|---|\n' + K.slice(0, 15).map(function (k) { return '| ' + [k, by[k].length, by[k].slice(0, 6).join(', ') + (by[k].length > 6 ? ' 외' : '')].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n우리 팀 진행 중 프로젝트의 이슈만, **담당자** 로 셌습니다. 해결 단추를 실제로 누른 사람(보통 등록한 품질 담당)은 다를 수 있습니다.\n\n_(JIRA 해결일 — AI 호출 0회)_';
    };
    // 🚨 그 프로젝트(또는 우리 팀)에서 가장 심각한 JIRA
    window._qaIssueTop = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V), V = ns.length ? d.V.filter(function (v) { return ns.indexOf(v.name) >= 0; }) : d.V, ks = [], own = {}; V.forEach(function (v) { (v.keys || []).forEach(function (k) { k = String(k).toUpperCase(); if (ks.indexOf(k) < 0) { ks.push(k); own[k] = v.name; } }); }); var lab = ns.length ? ns.slice(0, 3).join(', ') : '우리 팀 진행 중 프로젝트'; if (!ks.length) return '🚨 **' + lab + '** 에는 JIRA 프로젝트 코드가 안 적혀 있어 이슈를 찾을 수 없습니다. 프로젝트 개요의 모델 카드에서 JIRA 코드를 적으면 볼 수 있습니다.';
        var J = await jiraOpen('project in (' + ks.join(',') + ') AND resolution = Unresolved ORDER BY priority DESC, created ASC', 200); if (!J) return null; if (!J.issues.length) return '🚨 **' + lab + '** 의 JIRA 에 열린 이슈가 없습니다.'; /* ⚠️ [2026-12-16 실측] 이 JIRA 서버는 Minor 를 크리티컬보다 높게 둔다 — 서버 순서(ORDER BY priority)를 믿지 말고 이름으로 줄 세운다 */ var pr9 = function (i) { var s = String(i.priority || '').toLowerCase(), T9 = window.QA_JIRA_PRIORITY || [], k = -1; T9.forEach(function (g, n) { if (k < 0 && g.some(function (w) { return s.indexOf(String(w).toLowerCase()) >= 0; })) k = n; }); return k < 0 ? T9.length : k; }; J.issues.sort(function (a, b) { return pr9(a) - pr9(b) || (a.created < b.created ? -1 : 1); }); var P2 = String(J.issues[0].priority || '-'), T = J.issues.filter(function (i) { return String(i.priority || '-') === P2; }), by = {}; J.issues.forEach(function (i) { var p = i.priority || '-'; by[p] = (by[p] || 0) + 1; }); var age = function (i) { return Math.round((t00() - Date.parse(String(i.created).slice(0, 10) + 'T00:00:00')) / DAY); };
        return '🚨 **' + lab + '** — 열린 이슈 ' + (J.total || J.issues.length) + '건 중 JIRA 우선순위가 가장 높은 것은 **' + P2 + '** ' + T.length + '건입니다 (오래된 것부터)\n- 우선순위별: ' + Object.keys(by).map(function (k) { return k + ' ' + by[k]; }).join(' · ') + '\n\n| 이슈 | 제목 | 우선순위 | 담당 | 열린 지 | 프로젝트 |\n|---|---|---|---|---|---|\n' + J.issues.slice(0, 10).map(function (i) { return '| ' + [i.key, cut(i.summary, 55), i.priority || '-', i.assignee || '-', age(i) + '일', own[String(i.key).split('-')[0]] || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\nJIRA 에 등록할 때 고른 우선순위라 실제 심각한 정도와 다를 수 있습니다. 제목과 열린 기간을 같이 봐 주세요.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // ⏰ 날짜가 첫 칸인 표에서 제일 먼저 오는 줄
    function dateRows() { var T = String((lastAnswer() || {}).text || '').split('\n').filter(function (l) { return /^\s*\|/.test(l); }); if (T.length < 3) return null; var sp = function (l) { return l.split('|').slice(1, -1).map(function (x) { return x.trim(); }); }, H = sp(T[0]); if (!/^(시작|마감|날짜|등록일|출고)/.test(H[0] || '')) return null; var R = [], t0 = t00(), y = new Date().getFullYear(); for (var i = 2; i < T.length; i++) { var c = sp(T[i]), m = /(?:(\d{4})-)?(\d{1,2})[\/-](\d{1,2})/.exec(c[0] || ''); if (!m || c.length !== H.length) break; R.push({ t: +new Date(+(m[1] || y), m[2] - 1, +m[3]), c: c }); } return R.length ? { H: H, R: R, t0: t0 } : null; }
    window._qaSoonest = async function () { var D = dateRows(); if (!D) return null; var F = D.R.filter(function (r) { return r.t >= D.t0; }).sort(function (a, b) { return a.t - b.t; }), L = F.length ? F : D.R.slice().sort(function (a, b) { return b.t - a.t; }), top = L.filter(function (r) { return r.t === L[0].t; }); return '⏰ 앞 표에서 날짜가 가장 ' + (F.length ? '먼저 오는' : '최근인') + ' 것은 **' + md(L[0].t) + '** ' + top.length + '건입니다.\n\n| ' + D.H.join(' | ') + ' |\n|' + D.H.map(function () { return '---'; }).join('|') + '|\n' + top.slice(0, 10).map(function (r) { return '| ' + r.c.join(' | ') + ' |'; }).join('\n') + '\n\n날짜만 본 것이고 얼마나 중요한지는 따지지 않았습니다.\n\n_(앞 답의 표에서 — AI 호출 0회)_'; };
    // 💰 개발비(NRE) 합계 — 모델·리비전별
    window._qaNreSum = async function (q) {
        var g = await window._qaSourcesFor(q), num = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }, usd = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
        var out = (g && g.srcs || []).slice(0, 3).map(function (s) {
            var td = (s.open ? window.tabData : s.td) || {}, U = td.mcRevisionsByUnit || { '': td.mcRevisions || {} }, T = [], L = {};
            Object.keys(U).forEach(function (u) { Object.keys(U[u] || {}).filter(function (k) { return /^R\d+$/.test(k); }).sort(function (a, b) { return a.slice(1) - b.slice(1); }).forEach(function (rv) { var sum = 0, top = []; (U[u][rv] || []).forEach(function (x) { if (!x || typeof x !== 'object' || /total|합계/i.test(String(x.type || '') + String(x.item || ''))) return; var m = 0; Object.keys(x).forEach(function (k) { if (/nre/i.test(k)) m = Math.max(m, num(x[k])); }); if (m) { sum += m; top.push([m, [x.type, x.item].filter(Boolean).join(' ')]); } }); if (!sum) return; top.sort(function (a, b) { return b[0] - a[0]; }); T.push([u || '-', rv, usd(sum), top.slice(0, 3).map(function (y) { return y[1] + ' ' + usd(y[0]); }).join(', ')]); L[u || '-'] = [rv, sum]; }); });
            var us = Object.keys(L), tot = us.reduce(function (a, u) { return a + L[u][1]; }, 0);
            return '💰 **' + s.file + '** 개발비(NRE)' + (T.length ? '\n\n모델마다 금액이 적힌 가장 최근 리비전을 더하면 **' + usd(tot) + '** 입니다 (' + us.map(function (u) { return u + ' ' + L[u][0] + ' ' + usd(L[u][1]); }).join(' + ') + ')\n\n| 모델 | 리비전 | 개발비 | 큰 항목 |\n|---|---|---|---|\n' + T.map(function (r) { return '| ' + r.map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n재료비(M.C)에 개발비가 적힌 줄이 없습니다.'); });
        return out.length ? out.join('\n\n---\n\n') + '\n\n재료비(M.C)의 NRE 칸(견적·예상)이고 실제 지출은 아닙니다. 모델끼리 같이 쓰는 금형이 양쪽에 적혔으면 겹쳐 더해집니다.\n\n_(AI 호출 0회)_' : null;
    };
    // 💰 앞 개발비 표의 한 줄 → 그 리비전의 항목 전부
    function nreRow(q) { var t = String((lastAnswer() || {}).text || ''); if (t.indexOf('개발비(NRE)') < 0) return null; var R = t.split('\n').filter(function (l) { return /^\|/.test(l); }).slice(2).map(function (l) { return l.split('|').slice(1, -1).map(function (x) { return x.trim(); }); }), w = { '첫': 1, '두': 2, '세': 3, '네': 4 }, m = /(첫|두|세|네)\s*번째|(\d{1,2})\s*번/.exec(q), n = m ? (m[1] ? w[m[1]] : +m[2]) : 0, p = (/\*\*([^*]+)\*\* 개발비/.exec(t) || [])[1]; var r = R[n - 1]; return r && p ? { p: p, u: r[0], rv: r[1] } : null; }
    window._qaNreItems = async function (q) {
        var x = nreRow(q); if (!x) return null; var g = await window._qaSourcesFor(x.p), s = (g && g.srcs || [])[0]; if (!s) return null; var td = (s.open ? window.tabData : s.td) || {}, U = td.mcRevisionsByUnit || { '': td.mcRevisions || {} }, A = ((U[x.u === '-' ? '' : x.u] || {})[x.rv]) || [], num = function (v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }, L = [], T = 0;
        A.forEach(function (r) { if (!r || typeof r !== 'object' || /total|합계/i.test(String(r.type || '') + String(r.item || ''))) return; var m = 0; Object.keys(r).forEach(function (k) { if (/nre/i.test(k)) m = Math.max(m, num(r[k])); }); if (m) { T += m; L.push([m, r.type || '-', r.item || '-', String(r.description || r.desc || r.spec || r.note || '')]); } }); L.sort(function (a, b) { return b[0] - a[0]; }); if (!L.length) return null;
        return '💰 **' + s.file + '** ' + x.u + ' ' + x.rv + ' 개발비 항목 ' + L.length + '개, 합계 **$' + Math.round(T).toLocaleString('en-US') + '**\n\n| 구분 | 항목 | 개발비 | 내용 |\n|---|---|---|---|\n' + L.map(function (r) { return '| ' + [r[1], r[2], '$' + Math.round(r[0]).toLocaleString('en-US'), cut(r[3], 70) || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n_(재료비(M.C)의 NRE 칸 그대로 — AI 호출 0회)_';
    };
    // 🪐 그 프로젝트(고객사)에 이슈·막힌 일이 있나
    window._qaProjIssues = async function (q) {
        var d = await views(); if (!d) return null; var tk = (String(q).match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).map(function (x) { return x.toUpperCase(); }), cu = d.V.filter(function (v) { return tk.indexOf(v.name.split(/[_\s]/)[0].toUpperCase()) >= 0 && !/^LNW/i.test(v.name); }), ns = await projNames(q, d.V), V = d.V.filter(function (v) { return ns.indexOf(v.name) >= 0; }); if (cu.length && (!V.length || V.length > 1 && V.every(function (v) { return cu.indexOf(v) >= 0; }))) V = cu; if (!V.length) return null;
        var ks = [], own = {}; V.forEach(function (v) { (v.keys || []).forEach(function (k) { k = String(k).toUpperCase(); if (!own[k]) ks.push(k); own[k] = v.name; }); }); var J = ks.length ? await jiraOpen('project in (' + ks.join(',') + ') AND resolution = Unresolved ORDER BY created DESC', 200) : { issues: [], total: 0 }, I = (J && J.issues) || [], bl = [], kb = [], de = 0; V.forEach(function (v) { v.blocked.forEach(function (x) { if (/^[A-Z]{3,}-\d/.test(String(x.name || x.title || ''))) { kb.push(String(x.name || x.title)); return; } bl.push({ p: v.name, x: x }); }); de += v.decide.length; }); var nk = V.filter(function (v) { return !(v.keys || []).length; }), byN = '';
        // 코드가 하나도 안 적혀 있으면 0건이라고 하지 않고 이름으로 찾아 본다(다른 프로젝트 것이 섞일 수 있어 그렇게 적는다)
        if (!ks.length) { var w0 = (V.length > 1 ? V[0].name.split(/[_\s]/)[0] : (V[0].name.split(/[_\s]/)[1] || V[0].name.split(/[_\s]/)[0])).replace(/[^\w]/g, ''); if (w0.length > 2) { J = await jiraOpen('text ~ "' + w0 + '" AND resolution = Unresolved AND created >= "-730d" ORDER BY created DESC', 50); I = (J && J.issues) || []; byN = w0; } }
        var lab = V.length > 2 ? V[0].name.split(/[_\s]/)[0].toUpperCase() + ' 프로젝트 ' + V.length + '개' : V.map(function (v) { return v.name; }).join(', ');
        return '🪐 **' + lab + '** — ' + (byN ? '개요에 JIRA 코드가 없어 "' + byN + '" 이름으로 찾은 최근 2년의 열린 이슈 ' : '열린 JIRA 이슈 ') + (J ? (J.total || I.length) + '건' : '못 읽음') + ' · 막힌 일 ' + (bl.length + kb.length) + '건' + (kb.length ? '(막힘으로 표시한 JIRA 이슈 ' + kb.length + '건 포함)' : '') + ' · 결정할 것 ' + de + '건' + (kb.length ? '\n\n**막힘으로 표시한 이슈**\n' + kb.slice(0, 6).map(function (x) { return '- 🪐 **' + cut(x, 70) + '**'; }).join('\n') : '') + (bl.length ? '\n\n**막힌 일**\n' + bl.slice(0, 10).map(function (b) { return '- ' + (V.length > 1 ? '[' + b.p + '] ' : '') + '**' + cut(b.x.name || b.x.title, 50) + '**' + (b.x.text ? ' — ' + cut(b.x.text, 110) : ''); }).join('\n') + (bl.length > 10 ? '\n- 외 ' + (bl.length - 10) + '건' : '') : '') + (I.length ? '\n\n**열린 JIRA 이슈** (최근 것부터)\n\n| 이슈 | 제목 | 우선순위 | 담당 | 등록 | 프로젝트 |\n|---|---|---|---|---|---|\n' + I.slice(0, 12).map(function (i) { return '| ' + [i.key, cut(i.summary, 55), i.priority || '-', i.assignee || '-', String(i.created || '').slice(0, 10), own[String(i.key).split('-')[0]] || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (I.length > 12 ? '\n\n외 ' + ((J.total || I.length) - 12) + '건' : '') : '') + (byN && I.length ? '\n\n이름이 글 속에 나온 이슈라 다른 프로젝트 것이 섞일 수 있습니다.' : '') + (nk.length ? '\n\n개요에 JIRA 코드가 안 적힌 프로젝트: ' + nk.map(function (v) { return v.name; }).join(', ') : '') + '\n\n_(JIRA 와 프로젝트 현황에서 — AI 호출 0회)_';
    };
    // 👤 그 사람에게 남은 일 — 진행 중 프로젝트 전체
    window._qaPersonLeft = async function (q) {
        await ident(); var d = await views(), p = person(q); if (!d || !p.name) return null; var nm = p.name, rec = /요즘|최근|요새|하고\s*있|맡은|맡고|하는\s*일/.test(q), R = [], M0 = [], t0 = t00(), on = bare(window.currentDriveFileName); d.V.forEach(function (v) { var mine = function (x) { return x.row && rowWho(x.row, v.meta, v.m3).split(',').some(function (n) { return n.trim() === nm; }); }, op = v.name === on; v.late.concat(v.left.filter(function (x) { return v.late.indexOf(x) < 0; })).forEach(function (x) { if (mine(x) && (x.end || 0) <= t0 + 60 * DAY) R.push({ p: v.name, x: x, late: v.late.indexOf(x) >= 0, op: op }); }); (v.mail || []).forEach(function (x) { if (mine(x)) M0.push({ p: v.name, x: x, op: op }); }); });
        R.sort(function (a, b) { return (a.x.end || 0) - (b.x.end || 0); }); var urg = /급|먼저|우선/.test(q), us = function (m) { var s = (m.x.name || '') + ' ' + (m.x.text || ''); return (/긴급|급하|시급|asap|urgent|최대한\s*빠|즉시|금일|당일|중단|불가|지연/i.test(s) ? 2 : 0) + ((m.x.start || 0) >= t0 - 4 * DAY ? 1 : 0); }; M0.sort(function (a, b) { return (urg ? us(b) - us(a) : 0) || (b.x.start || 0) - (a.x.start || 0); }); var sn = {}, M1 = []; M0.forEach(function (m) { var k = m.x.name; if (sn[k]) { sn[k].n++; return; } m.n = 1; sn[k] = m; M1.push(m); }); var g = function (m) { return m.op && m.x.idx > 0 ? '#G' + m.x.idx + ' ' : ''; };
        return '👤 **' + nm + '** ' + (urg ? '님이 급하게 볼 일' : rec ? '님이 요즘 맡은 일' : '님에게 남은 일') + ' — 진행 중 프로젝트 ' + d.V.length + '개에서\n\n**간트 일정** ' + R.length + '건 (마감이 두 달 안이거나 지난 것)' + (R.length ? '\n' + R.slice(0, 12).map(function (r) { return '- ' + (r.late ? '🔴 지남 ' : '') + md(r.x.end) + ' ' + g(r) + '**' + cut(r.x.name, 45) + '** — ' + r.p; }).join('\n') + (R.length > 12 ? '\n- 외 ' + (R.length - 12) + '건' : '') : '\n- 없음') + '\n\n**최근 메일에서 들어온 일** ' + M1.length + '건' + (urg ? ' (긴급·지연 같은 말이 있거나 나흘 안에 온 것부터)' : '') + (M1.length ? '\n' + M1.slice(0, 12).map(function (m) { return '- ' + md(m.x.start) + ' ' + g(m) + '**' + cut(m.x.name, 45) + '** — ' + m.p + (m.n > 1 ? ' 외 ' + (m.n - 1) + '곳' : '') + (m.x.text ? ' · ' + cut(m.x.text, 80) : ''); }).join('\n') + (M1.length > 12 ? '\n- 외 ' + (M1.length - 12) + '건' : '') : '\n- 없음') + '\n\n개요에 그 업무 구분의 담당자로 적힌 프로젝트만 잡힙니다. 메일 업무는 끝나도 완료로 안 바꾸는 경우가 많아 이미 한 일이 섞일 수 있습니다.\n\n_(AI 호출 0회)_';
    };
    // 🆕 기간 안에 새로 생긴 JIRA
    window._qaJiraNew = async function (q) {
        var w = !dayRange(q, true) && /지난\s*주/.test(q) ? (function () { var a = week('이번 주'); return [a[0] - 7 * DAY, a[0] - 1, '지난 주']; })() : week(q), d = await views(); if (!d) return null; var own = {}; d.V.forEach(function (v) { (v.keys || []).forEach(function (k) { own[String(k).toUpperCase()] = v.name; }); }); var J = await jiraOpen('created >= "' + ymd(w[0] + 36e5) + '" AND created < "' + ymd(w[1] + 1 + 36e5) + '" ORDER BY created DESC', 200); if (!J) return null; var T = J.issues.filter(function (i) { return own[String(i.key).split('-')[0]]; }), O = J.issues.length - T.length, by = {}; T.forEach(function (i) { var p = own[i.key.split('-')[0]]; by[p] = (by[p] || 0) + 1; });
        return '🆕 **' + w[2] + '(' + md(w[0]) + '~' + md(Math.min(w[1], t00())) + ') 새로 생긴 JIRA** — 우리 팀 프로젝트 **' + T.length + '건**' + (O ? ' (다른 팀 것까지 ' + (J.total || J.issues.length) + '건)' : '') + (T.length ? '\n- 프로젝트별: ' + Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (k) { return k + ' ' + by[k]; }).join(' · ') + '\n\n| 등록 | 이슈 | 제목 | 상태 | 담당 | 프로젝트 |\n|---|---|---|---|---|---|\n' + T.slice(0, 30).map(function (i) { return '| ' + [String(i.created).slice(5, 10), i.key, cut(i.summary, 55), i.status || '-', i.assignee || '-', own[i.key.split('-')[0]]].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\nJIRA 코드가 개요에 적힌 진행 중 프로젝트만 우리 팀 것으로 셌습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🏢 다른 부서에서 우리 쪽에 물어보거나 요청한 것
    var DEPTS = /(영업|제품\s*보증|품질|구매|생산|시제품|연구\s*관리|수입\s*수출|기술|고객\s*만족|개발\s*[1-7])\s*\d?\s*(팀|쪽|파트|부서)/;
    window._qaDeptAsk = async function (q) {
        var m = DEPTS.exec(q), p1 = !m ? person(q) : null; if (!m && !(p1 && p1.name)) return null; var ea = p1 ? String(((window._addrFindByName && window._addrFindByName(p1.name)) || {}).email || '').trim().toLowerCase() : ''; if (!m && !ea) return null; var w0 = m ? m[1].replace(/\s+/g, '') : '', no = (/(\d)\s*팀/.exec(q) || [])[1], A = (window.tabData || {}).addressBook || [], by = {}; A.forEach(function (a) { if (a.email && a.dept) by[String(a.email).trim().toLowerCase()] = a; }); var t0 = t00(), w = /이번\s*(주|달)|지난\s*주|오늘/.test(q) ? week(q) : [t0 - 14 * DAY, t0 + DAY - 1, '최근 2주'];
        var s = await scan('qa:deptask', function (c) { var L = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw || (r._calcStartTs || 0) < t00() - 45 * DAY) return; var e = (/[\w.\-+]+@[\w.\-]+/.exec(String(r._mailRaw.sender || '')) || [])[0], x = window._mailContentParse(r[c.ci.content]) || {}; if (e) L.push({ e: e.toLowerCase(), t: r._calcStartTs || 0, n: pName(r), c: x.core || '', d: x.todo || '', i: c.open ? i : -1 }); }); return { project: bare(c.project), L: L }; });
        var sn = {}, L = []; s.list.forEach(function (x) { (x.L || []).forEach(function (y) { var a = by[y.e], dp = a ? String(a.dept).replace(/\s+/g, '') : ''; if (!a || (ea ? y.e !== ea : dp.indexOf(w0) < 0) || (no && dp.indexOf(no) < 0) || y.t < w[0] || y.t > w[1] || !/요청|문의|확인|회신|가능|여부|부탁|필요/.test(y.n + y.c + y.d)) return; var k = y.e + '|' + y.n + '|' + md(y.t); if (sn[k]) { if (sn[k].ps.indexOf(x.project) < 0) sn[k].ps.push(x.project); if (y.i >= 0) sn[k].i = y.i; return; } y.ps = [x.project]; y.a = a; sn[k] = y; L.push(y); }); }); L.sort(function (a, b) { return b.t - a.t; }); var who = {}; L.forEach(function (x) { var k = x.a.name + '(' + x.a.dept + ')'; who[k] = (who[k] || 0) + 1; });
        var pj = {}; L.forEach(function (x) { x.ps.forEach(function (z) { pj[z] = (pj[z] || 0) + 1; }); }); return '🏢 **' + (m ? m[0].replace(/\s+/g, ' ') + '에서 온' : p1.name + ' 님이 보낸') + ' 질문·요청** — ' + w[2] + ' ' + L.length + '건' + (L.length ? (m ? '\n- 보낸 사람: ' : '\n- 많이 물어본 프로젝트: ' + Object.keys(pj).sort(function (a, b) { return pj[b] - pj[a]; }).slice(0, 5).map(function (k) { return k + ' ' + pj[k]; }).join(' · ') + '\n- 보낸 사람: ') + Object.keys(who).sort(function (a, b) { return who[b] - who[a]; }).slice(0, 8).map(function (k) { return k + ' ' + who[k]; }).join(' · ') + '\n\n' + L.slice(0, 15).map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + '**' + cut(x.n, 45) + '** — ' + x.a.name + ' · ' + x.ps.slice(0, 2).join(', ') + (x.ps.length > 2 ? ' 외 ' + (x.ps.length - 2) : '') + '\n  - ' + cut(x.d || x.c, 150); }).join('\n') + (L.length > 15 ? '\n- 외 ' + (L.length - 15) + '건' : '') : '') + '\n\n보낸 사람의 부서는 주소록에서 봤고, 우리 팀이 이미 답한 것도 섞여 있습니다.\n\n_(간트에 들어온 메일 — AI 호출 0회)_';
    };
    // ✅ 기간 안에 닫힌 JIRA(우리 팀)
    window._qaJiraClosed = async function (q) {
        var w = !dayRange(q, true) && /지난\s*주/.test(q) ? (function () { var a = week('이번 주'); return [a[0] - 7 * DAY, a[0] - 1, '지난 주']; })() : week(q), d = await views(); if (!d) return null; var own = {}; d.V.forEach(function (v) { (v.keys || []).forEach(function (k) { own[String(k).toUpperCase()] = v.name; }); }); var ks = Object.keys(own); if (!ks.length) return null; var J = await jiraOpen('project in (' + ks.join(',') + ') AND resolutiondate >= "' + ymd(w[0] + 36e5) + '" AND resolutiondate < "' + ymd(w[1] + 1 + 36e5) + '" ORDER BY resolutiondate DESC', 200); if (!J) return null;
        return '✅ **' + w[2] + '(' + md(w[0]) + '~' + md(Math.min(w[1], t00())) + ') 닫힌 JIRA** — 우리 팀 프로젝트 **' + J.issues.length + '건**' + (J.issues.length ? '\n\n| 이슈 | 제목 | 담당 | 프로젝트 | 등록 |\n|---|---|---|---|---|\n' + J.issues.slice(0, 30).map(function (i) { return '| ' + [i.key, cut(i.summary, 55), i.assignee || '-', own[i.key.split('-')[0]] || '-', String(i.created || '').slice(0, 10)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n개요에 JIRA 코드가 적힌 진행 중 프로젝트 ' + ks.length + '개 코드만 봤습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🏭 그 기간에 양산 단계에 들어가는 프로젝트
    window._qaMpSoon = async function (q) {
        var d = await views(), n0 = new Date(), y = n0.getFullYear(), mo = n0.getMonth(); if (!d) return null; var w = /반기/.test(q) ? week(q) : /다다음\s*달/.test(q) ? [+new Date(y, mo + 2, 1), +new Date(y, mo + 3, 1) - 1, '다다음 달'] : /다음\s*달/.test(q) ? [+new Date(y, mo + 1, 1), +new Date(y, mo + 2, 1) - 1, '다음 달'] : /내년\s*\d{1,2}\s*월/.test(q) ? (function (k) { return [+new Date(y + 1, k - 1, 1), +new Date(y + 1, k, 1) - 1, '내년 ' + k + '월']; })(+/내년\s*(\d{1,2})\s*월/.exec(q)[1]) : /내년/.test(q) ? [+new Date(y + 1, 0, 1), +new Date(y + 2, 0, 1) - 1, '내년'] : /올해|금년/.test(q) ? [t00(), +new Date(y + 1, 0, 1) - 1, '올해 남은 동안'] : week(q), RX = /MASS|(^|[^A-Z])MP([^A-Z]|$)|양산/i, L = [];
        d.V.forEach(function (v) { (v.ms || []).forEach(function (m) { if (RX.test(m.name) && m.at >= w[0] && m.at <= w[1]) L.push({ v: v, m: m }); }); }); L.sort(function (a, b) { return a.m.at - b.m.at; });
        var s = await scan('qa:mpmail', function (c) { var R = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || !(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)) || (r._calcStartTs || 0) < t00() - 21 * DAY) return; var n = pName(r), x = window._mailContentParse(r[c.ci.content]) || {}; if (/양산|생산\s*(일정|계획|예정)/.test(n + (x.core || ''))) R.push({ t: r._calcStartTs || 0, n: n, c: x.core || '', i: c.open ? i : -1 }); }); return { project: bare(c.project), R: R }; }), ML = [], sn = {}, mm = new Date(w[0]).getMonth() + 1, mre = new RegExp('(^|[^0-9])' + mm + '\\s*(월|/)'); s.list.forEach(function (x) { (x.R || []).forEach(function (r) { if (w[1] - w[0] < 40 * DAY && !mre.test(r.n + ' ' + r.c)) return; var k = r.n + md(r.t); if (sn[k]) { if (sn[k].ps.indexOf(x.project) < 0) sn[k].ps.push(x.project); return; } r.ps = [x.project]; sn[k] = r; ML.push(r); }); }); ML.sort(function (a, b) { return b.t - a.t; });
        return '🏭 **' + w[2] + '(' + md(w[0]) + '~' + md(w[1]) + ') 양산 단계가 시작되는 프로젝트** — ' + L.length + '개' + (L.length ? '\n\n| 시작 | 프로젝트 | 단계 | PM |\n|---|---|---|---|\n' + L.slice(0, 20).map(function (x) { return '| ' + [ymd(x.m.at + 36e5), x.v.name, x.m.name, x.v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : ' (간트에 그 기간에 시작하는 양산 단계가 없습니다)') + (ML.length ? '\n\n**메일에서 나온 생산·양산 이야기** (최근 3주) ' + ML.length + '건\n' + ML.slice(0, 10).map(function (r) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 42) + '** — ' + r.ps.slice(0, 2).join(', ') + (r.ps.length > 2 ? ' 외 ' + (r.ps.length - 2) : '') + '\n  - ' + cut(r.c, 150); }).join('\n') + (ML.length > 10 ? '\n- 외 ' + (ML.length - 10) + '건' : '') : '') + '\n\n간트 날짜는 표준 일정이라, 실제 생산은 메일 쪽이 더 정확할 수 있습니다.\n\n_(진행 중 프로젝트 ' + d.V.length + '개 — AI 호출 0회)_';
    };
    // 🗓 그 프로젝트의 남은 단계
    window._qaStagesLeft = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length || ns.length > 4) return null; var t0 = t00(), V = ns.map(function (n) { return d.V.filter(function (v) { return v.name === n; })[0]; }).filter(Boolean); if (!V.length) return null;
        return V.map(function (v) { var M = (v.ms || []).filter(function (m) { return m.end >= t0; }).sort(function (a, b) { return a.at - b.at; }); return '🗓 **' + v.name + '** 남은 단계 ' + M.length + '개' + (v.pm ? ' · PM ' + v.pm : '') + (M.length ? '\n\n| 시작 | 끝 | 단계 | |\n|---|---|---|---|\n' + M.slice(0, 25).map(function (m) { return '| ' + [ymd(m.at + 36e5), ymd(m.end), m.name, m.at <= t0 ? '지금 진행 중' : Math.round((m.at - t0) / DAY) + '일 뒤'].map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n간트에 남은 단계가 없습니다.') + '\n\n이미 지난 일 ' + v.late.length + '건 · 막힌 일 ' + v.blocked.length + '건 · 결정할 것 ' + v.decide.length + '건'; }).join('\n\n---\n\n') + '\n\n간트의 단계 날짜이고, 개요의 마일스톤과 다를 수 있습니다.\n\n_(AI 호출 0회)_';
    };
    // 🔎 "샘플 반납해야 하는 거", "성적서 안 온 거" — 진행 중 프로젝트 전체의 최근 메일 업무에서
    var TOPIC_ALL = [['부족·모자람', /부족|모자라|모자란|shortage/i], ['원가 절감', /원가\s*(절감|인하|개선)|cost\s*(down|reduction|saving)|재료비\s*(개선|절감)/i], ['반납', /반납|회수/], ['성적서·인증서', /성적서|인증서|certificate|test\s*report|FA\s*(report|승인)/i], ['견적', /견적|quotation|quote/i], ['계정대체', /계정\s*대체/], ['재작업', /재작업|rework/i], ['폐기', /폐기|scrap/i], ['비용 청구', /(비용|유상|샘플\s*비)\S*\s*청구|청구\s*(여부|필요)|invoice|인보이스/i], ['입고·배송 지연', /(입고|배송|납기|공급|수급)\S*.{0,12}(지연|늦|연기|미뤄|불가|부족)|(지연|늦)\S*.{0,8}(입고|배송|납기|자재)|shortage/i], ['대체 패널', /대체\s*(패널|판넬|panel)|(패널|panel)\s*대체/i], ['단종', /단종|\bEOL\b|\bLTB\b|last\s*time\s*buy|discontinu/i], ['전시회', /(^|[^가-힣])전시(회|용|\s*샘플|\s*준비)|\bICE\s*(전시|show|샘플|20\d\d)|\bG2E\b/i], ['고온고습 시험', /고온\s*고습|고습/, 1], ['저온 시험', /저온\s*(동작|시험|저장|방치)?/, 1], ['진동 시험', /진동/, 1], ['낙하 시험', /낙하/, 1], ['운송 시험', /운송\s*시험/, 1], ['방치 시험', /방치/, 1], ['ESD 시험', /\bESD\b|정전기/i, 1]];
    /** 메일 업무의 진짜 날짜 — 간트 시작일은 앞 업무를 따라 미래로 밀려 있을 수 있다(2026-12-16 실측: 9월 메일이 다음 해 4/17) */
    function mailTs(r, ci) { var src0 = ci ? String(r[ci.content] || '') : ''; if (!(r._mailRaw || {}).date) { var c0 = r._calcStartTs || 0; if (c0 <= t00() + 2 * DAY) return c0; var z = /(20\d\d)[-.\/](\d{1,2})[-.\/](\d{1,2})/.exec(src0); return z ? +new Date(+z[1], z[2] - 1, +z[3]) : 0; } var m = /(20\d\d)[-.\/](\d{1,2})[-.\/](\d{1,2})/.exec(String((r._mailRaw || {}).date || '')), t = m ? +new Date(+m[1], m[2] - 1, +m[3]) : Date.parse(String((r._mailRaw || {}).date || '')); return t > 1e12 ? t : (r._calcStartTs || 0); }
    window._qaTopicAll = async function (q) {
        var T = TOPIC_ALL.filter(function (x) { return x[1].test(q); })[0]; if (!T) return null; await ident(); var s = await scan('qa:topicall:' + T[0], function (c) { var R = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || !(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)) || mailTs(r, c.ci) < t00() - 45 * DAY || String(r[c.ci.status] || '').trim() === '완료') return; var n = pName(r), x = window._mailContentParse(r[c.ci.content]) || {}, hit = T[1].test(n) ? 2 : T[1].test((x.core || '') + (x.todo || '')) ? 1 : 0; if (hit) R.push({ t: mailTs(r, c.ci), n: n, c: x.core || '', d: x.todo || '', h: hit, w: rowWho(r, c.meta, c.members3), i: c.open ? i : -1 }); }); return { project: bare(c.project), R: R }; });
        var sn = {}, L = []; s.list.forEach(function (x) { (x.R || []).forEach(function (r) { var k = r.n + md(r.t); if (sn[k]) { if (sn[k].ps.indexOf(x.project) < 0) sn[k].ps.push(x.project); return; } r.ps = [x.project]; sn[k] = r; L.push(r); }); }); L.sort(function (a, b) { return b.h - a.h || b.t - a.t; }); var H = L.filter(function (r) { return r.h === 2; }), JT = '';
        if (T[2]) { var dv = await views(), own = {}; ((dv && dv.V) || []).forEach(function (v) { (v.keys || []).forEach(function (k) { own[String(k).toUpperCase()] = v.name; }); }); var ks = Object.keys(own), J = ks.length ? await jiraOpen('project in (' + ks.join(',') + ') ORDER BY created DESC', 400) : null, I = ((J && J.issues) || []).filter(function (i) { return T[1].test(i.summary || ''); }), op = I.filter(function (i) { return !i.resolution; }), pj = {}; I.forEach(function (i) { var p = own[i.key.split('-')[0]]; pj[p] = pj[p] || [0, 0]; pj[p][i.resolution ? 1 : 0]++; }); JT = '🧪 **' + T[0] + '에서 나온 JIRA 이슈** ' + I.length + '건 — 열림 ' + op.length + ' · 해결 ' + (I.length - op.length) + (I.length ? '\n- 프로젝트별(열림/해결): ' + Object.keys(pj).sort(function (a, b) { return pj[b][0] - pj[a][0]; }).map(function (p) { return p + ' ' + pj[p][0] + '/' + pj[p][1]; }).join(' · ') + '\n\n| 이슈 | 제목 | 상태 | 담당 | 프로젝트 |\n|---|---|---|---|---|\n' + op.concat(I.filter(function (i) { return i.resolution; })).slice(0, 12).map(function (i) { return '| ' + [i.key, cut(i.summary, 60), i.status + (i.resolution ? ' (' + i.resolution + ')' : ''), i.assignee || '-', own[i.key.split('-')[0]]].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\nJIRA 코드가 개요에 적힌 프로젝트만 봤습니다.\n\n---\n\n'; }
        return JT + '🔎 **' + T[0] + '** 관련 업무 — 최근 45일, 진행 중 프로젝트 전체에서 업무 이름에 나온 것 ' + H.length + '건, 내용에 나온 것 ' + (L.length - H.length) + '건' + (L.length ? '\n' + L.slice(0, 15).map(function (r) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 45) + '** — ' + r.ps.slice(0, 2).join(', ') + (r.ps.length > 2 ? ' 외 ' + (r.ps.length - 2) : '') + ' · 담당 ' + (r.w || '안 적힘') + '\n  - ' + cut(r.d || r.c, 150); }).join('\n') + (L.length > 15 ? '\n- 외 ' + (L.length - 15) + '건' : '') : '') + '\n\n완료로 바꾼 업무만 뺐습니다. 이미 끝났는데 안 바꾼 것이 섞일 수 있어, 아직 남았는지는 확인이 필요합니다.\n\n_(간트에 들어온 메일 — AI 호출 0회)_';
    };
    // 📅 앞 답이 다른 프로젝트의 #G 줄을 말했을 때 "그 업무 언제까지" — 열린 프로젝트의 같은 번호를 답하면 다른 업무다(2026-12-16 실측)
    function otherRow(q) { if (!/^\s*(그|이)\s*(업무|일|건|거)/.test(q) || !/언제|마감|기한|담당|누구|상태/.test(q) || /#G/.test(q)) return null; var t = String((lastAnswer() || {}).text || ''), g = /#G(\d+)/.exec(t), D = (window._projectIndexCache || {}).data, L = Array.isArray(D) ? D : (D && D.projects) || [], on = bare(window.currentDriveFileName); if (!g) return null; /* 프로젝트가 여럿 나오면 맨 앞에 적힌 것이 그 답의 주인이다 */ var H = L.map(function (e) { return bare(e.file_name); }).filter(function (n, i, a) { return n && a.indexOf(n) === i && t.indexOf(n) >= 0; }).sort(function (a, b) { return t.indexOf(a) - t.indexOf(b) || b.length - a.length; }); if (!H.length && PREV) H = [PREV]; return H.length && H[0] !== on ? { p: H[0], i: +g[1] } : null; }
    window._qaOtherRow = async function (q) {
        var o = otherRow(q); if (!o) return null; var s = await scan('qa:orow:' + o.p + ':' + o.i, function (c) { if (bare(c.project) !== o.p) return { project: bare(c.project) }; var r = (c.rows || [])[o.i]; return { project: bare(c.project), x: r ? { n: pName(r), a: r._calcStartTs || 0, e: r._calcPlanTs || 0, s: String(r[c.ci.status] || ''), w: rowWho(r, c.meta, c.members3), m: !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)) } : null }; }), x = (s.list.filter(function (y) { return y.project === o.p; })[0] || {}).x; if (!x || !x.n) return null;
        return '📅 **' + o.p + '** 의 #G' + o.i + ' **' + cut(x.n, 60) + '** — 마감 **' + (x.e ? ymd(x.e + 36e5) : '안 적힘') + '** (시작 ' + (x.a ? ymd(x.a + 36e5) : '-') + ' · 담당 ' + (x.w || '안 적힘') + ' · ' + (window._ganttStatusLabel ? window._ganttStatusLabel(x.s) : x.s) + ')' + (x.e && x.e < t00() ? '\n\n마감이 ' + Math.round((t00() - x.e) / DAY) + '일 지났습니다.' : '') + (x.m ? '\n\n메일에서 들어온 업무라 날짜는 메일 분석이 잡은 것입니다.' : '') + '\n\n_(간트 칸 그대로 — AI 호출 0회)_';
    };
    // 🏁 그 기간 안에 끝나야 하는 단계 — 프로젝트 전체
    window._qaStageDue = async function (q) {
        var d = await views(); if (!d) return null; var n0 = new Date(), t0 = t00(), w = /올해|연내|연말/.test(q) ? [t0, +new Date(n0.getFullYear() + 1, 0, 1) - 1, '올해 안'] : /다음\s*달/.test(q) ? [+new Date(n0.getFullYear(), n0.getMonth() + 1, 1), +new Date(n0.getFullYear(), n0.getMonth() + 2, 1) - 1, '다음 달'] : week(q), L = [], me = /(^|\s)(내|제|나의)\s/.test(q) ? nameSet(person('내')) : null; d.V.forEach(function (v) { if (me && !Object.keys(v.ow).some(function (o) { return me[o]; })) return; (v.ms || []).forEach(function (m) { if (m.end >= Math.max(w[0], t0) && m.end <= w[1]) L.push({ v: v, m: m }); }); }); L.sort(function (a, b) { return a.m.end - b.m.end; }); var by = {}; L.forEach(function (x) { by[x.v.pm || '-'] = (by[x.v.pm || '-'] || 0) + 1; });
        return '🏁 **' + w[2] + '(~' + md(w[1]) + ')에 끝나야 하는 단계** — ' + L.length + '개' + (L.length ? '\n- PM별: ' + Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (k) { return k + ' ' + by[k]; }).join(' · ') + '\n\n| 끝 | 프로젝트 | 단계 | 남은 날 | PM |\n|---|---|---|---|---|\n' + L.slice(0, 40).map(function (x) { return '| ' + [md(x.m.end), x.v.name, x.m.name, Math.round((x.m.end - t0) / DAY) + '일', x.v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 40 ? '\n\n외 ' + (L.length - 40) + '개' : '') : '') + '\n\n간트의 단계 날짜이고 표준 일정이라 실제와 다를 수 있습니다.\n\n_(진행 중 프로젝트 ' + d.V.length + '개 — AI 호출 0회)_';
    };
    // 📍 "이중원은 지금 어디 있어" — 앱은 위치를 모른다. 단서(출장 이야기·마지막으로 보낸 메일)만
    window._qaWhere = async function (q) {
        var p = person(q); if (!p.name) return null; var nm = p.name, a = (window._addrFindByName && window._addrFindByName(nm)) || {}, em = String(a.email || '').toLowerCase(), s = await scan('qa:where:' + nm, function (c) { var T = [], M = null; (c.rows || []).forEach(function (r, i) { if (!i || !r || !(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci))) return; var t = mailTs(r, c.ci), x = window._mailContentParse(r[c.ci.content]) || {}, b = pName(r) + ' ' + (x.core || '') + ' ' + (x.todo || ''); if (em && String((r._mailRaw || {}).sender || '').toLowerCase().indexOf(em) >= 0 && (!M || t > M.t)) M = { t: t, n: pName(r) }; if (t >= t00() - 21 * DAY && /출장|방문|파견|휴가/.test(b) && b.indexOf(nm) >= 0) T.push({ t: t, n: pName(r), c: x.core || '' }); }); return { project: bare(c.project), T: T, M: M }; }), T = [], M = null, sn = {}; s.list.forEach(function (x) { (x.T || []).forEach(function (y) { var k = y.n + md(y.t); if (!sn[k]) { sn[k] = 1; y.p = x.project; T.push(y); } }); if (x.M && (!M || x.M.t > M.t)) M = Object.assign({ p: x.project }, x.M); }); T.sort(function (x, y) { return y.t - x.t; });
        return '📍 앱은 사람의 지금 위치를 알 수 없습니다. **' + nm + '** 님에 대한 단서만 보여 드립니다.\n- 소속: ' + ([a.dept, a.title].filter(Boolean).join(' ') || '주소록에 없음') + (M ? '\n- 마지막으로 보낸 메일: ' + md(M.t) + ' ' + cut(M.n, 45) + ' (' + M.p + ')' : '\n- 간트에 들어온 메일 중 보낸 것이 없습니다') + (T.length ? '\n\n**최근 3주 출장·방문·휴가 이야기**\n' + T.slice(0, 6).map(function (x) { return '- ' + md(x.t) + ' **' + cut(x.n, 45) + '** — ' + x.p + '\n  - ' + cut(x.c, 150); }).join('\n') : '\n- 최근 3주 메일에 출장·방문·휴가 이야기가 없습니다') + '\n\n_(간트에 들어온 메일·주소록 — AI 호출 0회)_';
    };
    // 🗓 그 달에 일이 몰리는 사람 — 간트 일정(메일 업무 제외)이 그 기간에 걸친 수
    window._qaBusyWhen = async function (q) {
        var n0 = new Date(), m = /(\d{1,2})\s*월/.exec(q), y = n0.getFullYear(), mo = m ? +m[1] - 1 : /다음\s*달/.test(q) ? n0.getMonth() + 1 : n0.getMonth(); if (m && (/내년/.test(q) || mo < n0.getMonth())) y++; var a = +new Date(y, mo, 1), b = +new Date(y, mo + 1, 1) - 1, lab = new Date(a).getFullYear() + '년 ' + (new Date(a).getMonth() + 1) + '월', wk = /(이번|다음)\s*주/.test(q) ? week(q) : null; if (wk) { a = wk[0]; b = wk[1]; lab = wk[2] + '(' + md(a + 36e5) + '~' + md(b) + ')'; }
        var s = await scan('qa:busywhen:' + a + ':' + b, function (c) { var o = {}; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; if (String(r[c.ci.status] || '').trim() === '완료' || (window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci))) return; var st = r._calcStartTs || 0, e = r._calcPlanTs || st; if (!st || st > b || e < a) return; (rowWho(r, c.meta, c.members3) || String((c.meta || {}).프로젝트담당자 || '')).split(',').forEach(function (n) { n = n.trim(); if (n) o[n] = (o[n] || 0) + 1; }); }); return { project: bare(c.project), o: o }; });
        var W = {}; s.list.forEach(function (x) { Object.keys(x.o || {}).forEach(function (n) { var z = W[n] = W[n] || { n: 0, p: [] }; z.n += x.o[n]; z.p.push([x.o[n], x.project]); }); }); var K = Object.keys(W).sort(function (x, z) { return W[z].n - W[x].n; });
        return '🗓 **' + lab + '에 일정이 많은 사람** — 간트 일정이 그 ' + (wk ? '주' : '달') + '에 걸친 업무 수' + (K.length ? '\n\n| 순위 | 이름 | 업무 | 프로젝트 | 많은 곳 |\n|---|---|---|---|---|\n' + K.slice(0, 15).map(function (n, i) { var z = W[n]; z.p.sort(function (x, u) { return u[0] - x[0]; }); return '| ' + [i + 1, n, z.n, z.p.length, z.p.slice(0, 3).map(function (x) { return x[1] + ' ' + x[0]; }).join(', ')].map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n그 달에 걸친 일정이 없습니다.') + '\n\n간트의 표준 일정으로만 센 것입니다. 메일로 들어올 일은 알 수 없고, 담당 구분이 안 적힌 업무는 그 프로젝트 PM 에게 셌습니다(간트 단계 업무는 대부분 안 적혀 있어 PM 이 많게 나옵니다).\n\n_(진행 중 프로젝트 ' + s.list.length + '개 — AI 호출 0회)_';
    };
    // 💵 견적을 냈나 — 간트의 견적 단계와 견적 메일(사람이 완료로 안 바꾸면 '냈다' 고 말하지 않는다)
    window._qaQuoteState = async function (q) {
        var d = await views(); if (!d) return null; var ns = (await projNames(q, d.V)).slice(0, 3); if (!ns.length) return null; var s = await scan('qa:quote:' + ns.join('|'), function (c) { var G = [], M = []; if (ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r) return; var n = pName(r), ml = !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)), x = window._mailContentParse(r[c.ci.content]) || {}; if (!ml && /QUOT|견적/i.test(n)) G.push({ n: n, e: r._calcPlanTs || 0, s: String(r[c.ci.status] || '').trim() }); else if (ml && (/견적|quot/i.test(n) || /견적|quotation/i.test(x.core || ''))) M.push({ t: mailTs(r, c.ci), n: n, c: x.core || '', f: String((r._mailRaw || {}).sender || '').replace(/\s*<.*$/, '').replace(/"/g, ''), i: c.open ? i : -1 }); }); return { project: bare(c.project), G: G, M: M }; });
        return ns.map(function (n) { var x = s.list.filter(function (y) { return y.project === n; })[0] || {}, M = (x.M || []).sort(function (a, b) { return b.t - a.t; }), G = x.G || []; return '💵 **' + n + '** 견적\n\n**간트의 견적 단계**\n' + (G.length ? G.map(function (g) { return '- ' + cell(g.n) + ': 마감 ' + (g.e ? ymd(g.e + 36e5) : '-') + ' · ' + (g.s === '완료' ? '✅ 한 일로 표시됨' : '아직 완료 표시 없음' + (g.e && g.e < t00() ? ' (' + Math.round((t00() - g.e) / DAY) + '일 지남)' : '')); }).join('\n') : '- 없음') + '\n\n**견적 이야기가 있는 메일** ' + M.length + '건' + (M.length ? '\n' + M.slice(0, 6).map(function (m) { return '- ' + md(m.t) + ' ' + (m.i >= 0 ? '#G' + m.i + ' ' : '') + '**' + cut(m.n, 42) + '** (' + cut(m.f, 22) + ') — ' + cut(m.c, 130); }).join('\n') : ''); }).join('\n\n---\n\n') + '\n\n완료 표시가 없으면 실제로 냈는지는 메일로 확인해야 합니다.\n\n_(AI 호출 0회)_';
    };
    // 🔁 두 프로젝트에 같은 문제가 있나 — JIRA 제목의 같은 말 묶음 + 양쪽에 같이 들어온 메일
    window._qaCommonIssue = async function (q) {
        var d = await views(); if (!d) return null; var P2 = String(q).split(/(?:이랑|랑|하고|와|과|\bvs\.?)\s+/i).slice(0, 2).map(function (p) { var ts = (p.match(/[A-Za-z]+[0-9]*(?:\.[0-9])?|\d{2,3}/g) || []).filter(function (t) { return t.length >= 2 && !/^jira$/i.test(t); }), L = d.V; ts.forEach(function (t) { var u = L.filter(function (v) { return (' ' + v.name.replace(/[_\s]+/g, ' ').toUpperCase() + ' ').indexOf(' ' + t.toUpperCase()) >= 0; }); if (u.length) L = u; }); return ts.length && L.length === 1 ? L[0] : null; }); if (P2.length < 2 || !P2[0] || !P2[1] || P2[0] === P2[1]) { if (!projIn(q)) return null; var A2 = await projNames(q, d.V); return A2.length ? '🤝 어느 프로젝트끼리 견줄지 하나씩으로 좁히지 못했습니다. 이름을 더 적어 주세요.\n' + A2.slice(0, 10).map(function (n) { return '- ' + n; }).join('\n') + T0 : null; }
        var J = []; for (var i = 0; i < 2; i++) { var ks = (P2[i].keys || []).map(function (k) { return String(k).toUpperCase(); }), r = ks.length ? await jiraOpen('project in (' + ks.join(',') + ') ORDER BY created DESC', 300) : null; J.push({ k: ks, L: (r && r.issues) || [] }); }
        var SY = ((window.JIRA_SIMILAR_POLICY || {}).synonyms || []), C = SY.map(function (g) { var f = function (L) { return L.filter(function (x) { var s = String(x.summary || '').toLowerCase(); return g.some(function (w) { return s.indexOf(String(w).toLowerCase()) >= 0; }); }); }; return { w: g[0], a: f(J[0].L), b: f(J[1].L) }; }).filter(function (x) { return x.a.length && x.b.length; }).sort(function (x, y) { return (y.a.length + y.b.length) - (x.a.length + x.b.length); });
        var nm = [P2[0].name, P2[1].name], s = await scan('qa:common:' + nm.join('|'), function (c) { var o = []; if (nm.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r || !(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci))) return; var t = mailTs(r, c.ci); if (t < t00() - 90 * DAY) return; var x = window._mailContentParse(r[c.ci.content]) || {}; o.push({ t: t, n: pName(r), c: x.issue || x.core || '', p: !!x.issue }); }); return { project: bare(c.project), o: o }; }), g = function (n) { return ((s.list.filter(function (y) { return y.project === n; })[0] || {}).o) || []; }, B3 = {}; g(nm[1]).forEach(function (x) { B3[x.n + md(x.t)] = 1; }); var S3 = g(nm[0]).filter(function (x) { return B3[x.n + md(x.t)]; }).sort(function (a, b) { return (b.p ? 1 : 0) - (a.p ? 1 : 0) || b.t - a.t; });
        return '🔁 **' + nm[0] + '** 와 **' + nm[1] + '** 에 같이 나온 문제\n\n**JIRA** — ' + (J[0].k.length && J[1].k.length ? (C.length ? '\n\n| 종류 | ' + cell(nm[0]) + ' | ' + cell(nm[1]) + ' |\n|---|---|---|\n' + C.slice(0, 8).map(function (x) { var h = function (L) { return L.length + '건: ' + L.slice(0, 2).map(function (i) { return i.key + ' ' + cut(i.summary, 40); }).join(' / '); }; return '| ' + [x.w, h(x.a), h(x.b)].map(cell).join(' | ') + ' |'; }).join('\n') : '같은 종류의 말이 든 이슈가 없습니다 (' + J[0].L.length + '건 · ' + J[1].L.length + '건).') : '개요에 JIRA 코드가 안 적힌 프로젝트가 있어 견줄 수 없습니다: ' + nm.filter(function (n, i) { return !J[i].k.length; }).join(', ')) + '\n\n**양쪽에 같이 들어온 메일** (최근 90일) ' + S3.length + '건' + (S3.length ? '\n' + S3.slice(0, 8).map(function (x) { return '- ' + md(x.t) + ' **' + cut(x.n, 45) + '**' + (x.p ? ' ⚠️' : '') + ' — ' + cut(x.c, 120); }).join('\n') + (S3.length > 8 ? '\n- 외 ' + (S3.length - 8) + '건' : '') : '') + '\n\n제목의 말로 묶은 것이라 원인이 같다는 뜻은 아닙니다.\n\n_(AI 호출 0회)_';
    };
    // ❓ "IVIEW FA 샘플 준비됐어" — 그 프로젝트의 간트·메일에서 그 말이 든 줄을 최근 순으로. 됐는지 안 됐는지는 단정하지 않는다
    var ASK_STOP = /^(자세히|상세히|문제|이슈|준비|됐|되|했|하|나왔|끝났|왔|갔|도착|받았|정해|결정|완료|확인|지금|아직|벌써|이미|언제|얼마|어떻게|어디|무슨|어떤|프로젝트|관련|얘기|이야기|내용|상황|상태|진행|알려|보여|정리|있|없|뭐|최근|요즘|우리|고객|혹시|그거|이거|결과|소식|연락)/;
    function askWords(q) { return (String(q).match(/[가-힣]{2,}|[A-Za-z][A-Za-z0-9\-]*/g) || []).map(function (w) { return w.replace(/(.{2,})(됐|했|나왔|끝났|왔)(어|나|니|는지|어요|나요)?$/, '$1').replace(/(에서|으로|이랑|한테|까지|부터|은|는|이|가|을|를|의|도|랑)$/, ''); }).filter(function (w) { return w.length >= 2 && !ASK_STOP.test(w) && !projIn(w) && !/^lnw$/i.test(w); }); }
    window._qaProjAsk = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length || ns.length > 4) return null; var W = askWords(q).filter(function (w) { return !ns.some(function (n) { return n.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); }); if (!W.length) return null; var G = W.map(synOf), hit = function (t) { t = String(t || '').toLowerCase(); return G.filter(function (g) { return g.some(function (x) { return /^[a-z]{1,3}$/.test(x) ? new RegExp('(^|[^a-z])' + x + '([^a-z]|$)').test(t) : t.indexOf(x) >= 0; }); }).length; };
        var s = await scan('qa:ask:' + ns.join('|') + ':' + W.join(','), function (c) { var R = []; if (ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var n = pName(r), ml = !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)), x = ml ? (window._mailContentParse(r[c.ci.content]) || {}) : {}, a = hit(n), b = hit(n + ' ' + (x.core || '') + ' ' + (x.todo || '')); if (b < Math.ceil(G.length / 2)) return; R.push({ ml: ml, n: n, a: a, b: b, t: ml ? mailTs(r, c.ci) : (r._calcStartTs || 0), e: r._calcPlanTs || 0, c: x.core || '', d: x.todo || '', s: String(r[c.ci.status] || '').trim(), i: c.open ? i : -1 }); }); return { project: bare(c.project), R: R }; });
        var out = ns.map(function (n) { var R = ((s.list.filter(function (y) { return y.project === n; })[0] || {}).R || []), M = R.filter(function (x) { return x.ml; }).sort(function (a, b) { return b.b - a.b || (b.a ? 1 : 0) - (a.a ? 1 : 0) || b.t - a.t; }), T = R.filter(function (x) { return !x.ml; }); if (!R.length) return ''; return '🔎 **' + n + '** — "' + W.join(' ') + '"' + (M.length ? '\n\n**메일** ' + M.length + '건\n' + M.slice(0, 8).map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + '**' + cut(x.n, 45) + '** — ' + cut(x.c, 140) + (x.d ? '\n  - 할 일: ' + cut(x.d, 110) : ''); }).join('\n') + (M.length > 8 ? '\n- 외 ' + (M.length - 8) + '건' : '') : '') + (T.length ? '\n\n**간트 일정**\n' + T.slice(0, 5).map(function (x) { return '- ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + cell(x.n) + ': ' + ymd(x.t + 36e5) + ' ~ ' + ymd((x.e || x.t) + 36e5) + (x.s === '완료' ? ' · ✅ 완료 표시됨' : ' · 완료 표시 없음'); }).join('\n') : ''); }).filter(Boolean); if (!out.length) return null;
        return out.join('\n\n---\n\n') + '\n\n그 말이 든 줄을 찾은 것이고, 실제로 끝났는지는 가장 최근 메일로 판단해 주세요.\n\n_(AI 호출 0회)_';
    };
    // 🪪 "NARROW C 는 어떤 프로젝트야" — 개요에 적힌 것 그대로
    window._qaProjIntro = async function (q) {
        var d = await views(), g = await window._qaSourcesFor(q), S1 = (g && g.srcs || []).slice(0, 3); if (!d || !S1.length) return null; var ns = await projNames(q, d.V); if (!ns.length) return null; S1 = S1.filter(function (s) { return ns.indexOf(bare(s.file)) >= 0; }); if (!S1.length) return null; var pt = function (h) { return String(h || '').replace(/<br\s*\/?>(?=.)/gi, ' / ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); };
        return S1.map(function (s) { var v = d.V.filter(function (x) { return x.name === bare(s.file); })[0] || {}, m = v.meta || {}, td = (s.open ? window.tabData : s.td) || {}, u = td.summary || {}, L = [], add = function (k, x) { x = pt(x); if (x && !/^[-\s]*$/.test(x)) L.push('- ' + k + ': ' + cut(x, 260)); }; add('고객사', m.고객사); add('프로젝트 코드', m.프로젝트코드); add('PM', v.pm); (td.projectModels || []).slice(0, 6).forEach(function (o) { add('모델' + (o.unitId ? ' ' + o.unitId : ''), [o.KTKPN || o.ktkPn, o.KTK모델명 || o.ktkModel, o.고객모델명 || o.customerModel].filter(Boolean).join(' · ')); }); add('개발 목적', u.purpose); add('개발 배경', u.background); add('연간 수량', u.volume); add('목표 양산', u.mpDate); if (v.name) { add('지금 단계', nextTx(v)); add('간트 일정', v.pg ? ymd(v.pg.first + 36e5) + ' ~ ' + ymd(v.pg.last + 36e5) : ''); add('지금 상황', '막힌 일 ' + v.blocked.length + ' · 결정할 것 ' + v.decide.length + ' · 최근 메일 업무 ' + (v.mail || []).length); } return '🪪 **' + bare(s.file) + '**\n\n' + (L.join('\n') || '개요가 비어 있습니다.'); }).join('\n\n---\n\n') + '\n\n_(프로젝트 개요에 적힌 그대로 — AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + bare(S1[0].file) + ' 프로젝트 현황';
    };
    // ⚖️ 한 프로젝트 안 모델끼리 무엇이 다른가 — 고객 사양 + 주요자재, 값이 없으면 없다고
    window._qaUnitDiff = async function (q) {
        var d = await views(), g = await window._qaSourcesFor(q); if (!d || !g) return null; var ns = await projNames(q, d.V), S1 = (g.srcs || []).filter(function (s) { return ns.indexOf(bare(s.file)) >= 0; }); if (S1.length !== 1) return null;
        var s = S1[0], td = (s.open ? window.tabData : s.td) || {}, M = (td.projectModels || []).filter(function (m) { return m && m.unitId; }).slice(0, 5); if (M.length < 2) return '⚖️ **' + bare(s.file) + '** 에는 모델이 ' + (M.length ? '하나(' + M[0].unitId + ')뿐이라' : '등록돼 있지 않아') + ' 서로 비교할 것이 없습니다. 프로젝트 개요의 모델 카드에서 모델을 더하면 비교됩니다.';
        var bl = function (x) { x = cut(x, 60); return /^[-–\s]*$|^X{3,}$/i.test(x) ? '' : x; }, rows = [], R = {}, filled = M.map(function () { return 0; }), add = function (k, i, v) { v = bl(v); if (!v) return; if (!R[k]) { R[k] = M.map(function () { return ''; }); rows.push(k); } if (!R[k][i]) { R[k][i] = v; filled[i]++; } };
        M.forEach(function (m, i) { add('KTK PN', i, m.KTKPN); add('KTK 모델명', i, m['KTK모델명']); add('고객 모델명', i, m['고객모델명']); });
        M.forEach(function (m, i) { var lt = ''; ((td.briefSpecByUnit || {})[m.unitId] || []).forEach(function (r) { if (!r) return; var ty = String(r.type || '').trim(), sb = String(r.sub || '').trim(); if (ty) lt = ty; add(sb && sb !== lt ? lt + ' ▸ ' + sb : lt, i, r.modelA); }); });
        M.forEach(function (m, i) { (m.materials || []).forEach(function (x) { add('[부품] ' + x.category, i, [bl(x.ktkPn), bl(x.description)].filter(Boolean).join(' ')); }); });
        var D = rows.filter(function (k) { return R[k].some(function (v) { return v !== R[k][0]; }); }), both = D.filter(function (k) { return R[k].filter(Boolean).length > 1; }), one = D.length - both.length, same = rows.length - D.length;
        var poor = filled.filter(function (n) { return n < 6; }).length;
        return '⚖️ **' + bare(s.file) + '** — 모델 ' + M.length + '개 비교 (' + M.map(function (m) { return m.unitId; }).join(' · ') + ')' + (both.length ? '\n\n| 항목 | ' + M.map(function (m) { return m.unitId; }).join(' | ') + ' |\n|---|' + M.map(function () { return '---|'; }).join('') + '\n' + both.slice(0, 40).map(function (k) { return '| ' + cut(k, 40) + ' | ' + R[k].map(function (v) { return v || '-'; }).join(' | ') + ' |'; }).join('\n') + (both.length > 40 ? '\n\n외 ' + (both.length - 40) + '줄' : '') : '\n\n서로 견줄 수 있는 다른 값이 없습니다.') + '\n\n- 값이 같은 항목 ' + same + '개, 한 모델에만 적혀 있어 견주지 못한 항목 ' + one + '개' + (poor ? '\n- ⚠️ 적힌 값이 거의 없는 모델이 있습니다: ' + M.map(function (m, i) { return m.unitId + ' ' + filled[i] + '칸'; }).join(' · ') + '. 고객 사양과 주요자재를 채우면 비교됩니다.' : '') + '\n\n_(고객 사양 · 주요자재 — AI 호출 0회)_';
    };
    // 📦 그 기간에 들어온(입고·도착) 것 — 모든 진행 중 프로젝트 메일에서, 낱말이 있으면 그 낱말이 든 것만
    var ARRIVE = { hit: /입고|도착|수령|수취|들어왔|받았|delivered|arriv/i, not: /예정|요청|지연|안\s*(됨|왔)|미입고|불가|일정/, skip: /^(이번|지난|다음|오늘|어제|들어|입고|도착|있어|있나|있었|우리|프로젝트|전체|모든|뭐가|뭐야|알려|정리|최근|요즘|이달|이번달|이번주|지난주|것들|자재|중에|새로|온거|주에|달에)/ };
    window._qaArrived = async function (q) {
        var n0 = new Date(), t0 = t00(), w = /오늘/.test(q) ? [t0, t0 + DAY - 1, '오늘'] : /어제/.test(q) ? [t0 - DAY, t0 - 1, '어제'] : /이번\s*달|이달/.test(q) ? [+new Date(n0.getFullYear(), n0.getMonth(), 1), t0 + DAY - 1, '이번 달'] : /지난\s*달/.test(q) ? [+new Date(n0.getFullYear(), n0.getMonth() - 1, 1), +new Date(n0.getFullYear(), n0.getMonth(), 1) - 1, '지난달'] : /주/.test(q) ? week(q) : [t0 - 13 * DAY, t0 + DAY - 1, '최근 2주'];
        var W = (String(q).match(/[가-힣]{2,}|[A-Za-z][A-Za-z0-9\-]+/g) || []).map(function (x) { return x.replace(/(.{2,}?)(은|는|이|가|을|를|의|에|도|들)$/, '$1'); }).filter(function (x) { return !ARRIVE.skip.test(x); });
        var s = await scan('qa:arrive', function (c) { var R = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw) return; var t = mailTs(r, c.ci); if (!t || t < t00() - 62 * DAY) return; var n = pName(r), x = window._mailContentParse(r[c.ci.content]) || {}, a = n + ' ' + (x.core || ''); if (!ARRIVE.hit.test(a)) return; R.push({ t: t, n: n, c: x.core || '', d: x.todo || '', y: !ARRIVE.not.test(a), i: c.open ? i : -1 }); }); return { project: bare(c.project), R: R }; });
        var U = {}, L = []; s.list.forEach(function (p) { (p.R || []).forEach(function (r) { if (r.t < w[0] || r.t > w[1]) return; var h = (r.n + ' ' + r.c + ' ' + r.d + ' ' + p.project).toLowerCase(); if (!W.every(function (x) { return h.indexOf(x.toLowerCase()) >= 0; })) return; var k = r.n + md(r.t); if (U[k]) { U[k].ps.push(p.project); return; } L.push(U[k] = Object.assign({}, r, { ps: [p.project] })); }); });
        L.sort(function (a, b) { return b.t - a.t; }); var Y = L.filter(function (r) { return r.y; }), N = L.filter(function (r) { return !r.y; }), ln = function (r) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 50) + '** — ' + r.ps[0] + (r.ps.length > 1 ? ' 외 ' + (r.ps.length - 1) : '') + (r.c ? '\n  - ' + cut(r.c, 150) : ''); };
        return '📦 **' + w[2] + '(' + md(w[0]) + '~' + md(w[1]) + ') ' + (W.length ? '"' + W.join(' ') + '" ' : '') + '들어온 것**\n\n' + (Y.length ? '**들어왔다고 적힌 메일 ' + Y.length + '건**\n' + Y.slice(0, 12).map(ln).join('\n') + (Y.length > 12 ? '\n- 외 ' + (Y.length - 12) + '건' : '') : '들어왔다고 적힌 메일은 찾지 못했습니다.') + (N.length ? '\n\n**입고 이야기는 있지만 예정·요청·지연인 것 ' + N.length + '건**\n' + N.slice(0, 8).map(ln).join('\n') + (N.length > 8 ? '\n- 외 ' + (N.length - 8) + '건' : '') : '') + '\n\n메일에 적힌 것만 봅니다. 메일 없이 들어온 것은 여기에 안 나옵니다.\n\n_(간트에 들어온 메일 — AI 호출 0회)_';
    };
    /** 이름으로 고른 프로젝트들의 최근 메일 업무(중복 제목 하나로) */
    async function mailsOf(tag, ns, days, pickFn) {
        var s = await scan('qa:mo:' + tag + ':' + (ns || []).join('|'), function (c) { var R = []; if (!ns || ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw) return; var t = mailTs(r, c.ci); if (!t || t < t00() - days * DAY) return; var x = window._mailContentParse(r[c.ci.content]) || {}, o = { t: t, n: pName(r), c: x.core || '', d: x.todo || '', b: x.issue || '', st: String(r[c.ci.status] || '').trim(), se: String(r._mailRaw.sender || ''), sj: String(r._mailRaw.subject || ''), w: rowWho(r, c.meta, c.members3), raw: r[c.ci.content] || '', body: r._mailRaw.body2000 || '', i: c.open ? i : -1 }; var k = pickFn(o); if (k) { delete o.raw; delete o.body; o.k = k === true ? '' : k; R.push(o); } }); return { project: bare(c.project), R: R }; });
        var U = {}, L = []; s.list.forEach(function (p) { (p.R || []).forEach(function (r) { var k = r.n + md(r.t); if (U[k]) { if (U[k].ps.indexOf(p.project) < 0) U[k].ps.push(p.project); return; } L.push(U[k] = Object.assign({}, r, { ps: [p.project] })); }); }); return L.sort(function (a, b) { return b.t - a.t; });
    }
    function mline(r, sub) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 48) + '** — ' + r.ps[0] + (r.ps.length > 1 ? ' 외 ' + (r.ps.length - 1) : '') + (sub ? '\n  - ' + cut(sub, 160) : ''); }
    var T0 = '\n\n_(앱에 적힌 것 그대로 — AI 호출 0회)_';
    // 📖 약자 풀이 — 확실한 업계 말은 바로, 사내에서 쓰는 말은 그렇게 적는다
    window.QA_TERMS = window.QA_TERMS || { BOM: 'Bill of Materials — 자재 명세서', ECO: 'Engineering Change Order — 설계 변경 지시', ECR: 'Engineering Change Request — 설계 변경 요청', ECN: 'Engineering Change Notice — 설계 변경 통보', NRE: 'Non-Recurring Engineering — 한 번만 드는 개발·금형 비용', MOQ: 'Minimum Order Quantity — 최소 주문 수량', EOL: 'End of Life — 단종', LTB: 'Last Time Buy — 단종 전 마지막 구매', RFQ: 'Request for Quotation — 견적 요청', FAI: 'First Article Inspection — 초도품 검사', COC: 'Certificate of Conformance — 적합성 보증서', COO: 'Certificate of Origin — 원산지 증명서', TSP: 'Touch Screen Panel — 터치 패널', PCBA: 'Printed Circuit Board Assembly — 부품이 실장된 회로 기판', BLU: 'Backlight Unit — 백라이트', LCM: 'Liquid Crystal Module — 액정 모듈', OC: 'Open Cell — 백라이트 없는 패널', FOG: 'Film on Glass — 유리에 필름 회로를 붙인 상태', OCA: 'Optically Clear Adhesive — 투명 접착 필름', OCR: 'Optically Clear Resin — 투명 접착 레진', EDID: 'Extended Display Identification Data — 모니터가 PC 에 알려 주는 해상도 정보', OSD: 'On-Screen Display — 화면 조정 메뉴', EMI: 'Electromagnetic Interference — 전자파 간섭', EMC: 'Electromagnetic Compatibility — 전자파 적합성', ESD: 'Electrostatic Discharge — 정전기 방전', DVT: 'Design Verification Test — 설계 검증 시험', EVT: 'Engineering Verification Test — 초기 기술 검증', PVT: 'Production Verification Test — 양산 검증', SOP: 'Standard Operating Procedure — 표준 작업 절차', SKD: 'Semi Knock Down — 반조립 상태로 보내는 방식', CKD: 'Complete Knock Down — 부품 상태로 보내는 방식', NDA: 'Non-Disclosure Agreement — 비밀 유지 계약', ETD: 'Estimated Time of Departure — 출발 예정일', ETA: 'Estimated Time of Arrival — 도착 예정일', CIF: 'Cost, Insurance and Freight — 운임·보험료 포함 조건', FOB: 'Free on Board — 본선 인도 조건', DAP: 'Delivered at Place — 지정 장소 인도 조건', EXW: 'Ex Works — 공장 인도 조건', DFMA: 'Design for Manufacturing and Assembly — 만들고 조립하기 쉽게 하는 설계', VE: 'Value Engineering — 기능을 지키며 원가를 낮추는 활동', NPI: 'New Product Introduction — 신제품 도입', PO: 'Purchase Order — 발주서', MC: 'Material Cost — 재료비', JIG: '부품을 잡아 주는 치구(약자는 아닙니다)',
        MVD: '*아래쪽 주 화면(LWR). 개발 의뢰서에 LWR(=MVD) 로 적혀 있습니다', LWR: '*Lower, 아래쪽 화면 — 개발 의뢰서에 LWR(=MVD)', TVD: '*위쪽 화면(UPR). 개발 의뢰서에 UPR(=TVD) 로 적혀 있습니다', UPR: '*Upper, 위쪽 화면 — 개발 의뢰서에 UPR(=TVD)', TPR: '*Topper, 장비 맨 위에 얹는 화면', BTN: '*Button, 버튼 쪽 화면' };
    function termIn(q) { return (String(q).toUpperCase().match(/[A-Z]{2,5}/g) || []).filter(function (t) { return (window.QA_TERMS || {})[t]; })[0]; }
    window._qaTerm = async function (q) { var t = termIn(q), v = t && window.QA_TERMS[t]; if (!v) return null; return '📖 **' + t + '** — ' + v.replace(/^\*/, '') + (v.charAt(0) === '*' ? '\n\n우리 프로젝트에서 쓰는 제품 구분 이름입니다.' : ''); };
    // 🪐 우리 팀 JIRA 전체에서 낱말로 — 많은지(달마다 몇 건)도 같이. '포장' 이 '비포장 진동' 에 걸리지 않게
    async function teamJira(jqlTail, n) { var d = await views(), own = {}; ((d && d.V) || []).forEach(function (v) { (v.keys || []).forEach(function (k) { own[String(k).toUpperCase()] = v.name; }); }); var ks = Object.keys(own); if (!ks.length) return null; var J = await jiraOpen('project in (' + ks.join(',') + ') ' + jqlTail, n || 400); return J ? { I: J.issues, own: function (i) { return own[String(i.key).split('-')[0]] || ''; } } : null; }
    window._qaJiraTopic = async function (q) {
        var W = askWords(q).filter(function (w) { return !ANY_SKIP.test(w) && !/^(jira|지라|많|요즘|최근|관련|이슈)/i.test(w); }).slice(0, 3); if (!W.length) return null; var J = await teamJira('ORDER BY created DESC', 400); if (!J) return null; var G = W.map(synOf), has = function (s) { s = String(s || '').toLowerCase().replace(/비포장/g, ''); return G.every(function (g) { return g.some(function (x) { return s.indexOf(x) >= 0; }); }); }, L = J.I.filter(function (i) { return has(i.summary); }), M = {}, op = L.filter(function (i) { return !i.resolution; }); L.forEach(function (i) { var k = String(i.created || '').slice(0, 7); M[k] = (M[k] || 0) + 1; });
        return '🪐 **우리 팀 JIRA 에서 "' + W.join(' ') + '"** — ' + L.length + '건 (열린 것 ' + op.length + ')' + (L.length ? '\n- 달마다: ' + Object.keys(M).sort().slice(-6).map(function (k) { return "'" + k.slice(2, 4) + '.' + (+k.slice(5)) + '월 ' + M[k]; }).join(' · ') + ' (이슈 ' + J.I.length + '건 중)\n\n| 만든 날 | 이슈 | 제목 | 상태 | 담당 | 프로젝트 |\n|---|---|---|---|---|---|\n' + L.slice(0, 15).map(function (i) { return '| ' + [String(i.created).slice(0, 10), i.key, cut(i.summary, 55), i.status || '-', i.assignee || '-', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 15 ? '\n\n외 ' + (L.length - 15) + '건' : '') : '') + '\n\n제목에 그 말이 든 것만 셌습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🏢 그룹웨어 조회를 AI 없이 바로 — 질문 모양(데이터) → 읽기 도구 → 글. 로그인 못 하면 도구가 이유를 말한다
    function toolErr(r) { return '🏢 확인하지 못했습니다 — ' + cut((r && (r.message || r.error)) || '응답이 없습니다', 160); }
    window._qaGwBoard = async function (q) {
        var w = /주|달|오늘|어제/.test(q) ? (/어제/.test(q) ? [t00() - DAY, t00() - 1, '어제'] : week(q)) : [t00() - 13 * DAY, t00() + DAY - 1, '최근 2주'], r = await window._qaRunTool('gw_board', { from: ymd(w[0]), to: ymd(Math.min(w[1], t00())), limit: 60 }); if (!r || !r.ok) return toolErr(r); var A = (r.data && r.data.posts) || [], only = /공지/.test(q), L = only ? A.filter(function (p) { return /공지/.test(p.boardName || '') || /공지|안내/.test(p.title || ''); }) : A;
        return '📢 **그룹웨어 ' + (only ? '공지' : '게시판') + ' — ' + w[2] + '** ' + L.length + '건' + (L.length ? '\n\n| 날짜 | 게시판 | 제목 | 올린 사람 |\n|---|---|---|---|\n' + L.slice(0, 20).map(function (p) { return '| ' + [String(p.createdAt || '').slice(5, 10), p.boardName || '', cut(p.title, 60), p.writer || ''].map(cell).join(' | ') + ' |'; }).join('\n') + (L[0].url ? '\n\n가장 최근 글: 🔗 ' + L[0].url : '') : '') + '\n\n_(그룹웨어에서 지금 읽음 — AI 호출 0회)_';
    };
    window._qaGwNoti = async function (q) {
        var r = await window._qaRunTool('gw_notifications', { limit: 15 }); if (!r || !r.ok) return toolErr(r); var L = (r.data && r.data.notifications) || []; return '🔔 **그룹웨어 알림** 최근 ' + L.length + '건' + (L.length ? '\n\n' + L.map(function (n) { return '- ' + String(n.at || '').slice(5, 16).replace('T', ' ') + ' ' + cut(n.message, 150); }).join('\n') : '') + '\n\n_(그룹웨어에서 지금 읽음 — AI 호출 0회)_';
    };
    window._qaRoomsNow = async function (q) { var r = await window._qaRunTool('gw_free_rooms', { q: q }); return r && r.ok && r.data && r.data.summary ? r.data.summary : toolErr(r); };
    // 📔 한 사람의 가장 최근 일일 노트
    window._qaPersonNote = async function (q) {
        var n = namesIn(q)[0]; if (!n || !window.dailyLoad) return null; try { if (window.dailyLoadRoster) await window.dailyLoadRoster(); } catch (e) { /* 명단 없이 */ } var p = roster().filter(function (r) { return r && r.name === n && r.key; })[0], ad = ((window.tabData || {}).addressBook || []).filter(function (a) { return a.name === n && /kortek/.test(a.email || ''); })[0], key = p ? p.key : ad ? String(ad.email).split('@')[0].toLowerCase() : ''; if (!key) return null; var got = null, dt = '';
        for (var i = 0; i < 30 && !got; i++) { dt = ymd(t00() - i * DAY + 36e5); var wd = new Date(t00() - i * DAY).getDay(); if (wd === 0 || wd === 6) continue; try { var d = await window.dailyLoad(dt, key); if (d && ((d.items || []).length || d.dayType && d.dayType !== 'work')) got = d; } catch (e2) { /* 그 날은 건너뜀 */ } }
        if (!got) return '📔 **' + n + '** 님이 최근 30일에 쓴 일일 노트가 없습니다.' + T0;
        return '📔 **' + n + ' 님의 가장 최근 일일 노트** — ' + dt + (i > 1 ? ' (오늘 것은 아직 없습니다)' : '') + '\n\n' + ((got.items || []).map(function (x) { return '- **' + cut(x.name || '(제목 없음)', 60) + '**' + (x.project ? ' — ' + cut(x.project, 40) : '') + (x.note ? '\n  - 한 일: ' + cut(x.note, 180) : '') + (x.next ? '\n  - 할 일: ' + cut(x.next, 150) : '') + (x.issue ? '\n  - 막힌 일: ' + cut(x.issue, 150) : ''); }).join('\n') || '업무 없이 종류만 적었습니다.') + T0;
    };
    // 🎯 오늘 먼저 할 것 몇 가지 — 고르는 기준을 밝힌다
    window._qaPickToday = async function (q) {
        var want = { '한': 1, '두': 2, '세': 3, '네': 4, '다섯': 5 }[(/(한|두|세|네|다섯)\s*(가지|개)/.exec(q) || [])[1]] || +(/(\d)\s*(가지|개)/.exec(q) || [])[1] || 3, me = nameSet(person('내')), O = [], id = (window._dailyMyKey && window._dailyMyKey()) || '';
        var s = await scan('qa:pick', function (c) { var R = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined || r._mailRaw || String(r[c.ci.status] || '').trim() === '완료') return; var nx = (c.rows || [])[i + 1]; if (nx && +nx._level > +r._level) return; var e = r._calcPlanTs || 0; if (!e || e > t00() + 2 * DAY || e < t00() - 30 * DAY) return; R.push({ n: pName(r), e: e, w: rowWho(r, c.meta, c.members3), i: c.open ? i : -1 }); }); return { project: bare(c.project), R: R }; });
        s.list.forEach(function (p) { (p.R || []).forEach(function (r) { if (!String(r.w || '').split(/[,.\/\s]+/).some(function (n) { return me[n]; })) return; var d = Math.round((t00() - r.e) / DAY); O.push([60 + Math.min(d, 10) * 2, (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 50) + '** — ' + p.project, d > 0 ? '마감이 ' + d + '일 지났습니다' : d === 0 ? '오늘이 마감입니다' : '내일모레까지입니다']); }); });
        try { var C = window._workReqCollect ? await window._workReqCollect('mine') : null; if (C) ['cust', 'sup', 'dept'].forEach(function (k) { C[k].in.forEach(function (x) { if (x.done || x.t < t00() - 10 * DAY) return; var d = Math.round((t00() - x.t) / DAY), urg = /금일|오늘|긴급|조속|asap|urgent|까지/i.test(x.ask || ''); O.push([(k === 'cust' ? 70 : k === 'sup' ? 50 : 45) + (urg ? 20 : 0) + Math.min(Math.max(d, 0), 6) * 2, (x.idx >= 0 ? '#G' + x.idx + ' ' : '') + '**' + cut(x.name, 50) + '** — ' + cut(x.who, 35) + ' · ' + cut(x.project, 35), (d > 0 ? d + '일째 답을 기다립니다' : '오늘 온 요청입니다') + (x.ask ? ': ' + cut(x.ask, 90) : '')]); }); }); } catch (e) { /* 요청 없이 */ }
        var J = id ? await jiraOpen('assignee = "' + id.replace(/"/g, '') + '" AND resolution = Unresolved ORDER BY created ASC', 20) : null; ((J && J.issues) || []).forEach(function (i) { var w = window._jiraWaitDays ? window._jiraWaitDays(i) : -1; if (w > 2) O.push([40 + Math.min(w, 20), '**' + i.key + ' ' + cut(i.summary, 50) + '**', 'JIRA 이슈에 ' + w + '일째 답을 안 했습니다']); });
        O.sort(function (a, b) { return b[0] - a[0]; }); var sn = {}; O = O.filter(function (x) { if (sn[x[1]]) return false; sn[x[1]] = 1; return true; });
        return '🎯 **오늘 먼저 볼 것 ' + Math.min(want, O.length) + '가지**' + (O.length ? '\n\n' + O.slice(0, want).map(function (x, i) { return (i + 1) + '. ' + x[1] + '\n   - ' + x[2]; }).join('\n') + (O.length > want ? '\n\n그 밖에 후보 ' + (O.length - want) + '개가 더 있습니다.' : '') : '\n\n마감이 닿은 업무, 답을 기다리는 요청, 답하지 않은 JIRA 이슈가 없습니다.') + '\n\n고른 기준: 고객 요청과 급하다는 말이 있는 것, 마감이 지난 것, 오래 기다린 것 순서입니다.' + T0;
    };
    // 🧱 저장된 BOM 의 부품 수
    window._qaBomCount = async function (q) {
        var c = (/\d{6}/.exec(q) || [])[0]; if (!c) return null; var g = await window._qaSourcesFor('모든 프로젝트 업무'), H = null; (g && g.srcs || []).forEach(function (s) { var B3 = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}; Object.keys(B3).forEach(function (u) { var b = B3[u]; if (b && String(b.material || '').indexOf(c) >= 0 && (b.rows || []).length && !H) H = { s: s, u: u, b: b }; }); }); if (!H) return '🧱 **' + c + '** 의 BOM 이 앱에 저장돼 있지 않아 부품 수를 셀 수 없습니다. "' + c + ' BOM 조회" 로 SAP 에서 받을 수 있습니다.';
        var R = H.b.rows.filter(function (r) { return r && r.IDNRK; }), U = {}, G2 = {}; R.forEach(function (r) { U[r.IDNRK] = 1; var k = String(r.WGBEZ60 || '(그룹 없음)').split('/')[0]; G2[k] = (G2[k] || 0) + 1; });
        return '🧱 **' + c + ' 부품 수** — 서로 다른 부품 **' + Object.keys(U).length + '종** (BOM 줄 ' + R.length + '줄, 1단계 부품 ' + R.filter(function (r) { return r._level === 1; }).length + '줄)\n- 자재그룹별 줄 수: ' + Object.keys(G2).sort(function (a, b) { return G2[b] - G2[a]; }).slice(0, 8).map(function (k) { return k + ' ' + G2[k]; }).join(' · ') + '\n\n' + bare(H.s.file) + ' ' + H.u + ' 에 저장된 BOM 기준이고, SAP 에서 다시 받은 것은 아닙니다.' + T0;
    };
    // 📋 우리 팀이 올린 결재 — 기안함·참조함·결재함에서 기안 부서로 고른다
    window._qaTeamApproval = async function (q) {
        var me = (window._dailyMyKey && window._dailyMyKey()) || '', ad = ((window.tabData || {}).addressBook || []).filter(function (a) { return String(a.email || '').split('@')[0].toLowerCase() === String(me).toLowerCase(); })[0], team = (/개발\s*\d\s*팀/.exec(q) || [''])[0].replace(/\s/g, '') || (ad && ad.dept) || ((roster().filter(function (r) { return r && r.key === me; })[0] || {}).team) || ''; if (!team) return null; team = String(team).replace(/\s/g, '');
        var w = /주|달|오늘|어제/.test(q) ? (/어제/.test(q) ? [t00() - DAY, t00() - 1, '어제'] : week(q)) : [t00() - 6 * DAY, t00() + DAY - 1, '최근 7일'], U = {}, full = [], bad = null, bx = ['draft', 'viewer', 'approve'];
        for (var i = 0; i < bx.length; i++) { var r = await window._qaRunTool('gw_approval_box', { box: bx[i], limit: 100 }); if (!r || !r.ok) { bad = r; continue; } var D = (r.data && r.data.docs) || []; D.forEach(function (d) { U[d.id] = d; }); if (D.length && D.length < (r.data.total || 0) && +new Date(D[D.length - 1].draftedAt) > w[0]) full.push(r.data.boxName); }
        var A = Object.keys(U).map(function (k) { return U[k]; }); if (!A.length) return toolErr(bad); var L = A.filter(function (d) { var t = +new Date(d.draftedAt); return t >= w[0] && t <= w[1] && String(d.drafterDept || '').replace(/\s/g, '').indexOf(team) >= 0; }).sort(function (a, b) { return a.draftedAt < b.draftedAt ? 1 : -1; });
        return '📋 **' + team + ' 이 올린 결재 — ' + w[2] + '** ' + L.length + '건' + (L.length ? '\n\n| 날짜 | 제목 | 양식 | 기안 | 상태 | 지금 볼 사람 |\n|---|---|---|---|---|---|\n' + L.slice(0, 25).map(function (d) { return '| ' + [String(d.draftedAt).slice(5, 10), cut(d.title, 55), cut(d.formName, 20), d.drafterName, d.status || d.apprStatus, cut(String(d.currentUsers || '-').trim() || '-', 24)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n내 기안함·참조함·결재함에 들어온 문서만 보입니다' + (full.length ? ' (' + full.join(', ') + ' 은 최근 100건까지만 봤습니다)' : '') + '.\n\n_(그룹웨어에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📅 프로젝트의 다음 회의 — 그룹웨어 일정 + 회의를 잡자는 메일
    window._qaNextMeet = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var r = await window._qaRunTool('gw_calendar', { from: ymd(t00()), to: ymd(t00() + 30 * DAY) }), T = (String(q).match(/[A-Za-z][A-Za-z0-9]{2,}/g) || []).map(function (x) { return x.toLowerCase(); }), E = ((r && r.ok && r.data && r.data.events) || []).filter(function (e) { var h = String(e.title + ' ' + (e.description || '')).toLowerCase(); return T.some(function (t) { return h.indexOf(t) >= 0; }); });
        var L = await mailsOf('meet', ns, 21, function (o) { return /회의|미팅|화상|teams|(^|\\s)(meeting|call)(\\s|$)/i.test(o.n + ' ' + o.c + ' ' + o.d); });
        return '📅 **' + ns.join(' · ') + ' 다음 회의**\n\n' + (E.length ? '**그룹웨어 일정**\n' + E.map(function (e) { return '- ' + String(e.start).slice(5, 16).replace('T', ' ') + ' **' + cut(e.title, 60) + '**' + (e.location ? ' · ' + e.location : ''); }).join('\n') : (r && r.ok ? '앞으로 30일 그룹웨어 일정에 이 프로젝트 이름이 든 회의는 없습니다.' : '그룹웨어 일정은 확인하지 못했습니다.')) + '\n\n**최근 3주 회의 메일** ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 6).map(function (x) { return mline(x, x.c); }).join('\n') : '') + T0;
    };
    // 🏁 양산이 가장 가까운 프로젝트
    window._qaMpFirst = async function (q) {
        var d = await views(); if (!d) return null; var O = [], only = /^\s*(그|이|위)\s*(중|가운데)/.test(String(q || '')) ? prevProjs(d.V) : projIn(String(q || '')) ? await projNames(q, d.V) : []; d.V.forEach(function (v) { if (only.length && only.indexOf(v.name) < 0) return; var m = (v.ms || []).filter(function (x) { return /(^|[^A-Z])(MP|양산|MASS)([^A-Z]|$)/i.test(x.name) && (x.at || x.end) >= t00(); }).sort(function (a, b) { return (a.at || a.end) - (b.at || b.end); })[0]; if (m) O.push([m.at || m.end, v, m]); }); O.sort(function (a, b) { return a[0] - b[0]; }); if (!O.length) return '🏁 앞으로 잡힌 양산 단계 날짜가 있는 진행 중 프로젝트가 없습니다.' + T0;
        return '🏁 **가장 먼저 양산에 들어가는 프로젝트는 ' + O[0][1].name + ' 입니다** — ' + ymd(O[0][0]) + ' (D-' + Math.round((O[0][0] - t00()) / DAY) + ')\n\n| 양산 | 프로젝트 | 단계 이름 | 막힘 | PM |\n|---|---|---|---|---|\n' + O.slice(0, 10).map(function (x) { return '| ' + [ymd(x[0]), x[1].name, x[2].name, (x[1].blocked || []).length, x[1].pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n간트의 양산 단계 계획 날짜 기준이고, 날짜가 없는 프로젝트 ' + ((only.length || d.V.length) - O.length) + '개는 뺐습니다.' + T0;
    };
    // 🧾 한 사람이 처리해야 할 열린 이슈
    window._qaPersonIssues = async function (q) {
        var n = namesIn(q)[0], J = n ? await teamJira('AND resolution = Unresolved ORDER BY created ASC', 500) : null; if (!J) return null; var dP = projIn(q) ? await views() : null, nP = dP ? await projNames(q, dP.V) : []; if (nP.length) J.I = J.I.filter(function (i) { return nP.indexOf(J.own(i)) >= 0; }); var wd = function (i) { return window._jiraWaitDays ? window._jiraWaitDays(i) : -1; }, L = J.I.filter(function (i) { return String(i.assignee || '').indexOf(n) >= 0; }).sort(function (a, b) { return wd(b) - wd(a) || (a.created < b.created ? -1 : 1); }), no = L.filter(function (i) { return wd(i) > 0; }).length;
        return '🧾 **' + (nP.length ? nP.slice(0, 3).join(', ') + ' — ' : '') + n + ' 님이 처리해야 할 열린 이슈** ' + L.length + '건' + (no ? ' — 아직 답을 안 한 것 ' + no + '건을 위에 두었습니다' : '') + (L.length ? '\n\n| 이슈 | 제목 | 상태 | 만든 날 | 답 | 프로젝트 |\n|---|---|---|---|---|---|\n' + L.slice(0, 20).map(function (i) { var w = wd(i); return '| ' + [i.key, cut(i.summary, 55), i.status || '', String(i.created).slice(0, 10), w > 0 ? '미응답 ' + w + '일' : '답함', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 20 ? '\n\n외 ' + (L.length - 20) + '건' : '') : '') + '\n\nJIRA 에 마감일이 없어 "이번 주" 로는 가를 수 없습니다. 우리 팀 프로젝트 것만 봤습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🔧 고객이 바꿔 달라고 한 것
    window._qaCustChange = async function (q) {
        if (!window._workReqCollect) return null; var d = await views(), ns = d ? await projNames(q, d.V) : [], C = await window._workReqCollect('team'), L = C.cust.in.filter(function (x) { return /(변경|수정|추가|교체|삭제|위치|조정|개선|바꿔|반영|change|modif|revis|update)/i.test(x.name + ' ' + (x.ask || '')) && (!ns.length || ns.some(function (n) { return String(x.project).indexOf(n) >= 0; })); }).sort(function (a, b) { return b.t - a.t; }), op = L.filter(function (x) { return !x.done; }).length; if (/반영|처리|적용|대응/.test(q) && /안|못|미반영/.test(q)) { var op9 = L.filter(function (x) { return !x.done; }); return '🔧 **고객이 바꿔 달라고 했는데 답을 안 한 것 ' + op9.length + '건** — ' + (ns.length ? ns.join(' · ') : '우리 팀') + ', 최근 30일 요청 ' + L.length + '건 중' + (op9.length ? '\n' + op9.slice(0, 10).map(function (x) { return '- ' + md(x.t) + ' **' + cut(x.name, 40) + '** — ' + x.project + '\n  - ' + cut(x.ask, 120) + ' · ' + cut(x.who, 30); }).join('\n') : '') + '\n\n답을 했는지만 알 수 있고, 제품에 실제로 반영했는지는 앱에 적히지 않습니다.' + T0; }
        return '🔧 **고객이 바꿔 달라고 한 것** — ' + (ns.length ? ns.join(' · ') + ', ' : '우리 팀, ') + '최근 30일 ' + L.length + '건' + (L.length ? ' (답을 안 한 것 ' + op + ')\n\n| 날짜 | 요청 | 내용 | 보낸 사람 | 프로젝트 | 답 |\n|---|---|---|---|---|---|\n' + L.slice(0, 15).map(function (x) { return '| ' + [md(x.t), cut(x.name, 36), cut(x.ask, 80), cut(x.who, 30), cut(x.project, 36), x.done ? '답함' : '아직'].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 15 ? '\n\n외 ' + (L.length - 15) + '건' : '') : '') + '\n\n고객사 주소로 온 메일 중 변경·수정·추가 이야기가 있는 것입니다.' + T0;
    };
    // 🖥 프로젝트 패널 제조사 — 주요자재·저장 BOM 이 먼저, 없으면 메일에 나온 제조사
    window._qaProjPanel = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var g = await window._qaSourcesFor(q), o = [], mk = function (h) { return window.QA_PANEL_MAKERS.filter(function (x) { return x[1].test(h); }).map(function (x) { return x[0]; }); };
        for (var i = 0; i < Math.min(ns.length, 3); i++) { var n = ns[i], s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0], td = (s && (s.open ? window.tabData : s.td)) || {}, A = []; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (/^panel$/i.test(x.category || '') && (x.description || x.ktkPn)) A.push('- 주요자재' + (m.unitId ? ' ' + m.unitId : '') + ': ' + [x.ktkPn, x.description, x.maker || x.manufacturer].filter(Boolean).join(' · ')); }); }); Object.keys(td.bomByUnit || {}).forEach(function (u) { (((td.bomByUnit[u] || {}).rows) || []).forEach(function (r) { if (/^DISPLAY/i.test(r.WGBEZ60 || '') && r.IDNRK) A.push('- BOM ' + u + ': ' + r.IDNRK + ' ' + cut(r.OJTXP, 50) + ' — 제조사 **' + (r.MFRPN || '안 적힘') + '**'); }); });
            var L = await mailsOf('pnl', [n], 365, function (r) { return /패널|panel|LCM|module/i.test(r.n + ' ' + r.c + ' ' + r.d) ? 1 : 0; }), C2 = {}; L.forEach(function (r) { mk(r.n + ' ' + r.c + ' ' + r.d + ' ' + r.b + ' ' + r.sj).forEach(function (m) { C2[m] = (C2[m] || 0) + 1; }); }); var K = Object.keys(C2).sort(function (a, b) { return C2[b] - C2[a]; });
            o.push('**' + n + '**\n' + (A.length ? A.slice(0, 6).join('\n') : '- 주요자재와 저장된 BOM 에는 패널이 적혀 있지 않습니다') + '\n- 패널 메일 ' + L.length + '건' + (K.length ? '에 나온 제조사: ' + K.map(function (k) { return k + ' ' + C2[k]; }).join(' · ') : '에서 아는 제조사 이름은 못 찾았습니다') + (L.length ? '\n' + L.slice(0, 4).map(function (r) { return mline(r, r.c); }).join('\n') : '')); }
        return '🖥 **패널 업체**\n\n' + o.join('\n\n') + T0;
    };
    // 🧪 프로젝트의 그 시험·검토 결과
    window._qaProjResult = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var up = ns.join(' ').toUpperCase(), W = askWords(q).filter(function (w) { return !ANY_SKIP.test(w) && w.length >= 2 && !/^(시험|테스트|검토|측정|분석|결과|인치)/.test(w) && up.indexOf(w.toUpperCase()) < 0 && !/^[A-Za-z0-9]+(인치)?$/.test(w); }).slice(0, 3), G = W.map(synOf);
        var L = await mailsOf('pres:' + W.join(','), ns, 120, function (o) { var h = (o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b + ' ' + o.sj).toLowerCase(); return /결과|result|report|판정|합격|불합격|pass|fail/i.test(h) && G.every(function (g) { return g.some(function (x) { return h.indexOf(String(x).toLowerCase()) >= 0; }); }); }); if (!L.length) return null;
        return '🧪 **' + ns.join(' · ') + (W.length ? ' ' + W.join(' ') : '') + ' 결과** — 메일 ' + L.length + '건, 최근 것부터\n\n' + L.slice(0, 8).map(function (r) { return mline(r, r.c) + (r.b ? '\n  - 문제점: ' + cut(r.b, 140) : ''); }).join('\n') + (L.length > 8 ? '\n- 외 ' + (L.length - 8) + '건' : '') + '\n\n수치와 합격 여부는 첨부 자료에 있는 경우가 많습니다. 메일 원문을 같이 확인해 주세요.' + T0;
    };
    /** 이 프로젝트들의 저장된 BOM 줄 — test(r) 이 참인 것, 같은 자재는 한 번 */
    async function bomRows(q, ns, test) { var g = await window._qaSourcesFor(q), o = []; (g && g.srcs || []).forEach(function (s) { var n = bare(s.file); if (ns.indexOf(n) < 0) return; var B5 = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}; Object.keys(B5).forEach(function (u) { ((B5[u] || {}).rows || []).forEach(function (r) { if (!r || !r.IDNRK || !test(r)) return; var h = o.filter(function (x) { return x.n === n && x.c === r.IDNRK; })[0]; if (h) { if (h.u.indexOf(u) < 0) h.u.push(u); return; } o.push({ n: n, u: [u], c: r.IDNRK, d: r.OJTXP || '', d2: r.ZTEXT || '', m: r.MFRPN || '', q: r.MENGE || '', g: r.WGBEZ60 || '' }); }); }); }); return o; }
    var DIM = /\d+(\.\d+)?\s*[xX×*]\s*\d+(\.\d+)?(\s*[xX×*]\s*\d+(\.\d+)?)?/;
    // 📦 포장 박스 크기 — 저장된 BOM 의 포장자재 내역에 적힌 치수
    window._qaBoxSize = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var R = await bomRows(q, ns, function (r) { return /포장|PACKING/i.test(r.WGBEZ60 || ''); }), A = R.filter(function (r) { return /BOX|박스|CARTON|PALLET|파렛트|팔레트/i.test(r.d + ' ' + r.d2) && !/LABEL|ANGLE|TAPE/i.test(r.d); }).sort(function (a, b) { return (DIM.test(b.d + b.d2) ? 1 : 0) - (DIM.test(a.d + a.d2) ? 1 : 0); }); if (!R.length) return null;
        var L = A.length ? A : R; return '📦 **' + ns.join(' · ') + ' 포장 ' + (A.length ? '박스·팔레트' : '자재') + '** — 저장된 BOM 에서 ' + L.length + '종\n\n| 자재 | 내역 | 치수 | 수량 | 모델 |\n|---|---|---|---|---|\n' + L.slice(0, 15).map(function (r) { return '| ' + [r.c, cut(r.d + (r.d2 ? ' / ' + r.d2 : ''), 70), (DIM.exec(r.d + ' ' + r.d2) || ['안 적힘'])[0], r.q, r.u.join(', ')].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n치수는 SAP 자재내역에 적힌 글 그대로이고, 안쪽·바깥쪽 중 어느 치수인지는 포장 도면에서 확인해 주세요.' + T0;
    };
    // 🪟 커버글라스 두께 — 고객 사양 → 저장된 BOM 내역
    window._qaGlassThick = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var g = await window._qaSourcesFor(q), o = [], B6 = await bomRows(q, ns, function (r) { return /GLASS|TSP/i.test(r.OJTXP || '') && !/TAPE|LABEL|CON>|BOX/i.test(r.OJTXP || ''); });
        ns.slice(0, 5).forEach(function (n) { var s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0], td = (s && (s.open ? window.tabData : s.td)) || {}, U = td.briefSpecByUnit || { '': td.briefSpec || [] }, v = []; Object.keys(U).forEach(function (u) { (U[u] || []).forEach(function (r) { var nm = String(r.sub || r.type || r.category || ''); if (/Thickness of Glass|Cover Glass/i.test(nm)) { var x = String(r.modelA || '').replace(/<[^>]+>/g, ' ').trim(); if (x && x !== '-') v.push((u ? u + ': ' : '') + x); } }); }); var b = B6.filter(function (r) { return r.n === n; });
            o.push('**' + n + '**\n- 고객 사양의 유리 두께: ' + (v.length ? '**' + v.join(' · ') + '**' : '비어 있습니다') + (b.length ? '\n' + b.slice(0, 4).map(function (r) { return '- BOM ' + r.u.join(', ') + ': ' + r.c + ' ' + cut(r.d + (r.d2 ? ' / ' + r.d2 : ''), 90); }).join('\n') : '\n- 저장된 BOM 에 유리·터치 자재가 없습니다')); });
        return '🪟 **커버글라스 두께**\n\n' + o.join('\n\n') + T0;
    };
    // ↔️ 한 프로젝트 안 모델끼리의 일정 — 단계 날짜는 프로젝트에 하나뿐이라 모델 이름이 적힌 메일로
    function unitsIn(q) { return (String(q).toUpperCase().match(/\b(TPR|MVD|TVD|BTN|PTD|UPPER|LOWER|TOPPER)\b|(^|[^A-Z])(TPR|MVD|TVD|BTN|PTD)(?![A-Z])/g) || []).map(function (x) { return x.replace(/[^A-Z]/g, ''); }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
    window._qaUnitSched = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], U = unitsIn(q).slice(0, 2); if (!ns.length || U.length < 2) return null; var v = d.V.filter(function (x) { return x.name === ns[0]; })[0] || {};
        var L = await mailsOf('us:' + U.join(), [ns[0]], 120, function (o) { var h = (o.n + ' ' + o.c + ' ' + o.sj).toUpperCase(), k = U.map(function (u) { return new RegExp('(^|[^A-Z])' + u + '([^A-Z]|$)').test(h) ? '1' : '0'; }).join(''); return /1/.test(k) && /(일정|출고|발송|납기|입고|지연|양산|까지|예정|완료|\d+\s*\/\s*\d+|\d+월)/.test(h) ? k : false; });
        var both = L.filter(function (r) { return r.k === '11'; }), only = function (i) { return L.filter(function (r) { return r.k === (i ? '01' : '10'); }); }, df = both.filter(function (r) { return /지연|늦|먼저|별도|다르|차이|분리|만\s/.test(r.n + r.c); });
        return '↔️ **' + ns[0] + ' — ' + U.join(' 와 ') + ' 일정**\n\n간트의 단계 날짜는 프로젝트에 하나뿐이라 두 모델이 같습니다' + (v.name ? ' (지금 ' + nextTx(v) + ')' : '') + '. 모델마다 다른 점은 메일에만 적혀 있습니다.' + (df.length ? '\n\n**두 모델을 갈라서 말한 메일** ' + df.length + '건\n' + df.slice(0, 5).map(function (r) { return mline(r, r.c); }).join('\n') : '') + U.map(function (u, i) { var A = only(i); return '\n\n**' + u + ' 만 나온 일정 메일** ' + A.length + '건' + (A.length ? '\n' + A.slice(0, 4).map(function (r) { return mline(r, r.c); }).join('\n') : ''); }).join('') + T0;
    };
    // 🔩 "STELLAR 에 들어가는 팬 있어" — 저장된 BOM 내역에서 그 부품이 있는지
    window.QA_BOM_WORDS = window.QA_BOM_WORDS || [['팬', 'FAN'], ['스피커', 'SPEAKER'], ['배터리', 'BATTERY'], ['나사', 'SCREW'], ['하네스', 'HARNESS'], ['케이블', 'CABLE'], ['방열판', 'HEAT ?SINK'], ['가스켓', 'GASKET'], ['절연', 'INSULAT'], ['필름', 'FILM'], ['자석', 'MAGNET'], ['센서', 'SENSOR'], ['어댑터', 'ADAPT'], ['스위치', 'SWITCH'], ['실리카겔', 'SILICAGEL'], ['브라켓', 'BRACKET|BRKT'], ['힌지', 'HINGE'], ['도광판', 'LGP|LIGHT GUIDE'], ['확산', 'DIFFUS'], ['퓨즈', 'FUSE']];
    function bomWordIn(q) { return window.QA_BOM_WORDS.filter(function (w) { return new RegExp('(^|[^가-힣])' + w[0] + '(?![가-힣]{2,}스)').test(q); })[0] || null; }
    window._qaBomHas = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], w = bomWordIn(q); if (!ns.length || !w) return null; var re = new RegExp('(^|[^A-Z])(' + w[1] + ')', 'i'), all = await bomRows(q, ns, function () { return true; }), L = all.filter(function (r) { return re.test(r.d + ' ' + r.d2); });
        if (!all.length) return '🔩 **' + ns.join(' · ') + '** 은 저장된 BOM 이 없어 ' + w[0] + ' 이(가) 들어가는지 알 수 없습니다. BOM 화면에서 SAP 조회를 하면 저장됩니다.';
        return '🔩 **' + ns.join(' · ') + ' — ' + w[0] + '**: ' + (L.length ? '있습니다. 저장된 BOM 에서 ' + L.length + '종\n\n| 자재 | 내역 | 수량 | 모델 |\n|---|---|---|---|\n' + L.slice(0, 20).map(function (r) { return '| ' + [r.c, cut(r.d + (r.d2 ? ' / ' + r.d2 : ''), 80), r.q, (ns.length > 1 ? r.n + ' ' : '') + r.u.join(', ')].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 20 ? '\n\n외 ' + (L.length - 20) + '종' : '') : '저장된 BOM ' + all.length + '종 가운데 없습니다 (자재내역에 ' + w[1].split('|')[0].replace(' ?', ' ') + ' 이 적힌 것을 찾음).') + T0;
    };
    // ⚖️ 무게 — 고객 사양 → 메일에 kg 로 적힌 줄
    window._qaWeight = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var g = await window._qaSourcesFor(q), v = [];
        (g && g.srcs || []).forEach(function (s) { var n = bare(s.file); if (ns.indexOf(n) < 0) return; var td = (s.open ? window.tabData : s.td) || {}, U = td.briefSpecByUnit || { '': td.briefSpec || [] }; Object.keys(U).forEach(function (u) { (U[u] || []).forEach(function (r) { var nm = [r.category, r.type, r.sub].filter(Boolean).join(' '), x = String(r.modelA || '').replace(/<[^>]+>/g, ' ').trim(); if (/weight|무게|중량/i.test(nm) && x && x !== '-') v.push(n + (u ? ' ' + u : '') + ': **' + x + '**'); }); }); });
        var L = await mailsOf('weight', ns, 365, function (o) { var h = o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b; return /\d\s*kg\b/i.test(h) && /무게|중량|weight|총중량|순중량|N\.?W|G\.?W/i.test(h) ? (/.{0,60}\d+(?:\.\d+)?\s*kg\b.{0,30}/i.exec(h) || [''])[0].replace(/\s+/g, ' ').trim() : false; });
        return '🪨 **' + ns.join(' · ') + ' 무게**\n\n' + (v.length ? v.map(function (x) { return '- ' + x; }).join('\n') : '- 고객 사양에 무게가 적혀 있지 않습니다') + (L.length ? '\n\n**메일에 kg 로 적힌 것** ' + L.length + '건 (제품 무게인지 포장 무게인지는 내용을 확인해 주세요)\n' + L.slice(0, 6).map(function (r) { return mline(r, '…' + cut(r.k, 110)); }).join('\n') : '\n- 최근 1년 메일에도 무게 이야기가 없습니다') + T0;
    };
    // 👤 그 프로젝트의 역할 담당자 — 개요 담당자 칸 그대로
    window.QA_ROLE_KEYS = window.QA_ROLE_KEYS || [['PM', '프로젝트담당자', /PM|총괄|프로젝트\s*담당/i], ['회로(HW)', 'HW담당자', /회로|H\/?W|하드웨어|전장/i], ['펌웨어(FW)', 'FW담당자', /펌웨어|F\/?W|firmware/i], ['기구', '기구담당자', /기구|\bME\b|설계/i], ['Module', 'Module담당자', /모듈|module/i], ['TSP', 'TSP담당자', /TSP|터치/i], ['LCM', 'LCM담당자', /LCM/i], ['금형', 'Tooling담당자', /금형|tooling/i]];
    function roleIn(q) { var s = String(q).replace(/프로젝트\s*담당/, 'PM 담당'); return window.QA_ROLE_KEYS.filter(function (r) { return r[2].test(s); })[0] || null; }
    window._qaRoleWho = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], k = roleIn(q); if (!ns.length || !k) return null;
        return '👤 **' + k[0] + ' 담당**\n\n' + ns.map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, m = v.meta || {}, w = String(m[k[1]] || '').trim(), O = window.QA_ROLE_KEYS.filter(function (r) { return r !== k && String(m[r[1]] || '').trim(); }).map(function (r) { return r[0] + ' ' + m[r[1]]; }); return '- **' + n + '**: ' + (w ? '**' + w + '**' : '개요의 담당자 칸이 비어 있습니다') + (O.length ? '\n  - 다른 담당: ' + O.join(' · ') : ''); }).join('\n') + T0;
    };
    // 🏢 부서가 요청했는데 아직 답 메일이 없는 것 — 요청 업무 모으기(js/128) 그대로
    window._qaDeptOpen = async function (q) {
        var m = DEPTS.exec(q) || /(영업|제품\s*보증|품질|구매|생산|시제품)/.exec(q); if (!m || !window._workReqCollect) return null; var w0 = m[1].replace(/\s+/g, ''), R = await window._workReqCollect('team'), W = ['견적', '샘플', '일정', '도면', '사양', '단가', '승인', '인증', '포장', '출고', '이슈'].filter(function (x) { return q.indexOf(x) >= 0; });
        var L = (((R || {}).dept || {}).in || []).filter(function (x) { var a = (window._addrFindByName && window._addrFindByName(x.who)) || {}; return !x.done && String(a.dept || x.who).replace(/\s+/g, '').indexOf(w0) >= 0 && W.every(function (w) { return (x.name + ' ' + (x.ask || '')).indexOf(w) >= 0; }); }).sort(function (a, b) { return b.t - a.t; });
        return '🏢 **' + w0 + '에서 요청받고 아직 답 메일이 없는 ' + (W.length ? W.join('·') + ' ' : '') + '업무** — ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 15).map(function (x) { return '- ' + md(x.t) + ' **' + cut(x.name, 45) + '** — ' + x.who + ' · ' + x.project + (x.ask ? '\n  - ' + cut(x.ask, 130) : ''); }).join('\n') + (L.length > 15 ? '\n- 외 ' + (L.length - 15) + '건' : '') : '') + '\n\n답했는지는 같은 제목의 우리 쪽 메일이 뒤에 있는지로 봤습니다. 전화나 메신저로 답한 것은 알 수 없습니다.' + T0;
    };
    // 🧪💹🇨🇳 메일에서 두 조건이 같이 나온 것 — 종류는 데이터
    window.QA_MAIL_KINDS = window.QA_MAIL_KINDS || [
        { id: 'teststart', ask: /(시험|테스트)\S*\s*(들어간|들어갔|시작한|시작된|맡긴|의뢰한|접수한)/, title: '🧪 **시험에 들어간 것으로 보이는 메일**', all: [/시험|테스트|신뢰성|\btest\b/i, /의뢰|접수|투입|시작|진행\s*중|입고|착수/], note: '시험 의뢰·시작이 적힌 메일을 모은 것이라 실제로 시작했는지는 내용을 확인해 주세요.' },
        { id: 'rfq', noProj: true, ask: /(새로|신규|새)\s*\S{0,6}\s*(프로젝트|모델|개발|견적)\S*\s*(문의|의뢰|요청|들어온|건)|RFQ/i, title: '🆕 **새 개발·견적 문의로 보이는 메일**', all: [/RFQ|견적\s*(의뢰|요청|문의)|신규\s*(개발|프로젝트|모델)|개발\s*(의뢰|문의|검토)|new\s*(project|model|request)|kick\s*off/i], note: '이미 진행 중인 프로젝트의 추가 견적도 섞여 있습니다. 어느 프로젝트에도 안 들어간 메일은 AI 업무 보관함에 있습니다.' },
        { id: 'dwgrev', noProj: true, ask: /(도면|drawing)\S*\s*(이|가|을|를)?\s*(변경|바뀐|바뀌|수정|개정)/i, title: '📐 **도면이 바뀌었다는 메일**', all: [/도면|drawing|\bDWG\b/i, /변경|수정|개정|교체|업데이트|revis|\bREV/i], not: /(변경|수정)\s*없이/, note: '도면 변경이 적힌 메일이라, 요청만 온 것과 이미 바뀐 것이 섞여 있습니다.' },
        { id: 'expire', ask: /(인증|성적서|certificate)\S*.{0,12}(만료|유효|갱신)/i, title: '📜 앱에는 **인증서 유효기간을 적는 칸이 없어** 만료일을 알 수 없습니다. 대신 만료·갱신을 말한 메일', all: [/인증|성적서|certificate|\bUL\b|\bCB\b|\bFCC\b|\bKC\b/i, /만료|유효\s*기간|갱신|expir|renew/i], note: '정확한 만료일은 인증서 원본이나 인증 담당자에게 확인해 주세요.' },
        { id: 'dislike', ask: /고객\S*\s*(싫어|불만|불평|화난|화내|지적|걱정|우려)/, title: '😟 **고객이 불만·우려를 말한 것으로 보이는 메일**', cust: true, all: [/불만|우려|거부|반려|지적|불량|문제|지연|실망|개선\s*요청|재발|concern|issue|complain|unacceptable/i], note: '고객사 주소에서 온 요청 메일 중 불량·우려·지연 같은 말이 적힌 것입니다. 실제 불만인지는 내용을 확인해 주세요.' },
        { id: 'priceup', ask: /(단가|가격|비용|원가)\S*\s*(올랐|오른|올라|인상|상승)/, title: '💹 **단가·가격이 올랐다는 메일**', all: [/(단가|가격|비용|원가|금액|price|cost)/i, /인상|상승|올랐|올라|오른|increase/i], note: '올랐다는 말이 적힌 메일이라, 확정된 인상인지 검토 중인지는 내용을 확인해 주세요.' },
        { id: 'china', ask: /중국\s*(업체|회사|공급사|쪽|공장|협력사)/, title: '🇨🇳 **중국 업체와 오간 메일**', sender: /\.cn\b|@(163|126|qq)\.com/i, any: /중국|심천|선전|동관|둥관|shenzhen|dongguan|china/i, note: '보낸 주소가 .cn 이거나 글에 중국 지명이 나온 것입니다. 다른 주소를 쓰는 중국 업체는 빠졌을 수 있습니다.' }];
    function mailKind(q) { return window.QA_MAIL_KINDS.filter(function (k) { return k.ask.test(q) && !(k.noProj && projIn(q)); })[0] || null; }
    window._qaMailKind = async function (q) {
        var K = mailKind(q); if (!K) return null; var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null, w = /(이번|지난|저번)\s*(주|달)|오늘/.test(q) ? week(q) : [t00() - 60 * DAY, t00() + DAY - 1, '최근 60일'];
        if (K.cust) { var C9 = window._workReqCollect ? (((await window._workReqCollect('team')) || {}).cust || {}).in || [] : [], T9 = C9.filter(function (x) { return (!ns || !ns.length || ns.indexOf(bare(x.project)) >= 0) && K.all.every(function (r) { return r.test(x.name + ' ' + (x.ask || '')); }); }).sort(function (a, b) { return b.t - a.t; }); return K.title + ' — ' + T9.length + '건' + (T9.length ? '\n\n' + T9.slice(0, 12).map(function (x) { return '- ' + md(x.t) + ' **' + cut(x.name, 48) + '** — ' + x.who + ' · ' + x.project + (x.ask ? '\n  - ' + cut(x.ask, 150) : ''); }).join('\n') + (T9.length > 12 ? '\n- 외 ' + (T9.length - 12) + '건' : '') : '\n\n고객이 보낸 요청 메일 ' + C9.filter(function (x) { return !ns || !ns.length || ns.indexOf(bare(x.project)) >= 0; }).length + '건을 봤지만 그런 말이 적힌 것은 없습니다.') + '\n\n' + K.note + T0; }
        var L = (await mailsOf('kind:' + K.id, ns && ns.length ? ns : null, 120, function (o) { var h = o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b; return K.all ? (!K.not || !K.not.test(o.n + ' ' + o.c)) && K.all.every(function (r) { return r.test(o.n + ' ' + o.c); }) : (K.sender.test(o.se) || K.any.test(h)); })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }), P2 = {}; L.forEach(function (r) { r.ps.forEach(function (p) { P2[p] = (P2[p] || 0) + 1; }); });
        return K.title + ' — ' + w[2] + ' ' + L.length + '건' + (L.length ? '\n- 프로젝트: ' + Object.keys(P2).sort(function (a, b) { return P2[b] - P2[a]; }).slice(0, 6).map(function (k) { return k + ' ' + P2[k]; }).join(' · ') + '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, r.c); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '') + '\n\n' + K.note + T0;
    };
    // ⏱ JIRA 이슈를 닫는 데 걸린 날 — 해결일은 목록 조회의 resolved(백엔드), 옛 백엔드면 마지막 수정일로 대신하고 그렇게 말한다
    window._qaJiraDays = async function (q) {
        var J = await teamJira('AND resolution != Unresolved ORDER BY updated DESC', 500); if (!J) return null; var ns = null; if (projIn(q)) { var d = await views(); ns = await projNames(q, d.V); } var old = false, L = J.I.filter(function (i) { return i.resolution && (!ns || !ns.length || ns.indexOf(J.own(i)) >= 0); }).map(function (i) { var e = i.resolved || i.updated; if (!i.resolved) old = true; return { i: i, n: Math.max(0, Math.round((new Date(String(e).slice(0, 10)) - new Date(String(i.created).slice(0, 10))) / DAY)) }; }).sort(function (a, b) { return b.n - a.n; }); if (!L.length) return '⏱ 해결된 JIRA 이슈가 없어 걸린 날을 셀 수 없습니다.';
        var av = L.reduce(function (s, x) { return s + x.n; }, 0) / L.length, md0 = L[Math.floor(L.length / 2)].n, A = {}; L.forEach(function (x) { var k = x.i.assignee || '담당 없음'; (A[k] = A[k] || []).push(x.n); });
        return '⏱ **JIRA 이슈를 닫는 데 ' + (old ? '대략 ' : '') + '평균 ' + Math.round(av) + '일** — 해결된 ' + L.length + '건, 가운데값 ' + md0 + '일' + (ns && ns.length ? ' (' + ns.join(', ') + ')' : '') + '\n\n**가장 오래 걸린 것**\n\n| 걸린 날 | 이슈 | 제목 | 담당 | 프로젝트 |\n|---|---|---|---|---|\n' + L.slice(0, 8).map(function (x) { return '| ' + [x.n + '일', x.i.key, cut(x.i.summary, 50), x.i.assignee || '-', J.own(x.i)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n**담당자별 평균** (2건 이상): ' + (Object.keys(A).filter(function (k) { return A[k].length > 1; }).sort(function (a, b) { return A[b].length - A[a].length; }).slice(0, 8).map(function (k) { return k + ' ' + Math.round(A[k].reduce(function (s, n) { return s + n; }, 0) / A[k].length) + '일(' + A[k].length + '건)'; }).join(' · ') || '없음') + '\n\n' + (old ? '⚠️ 이 PC 의 백엔드가 해결한 날을 주지 않아 **마지막으로 수정된 날**까지로 셌습니다. 닫은 뒤 댓글이 달렸으면 실제보다 길게 나옵니다. 백엔드를 재시작하면 정확해집니다.\n\n' : '') + '아직 안 닫힌 이슈는 빠져 있습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🔎 "131769 어느 프로젝트에서 써" — 앱의 주요자재·저장된 BOM 에서
    window._qaCodeWhere = async function (q) {
        var c = (/(^|\D)(\d{6})(?!\d)/.exec(q) || [])[2], g = c && await window._qaSourcesFor('모든 프로젝트 업무'); if (!g || !g.srcs) return null; var L = [], nb = 0, nm = '';
        g.srcs.forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}, M = [], B8 = [], has = false; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (String(x.ktkPn || '').indexOf(c) >= 0 || String(x.description || '').indexOf(c) >= 0) { M.push((m.unitId || '') + ' ' + (x.category || '')); nm = nm || x.description || ''; } }); }); Object.keys(td.bomByUnit || {}).forEach(function (u) { var R = ((td.bomByUnit[u] || {}).rows) || []; if (R.length) has = true; var h = R.filter(function (r) { return r && String(r.IDNRK || '') === c; }); if (h.length) { B8.push(u + ' ×' + h.map(function (r) { return r.MENGE || '?'; }).join('+')); nm = h[0].OJTXP || nm; } }); if (has) nb++; if (M.length || B8.length) L.push([bare(s.file), M.map(function (x) { return x.trim(); }).join(', '), B8.join(', ')]); });
        return '🔎 **' + c + '**' + (nm ? ' ' + cut(nm, 70) : '') + ' — ' + (L.length ? '진행 중 프로젝트 **' + L.length + '개**에서 씁니다\n\n| 프로젝트 | 주요자재 | 저장된 BOM (모델 ×수량) |\n|---|---|---|\n' + L.map(function (x) { return '| ' + x.map(function (y) { return cell(y || '-'); }).join(' | ') + ' |'; }).join('\n') : '진행 중 프로젝트의 주요자재와 저장된 BOM 에 없습니다') + '\n\nBOM 이 앱에 저장된 프로젝트는 ' + g.srcs.length + '개 중 ' + nb + '개입니다. 회사 전체 제품에서 찾으려면 "SAP ' + c + ' 사용처 조회" 라고 물어보세요.' + T0;
    };
    // 🔬 품질 부서가 많이 올리는 것 — 보고자가 품질·제품보증인 JIRA 를 주제로
    window._qaQcTop = async function () {
        var J = await teamJira('ORDER BY created DESC', 500); if (!J) return null; var dp = function (n) { return String(((window._addrFindByName && window._addrFindByName(n)) || {}).dept || ''); }, L = J.I.filter(function (i) { return /품질|보증|QA|QC/i.test(dp(i.reporter)); }), T = {}, W = {}; if (!L.length) return null; L.forEach(function (i) { var t = window.QA_RISK_THEMES.filter(function (x) { return x.re.test(i.summary || ''); })[0], k = t ? t.n : '그 밖'; (T[k] = T[k] || []).push(i); W[i.reporter] = (W[i.reporter] || 0) + 1; });
        var K = Object.keys(T).sort(function (a, b) { return (a === '그 밖') - (b === '그 밖') || T[b].length - T[a].length; }); return '🔬 **품질 쪽이 올린 JIRA 이슈 ' + L.length + '건에서 가장 많은 것은 "' + K[0] + '" (' + T[K[0]].length + '건)**\n- 올린 사람: ' + Object.keys(W).sort(function (a, b) { return W[b] - W[a]; }).slice(0, 6).map(function (k) { return k + ' ' + W[k]; }).join(' · ') + '\n\n' + K.map(function (k) { return '**' + k + '** ' + T[k].length + '건 (열린 것 ' + T[k].filter(function (i) { return !i.resolution; }).length + ')\n' + T[k].slice(0, 3).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' — ' + J.own(i); }).join('\n'); }).join('\n\n') + '\n\n제목에 나온 낱말로 묶었고, 부서는 주소록을 봤습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📅 프로젝트에서 그 기간에 있었던 일 — 단계·메일·JIRA
    window._qaProjPeriod = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var w = week(q), L = (await mailsOf('pp', ns, 70, function () { return true; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }), st = [], bl = L.filter(function (r) { return r.b; }); d.V.forEach(function (v) { if (ns.indexOf(v.name) >= 0) (v.ms || []).forEach(function (m) { if (m.end >= w[0] && m.at <= w[1]) st.push(v.name + ' · ' + m.name + ' ' + md(m.at) + '~' + md(m.end)); }); });
        var J = await teamJira('AND created >= "' + ymd(w[0] + 36e5) + '" ORDER BY created DESC', 200), N = J ? J.I.filter(function (i) { var t = +new Date(String(i.created).slice(0, 10) + 'T00:00:00'); return ns.indexOf(J.own(i)) >= 0 && t <= w[1]; }) : [];
        return '📅 **' + ns.join(' · ') + ' — ' + w[2] + '(' + md(w[0]) + '~' + md(w[1]) + ')**\n\n**간트 단계** ' + (st.length ? '\n' + st.slice(0, 8).map(function (x) { return '- ' + x; }).join('\n') : '이 기간에 걸친 단계가 없습니다') + '\n\n**메일에서 있었던 일** ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 10).map(function (r) { return mline(r, r.c); }).join('\n') + (L.length > 10 ? '\n- 외 ' + (L.length - 10) + '건' : '') : '') + (bl.length ? '\n\n**문제로 적힌 것** ' + bl.length + '건\n' + bl.slice(0, 5).map(function (r) { return '- ' + md(r.t) + ' ' + cut(r.b, 130); }).join('\n') : '') + '\n\n**새로 생긴 JIRA** ' + N.length + '건' + (N.length ? '\n' + N.slice(0, 6).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' · ' + (i.assignee || '-'); }).join('\n') : '') + T0;
    };
    // 🧮 한 사람이 그 기간에 처리한 것 — JIRA 로만 셀 수 있다
    window._qaPersonDone = async function (q) {
        var nm = (namesIn(q) || [])[0]; if (!nm) return null; var w = week(q), J = await teamJira('AND resolved >= "' + ymd(w[0] + 36e5) + '" AND resolved <= "' + ymd(w[1] + 36e5 + DAY) + '" ORDER BY updated DESC', 300), O = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 400), f = function (X) { return X ? X.I.filter(function (i) { return String(i.assignee || '').replace(/\s/g, '').indexOf(nm) >= 0; }) : []; }; if (!J) return null; var D2 = f(J), P9 = f(O);
        var t = await mailsOf('pd:' + nm, null, 70, function (o) { return o.d.indexOf(nm) >= 0; }); t = t.filter(function (r) { return r.t >= w[0] && r.t <= w[1]; });
        return '🧮 **' + nm + ' — ' + w[2] + '**\n- 해결된 JIRA: **' + D2.length + '건**\n- 남은 JIRA: ' + P9.length + '건\n- 메일에서 이 사람에게 할 일로 적힌 것: ' + t.length + '건' + (D2.length ? '\n\n**해결된 이슈**\n' + D2.slice(0, 12).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 65) + ' · ' + J.own(i); }).join('\n') : '') + (t.length ? '\n\n**메일에 적힌 할 일** (최근 것부터)\n' + t.slice(0, 8).map(function (r) { return mline(r, r.d); }).join('\n') : '') + '\n\n메일로 받은 일을 끝냈는지는 앱에 표시가 거의 없어 셀 수 없습니다. 이 숫자로 일을 얼마나 했는지 판단하기는 어렵습니다.' + T0;
    };
    /** 앞 답에 나온 프로젝트 이름(나온 순서) — 긴 이름부터 찾아 짧은 이름이 겹쳐 걸리지 않게 */
    function prevProjs(V) { var t = String((lastAnswer() || {}).text || ''), H = []; V.map(function (v) { return v.name; }).sort(function (a, b) { return b.length - a.length; }).forEach(function (n) { var i = t.indexOf(n); if (i >= 0) { H.push([i, n]); t = t.split(n).join(new Array(n.length + 1).join(' ')); } }); return H.sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; }); }
    /** 앞 답 첫 줄이 프로젝트 하나를 답으로 말했나 */
    function headProj() { var t = String((lastAnswer() || {}).text || '').trim().split('\n')[0], D = (window._projectIndexCache || {}).data, L = Array.isArray(D) ? D : (D && D.projects) || []; return L.map(function (e) { return bare(e.file_name); }).filter(function (n) { return n && t.indexOf(n) >= 0; }).sort(function (a, b) { return b.length - a.length; })[0] || ''; }
    window._qaHeadPm = async function (q) { var n = headProj(); return n ? window._qaRoleWho(n + (roleIn(q) ? ' ' + q : ' PM 담당 누구')) : null; };
    // 🚦 한 고객·여러 프로젝트 상태를 한 줄씩
    window._qaStatusLines = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (custIn(q)) { var tk = (q.match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).map(function (x) { return x.toUpperCase(); }); ns = (d ? d.V : []).filter(function (v) { return tk.indexOf(v.name.split(/[_\s]/)[0].toUpperCase()) >= 0; }).map(function (v) { return v.name; }); } if (!ns.length) return null; var V = d.V.filter(function (v) { return ns.indexOf(v.name) >= 0; });
        return '🚦 **' + (custIn(q) ? (q.match(/[A-Za-z][A-Za-z0-9&]{2,}/) || [''])[0].toUpperCase() + ' ' : '') + '프로젝트 ' + V.length + '개 상태**\n\n| | 프로젝트 | 지금·다음 단계 | 지난 일정 | 막힌 것 | 결정할 것 | PM |\n|---|---|---|---|---|---|---|\n' + V.map(function (v) { return '| ' + [EM[v.lamp], v.name, nextTx(v), v.pg ? v.pg.pct + '%' : '-', (v.blocked || []).length, (v.decide || []).length, v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n🔴 막힘 있음 · 🟡 주의 · 🟢 순조 · ⚪ 판단 못 함. 지난 일정은 날짜 기준이지 끝낸 일의 양이 아닙니다.' + T0;
    };
    // 💰 재료비에서 비싼 순 — M.C 최근 리비전
    window._qaMcTop = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], g = await window._qaSourcesFor(q); if (!ns.length || !g) return null; var nC = function (x) { return parseFloat(String(x == null ? '' : x).replace(/[^0-9.\-]/g, '')) || 0; }, n = +(/(\d+)\s*(개|가지)/.exec(q.replace(/\d+\.\d+/g, '')) || [])[1] || (/세\s*(개|가지)/.test(q) ? 3 : /두\s*(개|가지)/.test(q) ? 2 : /다섯/.test(q) ? 5 : 10), o = [];
        (g.srcs || []).filter(function (s) { return ns.indexOf(bare(s.file)) >= 0; }).slice(0, 2).forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}, U = Object.assign({}, td.mcRevisionsByUnit || { '': td.mcRevisions || {} }); if (s.open && window.mcActiveUnit && td.mcRevisions) U[window.mcActiveUnit] = td.mcRevisions; var got = 0, u9 = unitsIn(q); Object.keys(U).filter(function (u) { return !u9.length || u9.indexOf(u) >= 0; }).forEach(function (u) { var RV = U[u] || {}, F = ['mpCost', 'protoCost', 'protoBCost'], pick = null; Object.keys(RV).sort(function (a, b) { return nC(b) - nC(a); }).some(function (k) { return F.some(function (f) { var lt = '', R = (RV[k] || []).map(function (r) { if (!r) return null; if (r.type) lt = String(r.type).trim(); return /TOTAL/i.test(lt + ' ' + (r.item || '')) ? null : { t: lt, i: String(r.item || '').trim(), s: String(r.spec || '').trim(), p: String(r.pn || '').trim(), c: nC(r[f]) }; }).filter(function (r) { return r && r.c > 0; }); if (R.length) { pick = { k: k, f: f, R: R }; return true; } return false; }); }); if (!pick) return; got = 1; var sum = pick.R.reduce(function (a, r) { return a + r.c; }, 0); pick.R.sort(function (a, b) { return b.c - a.c; }); o.push('**' + bare(s.file) + (u ? ' · ' + u : '') + '** — ' + pick.k + ', ' + ({ mpCost: 'MP', protoCost: 'PROTO A', protoBCost: 'PROTO B' })[pick.f] + ' 금액\n\n| 순위 | 부품 | 코드 · 사양 | 금액 | 비중 |\n|---|---|---|---|---|\n' + pick.R.slice(0, n).map(function (r, i) { return '| ' + [i + 1, [r.t, r.i].filter(Boolean).join(' ▸ ') || '(이름 안 적힘)', cut([r.p, r.s].filter(Boolean).join(' '), 60) || '-', '$' + r.c.toFixed(2), Math.round(r.c / sum * 100) + '%'].map(cell).join(' | ') + ' |'; }).join('\n')); }); if (!got) o.push('**' + bare(s.file) + '** — 재료비(M.C)에 금액이 적힌 줄이 없습니다'); });
        return '💰 **재료비에서 비싼 순**\n\n' + o.join('\n\n') + '\n\n소계와 합계 줄은 뺐습니다.' + T0;
    };
    // 🔁 "그 부품 다른 프로젝트에서도 써" — 앞 답에 나온 6자리 코드로
    window._qaPrevCode = async function () { var t = String((lastAnswer() || {}).text || ''), c = (t.match(/(^|[^\d])\d{6}(?!\d)/g) || []).map(function (x) { return x.replace(/\D/g, ''); }).filter(function (x, i, a) { return a.indexOf(x) === i; }); if (!c.length) return '🔎 앞 답에 자재 코드(6자리)가 없어 어느 부품인지 모르겠습니다. 코드를 적어 주세요. 예: "131769 어느 프로젝트에서 써"'; var o = []; for (var i = 0; i < Math.min(c.length, 3); i++) o.push(await window._qaCodeWhere(c[i] + ' 어느 프로젝트')); return o.filter(Boolean).join('\n\n---\n\n') + (c.length > 3 ? '\n\n앞 답의 코드 ' + c.length + '개 중 3개만 봤습니다.' : ''); };
    // 💬 내 담당 이슈 중 답을 안 했거나 오래 안 움직인 것
    window._qaMyStaleJira = async function (q) {
        await ident(); var nm = (namesIn(q) || [])[0] || (person('') || {}).name || (window.getActiveUserName && window.getActiveUserName()) || '', J = nm && await teamJira('AND resolution = Unresolved ORDER BY updated ASC', 500); if (!J) return null; var dy = function (s) { return Math.max(0, Math.round((t00() - new Date(String(s).slice(0, 10) + 'T00:00:00')) / DAY)); }, L = J.I.filter(function (i) { return String(i.assignee || '').replace(/\s/g, '').indexOf(nm) >= 0; }), N = L.filter(function (i) { return i.answered === false; }).sort(function (a, b) { return dy(b.created) - dy(a.created); }), R = L.filter(function (i) { return i.answered !== false; }).sort(function (a, b) { return dy(b.updated) - dy(a.updated); }), tb = function (A, f, h) { return '\n\n| ' + h + ' | 이슈 | 제목 | 프로젝트 |\n|---|---|---|---|\n' + A.slice(0, 12).map(function (i) { return '| ' + [dy(i[f]) + '일', i.key, cut(i.summary, 55), J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n'); };
        return '💬 **' + nm + ' 담당 미해결 이슈 ' + L.length + '건**\n\n**담당자 댓글이 한 번도 없는 것** ' + N.length + '건' + (N.length ? tb(N, 'created', '등록된 지') : '') + '\n\n**댓글은 있지만 오래 안 움직인 것** ' + R.length + '건' + (R.length ? tb(R, 'updated', '마지막 수정') : '') + '\n\n마지막 댓글 날짜는 목록에서 알 수 없어 마지막 수정일로 봤습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // ⏳ 그 단계까지 얼마나 남았나
    var STG = [['E3(ES)', /E3|\bES\b/i, /E3|(^|[^A-Z])ES([^A-Z]|$)/i], ['DVR', /DVR/i, /DVR/i], ['PP', /\bPP\b|파일럿/i, /(^|[^A-Z])PP([^A-Z]|$)|PILOT/i], ['양산(MP)', /양산|\bMP\b/i, /MASS|(^|[^A-Z])MP([^A-Z]|$)|양산/i], ['Proto', /proto|프로토/i, /PROTO/i]];
    window._qaStageLeft = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], K = STG.filter(function (x) { return x[1].test(q); })[0]; if (!ns.length || !K) return null; var t0 = t00(), L = await mailsOf('sl:' + K[0], ns, 60, function (o) { return K[1].test(o.n + ' ' + o.c); });
        return '⏳ **' + K[0] + ' 까지**\n\n' + ns.slice(0, 5).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, M = (v.ms || []).filter(function (m) { return K[2].test(m.name); }).sort(function (a, b) { return a.at - b.at; }), A = L.filter(function (r) { return r.ps.indexOf(n) >= 0; }); return '**' + n + '** (지금 ' + nextTx(v) + ')\n' + (M.length ? M.slice(0, 6).map(function (m) { return '- ' + m.name + ': ' + ymd(m.at + 36e5) + ' ~ ' + ymd(m.end + 36e5) + ' — ' + (m.at > t0 ? '**' + Math.round((m.at - t0) / DAY) + '일 뒤 시작** (근무일 ' + window.countWorkingDays(t0 + DAY, m.at) + '일)' : m.end >= t0 ? '**진행 중, ' + Math.round((m.end - t0) / DAY) + '일 남음**' : Math.round((t0 - m.end) / DAY) + '일 전에 끝나는 일정'); }).join('\n') : '- 간트에 이 단계가 없습니다') + (A.length ? '\n- 관련 메일 ' + A.length + '건\n' + A.slice(0, 4).map(function (r) { return '  ' + mline(r, r.c).replace(/\n/g, '\n  '); }).join('\n') : ''); }).join('\n\n') + '\n\n간트 날짜는 계획이라, 메일에 다른 날짜가 있으면 메일 쪽이 더 정확할 수 있습니다.' + T0;
    };
    // 📨 그 기간에 온 메일 중 내가 답할 것 — 요청받은 업무 모으기(js/128) 그대로
    window._qaMustReply = async function (q) {
        if (!window._workReqCollect) return null; var R = await window._workReqCollect('mine'), w = week(q), L = []; ['cust', 'dept', 'sup'].forEach(function (k) { ((R[k] || {}).in || []).forEach(function (x) { if (!x.done && x.t >= w[0] && x.t <= w[1]) L.push([{ cust: '고객사', dept: '타부서', sup: '공급사' }[k], x]); }); }); L.sort(function (a, b) { return b[1].t - a[1].t; });
        return '📨 **' + w[2] + ' 온 메일 중 내가 아직 답하지 않은 요청** — ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 15).map(function (a) { var x = a[1]; return '- ' + md(x.t) + ' [' + a[0] + '] **' + cut(x.name, 48) + '** — ' + x.who + ' · ' + x.project + (x.ask ? '\n  - ' + cut(x.ask, 140) : ''); }).join('\n') : '') + '\n\n내가 받는 사람이고 요청하는 말이 있는 메일 중, 같은 제목으로 보낸 답이 안 보이는 것입니다.' + T0;
    };
    // 💬 그 프로젝트에서 마지막으로 오간 이야기
    window._qaLastTalk = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var L = await mailsOf('lt', ns, 365, function (o) { return !/^\[결재\]/.test(o.n); });
        var o = ns.map(function (n) { return [n, L.filter(function (r) { return r.ps.indexOf(n) >= 0; })]; }).sort(function (a, b) { return ((b[1][0] || {}).t || 0) - ((a[1][0] || {}).t || 0); });
        return '💬 **마지막으로 오간 이야기**\n\n' + o.slice(0, 3).map(function (x) { var A = x[1], f = A[0]; return '**' + x[0] + '** — ' + (f ? md(f.t) + ' (' + Math.max(0, Math.round((t00() - f.t) / DAY)) + '일 전) **' + cut(f.n, 60) + '**\n- 보낸 사람: ' + (f.se.replace(/\s*<.*$/, '').replace(/"/g, '').trim() || f.se || '모름') + '\n- 내용: ' + cut(f.c, 260) + (f.d ? '\n- 할 일: ' + cut(f.d, 180) : '') + (A.length > 1 ? '\n- 그 앞: ' + A.slice(1, 4).map(function (r) { return md(r.t) + ' ' + cut(r.n, 40); }).join(' · ') : '') : '메일이 없습니다'); }).join('\n\n') + (o.length > 3 ? '\n\n이름이 맞는 프로젝트가 ' + o.length + '개라 최근 3개만 보였습니다.' : '') + T0;
    };
    // 🔬 그 부품(패널 제조사·보드 이름)을 쓰는 프로젝트의 문제
    window._qaPartTrouble = async function (q) {
        var T1 = (q.match(/[A-Za-z][A-Za-z0-9\-]{2,}/g) || []).filter(function (x) { return !/^(jira|bom|ktk|kortek|lcm|tsp|lnw|board)$/i.test(x); })[0], g = T1 && await window._qaSourcesFor('모든 프로젝트 업무'); if (!g || !g.srcs) return null; var re = new RegExp('(^|[^A-Za-z0-9])' + T1.replace(/[^\w\-]/g, '') + '([^A-Za-z]|$)', 'i'), th = window.QA_RISK_THEMES.filter(function (x) { return x.re.test(q.replace(new RegExp(T1, 'i'), '')); })[0], U = {};
        g.srcs.forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}, H = {}; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (re.test(x.description || '')) H[cut(String(x.description).replace(/\s+/g, ' '), 40)] = 1; }); }); Object.keys(td.briefSpecByUnit || {}).forEach(function (u) { (td.briefSpecByUnit[u] || []).forEach(function (r) { if (r && /panel|ad board|converter/i.test(r.category || '') && re.test(String(r.modelA || ''))) H[cut(String(r.modelA).replace(/<[^>]+>/g, ' '), 40)] = 1; }); }); Object.keys(td.bomByUnit || {}).forEach(function (u) { (((td.bomByUnit[u] || {}).rows) || []).forEach(function (r) { if (r && r.IDNRK && (re.test(r.OJTXP || '') || (/^DISPLAY/i.test(r.WGBEZ60 || '') && re.test(r.MFRPN || '')))) H[r.IDNRK + ' ' + cut(r.OJTXP, 30)] = 1; }); }); if (Object.keys(H).length) U[bare(s.file)] = Object.keys(H); });
        var N = Object.keys(U); if (!N.length) return null; var J = await teamJira('ORDER BY created DESC', 500), I = J ? J.I.filter(function (i) { return N.indexOf(J.own(i)) >= 0 && (th ? th.re.test(i.summary || '') : re.test(i.summary || '')); }) : [], L = await mailsOf('ptr:' + T1 + (th ? th.n : ''), null, 120, function (o) { var h = o.n + ' ' + o.c + ' ' + o.b; return re.test(h) && (th ? th.re.test(h) : o.b || /문제|불량|이슈|오류|불가/.test(h)); });
        return '🔬 **' + T1.toUpperCase() + (th ? ' · ' + th.n : ' 문제') + '**\n\n**쓰는 프로젝트** ' + N.length + '개: ' + N.slice(0, 10).map(function (n) { return n + ' (' + U[n][0].trim() + ')'; }).join(' · ') + '\n\n**JIRA** ' + I.length + '건' + (th ? ' (이 프로젝트들의 이슈 중 제목에 그 말이 든 것)' : ' (제목에 ' + T1.toUpperCase() + ' 이(가) 든 것)') + (I.length ? '\n' + I.slice(0, 12).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' — ' + J.own(i) + ' · ' + (i.resolution ? '해결' : '열림'); }).join('\n') : '') + '\n\n**메일** 최근 120일 ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 6).map(function (r) { return mline(r, r.b && !/^(없음|-)/.test(r.b) ? r.b : r.c); }).join('\n') : '') + '\n\n같은 부품을 쓴다고 그 부품이 원인이라는 뜻은 아닙니다.' + T0;
    };
    // 📎 첨부가 없는 JIRA 이슈
    window._qaJiraNoFile = async function (q) {
        // 이 JIRA(5.2) 는 첨부 유무로 검색이 안 된다(실측 400) → 미해결 이슈를 하나씩 열어 본다(최대 40건, 5건씩)
        var J = await teamJira('AND resolution = Unresolved ORDER BY created DESC', 300); if (!J) return null; var ns = null; if (projIn(q)) { var d = await views(); ns = await projNames(q, d.V); } var A = J.I.filter(function (i) { return !ns || !ns.length || ns.indexOf(J.own(i)) >= 0; }), C0 = A.slice(0, 40), L = [], bad = 0;
        for (var k = 0; k < C0.length; k += 5) await Promise.all(C0.slice(k, k + 5).map(async function (i) { try { var r = await (await fetch(B + '/jira/issue/' + encodeURIComponent(i.key))).json(), x = r && (r.issue || r); if (!x || !Array.isArray(x.attachments)) { bad++; return; } if (!x.attachments.length) L.push(i); } catch (e) { bad++; } }));
        L.sort(function (a, b) { return a.created < b.created ? 1 : -1; });
        return '📎 **첨부 파일이 없는 미해결 JIRA 이슈** — ' + (ns && ns.length ? ns.join(', ') + ' ' : '') + L.length + '건' + (L.length ? '\n\n| 이슈 | 제목 | 담당 | 올린 사람 | 프로젝트 |\n|---|---|---|---|---|\n' + L.slice(0, 25).map(function (i) { return '| ' + [i.key, cut(i.summary, 50), i.assignee || '-', i.reporter || '-', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n미해결 ' + A.length + '건 중 최근 ' + C0.length + '건을 열어 봤습니다' + (bad ? ' (' + bad + '건은 읽지 못했습니다)' : '') + '. 프로젝트 이름을 같이 적으면 그 프로젝트만 봅니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🗣 그 사람에게 물어볼 것 — 내 프로젝트에서 그 사람 몫으로 남은 일
    window._qaAskPerson = async function (q) {
        await ident(); var nm = (namesIn(q) || [])[0], me = (person('') || {}).name || (window.getActiveUserName && window.getActiveUserName()) || '', d = await views(); if (!nm || !d || nm === me) return null; var mine = d.V.filter(function (v) { return (v.ow || {})[me] || v.pm === me; }).map(function (v) { return v.name; });
        var L = await mailsOf('ask:' + nm, null, 21, function (o) { return o.d.indexOf(nm) >= 0 && o.st !== '완료'; }), A = L.filter(function (r) { return r.ps.some(function (p) { return mine.indexOf(p) >= 0; }); }), J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 500), I = J ? J.I.filter(function (i) { return String(i.assignee || '').replace(/\s/g, '').indexOf(nm) >= 0; }) : [], I2 = I.filter(function (i) { return mine.indexOf(J.own(i)) >= 0; });
        return '🗣 **' + nm + ' 님에게 물어볼 만한 것**\n\n**' + (me || '내') + ' 프로젝트에서 이 사람의 할 일로 적힌 메일** 최근 3주 ' + A.length + '건' + (A.length ? '\n' + A.slice(0, 8).map(function (r) { return mline(r, r.d); }).join('\n') : '') + '\n\n**' + (I2.length ? '내 프로젝트에서 이 사람이 맡은 미해결 이슈** ' + I2.length + '건\n' + I2.slice(0, 8).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' — ' + J.own(i); }).join('\n') : '이 사람이 맡은 미해결 이슈** ' + I.length + '건 (내 프로젝트는 아님)' + (I.length ? '\n' + I.slice(0, 6).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' — ' + J.own(i); }).join('\n') : '')) + (L.length > A.length ? '\n\n다른 사람 프로젝트에서 이 사람 할 일로 적힌 메일이 ' + (L.length - A.length) + '건 더 있습니다.' : '') + '\n\n이미 이야기가 끝난 것도 섞여 있을 수 있습니다.' + T0;
    };
    // 📐 고객 사양을 프로젝트끼리 견주기 — 항목은 데이터(묻는 말 → 줄 이름 → 크기로 볼 숫자)
    window.QA_SPEC_FIELDS = window.QA_SPEC_FIELDS || [
        { n: '밝기', ask: /밝기|밝은|밝아|어두운|휘도|니트|nit/i, row: /^Brightness/i, unit: 'nit', max: true },
        { n: '해상도', ask: /해상도|4K|8K|UHD|QHD|FHD|resolution/i, row: /Number of Pixel|Native Resolution/i, px: true },
        { n: '명암비', ask: /명암비|contrast/i, row: /^Contrast/i },
        { n: '전원', ask: /전원|입력\s*전압|소비\s*전력|전력/i, row: /Input voltage|Power (rating|estimation)|^LCD Monitor$|^Light$|^Total$/i },
        { n: '시야각', ask: /시야각/i, row: /Viewing Angle/i }, { n: '색재현율', ask: /색\s*재현|gamut/i, row: /Gamut/i },
        { n: '유리 두께', ask: /유리\s*두께|글라스\s*두께/i, row: /Thickness of Glass/i }, { n: '온도', ask: /동작\s*온도|보관\s*온도|온도\s*(범위|사양)/i, row: /(Operat|Storage)\w*\s*temp/i },
        { n: '응답 속도', ask: /응답\s*(속도|시간)/i, row: /Response Time/i }, { n: 'LED 수명', ask: /수명/i, row: /LED Life|Life/i }];
    function jo(w, a, b) { var c = String(w).replace(/\s*\([^)]*\)$/, '').slice(-1).charCodeAt(0); return w + (c >= 0xAC00 && c <= 0xD7A3 ? ((c - 0xAC00) % 28 ? a : b) : /[lmnrLMNR13678]$/.test(w) ? a : b); }      /* 조사 — 받침 있으면 a */
    function specField(q) { return window.QA_SPEC_FIELDS.filter(function (f) { return f.ask.test(q); })[0] || null; }
    async function specVals(q, ns, f) { var g = await window._qaSourcesFor(q), o = []; (g && g.srcs || []).forEach(function (s) { var n = bare(s.file); if (ns && ns.indexOf(n) < 0) return; var td = (s.open ? window.tabData : s.td) || {}, U = td.briefSpecByUnit || { '': td.briefSpec || [] }; Object.keys(U).forEach(function (u) { (U[u] || []).forEach(function (r) { if (!r) return; var nm = String(r.sub || r.type || r.category || ''), x = String(r.modelA || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (!f.row.test(nm) || !x || x === '-') return; var z = (x.replace(/,(?=\d{3})/g, '').match(/\d+(\.\d+)?/g) || []).map(Number); o.push({ n: n, u: u, r: nm, x: x, v: f.px ? Math.max.apply(null, z.concat([0])) : Math.max.apply(null, z.concat([0])) }); }); }); }); return o; }
    window._qaSpecRank = async function (q) {
        var f = specField(q); if (!f) return null; var d = await views(), L = await specVals('모든 프로젝트 업무', null, f), low = /(낮|작|적|약|어두)/.test(q), want = f.px ? (/4K|UHD|3840/i.test(q) ? 3840 : /QHD|2560/i.test(q) ? 2560 : /FHD|1920/i.test(q) ? 1920 : 0) : 0, G = {}; if (f.n === '전원') return null;
        L.forEach(function (x) { if (want && x.v !== want) return; var k = x.n + '|' + x.x; (G[k] = G[k] || { n: x.n, u: [], x: x.x, v: x.v }).u.push(x.u || '-'); }); var K = Object.keys(G).map(function (k) { return G[k]; }).sort(function (a, b) { return low ? a.v - b.v : b.v - a.v; }), has = {}; L.forEach(function (x) { has[x.n] = 1; }); if (!L.length) return '📐 고객 사양에 ' + jo(f.n, '을', '를') + ' 적은 프로젝트가 없습니다.' + T0;
        var PN = {}; K.forEach(function (x) { PN[x.n] = 1; }); return '📐 **' + (want ? f.n + ' ' + want + ' 급 프로젝트 ' + Object.keys(PN).length + '개' : jo(f.n, '이', '가') + ' 가장 ' + (low ? '낮은' : '높은') + ' 프로젝트는 ' + (K[0] ? K[0].n + ' (' + cut(K[0].x, 40) + ')' : '없습니다')) + '**' + (K.length ? '\n\n| 프로젝트 | 모델 | ' + f.n + ' | PM |\n|---|---|---|---|\n' + K.slice(0, 25).map(function (x) { var v = (d ? d.V : []).filter(function (y) { return y.name === x.n; })[0] || {}; return '| ' + [x.n, x.u.join(', '), cut(x.x, 50), v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n고객 사양에 ' + jo(f.n, '을', '를') + ' 적은 프로젝트 ' + Object.keys(has).length + '개만 견줬습니다(진행 중 ' + (d ? d.V.length : '?') + '개). 나머지는 칸이 비어 있습니다.' + T0;
    };
    window._qaSpecOne = async function (q) {
        var f = specField(q), d = await views(), ns = d ? await projNames(q, d.V) : []; if (!f || !ns.length) return null; var L = await specVals(q, ns, f);
        return '📐 **' + f.n + '** (고객 사양)\n\n' + ns.slice(0, 5).map(function (n) { var A = L.filter(function (x) { return x.n === n; }); return '**' + n + '**\n' + (A.length ? A.map(function (x) { return '- ' + (x.u ? x.u + ' ' : '') + x.r + ': **' + cut(x.x, 110) + '**'; }).join('\n') : '- 고객 사양에 이 항목이 비어 있습니다'); }).join('\n\n') + T0;
    };
    // 🧩 부품 종류(주요자재 구분) — 질문 말 → 구분. 243차
    window.QA_MAT_KINDS = window.QA_MAT_KINDS || [['패널', /패널|\bpanel\b|LCM/i, /^PANEL/i, /^panel$/i], ['컨버터', /컨버터|converter/i, /^CONV/i, /^converter$/i], ['AD 보드', /A\/?D\s*(보드|BD|board)|스케일러/i, /^AD\s*B/i, /^ad board$/i], ['터치 컨트롤러', /터치\s*(컨트롤러|보드|ic)/i, /^TOUCH\s*CTRL/i, /^touch controller$/i], ['터치 센서·유리', /터치|유리|글라스|glass|TSP/i, /^TSP/i, /^touch sensor$/i], ['LED PCBA', /LED\s*(PCBA|보드|바|BAR)/i, /^LED/i, null], ['파워', /파워|power|어댑터|SMPS/i, /^POWER/i, null], ['백라이트', /백라이트|BLU/i, /^BLU/i, null], ['포장', /포장|packing/i, /^PACK/i, null], ['금형', /금형|mold|다이캐스/i, /^(MOLD|DIE)/i, null]];
    function matKind(q) { return window.QA_MAT_KINDS.filter(function (x) { return x[1].test(q); })[0] || null; }
    function matOk(x) { return x && [x.ktkPn, x.description].some(function (v) { return v && !/^[-\s.]*$/.test(String(v)); }); }
    function matUse(s, K) { var td = (s.open ? window.tabData : s.td) || {}, R = []; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (K[2].test(String(x.category || '').trim()) && matOk(x)) R.push({ u: m.unitId || '', c: (/\d{6}/.exec(String(x.ktkPn || '')) || /^\s*(\d{6})/.exec(String(x.description || '')) || [''])[0].trim(), d: String(x.description || x.ktkPn) }); }); }); if (!R.length && K[3]) Object.keys(td.briefSpecByUnit || {}).forEach(function (u) { (td.briefSpecByUnit[u] || []).forEach(function (r) { var v = r && String(r.modelA || '').replace(/<[^>]+>/g, ' ').trim(); if (v && !/^[-\s]*$/.test(v) && K[3].test(String(r.category || '').trim())) R.push({ u: u, c: (/(^|\D)(\d{6})(?!\d)/.exec(v) || [])[2] || '', d: v, sp: 1 }); }); }); return R; }
    function matModel(d) { var s = String(d || '').replace(/\[[^\]]*\]/g, ' ').replace(/^\s*\d{6}[\s_]*/, '').trim(), m = /PBA[^>]*>\s*(?:[A-Z ]+,)?\s*([A-Z0-9\-]{4,})/i.exec(s); return (m ? m[1] : s.split(/[\s,(\n\/]/)[0]).toUpperCase(); }
    // 🤝 이 프로젝트의 ○○ 와 같은 것을 쓰는 다른 프로젝트
    window._qaPartShare = async function (q) {
        var K = matKind(q), d = await views(), n = d && (await projNames(q, d.V))[0], g = n && K && await window._qaSourcesFor('모든 프로젝트 업무'); if (!g || !g.srcs) return null; var me = g.srcs.filter(function (s) { return bare(s.file) === n; })[0]; if (!me) return null; var M = matUse(me, K), U9 = unitsIn(q); if (U9.length) { var M2 = M.filter(function (x) { return U9.indexOf(String(x.u).toUpperCase()) >= 0; }); if (M2.length) M = M2; }
        if (!M.length) return '🧩 **' + n + '** 의 주요자재와 고객 사양에 ' + jo(K[0], '이', '가') + ' 적혀 있지 않아 같은 것을 쓰는 프로젝트를 찾을 수 없습니다.' + T0; var T = {}, none = 0; M.forEach(function (x) { var k = x.c || matModel(x.d); (T[k] = T[k] || { x: x, u: [], same: [], like: [] }).u.push(x.u); });
        g.srcs.forEach(function (s) { if (s === me) return; var R = matUse(s, K); if (!R.length) { none++; return; } Object.keys(T).forEach(function (k) { var t = T[k], mm = matModel(t.x.d), a = R.filter(function (r) { return t.x.c && r.c === t.x.c; }), b = a.length ? [] : R.filter(function (r) { return mm.length >= 5 && matModel(r.d) === mm; }); if (a.length) t.same.push(bare(s.file)); else if (b.length) t.like.push(bare(s.file) + (b[0].c ? ' (' + b[0].c + ')' : '')); }); });
        var KS = Object.keys(T), any = KS.some(function (k) { return T[k].same.length; }); return '🧩 **' + n + ' 와 같은 ' + jo(K[0], '을', '를') + ' 쓰는 프로젝트' + (any ? '' : KS.some(function (k) { return T[k].like.length; }) ? ' — 코드까지 같은 곳은 없고, 이름이 같은 곳은 있습니다' : ' — 없습니다') + '**\n' + KS.map(function (k) { var t = T[k]; return '\n**' + (t.u.filter(Boolean).join('·') || '공통') + '** ' + (t.x.c && String(t.x.d).indexOf(t.x.c) < 0 ? t.x.c + ' ' : '') + cut(t.x.d, 80) + (t.x.c ? '\n- 자재 코드까지 같음: ' + (t.same.join(', ') || '없음') : '\n- 자재 코드가 안 적혀 있어 이름으로만 견줬습니다' + (t.like.length ? '' : ' — 같은 이름도 없음')) + (t.like.length ? '\n- 이름은 같고 코드가 다름: ' + t.like.join(', ') : ''); }).join('\n') + '\n\n' + jo(K[0], '이', '가') + ' 적혀 있지 않은 프로젝트 ' + none + '개는 견주지 못했습니다.' + T0;
    };
    // 🕳 ○○ 가 안 정해진(안 적힌) 프로젝트 · 한 프로젝트의 빈 주요자재 구분
    function pmIn(q) { var n = namesIn(q)[0]; if (n) return n; return /(내|나의|제)\s*(거|것|꺼|프로젝트|담당)/.test(q) ? (person('') || {}).name || '' : ''; }
    window._qaPartBlank = async function (q) {
        var d = await views(), g = await window._qaSourcesFor('모든 프로젝트 업무'); if (!d || !g || !g.srcs) return null; var ns = await projNames(q, d.V), K = matKind(q), C = window.MATERIAL_FIXED_CATEGORIES || [];
        if (ns.length) return ns.slice(0, 4).map(function (n) { var s = g.srcs.filter(function (x) { return bare(x.file) === n; })[0], td = s && ((s.open ? window.tabData : s.td) || {}), P9 = (td && td.projectModels) || []; return '🕳 **' + n + '** 주요자재에서 비어 있는 구분' + (P9.length ? '\n' + P9.map(function (m) { var has = C.filter(function (c) { return (m.materials || []).some(function (x) { return String(x.category || '').trim() === c && matOk(x); }); }), no = C.filter(function (c) { return has.indexOf(c) < 0 && c !== 'ETC'; }); return '- **' + (m.unitId || m['KTK모델명'] || '모델') + '**: ' + (has.length ? '빈 것 ' + no.length + '개 — ' + (no.join(', ') || '없음') + ' · 적힌 것 ' + has.join(', ') : '**하나도 안 적혀 있습니다** (' + no.length + '개 구분 모두)'); }).join('\n') : '\n- 모델 카드가 없습니다'); }).join('\n\n') + '\n\n그 제품에 원래 없는 부품(예: 터치 없는 모델의 터치)도 빈 것으로 나옵니다.' + T0;
        if (!K) return null; var A = [], Z = 0; g.srcs.forEach(function (s) { var n = bare(s.file); if (matUse(s, K).length) { Z++; return; } var v = d.V.filter(function (x) { return x.name === n; })[0] || {}; A.push({ n: n, pm: v.pm || '-', nx: v.name ? nextTx(v) : '-', dl: v.dleft == null ? 1e9 : v.dleft, any: ((((s.open ? window.tabData : s.td) || {}).projectModels) || []).some(function (m) { return (m.materials || []).some(matOk); }) }); }); var own6 = pmIn(q), z6 = own6 ? ' (' + own6 + ' PM 것만)' : ''; if (own6) A = A.filter(function (x) { return x.pm === own6; }); A.sort(function (a, b) { return b.any - a.any || a.dl - b.dl; }); var only = A.filter(function (x) { return x.any; });
        return '🕳 **' + jo(K[0], '이', '가') + ' 안 적힌 프로젝트 ' + A.length + '개**' + z6 + ' — 진행 중 ' + g.srcs.length + '개 중 (적힌 것 ' + Z + '개)\n- 다른 주요자재는 적었는데 ' + K[0] + '만 빠진 곳 **' + only.length + '개**, 주요자재가 통째로 빈 곳 ' + (A.length - only.length) + '개\n\n| 프로젝트 | 지금·다음 단계 | PM | 다른 자재 |\n|---|---|---|---|\n' + A.slice(0, 30).map(function (x) { return '| ' + [x.n, x.nx, x.pm, x.any ? '적혀 있음' : '없음'].map(cell).join(' | ') + ' |'; }).join('\n') + (A.length > 30 ? '\n\n외 ' + (A.length - 30) + '개' : '') + '\n\n앱에 안 적힌 것이지, 실제로 안 정해졌는지는 알 수 없습니다. 원래 ' + jo(K[0], '이', '가') + ' 없는 제품일 수도 있습니다.' + T0;
    };
    // 🕳 고객 사양에서 그 항목(휘도·해상도…)이 빈 프로젝트
    window._qaSpecBlank = async function (q) {
        var f = specField(q), d = await views(), g = f && await window._qaSourcesFor('모든 프로젝트 업무'); if (!d || !g) return null; var L = await specVals('모든 프로젝트 업무', null, f), H = {}, A = [], whole = 0; L.forEach(function (x) { (H[x.n] = H[x.n] || {})[x.u] = 1; });
        g.srcs.forEach(function (s) { var n = bare(s.file), td = (s.open ? window.tabData : s.td) || {}, U = td.briefSpecByUnit || { '': td.briefSpec || [] }, us = Object.keys(U).filter(function (u) { return (U[u] || []).filter(function (r) { var x = String((r || {}).modelA || '').replace(/<[^>]+>/g, ' ').trim(); return x && x !== '-' && !/^ESD/i.test(String(r.sub || r.type || '')); }).length > 2; }); if (!us.length) { whole++; return; } var no = us.filter(function (u) { return !(H[n] || {})[u]; }), v = d.V.filter(function (x) { return x.name === n; })[0] || {}; if (no.length && (!pmIn(q) || v.pm === pmIn(q))) A.push([n, no.map(function (u) { return u || '-'; }).join(', '), v.name ? nextTx(v) : '-', v.pm || '-']); });
        return '🕳 **고객 사양은 적었는데 ' + jo(f.n, '이', '가') + ' 빈 프로젝트 ' + A.length + '개**' + (A.length ? '\n\n| 프로젝트 | 빈 모델 | 지금·다음 단계 | PM |\n|---|---|---|---|\n' + A.map(function (x) { return '| ' + x.map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n- ' + jo(f.n, '을', '를') + ' 적은 프로젝트 ' + Object.keys(H).length + '개\n- 고객 사양이 통째로 빈 프로젝트 ' + whole + '개 (보려면 "고객 사양 비어 있는 프로젝트")' + T0;
    };
    // 📔 일일 노트를 많이(적게) 쓴 사람 — 파일이 있는 날만 센다
    window._qaNoteRank = async function (q) {
        await ident(); var w = /주|달|월|오늘|어제|분기|올해/.test(q) ? week(q) : week('이번 달'), a = w[0], b = Math.min(w[1], t00() + DAY - 1), M = {}, seen = {}; for (var t = a; t <= b; t += DAY) { var ym = ymd(t + 36e5).slice(0, 7); if (seen[ym]) continue; seen[ym] = 1; var by = await window.dailyLoadMonth(ym + '-01') || {}; Object.keys(by).forEach(function (k) { M[k.toLowerCase()] = Object.assign(M[k.toLowerCase()] || {}, by[k]); }); }
        var R = roster(), my = R.filter(function (r) { return r.me || String(r.key || '').toLowerCase() === meKey(); })[0] || {}, low = /(적게|안\s*쓴|덜)/.test(q), A = R.filter(function (r) { return r.active !== false && r.key && (!my.team || r.team === my.team); }).map(function (r) { var D = Object.keys(M[String(r.key).toLowerCase()] || {}).filter(function (x) { return x >= ymd(a + 36e5) && x <= ymd(b); }).sort(); return { n: r.name, d: D }; }).sort(function (x, y) { return low ? x.d.length - y.d.length : y.d.length - x.d.length; }); if (!A.length) return null;
        var wd = 0; for (var t2 = a; t2 <= b; t2 += DAY) { var dd = ymd(t2 + 36e5), g0 = new Date(t2 + 36e5).getDay(); if (g0 && g0 !== 6 && !(window.isHoliday && window.isHoliday(dd))) wd++; } var top = A.filter(function (x) { return x.d.length === A[0].d.length; });
        return '📔 **' + w[2] + ' 일일 노트를 가장 ' + (low ? '적게' : '많이') + ' 쓴 사람: ' + (A[0].d.length || low ? top.slice(0, 6).map(function (x) { return x.n; }).join(', ') + ' (' + A[0].d.length + '일)' : '아무도 안 썼습니다') + '** — ' + (my.team || '명단') + ' · 근무일 ' + wd + '일\n\n| 이름 | 쓴 날 | 마지막 |\n|---|---|---|\n' + A.map(function (x) { return '| ' + [x.n, x.d.length + '일', x.d.length ? x.d[x.d.length - 1].slice(5) : '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n휴가·출장은 빼지 못했습니다.' + T0;
    };
    // 🆕 이 기간 메일에 처음 나온 6자리 자재 코드
    window._qaNewCodes = async function (q) {
        var w = /주|달|월|오늘|어제/.test(q) ? week(q) : week('이번 주'), d = await views(), ns = d ? await projNames(q, d.V) : [], L = await mailsOf('codes', null, 800, function (o) { return /(^|\D)\d{6}(?!\d)/.test(o.sj + ' ' + o.raw) ? 1 : 0; }), F = {}, ymdLike = function (c) { var m = +c.slice(2, 4), x = +c.slice(4); return /^2[0-9]/.test(c) && m >= 1 && m <= 12 && x >= 1 && x <= 31; };
        L.slice().reverse().forEach(function (r) { var tx = r.sj + '\n' + r.c + '\n' + r.d + '\n' + r.b, re = /(^|[^\d.,#$\-])([1-9]\d{5})(?![\d.,\-]\d|\d)(?!\s*(대|원|개|ea|pcs|krw|usd|vnd))/gi, m, sn = {}; while ((m = re.exec(tx))) { var c = m[2]; if (sn[c] || ymdLike(c) || (/^\[결재\]/.test(r.n) && r.n.indexOf(c) < 0 && r.sj.indexOf(c) < 0 && /^22/.test(c))) continue; sn[c] = 1; if (!F[c]) F[c] = { c: c, r: r, n: '' }; var nm = new RegExp(c + '\\s*[_\\]:)]\\s*([A-Z][^\\n]{5,60})').exec(tx); if (!F[c].n && nm) F[c].n = nm[1].split(/[)\]]\s|,\s/)[0]; } });
        var g8 = await window._qaSourcesFor('모든 프로젝트 업무'), NM = {}; (g8 && g8.srcs || []).forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}; Object.keys(td.bomByUnit || {}).forEach(function (u) { (((td.bomByUnit[u] || {}).rows) || []).forEach(function (r) { if (r && r.IDNRK && r.OJTXP) NM[String(r.IDNRK)] = NM[String(r.IDNRK)] || r.OJTXP; }); }); (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { var c = (/\d{6}/.exec(String(x.ktkPn || '')) || [])[0]; if (c && x.description) NM[c] = NM[c] || x.description; }); }); });
        var N = Object.keys(F).map(function (k) { if (NM[k]) F[k].n = NM[k]; return F[k]; }).filter(function (x) { return x.r.t >= w[0] && x.r.t <= w[1] && (!ns.length || x.r.ps.some(function (p) { return ns.indexOf(bare(p)) >= 0; })); }).sort(function (a, b) { return b.r.t - a.r.t; });
        return '🆕 **' + w[2] + ' 메일에 처음 나온 자재 코드 ' + N.length + '개**' + (N.length ? '\n\n| 코드 | 이름 | 처음 나온 메일 | 날짜 | 프로젝트 |\n|---|---|---|---|---|\n' + N.slice(0, 30).map(function (x) { return '| ' + [x.c, cut(x.n || '-', 44), cut(x.r.n, 40), md(x.r.t), x.r.ps[0] + (x.r.ps.length > 1 ? ' 외 ' + (x.r.ps.length - 1) : '')].map(cell).join(' | ') + ' |'; }).join('\n') + (N.length > 30 ? '\n\n외 ' + (N.length - 30) + '개' : '') : '') + '\n\n이름은 앱에 저장된 BOM·주요자재에 같은 코드가 있을 때만 나옵니다. 앱에 있는 메일의 제목과 요약에서 6자리 숫자를 골랐습니다(날짜·수량처럼 보이는 것은 뺌). 자재가 아닌 번호가 섞일 수 있고, SAP 에 새로 등록된 날과는 다릅니다.' + T0;
    };
    // 🔒 메일에 적힌 카드번호 16자리는 가운데를 가린다 — 법인카드 전표 메일이 그대로 답에 나왔다(243차 실측)
    window._qaMaskCard = function (t) { return String(t || '').replace(/(^|[^\d])(\d{4})([ \-])\d{4}\3\d{4}\3(\d{4})(?!\d)/g, '$1$2$3****$3****$3$4'); };
    // 🎯 프로젝트(또는 팀원)의 이슈 카드 — 내 카드 + 팀원 카드(읽기만)
    window._qaCardsOf = async function (q) {
        await ident(); if (!window.wbSummaries) return null; var d = await views(), ns = d ? await projNames(q, d.V) : [], nm = namesIn(q)[0] || '', R = roster(), me9 = meKey(), my = R.filter(function (r) { return r.me || String(r.key || '').toLowerCase() === me9; })[0] || {}, P9 = R.filter(function (r) { return r.active !== false && r.key && (nm ? r.name === nm : (!my.team || r.team === my.team)); }), A = [], bad = []; if (nm && !P9.length) return '🎯 **' + nm + '** 님은 일일 노트 명단에 계정이 없어 이슈 카드를 찾을 수 없습니다.' + T0;
        for (var i = 0; i < P9.length; i++) { var mine = String(P9[i].key).toLowerCase() === me9, r; try { r = await window.wbSummaries(undefined, mine ? '' : P9[i].key); } catch (e) { r = { error: 1 }; } if (r && r.error) { bad.push(P9[i].name); continue; } ((r || {}).rows || []).forEach(function (x) { if (x.autoKey) return; if (ns.length && !(x.projs || []).some(function (p) { return ns.indexOf(bare(p)) >= 0; })) return; A.push({ w: P9[i].name, x: x }); }); }
        var wS = /막힌|막힘/.test(q) ? '막힘' : /결정|요청/.test(q) ? '대기' : /해결(된|한)/.test(q) ? '해결' : /진행\s*중/.test(q) ? '진행' : '', aN = A.length; if (wS) A = A.filter(function (a) { return a.x.status === wS; }); var O = { '막힘': 0, '대기': 1, '진행': 2, '해결': 3 }, LB = { '대기': '결정·요청', '진행': '진행 중' }; A.sort(function (a, b) { return (O[a.x.status] == null ? 9 : O[a.x.status]) - (O[b.x.status] == null ? 9 : O[b.x.status]); });
        return '🎯 **' + (nm ? nm + ' 님이 만든 ' : '') + (ns.length ? ns.join(', ') + ' ' : '') + '이슈 카드 ' + (wS ? '중 ' + (LB[wS] || wS) + '인 것 ' + A.length + '장** (모두 ' + aN + '장)' : A.length + '장**') + (A.length ? '\n\n| 상태 | 카드 | ' + (nm ? '' : '만든 사람 | ') + '업무 | 프로젝트 | 기한 |\n|---|---|' + (nm ? '' : '---|') + '---|---|---|\n' + A.slice(0, 25).map(function (a) { var x = a.x; return '| ' + [(LB[x.status] || x.status) + (x.statusDays ? ' ' + x.statusDays + '일째' : ''), cut(x.title, 50)].concat(nm ? [] : [a.w], [x.count + '건' + (x.blocked ? ' (막힌 것 ' + x.blocked + ')' : ''), (x.projs || []).slice(0, 2).map(bare).join(', ') + ((x.projs || []).length > 2 ? ' 외 ' + (x.projs.length - 2) : '') || '-', x.due || '-']).map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n' + (wS && aN ? '그 상태인 카드는 없습니다.' : nm ? '아직 만든 카드가 없습니다.' : '내 카드와 팀원 카드에 이 프로젝트가 걸린 것이 없습니다. 이슈 카드 화면에서 새로 만들 수 있습니다.')) + (bad.length ? '\n\n읽지 못한 사람: ' + bad.join(', ') : '') + T0;
    };
    // 🏁 여러 프로젝트(고객사 하나)의 양산일 나란히 — 간트 날짜와 최근 메일에 적힌 말
    window._qaMpSide = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (ns.length < 2) { var tk = (String(q).match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).map(function (x) { return x.toUpperCase(); }); ns = d.V.filter(function (v) { return tk.some(function (t) { return (' ' + v.name.toUpperCase().replace(/[_\s.,()>]+/g, ' ') + ' ').indexOf(' ' + t + ' ') >= 0; }); }).map(function (v) { return v.name; }); } if (ns.length < 2) return null; var M = []; try { M = await mpMails(); } catch (e) { M = []; }
        var L = ns.slice(0, 15).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0], m = v && mpAt(v), r = M.filter(function (x) { return x.ps.indexOf(n) >= 0; })[0]; return { v: v, n: n, m: m, r: r }; }).sort(function (a, b) { return (a.m ? a.m.at : 9e15) - (b.m ? b.m.at : 9e15); }), same = L.filter(function (x) { return x.m; }).map(function (x) { return ymd(x.m.at + 36e5); }), all1 = same.length > 1 && same.every(function (x) { return x === same[0]; });
        return '🏁 **양산일 나란히 보기** — ' + L.length + '개\n\n| 프로젝트 | 간트 양산일 | 남은 날 | 메일에 나온 양산 | PM |\n|---|---|---|---|---|\n' + L.map(function (x) { var dl = x.m ? Math.round((x.m.at - t00()) / DAY) : null; return '| ' + [x.n, x.m ? ymd(x.m.at + 36e5) : '안 적힘', dl == null ? '-' : dl >= 0 ? dl + '일' : '지남', x.r ? x.r.y + '년 ' + x.r.mo + '월 (' + md(x.r.t) + ' ' + cut(x.r.n, 26) + ')' : '-', (x.v || {}).pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (all1 ? '\n\n⚠️ 간트 양산일이 모두 같습니다. 처음 깔린 날짜를 그대로 둔 것일 수 있으니 확인해 주세요.' : '') + T0;
    };
    // 📦 포장 자재 — 저장된 BOM 의 포장 그룹 + 주요자재 + 최근 포장 메일
    window._qaPackMat = async function (q) {
        var d = await views(), n = d && (await projNames(q, d.V))[0], g = n && await window._qaSourcesFor('모든 프로젝트 업무'), s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0]; if (!s) return null; var td = (s.open ? window.tabData : s.td) || {}, B9 = td.bomByUnit || {}, U9 = unitsIn(q), out = [], RX = /포장|PACK|CUSHION|PALLET|BOX|쿠션|박스|팔레트/i, hasB = 0;
        Object.keys(B9).forEach(function (u) { if (U9.length && U9.indexOf(String(u).toUpperCase()) < 0) return; var R = ((B9[u] || {}).rows) || []; if (!R.length) return; hasB++; var L = [], sn = {}; R.forEach(function (r) { if (!r || !r.IDNRK || !/포장|PACK/i.test(String(r.WGBEZ60 || ''))) return; if (sn[r.IDNRK]) { sn[r.IDNRK].q += parseFloat(r.MENGE) || 0; return; } L.push(sn[r.IDNRK] = { c: r.IDNRK, d: r.OJTXP || '', g: r.WGBEZ60 || '', q: parseFloat(r.MENGE) || 0 }); }); out.push('**' + (u || 'BOM') + '** ' + L.length + '종' + (L.length ? '\n\n| 코드 | 내역 | 종류 | 수량 |\n|---|---|---|---|\n' + L.slice(0, 30).map(function (x) { return '| ' + [x.c, cut(x.d, 50), cut(String(x.g).split('/').pop(), 18), +x.q.toFixed(3)].map(cell).join(' | ') + ' |'; }).join('\n') : ' — BOM 에 포장 그룹 자재가 없습니다')); });
        var P8 = []; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (/^PACK/i.test(String(x.category || '')) && matOk(x)) P8.push('- ' + (m.unitId || '') + ' ' + [x.ktkPn, x.description].filter(Boolean).join(' · ')); }); }); var L3 = await mailsOf('packmat', [n], 90, function (o) { return RX.test(o.n + ' ' + o.sj) ? 1 : 0; });
        return '📦 **' + n + ' 포장 자재**\n\n' + (hasB ? out.join('\n\n') : '이 프로젝트의 BOM 이 앱에 저장돼 있지 않아 목록을 만들 수 없습니다.') + (P8.length ? '\n\n**주요자재에 적힌 포장**\n' + P8.join('\n') : '') + (L3.length ? '\n\n**최근 포장 메일** ' + L3.length + '건\n' + L3.slice(0, 4).map(function (r) { return mline(r, r.c); }).join('\n') : '') + T0;
    };
    // 👋 이 기간에 처음 메일이 온 사람
    window._qaNewPeople = async function (q) {
        var w = week(q), d = await views(), ns = d ? await projNames(q, d.V) : [], L = await mailsOf('senders', null, 800, function (o) { return /@/.test(o.se) ? 1 : 0; }), F = {}, old = 0; L.slice().reverse().forEach(function (r) { var e = (/([a-z0-9._%+\-]+@[a-z0-9.\-]+)/i.exec(r.se) || [])[1]; if (!e) return; e = e.toLowerCase(); if (!F[e]) F[e] = { e: e, n: r.se.replace(/\s*<.*$/, '').replace(/["<>]/g, '').trim() || e, r: r, k: 0 }; F[e].k++; if (!old || r.t < old) old = r.t; });
        var N = Object.keys(F).map(function (k) { return F[k]; }).filter(function (x) { return x.r.t >= w[0] && x.r.t <= w[1] && (!ns.length || x.r.ps.some(function (p) { return ns.indexOf(bare(p)) >= 0; })); }).sort(function (a, b) { return /kortek/.test(a.e) - /kortek/.test(b.e) || b.r.t - a.r.t; }), ex = N.filter(function (x) { return !/kortek/.test(x.e); }).length;
        return '👋 **' + w[2] + ' 처음 메일이 온 사람 ' + N.length + '명** (회사 밖 ' + ex + '명)' + (N.length ? '\n\n| 이름 | 주소 | 처음 온 날 | 무슨 일 | 프로젝트 |\n|---|---|---|---|---|\n' + N.slice(0, 25).map(function (x) { return '| ' + [cut(x.n, 26), x.e, md(x.r.t), cut(x.r.n, 40), x.r.ps[0]].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n앱에 들어온 메일(' + (old ? ymd(old + 36e5) + ' 부터' : '-') + ')만 본 것이라, 그 전에 연락했던 사람도 나올 수 있습니다.' + T0;
    };
    // 📋 나한테 온 결재 — 결재함 + 대기함
    window._qaMyApprIn = async function (q) {
        var w = /주|달|월|오늘|어제/.test(q) ? week(q) : week('이번 주'), U = {}, bad = null, ok = 0, cnt = {}, bx = [['todo', '지금 내 차례'], ['approve', '결재함'], ['todoreception', '수신 대기'], ['todoviewer', '참조·열람 대기']]; for (var i = 0; i < bx.length; i++) { var r = await window._qaRunTool('gw_approval_box', { box: bx[i][0], limit: 50 }); if (!r || !r.ok) { bad = r; continue; } ok++; ((r.data && r.data.docs) || []).forEach(function (x) { var t = +new Date(x.draftedAt); if (!(t >= w[0] && t <= w[1]) && bx[i][0] !== 'todo') return; if (U[x.id]) return; U[x.id] = { x: x, b: bx[i][1] }; cnt[bx[i][1]] = (cnt[bx[i][1]] || 0) + 1; }); } if (!ok) return toolErr(bad);
        var L = Object.keys(U).map(function (k) { return U[k]; }).sort(function (a, b) { return (b.b === '지금 내 차례') - (a.b === '지금 내 차례') || (a.x.draftedAt < b.x.draftedAt ? 1 : -1); }); return '📋 **나한테 온 결재 — ' + w[2] + ' ' + L.length + '건**\n- 지금 내가 결재할 것 **' + (cnt['지금 내 차례'] || 0) + '건**' + Object.keys(cnt).filter(function (k) { return k !== '지금 내 차례'; }).map(function (k) { return ' · ' + k + ' ' + cnt[k]; }).join('') + (L.length ? '\n\n| 어디 | 올린 날 | 제목 | 기안 | 상태 |\n|---|---|---|---|---|\n' + L.slice(0, 25).map(function (o) { var x = o.x; return '| ' + [o.b, String(x.draftedAt || '').slice(5, 10), cut(x.title, 55), x.drafterName || '-', x.status || x.apprStatus || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n문서함마다 최근 50건까지 봤습니다. 지금 내 차례인 것은 올린 날과 상관없이 모두 셉니다.\n\n_(그룹웨어에서 지금 읽음 — AI 호출 0회)_';
    };
    // ✉️ 고객 요청인데 같은 제목으로 우리가 보낸 것이 그 뒤로 없는 것
    window._qaCustNoReply = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; ns = ns.slice(0, 4); var nz = function (s) { var x = String(s || ''), p; do { p = x; x = x.replace(/^\s*(\[[^\]]{1,12}\]\s*)?(re|fw|fwd|답장|회신|전달)\s*[:：]\s*/i, ''); } while (x !== p); return x.replace(/\s+/g, ' ').trim().toLowerCase(); }, SUP = /boe|csot|auo|innolux|inx\b|hideep|shirun|ul\.com|sgs|intertek|daum|naver|gmail/i, L = await mailsOf('custnr', ns, 60, function (o) { return o.se ? 1 : 0; }), dm = function (r) { return ((/@([a-z0-9.\-]+)/i.exec(r.se) || [])[1] || '').toLowerCase(); };
        var IN = L.filter(function (r) { return /kortek/.test(dm(r)); }), A = L.filter(function (r) { var m = dm(r); return m && !/kortek/.test(m) && !SUP.test(m) && /요청|문의|필요|확인\s*(바|부탁)|질문|원함|희망|검토|추가/.test(r.c + r.d) && !/승인(함|을\s*통보|했|하였)|통보함/.test(r.c); }), O = [], sn = {}; A.forEach(function (r) { var k = nz(r.sj); if (!k || sn[k]) return; sn[k] = 1; var a = IN.filter(function (x) { return nz(x.sj) === k && x.t >= r.t; }); if (!a.length) O.push(r); });
        return '✉️ **' + ns.join(', ') + ' — 고객 요청 중 우리가 답한 메일이 안 보이는 것 ' + O.length + '건** (최근 60일, 요청 제목 ' + Object.keys(sn).length + '개 중)' + (O.length ? '\n' + O.slice(0, 12).map(function (r) { return mline(r, r.se.replace(/\s*<.*$/, '').replace(/"/g, '') + ' — ' + (r.c || r.d)); }).join('\n') + (O.length > 12 ? '\n- 외 ' + (O.length - 12) + '건' : '') : '') + '\n\n같은 제목으로 그날 이후 우리 쪽이 보낸 메일이 앱에 있는지만 봤습니다. 제목을 바꿔 답했거나 전화로 답했으면 여기 나올 수 있습니다.' + T0;
    };
    // 🔩 저장된 BOM 요약 — 제조사별 · 비싼 부품 · 종류별(커넥터·저항…)
    window.QA_BOM_KINDS = window.QA_BOM_KINDS || [['커넥터', /커넥터|connector/i, /CONNECTOR|JACK|^CON>/i], ['저항', /저항|resistor/i, /RESISTOR/i], ['콘덴서', /콘덴서|캐패시터|커패시터|capacitor/i, /CAPACITOR|CONDENSER|\/CAP/i], ['코일', /코일|인덕터|inductor/i, /COIL|INDUCTOR|BEAD/i], ['다이오드', /다이오드|diode/i, /DIODE/i], ['IC', /(^|[^A-Z])IC([^A-Z]|$)|반도체/i, /(^|\/)IC/i], ['하네스', /하네스|케이블|harness|cable/i, /HARNESS|CABLE/i], ['나사', /나사|스크류|screw|볼트/i, /SCREW|BOLT/i]];
    function cntIn(q) { var m = /(\d{1,2}|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(개|가지|종)/.exec(q); return m ? ({ 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 }[m[1]] || +m[1]) : 0; }
    function bomKind(q) { return window.QA_BOM_KINDS.filter(function (x) { return x[1].test(q); })[0] || null; }
    window._qaBomStat = async function (q) {
        var d = await views(), n = d && (await projNames(q, d.V))[0], g = n && await window._qaSourcesFor('모든 프로젝트 업무'), s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0]; if (!s) return null; var B9 = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}, U9 = unitsIn(q), K = bomKind(q), mk = /제조사|메이커|maker/i.test(q), us = Object.keys(B9).filter(function (u) { return ((B9[u] || {}).rows || []).length && (!U9.length || U9.indexOf(String(u).toUpperCase()) >= 0); });
        if (!us.length) return '🔩 **' + n + (U9.length ? ' ' + U9.join('·') : '') + '** 의 BOM 이 앱에 저장돼 있지 않아 부품을 셀 수 없습니다. BOM 화면에서 SAP 조회로 받아 두면 답할 수 있습니다.' + T0; var won = function (v) { return v >= 100 ? Math.round(v).toLocaleString('en-US') : +v.toFixed(2) + ''; }, nm = function (r) { return String(r.OJTXP || '').replace(/=$/, '') + (/=$/.test(String(r.OJTXP || '')) ? r.ZTEXT || '' : ''); };
        return '🔩 **' + n + ' BOM — ' + (mk ? '제조사별 부품 종류' : K ? K[0] : '단가가 비싼 부품') + '**\n\n' + us.map(function (u) { var R = B9[u].rows || [], U = {}, all = 0, T9 = mkTok(q).filter(function (t) { return mkSq(n).indexOf(t) < 0 && R.some(function (r) { return mkOf(r, [t]); }); }); R.forEach(function (r, i) { if (!r || !r.IDNRK || (T9.length && !mkOf(r, T9))) return; if (K && !K[2].test(String(r.WGBEZ60 || '')) && !(K[0] === '나사' && /^(SCREW|BOLT)/i.test(String(r.OJTXP || ''))) && !(K[0] === '커넥터' && /^(CON|JACK)/i.test(String(r.OJTXP || '')))) return; var nx = R[i + 1], o = U[r.IDNRK]; if (!o) { o = U[r.IDNRK] = { r: r, q: 0, asm: !!(nx && nx._level > r._level) }; all++; } o.q += parseFloat(String(r.MENGE || '').replace(/,/g, '')) || 0; }); var L = Object.keys(U).map(function (k) { return U[k]; });
            if (mk) { var M = {}, no = 0; L.forEach(function (o) { var m = String(o.r.MFRPN || '').trim().toUpperCase(); if (!m) { no++; return; } (M[m] = M[m] || []).push(o); }); var KS = Object.keys(M).sort(function (a, b) { return M[b].length - M[a].length || (a < b ? -1 : 1); }); return '**' + u + '** — 부품 ' + all + '종, 제조사 ' + KS.length + '곳 (제조사가 안 적힌 것 ' + no + '종)\n\n| 제조사 | 종류 수 | 예 |\n|---|---|---|\n' + KS.slice(0, us.length > 1 ? 12 : 25).map(function (k) { return '| ' + [k, M[k].length + '종', M[k].slice(0, 2).map(function (o) { return cut(nm(o.r), 30); }).join(' / ')].map(cell).join(' | ') + ' |'; }).join('\n') + (KS.length > (us.length > 1 ? 12 : 25) ? '\n\n외 ' + (KS.length - (us.length > 1 ? 12 : 25)) + '곳' : ''); }
            if (K) return '**' + u + '** ' + L.length + '종' + (L.length ? ', 모두 ' + +L.reduce(function (a, o) { return a + o.q; }, 0).toFixed(3) + '개' : '') + (L.length ? '\n\n| 코드 | 내역 | 제조사 | 수량 | 설치 위치 |\n|---|---|---|---|---|\n' + L.slice(0, 30).map(function (o) { return '| ' + [o.r.IDNRK, cut(nm(o.r), 50), cut(o.r.MFRPN || '-', 18), +o.q.toFixed(3), cut(o.r.EBORT || '-', 24)].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 30 ? '\n\n외 ' + (L.length - 30) + '종' : '') : '');
            var P9 = L.filter(function (o) { return !o.asm && unitPrice(o.r) > 0; }).sort(function (a, b) { return unitPrice(b.r) - unitPrice(a.r); }), z = L.filter(function (o) { return !o.asm && !(unitPrice(o.r) > 0); }).length; return '**' + u + '** — 가장 비싼 것은 **' + (P9[0] ? P9[0].r.IDNRK + ' ' + cut(nm(P9[0].r), 50) + ' (' + won(unitPrice(P9[0].r)) + '원)' : '단가 없음') + '**' + (P9.length ? '\n\n| 코드 | 내역 | 단가(원) | 수량 | 제조사 |\n|---|---|---|---|---|\n' + P9.slice(0, cntIn(q) || 10).map(function (o) { return '| ' + [o.r.IDNRK, cut(nm(o.r), 46), won(unitPrice(o.r)), +o.q.toFixed(3), cut(o.r.MFRPN || '-', 18)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + (z ? '\n\n단가가 없는 부품 ' + z + '종은 순위에서 빠졌습니다.' : ''); }).join('\n\n') + '\n\n앱에 저장된 BOM 을 센 것입니다.' + (mk || K ? '' : ' 하위 부품이 있는 조립품은 빼고 낱개 부품만 줄 세웠고, 단가는 SAP 표준가격입니다.') + T0;
    };
    // 💤 그 사람이 PM 인 프로젝트 중 최근 움직임이 없는 것
    window._qaIdleProj = async function (q) {
        var d = await views(); if (!d) return null; await ident(); var nm = namesIn(q)[0] || (person('') || {}).name || (window.getActiveUserName && window.getActiveUserName()) || '', all = /우리\s*팀|전체/.test(q), s = await scan('qa:stale', function (c) { var t = 0; (c.rows || []).forEach(function (r) { if (r && r._mailRaw) t = Math.max(t, mailTs(r, c.ci)); }); return { project: bare(c.project), t: t }; }), M = {}; s.list.forEach(function (x) { M[x.project] = x.t; });
        var V = d.V.filter(function (v) { return all || v.pm === nm; }).map(function (v) { return { v: v, t: M[v.name] || 0 }; }).sort(function (a, b) { return a.t - b.t; }); if (!V.length) return '💤 **' + nm + '** 님이 PM 인 진행 중 프로젝트가 없습니다.' + T0; var I = V.filter(function (x) { return x.t < t00() - 14 * DAY; });
        return '💤 **' + (all ? '우리 팀' : nm + ' 님') + ' 프로젝트 ' + V.length + '개 중 2주 넘게 움직임이 없는 것 ' + I.length + '개**' + (I.length ? '\n\n| 프로젝트 | 마지막 메일 | 지금·다음 단계 |\n|---|---|---|\n' + I.slice(0, 25).map(function (x) { return '| ' + [x.v.name, x.t ? md(x.t) + ' (' + Math.round((t00() - x.t) / DAY) + '일 전)' : '한 번도 없음', nextTx(x.v)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + (V.length > I.length ? '\n\n움직이는 것: ' + V.filter(function (x) { return I.indexOf(x) < 0; }).reverse().slice(0, 8).map(function (x) { return x.v.name + ' ' + md(x.t); }).join(' · ') : '') + '\n\n간트에 들어온 메일의 날짜로만 봤습니다. 메일이 없어도 일은 하고 있을 수 있습니다.' + T0;
    };
    // 🏆 이 기간에 끝낸 큰 일 — 실적이 적힌 단계 · 해결한 크리티컬/메이저 이슈 · 해결한 이슈 카드
    window._qaBigDone = async function (q) {
        var w = week(q), d = await views(), g = await window._qaSourcesFor('모든 프로젝트 업무'), MS = window.DOC_MILESTONES || [], S9 = []; if (!d || !g) return null; var nm = namesIn(q)[0] || ''; g.srcs.forEach(function (s) { var n = bare(s.file), v = d.V.filter(function (x) { return x.name === n; })[0] || {}; if (nm && v.pm !== nm) return; var o = ((((s.open ? window.tabData : s.td) || {}).summary) || {}).milestones || {}; Object.keys(o).forEach(function (k) { var t = Date.parse(String((o[k] || {}).actualDate || '').slice(0, 10) + 'T00:00:00'); if (t >= w[0] && t <= w[1]) S9.push({ t: t, n: n, k: k, pm: v.pm || '-' }); }); });
        S9.sort(function (a, b) { return b.t - a.t; }); var J = null; try { J = await teamJira('AND resolutiondate >= "' + ymd(w[0] + 36e5) + '" AND resolutiondate <= "' + ymd(Math.min(w[1], t00()) + DAY + 36e5) + '" ORDER BY resolutiondate DESC', 300); } catch (e) { J = null; } var I = J ? J.I.filter(function (i) { return !nm || i.assignee === nm; }) : [], C = I.filter(isCrit);
        return '🏆 **' + (nm ? nm + ' 님이 ' : '') + w[2] + '에 끝낸 큰 일**\n\n**끝난 개발 단계** ' + S9.length + '개' + (S9.length ? '\n' + S9.slice(0, 15).map(function (x) { return '- ' + md(x.t) + ' **' + x.n + '** ' + x.k + ' (PM ' + x.pm + ')'; }).join('\n') : ' — 개요의 마일스톤에 실적 날짜가 적힌 것이 없습니다') + (J ? '\n\n**해결한 JIRA 이슈** ' + I.length + '건, 그중 크리티컬 ' + C.length + '건' + ((C.length ? C : I).length ? '\n' + (C.length ? C : I).slice(0, 10).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 70) + ' — ' + (i.assignee || '-') + ' · ' + J.own(i); }).join('\n') : '') : '\n\nJIRA 는 확인하지 못했습니다.') + '\n\n단계는 사람이 적은 실적 날짜로 봤습니다. 간트 업무는 끝나도 완료 표시를 안 하는 경우가 많아 세지 않았습니다.' + T0;
    };
    // 🧪 이 기간에 시작하는 시험·인증 — 개발 단계 + 간트 업무
    window._qaTestStart = async function (q) {
        var w = dayRange(q, false) || week(q), d = await views(); if (!d || !w) return null; var RX = /시험|신뢰성|테스트|TEST|RELIAB|측정|인증|CERTI|ESD|EMC|EMI/i, A = []; d.V.forEach(function (v) { (v.ms || []).forEach(function (m) { if (RX.test(m.name) && m.at >= w[0] && m.at <= w[1]) A.push([m.at, v.name, m.name, v.pm || '-']); }); }); A.sort(function (a, b) { return a[0] - b[0]; });
        var L = (await mailsOf('teststart', null, 30, function (o) { return RX.test(o.n + ' ' + o.d) && /시작|진행\s*예정|의뢰|투입|예정/.test(o.c + ' ' + o.d) ? 1 : 0; })).filter(function (r) { var tx = r.c + ' ' + r.d, m, re = /(\d{1,2})\s*[월\/.]\s*(\d{1,2})\s*일?/g; while ((m = re.exec(tx))) { var y = new Date().getFullYear(), t = +new Date(y, +m[1] - 1, +m[2]); if (+m[1] <= 12 && +m[2] <= 31 && t >= w[0] && t <= w[1]) return true; } var ws = r.t - ((new Date(r.t + 36e5).getDay() + 6) % 7) * DAY + 7 * DAY; return /다음\s*주|차주/.test(tx) && ws <= w[1] && ws + 6 * DAY >= w[0]; });
        return '🧪 **' + w[2] + ' (' + md(w[0] + 36e5) + '~' + md(w[1]) + ') 시작하는 시험·인증**\n\n**개발 단계** ' + A.length + '개' + (A.length ? '\n' + A.map(function (x) { return '- ' + md(x[0] + 36e5) + ' **' + x[1] + '** ' + x[2] + ' (PM ' + x[3] + ')'; }).join('\n') : '') + '\n\n**메일에 그 날짜가 적힌 시험 이야기** ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 8).map(function (r) { return mline(r, r.d || r.c); }).join('\n') : '') + T0;
    };
    // 🪐 프로젝트에 등록된 JIRA 코드가 맞는지 — JIRA 프로젝트 이름과 우리 프로젝트 이름을 견준다
    window._qaJiraCodeCheck = async function () {
        var d = await views(), P0 = null; if (!d) return null; try { P0 = await (await fetch(B + '/jira/projects')).json(); } catch (e) { P0 = null; } var N = {}; ((P0 && (P0.projects || P0.items)) || []).forEach(function (p) { N[String(p.key).toUpperCase()] = p.name; }); if (!Object.keys(N).length) return '🪐 JIRA 프로젝트 목록을 읽지 못해 확인하지 못했습니다.';
        var STOP = /^(LNW|MVD|TVD|TPR|BTN|VBD|PTD|WTSP|WITH|GLASS|FLAT|CURVED|CUT|THE|FOR|OC|PS\d|KORTEK)$/, tk = function (s) { return (String(s).toUpperCase().match(/[A-Z][A-Z0-9]{1,}/g) || []).filter(function (x) { return !STOP.test(x); }); }, hit = function (a, b) { return a.some(function (x) { return b.some(function (y) { return x === y || (x.length >= 4 && y.indexOf(x) >= 0) || (y.length >= 4 && x.indexOf(y) >= 0); }); }); }, OWN = {}, A = [], ok = 0, none = 0, dead = [];
        d.V.forEach(function (v) { if (!(v.keys || []).length) { none++; return; } v.keys.forEach(function (k) { k = String(k).toUpperCase(); (OWN[k] = OWN[k] || []).push(v.name); }); }); Object.keys(OWN).forEach(function (k) { var jn = N[k]; if (!jn) { dead.push(k + ' (' + OWN[k].join(', ') + ')'); return; } var t = tk(jn); OWN[k].forEach(function (n) { var mt = (d.V.filter(function (v) { return v.name === n; })[0] || {}).meta || {}, T9 = tk(n + ' ' + (mt.고객사 || '') + ' ' + (mt.프로젝트명 || '')); if (!t.length || hit(t, T9)) { ok++; return; } var g = d.V.filter(function (v) { return v.name !== n && hit(t, tk(v.name)); }).map(function (v) { return v.name; }); A.push([n, k, jn, g.slice(0, 3).join(', ') || '-']); }); });
        var two = Object.keys(OWN).filter(function (k) { return OWN[k].length > 1; }); return '🪐 **JIRA 코드가 잘못 들어간 것 같은 프로젝트 ' + A.length + '개** — 코드가 맞아 보이는 것 ' + ok + '개, 코드가 없는 프로젝트 ' + none + '개' + (A.length ? '\n\n| 우리 프로젝트 | 등록된 코드 | JIRA 에서 그 코드의 이름 | 이름이 맞는 우리 프로젝트 |\n|---|---|---|---|\n' + A.map(function (x) { return '| ' + x.map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n코드가 잘못되면 이슈가 다른 프로젝트 것으로 보입니다. 프로젝트 개요의 모델 카드 "JIRA 코드" 칸에서 고칠 수 있습니다.' : '') + (two.length ? '\n\n**두 프로젝트가 같은 코드를 씀**\n' + two.map(function (k) { return '- ' + k + ' (' + (N[k] || '?') + '): ' + OWN[k].join(', '); }).join('\n') : '') + (dead.length ? '\n\n**JIRA 에 없는 코드**: ' + dead.join(', ') : '') + '\n\n이름 낱말로만 견준 것이라 사람이 확인해 주세요.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📄 문서(모델명세서·라벨사양서·Sample Report…)를 어디까지 썼나 — 사람이 적은 칸·올린 파일만 센다
    window.QA_DOC_WORDS = window.QA_DOC_WORDS || [['model-spec', /모델\s*명세서|제품\s*규격서/], ['label-spec', /라벨\s*사양서/], ['sample-report', /샘플\s*(리포트|레포트|보고서)|sample\s*report/i], ['product-spec', /제품\s*사양서|product\s*spec/i], ['dev-proposal', /개발\s*발의서/], ['design-input', /설계\s*입력/], ['stage-dr', /\bDR\b|\bDVR\b|발표\s*자료/i]];
    function docWord(q) { return window.QA_DOC_WORDS.filter(function (x) { return x[1].test(q); })[0] || null; }
    window._qaDocState = async function (q) {
        var K = docWord(q), d = await views(), g = await window._qaSourcesFor('모든 프로젝트 업무'); if (!K || !d || !g) return null; var ns = await projNames(q, d.V); if (!ns.length && (/이\s*프로젝트|지금\s*(프로젝트|보는)|우리\s*프로젝트/.test(q) || !/프로젝트|모두|전체|누가/.test(q))) ns = [bare(window.currentDriveFileName)]; var lb = ((window.DOC_FORMS || []).filter(function (f) { return f.id === K[0]; })[0] || {}).label || K[0];
        var ct = function (b) { b = b || {}; var f = Object.keys(b.fields || {}).filter(function (k) { return String(b.fields[k] == null ? '' : b.fields[k]).trim(); }).length, a = 0; Object.keys(b.att || {}).forEach(function (k) { a += Array.isArray(b.att[k]) ? b.att[k].length : 0; }); var L = (b.labelItems || []).filter(function (x) { return x && Object.keys(x).some(function (k) { return typeof x[k] === 'string' && x[k].trim() && !/^(id|key)$/.test(k); }); }); return { f: f, a: a, l: L }; };
        var of = function (s) { var D = ((s.open ? window.tabData : s.td) || {}).documents || {}, R = []; Object.keys(D).forEach(function (k) { var m = /^([a-z\-]+)(?:@([^#]+))?(?:#(.*))?$/.exec(k); if (!m || m[1] !== K[0]) return; var rv = Object.keys(D[k].revisions || {}).filter(function (r) { return /^R\d+$/.test(r); }).sort(function (a, b) { return b.slice(1) - a.slice(1); }), use = rv.length ? rv.map(function (r) { return [r, ct(D[k].revisions[r])]; }).filter(function (x) { return x[1].f + x[1].a + (K[0] === 'label-spec' ? x[1].l.length : 0); })[0] : ['', ct(D[k])]; if (use && use[1].f + use[1].a + (K[0] === 'label-spec' ? use[1].l.length : 0)) R.push({ u: m[3] || '', r: m[2] || '', v: use[0], c: use[1] }); }); var any = R.some(function (x) { return x.u; }); return any ? R.filter(function (x) { return x.u; }) : R; };
        if (ns.length) return ns.slice(0, 4).map(function (n) { var s = g.srcs.filter(function (x) { return bare(x.file) === n; })[0], R = s ? of(s) : []; R.sort(function (a, b) { return a.r < b.r ? -1 : a.r > b.r ? 1 : a.u < b.u ? -1 : 1; }); return '📄 **' + n + ' — ' + lb + '**\n' + (R.length ? R.slice(0, 20).map(function (x) { return '- ' + [x.r, x.u, x.v].filter(Boolean).join(' · ') + ': 직접 적은 칸 ' + x.c.f + '개, 올린 파일 ' + x.c.a + '개' + (K[0] === 'label-spec' ? ', **라벨 ' + x.c.l.length + '장**' : ''); }).join('\n') : '- 아직 쓴 것이 없습니다'); }).join('\n\n') + '\n\n앱이 저절로 채우는 칸은 세지 않았습니다. 그래서 직접 적은 칸이 적어도 문서는 거의 차 있을 수 있습니다.' + T0;
        var Y = [], N = []; g.srcs.forEach(function (s) { var n = bare(s.file), R = of(s), v = d.V.filter(function (x) { return x.name === n; })[0] || {}, o = { n: n, pm: v.pm || '-', nx: v.name ? nextTx(v) : '-', dl: v.dleft == null ? 1e9 : v.dleft, R: R }; if (pmIn(q) && o.pm !== pmIn(q)) return; (R.length ? Y : N).push(o); }); N.sort(function (a, b) { return a.dl - b.dl; }); var neg = /(안\s*(쓴|쓰|적|만든|올린)|미작성|없는|비어|아직)/.test(q), L = neg ? N : Y;
        return '📄 **' + jo(lb, '을', '를') + (neg ? ' 아직 안 쓴' : ' 쓴') + ' 프로젝트 ' + L.length + '개**' + (pmIn(q) ? ' (' + pmIn(q) + ' PM 것만)' : '') + ' — 진행 중 ' + g.srcs.length + '개 중 (' + (neg ? '쓴 것 ' + Y.length : '안 쓴 것 ' + N.length) + '개)\n\n| 프로젝트 | ' + (neg ? '지금·다음 단계' : '쓴 모델') + ' | PM |\n|---|---|---|\n' + L.slice(0, 30).map(function (x) { return '| ' + [x.n, neg ? x.nx : x.R.map(function (r) { return [r.r, r.u || '공통', r.v].filter(Boolean).join(' '); }).slice(0, 4).join(', ') + (x.R.length > 4 ? ' 외 ' + (x.R.length - 4) : ''), x.pm].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 30 ? '\n\n외 ' + (L.length - 30) + '개' : '') + '\n\n이 앱의 문서 화면에 사람이 적거나 올린 것만 봤습니다. 다른 곳에서 만든 문서는 알 수 없습니다.' + T0;
    };
    // 🌙 시간대로 메일 — 어제 밤·오늘 아침·새벽
    window._qaMailTime = async function (q) {
        var base = /그저께|그제/.test(q) ? t00() - 2 * DAY : /어제|간밤|지난\s*밤|밤새/.test(q) ? t00() - DAY : t00(), H = /간밤|밤새|지난\s*밤/.test(q) ? [18, 33, '밤사이(저녁 6시~다음 날 아침 9시)'] : /새벽/.test(q) ? [0, 6, '새벽(0~6시)'] : /(아침|오전)/.test(q) ? [6, 12, '오전(6~12시)'] : /저녁|밤|퇴근\s*(후|하고|이후)/.test(q) ? [18, 30, '저녁·밤(6시~다음 날 6시)'] : /오후|점심/.test(q) ? [12, 18, '오후(12~6시)'] : [0, 24, '하루'], a = base + H[0] * 36e5, b = base + H[1] * 36e5, d = await views(), ns = d ? await projNames(q, d.V) : [];
        var s = await scan('qa:mtime:' + (/고객/.test(q) ? 'c' : '') + a + ':' + b + ':' + ns.join('|'), function (c) { var L = []; if (!ns.length || ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw || /^apv_/.test(String(r._mailRaw.key || ''))) return; var t = Date.parse(String(r._mailRaw.date || '')); if (!(t >= a && t < b)) return; if (/고객/.test(q) && (/@kortek/i.test(String(r._mailRaw.sender || '')) || /boe|csot|auo|innolux|inx\b|hideep|shirun|ul\.com|sgs|intertek|daum|naver|gmail/i.test(String(r._mailRaw.sender || '')))) return; var x = window._mailContentParse(r[c.ci.content]) || {}; L.push({ t: t, n: pName(r), c: x.core || '', d: x.todo || '', f: String(r._mailRaw.sender || '').replace(/\s*<.*$/, '').replace(/"/g, '').trim(), i: c.open ? i : -1 }); }); return { project: bare(c.project), L: L }; }), U = {}, L = []; s.list.forEach(function (p) { (p.L || []).forEach(function (r) { var k = r.n + r.t; if (U[k]) { U[k].ps.push(p.project); return; } r.ps = [p.project]; U[k] = r; L.push(r); }); }); L.sort(function (x, y) { return y.t - x.t; });
        var hm = function (t) { var z = new Date(t); return (z.getDate() !== new Date(base + 36e5).getDate() ? md(t) + ' ' : '') + ('0' + z.getHours()).slice(-2) + ':' + ('0' + z.getMinutes()).slice(-2); }; return '🌙 **' + md(base + 36e5) + ' ' + H[2] + '에 ' + (/고객/.test(q) ? '고객·외부에서 ' : '') + '온 메일 ' + L.length + '건**' + (ns.length ? ' (' + ns.join(', ') + ')' : '') + (L.length ? '\n' + L.slice(0, 20).map(function (r) { return '- ' + hm(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 44) + '** — ' + (r.f || '보낸 사람 모름') + ' · ' + r.ps[0] + (r.ps.length > 1 ? ' 외 ' + (r.ps.length - 1) : '') + (r.d ? '\n  - 할 일: ' + cut(r.d, 110) : ''); }).join('\n') + (L.length > 20 ? '\n- 외 ' + (L.length - 20) + '건' : '') : '') + '\n\n프로젝트에 배치된 메일만 봤습니다. 아직 보관함에 있는 메일은 빠집니다.' + T0;
    };
    // 📇 주소록에 없는 사람이 보낸 메일
    window._qaMailUnknown = async function (q) {
        var w = /(이번|지난|저번)\s*(주|달)|오늘|어제/.test(q) ? week(q) : [t00() - 29 * DAY, t00() + DAY - 1, '최근 30일'], AB = {}; ((window.tabData || {}).addressBook || []).forEach(function (a) { String((a || {}).email || '').toLowerCase().split(/[;,\s]+/).forEach(function (e) { if (e) AB[e] = 1; }); }); if (!Object.keys(AB).length) return '📇 주소록을 읽지 못해 견줄 수 없습니다.'; var L = (await mailsOf('senders', null, 800, function (o) { return /@/.test(o.se) ? 1 : 0; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }), F = {}; L.forEach(function (r) { var e = ((/([a-z0-9._%+\-]+@[a-z0-9.\-]+)/i.exec(r.se) || [])[1] || '').toLowerCase(); if (!e || AB[e] || /no.?reply|mailer|postmaster/i.test(e)) return; (F[e] = F[e] || { e: e, n: r.se.replace(/\s*<.*$/, '').replace(/["<>]/g, '').trim() || e, r: r, k: 0 }).k++; });
        var A = Object.keys(F).map(function (k) { return F[k]; }).sort(function (a, b) { return b.k - a.k; }); return '📇 **주소록에 없는 사람 ' + A.length + '명** — ' + w[2] + '에 메일을 보낸 사람 중 (주소록 ' + Object.keys(AB).length + '개 주소와 견줌)' + (A.length ? '\n\n| 이름 | 주소 | 메일 | 마지막 | 무슨 일 | 프로젝트 |\n|---|---|---|---|---|---|\n' + A.slice(0, 25).map(function (x) { return '| ' + [cut(x.n, 24), x.e, x.k + '건', md(x.r.t), cut(x.r.n, 32), x.r.ps[0]].map(cell).join(' | ') + ' |'; }).join('\n') + (A.length > 25 ? '\n\n외 ' + (A.length - 25) + '명' : '') : '') + T0;
    };
    // 🖥 이 프로젝트가 고른 지원 해상도
    window._qaResOf = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], n = ns[0] || bare(window.currentDriveFileName), g = await window._qaSourcesFor('모든 프로젝트 업무'), s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0]; if (!s) return null; var U = ((s.open ? window.tabData : s.td) || {}).resolutionSpecByUnit || {}, us = Object.keys(U).filter(function (u) { return Object.keys(U[u] || {}).length; }), uQ = unitsIn(q), uF = us.filter(function (u) { return uQ.indexOf(String(u).toUpperCase()) >= 0; }); if (uF.length) us = uF; if (!us.length) return '🖥 **' + n + '** 은 지원 해상도를 아직 고르지 않았습니다. 고객 사양 화면의 "지원 해상도" 에서 고를 수 있습니다.' + T0;
        return '🖥 **' + n + ' 지원 해상도**\n' + us.map(function (u) { var L = Object.keys(U[u]).map(function (k) { var m = /(\d{3,5})\s*[x×]\s*(\d{3,5})/i.exec(k) || [], hz = +((/@\s*(\d+)/.exec(k) || [])[1] || 0); return { k: k, l: U[u][k].label || k, a: (+m[1] || 0) * (+m[2] || 0), hz: hz, p: Object.keys(U[u][k].ports || {}) }; }).sort(function (a, b) { return b.a - a.a || b.hz - a.hz; }), pt = (/HDMI|DP|DVI|RGB/i.exec(q) || [''])[0].toUpperCase(); if (pt) L = L.filter(function (x) { return x.p.indexOf(pt) >= 0; }); if (!L.length) return '\n**' + (u || '공통') + '** ' + pt + ' 로 고른 해상도가 없습니다'; return '\n**' + (u || '공통') + '** ' + (pt ? pt + ' 로 되는 것 ' : '') + L.length + '개 — 가장 높은 것 **' + L[0].l + '** (' + (L[0].p.join('·') || '포트 안 고름') + ')\n- 전부: ' + L.map(function (x) { return x.l; }).slice(0, 14).join(' · ') + (L.length > 14 ? ' 외 ' + (L.length - 14) : ''); }).join('\n') + T0;
    };
    // ✅ 앞 답에 나온 메일·업무의 '할 일' 만
    window._qaPrevTodos = async function () {
        var a = lastAnswer(), T9 = [], cur = '', n = 0; if (!a) return null; String(a.text || '').split('\n').forEach(function (l) { var b = /\*\*([^*]{3,})\*\*/.exec(l), m = /할\s*일:\s*(.+)$/.exec(l); if (/^\s*(?:[-*•]|\d{1,2}[.)])\s/.test(l) && !/^\s{2,}/.test(l)) { n++; cur = b ? b[1] : l.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s*/, '').split(' — ')[0]; } if (m && m[1].trim()) T9.push({ t: cut(cur.replace(/할\s*일:.*$/, ''), 60), d: m[1].trim() }); }); if (!T9.length) return null;
        return '✅ **앞 답 ' + n + '건의 할 일만** — 할 일이 적힌 것 ' + T9.length + '건\n' + T9.map(function (x, i) { return (i + 1) + '. ' + x.d + (x.t ? '\n   - ' + x.t : ''); }).join('\n') + T0;
    };
    // 🌡 메일의 말투 — 독촉·지적을 많이 받은 프로젝트 / 잘됐다고 한 메일
    window.QA_TONE = window.QA_TONE || { bad: /불만|항의|클레임|지적|재촉|독촉|유감|우려|심각|조속|시급|지연\s*(사유|이유)|왜\s*늦|반복\s*(발생|불량)|재발/, good: /칭찬|만족|훌륭|우수|잘\s*(되|됐|작동|동작)|문제\s*없|이상\s*없|긍정|감사|승인(함|했|하였|을\s*통보)|합격|통과|excellent|great job|looks good|approved|happy with/i };
    window._qaTone = async function (q) {
        var good = /칭찬|잘\s*(됐|했|되)|만족|좋다고|고맙|감사|통과|합격/.test(q), RX = good ? window.QA_TONE.good : window.QA_TONE.bad, w = /(이번|지난|저번)\s*(주|달)|오늘|어제/.test(q) ? week(q) : [t00() - 29 * DAY, t00() + DAY - 1, '최근 30일'], d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null, L = (await mailsOf('tone', null, 100, function () { return 1; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1] && (!ns || !ns.length || r.ps.some(function (p) { return ns.indexOf(bare(p)) >= 0; })) && (good ? !/kortek|jira/i.test((/@\S+/.exec(r.se) || ['@kortek'])[0]) : true) && RX.test(r.n + ' ' + r.c + (good ? '' : ' ' + r.b)); });
        if (good) return '👏 **고객·업체가 좋게 말하거나 승인한 메일** — ' + w[2] + ' ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 12).map(function (r) { return mline(r, r.se.replace(/\s*<.*$/, '').replace(/"/g, '') + ' — ' + r.c); }).join('\n') : '') + '\n\n요약에 승인·만족·감사·이상 없음 같은 말이 든, 회사 밖에서 온 메일입니다. 인사말로 쓴 감사도 섞일 수 있습니다.' + T0;
        var G = {}; L.forEach(function (r) { var p = bare(r.ps[0]); (G[p] = G[p] || []).push(r); }); var K = Object.keys(G).sort(function (a, b) { return G[b].length - G[a].length; }); return '🌡 **' + w[2] + ' 독촉·지적하는 말이 가장 많은 프로젝트: ' + (K[0] ? K[0] + ' (' + G[K[0]].length + '건)' : '없음') + '**' + (K.length ? '\n\n' + K.slice(0, 5).map(function (k) { return '**' + k + '** ' + G[k].length + '건\n' + G[k].slice(0, 3).map(function (r) { return '- ' + md(r.t) + ' **' + cut(r.n, 42) + '** — ' + cut(r.c, 120); }).join('\n'); }).join('\n\n') : '') + '\n\n메일 요약에 긴급·지연 사유·우려·지적·재발 같은 말이 든 것을 셌습니다. 우리끼리 주고받은 메일도 들어가고, 말투를 정확히 아는 것은 아닙니다.' + T0;
    };
    // 💾 지금 펌웨어 버전 — 펌웨어 메일에 적힌 파일·버전 이름, 최근 것부터
    window._qaFwNow = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; ns = ns.slice(0, 4); var tch = /터치/.test(q), L = await mailsOf('fwnow', ns, 200, function (o) { return /펌웨어|F\/?W|firmware|스플래시|바이너리/i.test(o.n + ' ' + o.c + ' ' + o.sj) ? 1 : 0; }), RV = /\b(?=[A-Z0-9_.\-]*\d)([A-Z]{2,}[A-Z0-9]*\d[A-Z0-9]*_[0-9]{6}[A-Za-z0-9_]*|[vV]\d+(?:\.\d+)+|[A-Z]{3,}\d{2}[A-Z0-9]*_[0-9]{6,8}\w*)/g;
        return ns.map(function (n) { var M = L.filter(function (r) { return r.ps.some(function (p) { return bare(p) === n; }); }), V = [], sn = {}; M.forEach(function (r) { var tp = /터치|touch/i.test(r.n + ' ' + r.c) ? '터치' : '화면'; if (tch && tp !== '터치') return; ((r.sj + ' ' + r.n + ' ' + r.c + ' ' + r.d).match(RV) || []).forEach(function (v) { if (sn[v]) return; sn[v] = 1; V.push({ v: v, r: r, tp: tp }); }); }); var f = V.filter(function (x) { return x.tp === '화면'; })[0] || V[0]; return '💾 **' + n + ' 펌웨어** — ' + (f ? '메일에 나온 가장 최근 것은 **' + f.v + '** (' + md(f.r.t) + ')' : '버전 이름이 적힌 메일이 없습니다') + (V.length ? '\n' + V.slice(0, 8).map(function (x) { return '- ' + md(x.r.t) + ' **' + x.v + '** [' + x.tp + '] ' + (x.r.i >= 0 ? '#G' + x.r.i + ' ' : '') + cut(x.r.n, 40) + ' — ' + cut(x.r.c, 90); }).join('\n') : M.length ? '\n' + M.slice(0, 4).map(function (r) { return mline(r, r.c); }).join('\n') : ''); }).join('\n\n') + '\n\n메일에 오간 이름이라, 제품에 실제로 들어간 버전인지는 담당자에게 확인해 주세요.' + T0;
    };
    // 📞 이 건은 누구와 얘기하면 되나 — 그 주제 메일을 주고받은 바깥 사람 + 우리 담당
    window._qaWhoToAsk = async function (q) {
        var d = await views(), n = d && (await projNames(q, d.V))[0], TP = [['터치', /터치|touch|TSP/i, /TSP|터치/], ['패널', /패널|panel|LCM|BOE|AUO|CSOT|INNOLUX/i, /LCM|패널/], ['포장', /포장|packing|박스|쿠션/i, /기구|ME/], ['인증', /인증|UL\b|CB\b|EMC|certi/i, /인증|CS/], ['펌웨어', /펌웨어|F\/?W|firmware/i, /FW|F\/W|펌웨어/], ['금형·기구', /금형|기구|mold|사출|다이캐스/i, /기구|ME/], ['컨버터·보드', /컨버터|보드|PBA|PCB/i, /HW|H\/W|회로/], ['유리', /유리|글라스|glass/i, /TSP|기구/]].filter(function (x) { return x[1].test(q); })[0]; if (!n || !TP) return null;
        var L = await mailsOf('who:' + TP[0], [n], 400, function (o) { return TP[1].test(o.n + ' ' + o.c + ' ' + o.sj) ? 1 : 0; }), E = {}, I9 = {}; L.forEach(function (r) { var e = ((/([a-z0-9._%+\-]+@[a-z0-9.\-]+)/i.exec(r.se) || [])[1] || '').toLowerCase(); if (!e || /no.?reply|jira/i.test(e)) return; var M = /kortek/.test(e) ? I9 : E; (M[e] = M[e] || { e: e, n: r.se.replace(/\s*<.*$/, '').replace(/["<>]/g, '').trim() || e, k: 0, r: r }).k++; });
        var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, mt = v.meta || {}, role = Object.keys(mt).filter(function (k) { return /담당자$/.test(k) && TP[2].test(k) && String(mt[k] || '').trim(); }), top = function (M) { return Object.keys(M).map(function (k) { return M[k]; }).sort(function (a, b) { return b.k - a.k; }).slice(0, 6); }, X = top(E), Y = top(I9), ln = function (x) { return '- **' + x.n + '** ' + x.e + ' — 메일 ' + x.k + '건, 마지막 ' + md(x.r.t) + ' ' + cut(x.r.n, 40); };
        return '📞 **' + n + ' ' + TP[0] + ' 건은 ' + (X[0] ? '바깥에서는 ' + X[0].n : '바깥 업체가 직접 보낸 메일이 없습니다') + '**' + (role.length ? '\n- 우리 담당(개요): ' + role.map(function (k) { return k.replace(/담당자$/, '') + ' ' + mt[k]; }).join(' · ') : '') + '\n- PM: ' + (v.pm || '-') + '\n\n**회사 밖**\n' + (X.map(ln).join('\n') || '- 없음 (우리 쪽 담당을 거쳐 오는 것 같습니다)') + '\n\n**우리 쪽에서 이 얘기를 많이 한 사람**\n' + (Y.map(ln).join('\n') || '- 없음') + T0;
    };
    // 📈 작년과 올해 JIRA 이슈 — 같은 날까지 견준다
    window._qaIssueYoY = async function () {
        var y = new Date().getFullYear(), td = ymd(t00() + 36e5).slice(5), A = await teamJira('AND created >= "' + (y - 1) + '-01-01" ORDER BY created DESC', 2000); if (!A) return null; var N = A.I.filter(function (i) { return String(i.created).slice(0, 4) === String(y); }), O = A.I.filter(function (i) { return String(i.created).slice(0, 4) === String(y - 1); }), O2 = O.filter(function (i) { return String(i.created).slice(5, 10) <= td; }), G = {}; N.forEach(function (i) { var p = J2(A, i); (G[p] = G[p] || [0, 0])[0]++; }); O2.forEach(function (i) { var p = J2(A, i); (G[p] = G[p] || [0, 0])[1]++; }); var full = A.I.length >= 2000, tot = async function (yy) { var r = await jiraOpen('created >= "' + yy + '-01-01" AND created < "' + ymd(+new Date(yy, new Date().getMonth(), new Date().getDate() + 1) + 36e5) + '"', 1); return r ? +r.total : null; }, c1 = await tot(y), c0 = await tot(y - 1), df = c1 != null && c0 != null ? c1 - c0 : null;
        return '📈 **' + (df == null ? '회사 JIRA 전체 건수는 확인하지 못했습니다' : '회사 JIRA 전체로는 작년보다 새 이슈가 ' + (df > 0 ? df + '건 늘었습니다' : df < 0 ? -df + '건 줄었습니다' : '같습니다') + ' (' + c0 + '건 → ' + c1 + '건, 둘 다 1/1~' + md(t00() + 36e5) + ')') + '**\n\n**우리 팀이 지금 진행 중인 프로젝트만 보면**\n- 올해 1/1~' + md(t00() + 36e5) + ': **' + N.length + '건**\n- 작년 같은 기간: **' + O2.length + '건** (작년 전체 ' + O.length + '건)\n\n| 프로젝트 | 올해 | 작년 같은 기간 |\n|---|---|---|\n' + Object.keys(G).sort(function (a, b) { return G[b][0] - G[a][0]; }).slice(0, 12).map(function (k) { return '| ' + [k, G[k][0], G[k][1]].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n⚠️ 아래쪽 숫자는 작년에 끝난 프로젝트의 이슈가 빠져 있어 늘어난 것처럼 보입니다. 늘었는지는 회사 전체 숫자로 보세요.' + (full ? ' 이슈가 많아 최근 2,000건까지만 셌습니다.' : '') + J9;
    };
    function J2(J, i) { return J.own(i) || String(i.key).split('-')[0]; }
    // 🎯 그때까지 꼭 해야 하는 것 N개 — 개발 단계 · 크리티컬 이슈 · 이슈 카드 기한 · 간트 업무 · 메일에 내 이름으로 적힌 일
    window._qaTopMust = async function (q) {
        await ident(); var m = /(\d+|한|두|세|네|다섯|여섯|일곱|열)\s*(개|가지|건)/.exec(q), N9 = m ? ({ 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 열: 10 }[m[1]] || +m[1]) : 5, w = dayRange(q, false) || week(q), end = w[1], d = await views(); if (!d) return null; var me = namesIn(q)[0] || (person('') || {}).name || '', team = /우리\s*팀|팀\s*전체/.test(q), MV = d.V.filter(function (v) { return team || v.pm === me; }), MN = MV.map(function (v) { return v.name; }), A = [], t0 = t00();
        MV.forEach(function (v) { (v.ms || []).forEach(function (x) { if (x.at >= t0 && x.at <= end) A.push({ s: 3, t: x.at, k: '개발 단계', n: x.name + ' 시작', p: v.name }); }); }); var J = null; try { J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 800); } catch (e) { J = null; } if (J) J.I.filter(isCrit).filter(function (i) { return i.assignee === me || MN.indexOf(J.own(i)) >= 0; }).forEach(function (i) { A.push({ s: 4, t: 0, k: '크리티컬 이슈', n: i.key + ' ' + i.summary + ' (' + ageD(i) + '일째, ' + (i.assignee || '-') + ')', p: J.own(i) }); });
        try { ((await window.wbSummaries(undefined, '')) || { rows: [] }).rows.forEach(function (c) { if (c.autoKey || c.status === '해결') return; var t = c.due ? Date.parse(c.due + 'T00:00:00') : 0; if (c.status === '막힘' || (t && t <= end)) A.push({ s: c.status === '막힘' ? 3.5 : 3, t: t, k: '이슈 카드' + (c.status === '막힘' ? ' (막힘)' : ''), n: c.title, p: (c.projs || [])[0] || '-' }); }); } catch (e) { /* 카드 없이 */ }
        var M = await mailsOf('must:' + me, null, 21, function (o) { return me && o.d.indexOf(me) >= 0 && /까지|기한|마감|반드시|필수/.test(o.d) ? 1 : 0; }); M.forEach(function (r) { if (r.st === '완료' || r.k === '완료') return; var x = /(?:(20\d\d)[-.\/년]\s*)?(\d{1,2})[-.\/월]\s*(\d{1,2})일?\s*(?:\([^)]*\))?\s*까지/.exec(r.d), t = x ? +new Date(+x[1] || new Date().getFullYear(), +x[2] - 1, +x[3]) : 0; if (t && (t < t0 || t > end)) return; A.push({ s: t ? 3 : 1, t: t, k: '메일에 적힌 일', n: r.n + ' — ' + r.d, p: r.ps[0] }); });
        A.sort(function (a, b) { return b.s - a.s || (a.t || 9e15) - (b.t || 9e15); }); return '🎯 **' + w[2] + (/까지/.test(w[2]) ? '' : '까지') + ' 꼭 챙길 것 ' + Math.min(N9, A.length) + '개** — ' + (team ? '우리 팀' : me + ' 님') + ' (후보 ' + A.length + '건 중)\n' + A.slice(0, N9).map(function (x, i) { return (i + 1) + '. **[' + x.k + ']** ' + cut(x.n, 150) + '\n   - ' + (x.t ? md(x.t + 36e5) + ' · ' : '') + x.p; }).join('\n') + (J ? '' : '\n\nJIRA 는 확인하지 못했습니다.') + '\n\n고른 순서: 크리티컬 이슈 → 막힌 이슈 카드 → 날짜가 정해진 단계·카드·메일(빠른 순) → 기한 말만 있는 메일. 규칙으로 고른 것이라 실제 중요도와 다를 수 있습니다.' + T0;
    };
    // 🔎 저장된 BOM·주요자재에서 자재 코드 하나 — 내역·제조사·단가·쓰는 곳
    async function codeInfo(cs) {
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), O = {}; cs.forEach(function (c) { O[c] = { c: c, d: '', g: '', m: '', p: 0, st: '', w: [] }; }); (g && g.srcs || []).forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}; Object.keys(td.bomByUnit || {}).forEach(function (u) { var q9 = {}; (((td.bomByUnit[u] || {}).rows) || []).forEach(function (r) { var o = r && O[String(r.IDNRK || '')]; if (!o) return; if (!o.d || /=$/.test(o.d)) o.d = String(r.OJTXP || '').replace(/=$/, '') + (/=$/.test(String(r.OJTXP || '')) ? r.ZTEXT || '' : ''); o.g = o.g || r.WGBEZ60 || ''; o.m = o.m || r.MFRPN || ''; o.p = o.p || unitPrice(r); o.st = o.st || r.MMSTA || ''; q9[o.c] = (q9[o.c] || 0) + (parseFloat(r.MENGE) || 0); }); Object.keys(q9).forEach(function (c) { O[c].w.push(bare(s.file) + ' ' + u + ' ×' + +q9[c].toFixed(3)); }); }); (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { cs.forEach(function (c) { if (String(x.ktkPn || '').indexOf(c) >= 0 || String(x.description || '').indexOf(c) >= 0) { O[c].d = O[c].d || String(x.description || ''); if (!O[c].w.some(function (w) { return w.indexOf(bare(s.file) + ' ' + m.unitId) === 0; })) O[c].w.push(bare(s.file) + ' ' + (m.unitId || '') + ' (주요자재)'); } }); }); }); }); return O;
    }
    // ⚖️ 두 자재 코드의 차이 — 내역을 칸마다 맞대 다른 곳만
    function descDiff(a, b) { var A = String(a).split(/[>,]/), Z = String(b).split(/[>,]/), R = []; for (var i = 0; i < Math.max(A.length, Z.length); i++) { var x = (A[i] || '-').trim(), y = (Z[i] || '-').trim(); if (x.toUpperCase() !== y.toUpperCase()) R.push([x, y]); } return R; }
    function diffTable(a, b) { var rows = [['내역', a.d || '안 적힘', b.d || '안 적힘'], ['자재그룹', a.g || '-', b.g || '-'], ['제조사', a.m || '-', b.m || '-'], ['단가(원)', a.p ? Math.round(a.p * 100) / 100 : '-', b.p ? Math.round(b.p * 100) / 100 : '-'], ['상태', a.st || '-', b.st || '-'], ['쓰는 곳', a.w.slice(0, 3).join(', ') || '-', b.w.slice(0, 3).join(', ') || '-']], D = a.d && b.d ? descDiff(a.d, b.d) : []; return '| | ' + a.c + ' | ' + b.c + ' |\n|---|---|---|\n' + rows.map(function (r) { return '| ' + r.map(cell).join(' | ') + ' |'; }).join('\n') + (D.length ? '\n\n**내역에서 다른 곳**\n' + D.map(function (x) { return '- ' + x[0] + ' ↔ ' + x[1]; }).join('\n') : a.d && b.d ? '\n\n내역 글자는 같습니다.' : ''); }
    window._qaCodeDiff = async function (q) {
        var cs = (q.match(/(?:^|\D)(\d{6})(?!\d)/g) || []).map(function (x) { return x.replace(/\D/g, ''); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 2); if (cs.length < 2) return null; var O = await codeInfo(cs), no = cs.filter(function (c) { return !O[c].d; }); if (no.length === 2) return null;
        return '⚖️ **' + cs[0] + ' 와 ' + cs[1] + ' 의 차이**\n\n' + diffTable(O[cs[0]], O[cs[1]]) + (no.length ? '\n\n' + no.join(', ') + ' 은 앱에 저장된 BOM·주요자재에 없습니다. "SAP ' + no[0] + ' 조회" 로 볼 수 있습니다.' : '') + T0;
    };
    // ⚖️ 한 프로젝트의 두 모델이 같은 부품(유리·패널·컨버터…)을 쓰나 — 저장된 BOM 에서
    window._qaUnitPart = async function (q) {
        var U = unitsIn(q).slice(0, 2), P9 = [['유리', /유리|글라스|glass/i, /^(GLASS|TSP)/i], ['패널', /패널|panel|LCM/i, /^(LCM|PANEL|OPEN\s*CELL)/i], ['컨버터', /컨버터|converter/i, /^PBA-?CNV|CONVERTER/i], ['AD 보드', /A\/?D\s*(보드|BD|board)|메인\s*보드/i, /^PBA-?AD/i], ['터치', /터치|TSP/i, /^TSP/i], ['하네스', /하네스|케이블/i, /^HN\s/i], ['커버', /커버|cover/i, /^COVER/i], ['베이스', /베이스|base/i, /^BASE/i], ['박스', /박스|포장/i, /BOX|CUSHION/i]].filter(function (x) { return x[1].test(q); })[0], d = await views(), n = d && (await projNames(q, d.V))[0], g = n && await window._qaSourcesFor('모든 프로젝트 업무'), s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0]; if (!s || U.length < 2 || !P9) return null;
        var B9 = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}, K = U.map(function (u) { return Object.keys(B9).filter(function (k) { return String(k).toUpperCase() === u; })[0]; }); if (K.some(function (k) { return !k || !((B9[k] || {}).rows || []).length; })) return null; var C = K.map(function (k) { var o = {}; B9[k].rows.forEach(function (r) { if (r && r.IDNRK && P9[2].test(String(r.OJTXP || ''))) o[r.IDNRK] = 1; }); return Object.keys(o); }), same = C[0].filter(function (c) { return C[1].indexOf(c) >= 0; }), a = C[0].filter(function (c) { return same.indexOf(c) < 0; }), b = C[1].filter(function (c) { return same.indexOf(c) < 0; }), O = await codeInfo(C[0].concat(C[1])); if (!C[0].length && !C[1].length) return null; var nm = function (c) { return '- ' + c + ' ' + O[c].d; };
        return '⚖️ **' + n + ' ' + U.join(' 와 ') + ' 의 ' + jo(P9[0], '은', '는') + ' ' + (!a.length && !b.length ? '같습니다' : same.length ? '일부만 같습니다' : '서로 다릅니다') + '**' + (same.length ? '\n\n**같이 쓰는 것**\n' + same.map(nm).join('\n') : '') + (a.length ? '\n\n**' + U[0] + ' 에만**\n' + a.map(nm).join('\n') : '') + (b.length ? '\n\n**' + U[1] + ' 에만**\n' + b.map(nm).join('\n') : '') + (a.length === 1 && b.length === 1 ? '\n\n' + diffTable(O[a[0]], O[b[0]]) : '') + '\n\n앱에 저장된 BOM 기준입니다.' + T0;
    };
    // 🤫 요즘 조용한 고객사 — 고객사마다 마지막 메일
    window._qaQuietCust = async function () {
        var d = await views(); if (!d) return null; var s = await scan('qa:stale', function (c) { var t = 0; (c.rows || []).forEach(function (r) { if (r && r._mailRaw) t = Math.max(t, mailTs(r, c.ci)); }); return { project: bare(c.project), t: t }; }), M = {}, G = {}; s.list.forEach(function (x) { M[x.project] = x.t; }); d.V.forEach(function (v) { var c = (String((v.meta || {}).고객사 || '').split('>')[0].trim() || v.name.split(/[_\s]/)[0]).toUpperCase(); if (!c || /KORTEK/.test(c)) return; var g = G[c] = G[c] || { c: c, n: 0, t: 0, p: '' }; g.n++; if ((M[v.name] || 0) > g.t) { g.t = M[v.name]; g.p = v.name; } });
        var K = Object.keys(G).map(function (k) { return G[k]; }).sort(function (a, b) { return a.t - b.t; }); if (!K.length) return null; return '🤫 **가장 조용한 고객사는 ' + K[0].c + '** — ' + (K[0].t ? '마지막 메일 ' + md(K[0].t) + ' (' + Math.round((t00() - K[0].t) / DAY) + '일 전)' : '앱에 들어온 메일이 없습니다') + '\n\n| 고객사 | 마지막 메일 | 프로젝트 수 | 마지막 메일이 온 프로젝트 |\n|---|---|---|---|\n' + K.map(function (x) { return '| ' + [x.c, x.t ? md(x.t) + ' (' + Math.round((t00() - x.t) / DAY) + '일 전)' : '없음', x.n, x.p || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n우리끼리 주고받은 메일도 그 고객사 프로젝트 메일로 셌습니다.' + T0;
    };
    // 📮 우리가 그 부서에 부탁한 것 — 답이 왔나
    window._qaDeptAsked = async function (q) {
        var m = DEPTS.exec(q) || /(영업|제품\s*보증|품질|구매|생산|시제품)/.exec(q); if (!m || !window._workReqCollect) return null; var w0 = m[1].replace(/\s+/g, ''), R = await window._workReqCollect('team'), L = (((R || {}).dept || {}).out || []).filter(function (x) { var a = (window._addrFindByName && window._addrFindByName(x.who)) || {}; return String((a.dept || '') + ' ' + x.who).replace(/\s+/g, '').indexOf(w0) >= 0; }).sort(function (a, b) { return b.t - a.t; }), A = L.filter(function (x) { return !x.done; }), Z = L.filter(function (x) { return x.done; }), ln = function (x) { return '- ' + md(x.t) + ' **' + cut(x.name, 45) + '** — ' + x.who + ' · ' + x.project + (x.ask ? '\n  - ' + cut(x.ask, 120) : ''); };
        return '📮 **' + w0 + (/팀$/.test(w0) ? '' : '팀') + '에 우리가 부탁한 것 ' + L.length + '건** — 답이 온 것 ' + Z.length + '건, 아직인 것 ' + A.length + '건' + (A.length ? '\n\n**아직 답 메일이 안 보이는 것**\n' + A.slice(0, 12).map(ln).join('\n') + (A.length > 12 ? '\n- 외 ' + (A.length - 12) + '건' : '') : '') + (Z.length ? '\n\n**답이 온 것**\n' + Z.slice(0, 8).map(ln).join('\n') + (Z.length > 8 ? '\n- 외 ' + (Z.length - 8) + '건' : '') : '') + '\n\n같은 제목의 메일이 뒤에 왔는지로 봤습니다. 전화나 메신저로 온 답은 알 수 없습니다.' + T0;
    };
    // 🔧 이 기간 ECO — 앱에 들어온 결재·메일의 ECO 번호(번호 앞 네 자리가 연·월)
    window._qaEcoCount = async function (q) {
        var w = week(/주|달|월|올해|분기|오늘|어제/.test(q) ? q : '이번 달'), d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null, mon = /달|월|올해|분기/.test(q), L = await mailsOf('eco', null, 400, function (o) { return /ECO\s?\d{4}[A-Z]{2}\d{2}/.test(o.n + ' ' + o.sj + ' ' + o.c + ' ' + o.d) ? 1 : 0; }), E = {}; L.slice().reverse().forEach(function (r) { ((r.n + ' ' + r.sj + ' ' + r.c + ' ' + r.d).match(/ECO\s?\d{4}[A-Z]{2}\d{2}/g) || []).forEach(function (k) { k = k.replace(/\s/, ''); var t = mon ? +new Date(2000 + +k.slice(3, 5), +k.slice(5, 7) - 1, 1) : r.t; if (mon ? !(t >= w[0] - 1 && t <= w[1]) : !(r.t >= w[0] && r.t <= w[1])) return; if (ns && ns.length && !r.ps.some(function (p) { return ns.indexOf(bare(p)) >= 0; })) return; var wr = (/기안\s*([가-힣]{2,4})/.exec(r.c + ' ' + r.raw) || [])[1]; if (wr && E[k] && !E[k].w) E[k].w = wr; var o = E[k] || (E[k] = { k: k, r: r, t: '', w: wr || '' }), ti = new RegExp('\\[?' + k + '\\]?\\s*([^\\n]{4,90})').exec(r.sj) || new RegExp('\\[?' + k + '\\]?\\s*([^\\n]{4,90})').exec(r.n); if (ti && !o.t) o.t = ti[1]; }); });
        var K = Object.keys(E).map(function (k) { return E[k]; }).sort(function (a, b) { return a.k < b.k ? 1 : -1; }), P9 = {}; await ident(); var tm = /우리\s*팀|팀\s*(것|거)/.test(q), RO = roster(), myT = (RO.filter(function (r) { return r.me || String(r.key || '').toLowerCase() === meKey(); })[0] || {}).team, TN = RO.filter(function (r) { return r.team === myT; }).map(function (r) { return r.name; }), unk = 0; if (tm && TN.length) { unk = K.filter(function (x) { return !x.w; }).length; K = K.filter(function (x) { return TN.indexOf(x.w) >= 0; }); } K.forEach(function (x) { var i = x.k.slice(7, 9); P9[i] = (P9[i] || 0) + 1; }); return '🔧 **' + (tm && TN.length ? (myT || '우리 팀') + ' ' : '') + w[2] + ' ECO ' + K.length + '건**' + (unk ? ' (기안한 사람을 모르는 것 ' + unk + '건은 뺌)' : '') + (ns && ns.length ? ' — ' + ns.join(', ') : '') + (K.length ? '\n- 번호의 이름 글자별: ' + Object.keys(P9).sort(function (a, b) { return P9[b] - P9[a]; }).map(function (i) { return i + ' ' + P9[i]; }).join(' · ') + '\n\n| ECO | 제목 | 기안 | 프로젝트 | 처음 나온 날 |\n|---|---|---|---|---|\n' + K.slice(0, 30).map(function (x) { return '| ' + [x.k, cut(x.t || x.r.n, 60), x.w || '-', x.r.ps[0] + (x.r.ps.length > 1 ? ' 외 ' + (x.r.ps.length - 1) : ''), md(x.r.t)].map(cell).join(' | ') + ' |'; }).join('\n') + (K.length > 30 ? '\n\n외 ' + (K.length - 30) + '건' : '') : '') + '\n\n프로젝트에 들어온 결재와 메일에 번호가 나온 것만 셌습니다. 다른 팀이 낸 ECO 도 섞일 수 있고, 앱에 안 들어온 것은 빠집니다.' + T0;
    };
    // 📜 인증서·성적서 번호 — 메일에 적힌 번호 모양만 뽑는다
    window._qaCertNo = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var L = await mailsOf('certno', ns.slice(0, 3), 400, function (o) { return /인증|성적서|UL\b|CB\b|\bCE\b|FCC|CCC|certi|승인서/i.test(o.n + ' ' + o.sj + ' ' + o.c) ? 1 : 0; }), RX = [['UL 프로젝트 번호', /(?:^|\D)(4\d{9})(?!\d)/g], ['UL 파일 번호', /\b(E\d{5,6})\b/g], ['인증서 번호', /\b((?:CB|CE|FCC|CCC|KC|TUV|DK|US|KR)[\-\s]?\d{4,}[A-Z0-9\-]*)\b/g], ['인증서 번호', /\b(SZ\w{8,}|\d{4}-\d{5,}[A-Z0-9\-]*)\b/g]], F = {}; L.forEach(function (r) { var tx = r.sj + ' ' + r.n + ' ' + r.c + ' ' + r.d; RX.forEach(function (x) { var m; x[1].lastIndex = 0; while ((m = x[1].exec(tx))) { var k = m[1]; if (/^20\d\d-/.test(k)) continue; if (!F[k]) F[k] = { k: k, l: x[0], r: r, n: 0 }; F[k].n++; } }); });
        var K = Object.keys(F).map(function (k) { return F[k]; }).sort(function (a, b) { return b.r.t - a.r.t; }), A = L.filter(function (r) { return /인증서|성적서|승인서/.test(r.n); }); return '📜 **' + ns.slice(0, 3).join(', ') + ' 인증 번호** — 메일에 적힌 것 ' + K.length + '개' + (K.length ? '\n\n| 번호 | 종류 | 마지막으로 나온 메일 | 날짜 |\n|---|---|---|---|\n' + K.slice(0, 15).map(function (x) { return '| ' + [x.k, x.l, (x.r.i >= 0 ? '#G' + x.r.i + ' ' : '') + cut(x.r.n, 44), md(x.r.t)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + (A.length ? '\n\n**인증서·성적서 메일** (번호는 첨부 파일 안에 있을 수 있습니다)\n' + A.slice(0, 5).map(function (r) { return mline(r, r.c); }).join('\n') : '') + '\n\n번호 종류는 글자 모양으로 짐작한 것입니다. 정식 번호는 인증서 원본에서 확인해 주세요.' + T0;
    };
    // 🌴 그 사람 휴가가 언제 — 노트 종류 칸(지난 2주~앞 4주) + 부재를 알린 메일
    window._qaPersonOff = async function (q) {
        await ident(); var nm = namesIn(q)[0], r0 = roster().filter(function (x) { return x.name === nm; })[0], k0 = r0 && String(r0.key || '').toLowerCase(), NM2 = { leave: '휴가', half: '반차', trip: '출장', training: '교육' }, R = [], me = t00(), seen = {}; if (!nm) return null; if (k0) for (var t = me - 14 * DAY; t <= me + 28 * DAY; t += DAY) { var ym = ymd(t + 36e5).slice(0, 7); if (!seen[ym]) { var by = await window.dailyLoadMonth(ym + '-01') || {}; seen[ym] = {}; Object.keys(by).forEach(function (k) { if (k.toLowerCase() === k0) seen[ym] = by[k]; }); } var dd = ymd(t + 36e5); if (!seen[ym][dd]) continue; var D = (await window.dailyLoadDay(dd) || []).filter(function (o) { return String(o.key || o.userKey || '').toLowerCase() === k0; })[0]; if (D && NM2[D.dayType]) R.push(dd.slice(5) + ' ' + NM2[D.dayType]); }
        var L = (await mailsOf('off', null, 30, function (o) { return /휴가|연차|반차|부재|자리를?\s*비/.test(o.n + ' ' + o.c + ' ' + o.d) ? 1 : 0; })).filter(function (r) { return (r.se + ' ' + r.n + ' ' + r.c + ' ' + r.d).indexOf(nm) >= 0; });
        return '🌴 **' + nm + '** 님 휴가 — ' + (R.length ? '일일 노트에 적힌 것: **' + R.join(', ') + '**' : '일일 노트(지난 2주~앞으로 4주)에 휴가·출장으로 적힌 날이 없습니다') + (L.length ? '\n\n**휴가·부재 이야기가 나온 메일** ' + L.length + '건\n' + L.slice(0, 5).map(function (r) { return mline(r, r.c); }).join('\n') : '\n- 최근 한 달 메일에도 이 사람의 휴가 이야기가 없습니다') + '\n\n휴가 신청은 인사관리에 있고 다른 사람 것은 여기서 볼 수 없습니다. 정확한 날짜는 본인에게 확인해 주세요.' + T0;
    };
    // 🔢 메일에 적힌 운송장·PO·송장 번호 — 모양은 데이터(새 모양은 한 줄)
    window.QA_REF_NO = window.QA_REF_NO || [['운송장 번호', /운송장|추적|트래킹|tracking|송장\s*번호|배송\s*번호/i, /\b(1Z[A-Z0-9]{16})\b|(?:FedEx|DHL|트래킹|tracking|운송장)[^0-9\n]{0,20}(\d{4}\s?\d{4}\s?\d{4}|\d{10})/gi], ['PO 번호', /\bPO\b|발주\s*번호|주문\s*번호/i, /\bP\.?\s?\/?O\.?\s*(?:번호|No\.?)?\s*[:#]?\s*[:#]?\s*((?:HKNP)?\d{5,12})\b|\b(HKNP\d{5,})\b/gi], ['송장 번호', /인보이스|invoice|상업\s*송장/i, /\b(KTK-\d{3}-\d{4}-\d{3,5})\b/g]];
    window._qaRefNo = async function (q) {
        var K = window.QA_REF_NO.filter(function (x) { return x[1].test(q); })[0], d = await views(), ns = d ? await projNames(q, d.V) : []; if (!K || !ns.length) return null; ns = ns.slice(0, 4); var L = await mailsOf('refno:' + K[0], ns, 300, function (o) { K[2].lastIndex = 0; return K[2].test(o.sj + ' ' + o.n + ' ' + o.raw) ? 1 : 0; }), F = {}; L.forEach(function (r) { var tx = r.sj + '\n' + r.n + '\n' + r.c + '\n' + r.d, m; K[2].lastIndex = 0; while ((m = K[2].exec(tx))) { var k = String(m[1] || m[2] || '').replace(/\s/g, ''); if (!k) continue; if (!F[k]) F[k] = { k: k, r: r, n: 0, f: r }; F[k].n++; F[k].f = r; } });
        var A = Object.keys(F).map(function (k) { return F[k]; }).sort(function (a, b) { return b.r.t - a.r.t; }); return '🔢 **' + ns.join(', ') + ' ' + K[0] + '** — ' + (A[0] ? '메일에 나온 가장 최근 것은 **' + A[0].k + '** (' + md(A[0].r.t) + ')' : '메일에서 찾지 못했습니다') + (A.length ? '\n\n| 번호 | 마지막으로 나온 메일 | 무슨 내용 | 날짜 |\n|---|---|---|---|\n' + A.slice(0, 12).map(function (x) { return '| ' + [x.k, (x.r.i >= 0 ? '#G' + x.r.i + ' ' : '') + cut(x.r.n, 36), cut(x.r.c, 90), md(x.r.t)].map(cell).join(' | ') + ' |'; }).join('\n') + (A.length > 12 ? '\n\n외 ' + (A.length - 12) + '개' : '') : '') + '\n\n메일 제목과 요약에 적힌 것만 봤습니다. 첨부 파일 안의 번호는 안 나옵니다.' + T0;
    };
    // 📇 고객사 사람들 — 메일을 보낸 바깥 주소(주소록에 있으면 같이)
    window._qaCustContacts = async function (q) {
        var d = await views(); if (!d) return null; var tk = (String(q).match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).map(function (x) { return x.toUpperCase(); }).filter(function (x) { return !/^(PM|EMAIL|MAIL)$/.test(x); }), V = d.V.filter(function (v) { var h = (' ' + v.name + ' ' + String((v.meta || {}).고객사 || '') + ' ').toUpperCase().replace(/[_>.,()]+/g, ' '); return tk.some(function (t) { return h.indexOf(' ' + t + ' ') >= 0; }); }).map(function (v) { return v.name; }); if (!V.length) return null; var low = tk.map(function (t) { return t.toLowerCase(); }), L = await mailsOf('senders', null, 800, function (o) { return /@/.test(o.se) ? 1 : 0; }), F = {};
        L.forEach(function (r) { var e = ((/([a-z0-9._%+\-]+@[a-z0-9.\-]+)/i.exec(r.se) || [])[1] || '').toLowerCase(); if (!e || /kortek|no.?reply/.test(e)) return; var dm = e.split('@')[1], own = low.some(function (t) { return dm.indexOf(t) >= 0; }); if (!own && !r.ps.some(function (p) { return V.indexOf(bare(p)) >= 0; })) return; (F[e] = F[e] || { e: e, n: r.se.replace(/\s*<.*$/, '').replace(/["<>]/g, '').trim() || e, k: 0, r: r, own: own }).k++; });
        var A = Object.keys(F).map(function (k) { return F[k]; }).sort(function (a, b) { return b.own - a.own || b.k - a.k; }), O = A.filter(function (x) { return x.own; }), Z = (O.length ? O : A); return '📇 **' + tk.join(' ') + ' 쪽 사람 ' + Z.length + '명**' + (O.length ? '' : ' — 그 회사 이름이 든 메일 주소가 없어, 그 프로젝트에 메일을 보낸 바깥 사람을 보여 드립니다') + (Z.length ? '\n\n| 이름 | 이메일 | 메일 | 마지막 | 최근 내용 |\n|---|---|---|---|---|\n' + Z.slice(0, 20).map(function (x) { return '| ' + [cut(x.n, 26), x.e, x.k + '건', md(x.r.t), cut(x.r.n, 36)].map(cell).join(' | ') + ' |'; }).join('\n') + (Z.length > 20 ? '\n\n외 ' + (Z.length - 20) + '명' : '') : '') + '\n\n메일을 보낸 적이 있는 사람만 나옵니다. 누가 정식 담당자인지는 적혀 있지 않습니다.' + T0;
    };
    // 📎 큰 첨부가 온 메일 — 요약에 적힌 용량
    window._qaBigFiles = async function (q) {
        var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null, L = (await mailsOf('bigf', ns && ns.length ? ns : null, 90, function (o) { return /\d+(\.\d+)?\s*(MB|GB)\b/i.test(o.raw + ' ' + o.sj) ? 1 : 0; })).map(function (r) { var tx = r.c + ' ' + r.d + ' ' + r.sj, m, re = /(\d+(?:\.\d+)?)\s*(MB|GB)\b/gi, s = 0; while ((m = re.exec(tx))) s = Math.max(s, +m[1] * (/G/i.test(m[2]) ? 1024 : 1)); var f = (/[\w가-힣()&@.,\-]+\.(?:zip|pdf|pptx?|xlsx?|step|stp|dwg|7z|rar|mp4|jpg|png)/i.exec(tx) || [''])[0]; return { r: r, s: s, f: f }; }).filter(function (x) { return x.s >= 5; }).sort(function (a, b) { return b.s - a.s; });
        return '📎 **큰 첨부가 온 메일 ' + L.length + '건** — 최근 90일, 5MB 넘는 것' + (L.length ? '\n\n| 용량 | 파일 | 메일 | 날짜 | 프로젝트 |\n|---|---|---|---|---|\n' + L.slice(0, 20).map(function (x) { return '| ' + [x.s >= 1024 ? (x.s / 1024).toFixed(1) + 'GB' : +x.s.toFixed(1) + 'MB', cut(x.f || '-', 40), (x.r.i >= 0 ? '#G' + x.r.i + ' ' : '') + cut(x.r.n, 36), md(x.r.t), x.r.ps[0]].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n메일 요약에 용량이 적힌 것만 나옵니다. 대용량 첨부는 받을 수 있는 기간이 지났을 수 있습니다.' + T0;
    };
    // ✅ "샘플 나갔나·유리 들어왔나·성적서 나왔어·로고 건 끝났어" — 끝났다는 말이 든 메일과 아직이라는 말이 든 메일 중 무엇이 더 최근인가
    window.QA_DONE_KINDS = window.QA_DONE_KINDS || [
        ['나간', /(나갔|보냈|출고\s*(됐|했|된)|발송\s*(됐|했|된)|출발\s*(했|됐)|부쳤)/, /발송(함|\s*완료|했|하였|됨|된)|출고\s*(완료|함|했|됨)|선적(함|\s*완료|됨)|Shipping\s*Notice|shipped|운송장|송장부번호|픽업\s*완료/i, /예정|출고\s*요청|발송\s*요청|준비|대기|지연|보류|문의/],
        ['들어온', /(들어왔|입고\s*(됐|됬|했|된)|도착\s*(했|됐)|받았|(?:^|\s)왔(?:나|어))/, /입고\s*(완료|됨|되었|됐|하였)|수령(함|하였|했|\s*완료)|도착(함|\s*완료|했|하였)|입수|전달\s*완료/i, /입고\s*(예정|요청|지연|일정)|발주|대기|지연|도착\s*예정|문의/],
        ['나온', /(나왔|나옴|떴|발행\s*(됐|했)|받았)/, /발행(함|\s*완료|됨|됐)|최종\s*(발행|승인|본)|배포|첨부\s*(발송|송부)|전달(함|했|하였|\s*완료)|승인(함|했|하였|\s*완료)|합격|통과/i, /draft|초안|검토\s*요청|예정|진행\s*중|대기|요청|문의|누락/i],
        ['정한', /(정했|정해졌|정해진|결정\s*(됐|했|났)|골랐|선정\s*(됐|했))/, /선정\s*(완료|됨|함)|확정|결정(됨|됐|함|하였)|최종\s*선정됨|채택|승인(함|했|하였|됨|을\s*통보|\s*통보)/, /검토|미정|비교|회신\s*필요|확인\s*(필요|요청)|요청|견적|후보|예정/],
        ['끝난', /(끝났|끝남|해결\s*(됐|했|된)|마무리|완료\s*(됐|했)|정리\s*(됐|했)|확정\s*(됐|했)|승인\s*(났|됐|받았)|됐어|됐나)/, /완료|승인(함|했|하였|을\s*통보|\s*통보)|해결|종료|확정(함|됨|됐|했)|마무리|이상\s*없/i, /검토\s*요청|예정|진행\s*중|대기|미정|보류|요청|문의|지연|확인\s*필요/]];
    function doneKind(q) { return window.QA_DONE_KINDS.filter(function (k) { return k[1].test(q); })[0] || null; }
    var DONE_STOP = /^(정했|정해|결정|골랐|선정|나갔|보냈|들어|나왔|도착|받았|나왔|끝났|해결|완료|마무리|됐|출고|발송|입고|승인(?!원)|확정|정리|아직|이제|벌써|혹시|언제)|^(건|거|것|일|다|좀|그거)$|^(했|왔)/;
    window._qaDoneYet = async function (q) {
        var K = doneKind(q), d = await views(); if (!K || !d) return null; var qN = q.replace(/(^|\s)(TPR|MVD|TVD|BTN|PTD)(?=\s|$)/ig, ' '), ns = projIn(qN) ? (await projNames(qN, d.V)).slice(0, 4) : [], U = unitsIn(q), W = askWords(q).map(function (w) { return w.replace(/(건|거)$/, '') || w; }).filter(function (w) { return w.length >= 2 && !DONE_STOP.test(w) && U.indexOf(w.toUpperCase()) < 0; }); if (/(^|\s)UL(\s|$)/i.test(q) && !W.some(function (w) { return /^ul$/i.test(w); })) W.unshift('UL'); if (ns.length) W = W.filter(function (w) { return !/[a-z]/i.test(w) || !ns.some(function (n) { return n.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); }); if (W.length > 1) W = W.filter(function (w) { return !/^(업체|회사|공급사|제조사)$/.test(w); }); var od = (/(\d)\s*차(?=\s|$|로|분|물)/.exec(q) || [])[1]; W = W.slice(0, 3); var bk = null; if (!W.length) { bk = ns.length && { '나간': ['출고', /출고|출하|발송|선적|shipment|shipping/i], '들어온': ['입고', /입고|도착|수령/] }[K[0]]; if (!bk) return null; W = [bk[0]]; }
        var R = bk ? [bk[1]] : W.map(topicRx), UR = U.map(function (u) { return u === 'TPR' ? /TPR|topper|토퍼/i : new RegExp(u, 'i'); }).concat(od ? [new RegExp(od + '\\s*차' + (od === '1' ? '|첫\\s*번째' : od === '2' ? '|두\\s*번째' : ''))] : []), L = await mailsOf('done:' + W.join('+') + U.join('+') + (od || ''), ns.length ? ns : null, 60, function (o) { var t = o.n + ' ' + o.sj, b = t + ' ' + o.c, h = R.filter(function (r) { return r.test(b); }).length; return h === R.length && UR.every(function (r) { return r.test(b + ' ' + o.d + ' ' + o.raw); }) ? (R.some(function (r) { return r.test(t); }) ? 2 : 1) : 0; }); if (!L.length) return ns.length ? '❓ **' + W.join(' ') + '** — ' + ns.join(', ') + ' 의 최근 60일 메일에 이 이야기가 없어 ' + K[0] + ' 것인지 알 수 없습니다.' + T0 : null;
        var NEG = /못\s*(하|해|함|했)|되지\s*(못|않)|지\s*않|안\s*(됨|됐|된)|미\s*(완료|입고|발송|확인|승인|도착)|불가|실패/, near = function (t) { var m, re = new RegExp(K[2].source, 'gi'); while ((m = re.exec(t))) { var a = t.slice(Math.max(0, m.index - 45), m.index + m[0].length + 12); if (NEG.test(a.slice(-40)) || !R.some(function (r) { return r.test(a); })) continue; if (K[0] === '나간' && /라벨|자료|파일|문서|도면|사진/.test(a) && !/라벨|자료|파일|문서|도면|사진/.test(W.join(' '))) continue; return true; } return false; };
        var T2 = L.filter(function (r) { return r.k === 2; }), P0 = T2.length ? T2 : L, v = function (r) { var t = r.n + ' ' + r.c, dn = near(r.n + '. ' + r.c), pd = K[3].test(r.n) || NEG.test(r.c) || (!dn && K[3].test(t + ' ' + r.d)); return pd && K[3].test(r.n) ? 'p' : dn ? 'd' : pd ? 'p' : ''; }, D = P0.filter(function (r) { return v(r) === 'd'; })[0], N = P0.filter(function (r) { return v(r) === 'p'; })[0], lab = (od ? od + '차 ' : '') + W.join(' '), hd, pst = ''; if (N && (!D || D.t < N.t)) { var md9 = /(?:(20\d\d)[-.\/년]\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(N.c + ' ' + N.d), t9 = md9 ? +new Date(md9[1] ? +md9[1] : new Date().getFullYear(), +md9[2] - 1, +md9[3]) : 0; if (t9 && t9 >= N.t && t9 < t00()) pst = '\n- 그 메일에 적힌 날(' + md(t9 + 36e5) + ')은 이미 지났고 그 뒤 소식이 메일에 없습니다. 이미 ' + K[0].replace(/ㄴ$/, '') + ' 것일 수도 있습니다.'; }
        if (D && (!N || D.t >= N.t)) hd = '✅ **' + lab + ' — ' + K[0] + ' 것으로 보입니다** (' + md(D.t) + ' ' + cut(D.n, 40) + ')'; else if (N && !D && !T2.length && L.length < 3) hd = '❓ **' + lab + ' — 판단할 수 없습니다** (이 이야기가 제목에 있는 메일이 없고, 지나가듯 적힌 것만 ' + L.length + '건)'; else if (N && !D) hd = '⏳ **' + lab + ' — 아직인 것으로 보입니다** (가장 최근은 ' + md(N.t) + ' ' + cut(N.n, 40) + ')'; else if (D && N) hd = '🔄 **' + lab + ' — 한 번 ' + K[0] + ' 적이 있고(' + md(D.t) + ' ' + cut(D.n, 34) + '), 그 뒤에 새로 진행 중인 것이 있습니다** (' + md(N.t) + ' ' + cut(N.n, 34) + ')'; else hd = '❓ **' + lab + ' — 끝났다는 말도 아직이라는 말도 없어 판단할 수 없습니다**'; if (bk) { hd = '📦 **' + bk[0] + ' 이야기가 ' + L.length + '건이라 하나로 답할 수 없습니다** — 무엇을 말하는지(샘플·양산·인증 시료) 적어 주시면 판정해 드립니다' + (D ? '\n- 가장 최근에 ' + K[0] + ' 것: ' + md(D.t) + ' ' + cut(D.n, 50) : '') + (N ? '\n- 가장 최근에 아직인 것: ' + md(N.t) + ' ' + cut(N.n, 50) : ''); pst = ''; }
        var S9 = []; [D, N].concat(P0.slice(0, 4)).forEach(function (r) { if (r && S9.indexOf(r) < 0) S9.push(r); }); S9.sort(function (a, b) { return b.t - a.t; }); return hd + (ns.length ? '\n- ' + ns.join(', ') : '') + (/(^|\s)(다|모두|전부)\s/.test(q) && D ? '\n- **전부인지는 알 수 없습니다** — 메일 한 건에 끝났다고 적힌 것이고, 다른 품목은 따로 봐야 합니다' : '') + pst + '\n\n**근거 메일** (60일 안 ' + L.length + '건 중)\n' + S9.slice(0, 5).map(function (r) { return mline(r, r.c); }).join('\n') + '\n\n메일에 적힌 말로 짐작한 것입니다. 여러 건이 섞여 있을 수 있으니 근거 메일을 확인해 주세요.' + T0;
    };
    // 📍 그 사람 지금 어디 — 오늘·어제 노트의 종류 + 출장 신청·출장 이야기
    window._qaWhereIs = async function (q) {
        await ident(); var nm = namesIn(q)[0]; if (!nm) return null; var r0 = roster().filter(function (x) { return x.name === nm; })[0], k0 = r0 && String(r0.key || '').toLowerCase(), NM2 = { work: '근무', leave: '휴가', half: '반차', trip: '출장', training: '교육' }, A = []; if (k0) for (var i = 0; i < 3; i++) { var dd = ymd(t00() - i * DAY + 36e5), o = (await window.dailyLoadDay(dd) || []).filter(function (x) { return String(x.key || x.userKey || '').toLowerCase() === k0; })[0]; if (o) A.push('- ' + dd.slice(5) + ' 일일 노트: ' + (NM2[o.dayType] || o.dayType || '근무')); }
        var M = (await mailsOf('trip', null, 30, function (o) { return /출장|귀국|복귀/.test(o.n + ' ' + o.c + ' ' + o.d) ? 1 : 0; })).filter(function (r) { return (r.se + ' ' + r.n + ' ' + r.c + ' ' + r.d).indexOf(nm) >= 0; }), tr = ''; try { tr = String(await window._qaTrips(nm + ' 출장') || ''); } catch (e) { tr = ''; } var tl = tr.split('\n').filter(function (l) { return /^\|/.test(l) && l.indexOf(nm) >= 0; }).slice(0, 2).map(function (l) { var c = l.split('|').map(function (x) { return x.trim(); }); return '- ' + c[2] + ' 출장 신청(' + c[3] + '): ' + c[4]; });
        return '📍 **' + nm + '** 님이 지금 어디 있는지는 앱이 알 수 없습니다. 짐작할 만한 것만 모았습니다.\n' + (A.join('\n') || '- 최근 사흘 일일 노트 없음') + (tl.length ? '\n' + tl.join('\n') : '') + (M.length ? '\n\n**출장 이야기가 나온 메일**\n' + M.slice(0, 3).map(function (r) { return mline(r, r.c); }).join('\n') : '') + T0;
    };
    // 🙋 내가 누구한테 부탁했더라 — 내가 보냈거나 내 이름이 나온 메일에서 그 말로
    window._qaAskedWhom = async function (q) {
        await ident(); var me = (person('') || {}).name || '', mk = meKey(), W = askWords(q).filter(function (w) { return !/^(뽑아|해달|달라|누구|했지|했더|부탁|요청|시켰|맡겼|보냈|말했|한거|한건)/.test(w); }), N9 = (q.match(/\d+\s*(세트|set|대|개|ea|장)/i) || [])[0]; if (!W.length && !N9) return null; var R = W.slice(0, 4).map(topicRx), nr = N9 && new RegExp(N9.replace(/\s*(세트|set)$/i, '') + '\\s*(세트|set|대|개|ea|장)', 'i');
        var L = (await mailsOf('askedwhom', null, 60, function () { return 1; })).map(function (r) { var t = r.n + ' ' + r.sj + ' ' + r.c + ' ' + r.d, s = R.filter(function (x) { return x.test(t); }).length + (nr && nr.test(t) ? 1.5 : 0), mine = r.se.toLowerCase().indexOf(mk + '@') >= 0 || (me && r.se.indexOf(me) >= 0); return { r: r, s: s ? s + (mine ? 1 : 0) : 0, mine: mine }; }).filter(function (x) { return x.s >= 2; }).sort(function (a, b) { return b.s - a.s || b.r.t - a.r.t; }).slice(0, 4); if (!L.length) return null; var who = (/([가-힣]{2,4})\s*(책임매니저|책임|선임|매니저|팀장|부장|이사|님)/.exec(L[0].r.d) || [])[1];
        return '🙋 **' + (who && who !== me ? who + ' 님에게 부탁하신 것 같습니다' : '이 메일들 중 하나로 보입니다') + '** — ' + md(L[0].r.t) + ' ' + cut(L[0].r.n, 40) + '\n\n' + L.map(function (x) { return mline(x.r, (x.mine ? '(내가 보낸 메일) ' : '') + (x.r.d || x.r.c)); }).join('\n') + '\n\n받는 사람은 메일 요약의 할 일에서 봤습니다.' + T0;
    };
    // ⏳ "그거 언제 끝나·언제 나와·언제 돼" — 그 이야기가 든 메일에서 앞으로의 날짜가 적힌 문장
    window._qaWhenTopic = async function (q) {
        var d = await views(); if (!d) return null; var ns = projIn(q) ? (await projNames(q, d.V)).slice(0, 5) : [], W = askWords(q).filter(function (w) { return !/^(끝|나와|나오|돼|되|가능|다시|하는|언제|정도|쯤|마무리|완료)/.test(w); }).map(function (w) { return w.replace(/(하는|한|할)?(거|건|것)$/, '') || w; }).filter(function (w) { return w.length >= 2; }).slice(0, 3); if (!W.length) return null; var R = W.map(topicRx), y = new Date().getFullYear(), L = await mailsOf('when:' + W.join('+'), ns.length ? ns : null, 45, function (o) { var t = o.n + ' ' + o.sj + ' ' + o.c + ' ' + o.d; return String(R.filter(function (r) { return r.test(t); }).length || '') || 0; }), mx = Math.max.apply(null, L.map(function (r) { return +r.k; }).concat([0])); if (!mx) return null; L = L.filter(function (r) { return +r.k === mx; });
        var H = []; L.forEach(function (r) { (r.c + '. ' + r.d).split(/(?<=[.。])\s+|\n/).forEach(function (z) { var m, re = /(?:(20\d\d)[-.\/년]\s*)?(?<!\d)(\d{1,2})\s*[-.\/월]\s*(\d{1,2})\s*일?(?!\d)/g; while ((m = re.exec(z))) { var mo = +m[2], dd = +m[3]; if (mo < 1 || mo > 12 || dd < 1 || dd > 31 || (!/월|일/.test(m[0]) && !/까지|예정|완료|시작/.test(z))) continue; var t = +new Date(m[1] ? +m[1] : y + (mo < new Date().getMonth() - 5 ? 1 : 0), mo - 1, dd); if (t < t00() - DAY || t > t00() + 200 * DAY) continue; H.push({ t: t, z: z.trim(), r: r }); break; } }); });
        var sn = {}; H = H.filter(function (x) { var k = x.t + x.r.n; if (sn[k]) return false; sn[k] = 1; return true; }).sort(function (a, b) { return b.r.t - a.r.t || a.t - b.t; }); return '⏳ **' + (ns.length ? ns.slice(0, 3).join(', ') + ' ' : '') + '"' + W.join(' ') + '"** — ' + (H.length ? '앞으로의 날짜가 적힌 곳 ' + H.length + '군데' : '**끝나는 날이 적힌 메일이 없습니다**') + (H.length ? '\n' + H.slice(0, 6).map(function (x) { return '- **' + md(x.t + 36e5) + '** — ' + cut(x.z, 150) + '\n  - ' + md(x.r.t) + ' ' + cut(x.r.n, 40) + ' · ' + x.r.ps[0]; }).join('\n') : '') + '\n\n**가장 최근 이야기**\n' + L.slice(0, 3).map(function (r) { return mline(r, r.b || r.c); }).join('\n') + T0;
    };
    // 👷 그 건 누가 하고 있나 — 그 이야기 메일의 할 일에 적힌 이름 + 보낸 사람
    window._qaWhoDoing = async function (q) {
        var d = await views(); if (!d) return null; var ns = projIn(q) ? (await projNames(q, d.V)).slice(0, 5) : [], W = askWords(q).map(function (w) { return w.replace(/(건|거)$/, '') || w; }).filter(function (w) { return w.length >= 2 && !/^(누가|누구|하고|맡고|맡아|담당|진행|있|하는|처리|지금|요즘)/.test(w); }).slice(0, 3); if (!W.length) return null; var R = W.map(topicRx), L = await mailsOf('whodo:' + W.join('+'), ns.length ? ns : null, 45, function (o) { var t = o.n + ' ' + o.sj + ' ' + o.c; return R.every(function (r) { return r.test(t); }) ? 1 : 0; }); if (!L.length) return null;
        var P9 = {}, add = function (n, r, k) { var o = P9[n] = P9[n] || { n: n, d: 0, s: 0, r: r }; o[k]++; }; L.forEach(function (r) { var m, re = /([가-힣]{3})\s*(?:책임매니저|책임|선임|매니저|팀장|부장|이사|수석|님)/g, sn = {}; while ((m = re.exec(r.d))) { if (sn[m[1]]) continue; sn[m[1]] = 1; add(m[1], r, 'd'); } var s = (/([가-힣]{3})/.exec(r.se.replace(/<.*$/, '')) || [])[1]; if (s) add(s, r, 's'); });
        var K = Object.keys(P9).map(function (k) { return P9[k]; }).sort(function (a, b) { return b.d * 2 + b.s - (a.d * 2 + a.s); }); if (!K.length) return null; return '👷 **' + (ns.length ? ns.slice(0, 2).join(', ') + ' ' : '') + '"' + W.join(' ') + '" 건은 ' + K.slice(0, 2).map(function (x) { return x.n; }).join(', ') + ' 님이 가장 많이 나옵니다** — 최근 45일 메일 ' + L.length + '건\n\n| 이름 | 할 일에 적힘 | 메일을 보냄 | 마지막 |\n|---|---|---|---|\n' + K.slice(0, 8).map(function (x) { return '| ' + [x.n, x.d + '건', x.s + '건', md(x.r.t) + ' ' + cut(x.r.n, 40)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n**가장 최근 할 일**\n' + L.filter(function (r) { return r.d; }).slice(0, 3).map(function (r) { return mline(r, r.d); }).join('\n') + '\n\n메일에 이름이 나온 횟수로 본 것이라 정식 담당자와 다를 수 있습니다.' + T0;
    };
    // 🔀 "Proto A 때랑 Proto B 때 나온 문제" — 간트의 단계 기간에 새로 생긴 JIRA 이슈와 메일에 적힌 막힌 일
    window._qaStageTrouble = async function (q) {
        var d = await views(), n = d && (projIn(q) ? (await projNames(q, d.V))[0] : bare(window.currentDriveFileName || '')), v = d && d.V.filter(function (x) { return x.name === n; })[0]; if (!v) return null;
        var A = []; q.replace(/(proto|프로토|시제품)\s*([a-e])(?![a-z])|(^|[^a-z])(es|pp|mp|양산|파일럿)(?![a-z])/ig, function (m, p, l, b, s) { var k = l ? 'PROTO ' + l.toUpperCase() : /es/i.test(s) ? 'ES' : /pp|파일럿/i.test(s) ? 'PP' : 'MP', rx = l ? new RegExp('PROTO\\s*(SPL)?\\s*' + l + '(?![a-z])', 'i') : k === 'ES' ? /(^|[^A-Z])ES([^A-Z]|$)/i : k === 'PP' ? /(^|[^A-Z])PP([^A-Z]|$)|PILOT/i : /MASS|(^|[^A-Z])MP([^A-Z]|$)|양산/i; if (!A.some(function (x) { return x.k === k; })) A.push({ k: k, rx: rx }); return m; }); if (A.length < 2) return null; A = A.slice(0, 3);
        A.forEach(function (a) { a.m = (v.ms || []).filter(function (m) { return a.rx.test(m.name) && !/RELIAB|TEST|시험/i.test(m.name); })[0]; }); if (A.some(function (a) { return !a.m; })) return '🔀 **' + n + '** 간트에 ' + A.filter(function (a) { return !a.m; }).map(function (a) { return a.k; }).join(', ') + ' 단계 날짜가 없어 나눠 볼 수 없습니다.' + T0;
        var J = null; try { J = await teamJira('ORDER BY created DESC', 800); } catch (e) { J = null; } var JI = J ? J.I.filter(function (i) { return J.own(i) === n; }) : [], M = await mailsOf('stgtr', [n], 900, function (o) { return String(o.b || '').length > 8 ? 1 : 0; }), fm = (await mailsOf('stgfirst', [n], 1500, function () { return 1; })).slice(-1)[0], inn = function (t, a) { return t >= a.m.at && t < Math.max(a.m.end, a.m.at) + DAY; };
        return '🔀 **' + n + ' — ' + A.map(function (a) { return a.k; }).join(' 와 ') + ' 때 나온 문제**\n\n' + A.map(function (a) { var j = JI.filter(function (i) { return inn(+new Date(i.created), a); }), m = M.filter(function (r) { return inn(r.t, a); }), fut = a.m.at > t00(); return '**' + a.k + '** (' + ymd(a.m.at + 36e5) + ' ~ ' + ymd(a.m.end + 36e5) + ')' + (fut ? ' — 아직 시작 전입니다' : '\n- 새로 생긴 JIRA 이슈 ' + (J ? j.length + '건 (안 끝난 것 ' + j.filter(function (i) { return !i.resolution; }).length + ')' : '확인 못 함') + ' · 막힌 일이 적힌 메일 ' + m.length + '건' + (j.length ? '\n' + j.slice(0, 5).map(function (i) { return '  - ' + i.key + ' ' + cut(i.summary, 70) + (i.resolution ? ' ✅' : ''); }).join('\n') : '') + (m.length ? '\n' + m.slice(0, 4).map(function (r) { return '  - ' + md(r.t) + ' ' + cut(r.n, 40) + ' — ' + cut(r.b, 90); }).join('\n') : '')); }).join('\n\n') + '\n\n간트의 단계 날짜로 나눴습니다. 단계가 겹치면 같은 문제가 양쪽에 들어갑니다. ✅ 는 끝난 이슈입니다.' + (fm && A.some(function (a) { return a.m.at < fm.t - 7 * DAY; }) ? ' **이 프로젝트에 남은 첫 메일이 ' + ymd(fm.t) + ' 이라 그 전 단계의 문제는 앱에 없습니다** — 0건이 문제가 없었다는 뜻은 아닙니다.' : '') + T0;
    };
    // 🏭 내역은 같은데 제조사·코드가 다른 부품 — 저장된 BOM 끼리
    window._qaSameSpecMaker = async function () {
        var g = await window._qaSourcesFor('모든 프로젝트 업무'); if (!g || !g.srcs) return null; var M = {}, nb = 0; g.srcs.forEach(function (s) { var b = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}, any = false; Object.keys(b).forEach(function (u) { ((b[u] || {}).rows || []).forEach(function (r) { var k = r && r.IDNRK && String(r.OJTXP || '').replace(/\s+/g, ' ').trim().toUpperCase(), mk = r && String(r.MFRPN || '').trim(); any = true; if (!k || k.length < 8 || !mk) return; var o = M[k] = M[k] || {}; (o[mk] = o[mk] || { c: {}, p: {} }).c[r.IDNRK] = 1; o[mk].p[bare(s.file)] = 1; }); }); if (any) nb++; });
        var L = Object.keys(M).filter(function (k) { return Object.keys(M[k]).length > 1; }); return '🏭 **내역은 같은데 제조사가 다른 부품 — ' + L.length + '가지**' + (L.length ? '\n\n| 내역 | 제조사 · 코드 · 프로젝트 |\n|---|---|\n' + L.slice(0, 20).map(function (k) { return '| ' + [cut(k, 55), Object.keys(M[k]).map(function (m) { var o = M[k][m], p = Object.keys(o.p); return m + ' · ' + Object.keys(o.c).slice(0, 2).join(', ') + ' · ' + p[0] + (p.length > 1 ? ' 외 ' + (p.length - 1) : ''); }).join(' / ')].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 20 ? '\n\n외 ' + (L.length - 20) + '가지' : '') : '') + '\n\nBOM 이 앱에 저장된 프로젝트 ' + nb + '개만 봤습니다. 자재 코드가 같으면 제조사도 같아서 내역 글자로 견줬고, 실제로 사 오는 공급업체는 SAP 에서 봐야 합니다.' + T0;
    };
    // 📎 빠뜨렸거나 틀려서 다시 보낸 메일
    window._qaResent = async function (q) {
        await ident(); var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : [], mk = meKey(), L = await mailsOf('resent', ns.length ? ns : null, 90, function (o) { var h = o.n + ' ' + o.c, m = /(첨부|자료|파일|내용|도면|라벨)[^.]{0,25}(누락|빠뜨|빠졌|빠져|보이지\s*않)|재송부|재전송|재첨부|다시\s*(보내|송부|전달|첨부)|resend|re-?sent/i.exec(h); return m ? m[0] : 0; }), mine = L.filter(function (r) { return r.se.toLowerCase().indexOf(mk + '@') >= 0; }); if (/내가|제가|나는/.test(q)) L = mine;
        return '📎 **빠뜨렸거나 다시 보냈다고 적힌 메일** — ' + (ns.length ? ns.join(', ') + ', ' : '') + '최근 90일 ' + L.length + '건' + (/내가|제가|나는/.test(q) ? ' (내가 보낸 것)' : ' (내가 보낸 것 ' + mine.length + ')') + (L.length ? '\n' + L.slice(0, 8).map(function (r) { return mline(r, r.c); }).join('\n') + (L.length > 8 ? '\n- 외 ' + (L.length - 8) + '건' : '') : '') + T0;
    };
    // 🧪 시험 — 통과했다는 메일과 떨어졌다는 메일을 나눠서
    window._qaTestSplit = async function (q) {
        var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : [], TX = /시험|테스트|\btest|신뢰성|진동|고온|고습|낙하|ESD|EMI|EMC/i, FX = /불합격|통과\s*(하지\s*)?못|미통과|실패|\bfail|\bNG\b|미달|기준\s*초과|불만족|깨짐|파손|무너짐|떨어짐/i, PX = /합격|통과|\bpass(ed)?\b|이상\s*(이\s*)?없(음|었|이)|유효성이?\s*확인|문제\s*없(음|었)/i, NX = /예정|요청|필요|여부|확인되지|하면|경우|위해|목표/;
        var L = await mailsOf('tsplit', ns.length ? ns : null, 90, function (o) { var t = o.n + '. ' + o.c + '. ' + o.b; if (!TX.test(t)) return 0; var f = t.split(/[.。\n]/).some(function (z) { return FX.test(z); }), p = t.split(/[.。\n]/).some(function (z) { return TX.test(t) && PX.test(z) && !FX.test(z) && !NX.test(z); }); return f ? 'f' : p ? 'p' : 0; }), P = L.filter(function (r) { return r.k === 'p'; }), N = L.filter(function (r) { return r.k === 'f'; }), box = function (X) { return X.length ? X.slice(0, 7).map(function (r) { return mline(r, r.k === 'f' ? r.b || r.c : r.c); }).join('\n') + (X.length > 7 ? '\n- 외 ' + (X.length - 7) + '건' : '') : '- 없음'; };
        return '🧪 **시험 결과 나눠 보기** — ' + (ns.length ? ns.join(', ') + ', ' : '우리 팀 프로젝트, ') + '최근 90일\n\n**✅ 통과했다고 적힌 것 ' + P.length + '건**\n' + box(P) + '\n\n**❌ 떨어졌거나 문제가 났다고 적힌 것 ' + N.length + '건**\n' + box(N) + '\n\n메일에 적힌 말로 나눈 것이라 시험 성적서를 대신하지 못합니다. 떨어진 뒤 다시 통과한 것이 양쪽에 나올 수 있습니다.' + T0;
    };
    // 🌱 새로 생긴 프로젝트 — 등록한 날은 앱에 없어서 첫 메일과 첫 단계로 본다
    window._qaNewProj = async function (q) {
        var d = await views(); if (!d) return null; var nw = new Date(), w = /이번\s*달|이달|금월/.test(q) ? [+new Date(nw.getFullYear(), nw.getMonth(), 1), t00() + DAY, '이번 달'] : /(지난|저번)\s*달|전월/.test(q) ? [+new Date(nw.getFullYear(), nw.getMonth() - 1, 1), +new Date(nw.getFullYear(), nw.getMonth(), 1), '지난달'] : /올해/.test(q) ? [+new Date(nw.getFullYear(), 0, 1), t00() + DAY, '올해'] : dayRange(q, true) || [t00() - 30 * DAY, t00() + DAY, '최근 30일'], F9 = {}; (await mailsOf('newproj', null, 1500, function () { return 1; })).forEach(function (r) { r.ps.forEach(function (p) { if (!F9[p] || r.t < F9[p].t) F9[p] = r; }); });
        var A = d.V.filter(function (v) { return F9[v.name] && F9[v.name].t >= w[0] && F9[v.name].t < w[1]; }), B = d.V.filter(function (v) { var m = (v.ms || []).slice().sort(function (a, b) { return a.at - b.at; })[0]; v._m1 = m; return m && m.at >= w[0] && m.at < w[1]; }); return '🌱 **' + w[2] + ' 새로 시작한 것으로 보이는 프로젝트**\n\n**첫 메일이 이때 들어온 것** ' + A.length + '개\n' + (A.length ? A.map(function (v) { return '- **' + v.name + '** — ' + md(F9[v.name].t) + ' ' + cut(F9[v.name].n, 45) + (v.pm ? ' · PM ' + v.pm : ''); }).join('\n') : '- 없음') + '\n\n**간트의 첫 단계가 이때 시작한 것** ' + B.length + '개\n' + (B.length ? B.map(function (v) { return '- **' + v.name + '** — ' + md(v._m1.at + 36e5) + ' ' + v._m1.name + (v.pm ? ' · PM ' + v.pm : ''); }).join('\n') : '- 없음') + '\n\n앱에는 프로젝트를 등록한 날이 남아 있지 않아 이 두 가지로 짐작했습니다.' + T0;
    };
    // 🐢 내가 늦게 답한 메일 — 같은 제목에서 남의 메일 뒤 내 메일까지 걸린 날
    window._qaMySlow = async function () {
        await ident(); var mk = meKey(), G = {}, key = function (s) { return String(s).replace(/^(\s*(re|fw|fwd|답장|전달|회신)\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').trim().toLowerCase(); }; (await mailsOf('myslow', null, 90, function () { return 1; })).forEach(function (r) { var k = key(r.sj); if (k.length >= 6) (G[k] = G[k] || []).push(r); });
        var R = []; Object.keys(G).forEach(function (k) { var w = null; G[k].sort(function (a, b) { return a.t - b.t; }).forEach(function (r) { if (r.se.toLowerCase().indexOf(mk + '@') >= 0) { if (w) R.push({ a: w, b: r, d: (r.t - w.t) / DAY }); w = null; } else if (!w) w = r; }); }); if (!R.length) return '🐢 최근 90일에 받은 메일과 내 답이 같은 제목으로 짝지어지는 것이 없어 걸린 날을 잴 수 없습니다.' + T0; R.sort(function (a, b) { return b.d - a.d; }); var mid = R[Math.floor(R.length / 2)].d;
        return '🐢 **내가 답하기까지 오래 걸린 메일** — 최근 90일에 짝지어진 ' + R.length + '건, 가운데 값 ' + (mid < 1 ? '같은 날' : Math.round(mid) + '일') + '\n\n| 걸린 날 | 받은 메일 | 보낸 사람 | 내 답 | 프로젝트 |\n|---|---|---|---|---|\n' + R.slice(0, 10).map(function (x) { return '| ' + [x.d < 1 ? '같은 날' : Math.round(x.d) + '일', md(x.a.t) + ' ' + cut(x.a.n, 34), cut(x.a.se.replace(/<.*$/, '').trim(), 22), md(x.b.t), cut(x.a.ps[0], 28)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n같은 제목에서 남의 메일 뒤 내가 처음 보낸 메일까지 쟀습니다. 주말이 들어 있고, 답이 필요 없던 메일도 섞일 수 있습니다.' + T0;
    };
    // ⏭ 그 프로젝트의 다음 단계 — 간트의 단계 날짜
    window._qaNextStage = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var V = d.V.filter(function (v) { return ns.indexOf(v.name) >= 0; }).slice(0, 8);
        return '⏭ **다음 단계**\n\n| 프로젝트 | 지금 단계 | 다음 단계 | 시작 | 남은 날 | PM |\n|---|---|---|---|---|---|\n' + V.map(function (v) { var M = (v.ms || []).slice().sort(function (a, b) { return a.at - b.at; }), c = M.filter(function (m) { return m.at <= t00() && m.end >= t00(); }), n = M.filter(function (m) { return m.at > t00(); })[0]; return '| ' + [v.name, c.length ? c.slice(-2).map(function (m) { return m.name + ' (~' + md(m.end + 36e5) + ')'; }).join(', ') : '-', n ? n.name : '남은 단계 없음', n ? ymd(n.at + 36e5) : '-', n ? 'D-' + Math.round((n.at - t00()) / DAY) : '-', v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n간트에 적힌 단계 날짜입니다.' + T0;
    };
    // 🪐 그 프로젝트에 최근 등록된 JIRA 이슈 N개
    window._qaProjLatest = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], J = ns.length ? await teamJira('ORDER BY created DESC', 800) : null; if (!J) return null; var N = Math.min(20, +((/(\d{1,2})\s*(개|건)/.exec(q) || [])[1] || (/하나|한\s*개/.test(q) ? 1 : 5))), L = J.I.filter(function (i) { return ns.indexOf(J.own(i)) >= 0; }).sort(function (a, b) { return String(b.created).localeCompare(String(a.created)); }), byN = '', tk = (q.match(/[A-Za-z]{4,}/g) || []).filter(function (w) { return !/^jira$/i.test(w); })[0]; if (!L.length && tk) { try { var X = await jiraOpen('summary ~ "' + tk + '" ORDER BY created DESC', 60); L = (X && X.issues || []).slice(); byN = X ? tk.toUpperCase() : ''; } catch (e) { L = []; } } var nk = d.V.filter(function (v) { return ns.indexOf(v.name) >= 0 && !(v.keys || []).length; }).map(function (v) { return v.name; });
        return '🪐 **' + (ns.length > 2 ? ns.slice(0, 2).join(', ') + ' 외 ' + (ns.length - 2) : ns.join(', ')) + ' — 최근 등록된 JIRA 이슈 ' + Math.min(N, L.length) + '건**' + (byN ? '\n\n개요에 JIRA 코드가 없어 제목에 "' + byN + '" 가 든 이슈를 찾았' + (L.length ? '습니다' : '지만 하나도 없습니다') : '') + (L.length ? '\n\n| 이슈 | 제목 | 상태 | 담당 | 등록 | 프로젝트 |\n|---|---|---|---|---|---|\n' + L.slice(0, N).map(function (i) { return '| ' + [i.key, cut(i.summary, 60), i.resolution ? '끝남' : i.status || '-', i.assignee || '-', String(i.created).slice(0, 10), J.own(i) || i.projectName || String(i.key).split('-')[0]].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > N ? '\n\n모두 ' + L.length + '건입니다.' : '') : '') + (nk.length ? '\n\n개요에 JIRA 코드가 없어 볼 수 없는 프로젝트: ' + nk.join(', ') : '') + J9;
    };
    // 🚧 그 사람이 맡은 것 중 막힌 일 — PM 프로젝트의 막힌 일 + 담당 중인 오래된 JIRA
    window._qaPersonBlocked = async function (q) {
        var nm = namesIn(q)[0], d = nm && await views(); if (!d) return null; var P = d.V.filter(function (v) { return String(v.pm || '').indexOf(nm) >= 0; }), B = []; P.forEach(function (v) { (v.blocked || []).forEach(function (b) { B.push({ p: v.name, n: String(b.name || b.title || b.text || b.n || '') }); }); }); var J = null; try { J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 800); } catch (e) { J = null; } var I = J ? J.I.filter(function (i) { return String(i.assignee || '').indexOf(nm) >= 0; }) : [], M = (await mailsOf('pblk', null, 14, function (o) { return String(o.b || '').length > 8 ? 1 : 0; })).filter(function (r) { return String(r.d).indexOf(nm) >= 0; });
        return '🚧 **' + nm + '** — 맡은 프로젝트 ' + P.length + '개의 막힌 일 ' + B.length + '건 · 담당 중인 안 끝난 JIRA ' + (J ? I.length + '건' : '확인 못 함') + (B.length ? '\n\n**막힌 일**\n' + B.slice(0, 10).map(function (b) { return '- ' + cut(b.n, 70) + ' — ' + b.p; }).join('\n') : '') + (I.length ? '\n\n**담당 중인 JIRA** (오래된 것부터)\n' + I.slice(0, 8).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 65) + ' — ' + Math.round((t00() - +new Date(i.created)) / DAY) + '일째 · ' + J.own(i); }).join('\n') : '') + (M.length ? '\n\n**최근 2주 메일에서 ' + nm + ' 님이 풀어야 한다고 적힌 것** ' + M.length + '건\n' + M.slice(0, 5).map(function (r) { return mline(r, r.b + ' → ' + r.d); }).join('\n') : '') + T0;
    };
    // 🙋 그 프로젝트의 막힌 것을 누가 풀어야 하나
    window._qaWhoUnblock = async function (q) {
        var d = await views(), ns = d ? (await projNames(q, d.V)).slice(0, 3) : []; if (!ns.length) return null; var V = d.V.filter(function (v) { return ns.indexOf(v.name) >= 0; }), J = null; try { J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 800); } catch (e) { J = null; } var I = J ? J.I.filter(function (i) { return ns.indexOf(J.own(i)) >= 0; }) : [], M = await mailsOf('whoub', ns, 45, function (o) { return String(o.b || '').length > 8 && o.d ? 1 : 0; });
        return '🙋 **' + ns.join(', ') + ' 의 막힌 것** — ' + V.map(function (v) { return (V.length > 1 ? v.name + ' ' : '') + 'PM 은 **' + (v.pm || '안 적힘') + '** 님'; }).join(', ') + (I.length ? '\n\n**안 끝난 JIRA 와 담당**\n' + I.slice(0, 8).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' — ' + (i.assignee || '담당 없음'); }).join('\n') + (I.length > 8 ? '\n- 외 ' + (I.length - 8) + '건' : '') : '') + (M.length ? '\n\n**메일에 적힌 막힌 일과 할 사람**\n' + M.slice(0, 5).map(function (r) { return mline(r, r.b + ' → ' + r.d); }).join('\n') : '') + (!I.length && !M.length ? '\n\n담당이 적힌 막힌 일은 없습니다. 최근 45일 메일과 JIRA 에서 봤습니다.' : '') + T0;
    };
    // 🤷 견줄 수가 없는 꼬리 질문 — 무엇을 견줄 수 있는지 말해 준다
    window._qaNoCompare = async function () {
        return '🤷 앞 답에는 작년과 견줄 숫자가 없습니다.\n\n견줄 수 있는 것은 이렇습니다.\n- **JIRA 이슈 수** — "작년보다 이슈 늘었어?"\n- **메일 수** — 앱에 메일이 쌓이기 시작한 뒤부터라 작년 것은 없습니다';
    };
    // 🏁 다음 단계가 시작되기 전에 정리할 것 — 막힌 일·결정할 것 + 최근 메일의 할 일
    window._qaBeforeNext = async function (q) {
        var d = await views(), ns = d ? (await projNames(q, d.V)).slice(0, 4) : []; if (!ns.length) return null; var M = await mailsOf('befnext', ns, 21, function (o) { return String(o.d || '').length > 8 && !/완료|종료/.test(o.st) ? 1 : 0; }), tx = function (x) { return String(x.name || x.title || x.text || x.n || ''); };
        return '🏁 **다음 단계 전에 정리할 것**\n\n' + d.V.filter(function (v) { return ns.indexOf(v.name) >= 0; }).map(function (v) { var S9 = (v.ms || []).slice().sort(function (a, b) { return a.at - b.at; }), n = S9.filter(function (m) { return m.at > t00(); })[0], c = S9.filter(function (m) { return m.at <= t00() && m.end >= t00(); }), m = M.filter(function (r) { return r.ps.indexOf(v.name) >= 0; }), bl = (v.blocked || []).map(tx).filter(Boolean), dc = (v.decide || []).map(tx).filter(Boolean); return '**' + v.name + '** — ' + (n ? '다음 ' + n.name + ' ' + ymd(n.at + 36e5) + ' (D-' + Math.round((n.at - t00()) / DAY) + ')' : '남은 단계 날짜 없음') + (c.length ? '\n- 지금 하는 단계: ' + c.map(function (x) { return x.name + ' (~' + md(x.end + 36e5) + ')'; }).join(', ') : '') + bl.slice(0, 4).map(function (x) { return '\n- 🔴 막힌 일: ' + cut(x, 90); }).join('') + dc.slice(0, 4).map(function (x) { return '\n- 🟡 결정할 것: ' + cut(x, 90); }).join('') + (m.length ? m.slice(0, 5).map(function (r) { return '\n- ' + md(r.t) + ' ' + cut(r.n, 36) + ' — ' + cut(r.d, 110); }).join('') + (m.length > 5 ? '\n- 외 메일 할 일 ' + (m.length - 5) + '건' : '') : '\n- 최근 3주 메일에 적힌 할 일 없음'); }).join('\n\n') + '\n\n메일의 할 일은 끝났는지 표시되지 않아 이미 한 것이 섞일 수 있습니다.' + T0;
    };
    // ☝️ "두번째 거"·"비슷한 거" 인데 앞 답에 가리킬 것이 없을 때
    window._qaNoRow = async function () { return '☝️ 앞 답에 번호로 고를 줄이나 이슈 번호가 없어 무엇을 말씀하시는지 알 수 없습니다.\n\n이슈 번호나 업무 이름을 같이 적어 주세요. 예: "빛샘 이슈 예전에 어떻게 풀었어"'; };
    // 🧳 VINA(또는 고객) 출장 가기 전에 볼 것 — 그곳 이야기가 든 메일의 막힌 일·할 일 + 곧 시작할 생산 단계
    window._qaTripPrep = async function (q) {
        var d = await views(); if (!d) return null; var ns = projIn(q) ? await projNames(q, d.V) : [], VN = /VINA|비나|베트남|vietnam/i.test(q) || !/(LNW|ZITRO|고객)/i.test(q), PL = VN ? /VINA|비나|베트남|vietnam/i : null; if (!PL && !ns.length) return null;
        var L = await mailsOf('trippre', ns.length ? ns : null, 21, function (o) { var t = o.n + ' ' + o.sj + ' ' + o.c + ' ' + o.d + ' ' + o.b; return (!PL || PL.test(t)) && (o.b || o.d) ? 1 : 0; }), B9 = L.filter(function (r) { return String(r.b).length > 8; }), T9 = L.filter(function (r) { return String(r.b).length <= 8; }), ST = []; d.V.forEach(function (v) { if (ns.length && ns.indexOf(v.name) < 0) return; (v.ms || []).forEach(function (m) { if (/(^|[^A-Z])(E3|ES|PP|MP)([^A-Z]|$)|MASS|PILOT|양산/i.test(m.name) && m.end >= t00() && m.at < t00() + 45 * DAY) ST.push({ v: v, m: m }); }); }); ST.sort(function (a, b) { return a.m.at - b.m.at; });
        return '🧳 **' + (VN ? 'VINA ' : '') + '출장 전에 볼 것**' + (ns.length ? ' — ' + ns.join(', ') : '') + '\n\n**풀어야 할 문제** (최근 3주 메일) ' + B9.length + '건\n' + (B9.length ? B9.slice(0, 8).map(function (r) { return mline(r, r.b); }).join('\n') + (B9.length > 8 ? '\n- 외 ' + (B9.length - 8) + '건' : '') : '- 없음') + '\n\n**확인할 일**\n' + (T9.length ? T9.slice(0, 6).map(function (r) { return mline(r, r.d); }).join('\n') + (T9.length > 6 ? '\n- 외 ' + (T9.length - 6) + '건' : '') : '- 없음') + (ST.length ? '\n\n**앞으로 45일 안의 E3·ES·PP·양산 단계**\n' + ST.slice(0, 10).map(function (x) { return '- ' + (x.m.at <= t00() ? '진행 중' : md(x.m.at + 36e5) + ' 시작') + ' ' + x.m.name + ' (~' + md(x.m.end + 36e5) + ') — ' + x.v.name; }).join('\n') : '') + '\n\n한 프로젝트만 보려면 이름을 같이 적어 주세요. 예: "AMUSNET VINA 출장 가는데 확인할 거"' + T0;
    };
    // 🎤 고객 미팅에서 물어볼 것 — 우리가 묻고 답을 못 받은 것 + 고객이 묻고 우리가 답 안 한 것
    window._qaMeetPrep = async function (q) {
        if (!window._workReqCollect) return null; var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : [], cm = /LNW|L&W|라이트\s*앤\s*원더/i.test(q) ? 'LNW' : '', C = await window._workReqCollect('team'), ok = function (x) { return ns.length ? ns.some(function (n) { return String(x.project).indexOf(n) >= 0; }) : cm ? /(^|[\s,])LNW/i.test(String(x.project)) || /lnw\.com/i.test(x.who) : true; };
        var O = C.cust.out.filter(function (x) { return !x.done && ok(x); }).sort(function (a, b) { return a.t - b.t; }), I = C.cust.in.filter(function (x) { return !x.done && ok(x); }).sort(function (a, b) { return a.t - b.t; }), V = (d && d.V || []).filter(function (v) { return ns.length ? ns.indexOf(v.name) >= 0 : cm ? /^LNW/i.test(v.name) : false; }), DC = []; V.forEach(function (v) { (v.decide || []).forEach(function (x) { DC.push(v.name + ' — ' + String(x.name || x.title || x.text || '')); }); }); var ln = function (x) { return '- ' + md(x.t) + ' **' + cut(x.name, 40) + '** — ' + x.project + '\n  - ' + cut(x.ask, 130); };
        return '🎤 **' + (ns.length ? ns.slice(0, 3).join(', ') : cm || '고객') + ' 미팅 전에 볼 것**\n\n**물어볼 것** — 우리가 요청했고 답이 아직 없는 것 ' + O.length + '건 (오래된 것부터)\n' + (O.length ? O.slice(0, 8).map(ln).join('\n') : '- 없음') + '\n\n**고객이 물어볼 만한 것** — 고객이 요청했고 우리가 답을 안 한 것 ' + I.length + '건\n' + (I.length ? I.slice(0, 8).map(ln).join('\n') : '- 없음') + (DC.length && ns.length ? '\n\n**결정이 필요하다고 적힌 것** ' + DC.length + '건\n' + DC.slice(0, 6).map(function (x) { return '- ' + cut(x, 110); }).join('\n') : '') + '\n\n최근 30일 메일에서 봤습니다. 미팅 일정 자체는 앱에 없으면 알 수 없습니다.' + T0;
    };
    // 🔢 그 단계에 몇 대 — 메일에 적힌 대수
    window._qaBuildQty = async function (q) {
        var d = await views(), ns = d ? (projIn(q) ? await projNames(q, d.V) : [bare(window.currentDriveFileName || '')]) : [], sm = /(proto|프로토)\s*\.?\s*([a-e])(?![a-z])/i.exec(q), K = sm ? ['Proto ' + sm[2].toUpperCase(), new RegExp('(proto|프로토)\\s*[.\\-]?\\s*' + sm[2] + '(?![a-z])', 'i')] : /(^|\s)ES(\s|$)|E3/i.test(q) ? ['ES', /(^|[^A-Z])(ES|E3)([^A-Z]|$)/i] : /(^|\s)PP(\s|$)/i.test(q) ? ['PP', /(^|[^A-Z])P\.?P([^A-Z]|$)/] : null; if (!ns.length || !K) return null;
        var NR = /(?<![\d.,\-\/#])(\d{1,4})\s*(대분|대(?![가-힣])|EA|SETS?|PCS|units?|세트|개(?![월발]))/ig, L = await mailsOf('bq:' + K[0], ns.slice(0, 4), 400, function (o) { var h = [], z = (o.n + '. ' + o.c + '. ' + o.d).split(/(?<=[.。])\s+|\n/); z.forEach(function (s) { if (!K[1].test(s)) return; var m; NR.lastIndex = 0; while ((m = NR.exec(s))) h.push(m[0].trim() + '\u0001' + s.trim()); }); return h.length ? h.slice(0, 3).join('\u0002') : 0; }); if (!L.length) return '🔢 **' + ns[0] + ' ' + K[0] + '** 대수가 적힌 메일이 앱에 없습니다.' + T0;
        return '🔢 **' + ns.slice(0, 3).join(', ') + ' — ' + K[0] + ' 대수가 적힌 곳** ' + L.length + '건\n\n' + L.slice(0, 10).map(function (r) { var h = r.k.split('\u0002').map(function (x) { return x.split('\u0001'); }); return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + h.map(function (x) { return x[0]; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') + '** — ' + cut(h[0][1], 130); }).join('\n') + '\n\n**모두 몇 대인지는 앱에 따로 적혀 있지 않습니다.** 위 숫자는 발송·요청마다 적힌 것이라 더하면 같은 것을 두 번 셀 수 있습니다.' + T0;
    };
    // ⏲ 발주하면 언제 들어오나 — 메일에 적힌 납기·리드타임
    window._qaLeadTime = async function (q) {
        var d = await views(); if (!d) return null; var ns = projIn(q) ? (await projNames(q, d.V)).slice(0, 4) : [], TP = [['보드·PCB', /보드|AD\s*BD|A\/?D|PCB|SMT|기판/i, /AD\s*BD|A\/D|PCBA?|SMT|보드/i], ['패널', /패널|LCM|액정/i, /패널|panel|LCM|액정/i], ['터치·유리', /TSP|터치|유리|글라스|glass/i, /TSP|터치|glass|글라스|유리/i], ['금형', /금형|툴링|tooling/i, /금형|tooling|툴링/i], ['기구물', /기구|베이스|base|커버|cover|프레임|다이캐스팅/i, /기구|base|cover|베이스|커버|frame|다이캐스팅/i], ['하네스', /하네스|케이블|harness/i, /harness|하네스|케이블/i], ['컨버터', /컨버터|converter/i, /컨버터|converter/i]].filter(function (x) { return x[1].test(q); })[0]; if (!TP) return null;
        var LR = /(리드\s*타임|lead\s*-?time|\bL\/?T\b|납기)[^.。\n]{0,40}?\d+\s*(주|일|개월|weeks?|days?|W\b)|D\s*\+\s*\d+\s*(W|주|일)|\d+\s*~?\s*\d*\s*(주|개월|weeks?)\s*(소요|걸|후|뒤|이내|정도|가량)/i, L = await mailsOf('lt:' + TP[0], ns.length ? ns : null, 150, function (o) { var z = (o.n + '. ' + o.c + '. ' + o.b + '. ' + o.d).split(/(?<=[.。])\s+|\n/), h = TP[2].test(o.n + ' ' + o.sj) ? z.filter(function (s) { return LR.test(s); })[0] : z.filter(function (s) { return LR.test(s) && TP[2].test(s); })[0]; return h || 0; });
        return '⏲ **' + TP[0] + ' 납기·리드타임** — ' + (ns.length ? ns.join(', ') + ', ' : '') + '최근 5개월 메일에 적힌 것 ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 8).map(function (r) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + (LR.exec(r.k) || [''])[0].trim() + '** — ' + cut(r.k, 130) + ' · ' + r.ps[0]; }).join('\n') : '') + '\n\n납기는 품목·수량·재고에 따라 다릅니다. 지금 넣을 발주의 납기는 공급사에 확인해야 합니다.' + T0;
    };
    // 🧷 무엇 때문에 멈췄나 — 막힌 일·지연 이야기를 원인별로(원인 말은 데이터)
    window.QA_STUCK_BY = window.QA_STUCK_BY || [['통관', /통관|세관/, /통관|세관|customs/i], ['서류', /서류|문서|도면|승인원|인증서|성적서/, /(서류|문서|도면|승인원|인증서|성적서|규격서|사양서|양식|첨부)[^.]{0,30}(누락|미비|없어|없음|부재|필요|미제출|미접수|미등록|대기|오류|불일치|지연)/], ['돈·발주', /돈|비용|예산|발주서|PO/i, /(비용|예산|발주서|\bPO\b|결제|단가|견적)[^.]{0,30}(미확정|미정|없어|지연|대기|불가|누락|오류|부족|미발행)/i], ['자재', /자재|부품/, /(자재|부품|패널|원자재|TSP|PCB)[^.]{0,30}(부족|지연|미입고|없어|단종|결품|대기|불가|늦)/i], ['고객 답', /고객|답/, /(고객|거래선|LNW|ZITRO)[^.]{0,30}(미회신|회신\s*(지연|없)|답변?\s*(없|지연|대기)|승인\s*(대기|지연))/i]];
    window._qaStuckBy = async function (q) {
        var K = window.QA_STUCK_BY.filter(function (k) { return k[1].test(q); })[0], d = await views(); if (!K || !d) return null; var ns = projIn(q) ? (await projNames(q, d.V)).slice(0, 4) : [], BK = /보류|지연|중단|불가|대기|멈|막혀|못하|어려|누락|미비/, L = await mailsOf('stuck:' + K[0], ns.length ? ns : null, 60, function (o) { var b = String(o.b || ''), t = o.n + '. ' + o.c; return K[2].test(b) ? 'b' : K[2].test(t) && BK.test(t) && !/통관[^.]{0,12}(완료|성공)/.test(t) ? 't' : 0; });
        return '🧷 **' + K[0] + ' 때문에 멈췄다고 적힌 것** — ' + (ns.length ? ns.join(', ') + ', ' : '') + '최근 60일 ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 9).map(function (r) { return mline(r, (r.b || r.c) + (r.d ? ' → ' + r.d : '')); }).join('\n') + (L.length > 9 ? '\n- 외 ' + (L.length - 9) + '건' : '') : '') + '\n\n그 뒤에 풀렸는지는 표시되지 않습니다. 오래된 것은 이미 해결됐을 수 있습니다.' + T0;
    };
    // 💵 고객에게 받을 돈 이야기 — NRE·샘플비·청구·입금
    window._qaReceivable = async function (q) {
        var d = await views(); if (!d) return null; var ns = projIn(q) ? (await projNames(q, d.V)).slice(0, 4) : [], L = await mailsOf('recv', ns.length ? ns : null, 90, function (o) { var t = o.n + '. ' + o.c + '. ' + o.b + '. ' + o.d, m = /입금|미수|환불|remittance|wire\s*transfer|대금\s*(지급|결제|청구|수금)|(NRE|금형비|툴링비|개발비|샘플\s*비용?|인보이스|invoice)[^.]{0,40}(PO\b|청구|결제|지불|지급|납부|받|발행\s*요청|payment|paid|pay\b)|payment|unpaid/i.exec(t); return m && !/(세금계산서|마감\s*내역|계정대체|자재\s*청구|협력사\s*대금)/.test(t) ? m[0] : 0; });
        return '💵 **고객에게 받을 돈 이야기가 든 메일** — ' + (ns.length ? ns.join(', ') + ', ' : '') + '최근 90일 ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 8).map(function (r) { return mline(r, r.c); }).join('\n') + (L.length > 8 ? '\n- 외 ' + (L.length - 8) + '건' : '') : '') + '\n\n**얼마를 아직 못 받았는지는 앱에 없습니다** — 매출·미수금은 영업이나 SAP 에서 확인해야 합니다.' + T0;
    };
    // 🏢 그룹웨어 문서함 목록 — 여러 함을 합쳐 문서 번호로 한 번만
    async function gwDocs(boxes, dur) {
        if (window._gwEnsureLogin) { var g = await window._gwEnsureLogin(function () {}); if (g && g.ok === false) return { bad: '🏢 그룹웨어에 로그인되어 있지 않아 확인하지 못했습니다' + (g.message ? ' — ' + g.message : '.') }; }
        var U = {}, full = []; for (var i = 0; i < boxes.length; i++) { try { var d = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=' + (dur || 1) + '&limit=100&box=' + boxes[i])).json(), L = d.docs || d.items || []; if (L.length >= 100) full.push(+new Date(L[L.length - 1].draftedAt)); L.forEach(function (x) { U[x.id] = x; }); } catch (e) { return { bad: '🏢 그룹웨어 문서함을 읽지 못했습니다.' }; } }
        return { L: Object.keys(U).map(function (k) { return U[k]; }).sort(function (a, b) { return String(b.draftedAt).localeCompare(String(a.draftedAt)); }), full: full.length ? Math.max.apply(null, full) : 0 };
    }
    function monthOf(q) { var n = new Date(), m = /(지난|저번)\s*달|전월/.test(q) ? -1 : /이번\s*달|이달|금월/.test(q) ? 0 : null; return m === null ? null : [+new Date(n.getFullYear(), n.getMonth() + m, 1), +new Date(n.getFullYear(), n.getMonth() + m + 1, 1) - 1, m ? '지난달' : '이번 달']; }
    // 🧾 내가 올린 결재 중 아직 안 끝난 것 — 지금 누구 차례인지와 며칠째인지
    window._qaMyOpenDraft = async function (q) {
        var G = await gwDocs(['draft'], 3); if (G.bad) return G.bad; var w = monthOf(q) || (/주|오늘|어제/.test(q) ? week(q) : null), IN = G.L.filter(function (x) { var t = +new Date(x.draftedAt); return !w || (t >= w[0] && t <= w[1]); }).length, L = G.L.filter(function (x) { var t = +new Date(x.draftedAt); return !/완료|반려|취소|회수/.test((x.status || '') + ' ' + (x.apprStatus || '')) && (!w || (t >= w[0] && t <= w[1])); }).sort(function (a, b) { return String(a.draftedAt).localeCompare(String(b.draftedAt)); });
        return '🧾 **내가 올린 결재 중 아직 안 끝난 것 — ' + (w ? w[2] + ' ' : '최근 3개월 ') + L.length + '건**' + (w ? ' — 올린 ' + IN + '건 중' : '') + (L.length ? ' (오래된 것부터)' : '') + (L.length ? '\n\n| 올린 날 | 며칠째 | 제목 | 양식 | 지금 차례 |\n|---|---|---|---|---|\n' + L.slice(0, 25).map(function (x) { return '| ' + [String(x.draftedAt).slice(5, 10), Math.max(0, Math.round((t00() + DAY - +new Date(x.draftedAt)) / DAY)) + '일', cut(x.title, 60), x.formName || '-', String(x.currentUsers || '').trim() || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 25 ? '\n\n외 ' + (L.length - 25) + '건' : '') : '') + (G.full && (!w || G.full > w[0]) ? '\n\n기안 문서함의 최근 100건까지만 봤습니다(' + md(G.full) + ' 이후).' : '') + '\n\n_(그룹웨어에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🏆 우리 팀에서 누가 결재를 많이 올렸나
    window._qaApprRank = async function (q) {
        var G = await gwDocs(['approve', 'draft', 'viewer', 'deptreceive'], 1); if (G.bad) return G.bad; var w = monthOf(q) || (/주|오늘|어제/.test(q) ? week(q) : [t00() - 30 * DAY, t00() + DAY, '최근 30일']), R = roster().map(function (r) { return r.name; }), P = {}, n = 0, fm = [[/E\.?C\.?O/i, /E\.?C\.?O/i, 'E.C.O'], [/품의/, /품의|기안서/, '품의'], [/의뢰서/, /의뢰서/, '의뢰서'], [/신청서/, /신청서/, '신청서'], [/결과서|승인원/, /결과서/, '승인 결과서']].filter(function (f) { return f[0].test(q); })[0]; G.L.forEach(function (x) { var t = +new Date(x.draftedAt), k = x.drafterName; if (fm && !fm[1].test((x.formName || '') + (/기안서/.test(x.formName || '') ? ' ' + (x.title || '') : ''))) return; if (!(t >= w[0] && t <= w[1]) || R.indexOf(k) < 0) return; n++; (P[k] = P[k] || []).push(x); }); var K = Object.keys(P).sort(function (a, b) { return P[b].length - P[a].length; });
        return '🏆 **' + w[2] + ' 우리 팀에서 ' + (fm ? fm[2] + ' ' : '') + '결재를 많이 올린 사람**' + (K.length ? ' — ' + K[0] + ' ' + P[K[0]].length + '건\n\n| | 이름 | 건수 | 많이 쓴 양식 |\n|---|---|---|---|\n' + K.map(function (k, i) { var F = {}; P[k].forEach(function (x) { F[x.formName || '-'] = (F[x.formName || '-'] || 0) + 1; }); return '| ' + [i + 1, k, P[k].length, Object.keys(F).sort(function (a, b) { return F[b] - F[a]; }).slice(0, 2).map(function (f) { return f + ' ' + F[f]; }).join(', ')].map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n보이는 문서가 없습니다.') + '\n\n**내가 볼 수 있는 문서만 셌습니다** — 내가 올렸거나 결재·참조로 받은 것, 부서 수신함입니다. 내게 안 온 팀원의 결재는 빠집니다.' + (G.full > w[0] ? ' 문서함마다 최근 100건까지라 ' + md(G.full) + ' 이전 것이 빠졌을 수 있습니다.' : '') + '\n\n_(그룹웨어에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🎂 생일은 앱에 없다
    window._qaBirthday = async function () { return '🎂 생일은 앱에 없습니다. 주소록에 이름·부서·이메일·연락처만 있고, 일일 노트와 메일에서도 생일은 따로 모으지 않습니다. 그룹웨어 홈 화면에 생일 안내가 있는지 확인해 주세요.'; };
    // ✅ 그 기간에 우리 팀 JIRA 에서 해결된 이슈
    window._qaSolvedIn = async function (q) {
        var w = week(q), p = function (t) { return ymd(t + 36e5); }, J = await teamJira('AND resolved >= "' + p(w[0]) + '" AND resolved < "' + p(w[1] + 1) + '" ORDER BY updated DESC', 200); if (!J) return null; var L = J.I;
        return '✅ **' + w[2] + ' 우리 팀이 푼 문제 — JIRA 에서 해결된 이슈 ' + L.length + '건**' + (L.length ? '\n\n| 이슈 | 제목 | 담당 | 프로젝트 |\n|---|---|---|---|\n' + L.slice(0, 20).map(function (i) { return '| ' + [i.key, cut(i.summary, 65), i.assignee || '-', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\nJIRA 에서 해결로 바뀐 것만 셌습니다. 메일이나 현장에서 풀고 JIRA 에 안 적은 것은 알 수 없습니다.' + J9;
    };
    // 🌊 왜 이 프로젝트는 이슈가 많나 — 이슈를 종류·단계·달로 나눠서
    window.QA_ISSUE_KIND = window.QA_ISSUE_KIND || [['기구·조립', /간섭|조립|체결|screw|hole|bracket|bkt|cover|base|gap|유격|돌출|단차|케이블|cable|harness|배선|끼임/i], ['화면·광학', /빛샘|휘도|색|얼룩|무라|mura|잔상|noise|노이즈|flicker|멍|암점|시인|led/i], ['터치', /touch|터치|tsp/i], ['회로·펌웨어', /osd|f\/?w|firmware|전원|power|보드|board|ddc|edid|신호|발열|mode/i], ['시험·신뢰성', /시험|신뢰성|진동|낙하|고온|저온|고습|esd|emi|aging/i], ['포장·라벨', /포장|label|라벨|box|pallet|인쇄/i], ['문의·요청', /문의|요청|검토/]];
    window._qaWhyMany = async function (q) {
        var d = await views(), ns = d ? (await projNames(q, d.V)).slice(0, 3) : [], J = ns.length ? await teamJira('ORDER BY created DESC', 800) : null; if (!J) return null; var C = {}; J.I.forEach(function (i) { var n = J.own(i); C[n] = (C[n] || 0) + 1; }); var rk = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }), L = J.I.filter(function (i) { return ns.indexOf(J.own(i)) >= 0; }); if (!L.length) return '🌊 **' + ns.join(', ') + '** 은 JIRA 이슈를 셀 수 없습니다 — ' + (d.V.some(function (v) { return ns.indexOf(v.name) >= 0 && !(v.keys || []).length; }) ? '개요에 JIRA 코드가 비어 있습니다.' : '등록된 이슈가 없습니다.') + J9;
        var K = {}, M = {}, S9 = {}; L.forEach(function (i) { var s = String(i.summary || ''), k = (window.QA_ISSUE_KIND.filter(function (x) { return x[1].test(s); })[0] || ['그 밖'])[0]; (K[k] = K[k] || []).push(i); M[String(i.created).slice(0, 7)] = (M[String(i.created).slice(0, 7)] || 0) + 1; var g = /^\s*\[\s*([^\]]{1,14})\]/.exec(s); if (g) S9[g[1].trim().toUpperCase()] = (S9[g[1].trim().toUpperCase()] || 0) + 1; }); var ks = Object.keys(K).sort(function (a, b) { return K[b].length - K[a].length; }), mm = Object.keys(M).sort(function (a, b) { return M[b] - M[a]; }), op = L.filter(function (i) { return !i.resolution; }).length, av = Math.round(J.I.length / Math.max(1, rk.length)), r1 = Math.min.apply(null, ns.map(function (n) { return rk.indexOf(n) < 0 ? 999 : rk.indexOf(n) + 1; }));
        return '🌊 **' + ns.join(', ') + ' 이슈 ' + L.length + '건** (안 끝난 것 ' + op + ') — 코드가 있는 프로젝트 ' + rk.length + '개 중 ' + r1 + '번째로 많고, 평균은 ' + av + '건입니다' + (L.length <= av ? '. **많은 편은 아닙니다**' : '') + '\n\n| 종류 | 건수 | 안 끝난 것 | 예 |\n|---|---|---|---|\n' + ks.map(function (k) { var A = K[k]; return '| ' + [k, A.length, A.filter(function (i) { return !i.resolution; }).length, A[0].key + ' ' + cut(A[0].summary, 50)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n- 가장 많이 나온 달: ' + mm.slice(0, 3).map(function (m) { return m + ' ' + M[m] + '건'; }).join(', ') + (Object.keys(S9).length ? '\n- 제목에 적힌 단계: ' + Object.keys(S9).sort(function (a, b) { return S9[b] - S9[a]; }).slice(0, 4).map(function (s) { return s + ' ' + S9[s] + '건'; }).join(', ') : '') + '\n\n종류는 제목의 낱말로 나눈 것이고, 많은 이유 자체는 JIRA 에 적혀 있지 않습니다. 시험을 많이 한 프로젝트일수록 이슈도 많이 등록됩니다.' + J9;
    };
    // 📦 한 상자·팔레트에 몇 개 — 메일에 적힌 것
    window._qaPackQty = async function (q) {
        var d = await views(), ns = d && projIn(q) ? (await projNames(q, d.V)).slice(0, 3) : []; if (!ns.length) return null; var RX = /\d+\s*(개|대|EA|pcs|sets?|units?)\s*(씩|\/|per|당)\s*(1?\s*)?(box|carton|pallet|PLT|박스|파[레렛]트|팔[레렛]트)|(box|carton|pallet|PLT|박스|파[레렛]트|팔[레렛]트)\s*(당|에|per|\/|=|:)\s*\d+|\d+\s*(box(es)?|cartons?|박스)\s*[x×\/]\s*\d+|멀티\s*(포장|패킹)\s*\S{0,6}\d+|\d+\s*입\s*(포장|박스|box)|\d+\s*in\s*1\b/i, L = await mailsOf('packq', ns, 400, function (o) { var z = (o.n + '. ' + o.c + '. ' + o.d).split(/(?<=[.。])\s+|\n/).filter(function (s) { return RX.test(s); })[0]; return z || 0; });
        var BQ = []; try { var g = await window._qaSourcesFor('모든 프로젝트 업무'); (g && g.srcs || []).filter(function (s) { return ns.indexOf(bare(s.file)) >= 0; }).forEach(function (s) { var B9 = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}, U9 = unitsIn(q); Object.keys(B9).forEach(function (u) { if (U9.length && U9.indexOf(String(u).toUpperCase()) < 0) return; var A = ((B9[u] || {}).rows || []).filter(function (r) { var t = String(r && r.OJTXP || ''), n = parseFloat(r && r.MENGE); return /^(BOX|INNER\s*BOX|OUTER\s*BOX|CARTON|PALLET)/i.test(t) && !/ANGLE|TAPE|LABEL/i.test(t) && n > 0 && n <= 1; }).map(function (r) { return String(r.OJTXP).split('>')[0].trim() + ' 하나에 ' + Math.round(1 / parseFloat(r.MENGE)) + '대 (' + r.IDNRK + ', 제품 한 대에 ' + parseFloat(r.MENGE) + '개)'; }); if (A.length) BQ.push((ns.length > 1 ? bare(s.file) + ' ' : '') + '**' + (u || 'BOM') + '**\n' + A.map(function (x) { return '- ' + x; }).join('\n')); }); }); } catch (eB) { BQ = []; }
        return '📦 **' + ns.join(', ') + ' — 한 상자·팔레트에 몇 개**' + (BQ.length ? '\n\n**BOM 수량으로 계산한 것**\n' + BQ.join('\n') + '\n\nBOM 수량이 소수 셋째 자리에서 끊겨 한두 대 다를 수 있습니다.\n\n**메일** ' : ' ') + (L.length ? '라고 적힌 메일 ' + L.length + '건\n' + L.slice(0, 6).map(function (r) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + (RX.exec(r.k) || [''])[0].trim() + '** — ' + cut(r.k, 140); }).join('\n') : '\n앱 메일에 적힌 것이 없습니다.') + '\n\n정확한 수량은 포장사양서나 모델명세서의 포장 쪽에서 확인해 주세요.' + T0;
    };
    // ⏰ 프로젝트끼리 지연 업무 견주기 — 현황 화면과 같은 판정(최근 30일 안에 마감이 지난 것)
    window._qaCmpLate = async function (q) {
        var d = await views(); if (!d) return null; var P = String(q).split(/이랑|랑|하고|\s?(?:와|과)\s|\bvs\.?\b|,/i).slice(0, 5), N = []; for (var i = 0; i < P.length; i++) { if (!projIn(P[i])) continue; (await projNames(P[i], d.V)).forEach(function (n) { if (N.indexOf(n) < 0) N.push(n); }); } if (N.length < 2) return null; var V = d.V.filter(function (v) { return N.indexOf(v.name) >= 0; }).sort(function (a, b) { return (b.late || []).length - (a.late || []).length; });
        return '⏰ **지연 업무 비교** — ' + V.filter(function (v) { return (v.late || []).length === (V[0].late || []).length; }).map(function (v) { return v.name; }).join(', ') + ' 이 가장 많습니다 (' + (V[0].late || []).length + '건)\n\n| 프로젝트 | 지연 | 막힌 일 | 예 | PM |\n|---|---|---|---|---|\n' + V.slice(0, 12).map(function (v) { var l = v.late || [], x = l[0] || {}; return '| ' + [v.name, l.length, (v.blocked || []).length, cut(String(x.name || x.title || x.text || '-'), 40), v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n최근 30일 안에 마감이 지났는데 안 끝난 간트 업무만 셌습니다. 메일에서 자동으로 들어온 업무는 핀셋을 켠 것만 셉니다.' + T0;
    };
    // 📝 이 프로젝트 한 줄 요약 — 단계·남은 날·지연·막힘·최근 메일
    window._qaOneLine = async function (q) {
        var d = await views(), n = d && (projIn(q) ? (await projNames(q, d.V))[0] : bare(window.currentDriveFileName || '')), v = d && d.V.filter(function (x) { return x.name === n; })[0]; if (!v) return null; var w = monthOf(q) || (/주/.test(q) ? week(q) : monthOf('이번 달')), M = (await mailsOf('one', [n], 60, function () { return 1; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }), S9 = (v.ms || []).slice().sort(function (a, b) { return a.at - b.at; }), c = S9.filter(function (m) { return m.at <= t00() && m.end >= t00(); }).slice(-1)[0], nx = S9.filter(function (m) { return m.at > t00(); })[0], bl = (v.blocked || []).length, lt = (v.late || []).length;
        return '📝 **' + n + '** — ' + (c ? c.name + ' 단계(~' + md(c.end + 36e5) + ')' : '진행 중인 단계 없음') + (nx ? ', 다음은 ' + nx.name + ' D-' + Math.round((nx.at - t00()) / DAY) : '') + ', ' + (bl ? '막힌 일 ' + bl + '건' : '막힌 일 없음') + ', ' + (lt ? '지연 ' + lt + '건' : '지연 없음') + ', ' + w[2] + ' 메일 업무 ' + M.length + '건.' + (M.length ? '\n\n가장 최근 소식: ' + md(M[0].t) + ' ' + cut(M[0].n, 50) + ' — ' + cut(M[0].c, 140) : '') + T0;
    };
    // 🚨 팀 전체에서 가장 위험한 프로젝트 몇 개 — 막힌 일·급한 JIRA·지연·다가온 단계로 점수
    window._qaTeamRisk = async function (q) {
        var d = await views(), J = null; if (!d) return null; try { J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 800); } catch (e) { J = null; } var KN = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5 }, m = /(?:^|\s)(\d{1,2}|하나|한|두|둘|세|셋|네|넷|다섯)\s*(개|가지|곳|군데|프로젝트)/.exec(String(q)), N = Math.min(10, m ? (KN[m[1]] || +m[1] || 3) : 3);
        var A = d.V.map(function (v) { var I = J ? J.I.filter(function (i) { return J.own(i) === v.name; }) : [], cr = I.filter(isCrit), bl = v.blocked || [], lt = v.late || [], old = I.filter(function (i) { return t00() - +new Date(i.created) > 60 * DAY; }), S9 = (v.ms || []).filter(function (x) { return x.at > t00(); }).sort(function (a, b) { return a.at - b.at; })[0], dl = S9 ? Math.round((S9.at - t00()) / DAY) : 999, R = []; if (bl.length) R.push('막힌 일 ' + bl.length + '건 — ' + cut(String(bl[0].name || bl[0].title || ''), 50)); if (cr.length) R.push('크리티컬 이슈 ' + cr.length + '건 — ' + cr[0].key + ' ' + cut(cr[0].summary, 50) + ' (' + Math.round((t00() - +new Date(cr[0].created)) / DAY) + '일째)'); if (lt.length) R.push('최근 30일 지연 ' + lt.length + '건'); if (old.length) R.push('두 달 넘은 이슈 ' + old.length + '건'); if (I.length >= 5) R.push('안 끝난 이슈 ' + I.length + '건'); if (dl <= 14 && (bl.length || I.length)) R.push(S9.name + ' 까지 ' + dl + '일'); return { v: v, s: Math.min(5, bl.length) * 3 + Math.min(4, cr.length) * 3 + Math.min(6, lt.length) * 0.7 + Math.min(5, old.length) + Math.min(10, I.length) * 0.4 + (dl <= 14 && (bl.length || I.length) ? 2 : 0), R: R }; }).filter(function (x) { return x.R.length; }).sort(function (a, b) { return b.s - a.s; });
        return '🚨 **우리 팀에서 살펴볼 프로젝트 ' + Math.min(N, A.length) + '개**\n\n' + A.slice(0, N).map(function (x, i) { return '**' + (i + 1) + '. ' + x.v.name + '** (PM ' + (x.v.pm || '-') + ')\n' + x.R.map(function (r) { return '- ' + r; }).join('\n'); }).join('\n\n') + '\n\n막힌 일과 크리티컬 이슈를 가장 크게, 그다음 오래된 이슈·지연·다가온 단계 순으로 점수를 매겼습니다. **JIRA 코드가 비어 있거나 막힌 일을 안 적은 프로젝트는 위험해도 여기 안 나옵니다.**' + T0;
    };
    // 💤 오래 안 움직인 JIRA 이슈
    window._qaStaleIssue = async function (q) {
        var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : [], m = /(\d{1,3})\s*(일|주|달|개월)/.exec(q), dn = m ? +m[1] * (m[2] === '일' ? 1 : m[2] === '주' ? 7 : 30) : /두\s*달/.test(q) ? 60 : /한\s*주|일주일/.test(q) ? 7 : 30, J = await teamJira('AND resolution = Unresolved AND updated <= "-' + dn + 'd" ORDER BY updated ASC', 400); if (!J) return null; var L = J.I.filter(function (i) { return !ns.length || ns.indexOf(J.own(i)) >= 0; });
        return '💤 **' + dn + '일 넘게 아무 움직임이 없는 안 끝난 이슈 ' + L.length + '건**' + (ns.length ? ' — ' + ns.join(', ') : '') + (L.length ? '\n\n| 이슈 | 제목 | 마지막 움직임 | 담당 | 프로젝트 |\n|---|---|---|---|---|\n' + L.slice(0, 20).map(function (i) { var t = +new Date(i.updated); return '| ' + [i.key, cut(i.summary, 55), t ? md(t) + ' (' + Math.round((t00() - t) / DAY) + '일 전)' : '-', i.assignee || '담당 없음', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 20 ? '\n\n외 ' + (L.length - 20) + '건' : '') : '') + '\n\nJIRA 에서 댓글·상태·내용이 바뀐 마지막 날로 봤습니다. 메일로만 진행된 것은 여기서 멈춘 것으로 보일 수 있습니다.' + J9;
    };
    // 📣 "○○ 담당자한테 재촉 좀" — 보낼 글을 만들어 준다(보내지 않는다)
    window._qaNudge = async function (q) {
        var k = (/\b([A-Z]{3,6}-\d{1,4})\b/i.exec(q) || [])[1]; if (!k) return null; k = k.toUpperCase(); var X = await jiraOpen('key = ' + k, 1), i = X && X.issues && X.issues[0]; if (!i) return null; if (i.resolution) return '✅ **' + k + '** 는 이미 끝난 이슈입니다(' + (i.status || '') + '). 재촉할 필요가 없습니다.' + J9; var t = +new Date(i.created), u = +new Date(i.updated), dy = Math.round((t00() - t) / DAY), who = i.assignee || '담당자';
        return '📣 **' + k + '** 담당은 **' + who + '** 님입니다. 이렇게 보내시면 됩니다.\n\n> ' + who + ' 님, 안녕하세요.\n> ' + k + ' (' + cut(i.summary, 70) + ') 건이 등록된 지 ' + dy + '일이 지나 진행 상황을 여쭙니다.\n> 현재 상태와 완료 예상일을 알려 주시면 감사하겠습니다. 막힌 점이 있으면 같이 풀어 보겠습니다.\n\n- 상태: ' + (i.status || '-') + ' · 우선순위: ' + (i.priority || '-') + ' · 마지막 움직임: ' + (u ? md(u) + ' (' + Math.round((t00() - u) / DAY) + '일 전)' : '-') + '\n\n**아직 아무에게도 보내지 않았습니다.** JIRA 댓글로 달려면 "' + k + ' 에 진행 상황 묻는 댓글 달아줘" 라고 해 주세요 — 확인을 받은 뒤에 답니다.' + J9;
    };
    // 🎯 이슈 카드는 문답에서 만들지 않는다 — 어디서 만드는지와 비슷한 카드
    window._qaCardHow = async function (q) {
        var s = null; try { s = await window.wbSummaries('all'); } catch (e) { s = null; } var W = askWords(q).filter(function (w) { return !/^(카드|하나|만들|추가|이슈)/.test(w); }), L = ((s && s.rows) || []).filter(function (c) { return W.some(function (w) { return String(c.title || '').toLowerCase().indexOf(w.toLowerCase()) >= 0; }); });
        return '🎯 이슈 카드는 문답에서 만들 수 없고 화면에서 만듭니다.\n- **업무 플래너 ▸ 이슈 카드 ▸ 새 카드**\n- 이미 있는 업무로 만들려면 간트 업무명 칸을 눌러 나오는 메뉴의 **이슈 카드**' + (L.length ? '\n\n**비슷한 카드가 이미 있습니다**\n' + L.slice(0, 5).map(function (c) { return '- ' + c.title + ' — ' + c.status + ' ' + (c.statusDays || 0) + '일째 · 업무 ' + (c.count || 0) + '건'; }).join('\n') : '') + T0;
    };
    // 🗒 "이번 주 한 일로 주간보고 만들어줘" — 내 일일 노트를 모은다
    window._qaMyWeekly = async function (q) {
        await ident(); var me = (person('') || {}).name || ''; if (!me || !window._qaPersonReview) return null; var w = /지난|저번/.test(q) ? '지난주' : '이번 주', a = await window._qaPersonReview(me + ' ' + w + ' 업무 정리'); return a ? String(a) + '\n\n발표용 PPT 는 **업무 플래너 ▸ 주간 정리**에서 만듭니다.' : null;
    };
    // 🧮 저장된 BOM 으로 계산 — N대분 소요량·자재비, 모델 사이 차액, 단가 빈 자재, 원산지, 환율, 줄 수
    window.QA_BOM_PARTS = window.QA_BOM_PARTS || [['패널', /패널|panel|LCM/i, /^(LCM|PANEL|OPEN\s*CELL)/i], ['터치', /터치|TSP/i, /^TSP/i], ['유리', /유리|글라스|glass/i, /^GLASS/i], ['컨버터', /컨버터|converter/i, /^PBA-?CNV|CONVERTER/i], ['AD 보드', /A\/?D\s*(보드|BD|board)|메인\s*보드/i, /^PBA-?AD/i], ['하네스', /하네스|케이블|harness|cable/i, /^HN\s|HARNESS|CABLE/i], ['나사', /나사|스크류|screw|볼트/i, /^(SCREW|BOLT)/i], ['커버', /커버|cover/i, /^COVER/i], ['베이스', /베이스|base/i, /^BASE/i], ['쿠션', /쿠션|완충|cushion/i, /^CUSHION/i], ['팔레트', /팔레트|파레트|파렛트|pallet/i, /^PALLET/i], ['박스', /박스|상자|box/i, /^(BOX|INNER BOX|CARTON)(?! ANGLE)/i], ['라벨', /라벨|label/i, /^LABEL/i]];
    window._qaBomCalc = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], n = ns[0], g = n && await window._qaSourcesFor('모든 프로젝트 업무'), s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0]; if (!s) return null;
        var B9 = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}, U9 = unitsIn(q), us = Object.keys(B9).filter(function (u) { return ((B9[u] || {}).rows || []).length && (!U9.length || U9.indexOf(String(u).toUpperCase()) >= 0); }), num = function (v) { return parseFloat(String(v == null ? '' : v).replace(/,/g, '')) || 0; }, won = function (v) { return Math.round(v).toLocaleString('en-US') + '원'; }, nm = function (r) { var t = String(r.OJTXP || ''); return /=$/.test(t) ? t.replace(/=$/, '') + (r.ZTEXT || '') : t; };
        if (!us.length) return '🧮 **' + n + (U9.length ? ' ' + U9.join('·') : '') + '** 의 BOM 이 앱에 저장돼 있지 않아 계산할 수 없습니다. BOM 화면에서 SAP 조회로 받아 두면 답할 수 있습니다.' + T0;
        var rows = function (u) { return (B9[u].rows || []).filter(function (r) { return r && r.IDNRK; }); }, top = function (u) { return B9[u].hierarchyOk === false ? null : rows(u).filter(function (r) { return r._level === 1; }); }, amt = function (r) { return (unitPrice(r) || 0) * num(r.MENGE); }, sum = function (L) { return L.reduce(function (a, r) { return a + amt(r); }, 0); }, when = '\n\n' + us.map(function (u) { var t = new Date(B9[u].fetchedAt || NaN); return (u || 'BOM') + ' ' + (isNaN(t) ? '받은 날 모름' : md(+t) + ' 에 받은 것'); }).join(' · ') + '. SAP 표준가격 기준이고 가공비·관세·운송비는 따로 들어 있지 않습니다.';
        var N = +((/(\d[\d,]*)\s*(대|세트|셋트|pcs|ea)/i.exec(q) || [])[1] || '').replace(/,/g, ''), P = window.QA_BOM_PARTS.filter(function (x) { return x[1].test(q); })[0];
        if (/단가|가격/.test(q) && /없|빠진|안\s*적|비어|빈/.test(q)) return '🧮 **' + n + ' — BOM 에 단가가 없는 자재**\n\n' + us.map(function (u) { var L = rows(u).filter(function (r) { return !(unitPrice(r) > 0); }); return '**' + u + '** ' + (L.length ? L.length + '줄 (전체 ' + rows(u).length + '줄)\n' + L.slice(0, 20).map(function (r) { return '- ' + r.IDNRK + ' ' + cut(nm(r), 60) + ' · ' + (r.MFRPN || '제조사 없음'); }).join('\n') : '없습니다 — ' + rows(u).length + '줄 모두 단가가 있습니다.'); }).join('\n\n') + when + T0;
        if (/중국산|국산|원산지|제조국|수입산/.test(q)) return '🌏 **' + n + ' 부품의 원산지는 앱에서 알 수 없습니다.** 저장된 BOM 에는 제조사 이름만 있고 제조 국가는 없습니다.\n\n' + us.map(function (u) { var M = {}; rows(u).forEach(function (r) { var m = String(r.MFRPN || '(안 적힘)').trim() || '(안 적힘)'; (M[m] = M[m] || {})[r.IDNRK] = 1; }); var K = Object.keys(M).sort(function (a, b) { return Object.keys(M[b]).length - Object.keys(M[a]).length; }); return '**' + u + '** 제조사 ' + K.length + '곳: ' + K.slice(0, 12).map(function (k) { return k + ' ' + Object.keys(M[k]).length + '종'; }).join(' · ') + (K.length > 12 ? ' 외' : ''); }).join('\n\n') + '\n\n정확한 원산지는 구매팀의 원산지 증명이나 공급사 자료로 확인해 주세요. 제조사 본사가 있는 나라와 만든 나라가 다를 수 있습니다.' + T0;
        if (/줄|행|종류별|구성|분류별/.test(q) && !N) return '🧮 **' + n + ' BOM 구성**\n\n' + us.map(function (u) { var G = {}; rows(u).forEach(function (r) { var k = String(r.WGBEZ60 || '(분류 없음)').split('/')[0] || '(분류 없음)'; var o = G[k] = G[k] || { n: 0, c: {} }; o.n++; o.c[r.IDNRK] = 1; }); return '**' + u + '** ' + rows(u).length + '줄\n\n| 분류 | 줄 | 자재 종류 |\n|---|---|---|\n' + Object.keys(G).sort(function (a, b) { return G[b].n - G[a].n; }).map(function (k) { return '| ' + [k, G[k].n, Object.keys(G[k].c).length].map(cell).join(' | ') + ' |'; }).join('\n'); }).join('\n\n') + T0;
        if (us.some(function (u) { return !top(u); })) return '🧮 저장된 BOM 의 상하 관계가 깨져 있어 합계를 내면 겹쳐 셀 수 있습니다. BOM 화면에서 다시 받은 뒤 물어봐 주세요.' + T0;
        if (/환율/.test(q)) { var fx = +((/(\d[\d,]{2,6})(?:\.\d+)?\s*원/.exec(q) || [])[1] || '').replace(/,/g, ''), el = document.getElementById('bom-usd-rate'), b0 = num(el && el.value) || 1350; if (!fx) return null; var p = (fx / b0 - 1) * 100;
            return '💱 **' + n + ' — 환율이 ' + b0.toLocaleString('en-US') + '원에서 ' + fx.toLocaleString('en-US') + '원이 되면**\n\n정확한 금액은 앱 자료로 낼 수 없습니다. BOM 단가가 모두 원화 표준가격이라 어느 부품을 달러로 사는지 구분되지 않습니다. 대신 **모두 달러로 산다고 쳤을 때의 최대 폭**은 이렇습니다.\n\n| 모델 | 지금 자재비 | 최대 변동 (' + (p >= 0 ? '+' : '') + p.toFixed(1) + '%) |\n|---|---|---|\n' + us.map(function (u) { var a = sum(top(u)); return '| ' + [u, won(a), (p >= 0 ? '+' : '-') + won(Math.abs(a * p / 100))].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n국내에서 원화로 사는 부품이 있는 만큼 실제 변동은 이보다 작습니다. 기준 환율 ' + b0.toLocaleString('en-US') + '원은 ' + (num(el && el.value) ? 'BOM 화면에 적힌 값' : '앱 기본값') + '입니다.' + when + T0; }
        if (U9.length >= 2 && us.length >= 2 && /차이|왜|비싸|싸/.test(q)) { var ux = us.slice(0, 2).sort(function (a, b) { return sum(top(b)) - sum(top(a)); }), A = {}, fill = function (u, i) { top(u).forEach(function (r) { var o = A[r.IDNRK] = A[r.IDNRK] || { r: r, v: [0, 0], q: [0, 0] }; o.v[i] += amt(r); o.q[i] += num(r.MENGE); }); }; fill(ux[0], 0); fill(ux[1], 1); var L2 = Object.keys(A).map(function (k) { return A[k]; }).filter(function (o) { return Math.abs(o.v[0] - o.v[1]) >= 1; }).sort(function (a, b) { return Math.abs(b.v[0] - b.v[1]) - Math.abs(a.v[0] - a.v[1]); }), t0 = sum(top(ux[0])), t1 = sum(top(ux[1]));
            return '⚖️ **' + n + ' — ' + ux[0] + ' 가 ' + ux[1] + ' 보다 한 대에 ' + won(t0 - t1) + ' 비쌉니다** (' + won(t0) + ' / ' + won(t1) + ')\n\n**차이가 큰 자재**\n\n| 코드 | 내역 | ' + ux[0] + ' | ' + ux[1] + ' | 차이 |\n|---|---|---|---|---|\n' + L2.slice(0, 12).map(function (o) { var x = o.v[0] - o.v[1]; return '| ' + [o.r.IDNRK, cut(nm(o.r), 42), o.q[0] ? won(o.v[0]) : '안 씀', o.q[1] ? won(o.v[1]) : '안 씀', (x >= 0 ? '+' : '-') + won(Math.abs(x))].map(cell).join(' | ') + ' |'; }).join('\n') + (L2.length > 12 ? '\n\n외 ' + (L2.length - 12) + '종' : '') + '\n\n한쪽에만 있는 자재는 같은 역할의 다른 부품과 짝지어 봐야 합니다.' + when + T0; }
        if (N && P && !/자재비|재료비|원가|금액|얼마/.test(q)) return '🧮 **' + n + ' ' + N.toLocaleString('en-US') + '대분 ' + P[0] + '**\n\n' + us.map(function (u) { var H = {}; rows(u).forEach(function (r) { if (!P[2].test(String(r.OJTXP || ''))) return; var o = H[r.IDNRK] = H[r.IDNRK] || { r: r, q: 0 }; o.q += num(r.MENGE); }); var K = Object.keys(H); return '**' + u + '** ' + (K.length ? '\n' + K.map(function (k) { var o = H[k]; return '- **' + Math.ceil(o.q * N - 1e-6).toLocaleString('en-US') + ' ' + (o.r.MMEIN || 'EA') + '** — ' + k + ' ' + cut(nm(o.r), 60) + ' (한 대에 ' + +o.q.toFixed(3) + ')'; }).join('\n') : 'BOM 에서 찾지 못했습니다.'); }).join('\n\n') + '\n\n불량 여유분(로스)과 지금 재고는 빼지 않은 수입니다. 재고는 코드로 "' + '○○○○○○ 재고" 라고 물으면 SAP 에서 확인합니다.' + T0;
        if (P && /퍼센트|%|비중|비율/.test(q)) return '🧮 **' + n + ' 자재비에서 ' + P[0] + '의 비율**\n\n| 모델 | 자재비 | ' + P[0] + ' | 비율 |\n|---|---|---|---|\n' + us.map(function (u) { var a = sum(top(u)), b = sum(top(u).filter(function (r) { return P[2].test(String(r.OJTXP || '')); })); return '| ' + [u, won(a), won(b), a ? (b / a * 100).toFixed(1) + '%' : '-'].map(cell).join(' | ') + ' |'; }).join('\n') + when + T0;
        if (P && /빼|제외/.test(q)) { N = N || 1; return '🧮 **' + n + ' ' + N.toLocaleString('en-US') + '대분 자재비 (' + P[0] + ' 제외)**\n\n| 모델 | 전체 | ' + P[0] + ' | 뺀 금액 | ' + N.toLocaleString('en-US') + '대 |\n|---|---|---|---|---|\n' + us.map(function (u) { var a = sum(top(u)), b = sum(top(u).filter(function (r) { return P[2].test(String(r.OJTXP || '')); })); return '| ' + [u, won(a), b ? won(b) : 'BOM 에 없음', won(a - b), won((a - b) * N)].map(cell).join(' | ') + ' |'; }).join('\n') + when + T0; }
        if (N) return '🧮 **' + n + ' ' + N.toLocaleString('en-US') + '대분 자재비**\n\n| 모델 | 한 대 | ' + N.toLocaleString('en-US') + '대 |\n|---|---|---|\n' + us.map(function (u) { var a = sum(top(u)); return '| ' + [u, won(a), won(a * N)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n최소 발주량과 로스는 넣지 않았습니다.' + when + T0;
        return null;
    };
    // ✅ "써도 돼? / 꽂아도 되나 / 들어가?" — 고객 사양·지원 해상도에 적힌 값과 견준다(적힌 게 없으면 없다고)
    window.QA_CAN_WORDS = window.QA_CAN_WORDS || [['장갑 낀 터치', /장갑/, /glove|장갑/i, /touch|터치/i], ['물·방수', /방수|물\s*(에|이|튀|묻)|비\s*(를|맞)/, /IP\s?\d\d|water|방수|waterproof/i, null], ['야외·직사광선', /야외|실외|옥외|햇빛|직사/, /outdoor|sunlight|야외|anti-?glare|AG\b/i, /brightness/i], ['세로 설치', /세로|portrait/i, /portrait|orientation/i, /orientation/i], ['24시간 가동', /24\s*시간|하루\s*종일|계속\s*켜/, /24\s*h|24\/7|life/i, /life/i]];
    window._qaCanUse = async function (q) {
        var d = await views(), n = (d ? await projNames(q, d.V) : [])[0], g = n && await window._qaSourcesFor('모든 프로젝트 업무'), s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0]; if (!s) return null; var td = (s.open ? window.tabData : s.td) || {}, SU = td.briefSpecByUnit || { '': td.briefSpec || [] }, U9 = unitsIn(q), us = Object.keys(SU).filter(function (u) { return (SU[u] || []).length && (!U9.length || U9.indexOf(String(u).toUpperCase()) >= 0); }); if (!us.length) return null;
        var get = function (u, re) { var lt = '', o = []; (SU[u] || []).forEach(function (r) { if (!r) return; var ty = String(r.type || '').trim(), sb = String(r.sub || r.item || '').trim(); if (ty) lt = ty; var v = String(r.modelA == null ? '' : r.modelA).trim(); if (v && v !== '-' && (re.test(sb || ty) || (re.all && re.test(v + ' ' + (r.note || ''))))) o.push({ k: sb || ty, v: v }); }); return o; }, out = function (t, L) { var G = {}; L.forEach(function (x) { (G[x[1]] = G[x[1]] || []).push(x[0] || '모델'); }); return t + '\n\n' + Object.keys(G).map(function (k) { return '- **' + G[k].join('·') + '**: ' + k; }).join('\n'); }, end = '\n\n고객 사양에 적힌 값과 견준 것입니다. 실제로 쓰기 전에는 시험 결과로 확인해 주세요.' + T0;
        var tm = /(영하|마이너스|-)?\s*(\d{1,3})\s*(도|℃|°C)(?![가-힣]*\s*(회전|돌))/i.exec(q);
        if (tm && !/회전|각도|시야|기울|돌려/.test(q)) { var t = +tm[2] * (tm[1] ? -1 : 1), st = /보관|창고|운송|저장/.test(q), bad = 0, no = 0, L = us.map(function (u) { var x = get(u, st ? /storage\s*temp/i : /operating\s*temp/i)[0], m = x && /([+-]?\s*\d+(?:\.\d+)?)\s*(?:°?\s*C|℃)?\s*(?:~|to|–)\s*([+-]?\s*\d+(?:\.\d+)?)/i.exec(x.v); if (!m) { no++; return [u, (st ? '보관' : '동작') + ' 온도가 사양에 적혀 있지 않습니다']; } var a = +m[1].replace(/\s/g, ''), b = +m[2].replace(/\s/g, ''), ok = t >= a && t <= b; if (!ok) bad++; return [u, (st ? '보관' : '동작') + ' 온도 ' + x.v + ' → ' + (ok ? '범위 안' : '범위를 벗어남')]; }); return out((bad ? '⛔' : no === us.length ? '❓' : '✅') + ' **' + n + ' — ' + t + '℃ 에서 ' + (st ? '보관' : '사용') + (bad ? '은 사양 밖입니다**' : no === us.length ? '해도 되는지 사양으로는 알 수 없습니다**' : '은 사양 안입니다**'), L) + (bad && !st ? '\n\n보관 온도는 따로입니다: ' + us.map(function (u) { var x = get(u, /storage\s*temp/i)[0]; return (u || '모델') + ' ' + (x ? x.v : '안 적힘'); }).join(' · ') : '') + end; }
        if (/\d{2,3}\s*V(?![A-Z])|볼트|콘센트|전압/i.test(q)) { var V = +((/(\d{2,3})\s*(V|볼트)/i.exec(q) || [])[1] || (/콘센트/.test(q) ? 220 : 0)); if (!V) return null; var r9 = us.map(function (u) { var x = get(u, /input\s*volt/i)[0]; if (!x) return [u, '입력 전압이 사양에 적혀 있지 않습니다', null]; var nums = (x.v.split('/')[0].match(/\d+(?:\.\d+)?/g) || []).map(Number), dc = /DC/i.test(x.v) && !/AC/i.test(x.v), vs = nums.filter(function (y) { return y >= 5 && y <= 300; }), ac = /AC/i.test(x.v), ok = dc ? V === vs[0] : ac && vs.length >= 2 ? V >= vs[0] && V <= vs[1] : vs.indexOf(V) >= 0; return [u, '입력 ' + x.v + (dc && V >= 100 ? ' — 직류 제품이라 교류 ' + V + 'V 에 바로 꽂으면 안 됩니다. 전원 어댑터(SMPS)를 거쳐야 합니다' : ok ? ' → 맞습니다' : ' → 맞지 않습니다'), ok]; }), kn = r9.filter(function (x) { return x[2] !== null; }), yes = kn.length && kn.every(function (x) { return x[2]; }); return out((!kn.length ? '❓' : yes ? '✅' : '⛔') + ' **' + n + ' — ' + V + 'V ' + (!kn.length ? '를 쓸 수 있는지 사양으로는 알 수 없습니다**' : yes ? '를 쓸 수 있습니다**' : '에 바로 연결하면 안 됩니다**'), r9) + end; }
        var RS = [['4K(3840×2160)', /4\s*K|UHD/i, '3840X2160'], ['QHD(2560×1440)', /QHD|2560/i, '2560X1440'], ['FHD(1920×1080)', /FHD|1080|풀\s*HD/i, '1920X1080'], ['HD(1280×720)', /720p|(^|\s)HD/i, '1280X720']].filter(function (x) { return x[1].test(q); })[0];
        if (RS) { var RU = td.resolutionSpecByUnit || {}, r8 = us.map(function (u) { var K = Object.keys(RU[u] || {}), h = K.filter(function (k) { return k.toUpperCase().indexOf(RS[2] + '@') === 0; }), px = get(u, /number of pixel|native resol/i)[0]; return [u, (K.length ? h.length ? '지원 해상도에 있음 — ' + h.map(function (k) { var o = RU[u][k]; return (o.label || k) + ' (' + Object.keys(o.ports || {}).join('·') + ')'; }).join(', ') : '지원 해상도 목록 ' + K.length + '개에 없음' : '지원 해상도가 정해져 있지 않음') + (px ? ' · 패널 ' + px.v : ''), K.length ? !!h.length : null]; }), k8 = r8.filter(function (x) { return x[2] !== null; }), y8 = k8.length && k8.every(function (x) { return x[2]; }); return out((!k8.length ? '❓' : y8 ? '✅' : '⛔') + ' **' + n + ' — ' + RS[0] + ' 입력은 ' + (!k8.length ? '사양으로는 알 수 없습니다**' : y8 ? '지원합니다**' : k8.some(function (x) { return x[2]; }) ? '모델마다 다릅니다**' : '지원 목록에 없습니다**'), r8) + (y8 || !k8.length ? '' : '\n\n목록에 없다고 화면이 꼭 안 나온다는 뜻은 아닙니다. 보드가 줄여서 보여 줄 수도 있으니 펌웨어 담당에게 확인해 주세요.') + end; }
        var W = window.QA_CAN_WORDS.filter(function (x) { return x[1].test(q); })[0]; if (!W) return null; var re = new RegExp(W[2].source, 'i'); re.all = 1; var hit = [], rel = []; us.forEach(function (u) { get(u, re).forEach(function (x) { hit.push([u, x.k + ': ' + x.v]); }); if (W[3]) get(u, W[3]).forEach(function (x) { rel.push([u, x.k + ': ' + x.v]); }); });
        return (hit.length ? out('📋 **' + n + ' — ' + W[0] + ' 관련 사양**', hit) : '❓ **' + n + ' 사양에는 ' + W[0] + '에 대한 말이 없습니다.** 되는지 안 되는지 앱 자료로는 판단할 수 없습니다.' + (rel.length ? '\n\n' + out('관련 있는 값', rel) : '')) + end;
    };
    // 📒 "24V 쓰는 제품 / 1000니트 넘는 / 32인치 / 커브드 / KONAMI 제품 비교" — 제품 목록(Project list)에서 조건으로 거른다
    window.QA_PROD_CERT = window.QA_PROD_CERT || { UL: 'certUl', CE: 'certCe', CB: 'certCb', FCC: 'certFcc', ROHS: 'certRohs', TUV: 'certTuv', SABS: 'certSabs' };
    function prodCust(q, R) { var C = {}; R.forEach(function (r) { var c = String(r.customer || '').split(/[\r\n]/)[0].replace(/-$/, '').trim().toUpperCase(); if (c.length >= 3) C[c.split(' ')[0]] = 1; }); var Q = String(q).toUpperCase(); return Object.keys(C).filter(function (c) { return Q.indexOf(c) >= 0; })[0] || ''; }
    window._qaProdPick = async function (q) {
        if (!((window._plData || {}).rows || []).length && window.plEnsureLoaded) { try { await window.plEnsureLoaded(); } catch (e) { /* 아래에서 없다고 말한다 */ } } var R = ((window._plData || {}).rows || []); if (!R.length) return null; var F = [], Q = String(q), nums = function (v) { return (String(v || '').match(/\d+(?:\.\d+)?/g) || []).map(Number); }, m;
        var c = prodCust(Q, R); if (c) F.push([c, function (r) { return String(r.customer || '').toUpperCase().indexOf(c) >= 0; }]);
        if ((m = /(\d{1,3}(?:\.\d)?)\s*(인치|"|”|inch)/i.exec(Q))) { var sz = +m[1]; F.push([m[1] + '인치', function (r) { var x = nums(r.panelInch)[0]; return x != null && Math.abs(x - sz) < 0.6; }]); }
        if (/커브드?|곡면|curved?/i.test(Q)) F.push(['커브드', function (r) { return /\d{3}/.test(String(r.radius || '')) || /CURVED|-C$/i.test(String(r.type || '')); }]);
        if ((m = /(\d{1,3})\s*V(?![A-Z])/i.exec(Q))) { var vv = +m[1]; F.push([vv + 'V 입력', function (r) { var p = String(r.power1 || ''), x = /(\d+)\s*[~\-]\s*(\d+)\s*V/i.exec(p); return x ? vv >= +x[1] && vv <= +x[2] : new RegExp('(^|[^0-9.])' + vv + '\\s*V', 'i').test(p) || new RegExp('AC\\s*' + vv + '(?![0-9])', 'i').test(p); }]); }
        if ((m = /(\d{3,4})\s*(니트|nits?|cd|칸델라)/i.exec(Q))) { var lm = +m[1], lo = /이하|미만|안\s*되|못|어두/.test(Q); F.push([lm + '니트 ' + (lo ? '이하' : '이상'), function (r) { var x = nums(r.luminance); return x.length && (lo ? Math.max.apply(null, x) <= lm : Math.max.apply(null, x) >= lm); }]); }
        var RS = [['4K', /4\s*K|UHD/i, '2160X3840'], ['QHD', /QHD/i, '1440X2560'], ['FHD', /FHD|풀\s*HD/i, '1080X1920']].filter(function (x) { return x[1].test(Q); })[0]; if (RS) F.push([RS[0], function (r) { return nums(r.resolution).slice(0, 2).sort(function (a, b) { return a - b; }).join('X') === RS[2]; }]); var pn9 = namesIn(Q).filter(function (n) { return R.some(function (r) { return [r.ownerHw, r.ownerFw, r.ownerMech, r.ownerTouch].join(' ').indexOf(n) >= 0; }); })[0]; if (pn9) F.push([pn9 + ' 담당', function (r) { return [r.ownerHw, r.ownerFw, r.ownerMech, r.ownerTouch].join(' ').indexOf(pn9) >= 0; }]); var ct9 = /(UL|CE|CB|FCC|ROHS|TUV|SABS)\s*인증/i.exec(Q); if (ct9) { var ck = ct9[1].toUpperCase(), ne = /없는|안\s*된|못\s*받/.test(Q); F.push([ck + ' 인증 ' + (ne ? '없음' : '있음'), function (r) { return /^O/i.test(String(r[window.QA_PROD_CERT[ck]] || '').trim()) !== ne; }]); }
        if (!F.length && /단종|생산\s*종료|EOL/i.test(Q)) { var S9 = {}; R.forEach(function (r) { var k = String(r.status || '-'); S9[k] = (S9[k] || 0) + 1; }); return '📒 **단종된 제품 수는 앱 자료로 알 수 없습니다.** 제품 목록에는 상태가 코드로만 적혀 있고, 어느 코드가 단종인지 앱에 풀이가 없습니다.\n\n- 상태별 제품 수: ' + Object.keys(S9).sort(function (a, b) { return S9[b] - S9[a]; }).map(function (k) { return k + ' ' + S9[k]; }).join(' · ') + ' (전체 ' + R.length + '개)\n- 앱에서 뜻이 확인되는 것: P1 = 양산(MP) 단계\n\nZ 로 시작하는 코드의 뜻을 알려 주시면 그대로 세어 답할 수 있습니다.' + T0; }
        if (!F.length) return null;
        var L = R.filter(function (r) { return F.every(function (f) { return f[1](r); }); }), tag = F.map(function (f) { return f[0]; }).join(' · '), cut2 = function (v) { return cut(String(v == null || v === '' ? '-' : v).replace(/\s+/g, ' '), 22); }, top = ''; if (!L.length) { if (F.some(function (f) { return /니트 이상/.test(f[0]); })) { var B = R.filter(function (r) { return nums(r.luminance).length; }).sort(function (a, b) { return Math.max.apply(null, nums(b.luminance)) - Math.max.apply(null, nums(a.luminance)); }).slice(0, 5); top = '\n\n**가장 밝은 제품**\n' + B.map(function (r) { return '- ' + cut2(r.luminance) + '니트 — ' + r.ktkPn + ' ' + cut(String(r.project || r.desc), 30) + ' (' + cut2(r.customer) + ')'; }).join('\n'); } return '📒 **' + tag + '** 제품은 제품 목록 ' + R.length + '개 중에 없습니다.' + top + T0; }
        var SP = [['가장 밝은', /(제일|가장).{0,4}밝/, 'luminance', -1], ['가장 어두운', /(제일|가장).{0,4}어두/, 'luminance', 1], ['가장 큰', /(제일|가장).{0,4}(큰|크)/, 'panelInch', -1], ['가장 작은', /(제일|가장).{0,4}(작|조그)/, 'panelInch', 1]].filter(function (x) { return x[1].test(Q); })[0]; if (SP) { var vl = function (r) { var x = nums(r[SP[2]]); return x.length ? (SP[2] === 'luminance' ? Math.max.apply(null, x) : x[0]) : null; }, K9 = L.filter(function (r) { return vl(r) != null; }).sort(function (a, b) { return (vl(a) - vl(b)) * SP[3]; }), b9 = K9[0] && K9.filter(function (r) { return vl(r) === vl(K9[0]); }); if (b9) return '📒 **' + tag + ' 제품 중 ' + SP[0] + ' 것 — ' + cut2(b9[0][SP[2]]) + (SP[2] === 'luminance' ? '니트' : '') + '** (' + b9.length + '개)\n' + b9.slice(0, 10).map(function (r) { return '- **' + r.ktkPn + '** ' + cut(String(r.desc || r.project || '').replace(/\s+/g, ' '), 40) + ' · ' + cut2(r.customer) + ' · ' + cut2(r.panelInch) + ' · ' + cut2(r.resolution) + ' · 회로 ' + (r.ownerHw || '-'); }).join('\n') + (K9.length > b9.length ? '\n\n그다음은 ' + cut2(K9[b9.length][SP[2]]) + ' 입니다.' : '') + '\n\n' + tag + ' 제품 ' + L.length + '개 중에서 골랐습니다.' + T0; }
        if (/담당자|담당\s*(이|은|누)|누가\s*담당|누구/.test(Q)) return '👥 **' + tag + ' 제품 ' + L.length + '개의 담당자**\n\n| 코드 | 프로젝트 | 크기 | 회로(PM) | 펌웨어 | 기구 | 터치 |\n|---|---|---|---|---|---|---|\n' + L.slice(0, 25).map(function (r) { return '| ' + [r.ktkPn, cut(String(r.project || '-'), 18), cut2(r.panelInch), cut2(r.ownerHw), cut2(r.ownerFw), cut2(r.ownerMech), cut2(r.ownerTouch)].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 25 ? '\n\n외 ' + (L.length - 25) + '개' : '') + '\n\n제품 목록에 적힌 담당자입니다. 개발 중인 프로젝트의 지금 담당자와 다를 수 있습니다.' + T0;
        var G = {}; L.forEach(function (r) { var k = String(r.status || '-'); G[k] = (G[k] || 0) + 1; }); var rng = function (k) { var x = []; L.forEach(function (r) { x = x.concat(nums(r[k])); }); return x; }, uq = function (k) { var o = {}; L.forEach(function (r) { var v = cut2(r[k]); if (v !== '-') o[v] = (o[v] || 0) + 1; }); return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 5).map(function (v) { return v + ' ' + o[v]; }).join(' · '); };
        return '📒 **' + tag + ' 제품 — ' + L.length + '개** (제품 목록 ' + R.length + '개 중)\n- 상태: ' + Object.keys(G).sort(function (a, b) { return G[b] - G[a]; }).map(function (k) { return k + ' ' + G[k]; }).join(' · ') + (L.length > 3 ? '\n- 크기: ' + uq('panelInch') + '\n- 해상도: ' + uq('resolution') + '\n- 밝기: ' + uq('luminance') : '') + '\n\n| 코드 | 프로젝트 | 고객 | 종류 | 크기 | 해상도 | 밝기 | 전원 | 곡률 | 상태 |\n|---|---|---|---|---|---|---|---|---|---|\n' + L.slice(0, 25).map(function (r) { return '| ' + [r.ktkPn, cut(String(r.project || '-').replace(/\s+/g, ' '), 18), cut2(r.customer), cut2(r.type), cut2(r.panelInch), cut2(r.resolution), cut2(r.luminance), cut2(r.power1), cut2(r.radius), cut2(r.status)].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 25 ? '\n\n외 ' + (L.length - 25) + '개 — 전부 보려면 제품 목록(Project list) 화면에서 찾아 주세요.' : '') + '\n\n제품 목록에 올라간 제품만입니다. 개발 중이라 아직 목록에 없는 제품은 빠집니다.' + T0;
    };
    // 🏅 인증을 받은 것과 아직인 것 — 제품 목록 표시 + 개발 중 프로젝트의 가장 최근 인증 메일
    window._qaCertSplit = async function (q) {
        var nm = (/(UL|CE|CB|FCC|ROHS|TUV|SABS)/i.exec(q) || [])[1]; if (!nm) return null; nm = nm.toUpperCase(); var d = await views(); if (!d) return null; var R = ((window._plData || {}).rows || []), k = window.QA_PROD_CERT[nm], o = R.filter(function (r) { return /^O/i.test(String(r[k] || '').trim()); }), L = await mailsOf('cert' + nm, null, 120, function (x) { var z9 = x.n + ' ' + x.c; return new RegExp('(^|[^A-Z])' + nm + '[^.\n]{0,40}(인증|성적서|certif|신청)|(인증|성적서|certif|신청)[^.\n]{0,40}[^A-Z]' + nm + '([^A-Z]|$)', 'i').test(z9) ? 1 : 0; }), H = {}, GOT = {}; L.forEach(function (r) { if ((r.ps || []).length > 4) return; if (/(인증서|certificates?)[^.\n]{0,50}(전달함|전달\s*완료|제공\s*완료|제공이\s*완료|발행\s*완료|발급\s*완료|발행됨|발급됨|수령함|취득)/i.test(r.c) && !/패널|부품|원단|UL\s*card|CCC|누락|부재|제출/i.test(r.c)) (r.ps || []).forEach(function (p) { if (!GOT[p] || GOT[p].t < r.t) GOT[p] = r; });      /* 여러 프로젝트에 한꺼번에 들어간 안내 메일은 그 프로젝트 이야기가 아니다 */ (r.ps || []).forEach(function (p) { if (/개발업무/.test(p)) return; if (!H[p] || H[p].t < r.t) H[p] = r; }); });
        var done = [], ing = []; Object.keys(H).forEach(function (p) { if (GOT[p]) done.push([p, GOT[p]]); else ing.push([p, H[p]]); }); var ln = function (x) { return '- **' + x[0] + '** — ' + md(x[1].t) + ' ' + cut(x[1].n, 46); }, sh = function (A) { return A.sort(function (a, b) { return b[1].t - a[1].t; }).map(ln).join('\n'); }, none = d.V.map(function (v) { return v.name; }).filter(function (n) { return !H[n] && !/개발업무/.test(n); });
        return '🏅 **' + nm + ' 인증**\n\n개발 중인 프로젝트는 인증을 받았는지 따로 적는 칸이 앱에 없어, 최근 120일 메일로 나눴습니다.\n\n**인증이 나왔다는 메일이 있는 프로젝트** ' + done.length + '개' + (done.length ? '\n' + done.map(function (x) { return ln(x) + '\n  - ' + cut(x[1].c, 230) + (H[x[0]] && H[x[0]].t > x[1].t ? '\n  - 그 뒤 ' + md(H[x[0]].t) + ' ' + cut(H[x[0]].n, 40) + ' — 일부 모델은 아직일 수 있습니다' : ''); }).join('\n') : '') + '\n\n**진행 중으로 보이는 프로젝트** ' + ing.length + '개 (가장 최근 메일)' + (ing.length ? '\n' + sh(ing) : '') + '\n\n**' + nm + ' 이야기가 없는 프로젝트** ' + none.length + '개' + (none.length ? ': ' + none.slice(0, 12).join(', ') + (none.length > 12 ? ' 외 ' + (none.length - 12) : '') : '') + (R.length ? '\n\n**제품 목록(이미 나온 제품)** — ' + nm + ' 표시가 있는 것 ' + o.length + '개 / 전체 ' + R.length + '개' : '') + '\n\n성적서가 나왔어도 인증서는 아직일 수 있으니, 확정은 인증서로 확인해 주세요.' + T0;
    };
    // 📨 메일을 조건으로 고른다 — 나에게만 온 것 · 날짜를 달라는 것 · 영어 · 오래 답 안 한 것 · 많이 오간 건 · 밖으로 보낸 것 · 마지막 연락
    async function rawMails(days) {
        var from = t00() - days * DAY, s = await scan('qa:rawmail' + days, function (c) { var R = []; (c.rows || []).forEach(function (r, i) { var m = i && r && r._mailRaw; if (!m || m.approval || !m.date) return; var t = +new Date(String(m.date).replace(' ', 'T')); if (!(t >= from)) return; R.push({ t: t, sj: String(m.subject || ''), se: String(m.sender || ''), to: String(m.to || ''), cc: String(m.cc || ''), b: String(m.body2000 || '').split(/-{2,}\s*(?:Original|원본|Forwarded)|={10,}|_{10,}|\n\s*(?:From|보낸\s*사람|발신)\s*:|\nOn .{10,80}wrote:/i)[0].slice(0, 700), k: m.key || (String(m.subject || '') + m.date), c: String((window._mailContentParse(r[c.ci.content]) || {}).core || ''), n: pName(r), i: c.open ? i : -1 }); }); return { project: bare(c.project), R: R }; }), M = {}, L = [];
        s.list.forEach(function (x) { (x.R || []).forEach(function (r) { var o = M[r.k]; if (o) { if (o.ps.indexOf(x.project) < 0) o.ps.push(x.project); if (r.i >= 0) o.i = r.i; return; } r.ps = [x.project]; M[r.k] = r; L.push(r); }); }); return L.sort(function (a, b) { return b.t - a.t; });
    }
    function sjKey(s) { return String(s).replace(/^(\s*(re|fw|fwd|답장|전달|회신)\s*[:：]\s*)+/i, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
    function who9(s) { var n = String(s).replace(/<.*$/, '').replace(/"/g, '').trim(), a = (/<?([\w.\-]+)@/.exec(String(s)) || [])[1] || ''; if (!n && a) n = (roster().filter(function (r) { return String(r.key || '').toLowerCase() === a.toLowerCase(); })[0] || {}).name || a; return cut(n || String(s), 24); }
    window._qaMailPick = async function (q) {
        await ident(); var mk = meKey(), me9 = function (s) { return !!mk && String(s).toLowerCase().indexOf(mk + '@') >= 0; }, ours = /@kortek\./i, hm = function (t) { var d = new Date(t); return md(t) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }, tab = function (L, n) { if (!tab.on) { tab.on = 1; window._qaMailLast = { L: L.slice(), at: Date.now() }; } return '\n\n| 언제 | 보낸 사람 | 제목 | 프로젝트 |\n|---|---|---|---|\n' + L.slice(0, n || 20).map(function (r) { return '| ' + [hm(r.t), who9(r.se), (r.i >= 0 ? '#G' + r.i + ' ' : '') + cut(r.sj, 54), cut(r.ps[0], 26) + (r.ps.length > 1 ? ' 외 ' + (r.ps.length - 1) : '')].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > (n || 20) ? '\n\n외 ' + (L.length - (n || 20)) + '건' : ''); }, foot = '\n\n프로젝트에 배치된 메일만 본 것이라, 아직 배치 안 된 메일은 빠질 수 있습니다.' + T0;
        var w = /오늘|어제|그제|이번|지난|저번|일주일|\d+\s*일/.test(q) ? (dayRange(q, true) || week(q)) : null, inW = function (r) { return !w || (r.t >= w[0] && r.t <= w[1]); }, wn = w ? (w[2] || md(w[0]) + '~' + md(w[1])) : '', answered = function (L, r) { var k = sjKey(r.sj); return L.some(function (x) { return x.t > r.t && me9(x.se) && sjKey(x.sj) === k; }); };
        if (/답장|회신|답/.test(q) && /오래/.test(q)) { var A = await rawMails(60), RQ = /(회신|답변|확인|검토|송부|공유|작성|전달|조치|진행|알려)[^.\n]{0,12}(부탁|바랍|바라|요청|주세|주십|주시)|please\s+(?!find|see|refer|note|be)|could you|let me know|advise|\?/i, D = A.filter(function (r) { return me9(r.to) && !me9(r.se) && RQ.test(r.b) && !/no-?reply|postmaster|daemon/i.test(r.se) && !answered(A, r); }).sort(function (a, b) { return a.t - b.t; }), sn = {}, D2 = D.filter(function (r) { var k = sjKey(r.sj); if (sn[k]) return false; sn[k] = 1; return true; }); if (!D2.length) return '📨 최근 60일에 받는 사람에 내가 있고 답을 달라는 말이 든 메일 중, 내가 답하지 않은 것이 없습니다.' + foot; var z = D2[0]; return '📨 **답하지 않은 메일 중 가장 오래된 것 — ' + Math.round((t00() - z.t) / DAY) + '일 전**\n- ' + hm(z.t) + ' **' + cut(z.sj, 80) + '**\n- 보낸 사람 ' + who9(z.se) + ' · ' + z.ps.join(', ') + '\n- ' + cut(z.b.replace(/\s+/g, ' '), 180) + '\n\n**그다음으로 오래된 것** (모두 ' + D2.length + '건)' + tab(D2.slice(1), 9) + '\n\n최근 60일에 받는 사람에 내가 있고 부탁·질문이 든 메일에서, 같은 제목으로 내가 나중에 보낸 메일이 없는 것입니다. 전화나 다른 제목으로 답했으면 여기 남습니다.' + foot; }
        if (/날짜|일정|납기/.test(q)) { var A1 = await rawMails(30), DR = /(언제|일정|납기|날짜|일자|예정일|when|schedule|\bETA\b|due\s*date|lead\s*time)[^.\n]{0,30}(회신|알려|확정|확인\s*(부탁|바랍|해\s*주|요청)|공유\s*(부탁|바랍|해\s*주)|언제|\?|please|advise|confirm|let\s+(me|us)\s+know|provide)|(please|advise|confirm|let\s+(me|us)\s+know|provide)[^.\n]{0,40}(when|schedule|\bETA\b|date|lead\s*time)/i, L1 = A1.filter(function (r) { return me9(r.to) && !me9(r.se) && DR.test(r.b) && !/참고\s*(부탁|바랍)|참석|공유\s*드/.test((DR.exec(r.b) || [''])[0] + r.b.slice((DR.exec(r.b) || { index: 0 }).index, (DR.exec(r.b) || { index: 0 }).index + 70)) && !/no-?reply/i.test(r.se); }), no = L1.filter(function (r) { return !answered(A1, r); }); return '📅 **날짜·일정을 알려 달라는 메일** — 최근 30일 ' + L1.length + '건, 내가 아직 답 안 한 것 **' + no.length + '건**' + (no.length ? '\n\n' + no.slice(0, 10).map(function (r) { var m = DR.exec(r.b); return '- ' + hm(r.t) + ' **' + cut(r.sj, 56) + '** — ' + who9(r.se) + ' · ' + cut(r.ps[0], 26) + '\n  - "' + cut(r.b.slice(Math.max(0, m.index - 40), m.index + 110).replace(/\s+/g, ' ').trim(), 150) + '"'; }).join('\n') + (no.length > 10 ? '\n- 외 ' + (no.length - 10) + '건' : '') : '') + '\n\n글 앞부분에서 일정을 묻는 말을 찾은 것이라, 인용된 지난 글이 섞일 수 있습니다.' + foot; }
        if (/마지막|최근에|언제/.test(q) && /연락|메일/.test(q)) { var nm = (String(q).match(/[A-Za-z][A-Za-z&.\-]{2,}/g) || []).filter(function (x) { return !/^(mail|jira|sap)$/i.test(x); })[0] || (/^([가-힣]{2,10}?)(?:에서|한테서|에게서|이|가)\s/.exec(q) || [])[1]; if (!nm) return null; var A2 = await rawMails(180), rx = new RegExp(nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), F2 = A2.filter(function (r) { return rx.test(r.se); }), T2 = A2.filter(function (r) { return rx.test(r.to + ' ' + r.cc); }), X2 = A2.filter(function (r) { return rx.test(r.sj + ' ' + r.b) && !rx.test(r.se); }); if (!F2.length && !T2.length && !X2.length) return '📨 최근 180일 메일에 **' + nm + '** 이 나오지 않습니다.' + foot; return '📨 **' + nm + '** ' + (F2.length ? '에서 마지막으로 온 메일은 **' + hm(F2[0].t) + '** 입니다.' + tab(F2, 5) : '이 직접 보낸 메일은 최근 180일에 없습니다.') + (T2.length ? '\n\n**우리가 보낸 것** 마지막 ' + hm(T2[0].t) + ' — ' + cut(T2[0].sj, 60) : '') + (X2.length ? '\n\n**다른 사람 메일에 이름이 나온 것** ' + X2.length + '건, 마지막 ' + hm(X2[0].t) + tab(X2, 5) : '') + foot; }
        if (/많이\s*(오간|오고|주고)|제일\s*많이|가장\s*많이/.test(q)) { var A3 = (await rawMails(w ? Math.ceil((t00() - w[0]) / DAY) + 1 : 90)).filter(inW), G = {}; A3.forEach(function (r) { var k = sjKey(r.sj); if (k.length > 4) (G[k] = G[k] || []).push(r); }); var K = Object.keys(G).sort(function (a, b) { return G[b].length - G[a].length; }).filter(function (k) { return G[k].length > 1; }); if (!K.length) return null; return '🔁 **메일이 가장 많이 오간 건** — ' + (wn || '최근 90일') + '\n\n| 통 | 제목 | 기간 | 마지막 사람 | 프로젝트 |\n|---|---|---|---|---|\n' + K.slice(0, 12).map(function (k) { var g = G[k]; return '| ' + [g.length, cut(g[0].sj.replace(/^(\s*(re|fw|fwd)\s*:\s*)+/i, ''), 54), md(g[g.length - 1].t) + '~' + md(g[0].t), who9(g[0].se), cut(g[0].ps[0], 26) + (g[0].ps.length > 1 ? ' 외 ' + (g[0].ps.length - 1) : '')].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\nRE·FW 를 뗀 제목이 같은 메일끼리 셌습니다. 정기 회의처럼 같은 제목을 계속 쓰는 것도 들어갑니다.' + foot; }
        if (/영어|영문/.test(q)) { var L4 = (await rawMails(w ? Math.ceil((t00() - w[0]) / DAY) + 1 : 14)).filter(inW).filter(function (r) { var b = r.b.slice(0, 300), h = (b.match(/[가-힣]/g) || []).length; return b.length > 20 && h / b.length < 0.05 && !/no-?reply/i.test(r.se); }), ex = L4.filter(function (r) { return !ours.test(r.se); }).length; return '🔤 **' + (wn || '최근 2주') + ' 영어 메일 ' + L4.length + '건** — 밖에서 온 것 ' + ex + '건, 우리 쪽이 쓴 것 ' + (L4.length - ex) + '건' + (L4.length ? tab(L4) : '') + foot; }
        if (/밖으로|외부로|사외로|고객(사)?한테|고객(사)?에게/.test(q) && /보낸/.test(q)) { var ks = roster().map(function (r) { return String(r.key || '').toLowerCase(); }).filter(Boolean), L5 = (await rawMails(w ? Math.ceil((t00() - w[0]) / DAY) + 1 : 7)).filter(inW).filter(function (r) { var s = r.se.toLowerCase(); return ks.some(function (k) { return s.indexOf(k + '@') >= 0; }) && (r.to + ',' + r.cc).split(/[,;]/).some(function (a) { return /@/.test(a) && !ours.test(a); }); }), C = {}; L5.forEach(function (r) { var k = who9(r.se); C[k] = (C[k] || 0) + 1; }); return '📤 **' + (wn || '최근 7일') + ' 우리 팀이 밖으로 보낸 메일 ' + L5.length + '통**' + (L5.length ? '\n- ' + Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).map(function (k) { return k + ' ' + C[k]; }).join(' · ') + tab(L5) : '') + '\n\n받는 사람이나 참조에 회사 밖 주소가 있는 것만 셌습니다. 앱이 읽는 내 메일함에 들어온 것이라, 나를 빼고 보낸 메일은 셀 수 없습니다.' + foot; }
        if (/첨부/.test(q)) { var L6 = (await rawMails(w ? Math.ceil((t00() - w[0]) / DAY) + 1 : 7)).filter(inW).filter(function (r) { return /첨부|attach|enclosed/i.test(r.b) && !/no-?reply/i.test(r.se); }); return '📎 **' + (wn || '최근 7일') + ' 첨부를 말한 메일 ' + L6.length + '건**\n\n앱에는 메일에 파일이 붙었는지가 따로 기록되지 않아, 글에 "첨부"·"attached" 가 있는 메일로 대신 찾았습니다. 말없이 파일만 붙인 메일은 빠집니다.' + (L6.length ? tab(L6) : '') + foot; }
        if (/참조/.test(q)) { var A7 = (await rawMails(w ? Math.ceil((t00() - w[0]) / DAY) + 1 : 2)).filter(inW).filter(function (r) { return !me9(r.se); }), L7 = A7.filter(function (r) { return me9(r.to); }), cc = A7.filter(function (r) { return !me9(r.to) && me9(r.cc); }).length; return '📨 **' + (wn || '최근 2일') + ' 나를 받는 사람으로 보낸 메일 ' + L7.length + '건** (참조로만 온 것 ' + cc + '건은 뺐습니다)' + (L7.length ? tab(L7) : '') + (A7.length - L7.length - cc > 0 ? '\n\n그룹 주소 등으로 와서 내 이름이 없는 것 ' + (A7.length - L7.length - cc) + '건도 뺐습니다.' : '') + foot; }
        return null;
    };
    // 🧮📅 "양산일에서 6주 거꾸로 / 오늘부터 근무일로 20일 뒤 / 12월 28일 발주하면 45일 뒤" — 날짜를 더하고 뺀다
    window._qaDateCalc = async function (q) {
        var m = /(\d{1,3}|한|두|세|네)\s*(영업일|근무일|일|주일|주|개월|달)\s*(?:을|를)?\s*(뒤|후|이후|지나|있다가|전|이전|앞|거꾸로|역산|빼|더하|동안|걸리)/.exec(q); if (!m) return null; var D7 = '일월화수목금토', f = function (t) { var d = new Date(t); return ymd(+d + 36e5) + '(' + D7.charAt(d.getDay()) + ')'; }, off = function (t) { var d = new Date(t).getDay(); return d === 0 || d === 6 || !!(window.isHoliday && window.isHoliday(ymd(t + 36e5))); }, add = function (t, n) { var d = new Date(t); d.setDate(d.getDate() + n); return +d; };
        var n = { 한: 1, 두: 2, 세: 3, 네: 4 }[m[1]] || +m[1], u = m[2], back = /전|앞|거꾸로|역산|빼/.test(m[3]) || /거꾸로|역산/.test(q), wk = /근무일|영업일|워킹/.test(q), rest = q.replace(m[0], ' '), base = null, lab = '', d1 = /(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})\s*일?/.exec(rest), d = await views(), ns = d ? await projNames(rest, d.V) : [];
        if (d1 && +d1[1] <= 12) { var y = new Date().getFullYear(), x = +new Date(y, +d1[1] - 1, +d1[2]); if (x < t00() - 200 * DAY) x = +new Date(y + 1, +d1[1] - 1, +d1[2]); base = x; lab = md(x); }
        else if (/모레/.test(rest)) { base = add(t00(), 2); lab = '모레'; } else if (/내일/.test(rest)) { base = add(t00(), 1); lab = '내일'; }
        else if (ns.length) { var v = d.V.filter(function (z) { return z.name === ns[0]; })[0], K = STG.filter(function (z) { return z[1].test(rest); })[0], M = v && K ? (v.ms || []).filter(function (s) { return K[2].test(s.name); }).sort(function (a, b) { return a.at - b.at; }) : []; var fut = M.filter(function (s) { return s.at >= t00(); })[0] || M[0]; if (!fut) return K ? '📅 **' + ns[0] + '** 의 간트에 ' + K[0] + ' 단계 날짜가 없어 계산할 수 없습니다.' + T0 : null; base = +new Date(new Date(fut.at).setHours(0, 0, 0, 0)); lab = ns[0] + ' ' + fut.name + ' 시작일'; }
        else { base = t00(); lab = '오늘'; }
        var r, how; if (wk && /일$/.test(u)) { var k = n; r = base; while (k > 0) { r = add(r, back ? -1 : 1); if (!off(r)) k--; } how = '근무일 ' + n + '일'; } else if (/개월|달/.test(u)) { var b = new Date(base); b.setMonth(b.getMonth() + (back ? -n : n)); if (b.getDate() !== new Date(base).getDate()) b.setDate(0); r = +b; how = n + '개월'; } else { var nd = /주/.test(u) ? n * 7 : n; r = add(base, back ? -nd : nd); how = /주/.test(u) ? n + '주(' + nd + '일)' : n + '일'; }
        var a0 = Math.min(base, r), b0 = Math.max(base, r), w = 0; for (var t = add(a0, 1); t <= b0; t = add(t, 1)) if (!off(t)) w++; var left = Math.round((r - t00()) / DAY), alt = r, st = 0; if (off(r)) { while (off(alt)) alt = add(alt, back ? -1 : 1); st = 1; }
        return '📅 **' + f(r) + '** 입니다.\n- ' + lab + ' ' + f(base) + ' 에서 ' + how + ' ' + (back ? '앞' : '뒤') + '\n- 오늘부터 ' + (left === 0 ? '당일' : Math.abs(left) + '일 ' + (left > 0 ? '남음' : '지남')) + (wk ? '' : ' · 그 사이 근무일 ' + w + '일') + (st ? '\n- 쉬는 날이라 가까운 ' + (back ? '앞' : '뒤') + ' 근무일은 **' + f(alt) + '** 입니다' : '') + (back && left < 0 ? '\n\n⚠️ 이미 지난 날짜입니다. 그만큼 걸리는 일이면 지금 시작해도 늦습니다.' : '') + '\n\n' + (wk ? '시작하는 날은 빼고 다음 근무일부터 셌습니다. ' : '') + '주말과 앱에 등록된 휴일을 쉬는 날로 봤습니다. 공급사 나라의 연휴(설·춘절 등)는 들어 있지 않습니다.' + T0;
    };
    // 📨 메일 표 뒤 꼬리말 — "그중에 고객이 보낸 것만 / 첫 번째 거 무슨 내용이야"
    window._qaMailTail = async function (q) {
        var P = window._qaMailLast; if (!P || !P.L.length || Date.now() - P.at > 12e5) return null; var s = String(q).replace(/^앞 메일 표에서\s*/, ''), ours = /@kortek\./i, hm = function (t) { var d = new Date(t); return md(t) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
        var m = /(첫|두|세|네|다섯|\d{1,2})\s*번/.exec(s), k = m ? ({ 첫: 1, 두: 2, 세: 3, 네: 4, 다섯: 5 }[m[1]] || +m[1]) : /마지막|맨\s*끝/.test(s) ? P.L.length : 0;
        if (k) { var r = P.L[k - 1]; if (!r) return '📨 앞 표에는 메일이 ' + P.L.length + '건뿐입니다.' + T0; return '📨 **' + k + '번째 — ' + cut(r.sj, 90) + '**\n- ' + hm(r.t) + ' · ' + who9(r.se) + ' · ' + r.ps.join(', ') + (r.i >= 0 ? ' · #G' + r.i : '') + (r.c ? '\n\n**핵심**\n' + cut(r.c, 400) : '') + '\n\n**글 앞부분**\n> ' + (cut(r.b.replace(/\s+/g, ' ').trim(), 450) || '(글이 비어 있습니다)') + T0; }
        var nm = namesIn(s)[0], f = /밖|외부|고객|사외/.test(s) ? ['밖에서 온 것', function (x) { return /@/.test(x.se) && !ours.test(x.se); }] : /우리|내부|사내|코텍/.test(s) ? ['우리 쪽이 쓴 것', function (x) { return ours.test(x.se); }] : nm ? [nm + ' 님이 보낸 것', function (x) { return x.se.indexOf(nm) >= 0 || who9(x.se).indexOf(nm) >= 0; }] : null; if (!f) { var d = await views(), ns = d ? await projNames(s, d.V) : []; if (ns.length) f = [ns[0], function (x) { return ns.some(function (n) { return x.ps.indexOf(n) >= 0; }); }]; } if (!f) return null;
        var L = P.L.filter(f[1]); window._qaMailLast = L.length ? { L: L, at: Date.now() } : P; return '📨 **앞 메일 ' + P.L.length + '건 중 ' + f[0] + ' — ' + L.length + '건**' + (L.length ? '\n\n| 언제 | 보낸 사람 | 제목 | 프로젝트 |\n|---|---|---|---|\n' + L.slice(0, 20).map(function (r) { return '| ' + [hm(r.t), who9(r.se), (r.i >= 0 ? '#G' + r.i + ' ' : '') + cut(r.sj, 54), cut(r.ps[0], 26)].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 20 ? '\n\n외 ' + (L.length - 20) + '건' : '') : '') + (f[0] === '밖에서 온 것' && L.length ? '\n\n회사 밖 주소에서 온 것이라 고객 말고 공급사·시험소도 들어 있습니다.' : '') + T0;
    };
    // 📊 JIRA 이슈 통계 — 누가 빨리 닫나 · 월별 생김/닫힘 · 기구/회로 · 다시 열림 · 고치지 않고 닫음 · 크리티컬 나이 · 주제 개수
    window.QA_ISSUE_COMP = window.QA_ISSUE_COMP || [['기구', /기구|메카|mech/i, /^ME$/i], ['회로', /회로|하드웨어|H\/?W/i, /^H\/W$/i], ['펌웨어', /펌웨어|F\/?W|firmware|소프트/i, /^(F|S)\/W$/i], ['터치', /터치|touch|tsp/i, /^TOUCH$/i]];
    window._qaIssueStat = async function (q) {
        var J = await teamJira('ORDER BY created DESC', 1000); if (!J) return null; var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : [], I = J.I.filter(function (i) { return !ns.length || ns.indexOf(J.own(i)) >= 0; }), who = ns.length ? ns.join(', ') : '우리 팀 프로젝트', dd = function (a, b) { return Math.max(0, (+new Date(b) - +new Date(a)) / DAY); }, mid = function (A) { A = A.slice().sort(function (a, b) { return a - b; }); return A.length ? A[Math.floor((A.length - 1) / 2)] : 0; }, r1 = function (x) { return x < 1 ? '하루 안' : Math.round(x) + '일'; }, line = function (i, x) { return '- ' + i.key + ' ' + cut(i.summary, 56) + ' — ' + (x || '') + (i.assignee || '담당 없음') + ' · ' + J.own(i); }, ft = '\n\n개요에 JIRA 코드가 적힌 프로젝트의 이슈 ' + J.I.length + '건에서 셌습니다.' + J9; if (!I.length) return '📊 **' + who + '** 의 JIRA 이슈가 없습니다.' + ft;
        if (/빨리|빠른|빠르/.test(q)) { var P = {}; I.forEach(function (i) { if (i.resolved && i.assignee) (P[i.assignee] = P[i.assignee] || []).push(dd(i.created, i.resolved)); }); var K = Object.keys(P).filter(function (k) { return P[k].length >= 3; }).sort(function (a, b) { return mid(P[a]) - mid(P[b]); }), few = Object.keys(P).filter(function (k) { return P[k].length < 3; }); if (!K.length) return null; return '⏱ **이슈를 가장 빨리 닫는 사람은 ' + K[0] + ' 님입니다** (가운데값 ' + r1(mid(P[K[0]])) + ')\n\n| 사람 | 닫은 이슈 | 가운데값 | 가장 빠름 | 가장 느림 |\n|---|---|---|---|---|\n' + K.slice(0, 15).map(function (k) { return '| ' + [k, P[k].length, r1(mid(P[k])), r1(Math.min.apply(null, P[k])), r1(Math.max.apply(null, P[k]))].map(cell).join(' | ') + ' |'; }).join('\n') + (few.length ? '\n\n닫은 이슈가 3건 미만인 ' + few.length + '명은 뺐습니다.' : '') + '\n\n마지막 담당자 이름으로 센 것이고, 맡은 이슈의 어려움이 사람마다 달라 일솜씨를 견주는 숫자는 아닙니다.' + ft; }
        if (/월별|달별|달마다|매달/.test(q)) { var y = /작년|지난해/.test(q) ? new Date().getFullYear() - 1 : new Date().getFullYear(), M = {}, g = function (k) { return M[k] = M[k] || [0, 0]; }; I.forEach(function (i) { var c = String(i.created || '').slice(0, 7), r = String(i.resolved || '').slice(0, 7); if (+c.slice(0, 4) === y) g(c)[0]++; if (+r.slice(0, 4) === y) g(r)[1]++; }); var Z = Object.keys(M).sort(), s0 = 0, s1 = 0; Z.forEach(function (k) { s0 += M[k][0]; s1 += M[k][1]; }); var acc = 0; return '📊 **' + y + '년 이슈 — 생긴 것 ' + s0 + '건, 닫힌 것 ' + s1 + '건** (' + who + ')\n\n| 달 | 생김 | 닫힘 | 차이 |\n|---|---|---|---|\n' + Z.map(function (k) { acc = M[k][0] - M[k][1]; return '| ' + [(+k.slice(5)) + '월', M[k][0], M[k][1], (acc > 0 ? '+' : '') + acc].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n지금 열려 있는 것은 ' + I.filter(function (i) { return !i.resolution; }).length + '건입니다.' + ft; }
        if (/재발|다시\s*(열|생|나)|재오픈/.test(q)) { var A = I.filter(function (i) { return /다시|reopen/i.test(i.status || ''); }), B2 = {}; I.forEach(function (i) { var k = String(i.summary || '').toLowerCase().replace(/[^가-힣a-z0-9]+/g, ' ').trim().split(' ').filter(function (w) { return w.length > 1; }).slice(0, 4).join(' '); if (k.split(' ').length >= 2) (B2[k] = B2[k] || []).push(i); }); var D = Object.keys(B2).filter(function (k) { return B2[k].length > 1; }).map(function (k) { return B2[k]; }); return '🔁 **다시 열린 이슈 ' + A.length + '건**' + (A.length ? '\n' + A.map(function (i) { return line(i, '만든 날 ' + String(i.created).slice(0, 10) + ' · '); }).join('\n') : '') + (D.length ? '\n\n**제목이 거의 같은 이슈가 두 번 이상 올라온 것** ' + D.length + '가지\n' + D.slice(0, 8).map(function (L) { return '- ' + cut(L[0].summary, 50) + ' — ' + L.map(function (i) { return i.key + (i.resolution ? '(닫힘)' : '(열림)'); }).join(', '); }).join('\n') : '') + '\n\n지금 "다시 열림" 상태인 것만 셌습니다. 다시 열렸다가 또 닫힌 것은 앱이 이력을 읽지 않아 알 수 없습니다.' + ft; }
        if (/(해결책|해결\s*방법|대책|고치지)/.test(q)) { var C = I.filter(function (i) { return i.resolution; }), W = C.filter(function (i) { return !/^Fixed$/i.test(i.resolution); }), N = C.filter(function (i) { return i.answered === false; }), G = {}; W.forEach(function (i) { G[i.resolution] = (G[i.resolution] || 0) + 1; }); return '📝 **닫힌 이슈 ' + C.length + '건 중**\n\n**담당자 댓글이 한 번도 없이 닫힌 것** ' + N.length + '건' + (N.length ? '\n' + N.slice(0, 10).map(function (i) { return line(i, i.resolution + ' · '); }).join('\n') + (N.length > 10 ? '\n- 외 ' + (N.length - 10) + '건' : '') : '') + '\n\n**고치지 않고 닫은 것** ' + W.length + '건 (' + (Object.keys(G).map(function (k) { return k + ' ' + G[k]; }).join(' · ') || '없음') + ')' + (W.length ? '\n' + W.slice(0, 8).map(function (i) { return line(i, i.resolution + ' · '); }).join('\n') + (W.length > 8 ? '\n- 외 ' + (W.length - 8) + '건' : '') : '') + '\n\n담당자가 댓글을 안 달았다는 뜻이고, 다른 사람이 적었거나 본문에 대책이 있을 수 있습니다.' + ft; }
        if (/며칠|평균|오래/.test(q) && /크리티컬|급한|중요/.test(q)) { var O = I.filter(function (i) { return isCrit(i) && !i.resolution; }).map(function (i) { return { i: i, d: Math.round((t00() - new Date(String(i.created).slice(0, 10) + 'T00:00:00')) / DAY) }; }).sort(function (a, b) { return b.d - a.d; }); if (!O.length) return '✅ 열려 있는 크리티컬 이슈가 없습니다.' + ft; return '🔴 **열린 크리티컬 이슈 ' + O.length + '건 — 평균 ' + Math.round(O.reduce(function (a, x) { return a + x.d; }, 0) / O.length) + '일째** (가운데값 ' + mid(O.map(function (x) { return x.d; })) + '일)\n' + O.map(function (x) { return line(x.i, x.d + '일째 · '); }).join('\n') + ft; }
        var KC = window.QA_ISSUE_COMP.filter(function (x) { return x[1].test(q); }), cnt = function (x) { return I.filter(function (i) { return [].concat(i.components || []).some(function (c) { return x[2].test(c); }) || (x[0] === '터치' && /touch|터치|tsp/i.test(i.summary || '')); }); };
        if (KC.length >= 2 || /분류|종류별|구성/.test(q)) { var T = (KC.length >= 2 ? KC : window.QA_ISSUE_COMP).map(function (x) { var L = cnt(x); return [x[0], L.length, L.filter(function (i) { return !i.resolution; }).length, mid(L.filter(function (i) { return i.resolved; }).map(function (i) { return dd(i.created, i.resolved); }))]; }).sort(function (a, b) { return b[1] - a[1]; }); return '📊 **' + T[0][0] + ' 이슈가 가장 많습니다 — ' + T[0][1] + '건** (' + who + ')\n\n| 분류 | 모두 | 열린 것 | 닫는 데(가운데값) |\n|---|---|---|---|\n' + T.map(function (x) { return '| ' + [x[0], x[1], x[2], r1(x[3])].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\nJIRA 의 구성 요소(ME·H/W·F/W·TOUCH)로 나눴습니다. 터치는 제목에 터치·TSP 가 든 것도 넣어 다른 분류와 겹칠 수 있습니다.' + ft; }
        if (KC.length === 1) { var L = cnt(KC[0]), op = L.filter(function (i) { return !i.resolution; }); return '📊 **' + who + ' 의 ' + KC[0][0] + ' 이슈 ' + L.length + '건** (열린 것 ' + op.length + ', 전체 ' + I.length + '건 중)' + (L.length ? '\n' + L.slice(0, 15).map(function (i) { return line(i, (i.resolution ? '닫힘' : '열림') + ' · '); }).join('\n') + (L.length > 15 ? '\n- 외 ' + (L.length - 15) + '건' : '') : '') + '\n\n구성 요소가 ' + KC[0][0] + '인 것' + (KC[0][0] === '터치' ? '과 제목에 터치·TSP 가 든 것' : '') + '입니다.' + ft; }
        return null;
    };
    // 📔 일일 노트를 모아 본다 — 어느 프로젝트에 많이 썼나 · 하기로 하고 안 한 일 · 안 풀린 막힌 일 · 누가 썼나 · 내가 안 쓴 날
    async function noteRange(a, b) { var D = [], R = []; for (var t = a; t <= b; t += DAY) D.push(ymd(t + 36e5)); for (var i = 0; i < D.length; i += 6) { var X = await Promise.all(D.slice(i, i + 6).map(function (d) { return window.dailyLoadDay(d).catch(function () { return []; }); })); X.forEach(function (L, j) { (L || []).forEach(function (o) { R.push({ d: D[i + j], o: o, k: String(o.key || o.userKey || '').toLowerCase() }); }); }); } return R; }
    function noteSame(a, b) { var f = function (s) { return String(s || '').toLowerCase().replace(/[^가-힣a-z0-9 ]+/g, ' ').split(/\s+/).filter(function (w) { return w.length > 1; }); }, A = f(a), B9 = f(b); if (!A.length || !B9.length) return false; var h = A.filter(function (w) { return B9.indexOf(w) >= 0; }).length; return h >= 2 || h === Math.min(A.length, B9.length); }
    window._qaNotePick = async function (q) {
        if (!window.dailyLoadDay) return null; await ident(); var mk = meKey(), t0 = t00(), n0 = new Date(), D7 = '일월화수목금토', me = (person('') || {}).name || '내', dl = function (s) { var x = new Date(s + 'T00:00:00'); return (x.getMonth() + 1) + '/' + x.getDate() + '(' + D7.charAt(x.getDay()) + ')'; }, foot = '\n\n일일 노트에 적힌 것만 셌습니다.' + T0;
        if (/안\s*쓴|안\s*적은|빠진|빼먹/.test(q)) { var w = week(/주|달|월/.test(q) ? q : '이번 달'), a = w[0], b = Math.min(w[1], t0), R = (await noteRange(a, b)).filter(function (r) { return r.k === mk; }), has = {}; R.forEach(function (r) { if ((r.o.items || []).length || (r.o.dayType && r.o.dayType !== 'work')) has[r.d] = r.o.dayType || 'work'; }); var miss = [], n = 0; for (var t = a; t <= b; t += DAY) { var s = ymd(t + 36e5), g = new Date(s + 'T00:00:00').getDay(); if (g === 0 || g === 6 || (window.isHoliday && window.isHoliday(s))) continue; n++; if (!has[s]) miss.push(s); } var td = ymd(t0 + 36e5), past = miss.filter(function (s) { return s !== td; }); return '📔 **' + w[2] + ' 노트를 안 쓴 날 ' + past.length + '일**' + (past.length ? ' — ' + past.map(dl).join(', ') : '') + '\n- 근무일 ' + n + '일 중 쓴 날 ' + (n - miss.length) + '일' + (miss.indexOf(td) >= 0 ? '\n- 오늘은 아직 안 썼습니다' : '') + '\n\n주말과 앱에 등록된 휴일은 뺐습니다. 휴가·출장으로 적은 날은 쓴 것으로 봤습니다.' + foot; }
        if (/누가|누구|사람/.test(q) && projIn(q)) { var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var w2 = /주|달|월|오늘|어제/.test(q) ? week(q) : [t0 - 30 * DAY, t0, '최근 30일'], G = {}; (await noteRange(w2[0], Math.min(w2[1], t0))).forEach(function (r) { (r.o.items || []).forEach(function (it) { if (ns.indexOf(bare(it.project || '')) < 0) return; var k = r.o.name || r.k, o = G[k] = G[k] || { n: 0, d: {}, last: null }; o.n++; o.d[r.d] = 1; if (!o.last || r.d >= o.last.d) o.last = { d: r.d, t: it.name || it.note }; }); }); var K = Object.keys(G).sort(function (x, y) { return G[y].n - G[x].n; }); return '📔 **' + ns.join(', ') + ' 일을 노트에 쓴 사람 ' + K.length + '명** (' + w2[2] + ')' + (K.length ? '\n\n| 사람 | 항목 | 날 | 마지막 |\n|---|---|---|---|\n' + K.map(function (k) { return '| ' + [k, G[k].n, Object.keys(G[k].d).length + '일', dl(G[k].last.d) + ' ' + cut(G[k].last.t, 40)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + foot; }
        if (/시간|많이|비중|어느\s*프로젝트/.test(q)) { var w3 = week(/주|달|월|올해/.test(q) ? q : '이번 달'), P = {}, tot = 0, dn = {}; (await noteRange(w3[0], Math.min(w3[1], t0))).filter(function (r) { return r.k === mk; }).forEach(function (r) { (r.o.items || []).forEach(function (it) { var p = bare(it.project || '') || '(프로젝트 안 적음)', o = P[p] = P[p] || { n: 0, d: {} }; o.n++; o.d[r.d] = 1; dn[r.d] = 1; tot++; }); }); var K3 = Object.keys(P).sort(function (x, y) { return P[y].n - P[x].n; }); if (!K3.length) return '📔 ' + w3[2] + '에 ' + me + ' 님이 쓴 일일 노트가 없어 알 수 없습니다.' + foot; return '📔 **' + w3[2] + ' 가장 많이 적은 프로젝트는 ' + K3[0] + ' 입니다** (' + P[K3[0]].n + '건, ' + Math.round(P[K3[0]].n / tot * 100) + '%)\n\n| 프로젝트 | 항목 | 비율 | 날 |\n|---|---|---|---|\n' + K3.slice(0, 12).map(function (p) { return '| ' + [p, P[p].n, Math.round(P[p].n / tot * 100) + '%', Object.keys(P[p].d).length + '일'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n노트에는 걸린 시간이 없어 **항목 수**로 견줬습니다(노트 쓴 날 ' + Object.keys(dn).length + '일, 항목 ' + tot + '건). 실제 시간과 다를 수 있습니다.' + foot; }
        var blk = /막힌|막혀/.test(q), all = /팀|모두|전체/.test(q), w4 = blk ? [t0 - 30 * DAY, t0, '최근 30일'] : week(/주|달|월|어제/.test(q) ? q : '지난주'), N = (await noteRange(w4[0], t0)).filter(function (r) { return all || r.k === mk; }).sort(function (x, y) { return x.d < y.d ? -1 : 1; }), src = [];
        N.forEach(function (r) { if (+new Date(r.d + 'T00:00:00') > w4[1]) return; (r.o.items || []).forEach(function (it) { var v = String((blk ? it.issue : it.next) || '').trim(); if (v && !/^(없음|-|없습니다|n\/?a)$/i.test(v)) src.push({ d: r.d, n: it.name || '', v: v, p: bare(it.project || ''), k: r.k, who: r.o.name || r.k }); }); });
        var out = [], done = []; src.forEach(function (x) { var later = null; N.forEach(function (r) { if (r.d <= x.d || r.k !== x.k) return; (r.o.items || []).forEach(function (it) { if (noteSame(it.name, x.n) && (bare(it.project || '') === x.p)) later = { d: r.d, it: it }; }); }); if (later && (blk ? !String(later.it.issue || '').trim() : String(later.it.note || '').trim())) { x.l = later.d; done.push(x); } else out.push(x); }); var sn = {}; out = out.reverse().filter(function (x) { var k = x.n + x.p + x.k; if (sn[k]) return false; sn[k] = 1; return true; });
        if (!src.length) return (blk ? '🚧' : '📔') + ' **' + w4[2] + ' ' + (all ? '팀' : me + ' 님') + ' 노트에 ' + (blk ? '막힌 일' : '할 일') + '을 적은 것이 없습니다.** 그래서 남은 일이 있는지 노트로는 알 수 없습니다.' + (all ? '' : '\n\n팀 전체를 보려면 "팀 노트에 적힌 막힌 일 중 아직 안 풀린 거" 처럼 물어봐 주세요.') + foot;
        return (blk ? '🚧 **노트에 적은 막힌 일 중 아직 풀렸다는 말이 없는 것 ' : '📔 **' + w4[2] + ' 노트에 하기로 적고, 그 뒤 했다는 말이 없는 일 ') + out.length + '건** (' + (all ? '팀' : me + ' 님') + ', ' + w4[2] + ')' + (out.length ? '\n' + out.slice(0, 15).map(function (x) { return '- ' + dl(x.d) + ' **' + cut(x.n || '(이름 없음)', 46) + '**' + (all ? ' · ' + x.who : '') + (x.p ? ' — ' + x.p : '') + '\n  - ' + cut(x.v.replace(/\s+/g, ' '), 140); }).join('\n') + (out.length > 15 ? '\n- 외 ' + (out.length - 15) + '건' : '') : '') + (src.length ? '\n\n그 기간에 적은 ' + src.length + '건 중 ' + done.length + '건은 뒤 노트에 ' + (blk ? '막힌 말 없이' : '한 일로') + ' 다시 나왔습니다.' : '\n\n그 기간 노트에 ' + (blk ? '막힌 일' : '할 일') + '을 적은 것이 없습니다.') + '\n\n업무 이름이 비슷한지로 짝지은 것이라, 노트에 안 적고 끝낸 일도 남아 있을 수 있습니다.' + foot;
    };
    // 📄 문서 리비전 · 덜 채운 문서 · 도면(모델) 리비전
    window._qaDocRev = async function (q) {
        var d = await views(), g = await window._qaSourcesFor('모든 프로젝트 업무'); if (!d || !g) return null; var ns = await projNames(q, d.V), td = function (s) { return (s.open ? window.tabData : s.td) || {}; }, full = function (b) { b = b || {}; var f = Object.keys(b.fields || {}).filter(function (k) { return String(b.fields[k] == null ? '' : b.fields[k]).trim(); }).length, a = 0; Object.keys(b.att || {}).forEach(function (k) { a += Array.isArray(b.att[k]) ? b.att[k].length : b.att[k] ? 1 : 0; }); return { f: f, a: a, l: (b.labelItems || []).length }; };
        if (/도면|모델/.test(q) && ns.length) { var PL = (window._plData || {}).rows || [], M = []; ns.slice(0, 8).forEach(function (n) { var s = g.srcs.filter(function (x) { return bare(x.file) === n; })[0]; (s ? td(s).projectModels || [] : []).forEach(function (m) { M.push(Object.assign({ _p: n }, m)); }); }); if (!M.length || !M.some(function (m) { return /REV/i.test(String(m['고객모델명'] || '')) || PL.some(function (p) { return m.KTKPN && String(p.ktkPn) === String(m.KTKPN) && (p.prodRev || p.agileRev); }); })) return null; return '📐 **' + ns.slice(0, 8).join(', ') + ' 고객 도면 리비전**\n\n| 모델 | 고객 PN | 앱에 적힌 REV | 제품 목록 REV |\n|---|---|---|---|\n' + M.map(function (m) { var t = String(m['고객모델명'] || ''), rv = [], x, re = /REV\.?\s*([A-Z0-9]{1,3}(?:\.\d+)?)\b/gi; while ((x = re.exec(t))) if (rv.indexOf(x[1]) < 0) rv.push(x[1]); var r = PL.filter(function (p) { return String(p.ktkPn || '') === String(m.KTKPN || '-'); })[0] || {}; return '| ' + [(ns.length > 1 ? cut(m._p, 24) + ' ' : '') + (m.unitId || '-'), (t.match(/\d{6,7}[A-Z0-9\-]*/g) || []).slice(0, 2).join(', ') || '-', rv.join(', ') || '안 적힘', [r.prodRev && '제품 ' + r.prodRev, r.agileRev && 'Agile ' + r.agileRev].filter(Boolean).join(' · ') || '안 적힘'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n개요의 고객모델명과 제품 목록에 사람이 적은 값입니다. 고객이 새 도면을 보냈는데 아직 안 고쳤으면 옛 리비전일 수 있으니, 메일이나 NAS 의 도면 파일로 확인해 주세요.' + T0; }
        var lab = {}; (window.DOC_FORMS || []).forEach(function (f) { if (!f.hidden) lab[f.id] = f.label; });
        if (/리비전|rev/i.test(q)) { var K = docWord(q); if (!K) return null; if (!ns.length && /이\s*프로젝트/.test(q)) ns = [bare(window.currentDriveFileName)]; var U7 = unitsIn(q), R = []; g.srcs.forEach(function (s) { var n = bare(s.file); if (ns.length && ns.indexOf(n) < 0) return; var D = td(s).documents || {}; Object.keys(D).forEach(function (k) { var m = /^([a-z\-]+)(?:@([^#]+))?(?:#(.*))?$/.exec(k); if (!m || m[1] !== K[0] || (U7.length && U7.indexOf(String(m[3] || '').toUpperCase()) < 0)) return; var rv = Object.keys(D[k].revisions || {}).filter(function (r) { return /^R\d+$/.test(r); }).filter(function (r) { var c = full(D[k].revisions[r]); return c.f + c.a + c.l; }).sort(function (a, b) { return a.slice(1) - b.slice(1); }); if (rv.length) R.push([n, m[3] || '-', m[2] || '-', rv[rv.length - 1], rv.join(', ')]); }); }); R.sort(function (a, b) { return b[3].slice(1) - a[3].slice(1); }); return '📄 **' + (lab[K[0]] || K[0]) + ' 리비전**' + (R.length ? ' — 가장 높은 것은 **' + R[0][3] + '** (' + R[0][0] + (R[0][1] !== '-' ? ' ' + R[0][1] : '') + ')\n\n| 프로젝트 | 모델 | 단계 | 최신 | 있는 리비전 |\n|---|---|---|---|---|\n' + R.slice(0, 25).map(function (x) { return '| ' + x.map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n내용이 적힌 리비전이 없습니다.') + '\n\n앱의 문서 화면에서 쓴 것만입니다. 파일로만 만든 문서의 리비전은 알 수 없습니다.' + T0; }
        var n9 = ns[0] || bare(window.currentDriveFileName), s9 = g.srcs.filter(function (x) { return bare(x.file) === n9; })[0]; if (!s9) return null; var D9 = td(s9).documents || {}, us = (td(s9).projectModels || []).map(function (m) { return m.unitId; }).filter(Boolean), T = Object.keys(lab).map(function (id) { var H = {}; Object.keys(D9).forEach(function (k) { var m = /^([a-z\-]+)(?:@([^#]+))?(?:#(.*))?$/.exec(k); if (!m || m[1] !== id) return; var bs = Object.keys(D9[k].revisions || {}).map(function (r) { return D9[k].revisions[r]; }).concat([D9[k]]), sum = bs.reduce(function (a, b) { var c = full(b); return a + c.f + c.a + c.l; }, 0), u = m[3] || ''; H[u] = (H[u] || 0) + sum; }); var none = us.filter(function (u) { return !H[u]; }), tot = Object.keys(H).reduce(function (a, k) { return a + H[k]; }, 0); return { l: lab[id], none: none, tot: tot, H: H }; }).sort(function (a, b) { return a.tot - b.tot; });
        return '📄 **' + n9 + ' 문서 — 덜 채워진 순서**\n\n| 문서 | 직접 채운 칸·파일 | 아직 빈 모델 |\n|---|---|---|\n' + T.map(function (x) { return '| ' + [x.l, x.tot || '없음', x.tot && !x.none.length ? '-' : (x.none.join(', ') || '모두')].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n앱이 저절로 채우는 칸은 세지 않아서, 숫자가 작아도 문서는 거의 차 있을 수 있습니다. 빈 칸이 정확히 어디인지는 문서 화면 오른쪽의 **수정·확인** 칸에서 볼 수 있습니다.' + T0;
    };
    // 🏭 공급사·제조사에서 본 질문 — 저장된 BOM 의 제조사 칸(뭐 납품·어디 들어가·제일 비싼·제조사 빈 칸·한 업체만)과 견적 메일
    function mkSq(s) { return String(s || '').toUpperCase().replace(/\(주\)|㈜|주식회사|CO\.?,?\s*LTD\.?|LIMITED|COMPANY|INC\.?/g, '').replace(/[^가-힣A-Z0-9]/g, ''); }
    function mkTok(q) { return (String(q).toUpperCase().match(/[가-힣]{2,}|[A-Z][A-Z0-9&.\-]{2,}/g) || []).map(function (w) { return w.replace(/(에서만|에서|이랑|한테|에게|으로|이|가|은|는|을|를|의|랑)$/, '').replace(/[^가-힣A-Z0-9]/g, ''); }).filter(function (w) { return w.length >= 2 && !/^(부품|자재|제품|커넥터|하네스|케이블|패널|우리|견적|얼마|납품|프로젝트|어디|제일|가장|비싼|업체|제조사|공급사|BOM|MVD|TVD|TPR|몇|종류|들어|쓰는|중|뭐)/.test(w); }); }
    function mkOf(r, T) { var s = mkSq(r && r.MFRPN); return !!s && T.some(function (t) { return s.indexOf(t) >= 0 || (s.length >= 3 && t.indexOf(s) >= 0); }); }
    window._qaMaker = async function (q) {
        var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : [], g = await window._qaSourcesFor('모든 프로젝트 업무'); if (!d || !g) return null; var T = mkTok(q).filter(function (t) { return !ns.some(function (n) { return mkSq(n).indexOf(t) >= 0; }); }), won = function (v) { return v >= 100 ? Math.round(v).toLocaleString('en-US') + '원' : +v.toFixed(2) + '원'; }, nm = function (r) { var t = String(r.OJTXP || ''); return /=$/.test(t) ? t.replace(/=$/, '') + (r.ZTEXT || '') : t; }, nb = 0, P = {}, all = {}, blank = {}; var K = window.QA_BOM_PARTS.filter(function (x) { return x[1].test(q); })[0] || (/커넥터|connector/i.test(q) ? ['커넥터', null, /^(CON|JACK)/i] : null);
        g.srcs.forEach(function (s) { var n = bare(s.file); if (ns.length && ns.indexOf(n) < 0) return; var B9 = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}, any = 0; Object.keys(B9).forEach(function (u) { ((B9[u] || {}).rows || []).forEach(function (r) { if (!r || !r.IDNRK) return; any = 1; var mk = String(r.MFRPN || '').trim(); (mk && mk !== '-' ? all : blank)[r.IDNRK] = { r: r, n: n, u: u }; if (!T.length || !mkOf(r, T) || (K && !K[2].test(String(r.OJTXP || '')))) return; var o = P[r.IDNRK] = P[r.IDNRK] || { r: r, w: {} }; var k = n + (u ? ' ' + u : ''); o.w[k] = (o.w[k] || 0) + (parseFloat(String(r.MENGE).replace(/,/g, '')) || 0); }); }); if (any) nb++; });
        var ft = '\n\nBOM 을 앱에 받아 둔 프로젝트 ' + nb + '개만 봤습니다.' + (ns.length ? '' : ' 다른 프로젝트에 더 쓰일 수 있습니다.') + T0;
        if (/견적|가격\s*제안/.test(q) && T.length) { var MN = /(US\$|\$|USD|₩|€)\s?\d[\d,.]*|\d[\d,.]*\s*(원|만원|USD|달러|불|VND|위안|RMB)/i, hit = function (t) { t = mkSq(t); return T.some(function (x) { return t.indexOf(x) >= 0; }); }, L = await mailsOf('mkq:' + T.join(), ns.length ? ns : null, 180, function (o) { var a = o.n + ' ' + o.c + ' ' + o.d + ' ' + o.sj; return hit(a) && /견적|quot|단가|price/i.test(a) ? (MN.test(a) ? 2 : 1) : 0; }); if (!L.length) return '💬 **' + T.join(' ') + '** 의 견적 이야기가 최근 180일 메일에 없습니다.' + T0; var M2 = L.filter(function (r) { return r.k === 2; }), M1 = L.filter(function (r) { return r.k !== 2; }); return '💬 **' + T.join(' ') + ' 견적** — 금액이 적힌 메일 ' + M2.length + '건' + (M2.length ? '\n' + M2.slice(0, 8).map(function (r) { return mline(r, r.c); }).join('\n') : '. 견적 메일은 있지만 **금액은 앱이 읽은 글에 없습니다** — 첨부 파일에 있을 가능성이 큽니다.') + (M1.length ? '\n\n**금액 없이 견적만 말한 메일** ' + M1.length + '건\n' + M1.slice(0, M2.length ? 3 : 6).map(function (r) { return mline(r, r.c); }).join('\n') : '') + '\n\n앱은 메일 글만 읽습니다. 첨부된 견적서 안의 금액은 원본을 열어 확인해 주세요.' + T0; }
        if (!nb) return ns.length ? '🏭 **' + ns.join(', ') + '** 의 BOM 이 앱에 저장돼 있지 않아 제조사를 알 수 없습니다.' + T0 : null;
        if (/(제조사|메이커).{0,8}(안\s*적|없|빈|비어)/.test(q)) { var Bk = Object.keys(blank).filter(function (c) { return !all[c]; }); return '🕳 **' + (ns.join(', ') || '저장된 BOM') + ' — 제조사가 안 적힌 부품 ' + Bk.length + '종**' + (Bk.length ? '\n' + Bk.slice(0, 25).map(function (c) { var b = blank[c]; return '- ' + c + ' ' + cut(nm(b.r), 60) + ' — ' + (ns.length === 1 ? '' : b.n + ' ') + b.u; }).join('\n') + (Bk.length > 25 ? '\n- 외 ' + (Bk.length - 25) + '종' : '') : '') + '\n\n반제품처럼 우리가 조립하는 것은 제조사가 비어 있는 것이 맞을 수 있습니다.' + ft; }
        if (/한\s*(업체|곳|군데|회사).{0,6}만|단독|독점|이원화|대체\s*공급/.test(q)) { var C = Object.keys(all), G = {}; C.forEach(function (c) { var m = String(all[c].r.MFRPN).trim(); (G[m] = G[m] || []).push(c); }); var top = C.sort(function (a, b) { return unitPrice(all[b].r) - unitPrice(all[a].r); }).slice(0, 10); return '🏭 **한 업체에서만 살 수 있는지는 앱 자료로 알 수 없습니다.** BOM 에는 부품마다 제조사가 하나만 적히고, 대체 업체가 있는지는 나오지 않습니다.\n\n**먼저 확인해 볼 만한 비싼 부품** (' + (ns.join(', ') || '저장된 BOM') + ')\n' + top.map(function (c) { return '- ' + c + ' ' + cut(nm(all[c].r), 46) + ' — ' + all[c].r.MFRPN + ' · ' + won(unitPrice(all[c].r)); }).join('\n') + '\n\n제조사 ' + Object.keys(G).length + '곳, 부품 ' + C.length + '종입니다. 대체 업체는 구매팀의 공급사 목록이나 승인원으로 확인해 주세요.' + ft; }
        var Z = Object.keys(P).map(function (c) { return P[c]; }); if (!T.length) return null; if (!Z.length) return (window.QA_MK_SHAPE.test(T.join(' ')) || /^[A-Z]{4,}$/.test(T[0])) ? '🏭 저장된 BOM 에 **' + T.join(' ') + '**' + (K ? ' 의 ' + K[0] : '') + ' 부품이 없습니다.' + ft : null; var name = String(Z[0].r.MFRPN).trim();
        if (/비싼|비싸|싼\s|단가|가격/.test(q)) { Z.sort(function (a, b) { return (unitPrice(b.r) - unitPrice(a.r)) * (/제일\s*싼|가장\s*싼/.test(q) ? -1 : 1); }); return '🏭 **' + name + ' 부품 중 가장 ' + (/싼/.test(q) && !/비싼/.test(q) ? '싼' : '비싼') + ' 것은 ' + Z[0].r.IDNRK + ' 입니다** — ' + won(unitPrice(Z[0].r)) + '\n\n| 코드 | 내역 | 단가 | 쓰는 곳 |\n|---|---|---|---|\n' + Z.slice(0, 10).map(function (o) { return '| ' + [o.r.IDNRK, cut(nm(o.r), 46), won(unitPrice(o.r)), cut(Object.keys(o.w).join(', '), 50)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n단가는 SAP 표준가격이고 모두 ' + Z.length + '종입니다.' + ft; }
        var W = {}, GR = {}; Z.forEach(function (o) { Object.keys(o.w).forEach(function (k) { W[k] = (W[k] || 0) + 1; }); var gk = String(o.r.WGBEZ60 || '-').split('/').pop(); GR[gk] = (GR[gk] || 0) + 1; }); Z.sort(function (a, b) { return Object.keys(b.w).length - Object.keys(a.w).length || unitPrice(b.r) - unitPrice(a.r); });
        return '🏭 **' + name + (K ? ' ' + K[0] : '') + ' — 부품 ' + Z.length + '종**\n- 종류: ' + Object.keys(GR).sort(function (a, b) { return GR[b] - GR[a]; }).slice(0, 8).map(function (k) { return k + ' ' + GR[k]; }).join(' · ') + '\n- 들어가는 곳: ' + Object.keys(W).sort(function (a, b) { return W[b] - W[a]; }).map(function (k) { return k + ' ' + W[k] + '종'; }).join(' · ') + '\n\n| 코드 | 내역 | 단가 | 들어가는 곳 |\n|---|---|---|---|\n' + Z.slice(0, 20).map(function (o) { return '| ' + [o.r.IDNRK, cut(nm(o.r), 46), won(unitPrice(o.r)), cut(Object.keys(o.w).join(', '), 60)].map(cell).join(' | ') + ' |'; }).join('\n') + (Z.length > 20 ? '\n\n외 ' + (Z.length - 20) + '종' : '') + '\n\nBOM 의 제조사 칸 기준입니다. 실제로 납품하는 대리점은 다를 수 있습니다.' + ft;
    };
    // 📘 앱 사용법 — "이거 어디서 해" (지금 화면의 버튼 이름으로 적는다. 화면이 바뀌면 이 목록만 고친다)
    window.QA_HOWTO = window.QA_HOWTO || [
        [/휴일|공휴일|연차\s*날/, '휴일 등록', ['업무 플래너 ▸ **캘린더** 를 엽니다.', '지금 달 제목 줄 오른쪽의 **휴일 등록** 을 누릅니다.'], '팀 공용이라 등록하면 모두의 간트 날짜 계산·캘린더에 반영됩니다.'],
        [/(BOM|비오엠).{0,14}(받|저장|넣|가져|불러|조회)/i, 'BOM 을 앱에 받아 두기', ['그 프로젝트를 열고 왼쪽 메뉴 **BOM** 으로 갑니다.', '모델이 여럿이면 제목 옆에서 모델을 고릅니다.', '자재번호를 넣고 **SAP 조회** 를 누릅니다(SAP 이 켜져 있어야 합니다).', '상단 파일 이름을 눌러 저장합니다.'], '모델마다 따로 받아야 합니다. 받아 두면 문답이 부품·단가·제조사 질문에 답할 수 있습니다.'],
        [/(PCB|회로|기구|거버|gerber|도면|3D|스텝|STEP|DWG|DXF).{0,14}(보|봐|열|뷰어)/i, '도면 보기(회로뷰어·기구뷰어)', ['**부품 보드(AD BD·컨버터·터치 컨트롤러 등)**: 왼쪽 메뉴 **주요부품** ▸ 그 구분 ▸ 헤더의 회로뷰어 단추', '**기구 도면·3D(STEP·DWG·DXF)**: 왼쪽 메뉴 **BOM** ▸ **기구뷰어**(하단 바로가기에도 있습니다)', '창에 파일을 끌어다 놓으면 등록되고 바로 보입니다.'], '거버·PADS·좌표 파일·zip 을 앱 안에서 읽습니다.'],
        [/(지운|지웠|삭제한|삭제했|실수|잘못).{0,16}(되돌|살리|복구|취소|돌려)|되돌리기|undo/i, '지운 것 되돌리기', ['**방금 한 일**: `Ctrl+Z` 로 되돌립니다(`Ctrl+Y` 는 다시 하기). 간트에서 지운 업무도 돌아옵니다.', '**오래됐거나 앱을 새로 연 뒤**: 상단 **프로젝트** ▸ **프로젝트 복원** 에서 지우기 전 시점을 고릅니다.'], '복원은 프로젝트 전체가 그 시점으로 돌아갑니다. 그 뒤에 고친 내용은 사라지니 먼저 확인해 주세요.'],
        [/복원|예전\s*(상태|버전|시점)|이전\s*(상태|버전|시점)|백업/, '프로젝트를 예전 상태로 복원', ['상단 **프로젝트** ▸ **프로젝트 복원** 을 누릅니다.', '목록에서 날짜와 시각을 보고 되돌릴 시점을 고릅니다.'], '프로젝트 전체가 그 시점으로 돌아갑니다. 한두 가지만 되돌릴 거라면 `Ctrl+Z` 가 먼저입니다.'],
        [/메일.{0,20}(엉뚱|잘못|다른\s*프로젝트|틀린).{0,30}/, '엉뚱한 프로젝트로 간 메일 바로잡기', ['상단 **AI 도구** ▸ **AI 업무 보관함** 을 엽니다.', '그 메일 카드를 찾아 **♻️ 이 프로젝트가 아님** 을 누릅니다. 그 프로젝트를 빼고 다시 판단합니다.', '가야 할 곳을 알면 카드에서 그 프로젝트를 골라 보냅니다.', '이미 간트에 들어간 업무가 남아 있으면 그 프로젝트 간트에서 지웁니다.'], '자주 틀리면 **설정** ▸ **메일 자동배치 설정** 에서 형제 모델의 대표를 정해 두세요.'],
        [/(API|에이피아이|AI|제미나이|gemini|groq).{0,6}(키|key)/i, 'AI 키 넣기', ['상단 **AI 도구** ▸ **AI 분석 설정** 을 엽니다.', '제공사(Gemini·Groq 등)를 고르고 키를 붙여 넣습니다.', '키가 여러 개면 **➕ 추가** 로 더 넣습니다. 한 개의 한도가 차면 다음 키로 자동으로 넘어갑니다.'], '키는 이 PC 에만 저장됩니다.'],
        [/테마|팔레트|(글자|화면|배경|앱)\s*색/, '테마 색 바꾸기', ['왼쪽 위 **KORTEK 로고** 를 누르면 컬러 팔레트가 열립니다.', '색을 고르고 적용합니다.'], '표 머리글·버튼·제목 색이 같이 바뀌고, 프로젝트마다 따로 저장됩니다.'],
        [/새\s*프로젝트|프로젝트\s*(만들|추가|생성|등록)/, '새 프로젝트 만들기', ['상단 **프로젝트** ▸ **새 프로젝트 추가** 를 누르면 마법사가 열립니다.', '개발 계획은 그룹웨어 문서에서, KTK PN 은 프로젝트 목록·SAP 에서 찾아 넣을 수 있습니다.', '끝내면 자동으로 저장됩니다.'], '메일키워드를 넣어 두면 그 프로젝트 메일이 저절로 배치됩니다.'],
        [/메일\s*(받는|수신|서버|계정)|텔레그램.{0,8}(설정|연결|등록)|(SAP|지라|JIRA|그룹웨어|NAS|나스).{0,8}(계정|로그인|비밀번호|비번)/i, '계정·메일·텔레그램 설정', ['상단 **설정** ▸ **로그인·저장소·알람 설정** 을 엽니다.', 'NAS · 그룹웨어·이메일 · SAP · JIRA · 메신저 구역에서 아이디와 비밀번호를 넣고 저장합니다.'], '비밀번호가 바뀌면 여기서 다시 저장해야 합니다. 계속 틀리면 계정이 잠길 수 있습니다.'],
        [/설치|다른\s*(PC|컴퓨터)|새\s*(PC|컴퓨터)/i, '다른 PC 에 설치하기', ['그 PC 의 Chrome 에서 앱을 열고 **설정** ▸ **로그인·저장소·알람 설정** 으로 갑니다.', '설치 안내에서 **설치 파일 받기** 를 누르고, 받은 파일을 두 번 누릅니다.', '끝나면 앱에서 NAS 아이디와 비밀번호로 로그인합니다.'], 'Chrome 이 경고하면 [유지] 를 누르세요.'],
        [/밀린\s*업무|지연.{0,8}정리/, '밀린 업무 정리', ['**간트차트** ▸ **일정 도구** 를 열고 **밀린 업무 정리** 를 누릅니다.', '끝난 업무를 골라 한꺼번에 완료로 바꿉니다.'], '지금 열린 프로젝트의 업무만 바꿀 수 있습니다.'],
        [/엑셀.{0,12}(저장|내보|뽑|받|불러|넣|올리)/, '엑셀로 내보내고 다시 넣기', ['그 화면 오른쪽 위 **엑셀 저장** 을 누릅니다.', '고친 뒤 같은 화면의 **불러오기** 로 다시 넣습니다.'], '불러오면 그 화면 내용이 통째로 바뀝니다. 바로 옆의 되돌리기로 취소할 수 있습니다.'],
        [/인쇄|프린트|PDF/i, '인쇄·PDF 로 저장', ['보고 있는 화면에서 `Ctrl+P` 를 누릅니다.', '프린터 대신 **PDF로 저장** 을 고르면 파일이 됩니다.'], '문서 화면은 **쪽 보기** 로 쪽이 어디서 나뉘는지 먼저 볼 수 있습니다.'],
        [/핀셋|핀\s*(꽂|설정|표시)/, '핀셋(중요 표시) 켜기', ['간트 **No. 칸 왼쪽의 세로 막대** 를 누르면 켜지고, 다시 누르면 꺼집니다.'], '켠 업무는 알람·캘린더·상황판에서 따로 모아 볼 수 있습니다.'],
        [/모델\s*(추가|늘리|더)|제품구분/, '모델(MVD·TVD·TPR) 추가', ['**프로젝트 개요** 의 **+ 모델 추가** 를 누르고 제품군을 고릅니다.'], '추가하면 고객 사양·BOM·재료비·문서가 모델마다 따로 저장됩니다.'],
        [/텔레그램.{0,12}(질문|물어|문답)|폰.{0,12}(질문|물어|문답)|휴대폰/, '폰(텔레그램)에서 질문하기', ['사내 봇에게 **/ai 질문** 이라고 보냅니다. 예: `/ai 이번 주 마감 업무`', '계속 물을 거면 **/문답** 을 한 번 보냅니다. 3시간 동안 앞에 아무것도 안 붙여도 질문으로 받습니다.', '일일 노트로 되돌리려면 **/보고** 를 보냅니다.'], 'PC 에 앱이 켜져 있어야 답이 옵니다. 처음이면 주소록의 내 줄에 텔레그램 ID 를 먼저 넣어야 합니다.'],
        [/(JIRA|지라|이슈).{0,12}(새로|만들|등록|추가|올리)/i, 'JIRA 이슈 만들기', ['**업무 플래너** ▸ **JIRA** 를 엽니다.', '헤더의 **새 이슈** 를 누르고 제목·내용·담당자를 적어 등록합니다.'], '그 모델에 JIRA 프로젝트 코드가 연결돼 있어야 합니다(프로젝트 개요의 JIRA 코드 칸).'],
        [/리비전|REV\b/i, '문서 새 리비전 만들기', ['**문서** 에서 그 문서를 고르고 모델을 맞춥니다.', '제목 옆 리비전(R1 …)의 **➕** 를 누릅니다.', '앞 리비전 내용을 복사할지 고르고, 바뀐 곳만 고칩니다.'], '**VS** 를 누르면 리비전끼리 무엇이 바뀌었는지 보여 줍니다. 재료비(M.C)도 같은 방식입니다.'],
        [/자재\s*(청구|보관함)|청구서|예약\s*(만들|생성)|MB21/i, '자재 청구(SAP 예약)', ['문답에서 자재를 조회하고 **🧺 담기** 를 누릅니다.', '화면 오른쪽 아래 **🧺 자재 보관함** 을 열어 수량과 사유를 적습니다.', '청구서 만들기를 누르고 한 번 확인하면 예약과 청구서 출력까지 이어집니다.'], '사유는 줄마다 꼭 적어야 하고, 한 번에 43건까지입니다. SAP 이 켜져 있어야 합니다.'],
        [/알람|알림/, '알람 켜기', ['**업무 하나만**: 간트 No. 칸 왼쪽 세로 막대(핀셋)를 켭니다.', '**메일·텔레그램으로 받기**: 상단 **설정** 에서 **간트 알람** 또는 **업무 알람** 을 ON 으로 바꿉니다. 처음에는 모두 꺼져 있습니다.', '날짜와 반복은 **알람/공지** 화면에서 고칩니다.'], '문답에서 "공급사에 요청한 업무" 를 물으면 답 아래 단추로 며칠 뒤 몇 시에 알릴지 정할 수 있습니다.'],
        [/담당자|담당\s*(바꾸|넣|지정)/, '업무 담당자 정하기', ['간트 업무명 앞의 작은 **구분 칸**(HW·FW·기구 …)에서 그 업무의 구분을 고릅니다.', '**프로젝트 개요** 의 프로젝트 멤버에 구분별 담당자 이름이 있어야 합니다.'], '간트에는 담당자 칸이 따로 없습니다. 구분을 고르면 그 구분의 담당자 업무가 됩니다.'],
        [/(일일\s*)?(노트|보고|일지).{0,12}(쓰|써|작성|적)/, '일일 노트 쓰기', ['**업무 플래너** ▸ **일일 노트** ▸ **내 노트 쓰기** 를 누릅니다.', '간트에서 내 업무를 불러와 한 일·할 일·막힌 일을 적고 저장합니다.'], '문답에서 "오늘 보고 초안" 이라고 하면 초안을 만들어 줍니다.'],
        [/저장/, '저장하기', ['상단 가운데 **파일 이름** 을 누르거나 **프로젝트** ▸ **프로젝트 저장** 을 누릅니다.', '따로 누르지 않아도 손을 멈추고 1분쯤 지나면 자동으로 저장됩니다.'], '다른 팀 프로젝트는 보기만 되고 저장되지 않습니다.'],
        [/주소록|팀원\s*(추가|등록)/, '주소록 고치기', ['왼쪽 아래 **주소록** 을 엽니다.', 'No. 칸을 누르면 행을 추가하거나 지울 수 있습니다.'], '팀 공용이라 저장하면 모두에게 보입니다.']
    ];
    window._qaHowTo = async function (q) { var h = window.QA_HOWTO.filter(function (x) { return x[0].test(q); })[0]; if (!h) return null; return '📘 **' + h[1] + '**\n\n' + h[2].map(function (s, i) { return (i + 1) + '. ' + s; }).join('\n') + (h[3] ? '\n\n' + h[3] : '') + T0; };
    window.QA_CAN_ASK = window.QA_CAN_ASK || [['내 일', ['내 상황판', '이번 주 마감 업무 뭐야', '아직 답 안 한 메일']], ['프로젝트', ['막힌 프로젝트', 'STELLAR 다음 일정 언제야', 'STELLAR 최근 무슨 일 있었어', 'STELLAR 고객사 휘도 상향 요청 히스토리 육하원칙으로 정리해줘']], ['부품·원가', ['STELLAR MVD 패널 뭐야', 'STELLAR 재료비 얼마야', '신형산업이 뭐 납품해']], ['SAP', ['102473 재고 확인해줘', '102473 사용처 조회해줘']], ['이슈', ['STELLAR 열린 JIRA 이슈', '화면 깜빡이는 이슈 있었어']], ['사람·메일', ['장영익 지난주 업무 정리', 'KONAMI 최근 메일']], ['결재·회사', ['내 결재 대기 문서', '올해 휴일 언제야']], ['써 주기', ['오늘 보고 초안', '장영익한테 메일 초안 써줘', '기억해줘: 금형 일정 확인']], ['사용법', ['휴일 등록 어디서 해', '지운 업무 되돌리는 방법']]];
    window._qaCanAsk = async function () { return '💬 **이렇게 물어보시면 됩니다**\n\n' + window.QA_CAN_ASK.map(function (x) { return '- **' + x[0] + '**: ' + x[1].map(function (s) { return '`' + s + '`'; }).join(' · '); }).join('\n') + '\n\n- 답을 받은 뒤 "그 담당자 누구야", "그 중 3번" 처럼 이어서 물어도 됩니다.\n- 메일·기안·SAP 처럼 밖으로 나가는 일은 초안까지만 만들고, 보내기는 직접 누르셔야 합니다.' + T0; };
    window._qaHowToHit = function (q) { return q.length < 50 && /어디서\s*(하|해|설정|등록|바꾸|바꿔|고치|고쳐|봐|보|눌러|만들|넣)|어디에\s*(넣|등록|적|저장)|어디\s*눌러|어떻게\s*(해|하|봐|보|옮|바꾸|바꿔|넣|만들|되돌|쓰|써|켜|열|등록|설정|설치|추가|지우|지워)|(하는|바꾸는|만드는|넣는|되돌리는|쓰는|보는|켜는|여는|등록하는|설정하는|설치하는|추가하는|옮기는|저장하는)\s*(법|방법|곳)|(복원|설정|등록|추가|설치|저장|인쇄)(하는)?\s*(방법|하려면)|사용법|(질문|물어보|만들|등록|저장)\s*하?려면/.test(q) && !/메일\s*(써|초안|답장)|고객|불량|원인|해결|이슈(?!.{0,12}(새로|만들|등록|추가))|계약|견적|승인|개선|낮추|줄이/.test(q) && window.QA_HOWTO.some(function (x) { return x[0].test(q); }); };
    // 💰 "재료비 얼마야" — 모델마다 금액이 든 가장 최근 리비전의 합계(소계·합계 줄 제외), 앞 리비전과의 차이
    window._qaMcNow = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], g = await window._qaSourcesFor(q); if (!ns.length || !g) return null; var nC = function (x) { return parseFloat(String(x == null ? '' : x).replace(/[^0-9.\-]/g, '')) || 0; }, F = [['mpCost', 'MP'], ['protoCost', 'PROTO A'], ['protoBCost', 'PROTO B']], us = unitsIn(q), o = [];
        (g.srcs || []).filter(function (s) { return ns.indexOf(bare(s.file)) >= 0; }).slice(0, 6).forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}, U = Object.assign({}, td.mcRevisionsByUnit || { '': td.mcRevisions || {} }); if (s.open && window.mcActiveUnit && td.mcRevisions) U[window.mcActiveUnit] = td.mcRevisions; var rows = []; Object.keys(U).filter(function (u) { return !us.length || us.indexOf(u) >= 0; }).forEach(function (u) { var RV = U[u] || {}, f9 = null, L = []; F.some(function (f) { L = Object.keys(RV).sort(function (a, b) { return nC(b) - nC(a); }).map(function (k) { var lt = '', sum = 0; (RV[k] || []).forEach(function (r) { if (!r) return; if (r.type) lt = String(r.type).trim(); if (!/TOTAL/i.test(lt + ' ' + (r.item || ''))) sum += nC(r[f[0]]); }); return { k: k, s: sum }; }).filter(function (x) { return x.s > 0; }); f9 = f[1]; return L.length; }); if (L.length) rows.push([u || '(모델 구분 없음)', L[0].k, '$' + L[0].s.toFixed(2), f9, L[1] ? (L[0].s >= L[1].s ? '+' : '-') + '$' + Math.abs(L[0].s - L[1].s).toFixed(2) + ' (' + L[1].k + ' $' + L[1].s.toFixed(2) + ')' : '-']); }); o.push('**' + bare(s.file) + '**\n' + (rows.length ? '\n| 모델 | 리비전 | 재료비 합계 | 금액 기준 | 앞 리비전보다 |\n|---|---|---|---|---|\n' + rows.map(function (r) { return '| ' + r.map(cell).join(' | ') + ' |'; }).join('\n') : '재료비(M.C)에 금액이 적혀 있지 않습니다.')); });
        if (ns.length) window._qaMcLast = { p: ns[0], u: us[0] || '', at: Date.now() };
        return o.length ? '💰 **재료비(M.C) 최신 리비전 합계**\n\n' + o.join('\n\n') + '\n\n이어서 "왜 올랐어", "제일 비싼 부품 5개", "재료비율 얼마야" 도 물어볼 수 있습니다.' + T0 : null;
    };
    // 🩺 증상으로 JIRA 전체 찾기 — "빨간 화면 이슈 있었어"(목록) · "보통 원인이 뭐였어/어떻게 해결했어"(해결 댓글) · "어느 패널에서 많이"(제조사 수)
    //    [질문 말, 이름, JIRA 에 물을 말, 제목에 꼭 맞아야 할 모양] — JIRA 는 "no" 같은 말을 무시하므로 받은 뒤 앱에서 한 번 더 거른다.
    window.QA_SYMPTOM = window.QA_SYMPTOM || [
        [/빨간|빨갛|빨강|붉은|적색/, '붉은 화면', ['red', '빨간', '빨강', '붉은', '적색'], /붉|빨간\s*(색|화|줄|라)|빨갛|적색|red\s*(line|bright|dot|screen|화면|라인|색|띠)|(화면|라인|line).{0,12}\bred\b/i],
        [/파란|파랗|푸른|청색/, '파란 화면', ['blue', '파란', '푸른', '청색'], /파란|파랗|푸른|청색|blue\s*(line|screen|dot|화면|라인|색)/i],
        [/초록|녹색|그린/, '초록 화면', ['green', '초록', '녹색'], /초록|녹색|green\s*(line|screen|dot|화면|라인|색)/i],
        [/깜빡|깜박|플리커|flicker|번쩍/i, '깜빡임', ['flicker', '깜빡', '깜박', '플리커', 'blink', '점멸'], /flicker|깜[빡박]|플리커|blink|점멸/i],
        [/가로\s*줄|세로\s*줄|줄\s*(생|가는|보이|나오)|라인\s*(생|보|나)/, '화면 줄(라인)', ['line', '라인', '세로줄', '가로줄'], /line|라인|세로\s*줄|가로\s*줄/i],
        [/화면.{0,6}(안\s*(나|켜|보)|꺼|사라|까맣)|무화면|블랙\s*(화면|아웃)|검은\s*화면|전원.{0,10}안\s*(켜|들)/, '화면 안 나옴·꺼짐', ['무화면', '미출력', '꺼짐', '꺼지', '꺼집', 'black', 'blank', 'blackout', '미구동', '구동', '화면', '영상', '안나옴'], /무화면|no\s*(display|image|video|화면|영상)\b|(화면|영상|image|video|display|LCD).{0,14}(안\s*(나|뜸|보|들)|꺼|미\s*출력|미\s*표시|사라|off\b|loss|안됨)|미\s*출력|black\s*(screen|out|화면|image)|blank|화면\s*없|미\s*구동|블랙/i],
        [/잔상|스티킹|sticking/i, '잔상', ['잔상', 'sticking', 'retention', 'burn'], /잔상|sticking|retention|burn[- ]?in\b/i],
        [/빛샘|무라|mura|얼룩/i, '빛샘·얼룩', ['빛샘', 'mura', '무라', '얼룩', '빛', 'leakage'], /빛\s*샘|mura|무라|얼룩|light\s*leak/i],
        [/소음|노이즈|noise/i, '노이즈', ['noise', '노이즈', '소음'], /noise|노이즈|소음/i],
        [/터치.{0,8}(안|오동작|튀|튐|불량|이상|끊|멈|느|떨)/, '터치 이상', ['터치', 'touch'], /(터치|touch).*(안\s*(됨|되|먹)|오\s*동작|튐|튀|ghost|끊|멈|noise|노이즈|이탈|dead|떨|jitter|미\s*동작|간헐|좌표|불능|인식|오류|error|fail)|(안\s*됨|오\s*동작|ghost|끊|멈|dead|미\s*동작|간헐|불능).*(터치|touch)/i],
        [/뜨거|발열|과열/, '발열', ['발열', '과열', 'overheat', '온도'], /발열|과열|overheat|온도.{0,10}(초과|높|상승|over)/i],
        [/(나사|스크류|볼트).{0,6}(풀|빠|이탈)/, '나사 풀림·빠짐', ['나사', 'screw', '스크류', '볼트'], /(나사|screw|스크류|볼트|bolt).*(풀|빠[지짐져진]|이탈|loose)|(풀림|빠짐|이탈).*(나사|screw|스크류|볼트)/i],
        [/벌어|들뜸|들뜨|들떠|떨어짐/, '들뜸·벌어짐', ['들뜸', '들뜬', '떨어짐', 'gap', '벌어짐', '탈락'], /들\s*뜸|들\s*뜬|들뜨|벌어|떨어(짐|지|져)|탈락|gap\s*(발생|생)/i],
        [/휘어|휨|뒤틀/, '휨', ['휨', '휘어', 'warp', '변형'], /휨|휘어|warp|bending|뒤틀|변형/i],
        [/간섭/, '간섭', ['간섭'], /간섭/],
        [/깨[지짐진]|파손|크랙|crack/i, '깨짐·파손', ['깨짐', '파손', 'crack', '크랙', 'broken'], /깨[지짐진]|파손|crack|크랙|broken/i],
        [/ESD|정전기/i, 'ESD', ['ESD', '정전기'], /ESD|정전기/i], [/저온/, '저온', ['저온'], /저온/], [/고온/, '고온', ['고온'], /고온/], [/진동|낙하/, '진동·낙하', ['진동', '낙하'], /진동|낙하|drop/i]];
    window._qaSymptomHits = function (q) { return window.QA_SYMPTOM.filter(function (x) { return x[0].test(q); }).slice(0, 2); };
    window._qaSymptom = async function (q) {
        var H = window._qaSymptomHits(q); if (!H.length) return null; var glass = /(글라스|유리|glass)/i.test(q) ? /글라스|유리|glass|G\/PNL/i : null, tail = H.map(function (h) { return '(' + h[2].map(function (w) { return 'summary ~ "' + w + '*"'; }).join(' OR ') + ')'; }).join(' AND '), J = await jiraOpen(tail + ' ORDER BY created DESC', 500), nm = (glass ? '글라스 ' : '') + H.map(function (h) { return h[1]; }).join(' + '); if (!J) return null; var d = await views(), own = {}; ((d && d.V) || []).forEach(function (v) { (v.keys || []).forEach(function (k) { own[String(k).toUpperCase()] = v.name; }); }); var pn = function (i) { return own[String(i.key).split('-')[0]] || ''; }, src = '\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_', fixed = function (i) { return /fixed|해결|done/i.test(String(i.resolution || '')); }, I = (J.issues || []).filter(function (i) { var s = String(i.summary || ''); return H.every(function (h) { return h[3].test(s); }) && (!glass || glass.test(s)); });
        window._qaSymLast = { q: q.replace(/\s*(해결된|안\s*풀린)\s*것만|\s*어떻게\s*해결했어|\s*원인이\s*뭐였어/g, ''), at: Date.now() }; if (!I.length) return '🩺 **' + nm + '** 이슈는 JIRA 제목에서 찾지 못했습니다. 같은 증상을 다르게 적었을 수 있으니 다른 말로도 물어봐 주세요.' + src;
        if (/패널|제조사/.test(q) && /제일|가장|많이|어느|어떤/.test(q)) { var MK = { BOE: /\bBOE\b|\b[MD]V\d{3}/i, AUO: /\bAUO\b|\b[PM]\d{3}[A-Z]{3}\d/i, CSOT: /CSOT/i, 'LG디스플레이': /\bLGD\b|\bL[CMD]\d{3}/i, 'INNOLUX': /INNOLUX|\bINX\b/i, '샤프': /SHARP/i, '삼성디스플레이': /\bSDC\b|\bLTI\d{3}/i }, C = {}, unk = 0; I.forEach(function (i) { var s = i.summary + ' ' + (i.description || ''), k = Object.keys(MK).filter(function (m) { return MK[m].test(s); }); if (!k.length) unk++; k.forEach(function (m) { (C[m] = C[m] || []).push(i); }); }); var K = Object.keys(C).sort(function (a, b) { return C[b].length - C[a].length; }); return '🩺 **' + nm + ' 이슈 ' + I.length + '건의 패널 제조사**\n\n' + (K.length ? K.map(function (k) { return '- **' + k + '** ' + C[k].length + '건 — ' + C[k].slice(0, 5).map(function (i) { return i.key; }).join(', '); }).join('\n') : '제조사가 적힌 이슈가 없습니다.') + '\n- 제조사를 안 적은 이슈 ' + unk + '건\n\nJIRA 에는 패널 칸이 없어 제목과 설명에 적힌 이름만 셌습니다.' + (unk > I.length / 2 ? ' **안 적은 것이 절반을 넘어 어느 패널이 제일 많다고 말하기 어렵습니다.**' : '') + src; }
        if (/원인|어떻게|해결\s*(방법|책)|왜|대책/.test(q)) { var A = I.filter(fixed).sort(function (a, b) { return (pn(b) ? 1 : 0) - (pn(a) ? 1 : 0); }).slice(0, 12), R = []; for (var k = 0; k < A.length; k += 6) await Promise.all(A.slice(k, k + 6).map(async function (i) { try { var x = await (await fetch(B + '/jira/issue/' + encodeURIComponent(i.key))).json(); x = x.issue || x; var L = []; (x.comments || []).slice().reverse().forEach(function (c) { String(c.body || '').split(/\r?\n|(?<=[.다음함됨])\s{1,}(?=[가-힣A-Z\d])/).forEach(function (s) { s = s.replace(/\[~[^\]]*\]|\{[^}]*\}|![^!]*!|\[\^[^\]]*\]/g, '').trim(); if (s.length > 9 && s.length < 240 && /원인|개선|대책|변경|적용|수정|때문|추가|교체|보강/.test(s) && !/부탁|요청\s*드|바랍니다|해\s*주세요|예정|검토\s*중/.test(s)) L.push(s); }); }); L.sort(function (a, b) { return (/원인|때문/.test(b) ? 1 : 0) - (/원인|때문/.test(a) ? 1 : 0); }); if (L.length) R.push({ i: i, L: L.slice(0, 2) }); } catch (e) { } })); R.sort(function (a, b) { return (pn(b.i) ? 1 : 0) - (pn(a.i) ? 1 : 0); }); return '🩺 **' + nm + ' — 예전에 이렇게 해결했습니다**\n\n해결된 이슈 ' + I.filter(fixed).length + '건 중 ' + A.length + '건의 댓글을 읽었고, 원인이나 조치가 적힌 것은 ' + R.length + '건입니다.\n\n' + R.slice(0, 7).map(function (r) { return '- **' + r.i.key + '** ' + cut(r.i.summary, 60) + ' (' + (pn(r.i) || '다른 프로젝트') + ')\n' + r.L.map(function (s) { return '  - ' + cut(s, 170); }).join('\n'); }).join('\n') + '\n\n댓글에 적힌 문장을 그대로 옮긴 것입니다. 제품이 다르면 원인도 다를 수 있으니 같은 보드·패널인지 확인해 주세요.' + src; }
        if (/해결된\s*것|풀린\s*것만/.test(q) && !/안\s*풀린/.test(q)) I = I.filter(fixed); else if (/안\s*풀린|미해결|열린\s*것|해결\s*안/.test(q)) I = I.filter(function (i) { return !i.resolution; });
        var M = I.filter(pn), E = I.filter(function (i) { return !pn(i); }), tb = function (A, n) { return '\n\n| 이슈 | 제목 | 상태 | 등록 | 프로젝트 |\n|---|---|---|---|---|\n' + A.slice(0, n).map(function (i) { return '| ' + [i.key, cut(i.summary, 70), (i.status || '-') + (/won'?t|not\s*a|cannot|duplicate/i.test(String(i.resolution || '')) ? ' (조치 안 함)' : ''), String(i.created || '').slice(2, 10), pn(i) || String(i.key).split('-')[0]].map(cell).join(' | ') + ' |'; }).join('\n') + (A.length > n ? '\n\n외 ' + (A.length - n) + '건' : ''); };
        return '🩺 **' + nm + ' 이슈 ' + I.length + '건**' + (/해결된\s*것/.test(q) ? ' (해결된 것만)' : /안\s*풀린/.test(q) ? ' (안 풀린 것만)' : '') + ' — 우리 팀 프로젝트 ' + M.length + '건, 그 밖 ' + E.length + '건\n\n**우리 팀 프로젝트**' + (M.length ? tb(M, 10) : '\n없습니다.') + (E.length ? '\n\n**다른 프로젝트** (최근 것부터)' + tb(E, M.length ? 6 : 10) : '') + '\n\n이슈 제목만 보고 찾았습니다' + ((J.issues || []).length >= 500 ? '(가장 최근 500건 안에서)' : '') + '. 이어서 "그거 어떻게 해결했어", "해결된 것만" 이라고 물어보실 수 있습니다.' + src;
    };
    // 💰↔ 재료비 리비전 비교 — "R2랑 R3 뭐가 달라졌어 / 왜 올랐어" (같은 구분·항목 안에서 사양이 같은 줄끼리, 없으면 자리로 짝)
    window._qaMcDiff = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], g = await window._qaSourcesFor(q); if (!ns.length || !g) return null; var nC = function (x) { return parseFloat(String(x == null ? '' : x).replace(/[^0-9.\-]/g, '')) || 0; }, us = unitsIn(q), want = (q.match(/(?<![A-Z])R\s*\d+/gi) || []).map(function (x) { return 'R' + x.replace(/\D/g, ''); }), key = function (s) { return String(s || '').toUpperCase().replace(/[^가-힣A-Z0-9]/g, '').slice(0, 22); }, $ = function (v) { return (v < 0 ? '-' : '') + '$' + Math.abs(v).toFixed(2); }, sg = function (v) { return (v >= 0 ? '+' : '-') + '$' + Math.abs(v).toFixed(2); }, o = [];
        (g.srcs || []).filter(function (s) { return ns.indexOf(bare(s.file)) >= 0; }).slice(0, 3).forEach(function (s) {
            var td = (s.open ? window.tabData : s.td) || {}, U = Object.assign({}, td.mcRevisionsByUnit || { '': td.mcRevisions || {} }); if (s.open && window.mcActiveUnit && td.mcRevisions) U[window.mcActiveUnit] = td.mcRevisions; var any = 0;
            Object.keys(U).filter(function (u) { return !us.length || us.indexOf(u) >= 0; }).forEach(function (u) {
                var RV = U[u] || {}, rows = function (k) { var lt = '', li = '', n = {}; return (RV[k] || []).map(function (r) { if (!r) return null; if (r.type && String(r.type).trim() !== lt) { lt = String(r.type).trim(); li = ''; } if (r.item) li = String(r.item).trim(); if (/TOTAL/i.test(lt + ' ' + (r.item || ''))) return null; var b = lt + '|' + li; n[b] = (n[b] || 0) + 1; return { b: b, n: n[b], s: String(r.spec || '').trim(), c: nC(r.mpCost), note: String(r.note || '').trim() }; }).filter(function (r) { return r && r.c > 0; }); }, K = Object.keys(RV).filter(function (k) { return rows(k).length; }).sort(function (a, b) { return nC(a) - nC(b); }), A = want[0] && want[1] ? want[0] : null, Z = want[1] || want[0] || K[K.length - 1]; if (!K.length) return; if (!A) A = K[K.indexOf(Z) - 1]; any = 1; var h = '**' + bare(s.file) + (u ? ' · ' + u : '') + '**'; if (!A || K.indexOf(A) < 0 || K.indexOf(Z) < 0) { o.push(h + ' — 금액이 든 리비전이 ' + (K.join(', ') || '없음') + ' 뿐이라 비교할 수 없습니다.'); return; } if (nC(A) > nC(Z)) { var x = A; A = Z; Z = x; }
                var a = rows(A), z = rows(Z), D = [], sum = function (L) { return L.reduce(function (m, r) { return m + r.c; }, 0); }, pair = function (f) { z.forEach(function (r) { if (r.x) return; var m = a.filter(function (w) { return !w.x && f(w, r); })[0]; if (m) { m.x = r.x = 1; if (Math.abs(m.c - r.c) >= 0.005) D.push({ b: r.b, d: r.c - m.c, a: m.c, z: r.c, s: key(m.s) === key(r.s) ? r.s : (m.s && r.s ? cut(m.s, 26) + ' → ' + cut(r.s, 26) : r.s || m.s), w: '바뀜' }); } }); };
                pair(function (w, r) { return w.b === r.b && key(w.s) && key(w.s) === key(r.s); }); pair(function (w, r) { return key(w.s).length > 5 && key(w.s) === key(r.s); }); pair(function (w, r) { return w.b === r.b && w.n === 1 && r.n === 1; });
                a.forEach(function (r) { if (!r.x) D.push({ b: r.b, d: -r.c, a: r.c, z: 0, s: r.s, w: '빠짐' }); }); z.forEach(function (r) { if (!r.x) D.push({ b: r.b, d: r.c, a: 0, z: r.c, s: r.s, w: '새로 생김' }); }); D.sort(function (x, y) { return Math.abs(y.d) - Math.abs(x.d); }); var sa = sum(a), sz = sum(z), add = D.filter(function (x) { return x.w === '새로 생김'; }), gone = D.filter(function (x) { return x.w === '빠짐'; }), T9 = function (L) { return L.reduce(function (m, x) { return m + x.d; }, 0); };
                o.push(h + ' — ' + A + ' ' + $(sa) + ' → ' + Z + ' ' + $(sz) + ' (**' + sg(sz - sa) + '**, ' + (sa ? (sz >= sa ? '+' : '') + Math.round((sz - sa) / sa * 100) + '%' : '-') + ')\n- 새로 생긴 줄 ' + add.length + '개 ' + sg(T9(add)) + ' · 빠진 줄 ' + gone.length + '개 ' + sg(T9(gone)) + ' · 값이 바뀐 줄 ' + (D.length - add.length - gone.length) + '개 ' + sg(T9(D) - T9(add) - T9(gone)) + (D.length ? '\n\n| 항목 | 사양 | ' + A + ' | ' + Z + ' | 차이 |\n|---|---|---|---|---|\n' + D.slice(0, 12).map(function (x) { return '| ' + [x.b.replace('|', ' ▸ ').replace(/ ▸ $/, ''), cut(x.s, 58) || '-', x.a ? $(x.a) : '-', x.z ? $(x.z) : '-', sg(x.d) + ' ' + x.w].map(cell).join(' | ') + ' |'; }).join('\n') + (D.length > 12 ? '\n\n외 ' + (D.length - 12) + '줄' : '') : '\n- 금액이 달라진 줄이 없습니다.'));
            }); if (!any) o.push('**' + bare(s.file) + '** — 재료비(M.C)에 금액이 적혀 있지 않아 비교할 수 없습니다.');
        });
        if (ns.length === 1) window._qaMcLast = { p: ns[0], u: us[0] || '', at: Date.now() }; return o.length ? '💰 **재료비 리비전 비교**\n\n' + o.join('\n\n') + '\n\n줄 이름이나 사양을 바꿔 적었으면 같은 부품이 "빠짐"과 "새로 생김"으로 나뉘어 보일 수 있습니다.' + T0 : null;
    };
    // 🙋 회의 전 이어 묻기 — 고객이 물어볼 만한 것(답 안 한 요청·열린 이슈·다음 단계) / 누구에게 확인할지(열린 이슈 담당자)
    window._qaCustPrep = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var n = ns[0], body = function (s, k) { return String(s || '').split('\n').filter(function (x) { return x.trim() && !/^_\(|^이어서/.test(x.trim()); }).slice(0, k).join('\n'); }, C = window._qaCustNoReply ? await window._qaCustNoReply(n + ' 고객 요청 중 아직 답 안 한 거 있어') : '', NX = window._qaNextStage ? await window._qaNextStage(n + ' 다음 단계 언제야') : '', J = await teamJira('AND resolution = Unresolved ORDER BY priority DESC, created ASC', 500), I = J ? J.I.filter(function (i) { return J.own(i) === n; }) : [];
        window._qaAgLast = { p: n, at: Date.now() }; return '🗒 **' + n + ' — 고객이 물어볼 만한 것**\n\n**1. 고객이 요청했고 우리가 아직 답하지 않은 것**\n' + (/ 0건\*\*/.test(String(C || '').split('\n')[0]) || !C ? '최근 60일 메일에서는 없습니다.' : body(C, 14)) + '\n\n**2. 아직 안 풀린 이슈 ' + I.length + '건** (중요하고 오래된 순)\n' + (I.length ? I.slice(0, 6).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 70) + ' · ' + (i.assignee || '담당 없음'); }).join('\n') : J ? '없습니다.' : 'JIRA 를 읽지 못했습니다.') + '\n\n**3. 다음 일정**\n' + (body(NX, 8).replace(/^⏭[^\n]*\n/, '') || '간트에 다음 단계 날짜가 없습니다.') + '\n\n예상 질문을 지어낸 것이 아니라, 아직 매듭지어지지 않은 것을 모은 것입니다.' + T0;
    };
    window._qaAskWho = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var n = ns[0], J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 500), G = {}; if (!J) return null; J.I.filter(function (i) { return J.own(i) === n; }).forEach(function (i) { var w = String(i.assignee || '').trim() || '담당 없음'; (G[w] = G[w] || []).push(i); }); var K = Object.keys(G).sort(function (a, b) { return G[b].length - G[a].length; }), v = d.V.filter(function (x) { return x.name === n; })[0] || {}; window._qaAgLast = { p: n, at: Date.now() };
        return '🙋 **' + n + ' — 누구에게 확인하면 되나**' + (v.pm ? '\n\nPM: ' + v.pm : '') + '\n\n' + (K.length ? '**안 풀린 이슈의 담당자**\n' + K.map(function (k) { return '- **' + k + '** ' + G[k].length + '건: ' + G[k].slice(0, 3).map(function (i) { return i.key + ' ' + cut(i.summary, 40); }).join(' / ') + (G[k].length > 3 ? ' 외 ' + (G[k].length - 3) + '건' : ''); }).join('\n') : '안 풀린 JIRA 이슈가 없습니다. 이 프로젝트에 JIRA 코드가 없을 수도 있습니다.') + '\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🔩 자재 하나를 놓고 이어 묻기 — 앞 답의 자재 코드로 "다른 데도 써 / 단가는 / 100개 사면 / TPR에도 / 대체할 거 / 승인원 / 이슈"
    function partTail(q) {
        if (q.length > 30 || /#G\d|[A-Z]{4,6}-\d|(?<!\d)\d{6}(?!\d)/.test(q)) return '';
        if (/대체(할|품|재)|바꿔\s*쓸|비슷한\s*(거|것|부품)/.test(q)) return '대체'; if (/승인원/.test(q) && /언제|올라|올렸|있|완료|됐|상태/.test(q)) return '승인원'; if (/^(그\s*(거|부품|자재)\s*)?(관련\s*)?이슈\s*(있|없|뭐)|문제\s*(있었|된\s*적)/.test(q)) return '이슈';
        if (/(\d[\d,]*)\s*(개|대|EA|세트)/i.test(q) && /얼마|가격|비용|금액|사면/.test(q)) return '단가 ' + /(\d[\d,]*)\s*(개|대|EA|세트)/i.exec(q)[1].replace(/,/g, '') + '개'; if (/^(그\s*(거|부품|자재)\s*)?(단가|가격|얼마)/.test(q)) return '단가';
        if (/제조사|메이커|어디\s*(거|것|제품)|누가\s*만들/.test(q)) return '제조사'; var u = unitsIn(q); if (u.length && /(에|에도|에서도|도)\s*(같은|들어|쓰|써|있)/.test(q)) return '모델 ' + u.join(' '); if (/다른\s*(데|곳|프로젝트|제품|모델)/.test(q) && /(써|쓰|들어|있)/.test(q) || /^(그거|그\s*부품|그\s*자재|이거)\s*(어디|또)/.test(q)) return '사용처'; return '';
    }
    function partCode() { var s = String((lastAnswer() || {}).text || ''), h = /^🔩 \*\*(\d{6})/.exec(s.trim()); if (h) return h[1]; var c = (s.match(/(?<![\d#-])\d{6}(?![\d])/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }); return c.length === 1 ? c[0] : ''; }
    window._qaPartAsk = async function (q) {
        var c = (/\d{6}/.exec(q) || [])[0]; if (!c) return null; var g = await window._qaSourcesFor('모든 프로젝트 업무'), A = [], SM = {}, me = null, nb = {}; if (!g) return null; var won = function (v) { return Math.round(v).toLocaleString('en-US') + '원'; }, nm = function (r) { var s = String(r.OJTXP || ''); return /=$/.test(s) ? s.replace(/=$/, '') + (r.ZTEXT || '') : s; }, B9 = {}, R = [];
        (g.srcs || []).forEach(function (s) { var by = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}, n = bare(s.file); Object.keys(by).forEach(function (u) { var L = ((by[u] || {}).rows || []).filter(function (r) { return r && r.IDNRK; }); if (!L.length) return; nb[n] = 1; (B9[n] = B9[n] || {})[u] = L; L.forEach(function (r) { R.push({ n: n, u: u, r: r }); if (String(r.IDNRK) === c) { me = me || r; A.push({ n: n, u: u, m: parseFloat(String(r.MENGE).replace(/,/g, '')) || 0 }); } }); }); });
        var head = '🔩 **' + c + (me ? ' ' + cut(nm(me), 60) : '') + '**', cov = '\n\nBOM 을 앱에 받아 둔 프로젝트 ' + Object.keys(nb).length + '개 기준입니다.' + T0, no = '\n\n저장된 BOM 에 이 코드가 없어 답할 수 없습니다. `' + c + ' 조회해줘` 라고 하면 SAP 에서 찾아봅니다.' + T0;
        if (/이슈/.test(q)) { var wd = me ? (nm(me).split('>')[1] || '').split(',')[0].split('-')[0].trim() : '', w9 = /^[A-Z][A-Z0-9]{4,}$/i.test(wd) ? wd : '', J = await jiraOpen('(summary ~ "' + c + '*" OR description ~ "' + c + '"' + (w9 ? ' OR summary ~ "' + w9 + '*"' : '') + ') ORDER BY created DESC', 100); if (!J) return null; var I = J.issues; return head + ' — 관련 JIRA 이슈 ' + I.length + '건' + (I.length ? '\n\n| 이슈 | 제목 | 상태 | 등록 |\n|---|---|---|---|\n' + I.slice(0, 12).map(function (i) { return '| ' + [i.key, cut(i.summary, 70), i.status || '-', String(i.created || '').slice(2, 10)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n이슈에 코드' + (w9 ? '나 이름(' + w9 + ')' : '') + '이 적힌 것만 찾았습니다. 부품 이름 없이 증상만 적은 이슈는 나오지 않습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_'; }
        if (/승인원/.test(q)) { if (window._gwEnsureLogin) { var l = await window._gwEnsureLogin(function () {}); if (l && l.ok === false) return head + '\n\n🏢 그룹웨어에 로그인되어 있지 않아 승인원을 확인하지 못했습니다.'; } var U = {}, bx = ['approve', 'draft', 'viewer', 'deptreceive', 'todo'], er = 0; for (var k = 0; k < bx.length; k++) { try { var x = await (await fetch('http://127.0.0.1:5000/gw/approval/doclist?duration=all&limit=20&searchtype=title&keyword=' + c + '&box=' + bx[k])).json(); if (x.ok === false) er++; (x.docs || x.items || []).forEach(function (y) { U[y.id] = y; }); } catch (e) { er++; } } var L = Object.keys(U).map(function (y) { return U[y]; }).sort(function (a, b) { return String(b.draftedAt).localeCompare(String(a.draftedAt)); }); return head + ' — 그룹웨어 승인원' + (L.length ? '\n\n| 올린 날 | 제목 | 기안 | 상태 |\n|---|---|---|---|\n' + L.slice(0, 8).map(function (y) { return '| ' + [String(y.draftedAt || '').slice(0, 10), cut(y.title, 70), y.drafterName || '-', y.status || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n제목에 이 코드가 든 결재 문서를 찾지 못했습니다.') + '\n\n내 문서함(결재·기안·참조·부서 수신)만 봅니다. 나에게 안 온 승인원은 나오지 않습니다.' + (er ? ' 문서함 ' + er + '곳은 읽지 못했습니다.' : '') + '\n\n_(그룹웨어에서 지금 읽음 — AI 호출 0회)_'; }
        if (/사용처/.test(q)) { var cw = await window._qaCodeWhere(c + ' 어느 프로젝트에서 써'); return cw ? head + '\n\n' + cw : null; }
        if (!me) return head + no;
        if (/단가|사면|얼마/.test(q)) { var n9 = +String((/(?:^|\s)([\d,]+)\s*(?:개|대|EA)/i.exec(q.replace(c, '')) || [])[1] || 0).replace(/,/g, ''), pr = unitPrice(me); return head + (pr ? ' — ' + (n9 ? n9.toLocaleString('en-US') + '개면 **' + won(pr * n9) + '** (개당 ' + won(pr) + ')' : '개당 **' + won(pr) + '**') + '\n\nBOM 을 받을 때의 SAP 표준가격입니다.' + (n9 ? ' 수량이 많아지면 단가가 달라질 수 있는데, 수량별 견적은 앱에 없습니다.' : '') : ' — 저장된 BOM 에 단가가 비어 있습니다.') + T0; }
        if (/제조사/.test(q)) return head + ' — 제조사 **' + (String(me.MFRPN || '').trim() || '안 적혀 있습니다') + '**\n\nBOM 의 제조사 칸입니다. 실제로 납품하는 곳은 다를 수 있습니다.' + T0;
        if (/모델/.test(q)) { var us = unitsIn(q), PN = Object.keys(B9).filter(function (n) { return Object.keys(B9[n]).some(function (u) { return us.some(function (x) { return u.toUpperCase().indexOf(x) >= 0; }); }) && Object.keys(B9[n]).some(function (u) { return A.some(function (a) { return a.n === n; }); }); }); if (!PN.length) return head + ' — 이 부품을 쓰면서 ' + us.join(', ') + ' BOM 도 저장된 프로젝트가 없어 알 수 없습니다.' + cov; return head + '\n\n' + PN.map(function (n) { return '**' + n + '**\n' + Object.keys(B9[n]).map(function (u) { var h = A.filter(function (a) { return a.n === n && a.u === u; }), al = h.length ? [] : B9[n][u].filter(function (r) { return String(r.OJTXP || '').split('>')[0].trim() === String(me.OJTXP || '').split('>')[0].trim(); }); return '- ' + (u || '(모델 구분 없음)') + ': ' + (h.length ? '**들어갑니다** (' + h.reduce(function (s, a) { return s + a.m; }, 0) + '개)' : '안 들어갑니다' + (al.length ? ' — 같은 종류로 ' + al.slice(0, 2).map(function (r) { return r.IDNRK + ' ' + cut(nm(r), 36); }).join(', ') : ', 같은 종류의 부품도 없습니다')); }).join('\n'); }).join('\n\n') + cov; }
        var pre = String(me.OJTXP || '').split('>')[0].trim(); R.forEach(function (x) { if (String(x.r.IDNRK) !== c && String(x.r.OJTXP || '').split('>')[0].trim() === pre) (SM[x.r.IDNRK] = SM[x.r.IDNRK] || { r: x.r, w: {} }).w[x.n] = 1; }); var P = Object.keys(SM).map(function (k) { return SM[k]; }), w0 = nm(me).toUpperCase().split(/[>,X]/), sc = function (o) { return nm(o.r).toUpperCase().split(/[>,X]/).filter(function (x) { return x.length > 1 && w0.indexOf(x) >= 0; }).length; }; P.sort(function (a, b) { return sc(b) - sc(a); });
        return head + ' — 같은 종류(' + pre + ')의 다른 부품 ' + P.length + '종' + (P.length ? '\n\n| 코드 | 내역 | 제조사 | 단가 | 쓰는 프로젝트 |\n|---|---|---|---|---|\n| ' + [c + ' (지금)', cut(nm(me), 50), me.MFRPN || '-', won(unitPrice(me)), '-'].map(cell).join(' | ') + ' |\n' + P.slice(0, 8).map(function (o) { return '| ' + [o.r.IDNRK, cut(nm(o.r), 50), o.r.MFRPN || '-', won(unitPrice(o.r)), Object.keys(o.w).slice(0, 2).join(', ')].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n**바꿔 써도 되는지는 앱이 판단하지 못합니다.** 종류가 같은 것을 사양 글자가 비슷한 순서로 모은 것이라, 크기·핀·펌웨어는 승인원으로 확인해야 합니다.' + cov;
    };
    // 👤 사람 하나를 놓고 이어 묻기 — 앞 답·앞 질문의 사람으로 "연락처는 / 이번 주에 뭐 했어 / 맡은 프로젝트는 / 휴가야 / 마지막 메일"
    function whoTail(q, n) {
        var q0 = q; q = q.replace(/^(그럼|그러면|근데)?\s*(그\s*(사람|분|담당자)|이\s*(사람|분))\s*(은|는|이|가|의)?\s*/, ''); var ref = q !== q0; q = q.replace(/^(지금|현재|요즘)\s+(?=맡|담당|무슨|어떤)/, ''); if (q.length > 24 || namesIn(q).length || projIn(q) || custIn(q) || /\d{6}|#G|써\s*줘|초안|보내\s*줘|팀|우리|누가|누구|내\s|내가|별로|남았|사람|만들/.test(q)) return '';
        // '그 사람' 이라고 안 했으면 말머리가 그 주제일 때만 — 딴 질문("VINA 에서 생산하는 프로젝트")을 앞사람 이야기로 끌고 가지 않게
        var is = function (re) { var m = re.exec(q); return !!m && (ref || m.index === 0); };
        if (is(/연락처|전화\s*번호|(메일|이메일)\s*주소/)) return n + ' 연락처 뭐야'; if (is(/(지난|저번)\s*주에?\s*(는|엔)?\s*(뭐\s*했|한\s*일)/)) return n + ' 지난주 업무 정리'; if (is(/(이번\s*주|오늘|어제|요즘)에?\s*(는|엔)?\s*(뭐\s*(했|하고\s*있|하는)|한\s*일)/)) return n + ' ' + q;
        if (is(/(맡은|담당(하는)?|무슨|어떤)\s*프로젝트/)) return n + ' 맡은 프로젝트 뭐야'; if (is(/(밀린|지연된|늦은)\s*(일|업무|거|것)/)) return n + ' 밀린 일 있어'; if (is(/(오늘|내일|이번\s*주)?\s*(휴가|연차|반차|출근)/) && !/신청|남은/.test(q)) return n + ' 휴가 언제야'; if (is(/나한테\s*(부탁|요청|물어)/)) return n + '가 나한테 부탁한 거 있어';
        if (is(/(마지막|제일\s*최근|가장\s*최근)(으로|에)?\s*.{0,6}메일/)) return n + ' 마지막 메일 언제야'; if (is(/(담당|맡은|남은)\s*이슈/)) return n + ' 담당 이슈 남은 거 뭐야'; return '';
    }
    function whoNow() { var P = window._qaWhoLast, s = String((lastAnswer() || {}).text || ''); if (P && Date.now() - P.at < 20 * 60000 && s.indexOf(P.n) >= 0) return P.n; var h = /\*\*[^*\n]*\*\*\s*:\s*\*\*([가-힣]{3})\*\*/.exec(s) || /^\S{1,3}\s*\*\*([가-힣]{3})(?:\s*님)?[\s*]/.exec(s.trim()) || /^\S{1,3}\s*([가-힣]{3})\s*(?:님|—)/.exec(s.trim()); if (h && namesIn(h[1]).length) return h[1]; var L = namesIn(s); return L.length === 1 ? L[0] : ''; }
    window._qaPersonCard = async function (q) {
        var N = namesIn(q).slice(0, 5), A = (window.tabData || {}).addressBook || []; if (!N.length) return null; return '📇 **' + N.join(', ') + ' 연락처**\n\n' + N.map(function (n) { var L = A.filter(function (a) { return a && a.name === n; }); return L.length ? L.slice(0, 4).map(function (a) { return '- **' + n + '** ' + [a.title, a.dept].filter(Boolean).join(' · ') + '\n' + [['휴대폰', a.mobile], ['사무실', a.phone], ['메일', a.email]].filter(function (x) { return x[1]; }).map(function (x) { return '  - ' + x[0] + ': ' + x[1]; }).join('\n'); }).join('\n') + (L.length > 1 ? '\n  - ⚠️ 같은 이름이 ' + L.length + '줄 있습니다. 부서를 보고 골라 주세요.' : '') : '- **' + n + '** 주소록에 없습니다'; }).join('\n') + '\n\n앱 주소록에 적힌 것입니다.' + T0;
    };
    window._qaPersonProj = async function (q) {
        var n = namesIn(q)[0], x = window._msLoadProjectIndex ? await window._msLoadProjectIndex() : null, P = (Array.isArray(x) ? x : (x || {}).projects || []).filter(function (p) { return p && !p.completed; }); if (!n || !P.length) return null; var has = function (s) { return String(s || '').split(/[,/·]/).some(function (w) { return w.replace(/\s|책임|매니저|수석|팀장/g, '') === n; }); }, pm = P.filter(function (p) { return has(p.assignee); }), mb = P.filter(function (p) { return pm.indexOf(p) < 0 && (p.members || []).some(has); }), ls = function (L) { return L.map(function (p) { return '- ' + bare(p.file_name) + (p.assignee && !has(p.assignee) ? ' (PM ' + p.assignee + ')' : ''); }).join('\n'); };
        return '👤 **' + n + ' — 맡은 프로젝트 ' + (pm.length + mb.length) + '개**' + (pm.length ? '\n\n**PM** ' + pm.length + '개\n' + ls(pm) : '') + (mb.length ? '\n\n**멤버** ' + mb.length + '개\n' + ls(mb) : '') + (pm.length + mb.length ? '' : '\n\n프로젝트 개요의 담당자 칸에 이 이름이 없습니다.') + '\n\n진행 중 프로젝트 ' + P.length + '개의 담당자 칸을 봤습니다. 담당자 칸을 비워 둔 프로젝트는 빠집니다.' + T0;
    };
    /** "OO 가 나한테 부탁한 거" — 그 사람 메일 중 할 일·핵심에 내 이름이 적힌 것 먼저, 다음은 내가 받는 사람인 것. 같은 제목은 최근 한 통 */
    window._qaAskedMe = async function (q) {
        var n = namesIn(q)[0]; if (!n) return null; await ident(); var mn = String((person('') || {}).name || ''), k = meKey(); if (!mn || mn === n) return null; var A = ((window.tabData || {}).addressBook || []).filter(function (a) { return a && a.name === n; }).map(function (a) { return String(a.email || '').toLowerCase().trim(); }).filter(Boolean), w = /이번|지난|오늘|어제|최근/.test(q) ? week(q) : null, frm = function (r) { var s = String(r.se || '').toLowerCase(); return s.indexOf(n) >= 0 || A.some(function (e) { return s.indexOf(e) >= 0; }); }, L = (await mailsOf('askedme:' + n, null, 120, function (o) { return 1; })).filter(function (r) { return frm(r) && (!w || (r.t >= w[0] && r.t <= w[1])); }), S = {}, RW = await rawMails(120), toMe = {}; RW.forEach(function (r) { if (k && r.to.toLowerCase().indexOf(k + '@') >= 0) toMe[sjKey(r.sj)] = 1; }); L = L.sort(function (a, b) { return b.t - a.t; });
        var one = L.filter(function (r) { var h = sjKey(r.sj || r.n); if (S[h]) return false; S[h] = 1; return true; }), N9 = one.filter(function (r) { return String(r.d || '').indexOf(mn) >= 0; }), T9 = one.filter(function (r) { return N9.indexOf(r) < 0 && toMe[sjKey(r.sj || r.n)]; }); window._qaWhoLast = { n: n, at: Date.now() };
        return '📨 **' + n + '** 님이 나(' + mn + ')에게 부탁한 것 — ' + (w ? w[2] || '그 기간' : '최근 120일') + '\n\n**할 일에 내 이름이 적힌 메일** ' + N9.length + '건' + (N9.length ? '\n' + N9.slice(0, 8).map(function (r) { return mline(r, r.d || r.c); }).join('\n') : '') + '\n\n**나를 받는 사람으로 보낸 메일** ' + T9.length + '건' + (T9.length ? '\n' + T9.slice(0, 5).map(function (r) { return mline(r, r.c); }).join('\n') : '') + '\n\n같은 제목으로 오간 메일은 가장 최근 것만 셉니다. 이미 끝낸 일인지는 앱이 알 수 없습니다.' + T0;
    };
    window._qaPersonMail = async function (q) {
        var n = namesIn(q)[0]; if (!n) return null; await ident(); var A = ((window.tabData || {}).addressBook || []).filter(function (a) { return a && a.name === n; }).map(function (a) { return String(a.email || '').toLowerCase().trim(); }).filter(Boolean), L = await rawMails(120), mine = function (s) { s = String(s).toLowerCase(); return s.indexOf(n) >= 0 || A.some(function (e) { return s.indexOf(e) >= 0; }); }, F = L.filter(function (r) { return mine(r.se); }), k = meKey(), T = F.filter(function (r) { return k && (r.to + ' ' + r.cc).toLowerCase().indexOf(k + '@') >= 0; }), ds = function (t) { var d = new Date(t); return md(t) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }; if (!F.length) return '📨 **' + n + '** 님이 보낸 메일이 최근 120일 안에 앱에 없습니다.' + T0;
        return '📨 **' + n + ' 님의 마지막 메일은 ' + ds(F[0].t) + '** — ' + cut(F[0].sj, 70) + '\n' + (F[0].c ? '  - ' + cut(F[0].c, 150) + '\n' : '') + (T.length && T[0] !== F[0] ? '\n**나에게 온 마지막 메일**: ' + ds(T[0].t) + ' ' + cut(T[0].sj, 70) : !T.length ? '\n나를 받는 사람이나 참조로 넣은 메일은 없습니다.' : '') + '\n\n**최근 보낸 것**\n' + F.slice(0, 6).map(function (r) { return '- ' + ds(r.t) + ' ' + cut(r.sj, 60) + ' — ' + cut(r.ps[0], 26); }).join('\n') + '\n\n간트에 업무로 들어온 메일만 셉니다. 업무와 상관없는 메일은 빠집니다.' + T0;
    };
    // 🪐 이슈 하나를 놓고 이어 묻기 — 앞 답의 이슈로 "왜 안 풀렸어 / 마지막 댓글 / 며칠째 / 재시험 했어 / 관련 메일 / 비슷한 거 / 첨부 / 누가 올렸어"
    function issueTail(q) {
        if (q.length > 30 || /[A-Z]{3,7}-\d|#G\d|\d{6}/.test(q) || projIn(q) || custIn(q) || namesIn(q).length) return ''; q = q.replace(/^(그럼|그러면|근데)?\s*(그\s*(이슈|건|거)|이\s*(이슈|건|거))\s*(은|는|이|가|에)?\s*/, '');
        if (/^왜\s*(아직)?\s*(안\s*(풀|닫|끝|해결)|열려|못\s*(풀|닫))|^아직\s*안\s*(풀|닫|끝)/.test(q)) return '왜'; if (/^(마지막|최근|최신)?\s*댓글/.test(q) && !/달아|써|남겨/.test(q)) return '댓글'; if (/^며칠(째|이나|\s*됐)|^언제(부터)?\s*(열|올|등록|생)|^얼마나\s*(됐|오래)/.test(q)) return '기간'; if (/^(재\s*(시험|검증|테스트|평가)|다시\s*시험)/.test(q)) return '재시험';
        if (/^(관련\s*)?메일(도|은|이)?\s*(있|온|뭐)/.test(q)) return '메일'; if (/^(비슷한|같은)\s*(거|것|이슈|문제|현상)/.test(q)) return '비슷'; if (/^(첨부|사진|파일|그림)/.test(q) && /있|뭐|보여|몇/.test(q)) return '첨부'; if (/^누가\s*(올|등록|만들|보고)|^(보고자|등록자)/.test(q)) return '보고자'; return '';
    }
    function issueNow() { var s = String((lastAnswer() || {}).text || '').trim(), h = /^(?:🪐|🧾|🔎)\s*\*\*([A-Z]{3,7}-\d+)/.exec(s); if (h) return h[1]; var K = (s.match(/\b[A-Z]{3,7}-\d+\b/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i && !/^(KTS|KTK|UTF|ISO|IEC)-/.test(x); }); return K.length === 1 ? K[0] : ''; }
    window._qaIssueAsk = async function (q) {
        var k = (/[A-Z]{3,7}-\d+/.exec(q) || [])[0], it = null; if (!k) return null; window._qaIsLast = { k: k, at: Date.now() }; try { if (window._jiraEnsureLogin) await window._jiraEnsureLogin(function () {}); it = await (await fetch(B + '/jira/issue/' + k)).json(); it = it.issue || it; } catch (e) { it = null; } if (!it || !it.key) return '🪐 **' + k + '** 를 JIRA 에서 읽지 못했습니다. 번호를 확인해 주세요.';
        var src = '\n\n_(JIRA 와 앱에서 지금 읽음 — AI 호출 0회)_', hd = '🪐 **' + k + '** ' + cut(it.summary, 70), day = function (s) { return String(s || '').slice(0, 10); }, C = it.comments || [], A = it.attachments || [], dn = function (s) { return Math.max(0, Math.round((t00() - new Date(day(s) + 'T00:00:00')) / DAY)); }, au = function (c) { return c.author && typeof c.author === 'object' ? c.author.displayName || c.author.name : c.author || '-'; }, cl = function (c, n) { return '- ' + day(c.created) + ' ' + au(c) + ': ' + cut(String(c.body || '').replace(/\[~[^\]]*\]|![^!\n]*!|\{[^}\n]*\}/g, '').replace(/\s+/g, ' ').trim(), n || 260); }, open = !it.resolution;
        if (/보고자/.test(q)) return hd + '\n\n- 올린 사람: **' + (it.reporter || '-') + '** (' + day(it.created) + ')\n- 담당: ' + (it.assignee || it.assigneeName || '없음') + src;
        if (/기간/.test(q)) return hd + '\n\n' + (open ? '**' + dn(it.created) + '일째** 열려 있습니다 (' + day(it.created) + ' 등록).' : day(it.created) + ' 에 등록해 ' + (it.resolved ? day(it.resolved) + ' 에 닫혔습니다 (' + Math.max(0, Math.round((new Date(day(it.resolved)) - new Date(day(it.created))) / DAY)) + '일 걸림).' : '지금은 닫혀 있습니다.')) + (C.length ? ' 마지막 댓글은 ' + dn(C[C.length - 1].created) + '일 전입니다.' : ' 댓글은 없습니다.') + src;
        if (/댓글/.test(q)) return hd + '\n\n' + (C.length ? '**마지막 댓글** (' + C.length + '개 중)\n' + cl(C[C.length - 1], 600) + (C.length > 1 ? '\n\n그 앞\n' + cl(C[C.length - 2], 300) : '') : '댓글이 하나도 없습니다.') + src;
        if (/첨부/.test(q)) return hd + '\n\n' + (A.length ? '첨부 ' + A.length + '개\n' + A.slice(0, 15).map(function (a) { return '- ' + (a.filename || a.name || '-') + (a.size ? ' (' + (a.size > 1048576 ? (a.size / 1048576).toFixed(1) + 'MB' : Math.ceil(a.size / 1024) + 'KB') + ')' : '') + (a.created ? ' · ' + day(a.created) : ''); }).join('\n') + '\n\n여는 곳: 업무 플래너 ▸ JIRA ▸ 이 이슈' : '첨부 파일이 없습니다.') + src;
        if (/비슷/.test(q)) { var sH = window._qaSymptomHits(it.summary || ''); if (sH.length) { var r9 = await window._qaSymptom(it.summary.slice(0, 60) + ' 이슈 있었어'); if (r9) { window._qaSymLast = { q: it.summary.slice(0, 40) + ' 이슈 있었어', at: Date.now() }; return r9; } } return window._jiraFindSimilar ? null : hd + '\n\n제목에서 증상을 읽지 못해 비슷한 이슈를 찾지 못했습니다. "화면 깜빡이는 이슈 있었어" 처럼 증상으로 물어봐 주세요.' + src; }
        var d = await views(), pj = ((d && d.V) || []).filter(function (v) { return (v.keys || []).some(function (x) { return String(x).toUpperCase() === k.split('-')[0]; }); }).map(function (v) { return v.name; }), sy = window._qaSymptomHits(it.summary || ''), W = String(it.summary || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').split(/[\s_\-·,.\/:>]+/).filter(function (w) { return w.length > 2 && !/^(발생|시험|검토|일반성능|확인|요청|보임|문의|PROTO|Panel|이슈|제품|\d+)/i.test(w); }).slice(0, 6), t0 = +new Date(day(it.created)) - 14 * DAY, M = (await mailsOf('isq:' + k, pj.length ? pj : null, Math.min(365, dn(it.created) + 15), function (o) { var s = o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b + ' ' + o.sj; if (s.indexOf(k) >= 0) return 3; if (sy.length && sy.every(function (h) { return h[3].test(s); })) return 2; return W.filter(function (w) { return s.toLowerCase().indexOf(w.toLowerCase()) >= 0; }).length >= 2 ? 1 : 0; })).filter(function (r) { return r.t >= t0; }), Mx = M.filter(function (r) { return r.k === 3; }), Mo = M.filter(function (r) { return r.k !== 3; }), why = '\n\n이슈 번호가 적힌 메일을 먼저, 제목의 말이 겹치는 메일을 다음으로 골랐습니다.' + src;
        if (/재시험/.test(q)) { var RT = /재\s*(시험|검증|테스트|평가|검토|확인)|다시\s*시험|re-?test|reteset/i, cR = C.filter(function (c) { return RT.test(c.body || ''); }), mR = M.filter(function (r) { return RT.test(r.n + ' ' + r.c + ' ' + r.d); }); return hd + '\n\n' + (cR.length || mR.length ? '재시험 이야기가 댓글 ' + cR.length + '개, 메일 ' + mR.length + '건에 있습니다. **결과가 났는지는 아래 글로 판단해 주세요.**' + (cR.length ? '\n\n**댓글**\n' + cR.slice(-3).reverse().map(function (c) { return cl(c); }).join('\n') : '') + (mR.length ? '\n\n**메일**\n' + mR.slice(0, 6).map(function (r) { return mline(r, r.c); }).join('\n') : '') : '댓글과 메일에 재시험 이야기가 없습니다.') + why; }
        if (/메일/.test(q)) return hd + '\n\n**이슈 번호가 적힌 메일** ' + Mx.length + '건' + (Mx.length ? '\n' + Mx.slice(0, 6).map(function (r) { return mline(r, r.c); }).join('\n') : '') + (Mo.length ? '\n\n**같은 내용으로 보이는 메일** ' + Mo.length + '건\n' + Mo.slice(0, 6).map(function (r) { return mline(r, r.c); }).join('\n') : '') + why;
        var todo = M.filter(function (r) { return r.b || r.d; })[0]; return hd + (open ? ' — 왜 아직 열려 있나' : '') + '\n\n' + (open ? '- **' + dn(it.created) + '일째** 열려 있고, 담당은 ' + (it.assignee || it.assigneeName || '없음') + ' 님입니다.' : '이 이슈는 이미 닫혔습니다 (' + (it.resolution || '') + (it.resolved ? ', ' + day(it.resolved) : '') + ').') + '\n- JIRA 마지막 댓글: ' + (C.length ? dn(C[C.length - 1].created) + '일 전\n  ' + cl(C[C.length - 1]) : '없습니다. 담당자가 아직 답을 적지 않았습니다.') + (M.length ? '\n\n**가장 최근 메일 ' + Math.min(4, M.length) + '건**\n' + M.slice(0, 4).map(function (r) { return mline(r, r.c); }).join('\n') : '\n- 관련 메일은 찾지 못했습니다.') + (todo ? '\n\n**남은 일로 적힌 것** (' + md(todo.t) + '): ' + cut(todo.b || todo.d, 160) : '') + '\n\n이유를 앱이 판단한 것이 아니라, 댓글과 메일에 적힌 마지막 상황입니다.' + src;
    };
    /** 히스토리 전체를 만든 뒤, "짧게·왜·누가·지금·날짜순" 이면 그 부분만 */
    window._qaHist5W = async function (q) {
        var fo = (/ ▸(짧게|왜|누가|지금|날짜순|무엇|어떻게)$/.exec(q) || [])[1] || (/짧게|간단히|세\s*줄/.test(q) ? '짧게' : ''), q0 = q.replace(/ ▸\S+$/, ''), M9 = window._qaHistMem, s = M9 && M9.q === q0 && Date.now() - M9.at < 10 * 60000 ? M9.s : await window._qaHistFull(q0); if (!s) return s; window._qaHistMem = { q: q0, s: s, at: Date.now() }; if (!fo || !/### 육하원칙/.test(s)) return s;
        var hd = s.split('\n\n### 육하원칙')[0], W5 = s.split('### 육하원칙\n')[1].split('\n\n### 지금')[0], now = s.split('### 지금\n')[1].split('\n\n### 날짜순')[0], tl = s.split('### 날짜순\n\n')[1] || '', part = function (n) { var m = new RegExp('- \\*\\*' + n + '\\*\\*: ([\\s\\S]*?)(?=\\n- \\*\\*|$)').exec(W5); return m ? m[1].trim() : ''; }, l1 = function (x) { return x.split('\n')[0].replace(/^\s*-\s*/, ''); };
        if (fo === '짧게') { var hw = part('어떻게').split('\n').filter(function (x) { return x.trim(); }).pop() || ''; return hd + '\n\n1. **시작** — ' + part('언제').replace(/ → .*/, '') + '. ' + l1(part('무엇을')) + '\n2. **조치** — ' + hw.replace(/^\s*-\s*/, '') + '\n3. **지금** — ' + now.split('\n').slice(0, 2).map(function (x) { return x.replace(/^-\s*/, ''); }).join(' / ') + '\n\n자세히는 "왜 그랬어", "날짜순으로 보여줘" 라고 물어보세요.' + T0; }
        return hd + '\n\n' + (fo === '지금' ? '**지금**\n' + now : fo === '날짜순' ? tl.split('\n\n**같은 말이')[0] : '**' + ({ '무엇': '무엇을' }[fo] || fo) + '**\n' + part({ '무엇': '무엇을' }[fo] || fo)) + (fo === '날짜순' ? '' : T0);
    };
    // 🗂 [2026-12-17 사용자 요청] "고객사 휘도 상향 요청 히스토리를 육하원칙으로" — 한 주제의 메일·업무·JIRA 를 모아 육하원칙 + 날짜순. 문장은 전부 원문에서(지어내지 않음), AI 0회.
    //    같은 뜻 말은 데이터: [질문 말, 이름, 글에서 찾을 모양]. 제목·핵심이 그 주제여야 하고, 방향(상향·취소…)이 있으면 그것까지 맞아야 본문에 넣는다.
    window.QA_TOPIC_SYN = window.QA_TOPIC_SYN || [
        [/휘도|밝기|brightness|nit/i, '휘도', /휘도|밝기|bright(?!\s*dot)|luminance|\d{3}\s*nits?\b/i], [/로고|logo/i, '로고', /로고|logo/i], [/플리커|깜[빡박]|flicker/i, '플리커', /플리커|flicker|깜[빡박]/i], [/황변|yellow/i, '황변', /황변|yellow(ish|ing)|yellow\s*(stain|tint|spot|mura|color)/i], [/무게|중량|weight/i, '무게', /무게|중량|경량|weight|\bkg\b/i],
        [/단가|가격|견적|price|cost/i, '가격', /단가|가격|견적|원가|price|cost|quot|\$\s*\d/i], [/포장|packing/i, '포장', /포장|패킹|pack(ing|age)|pallet|팔레트/i], [/인증|cert/i, '인증', /인증|certif|\bUL\b|\bCE\b|\bEMC\b/i], [/색좌표|색온도|color/i, '색', /색좌표|색온도|색감|color/i], [/라벨|label/i, '라벨', /라벨|label/i], [/터치|touch/i, '터치', /터치|touch|\bTSP\b/i],
        [/패널|panel/i, '패널', /패널|panel|\bLCM\b|open\s*cell/i], [/펌웨어|f\/?w|firmware/i, '펌웨어', /펌웨어|f\/?w\b|firmware/i], [/납기|일정|delivery/i, '일정', /납기|일정|delivery|schedule|lead\s*time/i], [/수량|물량/, '수량', /수량|물량|qty|quantity|\d+\s*(ea|pcs|units|대)\b/i], [/재질|소재|레진|resin/i, '재질', /재질|소재|레진|resin|material/i], [/도면|drawing/i, '도면', /도면|drawing|\b[23]D\b/i],
        [/가스켓|개스킷|gasket/i, '가스켓', /가스켓|개스킷|gasket/i], [/콘솔|console/i, '콘솔', /콘솔|console/i], [/리어\s*커버|rear\s*cover|백\s*커버|back\s*cover/i, '리어커버', /리어\s*커버|rear\s*cover|후면\s*커버|백\s*커버|back\s*cover/i], [/들림|들뜸|벌어짐/, '들림', /들림|들뜸|들뜬|벌어|떠\s*있|lift|\bgap\b/i], [/테이프|tape/i, '테이프', /테이프|tape/i], [/떨어짐|탈락|박리/, '떨어짐', /떨어(짐|지|져)|탈락|박리|이탈|detach|peel/i], [/글라스|유리|glass/i, '글라스', /글라스|유리|glass|G\/PNL/i], [/BLU|백라이트|backlight/i, 'BLU', /\bBLU\b|백라이트|back\s*light/i], [/하네스|케이블|harness|cable/i, '케이블', /하네스|케이블|harness|cable/i], [/나사|스크류|screw/i, '나사', /나사|스크류|screw|볼트/i], [/컨버터|converter/i, '컨버터', /컨버터|converter|\bCONV?\b/i], [/빛샘/, '빛샘', /빛\s*샘|light\s*leak/i], [/노이즈|소음|noise/i, '노이즈', /노이즈|소음|noise/i], [/금형|tooling/i, '금형', /금형|tooling|mold|mould/i], [/양산|MP/, '양산', /양산|\bMP\b|mass\s*prod/i],
        [/위치|배치|position|location/i, '위치', /위치|배치|position|placement|location/i], [/상향|올려|올리|높여|증가|increase/i, '상향', /상향|상승|증가|높(이|여|게|은)|올(려|리|릴|린)|고휘도|increas|higher|rais(e|ing)|boost|brighter|target\s*(lv|휘도)?\s*(값은)?\s*\d{3}/i], [/하향|낮춰|낮추|줄여|감소|인하/, '하향', /하향|낮(추|춰|게)|줄(이|여)|감소|인하|reduce|lower|decrease/i], [/취소|중단|보류|cancel/i, '취소', /취소|중단|보류|cancel|hold/i], [/변경|교체|바꾸|change/i, '변경', /변경|교체|바꾸|바꿔|수정|새로운|신규|옮기|이동|change|replace|revis|move/i], [/추가/, '추가', /추가|add/i], [/저하|떨어|drop/i, '저하', /저하|떨어|하락|드랍|drop/i]];
    window._qaHistOf = function (q) {
        if (q.length > 80 || !/히스토리|history|육하\s*원칙|[6육]\s*하\s*원칙|5W1H|경위|경과|자초지종|처음부터\s*(지금|끝|현재)까지|이력\s*(을|를)?\s*(정리|알려|보여|요약)|어떻게\s*(진행|흘러|돼|되어)\S*\s*(왔|온)|진행\s*과정/i.test(q) || /써\s*줘|초안|펌웨어\s*버전|휴가|근무|리비전|출고\s*이력|수정\s*이력|변경\s*이력/.test(q)) return null; var w = q.replace(/히스토리|history|육하\s*원칙|[6육]\s*하\s*원칙|5W1H|경위|경과|자초지종|처음부터\s*(지금|끝|현재)까지|이력|어떻게\s*(진행|흘러|돼|되어)\S*\s*(왔|온)\S*|진행\s*과정/gi, ' ').replace(/짧게|간단히|세\s*줄(로)?|\S*만\s*알려/g, ' ').replace(/날짜\s*순|시간\s*순|순서대로/g, ' ').replace(/고객사?|거래선|프로젝트|특정|관련|요청|문의|이슈|업무|문제|내용|진행|동안|전체|정리|요약|알려|보여|만들|뽑아?|설명|해\s*줘|해주세요|해봐|부탁|좀|에\s*대한|대해(서)?|어떻게|됐는지|되었는지|해줘|줘/g, ' '); return { syn: window.QA_TOPIC_SYN.filter(function (x) { return x[0].test(w); }), w: w };
    };
    window._qaHistFull = async function (q) {
        var H = window._qaHistOf(q); if (!H) return null; var d = await views(); if (!d) return null; var ns = projIn(q) || custIn(q) || /[A-Za-z]{3,}/.test(H.w) ? await projNames(q, d.V) : [], cur = bare(window.currentDriveFileName || ''), dflt = !ns.length; if (dflt && cur) ns = [cur]; if (!ns.length) return null; var gx = /#G(\d+)/.exec(q), jk = (/[A-Z]{3,7}-\d+/.exec(q) || [])[0], extra = '', jr = null;
        if (gx && (window.globalData || [])[+gx[1]]) { ns = [cur]; dflt = false; extra = pName(window.globalData[+gx[1]]); } if (jk) { try { jr = await (await fetch(B + '/jira/issue/' + jk)).json(); jr = jr.issue || jr; extra = jr.summary || ''; } catch (e) { jr = null; } } if (extra) H = { syn: window.QA_TOPIC_SYN.filter(function (x) { return x[0].test(extra); }).slice(0, 1), w: extra };
        if (jk) { var pk = d.V.filter(function (v) { return (v.keys || []).some(function (x) { return String(x).toUpperCase() === jk.split('-')[0]; }); }).map(function (v) { return v.name; }); if (pk.length) { ns = pk.slice(0, 1); dflt = false; } }
        // 제품 이름을 적었으면 모델 말(TPR·MVD)만 같은 다른 제품은 뺀다
        var fm = String(q).toLowerCase().match(/cosmic|kascada|shuffler|obsidian|iview|landmark|ideck|fantas|iconic|prime|stellar/g) || []; if (fm.length && !gx && !jk) { var nf = ns.filter(function (n) { return fm.some(function (f) { return n.toLowerCase().indexOf(f) >= 0; }); }); if (nf.length) ns = nf; }
        // "떨어짐" 은 휘도 이야기면 저하, 테이프 같은 부품 이야기면 떨어져 나감 — 둘 다로 읽지 않는다
        var sn = H.syn.map(function (s) { return s[1]; }); if (sn.indexOf('떨어짐') >= 0 && sn.indexOf('저하') >= 0) { var bad = /휘도|밝기|온도|성능|품질|전압/.test(q) ? '떨어짐' : '저하'; H = { w: H.w, syn: H.syn.filter(function (s) { return s[1] !== bad; }) }; }
        var nsK = ns.join(' ').toLowerCase(), W = H.w.split(/[\s_\-·,.\/:>()\[\]"'?!]+/).map(function (x) { return x.replace(/(에서|으로|까지|부터|에게|은|는|이|가|을|를|의|에|도|로|건|거)$/, ''); }).filter(function (x) { return x.length > 1 && nsK.indexOf(x.toLowerCase()) < 0 && !/^\d+$/.test(x) && !/^(STELLAR|LNW|MVD|TVD|TPR|OBSIDIAN|SHUFFLER|KONAMI|ZITRO|KGI|AMUSNET)\d*$/i.test(x) && !H.syn.some(function (s) { return s[0].test(x); }); }).slice(0, 4); if (!H.syn.length && !W.length) return null;
        var wOff = false, DIR = /^(상향|하향|취소|변경|추가|저하)$/, top = H.syn.filter(function (s) { return !DIR.test(s[1]); }), dir = H.syn.filter(function (s) { return DIR.test(s[1]); }), nameT = top.map(function (s) { return s[1]; }).concat(W, dir.map(function (s) { return s[1]; })).join(' '), isTop = function (s) { return (!top.length || top.every(function (x) { return x[2].test(s); })) && (!W.length || wOff || W.filter(function (x) { return s.toLowerCase().indexOf(x.toLowerCase()) >= 0; }).length >= (top.length ? 1 : Math.min(2, W.length))); }, topS = function (s) { return top.length ? top.filter(function (x) { return x[2].test(s); }).length >= Math.max(1, top.length - 1) : isTop(s); }, isDir = function (s) { return !dir.length || dir.every(function (x) { return x[2].test(s); }); }, near = function (s) { return !dir.length || String(s).split(/[.\n;]|(?<=[함됨음])\s/).some(function (x) { return isTop(x) && isDir(x); }); };
        var custs = {}; d.V.forEach(function (v) { var c = String(v.name).split(/[_\s]/)[0].toUpperCase(); if (c.length > 2 && c !== 'KORTEK') custs[c] = 1; }); var mine = ns.map(function (n) { return n.split(/[_\s]/)[0].toUpperCase(); }), g = await window._qaSourcesFor('모든 프로젝트 업무'), A = [], Rel = [], Oth = [], seen = {};
        var gather = function () { A = []; Rel = []; Oth = []; seen = {};
        (g.srcs || []).forEach(function (s) { var nm = bare(s.file); if (ns.indexOf(nm) < 0) return; (s.gd || []).forEach(function (r, i) { var m = r && r._mailRaw; if (!m || m.approval) return; var x = window._mailContentParse(r[s.ci.content]) || {}, sj = String(m.subject || ''), a = pName(r) + '. ' + sj + '. ' + (x.core || '') + '. ' + (x.todo || '') + '. ' + (x.issue || ''), own = pName(r) + '. ' + sj + '. ' + (x.core || ''); if (!isTop(a + '. ' + nm)) return; var t0 = mailTs(r, s.ci); if (!t0) return; var o = { t: t0, i: s.open ? i : -1, n: pName(r), sj: sj, se: String(m.sender || ''), to: String(m.to || ''), c: x.core || '', d: x.todo || '', b: x.issue || '', st: String(r[s.ci.status] || ''), p: nm, m: m }, k = sjKey(sj) + '|' + md(t0) + '|' + String(o.c).slice(0, 40); if (seen[k]) return; seen[k] = 1;
            var bd = String(m.body2000 || ''), oc = Object.keys(custs).filter(function (c) { return mine.indexOf(c) < 0 && new RegExp('@' + c, 'i').test(bd); })[0], op = /cosmic|kascada|shuffler|obsidian|iview|landmark|ideck|fantas|iconic|prime|amusnet|stellar/ig, ot = (sj.match(op) || []).map(function (z) { return z.toLowerCase(); }).filter(function (z) { return nsK.indexOf(z) < 0; }); var rt = bd.split(/\n\s*(?:From|보낸\s*사람|발신)\s*:|-{2,}\s*(?:Original|원본|Forwarded)/i)[0].slice(0, 1500).replace(/\s+/g, ' '); o.oth = oc || (ot.length && !(sj.match(op) || []).some(function (z) { return nsK.indexOf(z.toLowerCase()) >= 0; }) ? ot[0].toUpperCase() : ''); if (o.oth) Oth.push(o); else if (near(own) || (isTop(sj) && isDir(sj)) || (dir.length && near(rt))) A.push(o); else Rel.push(o); }); });
        }; gather(); if (!A.length && !Rel.length && W.length && top.length) { wOff = true; gather(); }
        var bt = function (a, b) { return a.t - b.t; }; A.sort(bt); Rel.sort(bt); Oth.sort(bt); if (jr && jr.key) { [{ t: +new Date(jr.created), se: jr.reporter || '', c: 'JIRA 등록: ' + (jr.description || jr.summary || ''), n: jk + ' 등록' }].concat((jr.comments || []).map(function (c) { return { t: +new Date(c.created), se: c.author || '', c: String(c.body || '').replace(/\[~[^\]]*\]|![^!\n]*!/g, '').replace(/\s+/g, ' ').trim(), n: jk + ' 댓글' }; })).forEach(function (o) { if (o.t && o.c) A.push({ t: o.t, i: -1, n: o.n, sj: o.n, se: o.se, to: '', c: o.c, d: '', b: '', st: '완료', p: ns[0], m: {} }); }); A.sort(bt); }
        if (jk) { var kA = Rel.concat(A).filter(function (o) { return (o.sj + o.c + o.d).indexOf(jk) >= 0; }); Rel = Rel.filter(function (o) { return kA.indexOf(o) < 0; }); A = A.concat(kA.filter(function (o) { return A.indexOf(o) < 0; })).sort(bt); }
        if (A.length || Rel.length) { var np = {}; A.concat(Rel).forEach(function (o) { np[o.p] = 1; }); ns = ns.filter(function (n) { return np[n]; }); }
        var ttl = '🗂 **' + (jk ? jk + ' ' + cut(extra, 50) : gx ? cut(extra, 50) : nameT) + (/요청/.test(q) ? ' 요청' : '') + ' — 히스토리**\n' + ns.join(', ') + (wOff ? ' · "' + W.join(', ') + '" 는 같이 나오는 메일이 없어 빼고 찾았습니다' : '') + (dflt ? ' (프로젝트를 안 적으셔서 지금 열린 프로젝트로 봤습니다)' : ''); if (!A.length && !Rel.length) { var tr9 = window._qaTrail && !jk && !gx ? await window._qaTrail(q) : null; if (tr9) return tr9; } if (!A.length && !Rel.length) return ttl + '\n\n이 주제의 메일이나 업무를 찾지 못했습니다. 메일에서 쓴 말로 바꿔 물어봐 주세요.' + (Oth.length ? ' 다른 제품 이야기로 보이는 메일은 ' + Oth.length + '건 있습니다.' : '') + T0; var few = !A.length; if (few) { A = Rel; Rel = []; }
        // 원문에서 그 주제 문장 — 첫 요청과 이유·수치는 대개 원문(고객 영어 메일)에만 있다
        var Q9 = [], had = {}; for (var k1 = 0; k1 < Math.min(A.length, 10); k1++) { var o1 = A[k1], fb = ''; try { fb = window._mbFullBody ? await Promise.race([window._mbFullBody(o1.m), new Promise(function (ok) { setTimeout(function () { ok(''); }, 5000); })]) : ''; } catch (e) { fb = ''; } if (fb && typeof fb === 'object') fb = fb.text || fb.body || ''; fb = String(fb || o1.m.body2000 || ''); var who = who9(o1.se), we = (/[\w.\-]+@[\w.\-]+/.exec(o1.se) || [''])[0], dt = 0, spk = null;
            // 줄바꿈으로 끊긴 문장을 잇고(머리말·빈 줄·글머리는 그대로), 인용된 메일마다 보낸 사람과 날짜를 따라간다
            fb.replace(/\r/g, '').replace(/([^\n.?!:;])\n(?!\s*(\n|From|Sent|To|Cc|Subject|Date|보낸|받는|참조|제목|날짜|발신|수신|[-•*·\d#>(]))/gi, '$1 ').replace(/\s((?:Kortek|KTK|LnW|LNW)\s+[A-Z][a-z]{2}[- ]\d{1,2}\s*:)/g, '\n$1').split(/\n|(?<=[.?!])\s+(?=[A-Z가-힣“"])/).forEach(function (s) { var f = /^[\s>*]*(?:From|보낸\s*사람|발신)\s*:\s*(.+)$/i.exec(s); if (f) { we = (/[\w.\-]+@[\w.\-]+/.exec(f[1]) || [''])[0]; who = cut(f[1].replace(/\[?mailto:.*|<.*|\(.*/i, '').replace(/["*'\[]/g, '').trim() || we, 28); dt = 0; spk = null; var d2 = /Sent\s*:\s*(.+?)(?=\s*(To|Cc|Subject)\s*:|$)/i.exec(f[1]); if (d2) dt = +new Date(d2[1].replace(/^[A-Za-z]+,\s*/, '')) || 0; return; } var sd = /^[\s>*]*(?:Sent|Date|보낸\s*날짜|날짜)\s*:\s*(.+)$/i.exec(s); if (sd) { var ds = sd[1].replace(/^[A-Za-z]+,\s*/, '').replace(/[월화수목금토일]요일\s*/, '').replace(/오[전후]\s*/, ''); dt = +new Date(ds) || dt; return; } s = s.replace(/[*_>│|]+/g, ' ').replace(/\s+/g, ' ').trim(); /* 한 메일 안에서 번갈아 적은 글 — 'Kortek Jul-28: …' 은 그 사람이 아니라 코텍이 한 말 */ var sp = /^(Kortek|KTK|LnW|LNW)(?:\s+([A-Z][a-z]{2})[- ](\d{1,2})\s*:|\s*:|\s+(?=To\s))/.exec(s); if (sp) { var yr = new Date(dt || o1.t).getFullYear(), d3 = sp[2] ? +new Date(sp[2] + ' ' + sp[3] + ', ' + yr) : 0; spk = { w: /^K/.test(sp[1]) ? '코텍' : 'LnW', k: /^K/.test(sp[1]), t: d3 || 0 }; s = s.slice(sp[0].length).trim(); } if (s.length < 14 || s.length > 420 || /^(subject|제목|to|cc|참조|받는|수신)[^:]{0,6}:/i.test(s) || !topS(s)) return; var h = s.toLowerCase().replace(/[^가-힣a-z0-9]/g, '').slice(0, 60); if (had[h]) return; had[h] = 1; var dk = spk && spk.t || dt; Q9.push({ o: o1, who: spk ? spk.w + ' (' + cut(who, 18) + ' 메일 안)' : who, e: spk && spk.k ? 'x@kortek' : we, t: dk && dk < o1.t + 2 * DAY && dk > o1.t - 400 * DAY ? dk : dt && dt < o1.t + 2 * DAY && dt > o1.t - 400 * DAY ? dt : o1.t, qt: !!dt, s: s, hit: isDir(s) }); }); }
        Q9.sort(function (x, y) { return x.t - y.t; }); var ref = function (o) { return md(o.t) + (o.i >= 0 ? ' #G' + o.i : ''); }, ask = A.filter(function (o) { return /요청|문의|request|확인\s*(부탁|필요)|\?/i.test(o.sj + ' ' + o.c); }), first = ask.filter(function (o) { return isTop(o.sj) && isDir(o.sj); })[0] || ask[0] || A[0], last = A[A.length - 1], WHY = /원인|때문|위해|위한|이유|사유|인해|탓|불만|어둡|부족|보상|관점|because|due to|caus(e|ed|ing)\b|in order to|so that|too\s*(dark|dim|bright)|concern|needs?\s+to/i, txt = A.map(function (o) { return { o: o, who: who9(o.se), s: o.c, hit: true }; }), STR = /원인|때문|이유|사유|인해|탓|불만|because|due to|caus(e|ed|ing)\b/i, why = Q9.concat(txt).filter(function (x) { return WHY.test(x.s) && (A.length < 20 || STR.test(x.s)); }).sort(function (x, y) { return (STR.test(y.s) ? 1 : 0) - (STR.test(x.s) ? 1 : 0); }).slice(0, 4), HOW = /설정|적용|변경|결정|회신|답변|검토|전달|조정|반영|수정|승인|완료|set|appl|agree|approv|chang/i, how = txt.filter(function (x) { return x.o !== first && HOW.test(x.s); }).slice(-5), nums = [], nh = {}; Q9.concat(txt).forEach(function (x) { (x.s.match(/(?:target\s*(?:lv)?\s*(?:값은)?\s*)?(?<![\d,.])(?:\d{1,3}(?:,\d{3})+|[1-9]\d{1,3})(?:\.\d+)?\s*(?:~\s*\d{2,4}\s*)?(?:nits?|cd|%|mA|kg|mm|\$)(?![a-z])|\$\s?\d[\d,.]*|target\s*(?:lv)?\s*\d{3}(?:\.\d+)?/ig) || []).forEach(function (v) { var z = v.replace(/\s+/g, ' ').trim(), kk = z.toLowerCase(); if (!nh[kk]) { nh[kk] = 1; nums.push(z + ' (' + md(x.t || x.o.t) + ')'); } }); });
        var ppl = {}; A.forEach(function (o) { var w = who9(o.se); if (w && !/jira|noreply/i.test(o.se)) ppl[w] = (ppl[w] || 0) + 1; }); var t1 = Q9.filter(function (x) { return x.qt; }).reduce(function (m, x) { return Math.min(m, x.t); }, A[0].t), isExt = function (x) { return !!x.e && !/@kortek/i.test(x.e); }, ext = Q9.filter(isExt).concat(A.filter(function (o) { return /@/.test(o.se) && !/@kortek/i.test(o.se); }).map(function (o) { return { who: who9(o.se) }; })).map(function (x) { return String(x.who).replace(/^.*\((.+) 메일 안\)$/, '$1'); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 4), own9 = {}; A.forEach(function (o) { namesIn(o.d).forEach(function (n) { own9[n] = 1; }); }); var um = {}; A.forEach(function (o) { (String(o.sj + ' ' + o.c).match(/\b(MVD|TVD|TPR|TOPPER|BTN)\b/ig) || []).forEach(function (u) { um[u.toUpperCase()] = 1; }); }); var wt = Q9.filter(function (x) { return (x.hit || isExt(x)) && /요청|request|want|would like|could you|need|please|바랍|부탁|올|높|increase/i.test(x.s); }).sort(function (x, y) { return (isExt(y) && y.hit ? 2 : isExt(y) || y.hit ? 1 : 0) - (isExt(x) && x.hit ? 2 : isExt(x) || x.hit ? 1 : 0) || x.t - y.t; }).slice(0, 4), J = null; try { var tw = top.length ? { '휘도': 'summary ~ "휘도*" OR summary ~ "brightness*"' }[top[0][1]] || 'summary ~ "' + top[0][1] + '*"' : 'summary ~ "' + W[0] + '*"', ks = []; d.V.forEach(function (v) { if (ns.indexOf(v.name) >= 0) (v.keys || []).forEach(function (x) { ks.push(String(x).toUpperCase()); }); }); if (ks.length) J = await jiraOpen('project in (' + ks.join(',') + ') AND (' + tw + ') ORDER BY created ASC', 30); } catch (e) { J = null; } var open9 = A.filter(function (o) { return o.d && !/완료/.test(o.st); }).slice(-1)[0], ln = function (x) { return '  - "' + cut(x.s, 220) + '" — ' + x.who + ', ' + md(x.t || x.o.t) + (x.o.i >= 0 ? ' (#G' + x.o.i + (x.qt ? ' 안의 원문' : '') + ')' : ''); };
        return ttl + (few ? '\n\n⚠️ 물으신 말과 똑 맞는 메일이 없어 "' + top.concat(dir).map(function (s) { return s[1]; }).join('·') + '" 가 나온 것을 모두 모았습니다.' : '') + '\n\n### 육하원칙\n- **언제**: ' + md(t1) + ' 처음 나옴 → ' + md(last.t) + ' 마지막 (메일 ' + A.length + '건, ' + Math.max(1, Math.round((last.t - t1) / DAY)) + '일 동안)\n- **누가**: ' + (ext.length ? '고객·외부 ' + ext.join(', ') + ' / ' : '') + '주고받은 사람 ' + (Object.keys(ppl).sort(function (a, b) { return ppl[b] - ppl[a]; }).slice(0, 6).join(', ') || '-') + (Object.keys(own9).length ? ' / 할 일을 맡은 사람 ' + Object.keys(own9).slice(0, 5).join(', ') : '') + '\n- **어디서**: ' + ns.join(', ') + (Object.keys(um).length ? ' · 모델 ' + Object.keys(um).join(', ') : '') + '\n- **무엇을**: ' + (first.c || first.sj) + ' (' + ref(first) + ')' + (wt.length ? '\n' + wt.map(ln).join('\n') : '') + (nums.length ? '\n  - 나온 수치: ' + nums.slice(0, 10).join(' · ') : '') + '\n- **왜**: ' + (why.length ? '\n' + why.map(ln).join('\n') : '메일에서 이유가 적힌 문장을 찾지 못했습니다.') + '\n- **어떻게**: ' + (how.length ? '\n' + how.map(function (x) { return '  - ' + ref(x.o) + ' ' + cut(x.s, 200); }).join('\n') : '조치가 적힌 메일을 찾지 못했습니다.') +
            '\n\n### 지금\n- 마지막: ' + ref(last) + ' **' + last.n + '** — ' + cut(last.c, 180) + (open9 ? '\n- 남은 일로 적힌 것 (' + ref(open9) + '): ' + cut(open9.d, 180) : '') + (J && J.issues.length ? '\n- 같은 주제의 JIRA: ' + J.issues.slice(0, 6).map(function (i) { return i.key + ' ' + cut(i.summary, 40) + ' (' + (i.status || '-') + ')'; }).join(' / ') : '') + '\n\n### 날짜순\n\n| 날짜 | 누가 | 내용 | 업무 |\n|---|---|---|---|\n' + A.map(function (o) { return { t: o.t, w: who9(o.se), s: cut(o.c || o.sj, 150), n: (o.i >= 0 ? '#G' + o.i + ' ' : '') + cut(o.n, 30) }; }).concat(Q9.filter(function (x) { return x.qt && (x.hit || isExt(x)) && Math.abs(x.t - x.o.t) > 36e5; }).slice(0, 12).map(function (x) { return { t: x.t, w: x.who, s: '"' + cut(x.s, 150) + '"', n: '메일 원문' + (x.o.i >= 0 ? ' (#G' + x.o.i + ' 안)' : '') }; })).sort(bt).filter(function (x, i, R) { if (R.length <= 30) return true; if (i < 4 || i >= R.length - 14) return true; if (!R.mid) { R.mid = R.map(function (y, k) { return k; }).slice(4, R.length - 14).filter(function (k) { return /확정|결정|승인|완료|불가|통보|합의|approv|confirm/i.test(R[k].s); }).slice(0, 12); } return R.mid.indexOf(i) >= 0; }).map(function (o) { return '| ' + [ymd(o.t).slice(2, 10), o.w, o.s, o.n].map(cell).join(' | ') + ' |'; }).join('\n') + (A.length > 30 ? '\n\n⚠️ 메일이 ' + A.length + '건이라 처음·마지막과 결정이 적힌 것만 표에 넣었습니다. 더 좁혀 물으시면(예: 모델이나 부품 이름을 더해서) 정확해집니다.' : '') + (Rel.length ? '\n\n**같은 말이 나오지만 다른 이야기로 보여 뺀 것** ' + Rel.length + '건: ' + Rel.slice(-5).map(function (o) { return ref(o) + ' ' + cut(o.n, 26); }).join(' · ') : '') + (Oth.length ? '\n\n**다른 제품 이야기로 보여 뺀 것** ' + Oth.length + '건: ' + Oth.slice(0, 5).map(function (o) { return ref(o) + ' ' + o.oth + ' · ' + cut(o.n, 24); }).join(' · ') : '') + '\n\n간트에 들어온 메일만 봅니다. 따옴표 안은 메일 원문 그대로입니다. 전화나 회의로 정한 것은 빠져 있습니다.' + T0;
    };
    // 🕳 고객 사양·BOM·재료비가 빈 프로젝트
    window._qaEmptyDocs = async function (q) {
        var d = await views(), g = await window._qaSourcesFor('모든 프로젝트 업무'); if (!d || !g) return null; var kd = /BOM|비오엠/i.test(q) ? 'bom' : /재료비|M\.?C\b|원가/i.test(q) ? 'mc' : 'spec', A = [], Z = [];
        g.srcs.forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}, n = bare(s.file), v = d.V.filter(function (x) { return x.name === n; })[0] || {}, c = 0; if (kd === 'bom') Object.keys(td.bomByUnit || {}).forEach(function (u) { c += (((td.bomByUnit[u] || {}).rows) || []).length; }); else if (kd === 'mc') { var M = td.mcRevisionsByUnit || { '': td.mcRevisions || {} }; Object.keys(M).forEach(function (u) { Object.keys(M[u] || {}).forEach(function (r) { (Array.isArray(M[u][r]) ? M[u][r] : []).forEach(function (x) { if (x && (parseFloat(String(x.mpCost || x.protoCost || '').replace(/[^0-9.]/g, '')) || 0) > 0) c++; }); }); }); } else { var U = td.briefSpecByUnit || { '': td.briefSpec || [] }; Object.keys(U).forEach(function (u) { var k = (U[u] || []).filter(function (r) { var x = String((r || {}).modelA || '').replace(/<[^>]+>/g, ' ').trim(); return x && x !== '-' && !/^ESD/i.test(String(r.sub || r.type || '')); }).length; c += k > 2 ? k : 0; }); } (c ? Z : A).push({ n: n, pm: v.pm || '-', nx: v.name ? nextTx(v) : '-', dl: v.dleft == null ? 1e9 : v.dleft }); });
        var own5 = /(내|나의|제)\s*(거|것|꺼|프로젝트|담당)/.test(q) ? (await ident(), (person('') || {}).name || (window.getActiveUserName && window.getActiveUserName()) || '') : (namesIn(q) || [])[0] || ''; if (own5) { A = A.filter(function (x) { return x.pm === own5; }); Z = Z.filter(function (x) { return x.pm === own5; }); } A.sort(function (a, b) { return a.dl - b.dl; }); var nm = { bom: 'BOM', mc: '재료비(M.C) 금액', spec: '고객 사양' }[kd], P7 = {}; A.forEach(function (x) { P7[x.pm] = (P7[x.pm] || 0) + 1; });
        return '🕳 **' + jo(nm, '이', '가') + ' 비어 있는 ' + (own5 ? own5 + ' PM ' : '') + '프로젝트 ' + A.length + '개** — ' + (own5 ? '적힌 것 ' + Z.length + '개' : '진행 중 ' + g.srcs.length + '개 중 (적힌 것 ' + Z.length + '개)') + '\n- PM별: ' + Object.keys(P7).sort(function (a, b) { return P7[b] - P7[a]; }).map(function (k) { return k + ' ' + P7[k]; }).join(' · ') + '\n\n| 프로젝트 | 지금·다음 단계 | PM |\n|---|---|---|\n' + A.slice(0, 30).map(function (x) { return '| ' + [x.n, x.nx, x.pm].map(cell).join(' | ') + ' |'; }).join('\n') + (A.length > 30 ? '\n\n외 ' + (A.length - 30) + '개' : '') + (kd === 'spec' ? '\n\n앱이 저절로 채우는 ESD 같은 기본값만 있는 것도 비어 있는 것으로 봤습니다.' : '') + T0;
    };
    // 💰 개발비(금형비)가 큰 프로젝트 순
    window._qaNreTop = async function (q) {
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), num2 = function (v) { return parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')) || 0; }, mold = /금형|툴링/.test(q), O = []; if (!g) return null;
        g.srcs.forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}, U = td.mcRevisionsByUnit || { '': td.mcRevisions || {} }, T = 0, P6 = []; Object.keys(U).forEach(function (u) { var last = null; Object.keys(U[u] || {}).filter(function (k) { return /^R\d+$/.test(k); }).sort(function (a, b) { return b.slice(1) - a.slice(1); }).some(function (rv) { var sum = 0, lt = ''; (U[u][rv] || []).forEach(function (x) { if (!x) return; if (x.type) lt = String(x.type); if (/total|합계/i.test(lt + (x.item || ''))) return; if (mold && !/TOOL|MOLD|금형|PRESS|DIE/i.test(lt + ' ' + (x.item || '') + ' ' + (x.group || ''))) return; var m = 0; Object.keys(x).forEach(function (k) { if (/nre/i.test(k)) m = Math.max(m, num2(x[k])); }); sum += m; }); if (sum) { last = [rv, sum]; return true; } return false; }); if (last) { T += last[1]; P6.push((u || '-') + ' ' + last[0] + ' $' + Math.round(last[1]).toLocaleString('en-US')); } }); if (T) O.push([T, bare(s.file), P6.join(' + ')]); }); O.sort(function (a, b) { return b[0] - a[0]; });
        return '💰 **' + (mold ? '금형비' : '개발비(NRE)') + '가 가장 큰 프로젝트는 ' + (O[0] ? O[0][1] + ' ($' + Math.round(O[0][0]).toLocaleString('en-US') + ')' : '없습니다') + '**' + (O.length ? '\n\n| 프로젝트 | 합계 | 모델별 (최근 리비전) |\n|---|---|---|\n' + O.slice(0, 15).map(function (x) { return '| ' + [x[1], '$' + Math.round(x[0]).toLocaleString('en-US'), x[2]].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n재료비(M.C)에 금액을 적은 프로젝트 ' + O.length + '개만 견줬습니다(진행 중 ' + g.srcs.length + '개). 견적 금액이고 실제 지출이 아니며, 모델끼리 같이 쓰는 금형은 겹쳐 더해질 수 있습니다.' + T0;
    };
    // 🏗 그 기간에 그 단계인 프로젝트
    window._qaStageIn = async function (q) {
        var d = await views(), K = STG.filter(function (x) { return x[1].test(q); })[0]; if (!d || !K) return null; var w = week(q), L = []; d.V.forEach(function (v) { (v.ms || []).forEach(function (m) { if (K[2].test(m.name) && m.at <= w[1] && m.end >= w[0]) L.push([m.at, v, m]); }); }); L.sort(function (a, b) { return a[0] - b[0]; });
        return '🏗 **' + w[2] + '에 ' + K[0] + ' 단계인 프로젝트** — ' + L.length + '건' + (L.length ? '\n\n| 프로젝트 | 단계 | 기간 | PM |\n|---|---|---|---|\n' + L.slice(0, 30).map(function (x) { return '| ' + [x[1].name, x[2].name, md(x[2].at) + ' ~ ' + md(x[2].end) + (x[2].at >= w[0] ? ' (이때 시작)' : ''), x[1].pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n간트의 단계 날짜 기준이라 실제 진행과 다를 수 있습니다.' + T0;
    };
    // 📭 메일이 한 번도 없는 프로젝트들 — 키워드가 있나, 이름이 나오는 메일이 다른 데로 갔나(한 번만 훑는다)
    window._qaNoMailAll = async function () {
        var d = await views(); if (!d) return null; var A = await mailsOf('nm:all', null, 365, function (r) { return (r.n + ' ' + r.c + ' ' + r.sj).toLowerCase(); }), has = {}; A.forEach(function (r) { r.ps.forEach(function (p) { has[p] = 1; }); }); var Z = d.V.filter(function (v) { return !has[v.name]; }); if (!Z.length) return '📭 최근 1년 동안 메일이 한 통도 없는 진행 중 프로젝트는 없습니다.' + T0;
        var R = Z.map(function (v) { var m = v.meta || {}, K = String(m.메일키워드 || '').split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean), cs = String(v.name).split(/[_\s]+/)[0].toLowerCase(), T = K.concat(String(v.name).split(/[_\s]+/).slice(1)).map(function (x) { return x.toLowerCase(); }).filter(function (x, i, a) { return x.length >= 5 && !/^[\d."']+$/.test(x) && x !== cs && a.indexOf(x) === i; }), H = T.length ? A.filter(function (r) { return T.some(function (t) { return r.k.indexOf(t) >= 0; }); }) : []; return { v: v, K: K, T: T, H: H }; }), P3 = function (H) { var o = {}; H.forEach(function (r) { o[r.ps[0]] = (o[r.ps[0]] || 0) + 1; }); return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).slice(0, 2).map(function (p) { return p + ' ' + o[p]; }).join(', '); };
        return '📭 **메일이 한 통도 없는 프로젝트 ' + Z.length + '개를 살펴본 것** (최근 1년)\n\n| 프로젝트 | 메일 키워드 | 이름이 나오는 다른 프로젝트 메일 | 짐작 |\n|---|---|---|---|\n' + R.map(function (x) { return '| ' + [x.v.name, x.K.length ? x.K.slice(0, 4).join(', ') : '없음', x.H.length ? x.H.length + '건 (' + P3(x.H) + ')' : '0건', x.H.length ? '다른 프로젝트로 배분됐을 수 있음' : x.K.length ? '오간 메일이 없었던 듯' : '메일이 없었거나, 키워드가 없어 못 찾음'].map(cell).join(' | ') + ' |'; }).join('\n') + (R.some(function (x) { return x.H.length; }) ? '\n\n**다른 프로젝트로 간 메일 예**\n' + R.filter(function (x) { return x.H.length; }).slice(0, 4).map(function (x) { return '- ' + x.v.name + ' ← ' + md(x.H[0].t) + ' ' + cut(x.H[0].n, 48) + ' (' + x.H[0].ps[0] + ')'; }).join('\n') : '') + '\n\n이름이나 키워드가 글에 나오는지만 봤습니다. 잘못 배분된 것인지는 메일을 보고 판단해 주세요.' + T0;
    };
    // 🧩 그 고객사 이슈들의 공통점 — 같은 말이 든 이슈끼리 묶고, 원인·조치를 메일에서
    window._qaCommonCause = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var J = await teamJira('AND resolution = Unresolved ORDER BY created DESC', 400); if (!J) return null; var W = askWords(q).filter(function (w) { return !/공통|불량|이슈|문제|개|건|뭐|원인|열린|있|없|같은|무슨/.test(w); }), I = J.I.filter(function (i) { return ns.indexOf(J.own(i)) >= 0 && (!W.length || W.some(function (w) { return String(i.summary).replace(/\s/g, '').indexOf(w) >= 0; })); }); if (I.length < 2) return null;
        var wd = function (s) { return String(s).split(/[^가-힣A-Za-z0-9]+/).filter(function (w, i, a) { return w.length >= 2 && a.indexOf(w) === i; }); }, C = {}; I.forEach(function (i) { wd(i.summary).forEach(function (w) { C[w] = (C[w] || 0) + 1; }); }); var min = Math.max(2, Math.min(I.length > 8 ? 3 : 99, Math.ceil(I.length * 0.6))), CW = Object.keys(C).filter(function (w) { return C[w] >= min && !/^(후|및|발생|요청|검토|시험|진행|확인|상단|하단|부분|이슈|\d+)$/.test(w); }).sort(function (a, b) { return C[b] - C[a]; }), by = function (f) { var o = {}; I.forEach(function (i) { var k = f(i) || '없음'; o[k] = (o[k] || 0) + 1; }); return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }).map(function (k) { return k + ' ' + o[k]; }).join(' · '); }, KW = W.concat(CW).filter(function (w) { return /[가-힣]{2,}/.test(w); }).slice(0, 6), M = await mailsOf('cc:' + KW.join(), ns, 30, function (o) { var h = (o.n + o.c + o.b).replace(/\s/g, ''); return KW.filter(function (w) { return h.indexOf(w) >= 0; }).length >= Math.min(2, KW.length); });
        return '🧩 **' + (W.length ? '"' + W.join(' ') + '" ' : '') + '열린 이슈 ' + I.length + '건의 공통점**\n- 제목에 ' + (I.length > 8 ? '자주' : '같이') + ' 나오는 말: ' + (CW.length ? CW.slice(0, 6).map(function (w) { return '**' + w + '** ' + C[w] + '건'; }).join(' · ') : '없음') + '\n- 만든 날: ' + by(function (i) { return String(i.created || '').slice(5, 10).replace('-', '/'); }) + '\n- 올린 사람: ' + by(function (i) { return i.reporter; }) + '\n- 담당: ' + by(function (i) { return i.assignee; }) + '\n\n' + I.slice(0, 8).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 70) + ' · ' + (i.assignee || '담당 없음') + ' · ' + J.own(i); }).join('\n') + '\n\n**메일에 적힌 원인·조치** (최근 30일) ' + M.length + '건' + (M.length ? '\n' + M.slice(0, 5).map(function (r) { return mline(r, [r.b, r.c, r.d].filter(Boolean).join(' / ')); }).join('\n') : '') + '\n\n제목과 메일에 적힌 말로만 견줬습니다. 실제 원인이 같은지는 담당자 확인이 필요합니다.' + T0;
    };
    // ✉️ 앞 답에 나온 JIRA 이슈들 → 담당자별 확인 메일 글(글만 — 보내지 않는다)
    window._qaIssueMails = async function () {
        var K = (String((lastAnswer() || {}).text || '').match(/\b[A-Z][A-Z0-9]{2,9}-\d+\b/g) || []).filter(function (k, i, a) { return a.indexOf(k) === i; }).slice(0, 15); if (!K.length) return null; var J = await teamJira('ORDER BY created DESC', 800), I = J ? J.I.filter(function (i) { return K.indexOf(i.key) >= 0 && !i.resolution; }) : [], A = {}; if (!I.length) return null; I.forEach(function (i) { var n = String(i.assignee || '').replace(/\(.*$/, '').trim() || '담당 없음'; (A[n] = A[n] || []).push(i); });
        await ident(); var me = (window.getActiveUserName && window.getActiveUserName()) || '', N = Object.keys(A);
        return '✉️ **담당자 ' + N.length + '명에게 보낼 글** — 보내지는 않았습니다. 복사해서 쓰세요.\n\n' + N.map(function (n) { var e = window._addrFindByName && window._addrFindByName(n), L = A[n]; return '**받는 사람: ' + n + (e && e.email ? ' <' + e.email + '>' : ' (주소록에 이메일이 없습니다)') + '**\n제목: [확인 요청] ' + (L.length === 1 ? L[0].key + ' ' + cut(L[0].summary, 50) : L[0].key + ' 외 ' + (L.length - 1) + '건 진행 상황') + '\n\n안녕하세요, ' + n + '님.\n아래 JIRA 이슈의 진행 상황을 확인 부탁드립니다.\n\n' + L.map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 80) + ' (' + J.own(i) + (i.created ? ', ' + String(i.created).slice(5, 10).replace('-', '/') + ' 등록' : '') + ')'; }).join('\n') + '\n\n1) 원인 확인 여부  2) 조치 내용과 완료 예정일  3) 필요한 지원 사항을 회신해 주시면 감사하겠습니다.\n\n' + (me ? me + ' 드림' : '감사합니다.'); }).join('\n\n---\n\n') + T0;
    };
    // 🧪 신뢰성 시험 어디까지 — 단계 날짜 + 열린 시험 이슈 + 최근 시험 메일
    window._qaRelProgress = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var J = await teamJira('ORDER BY created DESC', 600), re = /신뢰성|시험|reliab|고온|저온|고습|진동|낙하|aging|ESD/i, M = await mailsOf('relp', ns, 120, function (o) { return /신뢰성|시험|reliab|고온고습/i.test(o.n + ' ' + o.c); });
        return ns.slice(0, 3).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, S3 = (v.ms || []).filter(function (m) { return /RELIAB|신뢰성/i.test(m.name); }), I = J ? J.I.filter(function (i) { return J.own(i) === n && re.test(i.summary); }) : [], O = I.filter(function (i) { return !i.resolution; }), L = M.filter(function (r) { return r.ps.indexOf(n) >= 0; });
            return '🧪 **' + n + ' 신뢰성 시험**\n- 일정: ' + (S3.length ? S3.map(function (m) { return m.name + ' ' + ymd(m.at) + (m.end ? ' ~ ' + ymd(m.end) : '') + (m.at > t00() ? ' (' + Math.round((m.at - t00()) / DAY) + '일 뒤 시작)' : m.end && m.end < t00() ? ' (계획상 끝남)' : ' (진행 중)'); }).join(' · ') : '간트에 신뢰성 시험 단계가 없습니다') + '\n- 시험 관련 JIRA: ' + ((v.keys || []).length ? I.length + '건 중 ' + O.length + '건 열림' : '개요에 JIRA 코드가 없어 볼 수 없습니다') + (O.length ? '\n' + O.slice(0, 6).map(function (i) { return '  - ' + i.key + ' ' + cut(i.summary, 70) + ' · ' + (i.assignee || '-'); }).join('\n') : '') + '\n\n**최근 시험 메일** ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 5).map(function (r) { return mline(r, r.b || r.c); }).join('\n') : ''); }).join('\n\n---\n\n') + '\n\n시험 항목마다 합격했는지 적는 칸은 앱에 없습니다. 몇 항목까지 끝났는지는 시험 담당자에게 확인해 주세요.' + T0;
    };
    // ⏩ 일정을 당겨 달라는 요청만
    window._qaPullIn = async function (q) {
        var w = /주|달|월|오늘/.test(q) ? week(q) : [t00() - 60 * DAY, t00() + DAY - 1, '최근 60일'], d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null, cu = /고객/.test(q), L = (await mailsOf('pull', ns && ns.length ? ns : null, 120, function (o) { var m = /앞당[겨기길]\S*|당겨\S*|조기\s*(출고|납품|입고|발송|완료|선적)|(pull[- ]?in|expedite|earlier)\b\S*|더\s*빨리|일정\s*단축/i.exec(o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b); return m ? m[0] : false; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }), X = L.filter(function (r) { return r.se && !/kortek/i.test(r.se); });
        return '⏩ **' + w[2] + ' 일정을 당기자는 말이 있는 메일** ' + L.length + '건 (회사 밖에서 온 것 ' + X.length + '건)' + (L.length ? '\n\n' + (cu ? X.concat(L.filter(function (r) { return X.indexOf(r) < 0; })) : L).slice(0, 12).map(function (r) { return mline(r, '"' + r.k + '" · ' + (X.indexOf(r) >= 0 ? '외부 ' : '사내 ') + cut(String(r.se).replace(/<.*$/, '').replace(/"/g, '').trim(), 24) + ' · ' + r.c); }).join('\n') : '') + '\n\n' + (cu && !X.length && L.length ? '고객이 직접 보낸 것은 없고, 사내에서 전달한 메일에 그 말이 있습니다. ' : '') + '글에 그 말이 있는지로 골랐습니다.' + T0;
    };
    // 🔌 두 프로젝트가 그 부품을 같은 것으로 쓰나
    window._qaSamePart = async function (q) {
        var K = window.QA_PART_USE.filter(function (x) { return x[1].test(q); })[0], d = await views(), ns = d ? await projNames(q, d.V) : []; if (!K || ns.length < 2) return null; ns = ns.slice(0, 8); var g = await window._qaSourcesFor('모든 프로젝트 업무'), O = ns.map(function (n) { var s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0], td = (s && (s.open ? window.tabData : s.td)) || {}, A = {}; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (!K[2].test(x.category || '') || !(x.description || x.ktkPn)) return; var c = (/\d{6}/.exec(String(x.ktkPn || '')) || [])[0] || cut(x.description || x.ktkPn, 40); (A[c] = A[c] || { d: x.description || '', u: [] }).u.push(m.unitId || ''); }); }); return { n: n, A: A }; }), F7 = O.filter(function (o) { return Object.keys(o.A).length; }), E = O.filter(function (o) { return !Object.keys(o.A).length; }), U7 = {}; F7.forEach(function (o) { Object.keys(o.A).forEach(function (c) { (U7[c] = U7[c] || []).push(o.n); }); }); var C = Object.keys(U7).filter(function (c) { return U7[c].length > 1; });
        return '🔌 **' + (F7.length < 2 ? '견줄 수 없습니다 — ' + jo(K[0], '이', '가') + ' 적힌 프로젝트가 ' + F7.length + '개뿐입니다' : C.length ? '네, 같은 것을 쓰는 프로젝트가 있습니다 — ' + C.map(function (c) { return c + ' (' + U7[c].join(', ') + ')'; }).join(' · ') : '아니요, 주요자재에 적힌 ' + jo(K[0], '은', '는') + ' 서로 다릅니다') + '**' + (E.length && F7.length > 1 ? '\n⚠️ ' + E.map(function (o) { return o.n; }).join(', ') + ' 에는 적혀 있지 않아 같은지 **알 수 없습니다**.' : '') + '\n\n' + O.map(function (o) { return '**' + o.n + '**\n' + (Object.keys(o.A).map(function (c) { return '- ' + (o.A[c].u.filter(Boolean).join(', ') || '공통') + ': ' + c + ' · ' + cut(o.A[c].d, 80); }).join('\n') || '- 적혀 있지 않음'); }).join('\n\n') + '\n\n개요의 주요자재에 적힌 자재 코드로 견줬습니다.' + T0;
    };
    // 🙅 그 이름이 명단·주소록에 없다 — 엉뚱하게 열린 프로젝트 요약을 답하지 않게
    var NO_NAME = /^\s*([김이박최정강조윤장임한오서권황안송류홍][가-힣]{2})(님|씨|책임|선임|매니저)?\s*(이|가|은|는)?\s*(이번|지난|저번)\s*(주|달)/;
    window._qaNoPerson = async function (q) {
        var n = (NO_NAME.exec(q) || [])[1]; if (!n) return null; var A = roster().concat((window.tabData || {}).addressBook || []).map(function (r) { return r && r.name; }).filter(function (x, i, a) { return x && x.length === 3 && /^[가-힣]+$/.test(x) && a.indexOf(x) === i; }), L = A.filter(function (x) { return [0, 1, 2].filter(function (i) { return x[i] === n[i]; }).length >= 2; }).slice(0, 5); return '🙅 **' + n + '**' + ((n.charCodeAt(n.length - 1) - 0xAC00) % 28 ? '이라는' : '라는') + ' 이름이 일일 노트 명단과 주소록에 없습니다.' + (L.length ? ' 혹시 **' + L.join(', ') + '** 인가요?' : '') + ' 이름을 확인해서 다시 물어봐 주세요.' + T0;
    };
    // 📤 고객·업체에 우리가 보낸 마지막 메일 — 보낸 사람이 사내이고 받는 사람에 사외 주소가 있는 것
    window._qaSentOut = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var our = /kortek/i, em = function (s) { return String(s || '').match(/[\w.+-]+@[\w.-]+/g) || []; }, s = await scan('qa:sentout:' + ns.join('|'), function (c) { var R = []; if (ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw || !our.test(r._mailRaw.sender || '') || r._mailRaw.approval) return; var to = em(r._mailRaw.to).filter(function (e) { return !our.test(e); }); if (!to.length) return; var x = window._mailContentParse(r[c.ci.content]) || {}; R.push({ t: mailTs(r, c.ci), n: pName(r), c: x.core || '', se: String(r._mailRaw.sender || '').replace(/<.*$/, '').replace(/"/g, '').trim(), to: to, sj: r._mailRaw.subject || '' }); }); return { project: bare(c.project), R: R }; });
        return ns.slice(0, 4).map(function (n) { var R = ((s.list.filter(function (p) { return p.project === n; })[0] || {}).R || []).sort(function (a, b) { return b.t - a.t; }), U = {}; R = R.filter(function (r) { var k = r.sj + md(r.t); if (U[k]) return false; return U[k] = 1; }); return '📤 **' + n + ' — 우리가 밖으로 보낸 메일** ' + R.length + '통' + (R.length ? '\n\n**마지막** ' + md(R[0].t) + ' · ' + R[0].se + ' → ' + R[0].to.slice(0, 4).join(', ') + (R[0].to.length > 4 ? ' 외 ' + (R[0].to.length - 4) : '') + '\n- 제목: ' + cut(R[0].sj, 100) + '\n- 내용: ' + cut(R[0].c, 220) + (R.length > 1 ? '\n\n**그 앞**\n' + R.slice(1, 5).map(function (r) { return '- ' + md(r.t) + ' ' + cut(r.sj, 60) + ' · ' + r.se + ' → ' + r.to[0]; }).join('\n') : '') : '\n\n이 프로젝트로 들어온 메일 중 사외 주소로 보낸 것이 없습니다.'); }).join('\n\n---\n\n') + '\n\n받는 사람에 고객과 협력사가 섞여 있을 수 있습니다. 앱이 수집한 메일만 봤습니다.' + T0;
    };
    // 📊 이번 달 ↔ 지난달(주) 메일 업무 — 같은 날수끼리도 견준다
    window._qaMailPace = async function (q) {
        var wk = /주/.test(q) && !/달|월/.test(q), n = new Date(t00()), c0 = wk ? t00() - ((n.getDay() + 6) % 7) * DAY : new Date(n.getFullYear(), n.getMonth(), 1).getTime(), p0 = wk ? c0 - 7 * DAY : new Date(n.getFullYear(), n.getMonth() - 1, 1).getTime(), el = Math.round((t00() - c0) / DAY) + 1, A = await mailsOf('pace', null, 75, function () { return 1; }), f = function (a, b) { return A.filter(function (r) { return r.t >= a && r.t < b; }); }, C = f(c0, t00() + DAY), B4 = f(p0, c0), S4 = f(p0, Math.min(c0, p0 + el * DAY)), L1 = wk ? '이번 주' : '이번 달', L0 = wk ? '지난주' : '지난달', P4 = {}, ad = function (R, k) { R.forEach(function (r) { var x = r.ps[0]; (P4[x] = P4[x] || [0, 0])[k]++; }); }; ad(S4, 0); ad(C, 1); var pc = S4.length ? Math.round((C.length - S4.length) / S4.length * 100) : 0, T = Object.keys(P4).map(function (k) { return [k, P4[k][0], P4[k][1], P4[k][1] - P4[k][0]]; }).sort(function (a, b) { return Math.abs(b[3]) - Math.abs(a[3]); });
        return '📊 **메일 업무: ' + L0 + ' ' + B4.length + '건 · ' + L1 + ' 오늘까지 ' + C.length + '건**\n\n같은 ' + el + '일 동안끼리 보면 ' + S4.length + '건 → ' + C.length + '건으로 **' + (pc > 5 ? pc + '% 늘었습니다' : pc < -5 ? -pc + '% 줄었습니다' : '비슷합니다') + '**.\n\n**가장 많이 달라진 프로젝트** (같은 ' + el + '일 기준)\n\n| 프로젝트 | ' + L0 + ' | ' + L1 + ' | 차이 |\n|---|---|---|---|\n' + T.slice(0, 8).map(function (x) { return '| ' + [x[0], x[1], x[2], (x[3] > 0 ? '+' : '') + x[3]].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n진행 중 프로젝트의 메일 업무를 셌고, 여러 프로젝트에 같이 들어간 것은 한 번만 셌습니다. **앱이 수집한 메일만** 센 것이라, 새로 만든 프로젝트나 메일 수집을 늦게 시작한 사람이 있으면 실제보다 더 늘어난 것으로 보입니다.' + T0;
    };
    // 📦 그 단계에 맞추려면 자재가 언제까지 — 단계 날짜와 메일의 입고 날짜를 나란히
    window._qaMatBy = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], K = STG.filter(function (x) { return x[1].test(q); })[0]; if (!ns.length || !K) return null; var n = ns[0], v = d.V.filter(function (x) { return x.name === n; })[0] || {}, M = (v.ms || []).filter(function (m) { return K[2].test(m.name); }).sort(function (a, b) { return a.at - b.at; }), m = M.filter(function (x) { return x.end >= t00(); })[0] || M[M.length - 1], L = await mailsOf('matby', [n], 45, function (o) { var h = o.n + ' ' + o.c + ' ' + o.d; return /(입고|도착|수급|납품|자재|delivery|arriv)/i.test(h) && /\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\/\d{1,2}|~?\d{1,2}일까지|W\d{2}/.test(h); }), E = L.filter(function (r) { return K[1].test(r.n + ' ' + r.c + ' ' + r.d); });
        return '📦 **' + n + ' ' + K[0] + ' 자재**\n- 간트의 ' + K[0] + ' 일정: ' + (m ? m.name + ' ' + ymd(m.at + 36e5) + ' ~ ' + ymd(m.end + 36e5) + (m.at > t00() ? ' → 자재는 늦어도 **' + md(m.at) + ' 전**에 들어와야 합니다' : m.end >= t00() ? ' → **이미 시작한 단계**라 아직 안 온 자재는 바로 필요합니다 (끝나는 날까지 근무일 ' + window.countWorkingDays(t00() + DAY, m.end) + '일)' : ' → 계획상 이미 지난 단계입니다') : '간트에 이 단계가 없습니다') + '\n\n**날짜가 적힌 입고·자재 메일** (최근 45일) ' + L.length + '건' + (E.length ? ' · ' + K[0] + ' 라고 적힌 것 ' + E.length + '건을 먼저' : '') + (L.length ? '\n' + E.concat(L.filter(function (r) { return E.indexOf(r) < 0; })).slice(0, 8).map(function (r) { return mline(r, r.d || r.c); }).join('\n') : '') + '\n\n조립과 검사에 며칠 걸리는지는 앱에 없어 빼지 않았습니다. 실제 마감은 생산 담당자와 맞춰 주세요.' + T0;
    };
    // ❓ "ICONIC 선적 중단된 이유가 뭐야" — 그 말이 든 메일에서 이유로 적힌 문장
    window._qaWhyAbout = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], W = askWords(q).map(function (w) { return w.replace(/(된|되는|한|하는|난|나는)$/, ''); }).filter(function (w) { return w.length >= 2 && !/^(이유|원인|까닭|뭐|때문|무엇)/.test(w) && !/(졌|났|됐|였|갔)(대|나|어|지|는데|다|냐)?$/.test(w); }); if (!ns.length || !W.length) return null; var A = await mailsOf('why:' + W.join(), ns, 120, function (o) { var h = (o.n + ' ' + o.c + ' ' + o.b + ' ' + o.d + ' ' + o.sj).toLowerCase(), k = W.filter(function (w) { return h.indexOf(w.toLowerCase()) >= 0; }).length; return k ? String(k) : false; }); var mx = Math.max.apply(null, A.map(function (r) { return +r.k; }).concat([0])), L = A.filter(function (r) { return +r.k === mx; }); if (!L.length || (W.length > 1 && mx < 2)) return null;
        var RE = /[^.。\n]*(때문|인하여|인해|으로 인한|원인은|원인으로|사유는|사유로|에 따라|탓에|due to|because)[^.。\n]*/i, Y = L.map(function (r) { var m = RE.exec(r.b) || RE.exec(r.c); return m && !/특정 사유|사유로 인해 (선적|중단)/.test(m[0]) ? [r, m[0].trim()] : null; }).filter(Boolean);
        return '❓ **' + ns.slice(0, 2).join(', ') + ' — "' + W.join(' ') + '" 이유**\n\n' + (Y.length ? Y.slice(0, 4).map(function (y) { return '- ' + md(y[0].t) + ' **' + cut(y[0].n, 45) + '** — ' + cut(y[1], 200); }).join('\n') : '**메일에 이유가 적혀 있지 않습니다.** ' + (L[0].d ? '마지막으로 적힌 할 일은 "' + cut(L[0].d, 140) + '" (' + md(L[0].t) + ') 입니다.' : '')) + '\n\n**그 말이 든 메일** ' + L.length + '건\n' + L.slice(0, 5).map(function (r) { return mline(r, r.b || r.c); }).join('\n') + T0;
    };
    // 🏁 메일에 적힌 양산 달 — "1월 양산 예정" 같은 글에서(달만 있으면 메일 날짜 뒤의 첫 그 달로 본다)
    async function mpMails() {
        return (await mailsOf('mpm', null, 75, function (o) { var h = o.n + ' . ' + o.c + ' . ' + o.d, m = /(?:(20)?(\d{2})년\s*)?(?<!\d)(\d{1,2})월\s*(초|중순|중|말)?\s*(부터|에)?\s*\S{0,5}\s*(양산|MP\b)(?!\s*(이후|후|전|단가|가격))/i.exec(h) || /(?:양산|\bMP\b)(?!\s*(?:단가|가격))\s*\S{0,6}\s*(?:(20)?(\d{2})년\s*)?(?<!\d)(\d{1,2})월/i.exec(h); if (!m) return false; var mo = +m[3]; if (!(mo >= 1 && mo <= 12)) return false; var b = new Date(o.t), y = m[2] ? 2000 + +m[2] : b.getFullYear() + (mo < b.getMonth() - 1 ? 1 : 0); return y + '|' + mo + '|' + m[0].trim(); })).map(function (r) { var k = r.k.split('|'); r.y = +k[0]; r.mo = +k[1]; r.q = k[2]; return r; });
    }
    function mpAt(v) { return (v.ms || []).filter(function (m) { return /MASS|(^|[^A-Z])MP([^A-Z]|$)|양산/i.test(m.name) && !/RELIAB|TEST/i.test(m.name); }).sort(function (a, b) { return a.at - b.at; })[0]; }
    window._qaMpMismatch = async function (q) {
        var d = await views(); if (!d) return null; var M = await mpMails(), ns = projIn(q) ? await projNames(q, d.V) : null, O = []; d.V.forEach(function (v) { if (ns && ns.length && ns.indexOf(v.name) < 0) return; var m = mpAt(v), L = M.filter(function (r) { return r.ps[0] === v.name && r.ps.length === 1; }); if (!m || !L.length) return; var g = new Date(m.at + 36e5), r = L[0], df = (r.y - g.getFullYear()) * 12 + r.mo - (g.getMonth() + 1); if (df) O.push({ v: v, m: m, r: r, df: df, n: L.length }); }); O.sort(function (a, b) { return Math.abs(b.df) - Math.abs(a.df); });
        var nd = d.V.filter(function (v) { return !mpAt(v); }).length;
        return '🏁 **간트와 메일의 양산 시기가 다른 프로젝트 ' + O.length + '개**' + (O.length ? '\n\n| 프로젝트 | 간트 양산 | 메일에 적힌 때 | 차이 | 근거 메일 |\n|---|---|---|---|---|\n' + O.slice(0, 20).map(function (x) { return '| ' + [x.v.name, ymd(x.m.at + 36e5).slice(0, 7), x.r.y + '-' + (x.r.mo < 10 ? '0' : '') + x.r.mo, '메일이 ' + Math.abs(x.df) + '달 ' + (x.df < 0 ? '빠름' : '늦음'), md(x.r.t) + ' ' + cut(x.r.n, 34) + ' ("' + cut(x.r.q, 24) + '")'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n메일 글에 "○월 양산" 처럼 적힌 것만 견줬고, 다른 모델이나 자재의 양산을 말한 메일일 수도 있습니다.' + (nd ? ' 간트에 양산 날짜가 없는 ' + nd + '개는 뺐습니다.' : '') + ' 간트가 오래된 것이면 날짜를 고쳐 주세요.' + T0;
    };
    window._qaMpMailMonth = async function (q) {
        var m = /(\d{1,2})월/.exec(q); if (!m) return null; var d = await views(), L = (await mpMails()).filter(function (r) { return r.mo === +m[1] && r.y * 12 + r.mo >= new Date().getFullYear() * 12 + new Date().getMonth() + 1; }), P4 = {}; L.forEach(function (r) { r.ps.forEach(function (p) { (P4[p] = P4[p] || []).push(r); }); });
        return '🏁 **메일에 ' + m[1] + '월 양산이라고 적힌 프로젝트 ' + Object.keys(P4).length + '개**' + (L.length ? '\n\n' + Object.keys(P4).map(function (p) { var v = d && d.V.filter(function (x) { return x.name === p; })[0], g = v && mpAt(v), r = P4[p][0]; return '- **' + p + '** — 간트 양산 ' + (g ? ymd(g.at + 36e5) : '날짜 없음') + '\n  - ' + md(r.t) + ' ' + cut(r.n, 45) + ' — ' + cut(r.c, 130); }).join('\n') : '') + '\n\n최근 75일 메일의 글로만 찾았습니다. 자재나 다른 모델의 양산 이야기일 수 있습니다.' + T0;
    };
    // 🧾 우리 팀 이번 주 다섯 줄 — 보고용
    window._qaTeamFive = async function (q) {
        var d = await views(); if (!d) return null; var w = week(q), a = ymd(w[0] + 36e5), b = ymd(w[1] + 36e5 + DAY), N = await teamJira('AND created >= "' + a + '" AND created < "' + b + '" ORDER BY created DESC', 300), C = await teamJira('AND resolved >= "' + a + '" AND resolved < "' + b + '" ORDER BY updated DESC', 300), U = await teamJira('AND resolution = Unresolved ORDER BY created DESC', 800), top = {}; (U ? U.I : []).forEach(function (i) { var n = U.own(i); top[n] = (top[n] || 0) + 1; }); var TP = Object.keys(top).sort(function (x, y) { return top[y] - top[x]; }).slice(0, 2), BL = d.V.filter(function (v) { return (v.blocked || []).length; }), NX = d.V.map(function (v) { var s = (v.ms || []).filter(function (m) { return m.at + 36e5 > t00() + DAY && m.at <= t00() + 21 * DAY; }).sort(function (a, b) { return a.at - b.at; })[0]; return s && { v: v, s: s }; }).filter(Boolean).sort(function (x, y) { return x.s.at - y.s.at; }), M = (await mailsOf('tf', null, 14, function (o) { return o.b && !/^\s*(없음|-|해당)/.test(o.b) ? 1 : 0; })).filter(function (r) { return r.t >= w[0]; }), P4 = {}; M.forEach(function (r) { P4[r.ps[0]] = P4[r.ps[0]] || []; P4[r.ps[0]].push(r); }); var PM = Object.keys(P4).sort(function (x, y) { return P4[y].length - P4[x].length; }).slice(0, 2), R = null; try { R = window._workReqCollect ? await window._workReqCollect('team') : null; } catch (e) { R = null; } var cw = R ? R.cust.in.filter(function (x) { return !x.done; }) : [];
        return '🧾 **우리 팀 ' + w[2] + ' 보고용 다섯 줄** (진행 중 ' + d.V.length + '개)\n\n1. **막힌 프로젝트** — ' + (BL.length ? BL.length + '개: ' + BL.slice(0, 3).map(function (v) { return v.name + '(' + cut((v.blocked[0].name || v.blocked[0].title || ''), 30) + ')'; }).join(', ') : '없음') + '\n2. **이슈** — ' + (N && C ? '새로 ' + N.I.length + '건, 닫힘 ' + C.I.length + '건' : 'JIRA 를 읽지 못함') + (TP.length ? '. 남은 이슈가 많은 곳은 ' + TP.map(function (n) { return n + ' ' + top[n] + '건'; }).join(', ') : '') + '\n3. **문제 메일이 많은 곳** — ' + (PM.length ? PM.map(function (n) { return n + ' ' + P4[n].length + '건(' + cut(P4[n][0].n, 30) + ')'; }).join(', ') : '없음') + '\n4. **고객이 답을 기다리는 것** — ' + (R ? cw.length + '건' + (cw.length ? ': ' + cw.slice(0, 2).map(function (x) { return cut(x.name, 30) + '(' + x.project + ')'; }).join(', ') : '') : '확인하지 못함') + '\n5. **3주 안에 시작하는 단계** — ' + (NX.length ? NX.length + '개: ' + NX.slice(0, 5).map(function (x) { return x.v.name + ' ' + x.s.name + ' ' + md(x.s.at + 36e5); }).join(', ') + (NX.length > 5 ? ' 외 ' + (NX.length - 5) : '') : '없음') + '\n\n숫자와 이름은 앱에서 그대로 모은 것입니다. 무엇을 강조할지는 골라서 쓰세요.' + T0;
    };
    // 🔁 같은 문제가 여러 프로젝트에 나온 것 — 같은 뜻 묶음(js/70 데이터)으로
    window._qaJiraDup = async function () {
        var J = await teamJira('ORDER BY created DESC', 900), Y = (window.JIRA_SIMILAR_POLICY || {}).synonyms || [], sk = /^(유리|glass|패널|panel|터치|led)$/i; if (!J || !Y.length) return null; var G = Y.map(function (g) { if (sk.test(g[0])) return null; var L = J.I.filter(function (i) { var s = String(i.summary || '').toLowerCase(); return g.some(function (w) { return s.indexOf(String(w).toLowerCase()) >= 0; }); }), p = {}; L.forEach(function (i) { var n = J.own(i); (p[n] = p[n] || []).push(i); }); return { w: g[0], L: L, p: p, n: Object.keys(p).length, o: L.filter(function (i) { return !i.resolution; }).length }; }).filter(function (x) { return x && x.n >= 2; }).sort(function (a, b) { return b.n - a.n || b.L.length - a.L.length; });
        return '🔁 **여러 프로젝트에 같이 나온 문제 ' + G.length + '가지**' + (G.length ? '\n\n| 문제 | 프로젝트 | 이슈 | 아직 열림 | 많이 나온 곳 | 예 |\n|---|---|---|---|---|---|\n' + G.slice(0, 12).map(function (x) { var K = Object.keys(x.p).sort(function (a, b) { return x.p[b].length - x.p[a].length; }); return '| ' + [x.w, x.n + '개', x.L.length + '건', x.o + '건', K.slice(0, 3).map(function (k) { return k + ' ' + x.p[k].length; }).join(', '), x.L[0].key + ' ' + cut(x.L[0].summary, 40)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n이슈 제목에 같은 뜻의 말이 있는지로 묶었습니다. 원인까지 같은지는 이슈를 열어 확인해 주세요.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🚨 양산 전에 닫아야 할 것 — 심각한 말이 든 순(기준은 데이터)
    window.QA_MUST_CLOSE = window.QA_MUST_CLOSE || [['안전·발열', /탄화|화재|발열|연기|감전|누설|smoke|burn|황변|yellow/i, 5], ['파손', /깨짐|깨진|crack|파손|갈림|이탈|탈락|떨어짐|빠짐/i, 4], ['화면·동작', /flicker|플리커|깜[박빡]|노이즈|noise|미작동|동작\s*오류|안\s*켜|off|얼룩|빛\s*샘|현상/i, 3], ['인증·규격', /ESD|EMI|EMC|\bUL\b|\bCE\b|인증/i, 3], ['외관·조립', /GAP|단차|스크래치|휨|간섭|작업성/i, 1]];
    window._qaMustClose = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 600); if (!J) return null; return ns.slice(0, 3).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, g = mpAt(v), I = J.I.filter(function (i) { return J.own(i) === n; }).map(function (i) { var sm = String(i.summary).replace(/(휘도|밝기|화질)\s*(가|이)?\s*떨어(짐|진)/g, '화면 얼룩'), h = window.QA_MUST_CLOSE.filter(function (k) { return k[1].test(sm); }); return { i: i, h: (/크리티컬|critical|블로커|blocker/i.test(i.priority) ? [['JIRA ' + i.priority]] : []).concat(h), s: h.reduce(function (a, k) { return a + k[2]; }, 0) + (/크리티컬|critical|블로커|blocker/i.test(i.priority) ? 5 : /주요|major/i.test(i.priority) ? 1 : 0) }; }).sort(function (a, b) { return b.s - a.s; }), A = I.filter(function (x) { return x.s >= 3; }); return '🚨 **' + n + ' — 양산 전에 먼저 닫을 이슈 ' + A.length + '건** (열린 것 ' + I.length + '건 중)\n- 간트 양산: ' + (g ? ymd(g.at + 36e5) + (g.at > t00() ? ' (' + Math.round((g.at - t00()) / DAY) + '일 남음)' : '') : '날짜 없음') + (A.length ? '\n\n| 이슈 | 제목 | 까닭 | 담당 | 답 |\n|---|---|---|---|---|\n' + A.slice(0, 15).map(function (x) { return '| ' + [x.i.key, cut(x.i.summary, 60), x.h.map(function (k) { return k[0]; }).join(', '), x.i.assignee || '없음', x.i.answered === false ? '아직 없음' : '있음'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + (I.length > A.length ? '\n\n그 밖: ' + I.filter(function (x) { return x.s < 3; }).slice(0, 6).map(function (x) { return x.i.key + ' ' + cut(x.i.summary, 30); }).join(' · ') : ''); }).join('\n\n---\n\n') + '\n\n제목에 안전, 파손, 화면 불량, 인증 같은 말이 있는지와 JIRA 우선순위(크리티컬)로 순서를 정했습니다. 꼭 닫아야 하는지는 품질 담당과 정해 주세요.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📧 그 사람이 (오늘·이번 주) 나에게 보낸 메일
    window._qaMailToMe = async function (q) {
        await ident(); var nm = namesIn(q)[0], e = nm && window._addrFindByName && window._addrFindByName(nm), w = week(q), my = String(window._appUserKey || window._nasAccount || '').toLowerCase(); if (!e || !e.email || !my) return null; var se = String(e.email).toLowerCase(), me = my.split('@')[0] + '@';
        var s = await scan('qa:tome:' + se, function (c) { var R = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw || String(r._mailRaw.sender || '').toLowerCase().indexOf(se) < 0) return; var x = window._mailContentParse(r[c.ci.content]) || {}; R.push({ t: mailTs(r, c.ci), sj: r._mailRaw.subject || '', to: String(r._mailRaw.to || '').toLowerCase().indexOf(me) >= 0, cc: String(r._mailRaw.cc || '').toLowerCase().indexOf(me) >= 0, c: x.core || '', d: x.todo || '', p: bare(c.project) }); }); return { project: bare(c.project), R: R }; }), U = {}, L = []; s.list.forEach(function (p) { (p.R || []).forEach(function (r) { var k = r.sj + r.t; if (U[k]) { if (U[k].ps.indexOf(r.p) < 0) U[k].ps.push(r.p); return; } r.ps = [r.p]; L.push(U[k] = r); }); }); L = L.filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }).sort(function (a, b) { return b.t - a.t; }); var T = L.filter(function (r) { return r.to; }), C = L.filter(function (r) { return !r.to && r.cc; }), li = function (r) { return '- ' + md(r.t) + ' **' + cut(r.sj, 80) + '** — ' + r.ps[0] + (r.ps.length > 1 ? ' 외 ' + (r.ps.length - 1) : '') + '\n  - ' + cut(r.d || r.c, 150); };
        return '📧 **' + nm + ' 님이 ' + w[2] + ' 나에게 보낸 메일 ' + T.length + '통** (참조로 온 것 ' + C.length + '통)' + (T.length ? '\n\n' + T.slice(0, 10).map(li).join('\n') : '') + (C.length ? '\n\n**참조로 온 것**\n' + C.slice(0, 6).map(li).join('\n') : '') + (!T.length && !C.length && L.length ? '\n\n' + nm + ' 님이 그 기간에 보낸 메일은 ' + L.length + '통 있지만 받는 사람에 내가 없습니다.' : '') + '\n\n앱이 수집해 프로젝트에 넣은 메일만 봤습니다.' + T0;
    };
    // 🏭 VINA 생산 수량 — 메일에 적힌 숫자
    window._qaVinaQty = async function (q) {
        var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null, RE = /(\d{1,3}(?:,\d{3})+|\d{2,6})\s*(sets?|ea|pcs|units?|대|세트|개)(?![가-힣]*월)/ig, L = await mailsOf('vq', ns && ns.length ? ns : null, 60, function (o) { var h = o.n + ' . ' + o.c + ' . ' + o.d; if (!/vina|비나|베트남|kovina|법인/i.test(h + o.se) || !/생산|양산|투입|발주|수량|PO\b/i.test(h)) return false; var m = h.match(RE); return m ? m.filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 4).join(', ') : false; }), P4 = {}; L.forEach(function (r) { (P4[r.ps[0]] = P4[r.ps[0]] || []).push(r); });
        return '🏭 **VINA 생산 수량으로 메일에 적힌 것** — 프로젝트 ' + Object.keys(P4).length + '개 (최근 60일)' + (L.length ? '\n\n| 프로젝트 | 최근에 적힌 수량 | 날짜 | 메일 |\n|---|---|---|---|\n' + Object.keys(P4).map(function (p) { var r = P4[p][0]; return '| ' + [p, r.k, md(r.t), cut(r.n, 30) + ' — ' + cut(r.c, 90)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n메일 글의 숫자를 그대로 옮긴 것이라 자재 수량이 섞일 수 있습니다. 확정 수량은 생산계획이나 PO 로 확인해 주세요.' + T0;
    };
    // 🩹 비슷한 이슈를 전에 어떻게 풀었나 — 해결된 이슈의 마지막 댓글까지
    window._qaHowSolved = async function (q) {
        var k = (/\b[A-Z][A-Z0-9]{2,9}-\d+\b/i.exec(q) || [])[0]; if (!k) return null; k = k.toUpperCase(); var it = null; try { it = await (await fetch(B + '/jira/issue/' + k)).json(); it = it.issue || it; } catch (e) { it = null; } if (!it || !it.summary) return null; var Z = window.JIRA_SIMILAR_POLICY || {}, Y = Z.synonyms || [], sm = String(it.summary).toLowerCase(), G = Y.filter(function (g) { return g.some(function (w) { return sm.indexOf(String(w).toLowerCase()) >= 0; }) && (Z.commonParts || []).indexOf(String(g[0]).toLowerCase()) < 0 && !/유리/.test(g[0]); }); if (!G.length) G = sm.split(/[^가-힣a-z0-9]+/).filter(function (w) { return w.length >= 3; }).slice(0, 4).map(function (w) { return [w]; });
        var J = await teamJira('AND resolution != Unresolved ORDER BY updated DESC', 800); if (!J) return null; var L = J.I.filter(function (i) { return i.key !== k; }).map(function (i) { var s = String(i.summary).toLowerCase(), h = G.filter(function (g) { return g.some(function (w) { return s.indexOf(String(w).toLowerCase()) >= 0; }); }); return { i: i, h: h }; }).filter(function (x) { return x.h.length; }).sort(function (a, b) { return b.h.length - a.h.length; }).slice(0, 4);
        await Promise.all(L.map(async function (x) { try { var r = await (await fetch(B + '/jira/issue/' + x.i.key)).json(); r = r.issue || r; x.c = (r.comments || []).filter(function (c) { return String(c.body || '').trim().length > 15; }).slice(-2); } catch (e) { x.c = []; } }));
        return '🩹 **' + k + '** ' + cut(it.summary, 90) + '\n비슷한 말: ' + G.map(function (g) { return g[0]; }).join(', ') + '\n\n**해결된 비슷한 이슈 ' + L.length + '건**' + (L.length ? '\n\n' + L.map(function (x) { return '**' + x.i.key + '** ' + cut(x.i.summary, 80) + ' · ' + J.own(x.i) + ' · ' + (x.i.resolution || '해결') + '\n' + ((x.c || []).length ? x.c.map(function (c) { return '- ' + String(c.created || '').slice(0, 10) + ' ' + (c.author || '') + ': ' + cut(c.body, 260); }).join('\n') : '- 조치 내용이 댓글에 없습니다'); }).join('\n\n') : '\n\n우리 팀 프로젝트에서는 찾지 못했습니다. JIRA 탭의 전체 검색에서 회사 전체를 찾아볼 수 있습니다.') + '\n\n제목에 같은 뜻의 말이 있는지로 골랐습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🗓 그 분기에 새 단계로 들어가는 프로젝트
    window._qaQuarterSteps = async function (q) {
        var d = await views(), m = /([1-4])\s*(분기|Q)/i.exec(q) || /Q\s*([1-4])/i.exec(q); if (!d || !m) return null; var n = new Date(), y = /20\d{2}/.test(q) ? +/20\d{2}/.exec(q)[0] : n.getFullYear() + (/내년/.test(q) ? 1 : 0), a = +new Date(y, (m[1] - 1) * 3, 1), b = +new Date(y, m[1] * 3, 1), L = []; d.V.forEach(function (v) { (v.ms || []).forEach(function (s) { if (s.at + 36e5 >= a && s.at + 36e5 < b) L.push({ v: v, s: s }); }); }); L.sort(function (x, z) { return x.s.at - z.s.at; }); var P4 = {}; L.forEach(function (x) { (P4[x.v.name] = P4[x.v.name] || []).push(x); });
        return '🗓 **' + y + '년 ' + m[1] + '분기에 새 단계가 시작되는 프로젝트 ' + Object.keys(P4).length + '개**' + (L.length ? '\n\n| 프로젝트 | 시작하는 단계 | PM |\n|---|---|---|\n' + Object.keys(P4).slice(0, 40).map(function (p) { return '| ' + [p, P4[p].slice(0, 4).map(function (x) { return md(x.s.at + 36e5) + ' ' + x.s.name; }).join(' → ') + (P4[p].length > 4 ? ' 외 ' + (P4[p].length - 4) : ''), P4[p][0].v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n간트의 단계 시작일 기준입니다.' + T0;
    };
    // 👤 그 사람 이번 주를 한 줄로
    window._qaPersonLine = async function (q) {
        var nm = namesIn(q)[0], w = week(q); if (!nm) return null; var L = (await mailsOf('pl:' + nm, null, 70, function (o) { return String(o.w || '').indexOf(nm) >= 0 || o.d.indexOf(nm) >= 0; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }), J = await teamJira('AND updated >= "' + ymd(w[0] + 36e5) + '" ORDER BY updated DESC', 300), I = J ? J.I.filter(function (i) { return String(i.assignee || '').replace(/\s/g, '').indexOf(nm) >= 0; }) : [], P3 = {}; L.forEach(function (r) { P3[r.ps[0]] = (P3[r.ps[0]] || 0) + 1; }); var T = Object.keys(P3).sort(function (a, b) { return P3[b] - P3[a]; });
        if (!L.length && !I.length) return '👤 **' + nm + ' — ' + w[2] + '** 앱에 남은 메일 업무와 JIRA 가 없습니다.' + T0;
        return '👤 **' + nm + ' — ' + w[2] + ':** ' + (T[0] ? T[0] + (T[1] ? '·' + T[1] : '') + ' 중심으로 메일 업무 ' + L.length + '건' + (L.length ? '(' + L.slice(0, 2).map(function (r) { return cut(r.n, 24); }).join(', ') + (L.length > 2 ? ' 등' : '') + ')' : '') : '메일 업무 없음') + (I.length ? ', JIRA ' + I.length + '건(' + I.slice(0, 2).map(function (i) { return i.key; }).join(', ') + (I.length > 2 ? ' 등' : '') + ')' : '') + '\n\n이 사람에게 온 메일과 담당 JIRA 로 만든 것이라, 실제로 한 일은 본인의 일일 노트가 더 정확합니다.' + T0;
    };
    // ⏳ 그 고객사가 우리 답을 기다리는 것
    window._qaCustWaits = async function (q) {
        if (!window._workReqCollect) return null; var d = await views(), ns = d ? await projNames(q, d.V) : [], cm = (String(q).match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || [])[0]; if (!ns.length || !cm) return null; var C = await window._workReqCollect('team'), L = C.cust.in.filter(function (x) { return ns.indexOf(bare(x.project)) >= 0; }), O = L.filter(function (x) { return !x.done; }).sort(function (a, b) { return b.t - a.t; }), ck = cm.toLowerCase(), nz = function (s) { return String(s || '').replace(/^(\s*(re|fw|fwd|회신|전달)\s*[:：]\s*)+/i, '').trim().toLowerCase(); }, A = await mailsOf('cw', ns, 60, function () { return 1; }), ext = {}, X = A.filter(function (r) { return (/@([\w.-]+)/.exec(r.se) || ['', ''])[1].toLowerCase().indexOf(ck) >= 0; }).filter(function (r) { var k = nz(r.sj); if (ext[k]) return false; return ext[k] = 1; });
        return '⏳ **' + cm.toUpperCase() + ' 이(가) 우리 답을 기다리는 것** ' + O.length + '건 (최근에 받은 요청 ' + L.length + '건 중)' + (O.length ? '\n\n' + O.slice(0, 12).map(function (x) { return '- ' + md(x.t) + ' (' + Math.round((t00() - x.t) / DAY) + '일째) **' + cut(x.name, 48) + '** — ' + x.who + ' · ' + x.project + (x.ask ? '\n  - ' + cut(x.ask, 140) : ''); }).join('\n') : '') + (X.length ? '\n\n**' + cm.toUpperCase() + ' 이(가) 직접 보낸 최근 메일** (60일, 제목마다 마지막 것)\n' + X.slice(0, 6).map(function (r) { var a = A.filter(function (y) { return y.t > r.t && /kortek/i.test(y.se) && nz(y.sj) === nz(r.sj); })[0]; return mline(r, (a ? '✅ ' + md(a.t) + ' 우리가 같은 제목으로 답함' : '⚠️ 그 뒤로 보낸 답이 안 보임') + ' · ' + (r.d || r.c)); }).join('\n') : '\n\n최근 60일 동안 이 고객사 주소에서 직접 온 메일은 없습니다.') + '\n\n고객사 주소에서 온 요청 메일 중, 같은 제목으로 보낸 답이 앱에 안 보이는 것입니다. 전화나 다른 메일로 답했으면 여기 남아 있을 수 있습니다.' + T0;
    };
    // ⏰ "그 중에 제일 급한 거" — 앞 답에 나온 프로젝트를 막힘·다음 단계·열린 이슈로
    window._qaPrevUrgent = async function () {
        var d = await views(); if (!d) return null; var P3 = prevProjs(d.V); if (P3.length < 2) return null; var J = await teamJira('AND resolution = Unresolved ORDER BY created DESC', 800), L = d.V.filter(function (v) { return P3.indexOf(v.name) >= 0; }).map(function (v) { var j = J ? J.I.filter(function (i) { return J.own(i) === v.name; }).length : 0, f = v.dleft != null && v.dleft > 0 ? v.dleft : 999; return { v: v, j: j, f: f, s: (v.blocked || []).length * 10 + j * 2 + (v.decide || []).length + (f <= 14 ? 8 : f <= 30 ? 4 : 0) }; }).sort(function (a, b) { return b.s - a.s || a.f - b.f; });
        return '⏰ **앞 답의 프로젝트 ' + L.length + '개 중 먼저 볼 것은 ' + L[0].v.name + ' 입니다**\n\n| 프로젝트 | 막힌 일 | 열린 JIRA | 결정할 것 | 지금·다음 단계 | PM |\n|---|---|---|---|---|---|\n' + L.slice(0, 12).map(function (x) { return '| ' + [x.v.name, (x.v.blocked || []).length, (x.v.keys || []).length ? x.j : '코드 없음', (x.v.decide || []).length, nextTx(x.v), x.v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n막힌 일, 열린 이슈, 결정할 것이 많고 다음 단계가 가까운 순서입니다. 실제로 무엇이 더 급한지는 담당자가 판단해 주세요.' + T0;
    };
    // 🗒 회의에서 이야기할 것 — 막힌 일·결정·열린 이슈·최근 문제
    window._qaAgenda = async function (q) {
        try { var d9 = await views(), n9 = d9 && projIn(q) ? await projNames(q, d9.V) : []; if (n9.length === 1) window._qaAgLast = { p: n9[0], at: Date.now() }; } catch (e9) { }
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var J = await teamJira('AND resolution = Unresolved ORDER BY created DESC', 500), L = await mailsOf('agenda', ns, 21, function (o) { return o.b && !/^\s*(없음|-|해당)/.test(o.b) && o.st !== '완료' ? 1 : 0; });
        return '🗒 **회의에서 이야기할 것**\n\n' + ns.slice(0, 3).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, I = J ? J.I.filter(function (i) { return J.own(i) === n; }) : [], W = I.filter(function (i) { return i.answered === false; }), M = L.filter(function (r) { return r.ps.indexOf(n) >= 0; }), k = 0, sec = function (t, A) { return A.length ? '\n\n**' + (++k) + '. ' + t + '**\n' + A.join('\n') : ''; };
            return '**' + n + '** — 지금 ' + (v.name ? nextTx(v) : '-') + ' · PM ' + (v.pm || '-') + sec('막힌 일', (v.blocked || []).slice(0, 5).map(item)) + sec('정해야 할 것', (v.decide || []).slice(0, 5).map(item)) + sec('아직 답이 없는 이슈 ' + W.length + '건', W.slice(0, 6).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' · ' + (i.assignee || '담당 없음'); })) + sec('그 밖의 열린 이슈 ' + (I.length - W.length) + '건', I.filter(function (i) { return i.answered !== false; }).slice(0, 5).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' · ' + (i.assignee || '담당 없음'); })) + sec('최근 3주 메일에 문제로 적힌 것 ' + M.length + '건', M.slice(0, 6).map(function (r) { return '- ' + md(r.t) + ' **' + cut(r.n, 40) + '** — ' + cut(r.b, 110); })) + (k ? '' : '\n\n막힌 일, 결정할 것, 열린 이슈가 앱에 없습니다.'); }).join('\n\n---\n\n') + T0;
    };
    // ↕️ 그 기간에 새로 생긴 JIRA 와 닫힌 JIRA 를 나란히
    window._qaJiraInOut = async function (q) {
        var w = week(q), a = ymd(w[0] + 36e5), b = ymd(w[1] + 36e5 + DAY), N = await teamJira('AND created >= "' + a + '" AND created < "' + b + '" ORDER BY created DESC', 300), C = await teamJira('AND resolved >= "' + a + '" AND resolved < "' + b + '" ORDER BY updated DESC', 300); if (!N || !C) return null; var P2 = {}, ad = function (X, k) { X.I.forEach(function (i) { var n = X.own(i); (P2[n] = P2[n] || [0, 0])[k]++; }); }; ad(N, 0); ad(C, 1); var li = function (X) { return X.I.slice(0, 8).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 55) + ' · ' + (i.assignee || '-') + ' · ' + X.own(i); }).join('\n'); };
        return '↕️ **' + w[2] + '(' + md(w[0]) + '~' + md(w[1]) + ') 새로 생긴 JIRA ' + N.I.length + '건 · 닫힌 것 ' + C.I.length + '건** — ' + (N.I.length > C.I.length ? '미해결이 ' + (N.I.length - C.I.length) + '건 늘었습니다' : N.I.length < C.I.length ? '미해결이 ' + (C.I.length - N.I.length) + '건 줄었습니다' : '늘지도 줄지도 않았습니다') + (Object.keys(P2).length ? '\n\n| 프로젝트 | 새로 | 닫힘 |\n|---|---|---|\n' + Object.keys(P2).sort(function (x, y) { return P2[y][0] - P2[x][0]; }).map(function (n) { return '| ' + [n, P2[n][0], P2[n][1]].map(cell).join(' | ') + ' |'; }).join('\n') : '') + (N.I.length ? '\n\n**새로 생긴 것**\n' + li(N) : '') + (C.I.length ? '\n\n**닫힌 것**\n' + li(C) : '') + '\n\nJIRA 코드가 개요에 적힌 진행 중 프로젝트만 셌습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🤫 N주째 메일이 없는 프로젝트
    window._qaQuiet = async function (q) {
        var d = await views(); if (!d) return null; var m = /(\d+|한|두|세)\s*(주|달|개월|일)/.exec(q) || [], n = { 한: 1, 두: 2, 세: 3 }[m[1]] || +m[1] || 2, dd = /달|개월/.test(m[2] || '') ? n * 30 : /일/.test(m[2] || '') ? n : n * 7, s = await scan('qa:stale', function (c) { var t = 0; (c.rows || []).forEach(function (r) { if (r && r._mailRaw) t = Math.max(t, mailTs(r, c.ci)); }); return { project: bare(c.project), t: t }; }), L = s.list.filter(function (x) { return x.t < t00() - dd * DAY; }).sort(function (a, b) { return a.t - b.t; });
        return '🤫 **' + dd + '일 넘게 메일이 없는 프로젝트 ' + L.length + '개** — 진행 중 ' + s.list.length + '개 중' + (L.length ? '\n\n| 프로젝트 | 마지막 메일 | 지금·다음 단계 | PM |\n|---|---|---|---|\n' + L.slice(0, 30).map(function (x) { var v = d.V.filter(function (y) { return y.name === x.project; })[0] || {}; return '| ' + [x.project, x.t ? md(x.t) + ' (' + Math.round((t00() - x.t) / DAY) + '일 전)' : '한 번도 없음', v.name ? nextTx(v) : '-', v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n간트에 들어온 메일만 봤습니다. 메일이 다른 프로젝트로 잘못 들어갔을 수도 있습니다.' + T0;
    };
    // 🔩 한 프로젝트 안 두 모델의 BOM 차이
    window._qaUnitBom = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], U = unitsIn(q).slice(0, 2); if (!ns.length || U.length < 2) return null; var R = (await bomRows(q, [ns[0]], function () { return true; })), has = U.map(function (u) { return R.filter(function (r) { return r.u.indexOf(u) >= 0; }); }); if (!has[0].length || !has[1].length) return '🔩 **' + ns[0] + '** — ' + U.filter(function (u, i) { return !has[i].length; }).join(', ') + ' 의 BOM 이 앱에 저장돼 있지 않아 견줄 수 없습니다.' + T0;
        var A = has[0].filter(function (r) { return r.u.indexOf(U[1]) < 0; }), B4 = has[1].filter(function (r) { return r.u.indexOf(U[0]) < 0; }), G6 = function (L) { var g = {}; L.forEach(function (r) { var k = String(r.g || '기타').split('/')[0]; (g[k] = g[k] || []).push(r); }); return Object.keys(g).sort(function (a, b) { return (/회로/.test(a) ? 1 : 0) - (/회로/.test(b) ? 1 : 0) || g[b].length - g[a].length; }).map(function (k) { return '- **' + k + '** ' + g[k].length + '종: ' + g[k].slice(0, 6).map(function (r) { return r.c + ' ' + cut(r.d, 32); }).join(' · ') + (g[k].length > 6 ? ' 외 ' + (g[k].length - 6) : ''); }).join('\n'); };
        return '🔩 **' + ns[0] + ' — ' + U[0] + ' 와 ' + U[1] + ' 의 BOM 차이**\n- 같이 쓰는 것 ' + has[0].filter(function (r) { return r.u.indexOf(U[1]) >= 0; }).length + '종 · ' + U[0] + ' 에만 ' + A.length + '종 · ' + U[1] + ' 에만 ' + B4.length + '종\n\n**' + U[0] + ' 에만 있는 것**\n' + (G6(A) || '없음') + '\n\n**' + U[1] + ' 에만 있는 것**\n' + (G6(B4) || '없음') + '\n\n저장된 BOM 을 자재 코드로만 견줬습니다. 두 모델의 BOM 을 다른 날 받았으면 그 사이 바뀐 것이 차이로 보일 수 있습니다.' + T0;
    };
    // 🔄 그 부품이 바뀐 적 있나 — 그 프로젝트 메일에서
    window._qaPartChanged = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], PT = [['패널', /패널|panel|LCM|O\/C/i], ['AD 보드', /AD\s*(보드|BD)|A\/D|스케일러|scaler/i], ['컨버터', /컨버터|converter/i], ['터치', /터치|TSP|touch/i], ['유리', /유리|글라스|glass/i], ['포장', /포장|박스|packing/i], ['라벨', /라벨|label/i], ['커넥터', /커넥터|connector/i], ['펌웨어', /펌웨어|F\/?W|firmware/i]], K = PT.filter(function (x) { return x[1].test(q); })[0]; if (!ns.length || !K) return null;
        var L = await mailsOf('pch:' + K[0], ns, 365, function (o) { var h = o.n + ' ' + o.c; return K[1].test(h) && /변경|교체|대체|바꾸|바뀌|전환|수정|개선품|업그레이드/.test(h); });
        return '🔄 **' + ns.join(' · ') + ' — ' + K[0] + ' 변경 이야기가 나온 메일** 최근 1년 ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 10).map(function (r) { return mline(r, r.c); }).join('\n') + (L.length > 10 ? '\n- 외 ' + (L.length - 10) + '건' : '') : '\n\n메일에 없습니다. 앱에 들어오기 전의 일은 알 수 없습니다.') + '\n\n바꾸자는 검토만 한 것과 실제로 바뀐 것이 섞여 있습니다.' + T0;
    };
    // 🔢 "샘플 13대 만든 프로젝트" — 메일에 그 대수가 적힌 것
    window._qaSampleQty = async function (q) {
        var m = /(\d{1,4})\s*(대|ea|set|세트|pcs|개)/i.exec(q); if (!m) return null; var re = new RegExp('(^|[^\\d.,])' + m[1] + '\\s*(대|ea|set|세트|pcs|개)', 'i'), L = await mailsOf('sq:' + m[1], null, 180, function (o) { var h = o.n + ' ' + o.c + ' ' + o.d; return re.test(h) && /샘플|시제품|시료|sample|제작|출고|발주/i.test(h); }), P5 = {}; L.forEach(function (r) { r.ps.forEach(function (p) { P5[p] = (P5[p] || 0) + 1; }); }); var K = Object.keys(P5).sort(function (a, b) { return P5[b] - P5[a]; });
        return '🔢 **샘플·제작 이야기에 "' + m[1] + m[2] + '" 이(가) 적힌 메일** — 최근 180일 ' + L.length + '건' + (K.length ? '\n- 프로젝트: ' + K.slice(0, 6).map(function (k) { return k + ' ' + P5[k]; }).join(' · ') + '\n\n' + L.slice(0, 8).map(function (r) { return mline(r, r.c); }).join('\n') : '') + '\n\n같은 숫자가 다른 뜻으로 적힌 메일도 섞일 수 있습니다.' + T0;
    };
    // 🔥 지금 그 단계인 프로젝트를 열린 이슈 많은 순으로
    window._qaStageIssue = async function (q) {
        var d = await views(), K = STG.filter(function (x) { return x[1].test(q); })[0], J = await teamJira('AND resolution = Unresolved ORDER BY created DESC', 800); if (!d || !K || !J) return null; var t0 = t00(), L = []; d.V.forEach(function (v) { var m = (v.ms || []).filter(function (x) { return K[2].test(x.name) && x.at <= t0 && x.end >= t0; })[0]; if (m) L.push({ v: v, m: m, j: J.I.filter(function (i) { return J.own(i) === v.name; }) }); }); L.sort(function (a, b) { return b.j.length - a.j.length || a.m.end - b.m.end; });
        return '🔥 **지금 ' + K[0] + ' 단계인 프로젝트 ' + L.length + '개 — 열린 이슈 많은 순**' + (L.length ? '\n\n| 프로젝트 | 열린 JIRA | 막힌 일 | 단계 끝 | PM |\n|---|---|---|---|---|\n' + L.slice(0, 25).map(function (x) { return '| ' + [x.v.name, (x.v.keys || []).length ? x.j.length : '코드 없음', (x.v.blocked || []).length, md(x.m.end), x.v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\n간트의 단계 날짜 기준입니다. "코드 없음" 은 개요에 JIRA 코드가 비어 이슈를 셀 수 없는 프로젝트입니다.' + T0;
    };
    // ⚖️ 고객사끼리 JIRA 이슈 수
    window._qaCustJira = async function (q) {
        var d = await views(), J = await teamJira('ORDER BY created DESC', 800); if (!d || !J) return null; var tk = (q.match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).map(function (x) { return x.toUpperCase(); }), C3 = {}; d.V.forEach(function (v) { var c = v.name.split(/[_\s]/)[0].toUpperCase(); if (tk.indexOf(c) >= 0) { var o = C3[c] = C3[c] || { p: 0, k: 0, a: 0, o: 0 }; o.p++; if ((v.keys || []).length) o.k++; } }); var K = Object.keys(C3); if (K.length < 2) return null; J.I.forEach(function (i) { var c = J.own(i).split(/[_\s]/)[0].toUpperCase(); if (C3[c]) { C3[c].a++; if (!i.resolution) C3[c].o++; } }); K.sort(function (a, b) { return C3[b].o - C3[a].o; });
        return '⚖️ **미해결 JIRA 이슈는 ' + (C3[K[0]].o === C3[K[1]].o ? '같습니다' : K[0] + ' 쪽이 더 많습니다') + '**\n\n| 고객사 | 미해결 | 전체 이슈 | 진행 중 프로젝트 | JIRA 코드가 적힌 프로젝트 |\n|---|---|---|---|---|\n' + K.map(function (c) { var o = C3[c]; return '| ' + [c, o.o, o.a, o.p, o.k].join(' | ') + ' |'; }).join('\n') + (K.some(function (c) { return !C3[c].k; }) ? '\n\n⚠️ ' + K.filter(function (c) { return !C3[c].k; }).join(', ') + ' 은(는) **개요에 JIRA 코드가 적힌 프로젝트가 없어 0건으로 나온 것**이라, 이슈가 정말 없다는 뜻이 아닙니다.' : '') + '\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🐢 왜 늦어지나 — 메일에 적힌 지연 이야기 + 막힌 일 + 열린 이슈
    window._qaDelayWhy = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var L = await mailsOf('delay', ns, 60, function (o) { var h = o.n + ' ' + o.c + ' ' + o.b; return /지연|늦어|늦게|미뤄|연기|딜레이|delay|차질|불가능|재제작|재시험|수급\s*(문제|불가|지연)|lead\s*time/i.test(h) ? 1 : 0; }), J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 500);
        return ns.slice(0, 3).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, A = L.filter(function (r) { return r.ps.indexOf(n) >= 0; }), I = J ? J.I.filter(function (i) { return J.own(i) === n; }) : [], B9 = v.blocked || []; return '🐢 **' + n + '** — 지금 단계 ' + (v.name ? nextTx(v) : '모름') + '\n\n**늦어진다는 말이 적힌 메일** 최근 60일 ' + A.length + '건' + (A.length ? '\n' + A.slice(0, 6).map(function (r) { return mline(r, r.b && !/^(없음|-)/.test(r.b) ? r.b : r.c); }).join('\n') : '') + '\n\n**막힌 일** ' + B9.length + '건' + (B9.length ? '\n' + B9.slice(0, 5).map(item).join('\n') : '') + '\n\n**안 닫힌 JIRA** ' + I.length + '건' + (I.length ? ' (오래된 것부터)\n' + I.slice(0, 5).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' · ' + (i.assignee || '-'); }).join('\n') : ''); }).join('\n\n---\n\n') + '\n\n앱에 늦어진 이유를 적는 칸은 없어, 관련 있어 보이는 것을 모았습니다. 이것이 실제 원인인지는 담당자 확인이 필요합니다.' + T0;
    };
    // 🤝 이번 주에 정해야 할 것 N가지 — 결정·요청 칸에서 마감이 가까운 순
    window._qaDecideNow = async function (q) {
        var d = await views(); if (!d) return null; var w = week(q), n = +(/(\d+)\s*(개|가지|건)/.exec(q) || [])[1] || (/세\s*(개|가지)/.test(q) ? 3 : /두\s*(개|가지)/.test(q) ? 2 : /다섯/.test(q) ? 5 : 10), L = [], sn = {}; d.V.forEach(function (v) { (v.decide || []).forEach(function (x) { if (!x.end || x.end < w[0] || x.end > w[1]) return; var k = String(x.name || x.title); if (sn[k]) { sn[k].p.push(v.name); return; } L.push(sn[k] = { x: x, p: [v.name], pm: v.pm }); }); }); L.sort(function (a, b) { var t = t00(); return (a.x.end < t) - (b.x.end < t) || a.x.end - b.x.end || b.p.length - a.p.length; });
        return '🤝 **' + w[2] + ' 마감인 결정·요청 ' + L.length + '건**' + (L.length > n ? ' 중 마감이 가까운 ' + n + '건' : '') + (L.length ? '\n\n' + L.slice(0, n).map(function (o, i) { return (i + 1) + '. **' + cut(o.x.name || o.x.title, 60) + '** — ' + o.p[0] + (o.p.length > 1 ? ' 외 ' + (o.p.length - 1) : '') + ' · 마감 ' + md(o.x.end) + ' · PM ' + (o.pm || '-') + (o.x.text ? '\n   - ' + cut(o.x.text, 130) : ''); }).join('\n') : '') + '\n\n간트 상태가 "결정·요청" 이거나 이슈 카드가 결정 대기인 것만 셌습니다. 무엇이 더 중요한지는 앱이 알 수 없어 마감 순서로 골랐습니다.' + T0;
    };
    // 🏭 부품 종류별로 실제 쓰는 제조사 — 저장된 BOM
    window._qaPartMakers = async function (q) {
        var KD = [['TSP·유리', /TSP|터치\s*(센서|패널)|글라스|유리/i, /^(TSP|GLASS|TOUCH)/i], ['패널', /패널|LCM/i, /^(LCM|PANEL|O\/?C\b|MODULE)/i], ['컨버터', /컨버터/i, /CONVERTER|KCB-/i], ['커넥터', /커넥터/i, /^CON/i], ['콘덴서', /콘덴서|MLCC/i, /^(MLCC|CAP)/i], ['필름·테이프', /테이프|필름/i, /^(TAPE|FILM)/i]], K = KD.filter(function (x) { return x[1].test(q); })[0], g = K && await window._qaSourcesFor('모든 프로젝트 업무'); if (!g || !g.srcs) return null; var M = {}, nb = 0;
        g.srcs.forEach(function (s) { var b = ((s.open ? window.tabData : s.td) || {}).bomByUnit || {}, any = false; Object.keys(b).forEach(function (u) { ((b[u] || {}).rows || []).forEach(function (r) { if (!r) return; any = true; if (!r.IDNRK || !K[2].test(String(r.OJTXP || ''))) return; var k = String(r.MFRPN || '').trim() || '제조사 안 적힘', o = M[k] = M[k] || { c: {}, p: {} }; o.c[r.IDNRK] = r.OJTXP; o.p[bare(s.file)] = 1; }); }); if (any) nb++; });
        var L = Object.keys(M).sort(function (a, b) { return Object.keys(M[b].p).length - Object.keys(M[a].p).length || Object.keys(M[b].c).length - Object.keys(M[a].c).length; });
        return '🏭 **' + K[0] + ' 제조사** — 저장된 BOM 에서 ' + L.filter(function (k) { return k !== '제조사 안 적힘'; }).length + '곳' + (L.length ? '\n\n| 제조사 | 자재 종류 | 프로젝트 | 자재 예 |\n|---|---|---|---|\n' + L.slice(0, 20).map(function (k) { var c = Object.keys(M[k].c), p = Object.keys(M[k].p); return '| ' + [k, c.length, p.slice(0, 3).join(', ') + (p.length > 3 ? ' 외 ' + (p.length - 3) : ''), c[0] + ' ' + cut(M[k].c[c[0]], 45)].map(cell).join(' | ') + ' |'; }).join('\n') : '') + '\n\nBOM 이 앱에 저장된 프로젝트 ' + nb + '개만 봤습니다(진행 중 ' + g.srcs.length + '개). 제조사와 실제로 사 오는 공급업체는 다를 수 있습니다.' + T0;
    };
    // 📨 메일을 가장 많이 보내는 공급사 — 보낸 주소의 도메인, 고객사·코텍 빼고
    window._qaSupTop = async function (q) {
        var w = /(이번|지난)\s*(주|달)|오늘/.test(q) ? week(q) : [t00() - 90 * DAY, t00() + DAY - 1, '최근 90일'], D3 = (window._projectIndexCache || {}).data, P8 = Array.isArray(D3) ? D3 : (D3 && D3.projects) || [], cu = {}; P8.forEach(function (e) { [String(e.customer || '').split('>')[0], bare(e.file_name).split(/[_\s]/)[0]].forEach(function (x) { x = String(x).toLowerCase().replace(/[^a-z0-9]/g, ''); if (x.length >= 3) cu[x] = 1; }); });
        var L = await mailsOf('suptop', null, 120, function (o) { var m = (/@([\w\-]+(?:\.[\w\-]+)+)/.exec(o.se) || [])[1]; if (!m || /kortek/i.test(m)) return false; var h = m.toLowerCase().split('.')[0].replace(/[^a-z0-9]/g, ''); return Object.keys(cu).some(function (c) { return h.indexOf(c) >= 0; }) ? false : /^(naver|gmail|daum|hanmail|nate|kakao|hotmail|outlook|yahoo|qq|163|126)\./i.test(m) ? ((/[\w.\-+]+@[\w.\-]+/.exec(o.se) || [m])[0]).toLowerCase() : m.toLowerCase(); }), G = {};
        L.filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }).forEach(function (r) { var x = G[r.k] = G[r.k] || { c: 0, who: {}, p: {}, t: 0, n: '' }; x.c++; x.who[r.se.replace(/\s*<.*$/, '').replace(/"/g, '').trim() || r.se] = 1; r.ps.forEach(function (p) { x.p[p] = 1; }); if (r.t > x.t) { x.t = r.t; x.n = r.n; } }); var K = Object.keys(G).sort(function (a, b) { return G[b].c - G[a].c; });
        return '📨 **메일을 가장 많이 보낸 공급사는 ' + (K[0] || '없습니다') + (K[0] ? ' (' + G[K[0]].c + '건)' : '') + '** — ' + w[2] + '\n\n| 회사(주소) | 건수 | 보낸 사람 | 프로젝트 | 마지막 |\n|---|---|---|---|---|\n' + K.slice(0, 12).map(function (k) { var x = G[k], p = Object.keys(x.p); return '| ' + [k, x.c, Object.keys(x.who).slice(0, 3).join(', '), p.slice(0, 2).join(', ') + (p.length > 2 ? ' 외 ' + (p.length - 2) : ''), md(x.t) + ' ' + cut(x.n, 35)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n간트에 들어온 메일만 셌고, 고객사와 코텍 주소는 뺐습니다. 인증 기관이나 협력사도 섞여 있습니다.' + T0;
    };
    // 🙋 메일의 할 일에 내 이름이 적힌 것
    window._qaMyTodoMail = async function (q) {
        await ident(); var me = person('') || {}, nm = me.name || (window.getActiveUserName && window.getActiveUserName()) || ''; if (!/^[가-힣]{2,4}$/.test(nm)) return null; var tp = /수량|숫자|금액|개수/.test(q) ? ['수량·숫자', /수량|숫자|금액|개수|\d+\s*(대|개|ea|set|pcs)/i] : /일정|날짜|납기/.test(q) ? ['일정', /일정|납기|날짜|언제/] : null, w = tp && !/(이번|지난|저번)\s*(주|달)|오늘|어제/.test(q) ? [t00() - 44 * DAY, t00() + DAY - 1, '최근 45일'] : week(q), L = (await mailsOf('mytodo:' + nm, null, 45, function (o) { return o.d.indexOf(nm) >= 0 && o.se.indexOf(nm) < 0 ? o.st || '-' : false; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1] && (!tp || tp[1].test(r.n + ' ' + r.d + ' ' + r.c)); }), S2 = {}; L.forEach(function (r) { var n = r.se.replace(/\s*<.*$/, '').replace(/"/g, '').trim() || r.se.replace(/[<>]/g, '').trim() || '보낸 사람 모름'; S2[n] = (S2[n] || 0) + 1; }); var op = L.filter(function (r) { return r.k !== '완료'; });
        return '🙋 **' + nm + ' 님에게 할 일이 적힌 메일**' + (tp ? ' 중 ' + tp[0] + ' 이야기' : '') + ' — ' + w[2] + ' ' + L.length + '건 (완료 표시 안 한 것 ' + op.length + ')' + (L.length ? '\n- 보낸 사람: ' + Object.keys(S2).sort(function (a, b) { return S2[b] - S2[a]; }).slice(0, 6).map(function (k) { return k + ' ' + S2[k]; }).join(' · ') + '\n\n' + op.slice(0, 15).map(function (r) { return mline(r, r.d); }).join('\n') + (op.length > 15 ? '\n- 외 ' + (op.length - 15) + '건' : '') : '') + '\n\n할 일은 AI 가 메일에서 뽑아 둔 글이라, 이름이 빠졌거나 직함만 적힌 메일은 안 나올 수 있습니다.' + T0;
    };
    // 🎌 쉬는 날에 걸린 단계 끝
    window._qaHolidayDue = async function (q) {
        var d = await views(); if (!d) return null; var w = /(이번|다음|지난)\s*(주|달)|\d\s*월/.test(q) ? week(q) : [t00(), t00() + 60 * DAY, '앞으로 두 달'], L = []; d.V.forEach(function (v) { (v.ms || []).forEach(function (m) { if (!m.end || m.end < w[0] || m.end > w[1]) return; var s = ymd(m.end + 36e5), c = window._dateDayCls(s); if (c !== 'date-day-wk' && c) L.push([m.end, '일월화수목금토'[new Date(m.end + 36e5).getDay()], v.name, m.name, v.pm]); }); }); L.sort(function (a, b) { return a[0] - b[0]; });
        return '🎌 **쉬는 날에 끝나는 단계** — ' + w[2] + ' ' + L.length + '건' + (L.length ? '\n\n| 날짜 | 프로젝트 | 단계 | PM |\n|---|---|---|---|\n' + L.slice(0, 25).map(function (x) { return '| ' + [md(x[0]) + '(' + x[1] + ')', x[2], x[3], x[4] || '-'].map(cell).join(' | ') + ' |'; }).join('\n') : '. 주말이나 공휴일에 끝나는 단계가 없습니다') + '\n\n프로젝트의 큰 단계만 봤습니다. 휴일은 앱의 공휴일과 캘린더에 등록한 휴일입니다.' + T0;
    };
    // 🚧 그 기간에 양산 들어가는데 남은 문제가 있는 프로젝트
    window._qaMpReady = async function (q) {
        var d = await views(); if (!d) return null; var w = week(q), J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 500), L = []; d.V.forEach(function (v) { var m = (v.ms || []).filter(function (x) { return /(^|[^A-Z])(MP|양산|MASS)([^A-Z]|$)/i.test(x.name) && x.at >= w[0] && x.at <= w[1]; })[0]; if (m) L.push({ v: v, m: m, j: J ? J.I.filter(function (i) { return J.own(i) === v.name; }) : [], b: v.blocked || [] }); }); L.sort(function (a, b) { return (b.j.length + b.b.length) - (a.j.length + a.b.length) || a.m.at - b.m.at; });
        return '🚧 **' + w[2] + ' 양산 단계가 시작되는 프로젝트 ' + L.length + '개**' + (L.length ? ' — 남은 문제가 많은 순\n\n' + L.slice(0, 10).map(function (x) { return '**' + x.v.name + '** — ' + x.m.name + ' ' + ymd(x.m.at + 36e5) + ' · PM ' + (x.v.pm || '-') + '\n- 열린 JIRA ' + x.j.length + '건' + ((x.v.keys || []).length ? '' : ' (JIRA 코드가 안 적혀 있어 못 셈)') + ' · 막힌 일 ' + x.b.length + '건' + (x.j.length ? '\n' + x.j.slice(0, 4).map(function (i) { return '  - ' + i.key + ' ' + cut(i.summary, 60) + ' · ' + (i.assignee || '-'); }).join('\n') : ''); }).join('\n\n') : '\n\n간트에 그 기간에 시작하는 양산 단계가 없습니다.') + '\n\n준비가 됐는지 적는 칸은 앱에 없어, 열린 이슈와 막힌 일로 대신 봤습니다.' + T0;
    };
    // 📇 고객 쪽에서 메일을 보내는 사람들
    window._qaCustPeople = async function (q) {
        var tk = (String(q).match(/[A-Za-z][A-Za-z0-9]{2,}/g) || []).map(function (x) { return x.toLowerCase(); }); if (!tk.length || !(custIn(q) || /lnw/i.test(q))) return null; var L = await mailsOf('cp:' + tk.join(), null, 180, function (o) { var e = (/[\w.\-+]+@([\w.\-]+)/.exec(o.se) || []); return e[1] && !/kortek/i.test(e[1]) && tk.some(function (t) { return e[1].toLowerCase().indexOf(t) >= 0; }) ? (o.se.replace(/\s*<.*$/, '').replace(/"/g, '').trim() || e[0]) + '|' + e[0].toLowerCase() : false; }), W = {};
        L.forEach(function (r) { var a = r.k.split('|'), x = W[a[1]] = W[a[1]] || { n: a[0], e: a[1], c: 0, t: 0, p: {}, s: '' }; x.c++; if (r.t > x.t) { x.t = r.t; x.s = r.n; } r.ps.forEach(function (p) { x.p[p] = 1; }); }); var K = Object.keys(W).map(function (k) { return W[k]; }).sort(function (a, b) { return b.c - a.c; }), nm = tk.join(' ').toUpperCase();
        return '📇 **' + nm + ' 쪽에서 메일을 보낸 사람** — 최근 180일 ' + K.length + '명' + (K.length ? '\n\n| 이름 | 메일 | 건수 | 마지막 | 프로젝트 | 마지막 이야기 |\n|---|---|---|---|---|---|\n' + K.slice(0, 15).map(function (x) { var p = Object.keys(x.p); return '| ' + [x.n, x.e, x.c, md(x.t), p.slice(0, 2).join(', ') + (p.length > 2 ? ' 외 ' + (p.length - 2) : ''), cut(x.s, 40)].map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n이 이름이 든 주소로 온 메일이 간트에 없습니다. 영업이나 우리 쪽을 거쳐 온 메일만 있는 것일 수 있습니다.') + '\n\n간트에 들어온 메일의 보낸 사람만 모은 것이라 직책이나 담당 구분은 알 수 없습니다.' + T0;
    };
    // ✅ 그 기간에 끝난(계획일이 지난) 단계
    window._qaStageDone = async function (q) {
        var d = await views(); if (!d) return null; var w = week(q), ns = projIn(q) ? await projNames(q, d.V) : null, e = Math.min(w[1], t00() + DAY - 1), L = []; d.V.forEach(function (v) { if (ns && ns.length && ns.indexOf(v.name) < 0) return; (v.ms || []).forEach(function (m) { if (m.end >= w[0] && m.end <= e) L.push([m.end, v.name, m.name, v.pm]); }); }); L.sort(function (a, b) { return b[0] - a[0]; });
        return '✅ **' + w[2] + ' 끝나기로 된 단계** — ' + L.length + '건 (오늘까지)' + (L.length ? '\n\n| 끝나는 날 | 프로젝트 | 단계 | PM |\n|---|---|---|---|\n' + L.slice(0, 30).map(function (x) { return '| ' + [md(x[0]), x[1], x[2], x[3] || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 30 ? '\n\n외 ' + (L.length - 30) + '건' : '') : '') + '\n\n간트의 단계 종료일이 지난 것입니다. 실제로 끝났다는 표시는 따로 없어 담당자에게 확인이 필요합니다.' + T0;
    };
    // 🪐 우리 팀 전체에서 가장 오래된 미해결 이슈
    window._qaJiraOldest = async function () {
        var J = await teamJira('AND resolution = Unresolved ORDER BY created ASC', 300); if (!J) return null; var L = J.I.filter(function (i) { return !i.resolution; }).sort(function (a, b) { return String(a.created) < String(b.created) ? -1 : 1; }); if (!L.length) return '🪐 우리 팀 프로젝트에 미해결 JIRA 이슈가 없습니다.'; var f = L[0], dy = function (i) { return Math.round((t00() - new Date(String(i.created).slice(0, 10) + 'T00:00:00')) / DAY); };
        return '🪐 **가장 오래된 미해결 이슈는 ' + f.key + ' 입니다** — ' + dy(f) + '일째, ' + cut(f.summary, 70) + ' (' + J.own(f) + ' · ' + (f.assignee || '담당 없음') + ')\n\n| 며칠째 | 이슈 | 제목 | 담당 | 프로젝트 |\n|---|---|---|---|---|\n' + L.slice(0, 10).map(function (i) { return '| ' + [dy(i), i.key, cut(i.summary, 50), i.assignee || '-', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\nJIRA 코드가 개요에 적힌 진행 중 프로젝트만 봤습니다. 미해결 ' + L.length + '건 중 오래된 10건입니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📈 작년보다 프로젝트가 늘었는지 — 시작한 해로 셈
    window._qaYearCount = async function () {
        var d = await views(); if (!d) return null; var Y = {}, no = 0; d.V.forEach(function (v) { var f = v.pg && v.pg.first; if (!f) { no++; return; } var y = new Date(f + 36e5).getFullYear(); Y[y] = (Y[y] || 0) + 1; }); var y0 = new Date().getFullYear(), a = Y[y0] || 0, b = Y[y0 - 1] || 0;
        return '📈 **올해 시작한 프로젝트 ' + a + '개, 작년 ' + b + '개** — ' + (a === b ? '같습니다' : Math.abs(a - b) + '개 ' + (a > b ? '많습니다' : '적습니다')) + '\n\n| 시작한 해 | 프로젝트 |\n|---|---|\n' + Object.keys(Y).sort().map(function (y) { return '| ' + y + ' | ' + Y[y] + ' |'; }).join('\n') + (no ? '\n\n시작일을 모르는 프로젝트 ' + no + '개는 뺐습니다.' : '') + '\n\n⚠️ 앱에 남아 있는 진행 중 프로젝트만 셌습니다. 작년에 시작해 이미 끝났거나 앱을 쓰기 전의 프로젝트는 빠져 있어, 실제 작년 수는 더 많을 수 있습니다.' + T0;
    };
    // 🔌 "K2 컨버터 어떤 거 써" — 주요자재 → 저장된 BOM
    window.QA_PART_USE = window.QA_PART_USE || [['컨버터', /컨버터|converter/i, /^CONV/i, /CONVERTER|\bCONV\b|KCB-/i], ['AD 보드', /A\/?D\s*(보드|BD|board)|스케일러/i, /^AD\s*B/i, /AD\s*B\/?D|SCALER/i], ['터치 컨트롤러', /터치\s*(컨트롤러|보드|ic)/i, /^TOUCH/i, /TOUCH\s*(CTRL|CONTROLLER|B\/?D)/i]];
    window._qaPartUse = async function (q) {
        var K = window.QA_PART_USE.filter(function (x) { return x[1].test(q); })[0], d = await views(), ns = d ? await projNames(q, d.V) : []; if (!K || !ns.length) return null; var g = await window._qaSourcesFor(q), B7 = await bomRows(q, ns, function (r) { return K[3].test(r.OJTXP || ''); });
        return '🔌 **' + K[0] + '**\n\n' + ns.slice(0, 5).map(function (n) { var s = (g && g.srcs || []).filter(function (x) { return bare(x.file) === n; })[0], td = (s && (s.open ? window.tabData : s.td)) || {}, A = []; (td.projectModels || []).forEach(function (m) { (m.materials || []).forEach(function (x) { if (K[2].test(x.category || '') && (x.description || x.ktkPn)) A.push('- 주요자재' + (m.unitId ? ' ' + m.unitId : '') + ': ' + [x.ktkPn, x.description].filter(Boolean).join(' · ')); }); }); B7.filter(function (r) { return r.n === n; }).slice(0, 5).forEach(function (r) { A.push('- BOM ' + r.u.join(', ') + ': ' + r.c + ' ' + cut(r.d, 80)); }); return '**' + n + '**\n' + (A.length ? A.join('\n') : '- 주요자재와 저장된 BOM 에 적혀 있지 않습니다'); }).join('\n\n') + T0;
    };
    // ⚖️ 누구 책임인가 — JIRA 에 그 칸이 없다는 것을 먼저 말하고, 담당 쪽으로 나눠 보여 준다
    window._qaFaultWhose = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], J = ns.length ? await teamJira('ORDER BY created DESC', 500) : null; if (!J) return null; var L = J.I.filter(function (i) { return ns.indexOf(J.own(i)) >= 0; }), G = {}; if (!L.length) return '⚖️ **' + ns.join(' · ') + '** — 이 프로젝트의 JIRA 이슈를 찾지 못했습니다.\n\n' + (ns.some(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0]; return v && (v.keys || []).length; }) ? 'JIRA 코드는 등록돼 있지만 이슈가 없습니다.' : '개요의 모델 카드에 **JIRA 코드** 가 비어 있어 어느 이슈가 이 프로젝트 것인지 알 수 없습니다. 코드를 적어 두면 바로 나옵니다.') + '\n\nJIRA 에는 누구 잘못인지 적는 칸도 따로 없습니다.\n\n_(AI 호출 0회)_'; L.forEach(function (i) { var c = [].concat(i.components || []).map(function (x) { return x && x.name || x; }).filter(Boolean).join('·') || '구분 없음'; (G[c] = G[c] || []).push(i); });
        return '⚖️ **' + ns.join(' · ') + ' 이슈의 책임 구분**\n\nJIRA 에는 누구 잘못인지 적는 칸이 없어 그것만 골라낼 수는 없습니다. 대신 이슈 ' + L.length + '건을 맡은 분야로 나눴습니다.' + Object.keys(G).sort(function (a, b) { return G[b].length - G[a].length; }).map(function (c) { return '\n\n**' + c + '** ' + G[c].length + '건 (열린 것 ' + G[c].filter(function (i) { return !i.resolution; }).length + ')\n' + G[c].slice(0, 6).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 65) + ' — ' + (i.resolution ? '해결: ' + (i.resolution.name || i.resolution) : '열림') + ' · ' + (i.assignee || '-'); }).join('\n'); }).join('') + '\n\n원인은 각 이슈의 댓글에 적혀 있습니다. 이슈 번호로 물으면 댓글까지 보여 드립니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // ⚠️ 한 사람(또는 나)의 프로젝트를 위험한 순서로 / 보고할 것 모으기
    function riskRows(V) { var O = { red: 0, yellow: 1 }; return V.slice().sort(function (a, b) { var x = O[a.lamp] === undefined ? 2 : O[a.lamp], y = O[b.lamp] === undefined ? 2 : O[b.lamp]; return x - y || (b.blocked || []).length - (a.blocked || []).length || (b.late || []).length - (a.late || []).length; }); }
    window._qaPersonRisk = async function (q) {
        var n = namesIn(q)[0], d = await views(); if (!n || !d) return null; var A = riskRows(d.V.filter(function (v) { return String(v.pm || '').indexOf(n) >= 0; })); if (!A.length) return '⚠️ **' + n + '** 님이 PM 인 진행 중 프로젝트가 없습니다.' + T0; var R = A.filter(function (v) { return v.lamp === 'red' || v.lamp === 'yellow'; });
        return '⚠️ **' + n + ' 님 프로젝트 ' + A.length + '개 중 살펴볼 것 ' + R.length + '개** — 위험한 순서' + (R.length ? '\n\n| 상태 | 프로젝트 | 지금·다음 단계 | 막힘 | 결정 | 지연 |\n|---|---|---|---|---|---|\n' + R.map(function (v) { return '| ' + [EM[v.lamp] + ' ' + NM[v.lamp], v.name, nextTx(v), (v.blocked || []).length, (v.decide || []).length, (v.late || []).length].map(cell).join(' | ') + ' |'; }).join('\n') : '') + R.filter(function (v) { return (v.blocked || []).length; }).slice(0, 4).map(function (v) { return '\n\n**' + v.name + ' 막힌 일**\n' + v.blocked.slice(0, 3).map(function (x) { return '- ' + cut(x.name || x.title, 50) + (x.text ? ' — ' + cut(x.text, 110) : ''); }).join('\n'); }).join('') + T0;
    };
    window._qaReportPrep = async function (q) {
        var d = await views(), me = nameSet(person('내')); if (!d) return null; var A = riskRows(d.V.filter(function (v) { return String(v.pm || '').split(/[,\/\s]+/).some(function (n) { return me[n]; }); })); if (!A.length) return null; var ns = A.map(function (v) { return v.name; }), N = await mailsOf('rprep', ns, 5, function () { return 1; }), B = [], D2 = []; A.forEach(function (v) { (v.blocked || []).forEach(function (x) { B.push([v.name, x]); }); (v.decide || []).forEach(function (x) { D2.push([v.name, x]); }); });
        var ln = function (x) { return '- **' + cut(x[1].name || x[1].title, 48) + '** — ' + x[0] + (x[1].text ? ': ' + cut(x[1].text, 110) : ''); };
        return '🗒 **보고할 거리** — 내가 PM 인 프로젝트 ' + A.length + '개\n\n**1. 상태**\n' + A.map(function (v) { return '- ' + EM[v.lamp] + ' ' + v.name + ' · ' + nextTx(v); }).join('\n') + '\n\n**2. 막힌 일** ' + B.length + '건' + (B.length ? '\n' + B.slice(0, 6).map(ln).join('\n') : '') + '\n\n**3. 팀장님이 정해 주실 만한 것** ' + D2.length + '건' + (D2.length ? '\n' + D2.slice(0, 6).map(ln).join('\n') : '') + '\n\n**4. 최근 5일 새 소식** ' + N.length + '건' + (N.length ? '\n' + N.slice(0, 8).map(function (r) { return mline(r, r.c); }).join('\n') : '') + '\n\n모아 놓은 재료입니다. 꼭 말할 것만 골라 쓰시면 됩니다.' + T0;
    };
    // 📭 그 프로젝트에 왜 메일이 없나
    window._qaNoMailWhy = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var o = []; for (var i = 0; i < Math.min(ns.length, 3); i++) { var n = ns[i], v = d.V.filter(function (x) { return x.name === n; })[0] || {}, m = v.meta || {}, K = String(m.메일키워드 || '').split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean), own = await mailsOf('nm:own', [n], 365, function () { return 1; }), T = K.concat(String(n).split(/[_\s]+/)).filter(function (x) { return x.length >= 5 && !/^\d/.test(x); }).map(function (x) { return x.toLowerCase(); }), oth = T.length ? (await mailsOf('nm:oth:' + n, null, 180, function (r) { var h = (r.n + ' ' + r.c + ' ' + r.sj).toLowerCase(); return T.some(function (t) { return h.indexOf(t) >= 0; }); })).filter(function (r) { return r.ps.indexOf(n) < 0; }) : [];
            var P3 = {}; oth.forEach(function (r) { P3[r.ps[0]] = (P3[r.ps[0]] || 0) + 1; }); o.push('**' + n + '** — 이 프로젝트에 들어온 메일 업무(최근 1년) ' + own.length + '건\n- 등록된 메일 키워드: ' + (K.length ? K.join(', ') : '**없음** — 개요의 메일 키워드를 채우면 자동 배분에 걸립니다') + '\n- 이름이나 키워드가 나오는데 다른 프로젝트로 간 메일: ' + oth.length + '건' + (oth.length ? ' (' + Object.keys(P3).sort(function (a, b) { return P3[b] - P3[a]; }).slice(0, 4).map(function (p) { return p + ' ' + P3[p]; }).join(' · ') + ')\n' + oth.slice(0, 4).map(function (r) { return mline(r); }).join('\n') : ' — 그래서 배분이 잘못된 것보다 오간 메일 자체가 없었을 가능성이 큽니다')); }
        return '📭 **메일이 왜 없는지 확인한 것**\n\n' + o.join('\n\n') + T0;
    };
    // 🤫 JIRA 움직임이 적은 프로젝트
    window._qaJiraQuiet = async function (q) {
        var J = await teamJira('ORDER BY updated DESC', 500); if (!J) return null; var M = {}, d = await views(), noK = d.V.filter(function (v) { return !(v.keys || []).length; }).length; d.V.forEach(function (v) { if ((v.keys || []).length) M[v.name] = { n: 0, o: 0, r: 0, u: '' }; }); J.I.forEach(function (i) { var m = M[J.own(i)]; if (!m) return; m.n++; if (!i.resolution) m.o++; if (Date.parse(String(i.created).slice(0, 10)) > t00() - 30 * DAY) m.r++; var u = String(i.updated || '').slice(0, 10); if (u > m.u) m.u = u; });
        var K = Object.keys(M).sort(function (a, b) { return M[a].r - M[b].r || (M[a].u < M[b].u ? -1 : 1); });
        return '🤫 **JIRA 가 조용한 프로젝트** — 최근 30일에 새로 생긴 이슈가 적고 마지막 움직임이 오래된 순서\n\n| 프로젝트 | 30일 새 이슈 | 열린 것 | 전체 | 마지막 움직임 |\n|---|---|---|---|---|\n' + K.slice(0, 12).map(function (k) { var m = M[k]; return '| ' + [k, m.r, m.o, m.n, m.u || '이슈 없음'].join(' | ') + ' |'; }).join('\n') + '\n\nJIRA 코드가 개요에 적힌 프로젝트만 봤습니다' + (noK ? '(코드가 없는 프로젝트 ' + noK + '개는 빠졌습니다)' : '') + '.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🙋 한 사람이 올린 이슈 / 두 사람의 담당 이슈 견주기
    function namesIn(q) { return roster().concat((window.tabData || {}).addressBook || []).map(function (r) { return r && r.name; }).filter(function (n, i, a) { return n && n.length >= 3 && a.indexOf(n) === i && String(q).indexOf(n) >= 0; }); }
    window._qaJiraBy = async function (q) {
        var J = await teamJira('ORDER BY created DESC', 500), N = namesIn(q); if (!J || !N.length) return null;
        if (N.length >= 2) { var R = N.slice(0, 3).map(function (n) { var A = J.I.filter(function (i) { return String(i.assignee || '').indexOf(n) >= 0; }), P2 = {}; A.forEach(function (i) { P2[J.own(i)] = (P2[J.own(i)] || 0) + 1; }); return [n, A.length, A.filter(function (i) { return !i.resolution; }).length, Object.keys(P2).sort(function (a, b) { return P2[b] - P2[a]; }).slice(0, 3).map(function (p) { return p + ' ' + P2[p]; }).join(' · ')]; }).sort(function (a, b) { return b[2] - a[2]; }); return '⚖️ **담당 이슈는 ' + (R[0][2] === R[1][2] ? '열린 것 수가 같습니다' : R[0][0] + ' 님이 더 많습니다(열린 것 기준)') + '**\n\n| 담당 | 전체 | 열린 것 | 많은 프로젝트 |\n|---|---|---|---|\n' + R.map(function (x) { return '| ' + x.join(' | ') + ' |'; }).join('\n') + '\n\n우리 팀 진행 중 프로젝트의 JIRA 만 셌습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_'; }
        var A = J.I.filter(function (i) { return String(i.reporter || '').indexOf(N[0]) >= 0; }), O = A.filter(function (i) { return !i.resolution; }), open = /열린|안\s*(닫|끝)|미해결|남은|아직/.test(q), L = open ? O : A;
        return '🙋 **' + N[0] + ' 님이 올린 이슈**' + (open ? ' 중 아직 열린 것' : '') + ' — ' + L.length + '건 (전체 ' + A.length + '건)' + (L.length ? '\n\n| 만든 날 | 이슈 | 제목 | 담당 | 프로젝트 |\n|---|---|---|---|---|\n' + L.slice(0, 20).map(function (i) { return '| ' + [String(i.created).slice(0, 10), i.key, cut(i.summary, 55), i.assignee || '-', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 20 ? '\n\n외 ' + (L.length - 20) + '건' : '') : '') + '\n\n우리 팀 진행 중 프로젝트의 JIRA 만 봤습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📨 그 회사·사람에게 요청했는데 답이 없는 것
    window._qaNoReplyFrom = async function (q) {
        if (!window._workReqCollect) return null; var t = (String(q).match(/[A-Za-z][A-Za-z0-9&]{1,}/g) || [])[0] || namesIn(q)[0]; if (!t) return null; var C = await window._workReqCollect('team'), L = []; ['cust', 'sup', 'dept'].forEach(function (k) { C[k].out.forEach(function (x) { if (!x.done && x.who.toLowerCase().indexOf(t.toLowerCase()) >= 0) L.push(x); }); }); L.sort(function (a, b) { return b.t - a.t; });
        return '📨 **' + t + ' 에 보낸 요청 중 답이 안 온 것** — 우리 팀이 보낸 것, 최근 30일 ' + L.length + '건' + (L.length ? '\n\n| 날짜 | 업무 | 받은 사람 | 프로젝트 |\n|---|---|---|---|\n' + L.slice(0, 15).map(function (x) { return '| ' + [md(x.t), cut(x.name, 45), cut(x.who, 45), cut(x.project, 45)].map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n받는 사람이 그 회사 주소인 요청 메일 중 답이 없는 것은 없습니다.') + '\n\n받는 사람 주소로 골랐습니다. 같은 제목으로 온 메일이 있으면 답한 것으로 봅니다.' + T0;
    };
    // 🏭 VINA 생산 계획 이야기
    window._qaVinaPlan = async function (q) {
        var L = await mailsOf('vp', null, 21, function (o) { var h = o.n + ' ' + o.c + ' ' + o.d; return /vina|비나|법인/i.test(h + o.sj) && /생산\s*(일정|계획|예정|진행)|양산|NPI|조립\s*(일정|예정)/i.test(h); });
        return '🏭 **VINA 생산 일정 이야기** — 최근 3주 메일 ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, r.c); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '') + '\n\n생산 계획표는 앱에 없습니다. 주별로 무엇을 만드는지는 메일에 적힌 날짜로 확인해 주세요.' + T0;
    };
    // 💹 M.C 에서 앞 리비전보다 비싸진 부품
    window._qaMcUp = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], g = await window._qaSourcesFor(ns.length ? q : '모든 프로젝트 업무'), num = function (v) { return parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')) || 0; }, O = [];
        (g && g.srcs || []).forEach(function (s) { if (ns.length && ns.indexOf(bare(s.file)) < 0) return; var td = (s.open ? window.tabData : s.td) || {}, U = Object.assign({}, td.mcRevisionsByUnit || { '': td.mcRevisions || {} }); if (s.open && window.mcActiveUnit && td.mcRevisions) U[window.mcActiveUnit] = td.mcRevisions; Object.keys(U).forEach(function (u) { var RV = U[u] || {}, sum = function (A) { return (A || []).reduce(function (a, r) { return a + (r && !/TOTAL/i.test(r.type || '') ? num(r.mpCost) : 0); }, 0); }, K = Object.keys(RV).filter(function (k) { return sum(RV[k]) > 0; }).sort(function (a, b) { return num(a) - num(b); }); if (K.length < 2) return; var a = K[K.length - 2], b = K[K.length - 1], idx = function (A) { var M = {}, lt = ''; (A || []).forEach(function (r) { if (!r) return; if (r.type) lt = String(r.type).trim(); if (/TOTAL/i.test(lt)) return; var k = lt + ' ▸ ' + (String(r.item || '').trim() || '(이름 안 적힌 줄 합계)'); if (num(r.mpCost)) M[k] = (M[k] || 0) + num(r.mpCost); }); return M; }, A = idx(RV[a]), B2 = idx(RV[b]); Object.keys(B2).forEach(function (k) { if (A[k] && B2[k] > A[k] + 0.004) O.push([bare(s.file) + (u ? ' ' + u : ''), k, A[k], B2[k], a + '→' + b]); }); }); });
        O.sort(function (x, y) { return (y[3] - y[2]) - (x[3] - x[2]); });
        return '💹 **M.C 에서 앞 리비전보다 비싸진 부품** — ' + O.length + '개' + (O.length ? '\n\n| 프로젝트 · 모델 | 부품 | 앞 | 지금 | 차이 | 리비전 |\n|---|---|---|---|---|---|\n' + O.slice(0, 20).map(function (x) { return '| ' + [cut(x[0], 40), cut(x[1], 45), '$' + x[2].toFixed(2), '$' + x[3].toFixed(2), '+$' + (x[3] - x[2]).toFixed(2), x[4]].map(cell).join(' | ') + ' |'; }).join('\n') + (O.length > 20 ? '\n\n외 ' + (O.length - 20) + '개' : '') : '\n\n금액이 적힌 리비전이 둘 이상인 모델에서 오른 부품이 없습니다.') + '\n\n모델마다 가장 최근 두 리비전의 MP 원가를 같은 이름끼리 견줬습니다. 이름이 비어 있는 줄은 한데 더해서, 부품이 새로 늘어난 것도 오른 것처럼 보일 수 있습니다.' + T0;
    };
    // 💤 오래 안 움직인 것 — 프로젝트와 JIRA
    window._qaStale = async function (q) {
        var d = await views(); if (!d) return null; var s = await scan('qa:stale', function (c) { var t = 0; (c.rows || []).forEach(function (r) { if (r && r._mailRaw) t = Math.max(t, mailTs(r, c.ci)); }); return { project: bare(c.project), t: t }; }), P2 = s.list.filter(function (x) { return x.t < t00() - 30 * DAY; }).sort(function (a, b) { return a.t - b.t; }), J = await teamJira('AND resolution = Unresolved AND updated <= -30d ORDER BY updated ASC', 60), pm = {}; d.V.forEach(function (v) { pm[v.name] = v.pm; });
        return '💤 **한 달 넘게 안 움직인 것**\n\n**새 메일이 없는 프로젝트** ' + P2.length + '개' + (P2.length ? '\n' + P2.slice(0, 12).map(function (x) { return '- **' + x.project + '** — 마지막 메일 ' + (x.t ? ymd(x.t) + ' (' + Math.round((t00() - x.t) / DAY) + '일 전)' : '없음') + ' · PM ' + (pm[x.project] || '-'); }).join('\n') + (P2.length > 12 ? '\n- 외 ' + (P2.length - 12) + '개' : '') : '') + '\n\n**손대지 않은 열린 JIRA** ' + (J ? J.I.length + '건' + (J.I.length ? '\n' + J.I.slice(0, 10).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 55) + ' — 마지막 ' + String(i.updated || '').slice(0, 10) + ' · 담당 ' + (i.assignee || '-') + ' · ' + J.own(i); }).join('\n') + (J.I.length > 10 ? '\n- 외 ' + (J.I.length - 10) + '건' : '') : '') : '— 읽지 못했습니다') + T0;
    };
    // 🙋 이슈를 많이 올린 사람
    window._qaJiraReporter = async function (q) {
        var J = await teamJira('AND created >= -90d ORDER BY created DESC', 400); if (!J) return null; var R = {}; J.I.forEach(function (i) { var k = i.reporter || '(안 적힘)'; (R[k] = R[k] || []).push(i); }); var K = Object.keys(R).sort(function (a, b) { return R[b].length - R[a].length; });
        return '🙋 **JIRA 이슈를 많이 올린 사람** — 우리 팀 프로젝트, 최근 90일 ' + J.I.length + '건' + (K.length ? '\n\n| 순위 | 올린 사람 | 이슈 | 아직 열린 것 | 많이 올린 프로젝트 |\n|---|---|---|---|---|\n' + K.slice(0, 10).map(function (k, n) { var P2 = {}; R[k].forEach(function (i) { var p = J.own(i); P2[p] = (P2[p] || 0) + 1; }); return '| ' + [n + 1, k, R[k].length, R[k].filter(function (i) { return !i.resolution; }).length, Object.keys(P2).sort(function (a, b) { return P2[b] - P2[a]; }).slice(0, 2).map(function (p) { return p + ' ' + P2[p]; }).join(' · ')].join(' | ') + ' |'; }).join('\n') : '') + '\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🤝 그 사람 일을 같이 아는 사람 — 같은 프로젝트 업무의 할 일에 같이 나온 사람
    window._qaBackup = async function (q) {
        var p = person(q); if (!p || !p.name) return null; var n0 = p.name, L = await mailsOf('bk:' + n0, null, 60, function (o) { return (o.d + ' ' + o.w + ' ' + o.c).indexOf(n0) >= 0; }), N = {}, PJ = {}; L.forEach(function (r) { r.ps.forEach(function (x) { PJ[x] = (PJ[x] || 0) + 1; }); (String(r.d + ' ' + r.c).match(/[가-힣]{2,4}(?=\s*(책임|매니저|팀장|이사|과장|대리))/g) || []).concat(String(r.w || '').split(/[,.\/\s]+/)).filter(function (x, i, a) { return x && x.length >= 2 && x !== n0 && a.indexOf(x) === i && !/담당|관련|각|해당|수신/.test(x); }).forEach(function (x) { var o = N[x] = N[x] || { n: 0, p: {} }; o.n++; r.ps.forEach(function (y) { o.p[y] = 1; }); }); });
        var B2 = (window.tabData || {}).addressBook || [], dp = function (n) { var a = B2.filter(function (x) { return x.name === n; })[0]; return a && a.dept ? a.dept : ''; }, K = Object.keys(N).filter(function (k) { return dp(k); }).sort(function (a, b) { return N[b].n - N[a].n; }).slice(0, 8), top = Object.keys(PJ).sort(function (a, b) { return PJ[b] - PJ[a]; }).slice(0, 4); if (!L.length) return null;
        return '🤝 **' + n0 + '** 님 일을 같이 알 만한 사람 — 최근 60일 메일 업무 ' + L.length + '건에서 같이 나온 순서\n- 맡은 일이 많은 프로젝트: ' + top.map(function (k) { return k + ' ' + PJ[k]; }).join(' · ') + '\n\n| 이름 | 부서 | 같이 나온 업무 | 겹치는 프로젝트 |\n|---|---|---|---|\n' + K.map(function (k) { return '| ' + [k, dp(k), N[k].n, Object.keys(N[k].p).length].join(' | ') + ' |'; }).join('\n') + '\n\n정해진 대리자가 앱에 적혀 있는 것은 아닙니다.' + T0;
    };
    // 📦 그 기간에 나간 샘플 — 모든 프로젝트의 출고 이력
    window._qaSampleMonth = async function (q) {
        var n0 = new Date(), w = /지난\s*달/.test(q) ? [+new Date(n0.getFullYear(), n0.getMonth() - 1, 1), +new Date(n0.getFullYear(), n0.getMonth(), 1) - 1, '지난달'] : week(q), g = await window._qaSourcesFor('모든 프로젝트 업무'), R = [], sum = 0, fut = 0, none = 0, a = ymd(w[0]), b = ymd(w[1]), td0 = ymd(t00());
        (g && g.srcs || []).forEach(function (s) { var D = (s.td || (s.open ? window.tabData : null) || {}).documents || {}, K = Object.keys(D).filter(function (k) { return /^proto-req(#|$)/.test(k); }), U = K.filter(function (k) { return k.indexOf('#') > 0; }); (U.length ? U : K).forEach(function (k) { (D[k].history || []).forEach(function (h) { var dt = String(h.date || '').slice(0, 10); if (!dt || dt < a || dt > b) return; var n = parseInt(h.qty, 10); if (dt > td0) fut++; else if (n) sum += n; else none++; R.push([dt + (dt > td0 ? ' (예정)' : ''), bare(s.file), k.split('#')[1] || '-', (h.stage || '-') + (h.seq ? ' ' + h.seq + '차' : ''), h.qty || '안 적힘']); }); }); }); R.sort();
        var L = (await mailsOf('smp', null, 62, function (o) { var h = o.n + ' ' + o.c, m = /\d+\s*(대|세트|sets?|ea|pcs|개)/i.exec(h); return m && /샘플|sample|proto/i.test(h) && /출고|발송|출하|shipp/i.test(h) && !/입고\s*요청|견적|예정/.test(h) ? m[0] : false; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; });
        return '📦 **' + w[2] + '(' + md(w[0]) + '~' + md(w[1]) + ') 나간 샘플** — 출고 이력 기준 **' + sum + '대**' + (none ? ' + 수량 안 적힌 것 ' + none + '줄' : '') + (fut ? ' · 아직 예정 ' + fut + '줄' : '') + (R.length ? '\n\n| 출고일 | 프로젝트 | 모델 | 단계 | 수량 |\n|---|---|---|---|---|\n' + R.map(function (x) { return '| ' + x.join(' | ') + ' |'; }).join('\n') : '\n\n그 기간의 샘플 출고 이력이 적힌 프로젝트가 없습니다.') + (L.length ? '\n\n**메일에 출고 수량이 적힌 것** ' + L.length + '건 (위 수량에 더하지 않았습니다)\n' + L.slice(0, 8).map(function (r) { return mline(r, '"' + r.k + '" · ' + r.c); }).join('\n') : '') + '\n\n출고 이력은 문서의 Sample Report 맨 위 표에 적습니다.' + T0;
    };
    // 📅 일정이 바뀌었다고 적힌 것
    window._qaSchedMoved = async function (q) {
        var w = /주|달|오늘/.test(q) ? week(q) : [t00() - 13 * DAY, t00() + DAY - 1, '최근 2주'], d = await views(), ns = d ? await projNames(q, d.V) : [], vn = /vina|비나/i.test(q), L = (await mailsOf('mv', ns.length ? ns : null, 45, function (o) { var h = o.n + ' ' + o.c + ' ' + o.b, m = /(일정|납기|출고일|출하일?|생산|입고|선적|양산|계획)\S*\s*\S{0,10}\s*(변경|조정|연기|지연|앞당|당겨|미뤄|늦어|밀려|홀딩|중단|재조정)/.exec(h); return m && (!vn || /vina|비나|법인/i.test(h + o.d + o.sj)) ? m[0] : false; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; });
        return '📅 **' + w[2] + '(' + md(w[0]) + '~' + md(Math.min(w[1], t00())) + ') ' + (vn ? 'VINA ' : '') + '일정이 바뀌었다고 적힌 것**' + (ns.length ? ' — ' + ns.join(', ') : '') + ' ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, '"' + r.k + '" · ' + r.c); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '\n\n없습니다.') + '\n\n바꿔 달라고 요청한 단계인 것도 섞여 있습니다.' + T0;
    };
    var pmark = function (o, re) { var m = re.exec(o.b) || re.exec(o.n) || re.exec(o.c); return m ? m[0] : false; };
    function mineRow(r, me) { return String(r.w || '').split(/[,.\/\s]+/).some(function (n) { return me[n]; }) || Object.keys(me).some(function (n) { return n.length > 2 && r.d.indexOf(n) >= 0; }); }
    // 🏭 패널 업체별로 문제라고 적힌 것(업체 이름은 데이터)
    window.QA_PANEL_MAKERS = window.QA_PANEL_MAKERS || [['BOE', /\bBOE\b/i], ['CSOT', /\bCSOT\b/i], ['AUO', /\bAUO\b/i], ['INNOLUX', /\b(INX|INNOLUX|CMI)\b/i], ['LGD', /\bLGD\b|LG\s*디스플레이/i], ['SDC', /\bSDC\b|삼성\s*디스플레이/i], ['TIANMA', /TIANMA/i], ['HKC', /\bHKC\b/i]];
    window._qaMakerIssue = async function (q) {
        var L = await mailsOf('maker', null, 60, function (o) { if (!o.b) return false; var h = o.n + ' ' + o.c + ' ' + o.b, m = window.QA_PANEL_MAKERS.filter(function (x) { return x[1].test(h); }).map(function (x) { return x[0]; }); return m.length ? m.join(',') : false; }), M = {}; L.forEach(function (r) { r.k.split(',').forEach(function (k) { (M[k] = M[k] || []).push(r); }); }); var K = Object.keys(M).sort(function (a, b) { return M[b].length - M[a].length; });
        return '🏭 **패널 업체별로 문제라고 적힌 것** — 최근 60일 메일' + (K.length ? '\n\n' + K.map(function (k) { return '**' + k + '** ' + M[k].length + '건\n' + M[k].slice(0, 4).map(function (r) { return mline(r, r.b); }).join('\n') + (M[k].length > 4 ? '\n- 외 ' + (M[k].length - 4) + '건' : ''); }).join('\n\n') : '\n\n없습니다.') + '\n\n업체 이름과 문제가 같이 적힌 메일을 모은 것이라, 그 업체 잘못이라는 뜻은 아닙니다.' + T0;
    };
    // 🇻🇳 VINA(베트남 법인, kortek.vn)에서 온 질문·요청
    window._qaVinaAsk = async function (q) {
        var L = await mailsOf('vina', null, 30, function (o) { return /@kortek\.(com\.)?vn/i.test(o.se) && /요청|문의|확인|회신|가능|여부|필요|부탁/.test(o.n + o.c + o.d) && o.st !== '완료'; }), W = {}; L.forEach(function (r) { var n = r.se.replace(/\s*<.*$/, '').replace(/"/g, '').trim() || r.se; W[n] = (W[n] || 0) + 1; });
        return '🇻🇳 **VINA 에서 온 질문·요청** — 최근 30일 ' + L.length + '건' + (L.length ? '\n- 보낸 사람: ' + Object.keys(W).sort(function (a, b) { return W[b] - W[a]; }).slice(0, 6).map(function (k) { return k + ' ' + W[k]; }).join(' · ') + '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, r.d || r.c); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '\n\nkortek.vn 주소로 온 메일 업무가 없습니다.') + '\n\n이미 답한 것도 섞여 있습니다.' + T0;
    };
    // 🔁 다시 물어보거나 재촉한 메일
    window._qaRepeatAsk = async function (q) {
        var me = nameSet(person('내')), mine = /(내가|나한테|나에게|내게|내)\s/.test(q), L = (await mailsOf('rep', null, 45, function (o) { var m = /재차|재요청|재문의|재확인\s*요청|다시\s*(한\s*번|요청|문의|확인|전달해)|리마인드|remind|독촉|회신이?\s*(없|안)|미회신|2nd\s*request|follow(ing)?[\s-]*up/i.exec(o.n + ' ' + o.c + ' ' + o.sj); return m && o.st !== '완료' ? m[0] : false; })).filter(function (r) { return !mine || mineRow(r, me); });
        return '🔁 **다시 묻거나 재촉한 메일**' + (mine ? ' (나와 관련된 것)' : '') + ' — 최근 45일 ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 14).map(function (r) { return mline(r, '"' + r.k + '" · ' + r.c); }).join('\n') + (L.length > 14 ? '\n- 외 ' + (L.length - 14) + '건' : '') : '') + '\n\n리마인드·재요청·회신 없음 같은 말이 적힌 것입니다.' + T0;
    };
    // 👤 담당이 안 적힌 일
    window._qaNoOwner = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], L = await mailsOf('noown', ns.length ? ns : null, 30, function (o) { return !o.w && o.st !== '완료' && o.d && !/참고|참조|추가\s*조치\s*사항\s*없음|예정\.?$/.test(o.d) && !/[가-힣]{2,4}\s*(책임|매니저|팀장|이사|과장|대리|파트장)|[A-Z][a-z]+\s*(은|는|이|가)\s/.test(o.d); }), P2 = {}; L.forEach(function (r) { r.ps.forEach(function (p) { P2[p] = (P2[p] || 0) + 1; }); });
        return '👤 **맡은 사람이 안 적힌 할 일** — 최근 30일 메일 업무 ' + L.length + '건' + (ns.length ? ' (' + ns.join(', ') + ')' : '') + (L.length ? '\n- 프로젝트: ' + Object.keys(P2).sort(function (a, b) { return P2[b] - P2[a]; }).slice(0, 6).map(function (k) { return k + ' ' + P2[k]; }).join(' · ') + '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, r.d); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '') + '\n\n업무의 담당 칸이 비어 있고 할 일에도 이름이 없는 것만 골랐습니다.' + T0;
    };
    // 📊 지난주와 이번 주
    window._qaWeekCompare = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (ns.length > 3) return null; var dw = (new Date().getDay() + 6) % 7, a = t00() - dw * DAY, b = a - 7 * DAY, L = await mailsOf('wk', ns.length ? ns : null, 15, function (o) { return o.b ? 'b' : true; }), cur = L.filter(function (r) { return r.t >= a; }), prv = L.filter(function (r) { return r.t >= b && r.t < a; }), same = prv.filter(function (r) { return r.t < b + (dw + 1) * DAY; }), bd = function (A) { return A.filter(function (r) { return r.k === 'b'; }); };
        return '📊 **' + (ns.length ? ns.join(' · ') : '진행 중 프로젝트 전체') + ' — 지난주와 이번 주**\n\n| | 지난주(' + md(b) + '~' + md(a - DAY) + ') | 그중 같은 요일까지 | 이번 주(' + md(a) + '~오늘) |\n|---|---|---|---|\n| 메일 업무 | ' + [prv.length, same.length, cur.length].join(' | ') + ' |\n| 문제가 적힌 것 | ' + [bd(prv).length, bd(same).length, bd(cur).length].join(' | ') + ' |\n\n**이번 주** \n' + (cur.slice(0, 7).map(function (r) { return mline(r, r.b ? '막힌 것: ' + r.b : r.c); }).join('\n') || '- 없음') + '\n\n**지난주**\n' + (bd(prv).concat(prv.filter(function (r) { return r.k !== 'b'; })).slice(0, 6).map(function (r) { return mline(r, r.b ? '막힌 것: ' + r.b : r.c); }).join('\n') || '- 없음') + T0;
    };
    // 🧪 시험에서 떨어지거나 문제가 난 것
    window._qaTestFail = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], L = await mailsOf('tf', ns.length ? ns : null, 60, function (o) { var h = o.n + ' ' + o.c + ' ' + o.b; return /시험|테스트|test|신뢰성|진동|고온|고습|낙하|ESD|EMI|EMC/i.test(h) && pmark(o, /불합격|실패|\bfail(ed|ure)?\b|\bNG\b|미달|기준\s*초과|불만족|탄화|깨짐|파손|빛샘|떨어짐|무너짐|현상\s*발생|불량\s*(발생|확인|현상)/i); });
        var jt = ''; if (ns.length) { try { var JF = await teamJira('ORDER BY created DESC', 500), X = JF ? JF.I.filter(function (i) { return ns.indexOf(JF.own(i)) >= 0 && /시험|테스트|신뢰성|진동|고온|낙하|방치|test|ESD|EMI/i.test(i.summary || ''); }) : []; if (X.length) jt = '\n\n**JIRA 의 시험 이슈** ' + X.length + '건 (열린 것 ' + X.filter(function (i) { return !i.resolution; }).length + ')\n' + X.sort(function (a, b) { return (a.resolution ? 1 : 0) - (b.resolution ? 1 : 0); }).slice(0, 12).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 65) + ' — ' + (i.status || '') + ' · ' + (i.assignee || '-'); }).join('\n'); } catch (eJ) { jt = ''; } }
        var P2 = {}; L.forEach(function (r) { var p = r.ps[0]; (P2[p] = P2[p] || []).push(r); }); var K = Object.keys(P2).sort(function (a, b) { return P2[b].length - P2[a].length; });
        return '🧪 **시험에서 떨어지거나 문제가 났다고 적힌 것** — 최근 60일 프로젝트 ' + K.length + '개, ' + L.length + '건' + (K.length ? '\n\n' + K.slice(0, 8).map(function (k) { return '**' + k + '** ' + P2[k].length + '건\n' + P2[k].slice(0, 2).map(function (r) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 45) + '** — ' + cut(r.b || r.c, 130); }).join('\n'); }).join('\n\n') + (K.length > 8 ? '\n\n외 ' + (K.length - 8) + '개 프로젝트' : '') : '') + jt + '\n\n대책 뒤 통과한 것이 섞일 수 있습니다. 시험 이슈의 지금 상태는 JIRA 로 확인해 주세요.' + T0;
    };
    // 🧾 발주서(PO)를 기다리는 것
    window._qaNoPO = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], L = await mailsOf('po', ns.length ? ns : null, 60, function (o) { var h = o.n + ' ' + o.c + ' ' + o.b + ' ' + o.d, m = /(\bPO\b|발주서?|P\/O)\S{0,3}\s*\S{0,8}\s*(미발행|미접수|대기|요청|발행\s*(필요|예정|요청|전)|접수\s*(전|대기|예정)|확정\s*(전|필요)|지연|필요|아직|없)/i.exec(h); return m && !/취소|완료/.test(o.n) ? m[0] : false; });
        return '🧾 **발주서(PO)를 기다리거나 요청한 것** — 최근 60일 ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 14).map(function (r) { return mline(r, '"' + cut(r.k, 30) + '" · ' + r.c); }).join('\n') + (L.length > 14 ? '\n- 외 ' + (L.length - 14) + '건' : '') : '') + '\n\n고객이 우리에게 줄 PO 와 우리가 업체에 낼 발주서가 섞여 있습니다. 실제 발행 여부는 SAP 이 기준입니다.' + T0;
    };
    // 🧩 내가 겪은 문제
    window._qaMyIssues = async function (q) {
        var me = nameSet(person('내')), w = /주|달|오늘/.test(q) ? (/지난\s*달/.test(q) ? [+new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1), +new Date(new Date().getFullYear(), new Date().getMonth(), 1) - 1, '지난달'] : week(q)) : [t00() - 29 * DAY, t00() + DAY - 1, '최근 30일'], L = (await mailsOf('my', null, 62, function (o) { return o.b ? true : false; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1] && mineRow(r, me); }), P2 = {}; L.forEach(function (r) { (P2[r.ps[0]] = P2[r.ps[0]] || []).push(r); }); var K = Object.keys(P2).sort(function (a, b) { return P2[b].length - P2[a].length; });
        return '🧩 **' + w[2] + '(' + md(w[0]) + '~' + md(Math.min(w[1], t00())) + ') 내 업무에 문제로 적힌 것** ' + L.length + '건' + (K.length ? '\n\n' + K.slice(0, 7).map(function (k) { return '**' + k + '** ' + P2[k].length + '건\n' + P2[k].slice(0, 4).map(function (r) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 45) + '** — ' + cut(r.b, 130); }).join('\n'); }).join('\n\n') : '') + T0;
    };
    // ⚖️ 그 기간에 정해진 것 — 확정·결정·승인됐다고 적힌 메일
    window._qaDecided = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], ever = /언제/.test(q), w = ever ? [t00() - 180 * DAY, t00() + DAY - 1, '최근 6개월'] : /넓힘/.test(q) ? [t00() - 60 * DAY, t00() + DAY - 1, '최근 두 달'] : /주|달|오늘/.test(q) ? week(q) : [t00() - 13 * DAY, t00() + DAY - 1, '최근 2주'], DW = ever ? askWords(q).filter(function (x) { return !ANY_SKIP.test(x) && !/승인|결정|확정|났|나/.test(x) && !ns.some(function (n) { return n.toLowerCase().indexOf(x.toLowerCase()) >= 0; }); }).map(synOf) : [], L = (await mailsOf('dec', ns.length ? ns : null, ever ? 180 : 62, function (o) { var h = o.n + ' ' + o.c, m = /(확정|결정|승인|합의|채택|선정)\S{0,4}\s*(됨|되었|됐|함|하였|했|완료|되어|하기로|받)/.exec(h) || /하기로\s*(함|했|하였|결정|협의)|최종\s*(선정|확정|결정)|approved|confirmed/i.exec(h); return m && !/요청|필요|예정|여부|대기/.test(m.input.slice(Math.max(0, m.index - 4), m.index + m[0].length + 6)) ? m[0] : false; })).filter(function (r) { var h = (r.n + ' ' + r.c).toLowerCase(); return r.t >= w[0] && r.t <= w[1] && DW.every(function (g) { return g.some(function (x) { return h.indexOf(x) >= 0; }); }); });
        if (!L.length && ns.length && !ever && !/주|달|오늘/.test(q) && !/넓힘/.test(q)) { var wide = await window._qaDecided(q + ' 지난 두 달 넓힘'); return wide && !/ 0건/.test(wide) ? '최근 2주에는 정해졌다고 적힌 메일이 없어 이전 것까지 봤습니다.\n\n' + wide : '⚖️ **' + ns.join(', ') + '** — 최근 두 달 메일에 확정·결정·승인됐다고 적힌 것이 없습니다.\n\n회의에서 말로만 정해진 것은 나오지 않습니다.' + T0; }
        return '⚖️ **' + w[2] + '(' + md(w[0]) + '~' + md(Math.min(w[1], t00())) + ') 정해졌다고 적힌 것**' + (ns.length ? ' — ' + ns.join(', ') : '') + ' ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, r.c); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '\n\n확정·결정·승인됐다고 적힌 메일이 없습니다.') + '\n\n회의에서 말로만 정해진 것은 나오지 않습니다.' + T0;
    };
    // 🔎 프로젝트 이름 없이 물은 이야기 — 모든 진행 중 프로젝트의 메일에서 질문 낱말이 다 든 것(없으면 가장 많이 든 것)
    var ANY_SKIP = /^(중에|알아|대신|없으면|사람|다시|반복|반복해|나온|달에|주에|비교|비교해줘|지난주|이번주|이번달|지난달|만난|내가|나한|물어본|물어|우리한|바라|원하|아직|안나온|정해진|업체별|별|제품|모델|실패|어떻게|어때|됐어|되었|돼가|돼|있어|있나|있었|없어|뭐야|뭐가|뭐|무슨|어떤|어디|언제|누가|누구|알려|정리|우리|우리팀|팀|프로젝트|제일|가장|많이|많은|전부|전체|모든|요즘|최근|이번|지난|오늘|내일|어제|주|달|지금|현재|이야기|얘기|관련|대해|문제|이슈|상황|상태|진행|거|것|건|일|업무|메일|해줘|줘|보여|말해|요약|됐는지|됐나|어떻게됐어|그래서|혹시)$/;
    window._qaAnyTopic = async function (q) {
        var W = askWords(q).filter(function (w) { return !ANY_SKIP.test(w) && w.length >= 2; }).map(function (w) { return w.replace(/(.{2,})(한|했던|하는|된|사항)$/, '$1'); }).slice(0, 5); /* 고객사·프로젝트를 말했으면 그 프로젝트 메일만 — 다른 고객 이야기를 섞어 답하지 않는다 */ var dv = await views(), nv = dv && projIn(q) ? await projNames(q, dv.V) : []; if (nv.length) W = W.filter(function (w) { return !nv.some(function (n) { return n.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); }); var cu = nv.length ? (nv.length < 3 ? nv.join(', ') : nv[0].split(/[_ ]/)[0]) : ''; if (!W.length) return null; var G = W.map(synOf), cnt = function (h, mask) { h = h.toLowerCase(); var hit = G.map(function (g) { return g.some(function (x) { return /^[a-z0-9]{1,3}$/.test(x) ? new RegExp('(^|[^a-z0-9])' + x + '([^a-z0-9]|$)').test(h) : h.indexOf(x) >= 0; }); }); return mask ? hit.map(function (x) { return x ? '1' : '0'; }).join('') : hit.filter(Boolean).length; };
        var L = await mailsOf('any:' + (nv.length ? nv.join('|') + ':' : '') + W.join(','), nv.length ? nv : null, nv.length ? 180 : 90, function (o) { var n = cnt(o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b + ' ' + o.sj); return n ? String(n * 10 + (cnt(o.n) ? 1 : 0)) + '|' + cnt(o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b + ' ' + o.sj, true) : false; }); if (!L.length) return nv.length ? '❓ **' + cu + '** 프로젝트 ' + nv.length + '개의 최근 180일 메일에 **"' + W.join(' ') + '"** 이야기가 없습니다. 다른 고객 메일은 섞지 않았습니다.' + T0 : null;
        var drop9 = [];
        // 다 겹치는 메일이 없으면 가장 드문 낱말(= 그 이야기만의 말)이 든 것으로
        var need = Math.max(1, Math.ceil(G.length * 0.6)), best = Math.max.apply(null, L.map(function (r) { return Math.floor(parseInt(r.k, 10) / 10); })); if (best < need) { var df = G.map(function (g, i) { return L.filter(function (r) { return r.k.split('|')[1].charAt(i) === '1'; }).length; }), ri = -1; df.forEach(function (n, i) { if (n && (ri < 0 || n < df[ri])) ri = i; }); if (ri < 0 || df[ri] > 40) return null; L = L.filter(function (r) { return r.k.split('|')[1].charAt(ri) === '1'; }); drop9 = W.filter(function (w, i) { return i !== ri; }); W = [W[ri]]; G = [G[ri]]; L.forEach(function (r) { r.k = '10'; }); } else { var df2 = G.map(function (g, i) { return L.filter(function (r) { return r.k.split('|')[1].charAt(i) === '1'; }).length; }), r2 = df2.indexOf(Math.min.apply(null, df2.map(function (n) { return n || 1e9; }))), rareOk = G.length > 1 && df2[r2] <= 25; L.forEach(function (r) { var ms = r.k.split('|')[1]; r.k = parseInt(r.k, 10); r.rare = rareOk && ms.charAt(r2) === '1'; }); }
        L.sort(function (a, b) { return Math.floor(b.k / 10) - Math.floor(a.k / 10) || b.t - a.t; }); var top = Math.floor(L[0].k / 10), A = L.filter(function (r) { return Math.floor(r.k / 10) === top || r.rare; }).sort(function (a, b) { return b.t - a.t; }), pj = {}; A.forEach(function (r) { r.ps.forEach(function (p) { pj[p] = (pj[p] || 0) + 1; }); });
        if (A.length > 150) return null;      /* 너무 흔한 말 하나로는 답이 되지 않는다 */
        var one = A[0], keys = Object.keys(pj).sort(function (a, b) { return pj[b] - pj[a]; });
        return '🔎 **' + (cu ? cu + ' · ' : '') + '"' + W.join(' ') + '"** — ' + (nv.length ? cu + ' 프로젝트 ' + nv.length + '개의 최근 180일 메일에서 ' : '모든 진행 중 프로젝트의 최근 90일 메일에서 ') + (top < G.length ? '말이 가장 많이 겹치는 것 ' : '') + A.length + '건\n- 프로젝트: ' + keys.slice(0, 5).map(function (k) { return k + ' ' + pj[k]; }).join(' · ') + (keys.length > 5 ? ' 외 ' + (keys.length - 5) : '') + (drop9.length ? '\n- ⚠️ "' + drop9.concat(W).join('", "') + '" 가 같이 든 메일은 없어 "' + W[0] + '" 만으로 찾았습니다. 물으신 이야기가 아닐 수 있습니다.' : '') + '\n\n**가장 최근** ' + mline(one, one.c).replace(/^- /, '') + (one.b ? '\n  - 막힌 것: ' + cut(one.b, 140) : '') + (one.d ? '\n  - 할 일: ' + cut(one.d, 140) : '') + (A.length > 1 ? '\n\n**그 앞**\n' + A.slice(1, 9).map(function (r) { return mline(r, r.c); }).join('\n') + (A.length > 9 ? '\n- 외 ' + (A.length - 9) + '건' : '') : '') + '\n\n말이 든 메일을 찾은 것이고, 끝났는지는 가장 최근 메일로 판단해 주세요.' + T0;
    };
    // 🗂 한 시리즈·고객사 프로젝트 전체 — 상태 한 줄씩, 또는 이름만
    window._qaSeries = async function (q) {
        var d = await views(); if (!d) return null; var ts = (String(q).match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).filter(function (w) { return !/^(jira|mp|proto)$/i.test(w); }); if (!ts.length) return null;
        var L = d.V.filter(function (v) { var h = ' ' + (v.name + ' ' + String((v.meta || {}).고객사 || '')).toUpperCase().replace(/[_\s.,()>\/+]+/g, ' ') + ' '; return ts.every(function (t) { return h.indexOf(' ' + t.toUpperCase()) >= 0; }); }); if (!L.length) return null;
        if (/이름만|목록만/.test(q)) return '📁 **' + ts.join(' ') + '** 진행 중 프로젝트 **' + L.length + '개**\n\n' + L.map(function (v) { return '- ' + v.name; }).sort().join('\n') + T0;
        return '🗂 **' + ts.join(' ') + '** 프로젝트 ' + L.length + '개 상태\n\n| 상태 | 프로젝트 | 다음 단계 | 막힘 | 결정 | 지연 | PM |\n|---|---|---|---|---|---|---|\n' + L.map(function (v) { return '| ' + [EM[v.lamp] + ' ' + NM[v.lamp], v.name, nextTx(v), (v.blocked || []).length, (v.decide || []).length, (v.late || []).length, v.pm || '-'].join(' | ') + ' |'; }).join('\n') + '\n\n자세히 보려면 프로젝트 이름으로 물어 주세요. 예: "' + L[0].name + ' 다음에 뭐 하면 돼"' + T0;
    };
    // 🏢 그 회사가 나오는 프로젝트
    window._qaCompanyProj = async function (q) {
        var t = (String(q).match(/[A-Za-z][A-Za-z0-9]{1,}/g) || [])[0]; if (!t) return null; var re = new RegExp('(^|[^a-z0-9])' + t + '([^a-z0-9]|$)', 'i'), L = await mailsOf('co:' + t.toLowerCase(), null, 60, function (o) { return re.test(o.n + ' ' + o.c + ' ' + o.d) || re.test(o.se.replace(/^[^@]*@/, '')); }), P2 = {}; L.forEach(function (r) { r.ps.forEach(function (p) { (P2[p] = P2[p] || []).push(r); }); }); var K = Object.keys(P2).sort(function (a, b) { return P2[b].length - P2[a].length; });
        return '🏢 **' + t.toUpperCase() + ' 가 나오는 프로젝트** — 최근 60일 메일 기준 ' + K.length + '개' + (K.length ? '\n\n| 프로젝트 | 메일 | 마지막 | 최근 이야기 |\n|---|---|---|---|\n' + K.slice(0, 15).map(function (k) { return '| ' + [k, P2[k].length, md(P2[k][0].t), cut(P2[k][0].n, 50)].join(' | ') + ' |'; }).join('\n') + (K.length > 15 ? '\n\n외 ' + (K.length - 15) + '개' : '') : '') + T0;
    };
    // 📜 처음부터 지금까지 — 달마다 무슨 이야기가 있었나
    window._qaStory = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length || ns.length > 2) return null; var L = await mailsOf('story', ns, 900, function (o) { return o.b ? 'b' : true; });
        return ns.map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, R = L.filter(function (r) { return r.ps.indexOf(n) >= 0; }), M = {}, t = t00(); R.forEach(function (r) { var k = ymd(r.t).slice(0, 7); (M[k] = M[k] || []).push(r); }); var K = Object.keys(M).sort(), cur = (v.ms || []).filter(function (m) { return m.at <= t && (m.end || m.at) >= t; }).map(function (m) { return m.name; }), past = (v.ms || []).filter(function (m) { return (m.end || m.at) < t; });
            return '📜 **' + n + ' — 처음부터 지금까지**\n- 지난 단계(간트 날짜 기준): ' + (past.length ? past.map(function (m) { return m.name; }).slice(-6).join(' → ') : '없음') + '\n- 지금 단계: ' + (cur.join(', ') || '없음') + ' · 다음 ' + nextTx(v) + '\n- 메일 업무 ' + R.length + '건' + (K.length ? ' (' + K[0] + ' ~ ' + K[K.length - 1] + ')' : '') + '\n\n' + K.slice(-8).map(function (k) { var A = M[k], bd = A.filter(function (r) { return r.k === 'b'; }), pick = bd.slice(0, 2).concat(A.filter(function (r) { return r.k !== 'b'; }).slice(0, 4 - Math.min(2, bd.length))).slice(0, 3); return '**' + k + '** — ' + A.length + '건' + (bd.length ? ', 문제가 적힌 것 ' + bd.length + '건' : '') + '\n' + pick.map(function (r) { return '- ' + md(r.t) + ' ' + (r.k === 'b' ? '⚠️ ' : '') + '**' + cut(r.n, 42) + '** — ' + cut(r.c, 110); }).join('\n'); }).join('\n\n') + (K.length > 8 ? '\n\n그 앞 ' + (K.length - 8) + '달은 줄였습니다.' : ''); }).join('\n\n---\n\n') + '\n\n달마다 문제가 적힌 메일과 최근 메일을 골랐습니다. 중요도를 판단한 것은 아닙니다.' + T0;
    };
    // 📈 메일이 많이 온 날
    window._qaMailDays = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], days = /올해/.test(q) ? 365 : /지난\s*달|이번\s*달|한\s*달/.test(q) ? 31 : 60, L = await mailsOf('days', ns.length ? ns : null, days, function () { return true; }), D = {}; L.forEach(function (r) { var k = ymd(r.t); (D[k] = D[k] || []).push(r); }); var K = Object.keys(D).sort(function (a, b) { return D[b].length - D[a].length; }); if (!K.length) return null;
        return '📈 **메일 업무가 많이 들어온 날** — 최근 ' + days + '일' + (ns.length ? ' · ' + ns.join(', ') : ', 진행 중 프로젝트 전체') + ' ' + L.length + '건\n\n| 날짜 | 건수 | 많이 온 프로젝트 |\n|---|---|---|\n' + K.slice(0, 10).map(function (k) { var P2 = {}; D[k].forEach(function (r) { r.ps.forEach(function (p) { P2[p] = (P2[p] || 0) + 1; }); }); return '| ' + [k + '(' + '일월화수목금토'.charAt(new Date(k + 'T00:00:00').getDay()) + ')', D[k].length, Object.keys(P2).sort(function (a, b) { return P2[b] - P2[a]; }).slice(0, 3).map(function (p) { return p + ' ' + P2[p]; }).join(' · ')].join(' | ') + ' |'; }).join('\n') + '\n\n하루 평균 ' + (L.length / K.length).toFixed(1) + '건(메일이 온 날 기준). 간트에 들어온 메일만 셉니다.' + T0;
    };
    // 🕒 승인을 기다리는 것
    window._qaWaitApproval = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], L = await mailsOf('appr', ns.length ? ns : null, 45, function (o) { var h = o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b; return o.st !== '완료' && /승인\S*\s*(대기|요청|필요|예정|받|전|여부|확보|후)|미승인|approval\s*(pending|request|needed)|waiting\s*for\s*approval/i.test(h) && !/승인\s*완료|승인됨/.test(o.n) && !/^\[결재\]/.test(o.n) && !/승인원/.test(h); });
        if (/고객/.test(q)) L = L.filter(function (r) { return /고객|LNW|L&W|LnW|ZITRO|AMUSNET|KONAMI|거래선|customer|agile|FA\b/i.test(r.n + ' ' + r.c + ' ' + r.d); });
        return '🕒 **' + (/고객/.test(q) ? '고객 ' : '') + '승인을 기다리거나 받아야 하는 이야기** — 최근 45일 ' + L.length + '건' + (ns.length ? ' (' + ns.join(', ') + ')' : '') + (L.length ? '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, r.d || r.c); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '') + '\n\n승인이 이미 난 것이 섞일 수 있습니다. 전자결재는 "결재 대기 문서" 로 물어 주세요.' + T0;
    };
    // 🚧 가장 오래 막혀 있는 것 — 카드·간트·노트의 막힌 것(프로젝트 현황과 같은 목록) + 막힘과 별개로 답 없는 JIRA
    window._qaLongBlocked = async function (q) {
        var d = await views(); if (!d) return null; var A = [], JJ = [], me = /(^|\s)(내|제|나의)\s/.test(q) ? nameSet(person('내')) : null; d.V.forEach(function (v) { if (me && !Object.keys(v.ow || {}).some(function (n) { return me[n]; })) return; (v.blocked || []).forEach(function (x) { A.push([x.days || 0, x, v]); }); });
        var seen = {}, own = {}, ks = []; d.V.forEach(function (v) { if (me && !Object.keys(v.ow || {}).some(function (n) { return me[n]; })) return; (v.keys || []).forEach(function (k) { k = String(k).toUpperCase(); if (!own[k]) ks.push(k); own[k] = v.name; }); }); var J = ks.length ? await jiraOpen('project in (' + ks.join(',') + ') AND resolution = Unresolved ORDER BY created ASC', 40) : null;
        ((J && J.issues) || []).forEach(function (i) { var w = window._jiraWaitDays ? window._jiraWaitDays(i) : -1, c = Date.parse(String(i.created || '').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')); JJ.push([Math.round((Date.now() - c) / DAY), i, w]); });
        A = A.filter(function (a) { var k = a[1].name || a[1].title; if (seen[k]) return false; seen[k] = 1; return true; }).sort(function (a, b) { return b[0] - a[0]; });
        return '🚧 **가장 오래 막혀 있는 일**' + (me ? ' (내 프로젝트)' : ' (우리 팀)') + '\n\n**막힌 일로 적어 둔 것** ' + A.length + '건' + (A.length ? '\n' + A.slice(0, 8).map(function (a) { return item(a[1]) + ' — ' + a[2].name; }).join('\n') : ' — 이슈 카드·일일 노트·간트 상태에 막힌 일로 적은 것이 없습니다.') + '\n\n**가장 오래 열려 있는 JIRA 이슈**' + (J ? '\n' + (JJ.slice(0, 8).map(function (x) { return '- ' + x[0] + '일째 · ' + x[1].key + ' ' + cut(x[1].summary, 60) + ' — ' + (own[String(x[1].key).split('-')[0]] || '') + ' · 담당 ' + (x[1].assignee || '-') + (x[2] > 0 ? ' · 미응답 ' + x[2] + '일' : ''); }).join('\n') || '없습니다.') : ' — JIRA 를 읽지 못했습니다.') + T0;
    };
    // 📇 그 프로젝트에서 메일을 주고받은 회사 밖 사람
    window._qaContact = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length) return null; var kr = /고객|바이어/.test(q) ? 'cust' : /업체|공급|협력|벤더/.test(q) ? 'sup' : '', st = ns.map(function (n) { return n.split(/[_\s]/)[0].toLowerCase(); });
        var s = await scan('qa:contact:' + ns.join('|'), function (c) { var R = {}; if (ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r) { if (!r || !r._mailRaw) return; var t = mailTs(r, c.ci); [r._mailRaw.sender, r._mailRaw.to, r._mailRaw.cc].forEach(function (f, k) { (String(f || '').match(/(?:"?[^"<>;]{0,60}"?\s*)<[^>\s]+@[^>\s]+>|[\w.+\-]+@[\w.\-]+/g) || []).forEach(function (x) { var e = (/[\w.+\-]+@[\w.\-]+/.exec(x) || [''])[0].toLowerCase(); if (!e || /kortek|no-?reply|jira|notification/.test(e)) return; var nm = /</.test(x) ? x.replace(/<.*$/, '').replace(/["']/g, '').replace(/^[,;\s]+|[,;\s]+$/g, '') : ''; var o = R[e] = R[e] || { n: '', s: 0, c: 0, t: 0 }; if (nm && !/@/.test(nm)) o.n = nm; if (!k) o.s++; else o.c++; if (t > o.t) o.t = t; }); }); }); return { project: bare(c.project), R: R }; });
        var M = {}; s.list.forEach(function (p) { Object.keys(p.R || {}).forEach(function (e) { var a = p.R[e], o = M[e] = M[e] || { e: e, n: '', s: 0, c: 0, t: 0 }; o.n = o.n || a.n; o.s += a.s; o.c += a.c; o.t = Math.max(o.t, a.t); }); });
        var isC = function (e) { var h = e.split('@')[1].split('.')[0].replace(/[^a-z0-9]/g, ''); return st.some(function (x) { return h.indexOf(x) >= 0; }); }, L = Object.keys(M).map(function (k) { return M[k]; }).filter(function (o) { return !kr || (kr === 'cust') === isC(o.e); }).sort(function (a, b) { return b.s - a.s || b.c - a.c; });
        return '📇 **' + ns.join(' · ') + ' — 메일을 주고받은 ' + (kr === 'cust' ? '고객사' : kr === 'sup' ? '업체' : '회사 밖') + ' 사람** ' + L.length + '명' + (L.length ? '\n\n| 이름 | 이메일 | 보낸 메일 | 받는 사람·참조 | 마지막 |\n|---|---|---|---|---|\n' + L.slice(0, 12).map(function (o) { return '| ' + [cut(o.n, 30) || '-', o.e, o.s, o.c, o.t ? ymd(o.t) : '-'].join(' | ') + ' |'; }).join('\n') + (L.length > 12 ? '\n\n외 ' + (L.length - 12) + '명' : '') : '\n\n찾지 못했습니다.') + '\n\n메일을 많이 보낸 순서이고, 누가 정식 담당자인지는 앱에 적혀 있지 않습니다.' + T0;
    };
    // 🤝 자리를 비울 때 넘길 일 — 그 기간 마감·시작 + 아직 답 안 한 요청 + 내 열린 JIRA
    window._qaHandover = async function (q) {
        var d = await views(), w = week(q); if (!d) return null; var me = nameSet(person('내')), s = await scan('qa:hand', function (c) { var R = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined || String(r[c.ci.status] || '').trim() === '완료') return; var nx = (c.rows || [])[i + 1]; if (nx && +nx._level > +r._level) return; var a = r._calcStartTs || 0, e = r._calcPlanTs || 0; if (!e || e < t00() - 2 * DAY || a > t00() + 30 * DAY) return; R.push({ n: pName(r), a: a, e: e, w: rowWho(r, c.meta, c.members3), i: c.open ? i : -1 }); }); return { project: bare(c.project), R: R }; }), L = [];
        s.list.forEach(function (p) { (p.R || []).forEach(function (r) { if (r.e < w[0] || r.a > w[1]) return; if (!String(r.w || '').split(/[,.\/\s]+/).some(function (n) { return me[n]; })) return; r.p = p.project; L.push(r); }); }); L.sort(function (a, b) { return a.e - b.e; });
        var C = null; try { C = window._workReqCollect ? await window._workReqCollect('mine') : null; } catch (e) { C = null; } var Q = []; if (C) ['cust', 'sup', 'dept'].forEach(function (k) { C[k].in.forEach(function (x) { if (!x.done && x.t > t00() - 14 * DAY) Q.push(x); }); }); Q.sort(function (a, b) { return b.t - a.t; });
        var id = (window._dailyMyKey && window._dailyMyKey()) || '', J = id ? await jiraOpen('assignee = "' + id.replace(/"/g, '') + '" AND resolution = Unresolved ORDER BY updated DESC', 20) : null, JI = (J && J.issues) || [];
        return '🤝 **' + w[2] + '(' + md(w[0]) + '~' + md(w[1]) + ')에 자리를 비우면 넘겨야 할 일**\n\n**그 기간에 걸린 내 업무** ' + L.length + '건' + (L.length ? '\n' + L.slice(0, 10).map(function (r) { return '- ~' + md(r.e) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 50) + '** — ' + r.p; }).join('\n') + (L.length > 10 ? '\n- 외 ' + (L.length - 10) + '건' : '') : '') + '\n\n**아직 답하지 않은 요청** (최근 2주) ' + Q.length + '건' + (Q.length ? '\n' + Q.slice(0, 8).map(function (x) { return '- ' + md(x.t) + ' ' + (x.idx >= 0 ? '#G' + x.idx + ' ' : '') + '**' + cut(x.name, 45) + '** — ' + cut(x.who, 40) + ' · ' + cut(x.project, 40); }).join('\n') + (Q.length > 8 ? '\n- 외 ' + (Q.length - 8) + '건' : '') : '') + '\n\n**내가 담당인 열린 JIRA** ' + (J ? JI.length + '건' + (JI.length ? '\n' + JI.slice(0, 8).map(function (x) { return '- ' + x.key + ' ' + cut(x.summary, 60) + ' (' + (x.status || '') + ')'; }).join('\n') : '') : '— 읽지 못했습니다') + '\n\n누구에게 넘길지는 앱이 정하지 않습니다.' + T0;
    };
    // ⏱ 두 프로젝트 단계가 겹치는 때
    window._qaOverlap = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); var m = /([A-Za-z]{4,})\s*(\d{1,2}(?:\.\d)?)\s*(?:이랑|랑|하고|와|과|,|vs)\s*(\d{1,2}(?:\.\d)?)/i.exec(q); if (m) { var f = function (n) { var p = n.split('.'); var re = new RegExp('(^|[^0-9.])0?' + p[0] + '[._]' + (p[1] || '0') + '([^0-9]|$)'); return d.V.filter(function (v) { return v.name.toLowerCase().indexOf(m[1].toLowerCase()) >= 0 && re.test(v.name); }).map(function (v) { return v.name; })[0]; }, a = f(m[2]), b = f(m[3]); if (a && b) ns = [a, b]; }
        ns = ns.slice(0, 2); if (ns.length < 2) return null; var V = ns.map(function (n) { return d.V.filter(function (v) { return v.name === n; })[0]; }), t = t00(), R = []; if (!V[0] || !V[1]) return null;
        (V[0].ms || []).forEach(function (x) { (V[1].ms || []).forEach(function (y) { var a = Math.max(x.at, y.at), b = Math.min(x.end || x.at, y.end || y.at); if (a <= b && b >= t) R.push([Math.max(a, t), b, x.name, y.name]); }); }); R.sort(function (a, b) { return a[0] - b[0]; });
        return '⏱ **' + ns[0] + '** 와 **' + ns[1] + '** — 앞으로 단계가 겹치는 때 ' + R.length + '곳 · PM ' + V.map(function (v) { return v.pm || '-'; }).join(' / ') + (R.length ? '\n\n| 겹치는 기간 | ' + ns.join(' | ') + ' |\n|---|---|---|\n' + R.slice(0, 15).map(function (x) { return '| ' + [ymd(x[0] + 36e5) + ' ~ ' + ymd(x[1]), cut(x[2], 40), cut(x[3], 40)].join(' | ') + ' |'; }).join('\n') + (R.length > 15 ? '\n\n외 ' + (R.length - 15) + '곳' : '') : '\n\n간트에 적힌 단계끼리는 겹치지 않습니다.') + T0;
    };
    // 📌 그 날 끝나야 하는 일 — 날짜 하나
    window._qaDueOn = async function (q) {
        var m = /(\d{1,2})\s*(?:월|\/)\s*(\d{1,2})/.exec(q); if (!m) return null; var n = new Date(), a = +new Date(n.getFullYear(), m[1] - 1, +m[2]); if (a < t00() - 180 * DAY) a = +new Date(n.getFullYear() + 1, m[1] - 1, +m[2]); var mine = /(^|\s)(내|나의|내가|제)\s/.test(q), me = nameSet(person('내'));
        var s = await scan('qa:dueon:' + a, function (c) { var R = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined || String(r[c.ci.status] || '').trim() === '완료') return; var nx = (c.rows || [])[i + 1]; if (nx && +nx._level > +r._level) return; var ml = !!r._mailRaw, x = ml ? window._mailContentParse(r[c.ci.content]) || {} : {}, e = r._calcPlanTs || 0, re = new RegExp('(^|[^0-9])0?' + (+m[1]) + '\\s*(월|/|-)\\s*0?' + (+m[2]) + '(?![0-9])'); if (ml ? re.test((x.todo || '') + ' ' + (x.core || '')) : e >= a && e < a + DAY) R.push({ n: pName(r), ml: ml, d: x.todo || x.core || '', t: ml ? mailTs(r, c.ci) : 0, w: rowWho(r, c.meta, c.members3), i: c.open ? i : -1 }); }); return { project: bare(c.project), R: R }; }), G = [], M = {}, ML = [];
        s.list.forEach(function (p) { (p.R || []).forEach(function (r) { if (mine && !String(r.w || '').split(/[,.\/\s]+/).some(function (x) { return me[x]; })) return; r.ps = [p.project]; if (!r.ml) { G.push(r); return; } if (r.t > a + DAY || r.t < t00() - 120 * DAY) return; var k = r.n + md(r.t); if (M[k]) { M[k].ps.push(p.project); return; } M[k] = r; ML.push(r); }); }); ML.sort(function (x, y) { return y.t - x.t; });
        return '📌 **' + ymd(a) + ' 에 끝나야 하거나 그 날짜가 적힌 일**' + (mine ? ' (내 담당)' : '') + '\n\n**간트 완료일이 그날인 업무** ' + G.length + '건' + (G.length ? '\n' + G.slice(0, 12).map(function (r) { return '- ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 50) + '** — ' + r.ps[0] + ' · 담당 ' + (r.w || '안 적힘'); }).join('\n') + (G.length > 12 ? '\n- 외 ' + (G.length - 12) + '건' : '') : '') + '\n\n**메일에 그 날짜가 적힌 것** ' + ML.length + '건' + (ML.length ? '\n' + ML.slice(0, 10).map(function (r) { return mline(r, r.d); }).join('\n') + (ML.length > 10 ? '\n- 외 ' + (ML.length - 10) + '건' : '') : '') + T0;
    };
    // ⚡ 그 기간 메일 중 급해 보이는 것
    window._qaUrgentMail = async function (q) {
        var w = dayRange(q, true) || /어제/.test(q) && [t00() - DAY, t00() - 1, '어제'] || /오늘|지금|주|달/.test(q) && week(q) || [t00() - (projIn(q) ? 13 : 2) * DAY, t00() + DAY - 1, projIn(q) ? '최근 2주' : '최근 사흘'], mine = /(^|\s)(내|나한테|나에게|제)\s/.test(q), me = nameSet(person('내')), dU = projIn(q) ? await views() : null, nU = dU ? await projNames(q, dU.V) : [], RX = /긴급|급히|급하|시급|조속|신속|즉시|오늘\s*중|금일\s*(중|내|까지|오전|오후)|오전\s*중|asap|urgent|immediately|지연|불가|중단/i;
        var L = (await mailsOf('urg', nU.length ? nU : null, 35, function (o) { var h = o.n + ' ' + o.c + ' ' + o.d + ' ' + o.b, m = RX.exec(h) || (/urgent|asap|긴급/i.exec(String(o.body).slice(0, 400))); return m && o.st !== '완료' ? m[0] : false; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1] && (!mine || String(r.w || '').split(/[,.\/\s]+/).some(function (n) { return me[n]; }) || Object.keys(me).some(function (n) { return n.length > 2 && r.d.indexOf(n) >= 0; })); });
        return '⚡ **' + w[2] + '(' + md(w[0]) + (md(w[0]) === md(w[1]) ? '' : '~' + md(w[1])) + ') ' + (nU.length ? nU.slice(0, 3).join(', ') + ' ' : '') + '메일 중 ' + (/중요|봐야|놓치/.test(q) ? '먼저 볼 만한 것' : '급해 보이는 것') + '**' + (mine ? ' (나와 관련된 것)' : '') + ' — ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, '"' + r.k + '" · ' + (r.d || r.c)); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '\n\n급하다는 말이 든 메일은 없습니다.') + '\n\n급함을 뜻하는 낱말(긴급·금일 중·조속·지연·중단·ASAP 등)로 골랐습니다.' + T0;
    };
    // 🧭 "○○ 다음에 뭐 하면 돼" — 다음 단계 + 막힌 일 + 최근 할 일
    window._qaNextFor = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length || ns.length > 3) return null; var L = await mailsOf('next', ns, 21, function (o) { return o.st !== '완료' && (o.d || o.b) && !/참고\s*(요망|바람)|추가\s*조치\s*사항\s*없음/.test(o.d); });
        return ns.map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, t = t00(), N = (v.ms || []).filter(function (m) { return (m.end || m.at) >= t; }).sort(function (a, b) { return (a.end || a.at) - (b.end || b.at); }).slice(0, 2), R = L.filter(function (r) { return r.ps.indexOf(n) >= 0; }), BL = R.filter(function (r) { return r.b; }), D = R.filter(function (r) { return r.d && !r.b; });
            return '🧭 **' + n + ' — 다음에 할 일**' + (N.length ? '\n- 다음 단계: ' + N.map(function (m) { var x = m.end || m.at; return '**' + m.name + '** ' + md(x) + ' (' + Math.round((x - t) / DAY) + '일 남음)'; }).join(' → ') : '\n- 간트에 앞으로 남은 단계 날짜가 없습니다') + (BL.length ? '\n\n**먼저 풀어야 할 것** ' + BL.length + '건\n' + BL.slice(0, 4).map(function (r) { return mline(r, '막힌 것: ' + r.b); }).join('\n') : '') + (D.length ? '\n\n**최근 3주 메일에 적힌 할 일** ' + D.length + '건\n' + D.slice(0, 7).map(function (r) { return mline(r, r.d); }).join('\n') : '\n\n최근 3주 메일에 적힌 할 일은 없습니다.'); }).join('\n\n---\n\n') + T0;
    };
    // 😠 고객 불만·재촉 메일 — 회사 밖에서 온 것만
    window._qaAngry = async function (q) {
        var RX = /불만|클레임|컴플레인|항의|실망|강하게\s*요구|유감|재차\s*(요청|독촉)|독촉|심각한|unaccept|disappoint|frustrat|escalat|complain|concerned about|not\s*acceptable|serious(ly)?\s*(issue|concern)|asap|urgent/i, d = await views(), ns = d ? await projNames(q, d.V) : [];
        var L = await mailsOf('angry', ns.length ? ns : null, 60, function (o) { if (!/@/.test(o.se) || /kortek|no-?reply|jira/i.test(o.se)) return false; var m = RX.exec(o.n + ' ' + o.c) || RX.exec(String(o.body).slice(0, 700)); return m ? m[0] : false; });
        return '😠 **고객·외부가 불만이나 재촉을 적은 메일** — 최근 60일 ' + L.length + '건' + (ns.length ? ' (' + ns.join(', ') + ')' : '') + (L.length && !ns.length ? (function () { var c = {}; L.forEach(function (r) { c[r.ps[0]] = (c[r.ps[0]] || 0) + 1; }); return '\n- 많은 순: ' + Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 6).map(function (k) { return k + ' ' + c[k]; }).join(' · '); })() : '') + (L.length ? '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, '"' + r.k + '" · ' + cut(r.se.replace(/\s*<.*$/, '').replace(/"/g, ''), 30) + ' — ' + r.c); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '\n\n그런 말이 든 메일을 찾지 못했습니다.') + '\n\n불만·재촉에 흔한 낱말로 찾은 것이라 말투까지 판단한 것은 아닙니다. "urgent" 는 그냥 급한 요청일 수도 있습니다.' + T0;
    };
    // 🚢 출하·선적 수량 — 글에 적힌 'N대/SET/pcs' 를 그대로
    window._qaShipQty = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length) return null; var num = /\d[\d,]*\s*(대|세트|set|sets|ea|pcs|units?|매|개)(?![가-힣A-Za-z])/ig;
        var L = await mailsOf('ship', ns, 120, function (o) { if (!/출하|출고|선적|납품|ship/i.test(o.n + o.c + o.d)) return false; var S = (o.n + '\n' + o.c + '\n' + o.b + '\n' + o.d).split(/\n|[.]\s/).filter(function (x) { return /출하|출고|선적|납품|물량|ship/i.test(x) && num.test(x) && !(num.lastIndex = 0); }); return S.length ? S.sort(function (a, b) { return (b.match(/\d[\d,]*\s*(대|세트|set|ea|pcs)/ig) || []).length - (a.match(/\d[\d,]*\s*(대|세트|set|ea|pcs)/ig) || []).length; })[0].trim() : false; });
        return '🚢 **' + ns.join(' · ') + ' 출하 수량** — 최근 4개월 메일에 수량이 적힌 것 ' + L.length + '건' + (L.length ? '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, r.k); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '\n\n수량이 적힌 출하·선적 메일을 찾지 못했습니다.') + '\n\n메일마다 샘플·초도·양산이 섞여 있어 더하지 않았습니다. 실제 출하 실적은 SAP 이 기준입니다.' + T0;
    };
    // 🚢 "다음 출하 일정" — 출하·선적 이야기에 날짜가 같이 적힌 문장
    window._qaShipSched = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var SH = /출하|선적|출고|납품|shipment|shipping|ship date/i, DT = /(?<![\d.\/])\d{1,2}\s*(\/|월)\s*\d{1,2}(?![\d.]*\s*(인치|"))|\d+\s*주차|W\d{2}|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*\d|(이번|다음|차)\s*주|\d월\s*(초|중|말)/i;
        var L = await mailsOf('shipd', ns, 60, function (o) { if (/샘플|sample/i.test(o.n)) return false; var S = (o.n + '\n' + o.c + '\n' + o.b + '\n' + o.d).split(/\n|[.]\s/).filter(function (x) { return SH.test(x) && DT.test(x) && !/샘플|시료|sample/i.test(x); }); return S.length ? S[0].trim() : false; }), mo9 = /이번\s*달|이달/.test(q) ? 0 : /다음\s*달/.test(q) ? 1 : -1; if (mo9 >= 0) { var M9 = (new Date().getMonth() + mo9) % 12 + 1; L = L.filter(function (r) { return new RegExp('(?<![\\d.\\/])0?' + M9 + '\\s*(월|\\/\\s*\\d)').test(r.k); }); }
        return '🚢 **' + ns.slice(0, 3).join(' · ') + (mo9 >= 0 ? ' ' + M9 + '월' : '') + ' 출하 일정** — 최근 두 달 메일에서 날짜와 함께 적힌 것 ' + L.length + '건 (최근 메일부터)' + (L.length ? '\n\n' + L.slice(0, 10).map(function (r) { return mline(r, r.k); }).join('\n') + (L.length > 10 ? '\n- 외 ' + (L.length - 10) + '건' : '') : '\n\n날짜가 적힌 출하·선적 메일을 찾지 못했습니다.') + '\n\n앞의 날짜는 메일 날짜이고, 같은 출하가 바뀌었으면 가장 위의 메일이 최신입니다. 확정 일정은 SAP 이 기준입니다.' + T0;
    };
    // 🧵 경위 — 그 주제가 처음 나온 때부터 지금까지(메일은 옛것부터 + 제목이 맞는 JIRA)
    window._qaTrail = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var low = ns.join(' ').toLowerCase(), W = askWords(q).filter(function (x) { return x.length >= 2 && !/^(경위|지금|지금까지|처음|얘기|이야기|언제|나온|나왔|시작|어떻게|어찌|됐|되었|된|거|게|건|이슈|문제|관련|진행|과정|히스토리|그동안|말|최초|현재|까지|있어|알려|정리)/.test(x) && low.indexOf(x.toLowerCase()) < 0 && !/^\d+(\.\d)?$/.test(x); }).map(function (x) { return x.replace(/(된|됐던|했던|난|은|는|이|가|을|를|의)$/, '') || x; }).filter(function (x) { return x.length >= 2; }); if (!W.length) return null;
        var R = W.map(function (w) { var rx = topicRx(w); return rx; }), hit = function (s) { return R.every(function (r) { return r.test(s); }); }, L = (await mailsOf('trail:' + W.join('+'), ns, 365, function (o) { return hit(o.n + ' ' + o.c + ' ' + o.b + ' ' + o.sj) ? 1 : 0; })).slice().sort(function (a, b) { return a.t - b.t; }), J = await teamJira('ORDER BY created ASC', 1000), I = J ? J.I.filter(function (i) { return ns.indexOf(J.own(i)) >= 0 && hit(String(i.summary || '')); }) : []; if (!L.length && !I.length) return null;
        var zt = L.length ? L[L.length - 1].t : 0, AF = zt && W.length > 1 ? (await mailsOf('trail1:' + W[0], ns, 60, function (o) { return R[0].test(o.n + ' ' + o.c + ' ' + o.sj) ? 1 : 0; })).filter(function (r) { return r.t > zt && !L.some(function (x) { return x.n === r.n && x.t === r.t; }); }).slice(0, 4) : [];
        var f = L[0], z = L[L.length - 1], mid = L.length > 12 ? L.slice(0, 5).concat([null], L.slice(-6)) : L, yy = function (t) { var y = new Date(t).getFullYear(); return (y === new Date().getFullYear() ? '' : y + '/') + md(t); };
        return '🧵 **' + ns.slice(0, 3).join(', ') + ' — "' + W.join(' ') + '" 경위**\n- 처음 나온 때: ' + (f ? '**' + yy(f.t) + '** 메일 "' + cut(f.n, 50) + '"' : '메일에는 없음') + (I.length ? '\n- JIRA: ' + I.slice(0, 5).map(function (i) { return i.key + ' ' + cut(i.summary, 40) + ' (' + String(i.created).slice(0, 10) + ' 등록, ' + (i.resolution ? '닫힘' : '열림') + ', ' + (i.assignee || '담당 없음') + ')'; }).join(' / ') : '') + (z ? '\n- 가장 최근: **' + yy(z.t) + '** ' + cut(z.c || z.n, 130) + (z.d ? '\n- 마지막으로 적힌 할 일: ' + cut(z.d, 130) : '') : '') + (L.length > 1 ? '\n\n**순서대로** (메일 ' + L.length + '건)\n' + mid.map(function (r) { return r ? '- ' + yy(r.t) + ' **' + cut(r.n, 44) + '** — ' + cut(r.c, 110) : '- … 사이 ' + (L.length - 11) + '건 …'; }).join('\n') : '') + (AF.length ? '\n\n**그 뒤에 온 "' + W[0] + '" 소식** (같은 건인지는 확인해 주세요)\n' + AF.map(function (r) { return '- ' + yy(r.t) + ' **' + cut(r.n, 44) + '** — ' + cut(r.c, 130); }).join('\n') : '') + '\n\n앱에 들어온 메일에서 찾은 것이라, 그 전에 말로 오간 이야기는 나오지 않습니다.' + T0;
    };
    // 📊 "그 중에 크리티컬 제일 많은 사람은?" — 앞 답 표의 숫자 칸에서 고른다
    function lastTable() { var a = lastAnswer(), L = a ? String(a.text || '').split('\n').filter(function (x) { return /^\s*\|.*\|\s*$/.test(x); }) : []; if (L.length < 4 || !/^[\s|:-]+$/.test(L[1])) return null; var sp = function (x) { return x.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.replace(/\*\*/g, '').trim(); }); }; return { h: sp(L[0]), r: L.slice(2).filter(function (x) { return !/^[\s|:-]+$/.test(x); }).map(sp) }; }
    function tableCol(q) { var T = lastTable(); if (!T) return null; var s = q.replace(/\s/g, ''), num = function (c) { var m = /^-?[\d,]+(\.\d+)?/.exec(c); return m ? +m[0].replace(/,/g, '') : null; }, best = -1, bl = 0; T.h.forEach(function (h, i) { if (!i || T.r.filter(function (r) { return num(r[i] || '') != null; }).length < T.r.length / 2) return; h.split(/[\s·]+/).forEach(function (w) { if (w.length >= 2 && s.indexOf(w) >= 0 && w.length > bl) { best = i; bl = w.length; } }); }); return best < 0 ? null : { T: T, i: best, num: num }; }
    window._qaTablePick = async function (q) {
        var C = tableCol(q); if (!C) return null; var less = /(적은|작은|낮은|짧은|적어|작아)/.test(q), R = C.T.r.filter(function (r) { return C.num(r[C.i] || '') != null; }).sort(function (a, b) { return (less ? 1 : -1) * (C.num(a[C.i]) - C.num(b[C.i])); }), v = C.num(R[0][C.i]), B = R.filter(function (r) { return C.num(r[C.i]) === v; });
        return '📊 앞 표에서 **' + C.T.h[C.i] + '**' + jo(C.T.h[C.i], '이', '가').slice(C.T.h[C.i].length) + ' 가장 ' + (less ? '적은' : '많은') + ' 쪽은 **' + B.map(function (r) { return r[0]; }).join(', ') + '** 입니다 (' + (B.length > 1 ? '똑같이 ' : '') + v + ').\n\n| ' + C.T.h.join(' | ') + ' |\n|' + C.T.h.map(function () { return '---'; }).join('|') + '|\n' + R.slice(0, 10).map(function (r) { return '| ' + r.join(' | ') + ' |'; }).join('\n') + '\n\n_(앞 답의 표를 다시 줄 세움 — AI 호출 0회)_';
    };
    window._qaIssueDates = async function () {
        var a = lastAnswer(), K = ((a && String(a.text || '').match(/\b[A-Z]{3,}-\d+\b/g)) || []).filter(function (x, i, r) { return r.indexOf(x) === i; }).slice(0, 50); if (!K.length) return null; var J = await jiraOpen('key in (' + K.join(',') + ') ORDER BY created ASC', 50); if (!J || !J.issues.length) return null;
        return '🗓 **앞 답의 이슈 ' + J.issues.length + '건이 등록된 날** (오래된 것부터)\n\n| 등록 | 열린 지 | 이슈 | 제목 | 등록한 사람 | 담당 |\n|---|---|---|---|---|---|\n' + J.issues.map(function (i) { return '| ' + [String(i.created).slice(0, 10), i.resolution ? '닫힘' : ageD(i) + '일', i.key, cut(i.summary, 50), i.reporter || '-', i.assignee || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // ⚖ 비교·조건 질문 — "KGI 75 랑 OBSIDIAN 27 중에 어디가 이슈 더 많아"·"이슈 3개 이상 들고 있는 담당자"
    function isCrit(i) { return /크리티컬|critical|블로커|blocker/i.test(String(i.priority || '')); }
    function ageD(i) { return Math.floor((Date.now() - Date.parse(String(i.created || '').slice(0, 10) + 'T00:00:00')) / DAY); }
    function durD(q) { var H = { 한: 1, 두: 2, 세: 3, 석: 3, 네: 4, 넉: 4, 다섯: 5, 여섯: 6, 반: 0.5 }, m = /(\d+|한|두|세|석|네|넉|다섯|여섯)\s*(일|주|달|개월)/.exec(q); if (!m) return /일주일/.test(q) ? 7 : 0; return Math.round((H[m[1]] || +m[1]) * (m[2] === '일' ? 1 : m[2] === '주' ? 7 : 30)); }
    var J9 = '\n\n_(JIRA 에서 지금 읽음, 개요에 JIRA 코드가 적힌 프로젝트만 — AI 호출 0회)_';
    window._qaCmpProj = async function (q) {
        var d = await views(); if (!d) return null; var P = String(q).split(/이랑|랑|하고|\s(?:와|과)\s|\bvs\.?\b|,|중에|중\s/i).slice(0, 6), G = []; for (var k = 0; k < P.length; k++) { if (!projIn(P[k])) continue; var n = await projNames(P[k], d.V); if (n.length) G.push({ l: n.length === 1 ? n[0] : P[k].trim() + ' (' + n.length + '개)', n: n }); } if (G.length < 2) return /이슈|jira|지라/i.test(q) ? await window._qaCustJira(q) : null;
        var J = await teamJira('AND resolution = Unresolved', 800), M = await mailsOf('mon:all', null, 120, function () { return 1; }), m30 = t00() - 30 * DAY;
        G.forEach(function (g) { var I = J ? J.I.filter(function (i) { return g.n.indexOf(J.own(i)) >= 0; }) : []; g.has = d.V.some(function (v) { return g.n.indexOf(v.name) >= 0 && (v.keys || []).length; }); g.i = I.length; g.c = I.filter(isCrit).length; g.m = M.filter(function (r) { return r.t >= m30 && r.ps.some(function (p) { return g.n.indexOf(p) >= 0; }); }).length; g.b = d.V.filter(function (v) { return g.n.indexOf(v.name) >= 0; }).reduce(function (a, v) { return a + (v.blocked || []).length; }, 0); });
        var K = /메일/.test(q) ? ['m', '최근 30일 메일'] : /막힌|막힘/.test(q) ? ['b', '막힌 일'] : /크리티컬|심각/.test(q) ? ['c', '크리티컬 이슈'] : ['i', '열린 이슈'], less = /적|없/.test(q), S9 = G.slice().sort(function (a, b) { return less ? a[K[0]] - b[K[0]] : b[K[0]] - a[K[0]]; }), tie = S9[0][K[0]] === S9[1][K[0]], noJ = (K[0] === 'i' || K[0] === 'c') ? G.filter(function (g) { return !g.has; }) : [];
        return '⚖ ' + (noJ.length ? '**' + noJ.map(function (g) { return g.l; }).join(', ') + '** 은(는) 개요에 JIRA 코드가 없어 이슈 수를 비교할 수 없습니다.' : tie ? K[1] + ' 수가 같습니다 (' + S9[0][K[0]] + '건).' : '**' + S9[0].l + '** 쪽이 ' + jo(K[1], '이', '가') + ' 더 ' + (less ? '적습니다' : '많습니다') + ' (' + S9.map(function (g) { return g[K[0]]; }).join(' : ') + ').') + '\n\n| 프로젝트 | 열린 이슈 | 크리티컬 | 최근 30일 메일 | 막힌 일 |\n|---|---|---|---|---|\n' + G.map(function (g) { return '| ' + [g.l, g.has ? g.i : '코드 없음', g.has ? g.c : '-', g.m, g.b].map(cell).join(' | ') + ' |'; }).join('\n') + J9;
    };
    window._qaCmpPerson = async function (q) {
        var d = await views(), N = namesIn(q); if (!d || N.length < 2) return null; N = N.filter(function (x, i) { return N.indexOf(x) === i; }).slice(0, 5); var J = await teamJira('AND resolution = Unresolved', 800), R = N.map(function (n) { var I = J ? J.I.filter(function (i) { return String(i.assignee || '').replace(/\s/g, '').indexOf(n) >= 0; }) : []; return { n: n, p: d.V.filter(function (v) { return v.pm === n; }), i: I.length, c: I.filter(isCrit).length }; }), k = /이슈|jira|지라/i.test(q) ? 'i' : 'p', val = function (r) { return k === 'i' ? r.i : r.p.length; }, S9 = R.slice().sort(function (a, b) { return val(b) - val(a); });
        return '⚖ ' + (k === 'i' ? '담당한 열린 이슈' : 'PM 을 맡은 진행 중 프로젝트') + ': ' + (val(S9[0]) === val(S9[1]) ? '**' + S9[0].n + '** 님과 **' + S9[1].n + '** 님이 ' + val(S9[0]) + '건으로 같습니다.' : '**' + S9[0].n + '** 님이 더 많습니다 (' + S9.map(function (r) { return r.n + ' ' + val(r); }).join(' · ') + ').') + '\n\n| 사람 | PM 프로젝트 | 담당 이슈 | 그중 크리티컬 |\n|---|---|---|---|\n' + R.map(function (r) { return '| ' + [r.n, r.p.length, r.i, r.c].map(cell).join(' | ') + ' |'; }).join('\n') + (k === 'p' ? '\n\n' + R.map(function (r) { return '- ' + r.n + ': ' + (r.p.map(function (v) { return v.name; }).join(', ') || '없음'); }).join('\n') : '') + J9;
    };
    window._qaIssueHolders = async function (q) {
        var J = await teamJira('AND resolution = Unresolved', 800), n = +(/(\d+)\s*(?:개|건)/.exec(q) || [])[1] || 3, C = {}; if (!J) return null; J.I.forEach(function (i) { var a = i.assignee || '담당 없음'; (C[a] = C[a] || []).push(i); }); var K = Object.keys(C).filter(function (a) { return a !== '담당 없음' && (/초과|넘/.test(q) ? C[a].length > n : C[a].length >= n); }).sort(function (a, b) { return C[b].length - C[a].length; });
        return '🪐 **열린 이슈를 ' + n + '건 ' + (/초과|넘/.test(q) ? '넘게' : '이상') + ' 맡은 사람 ' + K.length + '명**' + (K.length ? '\n\n| 담당 | 열린 이슈 | 크리티컬 | 가장 오래된 것 | 프로젝트 |\n|---|---|---|---|---|\n' + K.map(function (a) { var L = C[a].slice().sort(function (x, y) { return x.created < y.created ? -1 : 1; }), P = {}; L.forEach(function (i) { P[J.own(i)] = (P[J.own(i)] || 0) + 1; }); return '| ' + [a, L.length, L.filter(isCrit).length, L[0].key + ' · ' + ageD(L[0]) + '일', Object.keys(P).map(function (p) { return p + ' ' + P[p]; }).join(' · ')].map(cell).join(' | ') + ' |'; }).join('\n') : '') + J9;
    };
    window._qaIssueOld = async function (q) {
        var n = durD(q), d = await views(), J = n ? await teamJira('AND resolution = Unresolved', 800) : null; if (!J) return null; var ns = d && projIn(q) ? await projNames(q, d.V) : [], I = J.I.filter(function (i) { return ageD(i) >= n && (!ns.length || ns.indexOf(J.own(i)) >= 0); }).sort(function (a, b) { return a.created < b.created ? -1 : 1; }), C = {}; I.forEach(function (i) { C[J.own(i)] = (C[J.own(i)] || 0) + 1; });
        return '🕰 **' + (ns.length ? ns.join(', ') + ' — ' : '') + n + '일 넘게 열려 있는 이슈 ' + I.length + '건**' + (I.length ? '\n- 프로젝트별: ' + Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).map(function (k) { return k + ' ' + C[k]; }).join(' · ') + '\n\n| 이슈 | 제목 | 우선순위 | 담당 | 열린 지 | 프로젝트 |\n|---|---|---|---|---|---|\n' + I.slice(0, 20).map(function (i) { return '| ' + [i.key, cut(i.summary, 50), i.priority || '-', i.assignee || '없음', ageD(i) + '일', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') + (I.length > 20 ? '\n\n외 ' + (I.length - 20) + '건' : '') : '') + J9;
    };
    window._qaMpCrit = async function (q) {
        var d = await views(), J = await teamJira('AND resolution = Unresolved', 800), n = durD(q) || 100, t = t00(); if (!d || !J) return null; var A = d.V.map(function (v) { var m = (mpAt(v) || {}).at, I = J.I.filter(function (i) { return J.own(i) === v.name && isCrit(i); }); return { v: v, d: m ? Math.round((m - t) / DAY) : null, I: I }; }).filter(function (a) { return a.I.length; }), H = A.filter(function (a) { return a.d != null && a.d >= 0 && a.d <= n; }), O = A.filter(function (a) { return H.indexOf(a) < 0; }), ln = function (a) { return '- **' + a.v.name + '** — ' + (a.d == null ? '간트에 양산 날짜 없음' : a.d < 0 ? '양산 시작일이 ' + (-a.d) + '일 지남' : '양산까지 ' + a.d + '일') + ' · 크리티컬 ' + a.I.length + '건\n' + a.I.map(function (i) { return '  - ' + i.key + ' ' + cut(i.summary, 60) + ' (' + (i.assignee || '담당 없음') + ', ' + ageD(i) + '일째)'; }).join('\n'); };
        return '🚨 **양산까지 ' + n + '일 안이면서 크리티컬 이슈가 열린 프로젝트 ' + H.length + '개**' + (H.length ? '\n\n' + H.sort(function (a, b) { return a.d - b.d; }).map(ln).join('\n') : '') + (O.length ? '\n\n**크리티컬은 있지만 그 기간이 아닌 프로젝트**\n' + O.map(ln).join('\n') : '') + J9;
    };
    window._qaMailNoIssue = async function (q) {
        var d = await views(), J = await teamJira('AND resolution = Unresolved', 800); if (!d || !J) return null; var M = await mailsOf('mon:all', null, 120, function () { return 1; }), m30 = t00() - 30 * DAY, C = {}, I = {}; M.forEach(function (r) { if (r.t >= m30) r.ps.forEach(function (p) { C[p] = (C[p] || 0) + 1; }); }); J.I.forEach(function (i) { I[J.own(i)] = 1; });
        var A = d.V.filter(function (v) { return !I[v.name] && C[v.name]; }).sort(function (a, b) { return C[b.name] - C[a.name]; }), H = A.filter(function (v) { return (v.keys || []).length; }), N = A.filter(function (v) { return !(v.keys || []).length; }), tb = function (L) { return '\n\n| 프로젝트 | 최근 30일 메일 | PM |\n|---|---|---|\n' + L.slice(0, 12).map(function (v) { return '| ' + [v.name, C[v.name], v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 12 ? '\n\n외 ' + (L.length - 12) + '개' : ''); };
        return '📧 **메일은 오가는데 열린 JIRA 이슈가 없는 프로젝트**\n\n**JIRA 는 연결돼 있고 열린 이슈가 0건** ' + H.length + '개' + (H.length ? tb(H) : '') + (N.length ? '\n\n**JIRA 코드가 안 적혀 이슈가 있는지 알 수 없음** ' + N.length + '개' + tb(N) : '') + J9;
    };
    var TOPIC_RE = /([가-힣A-Za-z]{2,})\s*(관련|관해|관한|쪽)/;
    function topicRx(w) { var S9 = [w]; (window.QA_TOPIC_SYNONYMS || [['터치', 'touch', 'tsp']]).concat([['출하', '선적', '납품', 'shipment', 'shipping']]).forEach(function (g) { if (Array.isArray(g) && g.some(function (x) { return String(x).toLowerCase() === w.toLowerCase(); })) S9 = S9.concat(g); }); return new RegExp(S9.map(function (x) { return String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'i'); }
    window._qaIssueTopicBy = async function (q) {
        var m = TOPIC_RE.exec(q), J = m ? await teamJira('AND resolution = Unresolved ORDER BY created DESC', 800) : null; if (!J) return null; var rx = topicRx(m[1]), I = J.I.filter(function (i) { return rx.test(String(i.summary || '')); }), P = {}; I.forEach(function (i) { (P[J.own(i)] = P[J.own(i)] || []).push(i); });
        return '🪐 **제목에 ' + m[1] + ' 이야기가 있는 열린 이슈 ' + I.length + '건** — 프로젝트 ' + Object.keys(P).length + '개' + (I.length ? '\n\n' + Object.keys(P).sort(function (a, b) { return P[b].length - P[a].length; }).map(function (k) { return '**' + k + '** ' + P[k].length + '건\n' + P[k].slice(0, 8).map(function (i) { return '- ' + i.key + ' ' + cut(i.summary, 60) + ' · ' + (i.assignee || '담당 없음') + (isCrit(i) ? ' · 크리티컬' : ''); }).join('\n'); }).join('\n\n') : '') + '\n\n제목만 보고 골랐습니다.' + J9;
    };
    window._qaProjTopicTodo = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : [], m = TOPIC_RE.exec(q); if (!ns.length || !m) return null; var rx = topicRx(m[1]), L = await mailsOf('ptodo:' + m[1], ns, 45, function (o) { return o.st !== '완료' && o.d && rx.test(o.n + ' ' + o.c + ' ' + o.d) && !/참고\s*(요망|바람)|추가\s*조치\s*(사항\s*)?없/.test(o.d); });
        return '📌 **' + ns.slice(0, 3).join(', ') + ' — ' + m[1] + ' 관련해 아직 완료로 표시하지 않은 일 ' + L.length + '건** (최근 45일 메일)' + (L.length ? '\n\n' + L.slice(0, 12).map(function (r) { return mline(r, r.d); }).join('\n') + (L.length > 12 ? '\n- 외 ' + (L.length - 12) + '건' : '') : '') + '\n\n실제로는 끝냈어도 간트에서 완료로 안 바꿨으면 여기 나옵니다.' + T0;
    };
    // 🆕 그 기간에 업무가 많이 생긴 프로젝트
    window._qaNewByProj = async function (q) {
        var w = week(q), per = /달|주|오늘/.test(q) ? w : [t00() - 13 * DAY, t00() + DAY - 1, '최근 2주'], s = await scan('qa:newby', function (c) { var R = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var t = r._mailRaw ? mailTs(r, c.ci) : r._calcStartTs || 0, nx = (c.rows || [])[i + 1]; if (!t || t < t00() - 70 * DAY || t > t00() + 40 * DAY || (nx && +nx._level > +r._level)) return; R.push([t, r._mailRaw ? 1 : 0]); }); return { project: bare(c.project), R: R }; }), end = Math.min(per[1], t00() + DAY - 1);
        var L = s.list.map(function (p) { var A = (p.R || []).filter(function (x) { return x[0] >= per[0] && x[0] <= end; }); return { p: p.project, m: A.filter(function (x) { return x[1]; }).length, g: A.filter(function (x) { return !x[1]; }).length }; }).filter(function (x) { return x.m + x.g; }).sort(function (a, b) { return b.m + b.g - a.m - a.g; });
        return '🆕 **' + per[2] + '(' + md(per[0]) + '~' + md(end) + ')에 시작한 업무가 많은 프로젝트**' + (L.length ? '\n\n| 순위 | 프로젝트 | 합계 | 메일에서 생긴 업무 | 간트 일정 업무 |\n|---|---|---|---|---|\n' + L.slice(0, 15).map(function (x, i) { return '| ' + [i + 1, x.p, x.m + x.g, x.m, x.g].join(' | ') + ' |'; }).join('\n') + (L.length > 15 ? '\n\n외 ' + (L.length - 15) + '개' : '') : '\n\n없습니다.') + '\n\n한 메일이 여러 프로젝트에 들어가면 각각 셉니다.' + T0;
    };
    // 👆 터치가 없는(주요자재에 터치 부품이 안 적힌) 모델
    window._qaNoTouch = async function (q) {
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), A = [], U = []; var mine = function (x) { return !/^[-–\s]*$/.test(String(x || '')); };
        (g && g.srcs || []).forEach(function (s) { var td = (s.open ? window.tabData : s.td) || {}; (td.projectModels || []).forEach(function (m) { if (!m) return; var X = (m.materials || []).filter(function (x) { return mine(x.ktkPn) || mine(x.description); }), T = X.filter(function (x) { return /TOUCH|TSP/i.test(x.category) && /touch|tsp|pct|flamingo|hideep|eeti|ilitek/i.test(x.category + ' ' + x.description) && !/^GLASS/i.test(x.description || ''); }), nm = bare(s.file) + (m.unitId ? ' ' + m.unitId : ''); if (!X.length) U.push(nm); else if (!T.length) A.push([nm, String(m.KTK모델명 || m.KTKPN || '-'), X.map(function (x) { return x.category; }).join(', ')]); }); });
        return '👆 **터치가 없는 모델** — 주요자재를 적은 모델 중 터치 부품이 안 적힌 것 ' + A.length + '개' + (A.length ? '\n\n| 프로젝트 · 모델 | KTK 모델 | 적힌 부품 |\n|---|---|---|\n' + A.slice(0, 30).map(function (x) { return '| ' + x.map(function (y) { return cut(y, 60); }).join(' | ') + ' |'; }).join('\n') : '') + (U.length ? '\n\n주요자재가 비어 있어 알 수 없는 모델 ' + U.length + '개: ' + cut(U.join(' · '), 400) : '') + '\n\n터치 부품을 아직 안 적은 것일 수도 있습니다.' + T0;
    };
    // 🏭 올해(지난해) 양산 단계가 이미 시작된 프로젝트
    window._qaMpDone = async function (q) {
        var d = await views(); if (!d) return null; var y = new Date().getFullYear() - (/작년|지난해/.test(q) ? 1 : 0), a = +new Date(y, 0, 1), b = Math.min(+new Date(y + 1, 0, 1) - 1, t00() + DAY - 1), L = []; d.V.forEach(function (v) { (v.ms || []).forEach(function (m) { if (/MASS|(^|[^A-Z])MP([^A-Z]|$)|양산/i.test(m.name) && m.at >= a && m.at <= b) L.push([ymd(m.at + 36e5), v.name, m.name, v.pm || '-']); }); }); L.sort();
        return '🏭 **' + y + '년에 양산 단계가 시작된 프로젝트** — ' + L.length + '개' + (L.length ? '\n\n| 시작 | 프로젝트 | 단계 | PM |\n|---|---|---|---|\n' + L.slice(0, 25).map(function (x) { return '| ' + x.map(cell).join(' | ') + ' |'; }).join('\n') : '\n\n진행 중인 프로젝트 ' + d.V.length + '개의 간트에는 올해 이미 시작한 양산 단계가 없습니다.') + '\n\n간트에 적힌 일정 기준입니다. 완료 처리해 목록에서 뺀 프로젝트는 세지 못합니다.' + T0;
    };
    // 📦 포장·라벨처럼 멤버 칸에 없는 일은 누가 하나 — 메일의 할 일에 이름이 가장 많이 나온 사람
    window._qaWhoDoes = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length || ns.length > 3) return null; var W = askWords(q).filter(function (w) { return !/누구|누가|담당|설계|프로젝트|책임|맡/.test(w) && !ns.some(function (n) { return n.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); }); if (!W.length) return null; var G = W.map(synOf), N = {}, ex = {};
        var L = await mailsOf('who:' + W.join(','), ns, 200, function (o) { var h = (o.n + ' ' + o.c + ' ' + o.d).toLowerCase(); return G.every(function (g) { return g.some(function (x) { return h.indexOf(x) >= 0; }); }); });
        L.forEach(function (r) { (String(r.d).match(/[가-힣]{2,4}(?=\s*(책임|매니저|팀장|이사|과장|대리|담당자))/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i && !/담당|관련|각|해당|수신/.test(x); }).forEach(function (x) { N[x] = (N[x] || 0) + 1; ex[x] = ex[x] || r; }); }); var K = Object.keys(N).sort(function (a, b) { return N[b] - N[a]; }).slice(0, 5); if (!L.length) return null;
        var B2 = (window.tabData || {}).addressBook || [], dp = function (n) { var a = B2.filter(function (x) { return x.name === n; })[0]; return a && a.dept ? '(' + a.dept + ')' : ''; };
        return '👤 **' + ns.join(' · ') + ' — "' + W.join(' ') + '" 일을 맡은 사람**\n\n' + (K.length ? '메일의 할 일에 이름이 많이 나온 순서입니다.\n' + K.map(function (k, i) { return (i + 1) + '. **' + k + '**' + dp(k) + ' ' + N[k] + '번 — 예: ' + md(ex[k].t) + ' ' + cut(ex[k].n, 40); }).join('\n') : '할 일에 이름이 적힌 메일이 없습니다.') + '\n\n관련 메일 ' + L.length + '건에서 센 것이고, 정해진 담당자 칸이 아닙니다.' + T0;
    };
    // 📆 작년·올해에 걸친 프로젝트 수
    window._qaYearProj = async function (q) {
        var d = await views(); if (!d) return null; var y = new Date().getFullYear() - (/재작년/.test(q) ? 2 : /작년|지난\s*해/.test(q) ? 1 : 0), a = +new Date(y, 0, 1), b = +new Date(y + 1, 0, 1) - 1, L = d.V.filter(function (v) { return v.pg && v.pg.first <= b && v.pg.last >= a; }), N = L.filter(function (v) { return v.pg.first >= a; }), no = d.V.filter(function (v) { return !v.pg; }).length; L.sort(function (x, z) { return x.pg.first - z.pg.first; });
        return '📆 **' + y + '년** 일정이 있는 프로젝트 — 앱에 남아 있는 진행 중 ' + d.V.length + '개 중 **' + L.length + '개** (그해에 시작한 것 ' + N.length + '개)' + (L.length ? '\n\n| 시작 | 프로젝트 | PM |\n|---|---|---|\n' + L.slice(0, 40).map(function (v) { return '| ' + [ymd(v.pg.first + 36e5), v.name, v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 40 ? '\n\n외 ' + (L.length - 40) + '개' : '') : '') + '\n\n이미 끝나서 앱에 없거나 완료로 바꾼 프로젝트는 안 들어 있어, 실제로 한 개수는 더 많을 수 있습니다.' + (no ? ' 단계 날짜가 없는 ' + no + '개도 뺐습니다.' : '') + ' 제품 전체 이력은 프로젝트 목록 화면이 더 정확합니다.\n\n_(간트 단계 날짜 — AI 호출 0회)_';
    };
    // 🎌 휴일 — 앱의 공휴일 + 사람이 등록한 휴일
    window._qaHoliday = async function (q) {
        var n0 = new Date(), y = n0.getFullYear(), mo = n0.getMonth(), t0 = t00(), w = /다음\s*달/.test(q) ? [+new Date(y, mo + 1, 1), +new Date(y, mo + 2, 1) - 1, '다음 달'] : /내년\s*\d{1,2}\s*월/.test(q) ? (function (k) { return [+new Date(y + 1, k - 1, 1), +new Date(y + 1, k, 1) - 1, '내년 ' + k + '월']; })(+/내년\s*(\d{1,2})\s*월/.exec(q)[1]) : /내년/.test(q) ? [+new Date(y + 1, 0, 1), +new Date(y + 2, 0, 1) - 1, '내년'] : /(?<!\d)(1[0-2]|[1-9])\s*월(?!\s*\d)/.test(q) ? (function (k) { var yy = k - 1 < mo ? y + 1 : y; return [+new Date(yy, k - 1, 1), +new Date(yy, k, 1) - 1, (yy > y ? '내년 ' : '') + k + '월']; })(+/(?<!\d)(1[0-2]|[1-9])\s*월(?!\s*\d)/.exec(q)[1]) : /올해|연말/.test(q) ? [t0, +new Date(y + 1, 0, 1) - 1, '올해 남은 동안'] : /(이번|다음)\s*(주|달)|오늘|내일/.test(q) ? week(q) : [t0, t0 + 60 * DAY, '앞으로 두 달']; if (!window.isHoliday) return null;
        var NM = { '01-01': '신정', '03-01': '삼일절', '05-05': '어린이날', '06-06': '현충일', '08-15': '광복절', '10-03': '개천절', '10-09': '한글날', '12-25': '성탄절' }, D7 = ['일', '월', '화', '수', '목', '금', '토'], K = window.KOR_HOLIDAYS || [], L = []; for (var t = new Date(w[0]); +t <= w[1]; t.setDate(t.getDate() + 1)) { var s = ymd(+t + 36e5); if (window.isHoliday(s)) L.push([s, D7[t.getDay()], NM[s.slice(5)] || (K.indexOf(s) >= 0 ? '공휴일(명절·대체공휴일 등)' : '앱에 등록한 휴일')]); }
        var wk = L.filter(function (x) { return x[1] !== '토' && x[1] !== '일'; }).length; return '🎌 **' + w[2] + '(' + md(w[0]) + '~' + md(w[1]) + ') 휴일** — ' + (L.length ? L.length + '일 (평일에 쉬는 날 ' + wk + '일)\n' + L.map(function (x) { return '- ' + x[0] + ' (' + x[1] + ') ' + x[2]; }).join('\n') : '없습니다 (토·일 제외).') + '\n\n앱의 공휴일과 캘린더에 등록한 휴일만 봤습니다. 회사가 따로 정한 휴무는 그룹웨어 공지를 확인해 주세요.\n\n_(AI 호출 0회)_';
    };
    // ⚖️ 일이 많은지 — 팀 안에서 견줌
    window._qaLoad = async function (q) {
        await ident(); var p = person(q), t0 = t00(); if (p.missing && !p.name) return null;
        var s = await scan('qa:load', function (c) { var o = {}; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; if (String(r[c.ci.status] || '').trim() === '완료') return; var mail = !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)), st = r._calcStartTs || 0; if (mail && (st < t0 - 14 * DAY || st > t0 + DAY)) return; var late = !!(window._ganttIsOverdue && window._ganttIsOverdue(r, c.ci, t0)); if (!mail && !late) return; rowWho(r, c.meta, c.members3).split(',').forEach(function (n) { n = n.trim(); if (!n) return; var x = o[n] = o[n] || { m: 0, l: 0 }; if (mail) x.m++; else x.l++; }); }); return { project: bare(c.project), o: o }; });
        var W = {}; s.list.forEach(function (x) { Object.keys(x.o || {}).forEach(function (n) { var y = W[n] = W[n] || { m: 0, l: 0, p: [] }; y.m += x.o[n].m; y.l += x.o[n].l; if (x.o[n].m) y.p.push([x.o[n].m, x.project]); }); }); var K = Object.keys(W).sort(function (a, b) { return W[b].m - W[a].m; }), me = p.name, r = K.indexOf(me); if (r < 0) return '⚖️ **' + me + '** 님 담당으로 최근 2주에 들어온 메일 업무가 진행 중 프로젝트 ' + s.list.length + '개에 없습니다. 개요의 담당자 칸에 이름이 없으면 셀 수 없습니다.\n\n_(AI 호출 0회)_'; var avg = K.reduce(function (a, k) { return a + W[k].m; }, 0) / K.length, mw = W[me]; mw.p.sort(function (a, b) { return b[0] - a[0]; });
        var two = K.filter(function (k) { return k !== me && k.length >= 3 && q.indexOf(k) >= 0; }); if (two.length) { var T2 = [me].concat(two).sort(function (a, b) { return W[b].m - W[a].m; }); return '⚖️ 최근 2주에 담당으로 들어온 메일 업무로 보면 **' + T2[0] + '** 님이 ' + (W[T2[0]].m === W[T2[1]].m ? '같습니다' : '더 많습니다') + '\n\n| 이름 | 메일 업무(2주) | 전체 순위 | 지연 | 많이 온 프로젝트 |\n|---|---|---|---|---|\n' + T2.map(function (n) { var o = W[n]; o.p.sort(function (a, b) { return b[0] - a[0]; }); return '| ' + [n, o.m, (K.indexOf(n) + 1) + '/' + K.length, o.l, o.p.slice(0, 3).map(function (x) { return x[1] + ' ' + x[0]; }).join(', ')].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n둘이 같이 담당으로 적힌 업무는 양쪽에 셌고, 건수만으로 일의 크기는 알 수 없습니다.\n\n_(진행 중 프로젝트 ' + s.list.length + '개 — AI 호출 0회)_'; } return '⚖️ **' + me + '** 님 — 최근 2주에 담당으로 들어온 메일 업무 **' + mw.m + '건**, ' + K.length + '명 중 **' + (r + 1) + '번째**로 많습니다 (평균 ' + avg.toFixed(1) + '건, ' + (mw.m / (avg || 1)).toFixed(1) + '배)\n- 일이 온 프로젝트 ' + mw.p.length + '개: ' + mw.p.slice(0, 5).map(function (x) { return x[1] + ' ' + x[0]; }).join(', ') + (mw.p.length > 5 ? ' 외' : '') + '\n\n| 순위 | 이름 | 메일 업무(2주) | 프로젝트 | 지연 |\n|---|---|---|---|---|\n' + K.slice(0, 12).map(function (k, i) { return '| ' + [i + 1, k === me ? '**' + k + '**' : k, W[k].m, W[k].p.length, W[k].l].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n같은 메일이 여러 프로젝트에 들어가거나 담당이 둘이면 각각 셌습니다. 건수만으로 일의 크기는 알 수 없습니다.\n\n_(진행 중 프로젝트 ' + s.list.length + '개 — AI 호출 0회)_';
    };
    // 📔 그 날 우리 팀이 한 일
    window._qaTeamDay = async function (q) {
        await ident(); var t0 = t00(), t = /그저께|그제/.test(q) ? t0 - 2 * DAY : /어제/.test(q) ? t0 - DAY : t0, ds = ymd(t + 36e5), D = await window.dailyLoadDay(ds) || [], my = roster().filter(function (r) { return String(r.key || '').toLowerCase() === meKey(); })[0] || {}, tm = roster().filter(function (r) { return r.active !== false && r.key && (!my.team || r.team === my.team); }), W = [], done = {};
        D.forEach(function (o) { var k = String(o.key || o.userKey || '').toLowerCase(), r = roster().filter(function (x) { return String(x.key || '').toLowerCase() === k; })[0], n = (r && r.name) || o.name || k, I = (o.items || []).filter(function (x) { return x && (x.name || x.note); }); if (!I.length) return; done[n] = 1; W.push('**' + n + '** ' + I.length + '건\n' + I.slice(0, 8).map(function (x) { return '- ' + cut(x.name, 50) + (x.project ? ' — ' + bare(x.project) : '') + (x.note ? '\n  - 한 일: ' + cut(x.note, 140) : '') + (x.next ? '\n  - 할 일: ' + cut(x.next, 100) : '') + (x.issue ? '\n  - 막힌 일: ' + cut(x.issue, 100) : ''); }).join('\n') + (I.length > 8 ? '\n- 외 ' + (I.length - 8) + '건' : '')); });
        var no = tm.filter(function (r) { return !done[r.name]; }).map(function (r) { return r.name; });
        return '📔 **' + ds.slice(5) + ' 우리 팀이 한 일** — 일일 노트를 적은 사람 ' + W.length + '명' + (W.length ? '\n\n' + W.join('\n\n') : '') + (no.length ? '\n\n안 적은 사람 ' + no.length + '명: ' + no.join(', ') : '') + '\n\n_(일일 노트 그대로 — AI 호출 0회)_';
    };
    // 🗣 고객(바깥 회사)이 요구한 것 — 우리 회사 주소가 아닌 사람이 보낸 메일 업무
    window._qaCustAsk = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V), w = /이번\s*(주|달)|지난\s*주|오늘/.test(q) ? week(q) : null, SUP = /boe|csot|auo|innolux|inx\b|hideep|shirun|ul\.com|ul\b|sgs|intertek/i; if (!ns.length) ns = [bare(window.currentDriveFileName)]; ns = ns.slice(0, 4);
        var s = await scan('qa:custask:' + ns.join('|'), function (c) { var L = []; if (ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw) return; var sd = String(r._mailRaw.sender || ''), dm = (/@([a-z0-9.\-]+)/i.exec(sd) || [])[1] || ''; if (!dm || /kortek/i.test(dm)) return; var x = window._mailContentParse(r[c.ci.content]) || {}; L.push({ t: r._calcStartTs || 0, n: pName(r), c: x.core || '', d: x.todo || '', f: sd.replace(/\s*<.*$/, '').replace(/"/g, ''), dm: dm.toLowerCase(), i: c.open ? i : -1, ask: /요청|요구|문의|필요|원함|희망|request|change/i.test((x.core || '') + (x.todo || '')) }); }); return { project: bare(c.project), L: L }; });
        return ns.map(function (n) { var L = ((s.list.filter(function (x) { return x.project === n; })[0] || {}).L || []).filter(function (x) { return x.ask && (!w || (x.t >= w[0] && x.t <= w[1])); }).sort(function (a, b) { return b.t - a.t; }), by = {}; L.forEach(function (x) { by[x.dm] = (by[x.dm] || 0) + 1; }); var K = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }), A = L.filter(function (x) { return !SUP.test(x.dm); }), S3 = L.filter(function (x) { return SUP.test(x.dm); }); return '🗣 **' + n + '** — 회사 밖 사람이 보낸 요청 **' + L.length + '건**' + (w ? ' (' + w[2] + ')' : '') + (K.length ? '\n- 보낸 곳: ' + K.slice(0, 6).map(function (k) { return k + ' ' + by[k]; }).join(' · ') : '') + (A.length ? '\n' + A.slice(0, 10).map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + '**' + cut(x.n, 42) + '** (' + cut(x.f, 24) + ' · ' + x.dm + ') — ' + cut(x.c, 150); }).join('\n') + (A.length > 10 ? '\n- 외 ' + (A.length - 10) + '건' : '') : '\n- 간트에 들어온 메일 중에는 없습니다.') + (S3.length ? '\n- 부품 공급사·인증 기관으로 보이는 곳의 메일 ' + S3.length + '건은 뺐습니다.' : ''); }).join('\n\n') + '\n\n보낸 주소가 우리 회사가 아닌 메일이라 고객이 아닌 협력사가 섞일 수 있고, 우리 직원이 전달한 고객 요청은 빠집니다.\n\n_(간트에 들어온 메일 그대로 — AI 호출 0회)_';
    };
    // 🏷 라벨 종류 — 라벨사양서의 자재코드로
    window._qaLabelKinds = async function (q) {
        var g = await window._qaSourcesFor(q), s = (g && g.srcs || [])[0]; if (!s) return null; var D = ((s.open ? window.tabData : s.td) || {}).documents || {}, M = {}, docs = 0; Object.keys(D).filter(function (k) { return /^label-spec/.test(k); }).forEach(function (k) { var u = (k.split('#')[1] || '').trim(), rd = (/@([^#]+)/.exec(k) || [])[1] || '', V = D[k].revisions || { R1: D[k] }; Object.keys(V).forEach(function (rv) { var I = (V[rv] && V[rv].labelItems) || []; if (I.length) docs++; I.forEach(function (x) { var c = String(x.code || '').trim() || String(x.sapDesc || x.position || '').trim(); if (!c) return; var o = M[c] = M[c] || { d: '', p: [], u: [], r: [] }; if (!o.d && x.sapDesc) o.d = x.sapDesc; if (x.position && o.p.indexOf(x.position) < 0) o.p.push(x.position); if (u && o.u.indexOf(u) < 0) o.u.push(u); if (rd && o.r.indexOf(rd) < 0) o.r.push(rd); }); }); });
        var K = Object.keys(M).sort(function (a, b) { return M[b].u.length - M[a].u.length || (a < b ? -1 : 1); }); if (!K.length) return '🏷 **' + s.file + '** 의 라벨사양서에 적힌 라벨이 없습니다.\n\n_(AI 호출 0회)_'; return '🏷 **' + s.file + '** 라벨은 자재코드로 **' + K.length + '종류**입니다\n\n| 자재 | 내역 | 부착 위치 | 모델 | 회차 |\n|---|---|---|---|---|\n' + K.map(function (k) { return '| ' + [k, cut(String(M[k].d).replace(/=$/, ''), 50) || '-', M[k].p.join(', ') || '-', M[k].u.join('·') || '-', M[k].r.join(', ') || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n모델·회차마다 쓰는 라벨이 다르고, 여기는 라벨사양서 ' + docs + '장을 모두 합쳐 겹치는 코드는 한 번만 셌습니다.\n\n_(문서 ▸ 라벨사양서 그대로 — AI 호출 0회)_';
    };
    // 📝 회의록 메일
    window._qaMinutes = async function (q) {
        var w = !dayRange(q, true) && /지난\s*주/.test(q) ? (function () { var a = week('이번 주'); return [a[0] - 7 * DAY, a[0] - 1, '지난 주']; })() : week(q), to = Math.min(w[1], t00() + DAY - 1), s = await scan('qa:minutes', function (c) { var L = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || !r._mailRaw) return; var sj = String(r._mailRaw.subject || ''), n = pName(r); if (!/회의록|회의\s*내용|minutes|weekly\s*(call|meet)|미팅\s*(내용|결과)/i.test(sj + ' ' + n)) return; var x = window._mailContentParse(r[c.ci.content]) || {}; L.push({ t: r._calcStartTs || 0, s: sj, c: x.core || '', d: x.todo || '', f: String(r._mailRaw.sender || '').replace(/\s*<.*$/, '').replace(/"/g, ''), p: bare(c.project), i: c.open ? i : -1 }); }); return { project: bare(c.project), L: L }; });
        var all = [], sn = {}; s.list.forEach(function (x) { all = all.concat(x.L || []); }); all.sort(function (a, b) { return b.t - a.t; }); var U2 = []; all.forEach(function (x) { var k = x.s + '|' + md(x.t); if (sn[k]) { if (sn[k].ps.indexOf(x.p) < 0) sn[k].ps.push(x.p); return; } x.ps = [x.p]; sn[k] = x; U2.push(x); }); var I = U2.filter(function (x) { return x.t >= w[0] && x.t <= to; }), lab = w[2]; var show = I.length ? I : U2.slice(0, 3);
        return '📝 **' + lab + ' 회의록·회의 내용 메일: ' + I.length + '통**' + (I.length ? '' : (show.length ? ' — 가장 최근 것을 보여 드립니다' : '')) + (show.length ? '\n' + show.slice(0, 8).map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + '**' + cut(x.s, 70) + '** (' + cut(x.f, 20) + ' · ' + x.ps.slice(0, 2).join(', ') + (x.ps.length > 2 ? ' 외 ' + (x.ps.length - 2) : '') + ')\n  - ' + cut(x.c, 170) + (x.d ? '\n  - 할 일: ' + cut(x.d, 130) : ''); }).join('\n') : '') + '\n\n제목이나 업무 이름에 회의록·Weekly call 같은 말이 든 메일만 찾았습니다.\n\n_(간트에 들어온 메일 — AI 호출 0회)_';
    };
    // 👥 프로젝트 멤버
    window._qaProjMembers = async function (q) {
        var d = await views(); if (!d) return null; var ns = await projNames(q, d.V); if (!ns.length || ns.length > 8) return null;
        var A = ns.map(function (n) { return d.V.filter(function (v) { return v.name === n; })[0]; }).filter(Boolean); if (!A.length) return null;
        return A.map(function (v) { var m = v.meta || {}, L = Object.keys(m).filter(function (k) { return /담당자$/.test(k) && k !== '프로젝트담당자' && String(m[k] || '').trim(); }); return '👥 **' + v.name + '** 담당 — PM **' + (v.pm || '안 적힘') + '**' + (L.length ? '\n' + L.map(function (k) { return '- ' + k.replace(/\s*담당자$/, '') + ': ' + cell(m[k]); }).join('\n') : '\n- 다른 멤버는 개요에 안 적혀 있습니다'); }).join('\n\n') + '\n\n_(프로젝트 개요의 멤버 그대로 — AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + A[0].name + ' 프로젝트 현황';
    };
    // 🔥 기간 안에 일이 가장 많은 프로젝트
    window._qaBusyProj = async function (q) {
        var w = week(q), a = w[0], b = w[1], past = Math.min(b, t00() + DAY - 1);
        var s = await scan('qa:busy:' + a + ':' + b, function (c) { var m = 0, t = {}, e0 = 0, L = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; var st = r._calcStartTs || 0, e = r._calcPlanTs || st, n = pName(r); if (!n) return; if (window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)) { if (st >= a && st <= past) { m++; if (L.length < 60) L.push({ n: n, t: st }); } } else if (String(r[c.ci.status] || '').trim() !== '완료' && e >= a && e <= b) e0++; }); L.sort(function (x, y) { return y.t - x.t; }); return { project: bare(c.project), m: m, e: e0, L: L.slice(0, 2), pm: String((c.meta || {}).프로젝트담당자 || '') }; });
        var R = s.list.filter(function (x) { return x.m || x.e; }).sort(function (x, y) { return y.m - x.m || y.e - x.e; }); if (!R.length) return '🔥 ' + w[2] + '에 들어온 메일 업무나 마감이 있는 프로젝트가 없습니다.';
        return '🔥 **' + w[2] + ' (' + md(a) + '~' + md(b) + ') 일이 가장 많은 프로젝트: ' + R[0].project + '** — 메일 업무 ' + R[0].m + '건, 마감 ' + R[0].e + '건\n\n| 프로젝트 | 새 메일 업무 | 마감 | PM | 최근 일 |\n|---|---|---|---|---|\n' + R.slice(0, 12).map(function (x) { return '| ' + [x.project, x.m, x.e, x.pm || '-', (x.L || []).map(function (y) { return cut(y.n, 24); }).join(', ') || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (R.length > 12 ? '\n\n외 ' + (R.length - 12) + '개' : '') + '\n\n메일 업무 수로 줄을 세웠습니다. 같은 메일이 여러 프로젝트에 들어간 것도 각각 셌습니다.\n\n_(진행 중 프로젝트 ' + s.list.length + '개 — AI 호출 0회)_';
    };
    // 🗓 "12월 4주차" — 그 달 1일이 든 주가 1주차(월요일 시작)
    window._qaMonthWeek = async function (q) {
        var m = /(?:(\d{1,2})\s*월|(이번|다음)\s*달)\s*(?:의\s*)?(\d|첫|둘|두|셋|세|넷|네|마지막)\s*(?:번)?\s*(?:째)?\s*주(?:차)?/.exec(q); if (!m) return null;
        var n = new Date(), y = n.getFullYear(), mo = m[1] ? +m[1] - 1 : n.getMonth() + (m[2] === '다음' ? 1 : 0); if (m[1] && mo < n.getMonth() - 6) y++; var f = new Date(y, mo, 1), base = +f - ((f.getDay() + 6) % 7) * DAY, k = { '첫': 1, '둘': 2, '두': 2, '셋': 3, '세': 3, '넷': 4, '네': 4 }[m[3]] || (m[3] === '마지막' ? Math.floor((+new Date(y, mo + 1, 0) - base) / (7 * DAY)) + 1 : +m[3]); var a = base + (k - 1) * 7 * DAY, b = a + 7 * DAY - 1, all = /우리\s*팀|모든|전체/.test(q);
        await ident(); var s = await scan('qa:mweek:' + a + (all ? ':all' : ''), function (c) { var S = [], D = [], M = []; (c.rows || []).forEach(function (r, i) { if (!i || !r || r._level === undefined) return; var st = r._calcStartTs || 0, e = r._calcPlanTs || st, n = pName(r); if (!n || (!st && !e)) return; if (r._level === 0) { var s0 = (r._startForced && r._explicitStartTs) || st || e, e1 = Math.max(s0, (r._planForced && r._explicitPlanTs) || e || st); if (s0 <= b && e1 >= a) S.push({ n: n, s: s0, e: e1 }); return; } /* 단계 날짜는 현황 화면과 같이 사람이 적은 값 먼저 */ var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; if (String(r[c.ci.status] || '').trim() === '완료') return; var mail = !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)), o = { p: bare(c.project), n: n, t: e, i: c.open ? i : -1, w: rowWho(r, c.meta, c.members3) }; if (e >= a && e <= b) (mail ? M : D).push(o); }); return { project: bare(c.project), S: S, D: D, M: M }; }, !all);
        var D = [], M = []; s.list.forEach(function (x) { D = D.concat(x.D || []); M = M.concat(x.M || []); }); var by = function (x, z) { return x.t - z.t; }; D.sort(by); M.sort(by); var P2 = s.list.filter(function (x) { return (x.S || []).length; });
        return '🗓 **' + (mo % 12 + 1) + '월 ' + k + '주차 (' + md(a) + '~' + md(b) + ')** — ' + (all ? '우리 팀' : '내가 멤버인') + ' 프로젝트 ' + s.list.length + '개' + '\n\n**마감인 업무** ' + D.length + '건' + (D.length ? '\n\n| 마감 | 업무 | 프로젝트 |\n|---|---|---|\n' + D.slice(0, 20).map(function (x) { return '| ' + [md(x.t), (x.i >= 0 ? '#G' + x.i + ' ' : '') + cut(x.n, 45), x.p].map(cell).join(' | ') + ' |'; }).join('\n') + (D.length > 20 ? '\n\n외 ' + (D.length - 20) + '건' : '') : '') + (M.length ? '\n\n**메일에서 들어온 업무** ' + M.length + '건\n' + M.slice(0, 8).map(function (x) { return '- ' + md(x.t) + ' ' + (x.i >= 0 ? '#G' + x.i + ' ' : '') + cut(x.n, 45) + ' — ' + x.p; }).join('\n') : '') + (P2.length ? '\n\n**그 주의 단계**\n' + P2.slice(0, 15).map(function (x) { return '- ' + x.project + ': ' + x.S.slice(0, 4).map(function (z) { return cell(z.n) + ' (' + md(z.s) + '~' + md(z.e) + ')'; }).join(', '); }).join('\n') : '') + '\n\n그 달 1일이 든 주를 1주차로 셌습니다. 그룹웨어 일정은 "그룹웨어 일정" 이라고 따로 물어 주세요.\n\n_(간트 날짜 그대로 — AI 호출 0회)_';
    };
    // 🤝 결정할 것이 많은 프로젝트 — 최근 30일과 그 전을 나눠 센다
    window._qaDecideTop = async function (q) {
        var d = await views(); if (!d) return null; var L = d.V.filter(function (v) { return v.decide.length + v.oldDecide; }).sort(function (a, b) { return b.decide.length - a.decide.length || b.oldDecide - a.oldDecide; }); if (!L.length) return null;
        return '🤝 결정·요청이 가장 많은 프로젝트: **' + L[0].name + '** — 최근 30일 ' + L[0].decide.length + '건 (그 전 것 ' + L[0].oldDecide + '건)\n\n| 프로젝트 | 최근 30일 | 그 전 | PM | 최근 예 |\n|---|---|---|---|---|\n' + L.slice(0, 15).map(function (v) { return '| ' + [v.name, v.decide.length, v.oldDecide, v.pm || '-', v.decide.slice(0, 2).map(function (x) { return cut(x.name || x.title, 30); }).join(', ')].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 15 ? '\n\n외 ' + (L.length - 15) + '개' : '') + '\n\n간트에서 상태가 결정·요청인 업무와 이슈 카드를 셌습니다. 이미 정해진 것을 안 닫았으면 많게 나옵니다.\n\n_(화면 **프로젝트 현황**과 같은 계산 — AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + L[0].name + ' 프로젝트 현황';
    };
    // 🏁 단계(마일스톤) 날짜가 빈 프로젝트
    window._qaNoStageDate = async function (q) {
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), MS = window.DOC_MILESTONES || []; if (!MS.length) return null;
        var R = (g && g.srcs || []).map(function (s) { var o = (((s.td || (s.open ? window.tabData : null) || {}).summary || {}).milestones || {}), m = MS.filter(function (x) { var y = o[x.stage] || {}; return !y.date && !y.actualDate; }); return { f: s.file, pm: (s.meta || {}).프로젝트담당자 || '-', m: m, n: MS.length - m.length }; }), F = R.filter(function (x) { return !x.m.length; }).length, L = R.filter(function (x) { return x.m.length; }).sort(function (a, b) { return a.n - b.n || (a.pm < b.pm ? -1 : 1); }), by = {};
        L.forEach(function (x) { by[x.pm] = (by[x.pm] || 0) + 1; });
        return '🏁 마일스톤 날짜가 비어 있는 프로젝트: **' + L.length + '개** (모두 적힌 것 ' + F + '개)\n- PM별: ' + Object.keys(by).sort(function (a, b) { return by[b] - by[a]; }).map(function (k) { return k + ' ' + by[k]; }).join(' · ') + '\n\n| 프로젝트 | PM | 적힌 단계 | 빈 단계 |\n|---|---|---|---|\n' + L.slice(0, 40).map(function (x) { return '| ' + [x.f, x.pm, x.n + '/' + MS.length, x.m.length > 4 ? x.m.slice(0, 3).map(function (y) { return y.label; }).join(', ') + ' 외 ' + (x.m.length - 3) : x.m.map(function (y) { return y.label; }).join(', ')].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > 40 ? '\n\n외 ' + (L.length - 40) + '개' : '') + '\n\n프로젝트 개요 ▸ 마일스톤에서 채울 수 있습니다. 화면 **프로젝트 현황**의 막대는 간트의 단계 줄로 그려서, 여기가 비어 있어도 나옵니다.\n\n_(AI 호출 0회)_';
    };
    // 📔 일일 노트 — 이번 주(또는 지난 주·어제·오늘) 안 적은 사람
    window._qaNoteMissing = async function (q) {
        await ident(); var t0 = t00(), dw = (new Date().getDay() + 6) % 7, one = /오늘/.test(q) ? t0 : /어제/.test(q) ? t0 - DAY : 0, off = /지난\s*주/.test(q) ? -7 : 0, a = one || t0 + (off - dw) * DAY, b = one || Math.min(a + 6 * DAY, t0), days = [];
        for (var d = a; d <= b; d += DAY) { var dd = ymd(d + 36e5), w = new Date(d + 36e5).getDay(); if (w && w !== 6 && !(window.isHoliday && window.isHoliday(dd))) days.push(dd); } if (!days.length) return '📔 그 기간은 쉬는 날뿐입니다.';
        var M = {}, ms = days.map(function (x) { return x.slice(0, 7); }).filter(function (x, i, s) { return s.indexOf(x) === i; }); for (var i = 0; i < ms.length; i++) { var by = await window.dailyLoadMonth(ms[i] + '-01') || {}; Object.keys(by).forEach(function (k) { M[k.toLowerCase()] = Object.assign(M[k.toLowerCase()] || {}, by[k]); }); }
        var my = roster().filter(function (r) { return r.me || String(r.key || '').toLowerCase() === meKey(); })[0] || {}, T = roster().filter(function (r) { return r.active !== false && r.key && (!my.team || r.team === my.team); }).map(function (r) { var h = days.filter(function (x) { return (M[String(r.key).toLowerCase()] || {})[x]; }); return { n: r.name, h: h }; });
        var no = T.filter(function (x) { return !x.h.length; }), some = T.filter(function (x) { return x.h.length && x.h.length < days.length; }), full = T.filter(function (x) { return x.h.length === days.length; }), nm = function (L) { return L.map(function (x) { return x.n; }).join(', ') || '없음'; };
        return '📔 **일일 노트** ' + (one ? days[0].slice(5) : (off ? '지난 주' : '이번 주') + ' (' + days.map(function (x) { return x.slice(5); }).join(', ') + ')') + ' — ' + (my.team || '명단') + ' ' + T.length + '명\n- 하루도 안 적음 **' + no.length + '명**: ' + nm(no) + (some.length ? '\n- 일부만 적음 ' + some.length + '명: ' + some.map(function (x) { return x.n + '(' + x.h.map(function (y) { return y.slice(5); }).join('·') + '만)'; }).join(', ') : '') + '\n- 모두 적음 ' + full.length + '명: ' + nm(full) + '\n\n휴가·출장인지는 여기서 알 수 없습니다. 오늘 것은 아직 안 적었을 수 있습니다.\n\n_(일일 노트 파일이 있는지만 봄 — AI 호출 0회)_';
    };
    window._qaPlannerHelp = async function (q) { var h = P.help.filter(function (x) { return x.re.test(q); })[0]; return h.t + '\n\n_(앱 화면 안내 — AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- 내 상황판\n- 프로젝트 현황'; };
    window._qaPlannerOpen = async function (q) {
        var pj = /현황/.test(q);
        if (pj && window.openProjectStatus) window.openProjectStatus(); else if (window.switchTab) window.switchTab('planner'); else return null;
        return (pj ? '🚦 프로젝트 현황' : '🗂 업무 플래너 상황판') + ' 화면을 열었습니다.';
    };

    // ── 17회차 ──────────────────────────────────────────────────────────
    var PAIRS = [['패널', /^panel$/i, /^panel$/i], ['AD 보드', /^ad board$/i, /^ad board$/i], ['컨버터', /^converter$/i, /^converter$/i], ['터치 컨트롤러', /^touch ctrl$/i, /^touch controller$/i]];
    window._qaSpecMismatch = async function (q) {
        var all = /모든|전체|우리\s*팀|프로젝트들/.test(q), g = await window._qaSourcesFor(all ? '모든 프로젝트 업무' : q), R = [], chk = 0;
        var key = function (v) { var s = String(v || '').replace(/\[[^\]]*\]/g, ' ').replace(/^\s*\d{6}[\s_]*/, '').trim(), m = /PBA[^>]*>\s*(?:VIDEO\s*,)?\s*([A-Z0-9\-]+)/i.exec(s); return (m ? m[1] : s.split(/[\s,(\n\/]/)[0]).toUpperCase(); };
        (g && g.srcs || []).forEach(function (s) {
            var td = s.td || (s.open ? window.tabData : null) || {};
            (td.projectModels || []).forEach(function (m) {
                var sp = (td.briefSpecByUnit || {})[m.unitId || '']; if (!Array.isArray(sp)) return;
                PAIRS.forEach(function (p) {
                    var a = (m.materials || []).filter(function (x) { return p[1].test(String(x.category || '').trim()) && /[A-Za-z0-9]{3}/.test(x.description || ''); })[0];
                    var b = sp.filter(function (r) { return r && p[2].test(String(r.category || '').trim()) && /[A-Za-z0-9]{3}/.test(r.modelA || ''); })[0];
                    if (!a || !b) return; chk++;
                    var ka = key(a.description), kb = key(b.modelA); if (ka.indexOf(kb) === 0 || kb.indexOf(ka) === 0 || String(a.description).toUpperCase().indexOf(kb) >= 0 || String(b.modelA).toUpperCase().indexOf(ka) >= 0) return;
                    R.push([s.file, m.unitId || '-', p[0], a.description, b.modelA]);
                });
            });
        });
        return '🔍 개요(주요자재)와 고객 사양이 다르게 적힌 부품: **' + R.length + '곳** (둘 다 적힌 ' + chk + '곳을 비교)' + (R.length ? '\n\n| 프로젝트 | 모델 | 부품 | 개요 ▸ 주요자재 | 고객 사양 |\n|---|---|---|---|---|\n' + R.slice(0, 30).map(function (x) { return '| ' + x.map(function (v) { return cut(v, 45); }).join(' | ') + ' |'; }).join('\n') : '')
            + '\n\n패널·AD 보드·컨버터·터치 컨트롤러의 이름만 견줍니다. 한쪽이 비어 있으면 빠집니다. 어느 쪽이 맞는지는 담당자가 정해야 합니다.' + (all ? '' : '\n다른 프로젝트까지 보려면 "모든 프로젝트에서 개요랑 고객 사양 안 맞는 곳".') + '\n\n_(AI 호출 0회)_';
    };
    window._qaRisksAll = async function (q) {
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), D = 30, lim = ymd(t00() - D * DAY), T = (window.QA_RISK_THEMES || []).map(function (t) { return { n: t.n, re: t.re, L: [], P: {} }; }), seen = {}, etc = 0;
        (g && g.srcs || []).forEach(function (s) {
            (s.gd || []).forEach(function (r) {
                if (!Array.isArray(r)) return;
                var t = String(r[(s.ci || {}).content] || ''), m = /\[문제점\]\s*([^\n]+)/.exec(t), d = (/(20\d\d-\d\d-\d\d)/.exec(t) || [])[1] || '';
                if (!m || d < lim || /^\s*(없음|-|해당)/.test(m[1])) return;
                var k = m[1].trim(), h = T.filter(function (y) { return y.re.test(k); })[0];
                if (!seen[k]) { seen[k] = 1; if (h) h.L.push({ d: d, t: k, f: s.file }); else etc++; }
                if (h) h.P[s.file] = 1;
            });
        });
        T = T.filter(function (t) { return t.L.length; }).sort(function (a, b) { return b.L.length - a.L.length; }); if (!T.length) return null;
        return '⚠️ 최근 ' + D + '일 메일에서 가장 자주 나온 문제: **' + T[0].n + '** (' + T[0].L.length + '건, 프로젝트 ' + Object.keys(T[0].P).length + '개)\n\n| 문제 | 건수 | 프로젝트 | 최근 예 |\n|---|---|---|---|\n'
            + T.map(function (t) { t.L.sort(function (a, b) { return a.d < b.d ? 1 : -1; }); return '| ' + [t.n, t.L.length, Object.keys(t.P).length, t.L[0].d.slice(5) + ' ' + cut(t.L[0].t, 60) + ' (' + cut(t.L[0].f, 24) + ')'].map(cell).join(' | ') + ' |'; }).join('\n')
            + '\n\n- 같은 문제 문장은 여러 프로젝트에 있어도 한 번만 셌고, 주제로 못 나눈 것이 ' + etc + '건 있습니다.\n- 메일 분석이 적은 [문제점]만 봤습니다. 많이 나온 순서이지 심각한 순서는 아닙니다.\n\n_(진행 중 프로젝트 ' + g.srcs.length + '개 — AI 호출 0회)_\n\n💡 같이 보면 좋은 것\n- ' + T[0].L[0].f + ' 리스크 세 가지';
    };
    window._qaTrips = async function (q) {
        if (window._gwEnsureLogin) { var l = await window._gwEnsureLogin(function () {}); if (l && l.ok === false) return '🏢 그룹웨어에 로그인되어 있지 않아 확인하지 못했습니다.'; }
        var d; try { d = await (await fetch(B + '/gw/approval/search?onlyApprovalForm=0&duration=3&limit=50&keyword=' + encodeURIComponent('출장'))).json(); } catch (e) { return null; }
        var nt = function (v) { return String(v || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); }, lim = ymd(t00() - 45 * DAY);
        var L = (d.items || []).map(function (x) { return { t: nt(x.title), f: nt(x.formName), w: x.drafter || '-', a: String(x.at || '').slice(0, 10), s: /COMPLETE/i.test(x.status || x.docStatus || '') ? '완료' : '진행 중' }; }).filter(function (x) { return /출장\s*신청/.test(x.f) && x.a >= lim; }), nT = namesIn(q)[0], mT = []; if (nT) { L = L.filter(function (x) { return x.w.indexOf(nT) >= 0 || x.t.indexOf(nT) >= 0; }); mT = (await mailsOf('trip', null, 30, function (o) { return /출장|귀국|복귀/.test(o.n + ' ' + o.c + ' ' + o.d) ? 1 : 0; })).filter(function (r) { return (r.se + ' ' + r.c + ' ' + r.d).indexOf(nT) >= 0; }); }
        var ev = [];
        try { var dw = (new Date().getDay() + 6) % 7, r = await (await fetch(B + '/gw/events?from=' + ymd(t00() - dw * DAY) + '&to=' + ymd(t00() + (6 - dw) * DAY))).json(); ev = (r.events || []).filter(function (e) { return /출장|trip/i.test(e.title || ''); }); } catch (e) { ev = []; }
        return '✈️ ' + (nT ? '**' + nT + '** 님 ' : '') + '최근 45일 출장 신청서: **' + L.length + '건**' + (L.length ? '\n\n| 신청자 | 올린 날 | 결재 | 제목 |\n|---|---|---|---|\n' + L.map(function (x) { return '| ' + [x.w, x.a, x.s, cut(x.t, 80)].map(cell).join(' | ') + ' |'; }).join('\n') : '')
            + (ev.length ? '\n\n이번 주 그룹웨어 일정 중 출장: ' + ev.map(function (e) { return cell(e.title); }).join(', ') : '\n\n이번 주 그룹웨어 일정에는 출장이 없습니다.')
            + (mT.length ? '\n\n**출장 이야기가 나온 메일** ' + mT.length + '건\n' + mT.slice(0, 6).map(function (r) { return mline(r, r.c); }).join('\n') : '')
            + '\n\n⚠️ **실제로 언제 가 있는지는 여기서 알 수 없습니다** — 출장 날짜는 신청서 본문에 있습니다. 전자결재에서 문서를 열어 확인해 주세요.\n\n_(그룹웨어 전자결재 검색 — AI 호출 0회)_';
    };
    window._qaVina = async function (q) {
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), lim = ymd(t00() - 90 * DAY);
        var R = (g && g.srcs || []).map(function (s) {
            var L = []; (s.gd || []).forEach(function (r) { if (!Array.isArray(r)) return; var t = String(r[(s.ci || {}).content] || ''), d = (/(20\d\d-\d\d-\d\d)/.exec(t) || [])[1] || '', m = (/\[핵심내용\]\s*([^\n]+)/.exec(t) || [])[1] || ''; if (d >= lim && /VINA|비나|베트남/i.test(m) && /생산|양산|NPI|E3|P\.?P\b/i.test(m)) L.push([d, m]); });
            L.sort(function (a, b) { return a[0] < b[0] ? 1 : -1; }); return { f: s.file, L: L };
        });
        var cm = {}; R.forEach(function (x) { var o1 = {}; x.L.forEach(function (y) { if (!o1[y[1]]) { o1[y[1]] = 1; cm[y[1]] = (cm[y[1]] || 0) + 1; } }); });
        R.forEach(function (x) { x.L = x.L.filter(function (y) { return cm[y[1]] < 5; }); });      // 프로젝트 5개 이상에 똑같이 배분된 메일은 그 프로젝트 얘기가 아니다
        R = R.filter(function (x) { return x.L.length; }).sort(function (a, b) { return b.L.length - a.L.length; });
        return '🏭 최근 90일 메일에 **VINA 생산** 이야기가 있는 진행 중 프로젝트: **' + R.length + '개**' + (R.length ? '\n\n| 프로젝트 | 메일 | 가장 최근 내용 |\n|---|---|---|\n' + R.slice(0, 20).map(function (x) { return '| ' + [x.f, x.L.length, x.L[0][0].slice(5) + ' ' + cut(x.L[0][1], 110)].map(cell).join(' | ') + ' |'; }).join('\n') : '')
            + '\n\n앱 프로젝트에는 생산지를 적는 칸이 없어 메일 내용으로 찾은 것입니다(프로젝트 5개 이상에 똑같이 배분된 공통 메일은 뺐습니다). 양산 제품은 "Project list 에서 VINA 제품" 으로 물어 주세요.\n\n_(진행 중 프로젝트 ' + g.srcs.length + '개 — AI 호출 0회)_';
    };

    /** 질문에 우리 프로젝트의 고객사 이름이 홀로 있나(색인 캐시, 동기) */
    /** 두 글자 모델 이름(K2) — 파일 이름에 낱말로 있을 때만 */
    function code2(q) { var D = (window._projectIndexCache || {}).data, L = Array.isArray(D) ? D : (D && D.projects) || []; return (String(q).match(/(^|[^A-Za-z0-9])[A-Za-z]\d(?![A-Za-z0-9])/g) || []).some(function (x) { var t = x.replace(/[^A-Za-z0-9]/g, '').toUpperCase(); return L.some(function (e) { return (' ' + bare(e.file_name).toUpperCase().replace(/[_\s.,()\-]+/g, ' ') + ' ').indexOf(' ' + t + ' ') >= 0; }); }); }
    function custIn(q) { var D = (window._projectIndexCache || {}).data, L = Array.isArray(D) ? D : (D && D.projects) || [], tk = (String(q).match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).map(function (x) { return x.toUpperCase(); }); return tk.some(function (t) { return t !== 'LNW' && L.some(function (e) { return String(e.customer || String(e.file_name || '').split(/[_\s]/)[0]).split('>')[0].trim().toUpperCase() === t; }); }); }
    /** 질문에 우리 프로젝트 이름(파일 이름 낱말)이 있나(색인 캐시, 동기) */
    function projIn(q) { if (custIn(q) || code2(q)) return true; var D = (window._projectIndexCache || {}).data, L = Array.isArray(D) ? D : (D && D.projects) || [], N = L.map(function (e) { return ' ' + bare(e.file_name).toUpperCase().replace(/[_\s.,()]+/g, ' ') + ' '; }); return (String(q).replace(/([A-Za-z]{4,})(\d{2})(?!\d)/g, '$1$2 $1').match(/[A-Za-z][A-Za-z0-9]{2,}/g) || []).some(function (t) { return !/^(LNW|JIRA|BOM|PCB|MVD|TVD|TPR)$/i.test(t) && N.some(function (n) { return n.indexOf(' ' + t.toUpperCase() + ' ') >= 0 || (/^[A-Za-z]{5,}$/.test(t) && new RegExp(' ' + t.toUpperCase() + '\\d{1,3} ').test(n)); }); }); }
    /** 꼬리 질문인데 프로젝트를 안 적었고, 앞 답에 굵게 적힌 프로젝트가 하나뿐이며 열린 것이 아니면 그 이름 */
    function lastProj(q) {
        if (!/^\s*(그|거기|이거|이\s*중|위|방금|앞)/.test(q) || q.length > 60 || /#G\d|[A-Z]{3,}-\d|\d{6}/.test(q)) return ''; var t = String((lastAnswer() || {}).text || ''), D = (window._projectIndexCache || {}).data, L = Array.isArray(D) ? D : (D && D.projects) || [], on = bare(window.currentDriveFileName), H = L.map(function (e) { return bare(e.file_name); }).filter(function (n, i, a) { return n && a.indexOf(n) === i && t.indexOf('**' + n + '**') >= 0; });
        if (!H.length && /^\s*(그\s*프로젝트|거기)/.test(q)) H = L.map(function (e) { return bare(e.file_name); }).filter(function (n, i, a) { return n && a.indexOf(n) === i && t.indexOf(n) >= 0; });
        if (!H.length && PREV) H = [PREV];
        return H.length === 1 && H[0] !== on && String(q).indexOf(H[0]) < 0 ? H[0] : '';
    }
    var PREV = '';
    /** 질문에 우리 회사 사람 이름(명단 또는 주소록)이 있나 */
    function nameIn(q) { var p = person(q); return !!(p && p.name && String(q).indexOf(p.name) >= 0); }
    function route(q) {
        if (window._workMemMine && window._workMemMine(q)) return '';      // 요청한·요청받은 업무는 js/128
        if (!/#G|[A-Z]{3,}-\d/.test(q)) {
            if (/[A-Z]{3,6}-\d/i.test(q) && /(재촉|독촉|닦달|쪼아|푸시|빨리\s*하라)/.test(q)) return '_qaNudge';
            if (/카드/.test(q) && /(만들|추가해|생성|등록해)/.test(q) && !/명함|신용|법인|#G|어떻게/.test(q)) return '_qaCardHow';
            if (/주간\s*(보고|정리|업무\s*보고)/.test(q) && /(만들|써\s*줘|작성|뽑아)/.test(q) && !projIn(q) && !namesIn(q).length && !/메일|ppt|피피티|팀/i.test(q)) return '_qaMyWeekly';
            window.QA_MK_SHAPE = window.QA_MK_SHAPE || /(산업|전자|전기|테크|정밀|금속|메탈|파렛트|기업|케이블|이앤피|엘엔티|인컴|씨스템|시스템|화학|TECH|FENG)/i;
            if (q.length < 40 && !projIn(q) && (/(이|여기|AI)?\s*문답\s*(창|방)?.{0,10}(뭐|무엇|무슨|어떤).{0,8}(할\s*수|되|돼|가능|물어)|(너|넌|여기서?|이\s*(앱|창)(에서)?)\s*(는|은)?\s*(뭐|무엇|무슨\s*일|어떤\s*거).{0,6}(할\s*수\s*있|물어\s*(봐|볼)|가능)|뭐\s*물어(봐도|볼\s*수|보면)/.test(q))) return '_qaCanAsk';
            if (q.length < 40 && projIn(q) && /재료비|M\.?C\b/i.test(q) && /얼마(야|예요|에요|인가|임|지|죠|니)?\s*[?？]?$/.test(q) && !/재료비율|비율|기준|환율|늘|올라|비교|차이|BOM|제일|가장|[+＋]/i.test(q)) return '_qaMcNow';
            if (q.length < 70 && !projIn(q) && !custIn(q) && !/[A-Z]{4,6}-\d|우리\s*팀|내\s|이번|지난|오늘|최근|몇\s*(건|개)|그\s*(중|이슈)|위\s|일반적|#G|메일|시험\s*(결과|일정)|언제/.test(q) && window._qaSymptomHits(q).length && ((/이슈|불량|문제|증상|현상|사례/.test(q) && /(있었|있나|있어|본\s*적|겪|나온\s*적|발생한\s*적|것만)/.test(q)) || (/(원인|해결|대책)/.test(q) && /보통|주로|예전|그동안|어떻게|뭐(가|였|야)/.test(q) && /였|었|했|예전|보통/.test(q)) || (/패널|제조사/.test(q) && /제일|가장/.test(q) && /많이/.test(q)))) return '_qaSymptom';
            if (/^(내|나의|내가)?\s*결재\s*(할\s*(거|것|문서)|대기)(\s*문서)?(\s*(뭐|몇|있).{0,8})?[?？]?$/.test(q)) return '_qaMyApprIn';
            if (/^(내가?\s*)?아직\s*(답|답장|회신)\s*(안|못)\s*(한|준|보낸)\s*(메일|거|것)(\s*(뭐|있).{0,6})?[?？]?$/.test(q)) return '_qaReplyDue';
            if (projIn(q) && q.length < 35 && /다음\s*일정/.test(q) && /(언제|뭐|무엇|알려|보여)/.test(q) && !/누구|#G|메일/.test(q)) return '_qaNextStage';
            if (projIn(q) && q.length < 60 && /재료비|M\.?C\b/i.test(q) && !/환율|재료비율|BOM/i.test(q) && (/(?<![A-Z])R\s*\d.{0,10}(?<![A-Z])R\s*\d/i.test(q) || /왜\s*(올|비싸졌|늘|내렸)|리비전.{0,8}(비교|차이)|(뭐|무엇|어디)(가|서|이)?\s*(달라졌|바뀌었|바뀐|올랐|늘었)/.test(q))) return '_qaMcDiff';
            if (projIn(q) && q.length < 60 && /고객.{0,10}(물어볼|질문할|궁금해할|물을)/.test(q)) return '_qaCustPrep';
            if (projIn(q) && q.length < 50 && /누구(한테|에게|랑)\s*(확인|물어|연락)/.test(q) && !/메일|#G|이슈\s*[A-Z]/.test(q)) return '_qaAskWho';
            if (projIn(q) && q.length < 60 && /회의|미팅|콜/.test(q) && /(들어가|가기\s*전|전에|앞두|준비)/.test(q) && /알아야|정리|뭐\s*(봐|챙)|챙길|준비/.test(q) && !/회의실|잡아|예약|회의록/.test(q)) return '_qaAgenda';
            if (/^자재 \d{6} (대체|승인원|이슈|단가|제조사|모델|사용처)/.test(q)) return '_qaPartAsk';
            if (/(?<!\d)\d{6}(?!\d)/.test(q) && q.length < 36 && !/#G|메일|[A-Z]{4,6}-\d/.test(q) && (/대체할|대체품|대체재/.test(q) || (/승인원/.test(q) && /언제|올라왔|올렸/.test(q)) || (/\d\s*(개|대|EA)/i.test(q) && /사면|얼마/.test(q) && !/BOM|견적/.test(q)))) return '_qaPartAsk';
            if (namesIn(q).length && !projIn(q) && q.length < 40 && !/써\s*줘|초안|보내\s*줘|#G/.test(q)) { if (/연락처|전화\s*번호|(메일|이메일)\s*주소/.test(q) && !/에게|한테|업체|고객/.test(q)) return '_qaPersonCard'; if (namesIn(q).length === 1 && /(맡은|담당하는|담당|하는|무슨)\s*프로젝트/.test(q) && !/비교|이슈|일정|지연|마감|주로|몇\s*개/.test(q)) return '_qaPersonProj'; if (namesIn(q).length === 1 && /(마지막|제일\s*최근|가장\s*최근).{0,10}메일|메일.{0,10}마지막/.test(q)) return '_qaPersonMail'; if (namesIn(q).length === 1 && /담당\s*이슈/.test(q) && /남은|뭐/.test(q)) return '_qaPersonIssues'; }
            if (window._qaHowToHit(q) && !projIn(q) && !/(?<!\d)\d{6}(?!\d)/.test(q)) return '_qaHowTo';
            var iss9 = /이슈|jira|지라/i.test(q);
            if (!iss9 && q.length < 45 && !/#G|메일|써\s*줘|초안|연락|시험|불량/.test(q) && !/(?<!\d)\d{6}(?!\d)/.test(q)) {
                if ((/(제조사|메이커).{0,8}(안\s*적|없|빈|비어)/.test(q) && /부품|자재/.test(q)) || (/한\s*(업체|곳|군데|회사).{0,6}만/.test(q) && /부품|자재|사는/.test(q))) return '_qaMaker';
                if (mkTok(q).some(function (t) { return window.QA_MK_SHAPE.test(t) && !/코텍|KORTEK/.test(t); }) && ((/견적/.test(q) && /얼마|금액|가격/.test(q)) || /납품|공급하|부품|자재|하네스|커넥터|들어가|쓰이/.test(q)) && !/언제|늦|지연|입고|연락처|담당자|몇\s*종류/.test(q)) return '_qaMaker';
            }
            if (!iss9 && q.length < 45 && !/#G|메일|써\s*줘|초안|알람|결재/.test(q)) {
                if ((/노트/.test(q) && ((/(내가|나|내)/.test(q) && /(안\s*쓴|안\s*적은|빠진|빼먹)/.test(q) && /날|며칠/.test(q)) || (/막힌|막혀/.test(q) && /(아직|안\s*풀|남은)/.test(q)) || (projIn(q) && /(누가|누구|사람)/.test(q) && /쓴|적은/.test(q)))) || (/(내가|나|내)\s/.test(q) && /프로젝트/.test(q) && /(시간|비중)/.test(q) && /(많이|제일|비중)/.test(q)) || (/(하기로|한다고|할\s*거라고)/.test(q) && /(안\s*한|못\s*한|남은)/.test(q) && !projIn(q) && !namesIn(q).length)) return '_qaNotePick';
                if ((/문서/.test(q) && /(덜|안)\s*(채|차|쓴|적)/.test(q) && projIn(q)) || (/도면/.test(q) && /(리비전|\brev)/i.test(q) && projIn(q) && !/언제|바뀐|차이|이력/.test(q)) || (docWord(q) && /리비전|\brev/i.test(q) && /몇|최신|어디까지|마지막/.test(q))) return '_qaDocRev';
            }
            if (iss9 && q.length < 45 && !namesIn(q).length && !/[A-Z]{3,6}-\d|#G|댓글|메일|카드|초안|써\s*줘|등록|바꿔|번역/i.test(q) && ((/(빨리|빠르게)\s*(닫|끝|해결|처리)/.test(q) && /누가|누구|사람/.test(q)) || (/월별|달별|달마다|매달/.test(q) && /닫|생|몇|추이/.test(q)) || (/재발|다시\s*열|재오픈/.test(q) && !/방지|대책/.test(q)) || (/(해결책|해결\s*방법|대책).{0,8}(없|안)|고치지\s*않/.test(q) && /닫|끝/.test(q)) || (/크리티컬/.test(q) && /평균|며칠째/.test(q)) || (window.QA_ISSUE_COMP.filter(function (x) { return x[1].test(q); }).length >= 2 && /많|비교|몇/.test(q)) || (/몇\s*(개|건)/.test(q) && window.QA_ISSUE_COMP.some(function (x) { return x[1].test(q); }) && /관련|이슈\s*몇/.test(q) && !/이번|지난|오늘|어제|남은|열린/.test(q)))) return '_qaIssueStat';
            if (/^앞 메일 표에서/.test(q)) return '_qaMailTail';
            if (!iss9 && q.length < 50 && !/#G|메일|등록|알람|알려\s*줘\s*\d|예약|연차|휴가|불량|시험/.test(q) && /(\d{1,3}|한|두|세|네)\s*(영업일|근무일|일|주일|주|개월|달)\s*(을|를)?\s*(뒤|후|이후|지나|있다가|전|이전|앞|거꾸로|역산|빼)/.test(q) && (/(언제|며칠|몇\s*월|무슨\s*요일|날짜)/.test(q)) && (/거꾸로|역산|부터|에서|하면|(영업|근무)일/.test(q)) && !/왔|했|있었|누가/.test(q)) return '_qaDateCalc';
            if (!iss9 && !/#G|써\s*줘|초안|결재/.test(q) && q.length < 45 && ((/메일/.test(q) && ((/(답장|회신|답)\S*\s*(안|못)/.test(q) && /오래/.test(q) && !projIn(q) && !/보낸/.test(q)) || (/(날짜|일정|납기)/.test(q) && /(달라|정해|알려\s*달)/.test(q) && /(나|내|저)(한테|에게|게)/.test(q)) || (/참조/.test(q) && /빼|말고|제외/.test(q)) || (/영어|영문/.test(q) && /온|받은/.test(q) && !/번역|요약/.test(q)) || (/첨부/.test(q) && /만|있는/.test(q) && /오늘|어제|이번|지난|최근/.test(q) && !projIn(q)) || (/(제일|가장)\s*많이/.test(q) && /오간|오고|주고/.test(q) && !/업체|회사|고객|사람|누구|공급/.test(q)) || (/우리\s*팀/.test(q) && /(밖|외부|사외)(으로|로)/.test(q) && /보낸/.test(q)))) || (/마지막(으로)?|최근에/.test(q) && /연락/.test(q) && /언제/.test(q) && !projIn(q) && !namesIn(q).length))) return '_qaMailPick';
            if (!iss9 && /(UL|CE|CB|FCC|ROHS|TUV|SABS)\s*인증/i.test(q) && /프로젝트|제품/.test(q) && /(받은|나온|끝난|통과).{0,14}(아직|안\s*받|못\s*받|나눠)|아직인/.test(q) && !projIn(q)) return '_qaCertSplit';
            if (!iss9 && /제품/.test(q) && !/#G|메일|디지키|마우저|digi|mouser|라이브러리|PARTS|FET|저항|콘덴서|커넥터|부품|불량|시험|가격|단가|재고|수명|보고|출고|샘플|이번|지난|오늘|어제|내일/.test(q) && !/(?<!\d)\d{6}(?!\d)/.test(q) && (/\d\s*(인치|")|\d\s*V(?![A-Za-z])|\d\s*(니트|nit|cd)|커브|곡면|curved/i.test(q) || (/(4\s*K|UHD|QHD|FHD)/i.test(q) && /뭐|어떤|다|전부|있|담당|누구|제일|가장|몇/.test(q)) || /단종|EOL/i.test(q) && /몇|뭐|어떤|목록|있/.test(q) || (namesIn(q).length && /담당/.test(q) && /몇\s*개|목록|뭐|어떤|다\s/.test(q)) || (/(UL|CE|CB|FCC|ROHS|TUV|SABS)\s*인증/i.test(q) && /있는|없는|된|받은/.test(q)) || (prodCust(q, (window._plData || {}).rows || []) && /비교|한눈|사양|스펙/.test(q)))) return '_qaProdPick';
            if (projIn(q) && !iss9 && q.length < 40 && /(돼|되나|되지|됩니까|되나요|될까|가능|괜찮|쓸\s*수|버티|견디|들어가)/.test(q) && !/#G|메일|시험|테스트|부품|자재|언제|왜|몇/.test(q) && (/(영하|영상|마이너스|-)?\s*\d{1,3}\s*(도|℃)/.test(q) || /\d{2,3}\s*V(?![A-Za-z])|볼트|콘센트/i.test(q) || (/입력|꽂|신호|연결|해상도/.test(q) && /4\s*K|UHD|QHD|FHD|1080|720p/i.test(q)) || window.QA_CAN_WORDS.some(function (x) { return x[1].test(q); }))) return '_qaCanUse';
            if (projIn(q) && !iss9 && /자재비|재료비|원가/.test(q) && window.QA_BOM_PARTS.some(function (x) { return x[1].test(q); }) && /퍼센트|%|비중|비율|빼|제외/.test(q)) return '_qaBomCalc';
            if (projIn(q) && !iss9 && !/메일|#G|시험|견적|만들었|출고|회의/.test(q)) {
                var dae9 = /\d\s*(대|세트|셋트|pcs)/i.test(q);
                if ((dae9 && /필요|들어가|소요|만들려면|자재비|재료비|원가/.test(q)) || (/BOM|자재|부품/i.test(q) && /(단가|가격).{0,6}(없|빠진|안\s*적|비어|빈)|중국산|국산|원산지|제조국/.test(q)) || (/BOM/i.test(q) && /몇\s*(줄|행)|종류별|구성|분류별/.test(q)) || (/재료비|자재비|원가/.test(q) && ((/환율/.test(q) && /\d\s*원/.test(q)) || (unitsIn(q).length >= 2 && /차이|왜|비싸/.test(q))))) return '_qaBomCalc';
            }
            if (/위험|리스크|걱정|불안/.test(q) && /(제일|가장|우리\s*팀)/.test(q) && /프로젝트/.test(q) && !projIn(q) && !namesIn(q).length && !/메일|카드|#G/.test(q)) return '_qaTeamRisk';
            if (namesIn(q).length === 1 && /프로젝트/.test(q) && /(괜찮|문제\s*없|위험|잘\s*(되|돼|가))/.test(q) && !/#G|메일/.test(q)) return '_qaPersonRisk';
            if (iss9 && /(진전|진척|움직임|변화|업데이트|댓글)\S*\s*(이|가)?\s*(없|안)/.test(q) && !/#G|[A-Z]{3,}-\d|내\s|담당/.test(q) && !namesIn(q).length) return '_qaStaleIssue';
            if (/(바쁠|바빠질|바쁜|일이?\s*많|몰릴|몰리)/.test(q) && /(이번|다음)\s*주/.test(q) && /(사람|누구|누가)/.test(q)) return '_qaBusyWhen';
            if (/승인\S*\s*(나면|되면|받으면|떨어지면)/.test(q) && /(끝|완료|진행|출고|양산)/.test(q) && !/결재|승인원|#G/.test(q)) return '_qaWaitApproval';
            if (/(간밤|밤새|퇴근)/.test(q) && /고객/.test(q) && /(온|왔|보낸)/.test(q) && !/#G/.test(q)) return '_qaMailTime';
            if (/(진행\s*(상황|상태)|현황|상황|요약)/.test(q) && /한\s*줄/.test(q) && (projIn(q) || /프로젝트/.test(q)) && !iss9 && !namesIn(q).length && !/#G|팀|씩|마다|모든|전체|메일/.test(q)) return '_qaOneLine';
            if (termIn(q) && /(뭐야|뭔가|무슨\s*뜻|뜻|약자|뭐\s*하는|무엇|뭔지|설명)/.test(q) && q.length < 34 && !projIn(q) && !/기준|레벨|등급|규격|방법|차이|언제|누구|일정|가장|최근|메일|값|몇|얼마|\d{6}|#G|중에/.test(q)) return '_qaTerm';
            if (projIn(q) && iss9 && /왜/.test(q) && /많/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaWhyMany';
            if (projIn(q) && /(포장|박스|파[레렛]트|팔[레렛]트|상자)/.test(q) && /몇\s*(개|대|세트)/.test(q) && !iss9 && !/#G|언제|이슈|시험|자재|뭐/.test(q)) return '_qaPackQty';
            if (/생일/.test(q) && !/메일|#G|등록|알람/.test(q)) return '_qaBirthday';
            if (/(결재|기안|E\.?C\.?O|품의|의뢰서|신청서|결과서)/i.test(q) && /(제일|가장|많이|자주|순위|랭킹)/.test(q) && /(사람|누구|누가)/.test(q) && !/양식|오래|#G/.test(q)) return '_qaApprRank';
            if (/결재/.test(q) && /(누가|누구)/.test(q) && /(붙잡|잡고|갖고|멈춰|묶여)/.test(q) && !namesIn(q).length && !/#G/.test(q)) return '_qaMyOpenDraft';
            if (/어제|오늘|이번\s*주|지난\s*주/.test(q) && /(푼|해결한|해결된|끝낸|닫은)\s*(문제|이슈|일)/.test(q) && !iss9 && !projIn(q) && !namesIn(q).length && !/#G|메일|카드|노트/.test(q)) return '_qaSolvedIn';
            if (/(내가|제가|내|나)\s/.test(q) && /(올린|기안|상신)/.test(q) && /(결재|기안|문서)/.test(q) && /(안\s*끝|진행\s*(중|상황|상태)|현황|미완|안\s*된|남은|덜\s*된)/.test(q) && !/#G|작성|써\s*줘/.test(q)) return '_qaMyOpenDraft';
            if (/출장/.test(q) && /(가는데|가기\s*전|가면|준비|챙길|갈\s*때)/.test(q) && /(확인|볼|챙|준비|체크|물어)/.test(q) && !namesIn(q).length && !/신청|기안|결재|비용|#G/.test(q)) return '_qaTripPrep';
            if (/(미팅|회의)/.test(q) && /(물어볼|질문할|확인할|준비할?|챙길|논의할)\s*(거|것|내용|사항|안건|게)?/.test(q) && !/회의록|메일|예약|회의실|#G|일정\s*잡/.test(q) && (projIn(q) || /LNW|고객/i.test(q))) return '_qaMeetPrep';
            if (/(proto|프로토)\s*\.?\s*[a-e](?![a-z])|(^|\s)(ES|PP|E3)(\s|$)/i.test(q) && /몇\s*(대|개|세트|장)|수량/.test(q) && !iss9 && !/단계|프로젝트|업무|남은|일\s|메일|#G|언제/.test(q)) return '_qaBuildQty';
            if (/리드\s*타임|lead\s*time|발주\S*\s*(하면|넣으면)?\s*(언제|며칠|얼마나|몇\s*주)|주문하면\s*(언제|며칠|얼마나)/i.test(q) && !/#G|\d{6}|sap/i.test(q)) return '_qaLeadTime';
            if (/(통관|서류|문서|도면|승인원|자재|부품|비용|예산|고객|답)\S*\s*(때문에|땜에|에)?\s*(멈춘|멈춰|막힌|막혀|걸린|걸려|못\s*하고|지연)/.test(q) && !iss9 && !/#G|몇|누구|누가|카드/.test(q)) return '_qaStuckBy';
            if (/(받아야|못\s*받은|받을)\s*(할\s*)?(돈|대금|금액|비용)|(돈|대금|미수금)\S*\s*(받아야|못\s*받|받을|남)/.test(q) && !/#G|답/.test(q)) return '_qaReceivable';
            if (/(나가야|출고해야|보내야|선적해야)/.test(q) && dayRange(q, false) && !/메일|답|회신|#G/.test(q)) return '_qaShipNext';
            if (/^(가리킬 앞 줄 없음)$/.test(q)) return '_qaNoRow';
            if (projIn(q) && /다음\s*단계\s*(전|까지|들어가기\s*전|시작\s*전)/.test(q) && !iss9 && !/며칠|몇|남은|#G|메일/.test(q)) return '_qaBeforeNext';
            if (projIn(q) && /다음\s*단계/.test(q) && /(언제|뭐|무엇|알려|보여|며칠)/.test(q) && !iss9 && !/전에|까지|남은\s*업무|프로젝트들|누구|#G|메일/.test(q)) return '_qaNextStage';
            if (projIn(q) && iss9 && /(최근|최신|마지막|새로)/.test(q) && /\d\s*(개|건)|하나|최신|등록된/.test(q) && !namesIn(q).length && !/누구|어때|상태|달|#G|[A-Z]{3,}-\d|닫힌|해결|끝난|많|비슷|작년|카드|왜|대책|원인/.test(q)) return '_qaProjLatest';
            if (namesIn(q).length === 1 && /막힌|막혀|막힘/.test(q) && !iss9 && !/#G|노트|일일|보고|카드|(이번|지난)\s*(주|달)|간트|업무/.test(q)) return '_qaPersonBlocked';
            if (projIn(q) && /막힌|막힘|막혀/.test(q) && /(누가|누구)/.test(q) && !/#G|카드/.test(q)) return '_qaWhoUnblock';
            if (/^작년\s*(이맘때|같은\s*(때|기간))\S*\s*(비교|대비)/.test(q)) return '_qaNoCompare';
            if (/(proto|프로토|시제품|양산|(^|\s)(es|pp|mp))\s*[a-e]?/i.test(q) && /(문제|이슈|불량)/.test(q) && /(랑|와|과|하고|비교|달라|다른|차이|vs)/i.test(q) && /(때|단계|비교|차이|달라)/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaStageTrouble';
            if (/같은\s*(부품|자재|스펙|내역)/.test(q) && /(공급사|공급업체|제조사|업체|메이커)/.test(q) && /(다른|다르|달라)/.test(q)) return '_qaSameSpecMaker';
            if (/(메일|첨부|자료)/.test(q) && /(빠뜨|누락|빼먹|깜빡|다시\s*보낸|재송부|재전송)/.test(q) && !/#G|써\s*줘|초안|보내\s*줘/.test(q) && !iss9) return '_qaResent';
            if (/(시험|테스트|신뢰성)/.test(q) && /(합격|통과|붙은)/.test(q) && /(불합격|떨어|실패|탈락|못\s*한)/.test(q) && !/#G/.test(q)) return '_qaTestSplit';
            if (/프로젝트/.test(q) && /(새로|새롭게|신규|추가된|새)\s*(생긴|생겼|시작|들어온|추가|등록된|프로젝트|프로젝트)/.test(q) && !/만들|등록해|열어|메일|이슈|담당|PM|업무|문의|많은/i.test(q) && q.length < 40) return '_qaNewProj';
            if (/(내가|나|제가)\s/.test(q) && /(답장|답|회신)/.test(q) && /(늦|오래|느린|느리)/.test(q) && !/#G|써\s*줘|기다/.test(q)) return '_qaMySlow';
            if (/고객/.test(q) && /(피드백|요청|의견|지적)/.test(q) && /(반영|처리|적용|대응)\S*\s*(안|못)|(안|못)\s*(반영|처리|적용|대응)|미반영/.test(q) && !/#G/.test(q)) return '_qaCustChange';
            if (/누가\s*(하고|맡고|맡아|처리하고|보고|진행하고|챙기고)/.test(q) && !iss9 && !/#G|\d{6}|프로젝트|결재|지금\s*뭐/.test(q)) return '_qaWhoDoing';
            if (/\S\s+(온|들어온)\s*(거|것)\s*(있|없)/.test(q) && !/(공지|게시)/.test(q) && askWords(q).length && !iss9 && !namesIn(q).length && !/(메일|오늘|어제|이번|지난|아침|밤|고객|회의록|결재|#G)/.test(q)) return '_qaAnyTopic';
            if (projIn(q) && /왜/.test(q) && /(깨졌|깨진|부서졌|떨어졌|망가졌|안\s*됐|안\s*된|안\s*돼|꺼졌|나갔대)/.test(q) && !iss9 && !/#G|메일|\d{6}/.test(q)) return '_qaWhyAbout';
            if (/언제\s*(쯤\s*)?(끝나|나와|나오|돼|되나|되지|마무리|완료)/.test(q) && !iss9 && !/(양산|단계|프로젝트\s*(가|는)?\s*언제|#G|메일|결재|휴가|출장|회의|BOM|이번|다음|일정|마일스톤|샘플\s*언제)/.test(q) && askWords(q).length >= (projIn(q) ? 1 : 2)) return '_qaWhenTopic';
            if (namesIn(q).length === 1 && /(어디\s*(야|있|계시|갔|임)|자리에\s*있|출근\s*(했|함))/.test(q) && !/#G|메일|파일|자료|프로젝트/.test(q)) return '_qaWhereIs';
            if (/(누구한테|누구에게|누구보고)\s*(부탁|요청|시켰|시키|했|말했|맡겼|보냈)/.test(q) && !/#G|써\s*줘|물어/.test(q) && !iss9) return '_qaAskedWhom';
            if (doneKind(q) && /(나|어|니|지|까|대|음|남|었|됨)\s*[?？]?$/.test(q) && !iss9 && !namesIn(q).length && !/(왜|몇|언제|누가|누구|뭐|무슨|어디|얼마|어떻게|문제|신뢰성|답|회신|결재|노트|일일|메일|프로젝트|#G|\d{6}|지난|이번|오늘|어제|단계|양산)/.test(q)) return '_qaDoneYet';
            if (projIn(q) && /번호|뭐야|알려|몇/.test(q) && window.QA_REF_NO.some(function (x) { return x[1].test(q); }) && !/#G|수량|몇\s*(대|개|건)|언제|써\s*줘|프로젝트\s*코드/.test(q)) return '_qaRefNo';
            if (/(이메일|메일)\s*주소|연락처/.test(q) && (custIn(q) || /\blnw\b/i.test(q)) && !namesIn(q).length && !/우리\s*팀|업체|공급/.test(q)) return '_qaCustContacts';
            if (/첨부|파일/.test(q) && /(큰|용량|대용량|무거운)/.test(q) && /메일|온|받은/.test(q) && !/#G|보내|써\s*줘/.test(q)) return '_qaBigFiles';
            if (/할\s*일|업무|해야\s*할/.test(q) && /(순서|우선\s*순위|계획)\S*\s*(잡아|짜|정해|세워|정리)/.test(q) && dayRange(q, false) && !projIn(q) && !/프로젝트\s*계획|오늘/.test(q)) return '_qaTopMust';
            if (/(^|\D)\d{6}(?!\d)/.test(q) && /(들어가는|들어간|쓰는|쓰이는|쓰인|사용하는|사용된)\s*(제품|모델|프로젝트|곳|데)/.test(q) && !/sap|#G/i.test(q)) return '_qaCodeWhere';
            if (projIn(q) && /해상도/.test(q) && /(HDMI|\bDP\b|DVI|RGB)/i.test(q) && !iss9 && !/메일|#G|EDID/i.test(q)) return '_qaResOf';
            if (/패널/.test(q) && /단종/.test(q) && /(되면|하면|시에?|영향)/.test(q) && /(프로젝트|모델|영향|제품)/.test(q) && !projIn(q) && !/메일|일정|소식/.test(q)) return '_qaPartGroup';
            if (/ECO/i.test(q) && /(몇\s*(번|건|개)|건수|얼마나|목록|정리|(이번|지난|저번)\s*(달|주).*(만|보여|뭐|있|알려|[?？]|ECO\s*$))/i.test(q) && !/ECO\d|#G|기안|올려|써\s*줘|대기|진행\s*중/i.test(q)) return '_qaEcoCount';
            if (projIn(q) && /(인증서?|성적서|UL|CB|FCC)/i.test(q) && /번호/.test(q) && !/#G|라벨/.test(q)) return '_qaCertNo';
            if (namesIn(q).length === 1 && /(휴가|연차|반차)/.test(q) && /(언제|며칠|갔|가나|있)/.test(q) && !/신청|남은|결재|내\s/.test(q)) return '_qaPersonOff';
            if (/(영업|제품\s*보증|품질|구매|생산|시제품)\S*(에|한테|에게|팀에|쪽에)/.test(q) && /(부탁|요청|물어|의뢰)\S*\s*(한|했|본|봤)?/.test(q) && /(답|회신|왔|받았|됐)/.test(q) && !/우리한테|저희한테|나한테|써\s*줘|#G/.test(q)) return '_qaDeptAsked';
            if ((q.match(/(^|\D)\d{6}(?!\d)/g) || []).length >= 2 && /(차이|달라|다른|다르|비교|뭐가|같은\s*(거|것)|똑같)/.test(q) && !/재고|가격|단가|비싸|비싼|싼|싸|#G|BOM\s*(차이|비교)|50\d{4}/.test(q)) return '_qaCodeDiff';
            if (projIn(q) && unitsIn(q).length >= 2 && /(같은|똑같|동일|공용|다른|달라|차이)/.test(q) && /(유리|글라스|glass|패널|panel|LCM|컨버터|보드|터치|TSP|하네스|케이블|커버|베이스|박스|포장)/i.test(q) && !iss9 && !/메일|#G|사양|문제/.test(q)) return '_qaUnitPart';
            if (/(조용한|뜸한|연락\s*(이\s*)?(없는|끊긴|안\s*오는))/.test(q) && /(고객사?|거래처|바이어)/.test(q) && !projIn(q)) return '_qaQuietCust';
            if (/(혼난|혼났|욕\s*먹|독촉|재촉|지적\s*(받|당|많)|쪼이|칭찬|잘됐다|잘\s*했다|좋다고|만족(한|했)|고맙다)/.test(q) && !/써\s*줘|초안|#G/.test(q) && !namesIn(q).length && !(/고객/.test(q) && /재촉|독촉/.test(q))) return '_qaTone';
            if (projIn(q) && /(펌웨어|F\/?W|firmware)/i.test(q) && /(버전|최신|지금|현재)/.test(q) && /(뭐|무엇|몇|어떤|알려|지금|현재|최신)/.test(q) && !/#G|보냈|보내|전달|써\s*줘|이슈|문제/.test(q)) return '_qaFwNow';
            if (projIn(q) && /(누구랑|누구하고|누구와|누구한테|누구에게|어디에|어디랑)/.test(q) && /(얘기|이야기|연락|문의|물어|말하|협의|상의)/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaWhoToAsk';
            if (iss9 && /(작년|지난해|전년)/.test(q) && /(늘|줄|많|비교|증가|감소|대비|보다)/.test(q) && !/카드|[A-Z]{3,}-\d/.test(q)) return '_qaIssueYoY';
            if (/(꼭|반드시|무조건|제일\s*중요한)/.test(q) && /(해야|할\s*(거|것|일)|챙길|끝내야)/.test(q) && dayRange(q, false) && !projIn(q) && !/메일|#G/.test(q)) return '_qaTopMust';
            if (projIn(q) && /(회의|미팅)/.test(q) && /(얘기|이야기|말)\S*\s*(뭐|뭘|어떤|무슨|해야)/.test(q) && !/회의실|예약|등록|#G/.test(q)) return '_qaAgenda';
            if (/^\s*(그|이|위|앞)\s*(메일|업무|것|거|답|목록)?(들)?/.test(q) && /할\s*일(들)?\s*만|할\s*일(만|을|들)?\s*(모아|뽑아|추려)/.test(q) && /할\s*일:/.test(String((lastAnswer() || {}).text || ''))) return '_qaPrevTodos';
            if (docWord(q) && !iss9 && !/메일|결재|ECO|기안|보냈|첨부|써\s*줘|작성해|만들어\s*줘|열어|#G|일정|언제|\d{1,2}\s*월/.test(q) && /(안\s*(쓴|쓰|적|만든|올린)|쓴|썼|작성|어디까지|얼마나|몇\s*(장|개)|없는|비어|아직|상태|진행)/.test(q)) return '_qaDocState';
            if (/라벨/.test(q) && !projIn(q) && /몇\s*(장|개|종)/.test(q) && !/샘플\s*라벨|메일|#G/.test(q)) return '_qaDocState';
            if (/메일/.test(q) && /(밤|새벽|아침|저녁|오전|오후|퇴근\s*(후|하고|이후))/.test(q) && /(온|왔|들어온|받은|도착)/.test(q) && !/써\s*줘|답장|초안|#G|알람|알림/.test(q)) return '_qaMailTime';
            if (/메일/.test(q) && /주소록/.test(q) && /(없는|안\s*(적힌|있는|등록)|미등록|모르는)/.test(q)) return '_qaMailUnknown';
            if (/지원\s*해상도/.test(q) && !/#G|메일|EDID/i.test(q) && (projIn(q) || /이\s*프로젝트|지금|여기/.test(q) || !/프로젝트/.test(q))) return '_qaResOf';
            if (/(jira|지라)/i.test(q) && /코드/.test(q) && /(잘못|틀린|틀렸|맞는지|맞나|맞아|점검|확인|중복|겹치|겹친)/.test(q) && !/[A-Z]{3,}-\d/.test(q)) return '_qaJiraCodeCheck';
            if (projIn(q) && !iss9 && !/#G|\d{6}|재고|입고|메일|차이|비교|문제|불량|바뀐|SAP/i.test(q) && ((/(BOM|부품|자재)/i.test(q) && /(제조사|메이커)\s*별/.test(q)) || (/단가|부품|자재/.test(q) && /(제일|가장)\s*비싼|비싼\s*(순|부품|자재)/.test(q) && !/재료비|M\.?C\b|원가/i.test(q)) || (bomKind(q) && /(종류|목록|몇\s*(종|개)|뭐\s*(들어|써|쓰|있)|어떤\s*(거|것)|들어가는|들어간)/.test(q)))) return '_qaBomStat';
            if (/(손\s*(을\s*)?(놓|뗀|안\s*대)|방치|멈춰\s*있|멈춘|움직임\s*(이\s*)?없|놀고\s*있)/.test(q) && /프로젝트/.test(q) && !projIn(q)) return '_qaIdleProj';
            if (/(끝낸|끝난|마친|해낸|완료한|이룬)\s*(제일\s*|가장\s*)?(큰|굵직|주요|중요)\S*\s*(일|거|것|건|성과)?|성과/.test(q) && /(이번|지난|저번)\s*(달|주|분기)|올해|\d\s*월|분기/.test(q) && !projIn(q) && !/메일|보고서|써\s*줘/.test(q)) return '_qaBigDone';
            if (/(시험|신뢰성|테스트|인증)/.test(q) && /(시작|들어가|착수)/.test(q) && /(이번|다음|다다음)\s*(주|달)|내일|모레|요일/.test(q) && !projIn(q) && !iss9 && !/#G/.test(q)) return '_qaTestStart';
            if (/이슈\s*카드|카드/.test(q) && !/법인|신용|카드\s*(번호|결제|전표)|만들어\s*(줘|주|달)|등록|#G|상태별|내\s*(이슈\s*)?카드|제\s*카드|원인|이유|왜/.test(q) && (projIn(q) || namesIn(q).length === 1)) return '_qaCardsOf';
            if (/양산|\bMP\b/.test(q) && /(나란히|한눈에|비교|각각|표로|한번에)/.test(q) && projIn(q) && !/메일|#G|준비|이슈/.test(q)) return '_qaMpSide';
            if (projIn(q) && /(포장|패킹|packing)/i.test(q) && /(자재|부품|구성|목록)/.test(q) && /(뭐|무엇|어떤|들어|목록|알려|있|보여)/.test(q) && !/입고|언제|단가|가격|#G|문제|이슈/.test(q)) return '_qaPackMat';
            if (/(처음|새로|새)\s*(으로)?\s*(연락|메일|온|보낸|나타난|등장)/.test(q) && /(사람|분|담당자|누구|업체|연락처)/.test(q) && !/#G|코드|이슈/.test(q)) return '_qaNewPeople';
            if (/결재/.test(q) && /(나한테|내게|저한테|나에게|내\s*앞으로)/.test(q) && /(온|왔|들어온|올라온|받은)/.test(q) && !/메일|반려|써\s*줘/.test(q)) return '_qaMyApprIn';
            if (projIn(q) && /고객/.test(q) && /(요청|문의|질문|요구)/.test(q) && /(답|회신|응답|대답)\S*\s*(안|못|아직|없)|(안|못|아직)\s*(답|회신|나간|보낸|준)/.test(q) && !/#G|써\s*줘|초안/.test(q)) return '_qaCustNoReply';
            if (/(일일|노트)/.test(q) && /(노트|보고)/.test(q) && /(제일|가장)\s*(많|적|자주|꾸준)|많이\s*쓴|자주\s*쓴|꾸준/.test(q) && /(사람|누구|누가|팀원)/.test(q)) return '_qaNoteRank';
            if (/프로젝트/.test(q) && !projIn(q) && !iss9 && /(제일|가장)\s*(많이|자주)?\s*(손\s*댄|움직인|일한|작업한|만진|진행한|바빴)/.test(q) && !/메일|카드/.test(q)) return '_qaBusyProj';
            if (/(새로|처음|신규)/.test(q) && /(자재|부품)?\s*코드/.test(q) && /(나온|나왔|생긴|등장|뽑|등록된)/.test(q) && !/프로젝트\s*코드|신청|기안|\d{6}/.test(q)) return '_qaNewCodes';
            if (/(안\s*(적|정해|채|넣|고른)|비어|빈\s|빠진|미정|없는|안\s*정한)/.test(q) && !iss9 && !/메일|담당|#G|업무/.test(q)) { if (/프로젝트|모델/.test(q) && !projIn(q) && specField(q) && specField(q).n !== '전원') return '_qaSpecBlank'; if (projIn(q) && /(주요\s*)?(자재|부품)/.test(q) && !/재고|입고|단가|BOM/i.test(q)) return '_qaPartBlank'; if (/프로젝트/.test(q) && !projIn(q) && matKind(q) && !/재고|입고|단가|BOM|문제|불량|터치\s*(가|이)?\s*없/i.test(q)) return '_qaPartBlank'; }
            if (projIn(q) && matKind(q) && /(같은|똑같은|동일|공용)/.test(q) && /(프로젝트|모델|제품|어디|곳)/.test(q) && /(쓰|써|사용|들어)/.test(q) && !iss9 && !/문제|불량|메일|#G/.test(q)) return '_qaPartShare';
            if (/^\s*(그|이|저|위|앞)\s*(표\s*)?(중|중에|중에서|에서|가운데)/.test(q) && /(제일|가장|더)\s*(많|적|큰|작|높|낮|긴|짧)/.test(q) && tableCol(q)) return '_qaTablePick';
            if (/^\s*(그거|그것|이거|이것|그|이|저|위|앞)\s*(이슈|것|거)?(들)?\s*(은|는)?\s*(다|모두|전부|각각)?\s*언제\s*(등록|만들|생긴|올라|올린|나온)/.test(q)) return '_qaIssueDates';
            if (projIn(q) && !namesIn(q).length && /경위|히스토리|처음\s*(얘기|이야기|말|나온|나왔|언급)|언제\s*(처음|부터\s*(얘기|문제|나왔))|(중단|취소|보류|불량|지연|파손|문제)\S*\s*(거|건|것|일)?\s*(은|는)?\s*어떻게\s*(됐|되었|돼|되고)/.test(q) && !/써\s*줘|초안/.test(q)) return '_qaTrail';
            if (/(더|제일|가장)\s*(많|적)/.test(q) && /(어디|어느|누가|누구|중에|중\s|vs)/i.test(q)) { if (namesIn(q).length >= 2 && /프로젝트|이슈|jira/i.test(q)) return '_qaCmpPerson'; if (/(랑|하고|와|과|vs|,)/i.test(q) && projIn(q) && /이슈|메일|막힌|막힘|크리티컬/.test(q)) return '_qaCmpProj'; }
            if (/메일/.test(q) && iss9 && /(이슈|jira|지라)(는|가|은)?\s*(없|하나도|0)/i.test(q) && /프로젝트/.test(q)) return '_qaMailNoIssue';
            if (iss9 && /\d+\s*(개|건)\s*(이상|넘|초과)/.test(q) && /(담당자|사람|누구|누가)/.test(q)) return '_qaIssueHolders';
            if (/양산/.test(q) && /크리티컬|심각한\s*이슈/.test(q) && /프로젝트/.test(q) && !projIn(q)) return '_qaMpCrit';
            if (iss9 && durD(q) && /(넘게|이상|넘은|지난|째)/.test(q) && /(열려|열린|안\s*닫|안\s*끝|미해결|묵은)/.test(q) && !namesIn(q).length) return '_qaIssueOld';
            if (iss9 && TOPIC_RE.test(q) && /프로젝트\s*별/.test(q) && !projIn(q)) return '_qaIssueTopicBy';
            if (projIn(q) && !iss9 && TOPIC_RE.test(q) && /(안\s*한|안\s*끝난|남은|못\s*한|할)\s*(일|거|것|업무)/.test(q)) return '_qaProjTopicTodo';
        }
        if (NOT_RE.test(q) && namesIn(q).length === 1 && /(이슈|jira|지라)/i.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaJiraNot';
        if (/(말고|빼고|제외)/.test(q) && namesIn(q).length === 1 && /프로젝트/.test(q) && projIn(q)) return '_qaProjNot';
        if (/업무|할\s*일/.test(q) && /(마감|시작)/.test(q) && dayRange(q, false) && !/메일|이슈|jira|#G|옮겨|바꿔|미뤄|등록|휴가/i.test(q) && !(/(요일|내일|오늘|\d\s*일)\s*까지/.test(q) && !/부터|~/.test(q))) return '_qaTasksOn';
        if (projIn(q) && /메일/.test(q) && dayRange(q, true) && !/#G|써\s*줘|초안|답장|회신|보낸|보냈|급한|중요|꼭|몇\s*(통|건)|양산/.test(q)) return '_qaMailOn';
        if (/(해결한|해결된|해결했|푼|닫은)\s*(문제|이슈|거|것|일)/.test(q) && /(이번|지난)\s*(주|달)|오늘|최근/.test(q) && !projIn(q) && !/#G|카드/.test(q)) return '_qaJiraClosed';
        if (namesIn(q).length === 1 && /프로젝트/.test(q) && /(위험|위태|문제\s*있|걱정|안\s*좋)/.test(q) && !/#G/.test(q)) return '_qaPersonRisk';
        if (/(팀장|파트장|상사|소장|임원)\S*\s*(한테|에게|께)?/.test(q) && /보고/.test(q) && /(할|해야|정리|거리|내용|뭐)/.test(q) && !/메일|일일|주간|보냈|#G|써\s*줘/.test(q) && !(/우리\s*팀|팀\s*전체/.test(q) && /줄/.test(q))) return '_qaReportPrep';
        if (projIn(q) && /메일/.test(q) && /(왜|이유|어째서)/.test(q) && /(없|안\s*(와|오|들어))/.test(q)) return '_qaNoMailWhy';
        if (projIn(q) && /(포장|박스|팔레트|파렛트)/.test(q) && /(크기|사이즈|규격|치수)/.test(q) && !/#G|써\s*줘/.test(q)) return '_qaBoxSize';
        if (projIn(q) && roleIn(q) && /담당/.test(q) && /(누구|누가|이름|알려)/.test(q) && !/#G|이슈|업무|jira|바꿔|비어|없는/i.test(q)) return '_qaRoleWho';
        if (/(영업|품질|제품\s*보증|구매|생산|시제품)/.test(q) && /(요청|문의|물어|부탁)/.test(q) && /(답|회신|응답)/.test(q) && /(안|못|없)/.test(q) && !/우리가|내가|써\s*줘|#G/.test(q)) return '_qaDeptOpen';
        if (/(이슈|jira|지라)/i.test(q) && /(닫|해결|처리|고치)\S*/.test(q) && /(평균|며칠|얼마나|오래)\s*(며칠|걸|이나)?/.test(q) && /걸/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaJiraDays';
        if (/오래\s*걸린/.test(q) && /닫는 데 평균/.test(String((lastAnswer() || {}).text || ''))) return '_qaJiraDays';
        if (/(^|\D)\d{6}(?!\d)/.test(q) && /(어느|어떤|무슨)\s*(프로젝트|모델)|프로젝트\S*\s*(에서|가|들)?\s*(써|쓰|사용)/.test(q) && !/sap|#G|50\d{4}/i.test(q)) return '_qaCodeWhere';
        if (/(품질|제품\s*보증|QA|QC)/.test(q) && /(제일|가장|많이|자주)/.test(q) && /(지적|올리|문제|잡|걸리|나오)/.test(q) && !projIn(q) && !/#G|카드/.test(q)) return '_qaQcTop';
        if (namesIn(q).length === 1 && !projIn(q) && /(이번|지난|저번)\s*(주|달)|오늘/.test(q) && /(몇\s*건|얼마나)\S*\s*(처리|해결|닫|끝)|(처리|해결)(했|한)\S*\s*(건수|몇)/.test(q)) return '_qaPersonDone';
        if (projIn(q) && /(이번|지난|저번)\s*(주|달)/.test(q) && /(뭐|무슨\s*일|어떤\s*일|어떻게)\S*\s*(진행|있었|했|됐|돼|바뀌)/.test(q) && !/#G|jira|지라|일일|노트/i.test(q)) return '_qaProjPeriod';
        if (/^\s*(그|이|위)\s*(중|가운데)/.test(q) && /(급한|급해|먼저|위험|우선)/.test(q) && !/#G|양산|샘플/.test(q) && (String((lastAnswer() || {}).text || '').match(/\n\|/g) || []).length > 3 && /프로젝트/.test(String((lastAnswer() || {}).text || ''))) return '_qaPrevUrgent';
        if (/프로젝트/.test(q) && /메일/.test(q) && /(왜|이유|어째서)/.test(q) && /(없|안\s*(와|오|들어))/.test(q) && !projIn(q)) return '_qaNoMailAll';
        if (projIn(q) && /(공통점|공통\s*원인|같은\s*원인|무슨\s*공통)/.test(q) && !/부품|자재|#G/.test(q)) return '_qaCommonCause';
        if (/(그|이|위)\s*(이슈|JIRA|건|문제)\S*/i.test(q) && /담당자?\S*/.test(q) && /메일/.test(q) && /(초안|써|작성)/.test(q) && /\b[A-Z][A-Z0-9]{2,9}-\d+\b/.test(String((lastAnswer() || {}).text || '')) && !/#G/.test(q)) return '_qaIssueMails';
        if (projIn(q) && /(신뢰성|시험)/.test(q) && /(어디까지|얼마나|어느\s*정도|진행)/.test(q) && !/#G|[A-Z]{3,}-\d|문제|불량/.test(q)) return '_qaRelProgress';
        if (/(일정|납기|출고|양산|샘플)/.test(q) && /(당겨|앞당|빨리\s*(해|달|보내))/.test(q) && /(달라|요청|했|한\s*(거|것)|있)/.test(q) && !/써\s*줘|초안|#G|하면|가능|수\s*있/.test(q)) return '_qaPullIn';
        if (projIn(q) && /(같은|똑같은|동일)/.test(q) && /(써|쓰|사용|들어|야)/.test(q) && (window.QA_PART_USE || []).some(function (x) { return x[1].test(q); }) && !/#G|문제|이슈/.test(q)) return '_qaSamePart';
        if (/양산|\bMP\b/i.test(q) && /메일/.test(q) && /(다른|다르|안\s*맞|차이|불일치|어긋)/.test(q) && !/#G|써\s*줘/.test(q)) return '_qaMpMismatch';
        if (/양산/.test(q) && /메일/.test(q) && /\d{1,2}월/.test(q) && !projIn(q) && !/#G|써\s*줘/.test(q)) return '_qaMpMailMonth';
        if (/(우리\s*팀|팀\s*전체)/.test(q) && /(핵심|요약|정리|보고)/.test(q) && /(\d|한|두|세|네|다섯|몇)\s*줄/.test(q) && !projIn(q)) return '_qaTeamFive';
        if (/(jira|지라|이슈)/i.test(q) && /(같은|비슷한|공통)\s*(문제|불량|이슈|증상)/.test(q) && /여러|프로젝트(에|마다|들)|겹치/.test(q) && !projIn(q) && !/[A-Z]{3,}-\d/.test(q)) return '_qaJiraDup';
        if (projIn(q) && /(이슈|jira|지라|문제)/i.test(q) && /(양산|MP|출고|E3)\s*(하기)?\s*전/i.test(q) && /(닫|해결|끝내|풀어|처리)/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaMustClose';
        if (namesIn(q).length === 1 && /(나한테|내게|저한테|나에게)/.test(q) && /보낸|온/.test(q) && /메일/.test(q) && /(오늘|이번|지난)/.test(q) && !/답|써\s*줘|초안|#G/.test(q)) return '_qaMailToMe';
        if (/(vina|비나|베트남)/i.test(q) && /(수량|몇\s*대)/.test(q) && /(생산|양산|예정)/.test(q) && !/#G|\d{6}/.test(q)) return '_qaVinaQty';
        if (/[A-Z]{3,}-\d+/i.test(q) && /(비슷한|유사)/.test(q) && /(해결|풀었|조치|처리)/.test(q) && !/써\s*줘|등록/.test(q)) return '_qaHowSolved';
        if (/[1-4]\s*분기|Q[1-4]/i.test(q) && /(단계|일정)/.test(q) && /(바뀌|시작|들어가|넘어가)/.test(q) && !projIn(q)) return '_qaQuarterSteps';
        if (projIn(q) && /메일/.test(q) && /(고객|업체|외부|밖|협력사|공급사)\S*(한테|에게|에|께|로)\s*(우리가|내가)?\s*(보낸|보냈)/.test(q) && /(마지막|최근|언제|뭐)/.test(q) && !/답|회신|써\s*줘|초안|#G/.test(q)) return '_qaSentOut';
        if (/메일/.test(q) && /(지난\s*달|지난\s*주|저번\s*(달|주))/.test(q) && /(이번\s*(달|주))/.test(q) && /(비교|건수|늘|줄|많|차이)/.test(q) && !projIn(q) && !namesIn(q).length && !/내\s|내가|나한테|#G/.test(q)) return '_qaMailPace';
        if (projIn(q) && /(자재|부품)/.test(q) && /언제까지|언제\s*(들어|와|입고)|늦어도/.test(q) && STG.some(function (x) { return x[1].test(q); }) && !/#G|\d{6}/.test(q)) return '_qaMatBy';
        if (NO_NAME.test(q) && !namesIn(q).length && /(요약|정리|한\s*줄|뭐\s*(했|하|한)|업무|일)/.test(q) && !/^\s*(이슈들|이메일|안전성|조립성|정리된|서비스|한국어|장비들|전체적|강화된)/.test(q)) return '_qaNoPerson';
        if (namesIn(q).length === 1 && /한\s*줄/.test(q) && /(이번|지난)\s*(주|달)|오늘|어제/.test(q) && !projIn(q)) return '_qaPersonLine';
        if (custIn(q) && /(우리|저희|코텍)\s*(의)?\s*(답|회신|응답)\S*/.test(q) && /(기다|대기|못\s*받|안\s*준|안\s*한)/.test(q) && !/써\s*줘|초안|#G/.test(q)) return '_qaCustWaits';
        if (projIn(q) && /(회의|미팅)/.test(q) && /(얘기할|이야기할|말할|안건|다룰|논의할|준비)/.test(q) && !/회의실|예약|등록|#G/.test(q)) return '_qaAgenda';
        if (/(jira|지라|이슈)/i.test(q) && /(새로|생긴|신규|등록)/.test(q) && /(닫힌|닫은|해결)/.test(q) && !projIn(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaJiraInOut';
        if (/프로젝트/.test(q) && /메일/.test(q) && /(없는|안\s*(온|오는)|조용|뜸한)/.test(q) && /(\d+|한|두|세)\s*(주|달|개월|일)/.test(q) && !projIn(q)) return '_qaQuiet';
        if (projIn(q) && unitsIn(q).length >= 2 && /BOM|부품|자재/i.test(q) && /(차이|다른|다르|달라|비교)/.test(q) && !/사양|재료비|#G/.test(q)) return '_qaUnitBom';
        if (/(할\s*일|업무|일)\S*\s*(제일|가장)?\s*많은\s*(사람|팀원|직원)/.test(q) && !projIn(q) && !/이슈|jira|메일|#G/i.test(q)) return '_qaTopWorker';
        if (projIn(q) && /(바뀐|바뀌|바꾼|변경|교체)\S*\s*(적|일|거)\s*(이|가)?\s*(있|없)/.test(q) && /(패널|보드|컨버터|터치|유리|글라스|포장|라벨|커넥터|펌웨어|LCM|TSP)/i.test(q) && !/#G|사양\s*바뀐/.test(q)) return '_qaPartChanged';
        if (!projIn(q) && /샘플|시제품|시료/.test(q) && /\d{1,4}\s*(대|ea|set|세트|pcs)/i.test(q) && /(어디|뭐|프로젝트|모델)/.test(q) && !/#G|메일\s*써/.test(q)) return '_qaSampleQty';
        if (!projIn(q) && STG.some(function (x) { return x[1].test(q); }) && /(이슈|jira|지라)/i.test(q) && /(많은|순|많아|제일|가장)/.test(q) && !/#G|LNW|고객/i.test(q)) return '_qaStageIssue';
        if (/(이슈|jira|지라|불량)/i.test(q) && /(더\s*많|많아|비교|어디가)/.test(q) && (q.match(/[A-Za-z][A-Za-z0-9&]{2,}/g) || []).length >= 2 && !/#G|패널|보드/.test(q)) return '_qaCustJira';
        if (/프로젝트/.test(q) && !projIn(q) && /(비어|빈\s|안\s*(넣|적|올|채)|없는|미등록|아직)/.test(q) && /(고객\s*사양|스펙|BOM|비오엠|재료비|M\.C)/i.test(q) && !/#G/.test(q)) return '_qaEmptyDocs';
        if (!projIn(q) && /(금형비|개발비|NRE|툴링비)/i.test(q) && /(제일|가장|순|많이|큰|비싼)/.test(q)) return '_qaNreTop';
        if (!projIn(q) && specField(q) && specField(q).n !== '전원' && /(프로젝트|모델|제품|어디|뭐)/.test(q) && (/(제일|가장|순)/.test(q) || /(4K|UHD|QHD|FHD|3840|2560|1920)/i.test(q)) && !/#G|메일|이슈|문제|sap|패널\s*(종류|목록)/i.test(q)) return '_qaSpecRank';
        if (projIn(q) && specField(q) && /(사양|스펙|얼마|뭐야|몇|알려)/.test(q) && !/#G|메일|이슈|문제|바뀐|바뀌|변경|비교|차이|측정|결과|MVD|TVD|TPR|BOM|\d{6}/i.test(q)) return '_qaSpecOne';
        if (!projIn(q) && STG.some(function (x) { return x[1].test(q); }) && /(이번|다음|지난)\s*(주|달)|(^|[^\d])\d{1,2}\s*월/.test(q) && /(프로젝트|모델|뭐|어디)/.test(q) && /(만드|만들|하는|진행|단계|중인)/.test(q) && !/양산|#G|업무|메일|준비/.test(q)) return '_qaStageIn';
        if (projIn(q) && /(마지막|최근|가장\s*최근)\S*/.test(q) && /(얘기|이야기|대화|연락|소식)/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaLastTalk';
        if (/(jira|지라|이슈)/i.test(q) && /첨부/.test(q) && /(없는|없이|안\s*(올|붙|단))/.test(q) && !/[A-Z]{3,}-\d/.test(q)) return '_qaJiraNoFile';
        if (namesIn(q).length === 1 && /(한테|에게|께)/.test(q) && /(물어볼|물어봐야|확인할|얘기할|말할|넘길|넘겨줄|부탁할|맡길|시킬)\s*(거|것|게|내용|일)/.test(q) && !/메일|초안|#G/.test(q)) return '_qaAskPerson';
        if (!projIn(q) && /[A-Za-z][A-Za-z0-9\-]{2,}/.test(q) && /(패널|보드|컨버터|BOE|AUO|CSOT|LGD|INNOLUX|TIANMA)/i.test(q) && /(문제|불량|이슈|빛\s*샘|잔상|플리커|얼룩|노이즈)/.test(q) && !/#G|jira|지라|[A-Z]{3,}-\d|업체별|제조사별|몇\s*건/i.test(q)) return '_qaPartTrouble';
        if (/^\s*(그거|그건|거기|그\s*프로젝트|이거)/.test(q) && /(PM|담당|펌웨어|기구|회로)/i.test(q) && /(누구|누가|알려)/.test(q) && headProj()) return '_qaHeadPm';
        if (/^\s*(그|이|위)\s*(부품|자재|코드)/.test(q) && /(다른|어느|어디|또)/.test(q) && /(써|쓰|사용|들어)/.test(q)) return '_qaPrevCode';
        if (projIn(q) && /(상태|현황|상황)/.test(q) && /(한\s*줄|프로젝트들|전부|모두|각각|요약\s*표|표로)/.test(q) && !/#G|jira|이슈|지라/i.test(q)) return '_qaStatusLines';
        if (projIn(q) && /(재료비|원가|M\.?C\b)/i.test(q) && /(비싼|비싸|큰|많이\s*(차지|드는))/.test(q) && !/#G|올라|오른|리비전|비교|차이/.test(q)) return '_qaMcTop';
        if (/(jira|지라|이슈)/i.test(q) && /(내|나|내가|저)\s*(담당|맡은|꺼|것)/.test(q) && /(댓글|답|안\s*움직|오래)/.test(q) && !/#G|[A-Z]{3,}-\d|카드/.test(q)) return '_qaMyStaleJira';
        if (projIn(q) && /(얼마나|며칠|몇\s*(일|주|달|개월))\s*(남|더)/.test(q) && STG.some(function (x) { return x[1].test(q); }) && !/#G/.test(q)) return '_qaStageLeft';
        if (/메일/.test(q) && /(내가|나한테|나|제가)/.test(q) && /(답해야|답할|회신해야|회신할|답장해야|답장할)/.test(q) && /(오늘|어제|이번|지난)/.test(q) && !/#G|써\s*줘|초안/.test(q)) return '_qaMustReply';
        if (projIn(q) && /(왜|이유|어째서|원인)/.test(q) && /(늦|지연|밀리|밀려|미뤄|딜레이|안\s*끝)/.test(q) && !/#G|[A-Z]{3,}-\d|메일/.test(q)) return '_qaDelayWhy';
        if (/(결정|정)\S{0,3}\s*(해야|할|돼야|되어야)/.test(q) && /(이번|다음)\s*(주|달)|오늘/.test(q) && !projIn(q) && !/#G|등록|카드|회의/.test(q)) return '_qaDecideNow';
        if (/(공급사|제조사|업체|메이커)/.test(q) && /(어디|누구|목록|종류|몇)/.test(q) && /(TSP|터치|글라스|유리|커넥터|콘덴서|MLCC|컨버터|테이프|필름)/i.test(q) && !projIn(q) && !/#G|\d{6}|sap|요청|답/i.test(q)) return '_qaPartMakers';
        if (/메일/.test(q) && /(공급사|협력사|업체|벤더)/.test(q) && /(제일|가장)\s*(많|자주)/.test(q)) return '_qaSupTop';
        if (/(나한테|내게|저한테|나에게)/.test(q) && /(할\s*일|시킨|하라고|해\s*달라|확인\S*\s*(달라|해야|요청))/.test(q) && /메일/.test(q) && !/#G|써\s*줘/.test(q)) return '_qaMyTodoMail';
        if (/(휴일|주말|공휴일|연휴|쉬는\s*날)/.test(q) && /(마감|끝나|걸리|걸린|겹치)/.test(q) && !/근무|수당|등록|#G/.test(q)) return '_qaHolidayDue';
        if (/양산|\bMP\b/.test(q) && /(준비|덜\s*(된|됐)|남은\s*문제|문제\s*남)/.test(q) && /(월|달|주|올해|내년)/.test(q) && !projIn(q) && !/#G/.test(q)) return '_qaMpReady';
        if ((custIn(q) || /(^|[^A-Za-z])LNW([^A-Za-z]|$)/i.test(q)) && /(쪽|측|고객|고객사)\S*\s*(담당|사람|연락|누구)/.test(q) && !/#G|우리/.test(q)) return '_qaCustPeople';
        if (/(끝난|끝낸|마친|완료된|완료한|통과한)\s*(프로젝트\s*)?(단계|마일스톤)/.test(q) && /(이번|지난|저번|다음)\s*(주|달)|오늘/.test(q) && !/#G/.test(q)) return '_qaStageDone';
        if (/(제일|가장)\s*오래/.test(q) && /(이슈|jira|지라)/i.test(q) && !projIn(q) && !/#G|카드|이\s*프로젝트|[A-Z]{3,}-\d/.test(q)) return '_qaJiraOldest';
        if (/(작년|지난해)\s*(대비|보다|이랑|하고|과|와)/.test(q) && /프로젝트/.test(q) && /(몇|늘|줄|많|적)/.test(q)) return '_qaYearCount';
        if (mailKind(q) && !/#G|jira|지라|써\s*줘|몇\s*%|차트/i.test(q)) return '_qaMailKind';
        if (projIn(q) && window.QA_PART_USE.some(function (x) { return x[1].test(q); }) && /(뭐|뭘|무슨|어떤|어느)\S*\s*(거|것|걸)?\s*(써|쓰|쓴|들어|야|사용)/.test(q) && !/#G|이슈|문제|\d{6}/.test(q)) return '_qaPartUse';
        if (/(자리\s*비우|자리에?\s*없|안\s*나오|쉬는)/.test(q) && /(누구|누가|사람)/.test(q) && !/#G|프로젝트/.test(q)) return '_qaAway';
        if (projIn(q) && /(무게|중량|몇\s*(kg|킬로|키로))/i.test(q) && !/#G|해상도/.test(q)) return '_qaWeight';
        if (projIn(q) && bomWordIn(q) && /(있어|있나|있는지|있음|들어가|들어있|달려|쓰나|쓰여|몇\s*개)/.test(q) && !/#G|\d{6}|메일|이슈|문제|불량|회의|일정|언제|사양서|카드/.test(q)) return '_qaBomHas';
        if (!projIn(q) && /(오늘|내일|이번\s*주|다음\s*주|이번\s*달)/.test(q) && /(나가야|나갈|내보내야|보내야|출고해야)\s*(하는|할|되는)?\s*(거|것|물건|제품|샘플)/.test(q) && !/메일|#G/.test(q)) return '_qaShipNext';
        if (projIn(q) && /(글라스|유리|glass)/i.test(q) && /(두께|thickness|몇\s*(mm|미리|티))/i.test(q) && !/#G/.test(q)) return '_qaGlassThick';
        if (projIn(q) && unitsIn(q).length >= 2 && /일정/.test(q)) return '_qaUnitSched';
        if (projIn(q) && /(잘못|책임|탓|귀책)/.test(q) && /이슈|문제|불량|jira/i.test(q) && !/책임매니저|#G|[A-Z]{3,}-\d/.test(q)) return '_qaFaultWhose';
        if (projIn(q) && /패널|panel|LCM/i.test(q) && (/(업체|제조사|메이커|회사|어디\s*(거|꺼|제품)|maker)/i.test(q) || /(패널|panel)\S*\s*(뭐|뭘|무슨|어떤)\s*(거|것|걸)?\s*(써|쓰|쓴|들어|야|인|임|이야|\?|$)/i.test(q)) && !/#G|\d{6}|등록|메일\s*써|이슈|문제/.test(q)) return '_qaProjPanel';
        if (projIn(q) && /(포장|박스|팔레트|파렛트)/.test(q) && /(크기|사이즈|규격|치수|몇\s*(개|대)|수량)/.test(q) && !/#G|써\s*줘/.test(q)) return '_qaProjAsk';
        if (/결재|기안/.test(q) && /(우리\s*팀|개발\s*\d\s*팀|팀에서)/.test(q) && /(올라온|올린|올라간|상신|목록|것|거|뭐)/.test(q) && !/써\s*줘|작성해|밀린|막힌|기다|내\s*차례/.test(q)) return '_qaTeamApproval';
        if (projIn(q) && /회의|미팅/.test(q) && /(다음|언제|예정|잡혔|잡힌)/.test(q) && !/회의록|내용|나온|등록|잡아|예약|메일\s*써/.test(q)) return '_qaNextMeet';
        if (/양산|\bMP\b/.test(q) && /(제일|가장)\s*(먼저|빨리|빠른|가까운|임박)/.test(q) && !/#G/.test(q)) return '_qaMpFirst';
        if (namesIn(q).length === 1 && /이슈|jira|지라/i.test(q) && /(처리해야|해결해야|해야|남은|맡은|담당)/.test(q) && !/바꿔|몇\s*건|[A-Z]{3,}-\d|카드/.test(q)) return '_qaPersonIssues';
        if (/고객(사)?(이|가|에서|들이)?/.test(q) && /(바꿔|바꾸|변경|수정)\S*\s*(달라|해\s*달|요청|요구|하자|원하)/.test(q) && !/써\s*줘|초안|#G/.test(q)) return '_qaCustChange';
        if (/(시험|테스트|검토|측정|분석)\s*결과/.test(q) && /(알려|어때|어땠|뭐|어떻게|나왔)/.test(q) && /[A-Za-z]/.test(q) && !/메일|jira|지라|써\s*줘|#G|광학/i.test(q)) return '_qaProjResult';
        if (/회의실/.test(q) && /(빈|비어|비는|가능|남는)/.test(q) && !/예약\s*(해|잡아)|잡아\s*줘/.test(q)) return '_qaRoomsNow';
        if (/공지(사항)?|게시판|사내\s*소식/.test(q) && /(새로|최근|올라온|뭐|있어|보여|이번|오늘|어제|알려|목록)/.test(q) && !/메일|등록|써\s*줘|작성|예약|알람|요약|본문|내용|\d{4,}/.test(q)) return '_qaGwBoard';
        if (/그룹웨어/.test(q) && /알림/.test(q) && !/설정|켜|꺼/.test(q)) return '_qaGwNoti';
        if (namesIn(q).length === 1 && /(일일\s*(보고|노트|업무)|노트)/.test(q) && /(최근|마지막|보여|뭐|알려|내용)/.test(q) && !/써\s*줘|작성|안\s*쓴|막힌|이번\s*주|지난|초안/.test(q)) return '_qaPersonNote';
        if (/오늘/.test(q) && /(골라|추려|먼저|우선|중요한)/.test(q) && /(할\s*일|할\s*거|업무|일)/.test(q) && !projIn(q) && !nameIn(q)) return '_qaPickToday';
        if (/\d{6}/.test(q) && /(부품|자재|품목)\S*\s*(개수|수|몇)|몇\s*(개|종)\S*\s*(부품|자재)/.test(q) && !/재고|수량\s*\d/.test(q)) return '_qaBomCount';
        if (/jira|지라|이슈/i.test(q) && /조용|뜸|적은|움직임\s*(없|적)|안\s*움직/.test(q) && /프로젝트|어디|곳/.test(q)) return '_qaJiraQuiet';
        if (/(안\s*움직|멈춰|방치|손\s*안\s*댄|진척\s*(없|이\s*없))/.test(q) && /(한\s*달|오래|\d+\s*(일|주|달)|동안|넘게|업무|프로젝트)/.test(q) && !projIn(q) && !/시험|#G/.test(q)) return '_qaStale';
        if (namesIn(q).length >= 2 && /이슈|jira|지라/i.test(q) && /더|많|비교|중에/.test(q)) return '_qaJiraBy';
        if (namesIn(q).length === 1 && /이슈|jira|지라/i.test(q) && /(올린|등록한|제기한|만든|보고한)/.test(q) && !/누가|나한테|[A-Z]{3,}-\d|카드/.test(q)) return '_qaJiraBy';
        if (/(한테|에게|에|께)\s*(우리가|내가)?\s*(보낸|요청한|물어본|문의한)/.test(q) && /(답|회신|응답)\S*\s*(없|안|못)/.test(q) && (/[A-Za-z]{2,}/.test(q) || namesIn(q).length) && !/써\s*줘|초안|#G/.test(q)) return '_qaNoReplyFrom';
        if (/(vina|비나)/i.test(q) && /(생산|만드|만들|조립|양산)/.test(q) && /(이번|다음)\s*(주|달)|언제|요즘|일정|계획/.test(q) && !/바뀐|바뀌|변경/.test(q) && !projIn(q)) return '_qaVinaPlan';
        if (/(원가|단가|재료비|부품\s*값|가격)/.test(q) && /(올라|오른|올랐|비싸|인상)/.test(q) && /(부품|자재|품목|거|것|뭐|있)/.test(q) && !/\d{6}|패널\s*시세|환율|왜/.test(q)) return '_qaMcUp';
        if (/[A-Za-z]{3,}/.test(q) && /(프로젝트들|시리즈|전부|모두|전체)/.test(q) && /(다음|지금)\s*단계|단계/.test(q) && !/#G|jira/i.test(q)) return '_qaSeries';
        if (/(오늘|내일|이번\s*주|다음\s*주)/.test(q) && /(나가는|나갈|출고되는|보내는|출하되는)\s*(물건|제품|샘플|거|것)/.test(q) && !/메일|#G/.test(q)) return '_qaShipNext';
        if (projIn(q) && /시험|테스트|신뢰성/.test(q) && /문제|불량|이슈|실패|떨어/.test(q) && !/#G|[A-Z]{3,}-\d|언제|몇/.test(q)) return '_qaTestFail';
        if (/jira|지라/i.test(q) && /이슈|거|것|문제/.test(q) && /관련|많|늘었|이야기/.test(q) && !projIn(q) && !/누가|누구|사람|담당|새로|닫힌|미응답|유사|비슷|[A-Z]{3,}-\d|#G/i.test(q)) return '_qaJiraTopic';
        if (/(이슈|jira|지라)/i.test(q) && /(등록|올리|올린|제기|만든|만드)/.test(q) && /(제일|가장|많이)/.test(q) && /누가|누구|사람/.test(q)) return '_qaJiraReporter';
        if (nameIn(q) && /(대신|없으면|자리\s*비|대타|백업|같이\s*아는)/.test(q) && /누가|누구|사람/.test(q) && !projIn(q)) return '_qaBackup';
        if (/샘플/.test(q) && /(이번|지난)\s*(달|주)/.test(q) && /(나갔|나간|출고|보낸|보냈|출하)/.test(q) && !projIn(q) && !/써\s*줘|초안|#G/.test(q)) return '_qaSampleMonth';
        if (/(일정|납기|출고일|생산\s*계획|계획)/.test(q) && /(바뀐|바뀌|변경된|미뤄|밀린|당겨|조정된|연기된)/.test(q) && /(이번|지난)\s*(주|달)|최근|요즘|오늘/.test(q) && !/jira|간트|수정\s*이력|#G/i.test(q)) return '_qaSchedMoved';
        if (projIn(q) && /언제/.test(q) && /(승인|결정|확정)\S*\s*(났|나|됐|된|받|했)/.test(q) && !/#G|결재|단계/.test(q)) return '_qaDecided';
        if (projIn(q) && /자세히|상세히/.test(q) && /문제|이슈|내용|이야기/.test(q) && askWords(q).length && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaProjAsk';
        if (/(vina|비나|베트남)/i.test(q) && /(물어|문의|요청|부탁|질문|바라|원하)/.test(q) && /(에서|이|가|쪽)/.test(q) && !projIn(q) && !/써\s*줘|초안|보내|출장|#G/i.test(q)) return '_qaVinaAsk';
        if (/(패널|판넬|panel)\S*\s*(업체|제조사|메이커|회사)/i.test(q) && /문제|이슈|불량|말썽/.test(q) && !projIn(q)) return '_qaMakerIssue';
        if (/(반복|재차|또|다시|계속)\S*\s*(해서)?\s*(다시|또|계속)?\s*(물어|묻|요청|문의|재촉|연락)|리마인드|재촉/.test(q) && /메일|거|것|있어|뭐|사람/.test(q) && !projIn(q) && !/써\s*줘|초안|보내|#G/.test(q)) return '_qaRepeatAsk';
        if (/담당(자|이)?\S*\s*(안|없|미정|비어|빈)\s*\S*/.test(q) && /(일|업무|거|것)/.test(q) && !/역할|칸|프로젝트\s*(뭐|어디)|#G|jira/i.test(q)) return '_qaNoOwner';
        if (/지난\s*주/.test(q) && /이번\s*주/.test(q) && /비교|차이|달라|변화|늘|줄/.test(q) && !/jira|지라/i.test(q)) return '_qaWeekCompare';
        if (/(시험|테스트|신뢰성)\S*/.test(q) && /실패|떨어|불합격|fail|NG|통과\s*못/i.test(q) && /제품|모델|프로젝트|뭐|있|어떤|목록/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaTestFail';
        if (/(^|[^A-Za-z])PO([^A-Za-z]|$)|발주서/i.test(q) && /아직|안\s*(나|온|왔|받|된)|기다|대기|미발행|없는/.test(q) && !/\d{6}|sap|써\s*줘|초안/i.test(q)) return '_qaNoPO';
        if (/(^|\s)(내가|내|나의|나한테)\s/.test(q) && /문제|이슈/.test(q) && /(이번|지난)\s*(주|달)|최근|요즘/.test(q) && !/jira|지라|카드|노트|해결|#G/i.test(q) && !projIn(q)) return '_qaMyIssues';
        if (/(밀린|밀려|못\s*한|안\s*한|쌓인)\s*(일|업무|거|것)/.test(q) && nameIn(q) && !projIn(q) && !/노트|메일|결재|#G/.test(q)) return '_qaPersonLeft';
        if (/(결정|확정|정해)\S*\s*(났|된|됐|한|있|나온|사항|진)/.test(q) && /(이번|지난)\s*(주|달)|오늘|최근|요즘/.test(q) && !/할\s*거|해야|필요|안\s|카드|#G/.test(q)) return '_qaDecided';
        if (/(올해|연내|연말|해\s*넘기기)/.test(q) && /끝내|끝나|마쳐|마무리|처리/.test(q) && /(거|것|일|업무|뭐)/.test(q) && !projIn(q) && !/#G|메일|양산/.test(q)) return '_qaStageDue';
        if (/(약자|약어|줄임말|무슨\s*뜻|뜻이?\s*(뭐|무엇)|무슨\s*말)/.test(q) && termIn(q) && q.length < 35) return '_qaTerm';
        if (nameIn(q) && /출장/.test(q) && q.length < 30 && !/써\s*줘|작성|결재|메일|#G/.test(q)) return '_qaTrips';
        if (/견적/.test(q) && !projIn(q) && !/써\s*줘|초안|작성|#G|\d{6}/.test(q) && askWords(q).filter(function (w) { return !ANY_SKIP.test(w) && !/견적|받|온|보낸/.test(w); }).length >= 1 && /(있|받은|온|뭐|알려|어떻게)/.test(q)) return '_qaAnyTopic';
        if (/(어떻게\s*(됐|되|돼)|어디까지\s*(갔|왔|됐|진행)|결론\s*(났|나왔|뭐)|진행\s*상황|해결\s*됐)/.test(q) && !projIn(q) && !/^\s*(그|이|위|방금|앞)(\s|거|건)|jira|지라|카드|결재|근무|재고|sap|#G|[A-Z]{3,}-\d|\d{6}|회의실|노트|오늘|내일|이번\s*주|우리\s*팀/i.test(q) && !nameIn(q) && q.length < 50 && askWords(q).filter(function (w) { return !ANY_SKIP.test(w); }).length >= 2) return '_qaAnyTopic';
        if (/승인/.test(q) && /기다|대기|안\s*(난|나온|떨어)|받아야|못\s*받/.test(q) && !/결재|승인원|기안|#G|근무|휴가/.test(q)) return '_qaWaitApproval';
        if (/(시리즈|전체|모두|전부)/.test(q) && /(상태|현황|상황|어때)/.test(q) && /[A-Za-z]{3,}/.test(q) && !/jira|bom|메일|#G|[A-Z]{3,}-\d/i.test(q) && q.length < 35) return '_qaSeries';
        if (/프로젝트/.test(q) && /이름만|목록만/.test(q) && /[A-Za-z]{3,}/.test(q)) return '_qaSeries';
        if (/프로젝트/.test(q) && /관여|엮인|엮여|관련된|나오는|연관/.test(q) && /[A-Za-z]{2,}/.test(q) && !projIn(q) && !/jira|메일|#G|\d{6}/i.test(q)) return '_qaCompanyProj';
        if (projIn(q) && /(처음부터|시작부터|그동안|지금까지|여태)/.test(q) && /요약|정리|무슨|뭐|일|흐름|알려|과정/.test(q) && !/jira|비용|수량|몇/i.test(q)) return '_qaStory';
        if (/메일/.test(q) && /(제일|가장)?\s*많이?\s*(온|들어온|받은|왔던)/.test(q) && /날|요일|언제/.test(q)) return '_qaMailDays';
        if (/둘이|둘\s*다|같이|나눠|함께/.test(q) && /맡|일|업무/.test(q) && roster().concat((window.tabData || {}).addressBook || []).map(function (r) { return r && r.name; }).filter(function (n, i, a) { return n && n.length >= 3 && a.indexOf(n) === i && q.indexOf(n) >= 0; }).length === 2) return '_qaLoad';
        if (/(제일|가장)\s*오래/.test(q) && /막혀|막힌|안\s*풀|멈춰|해결\s*안/.test(q) && !/jira\s*만|#G/i.test(q) && !projIn(q)) return '_qaLongBlocked';
        if (projIn(q) && /(이메일|메일\s*주소|연락처|누구랑\s*(연락|메일))/.test(q) && /고객|업체|담당|공급|바이어|상대|외부|누구/.test(q) && !/써\s*줘|초안|보내|#G/.test(q)) return '_qaContact';
        if (/(나\s*대신|내\s*대신|나\s*없(는|을)|내가\s*없|자리\s*비|휴가\s*(가면|동안|때)|인수인계|인계)/.test(q) && /(일|업무|해야|정리|뭐|목록)/.test(q) && !/신청|결재|등록|초안|#G/.test(q) && !projIn(q)) return '_qaHandover';
        if (/겹치|겹쳐|동시에/.test(q) && /일정|단계|시기|기간/.test(q) && projIn(q) && /(이랑|랑|하고|와|과|vs|,)/i.test(q)) return '_qaOverlap';
        if (/(\d{1,2})\s*(월|\/)\s*\d{1,2}\s*일?/.test(q) && /(끝나|마감|까지|완료)/.test(q) && /(일|업무|거|것|뭐)/.test(q) && !projIn(q) && !/등록|추가|알람|바꿔|회의|메일\s*(써|보)|기억|#G|sap|근무|~/i.test(q)) return '_qaDueOn';
        if (/메일/.test(q) && /급한|긴급|시급|급해|중요한/.test(q) && !projIn(q) && !/써\s*줘|초안|보내|답장|#G/.test(q)) return '_qaUrgentMail';
        if (projIn(q) && /(다음에|이제|앞으로)\s*(뭐|뭘|무엇|무슨|할\s*일)|뭐\s*(부터|하면\s*(돼|되|될))|뭘\s*해야/.test(q) && !/#G|jira|단계가\s*뭐/i.test(q)) return '_qaNextFor';
        if (/(화난|화낸|화가|불만|클레임|컴플레인|항의|재촉|독촉)/.test(q) && /메일|고객|있어|누가|어디|뭐/.test(q) && !/써\s*줘|초안|작성|#G/.test(q)) return '_qaAngry';
        if (projIn(q) && /(출하|선적|출고|납품)\S*\s*(수량|물량|대수)|몇\s*(대|개|세트)\S*\s*(출하|선적|납품|나갔|내보)/.test(q) && !/샘플\s*(출고|이력)|sap|#G/i.test(q)) return '_qaShipQty';
        if (/(새로|신규|시작)\S*.{0,8}(업무|일)\S*\s*(제일|가장|많|늘)/.test(q) && /프로젝트/.test(q) && !projIn(q)) return '_qaNewByProj';
        if (/터치\S*\s*(없|안\s*(들어|쓰|되))|non-?touch|논터치/i.test(q) && /모델|제품|프로젝트|뭐|어떤/.test(q) && !projIn(q)) return '_qaNoTouch';
        if (/(올해|금년|작년|지난해)/.test(q) && /양산/.test(q) && /(들어간|들어갔|시작한|시작했|된|됐|했|간)/.test(q) && !projIn(q) && !/수량|몇\s*대/.test(q)) return '_qaMpDone';
        if (projIn(q) && /누구|누가/.test(q) && /포장|라벨|도면|인증|시험|견적|번역|운송|물류|구매|패킹|하네스|펌웨어|명세서|사양서/.test(q) && /담당|맡|설계|하고|해\??$|하지|만들/.test(q) && !/요청|보냈|물어|#G|jira/i.test(q)) return '_qaWhoDoes';
        if (/(들어온|들어왔|입고\s*(된|됐|되었|한)|도착\s*(한|했|된|됐)|받은\s*(샘플|자재|시료|물건))/.test(q) && /(있어|있나|있었|뭐|알려|정리|목록|\?)/.test(q) && /(오늘|어제|이번|지난|최근|요즘|이달)/.test(q) && !projIn(q) && !/메일|이슈|jira|요청|문의|연락|#G|\d{6}/i.test(q)) return '_qaArrived';
        if (otherRow(q)) return '_qaOtherRow';
        if (/^\s*(그|이|위)\s*(이슈|지라|jira)(들)?/i.test(q) && /상태|어때|어떻게\s*됐|진행/.test(q) && !/[A-Z]{3,}-\d/.test(q) && (String((lastAnswer() || {}).text || '').match(/\b[A-Z]{3,}-\d+\b/g) || []).filter(function (x, i, a) { return a.indexOf(x) === i; }).length > 1) return '_qaIssuesNow';
        if (/(이번|다음|지난)\s*주|오늘|내일/.test(q) && /일정/.test(q) && !/등록|추가|잡아|그룹웨어|프로젝트|회의실/.test(q) && !projIn(q) && roster().some(function (r) { return r && r.name && q.indexOf(r.name) >= 0 && r.active !== false; })) return '_qaBoardView';
        if (/휴일|공휴일|쉬는\s*날|빨간\s*날|연휴/.test(q) && /있|언제|며칠|알려|뭐|몇/.test(q) && !/등록|추가|신청|근무|수당|누구|누가/.test(q)) return '_qaHoliday';
        if (/(누가|누구)\S*\s*(더\s*)?(바쁘|바빠|일이?\s*많)/.test(q) && nameIn(q)) return '_qaLoad';
        if (/(하고\s*있는|하는|맡은|맡고\s*있는)\s*(일|업무)|뭐\s*하고\s*있/.test(q) && nameIn(q) && !projIn(q) && !/(오늘|이번\s*주|지난|어제|너무)/.test(q)) return '_qaPersonLeft';
        if (/(보드|bd|패널|컨버터|컨트롤러|커넥터|칩|필름|글라스|터치|ic)\S*\s*(을|를)?\s*(쓰는|사용하는|들어가는|들어간|쓴)\s*(프로젝트|모델|제품|곳|데)/i.test(q) && /[A-Za-z]{3,}/.test(q) && !/\d{6}/.test(q)) return '_qaUsedHere';
        if (/어디\s*(에)?\s*(있|계|갔|가\s*있)/.test(q) && nameIn(q) && !/파일|문서|자료|메일|폴더|화면/.test(q)) return '_qaWhere';
        if (/(\d{1,2}\s*월|다음\s*달)/.test(q) && /바쁜|바쁠|몰리|일이?\s*많/.test(q) && /사람|누구|누가|담당/.test(q)) return '_qaBusyWhen';
        if (/신뢰성|인증/.test(q) && /결과|나왔|끝났|남았|몇\s*개/.test(q) && projIn(q) && !/#G|[A-Z]{3,}-\d|메일\s*원문/.test(q)) return '_qaStageWhen';
        if (nameIn(q) && !projIn(q) && /(자주|많이|요즘|최근|이번\s*(주|달)).{0,10}(묻|물어|요청|문의|부탁)|(묻는|물어본|요청한|문의한|부탁한)\s*(게|거|것)|보낸\s*(요청|문의|질문)/.test(q) && !/나한테|내게|써\s*줘|초안|#G/.test(q)) return '_qaDeptAsk';
        if (/(같은|비슷한|공통\S*|겹치는)\s*(문제|이슈|불량)/.test(q) && /(이랑|랑|하고|와|과|vs)\s/i.test(q) && /[A-Za-z]/.test(q)) return '_qaCommonIssue';
        if (/견적/.test(q) && projIn(q) && /냈|제출|나갔|보냈|언제|상태|됐|들어갔|받았/.test(q) && !/써\s*줘|초안|#G|\d{6}|얼마/.test(q)) return '_qaQuoteState';
        if (nameIn(q) && /재촉|독촉|채근/.test(q) && !projIn(q)) return '_qaDeptAsk';
        if (/단계|마일스톤/.test(q) && /끝내|끝나|마쳐|마무리|완료/.test(q) && /올해|연내|연말|(이번|다음)\s*(주|달)/.test(q) && !projIn(q) && !/#G|메일/.test(q)) return '_qaStageDue';
        if (/(작년|재작년|지난\s*해|올해)/.test(q) && /프로젝트/.test(q) && /몇\s*개|목록|한\s*(거|것|프로젝트)|뭐|시작/.test(q) && !/양산|생산|#G|메일/.test(q) && !projIn(q)) return '_qaYearProj';
        if (projIn(q) && /어떻게\s*(하기로|처리|조치|해결)|대책|결론/.test(q) && /무너|떨어|찢|깨|휨|들뜸|불량|빛샘|현상|크랙|이슈|파손|유격|얼룩/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaTopicIssue';
        if (/(요즘|최근|요새).{0,8}(무슨\s*일|뭐\s*(해|하)|어떤\s*일|일\s*해)/.test(q) && nameIn(q) && !projIn(q)) return '_qaPersonLeft';
        var HOW = /(뭐야|뭔데|무엇|어떻게|어디서|기준|의미|방법|사용법|보려면|차이)/, OPEN = /열어|띄워|이동/;
        if (/상황판|(업무\s*)?플래너/.test(q) && !/간트|등록/.test(q)) return OPEN.test(q) ? '_qaPlannerOpen' : HOW.test(q) ? '_qaPlannerHelp' : '_qaBoardView';
        if (/신호등|상태등/.test(q)) return HOW.test(q) ? '_qaPlannerHelp' : '_qaProjStatusView';
        if (/프로젝트\s*현황/.test(q) && !/단계\s*별|고객사?\s*별|담당자\s*별|재료비|메일|jira|지라/i.test(q)) return OPEN.test(q) ? '_qaPlannerOpen' : HOW.test(q) ? '_qaPlannerHelp' : '_qaProjStatusView';
        if (/(막힌|막혀\s*있는|위험한|주의\s*(할|해야)?|순조로운|괜찮은)\s*프로젝트/.test(q)) return '_qaProjStatusView';
        if (/(결정|결재\s*말고\s*결정|정할)\S*\s*(할|거|게|것|요청)?/.test(q) && /프로젝트/.test(q) && /(제일|가장)\s*많|많은\s*(순|프로젝트)/.test(q)) return '_qaDecideTop';
        if ((/[A-Za-z0-9가-힣]_[A-Za-z0-9]/.test(q) || custIn(q)) && /담당자?|멤버|PM/.test(q) && /누구|누가|알려|뭐야|멤버/.test(q) && !/#G|메일|지난|이번|별로/.test(q)) return '_qaProjMembers';
        if (/우리\s*(제품|프로젝트|회사|모델|쪽)/.test(q) && /쓰여|쓰이|써\?*$|쓰나|쓰는|사용/.test(q) && /[A-Za-z]{2,}/.test(q) && !/누구|담당|재고|단가|패널|컨버터/.test(q)) return '_qaUsedHere';
        if ((q.match(/\b\d{6}\b/g) || []).length >= 2 && /비싸|싸|단가|가격|저렴/.test(q) && !/등록|바꿔/.test(q)) return '_qaPriceCmp';
        if (/재고/.test(q) && /없는|부족|모자|0\s*(인|개)|바닥|떨어진/.test(q) && /[A-Za-z]{3,}|주요\s*자재|이\s*프로젝트/.test(q) && !/\b\d{6}\b/.test(q)) return '_qaNoStock';
        if (/까지/.test(q) && /(요일|내일|오늘|이번\s*주|다음\s*주|이번\s*달|\d\s*일)\s*까지/.test(q) && /끝내|마감|해야|할\s*(일|거|것)|업무|처리/.test(q) && !/#G|바꿔|미뤄|연장|메일|등록|추가/.test(q)) return '_qaDueBy';
        if (/(이번|지난)\s*(달|주)/.test(q) && /(뭐|무엇|뭔|어떤\s*게|어떤\s*것)\S*\s*(바뀌|변경|달라)|(바뀐|변경된|달라진)\s*(거|것|점|내용)/.test(q) && /[A-Za-z]{3,}/.test(q) && !/사양|bom|jira/i.test(q)) return '_qaChanged';
        if (/^[가-힣]{3}\s*(책임|선임|매니저|수석|팀장|님|이|가)?.{0,6}(나한테|내게|저한테|나에게|저에게|우리한테)/.test(q.trim()) && /요청|부탁|보낸|보냈|물어|문의|말한|재촉|독촉/.test(q) && !/써\s*줘|답장/.test(q)) return '_qaAskedByName';
        if (/일정\S*\s*(차이|비교|견줘|얼마나\s*달라)/.test(q) && /(이랑|랑|하고|와|과|vs)\s/i.test(q)) return '_qaSchedDiff';
        if (/프로젝트/.test(q) && /신경|집중|매달|주로\s*(하|보|맡)|일이\s*몰/.test(q) && /[가-힣]{3}/.test(q)) return '_qaPersonFocus';
        if (/(제일|가장)\s*(오래|먼저|최근에\s*시작|늦게\s*시작|새로)/.test(q) && /프로젝트/.test(q) && !/업무|할\s*일|이슈|메일/.test(q)) return '_qaOldProj';
        if (/(바뀐|바뀌었|변경된|바꾼|변경한|교체한|교체된)\s*(이유|까닭|원인)|왜\s*(바뀌|바뀐|바꾼|바꿨|변경|교체)/.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaWhyChange';
        if (/휴가|연차|반차/.test(q) && /누구|누가|사람|있어|있나/.test(q) && !/신청|써\s*줘|남은|며칠|몇\s*(개|일)|내\s/.test(q)) return '_qaAway';
        if (!(window._workMemMine && window._workMemMine(q)) && /고객(사|들)?(이|가|에서|한테서|측)?/.test(q) && /요구|요청|원하|바라/.test(q) && !/사양|써\s*줘|초안|#G|답장/.test(q)) return '_qaCustAsk';
        if (/라벨/.test(q) && /몇\s*(종|가지|개)|종류/.test(q) && !/#G|메일/.test(q)) return '_qaLabelKinds';
        if ((/회의록|회의\s*내용|미팅\s*(내용|결과)/.test(q) && /(이번|지난)\s*(주|달)|오늘|최근|온\s*거|있어/.test(q) || /(미팅|회의)\S*\s*(나온|정해진|정한|결정된)/.test(q)) && !/써\s*줘|작성|만들/.test(q)) return '_qaMinutes';
        if (/남은\s*(일정|단계|마일스톤)|(일정|단계)\S*\s*(얼마나|뭐가|몇\s*개)?\s*남았/.test(q) && projIn(q) && !/#G|메일|재고/.test(q)) return '_qaStagesLeft';
        if (/양산/.test(q) && /(상|하)\s*반기/.test(q) && !projIn(q) && !/수량|준비|#G/.test(q)) return '_qaMpSoon';
        if (/양산|생산/.test(q) && /(다음|이번|다다음)\s*달|내년|올해/.test(q) && /모델|프로젝트|제품|뭐|어떤|어디/.test(q) && /들어가|시작|예정|되는|하는|있/.test(q) && !projIn(q) && !/수량|몇\s*대|VINA|비나|#G/i.test(q)) return '_qaMpSoon';
        if (DEPTS.test(q) && /바라|원하|물어|문의|요청|부탁|온\s*(거|것|메일)|질문/.test(q) && !/써\s*줘|초안|보내\s*줘|작성|결재|#G/.test(q)) return '_qaDeptAsk';
        if (/(jira|지라|이슈)/i.test(q) && /(이번|지난)\s*(달|주)|오늘/.test(q) && /닫힌|닫은|해결된|해결한|끝난/.test(q) && !/누가|누구|카드|많이|비율|평균|이\s*프로젝트/.test(q) && !projIn(q)) return '_qaJiraClosed';
        if (projIn(q) && /원인|왜/.test(q) && /빛샘|들뜸|휨|파손|크랙|crack|깨|얼룩|멍|불량|현상|노이즈|떨어|무너|깜박|flicker|안\s*켜|오류|gap|유격|이물/i.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaTopicIssue';
        if (/어디까지\s*(왔|했|됐|진행)|얼마나\s*진행|진행\s*상황|무슨\s*상태|상태(야|가\s*어때|\s*어때|\s*알려)|잘\s*(되고|돼\s*가)|(진행|시작)해도\s*(돼|되|괜찮)/.test(q) && projIn(q) && !/이슈|문제|시험|인증|금형|자재|발주|#G|[A-Z]{3,}-\d/.test(q)) return '_qaProjStatusView';
        if (projIn(q) && !/#G|[A-Z]{3,}-\d|카드|작년|해결|닫힌|담당|(제일|가장)|같은|비슷|유사/.test(q) && (/(이슈|문제|jira|지라)\S*\s*(있|뭐|없|몇|알려|보여|목록)/i.test(q) && q.length < 40 || /막힌\s*(거|것|일|게|업무)|막혀/.test(q))) return '_qaProjIssues';
        if (TOPIC_ALL.some(function (x) { return x[1].test(q); }) && /(이야기|얘기|아이디어|어느|어떤|프로젝트|있어|있나|있는지|안\s*(온|왔|된|한|받)|뭐\s*있|목록|전부|모두|해야|떨어|실패|fail|불합격|통과|걸린|나온|문제|준비)/i.test(q) && !projIn(q) && !/써\s*줘|초안|작성|결재|기안|#G|[A-Z]{3,}-\d|\d{6}|이\s*프로젝트/.test(q)) return '_qaTopicAll';
        if ((/(남았|남은|남아)/.test(q) || /(제일|가장|먼저)\s*(급|해야|할)|급(하게|한)\s*(할|볼|일|거)/.test(q)) && /일|업무|할\s*거/.test(q) && !/담당자?\s*별|누가|누구|까지|며칠|기간|휴가|연차/.test(q) && !projIn(q) && nameIn(q)) return '_qaPersonLeft';
        if (/(jira|지라|이슈)/i.test(q) && !/카드/.test(q) && /(이번|지난)\s*(달|주)|오늘/.test(q) && /새로|신규|생긴|등록된|올라온/.test(q) && !/누가|누구|만들어\s*줘|등록해/.test(q)) return '_qaJiraNew';
        if (/번째|\d\s*번/.test(q) && q.length < 30 && nreRow(q)) return '_qaNreItems';
        if (/개발비|NRE/i.test(q) && /얼마|총|합계|다\s*해서|들었|알려/.test(q) && !/#G|메일|품의|결재|인건비/.test(q)) return '_qaNreSum';
        if (/[가-힣]{3}/.test(q) && /(일|업무)\S*\s*(너무\s*)?(많|몰리|몰려)|과부하|업무량|바쁜\s*(거|편|가)/.test(q) && !/프로젝트|누가|누구|제일|가장/.test(q) && (window._dailyRoster ? window._dailyRoster() : []).concat([]).some(function (r) { return r && r.name && q.indexOf(r.name) >= 0; }) || /[가-힣]{3}(이|가|님)?\s*(맡은\s*)?(일|업무)\S*\s*(너무\s*)?(많|몰려)/.test(q)) return '_qaLoad';
        if (/(어제|오늘|그저께|그제)/.test(q) && /(우리\s*)?팀/.test(q) && /한\s*(일|거|것)|뭐\s*했|무슨\s*일/.test(q) && !/막힌|마감|jira/i.test(q)) return '_qaTeamDay';
        if (/이슈|문제|불량|jira|지라/i.test(q) && /(제일|가장)\s*(심각|큰|급|중요|위험)/.test(q) && !/^(그|이|위)\s|#G|[A-Z]{3,}-\d|카드|우선순위\s*바꿔/.test(q)) return '_qaIssueTop';
        if (/^(그|위|이)\s*(중|표)/.test(q.trim()) && /(제일|가장)\s*(급|빠른|먼저|가까)/.test(q) && dateRows()) return '_qaSoonest';
        if (/보낸\s*메일|메일\s*보냈/.test(q) && /(답|회신|답장)\S*\s*(안|없|못)/.test(q) && !/나한테|내게/.test(q)) return '_qaNoAnswer';
        if (/언제|일정\S*\s*(어떻게|알려|보여|은|뭐)/.test(q) && (/신뢰성|인증|금형|설계|디자인|프로토\s*DR/.test(q) && !/샘플/.test(q) || /샘플|시제품/.test(q) && projIn(q)) && !/차이|비교|메일|#G|끝났|성적서|결재|jira/i.test(q)) return '_qaStageWhen';
        if (/(jira|지라|이슈)/i.test(q) && /많이/.test(q) && /닫|해결|처리/.test(q) && /누구|사람|담당/.test(q)) return '_qaJiraCloser';
        if (/(답장|회신|답변)\S*\s*(해야|할|필요|안\s*한|못\s*한|줘야)/.test(q) && /메일|거|것|뭐|있어/.test(q) && !/써\s*줘|초안|작성|받아야|#G/.test(q)) return '_qaReplyDue';
        if (/(뭐가|무엇이|어떻게|어디가)\s*(달라|다른|다르)|차이(점|가)?/.test(q) && /(이랑|랑|하고|와|과|vs)\s/i.test(q) && /\d|[A-Za-z]{3,}/.test(q) && !/일정|단가|가격|재료비|bom|리비전|R\d\b|MVD|TVD|TPR|가\s*뭐야|jira/i.test(q)) return '_qaProjDiff';
        if (/(이번|다음)\s*(달|주)/.test(q) && /새로\s*(시작|들어간|들어가|착수)|시작한\s*(일|것|거|프로젝트|단계)|착수/.test(q) && !/내\s|#G|메일/.test(q)) return '_qaStarted';
        if (/(이슈|문제|불량|현상|시험|테스트)/.test(q) && /통과|합격|어떻게\s*(됐|되)|해결\s*(됐|했)|진행\s*(상황|상태)|지금\s*상태|어디까지/.test(q) && !/^(그|이|위)\s|[A-Z]{3,}-\d|#G|카드|결재/.test(q)) return '_qaTopicIssue';
        if (/\b\d{6}\b/.test(q) && /제조사|메이커|어디\s*(거|꺼|제품)|만든\s*(곳|회사)|maker/i.test(q) && !/#G|등록|바꿔|메일/.test(q)) return '_qaMatMaker';
        if (/(첫|두|세|네|다섯|\d+)\s*번?째|마지막\s*(거|것|프로젝트|줄)/.test(q) && /자세히|상세|현황|어때|알려|보여/.test(q) && !/#G|메일|이슈|jira/i.test(q) && q.length < 30 && nthProj(q)) return '_qaNthProj';
        if (/^(그거|그게|이거|그건)?\s*왜/.test(q.trim()) && q.length < 20 && /^📈/.test(String((lastAnswer() || {}).text || '').trim())) return '_qaTrendWhy';
        if (/\d\s*(인치|inch|")/i.test(q) && /프로젝트/.test(q) && /뭐|어떤|목록|몇|있어|알려|보여/.test(q) && !/[A-Za-z]{4,}|양산|제품\s*목록|패널/.test(q)) return '_qaInchList';
        if (/(지라|jira|이슈)/i.test(q) && /늘었|줄었|증가|감소|많아졌|적어졌|추이/.test(q) && !/카드/.test(q)) return '_qaJiraTrend';
        if (/(같은|동일한|똑같은)\s*(패널|panel|ad\s*(보드|board|bd)|컨버터|터치|글라스|주요\s*자재)|(패널|컨버터|보드|컨트롤러)\S*\s*(같아|같은가|같은지|동일)/i.test(q) && /(이랑|랑|하고|와|과|vs)\s/i.test(q)) return '_qaSameMat';
        if (/가승인원|승인원/.test(q) && /(안\s*올|안\s*된|없는|미등록|미상신|아직|남은|빠진|지연)/.test(q) && /자재|부품|뭐|있|몇/.test(q) && !/#G|만들|작성|표지|받아|다운/.test(q) || /가승인원\s*(자재|목록|리스트)/.test(q)) return '_qaProvApproval';
        if (/[가-힣]{3}\s*(님|책임|선임|수석|매니저)?\S{0,2}\s*(오늘|이번\s*주|요즘)\S*\s*(에|은|는)?\s*(뭐|무슨\s*일|무엇).{0,8}$/.test(q) && (window._dailyRoster ? window._dailyRoster() : []).some(function (r) { return r && r.name && q.indexOf(r.name) >= 0; })) return '_qaBoardView';
        if (/(바쁜|바빴던?|일이?\s*(제일|가장)?\s*많은)\s*프로젝트|프로젝트.{0,10}(바쁜|바빠|바빴)/.test(q)) return '_qaBusyProj';
        if (/(\d{1,2}\s*월|(이번|다음)\s*달)\s*(의\s*)?(\d|첫|둘|두|셋|세|넷|네|마지막)\s*(번)?\s*(째)?\s*주/.test(q) && /일정|계획|업무|할\s*일|마감|뭐\s*있/.test(q) && !/그룹웨어|캘린더에|등록|추가|메일/.test(q)) return '_qaMonthWeek';
        if (/금형\s*비|금형\s*(값|가격|비용|얼마)|툴링\s*비/.test(q) && !/메일|#G|견적서|검토/.test(q)) return '_qaTooling';
        if (/(샘플|시제품|제품|물건)\S*\s*(나가|출고|보내|납품)|(출고|납품)\s*(예정|일정|되는|하는|있)/.test(q) && /(다음|이번)\s*(주|달)|오늘|내일/.test(q) && !/#G|메일|수량|몇\s*대/.test(q)) return '_qaShipNext';
        if (/인증/.test(q) && /프로젝트/.test(q) && /진행|하고\s*있|받고|중인/.test(q)) return '_qaCertNow';
        if (/(우리\s*팀|우리\s*쪽|사내|코텍).{0,14}담당/.test(q) && /누구|누가/.test(q) && /[A-Za-z]{3,}/.test(q) && !/#G|jira|[A-Z]{3,}-\d/i.test(q)) return '_qaCustOwner';
        if (/최근|요즘|요새|근래/.test(q) && /(무슨|어떤)\s*일|있었|소식|근황|돌아가/.test(q) && /[A-Za-z]{2,}/.test(q) && !/jira|지라|sap|메일\s*(누|몇)|작년|#G/i.test(q)) return '_qaProjRecent';
        if (/미응답|무응답|답(변|이)?\s*(없|안)|응답\s*(없|안)/.test(q) && /jira|지라|이슈/i.test(q) && !/#G|[A-Z]{3,}-\d/.test(q)) return '_qaJiraNoReply';
        if (/(우리\s*팀|팀원|팀\s*전체)/.test(q) && /(이번|다음|지난)\s*주|오늘/.test(q) && /마감/.test(q) && !/jira|지라|메일|노트/i.test(q)) return '_qaTeamDue';
        if (/남은\s*(일|업무|작업)/.test(q) && /담당자?\s*별|사람\s*별|누가|누구/.test(q)) return '_qaLeftByWho';
        if (/(노트|일일\s*보고)/.test(q) && /막힌|막혀|문제|이슈/.test(q) && /팀|모두|전체|다들/.test(q)) return '_qaNoteIssues';
        if (/이슈\s*카드/.test(q) && /새로|신규|새\s/.test(q) && /생긴|만든|추가|등록|뭐|있/.test(q) && !/만들어|등록해|추가해/.test(q)) return '_qaNewCards';
        if (/(단계|마일스톤)\s*(날짜|일정)?\S*\s*(안\s*적|비어|빈|없는|빠진)/.test(q) && /프로젝트|어디|누구/.test(q)) return '_qaNoStageDate';
        if (/(일일\s*)?(노트|보고)/.test(q) && /(안\s*(쓴|적은|쓰|적|낸)|미작성|빠진)/.test(q) && /누구|사람|팀원|명/.test(q) && !/주간/.test(q)) return '_qaNoteMissing';
        if (/(개요|주요\s*자재).{0,12}(고객\s*사양|사양|스펙)|(고객\s*사양|스펙).{0,12}(개요|주요\s*자재)/.test(q) && /안\s*맞|다르|다른|불일치|틀린|어긋/.test(q)) return '_qaSpecMismatch';
        if (/(자주|많이|반복)/.test(q) && /문제|불량/.test(q) && /모든|전체|우리\s*팀|요즘|최근/.test(q) && !/jira|지라|#G/i.test(q)) return '_qaRisksAll';
        if (/출장/.test(q) && /누구|누가|사람|있어|갔|간/.test(q) && !/써\s*줘|작성|만들|결재|메일|#G/.test(q)) return '_qaTrips';
        if (/vina|비나|베트남/i.test(q) && /프로젝트/.test(q) && /생산|양산/.test(q) && !/project\s*list|제품\s*목록/i.test(q)) return '_qaVina';
        if (projIn(q) && /(모델|크기|해상도|사이즈|화면|버전|타입)\S*\s*(별|끼리|마다|간)/.test(q) && /달라|다른|다르|차이|비교/.test(q) && !/#G|원가|재료비|M\.?C|BOM|일정/i.test(q)) return '_qaUnitDiff';
        if (projIn(q) && /(어떤|무슨)\s*(프로젝트|모델|제품|과제)|뭐\s*하는\s*(프로젝트|과제)|프로젝트\s*(소개|설명)/.test(q) && q.length < 45 && !/#G|같은|비슷|쓰는/.test(q)) return '_qaProjIntro';
        if (/대체\s*(패널|판넬)/.test(q) && /후보|뭐|있어|어떤|검토/.test(q) && !/써\s*줘|#G|\d{6}/.test(q)) return '_qaTopicAll';
        if (projIn(q) && q.length < 45 && /(됐|했|나왔|끝났|왔|갔|보냈|받았|정해졌|결정됐|도착했|들어왔)(어|나|니|는지|습니까|나요|어요)?\s*\??\s*$/.test(q.trim()) && !/#G|[A-Z]{3,}-\d|\d{6}|sap|결재|재고|구매\s*오더|[가-힣]\s*누가/i.test(q) && askWords(q).length) return '_qaProjAsk';
        if (/^\s*(이거|이\s*표|위\s*표|그\s*표|방금\s*(거|표)|그거|앞\s*표)?\s*(를|을)?\s*엑셀\s*(파일)?(로|으로)?\s*(줘|저장|뽑아|받|만들|정리|내려|변환)/.test(q) && !/BOM/i.test(q) && (/^\s*(이거|이\s*표|위\s*표|그\s*표|방금|그거|앞\s*표)/.test(q) || /\n\s*\|/.test(String((lastAnswer() || {}).text || ''))) && !window._lastBomFilteredData) return '_qaAnswerXlsx';
        if (/(이슈|jira|지라)/i.test(q) && /(많은|많이)/.test(q) && /(순서|순으로|순위|순$|랭킹|별로|정렬)/.test(q) && !projIn(q) && !namesIn(q).length && !/담당자별|사람|닫힌|해결/.test(q)) return '_qaJiraRank';
        if (/(이슈|jira|지라)/i.test(q) && /(올해|금년|작년|지난해)/.test(q) && /(닫힌|닫은|해결|끝난|생긴|등록)/.test(q) && /몇|총|수|얼마나|건/.test(q) && !namesIn(q).length) return '_qaJiraYear';
        if (/(이슈|jira|지라)/i.test(q) && /(최신|최근)\s*순/.test(q) && !namesIn(q).length && !/#G|담당/.test(q)) return '_qaJiraLatest';
        if (projIn(q) && /(모든|전체|남은|안\s*끝난|미완료)?\s*업무\s*(를)?\s*(전부|모두|다|목록)?\s*(보여\s*줘|알려\s*줘|뭐\s*있어|목록)\s*[?？]?$/.test(q) && !/이번|다음|지난|오늘|내일|어제|주|달|마감|지연|막힌|메일|담당|결정|월\s|#G/.test(q) && !namesIn(q).length) return '_qaProjTasks';
        if (projIn(q) && /메일/.test(q) && /(꼭\s*봐야|봐야\s*(할|하는|되는)|중요한|급한|놓치면)/.test(q) && !/써\s*줘|초안|답장|#G/.test(q)) return '_qaUrgentMail';
        if (/양산/.test(q) && /(빠른|이른|가까운|임박한?)\s*(순|차례)|순서(대로)?|순으로/.test(q) && !projIn(q)) return '_qaMpOrder';
        if (projIn(q) && /\bPM\b/i.test(q) && /(누구|누가)/.test(q) && q.length < 40 && !/#G|메일|이슈/.test(q)) return '_qaPmWho';
        if (projIn(q) && STG.some(function (x) { return x[1].test(q); }) && /언제|날짜|며칠|일자/.test(q) && q.length < 34 && !/#G|메일|샘플|자재|왜|출고|\d{6}/.test(q)) return '_qaStageLeft';
        if (projIn(q) && /(출하|선적)\s*(일정|일|날짜|예정)/.test(q) && !/수량|물량|샘플|#G|써\s*줘|초안|이슈/.test(q)) return '_qaShipSched';
        if (projIn(q) && /\s일정\s*(알려\s*줘|보여\s*줘|뭐야|어때)?\s*[?？]?$/.test(q) && q.length < 40 && !/(샘플|금형|납기|입고|출고|출하|선적|의뢰서|발의서|인증|시험|자재|발주|결재|회의|출장|양산|주차|이번|다음|내)\S*\s+일정/.test(q) && !/#G|메일/.test(q)) return '_qaProjSched';
        if (projIn(q) && /(이유|왜|원인|까닭|때문)/.test(q) && q.length < 50 && !/#G|[A-Z]{3,}-\d|\d{6}|sap|사양|추론|일반적/i.test(q)) return '_qaWhyAbout';
        return '';
    }
    // 👤 "KGI 75 PM 누구야" — 개요의 담당자 칸
    window._qaPmWho = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var R = ['H/W', 'F/W', '기구', 'TSP', '영업', '구매'];
        return '👤 ' + ns.slice(0, 6).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, m = v.meta || {}, K = Object.keys(m).filter(function (k) { return /담당자$/.test(k) && k !== '프로젝트담당자' && String(m[k] || '').trim(); }).slice(0, 6); return '**' + n + '** — PM **' + (v.pm || '안 적혀 있음') + '**' + (K.length ? '\n- ' + K.map(function (k) { return k.replace(/담당자$/, '') + ' ' + String(m[k]).trim(); }).join(' · ') : '') + (/단계|어디까지|현황|일정/.test(q) ? (function () { var t = t00(), N = (v.ms || []).filter(function (x) { return x.at <= t && x.end >= t; }); return '\n- 지금 단계: ' + (N.length ? N.map(function (x) { return '**' + x.name + '** (' + md(x.at) + '~' + md(x.end) + ')'; }).join(', ') : '오늘 날짜에 걸린 단계 없음') + ' · 다음: ' + nextTx(v); })() : ''); }).join('\n\n') + T0;
    };
    // 🗓 "AMUSNET 55 FLAT 일정 알려줘" — 간트 단계 + 일정 이야기가 든 최근 메일
    window._qaProjSched = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var t = t00(), A = await mailsOf('psched', ns, 30, function (o) { return /일정|납기|출고|입고|양산|샘플/.test(o.n) ? 1 : 0; });
        return ns.slice(0, 3).map(function (n) { var v = d.V.filter(function (x) { return x.name === n; })[0] || {}, M = (v.ms || []).slice().sort(function (a, b) { return a.at - b.at; }), now = M.filter(function (m) { return m.at <= t && m.end >= t; }), nx = M.filter(function (m) { return m.at > t; }).slice(0, 8), L = A.filter(function (r) { return r.ps.indexOf(n) >= 0; }), row = function (m, s) { return '| ' + [s, m.name, ymd(m.at + 36e5), ymd(m.end + 36e5)].map(cell).join(' | ') + ' |'; }; return '🗓 **' + n + ' 일정** — PM ' + (v.pm || '-') + (now.length + nx.length ? '\n\n| | 단계 | 시작 | 끝 |\n|---|---|---|---|\n' + now.map(function (m) { return row(m, '진행 중'); }).concat(nx.map(function (m) { return row(m, Math.round((m.at - t) / DAY) + '일 뒤'); })).join('\n') : '\n\n간트에 앞으로 남은 단계가 없습니다.') + (L.length ? '\n\n**일정 이야기가 있는 최근 메일**\n' + L.slice(0, 4).map(function (r) { return mline(r, r.c); }).join('\n') : ''); }).join('\n\n---\n\n') + (ns.length > 3 ? '\n\n외 ' + (ns.length - 3) + '개: ' + ns.slice(3).join(', ') : '') + '\n\n간트 날짜는 계획입니다. 메일에 다른 날짜가 있으면 메일 쪽이 더 정확할 수 있습니다.' + T0;
    };
    // 🔗 [2026-12-16 실측] "지트로 아이코닉 어디까지 왔지" 다음의 "담당자는?"·"패널은 뭐 써?" 가 말없이 열린 STELLAR 로 답했다
    //    → 방금 말한 프로젝트·묻던 말·사람을 잠깐 기억해 짧은 말을 온전한 질문으로 바꾼다. 낱말은 데이터, 20분 지나거나 다른 이야기를 하면 잊는다.
    window.QA_SHORT = window.QA_SHORT || [
        [/담당자?|PM|책임자/i, 'PM 누구야'], [/(열린\s*)?(이슈|JIRA|지라)/i, 'JIRA 열린 이슈 보여줘'], [/(최근\s*)?메일/, '최근 메일 보여줘'], [/패널|판넬/, '패널 뭐야'], [/A\/?D\s*(보드|BD)|보드/i, 'AD 보드 뭐 써'], [/컨버터/, '컨버터 뭐 써'], [/터치(\s*(컨트롤러|보드))?/, '터치 컨트롤러 뭐 써'],
        [/일정|단계|스케줄/, '일정 알려줘'], [/양산(일|\s*일정)?|MP/i, '양산 언제야'], [/샘플/, '샘플 언제 나가'], [/막힌\s*(거|것|일|건)/, '막힌 일 뭐야'], [/재료비|원가/, '재료비 얼마야'], [/상태|현황|진행(\s*상황)?/, '지금 어디까지 왔어']
    ];
    var CTX = null, CTXN = null;
    function projStr(q) { var W = String(q).split(/\s+/), o = [], on = false; W.forEach(function (w) { var b = w.replace(/(에서|으로|이랑|하고|은|는|이|가|을|를|의|에|도|랑)$/, '').replace(/[?？,]/g, ''); if (/[A-Za-z]{2,}/.test(b) && (projIn(b) || custIn(b)) && !/^(JIRA|BOM|SAP|PM|E3|DVR|PP|MP|PO|FW|HW)$/i.test(b)) { o.push(w); on = true; } else if (on && (/^\d{1,2}(\.\d)?"?$/.test(b) || /^(FLAT|DB|MVD-?C?|BTN|iDeck|KGP-\d|PUB|DUAL|PROFILE)$/i.test(b))) o.push(w); else on = false; }); return { w: o, p: o.map(function (w) { return w.replace(/(에서|으로|이랑|하고|은|는|이|가|을|를|의|에|도|랑)$/, ''); }).join(' '), t: W.filter(function (w) { return o.indexOf(w) < 0; }).join(' ') }; }
    // 🔁 "그럼 패널은?"·"그럼 TVD 는?"·"지난달은?" — 바로 앞 질문에서 같은 종류의 말만 바꿔 다시 묻는다. "그중에 BOE 거는?" 은 '것만' 으로
    var LASTQ = null;
    function swapSlot(s) {
        var m = /^(?:(?:그럼|그러면|그리고|또)\s+)?(.{1,14}?)(?:은|는|도)?\s*(?:어때|요|알려줘|보여줘)?\s*[?？]*$/.exec(s), x = m && m[1].trim(); if (!x || !LASTQ || Date.now() - LASTQ.at > 12e5 || !(/^(그럼|그러면|그리고|또)\s/.test(s) || /(은|는)\s*[?？]*$/.test(s))) return null;
        var sl = [[/(?:MVD|TVD|TPR|PTD|BTN)(?![A-Z])/i], [/(?:이번|지난|저번|다다음|다음)\s*(?:주|달)|오늘|어제|내일/]]; [window.QA_MAT_KINDS, window.QA_BOM_KINDS, window.QA_DOC_WORDS].forEach(function (L) { sl.push((L || []).map(function (k) { return k[1]; })); }); sl.push((window.QA_SPEC_FIELDS || []).map(function (f) { return f.ask; }));
        for (var i = 0; i < sl.length; i++) { var b = sl[i].filter(function (r) { var h = r.exec(x); return h && x.replace(h[0], '').trim().length <= 2; })[0], a = b && sl[i].filter(function (r) { return r.test(LASTQ.q); })[0]; if (!a || !b) continue; var o = a.exec(LASTQ.q)[0]; if (o.toLowerCase() === x.toLowerCase()) return null; return LASTQ.q.replace(o.trim(), x); } return null;
    }
    function onlyRef(s) { var m = /^(?:그\s*(?:[가-힣A-Za-z]{1,6}\s*(?:들\s*)?)?중(?:에서|에)?|거기(?:서|에서)?|이\s*중(?:에서|에)?|위에서)\s*(.{1,16}?)\s*(?:거|것|건|꺼)(?:는|은|만)\s*(?:보여줘|알려줘|줘)?\s*[?？]*$/.exec(s); return m && !/(제일|가장|급한|중요|먼저|왜|누구|언제|할\s*일|많은|적은|큰|작은|오래|최근|늦은|빠른|끝난|열린|닫힌|안\s)/.test(m[1]) ? '그 중에 ' + m[1] + ' 것만' : null; }
    window._qaCtxFill = function (q) {
        var aL = String((lastAnswer() || {}).text || '').trim(), fr = function (x) { return x && Date.now() - x.at < 20 * 60000; }; if (q.length < 30 && !projIn(q) && !custIn(q)) {
            if (fr(window._qaMcLast) && /^💰/.test(aL)) { var mp = window._qaMcLast.p + ' ', mu = (unitsIn(q)[0] || window._qaMcLast.u || '') + ' '; if (/왜\s*(올|비싸|늘|내|바뀌)|(뭐|무엇|어디)(가|서|이)?\s*(달라|바뀌|올랐|늘|차이)|R\s*\d.{0,8}R\s*\d/i.test(q)) return mp + mu + '재료비 ' + ((q.match(/R\s*\d+/gi) || []).join('랑 ')) + ' 뭐가 달라졌어'; if (/비싼|큰\s*(거|것|부품)/.test(q)) return mp + mu + '재료비에서 제일 비싼 부품 ' + ((/\d+\s*(개|가지)/.exec(q) || ['5개'])[0]); if (/재료비율|판가|마진/.test(q)) return mp + mu + '재료비율 얼마야'; }
            if (fr(window._qaAgLast) && /^(🗒|🙋|🕒|✉️|📨|📮)/.test(aL)) { var ap = window._qaAgLast.p + ' '; if (/고객.{0,10}(물어|질문|궁금)/.test(q)) return ap + '고객이 물어볼 만한 거 뭐야'; if (/답\s*(안|못)\s*(준|한|보낸)/.test(q)) return ap + '고객 요청 중 아직 답 안 한 거 있어'; if (/누구(한테|에게|랑)?\s*(확인|물어|연락)/.test(q)) return ap + '누구한테 확인해야 돼'; }
        }
        if (/^🗂/.test(aL) && window._qaHistMem && Date.now() - window._qaHistMem.at < 20 * 60000) { var hq = String(q || '').trim().replace(/^(그거|그건|그럼|이거)\s*/, ''), hf = hq.length > 26 || /#G|\d{6}|[A-Z]{3,}-\d/.test(hq) || projIn(hq) ? '' : /짧게|간단히|요약|[세한두]\s*줄/.test(hq) ? '짧게' : /^(왜|이유)|이유(가|는)/.test(hq) ? '왜' : /^누가|^누구/.test(hq) ? '누가' : /^(지금|현재|결론|그래서)|어떻게\s*됐/.test(hq) ? '지금' : /날짜\s*순|시간\s*순|순서대로/.test(hq) ? '날짜순' : /^(뭘|무엇|뭐)\S*\s*(요청|원|해\s*달)/.test(hq) ? '무엇' : /어떻게\s*(했|조치|대응)/.test(hq) ? '어떻게' : ''; if (hf) return '히스토리 ▸' + hf; }
        { var iq = String(q || '').trim(), ia = issueTail(iq), iL = window._qaIsLast, ik = !ia ? '' : /^🩺/.test(aL) ? (iL && ia !== '왜' && ia !== '비슷' && Date.now() - iL.at < 10 * 60000 && aL.indexOf(iL.k) >= 0 ? iL.k : '') : !/^(💰|🔩)/.test(aL) ? issueNow() : ''; if (ik) return '이슈 ' + ik + ' ' + ia; }
        { var wq = String(q || '').trim(), wn = wq.length < 34 && !namesIn(wq).length ? whoNow() : namesIn(wq).length === 1 ? '' : '', wt = wn && whoTail(wq, wn); if (namesIn(wq).length === 1) window._qaWhoLast = { n: namesIn(wq)[0], at: Date.now() }; if (wt) { window._qaWhoLast = { n: wn, at: Date.now() }; return wt; } }
        if (!/^(🩺|💰|🗒)/.test(aL) && !projIn(q) && !custIn(q)) { var pt = partTail(String(q || '').trim()), pc = pt && partCode(); if (pc) return '자재 ' + pc + ' ' + pt; }
        if (window._qaSymLast && Date.now() - window._qaSymLast.at < 20 * 60000 && q.length < 32 && /^\s*🩺/.test(String((lastAnswer() || {}).text || '')) && !projIn(q) && !window._qaSymptomHits(q).length) { if (/어떻게\s*(해결|고쳤|조치)|원인|해결\s*(방법|책)|대책/.test(q)) return window._qaSymLast.q + ' 어떻게 해결했어'; if (/해결된\s*(것|거)|풀린\s*(것|거)/.test(q) && !/안\s*(풀린|해결)/.test(q)) return window._qaSymLast.q + ' 해결된 것만'; if (/(안\s*(풀린|해결된)|미해결|열린)\s*(것|거)/.test(q)) return window._qaSymLast.q + ' 안 풀린 것만'; }
        var sM = String(q || '').trim(), PM = window._qaMailLast, AM = String((lastAnswer() || {}).text || '').trim(); if (PM && Date.now() - PM.at < 12e5 && /^(📨|🔤|📤|📎|📅) \*\*/.test(AM) && sM.length < 32 && !/#G\d|\d{6}/.test(sM) && ((/^(그중|그\s*중|거기|이\s*중|여기)/.test(sM) && /만|것|거|뭐/.test(sM)) || (/(첫|두|세|네|다섯|\d{1,2})\s*번(째)?|^마지막\s*(거|것|메일)/.test(sM) && /내용|뭐|무슨|보여|알려|요약/.test(sM) && !/답장|초안|써/.test(sM)))) return '앞 메일 표에서 ' + sM.replace(/^(그중에서|그중에|그중|그\s*중에서?|거기서|이\s*중에서?|여기서)\s*/, '');
        var s0 = String(q || '').trim(), z0 = onlyRef(s0) || swapSlot(s0); if (z0) return z0;
        // 앞 답의 프로젝트·사람·이슈를 이어받는 꼬리말
        var A0 = String((lastAnswer() || {}).text || ''), P0 = CTX && Date.now() - CTX.at < 12e5 ? CTX.p : '';
        if (/^그\s*(사람|분|담당자?)(은|이|도|가)?\s/.test(s0)) { var N0 = namesIn(A0.split('\n')[0]); if (N0.length === 1 && /막힌|막혀/.test(s0)) return N0[0] + ' 막힌 일'; }
        // 📒 "그중에 커브드만 / 거기서 제일 밝은 거 / 그거 담당자 누구야" — 앞의 제품 표를 이어받아 조건을 더한다
        var L9 = /^(?:📒|👥) \*\*([^*\n]+?) 제품 (?:— |중 |\d+개의)/.exec(A0.trim()); if (L9 && s0.length < 30 && !projIn(s0) && !/#G|\d{6}/.test(s0) && (/^(그중|그\s*중|거기|여기|이\s*중|그거|그건|그\s*제품|그것)/.test(s0) && /인치|\d\s*V|니트|커브|곡면|4\s*K|UHD|QHD|FHD|인증|제일|가장|담당/i.test(s0))) return L9[1].replace(/\s*·\s*/g, ' ') + ' 제품 ' + s0.replace(/^(그중에서|그중에|그중|그\s*중에서?|거기서|거기|여기서|이\s*중에서?|그거|그건|그\s*제품들?|그것)\s*/, '');
        // 🧮 "그럼 300대면? / 거기서 패널 빼면 얼마야 / 패널은 몇 %야" — 앞의 자재비 계산을 이어받는다
        var C9 = /^🧮 \*\*(\S+) ([\d,]+)대(?:분)? ([^*]+?)\*\*/.exec(A0.trim()); if (C9 && s0.length < 30 && !projIn(s0)) { var u9 = (A0.match(/^(?:\|\s*|\*\*)(MVD|TVD|TPR|[A-Z][A-Z0-9()]{1,9})(?=\s*\||\*\*)/gm) || []).map(function (x) { return x.replace(/[|*\s]/g, ''); }).filter(function (x, i, a) { return unitsIn(x).length && a.indexOf(x) === i; }), h9 = C9[1] + ' ' + (u9.length === 1 ? u9[0] + ' ' : ''), n9 = /(\d[\d,]*)\s*(대|세트)/.exec(s0), p9 = window.QA_BOM_PARTS.filter(function (x) { return x[1].test(s0); })[0];
            if (p9 && /빼|제외/.test(s0)) return h9 + (n9 ? n9[1] : C9[2]) + '대 자재비 ' + p9[0] + ' 빼고'; if (p9 && /퍼센트|%|비중|비율/.test(s0)) return h9 + '자재비에서 ' + p9[0] + ' 비율'; if (n9 && /^(그럼|그러면|만약)?\s*\d[\d,]*\s*(대|세트)\s*(면|이면|는|은|분|분은|라면|이라면)?\s*(얼마\S*)?\s*[?？]*$/.test(s0)) return h9 + n9[1] + '대 ' + C9[3].replace(/\s*\(.*/, '') + (/자재비/.test(C9[3]) ? ' 얼마' : ' 필요'); }
        if (P0 && /^(그거|이거|그건|이건)?\s*(누가|누구)\S*\s*(풀|해결|처리|맡아|챙겨)/.test(s0)) return P0 + ' 막힌 일 누가 풀어야 해';
        if (/^(그거|이거|그\s*자재|이\s*자재|그\s*부품)\s*(들어가는|쓰는|쓰이는|들어간)\s*(제품|프로젝트|모델)/.test(s0)) { var C0 = /(?<!\d)(\d{6})(?!\d)/.exec(A0); if (C0) return C0[1] + ' 자재 어디 프로젝트에 쓰여?'; }
        if (P0 && /^그\s*전(에|까지)\s*(끝내|해야|마쳐|할|해\s*둘|준비)/.test(s0)) return P0 + ' 다음 단계 전에 끝내야 할 일';
        if (P0 && /^(그럼|그러면)?\s*(우리|나|난|내가|우린)?(는|은|가)?\s*(뭐|무엇)부터\s*(해|하|할|봐)/.test(s0) && /^(그럼|그러면)/.test(s0)) return P0 + ' 뭐부터 해야 돼';
        if (/^(이거랑|그거랑|이것과|그것과)?\s*비슷한\s*(거|것|건|이슈|문제)?\s*(예전|전|과거)에/.test(s0) && s0.length < 30) { var K0 = /\b([A-Z]{3,6}-\d{1,4})\b/.exec(A0); return K0 ? K0[1] + ' 이랑 비슷한 이슈 예전에 어떻게 풀었어' : '가리킬 앞 줄 없음'; }
        if (/^(첫|두|세|네|다섯|\d)\s*번째\s*(거|것|건|꺼)/.test(s0) && s0.length < 20 && A0 && !/^\s*(\||-|\d+\.)\s/m.test(A0)) return '가리킬 앞 줄 없음';
        var s = String(q || '').trim(), m; if (!s || s.length > 24 || /#G\d|\d{6}|[A-Z]{3,}-\d/.test(s)) return s; if (CTX && Date.now() - CTX.at > 12e5) CTX = null; if (CTXN && Date.now() - CTXN.at > 12e5) CTXN = null;
        s = s.replace(/^(그럼|그러면|그리고|또)\s+/, ''); m = /^(.{1,18}?)(은|는)(?:\s+(.{0,10}))?\s*[?？]*$/.exec(s); if (!m) return String(q); var x = m[1].replace(/^(그|거기|그\s*프로젝트)\s*/, '').trim(), tail = (m[3] || '').replace(/[?？]/g, '').trim();
        if (CTXN && !tail && namesIn(x).length === 1 && x.replace(namesIn(x)[0], '').replace(/\s*(님|책임|선임|매니저)?\s*/, '') === '') return CTXN.q.split(CTXN.n).join(namesIn(x)[0]);
        if (!CTX) return String(q); var ps = projStr(x); if (ps.p && !ps.t && !tail && CTX.t) return ps.p + ' ' + CTX.t;
        if (ps.p || (tail && !/^(누구|뭐|무엇|언제|어디|얼마|몇|있|어때|어떻게|무슨)/.test(tail))) return String(q);
        var h = window.QA_SHORT.filter(function (k) { var r = k[0].exec(x); return r && r[0].length === x.length; })[0]; return h ? CTX.p + ' ' + h[1] : String(q);
    };
    window._qaCtxNote = function (q) {
        var sQ = String(q || '').trim(); if (sQ.length >= 8 && !/^\s*(그\s*중|그|이|거기|위|앞)/.test(sQ)) LASTQ = { q: sQ, at: Date.now() };
        var s = sQ, n = namesIn(s); if (n.length === 1 && s.length > n[0].length + 4) CTXN = { n: n[0], q: s, at: Date.now() }; else if (!n.length && s.length >= 8) CTXN = null;
        var ps = projStr(s); if (ps.p) CTX = { p: ps.p, t: ps.t.replace(/^(에|의|은|는)\s+/, ''), at: Date.now() }; else if (s.length >= 8 && !/^\s*(그|이|거기|위|앞|첫|두|세|비슷한|가리킬|작년|\d)/.test(s) && !/^[A-Z]{3,6}-\d+ 이랑/.test(s)) CTX = null; return CTX;
    };
    // 📊 "이거 엑셀로 줘" — 앞 답의 표를 그대로
    window._qaAnswerXlsx = async function () {
        var t = String((lastAnswer() || {}).text || ''), S7 = [], cur = null; t.split('\n').forEach(function (l) { if (/^\s*\|.*\|\s*$/.test(l)) { if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) return; (cur = cur || []).push(l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { c = c.replace(/\*\*/g, '').trim(); return /^-?\d{1,9}(\.\d+)?$/.test(c) ? +c : c; })); } else if (cur) { S7.push(cur); cur = null; } }); if (cur) S7.push(cur); if (!S7.length) return '📊 앞 답에 표가 없어 엑셀로 만들 것이 없습니다.'; if (window._tgqaRemote) return '📊 앞 답의 표 ' + S7.length + '개(' + (S7[0].length - 1) + '줄)를 엑셀로 만들 수 있지만, 파일은 PC 앱에서 물어봐야 저장됩니다.'; if (!window.XLSX) return null;
        var wb = XLSX.utils.book_new(); S7.slice(0, 10).forEach(function (A, i) { var ws = XLSX.utils.aoa_to_sheet(A); ws['!cols'] = A[0].map(function (_, c) { return { wch: Math.min(60, Math.max.apply(null, A.map(function (r) { return String(r[c] == null ? '' : r[c]).replace(/[가-힣]/g, 'xx').length; })) + 2) }; }); XLSX.utils.book_append_sheet(wb, ws, '표' + (i + 1)); }); var fn = 'AI문답_' + ymd(Date.now()).replace(/-/g, '') + '_' + String(new Date().getHours() * 100 + new Date().getMinutes()).padStart(4, '0') + '.xlsx'; XLSX.writeFile(wb, fn); return '📊 앞 답의 표 ' + S7.length + '개를 **' + fn + '** 로 저장했습니다.';
    };
    // 📊 열린 이슈가 많은 프로젝트 순 — 전부
    window._qaJiraRank = async function () {
        var J = await teamJira('AND resolution = Unresolved ORDER BY created DESC', 1000); if (!J) return null; var d = await views(), P5 = {}; J.I.forEach(function (i) { var n = J.own(i), p = P5[n] = P5[n] || { n: 0, w: 0, t: '' }; p.n++; if (i.answered === false) p.w++; if (String(i.created) > p.t) p.t = String(i.created).slice(0, 10); }); var K = Object.keys(P5).sort(function (a, b) { return P5[b].n - P5[a].n; }), nk = d ? d.V.filter(function (v) { return !(v.keys || []).length; }).length : 0, pm = function (n) { return ((d && d.V.filter(function (v) { return v.name === n; })[0]) || {}).pm || '-'; };
        return '📊 **열린 JIRA 이슈가 많은 프로젝트 순** — 모두 ' + J.I.length + '건\n\n| | 프로젝트 | 열린 이슈 | 답 없는 것 | 가장 최근 등록 | PM |\n|---|---|---|---|---|---|\n' + K.map(function (n, i) { return '| ' + [i + 1, n, P5[n].n, P5[n].w, P5[n].t, pm(n)].map(cell).join(' | ') + ' |'; }).join('\n') + (nk ? '\n\n개요에 JIRA 코드가 없는 진행 중 프로젝트 ' + nk + '개는 셀 수 없어 빠졌습니다.' : '') + '\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // ✅ 올해(작년) 닫힌 이슈 — 프로젝트·달별
    window._qaJiraYear = async function (q) {
        var y = new Date().getFullYear() - (/작년|지난해/.test(q) ? 1 : 0), d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null, C = await teamJira('AND resolved >= "' + y + '-01-01" AND resolved < "' + (y + 1) + '-01-01" ORDER BY updated DESC', 1000), N = await teamJira('AND created >= "' + y + '-01-01" AND created < "' + (y + 1) + '-01-01" ORDER BY created DESC', 1000); if (!C || !N) return null; var f = function (X) { return X.I.filter(function (i) { return !ns || !ns.length || ns.indexOf(X.own(i)) >= 0; }); }, a = f(C), b = f(N), P5 = {}; a.forEach(function (i) { P5[C.own(i)] = (P5[C.own(i)] || 0) + 1; }); var cap = C.I.length >= 1000 ? ' 이상' : '';
        return '✅ **' + y + '년에 닫힌 JIRA 이슈 ' + a.length + '건' + cap + '** · 새로 생긴 것 ' + b.length + '건' + (ns && ns.length ? ' — ' + ns.join(', ') : '') + '\n\n' + Object.keys(P5).sort(function (x, z) { return P5[z] - P5[x]; }).slice(0, 12).map(function (n) { return '- ' + n + ' ' + P5[n] + '건'; }).join('\n') + '\n\n개요에 JIRA 코드가 적힌 진행 중 프로젝트만 셌습니다. 이미 끝난 프로젝트의 이슈는 빠져 있습니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 📆 그 날짜에 마감(시작)인 업무 — 내 것 먼저
    window._qaTasksOn = async function (q) {
        var w = dayRange(q, false) || week(q), st = /시작/.test(q), d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null; await ident(); var me = (namesIn(q) || [])[0] || (person('') || {}).name || (window.getActiveUserName && window.getActiveUserName()) || ''; if (!w) return null;
        var cm = /(?:^|[\s(])(PM|ME|HW|FW|BLU|TSP|LCM|TOOL|SAL|CS|FA|기구|회로|영업|펌웨어)(?=$|[\s,)]|것|거|담당|쪽|업무|만)/i.exec(q), ct = cm ? ({ 기구: 'ME', 회로: 'HW', 영업: 'SAL', 펌웨어: 'FW' }[cm[1]] || cm[1].toUpperCase()) : '';
        var s = await scan('qa:ton:' + w[0] + ':' + w[1] + ':' + (st ? 's' : 'e') + ':' + (ns || []).join('|'), function (c) { var T = []; if (!ns || !ns.length || ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r || String(r[c.ci.status] || '').trim() === '완료') return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; var x = Date.parse(String(r[st ? c.ci.start : c.ci.plan] || '').slice(0, 10) + 'T00:00:00'); if (!(x >= w[0] && x <= w[1])) return; T.push({ x: x, n: pName(r), g: String(window._normalizeWbsDiscipline ? window._normalizeWbsDiscipline(r._담당구분) : r._담당구분 || '').split(/\s*,\s*/), w: String(rowWho(r, c.meta, c.members3) || ''), m: !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)), i: c.open ? i : -1, p: bare(c.project) }); }); return { project: bare(c.project), T: T }; }), A = []; s.list.forEach(function (p) { A = A.concat(p.T || []); }); if (ct) A = A.filter(function (t) { return t.g.indexOf(ct) >= 0; }); A.sort(function (a, b) { return a.x - b.x; });
        var M = A.filter(function (t) { return me && t.w.indexOf(me) >= 0; }), O = A.filter(function (t) { return M.indexOf(t) < 0; }), tb = function (L, n) { return '\n\n| ' + (st ? '시작' : '마감') + ' | 업무 | 프로젝트 | 담당 |\n|---|---|---|---|\n' + L.slice(0, n).map(function (t) { return '| ' + [md(t.x + 36e5), (t.m ? '📧 ' : '') + (t.i >= 0 ? '#G' + t.i + ' ' : '') + cut(t.n, 48), t.p, cut(t.w, 24) || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (L.length > n ? '\n\n외 ' + (L.length - n) + '건' : ''); };
        return '📆 **' + w[2] + ' ' + (w[1] - w[0] > DAY ? '(' + md(w[0]) + '~' + md(w[1]) + ') ' : md(w[0]) + ' ') + (ct ? ct + ' ' : '') + (st ? '시작하는' : '마감인') + ' 업무** — ' + (ns && ns.length ? ns.join(', ') + ' ' : '우리 팀 ') + A.length + '건, 그중 ' + (me || '나') + ' 담당 ' + M.length + '건' + (M.length ? '\n\n**' + me + ' 담당**' + tb(M, 15) : '') + (O.length ? '\n\n**그 밖의 팀 업무**' + tb(O, M.length ? 8 : 15) : '') + '\n\n📧 는 메일에서 온 업무입니다. 완료로 표시한 것은 뺐습니다.' + T0;
    };
    // 📧 그 날짜에 온 그 프로젝트 메일
    window._qaMailOn = async function (q) {
        var w = dayRange(q, true), d = await views(), ns = d ? await projNames(q, d.V) : []; if (!w || !ns.length) return null; var L = (await mailsOf('mon:all', ns, 120, function () { return 1; })).filter(function (r) { return r.t >= w[0] && r.t <= w[1]; }), U = {}; L = L.filter(function (r) { var k = r.sj + r.n; if (U[k]) return false; return U[k] = 1; });
        return '📧 **' + ns.slice(0, 3).join(', ') + ' — ' + w[2] + ' ' + (w[1] - w[0] > DAY ? '' : md(w[0]) + ' ') + '메일 업무 ' + L.length + '건**' + (L.length ? '\n\n' + L.slice(0, 20).map(function (r) { return '- ' + md(r.t) + ' ' + (r.i >= 0 ? '#G' + r.i + ' ' : '') + '**' + cut(r.n, 46) + '** · ' + cut(String(r.se).replace(/<.*$/, '').replace(/"/g, '').trim(), 20) + (ns.length > 1 ? ' · ' + r.ps[0] : '') + '\n  - ' + cut(r.c, 130); }).join('\n') + (L.length > 20 ? '\n- 외 ' + (L.length - 20) + '건' : '') : '\n\n그 날짜에 이 프로젝트로 들어온 메일이 앱에 없습니다.') + T0;
    };
    // 🚫 "담당자 박용훈 아닌 거"·"ZITRO 말고" — 빼고 보기
    var NOT_RE = /(아닌|아니고|말고|빼고|제외(하고|한)?|없이)/;
    window._qaJiraNot = async function (q) {
        var d = await views(), n = namesIn(q)[0], J = n ? await teamJira('AND resolution = Unresolved ORDER BY created DESC', 800) : null; if (!J) return null; var ns = d && projIn(q) ? await projNames(q, d.V) : null, I = J.I.filter(function (i) { return (!ns || !ns.length || ns.indexOf(J.own(i)) >= 0) && String(i.assignee || '').replace(/\s/g, '').indexOf(n) < 0; }), C = {}; I.forEach(function (i) { var a = i.assignee || '담당 없음'; C[a] = (C[a] || 0) + 1; });
        return '🪐 **' + (ns && ns.length ? ns.join(', ') + ' ' : '') + '열린 이슈 중 담당이 ' + n + ' 님이 아닌 것 ' + I.length + '건**\n- 담당별: ' + Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }).map(function (k) { return k + ' ' + C[k]; }).join(' · ') + '\n\n| 이슈 | 제목 | 담당 | 등록 | 프로젝트 |\n|---|---|---|---|---|\n' + I.slice(0, 20).map(function (i) { return '| ' + [i.key, cut(i.summary, 55), i.assignee || '없음', String(i.created || '').slice(0, 10), J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') + (I.length > 20 ? '\n\n외 ' + (I.length - 20) + '건' : '') + '\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    window._qaProjNot = async function (q) {
        var d = await views(), c = String(q).split(NOT_RE)[0], rest = String(q).slice(c.length), n = namesIn(rest)[0] || namesIn(c)[0]; if (!d || !n) return null; var ex = projStr(c).w.map(function (w) { return w.replace(/(은|는|이|가)$/, '').toUpperCase(); }); if (!ex.length) return null; var A = d.V.filter(function (v) { return v.pm === n; }), B7 = A.filter(function (v) { return !ex.every(function (w) { return v.name.toUpperCase().indexOf(w) >= 0; }); });
        return '🗂 **' + n + ' PM 프로젝트 중 ' + ex.join(' ') + ' 을(를) 뺀 ' + B7.length + '개** (모두 ' + A.length + '개)\n\n| 프로젝트 | 지금·다음 단계 | 막힘 |\n|---|---|---|\n' + B7.map(function (v) { return '| ' + [v.name, nextTx(v), (v.blocked || []).length].map(cell).join(' | ') + ' |'; }).join('\n') + T0;
    };
    // 🕐 이슈 최신순
    window._qaJiraLatest = async function (q) {
        var d = await views(), ns = d && projIn(q) ? await projNames(q, d.V) : null, J = await teamJira('ORDER BY created DESC', 400); if (!J) return null; var I = J.I.filter(function (i) { return !ns || !ns.length || ns.indexOf(J.own(i)) >= 0; }), op = I.filter(function (i) { return !i.resolution; }).length;
        return '🕐 **JIRA 이슈 최신순**' + (ns && ns.length ? ' — ' + ns.join(', ') : ' — 우리 팀 프로젝트') + '\n\n| 등록 | 이슈 | 제목 | 상태 | 담당 | 프로젝트 |\n|---|---|---|---|---|---|\n' + I.slice(0, 20).map(function (i) { return '| ' + [String(i.created || '').slice(0, 10), i.key, cut(i.summary, 55), i.resolution ? '닫힘' : '열림', i.assignee || '-', J.own(i)].map(cell).join(' | ') + ' |'; }).join('\n') + '\n\n최근 ' + I.length + '건 중 열린 것 ' + op + '건입니다.\n\n_(JIRA 에서 지금 읽음 — AI 호출 0회)_';
    };
    // 🗒 그 프로젝트의 안 끝난 업무
    window._qaProjTasks = async function (q) {
        var d = await views(), ns = d ? await projNames(q, d.V) : []; if (!ns.length) return null; var s = await scan('qa:ptask:' + ns.join('|'), function (c) { var T = [], mail = 0; if (ns.indexOf(bare(c.project)) >= 0) (c.rows || []).forEach(function (r, i) { if (!i || !r || String(r[c.ci.status] || '').trim() === '완료') return; var nx = c.rows[i + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return; var n = pName(r); if (!n) return; var m = !!(window._ganttRowIsMail && window._ganttRowIsMail(r, c.ci)), e = Date.parse(String(r[c.ci.plan] || r[c.ci.start] || '').slice(0, 10)); if (m && e < t00() - 14 * DAY) { mail++; return; } T.push({ n: n, e: e || 0, b: String(r[c.ci.start] || '').slice(5, 10), st: String(r[c.ci.status] || ''), m: m, w: String(rowWho(r, c.meta, c.members3) || ''), i: c.open ? i : -1 }); }); return { project: bare(c.project), T: T, mail: mail }; });
        var ST = { 진행: '할 일', 지연: '막힌 일', 보류: '막힌 일', 대기: '결정·요청' }; return ns.slice(0, 3).map(function (n) { var p = s.list.filter(function (x) { return x.project === n; })[0] || { T: [], mail: 0 }, G7 = p.T.filter(function (t) { return !t.m; }).sort(function (a, b) { return a.e - b.e; }), M = p.T.filter(function (t) { return t.m; }).sort(function (a, b) { return b.e - a.e; }), li = function (t) { return '| ' + [(t.i >= 0 ? '#G' + t.i + ' ' : '') + cut(t.n, 45), t.b.replace('-', '/') + ' ~ ' + (t.e ? md(t.e + 36e5) : '-'), ST[t.st] || t.st || '-', cut(t.w, 24) || '-'].map(cell).join(' | ') + ' |'; }, hd = '\n\n| 업무 | 기간 | 상태 | 담당 |\n|---|---|---|---|\n', late = G7.filter(function (t) { return t.e && t.e < t00(); }).length, F = G7.filter(function (t) { return !t.e || t.e >= t00(); });
            return '🗒 **' + n + ' 안 끝난 업무** — 일정 업무 ' + G7.length + '건' + (late ? '(마감이 지난 것 ' + late + '건)' : '') + ' · 최근 2주 메일 업무 ' + M.length + '건' + (F.length ? '\n\n**앞으로 할 일정 업무** (마감 빠른 순)' + hd + F.slice(0, 15).map(li).join('\n') + (F.length > 15 ? '\n\n외 ' + (F.length - 15) + '건' : '') : '') + (M.length ? '\n\n**최근 메일 업무**' + hd + M.slice(0, 12).map(li).join('\n') + (M.length > 12 ? '\n\n외 ' + (M.length - 12) + '건' : '') : '') + (p.mail ? '\n\n2주보다 오래된 메일 업무 ' + p.mail + '건은 뺐습니다.' : ''); }).join('\n\n---\n\n') + T0;
    };
    // 🏁 간트 양산일이 빠른 순
    window._qaMpOrder = async function () {
        var d = await views(); if (!d) return null; var A = d.V.map(function (v) { var m = mpAt(v); return m && { v: v, m: m }; }).filter(Boolean).sort(function (a, b) { return a.m.at - b.m.at; }), F = A.filter(function (x) { return x.m.at >= t00(); }), P6 = A.length - F.length, nd = d.V.length - A.length;
        return '🏁 **양산이 빠른 순** — 앞으로 양산할 ' + F.length + '개\n\n| | 프로젝트 | 간트 양산일 | 남은 날 | PM |\n|---|---|---|---|---|\n' + F.slice(0, 25).map(function (x, i) { return '| ' + [i + 1, x.v.name, ymd(x.m.at + 36e5), Math.round((x.m.at - t00()) / DAY) + '일', x.v.pm || '-'].map(cell).join(' | ') + ' |'; }).join('\n') + (F.length > 25 ? '\n\n외 ' + (F.length - 25) + '개' : '') + (P6 || nd ? '\n\n' + [P6 ? '양산일이 이미 지난 ' + P6 + '개' : '', nd ? '양산일이 없는 ' + nd + '개' : ''].filter(Boolean).join(', ') + '는 뺐습니다.' : '') + '\n\n간트 날짜 기준입니다. "간트랑 메일 양산일이 다른 프로젝트" 라고 물으면 어긋난 것을 볼 수 있습니다.' + T0;
    };
    // 🚫 [2026-12-16 실측] 없는 "PHOENIX 43" 은 열린 STELLAR 로, "SHUFFLER 7.0" 은 4.3 으로, "KGI 43" 은 75 로 말없이 답했다
    //    → 이름·크기를 프로젝트 색인과 맞대 보고, 없으면 없다고 하고 있는 것을 알려 준다. 부품 회사·약자는 이름으로 보지 않는다(데이터).
    window.QA_NOT_PROJ = window.QA_NOT_PROJ || /^(CSOT|BOE|AUO|LGD|LG|INNOLUX|SAMSUNG|SHARP|TIANMA|REALTEK|MEDIATEK|NOVATEK|PANEL|GLASS|TOUCH|MODEL|PROTO|SAMPLE|CONVERTER|BOARD|VINA|KOVINA|KORTEK|JIRA|GANTT|EDID|HDMI|USB|LVDS|TEAM|WEEK|TOP|LEVEL|REV|VER|VERSION|TFT|OLED|MINI|HOW|WHAT|WHICH|WHEN|SHOW|LIST|INCH|FLICKER|NOISE|CERTIFICATION|DESIGN|TOOLING)$/i;
    var PQ = /양산|담당|누구|이슈|JIRA|일정|메일|패널|막힌|샘플|PM|현황|상태|어디까지|단계|사양|재료비|원가|BOM|자재|보드|컨버터|고객/i;
    function idxList() { var D = (window._projectIndexCache || {}).data; return Array.isArray(D) ? D : (D && D.projects) || []; }
    function noProj(q) {
        var s = String(q || ''), L = idxList(); if (!L.length || s.length > 60 || !PQ.test(s) || /\d{6}|#G\d|[A-Z]{3,}-\d|sap|등록|만들|새\s*프로젝트|신규|추론|일반적/i.test(s)) return null;
        var H = L.map(function (e) { return { n: bare(e.file_name), h: (' ' + [e.file_name, e.model, e.customer].concat(e.keywords || [], e.modelCodes || [], e.topicKeywords || []).join(' ') + ' ').toUpperCase(), e: e }; }), nums = function (x) { var o = []; String([x.e.file_name, x.e.model, x.e.inch].concat((x.e.keywords || []).filter(function (k) { return /[A-Za-z가-힣]\S*\s*\d{1,2}(\.\d)?\s*("|”|인치|$)/.test(k); })).join(' ')).replace(/\d{1,2}(?:\.\d)?(?![\d])/g, function (n, i, a) { if (!/\d/.test(a.charAt(i - 1))) o.push(parseFloat(n)); return n; }); return o; };
        var re = /(^|[\s(])([A-Za-z][A-Za-z]{2,})\s+(\d{1,2}(?:\.\d)?)(?:"|”|인치)?(?=\s|$|[은는이가의에을를])(?!\s*(대|건|개|월|일|주|명|차|번|분기|년|시|EA|SET))/g, m; while ((m = re.exec(s))) {
            var w = m[2].toUpperCase(), N = parseFloat(m[3]); if (window.QA_NOT_PROJ.test(w)) continue; var C = H.filter(function (x) { return x.h.indexOf(w) >= 0; });
            if (!C.length) { if (w.length >= 4) return { w: w, size: m[3], C: [] }; continue; }
            var F = C.filter(function (x) { return (' ' + x.n.toUpperCase().replace(/[_\s.,()]+/g, ' ') + ' ').indexOf(' ' + w) >= 0 || String(x.e.model || '').toUpperCase().indexOf(w) >= 0; }); if (N >= 1 && F.length && !F.some(function (x) { return nums(x).some(function (k) { return Math.abs(k - N) <= 0.6; }); }) && !C.some(function (x) { return (x.e.keywords || []).some(function (k) { k = String(k).toUpperCase(); return k.indexOf(w) >= 0 && (k.match(/\d{1,2}(\.\d)?/g) || []).some(function (y) { return Math.abs(parseFloat(y) - N) <= 0.6; }); }); })) return { w: w, size: m[3], C: F.map(function (x) { return x.n; }) };
        }
        m = /(^|\s)([A-Za-z]{5,})\s*(프로젝트|모델|과제)/.exec(s); if (m && !window.QA_NOT_PROJ.test(m[2]) && !H.some(function (x) { return x.h.indexOf(m[2].toUpperCase()) >= 0; })) return { w: m[2].toUpperCase(), size: '', C: [] }; return null;
    }
    window._qaNoProjCheck = noProj;
    function near(a, b) { var p = [], i, j; for (i = 0; i <= a.length; i++) { p[i] = [i]; for (j = 1; j <= b.length; j++) p[i][j] = i ? Math.min(p[i - 1][j] + 1, p[i][j - 1] + 1, p[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : j; } return p[a.length][b.length]; }
    window._qaNoProj = async function (q) {
        var x = noProj(q); if (!x) return null; var nm = x.w + (x.size ? ' ' + x.size : ''); if (x.C.length) return '🚫 **' + nm + '** 프로젝트는 앱에 없습니다. 이름이 같은 것은 ' + x.C.slice(0, 8).map(function (n) { return '**' + n + '**'; }).join(', ') + ' 입니다.\n\n크기를 확인해서 다시 물어봐 주세요. 아직 앱에 안 만든 프로젝트일 수도 있습니다.' + T0;
        var T = {}; idxList().forEach(function (e) { (String(e.file_name).toUpperCase().replace('.JSON', '').match(/[A-Z]{4,}/g) || []).forEach(function (w) { T[w] = 1; }); }); var S8 = Object.keys(T).map(function (w) { return [w, near(x.w, w)]; }).filter(function (a) { return a[1] <= Math.max(1, Math.floor(x.w.length / 3)); }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, 3).map(function (a) { return a[0]; }), M = await mailsOf('np:' + x.w, null, 180, function (o) { return (o.n + ' ' + o.c + ' ' + o.sj + ' ' + o.d).toUpperCase().indexOf(x.w) >= 0; });
        return '🚫 **' + nm + '** — 이 이름의 프로젝트는 앱에 없습니다.' + (S8.length ? ' 혹시 **' + S8.join(', ') + '** 인가요?' : '') + (M.length ? '\n\n이 이름이 나오는 메일은 ' + M.length + '건 있습니다.\n' + M.slice(0, 4).map(function (r) { return mline(r, r.c); }).join('\n') : '\n\n최근 180일 메일에도 이 이름이 나오지 않습니다.') + T0;
    };
    // ✍️ [2026-12-16 실측] "스텔라 양산 언재야"·"셔플러4.3패널뭐야"·"kgi75 피엠 누구" — 한글 이름·오타·붙여 쓴 말은 만들어 둔 답을 하나도 못 썼다.
    //    질문을 먼저 다듬어 같은 길로 보낸다(낱말은 데이터, 답을 새로 만들지 않는다). 다듬은 글을 한 번 더 다듬어도 그대로여야 한다.
    window.QA_NORM = window.QA_NORM || {
        names: { '아무스넷': 'AMUSNET', '아뮤스넷': 'AMUSNET', '아무즈넷': 'AMUSNET', '아무누스': 'AMUSNET', '셔풀러': 'SHUFFLER', '셔플라': 'SHUFFLER', '스텔러': 'STELLAR', '옵시디안': 'OBSIDIAN', '유니데사': 'UNIDESA', '유로코인': 'EUROCOIN', '스플렌디둠': 'SPLENDIDUM', '슬림슬롯': 'SLIM SLOT', '슬림 슬롯': 'SLIM SLOT', '호리즌': 'HORIZON', '찌트로': 'ZITRO', '아이코닉': 'ICONIC', '암스넷': 'AMUSNET', '암유스넷': 'AMUSNET', '코나미': 'KONAMI', '지트로': 'ZITRO', '인트라롯': 'INTRALOT', '인트랄롯': 'INTRALOT', '판타지': 'FANTASY', '코스믹': 'COSMIC', '카스카다': 'KASCADA', '랜드마크': 'LANDMARK' },
        words: [[/언재/g, '언제'], [/밤\s*사이(에)?/g, '간밤에'], [/(성탄절|크리스마스)(?!\S*\s*(선물|인사))/g, '12월 25일'], [/(^|\s)피엠(?=\s|$|은|이|을)/g, '$1PM'], [/비오엠/g, 'BOM'], [/(^|\s)(지라)(?=\s|$)/g, '$1JIRA'], [/몇일/g, '며칠'], [/몇개/g, '몇 개'], [/(열린|닫힌|막힌)(이슈|프로젝트|일)/g, '$1 $2'], [/([가-힣A-Za-z0-9])(뭐야|뭐임|누구야|언제야|어디야|얼마야)\s*[?？]?$/, '$1 $2'], [/뭐임/g, '뭐야'], [/골치\s*(아픈|아프)/g, '심각한'], [/(메일|이슈|업무)(을|를)?\s*(훑어|읊어|뽑아|뿌려)\s*(봐|주세요|줘)(?=\s|$)/g, '$1 보여줘'], [/^(?!.*(?:이번|지난|다음|오늘|어제))(.*[A-Z].*이슈\s*)(요약본|정리본)?\s*(하나)?\s*(만들어\s*줘|정리|요약)(해\s*줘)?\s*$/, '$1보여줘'], [/(^|\s)(누구|언제|뭐)\s*[?？]?$/, '$1$2야']],
        asks: [[/^(나\s*)?(지금|이제|오늘)?\s*(나\s*)?(뭐|무엇)부터\s*(해|하지|할까|하면\s*돼|해야\s*(해|돼|하지))\s*[?？]?$/, '오늘 할 일 우선순위 정해줘'], [/^((?:[A-Z][A-Z0-9.\-]*|\d[\d.]*)(?:\s+(?:[A-Z][A-Z0-9.\-]*|\d[\d.]*))*)\s+(?:열린\s*|미해결\s*)?이슈(?:\s*(?:보여|알려)\s*줘)?\s*[?？]?$/, function (m, a) { return a.replace(/\s*JIRA$/, '') + ' JIRA 열린 이슈 보여줘'; }], [/^((?:[A-Z][A-Z0-9.\-]*|\d[\d.]*)(?:\s+(?:[A-Z][A-Z0-9.\-]*|\d[\d.]*))*)\s+일정\s*[?？]?$/, '$1 일정 알려줘']]
    };
    // 🧹 [2026-12-16 실측] "열린 이슈 표로 깔끔하게" 가 '표로·깔끔하게' 를 제목 검색어로 써서 0건이라 했다 — 이슈·메일·업무를 묻는 말의 군말은 걷어낸다(데이터)
    window.QA_NORM.filler = window.QA_NORM.filler || /(?<!한)(^|\s)(간단하게|간단히|간략하게|간략히|깔끔하게|깔끔히|예쁘게|보기\s*좋게|표로|한눈에|솔직히|대충|대략|싹\s*다|싹|빠짐\s*없이|쭉|꼼꼼히|꼼꼼하게|제발|얼른|빨리\s*좀|좀|한\s*번만|일단|혹시|정확히|정확하게|실제로|도대체|대체|진짜|자|음|어|저기|있잖아)(?=\s|$)/g;
    var PTC = '(?!은|는|이(?![슈])|가|을|를|의|에|도|랑|와|과|로|으로|한테|쪽|만|까지|부터|보다|처럼|용|형|인치|번|차|월|일|주|년|개|건|대|시|분|호|팀)';
    window._qaNorm = function (q) {
        var s = String(q || ''), N = window.QA_NORM, A = Object.assign({}, window.QA_PROJ_KO_ALIAS || {}, N.names); if (!s || s.length > 120 || /#G\d|@|https?:|\n/.test(s)) return s;
        Object.keys(A).sort(function (a, b) { return b.length - a.length; }).forEach(function (k) { if (s.indexOf(k) >= 0) s = s.split(k).join(A[k]); });
        // '영익씨·희철 책임' → 명단에 하나뿐인 이름으로
        try { s = s.replace(/(^|\s)([가-힣]{2})\s?(씨|책임|선임|매니저|님)(?=\s|$|[은는이가한의도])/g, function (a, b, g, t) { var C = roster().filter(function (r) { return r && r.active !== false && String(r.name || '').length === 3 && r.name.slice(1) === g; }); return C.length === 1 ? b + C[0].name + (t === '씨' ? '' : ' ' + t) : a; }); } catch (e) { /* 명단 없음 */ }
        s = s.replace(/\b(SHUFFLER|OBSIDIAN|KGI|AMUSNET|KONAMI|KASCADA|HORIZON|LANDMARK|ZITRO)(\d)/ig, '$1 $2');
        if (custIn(s) || projIn(s)) s = s.replace(/(^|\s)듀얼(?=\s|$)/g, '$1DUAL').replace(/(^|\s)업라이트(?=\s|$)/g, '$1UPRIGHT').replace(/([가-힣]\s+)플랫(?=\s|$)/g, '$1FLAT').replace(/(\d\s*)플랫/g, '$1 FLAT').replace(new RegExp('((?:SHUFFLER|OBSIDIAN|KGI|AMUSNET|KONAMI|KASCADA|HORIZON|LANDMARK|ZITRO|STELLAR|COSMIC|ICONIC|FANTASY)\\s?(?:\\d{1,2}(?:\\.\\d)?)?|\\d\\.\\d)' + PTC + '(?=[가-힣])', 'ig'), '$1 ').replace(/[A-Za-z]{3,}/g, function (w) { return custIn(w) || projIn(w) ? w.toUpperCase() : w; });
        if (/이슈|JIRA|메일|업무|일정|마감/i.test(s) && !/써\s*줘|초안|작성|공지|등록|회의록/.test(s)) { var f0; do { f0 = s; s = s.replace(N.filler, '$1').replace(/\s{2,}/g, ' ').trim(); } while (s !== f0); if (s.length < 5) s = String(q || ''); }
        N.words.concat(N.asks).forEach(function (x) { s = s.replace(x[0], x[1]); });
        return s.replace(/\s{2,}/g, ' ').trim();
    };
    var o = window._qaFollowupResolve;
    if (typeof o === 'function' && !o._planner) {
        var w = function (q) { var r = ''; var nq = String(q || '').trim(); try { nq = window._qaCtxFill(window._qaNorm(nq)); } catch (e) { nq = String(q || '').trim(); }
            if (nq && nq !== String(q || '').trim()) { var nx = w.call(this, nq); return nx ? (nx.q || nx.local || nx.detail ? nx : Object.assign({}, nx, { q: nq })) : { q: nq }; }
            try { window._qaCtxNote(q); } catch (e) { /* 기억만 못 함 */ }
            try { r = noProj(String(q || '')) ? '_qaNoProj' : route(String(q || '')); } catch (e) { r = ''; window._qaRouteErr = (window._qaRouteErr || 0) + 1; window._qaRouteErrMsg = String(e && e.message || e); try { console.error('[qa route]', e); } catch (e2) { /* 기록만 못 함 */ } }
            // 답 글에 파일 이름이 안 적히는 일이 많아("POLED 21 프로젝트는 …") 질문이 말한 프로젝트를 기억해 둔다 — 꼬리 질문은 그대로 둔다
            try { if (!/^\s*(그|거기|이거|이\s*중|위|방금|앞)/.test(String(q || '')) && window._qaProjMentioned) window._qaProjMentioned(String(q || '')).then(function (m) { var E = (m && m.entries) || []; PREV = E.length === 1 ? bare(E[0].file_name) : ''; }, function () { PREV = ''; }); } catch (e) { PREV = ''; }
            if (/^히스토리 ▸\S+$/.test(String(q || '').trim()) && window._qaHistMem) return { direct: '_qaHist5W', q: window._qaHistMem.q + ' ' + String(q).trim().slice(5) };
            var h9 = window._qaHistOf ? window._qaHistOf(String(q || '').trim()) : null; if (h9 && (h9.syn.length || /#G\d|[A-Z]{3,7}-\d/.test(q) || (/육하|[6육]\s*하/.test(q) && h9.w.replace(/[\s\d]/g, '').length > 2))) return { direct: '_qaHist5W' };
            if (r) return { direct: r };
            /* 'SAP 에서 MV315 패널 종류 몇 개' — 자재 찾기(js/33)가 알아듣는 말로 바꿔 넘긴다 */
            var sq = String(q || ''), st = /sap/i.test(sq) && /(종류|몇\s*(개|가지)|뭐\s*있|목록)/.test(sq) && !/\d{6}|재고|가격|발주|오더|BOM/i.test(sq) ? (sq.replace(/sap/ig, '').match(/[A-Za-z][A-Za-z0-9\-]{3,}/) || [])[0] : ''; if (st) return { q: 'SAP *' + st.toUpperCase() + '* 자재 조회' };
            // 이어 묻기로 만든 안쪽 문장("이슈 GABJO-9 왜" · "자재 303033 단가")은 옛 규칙보다 먼저
            var in1 = String(q || '').trim(), in9 = window._qaCtxFill ? window._qaCtxFill(in1) : in1; if (typeof in9 === 'string' && /^이슈 [A-Z]{3,7}-\d+ (왜|댓글|기간|재시험|메일|비슷|첨부|보고자)$/.test(in9)) return { direct: '_qaIssueAsk', q: in9 };
            var x = o.apply(this, arguments); if (x) { try { var p0 = x.q ? lastProj(String(q || '')) : ''; if (p0 && String(x.q).indexOf(p0) < 0 && !/#G\d|[A-Z]{3,}-\d|\d{6}/.test(x.q)) x.q = p0 + ' ' + x.q; } catch (e) { /* 그대로 */ } return x; }
            // 앞 답이 다른 프로젝트 하나를 다뤘으면 "그 중 …" 도 그 프로젝트 얘기다 — 안 적으면 열린 프로젝트(STELLAR32)로 샜다(2026-12-16 실측)
            try { var pn = lastProj(String(q || '')); if (pn) return { q: pn + ' ' + String(q).trim() }; } catch (e) { /* 원래 길 */ }
            return x;
        };
        Object.keys(o).forEach(function (k) { w[k] = o[k]; }); w._planner = 1; window._qaFollowupResolve = w;
    }
})();
