// [분리됨] 원본: js/22-tabs-summary-mctable.js 의 4857~6049행 (리팩터링: 파일당 토큰 절약 · 협업용 분리)
// 섹션: 탭 · 서머리 · M.C테이블 렌더링 4/4
window._epBuildExtractPrompt = function(type, rawText) {
    const cfg = window.ELEC_PART_TYPES[type];
    const fields = window._epFlatFields(type);
    const keyListText = fields.map(function(f) {
        return '- "' + f[0] + '"' + (f[2] === 'enum' ? ' (값은 ' + f[3].join('/') + ' 중 하나를 우선 쓰고, 둘 다 아니면 문서에 표현된 실제 값을 그대로)' : '');
    }).join('\n');
    // 💡 [2026-08-28 신규] "Output Channels(채널 수)를 못 가져오는 경우가 많다"는 지적 — 실측해보니
    //    실제 승인원/SPEC 문서에는 "Output Channels: 4"처럼 라벨을 달고 나오는 경우가 없고, 대신
    //    ① 승인원 표지의 "Sub-Description"란에 다른 값들과 콤마로 묶여 "0.48A,4CH,ADM"처럼 압축
    //    표기되거나, ② 그마저 없으면 "Suitable Load"의 스트링 수(예: "4strings x 1bar"의 4)로만
    //    간접적으로 드러난다(이 보드류는 통상 1 string = 1 channel). 이 두 단서를 명시적으로 알려주지
    //    않으면 AI가 "Output Channels"라는 문구 자체를 찾다가 못 찾고 빈칸으로 남겼다.
    const hasOutputChannels = fields.some(function(f) { return f[0] === 'Output Channels'; });
    const outputChannelsRule = hasOutputChannels
        ? '\n8. "Output Channels"(채널 수)는 문서에 그 문구 그대로 나오는 경우가 드뭅니다. 아래 순서로 값을 찾으세요:\n   ① "Sub-Description"/"Item Description" 등에 다른 값과 콤마로 묶여 나오는 "N CH"/"NCH" 표기(예: "0.48A,4CH,ADM"의 "4CH") → 숫자만 취해 "4"로 답하세요.\n   ② ①이 없으면 "Suitable Load"에 적힌 스트링(string) 개수(예: "4strings x 1bar"의 "4")를 채널 수로 간주하세요(이 보드류는 보통 1 string = 1 channel).\n   ③ 위 두 방법으로도 근거를 못 찾으면 "-"로 답하세요(지어내지 마세요).'
        : '';
    // 🇨🇳 [2026-11-17 사용자 요청] TSP/GLASS는 중국 협력사 승인원(承认书)이 대부분이라 라벨이
    //    중국어다 — 매칭표(js/22d SPEC_LABEL_GLOSSARY_ZH)에서 지금 종류의 필드에 해당하는
    //    것만 골라 알려준다(종류마다 다른 필드를 쓰므로 없는 필드 라벨을 주면 오히려 헷갈린다).
    const zhGlossary = window.SPEC_LABEL_GLOSSARY_ZH || {};
    const zhLines = fields.map(function(f) {
        const zh = zhGlossary[f[0]];
        return (zh && zh.length) ? `   - "${f[0]}" ↔ ${zh.join(' / ')}` : null;
    }).filter(Boolean);
    const chineseRule = zhLines.length
        ? `\n9. 원문이 중국어(承认书 등)로 작성되어 있을 수 있습니다. 아래 중국어 라벨이 보이면 같은 뜻의 영문 스펙 항목으로 보고 값을 채우세요(라벨만 중국어일 뿐 값은 원문 표기 그대로 유지):\n${zhLines.join('\n')}`
        : '';
    return `당신은 디스플레이용 ${cfg.domain}(${cfg.label}) 데이터시트 분석 전문가입니다.
아래 [원문 텍스트]는 ${cfg.label} 스펙 문서(승인원, Specification 등)에서 사용자가 복사했거나 PDF에서 추출한 내용입니다.
여기서 스펙 정보를 추출해서, 아래 형식의 JSON 객체 하나로만 답하세요(다른 설명이나 마크다운 코드블럭 없이 JSON 객체 하나만).

최상위 키:
1. 스펙 항목들(키 이름을 한 글자도 다르지 않게 정확히 그대로 사용):
${keyListText}
2. "Connectors": 입력/출력 커넥터별 핀맵 배열. 각 원소는 다음 형태:
   { "name": "J1", "role": "INPUT 또는 OUTPUT 등", "model": "커넥터 모델명(예: 12505WR-12A)", "pins": [ { "no": "핀번호(예: 1,2,3)", "symbol": "핀 심볼(예: VIN)", "desc": "설명" }, ... ] }
   "role"은 문서에 적힌 표기를 있는 그대로 쓰세요 — OUTPUT이 여러 개라 문서가 "OUTPUT 1"/"OUTPUT 2"처럼 번호를 붙여 구분해뒀다면(예: "6.2 OUTPUT 1: ...(J2)", "6.3 OUTPUT 2: ...(J5)") 그 번호까지 그대로 유지하세요(예: "OUTPUT 1", "OUTPUT 2") — 커넥터 이름(J2 vs J5)이 달라도 "OUTPUT"으로 뭉뚱그리면 문서가 구분해둔 정보가 사라집니다. 문서에 번호가 없으면 번호 없이 "INPUT"/"OUTPUT"만 쓰세요.
   문서에 커넥터/핀 테이블이 없으면 빈 배열 []로 답하세요.

규칙:
1. 텍스트 안에서 찾을 수 없는 스펙 항목은 반드시 정확히 "-" 하나로 채우세요. 추측하거나 지어내지 마세요.
2. 값은 원문 표기(단위 포함)를 최대한 그대로 유지하세요.
3. "Input Voltage (Min/Typ/Max)"처럼 Min/Typ/Max가 나뉜 항목은 "10.8V / 12~24V / 26.4V" 형식처럼 " / "로 이어붙여 하나의 값으로 답하세요. 값이 없는 자리는 "-"로 채우세요(예: "10.8V / - / 26.4V").
4. "Brand"는 문서에 제조사명이 명시되어 있으면 그대로 쓰고, 없으면 "-"로 답하세요(내부 제작 문서라면 회사명이 곧 Brand입니다).
5. "Item Code"는 사내 관리번호(예: 301782)처럼 숫자/코드 형태의 고유 식별자, "Part Name"은 제품/모델 명칭(예: KCB-02508B-60, GH765A(A1))입니다 — 문서에 원래 하나로만 표기되어 있어도 이 두 성격에 맞게 나눠서 채우세요.
6. 위에 나열된 스펙 키 이름을 한 글자도 다르지 않게 정확히 그대로 사용하세요. "Connectors"의 하위 키(name/role/model/pins/no/symbol/desc)도 정확히 그대로 사용하세요.
7. 한 항목에 값이 여러 줄/여러 개로 나열된 경우(예: "Suitable Load"가 "8strings x 2bars"와 "4strings x 4bars"처럼 서로 다른 두 가지 구성으로 표기된 경우) — 절대 하나만 골라서 답하거나 빈칸("-")으로 남기지 말고, 발견한 값 전부를 세미콜론과 공백("; ")으로 이어붙여 하나의 문자열로 답하세요(예: "8strings x 2bars; 4strings x 4bars"). 이 규칙은 위 3번(Min/Typ/Max 전용 " / " 구분자)과는 별개이며, Min/Typ/Max처럼 정해진 자리가 없는 임의 개수의 나열형 값에 적용합니다.${outputChannelsRule}${chineseRule}

[원문 텍스트]
${(rawText || '').substring(0, window._EP_EXTRACT_TEXT_LIMIT)}`;
};
window._epParseAiJson = function(text) {
    if (!text) return null;
    let s = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const start = s.indexOf('{'); const end = s.lastIndexOf('}');
    if (start === -1 || end === -1) return null;
    try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { return null; }
};

