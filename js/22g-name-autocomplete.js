// [분리됨] 원본: js/22-tabs-summary-mctable.js 의 6325~7079행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 이름 자동완성 — Address Book 기반
// =========================================================
// 🪪 이름 자동완성 — Address Book 기반, 부서/직함 표시 드롭다운
// =========================================================
function addrShowSuggestions(inputEl, query, emailEl, isMulti, onPick) {
    const dd = document.getElementById('addr-autocomplete-dropdown');
    if (!dd) return;
    dd._onPick = onPick || null;
    if (!query) { dd.style.display = 'none'; return; }
    const list = (window.tabData.addressBook || []).filter(function(p) {
        return p.name && p.name.indexOf(query) !== -1;
    }).slice(0, 8);
    if (!list.length) { dd.style.display = 'none'; return; }

    // 💡 [2026-08-27 신규] 키보드(↑/↓/Enter)로도 고를 수 있도록, 지금 목록/입력칸/현재 선택 위치를
    // dd 자신에 기록해둔다 — addrHandleAutocompleteKeydown이 이 상태만 보고 동작하므로, 마우스로
    // 열었든 어떤 자동완성 필드에서 열었든 동일하게 처리된다(입력필드마다 로직을 따로 안 둬도 됨).
    dd._list = list;
    dd._inputEl = inputEl;
    dd._emailEl = emailEl;
    dd._isMulti = isMulti;
    dd._activeIndex = 0;

    const rect = inputEl.getBoundingClientRect();
    dd.style.left  = (rect.left + window.scrollX) + 'px';
    dd.style.top   = (rect.bottom + window.scrollY + 2) + 'px';
    dd.style.width = Math.max(rect.width, 220) + 'px';
    dd.innerHTML = list.map(function(p, i) {
        return '<div class="addr-ac-item" data-i="' + i + '" style="padding:6px 10px; cursor:pointer; font-size:12.5px; border-bottom:1px solid #f0f0f0;">'
            + '<b>' + escapeHtml(p.name) + '</b> <span style="color:#888;">' + escapeHtml(p.dept || '') + (p.title ? (' · ' + escapeHtml(p.title)) : '') + '</span></div>';
    }).join('');
    Array.from(dd.querySelectorAll('.addr-ac-item')).forEach(function(el, i) {
        el.addEventListener('mousedown', function(ev) {
            ev.preventDefault(); // input blur보다 먼저 처리되도록
            addrApplyPick(inputEl, emailEl, isMulti, list[i]);
            if (dd._onPick) dd._onPick(list[i]);
            dd.style.display = 'none';
        });
        // 마우스로 올리면 그 항목이 곧 "현재 선택"이 되게(↑/↓로 움직인 것과 동일한 하이라이트 로직 재사용)
        el.addEventListener('mouseover', function() { addrSetActiveSuggestion(dd, i); });
    });
    dd.style.display = 'block';
    addrSetActiveSuggestion(dd, 0); // 기본은 맨 위 항목 하이라이트 — 바로 Enter만 눌러도 선택되게
}

// 💡 현재 하이라이트된 자동완성 항목을 옮기고 시각적으로 표시. 화살표 키/마우스 오버 둘 다 이걸 공유한다.
function addrSetActiveSuggestion(dd, idx) {
    const items = dd.querySelectorAll('.addr-ac-item');
    if (!items.length) return;
    dd._activeIndex = ((idx % items.length) + items.length) % items.length;
    items.forEach(function(el, i) { el.style.background = (i === dd._activeIndex) ? '#f0f6ff' : '#fff'; });
    const activeEl = items[dd._activeIndex];
    if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: 'nearest' });
}

// 💡 [2026-08-27 신규] 이름 자동완성 입력칸 공통 키보드 처리 — ↓/↑로 후보 이동, Enter로 확정(마우스
// 클릭 없이도 등록됨), Esc로 닫기. attachAddressAutocomplete와 멤버-3 위임 핸들러 양쪽에서 재사용한다.
function addrHandleAutocompleteKeydown(e) {
    const dd = document.getElementById('addr-autocomplete-dropdown');
    if (!dd || dd.style.display === 'none' || !dd._list || !dd._list.length) return;
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        addrSetActiveSuggestion(dd, dd._activeIndex + 1);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        addrSetActiveSuggestion(dd, dd._activeIndex - 1);
    } else if (e.key === 'Enter') {
        e.preventDefault();
        const person = dd._list[dd._activeIndex] || dd._list[0];
        addrApplyPick(dd._inputEl, dd._emailEl, dd._isMulti, person);
        if (dd._onPick) dd._onPick(person);
        dd.style.display = 'none';
    } else if (e.key === 'Escape') {
        dd.style.display = 'none';
    }
}

function addrApplyPick(inputEl, emailEl, isMulti, person) {
    if (isMulti) {
        const parts = inputEl.value.split(',');
        parts[parts.length - 1] = person.name;
        inputEl.value = parts.map(function(s) { return s.trim(); }).filter(Boolean).join(',');
        if (emailEl && person.email) {
            const existing = (emailEl.value || '').split(',').map(function(s) { return s.trim(); }).filter(Boolean);
            if (existing.indexOf(person.email) === -1) existing.push(person.email);
            emailEl.value = existing.join(',');
        }
    } else {
        inputEl.value = person.name;
        if (emailEl && person.email) emailEl.value = person.email;
    }
    if (window.collectTabData) window.collectTabData();
}

// isMulti=true 이면 "조익현,조재준"처럼 콤마로 여러 명 입력 가능한 칸으로 취급(마지막 이름만 매칭/치환)
window.attachAddressAutocomplete = function(inputEl, emailEl, isMulti, onPick) {
    if (!inputEl) return;
    inputEl.addEventListener('input', function() {
        const val = inputEl.value;
        const query = isMulti ? val.split(',').pop().trim() : val.trim();
        addrShowSuggestions(inputEl, query, emailEl, !!isMulti, onPick);
    });
    // 💡 [2026-08-27 신규] 마우스 클릭 없이 ↓/↑로 후보를 고르고 Enter로 등록 — 이름 자동완성이 붙는
    // 모든 필드(멤버-1/2, 메일 수신인, 알람 참조인 등)가 attachAddressAutocomplete 하나를 거치므로 공통 적용됨.
    inputEl.addEventListener('keydown', addrHandleAutocompleteKeydown);
    inputEl.addEventListener('blur', function() {
        setTimeout(function() {
            const dd = document.getElementById('addr-autocomplete-dropdown');
            if (dd) dd.style.display = 'none';
        }, 150);
    });
};

// 🪪 멤버-1/2 (고정 10칸) — 콤마로 여러 명 입력 가능하므로 isMulti=true
// 🏢 sum-pm은 주소록에서 이름 선택 시 dept → projectMeta.팀 자동 감지
[['sum-pm','sum-pm-email'], ['sum-mech','sum-mech-email'], ['sum-hw','sum-hw-email'],
 ['sum-fw','sum-fw-email'], ['sum-module','sum-module-email'],
 ['sum-tsp','sum-tsp-email'], ['sum-lcm','sum-lcm-email'], ['sum-slimming','sum-slimming-email'],
 ['sum-cutting','sum-cutting-email'], ['sum-tooling','sum-tooling-email']
].forEach(function(pair) {
    const nameEl  = document.getElementById(pair[0]);
    const emailEl = document.getElementById(pair[1]);
    if (!nameEl) return;
    // sum-pm 자동완성 선택 시 주소록 dept를 팀으로 자동 채우기
    const onPick = (pair[0] === 'sum-pm') ? function(person) {
        if (person && person.dept) {
            window.projectMeta = window.projectMeta || {};
            window.projectMeta.팀 = person.dept;
        }
    } : null;
    window.attachAddressAutocomplete(nameEl, emailEl, true, onPick);
});

// 🏢 sum-pm에 직접 타이핑 후 포커스 이동 시에도 주소록 dept로 팀 자동 감지
(function() {
    const pmEl = document.getElementById('sum-pm');
    if (!pmEl) return;
    pmEl.addEventListener('blur', function() {
        const firstName = (pmEl.value || '').split(',')[0].trim();
        if (!firstName) return;
        const person = window._addrFindByName ? window._addrFindByName(firstName) : null;
        if (person && person.dept) {
            window.projectMeta = window.projectMeta || {};
            window.projectMeta.팀 = person.dept;
        }
    });
})();

// 🪪 멤버-3 (자유 추가, 2열 구조 — 두 컬럼 각각에 이벤트 위임 연결)
(function() {
    function bindMember3Autocomplete(id) {
        const wrap = document.getElementById(id);
        if (!wrap) return;
        wrap.addEventListener('input', function(e) {
            if (!e.target.matches('[data-field="name"]')) return;
            const idx = e.target.dataset.idx;
            const emailEl = wrap.querySelector('[data-idx="' + idx + '"][data-field="email"]');
            addrShowSuggestions(e.target, e.target.value.trim(), emailEl, false);
        });
        // 💡 [2026-08-27 신규] 멤버-3(자유 추가) 이름칸도 ↓/↑/Enter로 마우스 없이 고를 수 있게(공용 핸들러 재사용)
        wrap.addEventListener('keydown', function(e) {
            if (!e.target.matches('[data-field="name"]')) return;
            addrHandleAutocompleteKeydown(e);
        });
        wrap.addEventListener('focusout', function(e) {
            if (!e.target.matches('[data-field="name"]')) return;
            setTimeout(function() {
                const dd = document.getElementById('addr-autocomplete-dropdown');
                if (dd) dd.style.display = 'none';
            }, 150);
        });
    }
    bindMember3Autocomplete('sum-member3-col-a');
    bindMember3Autocomplete('sum-member3-col-b');
})();

