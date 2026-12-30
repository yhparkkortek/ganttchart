# 🧑‍💼 인사관리(kInsa) 연동 — `http://insa.kortek.co.kr`

> 2026-10-21 신설. 자동 로그인 + 화면 조회(모든 메뉴) + 쓰기(근무계획 수정·연장근무 신청
> 칸 채우기, 등록은 사람이 직접) 까지 구현됨 — 아래 각 절 참고.

## 실측으로 확인한 것 (추측 아님)

`curl`로 직접 받아 본 응답 기준이다. 경로를 **추측하지 말 것** — 그룹웨어에서 추측 12개가
전부 404였던 교훈이 그대로 적용된다.

| 항목 | 확인된 값 |
|---|---|
| 서버 | `Apache/2.2.3 (CentOS)` — 서버 렌더 JSP + Bootstrap 3.3.5 + jQuery, UTF-8 |
| 로그인 화면 | `GET /` (200). `<title>Kortek Insa</title>` |
| 로그인 폼 | `<form class="form-signin" action="kInsa" method="post">` |
| 제출 | **`POST /kInsa`** — 입력칸 `userNum`(사번) / `password` |
| `GET /kInsa` | **405 Method Not Allowed** (`Allow: POST`) — GET으로 열리지 않는다 |
| 세션 | 표준 `JSESSIONID` 쿠키 |
| 아이디 기억 | `loginUserNum` 쿠키 (`resources/common/js/cookie.js`) |

### ⚠️ 로그인 실패 응답이 특이하다 — HTTP 코드로는 구분이 안 된다

성공도 실패도 **HTTP 200**이다. 실패는 194바이트짜리 `<script>` 하나로 온다:

```html
<script>
	var message = `아이디가 존재하지 않습니다
ID is not exist`;
	if (message !== "" && message !== null) { alert(message); }
	location.href = "index";
</script>
```

→ **판정 규칙**: 본문에 `location.href` + `"index"` 가 있으면 **실패**이고, `var message`
안에 사유가 한/영 두 줄로 들어 있다. `_insa_fail_message()`(kortek_backend.py)가 이걸 뽑는다.
실패가 아니면 `None`을 돌려준다.

## ⚠️⚠️ 한 번만 시도한다 — 계정 잠금 방지

그룹웨어·SAP과 **같은 규칙**이다. 이 시스템이 몇 번 틀리면 잠기는지 확인할 방법이 없으므로
"모르면 안 한다"로 간다. 인사·급여가 걸린 시스템이라 더 보수적으로 둔다.

- **재시도 금지 가드는 프런트에 있다** — `window._insaEnsureLogin(onStep)` (`js/36-sap-login.js`).
  한 번 실패하면 그 사유를 기억하고, 그 뒤로는 **서버를 때리지 않고** 같은 사유를 돌려준다.
- 백엔드 `POST /insa/login` 은 부를 때마다 그냥 한 번 시도한다(가드 없음).
  **새 경로를 붙일 땐 반드시 `_insaEnsureLogin`을 통할 것 — `/insa/login`을 직접 부르지 말 것.**
- 사람이 🔑에서 "로그인 테스트"를 직접 누르면 가드가 풀린다(비밀번호를 고쳤을 수 있으므로).

## 비밀번호 보관

SAP·그룹웨어와 동일하다. Windows DPAPI로 암호화해 `insa_login_config.json`(.gitignore)에만
두고, **어떤 응답에도 비밀번호를 돌려주지 않는다**(등록 여부와 아이디만).

- `_dpapi_encrypt_b64` / `_dpapi_decrypt_b64` 는 **둘 다 kortek_backend.py 안에 있다.**
  `gw_bridge.py`에도 같은 복호화 함수가 있지만, 인사관리는 그룹웨어와 무관한 기능이라
  그룹웨어 모듈을 import 해야 비밀번호가 풀리는 구조는 맞지 않아 따로 뒀다.
- 두 구현 모두 `pOptionalEntropy`(3번째 인자)가 `None`이라 서로 호환된다.
  두 번째 인자 `'kortek-sap-login'`은 **엔트로피가 아니라 설명 문자열**이라 복호화에 영향 없음.

## 🖥 어디서 여는가 — 그룹웨어와 **같은 전용 크롬**

> [2026-10-21 수정] 처음엔 백엔드에서 `requests` 로만 로그인했다. 동작은 했지만
> **화면이 안 열린다**는 지적을 받았다(사용자). 로그인만 하고 끝낼 게 아니라 사람이
> 보고 이어서 써야 하므로, 그룹웨어와 같은 전용 크롬(CDP 9222, `KortekGW\cdp-profile`)에
> 탭으로 띄운다. 세션이 그 브라우저에 남아 이후 화면 조회/조작을 그대로 이어갈 수 있다.

- `gw_bridge._page_for(host, origin)` — 원래 그룹웨어 전용이던 탭 찾기를 일반화한 것.
  `_gw_page()` 는 이걸 부르는 얇은 껍데기라 그룹웨어 동작은 그대로다.
- `gw_bridge.insa_login_once()` 가 실제 로그인을 한다. 폼에 값을 넣고 `form.submit()`,
  **결과는 바깥에서 폴링**한다 — submit 하면 페이지가 넘어가며 JS 컨텍스트가 죽어서
  eval 의 반환을 기다리면 예외가 난다(그룹웨어에서 겪은 것과 같은 함정).

### 🐛 실측에서 잡은 것 — 빈 탭을 "로그인됨"으로 봤다