// ─── 탭 렌더링 ───
window._epExpanded = {}; // type별 부가스펙 펼침 상태
window._epLibCache = {}; // type별 라이브러리 캐시
window._epRenderedEntries = {}; // type별로 마지막에 그려진 entries — 사진 순환 클릭 시 재조회 없이 참조
window.renderElecCompareTab = async function(type) {
    const _en = window._currentLang === 'en';
    const cfg = window.ELEC_PART_TYPES[type];
    const theadEl = document.getElementById('ep-' + type + '-thead');
    const tbodyEl = document.getElementById('ep-' + type + '-tbody');
    if (!theadEl || !tbodyEl || !cfg || !cfg.schema) return;

    window.tabData = window.tabData || {};
    window.tabData.elecCompare = window.tabData.elecCompare || {};
    window.tabData.elecCompare[type] = window.tabData.elecCompare[type] || { selectedModels: [], notes: {} };
    const ec = window.tabData.elecCompare[type];
    ec.notes = ec.notes || {};

    theadEl.innerHTML = `<tr><th colspan="99" style="padding:16px; text-align:center; color:#999; background:#fff;">${_en ? 'Loading…' : '불러오는 중...'}</th></tr>`;
    tbodyEl.innerHTML = '';
    const lib = await window.loadElecPartLibrary(type);
    // 🆕 [2026-10-20] 주요자재 ↔ 라이브러리 대조는 **그릴 때마다** 계산한다.
    //    공유 라이브러리(ElecPartLib_*_Shared.json)에는 아무것도 쓰지 않는다 — 모델 꼬리표는
    //    이 프로젝트에서만 의미가 있기 때문이다. 실패해도 비교표 자체는 그려야 하므로 조용히 통과.
    let projParts = { byLib: {}, order: [], unresolved: [] };
    try { if (window._epProjectModelParts) projParts = await window._epProjectModelParts(type); } catch (e) { /* 대조 실패해도 표는 그린다 */ }

    const selected = ec.selectedModels.slice(0, 10);
    const slotCount = Math.max(2, selected.length); // 💡 기본 최소 2개 비교 슬롯을 항상 보여줌
    const entries = selected.map(function(m) { return window.findElecPartInLibrary(lib, m); });
    const totalCols = 1 + slotCount + 1; // 라벨 + 슬롯들 + Note

    // 📜 [2026-11-16] PANEL(js/22d)과 같은 "NAS 사양서 링크" — AD BD/CONV/TOUCH CTRL 등
    //    이 공용 엔진을 쓰는 모든 구분에 한 번에 적용된다. 폴더는 ELEC_CATEGORY_META에서
    //    읽은 구분별 NAS 폴더(window._elecNasFolder(type)) — PANEL_FOLDER 를 하드코딩하지 않는다.
    //    검색 열쇠는 Item Code(모델키 "코드_파트명"의 앞부분)만 쓴다 — 파일명이 코드 기준이라서다.
    const nasFolder = window._elecNasFolder ? window._elecNasFolder(type) : null;
    let nasSpec = {};
    if (window._dsFindPanelSpecs && nasFolder && selected.length) {
        try { nasSpec = await window._dsFindPanelSpecs(selected.map(function(m) { return String(m || '').split('_')[0]; }), nasFolder); } catch (e) { nasSpec = {}; }
    }

    let headHtml = '<tr>';
    // 📥 주요자재에서 한 번에 가져오기 — 아직 비교표에 없는 개수를 같이 보여준다.
    const _impN = projParts.order.filter(function(m) { return selected.indexOf(m) === -1; }).length;
    const _impBtn = (projParts.order.length || projParts.unresolved.length)
        ? `<div style="margin-top:3px;"><button onclick="window.elecCompareAddFromMaterials(${escapeHtml(JSON.stringify(type))})" title="${_en ? 'Add parts registered in Summary materials (all models)' : 'Summary 주요자재에 등록된 이 타입 부품을 모델별로 모두 가져옵니다'}" onmouseover="this.style.background='#d8eef0';" onmouseout="this.style.background='#e8f6f7';" style="background:#e8f6f7; border:1px solid #a3d9e0; border-radius:4px; color:#00707d; font-size:10.5px; font-weight:bold; cursor:pointer; padding:1px 6px; line-height:1.6;">📥 ${_en ? 'From materials' : '주요자재에서'}${_impN ? ' (' + _impN + ')' : ''}</button></div>`
        : '';
    headHtml += `<th style="min-width:140px;">Comparison table${_impBtn}</th>`;
    for (let i = 0; i < slotCount; i++) {
        const m = selected[i];
        if (m) {
            const has = !!entries[i];
            const entry = entries[i];
            const displayName = entry ? (window._epPartNameOf(entry.specs) || m) : m;
            // 💡 [2026-08-27] Item Code(6자리 숫자)는 표 아래 Basic Information 행에 이미 나오므로
            //    헤더에 중복 표시할 필요 없음 — 요청에 따라 헤더에서는 뺌.
            // 📜 [2026-11-16] NAS 사양서 링크 — 코드가 걸리면 📜N 배지, 없으면 아무것도 안 붙인다
            //    (PANEL처럼 panelook.com 같은 외부 검색 폴백은 없다 — AD BD류는 외부 검색처가 없다).
            const _itemCode = String(m || '').split('_')[0];
            const _nasCnt = (nasSpec._counts && nasSpec._counts[_itemCode]) || 0;
            const specBadge = _nasCnt > 0
                ? ` <a href="javascript:void(0)" onclick="window._epOpenNasSpec(${escapeHtml(JSON.stringify(type))}, ${escapeHtml(JSON.stringify(m))})" title="${_en ? `NAS spec files: ${_nasCnt}` : `NAS 사양서 ${_nasCnt}개 — 골라서 열기`}" style="font-size:9.5px; color:#1f7a3d; font-weight:bold; text-decoration:underline;">📜${_nasCnt}</a>`
                : '';
            headHtml += `<th style="min-width:130px; padding-left:6px; padding-right:6px; padding-top:4px !important; padding-bottom:4px !important;">
                <div style="display:flex; gap:2px 4px; justify-content:center; align-items:center; flex-wrap:wrap;">
                    <span style="color:#2c5f8a; font-weight:bold; word-break:break-all;">${escapeHtml(displayName)}</span>${specBadge}
                    ${(projParts.byLib[m] || []).map(function(b) {
                            // 같은 부품을 여러 모델이 쓰면 열을 늘리지 않고 배지만 여러 개 붙는다.
                            return `<span data-ep-unit title="${escapeHtml(b.title)}" style="font-size:9.5px; font-weight:bold; color:#00707d; background:#e8f6f7; border:1px solid #a3d9e0; border-radius:8px; padding:0 5px; line-height:1.55; white-space:nowrap;">${escapeHtml(b.label)}</span>`;
                        }).join('')}
                </div>
                <div style="margin-top:2px; display:flex; gap:4px; justify-content:center; align-items:center; flex-wrap:wrap;">
                    ${has ? `<button data-ep-edit="${escapeHtml(type)}|${escapeHtml(m)}" title="${_en ? 'Edit spec' : '스펙 수정'}" onmouseover="this.style.background='#f4d9b3'; this.style.borderColor='#dba354';" onmouseout="this.style.background='#fbead9'; this.style.borderColor='#edbf85';" style="background:#fbead9; border:1px solid #edbf85; border-radius:3px; color:#a85d0a; font-size:10px; cursor:pointer; padding:0 3px; line-height:1.6; transition:background .15s, border-color .15s;">✏️</button>` : ''}
                    <button data-ep-reextract="${escapeHtml(type)}|${escapeHtml(m)}" title="${_en ? 'Re-extract / refresh' : '다시 추출/갱신'}" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="background:#e8f4fd; border:1px solid #a5c8f0; border-radius:3px; color:#1a4f7a; font-size:10px; cursor:pointer; padding:0 3px; line-height:1.6; transition:background .15s, border-color .15s;">🔄</button>
                    <button data-ep-remove="${escapeHtml(type)}|${escapeHtml(m)}" title="${_en ? 'Remove from this comparison' : '이 프로젝트에서 제거'}" onmouseover="this.style.background='#f5c2bd'; this.style.borderColor='#e08f87';" onmouseout="this.style.background='#fbe4e2'; this.style.borderColor='#eeb0ac';" style="background:#fbe4e2; border:1px solid #eeb0ac; border-radius:3px; color:#b1432f; font-size:10px; cursor:pointer; padding:0 3px; line-height:1.6; transition:background .15s, border-color .15s;">🗑️</button>
                    ${!has ? `<span style="font-size:9.5px; color:#e67e22; font-weight:bold; white-space:nowrap;">⚠ ${_en ? 'Not extracted' : '미추출'}</span>` : ''}
                </div>
            </th>`;
        } else {
            headHtml += `<th class="ep-slot-empty" style="min-width:120px; cursor:pointer;" onclick="window.elecCompareOpenAddModal(${escapeHtml(JSON.stringify(type))})" title="${_en ? 'Click to add' : '클릭해서 추가'}">
                ${_en ? '+ Add' : '+ 추가'}
            </th>`;
        }
    }
    headHtml += `<th style="min-width:130px;">Note</th>`;
    headHtml += '</tr>';
    theadEl.innerHTML = headHtml;

    let html = '';
    cfg.schema.forEach(function(sec) {
        html += `<tr class="ep-section-row"><td colspan="${totalCols}" style="background:#fff8e6; color:#7a5210; font-weight:bold; padding:5px 10px; border:1px solid #e3e6ea;">[${escapeHtml(sec.section)}]</td></tr>`;
        sec.fields.forEach(function(f) {
            const label = f[0], priority = f[1];
            const rowStyle = priority === 2 ? ('display:' + (window._epExpanded[type] ? 'table-row' : 'none') + ';') : '';
            html += `<tr class="${priority === 2 ? 'ep-p2-row' : ''}" style="${rowStyle}">`;
            html += `<td style="border:1px solid #e9ecef; padding:3px 6px; font-size:12px; color:#555; white-space:nowrap;">${escapeHtml(label)}</td>`;
            for (let i = 0; i < slotCount; i++) {
                const entry = entries[i];
                const v = entry && entry.specs && entry.specs[label] != null && entry.specs[label] !== '' ? entry.specs[label] : '-';
                html += `<td${selected[i] && entry ? window._spCellAttr(type, selected[i], label) : ''} style="border:1px solid #e9ecef; padding:3px 6px; font-size:12px;">${selected[i] ? escapeHtml(String(v)) : ''}</td>`;
            }
            const noteVal = ec.notes[label] || '';
            html += `<td style="border:1px solid #e9ecef; padding:2px 4px; font-size:12px;"><input type="text" value="${escapeHtml(noteVal)}" onchange="window.elecCompareSetNote(${escapeHtml(JSON.stringify(type))}, ${escapeHtml(JSON.stringify(label))}, this.value)" style="width:100%; box-sizing:border-box; border:none; font-size:11.5px; padding:2px 4px; background:transparent; text-align:center;"></td>`;
            html += '</tr>';
        });
        // 💡 Interface 섹션에만 "핀맵 보기" 요약 행을 하나 추가 — 스키마 필드는 아니지만, AI 추출 시
        //    함께 저장해둔 entry.connectors(J1/J2/J3 등 전체 핀아웃)를 여기서만 볼 수 있게 한다.
        if (sec.section === 'Interface') {
            html += `<tr><td style="border:1px solid #e9ecef; padding:3px 6px; font-size:12px; color:#555; white-space:nowrap;">Pin map</td>`;
            for (let i = 0; i < slotCount; i++) {
                const entry = entries[i];
                const hasConn = entry && Array.isArray(entry.connectors) && entry.connectors.length;
                html += `<td style="border:1px solid #e9ecef; padding:3px 6px; font-size:12px;">`;
                if (selected[i]) {
                    html += hasConn
                        ? `<button data-ep-pinmap="${escapeHtml(type)}|${escapeHtml(selected[i])}" class="ep-theme-hover-btn" style="background:#e8f4fd; border:1px solid #a5c8f0; border-radius:4px; color:#1a4f7a; font-size:10.5px; cursor:pointer; padding:2px 8px; transition:background .15s, border-color .15s;">🔌 ${_en ? 'View' : '보기'}</button>`
                        : `<span style="color:#bbb;">-</span>`;
                }
                html += `</td>`;
            }
            html += `<td style="border:1px solid #e9ecef;"></td></tr>`;
        }
    });
    // 💡 [2026-08-26 신규] 사진(최대 2장) — 도표 맨 하단에 한 행으로. 한 번에 1장만 보여주고
    //    클릭하면 바로 크게 보기(라이트박스) — 여러 장이면 라이트박스 자체의 ‹/›·방향키로 넘긴다
    //    (2026-11-17, 더블클릭 요구 제거 — 한 번 클릭이면 충분).
    html += `<tr class="ep-section-row"><td colspan="${totalCols}" style="background:#fff8e6; color:#7a5210; font-weight:bold; padding:5px 10px; border:1px solid #e3e6ea;">[Picture]</td></tr>`;
    html += `<tr><td style="border:1px solid #e9ecef; padding:3px 6px; font-size:12px; color:#555; white-space:nowrap;">Picture</td>`;
    for (let i = 0; i < slotCount; i++) {
        const entry = entries[i];
        const images = (entry && Array.isArray(entry.images)) ? entry.images : [];
        html += `<td style="border:1px solid #e9ecef; padding:4px 6px;">`;
        if (selected[i] && images.length) {
            html += `<img id="ep-img-thumb-${escapeHtml(type)}-${i}" src="${images[0].data}" data-idx="0"
                    onclick="window.showElecPhotoLightbox(${escapeHtml(JSON.stringify(type))}, ${i})"
                    title="${_en ? 'Click to zoom in' : '클릭하면 크게 보기'}"
                    style="max-width:120px; max-height:88px; cursor:pointer; border:1px solid #ced4da; border-radius:4px; object-fit:cover;">`;
            if (images.length > 1) html += `<div id="ep-img-counter-${escapeHtml(type)}-${i}" style="font-size:9.5px; color:#999; margin-top:2px;">1/${images.length}</div>`;
        } else if (selected[i] && !(entry && (entry.files || []).length)) {
            html += `<span style="color:#bbb;">-</span>`;
        }
        // 📎 [2026-12-11] 그림이 아닌 파일 — 이름 링크(누르면 새 탭)
        if (selected[i] && entry && (entry.files || []).length) {
            html += entry.files.map(function (f) {
                const kind = window._epPreviewKind(f);
                // 👁 [2026-12-23 사용자 요청] 이름에 마우스를 올리면 미리보기(js/67) — 볼 수 없는 형식은 예전처럼 이름 말풍선
                const peek = (window._pmPeekAttr && window._pmPeekAttr({ folder: f.nasFolder, name: f.nasName, orig: f.name, type: f.type, size: f.size }))
                    || ` title="${escapeHtml(f.name || f.nasName || '')}"`;
                const thumb = kind ? `<img data-ep-pdf="${escapeHtml(f.data || '')}" data-ep-kind="${kind}" data-ep-title="${escapeHtml(f.name || f.nasName || '')}" title="${_en ? 'Click to zoom in' : '클릭하면 크게 보기'}" style="display:none; max-width:120px; max-height:88px; border:1px solid #ced4da; border-radius:4px; margin-top:4px; background:#fff; cursor:zoom-in;">` : '';
                return thumb + `<div style="font-size:11px; margin-top:2px; max-width:180px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><a href="${escapeHtml(f.data || '')}" target="_blank"${peek}>📄 ${escapeHtml(f.name || f.nasName || '')}</a>${window._pcbvLinkHtml ? window._pcbvLinkHtml(type, i, f) : ''}</div>`;
            }).join('');
        }
        html += `</td>`;
    }
    html += `<td style="border:1px solid #e9ecef;"></td></tr>`;
    tbodyEl.innerHTML = html;
    window._epFillPdfThumbs(tbodyEl);
    window._epRenderedEntries[type] = entries; // showElecPhotoLightbox가 재조회 없이 바로 참조하도록 캐시
    window._epApplyZebra(type);
    if (window._elecBomType === type && window._elecBomRenderParts) window._elecBomRenderParts();   // 부품을 더하고 빼면 BOM 창의 부품 칩도

    const toggleBtn = document.getElementById('ep-' + type + '-toggle-btn');
    if (toggleBtn) toggleBtn.textContent = window._epExpanded[type] ? (_en ? '🔼 Collapse' : '🔼 접기') : (_en ? '🔽 Expand' : '🔽 펼치기');
};

window.elecCompareSetNote = function(type, label, value) {
    window.tabData = window.tabData || {};
    window.tabData.elecCompare = window.tabData.elecCompare || {};
    window.tabData.elecCompare[type] = window.tabData.elecCompare[type] || { selectedModels: [], notes: {} };
    const ec = window.tabData.elecCompare[type];
    ec.notes = ec.notes || {};
    const oldVal = ec.notes[label] || '';
    ec.notes[label] = value;
    window.epLogChange(type, label, 'Note', oldVal, value);
};

window.elecCompareToggleExpand = function(type) {
    window._epExpanded[type] = !window._epExpanded[type];
    document.querySelectorAll('#ep-' + type + '-table .ep-p2-row').forEach(function(tr) { tr.style.display = window._epExpanded[type] ? 'table-row' : 'none'; });
    const toggleBtn = document.getElementById('ep-' + type + '-toggle-btn');
    const _en = window._currentLang === 'en';
    if (toggleBtn) toggleBtn.textContent = window._epExpanded[type] ? (_en ? '🔼 Collapse' : '🔼 접기') : (_en ? '🔽 Expand' : '🔽 펼치기');
    window._epApplyZebra(type);
};

window._epApplyZebra = function(type) {
    const rows = document.querySelectorAll('#ep-' + type + '-table tbody tr:not(.ep-section-row)');
    let i = 0;
    rows.forEach(function(tr) {
        tr.classList.remove('mc-zebra-a', 'mc-zebra-b');
        if (tr.style.display === 'none') return;
        tr.classList.add(i % 2 === 0 ? 'mc-zebra-a' : 'mc-zebra-b');
        i++;
    });
};

// ─── 📷 사진 크게 보기(라이트박스) — 여러 장이면 좌우로 이동 가능. Elec Parts 표뿐 아니라 Summary
//    제품사진에서도 그대로 재사용할 수 있게, "이미지 배열 하나 크게 보여주기"라는 범용 코어(_openImageLightbox)와
//    호출부(사진 위치를 어디서 가져오는지)를 분리했다. 모달 자체는 다른 Elec Parts 모달과 동일한 기본
//    패턴을 따른다: 드래그 가능한 헤더, ✕/바깥 클릭으로 닫기, bringModalToFront로 항상 맨 위에 오게.
window._epLightboxState = null; // { images: [...], idx, onSync? } — onSync(idx)는 작은 썸네일 등 호출부 UI 동기화용(선택)
window._openImageLightbox = function(images, startIdx, title, onSync) {
    if (!images || !images.length) return;
    window._epLightboxState = {
        images: images,
        idx: ((startIdx % images.length) + images.length) % images.length,
        onSync: onSync || null
    };

    let modal = document.getElementById('ep-lightbox-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'ep-lightbox-modal';
        modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9500; pointer-events:none; background:none;';
        modal.innerHTML = `
        <div id="ep-lightbox-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:min(1200px, 96vw); height:min(880px, 92vh); max-width:96vw; max-height:96vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:320px; min-height:280px;">
            <div id="ep-lightbox-drag" style="padding:13px 18px; border-bottom:1px solid #ffe08a; font-weight:bold; font-size:14px; background:#fff8e6; color:#7a5210; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab;">
                <span id="ep-lightbox-title">📷 Picture</span>
                <button onclick="document.getElementById('ep-lightbox-modal').style.display='none'" title="닫기" data-i18n-title="close" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; display:flex; align-items:center; justify-content:center; transition:0.15s;">✕</button>
            </div>
            <div style="position:relative; flex:1; display:flex; align-items:center; justify-content:center; padding:16px; overflow:auto; background:#fff; min-height:0;">
                <button id="ep-lightbox-prev" onclick="window._epLightboxNav(-1)" title="Previous" style="position:absolute; left:10px; top:50%; transform:translateY(-50%); background:rgba(255,255,255,0.85); border:1px solid #ddd; border-radius:50%; width:34px; height:34px; font-size:18px; cursor:pointer; display:flex; align-items:center; justify-content:center;">‹</button>
                <img id="ep-lightbox-img" title="누르면 닫힙니다" onclick="document.getElementById('ep-lightbox-modal').style.display='none'" style="cursor:zoom-out; width:100%; height:100%; max-width:100%; max-height:100%; object-fit:contain;">
                <button id="ep-lightbox-next" onclick="window._epLightboxNav(1)" title="Next" style="position:absolute; right:10px; top:50%; transform:translateY(-50%); background:rgba(255,255,255,0.85); border:1px solid #ddd; border-radius:50%; width:34px; height:34px; font-size:18px; cursor:pointer; display:flex; align-items:center; justify-content:center;">›</button>
            </div>
            <div id="ep-lightbox-counter" style="text-align:center; padding:8px; font-size:12px; color:#666; flex-shrink:0;"></div>
        </div>`;
        document.body.appendChild(modal);
        window._makeDraggable('ep-lightbox-box', 'ep-lightbox-drag');
        window._bindClickToFront('ep-lightbox-modal');
        modal.onclick = function() { modal.style.display = 'none'; };
        // 열려있는 동안엔 좌우 화살표 키/Esc로도 넘기고 닫을 수 있게
        document.addEventListener('keydown', function(e) {
            if (!window._epLightboxState) return;
            const m = document.getElementById('ep-lightbox-modal');
            if (!m || m.style.display === 'none') return;
            if (e.key === 'ArrowLeft') window._epLightboxNav(-1);
            else if (e.key === 'ArrowRight') window._epLightboxNav(1);
            else if (e.key === 'Escape') m.style.display = 'none';
        });
    }
    modal.style.display = 'block';
    window.bringModalToFront('ep-lightbox-modal');
    const titleEl = document.getElementById('ep-lightbox-title');
    if (titleEl) titleEl.textContent = '📷 ' + (title || '');
    window._epRenderLightbox();
};

