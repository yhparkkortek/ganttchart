// 🎬 동영상용 가상 제품 자료 — BOM·재료비·부품 사양·제품 목록·주소록·3D 조립품·도면. 전부 지어낸 값이다(실제 자료 금지).
import zlib from 'node:zlib';

// ── BOM: [레벨, 코드, 내역, 수량, 단위, 원, 그룹, 제조사, 설치지점]
const BOM_ROWS = [
    [1, '770101', 'COVER BACK DEMO 32', 1, 'EA', 18500, '기구/METAL', 'DEMO METAL', ''],
    [2, '770102', 'COVER BRACKET VESA', 1, 'EA', 2100, '기구/METAL', 'DEMO METAL', ''],
    [1, '770201', 'BASE FRAME DEMO 32', 1, 'EA', 21400, '기구/METAL', 'DEMO METAL', ''],
    [1, '770301', 'ADB ASSY DEMO-AD100', 1, 'EA', 48200, 'PBA/ADB', 'DEMO BOARD', ''],
    [2, '770311', 'IC SCALER DEMO-SC7', 1, 'EA', 9800, '회로자재/IC', 'DEMO SEMI', 'U1'],
    [2, '770312', 'IC EEPROM 24C02', 1, 'EA', 120, '회로자재/IC', 'DEMO SEMI', 'U2'],
    [2, '770313', 'RES>S,CHP,1608,10K', 4, 'EA', 3, '회로자재/RESISTOR', 'DEMO RES', 'R1,R2,R3,R4'],
    [2, '770314', 'CAP>S,CER,1608,1UF', 4, 'EA', 8, '회로자재/CAPACITOR', 'DEMO CAP', 'C1,C2,C3,C4'],
    [2, '770315', 'CON>D,NOR,SMW200-05,5P1MS,200', 1, 'EA', 150, '회로자재/CONNECTOR', 'DEMO CON', 'J1'],
    [2, '770316', 'JACK HDMI>S,FEMALE,19P', 1, 'EA', 420, '회로자재/CONNECTOR', 'DEMO CON', 'J2'],
    [1, '770401', 'CONVERTER ASSY DEMO-CV60', 1, 'EA', 15600, 'PBA/CONVERTER', 'DEMO POWER', ''],
    [1, '770501', 'TOUCH CTRL ASSY DEMO-TC10', 1, 'EA', 12900, 'PBA/TOUCH', 'DEMO TOUCH', ''],
    [1, '770601', 'PANEL MODULE DEMO 32 UHD', 1, 'EA', 152000, '패널/PANEL MODULE', 'DEMO DISPLAY', ''],
    [2, '770602', 'PANEL 32.0 UHD DEMO-P320', 1, 'EA', 121000, '패널/LCD PANEL', 'DEMO DISPLAY', ''],
    [2, '770603', 'BLU ASSY 32.0', 1, 'EA', 28000, '패널/BLU', 'DEMO LIGHT', ''],
    [1, '770701', 'TSP PCT>32.0,10P,3.0T', 1, 'EA', 38500, '패널/TSP', 'DEMO TOUCH', ''],
    [1, '770801', 'HARNESS POWER 5P 250MM', 1, 'EA', 1300, '전장/HARNESS', 'DEMO CABLE', ''],
    [1, '770802', 'HARNESS LVDS 51P 180MM', 2, 'EA', 2600, '전장/HARNESS', 'DEMO CABLE', ''],
    [1, '770901', 'SCREW M3X6 NI', 8, 'EA', 15, '기구/SCREW', 'DEMO SCREW', ''],
    [1, '770902', 'TAPE FOAM 10X50', 0, 'EA', 40, '기구/TAPE', 'DEMO TAPE', ''],
    [1, '770951', 'LABEL RATING DEMO', 1, 'EA', 90, '기구/LABEL', 'DEMO LABEL', ''],
    [1, '770961', 'BOX OUTER DEMO 32', 1, 'EA', 3400, '포장자재/BOX', 'DEMO PACK', '']
];
const bomRow = ([lv, c, d, q, u, p, g, m, loc]) => ({ _level: lv, STUFE: String(lv), IDNRK: c, OJTXP: d, MENGE: String(q), MMEIN: u, STPRS1: String(p), PEINH1: '1', WGBEZ60: g, MFRPN: m, EBORT: loc, FERTH: '이회로', MMSTA: '' });
export function demoBom(pn, rows = BOM_ROWS, days = 41) {
    return { material: pn, plant: '1000', explosion: 'multi', hierarchyOk: true, layout: '', fetchedAt: new Date(Date.now() - days * 86400000).toISOString(), totalRows: rows.length, rows: rows.map(bomRow), notes: {}, locations: {}, _collapsed: {} };
}
export const BOM_UPPER = () => demoBom('990021');
export const BOM_LOWER = () => demoBom('990011', BOM_ROWS.filter(r => !/^7705|^7707/.test(r[1])).map(r => r[1] === '770101' ? [1, '770105', 'COVER BACK DEMO 32 LOWER', ...r.slice(3)] : r), 3);

