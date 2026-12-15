/* ============================================================================
   📂 js/126-qa-open-project.js — AI 문답에서 프로젝트 열기 (2026-12-16, 장부 ev_1a1a641406f_b6b8 "피 1번 열어 줘")

   "OBSIDIAN 27 열어줘" · "스텔라 프로젝트 열어줘" · "P3 열어줘"(음성은 "피 3번") · "다른 프로젝트 열어줘"
   AI 0회. 이름이 **하나만** 맞을 때만 열고, 여럿이면 번호(P1…)를 붙여 되묻는다 — 추측해서 열지 않는다.
   여는 길은 프로젝트 목록에서 누르는 것과 같은 `executeLoadFile`(이미 열려 있으면 그 탭으로).
   ⚠️ 폰(텔레그램)·명령줄 질문으로는 열지 않는다 — PC 앞 사람이 보던 화면이 바뀐다(js/60 `_tgqaRemote`).
   어휘·상한은 `QA_OPEN_PROJECT`(데이터). 검증: node tests/qa-open-project.cdp.mjs
   ============================================================================ */
(function () {
    'use strict';
    window.QA_OPEN_PROJECT = window.QA_OPEN_PROJECT || {
        // 문장 끝이 여는 말이고, 그 앞이 프로젝트 이름/번호뿐일 때만(도면·메일·간트 열기는 건드리지 않는다)
        tail: /\s*(?:프로젝트|project)?\s*(?:파일)?\s*(?:을|를|좀)?\s*(?:열어|띄워|오픈\s*해)\s*(?:줘요?|주세요|줄래|봐)?\s*[.!?~]*\s*$/i,
        num: /^(?:#?p|피)\s*(\d{1,3})\s*번?(?:\s*프로젝트)?$|^(\d{1,3})\s*번\s*프로젝트$/i,
        list: /^(?:다른|딴)?\s*프로젝트$/,
        // 영문이어도 프로젝트가 아니라 화면·자료를 가리키는 말
        notName: /\b(3D|2D|BOM|SAP|JIRA|PDF|DXF|DWG|STEP|PPT|EXCEL|NAS|SPEC|EDID|PCB|ECO|IIS|AI|AD|BD|MC)\b|\d{6}|-\d{3,}|#G/i,
        maxList: 12
    };
    var P = window.QA_OPEN_PROJECT, LISTED = [];
    var bare = function (f) { return String(f || '').replace(/\.json$/i, ''); };
    var done = function (e) { return e.completed === true || String(e.completed) === 'true'; };

    /** 여는 명령이면 {num}|{name}|{list}, 아니면 null */
    function parse(q) {
        q = String(q || '').trim();
        if (q.length > 60 || !P.tail.test(q)) return null;
        var hasWord = /프로젝트|project/i.test(q), body = q.replace(P.tail, '').trim(), m;
        if ((m = P.num.exec(body + (/번$/.test(body) && hasWord ? ' 프로젝트' : '')))) return { num: +(m[1] || m[2]) };
        if (hasWord && (!body || P.list.test(body + ' 프로젝트') || /^(다른|딴)$/.test(body))) return { list: true };
        if (!body || P.notName.test(body)) return null;
        var eng = (window._qaKoAlias ? window._qaKoAlias(body) : body).replace(/\s+/g, ' ').trim();
        return /^[A-Za-z0-9 ."'“”_\-()>]+$/.test(eng) && /[A-Za-z]/.test(eng) ? { name: eng } : null;
    }
    window._qaOpenProjectParse = parse;

    function listText(head, L) {
        LISTED = L.slice(0, P.maxList);
        return head + '\n\n| 번호 | 프로젝트 | PM |\n|---|---|---|\n'
            + LISTED.map(function (e, i) { return '| P' + (i + 1) + ' | ' + bare(e.file_name) + ' | ' + (e.assignee || '') + ' |'; }).join('\n')
            + (L.length > LISTED.length ? '\n\n외 ' + (L.length - LISTED.length) + '개는 이름을 적어 주세요.' : '')
            + '\n\n번호로 말해 주세요 — 예: `P1 열어줘`';
    }

    window._qaOpenProject = async function (q) {
        var c = parse(q); if (!c || !window._msLoadProjectIndex || typeof window.executeLoadFile !== 'function') return null;
        var idx = ((await window._msLoadProjectIndex()) || []).filter(function (e) { return e && e.drive_file_id; });
        if (!idx.length) return null;
        var others = idx.filter(function (e) { return e.drive_file_id !== window.currentDriveFileId; }), e = null;
        if (c.list) return listText('📂 어느 프로젝트를 열까요?', others.filter(function (x) { return !done(x); }));
        if (c.num) {
            // 번호는 방금 보여 준 목록 → AI 답의 #P 번호(js/04g) 순서
            e = LISTED.length ? LISTED[c.num - 1] : (window._aiOtherProjectRefMap || [])[c.num];
            if (!e) return listText('📂 P' + c.num + ' 번이 어느 프로젝트인지 알 수 없습니다. 골라 주세요.', others.filter(function (x) { return !done(x); }));
        } else {
            var key = function (v) { return bare(v).toUpperCase().replace(/[^A-Z0-9.]+/g, ' ').trim(); }, k = key(c.name);
            var ex = idx.filter(function (x) { return key(x.file_name) === k; });
            var m = ex.length === 1 ? { entries: ex } : await window._qaProjMentioned(c.name), E = (m && m.entries) || [];
            if (!E.length) return null;                     // 모르는 이름은 원래 길로
            if (E.length > 1 || (m && m.more)) return listText('📂 "' + c.name + '" 에 맞는 프로젝트가 여럿입니다. 어느 것을 열까요?', E);
            e = E[0];
        }
        var nm = bare(e.file_name);
        if (e.drive_file_id === window.currentDriveFileId) return '📂 **' + nm + '** 는 지금 열려 있는 프로젝트입니다.';
        if (window._tgqaRemote) return '📂 **' + nm + '** — 프로젝트 열기는 PC 앱에서만 합니다(보고 있던 화면이 바뀌기 때문입니다).';
        await window.executeLoadFile(e.drive_file_id, e.file_name, true);
        if (window.currentDriveFileId !== e.drive_file_id) return '⚠️ **' + nm + '** 를 열지 못했습니다. 상단 메뉴의 프로젝트 목록에서 열어 주세요.';
        LISTED = [];
        return '📂 **' + nm + '** 프로젝트를 열었습니다. 이제 이 프로젝트에 대해 물어보시면 됩니다.';
    };

    var o = window._qaFollowupResolve;
    if (typeof o === 'function' && !o._openProj) {
        var w = function (q) { if (parse(q)) return { direct: '_qaOpenProject' }; return o.apply(this, arguments); };
        Object.keys(o).forEach(function (k) { w[k] = o[k]; }); w._openProj = 1; window._qaFollowupResolve = w;
    }
})();