// 💡 라이트박스 이미지/카운터/이전·다음 버튼을 현재 idx에 맞춰 갱신하고, onSync가 있으면 호출부(작은
//    썸네일 등)도 같은 위치로 동기화한다 — 그래야 라이트박스를 닫고 다시 열었을 때 이어서 보여줄 수 있다.
window._epRenderLightbox = function() {
    const st = window._epLightboxState;
    if (!st) return;
    const images = st.images || [];
    if (!images.length) return;
    const idx = ((st.idx % images.length) + images.length) % images.length;
    st.idx = idx;
    const imgEl = document.getElementById('ep-lightbox-img');
    if (imgEl) imgEl.src = images[idx].data;
    const multi = images.length > 1;
    const counterEl = document.getElementById('ep-lightbox-counter');
    if (counterEl) counterEl.textContent = multi ? (idx + 1) + ' / ' + images.length : '';
    const prevBtn = document.getElementById('ep-lightbox-prev');
    const nextBtn = document.getElementById('ep-lightbox-next');
    if (prevBtn) prevBtn.style.display = multi ? 'flex' : 'none';
    if (nextBtn) nextBtn.style.display = multi ? 'flex' : 'none';
    if (st.onSync) st.onSync(idx);
};
window._epLightboxNav = function(dir) {
    if (!window._epLightboxState) return;
    window._epLightboxState.idx += dir;
    window._epRenderLightbox();
};

// 💡 Elec Parts 표의 작은 사진 썸네일 전용 진입점 — 라이트박스에서 넘긴 위치를 작은 썸네일에도
//    그대로 동기화해서, 닫고 표에서 다시 클릭했을 때도 이어서 순환되게 한다.
window.showElecPhotoLightbox = function(type, i) {
    const entries = window._epRenderedEntries[type];
    const entry = entries && entries[i];
    const images = entry && Array.isArray(entry.images) ? entry.images : [];
    if (!images.length) return;
    const thumbEl = document.getElementById('ep-img-thumb-' + type + '-' + i);
    const startIdx = thumbEl ? parseInt(thumbEl.dataset.idx || '0', 10) : 0;
    const title = window._epPartNameOf(entry.specs) || entry.model || '';
    window._openImageLightbox(images, startIdx, title, function(idx) {
        if (!thumbEl) return;
        thumbEl.dataset.idx = idx;
        thumbEl.src = images[idx].data;
        const thumbCounter = document.getElementById('ep-img-counter-' + type + '-' + i);
        if (thumbCounter) thumbCounter.textContent = (idx + 1) + '/' + images.length;
    });
};

window.elecCompareRemove = function(type, model) {
    if (!window.tabData || !window.tabData.elecCompare || !window.tabData.elecCompare[type]) return;
    window.tabData.elecCompare[type].selectedModels = window.tabData.elecCompare[type].selectedModels.filter(function(m) { return m !== model; });
    window.epLogChange(type, model, window._currentLang === 'en' ? 'Comparison table' : '비교표', window._currentLang === 'en' ? 'Included' : '포함', window._currentLang === 'en' ? 'Removed' : '제거');
    window.renderElecCompareTab(type);
};

// 🆕 [2026-10-20] Summary '주요자재'에 등록된 이 타입 부품을 **모델별로** 모은다.
//
// 왜 — 주요자재는 모델(#1/#2/#3…)마다 따로 있어서 같은 구분(AD BOARD 등)의 부품이 여러 개가
// 된다. 그걸 비교표에 한 번에 올리고, 각 열이 어느 모델 것인지 보이게 하려고 쓴다.
//
// ⚠️⚠️ **모델 라벨을 라이브러리에 저장하지 말 것.** Elec Parts 라이브러리는
//   `ElecPartLib_*_Shared.json` — **팀 공유** 파일이다. 내 프로젝트의 "모델 #2" 같은 꼬리표를
//   거기 적으면 남의 프로젝트에서 의미 없는 값이 남는다. 그래서 이 함수는 **그릴 때마다
//   계산**만 하고 아무것도 저장하지 않는다.
//
// ⚠️ 같은 부품을 여러 모델이 쓰면 **열을 늘리지 않고** 배지만 여러 개 붙인다(byLib에 라벨 누적).
//
// 반환: { byLib: { <라이브러리 model키>: [{label,title}…] }, order: [model키…], unresolved: [{label,q}…] }
window._epProjectModelParts = async function(type) {
    const out = { byLib: {}, order: [], unresolved: [] };
    const catMap = window.ELEC_CATEGORY_TO_VIEW || {};
    // 카테고리명을 여기 박지 않는다 — js/23의 매핑을 거꾸로 쓴다(뷰가 늘면 거기만 고치면 됨).
    const cats = Object.keys(catMap).filter(function(c) { return catMap[c] === type; });
    if (!cats.length || !window.loadElecPartLibrary || !window.findElecPartInLibrary) return out;

    let lib;
    try { lib = await window.loadElecPartLibrary(type); } catch (e) { return out; }
    const _en = window._currentLang === 'en';
    const models = (window.tabData && window.tabData.projectModels) || [];

    models.forEach(function(m, i) {
        // 화면 값이 가장 최신(저장 전 편집 포함) — 없으면 저장된 값으로.
        let rows = [];
        try {
            if (window.collectMaterialRows && document.getElementById('sum-materials-rows-a-' + i)) {
                rows = window.collectMaterialRows(true, i) || [];
            }
        } catch (e) { rows = []; }
        if (!rows.length) rows = m.materials || [];

        const label = String(m.unitId || '').trim() || ('#' + (i + 1));   // 개요 모델 카드의 제품군 이름(TPR…), 없을 때만 번호
        const title = (_en ? 'Model #' : '모델 #') + (i + 1)
            + (m.unitId ? ' · ' + m.unitId : '')
            + (m['고객모델명'] ? ' (' + m['고객모델명'] + ')' : '');

        rows.forEach(function(r) {
            if (cats.indexOf(String(r.category || '').trim()) === -1) return;
            const code = String(r.ktkPn || '').trim();
            const desc = String(r.description || '').trim();
            if (!code && !desc) return;
            // 돋보기(showElecPartSpecModal)와 **같은** 검색 규칙 — "코드_이름" 조합.
            const q = code ? (code + (desc ? '_' + desc : '')) : desc;
            const entry = window.findElecPartInLibrary(lib, q);
            if (!entry) { out.unresolved.push({ label: label, q: q }); return; }
            if (!out.byLib[entry.model]) { out.byLib[entry.model] = []; out.order.push(entry.model); }
            const seen = out.byLib[entry.model].some(function(x) { return x.label === label; });
            if (!seen) out.byLib[entry.model].push({ label: label, title: title });
        });
    });
    return out;
};

// 🆕 [2026-10-20] 주요자재에 등록된 부품을 비교표에 한 번에 올린다.
window.elecCompareAddFromMaterials = async function(type) {
    const _en = window._currentLang === 'en';
    const found = await window._epProjectModelParts(type);
    window.tabData = window.tabData || {};
    window.tabData.elecCompare = window.tabData.elecCompare || {};
    window.tabData.elecCompare[type] = window.tabData.elecCompare[type] || { selectedModels: [], notes: {} };
    const sel = window.tabData.elecCompare[type].selectedModels;

    let added = 0, dup = 0, over = 0;
    found.order.forEach(function(model) {
        if (sel.indexOf(model) !== -1) { dup++; return; }
        if (sel.length >= 10) { over++; return; }   // 비교표 상한은 기존 규칙 그대로 10개
        sel.push(model);
        added++;
        if (window.epLogChange) window.epLogChange(type, model, _en ? 'Comparison table' : '비교표', '-', _en ? 'Added from materials' : '주요자재에서 추가');
    });

    const msg = [];
    msg.push(_en ? (added + ' added') : (added + '건 추가'));
    if (dup) msg.push(_en ? (dup + ' already there') : ('이미 있음 ' + dup + '건'));
    if (over) msg.push(_en ? (over + ' skipped (max 10)') : ('상한 초과로 건너뜀 ' + over + '건'));
    // 라이브러리에 아직 스펙이 없는 건 조용히 넘기지 않고 알려준다(추출 흐름으로 이어지게).
    if (found.unresolved.length) {
        msg.push(_en ? (found.unresolved.length + ' not in library') : ('라이브러리 미등록 ' + found.unresolved.length + '건'));
    }
    if (!found.order.length && !found.unresolved.length) {
        if (window.showToast) window.showToast(_en ? 'No parts of this type in Summary materials.' : 'Summary 주요자재에 이 타입 부품이 없습니다.', 'info');
        return;
    }
    if (window.showToast) window.showToast(msg.join(' / '), added ? 'success' : 'info');
    window.renderElecCompareTab(type);
};

window.elecCompareAddFromLibrary = function(type, model) {
    const _en = window._currentLang === 'en';
    window.tabData = window.tabData || {};
    window.tabData.elecCompare = window.tabData.elecCompare || {};
    window.tabData.elecCompare[type] = window.tabData.elecCompare[type] || { selectedModels: [], notes: {} };
    const sel = window.tabData.elecCompare[type].selectedModels;
    if (sel.indexOf(model) !== -1) { if (window.showToast) window.showToast(_en ? 'Already in the comparison table.' : '이미 비교표에 있습니다.', 'info'); return; }
    if (sel.length >= 10) { alert(_en ? 'Maximum 10 items per comparison table. Remove one first.' : '비교표는 최대 10개까지입니다. 하나를 먼저 제거해주세요.'); return; }
    sel.push(model);
    window.epLogChange(type, model, _en ? 'Comparison table' : '비교표', '-', _en ? 'Added' : '추가');
    const addModal = document.getElementById('ep-add-modal'); if (addModal) addModal.style.display = 'none';
    window.renderElecCompareTab(type);
};

window.elecCompareReextract = async function(type, model) {
    await window.elecCompareOpenAddModal(type);
    // 💡 사진은 AI가 텍스트에서 재추출할 수 있는 정보가 아니므로, 스펙만 새로 붙여넣게 하고
    //    이미 등록돼 있던 사진은 그대로 유지한다(openAddModal이 방금 빈 슬롯으로 초기화했으므로 덮어씀).
    const lib = window._epLibCache[type] || await window.loadElecPartLibrary(type);
    const existing = window.findElecPartInLibrary(lib, model);
    if (existing && ((existing.images || []).length || (existing.files || []).length)) {
        window._epPendingPhotos = window._epPendingFromEntry(existing);
        window._epOriginalPhotoRefs = window._epPendingPhotos
            .filter(function(p) { return p.entry && p.entry.nasFolder && p.entry.nasName; })
            .map(function(p) { return { nasFolder: p.entry.nasFolder, nasName: p.entry.nasName }; });
        window._epSyncImageSlotsUI();
    }
    window._epPendingReextractModel = model;
    const paste = document.getElementById('ep-add-paste');
    if (paste) paste.focus();
    if (window.showToast) {
        window.showToast(window._currentLang === 'en' ? `Paste the latest spec text for "${model}" and extract.` : `"${model}"의 최신 스펙 텍스트를 붙여넣고 추출하세요.`, 'info');
    }
};

// 💡 [2026-08-26] 저장된 스펙/모델명을 다시 붙여넣어 AI로 재추출하지 않아도, 라이브러리에 있는 현재
//    값을 그대로 불러와 각 항목을 직접 고칠 수 있게 한다(Panel Compare의 panelCompareOpenEditModal과 동일).
window.elecCompareOpenEditModal = async function(type, model) {
    const _en = window._currentLang === 'en';
    const lib = await window.loadElecPartLibrary(type);
    const entry = window.findElecPartInLibrary(lib, model);
    if (!entry) { alert(_en ? 'This item was not found in the library.' : '라이브러리에서 이 항목을 찾을 수 없습니다.'); return; }
    await window.elecCompareOpenAddModal(type);
    window._epPendingReextractModel = entry.model;
    window._epEditingOriginalModel = entry.model;
    window._epPendingConnectors = entry.connectors || [];
    window._epPendingPhotos = window._epPendingFromEntry(entry);
    window._epOriginalPhotoRefs = window._epPendingPhotos
        .filter(function(p) { return p.entry && p.entry.nasFolder && p.entry.nasName; })
        .map(function(p) { return { nasFolder: p.entry.nasFolder, nasName: p.entry.nasName }; });
    window._epSyncImageSlotsUI();
    window._epRenderPreviewForm(type, entry.specs || {});
    if (window.showToast) window.showToast(_en ? `Loaded the current spec for "${entry.model}" — edit and save.` : `"${entry.model}"의 현재 스펙을 불러왔습니다 — 수정 후 저장하세요.`, 'info');
};

/**
 * 📜 [2026-11-16] NAS 사양서 링크 열기 — PANEL `_dsOpenPanelSpec`(js/48)과 같은 패턴이지만
 * 폴더를 하드코딩하지 않고 구분별 NAS 폴더(`window._elecNasFolder(type)`)를 받는다.
 * AD BD/CONV/TOUCH CTRL 등 이 공용 엔진을 쓰는 모든 구분이 같이 쓴다.
 */
window._epOpenNasSpec = async function(type, model) {
    const _en = window._currentLang === 'en';
    const itemCode = String(model || '').split('_')[0];
    const folder = window._elecNasFolder ? window._elecNasFolder(type) : null;
    if (!folder || !window._dsFindPanelSpecAll) return;
    try {
        const hits = await window._dsFindPanelSpecAll(itemCode, folder);
        if (!hits.length) {
            if (window.showToast) window.showToast(_en ? `No spec found on NAS for "${itemCode}".` : `NAS에서 "${itemCode}" 사양서를 찾지 못했습니다.`, 'error');
            return;
        }
        if (hits.length === 1 && window._dsOpenInNewTab) {
            window._dsOpenInNewTab(folder, hits[0].name);
            return;
        }
        if (window._dsOpenPicker) {
            const cfg = window.ELEC_VIEW_META && window.ELEC_VIEW_META[type];
            window._dsOpenPicker({
                folder: folder,
                folders: [{ f: folder, label: (cfg && cfg.label) || type }],
                q: itemCode,
                title: '📜 ' + itemCode + ' — ' + (_en ? hits.length + ' files' : hits.length + '개 파일'),
                onPick: function(f, name) { window._dsOpenInNewTab(f, name); }
            });
        }
    } catch (e) {
        if (window.showToast) window.showToast('❌ ' + e.message, 'error', 7000);
    }
};

