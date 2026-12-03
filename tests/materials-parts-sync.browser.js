// 🔁 주요자재 ↔ 주요부품(PARTS) 연동(js/92) 하네스 — 브라우저 콘솔에서 `await __mpsTest()`
//   ⚠️ 빈 앱(프로젝트 안 연 상태)에서만 돌릴 것 — tabData 를 합성값으로 바꾼다.
//      NAS 에 안 붙게 하려면 이 출처에서 먼저 localStorage.gantt_storage_backend='drive' 후 새로고침.
//   가짜는 경계 셋뿐: loadElecPartLibrary · loadPanelLibrary · _dsFindPanelSpecs(NAS 목록).
//   비교표 그리기·주요자재 화면·묻는 창·적용은 진짜 코드.
//   ⚠️ 한 번 돌리면 새로고침 후 다시(묻는 창 대기열이 남는다).
window.__mpsTest = async function () {
    if (window.currentDriveFileId) throw new Error('프로젝트가 열려 있습니다 — 빈 앱에서 돌리세요');
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var res = [], ok = function (name, cond, info) { res.push((cond ? '✅ ' : '❌ ') + name + (cond ? '' : ' ' + JSON.stringify(info))); };
    var LIB = { items: [
        { model: '111111_ADB-ALPHA', specs: { 'Item Code': '111111', 'Part Name': 'ADB-ALPHA' } },
        { model: '222222_ADB-BETA', specs: { 'Item Code': '222222', 'Part Name': 'ADB-BETA' } }] };
    var PLIB = { panels: [{ model: 'MV315QHM-N41', specs: { 'Item Code': '555555', 'Part Name': 'MV315QHM-N41' } }] };
    window.loadElecPartLibrary = async function () { return LIB; };
    window.loadPanelLibrary = async function () { return PLIB; };
    window._epLibCache = { adbd: LIB, panel: PLIB };
    window._dsFindPanelSpecs = async function () { return {}; };
    var mats = function () { return window.MATERIAL_FIXED_CATEGORIES.map(function (c) { return { category: c, ktkPn: '', description: '', cost: '', useForAnalysis: false }; }); };
    var m1 = mats(); var a = m1.find(function (r) { return r.category === 'AD BOARD'; }); a.ktkPn = '111111'; a.description = 'ADB-ALPHA';
    var p = m1.find(function (r) { return r.category === 'PANEL'; }); p.ktkPn = '555555'; p.description = 'MV315QHM-N41';
    window.tabData = { projectModels: [{ unitId: 'MVD', materials: m1 }, { unitId: 'TVD', materials: mats() }], elecCompare: {}, panelCompare: { selectedModels: [], notes: {} } };
    window.renderProjectModels();
    var ec = function () { return window.tabData.elecCompare.adbd; };

    await window.renderElecCompareTab('adbd');
    ok('① 주요자재 부품이 비교표에 자동 등록', ec().selectedModels.indexOf('111111_ADB-ALPHA') !== -1, ec().selectedModels);
    window.elecCompareRemove('adbd', '111111_ADB-ALPHA'); await sleep(600);
    ok('① 사람이 뺀 부품은 되살리지 않음', ec().selectedModels.length === 0, ec().selectedModels);

    window.elecCompareAddFromLibrary('adbd', '222222_ADB-BETA'); await sleep(1000);
    var ov = document.getElementById('mps-ask-overlay');
    ok('② 비교표에 넣으면 묻는 창', !!ov);
    var sel = ov ? [].map.call(ov.querySelectorAll('select[data-mps-mi]'), function (s) { return s.value; }) : [];
    ok('② 다른 값 모델=그대로, 빈 모델=채우기 기본', sel.join(',') === 'keep,fill', sel);
    if (ov) ov.querySelector('[data-mps-act="apply"]').click();
    await sleep(800);
    var ab = function (i) { return window.tabData.projectModels[i].materials.find(function (r) { return r.category === 'AD BOARD'; }); };
    ok('② 적용 → 모델 #2 만 채움', ab(1).ktkPn === '222222' && ab(1).description === 'ADB-BETA' && ab(0).ktkPn === '111111', [ab(0), ab(1)]);

    var row = function (mi, cat) { return [].find.call(document.querySelectorAll('#sum-materials-rows-a-' + mi + ' tr'), function (r) { return r.cells[0].textContent.trim() === cat; }); };
    var k = row(0, 'AD BOARD').querySelector('[data-field="ktkPn"]'); k.value = '777777'; k.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(1500);
    var d = row(0, 'AD BOARD').querySelector('[data-field="description"]'); d.value = 'EPS-X'; d.dispatchEvent(new Event('change', { bubbles: true }));
    await sleep(1500);
    var n7 = ec().selectedModels.filter(function (s) { return /^777777/.test(s); }).length;
    ok('① 칸을 고치면 바로 등록 · 코드 먼저/이름 나중이어도 한 열', n7 === 1, ec().selectedModels);

    await window.renderPanelCompareTab(); await sleep(500);
    ok('① PANEL 도 자동 등록(옛 자동 반영과 겹치지 않음)', window.tabData.panelCompare.selectedModels.join() === 'MV315QHM-N41', window.tabData.panelCompare.selectedModels);
    console.log(res.join('\n'));
    return res;
};