// ── 주요자재(모델 카드)
export const MATERIALS = () => [['PANEL', '770602', 'DEMO-P320'], ['TSP/GLASS', '770701', 'DEMO-TS32'], ['TOUCH CTRL', '770501', 'DEMO-TC10'], ['AD BOARD', '770301', 'DEMO-AD100'], ['CONVERTER', '770401', 'DEMO-CV60'], ['METAL', '770101', 'COVER BACK DEMO 32']]
    .map(([category, ktkPn, description]) => ({ category, ktkPn, description, cost: '', useForAnalysis: false }));

// ── 재료비(예시 금액, $)
const MC = [['LCM', 'PANEL', '770602', 'DEMO-P320 32" UHD', 88, 0], ['LCM', 'BLU', '770603', 'BLU ASSY 32', 20.5, 0], ['TOUCH', 'TSP', '770701', 'PCT 10 point, 3T', 28.3, 1500], ['TOUCH', 'CTRL', '770501', 'DEMO-TC10', 9.5, 0], ['ELEC', 'AD BOARD', '770301', 'DEMO-AD100', 35.4, 800], ['ELEC', 'CONVERTER', '770401', 'DEMO-CV60', 11.5, 500], ['ELEC', 'HARNESS', '770801', 'Power / LVDS', 4.8, 0], ['MECH', 'METAL', '770101', 'Cover back / Frame', 29.3, 3200], ['MECH', 'ETC', '770901', 'Screw, Tape, Label', 1.2, 0], ['PACKING', 'BOX', '770961', 'Outer box', 2.5, 300]];
const mcRows = f => MC.map(([type, item, pn, spec, c, nre]) => { const v = +(c * (f[item] || 1)).toFixed(2); return { type, item, group: '', pn, spec, protoBCost: '', protoBNre: '', protoCost: String(+(v * 1.12).toFixed(2)), protoNre: nre ? String(nre) : '', mpCost: String(v), mpNre: '', note: '' }; });
export const MC_REVS = () => ({ R1: mcRows({}), R2: mcRows({ PANEL: .94, 'AD BOARD': 1.06, METAL: .9 }) });

