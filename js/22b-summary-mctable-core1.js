// [분리됨] 원본: js/22-tabs-summary-mctable.js 의 1283~2440행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 탭 · 서머리 · M.C테이블 렌더링 1/4
window._toggleAlarmSection = function(id) {
    const el    = document.getElementById(id);
    const arrow = document.getElementById(id + '-arrow');
    if (!el) return;
    const open = el.style.display !== 'none';
    el.style.display = open ? 'none' : 'block';
    const isEn = window._currentLang === 'en';
    if (arrow) arrow.textContent = open ? (isEn ? '▶ Expand' : '▶ 펼치기') : (isEn ? '▼ Collapse' : '▼ 접기');
};
// 📂 [2026-11-26 사용자 요청 "공지/알람 모달 펼치기를 기본값으로"] 열 때마다 구역을 전부 펼친다 — 전엔 처음엔 모두 접혀 있고
//    한 번 접어 두면 다음에 열어도 그대로라, 내용을 보려면 매번 ▶ 를 눌러야 했다. 접는 건 그 자리에서만(다음에 열면 다시 펼침).
window._alarmSectionsOpen = function(ids) {
    const isEn = window._currentLang === 'en';
    (ids || []).forEach(function(id) {
        const el = document.getElementById(id), arrow = document.getElementById(id + '-arrow');
        if (el) el.style.display = 'block';
        if (arrow) arrow.textContent = isEn ? '▼ Collapse' : '▼ 접기';
    });
};

// 💡 [2026-08-31] "처음 사용자 — 설치 안내" 섹션 안의 탭 전환 — 설치(Step1~4)/Telegram(Step5) 내용을
//    한 번에 다 펼쳐 보여주면 너무 길어서, 예전 팝업(install-guide-modal)과 동일하게 하나씩만
//    보이는 탭 방식으로 유지한다. ig-tab-*/ig-content-* id는 예전 팝업 것을 그대로 재사용.
window._switchAsInstallTab = function(tab) {
    const isSetup = tab === 'setup';
    const cSetup = document.getElementById('ig-content-setup');
    const cTg    = document.getElementById('ig-content-telegram');
    if (cSetup) cSetup.style.display = isSetup ? 'block' : 'none';
    if (cTg)    cTg.style.display    = isSetup ? 'none' : 'block';
    const tSetup = document.getElementById('ig-tab-setup');
    const tTg    = document.getElementById('ig-tab-telegram');
    if (tSetup) {
        tSetup.style.color = isSetup ? '#2c5f8a' : '#888';
        tSetup.style.borderBottom = isSetup ? '2px solid #2c5f8a' : '2px solid transparent';
        tSetup.style.background = isSetup ? '#f8fbff' : '#fff';
    }
    if (tTg) {
        tTg.style.color = isSetup ? '#888' : '#2c5f8a';
        tTg.style.borderBottom = isSetup ? '2px solid transparent' : '2px solid #2c5f8a';
        tTg.style.background = isSetup ? '#fff' : '#f8fbff';
    }
};

// ── Drive 드롭다운 메뉴 토글 ──────────────────────────────────
window._toggleDriveMenu = function(forceClose) {
    const menu = document.getElementById('tg-drive-menu');
    if (!menu) return;
    const show = forceClose === false ? false : menu.style.display === 'none';
    menu.style.display = show ? 'block' : 'none';
    if (show) {
        const close = (e) => {
            if (!menu.contains(e.target) && !e.target.closest('[onclick*="_toggleDriveMenu"]')) {
                menu.style.display = 'none';
            }
            document.removeEventListener('click', close);
        };
        setTimeout(() => document.addEventListener('click', close), 0);
    }
};

// ══════════════════════════════════════════════════════════════
// 📢 Notice (공지 관리) — 알람 계승형 반복 공지 시스템
// ══════════════════════════════════════════════════════════════

window._noticeItems = [];
window._noticeLogs  = [];
window._noticeLoad = function() {
    try { window._noticeItems = JSON.parse(localStorage.getItem('gantt_notice_items') || '[]'); } catch(e) { window._noticeItems = []; }
    try { window._noticeLogs  = JSON.parse(localStorage.getItem('gantt_notice_logs')  || '[]'); } catch(e) { window._noticeLogs  = []; }
};
window._noticeSave = function() {
    try {
        localStorage.setItem('gantt_notice_items', JSON.stringify(window._noticeItems));
        localStorage.setItem('gantt_notice_logs',  JSON.stringify(window._noticeLogs));
    } catch(e) {}
};
window._noticeLoad();
const _noticeAlarmKey = (id, day) => `gantt_notice_${id}_d${day}`;

window.renderNoticeTab = function() {
    window._noticeLoad();
    const tbody = document.getElementById('notice-table-body');
    if (!tbody) return;
    // 전체선택 체크박스·선택삭제 버튼 상태 초기화
    const selAllCb = document.getElementById('notice-select-all');
    const delSelBtn = document.getElementById('btn-notice-delete-selected');
    if (selAllCb) selAllCb.checked = false;
    if (delSelBtn) delSelBtn.style.display = 'none';
    const _niEn = window._currentLang === 'en';
    if (!window._noticeItems.length) {
        tbody.innerHTML = `<tr><td colspan="9" style="padding:24px 10px;text-align:center;color:#999;font-size:12.5px;">${_niEn ? 'No notices registered. Click [+ Add Notice] to add one.' : '등록된 공지가 없습니다. [+ 공지 등록] 버튼을 눌러 추가하세요.'}</td></tr>`;
        window._noticeRenderLog(); window.loadScheduleRulesFromBackend(); return;
    }
    const today = new Date(); today.setHours(0,0,0,0);
    tbody.innerHTML = window._noticeItems.map((n, i) => {
        const no      = i + 1; // #NI 번호와 일치 (1-based)
        const deadline = new Date(n.deadline); deadline.setHours(0,0,0,0);
        const diffDays = Math.ceil((deadline - today) / 86400000);
        const dDayStr  = diffDays===0?'D-Day':diffDays>0?`D-${diffDays}`:`D+${Math.abs(diffDays)}`;
        const isPast   = diffDays < 0;
        const isActive = n.status !== 'paused';
        const statusDot = isPast
            ? `<span style="font-size:16px;" title="발송 기간 종료">✅</span>`
            : `<span onclick="window.toggleNoticePause('${n.id}')" style="font-size:16px; cursor:pointer;" title="${isActive ? '🟢 발송 중 — 클릭하여 일시정지' : '🔴 정지됨 — 클릭하여 재개'}">${isActive ? '🟢' : '🔴'}</span>`;
        const lastSent = n.sentLog&&n.sentLog.length ? n.sentLog[n.sentLog.length-1].sentAt.slice(0,10) : '-';
        const rcp = n.recipients || [];
        const chParts = [];
        if (rcp.some(r=>r.emailOn)) chParts.push('<span title="이메일 발송 포함">📧</span>');
        if (rcp.some(r=>r.tgOn))    chParts.push('<span title="텔레그램 발송 포함">💬</span>');
        const targetLabel = chParts.join(' ') || '-';
        const dDaysLabel  = (n.alarmDays||[]).map(d=>`D-${d}`).join(', ');
        const rowBg = i%2===0?'#fff':'#e8f2f3';
        return `<tr style="background:${rowBg};border-bottom:1px solid #cfe3e5;" data-notice-id="${n.id}">
          <td style="padding:6px 6px;text-align:center;">
            <input type="checkbox" class="notice-row-cb" data-id="${n.id}" data-idx="${i}"
                   onclick="window._noticeCbClick(event, this, ${i})"
                   style="cursor:pointer; width:14px; height:14px; display:block; margin:0 auto;">
          </td>
          <td style="padding:6px 6px;text-align:center;font-size:11.5px;color:#888;" title="#NI${no}">${no}</td>
          <td style="padding:6px 8px;text-align:center;font-size:16px;">${statusDot}</td>
          <td style="padding:6px 8px;">
            <div style="font-weight:bold;color:#333;font-size:12.5px;">${n.title}</div>
            <div style="font-size:11px;color:#888;margin-top:2px;max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${n.body}</div>
          </td>
          <td style="padding:6px 8px;text-align:center;font-size:12.5px;color:#555;">${targetLabel}</td>
          <td class="${window._dateDayCls(n.deadline)}" style="padding:6px 8px;text-align:center;font-size:12.5px;color:${isPast?'#aaa':'#333'};${isPast?' opacity:.6;':''}">${n.deadline}</td>
          <td style="padding:6px 8px;text-align:center;">
            <span style="font-size:12.5px;font-weight:bold;color:${diffDays<=3&&diffDays>=0?'#e03131':diffDays<0?'#aaa':'#2c5f8a'};">${dDayStr}</span>
            <div style="font-size:10px;color:#aaa;">${dDaysLabel}</div>
          </td>
          <td style="padding:6px 8px;text-align:center;font-size:11.5px;color:#666;">${lastSent}</td>
          <td style="padding:6px 8px;text-align:center;">
            <div style="display:flex;gap:4px;justify-content:center;flex-wrap:nowrap;">
              <button onclick="window.sendNoticeNow('${n.id}')" title="즉시 발송"
                onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';"
                style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:13px;border:1px solid #a5c8f0;color:#1a4f7a;background:#e8f4fd;border-radius:4px;cursor:pointer;padding:0;box-sizing:border-box;transition:background .15s, border-color .15s;">📤</button>
              <button onclick="window.openNoticeModal('${n.id}')" title="수정"
                onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';"
                style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:13px;border:1px solid #edbf85;color:#a85d0a;background:#fbead9;border-radius:4px;cursor:pointer;padding:0;box-sizing:border-box;transition:background .15s, border-color .15s;">✏️</button>
              <button onclick="window.deleteNoticeItem('${n.id}')" title="삭제"
                onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';"
                style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:13px;border:1px solid #eeb0ac;color:#b1432f;background:#fbe4e2;border-radius:4px;cursor:pointer;padding:0;box-sizing:border-box;transition:background .15s, border-color .15s;">🗑️</button>
            </div>
          </td>
        </tr>`;
    }).join('');
    window._noticeRenderLog();
    window.loadScheduleRulesFromBackend();
};

// 💡 [2026-09-13] Shift+Click 범위선택 / Ctrl+Click 개별선택 지원
window._noticeLastCbIdx = null;
window._noticeCbClick = function(ev, cb, idx) {
    const cbs = Array.from(document.querySelectorAll('.notice-row-cb'));
    if (ev.shiftKey && window._noticeLastCbIdx !== null) {
        // Shift: 마지막 클릭 ~ 현재 사이 전체를 현재 체크박스와 같은 상태로
        const from = Math.min(window._noticeLastCbIdx, idx);
        const to   = Math.max(window._noticeLastCbIdx, idx);
        cbs.forEach(function(c) {
            const i = parseInt(c.dataset.idx);
            if (i >= from && i <= to) c.checked = cb.checked;
        });
    }
    // Ctrl+Click: 이미 개별 토글이 브라우저 기본 동작 — 추가 처리 불필요
    window._noticeLastCbIdx = idx;
    window._noticeUpdateSelectState();
};

// 체크박스 선택 상태 갱신 — 선택삭제 버튼 표시/숨김 + 전체선택 체크박스 상태 동기화
window._noticeUpdateSelectState = function() {
    const cbs = document.querySelectorAll('.notice-row-cb');
    const checked = Array.from(cbs).filter(c => c.checked);
    const selAllCb = document.getElementById('notice-select-all');
    const delSelBtn = document.getElementById('btn-notice-delete-selected');
    if (selAllCb) selAllCb.checked = cbs.length > 0 && checked.length === cbs.length;
    // 🟨 [2026-11-26 "행 강조 통일"] 체크한 행은 다른 표의 선택 행(.bm-selected)과 같은 노란 배경 — 전엔 체크박스만 바뀌고 줄은 그대로였다
    cbs.forEach(c => { const tr = c.closest('tr'); if (tr) tr.classList.toggle('ui-row-checked', c.checked); });
    if (delSelBtn) {
        if (checked.length > 0) {
            const _en = window._currentLang === 'en';
            delSelBtn.textContent = `🗑️ ${_en ? 'Delete Selected' : '선택 삭제'} (${checked.length})`;
            delSelBtn.style.display = '';
        } else {
            delSelBtn.style.display = 'none';
        }
    }
};

// 전체선택/해제
window._noticeToggleSelectAll = function(checked) {
    document.querySelectorAll('.notice-row-cb').forEach(c => { c.checked = checked; });
    window._noticeLastCbIdx = null;
    window._noticeUpdateSelectState();
};

// 선택된 공지 일괄 삭제
window.deleteSelectedNotices = function() {
    const cbs = Array.from(document.querySelectorAll('.notice-row-cb:checked'));
    if (!cbs.length) return;
    const ids = cbs.map(c => c.dataset.id);
    const _en = window._currentLang === 'en';
    if (!confirm(_en
        ? `Delete ${ids.length} selected notice(s)? This cannot be undone.`
        : `선택한 공지 ${ids.length}건을 삭제하시겠습니까? 되돌릴 수 없습니다.`)) return;
    window._noticeItems = window._noticeItems.filter(n => !ids.includes(n.id));
    window._noticeSave();
    window.renderNoticeTab();
    const msg = _en ? `${ids.length} notice(s) deleted.` : `공지 ${ids.length}건을 삭제했습니다.`;
    if (window.showToast) window.showToast(msg); else alert(msg);
};

window._noticeRenderLog = function() {
    const list = document.getElementById('notice-log-list');
    if (!list) return;
    const _isEn = window._currentLang === 'en';
    if (!window._noticeLogs.length) { list.innerHTML='<span style="color:#aaa;">' + (_isEn ? 'No send logs.' : '발송 로그가 없습니다.') + '</span>'; return; }
    list.innerHTML = window._noticeLogs.slice(0,30).map(l =>
        `<div style="padding:5px 0;border-bottom:1px solid #f5f5f5;font-size:12px;">
          <span style="color:#aaa;font-size:11px;">${l.time}</span>
          <span style="margin-left:8px;font-weight:bold;color:#333;">${l.title}</span>
          <span style="margin-left:6px;color:#2c5f8a;font-size:11px;">${l.result}</span>
        </div>`
    ).join('');
};

window.openNoticeModal = async function(id) {
    const modal = document.getElementById('notice-modal');
    const bg    = document.getElementById('notice-modal-bg');
    if (!modal) return;
    window._alarmSectionsOpen(['nm-sec-content', 'nm-sec-send', 'nm-sec-recip']);   // 📂 구역은 늘 펼친 채로 연다

    window._nmPersonal = false;   // ⏰ 업무 알람(나에게)만 true — openTaskReminder·규칙 고치기가 켠다
    window._nmSetKind(false);

    // 커스텀 D-day 초기화
    window._nmCustomDays = [];
    window._nmRenderCustomTags();

    // 기간·반복 예약 필드 초기화 (레거시 D-day 공지 등록/수정 경로이므로 항상 발송방식=D-day로 리셋)
    window._nmSpecificDates = [];
    window._nmRenderSpecificDateTags();
    const dEl = document.getElementById('nm-mode-dday'); if (dEl) dEl.checked = true;
    window._nmToggleMode();
    const rEl = document.getElementById('nm-datemode-range'); if (rEl) rEl.checked = true;
    window._nmToggleDateMode();
    ['nm-recur-start','nm-recur-end'].forEach(i => { const el=document.getElementById(i); if(el) el.value=''; });
    const diEl = document.getElementById('nm-recur-day-interval'); if (diEl) diEl.value = 1;
    const stEl = document.getElementById('nm-recur-send-time'); if (stEl) stEl.value = '09:00';
    const ruleIdEl = document.getElementById('nm-schedule-rule-id'); if (ruleIdEl) ruleIdEl.value = '';

    document.getElementById('nm-edit-id').value = id || '';
    const _nmEn = window._currentLang === 'en';
    document.getElementById('notice-modal-title').textContent = id ? (_nmEn ? '📢 Edit Notice' : '📢 공지 수정') : (_nmEn ? '📢 Add Notice' : '📢 공지 등록');

    if (id) {
        const n = window._noticeItems.find(x => x.id === id);
        if (n) {
            document.getElementById('nm-title').value    = n.title;
            document.getElementById('nm-body').value     = n.body;
            document.getElementById('nm-deadline').value = n.deadline;

            // 기본 체크박스 복원
            [7,3,1,0].forEach(d => {
                const el = document.getElementById(`nm-d${d}`);
                if (el) el.checked = (n.alarmDays || []).includes(d);
            });
            // 커스텀 D-day 복원 (7,3,1,0 제외)
            window._nmCustomDays = (n.alarmDays || []).filter(d => ![7,3,1,0].includes(d));
            window._nmRenderCustomTags();

            }
    } else {
        ['nm-title','nm-body','nm-deadline'].forEach(i => { const el=document.getElementById(i); if(el) el.value=''; });
        [7,3,1].forEach(d => { const el=document.getElementById(`nm-d${d}`); if(el) el.checked=true; });
        const d0 = document.getElementById('nm-d0'); if(d0) d0.checked=false;
    }

    // 수신 대상 모드 — 수정 시 저장된 모드 복원, 신규 등록은 항상 개별수신(기존 동작과 동일)으로 시작
    const nExisting = id ? window._noticeItems.find(x => x.id === id) : null;
    const nmIsDefault = nExisting && nExisting.recipientMode === 'default';
    document.getElementById('nm-recip-mode-default').checked = !!nmIsDefault;
    document.getElementById('nm-recip-mode-custom').checked  = !nmIsDefault;
    window._nmLoadRecipients(nExisting);
    // 💡 [2026-08-31 버그 수정] 'block'으로 열면 CSS의 display:flex(헤더/본문 스크롤/푸터 3단 레이아웃)가
    //    인라인 스타일에 덮여 무효화된다 — 반드시 'flex'로 열어야 본문 스크롤·리사이즈가 의도대로 동작함.
    modal.style.display='flex';
    bg.style.display='flex';
    window.bringModalToFront('notice-modal');
};
window.closeNoticeModal = function() {
    const m=document.getElementById('notice-modal'); if(m) m.style.display='none';
    const b=document.getElementById('notice-modal-bg'); if(b) b.style.display='none';
};

