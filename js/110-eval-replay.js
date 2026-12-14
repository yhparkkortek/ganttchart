// ─────────────────────────────────────────────────────────────────────────────
// 🧪 메일 분석 프롬프트 회귀 검증 — 평가셋 리플레이 (2026-12-14 사용자 결정 "A안 Groq로 진행")
//
//  왜: 👍/👎 를 누를 때마다 saveFeedbackLog(js/14b)가 입력(mailRaw)·AI 출력(aiResult)·사람이 고친 정답(userResult)을
//      localStorage 'gantt_prompt_feedback' 에 쌓고 있었는데 **아무도 다시 안 썼다.** 개선 프롬프트 채택(applyImprovedPrompt)은
//      비밀번호만 보고 바로 덮어써서, 새 프롬프트가 지금보다 나빠져도 알 길이 없었다(비교기 없는 오픈루프).
//  무엇: 저장된 케이스 최근 N건을 "지금 프롬프트" 와 "새 프롬프트" 로 다시 돌려 사람 정답과 **코드로** 칸마다 대 보고
//      통과율을 개선 미리보기 창에 보여 준다. 떨어지면 채택 때 한 번 더 묻는다.
//  돈: 한 번 비교 = N건 × 2 = AI 호출 2N회. 메일 분석이 쓰는 Gemini 하루 20회를 안 쓰려고 **Groq 로만** 돌린다
//      (키가 없으면 하지 않는다 — 다른 제공사로 넘어가지 않는다, js/14a `_aiCallProvider`). 사람이 버튼을 눌러야만 돈다.
//  안 하는 것: 프롬프트를 스스로 바꾸지 않는다 · 점수는 AI 가 아니라 코드가 매긴다 · 평가셋은 아직 브라우저마다(팀 공유는 B안)
//  수치는 데이터 EVAL_REPLAY_POLICY. 끄기 localStorage.gantt_eval_replay_off='1'.
// ─────────────────────────────────────────────────────────────────────────────
(function () {
    'use strict';
    if (localStorage.getItem('gantt_eval_replay_off') === '1') return;
    var T = function (k, e) { return window._t ? window._t(k, e) : k; };

    window.EVAL_REPLAY_POLICY = window.EVAL_REPLAY_POLICY || {
        provider: 'groq',          // 리플레이 전용 제공사(메일 분석 한도와 따로)
        maxCases: 10,              // 최근 몇 건(한 번 비교 = 이 수 × 2 회 호출)
        gapMs: 1500,               // 호출 사이 쉼(분당 한도)
        // 칸별 채점: eq = 글자 같음(공백·대소문자 무시), sim = 낱말 겹침 F1 이 문턱 이상
        fields: [
            { key: '업무명',   kind: 'sim', min: 0.5 },
            { key: '개발단계', kind: 'eq' },
            { key: '담당구분', kind: 'eq' },
            { key: '완료일',   kind: 'eq' },
            { key: '상세내용', kind: 'sim', min: 0.4 }
        ]
    };
    var PF_KEY = 'gantt_prompt_feedback';

    function norm(v) { return String(v == null ? '' : v).replace(/\s+/g, '').toLowerCase(); }
    function toks(v) {
        return String(v == null ? '' : v).toLowerCase().replace(/\[[^\]]*\]/g, ' ')
            .split(/[^0-9a-z가-힣]+/).filter(function (w) { return w.length >= 2; });
    }
    function f1(a, b) {
        var A = toks(a), B = toks(b);
        if (!A.length && !B.length) return 1;
        if (!A.length || !B.length) return 0;
        var bag = {}; B.forEach(function (w) { bag[w] = (bag[w] || 0) + 1; });
        var hit = 0; A.forEach(function (w) { if (bag[w]) { hit++; bag[w]--; } });
        return (2 * hit) / (A.length + B.length);
    }
    /** 한 케이스 채점 — 정답(userResult)에 그 칸이 있을 때만 센다 */
    window._evalScoreCase = function (got, gold) {
        var P = window.EVAL_REPLAY_POLICY, per = {}, pass = true, n = 0;
        P.fields.forEach(function (f) {
            if (!gold || gold[f.key] === undefined || gold[f.key] === null || String(gold[f.key]).trim() === '') return;
            n++;
            var ok = !got ? false : f.kind === 'eq' ? norm(got[f.key]) === norm(gold[f.key]) : f1(got[f.key], gold[f.key]) >= (f.min || 0.5);
            per[f.key] = ok; if (!ok) pass = false;
        });
        return { pass: n > 0 && pass, per: per, n: n };
    };

    /** 평가셋 = 저장된 피드백 중 메일 원문과 정답이 있는 것, 최근 것부터 */
    window._evalCases = function (max) {
        var log = []; try { log = JSON.parse(localStorage.getItem(PF_KEY) || '[]'); } catch (e) { log = []; }
        return log.filter(function (x) { return x && x.mailRaw && x.mailRaw.body2000 && x.userResult; }).slice(0, max || window.EVAL_REPLAY_POLICY.maxCases);
    };

    function fill(tpl, raw) {
        var today = new Date().toISOString().split('T')[0];
        var md = String((raw && raw.date) || '').slice(0, 10) || today;
        var body = String((raw && raw.body2000) || '').substring(0, window.getAiMailMaxLen ? window.getAiMailMaxLen() : 2000);
        if (!tpl) return window._msBuildDefaultPrompt ? window._msBuildDefaultPrompt('', '', '', '', body, md) : body;
        return String(tpl).replace('${projectAssignee}', '').replace('${projectCustomer}', '').replace('${projectModel}', '')
            .replace('${projectInch}', '').replace('${todayStr}', today).replace('${mailDate}', md).replace('${mailText}', body);
    }
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

    /** 프롬프트 틀 하나로 평가셋을 다시 돌린다 — { pass, total, perField:{칸:[맞음,센 수]}, errors, cases:[…] } */
    window.replayEvalSet = async function (tpl, opts) {
        opts = opts || {};
        var P = window.EVAL_REPLAY_POLICY, cases = opts.cases || window._evalCases(opts.max);
        var out = { pass: 0, total: 0, perField: {}, errors: [], cases: [] };
        for (var i = 0; i < cases.length; i++) {
            if (opts.isCancelled && opts.isCancelled()) break;
            if (opts.onProgress) opts.onProgress(i, cases.length);
            var c = cases[i], got = null, err = '';
            var r = await window._aiCallProvider(P.provider, fill(tpl, c.mailRaw), { feature: '🧪 프롬프트 회귀 검증' });
            if (r && r.ok) { got = window.parseGeminiTask(window._aiExtractText(r.data)); if (!got) err = T('JSON 해석 실패', 'parse failed'); }
            else err = String((r && r.error && r.error.message) || r && r.error || 'error');
            if (err) out.errors.push(err);
            // 키가 없거나 쿨다운이면 남은 것을 돌려 봐야 같다 — 그만둔다
            if (err && i === 0 && /키가 없|no .* key|쿨다운|cooldown/i.test(err)) { out.fatal = err; break; }
            var sc = window._evalScoreCase(got, c.userResult);
            out.total++; if (sc.pass) out.pass++;
            Object.keys(sc.per).forEach(function (k) { var a = out.perField[k] = out.perField[k] || [0, 0]; a[1]++; if (sc.per[k]) a[0]++; });
            out.cases.push({ uid: c.uid, rating: c.rating, pass: sc.pass, per: sc.per, err: err });
            if (i < cases.length - 1) await sleep(P.gapMs);
        }
        return out;
    };

    // ── 개선 미리보기 창에 "회귀 검증" 칸을 붙인다(js/14b 는 안 고친다 — 감싼다) ──────────────
    var _last = null;   // 마지막 비교 결과 { oldR, newR, tplNew }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function rateTxt(r) { return r.total ? r.pass + '/' + r.total : '-'; }
    function render(box, html) { box.innerHTML = html; }

    window._evalReplayCompare = async function () {
        var box = document.getElementById('improve-eval-box');
        var modal = document.getElementById('prompt-improve-modal');
        var ta = document.getElementById('improve-prompt-textarea');
        if (!box || !modal || !ta) return;
        var cases = window._evalCases();
        if (!cases.length) { render(box, '⚪ ' + T('저장된 평가 케이스가 없습니다 — 메일 분석 결과에서 👍/👎 를 누르면 쌓입니다(메일 원문이 있는 것만).', 'No saved cases yet.')); return; }
        var oldT = modal._origPrompt || '', newT = ta.value.trim();
        var cancelled = false;
        modal._evalCancel = function () { cancelled = true; };
        var step = function (which) { return function (i, n) { render(box, '⏳ ' + which + ' ' + (i + 1) + '/' + n + ' — Groq ' + T('로 다시 돌리는 중', 'replaying') + ' · <a href="#" onclick="var m=document.getElementById(\'prompt-improve-modal\'); if(m&&m._evalCancel)m._evalCancel(); return false;">' + T('그만', 'stop') + '</a>'); }; };
        var oldR = await window.replayEvalSet(oldT, { cases: cases, onProgress: step(T('지금 프롬프트', 'current')), isCancelled: function () { return cancelled; } });
        if (oldR.fatal) { render(box, '⚠️ ' + esc(oldR.fatal)); return; }
        var newR = cancelled ? { pass: 0, total: 0, perField: {}, errors: [], cases: [] }
                             : await window.replayEvalSet(newT, { cases: cases, onProgress: step(T('새 프롬프트', 'new')), isCancelled: function () { return cancelled; } });
        _last = { oldR: oldR, newR: newR, tplNew: newT, at: Date.now() };
        var drop = newR.total && oldR.total && (newR.pass / newR.total) < (oldR.pass / oldR.total);
        var fieldsH = window.EVAL_REPLAY_POLICY.fields.map(function (f) {
            var a = oldR.perField[f.key], b = newR.perField[f.key]; if (!a && !b) return '';
            return '<span style="margin-right:10px;">' + esc(f.key) + ' ' + (a ? a[0] + '/' + a[1] : '-') + ' → <b>' + (b ? b[0] + '/' + b[1] : '-') + '</b></span>';
        }).join('');
        var errN = oldR.errors.length + newR.errors.length;
        render(box, '<div style="font-size:13px;">' + T('통과', 'Pass') + ' — ' + T('지금', 'current') + ' <b>' + rateTxt(oldR) + '</b> → ' + T('새', 'new') + ' <b style="color:' + (drop ? '#c92a2a' : '#2b8a3e') + ';">' + rateTxt(newR) + '</b>'
            + (drop ? ' &nbsp;🚨 ' + T('새 프롬프트가 더 나쁩니다 — 채택 전에 확인하세요', 'new prompt scores lower') : '') + (cancelled ? ' · ' + T('중간에 멈춤', 'stopped') : '') + '</div>'
            + '<div style="font-size:11.5px; color:#555; margin-top:4px;">' + fieldsH + '</div>'
            + '<div style="font-size:11px; color:#888; margin-top:4px;">' + T('최근 ' + cases.length + '건(👍·👎) · Groq 로 ' + (oldR.total + newR.total) + '회 호출 · 사람이 고친 결과와 칸마다 코드로 비교(업무명·상세내용은 낱말 겹침)', 'replayed with Groq')
            + (errN ? ' · ' + T('오류 ', 'errors ') + errN + T('건(오류 난 케이스는 실패로 셈)', '') : '') + '</div>');
    };

    function hook() {
        if (!window.showImprovePreviewModal || window.showImprovePreviewModal._evalWrapped) return false;
        var orig = window.showImprovePreviewModal;
        window.showImprovePreviewModal = function (analysis, improvedPrompt, targetUids, originalPrompt) {
            var r = orig.apply(this, arguments);
            try {
                var modal = document.getElementById('prompt-improve-modal');
                if (modal) {
                    modal._origPrompt = originalPrompt || '';
                    _last = null;
                    var box = document.getElementById('improve-eval-box');
                    if (!box) {
                        var ta = document.getElementById('improve-prompt-textarea');
                        var holder = ta && ta.parentNode && ta.parentNode.parentNode;
                        var wrap = document.createElement('div');
                        wrap.innerHTML = '<div style="font-size:12px; font-weight:bold; color:#495057; margin-bottom:4px;">📏 ' + T('회귀 검증 (저장된 👍/👎 케이스로 다시 돌려 보기)', 'Regression check') + '</div>'
                            + '<div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;"><button type="button" class="concept-add-row-btn" onclick="window._evalReplayCompare()">🧪 ' + T('최근 ' + window.EVAL_REPLAY_POLICY.maxCases + '건으로 비교 (Groq)', 'Compare on recent cases (Groq)') + '</button>'
                            + '<div id="improve-eval-box" style="font-size:12px; color:#555; flex:1; min-width:240px;">' + T('누르면 지금 프롬프트와 새 프롬프트로 각각 다시 분석해 통과율을 비교합니다 — AI 호출 최대 ' + (window.EVAL_REPLAY_POLICY.maxCases * 2) + '회(Groq, 메일 분석 한도와 별개)', 'Runs both prompts on saved cases') + '</div></div>';
                        if (holder && ta.parentNode) holder.insertBefore(wrap, ta.parentNode);
                    } else {
                        box.innerHTML = T('누르면 지금 프롬프트와 새 프롬프트로 각각 다시 분석해 통과율을 비교합니다', 'Runs both prompts on saved cases');
                    }
                }
            } catch (e) { /* 창 모양이 바뀌어도 원래 동작은 그대로 */ }
            return r;
        };
        window.showImprovePreviewModal._evalWrapped = true;

        // 채택: 비교했는데 떨어졌거나, 비교 뒤 프롬프트를 고쳤으면 한 번 더 묻는다(비교를 안 했으면 막지 않는다 — Groq 키가 없을 수 있다)
        var origApply = window.applyImprovedPrompt;
        window.applyImprovedPrompt = async function () {
            var ta = document.getElementById('improve-prompt-textarea');
            if (_last && ta) {
                var o = _last.oldR, n = _last.newR;
                var drop = n.total && o.total && (n.pass / n.total) < (o.pass / o.total);
                var changed = ta.value.trim() !== _last.tplNew;
                if (drop && !changed && !confirm(T('📏 회귀 검증에서 새 프롬프트 통과율이 더 낮았습니다(' + rateTxt(o) + ' → ' + rateTxt(n) + ').\n그래도 채택할까요?', 'The new prompt scored lower. Adopt anyway?'))) return;
                if (changed && !confirm(T('📏 비교한 뒤 프롬프트를 고쳤습니다 — 고친 판은 검증되지 않았습니다.\n그래도 채택할까요?', 'Prompt edited after the check. Adopt anyway?'))) return;
            }
            return origApply.apply(this, arguments);
        };
        return true;
    }
    if (!hook()) { var tries = 0, t = setInterval(function () { if (hook() || ++tries > 40) clearInterval(t); }, 250); }
})();