// ── 부품 라이브러리(팀 공용 파일 모양)
const item = (model, specs) => ({ model, specs, connectors: [], images: [], files: [], updatedAt: new Date().toISOString() });
export const LIBS = () => ({
    'PanelSpecLibrary_Shared.json': { panels: [['DEMO-P320', '770602', '120mA', '58V', '500:1'.replace('500', '1000')], ['DEMO-P320A', '770612', '140mA', '62V', '1200:1']].map(([model, code, la, lv, cr]) => ({ model, updatedAt: new Date().toISOString(), specs: { 'Panel Brand': 'DEMO DISPLAY', 'Item Code': code, 'Part Name': model, Revision: 'V1', 'Panel Type': 'a-Si TFT-LCD', 'Diagonal Size': '32.0"', 'Dot Resolution': '3840(RGB) x 2160', 'Pixel Configuration': 'RGB Vertical Stripe', 'Aspect Ratio': '16:9', 'Dot Pitch (HxV)': '0.18159 x 0.18159 mm', 'Active Area (HxV)': '697.3 x 392.2 mm', 'Outline Dimension (HxV)': '712 x 412 mm', 'Outline Depth': '12 mm', 'Display Mode': 'IPS, Normally Black', 'Brightness (Min/Typ) (cd/m²)': '350 / 400', 'Transmissive Contrast Ratio': cr, 'Display Color': '1.07B (10 bit)', 'NTSC Ratio': '72%', 'Viewing Angle (L/R/U/D)': '89/89/89/89', 'Response Time': '14 ms', 'Color Temperature': '9300K', 'White Color Coordinates': 'x 0.285, y 0.293', 'Lamp Life Time (Hrs)': '50,000', 'Lamp Voltage': lv, 'Lamp Current': la, 'Operating Temperature': '0 ~ 50 °C', 'Storage Temperature': '-20 ~ 60 °C', 'Vertical Frequency': '60 Hz' } })) },
    'ElecPartLib_ADBD_Shared.json': { items: [
        item('DEMO-AD100', { Brand: 'DEMO BOARD', 'Item Code': '770301', 'Part Name': 'DEMO-AD100', Revision: 'R02', 'Item Description': 'ADB ASSY DEMO-AD100', Application: '32" UHD Touch Monitor', 'Max/Native Resolution': '3840 x 2160 @ 60Hz', 'Scaler IC': 'DEMO-SC7', 'Input Signal': 'HDMI 2.0, DP 1.2', 'Output Signal': 'V-by-One 8 lane', 'Color Depth': '10 bit', 'Resize Function': 'Enable', 'Flip/Mirror Function': 'Enable', 'OSD Rotation Function': 'Enable', 'Input Voltage': '24V', 'Input Power/Current': '0.8A', 'Board Size (WxH)': '160 x 110 mm', 'Outline Depth': '14 mm', 'Power Connector': '5 pin, 2.0 mm', 'Input Connector (Model/Pins)': 'HDMI 19P / DP 20P' }),
        item('DEMO-AD200', { Brand: 'DEMO BOARD', 'Item Code': '770302', 'Part Name': 'DEMO-AD200', Revision: 'R00', 'Item Description': 'ADB ASSY DEMO-AD200', Application: '32~55" UHD Monitor', 'Max/Native Resolution': '3840 x 2160 @ 120Hz', 'Scaler IC': 'DEMO-SC9', 'Input Signal': 'HDMI 2.1, DP 1.4', 'Output Signal': 'V-by-One 16 lane', 'Color Depth': '10 bit', 'Resize Function': 'Enable', 'Flip/Mirror Function': 'Disable', 'OSD Rotation Function': 'Enable', 'Input Voltage': '24V', 'Input Power/Current': '1.1A', 'Board Size (WxH)': '180 x 120 mm', 'Outline Depth': '16 mm', 'Power Connector': '6 pin, 2.5 mm', 'Input Connector (Model/Pins)': 'HDMI 19P x 2 / DP 20P' })] },
    'ElecPartLib_CONVBD_Shared.json': { items: [item('DEMO-CV60', { Brand: 'DEMO POWER', 'Item Code': '770401', 'Part Name': 'DEMO-CV60', Revision: 'R01', 'Suitable Load': '32" BLU 2 string', 'Input Voltage (Min/Typ/Max)': '21.6 / 24 / 26.4 V', 'Output Voltage (Min/Max)': '40 / 70 V', 'String Output Current (Min/Typ/Max)': '50 / 120 / 150 mA', 'Output Power (Max)': '60 W' })] },
    'ElecPartLib_TOUCHCTRL_Shared.json': { items: [item('DEMO-TC10', { Brand: 'DEMO TOUCH', 'Item Code': '770501', 'Part Name': 'DEMO-TC10', Revision: 'R01', 'Touch Resolution': '4096 x 4096', Interface: 'USB 2.0', 'Multi Touch': '10 points', 'Scan Speed': '100 Hz', 'Response Time': '15 ms', Linearity: '±1.0 mm', Accuracy: '±1.5 mm', 'Accuracy at Edge': '±2.0 mm', 'Input Voltage': '5V' })] },
    'ElecPartLib_TSPGLASS_Shared.json': { items: [item('DEMO-TS32', { Brand: 'DEMO TOUCH', 'Item Code': '770701', 'Part Name': 'DEMO-TS32', 'Item Description': 'TSP PCT>32.0,10P,3.0T' })] }
});