// ─── "➕ 추가" 모달: 라이브러리 검색 + 새 항목 AI 추출 (Panel Compare와 동일 UI, type만 다름) ───
window.elecCompareOpenAddModal = async function(type) {
    const _en = window._currentLang === 'en';
    const cfg = window.ELEC_PART_TYPES[type];
    window._epActiveType = type;
    let modal = document.getElementById('ep-add-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'ep-add-modal';
        modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9300; pointer-events:none; background:none;';
        modal.innerHTML = `
        <div id="ep-add-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:85vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:360px; min-height:400px;">
            <div id="ep-add-drag" style="padding:13px 18px; border-bottom:1px solid #ffe08a; font-weight:bold; font-size:14px; background:#fff8e6; color:#7a5210; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab;">
                <span id="ep-add-title">⚡ ${_en ? 'Add Item' : '항목 추가'}</span>
                <button onclick="document.getElementById('ep-add-modal').style.display='none'" title="닫기" data-i18n-title="close" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; display:flex; align-items:center; justify-content:center; transition:0.15s;">✕</button>
            </div>
            <div style="padding:12px 16px; border-bottom:1px solid #eee; flex-shrink:0;">
                <input id="ep-add-search" type="text" placeholder="${_en ? 'Search library...' : '라이브러리에서 검색...'}" style="width:100%; box-sizing:border-box; padding:8px 10px; border:1px solid #ced4da; border-radius:6px; font-size:13px;" oninput="window._epRenderLibList(this.value)">
                <div id="ep-add-lib-list" style="margin-top:8px; max-height:320px; overflow-y:auto; border:1px solid #eef1f3; border-radius:6px;"></div>
            </div>
            <div style="padding:12px 16px; flex:1; overflow-y:auto; display:flex; flex-direction:column; min-height:0;">
                <div style="font-size:12px; font-weight:bold; color:#555; margin-bottom:6px;">📷 ${_en ? 'Photos · files (saved to the NAS — no limit)' : '사진 · 파일 (NAS에 저장 — 개수 제한 없음)'}</div>
                <div id="ep-img-slots-container" style="display:flex; gap:8px; margin-bottom:12px; flex-shrink:0; flex-wrap:wrap;"></div>
                <div id="ep-add-extract-label" style="font-size:12px; font-weight:bold; color:#555; margin-bottom:6px;">${_en ? 'Or extract a new item with AI' : '또는 새 항목을 AI로 추출'}</div>
                <input type="file" id="ep-add-file" style="display:none;" onchange="window._epHandleFileUpload(this)">
                <div id="ep-add-dropzone"
                     style="display:flex; align-items:center; gap:8px; margin-bottom:6px; flex-shrink:0; padding:8px 10px; border:1.5px dashed #2c5f8a; border-radius:6px; background:#f8f9fa; cursor:pointer; transition:0.15s;"
                     onclick="document.getElementById('ep-add-file').click()"
                     ondragover="event.preventDefault(); this.style.background='#e9eef3';"
                     ondragleave="this.style.background='#f8f9fa';"
                     ondrop="event.preventDefault(); event.stopPropagation(); this.style.background='#f8f9fa'; window._epHandleFileDrop(event.dataTransfer.files);">
                    <button type="button" id="ep-add-file-btn" onclick="event.stopPropagation(); document.getElementById('ep-add-file').click()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="flex-shrink:0; padding:6px 10px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:11.5px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">📜 ${_en ? 'Attach PDF/TXT/HTML' : 'PDF/TXT/HTML 첨부'}</button>
                    <button type="button" onclick="event.stopPropagation(); window._pcpPickNasForAi && window._pcpPickNasForAi()" title="${_en ? 'Pick a datasheet already on the NAS and extract it with AI' : 'NAS에 올려둔 사양서를 골라 바로 AI로 추출합니다(내 PC로 받지 않아도 됩니다)'}" onmouseover="this.style.background='#d8eef0';" onmouseout="this.style.background='#eaf7ea';" style="flex-shrink:0; padding:6px 10px; background:#eaf7ea; color:#1f6a3a; border:1px solid #a8dab8; border-radius:6px; font-size:11.5px; font-weight:bold; cursor:pointer; transition:background .15s;">📁 ${_en ? 'From NAS' : 'NAS에서'}</button>
                    <span id="ep-add-file-name" style="font-size:11px; color:#888; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${_en ? 'or drag & drop a file here' : '또는 파일을 여기로 드래그하세요'}</span>
                </div>
                <textarea id="ep-add-paste" placeholder="${_en ? 'Paste the spec text copied from a datasheet, or attach a PDF/TXT/HTML file above...' : '데이터시트에서 복사한 스펙 텍스트를 붙여넣거나, 위에서 PDF/TXT/HTML 파일을 첨부하세요...'}" style="width:100%; box-sizing:border-box; min-height:90px; border:1px solid #ced4da; border-radius:6px; padding:8px; font-size:12px; resize:vertical;"></textarea>
                <button id="ep-add-extract-btn" onclick="window._epRunExtract()" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="margin-top:8px; padding:8px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer; flex-shrink:0; transition:background .15s, border-color .15s;">🤖 ${_en ? 'Extract with AI' : 'AI로 추출'}</button>
                <div id="ep-add-preview" style="margin-top:10px;"></div>
            </div>
            <div id="ep-add-footer" style="display:none; padding:12px 16px; border-top:1px solid #eee; flex-shrink:0;">
                <button id="ep-save-btn" onclick="window._epSaveNewItem(window._epActiveType)" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="width:100%; padding:9px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">${_en ? 'Save' : '저장'}</button>
            </div>
        </div>`;
        document.body.appendChild(modal);
        window._makeDraggable('ep-add-box', 'ep-add-drag');
        window._bindClickToFront('ep-add-modal');
        modal.onclick = function() { modal.style.display = 'none'; };
    }
    const titleEl = document.getElementById('ep-add-title');
    if (titleEl) titleEl.textContent = cfg.icon + ' ' + (_en ? 'Add ' + cfg.label : cfg.label + ' 추가');
    modal.style.display = 'block';
    window.bringModalToFront('ep-add-modal');
    document.getElementById('ep-add-search').value = '';
    document.getElementById('ep-add-paste').value = '';
    document.getElementById('ep-add-preview').innerHTML = '';
    const epFooterEl = document.getElementById('ep-add-footer'); if (epFooterEl) epFooterEl.style.display = 'none';
    const fileNameEl = document.getElementById('ep-add-file-name'); if (fileNameEl) fileNameEl.textContent = _en ? 'or drag & drop a file here' : '또는 파일을 여기로 드래그하세요';
    const fileInputEl = document.getElementById('ep-add-file'); if (fileInputEl) fileInputEl.value = '';
    window._epEditingOriginalModel = null;
    window._epPendingConnectors = [];
    window._epPendingPhotos = [];        // [{entry:{data,w,h[,nasFolder,nasName]}, file:File|null}, ...]
    window._epOriginalPhotoRefs = [];    // 수정 모달에서만 채움 — 저장 시 "없어진 NAS 사진" 찾기용
    window._epSyncImageSlotsUI();
    const lib = await window.loadElecPartLibrary(type);
    window._epRenderLibList('');
};

// 🗂️ [2026-10-26] 사진 저장소를 구글 드라이브(라이브러리 JSON 안 base64) → NAS로 옮겼다(사용자 요청).
//    폴더는 PARTS/<구분>/PHOTOS — 부품 라이브러리 자체가 프로젝트 공용이라 프로젝트별이 아니라
//    구분(부품 종류)별로 모인다. 개수 제한(기존 2장)도 없앴다 — 슬롯이 고정 2개가 아니라
//    window._epPendingPhotos 길이만큼 동적으로 그려진다.
//    업로드는 "저장" 버튼을 눌렀을 때(_epSaveNewItem)만 실제로 NAS에 올라간다 — 그래야 파일명에
//    쓸 모델명이 확정돼 있고, 모달을 취소하면 아무것도 안 올라간 채로 끝난다. 그때까지는 원본
//    File 객체를 들고 있다가(리사이즈·재압축 없음 — 원본 그대로) blob URL로 미리보기만 한다.
// 📄 [2026-12-11 사용자 요청 "PARTS 파일도 PDF 미리보기"] PDF(·오피스) 파일의 첫 쪽을 그림으로 — pdf.js(전역) 로 그려
//    주소마다 한 번만 만든다(이 탭 메모리, 저장 안 함). 오피스 문서는 NAS 에 올라간 뒤에만 백엔드 `/doc/to-pdf` 로
//    (js/67 Document 사진 칸과 같은 길), 올리기 전(blob:) 오피스는 미리보기 없이 📄.
window._epPdfThumbCache = window._epPdfThumbCache || {};
window._epPreviewKind = function (f) {
    const nm = String((f && (f.name || f.nasName)) || '');
    if (/pdf/i.test((f && f.type) || '') || /\.pdf$/i.test(nm)) return 'pdf';
    if (/\.(docx?|docm|rtf|xlsx?|xlsm|xlsb|pptx?|pptm|ppsx?)$/i.test(nm) && String((f && f.data) || '').indexOf('/doc/get?') >= 0) return 'office';
    return '';
};
window._epPdfDocCache = window._epPdfDocCache || {};
window._epPdfDoc = function (url, kind) {
    const key = kind + '|' + url;
    if (window._epPdfDocCache[key]) return window._epPdfDocCache[key];
    const p = (async function () {
        if (!window.pdfjsLib) throw new Error('pdf.js 없음');
        const src = kind === 'office' ? url.replace('/doc/get?', '/doc/to-pdf?') : url;
        const r = await fetch(src);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await window.pdfjsLib.getDocument({ data: await r.arrayBuffer() }).promise;
    })();
    window._epPdfDocCache[key] = p;
    p.catch(function () { delete window._epPdfDocCache[key]; });
    return p;
};
// 한 쪽을 폭 widthPx 로 그려 그림 주소로
window._epPdfPageImg = async function (pdf, pg, widthPx) {
    const page = await pdf.getPage(pg);
    const vp0 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(4, widthPx / vp0.width) });
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: cx, viewport: vp }).promise;
    return cv.toDataURL('image/jpeg', 0.9);
};
window._epPdfThumb = function (url, kind) {
    const key = kind + '|' + url;
    if (window._epPdfThumbCache[key]) return window._epPdfThumbCache[key];
    const p = (async function () {
        const pdf = await window._epPdfDoc(url, kind);
        return await window._epPdfPageImg(pdf, 1, 360);
    })();
    window._epPdfThumbCache[key] = p;
    p.catch(function (e) { console.warn('[PARTS PDF 미리보기] 실패', url, e && e.message); });
    return p;
};
// 🔍 [2026-12-11 사용자 요청 "PARTS 파일 미리보기도 크게 보기"] 사진과 같은 크게 보기 창(_openImageLightbox)에
//    PDF 쪽들을 넣는다 — 첫 쪽은 바로, 나머지는 뒤에서 차례로 그려 채운다(‹ › 로 넘김). 한 번에 최대 EP_PDF_MAX_PAGES 쪽.
window.EP_PDF_MAX_PAGES = window.EP_PDF_MAX_PAGES || 30;
window._epOpenPdfLightbox = async function (url, kind, title) {
    let pdf;
    try { pdf = await window._epPdfDoc(url, kind || 'pdf'); }
    catch (e) { window.open(url, '_blank'); return; }
    const n = Math.min(pdf.numPages || 1, window.EP_PDF_MAX_PAGES);
    const W = Math.min(2000, Math.max(1200, Math.round(window.innerWidth * (window.devicePixelRatio || 1))));
    const pages = [];
    for (let i = 0; i < n; i++) pages.push({ data: '' });
    pages[0].data = await window._epPdfPageImg(pdf, 1, W);
    window._openImageLightbox(pages, 0, (title || '') + ((pdf.numPages || 1) > n ? ' (' + n + '/' + pdf.numPages + window._t('쪽까지', ' pages') + ')' : ''));
    for (let i = 1; i < n; i++) {
        const st = window._epLightboxState;
        if (!st || st.images !== pages) return;   // 다른 그림을 열었다
        try { pages[i].data = await window._epPdfPageImg(pdf, i + 1, W); } catch (e) { break; }
        if (st.idx === i) window._epRenderLightbox();
    }
};
// root 안의 img[data-ep-pdf] 를 첫 쪽 그림으로 채운다(실패하면 그대로 📄 표시)
window._epFillPdfThumbs = function (root) {
    (root || document).querySelectorAll('img[data-ep-pdf]').forEach(function (img) {
        if (img.dataset.epPdfDone) return;
        img.dataset.epPdfDone = '1';
        img.addEventListener('click', function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            window._epOpenPdfLightbox(img.getAttribute('data-ep-pdf'), img.getAttribute('data-ep-kind') || 'pdf',
                img.getAttribute('data-ep-title') || '');
        });
        window._epPdfThumb(img.getAttribute('data-ep-pdf'), img.getAttribute('data-ep-kind') || 'pdf').then(function (u) {
            img.src = u; img.style.display = 'block';
            const fb = img.parentNode && img.parentNode.querySelector('[data-ep-fb]');
            if (fb) fb.style.display = 'none';
        }).catch(function () {});
    });
};
window._epIsImg = function (f) {
    if (!f) return false;
    if (f.isFile) return false;
    if (f.type) return f.type.indexOf('image/') === 0;
    return /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name || f.nasName || '');
};
// 라이브러리 항목 → 창의 대기 목록(그림 + 파일)
window._epPendingFromEntry = function (entry) {
    const imgs = ((entry && entry.images) || []).filter(Boolean).map(function (im) { return { entry: im, file: null }; });
    const files = ((entry && entry.files) || []).filter(Boolean).map(function (f) { return { entry: Object.assign({ isFile: true }, f), file: null }; });
    return imgs.concat(files);
};
window._epProcessDroppedImage = function(file, appendAt) {
    if (!file) return;
    window._epPendingPhotos = window._epPendingPhotos || [];
    // 📎 [2026-12-11 사용자 요청 "PARTS 사진 칸도 파일 올리기로"] 그림이 아닌 파일(PDF·문서)도 받는다 — 라이브러리 항목의
    //    `files` 에 따로 담는다(`images` 는 그림만 — 비교표 썸네일·크게 보기·다른 화면이 images[].data 를 그림으로 쓴다).
    if (!window._epIsImg(file)) {
        const item = { entry: { data: URL.createObjectURL(file), name: file.name, type: file.type || '', isFile: true }, file: file };
        if (appendAt == null || appendAt >= window._epPendingPhotos.length) window._epPendingPhotos.push(item);
        else window._epPendingPhotos[appendAt] = item;
        window._epSyncImageSlotsUI();
        return;
    }
    const url = URL.createObjectURL(file);
    const tempImg = new Image();
    tempImg.onload = function() {
        const item = { entry: { data: url, w: tempImg.naturalWidth, h: tempImg.naturalHeight }, file: file };
        if (appendAt == null || appendAt >= window._epPendingPhotos.length) window._epPendingPhotos.push(item);
        else window._epPendingPhotos[appendAt] = item;
        window._epSyncImageSlotsUI();
    };
    tempImg.src = url;
};

window._epDeletePendingPhoto = function(i) {
    window._epPendingPhotos = window._epPendingPhotos || [];
    window._epPendingPhotos.splice(i, 1);
    window._epSyncImageSlotsUI();
};

// 📋 [2026-11-17 사용자 요청] 사진 칸에 붙여넣기(Ctrl+V)도 — 드래그앤드롭과 같은 처리기
// (`_epProcessDroppedImage`)를 그대로 쓴다. 이 모달(`ep-add-modal`)은 PARTS/Elec Parts가
// 같이 쓰는 엔진이라(js/50이 화면을 복제해 쓴다) 여기 한 곳만 고치면 둘 다 된다.
(function bindEpPhotoPasteOnce() {
    document.addEventListener('paste', function(e) {
        const modal = document.getElementById('ep-add-modal');
        if (!modal || modal.style.display === 'none') return;
        const files = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(e, 'photo') : [];
        if (!files.length) return;   // 글자 붙여넣기(검색어·스펙 텍스트)는 그대로 입력칸으로
        e.preventDefault();
        e.stopPropagation();
        files.forEach(function(f) { window._epProcessDroppedImage(f); });
    });
})();

