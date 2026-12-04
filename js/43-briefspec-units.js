// 🧩 [2026-10-20 신규] Customer SPEC을 **제품구분자(모델)별**로 나눠 보관한다.
//
//  왜: 처음엔 제품군을 한 페이지에 다 적으려고 Model A/B/C 세 열로 만들었는데, 모델이
//      MVD/TVD/TPR/BTN… 으로 늘어나면서 세 칸으로는 모자라고 열도 좁아졌다. M.C Table·BOM이
//      이미 쓰고 있는 **제품구분자 전환**과 같은 방식으로 바꾼다(사용자 요청).
//
//  어떻게: `tabData.briefSpecByUnit[제품구분자] = 행배열` 로 두고, `tabData.briefSpec` 은
//      **지금 보고 있는 제품구분자의 배열을 가리키는 별칭**으로 유지한다.
//      M.C Table의 `mcTable` ↔ `mcRevisions.R1` 과 똑같은 방식이다.
//      → 기존 코드(주간보고·AI 문답 컨텍스트·엑셀 출력 등 8개 파일)가 `tabData.briefSpec`을
//        그대로 읽으므로 **손댈 필요가 없다.** 행의 값 칸 이름도 `modelA`를 그대로 쓴다.
//
//  ⚠️ 제품구분자는 M.C/BOM과 **같은 것을 공유한다**(`window.mcActiveUnit`, `getMcUnits()`).
//     따로 두면 "M.C는 TPR을 보는데 Customer SPEC은 MVD" 같은 어긋남이 생긴다.
(function () {
    'use strict';

    var _t = function (ko, en) { return (window._currentLang === 'en') ? en : ko; };
    var _td = function () { window.tabData = window.tabData || {}; return window.tabData; };

    window.bsActiveUnit = function () {
        var units = window.getMcUnits ? window.getMcUnits() : [];
        var cur = window.mcActiveUnit || '';
        if (cur) return cur;
        return units.length ? units[0] : '';
    };

    var _store = function () {
        var td = _td();
        td.briefSpecByUnit = td.briefSpecByUnit || {};
        return td.briefSpecByUnit;
    };

    // ── 🔄 자동 이전 (Model A/B/C → 제품구분자별) ──────────────────────
    //   옛 파일을 열 때 **딱 한 번** 돈다. `briefSpecByUnit`이 생기면 다시 돌지 않는다.
    //   Drive에 저장된 옛 프로젝트가 계속 들어오므로 "한 번 돌리고 끝"이 아니라
    //   **프로젝트를 읽을 때마다** 확인해야 한다(populateTabData 앞에서 부른다).
    var COLS = ['modelA', 'modelB', 'modelC'];
    // 🏷 [2026-10-21 사용자 확정] Model A/B/C 라는 이름은 **없앤다** — 열 순서대로 MVD/TVD/TPR 이다.
    //    사람이 열 이름을 따로 바꿔 뒀으면(bsColLabels) 그 이름이 우선이고, 안 바꿨으면 이 기본값을 쓴다.
    var DEFAULT_LABEL = { modelA: 'MVD', modelB: 'TVD', modelC: 'TPR' };

    window.bsMigrateFromModelCols = function () {
        var td = _td();
        if (td.briefSpecByUnit) return false;              // 이미 이전됨
        var rows = td.briefSpec;
        if (!Array.isArray(rows) || !rows.length) return false;

        var labels = td.bsColLabels || {};
        var OLD_DEFAULT = { modelA: 'Model A', modelB: 'Model B', modelC: 'Model C' };
        var custom = function (k) {
            var v = String(labels[k] || '').trim();
            // 옛 기본값('Model A' 등)은 사람이 지은 이름이 아니다 — 새 기본값(MVD/TVD/TPR)으로 보낸다.
            if (!v || v === OLD_DEFAULT[k] || v === DEFAULT_LABEL[k]) return '';
            return v;
        };
        var hasData = function (k) {
            return rows.some(function (r) { return String((r && r[k]) || '').trim(); });
        };
        // 값이 있거나 이름을 바꿔 둔 열만 "쓰이고 있던 열"로 본다.
        var used = COLS.filter(function (k) { return hasData(k) || custom(k); });

        var byUnit = {};
        var pick = function (r, k) {
            // 구버전은 값이 `desc`에 있었다(js/22g의 호환 코드와 같은 규칙).
            var v = (r && r[k] !== undefined) ? r[k] : (k === 'modelA' ? (r && r.desc) : '');
            return (v == null) ? '' : String(v);
        };
        var mk = function (k) {
            return rows.map(function (r) {
                return { type: (r && r.type) || '', sub: (r && r.sub) || '',
                         modelA: pick(r, k), note: (r && r.note) || '' };
            });
        };

        // 세 열이 전부 비어 있으면 붙일 이름이 없다 — 지금 보고 있는 제품구분자 밑에 그대로 넣는다.
        if (!used.length) {
            byUnit[window.bsActiveUnit()] = mk('modelA');
        } else {
            used.forEach(function (k) {
                var name = custom(k) || DEFAULT_LABEL[k];
                byUnit[name] = mk(k);
                // 제품구분자 목록에 없으면 추가 — 이래야 전환 버튼에 뜬다.
                var units = window.getMcUnits ? window.getMcUnits() : null;
                if (units && units.indexOf(name) === -1) units.push(name);
            });
            // 첫 열을 기본으로 보여 준다(사람이 Model A부터 채웠을 테니).
            var first = custom(used[0]) || DEFAULT_LABEL[used[0]];
            if (!window.mcActiveUnit) window.mcActiveUnit = first;
        }

        td.briefSpecByUnit = byUnit;
        delete td.bsColLabels;                              // 더 이상 쓰지 않는다(열이 하나뿐)
        window.bsSyncAlias();
        try {
            console.info('[Customer SPEC 이전] Model A/B/C → 제품구분자별 보관:',
                         Object.keys(byUnit).map(function (u) { return (u || '(이름없음)') + ' ' + byUnit[u].length + '행'; }).join(', '));
        } catch (e) { /* 로그 실패가 이전을 막지 않게 */ }
        return true;
    };

    // `briefSpec` 별칭을 지금 제품구분자의 배열로 맞춘다(없으면 빈 배열을 만들어 연결).
    //
    // ⚠️⚠️ 두 방향을 구분해야 한다 — 안 그러면 데이터가 조용히 사라진다(2026-10-21 실측에서 겪음).
    //   ① 다른 코드가 `tabData.briefSpec` 에 **새 배열을 꽂은** 경우(엑셀 불러오기·AI 채우기·
    //      시트 파서…). 그게 최신이므로 **덮지 말고 저장소에 받아 적는다.**
    //      안 그러면 바로 뒤따라 도는 populateTabData 가 옛 배열로 되돌려 버린다.
    //   ② 제품구분자를 **전환한** 경우. 이때 별칭은 아직 옛 모델을 가리키므로 ①처럼 굴면
    //      옛 모델 내용을 새 모델에 복사해 버린다. 그래서 전환 경로는 force=true 로 부른다.
    window.bsSyncAlias = function (force) {
        var td = _td(), st = _store(), u = window.bsActiveUnit();
        if (!force && Array.isArray(td.briefSpec) && td.briefSpec !== st[u]) {
            st[u] = td.briefSpec;            // ① 바깥에서 갈아 끼운 내용을 채택
            return td.briefSpec;
        }
        if (!Array.isArray(st[u])) st[u] = [];
        td.briefSpec = st[u];                // ②
        return td.briefSpec;
    };

    // 화면에 떠 있는 내용을 지금 제품구분자에 담아 둔다(전환·저장 직전에 부른다).
    window.bsCommitCurrent = function () {
        var tb = document.getElementById('briefspec-body');
        if (!tb) return;
        var rows = (typeof _readRowsFromTbody === 'function') ? _readRowsFromTbody('briefspec-body') : null;
        if (!rows) return;
        _store()[window.bsActiveUnit()] = rows;
        _td().briefSpec = rows;
    };

    // ── 🏷 제품구분자 전환 바 ──────────────────────────────────────────
    //   M.C Table(#mc-unit-bar)·BOM(#bom-unit-bar)과 **같은 모양·같은 동작**이다.
    //   새로 디자인하지 않는다 — 탭마다 다르게 생기면 같은 기능으로 안 보인다(사용자 지적).
    //   보라색 버튼 하나를 누를 때마다 다음 모델로 돌아가고, 모델이 없으면 바를 숨긴다.
    window.bsRenderUnitBar = function () {
        var bar = document.getElementById('bs-unit-bar');
        if (!bar) return;
        var units = window.getMcUnits ? window.getMcUnits() : [];
        if (!units.length) { bar.style.display = 'none'; bar.innerHTML = ''; return; }
        var cur = window.bsActiveUnit() || units[0];
        var esc = window.escapeHtml || function (v) { return String(v == null ? '' : v); };
        bar.style.display = 'flex';
        // 🔽 [2026-12-04] 누르면 모델 목록이 열린다(js/19b `_unitPickDropdown`) — 모양·색은 `.unit-cycle-btn`.
        bar.innerHTML = '<button id="bs-unit-trigger" class="unit-cycle-btn" onclick="window.bsUnitPick(event, this)" title="'
            + esc(_t('모델 고르기', 'Pick a model')) + '">'
            + esc(cur) + '<span class="ucb-dd">▾</span></button>';
    };
    window.bsUnitPick = function (ev, el) { window._unitPickDropdown(ev, el); };

    window.bsCycleUnit = function () {
        var units = window.getMcUnits ? window.getMcUnits() : [];
        if (units.length < 2) return;
        var i = units.indexOf(window.bsActiveUnit());
        if (window.mcSwitchUnit) window.mcSwitchUnit(units[(i + 1) % units.length]);
    };

    // ── 🔗 기존 함수에 끼워 넣기 ────────────────────────────────────────
    //   js/22g·22i를 직접 고치는 대신 **감싼다** — 이 파일만 빼면 예전 동작으로 돌아간다.
    //   (전역 스코프 공유 구조라 나중에 로드되는 이 파일이 덮어쓸 수 있다.)
    var _wrap = function (name, before, after) {
        var orig = window[name];
        if (typeof orig !== 'function' || orig.__bsWrapped) return;
        var fn = function () {
            if (before) { try { before.apply(null, arguments); } catch (e) { console.warn('[bs ' + name + ' before]', e); } }
            var r = orig.apply(this, arguments);
            if (after) { try { after.apply(null, arguments); } catch (e) { console.warn('[bs ' + name + ' after]', e); } }
            return r;
        };
        fn.__bsWrapped = true;
        window[name] = fn;
    };

    var _switching = false;   // 제품구분자 전환 중? (아래 주석 참고)

    var _install = function () {
        // 제품구분자 전환 — M.C가 자기 표를 보관하듯, 우리도 전환 **전에** 담고 **후에** 갈아끼운다.
        // ⚠️ 원래 `mcSwitchUnit`은 **자기 안에서** populateTabData()를 부른다. 그 시점엔 이미
        //    mcActiveUnit이 새 모델인데 별칭은 아직 옛 모델을 가리키므로, 아래 populateTabData
        //    훅의 ①(바깥 변경 채택)이 돌면 **옛 모델 내용을 새 모델에 덮어쓴다.**
        //    (실측에서 MVD 내용이 TVD로 번졌다.) 전환 중에는 깃발을 세워 ②로만 돌게 한다.
        _wrap('mcSwitchUnit',
            function () { window.bsCommitCurrent(); _switching = true; },
            function () { _switching = false; window.bsSyncAlias(true); _bsRepaint(); });

        // 화면 → 데이터 수집. 원래 함수가 briefSpec에 통째로 넣으므로, 그 값을 제품구분자 칸에도 넣는다.
        _wrap('collectTabData', null, function () {
            var td = _td();
            if (Array.isArray(td.briefSpec)) _store()[window.bsActiveUnit()] = td.briefSpec;
        });

        // 데이터 → 화면. 그리기 **전에** 이전·별칭을 맞춰야 옛 파일도 바로 보인다.
        _wrap('populateTabData',
            function () {
                window.bsMigrateFromModelCols();
                window.bsSyncAlias(_switching);
                window._bsEnsureExtraItems();
                // ⚡ [2026-12-01 사용자 요청 "열 때 기존 값도 계산"] 전원 묶음의 전압·전류 → W, Total 합 — 그리기 전에 데이터에서
                //    💾 [같은 날 2차 사용자 요청 "열 때 계산하면 저장 표시도"] 바꾼 칸이 있으면 저장 표시 — 지금 그리고 한 박자 뒤에 한 번 더
                //    (시트 전환은 그리기 뒤에 저장 표시를 되돌려 놓는 길이 있다). 바꾼 게 없으면 아무 표시도 안 한다.
                if (window._bsPowerFillRows) {
                    try {
                        var _nFill = window._bsPowerFillRows(_td().briefSpec)
                            + (window._bsDefaultFillRows ? window._bsDefaultFillRows(_td().briefSpec) : 0);
                        if (_nFill > 0 && window._markNonGanttDirty) {
                            window._markNonGanttDirty();
                            setTimeout(function () { if (window._markNonGanttDirty) window._markNonGanttDirty(); }, 0);
                        }
                    } catch (e) { /* 계산 실패가 열기를 막지 않게 */ }
                }
            },
            function () { window.bsRenderUnitBar(); });
    };

    var _bsRepaint = function () {
        if (window.populateTabData) { try { window.populateTabData(); } catch (e) { console.warn('[bs repaint]', e); } }
    };


    // ══════════════════════════════════════════════════════════════════
    // 📋 [2026-10-22 신규] Customer SPEC 표준 서식(TYPE/TYPE2)만 가져오기
    //
    //   왜: Customer SPEC [불러오기]의 AI 매핑은 mode:'fill' — **있는 항목의 빈칸만** 채운다.
    //   표준 서식이 없으면 AI에게 줄 항목 목록이 없어 그냥 실패한다(사용자 제보 2026-10-21).
    //   그 서식은 참조 엑셀(REFERENCE_SHEET_ID)에서 오는데, 새 프로젝트가 그 단계를 못 거치면
    //   영영 비어 있게 된다.
    //
    //   ⚠️ autoImportReferenceExcel()을 쓰면 안 된다 — 그건 handleFiles()로 **워크북 전체**를
    //   불러와서 Gantt·Summary·M.C까지 덮어쓴다. 이미 내용이 있는 프로젝트에 쓰면 사고다.
    //   그래서 여기서는 같은 파일을 받아 **Customer SPEC 시트 하나만** 읽는다.
    // ══════════════════════════════════════════════════════════════════

    /** 참조 엑셀에서 표준 서식 행만 뽑아온다 → [{type, sub}] (실패 시 null) */
    window._bsFetchTemplateRows = async function () {
        if (typeof XLSX === 'undefined') return null;

        // 📗 [2026-11-04] 참조 엑셀을 받는 일은 _refExcelBlob()(js/04c) 하나가 한다 —
        //    NAS 모드면 NAS 에서(Reference/Reference.xlsx), 드라이브 모드면 예전처럼 드라이브에서.
        //    예전엔 여기서 드라이브를 직접 불러, 저장소가 NAS 로 넘어간 뒤 **이 경로가 통째로
        //    조용히 실패**했다(Customer SPEC 표준 서식이 영영 비어 있게 된다).
        //    ⚠️ 여기서는 **실패해도 조용히 null** 이다 — 사람이 요청한 적 없는 자동 보완이라,
        //       못 채웠다고 창을 띄우면 방해만 된다. 대신 왜 비었는지 콘솔에 한 줄 남긴다.
        if (typeof window._refExcelBlob !== 'function') return null;
        var blob = null;
        try {
            blob = await window._refExcelBlob();
        } catch (e) {
            console.info('[Customer SPEC] 표준 서식 자동 채우기를 건너뜁니다 —', (e && e.message) || e);
            return null;
        }
        if (!blob) return null;

        var wb = XLSX.read(new Uint8Array(await blob.arrayBuffer()), { type: 'array' });
        var name = wb.SheetNames.find(function (n) {
            var t = String(n).trim();
            // 시트명이 "Brief SPEC"이던 시절 파일도 계속 읽는다(_parseBriefSpecSheetFromWorkbook과 동일 기준)
            return t === 'Customer SPEC' || t.indexOf('Customer SPEC') !== -1
                || t === 'Brief SPEC' || t.indexOf('Brief SPEC') !== -1;
        });
        if (!name) return null;
        var json = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' });
        var out = [];
        for (var i = 1; i < json.length; i++) {
            var r = json[i] || [];
            var type = String(r[1] || '').trim(), sub = String(r[2] || '').trim();
            if (!type && !sub) continue;        // 값 칸은 가져오지 않는다 — 서식만 필요하다
            out.push({ type: type, sub: sub });
        }
        if (!out.length) return null;
        // 📌 [2026-11-09] 참조 엑셀엔 아직 없지만 **문서가 요구하는** 항목을 보탠다.
        //    근거(실측): Sample Report·시제품 제작의뢰서엔 `FW Ver`·`EDID CHECK SUM` 칸이 있는데
        //    Customer SPEC 표준 28항목엔 **둘 다 없다**. 사용자 결정(2026-11-09):
        //    "펌웨어·EDID 는 없으니 만들어야 함 / 고객 SPEC 에 추가하면 될 것 같음".
        //    ⚠️ 팀 공용 **참조 엑셀(바이너리)은 건드리지 않는다** — 거기에 추가되면 이 목록에서
        //       빼면 되고, 그전까지는 둘 다 있어도 아래 중복 검사로 한 번만 들어간다.
        window._bsPlaceExtraItems(out);
        return out;
    };

    // 참조 엑셀에 없는 **보탬 항목** (데이터) — 문서가 쓰는 칸이다.
    //  📍 자리(데이터) — `before:[…]` 는 그 말로 **시작하는** 첫 행 **바로 앞**, `at:'top'` 은 표 맨 위.
    //     사용자 확정(2026-11-09): **Power estimation 바로 위**("Power 위로" · "26~27 번 사이").
    //     ⚠️⚠️ 자리를 **행 번호로 박지 않는다** — 프로젝트마다 행 수가 다르다. 사람이 말한 "26~27 번"
    //        은 그 프로젝트에서 Power 가 27번이라는 뜻이고, 기준은 **번호가 아니라 그 행**이다.
    //     ⚠️ 자리를 다시 옮기려면 이 **한 줄**만 고친다(옛 프로젝트도 다음에 열 때 따라온다).
    window.BS_EXTRA_ITEMS = window.BS_EXTRA_ITEMS || [
        { type: 'F/W Version', sub: '', before: ['Power estimation', 'Power'] },
        { type: 'EDID Check Sum', sub: '', before: ['Power estimation', 'Power'] },
        // 🔗 [2026-12-01 사용자 요청 "흩어진 정보는 통일 — 고객사양을 가져다 쓰고, 고객사양에 없는 SPEC 은 양쪽 보완"]
        //    모델명세서 3. ELECTRIC SPEC 의 ESD·Leakage Current·Hi-Pot Test 는 참조 엑셀에 없었다 →
        //    Certification **바로 뒤에 한 묶음**(TYPE 은 첫 줄에만 — Power estimation 묶음과 같은 모양).
        //    값 칸 열쇠(ITEM)가 곧 모델명세서가 찾는 이름이다(js/67 `_SPEC_ALIAS`).
        { type: 'ESD / Safety', sub: 'ESD (Air)', before: ['Viewing Angle'] },
        { type: '', sub: 'ESD (Contact)', before: ['Viewing Angle'] },
        { type: '', sub: 'Leakage Current', before: ['Viewing Angle'] },
        { type: '', sub: 'Hi-Pot Test', before: ['Viewing Angle'] },
        //    4. OPTICAL SPECIFICATION 의 OSD 기본값도 참조 엑셀에 없었다 → Certification 앞(광학 항목 끝)에 한 묶음.
        { type: 'OSD Default', sub: 'OSD Brightness', before: ['Certification'] },
        { type: '', sub: 'OSD Contrast', before: ['Certification'] },
        { type: '', sub: 'OSD Color Temp', before: ['Certification'] },
        { type: '', sub: 'OSD R/G/B Setting', before: ['Certification'] },
        // 📐 [2026-12-01 사용자 요청 "고객사양 표를 확장해 모든 SPEC 을 — 다른 곳은 이 표가 기준"] PRODUCT SPEC(js/76)
        //    사양 표(Screen·Back Light·Environment·Touch)의 항목을 고객사양에도 둔다. ITEM 이름은 다른 표와 안 겹치게
        //    (Touch 쪽은 'Touch …'). 값이 빈 줄은 접으면 숨으니(우클릭 숨김도 있다) 평소 화면은 그대로 간단하다.
        { type: 'Screen', sub: 'Display Area', before: ['Radius'] },
        { type: '', sub: 'Display Colors', before: ['Radius'] },
        { type: '', sub: 'Pixel Arrangement', before: ['Radius'] },
        { type: '', sub: 'Pixel Pitch', before: ['Radius'] },
        { type: '', sub: 'Display Mode', before: ['Radius'] },
        { type: '', sub: 'Response Time', before: ['Radius'] },
        { type: 'Back Light', sub: 'LED String Current', before: ['AD Board'] },
        { type: '', sub: 'LED String Voltage', before: ['AD Board'] },
        { type: '', sub: 'LED Life Time', before: ['AD Board'] },
        // 🔌 [2026-12-01 사용자 요청 "CONVERTER 선정하면 고객사양에도"] 컨버터(LED 드라이버) 보드 이름 — js/90 이 주요자재에서 채운다.
        //    ⚠️ LED String Current/Voltage 는 **패널 값**(패널 LED 가 요구하는 값)이고, 컨버터 값(출력 가능 범위)은 넣지 않는다.
        { type: '', sub: 'Converter', before: ['AD Board'] },
        { type: 'Environment', sub: 'Storage temperature', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Operating temperature', before: ['Power estimation', 'Power'] },
        // 👆 [2026-12-01 사용자 요청 "TOUCH CTRL 선정하면 고객사양에도"] 터치 컨트롤러 이름 — js/90 이 주요자재에서 채운다
        { type: 'Touch Spec', sub: 'Touch Controller', before: ['Power estimation', 'Power'] },
        // 🖐️ [2026-12-01 사용자 요청 "TSP/GLASS 선정하면 고객사양에도"] 터치센서·커버유리 이름 — 프로젝트들이 이미 직접 만들어 쓰던
        //    이름 'Touch Sensor'(실측 2곳, 값 'KTK - 043 - TSP -')를 그대로 쓴다. 유리 표면 값도 js/90 이 채운다
        { type: '', sub: 'Touch Sensor', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Glass Surface Hardness', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Transmittance', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Haze', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Touch Interface', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Multi touch', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Scan speed', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Touch Response time', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Linearity', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Accuracy', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Accuracy at edge', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'Touch Voltage', before: ['Power estimation', 'Power'] },
        { type: '', sub: 'AIR GAP', before: ['Power estimation', 'Power'] }
    ];

    // 🧹 [2026-12-01 사용자 요청 "중복 spec 항목 삭제합시다"] 표준 28항목(참조 엑셀 실측)과 **뜻이 겹치는** 보탬 항목은 뺐다(데이터).
    //    `same` = 대신 쓰는 표준 줄. 실제 프로젝트 35개(모델 73개)의 값으로 겹침을 확인했다:
    //      Number of Pixel   ≡ Native Resolution            (둘 다 해상도)
    //      Touch Technology  ≡ Touch or Glass               (그 줄에 이미 'PCT'·'With touch'·'Glass' 가 적혀 있다)
    //      Cover Glass Type  ≡ Thickness of Glass           ('3mm Chem-strengthened'·'3mm CSG' — 강화 종류를 같이 적는다)
    //      Touch Current     ≡ Power estimation ▸ Touch     ('150 mA' 가 이미 그 줄에 적혀 있다)
    //      TSP/Glass         ≡ Touch Sensor                 (프로젝트가 직접 만든 이름 — 보탬 항목 이름을 그쪽으로 바꿨다)
    //    ⚠️ 이미 생긴 줄은 **값·비고가 비었을 때만** 지운다(사람이 적은 값은 안 잃는다 — 남은 줄은 사람이 옮기거나 지운다).
    window.BS_RETIRED_ITEMS = window.BS_RETIRED_ITEMS || [
        // 🔁 [2026-12-01 2차, 기본 배치 개편] 해상도는 Panel 묶음의 'Number of Pixel' 로 모았고 'Datum point' 는 기본에서 뺐다
        { sub: 'Native Resolution', same: 'Panel ▸ Number of Pixel', to: 'Number of Pixel' },
        { sub: 'Datum point', same: '(기본 배치에서 뺌 — Brightness 줄 비고에)' },
        { sub: 'Touch Technology', same: 'Touch or Glass' },
        { sub: 'Cover Glass Type', same: 'Thickness of Glass' },
        { sub: 'Touch Current', same: 'Power rating(Max) ▸ Touch' },
        { sub: 'TSP/Glass', same: 'Touch Sensor' }
    ];

    // 🗂 [2026-12-01 사용자 요청 "회로 기구 그룹 정리했으니 기본값 변경해줘"] **고객 사양 표의 기본 배치**(데이터).
    //    사용자가 LNW_S32_LOWER 에서 정리해 보낸 엑셀(Brief SPEC 내보내기) 순서 그대로 — 회로(개발 단계·터치·패널·광학·보드·
    //    펌웨어·백라이트) → 기구(외곽·두께·케이스·마운팅·베젤) → 인증·환경·전원.
    //    · 문자열 = TYPE 만 있는 한 줄 · {g, items} = 묶음(첫 줄 TYPE=g, 나머지 TYPE 은 빈 칸).
    //      첫 줄 이름이 묶음 이름과 같으면 TYPE 만 쓴다(Certification) — `headSub:true` 면 TYPE2 에도 쓴다(사용자 파일의 Panel ▸ Panel).
    //    · 줄은 **이름(TYPE2∥TYPE)으로** 찾는다 — 옛 'Screen ▸ Display Area' 도 Panel 묶음 아래로 옮겨진다.
    //    · 여기 없는 줄(프로젝트가 직접 만든 줄)은 **바로 앞에 있던 줄을 따라** 함께 움직인다(지우지 않는다).
    //    ⚠️ 자리를 바꾸려면 이 목록만 고친다. 비우면(`[]`) 예전 `before` 규칙으로 돌아간다.
    window.BS_DEFAULT_LAYOUT = window.BS_DEFAULT_LAYOUT || [
        'Development Stage',
        'Radius / Orientation',
        'Touch or Glass',
        { g: 'Touch Spec', items: ['Touch Controller', 'Touch Sensor', 'Glass Surface Hardness', 'Transmittance', 'Haze',
            'Touch Interface', 'Multi touch', 'Scan speed', 'Touch Response time', 'Linearity', 'Accuracy',
            'Accuracy at edge', 'Touch Voltage', 'Touch F/W Version'] },   // Touch F/W = 2026-12-02 사용자 요청 "[TOUCH] 그룹 하단"
        { g: 'Panel', headSub: true, items: ['Panel', 'Number of Pixel', 'Display Area', 'Display Colors', 'Pixel Arrangement',
            'Pixel Pitch', 'Display Mode', 'Response Time'] },
        'Color coordinate(x/y)',
        'Color Temperature(K)',
        'Brightness(Centre. Min)',
        'Color Gamut',
        'Viewing Angle (typ.)',
        'Contrast Ratio',
        'Uniformity(%)',
        'AD Board',
        'Video input',
        { g: 'OSD Default', items: ['OSD Brightness', 'OSD Contrast', 'OSD Color Temp', 'OSD R/G/B Setting'] },
        'F/W Version',
        'EDID Check Sum',
        { g: 'Back Light', items: ['LED String Current', 'LED String Voltage', 'LED Life Time', 'Converter'] },
        'LED Lighting',
        'Black Border (L/R/Top/Bottom)',
        'Thickness of Monitor',
        'Thickness of Glass',
        'AIR GAP',
        'Casing',
        'Casing  color',
        'Mounting points',
        'Bezel Options',
        { g: 'Certification', items: ['Certification', 'ESD (Air)', 'ESD (Contact)', 'Leakage Current', 'Hi-Pot Test'] },
        { g: 'Environment', items: ['Storage temperature', 'Operating temperature'] },
        'Input voltage',
        // ⚡ [2026-12-01 사용자 요청] 'Power estimation (Max. W)' → 'Power rating(Max)' — 값은 전압·전류, 소비전력은 계산(`BS_POWER_CALC`)
        { g: 'Power rating(Max)', items: ['LCD Monitor', 'Light', 'Total', 'Touch'] }
    ];
    // 📝 [2026-12-02 사용자 요청 "ESD 값·NOTE 란도 기본으로"] 줄마다 처음 채울 기본 값(데이터, 열쇠 = 줄 이름 TYPE2∥TYPE)
    //    값 칸은 사용자가 준 문구 그대로, NOTE 는 그 시험의 국제 규격(ESD = IEC 61000-4-2).
    //    ⚠️ 빈 칸만, 그리고 그 모델에 **한 번만** 채운다(`tabData.briefSpecDefaultFill[모델]`) —
    //       사람이 지우면 다시 안 채운다(지운 것도 사람의 결정이다). 다른 값이 적혀 있으면 안 건드린다.
    window.BS_DEFAULT_VALUES = window.BS_DEFAULT_VALUES || {
        'ESD (Air)':     { modelA: 'No Effect Allowed ±20kV / Recoverable Effect Allowed ±27kV' },
        'ESD (Contact)': { modelA: 'No Effect Allowed ±8kV / Recoverable Effect Allowed ±10kV' },
        // (2026-12-02 사용자 요청) Certification 줄 NOTE — 'UL, CE, CB, FCC' 의 규격
        'Certification': { note: 'CB safety(EN 62368-1),CE EMC(EN55032/24/35)' }
    };
    // ✂️ (2026-12-02 사용자 요청 "삭제") 예전에 이 기능이 채웠던 값 — 칸이 **글자 그대로 이 값**일 때만 지운다(사람이 고친 글은 그대로)
    window.BS_DEFAULT_RETIRED = window.BS_DEFAULT_RETIRED || {
        'ESD (Air)':     { note: 'IEC 61000-4-2 (Air discharge)' },
        'ESD (Contact)': { note: 'IEC 61000-4-2 (Contact discharge)' }
    };
    /** 행 배열에 기본 값을 채운다(populateTabData 앞). 반환: 채운 칸 수 */
    window._bsDefaultFillRows = function (rows) {
        if (!Array.isArray(rows)) return 0;
        var D = window.BS_DEFAULT_VALUES || {}, n = 0;
        var norm = function (x) { return String(x || '').replace(/\s+/g, '').toUpperCase(); };
        var keys = {};
        Object.keys(D).forEach(function (k) { keys[norm(k)] = k; });
        var td = _td(), u = window.mcActiveUnit || '';
        td.briefSpecDefaultFill = td.briefSpecDefaultFill || {};
        var done = td.briefSpecDefaultFill[u] = td.briefSpecDefaultFill[u] || {};
        var R = window.BS_DEFAULT_RETIRED || {}, rkeys = {};
        Object.keys(R).forEach(function (k) { rkeys[norm(k)] = k; });
        rows.forEach(function (r) {
            if (!r) return;
            var rk = rkeys[norm(String(r.sub || '').trim() || r.type)];
            if (rk) Object.keys(R[rk]).forEach(function (f) {
                if (String(r[f] == null ? '' : r[f]).trim() === R[rk][f]) { r[f] = ''; n++; }
            });
            var k = keys[norm(String(r.sub || '').trim() || r.type)];
            if (!k) return;
            ['modelA', 'note'].forEach(function (f) {
                var v = D[k][f], tag = k + '|' + f;
                if (!v || done[tag]) return;
                if (!String(r[f] == null ? '' : r[f]).trim()) { r[f] = v; n++; }
                done[tag] = 1;   // 이미 값이 있던 칸도 '봤다' 로 적는다 — 나중에 사람이 비워도 다시 안 채운다
            });
        });
        return n;
    };

    /** 기본 배치를 [{type, sub}] 줄 목록으로 펼친다 — 묶음 이름과 첫 줄 이름이 같으면(Panel·Certification) 그 줄의 ITEM 은 빈다 */
    window._bsLayoutRows = function () {
        var out = [];
        (window.BS_DEFAULT_LAYOUT || []).forEach(function (x) {
            if (typeof x === 'string') { out.push({ type: x, sub: '' }); return; }
            (x.items || []).forEach(function (it, i) {
                var head = i === 0;
                if (head && it === x.g) out.push({ type: x.g, sub: x.headSub ? it : '' });
                else out.push({ type: head ? x.g : '', sub: it });
            });
        });
        return out;
    };

    /**
     * 보탬 항목을 행 배열 `rows` 의 제자리에 놓는다 — 없으면 끼워 넣고, 있으면 **그 자리로 옮긴다**.
     * 반환: 자리가 바뀐 항목 수. **멱등** — 이미 제자리면 0.
     *
     * ⚠️ 옮길 때는 **행 객체 그대로** 옮긴다 — 값(`modelA`/`note`)이 같이 따라와야 한다.
     * ⚠️⚠️ 같은 자리를 가리키는 항목은 **한 덩어리로** 꺼냈다가 한꺼번에 넣는다.
     *    하나씩 옮기면 서로를 밀어내서 부를 때마다 순서가 뒤바뀐다(멱등이 깨진다).
     *    F/W·EDID 를 한 번 맨 위로 올렸다가 Power 위로 되돌리면서 실제로 겪은 일이다.
     * ⚠️ "앞에 있으면 그대로 둔다" 가 아니라 **제자리로 옮긴다** — 그래야 자리를 바꿨을 때
     *    이미 다른 데로 간 프로젝트도 다음에 열 때 따라온다.
     */
    window._bsPlaceExtraItems = function (rows) {
        if (!Array.isArray(rows)) return 0;
        var norm = function (v) { return String(v == null ? '' : v).trim().toUpperCase(); };
        var key = function (t, s) { return norm(t) + '\u0000' + norm(s); };
        // `before` 에 적힌 말로 시작하는 첫 행의 자리 (없으면 -1)
        var anchorOf = function (before) {
            var pats = before ? (Array.isArray(before) ? before : [before]) : [];
            for (var p = 0; p < pats.length; p++) {
                var pat = norm(pats[p]);
                if (!pat) continue;
                for (var i = 0; i < rows.length; i++) {
                    if (rows[i] && norm(rows[i].type).indexOf(pat) === 0) return i;
                }
            }
            return -1;
        };
        // 같은 자리를 가리키는 항목끼리 묶는다(적어 둔 순서를 지킨다)
        var groups = [], gmap = {};
        (window.BS_EXTRA_ITEMS || []).forEach(function (x) {
            var gk = (x.at || '') + '\u0001' + [].concat(x.before || []).join('\u0002');
            if (!gmap[gk]) { gmap[gk] = { at: x.at, before: x.before, list: [] }; groups.push(gmap[gk]); }
            gmap[gk].list.push(x);
        });

        var changed = 0;
        // 줄 이름(ITEM 이 있으면 ITEM, 없으면 TYPE) — 공백·대소문자 무시
        var label = function (r) { return norm(String((r && r.sub) || '').trim() || (r && r.type)).replace(/\s+/g, ''); };
        var blank = function (v) { return !String(v == null ? '' : v).trim(); };
        // 🧹 ⓪ 표준 항목과 겹쳐 뺀 보탬 항목(`BS_RETIRED_ITEMS`) — **값·비고가 빈 줄만** 지운다(사람이 적은 값은 안 잃는다)
        var retired = (window.BS_RETIRED_ITEMS || []).map(function (x) { return norm(x.sub).replace(/\s+/g, ''); });
        for (var ri = rows.length - 1; ri >= 0; ri--) {
            var rr = rows[ri];
            if (rr && retired.indexOf(label(rr)) >= 0 && blank(rr.modelA) && blank(rr.modelB) && blank(rr.modelC) && blank(rr.note)) {
                rows.splice(ri, 1); changed++;
            }
        }
        // ⚠️ [2026-12-01] "바뀌었나"는 **전체를 다 놓은 뒤** 처음 자리와 비교한다. 묶음마다 비교하면, 기준 행이 없는
        //    묶음 여럿이 차례로 맨 뒤로 갔다가 돌아오는 동안 매번 '바뀜'으로 세어 **부를 때마다 0 이 아니었다**
        //    (최종 순서는 같은데 18~36 을 돌려줌 — 멱등 약속 위반, 하네스가 잡았다).
        var orig = rows.slice();
        // 🗂 기본 배치(`BS_DEFAULT_LAYOUT`)가 있으면 그 순서로 줄을 세운다 — 배치에 있는 보탬 항목은 아래 `before` 규칙에서 뺀다.
        var lay = window._bsLayoutRows ? window._bsLayoutRows() : [];
        if (lay.length) {
            var layLab = {};
            lay.forEach(function (x) { layLab[label(x)] = 1; });
            groups = groups.map(function (g) {
                return { at: g.at, before: g.before, list: g.list.filter(function (x) { return !layLab[label(x)]; }) };
            }).filter(function (g) { return g.list.length; });
            // 이름만 바뀐 줄(`BS_RETIRED_ITEMS[].to`) — 새 이름 줄이 없고 값이 있는 옛 줄이 있으면 그 줄을 새 이름으로(값이 따라온다)
            (window.BS_RETIRED_ITEMS || []).forEach(function (x) {
                if (!x.to) return;
                var toL = label({ sub: x.to }), fromL = label({ sub: x.sub });
                if (rows.some(function (r) { return r && label(r) === toL; })) return;
                for (var i = 0; i < rows.length; i++) {
                    if (rows[i] && label(rows[i]) === fromL) { rows[i].type = ''; rows[i].sub = x.to; changed++; break; }
                }
            });
            var used = [], placed = [];
            lay.forEach(function (x) {
                var lk = label(x), got = null;
                for (var i = 0; i < rows.length; i++) {
                    if (rows[i] && used.indexOf(rows[i]) < 0 && label(rows[i]) === lk) { got = rows[i]; break; }
                }
                if (got) {
                    if (String(got.type || '') !== x.type || String(got.sub || '') !== x.sub) { got.type = x.type; got.sub = x.sub; changed++; }
                } else {
                    got = { type: x.type, sub: x.sub, modelA: '', note: '' };
                }
                used.push(got); placed.push(got);
            });
            // 배치에 없는 줄은 원래 바로 앞에 있던 줄 뒤에 붙는다(맨 앞이었으면 맨 앞)
            var result = placed.slice();
            var lead = [];
            rows.forEach(function (r, i) {
                if (used.indexOf(r) >= 0) return;
                var prev = null;
                for (var k = i - 1; k >= 0; k--) { prev = rows[k]; if (prev) break; }
                if (!prev) { lead.push(r); return; }
                var at = result.indexOf(prev);
                if (at < 0) { result.push(r); return; }
                result.splice(at + 1, 0, r);
            });
            result = lead.concat(result);
            rows.length = 0;
            result.forEach(function (r) { rows.push(r); });
            if (rows.length !== orig.length) changed++;
            else for (var oi = 0; oi < rows.length; oi++) { if (rows[oi] !== orig[oi]) { changed++; break; } }
            orig = rows.slice();
        }
        groups.forEach(function (g) {
            // ① 덩어리 항목을 꺼낸다 (없으면 빈 행을 만든다 — 값 칸은 비운다)
            var picked = g.list.map(function (x) {
                var k = key(x.type, x.sub);
                for (var i = 0; i < rows.length; i++) {
                    if (rows[i] && key(rows[i].type, rows[i].sub) === k) return rows.splice(i, 1)[0];
                }
                // 🧹 [2026-12-01] 같은 **이름**의 줄이 이미 있으면 그 줄을 쓴다 — 프로젝트가 직접 만든 'Response Time'·'Touch Sensor'
                //    (TYPE 칸에 적힌 것)와 묶음 머리가 바뀐 줄을 새로 만들면 같은 이름 줄이 둘이 된다. 묶음 모양(TYPE/ITEM)만 맞춘다.
                var lk = label(x);
                for (var j = 0; j < rows.length; j++) {
                    if (rows[j] && label(rows[j]) === lk) {
                        var got = rows.splice(j, 1)[0];
                        if (got.type !== x.type || (got.sub || '') !== (x.sub || '')) { got.type = x.type; got.sub = x.sub || ''; changed++; }
                        return got;
                    }
                }
                return { type: x.type, sub: x.sub || '', modelA: '', note: '' };
            });
            // ② 자리를 찾는다 (꺼낸 **뒤**에 세야 자기 자신에 밀리지 않는다)
            var dest = (g.at === 'top') ? 0 : anchorOf(g.before);
            if (dest < 0) dest = rows.length;             // 기준 행이 없으면 맨 뒤
            // ③ 한꺼번에 넣는다
            picked.forEach(function (r, i) { rows.splice(dest + i, 0, r); });
            g.picked = picked;
        });
        groups.forEach(function (g) {
            var moved = (g.picked || []).some(function (r) { return orig.indexOf(r) !== rows.indexOf(r); });
            if (moved) changed += g.list.length;
            delete g.picked;
        });
        return changed;
    };

    /**
     * 보탬 항목을 지금 Customer SPEC 의 **제자리**(`before`)에 놓는다.
     *
     * ⚠️⚠️ 왜 따로 필요한가 (2026-11-09 사용자 신고: "FW EDID 작성하는 곳은 어디야?")
     *   `_bsEnsureStandardTemplate` 은 **Customer SPEC 이 비어 있을 때만** 돈다
     *   (`hasTpl && !force` 에서 바로 return). 그래서 이미 쓰던 프로젝트에는 보탬 항목이
     *   **영영 안 들어가고**, 문서 페이지는 "항목이 없음" 만 띄운다 — 적을 자리가 없다.
     *   이 함수는 그 조건과 **무관하게** 돌아 빠진 것만 끼워 넣는다.
     * ⚠️ 다른 행은 건드리지 않는다(값 보존). 이미 제자리면 아무 일도 안 한다(멱등).
     * ⚠️ 보탬 항목이 `before` 보다 **뒤**에 있으면 앞으로 옮긴다 — 예전엔 맨 뒤에 붙여서
     *    Power 아래로 떨어졌다(사용자 지시로 Power 위로 올린다, 2026-11-09).
     */
    window._bsEnsureExtraItems = function () {
        var td = _td();
        if (!Array.isArray(td.briefSpec)) return 0;
        var changed = window._bsPlaceExtraItems(td.briefSpec);
        if (changed && window.bsSyncAlias) { try { window.bsSyncAlias(); } catch (e) { /* 별칭 실패가 흐름을 막지 않게 */ } }
        return changed;
    };

    /**
     * 지금 Customer SPEC에 표준 서식이 없으면 참조 엑셀에서 가져와 채운다.
     * 기존 내용은 **버리지 않는다** — 항목이 일치하면 값을 옮겨 담고, 짝이 없는 행은 뒤에 남긴다.
     * 반환: { ok, added, reason }
     */
    window._bsEnsureStandardTemplate = async function (force) {
        var td = _td();
        var cur = Array.isArray(td.briefSpec) ? td.briefSpec : [];
        var hasTpl = cur.some(function (r) {
            return r && (String(r.type || '').trim() || String(r.sub || '').trim());
        });
        if (hasTpl && !force) return { ok: true, added: 0, reason: 'already' };

        var tpl = await window._bsFetchTemplateRows();
        if (!tpl) return { ok: false, added: 0, reason: 'fetch_failed' };

        // 항목(type+sub)으로 기존 값을 물려준다 — 대소문자/공백 차이는 무시
        var key = function (r) {
            return (String(r.type || '').trim() + '\u0000' + String(r.sub || '').trim()).toUpperCase();
        };
        var byKey = {}, orphans = [];
        cur.forEach(function (r) {
            if (!r) return;
            var k = key(r);
            if (k === '\u0000') { // 항목 없이 값만 있던 행 — 버리지 않고 뒤에 남긴다
                if (String(r.modelA || '').trim() || String(r.note || '').trim()) orphans.push(r);
                return;
            }
            byKey[k] = r;
        });
        var merged = tpl.map(function (t) {
            var old = byKey[key(t)];
            return {
                type: t.type, sub: t.sub,
                modelA: (old && old.modelA) || '',
                note:   (old && old.note)   || ''
            };
        });
        // 표준 서식에 없는 기존 항목도 살려 둔다(그 프로젝트에서만 쓰는 사양일 수 있다)
        Object.keys(byKey).forEach(function (k) {
            if (merged.some(function (m) { return key(m) === k; })) return;
            merged.push(byKey[k]);
        });
        merged = merged.concat(orphans);

        td.briefSpec = merged;
        if (window.bsSyncAlias) window.bsSyncAlias();   // 제품구분자 저장소(briefSpecByUnit)와 다시 묶는다
        if (window.populateTabData) window.populateTabData();
        if (window._markDirty) window._markDirty();
        return { ok: true, added: tpl.length, reason: hasTpl ? 'refreshed' : 'filled' };
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _install);
    else _install();

    // 🙈 [2026-12-01 사용자 요청 "접었을 때 숨길 행을 따로 — 프로젝트 목록 우클릭 숨기기처럼"] 행을 **우클릭**하면
    //    '접으면 숨김' 이 켜지고 꺼진다(값이 있어도 접으면 안 보인다). 펼친 상태에선 흐리게 보이고 다시 우클릭하면 풀린다.
    //    표시는 행의 숨은 입력칸(`data-field="fold"`)이라 저장·제품구분자 전환이 다른 칸과 같은 길을 탄다(js/22g 렌더가 읽는다).
    //    ⚠️ 입력칸 위의 우클릭은 브라우저 메뉴(복사·붙여넣기)로 둔다 — No. 칸이나 칸 빈 곳에서만.
    (function () {
        var css = document.createElement('style');
        // ✂️ [2026-12-01 사용자 요청 "no 에 숨김 아이콘은 이제 필요없다"] No. 칸의 🙈 는 뺐다 — 숨김은 줄 왼쪽 점(빈 원)이 보여 준다
        css.textContent = '#briefspec-body tr[data-fold="1"] > td { opacity:.5; }';
        document.head.appendChild(css);
        // ✂️ [2026-12-01 사용자 결정 "고객사양에서 오른쪽 버튼 숨기기 기능은 삭제"] 우클릭 숨김은 없앴다 — 숨기기는 줄 왼쪽 점(아래)만.
        //    표시(`fold`)·흐리게는 그대로라 이미 숨겨 둔 줄은 계속 숨는다(점을 눌러 푼다). 모델명세서의 우클릭(js/67)도 같은 날 뺐다.
        // 점(아래)·모델명세서가 쓰는 하나뿐인 숨김 토글
        window._bsToggleFold = function (tr) {
            var fin = tr.querySelector('input[data-field="fold"]');
            if (!fin) { fin = document.createElement('input'); fin.type = 'hidden'; fin.setAttribute('data-field', 'fold'); tr.querySelector('input[data-field="type"]').after(fin); }
            var on = fin.value !== '1';
            fin.value = on ? '1' : '';
            if (on) tr.setAttribute('data-fold', '1'); else tr.removeAttribute('data-fold');
            var v = function (f) { var i = tr.querySelector('input[data-field="' + f + '"]'); return i ? String(i.value || '').trim() : ''; };
            var empty = !v('modelA') && !v('note');
            if (on || empty) tr.setAttribute('data-auto-hidden', '1'); else tr.removeAttribute('data-auto-hidden');
            var expanded = !!(window._bmExpanded && window._bmExpanded.bs);
            tr.style.display = (!expanded && (on || empty)) ? 'none' : '';
            if (window.bmSetupAllRows) window.bmSetupAllRows('bs');
            if (window.bmApplyZebra) window.bmApplyZebra('bs');
            if (window._markNonGanttDirty) window._markNonGanttDirty();
            var name = v('sub') || v('type') || _t('이 행', 'this row');
            if (window.showToast) window.showToast(on
                ? _t('"' + name + '" — 접으면 숨깁니다(펼친 상태에서 점을 다시 누르면 풀립니다).', 'Hidden when collapsed — click the dot again to undo.')
                : _t('"' + name + '" — 접어도 보입니다.', 'Shown when collapsed.'), 'info');
            if (window._bsPaintStdDots) window._bsPaintStdDots();
            if (window._bsSectionVisibility) window._bsSectionVisibility();
        };
    })();

    // 🗂 [2026-12-01 사용자 요청 "주요부품처럼 구분하면 좋겠는데"] 고객 사양 표의 **구역 제목 줄** — PARTS 비교표의 [Basic Information]
    //    줄과 같은 모양(`pc-section-row` 색). 기본 배치(`BS_DEFAULT_LAYOUT`) 순서를 따라 `start` 줄 바로 앞에 한 줄을 넣는다(데이터).
    //    ⚠️ **화면 전용** — `mc-summary-row` 클래스라 저장(`_readRowsFromTbody`)·검색이 건너뛰고, `bs-sec-row` 라 번호·행 조작·제브라도 건너뛴다.
    //    접은 상태에서 그 구역 줄이 하나도 안 보이면 제목 줄도 숨긴다.
    window.BS_SECTIONS = window.BS_SECTIONS || [
        { title: 'General', start: 'Development Stage' },
        { title: 'Touch', start: 'Touch Controller' },
        { title: 'Panel', start: 'Panel' },
        { title: 'Optical', start: 'Color coordinate(x/y)' },
        { title: 'Board · Firmware', start: 'AD Board' },
        { title: 'Back Light', start: 'LED String Current' },
        { title: 'LED Light', start: 'LED Lighting' },              // 🗂 2026-12-04 사용자 요청 "[LED Light] 구분자 추가"
        { title: 'Mechanical', start: 'Black Border (L/R/Top/Bottom)' },
        { title: 'Certification', start: 'Certification' },
        { title: 'Environment', start: 'Storage temperature' },   // 🗂 2026-12-02 사용자 요청 "분리"
        { title: 'Power', start: 'Input voltage' }
    ];
    (function () {
        var norm = function (s) { return String(s || '').replace(/\s+/g, '').toUpperCase(); };
        var labOf = function (tr) {
            var t = tr.querySelector('input[data-field="type"]'), s = tr.querySelector('input[data-field="sub"]');
            return norm((s && String(s.value || '').trim()) || (t && t.value));
        };
        window._bsRenderSections = function () {
            var tb = document.getElementById('briefspec-body');
            if (!tb) return;
            Array.prototype.slice.call(tb.querySelectorAll('tr.bs-sec-row')).forEach(function (r) { r.remove(); });
            var starts = {};
            (window.BS_SECTIONS || []).forEach(function (s) { starts[norm(s.start)] = s.title; });
            var used = {};
            Array.prototype.slice.call(tb.rows).forEach(function (tr) {
                if (!tr.querySelector('input[data-field="type"]')) return;
                var title = starts[labOf(tr)];
                if (!title || used[title]) return;
                used[title] = 1;
                var cols = tr.cells.length || 5;
                var h = document.createElement('tr');
                h.className = 'mc-summary-row bs-sec-row';
                h.innerHTML = '<td colspan="' + cols + '" style="background:#fff8e6; color:#7a5210; font-weight:bold; padding:5px 10px; border:1px solid #e3e6ea; text-align:left;">['
                    + String(title).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }) + ']</td>';
                tr.parentNode.insertBefore(h, tr);
            });
            window._bsSectionVisibility();
        };
        /** 구역 안 줄이 하나도 안 보이면 그 제목 줄도 숨긴다(접기·펼치기·숨김 점 뒤에 다시 부른다) */
        window._bsSectionVisibility = function () {
            var tb = document.getElementById('briefspec-body');
            if (!tb) return;
            var heads = tb.querySelectorAll('tr.bs-sec-row');
            Array.prototype.forEach.call(heads, function (h) {
                var any = false;
                for (var r = h.nextElementSibling; r && !r.classList.contains('bs-sec-row'); r = r.nextElementSibling) {
                    if (r.style.display !== 'none') { any = true; break; }
                }
                h.style.display = any ? '' : 'none';
            });
        };
        // 접기·펼치기 뒤에도 맞춘다
        var _wrapToggle = function () {
            var orig = window.bmToggleHidden;
            if (typeof orig !== 'function' || orig._bsSecWrapped) return;
            window.bmToggleHidden = function (key) {
                var r = orig.apply(this, arguments);
                if (key === 'bs') window._bsSectionVisibility();
                return r;
            };
            window.bmToggleHidden._bsSecWrapped = true;
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _wrapToggle); else _wrapToggle();
    })();

    // ⚡ [2026-12-01 사용자 요청 "Power rating(Max) 로 바꾸고, 전압·전류를 적으면 소비전력은 계산해서"] 묶음 아래 줄
    //    (LCD Monitor·Light·Total·Touch)의 값 칸에 전압과 전류가 **둘 다** 있으면 끝에 ` = <W>W` 를 붙인다(V × A, mA 도 읽음).
    //    · 사람이 적은 글은 그대로 두고 꼬리만 단다 — 다시 고치면 옛 꼬리를 떼고 새로 계산한다(멱등).
    //    · 전압이나 전류가 하나라도 없으면 아무것도 안 한다(예전처럼 '51W' 만 적은 줄은 그대로).
    //    · 꼬리 모양이 'NNW' 라 PRODUCT SPEC 소비전력(js/76 `pwrCons`, 'NNW' 를 찾는다)도 그대로 읽는다.
    window.BS_POWER_CALC = window.BS_POWER_CALC || {
        groups: ['Power rating(Max)', 'Power estimation (Max. W)'],   // 묶음 이름(옛 이름도)
        items: ['LCD Monitor', 'Light', 'Total', 'Touch'],
        // 🔌 [2026-12-01 사용자 요청 "Input voltage 도 전압·전류로 소비전력"] 묶음 밖 한 줄짜리 — 같은 계산, Total 합에는 안 들어간다
        alone: ['Input voltage'],
        total: 'Total'   // ➕ [2026-12-01 사용자 결정 "Total 합산"] 이 줄은 나머지 줄 W 의 합 — `<W>W` (2026-12-02 'Sum =' 뺌)
    };
    (function () {
        var norm = function (s) { return String(s || '').replace(/\s+/g, '').toUpperCase(); };
        // 계산 꼬리 ` = NNW` — 끝이 아니라 **전류 바로 뒤**에 둔다: Input voltage 는 'DC 24V 2A = 48W / Molex 6P_…' 처럼
        //   '/' 뒤에 커넥터가 오고 PRODUCT SPEC(js/76 `pwrConn`)이 그 꼬리를 읽는다. 전원 줄은 전류가 끝이라 예전과 같은 모양.
        var CALC = /\s*=\s*[\d.]+\s*W(?![A-Za-z])/i;
        /** '24V / 2.0A' → { text: '24V / 2.0A = 48W', w: 48 } · 전압·전류가 다 없으면 null */
        window._bsPowerCalc = function (text) {
            var base = String(text == null ? '' : text).replace(CALC, '');
            var v = base.match(/(\d+(?:\.\d+)?)\s*V(?![A-Za-z])/i);
            var a = base.match(/(\d+(?:\.\d+)?)\s*(mA|A)(?![A-Za-z])/i);
            if (!v || !a) return null;
            var amp = parseFloat(a[1]) / (/^m/i.test(a[2]) ? 1000 : 1);
            var w = Math.round(parseFloat(v[1]) * amp * 100) / 100;
            if (!(w > 0)) return null;
            var at = a.index + a[0].length;
            return { text: base.slice(0, at) + ' = ' + w + 'W' + base.slice(at).replace(/^\s*$/, ''), w: w };
        };
        function isAlone(tr) {
            var t = tr.querySelector('input[data-field="type"]'), s = tr.querySelector('input[data-field="sub"]');
            var lab = norm((s && String(s.value || '').trim()) || (t && t.value));
            return (window.BS_POWER_CALC.alone || []).map(norm).indexOf(lab) >= 0;
        }
        // 이 줄이 Power rating 묶음 아래 줄인가 — TYPE 이 비면 바로 위의 묶음 이름을 이어받는다
        function inPowerGroup(tr) {
            var C = window.BS_POWER_CALC, sub = tr.querySelector('input[data-field="sub"]');
            if (!sub || C.items.map(norm).indexOf(norm(sub.value)) < 0) return false;
            for (var r = tr; r; r = r.previousElementSibling) {
                var t = r.querySelector('input[data-field="type"]');
                var tv = t ? String(t.value || '').trim() : '';
                if (tv) return C.groups.map(norm).indexOf(norm(tv)) >= 0;
            }
            return false;
        }
        document.addEventListener('change', function (e) {
            var inp = e.target;
            if (!inp || !inp.matches || !inp.matches('#briefspec-body input[data-field="modelA"]')) return;
            var tr = inp.closest('tr');
            if (!tr) return;
            if (isAlone(tr)) {
                var ra = window._bsPowerCalc(inp.value);
                if (ra && ra.text !== inp.value) { inp.value = ra.text; if (window._markNonGanttDirty) window._markNonGanttDirty(); }
                return;
            }
            if (!inPowerGroup(tr)) return;
            var r = window._bsPowerCalc(inp.value);
            var changed = false;
            if (r && r.text !== inp.value) { inp.value = r.text; changed = true; }
            if (fillTotal(tr)) changed = true;
            if (changed && window._markNonGanttDirty) window._markNonGanttDirty();
        });
        // ➕ Total 줄 = 같은 묶음 다른 줄의 W 합. Total 칸이 비었거나 '-' 거나 **앞서 이 기능이 쓴 값 그대로** 일 때만 쓴다
        //    (사람이 Total 에 직접 적은 값·전압·전류는 그대로 — 전압·전류면 위 계산이 그 줄만 계산한다).
        //    각 줄의 W = ` = NNW` 꼬리, 없으면 칸 안 첫 'NNW'(예전처럼 '51W' 만 적은 줄도 셈). W 가 하나도 없으면 자동 값은 비운다.
        // ✂️ [2026-12-02 사용자 요청 "SUM = 는 빼줘"] 이제 `108.75W` 만 쓴다. 그래서 '이 기능이 쓴 값' 은 글 모양으로 못 가린다
        //    (사람이 적은 '100W' 와 같은 모양) → 마지막에 쓴 값을 모델별로 적어 두고(`tabData.briefSpecPowerTotal[모델]`),
        //    칸이 그 값 그대로일 때만 다시 쓴다(js/90 `briefSpecPanelFill` 과 같은 방식). 옛 `Sum = …W` 는 자동 값으로 보고 바꾼다.
        var SUM_RE = /^\s*Sum\s*=\s*[\d.]+\s*W\s*$/i;
        var _totStore = function () {
            window.tabData = window.tabData || {};
            var td = window.tabData, u = window.mcActiveUnit || '';
            td.briefSpecPowerTotal = td.briefSpecPowerTotal || {};
            return { get: function () { return td.briefSpecPowerTotal[u]; },
                     set: function (v) { td.briefSpecPowerTotal[u] = v; } };
        };
        var _isAutoTotal = function (cur) {
            cur = String(cur == null ? '' : cur).trim();
            if (!cur || cur === '-' || SUM_RE.test(cur)) return true;
            var last = _totStore().get();
            return !!last && cur === String(last).trim();
        };
        var _sumText = function (sum) { return (Math.round(sum * 100) / 100) + 'W'; };
        window._bsRowWatts = function (text) {
            var s = String(text == null ? '' : text);
            var m = s.match(/=\s*([\d.]+)\s*W\s*$/i) || s.match(/([\d.]+)\s*W(?![A-Za-z])/i);
            var w = m ? parseFloat(m[1]) : NaN;
            return isFinite(w) ? w : null;
        };
        /**
         * 데이터(행 배열)에서 같은 계산을 한다 — 프로젝트를 열 때·모델을 바꿀 때(populateTabData 앞). 반환: 바꾼 칸 수.
         * 저장 표시는 부르는 쪽(populateTabData 앞)이 바꾼 수를 보고 한다(사용자 결정 — 계산하면 저장 표시).
         */
        window._bsPowerFillRows = function (rows) {
            if (!Array.isArray(rows)) return 0;
            var C = window.BS_POWER_CALC, items = C.items.map(norm), groups = C.groups.map(norm);
            var changed = 0, i = 0, alone = (C.alone || []).map(norm);
            rows.forEach(function (x) {
                if (!x || alone.indexOf(norm(String(x.sub || '').trim() || x.type)) < 0) return;
                var c = window._bsPowerCalc(x.modelA);
                if (c && c.text !== x.modelA) { x.modelA = c.text; changed++; }
            });
            while (i < rows.length) {
                var r = rows[i] || {};
                if (!String(r.type || '').trim() || groups.indexOf(norm(r.type)) < 0) { i++; continue; }
                // 묶음: 이 줄부터 다음 TYPE 이 나올 때까지
                var j = i + 1;
                while (j < rows.length && !String((rows[j] || {}).type || '').trim()) j++;
                var grp = rows.slice(i, j), total = null, sum = 0, any = false;
                grp.forEach(function (x) {
                    if (!x || items.indexOf(norm(x.sub)) < 0) return;
                    var c = window._bsPowerCalc(x.modelA);
                    if (c && c.text !== x.modelA) { x.modelA = c.text; changed++; }
                    if (C.total && norm(x.sub) === norm(C.total)) { total = x; return; }
                    var w = window._bsRowWatts(x.modelA);
                    if (w != null) { sum += w; any = true; }
                });
                if (total && !window._bsPowerCalc(total.modelA)) {
                    var cur = String(total.modelA || '').trim();
                    if (_isAutoTotal(cur)) {
                        var wasAuto = !!cur && cur !== '-';
                        var next = any ? _sumText(sum) : (wasAuto ? '' : (total.modelA || ''));
                        if (any) _totStore().set(next);
                        if (next !== (total.modelA || '')) { total.modelA = next; changed++; }
                    }
                }
                i = j;
            }
            return changed;
        };
        function fillTotal(anyTr) {
            var C = window.BS_POWER_CALC;
            if (!C.total) return false;
            // 묶음의 줄들을 모은다 — 머리 줄(TYPE 이 묶음 이름)부터 다음 TYPE 이 나올 때까지
            var head = anyTr;
            while (head && !String((head.querySelector('input[data-field="type"]') || {}).value || '').trim()) head = head.previousElementSibling;
            if (!head) return false;
            var rows = [head];
            for (var r = head.nextElementSibling; r; r = r.nextElementSibling) {
                var t = r.querySelector('input[data-field="type"]');
                if (!t || String(t.value || '').trim()) break;
                rows.push(r);
            }
            var totalTr = null, sum = 0, any = false;
            rows.forEach(function (tr) {
                var s = tr.querySelector('input[data-field="sub"]'), v = tr.querySelector('input[data-field="modelA"]');
                if (!s || !v) return;
                if (norm(s.value) === norm(C.total)) { totalTr = tr; return; }
                if (C.items.map(norm).indexOf(norm(s.value)) < 0) return;
                var w = window._bsRowWatts(v.value);
                if (w != null) { sum += w; any = true; }
            });
            if (!totalTr) return false;
            var ti = totalTr.querySelector('input[data-field="modelA"]');
            var cur = String(ti.value || '').trim();
            if (!_isAutoTotal(cur)) return false;   // 사람이 적은 Total 은 그대로
            var next = any ? _sumText(sum) : ((cur && cur !== '-') ? '' : cur);
            if (any) _totStore().set(next);
            if (next === ti.value) return false;
            ti.value = next;
            return true;
        }
    })();

    // 🟢 [2026-12-01 사용자 요청 "표준 항목 체크해서 녹색점 클릭할 수 있도록"] 표준 항목(참조 엑셀 `Brief SPEC` 시트
    //    28항목) 줄의 TYPE 칸 왼쪽에 녹색점을 단다 — 보탬 항목·프로젝트가 만든 줄엔 없다.
    //    점을 누르면 '접으면 숨김' 이 켜지고 꺼진다(`_bsToggleFold`). 숨김이면 점이 회색 테두리로 바뀐다.
    //    목록은 데이터(`BS_STANDARD_ITEMS`) — 참조 엑셀에서 실측(2026-12-01). 엑셀이 바뀌면 여기 한 줄.
    //    줄 이름 = TYPE2 가 있으면 TYPE2, 없으면 TYPE(보탬 항목 배치와 같은 규칙), 공백·대소문자 무시.
    //    ⚠️ 표는 다시 그려질 때마다 innerHTML 로 통째 바뀐다 → 렌더 코드를 고치지 않고 tbody 를 지켜보다 다시 칠한다.
    window.BS_STANDARD_ITEMS = [
        'Development Stage', 'Touch or Glass', 'Panel', 'Native Resolution', 'Radius / Orientation',
        'Black Border (L/R/Top/Bottom)', 'Thickness of Monitor', 'Thickness of Glass', 'Casing', 'Casing  color',
        'Mounting points', 'LED Lighting', 'AD Board', 'Video input', 'Input voltage', 'Color coordinate(x/y)',
        'Color Temperature(K)', 'Brightness(Centre. Min)', 'Datum point', 'Color Gamut', 'Contrast Ratio',
        'Uniformity(%)', 'Certification', 'Viewing Angle (typ.)',
        // Power rating(Max) 묶음(옛 이름 Power estimation (Max. W))의 네 줄 — 첫 줄만 TYPE 이 있고 나머지는 TYPE 이 빈 칸이다
        { type: 'Power rating(Max)', sub: 'LCD Monitor' },
        { type: 'Power rating(Max)', sub: 'Light' },
        { type: 'Power rating(Max)', sub: 'Total' },
        { type: 'Power rating(Max)', sub: 'Touch' }
    ];
    (function () {
        var norm = function (s) { return String(s || '').replace(/\s+/g, '').toUpperCase(); };
        var std = null;
        function stdSets() {
            if (std) return std;
            std = { label: {}, sub: {} };
            (window.BS_STANDARD_ITEMS || []).forEach(function (it) {
                if (typeof it === 'string') std.label[norm(it)] = 1;
                else std.sub[norm(it.sub)] = norm(it.type);
            });
            return std;
        }
        /** 표준 항목 줄인가 — TYPE·TYPE2 글자로 판정 */
        window._bsIsStandardRow = function (type, sub) {
            var s = stdSets(), t = norm(type), u = norm(sub);
            if (u) {
                // 묶음 아래 줄: TYPE 이 비었거나 그 묶음 이름일 때만(다른 묶음의 'Touch' 와 섞이지 않게)
                if (Object.prototype.hasOwnProperty.call(s.sub, u) && (!t || t === s.sub[u] || t === norm('Power estimation (Max. W)'))) return true;
                return !!s.label[u];
            }
            return !!s.label[t];
        };
        // 🔵 [2026-12-01 사용자 요청 "보탬 항목도 점 눌러서 숨길 수 있게"] 보탬 항목(`BS_EXTRA_ITEMS`)은 파란 점 —
        //    같은 동작(접으면 숨김), 색만 달라 표준 항목과 구분된다. 이름 규칙은 보탬 항목 배치와 같다(TYPE2∥TYPE).
        window._bsIsExtraRow = function (type, sub) {
            var lab = norm(sub) || norm(type);
            if (!lab) return false;
            var lay = window._bsLayoutRows ? window._bsLayoutRows() : [];
            return lay.concat(window.BS_EXTRA_ITEMS || []).some(function (it) { return (norm(it.sub) || norm(it.type)) === lab; });
        };

        var css = document.createElement('style');
        css.textContent = '#briefspec-body td.bs-std-td { position:relative; padding-left:16px !important; }'
            + '#briefspec-body .bs-std-dot { position:absolute; left:4px; top:50%; width:8px; height:8px; margin-top:-4px;'
            // 🎨 [2026-12-01 사용자 요청 "녹색·파란색 중 한 색으로, UI 컨셉에 맞게"] 표준·보탬 항목 = **테마색 한 가지**(`--ui-accent`,
            //    링크·정렬 표시와 같은 변수 — 팔레트를 바꾸면 같이 바뀐다), 프로젝트가 만든 줄 = 회색. 숨김 = 빈 원.
            + ' border-radius:50%; background:var(--ui-accent, #00707d); border:1px solid var(--ui-accent, #00707d); box-sizing:border-box; cursor:pointer; transition:box-shadow .12s; }'
            + '#briefspec-body .bs-std-dot:hover { box-shadow:0 0 0 3px var(--ui-accent-line, #a3d9e0); }'
            + '#briefspec-body .bs-std-dot.bs-own-dot { background:#adb5bd; border-color:#adb5bd; }'
            + '#briefspec-body .bs-std-dot.bs-own-dot:hover { box-shadow:0 0 0 3px #e9ecef; }'
            + '#briefspec-body tr[data-fold="1"] .bs-std-dot { background:#fff; border-color:var(--ui-accent, #00707d); }'
            + '#briefspec-body tr[data-fold="1"] .bs-std-dot.bs-own-dot { border-color:#adb5bd; }';
        document.head.appendChild(css);

        window._bsPaintStdDots = function () {
            var tb = document.getElementById('briefspec-body');
            if (!tb) return;
            Array.prototype.forEach.call(tb.rows, function (tr) {
                var ti = tr.querySelector('input[data-field="type"]');
                if (!ti) return;
                var si = tr.querySelector('input[data-field="sub"]');
                var td = ti.closest('td');
                var tv = ti.value, sv = si ? si.value : '';
                // ⚪ [2026-12-01 사용자 결정 "회색 점 달기"] 표준·보탬 목록에 없는 줄(프로젝트가 만든 줄)은 회색 점 — 우클릭 숨김을 뺀 뒤
                //    그 줄만 숨길 길이 없었다. 이름이 하나도 없는 줄은 점 없음.
                var kind = window._bsIsStandardRow(tv, sv) ? 'std' : (window._bsIsExtraRow(tv, sv) ? 'extra'
                    : ((String(tv || '').trim() || String(sv || '').trim()) ? 'own' : ''));
                var dot = td.querySelector('.bs-std-dot');
                if (!kind) { if (dot) dot.remove(); td.classList.remove('bs-std-td'); return; }
                td.classList.add('bs-std-td');
                if (!dot) {
                    dot = document.createElement('span');
                    dot.className = 'bs-std-dot';
                    td.insertBefore(dot, td.firstChild);
                }
                dot.classList.toggle('bs-extra-dot', kind === 'extra');
                dot.classList.toggle('bs-own-dot', kind === 'own');
                var what = kind === 'std' ? _t('표준 항목(참조 엑셀)', 'Standard item')
                    : kind === 'extra' ? _t('보탬 항목(앱이 더한 줄)', 'Added item') : _t('이 프로젝트가 만든 줄', 'Project row');
                dot.title = tr.getAttribute('data-fold') === '1'
                    ? what + _t(' — 접으면 숨김 중. 누르면 다시 보입니다', ' — hidden when collapsed. Click to show')
                    : what + _t(' — 누르면 접을 때 숨깁니다', ' — click to hide when collapsed');
            });
        };
        document.addEventListener('click', function (e) {
            var dot = e.target && e.target.closest && e.target.closest('#briefspec-body .bs-std-dot');
            if (!dot) return;
            e.preventDefault(); e.stopPropagation();
            var tr = dot.closest('tr');
            if (tr && window._bsToggleFold) window._bsToggleFold(tr);
        }, true);
        // 💬 [2026-12-02 사용자 요청 "긴 글자는 말풍선"] 칸보다 긴 글(값·NOTE·이름)은 마우스를 올리면 전체 글
        //    (title — 앱 공용 말풍선 #app-tip 이 그린다). 칸 안에 다 보이는 글엔 안 단다.
        window._bsLongTips = function (only) {
            var tb = document.getElementById('briefspec-body');
            if (!tb) return;
            var list = only ? [only] : tb.querySelectorAll('input[data-field]');
            Array.prototype.forEach.call(list, function (inp) {
                var v = String(inp.value || '');
                var over = v && inp.scrollWidth > inp.clientWidth + 1;
                if (over) { if (inp.title !== v) inp.title = v; }
                else if (inp.hasAttribute('data-bs-tip') || inp.title === v) inp.removeAttribute('title');
                if (over) inp.setAttribute('data-bs-tip', '1'); else inp.removeAttribute('data-bs-tip');
            });
        };
        document.addEventListener('mouseover', function (e) {
            var inp = e.target && e.target.closest && e.target.closest('#briefspec-body input[data-field]');
            if (inp) window._bsLongTips(inp);   // 폭은 그때그때 다르다(창 크기·접기) — 올릴 때 잰다
        }, true);
        // TYPE·TYPE2 를 고치면 점도 따라간다
        document.addEventListener('input', function (e) {
            if (e.target && e.target.closest && e.target.closest('#briefspec-body')
                && /^(type|sub)$/.test(e.target.getAttribute('data-field') || '')) window._bsPaintStdDots();
        });
        function watch() {
            var tb = document.getElementById('briefspec-body');
            if (!tb) return;
            new MutationObserver(function (muts) {
                // 점을 다는 것 자체도 변화라 무한히 돌지 않게 — 줄이 바뀐 때만
                if (muts.some(function (m) { return m.target === tb; })) window._bsPaintStdDots();
            }).observe(tb, { childList: true });
            window._bsPaintStdDots();
        }
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
        else watch();
    })();
})();
