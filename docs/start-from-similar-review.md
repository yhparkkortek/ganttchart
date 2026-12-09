# 🧭 "처음 쓰는 화면 — 비슷한 것을 가져와 고쳐 쓰기" 띠를 Document 밖으로 넓히기 — 검토 (2026-12-07)

> 상태: ✅ **구현됨(2026-12-07)** — 사용자 결정 "추천 순서로 진행". 아래 §7 이 실제로 들어간 모양이다.
> 출발점: Document 페이지(js/67)의 '처음 쓰는 문서' 띠(2026-12-04, `_docStartBannerHtml` 계열).

## 7. 구현 (2026-12-07)

- 엔진 `js/98-start-similar.js` — 띠(`_ssBannerHtml`/`_ssMount`)·고르기 창(`_ssOpen`, 창 id `doccopy-overlay` 그대로)·순위(`_ssRank`)·유사 프로젝트(`_docSimilarScore`·`DOC_SIMILAR_SCORE` 를 js/67 에서 옮김)·다른 프로젝트 읽기(`_ssPickProject`, 읽기만).
- 어댑터 넷: `doc`(js/67 — 옛 입구 `_docStartBannerHtml`·`_docCopyOpen`·`_docCopyClose`·`_docCopyFile`·`_docStartDismiss` 이름은 남겨 엔진을 부른다) · `brief-spec` · `resolution`(js/69 에 `#respick-start` 자리와 `resRepaint()` 를 더함) · `mc-table`.
- §6 의 나머지 결정은 추천대로 넣었다: ② M.C 는 이 프로젝트만(`other:false`) ③ 유사 기준은 지금 색인 점수 그대로 ④ 자동값 칸은 가져오지 않는다(그 모델에서 다시 계산).
- 실측으로 고친 것: Customer SPEC 은 묶음 둘째 줄부터 TYPE 이 비어 있어 `TYPE+ITEM` 으로 짝지으면 하나도 안 맞았다 → 줄 이름(ITEM∥TYPE, js/43 규칙) + 몇 번째. M.C 빈 리비전에 빈 행이 하나 남아 있어 '빈 칸만'이 그 아래에 붙였다 → 빈 리비전이면 통째로.
- 띠를 다시 보는 때: `populateTabData` 뒤·표 change·`mcSwitchRevision` 뒤·해상도 팝업 그리기/체크 뒤.
- 검증 `tests/start-similar.html` 36/36 — headless 크롬, 진짜 `mcSwitchUnit`·`populateTabData`·`resOpenPicker`·띠/창 버튼 클릭·Document 그리기. 가짜는 프로젝트 목록·다른 프로젝트 파일 읽기·저장 경계. 돌연변이(자동값 제외 끄기) → 띠가 안 떠 7/19.
- ⚠️ 확인 못 한 것: 실제 NAS 프로젝트를 연 상태에서 다른 프로젝트 파일 읽기(가짜 경계로만) · 실제 프로젝트 데이터의 Customer SPEC(합성 3줄 + 표준 서식으로만).

## 1. Document 띠가 지금 하는 일 (실측, js/67 ≈9990~10330줄)

| 부품 | 하는 일 |
|---|---|
| 빈 판정 `_docCopyCount(leaf)` | 지금 문서(잎)에 **사람이 적은 칸 수**. 0 이고 `_startDismissed` 가 없으면 띠를 띄운다. `DOC_COPY_SKIP_KEYS`(history·revisions·savedAt…)는 안 센다. 2026-12-07 에 그리기만 해도 생기는 빈 틀(`labelAttach`, 메모만 찬 `labelItems` 행)을 빼도록 고쳤다 |
| 후보 `_docCopyCandidates(docs, formId)` | 한 프로젝트의 `tabData.documents` 에서 같은 서식 문서를 모델·회차·리비전마다 꺼냄(적힌 칸 > 0 만) |
| 순서 `_docStartPick` | 같은 모델의 바로 앞 리비전 → 같은 회차의 다른 모델(같은 리비전 번호 먼저) → 다른 회차 |
| 유사 프로젝트 `_docSimilarScore` | 색인 항목만(고객사·프로젝트명·인치·팀, 가중치 데이터 `DOC_SIMILAR_SCORE`) — **파일은 고를 때만 읽는다** |
| 가져오기 `_docCopyApply(formId, leaf, mode)` | `fill`(빈 칸만, 기본·확인창 없음) / `replace`(통째, confirm) |
| 화면 | 노란 띠(`#fff8e1`, `doc-noprint`) + 알약 버튼 최대 2개 + ★유사 1개 + `📂 다른 문서 고르기…`(창 `#doccopy-overlay`) + `처음부터 쓰기`(닫기, 저장됨) |

