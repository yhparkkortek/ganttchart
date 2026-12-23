// 🎨 [2026-08-30] 컬러 팔레트 모달 — hex↔HSL 변환 + "원색의 hue만 뽑아서 역할별 고정 채도/명도로
//    재조합" 방식으로, 지금 청록 테마를 실제로 만들 때 썼던 값들(아래 CP_ROLES)을 그대로 공식화함.
window._cpHexToHsl = function(hex) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    const r = parseInt(hex.slice(0, 2), 16) / 255, g = parseInt(hex.slice(2, 4), 16) / 255, b = parseInt(hex.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0; const l = (max + min) / 2;
    const d = max - min;
    if (d !== 0) {
        s = d / (1 - Math.abs(2 * l - 1));
        switch (max) {
            case r: h = 60 * (((g - b) / d) % 6); break;
            case g: h = 60 * ((b - r) / d + 2); break;
            case b: h = 60 * ((r - g) / d + 4); break;
        }
    }
    if (h < 0) h += 360;
    return { h: h, s: s * 100, l: l * 100 };
};
window._cpHslToHex = function(h, s, l) {
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    const toHex = v => Math.round((v + m) * 255).toString(16).padStart(2, '0');
    return '#' + toHex(r) + toHex(g) + toHex(b);
};
// 🎨 [2026-11-26] 채도 반영 — 예전엔 고른 색의 hue 만 쓰고 채도는 역할마다 고정이라 ① 무채색(회색)을
//    못 골랐고 ② "직접 선택"에서 채도를 끌어도 아무 변화가 없었다. 이제 고른 색의 채도로 모든 역할의
//    채도를 비례해서 낮춘다(명도는 역할별 고정 그대로 — 글자 가독성은 그대로 지킨다).
//    ⚠️ 채도가 full 이상이면 k=1 → 예전과 똑같다. 기존 프리셋 8색은 전부 채도 50% 넘음(가장 낮은
//    파랑 #2c5f8a ≈52%)이라 이미 저장된 프로젝트 색은 안 바뀐다. gray 이하이면 k=0(완전 무채색) —
//    회색의 hue 는 RGB 오차에서 나온 쓰레기 값이라 조금이라도 물들이면 엉뚱한 파란빛이 돌았다.
window.CP_CHROMA = { full: 40, gray: 6 };
window._cpChroma = function(hex) {
    const s = window._cpHexToHsl(hex || '#000000').s;
    const c = window.CP_CHROMA;
    if (s <= c.gray) return 0;
    return Math.min(1, s / c.full);
};
// 역할색 한 칸 — hue 는 고른 색, 채도는 역할 채도 × k, 명도는 역할 명도
window._cpTone = function(hue, k, s, l) {
    return window._cpHslToHex(k > 0 ? hue : 0, s * k, l);
};
// 💡 지금 청록 테마 실측값(bg #e0f5f7, 헤더 #eef6f7, 테두리 #cfe3e5, 제브라B #e8f2f3,
//    진한글씨 #00707d, 호버배경 #a3d9e0, 호버테두리 #52a5af)을 역산해서 얻은 채도/명도 공식.
//    hue만 입력색에서 뽑아 쓰고 s/l은 고정값이라, 어떤 색을 골라도 "청록과 같은 파스텔 규칙"이 유지됨.
window.CP_ROLES = [
    { key: 'bg',          label: '배경(bg)', en: 'Background (bg)',        s: 58, l: 94 },
    { key: 'headerTint',  label: '헤더 / 테이블 틴트', en: 'Header / table tint', s: 41, l: 95 },
    { key: 'border',      label: '테두리', en: 'Border',           s: 26, l: 87 },
    { key: 'zebraB',      label: '제브라 B행', en: 'Zebra row B',        s: 30, l: 93 },
    { key: 'darkText',    label: '진한 텍스트', en: 'Dark text',       s: 100, l: 25 },
    { key: 'hoverBg',     label: '호버 배경(강조)', en: 'Hover background (accent)',    s: 48, l: 75 },
    { key: 'hoverBorder', label: '호버 테두리', en: 'Hover border',       s: 36, l: 51 }
];
// 🦓 [2026-11-24] Calendar 월 보기의 짝수 번째 주(8~14·22~28·36~42번째 칸) — 날짜 칸이 한 grid 에
//    평평하게 놓여 있어 줄(tr)이 없다. 다른 달·오늘 칸은 제 색을 지킨다. styles.css 에 같은 선택자.
window._calZebraSel = function () {
    var s = [];
    for (var k = 8; k <= 14; k++) s.push('.cal-body-row > .cal-day-cell:nth-child(14n+' + k + '):not(.cal-other-month):not(.cal-today)');
    return s.join(', ');
};
window.CP_CURRENT_TEAL = { bg: '#e0f5f7', headerTint: '#eef6f7', border: '#cfe3e5', zebraB: '#e8f2f3', darkText: '#00707d', hoverBg: '#a3d9e0', hoverBorder: '#52a5af' };
window.CP_CURRENT_NAV = { base: '#aedae0', hover: '#90cdd5', active: '#72c0ca', text: '#00636e' };
// 💡 [2026-08-30 버그 수정] 회색 계열(#495057)이 있었는데, 이 팔레트 도구는 "원색의 색상환 각도(hue)만
// 뽑아서 재조합"하는 방식이라 무채색(회색)은 hue 자체가 없어서(R/G/B가 거의 같음) RGB의 미세한 오차로
// 엉뚱한 hue(파란빛)가 뽑혀 나갔음 — 애초에 이 방식으로는 "무채색 테마"를 표현할 수 없어 프리셋에서 제외.
// 🎨 [2026-11-26] 8색 → 24색. 테마는 "색상(hue) + 채도 비율(k)" 두 값으로만 정해지므로(명도는 역할별
//    고정) 같은 hue·같은 k 인 색은 화면이 똑같다 — 그래서 유채색은 hue 가 겹치지 않게 골랐고, 무채색·
//    저채도는 k 가 서로 다르게 골랐다(검정·회색·흰색은 전부 k=0 이라 하나만 둔다).
//    ⚠️ 옛 8색은 hex 그대로 들어 있다 — 저장된 테마와 같은 원이 계속 표시되고, 청록(#00707d)은
//    "원래대로 되돌리기" 구분(openColorPaletteModal)에 쓰인다.
window.CP_PRESET_DEFS = [
    { hex: '#e03131', ko: '빨강', en: 'Red' },
    { hex: '#f4511e', ko: '주홍', en: 'Vermilion' },
    { hex: '#e67e22', ko: '주황', en: 'Orange' },
    { hex: '#f59f00', ko: '호박', en: 'Amber' },
    { hex: '#f1c40f', ko: '노랑', en: 'Yellow' },
    { hex: '#c0ca33', ko: '올리브', en: 'Olive' },
    { hex: '#82c91e', ko: '라임', en: 'Lime' },
    { hex: '#5cb82e', ko: '연두', en: 'Yellow green' },
    { hex: '#2f9e44', ko: '초록', en: 'Green' },
    { hex: '#12b886', ko: '민트', en: 'Mint' },
    { hex: '#00707d', ko: '청록', en: 'Teal' },
    { hex: '#1aa3d9', ko: '하늘', en: 'Sky' },
    { hex: '#2c5f8a', ko: '파랑', en: 'Blue' },
    { hex: '#3b5bdb', ko: '코발트', en: 'Cobalt' },
    { hex: '#4a4fd8', ko: '남색', en: 'Indigo' },
    { hex: '#6f42c1', ko: '보라', en: 'Violet' },
    { hex: '#9c36b5', ko: '자주', en: 'Purple' },
    { hex: '#c2369e', ko: '마젠타', en: 'Magenta' },
    { hex: '#d6336c', ko: '분홍', en: 'Pink' },
    { hex: '#808080', ko: '회색(무채색)', en: 'Gray (neutral)' },
    { hex: '#5c6b7a', ko: '슬레이트', en: 'Slate' },
    { hex: '#8a7f72', ko: '웜그레이', en: 'Warm gray' },
    { hex: '#8d6e63', ko: '브라운', en: 'Brown' },
    { hex: '#9c7a8f', ko: '모브', en: 'Mauve' }
];
window.CP_PRESETS = window.CP_PRESET_DEFS.map(function(d) { return d.hex; });
// 💡 [2026-08-31 신규] 프로젝트에 저장된 테마색이 없을 때(=새 프로젝트, 또는 아직 팔레트를 한 번도
//    안 건드린 프로젝트) 적용할 기본값 — 기존엔 이게 없어서 "아무 것도 안 하면" HTML/CSS에 하드코딩된
//    청록(#00707d)이 그대로 보였다. 청록 → 파랑 프리셋으로 기본값을 바꾼다(아래 _cpApplyStoredTheme 참고).
// 🎨 [2026-11-30 사용자 요청 "팔레트 디폴트 색상 웜그레이로"] 파랑(#2c5f8a, 연한 바탕이 하늘색으로 보였다) → 웜그레이 프리셋.
//    저장된 테마색이 없는 프로젝트·프로젝트를 열기 전 화면에만 해당 — 색을 골라 저장한 프로젝트는 그대로다.
window.CP_DEFAULT_HEX = '#8a7f72';

window._cpSwatch = function(hex, label) {
    const textColor = (window._cpHexToHsl(hex).l < 55) ? '#fff' : '#333';
    return '<div style="border:1px solid #e0e0e0; border-radius:8px; overflow:hidden;">'
        + '<div style="height:44px; background:' + hex + '; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:bold; color:' + textColor + ';">' + hex + '</div>'
        + '<div style="padding:5px 8px; font-size:11px; color:#555; background:#fafafa;">' + label + '</div>'
        + '</div>';
};

