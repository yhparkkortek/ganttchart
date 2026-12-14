# 🔌 회로·PCB 파일 뷰어 (js/115, 2026-12-14)

사용자 요청: "주요부품(AD BD) 에 DXF·PADS·거버 뷰어" → 같은 날 "CONV, TOUCH CTRL 도 동일하게".

## 어디서 여나
- **비교표 Picture 칸** — 부품에 올린 파일 이름 옆 🔍 (모든 구분). 누르면 그 부품의 볼 수 있는 파일을 전부 읽고, 누른 파일의 시트부터 보여 준다.
- **헤더 `🔌 회로·PCB`** — `PCB_VIEWER.types`(데이터: adbd·convbd·touchctrl) 구분에만. 비교표에 고른 부품들의 파일 전부(부품마다 시트 따로 — 거버가 부품끼리 섞이지 않게).
- 창 머리 `📂 파일 보기`·창에 끌어다 놓기 = 이 PC 파일을 **보기만**(저장 안 됨).
- 파일을 부품에 남기는 길은 그대로: 비교표 ➕ 추가(수정) 창의 📎 파일 올리기 → NAS `PARTS/<구분>/PHOTOS`, 라이브러리 항목 `files[]`. 뷰어는 **읽기만** 한다.

## 읽는 형식 (외부 라이브러리 없음 — js/97 DXF 와 같은 원칙)
| 형식 | 함수 | 다루는 것 | 안 다루는 것 |
|---|---|---|---|
| 거버 RS-274X (.gbr .gtl .gbl .gto .gbo .gts .gbs .gtp .gbp .gko .gm1 .g2…) | `_pcbParseGerber` | FS(앞/뒤 0 생략·절대/증분)·MO/G70/G71·AD(C·R·O·P)·AM 매크로(1·20·21·4·5, 7 은 바깥 원)·D01/02/03·G01/02/03·G74/G75·G36/G37 영역·LPD/LPC·X2 FileFunction | 단계·반복(SR)·블록 조리개(AB)·이미지 회전/거울 — 그냥 지나간다(생략 목록에 적힘) |
| Excellon 드릴 (.drl .xln .exc .drd .nc .tap) | `_pcbParseDrill` | METRIC/INCH·LZ/TZ·`;FILE_FORMAT=n:m`·공구 지름·구멍·G85 슬롯 | 라우팅(G00/G01 M15/M16) |
| zip | JSZip(앱이 이미 싣는 pptxgen 번들의 전역 `JSZip`, 없으면 esm.sh) | 안의 파일을 펼쳐 같은 규칙으로 | |
| DXF | js/97 `_dxfToSvg` 그대로 | 레이어 켜고 끄기 | (치수 재기 등은 BOM 부품배치 쪽에만) |
| PADS ASCII (`!PADS-POWERPCB-…` Layout / `!PADS-LOGIC-…`) | `_pcbParsePads` | MILS·METRIC·INCHES·BASIC 단위, *LINES*(보드 외곽·선·동박), *ROUTE*(배선·비아), *PART*(위치 + 이름), *TEXT* | 부품 모양(*PARTDECAL*), 회로도 심볼·연결선 — 화면 ⓘ 에 밝힌다 |
| PADS 바이너리 .pcb/.sch, Altium, Allegro, KiCad 원본 등 | — | `🖥 연결 프로그램으로` 시트 → `_dsOpenNative` | 브라우저가 못 읽는다. PADS 는 File ▸ Export ▸ ASCII, 아트워크는 거버로 내보내 올리면 여기서 보인다 |

거버 레이어 종류(색·쌓는 순서)는 X2 `FileFunction` → 파일 이름(확장자·KiCad/Altium 이름) 순으로 `PCB_LAYER_KINDS`(데이터)에서 정한다. 모르는 거버는 '기타 거버'.

## 화면 (BOM 부품배치 도면뷰어 모양)
여백 맞춤 창(`MODAL_FIT_WIDE`, 페이지 주차 `PAGE_PARK_MODALS`) · 왼쪽 = 시트 칩 + 레이어 목록(누르면 켜고 끄기, 전체 켜기/끄기) ·
도구 줄 `－ % ＋ 맞춤 · ◐ 검은 배경(기본, 이 PC 기억 gantt_pcbv_dark) · 🖼 PNG · 🖥 열기(NAS 파일일 때)` · 커서 좌표(mm) ·
휠 = 커서 자리 확대 · 끌기 = 이동 · 가운데 버튼 두 번 = 맞춤 · Esc 닫기. LPC(지우기) 는 배경색으로 칠한다.

## 검증
- `node tests/pcb-viewer.test.js` 29/29 — 진짜 js/115·js/97 소스로 좌표·원호·매크로·인치·드릴·PADS 숫자 확인.
- `tests/pcb-viewer.html` 41/41 — 헤드리스 크롬, 진짜 앱 iframe: 주요부품 ▸ AD BD 비교표 → Picture 칸 🔍 → 창 → 레이어 끄기(computed display)·휠·끌기·맞춤·배경 → DXF·PADS 시트 → 이진 .pcb 🖥 열기 → 헤더 단추 → 끌어놓기. 가짜는 `loadElecPartLibrary`·`/doc/list` fetch·`_dsOpenNative` 셋. `?shot=0|1|2` 로 화면 캡처.
  `chrome --headless=new --allow-file-access-from-files --window-size=1500,900 --virtual-time-budget=40000 --dump-dom file:///…/tests/pcb-viewer.html`
- 파일은 전부 **합성**(`tests/pcb-viewer-fixtures.js`). ⚠️ **실제 회사 거버·PADS 파일로는 아직 안 열어 봤다** — 특히 PADS ASCII 는 형식 문서를 보고 만든 것이라 실제 내보내기 파일에서 줄 모양이 다를 수 있다. 이상하면 그 파일의 앞 100줄 정도로 하네스 픽스처를 늘릴 것.

## 끄기
`localStorage.gantt_pcbv_off = '1'` — 🔍·헤더 단추가 안 생긴다.
