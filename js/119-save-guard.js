// ═══════════════════════════════════════════════════════════
// 🧷 프로젝트 섞임 재발 방지 (2026-12-15)
//
//  사고: 저장하는 짧은 사이 다른 프로젝트가 열려, 행은 A·개요는 B 인 파일이 A 에 써졌다(K27·LANDMARK·Obsidian55).
//  오류가 안 나서 며칠 동안 아무도 몰랐고, 그 사이 백업(48시간)이 다 지워져 되돌릴 것이 없었다.
//  확인된 틈은 js/04c 에서 막았다. 여기는 **모르는 틈이 또 있어도** 파일까지 가지 않게 하는 층이다.
//    ① 주인표   — 열린 내용(행·개요·탭 자료·이력·배분)마다 어느 탭 것인지 적어 두고, 저장 직전에 하나라도 남의 것이면 안 쓴다
//    ② 감지     — 색인에서 개요가 똑같은 두 파일을 찾아 알린다(AI 0회, 파일을 새로 읽지 않는다)
//    ③ 백업 보존 — 오래된 백업을 지울 때 하루 하나·프로젝트마다 최근 몇 개는 남긴다
//    ④ 옛 화면   — 중요한 수정(app-critical.json 의 v)이 올라오면 열려 있던 화면에 새로고침을 권한다
//  수치는 SAVE_GUARD(데이터). → docs/nas-dsm.md 맨 아래
// ═══════════════════════════════════════════════════════════
(function () {
    'use strict';
    window.SAVE_GUARD = {
        criticalV: 1,                 // 이 코드의 중요 수정 번호 — app-critical.json 과 같이 올린다
        criticalCheckMs: 10 * 60000,
        backup: { allHours: 48, dailyDays: 14, minPerProject: 3, minMaxDays: 90 }
    };
    var t = function (ko, en) { return window._t ? window._t(ko, en) : ko; };

    // ① 주인표 ────────────────────────────────────────────────
    var owner = new WeakMap();
    function parts() {
        return { '간트 행': (typeof globalData !== 'undefined') ? globalData : null, '프로젝트 개요': window.projectMeta, '탭 자료(BOM·사양·재료비)': window.tabData,
                 '변경 이력': window.changeLogs, '배분 이력': window.projectDistributions };
    }
    /** 지금 전역을 활성 탭 것으로 적는다. force = 방금 파일에서 들여온 것이 확실할 때(열기·복원)만. */
    window._ownStamp = function (force) {
        var key = window._activeSheetKey; if (!key) return;
        var p = parts();
        Object.keys(p).forEach(function (k) { var o = p[k]; if (o && typeof o === 'object' && (force || !owner.has(o))) owner.set(o, key); });
    };
    /** 저장해도 되는가 → '' 또는 섞인 것의 이름들 */
    window._ownMismatch = function () {
        var key = window._activeSheetKey; if (!key) return '';
        var p = parts(), bad = Object.keys(p).filter(function (k) { var o = p[k]; return o && typeof o === 'object' && owner.has(o) && owner.get(o) !== key; });
        var sh = (window._sheets || []).find(function (s) { return s.key === key; });
        if (sh && sh.fileId && window.currentDriveFileId && sh.fileId !== window.currentDriveFileId) bad.push('저장할 파일');
        return bad.join(' · ');
    };

    // ② 감지 ─────────────────────────────────────────────────
    /** 고객사>프로젝트명과 모델이 **둘 다 같은** 서로 다른 파일 묶음(실측: 54개 중 사고 3쌍만 걸린다) */
    window._projectMixFind = function (entries) {
        var by = {};
        (entries || []).forEach(function (p) {
            if (!p || !p.file_name || !String(p.customer || '').trim() || !String(p.model || '').trim()) return;
            var k = p.customer + '\u0000' + p.model; (by[k] = by[k] || []).push(p.file_name);
        });
        return Object.keys(by).map(function (k) { return by[k].filter(function (n, i, a) { return a.indexOf(n) === i; }).sort(); }).filter(function (a) { return a.length > 1; });
    };
    window._projectMixCheck = function (entries) {
        var found = window._projectMixFind(entries); if (!found.length) return found;
        var KEY = 'gantt_project_mix_seen_v1', day = new Date().toDateString(), seen = {};
        try { seen = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* 무시 */ }
        var fresh = found.filter(function (a) { return seen[a.join('|')] !== day; });   // 하루 한 번
        if (!fresh.length) return found;
        var keep = {}; found.forEach(function (a) { keep[a.join('|')] = day; });
        try { localStorage.setItem(KEY, JSON.stringify(keep)); } catch (e) { /* 무시 */ }
        var names = fresh.map(function (a) { return a.map(function (n) { return n.replace(/\.json$/i, ''); }).join(' = '); });
        console.warn('[섞임 감지] 개요가 같은 프로젝트 파일:', names);
        if (window._issueLog) window._issueLog({ domain: 'storage', kind: 'project_mix_found', route: 'project_index.json', result: { ok: false, errorRaw: names.join(' / ') } });
        if (window.showToast) window.showToast(t('⚠️ 개요가 똑같은 프로젝트가 있습니다 — 내용이 섞였을 수 있습니다: ', '⚠️ Projects with identical summaries — they may be mixed up: ') + names.slice(0, 3).join(', '), 'warning', 12000);
        return found;
    };

    // ③ 백업 보존 ──────────────────────────────────────────────
    /** 지워도 되는 백업만 고른다. files = [{id,name,createdTime}] */
    window._backupExpired = function (files, nowTs) {
        var P = window.SAVE_GUARD.backup, H = 3600000, by = {}, out = [];
        (files || []).forEach(function (f) {
            var ts = new Date(f && f.createdTime).getTime();
            if (!f || !/^백업_.+\.json$/i.test(f.name || '') || isNaN(ts)) return;   // 백업이 아니거나 때를 모르면 안 지운다
            var k = window._backupOrigFileName ? window._backupOrigFileName(f.name) : f.name;
            (by[k] = by[k] || []).push({ f: f, ts: ts });
        });
        Object.keys(by).forEach(function (k) {
            var days = {};
            by[k].sort(function (a, b) { return b.ts - a.ts; }).forEach(function (x, i) {
                var age = nowTs - x.ts, d = new Date(x.ts).toDateString(), newestOfDay = !days[d]; days[d] = 1;
                if (age < P.allHours * H) return;
                if (newestOfDay && age < P.dailyDays * 24 * H) return;
                if (i < P.minPerProject && age < P.minMaxDays * 24 * H) return;
                out.push(x.f);
            });
        });
        return out;
    };

    // ④ 옛 화면 ───────────────────────────────────────────────
    window._criticalCheck = async function () {
        try {
            if (document.getElementById('app-critical-bar')) return true;
            var r = await fetch('app-critical.json?_cb=' + Date.now(), { cache: 'no-store' });
            if (!r.ok) return false;
            var d = await r.json();
            if (!(Number(d.v) > window.SAVE_GUARD.criticalV)) return false;
            var b = document.createElement('div'); b.id = 'app-critical-bar';
            b.style.cssText = 'position:fixed; left:50%; top:8px; transform:translateX(-50%); z-index:99999; background:#fff3cd; color:#7a4b00; border:1px solid #edbf85; border-radius:8px; padding:8px 14px; font-size:13px; box-shadow:0 4px 16px rgba(0,0,0,.2); display:flex; gap:10px; align-items:center;';
            b.appendChild(document.createTextNode(t('⚠️ 중요한 수정이 올라왔습니다. 저장한 뒤 새로고침해 주세요. ', '⚠️ An important fix is available. Please save, then reload. ') + (d.reason || '')));
            var btn = document.createElement('button'); btn.textContent = t('새로고침', 'Reload');
            btn.style.cssText = 'padding:4px 12px; border-radius:6px; border:1px solid #edbf85; background:#fbead9; color:#a85d0a; cursor:pointer;';
            btn.onclick = function () { location.reload(); };   // 저장 안 한 변경은 앱의 떠나기 경고가 묻는다
            b.appendChild(btn); document.body.appendChild(b);
            return true;
        } catch (e) { return false; }
    };
    setInterval(function () { if (!window._qaBotTab) window._criticalCheck(); }, window.SAVE_GUARD.criticalCheckMs);
})();