// 💡 슬롯 목록을 다시 그린다 — 개수 제한이 없어 "+ 추가" 타일 하나를 항상 끝에 붙인다.
//    클릭/드래그앤드롭 핸들러는 매번 다시 그릴 때 새로 붙인다(정적 DOM이 아니라서).
window._epSyncImageSlotsUI = function() {
    const container = document.getElementById('ep-img-slots-container');
    if (!container) return;
    const photos = window._epPendingPhotos = window._epPendingPhotos || [];
    const SLOT = 'position:relative; width:104px; height:78px; border:1.5px dashed #ced4da; border-radius:6px; overflow:hidden; background:#f8f9fa; display:flex; align-items:center; justify-content:center; flex-shrink:0;';
    let html = photos.map(function(p, i) {
        const src = p.entry && p.entry.data;
        const isFile = !!(p.entry && p.entry.isFile);
        const fname = isFile ? (p.entry.name || p.entry.nasName || '') : '';
        return '<div class="ep-img-slot" data-idx="' + i + '" style="' + SLOT + '"' + (isFile ? ' title="' + escapeHtml(fname) + '"' : '') + '>'
            + (isFile
                ? (function () {
                    const kind = window._epPreviewKind(p.entry);
                    return '<a href="' + escapeHtml(src || '') + '" target="_blank" style="position:relative; width:100%; height:100%; display:flex; align-items:center; justify-content:center; text-decoration:none;">'
                        + (kind ? '<img data-ep-pdf="' + escapeHtml(src || '') + '" data-ep-kind="' + kind + '" data-ep-title="' + escapeHtml(fname) + '" title="' + escapeHtml(window._t('누르면 크게 보기', 'Click to zoom in')) + '" style="display:none; width:100%; height:100%; object-fit:contain; background:#fff; cursor:zoom-in;">' : '')
                        + '<span data-ep-fb="1" style="display:flex; flex-direction:column; align-items:center; gap:2px; padding:4px; color:#555; font-size:10px; text-align:center; word-break:break-all; max-height:100%; overflow:hidden;"><span style="font-size:22px;">📄</span>' + escapeHtml(fname) + '</span>'
                        + '</a>';
                })()
                : '<img class="ep-img-preview" src="' + escapeHtml(src || '') + '" style="width:100%; height:100%; object-fit:cover; display:block;">')
            + '<button type="button" class="ep-img-del-btn" style="position:absolute; top:2px; right:2px; width:18px; height:18px; border:none; border-radius:50%; background:rgba(177,67,47,0.85); color:#fff; font-size:11px; cursor:pointer; line-height:18px; padding:0;">✕</button>'
            + '</div>';
    }).join('');
    html += '<div class="ep-img-add" style="' + SLOT + ' cursor:pointer;">'
        + '<input type="file" multiple style="display:none;">'
        + '<span style="display:flex; flex-direction:column; align-items:center; gap:2px; font-size:11px; color:#888; text-align:center;"><span style="font-size:18px;">📎</span>' + escapeHtml(window._t('파일 올리기', 'Upload file')) + '</span>'
        + '</div>';
    container.innerHTML = html;
    window._epFillPdfThumbs(container);

    container.querySelectorAll('.ep-img-slot').forEach(function(slot) {
        const i = parseInt(slot.dataset.idx, 10);
        slot.querySelector('.ep-img-del-btn').addEventListener('click', function(e) {
            e.stopPropagation();
            window._epDeletePendingPhoto(i);
        });
    });
    const addSlot = container.querySelector('.ep-img-add');
    const addInput = addSlot.querySelector('input[type="file"]');
    addSlot.addEventListener('click', function() { addInput.click(); });
    addInput.addEventListener('change', function() {
        const files = Array.prototype.slice.call(addInput.files || []);
        addInput.value = '';
        files.forEach(function(f) { window._epProcessDroppedImage(f); });
    });
    // 🐛 [2026-09-08 버그수정 유지] 드래그앤드롭 시 stopPropagation 안 하면 전역 프로젝트-엑셀
    //    드롭 핸들러(js/04f)까지 번져 "비밀번호 창"이 겹쳐 뜬다(이번 세션에 NAS 창에서도 같은
    //    사고가 재현됐다) — 추가 타일에도 꼭 걸어 둔다.
    addSlot.addEventListener('dragover', function(e) {
        e.preventDefault(); e.stopPropagation();
        addSlot.style.borderColor = '#2c5f8a'; addSlot.style.background = '#e9eef3';
    });
    addSlot.addEventListener('dragleave', function(e) {
        e.preventDefault(); e.stopPropagation();
        addSlot.style.borderColor = '#ced4da'; addSlot.style.background = '#f8f9fa';
    });
    addSlot.addEventListener('drop', function(e) {
        e.preventDefault(); e.stopPropagation();
        addSlot.style.borderColor = '#ced4da'; addSlot.style.background = '#f8f9fa';
        const files = e.dataTransfer && e.dataTransfer.files;
        if (files) Array.prototype.slice.call(files).forEach(function(f) { window._epProcessDroppedImage(f); });
    });
};

window._epRenderLibList = function(filterText) {
    const list = document.getElementById('ep-add-lib-list');
    if (!list) return;
    const _en = window._currentLang === 'en';
    const type = window._epActiveType;
    const lib = window._epLibCache[type] || { items: [] };
    const q = (filterText || '').trim().toLowerCase();
    // [2026-10-22] 상한 제거 — PANEL 목록과 같은 이유(자르면 "안 올라온다"로 보인다).
    // 🔍 [2026-11-24] 앱 공용 검색 규칙(js/04a) — 낱말 AND·공백/기호 무시. 예전엔 모델 키(코드_이름)만
    //    글자 그대로 봐서, 화면에 보이는 부품명·브랜드로는 못 찾았다 → 셋을 같이 본다.
    const toks = window._searchTokens ? window._searchTokens(q) : (q ? [q] : []);
    const filtered = (lib.items || []).filter(function(p) {
        if (!toks.length) return true;
        const hay = [p.model, window._epPartNameOf ? window._epPartNameOf(p.specs) : '', (p.specs && p.specs['Brand']) || '', (p.specs && p.specs['Item Code']) || '', (p.specs && p.specs['Item Description']) || ''].join(' \u0001 ');
        return window._searchMatchAll ? window._searchMatchAll(hay, toks) : hay.toLowerCase().indexOf(q) !== -1;
    });
    if (!filtered.length) {
        list.innerHTML = `<div style="padding:8px; color:#999; font-size:12px;">${_en ? 'No matches in the library.' : '라이브러리에 일치하는 항목이 없습니다.'}</div>`;
        return;
    }
    // 💡 [2026-08-28 신규] "등록된 품목을 삭제할 방법이 없다"는 지적 — 지금까지는 이 목록에서 항목을
    //    클릭해 비교표에 "추가"만 할 수 있었고, 팀 공용 라이브러리(Drive) 자체에서 항목을 완전히 지우는
    //    UI가 없었다(window._epLibRemoveEntry 함수 자체는 있었지만 "이름 변경" 흐름에서만 내부적으로
    //    쓰이고 있었음). 각 행에 🗑️ 삭제 버튼을 추가 — event.stopPropagation()으로 행 클릭(추가)과
    //    분리해서, 삭제 버튼만 눌렀을 때는 추가되지 않게 한다.
    // 🧩 [2026-12-11] PANEL 과 같은 표(js/22d _partsLibTableHtml) — KTK PN · 디스크립션 · 제조사
    const rows = filtered.map(function(p) {
        const sp = p.specs || {};
        const desc = (sp['Item Description'] && sp['Item Description'] !== '-') ? sp['Item Description'] : (window._epPartNameOf(sp) || p.model);
        return { pn: window._partsLibPn(sp, p.model), desc: desc, maker: sp['Brand'] || '',
                 add: 'window.elecCompareAddFromLibrary(' + JSON.stringify(type) + ', ' + JSON.stringify(p.model) + ')',
                 del: 'window._epDeleteLibEntry(' + JSON.stringify(type) + ', ' + JSON.stringify(p.model) + ')' };
    });
    list.innerHTML = window._partsLibTableHtml(rows, { foot: _en ? filtered.length + ' item(s)' + (toks.length ? ' of ' + (lib.items || []).length : '')
               : (toks.length ? '전체 ' + (lib.items || []).length + '개 중 ' + filtered.length + '개' : filtered.length + '개') });
};

// 💡 [2026-08-28 신규] 위 🗑️ 버튼의 실행부 — 공용 라이브러리(Drive)에서 항목을 완전히 삭제한다.
//    되돌릴 수 없는 파괴적 동작이라 confirm으로 한 번 더 확인한다. 삭제 후에는 로컬 캐시(_epLibCache)와
//    현재 프로젝트의 비교표 선택(selectedModels)에서도 같이 제거해서, 다시 불러오지 않아도 화면이
//    바로 일치하게 만든다(이미 라이브러리에서 지워진 모델을 비교표가 계속 참조하면 "미추출"로 깨져 보임).
window._epDeleteLibEntry = async function(type, model) {
    const _en = window._currentLang === 'en';
    const cfg = window.ELEC_PART_TYPES[type];
    const displayName = (function() {
        const lib = window._epLibCache[type] || { items: [] };
        const p = (lib.items || []).find(function(x) { return x.model === model; });
        return (p && window._epPartNameOf(p.specs)) || model;
    })();
    const ok = confirm(_en
        ? `Permanently delete "${displayName}" from the shared ${cfg.label} library?\nThis cannot be undone and affects everyone on the team.`
        : `공용 ${cfg.label} 라이브러리에서 "${displayName}"을(를) 완전히 삭제할까요?\n되돌릴 수 없으며 팀 전체에 영향을 줍니다.`);
    if (!ok) return;

    // NAS에 올라간 사진도 같이 지운다(최선 시도 — 실패해도 라이브러리 항목 삭제 자체는 막지 않는다).
    const beingDeleted = (function() {
        const lib = window._epLibCache[type] || { items: [] };
        return (lib.items || []).find(function(x) { return x.model === model; });
    })();
    ((beingDeleted && beingDeleted.images) || []).concat((beingDeleted && beingDeleted.files) || []).forEach(function(im) {
        if (im && im.nasFolder && im.nasName && window._dsDelete) window._dsDelete(im.nasFolder, im.nasName).catch(function () {});
    });

    const success = await window._epLibRemoveEntry(type, model);
    if (!success) {
        alert(_en ? '⚠️ Failed to delete from the library. Please check your Drive login and try again.' : '⚠️ 라이브러리 삭제에 실패했습니다. 드라이브 로그인 상태를 확인하고 다시 시도해주세요.');
        return;
    }

    const lib = window._epLibCache[type];
    if (lib && Array.isArray(lib.items)) lib.items = lib.items.filter(function(p) { return p.model !== model; });

    const ec = window.tabData && window.tabData.elecCompare && window.tabData.elecCompare[type];
    if (ec && Array.isArray(ec.selectedModels) && ec.selectedModels.indexOf(model) !== -1) {
        ec.selectedModels = ec.selectedModels.filter(function(m) { return m !== model; });
        window.renderElecCompareTab(type);
    }

    const searchInput = document.getElementById('ep-add-search');
    window._epRenderLibList(searchInput ? searchInput.value : '');
    if (window.showToast) window.showToast((_en ? '🗑️ Deleted from library: ' : '🗑️ 라이브러리에서 삭제했습니다: ') + displayName, 'info');
};

window._epHandleFileUpload = async function(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    try { await window._epProcessFile(file); } finally { input.value = ''; }
};
window._epHandleFileDrop = async function(fileList) {
    const _en = window._currentLang === 'en';
    const file = fileList && fileList[0];
    if (!file) return;
    // 📂 [2026-10-30] 무엇을 떨구든 받는다 — 못 읽는 종류면 _epProcessFile 이 이유를 말해 준다.
    await window._epProcessFile(file);
};
window._epProcessFile = async function(file) {
    const _en = window._currentLang === 'en';
    const paste = document.getElementById('ep-add-paste');
    const fileNameEl = document.getElementById('ep-add-file-name');
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (fileNameEl) fileNameEl.textContent = '📜 ' + file.name;
    // 📂 [2026-10-30] 고르기·끌어놓기 두 길이 모두 지나는 길목 — 못 읽는 종류면 여기서 이유를 말해 준다.
    const _hint = window._docReadHint ? window._docReadHint(file.name) : '';
    if (_hint) { alert(_hint); if (fileNameEl) fileNameEl.textContent = ''; return; }
    try {
        let text = '';
        if (ext === 'pdf') {
            if (!window.pdfjsLib) {
                alert(_en ? '⚠️ The PDF reader library failed to load (check your network) — paste the text manually instead.' : '⚠️ PDF 읽기 라이브러리를 불러오지 못했습니다(네트워크 확인) — 대신 텍스트를 직접 붙여넣어주세요.');
                return;
            }
            if (paste) paste.value = _en ? 'Reading PDF…' : 'PDF 읽는 중...';
            text = await window._pcExtractPdfText(file);
        } else if (ext === 'html' || ext === 'htm') {
            const htmlStr = await file.text();
            text = window._pcExtractHtmlText(htmlStr);
        } else if (ext === 'docx' || ext === 'dotx') {
            // 📝 [2026-11-16] `_docReadHint`가 더는 .docx를 막지 않으므로, 여기서도 직접 읽어야 한다 —
            //    안 읽으면 zip 바이트를 `file.text()`로 읽어 깨진 글자를 AI 에 보내는 조용한 오답이 된다.
            if (paste) paste.value = _en ? 'Reading Word document…' : 'Word 문서 읽는 중...';
            text = await window._docExtractWordText(file);
        } else {
            // 모르는 확장자는 막지 않고 **내용을 들추어 본다** — 이진이면 깨진 글자를 AI 로 보내지 않는다.
            if (window._docLooksBinary && !window._docKindOf(file.name) && await window._docLooksBinary(file)) {
                throw new Error(_en ? 'This looks like a binary file, not text — upload a text-bearing original (PDF, Excel or text).'
                                    : '이 파일은 글자가 아니라 이진 파일로 보입니다 — 글자가 든 원본(PDF·엑셀·텍스트)을 올려주세요.');
            }
            text = await file.text();
        }
        const cleaned = window._pcCleanExtractedText(text);
        if (paste) paste.value = cleaned;
        const savedChars = text.length - cleaned.length;
        if (window.showToast) {
            window.showToast((_en ? '📜 Loaded text from "' : '📜 "') + file.name + (_en ? '"' : '"에서 텍스트를 불러왔습니다')
                + (savedChars > 200 ? (_en ? ` (removed ${savedChars.toLocaleString()} repeated chars)` : ` (반복 ${savedChars.toLocaleString()}자 정리됨)`) : ''), 'info');
        }
    } catch (e) {
        if (paste) paste.value = '';
        alert((_en ? 'Failed to read the file: ' : '파일을 읽지 못했습니다: ') + e.message);
    }
};

