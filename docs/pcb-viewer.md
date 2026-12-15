# 🔌 회로·PCB 파일 → 부품배치(도면뷰어) (js/115 + js/94, 2026-12-14)

주요부품(PARTS)의 AD BD·CONV BD·TOUCH CTRL 에 올린 회로·PCB 파일을 **BOM 부품배치(도면뷰어, js/94) 창 그대로** 본다.
1차(같은 날 아침)는 따로 만든 창이었는데, 사용자 지적("도면뷰어처럼 전체 보기·BOM 매칭 등 기본 기능이 하나도 상속 안 됐다")으로
**js/94 의 자료 종류 하나(`kind:'pcb'`) + 부품 모드**로 다시 짰다. 그래서 ⛶ 전체 크기·끌기·확대·맞춤·회전·레이어 켜고 끄기·
문자 찾기·치수/각도/지름/면적·검은 배경·그림 저장·인쇄·축척 막대·Ctrl+Z·코드 핀 찍기·누락/완료 거르기·점검이 **같은 코드**로 돈다.

## 어디서 여나
- 비교표 **Picture 칸** 파일 이름 옆 🔍(js/22e `_pcbvLinkHtml`) — 그 파일을 먼저 보여 준다.
- 구분 헤더 **🧩 도면뷰어**(`PCB_VIEWER.types` 데이터: `adbd`·`convbd`·`touchctrl`) — 부품이 하나면 바로, 여럿이면 고르기 목록.
- 입구는 `window.bomPlacementOpenPart({type, model, code, files, focus})`(js/94).

## 부품 모드 (js/94 `PART`)
- **자료** = 그 부품의 PARTS 파일(`files[]` — NAS `PARTS/<구분>/PHOTOS`). 거버·드릴을 따로 올린 것은 한 자료로 묶는다(`sheet.group`).
- **왼쪽 BOM** = 열린 프로젝트 BOM 안에서 그 부품 코드(`Item Code`) 아래 줄(레벨을 1부터 다시 셈). 없으면 띠의 `🔄 SAP 에서 BOM 받기`
  (`/sap-bom` 단층·설치지점·`/KTK_LOC`) — 받은 것은 부품 도면 파일에 같이 저장.
- **저장** = 프로젝트 파일이 아니라 NAS `PARTS/<구분>/BOARD VIEW/<모델>.json`(부품 라이브러리처럼 프로젝트를 넘어 공용, 1.2초 모아 한 번).
  다른 프로젝트 보기(👁) 단추는 숨긴다.

## 읽는 형식 (외부 라이브러리 없음 — js/97 DXF 와 같은 원칙)
`window._pcbSheetToDxfLike(files)` 가 **js/97 `_dxfToSvg` 와 같은 모양**(svg·geo·snap·layers·texts·circles·closed)을 돌려주므로 js/94 의 CAD 기능이 그대로 붙는다. 더해서 `pcb`(고르기 자료: hits·parts·nets).
- **거버 RS-274X** — FS/MO/AD/AM 매크로/G36-37/LPC/G74-75, X2 `TF.FileFunction` 이 이름보다 먼저. 층 이름 규칙 `PCB_LAYER_KINDS`(데이터):
  Altium·KiCad 확장자 + 사내 PADS 출력(`tp/bp` 동박 · `ts/bs` 마스크 · `tm/bm` 실크 · `l2(gnd)` 안쪽 · `drill.pho` 드릴 도면,
  옛 출력 `art01`=윗면·가장 큰 번호=아랫면·`sst/ssb/sm/dd/adt` + 날짜 꼬리). 빈 파일(.APR_LIB)은 건너뜀, 패드마스터·페이스트·조립도는 꺼진 채.
  그래도 못 가린 이름은 `PCB_LAYER_NAME_RULES`(tracespace whats-that-gerber 표에서 옮김, MIT — Eagle·OrCAD·gEDA·DipTrace·OSH Park·Altium 기구층).
- **Excellon 드릴** — 머리(M48) 없는 사내 `nc.drl` 도: 공구 지름 < 0.2 면 인치, 앞자리 0 이 있으면 LZ(2.4) 로 스스로 판단.
- **PADS ASCII (.asc)** — BASIC 단위 = 1/38100 mil. 데칼(외형·단자·패드 스택 R/S/OF/RF)·부품 배치(면·회전)·`*ROUTE*` 핀쌍 → 핀마다 넷, 배선에 넷, 비아 크기는 `*VIA*`.
- **좌표 파일**(Altium Pick Place·KiCad pos CSV, mil/mm) → 부품 위치·번호 층. **넷리스트**(Protel `.NET`, PADS `*SIGNAL*`) → 부품 핀에 넷.
- **zip** 은 풀어서(JSZip) 안의 파일을 같은 규칙으로. **DXF** 는 js/97 그대로.
- 이진 원본(PADS `.pcb/.sch`, OrCAD `.dsn/.opj`, Altium `.PcbDoc/.SchDoc`, KiCad…)은 브라우저가 못 읽어 js/94 의 `cad` 자료(🖥 연결 프로그램으로 열기).

## 넷·부품 고르기 (2026-12-14 사용자 요청 "net 확인·부품 선택·레이어별 보기")
- 도면을 누르면(핀 찍는 중이 아닐 때) 그 자리 **패드·배선의 넷 전체**가 밝아지고 나머지는 흐려진다(SVG `data-n`/`data-r` + style 한 줄, `_pcbHlCss`).
  같은 패드를 또 누르면 **부품**(외형·번호·패드). 외형·번호를 누르면 바로 부품. Esc·✕ = 풀기.