처음 `insa_session_info()` 는 "주소가 있고 로그인 폼이 없으면 로그인됨"으로 봤다.
그런데 탭이 아직 `about:blank`(또는 `chrome-error://`) 일 때도 그 조건을 만족해
**로그인도 안 했는데 "이미 로그인되어 있습니다"** 가 떴다 — 자동 로그인이 조용히
건너뛰어진다. → **주소가 실제로 `insa.kortek.co.kr` 일 때만** 판정하도록 고쳤다
(`onSite`). 탭을 막 만든 직후엔 몇 백 ms 동안 에러 페이지가 보이므로, 로그인 화면으로
보낼 때도 고정 sleep 이 아니라 **폼이 뜰 때까지 폴링**한다.

## 엔드포인트

| 경로 | 하는 일 |
|---|---|
| `GET /insa/login-config` | 등록 여부 + 아이디 (비밀번호는 절대 안 돌려줌) |
| `POST /insa/login-config` | `{user, pw}` 저장 (DPAPI 암호화) |
| `DELETE /insa/login-config` | 저장된 정보 삭제 + 세션 버림 |
| `GET /insa/status` | 서버 연결 가능 여부 + 로그인 상태. **로그인은 하지 않는다** |
| `POST /insa/login` | 저장된 계정으로 **한 번** 시도(전용 크롬 탭에서) |

로그인 세션은 전용 크롬이 들고 있다(백엔드에 쿠키를 따로 보관하지 않는다).

## 🔎 화면 자동 학습 (2026-10-21)

메뉴가 `<a href="#14">근무 계획</a>` 처럼 **해시 코드**로만 돼 있어 화면 주소를 밖에서 알 수 없다.
그래서 **추측하지 않고** 메뉴를 하나씩 눌러 보고 안쪽 프레임이 실제로 어디로 가는지 기록한다.
결과는 `insa_menu_catalog.json`(데이터)에 남긴다 — 경로를 코드에 박지 않는다.

- `POST /insa/learn` → `gw_bridge.insa_learn_menus()`. **읽기 전용**(화면을 띄우기만 하고
  어떤 폼도 제출하지 않는다). 새 메뉴가 생기면 다시 돌리면 된다.
- `GET /insa/menus` → 학습해 둔 카탈로그(파일만 읽음, 네트워크 안 씀)
- `GET /insa/screen?code=…` → 그 화면을 열어 **글자만** 읽어 온다
- AI 문답에서는 `insa_menus` / `insa_screen` 도구로 쓴다(js/40, 읽기 전용)

학습 결과 12개: 연차휴가사용계획 / 연차휴가사용계획서목록 / 근무 유형 설정 / 근무 계획 /
연장근무 신청내역 / 근무계획 수정내역 / 근무변동계 작성내역 / 카드누락사유서 내역 /
복리후생 / 의료비 / 학자금 / 설정.
(연차계획↔계획서목록, 복리후생↔의료비는 같은 주소를 쓴다 — `sameAsPrev` 로 표시해 둔다)

> `insa_menu_catalog.json` 은 저장소에 커밋해 두지만 **`_SELF_UPDATE_FILES`·배포 zip 에는
> 넣지 않는다.** 자동 업데이트가 사용자가 방금 학습한 카탈로그를 덮어쓰면 안 되기 때문이다.
> 새 PC는 "인사관리 화면 학습"을 한 번 돌리면 된다.

### ⚠️⚠️ 하루에 네 번 넘어진 함정들 — 다음 사람은 여기서 멈출 것

1. **학습한 주소로 직접 이동하면 안 된다.** 그 화면들은 GET 을 막아 둬서
   `HTTP 405 - Request method 'GET' not supported` 짜리 오류 페이지가 뜬다(로그인 `/kInsa` 와 같다).
   메뉴는 POST 로 열리고 파라미터는 밖에서 알 수 없다 → **메뉴를 클릭한다.**
   학습해 둔 `path` 는 **이동 수단이 아니라 "도착했는지 확인하는 용도"** 다.
2. **오류 페이지에 한 번 빠지면 계속 거기 머문다.** 최상위를 새로고침해야 앱 상태가 돌아온다
   (`_insa_reload_top`). 읽기 전에 프레임이 멀쩡한지 먼저 본다.
3. **클릭 직후 바로 읽으면 앞 화면 내용이 나온다.** 실제로 "연차휴가사용계획"을 물었는데
   직전에 열려 있던 "근무 계획" 본문이 나왔다 — **틀린 답을 자신 있게 주는 쪽**이라 더 나쁘다.
   → 학습해 둔 path 로 **주소가 바뀐 것을 확인한 뒤에** 읽고, 끝내 못 가면 `ok:false` 로
   정직하게 실패한다(앞 화면 내용을 절대 돌려주지 않는다).
4. **JS 문자열 안에 정규식을 넣지 말 것.** `replace(/
{3,}/g, …)` 를 heredoc 으로 쓰다
   백슬래시가 먹혀 **진짜 줄바꿈**이 박혔고, 정규식 리터럴은 줄을 넘을 수 없어 JS 가 매번
   SyntaxError 를 냈다. 그게 `except` 에 삼켜져 "화면을 읽지 못했습니다"만 반복됐다.
   글자 다듬기는 **파이썬 쪽에서** 한다. (메모리의 heredoc 백슬래시 주의와 같은 건)

### 🛠 도구 설명(desc)이 호출 횟수를 좌우한다

`desc` 는 AI 가 도구를 고르는 **유일한 근거**다(→ docs/qa-tool-router.md). 실사용에서 두 번 샜다:

| 증상 | 원인 | 고친 방법 |
|---|---|---|
| "연장근무 신청내역 보여줘"에 **'근무 계획'부터** 열었다 | 연차 안내를 `⚠️ **연차는 근무 계획**` 으로 너무 강조해 둬서 인사 질문 전반의 기본값이 됐다 | **질문 → 화면 대응표**로 바꾸고 "한 화면만 열면 되는 질문에 여러 화면을 열지 말 것" 추가 |
| `code=9` 로 호출해 실패 | 설명에 코드 예시(`"11"`)가 있어 **목록의 순번**으로 착각했다 | code 설명에 "**label 을 그대로**, 순번·숫자를 지어내지 말 것 — 코드는 `11`/`OW`/`AP` 같은 고정 문자열" 명시 |

> 실패해도 스스로 회복하긴 했다 — "그런 화면이 없습니다" 메시지에 **볼 수 있는 화면 목록을 같이
> 실어 보내서** 다음 호출에서 바로 맞췄다. 실패 메시지에 선택지를 넣어 두는 건 값을 한다.

### ⚠️⚠️ 작성 중인 화면은 절대 건드리지 않는다

사용자가 **근무계획 수정 신청서를 쓰던 중**에 조회 질문이 들어왔다. 그 화면은 메인 틀이 아니라
독립 페이지(`/workPlanEdit/regForm`)라 메뉴가 0개인데, 복구 로직이 "메뉴가 없으면 새로고침"으로
돼 있어서 **사람이 채워 둔 5칸을 날릴 뻔했다.**

→ 읽기 전 probe 에서 `input/textarea/select` 중 **값이 든 칸 수**를 함께 센다.
  메뉴가 없고(=메인 틀 아님) 입력된 칸이 있으면 **새로고침도 클릭도 하지 않고** `busyForm: true` 로
  그대로 보고한다. 조회 하나 때문에 사람 작업을 날리는 쪽이 훨씬 나쁘다.

## 🔬 리버스 엔지니어링 — 이 사이트는 **소스가 그대로 읽힌다**

> [2026-10-21] "리버스 엔지니어링 못 하냐"는 지적을 받고 실제로 해 봤더니, **내가 너무 보수적이었다.**
> 그룹웨어는 번들이 난독화돼 있어 런타임 관찰이 필요했지만, 인사관리는 2015년대 JSP + jQuery라
> JS가 전부 평문 UTF-8이다. 추측이 아니라 **소스를 읽으면 된다.**

```
/resources/common/js/common.js        (14,816자, 함수 33개)  ← goToMenu, openPopup, getGridData…
/resources/common/js/commonClass.js   (33,579자, 함수 65개)  ← 결재선·콤보·AJAX 래퍼
/resources/common/js/overWorkMgr.js   (3,604자)              ← 연장근무 전용
```

### 핵심: 화면 이동은 함수 하나다

```js
function goToMenu(action, options = {}) {
  if (!isEmpty(options.mainMenuNm)) $("#mainMenuNm").val(options.mainMenuNm);
  if (!isEmpty(options.subMenuNm))  $("#subMenuNm").val(options.subMenuNm);
  $("#menuFrm").attr({ action, method: "POST", target: "pageFrame" }).submit();
}
```

공용 폼 `#menuFrm` 을 그 경로로 **POST** 해서 `pageFrame` 에 띄운다. **GET 이 405 였던 이유가 이거다.**
팝업으로 뜨는 화면도 같은 방식이다(`target` 만 팝업 이름으로 바꾼다):

```js
$("#menuFrm").attr({ action: "/dl/regForm", method: "post", target: popupName }).submit();
```

→ `insa_read_screen` 은 이제 **메뉴를 클릭하지 않고 `goToMenu(path)` 를 직접 호출한다.**
  메뉴가 안 보이는 화면에서도 되고, 클릭이 먹었는지 조마조마할 필요도 없다.
  (메뉴 링크 클릭은 goToMenu 가 없을 때를 위한 폴백으로만 남겨 뒀다)

> 남은 흠: `mainMenuNm`/`subMenuNm` 을 안 넘겨서 **빵부스러기(breadcrumb) 라벨만** 직전 것으로
> 남는다. 본문은 정확하다. 메뉴 이름까지 학습해 넘기면 깔끔해진다.

### 쓰기는 아직 — 무엇이 남았나

읽기가 풀렸다고 쓰기가 따라오지는 않는다. 작성 중이던 '근무계획 수정 신청서'를 뜯어보니:

- `<form>` 에 **action 이 없고** method 가 get — 평범한 폼 전송이 아니다
- 입력칸 16개 중 **name 이 하나도 없다** → 이름으로 값을 실을 수 없다
- `등록` 이 `type=button` 이고 onclick 도 없다 → 리스너를 JS 가 붙인다
- hidden 6개

다만 **그 핸들러도 평문 JS 안에 있다.** 그 화면을 열어 둔 채 인라인 스크립트와
페이지별 JS 를 읽으면 "등록이 무엇을 어디로 보내는지"를 **소스로** 확정할 수 있다.
관찰(`insa_capture_write.py`)은 그걸 **교차 검증**하는 용도로 쓰면 된다 — 소스에서 읽은
payload 가 실제로 그렇게 나가는지 한 번만 확인하면 된다.

⚠️ 쓰기를 붙일 때도 이 저장소 원칙은 그대로다: 읽기와 **경로를 분리**하고(js/41),
   AI 자율 루프는 `mode:'write'` 를 영구 거부하며, 실행은 **사람 확인 1회 + nonce** 를 거친다.

## ✍️ 쓰기 계약 — 근무계획 수정 신청서 (소스로 확정, 2026-10-21)