**AI 0회 · 다른 프로젝트는 읽기만**(`gapi.client.drive.files.get` → NAS 어댑터) — 이 두 가지는 그대로 물려줄 원칙이다.

## 2. 사람이 처음부터 채우는 페이지 전수

| 페이지 | 저장 위치 | 빈 상태 판정(제안) | 가져올 원천 | 이미 있는 비슷한 기능 | 판정 |
|---|---|---|---|---|---|
| **Customer SPEC** (js/43) | `tabData.briefSpecByUnit[모델]` 행 배열 | 행은 표준 서식으로 **늘 있다** → 행 수가 아니라 `modelA`·`note` 값으로. ⚠️ 앱이 스스로 쓴 값(`BS_DEFAULT_VALUES`→`briefSpecDefaultFill`, 전력 계산→`briefSpecPowerTotal`, 패널→`briefSpecPanelFill`, EDID→`resolutionEdidSpecSum`)은 **사람 값이 아니다** | 같은 프로젝트 다른 모델(제일 흔함 — MVD↔TVD 대부분 같다) · 유사 프로젝트(같은 패널·A/D 보드) | 참조 엑셀 표준 항목(빈 표의 **항목**만), 🧩 주요자재에서 채우기(js/90, 패널·보드 라이브러리 값), AI 매핑 불러오기, EDID | **1순위** |
| **지원 해상도** (js/69) | `tabData.resolutionSpecByUnit[모델]` | 고른 체크 0개(CUSTOMER RESOLUTION 줄 없음) | 같은 프로젝트 다른 모델 · **같은 A/D 보드**인 다른 프로젝트(스케일러가 같으면 지원 모드가 같다) | 🧬 EDID 불러오기(가장 정확), 카탈로그 | **2순위** (작고, 판정이 깨끗하다) |
| **M.C Table** (js/22h·22i) | `tabData.mcRevisionsByUnit[모델][Rn]` | `_mcHasRealMoney(rows)` 가 거짓(금액 0칸 — 저장소의 기존 기준) | 같은 모델 앞 리비전(이미 있음) · **다른 모델의 최신 리비전**(없음) · 다른 프로젝트(⚠️ 원가) | ➕ 새 리비전 = 직전 리비전 복사 confirm(`mcAddNewRevision`), 협력사 M.C 엑셀 가져오기(js/45) | **3순위** — 모델 간 복사만. 다른 프로젝트 원가는 결정 필요(§6) |
| **BOM 부품배치** (js/94) | `tabData.bomPlacementByUnit[모델]` | `sheets` 0개 | 같은 프로젝트 다른 모델(기구가 같으면 도면·핀이 거의 같다) | 🔄 자동 가져오기(NAS·Document 첨부) | 4순위 — 핀이 BOM 코드에 묶여 있어 모델 BOM 이 다르면 '없는 코드' 핀이 생긴다(점검이 잡긴 한다) |
| Summary — 프로젝트 개요·마일스톤·멤버 | `projectMeta` · `tabData.summary` | — | 유사 프로젝트 | **새 프로젝트 마법사**(js/28: 그룹웨어 개발 계획·사내 프로젝트 목록 고르기) | **적용 안 함** — 프로젝트마다 고유한 값이고, 남의 일정·멤버를 끌어오면 틀린 값이 조용히 남는다 |
| Summary — 모델 카드 주요자재 | `projectModels[i].materials` | — | 모델 #1 | 새 모델 카드 = 모델 #1 자재 복사(`addProjectModel`) | 이미 됨 |
| PARTS 비교표 (js/50·92) | 비교표 열 | — | 주요자재 | 주요자재 → 비교표 자동(js/92), 라이브러리 | 적용 안 함(이미 자동) |
| BOM (js/38) | SAP 조회 결과 | — | SAP | SAP 조회 | 적용 안 함(사람이 쓰는 표가 아님) |
| 일일보고 (js/59) | 사람×날짜 파일 | — | 내 최근 보고 · 간트 | 어제 적은 할 일 이어받기(≈848줄), 간트에서 불러오기 | 이미 됨 |
| 주간보고·Project Review·Calendar | 파생 뷰 | — | — | 계산 | 해당 없음 |
| JIRA 연결 (js/70) | `jiraLinksByUnit[모델]` | 프로젝트 코드 없음 | 다른 모델 | Summary JIRA 코드 칸 🔍 | 효과 작음 — 보류 |
| Alarm/Notice, 주소록, Project list | 팀 공용/규칙 | — | — | — | 해당 없음 |

