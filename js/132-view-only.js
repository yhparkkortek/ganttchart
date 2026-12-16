// 👁 [2026-12-16 사용자 요청 "타부서 아이디로 로그인해도 모든 프로젝트를 열람, 수정·저장은 안 되게"] 다른 팀 프로젝트는 열람 전용
//   · 누구 팀인가 = 일일보고 명단(_roster.json) → 주소록(이메일 @ 앞 = 계정 id). 둘 다에 없으면 **열람 전용**(모르면 못 고친다)
//   · 어느 팀 프로젝트인가 = 저장소의 팀 폴더(`개발3팀/…json`). 이름 칸이 아니라 폴더라 화면에서 바꿔도 안 풀린다
//   · 막는 곳은 NAS 로 나가는 문 하나(js/57 `nas()` → `_viewOnlyGuard`) — 저장·자동저장·메일 자동배치·이름 바꾸기·삭제·백업이 다 지난다
//   · 화면에서는 고쳐 볼 수 있다(시연·연습용). 저장만 안 된다
//   ⚠️ 앱의 안전장치이지 접근 권한이 아니다 — 진짜 권한은 NAS 폴더 권한이 정한다(연구소 그룹 밖 계정은 NAS 에서 막힌다).
(function () {
    'use strict';
    var V = window.VIEW_ONLY = {
        enabled: true,
        teamFolder: /팀$/,          // 이 이름의 폴더만 팀 폴더로 본다(App_Config·DOCUMENT 등은 공용)
        unknownIsView: true,        // 명단·주소록에 없는 계정
        roster: 'App_Config/DailyReport/_roster.json',
        address: 'App_Config/AddressBook_Shared.json',
        cacheKey: 'gantt_my_team_v1',
        // 열람 전용으로 보는 동안에도 되는 파일 쓰기 — 도면을 빨리 열려고 만드는 변환 사본뿐(원본·프로젝트는 그대로)
        cacheFile: /\.(mesh\.gz|dwgview\.txt|padsview\.txt)$/i
    };
    var T = function (k, e) { return window._t ? window._t(k, e) : k; };
    var _me = null, _wait = null;   // _me = { key, teams:[…], known }
    var norm = function (s) { return String(s || '').replace(/\s+/g, ''); };
    var teamsOf = function (s) { return String(s || '').split(/[,/·]/).map(norm).filter(Boolean); };
    function account() { return String(window._nasAccount || window._appUserKey || '').trim().toLowerCase(); }
    function nasMode() { return V.enabled && !!window.nasAppFile && (!window._storageMode || window._storageMode() === 'nas'); }

    function readCache(key) { try { var c = JSON.parse(localStorage.getItem(V.cacheKey) || 'null'); return c && c.key === key ? c : null; } catch (e) { return null; } }
    async function lookup(key) {
        var r = await window.nasAppFile.get(V.roster, { json: true });
        var m = ((r && r.members) || []).find(function (x) { return String(x.key || '').toLowerCase() === key && x.active !== false; });
        if (m && m.team) return { key: key, teams: teamsOf(m.team), known: true };
        var a = await window.nasAppFile.get(V.address, { json: true });
        if (!r && !a) throw new Error(T('명단과 주소록을 읽지 못했습니다', 'Could not read the roster or address book'));
        var p = ((a && a.addressBook) || []).find(function (x) { return String(x.email || '').split('@')[0].toLowerCase() === key && x.dept; });
        return { key: key, teams: p ? teamsOf(p.dept) : [], known: !!p };
    }
    /** 내 팀 — 계정이 바뀌면 다시 찾는다. 못 읽으면 던진다(모르는 채로 쓰게 두지 않는다) */
    function ensure() {
        var key = account();
        if (!key) return Promise.reject(new Error(T('로그인한 계정을 아직 모릅니다', 'Account not known yet')));
        if (_me && _me.key === key) return Promise.resolve(_me);
        if (_wait && _wait.key === key) return _wait.p;
        var p = lookup(key).then(function (m) {
            _me = m; try { localStorage.setItem(V.cacheKey, JSON.stringify(m)); } catch (e) { /* 다음에 다시 찾는다 */ }
            return m;
        }, function (e) { var c = readCache(key); if (c) { _me = c; return c; } throw e; }).finally(function () { _wait = null; });
        _wait = { key: key, p: p };
        return p;
    }
    function mine() { var k = account(); return _me && _me.key === k ? _me : readCache(k); }

    /** 경로의 팀 — 팀 폴더나 그 백업이 아니면 '' */
    function teamOfRel(rel) {
        var s = String(rel || '').replace(/^\/+/, '').split('/');
        var t = s[0] === 'Backups' ? s[1] : s[0];
        return s.length > (s[0] === 'Backups' ? 2 : 1) && V.teamFolder.test(t || '') ? t : '';
    }
    function blocked(rel, me) {
        var t = teamOfRel(rel);
        if (!t || !me) return false;
        if (!me.known) return V.unknownIsView;
        return me.teams.indexOf(norm(t)) < 0;
    }
    function why(rel) { return T('👁 ' + teamOfRel(rel) + ' 프로젝트는 열람 전용입니다 — 저장하지 않았습니다.', '👁 ' + teamOfRel(rel) + ' project is view-only — not saved.'); }

    /** js/57 이 NAS 에 쓰기 직전에 부른다. 막을 것이면 던진다 */
    window._viewOnlyGuard = async function (route, payload) {
        if (!nasMode() || !payload) return;
        var rels = ['rel', 'to', 'newRel', 'from'].map(function (k) { return payload[k]; }).filter(function (x) { return typeof x === 'string' && teamOfRel(x); });
        if (!rels.length) return;
        var me = await ensure();
        for (var i = 0; i < rels.length; i++) if (blocked(rels[i], me)) { var e = new Error(why(rels[i])); e.viewOnly = true; e.status = 403; throw e; }
    };
    window._viewOnlyFile = function (fileId) {
        if (!nasMode() || !fileId || !window._storageRelOfId) return false;
        return blocked(window._storageRelOfId(fileId), mine());
    };
    window._viewOnlyNow = function () { return window._viewOnlyFile(window.currentDriveFileId); };
    window._viewOnlyState = function () { return { account: account(), me: mine(), file: window._storageRelOfId ? window._storageRelOfId(window.currentDriveFileId) : '', viewOnly: window._viewOnlyNow() }; };

    // ── 저장 쪽 ─────────────────────────────────────────────────────────────
    function wrap(name, fn) { var o = window[name]; if (typeof o === 'function') window[name] = fn(o); }
    // 열람 전용이면 '저장 안 한 변경' 이 없는 것으로 본다 — 자동저장이 안 돌고, 프로젝트를 바꿀 때 저장을 묻지 않는다
    wrap('_hasUnsavedChangesNow', function (o) { return function () { return window._viewOnlyNow() ? false : o.apply(this, arguments); }; });
    function refuse(quiet) {
        var m = why(window._storageRelOfId(window.currentDriveFileId));
        window._lastSaveBlockReason = m;
        if (!quiet && window.showToast) window.showToast(m, 'warning', 5000);
        return false;
    }
    wrap('_saveToGoogleDriveRaw', function (o) { return async function (opts) { if (window._viewOnlyNow()) return refuse(opts && opts.suppressAlert); return o.apply(this, arguments); }; });
    wrap('_saveToGoogleDriveOptimistic', function (o) { return function () { if (window._viewOnlyNow()) return refuse(false); return o.apply(this, arguments); }; });
    // 메일 배치: 저장될 수 없는 프로젝트에 '배치됨' 으로 남지 않게 처음부터 실패로 돌려준다(카드는 대기에 남는다)
    wrap('_msAutoRegisterToProject', function (o) { return async function (uid, task, fileId) { if (window._viewOnlyFile(fileId)) return { ok: false, viewOnly: true, reason: why(window._storageRelOfId(fileId)) }; return o.apply(this, arguments); }; });

    // 사진·도면·문서 올리기와 지우기 — 프로젝트 파일이 아니라 자료실로 바로 나가므로 여기서 막는다
    var f0 = window.fetch;
    window.fetch = function (u, opt) {
        try {
            var s = String((u && u.url) || u), m = String((opt && opt.method) || (u && u.method) || 'GET').toUpperCase();
            if (m !== 'GET' && /127\.0\.0\.1:5000\/(doc\/(put|delete|mkdir|text-put)|sap-label-save-to-nas)\b/.test(s) && window._viewOnlyNow()) {
                var name = ''; try { name = new URL(s).searchParams.get('name') || (opt && opt.body && opt.body.get && (opt.body.get('name') || (opt.body.get('file') || {}).name)) || ''; } catch (e) { /* 이름을 모르면 막는다 */ }
                if (!V.cacheFile.test(name)) {
                    var msg = why(window._storageRelOfId(window.currentDriveFileId));
                    if (window.showToast) window.showToast(msg, 'warning', 5000);
                    return Promise.resolve(new Response(JSON.stringify({ ok: false, error: msg, message: msg }), { status: 403, headers: { 'Content-Type': 'application/json' } }));
                }
            }
        } catch (e) { /* 판단 중 오류는 원래 길로 */ }
        return f0.apply(this, arguments);
    };

    // ── 화면 표시 ───────────────────────────────────────────────────────────
    function paint() {
        var on = window._viewOnlyNow(), el = document.getElementById('view-only-chip'), key = on ? account() + '|' + window._storageRelOfId(window.currentDriveFileId) : '';
        if (!on) { if (el) el.style.display = 'none'; return; }
        if (!el) {
            el = document.createElement('div'); el.id = 'view-only-chip'; el.className = 'no-print';
            el.style.cssText = 'position:fixed;top:74px;right:18px;z-index:9000;pointer-events:auto;background:#fff4e0;color:#8a4b00;border:1px solid #e0a040;border-radius:16px;padding:5px 14px;font-size:12.5px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.15);cursor:help;';
            document.body.appendChild(el);
        }
        el.style.display = '';
        if (el.dataset.k === key) return;
        el.dataset.k = key;
        var t = teamOfRel(window._storageRelOfId(window.currentDriveFileId)), me = mine();
        el.textContent = T('👁 열람 전용 — ' + t + ' 프로젝트 (고쳐 봐도 저장되지 않습니다)', '👁 View only — ' + t + ' project (changes are not saved)');
        el.title = me && me.known ? T('내 계정(' + me.key + ')은 ' + me.teams.join('·') + ' 소속입니다.', 'Your account (' + me.key + ') belongs to ' + me.teams.join(', ') + '.')
            : T('내 계정(' + account() + ')을 일일 노트 명단·주소록에서 찾지 못했습니다. ' + t + ' 팀원이면 일일 노트의 👥 명단에 계정을 추가해 주세요.', 'Your account (' + account() + ') is not in the roster or address book. If you are on this team, add it to the roster.');
    }
    window._viewOnlyPaint = paint;
    setInterval(function () {
        if (!nasMode() || !account()) return;
        if (!_me || _me.key !== account()) ensure().then(paint, function () { /* 다음 차례에 다시 */ });
        paint();
    }, 1500);
})();