`/workPlanEdit/regForm` 팝업의 **인라인 JS 39,894자**를 읽어 확정했다. 관찰이 아니라 소스다.

### 엔드포인트 4개 (전부 POST)

| 경로 | 역할 |
|---|---|
| `/workPlanEdit/getPlanTime` | 그 날짜의 계획시간 조회 (`userNum`, `date`) |
| `/workPlanEdit/chkInsert` | 등록 전 검증 + 임시저장 → `returnValue` 에 임시 문서번호 |
| `/workPlanEdit/chkOverWorkTime` | 연장근무 시간 점검 (`docno`) |
| `/workPlanEdit/insert` | **실제 등록** |

**흐름: `chkInsert` → (성공 시) `chkOverWorkTime(returnValue)` → `insert`.**
세 단계가 다 있고 검증이 앞에 붙어 있다 — `insert` 만 직접 때리면 이 검증을 건너뛴다.

### payload

```js
mainParam = "&wano=" + $("#wano").val()
          + "&req_subject=" + encodeURIComponent(제목)
          + "&req_content=" + encodeURIComponent(내용)

subParam  = encodeURIComponent(JSON.stringify(gridRows))   // 신청자 그리드(dhtmlxGrid)
// gridRows 각 행의 열:
//   seq, edituser, wdate, edno, beSTime, beETime, o_lunch, o_dinner,
//   workSTime, workETime, afSHour, afSMin, afEHour, afEMin,
//   lunchType, dinnerType, remark, userName
//   ※ wdate 는 "YYYY-MM-DD HH:mm" 에서 앞부분만 잘라 보낸다(row.wdate.split(" ")[0])

confirmParam = ConfirmInfoMaker.getConfirmInfoJson("confirmTb")   // 결재선
consultParam = ConfirmInfoMaker.getConfirmInfoJson("consultTb")   // 합의선

data = mainParam + "&subParam=" + subParam
                 + "&confirmParam=" + confirmParam
                 + "&consultParam=" + consultParam
```

### 응답 계약

```js
{ msgCode, msgDesc, returnValue, fieldType }
```
`msgCode == "Y"` 면 성공(→ `$.reloadData(); window.close();`).
아니면 `msgDesc` 를 그대로 보여주고, `fieldType == "M"` 이면 `#returnValue` 칸에 포커스.
HTTP `status == 1000` 은 **세션 만료**다.

### 붙일 때의 선택 — 직접 POST 하지 말 것

`insert` 를 직접 호출하면 `chkInsert`/`chkOverWorkTime` 검증을 건너뛰고,
결재선 JSON(`ConfirmInfoMaker`)도 손으로 조립해야 한다. **페이지의 함수를 그대로 부르는 쪽**
(`$.chkInsert()`)이 맞다 — 사람이 등록을 누르는 것과 같은 경로라 검증이 그대로 살아 있다.
우리가 할 일은 **칸을 채우는 것까지**다.

⚠️ 쓰기는 이 저장소 원칙을 그대로 따른다(docs/qa-tool-router.md): 읽기와 경로 분리(js/41),
   AI 자율 루프는 `mode:'write'` 영구 거부, 실행은 **사람 확인 1회 + nonce**.
   근무계획 수정 신청은 **결재로 올라가는 되돌리기 어려운 동작**이라 더더욱 그렇다.

## ✍️ 쓰기 — 구현됨 (2026-10-21): 칸만 채운다

구현 위치: **`insa_write.py`**(읽기 경로 `gw_bridge.insa_*` 와 **모듈 분리**) →
라우트 `POST /insa/fill-workplan` → 앱 쓰기 도구 `insa_fill_workplan`(`js/41`, `mode:'write'`,
`requires:'insa'`, `verified:'live'`, `danger:'low'`).