// ── 제품 목록(Project list) — 전부 예시
const PL = [['990021', 'DEMO', 'SAMPLE 32', 'TOUCH', 'DEMO SAMPLE 32 UPPER', '개발', 'DEMO DISPLAY', 'DEMO-P320', '32.0', '3840x2160', 'DEMO-AD100', 'DEMO-CV60', 'DEMO-TC10', '김데모'], ['990011', 'DEMO', 'SAMPLE 32', 'MONITOR', 'DEMO SAMPLE 32 LOWER', '개발', 'DEMO DISPLAY', 'DEMO-P320', '32.0', '3840x2160', 'DEMO-AD100', 'DEMO-CV60', '', '김데모'], ['990002', 'DEMO', 'KIOSK 55', 'TOUCH', 'DEMO KIOSK 55', '개발', 'DEMO DISPLAY', 'DEMO-P550', '55.0', '3840x2160', 'DEMO-AD200', 'DEMO-CV90', 'DEMO-TC20', '김데모'], ['990005', 'DEMO', 'WALL 43', 'MONITOR', 'DEMO WALL 43', '양산', 'SAMPLE PANEL', 'SP-430A', '43.0', '1920x1080', 'DEMO-AD050', 'DEMO-CV60', '', '최펌웨'], ['990003', 'SAMPLECO', 'CURVED 49', 'CURVED', 'SAMPLECO CURVED 49', '개발', 'SAMPLE PANEL', 'SP-490C', '49.0', '3840x1080', 'DEMO-AD200', 'DEMO-CV90', 'DEMO-TC20', '이회로'], ['990004', 'SAMPLECO', 'SLIM 27', 'TOUCH', 'SAMPLECO SLIM 27', '양산', 'DEMO DISPLAY', 'DEMO-P270', '27.0', '2560x1440', 'DEMO-AD100', 'DEMO-CV40', 'DEMO-TC10', '박기구'], ['980032', 'SAMPLECO', 'SLIM 32', 'TOUCH', 'SAMPLECO SLIM 32', '양산', 'DEMO DISPLAY', 'DEMO-P320', '32.0', '3840x2160', 'DEMO-AD100', 'DEMO-CV60', 'DEMO-TC10', '박기구'], ['980027', 'DEMO', 'BASIC 27', 'MONITOR', 'DEMO BASIC 27', '단종', 'SAMPLE PANEL', 'SP-270B', '27.0', '1920x1080', 'DEMO-AD050', 'DEMO-CV40', '', '이회로'], ['980024', 'DEMO', 'BASIC 24', 'MONITOR', 'DEMO BASIC 24', '양산', 'SAMPLE PANEL', 'SP-240B', '24.0', '1920x1080', 'DEMO-AD050', 'DEMO-CV40', '', '이회로'], ['980021', 'SAMPLECO', 'MINI 21', 'TOUCH', 'SAMPLECO MINI 21', '양산', 'SAMPLE PANEL', 'SP-215A', '21.5', '1920x1080', 'DEMO-AD050', 'DEMO-CV30', 'DEMO-TC10', '박기구'], ['980055', 'SAMPLECO', 'SIGN 55', 'MONITOR', 'SAMPLECO SIGN 55', '양산', 'DEMO DISPLAY', 'DEMO-P550', '55.0', '3840x2160', 'DEMO-AD200', 'DEMO-CV90', '', '최펌웨'], ['980043', 'DEMO', 'SIGN 43', 'MONITOR', 'DEMO SIGN 43', '양산', 'SAMPLE PANEL', 'SP-430A', '43.0', '3840x2160', 'DEMO-AD200', 'DEMO-CV60', '', '최펌웨']];
export const PROJECT_LIST = () => ({ savedAt: new Date().toISOString(), history: [], rows: PL.map((r, i) => ({ no: String(i + 1), ktkPn: r[0], customer: r[1], factory: 'DEMO', project: r[2], type: r[3], desc: r[4], status: r[5], panelMfr: r[6], panel: r[7], panelInch: r[8], resolution: r[9], adbd: r[10], bluDriver: r[11], touchCtrl: r[12], ownerHw: r[13], ownerFw: '최펌웨', ownerMech: '박기구', power1: '24V 3A', gamma: '2.2', colorTemp: '9300', luminance: '300-400', inputSignal: 'HDMI', glassThk: r[12] ? '3.0' : '', cableHdmi: '1', certCe: 'O', certCb: 'O', certFcc: 'O', salesTotal: String((i * 370) % 2900 + 240) })) });