// 💡 [2026-09-03] 3-State 순환: DV('') → EOL('완료') → MP(EC)('MP(EC)') → DV
//    기존 DV↔EOL 근육기억 보존(첫 클릭은 항상 완료 처리), MP(EC)는 세 번째 상태.
//    change 이벤트를 수동으로 쏴서 dirty-tracking이 그대로 잡게 한다.
window._toggleProjectStatus = function() {
    const sel = document.getElementById('sum-project-status');
    if (!sel) return;
    if (sel.value === '') { sel.value = '완료'; }           // DV → EOL
    else if (sel.value === '완료') { sel.value = 'MP(EC)'; } // EOL → MP(EC)
    else {
        // 💡 [2026-10-21 신규] MP(EC)(임시) → DV(정식)는 "승격"이다 — KTK PN·담당자·PROTO Start를
        //    요구하는 지점을 신규 등록에서 여기로 옮겼으므로(js/04k validateRequiredProjectInfo 주석),
        //    비어 있으면 지금 알려준다. 예전엔 등록 때 막아서 "RFQ 단계 프로젝트를 아예 못 만드는"
        //    문제가 됐고, 지금 안 알리면 반대로 "DV로 바꾼 뒤 저장이 조용히 막히는" 문제가 된다.
        //    ⚠️ 하드 차단이 아니라 확인(confirm)인 이유: 상태 순환이 DV→EOL→MP(EC)→DV라서 여기서
        //    막아버리면 MP(EC) 프로젝트가 EOL에 영영 도달하지 못한다(폐기된 임시 건을 닫을 방법이 없어짐).
        const _miss = window._dvRequiredMissing ? window._dvRequiredMissing() : [];
        if (_miss.length) {
            const _en = window._currentLang === 'en';
            const _ok = confirm(_en
                ? 'Promoting to DV requires these, and they are still empty:\n\n· ' + _miss.join('\n· ')
                  + '\n\nSwitch to DV anyway? Saving will be blocked until they are filled in.'
                : 'DV(정식)로 승격하려면 아래 항목이 필요한데 아직 비어 있습니다:\n\n· ' + _miss.join('\n· ')
                  + '\n\n그래도 DV로 바꿀까요? 채우기 전까지는 저장이 막힙니다.');
            if (!_ok) return; // MP(EC) 유지
        }
        sel.value = '';                                      // MP(EC) → DV
    }
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    // 💡 상태가 바뀌면 필수 기준도 바뀐다 — 빨간 하이라이트를 즉시 다시 계산
    if (window._checkAllRequiredFields) window._checkAllRequiredFields();
};

// ─── 프로젝트 정보 다중 모델 카드 ──────────────────────────────────────────
window._renderModelCardHtml = function(model, idx) {
    var uid = escapeHtml(model.unitId || '');
    var label = '모델 #' + (idx + 1);
    var canDelete = idx > 0;

    // 제품군 선택 — 후보는 이 프로젝트의 제품구분자 목록(getMcUnits). 다른 카드가 쓰는 건 비활성.
    var _mEn = window._currentLang === 'en';
    var _units = (window.getMcUnits ? window.getMcUnits() : []) || [];
    var _usedByOthers = {};
    ((window.tabData && window.tabData.projectModels) || []).forEach(function(m, i) {
        if (i !== idx && m.unitId) _usedByOthers[m.unitId] = true;
    });
    var _opt = '<option value=""' + (model.unitId ? '' : ' selected') + '>'
        + (_mEn ? '(pick family)' : '(제품군 선택)') + '</option>';
    _units.forEach(function(u) {
        var used = !!_usedByOthers[u];
        _opt += '<option value="' + escapeHtml(u) + '"' + (u === model.unitId ? ' selected' : '')
            + (used ? ' disabled' : '') + '>' + escapeHtml(u) + (used ? (_mEn ? ' (in use)' : ' (사용중)') : '') + '</option>';
    });
    // 목록에 없는 값(엑셀에서만 들어온 경우 등)도 사라지지 않게 유지
    if (model.unitId && _units.indexOf(model.unitId) === -1) {
        _opt += '<option value="' + uid + '" selected>' + uid + '</option>';
    }
    _opt += '<option value="__new__">' + (_mEn ? '+ New family…' : '＋ 새 제품군…') + '</option>';
    var _unitSel = '<select onchange="window.setProjectModelUnit(' + idx + ', this.value)" '
        + 'title="' + (_mEn ? 'Pick the product family for this model' : '이 모델의 제품군을 고릅니다') + '" '
        + 'style="font-size:12px; font-weight:bold; color:#00707d; background:#fff; border:1px solid #cfe3e5; '
        + 'border-radius:4px; padding:2px 6px; height:22px; box-sizing:border-box; cursor:pointer;">'
        + _opt + '</select>';
    var ktkVal = escapeHtml(model.KTKPN && model.KTK모델명 ? model.KTKPN + '_' + model.KTK모델명 : (model.KTKPN || model.KTK모델명 || ''));
    // 💡 [2026-10-15] 헤더 높이 통일 — 예전엔 "(기본)"은 맨텍스트, 삭제는 테두리+패딩 버튼이라
    //    모델 #1 헤더만 6px 낮았다. 둘 다 같은 알약(pill) 박스 규격(_SUM_CARD_HDR_PILL)으로 맞추고,
    //    헤더 자체도 min-height 고정(_SUM_CARD_HDR_STYLE) — 모델별 주요자재 카드 헤더와 같은 규격.
    var _pill = window._SUM_CARD_HDR_PILL || 'font-size:11px; padding:0 10px; height:22px; line-height:20px; box-sizing:border-box; border-radius:10px; white-space:nowrap;';
    var _delBtn = canDelete
        ? '<button type="button" onclick="window.removeProjectModel(' + idx + ')" '
          + 'style="' + _pill + ' border:1px solid #f0b8b8; background:#fdecec; cursor:pointer; color:#c92a2a;" '
          + 'onmouseover="this.style.background=\'#f8d4d4\';this.style.borderColor=\'#e59a9a\';" '
          + 'onmouseout="this.style.background=\'#fdecec\';this.style.borderColor=\'#f0b8b8\';">✕ 삭제</button>'
        : '<span style="' + _pill + ' border:1px solid transparent; color:#aaa;">(기본)</span>';
    // 🔀 [2026-10-15] 모델 순서 바꾸기 — 예전엔 push 순서로 고정돼 바꿀 방법이 아예 없었다.
    //    맨 위(index 0)가 "기본" 모델이자 새 모델 추가 시 주요자재를 복사해 오는 기준이라 순서가 의미를 가진다.
    var _tt = window._t || function(ko) { return ko; };
    var _navBtn = function(dir, disabled, tip) {
        return '<button type="button"' + (disabled ? ' disabled' : ' onclick="window.moveProjectModel(' + idx + ',' + dir + ')"')
            + ' title="' + tip + '"'
            // 🚫 [2026-11-24 "비활성 버튼 통일"] 비활성 모양은 styles.css 전역 규칙(button:disabled — 흐림 0.5·금지 커서)에 맡긴다 —
            //    여기서 회색까지 칠하면 두 번 흐려져 안 보인다.
            + ' style="' + _pill + ' border:1px solid #cfe3e5; background:#fff; color:#00707d; cursor:pointer; padding:0 7px;"'
            + (disabled ? '' : ' onmouseover="this.style.background=\'#e0f5f7\';" onmouseout="this.style.background=\'#fff\';"')
            + '>' + (dir < 0 ? '▲' : '▼') + '</button>';
    };
    var _total = ((window.tabData && window.tabData.projectModels) || []).length;
    var _moveBtns = '<span style="margin-left:auto; display:flex; gap:3px;">'
        + _navBtn(-1, idx === 0, _tt('위로 올리기 (맨 위가 기본 모델)', 'Move up (the top one is the default model)'))
        + _navBtn(1, idx >= _total - 1, _tt('아래로 내리기', 'Move down'))
        + '</span>';
    var _lbl = '<label style="font-size:12.5px; color:#666; border:1px solid #cfe3e5; border-radius:6px; padding:6px 8px; background:#fff; white-space:nowrap;">';
    var _hdr = window._SUM_CARD_HDR_STYLE || 'display:flex; align-items:center; gap:8px; padding:5px 12px; min-height:32px; box-sizing:border-box; background:#e0f5f7; border-bottom:1px solid #cfe3e5;';
    return '<div class="sum-model-card" data-unit-id="' + uid + '" style="border:1px solid #cfe3e5; border-radius:6px; background:#fff; overflow:hidden;">' +
        '<div style="' + _hdr + '">' +
            '<span style="font-size:12px; font-weight:bold; color:#00707d;">' + label + '</span>' +
            _unitSel +
            _moveBtns + _delBtn +
        '</div>' +
        '<div class="concept-grid" style="grid-template-columns:140px 1fr 140px 1fr 140px 1fr; padding:10px 12px;">' +
            // 🔀 [2026-11-18 사용자 요청] "프로젝트 코드·프로젝트 명칭은 pair로 같이 다녀야
            // 함" + "고객 모델명과 pair로 쓸 고객 모델내역을 신설" — 6열(3쌍)로 짝을 맞춘다:
            // 1행 [고객모델명|프로젝트코드|KTK PN_모델명], 2행 [고객모델내역|프로젝트명칭|(JIRA
            // 코드, js/70이 끝에 덧붙임)]. js/70-jira-tab.js의 _renderModelCardHtml 감싸기가
            // 이 HTML의 "맨 끝"에 JIRA 필드를 붙여 2행 3번째 칸을 채운다 — 이 함수가 끝나는
            // 순서를 바꾸면 그쪽 삽입 위치도 같이 바뀐다.
            _lbl + '고객 모델명</label>' +
            '<input type="text" class="u-input" data-model-field="고객모델명" placeholder="예: STELLAR32" value="' + escapeHtml(model.고객모델명 || '') + '">' +
            _lbl + '프로젝트 코드</label>' +
            '<input type="text" class="u-input" data-model-field="프로젝트코드" placeholder="예: G2608OB" value="' + escapeHtml(model.프로젝트코드 || '') + '">' +
            _lbl + 'KTK PN_모델명 <span style="color:#e03131;">*</span></label>' +
            // 🏭 [2026-11-24] KTK PN_모델명 칸 옆 SAP 찾기(js/28 `_sapPnFind`, 새 프로젝트 마법사와 같은 함수)
            '<div style="display:flex; gap:4px; min-width:0;">' +
            '<input type="text" class="u-input req-field" data-model-field="KTK" placeholder="예: 502574_MVD>KTS320DPS01" value="' + ktkVal + '" oninput="window._checkRequiredField(this)" style="flex:1; min-width:0;">' +
            '<button type="button" onclick="window._sapPnFind && window._sapPnFind(this.previousElementSibling, ((this.closest(\'.concept-grid\') || document).querySelector(\'[data-model-field=&quot;고객모델명&quot;]\') || {}).value)" title="이미 채번된 KTK PN 이 있으면 SAP 에서 찾아 넣습니다(6자리 코드 또는 모델명 일부)" class="ep-theme-hover-btn" style="flex-shrink:0; padding:0 8px; background:#e0f5f7; color:#00707d; border:1px solid #a3d9e0; border-radius:6px; font-size:12px; cursor:pointer;">🏭</button>' +
            '</div>' +
            _lbl + '고객 모델내역</label>' +
            '<input type="text" class="u-input" data-model-field="고객모델내역" placeholder="예: STELLAR 32 LOWER" value="' + escapeHtml(model.고객모델내역 || '') + '">' +
            _lbl + '프로젝트 명칭</label>' +
            '<input type="text" class="u-input" data-model-field="프로젝트명칭" placeholder="예: LNW>S32>LOWER" value="' + escapeHtml(model.프로젝트명칭 || '') + '">' +
        '</div>' +
    '</div>';
};

