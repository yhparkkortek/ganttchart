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
        maxResultChars: 14000, // 도구 결과 하나를 Claude 에 되돌릴 때 글자 상한
        effort: 'medium',
        maxTokens: 16000,
        sdk: 'https://esm.sh/@anthropic-ai/sdk',
        // 🧭 [2026-12-22 실측] Claude 를 골라도 "비교표 만들고 추천해줘"·"원인 후보와 다음 시험 계획 제안해줘" 가 js/109 바로 답하기(사실 목록, AI 0회)에
        //    먼저 잡혀 묻지 않은 목록만 나왔다 → Claude 사용자의 **판단을 묻는 질문**은 바로 답하기를 건너뛰고 에이전트로. 단순 조회는 그대로 코드가.
        synth: /제안|추천|비교\s*표|계획\s*(세워|짜)|전략|원인\s*(후보|추정)|어떻게\s*(해야|하면\s*좋|대응해야)|대책\s*(을|좀)?\s*(세워|제안)|우선\s*순위\s*(정해|매겨)|먼저\s*해야|분석해\s*줘|판단해|검토하면\s*좋|의견\s*(줘|있어)|시나리오|리스크\s*(분석|평가)|정리해서\s*.{0,12}(만들|써|보내)/
    };

    window._qaClaudeAgentOn = function () {
        try {
            if (localStorage.getItem('gantt_qa_agent_off') === '1' || window._qaAiBlockedForTest) return false;
            if (!window.getActiveAiProvider || window.getActiveAiProvider() !== 'claude') return false;
            var cfg = (window.AI_PROVIDERS || {}).claude;
            return !!(cfg && localStorage.getItem(cfg.keyName));
        } catch (e) { return false; }
    };

    var _sdkP = null;
    function client() {
        // 하네스는 window._qaClaudeAgentClient 로 경계(SDK)만 갈아 끼운다
        if (window._qaClaudeAgentClient) return Promise.resolve(window._qaClaudeAgentClient);
        if (!_sdkP) _sdkP = import(window.QA_CLAUDE_AGENT.sdk).then(function (m) { return m.default || m.Anthropic; })
            .catch(function (e) { _sdkP = null; throw e; });
        return _sdkP.then(function (Anthropic) {
            var cfg = window.AI_PROVIDERS.claude;
            return new Anthropic({ apiKey: localStorage.getItem(cfg.keyName), dangerouslyAllowBrowser: true, maxRetries: 1 });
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
            if (p.enum) { s.type = 'string'; s.enum = p.enum.map(String); }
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
        var hist = (P.match(/\n\[최근 대화\]\n[\s\S]*?\n(?=\n|\[)/) || [''])[0];
        var rules = P.split('판단 지침:\n')[1] || '';
        rules = rules.replace(/\(3번 형식\)/g, '').replace(/답\(3번\)/g, '답');
        return '너는 코텍(KORTEK) 사내 업무 앱의 AI 에이전트다. 사내 자료(간트 업무·메일·일일 노트·SAP·그룹웨어·JIRA·인사관리·NAS 문서)는 '
            + '**도구로 조회해야만** 알 수 있다. 필요한 만큼 도구를 여러 번, 결과를 보며 차례로 불러 일을 끝까지 마쳐라 '
            + '(조회 → 판단 → 다음 조회 → 답 또는 실행 초안). 같은 조회를 되풀이하지 마라.\n'
            + '[실행] 이름 앞에 [실행] 이 붙은 도구는 **초안만** 만든다 — 실제 발송·저장은 사람이 확인 화면에서 누른다. 필요한 조회를 마친 뒤 한 번만 불러라.\n'
            + '답은 한국어로, 조회 결과에 글자 그대로 있는 값만 쓴다(없는 번호·이름·날짜를 지어내지 마라). 도구 이름(영문 id)은 답에 쓰지 마라.\n'
            + today + '\n' + hist + '\n판단 지침:\n' + rules;
    }

    function resultText(step) {
        var s = '';
        try { s = window._qaToolResultsText ? window._qaToolResultsText([step]) : JSON.stringify(step); } catch (e) { s = String(step && step.message || ''); }
        var mx = window.QA_CLAUDE_AGENT.maxResultChars;
        return s.length > mx ? s.slice(0, mx) + '\n…(결과가 길어 ' + mx + '자에서 잘랐다)' : s;
    }

    var GATES = { gw: '_gwEnsureLogin', insa: '_insaEnsureLogin', jira: '_jiraEnsureLogin' };

    window._qaClaudeAgentLoop = async function (question, opts) {
        opts = opts || {};
        var C = window.QA_CLAUDE_AGENT, onStep = opts.onStep || function () {};
        var model = window._aiProviderPreferredModel ? window._aiProviderPreferredModel('claude') : 'claude-sonnet-5-5';   // AI 설정에서 Claude 에 고른 모델
        var cl = await client();
        var tools = toolList(), system = systemOf(question, opts.priorHistory);
        var messages = [{ role: 'user', content: String(question || '') }];
        var steps = [], calls = [], gate = {}, nCalls = 0;
        var t0 = Date.now(), usage = { in: 0, out: 0, cache: 0 };
        window._qaLoopQuestion = { q: String(question || ''), at: Date.now() };

        for (var turn = 1; turn <= C.maxTurns; turn++) {
            var last = turn === C.maxTurns || nCalls >= C.maxCalls;
            onStep('🧠 ' + window._t('Claude 에이전트가 ' + (turn === 1 ? '무엇을 할지 판단 중...' : '결과를 보고 다음을 판단 중... (' + turn + '/' + C.maxTurns + ')'),
                'Claude agent ' + (turn === 1 ? 'planning...' : 'reasoning (' + turn + '/' + C.maxTurns + ')')));
            var req = {
                model: model, max_tokens: C.maxTokens, system: system, tools: tools, messages: messages,
                tool_choice: last ? { type: 'none' } : { type: 'auto' },
                output_config: { effort: C.effort },
                cache_control: { type: 'ephemeral' }
            };
            var resp;
            if (/haiku/.test(model)) resp = await cl.messages.create(req);
            else resp = await cl.beta.messages.create(Object.assign({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, req));
            if (resp && resp.usage) { usage.in += resp.usage.input_tokens || 0; usage.out += resp.usage.output_tokens || 0; usage.cache += resp.usage.cache_read_input_tokens || 0; }
            if (!resp || resp.stop_reason === 'refusal') throw new Error('Claude 거절(refusal)');
            messages.push({ role: 'assistant', content: resp.content });   // thinking 블록까지 통째로 되돌린다
            var uses = (resp.content || []).filter(function (b) { return b && b.type === 'tool_use'; });
            var text = (resp.content || []).filter(function (b) { return b && b.type === 'text'; }).map(function (b) { return b.text; }).join('').trim();

            if (resp.stop_reason !== 'tool_use' || !uses.length) {
                if (!text) throw new Error('Claude 빈 답 (' + resp.stop_reason + ')');
                var g = window._qaGroundEmailsInText ? window._qaGroundEmailsInText(text, steps, question) : text;
                if (window._qaStripToolIds) g = window._qaStripToolIds(g);
                window._qaClaudeAgentLast = { model: model, turns: turn, calls: nCalls, ms: Date.now() - t0, usage: usage };
                return { reply: g + '\n\n_🧠 Claude 에이전트(' + model + ') · 조회 ' + nCalls + '회 · ' + Math.round((Date.now() - t0) / 1000) + '초_', calls: calls };
            }

            // ✍️ 실행 도구를 불렀으면 초안을 만들고 끝(실행은 사람이)
            var w = uses.find(function (u) { return !window._qaToolById(u.name) && window._qaWriteToolById && window._qaWriteToolById(u.name); });
            if (w && window._qaMakeWriteDraft) {
                var draft = window._qaMakeWriteDraft(w.name, w.input || {}, { steps: steps, question: question });
                return { draft: draft, calls: calls, reply: (text ? text + '\n\n' : '') + window._qaWriteDraftText(draft) };
            }

            var results = [];
            for (var i = 0; i < uses.length; i++) {
                var u = uses[i], tool = window._qaToolById(u.name), step;
                if (!tool) step = { ok: false, id: u.name, args: u.input || {}, message: '없는 도구다 — 목록의 도구만 쓸 수 있다.' };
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
                        try { step = await window._qaRunTool(u.name, u.input || {}); } catch (e) { step = { ok: false, id: u.name, args: u.input || {}, message: String(e && e.message || e) }; }
                        nCalls++;
                        var c = { id: step.id, args: step.args || {}, ok: step.ok, count: step.count, message: step.message || '' };
                        if (step.ok && (window.QA_ROW_CHIPS || {})[step.id] && Array.isArray(step.rows) && step.rows.length) c.rows = step.rows;
                        if (step.ok && step.data && step.data.visual) c.visual = step.data.visual;
                        calls.push(c);
                        if (window._qaLogToolCall) try { window._qaLogToolCall(question, step); } catch (e) { }
                    }
                }
                steps.push(step);
                results.push({ type: 'tool_result', tool_use_id: u.id, content: resultText(step), is_error: !step.ok });
            }
            messages.push({ role: 'user', content: results });   // 한 메시지에 결과 전부
        }
        throw new Error('턴 상한');
    };

    // 판단을 묻는 질문이면 바로 답하기(js/109)를 건너뛴다 — js/109 가 늦게 _qaFollowupResolve 를 다시 씌울 수 있어 주기적으로 확인
    window._qaClaudeAgentSynth = function (q) { return window._qaClaudeAgentOn() && window.QA_CLAUDE_AGENT.synth.test(String(q || '')); };
    function wrapResolve() {
        var f = window._qaFollowupResolve;
        if (typeof f !== 'function' || f._claudeSynth) return;
        var w = function (q) { if (window._qaClaudeAgentSynth(q)) return null; return f.apply(this, arguments); };
        Object.keys(f).forEach(function (k) { w[k] = f[k]; });   // 붙은 표시(_planner 등) 그대로
        w._claudeSynth = 1;
        window._qaFollowupResolve = w;
    }
    wrapResolve(); setInterval(wrapResolve, 5000);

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
                try { return await window._qaClaudeAgentLoop(question, opts); }
                catch (e) {
                    console.warn('[Claude 에이전트] 예전 길로:', e && e.message);
                    try { if (window._issueLog) window._issueLog('qa-claude-agent-fail', { err: String(e && e.message || e).slice(0, 200) }); } catch (e2) { }
                }
            }
            return orig.apply(this, arguments);
        };
        wrapped._claudeAgent = 1;
        window._qaToolLoop = wrapped;
    })();
})();