export const ADDRESS = () => ({ savedAt: new Date().toISOString(), addressBook: [['김데모', 'Demo Kim', '개발3팀', '책임', 'demo', '100000001'], ['이회로', 'Circuit Lee', '개발3팀', '선임', 'lee', '100000002'], ['박기구', 'Mech Park', '개발3팀', '책임', 'park', ''], ['최펌웨', 'Firm Choi', '개발3팀', '선임', 'choi', '100000004'], ['정품질', 'Quality Jung', '품질팀', '책임', 'jung', ''], ['한팀장', 'Lead Han', '개발3팀', '팀장', 'han', '100000006'], ['오구매', 'Buy Oh', '구매팀', '선임', 'oh', ''], ['Alex Demo', 'Alex Demo', 'DEMO', 'Engineer', 'alex', ''], ['Mina Demo', 'Mina Demo', 'DEMO', 'Buyer', 'mina', '']].map(([name, nameEn, dept, title, id, telegramId], i) => ({ name, nameEn, dept, title, email: id + '@example.com', mobile: '010-0000-000' + i, phone: '', telegramId })) });

// ── 3D 조립품 — 상자를 모아 만든 모니터(앱의 3D 저장본 형식 그대로). x 가로 · y 세로 · z 두께
function boxes(list) {
    const pos = [], nrm = [], idx = [];
    const F = [[[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]], [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]], [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]]];
    for (const [x, y, z, w, h, d] of list) for (const [n, q] of F) {
        const b = pos.length / 3;
        for (const p of q) { pos.push(x + p[0] * w, y + p[1] * h, z + p[2] * d); nrm.push(...n); }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return { pos, nrm, idx };
}
const frame = (w, h, t, z, d) => [[-w / 2, -h / 2, z, w, t, d], [-w / 2, h / 2 - t, z, w, t, d], [-w / 2, -h / 2 + t, z, t, h - 2 * t, d], [w / 2 - t, -h / 2 + t, z, t, h - 2 * t, d]];
const PARTS3D = [
    ['770101 COVER BACK', [.25, .27, .3], [[-372, -222, -62, 744, 444, 2], ...frame(744, 444, 2, -60, 40), [-60, -60, -66, 120, 120, 4]]],
    ['770201 BASE FRAME', [.72, .74, .77], [[-360, -210, -20, 720, 420, 2], ...frame(720, 420, 6, -18, 10), [-300, -150, -24, 20, 300, 4], [280, -150, -24, 20, 300, 4]]],
    ['770301 ADB ASSY', [.1, .45, .25], [[-120, -10, -32, 160, 110, 2], [-70, 30, -36, 34, 34, 4], [-115, 88, -40, 24, 12, 8], [-84, 88, -42, 30, 12, 10], [-10, 60, -35, 16, 16, 3], [10, 0, -40, 20, 8, 8]]],
    ['770401 CONVERTER ASSY', [.12, .4, .5], [[70, -10, -32, 130, 70, 2], [85, 5, -44, 26, 26, 12], [125, 5, -44, 26, 26, 12], [170, 10, -38, 18, 30, 6]]],
    ['770501 TOUCH CTRL ASSY', [.15, .3, .55], [[-60, -110, -32, 90, 50, 2], [-30, -95, -35, 18, 18, 3], [8, -100, -37, 14, 28, 5]]],
    ['770603 BLU', [.93, .93, .88], [[-356, -206, -7, 712, 412, 8]]],
    ['770602 PANEL', [.1, .12, .16], [[-354, -202, 2, 708, 404, 3]]],
    ['770701 TSP GLASS', [.45, .62, .75], [[-372, -222, 8, 744, 444, 3]]],
    ...[[-340, -190], [0, -190], [330, -190], [-340, 184], [0, 184], [330, 184], [-340, 0], [330, 0]].map(([x, y]) => ['770901 SCREW M3', [.8, .7, .4], [[x, y, -68, 8, 8, 4], [x + 2.5, y + 2.5, -64, 3, 3, 14]]])
];
export const STEP_BYTES = Buffer.from('ISO-10303-21;\n/* DEMO - 화면 시연용, 형상은 저장본에 있음 */\n'.padEnd(2400000, ' '));
export function demoMesh() {
    const ms = PARTS3D.map(([name, color, b]) => ({ name, color, ...boxes(b) }));
    const head = { v: 1, srcSize: STEP_BYTES.length, ms: 4000, root: { name: 'DEMO 32 ASSY', meshes: [], children: ms.map((m, i) => ({ name: m.name, meshes: [i], children: [] })) }, meshes: ms.map(m => ({ name: m.name, color: m.color, np: m.pos.length, nn: m.nrm.length, ni: m.idx.length })) };
    let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4)]);
    const len = Buffer.alloc(4); len.writeUInt32LE(h.length);
    return zlib.gzipSync(Buffer.concat([len, h, ...ms.flatMap(m => [Buffer.from(new Float32Array(m.pos).buffer), Buffer.from(new Float32Array(m.nrm).buffer), Buffer.from(new Uint32Array(m.idx).buffer)])]));
}

