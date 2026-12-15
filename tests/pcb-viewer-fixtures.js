// 🔌 회로·PCB 뷰어(js/115) 하네스용 **합성** 파일 — 고객 파일은 저장소에 넣지 않는다.
//    node 테스트(tests/pcb-viewer.test.js)와 브라우저 하네스(tests/pcb-viewer.html)가 같이 쓴다.
(function (g) {
    var NL = '\n';
    g.PCB_FIX = {
        // 윗면 동박 — mm, 앞자리 0 생략 3.5 형식, 선·원호(G75 G03)·사각/타원/매크로 플래시·영역(G36)·LPC 지우기
        'board-F_Cu.gbr': [
            'G04 synthetic top copper*',
            '%TF.FileFunction,Copper,L1,Top*%',
            '%FSLAX35Y35*%', '%MOMM*%',
            '%AMRECT1*21,1,$1,$2,0,0,0*%',
            '%ADD10C,0.25*%', '%ADD11R,1.5X1.0*%', '%ADD12RECT1,2X1*%', '%ADD13O,1.2X0.6*%',
            '%LPD*%', 'G75*', 'D10*',
            'X0Y0D02*', 'G01X2000000Y0D01*', 'X2000000Y1000000D01*', 'G03X1000000Y2000000I-1000000J0D01*',
            'D11*', 'X500000Y500000D03*', 'D12*', 'X3000000Y500000D03*', 'D13*', 'X3000000Y1500000D03*',
            'G36*', 'X2500000Y2500000D02*', 'G01X3500000Y2500000D01*', 'X3500000Y3500000D01*', 'X2500000Y3500000D01*', 'X2500000Y2500000D01*', 'G37*',
            '%LPC*%', 'D10*', 'X3000000Y3000000D03*', 'M02*'
        ].join(NL),
        // 아랫면 동박 — 인치, 2.4 형식 → 25.4 × 12.7 mm 선 하나
        'board.gbl': ['%FSLAX24Y24*%', '%MOIN*%', '%ADD10C,0.010*%', 'D10*', 'X0Y0D02*', 'X10000Y5000D01*', 'M02*'].join(NL),
        // 외곽 40 × 40 mm
        'board.gko': ['%FSLAX35Y35*%', '%MOMM*%', '%ADD10C,0.1*%', 'D10*', 'X0Y0D02*', 'G01X4000000Y0D01*', 'X4000000Y4000000D01*', 'X0Y4000000D01*', 'X0Y0D01*', 'M02*'].join(NL),
        // 윗면 실크(KiCad 이름)
        'board-F_SilkS.gbr': ['%FSLAX35Y35*%', '%MOMM*%', '%ADD10C,0.15*%', 'D10*', 'X200000Y3800000D02*', 'G01X1500000Y3800000D01*', 'M02*'].join(NL),
        // 사내 PADS 드릴 모양(머리 없음, 인치 2.4 LZ) — X10000 = 1.0 in
        'nc.drl': ['T1C.00984F0S0', 'X010000Y005000', 'X02Y005', 'T2C.03543F0S0', 'X03Y01', 'M30'].join(NL),
        // Altium Pick Place(mil)
        'Pick Place for TEST.csv': ['Altium Designer Pick and Place Locations', 'Units used: mil', '', '"Designator","Comment","Layer","Footprint","Center-X(mil)","Center-Y(mil)","Rotation","Description"',
            '"R1","10K","TopLayer","0603","196.850","196.850","90","RES"', '"U1","MCU","BottomLayer","SO8","787.402","393.701","0","IC"'].join(NL),
        // Protel 넷리스트
        'TEST.NET': ['[', 'R1', '0603', '10K', '', '', '', ']', '[', 'U1', 'SO8', 'MCU', '', '', '', ']', '(', 'NetR1_1', 'R1-1', 'U1-5', ')', '(', 'GND', 'R1-2', 'U1-4', ')'].join(NL),
        // 사내 옛 PADS 거버(외곽 파일 없음) — 판 테두리가 동박·마스크 안에 닫힌 사각형, 드릴은 판 모서리가 원점
        'art02.pho': ['%FSLAX33Y33*%', '%MOMM*%', '%ADD10C,0.1*%', '%ADD11C,1.5*%', 'D10*', 'X10000Y20000D02*', 'X40000Y20000D01*', 'X40000Y30000D01*', 'X10000Y30000D01*', 'X10000Y20000D01*',
            'X15000Y25000D02*', 'X35000Y25000D01*', 'D11*', 'X15000Y25000D03*', 'X35000Y25000D03*', 'M02*'].join(NL),
        'sm0228.pho': ['%FSLAX33Y33*%', '%MOMM*%', '%ADD10C,0.1*%', 'D10*', 'X10000Y20000D02*', 'X40000Y20000D01*', 'X40000Y30000D01*', 'X10000Y30000D01*', 'X10000Y20000D01*', 'M02*'].join(NL),
        // 패널 도면 실크(판보다 훨씬 큼) — 도면 전체가 판의 몇 배가 되게
        'sst0126.pho': ['%FSLAX33Y33*%', '%MOMM*%', '%ADD10C,0.1*%', 'D10*', 'X0Y0D02*', 'X150000Y0D01*', 'X150000Y120000D01*', 'X0Y120000D01*', 'X0Y0D01*', 'M02*'].join(NL),
        'drl01.drl': ['M48', 'METRIC,TZ', 'T1C0.8', '%', 'T1', 'X5.0Y5.0', 'X25.0Y5.0', 'M30'].join(NL),
        // Excellon — 구멍 3 + 슬롯 1
        'board.drl': ['M48', '; FILE_FORMAT=3:3', 'METRIC,TZ', 'T1C0.800', 'T2C3.000', '%', 'G90', 'G05', 'T1', 'X5.0Y5.0', 'X35.0Y5.0', 'T2', 'X20.0Y35.0', 'X5.0Y20.0G85X10.0Y20.0', 'M30'].join(NL),
        // DXF — 레이어 둘(OUTLINE 빨강, HOLES 파랑): 선 넷 + 원 하나
        'outline.dxf': [
            '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC',
            '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER',
            '0', 'LAYER', '2', 'OUTLINE', '70', '0', '62', '1', '0', 'LAYER', '2', 'HOLES', '70', '0', '62', '5', '0', 'ENDTAB', '0', 'ENDSEC',
            '0', 'SECTION', '2', 'ENTITIES',
            '0', 'LINE', '8', 'OUTLINE', '10', '0', '20', '0', '11', '50', '21', '0',
            '0', 'LINE', '8', 'OUTLINE', '10', '50', '20', '0', '11', '50', '21', '30',
            '0', 'LINE', '8', 'OUTLINE', '10', '50', '20', '30', '11', '0', '21', '30',
            '0', 'LINE', '8', 'OUTLINE', '10', '0', '20', '30', '11', '0', '21', '0',
            '0', 'CIRCLE', '8', 'HOLES', '10', '25', '20', '15', '40', '3',
            '0', 'ENDSEC', '0', 'EOF'
        ].join(NL),
        // PADS Layout ASCII — 보드 외곽(닫힘) · 배선 2구간(레이어 1) + 비아 · 부품 둘 · 글자
        'board.asc': [
            '!PADS-POWERPCB-V9.5-MILS! DESIGN DATABASE ASCII FILE 1.0',
            '*PCB*        GENERAL PARAMETERS OF THE PCB DESIGN',
            'UNITS        0',
            '*LINES*      LINES ITEMS',
            '*REMARK* NAME TYPE XLOC YLOC PIECES TEXT SIGSTR',
            'BRD1 BOARD 0 0 1 0',
            'CLOSED 4 10 0 -1',
            '0 0', '2000 0', '2000 1000', '0 1000',
            '*PARTDECAL*  ITEMS',
            'SOIC8 M 0 0 1 2 1 0 0',
            'CLOSED 5 10 0 26', '-100 -100', '100 -100', '100 100', '-100 100', '-100 -100',
            'T-50 0 -50 0', 'T50 0 50 0',
            'PAD 0 3', '-2 30 R', '-1 0 R', '0 0 R',
            'R0603 M 0 0 1 2 1 0 0',
            'OPEN 2 5 26', '-40 0', '40 0',
            'T-30 0 -30 0', 'T30 0 30 0',
            'PAD 0 3', '-2 20 S', '-1 0 R', '0 0 R',
            '*PART*       ITEMS',
            'U1 SOIC8@SOIC8 500 500 0 U N 0 -1 0 -1 0',
            'R1 R0603@R0603 1500 500 90 U N 0 -1 0 -1 0',
            '*ROUTE*',
            '*SIGNAL* NET1 0 -2',
            'U1.1 R1.2',
            '500 500 1 10 0',
            '1000 500 1 10 0 STANDARDVIA',
            '1500 500 2 10 0',
            '*TEXT*',
            '100 900 0 1 80 10 N   L   L   0 "Regular <Romansim Stroke Font>"',
            'KORTEK TEST',
            '*END*     OF ASCII OUTPUT FILE'
        ].join(NL)
    };
    // 이진(PADS .pcb 원본 흉내) — 0 바이트가 섞여 있다
    g.PCB_FIX_BIN = function () { var u = new Uint8Array(64); for (var i = 0; i < 64; i++) u[i] = (i * 37) & 255; u[3] = 0; return u; };
})(typeof window !== 'undefined' ? window : globalThis);