// 🧹 [2026-11-17 버그 수정] 모델 카드가 다른 제품군으로 재배정/삭제되어 그 제품군을 쓰는 카드가
//    하나도 안 남으면, getMcUnits()는 누적만 하고 빼지 않으므로 BOM·M.C Table·Customer SPEC·
//    Document의 제품구분자 목록(◀📦▶)에 "유령"으로 계속 남는다 — 신고: "summary 정보를 바꾸면
//    연동되는데 초기에 만든 MVD가 없어지지 않음"(모델 #1을 MVD에서 MVD(FHD)로 재배정했는데 다른
//    탭엔 옛 "MVD"가 그대로 남아 있었다). mcRemoveUnit과 같은 원칙으로 목록에서만 뺀다 — 저장된
//    데이터(mcRevisionsByUnit 등)는 그대로 둔다(같은 이름을 다시 추가하면 되살아난다).
// ⚠️ [같은 날 2차 수정] 처음엔 재배정/삭제하는 그 순간에만 돌게 짰더니, **이미 유령이 생겨버린
//    기존 프로젝트**(재배정은 지난 일이고 지금 열 땐 그냥 파일을 읽기만 함)는 재배정을 다시 한
//    번 더 하기 전엔 전혀 청소가 안 됐다 — 신고: "백·프론트 모두 재시작했는데 MVD 유령 그대로
//    남아있음"(당연한 결과였다, 재시작은 "다음 재배정부터 안 생기게"만 했을 뿐 과거 유령은
//    안 건드렸다). → 특정 유닛 하나만 보는 게 아니라, **renderProjectModels()가 돌 때마다**
//    "지금 모델 카드 중 아무도 안 쓰는 제품군"을 전부 쓸어낸다. renderProjectModels()는
//    populateTabData()가 프로젝트를 열 때마다 이미 부르므로, 사람이 아무것도 안 눌러도
//    **프로젝트를 다시 열기만 하면** 과거에 생긴 유령도 같이 청소된다.
window._mcPruneOrphanUnits = function() {
    if (!window.getMcUnits) return;
    var models = (window.tabData && window.tabData.projectModels) || [];
    var used = {};
    models.forEach(function(m) { if (m && m.unitId) used[m.unitId] = true; });
    var units = window.getMcUnits();
    // 🛑 [2026-12-09] 제품군을 고른 카드가 하나도 없으면 아무것도 빼지 않는다 — 실측 IVIEW VAVE(카드 제품군 빈칸,
    //    목록 PTD): 목록이 통째로 비어 "제품구분자를 정해주세요" 창이 열 때마다 떴다. "아무도 안 쓴다" 가 아니라
    //    "아직 안 골랐다" 다.
    if (!Object.keys(used).length) return;
    // 🔀 [2026-12-04 사용자 신고 "MVD TVD TPR 순서인데 다른 페이지 토글은 왜 다르게 순환되나"]
    //    mcUnits 는 제품구분자를 **처음 만든 순서**로 쌓여 있어서, Summary 모델 카드 순서(#1·#2·#3)와
    //    달랐다(실측 STELLAR32: 카드 MVD·TVD·TPR ↔ 목록 TPR·MVD·TVD). BOM·M.C·Customer SPEC·Document·JIRA
    //    의 모델 고르기가 전부 이 배열을 보므로, 여기서 **카드 순서대로** 다시 세운다(같은 배열을 제자리에서).
    //    카드 ▲▼ 로 순서를 바꾸면 renderProjectModels → 이 함수가 다시 돌아 따라간다.
    var order = [];
    models.forEach(function(m) { if (m && m.unitId && order.indexOf(m.unitId) === -1 && units.indexOf(m.unitId) !== -1) order.push(m.unitId); });
    var reordered = false;
    if (order.length) {
        var rest = units.filter(function(u) { return order.indexOf(u) === -1; });
        var next = order.concat(rest);
        if (next.join('\u0000') !== units.join('\u0000')) {
            units.splice.apply(units, [0, units.length].concat(next));
            reordered = true;
        }
    }
    var removed = [];
    for (var i = units.length - 1; i >= 0; i--) {
        if (!used[units[i]]) { removed.unshift(units[i]); units.splice(i, 1); }
    }
    if (!removed.length) {
        if (reordered && window.mcRenderUnitTabs) window.mcRenderUnitTabs();
        return;
    }
    if (window.mcActiveUnit && used[window.mcActiveUnit] !== true && removed.indexOf(window.mcActiveUnit) !== -1) {
        window.mcActiveUnit = '';
    }
    if (window.mcRenderUnitTabs) window.mcRenderUnitTabs();
    var _en2 = window._currentLang === 'en';
    if (window.showToast) window.showToast(
        _en2 ? 'Removed unused product families from the BOM/M.C Table/Customer SPEC/Document family list (data is kept; re-add the same name to see it again): ' + removed.join(', ')
             : '어떤 모델 카드도 안 쓰는 제품구분자를 BOM·M.C Table·Customer SPEC·Document 목록에서 뺐습니다(데이터는 남아있습니다 — 같은 이름으로 다시 추가하면 되살아납니다): ' + removed.join(', '), 'info', 7000);
};

// 🏷️ [2026-10-15] 모델 카드의 제품군(unitId)을 직접 고른다.
//    예전엔 addProjectModel이 "안 쓰인 첫 제품군"을 자동 배정하고 끝이라, 프로젝트마다
//    구성이 다른 경우(MVD+TPR / MVD+BTN 등)를 순서 바꾸기만으로는 표현할 수 없었다.
//    ⚠️ BOM(tabData.bomByUnit)·M.C Table(mcRevisionsByUnit)은 제품군 이름을 키로 쓰므로,
//    여기서 바꾸면 그 카드는 "그 제품군의 데이터"를 보게 된다(데이터 이사가 아니라 배정 변경).
//    이름 자체를 고치는 건 M.C Table의 제품구분자 관리(✏️)가 담당 — 역할이 다르다.
window.setProjectModelUnit = function(idx, val) {
    window._syncProjectModelsFromDom();
    if (window._syncMaterialsFromDom) window._syncMaterialsFromDom();
    const models = (window.tabData && window.tabData.projectModels) || [];
    if (!models[idx]) return;
    const _en = window._currentLang === 'en';

    if (val === '__new__') {
        const name = (prompt(_en ? 'Enter a new product family (e.g. MVD, TPR, BTN)'
                                 : '새 제품군 이름을 입력하세요 (예: MVD, TPR, BTN)') || '').trim();
        if (!name) { window.renderProjectModels(); return; }
        const units = window.getMcUnits ? window.getMcUnits() : [];
        if (units.indexOf(name) === -1) units.push(name);
        val = name;
    }
    // 같은 제품군을 두 카드가 쓰면 BOM·주요자재가 어느 카드 것인지 모호해진다 — 막는다.
    if (val && models.some(function(m, i) { return i !== idx && (m.unitId || '') === val; })) {
        if (window.showToast) window.showToast(
            _en ? '"' + val + '" is already used by another model.' : '"' + val + '"은(는) 다른 모델이 이미 쓰고 있습니다.', 'warning');
        window.renderProjectModels();
        return;
    }
    models[idx].unitId = val;
    window.renderProjectModels();
};

window.renderProjectModels = function() {
    var container = document.getElementById('sum-models-container');
    if (!container) return;
    window.tabData = window.tabData || {};
    window._mcPruneOrphanUnits(); // 이 함수가 돌 때마다(프로젝트를 열 때도 포함) 유령 제품구분자를 쓸어낸다
    var models = window.tabData.projectModels;
    if (!models || !models.length) {
        models = [{ unitId: '', 고객모델명: '', 고객모델내역: '', 프로젝트코드: '', 프로젝트명칭: '', KTKPN: '', KTK모델명: '' }];
        window.tabData.projectModels = models;
    }
    container.innerHTML = models.map(function(m, i) { return window._renderModelCardHtml(m, i); }).join('');
    // 모델 구성이 바뀌면 모델별 주요자재 카드도 같이 다시 그린다(모델 수와 1:1로 유지)
    if (window.renderMaterialModelsContainer) window.renderMaterialModelsContainer();
};

// 화면의 모델 카드에 **지금 입력돼 있는 값**을 projectModels로 거둬들인다.
// ⚠️ renderProjectModels()는 배열을 보고 카드를 다시 그리므로, 추가/삭제/순서변경 전에 이걸 먼저
//    부르지 않으면 아직 저장 전인 입력(고객모델명·KTK PN 등)이 통째로 날아간다.
//    materials 등 카드에 없는 필드는 같은 인덱스의 기존 객체에서 그대로 이어받는다.
window._syncProjectModelsFromDom = function() {
    const cards = document.querySelectorAll('.sum-model-card');
    if (!cards.length) return (window.tabData && window.tabData.projectModels) || [];
    window.tabData = window.tabData || {};
    const prev = window.tabData.projectModels || [];
    const out = [];
    cards.forEach(function(card, i) {
        const gf = function(f) { const el = card.querySelector('[data-model-field="' + f + '"]'); return el ? el.value.trim() : ''; };
        const ktkRaw = gf('KTK');
        const us = ktkRaw.indexOf('_');
        out.push(Object.assign({}, prev[i] || {}, {
            unitId: card.dataset.unitId || '',
            고객모델명: gf('고객모델명'),
            고객모델내역: gf('고객모델내역'),
            프로젝트코드: gf('프로젝트코드'),
            프로젝트명칭: gf('프로젝트명칭'),
            KTKPN: us === -1 ? ktkRaw : ktkRaw.slice(0, us),
            KTK모델명: us === -1 ? '' : ktkRaw.slice(us + 1)
        }));
    });
    window.tabData.projectModels = out;
    return out;
};

// 🔀 모델 순서 바꾸기(↑/↓). 맨 위가 "기본" 모델이므로 순서는 의미가 있다 —
//    pm.고객모델명 등 하위호환 단일값과 새 모델의 주요자재 복사 기준이 모두 0번을 본다.
window.moveProjectModel = function(idx, dir) {
    window._syncProjectModelsFromDom();              // 카드 입력값 먼저 확보
    if (window._syncMaterialsFromDom) window._syncMaterialsFromDom();  // 자재표 입력값도
    const models = (window.tabData && window.tabData.projectModels) || [];
    const to = idx + dir;
    if (to < 0 || to >= models.length) return;
    const tmp = models[idx]; models[idx] = models[to]; models[to] = tmp;
    // 주요자재 카드 접힘 상태는 인덱스 기준이라 같이 바꿔준다
    if (window._materialsCollapsed) {
        const a = window._materialsCollapsed[idx], b = window._materialsCollapsed[to];
        window._materialsCollapsed[idx] = b; window._materialsCollapsed[to] = a;
    }
    window.renderProjectModels();
};