// _noticeModalDragStart 제거 → _makeDraggable 공통 함수로 대체됨

// 통합 수신자 행 추가 — 이름 입력 → 이메일/텔레그램 자동완성, 채널별 on/off 토글
window._nmAddRecipientRow = function(name='', email='', telegramId='', emailOn=true, tgOn=true, auto=false) {
    const list = document.getElementById('nm-recipient-list');
    if (!list) return;
    const row = document.createElement('div');
    row.className = 'nm-recipient-row';
    row.dataset.email = email;
    row.dataset.tg = telegramId;
    row.style.cssText = 'display:grid; grid-template-columns:88px 52px 1fr 28px 28px 26px; column-gap:6px; align-items:center; padding:4px 0; border-bottom:1px solid #eee;';
    row.innerHTML = `
        <input class="nm-rr-name u-input" placeholder="${window._currentLang === 'en' ? 'Name (autocomplete)' : '이름 (자동완성)'}" value="${name}"
               list="nm-addr-namelist" oninput="window._nmRecipientAutofill(this)"
               style="width:100%; padding:5px 8px; border:1px solid #ddd; border-radius:4px; font-size:12px; box-sizing:border-box;">
        <span style="font-size:10px; color:#2c5f8a; background:${auto ? '#eaf2fa' : 'transparent'}; border-radius:3px; padding:2px 5px; white-space:nowrap; text-align:center; visibility:${auto ? 'visible' : 'hidden'};">summary</span>
        <span class="nm-rr-info" style="font-size:11px; color:#666; background:#f1f3f5; border-radius:10px; padding:2px 9px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; box-sizing:border-box;">${email || telegramId ? [email, telegramId ? 'TG:'+telegramId : ''].filter(Boolean).join(' · ') : '이름 입력 시 자동완성'}</span>
        <button type="button" class="nm-rr-email-btn" onclick="window._nmToggleChannel(this)"
                title="이메일 발송 on/off"
                style="width:28px; height:26px; border:1px solid ${emailOn?'#27ae60':'#ccc'}; background:${emailOn?'#e8f7ee':'#fff'}; color:${emailOn?'#27ae60':'#aaa'}; border-radius:3px; cursor:pointer; font-size:12px; padding:0;">📧</button>
        <button type="button" class="nm-rr-tg-btn" onclick="window._nmToggleChannel(this)"
                title="텔레그램 발송 on/off"
                style="width:28px; height:26px; border:1px solid ${tgOn?'#27ae60':'#ccc'}; background:${tgOn?'#e8f7ee':'#fff'}; color:${tgOn?'#27ae60':'#aaa'}; border-radius:3px; cursor:pointer; font-size:12px; padding:0;">💬</button>
        <button type="button" title="받는 사람에서 빼기" data-en-title="Remove recipient" onclick="this.closest('.nm-recipient-row').remove(); window._asSyncRecipHeaderPad('nm-recipient-list');"
                style="width:26px; height:26px; border:none; background:none; color:#e03131; cursor:pointer; font-size:15px; padding:0;">✕</button>`;
    row.querySelector('.nm-rr-email-btn').dataset.on = emailOn ? '1' : '0';
    row.querySelector('.nm-rr-tg-btn').dataset.on = tgOn ? '1' : '0';
    list.appendChild(row);
    window._asSyncRecipHeaderPad('nm-recipient-list');

    window.attachAddressAutocomplete(row.querySelector('.nm-rr-name'), null, false, function(person) {
        row.dataset.email = person.email || '';
        row.dataset.tg = person.telegramId || '';
        const info = row.querySelector('.nm-rr-info');
        if (info) info.textContent = [person.email, person.telegramId ? 'TG:'+person.telegramId : ''].filter(Boolean).join(' · ') || '이메일/텔레그램 미등록';
    });
};

window._nmApplyChannelState = function(btn, on) {
    btn.dataset.on = on ? '1' : '0';
    btn.style.borderColor = on ? '#27ae60' : '#ccc';
    btn.style.background  = on ? '#e8f7ee' : '#fff';
    btn.style.color       = on ? '#27ae60' : '#aaa';
};

window._nmToggleChannel = function(btn) {
    window._nmApplyChannelState(btn, btn.dataset.on !== '1');
};

// 일괄 채널 토글 — 현재 전원 ON이면 전체 OFF, 하나라도 OFF면 전체 ON
window._nmBulkToggleChannel = function(type) {
    const btns = document.querySelectorAll('.nm-rr-' + type + '-btn');
    if (!btns.length) return;
    const allOn = Array.from(btns).every(b => b.dataset.on === '1');
    btns.forEach(b => window._nmApplyChannelState(b, !allOn));
};

// 일괄 삭제
window._nmBulkRemoveAll = function() {
    const list = document.getElementById('nm-recipient-list');
    if (list && list.children.length && confirm(window._t('수신자를 전체 삭제할까요?', 'Remove all recipients?'))) {
        list.innerHTML = '';
        window._asSyncRecipHeaderPad('nm-recipient-list');
    }
};

// (함수 전체 삭제 — attachAddressAutocomplete의 onPick 콜백으로 대체됨)

// 💡 [2026-08-31 신규] 수신 대상 기본수신/개별수신 — 업무별 알람과 동일한 개념/명단(gantt_alarm_settings
//    .ccList)을 공유한다. 라디오를 바꾸면 그 시점 값으로 목록을 다시 그림(미저장 편집은 버려짐 —
//    D-day 체크박스처럼 "저장"을 눌러야 확정되는 폼이라 자연스러운 동작, 업무별 알람과 동일 정책).
window._nmToggleRecipMode = function() {
    window._nmLoadRecipients(window._noticeItems.find(x => x.id === document.getElementById('nm-edit-id').value));
};

// Summary 담당자 기준 자동 등록 + 저장된 값 복원 (신규/수정 공통) — 기본수신/개별수신에 따라 소스가 다름
window._nmLoadRecipients = function(n) {
    const list = document.getElementById('nm-recipient-list');
    if (!list) return;
    list.innerHTML = '';

    const isDefault = document.getElementById('nm-recip-mode-default')?.checked;
    if (isDefault) {
        window._computeDefaultCcList().forEach(r => window._nmAddRecipientRow(r.name, r.email, r.telegramId, r.emailOn, r.tgOn, r.auto));
        return;
    }
    if (n && Array.isArray(n.recipients) && n.recipients.length) {
        n.recipients.forEach(r => window._nmAddRecipientRow(r.name, r.email, r.telegramId, r.emailOn !== false, r.tgOn !== false, !!r.auto));
        return;
    }
    // 💡 [2026-09-01] 신규 개별수신 항목도 Summary 담당자를 자동으로 불러오되, 채널 체크(이메일/텔레그램)는
    //    기본수신(_computeDefaultCcList)과 동일하게 꺼진 상태로 시작 — 예전엔 이메일이 자동으로 켜져 있어서
    //    확인 없이 발송될 수 있었음. 사용자가 직접 켜야 그 사람에게 발송된다.
    const auto = window._autoRegisterCcFromMembers ? window._autoRegisterCcFromMembers() : [];
    const seen = new Set();
    auto.filter(m => { if (seen.has(m.email)) return false; seen.add(m.email); return true; })
        .forEach(m => {
            const p = window._addrFindByName ? window._addrFindByName(m.name) : null;
            window._nmAddRecipientRow(m.name, m.email, p ? (p.telegramId || '') : '', false, false, true);
        });
};

// ── 커스텀 D-day 태그 관리 ────────────────────────────────────
window._nmCustomDays = [];

window._nmAddCustomDay = function() {
    const input = document.getElementById('nm-d-custom');
    const val   = parseInt(input?.value);
    if (!val || val < 1 || val > 365) { input && input.focus(); return; }
    // 기본 체크박스와 중복 방지
    const presets = [7,3,1,0];
    if (presets.includes(val)) {
        const cb = document.getElementById(`nm-d${val}`);
        if (cb) { cb.checked = true; input.value = ''; return; }
    }
    if (window._nmCustomDays.includes(val)) { input.value = ''; return; }
    window._nmCustomDays.push(val);
    window._nmRenderCustomTags();
    input.value = '';
};

window._nmRenderCustomTags = function() {
    const wrap = document.getElementById('nm-d-custom-tags');
    if (!wrap) return;
    wrap.innerHTML = window._nmCustomDays.sort((a,b)=>b-a).map(d =>
        `<span style="display:inline-flex;align-items:center;gap:3px;padding:2px 8px;background:#e8f0fb;border:1px solid #b0c4e8;border-radius:12px;font-size:11.5px;color:#2c5f8a;">
          D-${d}
          <button type="button" onclick="window._nmRemoveCustomDay(${d})"
                  style="background:none;border:none;cursor:pointer;color:#888;font-size:11px;padding:0;line-height:1;">✕</button>
        </span>`
    ).join('');
};

window._nmRemoveCustomDay = function(d) {
    window._nmCustomDays = window._nmCustomDays.filter(x => x !== d);
    window._nmRenderCustomTags();
};

// ── 발송 방식(D-day / 기간·반복) 및 날짜 지정방식(기간 / 특정 날짜) 토글 ──────
window._nmToggleMode = function() {
    const isRecur = document.getElementById('nm-mode-recur')?.checked;
    const ddayEl  = document.getElementById('nm-dday-fields');
    const recurEl = document.getElementById('nm-recur-fields');
    if (ddayEl)  ddayEl.style.display  = isRecur ? 'none' : 'grid';
    if (recurEl) recurEl.style.display = isRecur ? 'block' : 'none';
};

window._nmToggleDateMode = function() {
    const isSpecific = document.getElementById('nm-datemode-specific')?.checked;
    const rangeEl = document.getElementById('nm-daterange-fields');
    const specEl  = document.getElementById('nm-specific-dates-fields');
    // 💡 [2026-09-01] 두 필드 모두 발송 시각과 한 줄에 나란히 배치되는 flex 아이템이라 'grid'/'block'
    //    대신 'flex'로 토글(위 HTML의 새 레이아웃 참고).
    if (rangeEl) rangeEl.style.display = isSpecific ? 'none' : 'flex';
    if (specEl)  specEl.style.display  = isSpecific ? 'flex' : 'none';
};

// ── 특정 날짜 태그 관리 (커스텀 D-day 패턴과 동일) ──────────────────────────
window._nmSpecificDates = [];

window._nmAddSpecificDate = function() {
    const input = document.getElementById('nm-specific-date-input');
    const val = input?.value;
    if (!val) { input && input.focus(); return; }
    if (window._nmSpecificDates.includes(val)) { input.value = ''; return; }
    window._nmSpecificDates.push(val);
    window._nmSpecificDates.sort();
    window._nmRenderSpecificDateTags();
    input.value = '';
};

window._nmRenderSpecificDateTags = function() {
    const wrap = document.getElementById('nm-specific-date-tags');
    if (!wrap) return;
    wrap.innerHTML = window._nmSpecificDates.map(d =>
        `<span style="display:inline-flex;align-items:center;gap:3px;padding:2px 8px;background:#e8f0fb;border:1px solid #b0c4e8;border-radius:12px;font-size:11.5px;color:#2c5f8a;">
          ${d}
          <button type="button" onclick="window._nmRemoveSpecificDate('${d}')"
                  style="background:none;border:none;cursor:pointer;color:#888;font-size:11px;padding:0;line-height:1;">✕</button>
        </span>`
    ).join('');
};

window._nmRemoveSpecificDate = function(d) {
    window._nmSpecificDates = window._nmSpecificDates.filter(x => x !== d);
    window._nmRenderSpecificDateTags();
};

// 수신자 수집 (이름/이메일/텔레그램ID + 채널별 on/off) — D-day/기간반복 저장 경로 공용
window._nmCollectRecipients = function() {
    return [...document.querySelectorAll('.nm-recipient-row')].map(row => {
        const name = row.querySelector('.nm-rr-name')?.value.trim() || '';
        return {
            name,
            email: row.dataset.email || '',
            telegramId: row.dataset.tg || '',
            emailOn: row.querySelector('.nm-rr-email-btn')?.dataset.on === '1',
            tgOn: row.querySelector('.nm-rr-tg-btn')?.dataset.on === '1'
        };
    }).filter(r => r.name && (r.emailOn || r.tgOn));
};

// 💡 [2026-08-31 신규] 지금 화면 상태(기본수신/개별수신)를 실제로 반영 — 기본수신이면 화면의 명단을
//    전체 공용 명단(gantt_alarm_settings.ccList, 업무별 알람과 동일 저장소)에 그대로 덮어써서 다른
//    공지·업무 알람에도 즉시 적용되게 하고, 개별수신이면 그냥 이 공지만의 명단으로 반환.
window._nmPersistRecipientMode = function() {
    const recipients = window._nmCollectRecipients();
    const recipientMode = document.getElementById('nm-recip-mode-default')?.checked ? 'default' : 'custom';
    if (recipientMode === 'default') {
        const cfg = window.loadAlarmSettings ? window.loadAlarmSettings() : {};
        cfg.ccList = recipients;
        localStorage.setItem('gantt_alarm_settings', JSON.stringify(cfg));
    }
    return { recipientMode, recipients };
};

window.saveNoticeItem = function() {
    const isRecur = document.getElementById('nm-mode-recur')?.checked;
    if (isRecur) { window._nmSaveRecurRule(); return; }

    const title    = document.getElementById('nm-title').value.trim();
    const body     = document.getElementById('nm-body').value.trim();
    const deadline = document.getElementById('nm-deadline').value;
    if (!title || !body || !deadline) { alert(window._t('제목, 내용, 기준일은 필수입니다.', 'Title, content, and base date are required.')); return; }

    // D-day 수집 (기본 체크박스 + 커스텀)
    const presetDays  = [7,3,1,0].filter(d => { const el=document.getElementById(`nm-d${d}`); return el&&el.checked; });
    const alarmDays   = [...new Set([...presetDays, ...(window._nmCustomDays||[])])].sort((a,b)=>b-a);

    const { recipientMode, recipients } = window._nmPersistRecipientMode();

    const editId = document.getElementById('nm-edit-id').value;
    if (editId) {
        const idx = window._noticeItems.findIndex(x => x.id === editId);
        if (idx >= 0) window._noticeItems[idx] = { ...window._noticeItems[idx], title, body, deadline, alarmDays, recipients, recipientMode };
    } else {
        window._noticeItems.push({
            id: 'notice_' + Date.now(), title, body, deadline, alarmDays,
            recipients, recipientMode,
            status: 'active', sentLog: [], createdAt: new Date().toISOString().slice(0,10)
        });
    }
    window._noticeSave();
    window.closeNoticeModal();
    window.renderNoticeTab();
};

