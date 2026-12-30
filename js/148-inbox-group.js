// 🧵 [2026-12-28 사용자 요청 "사람이 선택 분리해야 하는 메일이 너무 많음"] 업무 보관함 묶어 보기
//   실측: 대기 214장이 이야기로는 127가지였다 — 같은 메일 줄기를 답장마다 다시 고르고 있었고, 급여·사무용품처럼
//   개발 프로젝트 메일이 아닌 것에도 "어느 프로젝트인가" 를 물었다. 그래서
//   ① 같은 줄기는 한 줄로(한 번 고르면 그 줄기 전부) ② 까닭이 같은 것끼리 모아 한 번에 처리.
//   스스로 배치하거나 지우지 않는다 — 전부 사람이 누를 때만, 치운 것은 [↩ 삭제 취소]로 돌아온다.
//   카드(js/14c)는 그대로 쓴다: 이미 그려진 카드를 줄 아래로 옮길 뿐이라 카드의 모든 단추가 살아 있다.
//   끄기: localStorage.gantt_inbox_group_off='1'
(function () {
    window.INBOX_GROUP = window.INBOX_GROUP || {
        // 개발 프로젝트 메일이 아닌 것(제목에서만 본다 — 본문의 인용·서명에 걸리지 않게)
        notProject: ['급여명세', '성과급', '인사평가', '안전보건교육', '사무용품', '법인카드', '연말정산', '건강검진', '경조사',
            'farewell', 'your receipt', '프론티어', 'frontier', '사내 행사', '동호회', '회식', '설문 알림', '정리정돈', '부재 안내'],
        // 제품이 아니라 팀에 온 일(제목에서만, 제품 이름이 없을 때만) — 보관함과 이미 배치된 메일 3,934통에 돌려 제품 메일을 잘못 집은 것이 0건인 말만(2026-12-28)
        teamWords: [/원가\s*추정|코드\s*생성\s*및/, /dummy\s*code/i, /ECO\s*일정\s*준수/i, /(수입|입고)\s*일정\s*(조정|협조)/, /^\s*\[공지\]/, /(마감|제출)\s*일정\s*(공유|안내)/, /정리\s*대상/, /권한\s*(승계|부여|신청)/,
            /과제\s*이월|이월\s*여부/, /(업체\s*승인|SPL\s*\d+\s*종).{0,30}신뢰성|신뢰성.{0,40}(업체\s*승인|SPL\s*\d+\s*종)/i, /모델\s*정리/, /변경점\s*신고\s*접수/,
            /test\s*jig/i, /해외\s*출장\s*보고서/, /잔상\s*기준/, /traceability\s*requirement/i, /마감\s*공지/, /결제\s*단말기/,
            /계측기|계측\s*선반|compressor/i],   // 장비를 사는 일은 우리 팀 업무다 — '프로젝트 메일 아님' 에 섞여 [모두 치우기] 한 번에 사라질 수 있었다(2026-12-31)
        replyPrefix: /^\s*((re|fw|fwd|aw|e|회신|전달|답장|reminder|回复|trả lời)\s*(\[\d+\])?\s*[:：>]\s*)+/i,
        ai: { batch: 9, body: 600, past: 25 },   // 🤖 AI 로 나눠 보기 — 한 번에 묻는 줄 수 · 본문 글자 · 보여 줄 지난 결정 수
        codeMin: 3, codeShare: 0.8,   // 번호 추천: 그 번호가 적힌 업무가 이만큼 있고 이 비율 넘게 한 프로젝트일 때만(대기 줄 60개로 재니 이 값에서 섞이는 것이 없었다)
        // 결재 문서의 핵심 한 줄 — 본문 표에서 앞의 것부터 찾는다(머리말 '기안 … 완료/결재' 로는 무슨 일인지 모른다)
        apvGist: [/Mô tả Lý Do Th\S*\s+\S+\s*(?:변경 사유 1 Lý do thay đổi 1\s*)?(.{8,110})/, /시험\s*목적\s*\(사유\)\s*(?:1\.\s*목적\s*-\s*)?(.{8,110})/, /품의\s*사유\s*:\s*(.{4,90})/, /기타\s*특이사항\s*:\s*(.{10,110})/, /수정\s*내역\s*-?\s*(.{8,100})/, /(?:생성|변경|등록)\s*사유\s*[-:]?\s*(.{4,90})/, /(전환\s*예정일\s*[\d-]+)/, /^\s*(.{10,80}?(?:건으로|요청\s*건|의\s*건))/, /내\s*용\s*:?\s*(.{10,110})/],
        apvCut: /\s*(행추가|변경 사유 2|\(2\) 변경|DATE\b|Check List|이미지 Hình|\[첨부\]|■|\d\.\s*(적용|업무|반제품|LTB|품의|금형비)).*$/,
        likeChars: 14,   // 제목 앞 글자가 이만큼 같으면 붙여 놓고 '같이 고르기' 를 준다 — 배치된 메일로 재니 열에 하나는 다른 프로젝트라 합치지는 않는다(2026-12-29)
        chipMax: 4, headMin: 20, keepDismissed: 300, parallel: 40,   // 같은 파일에 쓰는 것은 한 묶음(40)으로 모인다(js/15b MS_HEADLESS_MAX_JOBS) — 4장씩 보내면 파일을 열 배 자주 다시 썼다
       
        // 이름 비교에서 뺄 흔한 말(프로젝트를 가르지 못한다)
        common: ['display', 'monitor', 'main', 'proto', 'sample', 'request', 'update', 'label', 'board', 'panel', 'touch', 'test', 'weekly', 'call', 'minutes', 'the', 'for', 'and', 'new', 'btn', 'tpr', 'mvd', 'tvd', 'dual']
    };
    var P = window.INBOX_GROUP, VIEW = 'gantt_inbox_view_v1', DIS = 'gantt_inbox_notproj_v1', _open = {}, _sel = {}, _stories = [], _cands = [], _busy = false;
    var en = function () { return window._currentLang === 'en'; }, T = function (k, e) { return en() ? e : k; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var off = function () { try { return localStorage.getItem('gantt_inbox_group_off') === '1'; } catch (e) { return false; } };
    var grouped = function () { try { return localStorage.getItem(VIEW) !== 'cards'; } catch (e) { return true; } };
    var subjOf = function (it) { return String((it.mailRaw || {}).subject || (it.task || {})['업무명'] || ''); };
    var isCatch = function (c) { return !!(window._mailRouteIsCatchAll && window._mailRouteIsCatchAll(c)); };
    // 모델 칸에 품번이 적힌 프로젝트는 단추만 보고 알아볼 수 없다 → 파일 이름(고객_모델_크기)으로
    var nameOf = function (c) { if (/P\s*\/?\s*N\s*[:.]|REF\s|^\d{5,}/i.test(String(c.model || '')) && c.file_name) return String(c.file_name).replace(/\.json$/i, '').replace(/_/g, ' ').slice(0, 34); return [String(c.model || c.customer || c.file_name || '').slice(0, 34), c.inch && String(c.model || '').indexOf(String(c.inch)) < 0 ? c.inch + '"' : ''].filter(Boolean).join(' '); };
    var dismissed = function () { try { return JSON.parse(localStorage.getItem(DIS) || '{}') || {}; } catch (e) { return {}; } };

    /** 같은 이야기의 열쇠 — 답장·전달 꼬리표를 벗긴 제목. 너무 짧은 제목('OO')은 남과 묶지 않는다 */
    function storyKey(it) {
        var s = subjOf(it), p; do { p = s; s = s.replace(P.replyPrefix, ''); } while (s !== p);
        s = s.toLowerCase().replace(/[\s"'“”.,_\-]+/g, ' ').trim();
        return s.length < 6 ? 'one:' + it.uid : s;
    }
    var words = function (s) { return (String(s || '').toLowerCase().match(/[a-z][a-z]{2,}|[a-z]+\d+[a-z0-9]*|\d{5,}/g) || []).filter(function (w) { return P.common.indexOf(w) < 0; }); };
    /** 제목에 이름이 나온 프로젝트 — 고객사 이름만 맞는 것은 세지 않는다(그 고객 전부가 걸린다) */
    function named(subject, cands) {
        var W = {}; words(subject).forEach(function (w) { W[w] = 1; });
        return cands.map(function (c) {
            var root = words(String(c.customer || '').split('>')[0]), own = words([c.model, String(c.customer || '').split('>').slice(1).join(' ')].join(' '));
            var hit = own.filter(function (w, i) { return (W[w] || nearIn(w, W)) && root.indexOf(w) < 0 && own.indexOf(w) === i; });
            return { c: c, n: hit.length };
        }).filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; }).map(function (x) { return x.c; });
    }
    /** 이름을 한 글자 빠뜨려 적은 제목(긴 이름만) — 앞 네 글자가 같고 한 글자만 모자라거나 남을 때 */
    function nearIn(w, W) { if (w.length < 7 || /\d/.test(w)) return false; return Object.keys(W).some(function (x) { if (/\d/.test(x) || Math.abs(x.length - w.length) !== 1 || x.slice(0, 4) !== w.slice(0, 4)) return false; var L = x.length > w.length ? x : w, S = x.length > w.length ? w : x, i = 0; while (i < S.length && L[i] === S[i]) i++; return L.slice(i + 1) === S.slice(i); }); }
    /** 📐 [2026-12-28] 이름이 같은 형제 제품은 제목에 적힌 크기로 가른다('이름 55"' 에 27·55 를 다 내밀었다). 크기가 맞는 곳이 없으면 그대로 */
    function inchOf(c) { return parseFloat(c.inch || (/(\d{1,2}(?:\.\d)?)\s*(?:"|”|'')/.exec(String(c.model || '')) || /(?:^|[^\dA-Za-z])(\d{2}(?:\.\d)?)(?![\d.])/.exec(String(c.model || '') + ' ' + String(c.file_name || '')) || [])[1]) || 0; }
    function inchesIn(subject) { var I = [], m, re = /(\d{1,2}(?:\.\d)?)\s*(?:"|”|''|인치|[\- ]?inch\b)|(?:^|[^\d.])(\d{1,2}\.\d)(?![\d.])/gi; while ((m = re.exec(String(subject || '')))) I.push(parseFloat(m[1] || m[2])); return I; }
    function sized(subject, L) {
        if (L.length < 2) return null; var I = inchesIn(subject); if (!I.length || !L.some(function (c) { var v = inchOf(c); return v && I.some(function (x) { return Math.abs(x - v) < 0.6; }); })) return null;
        var H = L.filter(function (c) { var v = inchOf(c); return !v || I.some(function (x) { return Math.abs(x - v) < 0.6; }); }); return H.length && H.length < L.length ? H : null;
    }
    /** 🔢 제목의 6자리 번호가 한 프로젝트의 업무에만 몰려 있으면 추천 — 프로젝트 파일을 읽어 번호 → 곳을 한 번 만든다(10분). 저절로 배치하지 않는다 */
    var _tc = null, CODE = /(?:^|[^\d.])(1[0-3]\d{4}|30\d{4}|50\d{4})(?!\d)/g;
    function codes9(t) { var o = {}, m; CODE.lastIndex = 0; while ((m = CODE.exec(String(t || '')))) { o[m[1]] = 1; CODE.lastIndex = m.index + m[0].length; } return Object.keys(o); }
    async function loadCodes() {
        if (!window._qaSourcesFor || (_tc && Date.now() - _tc.t < 6e5)) return false; var had = !!_tc; _tc = { t: Date.now(), m: (_tc || {}).m || {} };
        try { var S = ((await window._qaSourcesFor('모든 프로젝트 업무')) || {}).srcs || [], M = {}, t = Date.now();
            for (var i = 0; i < S.length; i++) { var f = S[i].fid || (S[i].open ? window.currentDriveFileId : ''); if (!f) continue; (S[i].gd || []).forEach(function (r) { if (r) codes9(r.filter(function (v) { return typeof v === 'string'; }).join(' ') + ' ' + ((r._mailRaw || {}).subject || '')).forEach(function (c) { (M[c] = M[c] || {})[f] = (M[c][f] || 0) + 1; }); }); if (Date.now() - t > 40) { await new Promise(function (z) { setTimeout(z, 0); }); t = Date.now(); } }
            _tc.m = M; return !had;
        } catch (e) { return false; }
    }
    window._inboxCodeHome = function (subject, cands, M) {
        M = M || (_tc || {}).m || {}; var out = {}; codes9(subject).forEach(function (c) {
            var F = M[c] || {}, L = Object.keys(F).map(function (f) { return { c: (cands || []).filter(function (y) { return y.drive_file_id === f; })[0], n: F[f] }; }).filter(function (x) { return x.c && !isCatch(x.c); }).sort(function (a, b) { return b.n - a.n; }), of = L.reduce(function (a, x) { return a + x.n; }, 0);
            if (L.length && L[0].n >= P.codeMin && L[0].n / of >= P.codeShare) { var id = L[0].c.drive_file_id; if (!out[id] || out[id].n < L[0].n) out[id] = { c: L[0].c, n: L[0].n, of: of, code: c }; }
        }); return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return b.n - a.n; });
    };
    /** 🏷 글에 적힌 제품 번호(50xxxx)가 등록된 프로젝트 — 한 곳일 때만. 이름이 비슷한 형제보다 번호가 먼저다 */
    window._inboxProdCode = function (text, cands) {
        var H = {}, m, re = /(?:^|\D)(50\d{4})(?!\d)/g, t = String(text || ''); while ((m = re.exec(t))) { (cands || []).forEach(function (c) { if (!isCatch(c) && new RegExp('(^|\\D)' + m[1] + '(?!\\d)').test([c.model, c.customer].concat(c.keywords || []).join(' '))) H[c.drive_file_id] = { c: c, code: m[1] }; }); re.lastIndex = m.index + 6; }
        var K = Object.keys(H); return K.length === 1 ? H[K[0]] : null;
    };
    /** 줄에 보일 한마디 — 보낸 사람 · 날짜 · 핵심(메일 분석이 적은 첫 문장, 없으면 이번 글의 앞부분) */
    window._inboxGist = function (L) {
        var it = L.slice().sort(function (a, b) { return tsOf(b) - tsOf(a); })[0] || {}, m = it.mailRaw || {}, pc = (window._mailContentParse && window._mailContentParse((it.task || {})['상세내용'] || '')) || {}, g = String(pc.core || (/\[핵심내용\]\s*([^\n]*)/.exec(String((it.task || {})['상세내용'] || '')) || [])[1] || '').replace(/🔗\s*\S+/g, '').replace(/\s+/g, ' ').trim();
        if (g.length < 12) g = String((window._qaMailOwn && window._qaMailOwn(m.body2000 || m.body || '')) || '').replace(/\s+/g, ' ').replace(/^(안녕하(세요|십니까)\S*\s*)+/, '').trim();
        if (m.approval) { var ab = (String(m.body2000 || '').split(/본문\(그룹웨어\)\s*[─-]*/)[1] || '').replace(/\s+/g, ' '), ax = ''; P.apvGist.some(function (re) { var h = re.exec(ab); if (h) ax = h[1].replace(P.apvCut, '').trim(); return ax.length > 3; }); var pc9 = (/(?:^|\D)(50\d{4})(?!\d)/.exec(ab) || [])[1]; g = [m.approval.formName, pc9, ax].filter(Boolean).join(' · ') || g; }
        var w = String(m.sender || '').replace(/<.*$/, '').replace(/['"]/g, '').trim() || String(m.sender || '').replace(/[<>]/g, '').split('@')[0], d = tsOf(it);
        return { w: w.slice(0, 16), d: d ? mdOf(d) : '', g: g.slice(0, 150) };
    };
    /** ⏰ 글에 적힌 회신 기한 → 'MM/DD' 날짜(ms). '~12/21까지' · '기한 : ~ 12/29(수)' · '12월 24일까지' · '회신기한 12/21' */
    function dueOf(t, base) {
        var s = String(t || ''), m = /(?:기한|마감|회신\s*일정)[^\d\n]{0,8}(?:20)?(?:\d{2}[.\/년]\s*)?(\d{1,2})\s*[\/월]\s*(\d{1,2})/.exec(s) || /(?:^|[^\d일월주말요\s)~])\s*~\s*(\d{1,2})\s*[\/월]\s*(\d{1,2})(?!\d|\s*주)/.exec(s) ||   /* '1/4 ~ 1/13' 은 기간 */ /(\d{1,2})\s*[\/월]\s*(\d{1,2})\s*일?\s*(?:\([^)]{1,3}\)|[월화수목금토일]요일)?\s*(?:\d{1,2}\s*시)?\s*까지/.exec(s);
        if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) return 0;
        var b = new Date(base || Date.now()), d = new Date(b.getFullYear(), m[1] - 1, +m[2]); if (d - b < -200 * 864e5) d.setFullYear(d.getFullYear() + 1);
        return d - b > -864e5 && d - b < 120 * 864e5 ? +d : 0;   // 메일보다 앞선 날짜는 기한이 아니다
    }
    var tsOf = function (it) { return Date.parse(String((it.mailRaw || {}).date || '').replace(' ', 'T')) || 0; };
    /** 이 줄기의 기한과 내가 답한 날 — 내가 보낸 메일이 요청 뒤에 있으면 답한 것 */
    function stateOf(L) {
        var me = String(window._appUserKey || window._nasAccount || '').toLowerCase(), S = L.slice().sort(function (a, b) { return tsOf(a) - tsOf(b); }), due = 0, dt = 0, mine = 0;
        S.forEach(function (it) {
            var m = it.mailRaw || {}, own = me && String(m.sender || '').toLowerCase().indexOf(me + '@') >= 0, t = tsOf(it);
            if (own) { if (/회신|드립니다|송부|확인했|완료/.test(String(m.body2000 || '').slice(0, 200)) && !/부탁\s*드립니다/.test(String(m.body2000 || '').slice(0, 200))) mine = t; return; }
            var d = dueOf(m.subject, t) || dueOf(String(m.body2000 || '').split(/-{3,}\s*Original|\nFrom\s*:/)[0].slice(0, 1200), t); if (d) { due = d; dt = t; }
        });
        return { due: due, mine: mine && (!dt || mine > dt) ? mine : 0 };
    }
    window._inboxStateOf = stateOf;
    /** 📬 [2026-12-28 실측] 내가 보낸 회신은 다른 프로젝트에 들어가 있거나 아직 안 들어와서 보관함만 보면 "기한 남음" 으로 잘못 알렸다
     *  → 기한이 적힌 줄만 편지함(보낸 편지함 포함)에서 같은 제목의 내 회신을 찾아 둔다. 편지함을 못 읽으면 그대로(모름) */
    var _box = {}, _boxAt = 0;
    async function boxFill(S) {
        var me = String(window._appUserKey || window._nasAccount || '').toLowerCase(), D = S.filter(function (s) { return s.due && !s.mine; }); if (!me || !D.length || !window._qaBoxLater9) return true;
        var at = function (s) { return Math.min.apply(null, s.items.map(tsOf)); }, L = await window._qaBoxLater9(Math.max(Math.min.apply(null, D.map(at)), Date.now() - 45 * 864e5)); if (!L) return false;
        // 요청한 사람(줄기에서 나 말고 맨 먼저 보낸 이)에게 간 것만 회신이다 — 팀에 "업데이트 부탁" 이라고 돌린 것은 아직 답한 게 아니다
        var asker = function (s) { var f = s.items.filter(function (i) { return String((i.mailRaw || {}).sender || '').toLowerCase().indexOf(me + '@') < 0; }).sort(function (a, b) { return tsOf(a) - tsOf(b); })[0], x = String(((f || {}).mailRaw || {}).sender || ''); return [(x.match(/[\w.+-]+@[\w.-]+/) || [''])[0], x.replace(/<.*/, '').replace(/["']/g, '').split('/')[0].trim()].filter(function (v) { return v.length > 1; }).map(function (v) { return v.toLowerCase(); }); };
        D.forEach(function (s) {
            var A = asker(s);
            L.forEach(function (y) { var to = String(y.to || '').toLowerCase(); if (y.t > at(s) && A.some(function (a) { return to.indexOf(a) >= 0; }) && String((y.f || '') + ' ' + (y.w || '')).toLowerCase().indexOf(me + '@') >= 0 && storyKey({ uid: '', mailRaw: { subject: y.sj } }).indexOf(s.key) === 0) { _box[s.key] = Math.max(_box[s.key] || 0, y.t); } });
            if (_box[s.key]) s.mine = _box[s.key];
        });
        return true;
    }
    window._inboxBoxFill = boxFill;
    /** 🔗 [2026-12-28 실측] 같은 이야기인데 앞머리 표시([협조 요청]/[일정 업데이트])나 끝말만 달라 여러 줄로 나뉘던 것 — 앞머리·날짜를 떼고 남은 낱말이
     *  4개 넘게, 짧은 쪽의 80% 넘게 겹치면 한 줄. 제목 721가지로 재니 걸린 434쌍 중 386쌍이 같은 곳에 배치돼 있었고, 갈린 것도 읽어 보니 같은 이야기였다.
     *  둘 다 코드가 적혔는데 겹치는 코드가 없으면 다른 이야기. 화면에서 묶기만 한다 */
    var SAME = { min: 4, share: 0.8, union: 0.3, common: /^(요청|확인|건|re|fw|for|and|the|of|공유|관련|안내|문의|협조|업데이트|검토|송부|회신|진행|일정)$/ };
    var _gm = {}, _gn = 0;   // 같은 제목을 줄마다 다시 풀지 않는다(90줄 × 배치 기록 200건이면 1.1초였다)
    function gist(k) { k = String(k || ''); if (!_gm[k]) { if (++_gn > 4000) { _gm = {}; _gn = 0; } _gm[k] = gist0(k); } return _gm[k]; }
    function gist0(k) {
        var t = String(k || '').toLowerCase().replace(/^(\s*(\[[^\]]*\]|\d{6}[_\s]))+/, '').replace(/\([^)]*(순위|주차|까지)[^)]*\)/g, ' '), W = {};
        (t.match(/[a-z0-9.\-]{2,}|[가-힣]{2,}/g) || []).forEach(function (w) { w = w.replace(/(요청의?|드립니다|의|건)$/, ''); if (w.length > 1 && !SAME.common.test(w)) W[w] = 1; });
        return { w: Object.keys(W), c: String(k || '').match(/(?<!\d)\d{5,7}(?!\d)/g) || [] };
    }
    function sameStory(a, b) {
        var m = Math.min(a.w.length, b.w.length); if (m < SAME.min) return false;
        var n = a.w.filter(function (x) { return b.w.indexOf(x) >= 0; }).length; if (n < SAME.min || n / m < SAME.share || n / (a.w.length + b.w.length - n) < SAME.union) return false;
        return !(a.c.length && b.c.length && !a.c.some(function (x) { return b.c.indexOf(x) >= 0; }));
    }
    window._inboxSameStory = function (a, b) { return sameStory(gist(a), gist(b)); };
    /** 🕘 [2026-12-28 실측] 사람이 직접 정할 줄 가운데 12줄은 같은 이야기의 앞 메일을 이미 사람이 어딘가(때로는 3곳·8곳·30곳)에 넣은 적이 있었다 —
     *  매번 처음부터 고르게 하지 않고 그 답을 단추 하나로 다시 내놓는다. 내가 정한 것이 먼저, 없으면 팀원이 정한 것. 누를 때만 배치한다 */
    function plain(t) { return String(t || '').toLowerCase().replace(/^((re\d*|fw|fwd|답장|전달|회신)\s*:\s*)+/i, '').replace(/[^a-z0-9가-힣]+/g, ''); }
    function before(L, s0, cands, R) {
        var me = String(window._appUserKey || window._nasAccount || '').toLowerCase(), K = {}, g = gist(storyKey(L[0])), pn = plain(s0), by = {};
        if (!R.p) R.p = R.map(function (e) { return e.s ? { p: plain(e.s), g: gist(e.s.replace(P.replyPrefix, '')) } : null; });
        L.forEach(function (it) { var k = window.mailKeyOf ? window.mailKeyOf(it.mailRaw || {}) : ''; if (k) K[k] = 1; });
        R.forEach(function (e, i) {
            var q = R.p[i]; if (K[e.key] || !(q ? q.p === pn || sameStory(q.g, g) : e.subj === pn)) return;
            var k = (e.key || e.subj) + '|' + e.by, o = by[k] = by[k] || { at: '', by: e.by, f: {} }; o.f[e.fid] = 1; if (e.at > o.at) o.at = e.at;
        });
        var A = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return (b.by === me) - (a.by === me) || (b.at > a.at ? 1 : -1); }), o = A[0]; if (!o) return null;
        var T0 = (cands || []).filter(function (c) { return o.f[c.drive_file_id]; }); return T0.length ? { at: o.at, mine: o.by === me, by: o.by, targets: T0 } : null;
    }
    /** 카드 한 장에 분명히 적힌 프로젝트 — 그릴 때마다 다시 찾으면 0.7초라 후보 목록이 같은 동안 기억한다 */
    var _nm = null, _lazy = null;   // _lazy 가 배열이면 아직 모르는 것은 적어만 두고 넘어간다(화면을 먼저 보인다)
    function namedIn(it, m, cands) {
        if (!_nm || _nm.c !== cands || _nm.f !== window.mailRouteNamedIn || Date.now() - _nm.t > 6e5) _nm = { c: cands, f: window.mailRouteNamedIn, t: Date.now(), m: {} };
        if (!_nm.m[it.uid] && _lazy) { _lazy.push([it, m, cands]); return null; }
        return _nm.m[it.uid] = _nm.m[it.uid] || window.mailRouteNamedIn({ subject: subjOf(it), sender: m.sender || '', body: m.body2000 || '', refs: [] }, cands);
    }
    function humanRoutes() { var bad = {}, E = (window._mailRoutes && window._mailRoutes()) || []; E.forEach(function (e) { if (e && (e.type === 'correct' || e.type === 'undo')) bad[(e.key || e.subj) + '|' + e.fid] = 1; }); return E.filter(function (e) { return e && e.type === 'placed' && e.how === 'human' && e.fid && !bad[(e.key || e.subj) + '|' + e.fid]; }); }
    /** 순수 함수 — 대기 카드들을 이야기로 묶고 까닭별로 나눈다 */
    window._inboxStories = function (items, cands) {
        var G = {}, order = [], D = dismissed();
        (items || []).forEach(function (it) { if (!it || it.status !== '대기') return; var k = storyKey(it); if (!G[k]) { G[k] = []; order.push(k); } G[k].push(it); });
        // 제목 뒤에 '> 회신 내용' 을 덧붙여 이어 보낸 메일은 원래 줄기에 — 원래 제목이 그대로 있을 때만(앞부분만 같은 다른 이야기는 안 묶는다)
        order = order.filter(function (k) {
            var b = k; while (b.lastIndexOf('>') > 5) { b = b.slice(0, b.lastIndexOf('>')).trim(); if (G[b]) { G[b] = G[b].concat(G[k]); return false; } }
            return true;
        });
        // 머리말이 같고 뒤만 바뀌는 제목("주간 회의록 > 소식 2" · "주간 회의록_12월 > 새 부품")도 한 이야기 — 머리말이 길 때만(짧은 "고객>제품>" 은 다른 이야기다)
        var H = {}; order = order.filter(function (k) {
            var i = k.indexOf('>'), h = i > 0 ? k.slice(0, i).replace(/\d{2,}[a-z]{3}\d{2,}|\d+/g, '').trim() : k.replace(/\d+/g, '').trim(); if (h.length < P.headMin || (i < 0 && !H[h])) return true;
            if (H[h]) { G[H[h]] = G[H[h]].concat(G[k]); return false; } H[h] = k; return true;
        });
        var gs = {}, kept = []; order = order.filter(function (k) {
            var g = gs[k] = gist(k), to = kept.filter(function (x) { return !D[x] === !D[k] && sameStory(gs[x], g); })[0];
            if (to) { G[to] = G[to].concat(G[k]); return false; } kept.push(k); return true;
        });
        var HR = humanRoutes();
        return order.map(function (k) {
            var L = G[k], s0 = subjOf(L[0]), by = {}, cs = [], bases = {};
            L.forEach(function (it) {
                var mp = it.matchedProject || {}; bases[(mp.routing || {}).basis || 'none'] = 1;
                (mp.candidates || []).forEach(function (c) { if (c && c.drive_file_id && !by[c.drive_file_id]) { by[c.drive_file_id] = 1; cs.push(c); } });
            });
            var low = s0.toLowerCase(), kind;
            var real = cs.filter(function (c) { return !isCatch(c); }), nm = named(s0, (cands || []).filter(function (c) { return !isCatch(c); }));
            if (D[k] || low.replace(/[^a-z0-9가-힣ㄱ-ㅎ]/g, '').length < 3 || !/업무\s*요청/.test(low) /* '부재 안내 / 사전 업무 요청' 은 할 일이 있는 글 */ && P.notProject.some(function (w) { return low.indexOf(w) >= 0; })) kind = 'out';
            else if (cs.length && !real.length) kind = 'team';
            else if (bases.conflict) kind = 'multi';
            else if (bases.customer_only || bases.family_unresolved || real.length) kind = 'pick';
            else kind = nm.length ? 'pick' : 'none';
            // 고객사만 아는 카드의 후보는 목록 순서일 뿐이라 답처럼 내놓지 않는다 — 제목에 이름이 나온 것만
            var weak = bases.customer_only && !bases.conflict && !bases.family_unresolved;
            var chips = nm.concat(weak ? [] : real).filter(function (c, i, a) { return a.findIndex(function (x) { return x.drive_file_id === c.drive_file_id; }) === i; }).slice(0, P.chipMax);
            // 여러 프로젝트가 적힌 메일 — 관리번호나 이름이 분명히 적힌 곳만(판정 후보에는 스쳐 간 말로 걸린 곳도 섞여 있다)
            var ask = kind === 'multi' && window.mailRouteNamedIn && (cands || []).length, sure = [], got = {};
            if (ask) {
                L.forEach(function (it) { var m = it.mailRaw || {}; (namedIn(it, m, cands) || []).forEach(function (c) { if (!isCatch(c) && !got[c.drive_file_id]) { got[c.drive_file_id] = 1; sure.push(c); } }); });
                real = sure;   // 분명히 적힌 곳이 없으면 '모두' 단추도 없다
                if (sure.length) chips = nm.concat(sure).filter(function (c, i, a) { return a.findIndex(function (x) { return x.drive_file_id === c.drive_file_id; }) === i; }).slice(0, P.chipMax);
            }
            // 🔢 제목에 제품 이름이 없으면 부품 코드로 — 같은 코드가 적힌 다른 메일이 배치된 곳을 근거와 함께 추천(저절로 배치하지 않는다)
            var tp9 = /(\d{2}(?:\.\d)?)\s*(?:TPR|MVD|TVD|UPR|LWR)/i.exec(s0), i9 = inchesIn(s0), tpr9 = tp9 ? parseFloat(tp9[1]) : i9.length === 1 ? i9[0] : 0;   // 번호가 같아도 적힌 크기가 다르면 추천하지 않는다
            var weak = {}, why = {}; if (kind !== 'out' && !nm.length && window.mailRouteCodeSeen) {
                var cc = window.mailRouteCodeSeen(s0).slice(0, 2).map(function (x) { var c = (cands || []).filter(function (y) { return y.drive_file_id === x.fid && !isCatch(y); })[0]; if (c && tpr9 && inchOf(c) && Math.abs(inchOf(c) - tpr9) >= 0.6) c = null; if (c && x.of < 2) weak[x.fid] = 1; /* 한 통으로는 한꺼번에 넣지 않는다 */ if (c) why[x.fid] = T('같은 코드 ' + x.code + ' 메일 ' + x.of + '건 중 ' + x.n + '건이 여기 있습니다', x.n + ' of ' + x.of + ' mails with code ' + x.code + ' are here'); return c; }).filter(Boolean);
                if (cc.length) { chips = cc.concat(chips.filter(function (c) { return !why[c.drive_file_id]; })).slice(0, P.chipMax); if (kind === 'none') kind = 'pick'; }
            }
            var hm = kind === 'out' ? [] : window._inboxCodeHome(s0, cands); if (hm.length === 1 && !(nm.length > 1 && !sized(s0, nm) && hm[0].n / hm[0].of < 0.95) && !(tpr9 && inchOf(hm[0].c) && Math.abs(inchOf(hm[0].c) - tpr9) >= 0.6)) {
                var h0 = hm[0]; if (!why[h0.c.drive_file_id]) why[h0.c.drive_file_id] = T('제목의 번호 ' + h0.code + ' 이(가) 적힌 업무 ' + h0.of + '건 중 ' + h0.n + '건이 여기 있습니다', h0.n + ' of ' + h0.of + ' tasks with ' + h0.code + ' are here');
                chips = [h0.c].concat(chips.filter(function (c) { return c.drive_file_id !== h0.c.drive_file_id; })).slice(0, P.chipMax); if (kind !== 'pick') { kind = 'pick'; real = []; }
            }
            // 🏷 제목이나 이번 글에 적힌 제품 번호가 한 프로젝트에만 등록돼 있으면 그곳을 맨 앞에
            var pd9 = kind === 'out' ? null : window._inboxProdCode(s0, cands) || window._inboxProdCode(L.map(function (it) { var b = (it.mailRaw || {}).body2000 || ''; return (it.mailRaw || {}).approval ? b : (window._qaMailOwn && window._qaMailOwn(b)) || ''; }).join(' '), cands);
            if (pd9) { why = {}; why[pd9.c.drive_file_id] = T('제품 번호 ' + pd9.code + ' 이(가) 이 프로젝트에 등록돼 있습니다', 'Product code ' + pd9.code + ' is registered here'); chips = [pd9.c].concat(kind === 'multi' ? chips.filter(function (c) { return c.drive_file_id !== pd9.c.drive_file_id; }) : []).slice(0, P.chipMax); /* 번호가 맞으면 짐작 후보는 치운다 — '다른 프로젝트…' 에서 고를 수 있다 */ if (kind === 'none' || kind === 'team') kind = 'pick'; }
            // 🔢 제목에 단서가 없으면 본문의 번호로도 — 답장 글에 적힌 번호가 한 프로젝트에만 몰려 있을 때(사람·자동 배치와 맞춰 보니 41건 중 38건이 맞았다). 추천만 한다
            if (kind === 'pick' && !Object.keys(why).length) {
                var bt9 = L.map(function (it) { var b = (it.mailRaw || {}).body2000 || ''; return (window._qaMailOwn && window._qaMailOwn(b)) || ''; }).join(' '), bh9 = bt9 ? window._inboxCodeHome(bt9, cands) : [];
                if (bh9.length === 1 && (!nm.length || (nm.length > 1 && nm.indexOf(bh9[0].c) >= 0 && bh9[0].n / bh9[0].of >= 0.9)) && !(tpr9 && inchOf(bh9[0].c) && Math.abs(inchOf(bh9[0].c) - tpr9) >= 0.6)) { why[bh9[0].c.drive_file_id] = T('본문의 번호 ' + bh9[0].code + ' 이(가) 적힌 업무 ' + bh9[0].of + '건 중 ' + bh9[0].n + '건이 여기 있습니다', bh9[0].n + ' of ' + bh9[0].of + ' tasks with ' + bh9[0].code); chips = [bh9[0].c].concat(chips.filter(function (c) { return c.drive_file_id !== bh9[0].c.drive_file_id; })).slice(0, P.chipMax); }
            }
            var sz = kind === 'out' ? null : sized(s0, nm); if (sz && !Object.keys(why).length) { chips = sz.slice(0, P.chipMax); if (sz.length === 1) { why[sz[0].drive_file_id] = T('제목의 제품 이름과 크기가 같습니다', 'Name and size in the subject match'); kind = 'pick'; real = []; } }
            // 형제 제품이 둘 이상 맞는데 크기가 안 적혔으면, 번호가 거의 한쪽에만 있을 때만 권한다(두 제품에 같이 쓰는 라벨을 80% 로 한쪽에 권했다)
            // 본문에 다른 제품의 관리번호도 적혀 있으면 한 곳만 추천하지 않는다(두 제품에 같이 쓰는 라벨을 한쪽으로 권했다)
            if (Object.keys(why).length && window.mailRouteNamedIn && (cands || []).length) {
                var bd = {}, bl = []; L.forEach(function (it) { (namedIn(it, it.mailRaw || {}, cands) || []).forEach(function (c) { if (!isCatch(c) && !bd[c.drive_file_id]) { bd[c.drive_file_id] = 1; bl.push(c); } }); });
                if (bl.length > 1 && Object.keys(why).some(function (f) { return bl.some(function (c) { return c.drive_file_id !== f; }); })) { why = {}; kind = 'multi'; real = bl; chips = bl.slice(0, P.chipMax); }
            }
            if (kind !== 'out' && !nm.length && !Object.keys(why).length && P.teamWords.some(function (re) { return re.test(s0.replace(P.replyPrefix, '')); })) { kind = 'team'; real = []; }
            var st = stateOf(L), prev = kind === 'out' || !HR.length ? null : before(L, s0, cands, HR);
            if (prev && kind !== 'out' && prev.targets.every(isCatch)) kind = 'team';   // 전에 공통으로 정한 이야기
            return { key: k, kind: kind, prev: prev, why: why, weak: weak, due: st.due, mine: st.mine || _box[k] || 0, subject: s0.replace(P.replyPrefix, ''), items: L, chips: chips, all: kind === 'multi' ? real : [], reason: String(((L[0].matchedProject || {}).matchBasis) || '').replace(/^🧭\s*/, '').split(' · 🤖')[0] };
        });
    };
    /** 🤖 [2026-12-28] 특정 제품 일이 아닌 줄을 AI 가 골라 묶음만 옮긴다(배치는 사람이 한 번 누른다). 사람이 직접 정한 62통으로 재니 제품까지
     *  고르게 하면 자주 틀리지만(13통 중 9통), 공통·업무 아님은 '확실'·'보통' 합쳐 21통 중 20통이 맞았다 → 그 둘만, 근거로 댄 말이 메일에 있을 때만 쓴다.
     *  사람이 전에 정한 것을 예시로 같이 준다 — 다르게 정하면 다음부터 따라간다. 반환 [{k:'team'|'out'|'', q}] */
    window._inboxAiKind = async function (mails, past, cands) {
        var names = (cands || []).filter(function (c) { return !isCatch(c); }).map(function (c) { return String(c.customer || '').replace(/\s+/g, ' ') + (c.model && String(c.customer || '').indexOf(c.model) < 0 ? ' / ' + c.model : ''); });
        var SYS = '너는 카지노 모니터 개발팀 PM 의 메일 정리를 돕는다. 메일마다 하나를 고른다.\n'
            + 'PROJ = [프로젝트] 목록의 제품이나 그 제품의 시제품·부품·라벨·시험·고객 이슈 이야기. 별칭·크기·품번·시제품 단계가 적혀 있어도 PROJ.\n'
            + 'TEAM = 특정 제품이 아닌 개발팀 업무(사내 공지·공통 요청·장비 구매·새 문의·인증 일반·여러 제품 취합).\n'
            + 'OUT = 개발 업무가 아님(급여·평가·설문·행사·영수증·송별 인사).\n? = 글만으로 모름.\n'
            + '조금이라도 특정 제품 일일 수 있으면 TEAM 이라고 하지 말고 PROJ 나 ?. [사람이 전에 정한 것]의 버릇을 따른다.\n'
            + '메일마다 한 줄, 다른 말 없이: 번호 | 답 | 확실/보통/낮음 | 그렇게 본 메일 속 말을 그대로 6~20자';
        var out = mails.map(function () { return { k: '', q: '' }; }), z = function (t) { return String(t || '').replace(/[^0-9A-Za-z가-힣]+/g, '').toLowerCase(); }, A = P.ai, jobs = [];
        for (var i = 0; i < mails.length; i += A.batch) jobs.push(i);
        await Promise.all(jobs.map(async function (at) {
            var L = mails.slice(at, at + A.batch), args = [SYS, '[프로젝트]\n' + names.join('\n') + '\n\n[사람이 전에 정한 것]\n' + ((past || []).slice(-A.past).map(function (p) { return '- ' + String(p.s).slice(0, 70) + ' → ' + p.a; }).join('\n') || '(없음)')
                + '\n\n[정할 메일]\n' + L.map(function (m, j) { return (j + 1) + '. 제목: ' + String(m.s || '').replace(/\s+/g, ' ') + '\n보낸 사람: ' + m.f + '\n' + String(m.b || '').replace(/\s+/g, ' ').slice(0, A.body); }).join('\n\n'), 4000], t = await window._qaPlainAi9.apply(window, args);
            if (!/^\s*\d+\s*[.|]/m.test(String(t || ''))) t = await window._qaPlainAi9.apply(window, args);   // 빈 답이면 한 번만 더
            String(t || '').split('\n').forEach(function (l) {
                var m = /^\s*(\d+)\s*[.|]?\s*\|?\s*(PROJ|TEAM|OUT|\?)\s*\|\s*(?:확실|보통)\s*\|\s*(.+)$/.exec(l), o = m && L[m[1] - 1]; if (!o || m[2] === 'PROJ' || m[2] === '?') return;
                var q = m[3].replace(/^["'“”\s]+|["'“”\s]+$/g, ''); if (z(q).length < 3 || z(o.s + ' ' + o.b).indexOf(z(q)) < 0) return;   // 메일에 없는 말을 근거로 대면 안 믿는다
                out[at + (+m[1]) - 1] = { k: m[2] === 'OUT' ? 'out' : 'team', q: q.slice(0, 40) };
            });
        }));
        return out;
    };
    /** 사람이 직접 정한 지난 배치 → 예시(제목 → 개발팀 공통 / 그 프로젝트) */
    function pastPicks() {
        var by = {}, L = []; ((window._mailRoutes && window._mailRoutes()) || []).forEach(function (e) { if (e && e.type === 'placed' && e.how === 'human' && e.s && !(window.PRIV_SJ && window.PRIV_SJ.test(e.s)) && !/^apv/.test(String(e.key || ''))) { if (!by[e.key]) L.push(by[e.key] = { s: e.s, at: e.at, f: [] }); by[e.key].f.push(e.fid); } });
        var cat = {}; _cands.forEach(function (c) { if (isCatch(c)) cat[c.drive_file_id] = 1; });
        return L.sort(function (a, b) { return a.at < b.at ? -1 : 1; }).map(function (x) { return { s: x.s, a: x.f.some(function (f) { return cat[f]; }) ? 'TEAM' : x.f.length > 7 ? 'TEAM(여러 제품)' : 'PROJ' }; });
    }
    var _ai = {}, _aiSeen = {}, _aiBusy = false;
    window._inboxAiSort = async function () {
        if (_aiBusy) return; var S = _stories.filter(function (s) { return s.kind !== 'out' && s.kind !== 'team' && s.kind !== 'auto'; }); if (!S.length) return;
        _aiBusy = true; window.renderTaskInbox(); var n = 0, err = '';
        try { n = await aiFill(S); } catch (e) { err = e.message || String(e); }
        _aiBusy = false; window.renderTaskInbox();
        if (window.showToast) window.showToast(err ? T('AI 로 나눠 보지 못했습니다 — ', 'AI sort failed — ') + err : n ? T('특정 제품 일이 아닌 것 ' + n + '줄을 아래 묶음으로 옮겨 놓았습니다. 훑어보고 묶음의 [모두 …] 를 눌러 주세요.', n + ' rows moved to the groups below.') : T('더 옮길 만큼 확실한 줄이 없습니다.', 'No row was certain enough.'), err ? 'warning' : 'info', 6000);
    };
    window._inboxPriv = function (s) { var R = window.PRIV_SJ; if (!R) return false; return R.test(String(s.subject || '')) || (s.items || []).some(function (it) { return R.test(String((it.mailRaw || {}).subject || '')); }); };
    /** 아직 안 물어본 줄만 AI 에 묻는다 → 옮긴 줄 수 */
    async function aiFill(S) {
        var n = 0; S = S.filter(function (s) { return !_aiSeen[s.key]; }); if (!S.length) return 0;
        /* 인사·급여 같은 개인 메일은 AI 에 보내지 않고 앱이 바로 가른다(js/149 PRIV_SJ) */ S = S.filter(function (s) { if (!window._inboxPriv(s)) return true; _aiSeen[s.key] = 1; _ai[s.key] = { k: 'out', q: T('개인 메일', 'private') }; n++; return false; }); if (!S.length) return n;
        var R = await window._inboxAiKind(S.map(function (s) { var m = s.items[s.items.length - 1].mailRaw || {}; return { s: s.subject, f: m.sender || '', b: m.body2000 || '' }; }), pastPicks(), _cands);
        S.forEach(function (s, i) { _aiSeen[s.key] = 1; if (R[i].k) { _ai[s.key] = R[i]; n++; } });
        return n;
    }
    /** 📥 문답 "보관함 정리해줘" — 묶음마다 몇 줄인지와 먼저 볼 것을 한 답으로. 배치·치우기는 보관함에서 사람이 누른다 */
    window._inboxTidyAsks = function (q) { q = String(q || ''); return q.length < 45 && /보관함|(대기|미분류|미배치)\s*(중인\s*)?메일/.test(q) && /정리|나눠|나누|분류해|처리해|치워|줄여/.test(q) && !/자재|어떻게|방법|왜|몇\s*(개|건|통|장)|뭐야|언제|바로잡|되돌/.test(q); };
    window._inboxTidyAns = async function () {
        var subj = function (s) { return window._inboxPriv(s) ? T('🔒 개인 메일 (제목은 보관함에서만)', '🔒 Private mail') : s.subject; };
        if (window.TaskInbox.isReady && !window.TaskInbox.isReady()) return { html: esc(T('업무 보관함을 아직 읽는 중입니다 — 잠시 뒤 다시 말해 주세요.', 'Inbox is still loading.')), text: '업무 보관함을 아직 읽는 중입니다' };
        if (!_cands.length) _cands = window._msFilterCandidateProjects(await window._msLoadProjectIndex()) || [];
        var W = window.TaskInbox.load().filter(function (x) { return x && x.status === '대기'; }), auto = {};
        W.forEach(function (x) { var m = x.mailRaw || {}; try { if (window.mailRouteJudge && window.mailRouteJudge({ subject: m.subject || '', sender: m.sender || '', to: m.to, cc: m.cc, body: m.body2000 || '', refs: m.refs || [], key: m.key, date: m.date }, _cands, null).decision === 'auto') auto[x.uid] = 1; } catch (e) { /* 사람이 고른다 */ } });
        var S = window._inboxStories(W.filter(function (x) { return !auto[x.uid]; }), _cands), err = '', nA = Object.keys(auto).length;
        try { await aiFill(S.filter(function (s) { return s.kind !== 'out' && s.kind !== 'team' && s.kind !== 'auto'; })); } catch (e) { err = e.message || String(e); }
        S.forEach(function (s) { var a = _ai[s.key]; if (a) s.kind = a.k; });
        var boxOk = true; try { boxOk = await boxFill(S); } catch (e) { boxOk = false; }
        var of = function (k) { return S.filter(function (s) { return s.kind === k; }); }, mails = function (L) { return L.reduce(function (a, s) { return a + s.items.length; }, 0); };
        var D = S.filter(function (s) { return s.due && !s.mine && !window._inboxPriv(s) && s.due + 864e5 > Date.now(); }).sort(function (a, b) { return a.due - b.due; }).slice(0, 5), left = of('pick').concat(of('multi'), of('none'));
        var go = function (k, t) { return pill(t, 'onclick="window._inboxOpenAt(\'' + k + '\')"', T('보관함을 열어 이 묶음을 보여 줍니다', 'Open this group in the inbox')); };
        var sec = function (k, t, how, b) { var L = of(k); return L.length ? '<div style="margin-top:8px;"><b>' + esc(t) + ' ' + L.length + T('줄', ' rows') + '</b> <span style="color:#888;">(' + T('메일 ', '') + mails(L) + T('통', ' mails') + ')</span> ' + go(k, b) + '<div style="color:#555;">' + esc(how) + '</div><details><summary style="cursor:pointer; color:var(--ui-accent, #00707d);">' + T('목록 보기', 'Show list') + '</summary>' + L.map(function (s) { return '<div style="padding-left:10px;">· ' + esc(subj(s).slice(0, 90)) + (s.items.length > 1 ? ' <span style="color:#888;">×' + s.items.length + '</span>' : '') + '</div>'; }).join('') + '</details></div>' : ''; };
        var tx = '📥 업무 보관함 대기 ' + W.length + '통\n' + (nA ? '- 앱이 스스로 배치할 것 ' + nA + '통\n' : '') + '- 개발팀 공통 ' + of('team').length + '줄 · 업무 아님 ' + of('out').length + '줄 · 직접 고를 것 ' + left.length + '줄' + (D.length ? '\n회신 기한이 남은 것\n' + D.map(function (s) { return '- ' + mdOf(s.due) + ' ' + subj(s).slice(0, 80); }).join('\n') : '');
        return { text: tx, html: '<div class="ig-tidy" style="font-size:12.5px; line-height:1.6;"><div style="font-weight:600;">' + T('📥 대기 메일 ' + W.length + '통을 나눠 봤습니다 — 하나씩 보실 것은 ' + left.length + '줄입니다', '📥 ' + W.length + ' waiting mails sorted — ' + left.length + ' rows need you') + '</div>'
            + '<div style="color:#888;">' + T('아직 아무것도 배치하거나 치우지 않았습니다.', 'Nothing has been placed or removed.') + '</div>'
            + (D.length ? '<div style="margin-top:8px;"><b>' + T('회신 기한이 남은 것', 'Replies due') + '</b>' + (boxOk ? '' : ' <span style="color:#888;">' + T('(편지함을 못 읽어 이미 회신하셨는지는 모릅니다)', '(mailbox not read — may already be answered)') + '</span>') + D.map(function (s) { return '<div>' + stateHtml(s) + ' ' + esc(subj(s).slice(0, 90)) + '</div>'; }).join('') + '</div>' : '')
            + sec('team', T('개발팀 공통', 'Team-wide'), T('훑어보고 [모두 개발팀 공통으로] 를 한 번 누르면 끝납니다.', 'Check, then place all.'), T('보관함에서 보기', 'Open'))
            + sec('out', T('업무 메일 아님', 'Not project mail'), T('[모두 치우기] 를 누르면 보관함에서 빠집니다(되돌릴 수 있음).', 'Clear all (undo available).'), T('보관함에서 보기', 'Open'))
            + (function () {
                var B = left.filter(function (s) { return s.prev; }); if (!B.length) return '';
                return '<div style="margin-top:8px;"><b>' + T('지난번에 정하신 곳이 있는 것 ' + B.length + '줄', B.length + ' rows with a previous choice') + '</b> ' + go(B[0].kind, T('보관함에서 [🕘 지난번처럼]', 'Open')) + B.map(function (s) { return '<div style="padding-left:10px;">· ' + esc(subj(s).slice(0, 70)) + ' → ' + esc(s.prev.targets.length > 2 ? s.prev.targets.length + T('곳', '') : s.prev.targets.map(nameOf).join(', ')) + ' <span style="color:#888;">(' + mdOf(Date.parse(s.prev.at)) + (s.prev.mine ? '' : ' ' + esc(s.prev.by)) + ')</span></div>'; }).join('') + '</div>';
            })()
            + (left.length ? '<div style="margin-top:8px;"><b>' + T('직접 고르실 것 ', 'Yours to pick ') + left.length + T('줄', ' rows') + '</b> ' + go('pick', T('보관함에서 보기', 'Open')) + '<div style="color:#555;">' + (left.some(function (s) { return s.prev; }) ? T('이 가운데 ' + left.filter(function (s) { return s.prev; }).length + '줄은 [🕘 지난번처럼] 한 번으로 끝납니다. ', left.filter(function (s) { return s.prev; }).length + ' rows have a previous choice. ') : '') + T('모델만 고르기 ' + of('pick').length + ' · 여러 프로젝트 ' + of('multi').length + ' · 적혀 있지 않음 ' + of('none').length, 'model ' + of('pick').length + ' · several ' + of('multi').length + ' · none ' + of('none').length) + '</div></div>' : '')
            + (nA ? '<div style="margin-top:8px; color:#555;">' + T('나머지 ' + nA + '통은 앱이 열려 있는 동안 스스로 배치합니다.', nA + ' mails will be placed by the app itself.') + '</div>' : '')
            + (err ? '<div style="color:#b35c00;">' + esc(T('AI 로 나누지 못해 규칙으로만 나눴습니다 — ', 'AI failed, rules only — ') + err.slice(0, 120)) + '</div>' : '') + '</div>' };
    };
    window._inboxOpenAt = function (k) {
        try { localStorage.setItem(VIEW, 'group'); } catch (e) { /* 이번만 */ } if (window.openTaskInbox) window.openTaskInbox();
        setTimeout(function () { window.renderTaskInbox({ force: true }); var c = document.querySelector('#ig-panel .ig-chk-all[data-kind="' + k + '"]') || document.querySelector('#ig-panel .ig-chk-all'); if (c && c.parentNode.scrollIntoView) c.parentNode.scrollIntoView({ block: 'start' }); }, 300);
    };
    (function wrapSend(tries) {
        var orig = window.sendGanttQaMessage; if (typeof orig !== 'function') { if (tries > 0) setTimeout(function () { wrapSend(tries - 1); }, 500); return; } if (orig._inboxWrapped) return;
        window.sendGanttQaMessage = async function () {
            var input = document.getElementById('gantt-qa-input'), q = input ? input.value.trim() : ''; if (!q || off() || !window._inboxTidyAsks(q)) return orig.apply(this, arguments);
            var H = window._ganttQaHistory = window._ganttQaHistory || [], show = function () { if (window._renderGanttQaMessages) { try { window._renderGanttQaMessages(); } catch (e) { /* 화면 없음 */ } } }, a;
            if (window._ganttQaRecordQuestionFreq) { try { window._ganttQaRecordQuestionFreq(q); } catch (e) { /* 무시 */ } }
            input.value = ''; var w = { role: 'ai', text: T('보관함 메일을 읽고 나누는 중입니다…', 'Sorting the inbox…'), route: { cls: 'project', local: true } }; H.push({ role: 'user', text: q }, w); show();
            try { a = await window._inboxTidyAns(); w.text = a.html; w.rawHtml = true; w.tgText = a.text; } catch (e) { w.text = '⚠️ ' + T('보관함을 정리하지 못했습니다: ', 'Failed: ') + (e && e.message); }
            show();
        };
        Object.keys(orig).forEach(function (k) { window.sendGanttQaMessage[k] = orig[k]; }); window.sendGanttQaMessage._inboxWrapped = true;
    })(40);
    var KINDS = [
        ['pick', '어느 모델인지만 고르면 되는 것', 'Pick the model'],
        ['multi', '여러 프로젝트가 같이 적힌 것', 'Several projects named'],
        ['team', '개발팀 공통 업무', 'Team-wide work'],
        ['none', '프로젝트가 적혀 있지 않은 것', 'No project named'],
        ['out', '개발 프로젝트 메일이 아닌 것', 'Not project mail'],
        ['auto', '앱이 스스로 배치할 것 — 두시면 됩니다', 'Will be placed by the app']];

    var pill = function (txt, act, tip, kind) { return '<button type="button" ' + act + ' title="' + esc(tip || '') + '" style="' + (window._uiBtnStyle ? window._uiBtnStyle(kind || 'accent') : '') + ' white-space:nowrap; max-width:190px; overflow:hidden; text-overflow:ellipsis;">' + esc(txt) + '</button>'; };
    var mdOf = function (t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate(); };
    function stateHtml(s) {
        var b = function (c, bg, t, tip) { return '<span class="ig-state" title="' + esc(tip) + '" style="font-size:10.5px; line-height:16px; padding:0 7px; border-radius:8px; white-space:nowrap; color:' + c + '; background:' + bg + ';">' + esc(t) + '</span>'; };
        if (s.mine) return b('#2b7a3d', '#e6f4ea', T(mdOf(s.mine) + ' 내가 회신함', 'I replied ' + mdOf(s.mine)), T('이 줄기에 제가 보낸 회신이 있습니다', 'I already replied in this thread'));
        if (!s.due) return '';
        var left = Math.ceil((s.due + 864e5 - Date.now()) / 864e5) - 1;
        return left < 0 ? b('#777', '#f1f3f5', T('기한 ' + mdOf(s.due) + ' 지남', 'was due ' + mdOf(s.due)), T('메일에 적힌 기한', 'Due date in the mail'))
            : b(left <= 3 ? '#c92a2a' : '#8a5a00', left <= 3 ? '#ffe9e9' : '#fff4dc', T('기한 ' + mdOf(s.due) + (left ? ' · ' + left + '일 남음' : ' · 오늘'), 'due ' + mdOf(s.due)), T('메일에 적힌 기한', 'Due date in the mail'));
    }
    var aiHtml = function (s) { return s.ai ? '<span class="ig-ai" title="' + esc(T('AI 가 이 말을 보고 옮겼습니다: ', 'AI moved this row because of: ') + s.ai.q) + '" style="font-size:10.5px; line-height:16px; padding:0 7px; border-radius:8px; white-space:nowrap; color:#5b3fa0; background:#f0ebfb;">' + esc(T('AI: ', 'AI: ') + s.ai.q.slice(0, 18)) + '</span>' : ''; };
    var late = function (s) { return s.mine || !s.due || s.due + 864e5 < Date.now() ? 9e15 : s.due; };   // 기한이 남은 것이 위로
    /** 제목 앞머리가 같은 줄끼리 붙인다(앞 줄의 자리를 지킴) — [[줄, 같은 줄 수(첫 줄에만)]] */
    function likeKey(s) { var k = String(s.subject || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, ''); return k.length >= P.likeChars ? k.slice(0, P.likeChars) : ''; }
    window._inboxLike = function (L) { var by = {}, out = []; L.forEach(function (s) { var k = likeKey(s); if (k) (by[k] = by[k] || []).push(s); }); L.forEach(function (s) { var k = likeKey(s), A = k && by[k]; if (!A) { if (!k) out.push([s, 1]); return; } A.forEach(function (x, j) { out.push([x, j ? 0 : A.length]); }); by[k] = null; }); return out; };
    function storyHtml(s, i, like) {
        var a = function (f) { return 'onclick="window._inboxGroupDo(' + i + ',\'' + f + '\')"'; }, n = s.items.length;
        var h = '<div class="ig-story" data-ig="' + i + '" style="border:1px solid var(--ui-cell-line, #dde3ea); border-radius:8px; padding:7px 10px; margin-bottom:5px; background:#fff;">'
            + '<div style="display:flex; gap:6px; align-items:center; cursor:pointer;" onclick="window._inboxGroupDo(' + i + ',\'open\')"><input type="checkbox" class="ig-chk" data-ig-chk="' + i + '"' + (_sel[s.key] ? ' checked' : '') + ' onclick="event.stopPropagation(); window._inboxGroupSel(' + i + ', this.checked)" title="' + T('여러 줄을 골라 한 번에 정하기', 'Select several rows') + '" style="width:14px; height:14px; margin:0; flex:none;"><span class="ig-arrow" style="color:#888; font-size:11px;">▸</span>'
            + '<span style="flex:1; min-width:0; font-size:12.5px; color:#333; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(s.subject + (s.reason ? '\n' + s.reason : '')) + '">' + esc(s.subject) + '</span>'
            + aiHtml(s) + stateHtml(s) + (n > 1 ? '<span style="font-size:11px; color:#888; white-space:nowrap;">' + T('메일 ' + n + '통', n + ' mails') + '</span>' : '') + '</div>'
            + (function () { var g = window._inboxGist(s.items); return g.w || g.g ? '<div class="ig-gist" style="font-size:11px; color:#555; margin:3px 0 0 34px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(g.g) + '"><span style="color:#888;">' + esc([g.w, g.d].filter(Boolean).join(' · ')) + '</span>' + (g.g ? ' — ' + esc(g.g) : '') + '</div>' : ''; })()
            + '<div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center; margin-top:5px;">';
        if (s.prev) h += pill('🕘 ' + T('지난번처럼 ', 'As before ') + (s.prev.targets.length > 1 ? s.prev.targets.length + T('곳', '') : s.prev.targets.every(isCatch) ? T('공통으로', 'team') : nameOf(s.prev.targets[0])), a('prev'), mdOf(Date.parse(s.prev.at)) + T(' 에 ' + (s.prev.mine ? '내가' : s.prev.by + ' 님이') + ' 같은 이야기의 메일을 넣은 곳: ', ' — placed by ' + s.prev.by + ': ') + s.prev.targets.map(nameOf).join(', '));
        s.chips.forEach(function (c, ci) { if (s.prev && s.prev.targets.length === 1 && s.prev.targets[0].drive_file_id === c.drive_file_id) return; h += pill((s.why && s.why[c.drive_file_id] ? '🔢 ' : '➡️ ') + nameOf(c), a('c' + ci), (s.why && s.why[c.drive_file_id] ? s.why[c.drive_file_id] + '\n' : '') + T('이 줄의 메일 ' + n + '통을 모두 ' + nameOf(c) + ' 에 배치', 'Place all ' + n + ' here')); });
        if (s.all.length > 1) h += pill(T('적힌 ' + s.all.length + '곳 모두', 'All ' + s.all.length), a('all'), s.all.map(nameOf).join(', '));
        if (s.kind !== 'pick' && s.kind !== 'out') h += pill(T('개발팀 공통으로', 'Team-wide'), a('team'), T('특정 모델이 아닌 개발팀 업무', 'Not tied to one model'));
        if (like > 1) h += pill(T('비슷한 제목 ' + like + '줄 같이 고르기', 'Select ' + like + ' similar'), 'onclick="window._inboxGroupSelLike(' + i + ')"', T('제목 앞부분이 같은 줄을 체크만 합니다. 다른 프로젝트 것이 섞일 수 있으니 훑어보고 위에서 보내세요', 'Checks rows only; review before placing'));
        h += '<select onchange="window._inboxGroupPick(' + i + ', this)" style="' + (window._uiSelectStyle ? window._uiSelectStyle(false) : '') + ' max-width:150px;"><option value="">' + T('다른 프로젝트…', 'Other project…') + '</option></select>';
        h += pill(T('프로젝트 메일 아님', 'Not project mail'), a('out'), T('보관함에서 치웁니다(↩ 삭제 취소로 되돌림). 같은 제목으로 다시 오면 아래 묶음으로 갑니다', 'Remove from inbox (undo available)'), 'danger');
        return h + '</div><div class="ig-cards" style="display:none; margin-top:7px;"></div></div>';
    }
    /** 지금 규칙으로 앱이 스스로 배치할 카드인가 — 사람에게 고르라고 내놓지 않는다(후보 목록이 같은 동안 기억) */
    var _au = null, _auBusy = false;
    function isAuto(it) { if (!_au || _au.c !== _cands || Date.now() - _au.t > 6e5) _au = { c: _cands, t: Date.now(), m: {} }; return _au.m[it.uid] === true; }
    /** 첫 화면을 먼저 보이고, 무거운 찾기(여러 제품이 적힌 카드 0.7초 · 스스로 배치할 카드 1초)는 조금씩 나눠서 한 뒤 **한 번만** 다시 그린다 */
    async function fillLater(items, L) {
        if (_auBusy) return; var A = _au, J = window.mailRouteJudge ? items.filter(function (it) { return A && A.m[it.uid] === undefined; }) : []; if (!L.length && !J.length && _tc) return; _auBusy = true; var any = L.length > 0, t = Date.now();
        var rest = async function () { if (Date.now() - t > 40) { await new Promise(function (r) { setTimeout(r, 0); }); t = Date.now(); } };
        for (var i = 0; i < L.length; i++) { try { namedIn(L[i][0], L[i][1], L[i][2]); } catch (e) { if (_nm) _nm.m[L[i][0].uid] = []; } await rest(); }
        for (var k = 0; k < J.length; k++) {
            var m = J[k].mailRaw || {}; try { A.m[J[k].uid] = window.mailRouteJudge({ subject: m.subject || '', sender: m.sender || '', to: m.to, cc: m.cc, body: m.body2000 || '', refs: m.refs || [], key: m.key, date: m.date }, _cands, null).decision === 'auto'; } catch (e) { A.m[J[k].uid] = false; }
            any = any || A.m[J[k].uid]; await rest();
        }
        if (await loadCodes()) any = true;
        _auBusy = false; if (any && !_busy && !picked().length && !window._tiRenderStale) window.renderTaskInbox();
    }
    function paint() {
        var list = document.getElementById('inbox-list'); if (!list || off()) return;
        var old = document.getElementById('ig-panel'); if (old) old.remove();
        var cardOf = {}; Array.prototype.forEach.call(list.children, function (el) { var d = el.querySelector && el.querySelector('[id^="inbox-detail-"]'); if (d) cardOf[d.id.slice(13)] = el; });
        var items = window.TaskInbox.load().filter(function (it) { return cardOf[it.uid]; });
        var au = {}; if (_cands.length) items.forEach(function (it) { if (isAuto(it)) au[it.uid] = 1; });
        _lazy = []; var later = null; try {
        var S = _stories = window._inboxStories(items.filter(function (it) { return !au[it.uid]; }), _cands).concat(window._inboxStories(items.filter(function (it) { return au[it.uid]; }), _cands).map(function (s) { s.key = 'auto:' + s.key; s.kind = 'auto'; return s; })); } finally { later = _lazy; _lazy = null; }
        if (_cands.length) setTimeout(function () { fillLater(items, later || []); }, 0);
        S.forEach(function (s) { var a = _ai[s.key]; if (a) { s.kind = a.k; s.ai = a; } }); var n = S.reduce(function (a, s) { return a + s.items.length; }, 0); if (!n) return;
        var on = grouped(), box = document.createElement('div'); box.id = 'ig-panel';
        var h = '<div style="display:flex; gap:4px; align-items:center; margin-bottom:6px; font-size:11px; color:#555;">'
            + '<button type="button" onclick="window._inboxGroupView(\'group\')" style="' + (window._uiPillStyle ? window._uiPillStyle(on) : '') + '">' + T('묶어 보기', 'Grouped') + '</button>'
            + '<button type="button" onclick="window._inboxGroupView(\'cards\')" style="' + (window._uiPillStyle ? window._uiPillStyle(!on) : '') + '">' + T('카드로 보기', 'Cards') + '</button>'
            + '<span style="margin-left:6px;">' + T('대기 ' + n + '장 · 이야기 ' + S.length + '가지', n + ' cards · ' + S.length + ' threads') + '</span>' + (on && window._qaPlainAi9 && S.some(function (s) { return s.kind !== 'out' && s.kind !== 'team' && s.kind !== 'auto'; }) ? pill(_aiBusy ? T('AI 가 읽는 중…', 'Reading…') : T('🤖 AI로 나눠 보기', '🤖 Sort with AI'), 'onclick="window._inboxAiSort()"' + (_aiBusy ? ' disabled' : ''), T('특정 제품 일이 아닌 메일을 AI 가 골라 묶음만 옮깁니다. 배치하거나 치우지는 않습니다', 'Moves non-product mails into their group; nothing is placed or removed')) : '') + '</div>';
        if (on) h += '<div id="ig-bar" style="display:none; position:sticky; top:0; z-index:3; flex-wrap:wrap; gap:4px; align-items:center; padding:6px 10px; margin-bottom:5px; background:var(--ui-head-tint, #e0f5f7); border:1px solid var(--ui-cell-line, #dde3ea); border-radius:8px;"></div>';
        if (on) KINDS.forEach(function (K) {
            var L = S.filter(function (s) { return s.kind === K[0]; }).sort(function (a, b) { return late(a) - late(b); }); if (!L.length) return;
            h += '<div style="display:flex; gap:6px; align-items:center; margin:10px 0 5px;"><input type="checkbox" class="ig-chk-all" data-kind="' + K[0] + '" onclick="window._inboxGroupSel(\'' + K[0] + '\', this.checked)" title="' + T('이 묶음 모두 고르기', 'Select all in this group') + '" style="width:14px; height:14px; margin:0 0 0 11px; flex:none;"><b style="font-size:12.5px; color:var(--ui-accent, #00707d);">' + T(K[1], K[2]) + '</b><span style="font-size:11px; color:#888;">' + L.length + '</span>'
                + (K[0] === 'out' ? pill(T('모두 치우기', 'Clear all'), 'onclick="window._inboxGroupAll(\'out\')"', T('↩ 삭제 취소로 되돌릴 수 있습니다', 'Undo available'), 'danger') : '')
                + (K[0] !== 'team' && K[0] !== 'auto' && L.filter(function (s) { return s.prev; }).length > 1 ? pill('🕘 ' + T('지난번처럼 ' + L.filter(function (s) { return s.prev; }).length + '줄', 'As before: ' + L.filter(function (s) { return s.prev; }).length), 'onclick="window._inboxGroupPrev(\'' + K[0] + '\')"', L.filter(function (s) { return s.prev; }).map(function (s) { return s.subject.slice(0, 40) + ' → ' + s.prev.targets.map(nameOf).join(', ').slice(0, 60); }).join('\n')) : '')
                + (K[0] === 'pick' && L.filter(why1).length > 1 ? pill('🔢 ' + T('번호가 맞는 ' + L.filter(why1).length + '줄 넣기', 'Place ' + L.filter(why1).length + ' by code'), 'onclick="window._inboxGroupWhy()"', L.filter(why1).map(function (s) { var f = why1(s); return s.subject.slice(0, 40) + ' → ' + nameOf(f) + ' (' + s.why[f.drive_file_id] + ')'; }).join('\n')) : '')
                + (K[0] === 'multi' && L.filter(zero9).length > 1 ? pill(T('적힌 제품 없는 ' + L.filter(zero9).length + '줄 고르기', 'Select ' + L.filter(zero9).length + ' with no product'), 'onclick="window._inboxGroupSelZero()"', T('어느 프로젝트인지 분명히 적힌 말이 없는 줄만 체크합니다(배치는 하지 않음). 훑어본 뒤 위의 [개발팀 공통으로] 를 누르세요', 'Checks rows only; nothing is placed')) : '')
                + (K[0] === 'team' ? pill(T('모두 개발팀 공통으로', 'All to team-wide'), 'onclick="window._inboxGroupAll(\'team\')"', T('아래 메일을 모두 개발팀 공통 프로젝트에 배치', 'Place all in the team project')) : '') + '</div>'
                + (K[0] === 'auto' ? '<details class="ig-auto"><summary style="cursor:pointer; font-size:11.5px; color:#555; margin:0 0 5px 11px;">' + T('목록 보기', 'Show list') + '</summary>' : '') + window._inboxLike(L).map(function (x) { return storyHtml(x[0], S.indexOf(x[0]), x[1]); }).join('') + (K[0] === 'auto' ? '</details>' : '');
        });
        box.innerHTML = h; list.insertBefore(box, list.firstChild);
        if (on) S.forEach(function (s, i) {
            var el = box.querySelector('[data-ig="' + i + '"]'), into = el && el.querySelector('.ig-cards'); if (!into) return;
            // ⚡ [2026-12-28 실측] 안 보이는 카드 200여 장이 화면 요소 18,700개였다 → 펼친 줄의 카드만 화면에 두고, 나머지는 떼어 들고 있다가 펼칠 때 붙인다
            s.cards = s.items.map(function (it) { return cardOf[it.uid]; }).filter(Boolean); s.cards.forEach(function (c) { c.remove(); });
            if (_open[s.key]) { s.cards.forEach(function (c) { into.appendChild(c); }); into.style.display = ''; el.querySelector('.ig-arrow').textContent = '▾'; }
            var sel = el.querySelector('select'); sel.onfocus = sel.onmousedown = function () { fill(sel, s); };
        });
        if (on) bar();
    }
    /** ☑ 여러 줄을 골라 한 번에 — 사람이 정한 기록을 보면 특정 모델이 아닌 메일을 하루에 몰아서 같은 곳에 넣고 있었다 */
    var picked = function () { return _stories.filter(function (s) { return _sel[s.key]; }); };
    function bar() {
        var b = document.getElementById('ig-bar'); if (!b) return;
        var L = picked(), n = L.reduce(function (a, s) { return a + s.items.length; }, 0);
        Array.prototype.forEach.call(document.querySelectorAll('#ig-panel .ig-chk-all'), function (c) { var K = _stories.filter(function (s) { return s.kind === c.dataset.kind; }), k = K.filter(function (s) { return _sel[s.key]; }).length; c.checked = k === K.length; c.indeterminate = k > 0 && k < K.length; });
        b.style.display = L.length ? 'flex' : 'none'; if (!L.length) return;
        b.innerHTML = '<b style="font-size:12px; color:#333; margin-right:4px;">' + T('고른 ' + L.length + '줄 · 메일 ' + n + '통', L.length + ' rows · ' + n + ' mails') + '</b>'
            + pill(T('개발팀 공통으로', 'Team-wide'), 'onclick="window._inboxGroupSelDo(\'team\')"', T('고른 줄을 모두 개발팀 공통 프로젝트에 배치', 'Place in the team project'))
            + '<select onchange="window._inboxGroupSelDo(\'pick\', this.value)" style="' + (window._uiSelectStyle ? window._uiSelectStyle(false) : '') + ' max-width:150px;"><option value="">' + T('한 프로젝트로…', 'To one project…') + '</option></select>'
            + pill(T('프로젝트 메일 아님', 'Not project mail'), 'onclick="window._inboxGroupSelDo(\'out\')"', T('보관함에서 치웁니다(↩ 삭제 취소로 되돌림)', 'Remove (undo available)'), 'danger')
            + pill(T('고르기 풀기', 'Clear selection'), 'onclick="window._inboxGroupSelDo(\'none\')"', '');
        var sel = b.querySelector('select'); sel.onfocus = sel.onmousedown = function () { fill(sel, { subject: L.map(function (s) { return s.subject; }).join(' ') }); };
    }
    window._inboxGroupSel = function (i, on) {
        (typeof i === 'number' ? [_stories[i]] : _stories.filter(function (s) { return s.kind === i; })).forEach(function (s) { if (!s) return; if (on) _sel[s.key] = 1; else delete _sel[s.key]; });
        _stories.forEach(function (s, k) { var c = document.querySelector('#ig-panel [data-ig-chk="' + k + '"]'); if (c) c.checked = !!_sel[s.key]; }); bar();
    };
    window._inboxGroupSelLike = function (i) { var o = _stories[i], k = o && likeKey(o); if (!k) return; _stories.forEach(function (s) { if (s.kind === o.kind && likeKey(s) === k) _sel[s.key] = 1; }); window._inboxGroupSel(-1, false); };
    /** '여러 프로젝트' 줄 가운데 분명히 적힌 곳이 하나도 없는 것 — 낱말 규칙으로 저절로 보내면 틀린다(출장 보고·회의록은 대부분 한 프로젝트 것) → 체크만 해 주고 사람이 보낸다 */
    function zero9(s) { return s.kind === 'multi' && !(s.all || []).length && !window._inboxHasProduct(s.subject, _cands); }
    /** 제목에 제품을 가리키는 말이 있나 — 관리번호(50xxxx)·크기(31.5")·짧은 모델(12J)·프로젝트 이름. 있으면 '제품 없는 줄' 로 고르지 않는다 */
    window._inboxHasProduct = function (t, cands) { t = String(t || ''); return /(^|\D)50\d{4}(?!\d)|\d{1,2}(\.\d)?\s*(["”″]|인치|inch)|(^|[^0-9A-Za-z])\d{2}[A-Z](?![A-Za-z])/i.test(t) || named(t, (cands || []).filter(function (c) { return !isCatch(c); })).length > 0; };
    window._inboxGroupSelZero = function () { _sel = {}; _stories.forEach(function (s) { if (zero9(s)) _sel[s.key] = 1; }); window._inboxGroupSel(-1, false); };
    window._inboxGroupSelDo = function (act, fid) {
        var L = picked(); if (_busy && act !== 'none') return place(L, []);
        if (act === 'pick' && !fid) return;
        _sel = {}; if (act === 'none') return bar2(); if (!L.length) return;
        if (act === 'out') return clear(L);
        return place(L, act === 'team' ? team() : _cands.filter(function (c) { return c.drive_file_id === fid; }));
    };
    function bar2() { Array.prototype.forEach.call(document.querySelectorAll('#ig-panel .ig-chk'), function (c) { c.checked = false; }); bar(); }
    /** 고르기 목록은 처음 누를 때 채운다(줄마다 프로젝트 50개를 미리 넣지 않는다). 제목의 고객사 프로젝트가 위로 */
    function fill(sel, s) {
        if (sel.options.length > 1) return; var W = words(s.subject);
        var L = _cands.filter(function (c) { return !isCatch(c); }).map(function (c) { var r = words(String(c.customer || '').split('>')[0]); return { c: c, k: r.some(function (w) { return W.indexOf(w) >= 0; }) ? 0 : 1 }; });
        L.sort(function (a, b) { return a.k - b.k || nameOf(a.c).localeCompare(nameOf(b.c)); });
        L.forEach(function (x) { sel.add(new Option(String(x.c.customer || '').split('>')[0].slice(0, 12) + ' · ' + nameOf(x.c), x.c.drive_file_id)); });
    }
    /** 카드 여러 장을 고른 프로젝트들에 — 카드의 배분 단추와 같은 쓰기 길(사람이 배치한 것으로 기록돼 다음 답장은 저절로 따라간다) */
    async function place(stories, targets) {
        if (_busy) { window.showToast && window.showToast(T('앞의 배치가 끝나면 다시 눌러 주세요.', 'Please wait for the current placement.'), 'warning'); return; }
        targets = (targets || []).filter(function (c) { return c && c.drive_file_id; }); if (!targets.length) return;
        var uids = []; stories.forEach(function (s) { s.items.forEach(function (it) { uids.push(it.uid); }); });
        _busy = true; var ok = 0, bad = [], names = targets.map(nameOf).join(', ');
        try {
            var set = function (m) { var L = window.TaskInbox.load(); L.forEach(function (x) { if (m[x.uid]) { x.status = m[x.uid].s; if (m[x.uid].h) (x.history = x.history || []).push(m[x.uid].h); } }); window.TaskInbox.save(L); };
            uids.forEach(function (u) { if (window._ibRepairDatesFromMail) window._ibRepairDatesFromMail(u); });
            var by = {}; window.TaskInbox.load().forEach(function (x) { by[x.uid] = x; });
            uids = uids.filter(function (u) { var x = by[u]; if (!x || x.status !== '대기') return false; if (/날짜확인필요/.test(String((x.task || {})['시작일']) + (x.task || {})['완료일'])) { bad.push(T('날짜를 모르는 메일', 'no date')); return false; } return true; });
            var m0 = {}; uids.forEach(function (u) { m0[u] = { s: '전송 중' }; }); set(m0); window.renderTaskInbox();
            var q = uids.slice(), done = {};
            var run = async function () {
                while (q.length) {
                    var u = q.shift(), x = by[u], good = [], why = '';
                    for (var i = 0; i < targets.length; i++) {
                        try { var r = await window._msAutoRegisterToProject(u, JSON.parse(JSON.stringify(x.task || {})), targets[i].drive_file_id, targets[i].file_name, x.mailRaw, 0, !!x.alarmWorthy, { coalesce: false, byHuman: true, noTopicRegen: true }); if (r && r.ok) good.push(nameOf(targets[i])); else why = (r && r.reason) || T('실패', 'failed'); }
                        catch (e) { why = e.message; }
                    }
                    if (good.length) ok++; if (why) bad.push(why);
                    done[u] = { s: good.length ? '배치됨' : '대기', h: { type: '묶음 배치', target: good.join(', ') || '-', failed: why || undefined, at: new Date().toISOString(), time: new Date().toLocaleString() } };
                }
            };
            await Promise.all(Array.apply(null, Array(P.parallel)).map(run)); set(done);
        } catch (e) { bad.push(e.message); }
        _busy = false; window.renderTaskInbox();
        if (window.showToast) window.showToast((ok ? T('메일 ' + ok + '통을 ' + names + ' 에 배치했습니다', 'Placed ' + ok + ' → ' + names) : '') + (bad.length ? ' ⚠️ ' + T('못 한 것 ', 'failed ') + bad.length + ' (' + bad[0] + ')' : ''), bad.length ? 'warning' : 'success', 6000);
    }
    /** 치우기 — 보관함의 일괄 삭제와 같은 길(묘비 + ↩ 삭제 취소). 제목을 기억해 같은 줄기의 다음 메일은 아래 묶음으로 */
    async function clear(stories) {
        var u = {}, D = dismissed(); stories.forEach(function (s) { D[s.key] = Date.now(); s.items.forEach(function (it) { u[it.uid] = 1; }); });
        Object.keys(D).sort(function (a, b) { return D[b] - D[a]; }).slice(P.keepDismissed).forEach(function (k) { delete D[k]; }); try { localStorage.setItem(DIS, JSON.stringify(D)); } catch (e) { /* 다음에 다시 묻는다 */ }
        var all = window.TaskInbox.load(), gone = all.filter(function (x) { return u[x.uid] && x.status === '대기'; }); if (!gone.length) return;
        window._tiUndoPush({ items: gone, status: '', project: T('프로젝트 메일 아님', 'Not project mail'), at: Date.now() });
        window.TaskInbox.markDeleted(gone.map(function (x) { return x.uid; })); window.TaskInbox.save(all.filter(function (x) { return gone.indexOf(x) < 0; })); window.renderTaskInbox();
        var r = await window.TaskInbox.syncNow();
        if (window.showToast) window.showToast(T('메일 ' + gone.length + '통을 보관함에서 치웠습니다 — 위의 [↩ 삭제 취소]로 되돌릴 수 있습니다.', 'Removed ' + gone.length + ' — undo available.') + (r === 'failed' ? T(' ⚠️ 저장소 반영은 실패했습니다.', ' ⚠️ sync failed') : ''), r === 'failed' ? 'warning' : 'info', 6000);
    }
    var team = function () { return _cands.filter(isCatch).slice(0, 1); };
    window._inboxGroupDo = function (i, act) {
        var s = _stories[i]; if (!s) return;
        if (act === 'open') { var el = document.querySelector('#ig-panel [data-ig="' + i + '"]'), b = el.querySelector('.ig-cards'), show = b.style.display === 'none'; if (show) (s.cards || []).forEach(function (c) { if (c.parentNode !== b) b.appendChild(c); }); _open[s.key] = show; b.style.display = show ? '' : 'none'; el.querySelector('.ig-arrow').textContent = show ? '▾' : '▸'; return; }
        if (act === 'out') return clear([s]);
        if (act === 'all') return place([s], s.all);
        if (act === 'prev') return s.prev && place([s], s.prev.targets);
        if (act === 'team') return place([s], team());
        return place([s], [s.chips[+act.slice(1)]]);
    };
    window._inboxGroupPick = function (i, sel) { var c = _cands.filter(function (x) { return x.drive_file_id === sel.value; })[0]; if (_stories[i] && c) return place([_stories[i]], [c]); };
    /** 근거(제품 번호·부품 코드·이름과 크기)가 한 프로젝트만 가리키는 줄 → 그 프로젝트. 지난번 기록이 있는 줄은 그 단추가 맡는다 */
    function why1(s) { var K = Object.keys(s.why || {}); return s.kind === 'pick' && !s.prev && K.length === 1 && !(s.weak || {})[K[0]] && (s.chips || []).filter(function (c) { return c.drive_file_id === K[0]; })[0] || null; }
    window._inboxGroupWhy = async function () { var L = _stories.filter(why1); for (var i = 0; i < L.length; i++) await place([L[i]], [why1(L[i])]); };
    /** 지난번에 정한 곳이 있는 줄을 한 번에 — 줄마다 갈 곳이 달라 차례로 배치한다 */
    window._inboxGroupPrev = async function (kind) { var L = _stories.filter(function (s) { return s.kind === kind && s.prev; }); for (var i = 0; i < L.length; i++) await place([L[i]], L[i].prev.targets); };
    window._inboxGroupAll = function (kind) { var L = _stories.filter(function (s) { return s.kind === kind; }); return kind === 'out' ? clear(L) : place(L, team()); };
    window._inboxGroupView = function (v) { try { localStorage.setItem(VIEW, v); } catch (e) { /* 이번만 */ } window.renderTaskInbox(); };

    var raw = window.renderTaskInbox; if (typeof raw !== 'function') return;
    window.renderTaskInbox = function () {
        var r = raw.apply(this, arguments);
        try {
            if (!off() && !window._tiRenderStale) {
                paint();
                // 이미 로그인돼 있을 때만 조용히 편지함을 본다(여기서 로그인을 시도하지 않는다)
                if (Date.now() - _boxAt > 6e5 && _stories.some(function (s) { return s.due && !s.mine; })) { _boxAt = Date.now(); Promise.resolve(fetch('http://127.0.0.1:5000/gw/status')).then(function (x) { return x.json(); }).then(function (g) { return g && g.ok ? boxFill(_stories.slice()) : false; }).then(function (ok) { if (ok && Object.keys(_box).length && !window._tiRenderStale) paint(); }).catch(function () { /* 편지함 없이 */ }); }
                if (!_cands.length && window._msLoadProjectIndex && window._msFilterCandidateProjects) Promise.resolve(window._msLoadProjectIndex()).then(function (ix) { _cands = window._msFilterCandidateProjects(ix) || []; if (_cands.length) window.renderTaskInbox(); }).catch(function () { /* 카드에 든 후보만으로 보인다 */ });
            }
        } catch (e) { console.warn('[보관함 묶어 보기] 그리기 실패 — 카드로 보입니다:', e && e.message); }
        return r;
    };
})();
