// 🏷 Document 리비전(R1/R2…) — 개발발의서·설계입력기준서·DR/DVR 발표자료 검증 하네스 (2026-12-09)
//
//  돌리는 법: 앱을 열고(프로젝트 안 연 상태) 콘솔에 붙여넣은 뒤 `await __docRevTest()`
//
//  ■ 진짜로 도는 것: js/67 Document 엔진(그리기·리비전 바·리비전 추가/넘기기·VS 창·옛 문서를 R1 으로 옮기기).
//  ■ 가짜는 저장 경계만(saveToGoogleDrive·autoSave·_markNonGanttDirty·collectTabData)·confirm(복사 = 예)·토스트.
//  ■ ⚠️ 실제 프로젝트가 열려 있으면 거부(projectMeta/tabData 를 합성값으로 바꾼다).
(function () {
    'use strict';
    var OK = 0, FAIL = 0, LOG = [];
    var ok = function (n, c, x) { if (c) { OK++; LOG.push('  ✅ ' + n); } else { FAIL++; LOG.push('  ❌ ' + n + (x !== undefined ? '  → ' + x : '')); } };
    var eq = function (n, got, want) { ok(n + ' (' + JSON.stringify(want) + ')', String(got) === String(want), '실제: ' + JSON.stringify(got)); };
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var FORMS = ['dev-proposal', 'design-input', 'stage-dr'];

    // 사람이 적는 칸 하나(자동값 없는 칸) — 없으면 아무 칸
    var freeKey = function (formId) {
        var f = (window.DOC_FORMS || []).filter(function (x) { return x.id === formId; })[0];
        var pick = '', any = '';
        ((f && f.sections) || []).forEach(function (s) {
            (s.fields || []).forEach(function (fd) { if (!any) any = fd.key; if (!pick && !fd.from && !fd.calc) pick = fd.key; });
        });
        return pick || any;
    };

    window.__docRevTest = async function (opt) {
        opt = opt || {};
        OK = 0; FAIL = 0; LOG = ['🏷 Document 리비전 검증 — ' + FORMS.join(' · ')];
        var live = String((window.projectMeta || {}).프로젝트명 || '').trim();
        if (live && !opt.force) { console.log('⛔ 실제 프로젝트가 열려 있습니다: "' + live + '" — 새로고침 직후에 돌리세요.'); return { refused: true }; }
        var keep = { save: window.saveToGoogleDrive, auto: window.autoSaveCurrentSnapshot, collect: window.collectTabData,
                     toast: window.showToast, dirty: window._markNonGanttDirty, meta: window.projectMeta, tab: window.tabData,
                     confirm: window.confirm, state: window._docState, unit: window.mcActiveUnit };
        window.saveToGoogleDrive = function () { return Promise.resolve(); };
        window.autoSaveCurrentSnapshot = function () {};
        window.collectTabData = function () {};
        window._markNonGanttDirty = function () {};
        window.showToast = function () {};
        window.confirm = function () { return true; };
        try {
            window.projectMeta = { 프로젝트명: 'TESTBUYER>TP32>UPPER', 고객사: 'TESTBUYER', 모델명: 'TP32' };
            window.tabData = { documents: {} };
            window.mcActiveUnit = '';
            // 옛 문서(리비전을 켜기 전 모양) — 통 바로 아래 fields·xrows
            FORMS.forEach(function (id) {
                var fd = {}; fd[freeKey(id)] = 'OLD-' + id;
                window.tabData.documents[id] = { fields: fd, att: {}, xrows: { t1: [{ id: 'r1' }] } };
            });
            window._docState = { formId: FORMS[0] };
            if (window.switchTab) window.switchTab('document');
            await sleep(200);
            for (var i = 0; i < FORMS.length; i++) {
                var id = FORMS[i], key = freeKey(id);
                LOG.push('', '── ' + id + ' (칸 "' + key + '") ──');
                window._docState.revision = null;
                window._docPick(id); await sleep(80);
                var c = window.tabData.documents[id];
                ok('서식이 perRevision', !!(window.DOC_FORMS.filter(function (f) { return f.id === id; })[0] || {}).perRevision);
                eq('옛 내용이 R1 으로 옮겨짐', ((c.revisions || {}).R1 || {}).fields ? c.revisions.R1.fields[key] : '', 'OLD-' + id);
                ok('사람이 더한 줄도 R1 으로', !!(((c.revisions || {}).R1 || {}).xrows || {}).t1);
                eq('옛 칸은 지우지 않고 표시만', c._revMoved + '|' + (c.fields || {})[key], 'R1|OLD-' + id);
                var bar = document.getElementById('doc-rev-bar'), trig = document.getElementById('doc-rev-trigger');
                ok('헤더에 리비전 바', !!bar);
                eq('리비전 바 = R1', trig ? trig.textContent.replace('▾', '').trim() : '', 'R1');
                ok('리비전 하나면 VS 버튼 없음', !(bar && /VS/.test(bar.textContent)));
                eq('화면 칸 = 옛 값', window._docDataOf(id).fields[key], 'OLD-' + id);

                window._docRevAdd(id); await sleep(80);
                eq('➕ 리비전 추가 → R2', window._docActiveRevision(id), 'R2');
                eq('R2 는 R1 복사', window._docDataOf(id).fields[key], 'OLD-' + id);
                window._docSetField(id, key, 'NEW-' + id); await sleep(30);
                eq('R2 에서 고침', c.revisions.R2.fields[key], 'NEW-' + id);
                eq('R1 은 그대로', c.revisions.R1.fields[key], 'OLD-' + id);
                window._docRender(); await sleep(60);
                bar = document.getElementById('doc-rev-bar');
                ok('내용 있는 리비전 둘 → VS 버튼', !!(bar && /VS/.test(bar.textContent)));
                window._docRevVsOpen(id); await sleep(60);
                var ov = document.getElementById('docrevvs-overlay');
                ok('VS 창이 열림', !!ov && getComputedStyle(ov).display !== 'none');
                ok('VS 창에 바뀐 칸이 보임', !!ov && ov.textContent.indexOf('NEW-' + id) >= 0 && ov.textContent.indexOf('OLD-' + id) >= 0,
                   ov ? ov.textContent.slice(0, 200) : '');
                if (window._docRevVsClose) window._docRevVsClose();
                window._docRevGo(id, -1); await sleep(60);
                eq('◀ R1 로 넘기면 옛 값', window._docDataOf(id).fields[key], 'OLD-' + id);
                // 다시 그려도 R1 으로 또 옮기지 않는다(멱등)
                window._docRender(); await sleep(30);
                eq('리비전 목록 그대로', window._docRevisions(id).join(','), 'R1,R2');
            }
            // 처음부터 빈 문서는 R1 을 억지로 만들지 않는다(빈 통 그대로)
            LOG.push('', '── 빈 문서 ──');
            window.tabData.documents = {};
            window._docState.revision = null;
            window._docPick('dev-proposal'); await sleep(60);
            ok('빈 문서엔 _revMoved 없음', !(window.tabData.documents['dev-proposal'] || {})._revMoved);
        } catch (e) {
            ok('예외 없이 끝남', false, String(e && e.stack || e));
        } finally {
            window.saveToGoogleDrive = keep.save; window.autoSaveCurrentSnapshot = keep.auto; window.collectTabData = keep.collect;
            window.showToast = keep.toast; window._markNonGanttDirty = keep.dirty; window.projectMeta = keep.meta; window.tabData = keep.tab;
            window.confirm = keep.confirm; window._docState = keep.state; window.mcActiveUnit = keep.unit;
            try { window._docRender(); } catch (e2) { /* 되돌린 상태로 */ }
        }
        LOG.push('', (FAIL ? '❌' : '✅') + ' ' + OK + '/' + (OK + FAIL) + ' 통과' + (FAIL ? '  (실패 ' + FAIL + '건)' : ''));
        console.log(LOG.join('\n'));
        return { ok: OK, fail: FAIL, log: LOG.join('\n') };
    };
    console.log('🏷 준비됨 — `await __docRevTest()` (프로젝트 안 연 상태에서)');
})();