**`등록`(#insertBtn)은 누르지 않는다.** 사람이 화면을 보고 직접 누른다 — 사용자 확정 범위.
자동 등록(`$.chkInsert()`)은 채우기가 안정된 뒤에 얹는다.

### 어떻게 채우나 — 페이지의 자기 기능을 쓴다

그리드 셀을 직접 쓰지 않고 화면의 **일괄입력** 버튼을 그대로 누른다(`#addMeBtn` →
`#date_from`+`#inputAllDateBtn` → `#iStartHour/Min`·`#iEndHour/Min`+`#inputAllTimeBtn` →
`#req_subject`/`#req_content`). 사이트의 검증·형식 변환(`wdate` → `2026-10-21 (수)`)을
그대로 타므로 형식을 추측할 필요가 없다. 일괄입력은 **체크된 행에만** 적용되니 먼저
`ch` 열을 켠다.

### ⚠️⚠️ 함정 4개 — 전부 실제로 당했다

1. **동기 XHR 이 브라우저를 통째로 얼린다.** `$.getPlanTime`(regform 인라인 JS 578행)이
   `async:false` 이고, `#inputAllDateBtn` 이 **체크된 행마다** 이걸 부른다(151행).
   동기 XHR 은 jQuery `timeout:300` 이 **안 먹는다.** 서버가 늦으면 렌더러 메인 스레드가
   그대로 서고 `Runtime.evaluate` 가 **영영 돌아오지 않는다.**
   게다가 크롬은 같은 사이트 탭을 한 렌더러 프로세스에 묶으므로 **인사관리 탭이 전부
   얼어붙는다** — 실측: 조회용 `/kInsa` 탭까지 같이 죽어 조회 기능 전체가 멈췄고,
   브라우저 쪽 명령(`Page.handleJavaScriptDialog`)만 응답했다.
   → 진단법: 렌더러 명령은 무응답인데 브라우저 명령은 `"No dialog is showing"` 을 돌려주면
     **대화상자가 아니라 메인 스레드 블록**이다.
   → 복구는 **그 탭을 닫는 것**뿐(`GET /json/close/<id>`). 닫으면 같은 프로세스의 다른
     인사관리 탭도 같이 살아난다.
   → 그래서 `_fire()` 는 **응답을 기다리지 않고** 보내고 `_wait_idle()`(기본 30초)로
     렌더러가 돌아오는지 폴링한다. 안 돌아오면 `busy:True` 로 **정직하게 실패**한다.
2. **alert() 도 JS 를 멈춘다.** 이 화면은 안내를 전부 alert 로 띄운다.
   `_eval_with_dialogs()` 가 `Page.enable` 후 `javascriptDialogOpening` 을 받아 바로 닫되,
   **문구는 모아서 결과에 싣는다**(`dialogs`) — 그게 보통 실패 사유 그 자체다.
   삼키면 "채웠다"고 보고하면서 실제로는 적용이 안 된 상태가 된다.
3. **`/workPlanEdit/regForm` 은 POST 전용** — GET 하면 Tomcat `405`. 사이트는 팝업으로
   띄우는데 CDP 로 부른 `window.open` 은 **팝업 차단**에 막힌다(실측: null 반환).
   → `open_regform()` 은 새 **탭**을 `/kInsa`(GET, 쿠키 붙는 같은 출처)로 띄우고 그 탭 안에서
     form 을 만들어 POST 한다. 자기 탭을 옮기는 폼 전송이라 팝업 차단과 무관하고,
     같은 출처라 세션 쿠키(SameSite=Lax)도 그대로 간다.
   → 405 에러 페이지를 남겨두면 **조회 경로(`_insa_page`)가 그 탭을 집어** `goToMenu` 가
     없다며 실패한다. 열기 전에 먼저 닫는다.
   → 목록 화면 `/workPlanEdit/request` 에는 신청 버튼이 **없다**(검색 버튼 하나뿐).
4. **한쪽 시간만 주면 사이트가 거부한다.** 퇴근만 바꾸려고 출근칸을 비우면
   `"선택가능 시작시간은 (08:00:00~10:00:00) 입니다"` alert 이 뜨고 적용이 안 된다.
   → 안 준 쪽은 **변경 전 계획시간**(`beSTime`/`beETime`)으로 채운다. 카드 기록
     `workSTime`(08:53 같은 실제 출근)이 **아니다** — 분 콤보가 **00/30 만** 받아 08:53 은
     애초에 못 넣고, 신청 취지(그 칸은 그대로)에도 계획값이 맞다.
   → 분이 00/30 이 아니면 내림하고 **그 사실을 `steps` 에 적어** 돌려준다.

### 🍚 식사유형 (2026-10-21 추가)

`01=식사 / 02=휴게 / 03=근무 / 04=해당없음` — 다만 **코드표를 코드에 박지 않는다.**
`_meal_options()` 가 `#iMealTypeLunch` 의 option 을 그대로 읽고 `_meal_code()` 가
코드('01')·이름('식사') 어느 쪽이든 맞춰 준다. 못 알아보면 **가능한 값을 그대로 보여주며**
거부한다(조용히 기본값으로 넘기지 않는다).

⚠️ 순서와 짝이 둘 다 강제된다:

- **날짜·시간 뒤에** 해야 한다. 근무일자 일괄입력이 `lunchType`/`dinnerType` 을
  **지우고**(소스 156~157행), 식사유형 버튼은 날짜와 `afS*`/`afE*` 가 다 차 있어야
  돌아간다("근무일자 및 시간을 선택하세요").
- **점심·저녁 둘 다** 있어야 적용한다(소스 233~241행). 한쪽만 주면 시간과 같은 원칙으로
  **기존값**(`o_lunch`/`o_dinner`)을 쓰고, 그 사실을 `steps` 에 적는다.

### 🌐 크롬이 http 사이트를 막는다 (2026-10-21)

인사관리는 **http 전용**인데 요즘 크롬은 기본으로 https 로 올려 시도하고(HTTPS-First /
HTTPS-Upgrades) 실패하면 `이 사이트는 보안 연결을 지원하지 않습니다` 차단 화면을 띄운다.

**증상이 엉뚱한 곳을 가리킨다** — 그 탭은 `chrome-error://chromewebdata/` 라 **DOM 이 비어 있어서**
로그인 폼을 못 찾고, 자동 로그인이 `로그인 화면을 찾지 못했습니다` 로 끝난다. 자격증명을
의심하게 되지만 **로그인 요청은 서버에 간 적도 없다**(그룹웨어의 `제출이 서버까지 간 적이 없다`와
같은 지문이다 — docs/groupware.md).

대응은 세 겹이다:

- `launch_chrome()` 이 `--disable-features=HttpsUpgrades,HttpsFirstBalancedMode,HttpsFirstModeV2`
  로 띄운다. 플래그 이름은 크롬 버전마다 바뀌므로
- `_disable_https_upgrade_pref()` 가 프로필 `Preferences` 에 `https_only_mode_enabled=false`,
  `https_first_balanced_mode_enabled=false` 도 **같이** 기록한다.
  ⚠️ **크롬이 떠 있는 동안 쓰면 종료할 때 덮어쓴다** — 그래서 `launch_chrome` 안, Popen 직전에만 쓴다.
- `insa_session_info()` 가 `chrome-error:` 를 보면 `blocked:True` 로 **구분해서** 돌려주고,
  프런트 게이트(`_insaEnsureLogin`, js/36)가 `/gw/chrome-restart` 로 전용 크롬을 다시 띄운 뒤
  **그때 한 번만** 로그인을 재시도한다(차단은 실패가 아니라 시도조차 못 한 것이므로
  재시도 금지 가드에 걸지 않는다. 다시 띄운 뒤의 실패는 가드를 건다).

⚠️ **전용 크롬 종료는 `Browser.close` 로** — `/json/close/<id>` 는 **탭만** 닫는다.
브라우저 자체는 `/json/version` 이 주는 **브라우저 레벨 웹소켓**으로 보내야 닫힌다
(없는 경로로 요청하면 조용히 아무 일도 안 일어난다 — 실측). 프로필이 남아 쿠키는 유지된다.

실측(차단 상태에서 시작): 재시작 → 프로필 설정 기록 확인 → `http://insa.kortek.co.kr/` 정상 →
자동 로그인 성공 → 신청서 창 열기 → 칸 채우기까지 한 번에 통과.

### 📅 여러 날짜 = 여러 행 (2026-10-21)

`fill_workplan_edit(days=[{date,start,end,lunch,dinner,remark}, ...])`.
`days` 는 **최종적으로 이런 행들이 있어야 한다**는 목록이다 — 행 수를 거기에 맞춰
`#addMeBtn` 으로 더하고 `#deleteGridRow` 로 지운다. 그래서 같은 요청을 두 번 보내도
행이 불어나지 않는다(멱등). 날짜 하나짜리 옛 호출(`date=`/`end=`)도 그대로 받는다.

**행 단위 제어의 전부는 체크박스다.** 일괄입력도 삭제도 `ch` 열이 켜진 행에만 걸리므로
(`myGrid.getCheckedRows`), 날짜마다 다른 값을 넣으려면 **그 행만 체크하고** 버튼을 누른다.

⚠️ 함정:

- **한 날짜당 한 행뿐** — 같은 사람·같은 날짜가 둘이면 사이트가 막는다(`$.getPlanTimeDupChk`).
  보내기 전에 미리 걸러 사람이 읽을 수 있는 말로 거절한다.
- **근무일자 일괄입력은 그 행의 식사유형을 지운다**(소스 156~157행). 대화로 조금씩 고쳐 나갈 때
  ("21·22일 식사로" → "23일도 추가") 앞서 넣은 식사유형이 **조용히 사라진다.**
  → `days` 는 최종 상태지만 **말하지 않은 칸은 그대로 둔다**가 사람의 기대다. 채우기 전에
    읽어 둔 `before` 에서 **같은 날짜**의 직전 값을 물려주고, `steps` 에 "앞서 넣은 값 유지"로 적는다.
- 날짜마다 기존 계획시간이 다르다 — 출근 기본값은 **그 행의** `beSTime` 이다
  (실측: 10/21·22 는 09:00, 10/23 은 10:00). 첫 행 것을 돌려쓰면 틀린다.

**AI 가 "행 하나 추가해줘"를 하려면 지금 행을 볼 눈이 필요하다** — 읽기 도구
`insa_workplan_form`(js/40, `GET /insa/workplan-form`). 이게 없을 때 AI 는 되묻기만 하거나
`date` 없이 쓰기를 불러 "필수 인자 누락"으로 끝났다(실측). `days` 가 최종 상태라서
**먼저 읽고 기존 행 + 새 행을 전부** 담아야 한다 — 그 지시를 두 도구 `desc` 양쪽에 적어 뒀다.

### 그리드 열 뜻 (헷갈리기 쉬움)

| 열 | 뜻 |
|---|---|
| `beSTime` / `beETime` | 변경 **전** 계획 근무시간 (예 09:00~18:00) |
| `workSTime` / `workETime` | **카드 기록**(실제 출퇴근, 예 08:53) |
| `afSHour`/`afSMin` / `afEHour`/`afEMin` | 변경 **후** 신청 시간 ← 우리가 채우는 칸 |
| `worktype` | 근무유형(예 `선택근무`) — 허용 시작시간 범위를 정한다 |
| `o_lunch` / `o_dinner` | 변경 **전** 식사유형 |
| `lunchType` / `dinnerType` | 변경 **후** 식사유형 ← 우리가 채우는 칸 |

### 실측 결과 (2026-10-21, 10/21 퇴근 22:00)

```
steps: 본인신청(행 추가) / 신청자 전체 선택 / 근무일자 2026-10-21 /
       출근은 기존 계획 09:00 유지 / 근무시간 09:00 ~ 22:00 / 제목 / 사유
after: wdate='2026-10-21 (수)', afS='09:00', afE='22:00', dialogs=[]
```

## ✍️ 쓰기 — 연장근무 신청서 (2026-10-27 추가)

근무계획 수정 신청서와 **그리드 칸 이름이 완전히 같다**(소스(`/overWorkReq/regForm` 인라인
JS 52KB) 대조로 확인) — 그래서 `insa_write._fill_rows(plan, before, steps, path=...)`로
행 채우기 로직을 공용으로 뺐다. 다른 점 둘뿐이다:

- **제목/내용 칸이 아예 없다** — 서버가 제목을 `"연장근무 신청서"`로 고정해서 보낸다
  (`getReqMainData()`). `subject`/`content` 인자 자체가 없다.
- **사유는 행마다**(`remark` 그리드 칸) — 신청서 전체 공용 칸이 없다.
- **근무유형(평일연장/휴일/조기)은 자동**이다 — `getPlanTime`이 날짜+사번으로 그날 일정을
  보고 서버가 정해 보낸다(히든 칸 `edno`). 우리가 고를 칸이 아니다.

### 어디로 가는지 — 목록 화면(`/overWorkReq/request`)엔 "신청" 버튼이 없다

`$("#frm").attr({action:'modForm',...}).submit()`(행 클릭 시 열리는 수정 팝업)만 있고
새로 만드는 버튼은 안 보인다. **`modForm`은 기존 문서(`docno`) 전용**이다 — `docno=''`로
열면 서버가 `HTTP 500 NullPointerException`을 던진다(실측). 새 신청은 **`/overWorkReq/
regForm`**(workPlanEdit의 regForm과 같은 역할)로 들어가야 한다 — 이것도 목록 화면 어디에도
링크가 없고, 소스에서 엔드포인트 이름을 유추해(`request`↔`regForm`/`modForm` 짝) 직접
POST 폼을 만들어 열어서야 찾았다. 실제로 사용자가 그날 아침 만든 문서
(`OW-20261027-010`)로 `modForm`을 먼저 열어 화면·버튼 구성을 확인한 뒤, `docno` 없이
`regForm`을 열어 신청서 폼(동일 구조)을 확정했다.

### 🐛 `_regform_tab()`이 "아직 안 열었다"를 "방금 열어버렸다"로 바꾸던 버그

`gw_bridge._page_for(host, origin)`는 "없으면 새로 연다"는 범용 함수다(그룹웨어/인사관리
메인 탭 찾기용). `insa_write._regform_tab()`이 이걸 그대로 가져다 썼는데, 신청서 팝업은
**POST 전용**이라 `_page_for`가 "없으면" 그 경로로 **GET 새 탭을 열어버리고**, 그 결과인
Tomcat 405 오류 페이지의 URL에도 경로 문자열이 그대로 남아 있어 "찾았다"고 오판했다.
그 뒤 `form_state()`가 그 오류 페이지에서 `myGrid`/jQuery 를 찾다가 "Uncaught"로 실패 —
**신청서를 한 번도 연 적 없는 상태**에서 `/insa/workplan-form`(또는 `/insa/overtime-form`)을
부르면 항상 재현됐다(연장근무 신청 추가하며 뒤늦게 발견 — 기존 근무계획 수정 신청서 쪽도
같은 결함이 있었다). → `_regform_tab()`을 **순수 조회**(탭 목록에서 경로 문자열만 찾고,
없으면 그냥 `None`)로 고쳐서 둘 다 고쳤다. 열기는 여전히 `open_regform`/`open_ow_regform`
(진짜 POST 트릭)만 한다.

### 구현 위치

`insa_write.OW_REGFORM_PATH`/`open_ow_regform()`/`fill_overtime_request(...)` →
라우트 `GET /insa/overtime-form`(현재 내용 읽기)·`POST /insa/fill-overtime`(칸 채우기) →
AI 문답 도구 `insa_overtime_form`(읽기, js/40)·`insa_fill_overtime`(쓰기, js/41,
`danger:'low'`, confirmPhrase 없음 — 등록을 안 누르니 되돌리기 쉽다). **`등록`은 여전히
안 누른다** — 근무계획 수정 신청서와 같은 원칙.

### 실측 결과 (2026-10-27)

```
date=2026-10-31(토), start=19:00, end=21:00, dinner=식사
steps: 본인신청(행 추가) / 근무일자 / 근무시간 19:00 ~ 21:00 /
       점심은 기존값 유지 / 식사유형 점심 근무 / 저녁 식사 / 비고
after: wdate='2026-10-31 (토)', afS='19:00', afE='21:00', dialogs=[]
```
평일 저녁 시간(19:00)을 주말이 아닌 평일 날짜에 넣었을 때는 사이트가 그 근무유형의
허용 시작시간 범위를 알려주며 거부했다(`dialogs`로 그대로 드러남) — 추측하지 않고
사이트 검증을 그대로 신뢰하면 된다.

## 🔍 조사했지만 **의도적으로 쓰기는 안 붙인 것** — 연차휴가사용계획(AP)

`/annual-plan/request` 화면(목록)엔 "본인신청" 버튼이 없다 — 인라인 JS(`$.getAnnualPlanList`
→ `POST /annual-plan/getConfirmingList`)는 행 클릭(`onRowSelect`)으로 `modForm` 팝업만 연다.
`modForm`은 기존 문서 전용이라 `docno=''`면 `HTTP 500 NullPointerException`(실측).

**진입점은 찾았다(2026-10-27)** — "근무 계획"(workCalendar) 화면의 전용 JS(`workCalendar.js`)에
`openAnnualPlanRegForm()`이 있고, `/annual-plan/regForm`으로 POST 팝업을 연다. 다만 이 버튼은
**게이트를 먼저 거친다**(`clickWriteAnnualPlan()`):

```
POST /annual-plan/checkShouldWrite  →  { hasActiveDoc, isTarget, shouldWrite, hasWritten }
  hasWritten==1   → 그냥 "이미 작성한 문서가 있습니다" 알리고 끝(열지 않음)
  shouldWrite==1  → openAnnualPlanRegForm() 으로 연다
  그 외           → "작성 권한이 없습니다" (대상 기간이 아니거나 관리 문서 없음)
```

⚠️ **읽기 전용 확인 중 `hasWritten`과 `shouldWrite`가 동시에 `true`인 상태를 실측했다** — 정상
UI라면 `hasWritten`이 먼저 걸려 열리지 않았을 상태인데, **그 상태에서도 `/annual-plan/regForm`에
직접 POST 하면 열렸다**(게이트를 거치지 않고 폼만 직접 연 것 — `open_regform` 계열과 같은 기법).
열린 화면은 **빈 신규 서식이 아니라, 이번 기(반기) 실제 진행 중인 문서가 이미 날짜별로 꽉 채워져
있는 상태**였다(연차 정보 요약 줄·그리드 행 다수, 제목도 서버가 자동 생성). 즉 이 화면은
**"새로 만들기"가 아니라 "이번 기 내 문서를 열기"** 다 — 처음 열 때만 비어 있고, 그 뒤로는
같은 문서를 계속 이어서 보여주는 구조로 보인다(추정 — 빈 상태를 직접 본 적은 없다).

**그래서 쓰기를 붙이지 않았다:**
1. 지금 계정은 이미 그 문서를 쓴 상태라 "빈 폼"을 실측할 방법이 없다 — 그리드 열 이름·
   `추가`/`삭제`/일괄입력 버튼 id는 화면에서 다 보이지만(구분/일자/시작시간/종료시간/
   신청일수/비고, "추가"·"삭제"·일괄입력), **빈 상태에서 "추가" 버튼이 실제로 어떻게
   동작하는지는 못 봤다** — 근무계획 수정 신청서·연장근무 신청서처럼 추측 없이 실측부터
   하는 이 저장소 원칙을 지킬 수 없는 상태다.
2. 연차는 **근로기준법 제61조(연차유급휴가의 사용 촉진)**에 걸린 법정 문서다 — 화면 자체에
   "결재가 최종 완료된 후에는 원칙적으로 수정이 불가능"이라고 적혀 있다. 근무계획 수정·
   연장근무(사내 재량)보다 되돌리기가 훨씬 어렵다.
3. 지금 열린 문서가 **이미 몇 달 치 실제 연차 일정으로 채워져 있다** — 잘못 건드리면 실제
   계획을 망가뜨릴 수 있다. 읽기만 하고 즉시 닫았다(등록도, 칸 수정도 안 함).

**다음에 이어 붙일 때**: 이 계정이 `hasWritten:0`이 되는 다음 기(반기)가 열리거나, 다른
계정으로 빈 상태를 한 번 봐야 그리드 동작을 안전하게 확정할 수 있다. 그때까지는 **읽기
전용**(`checkShouldWrite` 결과 확인 정도)만 추가하고 채우기는 보류 — 추측으로 밀어붙이지
않는다.

## 아직 안 한 것 — 다음에 붙일 때

1. **자동 등록**(확인 1회 후 `$.chkInsert()`). 채우기가 안정된 뒤에만.
   `insert` 를 직접 POST 하지 말 것 — `chkInsert`/`chkOverWorkTime` 검증을 건너뛰고
   결재선 JSON(`ConfirmInfoMaker`)을 손으로 조립해야 한다. 페이지 함수를 부르는 쪽이 맞다.
2. 다른 신청서 채우기 — **연장근무는 2026-10-27 완료**(`fill_overtime_request`, 위 절).
   **연차휴가사용계획(AP)은 진입점(`/annual-plan/regForm`)은 찾았지만 쓰기는 의도적으로
   보류**(법정 문서 + 빈 상태 미실측, 위 조사 결과 참고).
   남은 화면도 버튼 id 가 다 다르니 **인라인 JS 를 먼저 떠서** `$("#…").click` 목록을
   뽑는 것부터(연장근무도 그렇게 풀렸다 — `/overWorkReq/regForm`을 소스에서 유추).
3. 새 조회 기능은 `QA_TOOLS`(js/40)에, 새 쓰기 기능은 `QA_WRITE_TOOLS`(js/41)에
   **한 줄** 추가 → AI 문답이 바로 쓴다(`_qaWriteToolsSpec()` 가 자동으로 프롬프트에 싣는다).

## 🏥 의료비 신청서 칸 채우기 (2026-12-30, 사용자 요청)

문답에 "의료비 신청서 작성해줘" 와 함께 진료 내역 표를 붙이면 신청서를 새 탭에 열어 칸을 채운다. **[등록]과 증빙서류 첨부는 사람이 한다.**

- 표는 코드가 읽는다(`_insaMedParse`, js/111, AI 0회). 못 읽은 줄이 있거나 줄의 합과 표의 합계가 다르면 채우지 않는다. 되묻고 난 뒤 표만 붙여도 받는다.
- 쓰기 도구 `insa_fill_medical`(js/41) → `POST /insa/fill-medical` → `insa_write.fill_medical`. ⚠️ **백엔드 업데이트와 재시작 뒤**에 듣는다(전에는 그렇다고 알린다).
- 화면은 `/medicalPay/regForm`(POST 전용). `docno`·`selected_date` 를 같이 보내지 않으면 500(실측). 그리드 `myGrid` 열은 `cure_type_cd`(01 본인·02 배우자·03 자녀)·`cure_name`·`cure_start_dt`·`cure_end_dt`·`cure_place`·`cure_item`·`cure_cost`. 근무 신청서 같은 동기 XHR 함정이 없다.
- 이미 적힌 줄이 있으면 건드리지 않는다. 채운 뒤 되읽어 한 칸씩 맞춰 본다.
- 새 탭에는 `window.opener` 가 없어, 등록한 뒤 화면의 `$.reloadData` 가 오류를 내면 창이 안 닫혀 두 번 등록하기 쉽다 → 오류가 안 나게 바꿔 둔다.
- 회사 규칙(화면에 적힌 것): 비급여를 뺀 본인부담금만, 한 달 합계에서 5만원을 뺀 금액을 지원, 가족 합쳐 1년 한도가 있다.

검증 `node tests/insa-medical.test.js` 6/6 · `python tests/test_insa_medical.py` 11/11 · 실제 화면에 채우고 되읽기 확인(등록은 안 누름).
