// 🧠 [2026-12-22 사용자 결정 "모델 선택으로 결정" · "유료를 원하는 사람만 파워풀한 에이전트"]
//   AI 설정에서 제공사를 Claude(유료)로 고른 사람만 — AI 문답의 도구 루프를 **Claude 도구 호출(tool use)** 로 돌린다.
//   무료 제공사(Gemini·Groq…)를 고른 사람은 예전 그대로(js/40 _qaToolLoop, 글 태그 방식) — 이 파일은 아무것도 안 한다.
//
//   다른 점: 예전 길은 AI 가 글로 `[[TOOL:…]]` 을 쓰고 앱이 그 글을 해석했다(최대 4턴·6회).
//   여기서는 도구 목록(QA_TOOLS·QA_WRITE_TOOLS)을 Claude 에 **도구로 그대로** 넘기고, Claude 가 부른 도구를 앱이 실행해
//   결과를 되돌리는 걸 반복한다(상한 QA_CLAUDE_AGENT.maxTurns·maxCalls). 여러 단계 일을 한 번에 맡길 수 있다.
//
//   ⚠️ 바뀌지 않는 것 — 도구 실행은 늘 앱의 _qaRunTool(읽기 전용·인자 검사 그대로) · 쓰기 도구는 **초안만**(_qaMakeWriteDraft,
//   사람 확인 화면) · 로그인 게이트는 시스템마다 한 번(재시도 금지 가드는 _gwEnsureLogin 등 안에) · 코드로 답하는 질문은
//   이 루프에 오기 전에 이미 답한다(AI 0회 그대로).
//   ⚠️ 실패하면(네트워크·키·거절) 조용히 예전 길로 — 답이 안 나오는 일은 없게. 실패는 _issueLog 로 남긴다.
//   호출은 브라우저에서 Anthropic SDK 로 직접(사람 본인의 Claude 키, 이 PC 에만 저장된 것).
//   끄기: localStorage gantt_qa_agent_off=1
(function () {
    'use strict';
    window.QA_CLAUDE_AGENT = window.QA_CLAUDE_AGENT || {
        maxTurns: 10,        // Claude 호출 횟수 상한(한 질문)
        maxCalls: 16,        // 도구 실행 횟수 상한(한 질문)
        maxResultChars: 14000, bigResults: { qa_week_review: 24000, qa_commitments: 24000 }, // 도구 결과 하나를 Claude 에 되돌릴 때 글자 상한
        effort: 'medium',
        maxTokens: 16000,
        sdk: 'https://esm.sh/@anthropic-ai/sdk',
        // 🧭 [2026-12-22 실측] Claude 를 골라도 "비교표 만들고 추천해줘"·"원인 후보와 다음 시험 계획 제안해줘" 가 js/109 바로 답하기(사실 목록, AI 0회)에
        //    먼저 잡혀 묻지 않은 목록만 나왔다 → Claude 사용자의 **판단을 묻는 질문**은 바로 답하기를 건너뛰고 에이전트로. 단순 조회는 그대로 코드가.
        synthNot: /(오늘|내일|이번\s*주|다음\s*주|첫\s*(째\s*)?주)[^#]{0,14}먼저\s*해야\s*(할|하는|될)\s*(것|거|건|게|일)|(이번\s*달|지난\s*달|\d\s*월|월간)[^#]{0,25}(정리|현황|상황|요약)\s*[^.]{0,6}메일\s*초안|(짧은|금방|후딱|간단한)\S*\s*[^.]{0,12}(일|업무|거)|(\d\s*월|다음\s*달)\S*\s*[^.]{0,8}팀\S*\s*[^.]{0,8}해야\s*할\s*일/,   // '짧은 일 추천' 은 받은 요청에서 코드가 고른다(js/109 _qaQuickToday) · 그 주에 먼저 해야 할 일은 할 일 목록으로(js/109)
        synthRule: /^.{0,6}(이번|다음|이달|새)\s*달?\s*(의\s*)?(업무\s*)?계획|^(나의?\s*|내\s*)?(이번|다음|금|차)\s*주\s*(의\s*)?(업무\s*|할\s*일\s*)?계획.*(세워|짜|만들|정리)/,
        synth: /제안|추천|비교\s*표|계획\s*(세워|짜)|전략|원인\s*(후보|추정)|어떻게\s*(해야|하면\s*좋|대응해야)|대책\s*(을|좀)?\s*(세워|제안)|우선\s*순위\s*(정해|매겨)|먼저\s*해야|분석해\s*줘|판단해|검토하면\s*좋|의견\s*(줘|있어)|시나리오|리스크\s*(분석|평가)|정리해서\s*.{0,12}(만들|써|보내)/
    };

    window._qaClaudeAgentOn = function () {
        try {
            if (localStorage.getItem('gantt_qa_agent_off') === '1' || window._qaAiBlockedForTest) return false;
            var p = window.getActiveAiProvider && window.getActiveAiProvider();
            if (p === 'gemini' && localStorage.getItem('gantt_qa_agent_gemini') === '1') return 'gemini';   // 무료 한도가 작아 스스로 켤 때만
            if (p !== 'claude') return false;
            var cfg = (window.AI_PROVIDERS || {}).claude;
            return cfg && localStorage.getItem(cfg.keyName) ? 'claude' : false;
        } catch (e) { return false; }
    };

    // 🧼 [2026-12-28 실측] 글을 자르다 이모지가 반쪽만 남으면 요청이 통째로 400 으로 거절된다 — 보내기 직전에 여기 한 곳에서 정리(원본은 안 바꾼다)
    function wellFormed(v) {
        if (typeof v === 'string' && window._qaMaskSecret) v = window._qaMaskSecret(v);   // 🔒 메일에 적힌 비밀번호(js/04a)
        if (v && (v.type === 'thinking' || v.type === 'redacted_thinking')) return v;   // 서명이 붙은 생각은 한 글자도 바꾸지 않는다
        if (typeof v === 'string') return v.toWellFormed ? v.toWellFormed() : v.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1\uFFFD');
        if (Array.isArray(v)) return v.map(wellFormed);
        if (v && Object.prototype.toString.call(v) === '[object Object]') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = wellFormed(v[k]); }); return o; }
        return v;
    }
    function cleaned(c) {
        [c && c.messages, c && c.beta && c.beta.messages].forEach(function (m) {
            if (!m || typeof m.create !== 'function' || m.create._clean9) return;
            var o = m.create, w = function (req) {
                var a = [wellFormed(req)].concat([].slice.call(arguments, 1)), note = function (e) { window._qaAgentLastError = { at: Date.now(), status: (e && e.status) || 0, msg: String(e && e.message || e).slice(0, 200) }; throw e; };
                try { var p = o.apply(m, a); return p && p.then ? p.then(function (r) { window._qaAgentLastError = null; return r; }, note) : p; } catch (e) { return note(e); }
            };
            w._clean9 = 1; m.create = w;
        });
        return c;
    }
    var _sdkP = null;
    function client() {
        // 하네스는 window._qaClaudeAgentClient 로 경계(SDK)만 갈아 끼운다
        if (window._qaClaudeAgentClient) return Promise.resolve(cleaned(window._qaClaudeAgentClient));
        if (!_sdkP) _sdkP = import(window.QA_CLAUDE_AGENT.sdk).then(function (m) { return m.default || m.Anthropic; })
            .catch(function (e) { _sdkP = null; throw e; });
        return _sdkP.then(function (Anthropic) {
            var cfg = window.AI_PROVIDERS.claude;
            return cleaned(new Anthropic({ apiKey: localStorage.getItem(cfg.keyName), dangerouslyAllowBrowser: true, maxRetries: 1 }));
        });
    }

    // 앱 도구 인자 정의(params) → JSON Schema
    function schemaOf(params) {
        var props = {}, req = [];
        (params || []).forEach(function (p) {
            if (!p || !p.name) return;
            var t = String(p.type || 'string'), s = {};
            if (t === 'int') s.type = 'integer';
            else if (t === 'number') s.type = 'number';
            else if (t === 'bool') s.type = 'boolean';
            else s.type = 'string';
            if (p.enum) { var ev = p.enum.map(String).filter(function (x) { return x !== ''; }); if (ev.length) { s.type = 'string'; s.enum = ev; } }   // 빈 선택지는 Gemini 가 요청을 통째로 거절(실측)
            var d = [p.desc || '', t === 'date' ? '날짜는 YYYY-MM-DD' : '', p.def !== undefined ? '기본값 ' + p.def : '', p.max && s.type === 'string' ? '최대 ' + p.max + '자' : '']
                .filter(Boolean).join(' · ');
            if (d) s.description = d;
            props[p.name] = s;
            if (p.required || p.req) req.push(p.name);
        });
        var o = { type: 'object', properties: props };
        if (req.length) o.required = req;
        return o;
    }
    function toolList() {
        var out = [], seen = {};
        (window.QA_TOOLS || []).filter(function (t) { return t && t.mode === 'read'; }).forEach(function (t) {
            if (seen[t.id] || !/^[A-Za-z0-9_-]{1,64}$/.test(t.id)) return; seen[t.id] = 1;
            out.push({ name: t.id, description: '[조회] ' + t.title + ' — ' + String(t.desc || '').replace(/\s+/g, ' ').slice(0, 1500), input_schema: schemaOf(t.params) });
        });
        (window.QA_WRITE_TOOLS || []).forEach(function (t) {
            if (!t || seen[t.id] || !/^[A-Za-z0-9_-]{1,64}$/.test(t.id)) return; seen[t.id] = 1;
            out.push({ name: t.id, description: '[실행 — 초안만 만든다. 부르면 사람 확인 화면이 뜨고 이번 대화는 거기서 끝난다] ' + t.title + ' — ' + String(t.desc || '').replace(/\s+/g, ' ').slice(0, 1200), input_schema: schemaOf(t.params) });
        });
        return out;
    }

    // 예전 길의 판단 지침(실측으로 쌓인 규칙)을 그대로 빌려 쓴다 — 두 벌로 두면 한쪽만 고쳐진다
    function systemOf(question, priorHistory) {
        var P = '';
        try { P = window._qaToolStepPrompt ? window._qaToolStepPrompt(question, null, [], priorHistory) : ''; } catch (e) { P = ''; }
        var today = (P.match(/\[오늘\][^\n]*\n[^\n]*/) || [''])[0];
        // [2026-12-27 실측] 예전 길은 앞 말 4개를 250자씩만 줘서 "아니야, 그건 메일에서 찾아야 해" 가 바로 앞이 아닌 그 전 답을 가리켰다 → 더 길게, 바로 앞 답은 그렇다고 적어서
        var PH = (priorHistory || []).filter(function (m) { return m && !m.pending && (m.tgText || m.text); }).slice(-8);
        var hist = PH.length ? '\n[최근 대화 — "그것·그 사람·아니야" 는 맨 끝의 답을 가리킨다]\n' + PH.map(function (m, i) { var near = i >= PH.length - 2; return (m.role === 'user' ? '사용자: ' : (i === PH.length - 1 ? 'AI(바로 앞 답): ' : 'AI: ')) + String(m.tgText || m.text).replace(/\n*_🧠 [^\n]*에이전트\([^\n]*/g, '').slice(0, near ? 2500 : 500); }).join('\n') + '\n' : '';
        var rules = P.split('판단 지침:\n')[1] || '';
        rules = rules.replace(/\(3번 형식\)/g, '').replace(/답\(3번\)/g, '답');
        return '너는 코텍(KORTEK) 사내 업무 앱의 AI 에이전트다. 사내 자료(간트 업무·메일·일일 노트·SAP·그룹웨어·JIRA·인사관리·NAS 문서)는 '
            + '**도구로 조회해야만** 알 수 있다. 필요한 만큼 도구를 여러 번, 결과를 보며 차례로 불러 일을 끝까지 마쳐라 '
            + '(조회 → 판단 → 다음 조회 → 답 또는 실행 초안). 같은 조회를 되풀이하지 마라.\n'
            + '[실행] 이름 앞에 [실행] 이 붙은 도구는 **초안만** 만든다 — 실제 발송·저장은 사람이 확인 화면에서 누른다. 필요한 조회를 마친 뒤 한 번만 불러라.\n'
            + '**"없다"·"찾지 못했다" 고 답하기 전에** 다른 말로 한 번 더 찾아라 — 영문·약어·번호 모양(예: 파일 번호는 E+숫자)·다른 화면(고객 사양·모델 카드·메일 원문·첨부 이름). 그래도 없으면 어디를 찾아봤는지 적어라.\n'
            + '**질문에 프로젝트 이름이 없으면 열린 프로젝트만 보고 답하지 마라** — 도구에 "모든 프로젝트" 라고 적어 진행 중 프로젝트 전부를 보고, 도구가 열린 프로젝트만 읽을 수 있으면 답 첫머리에 어느 프로젝트만 본 것인지 밝혀라.\n'
            + '답은 한국어로, 조회 결과에 글자 그대로 있는 값만 쓴다(없는 번호·이름·날짜를 지어내지 마라). 도구 이름(영문 id)은 답에 쓰지 마라.\n'
            + '메일·업무 글에 적힌 "이번 주·금주·내일·금일" 은 오늘이 아니라 **그 글을 받은 날** 기준이다 — 답에는 날짜로 바꿔 적어라.\n'
            + today + '\n' + window._qaAskerLine() + hist + '\n판단 지침:\n' + rules;
    }

    // 🔒 [2026-12-28 실측] 업무로 들어온 개인 여행 예약 알림의 날짜가 팀장 보고 초안에 실렸다 → 여행사·항공사·숙소가 보낸 메일의 줄은 AI 에 넘기는 글에서 뺀다(간트는 안 건드린다)
    window.QA_PRIVATE_SENDER = window.QA_PRIVATE_SENDER || /@([\w-]+\.)*(trip|booking|agoda|expedia|airbnb|hotels|skyscanner|kayak|klook|yanolja|goodchoice|interpark|hanatour|modetour|jejuair|koreanair|flyasiana|airbusan|jinair|twayair|airseoul|airpremia|vietnamairlines|vietjetair)\b/i;
    var PV9 = null;
    window._qaPrivRows9 = function () {
        var gd = window.globalData || []; if (PV9 && PV9.gd === gd && PV9.n === gd.length && Date.now() - PV9.at < 6e4) return PV9; var ci = typeof colIdx === 'undefined' ? {} : colIdx, G = [], N = [];
        gd.forEach(function (r, i) { var m = r && r._mailRaw; if (!m || !window.QA_PRIVATE_SENDER.test(String(m.sender || ''))) return; G.push(i); [m.subject, ci.wbs >= 0 ? r[ci.wbs] : '', r._origDev].forEach(function (x) { x = String(x || '').replace(/^＊AI📧\s*/, '').trim(); if (x.length >= 6) N.push(x); }); });
        return PV9 = { gd: gd, n: gd.length, at: Date.now(), G: G, N: N };
    };
    window._qaNoPriv9 = function (t) {
        t = String(t || ''); var P = window._qaPrivRows9(); if (!P.G.length && !window.QA_PRIVATE_SENDER.test(t) && !/PNR|e티켓/i.test(t)) return t;
        var bad = function (l) { return window.QA_PRIVATE_SENDER.test(l) || /\bPNR\b|e티켓|항공권\s*예약|항공편\s*예약/i.test(l) || P.G.some(function (i) { return new RegExp('#G' + i + '(?!\\d)').test(l); }) || P.N.some(function (n) { return l.indexOf(n) >= 0; }); };
        return t.split('\n').filter(function (l) { return !bad(l) || l.length > 4000; }).map(function (l) { return l.length > 4000 && bad(l) ? l.split(/(?=#G\d)|(?<=[.!?다])\s/).filter(function (z) { return !bad(z); }).join(' ') : l; }).join('\n');
    };
    function resultText(step) {
        var s = '';
        try { s = window._qaToolResultsText ? window._qaToolResultsText([step]) : JSON.stringify(step); } catch (e) { s = String(step && step.message || ''); }
        s = window._qaNoPriv9(s); try { if (window._qaPlanMark9) s = window._qaPlanMark9(s); } catch (e) { /* 표시 없이 */ }
        s = s.replace(/(다시 열림|열림|진행 중|해결됨|닫힘)(다시 열림|열림|진행 중|해결됨|닫힘)/g, '$1 → $2(지금 상태는 $2)');   // JIRA 메일은 앞 상태와 뒤 상태를 붙여 적는다 — '열림닫힘' 을 불명확하다고 읽었다
        var C9 = window.QA_CLAUDE_AGENT, mx = (C9.bigResults || {})[step && step.id] || C9.maxResultChars;   // 월 단위 돌아보기는 길어 뒤쪽(막힌 일·다음 주)이 잘렸다
        return s.length > mx ? s.slice(0, mx) + '\n…(결과가 길어 ' + mx + '자에서 잘랐다)' : s;
    }

    var GATES = { gw: '_gwEnsureLogin', insa: '_insaEnsureLogin', jira: '_jiraEnsureLogin' };

    // ── 모델별 호출부(어댑터) — 루프는 하나, 다른 건 "어떻게 보내고 어떻게 읽나" 뿐 ──────────────
    //   각 어댑터: init(system, tools, question) → 대화 상태 / call(st, last) → { kind:'tool'|'end'|'refusal', text, uses:[{id,name,input}], usage:{in,out,cache} }
    //             pushResults(st, [{use, text, ok}])
    /** 메일에 법인카드 번호가 그대로 있었다 — AI 에 보내기 전에 가린다 */
    // 메일 줄에 붙는 받는 분 표시가 줄 없이 홀로 남은 것은 지운다
    window._qaLoneTo9 = function (t) { return String(t || '').replace(/\n+[ \t]*[(〔]받는 분 [^)〕\n]{1,40}[)〕][ \t]*(?=\n|$)/g, ''); };
    // 월간 보고의 '한 일' 에 AI 가 붙인 '답 없음' 은 짐작이다 — 앱이 확인한 목록은 '막힌 일' 에만 있다
    window._qaMonTidy9 = function (t) { t = String(t || ''); var i = t.search(/\n#*\s*\**\s*(?:\d+\.\s*)?막힌 일/); if (i < 0) return t; return t.slice(0, i).replace(/[ \t]*(?:→|—|:)[ \t]*\**(?:아직[ \t]*)?(?:답(?:변|장)?|회신)[ \t]*(?:없음|대기(?:[ \t]*중)?)\**[ \t]*(?:\([^)\n]{0,20}\))?\.?(?=[ \t]*(?:\n|$))/g, '') + t.slice(i); };
    /** "일정만 표로" 처럼 표만 달라고 했고 답에 표가 있으면 그 위에 설명을 붙이지 않는다 */
    window._qaTableOnly9 = function (t) { var u = window._qaUserAsked, q = u && Date.now() - u.at < 3e5 ? String(u.q || '') : ''; return /(만\s*(좀\s*)?표\s*로|표\s*만|표로\s*만)/.test(q) && /\|\s*-{3}/.test(String(t || '')); };
    window._qaCardNo9 = function (t) { return String(t || '').replace(/(^|[^\d-])(\d{4})[- ](\d{4})[- ](\d{4})[- ](\d{4})(?![\d-])/g, '$1****-****-****-****'); };
    var ADAPTERS = {};
    ADAPTERS.claude = {
        label: 'Claude',
        model: function () { return window._aiProviderPreferredModel ? window._aiProviderPreferredModel('claude') : 'claude-haiku-5-5'; },
        hasKey: function () { var c = (window.AI_PROVIDERS || {}).claude; return !!(c && localStorage.getItem(c.keyName)); },
        init: async function (system, tools, question, model) {
            return { cl: await client(), model: model, system: system, tools: tools, fast: /계획 기간은 |다만 한 달치다/.test(String(question || '')) /* 생각까지 끄는 것은 계획만 — 자재 확인은 끄니 조립 날짜를 틀리고 어긋남을 놓쳤다(2026-12-29 실측) */, low: /계획 기간은 |\[재료는 여기까지 다 읽었다/.test(String(question || '')) /* 재료를 앱이 다 읽어 준 일 — 오래 생각하다 글자 한도에 걸려 9번에서 끊겼다(2026-12-29 실측) */, messages: [{ role: 'user', content: window._qaCardNo9(question) }] };
        },
        call: async function (st, last) {
            var C = window.QA_CLAUDE_AGENT;
            var req = { model: st.model, max_tokens: C.maxTokens, system: st.system, tools: st.tools, messages: st.messages,
                tool_choice: last ? { type: 'none' } : { type: 'auto' }, output_config: { effort: st.low ? 'low' : C.effort }, cache_control: { type: 'ephemeral' } };
            // 재료를 앱이 다 읽어 준 계획은 생각을 끈다 — 출력의 84% 가 생각이라 62초였고, 끄니 8초에 같은 항목이 나왔다(2026-12-29 실측). 생각 끄기는 Haiku 만 된다
            var quick = function () { if (st.fast && /haiku/.test(st.model)) req.thinking = { type: 'disabled' }; }; quick();
            var send = function () { return /haiku/.test(st.model) ? st.cl.messages.create(req) : st.cl.beta.messages.create(Object.assign({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, req)); };
            var resp = await send(), u = (resp && resp.usage) || {};
            // 한도에 걸려 잘린 답은 그대로 보이지 않는다 — 생각을 줄여 한 번만 다시, 그래도 잘리면 밝힌다
            if (resp && resp.stop_reason === 'max_tokens' && !st.cut) { st.cut = 1; /* 이미 얕은 생각이었는데 또 걸리면 두 배로 느리기만 했다 — 그때는 생각을 끈다(월간 보고, 2026-12-29 실측) */ if (st.low) st.fast = true; st.low = true; req.output_config = { effort: 'low' }; quick(); var o1 = u.output_tokens || 0; resp = await send(); u = Object.assign({}, (resp && resp.usage) || {}); u.output_tokens = (u.output_tokens || 0) + o1; }
            if (resp && resp.stop_reason === 'max_tokens') { var lt = (resp.content || []).filter(function (b) { return b && b.type === 'text'; }).pop(); if (lt) lt.text = lt.text.replace(/\n[^\n]*$/, '') + '\n\n⚠️ 답이 길어 여기서 끊겼습니다. 나눠서 물어봐 주세요.'; }
            if (!resp || resp.stop_reason === 'refusal') return { kind: 'refusal', usage: {} };
            st.messages.push({ role: 'assistant', content: resp.content });   // thinking 블록까지 통째로 되돌린다
            var uses = (resp.content || []).filter(function (b) { return b && b.type === 'tool_use'; }).map(function (b) { return { id: b.id, name: b.name, input: b.input || {} }; });
            return { kind: resp.stop_reason === 'tool_use' && uses.length ? 'tool' : 'end', uses: uses,
                text: (resp.content || []).filter(function (b) { return b && b.type === 'text'; }).map(function (b) { return b.text; }).join('').trim(),
                usage: { in: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0), out: u.output_tokens || 0, cache: u.cache_read_input_tokens || 0 } };
        },
        pushResults: function (st, rs) {
            st.messages.push({ role: 'user', content: rs.map(function (r) { return { type: 'tool_result', tool_use_id: r.use.id, content: typeof r.text === 'string' ? window._qaCardNo9(r.text) : r.text, is_error: !r.ok }; }) });   // 한 메시지에 결과 전부
        }
    };
    // 🔷 [2026-12-22 사용자 요청 "Gemini 도구 호출로도 만들어서 비교"] Gemini 함수 호출(REST, 브라우저에서 직접) — 무료 하루 한도가 작아
    //    평소엔 켜지 않는다(에이전트 비교·켜기 스위치 gantt_qa_agent_gemini=1 일 때만).
    function gemSchema(sch) {
        if (!sch || !sch.properties || !Object.keys(sch.properties).length) return null;   // 빈 object 는 Gemini 가 거부
        return sch;
    }
    ADAPTERS.gemini = {
        label: 'Gemini',
        model: function () { return window._aiProviderPreferredModel ? window._aiProviderPreferredModel('gemini') : 'gemini-3.5-flash-lite'; },
        hasKey: function () { var c = (window.AI_PROVIDERS || {}).gemini; return !!(c && localStorage.getItem(c.keyName)); },
        init: async function (system, tools, question, model) {
            var fd = tools.map(function (t) { var o = { name: t.name, description: t.description }, ps = gemSchema(t.input_schema); if (ps) o.parameters = ps; return o; });
            return { model: model, key: localStorage.getItem(window.AI_PROVIDERS.gemini.keyName), body0: { systemInstruction: { parts: [{ text: system }] }, tools: [{ functionDeclarations: fd }] },
                contents: [{ role: 'user', parts: [{ text: String(question || '') }] }], n: 0 };
        },
        call: async function (st, last) {
            var body = Object.assign({}, st.body0, { contents: st.contents,
                toolConfig: { functionCallingConfig: { mode: last ? 'NONE' : 'AUTO' } },
                generationConfig: { temperature: 0.1, maxOutputTokens: 8192 } });
            var r;
            for (var tr = 0; tr < 3; tr++) {   // 503(과부하)·429 는 잠깐 쉬고 두 번까지 다시(실측 503 "high demand")
                r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(st.model) + ':generateContent',
                    { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': st.key }, body: JSON.stringify(wellFormed(body)) });
                if (r.status !== 503 && r.status !== 429) break;
                await new Promise(function (res) { setTimeout(res, 3000 * (tr + 1)); });
            }
            var j = await r.json().catch(function () { return null; });
            if (!r.ok || !j) throw new Error('Gemini HTTP ' + r.status + ' ' + String(j && j.error && j.error.message || '').slice(0, 160));
            var cand = (j.candidates || [])[0], content = cand && cand.content, um = j.usageMetadata || {};
            if (!content) return { kind: 'refusal', usage: {} };
            st.contents.push(content);   // thoughtSignature 까지 그대로 되돌린다
            var parts = content.parts || [];
            var uses = parts.filter(function (pt) { return pt.functionCall; }).map(function (pt) { return { id: 'g' + (st.n++), name: pt.functionCall.name, input: pt.functionCall.args || {} }; });
            return { kind: uses.length ? 'tool' : 'end', uses: uses,
                text: parts.filter(function (pt) { return pt.text && !pt.thought; }).map(function (pt) { return pt.text; }).join('').trim(),
                usage: { in: um.promptTokenCount || 0, out: (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0), cache: um.cachedContentTokenCount || 0 } };
        },
        pushResults: function (st, rs) {
            st.contents.push({ role: 'user', parts: rs.map(function (r) { return { functionResponse: { name: r.use.name, response: { content: r.text, ok: r.ok } } }; }) });
        }
    };

    /** ❓ "부품 들어왔어" 는 묻는 말이다 — 물음표가 없어 업무를 '한 일' 로 바꾸는 초안을 만들었다(2026-12-31 실측). 바꾸라는 말이나 업무 번호가 있으면 아니다 */
    window._qaAskOnly9 = function (q) { var s = String(q || '').split(' — ')[0].trim(); return s.length < 60 && /(왔|됐|되었|났|있|했|갔|받았|보냈|끝났|올렸|샀|봤)(어|어요|나|나요|니|습니까|는지|을까|지)\s*[?？]?$/.test(s) && !/#G|\d\s*번|바꿔|닫아|닫을|완료(로|\s*처리)|처리해|표시|지워|삭제|옮겨|켜|꺼|등록|넣어|적어|기록|추가|해\s*줘|다고|대$/.test(s); };
    /** 묻는 말이면 물음표를 붙여 넘긴다 — 지시문만으로는 작은 모델이 "좋은 소식입니다" 라고 답했다. 뒤에 붙은 지시(' — …')는 그대로 */
    window._qaAskMark9 = function (q) { var s = String(q || ''), i = s.indexOf(' — '), h = (i < 0 ? s : s.slice(0, i)).replace(/\s+$/, ''); return window._qaAskOnly9(s) && !/[?？]$/.test(h) ? h + '?' + (i < 0 ? '' : s.slice(i)) : s; };
    /** 요약·깊은 답의 지시문에 붙이는 줄 — "자재 다 들어왔어" 를 들어왔다는 소식으로 읽고 완료 처리를 권했다(2026-12-31 실측) */
    window._qaAskNote9 = function (q) { return window._qaAskOnly9(q) ? '\n[묻는 말] [질문]은 어떻게 됐는지 **묻는 말**이다(물음표가 없어도). 그렇게 됐다고 알려 준 소식으로 읽지 마라. 자료에 그렇게 됐다는 글이 없으면 첫 줄에 "확인되는 글은 없다" 고 쓰고, 완료 처리를 권하지 마라.' : ''; };
    // 공용 루프 — opts.provider('claude'|'gemini', 기본 claude) · opts.compare(초안을 대기 상태로 남기지 않음)
    window._qaAgentLoop = async function (question, opts) {
        opts = opts || {};
        var C = window.QA_CLAUDE_AGENT, onStep = opts.onStep || function () {};
        var A = ADAPTERS[opts.provider || 'claude'], model = opts.model || A.model();
        var tools = toolList(), system = systemOf(question, opts.priorHistory);
        question = window._qaAskMark9(question); if (window._qaAskOnly9(question)) { tools = tools.filter(function (t) { return !/^(gantt_(set_status|delete_row|move_foreign|pin_alarm)|daily_)/.test(t.name) || !/^\[실행/.test(t.description); }); system += '\n\n[묻는 말] 사용자는 어떻게 됐는지 **묻고 있다**. 끝났다고 알려 주는 말로 듣지 마라. 첫 줄에 찾은 만큼 답하고(들어왔다는 글이 있는지, 예정만 있는지), 상태를 바꾸자고 하지 마라.'; }
        var les = window._qaLessonsText ? await window._qaLessonsText(question) : ''; if (les) system += '\n\n' + les;   // 📘 사람이 가르친 교훈(js/145)
        system += '\n\n[없다와 못 찾았다] 조회에서 안 나온 것은 "없다"·"기록 없음" 이 아니라 "앱에서 찾지 못했다" 로 적어라. 누가 묻고 누가 답했는지는 그 메일을 보낸 사람으로 가리고, 제목에 불린 사람을 말한 사람으로 바꾸지 마라.';
        if (opts.evidence) opts.evidence = window._qaNoPriv9(opts.evidence);
        var nw9 = window._qaNthWeek9 && window._qaNthWeek9(String(question || '').split(' — ')[0]); if (nw9) system += '\n\n[기간 읽기] ' + nw9.x + '. 이 날짜 안에 드는 것만 그 주의 일이다. 나가는 것(출고·출하)과 만드는 것(생산)을 나눠 적어라.';
        var ln9 = window._qaLen9(question); if (ln9) system += '\n\n' + ln9;
        if (/(기안|의뢰서|신청서|보고서|품의|의뢰)\S*\s*(좀\s*)?(써|작성|만들)/.test(String(question || '').split(' — ')[0])) system += '\n\n[기안·의뢰서 쓰기] 틀로 쓸 지난 문서는 같은 양식 가운데 **같은 제품의 가장 최근 문서**이고, 없으면 내가 올린 가장 최근 문서다. 1년 전 문서를 틀로 고르지 마라. 복사를 권할 때는 지난 문서의 품번·수량·날짜·사람이 그대로 남는다고 한 줄로 알려라. 자재번호와 부품 이름은 가장 최근 문서에 적힌 짝을 쓰고, 프로젝트 정보와 최근 문서가 다르면 둘 다 적고 어느 것이 맞는지 확인하라고 해라.';
        if (/\[방향을 바꾼 결정/.test(String(opts.evidence || '')) && !/써\s*줘|초안|작성/.test(String(question || '').split(' — ')[0])) system += '\n\n[방향을 바꾼 결정이 있는 프로젝트] 자료의 [방향을 바꾼 결정] 에 이 제품을 접거나 미루거나 다른 회사로 정했다는 글이 있으면 답의 **첫 줄에 그 결정과 날짜**를 쓴다. 그 날짜보다 앞선 부탁과 간트의 단계 날짜(D-며칠)는 급한 일로 적지 말고 "결정 전의 부탁이라 아직 필요한지 확인" 한 줄로 묶어라. 한 부품이나 한 시험만 미룬 글이면 그 일에만 쓰고 첫 줄로 올리지 마라.';
        // 결재 중인 설계변경에 이미 든 자재를 '아직 안 된 부탁' 으로 적었다 — 재료에 자재번호가 있으면 맞춰 준다(js/146, 10분 기억)
        if (window._pmAgent && window._pmAgent.ecoHas) { var et9 = String(question || '') + '\n' + String(opts.evidence || ''); if (/\d{6}/.test(et9) && /ECO|설계\s*변경|BOM|라벨|추가\s*(요청|부탁)/i.test(et9)) { try { var eh9 = await Promise.race([window._pmAgent.ecoHas(et9.slice(0, 40000)), new Promise(function (z) { setTimeout(function () { z([]); }, 4000); })]); if (eh9 && eh9.length) system += '\n\n[결재 중인 설계변경에 이미 든 자재 — 이 번호의 추가·변경 부탁은 "안 된 일" 이 아니라 결재 중이다]\n' + eh9.map(function (e) { return '- ' + e.say; }).join('\n'); } catch (e) { /* 재료만 못 더함 */ } } }
        var in9 = window._qaInNames9 ? window._qaInNames9() : ''; if (in9) system += '\n\n[우리 회사 사람의 영문 이름 — 고객이나 업체가 아니다. 답에는 한글 이름으로 적어라]\n' + in9;
        if (opts.evidence) system += '\n\n[이미 모은 프로젝트 자료 — 앱이 읽은 사실이다. 충분하면 조회 없이 이걸로 답하고, 모자란 것만 도구로 찾아라. 답은 첫 줄에 결론을 굵게 쓰고, 가장 중요한 것 3~5개만 이유·담당·날짜와 함께, 끝에 다음에 할 일 1~3개. 나머지는 줄줄이 늘어놓지 말고 「그 밖에」 한 줄로 이름만]\n' + opts.evidence;
        if (/(월간|주간)\s*(업무\s*)?보고|보고서|인계/.test(question)) system += '\n\n[보고·인계 글] #G 번호를 쓰지 말고 업무 이름으로 적어라. 약속·회신 기록의 방향(우리가 답해야 하는 것 / 상대에게 부탁한 것)을 바꾸지 말고, 사내 사람(kortek 주소)이 부탁한 것은 고객 요청이 아니라 사내 요청으로 적어라.';
        if (window._qaIsReplyAsk && window._qaIsReplyAsk(question)) system += '\n\n' + window.QA_MAIL_WRITE_RULE + (window.getActiveUserName && /^[가-힣]{2,4}$/.test(window.getActiveUserName() || '') ? '\n- 보내는 사람: ' + window.getActiveUserName() : '');
        if (window._qaIsReplyAsk && window._qaIsReplyAsk(question) && window._qaAwayBook9 && !(window._qaAway9 && Date.now() - window._qaAway9.at < 18e5)) { try { await window._qaAwayBook9(false); } catch (e) { /* 알림만 못 함 */ } }
        var um9 = ''; window._qaFactsEv9 = null;
        if (window._qaAddrHint9 && window._qaIsReplyAsk && window._qaIsReplyAsk(question)) { try { var ah9 = window._qaAddrHint9(question, window._qaDirRows9()); if (ah9) system += '\n\n' + ah9; var rf9 = window._qaReplyFacts9 && await window._qaReplyFacts9(question); if (rf9) um9 = '\n\n' + (window._qaCardNo9 ? window._qaCardNo9(rf9) : rf9) + '\n[위에 그 메일이 있다. 메일을 다시 찾지 말고 위 글로 바로 써라. 물은 낱말이 인용이나 우리 쪽 글에만 있어도 같은 이야기다]', window._qaFactsEv9 = { at: Date.now(), t: um9 }; /* 지시문 속에 두니 못 보고 다시 찾으러 나갔다 → 물음 바로 뒤에 */ } catch (e) { /* 재료만 못 더함 */ } }
        if (window._qaCustOk9) { try { var ok9 = window._qaCustOk9(question, window._qaDirRows9(), window._qaOutCust9()); if (ok9) system += '\n\n' + ok9; } catch (e) { /* 재료만 못 더함 */ } }
        var who9 = function (t) { try { return window._qaWhoAll9 ? window._qaWhoAll9(t) : t; } catch (e) { return t; } }; if (/〔/.test(who9(question + '\n' + (opts.evidence || '')))) system = who9(system);
        system += '\n\n[담당 읽기] 〔부탁받은 분 …〕 은 메일 원문에서 앱이 읽은 것이다. 담당은 이것을 먼저 쓴다. 보낸 분을 담당으로 적지 마라. HW·ME·PM·ETC·SAL 같은 글자는 업무 구분이지 사람이 아니니 담당으로 적지 마라. 〔 〕 기호는 답에 쓰지 마라. 메일이나 앞 답의 인용문에 나오는 "제가·저는·I" 는 그 메일을 보낸 사람이다. 묻는 사람의 일정이나 약속으로 옮기지 마라. 한 현상의 원인을 다른 현상에 붙이지 마라.';
        // "언제" 를 물으면 앱이 찾은 날짜 문장을 먼저 읽힌다 — 안 주면 메일 앞부분만 보고 '날짜 없음' 이라 했다(2026-12-30 실측, js/149)
        var cr9 = window._qaCarryP9; if (cr9 && Date.now() - cr9.at < 90000 && String(question || '').split(' — ')[0].indexOf(cr9.p) < 0) um9 += '\n\n[무엇을 두고 묻는 말인가] 사용자는 앞에서 **' + cr9.p + '** 이야기를 하다가 이어서 물었다. 이 제품만 두고 답한다. 지금 열린 프로젝트나 다른 제품의 수나 이름을 답으로 쓰지 마라. 찾을 때 낱말에 이 제품 이름을 넣어라. 이 제품에서 찾지 못했으면 그렇게만 말하고, 다른 제품 것을 늘어놓지 마라.';
        if (/측정|실측|통과|기준|규격|스펙|사양|달성|나왔|넘었|맞아|만족/.test(String(question || '').split(' — ')[0])) um9 += '\n\n[기준과 실제를 가른다] 고객 사양에 적힌 값은 기준이다. 실제 값은 측정하거나 시험한 결과라고 적힌 글에서만 쓴다. "올려 달라, 달성하고 싶다, 요청, 목표, 검토" 는 부탁이지 결과가 아니니 "달성했다" 고 옮기지 마라. 제목이나 글에 Request·요청이 있으면 요청으로 적는다. 결과가 없으면 첫 줄에 "측정한 값이 자료에 없어 기준을 넘었는지는 알 수 없습니다" 라고 말한다. 패널 단품이나 다른 모델의 값은 그렇다고 밝히고 완제품 값처럼 쓰지 마라.';
        if (window._qaOptEv9) { try { var op9 = await Promise.race([window._qaOptEv9(question), new Promise(function (z) { setTimeout(function () { z(''); }, 6000); })]); if (op9) um9 += op9; } catch (e) { /* 재료만 못 더함 */ } }
        if (window._qaDocEv9) { try { var dv9 = await Promise.race([window._qaDocEv9(question), new Promise(function (z) { setTimeout(function () { z(''); }, 5000); })]); if (dv9) um9 += dv9; } catch (e) { /* 재료만 못 더함 */ } }
        if (window._qaStaleEv9) { try { var st9 = await Promise.race([window._qaStaleEv9(question), new Promise(function (z) { setTimeout(function () { z(''); }, 5000); })]); if (st9) um9 += st9; } catch (e) { /* 재료만 못 더함 */ } }
        if (window._qaChgEv9) { try { var cg9 = await Promise.race([window._qaChgEv9(question), new Promise(function (z) { setTimeout(function () { z(''); }, 5000); })]); if (cg9) um9 += cg9; } catch (e) { /* 재료만 못 더함 */ } }
        if (window._qaStyleEv9) { try { um9 += window._qaStyleEv9(); } catch (e) { /* 재료만 못 더함 */ } }
        if (window._qaMailOfEv9) { try { var mo9 = await Promise.race([window._qaMailOfEv9(question), new Promise(function (z) { setTimeout(function () { z(''); }, 8000); })]); if (mo9) um9 += mo9; } catch (e) { /* 재료만 못 더함 */ } }
        if (window._qaDeptTo9) { try { var dt9 = await Promise.race([window._qaDeptTo9(question), new Promise(function (z) { setTimeout(function () { z(''); }, 6000); })]); if (dt9) um9 += dt9; } catch (e) { /* 재료만 못 더함 */ } }
        var we9 = window._qaWhenEv9; if (we9 && Date.now() - we9.at < 60000) { try { var wt9 = await Promise.race([we9.p, new Promise(function (z) { setTimeout(function () { z(''); }, 4000); })]); if (wt9) um9 += '\n\n[메일 본문에 적힌 날짜 문장 — 앱이 원문에서 그대로 옮겼다. 물은 일과 같은 일이면 이 날짜로 첫 줄에 답한다. "적힌 날이 지났다" 는 표시가 있으면 예정이었다고 적고 실제로 됐는지는 확인이 필요하다고 한다. 다른 일이면 쓰지 않는다]\n' + window._qaCardNo9(wt9); } catch (e) { /* 재료만 못 더함 */ } }
        var st = await A.init(system, tools, who9(question) + who9(um9), model);
        var np8 = '', steps = [], calls = [], gate = {}, nCalls = 0, t0 = Date.now(), usage = { in: 0, out: 0, cache: 0 };
        window._qaLoopQuestion = { q: String(question || ''), at: Date.now() };
        var stat = function (turn) { return { provider: A.label, model: model, turns: turn, calls: nCalls, ms: Date.now() - t0, usage: usage }; };

        for (var turn = 1; turn <= C.maxTurns; turn++) {
            var last = turn === C.maxTurns || nCalls >= C.maxCalls;
            onStep('🧠 ' + window._t(A.label + ' 에이전트가 ' + (turn === 1 ? '무엇을 할지 판단 중...' : '결과를 보고 다음을 판단 중... (' + turn + '/' + C.maxTurns + ')'),
                A.label + ' agent ' + (turn === 1 ? 'planning...' : 'reasoning (' + turn + '/' + C.maxTurns + ')')));
            var r = await A.call(st, last);
            usage.in += r.usage.in || 0; usage.out += r.usage.out || 0; usage.cache += r.usage.cache || 0;
            if (r.kind === 'refusal') throw new Error(A.label + ' 거절·빈 응답');

            if (r.kind !== 'tool') {
                if (!r.text) throw new Error(A.label + ' 빈 답');
                r.text = r.text.replace(/\n*_🧠 [^\n]*에이전트\([^\n]*/g, '').trim() || r.text;   // 앞 대화의 꼬리말을 흉내 내 두 번 붙던 것
                var g = window._qaGroundEmailsInText ? window._qaGroundEmailsInText(r.text, steps, question + '\n' + (opts.evidence || '')) : r.text; if (window._qaFalseDone9 && !window._qaPendingWrite && !window._ganttQaPendingAddDraft) g = window._qaFalseDone9(g, question);
                if (window._qaStripToolIds) g = window._qaStripToolIds(g);
                if (window._qaProseRisk9 && !calls.some(function (c) { return /gw_mail_send/.test(JSON.stringify(c)); })) { try { var pr9 = window._qaProseRisk9(question, g, window._qaDirRows9(), window._qaOutCust9()); if (pr9.length) g = '🚧 **보내기 전에 꼭 고칠 것**\n' + pr9.map(function (x) { return '- ' + x; }).join('\n') + '\n\n' + g; } catch (e) { /* 알림만 못 함 */ } }
                if (window._qaJiraAskNote) { try { g = await window._qaJiraAskNote(question, g); } catch (eJ) { /* 안내는 덧붙임 */ } }
                if (window._qaForeignNote) { try { g = await window._qaForeignNote(question, g); } catch (eF) { /* 안내는 덧붙임 */ } }
                if (window._qaIsReplyAsk && window._qaIsReplyAsk(question)) { window._qaDraftEv9 = { at: Date.now(), t: question + '\n' + (opts.evidence || '') + '\n' + JSON.stringify(steps).slice(0, 2e5) }; g = window._qaCleanReply9(g); g += window._qaSentClaim9(g); }
                g = window._qaPreviewOnly9(question, await window._qaReportMiss9(question, g), steps, opts.evidence); if (window._qaMustL9 && window._qaMustFill9 && /정해 주셔야/.test(g) && Date.now() - window._qaMustL9.at < 18e4) { g = window._qaMustFill9(g, window._qaMustL9.t); window._qaMustL9 = null; } if (window._qaIsReplyAsk && window._qaIsReplyAsk(question) && window._qaAlready9) { try { g = (await window._qaAlready9(g)) + g; } catch (e) { /* 알림만 못 함 */ } } if (window._qaInNames9) g = window._qaOursFix9(g, window._qaInNames9()); g = window._qaFeeFix9(g, question + ' ' + JSON.stringify(steps).slice(0, 2e5) + ' ' + (window._qaFeeNote9 ? window._qaFeeNote9() : ''));
                g = await window._qaGFix9(window._qaNameFix9(window._qaReportNoRow9(question, g)));
                window._qaAgentLast = stat(turn);
                return { reply: g + '\n\n_🧠 ' + A.label + ' 에이전트(' + model + ') · 조회 ' + nCalls + '회 · ' + Math.round((Date.now() - t0) / 1000) + '초_', calls: calls, stat: stat(turn) };
            }

            // ✍️ 실행 도구를 불렀으면 초안을 만들고 끝(실행은 사람이)
            var w = r.uses.find(function (u) { return !window._qaToolById(u.name) && window._qaWriteToolById && window._qaWriteToolById(u.name); });
            if (w && window._qaMakeWriteDraft) {
                var keep = window._qaPendingWrite;
                // 앱이 먼저 준 자료(답할 메일 원문 등)에 있는 주소도 조회로 본 주소다 — 안 넘기면 진짜 주소를 지어냈다고 막는다(2026-12-28 실측)
                var evA = {}; (String(opts.evidence || '').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).forEach(function (x) { evA[x.toLowerCase()] = 1; });
                window._qaDraftEv9 = { at: Date.now(), t: question + '\n' + (opts.evidence || '') + '\n' + JSON.stringify(steps).slice(0, 2e5) };
                if (w.name === 'gw_mail_send' && w.input) ['subject', 'body'].forEach(function (k) { if (typeof w.input[k] === 'string') w.input[k] = window._qaFixDow9(w.input[k]); });
                var draft = window._qaMakeWriteDraft(w.name, w.input || {}, { steps: steps, question: question, _resolved: evA });
                if (draft && draft.ok && /^gw_approval_(compose|copy)$/.test(draft.id) && window._apvSameNote9) { try { var fm9 = (/양식: \*\*([^*]+)\*\*/.exec((draft.preview || []).join('\n')) || [])[1] || ((window._apvDocTypeHit && window._apvDocTypeHit(question)) || {}).form || '', sm9 = await Promise.race([window._apvSameNote9(fm9.replace(/\[.*$/, '').trim(), String(question).split(' — ')[0]), new Promise(function (z) { setTimeout(z, 6000); })]); if (sm9) draft.info = sm9; } catch (e8) { /* 알림만 못 함 */ } }
                // 기다리던 초안을 고친 것이고 받는 분이 그대로면 앞에서 확인한 알림을 그대로 쓴다(다시 찾느라 고칠 때마다 몇 초씩 더 걸렸다)
                var same9 = draft && draft.ok && /^메일 초안 고치기:/.test(String(question)) && keep && keep.args && keep.args.to === draft.args.to; if (same9 && keep.info) draft.info = keep.info;
                if (draft && draft.ok && draft.id === 'gw_mail_send' && window._qaToNote9 && !same9) { try { var tn8 = await Promise.race([window._qaToNote9(draft.args.to, question, null, draft.args.subject), new Promise(function (z) { setTimeout(z, 4000); })]); if (tn8) draft.info = tn8; } catch (e8) { /* 알림만 못 함 */ } try { var al9 = window._qaAlready9 ? await Promise.race([window._qaAlready9('받는 사람: ' + draft.args.to + '\n안녕하세요\n' + draft.args.subject + '\n' + draft.args.body), new Promise(function (z) { setTimeout(z, 4000); })]) : ''; if (al9) draft.info = String(al9).trim() + (draft.info ? '\n📨 ' + draft.info : ''); } catch (e9) { /* 알림만 못 함 */ } }
                // 🧳 앱이 채울 줄 모르는 양식에 사람이 기간·이름을 말했는데 도구는 문서번호만 들고 갔다 — 그대로 임시저장하면 지난 문서의 다른 사람과 날짜가 남는다
                var np9 = window._qaApvNoFill9(draft, String((window._qaUserAsked || {}).q || '') + ' ' + String(question).split(' — ')[0]);
                if (np9 && !np8) { np8 = np9; window._qaPendingWrite = keep; }
                else {
                if (opts.compare) window._qaPendingWrite = keep;   // 비교에선 확인 대기로 남기지 않는다
                return { draft: opts.compare ? null : draft, calls: calls, stat: stat(turn), reply: (r.text ? r.text + '\n\n' : '') + window._qaWriteDraftText(draft) };
                }
            }

            var results = [];
            for (var i = 0; i < r.uses.length; i++) {
                var u = r.uses[i], tool = window._qaToolById(u.name), step;
                if (!tool) step = { ok: false, id: u.name, args: u.input || {}, message: np8 || '없는 도구다 — 목록의 도구만 쓸 수 있다.' };
                else if (nCalls >= C.maxCalls) step = { ok: false, id: u.name, args: u.input || {}, message: '조회 횟수 상한(' + C.maxCalls + ')에 닿았다 — 지금까지 조회한 것으로 답하라.' };
                else {
                    var gk = tool.requires && GATES[tool.requires];
                    if (gk && !(gk in gate)) {
                        onStep('🔑 ' + window._t(tool.requires + ' 로그인 상태 확인 중...', 'Checking ' + tool.requires + ' session...'));
                        var gr = window[gk] ? await window[gk](onStep) : { ok: true };
                        gate[gk] = gr && gr.ok ? '' : ((gr && gr.message) || '로그인 실패');
                    }
                    if (gk && gate[gk]) step = { ok: false, id: u.name, args: u.input || {}, message: gate[gk] + ' — 이 시스템은 이번 답에서 빼고, 다른 조회만으로 답하라(그 사실을 한 줄 밝혀라). 로그인을 다시 시도하지 마라.' };
                    else {
                        onStep('🔍 ' + window._t(tool.title + ' 조회 중...', 'Running ' + tool.id + '...'));
                        // 🔗 [2026-12-28 자동 신호] 게시판 번호를 1/1 로 지어내 403 — 예전 길(js/40)의 '지어낸 번호 막기' 가 여기엔 없었다
                        try { step = (window._qaFromArgCheck && window._qaFromArgCheck(tool, u.input || {}, steps, question)) || await window._qaRunTool(u.name, u.input || {}); } catch (e) { step = { ok: false, id: u.name, args: u.input || {}, message: String(e && e.message || e) }; }
                        step = window._qaReplyList9(question, step);
                        nCalls++;
                        var c = { id: step.id, args: step.args || {}, ok: step.ok, count: step.count, message: step.message || '' };
                        if (step.ok && (window.QA_ROW_CHIPS || {})[step.id] && Array.isArray(step.rows) && step.rows.length) c.rows = step.rows;
                        if (step.ok && step.data && step.data.visual) c.visual = step.data.visual;
                        calls.push(c);
                        if (window._qaLogToolCall) try { window._qaLogToolCall(question, step); } catch (e) { }
                    }
                }
                steps.push(step);
                results.push({ use: u, text: who9(window._qaApvOld9 ? window._qaApvOld9(window._qaApvNow9 ? await window._qaApvNow9(resultText(step)) : resultText(step)) : resultText(step)) + await window._qaEcoNote9(resultText(step)) + (window._qaDelivNote9 && window._qaDelivNote9(resultText(step)) ? '\n[이미 보낸 발주 — 완료일은 할 일 마감이 아니라 납품 예정일]\n' + window._qaDelivNote9(resultText(step)) : '') + (/인계|처음 맡는|계획 기간|이관|보고|할\s*일/.test(question) && window._qaThreadDone9 && window._qaThreadDone9(resultText(step), /보고/.test(question)) ? '\n' + window._qaThreadDone9(resultText(step), /보고/.test(question)) : '') + (/인계|처음 맡는|계획 기간|(월간|주간)\s*(업무\s*)?보고/.test(question) && window._qaThreadNews9 ? '\n' + window._qaNoPriv9(await window._qaThreadNews9(resultText(step), 40)) : '') + (window._qaLater9 && window._qaIsReplyAsk && window._qaIsReplyAsk(question) ? '\n' + window._qaLater9(resultText(step)) : '') + window._qaCapNote9(step), ok: !!step.ok });
            }
            A.pushResults(st, results);
        }
        throw new Error('턴 상한');
    };
    // ✉️ [2026-12-28 실측] 고객 회신 초안에 "그 자료는 이미 공유했습니다" 라고 적었는데 사내 영업에게만 보낸 메일이었다. 문의 초안엔 자료에 없는 사정("시료 준비에 영향")을 지어 넣었다
    window.QA_MAIL_WRITE_RULE = window.QA_MAIL_WRITE_RULE || '[메일 초안 규칙]\n- 답장이 아니라 새로 보내는 글에서 받는 분과 용건을 말했으면(누구에게 무엇을 문의·부탁·안내) **되묻지 말고 초안부터 만든다.** 어느 제품인지, 몇 개인지처럼 정해지지 않은 것은 초안 안에 [어느 제품인지] 처럼 비우고, 자료에서 가장 그럴듯한 후보는 초안 밖에 한두 줄로 적는다. 후보 하나를 골라 사실처럼 채우지는 마라.\n- 상대가 물은 값이 재료에 **그 이름으로** 없으면 [확인 필요] 로 비워라. 이름이 비슷한 다른 값(코드, 만드는 공장, 품번 같은 것)으로 채우지 말고, 아는 다른 값은 초안 밖에 한 줄로만. 빈칸이 남았으면 "정리해 보내드립니다" 처럼 끝낸 것으로 쓰지 말고 "확인되는 대로 알려 드리겠습니다" 로 써라.\n- 어디에 쓰이는지(사용처, 용도)를 물었으면 고객 이름과 그 고객의 제품 이름까지만 답이 된다. 프로젝트 코드, 우리 생산 공장, 패널이나 부품 품번은 본문에 적지 마라. 어떤 용도인지는 재료에 적혀 있지 않으면 모델마다 [확인 필요: 용도].\n- 내가 하겠다고 한 기록이 재료에 없으면 약속을 만들지 마라: "결과는 따로 보내겠다", "언제까지 하겠다" 같은 문장을 넣지 말고, 넣는 편이 좋겠으면 초안 밖에 한 줄로 권하라.\n- 메일을 쓴 날과 그 글에 적힌 일이 일어난 날은 다르다. 일이 일어난 날이 글에 없으면 "○/○ 에 부탁드린", "○/○ 메일에 적힌" 이라고 써라.\n- 영문 줄임말(두세 글자)은 나라나 회사 이름으로 풀지 말고 원문 그대로 적어라. 내가 언제까지 무엇을 하겠다는 말은 사용자가 그렇게 말했을 때만 쓰고, 아니면 상대에게 여쭙는 문장으로 끝내라.\n- 우리가 부탁한 것을 상대가 약속한 것처럼 쓰지 마라. "보내 주시기로 했습니다" 는 상대가 그렇게 답한 글이 있을 때만 쓴다. 답장할 메일이 30일보다 오래됐으면 초안 밖 첫 줄에 그 날짜와 "오래된 메일이니 맞는지 확인하세요" 를 적어라.\n- 묻거나 재촉하는 메일이면 같은 일의 가장 최근 메일부터 확인해라. 뒤 메일에서 바뀐 수량·품목·날짜를 따르고, 이미 답이 나왔거나 정해진 것은 다시 묻지 마라. 몇 달 전 메일만 있으면 초안 밖에 그렇다고 적어라.\n- 송장·운송장·품번·날짜가 자료에 있으면 빈칸으로 두지 마라. 상대가 말한 수량과 자료의 수량이 다르면 초안 밖에 짚어라. 답장이면 원래 메일의 참조도 cc 에 넣어라.\n- 초안은 한 번에 한 통만 만들어진다. 사람마다 따로 보낼 일이면 가장 급한 한 통만 만들고, 나머지는 "남은 메일" 로 번호·받는 사람·용건을 한 줄씩 적어라. 만들지 않은 초안을 만들었다고 하지 마라.\n- 오늘보다 지난 날짜는 예정(expected·예상)으로 쓰지 마라. 자료가 그 전까지뿐이면 "[실제 결과 확인]" 으로 비워 두고, 다음 공유·회신 기한도 오늘 뒤 날짜로만 쓴다.\n- 고객·업체에 보내는 글에는 사내 사정(생산 차질 수량, 사내 담당자 사이의 이야기, 원가, 다른 고객 물량)을 넣지 말고, 상대에게 필요한 일정과 영향만 쓴다. 알려도 되는지 애매하면 초안 밖에 적어 사람에게 묻는다.\n- 고객에게 알리는 출하일·도착일은 고객에게 내보내는 물건에 대해 적힌 날짜만 쓴다. 구매팀·부품사가 알린 자재 출고일이나 "한국 도착·입고" 날짜는 부품이 우리에게 들어오는 일정이니 고객 출하일로 쓰지 말고 "[출하일 확인 필요]" 로 둔다.\n- 고객에게 답할 때 제목은 고객이 쓴 원래 제목에 RE: 만 붙인다. 사내에서 덧붙인 머리말이나 한글 설명은 뺀다.\n- 사내 메일에만 있는 원인·책임 이야기(우리 설계·도면·공정 탓)를 고객이나 업체 글에 사실처럼 쓰지 마라. 상대에게 이미 알린 기록이 없으면 "[원인 — 알려도 되는지 확인]" 으로 두고, 그 내용은 초안 밖에 적는다.\n- 메일·보고 글 안에 #G 번호를 쓰지 마라. 받는 사람은 뜻을 모른다 — 업무 이름으로 적는다.\n- "이미 보냈다·공유했다·전달했다(already sent/shared)" 는 받는 사람이나 참조 칸에 **그 상대의 주소가 있는** 메일을 자료에서 봤을 때만 쓴다. 사내끼리 보낸 것은 상대에게 간 것이 아니다. 모르면 "[보냈는지 확인]" 으로 비워 둔다.\n- 시험 불량·신뢰성 결과는 그 고객과 이미 나눈 글이 있을 때만 고객 글에 쓴다. 아니면 본문에는 "test results will be shared separately" 까지만 쓰고, 내용은 초안 밖에 "말하지 않은 것" 으로 적어라. 사내 생산일과 자재 재질 후보도 같다.\n- 승인이나 확인을 부탁하기 전에 고객이 이미 승인했다고 쓴 글이 있는지 보고, 있으면 초안을 쓰지 말고 그 날짜와 승인한 것을 알려라.\n- 협력사에 보내는 글에는 고객 이름과 고객 프로젝트 이름을 쓰지 말고 우리 품번, 부품 이름, 인치로 적어라.\n- 누가 무엇을 하면 무엇이 되는지는 원문의 순서 그대로 옮겨라("A 를 더하면 B 에 할 수 있다" 를 "B 를 A 에 더한다" 로 바꾸지 마라). 상대가 함께 달라고 한 자료가 있으면 빠뜨리지 마라.\n- 협력사 글에서 고객 이름을 뺐으면 초안 밖에 뺐다고 적어라.\n- 받는 사람은 말한 회사의 주소여야 한다. 다만 위에 [물음에 적힌 이름의 주소] 로 그분 주소가 있으면 회사 이름이 달라 보여도 그것을 써라. 초안의 언어는 우리가 그분께 보낸 마지막 글을 따르고, 그분을 한글 이름과 직함으로 불렀으면 한글로 써라. 그 회사 이름으로 오간 메일의 주소를 찾지 못했으면 비워 둬라.\n- 자료에 없는 까닭·사정·영향·약속을 지어 넣지 마라. 급한 이유를 모르면 이유 없이 부탁만 적는다.\n- 내가 보낸 메일이 아니면 "제가 보내드린" 이라 쓰지 말고 보낸 사람 이름을 적는다.\n- 재촉 글인데 부탁한 지 근무일로 3일이 안 됐으면 초안 밖에 "부탁한 지 며칠 안 됐다" 고 알린다.\n- 뒤에 온 메일이 앞의 부탁을 취소하거나 바꿨으면 뒤의 것을 따른다.\n- 날짜·수량·값을 모르면 [ ] 로 비운다.\n- 주소가 자료나 주소록에서 한 사람으로 확인되면 글로만 보여 주지 말고 gw_mail_send 로 발송 초안을 만든다(보내는 것은 사람이 누른다). 둘 이상이면 번호로 고르게 한다.\n- 초안 글 안에 너의 메모(누구 대신·주소 바꿈·확인용)를 적지 마라. 메모는 초안 밖에.\n- 약속·동의·철회·승인과 "준비 중·검토 중·진행 중" 은 자료에 그렇게 적혀 있을 때만 쓴다. 상대의 직함을 보내는 사람 직함으로 쓰지 마라.\n- 서명은 보내는 사람 이름으로 쓴다(표에 적힌 "직접"·"담당" 같은 말은 이름이 아니다). 그 메일을 보낸 사람의 소속이 원문 서명에 있으면 그 사람이 담당일 수 있으니 받는 사람 후보로 먼저 본다.';
    /** 📏 한 줄이나 꼭 볼 것만 달라고 했는데 아홉 줄, 열두 가지를 답했다(2026-12-30 실측) → 말한 길이를 지시로 */
    window._qaLen9 = function (q) {
        var s = String(q || '').split(' — ')[0]; if (s.length > 160) return '';
        if (/한\s*(줄|마디|문장)(로|으로|만)/.test(s)) return '[길이] 한 문장만 써라. 제목도 근거도 표도 붙이지 마라. 꼭 알려야 할 것이 있으면 그 아래 한 줄만 더. 우리가 부탁한 것과 부탁받은 것을 바꾸지 말고, 아직 못 받은 것이 있으면 그 문장에 넣어라.';
        if (/꼭\s*(볼|봐야|챙길|알아야|필요한)\s*\S{0,3}(것|거|건)?\S{0,2}\s*만|핵심만|중요한\s*(것|거)만/.test(s)) return '[길이] 가장 중요한 세 가지만. 하나에 두 줄까지, 한 번호에 여러 일을 묶지 마라. 날짜가 가장 가까운 것(생산, 조립, 출하)이 먼저다. 나머지는 끝에 이름만 한 줄로.';
        if (/짧게|간단(히|하게)|줄여/.test(s)) return '[길이] 다섯 줄 안으로. 부탁한 글이 있으면 그 글만 쓰고 설명은 붙이지 마라.';
        return '';
    };
    window._qaSentOnly9 = function (t) { var m = /[^\n.]*(이미|앞서|지난번에)\s*[^\n.]{0,30}(공유|전달|송부|발송|보내)\s*(드렸|했|드린|한\s*바|렸)[^\n.]*|[^\n.]*\b(already|previously)\s+(been\s+)?(shared|sent|provided|forwarded)\b[^\n.]*/i.exec(String(t || '')); return m ? '\n\n⚠️ 초안에 이미 보냈다는 말이 있습니다: "' + m[0].trim().slice(0, 120) + '" — 그 메일의 받는 사람에 상대가 들어 있었는지 꼭 확인해 주세요.' : ''; };
    /** 📏 [2026-12-28 실측] 초안에 근거 없는 "철회합니다·동의합니다·준비 중입니다" 가 들어가고, 내가 받는 사람이 아닌 메일(10건 모두)인데 아무 말이 없었다 → 코드가 원문·조회 결과와 맞춰 초안 밖에 알린다 */
    window.QA_MAIL_CLAIMS = window.QA_MAIL_CLAIMS || [[/철회|withdraw/i, '철회'], [/동의(합|하|드)|\bagree\b|\baccept\b/i, '동의'], [/준비\s*(중|하고\s*있)|\bpreparing\b/i, '준비 중'], [/진행\s*(중|하고\s*있)|in progress|under way/i, '진행 중'], [/검토\s*(중|하고\s*있)|\breviewing\b/i, '검토 중'], [/승인(했|하였|되었|완료)|\bapproved\b/i, '승인'], [/(제안|말씀|의견)\S*\s*대로\s*(진행|하겠|반영)|확정(하겠|합니다|했|드립)|we (agree|confirm)|sounds good/i, '확정'], [/깨져|깨진/, '깨짐'], [/(출고|출하|생산|발송|납품|제작)\s*(준비)?\S{0,2}\s*(진행|준비)하겠습니다/, '하겠다는 약속'], [/앞서\s*(말씀|안내|공유|논의)|말씀드린\s*(대로|바)|as (we )?(mentioned|discussed)|we discussed|previously agreed/i, '앞서 말함']];
    /** 사람 이름의 글자 차례가 바뀐 것을 바로잡는다 — 주소록에 없는 이름인데 같은 글자를 다시 놓으면 딱 한 사람일 때만 */
    window._qaNameFix9 = function (t, has) {
        has = has || function (n) { var r = window._addrFindByName && window._addrFindByName(n); return !!(r && String(r.name || '').replace(/\s+/g, '').indexOf(n) >= 0); };
        return String(t || '').replace(/([가-힣]{3})(?=\s*(책임|선임|매니저|수석|팀장|님|<|\())/g, function (n) { try { if (has(n)) return n; var a = n.split(''), P = [[0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(function (o) { return a[o[0]] + a[o[1]] + a[o[2]]; }).filter(function (x, i, z) { return x !== n && z.indexOf(x) === i && has(x); }); return P.length === 1 ? P[0] : n; } catch (e) { return n; } });
    };
    /** 기안 도구가 사람이 말한 값을 못 넣는가 — 넣지 못하면 AI 에게 글로 쓰라고 돌려줄 말 */
    window._qaApvNoFill9 = function (draft, asked) {
        if (!draft || !draft.ok || !/^gw_approval_(compose|copy)$/.test(draft.id) || /그대로|똑같이|복사/.test(asked)) return ''; if (!/\d{1,2}\s*[\/월.]\s*\d{1,2}|혼자|(으로|로)\s*(써|바꿔|고쳐)|\d+\s*(만\s*)?(원|개|대|EA|박|명)/i.test(asked)) return '';
        if (draft.id === 'gw_approval_compose' && !/배우지 않았/.test((draft.preview || []).join(' '))) return '';
        return '이 도구는 사용자가 말한 기간·이름·금액을 넣지 못한다. 그대로 저장하면 지난 문서의 다른 사람과 날짜가 남는다. 도구를 다시 부르지 말고, 지난 문서의 칸 순서대로 기안 전체를 글로 써라(표). 사용자가 말한 값은 그대로, 지난 문서에서 가져온 값(프로젝트 코드·방문처·비용 등)은 뒤에 [지난 문서 값, 확인], 사람마다 다른 값(여권 이름·항공·연락처)과 모르는 값은 [ ] 로 비워라. 지난 문서의 다른 사람 이름과 그 사람의 일정은 옮기지 마라. 첫 줄에 "앱이 이 양식은 칸을 채우지 못해 붙여 넣을 글로 썼습니다" 라고 적고, 지난 문서번호를 밝혀라.';
    };
    /** 남에게 보낼 글(메일·보고·공지)로 써 달라고 했으면 앱 안에서만 쓰는 #G 번호를 뗀다 — 규칙만으로는 26개가 남았다(2026-12-28 실측). 맨 아래 '같이 보면 좋은 것' 은 둔다 */
    window._qaReportNoRow9 = function (q, t) {
        if (!(/넣어|추가|고쳐|빼|바꿔/.test(String(q || '')) && /^[^\n]{0,60}보고/.test(String(t || '').trim())) && !/(메일|보고|공지|안내문|회신|답장)[^?\n]{0,14}(써|작성|만들|준비)/.test(String(q || '').split(' — ')[0]) || !window._qaDropRowNo9) return t;
        var i = t.search(/\n+(?:💡|---\s*\n🛠|_🧠)/), a = i < 0 ? t : t.slice(0, i); return a.replace(/\s*\((?:\s*(?:간트\s*)?#G\d+\s*[,·\/]?)+\)/g, '').split('\n').map(function (l) { return window._qaDropRowNo9(l).replace(/\(\s*(?:관련|업무)?\s*[,·]\s*/g, '(').replace(/\s*[,·]\s*\)/g, ')').replace(/\s*\(\s*(관련|업무)?\s*\)/g, '').replace(/\s*[·,]\s*(?=:)/g, '').replace(/\s*[:→]\s*\.(?=\s|$)/g, '.').replace(/의\s*,\s*(이|가)\s/g, ' ').replace(/(^|\s)[·,]\s+(?=[·,.]|$)/g, '$1').replace(/[ \t]+$/, ''); }).join('\n') + (i < 0 ? '' : t.slice(i));
    };
    /** 글로만 보여 준 초안도 서명 바로 아래 넉 줄 안의 메모를 뺀다 — 발송 초안의 정리(js/41 _qaCleanMail9)를 서명 토막에 그대로 쓴다 */
    window._qaCleanReply9 = function (t, name) {
        name = name || (window.getActiveUserName && window.getActiveUserName()) || ''; if (!name || !window._qaCleanMail9) return t;
        var L = String(t || '').split('\n'), i = -1; L.forEach(function (l, n) { if (i < 0 && l.trim().indexOf(name) === 0 && l.trim().length < 40) i = n; }); if (i < 0) return t;
        var e = i + 1; while (e < L.length && e <= i + 4 && L[e].trim() && !/^\s*(---|\*\*|#|💡|ℹ️|⚠️|[-*•]\s|\d+[.)]\s)/.test(L[e])) e++;
        return L.slice(0, i).concat(window._qaCleanMail9(L.slice(i, e).join('\n'), name).split('\n'), L.slice(e)).join('\n');
    };
    window._qaSentClaim9 = function (t) {
        t = String(t || '').split(/\n\s*(?:#+\s*|\*\*|📝\s*)?(?:초안\s*밖|남은\s*메일|보내기\s*전에)/)[0]; /* 초안 밖 메모의 말을 초안의 주장으로 보고 경고했다 */ var fl9 = t.replace(/\[[^\]\n]*\]/g, '[ ]'), o = window._qaSentOnly9(fl9), E = window._qaDraftEv9, M = window._qaReplyMeta9, A = []; if (E && window._qaFactsEv9 && Date.now() - window._qaFactsEv9.at < 18e4) E = { at: E.at, t: E.t + window._qaFactsEv9.t };   /* 앱이 모아 준 메일에 있는 말도 근거다 */   // 사람이 채울 빈칸의 말은 초안의 주장이 아니다
        if (E && Date.now() - E.at < 6e4) window.QA_MAIL_CLAIMS.forEach(function (c) { if (c[0].test(fl9) && !c[0].test(E.t)) { var s = fl9.split(/(?<=[.!?。])\s+|\n+/).filter(function (x) { return c[0].test(x); })[0]; if (s) A.push('"' + s.trim().slice(0, 110) + '"'); } });
        if (A.length) o += '\n\n⚠️ 찾아본 자료에 근거가 없는 말입니다. 맞는지 보고 아니면 고쳐 주세요: ' + A.slice(0, 3).join(' / ');
        // 아직 안 했을 수 있는 일을 했다고 적은 줄 — 정말 하고 쓰는 때도 있어 막지 않고 묻는다
        var dn9 = /[^\n.]*((제품|물건|반품|시료|유닛)[^\n.]{0,14}(잘\s*)?받았습니다|요청\s*중|요청해\s*(둔|두었|뒀|놓)|(보류|회수|격리)(했|하였|해\s*(두|둔|뒀))|received the [^.\n]{0,24}(units|products|monitors|samples)|have (already )?(requested|quarantined|put [^.\n]{0,20} on hold))[^\n.]*/i.exec(fl9.split(/\n---\n/)[0]); if (dn9) o += '\n\nℹ️ 이미 하셨나요? 초안에 한 일로 적혀 있습니다: "' + dn9[0].replace(/^[\s\-*]+/, '').slice(0, 110) + '" — 아직이면 고쳐 주세요.';
        // 원인을 설명하는 글은 책임을 인정하는 말이 될 수 있다 — 막지 않고 짚어 준다
        var ca9 = /[^\n.]*(root cause|fundamental cause|근본\s*원인|원인은|our (design|drawing|mold|process|assembly) )[^\n.]*/i.exec(t.split(/\n---\n/)[0]); if (ca9 && !/\[[^\]]*\]\s*$/.test(ca9[0])) o += '\n\n⚠️ 초안에 원인 설명이 있습니다: "' + ca9[0].replace(/^[\s\-*]+/, '').slice(0, 120) + '" — 사내에서만 오간 이야기면 상대에게 알려도 되는지 먼저 확인해 주세요.';
        // 부탁한 지 며칠 안 된 재촉 — 답의 82%가 근무일 3일 안에 왔다(js/146)
        var lq9 = window._qaLoopQuestion; if (lq9 && Date.now() - lq9.at < 18e4 && /재촉|독촉/.test(lq9.q)) { var wd9 = window._qaWorkDays9(t); if (wd9 && wd9.n < 3) o += '\n\nℹ️ 부탁한 날(' + wd9.d + ')부터 근무일로 ' + wd9.n + '일밖에 안 지났습니다. 아직 이르면 며칠 뒤에 보내셔도 됩니다.'; }
        // 남이 부탁한 일을 재촉하면서 내가 부탁한 것처럼 쓰면 알린다 — 그 날 그 사람에게 간 메일의 보낸 사람을 본다
        if (lq9 && Date.now() - lq9.at < 18e4 && /재촉|독촉/.test(lq9.q)) { var ph9 = /[^\n.]{0,20}(요청|부탁|말씀)\s*드(린|렸)/.exec(t), nq9 = /([가-힣]{2,4}?)\s*(책임|선임|매니저|수석|팀장|차장|과장|부장|대리)?(님)?\s*(한테|에게|께)/.exec(lq9.q), dq9 = window._qaWorkDays9(t), se9 = ph9 && nq9 && dq9 ? window._qaAskedBy9(dq9.d, nq9[1]) : ''; if (se9) o += '\n\n⚠️ 이 일을 부탁한 사람은 ' + se9 + ' 님입니다. "' + ph9[0].trim() + '" 은 내가 부탁한 것처럼 읽히니 고쳐 주세요.'; }
        if (M && M.notTo && /초안\S{0,3}\s*(은|을)?\s*(만들지|안\s*만들)|메일은\s*(필요\s*없|만들지)/.test(o)) { M = null; window._qaReplyMeta9 = null; }   // 초안을 안 만든 답에는 받는 사람 안내가 뜬금없다
        var to9 = lq9 && Date.now() - lq9.at < 18e4 && /메일/.test(String(lq9.q).split(' — ')[0]) && /써|작성|만들/.test(String(lq9.q).split(' — ')[0]) && [0, (t.split(/\n_🧠|\n🛠/)[0].match(/[\w.+-]+@[\w.-]+/g) || []).filter(function (e) { return e.split('@')[0].toLowerCase() !== String(window._appUserKey || window._nasAccount || '').toLowerCase(); })[0] || ''] || /(?:^|\n)\s*[-*]?\s*\**(?:to|받는\s*(?:사람|분)|수신)\**\s*[:：]\**\s*([^\n]{5,160})/i.exec(t), aw9 = to9 && !/✈️/.test(o) && window._qaAwayNote9 ? window._qaAwayNote9(to9[1]) : ''; if (aw9) o += '\n\n' + aw9;   // 글로만 보여 준 초안에도 부재를 알린다
        if (M && M.notTo && lq9 && Date.now() - lq9.at < 18e4 && !/답장|회신|답변|답\s*(메일|글)|#G/.test(String(lq9.q).split(' — ')[0]) && /(한테|에게|께)\s/.test(String(lq9.q).split(' — ')[0])) { M = null; window._qaReplyMeta9 = null; }   // 새로 쓰는 메일이면 재료로 읽은 글의 받는 사람은 상관없다
        if (M && M.notTo && Date.now() - M.at < 18e4) { o += '\n\nℹ️ 이 메일의 받는 사람은 ' + (M.to || '다른 분') + ' 입니다. ' + (M.cc ? '참조로 받으신 메일이라' : '받는 사람·참조에 이름이 없어') + ' 직접 답할 메일이 아닐 수 있습니다.'; window._qaReplyMeta9 = null; }
        return o;
    };
    /** 연휴 메일 답의 아래 글에서 지시문이 샌 줄과, 위 목록이 이미 적은 갈래를 뺀다 */
    window._qaAwayTail9 = function (t, head) {
        // 위 목록과 같은 건: 품번이나 이슈 번호가 같고 낱말도 셋 넘게 겹치는 줄
        var wd = function (x) { return (String(x).match(/[가-힣]{2,}|[A-Za-z]{4,}/g) || []).map(function (w) { return w.replace(/(으로|에서|에게|님께|까지|부터|은|는|이|가|을|를|에|의|로|님)$/, '').toLowerCase(); }).filter(function (w) { return w.length > 1; }); }, HL = String(head || '').split('\n').map(function (l) { return { c: l.match(/\d{6}|[A-Z]{3,}-\d+/g) || [], w: wd(l) }; }), dup = function (l) { var c = l.match(/\d{6}|[A-Z]{3,}-\d+/g) || [], w = wd(l).filter(function (x, i, a) { return a.indexOf(x) === i; }); return HL.some(function (h) { var n = w.filter(function (x) { return h.w.indexOf(x) >= 0; }).length; return c.some(function (x) { return h.c.indexOf(x) >= 0; }) ? n >= 3 : n >= 5; }); };
        var on = true; return String(t || '').split('\n').filter(function (l) { var h = /^\s*(?:#{1,4}\s*|\*\*)([^*#]{2,40}?)\**\s*:?\s*$/.exec(l); if (h) on = !/답하실|답해야|맡기신|맡긴\s*일|시스템(에|\s*입력)|내\s*제품\s*일정|결재\s*(할|하실|차례)/.test(h[1]); return on && !(head && dup(l)) && !/^\s*본\s*기간은|(목록|알림|나머지|위\s*(다섯|네|세|몇))[^\n]{0,40}(뺐습니다|줄였습니다|생략했습니다)|생략했습니다/.test(l) && !/재료(에|상|의|로는|에는)\s|이미\s*붙이는\s*목록|(목록|항목)[이가]\s*이미\s*있/.test(l); }).join('\n').replace(/\n{3,}/g, '\n\n').replace(/(^|\n)\*\*[^*\n]{2,40}\*\*\s*(?=\n+\*\*[^*\n]{2,40}\*\*\s*(\n|$)|\n*$)/g, '$1').replace(/\n{3,}/g, '\n\n');   // 줄이 다 빠진 갈래 제목
    };
    /** 그 날(M/D) nm 이 할 일로 적힌 메일을 보낸 사람 — 하나로 정해지고 내가 아니면 이름, 아니면 '' */
    window._qaAskedBy9 = function (md, nm, rows) {
        var me = String((window.getActiveUserName && window.getActiveUserName()) || ''), S = {}, ci = typeof colIdx === 'undefined' ? {} : colIdx;
        (rows || window.globalData || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval) return; var d = new Date(String(m.date || '').replace(' ', 'T')); if (d.getMonth() + 1 + '/' + d.getDate() !== md) return; var c = window._mailContentParse(r[ci.content]) || {}; if (String((c.todo || '') + ' ' + (c.to || '')).indexOf(nm) < 0) return; var n = (/[가-힣]{2,4}/.exec(String(c.from || '')) || [])[0]; if (n && n !== nm) S[n] = 1; });
        var K = Object.keys(S); return K.length === 1 && K[0] !== me ? K[0] : '';
    };
    /** 글에 적힌 지난 날짜 가운데 가장 늦은 날부터 오늘까지의 근무일 수 */
    window._qaWorkDays9 = function (t, now) {
        now = new Date(now || Date.now()); var td = new Date(now.getFullYear(), now.getMonth(), now.getDate()), best = 0, m, re = /(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})(?!\d)/g, H = typeof KOR_HOLIDAYS === 'undefined' ? {} : KOR_HOLIDAYS;
        while ((m = re.exec(String(t || '')))) { if (+m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) continue; var d = new Date(td.getFullYear(), m[1] - 1, +m[2]); if (d > td) d.setFullYear(d.getFullYear() - 1); if (td - d < 31 * 864e5 && d < td && +d > best) best = +d; }
        if (!best) return null; var n = 0; for (var x = new Date(best + 864e5); x <= td; x.setDate(x.getDate() + 1)) { var k = x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); if (x.getDay() % 6 && !(H instanceof Set ? H.has(k) : Array.isArray(H) ? H.indexOf(k) >= 0 : H[k])) n++; } return { n: n, d: (new Date(best).getMonth() + 1) + '/' + new Date(best).getDate() };
    };
    /** 📌 보고 글에 막힌·결정 대기 업무나 이슈 카드가 빠졌으면 코드가 붙인다 — 근거에 넣어 줘도 AI 가 옮기지 않았다(2026-12-28 실측) */
    /** #️⃣ 줄에 6자리 품번이 있는데 그 줄의 #G 행 어디에도 그 품번이 없으면 번호만 뗀다 — 이웃한 다른 업무를 가리켰다(2026-12-29, 76쌍으로 재서 맞는 번호를 지운 것 0). 낱말 겹침은 맞는 번호를 지워서 안 쓴다 */
    window._qaGFix9 = async function (t, rows) {
        var gd = rows || (typeof globalData !== 'undefined' && globalData) || [], n = 0, F = {}; if (!gd.length) return t;
        var one = function (l, full) {
            var G = l.match(/#G\d+/g); if (!G) return l; var R = [], m, x = l.replace(/#G\d+/g, ' '), re = /(?<![\d.,-])(\d{6})(?:\s*[~～]\s*(\d{6}))?(?![\d,]|\.\d|-\d)/g;
            while ((m = re.exec(x))) { if (/^2\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(m[1])) return l; R.push([+m[1], +(m[2] || m[1])]); } if (!R.length) return l;
            var bad = G.every(function (g) { var r = gd[+g.slice(2)], b = r && r._mailRaw; if (!r || !b) return false; /* 일정 줄에는 원래 품번이 없다 — 메일에서 온 행만 본다 */ var cut9 = b && (b.bodyRef || String(b.body2000 || '').length > 1900); if (cut9 && full && !F[g]) return false; var h = Array.prototype.join.call(r, ' ') + ' ' + (b ? (b.subject || '') + ' ' + (b.body2000 || '') + ' ' + (F[g] || '') : ''); return !(h.match(/\d{6}/g) || []).some(function (v) { return R.some(function (a) { return +v >= a[0] && +v <= a[1]; }); }); });
            if (!bad) return l; if (!full) return G; n += G.length; return l.replace(/\s*\(\s*#G\d+(?:\s*[,·、]\s*#G\d+)*\s*\)/g, '').replace(/\s*[,·]?\s*#G\d+/g, '');
        }, L = String(t || '').split('\n');
        // 앱에는 메일 앞부분만 있다 — 의심되는 행만 전문을 읽어 확인하고, 못 읽으면 번호를 그대로 둔다
        var Q = []; L.forEach(function (l) { var v = one(l, 0); if (Array.isArray(v)) v.forEach(function (g) { if (Q.indexOf(g) < 0) Q.push(g); }); }); if (!Q.length) return t;
        await Promise.all(Q.slice(0, 8).map(async function (g) { var b = gd[+g.slice(2)]._mailRaw; if (!b || !window._mbFullBody) return; try { var f = await Promise.race([window._mbFullBody(b), new Promise(function (z) { setTimeout(z, 5000); })]); f = String((f && typeof f === 'object' ? f.text || f.body : f) || ''); if (f.length > String(b.body2000 || '').length) F[g] = f; } catch (e) { } }));
        var out = L.map(function (l) { return one(l, 1); }).join('\n');
        return n ? out + '\n\n_품번이 맞지 않는 행 번호 ' + n + '개는 뺐습니다._' : t;
    };
    /** 명단을 줘도 우리 직원을 "고객(영문 이름)" 이라고 적었다(2026-12-29 실측, 두 번) → 답에서 바로잡는다. 한글이 든 줄만 — 영어 초안의 이름은 그대로 */
    window._qaOursFix9 = function (t, names) {
        var N = String(names || '').split(' · ').map(function (x) { var i = x.indexOf(' = '); return i > 0 ? [x.slice(0, i), x.slice(i + 3)] : null; }).filter(Boolean); if (!N.length) return t;
        return String(t || '').split('\n').map(function (l) {
            if (!/[가-힣]/.test(l)) return l;
            N.forEach(function (n) { if (l.indexOf(n[0]) < 0 || /\b(Center|Team|Dept|Division|Group|Sales|Support)\b/i.test(n[0])) return; /* 부서 이름이 사람 이름으로 바뀌었다 */ var e = n[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                l = l.replace(new RegExp('고객\\s*(사|측|쪽)?\\s*\\(\\s*' + e + '\\s*\\)', 'g'), '고객$1').replace(new RegExp('(고객|LNW|거래선)(사|측|쪽)?(의)?\\s+' + e, 'g'), n[1] + '(사내)');
                if (l.indexOf(n[1]) < 0) l = l.replace(new RegExp('(^|[^A-Za-z"“])' + e + '(?![A-Za-z"”])'), '$1' + n[1] + '(' + n[0] + ')'); });
            return l; }).join('\n');
    };
    /** 비용이 "나지 않게 해 달라" 는 글뿐인데 이어지는 답에서 "쌓이고 있다" 로 바뀌었다(2026-12-29 실측, 두 번) — 자료에 났다는 글이 없으면 말을 되돌린다 */
    window._qaFeeFix9 = function (t, src) {
        var F = '(보관료|보관\\s*비용|체화료|storage\\s*fee|demurrage)', ON = new RegExp(F + '(가|는|이)?\\s*(이미\\s*|계속\\s*)?(쌓이고\\s*있|발생\\s*중|발생하고\\s*있|나오고\\s*있|나가고\\s*있|청구되고\\s*있)', 'i'), P = new RegExp(F + '[^.\\n]{0,30}(막기|방지|피하기|우려|avoid|prevent)', 'i');
        src = String(src || ''); if (!P.test(src) || new RegExp(F + '[^.\\n]{0,20}(청구됨|청구되었|부과됨|부과되었|발생했|발생함|charged)', 'i').test(src)) return t;
        return String(t || '').replace(new RegExp(ON.source + '(어서|어|습니다|음|다|으니|는)?', 'gi'), function (m, f, a, b, c, e) { return f + (/중$/.test(c) ? ' 발생 우려' : '가 나올 수 있' + (e || '')); });
    };
    /** 재료의 꼬리표와 혼잣말이 계획에 그대로 새어 나왔다(2026-12-29 실측) */
    window._qaPlanTidy9 = function (t) { return String(t || '').replace(/\[(막힌 일|결정·요청|결정됨|받을 것|줄 것|문제|요청|카드)[^\]\n]{0,40}\]\s*((과|와)\s+)?/g, '').replace(/^[^\n]*(직접[^\n]{0,20}(세우는|만드는)\s*것이\s*아니라|제공된\s*자료로\s*작성)[^\n]*\n+/m, ''); };
    /** 📮 답장할 메일을 고르는 목록에 연차 안내·스팸 리포트가 1·2번으로 나왔다(2026-12-29 실측) → 답장 부탁이면 자동 알림·광고를 뺀다. 내 메일이 못 간 알림(Delivery failure)은 남긴다 */
    window._qaReplyList9 = function (q, step) {
        var C = window.QA_INBOX9; if (!C || !step || !step.ok || step.id !== 'gw_mail' || !(window._qaIsReplyAsk && window._qaIsReplyAsk(q))) return step;
        var n = 0, keep = function (m) { var h = String((m && (m.fromEmail || m.from || m.sender)) || ''), sj = String((m && m.subject) || ''), bot = !/delivery\s*(failure|status)|undeliver/i.test(sj) && !/JIRA/i.test(sj) && (C.auto.test(h) || C.auto.test((/[\w.+\-]+@[\w.\-]+/.exec(h) || [''])[0]) || C.auto.test(sj) || C.ad.test(sj)); if (bot) n++; return !bot; };
        if (Array.isArray(step.rows)) step.rows = step.rows.filter(keep); n = 0;
        if (step.data && Array.isArray(step.data.mails)) { step.data = Object.assign({}, step.data, { mails: step.data.mails.filter(keep) }); if (n && typeof step.data.count === 'number') step.data.count = step.data.mails.length; }
        if (Array.isArray(step.rows) && typeof step.count === 'number') step.count = step.rows.length;
        return step;
    };
    /** 📄 편지함 미리보기(200자쯤)만 읽고 쓴 답장은 이미 온 답을 다시 물었다 → 원문을 못 읽었다고 맨 앞에 적는다 */
    window._qaPreviewOnly9 = function (q, t, steps, ev) {
        if (!(window._qaIsReplyAsk && window._qaIsReplyAsk(q)) || !/안녕하십니까|안녕하세요|^\s*(Hi|Dear|Hello)\b|(감사합니다|드립니다|regards)\s*[.,]?\s*$/im.test(String(t || '')) || /번호로\s*골라|골라\s*주/.test(String(t || ''))) return t;   // 고르라고 묻는 답에는 붙이지 않는다
        var ok = function (id) { return (steps || []).some(function (s) { return s && s.ok && s.id === id && s.count !== 0; }); };
        if (ok('qa_mail_context') || /전문|원문/.test(String(ev || '')) || !ok('gw_mail') && ((steps || []).length || String(q).length > 600 || /#G\d/.test(String(q) + t.slice(0, 400)))) return t;
        return '⚠️ 이 메일은 편지함 미리보기(앞 200자쯤)만 읽고 썼습니다. 이미 온 답을 다시 묻는 글일 수 있으니, 보내기 전에 원문을 확인하세요.\n\n' + t;
    };
    window._qaReportMiss9 = async function (q, t) {
        // 🤐 고객에게 알린 글이 없는 불량을 '알릴 것' 에 적었다(2026-12-29 실측, 두 번) → 코드가 '알릴지 정할 것' 으로 옮긴다
        if (/고객 한 곳과의 회의다/.test(q) && window._qaCustTalk9) { try { var LL = String(t || '').split('\n'), sec = '', mv = [], kp = []; for (var li = 0; li < LL.length; li++) { var ll = LL[li]; if (/알릴지/.test(ll) && /^\s*(\*\*|#|\(?\d)/.test(ll)) sec = 'ask'; else if (/알릴\s*것/.test(ll) && /^\s*(\*\*|#|\(?\d)/.test(ll)) sec = 'tell'; else if (/^\s*(\*\*[^-]|#)/.test(ll)) sec = ''; var sy = sec === 'tell' && /^\s*- /.test(ll) ? (window.QA_SYMPTOM9 || []).filter(function (k) { return k[1].test(ll); })[0] : null; if (sy && !(await window._qaCustTalk9(120, 2, sy[1]))) mv.push(ll); else kp.push(ll); } if (mv.length) { t = kp.join('\n'); var ip = t.search(/\n[^\n]*말하지\s*말\s*것/); if (ip < 0) ip = t.search(/\n+(?:_🧠|💡)/); if (ip < 0) ip = t.length; t = t.slice(0, ip) + '\n**고객에게 알린 글을 못 찾은 불량** (앱이 옮김 — 알릴지는 영업과 정하세요)\n' + mv.join('\n') + '\n' + t.slice(ip); } } catch (e) { /* 옮기기는 덧붙임 */ } }
        t = String(t || '').replace(/[ \t]*⛔?\s*코드\s*판정[^\n.]{0,40}?(?:[.:]|(?=\n|$))[ \t]*/g, ' ').replace(/〔\s*(부탁받은 분|받는 분)?\s*:?\s*([^〕\n]*)〕/g, function (m0, a, b) { return '(' + (a ? a + ' ' : '') + b.trim() + ')'; })  .replace(/재시험을?\s*(했다는|수행했다는|진행했다는)\s*(말|글|기록)/g, '재시험을 하겠다는 $2').replace(/담당(자)?\s*[:：]?\s*직접(?=\s*([.,)·|\n]|$))/g, '담당 나');   // 재료의 꼬리표가 답에 새어 나왔다(2026-12-29 실측)
        // ✔ 앱에서 완료로 닫은 일을 남은 일로 적었다(2026-12-29 실측) → 그 줄에 표시를 붙인다
        if (/이관|뭐가\s*남|남은\s*(일|것|거)/.test(String(q).split(' — ')[0])) t = String(t || '').split('\n').map(function (l) { var G = l.match(/#G\d+/g), cs = (window.colIdx || {}).status; return G && /^\s*(\d+\.|[-*•])/.test(l) && !/끝난|완료/.test(l) && cs >= 0 && G.every(function (x) { return String(((window.globalData || [])[+x.slice(2)] || [])[cs] || '') === '완료'; }) ? l + ' — 앱에는 완료로 표시돼 있습니다. 끝났는지 확인하세요.' : l; }).join('\n');
        var ra9 = window._qaRfqAdd9; if (ra9 && ra9.x && Date.now() - ra9.at < 180000 && /고객이 급히 견적을 달라고 한 일이다/.test(q)) { window._qaRfqAdd9 = null; var ms8 = ra9.x.split('\n').filter(function (l) { var g = /#G\d+/.exec(l); return g && !new RegExp(g[0] + '(?!\\d)').test(t); }); if (ms8.length) { var ir9 = t.search(/\n+(?:_🧠|💡|---\s*\n🛠)/); if (ir9 < 0) ir9 = t.length; t = t.slice(0, ir9) + '\n\n**요청 뒤 늘어난 비용 이야기** (앱이 메일에서 덧붙임 — 견적에 더할지 확인하세요. 부품사가 우리에게 낸 값이니 고객에게 그대로 보내지 마세요)\n' + ms8.join('\n') + t.slice(ir9); } }
        t = window._qaLoneTo9(t).replace(/^(\s*\**)\s*첫\s*줄\s*[:：]\s*/, '$1'); if (/다만 한 달치다/.test(q)) t = window._qaMonTidy9(t); var pr9 = window._qaPre9; if (pr9 && Date.now() - pr9.at < 180000 && /아래에 다 있으니 도구로 더 찾지 마라/.test(q)) { window._qaPre9 = null; var pm9 = window._qaPreMiss9(t, pr9.L); if (pm9.length) { var ip8 = t.search(/\n+(?:_🧠|💡|---\s*\n🛠)/); if (ip8 < 0) ip8 = t.length; t = t.slice(0, ip8) + '\n\n**생산 전에 더 확인하실 것**\n' + pm9.join('\n') + t.slice(ip8); } }
        var bk9 = window._qaBackL9; if (bk9 && bk9.x && Date.now() - bk9.at < 180000 && /앱이 답 맨 앞에 이미 붙이는 목록/.test(q)) { window._qaBackL9 = null; t = bk9.x + '\n\n' + window._qaAwayTail9(t, bk9.x).trim(); }
        var tb9 = window._qaMatTbl9; if (tb9 && tb9.x && Date.now() - tb9.at < 180000 && /조립 전에 자재가 갖춰졌는지/.test(q)) { window._qaMatTbl9 = null; t = String(t || '').trim() + '\n\n---\n' + tb9.x; }
        // 📦 입고됐다는 메일을 재료로 줘도 세 번 다 빠뜨렸다(2026-12-29 실측) → 답에 그 번호가 없으면 코드가 덧붙인다
        if (String(q).indexOf('[왔다는 말이 든 메일') >= 0) { var ca9 = window._qaCameList9 || {}, mi9 = Date.now() - (ca9.at || 0) < 6e5 ? (ca9.L || []).filter(function (l) { var g = /#G\d+/.exec(l); return g && !new RegExp(g[0] + '(?!\\d)').test(t); }) : []; if (mi9.length) { var ip9 = t.search(/\n+(?:_🧠|💡|---\s*\n🛠)/); if (ip9 < 0) ip9 = t.length; t = t.slice(0, ip9) + '\n\n**입고됐다고 적힌 메일** (위 답에 빠져 앱이 덧붙임)\n' + mi9.slice(0, 4).map(function (l) { return l.slice(0, 260); }).join('\n') + t.slice(ip9); } }
        if (/^[^\n]*계획 기간은/.test(String(q || '')) && window._qaDueFill9) { t = window._qaPlanTidy9(t); var ms9 = window._qaLeadMiss9(t), ix9 = t.search(/\n+(?:_🧠|💡|---\s*\n🛠)/); if (ix9 < 0) ix9 = t.length; if (!/\[\[\s*마감표/.test(t)) t = t.slice(0, ix9) + '\n\n**프로젝트별 마감**\n[[마감표]]' + t.slice(ix9); else ix9 = t.search(/\n+(?:_🧠|💡|---\s*\n🛠)/); if (ms9.length) { var iy9 = t.search(/\n+(?:_🧠|💡|---\s*\n🛠)/); if (iy9 < 0) iy9 = t.length; t = t.slice(0, iy9) + '\n\n**위에 빠진 먼저 볼 것** (앱에 적힌 그대로)\n' + ms9.slice(0, 5).map(function (l) { var past = /이 날짜는 이미 지났다/.test(l); return l.replace(/ · 부탁: [\s\S]*$/, '').slice(0, 190) + (past ? ' — 날짜가 지났으니 왔는지 확인' : ''); }).join('\n') + t.slice(iy9); } return window._qaDueFill9(t); }
        /* 단종 품번이 물을 때마다 빠졌다 — 답에 없는 것은 코드가 이름이라도 적는다 */ if (/단종 통보가 온 부품이 지금 어디까지|자료를 달라고 한 메일을 앱이/.test(String(q || '')) && window._qaDeadL9 && Date.now() - window._qaDeadL9.at < 6e5) { var dm9 = window._qaDeadL9.L.filter(function (k) { return t.indexOf(k) < 0 && t.indexOf(k.split('-').pop()) < 0; }); if (dm9.length) { var dx9 = t.search(/\n+(?:_🧠|💡|---\s*\n🛠)/); if (dx9 < 0) dx9 = t.length; t = t.slice(0, dx9) + '\n\n메일에서 단종이라는 말 옆에 적혀 있지만 위에 없는 품번: ' + dm9.join(', ') + ' (대체품으로 적힌 것일 수도 있습니다)' + t.slice(dx9); } }
        if (/내 주간 업무 보고 초안이다/.test(String(q || '')) && window._qaOnceEnd9) t = window._qaOnceEnd9(t);
        if (/⟦바로답:_qaMinAsk9⟧|재료는 여기까지 다 읽었다|아래 재료만 보고 답한다/.test(String(q || '')) && !/(월간|주간)\s*(업무\s*)?보고/.test(String(q || '').split(' — ')[0])) return t;   // 재료 속 메일 제목의 '주간업무보고' 를 보고 요청으로 읽었다
        if (!/(월간|주간)\s*(업무\s*)?보고/.test(String(q || '')) || !/준비|써|작성|만들|초안/.test(q) || !window._qaStuck9 || /내 주간 업무 보고 초안이다/.test(q) /* 재료를 다 준 주간 보고 — 덧글이 본문보다 길었다 */) return t;
        try { var z = function (x) { return String(x || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, ''); }, h = z(t), L = (await window._qaStuck9(String(q).split(' — ')[0])).filter(function (x) { var n = z(x.n); return n && ((n.length < 6 && /^- \[카드/.test(x.s)) || h.indexOf(n.slice(0, 12)) < 0); });   // '신뢰성' 처럼 짧은 제목은 본문의 흔한 말과 구별이 안 돼 늘 붙인다
            var B = window._qaBigDone9 && /월간/.test(q) ? (await window._qaBigDone9(String(q).split(' — ')[0], 31)).filter(function (x) { if (x.w.some(function (w) { return /\d/.test(w) && w.length > 5 && h.indexOf(z(w)) >= 0; })) return false; return x.w.filter(function (w) { return h.indexOf(z(w)) >= 0; }).length < x.w.length * 0.45; }).slice(0, 5) : [];
            // ⚠️ 통관·보증·재작업·안 온 입고처럼 우리에게 불리한 일이 월간 보고에서 통째로 빠졌다(2026-12-29 실측) — 열린 프로젝트 것만 붙인다
            var K = []; if (window._qaLead9 && window._qaLeadMiss9 && (((await window._qaSourcesFor(String(q).split(' — ')[0])).srcs || [])[0] || {}).open) { await window._qaLead9(); K = window._qaLeadMiss9(t).filter(function (l) { return /#G\d/.test(l) && !/^- \[(막힌 일|결정|카드)/.test(l); }).slice(0, 9); }
            if (!L.length && !B.length && !K.length) return t;
            var i = t.search(/\n+(?:💡|---\s*\n🛠)/), a = (B.length ? '\n\n**이달에 끝난 일 가운데 위에 없는 것** (메일 분석에 적힌 그대로)\n' + B.map(function (x) { return x.s; }).join('\n') : '') + (L.length ? '\n\n**확인할 막힌 일·결정 대기** (앱에 적힌 그대로)\n' + L.slice(0, 8).map(function (x) { return x.s; }).join('\n') : '') + (K.length ? '\n\n**위에 빠진 위험·안 온 것** (메일 분석에 적힌 그대로)\n' + K.map(function (l) { return window._qaCutSent9 ? window._qaCutSent9(l, 260) : l.slice(0, 260); }).join('\n') : ''); return i < 0 ? t + a : t.slice(0, i) + a + t.slice(i); } catch (e) { return t; }
    };
    /** 질문에 적힌 간트 줄(#G)의 메일 뒤로 같은 제목으로 오간 메일(편지함) — 업무 이름이 아니라 원문 메일의 제목으로 찾는다 */
    window._qaRowAfter9 = async function (q) {
        if (/바로 앞의 두 답/.test(String(q || ''))) return '';   // 앞 답을 모아 쓰는 보고엔 줄 하나의 원문을 붙이지 않는다 — 그 메일의 상대를 받는 사람으로 읽었다(2026-12-28 실측)
        var m = /#G(\d+)/.exec(String(q || '')), row = m && (window.globalData || [])[+m[1]], mr = row && row._mailRaw; if (!mr || !mr.subject || !window._qaBoxLater9 || !window._qaBoxAfter8) return '';
        var L = window._qaBoxAfter8(await window._qaBoxLater9(Date.now() - 14 * 864e5), mr.subject, Date.parse(mr.date || '') || row._calcStartTs || 0), hd = '[#G' + m[1] + ' 의 원문 메일] 제목: ' + mr.subject + ' · 보낸 사람: ' + (mr.sender || '') + ' · 받는 사람: ' + (mr.to || '') + ' · ' + (mr.date || '') + '\n' + String(mr.body2000 || '').slice(0, 900);
        return hd + (L.length ? '\n[그 뒤 같은 제목으로 오간 메일 — 앞의 부탁을 취소하거나 바꿨으면 이것을 따른다]\n' + L.map(function (y) { return '- ' + new Date(y.t).toLocaleString('sv').slice(5, 16) + ' ' + y.w + ' → ' + String(y.to || '').slice(0, 120) + ': ' + String(y.c || '').slice(0, 400); }).join('\n') : '');
    };
    // 📏 [2026-12-28 실측] 결재 40건만 받고 "두 달 넘은 것은 없습니다" 라고 단정했다(실제 1건) → 상한만큼 꽉 차서 왔으면 더 있을 수 있다고 AI 에게 적어 준다
    window._qaCapNote9 = function (step) { var L = step && step.args && +step.args.limit, n = step && Array.isArray(step.rows) ? step.rows.length : 0; return L && n >= L ? '\n⚠️ 최근 ' + n + '건까지만 받았다(상한). 더 오래된 것이 있을 수 있으니 "없다" 고 하지 말고 "최근 ' + n + '건 안에는 없다" 고 하거나, 기간·검색어를 바꿔 한 번 더 찾아라.' : ''; };
    window._qaClaudeAgentLoop = function (question, opts) { return window._qaAgentLoop(question, Object.assign({}, opts, { provider: 'claude' })); };

    // ⚖️ "에이전트 비교: 질문" — 같은 질문을 Claude·Gemini 에이전트에 동시에, 결과를 나란히(사람이 부를 때만 — 두 쪽 다 호출이 나간다)
    // "에이전트 비교 pro sonnet: 질문" 처럼 모델 별명을 붙이면 그 비교에서만 그 모델(설정은 안 바꾼다)
    window.QA_AGENT_COMPARE = window.QA_AGENT_COMPARE || { re: /^\s*에이전트\s*비교((?:\s+[A-Za-z][\w.-]*)*)\s*[:：]\s*|^\s*에이전트\s*비교\s+/,
        alias: { pro: ['gemini', 'gemini-3.1-pro-preview'], flash: ['gemini', 'gemini-3.5-flash'], lite: ['gemini', 'gemini-3.5-flash-lite'],
                 haiku: ['claude', 'claude-haiku-5-5'], sonnet: ['claude', 'claude-sonnet-5-5'], opus: ['claude', 'claude-opus-5-5'] } };
    window._qaAgentCompare = async function (question, models) {
        models = models || {};
        var ids = ['claude', 'gemini'];
        var out = await Promise.all(ids.map(function (id) {
            var A = ADAPTERS[id];
            if (!A.hasKey()) return Promise.resolve({ id: id, err: '키 없음(AI 설정에 ' + A.label + ' 키를 넣어야 함)' });
            return window._qaAgentLoop(question, { provider: id, compare: true, model: models[id] }).then(function (r) { return { id: id, r: r }; }, function (e) { return { id: id, err: String(e && e.message || e).slice(0, 200), stat: window._qaAgentLast }; });
        }));
        var cell = function (o, f) { var s = o.r && o.r.stat; return s ? f(s) : '—'; };
        var rows = [['모델', function (s) { return s.model; }], ['판단 횟수', function (s) { return s.turns + '번'; }], ['조회 횟수', function (s) { return s.calls + '번'; }],
            ['걸린 시간', function (s) { return Math.round(s.ms / 1000) + '초'; }], ['입력 토큰', function (s) { return s.usage.in.toLocaleString() + (s.usage.cache ? ' (캐시 ' + s.usage.cache.toLocaleString() + ')' : ''); }],
            ['출력 토큰', function (s) { return s.usage.out.toLocaleString(); }]];
        var md = '⚖️ **에이전트 비교** — "' + question + '"\n\n| 항목 | ' + out.map(function (o) { return ADAPTERS[o.id].label; }).join(' | ') + ' |\n|---|' + out.map(function () { return '---'; }).join('|') + '|\n'
            + '| 결과 | ' + out.map(function (o) { return o.err ? '❌ ' + o.err.replace(/\|/g, '/').replace(/\s+/g, ' ') : '✅ 답함'; }).join(' | ') + ' |\n'
            + rows.map(function (rw) { return '| ' + rw[0] + ' | ' + out.map(function (o) { return cell(o, rw[1]); }).join(' | ') + ' |'; }).join('\n');
        out.forEach(function (o) { if (o.r) md += '\n\n---\n### ' + ADAPTERS[o.id].label + ' 답\n\n' + String(o.r.reply || '').replace(/\n\n_🧠 [^\n]*_$/, ''); });
        return md + '\n\n_도구 실행은 두 쪽 모두 앱의 같은 조회 함수(읽기 전용) · 실행 초안은 비교에선 대기로 남기지 않음_';
    };
    (function wrapSend() {
        var o = window.sendGanttQaMessage;
        if (typeof o !== 'function') { setTimeout(wrapSend, 1500); return; }
        if (o._agentCompare) return;
        var w = async function () {
            var inp = document.getElementById('gantt-qa-input'), q = inp ? inp.value.trim() : '';
            var re = window.QA_AGENT_COMPARE.re;
            if (!q || !re.test(q) || !q.replace(re, '').trim()) return o.apply(this, arguments);
            var mm = {}, al = window.QA_AGENT_COMPARE.alias || {};
            String((re.exec(q) || [])[1] || '').trim().split(/\s+/).forEach(function (k) { var a = al[k.toLowerCase()]; if (a) mm[a[0]] = a[1]; });
            var qq = q.replace(re, '').trim(), H = window._ganttQaHistory = window._ganttQaHistory || [];
            inp.value = ''; H.push({ role: 'user', text: q });
            var wait = { role: 'ai', text: '⚖️ Claude·Gemini 에이전트가 같은 질문을 동시에 처리하는 중... (1~2분)', route: { cls: 'project', local: true } };
            H.push(wait); if (window._renderGanttQaMessages) try { window._renderGanttQaMessages(); } catch (e) { }
            var md; try { md = await window._qaAgentCompare(qq, mm); } catch (e) { md = '⚖️ 비교 실패: ' + String(e && e.message || e); }
            wait.text = md; if (window._renderGanttQaMessages) try { window._renderGanttQaMessages(); } catch (e) { }
        };
        Object.keys(o).forEach(function (k) { w[k] = o[k]; });
        w._agentCompare = 1;
        window.sendGanttQaMessage = w;
    })();

    // 판단을 묻는 질문이면 바로 답하기(js/109)를 건너뛴다 — js/109 가 늦게 _qaFollowupResolve 를 다시 씌울 수 있어 주기적으로 확인
    // 🧩 [2026-12-23 사용자 지적 "난이도 있는 질문인데 처음 AI 개입이 없었음 — 난이도 판단 후 AI 개입 기준이 뭔지"]
    //    받은 메일 본문을 붙여 "적절한 답변 메일 부탁해" 라고 물었더니 본문 속 '달구 **책임**님' 이 '이슈 책임 구분' 코드 답에 걸렸다.
    //    코드 답(낱말 → 정해진 조회)은 짧은 한 줄 질문용이다. 아래처럼 '글을 읽고 판단해야 하는' 질문은 코드 답을 건너뛰고 AI(도구 루프·에이전트)로 —
    //    ① 여러 줄을 붙여 넣은 긴 글(메일·회의록 본문) ② 본문을 주고 답장·회신을 써 달라는 말 ③ 번호 매긴 물음이 둘 이상. 수치는 데이터.
    window.QA_HARD = window.QA_HARD || { minChars: 160, minLines: 3, reply: /(답변|답장|회신|reply)\s*(메일|글)?\s*\S{0,4}\s*(써|작성|부탁|초안|만들|해\s*줘|드려)/i, multiAsk: 2 };
    // 🌐 회사 밖 정보를 찾아야 하는 말 — 코드 답(부품 단가 조회 등)이 가로채지 않게 바로 에이전트로(web_search 도구). Claude 를 고르고 Tavily 키가 있을 때만
    window.QA_WEB = window.QA_WEB || {
        re: /(알아\s*봐|찾아\s*봐|조사해|검색해|웹에서|인터넷에서).{0,6}(줘|봐|주)?|(시장|가격)\s*(전망|동향|상황|이슈)|(규격|표준|인증|개정|판|edition|62368|60950|cispr|fcc|rohs|reach)\S*.{0,14}(언제부터|시행|의무|바뀌|최신|개정)|일반\s*(적인\s*)?기준/i,
        topic: /단종|eol|대체품|대체\s*(부품|패널|ic)|시장|전망|동향|규격|표준|인증|시행|의무|제조사|스펙|사양|기준|데이터\s*시트|datasheet|웹|인터넷|최신/i,
        not: /메일|간트|업무|일일|노트|jira|지라|회의|결재|주소록|재고|sap|bom|초안|써\s*줘/i
    };
    window._qaWebQ = function (q) {
        var W = window.QA_WEB, s = String(q || '');
        try { if (!window._qaClaudeAgentOn() || !localStorage.getItem('tavily_api_key')) return false; } catch (e) { return false; }
        return s.length < 200 && W.re.test(s) && W.topic.test(s) && !W.not.test(s);
    };
    window._qaHardQ = function (q) {
        var s = String(q || ''), H = window.QA_HARD, nl = (s.match(/\n/g) || []).length;
        if (s.length >= H.minChars && nl + 1 >= H.minLines) return 'pasted';
        if (nl >= 1 && s.length >= 80 && H.reply.test(s)) return 'reply';
        if ((s.match(/(^|\n)\s*\d{1,2}[.)]\s+\S/g) || []).length >= H.multiAsk && s.length >= 80) return 'multi';
        if (window._qaWebQ(s)) return 'web';
        return '';
    };
    window._qaClaudeAgentSynth = function (q) { var A9 = window.QA_CLAUDE_AGENT; if (A9.synthNot && A9.synthNot.test(String(q || '')) && String(q).length < 60) return false; return window._qaClaudeAgentOn() && (A9.synth.test(String(q || '')) || !!window._qaHardQ(q)); };
    function wrapResolve() {
        var f = window._qaFollowupResolve;
        if (typeof f !== 'function' || f._claudeSynth) return;
        var w = function (q) {
            if (window._qaClaudeAgentSynth(q)) { if (!(window._qaSynthRule9 ? window._qaSynthRule9(q) : window.QA_CLAUDE_AGENT.synthRule.test(q))) return null; var r9 = f.apply(this, arguments); return r9 && r9.agent ? r9 : null; }   // 따로 정한 지시가 있는 물음(달 계획)만 그 지시로
            var r = f.apply(this, arguments);
            // 🧠 코드 답 위에 Haiku 요약 — 판정(이름)은 그대로 두고 고른 답 함수를 감싼다(두 질문 나누기처럼 이름을 보는 곳이 있다)
            if (r && r.direct && typeof window[r.direct] === 'function' && !window[r.direct]._polish) {
                var fn = r.direct, orig = window[fn];
                var pw = async function (qq) {
                    window._qaPolishDepth = (window._qaPolishDepth || 0) + 1;
                    var t, j9 = Date.now(); try { t = await orig.apply(this, arguments); } finally { window._qaPolishDepth--; }
                    if (window._qaPolishDepth === 0 && typeof t === 'string' && window._qaJiraMissNote) t = window._qaJiraMissNote(t, j9);
                    if (window._qaPolishDepth === 0 && window._qaNotFound(qq, t)) { var rt = await window._qaRetryByAgent(qq, t); if (rt) return rt; }
                    return window._qaPolishDepth === 0 && (window._qaPolishOn() || (window._qaDeepFreeOn() && (window._qaDeepQ(qq) || (window._qaUserAsked && window._qaDeepQ(window._qaUserAsked.q))))) ? await window._qaPolishText(qq, t) : t;   // 맨 바깥 호출에서만(안에서 서로 부를 때는 안 붙인다)
                };
                Object.keys(orig).forEach(function (k) { pw[k] = orig[k]; }); pw._polish = 1; window[fn] = pw;
            }
            return r;
        };
        Object.keys(f).forEach(function (k) { w[k] = f[k]; });   // 붙은 표시(_planner 등) 그대로
        w._claudeSynth = 1;
        window._qaFollowupResolve = w;
    }
    wrapResolve(); setInterval(wrapResolve, 5000);

    // 🧠 [2026-12-22 사용자 결정 "코드 사실 + Haiku 한 줄 정리"] 코드 답은 정확하지만 표만 쏟아 '물은 것의 답' 이 없었다.
    //   Claude 를 고른 사람만 — 코드가 모은 답을 Haiku 에 넘겨 첫 줄에 답·근거 몇 줄을 쓰게 하고, 코드 답은 그 아래 그대로 붙인다.
    //   도구 목록 없이 결과만 넘겨 싸다(질문당 1~2원). 요약에 원문에 없는 숫자·번호(#G·이슈 키·6자리 코드·날짜)가 있으면 요약을 버린다(코드 검사).
    //   실패·짧은 답(이미 간결)·끄기 스위치면 코드 답만. 끄기: gantt_qa_polish_off=1, 수치는 QA_POLISH(데이터)
    window.QA_POLISH = window.QA_POLISH || { minChars: 260, maxInput: 12000, maxTokens: 1800, effort: 'low', skip: /^📮 \*\*(답하지 않은 고객 물음이|우리 답이 안 보이는 고객 물음)|^메일에 적힌 제품은 \d+개이고|^💲 \*\*.{1,70}의 단가는 앱에|^📧 \*\*(오늘|어제|그제)|^🧳 \*\*/ /* 번호로 고르는 목록 — 위에 요약을 붙이면 같은 말이 두 번 */ };
    window._qaPolishOn = function () {
        try { return window._qaClaudeAgentOn() === 'claude' && localStorage.getItem('gantt_qa_polish_off') !== '1'; } catch (e) { return false; }
    };
    // 요약의 숫자·번호가 원문에 그대로 있나 — 없는 것이 하나라도 있으면 false
    window._qaPolishGrounded = function (sum, src) {
        var S = String(src || '').replace(/,/g, ''), toks = String(sum || '').replace(/,/g, '').match(/#G\d+|[A-Z]{2,}-\d+|\b\d{6}\b|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}|\$?\d+(?:\.\d+)?/g) || [];
        return toks.filter(function (t) { return /\d{2,}|[#\/$.-]/.test(t); }).every(function (t) { return S.indexOf(t) >= 0 || S.indexOf(t.replace(/^\$/, '')) >= 0; });
    };
    // 🔬 [2026-12-27 사용자 요청 "API 를 써서 질 높은 프로젝트 답변"] 요약이 코드 답 한 장만 받아 얕았다 → 프로젝트의 상태·원인·위험을 묻는 말이면
    //    그 프로젝트의 근거 묶음(단계 일정·막힌 일·결정할 것·곧 마감·최근 메일의 핵심/할 일/문제)을 앱이 모아(AI 0회) 같이 넘긴다.
    //    근거에 없는 숫자·날짜·번호가 든 줄은 코드가 뺀다. 에이전트(도구 루프)로 가는 질문에도 같은 묶음을 먼저 준다. 끄기: gantt_qa_deep_off=1, 수치·어휘는 QA_DEEP(데이터)
    window.QA_DEEP = window.QA_DEEP || {
        re: /상황|현황|어떻게\s*(되|돼|됐|된)|어때|어떤\s*상태|왜|원인|이유|위험|리스크|문제|이슈|괜찮|걱정|급한|급해|브리핑|히스토리|경과|준비|막힌|막혀|불만|대책|해결|정리해|요약해|설명해|신경|챙겨야|줘야\s*할|해야\s*할|가능할까|될까|괜찮을까|맞출\s*수|요구\s*사항|핵심만|멈춰|결론|클레임|번질|누가\s*(해\s*줘야|해야|결정|정해|풀어)|줘야\s*해/,
        not: /몇\s*(통|건|개|대|명)|목록|리스트만|이메일|전화|연락처|코드\s*(뭐|알)|재고|단가|얼마|초안|써\s*줘|보내\s*줘|열어\s*줘|등록|알람/,
        maxProjects: 2, maxFamily: 8, mailDays: 60, mails: 36, topicMails: 14, tasks: 12, dueDays: 21, maxChars: 26000, maxTokens: 10000, effort: 'medium',
        // Claude 를 안 고른 사람(또는 Claude 가 실패했을 때)은 저장된 무료 키로 — 하루 한도가 작아 이 PC 에서 하루 이만큼만, 자료도 제공사 한도에 맞춰 줄인다
        free: { dailyMax: 15, chars: { gemini: 22000, groq: 9000, mistral: 14000 } }
    };
    window._qaDeepQ = function (q) {
        var D = window.QA_DEEP, s = String(q || '');
        try { if (localStorage.getItem('gantt_qa_deep_off') === '1') return false; } catch (e) { }
        return s.length < 400 && D.re.test(s) && !D.not.test(s);
    };
    // 그 질문의 프로젝트 근거 묶음(글). 프로젝트를 안 말했거나 너무 많으면 빈 글
    /** 불량이나 시험 이야기를 물으면 제목이 다른 새 소식도 재료 끝에 붙인다(js/109 _qaSideNews9) */
    // 🔗 '거기서 우리가 답 안 한 거 있어?' 가 모든 프로젝트로 넓어졌다(2026-12-30 실측) → 제 이름이 없는 짧은 이어 묻기는 앞 물음의 제품을 잇는다
    window._qaCarry9 = async function (q, H) {
        var s = String(q || '').trim(); if (s.length > 40 || !window._qaProjMentioned || /우리\s*팀|전체|모든|열린\s*프로젝트|오늘|이번\s*주|내\s*(일|할|결재)/.test(s) || !/^(그럼|그러면|거기|그거|그건|그게|그걸|그\s|그쪽|그다음|이거|이건|언제|누가|누구|왜|얼마|아직|늦어|답)|거기서/.test(s)) return '';
        var N = function (x) { return window._qaNorm ? window._qaNorm(x) : x; }, m = await window._qaProjMentioned(N(s)); if (m && m.entries && m.entries.length) return '';
        var U = (H || []).filter(function (x) { return x && x.role === 'user' && String(x.text || '').trim() !== s; }).slice(-4).reverse();
        for (var i = 0; i < U.length; i++) { var t = N(String(U[i].text || '').slice(0, 120)), p = await window._qaProjMentioned(t); if (p && p.entries && p.entries.length && p.entries.length <= 4) return t; if (t.length > 40) return ''; }
        return '';
    };
    /** 🧪 의뢰서의 결재 상태 — 간트 줄의 '진행' 을 보고 끝난 결재를 '결재 중' 이라 했다(2026-12-30 실측). 결재함에서 읽기만 */
    var AR9 = null; window._qaApvReq9 = async function (names) {
        try {
            if (!AR9 || Date.now() - AR9.at > 6e5) { var J = await Promise.all(['신뢰성', '시험', '의뢰서'].map(function (k) { return Promise.race([fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&duration=12&searchtype=title&limit=100&keyword=' + encodeURIComponent(k)).then(function (r) { return r.json(); }).catch(function () { return null; }), new Promise(function (z) { setTimeout(function () { z(null); }, 6000); })]); })), M = {}; J.forEach(function (j) { ((j && j.docs) || []).forEach(function (d) { M[d.id] = d; }); }); if (!Object.keys(M).length) return ''; AR9 = { at: Date.now(), L: Object.keys(M).map(function (k) { return M[k]; }) }; }
            var W = {}; (names || []).forEach(function (n) { (String(n).match(/[A-Za-z]{5,}/g) || []).forEach(function (w) { W[w.toLowerCase()] = 1; }); }); W = Object.keys(W).filter(function (w) { return !/^(upright|landscape|curved|button|display|console|content|developers|lower|upper)$/.test(w); }); if (!W.length) return '';
            var L = AR9.L.filter(function (d) { var t = String(d.title).toLowerCase(); return /시험|의뢰서/.test(t) && W.some(function (w) { return t.indexOf(w) >= 0; }) && Date.now() - +new Date(String(d.draftedAt || '').replace(' ', 'T')) < 150 * 864e5; }).sort(function (a, b) { return String(b.draftedAt).localeCompare(String(a.draftedAt)); }).slice(0, 14); if (!L.length) return '';
            return '\n[시험·의뢰 문서의 결재 상태 — 결재함에서 방금 읽음. 간트 줄의 상태보다 이것이 맞다. "완료" 는 **의뢰 결재가 끝났다**는 뜻이지 시험이 끝났다는 뜻이 아니다. 다만 "시험 결과 보고서" 라고 표시된 것이 완료면 **그 시험은 끝난 것**이고, 간트의 시험 기간은 계획일 뿐이다. 그 밖의 시험 결과는 메일과 성적서로 따로 말하라]\n' + L.map(function (d) { return '- ' + String(d.draftedAt || '').slice(0, 10) + ' ' + (d.docNum || '문서 ' + d.id) + ' ' + String(d.title).slice(0, 90) + (/결과\s*보고/.test(d.formName || '') ? ' **[시험 결과 보고서]**' : '') + ' — ' + (d.status || '상태 모름') + (/진행/.test(d.status || '') ? '(지금 차례: ' + ([].concat(d.currentUsers || []).map(function (u) { return u && u.name || u; }).filter(function (u) { return typeof u === 'string'; }).join(', ') || '모름') + ')' : ''); }).join('\n');
        } catch (e) { return ''; }
    };
    window._qaDeepPack = async function (q) {
        q = window._qaNorm ? window._qaNorm(q) : q; window._qaLoopQuestion = { q: String(q).split(' — ')[0], at: Date.now() };
        // ⏱ 앱을 막 켠 뒤엔 재료 셋(할 일 목록·설계변경·프로젝트 자료)을 차례로 기다려 34초였다(2027-01-01 실측) → 한꺼번에 시작해 두고 아래에서 받는다. 재료는 그대로다
        var q19 = String(q).split(' — ')[0], pre9 = {}; try { var mz9 = await window._qaProjMentioned(q); if (mz9 && mz9.entries && mz9.entries.length && mz9.entries.length <= 4) { if (/회의|꼭\s*(볼|챙|해야)|준비|이번\s*주|다음\s*주|상황|현황|요약|걱정|위험|급한/.test(q19) && window._pmAgent && window._pmAgent.todo) { pre9.td = Promise.resolve(window._pmAgent.todo()); pre9.td.catch(function () {}); } if (/상황|현황|요약|걱정|위험|양산|남았|남은|설계\s*변경|\bECO\b/i.test(q19) && window._qaEcoState9) { pre9.ec = Promise.resolve(window._qaEcoState9(q19)); pre9.ec.catch(function () {}); } if (/포장/.test(q19) && window._qaPackChg9) { pre9.pk = Promise.resolve(window._qaPackChg9(q19)); pre9.pk.catch(function () {}); } } } catch (e) { /* 아래에서 예전처럼 */ }
        var t = await window._qaDeepPack0(q), t00 = t; var n9 = (t.match(/■ 프로젝트 (.+?) — 고객/g) || []).map(function (x) { return x.replace(/^■ 프로젝트 | — 고객$/g, ''); });
        try { var me9 = await window._qaProjMentioned(q); if (me9 && me9.entries && me9.entries.length > n9.length && me9.entries.length <= 12) n9 = me9.entries.map(function (e) { return String(e.file_name || '').replace(/\.json$/i, ''); }); } catch (e) { /* 읽은 프로젝트만 */ }
        // 물은 낱말이 업무 이름에 없으면 재료를 통째로 비웠다(2026-12-30 실측) → 프로젝트를 말했으면 마지막 글이라도 준다
        if (!t00) t = n9.length && n9.length <= 12 ? '읽은 프로젝트: ' + n9.join(', ') : '';
        if (window._qaEndNews9 && n9.length && n9.length <= 12 /* 고객 이름으로 물으면 넷을 넘는다 */) { try { t += await Promise.race([window._qaEndNews9(String(q).split(' — ')[0], n9), new Promise(function (z) { setTimeout(function () { z(''); }, 9000); })]); } catch (e) { /* 원래 재료만 */ } }
        if (n9.length && n9.length <= 4 && /시험|신뢰성|의뢰서|인증|성적서/.test(String(q).split(' — ')[0])) t += await window._qaApvReq9(n9);
        // 📅 생산 일정은 업무 보관함 카드에만 있어 회의 준비 답에 조립과 생산 날짜가 없었다(2026-12-30 실측) → 할 일 목록에서 이 제품의 날짜를 붙인다
        if (n9.length && n9.length <= 4 && /회의|꼭\s*(볼|챙|해야)|준비|이번\s*주|다음\s*주|상황|현황|요약|걱정|위험|급한/.test(String(q).split(' — ')[0]) && window._pmAgent && window._pmAgent.todo) { try { var td9 = await Promise.race([pre9.td || window._pmAgent.todo(), new Promise(function (z) { setTimeout(function () { z(null); }, 14000); })]), tl9 = ((td9 && td9.items) || []).filter(function (x) { return /^(plan|ship|apv)$/.test(x.kind) && n9.indexOf(x.f) >= 0; }).sort(function (a, b) { return (a.due || 9e15) - (b.due || 9e15); }); if (tl9.length) t = '[이 제품의 가장 가까운 날짜 — 조립, 생산, 출하, 결재. 앱이 정한 순서다. 회의 준비나 꼭 볼 것을 물으면 이것이 첫째다. 상황 요약이면 7일 안의 생산과 조립 날짜를 앞쪽에 반드시 적어라]\n' + tl9.slice(0, 7).map(function (x) { return x.line; }).join('\n') + '\n\n' + t; } catch (e) { /* 날짜 없이 */ } }
        // 🙋 상대가 다시 요청해 내가 답할 차례인 것을 "회신을 기다리는 중" 이라고 거꾸로 적었다(2027-01-01 원문 대조) → 내가 답할 줄을 재료로 준다
        if (n9.length && n9.length <= 4 && window._pmAgent && window._pmAgent.oweOf && /상황|현황|요약|걱정|위험|급한/.test(String(q).split(' — ')[0])) { try { var ow9 = await Promise.race([Promise.all(n9.map(function (n) { return window._pmAgent.oweOf(n); })), new Promise(function (z) { setTimeout(function () { z(null); }, 12000); })]), oL9 = []; (ow9 || []).forEach(function (L) { (Array.isArray(L) ? L : []).forEach(function (o) { var x = typeof o === 'string' ? o : o.line || o.short || [o.who, o.when, o.what].filter(Boolean).join(' · '); if (x && o.my && o.my.s) x = String(x).slice(0, 170) + ' (내가 앞서 ' + (new Date(o.my.t).getMonth() + 1) + '/' + new Date(o.my.t).getDate() + ' 에 쓴 말: ' + String(o.my.s).slice(0, 110) + ')'; if (x && oL9.indexOf(x) < 0) oL9.push(x); }); }); if (oL9.length) t += '\n\n[내가 답할 차례인 것 — 상대가 물었거나 부탁했고 내 답이 안 보인다. 여기 있는 것을 "상대의 회신을 기다린다" 고 적지 마라. 요약의 앞쪽에 넣어라]\n' + oL9.slice(0, 6).map(function (x) { return '- ' + String(x).replace(/^- /, '').slice(0, 320); }).join('\n') + '\n'; } catch (e) { /* 이 줄 없이 */ } }
        if (n9.length && n9.length <= 4 && window._qaEcoState9 && /상황|현황|요약|걱정|위험|양산|남았|남은|설계\s*변경|\bECO\b/i.test(String(q).split(' — ')[0])) { try { t += await Promise.race([pre9.ec || window._qaEcoState9(q19), new Promise(function (z) { setTimeout(function () { z(''); }, 12000); })]); } catch (e) { /* 설계변경 없이 */ } }
        if (pre9.pk) { try { t += await Promise.race([pre9.pk, new Promise(function (z) { setTimeout(function () { z(''); }, 12000); })]); } catch (e) { /* 포장 표 없이 */ } }
        if (!t00) return /\n\[/.test(t) ? t : '';
        if (!window._qaSideNews9 || !/문제|불량|이슈|현상|시험|신뢰성|갈림|깨|잔사|빛샘|떨림|깜박|변색|파손|들뜸|소음/.test(String(q || ''))) return t;
        var n = (t.match(/■ 프로젝트 (.+?) — 고객/g) || []).map(function (x) { return x.replace(/^■ 프로젝트 | — 고객$/g, ''); }); if (!n.length || n.length > 3) return t;
        try { t += await Promise.race([window._qaSideNews9(String(q).split(' — ')[0], n), new Promise(function (z) { setTimeout(function () { z(''); }, 9000); })]); } catch (e) { /* 원래 재료만 */ } return t;
    };
    /** 🧹 다른 고객 일로 보이는 메일 줄기 — 제목만으로는 못 거르고 줄기 전체를 봐야 걸린다. 우리 말이 한 번도 없고 다른 고객 이름이 든 메일이 60% 이상일 때만. 답에서만 빼고 자리는 안 옮긴다. 고객·제품 이름은 여기 적지 않고 프로젝트 목록에서 읽는다 */
    window.QA_FOREIGN9 = window.QA_FOREIGN9 || { on: true, min: 0.6, cover: 0.75 /* 제 말이 이만큼 나오는 프로젝트에서만 — 아니면 제 메일까지 빠진다 */, thread: 3, common: /^(led|lcd|oled|display|monitor|content|developers?|curved|flat|upright|dual|main|upper|button|touch|panel|topper|new|the|and|for)$/ };
    window._qaForeignW9 = function (t) { return String(t || '').toLowerCase().split(/[^a-z0-9.-]+/).filter(function (w, i, z) { return (/^[a-z][a-z0-9.-]{2,}$/.test(w) || /^\d{6,7}$/.test(w)) && !window.QA_FOREIGN9.common.test(w) && z.indexOf(w) === i; }); };
    window._qaForeign9 = function (rows, own, others) {
        var F = window.QA_FOREIGN9, T = {}, out = [], n = 0, h = 0, rx = function (w) { return new RegExp('(^|[^a-z0-9])' + w.replace(/[^a-z0-9]/g, '\\$&') + (/^[a-z]{5,}$/.test(w) ? '' : '([^a-z0-9]|$)'), 'i'); }, any = function (L, x) { return L.some(function (w) { return w.test(x); }); };
        var O = own.map(rx), X = others.filter(function (w) { return own.indexOf(w) < 0; }).map(rx); if (!O.length || !X.length) return out;
        rows.forEach(function (r) { var m = Array.isArray(r) && r._mailRaw; if (!m || m.approval || !m.subject) return; var k = String(m.subject).replace(/^(\s*(re|fw|fwd|回复|답장|전달)\s*\d*\s*[:：])+/i, '').replace(/\s+/g, '').toLowerCase(), x = [m.subject, m.sender, m.to, m.cc, m.body2000].join(' '), o = any(O, x); n++; if (o) h++; (T[k] = T[k] || []).push({ r: r, x: x, o: o, s: String(m.subject) }); });
        if (!n || h / n < F.cover) return out;
        Object.keys(T).forEach(function (k) { var L = T[k]; if (L.some(function (z) { return z.o; })) return; if (L.length < F.thread && !any(X, L[0].s)) return; if (L.filter(function (z) { return any(X, z.x); }).length >= F.min * L.length) L.forEach(function (z) { out.push(z.r); }); });
        return out;
    };
    window._qaForeignOf9 = async function (S) {
        try {
            if (!window.QA_FOREIGN9.on || /개발업무/.test(String(S.file || S.label || ''))) return []; var a = await window._qaSourcesFor('모든 프로젝트 업무'), A = (a && a.srcs) || [], by = {};
            var W = function (x) { var m = x.meta || {}; return window._qaForeignW9([x.file, m.고객사, m.고객모델명, m.모델명, m.프로젝트코드, m.KTKPN, m.KTK모델명].concat((m.models || []).map(function (y) { return y ? [y.고객모델명, y.KTKPN, y.KTK모델명, y.프로젝트코드].join(' ') : ''; })).join(' ')); };
            var cu = function (x) { var f = String(x.file || '').split(/[_\s]/)[0].toLowerCase(); return /^[a-z]{3,}$/.test(f) && f !== 'kortek' ? f : ''; }, C = A.map(cu).filter(function (c, i, z) { return c && z.indexOf(c) === i; }), own = W(S), mine = C.filter(function (c) { return own.indexOf(c) >= 0; }); if (!mine.length) return [];
            A.forEach(function (x) { var c = cu(x); if (!c) return; W(x).forEach(function (w) { by[w] = by[w] || {}; by[w][c] = 1; if (mine.indexOf(c) >= 0 && own.indexOf(w) < 0) own.push(w); }); });
            own = own.filter(function (w) { return mine.indexOf(w) >= 0 || !Object.keys(by[w] || {}).some(function (c) { return mine.indexOf(c) < 0; }); });   // 다른 고객 제품 이름에도 나오는 말은 흔한 말
            var oth = C.concat(Object.keys(by).filter(function (w) { return /^[a-z]{5,}$/.test(w) && Object.keys(by[w]).length === 1; })).filter(function (w, i, z) { return z.indexOf(w) === i && mine.indexOf(w) < 0 && own.indexOf(w) < 0; });
            return window._qaForeign9(S.gd || [], own, oth);
        } catch (e) { return []; }
    };
    window._qaDeepPack0 = async function (q) {
        var D = window.QA_DEEP; if (!window._qaProjMentioned || !window._qaSourcesFor || !window._mailContentParse) return '';
        var men = await window._qaProjMentioned(q); if (!men || !men.entries || !men.entries.length || men.entries.length > D.maxFamily) return '';
        var g = await window._qaSourcesFor(q), SS = (g && g.srcs || []).filter(function (x) { return x && x.gd && x.ci; }); if (!SS.length) return '';
        SS = await Promise.all(SS.map(async function (x) { var fx = await window._qaForeignOf9(x); return fx.length ? Object.assign({}, x, { gd: x.gd.map(function (r) { return fx.indexOf(r) >= 0 ? null : r; }) }) : x; }));   // 줄 번호(#G)가 밀리지 않게 자리는 남긴다
        var day = 864e5, p2 = function (n) { return (n < 10 ? '0' : '') + n; }, d0 = new Date(), today = d0.getFullYear() + '-' + p2(d0.getMonth() + 1) + '-' + p2(d0.getDate()), now = Date.now();
        var one = function (v, n) { v = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n) + '…' : v; };
        var stemAll = SS.map(function (x) { return String((x.file || '') + ' ' + (x.label || '')); }).join(' ').toLowerCase(), wordsOf = function (stem) {
            return (String(q).match(/[A-Za-z][A-Za-z0-9\-]{1,}|[가-힣]{2,}/g) || []).map(function (w) { return w.toLowerCase().replace(/(에서|으로|이랑|은|는|이|가|을|를|의|도)$/, ''); })
                .filter(function (w) { return w.length >= 2 && stem.indexOf(w) < 0 && !D.re.test(w) && !/^(지금|요즘|최근|이번|지난|다음|프로젝트|업무|알려|보여|있어|있나|뭐야|제일|가장|우리|고객|어떻게|어떤|되고|돼가|됐|없을|사용자|적은)/.test(w); }); };
        var words = wordsOf(stemAll), names0 = function (L) { return L.map(function (x) { return String(x.file || x.label || '').replace(/\.json$/i, ''); }).join(', '); };
        // "COSMIC 사출 패임" 처럼 이름 하나에 프로젝트가 여럿이면, 물은 말이 많이 나온 프로젝트만 고른다(못 고르면 묶음을 안 만든다)
        if (SS.length > D.maxProjects) {
            // "ZITRO 고객이 요즘 제일 불만인 게" 처럼 고객만 말했으면 최근 메일이 많은 프로젝트를 읽는다(읽은 곳을 자료 맨 위에 적는다)
            if (!words.length) SS.forEach(function (x) { x._dh = x.gd.filter(function (r) { return r && r._mailRaw && now - +new Date(String(r._mailRaw.date || '').replace(' ', 'T')) < 30 * day; }).length; });
            else SS.forEach(function (x) { x._dh = 0; x.gd.forEach(function (r) { if (!Array.isArray(r)) return; var t = (String(r._origT4 || r._origT3 || r._origT2 || r._origT1 || '') + ' ' + (x.ci.content >= 0 ? r[x.ci.content] || '' : '')).toLowerCase(); if (words.every(function (w) { return t.indexOf(w) >= 0; })) x._dh++; }); });
            SS = SS.filter(function (x) { return x._dh > 0; }).sort(function (a, b) { return b._dh - a._dh; }); if (!SS.length) return '';
            if (words.length && SS.length > 1 && SS[0]._dh >= SS[1]._dh * 3) SS = SS.slice(0, 1);
            SS = SS.slice(0, D.maxProjects);
        }
        var out = [(men.entries.length > SS.length ? '(이름이 맞는 프로젝트 ' + men.entries.length + '개 중 ' + names0(SS) + ' 만 읽은 자료다 — 답에 그렇게 밝혀라)\n' : '') + '오늘: ' + today + '(' + '일월화수목금토'[d0.getDay()] + ')'], names = SS.map(function (x) { return String(x.file || x.label || '').replace(/\.json$/i, ''); });
        for (var i = 0; i < SS.length; i++) {
            var S = SS[i], c = S.ci, m = S.meta || {}, L = [], M = [], later9 = window._qaLaterNews ? window._qaLaterNews(S.gd, c, S.open) : function () { return ''; };
            out.push('\n■ 프로젝트 ' + names[i] + ' — 고객 ' + one(m.고객사, 40) + ' · PM ' + one(m.프로젝트담당자, 30) + (m.인치 ? ' · ' + m.인치 + '"' : ''));
            // 단계는 이미 있는 답 함수의 글을 빌린다(두 벌 금지)
            for (var fi = 0; fi < 2; fi++) { var fn = window[['_qaStageNow', '_qaNextStage'][fi]]; if (typeof fn === 'function') { try { window._qaPolishDepth = (window._qaPolishDepth || 0) + 1; var t = await fn(names[i]); if (t) out.push(one(String(t).replace(/_\([\s\S]*$/, ''), 900)); } catch (e) { } finally { window._qaPolishDepth--; } } }
            S.gd.forEach(function (r, ri) {
                if (!Array.isArray(r) || r._level === undefined) return;
                var nx = S.gd[ri + 1]; if (nx && typeof nx._level === 'number' && nx._level > r._level) return;
                var nm = one([r._origT4, r._origT3, r._origT2, r._origT1].filter(function (x) { return x && String(x).trim(); })[0] || r[c.wbs], 80).replace(/\s*＊AI📧\s*$/, '');
                var ct = c.content >= 0 ? String(r[c.content] || '') : '', P = window._mailContentParse(ct), st = c.status >= 0 ? String(r[c.status] || '') : '';
                var o = { nm: nm, st: { '진행': '할 일', '완료': '한 일', '지연': '막힌 일', '보류': '막힌 일', '대기': '결정·요청' }[st] || st, s: String(r[c.start] || '').slice(0, 10), e: String(r[c.plan] || '').slice(0, 10), P: P, n: S.open ? '#G' + ri : '', r: r };
                if (P.isMail) { o.at = String((r._mailRaw && r._mailRaw.date) || r[c.start] || '').slice(0, 16); o.sj = r._mailRaw && r._mailRaw.subject || ''; o.hit = words.filter(function (w) { return (nm + ' ' + ct).toLowerCase().indexOf(w) >= 0; }).length; M.push(o); } else L.push(o);
            });
            var line = function (o) { return '- ' + [o.nm, o.st, o.s + (o.e && o.e !== o.s ? '~' + o.e : '')].filter(Boolean).join(' · '); };
            var stuck = L.concat(M).filter(function (o) { return o.st === '막힌 일' || o.st === '결정·요청'; }).slice(-D.tasks);
            if (stuck.length) out.push('[막힌 일·결정할 것]\n' + stuck.map(function (o) { return (o.P.isMail ? '- ' + [o.nm, o.st, '메일 ' + o.at.slice(0, 10) + (o.P.from ? ' ' + one(o.P.from, 20) + '→' + one(o.P.to, 20) : '')].join(' · ') + (o.P.core ? ' — ' + one(o.P.core, 160) : '') : line(o)) + (o.P.issue ? ' — 문제: ' + one(o.P.issue, 160) : '') + (o.P.isMail && later9(o.r) ? ' ▶ ' + one(later9(o.r), 260) : ''); }).join('\n'));
            var due = L.filter(function (o) { var t = +new Date(o.e || o.s); return o.st !== '한 일' && t >= now - 14 * day && t <= now + D.dueDays * day; }).sort(function (a, b) { return a.e < b.e ? -1 : 1; }).slice(0, D.tasks);
            if (due.length) out.push('[계획 업무 — 최근 2주 지난 것과 앞으로 ' + D.dueDays + '일]\n' + due.map(line).join('\n'));
            if (!i && window._qaCommon9) { try { var cm9 = await window._qaCommon9(); } catch (e) { cm9 = null; } }
            if (cm9) { var M9 = M.filter(function (o) { return !cm9(o.r._mailRaw); }); if (M9.length >= 3) M = M9; else if (M9.length < M.length) { out.push('(이 프로젝트만의 메일은 ' + M9.length + '통이고, 아래 나머지 ' + (M.length - M9.length) + '통은 여러 제품이 함께 받은 메일이다. 함께 받은 메일의 기한과 약속을 이 제품의 일로 적지 마라)'); } }   // 여러 제품이 함께 받은 메일은 뺀다
            M.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
            var pick = M.filter(function (o) { return o.hit; }).sort(function (a, b) { return b.hit - a.hit || (a.at < b.at ? 1 : -1); }).slice(0, D.topicMails);
            M.forEach(function (o) { if (pick.length < D.mails / SS.length && pick.indexOf(o) < 0 && now - +new Date(o.at.replace(' ', 'T')) < D.mailDays * day) pick.push(o); });
            pick.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
            if (pick.length) out.push('[메일 업무 — 최신순. ▶ 뒤는 같은 메일 줄기에서 나중에 온 소식이니, 그것으로 풀렸으면 지금 문제로 꼽지 마라. 앞의 날짜는 메일 받은 날이지 기한이 아니다. 기한은 글에 "…까지" 라고 적힌 것만 쓰고, 품명이 비슷해도 수량이 다른 요청은 서로 다른 일로 적어라]\n' + pick.map(function (o) { return '- ' + o.at + ' ' + o.nm + (o.P.from ? ' (' + one(o.P.from, 20) + '→' + one(o.P.to, 20) + ')' : '') + ' [' + o.st + ']: ' + one(o.P.core, 300) + (o.P.todo ? ' / 할 일: ' + one(o.P.todo, 160) : '') + (o.P.issue ? ' / 문제: ' + one(o.P.issue, 140) + (later9(o.r) ? ' ▶ ' + one(later9(o.r), 260) : '') : ''); }).join('\n'));
        }
        return out.join('\n').slice(0, D.maxChars);
    };
    // 🌐 [2026-12-28 실측] "반복해서 나오는 문제를 나눠줘" 처럼 프로젝트를 안 적은 판단 질문에 AI 가 열린 프로젝트만 보거나, 여러 프로젝트에 걸친 부품 문제를 놓쳤다
    //    → 진행 중 프로젝트 전부의 메일에서 문제·결정 이야기를 앱이 먼저 모아(AI 0회) 같이 준다. 같은 메일이 여러 프로젝트에 있으면 한 줄로 묶고 프로젝트를 나란히 적는다. 수치·낱말은 QA_TEAM_PACK(데이터)
    window.QA_TEAM_PACK = window.QA_TEAM_PACK || {
        re: /문제|불량|이슈|늦|지연|밀리|부품|자재|업체|협력사|공급사|고객|시험|인증|샘플|설계|기구|회로|펌웨어|원인|반복|되풀이|위험|리스크|프로젝트|재작업|품질|비용|단가|원가|양산|출하|납기|생산|공장|교훈|배운|막힌|막히|결정|개선|실수|승인|도면|사양|같은\s*일|중복|겹치|겹쳐|두\s*사람|담당|놓치|놓친|빠뜨|빠진|엇갈|오해|소통|약속|몰리|몰려|바쁘|바빠|야근|역할|일하는\s*방식|습관|바꾼다면|효율|그만\s*(둬|두|해도)|부탁해\s*(놓|둔|두)|잊어|잊은|까먹|확인만|실망|불만|서운|미안|사과|구두|말로만|빠지면|없으면\s*\S*\s*(멈|안)|멈추|혼자|미루|떠넘|책임|서로\s*다른|내부\s*말|하고\s*있는\s*(일|거|것)|연휴/,
        // 낱말이 안 맞아도 이렇게 물으면 우리 일 전체를 묻는 말이다
        wide: /(거|것|일|건|곳|데|사람|팀|경우|제품|모델|업체|재고)\s*(이|가|은|는|들)?\s*(뭐\s*)?(있어|있나|있니|있는지|있을까|있었(어|나|니|을까|지))|(뭐|뭘|어디|누구|누가|왜|언제|어떻게|무엇)[^?]{0,20}(야|까|지|어|해|나|돼|냐)\s*[?？]?\s*$/,
        rankQ: /잘\s*(되|돼|나가|굴러)|순조|분위기|나빠|좋아(진|지)|위험|사람을?\s*(더|붙)|인력|일손|(어느|어떤|무슨)\s*프로젝트|프로젝트\s*(중|가운데)|제일|가장/, personQ: /사람을?\s*(더|붙)|인력|일손|한\s*사람|혼자|빠지면|없으면|부재|몰리|몰려|바쁘|담당|역할|누가|누구/, teamQ: /두\s*팀|팀\s*(끼리|사이|간)|부서|미루|떠넘|책임/,
        not: /연차|휴가|근태|회의실|결재|공지|게시판|사용법|어디서\s*(눌|하|해)|번역|영어로|일어로|초안|답장|써\s*줘|보내\s*줘|재고(?![^?]{0,16}(남|쌓|처리|많|부담|소진|묶))|비밀번호|설정|앱\s*(에서|기능)|(^|[^가-힣])이\s*메일|안녕|날씨|점심|전화\s*번호|연락처|주소록|몇\s*시|회의\s*(뭐|언제|있)|출장|교육|근무|퇴근|너는|네가|뭐\s*할\s*수\s*있/,
        here: /(이|우리|지금|현재|열린|해당)\s*프로젝트(?!\s*(중|들|전체|모두|가운데))|#G\d|\b[A-Z]{2,}-\d+\b|(^|\D)\d{6}(\D|$)|^\s*(그|이|저)(거|것|건|중|게|럼)?[\s,]|방금|아까|위에|여기/,
        trouble: /문제|불량|지연|불가|부족|단종|EOL|실패|fail|\bNG\b|미달|오류|누락|파손|클레임|보류|중단|홀딩|재작업|우려|늦|이슈/i,
        tellQ: /(고객|거래처|업체|협력사|상대)[^.?]{0,20}(불안|걱정|궁금|알리|알려|안\s*알|통보|보고|공유|말해|숨기|전달|모르)/,
        partQ: /부품|자재|단종|공용|같이\s*쓰|재고\s*부족/, partBad: /입고[^.]{0,12}지연|납기[^.]{0,8}(지연|불가)|부족|단종|EOL|재고[^.]{0,6}없|대체\s*불가|확보[^.]{0,8}(불|어려)|shortage/i,
        loopQ: /결론\s*(이|도)?\s*(없|안)|메일만|오가|오고\s*가|핑퐁|돌고\s*도|제자리|질질|흐지부지/, repeatQ: /반복|되풀이|자주|또\s*나|계속\s*나|많이\s*나|공통|비슷한\s*(문제|불량)|교훈|배운|패턴|일하는\s*방식|바꾼다면/, stageQ: /일정|양산|단계|먼저|우선|위험|리스크|준비|바쁘|바빠|몰리|겹치|반기/,
        custQ: /고객[^?]{0,14}(상대|연락|메일|응대|대응|소통|이야기)[^?]{0,16}(누구|누가|사람)|(누구|누가)[^?]{0,16}고객/,
        lateQ: /늦|지연|납기|밀리|밀린|일정[^?]{0,12}(지키|지켜|밀|흔들)|약속[^?]{0,8}(지키|지켜)/, late: /(입고|납기|납품|출하|출고|도착|발송|입항|제작|일정|생산|승인|회신)[^.]{0,34}(지연|연기|늦어|늦춰|밀[려리렸]|순연|미뤄|불가)|(지연|연기|순연)[^.]{0,20}(입고|납품|출하|도착|발송|안내|사유)|\d{1,2}\/\d{1,2}[^.]{0,30}(연기|변경됨|조정)/,
        drawQ: /도면[^?]{0,14}(바뀌|바꾸|변경|수정|고쳐|고치|개정)|(자주|많이)[^?]{0,8}(바뀌|변경)/, draw: /도면[^.]{0,24}(변경|수정|개정|업데이트|재배포)|(변경|수정|개정|업데이트)(된|한)?\s*[^.]{0,10}도면/,
        moneyQ: /돈|원가|비용|단가|견적|금액|정산|가격|금형비|개발비/, money: /견적|단가|비용|금형비|개발비|원가|재료비|판가|NRE|네고|Nego|\$\s?\d|\d\s*만\s*원|USD|quotation|\bquote\b/i,
        flipQ: /뒤집|번복|바뀐|바뀌었|정했다가|달라진\s*(결정|일정|방침)|다시\s*정|말이\s*바뀌/, flip: /(기존|당초|원래|애초|앞서)[^.]{2,70}(에서|이었|였으나|였는데|대신|변경|→)|\S+에서\s*[^.\s]+(\s[^.\s]+){0,3}(으로|로)\s*(변경|바뀌|전환|연기|조정|늦|앞당)|취소(하|되|됨|함)|철회|보류(하|되|됨|함|키로)|번복|(으로|로)\s*(변경됨|변경하기로|연기됨|연기하기로)/,
        days: 75, partDays: 130, perProject: 7, mails: 85, parts: 14, maxChars: 30000,   // 메일 요약을 150자에서 자르던 때 뒤에 적힌 결론(날짜를 앞당김·원인 확정)을 못 보고 거꾸로 말했다(2026-12-28)
        againQ: /다시\s*(나|발생|생)|재발|또\s*(나|생|발생)|되살아|해결했다고/, again: /재발(?!송|주|행|급)[^.]{0,25}|다시\s*(발생|나타|열림)[^.]{0,20}|또다시[^.]{0,20}|동일(한)?\s*(현상|증상|불량|이슈|문제)[^.]{0,20}(발생|확인)/, againNot: /재발\s*(을\s*)?방지|발생\s*(시|하지|가능)|재현되지|재현\s*불가/
    };
    // 프로젝트를 안 적고 우리 일 전체를 묻는 말인가 — 앱 자료 찾기(js/108)도 같은 판정을 쓴다
    /** ⏳ 우리가 답을 기다리는 것을 묻는 말인가 — '회신 대기 중인 거' 에 우리가 답할 것을 답했다(2026-12-30 실측) */
    window._qaWaitDir9 = function (s) {
        s = String(s || ''); if (/(우리|내|제)\s*(답|회신)\S{0,2}\s*(을\s*)?기다리|(고객|업체|상대|거래선|남|사람)\S{0,3}\s*(우리\s*답\S*\s*)?기다리|우리가?\s*답|답해야|답할\s*(것|거)|답\S{0,2}\s*안\s*(한|했|해)/.test(s)) return false;
        return /(회신|답|답장|답변)\S{0,2}\s*(을\s*)?(대기|기다)|(회신|답|답장|답변)\S{0,2}\s*(아직\s*)?(안|못)\s*(온|왔|받)|(물어|여쭤)\s*(봤|본|보고)|문의(한|했)/.test(s);
    };
    window._qaTeamQ = function (q) { var T = window.QA_TEAM_PACK, s = String(q || ''); return s.length >= 8 && s.length <= 300 && (T.re.test(s) || T.wide.test(s) || window._qaWaitDir9(s)) && !T.not.test(s) && !T.here.test(s); };
    window._qaTeamPack = async function (q) {
        var T = window.QA_TEAM_PACK, s = String(q || ''); if (!window._qaSourcesFor || !window._mailContentParse || !window._qaTeamQ(s)) return '';
        /* 바로 앞 물음이 남아 있어 '고객' 을 물은 뒤에는 업체 줄이 모두 빠졌다(2026-12-30 실측, 31건이 9건으로) */ window._qaLoopQuestion = { q: s, at: Date.now() };
        if (window._qaProjMentioned) { var men = await window._qaProjMentioned(s); if (men && men.entries && men.entries.length) return ''; }
        var g = await window._qaSourcesFor('모든 프로젝트 업무'), SS = (g && g.srcs || []).filter(function (x) { return x && x.gd && x.ci; }); if (SS.length < 2) return '';
        var day = 864e5, t0 = new Date(); t0.setHours(0, 0, 0, 0); var now = +t0 + day, y = t0.getFullYear(), mo = t0.getMonth(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
        var one = function (v, n) { v = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return v.length > n ? v.slice(0, n) + '…' : v; }, nameOf = function (x) { return String(x.file || x.label || '').replace(/\.json$/i, ''); };
        // 기간 — 적힌 달이 있으면 그 달들, 없으면 최근 며칠
        var nd = T.partQ.test(s) ? T.partDays : T.days, from = now - nd * day, to = now, per = '최근 ' + nd + '일', MS = [], FU = null, past9 = /지난|작년|올해|그때|했던|왔던|있었|됐던|났던|나온|들어온/.test(s); s.replace(/(\d{1,2})\s*월(?!\s*\d)/g, function (a, m) {
            m = +m - 1; if (!(m >= 0 && m < 12)) return a; var ah = (m - mo + 12) % 12;
            // [2026-12-28 실측] 12월에 "1월 첫 주" 를 물으면 지난 1월로 읽어 자료가 비었다 → 석 달 안에 오는 달은 앞으로의 일로 본다
            if (ah >= 1 && ah <= 3 && !past9) { if (!FU) FU = [+new Date(y, mo + ah, 1), +new Date(y, mo + ah + 1, 1)]; } else MS.push(+new Date(m > mo ? y - 1 : y, m, 1)); return a; });
        if (!FU && /다음\s*달|내달/.test(s)) FU = [+new Date(y, mo + 1, 1), +new Date(y, mo + 2, 1)]; if (FU && /첫\s*주|초(?=\s|에|$|까)/.test(s)) FU[1] = FU[0] + 10 * day;
        if (!FU && !past9 && /상반기|하반기/.test(s)) { var h9 = /하반기/.test(s) ? 6 : 0, y9 = /내년/.test(s) || mo >= h9 + 6 ? y + 1 : y; FU = [Math.max(+t0, +new Date(y9, h9, 1)), +new Date(y9, h9 + 6, 1)]; }
        var nk9 = window._qaNthWeek9 && window._qaNthWeek9(s, now); if (nk9 && nk9.b >= +t0) FU = [Math.max(+t0, nk9.a), nk9.b + day];
        if (!FU && /다음\s*주|차주/.test(s)) { var m9 = +t0 + (8 - (t0.getDay() || 7)) * day; FU = [m9, m9 + 7 * day]; }
        if (/지난\s*달/.test(s)) MS.push(+new Date(y, mo - 1, 1)); if (/이번\s*달|이달/.test(s)) MS.push(+new Date(y, mo, 1));
        if (/올해|지금까지|그동안/.test(s)) { from = +new Date(y, 0, 1); per = '올해(앱에 있는 메일 전부)'; }
        else if (MS.length && !/까지|내년|다음|예정/.test(s)) { from = Math.min.apply(null, MS); var e9 = new Date(Math.max.apply(null, MS)); to = Math.min(now, +new Date(e9.getFullYear(), e9.getMonth() + 1, 1)); per = new Date(from).getMonth() + 1 + '월' + (MS.length > 1 ? '~' + (e9.getMonth() + 1) + '월' : ''); }
        var words = (s.match(/[A-Za-z][A-Za-z0-9\-]{1,}|[가-힣]{2,}/g) || []).map(function (w) { return w.toLowerCase().replace(/(에서|으로|이랑|한테|때문에|은|는|이|가|을|를|의|도|와|과)$/, ''); }).filter(function (w) { return w.length >= 2 && !/^(지금|요즘|최근|이번|지난|다음|프로젝트|업무|알려|보여|있어|있나|있을|뭐야|제일|가장|우리|어떻게|어떤|나눠|골라|비교|설명|정리|문제|이슈|것|하는|나오|중에|팀|모든|전체|진행|상황|동시|경우|끝나|해야)/.test(w); });
        var BY = {}, L = [], total = 0, codes = {}, wantPart = T.partQ.test(s);
        SS.forEach(function (S) {
            var c = S.ci, nm = nameOf(S), later = window._qaLaterNews ? window._qaLaterNews(S.gd, c, false) : function () { return ''; };
            S.gd.forEach(function (r) {
                var m = Array.isArray(r) && r._mailRaw; if (!m || m.approval || c.content < 0) return; var t = +new Date(String(m.date || '').replace(' ', 'T')); if (!(t >= from && t < to)) return;
                var ct = String(r[c.content] || ''), P = window._mailContentParse(ct); if (!P || !P.core) return; total++;
                var k = one(m.date, 16) + '|' + one(m.subject, 60).toLowerCase(), o = BY[k], tk = one([r._origT4, r._origT3, r._origT2, r._origT1].filter(function (x) { return x && String(x).trim(); })[0], 60).replace(/\s*＊AI📧\s*$/, '');
                if (o && o.nm === tk) { if (o.ps.indexOf(nm) < 0) o.ps.push(nm); return; }
                var hay = (tk + ' ' + ct).toLowerCase(), st = c.status >= 0 ? String(r[c.status] || '') : '', hit = words.filter(function (w) { return hay.indexOf(w) >= 0; }).length, bad = T.trouble.test(P.core + ' ' + (P.issue || ''));
                o = { t: t, nm: tk, ps: [nm], P: P, th: one(m.subject, 90).replace(/^((re|fw|fwd|답장|회신|전달)\s*[:：]\s*)+/i, '').toLowerCase(), r: r, ci: c.content, later: later, st: st, sc: hit * 2 + (P.issue ? 1.5 : 0) + (bad ? 1 : 0) + (/지연|보류|대기/.test(st) ? 1 : 0) + (t - from) / (to - from), use: hit || P.issue || bad };
                if (!BY[k]) BY[k] = o; L.push(o);
            });
        });
        if (!L.length) return '';
        // 🧭 [2026-12-28 실측] 다른 고객사 주소로 오간 메일이 엉뚱한 프로젝트에 들어 있어, 그 프로젝트가 출하를 못 한다고 했다 → 메일 주소의 도메인에 다른 고객사 이름이 있으면 줄기 전체에 표시한다(간트는 안 바꾼다)
        var CU = {}, OT = {}; SS.forEach(function (S) { [nameOf(S).split(/[_\s>]/)[0], String((S.meta || {}).고객사 || '').split(/[>\/,\s]/)[0]].forEach(function (c) { c = String(c || '').toUpperCase(); if (/^[A-Z]{5,}$/.test(c) && c !== 'KORTEK') CU[c] = 1; }); });
        L.forEach(function (o) { var m = o.r._mailRaw || {}, dm = (String(m.sender || '') + ',' + String(m.to || '') + ',' + String(m.cc || '') + ',' + String(m.body2000 || '')).toUpperCase().match(/@[A-Z0-9.\-]+/g) || [], z = OT[o.th] = OT[o.th] || { d: {}, ps: {} }; o.ps.forEach(function (p) { z.ps[p.toUpperCase()] = 1; }); Object.keys(CU).forEach(function (c) { if (dm.some(function (d) { return d.indexOf(c) >= 0; })) z.d[c] = 1; }); });
        L.forEach(function (o) { var z = OT[o.th], d = Object.keys(z.d), own = Object.keys(z.ps).join(' '); o.other = d.length === 1 && own.indexOf(d[0]) < 0 && !/KORTEK/.test(own) ? d[0] : ''; });
        // 표시만 붙이면 AI 가 줄 머리의 프로젝트 이름으로 말한다(2026-12-28 실측) → 이름을 그 고객사 건으로 바꾸고 요약 글에 든 프로젝트 이름도 지운다
        L.forEach(function (o) {
            o.cln = function (x) { return x; }; if (!o.other) return;
            var RX = o.ps.map(function (p) { var tk = p.split(/[^A-Za-z0-9가-힣.]+/).filter(Boolean); return tk.length < 2 ? null : new RegExp(tk.map(function (t, i) { t = t.replace(/[.]/g, '\\.'); return i < 2 ? t : '(?:[^A-Za-z0-9가-힣]*' + t + ')?'; }).join('').replace(tk[0].replace(/[.]/g, '\\.'), function (m) { return m + '[^A-Za-z0-9가-힣]{0,6}(?:인치)?\\s*'; }), 'gi'); }).filter(Boolean);
            o.cln = function (x) { x = String(x || ''); RX.forEach(function (R) { x = x.replace(R, '이 건의'); }); return x; };
            o.nm = o.cln(o.nm); o.P = Object.assign({}, o.P, { core: o.cln(o.P.core), issue: o.cln(o.P.issue) }); o.ps = [o.other + ' 건 — 프로젝트 미확인'];
        });
        // 👥 이름이 같은 사람은 그 메일의 주소로 가려 부서를 붙인다
        var HM = {}; ((window.tabData || {}).addressBook || []).forEach(function (x) { var n = String(x.name || '').trim(), e = String(x.email || '').toLowerCase(); if (/@[\w.\-]*kortek/.test(e) && /^[가-힣]{2,4}$/.test(n)) (HM[n] = HM[n] || {})[e] = String(x.dept || '').split(',')[0].trim(); });
        var HN = Object.keys(HM).filter(function (n) { return Object.keys(HM[n]).length > 1; });
        if (HN.length) L.forEach(function (o) {
            var m = o.r._mailRaw || {}, al = o.P.core + ' ' + (o.P.to || '') + ' ' + (o.P.from || ''), P9 = null;
            HN.forEach(function (n) {
                if (al.indexOf(n) < 0) return; var K = Object.keys(HM[n]), e = '';
                [m.to, m.sender, m.cc].some(function (h) { var z = K.filter(function (k) { return String(h || '').toLowerCase().indexOf(k) >= 0; }); if (z.length === 1) e = z[0]; return z.length > 0; });
                if (!e || !HM[n][e]) return; P9 = P9 || Object.assign({}, o.P); ['core', 'to', 'from'].forEach(function (k) { P9[k] = String(P9[k] || '').replace(new RegExp(n + '(?!\\s*(?:\\(|\\/|팀장))'), n + '(' + HM[n][e] + ')'); });
            });
            if (P9) o.P = P9;
        });
        // 같은 메일 줄기는 하나만(가장 알맞은 것) — 뒤 소식은 ▶ 로 붙는다
        var TH = {}, PN = {}, pick = []; L.filter(function (o) { return o.use; }).sort(function (a, b) { return b.sc - a.sc; }).forEach(function (o) { var h = TH[o.th]; if (h) { h.n++; o.ps.forEach(function (p) { if (h.ps.indexOf(p) < 0) h.ps.push(p); }); return; } TH[o.th] = o; o.n = 1; if (pick.length >= T.mails || o.ps.every(function (p) { return (PN[p] || 0) >= T.perProject; })) return; o.ps.forEach(function (p) { PN[p] = (PN[p] || 0) + 1; }); pick.push(o); });
        var psTxt = function (a) { return a.slice(0, 4).join(', ') + (a.length > 4 ? ' 외 ' + (a.length - 4) + '곳' : ''); }, dt = dt9;  function dt9(t) { var d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
        var out = ['[범위] 진행 중 프로젝트 ' + SS.length + '개 전부, ' + per + ' 메일 업무 ' + total + '건에서 문제·결정과 질문 낱말이 든 것 {n}줄기를 추렸다. 답은 이 전체를 놓고 하고, 첫머리에 「프로젝트 ' + SS.length + '개, ' + per + ' 메일 기준」 이라고 밝혀라. 도구로 더 찾을 때는 "모든 프로젝트" 라고 적어라(프로젝트 점검 도구는 열린 프로젝트 하나만 본다). 한 프로젝트 이야기만으로 전체를 말하지 마라. 이 질문은 전체에서 찾아 달라는 말이다 — 어느 건인지 되묻지 말고 찾은 것을 바로 답으로 적고, 뜻이 둘로 읽히면 더 그럴듯한 쪽으로 답한 뒤 그렇게 읽었다고 한 줄 밝혀라.'];
        if (T.stageQ.test(s)) { var ST = []; SS.forEach(function (S) { var ms = ((S.open ? window.tabData : S.td) || {}).summary; ms = ms && ms.milestones || {}; Object.keys(ms).forEach(function (k) { var x = ms[k] || {}, t = +new Date(String(x.date || '').slice(0, 10) + 'T00:00:00'); if (t >= +t0 && t < Math.max(+t0 + 90 * day, FU ? FU[1] : 0) && !x.actualDate) ST.push({ t: t, x: '- ' + dt(t) + ' ' + nameOf(S) + ' ' + k + ' (PM ' + one((S.meta || {}).프로젝트담당자, 20) + ')' }); }); }); ST.sort(function (a, b) { return a.t - b.t; }); if (ST.length) out.push('[개요에 적힌 다가오는 단계 — ' + (FU && FU[1] > +t0 + 90 * day ? dt9(FU[1] - day) + '까지' : '90일') + ', 계획 날짜]\n' + ST.slice(0, FU && FU[1] > +t0 + 90 * day ? 45 : 24).map(function (x) { return x.x; }).join('\n')); }
        if (T.repeatQ.test(s) && window.QA_DEFECT_TYPES) { var D = window.QA_DEFECT_TYPES.map(function (x) { var th = {}, ps = {}; L.forEach(function (o) { if (!x[1].test(o.P.core + ' ' + (o.P.issue || ''))) return; th[o.th] = 1; o.ps.forEach(function (p) { ps[p] = 1; }); }); return { n: x[0], a: Object.keys(th).length, p: Object.keys(ps) }; }).filter(function (x) { return x.a > 1; }).sort(function (a, b) { return b.a - a.a; }); if (D.length) out.push('[불량 이름마다 메일 줄기 수 — 코드가 셈, 걱정·점검 이야기도 들어 있다]\n' + D.map(function (x) { return '- ' + x.n + ' ' + x.a + '줄기 · ' + psTxt(x.p); }).join('\n')); }
        if (T.rankQ.test(s)) {
            // 📊 프로젝트마다 문제 줄기가 늘었나 줄었나 — 간트의 '한 일 %' 는 메일 기록을 닫았는지일 뿐이라 잘 되는지의 근거가 못 된다(2026-12-28 실측)
            var OKR = /fixed|해결\s*(됨|완료|함)|해결책|합격|통과|\bpass\b|종결|승인\s*(완료|됨)|이상\s*없/i, OKN = /미해결|해결\s*(필요|요청|방안)|전까지/, PT = {}; L.forEach(function (o) { if (o.other || o.ps.length > 3 || o.t < now - 60 * day) return; var bad = !!(o.P.issue || T.trouble.test(o.P.core)), good = OKR.test(o.P.core) && !OKN.test(o.P.core); o.ps.forEach(function (p) { var x = PT[p] = PT[p] || { n: 0, h: {} }; if (o.t >= now - 30 * day) x.n++; var h = x.h[o.th] = x.h[o.th] || { bad: 0, good: 0, t: 0, f: o.t }; if (bad) h.bad = 1; if (o.t >= h.t) { h.t = o.t; } if (good) h.good = Math.max(h.good, o.t); if (o.t < h.f) h.f = o.t; }); });
            var RL = Object.keys(PT).map(function (p) { var H = PT[p].h, K = Object.keys(H).map(function (k) { return H[k]; }).filter(function (h) { return h.bad; }), a = K.filter(function (h) { return h.t >= now - 30 * day; }), c = K.filter(function (h) { return h.f < now - 30 * day; }); return { p: p, n: PT[p].n, a: a.length, c: c.length, g: a.filter(function (h) { return h.good; }).length }; }).filter(function (x) { return x.n >= 5; }).sort(function (x, y) { return y.a - x.a; });
            if (RL.length) out.push('[프로젝트마다 문제가 적힌 메일 줄기 — 코드가 셈. 최근 30일 / 그 앞 30일 / 최근 것 중 풀렸다는 말이 있는 것 / 최근 30일 메일 수]\n' + RL.slice(0, 18).map(function (x) { return '- ' + x.p + ': ' + x.a + ' / ' + x.c + ' / ' + x.g + ' / ' + x.n + '통'; }).join('\n') + '\n(메일이 많은 프로젝트일수록 줄기도 많으니 수만으로 나쁘다고 하지 말고 앞 30일과 견주고 아래 내용을 함께 보라. 앞 30일보다 늘어난 프로젝트를 잘 되는 곳이나 문제가 적은 곳으로 들지 마라. 메일이 적은 프로젝트는 잘 되는 것이 아니라 조용한 것일 수 있다. 간트의 한 일 비율·지연 건수는 메일 기록과 처음 만든 일정 틀이 섞여 있으니 잘 되는지·바쁜지의 근거로 쓰지 마라)');
        }
        var wd = function (x) { var o = {}; (String(x).match(/[가-힣]{2,}|[A-Za-z]{3,}|\d{4,}/g) || []).forEach(function (w) { w = /[가-힣]/.test(w) ? w.slice(0, 2) : w.toLowerCase(); if (!/^(요청|확인|검토|공유|관련|회신|내용|건은|진행|메일|kortek|the|and|for|with)$/.test(w)) o[w] = 1; }); return o; };
        /* 간트는 며칠 늦다 — 편지함에서 취소되거나 끝난 일을 정할 일로 올렸다(2026-12-30 실측) */ if (window._qaBoxLater9 && window._qaBoxTail9) { try { await Promise.race([window._qaBoxLater9(now - 28 * day), new Promise(function (z) { setTimeout(z, 9000); })]); } catch (e) { /* 편지함 없이 */ } }
        if (FU) {
            // 🔮 앞으로의 기간을 물으면 그 기간의 날짜가 글에 적힌 메일을 코드가 모아 날짜순으로 준다
            var FD = [], FS = {}; L.slice().sort(function (a, c) { return c.t - a.t; }).forEach(function (o) {
                var tx = window._qaRelDates ? window._qaRelDates(o.P.core, o.t) : o.P.core, hit = null, tryD = function (Y, M, d, i) { if (hit || M < 1 || M > 12 || d < 1 || d > 31) return; var b9 = new Date(o.t), yy = Y ? (Y < 100 ? 2000 + Y : Y) : b9.getFullYear() + (M - 1 < b9.getMonth() - 6 ? 1 : 0), v = +new Date(yy, M - 1, d); if (v >= FU[0] && v < FU[1]) hit = { v: v, i: i }; };
                tx.replace(/(?:(\d{4}|\d{2})[-.\/년]\s*)?(\d{1,2})(?:\/|월\s*|[-.](?=\d{1,2}(?:\D|$)))(\d{1,2})(?![\d.]*\d)/g, function (a, Y, M, d, i) { if (!Y && !/[\/월]/.test(a)) return a; var af = tx.slice(i + a.length, i + a.length + 12), bf = tx.slice(Math.max(0, i - 12), i); if (/^\s*(~\s*\d\s*)?주차/.test(af) || /다운로드|저장|보관\s*기/.test(bf + tx.slice(Math.max(0, i - 45), i)) || (!Y && +M === 1 && +d <= 3 && /\//.test(a) && !/^\s*(~|까지|부터|일|입고|출고|예정|도착)/.test(af))) return a;   // 1/2 버튼·1/3 쪽수·몇 주차·첨부 내려받기 기한은 일정이 아니다
                    tryD(Y ? +Y : 0, +M, +d, i); return a; });
                if (!hit) return; var k = hit.v + '|' + o.th; if (FS[k]) return; FS[k] = 1; var n8 = o.later(o.r), ok8 = /^[📦✔]/u.test(n8); FD.push({ v: hit.v, t: o.t, nw: o.cln(n8), ps: o.ps, nm: o.nm, w: wd(o.nm + ' ' + o.P.core), ok: ok8, s: '- ' + dt(hit.v) + ' [' + psTxt(o.ps) + '] ' + o.nm + ' — ' + one(n8, 150), x: '- ' + dt(hit.v) + ' [' + psTxt(o.ps) + '] ' + '' + o.nm + ' (' + dt(o.t) + ' 메일): ' + (hit.i > 90 ? '…' : '') + one(tx.slice(Math.max(0, hit.i - 90)), 200) + (n8 && !ok8 ? ' ▶ ' + one(o.cln(n8), 190) : '') + (function () { var z = window._qaBoxTail9 ? window._qaBoxTail9((o.r._mailRaw || {}).subject, o.t) : ''; return z ? ' ▶ ' + z.replace(/^\s*-\s*📬\s*/, '') : ''; })() });
            });
            // 답이 와서 물은 기간보다 앞선 날짜로 잡혔으면 그 기간의 일이 아니다 — 같은 일을 말하는 다른 메일도 같이 뺀다
            FD.forEach(function (z) { var m8 = /^💬 답 옴 \d+\/\d+\s*(?:#G\d+\s*)?([\s\S]*)/u.exec(z.nw || ''); if (!m8) return; var in9 = false, bf9 = false; m8[1].replace(/· 최근 \d+\/\d+/g, ' ').replace(/(\d{1,2})(?:\/|월\s*)(\d{1,2})/g, function (a, M, d) { var b9 = new Date(z.t), v = +new Date(b9.getFullYear() + (+M - 1 < b9.getMonth() - 6 ? 1 : 0), +M - 1, +d); if (v >= FU[0] && v < FU[1]) in9 = true; else if (v >= z.t - day && v < FU[0]) bf9 = true; return a; }); if (bf9 && !in9 && /예정|진행|확정|완료|시험|입고|출하|발송/.test(m8[1])) z.done = 1; });
            FD.filter(function (z) { return z.done; }).forEach(function (d9) { FD.forEach(function (z) { if (z.done || z.v !== d9.v || !z.ps.some(function (p) { return d9.ps.indexOf(p) >= 0; })) return; if (Object.keys(d9.w).filter(function (w) { return z.w[w]; }).length >= 6) { z.done = 1; z.nw = d9.nw; } }); });
            FD.forEach(function (z) { if (z.done) { z.ok = true; z.s = '- [' + psTxt(z.ps) + '] ' + z.nm + ' — 이 기간의 일이 아니다: ' + one(z.nw, 230); } });
            FD.sort(function (a, c) { return a.v - c.v; });
            if (FU[1] - FU[0] > 45 * day) {   // 긴 기간이면 달마다 몇 건인지 세고, 달마다 고르게 보여 준다
                var MC = {}; FD.forEach(function (z) { var k = dt(z.v).slice(0, 7), x = MC[k] = MC[k] || { n: 0, a: [] }; x.n++; if (x.a.length < 7) x.a.push(z); });
                out.push('[달마다 그 달 날짜가 적힌 메일 수 — 코드가 셈] ' + Object.keys(MC).sort().map(function (k) { return k + ' ' + MC[k].n + '건'; }).join(' · ') + ' (먼 달일수록 아직 날짜가 덜 적혀 적게 잡힌다 — 수만으로 한가하다고 하지 말고 위의 단계 일정과 함께 보라)');
                FD = Object.keys(MC).sort().reduce(function (a, k) { return a.concat(MC[k].a); }, []);
            }
            var OK8 = FD.filter(function (z) { return z.ok; }); FD = FD.filter(function (z) { return !z.ok; });
            out.push('[물은 기간 ' + dt(FU[0]) + '~' + dt(FU[1] - day) + ' 의 날짜가 적힌 메일 — 프로젝트 전부에서 코드가 찾음' + (FD.length ? ', ' + FD.length + '건]\n' + FD.slice(0, 32).map(function (z) { return z.x; }).join('\n') + '\n(이것이 답의 바탕이다. 같은 날·같은 사람·같은 자재에 겹치는 것을 묶어 말하고, ▶ 💬 답 옴 이 있으면 그 답을 먼저 믿고(이미 끝났거나 날짜가 바뀌었으면 빼라), 열린 프로젝트의 간트 업무로 바꾸지 마라)' : ': 없음]') + (OK8.length ? '\n[같은 기간이지만 뒤 메일에서 물건을 찾았거나 풀린 것 — 막힌 일로 꼽지 마라]\n' + OK8.slice(0, 6).map(function (z) { return z.s; }).join('\n') : ''));
        }
        if (T.loopQ.test(s)) {
            // 🔄 결론 없이 메일만 오가는 줄기 — 통수·날수·사람 수는 코드가 센다(제목 뒤에 '>' 로 말이 붙어 자라므로 앞부분으로 묶는다)
            var LP = {}; L.forEach(function (o) { var k = o.th.replace(/[\s"“”']/g, '').slice(0, 26), e = String((o.r._mailRaw || {}).sender || '').toLowerCase(); if (k.length < 8 || /noreply|jira/.test(e)) return; var x = LP[k] = LP[k] || { a: {}, w: {}, ps: {}, o: o, f: o.t }; x.a[(o.r._mailRaw || {}).date] = 1; x.w[e] = 1; o.ps.forEach(function (p) { x.ps[p] = 1; }); if (o.t > x.o.t) x.o = o; if (o.t < x.f) x.f = o.t; });
            var EN = /완료(?!\s*(예정|되지|안|여부|되면|후))|확정(됨|함|했)|종결|승인(됨|\s*완료)|결정(됨|함|했)|하기로\s*(함|했)|동의함|해결됨|fixed/i, LL = Object.keys(LP).map(function (k) { var x = LP[k]; x.n = Object.keys(x.a).length; x.p = Object.keys(x.w).length; x.d = Math.round((x.o.t - x.f) / day); return x; }).filter(function (x) { return x.n >= 5 && x.p >= 2 && x.d >= 5 && x.o.t >= now - 30 * day && !EN.test(x.o.P.core); }).sort(function (a, c) { return c.n - a.n; });
            out.push('[오래 오간 메일 줄기 중 마지막 메일에 끝났다는 말이 없는 것 — 프로젝트 전부에서 코드가 셈' + (LL.length ? ', ' + LL.length + '개]\n' + LL.slice(0, 14).map(function (x) { return '- [' + psTxt(Object.keys(x.ps)) + '] ' + one(x.o.th, 60) + ' — ' + x.n + '통 · ' + x.d + '일 동안 · ' + x.p + '명 · 마지막 ' + dt(x.o.t) + ' ' + one(window._qaRelDates ? window._qaRelDates(x.o.P.core, x.o.t) : x.o.P.core, 200); }).join('\n') + '\n(정기 회의·일정 공유처럼 원래 계속 오가는 줄기는 빼고, 정해야 할 것이 있는데 안 정해진 것을 골라 무엇을 누가 정하면 끝나는지 적어라. 이 목록이 답의 바탕이다 — 열린 프로젝트 점검으로 바꾸지 마라)' : ': 없음]'));
        }
        if (T.againQ.test(s)) {
            var AG = L.map(function (o) { var tx = o.P.core + ' ' + (o.P.issue || ''), hit = tx.split(/(?<=[다요음함임됨])\.?\s+|\n/).filter(function (z) { return T.again.test(z) && !T.againNot.test(z); })[0]; return hit ? { o: o, x: hit } : null; }).filter(Boolean).sort(function (a, c) { return c.o.t - a.o.t; });
            out.push('[같은 문제가 다시 났다고 적힌 메일 — 코드가 글자로 찾음' + (AG.length ? ', ' + AG.length + '건]\n' + AG.slice(0, 14).map(function (z) { return '- ' + dt(z.o.t) + ' [' + psTxt(z.o.ps) + '] ' + z.o.nm + ': ' + one(z.x, 220); }).join('\n') : ': 없음]') + '\n(여러 프로젝트에 같은 이름의 불량이 있다고 해서 해결한 것이 다시 났다는 뜻은 아니다 — 위 메일처럼 글에 그렇게 적힌 것만 "다시 났다" 고 하라)');
        }
        if (wantPart) {
            // 말썽 난 자재 코드가 다른 프로젝트의 메일·주요자재·저장 BOM 에도 있나
            SS.forEach(function (S) { var td = (S.open ? window.tabData : S.td) || {}, own = {}; (JSON.stringify([td.bomByUnit, td.elecBomByType, td.projectModels, (S.meta || {}).models]) || '').replace(/(^|\D)([1-3]\d{5})(?=\D)/g, function (a, b, c) { own[c] = 1; return a; }); S._own9 = own; });
            L.forEach(function (o) { var tx = o.nm + ' ' + o.P.core + ' ' + (o.P.issue || ''); if (!T.partBad.test(tx)) return; (tx + ' ' + String(o.r[o.ci] || '')).replace(/(^|[^\d.\-])([1-3]\d{5})(?![\d.\-])/g, function (a, b, c) { if (/^2[5-7](0\d|1[0-2])([0-2]\d|3[01])$/.test(c)) return a; var x = codes[c] = codes[c] || { c: c, o: o, ps: {} }; o.ps.forEach(function (p) { x.ps[p] = 1; }); if (o.t > x.o.t) x.o = o; return a; }); });
            var G = {}; Object.keys(codes).forEach(function (c) { var x = codes[c], hit9 = Object.keys(x.ps), bom = SS.filter(function (S) { return S._own9[c]; }).map(nameOf).filter(function (p) { return hit9.indexOf(p) < 0; }); if (hit9.length + bom.length < 2) return; var k = x.o.th + '|' + hit9.join() + '|' + bom.join(), z = G[k] = G[k] || { c: [], all: hit9, bom: bom, o: x.o }; z.c.push(c); }); SS.forEach(function (S) { delete S._own9; });
            var GL = Object.keys(G).map(function (k) { return G[k]; }).sort(function (a, b) { return b.o.t - a.o.t; }).slice(0, T.parts);
            out.push('[여러 프로젝트에 걸친 말썽 자재 — 부족·지연·단종이라고 적힌 자재 코드를 다른 프로젝트의 메일·주요자재·저장 BOM 과 코드가 맞댄 것' + (GL.length ? ']\n' + GL.map(function (z) { return '- ' + z.c.slice(0, 6).join('·') + (z.c.length > 6 ? ' 외 ' + (z.c.length - 6) : '') + ' — 말썽이 적힌 곳: ' + psTxt(z.all) + (z.bom.length ? ' · 같은 코드를 쓰기만 하는 곳(늦는다는 메일은 없음): ' + psTxt(z.bom) : '') + ' (' + dt(z.o.t) + ' ' + one(z.o.P.issue || z.o.P.core, 200) + ')'; }).join('\n') + '\n(BOM 이 앱에 저장된 프로젝트만 맞댈 수 있었다. 코드 없이 부품 이름만 적힌 단종 소식은 아래 메일에 있다)' : ': 없음]'));
        }
        var AB = {}; ((window.tabData || {}).addressBook || []).forEach(function (x) { var e = String(x.email || '').toLowerCase(); if (e) AB[e] = { n: String(x.name || '').trim(), d: String(x.dept || '').split(',')[0].trim() }; });
        var who = function (o) { var e = (/[\w.\-+]+@[\w.\-]+/.exec(String((o.r._mailRaw || {}).sender || '')) || [''])[0].toLowerCase(); return /kortek/.test(e) && !/noreply|jira/.test(e) ? (AB[e] || { n: e.split('@')[0], d: '' }) : null; };
        // 🤝 [2026-12-28 실측] "고객 상대를 제일 많이 하는 사람" 에 모든 메일을 세고 같은 메일을 프로젝트마다 겹쳐 셌다 → 고객·업체 주소로 나간 메일을 사람마다 한 번씩만 센다
        if (T.custQ.test(s)) {
            var me9 = String(window._nasAccount || window._appUserKey || '').toLowerCase(), HM9 = ''; Object.keys(AB).some(function (e) { if (me9 && e.split('@')[0] === me9) { HM9 = AB[e].d || ''; return true; } return false; });
            var CD = [], QM = (window.QA_PROJECT_MAIL || {}).customerDomains || {}; Object.keys(QM).forEach(function (k) { CD = CD.concat(QM[k]); }); CD = CD.map(function (x) { return String(x).toLowerCase(); }).concat(Object.keys(CU).map(function (x) { return x.toLowerCase(); }));
            var CS = {}; SS.forEach(function (S) { [nameOf(S).split(/[_\s>]/)[0], String((S.meta || {}).고객사 || '').split(/[>\/,\s]/)[0]].forEach(function (c) { c = String(c || '').toLowerCase(); if (/^[a-z]{3,4}$/.test(c)) CS['@' + c + '.'] = 1; }); });   // 세 글자 고객사는 '@이름.' 으로 시작하는 주소만
            var isC = function (e) { return CD.some(function (c) { return c && e.indexOf(c) >= 0; }) || Object.keys(CS).some(function (c) { return e.indexOf(c) === 0; }); };
            var PX = {}, sn7 = {}; SS.forEach(function (S) { S.gd.forEach(function (r) {
                var m = Array.isArray(r) && r._mailRaw; if (!m || m.approval) return; var t = +new Date(String(m.date || '').replace(' ', 'T')); if (!(t >= from && t < to)) return; var k = m.date + '|' + m.subject; if (sn7[k]) return; sn7[k] = 1;
                var w = who({ r: r }); if (!w) return; var A = (String(m.to || '') + ',' + String(m.cc || '')).toLowerCase().match(/@[\w.\-]+/g) || [], ext = A.filter(function (x) { return x.indexOf('kortek') < 0; }); if (!ext.length) return;
                var x = PX[w.n] = PX[w.n] || { c: 0, v: 0, d: w.d, D: {} }, cu = ext.filter(isC).filter(function (e, i, a) { return a.indexOf(e) === i; }); if (cu.length) { x.c++; cu.forEach(function (e) { x.D[e] = (x.D[e] || 0) + 1; }); } else x.v++;
            }); });
            var PK = Object.keys(PX).sort(function (a, c) { return PX[c].c - PX[a].c || PX[c].v - PX[a].v; }).slice(0, 14);
            if (PK.length) out.push('[회사 밖으로 메일을 쓴 사람 — ' + per + ', 코드가 셈, 같은 메일은 한 번. 고객 주소로 나간 것 / 고객 아닌 회사 밖(업체·시험소 등)]\n' + PK.map(function (n) { var x = PX[n]; return '- ' + n + (x.d ? '(' + x.d + ')' : '') + ': 고객 ' + x.c + '통' + (x.c ? '(' + Object.keys(x.D).sort(function (a, c) { return x.D[c] - x.D[a]; }).slice(0, 3).map(function (d) { return d.slice(1) + ' ' + x.D[d]; }).join(', ') + ')' : '') + ' / 업체 ' + x.v + '통'; }).join('\n') + '\n(고객 상대는 앞의 수로 말하라. "우리 팀" 이라고 물었으면 ' + (HM9 ? HM9 + ' 사람 가운데 1위를 먼저 적고' : '묻는 사람과 같은 부서에서 1위를 먼저 적고') + ' 전체 1위도 한 줄. 앱에 들어온 메일만 센 것이고 전화·회의는 모른다고 밝혀라. 아래 프로젝트별 메일 수로 고객 상대를 말하지 마라)');
        }
        if (T.personQ.test(s)) {
            // 👤 일이 한 사람에게 몰린 곳 — 최근 30일 우리 쪽이 보낸 메일을 프로젝트마다 센다(간트 담당 칸은 비면 PM 으로 채워져 못 믿는다)
            var PJ = {}; L.forEach(function (o) { var w9 = who(o); if (!w9 || o.t < now - 30 * day || o.ps.length > 3) return;   // 여러 곳에 돌린 메일은 어느 프로젝트의 창구도 아니다
                o.ps.forEach(function (p) { var x = PJ[p] = PJ[p] || { n: 0, m: {} }; x.n++; x.m[w9.n] = (x.m[w9.n] || 0) + 1; }); });
            var PL = Object.keys(PJ).map(function (p) { var x = PJ[p], k = Object.keys(x.m).sort(function (a, c) { return x.m[c] - x.m[a]; }); return { p: p, n: x.n, k: k, x: x, r: x.m[k[0]] / x.n }; }).filter(function (z) { return z.n >= 5; }).sort(function (a, c) { return c.r - a.r || c.n - a.n; }), PMs = {}; SS.forEach(function (S) { var n = one((S.meta || {}).프로젝트담당자, 20); if (n && PJ[nameOf(S)]) (PMs[n] = PMs[n] || []).push(nameOf(S)); });
            if (PL.length) out.push('[프로젝트마다 최근 30일 우리 쪽 메일을 쓴 사람 — 코드가 셈, 한 사람 비중이 큰 순]\n' + PL.slice(0, 16).map(function (z) { return '- ' + z.p + ' ' + z.n + '통: ' + z.k.slice(0, 3).map(function (k) { return k + ' ' + z.x.m[k]; }).join(' · '); }).join('\n') + '\n[요즘 움직이는 프로젝트의 PM] ' + Object.keys(PMs).sort(function (a, c) { return PMs[c].length - PMs[a].length; }).slice(0, 10).map(function (n) { return n + ' ' + PMs[n].length + '개'; }).join(' · ') + '\n(메일 수는 일의 양이 아니라 창구가 누구인지를 보여 준다. 간트에서 담당이 빈 업무는 PM 으로 세므로 그 숫자로 쏠림을 말하지 마라)');
        }
        // 📤 "고객에게 아직 안 알린 것" — 그 뒤 회사 밖으로 나간 비슷한 메일이 있는지 코드가 본다(AI 는 목록만 보고 '기록이 없다' 고 했다)
        var OUT = null;
        if (T.tellQ.test(s)) OUT = L.map(function (o) { var m = o.r._mailRaw || {}, d = (String(m.to || '') + ',' + String(m.cc || '')).match(/@[\w.\-]+/g) || [], x = d.filter(function (a) { return !/kortek/i.test(a); })[0]; return /@[\w.\-]*kortek/i.test(String(m.sender || '')) && x ? { o: o, to: x, w: wd(o.nm + ' ' + o.P.core) } : null; }).filter(Boolean);
        var told = function (o) { if (!OUT) return ''; var W = wd(o.nm + ' ' + o.P.core), H = OUT.filter(function (z) { return z.o.t >= o.t && z.o.ps.some(function (p) { return o.ps.indexOf(p) >= 0; }) && (z.o.th === o.th || Object.keys(W).filter(function (w) { return z.w[w]; }).length >= 5); }).sort(function (a, c) { return a.o.t - c.o.t; })[0]; if (!H) { var K = L.filter(function (z) { return z.t > o.t && z !== o && z.ps.some(function (p) { return o.ps.indexOf(p) >= 0; }) && (/고객|CTR|거래선|최종\s*고객/.test(z.P.core) || /(From|보낸\s*사람)\s*:[^\n]{0,80}@(?!kortek)/i.test(String(z.r._mailRaw.body2000 || '')) || /(이메일|메일)\s*(을\s*)?전달|\(\s*from\s+[A-Z]/i.test(z.P.core + ' ' + String(z.r._mailRaw.body2000 || '').slice(0, 400)) || !/@[\w.\-]*kortek/i.test(String(z.r._mailRaw.sender || ''))) && (z.th === o.th || Object.keys(W).filter(function (w) { return (z._ws9 = z._ws9 || wd(z.nm + ' ' + z.P.core + ' ' + z.th))[w]; }).length >= 4); }).sort(function (a, c) { var n9 = function (z) { return Object.keys(W).filter(function (w) { return z._ws9 && z._ws9[w]; }).length + (/전달|요청함|승인|동의|진행\s*요청/.test(z.P.core) ? 1 : 0); }; return n9(c) - n9(a) || c.t - a.t; })[0]; if (K) return ' 📥 뒤에 고객 이야기가 든 비슷한 메일 ' + dt(K.t) + ': ' + one(K.P.core, 120); }
            return H ? ' 📤 밖으로 간 비슷한 메일 ' + dt(H.o.t) + ' ' + H.to + ' 「' + one(H.o.nm, 40) + '」' : ' 📤 밖으로 간 비슷한 메일 안 보임'; };
        if (OUT) out.push('[알렸는지 보는 법] 📤 는 그 일이 적힌 뒤 회사 밖 주소로 나간 비슷한 메일을 코드가 찾은 것이다. 영업 담당이 앱 밖에서 따로 보낸 메일은 여기에 안 들어온다 — "안 보임" 은 "안 알렸다" 가 아니라 "앱에서 확인 안 됨" 이다. 답에 그렇게 밝히고, 고객이 먼저 말한 일·이미 📤 가 있는 일·📥 를 보니 고객이 이미 알고 정한 일·공급사 사이의 일은 빼고, 📦 가 붙은 부족 이야기도 빼고, 〔고객 도면 시스템에서 바뀐 것〕 은 순위에 넣지 말고 맨 끝에 "고객에게 물어볼 일" 로만 적고, 고객 일정·품질에 닿는 것만 골라 누구에게 확인할지(영업 담당) 적어라.');
        // 📝 [2026-12-28 실측] 줄기마다 한 통만 실어, 회의록에 근본 원인이 적혀 있는데 "원인 합의가 없다" 고 했다 → 같은 일의 뒤 메일 중 결론이 적힌 것을 한 줄 붙인다
        var CR = /근본\s*원인|원인(은|으로)|결론|확정|합의|결정(함|하기로|됨|했)|하기로\s*(함|했|결정)|승인\s*(완료|됨)|종결/, CN = /요청|문의|여부|예정이며\s*미정|미확정|안\s*됨/, CL = L.filter(function (z) { return CR.test(z.P.core); });
        var concl = function (o) {
            var W = wd(o.nm + ' ' + o.P.core), best = null, bn = 0; CL.forEach(function (z) { if (z === o || z.t < o.t || !z.ps.some(function (p) { return o.ps.indexOf(p) >= 0; })) return; z._w9 = z._w9 || wd(z.nm + ' ' + z.P.core); var n = Object.keys(W).filter(function (w) { return z._w9[w]; }).length + (/회의록|minutes/i.test(z.nm + z.P.core) ? 2 : 0); if (n >= 6 && (n > bn || (n === bn && z.t > best.t))) { best = z; bn = n; } });
            if (!best) return ''; var S9 = String(best.P.core).split(/(?<=[다요음함임됨])\.\s+|\n/), x = S9.filter(function (y) { return CR.test(y) && !CN.test(y); })[0] || S9.filter(function (y) { return CR.test(y); })[0]; if (!x) return '';
            var k = x.search(CR); return ' 📝 뒤에 정리된 말 ' + dt(best.t) + ': ' + one(k > 120 ? '…' + x.slice(k - 90) : x, 190);
        };
        var rel9 = function (x, t) { return window._qaRelDates ? window._qaRelDates(x, t) : x; };
        // 📏 [2026-12-28 실측] 공차 안의 실측값을 "기준을 벗어났다" 고 했다 → 기준±공차와 실측이 한 글에 있으면 코드가 견준다
        var tol9 = function (x) { var a = /(\d+(?:\.\d+)?)\s*±\s*(\d+(?:\.\d+)?)/.exec(x), b = /실측(?:값|치)?\s*(?:은|는|이|:|：)?\s*(\d+(?:\.\d+)?)/.exec(x); if (!a || !b) return ''; var c = +a[1], e = +a[2], v = +b[1]; if (!e || Math.abs(v - c) > c) return ''; return ' 〔코드 계산: 실측 ' + b[1] + ' 은 기준 ' + a[1] + '±' + a[2] + ' 의 ' + (Math.abs(v - c) <= e + 1e-9 ? '안이다 — 기준을 벗어난 것이 아니다' : '밖이다') + '〕'; };
        // 🧾 [2026-12-28 실측] 메일 표의 "기존 일정 / 목표 일정" 을 요약이 고객 요청일로 바꿔 말했다 → 날짜가 바뀌는 표는 원문 칸 이름 그대로 한 줄로 붙인다
        var tab9 = function (o) {
            var R9 = String((o.r._mailRaw || {}).body2000 || '').split(/\n\s*(?:From|보낸\s*사람)\s*:|-{3,}\s*Original/i)[0].split('\n').filter(function (l) { return (l.match(/│/g) || []).length >= 2; }).map(function (l) { return l.split('│').map(function (c) { return c.replace(/\s+/g, ' ').trim(); }); });
            var h = R9.findIndex(function (c) { return c.some(function (x) { return /^(기존|당초|원래)/.test(x); }) && c.some(function (x) { return /^(목표|변경|수정|조정)/.test(x); }); }); if (h < 0) return '';
            var X = R9.slice(h + 1).filter(function (c) { return /출고|출하|납기|납품|입고|발송|생산|양산/.test(c[0]) && c.slice(1).some(function (x) { return /\d{1,2}\s*[\/월.]\s*\d{1,2}/.test(x); }); }).slice(0, 2);
            o.old9 = []; X.forEach(function (c) { R9[h].forEach(function (x, i) { var m = /^(기존|당초|원래)/.test(x) && /\d{1,2}\s*[\/.]\s*\d{1,2}/.exec(c[i] || ''); if (m) o.old9.push(m[0].replace(/\s/g, '')); }); });
            return X.length ? ' 〔원문 표: ' + X.map(function (c) { return c[0] + ' — ' + c.slice(1).map(function (x, i) { return x && R9[h][i + 1] ? R9[h][i + 1] + ' ' + one(x, 24) : ''; }).filter(Boolean).join(', '); }).join(' / ') + ' · 표를 쓴 쪽이 잡은 날짜이지 고객이 요청한 날짜가 아니다〕' : '';
        };
        // 저장된 요약이 우리 쪽 기존 날짜를 "고객 요청 일정" 이라 적었으면 원문 표대로 고친다
        var fix9 = function (x, o) { (o.old9 || []).forEach(function (d) { x = String(x || '').replace(new RegExp('고객사?(?:의|가|이)?\\s*요청(?:한)?\\s*[가-힣]{0,6}\\s*\\(?' + d.replace('.', '\\.') + '\\)?', 'g'), '우리가 처음 잡은 일정(' + d + ')'); }); return x; };
        // 고객의 도면 관리 시스템에서 이미 바뀐 것은 고객이 한 일이다
        var cus9 = function (o) { return OUT && /\bagile\b|고객[^.]{0,10}(시스템|도면)[^.]{0,20}(변경|릴리즈|개정)/i.test(o.nm + ' ' + o.P.core) && /변경|개정|릴리즈|release/i.test(o.P.core) ? ' 〔고객 도면 시스템에서 바뀐 것 — 고객에게 "알릴 일" 이 아니라 언제부터 반영할지 "물어볼 일"〕' : ''; };
        // 💰 [2026-12-28 실측] "돈 이야기가 안 끝난 일" 에 이미 경쟁사로 정해진 건과 뒤에 견적을 낸 건을 꼽고, 원가 질문은 열린 프로젝트만 봤다 → 돈이 적힌 줄기를 따로 모아 뒤 메일과 끝난 표시를 붙인다
        // 뒤 메일을 짧게 자를 때 앞머리만 남기면 "연장 없이 끝낸다" 같은 결론이 잘린다 → 결론 말이 있는 쪽을 남긴다
        var fin9 = function (x, n) { x = String(x || '').replace(/\s+/g, ' ').trim(); if (x.length <= n) return x; var k = x.search(/(연장|변경|추가|별도)[^.]{0,8}없이|하기로|않기로|확정|종료|취소|결정|승인\s*(완료|됨)|불가/); return k > n - 40 ? '…' + one(x.slice(Math.max(0, k - 50)), n) : one(x, n); };
        var near9 = function (o, A9, n9) { var W = wd(o.nm + ' ' + o.P.core), hit = null; A9.forEach(function (z) { if (z.t > o.t && String(z.P.core).length < 150 && /(수신|확인|감사|동의)[^.]{0,24}(회신|전달|답변|인사|완료)/.test(z.P.core)) return; /* "알겠습니다" 뿐인 답장은 결론이 아니다 */ if (z === o || z.t <= o.t || !z.ps.some(function (p) { return o.ps.indexOf(p) >= 0; })) return; z._w9 = z._w9 || wd(z.nm + ' ' + z.P.core); if ((z.th === o.th || Object.keys(W).filter(function (w) { return z._w9[w]; }).length >= n9) && (!hit || (z.th === o.th && hit.th !== o.th) || (z.t > hit.t && !(hit.th === o.th && z.th !== o.th)))) hit = z; }); return hit; };   // 같은 줄기의 마지막이 먼저, 없으면 비슷한 일의 마지막
        var code9 = function (o) { return (String((o.r._mailRaw || {}).subject || '') + ' ' + o.nm + ' ' + o.P.core).toUpperCase().match(/\b[A-Z]{2,6}-?\d{1,4}[A-Z]?\b/g) || []; }, cn9 = function (c) { return c.replace(/-/g, ''); };
        // 회의록의 결론은 글 뒤쪽이라 요약에서 잘린다(정해진 업체를 "선정 결론이 없다" 고 했다) → 원문의 '결론' 아래를 붙인다
        var end9 = function (o) { var w = window._qaMailOwn ? window._qaMailOwn((o.r._mailRaw || {}).body2000) : '', m = /(?:^|[\s\d.)])결론\s*[:：]?\s+(?=\S)([\s\S]{25,420})/.exec(w); return m ? ' 📝 원문의 결론: ' + one(o.cln(m[1]), 330) : ''; };
        if (T.moneyQ.test(s)) {
            var MNY = L.filter(function (o) { return T.money.test(o.nm + ' ' + o.P.core); }), LOST = L.filter(function (o) { return /경쟁사(로|가)?[^.]{0,12}(결정|선정|확정)|수주\s*(실패|불발)|탈락|개발\s*(취소|중단)\s*(결정|확정|됨)/.test(o.P.core); }), sv9 = /원가|절감|줄/.test(s), SV = /절감|저렴|인하|낮(은|아|추)|Nego|네고|VE\b|대비[^.]{0,20}(싸|저렴|낮)|단가\s*차이/i, seen9 = {};
            var ML = MNY.filter(function (o) { if (seen9[o.th]) return false; return !MNY.some(function (z) { return z.th === o.th && z.t > o.t; }) && (seen9[o.th] = 1); }).map(function (o) {
                var nx = near9(o, MNY, 5), C9 = code9(o).map(cn9), lo = LOST.filter(function (z) { return z.t >= o.t && (z.th === o.th || code9(z).map(cn9).some(function (c) { return C9.indexOf(c) >= 0; })); })[0];
                return { o: o, w: (SV.test(o.P.core) ? (sv9 ? 40 : 2) : 0) + (lo ? -60 : 0) + (o.t - from) / day / 4, x: '- ' + dt(o.t) + ' [' + psTxt(o.ps) + '] ' + o.nm + ': ' + one(o.P.core, 230) + end9(o) + (nx ? ' ▶ 뒤 메일 ' + dt(nx.t) + ' ' + fin9(nx.P.core, 150) : '') + (lo ? ' ⛔ 끝난 건: ' + dt(lo.t) + ' ' + one(lo.P.core, 110) : '') };
            }).sort(function (a, c) { return c.w - a.w; }).slice(0, 26);
            if (ML.length) out.push('[돈이 적힌 메일 줄기 — 견적·단가·비용, 줄기마다 마지막 것. ▶ 뒤 메일에서 냈거나 정해졌으면 안 끝난 일로 꼽지 마라. ⛔ 는 다른 회사로 정해졌거나 접은 건이라 안 끝난 일도 줄일 원가도 아니다. 열린 프로젝트의 재료비 표 하나로 전체를 말하지 마라. 금액이 크거나 고객·업체가 기다리는 것부터 다섯 가지까지만 적고, 이미 정리된 건을 따로 늘어놓지 마라]\n' + ML.map(function (z) { return z.x; }).join('\n'));
        }
        // ⏳ [2026-12-28 실측] "일정을 잘 지키는 협력사"·"고객 때문에 늦어진 일" 에 떠오르는 메일 두세 통으로 말했다 → 늦어짐이 적힌 줄기를 모두 모아 이유를 원문대로 나누게 한다
        if (T.lateQ.test(s)) {
            var LT = L.filter(function (o) { return T.late.test(o.P.core); }).sort(function (a, c) { return c.t - a.t; }), sn6 = {}; LT = LT.filter(function (o) { return sn6[o.th] ? false : (sn6[o.th] = 1); }).slice(0, 32);
            if (LT.length) out.push('[늦어졌다고 적힌 메일 줄기 — 최신순, 줄기마다 마지막 것. 늦어진 까닭이 업체·배송·우리·고객 가운데 어디인지는 글에 적힌 것만 믿고, 안 적혔으면 "까닭 안 적힘" 이라고 하라. 업체를 물었으면 업체 이름마다 몇 줄기인지 세어 가장 잦은 곳을 1위로 말하고, 늦었다는 기록이 없는 업체를 "잘 지킨다" 고 단정하지 말고 제때 왔다는 메일이 있는 곳만 들어라. 고객 탓을 물었으면 고객 승인·답·자료·요청 변경을 기다린 것만 골라라]\n' + LT.map(function (o) { var k = o.P.core.search(T.late), z = near9(o, L, 6); return '- ' + dt(o.t) + ' [' + psTxt(o.ps) + '] ' + o.nm + ': ' + one(rel9(k > 150 ? '…' + o.P.core.slice(k - 100) : o.P.core, o.t), 210) + (z ? ' ▶ ' + dt(z.t) + ' ' + fin9(z.P.core, 120) : ''); }).join('\n'));
        }
        // 📐 "도면이 제일 자주 바뀌는 제품" 에 '도면' 이 든 업무 수로 답했다 → 도면을 바꿨다고 적힌 메일만 제품마다 센다
        if (T.drawQ.test(s) && /도면/.test(s)) {
            var DR = {}; L.forEach(function (o) { if (!T.draw.test(o.P.core)) return; o.ps.forEach(function (p) { var x = DR[p] = DR[p] || { n: 0, t: {}, c: {}, l: [] }; x.n++; x.t[o.th] = 1; (o.P.core.match(/(?:^|\D)(1\d{5})(?=\D|$)/g) || []).forEach(function (c) { c = c.replace(/\D/g, ''); x.c[c] = (x.c[c] || 0) + 1; }); x.l.push(o); }); });
            var DK = Object.keys(DR).sort(function (a, c) { return DR[c].n - DR[a].n; }).slice(0, 10);
            if (DK.length) out.push('[도면을 바꿨다고 적힌 메일 — 제품마다 코드가 셈(통 / 줄기 / 자주 나온 부품 번호), 최근 두 건]\n' + DK.map(function (p) { var x = DR[p]; return '- ' + p + ': ' + x.n + '통 / ' + Object.keys(x.t).length + '줄기' + (Object.keys(x.c).length ? ' / ' + Object.keys(x.c).sort(function (a, c) { return x.c[c] - x.c[a]; }).slice(0, 4).join(', ') : '') + ' · ' + x.l.sort(function (a, c) { return c.t - a.t; }).slice(0, 2).map(function (o) { return dt(o.t) + ' ' + one(o.P.core, 120); }).join(' · '); }).join('\n') + '\n(순위는 이 수로 말하라. 도면이라는 낱말이 든 업무 수는 확인·송부가 섞여 순위의 근거가 못 된다. 개정 번호를 센 것은 아니라고 밝혀라)');
        }
        // 🔀 "정했다가 뒤집힌 결정" 을 '번복' 이라는 낱말로만 찾았다 → 앞에 정한 것과 바뀐 것이 같이 적힌 메일을 모은다
        if (T.flipQ.test(s)) {
            var FL = L.filter(function (o) { return T.flip.test(o.P.core); }), sn8 = {}; FL = FL.sort(function (a, c) { return c.t - a.t; }).filter(function (o) { if (sn8[o.th]) return false; return sn8[o.th] = 1; }).slice(0, 30);
            if (FL.length) out.push('[앞에 정한 것이 바뀌었다고 적힌 메일 — 최신순. "번복" 이라는 낱말이 없어도 날짜·업체·방식·수량이 앞과 달라졌으면 뒤집힌 것이다. 무엇에서 무엇으로, 언제, 왜 바뀌었는지 둘 다 적힌 것만 골라라. 처음 정한 것이 없는 새 요청·오타 정정·치수 확인은 빼라. ▶ 뒤 메일이 있으면 그것이 지금 결론이다 — 바꾸자고 물었다가 안 바꾸기로 끝났으면 그렇게 적거나 빼라. 다섯 가지까지, 영향이 큰 것부터(생산 방식·업체·출하나 입고 날짜 → 사양·부품 → 시험 기준) 적고, 펌웨어 번호가 올라간 것·수량을 조금 바꾼 것은 빼라]\n' + FL.map(function (o) { var k = o.P.core.search(T.flip); return '- ' + dt(o.t) + ' [' + psTxt(o.ps) + '] ' + o.nm + ': ' + one(rel9(k > 170 ? '…' + o.P.core.slice(k - 110) : o.P.core, o.t), 260) + end9(o) + (function (z) { return z ? ' ▶ 뒤 메일 ' + dt(z.t) + ' ' + fin9(z.P.core, 170) : ''; })(near9(o, L, 6)); }).join('\n'));
        }
        // 자리가 모자라면 알맞은 것부터 싣고, 읽는 차례는 최신순
        var room = T.maxChars - out.join('\n\n').length - 200, SHOW = [];
        if (window._qaBoxTail9) { out.push('[읽는 법] 줄 끝에 붙은 편지함의 마지막 메일이 그 일의 지금 상태다. 거기서 취소됐거나 답이 왔거나 끝났으면 남은 일이나 정할 일로 적지 마라'); room -= 90; }
        pick.forEach(function (o) { if (room < 0) return; var nw = o.later(o.r), tb = tab9(o); if (window._qaBoxTail9) { var bt9 = window._qaBoxTail9((o.r._mailRaw || {}).subject, o.t); if (bt9) tb += ' ▶ ' + bt9.replace(/^\s*-\s*📬\s*/, ''); } var nz9 = near9(o, L, 99); if (nz9) nw = String(nw).replace(/\s*· 최근 \d+\/\d+[\s\S]*$/, ''); var la9 = nz9 && nw.indexOf(String(nz9.P.core).slice(0, 24)) < 0 ? ' ▶ 이 줄기가 끝난 모습(앞의 말보다 이것이 지금 상태다) ' + dt(nz9.t).slice(5) + ' ' + fin9(o.cln(nz9.P.core), 150) : ''; o.x = '- ' + dt(o.t) + ' [' + psTxt(o.ps) + '] ' + (o.other ? '〔간트에는 다른 고객사 프로젝트에 들어 있지만 메일 주소로 보아 ' + o.other + ' 건이다. 답에도 "' + o.other + ' 건" 이라고만 적어라〕 ' : '') + rel9(o.nm, o.t) + (o.P.from ? ' (' + one((who(o) && AB[(/[\w.\-+]+@[\w.\-]+/.exec(String(o.r._mailRaw.sender || '')) || [''])[0].toLowerCase()] || {}).n || o.P.from, 18) + (T.teamQ.test(s) && who(o) && who(o).d ? '/' + who(o).d : '') + '→' + one(o.P.to, 22) + ')' : '') + (o.n >= 3 ? ' {같은 제목 ' + o.n + '통}' : '') + ': ' + one(fix9(rel9(o.P.core, o.t), o), 290) + (o.P.issue ? ' / 문제: ' + one(fix9(rel9(o.P.issue, o.t), o), 100) : '') + tol9(o.P.core + ' ' + (o.P.issue || '')) + end9(o) + (nw ? ' ▶ ' + one(o.cln(nw), /^💬/.test(nw) ? 190 : 130) : '') + la9 + tb + concl(o) + cus9(o) + told(o); room -= o.x.length + 1; if (room >= 0) SHOW.push(o); });
        SHOW.sort(function (a, b) { return b.t - a.t; });
        out[0] = out[0].replace('{n}', SHOW.length);
        out.push('[메일 — 최신순. 날짜는 메일 받은 날이지 기한이 아니다. ▶ 뒤의 📦 는 그 뒤에 재고를 찾았거나 물건이 들어왔다는 소식이다 — 그 일을 아직 부족하다·못 만든다고 하지 마라. 💬 답 옴 은 부탁받은 쪽이 답한 것이다 — "회신이 없다" 고 하지 말고 그 답에 적힌 날짜·내용으로 말하라. ▶ 는 같은 줄기의 뒤 소식이니 그것으로 풀렸으면 지금 문제로 꼽지 마라. 📝 는 같은 일의 뒤 메일에 적힌 결론·원인이니, 그것이 있으면 앞 메일의 서로 다른 의견보다 먼저 쓰고 "합의가 없다" 고 하지 마라]\n' + SHOW.map(function (o) { return o.x; }).join('\n'));
        // [2026-12-28 실측] "답을 안 줘서 멈춘 일" 은 약속·회신 도구를 부를 때와 메일 묶음만 볼 때 답이 달랐다 → 같은 목록을 늘 맨 앞에 싣는다
        var ow9 = /답\S{0,2}\s*(을|를|이|도)?\s*\S{0,4}\s*(안|못|없|늦)|회신|기다리/.test(s), wa9 = window._qaWaitDir9(s) || /부탁|요청(해|한|했)|잊|까먹|안\s*(온|왔|들어)|못\s*받|받기로|받아야/.test(s);
        if ((ow9 || wa9) && window._qaCommitmentsTool) { try { var cm9 = await window._qaCommitmentsTool({ q: wa9 && !/우리가?\s*답/.test(s) ? '전체 프로젝트 우리가 요청한 회신 받아야 할 것' : '전체 프로젝트 우리가 줘야 할 회신' }), k9 = String(cm9 && cm9.summary || ''), p9 = k9.indexOf('▶'); if (p9 >= 0) out.unshift('[이 질문의 답은 이 목록에서 고른다 — 보낸 사람·받는 사람과 뒤 메일을 코드로 맞춰 본 것이다. 아래 다른 메일(사내 메일 포함)은 이 목록의 일을 설명할 때만 쓰고, 목록에 없는 일을 답 안 한 것·안 온 것으로 더하지 마라. 건수는 제목의 수를 그대로 쓰고, 기한 지난 것은 빠짐없이 적어라. 줄 끝에 "편지함에 뒤에 온 글" 이 있으면 그 글이 답인지 읽고 가려, 답이면 빼고 모르면 "온 글이 있으니 확인" 이라고 적어라. 감사 인사나 예약 알림은 기다릴 일이 아니니 빼라. "답이 없다" 고 단정하지 말고 "답 메일이 안 보임" 이라고 적어라(전화로 끝났거나 동료만 받았을 수 있다). 부탁한 분이 사용자가 아니면 줄 끝에 "여쭤볼 분: ○○ 님" 을 붙여라. 같은 분이 같은 업체에 여러 번 부탁했으면 가장 늦은 부탁 한 줄로 묶어라]\n' + k9.slice(p9).split('\n■')[0].slice(0, 7000)); } catch (e) { console.warn('[문답] 약속 목록', e); } }
        return out.join('\n\n').slice(0, T.maxChars) + '\n\n[답하는 법] 첫 줄에 결론을 단정해서 쓴다. "어떤 건을 말씀하시는지"·"번호로 알려 주세요" 처럼 되묻는 것으로 답을 대신하지 마라 — 위에서 찾은 것이 답이다. 프로젝트는 [ ] 안의 이름 그대로 적고, 이름에 없는 고객사를 앞에 붙이지 마라. 도구를 쓰지 않았으면 "나머지 프로젝트는 보지 못했다" 고 쓰지 마라(위 자료가 전부를 본 것이다). 길이: 바쁜 사람이 한 화면에서 읽게 1,000자 안팎으로 쓴다. 물은 것에 맞는 것만 많아야 다섯 가지, 하나에 두세 줄(무엇이 · 언제 · 누가 하면 되는지)로 적고, "그 밖에" 는 꼭 필요할 때만 한 줄에 세 개까지. 한 메일에 나란히 적힌 두 가지를 까닭과 결과로 잇지 마라 — 원문에 "때문에·따라·로 인해" 가 있을 때만 이어 쓴다. 같은 일을 여러 항목에 나눠 되풀이하지 마라. 날짜를 적을 때는 누가 정한 날짜인지(고객 요청·우리 목표·협력사 예상) 자료에 적힌 대로만 쓰고, 적혀 있지 않으면 누구 것이라고 하지 마라.';
    };
    // 되묻는 답(번호로 고르기·어느 프로젝트인지)에는 AI 를 끼우지 않는다 — 고를 것이 묻힌다
    window._qaIsAsking = function (t) { return /번호로\s*(답해|골라|말해)|선택해\s*주세요|골라\s*주세요|어느\s*(프로젝트|것|쪽)[^\n]{0,20}(인가요|할까요|건가요|정리할까요)/.test(String(t || '').slice(0, 1500)); };
    // 근거 없는 줄만 뺀다 — 첫 줄(결론)이 걸리면 통째로 버린다. 반환 { text, cut }
    //    [2026-12-27 실측] '12/23' 과 '2026-12-23', 앱 자료의 날짜에서 센 '4일 지남·D-60' 을 근거 없다고 보고 맞는 줄 8개를 버렸다 → 날짜는 월-일로 맞추고 날수는 오늘과의 차이로 확인
    window._qaDeepFacts = function (src) {
        var S = String(src || '').replace(/(\d),(?=\d{3})/g, '$1'), F = { s: S, md: {}, n: {}, gap: {} }, y = new Date().getFullYear(), t0 = new Date(); t0.setHours(0, 0, 0, 0);
        var add = function (yy, m, d) { m = +m; d = +d; if (m < 1 || m > 12 || d < 1 || d > 31) return; F.md[m + '-' + d] = 1; (yy ? [+yy < 100 ? 2000 + +yy : +yy] : [y - 1, y, y + 1]).forEach(function (Y) { var g = Math.round((new Date(Y, m - 1, d) - t0) / 864e5); if (Math.abs(g) < 1200) { F.gap[Math.abs(g)] = 1; } }); };
        S.replace(/(\d{4}|\d{2})[-.](\d{1,2})[-.](\d{1,2})(?!\d)/g, function (a, yy, m, d) { add(yy, m, d); return a; });
        S.replace(/(^|[^\d\/.])(\d{1,2})\/(\d{1,2})(?![\d\/])/g, function (a, b, m, d) { add('', m, d); return a; }); S.replace(/(\d{1,2})월\s*(\d{1,2})일/g, function (a, m, d) { add('', m, d); return a; });
        (S.match(/\d+(?:\.\d+)?/g) || []).forEach(function (n) { F.n[n] = 1; F.n[String(parseFloat(n))] = 1; });
        return F;
    };
    window._qaDeepLineOk = function (line, F) {
        var t = String(line || '').replace(/(\d),(?=\d{3})/g, '$1'), ok = true, md = function (a, m, d) { if (!F.md[+m + '-' + +d]) ok = false; return ' '; };
        t = t.replace(/#G\d+|\b[A-Z]{2,}[A-Z0-9]*-\d+\b/g, function (k) { if (F.s.indexOf(k) < 0) ok = false; return ' '; });
        t = t.replace(/\d{4}[-.](\d{1,2})[-.](\d{1,2})(?!\d)/g, md).replace(/(\d{1,2})월\s*(\d{1,2})일/g, md).replace(/(^|[^\d\/.])(\d{1,2})\/(\d{1,2})(?![\d\/])/g, function (a, b, m, d) { return md(a, m, d); });
        t = t.replace(/D-(\d+)|(\d+)\s*일\s*(?=째|지|전|남|넘|늦|뒤|경과|이상|동안)/g, function (a, x, z) { var n = x || z; if (!F.n[n] && !F.gap[+n] && +n > 9) ok = false; return ' '; });
        (t.match(/\d+(?:\.\d+)?/g) || []).forEach(function (n) { if (n.length > 1 && !F.n[n] && !F.n[String(parseFloat(n))]) ok = false; });
        return ok;
    };
    window._qaDeepGround = function (sum, src) {
        var F = window._qaDeepFacts(src), A = String(sum || '').split('\n'), f = A.findIndex(function (l) { return l.trim(); }), n = 0;
        if (f < 0) return { text: '', cut: A.length };
        // 결론 줄만 걸렸으면 맞는 내용이 넉넉히(3줄 이상) 남을 때 그것만 살린다
        if (!window._qaDeepLineOk(A[f], F)) {
            if (A.slice(f + 1).filter(function (l) { return /^\s*([-•]|\d+[.)])/.test(l) && window._qaDeepLineOk(l.replace(/^\s*\d+[.)]\s*/, ''), F); }).length < 3) return { text: '', cut: A.length };
            A[f] = '**앱 자료로 확인되는 것만 정리했습니다.**'; n = 1;
        }
        var B = A.filter(function (l) { if (!l.trim() || window._qaDeepLineOk(l.replace(/^\s*\d+[.)]\s*/, ''), F)) return true; n++; return false; });
        // 아래 내용이 다 빠진 소제목은 같이 뺀다
        B = B.filter(function (l, k) { if (!/^\s*(\*\*[^*]+\*\*:?|#+\s.*)\s*$/.test(l) || k === B.findIndex(function (x) { return x.trim(); })) return true; for (var z = k + 1; z < B.length; z++) if (B[z].trim()) return !/^\s*(\*\*[^*]+\*\*:?|#+\s.*)\s*$/.test(B[z]); return false; });
        return { text: B.join('\n').replace(/\n{3,}/g, '\n\n').trim(), cut: n };
    };
    // 📅 [2026-12-27 실측] 정리하는 AI 가 오늘이 며칠인지 몰라 지난 마감(12/8)을 "임박" 이라 했다 → 자료 앞에 오늘 날짜와 날짜 읽는 법을 붙인다
    // [2026-12-28 실측] AI 가 묻는 사람을 남처럼 적었다("<본인>과 함께 확인하기") → 이름은 실행할 때 주소록에서 읽는다
    window._qaAskerLine = function () {
        var k = String((window._dailyMyKey && window._dailyMyKey()) || window._appUserKey || window._nasAccount || '').toLowerCase(), a = k && ((window.tabData || {}).addressBook || []).filter(function (x) { return String(x.email || '').toLowerCase().indexOf(k + '@') === 0; })[0], n = a && String(a.name || '').trim();
        return n ? '[묻는 사람] ' + n + (a.dept ? '(' + String(a.dept).split(',')[0] + ')' : '') + ' — 지금 질문한 본인이다. 이 사람의 이름을 적을 자리에서만 이름 대신 "본인" 이라고 쓰고("직접이" 처럼 쓰지 말고, 다른 문장에 "본인" 을 끼워 넣지 마라), "' + n + '과 함께"·"' + n + '에게 확인" 처럼 남으로 적지 마라. "내·나·제" 는 이 사람이다.\n' : '';
    };
    window._qaTodayLine = function () { return window._qaTodayLine0() + window._qaAskerLine(); };
    window._qaTodayLine0 = function () { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return '[오늘] ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '(' + '일월화수목금토'.charAt(d.getDay()) + ') — 이 날짜보다 앞선 마감은 "지남", 뒤면 "남음" 이다. 이 말은 마감·예정일이 지났는지 헷갈릴 때만 쓰고, 메일 보낸 날·"며칠째" 옆에는 붙이지 마라. 지난 날짜를 "임박"·"예정" 이라 쓰지 말고, 일주일 넘게 남은 날짜를 "직전"·"임박" 이라 쓰지 마라. 기한이 글에 적히지 않은 일은 "지났다" 고 하지 말고 "기한 안 적힘" 이라고만 써라(메일 받은 날은 기한이 아니다). 메일의 할 일은 그 메일을 받은 때의 부탁이다 — 2주 넘은 것은 "회신 대기"·"남아 있음" 이라 단정하지 말고 "그때 부탁했고 지금 상태는 자료에 없음" 이라고 써라. 자료에 같은 부품·같은 일의 뒤 소식(등록·변경·승인 완료)이 있으면 그것을 먼저 써라. 연도가 없는 앞으로의 일정은 오늘 뒤에 오는 해로 읽고, 글에 지난 해로 적힌 앞으로의 일정은 오타로 보인다고 밝혀라.\n\n'; };
    var DEEP_SYS = '너는 코텍(KORTEK, 산업용 디스플레이 제조사)의 노련한 프로젝트 매니저다. 바쁜 팀장·PM 이 읽고 바로 움직일 수 있게 [질문]에 답한다.\n'
        + '근거는 [앱 자료]뿐이다(코드가 찾은 답 + 프로젝트의 단계·업무·메일 요약). 메일끼리 말이 다르면 가장 최근 것을 따르고 그렇다고 적는다.\n'
        + '형식:\n- 첫 줄: 물은 것에 대한 결론 한두 문장을 **굵게**.\n- **지금 상태**: 핵심 사실 2~4줄. 사실마다 날짜와 누구(보낸 사람·담당)를 붙인다.\n'
        + '- **왜 / 걸린 것**: 원인이나 막힌 이유를 서로 이어서 설명한다. 자료에 적힌 원인과 네 추정을 구분하고 추정에는 "(추정)" 을 붙인다.\n- **다음에 할 일**: 번호 매긴 1~3개. 누가 무엇을 언제까지(날짜는 자료에 있을 때만).\n'
        + '- 자료에 없어 답 못 하는 부분이 있으면 마지막에 "확인 필요:" 한 줄.\n'
        + '맨 앞의 코드가 찾은 답에 순위·건수·날수가 있으면 그것이 맞다. 순서를 바꾸거나 그 안에 있는 것을 순위 밖이라고 쓰지 마라. "○○ 까지 며칠" 은 오늘부터 남은 날이다.\n'
        + '규칙: 물은 것과 상관없는 구역은 뺀다. 여러 이슈를 섞지 말고 질문이 가리키는 것부터. 자료에 없는 숫자·날짜·이름·번호를 쓰지 말고, 직접 센 건수도 쓰지 마라. 끝났다는 글이 없으면 끝난 일로 쓰지 마라. 표를 옮기지 마라. 머리말·인사 없이 한국어로.';
    window._qaDeepFreeOn = function () {
        try {
            if (window._qaPolishOn() || localStorage.getItem('gantt_qa_deep_free_off') === '1' || localStorage.getItem('gantt_qa_agent_off') === '1' || window._qaAiBlockedForTest) return false;
            var p = window.getActiveAiProvider && window.getActiveAiProvider(); if (!window.QA_DEEP.free.chars[p] || !window.getActiveAiKey || !window.getActiveAiKey()) return false;
            var u = JSON.parse(localStorage.getItem('gantt_qa_deep_free_v1') || '{}'); return u.d !== new Date().toDateString() || u.n < window.QA_DEEP.free.dailyMax;
        } catch (e) { return false; }
    };
    // 무료 제공사로 같은 글을 쓰게 한다 — Claude 응답 모양으로 돌려준다
    window._qaDeepFree = async function (q, txt, pack) {
        var p = window.getActiveAiProvider(), max = window.QA_DEEP.free.chars[p] || 9000, u = {}; if (!window.callAiBackend || !window._extractGanttQaAiText) return null;
        try { u = JSON.parse(localStorage.getItem('gantt_qa_deep_free_v1') || '{}'); } catch (e) { u = {}; }
        var d = new Date().toDateString(); u = u.d === d ? u : { d: d, n: 0 }; u.n++; try { localStorage.setItem('gantt_qa_deep_free_v1', JSON.stringify(u)); } catch (e) { }
        var r = await window.callAiBackend(window.getActiveAiKey(), DEEP_SYS + '\n\n' + window._qaTodayLine() + '[앱 자료]\n' + (String(txt || '').slice(0, Math.round(max * 0.3)) + '\n\n' + pack).slice(0, max) + '\n\n[질문]\n' + q, { feature: '🔬 문답 깊은 답', question: q });
        if (!r || !r.ok) throw r && r.error || new Error('무료 AI 응답 없음');
        var t = window._extractGanttQaAiText(r); if (!t || t === '(빈 응답)') return null;
        return { stop_reason: 'end_turn', content: [{ type: 'text', text: t }], usage: null, model9: r.modelUsed || p };
    };
    function OLD_BELOW9(p) { return /편지함에 온 글 —|같은 때에 쓴 글 —/.test(String(p || '')) ? '_아래는 앱에 저장된 메일만으로 만든 자료라 편지함의 새 글이 빠져 있습니다. 날짜나 상태가 다르면 위 답이 더 새 소식입니다._\n\n' : ''; }
    window._qaDeepAnswer = async function (q, txt, pack) {
        var D = window.QA_DEEP, cl = window._qaPolishOn() ? await client() : null, model = window._aiProviderPreferredModel ? window._aiProviderPreferredModel('claude') : 'claude-haiku-5-5';
        var les = window._qaLessonsText ? await window._qaLessonsText(q) : ''; if (les) pack = les + '\n\n' + pack;   // 📘 사람이 가르친 교훈(js/145)
        var src = String(txt || '').slice(0, window.QA_POLISH.maxInput) + '\n\n' + pack;
        if (window._qaApvNow9) { txt = await window._qaApvNow9(txt); pack = await window._qaApvNow9(pack); }
        if (window._qaApvOld9) { txt = window._qaApvOld9(txt); pack = window._qaApvOld9(pack); }
        var r = !cl ? await window._qaDeepFree(q, txt, pack) : await cl.messages.create({ model: model, max_tokens: D.maxTokens, output_config: { effort: D.effort }, system: DEEP_SYS + window._qaAskNote9(q), messages: [{ role: 'user', content: window._qaTodayLine() + '[앱 자료]\n' + src + '\n\n[질문]\n' + window._qaAskMark9(q) }] });
        if (!r || r.stop_reason === 'refusal' || r.stop_reason === 'max_tokens') return '';
        var G = window._qaDeepGround((r.content || []).filter(function (b) { return b && b.type === 'text'; }).map(function (b) { return b.text; }).join('').trim(), window._qaTodayLine() + src + '\n' + q);
        if (G.cut) { try { if (window._issueLog) window._issueLog('qa-deep-ungrounded', { q: String(q).slice(0, 80), cut: G.cut, all: !G.text }); } catch (e) { } }
        if (r.model9) model = r.model9;
        window._qaDeepLast = { q: q, model: model, usage: r.usage, cut: G.cut, pack: pack.length, at: Date.now() };
        return G.text ? '🧠 ' + G.text + '\n\n---\n' + OLD_BELOW9(pack) + txt + '\n\n_🧠 위 답은 ' + model + ' 가 아래 자료와 프로젝트의 최근 메일·일정을 읽고 썼습니다' + (G.cut ? ' (근거를 못 찾은 ' + G.cut + '줄은 뺐습니다)' : '') + '_' : '';
    };
    // 🔁 [2026-12-27 실측] "27 UHD 터치 업체 누구" → "저장된 BOM 에 없다" 로 끝났는데 메일에는 있었다 → 코드가 못 찾은 답이면 에이전트가 다른 곳까지 한 번 더 찾는다.
    //    건수를 묻는 말(몇 통·몇 건)은 0이 답이라 그대로 둔다. Claude 를 고른 사람만. 어휘·수치는 QA_RETRY(데이터), 끄기 gantt_qa_retry_off=1
    window.QA_RETRY = window.QA_RETRY || {
        re: /든\s*(부품|업무|메일|줄)[이가]?\s*없|에\s*없다|찾지\s*못|못\s*찾|저장된\s*BOM\s*이\s*없|요청\s*\*{0,2}0건|메일\s*0건|적힌\s*(것|글|메일)이?\s*없|비어\s*있습니다|알\s*수\s*없습니다|판단할\s*수\s*없/,
        notQ: /몇\s*(통|건|개|대|명)|건수|있는지만|재고|sap/i, headChars: 400, maxChars: 1500, timeoutSec: 45
    };
    window._qaNotFound = function (q, t) {
        var R = window.QA_RETRY; try { if (window._qaClaudeAgentOn() !== 'claude' || localStorage.getItem('gantt_qa_retry_off') === '1') return false; } catch (e) { return false; }
        if (window._qaFinal9(t)) return false;
        if (/^\s*(🔖 📤|📧 \*\*(오늘|어제|그제))/.test(String(t || ''))) return false;   /* 보낸 메일은 코드가 편지함까지 다 봤다 — AI 가 다시 찾아 답이 둘로 나왔다(2026-12-29 실측) */
        /* 🔖·📘 답은 첫 줄이 답이다 — 끝의 주의 글('…는 알 수 없습니다')을 못 찾은 답으로 읽어 같은 답을 AI 가 한 번 더 썼다(2026-12-28 실측). 표·목록이 있으면 찾은 것이다 */ if (typeof t === 'string' && /^\s*(🔖|📘)/.test(t) && (/\n\s*(\||- |\d+\. )/.test(t) || !R.re.test(t.trim().split('\n')[0]))) return false;
        return typeof t === 'string' && t.length < R.maxChars && R.re.test(t.slice(0, R.headChars)) && !/적는\s*칸이\s*없/.test(t.slice(0, R.headChars)) /* 앱에 칸 자체가 없으면 다시 찾아도 없다 — 상관없는 메일만 늘어놓았다 */ && !/^\s*🔖[\s\S]*\n(- |\d+\. )/.test(t) /* 목록을 보여 준 답은 첫 줄이 0건이어도 답이다 */ && !R.notQ.test(String(q || '')) && !window._qaIsAsking(t) && typeof window._qaAgentLoop === 'function';
    };
    /* 이름을 js/109 의 "답 없는 메일" 함수와 겹치게 지어 그 답을 덮고 있었다(2026-12-28) */ window._qaSaysNoData = function (s) { var l = String(s || '').replace(/^🧠\s*/, '').split('\n').filter(function (x) { return x.trim(); })[0] || ''; return /자료(에|에는|에선|로는|만으로는)?\s*[^.]{0,40}(없다|없습니다|없음|알\s*수\s*없|답할\s*수\s*없|확인할\s*수\s*없|나오지\s*않)/.test(l); };
    window._qaRetryByAgent = async function (q, t) {
        var ua = window._qaUserAsked, q0 = ua && Date.now() - ua.at < 120000 ? ua.q : q;
        try {
            var H = (window._ganttQaHistory || []).filter(function (m) { return m && !m.pending; }), ev = '';
            if (String(q0 || '').length < 300) { try { ev = await window._qaDeepPack(q0) || (q !== q0 ? await window._qaDeepPack(q) : '') || await window._qaTeamPack(q0); } catch (e0) { ev = ''; } }
            var r = await Promise.race([window._qaAgentLoop(q0, { provider: 'claude', priorHistory: H, evidence: '[먼저 찾아본 곳의 결과 — 여기엔 없었다. 다른 곳(메일·앱 자료·부품 라이브러리·다른 프로젝트)을 찾아라]\n' + t.slice(0, 1200) + (ev ? '\n\n' + ev : '') }), new Promise(function (ok) { setTimeout(function () { ok(null); }, window.QA_RETRY.timeoutSec * 1000); })]);
            return r && r.reply && !r.draft ? r.reply + (/^\s*📮 앞 답의 \d+번째 줄[^\n]*찾지 못했습니다/.test(t) ? '' /* 위에서 찾았는데 아래에 '못 찾았다' 가 붙어 정반대로 읽혔다(2026-12-30) */ : '\n\n---\n' + OLD_BELOW9(ev) + t) : '';
        } catch (e) { try { if (window._issueLog) window._issueLog('qa-retry-fail', { err: String(e && e.message || e).slice(0, 160) }); } catch (e2) { } return ''; }
    };
    // 👋 처음 보는 사람에게 하는 설명 — [2026-12-28 실측] 개요에 용도·시장·연간 수량·납품 목표가 다 있는데 AI 는 부품 번호와 업무 건수만 늘어놓았다 → 개요 사실을 먼저 주고 읽는 사람을 밝힌다
    var NEWBIE_RE = /신입|처음\s*(맡|온|보는)|새로\s*(온|오는|들어온|맡은)|새\s*(사람|팀원|담당)\S*\s*(한테|에게|께)|쉽게\s*(설명|말|알려)/;
    var NEWBIE_NOTE = '\n(읽는 사람: 이 프로젝트를 처음 보는 사람. 쉬운 말로 15줄 안에 — 무엇을 누구에게 왜 만드는지, 지금 어느 단계인지, 가장 큰 걱정 두세 가지, 누구에게 물으면 되는지 차례로. 부품 번호·JIRA 번호·결재 번호는 꼭 필요한 것만 쓰고, 전문 말은 처음 나올 때 괄호로 짧게 푼다. 뜻을 모르는 약자는 풀지 않는다.)';
    window._qaNewbieIs = function (q) { return NEWBIE_RE.test(String(q || '')); };
    window._qaNewbiePack = async function (q) {
        var men = window._qaProjMentioned ? await window._qaProjMentioned(q) : null, g = await window._qaSourcesFor(men ? q : '이 프로젝트'), SS = (g && g.srcs || []).filter(function (x) { return x && x.gd; });
        var S = (men ? SS : SS.filter(function (x) { return x.open; }))[0]; if (!S || (men && SS.length > 1)) return null;
        var td = S.td || (S.open ? window.tabData : null) || {}, m = S.meta || {}, u = td.summary || {}, v = function (x) { return String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, 160); }, name = String(S.file || '').replace(/\.json$/i, '');
        var today = new Date(new Date().getTime() + 9 * 36e5).toISOString().slice(0, 10), ms = u.milestones || {}, MN = { '기획Start': '기획 시작', '기획Finish': '기획 끝', ProtoDR: '시제품 검토(Proto DR)', ESStart: 'ES 시작', ESEnd: 'ES 끝', DVR: 'DVR', PPStart: 'PP 시작', PPEnd: 'PP 끝', PRA: 'PRA' };
        var L = ['[개요 — 처음 보는 사람에게 먼저 말할 것]', '프로젝트: ' + name + ' · 고객: ' + v(m.고객사) + (m.인치 ? ' · 화면 ' + v(m.인치) + '인치' : '') + ' · 팀 ' + v(m.팀) + ' · 총괄(PM) ' + v(m.프로젝트담당자)];
        if (v(u.purpose)) L.push('무엇을 왜(개요에 적힌 목적): ' + v(u.purpose)); if (v(u.background)) L.push('배경: ' + v(u.background)); if (v(u.volume)) L.push('예상 수량: ' + v(u.volume)); if (v(u.mpDate)) L.push('양산·납품 목표: ' + v(u.mpDate));
        var md = (td.projectModels || m.models || []).filter(function (x) { return x && (x.KTKPN || x.고객모델내역); }).map(function (x) { return [v(x.unitId), v(x.고객모델내역), v(x.KTKPN)].filter(Boolean).join(' / '); });
        if (md.length) L.push('모델 ' + md.length + '개(이름 / 고객이 적은 내역 / 사내 번호):\n- ' + md.join('\n- '));
        var past = [], next = []; Object.keys(MN).forEach(function (k) { var x = ms[k] || {}, a = String(x.actualDate || '').slice(0, 10), d = String(x.date || '').slice(0, 10); if (a && a <= today) past.push(MN[k] + ' ' + a); else if (a || d) next.push(MN[k] + ' ' + (d ? '계획 ' + d : '') + (a ? ' · 다시 잡은 예정 ' + a : '')); });
        if (past.length) L.push('지난 단계: ' + past.join(', ')); if (next.length) L.push('앞으로(아직 안 된 것): ' + next.join(', '));
        var ro = [['HW담당자', '회로'], ['FW담당자', '펌웨어'], ['기구담당자', '기구'], ['TSP담당자', '터치'], ['Module담당자', '모듈'], ['Tooling담당자', '금형']].filter(function (x) { return v(m[x[0]]); }).map(function (x) { return x[1] + ' ' + v(m[x[0]]); }); if (ro.length) L.push('누구에게 물을지: ' + ro.join(' · '));
        var deep = ''; try { deep = await window._qaDeepPack(name + ' 프로젝트 지금 상황'); } catch (e) { deep = ''; }
        return { q: String(q) + NEWBIE_NOTE + '\n(업무 건수·지연 건수를 세어 늘어놓지 말고, 표를 만들지 않는다. 날짜 순서가 이상한 것 같은 자료 점검은 말하지 않는다. 개요의 목적·수량·납품 목표는 꼭 넣는다.)', ev: L.join('\n') + (deep ? '\n\n' + deep : '') };
    };
    // ✂️ 앞 답 한 장만 넘겨 줄이기·번역에 쓰는 한 번 부르기(js/109 _qaReshape9) — Claude 를 고르지 않은 사람은 고른 제공사로
    // 📅 [2026-12-28 실측] AI 가 1월 8일을 목요일이라 했다(금요일) — 날짜 옆 괄호 요일은 코드가 달력으로 바로잡는다
    window._qaFixDow9 = function (t) {
        var W = '일월화수목금토', n = new Date(), fx = function (y, m, d) { m = +m; d = +d; if (m < 1 || m > 12 || d < 1 || d > 31) return ''; if (!y) { y = n.getFullYear(); var df = m - 1 - n.getMonth(); if (df < -6) y++; else if (df > 6) y--; } var x = new Date(+y, m - 1, d); return x.getMonth() === m - 1 ? W.charAt(x.getDay()) : ''; };
        return String(t).replace(/((?:(20\d\d)[-.\/년]\s*)?(\d{1,2})(?:[-\/]|월\s*)(\d{1,2})일?\s*\()([일월화수목금토])(요일)?(?=[),\s])/g, function (a, h, y, m, d, w, k) { var c = fx(y, m, d); return c ? h + c + (k || '') : a; });
    };
    window._qaPlainAi9 = async function (sys, text, max9) {
        if (window._qaPolishOn && window._qaPolishOn()) {
            var cl = await client(), r = await cl.messages.create({ model: window._aiProviderPreferredModel ? window._aiProviderPreferredModel('claude') : 'claude-haiku-5-5', max_tokens: max9 || 3000, output_config: { effort: 'low' }, system: sys, messages: [{ role: 'user', content: text }] });
            if (!r || r.stop_reason === 'refusal' || r.stop_reason === 'max_tokens') return '';
            return (r.content || []).filter(function (b) { return b && b.type === 'text'; }).map(function (b) { return b.text; }).join('').trim();
        }
        var key = window.getActiveAiKey ? window.getActiveAiKey() : null; if (!key) return '';
        var res = await window.callAiBackend(key, sys + '\n\n' + text, { feature: 'qa-reshape' }); try { return String(window._extractGanttQaAiText ? window._extractGanttQaAiText(res) : '').trim(); } catch (e) { return ''; }
    };
    /** 코드가 답을 다 낸 답 — AI 글을 붙이는 세 곳이 모두 이것을 본다. 위에 붙인 글이 다른 부품 이야기를 결론으로 적었다(2026-12-30 실측) */
    window._qaFinal9 = function (t) { t = String(t || ''); return /앱에 안 담긴 더 새 글/.test(t) || /^\s*(?:ℹ️[^\n]*\n+)?(🔧 \*\*지금 진행 중인 ECO|💲 \*\*[^\n]{1,80}단가는 앱에|📧 \*\*(오늘|어제|그제)은? [^\n]*없습니다|💹 \*\*|🏖 \*\*춘절|⏭ \*\*다음 단계|🛫 \*\*|💰 \*\*[^\n]*판가에서 재료비를 뺀 것|📅 \*\*일정 차이|📅 \*\*[^\n]* — (이번|지난) 주\(|⏳ \*\*[^\n]*까지)/.test(t); };
    window._qaPolishText = async function (q, txt) {
        // 🔖 인증·파일 번호처럼 틀리면 안 되는 목록은 AI 가 고르거나 판단하지 않게 그대로(2026-12-27 실측: 옆 줄 회사 이름을 보고 "이 번호를 쓰면 된다" 고 했다)
        if (window._qaFinal9(txt)) return txt;
        if (window._qaTableOnly9(txt)) return txt;
        if (/^(🔖|📘)|^(📆|🐢) \*\*[^\n]*(계획보다 늦어진 단계|늦어진 까닭)/.test(String(txt || ''))) return txt;   // 📘 = 사용법(이미 짧은 순서라 요약을 붙이면 같은 말이 두 번)
        if (/^📮 \*\*(앞 답의 )?\d+번/.test(String(txt || '')) && !/번역|요약|정리|뭐래|무슨\s*(말|뜻)|해석/.test(q + ' ' + ((window._qaUserAsked || {}).q || ''))) return txt;   // 원문을 보여 달라는 말 — 다시 쓰면 같은 글이 두 번 나온다(2026-12-28)
        if (!txt || typeof txt !== 'string' || /^🧠 /.test(txt) || window._qaIsAsking(txt)) return txt;
        var P = window.QA_POLISH;
        // 앞에서 질문을 바꿔 부르기도 한다("어디가 더 급해" → "일정 비교") — 사용자가 적은 말도 같이 넘긴다
        var ua = window._qaUserAsked, u0 = ua && Date.now() - ua.at < 120000 ? ua.q : '';
        // 번호로 고른 뒤엔 안쪽 표시('히스토리 ▸고르기1')가 질문으로 온다 — 표시를 AI 에 그대로 주면 번호를 다른 표에서 찾는다
        if (/▸고르기/.test(q)) { q = '[앱 자료] 에 정리된 그 이슈(맨 앞 제목)를 원인부터 지금 상태, 다음에 할 일까지 정리해 줘'; u0 = ''; }
        var qAll = u0 && u0 !== String(q).trim() ? q + '\n(사용자가 적은 말: ' + u0.slice(0, 300) + ')' : q;
        if (NEWBIE_RE.test(u0 || q)) qAll += NEWBIE_NOTE;
        if (window._qaDeepQ(q) || (u0 && window._qaDeepQ(u0))) {
            try { var pack = await window._qaDeepPack(q), deep = pack ? await window._qaDeepAnswer(qAll, txt, pack) : ''; if (deep && window._qaSaysNoData(deep) && window._qaPolishOn()) { var rd = await window._qaRetryByAgent(q, txt); if (rd) return rd; } if (deep) return deep; }
            catch (e4) { try { if (window._issueLog) window._issueLog('qa-deep-fail', { err: String(e4 && e4.message || e4).slice(0, 160) }); } catch (e5) { } }
        }
        if (!window._qaPolishOn()) return txt;   // 짧은 요약은 Claude 를 고른 사람만(무료 한도를 아낀다)
        if (txt.length < P.minChars && txt.indexOf('|') < 0 || P.skip && P.skip.test(txt)) return txt;
        try {
            var cl = await client(), model = window._aiProviderPreferredModel ? window._aiProviderPreferredModel('claude') : 'claude-haiku-5-5';
            var r = await cl.messages.create({ model: model, max_tokens: P.maxTokens, output_config: { effort: P.effort },
                system: '너는 코텍(KORTEK) 사내 업무 앱의 문답 정리기다. [앱 자료]는 앱이 이미 찾은 사실이다. 그 자료만 근거로 [질문]에 답한다.\n'
                    + '- 첫 줄: 물은 것에 대한 답 한 줄을 **굵게**(예: 언제·몇·누구·있다/없다·얼마). 자료로 답할 수 없으면 "자료에 없다" 고 쓴다.\n'
                    + '- 그 아래 핵심 근거 2~4줄(글머리표). 판단이 필요한 질문이면 자료에 근거한 짧은 의견 한 줄을 "판단:" 으로.\n'
                    + '- 약어의 뜻을 짐작해 풀지 마라(예: LNW LV 는 나라 이름이 아니다). "판단:" 은 자료에 적힌 것끼리 견준 말만 — 무엇을 쓰면 된다·문제없다처럼 결정을 대신하지 마라.\n'
                    + '- 자료에 없는 숫자·날짜·이름·번호를 쓰지 마라. 표·목록을 다시 옮기지 마라(자료는 아래에 그대로 붙는다). 머리말·인사 없이.' + window._qaAskNote9(q),
                messages: [{ role: 'user', content: window._qaTodayLine() + '[질문]\n' + window._qaAskMark9(qAll) + '\n\n[앱 자료]\n' + txt.slice(0, P.maxInput) }] });
            var sum = (r && r.content || []).filter(function (b) { return b && b.type === 'text'; }).map(function (b) { return b.text; }).join('').trim();
            if (!sum || r.stop_reason === 'refusal') return txt;
            if (r.stop_reason === 'max_tokens') { sum = sum.split('\n').slice(0, -1).join('\n').trim(); if (sum.length < 40) return txt; }   // [2026-12-27 실측] 한도에서 잘려 문장 중간에 끊긴 줄이 보였다 → 끝나지 않은 마지막 줄은 버린다
            // 정리하던 AI 가 "이 자료엔 답이 없다" 고 하면 코드가 엉뚱한 자료를 고른 것이다 → 에이전트가 이어받아 찾는다
            if (window._qaSaysNoData(sum) && !window._qaRetrying) { var rt = await window._qaRetryByAgent(q, txt); if (rt) return rt; }
            if (!window._qaPolishGrounded(sum, window._qaTodayLine() + txt + '\n' + qAll)) { try { if (window._issueLog) window._issueLog('qa-polish-ungrounded', { q: String(q).slice(0, 80) }); } catch (e2) { } return txt; }
            window._qaPolishLast = { q: q, usage: r.usage, at: Date.now() };
            return '🧠 ' + sum + '\n\n---\n' + txt + '\n\n_🧠 맨 위 요약은 ' + model + ' 가 아래 앱 자료로만 썼습니다_';
        } catch (e) {
            try { if (window._issueLog) window._issueLog('qa-polish-fail', { err: String(e && e.message || e).slice(0, 160) }); } catch (e3) { }
            return txt;
        }
    };

    // 🧩 [2026-12-23 실측 — 사용자 "똑같은 질문인데 답변이 없음"] 붙여 넣은 메일에 답장을 써 달라는 질문이 코드 답(js/109)을 건너뛴 뒤에도
    //    그 아래 메일 검색 블록(js/04h)에 걸려 "최근 1일 '연결과' 포함 메일이 없습니다" 로 끝났다 → 어려운 질문(_qaHardQ)은 입구 맨 바깥에서
    //    코드 답 묶음 전체를 건너뛰고 AI 도구 루프로 바로(Claude 사용자는 에이전트, 아니면 예전 AI 도구 루프). 쓰기는 늘 초안 + 확인 버튼.
    (function installHard() {
        if (typeof window.sendGanttQaMessage !== 'function' || typeof window._qaToolLoop !== 'function' || !window._renderGanttQaMessages) { setTimeout(installHard, 1500); return; }
        if (window.sendGanttQaMessage._hardQ) return;
        setTimeout(function () {   // 다른 감싸기가 다 붙은 뒤 맨 바깥에
            var orig = window.sendGanttQaMessage;
            var w = async function () {
                var inp = document.getElementById('gantt-qa-input'), q = inp ? inp.value.trim() : '', kind = q && window._qaHardQ ? window._qaHardQ(q) : '';
                if (!kind || window._ganttQaSending || localStorage.getItem('gantt_qa_hard_off') === '1') return orig.apply(this, arguments);
                await window._qaHardRun(q, q, kind);
            };
            Object.keys(orig).forEach(function (k) { w[k] = orig[k]; }); w._hardQ = 1; window.sendGanttQaMessage = w;
        }, 3000);
    })();

    // 🔬 [2026-12-27 실측] "COSMIC 사출 패임 어떻게 되고 있어" 처럼 js/109 밖의 코드 블록이 목록으로 답하면 AI 가 끼지 않았다 →
    //    입구 맨 바깥에서, 새로 붙은 답이 코드 답이고 프로젝트 상태·원인을 묻는 말이었으면 그 위에 깊은 답을 붙인다. 되묻기·초안·이미 AI 인 답은 그대로.
    /** 🧩 다른 규칙(SAP·납기·기안…)을 모두 건너뛰고 AI 로 바로 — 사람이 친 말(q0)은 대화에, 풀어 쓴 말(q)은 AI 에게.
     *  [2026-12-28 실측] 번호로 고른 줄을 풀어 넣으면 그 줄의 번호·낱말이 SAP 문서 조회·납기 목록·기안 창에 걸렸다 → 고른 부탁은 이 길로(js/109 taskChain9 의 agent) */
    // 📄 [2026-12-28 실측] "인계 메일 써줘" 가 앞 자료의 뒷부분(약속·연락처)을 비웠다 — 앞 대화는 줄여서 넘어간다 → '바로 앞 답의 내용으로' 면 앞 답 전문을 자료로 준다
    // 📋 [2026-12-28 실측] 간트의 결재 줄은 처음 가져온 날의 상태라 '진행중' 18개 가운데 14개가 이미 완료였다 → 자료에 설계변경 번호가 있으면 문서함(제목 찾기 한 번, 0.7초)에서 지금 상태를 붙인다. 못 찾은 것은 '없다' 가 아니라 '모른다'
    var ECO9 = {};
    window._qaEcoNote9 = async function (t) {
        var C = {}; (String(t || '').match(/ECO\d{4}[A-Z]{2}\d{2}/g) || []).forEach(function (c) { C[c] = 1; }); C = Object.keys(C); var ID9 = {}; (String(t || '').match(/document\/\d{5,7}/g) || []).forEach(function (x) { ID9[x.split('/')[1]] = 1; }); ID9 = Object.keys(ID9); if (!C.length && !ID9.length) return '';
        var Y = {}; C.forEach(function (c) { Y[c.slice(3, 5)] = 1; }); if (ID9.length) Y[String(new Date().getFullYear()).slice(2)] = 1;
        await Promise.all(Object.keys(Y).sort().slice(-2).map(async function (y) {
            var h = ECO9[y]; if (h && Date.now() - h.at < 6e5) return;
            try { var j = await Promise.race([fetch('http://127.0.0.1:5000/gw/approval/doclist?box=all&duration=all&searchtype=title&limit=100&keyword=ECO' + y).then(function (r) { return r.json(); }), new Promise(function (z) { setTimeout(z, 6000); })]); if (!j || j.ok === false || !(j.docs || []).length) return; var M = {}; j.docs.forEach(function (d) { (String(d.title).match(/ECO\d{4}[A-Z]{2}\d{2}/g) || []).forEach(function (c) { if (!M[c] || String(d.draftedAt) > M[c].t) M[c] = { id: String(d.id || ''), t: String(d.draftedAt || ''), s: d.status || '', n: d.docNum || '', w: [].concat(d.currentUsers || []).map(function (u) { return u && u.name || u; }).filter(function (u) { return typeof u === 'string'; }).join(', ') }; }); }); ECO9[y] = { at: Date.now(), M: M }; } catch (e) { /* 그룹웨어가 안 되면 붙이지 않는다 */ }
        }));
        ID9.forEach(function (id) { Object.keys(ECO9).forEach(function (y) { Object.keys(ECO9[y].M).forEach(function (c) { if (ECO9[y].M[c].id === id && C.indexOf(c) < 0) C.push(c); }); }); });   // 메일에 번호 대신 그룹웨어 주소만 있는 것도
        var ok = [], no = []; C.slice(0, 40).forEach(function (c) { var h = ECO9[c.slice(3, 5)], d = h && h.M[c]; if (d) ok.push(c + (ID9.indexOf(d.id) >= 0 ? '[document/' + d.id + ']' : '') + ' ' + (d.s || '상태 모름') + (d.n ? '(' + d.n + ')' : '') + (d.w && !/완료|반려/.test(d.s) ? ' — ' + d.w + ' 차례' : '')); else if (h) no.push(c); });
        return ok.length ? '\n[설계변경 결재의 지금 상태 — 그룹웨어에서 방금 확인. 위 글의 결재 상태보다 이것이 맞다] ' + ok.join(' · ') + (no.length ? ' · 문서함에서 못 찾아 모르는 것: ' + no.join(', ') : '') : '';
    };
    window._qaPrevFull9 = function (q, H) {
        if (/바로 앞의 두 답/.test(String(q || ''))) { var L2 = (H || window._ganttQaHistory || []).filter(function (m) { return m && m.role !== 'user' && !m.pending && !m.rawHtml && typeof m.text === 'string' && m.text.length > 80; }).slice(-2); return L2.map(function (a, i) { return '[' + (i === L2.length - 1 ? '바로 앞 답' : '그 앞 답') + ' 전문]\n' + a.text.split(/\n+(?:_🧠|---\s*\n🛠|💡)/)[0].slice(0, 6000); }).join('\n\n'); }
        if (!/바로 앞(의)?\s*(답|인계 자료)/.test(String(q || ''))) return ''; var a = (H || window._ganttQaHistory || []).filter(function (m) { return m && m.role !== 'user' && !m.pending && !m.rawHtml && typeof m.text === 'string' && m.text.length > 80; }).pop();
        return a ? '[바로 앞 답 전문 — 이 내용으로 쓴다]\n' + a.text.split(/\n+(?:_🧠|---\s*\n🛠|💡)/)[0].slice(0, 9000) : '';
    };
    window._qaHardRun = async function (q0, q, kind) {
        var H = window._ganttQaHistory = window._ganttQaHistory || [], prior = H.slice();
        H.push({ role: 'user', text: q0 }); var pm = { role: 'ai', text: kind === 'pick' ? '🧭 앞 답에서 고른 것을 찾아 준비하는 중… (AI)' : kind === 'web' ? '🌐 웹과 앱 자료를 찾아 답을 만드는 중… (AI)' : '🧩 붙여 넣은 글을 읽고 앱 자료를 찾아 답을 만드는 중… (AI)', pending: true }; H.push(pm);
        var inp = document.getElementById('gantt-qa-input'); if (inp) inp.value = ''; window._ganttQaSending = true; window._renderGanttQaMessages();
        var tr = null, err = '';
        if (window._qaHardPrep9) { try { q = await window._qaHardPrep9(q); } catch (e) { /* 준비 못 하면 그대로 */ } } try { if (window._qaKnown9 && q.length > 600) q = window._qaKnown9(q, window.globalData); } catch (e) { /* 표시는 덧붙임 */ }
        try { tr = await window._qaToolLoop(q, { priorHistory: prior, onStep: function (t) { pm.text = t; window._renderGanttQaMessages(); } }); } catch (e) { err = String(e && e.message || e).slice(0, 160); }
        window._ganttQaSending = false; pm.pending = false;
        var foot = tr && window._qaToolCallsFooter ? window._qaToolCallsFooter(tr.calls) : '';
        if (tr && tr.draft && tr.draft.ok && !tr.draft.blocked && window._ganttQaShowConfirmButtons) {
            H.splice(H.indexOf(pm), 1);
            var cp = tr.draft.tool && tr.draft.tool.confirmPhrase;
            window._ganttQaShowConfirmButtons(tr.reply + foot, cp ? [{ label: '취소', value: '쓰기취소', style: 'cancel' }] : [{ label: '✅ 실행', value: '쓰기확정 ' + tr.draft.nonce, style: 'confirm' }, { label: '취소', value: '쓰기취소', style: 'cancel' }]);
        } else pm.text = tr && tr.reply ? tr.reply + foot : '⚠️ AI 가 답을 만들지 못했습니다' + (err ? ' — ' + err : '') + '. AI 설정(키)을 확인하거나, 질문을 한 줄로 줄여 물어 주세요.';
        window._renderGanttQaMessages(); if (inp) inp.focus();
        try { if (window._issueLog) window._issueLog('qa-hard-route', { kind: kind, len: q.length, ok: !!(tr && tr.reply) }); } catch (e) { }
    };

    // ⏳ [2026-12-28 실측] 답을 만드는 중에 다음 말을 하면 두 답이 섞이고 앞 답이 "판단 중…" 에서 멈췄다 → 사람이 누르거나 친 말은 앞 답이 끝난 뒤 차례로 보낸다
    //    앱 안에서 다시 부르는 것(버튼·다리·확인 단계)은 그대로 지나간다 — 기다리면 서로를 기다리다 멈춘다. 끄기 gantt_qa_queue_off=1
    window._qaQueue9 = function (orig, ev, maxMs, live) {
        // 사람이 고르기를 기다리는 단계면 줄을 세우지 않는다 — 만드는 중 표시가 있을 때만
        live = live || function (b) { var H = window._ganttQaHistory || [], a = H[H.length - 1]; if (b && (H.length === b.len || Date.now() - b.at < 8e3)) return true;   /* 아직 아무것도 안 보인 때(찾는 중 2~3초)도 만드는 중이다 */ return !!window._ganttQaSending || !!(a && a.role !== 'user' && (a.pending || /중\s*(…|\.\.\.)/.test(String(a.text || '').slice(0, 200)))) || !!(a && a.role === 'user'); };
        var busy = null, wait = [];
        var run = function (self, args) { busy = { at: Date.now(), len: (window._ganttQaHistory || []).length }; var p; try { p = Promise.resolve(orig.apply(self, args)); } catch (e) { p = Promise.reject(e); } var mine = busy; p.catch(function () { }).then(function () { if (busy === mine) busy = null; next(); }); return p; };
        var next = function () { if (busy || !wait.length) return; var x = wait.shift(), inp = document.getElementById('gantt-qa-input'), keep = inp ? inp.value : ''; if (inp) inp.value = x.q; run(null, []); if (inp && keep && !inp.value) inp.value = keep; x.ok(); };
        var w = function () {
            var inp = document.getElementById('gantt-qa-input'), q = inp ? inp.value.trim() : '', e = ev(), hand = !!(e && e.isTrusted);
            if (busy && Date.now() - busy.at > (maxMs || 12e4)) busy = null;
            if (!busy || !hand || !q || !live(busy) || /^(취소|그만|중지|멈춰|stop)/i.test(q) || localStorage.getItem('gantt_qa_queue_off') === '1') return busy ? orig.apply(this, arguments) : run(this, arguments);
            inp.value = ''; if (wait.length >= 3) { inp.value = q; if (window.showToast) window.showToast('앞 질문이 아직 끝나지 않았습니다. 잠시 뒤에 다시 보내 주세요.', 'info'); return Promise.resolve(); }
            if (window.showToast) window.showToast('앞 답이 끝나면 이어서 답하겠습니다: ' + q.slice(0, 40), 'info'); return new Promise(function (ok) { wait.push({ q: q, ok: ok }); });
        };
        return w;
    };
    setTimeout(function installQueue() {
        var f = window.sendGanttQaMessage; if (typeof f !== 'function' || f._queue9) return; var w = window._qaQueue9(f, function () { return window.event; }); Object.keys(f).forEach(function (k) { w[k] = f[k]; }); w._queue9 = 1; window.sendGanttQaMessage = w;
    }, 9000);

    var dpT9 = 0; (function installDeep() {
        if (typeof window.sendGanttQaMessage !== 'function' || (!window.sendGanttQaMessage._hardQ && ++dpT9 < 8) || !window._renderGanttQaMessages) { setTimeout(installDeep, 1500); return; }
        if (window.sendGanttQaMessage._deepQ) return;
        var orig = window.sendGanttQaMessage;
        var w = async function () {
            var inp = document.getElementById('gantt-qa-input'), q = inp ? inp.value.trim() : '', H = window._ganttQaHistory || [], last = H[H.length - 1], ret;
            window._qaUserAsked = q ? { q: q, at: Date.now() } : null;   // 안에서 질문이 바뀌어도 사용자가 적은 말을 알 수 있게
            ret = await orig.apply(this, arguments);
            try {
                if (!q || !(window._qaPolishOn() || window._qaDeepFreeOn()) || !window._qaDeepQ(q) || window._ganttQaSending) return ret;
                H = window._ganttQaHistory || []; var from = last ? H.indexOf(last) + 1 : 0; if (last && !from) return ret;
                var N = H.slice(from).filter(function (m) { return m && m.role === 'ai' && !m.pending; }), all = N.map(function (m) { return String(m.tgText || m.text || ''); }).join('\n');
                if (!N.length || window._qaFinal9(all) || window._qaTableOnly9(all) || /^\s*(🔖|📘)/.test(all) /* 그대로 두기로 한 답 — 안쪽 요약(560줄)과 같은 규칙 */ || all.length < 120 || /🧠|✍️|쓰기확정/.test(all) || N.some(function (m) { return m.buttons || m.confirm; }) || window._qaIsAsking(all) || window._qaPendingWrite) return ret;
                var wait = { role: 'ai', text: '🧠 최근 메일과 일정을 읽고 정리하는 중…', pending: true }; H.splice(H.indexOf(N[0]), 0, wait); window._ganttQaSending = true; window._renderGanttQaMessages();
                var ans = '';
                try { var pack = await window._qaDeepPack(q); if (pack || all.length > 600) ans = await window._qaDeepAnswer(q, all, pack || ''); }
                finally { window._ganttQaSending = false; var k = H.indexOf(wait); if (ans) { wait.text = ans.split('\n\n---\n')[0] + '\n\n_🧠 아래 자료와 프로젝트의 최근 메일·일정을 읽고 AI 가 썼습니다_'; wait.pending = false; } else if (k >= 0) H.splice(k, 1); window._renderGanttQaMessages(); }
            } catch (e) { try { if (window._issueLog) window._issueLog('qa-deep-fail', { err: String(e && e.message || e).slice(0, 160) }); } catch (e2) { } }
            return ret;
        };
        Object.keys(orig).forEach(function (k) { w[k] = orig[k]; }); w._deepQ = 1; window.sendGanttQaMessage = w;
    })();

    window._qaPartNotice9 = function (q) { q = String(q || ''); return q.length < 200 && /단종|EOL|대체|교체|변경|품질|불량/i.test(q) && /메일|안내|공지|알려야|통보/.test(q) && /(?=[A-Z0-9\-.]*\d)(?=[A-Z0-9\-.]*[A-Z])[A-Z0-9][A-Z0-9\-.]{6,}/.test(q); };
    // 예전 도구 루프를 감싼다 — Claude 를 고른 사람만 에이전트, 실패하면 예전 길
    (function install() {
        if (typeof window._qaToolLoop !== 'function') { setTimeout(install, 1500); return; }
        if (window._qaToolLoop._claudeAgent) return;
        var orig = window._qaToolLoop;
        var wrapped = async function (question, opts) {
            if (window._qaClaudeAgentOn()) {
                // 빠진 게 분명한 실행 요청은 예전처럼 먼저 되묻는다(AI 0회)
                var vg = window._qaVagueGuide ? window._qaVagueGuide(question) : '';
                if (vg) return { reply: vg, calls: [] };
                var nb9 = null; if (window._qaNewbieIs(question) && /설명|소개|알려|정리|요약|말해/.test(question) && String(question).length < 200) { try { nb9 = await window._qaNewbiePack(question); } catch (e8) { nb9 = null; } }
                if (nb9) { try { return await window._qaAgentLoop(nb9.q, Object.assign({}, opts, { provider: window._qaClaudeAgentOn(), evidence: nb9.ev })); } catch (e9) { console.warn('[신입 설명] 보통 길로:', e9 && e9.message); } }
                // [2026-12-28 실측] 앱이 덧붙인 지시 때문에 300자를 넘으면 자료를 안 모아 조회 16번·87초가 됐다 → 자료는 사람이 친 말(' — ' 앞)로 모은다
                var sq9 = String(question || ''), hd9 = sq9.split(' — ')[0]; if (sq9.length >= 300 && hd9.length < 60 && !/^["“]/.test(hd9)) sq9 = hd9;
                var ev = ''; if (window._qaDeepQ(sq9) || (sq9.length < 300 && !window._qaWebQ(sq9))) { try { var cy9 = await window._qaCarry9(sq9, (opts && opts.priorHistory) || window._ganttQaHistory); ev = cy9 ? await window._qaDeepPack(cy9 + ' ' + sq9) : ''; if (ev) ev = '[이어 묻는 말이다 — 앞 물음 "' + cy9 + '" 의 제품만 답하라. 다른 프로젝트로 넓히거나 열린 프로젝트로 바꾸지 마라]\n' + ev; else ev = await window._qaDeepPack(sq9) || await window._qaTeamPack(sq9); } catch (e6) { ev = ''; } }   // 🔬 프로젝트 근거를 먼저 준다 — 조회 횟수가 줄고 답이 깊어진다
                try { var ra9 = window._qaIsReplyAsk && window._qaIsReplyAsk(question) ? (window._qaReplyTarget9 ? await window._qaReplyTarget9(question) : '') || await window._qaRowAfter9(question) : ''; if (ra9) ev = ra9 + (ev ? '\n\n' + ev : ''); } catch (e5) { }
                // 🧩 [2026-12-28 실측] 단종 안내 메일이 다른 제품의 부품을 열려 있던 프로젝트에 쓰인다고 적었다 → 부품 번호가 든 안내·메일 부탁이면 쓰는 프로젝트를 코드가 찾아 먼저 준다
                try { var pu9 = window._qaPartNotice9(question) && window._qaPartUse9 ? await window._qaPartUse9(question) : ''; if (pu9) ev = '[이 부품을 쓰는 프로젝트 — 앱이 찾은 것. 받는 고객과 제품은 저장된 부품표에서 찾은 프로젝트로 하고, 메일에만 이름이 나온 프로젝트는 쓰는지 확인되지 않은 곳이니 쓴다고 적지 말고 초안 밖에 "확인 필요" 로 알려라. 열려 있는 프로젝트라고 짐작하지 마라]\n' + pu9 + (ev ? '\n\n' + ev : ''); } catch (e7) { }
                var la9 = window._qaPrevFull9(question, opts && opts.priorHistory); if (la9) ev = la9 + (ev ? '\n\n' + ev : '');
                // [2026-12-28] 한 번 실패하면 바로 예전 길로 갔는데, 그 길은 앞 답 전문·모은 자료를 못 받아 보고가 한 프로젝트로 줄었다 → 자료가 있으면 한 번 더 해 본다
                var st9 = Date.now(), go9 = function () { return window._qaAgentLoop(question, Object.assign({}, opts, { provider: window._qaClaudeAgentOn(), evidence: ev })); };
                try { try { return await go9(); } catch (e0) { if (!ev || Date.now() - st9 > 45e3 || /credit|401|403|api[-_ ]?key|authentication/i.test(String(e0 && e0.message))) throw e0; try { if (window._issueLog) window._issueLog('qa-claude-agent-retry', { err: String(e0 && e0.message || e0).slice(0, 200) }); } catch (e7) { } return await go9(); } }
                catch (e) {
                    console.warn('[Claude 에이전트] 예전 길로:', e && e.message);
                    try { if (window._issueLog) window._issueLog('qa-claude-agent-fail', { err: String(e && e.message || e).slice(0, 200) }); } catch (e2) { }
                }
            }
            return orig.apply(this, arguments);
        };
        wrapped._claudeAgent = 1;
        var dow9 = async function () { var r = await wrapped.apply(this, arguments); if (r && typeof r.reply === 'string' && !r.draft) r.reply = window._qaFixDow9(r.reply); var sn9 = String(window._qaScanNote || ''); /* 프로젝트 목록을 못 읽어 하나만 보고 답한 것을 말하지 않았다(2026-12-30 실측) */ if (sn9 && r && typeof r.reply === 'string') { window._qaScanNote = ''; if (r.reply.indexOf(sn9) < 0) r.reply = sn9 + '\n\n' + r.reply; } return r; }; Object.keys(wrapped).forEach(function (k) { dow9[k] = wrapped[k]; });
        window._qaToolLoop = dow9;
    })();
})();