## 3. 공용 엔진 설계안

Document 의 띠·창을 **모양 그대로** 떼어 `js/9x-start-from-similar.js`(가칭) 로 옮기고, 페이지는 **어댑터 한 줄**을 레지스트리에 넣는다. Document 자신도 첫 어댑터가 된다(두 벌 금지).

```js
window.START_FROM_SIMILAR = {           // 데이터 레지스트리 — 페이지 하나 = 항목 하나
  'brief-spec': {
    label: 'Customer SPEC',
    mount: '#bs-start-banner',            // 띠를 넣을 자리(표 위)
    count(slot) {},                       // 사람이 적은 양 — 0 이면 띠
    slots(tabData) {},                    // 이 프로젝트의 후보 [{key, unit, rev, data, n}] — 지금 칸은 엔진이 뺀다
    here() {},                            // 지금 보고 있는 칸 {key, unit, rev}
    apply(data, mode) {},                 // 'fill' | 'replace' → 바뀐 칸 수, 저장 표시까지
    rerender() {},
    similar: { score: 'DOC_SIMILAR_SCORE' }, // 다른 프로젝트 허용 여부·점수 규칙 이름(false 면 이 프로젝트만)
    dismissKey: 'briefSpecStartDismissed'    // `처음부터 쓰기` 를 어디에 기억하나(모델별)
  }
};
```

엔진이 맡는 것(공통): 순위(앞 리비전 → 같은 리비전 다른 모델 → 나머지), 유사 프로젝트 색인 읽기·점수, 다른 프로젝트 파일 **읽기**(어댑터는 파싱된 `tabData` 만 받음), 띠 HTML·고르기 창·토스트, `fill` 기본 / `replace` 확인창.
어댑터가 맡는 것: 빈 판정, 후보 꺼내기, 칸 단위 병합(행 열쇠: Customer SPEC = `TYPE2∥TYPE`, 해상도 = `resKeyOf`, M.C = 행 순서·ITEM).

**유사도 점수는 페이지마다 다르게 할 수 있게** 한다 — 해상도·Customer SPEC 은 고객사보다 **같은 A/D 보드·패널**이 더 맞는 신호다. 이미 PRODUCT SPEC 이 같은 생각을 쓴다(`PS_REF_GROUPS`, js/76). 처음엔 색인 점수 그대로, 보드·패널 점수는 색인에 그 값을 실은 뒤(2단계).

## 4. 위험과 막는 법

1. **다른 프로젝트는 읽기만** — 쓰기 경로를 엔진에 아예 두지 않는다(어댑터 `apply` 는 지금 프로젝트의 `tabData` 만 받는다). 2026-10-29·11-05 사고와 같은 이유(열어 둔 앱이 옛 값으로 되돌림).
2. **기본은 빈 칸만** — 통째 바꾸기는 창 안에서만, 확인창.
3. **그리기만으로 생기는 값을 사람 값으로 세는 함정**(라벨사양서 띠 버그와 같은 꼴) — 페이지마다 실제로 있다:
   - Customer SPEC: 표준 서식 **행**·보탬 항목 행·`BS_DEFAULT_VALUES`(ESD 기본값)·전력 `= …W` 계산·패널 채우기·EDID 체크섬. → `count` 는 앱이 쓴 기록(`briefSpecDefaultFill`·`briefSpecPanelFill`·`briefSpecPowerTotal`·`resolutionEdidSpecSum`)과 **같은 값인 칸은 빼고** 센다. 안 빼면 띠가 영영 안 뜬다.
   - M.C: 표에 범주 행이 미리 있다 → 금액 칸으로만(`_mcHasRealMoney`).
   - 부품배치: 창을 열면 `EMPTY()` 가 생긴다 → `sheets.length` 로만.
   - **하네스로 못 박을 것**: "새 모델을 열고 그리기만 한 상태 → 띠가 뜬다"를 페이지마다(라벨사양서 회귀 `tests/doc-start-banner-count.test.js` 와 같은 꼴).