// ── 그림(SVG → 촬영기가 PNG 로 바꿔 가짜 저장소에 넣는다)
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Malgun Gothic,sans-serif"><rect width="${w}" height="${h}" fill="#fff"/>${body}</svg>`;
const rr = (x, y, w, h, f = 'none', s = '#333', r = 6, sw = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${s}" stroke-width="${sw}"/>`;
const tx = (x, y, t, s = 24, c = '#333', a = 'middle', b = 600) => `<text x="${x}" y="${y}" font-size="${s}" fill="${c}" text-anchor="${a}" font-weight="${b}">${t}</text>`;
export const ART = {
    rear: { w: 1500, h: 950, s: svg(1500, 950, rr(60, 60, 1380, 830, '#f4f6f8') + rr(110, 110, 1280, 730, '#e3e8ec', '#7b8794') + rr(350, 260, 330, 230, '#bfe3cd', '#2f7d4f') + tx(515, 385, 'AD BOARD', 30, '#1f5c38') + rr(760, 260, 270, 150, '#bfdfe8', '#2a6f85') + tx(895, 345, 'CONVERTER', 28, '#1d5263') + rr(480, 590, 210, 120, '#c9d4f0', '#3b5499') + tx(585, 660, 'TOUCH CTRL', 25, '#2b3f78') + '<path d="M680 330 L760 330" stroke="#c0392b" stroke-width="7" fill="none"/><path d="M515 490 C515 540 585 540 585 590" stroke="#555" stroke-width="7" fill="none"/>' + [[140, 140], [730, 140], [1330, 140], [140, 790], [730, 790], [1330, 790]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="#d9c27a" stroke="#8a7430" stroke-width="3"/>`).join('') + tx(750, 925, 'DEMO 32 - 후면 (커버 제거)', 24, '#666')) },
    label: { w: 900, h: 560, s: svg(900, 560, rr(10, 10, 880, 540, '#fff', '#222', 14, 5) + tx(450, 80, 'LCD MONITOR', 44, '#222') + '<line x1="40" y1="110" x2="860" y2="110" stroke="#222" stroke-width="3"/>' + tx(60, 180, 'MODEL :', 30, '#222', 'start') + tx(60, 240, 'RATING :', 30, '#222', 'start') + tx(60, 300, 'DATE :', 30, '#222', 'start') + rr(60, 350, 420, 140, '#f7f7f7', '#bbb', 4, 2) + rr(640, 340, 150, 150, '#f7f7f7', '#bbb', 4, 2) + tx(450, 530, 'DEMO LABEL 770951', 20, '#888')) },
    product: { w: 1200, h: 760, s: svg(1200, 760, rr(60, 60, 1080, 600, '#eceff1') + rr(90, 90, 1020, 540, '#f8f9fa', '#90a4ae', 4, 2) + rr(520, 300, 160, 130, '#fff', '#607d8b') + tx(600, 375, 'VESA 100', 22, '#607d8b') + rr(220, 520, 190, 60, '#dfe6ea', '#90a4ae', 4, 2) + tx(315, 558, 'I/O', 22, '#607d8b') + tx(600, 715, 'DEMO 32 REAR VIEW', 26, '#555')) }
};

// ── 보드 거버 — 100 × 70 mm, 패드·배선·실크·드릴·부품 좌표·넷리스트
export function demoGerberZip() {
    const u = v => Math.round(v * 1e5), head = a => ['%FSLAX35Y35*%', '%MOMM*%', ...a, 'G01*'];
    const P = [], silk = [], nets = {}, cu = [], cb = [], place = [], via = [];   // P: 패드 [x,y,w,h]
    const pad = (ref, n, x, y, w, h, net) => { P.push([x, y, w, h]); if (net) (nets[net] = nets[net] || []).push([`${ref}-${n}`, x, y]); };
    const rect = (x, y, w, h) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].forEach((p, i) => silk.push(`X${u(x + p[0] * w / 2)}Y${u(y + p[1] * h / 2)}D0${i ? 1 : 2}*`));
    const add = (ref, val, fp, x, y, w, h) => { place.push([ref, val, fp, x, y]); rect(x, y, w, h); };
    const ic = (ref, val, x, y, n, net) => { add(ref, val, 'SO' + n, x, y, n / 2 * 1.27 + 1, 7.5); for (let i = 0; i < n; i++) { const t = i < n / 2; pad(ref, i + 1, x + ((t ? i : n - 1 - i) - (n / 2 - 1) / 2) * 1.27, y + (t ? -5 : 5), .6, 1.8, net[i]); } };
    ic('U1', 'DEMO-SC7', 46, 36, 28, ['SCL', 'SDA', 'RST', 'PWM', 'RX0', 'TX0', 'GND', 'HD0', 'HD1', 'HD2', 'HD3', 'HD4', 'HD5', 'GND', 'VCC', 'L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'VCC', 'WP', 'IR', 'KEY', 'VCC']);
    ic('U2', '24C02', 76, 38, 8, ['GND', 'GND', 'GND', 'GND', 'SDA', 'SCL', 'WP', 'VCC']);
    const two = (ref, val, x, y, a, b) => { add(ref, val, '0603', x, y, 3.2, 1.6); pad(ref, 1, x - .9, y, .9, 1, a); pad(ref, 2, x + .9, y, .9, 1, b); };
    [['R1', 'SCL'], ['R2', 'SDA'], ['R3', 'RST'], ['R4', 'WP']].forEach(([r, n], i) => two(r, '10K', 62 + (i % 2) * 6, 22 + (i >> 1) * 4, n, 'VCC'));
    [0, 1, 2, 3].forEach(i => two('C' + (i + 1), '1uF', 30 + i * 9, 50, 'VCC', 'GND'));
    add('J1', 'SMW200-05', 'CON5', 86, 60, 12, 5); for (let i = 0; i < 5; i++) pad('J1', i + 1, 82 + i * 2, 60, 1.4, 1.4, i < 2 ? 'VCC' : i === 4 ? 'PWM' : 'GND');
    add('J2', 'HDMI', 'HDMI19', 14, 10, 15, 11); for (let i = 0; i < 19; i++) pad('J2', i + 1, 9.5 + i * .5, 16.5, .3, 2, i % 3 === 1 ? 'GND' : i < 9 ? 'HD' + Math.floor(i / 2) : null);
    // 배선: 같은 넷끼리 ㄱ자로(윗면 가로, 아랫면 세로). GND 는 안 잇는다
    for (const [n, a] of Object.entries(nets)) if (n !== 'GND') for (let i = 1; i < a.length; i++) { const [, x0, y0] = a[i - 1], [, x1, y1] = a[i]; cu.push(`X${u(x0)}Y${u(y0)}D02*`, `X${u(x1)}Y${u(y0)}D01*`); cb.push(`X${u(x1)}Y${u(y0)}D02*`, `X${u(x1)}Y${u(y1)}D01*`); via.push([x1, y0]); }
    const aps = [...new Set(P.map(p => p[2] + 'X' + p[3]))], flash = () => aps.flatMap((k, i) => [`D${20 + i}*`, ...P.filter(p => p[2] + 'X' + p[3] === k).map(p => `X${u(p[0])}Y${u(p[1])}D03*`)]);
    const apDef = g => aps.map((k, i) => { const [w, h] = k.split('X').map(Number); return `%ADD${20 + i}R,${(w + g).toFixed(2)}X${(h + g).toFixed(2)}*%`; });
    const vias = via.map(p => `X${u(p[0])}Y${u(p[1])}D03*`);
    const files = {
        'demo-F_Cu.gbr': [...head(['%ADD10C,0.25*%', '%ADD11C,0.6*%', ...apDef(0)]), 'D10*', ...cu, ...flash(), 'D11*', ...vias, 'M02*'],
        'demo-B_Cu.gbr': [...head(['%ADD10C,0.25*%', '%ADD11C,0.6*%']), 'D10*', ...cb, 'D11*', ...vias, 'M02*'],
        'demo-F_Mask.gbr': [...head(apDef(.1)), ...flash(), 'M02*'],
        'demo-F_SilkS.gbr': [...head(['%ADD10C,0.15*%']), 'D10*', ...silk, 'M02*'],
        'demo-Edge_Cuts.gko': [...head(['%ADD10C,0.1*%']), 'D10*', 'X0Y0D02*', `X${u(100)}Y0D01*`, `X${u(100)}Y${u(70)}D01*`, `X0Y${u(70)}D01*`, 'X0Y0D01*', 'M02*'],
        'demo.drl': ['M48', 'METRIC,TZ', 'T1C0.300', 'T2C3.200', '%', 'G90', 'G05', 'T1', ...via.map(p => `X${p[0].toFixed(3)}Y${p[1].toFixed(3)}`), 'T2', 'X4.0Y4.0', 'X96.0Y4.0', 'X4.0Y66.0', 'X96.0Y66.0', 'M30'],
        'Pick Place for DEMO.csv': ['Altium Designer Pick and Place Locations', 'Units used: mm', '', '"Designator","Comment","Layer","Footprint","Center-X(mm)","Center-Y(mm)","Rotation","Description"', ...place.map(([r, v, f, x, y]) => `"${r}","${v}","TopLayer","${f}","${x}","${y}","0",""`)],
        'DEMO.NET': [...place.flatMap(([r, v, f]) => ['[', r, f, v, '', '', '', ']']), ...Object.entries(nets).flatMap(([n, a]) => ['(', n, ...a.map(p => p[0]), ')'])]
    };
    return zip(Object.entries(files).map(([n, a]) => [n, Buffer.from(a.join('\n'))]));
}
export function zip(list) {   // 압축 없이 묶기만
    const out = [], dir = []; let off = 0;
    for (const [name, b] of list) {
        const n = Buffer.from(name), crc = zlib.crc32(b), h = Buffer.alloc(30), c = Buffer.alloc(46);
        h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt32LE(crc, 14); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(n.length, 26);
        c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt32LE(crc, 16); c.writeUInt32LE(b.length, 20); c.writeUInt32LE(b.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42);
        out.push(h, n, b); dir.push(c, n); off += 30 + n.length + b.length;
    }
    const d = Buffer.concat(dir), e = Buffer.alloc(22);
    e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(list.length, 8); e.writeUInt16LE(list.length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(off, 16);
    return Buffer.concat([...out, d, e]);
}

// ── 고객 사양 — 앱이 만든 표의 빈 줄에 예시 값을 채운다(장면 준비 때 실행하는 글)
const SPEC = { 'Development Stage': 'PROTO B', 'Radius / Orientation': 'Flat / Landscape', 'Brightness(Centre. Min)': '300 cd/m²', 'Uniformity(%)': '75', 'Video input': 'HDMI 2.0 x 1, DP 1.2 x 1', 'OSD Brightness': '100', 'OSD Contrast': '50', 'OSD Color Temp': '9300K', 'F/W Version': 'DEMO_V0.2', 'LED Lighting': 'None', 'Thickness of Monitor': '62 mm', 'AIR GAP': '3 mm', Casing: 'Metal', 'Casing  color': 'Black', 'Mounting points': 'VESA 100 x 100', 'Bezel Options': 'Open frame', Certification: 'UL, CE, CB, FCC', 'Input voltage': 'DC 24V 3A', 'LCD Monitor': '24V 2.5A', Touch: '5V 0.2A' };
export const fillSpec = (extra = {}) => `(() => { const v = ${JSON.stringify(SPEC)}, x = ${JSON.stringify(extra)}; Object.assign(v, x); (tabData.briefSpecByUnit[mcActiveUnit] || []).forEach(r => { const k = r.sub || r.type; if (v[k] && !r.modelA) r.modelA = v[k]; }); populateTabData(); })(); void 0`;

/** SAP 다단계 조회가 돌려주는 글 모양(자재그룹은 SAP 이름) */
export const bomText = () => ['STUFE\tIDNRK\tOJTXP\tMENGE\tMMEIN\tWGBEZ60', ...BOM_ROWS.map(([lv, c, d, q, u, , g]) => ['.'.repeat(lv) + lv, c, d.replace('PANEL 32.0 UHD DEMO-P320', 'FOG>DEMO-P320,32.0,UHD'), q, u, g.replace('패널/TSP', 'TOUCH/TSP').replace('패널/BLU', 'BLU/BLU').replace('패널/PANEL MODULE', 'ASSY/MODULE').replace('패널/', 'DISPLAY/')].join('\t'))].join('\n');
export const bomRoute = r => r === '/sap-bom' ? { ok: true, source: 'grid', text: bomText(), layoutApplied: true, totalRows: BOM_ROWS.length } : null;