window._epRunExtract = async function() {
    const _en = window._currentLang === 'en';
    const type = window._epActiveType;
    const raw = (document.getElementById('ep-add-paste') || {}).value || '';
    if (!raw.trim()) { alert(_en ? 'Please paste the spec text first.' : '먼저 스펙 텍스트를 붙여넣어 주세요.'); return; }
    if (raw.length > window._EP_EXTRACT_TEXT_LIMIT) {
        const proceed = confirm(_en
            ? `The pasted text is ${raw.length.toLocaleString()} characters, but only the first ${window._EP_EXTRACT_TEXT_LIMIT.toLocaleString()} will be analyzed (AI input limit) — specs beyond that point may be missed.\n\nContinue anyway?`
            : `붙여넣은 텍스트가 ${raw.length.toLocaleString()}자인데, AI 분석에는 앞부분 ${window._EP_EXTRACT_TEXT_LIMIT.toLocaleString()}자까지만 사용됩니다 — 그 뒤에 있는 스펙은 누락될 수 있습니다.\n\n그래도 진행할까요?`);
        if (!proceed) return;
    }
    const apiKey = window.getActiveAiKey ? window.getActiveAiKey() : null;
    if (!apiKey) { alert(_en ? '⚠️ No AI API key configured. Set one in the mail analysis screen first.' : '⚠️ AI API 키가 설정되어 있지 않습니다. 메일 분석 화면에서 먼저 키를 등록해주세요.'); return; }
    const btn = document.getElementById('ep-add-extract-btn');
    if (btn) { btn.disabled = true; btn.textContent = '🤖 ' + (_en ? 'Extracting…' : '추출 중...'); }
    try {
        const prompt = window._epBuildExtractPrompt(type, raw);
        const result = await window.callAiBackend(apiKey, prompt);
        if (!result.ok) { alert((_en ? 'AI call failed: ' : 'AI 호출 실패: ') + (result.error && result.error.message || (_en ? 'Unknown error' : '알 수 없는 오류'))); return; }
        const text = result.data.result?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = window._epParseAiJson(text);
        if (!parsed) alert(_en ? 'Could not parse the AI response. Please try again, or fill in the form manually below.' : 'AI 응답을 해석하지 못했습니다. 다시 시도하거나 아래 폼에 직접 입력해주세요.');
        window._epPendingConnectors = (parsed && Array.isArray(parsed.Connectors)) ? parsed.Connectors : [];
        window._epRenderPreviewForm(type, parsed || {});
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = '🤖 ' + (_en ? 'Extract with AI' : 'AI로 추출'); }
    }
};

// 💡 enum 필드 드롭다운 변경 핸들러 — "기타" 선택 시 옆의 자유 텍스트 칸을 열어서 직접 입력받고,
//    Enable/Disable/- 선택 시엔 그 값을 바로 히든 입력칸에 채우고 자유 텍스트 칸은 숨긴다.
window._epHandleEnumChange = function(selectEl) {
    const wrap = selectEl.parentElement;
    const hiddenInput = wrap.querySelector('input[data-ep-field]');
    if (!hiddenInput) return;
    if (selectEl.value === '__other__') {
        hiddenInput.style.display = '';
        hiddenInput.value = '';
        hiddenInput.focus();
    } else {
        hiddenInput.style.display = 'none';
        hiddenInput.value = selectEl.value;
    }
};

window._epRenderPreviewForm = function(type, specs) {
    const _en = window._currentLang === 'en';
    const cfg = window.ELEC_PART_TYPES[type];
    const preview = document.getElementById('ep-add-preview');
    if (!preview) return;
    // 💡 모델(라이브러리 키)은 "Item Code_Part Name" 결합 — 재추출/수정 흐름이면 기존 키를 그대로 보존.
    const itemCode = (specs['Item Code'] && specs['Item Code'] !== '-') ? specs['Item Code'] : '';
    const partName = window._epPartNameOf(specs);
    const autoModel = [itemCode, partName].filter(Boolean).join('_');
    const presetModel = window._epPendingReextractModel || autoModel;
    window._epPendingReextractModel = null;
    let html = '';
    html += `<div style="margin-bottom:10px;"><label style="font-size:11px; font-weight:bold; color:#555;">${_en ? 'Library key (Item Code_Part Name) *' : '라이브러리 키(Item Code_Part Name) *'}</label>
        <input id="ep-form-model" type="text" value="${escapeHtml(presetModel)}" style="width:100%; box-sizing:border-box; padding:6px 8px; border:1.5px solid #2c5f8a; border-radius:5px; font-size:13px; margin-top:2px;" placeholder="${_en ? 'e.g. 301782_KCB-02508B-60' : '예: 301782_KCB-02508B-60'}"></div>`;
    (cfg.schema || []).forEach(function(sec, si) {
        html += `<details ${si === 0 ? 'open' : ''} style="margin-bottom:6px;"><summary style="cursor:pointer; font-weight:bold; font-size:12px; color:#2c5f8a; padding:4px 0;">[${escapeHtml(sec.section)}]</summary>`;
        sec.fields.forEach(function(f) {
            const label = f[0];
            const val = specs[label] != null ? String(specs[label]) : '-';
            // 💡 [2026-08-26 신규] enum 필드(Resize Function 등)는 Enable/Disable/기타(자유 텍스트) 드롭다운으로.
            //    실제 저장값은 그대로 data-ep-field 히든 입력칸에 두고(_epSaveNewItem이 이 값을 그대로 읽음),
            //    드롭다운은 그 칸을 채우는 UI일 뿐이라 저장 로직은 일반 텍스트 필드와 완전히 동일하다.
            if (f[2] === 'enum') {
                const opts = f[3] || [];
                const isKnown = opts.indexOf(val) !== -1;
                const isOther = !isKnown && val !== '-';
                html += `<div style="display:flex; align-items:center; gap:6px; margin:3px 0;">
                    <label style="flex:0 0 190px; font-size:10.5px; color:#666; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(label)}">${escapeHtml(label)}</label>
                    <select onchange="window._epHandleEnumChange(this)" style="flex:0 0 120px; padding:4px; border:1px solid #ced4da; border-radius:4px; font-size:11.5px;">
                        <option value="-" ${val === '-' ? 'selected' : ''}>-</option>
                        ${opts.map(function(o) { return `<option value="${escapeHtml(o)}" ${o === val ? 'selected' : ''}>${escapeHtml(o)}</option>`; }).join('')}
                        <option value="__other__" ${isOther ? 'selected' : ''}>${_en ? 'Other…' : '기타(직접입력)'}</option>
                    </select>
                    <input data-ep-field="${escapeHtml(label)}" type="text" value="${escapeHtml(val)}" placeholder="${_en ? 'Enter value' : '값 입력'}" style="flex:1; padding:4px 6px; border:1px solid #ced4da; border-radius:4px; font-size:11.5px; min-width:0; ${isOther ? '' : 'display:none;'}">
                </div>`;
            } else {
                html += `<div style="display:flex; align-items:center; gap:6px; margin:3px 0;">
                    <label style="flex:0 0 190px; font-size:10.5px; color:#666; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(label)}">${escapeHtml(label)}</label>
                    <input data-ep-field="${escapeHtml(label)}" type="text" value="${escapeHtml(val)}" style="flex:1; padding:4px 6px; border:1px solid #ced4da; border-radius:4px; font-size:11.5px; min-width:0;">
                </div>`;
            }
        });
        html += '</details>';
    });
    const connCount = (window._epPendingConnectors || []).length;
    html += `<div style="font-size:11px; color:#888; margin:6px 0 2px;">🔌 ${_en ? 'Pin map extracted' : '추출된 핀맵'}: ${connCount ? (connCount + (_en ? ' connector(s)' : '개 커넥터')) : (_en ? 'none' : '없음')}</div>`;
    preview.innerHTML = html;
    // 💡 [2026-08-27] 저장 버튼은 폼 맨 아래(스크롤 영역 안)에 있으면 항목이 많을 때 스크롤해야 보였다 —
    //    "저장 버튼이 사라진 것 같다"는 문의가 있어, 모달 하단 고정 푸터(ep-add-footer)로 옮겼다.
    const footer = document.getElementById('ep-add-footer');
    if (footer) footer.style.display = 'block';
};

// 🗂️ [2026-10-26] 저장 시점에만 실제로 NAS에 올린다(이 함수 전체 주석 참고) — "손 안 댄" 사진
//    (file가 없는 항목, 레거시 base64 포함)은 그대로 둔다.
window._epUploadPendingPhotos = async function(type, model) {
    const _en = window._currentLang === 'en';
    const photos = window._epPendingPhotos || [];
    const baseFolder = (window._elecNasFolder ? window._elecNasFolder(type) : ('PARTS/' + type)) + '/PHOTOS';
    const safeModel = String(model || '').replace(/[\/\\:]/g, '_');
    const out = [];
    for (let i = 0; i < photos.length; i++) {
        const p = photos[i];
        if (!p || !p.entry) continue;
        if (!p.file || !window._dsPut) { out.push(p.entry); continue; }
        const safeName = safeModel + '_' + Date.now() + '_' + i + '_' + p.file.name;
        const renamed = new File([p.file], safeName, { type: p.file.type });
        try {
            await window._dsPut(baseFolder, renamed);
            out.push(p.entry.isFile
                ? { data: window._dsFileUrl(baseFolder, safeName), name: p.file.name, type: p.file.type || '', nasFolder: baseFolder, nasName: safeName, isFile: true }
                : { data: window._dsFileUrl(baseFolder, safeName), w: p.entry.w, h: p.entry.h, nasFolder: baseFolder, nasName: safeName });
        } catch (e) {
            if (window.showToast) window.showToast('⚠️ ' + (_en ? 'File upload failed: ' : '파일 올리기 실패: ') + e.message, 'warning', 6000);
        }
    }
    return out;
};

window._epSaveNewItem = async function(type) {
    const _en = window._currentLang === 'en';
    const modelInput = document.getElementById('ep-form-model');
    const model = (modelInput ? modelInput.value : '').trim();
    if (!model) { alert(_en ? 'Please enter the library key.' : '라이브러리 키를 입력해주세요.'); if (modelInput) modelInput.focus(); return; }
    const specs = {};
    document.querySelectorAll('#ep-add-preview [data-ep-field]').forEach(function(inp) { specs[inp.dataset.epField] = inp.value; });

    const saveBtn = document.getElementById('ep-save-btn');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = _en ? 'Uploading files…' : '파일 올리는 중…'; }
    const uploaded = await window._epUploadPendingPhotos(type, model);
    if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = _en ? 'Save' : '저장'; }
    const images = uploaded.filter(function (im) { return !im.isFile; });
    const files = uploaded.filter(function (im) { return im.isFile; }).map(function (f) {
        const o = Object.assign({}, f); delete o.isFile; return o;
    });

    const entry = { model: model, specs: specs, connectors: window._epPendingConnectors || [], images: images };
    if (files.length) entry.files = files;
    const originalModel = window._epEditingOriginalModel;
    window._epEditingOriginalModel = null;
    const isRename = !!(originalModel && originalModel !== model);

    const ok = await window.upsertElecPartLibraryEntry(type, entry);
    if (!ok) return;
    if (isRename) await window._epLibRemoveEntry(type, originalModel);

    // 수정 중 화면에서 빠진 기존 NAS 사진은 고아로 안 남긴다 — 최선 시도, 실패해도 저장은 이미 끝났다.
    (window._epOriginalPhotoRefs || []).forEach(function(ref) {
        const stillThere = uploaded.some(function(im) { return im.nasFolder === ref.nasFolder && im.nasName === ref.nasName; });
        if (!stillThere && window._dsDelete) window._dsDelete(ref.nasFolder, ref.nasName).catch(function () {});
    });
    window._epOriginalPhotoRefs = [];

    window.tabData = window.tabData || {};
    window.tabData.elecCompare = window.tabData.elecCompare || {};
    window.tabData.elecCompare[type] = window.tabData.elecCompare[type] || { selectedModels: [], notes: {} };
    const sel = window.tabData.elecCompare[type].selectedModels;
    if (isRename) {
        const idx = sel.indexOf(originalModel);
        if (idx !== -1) sel[idx] = model; else if (sel.indexOf(model) === -1 && sel.length < 10) sel.push(model);
        window.epLogChange(type, originalModel, _en ? 'Library key' : '라이브러리 키', originalModel, model);
    } else if (sel.indexOf(model) === -1) {
        if (sel.length >= 10) {
            alert(_en ? 'This project already has 10 items in the comparison table (maximum). It was saved to the library, but not added here — remove one first.' : '이미 이 프로젝트의 비교표에 10개(최대)가 있습니다. 라이브러리엔 저장됐지만 여기엔 추가되지 않았습니다 — 하나를 먼저 제거해주세요.');
        } else {
            sel.push(model);
            window.epLogChange(type, model, _en ? 'Comparison table' : '비교표', '-', _en ? 'Added' : '추가');
        }
    }
    const modal = document.getElementById('ep-add-modal'); if (modal) modal.style.display = 'none';
    window.renderElecCompareTab(type);
    if (window.showToast) window.showToast((_en ? '✅ Saved: ' : '✅ 저장 완료: ') + model, 'info');
};

// ─── 🔌 핀맵 보기 모달 (읽기전용) ───
window.showElecPinMapModal = async function(type, model) {
    const _en = window._currentLang === 'en';
    let modal = document.getElementById('ep-pinmap-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'ep-pinmap-modal';
        modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9300; pointer-events:none; background:none;';
        modal.innerHTML = `
        <div id="ep-pinmap-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:82vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:340px; min-height:280px;">
            <div id="ep-pinmap-drag" style="padding:13px 18px; border-bottom:1px solid #ffe08a; font-weight:bold; font-size:14px; background:#fff8e6; color:#7a5210; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab;">
                <span id="ep-pinmap-title">🔌 ${_en ? 'Pin Map' : '핀맵'}</span>
                <button onclick="document.getElementById('ep-pinmap-modal').style.display='none'" title="닫기" data-i18n-title="close" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; display:flex; align-items:center; justify-content:center; transition:0.15s;">✕</button>
            </div>
            <div id="ep-pinmap-body" style="padding:12px 16px; flex:1; overflow-y:auto; font-size:12px;"></div>
        </div>`;
        document.body.appendChild(modal);
        window._makeDraggable('ep-pinmap-box', 'ep-pinmap-drag');
        window._bindClickToFront('ep-pinmap-modal');
        modal.onclick = function() { modal.style.display = 'none'; };
    }
    modal.style.display = 'block';
    window.bringModalToFront('ep-pinmap-modal');
    const bodyEl = document.getElementById('ep-pinmap-body');
    bodyEl.innerHTML = `<div style="text-align:center; color:#999; padding:20px;">${_en ? 'Loading…' : '불러오는 중...'}</div>`;
    const lib = window._epLibCache[type] || await window.loadElecPartLibrary(type);
    const entry = window.findElecPartInLibrary(lib, model);
    const titleEl = document.getElementById('ep-pinmap-title');
    if (titleEl) titleEl.textContent = '🔌 ' + escapeHtml((entry && window._epPartNameOf(entry.specs)) || model);
    const connectors = (entry && Array.isArray(entry.connectors)) ? entry.connectors : [];
    if (!connectors.length) {
        bodyEl.innerHTML = `<div style="color:#888; padding:10px 0;">${_en ? 'No pin map extracted for this item.' : '이 항목에서 추출된 핀맵이 없습니다.'}</div>`;
        return;
    }
    let html = '';
    connectors.forEach(function(conn) {
        html += `<div style="font-weight:bold; color:#2c5f8a; margin:10px 0 4px;">${escapeHtml(conn.name || '')} ${conn.role ? '· ' + escapeHtml(conn.role) : ''} ${conn.model ? '<span style="color:#888; font-weight:normal;">(' + escapeHtml(conn.model) + ')</span>' : ''}</div>`;
        html += `<table style="width:100%; border-collapse:collapse; font-size:11.5px;"><thead><tr>
            <th style="border:1px solid #e9ecef; padding:3px 6px; background:#f4f6f8;">PIN NO.</th>
            <th style="border:1px solid #e9ecef; padding:3px 6px; background:#f4f6f8;">Symbol</th>
            <th style="border:1px solid #e9ecef; padding:3px 6px; background:#f4f6f8;">Description</th>
            </tr></thead><tbody>`;
        (conn.pins || []).forEach(function(p) {
            html += `<tr><td style="border:1px solid #e9ecef; padding:3px 6px; text-align:center;">${escapeHtml(p.no || '')}</td>
                <td style="border:1px solid #e9ecef; padding:3px 6px; text-align:center;">${escapeHtml(p.symbol || '')}</td>
                <td style="border:1px solid #e9ecef; padding:3px 6px;">${escapeHtml(p.desc || '')}</td></tr>`;
        });
        html += '</tbody></table>';
    });
    bodyEl.innerHTML = html;
};