// ── 기간·반복 예약 발송 규칙 저장 (백엔드 스케줄러가 "언제" 발송할지 담당) ──
window._nmSaveRecurRule = async function() {
    const title = document.getElementById('nm-title').value.trim();
    const body  = document.getElementById('nm-body').value.trim();
    if (!title || !body) { alert(window._t('제목, 내용은 필수입니다.', 'Title and content are required.')); return; }

    const { recipients } = window._nmPersistRecipientMode();
    if (!recipients.length) { alert(window._t('수신 대상을 1명 이상 추가해주세요.', 'Please add at least one recipient.')); return; }

    const dateMode = document.getElementById('nm-datemode-specific')?.checked ? 'specific' : 'range';
    let startDate = '', endDate = '', dayInterval = 1;
    if (dateMode === 'range') {
        startDate = document.getElementById('nm-recur-start').value;
        endDate   = document.getElementById('nm-recur-end').value;
        if (!startDate || !endDate) { alert(window._t('시작일/종료일을 입력해주세요.', 'Please enter the start/end date.')); return; }
        if (startDate > endDate) { alert(window._t('종료일이 시작일보다 빠릅니다.', 'The end date is earlier than the start date.')); return; }
        dayInterval = parseInt(document.getElementById('nm-recur-day-interval').value, 10) || 1;
    } else {
        if (!window._nmSpecificDates.length) { alert(window._t('특정 날짜를 1개 이상 추가해주세요.', 'Please add at least one specific date.')); return; }
    }

    // 💡 [2026-08-31] 시간창(시작~종료+몇시간마다) 대신 "발송 시각" 하나만 받음 — 백엔드 스키마는
    //    그대로 두고(hourStart/hourEnd/hourInterval), 시작=종료=이 시각으로 보내 하루 1번만 걸리게 함
    //    (_rule_today_buckets가 시작==종료면 그 시각 1개만 버킷으로 만듦 — kortek_backend.py 참고).
    const sendTime     = document.getElementById('nm-recur-send-time').value || '09:00';
    const hourStart    = sendTime;
    const hourEnd      = sendTime;
    const hourInterval = 1;
    const ruleId       = document.getElementById('nm-schedule-rule-id').value || undefined;

    const payload = {
        id: ruleId, type: 'notice', title, message: body, recipients,
        dateMode, startDate, endDate, specificDates: window._nmSpecificDates.slice(),
        dayInterval, hourStart, hourEnd, hourInterval, enabled: true
    };
    if (window._nmPersonal) payload.personal = true;   // ⏰ 업무 알람 — '📢 공지 메일' 스위치와 따로 나간다
    // 간트 업무의 알람 규칙(type 'alarm')을 여기서 고치면 종류·업무 연결을 그대로 둔다
    const oldRule = ruleId && Array.isArray(window._scheduleRules) ? window._scheduleRules.find(x => x.id === ruleId) : null;
    if (oldRule && oldRule.type === 'alarm') Object.assign(payload, Object.assign({}, oldRule, payload, { type: 'alarm' }));

    try {
        const health = await fetch(`${MAIL_SERVER}/health`, { signal: AbortSignal.timeout(2000) });
        if (!health.ok) throw new Error();
    } catch (e) {
        alert(window._t('❌ 메일 서버(kortek_backend.py)가 실행되지 않았습니다.\n예약 발송(기간·반복)은 이 서버가 켜져 있어야 등록/동작합니다.', '❌ The mail server (kortek_backend.py) is not running.\nScheduled sending (period/recurring) requires this server to be on.'));
        return;
    }

    try {
        const res = await fetch(`${MAIL_SERVER}/schedule`, {
            method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        window.closeNoticeModal();
        window.loadScheduleRulesFromBackend();
        if (payload.personal) await window._nmReminderSaved(data);
    } catch (e) {
        alert(window._t('❌ 예약 규칙 저장 실패: ', '❌ Failed to save the schedule rule: ') + e.message);
    }
};

/** 같은 창을 '업무 알람' 모양으로 — 글은 업무로, D-day(브라우저 공지 목록에 저장되는 길)는 숨긴다 */
window._nmSetKind = function (reminder) {
    const en = window._currentLang === 'en';
    [['nm-sec-content-label', '📝 업무 내용', '📝 Task'], ['nm-lbl-title', '제목 *', 'Title *'], ['nm-lbl-body', '내용 *', 'Content *']].forEach(([id, ko, eng]) => {
        const el = document.getElementById(id); if (!el) return;
        if (reminder) { if (el.dataset.nmOrig == null) el.dataset.nmOrig = el.textContent; el.textContent = en ? eng : ko; }
        else if (el.dataset.nmOrig != null) { el.textContent = el.dataset.nmOrig; delete el.dataset.nmOrig; }
    });
    const dd = document.getElementById('nm-mode-dday');
    if (dd && dd.closest('label')) dd.closest('label').style.display = reminder ? 'none' : '';
    if (reminder) document.getElementById('notice-modal-title').textContent = en ? '⏰ Task reminder' : '⏰ 업무 알람';
};

// ── ⏰ 손으로 적은 업무의 알람(2026-12-14 사용자 요청) ────────────────────────
//    간트 행이 없는 업무는 핀셋 알람을 걸 수 없다 → 공지 등록 창을 업무 내용·나로 채워 연다(기간·반복).
window._nmMe = function () {
    const key = String((window._dailyMyKey && window._dailyMyKey()) || window._appUserKey || '').toLowerCase();
    const row = ((window.tabData || {}).addressBook || []).find(a => key && String(a.email || '').split('@')[0].toLowerCase() === key) || {};
    const ro = ((window._dailyRoster && window._dailyRoster()) || []).find(m => String(m.key || '').toLowerCase() === key) || {};
    return { name: row.name || ro.name || key, email: row.email || '', telegramId: row.telegramId || ro.chat_id || '' };
};
window.openTaskReminder = async function (name, text, project) {
    const task = String(name || '').trim();
    if (!task) return;
    const title = (project ? '[' + project + '] ' : '') + task;
    try {   // 같은 업무의 알람이 이미 있으면 그걸 고친다(두 번 걸리지 않게)
        const r = await fetch(`${MAIL_SERVER}/schedule`, { signal: AbortSignal.timeout(3000) });
        if (r.ok) {
            window._scheduleRules = (await r.json()).rules || [];
            // 옛 백엔드에서 저장한 것은 personal 이 없다 — 같은 제목이면 고치고, 저장하면 personal 이 붙는다
            const hit = window._scheduleRules.find(x => x.type === 'notice' && x.title === title);
            if (hit) {
                await window.openScheduleRuleEditModal(hit.id);
                window._nmPersonal = true;
                setTimeout(() => window._nmSetKind(true), 0);
                return;
            }
        }
    } catch (e) { /* 저장할 때 다시 알린다 */ }
    await window.openNoticeModal();
    window._nmPersonal = true;
    window._nmSetKind(true);
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const now = new Date();
    set('nm-title', title);
    set('nm-body', String(text || '').trim() || task);
    document.getElementById('nm-mode-recur').checked = true;
    window._nmToggleMode();
    document.getElementById('nm-datemode-range').checked = true;
    window._nmToggleDateMode();
    set('nm-recur-start', ymd(now));
    set('nm-recur-end', ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 13)));
    const list = document.getElementById('nm-recipient-list');
    if (list) list.innerHTML = '';
    const me = window._nmMe();
    if (me.email || me.telegramId) window._nmAddRecipientRow(me.name, me.email, me.telegramId, !!me.email, !!me.telegramId);
    else if (window.showToast) window.showToast(window._t('주소록에서 내 메일·텔레그램을 찾지 못했습니다. 받는 사람을 추가하세요.', 'Add a recipient — your address was not found.'), 'warning', 6000);
};
/** 저장 뒤 안내 — 옛 백엔드(업무 알람을 모름)에서 '공지 메일' 이 꺼져 있으면 안 나간다고 알린다 */
window._nmReminderSaved = async function (data) {
    let warn = '';
    try {
        const r = await fetch(`${MAIL_SERVER}/schedule/switch`, { signal: AbortSignal.timeout(3000) });
        if (r.ok) {
            const j = await r.json();
            if ('task' in j) { if (j.task !== true) warn = window._t("⚠️ 저장했지만 '업무 알람' 스위치가 OFF 라 나가지 않습니다 — 설정 ▸ 업무 알람을 켜세요.", '⚠️ Saved, but the Task Alarm switch is OFF.'); }
            else if (!data.personal && j.notice !== true) warn = window._t('⚠️ 저장했지만 지금 백엔드에서는 나가지 않습니다 — 백엔드를 다시 시작한 뒤 알람을 다시 저장하세요.', '⚠️ Saved, but restart the backend and save again.');
        }
    } catch (e) { /* 모르면 막혔다고 하지 않는다 */ }
    if (!window.showToast) return;
    if (warn) window.showToast(warn, 'warning', 8000);
    else window.showToast(window._t("⏰ 업무 알람을 등록했습니다 — 알람/공지 ▸ 알람 화면의 '업무 알람'에서 고치거나 지울 수 있습니다.", '⏰ Task alarm saved.'), 'success', 5000);
};

// ── 예약 발송 규칙 관리 (백엔드 /schedule API) ──────────────────────────────
window._scheduleRules = [];

window.loadScheduleRulesFromBackend = async function() {
    const tbody = document.getElementById('schedule-rule-table-body');
    if (!tbody) return; // 공지 탭이 아직 렌더되지 않은 시점이면 스킵
    try {
        const res = await fetch(`${MAIL_SERVER}/schedule`, { signal: AbortSignal.timeout(3000) });
        if (!res.ok) {
            // 서버는 살아있지만 /schedule 엔드포인트가 없는 경우 (구버전 백엔드)
            window._scheduleRules = res.status === 404 ? 'outdated' : null;
        } else {
            const data = await res.json();
            window._scheduleRules = (data && data.rules) || [];
        }
    } catch (e) {
        window._scheduleRules = null; // 서버 자체가 꺼져있는 경우
    }
    window.renderScheduleRuleTable();
};

