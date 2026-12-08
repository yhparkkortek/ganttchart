// ➕ [2026-12-08 사용자 요청] 캘린더 탭 "일정 추가" — 그룹웨어 · Outlook · Google 로 한 번에
//
// 앱 캘린더는 보여 주기만 했다(간트 업무 + 그룹웨어 일정 겹쳐보기, js/24·39). 일정은 **앱 안에 따로 두지 않는다** —
// 두 곳에 두면 갈라진다. 대신 사람이 고른 곳으로 보낸다:
//   🏢 그룹웨어 — 백엔드 `/gw/calendar/event`(AI 문답 쓰기 도구 gw_calendar_add 와 같은 길)로 **바로 등록**
//   📅 Outlook — 표준 .ics 파일을 만들어 연다(js/86 이 연결 프로그램 = Outlook 으로 연다) → Outlook 창에서 [저장]
//   🟦 Google — 미리 채운 Google 캘린더 화면을 새 탭으로 → 거기서 [저장]
// ⚠️ Outlook·Google 을 "직접 등록" 하려면 회사가 Azure AD / Google Cloud 에 앱을 등록해 OAuth 권한을 받아야 한다
//    (구글 로그인은 NAS 이사 때 뗐다). 그래서 지금은 사람이 마지막 [저장]을 누르는 방식 — 계정·토큰을 이 앱이 안 든다.
// 고른 대상은 이 PC 에 기억(localStorage `gantt_cal_add_targets_v1`). 끄기 `gantt_cal_add_off=1`.
(function () {
    'use strict';
    if (localStorage.getItem('gantt_cal_add_off') === '1') return;
    var T = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var KEY = 'gantt_cal_add_targets_v1';
    var BACKEND = 'http://127.0.0.1:5000';

    window.CAL_ADD_TARGETS = window.CAL_ADD_TARGETS || [
        { id: 'gw', label: '🏢 그룹웨어', sub: '바로 등록', def: true },
        { id: 'outlook', label: '📅 Outlook', sub: '.ics 를 Outlook 으로 열고 [저장]', def: false },
        { id: 'google', label: '🟦 Google', sub: '미리 채운 화면이 새 탭으로 — [저장]', def: false }
    ];

    function targets() {
        var saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
        var o = {}; window.CAL_ADD_TARGETS.forEach(function (t) { o[t.id] = saved && typeof saved[t.id] === 'boolean' ? saved[t.id] : t.def; });
        return o;
    }
    function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function nextDay(s) { var d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + 1); return ymd(d); }
    var compact = function (s) { return String(s).replace(/-/g, ''); };

    /** 입력값 → 하나의 일정 객체. 틀리면 {error} */
    window._calAddCollect = function () {
        var g = function (id) { var el = document.getElementById(id); return el ? el : {}; };
        var ev = {
            title: String(g('caladd-title').value || '').trim(),
            date: String(g('caladd-date').value || '').trim(),
            endDate: String(g('caladd-end').value || '').trim(),
            allDay: !!g('caladd-allday').checked,
            start: String(g('caladd-start').value || '').trim(),
            end: String(g('caladd-endtime').value || '').trim(),
            location: String(g('caladd-loc').value || '').trim(),
            description: String(g('caladd-desc').value || '').trim()
        };
        if (!ev.endDate) ev.endDate = ev.date;
        if (!ev.title) return { error: T('제목을 적어 주세요.', 'Enter a title.') };
        if (!/^\d{4}-\d{2}-\d{2}$/.test(ev.date)) return { error: T('시작 날짜를 골라 주세요.', 'Pick a start date.') };
        if (ev.endDate < ev.date) return { error: T('끝 날짜가 시작 날짜보다 빠릅니다.', 'End date is before start date.') };
        if (!ev.allDay) {
            if (!/^\d{2}:\d{2}$/.test(ev.start) || !/^\d{2}:\d{2}$/.test(ev.end)) return { error: T('시작·끝 시간을 적어 주세요(종일이면 종일에 체크).', 'Enter start and end times (or tick All day).') };
            if (ev.endDate !== ev.date) return { error: T('여러 날 일정은 종일로만 등록합니다 — 종일에 체크해 주세요.', 'Multi-day events must be all-day.') };
            if (ev.end <= ev.start) return { error: T('끝 시간이 시작 시간보다 빠르거나 같습니다.', 'End time must be after start time.') };
        }
        return { ev: ev };
    };

    /** 표준 iCalendar 한 건 — Outlook 데스크톱·웹, Google 가져오기 모두 받는다 */
    window._calAddIcs = function (ev) {
        var e = function (s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); };
        var now = new Date();
        var stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
        var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KORTEK//PM//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
            'UID:kortek-' + now.getTime() + '-' + Math.random().toString(36).slice(2, 8) + '@kortek', 'DTSTAMP:' + stamp];
        if (ev.allDay) { L.push('DTSTART;VALUE=DATE:' + compact(ev.date)); L.push('DTEND;VALUE=DATE:' + compact(nextDay(ev.endDate))); }
        else {
            L.push('DTSTART;TZID=Asia/Seoul:' + compact(ev.date) + 'T' + ev.start.replace(':', '') + '00');
            L.push('DTEND;TZID=Asia/Seoul:' + compact(ev.date) + 'T' + ev.end.replace(':', '') + '00');
        }
        L.push('SUMMARY:' + e(ev.title));
        if (ev.location) L.push('LOCATION:' + e(ev.location));
        if (ev.description) L.push('DESCRIPTION:' + e(ev.description));
        L.push('END:VEVENT', 'END:VCALENDAR');
        return L.join('\r\n') + '\r\n';
    };

    /** 미리 채운 Google 캘린더 '일정 만들기' 주소 (계정 연동 없음 — 사람이 그 화면에서 저장) */
    window._calAddGoogleUrl = function (ev) {
        var dates = ev.allDay ? compact(ev.date) + '/' + compact(nextDay(ev.endDate))
            : compact(ev.date) + 'T' + ev.start.replace(':', '') + '00/' + compact(ev.date) + 'T' + ev.end.replace(':', '') + '00';
        var p = ['action=TEMPLATE', 'text=' + encodeURIComponent(ev.title), 'dates=' + dates, 'ctz=Asia%2FSeoul'];
        if (ev.description) p.push('details=' + encodeURIComponent(ev.description));
        if (ev.location) p.push('location=' + encodeURIComponent(ev.location));
        return 'https://calendar.google.com/calendar/render?' + p.join('&');
    };

    async function toGroupware(ev) {
        if (window._gwEnsureLogin) {
            var login = await window._gwEnsureLogin(function (m) { setStatus(m, 'busy'); });
            if (!login || !login.ok) return { ok: false, message: (login && login.message) || T('그룹웨어 로그인이 필요합니다.', 'Groupware sign-in required.') };
        }
        var body = { title: ev.title, date: ev.date, location: ev.location, description: ev.description };
        if (ev.allDay) { if (ev.endDate !== ev.date) body.endDate = ev.endDate; }
        else { body.start = ev.start; body.end = ev.end; }
        var r = await fetch(BACKEND + '/gw/calendar/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        var d = await r.json().catch(function () { return { ok: false, message: 'HTTP ' + r.status }; });
        if (!d.ok) return { ok: false, message: d.message || ('HTTP ' + r.status) };
        // ⚠️ 옛 백엔드는 endDate 를 모르고 첫날만 등록한다 — 돌아온 끝 날짜로 확인해 드러낸다
        var warn = '';
        if (body.endDate && d.end && String(d.end).slice(0, 10) < body.endDate) warn = T(' (⚠️ 첫날만 등록됨 — 백엔드를 재시작한 뒤 다시 등록하세요)', ' (⚠️ only the first day was saved — restart the backend)');
        return { ok: true, eventId: d.eventId, warn: warn };
    }

    function toOutlook(ev) {
        var blob = new Blob([window._calAddIcs(ev)], { type: 'text/calendar;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = (ev.title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) || 'event') + '_' + compact(ev.date) + '.ics';
        document.body.appendChild(a); a.click(); a.remove();     // js/86 이 연결 프로그램(Outlook)으로 연다, 없으면 내려받기
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        return { ok: true };
    }

    function setStatus(msg, kind) {
        var el = document.getElementById('caladd-status');
        if (!el) return;
        el.textContent = msg || '';
        el.style.color = kind === 'error' ? '#d32f2f' : (kind === 'ok' ? '#2b8a3e' : '#555');
    }

    window.calAddEventSubmit = async function () {
        var c = window._calAddCollect();
        if (c.error) { setStatus(c.error, 'error'); return; }
        var ev = c.ev, tg = {};
        window.CAL_ADD_TARGETS.forEach(function (t) { var cb = document.getElementById('caladd-t-' + t.id); tg[t.id] = !!(cb && cb.checked); });
        if (!Object.keys(tg).some(function (k) { return tg[k]; })) { setStatus(T('보낼 곳을 하나 이상 고르세요.', 'Pick at least one calendar.'), 'error'); return; }
        try { localStorage.setItem(KEY, JSON.stringify(tg)); } catch (e) {}
        var btn = document.getElementById('caladd-submit'); if (btn) btn.disabled = true;
        var out = [], failed = false;
        try {
            if (tg.gw) {
                setStatus(T('그룹웨어에 등록하는 중…', 'Saving to groupware…'), 'busy');
                var g = await toGroupware(ev);
                if (g.ok) out.push('🏢 ' + T('그룹웨어 등록됨', 'groupware saved') + g.warn);
                else { failed = true; out.push('🏢 ' + T('그룹웨어 실패: ', 'groupware failed: ') + g.message); }
                if (g.ok && window._gwLoadEvents && window._gwState) {
                    if (window._gwState.mode !== 'gw' && window._gwToggleOverlay) window._gwToggleOverlay();   // 방금 넣은 것이 보이게
                    else window._gwLoadEvents(true);
                }
            }
            if (tg.outlook) { toOutlook(ev); out.push('📅 ' + T('Outlook 파일 열림 — Outlook 창에서 [저장]', 'Outlook file opened — press Save in Outlook')); }
            if (tg.google) {
                var w = window.open(window._calAddGoogleUrl(ev), '_blank', 'noopener');
                out.push('🟦 ' + (w === null && !window._calAddTestNoPopupCheck ? T('Google 창이 막혔습니다(팝업 차단)', 'Google tab blocked by popup blocker') : T('Google 창 열림 — 거기서 [저장]', 'Google tab opened — press Save there')));
            }
        } catch (e) {
            failed = true; out.push('⚠️ ' + (e && e.message ? e.message : String(e)));
        } finally { if (btn) btn.disabled = false; }
        setStatus(out.join(' · '), failed ? 'error' : 'ok');
        if (window.showToast) window.showToast(out.join('\n'), failed ? 'warning' : 'success');
        if (!failed) setTimeout(function () { window.calAddEventClose(); }, 1200);
    };

    window.calAddEventClose = function () { var m = document.getElementById('cal-add-modal'); if (m) m.style.display = 'none'; };
    window.calAddToggleAllDay = function () {
        var on = !!(document.getElementById('caladd-allday') || {}).checked;
        var t = document.getElementById('caladd-times'); if (t) t.style.display = on ? 'none' : 'flex';
    };

    /** 열기 — dateKey(YYYY-MM-DD)를 주면 그 날로 채운다 */
    window.calAddEventOpen = function (dateKey) {
        var d0 = /^\d{4}-\d{2}-\d{2}$/.test(dateKey || '') ? dateKey : ymd(new Date());
        var tg = targets();
        var wrap = document.getElementById('cal-add-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'cal-add-modal';
            wrap.style.cssText = 'position:fixed; inset:0; z-index:10050; display:none; pointer-events:none;';
            document.body.appendChild(wrap);
        }
        var inp = 'height:31px; padding:0 8px; border:1px solid #ced4da; border-radius:6px; font-size:13px; box-sizing:border-box;';
        var lab = 'display:block; font-size:12px; color:#555; margin:10px 0 4px;';
        wrap.innerHTML =
'<div id="cal-add-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(480px,94vw); max-height:88vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
  '<div id="cal-add-drag" style="flex-shrink:0; padding:13px 18px; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; cursor:grab; user-select:none;">' +
    '<span>➕ ' + esc(T('일정 추가', 'Add event')) + '</span>' +
    '<button onclick="window.calAddEventClose()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button>' +
  '</div>' +
  '<div style="flex:1; min-height:0; overflow-y:auto; padding:4px 18px 16px;">' +
    '<label style="' + lab + '">' + esc(T('제목', 'Title')) + '</label>' +
    '<input id="caladd-title" type="text" maxlength="80" placeholder="' + esc(T('예: 출장 (LNW 미국)', 'e.g. Business trip')) + '" style="' + inp + ' width:100%;">' +
    '<div style="display:flex; gap:10px; align-items:flex-end;">' +
      '<div style="flex:1;"><label style="' + lab + '">' + esc(T('시작 날짜', 'Start date')) + '</label><input id="caladd-date" type="date" value="' + d0 + '" onchange="var e=document.getElementById(\'caladd-end\'); if(e && (!e.value || e.value < this.value)) e.value=this.value;" style="' + inp + ' width:100%;"></div>' +
      '<div style="flex:1;"><label style="' + lab + '">' + esc(T('끝 날짜', 'End date')) + '</label><input id="caladd-end" type="date" value="' + d0 + '" style="' + inp + ' width:100%;"></div>' +
      '<label style="display:flex; align-items:center; gap:4px; font-size:12.5px; height:31px; white-space:nowrap;"><input id="caladd-allday" type="checkbox" checked onchange="window.calAddToggleAllDay()"> ' + esc(T('종일', 'All day')) + '</label>' +
    '</div>' +
    '<div id="caladd-times" style="display:none; gap:10px;">' +
      '<div style="flex:1;"><label style="' + lab + '">' + esc(T('시작 시간', 'Start time')) + '</label><input id="caladd-start" type="time" value="09:00" style="' + inp + ' width:100%;"></div>' +
      '<div style="flex:1;"><label style="' + lab + '">' + esc(T('끝 시간', 'End time')) + '</label><input id="caladd-endtime" type="time" value="10:00" style="' + inp + ' width:100%;"></div>' +
    '</div>' +
    '<label style="' + lab + '">' + esc(T('장소', 'Location')) + '</label>' +
    '<input id="caladd-loc" type="text" maxlength="80" style="' + inp + ' width:100%;">' +
    '<label style="' + lab + '">' + esc(T('상세내용', 'Details')) + '</label>' +
    '<textarea id="caladd-desc" rows="3" maxlength="500" style="width:100%; box-sizing:border-box; padding:6px 8px; border:1px solid #ced4da; border-radius:6px; font-size:13px; font-family:inherit; resize:vertical;"></textarea>' +
    '<label style="' + lab + '">' + esc(T('보낼 곳', 'Send to')) + '</label>' +
    window.CAL_ADD_TARGETS.map(function (t) {
        return '<label style="display:flex; align-items:center; gap:8px; padding:6px 10px; border:1px solid #dde3ea; border-radius:6px; margin-bottom:6px; cursor:pointer;">' +
            '<input id="caladd-t-' + t.id + '" type="checkbox"' + (tg[t.id] ? ' checked' : '') + '>' +
            '<b style="font-size:12.5px;">' + esc(t.label) + '</b><span style="font-size:11.5px; color:#888;">' + esc(t.sub) + '</span></label>';
    }).join('') +
    '<div id="caladd-status" style="font-size:12px; min-height:16px; margin-top:6px;"></div>' +
    '<div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">' +
      '<button onclick="window.calAddEventClose()" style="height:31px; padding:0 14px; border:1px solid #ced4da; background:#fff; color:#555; border-radius:6px; font-size:13px; cursor:pointer;">' + esc(T('취소', 'Cancel')) + '</button>' +
      '<button id="caladd-submit" onclick="window.calAddEventSubmit()" style="height:31px; padding:0 16px; border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer;">➕ ' + esc(T('등록', 'Add')) + '</button>' +
    '</div>' +
  '</div>' +
'</div>';
        wrap.style.display = 'block';
        if (window._makeDraggable) window._makeDraggable('cal-add-box', 'cal-add-drag');
        if (window._bindClickToFront) window._bindClickToFront('cal-add-modal');
        if (window.bringModalToFront) window.bringModalToFront('cal-add-modal');
        setTimeout(function () { var t = document.getElementById('caladd-title'); if (t) t.focus(); }, 30);
    };

    // 헤더 버튼 — 🏢 그룹웨어 일정 버튼 왼쪽에(같은 모양 클래스)
    function mountBtn() {
        if (document.getElementById('cal-add-btn')) return;
        var ref = document.getElementById('gw-cal-toggle-btn');
        if (!ref) return;
        var b = document.createElement('button');
        b.id = 'cal-add-btn'; b.type = 'button'; b.className = 'ep-theme-hover-btn';
        b.title = T('일정 추가 — 그룹웨어에 바로 등록, Outlook·Google 은 미리 채운 창에서 저장', 'Add an event — groupware directly, Outlook/Google via a prefilled window');
        b.style.cssText = 'padding:6px 12px; margin-right:6px; background:#e0f5f7; border:none; color:#00707d; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; transition:background .15s; white-space:nowrap;';
        b.textContent = '➕ ' + T('일정 추가', 'Add event');
        b.onclick = function () { window.calAddEventOpen(); };
        ref.parentNode.insertBefore(b, ref);
    }

    // 날짜 팝업(날짜 숫자 클릭) 맨 위에 "이 날 일정 추가"
    var _origDay = window.calShowDayPopup;
    if (typeof _origDay === 'function') {
        window.calShowDayPopup = function (dateKey, targetIdx) {
            var r = _origDay.apply(this, arguments);
            if (targetIdx === undefined) {
                var body = document.getElementById('cal-day-popup-body');
                if (body && !body.querySelector('[data-caladd]')) {
                    var d = document.createElement('div');
                    d.setAttribute('data-caladd', '1');
                    d.style.cssText = 'margin-bottom:8px;';
                    d.innerHTML = '<button style="font-size:11.5px; padding:3px 10px; border:1px solid #a3d9e0; border-radius:4px; background:#e0f5f7; color:#00707d; cursor:pointer;">➕ ' + esc(T('이 날 일정 추가', 'Add event on this day')) + '</button>';
                    d.firstChild.onclick = function (e) { e.stopPropagation(); var o = document.getElementById('cal-day-popup-overlay'); if (o) o.style.display = 'none'; window.calAddEventOpen(dateKey); };
                    body.insertBefore(d, body.firstChild);
                }
            }
            return r;
        };
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBtn); else mountBtn();
    setTimeout(mountBtn, 1500);
})();