// ─── Summary 주요자재 CONVERTER 행 🔍 버튼 → 전기부품 스펙 미리보기 모달 (showPanelSpecModal과 동일 패턴) ───
// 💡 [2026-09-01 신규] codeHint(ktk pn) — 검색에만 쓰고, "찾지 못했을 때"의 표시/재추출용 식별자로만
//    보조적으로 쓴다(찾았을 때의 비교표 등록/핀맵 등은 이미 entry.model을 쓰고 있어서 그대로 안전함).
window.showElecPartSpecModal = async function(type, model, codeHint) {
    const _en = window._currentLang === 'en';
    const cfg = window.ELEC_PART_TYPES[type];
    let modal = document.getElementById('ep-spec-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'ep-spec-modal';
        modal.style.cssText = 'display:none; position:fixed; inset:0; z-index:9300; pointer-events:none; background:none;';
        modal.innerHTML = `
        <div id="ep-spec-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; background:#fff; border-radius:10px; width:var(--modal-w-md); max-width:92vw; max-height:82vh; display:flex; flex-direction:column; box-shadow:0 8px 32px rgba(0,0,0,0.22); top:50%; left:50%; transform:translate(-50%,-50%); resize:both; overflow:hidden; min-width:320px; min-height:300px;">
            <div id="ep-spec-drag" style="padding:13px 18px; border-bottom:1px solid #ffe08a; font-weight:bold; font-size:14px; background:#fff8e6; color:#7a5210; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; align-items:center; cursor:grab;">
                <span id="ep-spec-title">⚡ ${_en ? 'Elec Part Spec' : '전기부품 스펙'}</span>
                <button onclick="document.getElementById('ep-spec-modal').style.display='none'" title="닫기" data-i18n-title="close" onmouseover="this.style.background='var(--modal-icon-hover-bg)'; this.style.borderColor='#adb5bd';" onmouseout="this.style.background='var(--modal-icon-bg)'; this.style.borderColor='var(--modal-icon-border)';" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); font-size:16px; cursor:pointer; width:28px; height:28px; padding:0; display:flex; align-items:center; justify-content:center; transition:0.15s;">✕</button>
            </div>
            <div id="ep-spec-body" style="padding:12px 16px; flex:1; overflow-y:auto; font-size:12px;"></div>
        </div>`;
        document.body.appendChild(modal);
        window._makeDraggable('ep-spec-box', 'ep-spec-drag');
        window._bindClickToFront('ep-spec-modal');
        modal.onclick = function() { modal.style.display = 'none'; };
    }
    modal.style.display = 'block';
    window.bringModalToFront('ep-spec-modal');
    const titleEl = document.getElementById('ep-spec-title');
    if (titleEl) titleEl.textContent = cfg.icon + ' ' + cfg.label + ' ' + (_en ? 'Spec' : '스펙');
    const bodyEl = document.getElementById('ep-spec-body');
    bodyEl.innerHTML = `<div style="text-align:center; color:#999; padding:20px;">${_en ? 'Loading…' : '불러오는 중...'}</div>`;
    const lib = await window.loadElecPartLibrary(type);
    // 💡 ktk pn(codeHint)이 있으면 "코드_이름"으로 합쳐서 검색 — findElecPartInLibrary도 PANEL과 동일하게
    //    _epFlexibleFind로 코드/이름을 분리 대조하므로 이 조합만으로 ktk pn도 검색 근거가 된다.
    const searchQuery = codeHint ? (codeHint + (model ? '_' + model : '')) : model;
    const entry = searchQuery ? window.findElecPartInLibrary(lib, searchQuery) : null;
    const model_display = model || codeHint || '';
    if (!entry) {
        // 💡 Panel Compare의 showPanelSpecModal과 동일한 자리 — 값이 비어있든(설명 미입력) 라이브러리에
        //    없는 값이든, 여기선 똑같이 "붙여넣어 AI로 추출" 흐름(elecCompareReextract)으로 이어준다.
        bodyEl.innerHTML = `
            <div style="font-size:13px; font-weight:bold; margin-bottom:8px;">${model_display ? escapeHtml(model_display) : (_en ? '(No description entered)' : '(설명 미입력)')}</div>
            <div style="color:#888; margin-bottom:14px;">${model_display
                ? (_en ? `No spec has been extracted for "${model_display}" yet.` : `"${model_display}"의 스펙이 아직 추출되지 않았습니다.`)
                : (_en ? 'Not extracted yet — search the library or extract a new one below.' : '아직 추출된 스펙이 없습니다 — 아래에서 라이브러리를 검색하거나 새로 추출하세요.')}</div>
            <button onclick="document.getElementById('ep-spec-modal').style.display='none'; window.elecCompareReextract(${escapeHtml(JSON.stringify(type))}, ${escapeHtml(JSON.stringify(model_display))});" onmouseover="this.style.background='#cfe6fa'; this.style.borderColor='#7fb0dd';" onmouseout="this.style.background='#e8f4fd'; this.style.borderColor='#a5c8f0';" style="padding:8px 14px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; cursor:pointer; font-weight:bold; transition:background .15s, border-color .15s;">🤖 ${_en ? 'Paste spec text & extract with AI' : '스펙 텍스트 붙여넣고 AI로 추출'}</button>
        `;
        return;
    }
    const ec = (window.tabData && window.tabData.elecCompare && window.tabData.elecCompare[type]) || { selectedModels: [] };
    const inCompare = (ec.selectedModels || []).indexOf(entry.model) !== -1;
    const partName = window._epPartNameOf(entry.specs) || entry.model;
    const brand = (entry.specs && entry.specs['Brand'] && entry.specs['Brand'] !== '-') ? entry.specs['Brand'] : '';
    let html = `<div style="font-size:13px; font-weight:bold; margin-bottom:2px;">${escapeHtml(partName)}</div>
        <div style="color:#888; margin-bottom:8px;">${escapeHtml(brand)}</div>`;
    if (Array.isArray(entry.images) && entry.images.length && entry.images[0] && entry.images[0].data) {
        html += `<img src="${entry.images[0].data}" style="max-width:160px; max-height:110px; border:1px solid #ced4da; border-radius:4px; margin-bottom:8px; display:block; object-fit:cover;">`;
    }
    html += `<div style="margin:10px 0;">
            ${inCompare
                ? `<span style="color:#2f9e44; font-weight:bold;">✓ ${_en ? 'Already in this project\'s comparison table' : '이 프로젝트 비교표에 있음'}</span>`
                : `<button onclick="window.elecCompareAddFromLibrary(${escapeHtml(JSON.stringify(type))}, ${escapeHtml(JSON.stringify(entry.model))}); document.getElementById('ep-spec-modal').style.display='none';" onmouseover="this.style.background='#c9ecd3'; this.style.borderColor='#7cc494';" onmouseout="this.style.background='#e6f6ea'; this.style.borderColor='#a8dab8';" style="padding:6px 12px; background:#e6f6ea; color:#1f7a3d; border:1px solid #a8dab8; border-radius:6px; cursor:pointer; font-weight:bold; transition:background .15s, border-color .15s;">➕ ${_en ? 'Add to comparison table' : '비교표에 추가'}</button>`}
        </div>
        <div style="font-size:10px; color:#aaa; margin-bottom:8px;">${_en ? 'Updated' : '갱신'}: ${escapeHtml(entry.updatedAt ? new Date(entry.updatedAt).toLocaleString() : '-')}</div>`;
    (cfg.schema || []).forEach(function(sec) {
        let secHtml = '';
        sec.fields.forEach(function(f) {
            const label = f[0];
            const v = (entry.specs && entry.specs[label] != null && entry.specs[label] !== '') ? entry.specs[label] : '-';
            if (v === '-') return; // 미리보기는 값이 있는 항목만 (한눈에 보기 편하게)
            secHtml += `<div style="display:flex; gap:6px; padding:2px 0;"><span style="flex:0 0 170px; color:#777;">${escapeHtml(label)}</span><span style="flex:1;">${escapeHtml(String(v))}</span></div>`;
        });
        if (secHtml) html += `<div style="font-weight:bold; color:#7a5210; margin-top:8px; padding:3px 0; border-top:1px solid #eee;">[${escapeHtml(sec.section)}]</div>` + secHtml;
    });
    if (Array.isArray(entry.connectors) && entry.connectors.length) {
        html += `<div style="margin-top:10px;"><button onclick="window.showElecPinMapModal(${escapeHtml(JSON.stringify(type))}, ${escapeHtml(JSON.stringify(entry.model))})" class="ep-theme-hover-btn" style="padding:5px 10px; background:#e8f4fd; border:1px solid #a5c8f0; color:#1a4f7a; border-radius:5px; cursor:pointer; font-size:11.5px; transition:background .15s, border-color .15s;">🔌 ${_en ? 'View pin map' : '핀맵 보기'}</button></div>`;
    }
    bodyEl.innerHTML = html;
};

// 💡 비교표 헤더/핀맵 버튼 — 표가 innerHTML로 통째로 다시 그려지므로 전역 위임 클릭으로 한 번만 바인딩.
document.addEventListener('click', function(e) {
    const rm = e.target.closest('[data-ep-remove]');
    if (rm) { const parts = rm.dataset.epRemove.split('|'); window.elecCompareRemove(parts[0], parts.slice(1).join('|')); return; }
    const re = e.target.closest('[data-ep-reextract]');
    if (re) { const parts = re.dataset.epReextract.split('|'); window.elecCompareReextract(parts[0], parts.slice(1).join('|')); return; }
    const ed = e.target.closest('[data-ep-edit]');
    if (ed) { const parts = ed.dataset.epEdit.split('|'); window.elecCompareOpenEditModal(parts[0], parts.slice(1).join('|')); return; }
    const pm = e.target.closest('[data-ep-pinmap]');
    if (pm) { const parts = pm.dataset.epPinmap.split('|'); window.showElecPinMapModal(parts[0], parts.slice(1).join('|')); return; }
});

// ── Elec Parts 탭 변경이력 (토글/기록/렌더링/삭제) — Panel Compare와 동일 패턴, type별로 기록 ──
window.epToggleHistoryBox = function(type) {
    const body = document.getElementById('ep-' + type + '-history-body');
    const icon = document.getElementById('ep-' + type + '-history-toggle-icon');
    if (!body) return;
    const isOpen = body.style.display !== 'none';
    body.style.display = isOpen ? 'none' : 'block';
    if (icon) icon.textContent = isOpen ? '▶' : '▼';
    if (!isOpen) window.epRenderHistoryTable(type);
};
window.epLogChange = function(type, rowLabel, field, oldVal, newVal) {
    if (String(oldVal || '') === String(newVal || '')) return;
    window.tabData = window.tabData || {};
    window.tabData.elecCompareChangeLog = window.tabData.elecCompareChangeLog || {};
    window.tabData.elecCompareChangeLog[type] = window.tabData.elecCompareChangeLog[type] || [];
    window.tabData.elecCompareChangeLog[type].push({
        time: new Date().toLocaleString('ko-KR'),
        userName: window.currentUserName || '비로그인',
        row: rowLabel, field: field, oldVal: oldVal, newVal: newVal
    });
};
window.epRenderHistoryTable = function(type) {
    const table = document.getElementById('ep-' + type + '-history-table');
    if (!table) return;
    const logs = (window.tabData && window.tabData.elecCompareChangeLog && window.tabData.elecCompareChangeLog[type]) || [];
    const _hisEn = window._currentLang === 'en';
    if (!logs.length) { table.innerHTML = '<tr><td style="padding:10px; color:#999;">' + (_hisEn ? 'No change history.' : '수정 이력이 없습니다.') + '</td></tr>'; return; }
    let html = '<thead><tr>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Time' : '시간') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Editor' : '수정자') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Item / Field' : '항목') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Field' : '필드') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Before' : '변경 전') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'After' : '변경 후') + '</th>'
        + '</tr></thead><tbody>';
    logs.slice().reverse().forEach(function(log) {
        html += '<tr><td style="padding:4px 8px; color:#6c757d;">' + log.time + '</td>'
            + '<td style="padding:4px 8px; font-weight:bold; color:#0056b3;">' + (log.userName || (_hisEn ? 'Unknown' : '알 수 없음')) + '</td>'
            + '<td style="padding:4px 8px; font-weight:bold;">' + (log.row || '') + '</td>'
            + '<td style="padding:4px 8px;"><span class="badge" style="background:#e7f1ff; color:#0056b3;">' + (log.field || '') + '</span></td>'
            + '<td style="padding:4px 8px; color:#c92a2a;">' + (log.oldVal || '-') + '</td>'
            + '<td style="padding:4px 8px; color:#2f9e44;">' + (log.newVal || '-') + '</td></tr>';
    });
    html += '</tbody>';
    table.innerHTML = html;
};
// 📜 수정이력 구간 삭제 — 공용 엔진(js/04i HISTORY_SCOPES)으로 위임.
window.deleteEpHistoryByDateRange = function(type) { return window.deleteHistoryByScope('ep', type); };