window.addProjectModel = function() {
    window.tabData = window.tabData || {};
    if (!window.tabData.projectModels || !window.tabData.projectModels.length) {
        window.tabData.projectModels = [{ unitId: '', 고객모델명: '', 고객모델내역: '', 프로젝트코드: '', 프로젝트명칭: '', KTKPN: '', KTK모델명: '' }];
    }
    var units = window.getMcUnits ? window.getMcUnits() : [];
    var usedIds = window.tabData.projectModels.map(function(m) { return m.unitId; });
    var nextUnit = '';
    for (var i = 0; i < units.length; i++) { if (!usedIds.includes(units[i])) { nextUnit = units[i]; break; } }
    // 화면에 입력 중인 값을 먼저 거둬들인 뒤(안 그러면 재렌더 때 날아감), 새 모델은 모델 #1 자재를 복사해서 시작
    window._syncProjectModelsFromDom();
    if (window._syncMaterialsFromDom) window._syncMaterialsFromDom();
    var _base = (window.tabData.projectModels[0] || {}).materials || [];
    var _copied = _base.map(function(r) {
        return { category: r.category, ktkPn: r.ktkPn, description: r.description, cost: r.cost, useForAnalysis: !!r.useForAnalysis };
    });
    window.tabData.projectModels.push({ unitId: nextUnit, 고객모델명: '', 고객모델내역: '', 프로젝트코드: '', 프로젝트명칭: '', KTKPN: '', KTK모델명: '', materials: _copied });
    window.renderProjectModels();
};

window.removeProjectModel = function(idx) {
    if (!window.tabData || !window.tabData.projectModels || idx === 0) return;
    window._syncProjectModelsFromDom();
    if (window._syncMaterialsFromDom) window._syncMaterialsFromDom();
    window.tabData.projectModels.splice(idx, 1);
    // 접힘 상태도 같이 당겨서 번호가 밀리지 않게 한다
    if (window._materialsCollapsed) {
        var _next = {};
        Object.keys(window._materialsCollapsed).forEach(function(k) {
            var n = Number(k);
            if (n < idx) _next[n] = window._materialsCollapsed[k];
            else if (n > idx) _next[n - 1] = window._materialsCollapsed[k];
        });
        window._materialsCollapsed = _next;
    }
    window.renderProjectModels();
};

window.renameProjectModelUnit = function(oldId, newId) {
    if (!window.tabData || !window.tabData.projectModels) return;
    var m = window.tabData.projectModels.find(function(x) { return x.unitId === oldId; });
    if (m) { m.unitId = newId; window.renderProjectModels(); }
};

window.collectTabData = function() {
    window.tabData = window.tabData || { summary: {}, briefSpec: [], mcTable: [] };

    // Summary - 프로젝트 개요/배경/마일스톤
    const sd = window.tabData.summary || {};
    const getVal = function(id) { const el = document.getElementById(id); return el ? el.value : ''; };
    sd.purpose = getVal('sum-purpose');
    sd.volume = getVal('sum-volume');
    sd.mpDate = getVal('sum-mp-date');
    sd.background = getVal('sum-background');
    // 💡 [2026-08-30 신규] 개발기간(일)은 더 이상 직접 입력칸이 아니라 마일스톤(계획 Start~PRA) 날짜로부터
    // 자동 계산됨 — AI 컨텍스트/엑셀 내보내기 등 sd.devDays를 참조하는 기존 코드가 계속 동작하도록,
    // 여기서도 "일" 단위 값을 그대로 계산해 넣는다(표시 단위 토글과는 무관하게 항상 일수 기준).
    const _msPlanStart = document.querySelector('#sum-milestone-body [data-stage="기획Start"][data-field="date"]');
    const _msPlanEnd = document.querySelector('#sum-milestone-body [data-stage="PRA"][data-field="date"]');
    const _msPlanDays = window._sumDevDaysBetween ? window._sumDevDaysBetween(_msPlanStart && _msPlanStart.value, _msPlanEnd && _msPlanEnd.value) : null;
    sd.devDays = (_msPlanDays !== null && _msPlanDays !== undefined) ? _msPlanDays : '';
    const milestones = {};
    document.querySelectorAll('#sum-milestone-body input[data-stage], #sum-milestone-body-actual input[data-stage]').forEach(function(inp) {
        milestones[inp.dataset.stage] = milestones[inp.dataset.stage] || {};
        milestones[inp.dataset.stage][inp.dataset.field] = inp.value;
    });
    sd.milestones = milestones;
    window.tabData.summary = sd;

    // 프로젝트 단위 정보 → projectMeta
    window.projectMeta = window.projectMeta || {};
    const pm = window.projectMeta;
    const bind = function(id, key) { const el = document.getElementById(id); if (el) pm[key] = el.value; };
    bind('sum-customer', '고객사');
    // 다중 모델 카드 수집 (순서변경/추가/삭제와 같은 헬퍼를 쓴다 — materials 등 보존 포함)
    const _cardModels = window._syncProjectModelsFromDom();
    // 선택 1: 첫 번째 카드를 단일값 필드에 반영 (기존 downstream 코드 하위 호환)
    if (_cardModels.length > 0) {
        pm.고객모델명 = _cardModels[0].고객모델명;
        pm.고객모델내역 = _cardModels[0].고객모델내역;
        pm.프로젝트코드 = _cardModels[0].프로젝트코드;
        pm.프로젝트명 = _cardModels[0].프로젝트명칭;
        pm.KTKPN = _cardModels[0].KTKPN;
        pm.KTK모델명 = _cardModels[0].KTK모델명;
    }
    // 🆕 [2026-11-12, 사용자 제보] 모델이 여러 개인 프로젝트는 단일값 필드(모델 #1만)만으로는
    // 메일 매칭 AI가 "이 프로젝트가 맞다"는 근거(모델별 고객모델명·명칭 접미어)를 전혀 못 얻는다
    // (실측: "Stellar Topper" 메일 — 모델 #3(TOPPER, 1647180-13P50) 얘기인데 프로젝트 식별자가
    // 모델 #1(1641445-ALT1)뿐이라 근거 인용 검증에 실패해 자동배치가 보류됨). js/26 토픽 프로파일
    // 프롬프트가 이 pm.models를 읽어 각 모델의 식별자를 keywords에 포함하도록 지시한다 —
    // 헤드리스 재생성(_tpMaybeAutoRegen)도 ctx.projectMeta로 이 필드를 그대로 넘겨받는다.
    pm.models = _cardModels.map(function(m) {
        return { 고객모델명: m.고객모델명, 고객모델내역: m.고객모델내역, 프로젝트코드: m.프로젝트코드,
                 프로젝트명칭: m.프로젝트명칭, KTKPN: m.KTKPN, KTK모델명: m.KTK모델명 };
    });
    bind('sum-pm', '프로젝트담당자');
    bind('sum-project-status', '완료여부'); // 💡 값: "" = 진행중, "완료" = 완료
    bind('sum-mail-keywords', '메일키워드');
    bind('sum-mail-exclude', '메일제외키워드');   // 🚫 [2026-12-02] js/26 일괄 삭제 창에서도 채운다
    // 💡 팀(pm.팀)은 sum-pm blur/자동완성 선택 시 주소록 dept에서 자동 감지 — 수동 입력 없음
    bind('sum-mech', '기구담당자');
    bind('sum-hw', 'HW담당자');
    bind('sum-fw', 'FW담당자');
    bind('sum-tsp', 'TSP담당자');
    bind('sum-lcm', 'LCM담당자');
    bind('sum-slimming', 'Slimming담당자');
    bind('sum-cutting', 'Cutting담당자');
    bind('sum-module', 'Module담당자');
    bind('sum-tooling', 'Tooling담당자');
    bind('sum-pm-email', '프로젝트담당자이메일');
    bind('sum-mech-email', '기구담당자이메일');
    bind('sum-hw-email', 'HW담당자이메일');
    bind('sum-fw-email', 'FW담당자이메일');
    bind('sum-tsp-email', 'TSP담당자이메일');
    bind('sum-lcm-email', 'LCM담당자이메일');
    bind('sum-slimming-email', 'Slimming담당자이메일');
    bind('sum-cutting-email', 'Cutting담당자이메일');
    bind('sum-module-email', 'Module담당자이메일');
    bind('sum-tooling-email', 'Tooling담당자이메일');
    // 고객모델명을 기존 모델명/PN_모델명 필드와도 동기화 (weeklyReport 등 기존 로직 호환)
    if (pm.고객모델명) pm.모델명 = pm.고객모델명;
    if (pm.KTK모델명) pm.PN_모델명 = pm.KTK모델명;

    // 💡 멤버-1,2 담당업무 라벨(자유 수정 텍스트) 저장 — 내부 키는 고정, 화면 표시 텍스트만 별도 보관
    pm.memberLabels = pm.memberLabels || {};
    [['sum-pm-label','프로젝트담당자'],['sum-mech-label','기구담당자'],['sum-hw-label','HW담당자'],
     ['sum-fw-label','FW담당자'],['sum-module-label','Module담당자'],['sum-tsp-label','TSP담당자'],
     ['sum-lcm-label','LCM담당자'],['sum-slimming-label','Slimming담당자'],
     ['sum-cutting-label','Cutting담당자'],['sum-tooling-label','Tooling담당자']].forEach(function(pair) {
        const el = document.getElementById(pair[0]);
        if (el && el.value) pm.memberLabels[pair[1]] = el.value;
    });

    // 💡 프로젝트 멤버-3 (자유 추가 인원) 수집
    const member3Rows = [];
    const m3map = {};
    document.querySelectorAll('#sum-member3-col-a [data-idx], #sum-member3-col-b [data-idx]').forEach(function(el) {
        const idx = el.dataset.idx;
        m3map[idx] = m3map[idx] || {};
        m3map[idx][el.dataset.field] = el.value;
    });
    Object.keys(m3map).sort(function(a, b) { return a - b; }).forEach(function(k) {
        const r = m3map[k];
        const role = r.role || '', name = r.name || '', email = r.email || '';
        if (role || name || email) member3Rows.push({ role: role, name: name, email: email });
    });
    window.tabData.projectMembers3 = member3Rows;

    // 💡 주요 자재 목록 수집 — 모델마다 따로(projectModels[i].materials),
    //    projectMaterials에는 전 모델 합본이 들어간다(AI 매칭 신호 소비처 호환)
    if (window._syncMaterialsFromDom) window._syncMaterialsFromDom();

    // 🪪 Address Book도 함께 수집 (프로젝트 자체 JSON 저장용 스냅샷) — 이 프로젝트 자동저장 경로에서는
    //    공용 Drive 주소록까지는 밀어쓰지 않는다(skipDriveSync=true). 실제 편집은 onchange 핸들러에서 별도 동기화됨.
    if (window.collectAddressData) window.collectAddressData(true);

    // Brief SPEC / M.C Table
    window.tabData.briefSpec = _readRowsFromTbody('briefspec-body');
    const _curRev = window.tabData.mcActiveRevision || 'R1';
    window.tabData.mcRevisions = window.tabData.mcRevisions || {};
    window.tabData.mcRevisions[_curRev] = _readRowsFromTbody('mctable-body');
    window.tabData.mcTable = window.tabData.mcRevisions['R1'] || []; // 엑셀 저장 호환용 별칭

    return window.tabData;
};