window._cpRenderPreview = function(hex) {
    document.getElementById('cp-custom-color').value = hex;
    document.getElementById('cp-custom-color').title = window._t('직접 선택 (' + hex + ') — 클릭하면 색상 선택기가 열립니다', 'Custom (' + hex + ') — click to open the color picker'); // 💡 별도 텍스트(cp-custom-hex) 대신 툴팁으로 통합
    const hue = window._cpHexToHsl(hex).h;
    const k = window._cpChroma(hex);
    const gen = {};
    window.CP_ROLES.forEach(r => { gen[r.key] = window._cpTone(hue, k, r.s, r.l); });
    const genNav = window._cpComputeGenNav(hue, k);
    document.getElementById('cp-preview-swatches').innerHTML = window.CP_ROLES.map(r => window._cpSwatch(gen[r.key], window._t ? window._t(r.label, r.en || r.label) : r.label)).join('')
        + window._cpSwatch(genNav.base, window._t('사이드바/상단바 배경', 'Sidebar / top bar background')) + window._cpSwatch(genNav.hover, window._t('메뉴 호버', 'Menu hover'))
        + window._cpSwatch(genNav.active, window._t('메뉴 active', 'Menu active')) + window._cpSwatch(genNav.text, window._t('메뉴 글자색', 'Menu text'));

    // 미니 미리보기 표 — 실제 청록 표(헤더/제브라/테두리/버튼 호버)와 동일한 구조
    document.getElementById('cp-preview-demo').innerHTML =
        '<div style="background:' + gen.bg + '; border:1px solid ' + gen.hoverBg + '; border-radius:8px; padding:12px;">'
        + '<div style="background:#fff; border:1px solid ' + gen.border + '; border-radius:8px; overflow:hidden;">'
        + '<table style="width:100%; border-collapse:collapse; font-size:12.5px;"><thead><tr style="background:' + gen.headerTint + '; border-bottom:2px solid ' + gen.border + ';">'
        + '<th style="padding:8px 10px; text-align:center; color:' + gen.darkText + ';">' + window._t('항목', 'Item') + '</th><th style="padding:8px 10px; text-align:center; color:' + gen.darkText + ';">' + window._t('상태', 'Status') + '</th><th style="padding:8px 10px; text-align:center; color:' + gen.darkText + ';">' + window._t('액션', 'Action') + '</th>'
        + '</tr></thead><tbody>'
        + '<tr style="background:#fff; border-bottom:1px solid ' + gen.border + ';"><td style="padding:8px 10px;">' + window._t('샘플 행 A', 'Sample row A') + '</td><td style="padding:8px 10px; text-align:center;">🟢</td><td style="padding:8px 10px; text-align:center;"><button style="padding:4px 10px; background:' + gen.bg + '; color:' + gen.darkText + '; border:1px solid ' + gen.border + '; border-radius:6px; cursor:default; font-size:11px;">' + window._t('버튼', 'Button') + '</button></td></tr>'
        + '<tr style="background:' + gen.zebraB + '; border-bottom:1px solid ' + gen.border + ';"><td style="padding:8px 10px;">' + window._t('샘플 행 B', 'Sample row B') + '</td><td style="padding:8px 10px; text-align:center;">🔴</td><td style="padding:8px 10px; text-align:center;"><button style="padding:4px 10px; background:' + gen.hoverBg + '; color:#fff; border:1px solid ' + gen.hoverBorder + '; border-radius:6px; cursor:default; font-size:11px;">' + window._t('호버 예시', 'Hover example') + '</button></td></tr>'
        + '</tbody></table></div></div>';

    // 💡 이미 "실제 페이지에 적용" 중이면(라이브 모드), 프리셋/커스텀 색을 바꿀 때마다 실제 화면도
    //    같이 즉시 갱신 — 매번 "적용" 버튼을 다시 누를 필요 없이 색상만 계속 바꿔가며 실시간 비교 가능.
    // 🐛 [버그 수정] 이 hex가 "지금 이미 적용 중인 색과 같으면" 재적용을 건너뛴다 — 안 그러면 로고를
    //    클릭해 팔레트를 열기만 해도(직접선택 칸의 기본값 '#2c5f8a'로 미리보기를 그리며) 실제 테마가
    //    조용히 그 기본값으로 바뀌고 저장 안 한 변경사항으로 표시되는 사고가 있었다(openColorPaletteModal
    //    이 이 함수를 호출할 때 그 칸 값을 지금 라이브 테마로 먼저 맞춰두므로, 아무것도 안 골랐으면
    //    hex===_cpLiveAppliedHex라 여기서 걸러진다 — 실제로 다른 색을 고르면 정상적으로 통과).
    // 🐛 [2026-09-07 버그수정] "팔레트 직접 선택 색상 스크롤(드래그)하면 엄청 느림" — 네이티브
    //    <input type="color"> 색상선택기에서 그라디언트를 드래그하면 input 이벤트가 초당 수십 번
    //    발생하는데, 그때마다 즉시(디바운스 없이) _cpApplyLive를 불렀다. _cpApplyLive는 [style*="..."]
    //    속성선택자로 문서 전체(수천 개 인라인 스타일 요소를 가진 Gantt 표 포함)를 다시 매칭하는 무거운
    //    <style> 태그를 매번 새로 주입하고, 시트 탭바까지 다시 그리고, localStorage에도 매번 쓴다 —
    //    이게 드래그 중 초당 수십 번 실행되며 브라우저를 멈추게 했다. 여기서는 디바운스(80ms)로 미뤄서
    //    드래그가 실제로 멈췄을 때만 한 번 적용되게 하고, 스와치/미리보기 표(이 함수의 위쪽 절반, 작은
    //    DOM 일부만 갱신)는 지금처럼 매 이벤트마다 즉시 갱신해 "실시간으로 보인다"는 체감은 유지한다.
    if (window._cpMarkPreset) window._cpMarkPreset(hex);   // 직접 선택으로 프리셋과 같은 색을 고르면 그 원도 표시
    if (window._cpLiveAppliedHex && hex !== window._cpLiveAppliedHex) window._cpApplyLiveDebounced(hex);
};
window._cpApplyLiveTimer = null;
window._cpApplyLiveDebounced = function(hex) {
    if (window._cpApplyLiveTimer) clearTimeout(window._cpApplyLiveTimer);
    window._cpApplyLiveTimer = setTimeout(function() {
        window._cpApplyLiveTimer = null;
        window._cpApplyLive(hex);
    }, 80);
};