// ── 엑셀로 내보내기 (Panel Compare의 exportPanelCompareToExcel과 동일 패턴) ──
window.exportElecCompareToExcel = async function(type) {
    const _en = window._currentLang === 'en';
    const cfg = window.ELEC_PART_TYPES[type];
    const ec = (window.tabData && window.tabData.elecCompare && window.tabData.elecCompare[type]) || { selectedModels: [] };
    const models = (ec.selectedModels || []).slice(0, 10);
    if (!models.length) { alert(_en ? 'No items in the comparison table yet.' : '비교표에 항목이 없습니다.'); return; }
    const lib = await window.loadElecPartLibrary(type);
    const entries = models.map(function(m) { return window.findElecPartInLibrary(lib, m); });
    const notes = ec.notes || {};

    const aoa = [];
    aoa.push(['Comparison table'].concat(models).concat(['Note']));
    (cfg.schema || []).forEach(function(sec) {
        aoa.push(['[' + sec.section + ']'].concat(models.map(function() { return ''; })).concat(['']));
        sec.fields.forEach(function(f) {
            const label = f[0];
            const row = [label];
            entries.forEach(function(entry) {
                const v = (entry && entry.specs && entry.specs[label] != null && entry.specs[label] !== '') ? entry.specs[label] : '-';
                row.push(String(v));
            });
            row.push(notes[label] || '');
            aoa.push(row);
        });
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 26 }].concat(models.map(function() { return { wch: 22 }; })).concat([{ wch: 24 }]);

    const sectionRowIdx = [];
    let rPtr = 1;
    (cfg.schema || []).forEach(function(sec) { sectionRowIdx.push(rPtr); rPtr += 1 + sec.fields.length; });

    const range = XLSX.utils.decode_range(ws['!ref']);
    const thinBorder = { style: 'thin', color: { rgb: 'DDDDDD' } };
    for (let ri = 0; ri <= range.e.r; ri++) {
        const isHeader = ri === 0;
        const isSection = sectionRowIdx.indexOf(ri) !== -1;
        for (let ci = 0; ci <= range.e.c; ci++) {
            const cell = ws[XLSX.utils.encode_cell({ r: ri, c: ci })];
            if (!cell) continue;
            cell.s = {
                font: { name: '맑은 고딕', sz: 10, bold: isHeader || isSection, color: { rgb: isSection ? '7A5210' : (isHeader ? '333333' : '1F2937') } },
                fill: isSection ? { patternType: 'solid', fgColor: { rgb: 'FFF8E6' } } : (isHeader ? { patternType: 'solid', fgColor: { rgb: window._cpXlsxRole('headerTint') } } : undefined),
                alignment: { vertical: 'center', horizontal: ci === 0 ? 'left' : 'center', wrapText: true },
                border: { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder }
            };
        }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, cfg.label.substring(0, 28));
    const fileName = (window.driveSaveFilenameStr || window.exportFilenameStr || cfg.label) + '_' + cfg.label + '_비교표.xlsx';
    XLSX.writeFile(wb, fileName);
};

// ── Summary 탭 변경이력 (토글/기록/렌더링/삭제) — Brief SPEC/M.C Table과 동일 패턴 ──
window.sumToggleHistoryBox = function() {
    const body = document.getElementById('sum-history-body');
    const icon = document.getElementById('sum-history-toggle-icon');
    if (!body) return;
    const isOpen = body.style.display !== 'none';
    body.style.display = isOpen ? 'none' : 'block';
    if (icon) icon.textContent = isOpen ? '▶' : '▼';
    if (!isOpen && window.sumRenderHistoryTable) window.sumRenderHistoryTable();
};

window.sumLogChange = function(rowLabel, field, oldVal, newVal) {
    if (String(oldVal || '') === String(newVal || '')) return;
    window.tabData = window.tabData || {};
    window.tabData.sumChangeLog = window.tabData.sumChangeLog || [];
    window.tabData.sumChangeLog.push({
        time: new Date().toLocaleString('ko-KR'),
        userName: window.currentUserName || '비로그인',
        row: rowLabel, field: field, oldVal: oldVal, newVal: newVal
    });
};

window.sumRenderHistoryTable = function() {
    const table = document.getElementById('sum-history-table');
    if (!table) return;
    const logs = (window.tabData && window.tabData.sumChangeLog) || [];
    if (!logs.length) { table.innerHTML = '<tr><td style="padding:10px; color:#999;">' + (window._currentLang === 'en' ? 'No change history.' : '수정 이력이 없습니다.') + '</td></tr>'; return; }
    const _hisEn = window._currentLang === 'en';
    let html = '<thead><tr>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Time' : '시간') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Editor' : '수정자') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Item' : '항목') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Field' : '필드') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'Before' : '변경 전') + '</th>'
        + '<th style="padding:4px 8px;">' + (_hisEn ? 'After' : '변경 후') + '</th>'
        + '</tr></thead><tbody>';
    logs.slice().reverse().forEach(function(log) {
        html += '<tr><td style="padding:4px 8px; color:#6c757d;">' + log.time + '</td>'
            + '<td style="padding:4px 8px; font-weight:bold; color:#0056b3;">' + (log.userName || (_hisEn ? 'Unknown' : '알 수 없음')) + '</td>'
            + '<td style="padding:4px 8px; font-weight:bold;">' + (log.row || '') + '</td>'
            + '<td style="padding:4px 8px;"><span class="badge" style="background:#e7f1ff; color:#0056b3;">' + (log.field || '') + '</span></td>'
            + '<td style="padding:4px 8px; color:#c92a2a;">' + (log.oldVal || '-') + '</td>'
            + '<td style="padding:4px 8px; color:#2f9e44;">' + (log.newVal || '-') + '</td></tr>';
    });
    html += '</tbody>';
    table.innerHTML = html;
};

// 📜 수정이력 구간 삭제 — 공용 엔진(js/04i HISTORY_SCOPES)으로 위임.
window.deleteSumHistoryByDateRange = function() { return window.deleteHistoryByScope('sum'); };

// 💡 Summary 입력칸 변경 감지 (탭 전체에 이벤트 위임 — 필드별 data-field 구조가 제각각이라 유형별로 라벨을 찾아냄)
(function() {
    const wrap = document.getElementById('tab-summary');
    if (!wrap) return;

    const findFieldLabel = function(el) {
        // 1) 마일스톤 표 (data-stage 보유)
        if (el.dataset && el.dataset.stage) {
            const rowType = el.closest('#sum-milestone-body-actual') ? '실적' : '계획';
            return { row: el.dataset.stage, field: rowType };
        }
        // 2) 멤버-3 (자유 추가, data-idx + data-field 보유)
        if (el.dataset && el.dataset.idx !== undefined && el.dataset.field) {
            const group = el.closest('.concept-grid') || el.parentElement;
            const roleInput = group ? group.querySelector('[data-idx="' + el.dataset.idx + '"][data-field="role"]') : null;
            const roleName = (roleInput && roleInput.value) ? roleInput.value : ('인원 ' + (Number(el.dataset.idx) + 1));
            const fieldLabel = { role: '역할', name: '이름', email: '이메일' }[el.dataset.field] || el.dataset.field;
            return { row: roleName, field: fieldLabel };
        }
        // 3) 멤버-1/2 (고정 3열: 역할라벨 input / 이름 input / 이메일 input)
        const memGrid = el.closest('.concept-grid-mem');
        if (memGrid) {
            const children = Array.prototype.filter.call(memGrid.children, function(c) { return c.tagName === 'INPUT'; });
            const idx = children.indexOf(el);
            if (idx !== -1) {
                const groupStart = Math.floor(idx / 3) * 3;
                const roleInput = children[groupStart];
                const roleName = (roleInput && roleInput.value) ? roleInput.value : '담당자';
                const fieldLabel = idx % 3 === 0 ? '역할명' : (idx % 3 === 1 ? '이름' : '이메일');
                return { row: roleName, field: fieldLabel };
            }
        }
        // 4) 일반 <label> 형제가 있는 입력칸
        const prev = el.previousElementSibling;
        if (prev && prev.tagName === 'LABEL') {
            const section = el.closest('.concept-section');
            const h3 = section ? section.querySelector('h3') : null;
            return { row: h3 ? h3.textContent.trim() : '프로젝트 개요', field: prev.textContent.trim() };
        }
        // 5) 그 외 (예: 추진 배경 textarea) — 가장 가까운 h3를 항목명으로 사용
        const section2 = el.closest('.concept-section');
        const h3b = section2 ? section2.querySelector('h3') : null;
        return { row: h3b ? h3b.textContent.trim() : 'Summary', field: el.id || '내용' };
    };

    window._sumFieldLabel = findFieldLabel;   // ✍️ js/103 '수정·확인' 칸이 이력 줄을 같은 규칙으로 찾는다
    wrap.addEventListener('focusin', function(e) {
        const el = e.target;
        if (!el.matches || !el.matches('input[type="text"], input[type="email"], textarea')) return;
        el.dataset._histOld = el.value;
    });
    wrap.addEventListener('change', function(e) {
        const el = e.target;
        if (!el.matches || !el.matches('input[type="text"], input[type="email"], textarea')) return;
        const oldVal = el.dataset._histOld !== undefined ? el.dataset._histOld : '';
        if (String(oldVal) === String(el.value)) return;
        const info = findFieldLabel(el);
        window.sumLogChange(info.row, info.field, oldVal, el.value);
        el.dataset._histOld = el.value;
    });
})();


// ✏️ [2026-12-17 사용자 요청 "연필을 안 누르고 SPEC 칸에서 바로"] 비교표 값 칸을 누르면 그 자리에서 고친다(PANEL 포함 전 구분).
//   Enter·다른 곳 누르기 = 저장, Shift+Enter = 줄바꿈, Esc = 취소. 글자를 끌어 고르면 안 열린다.
//   ⚠️ 값은 이 프로젝트 것이 아니라 **팀 공용 라이브러리**라, 쓰기 직전에 최신본을 다시 읽어 그 항목 하나만 바꾸고,
//      그 사이 남이 같은 칸을 바꿨으면 덮지 않는다. 저장은 차례로(연달아 고쳐도 서로 안 덮게).
window.SPEC_CELL_EDIT = { locked: ['Item Code', 'Part Name', 'PBA Name', 'Panel Model'] };   // 부품을 찾는 열쇠가 되는 항목 — ✏️ 창에서만
(function () { const st = document.createElement('style'); st.textContent = 'td[data-sp-cell]{cursor:text} td[data-sp-cell]:hover{box-shadow:inset 0 0 0 1px var(--ui-accent, #00707d)} @media print{td[data-sp-cell]{box-shadow:none!important}}'; document.head.appendChild(st); })();
window._spCellAttr = function (type, model, field) {
    const en = window._currentLang === 'en', lock = window.SPEC_CELL_EDIT.locked.indexOf(field) !== -1;
    return ' ' + (lock ? 'data-sp-lock' : 'data-sp-cell') + '="' + escapeHtml(JSON.stringify([type, model, field])) + '" title="'
        + (lock ? (en ? 'Identifies the part — change it with ✏️' : '부품을 찾는 기준 값이라 ✏️ 창에서만 고칩니다')
                : (en ? 'Click to edit — shared with the whole team' : '누르면 바로 수정 — 팀 공용 값이라 다른 프로젝트에도 보입니다')) + '"';
};
window._spSaveCell = function (type, model, field, shown, value) {
    const run = async function () {
        const en = window._currentLang === 'en', panel = type === 'panel', cache = window._epLibCache = window._epLibCache || {}, old = cache[type];
        const load = panel ? window.loadPanelLibrary : function () { return window.loadElecPartLibrary(type); };
        delete cache[type];
        const lib = await load(), e = panel ? window.findPanelInLibrary(lib, model) : window.findElecPartInLibrary(lib, model);
        if (!e) { if (old) cache[type] = old; return { ok: false, msg: en ? 'Could not read the latest library — not saved.' : '최신 공용 자료를 읽지 못해 저장하지 않았습니다.' }; }
        const cur = String(e.specs && e.specs[field] != null && e.specs[field] !== '' ? e.specs[field] : '-');
        if (cur.replace(/\r/g, '').trim() !== shown.trim()) return { ok: false, now: cur, msg: en ? 'Someone changed this value meanwhile — showing the latest. Please edit again.' : '그 사이 다른 사람이 이 값을 바꿨습니다. 최신 값을 보여 드리니 확인하고 다시 고쳐 주세요.' };
        const ne = Object.assign({}, e, { specs: Object.assign({}, e.specs) });
        ne.specs[field] = value;
        if (panel && field === 'Panel Brand') ne.brand = value === '-' ? '' : value;
        const ok = await (panel ? window.upsertPanelLibraryEntry(ne) : window.upsertElecPartLibraryEntry(type, ne));
        if (!ok) return { ok: false, msg: '' };   // 이유는 저장 함수가 이미 알렸다
        // 저장 함수는 쓰기 응답을 안 본다 — 다시 읽어 정말 바뀌었을 때만 저장됐다고 한다
        const lib2 = await load(), e2 = panel ? window.findPanelInLibrary(lib2, model) : window.findElecPartInLibrary(lib2, model);
        if (!e2 || String((e2.specs || {})[field]) !== value) return { ok: false, now: e2 ? String((e2.specs || {})[field] || '-') : cur, msg: en ? 'The value was not saved.' : '값이 저장되지 않았습니다. 잠시 뒤 다시 해 주세요.' };
        if (panel) window.pcLogChange(model, field, shown, value); else window.epLogChange(type, model, field, shown, value);
        if (window._markNonGanttDirty) window._markNonGanttDirty();
        return { ok: true };
    };
    return (window._spChain = (window._spChain || Promise.resolve()).then(run, run));
};
document.addEventListener('click', function (ev) {
    const td = ev.target.closest && ev.target.closest('td[data-sp-cell]');
    if (!td || td.querySelector('textarea') || td.dataset.spBusy) return;
    if (String(window.getSelection && window.getSelection() || '').trim()) return;
    const k = JSON.parse(td.getAttribute('data-sp-cell')), shown = td.textContent, ta = document.createElement('textarea');
    let done = false;
    ta.value = shown === '-' ? '' : shown;
    ta.style.cssText = 'display:block; width:100%; box-sizing:border-box; margin:0; padding:1px 3px; border:1px solid var(--ui-accent, #00707d); border-radius:4px; font:inherit; color:inherit; text-align:inherit; resize:none; overflow:hidden;';
    const fit = function () { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; };
    td.style.minWidth = td.offsetWidth + 'px';
    td.textContent = ''; td.appendChild(ta); fit(); ta.focus(); ta.select();
    const close = function (save) {
        if (done) return;
        done = true;
        const v = ta.value.trim() || '-';
        td.style.minWidth = '';
        td.textContent = save ? v : shown;
        if (!save || v === shown) { td.textContent = shown; return; }
        td.dataset.spBusy = '1'; td.style.opacity = '0.5';
        window._spSaveCell(k[0], k[1], k[2], shown, v).catch(function (e) { return { ok: false, msg: String(e && e.message || e) }; }).then(function (r) {
            delete td.dataset.spBusy; td.style.opacity = '';
            if (!r.ok) { td.textContent = r.now != null ? r.now : shown; if (r.msg && window.showToast) window.showToast('⚠️ ' + r.msg, 'warning', 6000); return; }
            if (window.showToast) window.showToast(window._currentLang === 'en' ? 'Saved to the shared library (' + k[2] + ')' : '팀 공용 값에 저장했습니다 (' + k[2] + ')', 'success');
            if (!td.isConnected) { if (k[0] === 'panel') window.renderPanelCompareTab(); else window.renderElecCompareTab(k[0]); }
        });
    };
    ta.addEventListener('input', fit);
    ta.addEventListener('blur', function () { close(true); });
    ta.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); close(true); }
        else if (e.key === 'Escape') { e.preventDefault(); close(false); }
    });
});
