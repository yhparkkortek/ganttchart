/* ================================================================
   26-gantt-search.js
   간트 #키워드 / @프로젝트 검색 + AI 등록 업무 다중선택 + 일괄처리
   ================================================================
   · #키워드  → AI 매칭키워드·업무명·상세내용 안에서 검색
   · @프로젝트 → AI 매칭된 프로젝트명 검색
   · #ai      → AI 등록 업무 전체 표시
   · 검색 결과 행에 체크박스 표시 → 다중선택 → 일괄처리 툴바
   · window.ganttSearch.init() 은 renderGantt 후 호출됨
*/

(function() {
    'use strict';

    // ─── 상태 ──────────────────────────────────────────────────────────────────
    var _query  = '';          // 현재 검색어
    // 📅 [2026-11-25 사용자 요청] 날짜 검색은 기본 **시작일**만 본다. 기간에 그 날이 들어 있는 업무까지 보려면
    //    검색 바의 '기간 포함' 을 켠다(이 PC 에 기억). false = 시작일만, true = [시작, 완료] 겹침.
    var _dateSpan = false;
    try { _dateSpan = localStorage.getItem('gantt_gs_date_span_v1') === '1'; } catch (e) {}
    var _mode   = 'filter';    // 'highlight' | 'filter' (filter=비매칭 숨기기) — 🙈 [2026-11-24 사용자 요청] 기본은 숨기기(체크된 채로 연다)
    var _matchedIndices = [];  // 매칭된 globalData 인덱스 목록
    // 🐛🐛 [2026-09-16 실사용 버그수정] "AI 검색 후 V 체크해서 일괄 삭제할 때 어떤 행(특히
    // 오래전 분석된 메일 업무)은 안 지워진다"는 제보 — 원인은 이 Set에 globalData "배열
    // 인덱스"(숫자)를 담아뒀던 것. 체크한 뒤 삭제 버튼을 누르기 전 사이에 표(`#table-body`)가
    // 한 번이라도 다시 그려지면(메일 자동등록 파이프라인이 새 업무를 끼워넣거나, 자동저장이
    // 서버 병합 결과를 반영하는 등 — 이 앱은 배경에서 이런 재렌더가 흔히 일어남)
    // `window.ganttSearchObserve`의 MutationObserver(아래)가 그 즉시 이 Set을 통째로 비워버려서
    // 사용자가 이미 체크해둔 항목들이 조용히 선택 해제됐다 — 그 상태에서 계속 몇 개를 더
    // 체크하고 삭제를 누르면 "재렌더 이전에 체크했던(먼저 훑어본, 그래서 화면 위쪽/오래된
    // 항목일 가능성이 높은) 것들만 빠진 채" 삭제됐다. **수정**: 인덱스 대신 행 "객체 참조"를
    // 담도록 바꿈 — globalData의 행 객체는 재렌더돼도 같은 객체가 재사용되므로(속성만 갱신,
    // 배열이 통째로 새로 만들어지지 않음) 배열 안에서의 위치(인덱스)가 바뀌어도 객체 자체의
    // 동일성은 그대로 유지된다. 그래서 더 이상 재렌더 때마다 선택을 비울 필요가 없어졌고
    // (아래 MutationObserver에서 그 clear() 호출을 제거함), 실제 삭제 시점에는 항상
    // `globalData.indexOf(row)`로 "지금" 위치를 다시 찾아서 지우므로 그 사이 몇 번을
    // 재렌더/재배치했든 항상 정확한 행이 삭제된다.
    var _selected = new Set(); // 체크박스로 선택된 "행 객체" 집합(배열 인덱스 아님 — 위 설명 참고)
    var _navIndex = -1;        // 현재 네비게이션 위치 (-1=미선택)
    var _lastAutoNavQuery = ''; // 자동 이동 마지막 적용 쿼리
    // 🔍 [2026-11-11 2차] 디바운스 없음 — 타이핑만으론 검색이 안 돈다(Enter/🔍 버튼이 돌려야
    //    한다). `_applySearch()`가 실제로 돌 때마다 이 값을 그 `_query`로 맞춰 둔다. Enter 가
    //    "아직 반영 안 된 입력이 있는지"를 이 값과 `_query` 비교로 가린다.
    var _lastAppliedQuery = '';

    // ── 셀 키보드 포커스 ──────────────────────────────────────────────────────
    var _kbCell = null;       // { tr: HTMLElement, tdIdx: number } 현재 포커스 셀
    var _kbMode = null;       // 'calendar' | 'select' | 'edit' | 'wbs-menu' | 'confirm-delete' | 'confirm-level0' | null
    var _cellNavSetup = false; // 전역 핸들러 중복 등록 방지
    // 💡 [2026-09-14 신규] "마우스 모드"(_kbCell===null)에서 Enter로 키보드 셀 탐색으로 복귀할 때 씀.
    //    _lastKbCellInfo는 클릭 등으로 포커스가 풀려도(=_clearKbFocus) 절대 지우지 않는 "마지막
    //    기억" — 있으면 그 자리부터, 없으면 지금 마우스가 올라가 있는 셀(_hoverTd)부터 시작한다.
    var _lastKbCellInfo = null; // { rowIndex: number, tdIdx: number }
    var _hoverTd = null;        // 현재 마우스가 올라가 있는 표 안의 <td>
    // 💡 [2026-09-14 신규] wbs-menu 조작 중 뜰 수 있는 "예/아니오" 확인 모달들 — _kbMode 값 하나당
    //    한 줄. 새 확인 모달을 추가하려면 그 모달을 여는 쪽에서 window._ganttSetKbMode(그 키)를
    //    부르고 여기 항목만 추가하면 아래 공통 핸들러가 그대로 처리한다.
    var _CONFIRM_MODALS = {
        'confirm-delete': { modalId: 'confirm-delete-modal', okId: 'confirm-delete-ok', cancelId: 'confirm-delete-cancel' },
        'confirm-level0': { modalId: 'confirm-level0-modal', okId: 'confirm-level0-ok', cancelId: 'confirm-level0-cancel' }
    };

    // ─── 검색바 삽입 (테이블 위 분리 렌더링 — 기본 숨김, AI검색 버튼으로 토글) ──

    // 현재 테마 색상 조회 (21-color-palette.js 의 _cpRoleHex / CP_CURRENT_TEAL 활용)
    function _getThemeColors() {
        var _cpHex = window._cpRoleHex || function(k) {
            return { bg: '#e0f5f7', hoverBg: '#a3d9e0', border: '#cfe3e5',
                     hoverBorder: '#52a5af', darkText: '#00707d' }[k];
        };
        var teal = window.CP_CURRENT_TEAL || {};
        return {
            barBg:       teal.headerTint || '#eef6f7',  // bgRoles 에 포함된 headerTint
            barBorder:   _cpHex('border')   || '#cfe3e5',
            inputBorder: _cpHex('hoverBg')  || '#a3d9e0',
            btnBg:       _cpHex('bg')        || '#e0f5f7',
            text:        _cpHex('darkText')  || '#00707d'
        };
    }

    // 검색바 + 내부 요소에 현재 테마 색 즉시 반영
    function _updateSearchBarColors() {
        var c = _getThemeColors();
        var bar = document.getElementById('gantt-ai-searchbar');
        if (!bar) return;
        bar.style.background = c.barBg;
        bar.style.borderBottomColor = c.barBorder;
        var inp = document.getElementById('gantt-ai-search-input');
        if (inp) { inp.style.borderColor = c.inputBorder; inp.style.color = c.text; }
        var lbl = bar.querySelector('span:first-child');
        if (lbl) lbl.style.color = c.text;
        var countEl = document.getElementById('gantt-ai-search-count');
        if (countEl) countEl.style.color = c.text;
        ['gantt-search-now', 'gantt-search-prev', 'gantt-search-next', 'gantt-search-card', 'gantt-ai-search-clear'].forEach(function(id) {
            var btn = document.getElementById(id);
            if (!btn) return;
            btn.style.background = c.btnBg;
            btn.style.borderColor = c.inputBorder;
            btn.style.color = c.text;
        });
        // accent-color(checkbox)도 테마 텍스트 색으로
        var fcb = document.getElementById('gantt-ai-search-filtermode');
        if (fcb) fcb.style.accentColor = c.text;
    }

    function _ensureSearchBar() {
        if (document.getElementById('gantt-ai-searchbar')) return;

        var container = document.getElementById('table-container');
        if (!container) return;

        var c = _getThemeColors(); // 생성 시점 테마 색

        // 🐛 [2026-09-11 버그 수정] 이 검색바는 최초 열 때 한 번만 DOM에 삽입되는데, 라벨/placeholder/
        //    title/버튼 문구가 전부 한글로 하드코딩돼 있어 영문 모드에서도 그대로 한글로 보였다.
        //    생성 시점의 window._currentLang을 그대로 반영해 만듦.
        //    🐛 [2026-09-12 추가수정] "이미 열려있는 채로 토글하면 안 바뀐다"는 그때 남겨둔 한계가
        //    실제로 재현 리포트로 들어와서, 아래 window._gsRefreshLang()을 추가하고 toggleLang()
        //    (js/04j-core-app-upload-utils-5.js)에서 호출하도록 연결함 — 이제 실시간 반영됨.
        // 💊 [2026-11-24 "검색칸 통일성"] 크기·모양은 표 위 줄 공용 한 벌(js/04a `_UI_BOX`: 22px·둥근 11px·11px 글자)과 같게.
        //    색은 그대로 테마색(_updateSearchBarColors 가 팔레트 바뀔 때 다시 칠한다).
        var _GS_BOX = 'box-sizing:border-box;height:22px;border-radius:11px;font-size:11px;line-height:20px;vertical-align:middle;white-space:nowrap;';
        var _en = window._currentLang === 'en';
        var bar = document.createElement('div');
        bar.id = 'gantt-ai-searchbar';
        bar.style.cssText =
            'display:none;padding:6px 10px;background:' + c.barBg + ';border-bottom:1px solid ' + c.barBorder + ';' +
            'align-items:center;gap:7px;flex-wrap:wrap;font-size:13px;';
        bar.innerHTML =
            '<span style="color:' + c.text + ';font-weight:700;white-space:nowrap;font-size:12px;">🔍 ' + (_en ? 'Search' : '검색') + '</span>' +
            '<input id="gantt-ai-search-input" type="text"' +
            '  placeholder="' + (_en
                ? 'Name·task·content·date (11/25, 2026-11-01~2026-11-20, today)  /  @project  /  #ai'
                : '이름·업무명·상세내용·날짜(11/25 · 2026-11-01~2026-11-20 · 오늘)  /  @프로젝트  /  #ai (AI 등록 전체)') + '"' +
            // ↔ [2026-11-25 사용자 요청 "검색칸이 너무 길어 버튼 누르기 불편"] 줄 폭을 다 먹지 않게 고정 폭 — 버튼들이 칸 바로 옆(왼쪽)에 붙는다
            '  style="flex:0 1 320px;width:320px;min-width:180px;' + _GS_BOX + 'padding:0 10px;border:1px solid ' + c.inputBorder + ';' +
            '  outline:none;background:#fff;color:' + c.text + ';">' +
            // 🐢 [2026-11-11] "타이핑할 때마다 바로 필터링되어 글 작성이 느려진다 — 딜레이를
            //    넣거나 검색 버튼을 두자" → [2026-11-11 2차] "디바운스는 쓰지 않는다 — 지금
            //    검색으로 실행한다". 그래서 타이핑만으론 전혀 안 돌고, 이 버튼이나 Enter 를
            //    눌러야만 검색이 적용된다(아래 input 리스너 참고).
            '<button id="gantt-search-now" title="' + (_en ? 'Search now (Enter)' : '지금 검색 (Enter)') + '"' +
            '  style="' + _GS_BOX + 'padding:0 9px;background:' + c.btnBg + ';border:1px solid ' + c.inputBorder + ';cursor:pointer;color:' + c.text + ';">🔍</button>' +
            // 📅 [2026-11-25 사용자 요청 "날짜는 달력으로 찾으면 더 좋다"] 앱 공용 달력(showGenericCalendar, js/04i)으로 날짜를 골라
            //    검색칸에 YYYY-MM-DD 를 넣고 바로 찾는다. 시작일/기간 포함은 옆 '기간 포함' 을 따른다.
            '<button id="gantt-search-cal" title="' + (_en ? 'Pick a date from calendar' : '달력에서 날짜 골라 찾기') + '"' +
            '  style="' + _GS_BOX + 'padding:0 8px;background:' + c.btnBg + ';border:1px solid ' + c.inputBorder + ';cursor:pointer;color:' + c.text + ';">📅</button>' +
            '<button id="gantt-search-calrange" title="' + (_en ? 'Pick a period (start → end) from calendar' : '달력에서 기간 골라 찾기 (시작 → 끝)') + '"' +
            '  style="' + _GS_BOX + 'padding:0 8px;background:' + c.btnBg + ';border:1px solid ' + c.inputBorder + ';cursor:pointer;color:' + c.text + ';">📅~📅</button>' +
            '<button id="gantt-search-prev" title=""' + (_en ? 'Previous result (Shift+Enter)' : '이전 결과 (Shift+Enter)') + '"' +
            '  style="' + _GS_BOX + 'padding:0 9px;background:' + c.btnBg + ';border:1px solid ' + c.inputBorder + ';cursor:pointer;color:' + c.text + ';">↑</button>' +
            '<button id="gantt-search-next" title="' + (_en ? 'Next result (Enter)' : '다음 결과 (Enter)') + '"' +
            '  style="' + _GS_BOX + 'padding:0 9px;background:' + c.btnBg + ';border:1px solid ' + c.inputBorder + ';cursor:pointer;color:' + c.text + ';">↓</button>' +
            (window._searchModeBtnHtml ? window._searchModeBtnHtml('gantt-ai-search-input',
                _GS_BOX + 'padding:0 9px;min-width:42px;font-weight:bold;background:' + c.btnBg + ';border:1px solid ' + c.inputBorder + ';cursor:pointer;color:' + c.text + ';') : '') +
            '<span id="gantt-ai-search-count" style="color:' + c.text + ';font-size:12px;white-space:nowrap;min-width:62px;text-align:center;"></span>' +
            // 🎯 [2026-12-02 사용자 요청 "검색해서 한번에 카드로 묶는 기능"] 찾은 업무 전부(체크해 둔 게 있으면 그것만)를 한 번에 이슈 카드로 — 결과가 있을 때만 보인다
            '<button id="gantt-search-card" title="' + (_en ? 'Put the matched tasks (or the checked ones) into an issue card' : '찾은 업무 전부(체크해 둔 게 있으면 그것만)를 한 번에 이슈 카드로 묶기') + '"' +
            '  style="display:none;' + _GS_BOX + 'padding:0 9px;background:' + c.btnBg + ';border:1px solid ' + c.inputBorder + ';cursor:pointer;color:' + c.text + ';">🎯 ' + (_en ? 'To card' : '카드로 묶기') + '</button>' +
            '<label style="white-space:nowrap;cursor:pointer;font-size:12px;color:#555;">' +
            '  <input type="checkbox" id="gantt-ai-search-filtermode"' + (_mode === 'filter' ? ' checked' : '') + ' style="cursor:pointer;accent-color:' + c.text + ';"> ' +
            '<span id="gantt-ai-search-filtermode-label">' + (_en ? 'Hide non-matching' : '비매칭 숨기기') + '</span></label>' +
            '<label id="gantt-ai-search-datespan-wrap" style="white-space:nowrap;cursor:pointer;font-size:12px;color:#555;" title="' +
            (_en ? 'Date search: off = start date only, on = any task whose period includes the date'
                 : '날짜 검색: 끄면 시작일이 그 날인 업무만, 켜면 기간(시작~완료)에 그 날이 들어 있는 업무까지') + '">' +
            '  <input type="checkbox" id="gantt-ai-search-datespan"' + (_dateSpan ? ' checked' : '') + ' style="cursor:pointer;accent-color:' + c.text + ';"> ' +
            '<span id="gantt-ai-search-datespan-label">' + (_en ? 'Include period' : '기간 포함') + '</span></label>' +
            '<button id="gantt-ai-search-clear" title="' + (_en ? 'Clear search (Esc)' : '검색 초기화 (Esc)') + '"' +
            '  style="' + _GS_BOX + 'padding:0 9px;background:' + c.btnBg + ';border:1px solid ' + c.inputBorder + ';cursor:pointer;color:' + c.text + ';">✕ ' + (_en ? 'Clear' : '초기화') + '</button>';

        container.insertBefore(bar, container.firstChild);

        var inp = document.getElementById('gantt-ai-search-input');
        // 🐢 [2026-11-11 2차 요청] "디바운스 기능은 쓰지 않는다 — 지금 검색으로 실행한다" —
        //    타이핑만으로는 **전혀** 검색/필터가 돌지 않는다. Enter 나 🔍 버튼을 눌러야만
        //    `_applySearch()`가 실행된다. `_lastAppliedQuery` 로 "지금 입력이 아직 적용 전인가"
        //    를 가린다(Enter 가 그걸 보고 먼저 적용할지 다음 결과로 넘어갈지 정한다).
        var runNow = function () { _applySearch(); };
        inp.addEventListener('input', function() {
            _query = this.value.trim();
            _selected.clear();
            _navIndex = -1;
        });
        inp.addEventListener('keydown', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                if (_query !== _lastAppliedQuery) { runNow(); return; }   // 아직 안 돈 입력 — 지금 바로 적용(이미 첫 결과로 이동됨)
                if (e.shiftKey) _navGo(-1); else _navGo(1);
            }
            // 검색창 포커스 상태에서도 ↑/↓로 결과 이동 — 전역 핸들러와 중복 방지를 위해
            // 전역 핸들러가 isSearchInput 분기로 처리하므로 여기선 따로 처리하지 않음
        });
        document.getElementById('gantt-search-now').addEventListener('click', runNow);
        var calBtn = document.getElementById('gantt-search-cal');
        calBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            var cur = _gsDateRange(inp.value) ? inp.value.trim() : '';
            calBtn.value = /^\d{4}-\d{2}-\d{2}$/.test(cur) ? cur : '';
            if (window.showGenericCalendar) window.showGenericCalendar(calBtn);
        });
        calBtn.addEventListener('change', function () {   // 달력이 value 를 채우고 change 를 쏜다
            var v = calBtn.value; if (!v) return;
            inp.value = v; _query = v; _selected.clear(); _navIndex = -1;
            _applySearch();
        });
        // 🗓 기간: 시작을 고르면 칸에 "A~" 를 넣고 달력을 다시 연다 → 끝을 고르면 "A~B" 로 찾는다.
        //    끝을 안 고르고 달력을 닫으면 칸에 "A~" 가 남는다(Enter = 그날 이후 전부).
        var rngBtn = document.getElementById('gantt-search-calrange'), _rngStart = '';
        rngBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            _rngStart = ''; rngBtn.value = '';
            if (window.showGenericCalendar) window.showGenericCalendar(rngBtn);
            if (window.showToast) window.showToast(_en ? 'Pick the START date' : '시작 날짜를 고르세요', 'info');
        });
        rngBtn.addEventListener('change', function () {
            var v = rngBtn.value; if (!v) return;
            if (!_rngStart) {
                _rngStart = v; inp.value = v + '~'; _query = inp.value;
                rngBtn.value = v;
                setTimeout(function () {   // 달력이 이 change 뒤에 스스로 닫히므로 한 틱 뒤에 다시 연다
                    if (window.showGenericCalendar) window.showGenericCalendar(rngBtn);
                    if (window.showToast) window.showToast(_en ? 'Now pick the END date' : '이제 끝 날짜를 고르세요', 'info');
                }, 0);
                return;
            }
            var a = _rngStart, b = v; _rngStart = '';
            if (b < a) { var x = a; a = b; b = x; }
            inp.value = a + '~' + b; _query = inp.value; _selected.clear(); _navIndex = -1;
            _applySearch();
        });
        document.getElementById('gantt-search-prev').addEventListener('click', function() { _navGo(-1); });
        document.getElementById('gantt-search-next').addEventListener('click', function() { _navGo(1); });
        document.getElementById('gantt-search-card').addEventListener('click', function(e) {
            if (!window.wbFromGanttRows) return;
            var idxs = _selected.size ? Array.from(_selected).map(function(r) { return globalData.indexOf(r); }).filter(function(i) { return i >= 0; }) : _matchedIndices.slice();
            window.wbFromGanttRows(idxs, { label: _query.charAt(0) === '@' || _query.charAt(0) === '#' ? '' : _query, ev: e });
        });
        document.getElementById('gantt-ai-search-filtermode').addEventListener('change', function() {
            _mode = this.checked ? 'filter' : 'highlight';
            _applySearch();
        });
        document.getElementById('gantt-ai-search-datespan').addEventListener('change', function() {
            _dateSpan = this.checked;
            try { localStorage.setItem('gantt_gs_date_span_v1', _dateSpan ? '1' : '0'); } catch (e) {}
            if (_lastAppliedQuery) _applySearch();
        });
        document.getElementById('gantt-ai-search-clear').addEventListener('click', _clearSearch);
        // 🔍 [2026-11-25] AND/OR 을 바꾸면 이미 적용된 검색을 다시 돌린다(타이핑만으론 안 도는 칸이라 input 이벤트로는 안 된다)
        window.addEventListener('searchmodechange', function () { if (_lastAppliedQuery) _applySearch(); });

        // 전역 단축키 Ctrl+Shift+F → 검색 포커스
        document.addEventListener('keydown', function(e) {
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'F') {
                e.preventDefault();
                _showSearchBar();
                var i = document.getElementById('gantt-ai-search-input');
                if (i) i.focus();
            }
            if (e.key === 'Escape' && _query) _clearSearch();
        });

        // 생성 직후 현재 테마 색 반영
        _updateSearchBarColors();

        // 테마 변경 시 검색바 색 실시간 갱신 (21-color-palette.js _cpApplyLive 훅 — 최초 1회)
        if (!window._ganttSearchColorHookAdded) {
            window._ganttSearchColorHookAdded = true;
            var _origApplyLive = window._cpApplyLive;
            window._cpApplyLive = function(hex, skipSave) {
                if (_origApplyLive) _origApplyLive.call(this, hex, skipSave);
                _updateSearchBarColors();
                // 팔렛트 변경 시 현재 포커스 셀의 outline 색도 보색으로 즉시 갱신
                if (_kbCell) {
                    var _color = _getFocusColor();
                    var _tds = _kbCell.tr.querySelectorAll('td');
                    if (_tds[_kbCell.tdIdx]) _tds[_kbCell.tdIdx].style.outline = '2px solid ' + _color;
                    _kbCell.tr.style.setProperty('--gantt-kb-row-color', _color);
                }
                // 팔렛트 변경 시 현재 하이라이트 행(WBS 클릭)의 보색도 즉시 갱신
                document.querySelectorAll('tr.highlighted-row').forEach(function(hlTr) {
                    _applyHlColorToTr(hlTr, false);
                });
                document.querySelectorAll('tr.highlighted-row-child').forEach(function(hlTr) {
                    _applyHlColorToTr(hlTr, true);
                });
            };
        }
    }

    // 💡 [2026-09-12 신규] 검색바가 이미 열려 있는 상태로 언어를 토글해도 문구가 즉시 바뀌도록 —
    // toggleLang()(js/04j-core-app-upload-utils-5.js)에서 호출됨. 검색바가 아직 안 만들어졌으면
    // 아무것도 안 함(다음에 처음 열릴 때 그 시점 언어로 정상 생성됨).
    window._gsRefreshLang = function() {
        var bar = document.getElementById('gantt-ai-searchbar');
        if (!bar) return;
        var _en = window._currentLang === 'en';
        var lbl = bar.querySelector('span:first-child');
        if (lbl) lbl.textContent = '🔍 ' + (_en ? 'Search' : '검색');
        var inp = document.getElementById('gantt-ai-search-input');
        if (inp) inp.placeholder = _en
            ? 'Name·task·content·date (11/25, 2026-11-01~2026-11-20, today)  /  @project  /  #ai'
            : '이름·업무명·상세내용·날짜(11/25 · 2026-11-01~2026-11-20 · 오늘)  /  @프로젝트  /  #ai (AI 등록 전체)';
        var rngB = document.getElementById('gantt-search-calrange');
        if (rngB) rngB.title = _en ? 'Pick a period (start → end) from calendar' : '달력에서 기간 골라 찾기 (시작 → 끝)';
        var calB = document.getElementById('gantt-search-cal');
        if (calB) calB.title = _en ? 'Pick a date from calendar' : '달력에서 날짜 골라 찾기';
        var nowBtn = document.getElementById('gantt-search-now');
        if (nowBtn) nowBtn.title = _en ? 'Search now (Enter)' : '지금 검색 (Enter)';
        var prevBtn = document.getElementById('gantt-search-prev');
        if (prevBtn) prevBtn.title = _en ? 'Previous result (Shift+Enter)' : '이전 결과 (Shift+Enter)';
        var nextBtn = document.getElementById('gantt-search-next');
        if (nextBtn) nextBtn.title = _en ? 'Next result (Enter)' : '다음 결과 (Enter)';
        var fmLabel = document.getElementById('gantt-ai-search-filtermode-label');
        if (fmLabel) fmLabel.textContent = _en ? 'Hide non-matching' : '비매칭 숨기기';
        var dsLabel = document.getElementById('gantt-ai-search-datespan-label');
        if (dsLabel) dsLabel.textContent = _en ? 'Include period' : '기간 포함';
        var clearBtn = document.getElementById('gantt-ai-search-clear');
        if (clearBtn) {
            clearBtn.title = _en ? 'Clear search (Esc)' : '검색 초기화 (Esc)';
            clearBtn.textContent = '✕ ' + (_en ? 'Clear' : '초기화');
        }
    };

    function _showSearchBar() {
        var bar = document.getElementById('gantt-ai-searchbar');
        if (bar) bar.style.display = 'flex';
    }

    function _hideSearchBar() {
        var bar = document.getElementById('gantt-ai-searchbar');
        if (bar) bar.style.display = 'none';
    }

    // ─── 텍스트 하이라이트 헬퍼 ───────────────────────────────────────────────────

    // 텍스트 노드를 재귀 탐색해 매칭 문자열을 <mark> 로 래핑 (innerHTML 미사용 → 이벤트 핸들러 보존)
    var _HL_SKIP_TAGS = { MARK:1, SCRIPT:1, STYLE:1, BUTTON:1, INPUT:1, SELECT:1, TEXTAREA:1, SVG:1 };
    function _wrapTextNodes(node, regex) {
        if (node.nodeType === 3) { // Text node
            regex.lastIndex = 0;
            if (!regex.test(node.textContent)) return;
            regex.lastIndex = 0;
            var text = node.textContent;
            var frag = document.createDocumentFragment();
            var last = 0; var m;
            while ((m = regex.exec(text)) !== null) {
                if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
                var mark = document.createElement('mark');
                mark.className = 'gantt-search-hl';
                mark.textContent = m[0];
                frag.appendChild(mark);
                last = regex.lastIndex;
                if (m[0].length === 0) { regex.lastIndex++; break; }
            }
            if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
            node.parentNode.replaceChild(frag, node);
        } else if (node.nodeType === 1 && !_HL_SKIP_TAGS[node.tagName]) {
            Array.from(node.childNodes).forEach(function(c) { _wrapTextNodes(c, regex); });
        }
    }

    // 매칭 행에 텍스트 하이라이트 삽입 (td 단위)
    function _highlightTextInRow(tr, kw) {
        if (!kw) return;
        // 🔍 [2026-11-24] 낱말마다 따로 칠한다 — 여러 낱말 검색은 칸마다 다른 낱말이 걸린다
        //    (통째로 한 정규식이면 "harness 300mm" 같은 검색은 아무 데도 안 칠해진다)
        var parts = (window._searchTokens ? window._searchTokens(kw) : [kw]).filter(Boolean);
        if (!parts.length) return;
        var escaped = parts.map(function (p) { return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
            .sort(function (a, b) { return b.length - a.length; }).join('|');
        var regex = new RegExp(escaped, 'gi');
        tr.querySelectorAll('td').forEach(function(td) {
            if (!td.hasAttribute('data-hl-done')) {
                td.setAttribute('data-hl-done', '1');
                _wrapTextNodes(td, regex);
            }
        });
        _highlightDatesInRow(tr, (window._searchTokens ? window._searchTokens(_gsJoinKoDate(kw)) : [kw]).filter(Boolean));   // "1월 12일" 은 한 날짜(찾기와 같은 규칙)
    }

    // 📅 [2026-11-25 사용자 요청 "날짜 칸에도 강조"] 날짜 낱말로 걸린 행은 시작·완료 칸을 칠한다.
    //    칸 글자("11/25'26")는 검색어와 모양이 달라 글자 강조로는 안 걸린다 → 칸의 날짜 값으로 판정.
    //    그 날이 시작일이나 완료일이면 그 칸만, 기간 한가운데면(둘 다 아니면) 두 칸 다 — "이 기간에 걸쳐 있다".
    //    칸은 `span.date-clickable` 의 showCalendar(this, ts, 행, 열) 인자에서 어느 열인지 읽는다(몇 번째 td 로 안 집는다).
    function _highlightDatesInRow(tr, parts) {
        if (typeof colIdx === 'undefined') return;
        var row = (typeof globalData !== 'undefined') ? globalData[parseInt(tr.getAttribute('data-row-index'), 10)] : null;
        if (!row || !row._calcStartTs) return;
        var ranges = parts.map(function (p) { return _gsDateRange(p); }).filter(Boolean);
        if (!ranges.length) return;
        var s = row._calcStartTs, e = row._calcPlanTs || row._calcStartTs;
        var hitS = false, hitE = false, any = false;
        ranges.forEach(function (r) {
            if (!_gsRowOnDate(row, r)) return;
            any = true;
            var to = r.to + _DAY - 1;
            if (s >= r.from && s <= to) hitS = true;
            if (e >= r.from && e <= to) hitE = true;
        });
        if (!any) return;
        if (!_dateSpan) hitE = false;   // 시작일만 볼 땐 시작 칸만 칠한다
        if (!hitS && !hitE) { hitS = hitE = true; }
        tr.querySelectorAll('span.date-clickable').forEach(function (sp) {
            var m = String(sp.getAttribute('onclick') || '').match(/showCalendar\(this,\s*[\d.]+,\s*\d+,\s*(\d+)\)/);
            if (!m) return;
            var ci = parseInt(m[1], 10);
            if ((ci === colIdx.start && hitS) || (ci === colIdx.plan && hitE)) sp.classList.add('gantt-search-hl-date');
        });
    }

    // 모든 텍스트 하이라이트 제거 (<mark> 제거 + 텍스트노드 병합)
    function _clearAllHighlights() {
        var tbody = document.getElementById('table-body');
        if (!tbody) return;
        tbody.querySelectorAll('mark.gantt-search-hl').forEach(function(m) {
            var p = m.parentNode; if (!p) return;
            p.replaceChild(document.createTextNode(m.textContent), m);
            p.normalize();
        });
        tbody.querySelectorAll('td[data-hl-done]').forEach(function(td) {
            td.removeAttribute('data-hl-done');
        });
        tbody.querySelectorAll('.gantt-search-hl-date').forEach(function(sp) { sp.classList.remove('gantt-search-hl-date'); });
    }

    // ─── 오늘 날짜 기준 네비게이션 위치 계산 ────────────────────────────────────────
    // ↓(미래) / ↑(과거) 방향으로 화살표가 작동하도록 오름차순 정렬 기준으로 가장 가까운 결과 선택
    function _findTodayNavIndex() {
        if (!_matchedIndices.length) return 0;
        var today = new Date(); today.setHours(0, 0, 0, 0);
        var todayMs = today.getTime();
        var bestPos = 0;
        var bestScore = Infinity;
        _matchedIndices.forEach(function(gIdx, arrPos) {
            var row = (typeof globalData !== 'undefined') ? globalData[gIdx] : null;
            if (!row) return;
            var raw = (typeof colIdx !== 'undefined' && colIdx.start !== -1) ? row[colIdx.start] : null;
            if (!raw) return;
            var d = new Date(raw); if (isNaN(d.getTime())) return;
            var diff = d.getTime() - todayMs;
            // 미래(diff≥0)를 과거보다 우선; 같은 방향이면 절대값 작은 것
            var score = diff >= 0 ? diff : (Math.abs(diff) + 365 * 24 * 3600 * 1000);
            if (score < bestScore) { bestScore = score; bestPos = arrPos; }
        });
        return bestPos;
    }

    function _clearSearch() {
        _query = ''; _selected.clear(); _navIndex = -1; _lastAutoNavQuery = '';
        var inp = document.getElementById('gantt-ai-search-input');
        if (inp) inp.value = '';
        var tbody = document.getElementById('table-body');
        if (tbody) tbody.querySelectorAll('tr.gantt-search-focus').forEach(function(r) { r.classList.remove('gantt-search-focus'); });
        _clearAllHighlights();
        _applySearch();
    }

    // ─── 검색 실행 ─────────────────────────────────────────────────────────────

    // 알람 동의어 패턴 — 이 키워드로 검색하면 텍스트 매칭 대신 row._알림===true 인 행만 표시
    var _alarmWords = /^(알람|알림|핀셋알람|핀셋알림|핀셋|마감알람|마감알림|alarm|reminder|notification)$/i;

    // 📅 [2026-11-25 사용자 신고 "날짜는 못 찾음"] 날짜 칸(시작·완료)은 검색 대상이 아니었다 — 칸에는
    //    "11/25'26" 처럼 그려지고 원본은 "2026-11-25" 라 글자로 맞추면 엉뚱하게 걸린다(숫자 "32" 가
    //    "2026-03-2x" 안에 들어 있다). 그래서 **날짜처럼 생긴 낱말만** 날짜로 읽어 그 행의 기간
    //    [시작, 완료] 과 겹치는지 본다(글자로 걸리는 것도 그대로 인정 — 넓히기만 한다).
    //    받는 모양: 오늘·어제·내일 / 2026-11-25 · 2026.11.25 · 26-11-25 · 20261125 / 11/25 · 11-25 · 11/25'26 /
    //    11월25일 · 11월 25일 / 2026-11 · 11월(그 달 전체). 연도가 없으면 올해.
    var _DAY = 86400000;
    function _gsDay(y, m, d) {
        var dt = new Date(y, m - 1, d);
        if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
        return dt.getTime();
    }
    function _gsDateRange(t) {
        if (window._searchDateRange) return window._searchDateRange(t);   // 📅 [2026-11-25] 규칙은 js/04a 한 벌(아래는 옛 폴백)
        t = String(t || '').trim().toLowerCase();
        // 🗓 [2026-11-25 사용자 요청 "달력에서 기간도 골라 찾기"] "A~B" = A 부터 B 까지(양 끝 포함).
        //    한쪽을 비우면 열린 기간("2026-11-01~" = 그 뒤 전부, "~2026-11-20" = 그 전 전부). 각 끝은 위 모양 그대로(월도 된다).
        if (t.indexOf('~') >= 0) {
            var pp = t.split('~');
            if (pp.length !== 2 || (!pp[0].trim() && !pp[1].trim())) return null;
            var a = pp[0].trim() ? _gsDateRange(pp[0]) : { from: -Infinity, to: -Infinity };
            var b = pp[1].trim() ? _gsDateRange(pp[1]) : { from: Infinity, to: Infinity };
            if (!a || !b) return null;
            var lo = a.from, hi = b.to;
            if (hi < lo) { lo = b.from; hi = a.to; }   // 거꾸로 적어도 받는다
            return { from: lo, to: hi };
        }
        var now = new Date(); now.setHours(0, 0, 0, 0);
        var Y = now.getFullYear(), m, s, e;
        var rel = { '오늘': 0, 'today': 0, '어제': -1, 'yesterday': -1, '내일': 1, 'tomorrow': 1 };
        if (Object.prototype.hasOwnProperty.call(rel, t)) {
            s = new Date(now.getFullYear(), now.getMonth(), now.getDate() + rel[t]).getTime();
            return { from: s, to: s };
        }
        if ((m = t.match(/^(\d{4}|\d{2})[-/.](\d{1,2})[-/.](\d{1,2})$/)) ||
            (m = t.match(/^(20\d{2})(\d{2})(\d{2})$/))) {
            var y = parseInt(m[1], 10); if (y < 100) y += 2000;
            s = _gsDay(y, parseInt(m[2], 10), parseInt(m[3], 10));
            return s == null ? null : { from: s, to: s };
        }
        if ((m = t.match(/^(\d{1,2})[/-](\d{1,2})(?:'(\d{2}))?$/)) || (m = t.match(/^(\d{1,2})월(\d{1,2})일?$/))) {
            s = _gsDay(m[3] ? 2000 + parseInt(m[3], 10) : Y, parseInt(m[1], 10), parseInt(m[2], 10));
            return s == null ? null : { from: s, to: s };
        }
        if ((m = t.match(/^(\d{4})[-/.](\d{1,2})$/)) || (m = t.match(/^()(\d{1,2})월$/))) {
            var yy = m[1] ? parseInt(m[1], 10) : Y, mm = parseInt(m[2], 10);
            if (mm < 1 || mm > 12) return null;
            s = new Date(yy, mm - 1, 1).getTime(); e = new Date(yy, mm, 0).getTime();
            return { from: s, to: e };
        }
        return null;
    }
    // "11월 25일" 은 띄어 써도 한 날짜다(낱말로 쪼개기 전에 붙인다)
    function _gsJoinKoDate(kw) { return String(kw || '').replace(/(\d{1,2})월\s+(\d{1,2})일/g, '$1월$2일').replace(/\s*~\s*/g, '~'); }   // "A ~ B" 도 한 기간
    function _gsRowOnDate(row, r) {
        var s = row && row._calcStartTs, e = row && (row._calcPlanTs || row._calcStartTs);
        if (!s) return false;
        if (!_dateSpan) return s >= r.from && s <= r.to + _DAY - 1;   // 기본: 시작일이 그 날(그 달)
        if (e < s) { var x = s; s = e; e = x; }
        return s <= r.to + _DAY - 1 && e >= r.from;
    }
    window._gsDateRange = _gsDateRange;   // 시험용
    window._gsSetDateSpan = function (on) { _dateSpan = !!on; };   // 시험용

    function _rowMatches(row, kw, isProject, isAiAll, isAlarm) {
        if (!row) return false;
        if (isAiAll)  return !!row._aiRegistered;
        if (isAlarm)  return !!row._알림;

        kw = _gsJoinKoDate(kw);
        var kwL = kw.toLowerCase();

        // 🔍 [2026-11-24 사용자 요청] 다른 페이지와 **같은 규칙**(js/04a `_searchMatchAll`) — 띄어 쓴 낱말이
        //    한 행의 서로 다른 칸(업무명·상세내용·상태·담당자·AI 근거)에 있어도 **전부 있으면** 걸리고,
        //    공백·기호는 무시한다("harness 300mm", "v1 02"). 예전엔 검색어 전체가 **한 칸에 글자 그대로**
        //    있어야 했다. 아래 칸 목록·고객사/모델명 제외 이유는 그대로다. 공용 규칙이 없으면 옛 방식.
        var toks = window._searchTokens ? window._searchTokens(kw) : [];
        if (isProject) {
            // @프로젝트명 검색 → AI 매칭 프로젝트명
            if (toks.length && window._searchMatchAll) return window._searchMatchAll(row._aiMatchedProjectName || '', toks);
            return (row._aiMatchedProjectName || '').toLowerCase().includes(kwL);
        }
        if (toks.length && window._searchMatchAll) {
            var hay = [row._origDev, row._origT1, row._origT2, row._origT3, row._origT4];
            if (typeof colIdx !== 'undefined') {
                if (colIdx.assignee !== -1) hay.push(row[colIdx.assignee]);
                if (colIdx.content  !== -1) hay.push(row[colIdx.content]);
                if (colIdx.status   !== -1) hay.push(row[colIdx.status]);
            }
            hay = hay.concat(row._aiMatchKeywords || [], [row._aiSourceSnippet, row._aiMatchBasis]);
            if (window.wbRowText) hay.push(window.wbRowText(row));   // 📦 [2026-12-02] 묶음 이름으로도 걸린다(js/88)
            hay = hay.map(function (v) { return v == null ? '' : String(v); }).join(' \u0001 ');
            var low = hay.toLowerCase(), norm = window._searchNorm(low);
            // 🔍 [2026-11-25] AND/OR 은 앱 공용 모드(js/04a `_searchCombine`)
            return window._searchCombine(toks, function (t) {
                if (window._searchHasToken(low, t, norm)) return true;
                var r = _gsDateRange(t);
                return !!r && _gsRowOnDate(row, r);
            });
        }

        // ── 업무명 (WBS 각 레벨) ──
        var taskNames = [
            row._origDev || '', row._origT1 || '', row._origT2 || '',
            row._origT3  || '', row._origT4 || ''
        ].join(' ').toLowerCase();
        if (taskNames.includes(kwL)) return true;

        // ── 담당자 이름 (colIdx.assignee) ──
        if (typeof colIdx !== 'undefined' && colIdx.assignee !== -1) {
            var assigneeVal = row[colIdx.assignee];
            if (assigneeVal && String(assigneeVal).toLowerCase().includes(kwL)) return true;
        }

        // ── 업무 상세내용 (colIdx.content) — 메일 원문 스니펫 포함 ──
        if (typeof colIdx !== 'undefined' && colIdx.content !== -1) {
            var contentVal = row[colIdx.content];
            if (contentVal && String(contentVal).toLowerCase().includes(kwL)) return true;
        }

        // ⚠️⚠️ [2026-11-11 신고] "비매칭 숨기기 — 숨길 대상을 잘못 보고 있다" — 한 프로젝트 안에서
        //    고객사/모델명(colIdx.customer/model)은 **프로젝트 전체에 걸쳐 같은 값**이다(숨은 열,
        //    js/14a 가 "아무 행에서나" 읽어 그 프로젝트의 고객사/모델명으로 쓰는 것도 그래서다).
        //    그래서 검색어가 그 값의 일부와 겹치면(예: LNW_STELLAR32 프로젝트의 모델명이
        //    "STELLAR32/OBSIDIAN" 처럼 자매 제품과 함께 적혀 있을 때 "OBSIDIAN" 으로 검색)
        //    **그 프로젝트의 리프 행 전부**가 매칭돼 버린다 — "비매칭 숨기기"가 사실상 아무것도
        //    못 숨기는 것으로 보였다(실측: 44/44건). 같은 프로젝트 안에서 업무를 가리는 용도로는
        //    전혀 변별력이 없으므로 여기서는 보지 않는다(프로젝트 간 검색은 `@프로젝트명`이 따로 있다).

        // ── 업무 상태 (colIdx.status) ──
        if (typeof colIdx !== 'undefined' && colIdx.status !== -1) {
            var statusVal = row[colIdx.status];
            if (statusVal && String(statusVal).toLowerCase().includes(kwL)) return true;
        }

        // ── AI 등록 업무 추가 필드 ──
        if (row._aiMatchKeywords && row._aiMatchKeywords.some(function(k) {
            return String(k).toLowerCase().includes(kwL);
        })) return true;
        if ((row._aiSourceSnippet || '').toLowerCase().includes(kwL)) return true;
        if ((row._aiMatchBasis   || '').toLowerCase().includes(kwL)) return true;

        return false;
    }

    window._gsRowMatches = _rowMatches;   // 시험용(tests/project-open-search.test.js) — 행 판정 그 자체

    function _applySearch() {
        _matchedIndices = [];
        var tbody = document.getElementById('table-body');
        if (!tbody) return;

        var raw = _query;
        var isProject = raw.startsWith('@');
        var isHash    = raw.startsWith('#');
        var isAiAll   = raw.toLowerCase() === '#ai';
        var isAlarm   = !isProject && !isHash && _alarmWords.test(raw.trim());
        var kw = isProject ? raw.slice(1) : isHash ? raw.slice(1) : raw;
        var active = kw.length > 0;

        // 검색어가 바뀌면 기존 하이라이트 전체 제거
        var queryChanged = _query !== _lastAutoNavQuery;
        if (queryChanged) _clearAllHighlights();

        var matchCount = 0;

        var rows = tbody.querySelectorAll('tr[data-row-index]');
        rows.forEach(function(tr) {
            var idx = parseInt(tr.getAttribute('data-row-index'), 10);
            var gRow = (typeof globalData !== 'undefined') ? globalData[idx] : null;
            var matches = !active || _rowMatches(gRow, kw, isProject, isAiAll, isAlarm);
            // ⚡ [2026-10-28] 아래에서 보이게 될 행이 지연 렌더 자리표시(js/04j)면 먼저 채운다 —
            //    빈 행이 보이거나 글자 하이라이트가 빈 행에 걸리는 일이 없게.
            if (tr.hasAttribute('data-lazy') && !(active && !matches && _mode === 'filter') && window._ganttHydrateRow) window._ganttHydrateRow(tr);

            // 하이라이트/필터
            if (active) {
                if (matches) {
                    tr.classList.add('gantt-search-match');
                    tr.classList.remove('gantt-search-dim');
                    _matchedIndices.push(idx);
                    matchCount++;
                    // ── 텍스트 하이라이트 (행 테두리 대신) ──
                    if (!isAiAll && !isAlarm) _highlightTextInRow(tr, kw);
                } else if (_mode === 'filter') {
                    tr.style.display = 'none';
                    tr.classList.remove('gantt-search-match');
                } else {
                    tr.classList.remove('gantt-search-match');
                    tr.classList.add('gantt-search-dim');
                    tr.style.display = ''; // 🐛 filter→highlight 전환 시 숨겨진 행 복원
                }
            } else {
                tr.classList.remove('gantt-search-match', 'gantt-search-dim');
                // ⚡ [2026-10-28] 검색이 꺼지면 보이기/숨기기는 applyFilters()에 맡긴다(아래 루프 뒤) —
                //    예전엔 여기서 전 행을 보이게 해서 검색을 지우면 접어둔 WBS가 전부 펼쳐졌고,
                //    지연 렌더(js/04j) 이후엔 숨은 행 전체를 한꺼번에 그리는 비용까지 붙는다.
            }

            // 매칭 행은 항상 보이게
            if (active && matches) tr.style.display = '';

            // 체크박스
            _updateRowCheckbox(tr, idx, matches && active);
        });

        // 네비게이션: 검색어가 바뀌면 오늘 날짜 가장 가까운 위치로 자동 이동
        if (active && _matchedIndices.length && queryChanged) {
            _lastAutoNavQuery = _query;
            _navIndex = _findTodayNavIndex();
            _scrollToMatch(_navIndex);
        } else {
            _navIndex = Math.min(_navIndex, _matchedIndices.length - 1);
        }
        _updateNavCount(matchCount);
        var cardBtn = document.getElementById('gantt-search-card');
        if (cardBtn) cardBtn.style.display = (active && matchCount) ? '' : 'none';

        // ☑️ 헤더 "전체 선택" 체크박스 — 검색 재적용(재렌더 포함)마다 표시/체크 상태를 맞춘다.
        _syncSelectAllHeadCheckbox();

        // 일괄처리 툴바 업데이트
        _updateBulkBar(active);

        // 검색바 표시
        if (active) _showSearchBar();

        // 🐛 [2026-09-13 버그수정] 검색이 tr.style.display를 직접 바꾸지만 applyFilters()를
        //    호출하지 않아서 .row-num-span 번호가 갱신되지 않는 버그 → 검색 후 보이는 행만
        //    순서대로 번호를 다시 매긴다(applyFilters 전체 재호출보다 가볍고 충돌 없음).
        if (!active && typeof applyFilters === 'function') applyFilters(); // 검색 해제 → WBS 접힘·필터 상태로 복귀(번호도 여기서)
        else _gsRenumberRows();

        _lastAppliedQuery = _query;   // 이 입력은 이제 "반영됨" — Enter 가 재적용 대신 다음 결과로 이동한다
    }

    // 현재 화면에 보이는 행만 순서대로 No. 번호 재할당
    function _gsRenumberRows() {
        var tbody = document.querySelector('#gantt-table tbody');
        if (!tbody) return;
        var n = 1;
        tbody.querySelectorAll('tr[data-row-index]').forEach(function(tr) {
            if (tr.style.display === 'none') return;
            var noTd = tr.querySelector('.no-td');
            if (!noTd) return;
            var span = noTd.querySelector('.row-num-span');
            if (span) span.textContent = n++;
        });
    }

    // ─── 네비게이션 ────────────────────────────────────────────────────────────

    function _navGo(delta) {
        if (!_matchedIndices.length) return;
        _navIndex = (_navIndex + delta + _matchedIndices.length) % _matchedIndices.length;
        _scrollToMatch(_navIndex);
        _updateNavCount(_matchedIndices.length);
    }

    function _scrollToMatch(n) {
        var idx = _matchedIndices[n];
        var tbody = document.getElementById('table-body');
        if (!tbody) return;
        var tr = tbody.querySelector('tr[data-row-index="' + idx + '"]');
        if (tr) tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
        // 현재 위치 행 강조 (focus ring 교체)
        tbody.querySelectorAll('tr.gantt-search-focus').forEach(function(r) { r.classList.remove('gantt-search-focus'); });
        if (tr) tr.classList.add('gantt-search-focus');
    }

    function _updateNavCount(total) {
        var countEl = document.getElementById('gantt-ai-search-count');
        if (!countEl) return;
        if (!total && total !== 0) total = _matchedIndices.length;
        if (total === 0) { countEl.textContent = ''; return; }
        var cur = _navIndex >= 0 ? (_navIndex + 1) + '/' : '';
        countEl.textContent = '매칭 ' + cur + total + '건';
    }

    // ─── 행별 체크박스 ──────────────────────────────────────────────────────────

    // 🐛 [2026-09-16 실사용 버그수정] "AI 검색에서 조회하고 V 체크할 때 배경에 있는 핀셋이
    // 눌려지는" 버그 — 원인은 이 체크박스를 `.no-td`(No. 열) 셀에 `position:absolute;left:2px`
    // 로 얹었는데, 그 셀의 실제 내용(📌 핀 + 번호)은 flexbox로 **가운데 정렬**돼 있어서
    // 절대좌표 left:2px가 항상 그 가운데 정렬된 내용과 겹칠 위험이 있었고, 특히 알림이 켜진
    // 행은 핀 아이콘이 `transform:scale(1.3)`로 30% 커져서(04j-core-app-upload-utils-5.js의
    // .no-td 렌더링) 체크박스의 14×14px 히트박스를 벗어나 삐져나온 핀 영역에 클릭이 그대로
    // 핀 쪽으로 히트되며 알림이 잘못 토글됐다. **수정**: 절대좌표 오버레이 대신, `.no-td` 안의
    // 기존 flex 컨테이너(핀+번호를 감싼 div) 맨 앞에 체크박스를 **정적(static) flex 항목으로**
    // 끼워 넣는다 — flexbox가 자리를 자연스럽게 배분하므로 핀이 확대돼도 물리적으로 겹칠 수
    // 없다(좌표 계산에 의존하지 않는 구조적 해결).
    function _updateRowCheckbox(tr, idx, show) {
        var firstTd = tr.querySelector('td:first-child');
        if (!firstTd) return;
        var flexWrap = firstTd.querySelector(':scope > div') || firstTd;

        var cb = tr.querySelector('.gantt-ai-cb');
        if (show) {
            if (!cb) {
                cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.className = 'gantt-ai-cb';
                cb.style.cssText = 'width:14px;height:14px;cursor:pointer;flex-shrink:0;accent-color:#d63384;';
                cb.addEventListener('change', function() {
                    // 클릭 시점에 항상 이 <tr>이 "지금" 가리키는 행을 다시 읽는다(재렌더로
                    // idx가 바뀌었을 가능성에 대비 — 위 _selected 선언부 주석 참고).
                    var row = globalData[parseInt(tr.getAttribute('data-row-index'), 10)];
                    if (!row) return;
                    if (this.checked) _selected.add(row);
                    else _selected.delete(row);
                    _syncSelectAllHeadCheckbox();
                    _updateBulkBar(true);
                });
                flexWrap.insertBefore(cb, flexWrap.firstChild);
            }
            cb.checked = _selected.has(globalData[idx]);
            cb.style.display = '';
        } else if (cb) {
            cb.style.display = 'none';
            _selected.delete(globalData[idx]);
        }
    }

    // ☑️ [2026-11-11] 검색 결과 전체 선택/해제 — 헤더 체크박스("No." 왼쪽)와 일괄처리 툴바
    //    "전체 선택" 버튼이 **같은 함수**를 쓴다(전엔 버튼 쪽에만 있던 로직을 복제하지 않고 뗐다).
    window._ganttSearchToggleSelectAll = function(on) {
        if (on) {
            _matchedIndices.forEach(function(i) { if (globalData[i]) _selected.add(globalData[i]); });
        } else {
            _selected.clear();
        }
        var tbody = document.getElementById('table-body');
        if (tbody) tbody.querySelectorAll('.gantt-ai-cb').forEach(function(cb) {
            var idx = parseInt(cb.closest('tr').getAttribute('data-row-index'), 10);
            cb.checked = _selected.has(globalData[idx]);
        });
        _syncSelectAllHeadCheckbox();
        _updateBulkBar(true);
    };

    // 헤더 체크박스 표시/체크/부분선택(indeterminate) 상태를 지금 선택 현황에 맞춘다.
    // ⚠️ 검색이 꺼지면 숨긴다 — 매칭된 게 없는데 체크박스만 남아 있으면 뭘 누르는지 알 수 없다.
    function _syncSelectAllHeadCheckbox() {
        var cb = document.getElementById('gantt-search-selall-head');
        if (!cb) return;
        var active = _query.length > 0;
        cb.style.display = active ? 'inline-block' : 'none';
        if (!active || !_matchedIndices.length) {
            cb.checked = false; cb.indeterminate = false;
            return;
        }
        var selCount = _matchedIndices.reduce(function(n, i) {
            return n + (globalData[i] && _selected.has(globalData[i]) ? 1 : 0);
        }, 0);
        cb.checked = selCount === _matchedIndices.length;
        cb.indeterminate = selCount > 0 && selCount < _matchedIndices.length;
    }

    // ─── 일괄처리 툴바 ─────────────────────────────────────────────────────────

    function _ensureBulkBar() {
        if (document.getElementById('gantt-ai-bulk-bar')) return;
        var bar = document.createElement('div');
        bar.id = 'gantt-ai-bulk-bar';
        bar.style.cssText =
            'display:none;position:sticky;top:0;z-index:1200;' +
            'background:#3a5561;border-bottom:2px solid #2a4250;' +  // 어두운 파스텔 틸
            'padding:7px 14px;align-items:center;gap:9px;flex-wrap:wrap;font-size:13px;';
        bar.innerHTML =
            '<span id="gantt-ai-bulk-count" style="font-weight:700;white-space:nowrap;color:#e8f4f6;"></span>' +
            '<button id="gantt-ai-bulk-card"' +  // 🟣 이슈 카드
            '  style="padding:4px 13px;background:#e5dbff;color:#5f3dc4;border:1px solid #b197fc;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;">🎯 이슈 카드로 묶기</button>' +
            // ✂️ [2026-12-02 사용자 결정] 전체 선택(머리글 체크박스와 중복)·오매칭 삭제+학습·AI 태그 해제는 뺐다 — 삭제는 하나.
            '<button id="gantt-ai-bulk-del"' +  // 🔴 Red 파스텔
            '  style="padding:4px 13px;background:#fccfcf;color:#8b1a2a;border:1px solid #f09090;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600;">🗑️ 일괄 삭제</button>' +
            '<button id="gantt-ai-bulk-cancel"' +
            '  style="padding:4px 10px;background:#6a8a96;color:#e8f4f6;border:1px solid #4a6878;border-radius:5px;cursor:pointer;font-size:12px;">취소</button>';

        var container = document.getElementById('table-container');
        if (container) container.insertBefore(bar, container.firstChild);

        document.getElementById('gantt-ai-bulk-cancel').addEventListener('click', function() {
            _selected.clear();
            _updateBulkBar(_query.length > 0);
        });

        document.getElementById('gantt-ai-bulk-card').addEventListener('click', function(e) {
            if (!_selected.size || !window.wbFromGanttRows) return;
            var idxs = Array.from(_selected).map(function(r) { return globalData.indexOf(r); }).filter(function(i) { return i >= 0; });
            window.wbFromGanttRows(idxs, { label: _query.charAt(0) === '@' || _query.charAt(0) === '#' ? '' : _query, ev: e, noKey: true });
        });

        document.getElementById('gantt-ai-bulk-del').addEventListener('click', function() {
            if (!_selected.size) return;
            _openDeleteDialog();
        });

    }

    // ─── 🚫 [2026-12-02 사용자 요청] 일괄 삭제 창 — "왜 여기 왔나" + "다음부터 이 프로젝트로 가져오지 않을 단어" ──
    //    "프로젝트와 관련 없는 키워드로 조회해서 삭제하고 있는데, 오매칭 원인은 찾아주고 다음부터 그 키워드는 가져오지
    //    말아야 하지 않나". 원인은 행에 이미 적혀 있다(_aiMatchBasis = 판정기 js/74 의 사유 "🧭 식별자 일치: …").
    //    단어는 **사람이 고른 것만** Summary ▸ 메일 제외 키워드(projectMeta.메일제외키워드)에 들어가고, 판정기가
    //    그 단어가 든 메일을 이 프로젝트 후보에서 뺀다. 검색어는 미리 체크, 원인 단어는 체크 안 함(사람이 본다).
    //    메일 행은 "이 프로젝트 아님"으로 배분 기록에 남겨(mailRouteCorrect) 같은 스레드가 다시 오지 않게 한다.
    var _delCtx = null;
    function _gsEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function _rowTaskName(row) {
        var l = row._level;
        return String((l === 0 ? row._origDev : l === 1 ? row._origT1 : l === 2 ? row._origT2 : l === 3 ? row._origT3 : row._origT4) || '').replace(/\s*＊AI📧\s*$/, '');
    }
    function _rowIsMail(row) {
        if (row._mailRaw) return true;
        var ci = window.colIdx || {};
        var c = ci.content != null ? String(row[ci.content] || '') : '';
        return /\[출처\]|\[핵심내용\]/.test(c);
    }
    /** 행 하나의 배치 원인 → { label, words[] } */
    function _rowCause(row) {
        var b = String(row._aiMatchBasis || '').trim();
        if (b) {
            var det = b.split(' · 🤖 ')[0].replace(/^🧭\s*/, '').trim();
            var words = [];
            var m = det.match(/식별자 일치(?:\(강한 단서\))?:\s*([^()]+)/) || det.match(/identifier(?: \(strong\))?:\s*([^()]+)/);
            if (m) m[1].split(',').forEach(function (w) { w = w.trim(); if (w) words.push(w); });
            if (/^🧭/.test(b)) return { label: det, words: words };
            return { label: window._t('AI 판단: ', 'AI: ') + b.replace(/^🤖\s*/, '').slice(0, 80), words: words };
        }
        if (_rowIsMail(row)) return { label: window._t('메일 업무 — 배치 근거가 기록되지 않음(옛 방식으로 들어옴)', 'mail task — no routing reason recorded (older path)'), words: [] };
        return { label: window._t('사람이 만든 업무(메일 아님)', 'manually created task (not from mail)'), words: [] };
    }
    function _queryWords() {
        var q = String(_query || '').trim();
        if (!q || q.charAt(0) === '@' || q.charAt(0) === '#') return [];
        return q.split(/[,，;]+|\s+/).map(function (w) { return w.replace(/^["']|["']$/g, '').trim(); })
            .filter(function (w) { return w.length >= 2 && !/^\d{1,4}([.\/-]\d{1,2}){0,2}$/.test(w) && w.indexOf('~') === -1 && w !== '오늘'; });
    }
    function _curExclude() {
        var raw = (window.projectMeta && window.projectMeta.메일제외키워드) || '';
        var el = document.getElementById('sum-mail-exclude'); if (el && el.value) raw = el.value;
        return window._parseMailKeywords ? window._parseMailKeywords(raw) : String(raw).split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    }
    function _wNorm(w) { return String(w || '').toLowerCase().replace(/[^0-9a-z가-힣]+/g, ''); }

    function _openDeleteDialog() {
        var rows = Array.from(_selected).filter(function (r) { return r && globalData.indexOf(r) !== -1; });
        if (!rows.length) return;
        var groups = {}, order = [], causeWords = {};
        rows.forEach(function (r) {
            var c = _rowCause(r);
            if (!groups[c.label]) { groups[c.label] = { n: 0, ex: [] }; order.push(c.label); }
            groups[c.label].n++;
            if (groups[c.label].ex.length < 2) groups[c.label].ex.push(_rowTaskName(r));
            c.words.forEach(function (w) { causeWords[w] = (causeWords[w] || 0) + 1; });
        });
        order.sort(function (a, b) { return groups[b].n - groups[a].n; });
        var mailN = rows.filter(_rowIsMail).length;
        var existing = _curExclude(), exN = {};
        existing.forEach(function (w) { exN[_wNorm(w)] = 1; });
        var cand = [], seen = {};
        _queryWords().forEach(function (w) { var n = _wNorm(w); if (n.length >= 2 && !seen[n] && !exN[n]) { seen[n] = 1; cand.push({ w: w, on: true, why: window._t('검색어', 'search') }); } });
        Object.keys(causeWords).sort(function (a, b) { return causeWords[b] - causeWords[a]; }).forEach(function (w) {
            var n = _wNorm(w); if (n.length >= 2 && !seen[n] && !exN[n]) { seen[n] = 1; cand.push({ w: w, on: false, why: window._t('배치 원인 ', 'cause ') + causeWords[w] + window._t('건', '') }); }
        });
        _delCtx = { rows: rows, cand: cand };
        var T = window._t;
        var h = '';
        h += '<div style="font-size:12.5px; color:#333; margin-bottom:6px; font-weight:600;">' + _gsEsc(T('왜 이 프로젝트에 들어왔나', 'Why these tasks came into this project')) + '</div>';
        h += '<div style="border:1px solid var(--ui-cell-line, #dde3ea); border-radius:6px; max-height:190px; overflow-y:auto; margin-bottom:12px;">';
        order.forEach(function (lb, i) {
            var g = groups[lb];
            h += '<div style="padding:6px 8px; font-size:12px; ' + (i ? 'border-top:1px solid var(--ui-cell-line, #eef1f4);' : '') + '">'
               + '<b style="color:var(--ui-accent, #00707d);">' + g.n + T('건', '') + '</b> · ' + _gsEsc(lb)
               + '<div style="color:#888; font-size:11px; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="' + _gsEsc(g.ex.join('\n')) + '">' + _gsEsc(T('예: ', 'e.g. ') + g.ex.join(' / ')) + '</div></div>';
        });
        h += '</div>';
        h += '<div style="font-size:12.5px; color:#333; margin-bottom:4px; font-weight:600;">' + _gsEsc(T('다음부터 이 프로젝트로 가져오지 않을 단어', 'Words to keep out of this project from now on')) + '</div>';
        h += '<div style="font-size:11px; color:#888; margin-bottom:6px;">' + _gsEsc(T('메일 제목이나 본문(이번 답장 글)에 이 단어가 있으면 이 프로젝트로는 배치하지 않습니다 · Summary ▸ 메일 제외 키워드에서 고치거나 뺄 수 있습니다', 'Mails with one of these words in the subject or latest reply are never placed here · edit in Summary ▸ Mail Exclude Words')) + '</div>';
        h += '<div id="gsdel-words" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:6px;">';
        cand.forEach(function (c, i) {
            h += '<label style="display:inline-flex; align-items:center; gap:4px; padding:2px 9px; border:1px solid var(--ui-cell-line, #cfd8e3); border-radius:12px; font-size:12px; cursor:pointer; background:#fff;">'
               + '<input type="checkbox" data-gsdel-w="' + i + '"' + (c.on ? ' checked' : '') + '> ' + _gsEsc(c.w)
               + ' <span style="color:#999; font-size:10.5px;">' + _gsEsc(c.why) + '</span></label>';
        });
        if (!cand.length) h += '<span style="color:#999; font-size:12px;">' + _gsEsc(T('제안할 단어가 없습니다 — 아래 칸에 직접 적을 수 있습니다', 'No suggestions — type words below')) + '</span>';
        h += '</div>';
        h += '<input id="gsdel-extra" type="text" class="u-input" placeholder="' + _gsEsc(T('직접 추가 (쉼표로 구분)', 'Add more (comma-separated)')) + '" style="width:100%; box-sizing:border-box; margin-bottom:6px;">';
        if (existing.length) h += '<div style="font-size:11px; color:#888; margin-bottom:10px;">' + _gsEsc(T('이미 제외 중: ', 'Already excluded: ') + existing.join(', ')) + '</div>';
        if (mailN) {
            h += '<label style="display:flex; gap:6px; align-items:flex-start; font-size:12px; color:#333; margin:8px 0 2px; cursor:pointer;">'
               + '<input type="checkbox" id="gsdel-correct" checked style="margin-top:2px;"> <span>' + _gsEsc(T('메일에서 온 ' + mailN + '건은 "이 프로젝트 아님"으로 기록 — 같은 메일 스레드가 다시 이 프로젝트로 오지 않게', 'Record the ' + mailN + ' mail task(s) as "not this project" so the same thread does not come back')) + '</span></label>';
        }
        var m = document.getElementById('gsdel-overlay');
        if (!m) {
            m = document.createElement('div');
            m.id = 'gsdel-overlay';
            m.style.cssText = 'display:none; position:fixed; inset:0; z-index:9200; pointer-events:none; background:none;';
            m.innerHTML =
                '<div id="gsdel-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(620px,94vw); max-height:88vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
                  '<div id="gsdel-drag" style="flex-shrink:0; padding:13px 18px; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; cursor:grab;">' +
                    '<span id="gsdel-title"></span>' +
                    '<button onclick="window._gsDelClose()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button>' +
                  '</div>' +
                  '<div id="gsdel-body" style="flex:1; min-height:0; overflow-y:auto; padding:14px 18px;"></div>' +
                  '<div style="flex-shrink:0; padding:10px 18px 14px; display:flex; justify-content:flex-end; gap:8px; border-top:1px solid var(--ui-cell-line, #eef1f4);">' +
                    '<button onclick="window._gsDelClose()" style="height:31px; padding:0 14px; border:1px solid #cfd8e3; background:#fff; border-radius:6px; cursor:pointer; font-size:13px;">' + _gsEsc(T('취소', 'Cancel')) + '</button>' +
                    '<button id="gsdel-go" onclick="window._gsDelConfirm()" style="height:31px; padding:0 16px; border:1px solid #e03131; background:#e03131; color:#fff; border-radius:6px; cursor:pointer; font-size:13px; font-weight:600;"></button>' +
                  '</div>' +
                '</div>';
            document.body.appendChild(m);
            if (window._makeDraggable) window._makeDraggable('gsdel-box', 'gsdel-drag');
            if (window._bindClickToFront) window._bindClickToFront('gsdel-overlay');
        }
        document.getElementById('gsdel-title').textContent = '🗑️ ' + T(rows.length + '건 삭제', 'Delete ' + rows.length + ' task(s)');
        document.getElementById('gsdel-go').textContent = T('🗑️ 삭제', '🗑️ Delete');
        document.getElementById('gsdel-body').innerHTML = h;
        m.style.display = 'flex';
        if (window.bringModalToFront) window.bringModalToFront('gsdel-overlay');
    }
    window._gsOpenDeleteDialog = _openDeleteDialog;
    window._gsDelClose = function () { var m = document.getElementById('gsdel-overlay'); if (m) m.style.display = 'none'; _delCtx = null; };
    window._gsDelConfirm = function () {
        var ctx = _delCtx; if (!ctx) return;
        var body = document.getElementById('gsdel-body');
        var words = [];
        ctx.cand.forEach(function (c, i) { var cb = body && body.querySelector('[data-gsdel-w="' + i + '"]'); if (cb && cb.checked) words.push(c.w); });
        var extra = document.getElementById('gsdel-extra');
        if (extra && extra.value) extra.value.split(/[,，;]+/).forEach(function (w) { w = w.trim(); if (w.length >= 2) words.push(w); });
        var corr = document.getElementById('gsdel-correct');
        var doCorrect = !!(corr && corr.checked);
        // 1) 제외 단어 — projectMeta + Summary 칸(저장 때 collectTabData 가 칸을 다시 읽으므로 둘 다)
        var added = 0;
        if (words.length) {
            var cur = _curExclude(), have = {};
            cur.forEach(function (w) { have[_wNorm(w)] = 1; });
            words.forEach(function (w) { var n = _wNorm(w); if (n.length >= 2 && !have[n]) { have[n] = 1; cur.push(w); added++; } });
            if (added) {
                var v = cur.join(', ');
                window.projectMeta = window.projectMeta || {};
                window.projectMeta.메일제외키워드 = v;
                var el = document.getElementById('sum-mail-exclude'); if (el) el.value = v;
                if (window._markNonGanttDirty) window._markNonGanttDirty();
                try { window._projectIndexCache = { data: null, at: 0 }; } catch (e) { /* 무시 */ }
            }
        }
        // 2) 메일 행 → "이 프로젝트 아님" 배분 기록
        var corrected = 0;
        if (doCorrect && window.mailRouteCorrect) {
            var fid = window.currentDriveFileId || '';
            ctx.rows.forEach(function (r) { if (r && r._mailRaw && globalData.indexOf(r) !== -1) { if (window.mailRouteCorrect(fid, r._mailRaw, '간트 검색 일괄 삭제')) corrected++; } });
        }
        window._gsDelClose();
        _selected.clear();
        ctx.rows.forEach(function (r) { _selected.add(r); });
        var n = _batchDelete(false);
        var msg = n + window._t('건 삭제', ' deleted');
        if (added) msg += window._t(' · 제외 단어 ' + added + '개 등록(Summary ▸ 메일 제외 키워드)', ' · ' + added + ' exclude word(s) added');
        if (corrected) msg += window._t(' · 메일 ' + corrected + '건 "이 프로젝트 아님" 기록', ' · ' + corrected + ' mail(s) marked "not this project"');
        if (window.showToast) window.showToast('🗑️ ' + msg, 'success'); else if (window._showAiToast) window._showAiToast('🗑️ ' + msg);
    };

    function _updateBulkBar(searchActive) {
        _ensureBulkBar();
        var bar = document.getElementById('gantt-ai-bulk-bar');
        if (!bar) return;
        var countEl = document.getElementById('gantt-ai-bulk-count');

        if (searchActive && _selected.size > 0) {
            bar.style.display = 'flex';
            if (countEl) countEl.textContent = _selected.size + '건 선택됨';
        } else {
            bar.style.display = 'none';
        }
    }

    // ─── 일괄 삭제 ─────────────────────────────────────────────────────────────

    function _batchDelete(withLearning) {
        // _selected는 행 "객체" 집합이라(위 선언부 주석 참고) 정렬 순서는 중요하지 않다 —
        // 각 행을 지우기 직전에 항상 `globalData.indexOf(row)`로 "지금" 위치를 다시 찾으므로,
        // 이 루프 도중이든 그 이전이든 배열이 몇 번을 재배치됐든 항상 정확한 행이 지워진다.
        var targetRows = Array.from(_selected);
        var learned = 0;
        var deletedCount = 0;

        targetRows.forEach(function(row) {
            if (!row) return;
            var idx = globalData.indexOf(row);
            if (idx === -1) return; // 이미 다른 경로로 삭제된 경우 등 — 조용히 건너뜀
            var l = row._level;
            var taskName = (l===0?row._origDev:l===1?row._origT1:l===2?row._origT2:l===3?row._origT3:row._origT4) || '업무';

            if (withLearning && row._aiRegistered) {
                // 💡 [버그 수정 2026-09-06] fileId 우선으로 통일 — 25-ai-learning.js 상단 주석 참고.
                var projectKey = window.currentDriveFileId || window.currentDriveFileName || '__unknown__';
                if (window._writeLearningEntry) {
                    window._writeLearningEntry(projectKey, {
                        type: 'negative_match',
                        reason: '일괄오매칭삭제',
                        taskName: taskName,
                        confidence: row._aiConfidence || '',
                        matchedProjectId: row._aiMatchedProjectId || '',
                        matchedProjectName: row._aiMatchedProjectName || projectKey,
                        matchBasis: row._aiMatchBasis || '',
                        matchKeywords: row._aiMatchKeywords || [],
                        sourceSnippet: row._aiSourceSnippet || '',
                        registeredAt: row._aiRegisteredAt || ''
                    });
                }
                learned++;
            }

            globalData.splice(idx, 1);
            deletedCount++;
            window.changeLogs && window.changeLogs.push({
                time: new Date().toLocaleString('ko-KR'),
                userName: window.currentUserName || '비로그인',
                rowName: idx, colName: '행 조작', rowNameIsIndex: true,
                oldVal: taskName, newVal: '일괄삭제' + (withLearning ? '(AI학습)' : '')
            });
        });

        _selected.clear();
        _clearSearch();
        window.recalculateSchedules();

        if (withLearning) {
            var msg = deletedCount + '건 삭제됨';
            if (learned) msg += ' / ' + learned + '건 학습 기록';
            window._showAiToast && window._showAiToast('🗑️ ' + msg);
        }
        return deletedCount;   // 토스트는 부르는 쪽(_gsDelConfirm)이 한 줄로
    }

    // ─── 셀 키보드 포커스 & 네비게이션 ──────────────────────────────────────────
    // 💡 [2026-09-13 신규] Gantt 셀 클릭 시 포커스 추적 → 화살표·Enter 키보드 조작
    //
    // 셀 타입별 Enter 동작:
    //   WBS 업무명   → onRowNoClick (행 액션 메뉴)
    //   기간·날짜 등  → makeEditable (텍스트 직접 편집)
    //   상태(Status) → <select> 포커스
    //   상세내용     → toggleDetailExpand (펼치기/접기)
    //   No.·차트열   → 없음 (스킵)

    /** 편집 중(contenteditable·input·textarea·select 포커스)인지 확인 */
    function _isEditingAnywhere() {
        var a = document.activeElement;
        if (!a) return false;
        if (a.isContentEditable) return true;
        var t = a.tagName;
        return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT';
    }

    /** 차트열처럼 키보드 스킵 대상 td인지
     *  · no-td(번호·📌핀 셀)는 스킵 해제 — Enter로 알람 토글 가능
     *  · canvas를 직접 포함하는 차트 셀만 스킵 유지 */
    function _isSkipCell(td) {
        if (!td) return true;
        if (td.querySelector('canvas')) return true;   // 차트 셀만 스킵
        return false;
    }

    /**
     * 현재 팔렛트에 맞는 kb 포커스 색 반환
     * · 기본 teal 팔렛트: 파란색 #1971c2
     * · 사용자 지정 팔렛트: darkText 색의 보색(hue+180°) — 팔렛트 색과 최대 대비
     */
    function _getFocusColor() {
        try {
            var darkText = window._cpRoleHex && window._cpRoleHex('darkText');
            // 기본 팔렛트(teal #00707d)이면 파란색 그대로
            if (!darkText || darkText.toLowerCase() === '#00707d') return '#1971c2';

            // hex → HSL 변환
            var hex = darkText.replace('#','');
            if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
            var r=parseInt(hex.slice(0,2),16)/255;
            var g=parseInt(hex.slice(2,4),16)/255;
            var b=parseInt(hex.slice(4,6),16)/255;
            var max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min, h, l=(max+min)/2;
            if (!d) return '#1971c2';
            var s = l>0.5 ? d/(2-max-min) : d/(max+min);
            if      (max===r) h=((g-b)/d+(g<b?6:0))/6;
            else if (max===g) h=((b-r)/d+2)/6;
            else              h=((r-g)/d+4)/6;
            // 보색: hue +180°, 채도 55~75%, 명도 38% (충분히 진해서 outline으로 보임)
            var compH = Math.round((h*360+180)%360);
            var compS = Math.round(Math.max(55, Math.min(75, s*100)));
            return 'hsl('+compH+','+compS+'%,38%)';
        } catch(e) { return '#1971c2'; }
    }
    // 전역 노출 — 04e-core-app-undo-redo.js의 highlightRow/highlightRowChildren에서 사용
    window._ganttGetFocusColor = _getFocusColor;

    /**
     * WBS 행 하이라이트 색을 tr에 CSS 변수로 적용
     * isChild=true → 자식 행(더 옅은 배경, 테두리 없음)
     */
    function _applyHlColorToTr(tr, isChild) {
        var color = _getFocusColor();
        var bg;
        if (color.startsWith('hsl(')) {
            var inner = color.slice(4, -1); // "H, S%, L%"
            bg = isChild ? 'hsla(' + inner + ', 0.09)' : 'hsla(' + inner + ', 0.15)';
        } else {
            // hex: 15% ≈ 0x26, 9% ≈ 0x17
            bg = isChild ? (color + '17') : (color + '26');
        }
        tr.style.setProperty('--gantt-hl-color', color);
        tr.style.setProperty('--gantt-hl-bg',    bg);
    }
    window._ganttApplyHlColor = _applyHlColorToTr;

    /** 키보드 포커스 해제 — 저장해둔 inline 스타일 복원 */
    function _clearKbFocus() {
        if (!_kbCell) return;
        var tds = _kbCell.tr.querySelectorAll('td');
        var td = tds[_kbCell.tdIdx];
        if (td) {
            // 저장해뒀던 원래 inline outline/background 복원
            td.style.outline        = _kbCell.prevOutline        != null ? _kbCell.prevOutline        : '';
            td.style.outlineOffset  = _kbCell.prevOutlineOffset  != null ? _kbCell.prevOutlineOffset  : '';
            td.classList.remove('gantt-kb-active');
        }
        _kbCell.tr.classList.remove('gantt-kb-row');
        _kbCell.tr.style.removeProperty('--gantt-kb-row-color');
        _kbCell = null;
    }

    /** tdIdx 위치에 키보드 포커스 이동 — 팔렛트 보색을 inline style로 적용 */
    function _setKbFocus(tr, tdIdx) {
        _clearKbFocus();
        if (!tr) return;
        var tds = tr.querySelectorAll('td');
        if (tdIdx < 0 || tdIdx >= tds.length) return;
        var td = tds[tdIdx];
        var color = _getFocusColor();
        // 기존 inline 스타일 저장 후 포커스 outline 적용
        _kbCell = {
            tr: tr, tdIdx: tdIdx,
            prevOutline:       td.style.outline       || '',
            prevOutlineOffset: td.style.outlineOffset || ''
        };
        td.style.outline       = '2px solid ' + color;
        td.style.outlineOffset = '-2px';
        td.classList.add('gantt-kb-active');
        tr.classList.add('gantt-kb-row');
        // CSS 변수로 행 왼쪽 인디케이터 색도 동기화
        tr.style.setProperty('--gantt-kb-row-color', color);
        td.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        // 💡 [2026-09-14 신규] 나중에 포커스가 풀려도(마우스 클릭 등) "마지막으로 키보드 탐색하던
        //    자리"를 기억해둔다 — _clearKbFocus는 이 값을 절대 건드리지 않음(아래 참고).
        var _rowIdxAttr = parseInt(tr.getAttribute('data-row-index'), 10);
        if (!isNaN(_rowIdxAttr)) _lastKbCellInfo = { rowIndex: _rowIdxAttr, tdIdx: tdIdx };
    }

    /**
     * 💡 [2026-09-13 버그수정, 2026-09-14 재수정] 날짜 확정(_calConfirm)이나 텍스트 편집 저장
     * (blurCell)처럼 셀 액션이 recalculateSchedules()/renderTable()로 tbody 전체를 다시 그리면,
     * 그 순간 _kbCell.tr은 이미 DOM에서 떨어져나간(stale) 옛 <tr>을 계속 가리키게 된다 — 이후
     * 방향키를 누르면 rows.indexOf(stale tr)가 -1이 되어 "맨 위 행으로 튐"으로 보이는 버그가 됐다.
     *
     * [2026-09-14] 처음 수정에서는 액션 직후 "바로" 새 tr을 찾았는데, recalculateSchedules()는
     * 내부에서 setTimeout(...,10)으로 실제 renderTable() 호출을 한 틱 미룬다(날짜/기간/WBS 등
     * "일정에 영향 주는" 컬럼을 고쳤을 때 타는 경로 — 달력으로 시작/완료일을 바꾸는 경우가 대표적).
     * 그래서 "바로" 찾으면 아직 안 바뀐 옛(곧 사라질) <tr>을 찾아 거기 포커스를 되씌우고 마는데,
     * 10ms 뒤 진짜 재렌더가 일어나면 그 tr째 통째로 교체되면서 방금 되살린 포커스도 같이
     * 사라져버렸다(그 뒤로 아무도 다시 잡아주지 않아 다음 방향키에서 "맨 위 행으로 튐"으로 나타남).
     * 내부 지연(10ms)보다 확실히 긴 지연 뒤에 재탐색하도록 바꿔서, 재렌더가 늦게 오든(달력·기간 등
     * 일정 관련 컬럼) 이미 끝나 있든(상세내용처럼 동기 렌더인 컬럼) 항상 최종 tr에 포커스가 남는다.
     */
    function _reanchorKbFocus(rowIndex, tdIdx) {
        if (rowIndex === null || rowIndex === undefined || isNaN(rowIndex) || tdIdx === null || tdIdx === undefined) return;
        setTimeout(function() {
            var newTr = document.querySelector('tr[data-row-index="' + rowIndex + '"]');
            if (!newTr) return;
            // 💡 [2026-09-14 버그수정] 예전엔 여기서 _kbCell을 미리 null로 비웠는데(stale해진 옛
            //    tr을 clearKbFocus가 건드리지 않게 하려는 의도) — _setKbFocus가 내부에서 부르는
            //    _clearKbFocus는 이미 DOM에서 떨어져나간 노드에 스타일을 지워도 안전(화면에 아무
            //    영향 없음)해서 애초에 미리 비울 필요가 없었고, 오히려 방향키를 빠르게 연타해 이
            //    함수가 겹쳐 여러 번 예약되면 매번 "이전 타이머가 남긴 outline"의 존재 자체를
            //    _kbCell에서 지워버려 못 찾게 만들었다 — 그 결과 오래된 outline이 지워지지 않고
            //    새 outline과 함께 동시에 남는 "고스트 테두리 박스"가 됐다. null로 비우지 않고
            //    _setKbFocus가 항상 "지금의" _kbCell부터 정리하게 두면 이전 것이 무엇이었든
            //    확실히 하나만 지워지고 하나만 남는다.
            _setKbFocus(newTr, tdIdx);
            // 💡 WBS 상하좌우+-(_rapClick)가 키보드로 진입했을 때는 행 전체 하이라이트
            //    (window.highlightRow, .highlighted-row 테두리 박스)를 쓰지 않고 이 셀 포커스
            //    박스 하나로만 "지금 위치"를 보여준다 — recalculateSchedules() 완료 후 자동으로
            //    붙는 window.syncRowHighlight()가 이 시점(내부 10ms보다 늦은 우리 30ms) 이후에나
            //    실행되므로, 그게 다시 붙여놓은 하이라이트까지 여기서 한 번 더 지워줘야 한다.
            if (window.clearRowHighlight) window.clearRowHighlight();
        }, 30); // recalculateSchedules()의 내부 setTimeout(...,10)보다 확실히 뒤에 실행되도록
    }

    // 💡 [2026-09-14 신규] js/04i-core-app-upload-utils-4.js의 deleteRow() 확인 모달처럼 이 파일
    // 바깥(다른 <script>)에서 kb 탐색 상태를 다뤄야 하는 경우를 위한 최소 노출 — _kbMode/_kbCell은
    // 이 IIFE 안에서만 보이는 private 변수라 직접 건드릴 수 없다.
    window._ganttSetKbMode = function(mode) { _kbMode = mode; };
    window._ganttReanchorRow = function(rowIndex) {
        var tdIdx = _kbCell ? _kbCell.tdIdx : null;
        _reanchorKbFocus(rowIndex, tdIdx);
    };

    /** Gantt 탭이 지금 실제로 화면에 보이는 중인지 (다른 탭에서 무관한 Enter를 가로채지 않기 위한 가드) */
    function _isGanttTabActive() {
        var el = document.getElementById('tab-gantt');
        return !!(el && el.classList.contains('active'));
    }

    /**
     * 💡 [2026-09-14 신규] "마우스 모드"(_kbCell===null)에서 처음 Enter를 눌렀을 때 호출 —
     * 1순위: 직전에 키보드로 탐색하던 셀(_lastKbCellInfo)이 아직 존재하면 그 자리로 복귀.
     * 2순위: 그런 기억이 없으면(또는 그 행/칸이 이제 없으면) 지금 마우스가 올라가 있는 셀(_hoverTd)부터.
     * 이 Enter 입력 자체는 "그 자리로 돌아가기"용으로만 쓰고, 그 셀의 편집/팝업 동작까지 한 번에
     * 실행하지는 않는다(호출부에서 _kbEnterCell을 잇달아 부르지 않음) — 사용자가 의도치 않게 두
     * 단계를 한 번에 겪지 않도록.
     */
    function _tryResumeKbFocus() {
        if (_lastKbCellInfo) {
            var tr = document.querySelector('tr[data-row-index="' + _lastKbCellInfo.rowIndex + '"]');
            if (tr) {
                var tds = tr.querySelectorAll('td');
                var idx = _lastKbCellInfo.tdIdx;
                if (idx >= 0 && idx < tds.length && !_isSkipCell(tds[idx])) {
                    _setKbFocus(tr, idx);
                    return true;
                }
            }
        }
        if (_hoverTd && document.body.contains(_hoverTd)) {
            var hTr = _hoverTd.closest('tr[data-row-index]');
            if (hTr && hTr.closest('#table-body') && !_isSkipCell(_hoverTd)) {
                var hTds = Array.from(hTr.querySelectorAll('td'));
                _setKbFocus(hTr, hTds.indexOf(_hoverTd));
                return true;
            }
        }
        return false;
    }

    /** 같은 열에서 위/아래 visible 행으로 이동 */
    function _kbMoveRow(delta) {
        var tbody = document.getElementById('table-body');
        if (!tbody) return;
        var rows = Array.from(tbody.querySelectorAll('tr[data-row-index]')).filter(function(tr) {
            return tr.style.display !== 'none';
        });
        var currIdx = _kbCell ? rows.indexOf(_kbCell.tr) : -1;
        var newIdx = currIdx + delta;
        if (newIdx < 0 || newIdx >= rows.length) return;
        _setKbFocus(rows[newIdx], _kbCell ? _kbCell.tdIdx : 1);
    }

    /** 같은 행에서 좌/우 열로 이동 (No.·차트열 자동 스킵) */
    function _kbMoveCol(delta) {
        if (!_kbCell) return;
        var tds = _kbCell.tr.querySelectorAll('td');
        var idx = _kbCell.tdIdx + delta;
        while (idx >= 0 && idx < tds.length && _isSkipCell(tds[idx])) idx += delta;
        if (idx < 0 || idx >= tds.length) return;
        _setKbFocus(_kbCell.tr, idx);
    }

    // ── 상태 셀(select) 포커스 모드 ───────────────────────────────────────────
    // _kbEnterCell 에서 호출 — _ensureCellNavigation 내부로 두면 스코프 밖이라 접근 불가
    function _enterSelectMode(sel) {
        _kbMode = 'select';
        // 💡 [2026-09-14 버그수정] 값이 바뀌면 onchange="updateStatus(...)"가 renderTable()을 동기
        //    호출해 tbody를 통째로 다시 그린다 — 그 순간 이 select가 들어있던 td/tr도 같이 사라져
        //    _kbCell이 stale해지고, 이후 방향키에서 "1번 행으로 튐" 버그가 됐다(달력/WBS와 동일 원인).
        //    아직 유효한 지금 행/열 위치를 저장해뒀다가 아래 cleanup()에서 재탐색한다.
        var _riIdx    = _kbCell ? parseInt(_kbCell.tr.getAttribute('data-row-index'), 10) : null;
        var _tdIdxSav = _kbCell ? _kbCell.tdIdx : null;
        sel.focus();
        // 💡 [2026-09-13 버그수정] focus()만으로는 네이티브 select의 옵션 목록이 실제로 펼쳐지지
        //    않는다(포커스 후 화살표를 눌러도 목록 없이 값만 조용히 바뀜) — 이 Enter 키다운은 이미
        //    document 전역 핸들러에서 preventDefault()된 뒤라 브라우저가 "Enter로 펼치기"를 자체
        //    처리할 기회가 없기 때문. showPicker()로 그 자리에서 직접 펼쳐서, 사용자가 기대하는
        //    "Enter=드롭다운 펼침, ↑/↓=값 이동" 동작을 재현한다(트랜지언트 사용자 활성화 컨텍스트
        //    안이라 허용됨). 구형 브라우저 등 showPicker 미지원 환경은 조용히 폴백(포커스만 유지).
        try { if (sel.showPicker) sel.showPicker(); } catch (e) {}
        function cleanup() {
            sel.removeEventListener('keydown', onKey, true);
            sel.removeEventListener('blur',    onBlur);
            if (_kbMode === 'select') _kbMode = null;
            // 💡 renderTable()이 있었든(값 변경) 없었든(변경 없이 취소) 항상 안전하게 같은 행/열의
            //    (새) 셀로 포커스를 되돌려 "이동 대기" 상태로 복귀 — onKey(Enter/Esc)·onBlur(마우스로
            //    옵션 클릭 등 다른 방식으로 빠져나간 경우) 두 경로 모두 이 cleanup()을 거치므로 한
            //    군데서만 처리하면 된다.
            _reanchorKbFocus(_riIdx, _tdIdxSav);
        }
        function onKey(e) {
            if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault(); e.stopPropagation();
                cleanup(); sel.blur();
            }
        }
        function onBlur() { cleanup(); }
        sel.addEventListener('keydown', onKey, true); // capture: native select보다 먼저
        sel.addEventListener('blur',    onBlur);
    }

    // ── 텍스트 편집 모드(contenteditable) 진입 ───────────────────────────────
    // makeEditable 내부 onkeydown(Enter=저장, Shift+Enter=줄바꿈)을 유지하면서
    // Esc=취소(원본 복원)만 별도 핸들러로 추가
    function _enterEditMode(td) {
        if (!window.makeEditable) return;
        var rawAttr  = td.getAttribute('data-raw');
        var origText = rawAttr ? decodeURIComponent(rawAttr) : td.innerText.trim();
        // 💡 [2026-09-13 버그수정] blurCell이 값 변경을 감지하면 renderTable()로 tbody를 통째로
        //    다시 그려서 이 td/tr을 DOM에서 떼어낸다 — onBlur 시점엔 이미 늦으므로, 아직 유효할 때
        //    (=편집 시작 시점) 행/열 위치를 미리 저장해뒀다가 편집 종료 후 새 tr에 재적용한다.
        var _riIdx    = _kbCell ? parseInt(_kbCell.tr.getAttribute('data-row-index'), 10) : null;
        var _tdIdxSav = _kbCell ? _kbCell.tdIdx : null;
        window.makeEditable(td);
        _kbMode = 'edit';

        function onEsc(e) {
            if (e.key === 'Escape') {
                e.preventDefault(); e.stopPropagation();
                td.removeEventListener('keydown', onEsc, true);
                td.innerText = origText; // 원본 복원 → blur 시 "변경 없음"으로 처리
                td.blur();
            }
        }
        function onBlur() {
            td.removeEventListener('keydown', onEsc, true);
            td.removeEventListener('blur',    onBlur);
            if (_kbMode === 'edit') _kbMode = null;
            // 💡 blurCell이 renderTable()을 호출했다면 이 td는 이미 stale — 같은 행/열의 새 셀을
            //    다시 찾아 키보드 포커스를 그대로 이어준다(변경 없어 재렌더가 없었어도 멱등하게 안전).
            _reanchorKbFocus(_riIdx, _tdIdxSav);
        }
        td.addEventListener('keydown', onEsc, true); // capture: makeEditable의 onkeydown보다 먼저
        td.addEventListener('blur',    onBlur);
    }

    /**
     * 현재 포커스 셀 Enter 액션 실행
     * @param {boolean} shiftKey  — Shift+Enter 여부 (상세내용 셀에서만 의미)
     *
     * 셀 타입별 동작:
     *   날짜 셀    → 달력 팝업 열기 → 화살표로 날짜 이동 → Enter 확정 / Esc 취소
     *   상태 셀    → select 포커스 → 화살표로 값 변경 → Enter/Esc로 빠져나옴
     *   WBS 업무명 → 행 액션 팝업 → 화살표=이동/레벨, +-=추가/삭제 → Enter/Esc 닫기
     *   상세내용   → Enter=펼치기/접기 / Shift+Enter=텍스트 편집 → Enter/Esc 빠져나옴
     *   기간·담당자 등 일반 텍스트 → 편집 모드 → Enter 저장 / Esc 취소
     */
    function _kbEnterCell(shiftKey) {
        if (!_kbCell) return;
        var td = _kbCell.tr.querySelectorAll('td')[_kbCell.tdIdx];
        if (!td || _isSkipCell(td)) return;

        var rowIdx      = parseInt(_kbCell.tr.getAttribute('data-row-index'), 10);
        var onclickAttr = td.getAttribute('onclick')    || '';
        var ondblAttr   = td.getAttribute('ondblclick') || '';

        // 0. No. 셀(📌 핀) → 알람 토글 (Enter=ON, 다시 Enter=OFF)
        //    wrToggleAlarm → renderTable() 호출 → tbody 전체 재렌더 → _kbCell.tr stale
        //    → 재렌더 후 새 tr을 찾아 포커스 복원
        if (td.classList.contains('no-td')) {
            if (window.wrToggleAlarm) {
                window.wrToggleAlarm(rowIdx, null); // renderTable + applyFilters 동기 실행
                var newTr = document.querySelector('tr[data-row-index="' + rowIdx + '"]');
                if (newTr) {
                    var newTds = Array.from(newTr.querySelectorAll('td'));
                    var noIdx  = newTds.findIndex(function(t) { return t.classList.contains('no-td'); });
                    // 💡 [2026-09-14 버그수정] 여기서 _kbCell을 미리 null로 비우지 않는다 — _setKbFocus
                    //    내부의 _clearKbFocus가 "지금의" _kbCell(설령 stale해도 안전)부터 정리하게
                    //    둬야 이전 outline이 확실히 지워진다(아래 _reanchorKbFocus의 같은 수정과 동일 이유).
                    if (noIdx !== -1) _setKbFocus(newTr, noIdx);
                }
            }
            return;
        }

        // 1. 날짜 셀: .date-clickable 스팬 클릭 → showCalendar → 캘린더 모드
        var dateSpan = td.querySelector('.date-clickable');
        if (dateSpan) {
            dateSpan.click();          // showCalendar() 호출, 달력 팝업 표시
            _kbMode = 'calendar';
            return;
        }

        // 2. 상태 셀: select 포커스 → select 모드
        //    💡 [2026-09-13 버그수정] WBS 셀(.wbs-cell) 안에도 "담당구분" select(.wbs-discipline-badge)가
        //    같이 들어있어서, td.querySelector('select')로만 판단하면 WBS 행에서 Enter를 눌렀을 때
        //    이 조건이 3번(onRowNoClick, 상하좌우+- 팝업)보다 먼저 걸려 담당구분 드롭다운으로 잘못
        //    빠졌었다 — status-td로 한정해서 원래 의도한 상태 셀에서만 select 모드로 진입하게 한다.
        if (td.classList.contains('status-td')) {
            var sel = td.querySelector('select');
            if (sel) { _enterSelectMode(sel); return; }
        }

        // 3. WBS 업무명 → 행 액션 팝업 → WBS 메뉴 모드
        if (onclickAttr.includes('onRowNoClick')) {
            if (window.onRowNoClick)
                window.onRowNoClick(td, rowIdx, { target: td, shiftKey: false, ctrlKey: false, detail: 1 });
            // 💡 [2026-09-14 신규] 키보드로 들어왔을 때는 상하좌우+- 버튼 팝업을 안 보이게 한다 —
            //    버튼은 마우스 클릭용 UI라 키보드 조작에는 필요 없고(_rapClick이 내부적으로만
            //    클릭을 흉내내 그대로 계속 씀), 대신 셀 포커스 박스(_reanchorKbFocus, 아래
            //    _rapClick 참고)로 "지금 이동 중인 행"을 보여준다. 마우스로 열 때(toggleRowActions)는
            //    항상 visibility를 되돌려놓으므로 서로 간섭하지 않는다.
            var rapPopupEl = document.getElementById('row-action-popup');
            if (rapPopupEl) rapPopupEl.style.visibility = 'hidden';
            // 💡 [2026-09-14 신규] onRowNoClick 안에서 window.highlightRow()로 행 전체에 테두리+배경
            //    강조(.highlighted-row, 마우스용 UI)가 걸리는데, 키보드 흐름에선 그 대신 셀 포커스
            //    박스만 보이길 원해서 곧바로 지운다(이후 _rapClick/종료 시의 _reanchorKbFocus도 매번
            //    같이 지워서 재렌더 뒤에 자동으로 다시 붙는 것까지 계속 제거).
            if (window.clearRowHighlight) window.clearRowHighlight();
            _kbMode = 'wbs-menu';
            return;
        }

        // 4. 상세내용 — Enter: 펼치기/접기 / Shift+Enter: 텍스트 편집 모드
        if (onclickAttr.includes('toggleDetailExpand')) {
            if (shiftKey) { _enterEditMode(td); }
            else          { td.click(); }       // toggleDetailExpand
            return;
        }

        // 5. 기간·날짜 직접입력·담당자·모델·고객사 등 일반 텍스트 편집 셀
        if (ondblAttr.includes('makeEditable')) {
            _enterEditMode(td);
        }
    }

    /** 셀 클릭 위임 + 전역 키보드 핸들러 초기화 (ganttSearchInit 때 1회 호출) */
    function _ensureCellNavigation() {
        if (_cellNavSetup) return;
        _cellNavSetup = true;

        // ── 셀 클릭 위임: capture 단계 등록 (세 번째 인자 true)
        //    · 이유: WBS/상세내용/상태 등 td의 inline onclick이 stopPropagation을 호출하면
        //      bubbling 핸들러는 document까지 도달하지 못함. capture 단계는 먼저 실행됨.
        //    · 부작용: 없음. 기존 onclick 액션은 이후 target 단계에서 정상 실행됨.
        document.addEventListener('click', function(e) {
            var td = e.target.closest('td');
            if (td) {
                var tr = td.closest('tr[data-row-index]');
                if (tr && tr.closest('#table-body') && !_isSkipCell(td)) {
                    var tds = Array.from(tr.querySelectorAll('td'));
                    _setKbFocus(tr, tds.indexOf(td));
                    // 날짜 셀 클릭으로 캘린더가 열릴 경우 자동으로 calendar 모드 전환
                    if (td.querySelector('.date-clickable')) _kbMode = 'calendar';
                    else if (_kbMode === 'calendar') _kbMode = null;
                }
            } else if (!e.target.closest('#table-body') && !e.target.closest('#row-action-popup') && !e.target.closest('#calendar-popup')) {
                // 💡 [2026-09-14 버그수정] WBS 상하좌우+- 팝업(#row-action-popup)이나 달력 팝업
                //    (#calendar-popup)은 둘 다 #table-body 밖(document.body)에 별도로 떠있는
                //    요소라서, 그 안을 클릭하면(_rapClick의 b.click()처럼 키보드로 흉내낸 클릭이든,
                //    실제 마우스로 달력 날짜를 클릭하든) 여기 걸려 매번 kb 포커스/모드가 통째로
                //    초기화됐다 — WBS 팝업은 방향키 한 번만 먹고 그 다음부터 "그냥 클릭"으로 오인되어
                //    셀 조작이 멈췄고, 달력은 키보드 탐색 도중 날짜를 마우스로 찍으면 포커스가 사라졌다.
                //    두 팝업 안 클릭은 이 초기화에서 제외해서 각 모드가 계속 유지되게 한다.
                _clearKbFocus();
                if (_kbMode !== 'edit') _kbMode = null;
            }
        }, true); // ← capture phase

        // 💡 [2026-09-14 신규] 지금 마우스가 표 안 어느 <td> 위에 있는지 계속 기억해둔다 — 아직 한 번도
        //    클릭/키보드로 셀을 선택한 적 없는 상태에서 Enter를 누르면 이 위치부터 키보드 탐색을
        //    시작하기 위함(아래 _tryResumeKbFocus 참고). mouseover는 버블링되므로 document 하나로 충분.
        document.addEventListener('mouseover', function(e) {
            var td = e.target.closest('td');
            if (td && td.closest('#table-body')) _hoverTd = td;
        });

        // ── 달력 키보드 헬퍼 ──────────────────────────────────────────────
        function _calKeyNav(dayDelta) {
            window.currentCalendarTs = (window.currentCalendarTs || Date.now()) + dayDelta * 86400000;
            var d = new Date(window.currentCalendarTs);
            window.currentViewYear  = d.getFullYear();
            window.currentViewMonth = d.getMonth();
            if (window.renderCalendar) window.renderCalendar(true);
        }
        function _calConfirm() {
            var d = new Date(window.currentCalendarTs || Date.now());
            // 💡 [2026-09-13 버그수정] selectDateFromCalendar → recalculateSchedules() →
            //    renderTable()이 tbody를 통째로 다시 그려서 _kbCell.tr을 stale하게 만들기 전에,
            //    지금 포커스된 행/열을 먼저 저장해둔다 — 그래야 날짜 확정 후에도 "맨 위 행으로 튐"
            //    없이 같은 날짜 셀에 포커스가 그대로 남는다.
            var _riIdx    = _kbCell ? parseInt(_kbCell.tr.getAttribute('data-row-index'), 10) : null;
            var _tdIdxSav = _kbCell ? _kbCell.tdIdx : null;
            _kbMode = null;
            if (window.selectDateFromCalendar)
                window.selectDateFromCalendar(d.getFullYear(), d.getMonth(), d.getDate());
            _reanchorKbFocus(_riIdx, _tdIdxSav);
        }
        function _calClose() {
            var p = document.getElementById('calendar-popup');
            if (p) p.style.display = 'none';
            var o = document.getElementById('calendar-bg-overlay'); if (o) o.remove();
            _kbMode = null;
        }

        // _enterSelectMode, _enterEditMode 는 외부 IIFE 스코프에 정의됨 (스코프 접근 보장)

        // ── 전역 키보드 핸들러 ────────────────────────────────────────────
        document.addEventListener('keydown', function(e) {

            // ── 캘린더 모드: 날짜 탐색·확정·취소 ─────────────────────────
            if (_kbMode === 'calendar') {
                var calPopup = document.getElementById('calendar-popup');
                if (!calPopup || calPopup.style.display !== 'block') {
                    _kbMode = null; // 달력이 이미 닫혔으면 모드 리셋
                } else {
                    if (e.key === 'ArrowLeft')  { e.preventDefault(); _calKeyNav(-1); return; }
                    if (e.key === 'ArrowRight') { e.preventDefault(); _calKeyNav(+1); return; }
                    if (e.key === 'ArrowUp')    { e.preventDefault(); _calKeyNav(-7); return; }
                    if (e.key === 'ArrowDown')  { e.preventDefault(); _calKeyNav(+7); return; }
                    if (e.key === 'Enter')      { e.preventDefault(); _calConfirm(); return; }
                    if (e.key === 'Escape')     { e.preventDefault(); _calClose();   return; }
                    return; // 그 외 키는 달력 뒤 셀로 전달 차단
                }
            }

            // ── 확인(예/아니오) 모달 공통 키보드 지원 ──────────────────────
            // ←/→ = 확인·취소 버튼 사이 포커스 전환, Enter = 포커스된 버튼 실행(기본값: 취소 — 안전),
            // Esc = 취소. window._ganttSetKbMode('confirm-delete' | 'confirm-level0')를 각 모달을
            // 여는 쪽(js/04i의 deleteRow()/changeRowLevel())이 호출 — 새 확인 모달을 wbs-menu 흐름에
            // 추가할 땐 이 맵에 한 줄만 추가하면 이 공통 핸들러가 그대로 재사용된다.
            if (_CONFIRM_MODALS[_kbMode]) {
                var _cfg = _CONFIRM_MODALS[_kbMode];
                var cfModal = document.getElementById(_cfg.modalId);
                if (!cfModal || cfModal.style.display !== 'flex') {
                    _kbMode = null; // 이미 닫혔으면(다른 경로로) 모드만 리셋
                } else {
                    var cfOk = document.getElementById(_cfg.okId);
                    var cfCancel = document.getElementById(_cfg.cancelId);
                    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                        e.preventDefault();
                        if (document.activeElement === cfOk) { if (cfCancel) cfCancel.focus(); }
                        else if (cfOk) cfOk.focus();
                        return;
                    }
                    if (e.key === 'Escape') { e.preventDefault(); if (cfCancel) cfCancel.click(); return; }
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        if (document.activeElement === cfOk) cfOk.click();
                        else if (cfCancel) cfCancel.click(); // 기본값: 취소(포커스가 없거나 취소에 있을 때)
                        return;
                    }
                    return; // 그 외 키 차단 — 뒤쪽 셀 탐색으로 새지 않게
                }
            }

            // ── WBS 메뉴 모드: 행 조작 버튼 키 매핑 ─────────────────────
            // ↑/↓ = 위/아래 이동, ←/→ = WBS 레벨 변경, +/= = 행 추가, - = 행 삭제
            // Enter/Esc = 팝업 닫고 셀 네비게이션으로 복귀
            if (_kbMode === 'wbs-menu') {
                var rapPopup = document.getElementById('row-action-popup');
                if (!rapPopup || rapPopup.style.display !== 'block') {
                    _kbMode = null;
                } else {
                    function _rapClick(id) {
                        var b = document.getElementById(id); if (b) b.click();
                        // 💡 [2026-09-14 신규] rap-* 버튼 클릭 핸들러(js/04i)가 매번 window.highlightRow()로
                        //    행 전체 테두리+배경 강조를 다시 붙이는데(마우스 UI용), 키보드 흐름에선 그
                        //    대신 셀 포커스 박스만 보이길 원하므로 곧바로(다음 페인트 전에) 지워 깜빡임
                        //    없이 숨긴다.
                        if (window.clearRowHighlight) window.clearRowHighlight();
                        // 💡 팝업이 숨겨져 있는 동안(키보드로 진입한 경우)에는 이 셀
                        //    포커스 박스가 "지금 어느 행이 움직이고 있는지" 보여주는 유일한 표시라서,
                        //    이동/레벨변경/추가·삭제할 때마다 popup.dataset.rowIndex가 가리키는 현재
                        //    행으로 계속 따라가게 한다(재렌더가 늦게 오는 경우까지 _reanchorKbFocus가 처리).
                        var _rapRi = parseInt(rapPopup.dataset.rowIndex, 10);
                        var _rapTi = _kbCell ? _kbCell.tdIdx : null;
                        _reanchorKbFocus(_rapRi, _rapTi);
                    }
                    if (e.key === 'ArrowUp')             { e.preventDefault(); _rapClick('rap-up');    return; }
                    if (e.key === 'ArrowDown')           { e.preventDefault(); _rapClick('rap-dn');    return; }
                    if (e.key === 'ArrowLeft')           { e.preventDefault(); _rapClick('rap-left');  return; }
                    if (e.key === 'ArrowRight')          { e.preventDefault(); _rapClick('rap-right'); return; }
                    if (e.key === '+' || e.key === '=')  { e.preventDefault(); _rapClick('rap-add');   return; }
                    if (e.key === '-' || e.key === 'Delete') { e.preventDefault(); _rapClick('rap-del'); return; }
                    if (e.key === 'Enter' || e.key === 'Escape') {
                        e.preventDefault();
                        // 💡 [2026-09-14 신규] 상하좌우+-로 이동/레벨변경된 "현재" 행(rap-* 버튼들이
                        //    누를 때마다 popup.dataset.rowIndex를 갱신해둠)의 WBS 셀로 셀 키보드
                        //    포커스를 되돌려서, 팝업만 닫고 끝나는 게 아니라 곧바로 다음 방향키로
                        //    이어서 셀 이동을 할 수 있는 "대기" 상태로 자연스럽게 복귀시킨다.
                        var _wbsRowIdx = parseInt(rapPopup.dataset.rowIndex, 10);
                        var _wbsTdIdx  = _kbCell ? _kbCell.tdIdx : null;
                        rapPopup.style.display = 'none';
                        if (window.clearRowHighlight) window.clearRowHighlight();
                        _kbMode = null;
                        _reanchorKbFocus(_wbsRowIdx, _wbsTdIdx);
                        return;
                    }
                    return; // 그 외 키 차단
                }
            }

            // ── 일반 네비게이션 모드 ─────────────────────────────────────
            var isSearchInput = (document.activeElement &&
                                 document.activeElement.id === 'gantt-ai-search-input');

            // ↑ / ↓ ─────────────────────────────────────────────────────────
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                var delta = e.key === 'ArrowDown' ? 1 : -1;
                if (isSearchInput) {
                    if (_matchedIndices.length) { e.preventDefault(); _navGo(delta); }
                    return;
                }
                if (_isEditingAnywhere()) return; // edit/select 모드 — per-element 핸들러 처리
                if (_kbCell) { e.preventDefault(); _kbMoveRow(delta); return; }
                if (_matchedIndices.length) { e.preventDefault(); _navGo(delta); }
            }

            // ← / → ─────────────────────────────────────────────────────────
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                if (_isEditingAnywhere()) return;
                if (!_kbCell) return;
                e.preventDefault();
                _kbMoveCol(e.key === 'ArrowRight' ? 1 : -1);
            }

            // Enter ──────────────────────────────────────────────────────────
            if (e.key === 'Enter') {
                if (_isEditingAnywhere()) return; // edit/select 모드 — per-element 핸들러 처리
                if (!_kbCell) {
                    // 💡 [2026-09-14 신규] "마우스 모드"(클릭으로 셀을 짚은 적이 아직 없거나, 어떤 이유로
                    //    포커스가 풀린 상태)에서 처음 Enter — 이 Enter는 그 셀의 편집/팝업 동작까지
                    //    실행하지 않고, 키보드 탐색 상태로 "전환"만 한다(다음 Enter부터 정상 동작).
                    //    Gantt 탭이 실제로 보이는 중일 때만 가로챈다 — 다른 탭에서 무관한 Enter까지
                    //    가로채 표(숨겨진 상태)로 포커스를 옮겨버리는 걸 막기 위함.
                    if (_isGanttTabActive() && _tryResumeKbFocus()) e.preventDefault();
                    return;
                }
                e.preventDefault();
                _kbEnterCell(e.shiftKey); // shiftKey: 상세내용 셀 Shift+Enter = 편집 모드
            }

            // Space ──────────────────────────────────────────────────────────
            // 💡 [2026-09-14 신규] 소요일(period-td) 셀 — Enter는 숫자 직접수정(_kbEnterCell 5번,
            //    기존 그대로), Space는 그 옆의 🔒/🔓 자동↔고정 아이콘(window.wrToggleScheduleLock)을
            //    누른 것과 동일하게 토글. wrToggleScheduleLock → recalculateSchedules()(비동기 10ms
            //    재렌더)라서 달력/WBS와 같은 이유로 _reanchorKbFocus로 같은 셀에 포커스를 유지한다.
            if (e.key === ' ') {
                if (_isEditingAnywhere()) return; // 텍스트 편집 중엔 스페이스를 문자 입력으로 그대로 사용
                if (!_kbCell) return;
                var spaceTd = _kbCell.tr.querySelectorAll('td')[_kbCell.tdIdx];
                if (spaceTd && spaceTd.classList.contains('period-td')) {
                    e.preventDefault();
                    var spaceRowIdx = parseInt(_kbCell.tr.getAttribute('data-row-index'), 10);
                    var spaceTdIdx  = _kbCell.tdIdx;
                    if (window.wrToggleScheduleLock) window.wrToggleScheduleLock(spaceRowIdx, null);
                    _reanchorKbFocus(spaceRowIdx, spaceTdIdx);
                }
            }

            // Esc ─────────────────────────────────────────────────────────────
            if (e.key === 'Escape') {
                // edit/select 모드는 per-element 핸들러(stopPropagation)가 먼저 처리
                // wbs-menu/calendar는 위에서 이미 처리됨
                if (_kbMode === 'edit' || _kbMode === 'select') return;
                if (_kbCell) _clearKbFocus();
            }
        });
    }

    // ─── CSS 주입 ──────────────────────────────────────────────────────────────

    function _injectCss() {
        if (document.getElementById('gantt-ai-search-css')) return;
        var s = document.createElement('style');
        s.id = 'gantt-ai-search-css';
        s.textContent =
            // 매칭 행: 테두리 없음 — 텍스트 <mark> 하이라이트로 대체
            'tr.gantt-search-match { /* outline 제거 */ }' +
            // 현재 포커스 행: 매우 연한 배경만
            'tr.gantt-search-focus { background: rgba(0,112,125,.06) !important; }' +
            // ⚠️⚠️ [2026-11-11 신고] "비매칭 숨기기 체크 여부가 반대로 느껴진다" — 원인은 opacity
            //    0.2 + pointer-events:none 이 **체크 전(하이라이트 모드)에도** 비매칭 행을 사실상
            //    안 보이고 못 누르게 만들어서, 체크박스를 켜고 꺼도 눈에 띄는 차이가 없었다(둘 다
            //    "거의 숨겨진" 모습). 체크 전엔 **살짝만** 흐리고 계속 누를 수 있게 두고, "완전히
            //    숨기기"는 체크했을 때(_mode==='filter')의 `display:none` 하나에만 맡긴다 — 그래야
            //    껐을 때와 켰을 때가 뚜렷하게 달라 보인다.
            'tr.gantt-search-dim   { opacity: 0.55; }' +
            '#gantt-ai-searchbar   { border-radius: 0; }' +
            '#gantt-ai-search-input:focus { border-color: #00707d !important; box-shadow: 0 0 0 2px rgba(0,112,125,.15); }' +
            '#gantt-ai-bulk-bar button:hover { filter: brightness(0.93); }' +
            '#gantt-search-prev:hover, #gantt-search-next:hover { background: rgba(0,112,125,.15) !important; }' +
            // 텍스트 하이라이트 mark
            'mark.gantt-search-hl { background: #fff176; color: #333; border-radius: 2px;' +
            '  padding: 0 1px; font-weight: inherit; font-style: inherit; }' +
            '.gantt-search-hl-date { background: #fff176; color: #333; border-radius: 2px; padding: 0 2px; }' +
            // 셀 키보드 포커스: outline은 _setKbFocus가 inline style로 동적 적용(보색 대응)
            // .gantt-kb-active는 식별자 역할만(clear 시 querySelector 용도)
            'td.gantt-kb-active { }' +
            // 포커스 행 왼쪽 인디케이터: CSS 변수 --gantt-kb-row-color 를 tr에서 _setKbFocus가 세팅
            'tr.gantt-kb-row > td:first-child { border-left: 3px solid var(--gantt-kb-row-color, #1971c2) !important; }';
        document.head.appendChild(s);
    }

    // ─── 공개 API ──────────────────────────────────────────────────────────────

    /**
     * renderGantt 완료 후 또는 Gantt 탭 전환 시 호출.
     * 검색바·스타일 초기화 후 기존 쿼리가 있으면 다시 적용.
     */
    window.ganttSearchInit = function() {
        _injectCss();
        _ensureSearchBar();
        _ensureBulkBar();
        _ensureCellNavigation(); // 💡 [2026-09-13 신규] 셀 키보드 네비게이션 초기화
        if (_query) _applySearch(); // 재렌더 후 재적용
    };

    /**
     * 외부에서 #keyword 검색을 프로그래밍으로 실행.
     * @param {string} q  예: "#EC이슈"  "@J55"  "#ai"
     */
    window.ganttSearchQuery = function(q) {
        _ensureSearchBar();
        _showSearchBar();
        var inp = document.getElementById('gantt-ai-search-input');
        if (inp) { inp.value = q; inp.focus(); }
        _query = q;
        _navIndex = -1;
        _applySearch();
    };

    /**
     * AI검색 버튼 클릭 — 테이블 위 검색바 표시/숨김 토글.
     * 처음 열릴 때 이벤트 리스너 초기화 + 포커스.
     * 닫을 때 검색 초기화.
     */
    window.ganttAiSearchToggle = function() {
        _ensureSearchBar(); // DOM 삽입 + 이벤트 연결 (최초 1회)
        var bar = document.getElementById('gantt-ai-searchbar');
        if (!bar) return;
        var isVisible = bar.style.display === 'flex';
        if (isVisible) {
            _clearSearch();
            _hideSearchBar();
        } else {
            _showSearchBar();
            var inp = document.getElementById('gantt-ai-search-input');
            if (inp) { inp.focus(); inp.select(); }
        }
    };

    // 📅 [2026-11-25 사용자 요청] "오늘 버튼 — 누르면 오늘 날짜 업무를 펼쳐서 보여줘".
    //    새 필터를 만들지 않고 **같은 검색**에 오늘 날짜를 넣는다(위 날짜 낱말 규칙 — 기간이 오늘에 걸친 행).
    //    걸린 행은 접힌 WBS 안에 있어도 보이게 된다(_applySearch 의 "매칭 행은 항상 보이게"). 비매칭 숨기기는
    //    지금 체크 상태를 따른다(기본 켜짐). 한 번 더 누르면 지운다. 글자 "오늘" 대신 날짜를 넣는 건
    //    상세내용에 "오늘 회의" 같은 말이 든 행까지 걸리지 않게 하려고.
    function _gsTodayIso() {
        var d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    // 📅 [2026-11-26 사용자 요청 "오늘 버튼을 누르면 오늘자 업무만 보여주는데 — 전체 업무 풀어서 오늘자 위치로 이동"]
    //    거르지 않는다: ① 검색이 걸려 있으면 푼다 ② WBS 를 전부 펼친다 ③ 보이는 하위 업무(리프) 중 시작일이 오늘 이후인
    //    첫 행을 표 머리 바로 아래로 스크롤하고 잠깐 반짝인다(없으면 오늘 이전에 시작한 마지막 행). 그 위가 지난 일, 아래가 앞으로의 일.
    //    부모 행은 기간이 하위 전부를 덮어 오늘에 늘 걸리므로 기준으로 삼지 않는다. 오늘 날짜로 찾기는 검색 바의 📅 로 그대로 된다.
    // 📅 [2026-11-26 2차 사용자 요청 "오늘이 포함된 업무가 아니라 **시작일이 오늘인 첫 행**으로"] 1순위는 시작일이 **오늘인** 표의 첫 행(부모·하위 가리지 않고 —
    //    오늘 시작이라는 사실 자체가 기준이라 기간이 덮는 문제가 없다). 오늘 시작 행이 없을 때만 위의 옛 규칙(오늘 이후 첫 하위 업무 → 없으면 직전 하위 업무)으로
    //    가고, 그 사실을 토스트로 알린다(조용히 다른 곳으로 가지 않는다).
    window.ganttSearchToday = function() {
        var gd = window.globalData;
        if (!gd || gd.length <= 1) return;
        if (_query) _clearSearch();
        var opened = 0;
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i]; if (!row) continue;
            var hasKids = (i + 1 < gd.length) && gd[i + 1] && ((gd[i + 1]._level || 0) > (row._level || 0));
            if (!hasKids) continue;
            if (row._wbsCollapsed) opened++;
            row._wbsCollapsed = false;
            if (window._wbsSyncRowArrows) window._wbsSyncRowArrows(i, false, true);
        }
        var ha = document.getElementById('wbs-th-arrow'); if (ha) ha.textContent = '▲';
        if (typeof applyFilters === 'function') applyFilters();

        var t0 = new Date(); t0.setHours(0, 0, 0, 0); var today = t0.getTime();
        var tbody = document.getElementById('table-body');
        var scrollBox = document.getElementById('gantt-table-scroll');
        if (!tbody || !scrollBox) return;
        var after = null, before = null, startsToday = null;
        var todayRows = [];                 // 📅 [2026-11-26 3차 "오늘 행 깜박임 하이라이트"] 시작일이 오늘인 행 **전부** — 첫 행만이 아니라
        var todayEnd = today + 86400000;
        var trs = tbody.querySelectorAll('tr[data-row-index]');
        for (var k = 0; k < trs.length; k++) {
            var tr = trs[k];
            if (tr.style.display === 'none') continue;
            var idx = +tr.getAttribute('data-row-index'), r = gd[idx];
            if (!r || !r._calcStartTs) continue;
            if (r._calcStartTs >= today && r._calcStartTs < todayEnd) { if (!startsToday) startsToday = tr; todayRows.push(tr); }   // 시작일이 오늘인 행(부모 포함) — 첫 행이 이동 기준
            var leaf = !(idx + 1 < gd.length && gd[idx + 1] && ((gd[idx + 1]._level || 0) > (r._level || 0)));
            if (!leaf) continue;
            // ⚠️ 조기 종료 금지 — 표 순서가 날짜순이 아닐 수 있어(다른 묶음) 더 뒤에 '오늘 시작' 행이 있을 수 있다
            if (r._calcStartTs >= today) { if (!after) after = tr; }
            else if (!after) before = tr;
        }
        var target = startsToday || after || before;
        if (!target) { if (window.showToast) window.showToast(window._t('📅 날짜가 있는 업무가 없습니다.', '📅 No dated tasks.'), 'info'); return; }
        if (window._ganttHydrateRow) target = window._ganttHydrateRow(target) || target;
        var thead = document.getElementById('table-head');
        var align = function() {
            var delta = target.getBoundingClientRect().top - scrollBox.getBoundingClientRect().top - (thead ? thead.getBoundingClientRect().height : 0);
            if (Math.abs(delta) > 1) scrollBox.scrollTop += delta;
        };
        // 스크롤하면 그 근처 자리표시 행이 채워지며 높이가 몇 px 달라진다(가상 스크롤, js/04j) — 채워진 뒤 한 번 더 맞춘다
        align(); setTimeout(align, 80); setTimeout(align, 250);
        // 깜박임 — 오늘 시작 행 전부(상한 `GANTT_TODAY_FLASH.max`, 데이터). 오늘 시작 행이 없을 땐 이동한 그 행만. 숨은 자리표시 행은 채운 뒤 칠한다.
        var F = window.GANTT_TODAY_FLASH = window.GANTT_TODAY_FLASH || { max: 40, ms: 2600 };
        var flashTrs = startsToday ? todayRows.slice(0, F.max) : [target];
        flashTrs = flashTrs.map(function(t) { return (t === target) ? target : ((window._ganttHydrateRow && window._ganttHydrateRow(t)) || t); });
        flashTrs.forEach(function(t) { t.classList.remove('gantt-today-flash'); void t.offsetWidth; t.classList.add('gantt-today-flash'); });
        setTimeout(function() { flashTrs.forEach(function(t) { t.classList.remove('gantt-today-flash'); }); }, F.ms + 100);
        if (window.showToast) window.showToast(window._t(
            '📅 ' + (startsToday ? '오늘(' + _gsTodayIso() + ') 시작 업무 ' + todayRows.length + '건으로 이동했습니다' : '오늘(' + _gsTodayIso() + ') 시작하는 업무가 없어 가장 가까운 위치로 이동했습니다') + (opened ? ' — 접힌 묶음 ' + opened + '개를 펼쳤습니다' : '') + '.',
            '📅 ' + (startsToday ? 'Moved to ' + todayRows.length + ' task(s) starting today (' + _gsTodayIso() + ')' : 'No task starts today (' + _gsTodayIso() + ') — moved to the nearest position') + (opened ? ' — expanded ' + opened + ' group(s)' : '') + '.'), 'info');
    };

    // MutationObserver: table-body가 재렌더링될 때마다 검색 재적용
    var _observer = null;
    window.ganttSearchObserve = function() {
        if (_observer) return;
        var tbody = document.getElementById('table-body');
        if (!tbody) return;
        _observer = new MutationObserver(function() {
            if (_query) {
                // 🐛🐛 [2026-09-16 실사용 버그수정] 여기서 매번 `_selected.clear()`를 불렀던 게
                // "V 체크 후 일괄 삭제했는데 일부(특히 오래전 메일 업무)가 안 지워진다"는 제보의
                // 실제 원인이었다 — 표가 재렌더될 때마다(메일 자동등록/자동저장 등 배경 작업으로
                // 수시로 일어남) 사용자가 이미 체크해둔 선택을 조용히 통째로 비워버려서, 재렌더
                // 이전에 체크한 항목들이 삭제 대상에서 빠졌다. `_selected`가 이제 배열 인덱스가
                // 아니라 행 객체 참조를 담으므로(위 `_selected` 선언부 주석 참고) 재렌더로 인덱스가
                // 바뀌어도 선택 자체는 유효하게 유지된다 — 더 이상 여기서 비울 필요가 없다.
                // 체크박스는 재렌더로 새 DOM에 다시 붙어야 하므로 `_applySearch()`는 그대로 호출.
                _applySearch();
            }
        });
        _observer.observe(tbody, { childList: true });
    };


})();