window.renderScheduleRuleTable = function() {
    const tbody = document.getElementById('schedule-rule-table-body');
    if (!tbody) return;
    const _en = window._currentLang === 'en';
    if (!Array.isArray(window._scheduleRules) || !window._scheduleRules.length) window._renderTaskAlarmBox([], () => '');
    if (window._scheduleRules === 'outdated') {
        tbody.innerHTML = `<tr><td colspan="6" style="padding:24px;text-align:center;color:#e67e22;font-size:12.5px;">${_en
            ? '⚠️ The backend (kortek_backend.py) is outdated — please replace it with the latest file and restart it.'
            : '⚠️ 백엔드(kortek_backend.py)가 구버전입니다 — 최신 파일로 교체 후 재실행해주세요.'}</td></tr>`;
        return;
    }
    if (window._scheduleRules === null) {
        tbody.innerHTML = `<tr><td colspan="6" style="padding:24px;text-align:center;color:#e67e22;font-size:12.5px;">${_en
            ? '⚠️ Cannot connect to the mail server (kortek_backend.py) — please start it and refresh.'
            : '⚠️ 메일 서버(kortek_backend.py)에 연결할 수 없습니다 — 실행 후 새로고침해주세요.'}</td></tr>`;
        return;
    }
    if (!window._scheduleRules.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="padding:24px 10px;text-align:center;color:#999;font-size:12.5px;">${_en
            ? 'No scheduled sending rules registered. Choose "Date Range/Recurring" in [+ Add Notice] to add one.'
            : '등록된 예약 발송 규칙이 없습니다. [+ 공지 등록]에서 "기간·반복"을 선택해 추가하세요.'}</td></tr>`;
        return;
    }
    // ⏰ [2026-12-14 사용자 지적 "업무 알람은 알람 쪽에"] 업무 알람은 알람 화면에, 공지 규칙만 여기에. 저장·발송 길은 같다
    const row = (r, i, withType) => {
        const rowBg = i % 2 === 0 ? '#fff' : '#e8f2f3';
        const dateLabel = r.dateMode === 'specific'
            ? (_en ? `${(r.specificDates||[]).length} specific date(s)` : `특정 ${(r.specificDates||[]).length}일`)
            : (_en ? `${r.startDate||'?'} ~ ${r.endDate||'?'} (every ${r.dayInterval||1}d)` : `${r.startDate||'?'} ~ ${r.endDate||'?'} (${r.dayInterval||1}일마다)`);
        const timeLabel = _en
            ? `${r.hourStart||'09:00'}~${r.hourEnd||'21:00'} (every ${r.hourInterval||1}h)`
            : `${r.hourStart||'09:00'}~${r.hourEnd||'21:00'} (${r.hourInterval||1}h마다)`;
        const typeLabel = (r.type === 'alarm' || r.personal) ? (_en ? 'Task Alarm' : '업무 알람') : (_en ? 'Notice' : '공지');
        const isOn = r.enabled !== false;
        const onTitle  = _en ? '🟢 On — click to turn off' : '🟢 켜짐 — 클릭하여 끄기';
        const offTitle = _en ? '🔴 Off — click to turn on' : '🔴 꺼짐 — 클릭하여 켜기';
        const statusIcon = `<span onclick="window.toggleScheduleRuleEnabled('${r.id}')" style="cursor:pointer;font-size:16px;" title="${isOn ? onTitle : offTitle}">${isOn ? '🟢' : '🔴'}</span>`;
        return `<tr style="background:${rowBg};border-bottom:1px solid #cfe3e5;">
          <td style="padding:6px 8px;text-align:center;">${statusIcon}</td>
          <td style="padding:6px 8px;">
            <div style="font-weight:bold;color:#333;font-size:12.5px;">${escapeHtml(r.title||'')}</div>
            <div style="font-size:11px;color:#888;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(r.message||'')}</div>
          </td>
          ${withType ? `<td style="padding:6px 8px;text-align:center;font-size:12.5px;color:#555;">${typeLabel}</td>` : ''}
          <td style="padding:6px 8px;text-align:center;font-size:12.5px;color:#555;">${dateLabel}</td>
          <td style="padding:6px 8px;text-align:center;font-size:12.5px;color:#555;">${timeLabel}</td>
          <td style="padding:6px 8px;text-align:center;">
            <div style="display:flex;gap:4px;justify-content:center;">
              <button onclick="window.openScheduleRuleEditModal('${r.id}')" title="${_en ? 'Edit' : '수정'}"
                style="width:26px;height:26px;border:1px solid #edbf85;color:#a85d0a;background:#fbead9;border-radius:4px;cursor:pointer;font-size:12px;">✏️</button>
              <button onclick="window.deleteScheduleRule('${r.id}')" title="${_en ? 'Delete' : '삭제'}"
                style="width:26px;height:26px;border:1px solid #eeb0ac;color:#b1432f;background:#fbe4e2;border-radius:4px;cursor:pointer;font-size:12px;">🗑️</button>
            </div>
          </td>
        </tr>`;
    };
    const notices = window._scheduleRules.filter(r => !window._isTaskAlarmRule(r));
    tbody.innerHTML = notices.length ? notices.map((r, i) => row(r, i, true)).join('')
        : `<tr><td colspan="6" style="padding:24px 10px;text-align:center;color:#999;font-size:12.5px;">${_en ? 'No notice rules.' : '등록된 공지 예약 규칙이 없습니다.'}</td></tr>`;
    window._renderTaskAlarmBox(window._scheduleRules.filter(window._isTaskAlarmRule), row);
};

window._isTaskAlarmRule = r => !!r && (r.type === 'alarm' || !!r.personal);

/** 알람 화면: 간트 알람 표 → (있으면) 그 반복 예약 → 업무 알람. 위에서 아래로 차례대로 */
window._renderTaskAlarmBox = function (rules, row) {
    const en = window._currentLang === 'en';
    const th = (t, w) => `<th style="padding:8px; text-align:center;${w ? ' width:' + w + ';' : ''}">${t}</th>`;
    const table = (list, bodyId) => `<div style="max-height:220px; overflow-y:auto;"><table class="ui-line-tbl" style="width:100%; border-collapse:collapse; font-size:12.5px;">
        <thead><tr style="background:var(--ui-head-tint, #eef6f7);">${th(en ? 'Status' : '상태', '54px')}${th(en ? 'Title' : '제목')}${th(en ? 'Date' : '날짜', '200px')}${th(en ? 'Time' : '시간', '130px')}${th(en ? 'Action' : '액션', '150px')}</tr></thead>
        <tbody${bodyId ? ' id="' + bodyId + '"' : ''}>${list.map((r, i) => row(r, i, false)).join('')}</tbody></table></div>`;
    const ganttBox = document.getElementById('gantt-rule-box'), taskBox = document.getElementById('task-alarm-box');
    if (!ganttBox || !taskBox) return;
    const gantt = rules.filter(r => r.type === 'alarm'), task = rules.filter(r => r.type !== 'alarm');
    ganttBox.style.display = gantt.length ? '' : 'none';
    ganttBox.innerHTML = gantt.length ? `<div class="alarm-sec-head"><span>${en ? 'Repeating schedules' : '간트 알람 — 반복 예약'} ${gantt.length}</span></div>` + table(gantt) : '';
    taskBox.innerHTML = `<div class="alarm-sec-head"><span id="task-alarm-label">⏰ ${en ? 'Task alarms' : '업무 알람'} ${task.length}</span><span id="task-alarm-chip"></span></div>`
        + (task.length ? table(task, 'task-alarm-table-body')
            : `<div style="padding:14px 10px; text-align:center; color:#999; font-size:12.5px;">${en ? 'No task alarms. Set one with ⏰ on a manual task in the daily note.' : '업무 알람이 없습니다. 일일 노트에서 손으로 적은 업무의 ⏰ 로 겁니다.'}</div>`);
    window._paintAlarmSwitchChips();
};

/** 구역 머리의 ON/OFF — 설정 메뉴와 같은 스위치 */
window._paintAlarmSwitchChips = function () {
    const en = window._currentLang === 'en';
    const chip = (st, fn) => {
        const on = st === true, known = on || st === false;
        return `<button type="button" class="alarm-sw${on ? ' on' : ''}" onclick="${fn}" title="${en ? 'Same switch as in Settings' : '설정 메뉴와 같은 스위치'}">`
            + (known ? (on ? (en ? 'Sending ON' : '발송 ON') : (en ? 'Sending OFF' : '발송 OFF'))
                : st === 'outdated' ? (en ? 'Restart backend' : '백엔드 재시작 필요') : (en ? 'Unknown' : '상태 모름')) + '</button>';
    };
    const g = document.getElementById('gantt-alarm-chip'), t = document.getElementById('task-alarm-chip');
    if (g) g.innerHTML = chip(!!(window._alarmAutoOn && window._alarmAutoOn()), 'window.toggleAlarmAuto()');
    if (t) t.innerHTML = chip(window._taskAlarmState, 'window.toggleTaskAlarm()');
    const gl = document.getElementById('gantt-alarm-label');
    if (gl) gl.textContent = en ? '📊 Gantt alarms' : '📊 간트 알람';
};

window.toggleScheduleRuleEnabled = async function(id) {
    const rule = (window._scheduleRules || []).find(r => r.id === id);
    if (!rule) return;
    rule.enabled = !(rule.enabled !== false);
    window.renderScheduleRuleTable();
    try {
        await fetch(`${MAIL_SERVER}/schedule`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(rule) });
    } catch (e) {
        alert(window._t('❌ 상태 변경 실패: 메일 서버에 연결할 수 없습니다.', '❌ Failed to change status: could not connect to the mail server.'));
        rule.enabled = !(rule.enabled !== false);
        window.renderScheduleRuleTable();
    }
};

window.deleteScheduleRule = async function(id) {
    if (!confirm(window._t('이 예약 발송 규칙을 삭제할까요?', 'Delete this scheduled sending rule?'))) return;
    try {
        await fetch(`${MAIL_SERVER}/schedule/${id}`, { method: 'DELETE' });
    } catch (e) {}
    window.loadScheduleRulesFromBackend();
};

// 규칙 목록에서 "수정" 클릭 시 — 공지 등록 모달을 기간·반복 모드로 열어 기존 값 채움
window.openScheduleRuleEditModal = async function(ruleId) {
    const rule = (window._scheduleRules || []).find(r => r.id === ruleId);
    if (!rule) { alert(window._t('규칙을 찾을 수 없습니다.', 'The rule could not be found.')); return; }

    await window.openNoticeModal(); // 신규 등록 상태로 모달 초기화(리셋)부터 시작
    window._nmPersonal = !!rule.personal;
    if (rule.personal) setTimeout(() => window._nmSetKind(true), 0);   // 아래에서 제목을 '공지 규칙' 으로 적은 뒤에

    document.getElementById('nm-title').value = rule.title || '';
    document.getElementById('nm-body').value  = rule.message || '';
    document.getElementById('nm-schedule-rule-id').value = rule.id;
    const _nmEn = window._currentLang === 'en';
    document.getElementById('notice-modal-title').textContent = _nmEn ? '📢 Edit Scheduled Rule' : '📢 예약 발송 규칙 수정';

    document.getElementById('nm-mode-recur').checked = true;
    window._nmToggleMode();

    if (rule.dateMode === 'specific') {
        document.getElementById('nm-datemode-specific').checked = true;
        window._nmSpecificDates = (rule.specificDates || []).slice();
    } else {
        document.getElementById('nm-datemode-range').checked = true;
        document.getElementById('nm-recur-start').value = rule.startDate || '';
        document.getElementById('nm-recur-end').value = rule.endDate || '';
        document.getElementById('nm-recur-day-interval').value = rule.dayInterval || 1;
    }
    window._nmToggleDateMode();
    window._nmRenderSpecificDateTags();

    // 💡 예전 규칙(시간창)에서 넘어온 경우 hourStart를 발송 시각으로 사용
    document.getElementById('nm-recur-send-time').value = rule.hourStart || '09:00';

    // 수신자 다시 채우기 (규칙 자체의 저장값 기준 — 프로젝트 담당자 자동등록으로 덮이지 않도록 마지막에 처리)
    const list = document.getElementById('nm-recipient-list');
    if (list) list.innerHTML = '';
    (rule.recipients || []).forEach(r => window._nmAddRecipientRow(r.name, r.email, r.telegramId, r.emailOn !== false, r.tgOn !== false));
};
window.deleteNoticeItem = function(id) {
    if(!confirm(window._t('이 공지를 삭제하면 D-day 자동 발송이 중단됩니다. 삭제할까요?','Deleting this notice will stop D-day auto-send. Delete anyway?'))) return;
    window._noticeItems=window._noticeItems.filter(x=>x.id!==id);
    [7,3,1,0].forEach(d=>{try{localStorage.removeItem(_noticeAlarmKey(id,d));}catch(e){}});
    window._noticeSave(); window.renderNoticeTab();
};
window.toggleNoticePause = function(id) {
    const n=window._noticeItems.find(x=>x.id===id); if(!n) return;
    n.status=n.status==='paused'?'active':'paused';
    window._noticeSave(); window.renderNoticeTab();
};
window.sendNoticeNow = async function(id, skipLog) {
    const n=window._noticeItems.find(x=>x.id===id); if(!n) return {ok:false};
    const pm=window.projectMeta||{};
    const allEmails=[pm.프로젝트담당자이메일,pm.기구담당자이메일,pm.HW담당자이메일,pm.FW담당자이메일,pm.TSP담당자이메일,pm.LCM담당자이메일].filter(e=>e&&e.includes('@')).join(',');
    const today=new Date();today.setHours(0,0,0,0);
    const deadline=new Date(n.deadline);deadline.setHours(0,0,0,0);
    const diffDays=Math.ceil((deadline-today)/86400000);
    const dDayStr=diffDays===0?'D-Day':diffDays>0?`D-${diffDays}`:`D+${Math.abs(diffDays)}`;
    const tgMsg=`📢 <b>${n.title}</b>\n\n${n.body}\n\n📅 기준일: ${n.deadline} (${dDayStr})\n<i>KORTEK Gantt PM 공지</i>`;
    const emailBody=`<div style="font-family:'맑은 고딕',sans-serif;font-size:14px;color:#333;"><p><b>📢 ${n.title}</b></p><hr style="border:none;border-top:1px solid #eee;margin:10px 0;"><p style="white-space:pre-wrap;">${n.body.replace(/</g,'&lt;')}</p><p style="margin-top:12px;color:#666;font-size:12px;">📅 기준일: ${n.deadline} (${dDayStr})</p><p style="color:#aaa;font-size:11px;">KORTEK Gantt PM 공지 발송</p></div>`;
    let results=[];
    // 💡 [2026-08-31] 수신 대상이 "기본수신"이면 저장된 값이 아니라 그 시점 공용 명단을 다시 조회
    //    (업무별 알람과 동일하게 운영 — 기본수신 편집은 어디서 하든 즉시 전체에 반영됨)
    const recipients = n.recipientMode === 'default' ? window._computeDefaultCcList() : (n.recipients || []);
    const toEmail = recipients.filter(r => r.emailOn && r.email).map(r => r.email).join(',');
    if(toEmail){
        try{const r=await fetch(`${MAIL_SERVER}/send-mail`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({to:toEmail,subject:`[공지] ${n.title}`,body:emailBody})});const d=await r.json();results.push(d.ok?'📧 메일 완료':`📧 오류:${d.error}`);}catch(e){results.push(`📧 오류:${e.message}`);}
    }
    const tgTargets = recipients.filter(r => r.tgOn && r.telegramId);
    if(tgTargets.length && window.sendTelegramAlarm){
        try{
            const pm2 = window.projectMeta || {};
            const projTitle2 = [pm2.고객사, pm2.고객모델명].filter(Boolean).join(' > ') || 'KORTEK Gantt';
            const tgMsgNew = `📢 [${projTitle2}] ${n.title}\n\n${n.body}\n\n📅 기준일: ${n.deadline} (${dDayStr})`;
            let successCount = 0;
            const failedNames = [];
            const seenIds = new Set();
            for(const r of tgTargets){
                if (seenIds.has(r.telegramId)) continue;
                seenIds.add(r.telegramId);
                const res = await window.sendTelegramAlarm(tgMsgNew, {chatId: r.telegramId});
                if (res && res.ok) successCount++;
                else failedNames.push(`${r.name}(${res ? res.errDesc : '오류'})`);
            }
            results.push(`💬 Telegram ${successCount}/${seenIds.size}명 완료` + (failedNames.length ? ` — 실패: ${failedNames.join(', ')}` : ''));
        }catch(e){results.push(`💬 오류:${e.message}`);}
    }
    const resultStr=results.join(' | ')||window._t('수신 대상 없음', 'No recipients');
    if(!skipLog){
        n.sentLog=n.sentLog||[];
        n.sentLog.push({day:diffDays,sentAt:new Date().toISOString().slice(0,10)});
        window._noticeLogs.unshift({time:new Date().toLocaleString('ko-KR'),title:n.title,result:resultStr});
        if(window._noticeLogs.length>50) window._noticeLogs.pop();
        window._noticeSave(); window.renderNoticeTab();
        const _sentMsg = window._t('발송 완료\n', 'Sent\n') + resultStr;
        if(window.bmAlertModal) window.bmAlertModal(_sentMsg); else alert(_sentMsg);
    }
    return {ok:true,result:resultStr};
};
window.checkAndSendNotices = async function(isManual) {
    window._noticeLoad();
    const today=new Date();today.setHours(0,0,0,0);
    let sentCount=0;
    for(const n of window._noticeItems){
        if(n.status==='paused') continue;
        const deadline=new Date(n.deadline);deadline.setHours(0,0,0,0);
        const diffDays=Math.ceil((deadline-today)/86400000);
        if(diffDays<0) continue;
        const candidateDays=(n.alarmDays||[]).filter(d=>diffDays<=d);
        if(!candidateDays.length) continue;
        if(candidateDays.every(d=>localStorage.getItem(_noticeAlarmKey(n.id,d)))) continue;
        const res=await window.sendNoticeNow(n.id,true);
        if(res.ok){
            candidateDays.forEach(d=>{try{localStorage.setItem(_noticeAlarmKey(n.id,d),new Date().toISOString());}catch(e){}});
            n.sentLog=n.sentLog||[];n.sentLog.push({day:diffDays,sentAt:new Date().toISOString().slice(0,10)});
            window._noticeLogs.unshift({time:new Date().toLocaleString('ko-KR'),title:n.title,result:res.result});
            sentCount++;
        }
    }
    if(window._noticeLogs.length>50) window._noticeLogs.length=50;
    window._noticeSave();
    if(isManual){const msg=sentCount>0?window._t(`공지 ${sentCount}건 발송 완료`, `${sentCount} notice(s) sent`):window._t('발송할 공지 없음', 'No notices to send');if(window.bmAlertModal)window.bmAlertModal(msg);else alert(msg);}
    else if(sentCount>0) console.log(`[공지] 자동 발송 ${sentCount}건 완료`);
    return sentCount;
};
window.noticeUpdateEmailTarget=window._nmEmailToggle||function(){};
window.noticeUpdateTgTarget=window._nmTgToggle||function(){};
window.sendNotice=function(){alert(window._t('[+ 공지 등록]으로 등록 후 ✉️ 버튼으로 발송하세요.', 'Register via [+ Add Notice] first, then send using the ✉️ button.'));};
window._noticeHistory=[];window._addNoticeHistory=function(){};
window._renderNoticeHistory=window.renderNoticeTab;

// 주소록에서 이름 선택 시 Chat ID 자동입력
window._tgAutofillFromAddr = function(nameInput) {
    const name = nameInput.value.trim();
    if (!name) return;
    // datalist가 비어있으면 먼저 채움 (openAlarmSettings를 거치지 않은 경우 대비)
    const nameList = document.getElementById('alarm-cc-namelist');
    if (nameList && !nameList.children.length) {
        const addressBook = (window.tabData || {}).addressBook || [];
        const opts = [];
        addressBook.forEach(function(p) {
            if (p.name)   opts.push(p.name);
            if (p.nameEn) opts.push(p.nameEn);
        });
        nameList.innerHTML = opts.map(function(n) { return '<option value="' + n.replace(/"/g,'&quot;') + '">'; }).join('');
    }
    const person = window._addrFindByName ? window._addrFindByName(name) : null;
    if (!person) return;
    const chatIdEl = document.getElementById('tg-m-chatid');
    if (chatIdEl && person.telegramId) chatIdEl.value = person.telegramId;
};

window._tgAutoMatchFromSummary = function() {
    const pm = window.projectMeta || {};
    const memberKeys = ['프로젝트담당자','기구담당자','HW담당자','FW담당자','BLU담당자',
        'TSP담당자','LCM담당자','Slimming담당자','Cutting담당자','Tooling담당자'];
    const names = memberKeys.map(k => (pm[k] || '').trim()).filter(Boolean);
    const addressBook = (window.tabData || {}).addressBook || [];
    const matched = [];
    names.forEach(function(name) {
        name.split(/[,，]/).map(s => s.trim()).filter(Boolean).forEach(function(n) {
            const p = window._addrFindByName(n);
            if (p && p.telegramId) matched.push({ name: n, chatId: p.telegramId });
        });
    });
    const subEl = document.getElementById('as-tg-recv-sub');
    if (subEl) subEl.textContent = matched.length
        ? (window._currentLang === 'en'
            ? '(Auto from Summary — ' + matched.length + ' matched)'
            : '(Summary 멤버 자동 반영 — ' + matched.length + '명 매칭)')
        : (window._currentLang === 'en' ? '(Summary member auto-sync)' : '(Summary 멤버 자동 반영)');
};

// Telegram 발송 헬퍼 (알람과 통합)
window.sendTelegramAlarm = async function(message, opts = {}) {
    try {
        const res = await fetch(`${TG_SERVER}/send-telegram`, {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ message, ...opts })
        });
        const data = await res.json();
        // 서버가 200을 줘도 실제 전송(sent)이 0이면 실패로 취급 (예: "chat not found")
        const ok = res.ok && (data.sent > 0);
        const errDesc = (data.results && data.results[0] && data.results[0].result && !data.results[0].result.ok)
            ? data.results[0].result.description : (ok ? '' : '알 수 없는 오류');
        return { ok, errDesc };
    } catch(e) {
        console.warn('Telegram 발송 실패:', e.message);
        return { ok: false, errDesc: e.message };
    }
};

// ── 📧➡️💬 [2026-11-02 신규] 새 메일 → 텔레그램 알림 (설정은 백엔드가 들고 있다) ──────
//  왜 백엔드인가: 브라우저가 꺼져 있어도 돌아야 "메일이 오면 알려준다"가 성립한다.
//  그래서 이 화면은 **설정을 보여주고 저장만** 한다 — 판단·발송은 kortek_backend 의 루프.
//  ⚠️ 백엔드가 꺼져 있으면 저장도 안 된다 — 조용히 넘어가지 말고 그 사실을 적는다.
window._mwErrText = function (e) {
    return (e && e.message === '__OUTDATED__')
        ? window._t('백엔드가 구버전입니다 — kortek_backend 를 재시작해 주세요(이 기능이 아직 없는 빌드).',
                        'Backend is outdated — please restart kortek_backend (this feature is not in that build).')
        : window._t('로컬 백엔드(kortek_backend)가 꺼져 있습니다.', 'Local backend is not running.');
};
window.mwLoadConfig = async function () {
    const $ = function (id) { return document.getElementById(id); };
    if (!$('as-mw-enabled')) return;                 // 설정 모달이 아직 안 그려졌으면 패스
    try {
        const r = await fetch('http://127.0.0.1:5000/mail-watch/config');
        //  404 = 백엔드는 켜져 있는데 **구버전**이다(이 기능이 없는 빌드). 꺼진 것과
        //  구분해 말해야 사람이 무엇을 해야 할지 안다 — Notice 탭 'outdated'와 같은 처리.
        if (r.status === 404) throw new Error('__OUTDATED__');
        const d = await r.json();
        if (!d.ok) throw new Error(d.message || 'load failed');
        const c = d.config || {};
        $('as-mw-enabled').checked = !!c.enabled;
        $('as-mw-interval').value = c.intervalMin || 10;
        $('as-mw-quiet-from').value = c.quietFrom || '22:00';
        $('as-mw-quiet-to').value = c.quietTo || '07:30';
        const msg = $('as-mw-msg');
        if (msg) {
            msg.style.color = c.lastError ? '#e67e22' : '#888';
            msg.textContent = c.lastError
                ? '⚠ ' + c.lastError
                : (c.lastSentAt
                    ? window._t('마지막 발송: ', 'Last sent: ') + String(c.lastSentAt).replace('T', ' ').slice(0, 16)
                      + (d.quietNow ? window._t(' · 지금은 조용한 시간', ' · quiet hours now') : '')
                    : (c.enabled ? window._t('켜져 있습니다 — 새 메일이 오면 보냅니다.', 'On — you will get new mail here.') : ''));
        }
    } catch (e) {
        const msg = $('as-mw-msg');
        if (msg) { msg.style.color = '#e67e22'; msg.textContent = '⚠ ' + window._mwErrText(e); }
    }
};
window.mwSaveConfig = async function () {
    const $ = function (id) { return document.getElementById(id); };
    const msg = $('as-mw-msg');
    const body = {
        enabled: !!$('as-mw-enabled').checked,
        intervalMin: parseInt($('as-mw-interval').value, 10) || 10,
        quietFrom: $('as-mw-quiet-from').value || '22:00',
        quietTo: $('as-mw-quiet-to').value || '07:30'
    };
    try {
        const r = await fetch('http://127.0.0.1:5000/mail-watch/config', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
        });
        if (r.status === 404) throw new Error('__OUTDATED__');
        const d = await r.json();
        if (!d.ok) throw new Error(d.message || 'save failed');
        if (msg) {
            msg.style.color = '#27ae60';
            msg.textContent = body.enabled
                ? '✓ ' + window._t('켰습니다 — 지금 이후에 오는 메일부터 알립니다.',
                                   'On — you will be notified about mail arriving from now on.')
                : '✓ ' + window._t('껐습니다.', 'Off.');
        }
    } catch (e) {
        if (msg) { msg.style.color = '#e67e22'; msg.textContent = '⚠ ' + window._mwErrText(e); }
    }
};
window.mwTestNow = async function () {
    const msg = document.getElementById('as-mw-msg');
    if (msg) { msg.style.color = '#888'; msg.textContent = '⏳ ' + window._t('확인 중...', 'Checking...'); }
    try {
        const r = await fetch('http://127.0.0.1:5000/mail-watch/test', { method: 'POST' });
        if (r.status === 404) throw new Error('__OUTDATED__');
        const d = await r.json();
        if (!msg) return;
        if (d.ok && d.sent) { msg.style.color = '#27ae60'; msg.textContent = '✓ ' + window._t(d.sent + '건을 텔레그램으로 보냈습니다.', 'Sent ' + d.sent + ' mail(s) to Telegram.'); }
        else if (d.ok && d.skipped === 'first-run') { msg.style.color = '#27ae60'; msg.textContent = '✓ ' + window._t('기준점을 잡았습니다 — 다음에 오는 메일부터 알립니다.', 'Baseline set — new mail from now on will be sent.'); }
        else if (d.ok) { msg.style.color = '#888'; msg.textContent = window._t('새로 온 메일이 없습니다.', 'No new mail.'); }
        else { msg.style.color = '#e67e22'; msg.textContent = '⚠ ' + (d.message || window._t('실패', 'failed')); }
    } catch (e) {
        if (msg) { msg.style.color = '#e67e22'; msg.textContent = '⚠ ' + window._mwErrText(e); }
    }
};

// SMTP 서버에 저장 (즉시 적용)
window.saveSmtpConfig = async function() {
    const cfg = {
        host: document.getElementById('as-smtp-host').value.trim(),
        port: parseInt(document.getElementById('as-smtp-port').value) || 25,
        user: document.getElementById('as-smtp-user').value.trim(),
        pass: document.getElementById('as-smtp-pass').value,
    };
    if (!cfg.host || !cfg.user || !cfg.pass) {
        alert(window._t('서버 주소, 계정, 비밀번호를 모두 입력해 주세요.', 'Please enter the server address, account, and password.')); return;
    }
    const msgEl = document.getElementById('as-smtp-save-msg');

    // ✅ host/port/user/pass 모두 로컬 저장 — 다음에 열 때 자동으로 채워짐
    // 🆕 [2026-11-02, 사용자 제보 "IMAP 안 쓰고 POP3 쓰는데?"] forcePop3는 수신(/fetch-mail) 전용
    //    설정이라 발송 서버(/config)에는 보내지 않는다 — 로컬에만 저장해 두고 js/15b가 메일 수집
    //    요청마다 읽어서 백엔드에 protocol:'pop3'로 넘긴다(IMAP 시도 자체를 건너뜀).
    const forcePop3 = !!document.getElementById('as-smtp-forcepop3')?.checked;
    // 🆕 [2026-11-04] 받는 서버 주소도 수신 전용 — /config(발송)에는 보내지 않는다.
    //    비워 두면 백엔드 기본 수신 서버를 쓴다(발송 주소를 물려받지 않는다).
    const recvHost  = (document.getElementById('as-smtp-recvhost')?.value || '').trim();
    const localCfg = window.loadAlarmSettings();
    localCfg.smtp = { host: cfg.host, port: cfg.port, user: cfg.user, pass: cfg.pass,
                      forcePop3: forcePop3, recvHost: recvHost };
    localStorage.setItem('gantt_alarm_settings', JSON.stringify(localCfg));
    // 🔒 [2026-11-04] 계정을 다시 저장했다 = "고쳤으니 다시 해 봐" → 자동수집 잠금 해제.
    //    (푸는 곳은 여기 하나다 — 여러 곳에서 풀면 거부가 반복되는 길이 다시 생긴다)
    if (window._msClearAuthBlock) window._msClearAuthBlock();
    // 💡 AI 업무 분석 탭의 메일 서버 계정 표시도 같은 계정을 공유하므로 즉시 갱신
    if (window._msRefreshServerAccountStatus) window._msRefreshServerAccountStatus();

    try {
        const res = await fetch('http://127.0.0.1:5000/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cfg)
        });
        const data = await res.json();
        if (data.ok) {
            if (msgEl) { msgEl.style.color = '#27ae60'; msgEl.textContent = '✓ 서버에 즉시 적용됨'; setTimeout(() => { if(msgEl) msgEl.textContent=''; }, 3000); }
        } else throw new Error(data.error);
    } catch(e) {
        if (msgEl) msgEl.style.color = '#e67e22';
        if (msgEl) { msgEl.textContent = '⚠ 로컬엔 저장됨, 서버 미연결 (kortek_backend.bat 확인)'; setTimeout(() => { if(msgEl) { msgEl.textContent=''; msgEl.style.color='#27ae60'; } }, 5000); }
    }
};

// ══════════════════════════════════════════════════════════════
// 👥 수신 대상(기본수신/개별수신) 공용 행 UI — alarm-schedule-modal(#as-recip-list)에서 사용.
//    공지 등록의 수신자 행(_nmAddRecipientRow, 이름/이메일/텔레그램/채널on-off)과 같은 모양이지만,
//    한 화면에 "기본수신"(전체 공용 명단) / "개별수신"(이 업무만의 명단) 두 목록을 상황에 따라
//    갈아끼워 보여줘야 해서 별도 함수로 둔다(컨테이너 id를 항상 받아 그 안에서만 동작 — 공지 등록
//    쪽의 document 전체 조회 방식과 달리 동시에 여러 모달이 떠 있어도 서로 안 섞이게 함).
// ══════════════════════════════════════════════════════════════
window._asRecipAddRow = function(containerId, r) {
    const row0 = window._normalizeRecipRow(r || {});
    const list = document.getElementById(containerId);
    if (!list) return;
    const row = document.createElement('div');
    row.className = 'as-recip-row';
    row.dataset.email = row0.email;
    row.dataset.tg = row0.telegramId;
    row.style.cssText = 'display:grid; grid-template-columns:88px 52px 1fr 28px 28px 26px; column-gap:6px; align-items:center; padding:4px 0; border-bottom:1px solid #eee;';
    row.innerHTML = `
        <input class="as-recip-name u-input" placeholder="${window._currentLang === 'en' ? 'Name (autocomplete)' : '이름 (자동완성)'}" value="${row0.name}"
               oninput="window._asRecipAutofill(this)"
               style="width:100%; padding:5px 8px; border:1px solid #ddd; border-radius:4px; font-size:12px; box-sizing:border-box;">
        <span style="font-size:10px; color:#2c5f8a; background:${row0.auto ? '#eaf2fa' : 'transparent'}; border-radius:3px; padding:2px 5px; white-space:nowrap; text-align:center; visibility:${row0.auto ? 'visible' : 'hidden'};">summary</span>
        <span class="as-recip-info" style="font-size:11px; color:#666; background:#f1f3f5; border-radius:10px; padding:2px 9px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; box-sizing:border-box;">${row0.email || row0.telegramId ? [row0.email, row0.telegramId ? 'TG:'+row0.telegramId : ''].filter(Boolean).join(' · ') : '이름 입력 시 자동완성'}</span>
        <button type="button" class="as-recip-email-btn" onclick="window._asRecipToggleChannel(this)" title="이메일 발송 on/off"
                style="width:28px; height:26px; border:1px solid ${row0.emailOn?'#27ae60':'#ccc'}; background:${row0.emailOn?'#e8f7ee':'#fff'}; color:${row0.emailOn?'#27ae60':'#aaa'}; border-radius:3px; cursor:pointer; font-size:12px; padding:0;">📧</button>
        <button type="button" class="as-recip-tg-btn" onclick="window._asRecipToggleChannel(this)" title="텔레그램 발송 on/off"
                style="width:28px; height:26px; border:1px solid ${row0.tgOn?'#27ae60':'#ccc'}; background:${row0.tgOn?'#e8f7ee':'#fff'}; color:${row0.tgOn?'#27ae60':'#aaa'}; border-radius:3px; cursor:pointer; font-size:12px; padding:0;">💬</button>
        <button type="button" title="받는 사람에서 빼기" data-en-title="Remove recipient" onclick="this.closest('.as-recip-row').remove(); window._asSyncRecipHeaderPad('${containerId}');"
                style="width:26px; height:26px; border:none; background:none; color:#e03131; cursor:pointer; font-size:15px; padding:0;">✕</button>`;
    row.querySelector('.as-recip-email-btn').dataset.on = row0.emailOn ? '1' : '0';
    row.querySelector('.as-recip-tg-btn').dataset.on = row0.tgOn ? '1' : '0';
    list.appendChild(row);
    window._asSyncRecipHeaderPad(containerId);

    window.attachAddressAutocomplete(row.querySelector('.as-recip-name'), null, false, function(person) {
        row.dataset.email = person.email || '';
        row.dataset.tg = person.telegramId || '';
        const info = row.querySelector('.as-recip-info');
        if (info) info.textContent = [person.email, person.telegramId ? 'TG:'+person.telegramId : ''].filter(Boolean).join(' · ') || '이메일/텔레그램 미등록';
    });
};

window._asRecipApplyChannelState = function(btn, on) {
    btn.dataset.on = on ? '1' : '0';
    btn.style.borderColor = on ? '#27ae60' : '#ccc';
    btn.style.background  = on ? '#e8f7ee' : '#fff';
    btn.style.color       = on ? '#27ae60' : '#aaa';
};
window._asRecipToggleChannel = function(btn) {
    window._asRecipApplyChannelState(btn, btn.dataset.on !== '1');
};
// 일괄 채널 토글 — 컨테이너 안에서만 동작(다른 모달의 같은 클래스 행에 영향 없음)
window._asRecipBulkToggleChannel = function(containerId, type) {
    const btns = document.querySelectorAll(`#${containerId} .as-recip-${type}-btn`);
    if (!btns.length) return;
    const allOn = Array.from(btns).every(b => b.dataset.on === '1');
    btns.forEach(b => window._asRecipApplyChannelState(b, !allOn));
};
window._asRecipBulkRemoveAll = function(containerId) {
    const list = document.getElementById(containerId);
    if (list && list.children.length && confirm(window._t('수신자를 전체 삭제할까요?', 'Remove all recipients?'))) list.innerHTML = '';
    window._asSyncRecipHeaderPad(containerId);
};
// 수신자 수집 — 이름/이메일/텔레그램ID + 채널별 on/off (이름·채널 둘 다 꺼져있으면 제외)
window._asRecipCollect = function(containerId) {
    return [...document.querySelectorAll(`#${containerId} .as-recip-row`)].map(row => {
        const name = row.querySelector('.as-recip-name')?.value.trim() || '';
        return {
            name,
            email: row.dataset.email || '',
            telegramId: row.dataset.tg || '',
            emailOn: row.querySelector('.as-recip-email-btn')?.dataset.on === '1',
            tgOn: row.querySelector('.as-recip-tg-btn')?.dataset.on === '1',
        };
    }).filter(r => r.name && (r.emailOn || r.tgOn));
};
// 이름만 입력하고 자동완성을 안 거친 경우(직접 타이핑 중) 표시용 안내만 갱신 — 실제 매칭은 onPick에서
window._asRecipAutofill = function(input) {
    const row = input.closest('.as-recip-row');
    const info = row && row.querySelector('.as-recip-info');
    if (info && !row.dataset.email && !row.dataset.tg) info.textContent = '이름 입력 시 자동완성';
};

// 💡 목록에 스크롤바가 생기면 그만큼 폭이 줄어 행의 채널 버튼 위치가 헤더보다 왼쪽으로 밀리는 문제 보정
//    (containerId="as-recip-list"/"nm-recipient-list", headerId="as-recip-header"/"nm-recipient-header" 고정 쌍으로 사용)
// 🐛 [2026-09-12 버그수정] 스크롤바 폭만 보정하고 있었는데, 목록(list) 자체에 인라인
// padding-right:4px가 항상 붙어 있어서(HTML 참고) 행의 실제 렌더 폭은 "list.clientWidth - 4px"인
// 반면 헤더 폭은 그 4px 보정이 없어 "list.offsetWidth"와 같았다 — 그 결과 스크롤바가 아예 없어도
// (행이 몇 개 없어도) 헤더의 아이콘 3개(✓/✓/✕)가 행의 아이콘보다 항상 4px+스크롤바폭만큼 오른쪽으로
// 밀려 보였음(칸이 고정폭이라 4px 정도도 눈에 띔). list의 실제 padding-right까지 함께 보정.
window._asSyncRecipHeaderPad = function(containerId) {
    const list = document.getElementById(containerId);
    const header = document.getElementById(containerId.replace('-list', '-header'));
    if (!list || !header) return;
    const sbWidth = list.offsetWidth - list.clientWidth;
    const listPadRight = parseFloat(getComputedStyle(list).paddingRight) || 0;
    const total = sbWidth + listPadRight;
    header.style.paddingRight = total > 0 ? total + 'px' : '';
};

// 💡 [버그 수정] 메일 본문에서 AI가 이름을 "있는 그대로" 추출하다 보니 "윤재권 팀장님"처럼
//    직함/존칭이 붙어 나오는 경우가 매우 흔한데, 주소록엔 "윤재권"처럼 직함 없이 등록돼 있어
//    문자열이 정확히 일치하지 않으면 이메일을 아예 못 찾던 문제 — 흔한 직함/존칭 접미사를
//    떼어내고 재시도하는 폴백을 추가한다. (앞에 붙는 "팀장 윤재권" 형태나, 영문 Mr./Manager 등도 함께 처리)
const ADDR_KO_TITLE_WORDS = [
    '회장','부회장','사장','부사장','대표','전무','상무','이사','감사',
    '본부장','소장','센터장','실장','팀장','파트장','그룹장','랩장',
    '수석','책임','선임','주임','매니저','대리','과장','차장','부장','사원','연구원'
];
const ADDR_EN_TITLE_WORDS = ['mr','mrs','ms','miss','dr','prof','manager','director','leader','president','vp','ceo','cto','coo'];

// 이름 뒤(또는 앞)에 붙은 흔한 직함/존칭을 반복적으로 떼어낸 결과를 돌려줌 (원본과 다를 때만 폴백 매칭에 사용)
const _ADDR_EN_TITLE_RE = Object.create(null);
window._addrStripTitleSuffix = function(name) {
    let n = String(name || '').trim();
    let changed = true;
    while (changed) {
        changed = false;
        const before = n;
        n = n.replace(/\s*(님|씨)\s*$/u, '').trim(); // 끝의 "님"/"씨" 제거
        for (const t of ADDR_KO_TITLE_WORDS) {
            if (n.endsWith(t) && n.length > t.length) { n = n.slice(0, -t.length).trim(); break; }
            if (n.startsWith(t) && n.length > t.length) { n = n.slice(t.length).trim(); break; } // "팀장 윤재권" 형태
        }
        for (const t of ADDR_EN_TITLE_WORDS) {
            // ⚠️ [2026-11-25] 낱말 경계 필수 — 예전엔 경계 없이 떼어 "Adams"→"Ada"(ms), "Drew"→"ew"(dr)처럼
            //    이름 글자를 먹었고, 그 잘린 이름이 주소록의 다른 사람과 맞으면 그 사람에게 알람이 갔다.
            // ⚡ [2026-11-30] 정규식은 낱말마다 한 번만 만든다(부를 때마다 28개를 새로 만들었다 — 6분에 3만 번)
            const re = _ADDR_EN_TITLE_RE[t] || (_ADDR_EN_TITLE_RE[t] = { suf: new RegExp('(?:[.,]\\s*|\\s+)' + t + '\\.?$', 'i'), pre: new RegExp('^' + t + '(?:\\.\\s*|\\s+)', 'i') });
            const reSuf = re.suf, rePre = re.pre;
            if (reSuf.test(n)) { n = n.replace(reSuf, '').trim(); break; }
            if (rePre.test(n)) { n = n.replace(rePre, '').trim(); break; }
        }
        if (n !== before) changed = true;
    }
    return n;
};

// 💡 [버그 수정] 알람 발신/수신인 원문에는 "정민희/임희철"("/" 구분 공동 발신) 또는
//    "박용훈 외 다수"/"홍길동 외 3명"(수신인이 너무 많아 요약된 형태)처럼 쉼표 하나로는 못 쪼개는
//    패턴이 메일 파싱 결과에 섞여 들어올 때가 있다 — 이걸 안 쪼개면 통째로 주소록에 없는 문자열이
//    되어 이메일을 못 찾고 "미등록 ⚠"으로만 표시된다. 쉼표뿐 아니라 "/"로도 나누고, 각 조각 끝의
//    "외 N명"/"외 다수" 꼬리표를 떼어 실제 이름만 남긴다.
window._addrSplitNames = function(str) {
    if (!str) return [];
    return String(str).split(/[,，\/]/)
        .map(n => n.trim())
        .map(n => n.replace(/\s*외\s*(\d+\s*(명|인)?|다수)?\s*$/u, '').trim()) // "박용훈 외 다수"→"박용훈", "홍길동 외 3명"→"홍길동"
        .filter(Boolean);
};

// 💡 이름으로 주소록에서 사람 찾기 — 한글 이름으로 먼저 찾고, 없으면 영문 이름으로 폴백.
//    정확히 일치하는 게 없으면 직함/존칭을 뗀 이름으로 한 번 더 시도.
// ⚡ [2026-11-30 시작 측정] 이름마다 주소록 전체를 두 번씩 훑었다 — Project Review 가 다른 프로젝트 사실을 모을 때
//    6분에 24,540번 · 합 23.6초(한 번에 ~1ms). 이름 → 사람 색인을 **동기 실행 한 덩어리 안에서만** 재사용한다
//    (마이크로태스크 끝에 버림 — 주소록을 고치면 다음 호출은 새로 만든다). 규칙은 그대로: 한글 이름 정확히 → 영문 이름(대소문자 무시),
//    같은 이름이 여럿이면 **앞의 사람**(예전 find 와 같다).
let _afbIx = null;
function _afbIndex(book) {
    if (_afbIx && _afbIx.book === book && _afbIx.len === book.length) return _afbIx;
    const ix = { book: book, len: book.length, name: new Map(), en: new Map() };
    for (let i = 0; i < book.length; i++) {
        const p = book[i];
        if (p && p.name) { const k = p.name.trim(); if (!ix.name.has(k)) ix.name.set(k, p); }
        if (p && p.nameEn) { const k = p.nameEn.trim().toLowerCase(); if (!ix.en.has(k)) ix.en.set(k, p); }
    }
    _afbIx = ix;
    Promise.resolve().then(function() { _afbIx = null; });
    return ix;
}
window._addrFindByName = function(name) {
    if (!name) return null;
    const addressBook = (window.tabData || {}).addressBook || [];
    const tryExact = function(n) {
        if (!n) return null;
        const ix = _afbIndex(addressBook);
        return ix.name.get(n) || ix.en.get(n.toLowerCase()) || null;
    };
    const trimmed = String(name).trim();
    let found = tryExact(trimmed);
    if (found) return found;
    const stripped = window._addrStripTitleSuffix(trimmed);
    if (stripped && stripped !== trimmed) found = tryExact(stripped);
    return found || null;
};

// 🔔 [2026-11-25] 자동 발송 수신자 해석 — 이름(또는 주소) 하나를 주소록에서 **정확히 한 사람**으로만 인정한다.
//    메일 AI 분석이 상세내용에 적은 [발신자→수신자] 이름이 알람 메일·텔레그램 수신자가 되는데,
//    _addrFindByName 은 동명이인이면 **첫 번째 사람**을 말없이 고르고(전사 주소록), 이름 자리에
//    이메일 글자가 있으면 주소록 대조 없이 그대로 보냈다. 되돌릴 수 없는 발송이라 모르면 안 보낸다
//    (docs/ai-qa.md '메일 발송 수신자 화이트리스트'와 같은 원칙 — 주소록에 글자 그대로 있는 것만).
//    반환 { email, person, reason }:
//      ok                  한 사람, 이메일 있음
//      no-email            한 사람, 이메일 없음(텔레그램은 가능)
//      none                주소록에 없음(외부인·오타)
//      ambiguous           서로 다른 사람이 둘 이상(동명이인) → 발송 제외
//      email-not-in-book   이름 자리에 주소가 왔는데 주소록에 없는 주소 → 발송 제외
//    ⚠️ 백엔드 `_addr_resolve_recipient`(kortek_backend.py)가 같은 규칙의 사본이다 — 한쪽만 고치면
//       화면(즉시·자동 알람)과 예약 발송(기간·반복)이 갈린다.
window._addrResolveRecipient = function(name) {
    const addressBook = (window.tabData || {}).addressBook || [];
    const trimmed = String(name || '').trim();
    if (!trimmed) return { email: '', person: null, reason: 'none' };
    // 같은 사람이 두 줄로 등록된 경우(이메일이 같다)는 한 사람으로 본다
    const pkey = p => String((p && p.email) || '').trim().toLowerCase()
        || ('#' + String((p && p.name) || '').trim() + '|' + String((p && p.nameEn) || '').trim().toLowerCase());
    const uniq = list => { const m = new Map(); list.forEach(p => { const k = pkey(p); if (!m.has(k)) m.set(k, p); }); return [...m.values()]; };
    if (/^[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(trimmed)) {   // 주소 글자만(괄호·한글이 섞이면 이름으로 본다 — "박성준(psj@…)")
        const lo = trimmed.toLowerCase();
        const hit = uniq(addressBook.filter(p => String(p.email || '').trim().toLowerCase() === lo));
        if (!hit.length) return { email: '', person: null, reason: 'email-not-in-book' };
        return { email: String(hit[0].email).trim(), person: hit[0], reason: 'ok' };
    }
    const match = n => n ? uniq(addressBook.filter(p =>
        (p.name && p.name.trim() === n) || (p.nameEn && p.nameEn.trim().toLowerCase() === n.toLowerCase()))) : [];
    // 🏷 [2026-11-25 사용자 요청] 이름 옆 부서·직함으로 동명이인을 가린다 — "박성준(개발3팀)", "박성준 팀장", "팀장 박성준님".
    //    괄호 안(부서·직함·영문이름·주소)은 **반드시 맞아야** 한다(한 사람뿐이어도 — "김민수(삼성)" 가 사내 김민수로 가면 안 된다).
    //    이름 앞뒤 직함은 예전처럼 떼고 찾되, 같은 이름이 여럿일 때만 그 직함으로 가린다(직함은 바뀌므로 한 사람일 땐 안 따진다).
    let base = trimmed, parenQ = [], titleQ = [];
    const pm = trimmed.match(/^(.+?)\s*[\(（\[]([^\)）\]]+)[\)）\]]\s*$/);
    if (pm) { base = pm[1].trim(); parenQ = pm[2].split(/[\/,，\s]+/).map(s => s.trim()).filter(Boolean); }
    let hits = match(base);
    if (!hits.length) {
        const stripped = window._addrStripTitleSuffix(base);
        if (stripped && stripped !== base) {
            hits = match(stripped);
            titleQ = base.replace(stripped, ' ').split(/\s+/).map(s => s.replace(/(님|씨)$/u, '').trim()).filter(Boolean);
        }
    }
    if (!hits.length) return { email: '', person: null, reason: 'none' };
    const qn = s => String(s || '').replace(/\s+/g, '').toLowerCase();
    const fits = (p, q) => { const nq = qn(q); return !!nq && [p.dept, p.title, p.nameEn, p.email].some(f => qn(f) && qn(f).indexOf(nq) !== -1); };
    let picked = '';
    if (parenQ.length) {
        const ok = hits.filter(p => parenQ.every(q => fits(p, q)));
        if (!ok.length) return { email: '', person: null, reason: 'qualifier-mismatch', qualifier: parenQ.join(' ') };
        if (ok.length < hits.length) { hits = ok; picked = 'qualifier'; }
    }
    if (hits.length > 1 && titleQ.length) {
        const ok = hits.filter(p => titleQ.every(q => fits(p, q)));
        if (ok.length === 1) { hits = ok; picked = 'qualifier'; }
    }
    if (hits.length === 1 && picked) {
        const em1 = String(hits[0].email || '').trim();
        return { email: em1, person: hits[0], reason: em1 ? 'ok' : 'no-email', picked: picked };
    }
    if (hits.length > 1) {
        // 🏢 [2026-11-25 실측] 같은 사람이 회사 주소 + 개인 주소(gmail)로 두 줄 등록된 경우가 있다(주소록 423행 중 1명 —
        //    다른 4명은 서로 다른 사내 주소라 진짜 동명이인). 후보 중 사내 주소가 **정확히 하나**이고 나머지가 전부 외부면 그 사람.
        //    candidates 는 js/22c resolveRow 가 메일 헤더로 다시 가릴 때 쓴다.
        const dom = '@' + String(window.KORTEK_INTERNAL_DOMAIN || 'kortek.co.kr').toLowerCase();
        const internal = hits.filter(p => String(p.email || '').trim().toLowerCase().endsWith(dom));
        if (internal.length === 1 && hits.every(p => p === internal[0] || String(p.email || '').trim())) {
            return { email: String(internal[0].email).trim(), person: internal[0], reason: 'ok', picked: 'internal', candidates: hits };
        }
        return { email: '', person: null, reason: 'ambiguous', count: hits.length, candidates: hits };
    }
    const em = String(hits[0].email || '').trim();
    return { email: em, person: hits[0], reason: em ? 'ok' : 'no-email' };
};
// 제외 사유 → 사람이 읽을 말 (알람 표·상세 창 표시용)
window._addrResolveReasonText = function(x) {
    const en = window._currentLang === 'en';
    if (!x) return '';
    if (x.reason === 'ambiguous') return en ? (x.name + ': ' + (x.count || 2) + ' people share this name in the address book — not sent')
                                            : (x.name + ': 주소록에 같은 이름 ' + (x.count || 2) + '명 — 발송 제외');
    if (x.reason === 'email-not-in-book') return en ? (x.name + ': address not in the address book — not sent')
                                                    : (x.name + ': 주소록에 없는 주소 — 발송 제외');
    if (x.reason === 'not-in-mail-headers') return en ? (x.name + ': not among the original mail\'s From/To/Cc — not sent')
                                                      : (x.name + ': 원본 메일의 보낸사람·받는사람·참조에 없음 — 발송 제외');
    if (x.reason === 'qualifier-mismatch') return en ? (x.name + ': "' + (x.qualifier || '') + '" does not match the address book dept/title — not sent')
                                                     : (x.name + ': 이름 옆 "' + (x.qualifier || '') + '"이(가) 주소록의 부서·직함과 다름 — 발송 제외');
    return x.name;
};