// 🎨 [실제 적용] 청록 작업에 실제로 쓰인 hex 상수들을, 페이지 전체에서 "그 hex 문자열을 inline
//    style에 포함한 모든 요소"를 CSS 속성-값 선택자([style*="..."])로 찾아 !important로 새 색으로
//    덮어쓰는 방식. 수천 곳에 흩어진 인라인 색상을 하나하나 바꾸지 않고도, 실제 화면 전체에
//    (사이드바·상단바·표 헤더·제브라·테두리·버튼 호버까지) 한 번에 반영해서 진짜로 눈으로 비교 가능.
//    background-color/border-color만 건드리고(border-style이 없으면 안 보여서 안전), 텍스트 역할
//    (darkText/nav text)에는 color만 건드려서 엉뚱한 곳에 배경이 생기는 부작용을 막았다.
window._cpComputeGenNav = function(hue, k) {
    const nav = window.CP_CURRENT_NAV;
    if (k == null) k = 1;
    const T = function(ref) { const h = window._cpHexToHsl(ref); return window._cpTone(hue, k, h.s, h.l); };
    return { base: T(nav.base), hover: T(nav.hover), active: T(nav.active), text: T(nav.text) };
};
window._cpLiveAppliedHex = null;
// 💡 [2026-08-30 신규] "지금 프로젝트 파일에 실제로 저장되어 있는" 테마 색 기준값 — populateTabData
// (프로젝트 로드/시트 전환)와 저장 성공 시점마다 갱신된다. 팔레트에서 색을 이리저리 바꿔보다가
// 결국 이 값으로 돌아오면 "실제로는 아무것도 안 바뀐 것"이므로 dirty로 잡지 않기 위한 비교 기준.
window._cpSavedThemeHex = null;
window._cpApplyLive = function(hex, skipSave) {
    const hue = window._cpHexToHsl(hex).h;
    const k = window._cpChroma(hex);
    const gen = {};
    window.CP_ROLES.forEach(r => { gen[r.key] = window._cpTone(hue, k, r.s, r.l); });
    const nav = window.CP_CURRENT_NAV;
    const genNav = window._cpComputeGenNav(hue, k);

    // 💡 [2026-08-30 신규] Calendar 페이지의 "핀셋 알람"/"이번달·이번주 강조"는 테마색 그 자체가 아니라
    // 색상환 반대편(보색, hue+180°)으로 강조되도록 요청받음 — 같은 CP_ROLES 공식(S/L 고정, hue만 교체)을
    // 보색 hue에 적용해서, 어떤 테마를 고르든 항상 "테마와 대비되는" 파스텔 강조색이 자동으로 나오게 한다.
    const compHue = (hue + 180) % 360;
    const compGen = {};
    // ⚠️ 보색 강조는 채도를 줄이지 않는다 — 무채색 테마에서도 핀셋 알람·이번주 강조는 눈에 띄어야 한다
    //    (회색 테마의 hue 는 0 으로 두므로 보색은 청록 계열이 된다).
    window.CP_ROLES.forEach(r => { compGen[r.key] = window._cpHslToHex(k > 0 ? compHue : 180, r.s, r.l); });

    const logoHsl = window._cpHexToHsl('#00a1b6');
    const genLogo = window._cpTone(hue, k, logoHsl.s, logoHsl.l);

    // 🐛 [버그 수정] 처음엔 hex 하나당 [style*="그 hex"] 한 줄로 배경/테두리를 한꺼번에 덮어썼는데,
    // 한 요소의 style 문자열 안에 "배경용 hex"와 "테두리용 hex"가 같이 들어있으면(예:
    // style="background:#e0f5f7; border-color:#a3d9e0;") 두 규칙이 전부 매치되면서 나중 규칙이
    // background-color까지 덮어써 버려 엉뚱한(너무 진한) 색이 배경에 칠해지는 사고가 있었다.
    // → 이제 "background:HEX"/"background-color:HEX"처럼 프로퍼티까지 포함한 문자열로 매치해서,
    // 그 hex가 실제로 배경으로 쓰인 경우에만 배경을, 테두리로 쓰인 경우에만 테두리를 바꾸도록 분리.
    const bgRoles = [
        [window.CP_CURRENT_TEAL.bg, gen.bg], [window.CP_CURRENT_TEAL.headerTint, gen.headerTint],
        [window.CP_CURRENT_TEAL.zebraB, gen.zebraB], [window.CP_CURRENT_TEAL.hoverBg, gen.hoverBg],
        [nav.base, genNav.base], [nav.hover, genNav.hover], [nav.active, genNav.active]
    ];
    const borderRoles = [
        [window.CP_CURRENT_TEAL.border, gen.border], [window.CP_CURRENT_TEAL.hoverBorder, gen.hoverBorder],
        [window.CP_CURRENT_TEAL.hoverBg, gen.hoverBg] // hoverBg(#a3d9e0)는 버튼 배경으로도, 박스 테두리로도 둘 다 쓰임
    ];
    // 💡 [2026-08-30 추가] "변경 이력 확인" 헤더 라벨(gantt/addr/summary/M.C Table/Brief SPEC/Panel
    // Compare/Elec Parts 등 8곳)을 비롯해 모달 제목·섹션 라벨 40여 곳이 청록 전환 이전부터 쓰던 옛
    // 원색 파랑(#2c5f8a)을 텍스트 색으로 그대로 쓰고 있어서, 팔레트로 어떤 테마를 골라도 이 글자들만
    // 안 바뀌는 문제가 있었다 — darkText 역할과 같은 의미(강조 텍스트)이므로 같이 매핑.
    const textRoles = [[window.CP_CURRENT_TEAL.darkText, gen.darkText], ['#2c5f8a', gen.darkText], [nav.text, genNav.text]];

    let css = '';
    // 💡 [2026-08-30] .concept-section(서브 카드 박스 전부의 공용 클래스)의 기본 테두리(#cfe3e5, border
    // 역할)는 클래스 규칙이라 인라인 매칭으로는 안 잡힘 — 각 페이지의 "프로젝트 멤버/주요자재/제품 사진"
    // 등 흰 카드 테두리가 전부 이걸 씀. 반드시 아래 배경/테두리 속성-매칭 규칙들보다 "먼저" 선언해서,
    // 바깥쪽 큰 박스처럼 인라인으로 다른 테두리색(hoverBg 역할)을 따로 가진 경우엔 나중에 나오는
    // 더 구체적인 규칙이 이걸 덮어쓰도록 순서를 지킨다(동일 특이도라 나중 규칙이 이김).
    css += '.concept-section { border-color: ' + gen.border + ' !important; }\n'
        + '.concept-section:hover:not(.summary-outer-box) { border-color: ' + gen.hoverBorder + ' !important; }\n'
        + '#sum-history-box:hover { border-color: ' + gen.border + ' !important; box-shadow: none !important; }\n'
        + '.concept-grid label { border-color: ' + gen.border + ' !important; }\n'
        + '.concept-grid label:hover, .concept-grid input:hover, .concept-grid textarea:hover, #sum-background:hover { border-color: ' + gen.hoverBorder + ' !important; background-color: ' + gen.headerTint + ' !important; }\n'
        + '.concept-grid input, .concept-grid textarea { border-color: ' + gen.border + ' !important; }\n'
        + '#sum-milestone-body input.u-input, #sum-milestone-body-actual input.u-input { border-color: ' + gen.border + ' !important; }\n'
        // 💡 페이지 제목 옆 액션 버튼들(.action-btn: 인쇄/펼치기/MVD/R1/VS 등) 공용 호버가 옛날 원색
        // 파랑(#2c5f8a)으로 박혀 있어서 페이지마다 "제목 버튼 호버만 테마 미적용"으로 보였던 부분.
        + '.action-btn:hover { background-color: ' + gen.hoverBg + ' !important; border-color: ' + gen.hoverBorder + ' !important; color: ' + gen.darkText + ' !important; }\n'
        // 💡 [2026-08-30 되돌림] 점선 안쪽 배경은 사진이 없을 때도 항상 흰 종이처럼 보이도록 고정 흰색으로
        // 유지 요청 — 테마가 바뀌어도 이 배경만은 건드리지 않고 테두리 색만 테마를 따름.
        + '.prod-img-slot { border-color: ' + gen.hoverBg + ' !important; background: #fff !important; }\n'
        + '.prod-img-slot:hover { border-color: ' + gen.hoverBorder + ' !important; }\n'
        // 💡 [2026-08-30 추가] Gantt 메인 표를 감싸는 .container(외곽 테두리+배경, 그 안에 표와
        // "변경 이력 확인" 박스가 같이 들어있음)도 클래스 규칙이라 인라인 매칭이 안 잡아서 항상 청록으로
        // 박혀 있었음.
        + '.container { border-color: ' + gen.hoverBg + ' !important; background: ' + gen.bg + ' !important; }\n';
    // 🐛 [버그 수정] onmouseover/onmouseout처럼 JS가 el.style.xxx = '#hex'로 직접 건드리는 순간, 브라우저가
    // 그 요소의 style 속성 전체를 rgb(...) 표기로 다시 직렬화해버린다(건드리지 않은 다른 속성까지 포함)
    // — 그러면 hex 문자열이 통째로 사라져서 [style*="#hex"] 매칭이 전부 실패하고, 마우스를 올리거나
    // 클릭(선택)하는 순간 원래 청록으로 "돌아간 것처럼" 보였다(실제로는 청록으로 돌아간 게 아니라
    // 내 오버라이드가 더 이상 그 요소를 못 찾는 것). hex 표기와 브라우저가 실제로 쓰는
    // "rgb(r, g, b)" 표기를 둘 다 매칭 대상에 넣어서 해결.
    const hexToRgbStr = function(hex) {
        hex = hex.replace('#', '');
        const r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16);
        return 'rgb(' + r + ', ' + g + ', ' + b + ')';
    };
    bgRoles.forEach(function(p) {
        const rgbOld = hexToRgbStr(p[0]);
        css += '[style*="background:' + p[0] + '"], [style*="background: ' + p[0] + '"], [style*="background-color:' + p[0] + '"], [style*="background-color: ' + p[0] + '"], [style*="background: ' + rgbOld + '"], [style*="background-color: ' + rgbOld + '"] { background-color: ' + p[1] + ' !important; }\n';
    });
    borderRoles.forEach(function(p) {
        const rgbOld = hexToRgbStr(p[0]);
        css += '[style*="border-color:' + p[0] + '"], [style*="border-color: ' + p[0] + '"], [style*="solid ' + p[0] + '"], [style*="dashed ' + p[0] + '"], [style*="dotted ' + p[0] + '"], [style*="border-color: ' + rgbOld + '"], [style*="solid ' + rgbOld + '"], [style*="dashed ' + rgbOld + '"] { border-color: ' + p[1] + ' !important; }\n';
    });
    textRoles.forEach(function(p) {
        // 💡 " color:HEX"(앞에 공백)만 매치 — "background-color:"/"border-color:"는 "color:" 앞에
        // 공백이 없는 한 단어라 여기 안 걸림(위 배경/테두리 규칙과 서로 침범하지 않음).
        const rgbOld = hexToRgbStr(p[0]);
        css += '[style*=" color:' + p[0] + '"], [style*=" color: ' + rgbOld + '"] { color: ' + p[1] + ' !important; }\n';
    });

    // 💡 [style*="..."] 방식은 인라인 style에 그 hex가 "문자 그대로" 들어있는 요소만 잡는다 — 사이드바/
    //    상단바/표 헤더/각 페이지 제목 박스/로고 등 상당수는 인라인이 아니라 <style> 블록의 클래스/id
    //    규칙으로 색이 정해져 있어서(#app-sidebar, .concept-table th, .concept-header-box, .tb-logo 등)
    //    위 규칙만으로는 안 바뀐다. 이 세션에서 실제로 찾아낸 그 규칙들을 여기서 직접 다시 선언해
    //    덮어쓴다(동일 특이도 + !important면 나중에 로드된 이 <style>이 이김 — 이 태그는 항상 런타임에
    //    body 맨 끝에 추가되므로 항상 나중임).
    css += '#app-topbar { background: ' + genNav.base + ' !important; color: ' + genNav.text + ' !important; }\n'
        + '#app-sidebar { background: ' + genNav.base + ' !important; }\n'
        + '#app-sidebar .sb-item { color: ' + genNav.text + ' !important; }\n'
        + '#app-sidebar .sb-item:hover { background: ' + genNav.hover + ' !important; }\n'
        + '#app-sidebar .sb-item.active { background: ' + genNav.active + ' !important; }\n'
        + '#app-sidebar .sb-toggle-btn { color: ' + genNav.text + ' !important; }\n'
        + '#app-sidebar .sb-ver { color: ' + genNav.text + ' !important; }\n'
        + '#app-sidebar .sb-sep { background: ' + genNav.text + ' !important; }\n'   // 📒 프로젝트 목록 ↔ VER 경계선
        + '#app-sidebar .sb-sub-item, #app-sidebar .sb-sub-grp, #app-sidebar .sb-sub-empty { color: ' + genNav.text + ' !important; }\n'   // 📂 사이드바 하위 메뉴(js/93)
        + '#app-sidebar .sb-toggle-btn:hover { background: ' + genNav.hover + ' !important; }\n'
        + '.topbar-btn { color: ' + genNav.text + ' !important; }\n'
        + '.topbar-btn:hover { background: ' + genNav.hover + ' !important; }\n'
        // 💡 [2026-08-30 추가 → 같은 날 세 차례 수정] 언어 토글 "영문 선택됨" 강조 — 진한 배경+흰 글자
        // → 사이드바 .sb-item.active와 같은 옅은 파스텔(genNav.active) 순으로 바꿔봤지만, 상단바
        // 자체 배경(genNav.base)과는 여전히 다른 톤이라 버튼이 박스처럼 튀어 보인다는 지적("배경이
        // 한 가지 색이 되도록")으로, 최종적으로 상단바 자기 배경과 완전히 같은 색(genNav.base)을 써서
        // 평소엔 버튼 박스 자체가 상단바에 묻혀 안 보이고 "한글"/"ENG" 글자로만 상태가 구분되게 한다.
        + '.topbar-btn.lang-active { background: ' + genNav.base + ' !important; color: ' + genNav.text + ' !important; }\n'
        + '.topbar-btn.lang-active:hover { background: ' + genNav.hover + ' !important; }\n'
        // 💡 [2026-08-30 추가] 상단바의 "📜 현재 프로젝트 파일명" 표시가 옛 고정 청록(글자/호버 배경
        // 둘 다)이라 테마가 안 먹혔음 — 같은 상단바 안의 .topbar-btn과 같은 톤(genNav)으로 통일.
        + '#current-project-filename { color: ' + genNav.text + ' !important; }\n'
        + '#current-project-filename:hover { background: ' + genNav.hover + ' !important; }\n'
        // 💡 [2026-08-30 추가 → 2026-09-08 버그수정] Elec Parts "🔌 핀맵 보기"/"🔌 보기" 버튼 —
        // 호버 상태만 여기 있고 평소(rest) 상태는 HTML에 박힌 하드코딩 인라인(#e8f4fd/#a5c8f0/#1a4f7a,
        // 22e-summary-mctable-core4.js)에만 의존하고 있었다. 호버는 클래스 선택자(:hover, !important)라
        // 팔레트를 따라갔지만 인라인 style은 이 규칙이 안 건드려서, 마우스를 안 올린 평소 상태는 팔레트가
        // 뭐든 항상 원래 파란색 그대로였다("팔레트 테마 적용이 안 된 것처럼 보인다"는 신고 원인).
        // .concept-add-row-btn과 동일한 공식(bg/hoverBg/darkText)으로 평소 상태도 명시 오버라이드한다.
        + '.ep-theme-hover-btn { background-color: ' + gen.bg + ' !important; border-color: ' + gen.hoverBg + ' !important; color: ' + gen.darkText + ' !important; }\n'
        + '.ep-theme-hover-btn:hover { background-color: ' + gen.hoverBg + ' !important; border-color: ' + gen.hoverBorder + ' !important; color: ' + gen.darkText + ' !important; }\n'
        + '#app-topbar .tb-logo { background-color: ' + genLogo + ' !important; }\n'
        + '.concept-header-box, .concept-header-box h2, #table-info, #table-info-text { color: ' + gen.darkText + ' !important; }\n'
        + '.concept-header-box, #table-info { background-color: ' + gen.bg + ' !important; border-color: ' + gen.hoverBg + ' !important; }\n'
        + '.concept-table th, .concept-table td, #myTable th, #myTable td { border-color: ' + gen.border + ' !important; }\n';

    // 💡 [2026-08-30] 탭마다 "sticky 헤더는 별도로 재선언해야 함" 패턴이 반복돼서(각 탭 .concept-table
    // thead th에 #tab-XXX 접두사가 붙은 !important 규칙이 따로 있음 — 스크롤 시 헤더 고정을 위해),
    // 그 전체 목록을 여기 한 곳에 모아 전부 덮어쓴다. 하나라도 빠지면 그 탭만 색이 안 바뀜.
    const headerSelectors = [
        '.concept-table th', '#myTable th', '#tab-notice thead th',
        '#tab-address .concept-table thead th', '#tab-summary .concept-table thead th',
        '#tab-briefspec .concept-table thead th', '#tab-elecparts .concept-table thead th', '#elec-bom-box .concept-table thead th',
        '#tab-mctable .concept-table thead th', '#mc-comparison-table thead th',
        // 💡 [2026-08-30 추가] 주요 자재 표(2개, 좌/우)는 .concept-table 클래스가 아닌 일반 table이라
        // 위 목록 어디에도 안 걸려서 전역 `th{background:#f4f6f8}` 회색 규칙이 그대로 이겼음.
        '#major-materials-section thead th',
        // 📏 [2026-11-24 "표 머리글 통일"] 일일보고 하루 보기 표 — 목록에 없어 전역 회색(#f4f6f8)이 이겼다
        '#daily-report-page thead th',
        // 🦓 [2026-11-24] 주간보고 문제점 표 — 전역 회색(#f4f6f8)이었다
        '#weekly-report-page thead th',
        // 🦓 [2026-11-24] Project Review 표 — 머리글이 팔레트 밖 #e7eff8 이었다
        '#psummary-page thead th'
    ];
    css += headerSelectors.join(', ') + ' { background: ' + gen.headerTint + ' !important; color: ' + gen.darkText + ' !important; }\n';

    const zebraBSelectors = [
        '#tab-alarm .concept-table tbody tr.mc-zebra-b',
        '#tab-address .concept-table tbody tr.mc-zebra-b', '#tab-address .concept-table tbody tr.mc-zebra-b input',
        '#tab-elecparts .concept-table tbody tr.mc-zebra-b', '#elec-bom-box .concept-table tbody tr.mc-zebra-b',
        '#tab-mctable .concept-table tbody tr.mc-zebra-b', '#tab-mctable .concept-table tbody tr.mc-zebra-b input',
        '#tab-briefspec .concept-table tbody tr.mc-zebra-b', '#tab-briefspec .concept-table tbody tr.mc-zebra-b input'
    ];
    css += zebraBSelectors.join(', ') + ' { background-color: ' + gen.zebraB + ' !important; }\n';
    css += '#myTable tbody tr.gantt-zebra-b td { background: ' + gen.zebraB + ' !important; }\n'
        + '.concept-add-row-btn, .gantt-filter-trigger-btn:not(.filter-active) { background: ' + gen.bg + ' !important; border-color: ' + gen.hoverBg + ' !important; color: ' + gen.darkText + ' !important; }\n'
        + '.concept-add-row-btn:hover, .gantt-filter-trigger-btn:not(.filter-active):hover, #gantt-filter-trigger-cal-wbs:hover, #gantt-filter-trigger-wr-wbs:hover, #print-btn:hover { background-color: ' + gen.hoverBg + ' !important; border-color: ' + gen.hoverBorder + ' !important; color: ' + gen.darkText + ' !important; }\n'
        // 💡 [2026-08-30 추가 → 같은 날 수정] M.C Table 제품구분자 패널의 ✏️(이름변경)/➕(추가) 호버도
        // "펼치기"(위 .concept-add-row-btn)와 동일한 테마색으로 통일(🗑️ 삭제는 위험 액션이라 빨강 고정
        // 유지). ✏️는 이후 요청으로 테두리를 아예 없앴으므로(border:none) border-color는 더 이상 넣지
        // 않음 — ➕도 원래 border:none이라 border-color가 있어도 효과가 없었지만 정리 차원에서 같이 뺌.
        + '#mc-add-unit-btn:hover, #mc-unit-rename-btn:hover { background-color: ' + gen.hoverBg + ' !important; color: ' + gen.darkText + ' !important; }\n'
        // 💡 [2026-08-30 추가 → 같은 날 수정] ✏️(이름변경)는 ➕/🗑️와 달리 평소에도 배경이 있는 박스
        // 형태라(➕/🗑️는 투명 배경) 흰 배경이 고정으로 박혀 있었음 — 평소 상태도 "펼치기"와 같은
        // 테마색으로. 테두리는 이후 요청으로 제거(border:none, 배경색만으로 구분).
        + '#mc-unit-rename-btn { background-color: ' + gen.bg + ' !important; color: ' + gen.darkText + ' !important; }\n'
        // 💡 [2026-08-30 추가] "변경/수정 이력 확인" 헤더의 강조 밑줄도 테마색으로.
        + '[id$="-history-header"] { border-bottom-color: ' + gen.hoverBorder + ' !important; }\n'
        // 💡 [2026-08-30 추가] Calendar의 월/주 토글(.cal-view-btn)이 옛 파스텔-블루 고정색이라 테마가
        // 안 먹혀서 항상 파랗게 박혀 보였음 — LEVEL(WBS) 트리거와 같은 톤 규칙으로 편입.
        + '.cal-view-btn { background: ' + gen.bg + ' !important; color: ' + gen.darkText + ' !important; }\n'
        + '.cal-view-btn:not(.cal-view-btn-active):hover { background: ' + gen.hoverBg + ' !important; }\n'
        // 🎨 [2026-11-24] 고른 쪽은 진한 테마색 채움 + 흰 글자(PARTS SPEC/BOM·공용 칩과 같은 공식) — 기본값은 styles.css
        + '.cal-view-btn.cal-view-btn-active { background: ' + gen.darkText + ' !important; color: #fff !important; }\n'
        + '.cal-view-btn + .cal-view-btn { border-left-color: ' + gen.hoverBg + ' !important; }\n'
        // 💡 [2026-08-30 추가] 달력 칸 안의 업무 상자(.cal-event-chip, 기본/오늘 표시)가 옛 고정 파랑이라
        // 테마가 안 먹혔음 — 일반 업무 상자와 "오늘" 표시는 현재 테마색을 그대로 따르도록 편입.
        + '.cal-event-chip { background: ' + gen.headerTint + ' !important; color: ' + gen.darkText + ' !important; border-left-color: ' + gen.hoverBorder + ' !important; }\n'
        + '.cal-event-chip:hover { background: ' + gen.hoverBg + ' !important; }\n'
        + '.cal-event-chip.cal-selected { background: ' + gen.darkText + ' !important; border-left-color: ' + gen.darkText + ' !important; }\n'
        + '.cal-day-cell.cal-today { background: ' + gen.bg + ' !important; }\n'
        + '.cal-day-cell.cal-today .cal-day-num { background: ' + gen.darkText + ' !important; color: #fff !important; }\n'
        // 💡 [2026-08-30 추가] 요일 헤더 토요일 글자/토요일 날짜 숫자 색, 달력 표 바깥 테두리가 옛 고정
        // 파랑(#1971c2/#cfe3e5)이라 테마가 안 먹혔음 — 일요일 빨강은 관례대로 고정 유지하고, 토요일과
        // 테두리만 테마색을 따르도록 편입.
        + '.cal-weekday-row > div:last-child { color: #1e6fe8 !important; }\n'
        + '.cal-day-cell.cal-weekend-sat:not(.cal-today) .cal-day-num { color: #1e6fe8 !important; }\n'
        + '.cal-grid-wrap { border-color: ' + gen.border + ' !important; }\n'
        // 🐛 [2026-08-30 버그 수정] "달력 년월 표시/요일 셀/도표 색상이 계속 회색으로 박혀서 테마가
        // 안 바뀐다"는 반복된 지적 — 원인은 그동안 "파란색만"/"이번주·이번달만" 같은 좁은 범위로만
        // 하나씩 고쳐와서, 정작 (1) 현재 달이 아닌 다른 달들의 "OOOO년 O월" 제목(.cal-month-title,
        // 이번달만 compGen으로 덮여 있었음), (2) 요일 헤더 줄의 배경/밑줄과 월~금 글자색,
        // (3) 날짜 칸 사이 구분선(.cal-day-cell 테두리)은 그동안 단 한 번도 테마 규칙에 안 들어가
        // 있었다 — 항상 정적 회색(#f4f6f8/#e3e6ea/#555/#eee)이었던 것. 이번에 전부 포함시킨다.
        + '.cal-month-title { color: ' + gen.darkText + ' !important; }\n'
        + '.cal-weekday-row { background: ' + gen.headerTint + ' !important; }\n'
        + '.cal-weekday-row > div { border-bottom-color: ' + gen.border + ' !important; }\n'
        // 🐛 [2026-08-30 주의] 위 규칙에 color까지 같이 넣으면 !important끼리는 특이도와 무관하게
        // "이 rule이 이겨야 하는" :first-child(일요일 빨강, 아래 static 규칙엔 !important가 없음)
        // 보다 이 규칙이 우선해버려 일요일까지 테마색으로 덮어써 버린다 — 월~금(5칸)만 콕 집어서
        // 적용해 일요일 빨강/토요일 테마색(위에서 이미 처리) 둘 다 안전하게 유지한다.
        + '.cal-weekday-row > div:not(:first-child):not(:last-child) { color: #555 !important; }\n'
        + '.cal-day-cell { border-color: ' + gen.border + ' !important; }\n'
        // 🦓 [2026-11-24] 다른 표와 같은 흰색 + 팔레트 제브라 — 주(週) 단위로 번갈아(styles.css 와 같은 선택자)
        + window._calZebraSel() + ' { background: ' + gen.zebraB + '; }\n'
        // 💡 [2026-08-30 추가] 월/주 토글(.cal-view-toggle) 바깥 테두리도 옛 고정 하늘색이었음.
        + '.cal-view-toggle { border-color: ' + gen.hoverBg + ' !important; }\n'
        // 💡 [2026-08-30 추가] Address 표 헤더 클릭 정렬 호버/정렬 표시(▲▼)도 테마색으로.
        + '#tab-address .concept-table thead th[data-sort-field]:hover { background-color: ' + gen.hoverBg + ' !important; }\n'
        + '#tab-address .addr-sort-indicator { color: ' + gen.darkText + ' !important; }\n'
        // 💡 [2026-08-30 추가] "핀셋 알람"/"이번달·이번주 강조"는 테마색이 아니라 그 보색(위 compGen)으로
        // — 업무 상자(테마색)와는 확실히 구분되면서, 어떤 테마를 고르든 항상 대비되는 색이 나오게 함.
        + '.cal-event-chip.cal-alarm-on { background: ' + compGen.headerTint + ' !important; border-left-color: ' + compGen.hoverBorder + ' !important; color: ' + compGen.darkText + ' !important; }\n'
        // 🖱 [2026-10-29] 핀셋 칩 호버 — 팝업 항목(아래)엔 있는데 칩엔 빠져 색이 고정돼 보였다
        + '.cal-event-chip.cal-alarm-on:hover { background: ' + compGen.hoverBg + ' !important; }\n'
        + '.cal-month-block.cal-month-current { background: ' + compGen.headerTint + ' !important; outline-color: ' + compGen.hoverBorder + ' !important; }\n'
        + '.cal-month-block.cal-month-current .cal-month-title { color: ' + compGen.darkText + ' !important; }\n'
        // 🧩 [2026-10-21] 제품구분자(MVD/TVD/TPR…) 전환 버튼 — M.C Table·BOM·Customer SPEC 세 곳이
        // `.unit-cycle-btn` 하나를 같이 쓴다. 보라색이 박혀 있어 팔레트를 바꿔도 혼자 안 바뀌었다(사용자 지적).
        // 처음엔 보색으로 했는데, **Elec Parts의 SPEC/BOM 토글 활성 상태와 같게** 해 달라는 요청(2026-10-21).
        // → 팔레트 안에서 가장 진한 색(darkText) 배경 + 흰 글자. 아래 .elec-mode-btn-active 와 같은 공식이다.
        // 🔽 [2026-12-04 사용자 요청] 헤더 버튼과 같은 모양으로 바꿨다 — 연한 테마 배경(gen.bg)·진한 테마 글자·테두리 없음,
        //    올리면 hoverBg(.ep-theme-hover-btn 과 같은 공식). styles.css `.unit-cycle-btn` 과 같이 고칠 것.
        + '.unit-cycle-btn { background: ' + gen.bg + ' !important; color: ' + gen.darkText + ' !important; border-color: transparent !important; }\n'
        + '.unit-cycle-btn:hover { background: ' + gen.hoverBg + ' !important; color: ' + gen.darkText + ' !important; }\n'
        // 🔽 [2026-12-04] BOM 헤더 입력칸·선택칸도 같은 모양(styles.css 와 같이 고칠 것)
        + '#bom-material, #bom-explosion, #bom-layout, #bom-usd-rate { background-color: ' + gen.bg + ' !important; color: ' + gen.darkText + ' !important; }\n'
        + '#bom-material:hover, #bom-explosion:hover, #bom-layout:hover, #bom-usd-rate:hover { background-color: ' + gen.hoverBg + ' !important; }\n'
        + '#bom-material::placeholder { color: ' + gen.darkText + ' !important; }\n'
        // 💡 [2026-08-30 추가] 날짜 클릭 시 뜨는 "업무 목록" 팝업의 각 항목도 파스텔 호버(테두리+배경 채우기)
        // 적용 — 라벨 박스 호버와 동일한 규칙. 핀셋 알람 항목은 위 그리드 칩과 통일해서 보색 사용.
        + '.cal-day-popup-item { border-color: ' + gen.border + ' !important; }\n'
        + '.cal-day-popup-item:hover { background: ' + gen.headerTint + ' !important; border-color: ' + gen.hoverBorder + ' !important; }\n'
        + '.cal-day-popup-item.cal-alarm-on { background: ' + compGen.headerTint + ' !important; border-color: ' + compGen.hoverBorder + ' !important; }\n'
        + '.cal-day-popup-item.cal-alarm-on:hover { background: ' + compGen.hoverBg + ' !important; }\n';

    // 🐛 [버그 수정] "핀셋(알람 켜짐)" 행 파란 하이라이트(tr.alarm-on, #e3f2fd + 좌측 파란 선)가 지브라
    // 줄무늬보다 항상 위에 오도록 원래 코드에서 이미 한 번 재선언까지 해뒀는데, 지금 라이브 테마
    // 오버라이드(위 gantt-zebra-b 규칙)가 동일 특이도로 "더 나중에" 끼어들면서 도로 덮어써 알람 표시가
    // 테마색에 가려 안 보이게 됐다. 알람 표시는 청록/보라 등 테마와 무관한 고정 상태색이므로(M.C Table
    // MVD/R1/VS처럼) 절대 안 바뀌어야 함 — 이 오버라이드 블록 "맨 끝"에 원래 색을 다시 선언해 항상 이기게 함.
    // 💡 [2026-08-30 추가/보정] 처음엔 hue 195~235°(딱 "파랑" 프리셋 부근)만 예외로 뒀는데, 직접
    // 색상표에서 고르다 보면 청록·남색·보라처럼 "B(파랑) 값이 우세한" 색이 훨씬 넓은 범위에서 나오고
    // 그때마다 알람의 고정 파랑과 비슷해져 안 보인다는 지적 — hue 각도로 좁게 재는 대신, 방금 고른
    // 원색 자체의 R/G/B를 직접 비교해서 "B가 R,G보다 크거나 같은(=파랑이 우세한) 모든 색"을 예외로 함.
    const _pickedRgb = { r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16) };
    const isBlueTheme = _pickedRgb.b >= _pickedRgb.r && _pickedRgb.b >= _pickedRgb.g;
    const alarmBg = isBlueTheme ? '#fbe4e2' : '#e3f2fd';
    const alarmAccent = isBlueTheme ? '#e03131' : '#4285f4';
    // 📌→▌ [2026-11-05] 예전엔 `td:first-child`의 inset box-shadow로 좌측 막대를 그렸는데, 이제
    //    막대가 **진짜 요소**(.row-pin-bar, js/04j)라서 배경색으로 칠한다 — 클릭 대상이 돼야 해서.
    css += '#myTable tbody tr.alarm-on td { background-color: ' + alarmBg + ' !important; }\n'
        // ⚠️ [2026-11-05] 반드시 `background-color` — 단축 속성 `background`는 background-clip을
        //    border-box로 되돌려, 클릭 여유로 둔 투명 테두리(styles.css)까지 색칠해 막대가 14px로
        //    뚱뚱해 보인다(겉모습 6px 유지가 깨진다).
        + '#myTable tbody tr.alarm-on .row-pin-bar { background-color: ' + alarmAccent + ' !important; }\n'
        + '#myTable .row-pin-bar:hover { background-color: ' + alarmAccent + ' !important; opacity: 0.5; }\n'
        // 🚩 보고 화면의 붉은 바(js/80)도 같은 색 — 간트와 통일(켜짐=팔레트 보색)
        + 'tr.rp-on > td, .pb-row.pb-pinned { background-color: ' + alarmBg + ' !important; }\n'
        + '.rp-bar.on, .rp-bar.some { background-color: ' + alarmAccent + ' !important; }\n'
        + '.rp-bar-head.on { background-color: ' + alarmAccent + ' !important; }\n'
        + '.rp-bar:not(.closed):hover, .rp-bar-head:not(.closed):hover { background-color: ' + alarmAccent + ' !important; opacity: 0.5; }\n';

    // 💡 [2026-08-30 추가] 셀 안 번역(🌐) 버튼/번역 결과 글자색이 옛 고정 파랑(#0056b3)이었음 —
    // "완료" 행에서만 회색으로 바뀌는 예외는 더 구체적인 선택자라 그대로 유지됨.
    // 📔 [2026-11-05 요청] 일일보고 하루 보기 표 — 구분 열을 회색으로 두면 테마를 바꿔도 이 표만
    //    안 바뀐다. 구분 열은 테마색(headerTint/darkText), '미작성' 은 캘린더 알람 칩과 같은 규칙으로
    //    **보색**(compGen) — 어떤 테마를 골라도 "지금 테마와 대비되는" 색이 자동으로 나온다.
    //    기본값(팔레트 미적용)은 styles.css 에 같은 선택자로 있다.
    //    🦓 [2026-11-24] 줄 배경은 다른 표와 같이 흰색/zebraB(사람 단위) — 보색 배경은 없앴다.
    css += '.daily-cat-cell { color: ' + gen.darkText + ' !important; }\n'
        + '#daily-report-page tr.daily-zebra-b > td, #weekly-report-page tr.wr-zebra-b > td { background: ' + gen.zebraB + ' !important; }\n'
        // 🦓 [2026-11-25] Daily Report 월 보기 — 같은 선택자가 styles.css 에도 있다(작성함·주말 칸은 제 색 유지)
        + '#daily-report-page tr.daily-mrow-b > td:not(.daily-mcell-has) { background: ' + gen.zebraB + ' !important; }\n'
        + '#daily-report-page table th.daily-mdate-hol { color: #d32f2f !important; }\n'
        + '#daily-report-page table th.daily-mdate-sat { color: #1e6fe8 !important; }\n'
        + '#daily-report-page table th.daily-mdate-wk { color: #555 !important; font-weight: normal; }\n'
        // ⚠️ Project Review 제브라는 tr 에 칠하고 !important 를 안 붙인다 — 근거에서 돌아올 때 inline 깜빡임이 이겨야 한다
        + '#psummary-page tr.ps-zebra-b, tr.jira-zebra-b, tr.ft-zebra-b { background: ' + gen.zebraB + '; }\n'   // ft- = 공용 사실 표(js/79)
        + '#psummary-page .ps-date-wk { color: #555 !important; }\n'
        + '#psummary-page .ps-date-hol { color: #d32f2f !important; font-weight: bold; }\n'
        + '#psummary-page .ps-date-sat { color: #1e6fe8 !important; font-weight: bold; }\n'
        + '#tab-alarm td.date-day-wk { color: #555 !important; }\n'
        + '#tab-alarm td.date-day-hol { color: #d32f2f !important; font-weight: bold; }\n'
        + '#tab-alarm td.date-day-sat { color: #1e6fe8 !important; font-weight: bold; }\n'
        + '#tab-jira td.date-day-wk, #jira-search-modal td.date-day-wk { color: #555 !important; }\n'
        + '#tab-jira td.date-day-hol, #jira-search-modal td.date-day-hol { color: #d32f2f !important; font-weight: bold; }\n'
        + '#tab-jira td.date-day-sat, #jira-search-modal td.date-day-sat { color: #1e6fe8 !important; font-weight: bold; }\n'
        + '#tab-summary input.date-day-wk { color: #555 !important; }\n'
        + '#tab-summary input.date-day-hol { color: #d32f2f !important; font-weight: bold; }\n'
        + '#tab-summary input.date-day-sat { color: #1e6fe8 !important; font-weight: bold; }\n'
        + '#doc-page-body input.date-day-wk { color: #555 !important; }\n'
        + '#doc-page-body input.date-day-hol { color: #d32f2f !important; font-weight: bold; }\n'
        + '#doc-page-body input.date-day-sat { color: #1e6fe8 !important; font-weight: bold; }\n'
        + '#daily-day-label.date-day-hol { color: #d32f2f !important; }\n'
        + '#daily-day-label.date-day-sat { color: #1e6fe8 !important; }\n'
        + '#weekly-report-page .date-day-hol { color: #d32f2f !important; font-weight: bold; }\n'
        + '#weekly-report-page .date-day-sat { color: #1e6fe8 !important; font-weight: bold; }\n'
        + '.ui-round-wrap { border-color: ' + gen.border + ' !important; }\n'
        // Project list 마우스 올림 색도 팔레트를 따른다(고정 청록이었다)
        + '.pl-table tbody tr:hover td { background: ' + gen.bg + ' !important; }\n'
        + '.pl-table td.pl-td:hover { background: ' + gen.border + ' !important; }\n'
        + '.daily-none-txt { color: ' + gen.darkText + ' !important; }\n';

    // 📄 [2026-11-09] Document 페이지(js/67)의 문서 서식 — **클래스 기반**이라
    //    `[style*="#hex"]` 인라인 매칭으로는 절대 안 잡힌다. 기본 색은 styles.css 에 있고
    //    여기가 라이브로 덮는다. ⚠️ 한쪽만 고치면 "기본 테마에서만 색이 안 바뀐다".
    css += '#doc-page-body .doc-title { color: ' + gen.darkText + ' !important;'
         + ' border-bottom-color: ' + gen.hoverBorder + ' !important; }\n'
        + '#doc-page-body .doc-sec { background: ' + gen.bg + ' !important; color: ' + gen.darkText + ' !important;'
        + ' border-color: ' + gen.hoverBg + ' !important; }\n'
        + '#doc-page-body table.doc-t td, #doc-page-body table.doc-t th { border-color: ' + gen.border + ' !important; }\n'
        + '#doc-page-body table.doc-t th, #doc-page-body table.doc-t td.doc-lab { background: ' + gen.headerTint + ' !important;'
        + ' color: ' + gen.darkText + ' !important; }\n'
        + '#doc-page-body .doc-paper { border-color: ' + gen.border + ' !important; }\n'
        + '#doc-page-body .doc-att { border-color: ' + gen.hoverBg + ' !important; }\n'
        + '#doc-page-body .doc-att .thumb { border-color: ' + gen.border + ' !important; }\n'
        + '#doc-page-body table.doc-t td.doc-chk.on { background: ' + gen.headerTint + ' !important; color: ' + gen.darkText + ' !important; }\n'
        + '#doc-page-body.doc-mode-write table.doc-t th.doc-chkall.on > b { color: ' + gen.darkText + ' !important; }\n'
        // 📦 [2026-11-09 요청] 지금 보고 있는 회차 줄은 테마색이 아니라 **보색**(compGen) —
        //    캘린더 핀셋 알람·일일보고 '미작성' 과 같은 규칙이라, 어떤 테마를 골라도 대비된다.
        //    기본값(팔레트 미적용)은 styles.css 에 같은 선택자로 있다.
        + '#doc-page-body tr.doc-hist-now > td { background: ' + compGen.bg + ' !important; }\n'
        + '#doc-page-body tr.doc-hist-now > td:first-child { box-shadow: inset 3px 0 0 ' + compGen.darkText + ' !important; }\n'
        + '#doc-page-body .doc-hist-now-txt { color: ' + compGen.darkText + ' !important; }\n'
        // 🪐 [2026-12-09 사용자 요청] JIRA 표 '열림' 상태 칩도 보색 — 기본값은 styles.css
        + '.jira-st-open { background: ' + compGen.bg + ' !important; color: ' + compGen.darkText + ' !important; border-color: ' + compGen.darkText + ' !important; }\n'
        + '.jira-open-days { color: ' + compGen.darkText + ' !important; }\n';

    css += '.trans-btn-hide-print { color: ' + gen.darkText + ' !important; }\n';
    // 🎨 [2026-11-24] 페이지 구역 제목(Summary 등 .concept-section h3) — 기본값은 styles.css
    css += '.concept-section h3 { color: ' + gen.darkText + ' !important; }\n';
    document.documentElement.style.setProperty('--trans-text', gen.darkText);
    // 🎨 [2026-11-24] 모달 헤더(js/19 `_modalHdrRegister`) — 페이지 헤더와 같은 세 색. 기본값은 styles.css :root.
    document.documentElement.style.setProperty('--modal-hdr-bg', gen.bg);
    document.documentElement.style.setProperty('--modal-hdr-line', gen.hoverBg);
    document.documentElement.style.setProperty('--modal-hdr-text', gen.darkText);
    // ▦ [2026-11-25] 표 칸 선(.concept-table 과 같은 gen.border) — .ui-line-tbl 이 쓴다. 기본값은 styles.css.
    document.documentElement.style.setProperty('--ui-cell-line', gen.border);
    document.documentElement.style.setProperty('--ui-head-tint', gen.headerTint);   // 🧩 [2026-11-26] 모달 안 접는 구역 머리(알람·공지 등)
    document.documentElement.style.setProperty('--ui-zebra', gen.zebraB);            // 🧩 그 안 소구역 상자
    // 🏷 [2026-12-03, 사용자 요청 "라벨 사양서 도안 표시 색 추천"] 라벨 도안 위 번호 표시(원·글자)
    //    색 — 원래 회색(#808080)이라 인쇄된 흑백 도안과 섞여 시인성이 낮았다. `doc-hist-now`
    //    와 같은 규칙(테마색이 아니라 **보색**)을 그대로 재사용 — "이건 앱이 얹은 표시다"라는
    //    같은 뜻을 이미 쓰고 있어서다. 기본값(팔레트 미적용)은 styles.css :root.
    document.documentElement.style.setProperty('--doc-label-mark', compGen.darkText);
    // 🎨 [2026-12-04, 사용자 신고 "팔렛트 색상 바꾸면 보색으로 안바뀌는데 — 라벨 글씨 로고
    //    바코드...기타"] 위 CSS 변수는 순수 CSS 요소(글씨·박스테두리 등, var() 참조)엔 바로
    //    먹히지만, 인증마크(PNG)·QR·바코드는 js/67 이 그 순간 캔버스/SVG 에 색을 "구워" 넣어서
    //    다시 불러 그려줘야 한다(부착 위치 핀의 구운 썸네일도 마찬가지) — js/67 쪽 한 곳(`_docLabelOnPaletteChange`)에 맡긴다.
    if (window._docLabelOnPaletteChange) window._docLabelOnPaletteChange();
    // 💡 [2026-09-02 추가] 하단 taskbar 칩(최소화된 모달 칩 + 기본 바로가기 런처)이 프로젝트/테마 전환
    // 시 색이 안 바뀌던 문제 — 칩의 인라인 style hex는 [style*="#hex"] 규칙에 안 잡히는 경우가 있어서
    // (이전 테마의 bg hex가 CP_CURRENT_TEAL 맵에 없으면 매핑 자체가 없음) 클래스 기반 명시 규칙을
    // 별도로 추가해 항상 현재 테마로 강제 덮어씀. hover 배경도 CSS custom property 대신 여기서 직접 처리.
    css += '.modal-taskbar-chip { background: ' + gen.bg + ' !important; border-color: ' + gen.border + ' !important; color: ' + gen.darkText + ' !important; }\n'
        + '.modal-taskbar-chip:hover { background: ' + gen.hoverBg + ' !important; border-color: ' + gen.hoverBorder + ' !important; color: ' + gen.darkText + ' !important; }\n';

    // 💡 [2026-09-03 신규] 사이드바 업무 필터 버튼의 활성 상태(.btn.active, .filter-label.active)가
    //    styles.css에 #2c5f8a로 하드코딩되어 있어서 팔레트를 바꿔도 항상 원래 파란색 그대로였음.
    //    클래스 기반 규칙이라 [style*="#hex"] 인라인 매칭 방식으로는 절대 잡히지 않으므로
    //    여기서 명시 오버라이드 CSS를 직접 추가한다. box-shadow용 RGB도 gen.darkText에서 동적 추출.
    const _dtRgb = (function(h) {
        h = h.replace('#', '');
        return parseInt(h.slice(0,2),16) + ', ' + parseInt(h.slice(2,4),16) + ', ' + parseInt(h.slice(4,6),16);
    })(gen.darkText);
    const genDarkHover = window._cpTone(hue, k, 100, 18); // darkText(l=25)보다 약간 더 진한 hover 색
    css += '.btn.active { background-color: ' + gen.darkText + ' !important; border-color: ' + gen.darkText + ' !important; box-shadow: 0 0 5px rgba(' + _dtRgb + ', 0.4) !important; }\n'
        + '.btn.active:hover { background-color: ' + genDarkHover + ' !important; border-color: ' + genDarkHover + ' !important; }\n'
        + '.btn.active .badge { color: ' + gen.darkText + ' !important; }\n'
        + '.filter-label.active { background-color: ' + gen.darkText + ' !important; border-color: ' + gen.darkText + ' !important; box-shadow: 0 0 5px rgba(' + _dtRgb + ', 0.4) !important; }\n';

    // 💡 [2026-09-14 신규 → 같은 날 톤 수정] 알람/공지 탭 "📤 선택 발송"/"🗑️ 선택 삭제" 버튼이 팔레트를
    //    안 따라가던 원인: 이 버튼들은 styles.css의 .action-btn.solid.c-success/.c-danger(초록/빨강
    //    고정 색상 클래스)를 쓰는데, 이 c-success/c-danger 계열은 "삭제=빨강, 저장/성공=초록"이라는
    //    앱 전역 상태색 규칙(위 styles.css 주석 참고)이라 원래부터 _cpApplyLive 오버라이드 대상에
    //    의도적으로 없었다 — M.C Table/Address Book 등 다른 삭제 버튼들은 지금도 이 이유로 빨강 고정을
    //    유지 중. 다만 이 두 버튼은 요청에 따라 예외적으로 팔레트 테마를 따르게 한다 — 클래스 전체
    //    (c-success/c-danger)가 아니라 이 두 id만 콕 집어 오버라이드해서, 다른 곳의 삭제/성공 버튼들은
    //    원래 규칙(고정 색상)을 그대로 유지하도록 범위를 좁혔다.
    //    🐛 처음엔 .btn.active와 같은 "진한 텍스트색을 배경으로 쓰는 solid(흰 글씨)" 공식을 썼는데,
    //    같은 줄에 나란히 있는 "일괄 발송"/"공지 등록"/"인쇄 (PDF)" 등 형제 버튼들은 전부 옅은 파스텔
    //    배경(gen.bg)+진한 글자(gen.darkText) 스타일이라, 이 두 버튼만 진하게 칠해진 채로 튀어 보인다는
    //    지적으로 형제 버튼과 완전히 같은 공식(배경 gen.bg, 글자 gen.darkText, 호버 시 배경만 gen.hoverBg
    //    로 살짝 진해짐 — 글자색은 유지)으로 다시 맞췄다. 이제 "선택 발송/선택 삭제"는 다른 버튼과 톤은
    //    통일되고, 아이콘·라벨 문구로만 구분된다(팔레트 무관 상시 보이는 게 아니라 체크 시에만 나타나는
    //    문맥이라 그것만으로도 충분히 구분됨).
    css += '#btn-alarm-send-selected, #btn-notice-delete-selected { background-color: ' + gen.bg + ' !important; border-color: ' + gen.bg + ' !important; color: ' + gen.darkText + ' !important; }\n'
        + '#btn-alarm-send-selected:hover, #btn-notice-delete-selected:hover { background-color: ' + gen.hoverBg + ' !important; border-color: ' + gen.hoverBg + ' !important; color: ' + gen.darkText + ' !important; }\n';

    // 🧱 [2026-10-15 신규] BOM 표 행 색 — 제브라 두 번째 톤·호버·레벨 머리행은 CP_ROLES에 대응하는
    //    역할이 없어서(제브라 A/배경/헤더틴트만 있음) 같은 hue·같은 공식으로 여기서 직접 만든다.
    //    styles.css의 .bom-row-* 기본값(청록)을 그대로 덮어써서 어떤 팔레트를 골라도 따라온다.
    //    호버는 CSS :hover로만 처리한다 — onmouseover JS로 배경을 쓰면 그 인라인 값이 남아 테마가 풀린다.
    css += '.bom-row-l1      { background: ' + gen.zebraB + ' !important; }\n'
        + '.bom-row-l1-alt  { background: ' + window._cpTone(hue, k, 30, 89) + ' !important; }\n'
        + '.bom-row-sub-alt { background: ' + window._cpTone(hue, k, 30, 98) + ' !important; }\n'
        + '.bom-row-top     { background: ' + gen.bg + ' !important; }\n'
        + '.bom-row-sum     { background: ' + gen.headerTint + ' !important; }\n'
        + '.bom-lvhdr       { background: ' + window._cpTone(hue, k, 36, 91) + ' !important; }\n'
        + '#bom-body tr.bom-row:hover > td { background: ' + window._cpTone(hue, k, 45, 86) + ' !important; }\n';

    // ⚡ [2026-10-19] Elec Parts 헤더의 SPEC/BOM 전환 토글 — 형제 버튼과 같은 공식으로 맞춘다.
    //    비활성: 배경 bg + 글자 darkText(다른 헤더 버튼과 동일), 활성: 배경 darkText + 흰 글자.
    //    호버는 CSS에서만 — JS 인라인으로 칠하면 그 값이 남아 팔레트가 안 먹는다.
    css += '.elec-mode-btn { background: ' + gen.bg + ' !important; color: ' + gen.darkText + ' !important;'
        + ' border-color: ' + gen.hoverBg + ' !important; }\n'
        + '.elec-mode-btn:hover { background: ' + gen.hoverBg + ' !important; }\n'
        + '.elec-mode-btn.elec-mode-btn-active, .elec-mode-btn.elec-mode-btn-active:hover {'
        + ' background: ' + gen.darkText + ' !important; color: #fff !important;'
        + ' border-color: ' + gen.darkText + ' !important; }\n';

    // 💡 파일 곳곳(body 안)에 흩어진 <style> 블록 중 이 override보다 "문서상 나중에" 오는 것들이 있으면
    //    동일 특이도+!important 상황에서 그게 이겨버린다 — <head> 끝이 아니라 항상 body 맨 끝에 붙여서
    //    문서 전체에서 가장 마지막 스타일이 되도록 보장한다(매번 다시 appendChild해서 위치 유지).
    let styleTag = document.getElementById('cp-live-style');
    if (!styleTag) { styleTag = document.createElement('style'); styleTag.id = 'cp-live-style'; }
    document.body.appendChild(styleTag);
    styleTag.textContent = css;
    // 💡 [2026-09-04 FOUC 방지] 적용된 CSS를 localStorage에 캐시 — <head>의 인라인 스크립트
    //    (kortek_pm.html)가 다음 페이지 로드 시 styles.css 이후, body 렌더 이전에
    //    이 CSS를 즉시 주입해 "청록 → 파랑" 깜빡임을 원천 차단한다.
    try { localStorage.setItem('gantt_theme_css_v1', css); } catch(e) {}

    // 🐛 [버그 수정] 이 두 트리거 버튼은 인라인 style에 직접 !important가 박혀 있어서(HTML 원본에
    // style="background:#e0f5f7 !important; ..."), 어떤 <style> 규칙도(설령 !important를 걸어도)
    // 인라인 !important보다 우선순위가 낮아 절대 못 이긴다 — 요소를 직접 찾아 스타일 자체를 새로 써야 함.
    ['gantt-filter-trigger-cal-wbs', 'gantt-filter-trigger-wr-wbs'].forEach(function(id) {
        const el = document.getElementById(id);
        if (!el || el.classList.contains('filter-active')) return; // 필터 활성 상태는 별도 파란 계열이라 건드리지 않음
        el.style.setProperty('background', gen.bg, 'important');
        el.style.setProperty('border-color', gen.hoverBg, 'important');
        el.style.setProperty('color', gen.darkText, 'important');
    });

    window._cpLiveAppliedHex = hex;
    // 💡 [2026-09-04 버그 수정] _cpUpdateApplyStatus는 이 파일 하단(line 521)에 정의됨.
    //    _cpApplyLive가 스크립트 로드 중(line 493 즉시 실행)에 호출되면 아직 미정의 상태라
    //    TypeError 발생 → line 494 이후 DOMContentLoaded 리스너·openColorPaletteModal 등
    //    모두 정의 안 됨 → 테마 팔레트 기능 완전 먹통. null 가드로 방어.
    if (window._cpUpdateApplyStatus) window._cpUpdateApplyStatus();
    if (window.renderSheetTabsBar) window.renderSheetTabsBar(); // 💡 이미 그려진 시트 탭도 새 테마색으로 다시 그림
    // 📒 [2026-10-29] Project list — 행 배경(제브라/고정)·머리글·그룹 칩을 JS 가 **인라인으로** 칠하므로
    //    여기서 다시 그려야 테마가 따라온다(인라인 style 은 cp-live-style 규칙이 못 이긴다).
    if (window.plRender && document.getElementById('pl-table-wrap')) window.plRender();
    // 💡 [2026-09-07] 업무필터/일정도구/AI검색/인쇄 버튼 통일화 — 테마가 바뀔 때마다 즉시 같이 갱신.
    if (window._paintActionBarButtons) window._paintActionBarButtons();
    if (window.updateWorkFilterBtnState) window.updateWorkFilterBtnState();

    // 💡 [2026-08-30 신규] "이전에 고른 테마 색을 저장해달라"는 요청 — 로그인 계정별 별도 저장소를 새로
    // 만들 필요 없이, 이미 프로젝트 파일 저장/불러오기에 실려다니는 tabData에 그냥 값 하나(themeColor)로
    // 얹는다. collectTabData()가 이 tabData를 통째로 반환해서 저장 payload에 그대로 실리고,
    // populateTabData()가 실행될 때마다(=드라이브 불러오기/새 시트 열기/로컬 백업 복원 등 모든 로드
    // 경로 공통) 아래 _cpApplyStoredTheme()이 자동으로 다시 적용한다 — "프로젝트 = 그 프로젝트를 쓰는
    // 사람"이라 사실상 로그인(사용자)별로 저장해두는 것과 같은 효과.
    // skipSave=true는 populateTabData 직후 "이미 저장된 값을 화면에 되살리는" 호출이라 다시 저장(및
    // dirty 표시)하지 않기 위함 — 안 그러면 프로젝트를 열기만 해도 "저장 안 한 변경사항 있음"으로 뜸.
    if (!skipSave) {
        window.tabData = window.tabData || {};
        window.tabData.themeColor = hex;
        // 🐛 [버그 수정] 여기서 무조건(전역 공용 플래그로) dirty 표시했더니, 팔레트에서 다른 색을
        // 눌러봤다가 결국 원래(저장돼 있던) 색으로 되돌아와도 한 번 켜진 dirty 플래그가 그대로 남아
        // 시트를 옮길 때마다 계속 저장 여부를 물어봤다 — 실제로는 아무것도 안 바뀐 상태인데도.
        // 다른 편집(Summary/Brief SPEC 등)의 dirty 플래그와는 별도로 "테마만의 dirty" 상태를 전용
        // 플래그(_cpThemeDirty)로 따로 관리해서, 저장된 기준값으로 되돌아오면 다시 꺼질 수 있게 한다
        // (_hasUnsavedChangesNow() 등에서 이 플래그도 같이 확인함).
        window._cpThemeDirty = (hex !== window._cpSavedThemeHex);
    }
};
// 💡 프로젝트를 저장할 때 테마도 같이 저장되도록, "청록으로 되돌리기"도 저장 대상 상태로 기록한다
// (안 그러면 새로고침 없이 저장만 했을 때 되돌린 게 반영 안 되고 이전 색이 계속 복원됨).
window._cpMarkRevertedForSave = function() {
    if (window.tabData) { delete window.tabData.themeColor; }
    // 🐛 [버그 수정] 저장된 기준값이 애초에 없었으면(=커스텀 테마를 저장한 적 없는 프로젝트) 되돌리기는
    // 실제로 아무것도 바꾸지 않는 조작이므로 dirty로 잡지 않는다.
    window._cpThemeDirty = !!window._cpSavedThemeHex;
};
// 💡 프로젝트를 불러온 직후(populateTabData) 저장돼 있던 테마 색이 있으면 자동으로 다시 적용.
// 💡 [2026-08-30 신규] "엑셀로 내보내기" 결과물(xlsx)이 항상 고정된 남색(1F3A5F)/회색 헤더로 나가던 것을,
// 지금 화면에 적용 중인 테마(팔레트로 고른 색이 있으면 그 색, 없으면 기본 청록)에 맞춰 색이 바뀌도록
// 하는 헬퍼. XLSX 셀 색은 "#" 없는 6자리 대문자 hex라 그 형식으로 반환한다.
// 💡 CP_ROLES(배경/헤더틴트/제브라/테두리/진한텍스트/호버배경/호버테두리) 중 하나를, 지금 라이브 적용된
// 커스텀 테마가 있으면 그 색으로, 없으면 기본 청록으로 계산해 "#rrggbb" 형태로 돌려준다 — JS로 동적
// 생성/갱신되는 UI(시트 탭바 등)가 하드코딩 hex 대신 이걸 직접 참조하면, onmouseover가 style을 건드려도
// (재직렬화 문제와 무관하게) 항상 최신 테마색을 쓰게 된다.
// 💡 baseHex를 명시적으로 넘기면 "지금 화면에 적용된 라이브 테마"가 아니라 그 색 기준으로 역할색을
// 계산한다 — 시트 탭바처럼 "지금 활성화된 시트"와 무관하게 "그 시트 자신이 저장해둔 테마"로 각자
// 색을 내야 하는 경우에 씀(아래 renderSheetTabsBar 참고).
window._cpRoleHexFor = function(roleKey, baseHex) {
    let hex;
    if (baseHex) {
        const hue = window._cpHexToHsl(baseHex).h;
        const k = window._cpChroma(baseHex);
        const roleDef = window.CP_ROLES.find(function(r) { return r.key === roleKey; });
        hex = roleDef ? window._cpTone(hue, k, roleDef.s, roleDef.l) : window.CP_CURRENT_TEAL[roleKey];
    } else {
        hex = window.CP_CURRENT_TEAL[roleKey];
    }
    return hex || '#000000';
};
window._cpRoleHex = function(roleKey) {
    return window._cpRoleHexFor(roleKey, window._cpLiveAppliedHex);
};
// 💡 [2026-08-30 신규] "프로젝트 열기/삭제/복원" 목록의 파일 한 줄(row)이, 지금 화면에 적용 중인
// 테마가 아니라 "그 파일 자신이 저장해둔" 테마 색으로 보이도록 — 시트 탭바(renderSheetTabsBar)와
// 똑같은 원리. Drive appProperties.themeColor(가벼운 메타데이터 조회만으로 얻을 수 있음, 파일 내용
// 전체를 안 받아도 됨)를 기준으로 역할별 색을 계산해서 돌려준다.
window._driveRowThemeColors = function(file) {
    const hex = (file && file.appProperties && file.appProperties.themeColor) || null;
    return {
        bg: window._cpRoleHexFor('bg', hex),
        border: window._cpRoleHexFor('hoverBg', hex),
        hoverBg: window._cpRoleHexFor('zebraB', hex),
        hoverBorder: window._cpRoleHexFor('hoverBorder', hex),
        darkText: window._cpRoleHexFor('darkText', hex)
    };
};
window._cpXlsxRole = function(roleKey) {
    return window._cpRoleHex(roleKey).replace('#', '').toUpperCase();
};
// 🐛 [버그 수정] Calendar/Weekly Report의 LEVEL(WBS) 트리거 버튼(#gantt-filter-trigger-cal-wbs,
// #gantt-filter-trigger-wr-wbs)은 원본 HTML에 인라인 !important 스타일이 박혀 있어서(위 _cpApplyLive의
// "이 두 트리거 버튼은..." 주석 참고) 어떤 CSS :hover 규칙도 이걸 못 이긴다 — 실측 결과 마우스를
// 올려도 색이 전혀 안 바뀌었음. 베이스 색과 똑같이 hover도 JS로 직접 스타일을 바꿔야 한다.
// filter-active(실제 필터 적용중) 상태는 별도 파란 계열 강조색이라 건드리지 않고 그대로 둔다.
window._gftHover = function(el, entering) {
    if (!el || el.classList.contains('filter-active')) return;
    const bg = entering ? window._cpRoleHex('hoverBg') : window._cpRoleHex('bg');
    const border = entering ? window._cpRoleHex('hoverBorder') : window._cpRoleHex('hoverBg');
    el.style.setProperty('background', bg, 'important');
    el.style.setProperty('border-color', border, 'important');
    el.style.setProperty('color', window._cpRoleHex('darkText'), 'important');
};
window._cpApplyStoredTheme = function() {
    // 💡 [2026-08-31 수정] 프로젝트에 저장된 테마색이 없으면(신규/미설정 프로젝트) 예전엔 아무 것도
    //    적용하지 않아 하드코딩된 청록 그대로 보였다 — 이제 CP_DEFAULT_HEX(파랑)를 기본값으로 적용한다.
    const hex = (window.tabData && window.tabData.themeColor) || window.CP_DEFAULT_HEX;
    // 💡 [2026-08-30] 이 프로젝트가 실제로 저장해둔(또는 안 해둔) 테마를 "기준값"으로 기록 — 팔레트를
    // 열어 색을 이리저리 눌러보다가 결국 이 값으로 되돌아오면 dirty로 잡지 않기 위함.
    window._cpSavedThemeHex = hex || null;
    window._cpThemeDirty = false; // 방금 불러온 프로젝트는 아직 아무것도 안 건드린 깨끗한 상태
    if (hex && window._cpApplyLive) window._cpApplyLive(hex, true);
};
if (!window._cpPopulateTabDataWrapped) {
    window._cpPopulateTabDataWrapped = true;
    // 💡 [2026-09-04 FOUC 수정] DOMContentLoaded를 기다리지 않고 스크립트 실행 즉시 테마 적용.
    //    이 <script>는 <body> 안 line 2340에 있어서 앞의 모든 HTML이 이미 파싱된 상태임 —
    //    document.body가 존재하고 _cpApplyLive가 <style>을 즉시 삽입할 수 있다.
    //    (기존엔 DOMContentLoaded 안에 있어서 22~26번 스크립트까지 모두 로드된 후에야 적용됐고,
    //     그 사이 수 초간 청록 기본색이 보이는 FOUC가 발생했음.)
    //    ※ populateTabData 래핑은 22~26번 스크립트가 정의한 함수를 래핑해야 하므로 DOMContentLoaded 유지.
    window._cpApplyStoredTheme();
    window.addEventListener('DOMContentLoaded', function() {
        const _origPopulateTabData = window.populateTabData;
        window.populateTabData = function() {
            const ret = _origPopulateTabData ? _origPopulateTabData.apply(this, arguments) : undefined;
            window._cpApplyStoredTheme();
            return ret;
        };
    });
}
window._cpRevertLive = function() {
    const styleTag = document.getElementById('cp-live-style');
    if (styleTag) styleTag.textContent = '';
    ['gantt-filter-trigger-cal-wbs', 'gantt-filter-trigger-wr-wbs'].forEach(function(id) {
        const el = document.getElementById(id);
        if (!el || el.classList.contains('filter-active')) return;
        el.style.setProperty('background', '#e0f5f7', 'important');
        el.style.setProperty('border-color', '#a3d9e0', 'important');
        el.style.setProperty('color', '#00707d', 'important');
    });
    // 💡 --trans-text는 <style id="cp-live-style"> 안이 아니라 documentElement 인라인으로 직접 설정하므로
    // (CSS 커스텀 프로퍼티라 !important 규칙으로는 못 지움), 되돌리기 시 여기서도 같이 teal 기본값으로 되돌려야 함.
    document.documentElement.style.setProperty('--trans-text', '#00707d');
    ['--modal-hdr-bg', '--modal-hdr-line', '--modal-hdr-text', '--ui-cell-line', '--ui-head-tint', '--ui-zebra'].forEach(function(v) { document.documentElement.style.removeProperty(v); });
    window._cpLiveAppliedHex = null;
    window._cpUpdateApplyStatus();
    if (window._cpMarkRevertedForSave) window._cpMarkRevertedForSave();
    if (window.renderSheetTabsBar) window.renderSheetTabsBar();
};
window._cpUpdateApplyStatus = function() {
    const el = document.getElementById('cp-apply-status');
    if (!el) return;
    if (window._cpLiveAppliedHex) {
        el.textContent = '✅ 지금 실제 페이지에 적용 중 (' + window._cpLiveAppliedHex + ' 기반)';
        el.style.color = '#1f7a3d';
    } else {
        el.textContent = '⚪ 아직 미리보기만 — 실제 페이지는 원래 청록 그대로입니다';
        el.style.color = '#888';
    }
};

