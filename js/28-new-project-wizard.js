// ═══════════════════════════════════════════════════════════════════════
// 💡 [2026-09-03 신규] 새 프로젝트 등록 스텝 위자드 (js/28-new-project-wizard.js)
//
//    진입 경로 2가지:
//    ① 상단 메뉴 "➕ 새 프로젝트 추가" → window._npwOpen()
//    ② 미분류 메일 재분석 모달 "📋 프로젝트 선택 ▾" → "➕ 새 프로젝트 AI 추출"
//       → Gemini가 메일에서 필드를 뽑아 pre-fill 후 window._npwOpen(prefill, 'MP(EC)')
//
//    5단계:
//    Step 1: MC Table 구분자 (BTN/MAIN/UPR/TPR 체크박스) → tabData.mcRevisionsByUnit 초기화
//    Step 2: 프로젝트 시작일 (PROTO Start — 달력 피커)
//    Step 3: 고객사 (주소록 자동완성)
//    Step 4: 고객 모델명 + KTK PN (선택 입력)
//    Step 5: 프로젝트 담당자 (주소록 드롭다운) + 메일 키워드
//    완료 시: Summary 필드 자동 채움 → Summary 탭 이동
// ═══════════════════════════════════════════════════════════════════════

(function() {
'use strict';

// ─── 내부 상태 ────────────────────────────────────────────────────────
let _step = 1;
const _TOTAL = 5;
let _prefill = {};   // AI 추출 or 외부 pre-fill 데이터
let _status  = '';   // 완료 시 설정할 완료여부 값 (''=DV, 'MP(EC)'=임시)

// ─── 공용 헬퍼 ───────────────────────────────────────────────────────
// 🐛 [2026-09-11 버그 수정] window.isEnglishMode()는 이 앱 어디에도 정의된 적이 없는 함수라
//    항상 undefined였고, 그래서 이 파일의 _en()은 언어 설정과 무관하게 항상 false만 반환했다 —
//    즉 이 새 프로젝트 등록 위자드는 영문 모드로 바꿔도 계속 한글로만 보이던 숨은 버그.
//    앱 전역에서 실제로 쓰는 언어 상태(window._currentLang)를 그대로 참조하도록 수정.
const _en = function() { return window._currentLang === 'en'; };
const _t  = function(ko, en) { return _en() ? en : ko; };
// 🐛 [2026-11-25 사용자 제보 "그룹웨어에서 개발 일정을 가져오면 버그 발생"] input의 value="..." 에
//    고객사>프로젝트명(그룹웨어 기안 문서의 프로젝트명 등 외부 글자) 을 **이스케이프 없이** 그대로
//    넣고 있었다 — 그 값에 인치 표시(예: 32")처럼 큰따옴표가 하나라도 섞이면 거기서 속성이
//    끊겨 뒤의 attribute 글자(oninput="..." style="...">)가 그대로 화면에 글자로 보였다(실측
//    스크린샷). 이 파일의 모든 value="' + X + '" 자리에 적용 — X 는 전부 외부에서 온 글자다.
const _esc = function(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

// ─── 모달 DOM 생성 (최초 1회) ─────────────────────────────────────────
function _ensureModal() {
    if (document.getElementById('npw-modal')) return;
    const m = document.createElement('div');
    m.id = 'npw-modal';
    // 배경 조작 가능 — 오버레이 pointer-events:none, 내부 박스만 클릭 받음
    m.style.cssText = 'display:none; position:fixed; inset:0; z-index:9400; pointer-events:none;';
    m.innerHTML = `
<div id="npw-box" style="pointer-events:auto; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%);
  background:#fff; border-radius:12px; width:480px; max-width:94vw; box-shadow:0 10px 40px rgba(0,0,0,0.25);
  overflow:hidden; min-width:320px;">
  <!-- 헤더 -->
  <div id="npw-drag" style="display:flex; justify-content:space-between; align-items:center;
    padding:14px 18px; background:#e7f3ff; border-bottom:1px solid #a5c8f0; cursor:grab;">
    <span style="font-weight:bold; font-size:14px; color:#1971c2;">➕ <span id="npw-title">${_t('새 프로젝트 등록', 'Register New Project')}</span></span>
    <button onclick="window._npwClose()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; padding:0; cursor:pointer; font-size:16px; line-height:1; flex-shrink:0;">✕</button>
  </div>
  <!-- 프로그레스 -->
  <div style="display:flex; align-items:center; gap:6px; padding:10px 18px 0; background:#f8fbff;">
    <div id="npw-prog" style="display:flex; gap:5px; flex:1;"></div>
    <span id="npw-step-label" style="font-size:11px; color:#888; white-space:nowrap;"></span>
  </div>
  <!-- 본문 -->
  <div id="npw-body" style="padding:20px 18px 10px; min-height:180px; max-height:55vh; overflow-y:auto;"></div>
  <!-- 하단 버튼 -->
  <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 18px; border-top:1px solid #e9ecef; background:#f8fbff;">
    <button id="npw-prev" onclick="window._npwPrev()"
      style="padding:7px 18px; background:#f8f9fa; color:#555; border:1px solid #ccc; border-radius:7px; font-size:13px; cursor:pointer; transition:background .15s;"
      onmouseover="this.style.background='#e9ecef'" onmouseout="this.style.background='#f8f9fa'"><span data-en="← Back">← 이전</span></button>
    <button id="npw-next" onclick="window._npwNext()"
      style="padding:7px 22px; background:#1971c2; color:#fff; border:none; border-radius:7px; font-size:13px; font-weight:bold; cursor:pointer; transition:background .15s;"
      onmouseover="this.style.background='#1558a0'" onmouseout="this.style.background='#1971c2'">다음 →</button>
  </div>
</div>`;
    document.body.appendChild(m);
    // 드래그
    if (window._makeDraggable) window._makeDraggable('npw-box', 'npw-drag');
}

// ─── 프로그레스 점 렌더 ───────────────────────────────────────────────
function _renderProg() {
    const el = document.getElementById('npw-prog');
    const lb = document.getElementById('npw-step-label');
    if (!el) return;
    el.innerHTML = Array.from({length: _TOTAL}, function(_, i) {
        const active = i + 1 === _step;
        const done   = i + 1 < _step;
        return '<div style="width:' + (active ? 20 : 10) + 'px; height:10px; border-radius:5px; background:' +
            (active ? '#1971c2' : done ? '#74c0fc' : '#dee2e6') + '; transition:all .2s;"></div>';
    }).join('');
    if (lb) lb.textContent = _step + ' / ' + _TOTAL;
}

// ─── 각 스텝 렌더 ────────────────────────────────────────────────────
function _renderStep() {
    const body = document.getElementById('npw-body');
    const next = document.getElementById('npw-next');
    const prev = document.getElementById('npw-prev');
    if (!body) return;
    _renderProg();
    prev.style.visibility = _step === 1 ? 'hidden' : '';
    next.textContent = _step === _TOTAL ? _t('✅ 완료', '✅ Done') : _t('다음 →', 'Next →');

    if (_step === 1) _renderStep1(body);
    else if (_step === 2) _renderStep2(body);
    else if (_step === 3) _renderStep3(body);
    else if (_step === 4) _renderStep4(body);
    else if (_step === 5) _renderStep5(body);
}

// ─── Step 1: MC Table 구분자 ──────────────────────────────────────────
const _MC_UNITS = [
    { key: 'MVD',  label: 'MVD',  desc: 'Main Video Display — 메인 디스플레이' },
    { key: 'TVD',  label: 'TVD',  desc: 'Top Video Display — 상단 디스플레이' },
    { key: 'TPR',  label: 'TPR',  desc: 'Topper — 토퍼 디스플레이' },
    { key: 'BTN',  label: 'BTN',  desc: 'Button Deck — 버튼 데크' },
    { key: 'PTD',  label: 'PTD',  desc: 'Player Tracking Display — Info 디스플레이' },
];
function _renderStep1(body) {
    const saved = (window._npwData && window._npwData.mcUnits) ? window._npwData.mcUnits : (_prefill.mcUnits || []);
    const customVal = (window._npwData && window._npwData.mcCustom) || '';
    // 💡 [2026-10-21 변경, 사용자 요청] 체크박스 목록 → 드롭다운.
    //    ⚠️ 제품구분자는 **복수 선택**이다(한 프로젝트에 MVD+TPR+BTN 식). 그래서 단순 <select>가
    //    아니라 "드롭다운에서 고르면 칩으로 쌓이는" 방식으로 만든다 — 고르는 건 드롭다운 하나로
    //    끝나고, 무엇을 골랐는지는 칩으로 한눈에 보이며, 칩의 ×로 뺀다.
    //    목록에 없는 구분자는 드롭다운 맨 아래 "직접 입력"으로 넣는다(기존 기능 유지).
    const chosen = saved.slice();
    const remain = _MC_UNITS.filter(function(u) { return chosen.indexOf(u.key) === -1; });
    body.innerHTML = '<div style="font-size:13px; font-weight:bold; color:#333; margin-bottom:12px;">MC Table ' + _t('제품 구분자 선택', 'Product unit') + '</div>' +
        '<div style="font-size:11.5px; color:#888; margin-bottom:14px;">' +
        _t('이 프로젝트에 해당하는 디스플레이 종류를 고르세요. 여러 개 고를 수 있습니다.<br>나중에 M.C Table 탭에서도 추가/삭제할 수 있습니다.',
           'Pick the display types for this project. You can pick several.<br>You can add or remove them later in the M.C Table tab.') + '</div>' +
        '<select id="npw-unit-select" onchange="window._npwUnitPick(this.value)" ' +
        'style="width:100%; box-sizing:border-box; padding:10px 14px; font-size:14px; border:1.5px solid #a5c8f0; border-radius:8px; background:#fff; cursor:pointer;">' +
        '<option value="">' + _t('＋ 제품 구분자 고르기…', '＋ Add a product unit…') + '</option>' +
        remain.map(function(u) {
            return '<option value="' + u.key + '">' + u.label + ' — ' + u.desc + '</option>';
        }).join('') +
        '<option value="__custom__">' + _t('✎ 직접 입력…', '✎ Type it in…') + '</option>' +
        '</select>' +
        // 직접 입력 칸 — 드롭다운에서 "직접 입력"을 고를 때만 보인다
        '<div id="npw-custom-wrap" style="display:' + (customVal ? 'flex' : 'none') + '; gap:6px; margin-top:8px;">' +
        '<input id="npw-custom-input" type="text" placeholder="' + _t('예: PDU, SBD', 'e.g. PDU, SBD') + '" value="' + _esc(customVal) + '" ' +
        'onkeydown="if(event.key===\'Enter\'){event.preventDefault();window._npwUnitAddCustom();}" ' +
        'style="flex:1; min-width:0; box-sizing:border-box; padding:7px 10px; font-size:13px; border:1px solid #ced4da; border-radius:6px;">' +
        '<button type="button" onclick="window._npwUnitAddCustom()" style="flex-shrink:0; padding:0 14px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;">' +
        _t('추가', 'Add') + '</button></div>' +
        // 고른 것들 — 칩
        '<div id="npw-unit-chips" style="display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; min-height:28px;">' +
        (chosen.length ? chosen.map(function(k) {
            const u = _MC_UNITS.filter(function(x) { return x.key === k; })[0];
            return '<span style="display:inline-flex; align-items:center; gap:5px; padding:5px 8px 5px 11px; background:#e0f5f7; color:#00707d; border:1px solid #cfe3e5; border-radius:14px; font-size:12px; font-weight:bold;">' +
                k + (u ? '' : ' <span style="font-weight:normal; color:#888;">(' + _t('직접', 'custom') + ')</span>') +
                '<button type="button" onclick="window._npwUnitRemove(\'' + k.replace(/'/g, "\\'") + '\')" title="' + _t('빼기', 'remove') + '" ' +
                'style="border:none; background:none; color:#00707d; cursor:pointer; font-size:14px; line-height:1; padding:0 2px;">×</button></span>';
        }).join('') : '<span style="font-size:11.5px; color:#bbb; align-self:center;">' + _t('아직 고른 것이 없습니다', 'nothing picked yet') + '</span>') +
        '</div>' +
        '<div style="font-size:11px; color:#aaa; margin-top:10px;">' +
        _t('※ 고르지 않아도 등록은 가능합니다 — 건너뛰기로 넘어가세요.', '※ You can register without picking — just skip.') + '</div>';
}
// 💡 [2026-10-21] 체크박스 → 드롭다운+칩으로 바뀌면서, 고른 값은 화면이 아니라
//    window._npwData.mcUnits 가 보관한다(칩은 그걸 그린 결과일 뿐). 그래서 수집은 읽기만 하면 된다.
function _collectStep1() {
    window._npwData = window._npwData || {};
    if (!Array.isArray(window._npwData.mcUnits)) window._npwData.mcUnits = (_prefill.mcUnits || []).slice();
}

/** 드롭다운에서 하나 고름 — 바로 칩으로 쌓고 드롭다운은 처음으로 되돌린다 */
window._npwUnitPick = function(v) {
    const sel = document.getElementById('npw-unit-select');
    if (v === '__custom__') {
        const wrap = document.getElementById('npw-custom-wrap');
        if (wrap) { wrap.style.display = 'flex'; }
        const inp = document.getElementById('npw-custom-input');
        if (inp) inp.focus();
        if (sel) sel.value = '';
        return;
    }
    if (!v) return;
    _npwUnitAdd(v);
    if (sel) sel.value = '';
};

/** 직접 입력 칸의 값(콤마·공백으로 여러 개 가능)을 칩으로 추가 */
window._npwUnitAddCustom = function() {
    const inp = document.getElementById('npw-custom-input');
    if (!inp) return;
    const extras = String(inp.value || '').split(/[,\s]+/).map(function(s) { return s.trim().toUpperCase(); }).filter(Boolean);
    if (!extras.length) return;
    extras.forEach(_npwUnitAdd);
    inp.value = '';
    window._npwData.mcCustom = '';
    _renderStep();   // 칩 목록·드롭다운 남은 항목 갱신
};

function _npwUnitAdd(key) {
    key = String(key || '').trim().toUpperCase();
    if (!key) return;
    window._npwData = window._npwData || {};
    if (!Array.isArray(window._npwData.mcUnits)) window._npwData.mcUnits = (_prefill.mcUnits || []).slice();
    if (window._npwData.mcUnits.indexOf(key) === -1) window._npwData.mcUnits.push(key);
    _renderStep();
}

window._npwUnitRemove = function(key) {
    window._npwData = window._npwData || {};
    window._npwData.mcUnits = (window._npwData.mcUnits || []).filter(function(k) { return k !== key; });
    _renderStep();
};

// ─── Step 2: 프로젝트 시작일 ─────────────────────────────────────────
function _renderStep2(body) {
    const val = (window._npwData && window._npwData.startDate) || _prefill.startDate || '';
    body.innerHTML = '<div style="font-size:13px; font-weight:bold; color:#333; margin-bottom:12px;">프로젝트 시작일 (PROTO Start)</div>' +
        '<div style="font-size:11.5px; color:#888; margin-bottom:14px;">간트차트 전체 일정의 기준이 되는 날짜입니다.</div>' +
        '<input id="npw-date" type="text" placeholder="YYYY-MM-DD" value="' + val + '" readonly ' +
        'onclick="window.showGenericCalendar && window.showGenericCalendar(this)" ' +
        'ondblclick="this.removeAttribute(\'readonly\'); this.focus();" ' +
        'style="width:100%; box-sizing:border-box; padding:10px 14px; font-size:15px; border:1.5px solid #a5c8f0; border-radius:8px; background:#f8fbff; cursor:pointer;">' +
        '<div style="font-size:11px; color:#aaa; margin-top:8px;">클릭: 달력에서 선택 / 더블클릭: 직접 입력</div>' +
        // 📅 [2026-11-25 사용자 요청] 그룹웨어의 연구개발과제 발의서 / 프로젝트코드 등록 신청서에서 개발 계획을 가져온다
        '<div style="margin-top:12px; padding-top:10px; border-top:1px dashed #dde;">' +
        '<button type="button" onclick="window._npwDevPlanOpen()" class="ep-theme-hover-btn" ' +
        'style="padding:6px 13px; background:#e0f5f7; color:#00707d; border:1px solid #a3d9e0; border-radius:7px; font-size:12px; font-weight:bold; cursor:pointer;">🏢 ' +
        _t('그룹웨어에서 개발 계획 가져오기', 'Import the development plan from Groupware') + '</button>' +
        '<div style="font-size:11px; color:#aaa; margin-top:5px;">' +
        _t('연구개발과제 발의서 · 프로젝트코드 등록 신청서의 일정(PROTO~PRA)·프로젝트 코드·과제리더를 채웁니다 — 결재 문서는 읽기만 합니다.',
           'Fills the schedule (PROTO–PRA), project code and leader from the R&D proposal / project-code request — read-only.') +
        '</div>' + _npwDevPlanSummaryHtml() + '</div>';
}
// 가져온 개발 계획을 2단계 아래에 한 줄 표로 보여 준다(무엇이 Summary 에 들어갈지 미리 보이게)
function _npwDevPlanSummaryHtml() {
    const p = window._npwData && window._npwData.devPlan;
    if (!p || !p.schedule) return '';
    const keys = Object.keys(window.NPW_DEV_PLAN_STAGES || {}).filter(function (k) { return p.schedule[k]; });
    return '<div style="margin-top:8px; padding:7px 9px; background:#f4fafb; border:1px solid #d5ecef; border-radius:6px; font-size:11.5px; color:#335; line-height:1.6;">' +
        '📅 <b>' + (p.docNum || '') + '</b> ' + (p.formName || '') + ' — ' +
        (keys.length ? keys.map(function (k) { return window.NPW_DEV_PLAN_STAGES[k] + ' ' + p.schedule[k]; }).join(' · ')
                     : _t('일정 없음', 'no schedule')) +
        '<br><span style="color:#888;">' + _t('완료하면 Summary ▸ 마일스톤 계획에 들어갑니다.', 'Goes into Summary ▸ milestone plan on finish.') + '</span></div>';
}
function _collectStep2() {
    const el = document.getElementById('npw-date');
    window._npwData = window._npwData || {};
    window._npwData.startDate = el ? el.value.trim() : '';
}
function _validateStep2() {
    const v = (document.getElementById('npw-date') || {}).value || '';
    if (!v.trim()) { alert(_t('시작일을 입력해주세요.', 'Please enter the start date.')); return false; }
    return true;
}

// ─── Step 3: 고객사 ───────────────────────────────────────────────────
function _renderStep3(body) {
    const val = (window._npwData && window._npwData.customer) || _prefill.customer || '';
    body.innerHTML = '<div style="font-size:13px; font-weight:bold; color:#333; margin-bottom:12px;">고객사&gt;프로젝트명 <span style="color:#e03131;">*</span></div>' +
        // 💡 [2026-10-22 사용자 요청] 이 한 칸이 **파일명의 기준**이다(고객 모델명은 필수에서 빠졌다).
        '<div style="font-size:11.5px; color:#888; margin-bottom:14px;">' +
        _t('파일명 생성 및 메일 매칭에 사용됩니다. 예: <b>LNW&gt;STELLAR32</b>',
           'Used for the file name and mail matching. e.g. <b>LNW&gt;STELLAR32</b>') + '</div>' +
        // 💡 [2026-10-21 변경, 사용자 요청] 직접 타이핑 → 드롭다운.
        //    datalist를 쓰는 이유: 목록에서 고를 수 있으면서도 **목록에 없는 신규 고객사는 그대로
        //    입력**할 수 있다. <select>로 막으면 새 거래처를 등록할 방법이 사라진다.
        //    목록은 window.getCustomerOptions()(js/04a CUSTOMER_CATALOG + 기존 프로젝트 + 주소록) —
        //    기존 자동완성(_npwCustAC)이 쓰던 주소록 출처도 그 안에 합쳐져 있어 빠지는 게 없다.
        '<input id="npw-customer" type="text" list="customer-options" placeholder="' + _t('고객사>프로젝트명 (예: LNW>STELLAR32)', 'Customer>Project (e.g. LNW>STELLAR32)') + '" value="' + _esc(val) + '" autocomplete="off" oninput="window._npwCustPicked(this, event)" ' +
        'style="width:100%; box-sizing:border-box; padding:10px 14px; font-size:15px; border:1.5px solid #a5c8f0; border-radius:8px;">' +
        '<div style="font-size:11px; color:#aaa; margin-top:6px;">' +
        _t('▾ 를 누르면 등록된 고객사 목록이 나옵니다. 목록에 없으면 그냥 입력하세요. 고른 뒤 <b>&gt;프로젝트명</b>을 이어 적어주세요.',
           'Click ▾ for the registered customers. Not listed? Just type it. Then append <b>&gt;Project</b>.') + '</div>' +
        // 🏷 [2026-10-22] 사내 프로젝트 사전(js/49) — 사용자가 엑셀("Panel Comparison Table"의
        //    PROJECT 시트)로 이미 관리하던 목록이다. 고르면 고객사·모델명·메일키워드를 한 번에 채운다.
        //    앱에 등록되지 않은 프로젝트가 거기 다 있어서, 손으로 다시 타이핑할 이유가 없다.
        '<div style="margin-top:12px; padding-top:10px; border-top:1px dashed #dde;">' +
        '<button type="button" onclick="window._npwPickFromDict()" ' +
        'onmouseover="this.style.background=\'#d8e9fb\';" onmouseout="this.style.background=\'#e8f4fd\';" ' +
        'style="padding:6px 13px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:7px; font-size:12px; font-weight:bold; cursor:pointer; transition:background .15s;">🏷 ' +
        _t('사내 프로젝트 목록에서 고르기', 'Pick from the in-house project list') + '</button>' +
        '<div style="font-size:11px; color:#aaa; margin-top:5px;">' +
        _t('NAS의 Panel Comparison Table(PROJECT 시트)에서 읽어옵니다 — 고객사·모델명이 한 번에 채워집니다.',
           'Reads the PROJECT sheet of the Panel Comparison Table on the NAS — fills customer and model at once.') +
        '</div></div>';
    if (window.refreshCustomerDatalist) window.refreshCustomerDatalist();
    setTimeout(function() { const el = document.getElementById('npw-customer'); if (el) el.focus(); }, 50);
}
window._npwCustAC = function(q) {
    const ac = document.getElementById('npw-cust-ac');
    if (!ac) return;
    if (!q) { ac.style.display = 'none'; return; }
    // Drive 캐시 우선(Step5에서 이미 로드된 경우), 없으면 tabData 폴백
    const ab = (window.tabData && window.tabData.addressBook) ||
               (window.AddressBook && window.AddressBook.load && window.AddressBook.load()) || [];
    const seen = {};
    const hits = [];
    ab.forEach(function(r) {
        const c = (r.company || r.고객사 || '').trim();
        if (c && !seen[c] && c.toLowerCase().indexOf(q.toLowerCase()) >= 0) { seen[c] = 1; hits.push(c); }
    });
    if (!hits.length) { ac.style.display = 'none'; return; }
    ac.style.display = '';
    ac.innerHTML = hits.slice(0, 8).map(function(c) {
        return '<div onclick="document.getElementById(\'npw-customer\').value=\'' + c.replace(/'/g, "\\'") + '\'; document.getElementById(\'npw-cust-ac\').style.display=\'none\';" ' +
            'style="padding:7px 12px; cursor:pointer;" onmouseover="this.style.background=\'#f0f7ff\'" onmouseout="this.style.background=\'\'">' + c + '</div>';
    }).join('');
};
function _collectStep3() {
    const el = document.getElementById('npw-customer');
    window._npwData = window._npwData || {};
    window._npwData.customer = el ? el.value.trim() : '';
}
function _validateStep3() {
    const el = document.getElementById('npw-customer');
    const v = ((el || {}).value || '').trim();
    if (!v) { alert(_t('고객사>프로젝트명을 입력해주세요. (예: LNW>STELLAR32)',
                       'Please enter Customer>Project. (e.g. LNW>STELLAR32)')); return false; }
    // 📛 [2026-11-25 사용자 제보 "고객사 명만 표시하니까 프로젝트명을 누락하는 경우가 많음"]
    //    목록(datalist)에는 고객사 이름만 있어서, 고르고 그대로 [다음]을 누르면 `LNW` 한 단어가 파일명이 됐다
    //    (같은 고객사의 다른 프로젝트와 파일명이 겹친다). → `>` 뒤 프로젝트명이 없으면 막는다.
    const gt = v.lastIndexOf('>');
    if (gt <= 0 || !v.slice(gt + 1).trim()) {
        alert(_t('프로젝트명이 빠졌습니다 — 고객사 뒤에 >프로젝트명을 이어 적어주세요. (예: ' + (gt > 0 ? v.slice(0, gt) : v) + '>STELLAR32)',
                 'The project name is missing — append >Project after the customer. (e.g. ' + (gt > 0 ? v.slice(0, gt) : v) + '>STELLAR32)'));
        if (el) {
            if (gt < 0) el.value = v + '>';
            el.focus();
            try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* 일부 입력칸은 지원 안 함 */ }
        }
        return false;
    }
    return true;
}
// 📛 [2026-11-25] 목록에서 고객사를 **고른 순간** `>` 를 붙여 커서를 뒤에 둔다 — 프로젝트명을 이어 적으라는 신호.
//    타이핑(insertText) 중에는 건드리지 않는다(쓰는 도중 글자가 끼어들면 안 된다).
window._npwCustPicked = function (el, ev) {
    if (!el || (ev && ev.inputType && ev.inputType !== 'insertReplacementText')) return;
    const v = String(el.value || '').trim();
    if (!v || v.indexOf('>') !== -1) return;
    const opts = document.getElementById('customer-options');
    const hit = opts && [].some.call(opts.options || [], function (o) { return String(o.value || '').trim() === v; });
    if (!hit) return;
    el.value = v + '>';
    try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) { /* 무시 */ }
};

// ─── Step 4: 고객 모델명 + KTK PN ─────────────────────────────────────
function _renderStep4(body) {
    const model  = (window._npwData && window._npwData.model)  || _prefill.model  || '';
    const ktkpn  = (window._npwData && window._npwData.ktkpn)  || _prefill.ktkpn  || '';
    // 💡 [2026-10-22 사용자 요청] 고객 모델명은 **필수가 아니다.** 모델이 여럿일 때
    //    어느 것으로 파일명을 만들지 답이 없어서, 그 기준을 Step 2의 `고객사>프로젝트명`
    //    한 칸으로 옮겼다(js/04k `_draftRequiredMissing` 주석 참고).
    body.innerHTML = '<div style="font-size:13px; font-weight:bold; color:#333; margin-bottom:12px;">고객 모델명' +
        ' <span style="font-weight:normal; font-size:11px; color:#888;">(' + _t('선택', 'optional') + ')</span></div>' +
        '<input id="npw-model" type="text" placeholder="' + _t('예: STELLAR32, KV-43XH8596', 'e.g. STELLAR32, KV-43XH8596') + '" value="' + _esc(model) + '" ' +
        'style="width:100%; box-sizing:border-box; padding:10px 14px; font-size:15px; border:1.5px solid #a5c8f0; border-radius:8px;">' +
        // 🐛 [2026-10-21 수정] 예전엔 여기 빨간 * 가 붙어 있는데 _validateStep4는 검사하지 않았고,
        //    안내문은 "비워둬도 된다"면서 저장 게이트는 막았다 — 마법사를 KTK PN 없이 끝내면 끝나자마자
        //    자동저장이 alert으로 튕기고 프로젝트가 생성되지 않았다(세 안내가 서로 모순이었다).
        //    이제 비워두면 임시(MP(EC))로 등록되고, KTK PN은 DV 승격 때 요구한다.
        '<div style="font-size:13px; font-weight:bold; color:#333; margin:16px 0 8px;">' + _t('KTK PN_모델명', 'KTK PN_Model') +
        ' <span style="font-weight:normal; font-size:11px; color:#888;">(' + _t('선택', 'optional') + ')</span></div>' +
        '<div style="font-size:11.5px; color:#888; margin-bottom:8px;">' + _t('형식', 'Format') + ': <code style="background:#f8f9fa;padding:1px 5px;border-radius:3px;">502574_MAIN>KTS320DPS01,LNW</code></div>' +
        // 💡 [2026-10-21 신규] 사내 명명 규칙(KORTEK Model name Descriptions V10)대로 한 글자씩
        //    골라 모델명을 만들어 주는 보조 창(js/45). 규칙을 외우지 않아도 되고, 규칙이 개정되면
        //    그 파일의 표만 고치면 된다.
        '<div style="display:flex; gap:6px; align-items:stretch;">' +
        '<input id="npw-ktkpn" type="text" placeholder="' + _t('예: 502574_MAIN>KTS320DPS01,LNW', 'e.g. 502574_MAIN>KTS320DPS01,LNW') + '" value="' + _esc(ktkpn) + '" ' +
        'style="flex:1; min-width:0; box-sizing:border-box; padding:10px 14px; font-size:14px; border:1.5px solid #a5c8f0; border-radius:8px; font-family:monospace;">' +
        '<button type="button" onclick="window._mnbOpen && window._mnbOpen(\'npw-ktkpn\')" ' +
        'onmouseover="this.style.background=\'#d8f0d8\';" onmouseout="this.style.background=\'#eaf7ea\';" ' +
        'title="' + _t('사내 규칙대로 KORTEK 모델명을 만들어 넣습니다', 'Build a KORTEK model name by the in-house rule') + '" ' +
        'style="flex-shrink:0; padding:0 12px; background:#eaf7ea; color:#1f6a3a; border:1.5px solid #a8dab8; border-radius:8px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap; transition:background .15s;">🧩 ' +
        _t('모델명 만들기', 'Build name') + '</button>' +
        // 🏭 [2026-11-24] 이미 코드가 있으면 SAP 에서 찾아 넣는다(_sapPnFind, 이 파일 맨 아래 — Summary 모델 카드와 같은 함수)
        '<button type="button" onclick="window._sapPnFind && window._sapPnFind(document.getElementById(\'npw-ktkpn\'), (document.getElementById(\'npw-model\') || {}).value)" ' +
        'title="' + _t('이미 채번된 KTK PN 이 있으면 SAP 에서 찾아 넣습니다(6자리 코드 또는 모델명 일부)', 'Look up an existing KTK PN in SAP (6-digit code or part of the model name)') + '" ' +
        'class="ep-theme-hover-btn" style="flex-shrink:0; padding:0 12px; background:#e0f5f7; color:#00707d; border:1.5px solid #a3d9e0; border-radius:8px; font-size:12px; font-weight:bold; cursor:pointer; white-space:nowrap;">🏭 ' +
        _t('SAP 에서 찾기', 'Find in SAP') + '</button></div>' +
        '<div style="font-size:11px; color:#888; margin-top:6px; line-height:1.5;">' +
        _t('※ 아직 채번 전(RFQ·견적·문의 단계)이면 비워두세요 — 🟢 <b>MP(EC)(임시)</b>로 등록되어 바로 메일 자동매칭 후보가 됩니다. 🔵 DV로 승격할 때 입력하면 됩니다.',
           '※ Leave it empty if the part number does not exist yet (RFQ / quote / inquiry stage) — the project is registered as 🟢 <b>MP(EC)</b> (draft) and joins mail auto-matching right away. Fill it in when promoting to 🔵 DV.') + '</div>';
    setTimeout(function() { const el = document.getElementById('npw-model'); if (el) el.focus(); }, 50);
}
function _collectStep4() {
    window._npwData = window._npwData || {};
    window._npwData.model = (document.getElementById('npw-model') || {}).value || '';
    window._npwData.ktkpn = (document.getElementById('npw-ktkpn') || {}).value || '';
}
function _validateStep4() {
    return true;   // 고객 모델명·KTK PN 모두 선택 입력 — 막지 않는다(2026-10-22)
}

// ─── Step 5: 담당자 + 메일 키워드 ────────────────────────────────────
//    주소록은 Google Drive에서 로딩: AddressBook.loadFromDrive() 우선, 없으면 tabData.addressBook 폴백
function _buildPmHtml() {
    const pm  = (window._npwData && window._npwData.pm)  || _prefill.assignee || '';
    const kws = (window._npwData && window._npwData.keywords) || (_prefill.keywords ? _prefill.keywords.join(', ') : '');
    return '<div style="font-size:13px; font-weight:bold; color:#333; margin-bottom:8px;">프로젝트 담당자 <span style="color:#e03131;">*</span></div>' +
        // 🆕 [2026-10-07] 긴 드롭다운 대신 이름 일부(예: "박용" → "박용훈")만 쳐도 좁혀지는 자동완성으로
        //    교체 — Summary 탭 담당자(sum-pm)와 동일한 전역 부품(attachAddressAutocomplete) 재사용.
        //    주소록에 없는 이름도 그대로 입력해 쓸 수 있음(기존 "직접 입력" 칸과 동일하게 동작).
        '<input id="npw-pm" type="text" autocomplete="off" value="' + _esc(pm) + '" placeholder="' +
        _t('이름 일부만 입력해도 찾습니다', 'Type part of the name to search') + '" ' +
        'style="width:100%; box-sizing:border-box; padding:9px 12px; font-size:14px; border:1.5px solid #a5c8f0; border-radius:8px; background:#fff;">' +
        '<div style="font-size:11.5px; color:#888; margin:4px 0 0 2px;">주소록에 없으면 입력한 이름 그대로 사용됩니다.</div>' +
        '<div style="font-size:13px; font-weight:bold; color:#333; margin:18px 0 8px;">메일 키워드 <span style="font-size:11px; color:#aaa; font-weight:normal;">(선택)</span></div>' +
        '<div style="font-size:11.5px; color:#888; margin-bottom:8px;">이 프로젝트로 메일을 자동 매칭할 키워드. 쉼표로 구분.</div>' +
        '<input id="npw-kw" type="text" placeholder="' + _t('예: S32, STELLAR, 에스삼투', 'e.g. S32, STELLAR, ESSAMTU') + '" value="' + _esc(kws) + '" ' +
        'style="width:100%; box-sizing:border-box; padding:10px 14px; font-size:13px; border:1.5px solid #a5c8f0; border-radius:8px;">';
}
async function _renderStep5(body) {
    // 로딩 중 표시
    body.innerHTML = '<div style="text-align:center; padding:30px; color:#888; font-size:13px;">⏳ 주소록을 Drive에서 불러오는 중...</div>';
    let ab = [];
    try {
        // 1) Drive에서 최신 주소록 로드
        if (window.AddressBook && window.AddressBook.loadFromDrive) {
            const driveList = await window.AddressBook.loadFromDrive();
            if (driveList && driveList.length) {
                ab = driveList;
                // tabData에도 반영
                if (window.tabData) window.tabData.addressBook = driveList;
            }
        }
        // 2) Drive 실패 시 tabData 폴백
        if (!ab.length) ab = (window.tabData && window.tabData.addressBook) || [];
    } catch(e) {
        console.warn('[npw Step5] 주소록 Drive 로딩 실패:', e);
        ab = (window.tabData && window.tabData.addressBook) || [];
    }
    body.innerHTML = _buildPmHtml();
    // 🆕 담당자 입력칸에 이름 자동완성 연결 (isMulti=false — 한 명만)
    const pmInput = document.getElementById('npw-pm');
    if (pmInput && window.attachAddressAutocomplete) window.attachAddressAutocomplete(pmInput, null, false);
}
function _collectStep5() {
    window._npwData = window._npwData || {};
    window._npwData.pm = ((document.getElementById('npw-pm') || {}).value || '').trim();
    window._npwData.keywords = (document.getElementById('npw-kw') || {}).value || '';
}
function _validateStep5() {
    const pm = ((document.getElementById('npw-pm') || {}).value || '').trim();
    if (!pm) { alert(_t('프로젝트 담당자를 입력해주세요.', 'Please enter the project owner.')); return false; }
    return true;
}

// ─── collect / validate dispatch ─────────────────────────────────────
function _collect() {
    if (_step === 1) _collectStep1();
    else if (_step === 2) _collectStep2();
    else if (_step === 3) _collectStep3();
    else if (_step === 4) _collectStep4();
    else if (_step === 5) _collectStep5();
}
function _validate() {
    if (_step === 2) return _validateStep2();
    if (_step === 3) return _validateStep3();
    if (_step === 4) return _validateStep4();
    if (_step === 5) return _validateStep5();
    return true;
}

// ─── 완료: Summary 필드 채움 ─────────────────────────────────────────
function _fillSummaryFields() {
    const d = window._npwData || {};
    const setVal = function(id, val) {
        const el = document.getElementById(id);
        if (!el || val === undefined || val === null) return;
        el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    // 필수 필드
    setVal('sum-customer',      d.customer  || '');
    setVal('sum-pm',            d.pm        || '');
    setVal('sum-mail-keywords', d.keywords  || '');
    // 다중 모델 카드 — 마법사 pre-fill 값을 첫 번째 카드에 반영
    (function() {
        if (!window.tabData) window.tabData = {};
        const ktkRaw = d.ktkpn || '';
        const us = ktkRaw.indexOf('_');
        window.tabData.projectModels = [{
            unitId: (window.getMcUnits && window.getMcUnits().length) ? window.getMcUnits()[0] : '',
            고객모델명: d.model || '',
            프로젝트코드: d.projectCode || '',
            프로젝트명칭: d.projectName || '',
            KTKPN: us === -1 ? ktkRaw : ktkRaw.slice(0, us),
            KTK모델명: us === -1 ? '' : ktkRaw.slice(us + 1)
        }];
        if (window.renderProjectModels) window.renderProjectModels();
    })();

    // 🐛 [2026-10-07 버그 수정] sum-pm은 자동완성 "선택" 또는 "포커스 이탈(blur)" 시에만 주소록
    //    dept → projectMeta.팀 자동 감지가 동작하는데(js/22g), 위 setVal은 값만 채울 뿐 그 어느
    //    쪽도 발생시키지 않아 위자드로 만든 프로젝트는 팀이 항상 미지정으로 남던 문제.
    //    blur 핸들러와 동일한 로직(_addrFindByName)을 그대로 재사용해서 직접 채운다.
    if (d.pm) {
        const _pmFirst = d.pm.split(',')[0].trim();
        const _pmPerson = window._addrFindByName ? window._addrFindByName(_pmFirst) : null;
        if (_pmPerson && _pmPerson.dept) {
            window.projectMeta = window.projectMeta || {};
            window.projectMeta.팀 = _pmPerson.dept;
        }
    }

    // 🐛 [2026-10-07 버그 수정] 위 setVal('sum-pm', ...)이 발생시킨 input 이벤트가 이름 자동완성
    //    추천 박스를 띄우는데, 사람이 연 게 아니라 닫힐 계기(blur)가 없어 화면 어딘가(보통 탭을
    //    이동한 뒤라 좌상단)에 계속 떠 있던 문제 — 프로그램적으로 값을 채운 직후엔 항상 닫아준다.
    const _acDropdown = document.getElementById('addr-autocomplete-dropdown');
    if (_acDropdown) _acDropdown.style.display = 'none';

    // PROTO Start (시작일)
    if (d.startDate) {
        const dateEl = document.getElementById('sum-ms-plan-protostart');
        if (dateEl) {
            dateEl.value = d.startDate;
            dateEl.removeAttribute('readonly');
            dateEl.dispatchEvent(new Event('input', { bubbles: true }));
            dateEl.dispatchEvent(new Event('change', { bubbles: true }));
            dateEl.setAttribute('readonly', '');
        }
    }

    // 📅 [2026-11-25] 그룹웨어에서 가져온 개발 계획 → Summary 마일스톤 **계획** 줄(기획Start 는 위에서 이미).
    //    실적 줄은 건드리지 않는다. 빈 단계는 비운 채로 둔다(지어내지 않는다).
    if (d.devPlan && d.devPlan.schedule) {
        Object.keys(d.devPlan.schedule).forEach(function (stage) {
            if (stage === '기획Start' && d.startDate) return;   // 사람이 2단계에서 고친 시작일이 이긴다
            const el = document.querySelector('#sum-milestone-body input[data-stage="' + stage + '"][data-field="date"]');
            if (!el) return;
            el.value = d.devPlan.schedule[stage];
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        if (window.sumRecalcDevDays) window.sumRecalcDevDays();
    }

    // 프로젝트 상태 (DV or MP(EC))
    // 💡 [2026-10-21 신규] KTK PN을 비운 채 끝냈으면 DV(정식)로 둘 수 없다 — 그대로 두면
    //    바로 아래 자동저장이 "KTK PN_모델명 필수"로 막혀 프로젝트가 아예 안 만들어진다.
    //    임시(MP(EC))로 내려서 등록 자체는 성립시키고, 사람에게 그 사실과 승격 방법을 알린다.
    //    (메일 경유 진입은 _npwOpen이 이미 'MP(EC)'를 넘기므로 여기선 바뀌지 않는다.)
    let _effStatus = _status;
    if (!_effStatus && !String(d.ktkpn || '').trim()) {
        _effStatus = 'MP(EC)';
        // _applyToSummary가 이 함수를 100ms·1800ms 두 번 부르므로(참조 엑셀 덮어쓰기 방어) 안내는 1회만
        if (window.showToast && !window._npwDraftNoticeShown) window.showToast(_t(
            '🟢 KTK PN이 없어 임시(MP(EC))로 등록합니다 — 메일 자동매칭에는 바로 포함됩니다. PN이 나오면 Summary 탭에서 입력 후 🔵 DV로 바꾸세요.',
            '🟢 Registered as draft MP(EC) since the KTK PN is empty — mail auto-matching already includes it. Enter the PN in the Summary tab, then switch to 🔵 DV.'), 'info', 7000);
        window._npwDraftNoticeShown = true;
    }
    const statusEl = document.getElementById('sum-project-status');
    if (statusEl) {
        statusEl.value = _effStatus;
        statusEl.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // MC Table 구분자 초기화
    const units = d.mcUnits || [];
    if (units.length && window.tabData) {
        // 🐛 [2026-10-07 버그 수정] getMcUnits()/mcNormalizeAfterLoad()가 실제로 보는 필드는
        //    tabData.mcRevisionsByUnit가 아니라 tabData.mcUnits(평평한 배열)다 — 이걸 안 채워서
        //    저장 후 재로드하면 "구분자 없음"으로 판정되어 이름 짓기 팝업이 다시 뜨던 버그.
        window.tabData.mcUnits = units.slice();
        if (!window.tabData.mcRevisionsByUnit) window.tabData.mcRevisionsByUnit = {};
        units.forEach(function(u) {
            if (!window.tabData.mcRevisionsByUnit[u]) window.tabData.mcRevisionsByUnit[u] = {}; // 다른 곳과 동일하게 객체(리비전명→행)
        });
        // 🐛 [2026-10-22 버그수정, 사용자 제보 "새 프로젝트로 등록하면 참조 엑셀을 기본으로 가져오는데
        //    왜 Customer SPEC이 비어 있나"] — 참조 엑셀 적재와 제품구분자 설정이 경합한다.
        //    _npwOpen이 시작한 참조 엑셀 적재는 tabData.briefSpec에 표준 서식을 넣는데, 그 시점엔
        //    아직 제품구분자가 없어서 briefSpecByUnit의 **빈 키('')** 쪽에 담긴다.
        //    그런데 바로 아래에서 mcActiveUnit을 'MVD' 등으로 바꾸면 js/43의 bsSyncAlias(force)가
        //    td.briefSpec = briefSpecByUnit['MVD'](=[]) 로 **갈아끼워 표준 서식이 통째로 날아간다.**
        //    → 구분자를 세우기 전에, 지금 들고 있는 서식을 첫 구분자 자리에 먼저 옮겨 심는다.
        if (units[0]) {
            try {
                var _bsStore = window.tabData.briefSpecByUnit = window.tabData.briefSpecByUnit || {};
                var _hasRows = function(a) {
                    return Array.isArray(a) && a.some(function(r) {
                        return r && (String(r.type || '').trim() || String(r.sub || '').trim());
                    });
                };
                if (!_hasRows(_bsStore[units[0]])) {
                    // 지금 화면이 들고 있는 것 → 그래도 없으면 다른 키에 담긴 것(보통 빈 키 '')에서 가져온다
                    var _src = _hasRows(window.tabData.briefSpec) ? window.tabData.briefSpec : null;
                    if (!_src) {
                        Object.keys(_bsStore).forEach(function(k) {
                            if (!_src && k !== units[0] && _hasRows(_bsStore[k])) _src = _bsStore[k];
                        });
                    }
                    if (_src) _bsStore[units[0]] = _src.slice();
                }
            } catch (e) { console.warn('[새 프로젝트] Customer SPEC 서식 이관 실패(무시):', e); }
            window.mcActiveUnit = units[0];
        }
        if (window.mcRenderUnitTabs) window.mcRenderUnitTabs(); // 🐛 존재하지 않던 함수명(renderMcTabs) 수정
    }

    // 필수필드 하이라이트 갱신
    if (window._checkAllRequiredFields) window._checkAllRequiredFields();

    // dirty 표시 (저장 필요 상태)
    if (window._markDirty) window._markDirty();
}

function _applyToSummary() {
    // Summary 탭으로 전환
    if (window.switchTabTo) window.switchTabTo('tab-summary');
    else {
        const btn = document.querySelector('[data-tab="tab-summary"]');
        if (btn) btn.click();
    }

    // 🆕 [2026-11-23] 보관함 "새 프로젝트 제안"(js/14c)에서 열었으면, 등록(첫 저장)이 성공한 뒤 그 카드들을 재판정한다.
    //    콜백은 **지금** 받아 둔다 — 바로 뒤 _npwClose 가 비우기 때문(취소한 마법사의 콜백이 다음 마법사에 남지 않게).
    const _onCreated = window._npwOnCreated; window._npwOnCreated = null;
    setTimeout(function() {
        _fillSummaryFields();
        // 🆕 [2026-10-07] 필수 정보 입력 완료 직후 자동 저장 — 비밀번호 확인은 saveToGoogleDrive
        //    내부(_saveToGoogleDriveRaw, 신규 파일 생성 시점)에서 그대로 진행되고, 통과하면 바로 저장됨.
        const _sp = window.saveToGoogleDrive ? window.saveToGoogleDrive() : null;
        if (_onCreated && _sp && _sp.then) {
            _sp.then(function(ok) { if (ok !== false) { try { _onCreated(); } catch (e) { console.warn('[새 프로젝트] 등록 후 처리 실패:', e); } } },
                     function(e) { console.warn('[새 프로젝트] 저장 실패 — 등록 후 재판정 안 함:', e); });
        }
    }, 100);
    // 🐛 [2026-10-07] 참조 엑셀 자동 가져오기(_npwOpen에서 시작)가 이 시점까지 안 끝났을 경우를 대비한
    //    안전장치 — 참조 엑셀의 Summary 시트 값(보통 빈 템플릿)이 뒤늦게 적용되어 방금 입력한 값을
    //    덮어쓰는 것을 막기 위해, 넉넉한 지연 후 위자드 입력값으로 한 번 더 확정한다.
    setTimeout(_fillSummaryFields, 1800);
}

// ─── 공개 API ─────────────────────────────────────────────────────────
// 📅 [2026-11-25] 그룹웨어 개발 계획 가져오기(아래 _npwDevPlanOpen)가 쓰는 입구 둘 —
//    지금 단계 칸을 먼저 담고(사람이 친 값이 날아가지 않게) 값을 얹은 뒤 다시 그린다.
window._npwCollectNow = function () { _collect(); };
window._npwRerender = function () { _renderStep(); };

/**
 * 위자드 열기
 * @param {object} prefill - AI 추출 등으로 pre-fill할 데이터 { customer, model, startDate, assignee, keywords, mcUnits, ktkpn }
 * @param {string} statusVal - 완료 시 설정할 완료여부 값 (''=DV 기본, 'MP(EC)'=임시)
 */
window._npwOpen = function(prefill, statusVal) {
    _ensureModal();
    _step   = 1;
    _prefill = prefill || {};
    _status  = statusVal || '';
    window._npwData = {};
    window._npwDraftNoticeShown = false; // "임시로 등록됨" 안내는 마법사 1회당 한 번만
    document.getElementById('npw-modal').style.display = '';
    if (window.bringModalToFront) window.bringModalToFront('npw-modal');   // 이미 열려 다른 창 뒤에 있어도 앞으로
    _renderStep();

    // 🐛 [2026-10-07 버그 수정] 위자드가 생기면서 "참조 엑셀 가져오기" 팝업이 건너뛰어져, Gantt/Customer
    //    SPEC의 컬럼 구조(colIdx)가 세팅되지 않아 행 추가 자체가 불가능해지는 문제가 있었다 — 이미
    //    드라이브에 연동돼 있으면 위자드를 여는 동시에 참조 엑셀을 조용히 함께 불러온다
    //    (미연동이면 매번 "연동하시겠습니까?" 확인창이 뜨는 걸 피하기 위해 평소처럼 건너뜀).
    const _tokenObj = (typeof gapi !== 'undefined' && gapi.client) ? gapi.client.getToken() : null;
    const _hasToken = !!((_tokenObj && _tokenObj.access_token) || window.googleAccessToken);
    //    ⚠️ [2026-11-04] silent=true 로 부른다 — NAS 모드에선 참조 엑셀(구글 시트)을 가져올 수
    //    없는데, 위자드를 열 때마다 사람에게 알릴 일은 아니다(자동 호출이라 사람이 요청한 적이 없다).
    //    조용히 건너뛰는 판단은 autoImportReferenceExcel() 안에 있다.
    if (_hasToken && window.autoImportReferenceExcel) window.autoImportReferenceExcel(true);
};

/**
 * 🏷 [2026-10-22] 사내 프로젝트 사전에서 고르기 → 고객사·모델명·메일키워드 pre-fill.
 * 모델명은 Step 4 칸이라 지금은 _npwData 에만 담아두고, 그 단계로 가면 그대로 뜬다
 * (_renderStep4 가 _npwData.model 을 먼저 본다).
 */
window._npwPickFromDict = function() {
    if (!window._ppOpenPicker) {
        alert(_t('사내 프로젝트 목록을 불러올 수 없습니다 — 문서 저장소 설정을 확인해주세요.',
                 'Cannot load the in-house project list — check the document store settings.'));
        return;
    }
    window._ppOpenPicker(function(p) {
        window._npwData = window._npwData || {};
        var _nz = function(x) { return String(x || '').toLowerCase().replace(/[^0-9a-z가-힣]+/g, ''); };
        var cust = document.getElementById('npw-customer');
        // 🐛 [2026-11-23 실사고 — 보관함 제안으로 연 K27 마법사] 사전에서 고르면 이미 채워진 값을 **덮어썼다**:
        //    고객사 'LNW>K27' → 'LNW', 메일 키워드 'K27, 502246' → 'K, 27, T215HVN01.1, KM270EUG-SBEA27 ×3'.
        //    'K27' 모델명이 사전엔 'K 27' 로 적혀 있어 **띄어쓰기로 쪼개진** 'K'·'27' 이 키워드가 됐고, '27' 하나로는
        //    27인치 메일이 전부 걸린다. → 이미 '고객사>…' 로 채워져 있으면 고객사는 그대로 두고, 키워드는 **합친다**,
        //    모델명은 통째로(+띄어쓰기 없앤 꼴)만, 3자 미만·숫자만인 토큰은 버린다, 같은 PN 은 한 번만.
        var curCust = (cust && cust.value.trim()) || window._npwData.customer || _prefill.customer || '';
        var keepCust = p.customer && curCust && curCust.toLowerCase().indexOf(String(p.customer).toLowerCase() + '>') === 0;
        if (cust && p.customer && !keepCust) {
            cust.value = p.customer;
            cust.dispatchEvent(new Event('input', { bubbles: true }));
        }
        window._npwData.customer = keepCust ? curCust : (p.customer || (cust ? cust.value : ''));
        var curModel = window._npwData.model || _prefill.model || '';
        var dictModel = p.model || p.name || '';
        window._npwData.model = (curModel && _nz(curModel) === _nz(dictModel)) ? curModel : dictModel;
        // 메일 키워드 씨앗 — 지금 있는 키워드 + 모델명(통째·붙여 쓴 꼴) + 채택(●) 패널 PN. 다음 분석부터 바로 쓰인다.
        var curKw = window._npwData.keywords || (Array.isArray(_prefill.keywords) ? _prefill.keywords.join(', ') : (_prefill.keywords || ''));
        var kw = [], seen = {};
        // 거르기(3자 미만·숫자만)는 **사전에서 새로 들어오는 토큰에만** — 이미 있던 키워드(관리번호 502246 같은)는 그대로 둔다
        var add = function(t, keepAsIs) {
            t = String(t || '').trim(); var n = _nz(t);
            if (!t || !n || seen[n]) return;
            if (!keepAsIs && (n.length < 3 || /^\d+$/.test(n))) return;
            seen[n] = 1; kw.push(t);
        };
        String(curKw).split(',').forEach(function(t) { add(t, true); });
        add(dictModel); if (/\s/.test(dictModel)) add(String(dictModel).replace(/\s+/g, ''));
        (p.panels || []).forEach(function(x) { if (x.chosen && kw.length < 12) add(x.pn); });
        window._npwData.keywords = kw.join(', ');
        if (window.showToast) window.showToast(_t(
            '🏷 "' + p.name + '" 을(를) 가져왔습니다 — 모델명과 메일 키워드는 다음 단계에 채워집니다.',
            '🏷 Loaded "' + p.name + '" — model and mail keywords are filled in the next steps.'), 'info', 5000);
    });
};

window._npwClose = function() {
    window._npwOnCreated = null;   // 취소·닫기 — 보관함 제안의 "등록 후 재판정" 콜백을 남기지 않는다
    const m = document.getElementById('npw-modal');
    if (m) m.style.display = 'none';
};

window._npwNext = function() {
    _collect();
    if (!_validate()) return;
    if (_step === _TOTAL) {
        // 완료
        _applyToSummary();
        window._npwClose();
        if (window.showToast) window.showToast(window._t('✅ 프로젝트 정보를 입력했습니다. 자동 저장 중...', '✅ Project info filled in. Auto-saving...'), 'success', 4000);
        return;
    }
    _step++;
    _renderStep();
};

window._npwPrev = function() {
    _collect();
    if (_step > 1) { _step--; _renderStep(); }
};

// ─── "새 프로젝트 추가" 버튼 후킹 ────────────────────────────────────
//    원래 startNewProject()를 래핑: confirm 후 화면 초기화 → 위자드 열기
const _origStartNewProject = window.startNewProject;
window.startNewProject = function() {
    const msg = _en()
        ? 'Clear all data and start a new project?\n(Unsaved changes will be lost)'
        : '현재 화면의 내용을 모두 지우고(간트/Summary/Customer SPEC/M.C Table/Address 포함) 새 프로젝트를 시작하시겠습니까?\n(저장하지 않은 변경사항은 사라집니다)';
    if (!confirm(msg)) return;
    if (window._openAsNewSheet) window._openAsNewSheet('new_' + Date.now(), null, null);
    if (window._resetToBlankNoConfirm) window._resetToBlankNoConfirm(true);
    // 위자드 열기 (DV 상태로)
    window._npwOpen({}, '');
};

// ─── AI 추출 함수 (미분류 메일 → 새 프로젝트 pre-fill) ───────────────
/**
 * Gemini API로 메일 내용에서 프로젝트 필드 추출
 * @param {object} mailRecord - _msResults의 메일 레코드
 * @returns {Promise<object>} prefill 데이터
 */
window._npwExtractFromMail = async function(mailRecord) {
    if (!mailRecord) return {};
    const r = mailRecord;
    const body = r.body || r.mailBody || r.rawBody || '';
    const prompt = [
        '다음 메일 정보에서 새 프로젝트 등록에 필요한 정보를 추출해주세요.',
        '',
        '[메일 정보]',
        '제목: ' + (r.subject || '(없음)'),
        '발신: ' + (r.from || '(없음)'),
        (r.matchReason ? '이전 AI 판단 근거: ' + r.matchReason : ''),
        '본문(앞 800자):',
        body.slice(0, 800),
        '',
        '아래 JSON 형식으로만 응답하세요. 정보가 없거나 불확실하면 빈 값("")으로 두세요:',
        '{',
        '  "customer": "고객사명 (회사/브랜드명)",',
        '  "model": "고객 모델명 (영숫자 제품코드)",',
        '  "startDate": "YYYY-MM-DD 또는 빈값",',
        '  "assignee": "담당자 이름 추정 또는 빈값",',
        '  "keywords": ["키워드1", "키워드2"],',
        '  "mcUnits": ["MAIN", "UPR"]   // BTN/MAIN/UPR/TPR 중 메일에서 언급된 것',
        '}',
    ].filter(Boolean).join('\n');

    try {
        // 💡 [버그 수정] 이전엔 callAiBackend({ prompt, maxTokens }) 형태로 호출 — apiKey가 객체로 들어가
        //    GAS 서버에 인증 없이 요청 → 항상 실패 → {} 반환. 올바른 시그니처로 수정.
        const apiKey = window.getActiveAiKey && window.getActiveAiKey();
        if (!apiKey) { console.warn('[npw] AI API 키 없음 — 추출 스킵'); return {}; }
        const result = await window.callAiBackend(apiKey, prompt, {});
        const text = (result && result.ok && result.data && result.data.result &&
            result.data.result.candidates && result.data.result.candidates[0] &&
            result.data.result.candidates[0].content &&
            result.data.result.candidates[0].content.parts &&
            result.data.result.candidates[0].content.parts[0].text) || '';
        const jsonStr = text.match(/\{[\s\S]*\}/);
        if (jsonStr) return JSON.parse(jsonStr[0]);
    } catch (e) {
        console.warn('[npw] AI 추출 실패:', e);
    }
    return {};
};

})();

// ─────────────────────────────────────────────────────────────────────────────
// 🏭 [2026-11-24 사용자 요청] "이미 코드가 있으면 SAP 에서 KTK PN_모델명을 찾게" — 새 프로젝트 마법사 4단계와
//    Summary 모델 카드가 **같은 함수**(`_sapPnFind`)를 쓴다. AI 0회, SAP 은 **읽기만**:
//      · 6자리 숫자가 있으면 그 자재를 ZMM009 로 조회(`/sap-material-rows`) — 내역(MAKTX) 하나
//      · 아니면 자재내역에 그 글자가 든 자재 목록(`/sap-material-pattern`, `*글자*`) — 사람이 하나 고른다
//    고른 값은 사내 형식 그대로 `코드_내역`(예 502574_MAIN>KTS320DPS01,LNW)으로 칸에 넣는다.
//    ⚠️ 자동으로 고르지 않는다 — 1건이어도 목록으로 보여 주고 사람이 누른다(남의 모델 코드가 들어가면
//       메일 매칭·문서 자동값이 전부 그걸 따라간다).
//    ⚠️ SAP 내역 검색은 **대소문자를 가린다** — 영문은 대문자로 바꿔 찾는다(실측: 품목 내역은 대문자).
// ─────────────────────────────────────────────────────────────────────────────
window._sapPnFind = function (target, hint) {
    if (!target) return;
    var en = window._currentLang === 'en';
    var T = function (k, e) { return en ? e : k; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var ov = document.getElementById('sap-pn-find-overlay');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'sap-pn-find-overlay';
        ov.style.cssText = 'position:fixed; inset:0; z-index:100200; pointer-events:none; display:none;';
        ov.innerHTML =
            '<div id="sap-pn-find-box" style="pointer-events:all; position:fixed; left:50%; top:50%; transform:translate(-50%,-50%); width:560px; max-width:94vw; max-height:80vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 10px 30px rgba(0,0,0,.25); overflow:hidden;">'
          +   '<div id="sap-pn-find-drag" style="padding:13px 18px; cursor:grab; display:flex; align-items:center; justify-content:space-between; font-weight:bold; font-size:14px;">'
          +     '<span>🏭 <span id="sap-pn-find-title">' + T('KTK PN_모델명 찾기 — Project list → SAP', 'Find KTK PN_Model — Project list → SAP') + '</span></span>'
          +     '<button type="button" onclick="document.getElementById(\'sap-pn-find-overlay\').style.display=\'none\'" style="width:28px; height:28px; border:1px solid #ddd; border-radius:6px; background:#fff; cursor:pointer; font-size:16px;">✕</button>'
          +   '</div>'
          +   '<div style="padding:12px 16px; display:flex; flex-direction:column; gap:8px; min-height:0; flex:1;">'
          +     '<div style="display:flex; gap:6px;">'
          +       '<input id="sap-pn-find-q" type="text" style="flex:1; min-width:0; height:31px; box-sizing:border-box; padding:0 10px; border:1px solid #cfd8e3; border-radius:6px; font-size:13px;">'
          +       '<button type="button" id="sap-pn-find-go" class="concept-add-row-btn" style="margin:0; height:31px; padding:0 12px;" title="' + T('6자리 숫자가 있으면 코드로, 없으면 내역으로', 'Code if it has 6 digits, otherwise description') + '">🔍 ' + T('찾기', 'Search') + '</button>'
          // 🔤 [2026-11-24 사용자 지적 "내역으로도 PN 을 찾을 수 있어야"] 자동 판단에 맡기지 않고 **내역으로** 를 고를 수 있게 —
          //    내역에 6자리 숫자가 섞여 있으면 자동 판단이 코드로 가 버린다.
          +       '<button type="button" id="sap-pn-find-desc" class="concept-add-row-btn" style="margin:0; height:31px; padding:0 12px;" title="' + T('자재내역(MAKTX)에 이 글자가 든 자재를 찾습니다 — 띄어 쓴 낱말은 순서대로 모두 든 것', 'Materials whose description contains these words, in order') + '">📝 ' + T('내역으로', 'By description') + '</button>'
          +     '</div>'
          +     '<div style="font-size:11.5px; color:#777; line-height:1.5;">' + T('📒 <b>Project list</b> 를 먼저 찾고, 없으면 🏭 SAP 에서 찾습니다. 6자리 KTK PN 이면 그 자재를, 글자면 <b>자재내역</b>에 그 글자가 든 자재를 찾습니다(예: <code>KTS320</code>, <code>MAIN KTS320 LNW</code> — 띄어 쓴 낱말은 순서대로 모두). 내역만으로 찾으려면 📝 내역으로. SAP 을 읽기만 합니다.',
                  'A 6-digit KTK PN finds that material; text finds materials whose <b>description</b> contains it (e.g. <code>MAIN KTS320 LNW</code> — words in order). Use 📝 to force a description search. Read-only.') + '</div>'
          +     '<div id="sap-pn-find-status" style="font-size:12px; color:#555;"></div>'
          +     '<div id="sap-pn-find-list" style="overflow-y:auto; min-height:0; flex:1; border:1px solid #eef1f4; border-radius:6px;"></div>'
          +   '</div>'
          + '</div>';
        document.body.appendChild(ov);
        if (window._makeDraggable) window._makeDraggable('sap-pn-find-box', 'sap-pn-find-drag');
        if (window._bindClickToFront) window._bindClickToFront('sap-pn-find-overlay');
    }
    var q = document.getElementById('sap-pn-find-q'), go = document.getElementById('sap-pn-find-go');
    var status = document.getElementById('sap-pn-find-status'), list = document.getElementById('sap-pn-find-list');
    var cur = String(target.value || '').trim();
    var code0 = (cur.match(/(?:^|[^\d])(\d{6})(?!\d)/) || [])[1];
    q.value = code0 || String(hint || cur || '').trim();
    status.textContent = ''; list.innerHTML = '';
    ov.style.display = 'block';
    if (window.bringModalToFront) window.bringModalToFront('sap-pn-find-overlay');
    setTimeout(function () { q.focus(); q.select(); }, 30);

    var pick = function (m) {
        var v = String(m.MATNR || '').replace(/^0+/, '') + '_' + String(m.MAKTX || '').trim();
        target.value = v;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.dispatchEvent(new Event('change', { bubbles: true }));
        ov.style.display = 'none';
        if (window.showToast) window.showToast('🏭 ' + T('넣었습니다: ', 'Filled: ') + v, 'info');
    };
    // 🔤 내역 패턴 — 띄어 쓴 낱말은 `*` 로 잇는다("MAIN KTS320 LNW" → *MAIN*KTS320*LNW*, 순서대로 모두 든 것).
    //    `code_내역` 을 통째로 붙여 넣었으면 앞의 코드는 떼고 내역만 쓴다.
    var descPattern = function (s, upper) {
        var body = String(s).replace(/^\d{6}_/, '').replace(/^\*+|\*+$/g, '').trim().replace(/\s+/g, '*');
        return '*' + (upper ? body.toUpperCase() : body) + '*';
    };
    // 📒 [2026-11-25 사용자 요청] "Project list 를 먼저 찾고 없으면 SAP 에서" — 사내 제품 목록(js/55 `_plData.rows`)
    //    에는 이미 KTK PN·SAP 내역(`desc`, 예 TPR>KTK238DGS02,LNW)·프로젝트 코드가 있다. 거기서 걸리면 SAP 을
    //    부르지 않는다(SAP 은 수십 초 + 로그인 필요). 낱말 규칙은 앱 공용 검색(_searchMatchAll — 기호 무시·AND).
    //    걸린 게 있어도 [🏭 SAP 에서 찾기] 로 SAP 까지 갈 수 있다(목록에 아직 안 오른 새 자재).
    var plFind = function (s, mode) {
        var rows = ((window._plData || {}).rows || []).filter(function (r) { return r && String(r.ktkPn || '').trim(); });
        if (!rows.length) return [];
        var code = mode === 'desc' ? null : (s.match(/^\D*(\d{6})(?!\d)/) || [])[1];
        var body = String(s).replace(/^\d{6}_/, '');
        var toks = window._searchTokens ? window._searchTokens(body) : body.toLowerCase().split(/\s+/).filter(Boolean);
        var seen = {};
        return rows.filter(function (r) {
            var pn = String(r.ktkPn).trim();
            if (seen[pn + '|' + r.desc]) return false;
            var hit = code ? pn === code
                : (window._searchMatchAll ? window._searchMatchAll([pn, r.desc, r.desc2, r.desc3, r.project, r.customer, r.cabinet, r.type, r.pn].join(' '), toks)
                                          : false);
            if (hit) seen[pn + '|' + r.desc] = 1;
            return hit;
        }).map(function (r) { return { MATNR: String(r.ktkPn).trim(), MAKTX: String(r.desc || '').trim(), _pl: r }; });
    };
    var run = async function (mode) {
        var s = String(q.value || '').trim();
        if (!s) return;
        if (mode !== 'sap') {
            try { if (window.plEnsureLoaded) await Promise.race([window.plEnsureLoaded(false), new Promise(function (r) { setTimeout(r, 4000); })]); } catch (e) { /* 목록을 못 불러와도 SAP 으로 간다 */ }
            var pls = plFind(s, mode);
            if (pls.length) {
                window._sapPnFindRows = pls;
                status.style.color = '#2b8a3e';
                status.innerHTML = '📒 ' + T('Project list 에서 ', 'Project list: ') + pls.length + T('건 — 맞는 것을 눌러 넣으세요. 없으면 ', ' found — click one. Not there? ')
                    + '<a href="#" id="sap-pn-find-tosap" style="color:var(--ui-accent, #00707d); font-weight:bold;">🏭 ' + T('SAP 에서 찾기', 'Search SAP') + '</a>';
                document.getElementById('sap-pn-find-tosap').onclick = function (e) { e.preventDefault(); run(mode === 'desc' ? 'sapdesc' : 'sap'); };
                list.innerHTML = pls.slice(0, 200).map(function (m, i) {
                    var r = m._pl, sub = [r.cabinet, r.customer, r.project, r.type].filter(function (x) { return String(x || '').trim(); }).join(' · ');
                    return '<div data-i="' + i + '" style="padding:7px 10px; border-bottom:1px solid #f0f0f0; cursor:pointer; font-size:12.5px; display:flex; gap:10px;"'
                        + ' onmouseover="this.style.background=\'#f4f8fc\'" onmouseout="this.style.background=\'\'">'
                        + '<b style="font-family:monospace; color:#00707d; flex-shrink:0;">' + esc(m.MATNR) + '</b>'
                        + '<span style="flex:1; min-width:0;">' + esc(m.MAKTX) + '</span>'
                        + '<span style="flex-shrink:0; color:#999; font-size:11px;">' + esc(sub) + '</span></div>';
                }).join('');
                list.onclick = function (e) {
                    var row = e.target.closest('[data-i]');
                    if (row) pick(window._sapPnFindRows[+row.getAttribute('data-i')]);
                };
                return;
            }
        }
        if (mode === 'sapdesc') mode = 'desc';
        var code = mode === 'desc' ? null : (s.match(/^\D*(\d{6})(?!\d)/) || [])[1];
        var patUp = descPattern(s, true), patRaw = descPattern(s, false);
        var url = code ? ('http://127.0.0.1:5000/sap-material-rows?materials=' + encodeURIComponent(code))
                       : ('http://127.0.0.1:5000/sap-material-pattern?pattern=' + encodeURIComponent(patUp));
        list.innerHTML = '';
        status.style.color = '#555';
        status.textContent = '⏳ ' + T('SAP 조회 중… (수십 초 걸릴 수 있습니다)', 'Querying SAP… (may take tens of seconds)')
                           + (code ? '' : '  ' + T('내역 ', 'description ') + patUp);
        go.disabled = true;
        try {
            var r = await fetch(url);
            var d = await r.json().catch(function () { return null; });
            // SAP 내역 검색은 대소문자를 가린다 — 대문자로 0건이고 원래 글자가 달랐으면 원래 글자로 한 번 더
            if (!code && d && d.ok && !(d.materials || []).length && patRaw !== patUp) {
                r = await fetch('http://127.0.0.1:5000/sap-material-pattern?pattern=' + encodeURIComponent(patRaw));
                d = await r.json().catch(function () { return null; });
            }
            if (!d || !d.ok) {
                status.style.color = '#b1432f';
                status.textContent = '⚠️ ' + ((d && d.error) || T('SAP 조회에 실패했습니다 — SAP 이 열려 있는지(로그인) 확인해 주세요.', 'SAP lookup failed — check SAP is open and logged in.'));
                return;
            }
            var mats = (d.materials || []).filter(function (m) { return m && m.MATNR; });
            if (!mats.length) {
                status.style.color = '#b1432f';
                status.textContent = code ? T('Project list 에도, SAP 에도 그 코드의 자재가 없습니다.', 'Not in the Project list nor in SAP.')
                                          : T('Project list 에도, SAP 자재내역에도 그 글자가 없습니다 — 다른 글자로 찾아보세요.', 'Not in the Project list nor in SAP descriptions.');
                return;
            }
            status.textContent = mats.length + T('건 — 맞는 것을 눌러 넣으세요', ' found — click one to fill');
            window._sapPnFindRows = mats;
            list.innerHTML = mats.slice(0, 200).map(function (m, i) {
                return '<div data-i="' + i + '" style="padding:7px 10px; border-bottom:1px solid #f0f0f0; cursor:pointer; font-size:12.5px; display:flex; gap:10px;"'
                    + ' onmouseover="this.style.background=\'#f4f8fc\'" onmouseout="this.style.background=\'\'">'
                    + '<b style="font-family:monospace; color:#00707d; flex-shrink:0;">' + esc(String(m.MATNR).replace(/^0+/, '')) + '</b>'
                    + '<span>' + esc(m.MAKTX || '') + '</span></div>';
            }).join('');
            list.onclick = function (e) {
                var row = e.target.closest('[data-i]');
                if (row) pick(window._sapPnFindRows[+row.getAttribute('data-i')]);
            };
        } catch (e) {
            status.style.color = '#b1432f';
            status.textContent = '⚠️ ' + T('백엔드에 연결하지 못했습니다 — kortek_backend 가 켜져 있는지 확인해 주세요.', 'Could not reach the backend — is kortek_backend running?');
        } finally { go.disabled = false; }
    };
    go.onclick = function () { run('auto'); };
    document.getElementById('sap-pn-find-desc').onclick = function () { run('desc'); };
    q.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); run('auto'); } else if (e.key === 'Escape') ov.style.display = 'none'; };
    if (code0) run('auto');   // 칸에 이미 6자리 코드가 있으면 바로 찾는다(조회만, 넣는 건 사람이 고른다)
};

// ─────────────────────────────────────────────────────────────────────────────
// 📅 [2026-11-25 사용자 요청] "그룹웨어에서 연구개발과제 발의서 또는 프로젝트코드 등록신청서를 찾아서
//    개발 계획을 가져올 수 있는 기능" — 새 프로젝트 마법사 2단계의 🏢 버튼.
//    AI 0회, 그룹웨어는 **읽기만**(백엔드 `/gw/approval/dev-plan-list` · `/gw/approval/dev-plan`, gw_bridge.approval_dev_plan):
//      · 프로젝트코드 등록 신청서 → 본문 표 9칸(PROTO Start~PRA)·프로젝트 코드·명칭·과제리더·고객사
//      · 연구개발과제 발의서   → 첨부 `개발발의서_*.xlsx` 의 기획 Start/Finish·Proto DR·DVR·PRA
//    고르면 미리보기를 보여 주고 **사람이 [적용]** 을 눌러야 들어간다(남의 프로젝트 일정이 조용히 들어가면 안 된다).
//    이미 적은 칸(고객사>프로젝트명·담당자)은 **덮어쓰지 않는다** — 빈 칸만 채운다. 시작일·일정은 문서 값으로.
// ─────────────────────────────────────────────────────────────────────────────
// 일정 단계(Summary 마일스톤 data-stage) → 화면 이름. 데이터 — 백엔드 _DEV_PLAN_CODE_STAGES 와 같은 순서.
window.NPW_DEV_PLAN_STAGES = window.NPW_DEV_PLAN_STAGES || {
    '기획Start': 'PROTO Start', '기획Finish': 'PROTO End', 'ProtoDR': 'DR',
    'ESStart': 'ES Start', 'ESEnd': 'ES End', 'DVR': 'DVR',
    'PPStart': 'PP Start', 'PPEnd': 'PP End', 'PRA': 'PRA'
};
window._npwDevPlanOpen = function () {
    var en = window._currentLang === 'en';
    var T = function (k, e) { return en ? e : k; };
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var BASE = 'http://127.0.0.1:5000';
    var ov = document.getElementById('npw-devplan-overlay');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'npw-devplan-overlay';
        ov.style.cssText = 'position:fixed; inset:0; z-index:100200; pointer-events:none; display:none;';
        ov.innerHTML =
            '<div id="npw-devplan-box" style="pointer-events:all; position:fixed; left:50%; top:50%; transform:translate(-50%,-50%); width:620px; max-width:94vw; max-height:82vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 10px 30px rgba(0,0,0,.25); overflow:hidden;">'
          +   '<div id="npw-devplan-drag" style="padding:13px 18px; cursor:grab; display:flex; align-items:center; justify-content:space-between; font-weight:bold; font-size:14px;">'
          +     '<span>🏢 <span id="npw-devplan-title">' + T('그룹웨어에서 개발 계획 가져오기', 'Import development plan from Groupware') + '</span></span>'
          +     '<button type="button" id="npw-devplan-close" title="' + T('닫기', 'Close') + '" style="width:28px; height:28px; border:1px solid #ddd; border-radius:6px; background:#fff; cursor:pointer; font-size:16px;">✕</button>'
          +   '</div>'
          +   '<div style="padding:12px 16px; display:flex; flex-direction:column; gap:8px; min-height:0; flex:1; overflow-y:auto;">'
          +     '<div style="display:flex; gap:6px;">'
          +       '<input id="npw-devplan-q" type="text" placeholder="' + T('제목에 든 말 (예: S32, OBSIDIAN) — 비우면 최근 문서', 'Words in the title (empty = recent)') + '" style="flex:1; min-width:0; height:31px; box-sizing:border-box; padding:0 10px; border:1px solid #cfd8e3; border-radius:6px; font-size:13px;">'
          +       '<button type="button" id="npw-devplan-go" class="concept-add-row-btn" style="margin:0; height:31px; padding:0 12px;">🔍 ' + T('찾기', 'Search') + '</button>'
          +     '</div>'
          +     '<div style="font-size:11.5px; color:#777; line-height:1.5;">' + T('연구개발과제 발의서(첨부 엑셀) · 프로젝트코드 등록 신청서(본문 표)에서 일정을 읽습니다. 결재 문서는 읽기만 합니다.',
                  'Reads the schedule from the R&D proposal (attached Excel) or the project-code request (body table). Read-only.') + '</div>'
          +     '<div id="npw-devplan-status" style="font-size:12px; color:#555;"></div>'
          +     '<div id="npw-devplan-list" style="overflow-y:auto; min-height:80px; max-height:34vh; border:1px solid #eef1f4; border-radius:6px;"></div>'
          +     '<div id="npw-devplan-preview" style="display:none;"></div>'
          +   '</div>'
          + '</div>';
        document.body.appendChild(ov);
        document.getElementById('npw-devplan-close').onclick = function () { ov.style.display = 'none'; };
        if (window._makeDraggable) window._makeDraggable('npw-devplan-box', 'npw-devplan-drag');
        if (window._bindClickToFront) window._bindClickToFront('npw-devplan-overlay');
    }
    var q = document.getElementById('npw-devplan-q'), go = document.getElementById('npw-devplan-go');
    var status = document.getElementById('npw-devplan-status'), list = document.getElementById('npw-devplan-list');
    var prev = document.getElementById('npw-devplan-preview');
    // 검색어 기본값 — 이미 적은 `고객사>프로젝트명` 의 프로젝트 쪽(없으면 비움 = 최근 문서)
    var d0 = window._npwData || {};
    var cust = String(d0.customer || '').trim();
    q.value = cust.indexOf('>') !== -1 ? cust.slice(cust.lastIndexOf('>') + 1).trim() : '';
    status.textContent = ''; list.innerHTML = ''; prev.style.display = 'none'; prev.innerHTML = '';
    ov.style.display = 'block';
    if (window.bringModalToFront) window.bringModalToFront('npw-devplan-overlay');
    setTimeout(function () { q.focus(); q.select(); }, 30);

    var setErr = function (msg) { status.style.color = '#b1432f'; status.textContent = msg; };
    var oldBackend = function (r) {
        return r.status === 404 ? T('⚠️ 백엔드가 이 기능을 아직 모릅니다 — kortek_backend 를 재시작해 주세요(업데이트 후 1회).',
                                    '⚠️ The backend does not know this yet — restart kortek_backend once after updating.') : '';
    };
    var ensureLogin = async function () {
        if (!window._gwEnsureLogin) return { ok: true };
        return await window._gwEnsureLogin(function (m) { status.style.color = '#555'; status.textContent = m; });
    };
    var search = async function () {
        list.innerHTML = ''; prev.style.display = 'none';
        status.style.color = '#555';
        status.textContent = '⏳ ' + T('그룹웨어 결재함 조회 중…', 'Searching groupware approvals…');
        go.disabled = true;
        try {
            var lg = await ensureLogin();
            if (!lg.ok) { setErr(lg.message || T('그룹웨어 로그인이 필요합니다.', 'Groupware sign-in required.')); return; }
            var r = await fetch(BASE + '/gw/approval/dev-plan-list?keyword=' + encodeURIComponent(String(q.value || '').trim()));
            if (!r.ok) { setErr(oldBackend(r) || ('⚠️ HTTP ' + r.status)); return; }
            var d = await r.json();
            if (!d.ok) { setErr('⚠️ ' + (d.message || T('조회 실패', 'Failed'))); return; }
            var items = d.items || [];
            if (!items.length) {
                setErr(T('그 말이 제목에 든 발의서·프로젝트코드 신청서가 없습니다 — 다른 말로 찾거나 비우고 찾아보세요.',
                         'No matching document — try other words or leave it empty.'));
                return;
            }
            status.style.color = '#555';
            status.textContent = items.length + T('건 — 문서를 누르면 일정을 읽어 미리 보여 줍니다', ' found — click one to preview')
                + ((d.errors || []).length ? '  ⚠️ ' + d.errors.join(' / ') : '');
            window._npwDevPlanItems = items;
            list.innerHTML = items.slice(0, 120).map(function (x, i) {
                var isCode = String(x.formName || '').indexOf('프로젝트') !== -1;
                return '<div data-i="' + i + '" style="padding:7px 10px; border-bottom:1px solid #f0f0f0; cursor:pointer; font-size:12.5px; display:flex; gap:8px; align-items:baseline;"'
                    + ' onmouseover="this.style.background=\'#f4f8fc\'" onmouseout="this.style.background=\'\'">'
                    + '<span style="flex-shrink:0; font-size:10.5px; padding:0 6px; border-radius:8px; line-height:16px; background:' + (isCode ? '#e7f5ff' : '#fff4e6') + '; color:' + (isCode ? '#1c7ed6' : '#d9480f') + ';">'
                    + (isCode ? T('코드신청', 'Code req.') : T('발의서', 'Proposal')) + '</span>'
                    + '<span style="flex:1; min-width:0;">' + esc(x.title || '') + '</span>'
                    + '<span style="flex-shrink:0; color:#888; font-size:11px;">' + esc(x.drafterName || '') + ' · ' + esc(String(x.draftedAt || '').slice(0, 10)) + '</span></div>';
            }).join('');
            list.onclick = function (e) {
                var row = e.target.closest('[data-i]');
                if (row) load(window._npwDevPlanItems[+row.getAttribute('data-i')]);
            };
        } catch (e) {
            setErr('⚠️ ' + T('백엔드에 연결하지 못했습니다 — kortek_backend 가 켜져 있는지 확인해 주세요.', 'Could not reach the backend.'));
        } finally { go.disabled = false; }
    };
    var load = async function (x) {
        if (!x) return;
        status.style.color = '#555';
        status.textContent = '⏳ ' + (x.title || '') + ' — ' + T('읽는 중… (발의서는 첨부 엑셀을 받아 읽어 몇 초 걸립니다)', 'reading… (proposals download the Excel, a few seconds)');
        prev.style.display = 'none';
        try {
            var r = await fetch(BASE + '/gw/approval/dev-plan?docId=' + encodeURIComponent(x.id));
            if (!r.ok) { setErr(oldBackend(r) || ('⚠️ HTTP ' + r.status)); return; }
            var p = await r.json();
            if (!p.ok) { setErr('⚠️ ' + (p.message || T('읽기 실패', 'Read failed'))); return; }
            showPreview(p);
        } catch (e) { setErr('⚠️ ' + T('백엔드에 연결하지 못했습니다.', 'Backend unreachable.')); }
    };
    var showPreview = function (p) {
        var S = window.NPW_DEV_PLAN_STAGES, sch = p.schedule || {};
        var n = Object.keys(S).filter(function (k) { return sch[k]; }).length;
        status.style.color = n ? '#2b8a3e' : '#b1432f';
        status.textContent = n ? ('✅ ' + T('일정 ', 'Schedule ') + n + T('칸을 읽었습니다 — 확인 후 [적용]을 누르세요', ' dates read — check and press Apply'))
                               : ('⚠️ ' + T('이 문서에서 일정을 읽지 못했습니다', 'No schedule found in this document') + (p.note ? ' — ' + p.note : ''));
        var head = '<table style="border-collapse:collapse; width:100%; font-size:12px; margin-top:6px;"><tr>'
            + Object.keys(S).map(function (k) { return '<th style="border:1px solid #dde3ea; padding:3px 4px; background:#f1f6f8; font-weight:600;">' + esc(S[k]) + '</th>'; }).join('') + '</tr><tr>'
            + Object.keys(S).map(function (k) { return '<td style="border:1px solid #dde3ea; padding:3px 4px; text-align:center; color:' + (sch[k] ? '#222' : '#bbb') + ';">' + esc(sch[k] || '—') + '</td>'; }).join('') + '</tr></table>';
        var info = [
            [T('문서', 'Document'), (p.docNum || '') + ' ' + (p.formName || '') + (p.attachName ? ' (' + p.attachName + ')' : '')],
            [T('프로젝트 코드', 'Project code'), p.projectCode], [T('프로젝트명', 'Project'), p.projectName],
            [T('고객사', 'Customer'), p.customer], [T('과제리더', 'Leader'), p.leader], [T('개발 모델명', 'Model'), p.model]
        ].filter(function (a) { return a[1]; });
        prev.innerHTML = '<div style="border:1px solid #d5ecef; background:#f8fcfd; border-radius:8px; padding:9px 11px;">'
            + info.map(function (a) { return '<div style="font-size:12px; line-height:1.6;"><span style="color:#888; display:inline-block; min-width:84px;">' + esc(a[0]) + '</span>' + esc(a[1]) + '</div>'; }).join('')
            + head
            + (p.note ? '<div style="font-size:11.5px; color:#a0522d; margin-top:5px;">ℹ️ ' + esc(p.note) + '</div>' : '')
            + '<div style="display:flex; justify-content:flex-end; gap:6px; margin-top:8px;">'
            + '<button type="button" id="npw-devplan-apply" class="concept-add-row-btn" style="margin:0; height:31px; padding:0 14px;"' + (n || p.projectCode ? '' : ' disabled') + '>✅ ' + T('적용', 'Apply') + '</button>'
            + '</div></div>';
        prev.style.display = 'block';
        document.getElementById('npw-devplan-apply').onclick = function () { apply(p); };
    };
    var apply = function (p) {
        if (window._npwCollectNow) window._npwCollectNow();     // 지금 단계에 친 값부터 담는다
        var d = window._npwData = window._npwData || {};
        var sch = p.schedule || {};
        d.devPlan = { schedule: sch, docNum: p.docNum || '', formName: p.formName || '', docId: p.docId || '' };
        if (sch['기획Start']) d.startDate = sch['기획Start'];
        if (p.projectCode) d.projectCode = p.projectCode;
        if (p.projectName && !d.projectName) d.projectName = p.projectName;
        // 빈 칸만 채운다 — 사람이 적은 값은 문서가 덮지 않는다
        if (!String(d.customer || '').trim() && String(p.projectName || '').indexOf('>') !== -1) d.customer = p.projectName.trim();
        if (!String(d.pm || '').trim() && p.leader) d.pm = p.leader;
        ov.style.display = 'none';
        if (window._npwRerender) window._npwRerender();
        if (window.showToast) window.showToast('📅 ' + (p.docNum || '') + T(' 개발 계획을 넣었습니다 — 완료하면 Summary 마일스톤에 들어갑니다.', ' plan applied — goes into Summary milestones on finish.'), 'success');
    };
    go.onclick = search;
    q.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); search(); } else if (e.key === 'Escape') ov.style.display = 'none'; };
    search();
};