- 아래 줄에 넷 이름·핀 목록 / 부품 번호·종류·면·회전·핀별 넷 / **BOM 설치지점(EBORT)에 그 번호가 있는 코드**(왼쪽 목록에서 깜박임).
- 넷·부품 찾기 칸(자동완성) — Enter 면 밝히고 그 자리로.
- 왼쪽 BOM 코드를 고르면(초록) 그 코드의 **설치지점 부품들**이 밝아진다.
- **🟩 실물 보기**(2026-12-15, 사용자가 시험을 허용해 돌려 봄) — 외곽 레이어가 있는 거버 자료에만. tracespace pcb-stackup v4(MIT) 브라우저 판(`PCB_VIEWER.stackupUrl`, unpkg)을 **처음 누를 때만** 불러와 녹색 마스크·실크·금빛 패드로 윗면/아랫면을 그린다. 레이어 종류·드릴 읽는 법(단위·자리)은 **우리 분류를 넘긴다** — 그쪽 이름 추측은 사내 옛 PADS 거버(art/sst/sm…)를 하나도 못 가렸다. 외곽이 없으면 그쪽이 도면 테두리까지 판으로 그려 엉터리라 단추를 안 띄운다. 핀·고르기는 도면 보기에서. ⚠️ 인터넷이 막힌 PC 에선 이유를 띄우고 끝(그림 0). esm.sh 변환판은 `Class constructor … without 'new'` 로 깨져 못 쓴다 — 반드시 `dist/pcb-stackup.min.js`.
- **윗면 · 아랫면 · 양면** 단추(InteractiveHtmlBom 의 앞/뒤 보기) — 면이 있는 레이어만 바꾼다, 거울 뒤집기는 없음(`sheet.pcbSide`).
- **🎯 설치지점으로 핀** — 부품 위치가 있는 자료(PADS·좌표 파일)면 BOM 설치지점마다 그 부품 자리에 코드 핀을 한 번에(남은 수량까지만, 도면에 없는 번호는 셈만).
- **거버의 넷**은 파일에 없다 → 같은 층에서 닿은 동박끼리 + 도금 구멍이 층을 잇는 **근사 연결**("이어진 동박")로 묶는다.
  ⚠️ 음각(LPC)·간격은 안 보므로 붙어 그려진 동박은 실제로 떨어져 있어도 하나로 묶일 수 있다. 넷리스트를 같이 올리면 부품 핀엔 진짜 넷 이름.

## 검증
- `node tests/pcb-viewer.test.js` **56/56** — 거버·드릴(사내 머리 없는 것 포함)·PADS 데칼/핀/넷·좌표 파일·넷리스트·동박 연결·고르기·옛 PADS 이름.
- `tests/pcb-viewer.html` **54/54**(라이브러리는 경계에서 가짜, `?realstack=1` 이면 진짜를 내려받아 51/51)(headless 크롬, 진짜 앱 iframe) — PARTS 🔍 → 도면뷰어 부품 모드 → 상속 단추 · 패드 누르기 = 넷 → 또 누르기 = 부품 + BOM 코드 ·
  찾기 칸 · BOM 코드 → 설치지점 밝게 · 🎯 핀 2개 · 레이어 끄기 · ⛶ · NAS `BOARD VIEW` 저장 · 거버 zip 동박 · `.pcb` = 연결 프로그램 ·
  일일 노트 창이 열려 있어도 뷰어에 놓은 파일은 뷰어로. 가짜는 라이브러리 읽기·NAS 받기/쓰기·연결 프로그램·노트 NAS 경계뿐. `?shot=<파일 이름>` = 화면 캡처용.
- 회귀: `tests/bom-placement.html` 214/214 · `tests/bom-placement-other-project.html` 37/37.
- 실제 파일(저장소에 안 넣음, 임시 스크립트): Altium 거버 14층 1.4초·동박 묶음 430 · 사내 옛 PADS 거버(art/sst/ssb/sm/dd/adt) 7층 · ADB DXF 44층 · PADS 2005 BASIC asc · 이진 .pcb/.sch.
- ⚠️ 확인 못 한 것: 실제 앱에서 사람이 NAS 파일로 끝까지(이번엔 합성 파일·가짜 NAS), SAP BOM 받기 버튼(SAP 없이), 큰 PADS asc 의 고르기 속도.

## 🐛 같은 날 함께 고친 것 — 끌어놓은 파일이 일일 노트로 가던 것
일일 노트(js/59)가 문서 전체 capture 에서 드롭·붙여넣기를 받아, 노트 창이 (주차 상태로라도) 열려 있으면 다른 창에 놓은 파일까지 가져갔다.
→ `foreignTarget(e)` — 다른 창(id 가 `-box/-overlay/-modal` 로 끝나는 바깥, 노트 창 제외) 안에 놓은 것은 손대지 않는다, 주차된 창은 열린 것으로 안 본다.

## 끄기
`localStorage.gantt_pcbv_off = '1'` — PARTS 의 🔍·🧩 단추가 안 나온다(도면뷰어 자체는 그대로).

## 🔭 오픈소스 조사 (2026-12-14)
후보·판정·안 들인 이유는 `docs/opensource-synergy-review.md` 맨 아래 "회로·PCB 뷰어 쪽" 절.