// 📨 [2026-11-25] 메일 원문(row._mailRaw)의 헤더 주소 — 보낸사람·받는사람·참조 문자열에서 이메일만 뽑아 소문자로.
//    헤더가 하나도 없으면 null(= 대조하지 않는다: 직접 입력·붙여넣기·헤더를 잃은 옛 행).
//    ⚠️ 백엔드 `_mail_header_addrs`(kortek_backend.py)가 같은 규칙의 사본이다.
window._mailHeaderAddrs = function(mr) {
    if (!mr || typeof mr !== 'object') return null;
    const raw = [mr.sender, mr.from, mr.to, mr.cc].map(v => Array.isArray(v) ? v.join(',') : String(v || '')).join(',');
    const found = raw.match(/[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
    const out = [...new Set(found.map(e => e.toLowerCase()))];
    if (!out.length) return null;
    // 👥 [2026-11-25 사용자 요청] 그룹 주소(예 개발3팀@…)로 온 메일 — 그 그룹의 팀원도 헤더에 있는 것으로 본다.
    //    그룹은 주소록에서 **이름 = 부서**인 행이다(js/59 DAILY_ROSTER_SRC.isGroupRow 와 같은 규칙, 실측 2026-11-05).
    //    구성원 = 같은 부서(dept)의 사람 행. 주소록에 없는 메일링 리스트는 못 펼친다(그 안의 사람은 그대로 제외).
    const book = (window.tabData || {}).addressBook || [];
    const isGroup = p => { const n = String((p && p.name) || '').trim(), d = String((p && p.dept) || '').trim(); return !!n && !!d && n === d; };
    const groupDepts = new Set(book.filter(p => isGroup(p) && out.indexOf(String(p.email || '').trim().toLowerCase()) !== -1)
                                   .map(p => String(p.dept).trim()));
    if (groupDepts.size) {
        book.forEach(p => {
            const em = String((p && p.email) || '').trim().toLowerCase();
            if (em && !isGroup(p) && groupDepts.has(String(p.dept || '').trim()) && out.indexOf(em) === -1) out.push(em);
        });
    }
    return out;
};

// 💡 Summary 프로젝트 멤버(담당자 10종 + 멤버-3)를 참조인 후보로 변환 — 이메일은 주소록 기준
window._autoRegisterCcFromMembers = function() {
    const pm = window.projectMeta || {};
    const lookup = name => {
        const found = window._addrFindByName(name);
        return found ? (found.email || '') : '';
    };
    const members = [];
    ['프로젝트담당자','기구담당자','HW담당자','FW담당자','TSP담당자',
     'LCM담당자','Slimming담당자','Cutting담당자','Module담당자','Tooling담당자'].forEach(k => {
        (pm[k] || '').split(/[,，]/).map(n => n.trim()).filter(Boolean).forEach(n => {
            const email = lookup(n);
            if (email) members.push({ name: n, email });
        });
    });
    ((window.tabData || {}).projectMembers3 || []).forEach(m => {
        if (m.name && m.email) members.push({ name: m.name.trim(), email: m.email.trim() });
    });
    return members;
};

// (함수 전체 삭제 — attachAddressAutocomplete의 이메일 자동 채움 기능이 동일 역할 수행)

// 자동알람 토글 (드롭다운에서 직접 호출)
window.toggleAlarmAuto = function() {
    const cfg     = window.loadAlarmSettings();
    const enabled = cfg.autoSend === true; // 현재 상태(저장값이 없으면 꺼짐 — 2026-12-11 기본 OFF)
    window.setAlarmAuto(!enabled);          // 반전
    // 💡 [2026-08-24] 예전엔 여기서 드롭다운을 항상 닫았는데, 토글 버튼은 상태를 여러 번 눌러가며
    //    바꾸는 용도라 매번 닫히면 다시 열어야 해서 불편함 — 이제 열림 유지는 상단 topbar-popup
    //    위임 리스너(data-keep-open="true")가 일괄 처리하므로 여기서 따로 닫지 않음.
};

// 📢 [2026-12-14 사용자 요청 "알람/공지 스위치 구분"] 공지 메일 ON/OFF — 공지 예약 발송 규칙 전체를 백엔드에서 멈춘다
//    (kortek_backend.py /schedule/switch · notify_switch.json, 규칙마다의 enabled 는 그대로). 핀셋 알람 메일은 위 알람 스위치.
//    값은 이 PC 백엔드가 들고 있다 — 백엔드가 꺼졌거나 재시작 전(404)이면 ⚪ 로 보이고 누르면 이유를 알린다.
window._noticeMailState = null; // true/false/'offline'/'outdated'
window._taskAlarmState = null;  // 같은 값 — ⏰ 업무 알람
const _NOTIFY_URL = 'http://127.0.0.1:5000/schedule/switch';
function _notifyRead(j) {
    window._noticeMailState = j && j.ok ? (j.notice !== false) : 'offline';
    window._taskAlarmState = !(j && j.ok) ? 'offline' : ('task' in j ? j.task === true : 'outdated');
}
function _notifyPost(body) {
    return fetch(_NOTIFY_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(3000) });
}
// 📊 간트 알람 스위치는 브라우저에 있다 — 서버가 도는 '간트 반복 예약' 도 같이 따르게 백엔드에 알려 준다
window._notifyPushGantt = function(on) { _notifyPost({ gantt: !!on }).catch(function() { /* 백엔드가 없으면 그만 */ }); };
window.refreshNoticeMailButton = async function(fetchNow) {
    if (fetchNow) {
        try {
            const r = await fetch(_NOTIFY_URL, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
            if (r.status === 404 || r.status === 405) { window._noticeMailState = window._taskAlarmState = 'outdated'; } // 옛 백엔드는 /schedule/<id> 가 받아 405
            else {
                const j = await r.json();
                _notifyRead(j);
                if (j && j.ok && j.ganttSet === false && window._alarmAutoOn && window._alarmAutoOn()) window._notifyPushGantt(true);
            }
        } catch (e) { window._noticeMailState = window._taskAlarmState = 'offline'; }
    }
    const isEn = window._currentLang === 'en';
    [['notice-toggle-btn', window._noticeMailState, isEn ? 'Notice Mail' : '공지 메일'],
     ['task-toggle-btn', window._taskAlarmState, isEn ? 'Task Alarm' : '업무 알람']].forEach(function(x) {
        const btn = document.getElementById(x[0]);
        if (!btn) return;
        const st = x[1];
        btn.textContent = (st === true ? '🟢 ' : st === false ? '🔴 ' : '⚪ ') + x[2] + (st === true ? ' ON' : st === false ? ' OFF' : '');
        btn.style.color = (st === true || st === false) ? '' : '#999';
    });
    if (window._topbarPaintIcons) window._topbarPaintIcons();
    if (window._paintAlarmSwitchChips) window._paintAlarmSwitchChips();
};
async function _toggleNotify(key, stateOf, ko, en) {
    await window.refreshNoticeMailButton(true);
    const st = stateOf();
    if (st !== true && st !== false) {
        const msg = st === 'outdated'
            ? window._t(ko + ' 스위치는 백엔드를 재시작해야 쓸 수 있습니다.', 'Restart the backend to use the ' + en + ' switch.')
            : window._t('백엔드(127.0.0.1:5000)가 꺼져 있어 ' + ko + ' 상태를 알 수 없습니다.', 'Backend is not running — ' + en + ' state unknown.');
        if (window.showToast) window.showToast(msg, 'warning');
        return;
    }
    try {
        const body = {}; body[key] = !st;
        const r = await _notifyPost(body);
        const j = await r.json();
        if (!j || !j.ok) throw new Error((j && j.error) || r.status);
        _notifyRead(j);
    } catch (e) {
        if (window.showToast) window.showToast(window._t(ko + ' 스위치 저장 실패: ', 'Failed to save the ' + en + ' switch: ') + (e.message || e), 'error');
    }
    window.refreshNoticeMailButton(false);
}
window.toggleNoticeMail = function() { return _toggleNotify('notice', () => window._noticeMailState, '공지 메일', 'Notice Mail'); };
window.toggleTaskAlarm = function() { return _toggleNotify('task', () => window._taskAlarmState, '업무 알람', 'Task Alarm'); };

// 💡 메일 자동배치 2단계 토글 — 'full'(완전자동·녹색) / 'off'(꺼짐·빨강)
//    full : 수집→분석→점수→Gantt자동등록→알람 전체 자동
//    off  : 아무것도 안 함
// 💡 [2026-09-23 정책변경] 중간 단계였던 'semi'(반자동 — 분석까지 하고 TaskInbox '대기'로만
//    쌓아두기)를 제거했다. 매칭이 확정된 건까지 사람이 다시 누르게 만드는 단계였고, 그 때문에
//    "신뢰도 상인데 왜 대기냐"가 가장 흔한 혼란 원인이었다. 여전히 TaskInbox는 쓰이되, "매칭 자체가
//    안 된(미분류)·날짜 미확정·자동배치 실패" 건만 남기는 용도로 좌혀졌다.
//    예전에 'semi'로 저장돼 있던 브라우저는 읽는 즉시 'full'로 승격시켜(1회성 마이그레이션)
//    토글 순환이나 배지 표시가 엉뚱한 상태로 남지 않게 한다.
window.getMailMode = function() {
    const raw = localStorage.getItem('mail_mode');
    if (raw === 'semi') { localStorage.setItem('mail_mode', 'full'); return 'full'; }
    return raw || 'full'; // 기본값 완전자동
};
// 하위 호환 래퍼 — 기존 참조 코드(_autoMailFetchTick 등) 수정 불필요
window.isMailAutoProcessEnabled = function() { return window.getMailMode() !== 'off'; };
window.isAutoRegisterEnabled    = function() { return window.getMailMode() === 'full'; };

window.refreshMailModeButton = function() {
    const btn = document.getElementById('mail-mode-toggle-btn');
    if (!btn) return;
    const mode = window.getMailMode();
    const isEn = window._currentLang === 'en';
    if (mode === 'full') {
        btn.textContent = isEn ? '🟢 Mail Auto-Placement ON' : '🟢 메일 자동 배치 ON';
        btn.style.color = '#2f7a2f';
    } else {
        btn.textContent = isEn ? '🔴 Mail Auto-Placement OFF' : '🔴 메일 자동 배치 OFF';
        btn.style.color = '#c92a2a';
    }
};

window.toggleMailMode = function() {
    const cur = window.getMailMode();
    const next = cur === 'full' ? 'off' : 'full'; // 💡 [2026-09-23] 'semi' 제거로 2단계 순환
    localStorage.setItem('mail_mode', next);
    window.refreshMailModeButton();
    // D안: OFF → ON 전환 시 즉시 1회 수집 (테스트 재수집 대체)
    if (cur === 'off' && next !== 'off') {
        if (window._autoMailFetchTick) {
            localStorage.removeItem(window.MS_LAST_AUTO_FETCH_KEY || 'ms_last_auto_fetch');
            window._autoMailFetchTick();
            if (window.showToast) window.showToast(window._t('📬 메일 자동배치 ON — 즉시 수집 시작', '📬 Mail Auto ON — starting collection now'), 'info');
        }
    }
};
// 구버전 함수명 폴백
window.refreshMailProcessButton  = window.refreshMailModeButton;
window.refreshAutoRegisterButton = window.refreshMailModeButton;

// 💡 수집 주기 (분). 기본값 30분 — POP3 서버 로그인 부하 고려한 보수적 시작값.
//    ①번 자동 트리거 구현 시 이 값을 setInterval 주기로 사용 예정 (지금은 저장만 함)
// ⏱ [2026-12-11 사용자 결정] 기본 30분 → 10분 — 자동수집이 새 메일만 받게 된 뒤라(js/15b sinceUid) 자주 돌아도 가볍다.
//    예전 설정 창은 저장할 때 기본값 30 을 그대로 적어 두었으므로, 그 '30' 은 한 번만 지워 새 기본값을 따르게 한다
//    (사람이 일부러 고른 10·15·60 은 그대로). 표시 `mail_interval_v2`.
window.MAIL_AUTO_INTERVAL_DEFAULT = 10;
(function () {
    try {
        if (!localStorage.getItem('mail_interval_v2')) {
            if (localStorage.getItem('mail_auto_process_interval_min') === '30') localStorage.removeItem('mail_auto_process_interval_min');
            localStorage.setItem('mail_interval_v2', '1');
        }
    } catch (e) { /* 저장소를 못 쓰면 기본값으로 돈다 */ }
})();
window.getMailAutoInterval = function() {
    return parseInt(localStorage.getItem('mail_auto_process_interval_min'), 10) || window.MAIL_AUTO_INTERVAL_DEFAULT;
};

// 💡 [2026-08-29 신규] "완료된 프로젝트도 메일 자동매칭 대상에 포함할지" — 개인별 로컬 설정
//    (getMailAutoInterval과 동일한 저장 방식). 기본값은 "제외"(false) — 저장된 값이 아예 없으면
//    (신규 사용자·아직 이 설정을 저장한 적 없는 브라우저) 안전한 기본값으로 완료 프로젝트를 뺀다.
window.getMailAutoCollectCompleted = function() {
    return localStorage.getItem('mail_auto_collect_completed') === '1';
};

// 💡 [무료 API 절약] 토픽 프로파일 자동 생성 비활성화 여부 — 개인별 로컬 설정
//    true이면 프로젝트 로드 시 자동 생성 및 _tpCheckAutoRegen 자동 재생성을 모두 건너뜀.
//    수동 생성(뷰어 버튼)은 이 설정에 관계없이 항상 동작.
window.getTopicProfileAutoDisabled = function() {
    return localStorage.getItem('topic_profile_auto_disabled') === '1';
};

// 설정 모달 열기
// 🔀 [2026-12-09] 알람 설정 칸은 '로그인·저장소·알람 설정' 창(js/36)으로 옮겨졌다 — 채우기만 따로 둔다.
window._alarmSettingsFill = function() {
    const cfg  = window.loadAlarmSettings();
    const smtp = cfg.smtp || {};
    document.getElementById('as-smtp-host').value = smtp.host || 'kmail.kortek.co.kr';
    document.getElementById('as-smtp-port').value = smtp.port || 25;
    document.getElementById('as-smtp-user').value = smtp.user || '';
    document.getElementById('as-smtp-pass').value = smtp.pass || '';
    document.getElementById('as-smtp-forcepop3').checked = !!smtp.forcePop3;
    // ⛔ 로그인이 거부되어 자동수집이 멈춰 있으면 **그 사실을 여기서 보여준다** —
    //    안 보이면 "메일이 안 들어온다"의 이유를 사람이 알 수가 없다.
    const _ab = document.getElementById('as-smtp-authblock');
    const _blk = window._msAuthBlock ? window._msAuthBlock() : null;
    if (_ab) {
        _ab.style.display = _blk ? 'block' : 'none';
        if (_blk) {
            _ab.innerHTML = '⛔ ' + window._t(
                '메일 로그인이 거부되어 <b>자동수집이 멈춰 있습니다.</b> 계정·비밀번호를 확인하고 아래 [저장]을 누르면 다시 시작합니다.',
                'Mail login was rejected, so <b>auto-collection is paused.</b> Check the account and press [Save] to resume.')
                + '<br><span style="color:#888;">' + String(_blk.why || '').replace(/[<>&]/g, '') + '</span>';
        }
    }
    const _rh = document.getElementById('as-smtp-recvhost');
    if (_rh) _rh.value = smtp.recvHost || '';
    window.refreshAlarmAutoButtons(window._alarmAutoOn ? window._alarmAutoOn() : cfg.autoSend === true);
    window.renderAlarmDomainList();
    // 📧➡️💬 새 메일 알림 현재 상태(백엔드가 들고 있다)를 채운다
    if (window.mwLoadConfig) window.mwLoadConfig();
};
window.openAlarmSettings = function() {
    if (window.openSapLoginSettings) return window.openSapLoginSettings();
    window._alarmSettingsFill();
    document.getElementById('alarm-settings-overlay').style.display = 'flex';
    // 💡 반드시 'flex'로 열어야 헤더/본문 스크롤/푸터 3단 레이아웃(flex-direction:column)이 적용됨
    //    ('block'으로 열면 CSS의 display:flex가 인라인 스타일에 덮여 무효화됨 — notice-modal과 동일 이슈)
    document.getElementById('alarm-settings-modal').style.display  = 'flex';
    window.bringModalToFront('alarm-settings-modal');
};

// 💡 [2026-08-31 신규] "이메일 수신자 선택"(기본수신 CC 명단)을 알람 설정 모달에서 빼서, 업무별
//    "개별 알림 설정"(alarm-schedule-modal)의 [기본수신] 버튼 아래로 옮겼다 — 어느 업무에서 열든
//    같은 전체 공용 명단을 그 자리에서 바로 보고 수정할 수 있다. 이 두 헬퍼는 그 화면에서 재사용:
//    ① 옛 스키마(email만/enabled)와 새 스키마(email+텔레그램/emailOn·tgOn)를 하나로 정규화
window._normalizeRecipRow = function(r) {
    return {
        name: (r && r.name) || '',
        email: (r && r.email) || '',
        telegramId: (r && r.telegramId) || '',
        emailOn: r && r.emailOn !== undefined ? r.emailOn !== false : !(r && r.enabled === false),
        tgOn: !!(r && r.tgOn),
        auto: !!(r && r.auto),
    };
};
// ② Summary 프로젝트 멤버 기준 자동 참조인 + 기존 수동 추가분을 합쳐 "기본수신" 후보 목록 계산
//    (기존 자동 등록자의 on/off 상태는 유지, 신규 자동 등록자는 기본 OFF — 사용자가 직접 켜야 발송)
window._computeDefaultCcList = function() {
    const cfg = window.loadAlarmSettings();
    const prevList = (cfg.ccList || []).map(window._normalizeRecipRow);
    const prevByEmail = {};
    prevList.forEach(r => { if (r.email) prevByEmail[r.email] = r; });

    const seen = new Set();
    const autoList = window._autoRegisterCcFromMembers()
        .filter(m => { if (seen.has(m.email)) return false; seen.add(m.email); return true; })
        .map(m => {
            const prev = prevByEmail[m.email];
            const p = window._addrFindByName ? window._addrFindByName(m.name) : null;
            return {
                name: m.name, email: m.email, auto: true,
                telegramId: (prev && prev.telegramId) || (p ? (p.telegramId || '') : ''),
                emailOn: prev ? prev.emailOn : false,
                tgOn:    prev ? prev.tgOn    : false,
            };
        });
    const manualList = prevList.filter(r => !r.auto && !seen.has(r.email));
    return [...autoList, ...manualList];
};

// 💡 [2026-08-31] "처음 사용자 — 설치 안내"가 별도 팝업(install-guide-modal)이 아니라 알람 설정
//    안의 한 섹션(sec-server, 펼치면 바로 내용이 보임)으로 옮겨지면서, 이 팝업을 열고 탭을 전환하던
//    openInstallGuideModal/closeInstallGuideModal/switchInstallTab은 더 이상 아무 데서도 호출되지
//    않아 제거함. 안내 내용 자체(ig-content-setup/ig-content-telegram id, 배지 등)는 그대로 재사용됨.
window.closeAlarmSettings = function() {
    document.getElementById('alarm-settings-overlay').style.display = 'none';
    document.getElementById('alarm-settings-modal').style.display   = 'none';
};

// ══════════════════════════════════════════════════════════════
// 🔔 알람 탭 렌더링 & 모달
// ══════════════════════════════════════════════════════════════
window._alarmCurrentItem = null;

// 업무내용 줄바꿈 정리: 날짜 이후, [섹션키워드] 이전에 개행 — 모달/메일 공용
window.alarmFormatContent = function(text) {
    return String(text || '')
        .replace(/_x000d_/gi, '\n')              // 엑셀 CR 치환
        .replace(/\r\n/g, '\n').replace(/\r/g, '\n')  // 윈도우 개행 정규화
        .replace(/(\d{4}-\d{2}-\d{2})\s+/g, '$1\n')  // 날짜 뒤 개행
        .replace(/\]\s*\[(핵심내용|To\s*[Dd]o|비고|결과|일정|특이사항|진행)/g, ']\n[$1')
        .replace(/\n{2,}/g, '\n')                // 연속 개행 → 1줄로 제한
        .trim();
};

// 📌 알람 행 데이터 수집 — globalData 직접 참조


// ─────────────────────────────────────────────────────────────────────────────
// 🔍 [2026-11-24 사용자 요청 "검색 UI 를 헤더로"] 헤더 찾기 위젯 — 모든 페이지 찾기칸의 **겉모양 한 벌**
//    헤더엔 🔍 버튼 하나(31px)만 두고, 누르면 그 아래 작은 상자(position:fixed — 헤더 폭을 안 먹고
//    헤더의 overflow 에 잘리지도 않는다)에 입력칸·개수(·▲▼)가 뜬다. BOM 헤더는 여유가 7px 뿐이라
//    입력칸을 헤더에 그대로 둘 수가 없었다(CLAUDE.md js/38).
//    찾는 중이면 버튼 글자가 `🔍 3 / 12` 로 바뀐다 — 닫아 둬도 걸러진 상태라는 게 보여야 한다
//    ("데이터가 사라졌다"로 오인하지 않게). ⚠️ 색은 JS 로 칠하지 않는다(테마 팔레트가 정한다).
//    입력칸·개수의 id 는 페이지가 정한다 — 거르는 로직은 각 페이지에 그대로 있고 이 위젯은 겉모양만.
// ─────────────────────────────────────────────────────────────────────────────
window._hdrFindWidget = function (o) {
    var en = window._currentLang === 'en';
    var wrap = document.createElement('span');
    if (o.id) wrap.id = o.id;
    wrap.className = 'hdr-find';
    wrap.style.cssText = 'display:inline-flex; align-items:center; flex-shrink:0; margin:0 6px;';
    var navBtn = 'height:28px; box-sizing:border-box; padding:0 8px; border:1px solid #cfe3e5; border-radius:6px; background:#fff; color:#00707d; cursor:pointer; font-size:12px;';
    wrap.innerHTML =
        '<button type="button" class="hdr-find-btn ep-theme-hover-btn" style="height:31px; box-sizing:border-box; padding:0 10px; background:#e0f5f7; color:#00707d; border:none; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer; white-space:nowrap;">🔍<span class="hdr-find-lab">' + (en ? 'Search' : '검색') + '</span></button>'
        + '<div class="hdr-find-pop" style="display:none; position:fixed; z-index:9000; background:#fff; border:1px solid #cfe3e5; border-radius:8px; box-shadow:0 6px 18px rgba(0,0,0,.15); padding:6px; gap:4px; align-items:center; white-space:nowrap;">'
        +   '<input id="' + o.inputId + '" type="search" autocomplete="off" style="width:' + (o.width || 230) + 'px; height:28px; box-sizing:border-box; padding:0 10px; border:1px solid #ccc; border-radius:14px; font-size:12px; outline:none;">'
        // 🔍 [2026-11-25] AND/OR 전환(js/04a, 앱 전체 한 값) — 바꾸면 이 칸의 검색이 다시 돈다
        +   window._searchModeBtnHtml(o.inputId, navBtn + ' font-weight:bold; min-width:42px;', o.run)
        // 📅 [2026-11-25] 달력으로 날짜·기간 골라 찾기(js/04a) — 글에 적힌 날짜와 겹치는 줄이 걸린다.
        //    날짜가 있는 페이지만 `dates:true` 로 켠다(사용자 요청 — BOM·M.C 처럼 날짜가 없는 곳엔 안 단다)
        +   ((o.dates && window._searchCalBtnsHtml) ? window._searchCalBtnsHtml(o.inputId, navBtn) : '')
        +   (o.nav ? '<button type="button" id="' + o.nav.prevId + '" style="' + navBtn + '">▲</button><button type="button" id="' + o.nav.nextId + '" style="' + navBtn + '">▼</button>' : '')
        +   '<span id="' + o.countId + '" style="font-size:12px; color:#888; white-space:nowrap; min-width:36px;"></span>'
        +   '<button type="button" class="hdr-find-x" title="' + (en ? 'Close (search stays on)' : '닫기 (찾기는 유지)') + '" style="border:none; background:none; color:#888; cursor:pointer; font-size:14px; padding:0 4px;">✕</button>'
        + '</div>';
    var btn = wrap.querySelector('.hdr-find-btn'), pop = wrap.querySelector('.hdr-find-pop');
    var input = wrap.querySelector('input'), count = wrap.querySelector('#' + o.countId);
    input.placeholder = en ? (o.en || o.ko) : o.ko;
    btn.title = en ? (o.titleEn || 'Find') : (o.titleKo || '찾기');
    if (o.inputTitle) input.title = o.inputTitle;
    function place() {
        var r = btn.getBoundingClientRect();
        pop.style.top = (r.bottom + 4) + 'px';
        var w = pop.offsetWidth || 320;
        pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
    }
    function open() { pop.style.display = 'flex'; place(); input.focus(); }
    function close() { pop.style.display = 'none'; }
    // 버튼 글자 = 찾는 중인지(+개수). 개수 칸이 바뀔 때마다 따라 쓴다.
    function sync() {
        var on = !!String(input.value || '').trim();
        var c = String(count.textContent || '').trim();
        // 🔤 [2026-11-30 사용자 요청] 아이콘 옆에 '검색' 글자 — 찾는 중이면 그 뒤에 개수.
        //    글자는 span 에 따로 둔다 — 헤더 자리가 모자랄 때 그 글자만 접는다(아래 fit).
        var lab = '<span class="hdr-find-lab">' + ((window._currentLang === 'en') ? 'Search' : '검색') + '</span>';
        btn.innerHTML = '🔍' + lab + (on ? ' ' + String(c || '…').replace(/[<&]/g, '') : '');
        fit();
    }
    // 📐 [2026-11-30] '검색' 글자는 헤더 자리가 모자랄 때만 접는다(아이콘만) — 캘린더 헤더는 1366px 에서
    //    글자 없이도 1px 여유뿐이라, 글자를 늘 두면 날짜 이동 버튼과 겹쳤다. 판정: 글자를 편 채로 재서 헤더나
    //    그 바로 아래 칸 중 하나라도 내용이 넘치면(scrollWidth > clientWidth) 접는다. 같은 폭이면 다시 안 잰다.
    var _fitW = -1;
    function fit(force) {
        var hdr = wrap.closest('.concept-header-box') || wrap.parentNode;
        if (!hdr || !hdr.getClientRects().length) return;
        var w = hdr.clientWidth;
        if (!force && w === _fitW && !wrap.classList.contains('hdr-find-tight')) return;
        _fitW = w;
        wrap.classList.remove('hdr-find-tight');
        var tight = hdr.scrollWidth > hdr.clientWidth + 1;
        if (!tight) {
            var kids = hdr.querySelectorAll(':scope > *, :scope > [style*="contents"] > *');
            for (var i = 0; i < kids.length && !tight; i++) {
                var k = kids[i];
                if (k === wrap || k.contains(wrap) || !k.getClientRects().length) continue;
                if (k.scrollWidth > k.clientWidth + 1 && k.clientWidth > 0) tight = true;
            }
        }
        if (tight) wrap.classList.add('hdr-find-tight');
    }
    if (window.ResizeObserver) setTimeout(function () {
        var hdr = wrap.closest('.concept-header-box') || wrap.parentNode;
        if (hdr) new ResizeObserver(function () { fit(); }).observe(hdr);
    }, 0);
    wrap._hdrFit = fit;
    btn.onclick = function (e) { e.stopPropagation(); if (pop.style.display === 'none') open(); else close(); };
    wrap.querySelector('.hdr-find-x').onclick = function (e) { e.stopPropagation(); close(); };
    pop.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', function () { if (pop.style.display !== 'none') close(); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !input.value) close(); });
    input.addEventListener('input', sync);
    if (window.MutationObserver) new MutationObserver(sync).observe(count, { childList: true, characterData: true, subtree: true });
    window.addEventListener('resize', function () { if (pop.style.display !== 'none') place(); });
    return { el: wrap, input: input, count: count, open: open, close: close, sync: sync, fit: fit };
};
// 🌐 [2026-11-30] 언어를 바꾸면 헤더 🔍 의 '검색' 글자도 바꾼다(위젯은 한 번 만들어 두고 다시 쓰므로 만들 때 언어로 굳는다).
//    글자 폭이 달라지니(검색 ↔ Search) 자리 판정(fit)도 다시 한다.
(function () {
    var orig = window._applyLang;
    if (typeof orig !== 'function' || orig._hdrFindWrapped) return;
    var wrapped = function () {
        var r = orig.apply(this, arguments);
        try {
            var en = window._currentLang === 'en';
            document.querySelectorAll('.hdr-find-lab').forEach(function (s) { s.textContent = en ? 'Search' : '검색'; });
            document.querySelectorAll('.hdr-find').forEach(function (w) { if (w._hdrFit) w._hdrFit(true); });
        } catch (e) { /* 글자 바꾸기 실패가 언어 전환을 막지 않게 */ }
        return r;
    };
    wrapped._hdrFindWrapped = true;
    window._applyLang = wrapped;
})();
/** 헤더 안 붙일 자리 — `.btn-group`(오른쪽 끝 버튼 묶음) 바로 앞, 없으면 끝.
 *  📐 [2026-11-30 "정렬 위치 통일"] 🔍 검색은 어느 페이지든 **오른쪽 버튼 묶음의 맨 앞**이다 —
 *  `.btn-group` 바로 앞에 붙으면 그 묶음이 갖던 margin-left:auto 를 🔍 가 넘겨받는다(styles.css `.hdr-find:has(+ .btn-group)`). */
window._hdrFindMount = function (hdr, el, before) {
    if (!hdr) return false;
    var anchor = before || hdr.querySelector(':scope > .btn-group');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(el, anchor); else hdr.appendChild(el);
    // 🌐 헤더를 다시 그리는 페이지(Document)는 들고 있던 위젯을 **다시 붙인다** — 떨어져 있던 사이 언어가 바뀌었을 수 있다
    var lab = el.querySelector && el.querySelector('.hdr-find-lab');
    if (lab) lab.textContent = (window._currentLang === 'en') ? 'Search' : '검색';
    if (el._hdrFit) setTimeout(function () { el._hdrFit(true); }, 0);
    return true;
};

// ─────────────────────────────────────────────────────────────────────────────
// 🔍 [2026-11-24 사용자 요청] 페이지 안 찾기 — Summary · Document (양식 페이지 공용)
//    다른 페이지와 **같은 규칙**(js/04a `_searchTokens`/`_searchMatchAll`/`_searchMatchAny`: 낱말 AND·공백/기호 무시).
//    양식(입력칸·작은 표가 섞인 페이지)이라 행을 숨기지 않고 "페이지 안 찾기"로 한다 — 걸린 칸을 강조하고
//    ▲▼/Enter 로 하나씩 옮겨 가며 그 자리로 스크롤한다.
//    ⚠️ 아무것도 숨기지 않는다(저장이 입력칸을 읽으므로 화면 모양을 바꾸지 않는 게 가장 안전하다).
//    묶음 단위: 표 안이면 **행(tr)** — 낱말이 그 행의 서로 다른 칸에 있어도 걸린다(다른 페이지와 같다).
//    Summary 멤버 칸은 역할·이름·이메일 세 칸이 한 줄이라 그 셋을 한 묶음으로 본다. 그 밖은 칸 하나.
//    접혀서 안 보이는 칸은 세지 않는다(옮겨 가도 보여 줄 수 없다). 다시 그려지면 감시기로 다시 건다.
//    페이지마다 다른 건 `PAGE_FIND_TARGETS`(데이터) 한 곳뿐 — 같은 꼴 페이지가 늘면 한 줄.
// ─────────────────────────────────────────────────────────────────────────────
window.PAGE_FIND_TARGETS = [
    { key: 'sum', rootId: 'tab-summary', skip: ['.concept-header-box', '#sum-history-box'], dates: true,
      ko: '🔍 Summary 에서 찾기', en: '🔍 Find in Summary' },
    { key: 'doc', rootId: 'doc-page-body', headerId: 'doc-header-tools', skip: [], dates: true,
      ko: '🔍 문서에서 찾기', en: '🔍 Find in document' }
];
(function () {
    var _en = function () { return window._currentLang === 'en'; };
    window._pageFind = window._pageFind || {};

    function fieldText(el) {
        var tag = el.tagName;
        if (tag === 'SELECT') { var o = el.options && el.options[el.selectedIndex]; return o ? o.text : ''; }
        if (tag === 'INPUT' || tag === 'TEXTAREA') return el.value || '';
        return el.textContent || '';
    }
    function shown(el) { return typeof el.getClientRects !== 'function' || el.getClientRects().length > 0; }
    // 찾을 칸 모으기 — 입력칸 + 입력칸이 없는 글 칸(표 칸·라벨·소제목). 헤더·변경 이력·찾기칸 자신은 뺀다.
    function collect(cfg, r) {
        var out = [];
        var skip = function (el) {
            if (el.closest('#' + cfg.key + '-search-bar')) return true;
            for (var i = 0; i < cfg.skip.length; i++) if (el.closest(cfg.skip[i])) return true;
            return !shown(el);
        };
        r.querySelectorAll('input, textarea, select').forEach(function (el) {
            var ty = String(el.type || '').toLowerCase();
            if (ty === 'hidden' || ty === 'checkbox' || ty === 'radio' || ty === 'button' || ty === 'file' || ty === 'password') return;
            if (skip(el)) return;
            out.push(el);
        });
        r.querySelectorAll('td, th, label, h3').forEach(function (el) {
            if (el.querySelector('input, textarea, select, td, th')) return;
            if (!String(el.textContent || '').trim()) return;
            if (skip(el)) return;
            out.push(el);
        });
        return out;
    }
    // 묶음 열쇠 — 표 행이면 그 tr, 멤버 줄이면 역할 칸(mem-label), 그 밖은 칸 자신
    function groupKeyOf(el) {
        var tr = el.closest('tr');
        if (tr) return tr;
        if (el.tagName === 'INPUT' && el.parentNode && el.parentNode.classList && el.parentNode.classList.contains('concept-grid')) {
            var p = el;
            for (var k = 0; k < 3 && p; k++) {
                if (p.classList && p.classList.contains('mem-label')) return p;
                p = p.previousElementSibling;
            }
        }
        return el;
    }

    window._pageFindInstall = function (cfg) {
        var st = window._pageFind[cfg.key] = window._pageFind[cfg.key] || { term: '', groups: [], cur: -1 };
        var root = function () { return document.getElementById(cfg.rootId); };
        var countEl = function () { return document.getElementById(cfg.key + '-search-count'); };
        function clear() {
            var r = root(); if (!r) return;
            r.querySelectorAll('.search-hit, .search-cur').forEach(function (el) { el.classList.remove('search-hit', 'search-cur'); });
        }
        function setCount() {
            var c = countEl(); if (!c) return;
            if (!String(st.term || '').trim()) { c.textContent = ''; return; }
            c.textContent = st.groups.length ? ((st.cur + 1) + ' / ' + st.groups.length) : (_en() ? 'No match' : '없음');
        }
        function focusCur(scroll) {
            var r = root(); if (!r) return;
            r.querySelectorAll('.search-cur').forEach(function (el) { el.classList.remove('search-cur'); });
            var g = st.groups[st.cur];
            if (!g) { setCount(); return; }
            g.hits.forEach(function (el) { el.classList.add('search-cur'); });
            if (scroll && g.hits[0] && g.hits[0].scrollIntoView) g.hits[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
            setCount();
        }
        st.apply = function (opts) {
            opts = opts || {};
            clear();
            var toks = window._searchTokens ? window._searchTokens(st.term) : [];
            st.groups = [];
            var r = root();
            if (!toks.length || !r) { st.cur = -1; setCount(); return; }
            var map = new Map(), order = [];
            collect(cfg, r).forEach(function (el) {
                var key = groupKeyOf(el);
                if (!map.has(key)) { map.set(key, []); order.push(key); }
                map.get(key).push(el);
            });
            order.forEach(function (key) {
                var els = map.get(key);
                if (!window._searchMatchAll(els.map(fieldText).join(' \u0001 '), toks)) return;
                var hits = els.filter(function (el) { return window._searchMatchAny(fieldText(el), toks); });
                if (!hits.length) return;
                hits.forEach(function (el) { el.classList.add('search-hit'); });
                st.groups.push({ hits: hits });
            });
            if (opts.keepCur && st.cur >= 0 && st.cur < st.groups.length) focusCur(false);
            else { st.cur = st.groups.length ? 0 : -1; focusCur(!opts.noScroll); }
        };
        st.step = function (d) {
            if (!st.groups.length) return;
            st.cur = (st.cur + d + st.groups.length) % st.groups.length;
            focusCur(true);
        };

        // 찾기칸 — 헤더의 🔍 버튼(`_hdrFindWidget`, 위). 칸은 그 버튼 아래 작은 상자에 뜬다.
        if (document.getElementById(cfg.key + '-search-input')) return st;
        var r0 = root(); if (!r0) return st;
        var hdr = cfg.headerId ? document.getElementById(cfg.headerId) : r0.querySelector('.concept-header-box');
        if (!hdr) return st;
        var w = window._hdrFindWidget({ id: cfg.key + '-search-bar', inputId: cfg.key + '-search-input', countId: cfg.key + '-search-count',
            nav: { prevId: cfg.key + '-search-prev', nextId: cfg.key + '-search-next' }, ko: cfg.ko, en: cfg.en, dates: !!cfg.dates,
            inputTitle: _en() ? 'Several words OK — Enter/▼ next, Shift+Enter/▲ previous' : '여러 낱말 가능 — Enter·▼ 다음, Shift+Enter·▲ 이전' });
        window._hdrFindMount(hdr, w.el);
        // Document 처럼 헤더 도구줄을 통째로 다시 그리는 페이지 — 위젯이 빠지면 다시 꽂는다(같은 요소라 상태 유지)
        if (cfg.headerId && window.MutationObserver) {
            new MutationObserver(function () {
                if (!hdr.contains(w.el)) window._hdrFindMount(hdr, w.el);
            }).observe(hdr, { childList: true });
        }
        var inp = w.input;
        var t = null;
        inp.oninput = function () { clearTimeout(t); t = setTimeout(function () { st.term = inp.value; st.apply(); }, 200); };
        inp.onkeydown = function (e) {
            if (e.key === 'Enter') { e.preventDefault(); st.step(e.shiftKey ? -1 : 1); }
            else if (e.key === 'Escape' && inp.value) { inp.value = ''; st.term = ''; st.apply(); }
        };
        document.getElementById(cfg.key + '-search-prev').onclick = function () { st.step(-1); };
        document.getElementById(cfg.key + '-search-next').onclick = function () { st.step(1); };
        // 다시 그려지는 부분이 바뀌면 다시 건다(스크롤은 하지 않고 지금 위치 유지)
        if (window.MutationObserver) {
            var pending = false;
            new MutationObserver(function () {
                if (pending || !String(st.term || '').trim()) return;
                pending = true;
                setTimeout(function () { pending = false; st.apply({ keepCur: true, noScroll: true }); }, 50);
            }).observe(r0, { childList: true, subtree: true });
        }
        return st;
    };

    function boot() {
        window.PAGE_FIND_TARGETS.forEach(function (cfg) { window._pageFindInstall(cfg); });
        // 옛 이름(Summary 전용이던 때) — 밖에서 부르는 곳이 있어도 그대로 듣게
        var s = window._pageFind.sum;
        if (s) { window._sumSearch = s; window._sumSearchApply = s.apply; window._sumSearchStep = s.step; }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