window._cpMarkPreset = function(hex) {
    hex = String(hex || '').toLowerCase();
    document.querySelectorAll('#cp-preset-swatches-list .cp-preset-dot').forEach(function(el) {
        el.style.boxShadow = (el.getAttribute('data-hex') === hex) ? '0 0 0 2px #333' : '0 0 0 1px #ddd';
    });
};
window.openColorPaletteModal = function() {
    // 💡 [2026-08-30 수정] 청록(#00707d) 프리셋만은 다른 프리셋처럼 _cpApplyLive(hex)로 "그 색을 새로
    // 적용"하는 게 아니라 _cpRevertLive()로 "원래 기본 상태로 되돌리기"를 호출한다 — 둘 다 화면에
    // 보이는 색은 똑같지만(청록 hue로 역산한 값이라), _cpApplyLive는 _cpLiveAppliedHex를 '#00707d'로
    // 남겨 "커스텀 색을 청록과 우연히 같게 골랐을 뿐"인 상태가 되어 저장 시 불필요하게 "변경사항
    // 있음"으로 잡히던 문제(예전 "↩️ 청록으로 되돌리기" 버튼이 이 구분을 위해 따로 있었음)가 있었다.
    // 🎨 [2026-11-26] 24색 — 12칸 두 줄(유채색 → 무채색·저채도 순). 지금 적용 중인 색은 진한 테두리로 표시.
    const _cpList = document.getElementById('cp-preset-swatches-list');
    _cpList.style.cssText = 'display:grid; grid-template-columns:repeat(12, 26px); gap:6px;';
    const _cpCur = String(window._cpLiveAppliedHex || '#00707d').toLowerCase();
    _cpList.innerHTML = window.CP_PRESET_DEFS.map(function(d) {
        const hex = d.hex;
        const isDefault = hex === '#00707d';
        const action = isDefault ? "window._cpRevertLive();" : "window._cpApplyLive('" + hex + "');";
        const name = window._t(d.ko, d.en);
        const title = name + ' ' + hex + (isDefault ? window._t(' (기본 청록 — 클릭하면 원래대로 되돌아갑니다)', ' (default teal — click to go back to the original)') : '');
        const ring = hex === _cpCur ? '0 0 0 2px #333' : '0 0 0 1px #ddd';
        return '<div class="cp-preset-dot" data-hex="' + hex + '" onclick="window._cpRenderPreview(\'' + hex + '\'); ' + action + ' window._cpMarkPreset(\'' + hex + '\');" title="' + title + '" style="width:26px; height:26px; border-radius:50%; background:' + hex + '; cursor:pointer; border:2px solid #fff; box-shadow:' + ring + ';"></div>';
    }).join('');
    // 🐛 [버그 수정] "직접 선택" 칸이 항상 하드코딩 기본값(#2c5f8a)에서 시작해서, 이미 다른 색(예:
    // 빨강)이 저장/적용돼 있는 프로젝트에서 로고를 눌러 팔레트를 열기만 해도 그 기본값으로 미리보기가
    // 그려지며(아래 _cpRenderPreview가 라이브 모드일 때 자동 재적용) 실제 테마가 조용히 바뀌었었다.
    // 지금 실제로 적용 중인 색이 있으면 그 색으로 칸을 먼저 맞춰서, 아무것도 새로 고르지 않았으면
    // 정말 아무 변화도 없도록 한다.
    document.getElementById('cp-custom-color').value = window._cpLiveAppliedHex || window.CP_DEFAULT_HEX;
    window._cpRenderPreview(window._cpLiveAppliedHex || document.getElementById('cp-custom-color').value || window.CP_DEFAULT_HEX);
    window._cpUpdateApplyStatus();
    // 🐛 [2026-09-08 버그수정] "이색저색 눌러보다가 아무것도 안 하고 X로 닫으면 원래 색으로 안 돌아가고
    //    마지막으로 눌러본 색 그대로 남는다"는 제보 — 원인은 프리셋/직접선택을 누르는 즉시 _cpApplyLive가
    //    화면 적용은 물론 tabData.themeColor·dirty 플래그까지 바로 확정해버려서, "미리보기"와 "확정"이
    //    구분되지 않았던 것(다음 자동저장 때 의도치 않은 색이 그대로 영구 저장될 위험까지 있었음).
    //    열 때의 상태를 스냅샷으로 남겨두고, 닫을 때(closeColorPaletteModal) 그 사이 바뀌었으면
    //    유지할지 물어보고, "아니오"면 스냅샷 그대로(화면·저장대상·dirty 플래그 전부) 되돌린다.
    window._cpModalSnapshot = {
        liveHex: window._cpLiveAppliedHex,
        themeColor: window.tabData ? window.tabData.themeColor : undefined,
        dirty: window._cpThemeDirty
    };
    document.getElementById('color-palette-modal-overlay').style.display = 'block';
    document.getElementById('color-palette-modal').style.display = 'block';
    if (window.bringModalToFront) window.bringModalToFront('color-palette-modal');
};
// 열 때 스냅샷으로 화면·저장대상(tabData.themeColor)·dirty 플래그를 전부 되돌림
window._cpRevertToSnapshot = function() {
    const snap = window._cpModalSnapshot;
    if (!snap) return;
    if (snap.liveHex) window._cpApplyLive(snap.liveHex, true);
    else if (window._cpRevertLive) window._cpRevertLive();
    if (window.tabData) {
        if (snap.themeColor === undefined) delete window.tabData.themeColor;
        else window.tabData.themeColor = snap.themeColor;
    }
    window._cpThemeDirty = !!snap.dirty;
    if (window._cpUpdateApplyStatus) window._cpUpdateApplyStatus();
    // 🐛 [2026-09-13 버그수정] tabData.themeColor가 복구된 "후"에 시트 탭을 다시 그려야
    //    올바른 원래 색으로 표시됨 — _cpApplyLive 내부의 첫 번째 renderSheetTabsBar 호출은
    //    tabData.themeColor가 아직 변경된 색인 상태에서 실행되므로 탭이 바뀐 색으로 그려진다.
    if (window.renderSheetTabsBar) window.renderSheetTabsBar();
};
window.closeColorPaletteModal = function() {
    // 직접 선택 드래그 중이던 디바운스가 닫힌 뒤 뒤늦게 적용되는 것 방지
    if (window._cpApplyLiveTimer) { clearTimeout(window._cpApplyLiveTimer); window._cpApplyLiveTimer = null; }
    const snap = window._cpModalSnapshot;
    if (snap && window._cpLiveAppliedHex !== snap.liveHex) {
        const keep = confirm(window._t('🎨 테마 색상을 변경하셨습니다.\n\n이대로 유지하시겠습니까?\n\n(취소를 누르면 이 창을 열기 전 색상으로 되돌아갑니다)', '🎨 You changed the theme color.\n\nKeep this change?\n\n(Cancel reverts to the color from before opening this window)'));
        if (!keep) window._cpRevertToSnapshot();
    }
    window._cpModalSnapshot = null;
    document.getElementById('color-palette-modal-overlay').style.display = 'none';
    document.getElementById('color-palette-modal').style.display = 'none';
};
if (window._makeDraggable) window._makeDraggable('color-palette-modal', 'cp-modal-header');
if (window._bindClickToFront) window._bindClickToFront('color-palette-modal');