// 🐛 [2026-10-15 버그수정] "적용 목적" 칸이 내용 2줄인데도 한 줄도 안 되게 잘려 보이던 문제.
//    원인: populateTabData()가 값을 넣고 높이를 다시 재는데, 그 시점에 Summary 탭이 숨겨져
//    있으면(마지막으로 보던 탭이 Gantt 등이면 그대로 복원됨) display:none이라 scrollHeight가
//    **0**으로 나와 height가 "0px"로 박힌다. 탭을 열어도 그 값이 남아 잘린 채로 보였다.
//    → 숨겨져 있을 땐 손대지 않고, Summary 탭이 실제로 보이는 시점에 다시 계산한다
//      (js/23-sidebar-tabs.js의 switchTab('summary') 훅에서 호출).
window._sumAutoGrowPurpose = function() {
    const ta = document.getElementById('sum-purpose');
    if (!ta || ta.offsetParent === null) return;   // 숨겨진 상태에서는 scrollHeight가 0이라 측정 불가
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
};

window.populateTabData = function() {
    const td = window.tabData || {};
    // 💡 R1~R5 리비전 데이터 구조 마이그레이션: 기존 mcTable은 R1으로 그대로 이전(기본값)
    td.mcRevisions = td.mcRevisions || {};
    // 💡 이 "구버전 mcTable에서 R1 복구" 로직은 기본 종류에만 해당됨.
    //    다른 종류(BTN/MAIN 등)를 보고 있을 때는 절대 기본 데이터를 끌어오면 안 됨.
    if (!window.mcActiveUnit && (!td.mcRevisions.R1 || !td.mcRevisions.R1.length) && td.mcTable && td.mcTable.length) {
        td.mcRevisions.R1 = td.mcTable;
    }
    td.mcActiveRevision = td.mcActiveRevision || 'R1';
    const sd = td.summary || {};
    const pm = window.projectMeta || {};
    const setVal = function(id, val) { const el = document.getElementById(id); if (el) el.value = val || ''; };
    
    // Summary 탭 데이터 매핑
    setVal('sum-customer', pm.고객사);
    // 다중 모델 카드 복원 (구버전 마이그레이션 포함)
    (function() {
        if (!td.projectModels || !td.projectModels.length) {
            var _firstUnit = (window.getMcUnits && window.getMcUnits().length) ? window.getMcUnits()[0] : '';
            td.projectModels = [{
                unitId: _firstUnit,
                고객모델명: pm.고객모델명 || pm.모델명 || '',
                고객모델내역: pm.고객모델내역 || '',
                프로젝트코드: pm.프로젝트코드 || '',
                프로젝트명칭: pm.프로젝트명 || '',
                KTKPN: pm.KTKPN || '',
                KTK모델명: pm.KTK모델명 || ''
            }];
        }
        if (window.renderProjectModels) window.renderProjectModels();
    })();
    setVal('sum-pm', pm.프로젝트담당자);
    setVal('sum-project-status', pm.완료여부);
    setVal('sum-mail-keywords', pm.메일키워드);
    setVal('sum-mail-exclude', pm.메일제외키워드);
    // pm.팀은 sum-pm 자동완성/blur 시 자동 감지 — UI 복원 불필요
    setVal('sum-mech', pm.기구담당자);
    setVal('sum-hw', pm.HW담당자);
    setVal('sum-fw', pm.FW담당자);
    setVal('sum-tsp', pm.TSP담당자);
    setVal('sum-lcm', pm.LCM담당자);
    setVal('sum-slimming', pm.Slimming담당자);
    setVal('sum-cutting', pm.Cutting담당자);
    setVal('sum-module', pm.Module담당자);
    setVal('sum-tooling', pm.Tooling담당자);
    setVal('sum-pm-email', pm.프로젝트담당자이메일);
    setVal('sum-mech-email', pm.기구담당자이메일);
    setVal('sum-hw-email', pm.HW담당자이메일);
    setVal('sum-fw-email', pm.FW담당자이메일);
    setVal('sum-tsp-email', pm.TSP담당자이메일);
    setVal('sum-lcm-email', pm.LCM담당자이메일);
    setVal('sum-slimming-email', pm.Slimming담당자이메일);
    setVal('sum-cutting-email', pm.Cutting담당자이메일);
    setVal('sum-module-email', pm.Module담당자이메일);
    setVal('sum-tooling-email', pm.Tooling담당자이메일);

    // 💡 [2026-08-24 버그 수정] 멤버-1,2 담당업무 라벨 복원 — "사용자가 바꾼 적 없으면 기본 텍스트
    //    그대로 유지"가 의도였는데, setVal이 무조건 el.value = val || ''로 덮어써서 저장된 라벨이
    //    없는 프로젝트(새 프로젝트/참조 엑셀 자동 가져오기 등 pm.memberLabels가 비어있는 경우)마다
    //    매번 빈칸으로 지워지고 있었다. 저장된 라벨이 있으면 그걸 쓰고, 없으면 공용 기본값
    //    (window.DEFAULT_MEMBER_LABELS)으로 복원한다 — 그냥 안 건드리고 두면(=이전에 활성화됐던
    //    다른 시트의 라벨이 DOM에 남아있으므로) 시트를 전환했을 때 엉뚱한 이전 프로젝트의 라벨이
    //    그대로 보이는 사고가 나므로, 반드시 "저장값 or 기본값" 둘 중 하나로 매번 명시적으로 채운다.
    const setLabelVal = function(id, val) { const el = document.getElementById(id); if (el) el.value = val || window.DEFAULT_MEMBER_LABELS[id] || ''; };
    const ml = pm.memberLabels || {};
    setLabelVal('sum-pm-label', ml.프로젝트담당자);
    // 🏷 [2026-11-19 사용자 요청 "기구 담당자 → M/E 담당자"] 저장 시 항상 el.value 를 그대로
    //    pm.memberLabels 에 적기 때문에(위 ①), 이미 저장된 프로젝트는 **옛 기본값 문자열**
    //    "기구 담당자"가 그대로 박혀 있다 — DEFAULT_MEMBER_LABELS 만 바꾸면 "저장값 있음"으로
    //    보여 안 바뀐다. 옛 기본값 그대로면 "사람이 고친 적 없다"로 보고 새 기본값을 보여준다
    //    (29개 기존 프로젝트를 다시 저장하지 않아도 전부 즉시 새 라벨로 보인다).
    setLabelVal('sum-mech-label', ml.기구담당자 === '기구 담당자' ? '' : ml.기구담당자);
    setLabelVal('sum-hw-label', ml.HW담당자);
    setLabelVal('sum-fw-label', ml.FW담당자);
    setLabelVal('sum-module-label', ml.Module담당자);
    setLabelVal('sum-tsp-label', ml.TSP담당자);
    setLabelVal('sum-lcm-label', ml.LCM담당자);
    setLabelVal('sum-slimming-label', ml.Slimming담당자);
    setLabelVal('sum-cutting-label', ml.Cutting담당자);
    setLabelVal('sum-tooling-label', ml.Tooling담당자);

    // 💡 프로젝트 멤버-3 렌더링 — 저장된 레퍼런스가 없으면(옛 프로젝트 등) 기본값으로 채움
    if (window.renderMember3Rows) {
        const m3 = (td.projectMembers3 && td.projectMembers3.length) ? td.projectMembers3
            : (window._cloneDefaultMember3Rows ? window._cloneDefaultMember3Rows() : []);
        window.renderMember3Rows(m3);
    }

    // 💡 주요 자재 목록 렌더링 — 모델별 카드(모델 #1만 펼침). 구버전 저장본(전역 목록 1개)은
    //    _ensureModelMaterials()가 모델 #1로 이관하고, 자재가 없는 추가 모델엔 모델 #1 값을 복사한다.
    window._materialsCollapsed = {}; // 프로젝트를 새로 열면 기본 접힘 상태로 리셋
    if (window.renderMaterialModelsContainer) window.renderMaterialModelsContainer();

    // 🧱 BOM 탭 — 저장된 모델별 BOM 스냅샷 복원(tabData.bomByUnit은 tabData 통째 저장에 자동 포함)
    if (window.bomFillLayoutOptions) window.bomFillLayoutOptions();
    if (window.bomRender) window.bomRender();

    // 🪪 Address Book — 프로젝트 파일 안의 값은 더 이상 쓰지 않고, 공용 저장소를 단일 소스로 사용
    //    (로컬 캐시로 즉시 렌더 → 백그라운드에서 Drive 최신본으로 갱신)
    window.tabData.addressBook = window.AddressBook.load();
    if (window.renderAddressTable) window.renderAddressTable();
    window.AddressBook.loadFromDrive().then(function(list) {
        if (list) {
            window.tabData.addressBook = list;
            if (window.renderAddressTable) window.renderAddressTable();
        }
    });
    // 💡 자동폐기 필터 규칙(제목 키워드/노리플라이 패턴/차단 도메인)도 팀 공용 Drive 최신본으로 병합 복원
    if (window.loadFilterRulesFromDrive) window.loadFilterRulesFromDrive();

    setVal('sum-purpose', sd.purpose);
    window._sumAutoGrowPurpose();
    setVal('sum-volume', sd.volume);
    setVal('sum-mp-date', sd.mpDate);
    setVal('sum-background', sd.background);

    document.querySelectorAll('#sum-milestone-body input[data-stage], #sum-milestone-body-actual input[data-stage]').forEach(function(inp) {
        const m = sd.milestones && sd.milestones[inp.dataset.stage];
        inp.value = (m && m[inp.dataset.field]) ? m[inp.dataset.field] : '';
    });
    // 💡 [2026-08-30 신규] 개발기간(일)은 더 이상 직접 입력이 아니라 위에서 막 채운 마일스톤 날짜로부터
    // 계산되므로, 날짜를 채운 직후 다시 계산해서 표에 반영한다.
    if (window.sumRecalcDevDays) window.sumRecalcDevDays();
    
    // 💡 Model A/B/C 헤더 커스텀 이름(예: MVD/TVD/TPR) 복원 — 행 유무와 무관하게 항상 적용
    if (window.bsApplyColLabels) window.bsApplyColLabels();

    // Brief SPEC 탭 렌더링
    if (td.briefSpec && td.briefSpec.length) {
        const tbody = document.getElementById('briefspec-body');
        if (tbody) {
            let bsZebraIdx = 0;
            const bsChunks = [];
            td.briefSpec.forEach(function(r) {
                const modelA = r.modelA !== undefined ? r.modelA : (r.desc || ''); // 구버전 desc 호환
                // 💡 MC Table과 동일하게: 값·Note가 모두 비어있으면 행 숨김 처리 (열은 제품구분자 1개뿐 — js/43)
                // 🙈 [2026-12-01 사용자 요청] 사람이 우클릭으로 '접으면 숨김' 표시한 행(`fold`)도 빈 행처럼 접으면 숨긴다 —
                //    SPEC 항목이 늘어도 평소 화면은 간단하게(Project list 열 우클릭 숨김과 같은 손버릇). 표시는 숨은 입력칸으로 저장.
                const isFold = String(r.fold || '') === '1';
                const isRowEmpty = (!modelA && !r.note) || isFold;
                const keepHidden = isRowEmpty && !(window._bmExpanded && window._bmExpanded.bs);
                const isVisible = !keepHidden;
                const zebraClass = isVisible ? (bsZebraIdx % 2 === 0 ? 'mc-zebra-a' : 'mc-zebra-b') : '';
                if (isVisible) bsZebraIdx++;
                const rowStyle = (zebraClass ? ' class="' + zebraClass + '"' : '') + (isRowEmpty ? (' style="' + (keepHidden ? 'display:none;' : '') + '" data-auto-hidden="1"') : '');
                bsChunks.push('<tr' + rowStyle + (isFold ? ' data-fold="1"' : '') + '><td class="bm-no"></td>'
                    + '<td><input type="text" data-field="type" value="' + _escTabVal(r.type) + '">'
                    + '<input type="hidden" data-field="fold" value="' + (isFold ? '1' : '') + '"></td>'
                    + '<td><input type="text" data-field="sub" value="' + _escTabVal(r.sub) + '"></td>'
                    + '<td><input type="text" class="u-input" data-field="modelA" value="' + _escTabVal(modelA) + '"></td>'
                    + '<td><input type="text" class="u-input" data-field="note" value="' + _escTabVal(r.note) + '"></td></tr>');
            });
            tbody.innerHTML = bsChunks.join('');
            // 🗂 [2026-12-01 사용자 요청 "주요부품처럼 구분"] 구역 제목 줄([Touch]·[Panel]…) — 화면 전용, 저장 안 됨(js/43)
            if (window._bsRenderSections) window._bsRenderSections();
            if (window.bmSetupAllRows) window.bmSetupAllRows('bs');
            if (window.bsRefreshColumnVisibility) window.bsRefreshColumnVisibility();
        }
    } else {
        // 💡 이 프로젝트에 Brief SPEC 데이터가 없으면, 이전 프로젝트 표 내용이 남지 않도록 비움
        //    → M.C Table과 동일하게, 아무 행도 없으면 우클릭할 대상이 없어 행 추가가 불가능하므로
        //    "첫 행 추가" 버튼을 보여준다 (BM_CONF의 'bs' 키, window.bmAddFirstRow 재사용)
        const bsTbodyEmpty = document.getElementById('briefspec-body');
        if (bsTbodyEmpty) {
            bsTbodyEmpty.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:24px 0;">'
                + '<button class="action-btn" onclick="window.bmAddFirstRow(\'bs\')" style="min-width:auto; background:#2c5f8a; color:#fff;">➕ ' + (window._currentLang === 'en' ? 'Add First Row' : '첫 행 추가') + '</button>'
                + '</td></tr>';
        }
    }

    // 💡 제품 사진 복원 — 2026-10-26부터 NAS 전환으로 슬롯이 고정 2개가 아니라 tabData 길이만큼
    //    동적으로 그려진다(_renderProductImageSlots, js/22i). 여기서는 다시 그리기만 호출한다.
    if (window._renderProductImageSlots) window._renderProductImageSlots();
    if (td.productImages) {
        td.productImages.forEach(function(entry) {
            if (!entry || typeof entry !== 'object') return;
            // 구버전(w/h 없는) 데이터는 원본 크기를 다시 측정해서 채워 넣음 → PPT 내보내기 시 비율 유지
            if (!entry.w || !entry.h) {
                const src = entry.data;
                const measureImg = new Image();
                measureImg.onload = function() {
                    entry.w = measureImg.naturalWidth; entry.h = measureImg.naturalHeight;
                };
                measureImg.src = src;
            }
        });
    }
    
    // 💰 M.C Table 탭 렌더링 (현재 활성 리비전 데이터를 표시)
    const _mcActiveRows = (td.mcRevisions && td.mcRevisions[td.mcActiveRevision]) || [];
    const _mcTbodyEl = document.getElementById('mctable-body');
    if (!_mcActiveRows.length) {
        // 💡 아무 행도 없으면 우클릭할 대상 자체가 없어 행 추가가 불가능했음 → 첫 행 추가 버튼 표시
        if (_mcTbodyEl) {
            _mcTbodyEl.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:24px 0;">'
                + '<button class="action-btn" onclick="window.bmAddFirstRow(\'mc\')" style="min-width:auto; background:#2c5f8a; color:#fff;">➕ ' + (window._currentLang === 'en' ? 'Add First Row' : '첫 행 추가') + '</button>'
                + '</td></tr>';
        }
    } else {
        try {
            const tbody = document.getElementById('mctable-body');
            if (!tbody) return;

            const validRows = _mcActiveRows.filter(function(r) {
                const t = String(r.type || '').toUpperCase().replace(/\s/g, '');
                return t !== 'SUBTOTAL' && t !== 'TOTAL';
            });

            let currentType = '';
            let htmlChunks = [];

            let subtotal = { protoCost: 0, protoNre: 0, protoBCost: 0, protoBNre: 0, mpCost: 0, mpNre: 0 };
            let grandtotal = { protoCost: 0, protoNre: 0, protoBCost: 0, protoBNre: 0, mpCost: 0, mpNre: 0 };

            const fmtCur = function(val) {
                if (val === undefined || val === null) return '';
                let s = String(val).trim();
                if (s === '') return '';
                let num = parseFloat(s.replace(/[^0-9.-]+/g, ''));
                if (isNaN(num) || num === 0) return '';
                return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            };
            const parseNum = function(val) {
                if (val === undefined || val === null) return 0;
                let num = parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
                return isNaN(num) ? 0 : num;
            };
            const fmtCurSummary = function(num) {
                num = Number(num) || 0;
                return '$' + num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            };

            // 💡 TYPE 빈칸 보정 (그룹 첫 줄에만 적혀있는 경우 대응)
            (function() {
                let lastType = '';
                validRows.forEach(function(r) {
                    const rt = String(r.type || '').trim();
                    if (rt) lastType = rt;
                    else r.type = lastType;
                });
            })();

            // 💡 [핵심] hidePairs를 데이터 생성 "이전에" 미리 한 번 스캔해서 확정.
            //    이렇게 해야 colgroup/thead/tbody가 전부 같은 기준으로, 같은 시점에 만들어져서
            //    칸 수가 서로 어긋나는 일이 구조적으로 없어짐.
            let hasProtoCost = false, hasProtoNre = false, hasProtoBCost = false, hasProtoBNre = false, hasMpCost = false, hasMpNre = false;
            validRows.forEach(function(r) {
                if (parseNum(r.protoCost)) hasProtoCost = true;
                if (parseNum(r.protoNre)) hasProtoNre = true;
                if (parseNum(r.protoBCost)) hasProtoBCost = true;
                if (parseNum(r.protoBNre)) hasProtoBNre = true;
                if (parseNum(r.mpCost)) hasMpCost = true;
                if (parseNum(r.mpNre)) hasMpNre = true;
            });
            const expanded = !!(window._bmExpanded && window._bmExpanded.mc);
            const hidePnSpec = !expanded; // 💡 접힌 상태에서는 P/N 열을 숨김
            // 📝 (2026-11-30 사용자 요청) 접혀도 Specification 은 보인다 — 30자까지, 나머지는 말풍선(title). 접힌 칸은 읽기 전용 표시라 저장값은 숨은 input 이 그대로 든다
            const MC_SPEC_COLLAPSED_MAX = 30;
            const _mcSpecShort = function(v) { const t = String(v == null ? '' : v); return t.length > MC_SPEC_COLLAPSED_MAX ? t.slice(0, MC_SPEC_COLLAPSED_MAX) + '…' : t; };
            const _mcLeadCols = hidePnSpec ? 5 : 6;
            // 📏 (같은 날 사용자 지적 "접기에서 화면이 넓다") 접힌 표 전체 폭은 Spec 을 넣기 전과 같게 — Spec 이 차지한 만큼 Note 를 줄인다(Spec 200 + Note 200 = 옛 Note 400)
            const MC_FOLD_NOTE_MIN = 160; // 접힌 표를 보이는 폭에 맞출 때 Note 칸 최소 폭
            const MC_SPEC_COLLAPSED_W = 160; // (2026-12-09 사용자 요청 200→160, Note 는 그만큼 넓어져 전체 폭은 그대로)
            const _mcNoteW = hidePnSpec ? 400 - MC_SPEC_COLLAPSED_W : 400;
            const hidePairs = {
                protoA: !(hasProtoCost || hasProtoNre) && !expanded,
                protoB: !(hasProtoBCost || hasProtoBNre) && !expanded,
                mp: !(hasMpCost || hasMpNre) && !expanded
            };
            const curRev = td.mcActiveRevision || 'R1';

            // 💡 colgroup 통째로 재생성 — 숨길 쌍은 <col> 자체를 처음부터 안 만듦
            const colgroupEl = document.querySelector('#tab-mctable colgroup');
            if (colgroupEl) {
                let cg = '<col style="width:40px;"><col style="width:90px;"><col style="width:160px;"><col style="width:140px;">';
                if (!hidePnSpec) cg += '<col style="width:90px;"><col style="width:280px;">';
                else cg += '<col style="width:' + MC_SPEC_COLLAPSED_W + 'px;">';
                if (!hidePairs.protoB) cg += '<col style="width:70px;"><col style="width:90px;">';
                if (!hidePairs.protoA) cg += '<col style="width:70px;"><col style="width:90px;">';
                if (!hidePairs.mp) cg += '<col style="width:70px;"><col style="width:90px;">';
                cg += '<col style="width:' + _mcNoteW + 'px;">';
                colgroupEl.innerHTML = cg;
            }
            // 💡 thead 통째로 재생성 — 위 colgroup과 정확히 같은 hidePairs 기준
            const theadEl = document.getElementById('mc-thead');
            if (theadEl) {
                let row1 = '<tr>'
                    + '<th rowspan="2" style="width:40px;" title="클릭: 메뉴 / Ctrl·Shift 클릭: 여러 행 선택">NO</th>'
                    + '<th rowspan="2" style="width:90px;">TYPE</th>'
                    + '<th rowspan="2" style="width:160px;" title="💡 ITEM 칸에 &#39;etc.&#39;를 입력한 행이 그룹의 마지막 행이 됩니다 — 이 지점에서 TYPE 구분과 SUBTOTAL이 계산됩니다.">ITEM</th>'
                    + '<th rowspan="2" style="width:140px;">GROUP</th>';
                if (!hidePnSpec) row1 += '<th rowspan="2" style="width:90px;">P/N</th><th rowspan="2" style="min-width:280px;">Specification</th>';
                else row1 += '<th rowspan="2" style="width:' + MC_SPEC_COLLAPSED_W + 'px;">Specification</th>';
                const _mcUnitTag = window.mcActiveUnit ? '[' + escapeHtml(window.mcActiveUnit) + ']' : '';
                if (!hidePairs.protoB) row1 += '<th colspan="2">' + _mcUnitTag + 'PROTO B</th>';
                if (!hidePairs.protoA) row1 += '<th colspan="2">' + _mcUnitTag + 'PROTO A</th>';
                if (!hidePairs.mp) row1 += '<th colspan="2">' + _mcUnitTag + 'MP(' + curRev + ')</th>';
                row1 += '<th rowspan="2" style="min-width:' + _mcNoteW + 'px;">Note</th></tr>';
                // 💡 엑셀 내보내기와 동일하게, 이 리비전의 마지막 수정이력 시각을 "견적 수정이력 확인" 줄 오른쪽에 표시
                const _mcRevLogs = (td.mcChangeLog || []).filter(function(l) { return l.rev === curRev; });
                const _mcLatestDate = _mcRevLogs.length ? _mcRevLogs[_mcRevLogs.length - 1].time : '-';
                const _mcLastEditEl = document.getElementById('mc-history-lastedit');
                if (_mcLastEditEl) _mcLastEditEl.textContent = (window._currentLang === 'en' ? 'Last Modified: ' : '최종수정: ') + _mcLatestDate;
                let row2 = '<tr>';
                if (!hidePairs.protoB) row2 += '<th style="width:70px; border-left:2px solid #2c5f8a;">Cost($)</th><th style="width:90px;">NRE</th>';
                if (!hidePairs.protoA) row2 += '<th style="width:70px; border-left:2px solid #2c5f8a;">Cost($)</th><th style="width:90px;">NRE</th>';
                if (!hidePairs.mp) row2 += '<th style="width:70px; border-left:2px solid #2c5f8a;">Cost($)</th><th style="width:90px;">NRE</th>';
                row2 += '</tr>';
                theadEl.innerHTML = row1 + row2;
            }

            // 💡 합계 행 생성 함수 — hidePairs에 맞춰 같은 쌍만 출력
            const renderSummaryRow = function(label, sums, bgColor, noteKey) {
                const valCell = function(v, border) {
                    return '<td' + (border ? ' style="border-left:2px solid #2c5f8a;"' : '') + '><input type="text" class="u-input" style="background-color:transparent; font-weight:bold; color:#333; text-align:center;" value="' + fmtCurSummary(v) + '" readonly></td>';
                };
                let html = '<tr class="mc-summary-row" style="background-color:' + bgColor + '; font-weight:bold;">'
                    + '<td colspan="' + _mcLeadCols + '" style="text-align:right; padding-right:15px; font-size:12.5px; color:#333;">' + label + '</td>';
                // 🔁 [2026-10-21] PROTO B 를 A 앞에 — 머리글(HTML)과 같은 순서를 지켜야 칸이 안 밀린다.
                if (!hidePairs.protoB) html += valCell(sums.protoBCost, true) + valCell(sums.protoBNre);
                if (!hidePairs.protoA) html += valCell(sums.protoCost, true) + valCell(sums.protoNre);
                if (!hidePairs.mp) html += valCell(sums.mpCost, true) + valCell(sums.mpNre);
                // 💡 SUBTOTAL/TOTAL 행도 Note 입력 가능하도록 (기존엔 빈 칸이라 입력 자체가 불가능했음)
                const noteVal = (_mcSummaryNotesStore()[curRev] && _mcSummaryNotesStore()[curRev][noteKey]) || '';
                html += '<td><input type="text" class="u-input" style="background-color:transparent;" value="' + _escTabVal(noteVal) + '" onchange="window.mcUpdateSummaryNote(\'' + curRev + '\', \'' + noteKey + '\', this.value)"></td></tr>';
                return html;
            };

            const rowEmptyFlags = validRows.map(function(r) {
                const pCost = parseNum(r.protoCost), pNre = parseNum(r.protoNre);
                const pbCost = parseNum(r.protoBCost), pbNre = parseNum(r.protoBNre);
                const mCost = parseNum(r.mpCost), mNre = parseNum(r.mpNre);
                return (pCost === 0 && pNre === 0 && pbCost === 0 && pbNre === 0 && mCost === 0 && mNre === 0);
            });
            const forceVisible = {};
            (function() {
                let segStart = 0;
                let curType = '';
                validRows.forEach(function(r, idx) {
                    const rt = String(r.type || '').trim();
                    if (rt) curType = rt;
                    const itemHasNre = /\betc\b|\bNRE\b/.test(String(r.item || ''));  // 💡 "etc."(소문자)를 기준으로 사용 — 대문자 "ETC" 항목명과 구분. 구버전 "NRE" 표기도 계속 인식
                    const nextRow = validRows[idx + 1];
                    const nextType = nextRow ? String(nextRow.type || '').trim() : '';
                    const isLastRow = !nextRow;
                    const typeWillChange = !!(nextRow && nextType && nextType !== curType);
                    if (itemHasNre || typeWillChange || isLastRow) {
                        let allEmpty = true;
                        for (let i = segStart; i <= idx; i++) { if (!rowEmptyFlags[i]) { allEmpty = false; break; } }
                        if (allEmpty) forceVisible[segStart] = true;
                        segStart = idx + 1;
                    }
                });
            })();

            let lastShownType = null;
            let mainZebraIdx = 0;

            validRows.forEach(function(r, idx) {
                let rowType = String(r.type || '').trim();
                if (rowType) currentType = rowType;

                const pCost = parseNum(r.protoCost), pNre = parseNum(r.protoNre);
                const pbCost = parseNum(r.protoBCost), pbNre = parseNum(r.protoBNre);
                const mCost = parseNum(r.mpCost), mNre = parseNum(r.mpNre);
                const isPriceEmpty = rowEmptyFlags[idx];

                subtotal.protoCost += pCost; subtotal.protoNre += pNre;
                subtotal.protoBCost += pbCost; subtotal.protoBNre += pbNre;
                subtotal.mpCost += mCost; subtotal.mpNre += mNre;
                grandtotal.protoCost += pCost; grandtotal.protoNre += pNre;
                grandtotal.protoBCost += pbCost; grandtotal.protoBNre += pbNre;
                grandtotal.mpCost += mCost; grandtotal.mpNre += mNre;

                const isRowEmpty = isPriceEmpty && !forceVisible[idx];
                const keepHiddenRow = isRowEmpty && !expanded;
                const isVisible = !keepHiddenRow;
                const zebraClass = isVisible ? (mainZebraIdx % 2 === 0 ? 'mc-zebra-a' : 'mc-zebra-b') : '';
                if (isVisible) mainZebraIdx++;
                let rowStyle = (zebraClass ? ' class="' + zebraClass + '"' : '') + ' style="' + (keepHiddenRow ? 'display:none;' : '') + '"' + (isRowEmpty ? ' data-auto-hidden="1"' : '');

                let showTypeText = false;
                if (isVisible) {
                    if (rowType !== lastShownType) { showTypeText = true; lastShownType = rowType; }
                }
                const typeColor = showTypeText ? '#333' : 'transparent';
                const catCellStyle = 'border-bottom:1px solid #eee;' + (showTypeText ? ' border-left:3px solid #2c5f8a;' : '');

                const isForcedEmptyRow = isPriceEmpty && !!forceVisible[idx] && !expanded;
                const otherColor = isForcedEmptyRow ? 'transparent' : '#333';
                const priceColor = isForcedEmptyRow ? 'transparent' : '#333';

                let rowHtml = '<tr' + rowStyle + '>'
                    + '<td class="bm-no"></td>'
                    + '<td class="mc-cat" style="' + catCellStyle + '">'
                    + '<input type="text" data-field="type" value="' + _escTabVal(rowType) + '" onchange="window.mcRefreshTable()" style="border:none; width:100%; font-size:12.5px; font-weight:bold; color:' + typeColor + '; background:transparent; text-align:center;">'
                    + '</td>'
                    + '<td><input type="text" data-field="item" value="' + _escTabVal(r.item) + '" style="color:' + otherColor + ';"></td>'
                    + '<td><input type="text" data-field="group" value="' + _escTabVal(r.group) + '" style="color:' + otherColor + ';">'
                    + (hidePnSpec ? '<input type="hidden" data-field="pn" value="' + _escTabVal(r.pn) + '">' : '')
                    + '</td>';
                if (hidePnSpec) {
                    const _specFull = String(r.spec == null ? '' : r.spec);
                    rowHtml += '<td class="mc-spec-short"' + (_specFull ? ' title="' + _escTabVal(_specFull) + '"' : '') + ' style="color:' + otherColor + ';">'
                        + '<div style="max-width:' + (MC_SPEC_COLLAPSED_W - 18) + 'px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + escapeHtml(_mcSpecShort(_specFull)) + '</div>'
                        + '<input type="hidden" data-field="spec" value="' + _escTabVal(r.spec) + '"></td>';
                }

                if (!hidePnSpec) {
                    rowHtml += '<td><input type="text" data-field="pn" value="' + _escTabVal(r.pn) + '" style="color:' + otherColor + ';"></td>'
                        + '<td><input type="text" data-field="spec" value="' + _escTabVal(r.spec) + '" style="color:' + otherColor + ';"></td>';
                }

                if (!hidePairs.protoB) {
                    rowHtml += '<td style="border-left:2px solid #2c5f8a;"><input type="text" class="u-input" data-field="protoBCost" value="' + fmtCur(r.protoBCost) + '" style="color:' + priceColor + '; text-align:center;"></td>'
                        + '<td><input type="text" class="u-input" data-field="protoBNre" value="' + fmtCur(r.protoBNre) + '" style="color:' + priceColor + '; text-align:center;"></td>';
                }
                if (!hidePairs.protoA) {
                    rowHtml += '<td style="border-left:2px solid #2c5f8a;"><input type="text" class="u-input" data-field="protoCost" value="' + fmtCur(r.protoCost) + '" style="color:' + priceColor + '; text-align:center;"></td>'
                        + '<td><input type="text" class="u-input" data-field="protoNre" value="' + fmtCur(r.protoNre) + '" style="color:' + priceColor + '; text-align:center;"></td>';
                }
                if (!hidePairs.mp) {
                    rowHtml += '<td style="border-left:2px solid #2c5f8a;"><input type="text" class="u-input" data-field="mpCost" value="' + fmtCur(r.mpCost) + '" style="color:' + priceColor + '; text-align:center;"></td>'
                        + '<td><input type="text" class="u-input" data-field="mpNre" value="' + fmtCur(r.mpNre) + '" style="color:' + priceColor + '; text-align:center;"></td>';
                }
                // 💱 [2026-12-22] 원화로 적어 달러로 바꾼 칸의 원래 금액(js/141) — 숨은 칸으로 저장, 칸 말풍선으로 보인다
                rowHtml += '<td><input type="text" class="u-input" data-field="note" value="' + _escTabVal(r.note) + '" style="color:' + otherColor + ';">'
                    + (r.fxMemo ? '<input type="hidden" data-field="fxMemo" value="' + _escTabVal(r.fxMemo) + '">' : '') + '</td></tr>';
                htmlChunks.push(rowHtml);

                const itemHasNre = /\betc\b|\bNRE\b/.test(String(r.item || ''));  // 💡 "etc."(소문자)를 기준으로 사용 — 대문자 "ETC" 항목명과 구분. 구버전 "NRE" 표기도 계속 인식
                const nextRow = validRows[idx + 1];
                const nextType = nextRow ? String(nextRow.type || '').trim() : '';
                const isLastRow = !nextRow;
                const typeWillChange = !!(nextRow && nextType && nextType !== currentType);

                if (currentType && (itemHasNre || typeWillChange || isLastRow)) {
                    htmlChunks.push(renderSummaryRow(currentType + ' SUBTOTAL', subtotal, '#fff8e6', 'subtotal_' + currentType));
                    subtotal = { protoCost: 0, protoNre: 0, protoBCost: 0, protoBNre: 0, mpCost: 0, mpNre: 0 };
                }
            });

            htmlChunks.push(renderSummaryRow('TOTAL(M.C)', grandtotal, '#fbead9', 'total'));

            // 💡 영업판가 행
            const sp = (window.tabData.mcSalesPriceDetail && window.tabData.mcSalesPriceDetail[curRev]) || {};
            const spCell = function(field, border) {
                const raw = sp[field];
                const display = raw ? '$' + parseNum(raw).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
                return '<td' + (border ? ' style="border-left:2px solid #2c5f8a;"' : '') + '><input type="text" class="u-input" value="' + _escTabVal(display) + '" onchange="window.mcUpdateSalesPriceDetail(\'' + curRev + '\', \'' + field + '\', this.value, this)" style="background-color:transparent; font-weight:bold; color:#1f7a3d; text-align:center;"></td>';
            };
            let salesHtml = '<tr class="mc-summary-row" style="background-color:#e6f6ea; font-weight:bold;"><td colspan="' + _mcLeadCols + '" style="text-align:right; padding-right:15px; font-size:12.5px; color:#333;">영업판가</td>';
            if (!hidePairs.protoB) salesHtml += spCell('protoBCost', true) + spCell('protoBNre');
            if (!hidePairs.protoA) salesHtml += spCell('protoCost', true) + spCell('protoNre');
            if (!hidePairs.mp) salesHtml += spCell('mpCost', true) + spCell('mpNre');
            const salesNoteVal = (_mcSummaryNotesStore()[curRev] && _mcSummaryNotesStore()[curRev].salesPrice) || '';
            salesHtml += '<td><input type="text" class="u-input" style="background-color:transparent;" value="' + _escTabVal(salesNoteVal) + '" onchange="window.mcUpdateSummaryNote(\'' + curRev + '\', \'salesPrice\', this.value)"></td></tr>';
            htmlChunks.push(salesHtml);

            // 💡 재료비율 행
            const ratioCell = function(field, totalVal, border) {
                const spVal = parseNum(sp[field]);
                const text = spVal > 0 ? (totalVal / spVal * 100).toFixed(1) + '%' : '-';
                return '<td' + (border ? ' style="border-left:2px solid #2c5f8a; text-align:center; font-weight:bold; color:#b1432f;"' : ' style="text-align:center; font-weight:bold; color:#b1432f;"') + '>' + text + '</td>';
            };
            let ratioHtml = '<tr class="mc-summary-row" style="background-color:#fbe4e2; font-weight:bold;"><td colspan="' + _mcLeadCols + '" style="text-align:right; padding-right:15px; font-size:12.5px; color:#333;">재료비율 (M.C ÷ 영업판가) [%]</td>';
            if (!hidePairs.protoB) ratioHtml += ratioCell('protoBCost', grandtotal.protoBCost, true) + ratioCell('protoBNre', grandtotal.protoBNre);
            if (!hidePairs.protoA) ratioHtml += ratioCell('protoCost', grandtotal.protoCost, true) + ratioCell('protoNre', grandtotal.protoNre);
            if (!hidePairs.mp) ratioHtml += ratioCell('mpCost', grandtotal.mpCost, true) + ratioCell('mpNre', grandtotal.mpNre);
            const ratioNoteVal = (_mcSummaryNotesStore()[curRev] && _mcSummaryNotesStore()[curRev].ratio) || '';
            ratioHtml += '<td><input type="text" class="u-input" style="background-color:transparent;" value="' + _escTabVal(ratioNoteVal) + '" onchange="window.mcUpdateSummaryNote(\'' + curRev + '\', \'ratio\', this.value)"></td></tr>';
            htmlChunks.push(ratioHtml);

            tbody.innerHTML = htmlChunks.join('');
            if (window.bmSetupAllRows) window.bmSetupAllRows('mc');

            // 💡 버튼이 R1~R5 순환식 하나로 통합되면서, "데이터 없는 리비전 버튼 숨김" 로직은
            //    유일한 탐색 버튼 자체를 숨겨버리는 문제가 있어 제거함 (항상 보이도록)
            (function() {
            })();

            // 💡 표 너비 = 보이는 col 너비 합계로 정확히 고정 (table-layout:fixed 안정화)
            setTimeout(function() {
                const table = document.querySelector('#tab-mctable .concept-table');
                if (!table) return;
                table.style.tableLayout = 'fixed';
                // 📐 (2026-12-09 사용자 요청) 접힌 표는 오른쪽 창이 없어도 보이는 폭에 맞춘다 — 칸은 정한 폭, 남는 폭·모자란 폭은 Note 가(styles.css .mc-fold)
                table.classList.toggle('mc-fold', !expanded);
                table.querySelectorAll('thead th').forEach(function(th) {
                    th.style.textAlign = 'center';
                    th.style.verticalAlign = 'middle';
                });

                // 💡 Note 열은 너비를 지정하지 않고 비워둠 — table-layout:fixed에서
                //    "너비가 없는 칸"은 남은 공간을 자동으로 채우는 브라우저 기본 동작을 그대로 이용.
                const cols = document.querySelectorAll('#mc-normal-section colgroup col');
                const noteCol = cols[cols.length - 1];
                if (noteCol) noteCol.style.width = '';
                // 📐 접힌 표가 보이는 폭보다 좁아지면 Note 가 0 이 된다 — 다른 칸 합 + Note 최소(MC_FOLD_NOTE_MIN)까지만 줄고 그 아래는 옆 스크롤
                if (!expanded) { let _sum = 0; for (let ci = 0; ci < cols.length - 1; ci++) _sum += parseFloat(cols[ci].style.width) || 0; table.style.minWidth = (_sum + MC_FOLD_NOTE_MIN) + 'px'; } else table.style.minWidth = '';
                // 종이(js/103 책상)도 표 최소 폭 아래로는 안 줄어든다 — 안 그러면 표가 종이 밖으로 삐져나온다
                const _paper = table.closest('.pd-paper');
                if (_paper) { if (!expanded) { const _ps = getComputedStyle(_paper); _paper.style.minWidth = (parseFloat(table.style.minWidth) + parseFloat(_ps.paddingLeft) + parseFloat(_ps.paddingRight) + parseFloat(_ps.borderLeftWidth) + parseFloat(_ps.borderRightWidth)) + 'px'; } else _paper.style.minWidth = ''; }
                table.style.width = '100%';

                // 💡 펼친 상태일 때만 내부 박스(.concept-tab-wrap)를 최대로 — 접힌 상태는 기존 1200px 그대로 유지
                const mcWrap = document.querySelector('#tab-mctable .concept-tab-wrap');
                if (mcWrap) mcWrap.classList.toggle('mc-wrap-expanded', expanded);
            }, 10);
        } catch (error) {
            // 💡 [2026-08-27 버그 수정] 여기서 예외가 나면 M.C Table 화면이 옛 데이터로 남은 채 아무
            //    표시 없이 조용히 실패했다 — 엑셀로 불러온 직후엔 이게 "저장한 내용이 화면에 안 보인다"는
            //    문의로 이어졌음(실제로는 저장 자체는 정상, 이 탭의 재렌더링만 실패한 것). 콘솔 로그만으론
            //    사용자가 알 방법이 없으므로 화면에도 눈에 띄게 알려서, 새로고침이 필요하다는 걸 바로 알 수 있게 한다.
            console.error("M.C Table 업그레이드 렌더링 에러:", error);
            if (window.showToast) {
                window.showToast((window._currentLang === 'en'
                    ? '⚠️ M.C Table failed to refresh — press Ctrl+F5 to reload.'
                    : '⚠️ M.C Table 화면 갱신에 실패했습니다 — Ctrl+F5로 새로고침 해주세요.'), 'error');
            }
        }
    }

    // 🖥️ [2026-08-25 버그 수정] Panel Compare 탭은 switchTab()에서만 다시 그려서, 그 탭을 이미
    //    펼쳐놓은 채로 프로젝트를 전환하면 이전 프로젝트의 패널이 그대로 남아있었다 — 다른 탭들처럼
    //    프로젝트 로드 시점에도 항상 다시 그려서, 지금 보고 있는 탭이 뭐든 즉시 새 프로젝트 데이터로 갱신되게 한다.
    if (window.renderPanelCompareTab) window.renderPanelCompareTab();
    // ⚡ [2026-08-28 신규] CONV BD/AD BD도 동일한 이유로 항상 다시 그림 — 위 Panel Compare와 같은 패턴
    //    (Elec Parts 탭이 열려있는 채로 엑셀/프로젝트를 불러와도 즉시 최신 선택 목록으로 갱신되게 함).
    if (window.renderElecCompareTab) { window.renderElecCompareTab('convbd'); window.renderElecCompareTab('adbd'); }
};