4. **가져온 뒤 앱 자동 채우기와의 순서** — Customer SPEC 은 가져온 값이 패널 채우기 기록과 다르면 js/90 이 "사람 값"으로 보고 안 건드린다(원하는 동작). 반대로 가져온 값이 다른 모델의 자동값 그대로면 이 모델에선 사람 값처럼 남는다 — 가져올 때 원천 모델의 자동값 기록은 같이 옮기지 않고, 대신 **그 칸은 빼고 가져오는** 쪽을 기본으로 제안(자동값은 이 모델에서 다시 계산된다).
5. **모델 전환 사고** — 이 저장소는 별칭 구조(`briefSpec`↔`briefSpecByUnit`, `mcRevisions`↔`mcRevisionsByUnit`)라 직접 바꾸면 옛 모델에 써진다(2026-11-24 M.C 덮어쓰기 사고). 어댑터는 **지금 별칭 배열**을 고치고 `bsSyncAlias`·`collectTabData` 순서를 지킨다.
6. **원가 노출** — 다른 프로젝트 M.C 를 보여 주는 건 팀 안에서도 결정 사항(§6).
7. **띠 피로** — `처음부터 쓰기` 는 모델별로 기억. 페이지가 넷이 되면 처음 며칠은 여기저기 띠가 뜬다 — 새 모델/새 리비전에서만 뜨므로 실제론 드물다.

## 5. 추천 순서

1. **엔진 분리 + Document 를 첫 어댑터로**(동작 불변, 기존 하네스로 확인)
2. **Customer SPEC** — 같은 프로젝트 다른 모델 먼저(효과 최대, MVD/TVD/TPR 를 세 번 적는 일). 빈 판정이 제일 까다로워(§4-3) 하네스부터.
3. **지원 해상도** — 다른 모델 + 유사 프로젝트(같은 보드).
4. **M.C Table** — 다른 모델 최신 리비전(이 프로젝트만).
5. (보류) 부품배치, JIRA.

Summary·PARTS·BOM·일일보고는 적용하지 않는다(이미 있거나, 남의 값이 틀린 채 남는 위험이 크다).

## 6. 사람이 정할 것

1. 순서 — 위 추천(엔진 분리 → Customer SPEC → 해상도 → M.C)대로 갈까?
2. **M.C 는 다른 프로젝트까지 열까**, 이 프로젝트의 다른 모델만으로 둘까? (원가 — 추천: 이 프로젝트만)
3. Customer SPEC 유사 프로젝트 기준 — 처음엔 지금 색인 점수(고객사·인치·팀)로 가고, 같은 패널·보드 점수는 색인에 값을 실은 뒤 더할까?
4. 자동값 칸(ESD 기본값·전력 계산·패널 채우기)은 **가져오지 않고 이 모델에서 다시 계산**하는 쪽으로 할까?

## 🔎 다른 프로젝트 찾기·필터 (2026-12-08 사용자 요청)

고르기 창 "다른 프로젝트"의 드롭다운 하나를 **찾기칸 + 고객사·인치·팀·제품군 상자 + ★ 유사만 + ↺** 와 목록 표(★·이름·인치·팀·담당)로 바꿨다. 거를 칸은 데이터 `START_SIMILAR_FILTERS`(색인 항목에서 값 꺼내기 — 새 칸은 한 줄), 선택지는 거르기 전 전체 목록으로(개수 표시), 찾기는 공용 규칙 `_searchMatchAll`(쉼표·AND/OR), 목록만 다시 그려 치는 동안 포커스 유지. 행을 누르면 그 프로젝트를 읽는다(읽기만). 검증 `tests/start-similar.html` 45/45.

## 📂 접는 띠 · 모델 칸 건너뛰기 (2026-12-09 사용자 요청)

- "필요한 경우만 보여 주게 — 자동 접기·펴기, 사람이 펼쳐 볼 수도": 어댑터에 `foldable:true`(지금은 Document 만) → 엔진 `_ssIsOpen` = 사람이 누른 상태(칸마다, 메모리) 아니면 자동(`_ssAutoOpen` — 비었고 처음부터 쓰기를 안 눌렀으면 펼침). 접히면 한 줄 `.ss-banner-fold`, 펼치면 오른쪽 `▴ 접기`. 가져오기·처음부터 쓰기 뒤엔 자동으로 돌아간다. 다른 페이지(Customer SPEC·해상도·M.C)는 예전대로(비면 띠, 차면 없음).
- "문서를 복사해 와도 그 모델 정보가 그대로": 출처 문서에서 사람이 고쳐 둔(또는 불러오기로 들어온) 자동값 칸이 같이 왔다 → `_docCopyApply` 가 서식 칸 중 `from` 이 있고 지금 자동값이 비지 않은 칸은 안 가져온다(가져오기·통째로 바꾸기 둘 다). 자동값이 비는 칸은 그대로 가져온다.
- 검증 `tests/start-similar.html` 48/48(접힘·펼침·접기·고객사 칸 건너뛰기). DR/DVR 이 리비전 서식이 된 것(같은 날)에 맞춰 값은 `revisions.R1` 에서 읽는다.

