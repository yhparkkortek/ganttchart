# 🏢 그룹웨어(다우오피스) 연동 — `gw_bridge.py`, `/gw/*`

**읽을 때**: 그룹웨어 일정/주소록/전자결재 연동 전반. **그룹웨어 기능이 안 될 때 원인 이력이 여기 다 있음 — 먼저 검색.**

대상: `gw.kortek.co.kr` = **다우오피스(Daou Office)**, 서버 TIMS 3.0.2.2 (실측 2026-10-16)

---

## 1. 구조 — 왜 이 방식인가

```
Gantt 앱 (아무 브라우저)
   │ HTTP
   ▼
로컬 백엔드 127.0.0.1:5000  (kortek_backend.py /gw/*)
   │ CDP (포트 9222)
   ▼
전용 크롬  ← 프로필: %LOCALAPPDATA%\KortekGW\cdp-profile
   │ 세션 쿠키
   ▼
그룹웨어 내부 REST API  (/api/*)
```

- **DOM 스크래핑이 아니다.** 그룹웨어가 자기 화면을 그릴 때 쓰는 **내부 REST API**를 그대로 호출한다 → 화면이 개편돼도 안 깨진다.
- **OAuth 발급을 기다릴 필요가 없다.** 사람이 브라우저에서 한 번 로그인하면 그 세션으로 읽는다.
- **Playwright/Selenium을 쓰지 않는다.** 이미 깔린 크롬 + `requests`/`websockets`(기존 의존성)로 CDP를 직접 말한다 → 팀 배포 시 브라우저 바이너리 150MB를 각 PC에 안 받아도 된다.
- Gantt 앱과 **같은 브라우저일 필요 없다.** 그룹웨어 창은 최소화해도 동작한다.

### 전용 프로필을 쓰는 이유
기본 크롬 프로필에 붙이면 ① 크롬이 이미 떠 있을 때 원격 디버깅이 **거부**되고 ② 그룹웨어 말고 **로그인된 모든 사이트**가 조작 범위에 들어온다. 전용 프로필이면 사고 범위가 그룹웨어로 한정된다.
평소 쓰는 크롬은 `--remote-debugging-port`가 없어서 **절대 조작 대상이 되지 않는다.**

### 지금 연결된 브라우저 확인법
`chrome://version`의 프로필 경로에 `KortekGW\cdp-profile`이 보이면 자동화 창. (일반 크롬은 `Google\Chrome\User Data`)

---

## 2. ⚠️ API 경로를 추측하지 말 것

**추측한 경로 12개가 전부 404였다**(2026-10-16). `/api/organization`, `/api/users/me`, `/api/v1/*` 전부 없음.

**반드시 관찰로 확정한다** — CDP `Network.enable` 후 해당 화면을 열고 XHR/Fetch를 캡처:

```python
# scratchpad 예시 — Network.requestWillBeSent 에서 type이 XHR/Fetch인 것만 수집
await cmd(1,'Network.enable'); await cmd(2,'Page.navigate',{'url': 대상화면})
```

- 이미 그 화면에 있으면 `Page.navigate`가 아무것도 안 한다 → **다른 화면 경유 후 재이동**하거나 `Page.reload{ignoreCache:true}`.
- URL이 길면 콘솔 출력에서 잘린다 — **전체 URL을 그대로 캡처**해 파라미터를 분해할 것(아래 캘린더 사고 참고).

---

## 3. 로그인 — 함정이 많다

### ⚠️ 자동 로그인은 **1회만**, 실패하면 재시도 금지
이 사이트는 **로그인에 실패해야 CAPTCHA가 나타난다**(평소 `#captcha`는 `display:none`). 자동 로그인을 반복하면 실패가 쌓여 CAPTCHA에 막히고 그다음은 **사내 통합 계정 잠금** — 메일·전자결재까지 같이 멈춘다(SAP보다 파장이 크다).
`login_once()`는 실패/CAPTCHA/폼없음 **모든 경로에서 재시도하지 않고** 창을 열어 사람에게 넘긴다. 이미 CAPTCHA가 떠 있으면 시도조차 하지 않는다.

#### 🔑 `_gwEnsureLogin(onStep)` — AI 문답 그룹웨어 경로의 공용 게이트 (2026-10-20)
그전까지 AI 문답의 그룹웨어 경로는 `/gw/status`만 보고, 끊겨 있으면 **"🔑에서 로그인해주세요"라며 포기**했다. 계정을 저장해 뒀는데도 명령마다 사람이 🔑을 눌러야 했다 — 사용자 요청으로 자동 로그인을 연결했다(SAP 자동 로그인을 2026-10-13에 허용한 것과 같은 번복).

**새 그룹웨어 경로를 만들면 `/gw/status`를 직접 부르지 말고 이 게이트를 쓸 것.** 정의는 `js/36-sap-login.js`.

```js
const g = window._gwEnsureLogin ? await window._gwEnsureLogin(onStep) : { ok: true };
if (!g.ok) throw new Error(g.message);   // 또는 화면에 g.message 표시
```

연결된 곳: `js/40`(도구 루프 선검사) · `js/04h`(메일·게시판·기안 블록 3곳). `js/39`(캘린더)는 사람이 누르는 `_gwAutoLogin` 버튼이 따로 있어 그대로 뒀다.

⚠️ **재시도 금지 가드가 프런트에 있는 이유** — 백엔드 `login_once()`는 "호출 1회 = 시도 1회"일 뿐 **실패를 기억하지 않는다**. 반복 호출하면 반복 시도가 되어 계정이 잠긴다. 그래서 게이트가 페이지 세션 단위로 기억한다:

| 상황 | 동작 |
|---|---|
| 이미 로그인됨 | `/gw/login`을 **아예 안 부른다**(상태 조회로 끝) |
| 끊김 + 첫 시도 | 저장된 계정으로 **1회** 시도 |
| 끊김 + 이미 실패함 | **시도하지 않고** 기억해 둔 사유를 돌려준다 |
| 백엔드 연결 불가 | 상태조차 못 읽으므로 **시도하지 않는다** |
| 시도 성공 | 가드를 푼다(나중에 만료되면 한 번 더 받아줌 — 실패는 반복될 수 없다) |

#### 🐛 (2026-10-29 실사용 제보) "설정창에서는 로그인되는데 AI 문답에서는 안 된다"

증상: 🔑 설정창의 **로그인 테스트**는 성공하는데, 같은 탭의 AI 문답에서는 매번
`🔒 로그인에 실패했습니다 … (서버 메시지: !)` 가 나왔다. 둘은 **같은 `/gw/login` →
`login_once()`** 를 부르므로 "로그인 방법이 다른" 게 아니었다. 원인은 둘이 겹쳐 있었다:

1. **(진짜 원인) `_LOGIN_JS` 가 페이지 안에서 `location.href='/login'` 으로 이동했다.**
   이 파일이 이미 두 번이나 적어 둔 규칙 — **페이지가 이동하면 그 JS 의 실행 컨텍스트가
   통째로 죽는다** — 을 로그인 JS 자신이 어기고 있었다. 그래서 아이디·비번을 채우기도
   전에 eval 이 예외로 끝났는데, `login_once()` 는 그 예외를 `'submitted'`(제출됨)로
   해석해 20초를 기다린 뒤 "로그인 실패"라고 답했다. **서버엔 요청이 간 적도 없다.**
   → 설정창이 되는 것처럼 보인 이유도 이것이다: **첫 시도(AI 문답)가 이동 비용을 치르고
   죽고, 그 이동 덕분에 두 번째 시도(설정창)는 이미 `/login` 이라 곧바로 성공**한 것.
   세션이 만료되면 탭은 보통 `/app/...` 에 남아 있으므로 **AI 문답이 늘 첫 시도**가 된다.
   → 이동은 `_ensure_login_page()`(파이썬, CDP `Page.navigate`)가 하고, 준비 확인은
   **짧은 eval 을 여러 번**(`_LOGIN_READY_JS`) 한다. eval 하나하나가 자기 컨텍스트에서
   끝나므로 이동에 휘말리지 않는다. `_LOGIN_JS` 안에서는 **이제 절대 이동하지 않는다.**
2. **게이트가 "잠금과 무관한 실패"까지 영구히 잠갔다.** 크롬 미실행·로그인 화면 미도달·
   클릭 실패는 **자격증명을 보낸 적이 없어** 실패가 쌓이지 않는데(CAPTCHA 도 안 뜬다),
   한 번 걸리면 그 탭에서는 두 번 다시 자동 로그인을 시도하지 않았다.
   → `login_once()` 가 `retryable` 을 같이 돌려준다. `retryable:true`(= 서버까지 안 간
   실패)만 상한 **3회**까지 다시 받아주고, `failed`/`captcha_*` 는 **예전처럼 1회 후 영구
   금지** 그대로다. 안전장치는 그대로 두고 오진만 걷어낸 것.
3. 덤으로, `[class*=error]` 가 로그인 화면의 **빈 오류 자리표시자**를 집어 `(서버 메시지: !)`
   같은 꼬리말을 달았다 — 글자가 사실상 없는 값은 버린다.

실측: 전용 크롬이 **꺼진 상태(콜드스타트)** 에서 `login_once()` 7.8초에 성공. 게이트는
`retryable:true` 4회(최초1+재시도3) 후 잠김, `retryable` 없는 실패는 **1회 후 즉시 영구
잠금**, 설정창에서 성공시키면 `_gwResetLoginGate()` 로 문답 게이트까지 풀리는 것을 확인.

실패 후에도 **사람이 🔑에서 직접 로그인하는 길은 그대로**다(`_gwLoginTest`는 게이트를 거치지 않는다 — 사람이 누른 행위이므로).
브라우저에서 `window.fetch`를 가짜로 바꿔 3회 연속 호출 시 `POST /gw/login`이 **정확히 1회**만 나가는 것을 실측 확인했다(2026-10-20).

### ⚠️ `/gw/status`가 가끔 거짓으로 "브라우저가 안 떠 있다"고 답한다 (2026-10-26 제보)

같은 질문을 연달아 물으면 1번째는 실패("그룹웨어 브라우저가 실행되고 있지 않아 조회에 실패했습니다"),
2번째는 바로 성공("정상, yhpark") — 실제로 크롬은 떠 있었다. 원인은 `session_info()`가 `chrome_alive()`
(CDP `/json/version`에 **2초 타임아웃**, 재시도 없음) 결과를 그대로 실패로 던진 것 — 계정이 걸린
동작이 아니라 로컬 포트 핑이라 일시적으로 늦게 응답할 수 있다. 지금은 `session_info()`가 0.4초
간격으로 두 번 더 확인한 뒤에만 포기한다. (⚠️ `login_once()`의 "실패 시 재시도 금지"와는 **다른
것** — 그건 그룹웨어 계정 로그인 시도 자체의 재시도 금지고, 이건 로컬 CDP 포트가 떠 있는지
확인하는 재시도라 계정 잠금과 무관하다.)

### ⚠️ 진짜 로그인 버튼은 `<a>`, 숨겨진 submit에 속지 말 것 (2026-10-19 사고)
```html
<a id="login_submit" class="btn_login" href="#">로그인</a>   ← 진짜 (보임)
<input type="submit">                                      ← 숨김
```
`input[type=submit]`을 먼저 집어 **숨은 걸 클릭**하면 아무 일도 일어나지 않는데, 결과만 보고 "로그인 실패"로 보고된다. **보안문자가 안 뜨는 게 단서** — 실패가 쌓였으면 떴어야 하는데 안 떴다는 건 애초에 제출이 없었다는 뜻.
→ **보이는 요소만** 후보로 삼고(`offsetParent`/`visibility`/`display` 확인) `#login_submit` 우선.

### ⚠️⚠️ 페이지 안의 `el.click()`은 이 사이트에서 **무반응** — 신뢰된 클릭이어야 한다 (2026-10-19 실측)
위 "숨은 submit" 버그를 고쳐 `#login_submit`을 정확히 집은 뒤에도 **여전히 로그인이 안 됐다.** 증상이
똑같아 보이지만 **원인이 다르다.**

DOM을 뜯어보니:
- `#login_submit` **자체에는 리스너가 0개**(`DOMDebugger.getEventListeners` 확인).
- 핸들러는 `<form id="loginForm">`에 jQuery로 **위임**돼 있다 — `click` / 선택자 `#login_submit`.
  (Backbone `LoginView`. 그래서 버튼만 보면 "핸들러가 없다"고 오판하기 쉽다 — **조상 체인을
  `jQuery._data(node,'events')`로 끝까지 훑을 것.**)
- 그런데 이 위임 핸들러가 **프로그램적 클릭(`isTrusted:false`)에는 반응하지 않는다.**

| 방식 | 결과 |
|---|---|
| 페이지 안 `el.click()` | **무반응.** 네트워크 요청조차 안 나감 |
| CDP `Input.dispatchMouseEvent` | **즉시 로그인 성공** |

→ `_LOGIN_JS`는 **채우기만** 하고 버튼 좌표(뷰포트 기준)를 돌려주고, 클릭은 바깥에서
`click_in_gw(x, y)`가 CDP Input으로 보낸다. 좌표를 내기 전에 `scrollIntoView({block:'center'})`.

**"보안문자가 안 뜨는데 로그인도 안 된다"는 이 두 버그 공통의 지문이다** — 서버까지 간 시도가
없으니 실패가 안 쌓이고, 그래서 CAPTCHA도 안 뜬다. 이 증상을 보면 **자격증명을 의심하기 전에
"제출이 실제로 나갔는가"를 CDP Network로 먼저 확인할 것.**
(같은 이유로 다른 화면의 버튼이 안 먹을 때도 `click_in_gw()`를 쓸 것 — 메뉴 `<li>` 같은 위임
핸들러도 신뢰된 클릭에만 반응하는 것을 확인했다.)

### ⚠️ 제출 결과를 같은 JS 컨텍스트에서 기다리지 말 것 (2026-10-19 사고)
제출하면 페이지가 이동하면서 **그 JS의 실행 컨텍스트가 파괴**된다 → `await`가 영원히 안 풀리고 CDP가 **본문 없는 예외**를 돌려준다(`로그인 시도 중 오류: ` 라는 이유 없는 실패).
→ JS는 **제출만 하고 즉시 반환**(`result:'submitted'`), 결과 판정은 **바깥(파이썬)에서 `session_info()` 폴링**(최대 20초).

### ⚠️ 로그인 직후 소개 투어가 화면을 덮는다
`<a class="welcome_skip">SKIP</a>` / 오버레이 `div.step.step1`. 안 닫으면 이후 폼 조작이 전부 막힌다.
→ `dismiss_intro()`를 **로그인 성공 직후**와 **기안 작성 화면 진입 직후** 양쪽에서 호출. 투어가 여러 단계일 수 있어 최대 3번 누른다. 선택자/문구는 `_INTRO_SKIP_SELECTORS`/`_INTRO_SKIP_WORDS`(데이터).

### 비밀번호 보관
SAP 로그인과 동일 — Windows **DPAPI** 암호화, `gw_login_config.json`(**.gitignore**)에만 저장. 명령줄·로그·HTTP 응답 어디에도 싣지 않는다. 설정 UI는 **AI 문답 창 🔑**(`js/36-sap-login.js`, SAP과 같은 자리).

### 세션
전용 프로필에 쿠키가 남아 크롬을 껐다 켜도 유지된다. 며칠 지나면 만료(401 `인증되지 않았습니다`) → 🔑에서 다시 로그인.

---

## 4. 확인된 내부 API

### 공통
| 경로 | 용도 |
|---|---|
| `/api/user/session` | 내 계정 — `data.id`(=repId), email, companies[0].userLoginId |
| `/api/approval/side` | 자주 쓰는 결재 양식 목록(formId/deptId) |

### 캘린더
```
/api/user/session                      → data.id (예: 2102)
/api/calendar/user/{id}/calendar       → 캘린더 목록 (id·name·type·defaultCalendar)
/api/calendar/event?timeMin=..&timeMax=..&includingAttendees=true&calendarIds[]=10&calendarIds[]=11…
```
- ⚠️ **`calendarIds[]` 배열 파라미터가 필수** — 빼면 서버가 **500**(`일시적인 오류입니다`). 이것 때문에 한참 헤맸다.
- ⚠️ `/api/calendar/feed`가 주는 id는 **follower 레코드 id**라 `calendarIds[]`에 쓰면 안 된다. 반드시 `/api/calendar/user/{id}/calendar`의 id를 쓸 것.
- 이벤트 필드: `summary` `startTime` `endTime` `timeType`(allday/time) `location` `calendarName` `creator` `attendees`

### 주소록
```
/api/contact/personal/contacts?offset=20&page=0&property=nameInitialConsonant&direction=asc
```
필드: `name` `email` `mobileNo` `companyName` `departmentName` `positionName` (실측 365건)

### 메일 (조사 2026-10-19, 부분)
| 경로 | 메서드 | 용도 |
|---|---|---|
| `/api/mail/folder/all` | GET | 폴더 목록 + **용량(quotaInfo)** |
| `/api/mail/folder/info` | GET | 폴더별 건수(newCnt/unseenCnt/totalCnt) |
| `/api/mail/message/list` | POST | 메일 목록. **body `{}`(JSON)이면 받은메일함 1페이지 80건** |
| `/api/mail/message/count` | POST | 건수. body는 **form-urlencoded** (`flag=U&folder=Inbox`) |
| `/api/mail/message/gadget?count=&folder=` | GET | 홈 위젯용 요약(`folder=quick/unseen`) |
| `/api/mail/bookmark/list` | GET | 즐겨찾기(flaged/unseen 등) |
| `/api/mail/accountstatus` | GET | 메일 계정 상태(`enabled`) |

**기본 폴더 7개** — `Inbox`(받은) `Sent`(보낸) `Drafts`(임시보관) `Reserved`(예약) `Spam` `Trash` `Quotaviolate`(용량초과함)

**messageList 항목 필드**: `id` `subject` `from` `to` `size` `byteSize` `flag` `preview` `dateUtc` `sentDateUtc` `seen` `priority` `spamRate` `existMeInCc` `tagList` `folderFullName`
→ ⚠️ 식별자는 `uid`가 아니라 **`id`**.

#### ⚠️⚠️ 메일 화면은 **iframe 안**에 있다
```html
<iframe id="mail-viewer" src="/app/mail/home">   ← 여기에 전부 들어 있다
```
최상위 문서는 **본문이 10자뿐**이라 `document.querySelector`로는 폴더·검색창·버튼을 **하나도 못 찾는다**(모든 클릭이 조용히 빗나간다).
→ `document.getElementById('mail-viewer').contentDocument`로 들어가서 조작할 것. same-origin이라 접근된다.
→ 입력값 설정 시 setter는 **iframe의** `contentWindow.HTMLInputElement.prototype`에서 가져와야 한다.

#### `message/list` 파라미터 (UI 조작 캡처로 확정, 2026-10-19)
**Content-Type: `application/json`**

| 목적 | body |
|---|---|
| 받은메일함 | `{"folder":"Inbox","sharedFlag":"user"}` |
| 보낸/임시/휴지통 | `folder`를 `Sent` / `Drafts` / `Trash` 로 |
| 안 읽은 메일 | `{"folder":"Inbox","flag":"U","sharedFlag":"user"}` |
| 첨부 있는 메일 | `{"flag":"T","folder":"all","extFolder":"on","extType":"attach"}` |
| **검색** | `{"folder":"all","keyWord":"회의","sharedFlag":"user","sharedUserSeq":"0","sharedFolderName":""}` |
| 페이지 이동 | 위에 `"page":2` 추가 |

⚠️ **검색어 키는 `keyWord`** — 대문자 `W`다. `keyword`/`searchValue`/`searchType`은 전부 **조용히 무시**된다(에러 없이 전체 목록이 온다).
⚠️ **페이지당 건수는 목록 파라미터가 아니라 별도 설정 API**다:
```
POST /api/mail/setting/basic/pagebase   (form-urlencoded)   body: pageBase=20
```
`message/list`에 `pageBase`를 넣어도 안 먹는다. 이걸 몰라서 한참 헤맸다.

**검증(2026-10-19)**: 받은메일함 1601 / 보낸 0 / 임시보관 1 / 첨부 555 / `keyWord=회의` 11건 / 안읽음 1522 / page=2 정상 동작.

#### 목록 항목 필드 (실측 2026-10-19)
`data` → `total` `unreadMessageCount` `pageBase` `currentPage` `folderName` `messageList[]`
`messageList[]` 항목:
`id` `subject` `from` `fromToSimple`(표시이름) `to` `sendToSimple` `dateUtc` `sentDateUtc`
`seen`(읽음) `flag` `priority` `size` `spamRate` `tagList` `folderName` **`preview`(본문 발췌)**

- `dateUtc`는 **UTC**다(`...Z`) — KST로 쓰려면 +9h. 날짜로 거를 때 이걸 빼먹으면 하루가 어긋난다.
- `preview`는 `&#91;`처럼 **숫자 엔티티로 인코딩**돼 온다 → 디코딩 필요(`_unentity`).
- ⚠️ **기간 필터 파라미터가 없다** — 게시판과 같다. 최신순 목록을 코드에서 자르고,
  `date_to`는 중단이 아니라 **건너뛰기**(최신순이라 중단하면 "어제"가 0건).

#### ⚠️⚠️ 요약하려고 메일을 열지 말 것 — **읽음 처리된다**
상세 조회는 서버가 그 메일을 `읽음`으로 바꾼다. 사용자 메일함의 안읽음 배지가 조용히 줄어드는 건
조회·요약이 일으켜도 되는 변화가 아니다(안읽음 1527건짜리 메일함이다).
→ **목록의 `preview`만으로 요약한다.** 구현 후 안읽음 총계가 조회 전후로 같은지 확인했다(1527 → 1527).
조사 목적으로 상세를 봐야 하면 **이미 `seen:true`인 메일**로만 할 것. 그때도 인증코드·비밀번호
메일은 건드리지 말 것(받은메일함 첫 페이지에 `Your Recovery Code` 메일이 있었다).

#### ⚠️ 메일 API는 iframe과 무관하다
화면 조작은 `iframe#mail-viewer` 안에서 해야 하지만, **API 직접 호출은 같은 오리진이면
어느 화면에서든 된다** — `/app/todo`에 있는 상태로 `message/list`를 불러 확인했다.
즉 요약 기능은 메일 화면을 열지 않고도 동작한다(화면을 옮기지 않으니 사용자 방해도 없다).

#### 앱 경로 (읽기는 그대로 읽기 전용 — 삭제·읽음처리 라우트는 여전히 **안 만들었다**)
```
GET  /gw/mail/recent?from=YYYY-MM-DD&to=YYYY-MM-DD&folder=Inbox&unread=1&keyword=..&limit=80
POST /gw/mail/send   body: {to, cc, bcc, subject, body}
```
`gw_bridge._mail_post`는 **허용목록(`_MAIL_POST_ALLOW`)에 있는 조회 경로만** 호출한다 —
POST 헬퍼가 일반 쓰기 통로가 되지 않게 막는 가드다. **발송은 그 함수를 안 쓴다** — 별도
`gw_bridge.mail_send()`로 분리(파일 상단 "쓰기는 여기 만들지 않는다" 주석과 같은 이유).
AI 문답 명령은 `js/04h`의 `gw_mail_recent` 블록, 폴더/안읽음 어휘는 `GW_MAIL_SCOPES`(js/32, 데이터).
⚠️ 발송 기능(`APP_CAPABILITIES.mail_draft`)과 "메일"을 공유한다 — 조회 kw에 `보내`류를 넣지 말 것.

#### 메일 발송 (쓰기, 2026-10-26) — SMTP/POP3와 완전히 무관

```
POST /api/mail/message/send
body(요약): {senderEmail, senderName, to, cc, bcc, subject,
            writeMode:'html', content, attachsign:false, saveSent:true, receiveNoti:false, ...}
```
나에게 테스트 메일 하나를 그룹웨어 화면에서 직접 보내며 CDP Network로 관찰해 확정했다
(`gw_capture_write.py`). `to`는 **이름 없이 주소만**(`a@b.com`)도 받는다 — 화면이 보내는
`"이름" <a@b.com>` 형식을 흉내 낼 필요 없음, 실측 확인. `attachsign`(서명 첨부)은 **일부러 끈다** —
API로 보내는 메일에 개인 서명 템플릿을 자동으로 끼워 넣는 건 뭐가 같이 나가는지 안 보이는
채로 하는 것이라 더 위험하다고 판단. `content`는 평문으로 받아 `<p>` 로 감싸고(개행마다 새 문단),
이미 `<`로 시작하면 HTML로 보고 그대로 둔다.
AI 문답 쓰기 도구 `gw_mail_send`(`js/41`) — **되돌릴 수 없어서** 다른 쓰기 도구와 달리
`confirmPhrase:'발송'`을 추가로 요구한다(확인 버튼 한 번이 아니라 "발송"이라는 말을 직접 입력).
⚠️ **이 회사는 과거 SMTP 연결을 시도하다 Gantt 메일 분석(POP3 수신)이 먹통된 적이 있다** —
그래서 이 기능은 SMTP/POP3 설정(`mail_config.json`)을 **전혀 건드리지 않고**, 그룹웨어
로그인 세션(CDP, 이미 열려 있는 로그인된 브라우저)만으로 발송한다.

#### 아직 못 푼 것
- **메일 상세 조회 경로 미확인** — `/api/mail/message/{id}` 등 후보 5개 실패. 목록에서 메일을 클릭해 캡처하면 바로 나온다.
- 첨부파일 발송(attachList 채우는 법), 회신/전달(기존 메일 참조), 삭제·읽음처리는 아직 안 함.

#### ⚠️ 실무 발견 — 메일함 용량 초과
```
usage 5.5GB / limit 5.0GB · percent 100 · overQuota: true
```
`Quotaviolate`(용량초과함) 폴더가 따로 있다. **용량이 넘치면 새 메일 수신이 막힐 수 있으므로** 연동 기능과 별개로 정리가 필요하다.

### 전자결재 (전수 조사 2026-10-19, 거의 완료)

#### 구조 — **iframe 아님** (메일과 다르다)
`/app/approval`은 최상위 문서에 그대로 렌더된다. `document.querySelector`가 바로 먹는다.
모듈마다 다르니 **조사 전에 iframe 여부를 먼저 확인**할 것.

#### 진입 시 호출 (19건)
| 경로 | 용도 |
|---|---|
| `/api/approval/side` | **사이드바 전체** — `favorites[]{id,formName,formId,deptId}`, `deptFolders`, `drafterDeptFolders`, `apprConfig`, `writeMode` |
| `/api/approval/apprconfig` | 결재 정책(합의·반송·대결·보안등급 사용 여부) |
| `/api/approval/{todo,officialtodo,upcoming,todoreception,todoviewer}/count` | 배지 숫자 — 응답 `data.docCount` |
| `/api/approval/home/{todo?page=0,draft,complete,reception}` | 홈 위젯 목록 |

#### 문서함 목록 — GET + 쿼리스트링 (메일과 형식이 다르다)
```
GET /api/approval/doclist/{box}/all
      ?page=0&offset=20&property=draftedAt&direction=desc
      &searchtype=&keyword=&fromDate=&toDate=&duration=all
GET /api/approval/doclist/{box}/complete/count?searchtype=&keyword=&duration=
```
| `{box}` | 문서함 | 기본 `property` |
|---|---|---|
| `draft` | 기안 문서함 | `draftedAt` |
| `tempsave` | 임시 저장함 | `updatedAt` (날짜 파라미터 없음) |
| `approve` | 결재 문서함 | `draftedAt` |
| `viewer` | 참조/열람 문서함 | `document.draftedAt` |
| `userofficial` | 공문 문서함 | — |

별도 경로:
```
GET /api/approval/upcoming?...&property=activityGroup.apprFlow.document.draftedAt   # 결재 예정 문서
GET /api/approval/deptfolder/draft/{deptId}?...                                     # 부서 기안 완료함 (개발3팀=245)
GET /api/approval/deptfolder/{reference|official}/{deptId}?...
```

**파라미터 값은 화면 셀렉트에서 확정**(추측 금지):
- `searchtype` — `title`(제목) `drafterName`(기안자) `drafterDeptName`(기안부서) `formName`(결재양식) `docNum`(문서번호) `activityUserName`(결재선)
- `duration` — `all` `1` `6` `12` `period`(직접입력 시 `fromDate`/`toDate` 동반)
- `offset` — 20 / 40 / 60 / 80
- `property` — 정렬 컬럼. 쓸 수 있는 값은 `/api/approval/doclistField/{key}` 의 `sortColumn`에 들어 있다
  (`key` = `user_draft` `user_temp` `user_approval` `user_ref` `appr_wait` `dept_complete`)
- `page` — **0부터**

> 화면 조작 셀렉터: `div.table_search` 안에 `#searchtype` `#keyword` `#fromDate` `#toDate` `#duration`,
> 정렬은 `th span.title_sort`, 페이지는 `a.paginate_button[data-page="N"]`(`#first_page` `#prev_page` …).

#### 통합검색 (상단 검색창 `#search-keyword` + `#btn-search`)
```
GET /api/search/approval?stype=simple&type=approval&keyword=..
    &fromDate=1970-01-01T00:00:00.000+09:00&toDate=2026-10-19T23:59:59.000+09:00&page=0&offset=20
```
- 문서함 검색과 **다른 API**다. 날짜는 ISO+09:00 형식.
- 응답 항목 키: `id` `title` `formName` `drafterName` `draftedAt` `docStatus` `docNum`
- ⚠️ `title`에 검색어가 `<strong class='txt_key'>`로 감싸져 온다 → **태그 제거 필요**.

#### 문서 상세
```
GET /api/approval/document/{id}            # 본문·첨부·결재선·이력 전부
GET /api/approval/document/{id}/comment
GET /api/approval/securitylevel?docId={id}
```
`data` 안에 들어 있는 것:
- `document.variables` — **양식 입력값 전체 맵**. 승인원이라면 `editorForm_6~28`(서명·날짜·업체정보)과
  `{행}_{열}`(품목 표: `1_1`=자재코드, `1_2`=승인번호, `1_3`=내역 …)이 그대로 들어 있다.
  👉 **기존 문서 1건을 읽으면 그 양식의 필드 맵이 그대로 나온다** — 작성 화면을 뒤질 필요 없음.
- `document.docBodyContent` — 본문 HTML(승인원은 6만자 넘음), `attaches[]{id,name,size,download,preview}`
- `docInfo` — `formId` `securityLevelId` `docReferenceReaders` `externalScript` `drafterDeptId`
- `apprFlow.activityGroups[]` — 결재선(그룹별 결재/합의/확인), `actionLogs[]` 처리 이력, `readingHistory[]` 열람 이력
- `actionCheck` — 내가 지금 할 수 있는 동작(결재 대기자인지, 수정 가능한지 등) 60여 개 플래그

#### 양식 트리 — ⚠️ 응답이 `{data:…}` 래핑이 **아니다**
```
GET /api/approval/apprform/tree              # 루트
GET /api/approval/apprform/tree?folderId=61  # 하위
```
jsTree 포맷 **배열**이 그대로 온다: `[{data:{id:"FOLDER_61",title}, state, metadata, attr:{rel:"FOLDER"|"FORM", nodeId, title}}]`
- `attr.rel`로 폴더/양식을 가르고, `attr.nodeId`가 **formId**(양식일 때).
- `(j.data||[])`로 받으면 **0건**이 나온다. 다른 API와 달라서 한 번 걸렸다.
- BFS로 전부 긁으면 폴더 15개 / 양식 **97개**. 카탈로그 → `docs/groupware-forms.md`
- 화면의 "자주 쓰는 양식"은 `/api/approval/side` → `favorites[]`와 같고, DOM에서는 `[data-formid]`.

#### 관리/설정 계열 (번들 추출, 미호출)
`/api/approval/classify/{user,dept}/rule` (문서 자동분류 규칙) · `/api/approval/favorite` (자주 쓰는 양식 등록) ·
`/api/approval/usersetting/{deputy,password,userconfig}` · `/api/approval/userfolder` · `/api/approval/companyfolder/tree` ·
`/api/approval/official/{approve,return,cancel,rerequest,addreceiver}` (공문) · `/api/approval/document/bulkdraft` ·
`/api/approval/manage/document/addreaders` · `/api/approval/auth/docmanage`
→ **쓰기성이라 호출하지 않았다.** 전체 64개 목록은 아래 "번들 추출" 참고.
### 게시판 (전수 조사 + **앱 이식 완료** 2026-10-19)

#### 엔드포인트
| 경로 | 용도 |
|---|---|
| `/api/board/myhome/all?page=0&offset=20&url_type=all` | **내가 보는 모든 게시판 통합 최신글** — 기간 요약에 이걸 쓴다 |
| `/api/board/{boardId}/posts/classic?page&offset&sorts=sortCriteria+desc` | 게시판별 목록 |
| `/api/board/{boardId}/posts/classic/notice?page&sorts=..` | 그 게시판의 공지(상단 고정) |
| `/api/board/{boardId}/post/{postId}/classic` | **본문** (`content`가 HTML) |
| `/api/board/{boardId}/post/{postId}/comment?offset=1000` | 댓글 |
| `/api/board/company/boardsWithIp` | 전사 게시판 목록 (`nodeType: FOLDER`는 글이 없으니 제외) |
| `/api/department/boards` | 부서 게시판 목록 |
| `/api/board/favorite?page&offset` · `/api/boardconfig` · `/api/search/board` | 즐겨찾기 / 설정 / 검색 |

목록 항목 키: `id` `boardId` `boardName` `title` `writer{name,positionName}` `createdAt`
`summary`(본문 발췌) `readCount` `commentsCount` `hasAttach`. 화면 경로는 `/app/board/{boardId}/post/{postId}`.

#### ⚠️⚠️ `boardsWithIp`/`department/boards`의 바깥 `id`는 **트리 노드 id**다 — 진짜 게시판 id가 아니다

두 API 모두 항목이 `{id, board:{id, name, ...}, nodeType, nodeValue, ...}` 모양이고, **바깥 `id`와
`board.id`가 다른 값**이다(실측: "업무관련 확인사항 및 잡담" 바깥 581 / 진짜 829,
"[디스플레이] 일간 뉴스" 바깥 80 / 진짜 130). `공지사항`(10=10)처럼 우연히 같은 것도 있어서
`gw_bridge.boards()`가 바깥 `id`를 돌려주던 버그가 한참 안 걸렸다 — AI가 그 id로
`gw_board_write`를 호출했을 때 403(`__go_checksum__`)으로 막혀서야 드러났다(2026-10-26).
**지금은 `board.id`를 우선 읽는다.** `board_recent(board_id=…)`/`board_post(board_id=…)`도
같은 `boards()`를 쓰므로, 특정 게시판 번호로 조회하는 과거 호출은 전부 조용히 틀린 id를
썼을 수 있다 — "그 게시판 글이 없다"는 답을 봤다면 이 버그였을 가능성을 의심할 것.

#### ⚠️ **기간 필터 파라미터가 없다**
서버에 `from`/`to`가 없다. 최신순 목록을 받아 **코드에서** 잘라야 한다(`gw_bridge.board_recent`).
- `date_from`보다 오래된 글이 나오면 그 자리에서 **페이징 중단**(최신순이므로 뒤는 전부 범위 밖).
- `date_to`는 **중단 조건이 아니라 건너뛰기**다 — 목록이 최신순이라 범위보다 새 글이 **앞에** 온다.
  여기서 멈추면 "지난주"를 물었을 때 **0건**이 된다. (실수하기 쉬운 지점)

#### ⚠️ "지난주"를 롤링 일수로 바꾸지 말 것
`지난주 = days:14`로 처리하면 **이번 주 글이 섞인다.** 달력 주(월~일)로 끊어야 사용자가 생각하는
"지난주"와 같아진다 → `window._gwPeriodRange`(js/32)가 어휘를 **from~to 날짜**로 환산한다.
어휘표는 `window.GW_PERIOD_WORDS`(데이터) — `kind`가 `lastWeek/thisWeek/today/yesterday/lastMonth/thisMonth/days`.
"최근 N일"처럼 숫자가 직접 적히면 어휘표보다 **숫자가 우선**.
실측: 2026-10-19(월) 기준 `지난주` → `2026-10-12 ~ 2026-10-18` 3건, `이번주` → `10-19` 1건, `지난달` → `09-01~09-30` 15건.

#### ⚠️ 사내 공지는 본문이 **이미지뿐**인 경우가 흔하다
슬라이드를 그림으로 붙여 올린다. 실측: 공지 `30459`는 `content`가 `<img>` 8장뿐이라 평문 **0자**.
빈 문자열만 돌려주면 받는 쪽에서 **"조회 실패"와 구분이 안 된다** → `board_post`가 `bodyNote`로
사유(이미지 N장 / 첨부 파일명)를 드러낸다. 파싱 실패를 조용히 기본값으로 삼키지 말 것(CLAUDE.md).

#### 앱 경로 (읽기는 그대로 읽기 전용 — 댓글 라우트는 여전히 **안 만들었다**)
```
GET  /gw/board/recent?from=YYYY-MM-DD&to=YYYY-MM-DD&limit=80[&boardId=N][&days=7]
GET  /gw/board/post?boardId=N&postId=N
GET  /gw/boards
POST /gw/board/write    body: {boardId, body}
POST /gw/board/delete   body: {boardId, postId}
```
AI 문답 명령: `js/04h`의 `gw_board_recent` 블록 — 트리거 어휘는 `GW_CAPABILITIES`(js/32).
**결정론 먼저**: 목록 표는 AI 없이 먼저 렌더하고, AI는 그 목록만 근거로 요약만 맡는다.
AI가 실패해도 목록은 남고 실패 사유를 붙인다. 끝에 원문 링크를 붙인다.

#### 게시판 글 등록/삭제 (쓰기, 2026-10-26) — ⚠️ 제목 칸이 없다

```
POST   /api/board/{boardId}/post/   body: {boardId, postId:"", content, status:"OPEN",
                                            notiMailFlag:false, notiPushFlag:false,
                                            attaches:[], links:[], publicWriter:false}
DELETE /api/board/{boardId}/post/{postId}   (본문 없음)
```
개발3팀 전용 게시판(`업무관련 확인사항 및 잡담`, boardId 829 — **전사 공개가 아닌** 가장 좁은
범위를 일부러 골랐다)에 테스트 글을 올렸다 지우며 CDP Network로 확정했다.
**쓰는 화면의 "이야기 하기" 빠른글 위젯은 `content` 하나만 받는다** — 읽을 때 쓰는 `title`
필드는 서버가 content에서 뽑아낸다(실측: 전체 content가 그대로 title이 됨). `gw_bridge.board_write()`에
title 파라미터를 따로 안 만든 이유가 이거다 — 없는 칸을 있는 척하면 사람이 "제목이 왜 안 들어가지"로
헤매게 된다.
⚠️ **삭제 버튼은 호버해야 나타난다**(`.article:hover` 안 `.tool_bar`가 `width:0`→실제 크기로 바뀜) —
CDP로 조작할 때 좌표를 바로 구하면 `{w:0,h:0}`가 나온다. `Input.dispatchMouseEvent`로 `mouseMoved`만
먼저 보내 hover 상태를 만든 뒤 다시 좌표를 구해야 한다.
AI 문답 쓰기 도구 `gw_board_write`(`js/41`) — **"올리는 즉시 전사/부서 공개"라 다른 쓰기 도구보다
위험도가 높다.** boardId를 사람이 명시하지 않으면 멋대로 전사 게시판에 올리지 않고 반드시 되묻도록
도구 설명에 못박아 뒀다. `gw_board_delete`로 삭제 가능(되돌릴 수 없음을 사람이 알아야 함).

> 🧪 **검증 팁**: 백엔드를 재시작하지 않고 라우트만 확인하려면 `kortek_backend.app.test_client()`를
> 쓴다 — 사용자가 돌리고 있는 5000번 프로세스를 건드리지 않는다(예약 발송·SAP 작업 중일 수 있음).
> 코드만 바꿔 실제 동작까지 보고 싶으면 재시작해야 한다 — 그럴 땐 먼저 PID로 진짜
> `kortek_backend.py`가 맞는지 확인(`Get-CimInstance Win32_Process -Filter "ProcessId=N"`)하고
> 재시작할지 **사람에게 물어본 뒤**(예약 발송·SAP 작업 중일 수 있어서) 진행할 것.
>
> **(2026-10-26) 브라우저로 실제 화면까지 눌러보고 싶으면 Claude in Chrome(실제 크롬)을 쓸 것** —
> 내장 Browser pane(Claude Browser)은 Claude가 직접 띄운 localhost 서버를 못 연다. 그리고
> `kortek_backend.py`의 `ALLOWED_ORIGINS`에 로컬 테스트 서버 포트(`.claude/launch.json`의 8934)가
> 빠져 있어서, Claude in Chrome으로 열어도 CORS로 전부 막혀 "백엔드에 연결할 수 없습니다"로
> 보였다(curl은 되는데 브라우저만 안 됨 — 몇 세션째 "브라우저로 백엔드를 검증하려 하지 말 것"으로
> 적혀 있던 그 증상의 정체). 지금은 `127.0.0.1:8934`/`localhost:8934`를 `ALLOWED_ORIGINS`에
> 추가해서 실제로 AI 문답까지 눌러볼 수 있다.


### 예약(회의실·차량) — 화면 구조 실측 2026-10-19

#### 읽기
```
GET /api/asset/reservation                     자원 목록(= 예약 가능 자산). nodeType FOLDER 제외
GET /api/asset/{assetId}/item/?page=0&offset=100        그 자산의 세부 항목(회의실 각 방 등)
GET /api/asset/{assetId}/items/daily?fromDate=ISO+09:00 그 날짜 예약 현황
GET /api/asset/my/reservation/remnant                   내 예약
```
자원 5개: `81` [COMMON]Video Conference · `10` 1층 리셉션홀 회의실 · `30` 3층 컨퍼런스룸 ·
`31` 3층 레인보우 회의실 · `32` 차량 예약. 모두 `ACTIVE`, 06:00~24:00(81만 00:00~24:00),
`timeInterval: A_HOUR`. `ableDays`는 7자리 비트(81만 `0111111`, 나머지 `1111111`).

#### 쓰기 화면 (그리드 → 팝업)
- 그리드는 `table.time_table_bg`. **30분 단위 셀**을 클릭하면 예약 팝업이 뜬다.
- 날짜 이동은 상단 `<` `>` 버튼. ⚠️ `#matrixDate`에 JS로 값을 넣는 건 **안 먹는다**.
- 팝업 필드: `#startDate` `#startTime` `#endDate` `#endTime` `#allday`(name=`timeType`),
  그리고 **목적(Purpose)·참석자(Attendee)는 id가 없다** → 행 라벨로 역매핑해야 한다.
- 제출은 `footer.btn_layer_wrap` 안의 `a.btn_major_s`(확인) / `a.btn_minor_s`(취소).

#### ⚠️⚠️ 참석자(Attendee)는 **필수**다 — 비우면 조용히 막힌다
비운 채 확인을 누르면 **아무 일도 안 일어난다**: 오류 메시지도, 네트워크 요청도 없다.
"클릭이 안 먹는다"로 오해하기 쉽다(실제로 좌표·`elementFromPoint`·jQuery 핸들러 발화까지
전부 정상인데 요청이 0건이었다). 자동화에서는 **필수 인자로 막을 것.**

#### ⚠️ 팝업 라이브러리의 드래그 플래그 (`popupDragged`)
확인 버튼 핸들러 첫 줄이 이렇다:
```js
function(e){ e.stopPropagation();
  if(popupDragged) return popupDragged=!1, !1;      // ← 드래그 직후 첫 클릭은 통째로 삼킨다
  v.callback && v.callback(popupEl,e), v.autoclose && GP.close(...) }
```
CDP로 그리드를 드래그/클릭한 직후면 이 플래그가 서 있어 **첫 확인 클릭이 무시**된다.
클로저 변수라 `window.popupDragged`로는 못 끈다(= `undefined`). 핸들러가 스스로 false로
되돌리므로 **한 번 더 누르면 통과**한다. 좌표가 맞는데 요청이 0건이면 이걸 의심할 것.

#### 쓰기 API (2026-10-19 캡처 확정)
```
POST /api/asset/{assetId}/item/{itemId}/reserve     Content-Type: application/json
{"assetId":"81","itemId":"127","type":"reserve",
 "startTime":"2026-10-24T06:30:00.000+09:00","endTime":"2026-10-24T07:00:00.000+09:00",
 "useAnonym":false,"user":{"id":"2102"},"allday":false,
 "properties":[{"attributeId":"151","content":"목적"},
               {"attributeId":"152","content":"참석자"}]}

DELETE /api/asset/item/reservation   {"ids":["100452"]}
```
- `itemId`는 자원 안의 **개별 항목**(회의실 각 방/차량 각 대). `/api/asset/{id}/item/`로 찾는다.
- `user.id`는 `/gw/status`의 userId. 시간은 ISO **+09:00**.

##### ⚠️⚠️ `attributeId`는 **자원마다 다르다** — 하드코딩 금지
실측: Video Conference `151/152` · 3층 레인보우 `80/81` · 1층 리셉션홀 `29/110`.
순서는 **[0]=목적, [1]=참석자**로 일정하다.
속성 정의 목록 엔드포인트를 못 찾았다(`/api/asset/share`는 500) →
`gw_bridge.asset_attribute_ids()`가 **그 자원의 기존 예약 1건에서** 읽어 온다.
예약이 하나도 없는 자원은 알 수 없으므로 사람에게 넘긴다.

#### CDP 클릭 주의
`Input.dispatchMouseEvent`에는 `buttons` 비트마스크(press=1, release=0)와 선행 `mouseMoved`를
같이 보낸다. 빠뜨리면 일부 핸들러가 이벤트를 무시한다.

---

## 5. 기안 작성 (전자결재 쓰기)

### ⚠️⚠️ 전자결재 "문서가 없다"는 답은 대개 거짓이다 (2026-10-21)

제보: *"RD3-2610-050 조회해서 똑같은 기안 복사해줘"* → AI가 도구 세 번을 쓰고 "0건, 없음"이라고 답했다.
**실제로는 있는 문서였다** — 제품코드 등록 신청서 [EU > INTRALOT 32" Landscape], 김시윤/개발3팀, 2026-10-19, 완료.
세 가지가 겹쳐서 구조적으로 못 찾게 돼 있었다:

1. **`/gw/approval/search`는 승인원만 본다.** 라우트의 `onlyApprovalForm` 기본값이 `1`이라
   제목에 승인원 표시가 없는 문서는 `search_approval_docs`가 전부 걸러낸다. 게다가 도구(`js/40`)에
   그 파라미터가 **없어서** AI가 끌 수조차 없었고, `desc`엔 "제목·양식명·기안자로 검색"이라고만 적혀 있었다.
2. **`/gw/approval/doclist`의 `box` 기본값 `draft`는 "내가 기안한 것"만 본다.** 이 문서는 남이 올리고
   내가 결재한 것이라 `approve` 함에 있었다. 문서번호로 찾을 땐 그게 누구 문서인지 미리 알 수 없다.
3. **도구 `pick`이 `docs`인데 그 라우트는 `items`를 준다.** 설령 걸렸어도 AI 눈엔 빈 결과였다.

→ 지금은 `box='all'`(네 문서함을 돌아 `docNum`/`id`로 중복 제거, 한 함이 막혀도 `boxErrors`로 알림)과
`onlyApprovalForm=0` 기본이 들어갔다. **"0건"을 "없음"으로 단정하기 전에 문서함과 필터부터 의심할 것** —
`docs/qa-tool-router.md`의 "엉뚱한 searchtype은 조용히 0건"과 같은 종류의 함정이다.

### 📄 기안 복사 (2026-10-21) — 보기 화면과 작성 화면은 **같은 입력칸을 쓴다**

`approval_read(docNum)` → `approval_copy(docNum)`. 문서번호로 찾아 같은 양식에 채워 임시저장한다.

- **문서 보기 화면이 작성 화면과 같은 `editorForm_N`을 렌더한다** — 그래서 값을 넣는 `_DRAFT_JS`의
  "열 머리글 / 행 라벨" 규칙을 **그대로 뒤집어** 읽으면 된다. API 추측 불필요.
- **⚠️ 텍스트 값은 보기 화면에서 `input.value`가 비어 있다** — 셀 글자로 렌더된다. 라벨/값은 클래스로
  갈린다: `subjectColumn`(회색·굵게) = 라벨, `detailColumn` = 값. **이 구분 없이 "옆 칸끼리 짝"으로
  읽으면 머리글끼리 묶여 `과제 구분 = 제품군` 같은 가짜 값이 생긴다**(실제로 그랬다). 세로 격자는
  같은 열 위쪽의 `subjectColumn`을 머리글로 잇는다.
- 체크박스는 보기 화면에도 **진짜 input**이라 `checked`를 그대로 읽는다.
- **⚠️ `_DRAFT_JS`의 체크박스 찾기는 양식마다 다르다** — 값이 id 뒤에 붙는 양식
  (`editorForm_28_정식승인`)만 보던 코드라 안 붙는 양식(`editorForm_9_check`)에선 **0/4**였다.
  지금은 옆 칸·행 라벨로 찾는 폴백이 있다(4/4).
- 새 기안에서 **시스템이 채우는 칸(문서번호·작성일·작성부서·작성자·제목)은 복사하지 않는다** —
  넣으면 원본의 문서번호가 박힌다(`_COPY_SKIP`).
- 양식은 `formName` → `resolve_form()`로 formId/deptId 해석. **(2026-10-26 수정)** 전엔 `approval_forms()`
  (즐겨찾기 9개)만 봐서 "프로젝트코드 등록 신청서"처럼 즐겨찾기에 없는 양식은 기안 복사 마지막
  쓰기확정 단계에서 매번 실패했다(실사고: `RD3-2609-077` 복사 시도). 지금은 즐겨찾기에 없으면
  `approval_form_catalog()`가 `/api/approval/apprform/tree`를 BFS로 긁어(폴더 15개·양식 97개,
  프로세스 내 30분 캐시) 전사 카탈로그에서 찾고, deptId는 `/api/approval/side`의
  `drafterDeptFolders[0]`에서 얻는다(하드코딩 금지 — 팀마다 다르다). 그래도 못 찾으면만 에러.
- 첨부는 **안 가져온다**(사용자 결정) — 건수만 알린다. 결재선은 기본값을 쓰고 원본 결재선을 같이
  돌려줘 다르면 사람이 고친다(실측: 이 양식은 기본 결재선이 원본과 거의 같았다).
- 값이 체크로 표현되는 칸(자재상태·생산지·오리진그룹 등)은 텍스트로 못 넣어 **로그로 실패를 밝힌다** — 삼키지 않는다.

### ⚠️ "~신청서 작성해줘"가 '기안' 낱말이 없어서 SAP 블록으로 샜다 (2026-10-26)

"그룹웨어 접속해서 프로젝트코드 등록 신청서(RD3-2609-077) 작성해줘"가 뒤쪽 SAP 프로젝트 코드
조회 블록(`*RD3*` 패턴)으로 빠졌다. 원인: `js/04h`의 그룹웨어-기안 전체 분기가
`GW_CAPABILITIES['gw_approval_draft'].kw`(js/32, '기안 작성'·'전자결재' 계열 낱말만 있음)로만
게이트돼 있었다 — 결재양식은 전부 **"~신청서"/"~요청서"**로 불리는데 그 낱말이 kw에 없었다.
`js/52 APPROVAL_DOC_TYPES`(양식 이름 자체로 판정하는, 이미 좁고 구체적인 카탈로그)는 분기
**안쪽**에서만 쓰여 게이트를 통과한 뒤에야 참조됐다. 지금은 `_apvDocTypeHit(question)`이
매치하면 그 자체로 게이트를 통과하도록(`_gwDraftFormHit`) 바꿨다 — kw 비어 있어도 양식
이름으로 이미 특정됐으면 충분히 강한 신호다. 검증: 수정 전엔 SAP 조회로 샜고, 수정 후엔
문서번호를 틀/복사 버튼 선택지로 정확히 올렸다(실제 그룹웨어, Claude in Chrome으로 확인).

### ⚠️⚠️ 상신(결재요청)은 하지 않는다
누르는 순간 팀장·합의자들에게 실제로 올라가고 되돌리기 어렵다. 코드는 **'임시저장' 버튼만 찾아 누르고 '결재요청'은 탐색조차 하지 않는다.** 상신은 사람이 내용을 확인하고 직접 누른다.
임시저장 문서는 내 임시문서함에만 남고 남에게 안 보이며 그룹웨어에서 삭제할 수 있다.

### 작성 화면
```
/app/approval/document/new/{deptId}/{formId}
```
**화면을 여는 순간 서버가 문서 ID를 발급**한다(조사하느라 화면만 열어도 빈 문서가 생긴다 — 쌓이면 임시문서함에서 지울 것).

### ⚠️ 입력칸 id를 하드코딩하지 말 것
입력칸은 `editorForm_N`이고 **N은 양식마다 다르다.** 표의 **열 머리글**(Item Code, Model…)과 **행 라벨**(Name, Address…)로 역매핑해서 찾는다.
라벨만 보면 `Date :` 같은 게 섞여 **엉뚱한 칸에 쓴다**(실제로 한 번 잘못 읽었다). 양식 id(`formId`)도 `/api/approval/side`에서 **이름으로 조회**한다.

### 체크박스
id가 `editorForm_28_정식승인`처럼 **값이 뒤에 붙어** 있어서 이름으로 찾을 수 있다.

### 원자재 승인 결과서 — formId **4857** / deptId **245** (개발3팀)
| 칸 | id | 출처 |
|---|---|---|
| 제목 | `subject` | `Customer Approval Sheet[코드]_V01` (사내 관례, 실측 219538) |
| Provider Info Name / Address / Tel | `editorForm_18` / `19` / `20` | SAP ZMM005 또는 승인원 표지 |
| Item Group No | `editorForm_21` | SAP **MATKL**(코드). `WGBEZ60`은 이름이라 다름 |
| Item Code | `editorForm_22` | 자재번호 |
| Model | `editorForm_23` | SAP MAKTX |
| Sub Description | `editorForm_24` | SAP ZTEXT |
| DMS Upload | `editorForm_25_New` / `26_Update` | 이전 문서 유무로 결정 |
| 승인원 분류 | `editorForm_28_정식승인` / `29_가승인` / `30_한도승인` | 기본 **정식승인** |
| 상태전환 | `editorForm_31_H2` / `32_P1` | SAP **MMSTA** |
| Revision History | `editorForm_34`(Date) `35`(Rev.No) `36`(Page) `37`(Summary) | 아래 규칙 |

**서명란**: Provider(협력사)는 `Written by`/`Reviewed by`/`Approved by`, Customer(코텍)는 `Checked by`/`Reviewed by`/`Approved by`.
→ **`Written by`(Provider) vs `Checked by`(Customer)가 고유 앵커**다. 행 라벨이 전부 `Date :`로 보여도 이 둘로 구분할 수 있다. 날짜는 모두 같은 날짜를 쓴다.

### Revision History 규칙
자재코드로 `/gw/approval/search` 검색 →
- **이전 승인원 없음** → Date=`문서날짜 또는 기안 작성일`, Rev.No=`00`, Page=`ALL`, Summary=`최초등록`
- **있음** → **비워두고** 이전 문서 목록을 보여주며 사람이 직접 적게 한다(개정 차수·변경 내용은 사람만 아는 내용 — 지어내면 안 된다)

---

### 🧹 임시저장한 기안을 테스트 후 지우는 법 (2026-10-27 실측)

`gw_approval_tempsave`/`compose`/`copy` 전부 "임시저장함에서 삭제하면 된다"고 안내하지만,
**API 레벨 삭제 도구가 없다** — `DELETE /api/approval/document/{id}`는 405(없는 경로, 추측
금지 교훈 그대로). 지우려면 **문서 자체를 열어서 화면의 삭제 버튼**을 눌러야 한다:

1. `https://gw.kortek.co.kr/app/approval/document/{id}` 로 이동(문서 id는 `approval_doclist`
   결과의 `id` — `docNum`이 아니다. 임시저장 문서는 아직 `docNum`이 비어 있다).
2. 상단 툴바의 **삭제** 버튼을 `click_in_gw`(신뢰된 클릭)로 누른다.
3. "삭제하시겠습니까?" 확인창이 뜨고, **확인** 버튼을 한 번 더 누른다(다이얼로그가 아니라
   페이지 안 모달이라 `Page.handleJavaScriptDialog` 대상이 아니다 — 좌표 클릭으로 닫는다).
4. `approval_doclist(box='tempsave')`로 사라졌는지 확인.

⚠️ `gw_approval_copy`의 **"그대로 복사"(asIs) 모드는 `subject` 를 안 받는다** — 버그가 아니라
설계다. 미리보기 화면(`js/47`)의 모든 칸(제목 포함)이 `<input>`이라 **사람이 직접 고쳐 쓰는 것**
을 전제한다. `subject` 파라미터는 `gw_approval_copy`의 **직접 API 경로**(`/gw/approval/copy`,
QA_WRITE_TOOLS 레지스트리)에만 적용되고, 채팅에서 "RD3-xxx 복사해서 제목 OO로"라고 말하면
**결정론 블록(js/04h `기안그대로복사`)이 먼저 가로채** 그 레지스트리 경로로 가지 않는다 —
문서번호만 넘어가고 제목은 원본 그대로 열린다. 제목을 바꾸려면 미리보기가 뜬 뒤 그 칸을
직접 고쳐야 한다.

### 🐛 (2026-10-27 실사용 제보) `gw_approval_search` 결과에 `docNum`이 안 보이던 버그

실측: "4.3 프로젝트" 참고 문서 중 하나가 `id:199533`로만 떴고, AI가 그 숫자를 `docNum`에
넣어 `gw_approval_read`를 불렀다가 "문서번호 199533 를 어느 문서함에서도 찾지 못했습니다"로
실패했다. 원인은 둘이 겹쳐 있었다:
1. `search_approval_docs`(`gw_bridge.py`)가 `/api/search/approval` 응답에서 `id`/`title`/
   `formName`/`drafterName`/`draftedAt`/`docStatus`만 뽑고 **`docNum`을 안 뽑았다** — 응답에
   실제로는 있는데(8-? 절 "응답 항목 키" 참고) 코드가 빼먹은 것. → 매핑에 `docNum` 추가로 수정.
2. (버그 아님, 설계 그대로) 진행 중/임시저장 문서는 **진짜로 `docNum`이 비어 있다** — 1번을
   고친 뒤 재확인해도 `status:'INPROGRESS'`인 문서는 `docNum:''`로 나온다. 이건 맞는 동작이다.
→ 결과: `docNum`이 비어 있고 `id`만 있는 행은 **아직 문서번호가 없는 문서**라는 뜻이다.
그 숫자는 `gw_approval_read(docId=그 숫자)`로 넣어야 한다 — `docNum`에 넣으면 100% 실패한다.
이 규칙은 `js/40` `gw_approval_read`의 `desc`에도 적어 AI가 스스로 구분하게 했다.

### 🔎 (2026-10-27) 카탈로그에 없는 양식도 "채울 수 있는지"부터 먼저 확인한다

"신뢰성 시험 의뢰서"처럼 `APPROVAL_DOC_TYPES`(9개 등록 양식, `js/52`)에 없는 양식을 요청받으면
전에는 바로 "복사만 가능합니다"로 끝났다. 사람 제보: "최소한 summary, customer spec 쪽만
보면 어느 정도 채울 수 있을 것 같은데, 작성 전에 필요한 정보가 없는지 스캔 한번 해보면
안 되나?" — 맞는 지적이었다. `_resolveOne`(`js/47`)의 메타/스펙/서머리 매칭 로직 자체는
칸 이름과 무관하게 동작할 수 있는데, **칸 매핑(APPROVAL_FIELD_SOURCES)이 없으면 아예 안
불린다** — "그 양식 칸을 모른다"와 "프로젝트에 채울 정보가 없다"가 다른 얘기인데 하나로
뭉뚱그려 답하고 있었다.

→ `window._apvProjectFactScan()`(`js/47`) 신설: 칸 매핑과 무관하게, 지금 열린 프로젝트의
**프로젝트 메타·Summary·Customer SPEC 중 값이 있는 것만** 돌려준다(빈 값은 뺀다. 이메일 칸
같은 연락처 노이즈도 뺀다). 읽기 전용 — 아무 칸에도 자동으로 안 넣는다(추측 금지 원칙 유지).
- `gw_approval_forms`(`js/40`)가 요청한 `form`이 카탈로그에 없으면 응답에
  `지금프로젝트에있는정보`로 이 스캔 결과를 같이 돌려준다 — "복사만 가능" 안내와 **동시에**
  보여준다.
- 단독 도구 `project_fact_scan`(`js/40`)도 등록 — "이 프로젝트에 뭐 있어?"류 질문이나, 기안
  작성 전 사전 확인에 바로 쓸 수 있다.
- ⚠️ 실측(이 프로젝트, LNW Shuffler 4.3): `briefSpec`이 제품구분자 1개·1행뿐이고 그 행도
  비어 있었다 — 이 프로젝트는 Customer SPEC 자체를 입력한 적이 없다. 스캔이 바로 이 사실을
  드러낸다(예전엔 기안을 끝까지 열어봐야만 알 수 있었다).
- ⚠️ 칸 매핑을 새로 추가할 때(`APPROVAL_FIELD_SOURCES`)도 이 스캔으로 먼저 "이 프로젝트에
  그 라벨에 해당하는 값이 있는지" 확인하고 label 별칭을 적으면 헛손질을 줄일 수 있다.

### 🐛 (2026-10-28 실사용 제보) 기안 복사/작성 **쓰기** 도구는 docId를 몰랐다

읽기 도구(`gw_approval_read`)는 10-27에 `docId` 폴백을 넣었는데, **쓰기 도구는 안 고쳤다** —
`gw_approval_compose`/`gw_approval_copy`(`js/41`)의 파라미터가 `docNum`(`req:true`) 하나뿐이라
AI가 docNum 없는 검색 결과를 복사하려면 id 숫자를 docNum 자리에 밀어 넣을 수밖에 없었다.
실사용 재현: "8번 문서 복사해줘"(검색 결과 id:217788만 보임) → 초안엔 `docNum: 217788`로
찍힘 → "쓰기확정" 순간 "문서번호 217788 를 어느 문서함에서도 찾지 못했습니다"로 실패
(`json/40`의 `gw_approval_read`와 **똑같은 증상**, 쓰기 쪽에서 재발한 것).

→ `docId` 파라미터를 `gw_approval_compose`/`gw_approval_copy`(`js/41`)에도 추가(`docNum`의
`req:true`는 제거 — 이제 둘 중 하나만 있으면 된다), `apvComposeFrom(docNum, opts)`(`js/47`)가
`opts.docId`를 받아 `/gw/approval/read`·`/gw/approval/copy` 둘 다 **docNum이 없으면 docId로**
쏘도록 전체 경로(`_apvPending`·`_apvApply`·미리보기 제목)를 관통시켰다. 실측(문서 220640,
`docNum:''`·`status:INPROGRESS`): `docId`만으로 미리보기가 정상적으로 열렸다(제목에
"참고 id:220640"로 표시) — 되돌아가는 칸이 1개뿐인 건 버그가 아니라 그 문서 자체에 작성일/
작성자/작성부서/제목 말고 입력된 칸이 없었기 때문(`SKIP` 목록과 일치).

⚠️ **이 사고의 진짜 원인은 둘이 겹쳐 있었다** — 테스트 당시엔 10-27에 고친
`search_approval_docs`의 `docNum` 매핑도 **아직 백엔드가 재시작 전이라 반영 안 된 상태**였다
(재현 당시 검색 결과가 `id`만 주고 `docNum`을 안 줬다 — 지금은 같은 문서(217788)를 검색하면
`docNum: "M3T-2609-016"`이 정상적으로 나온다, 실측 확인). **`.py`/`.js` 데이터 레이어 수정은
백엔드 재시작(또는 `/self-update`) 전까지는 살아있는 서버에 반영되지 않는다** — 테스트
결과가 "이미 고친 버그가 재발한 것처럼" 보이면 백엔드가 최신인지부터 확인할 것.

### 🧭 (2026-10-28) 사람 제안 — "자유 문장으로 문서번호 부르기" 자체가 약점이다

검색 결과를 번호 매긴 목록으로 보여주고 사람이 "8번 문서 복사해줘"처럼 **말로 가리키면**,
AI가 그 번호를 다시 실제 문서 식별자로 변환하는 단계에서 매번 사고가 난다(이 세션에서만
id/docNum 혼동, "217788 문서 복사해줘"가 SAP 자재 문서 조회로 오라우팅된 사례까지 나왔다 —
"217788"이 SAP 자재번호 형식과도 겹쳐서 생긴 혼선). 사람 제안: SAP 조회처럼 **표로 보여주고
행을 클릭하면 그 행의 진짜 식별자를 실은 명령 칩(버튼)이 뜨는 방식**을 써보면 어떤가 —
타당한 방향이다. 행 클릭이 식별자를 프로그램적으로 넘기므로 자유 문장에서 번호를 다시
추출/추측하는 단계 자체가 없어진다. 다만 AI 문답 창은 지금 순수 텍스트 스트림이라, 결과
안에 클릭 가능한 칩을 심으려면 메시지 렌더러(`js/04h`)에 "행+버튼" 블록 타입을 추가하는
작업이 필요하다(SAP 쪽 `renderMatRows`가 비슷한 걸 이미 하므로 패턴은 있다) — 범위가 있는
UI 작업이라 사람 합의 후 별도로 설계할 것.

### 🔗 (2026-10-28 구현) 목록 결과 행 클릭 칩 — 전자결재·게시판

위 제안을 받아 구현했다. `_sapSelectMaterial`/`renderMatRows`(js/04g·js/33)와 **같은 패턴**
(표로 보여주고 행 클릭 → `_ganttQaShowConfirmButtons`로 칩 메뉴) — 새 UI 패턴을 만들지 않고
기존 공용 경로를 그대로 재사용했다.

- **데이터**(`js/40` `QA_ROW_CHIP_KINDS`/`QA_ROW_CHIPS`): 어떤 도구 결과를 어떤 컬럼으로
  표에 그리고, 행마다 어떤 칩을 보여줄지. 새 모듈을 추가하려면 여기 한 줄(+kind 하나)이면
  된다 — if 블록을 더 늘리지 않는다.
- **렌더링**(`js/04h` `_qaBuildRowChipTable`/`_qaRowChipClick`): 도구 루프가 답변을 만든
  직후, `_toolRes.calls`에 `QA_ROW_CHIPS`로 등록된
  도구가 있으면 그 원본 `rows`로 표를 그려 **별도 말풍선**으로 덧붙인다. AI의 번호 매긴
  설명은 그대로 두고(이중 변환 없음), 표는 추가로만 붙는다.
- **칩 실행**(`js/04h` `sendGanttQaMessage`의 `__gwApprovalRead__`/`__gwApprovalCopy__`/
  `__gwApprovalCompose__`/`__gwBoardRead__`): 행의 **진짜 식별자**(`n:docNum` 또는
  `i:docId`, `boardId:postId`)를 그대로 실어 보내고, AI 텍스트 해석을 **아예 거치지 않고**
  직접 처리한다 — 읽기는 백엔드를 바로 불러 결과를 포맷해 보여주고, 복사/기안작성은 기존
  `window.apvComposeFrom`(사람 확인 미리보기)을 그대로 연다. "8번 문서" 같은 자유 문장
  재해석 단계 자체가 없다.
- **실측 검증**: 표 렌더링(docNum 있는/없는 행 둘 다 표시 정확), 행 클릭→칩 메뉴, 칩 클릭
  시 `apvComposeFrom` 호출 인자(`docNum`/`docId`/`asIs`) 정확함, 게시판 "본문 보기"는
  실제 공지 전문까지 end-to-end로 확인. 전자결재 "내용 보기" 1회는 같은 그룹웨어 탭을
  연달아 여러 테스트에 써서(틈 없이 compose 미리보기 직후 재조회) 응답이 비어 온 적이
  있었다 — 코드 결함이 아니라 **전용 크롬 탭 하나를 짧은 간격으로 여러 번 돌려쓴** 테스트
  방식 자체의 경합으로 보인다(재시도 자체는 성공, 디스패치 인자도 매번 정확했다).
- ⚠️ **메일·인사관리는 일부러 안 넣었다** — 메일은 목록의 `preview`만 있고 "단건 상세 읽기"
  도구가 아직 없어 칩으로 할 다음 동작이 없다. 인사관리는 결과가 행 목록이 아니라
  메뉴/화면 텍스트라 "표+행클릭" 모양 자체가 안 맞는다. 두 모듈에 단건 상세 도구가 생기면
  `QA_ROW_CHIPS`에 한 줄 추가로 확장 가능.
- ⚠️ **결정론 블록이 먼저 가로채는 질문에는 안 붙는다** — 이 칩 표는 js/40 **도구 루프를
  탄 응답에만** 붙는다. 같은 조회라도 js/04h의 기존 결정론 블록이 먼저 처리하면(결정론
  우선 원칙) 그 응답엔 표가 안 붙는다 — 버그가 아니라 설계 그대로다.

#### 🐛 (2026-10-29 실사용 제보) 그 칩 표가 **한 번도 안 그려지고 있었다**

붙여 놓고도 화면엔 평문 목록만 나왔다. 원인: 도구 루프가 돌려주는 `calls` 는 **푸터용
요약만** 담는다 —
```js
calls.push({ id, args, ok, count, message });   // ← rows 가 없다
```
그런데 표를 그리는 쪽(js/04h)은 `c.rows` 를 보고 있었으니 조건이 영원히 거짓이었다.
전체 결과는 `steps` 에만 남고 밖으로 안 나갔다.
→ `QA_ROW_CHIPS` 에 **등록된 도구일 때만** `rows` 를 `calls` 에 같이 싣는다(전부 실으면
메일 80건처럼 큰 결과까지 들고 다닌다). 부착부는 `window._qaAttachRowChips(calls)` 로
빼서 혼자서도 검증할 수 있게 했다.

⚠️ **검증 교훈** — 처음엔 `_qaBuildRowChipTable()` 을 직접 불러 "표가 그려진다"만 확인하고
끝냈다. 정작 깨져 있던 건 **루프 → calls → 부착부** 연결이라 그 테스트로는 안 잡혔다.
AI 키가 없어 루프를 못 돌린 게 이유였는데, `callAiBackend`/`getActiveAiKey`/
`_extractGanttQaAiText` **셋만 스텁하면 키 없이도 루프 전체가 진짜로 돈다**(도구 실행·
calls 조립·부착·렌더가 전부 실제 코드). 이 방식으로 재현·확인했다:
`trace: AI(toolstep)×2 → ATTACH(calls=1, withRows=1)` → 표 20행.
⚠️ 스텁은 **호출 순서가 아니라 프롬프트 내용으로** 분기할 것 — 순서로 짰더니 다른 경로가
첫 호출을 먹어 "표가 안 붙는다"는 **가짜 실패**가 났다(도구 스텝 프롬프트 지문은 `[[NO_TOOL]]`).

---

## 6. SAP 연계 — 승인원에 필요한 값

### 공급업체: ZMM006 → LIFNR → ZMM005
⚠️ MM03 구매탭의 `MARA-ZLIFNR`은 **비어 있는 자재가 많다**(실측 133015). 그럴 때 포기하지 말고 **ZMM006(구매 정보 레코드)** 에서 LIFNR을 얻는다.
```
자재 133015 → ZMM006 → LIFNR 100096 / NAME1 정림전자(주) / VERKF 홍성훈 / TELF1 010-8880-1315
             → ZMM005(LIFNR) → ORT01+STRAS 주소 / TEL_NUMBER 02-2686-3553 / SMTP_ADDR
```
`fetch_vendor_info_by_material`이 ZLIFNR이 비면 자동 폴백하고, 응답에 `lifnrSource: 'ZMM006'`을 남긴다(어느 경로로 얻었는지 드러나게).

### ZMM009 조회 컬럼 (`_ZMM009_PATTERN_COLS`)
승인원용으로 `MATKL`(Item Group No)과 `WGBEZ60`(그룹명)을 추가해 뒀다. ⚠️ ZMM009 **119개 컬럼에 통화 컬럼은 없다** — 표준가격은 KRW 고정.

### ⚠️ 제조사 ≠ 공급업체
`MFRPN`(제조사, 예: `AUO`)과 Provider Info의 공급업체(예: `정림전자(주)`)는 **전혀 다른 값**이다. 제조사를 Provider Name에 넣으면 **틀린 문서**가 된다.

### 표기 차이 (미해결)
같은 업체인데 SAP 마스터와 사람이 쓰던 표기가 다르다:
| | 기존 문서 | SAP |
|---|---|---|
| 상호 | 정림전자**㈜** | 정림전자**(주)** |
| 주소 | 서울 구로구 경인로 **53길 15, …A동 308호** | 서울**특별시** 구로구 경인로53길 15 …**A-308** |
| 전화 | `02)2686 - 3553` | `02-2686-3553` |

---

## 7. 협력사 승인원 표지(docx) 파싱

협력사에 표지를 보내면 빈칸을 채워 돌려준다. **SAP에 공급업체가 없을 때의 폴백**이다.

- `parse_approval_cover()` — docx XML에서 문단을 순서대로 뽑아 **라벨 바로 다음 줄을 값**으로 읽는다(표가 라벨칸/값칸으로 나뉘어 문단 순서가 유지됨).
- ⚠️ `python-docx`의 `paragraphs`/`tables`만 보면 **표 안 텍스트를 놓친다** → `word/document.xml`을 직접 훑을 것.
- 라벨은 **별칭 목록(`_COVER_LABELS`, 데이터)** — 표지 양식이 조금 달라도 잡히고, 못 찾은 칸은 **추측하지 않고 비워 둔다**.
- 얻는 값: `Item Group No` `Item Code` `Model` `Sub Description` `Name` `Address` `Tel` + `_kind`(New/Update) `_rev`
- SAP과 겹치는 칸은 **교차검증** — 값이 다르면 미리보기에 경고로 드러낸다.

### ⚠️ 첨부 분기 충돌
AI 문답에서 **첨부가 있으면 무조건 구매오더로 보내던 분기**가 이 표지까지 가로채 기안 명령이 아예 실행되지 않았다(PO 경로는 PDF 전용이라 조용히 멈춤). 기안 요청 + docx 첨부면 그 분기가 양보하도록 가드가 있다(`_gwCoverFlow`).

---

## 7-1. Works — 사내 저작도구 미니앱 (읽기 전용, 2026-10-26)

전자결재와는 다른 **자체 양식 빌더**다. "IT 렌트"·"리조트 예약"·"법인카드 한도 증액 신청"·
"출입카드 권한신청" 등 20여 개 미니앱이 사이드바 `Works`에 있는데, **전부 사람이 만든 것이라
앱마다 입력 칸 구성이 완전히 다르다.** 그런데도 엔드포인트 모양은 하나다(제너릭 폼 엔진):

```
GET /api/works/applets                              # 내 앱 목록(id, name, desc)
GET /api/works/applets/{appletId}/fields?p=true      # 그 앱의 칸 정의
GET /api/works/applets/{appletId}/docs?q=&page=0&offset=N&property=create_date&direction=desc&ac=true
                                                      # 등록 목록
GET /api/works/applets/{appletId}/stats?...          # 차트용 집계(미사용)
```

`/fields` 응답: `[{cid:"_rc5t2hl08", label:"유형", fieldType:"select", options:[{value,displayText},...]}, ...]`
— **칸 이름이 사람이 읽을 수 있는 `label`이 아니라 `cid`(예: `_rc5t2hl08`)로 저장된다.** `/docs`의
`data[].values`는 `{cid: 값}` 모양이라, `/fields`로 받은 `cid→label` 매핑 없이는 뭐가 뭔지 알 수 없다
— **매번 다시 받는다**(`_works_fields`가 프로세스 내에만 캐시, CLAUDE.md "하드코딩 지양" 그대로).

값 모양도 칸 타입마다 다르다(실측, appletId=30 "IT 문의/요청" 기준):
- `select` — 숫자 코드(`value`)로 온다 → `/fields`의 `options[].displayText`로 되짚어야 글자가 나온다.
- `org`/`org_dept`(담당자·부서 선택) — 객체 **배열**로 온다 → `fullName`/`name`만 뽑는다.
- `text`/`textarea` — 그냥 문자열.
- `creator`/`updater` — 최상위 고정 칸, 객체 하나(배열 아님).

`gw_bridge.works_apps()`/`works_list(appletId, limit, keyword)`가 이걸 전부 감싼다 — **20개 앱에
코드를 따로 안 짜고 한 함수로 다 돈다.** AI 문답 읽기 도구 `gw_works_apps`/`gw_works_list`(js/40).

⚠️ **쓰기(새 글 등록)는 아직 안 만들었다.** 다른 그룹웨어 기능(캘린더·메일·게시판)은 "엔드포인트
하나만 확정하면 끝"이었지만, Works는 **앱마다 필수 칸·입력 검증 규칙이 다르다** — 하나 확정해도
나머지 19개엔 안 맞는다. 실제로 특정 앱(예: "IT 렌트")에 쓰기가 필요해지면 **그 앱 하나**를
gw_capture_write.py로 테스트해서 확정할 것 — 20개를 미리 다 만들지 않는다.

---

## 7-2. 보고 (주간업무보고 등, 읽기 전용, 2026-10-26)

**제목 칸이 따로 없다.** 목록 화면에 보이는 "연구소 주간업무보고"는 **보고 시리즈(폴더)
이름**이고, 거기에 **회차 번호**(`series.series`)를 붙인 게 사람이 보는 제목이다
(`gw_bridge.report_list`/`report_detail`이 `"{folder.name} {series.series}회"`로 합성).

```
GET /api/report/department                           # 부서별 보고 시리즈(폴더) 목록 → folderId
GET /api/report/done?offset=&page=0&property=submittedAt&direction=desc
                                                       # 전사 최신 제출 보고 목록
GET /api/report/{id}                                  # 보고 1건 본문(content, HTML)
```

⚠️ `done` 목록에 **폴더 필터 파라미터가 없다** — `board_recent`와 같은 사정으로, 전체
최신순을 받아 Python에서 `folder.id`로 걸러낸다(`folder_id`를 주면 `limit`의 최대 10배까지
더 넉넉히 받는다).

`gw_bridge.report_folders()`(시리즈 목록) / `report_list(folder_id, limit)`(최근 제출 목록,
folder_id로 거를 수 있음) / `report_detail(report_id)`(본문, `_html_to_text`로 평문화)가
이걸 감싼다. AI 문답 읽기 도구: `gw_report_folders`/`gw_report_list`/`gw_report_detail`(js/40).

쓰기(제출/반려 등)는 아직 안 만들었다 — 필요해지면 그때 gw_capture_write.py로 확정.

---

## 7-3. ToDO+ (칸반 보드, 읽기 전용, 2026-10-26)

사이드바 `ToDO+`(href=`/app/todo`)는 Works와 달리 **칸반(Trello류)** 이다. Works는 칸 이름이
`cid`(예: `_rc5t2hl08`)로 오지만, ToDO+는 카드의 `todoCategoryId`가 그 보드의 **칸반 컬럼**
(예: "LNW Cosmic_18.5\" iDeck") id를 가리킨다 — 보드마다 컬럼 구성이 완전히 다르다.

```
GET  /api/todo/my                     내 보드 목록(이 계정은 1개뿐: "LNW Project", id 726)
GET  /api/todo/{boardId}              보드 상세 — categories(칸)·labels·members
POST /api/todo/{boardId}/item/list    body {} — ⚠️ 페이징 없이 전체 카드를 한 번에 준다
```

⚠️ **`item/list`는 limit/offset을 안 받는다** — 실측(boardId 726)에서 카드 155개가
`page.offset:0`에도 전부 왔다. `gw_bridge.todo_items`가 최신 수정순으로 정렬해 Python에서
자른다(board_recent/works_list와 같은 사정).

카드 필드: `title`·`content`(설명)·`dueDate`·`members`(배열, `fullName`)·`labels`·`attaches`·
`checklists`. `gw_bridge.todo_boards()`/`_todo_categories(boardId)`(컬럼 id→이름, 캐시)/
`todo_items(boardId, keyword, limit)`가 이걸 감싼다. AI 문답 읽기 도구: `gw_todo_boards`/
`gw_todo_items`(js/40).

💡 이 작업으로 `rowsToText`(js/40)의 고정 키 목록에 `dueDate`·`category`·`dept`·`reporter`·
`members`를 추가했다 — **report·todo뿐 아니라 그 키를 쓰는 다른 모듈 출력도 같이 좋아졌다**
(예: 보고 목록에 보고자·부서가 비로소 보인다).

쓰기(카드 생성/이동)는 아직 안 만들었다 — 필요해지면 그때 gw_capture_write.py로 확정.

---

## 8. AI 문답 연동

### 8-0. 문서 종류(양식) 카탈로그 — `js/52-approval-doctypes.js` (2026-10-22)

**왜**: `GW_CAPABILITIES`의 `kw`에 `기안 작성`·`전자결재` 같은 **일반적인 말**이 있어서, 어떤 기안
요청이든 양식 하나(`원자재 승인 결과서`)로 샜다(실사고: `502573 제품코드 등록기안` → 승인원 문서
220176). `strongKw`로 급한 불은 껐지만, 그러면 **나머지 양식은 전부 되묻기**로 떨어져 사람이 매번
참고 문서번호를 손으로 집어줘야 했다(`RD3-2610-046 문서 참고하고…`, `RD3-2610-036 해봅시다`).

**데이터**: `APPROVAL_DOC_TYPES`(js/52) — 양식 이름 · 부르는 말(`kw`/`notKw`) · **실측 칸 이름** ·
필요한 것 · 근거 문서번호(`sampled`). 최근 결재문서 50건의 양식 분포를 세고(**25종**, 코드등록
계열 4종이 22건 = 44%), 양식마다 문서 1건을 `/gw/approval/read`로 실제로 열어 칸 이름을 받아 적었다.

| 양식 | 근거 문서 | 칸 |
|---|---|---|
| 프로젝트코드 등록 신청서 | RD3-2609-077 | 15 |
| 원자재/반제품 코드등록신청서 | RD3-2609-050 | 14 |
| 회로 원자재/PBA 코드 등록 신청서 | RD3-2609-074 | 15 |
| DMS 등록 신청서 | RD3-2610-022 | 6 |
| 개발품 자재상태 전환 요청서 | RD3-2609-084 | 10 |
| E.C.O | RD3-2608-010 | 14 (한·베트남 2개 국어 라벨) |
| 원자재 승인 결과서 | RD3-2610-046 | 12 |
| Artwork&PCB 제작발주 의뢰서 | RD3-2609-075 | **0 — 못 읽음** |

**흐름**: 04h 되묻기 **직전**에 `_apvDocTypeHit(question)`로 양식을 판정 → 맞으면
`apvComposeByForm(form)`이 그 양식의 **최근 문서를 결재함에서 찾아** 틀로 쓴다 → js/47 미리보기 →
사람이 [이대로 임시저장]. 판정이 안 되면 되묻되, **양식 목록을 보여준다**(사람이 이름을 기억해낼
필요 없게).

#### ⚠️ 여기서 꼭 지킬 것
- **양식 이름끼리 부분문자열이다.** `제품코드등록신청서` ⊂ `원자재/반제품코드등록신청서` — "포함되면
  같은 양식"으로 보면 제품코드 요청이 원자재 문서를 틀로 집는다(**실측으로 잡음**). 판정은
  `_bestTypeFor`: **정확히 같은 이름 최우선**, 포함은 가장 긴 쪽만.
- **틀로 쓸 문서번호를 하드코딩하지 말 것** — `_apvLatestDocOf()`가 런타임에 `box=all`로 찾는다.
  문서는 매주 쌓이므로 박아두면 그 순간부터 과거를 가리킨다.
- **칸을 추측으로 적지 말 것.** 추측하면 미리보기에서 전부 '원본 기안'으로 떨어지고, 사람은 매핑이
  있는 줄 알고 그냥 넘긴다. 못 읽은 건 `fields: null`(= 모른다), 읽었는데 0개면 `[]` — **다른 뜻이다.**
- 칸 이름의 **공백도 그대로**. `자재 코드`(코드등록 계열) ≠ `자재코드`(제품코드 등록 신청서).
- 여기 없는 양식도 많다(사내 97개) — 전체 색인은 `docs/groupware-forms.md`. 목록에 없다는 건
  "칸까지 못 채운다"는 뜻이지 "그런 양식이 없다"는 뜻이 **아니다**.

**AI 조회 도구**: `gw_approval_forms`(js/40, 읽기 전용). 백엔드를 안 거치는 **로컬 도구**다
(`local: '_apvDocTypeTool'`) — 앱이 이미 들고 있는 카탈로그라 그룹웨어 로그인도 필요 없다.

- 트리거 어휘는 **`GW_CAPABILITIES`(js/32) 카탈로그 + `_gwCapKwHit()`** — 코드 정규식 금지.
- ⚠️ **"승인원"은 SAP 승인원 **표지**와 그룹웨어 전자결재 **기안**이 공유하는 단어다.** 구분 신호:
  - `기안 · 결재 · 상신 · 전자결재` → 🏢 그룹웨어
  - `표지` → 📋 SAP
  - **둘 다 없으면 추측하지 말고 되묻는다**(버튼 2개). 실사용에서 `102202 승인원 작성해줘`가 SAP 표지로 샜다.
- 기안 블록은 **SAP 승인원표지/문서열람 블록보다 앞**에 둔다(구체적 의도 우선).
- 로컬 명령 블록은 `return` 전에 `_ganttQaRecordQuestionFreq(question)` 호출 필수.

### 8-0-1. ⚠️ 본문이 **입력칸이 아니라 iframe 안의 표**인 양식이 있다 (2026-10-29 실측)

"그대로 복사"를 눌렀더니 미리보기에 **제목 한 칸만**(`원본과 달라지는 칸 0개 / 전체 1개`) 나왔다.
220640(기안서 / [시제품 제작의뢰서]…)을 DOM 으로 떠 보니 원인이 둘이었다.

1. 이 문서엔 **`editorForm_*` 입력칸이 하나도 없다.** 8-0 절이 전제한 "보기 화면이 작성 화면과
   같은 입력칸을 렌더한다"가 **양식에 따라 성립하지 않는다**(그 관찰은 승인원 계열에서 한 것).
   그래서 `_READ_JS` 는 `editorForm_*` 을 60×300ms, 즉 **18초를 통째로 기다렸다가** 결국
   머리 정보(`table.detailSection`)만 읽고 끝났다. 본문은 처음부터 보이지도 않았다.
2. 본문은 같은 문서가 아니라 **`<iframe src="…/contentViewer">` 안**에 있다. 동일 출처라
   `contentDocument` 로 그냥 읽힌다. 그 안의 표는 **클래스가 없어서**(`subjectColumn` /
   `detailColumn` 이 아님) 8-0 의 라벨/값 구분 규칙도 안 먹는다.

**고친 방법** — `editorForm_*` 과 **본문 iframe 중 먼저 오는 쪽**을 기다리고(18초 낭비 제거),
본문 표는 **칸 배경색**으로 라벨/값을 가른다(라벨=칠해진 칸, 값=투명·흰색). 클래스가 없을 뿐
"라벨은 칠하고 값은 안 칠한다"는 규칙은 같아서, 글자를 짐작하지 않고 그대로 뒤집어 읽을 수 있다.
- 전부 칠해진 줄 = **열 머리글 줄**로 보고, 다음 줄부터는 `행 라벨 + 열 이름` 으로 키를 만든다
  (`LCM(Panel) 부품 명` = `MV270QUM-N50`). 한 칸짜리 줄(`# 주요자재`)은 구역 머리글이라 거기서 끊는다.
- 못 가르는 칸은 **짐작하지 않는다** — `bodyRows`(표 그대로)와 `body`(줄글)에 원문을 남긴다.
  거짓 값 하나가 결재선을 타는 것보다 "원문 보여주기"가 낫다.
- `approval_read` 반환에 `body` / `bodyFields` / `bodyRows` 가 추가됐다. 기존 `fields` 는 **안 건드렸다**
  — 구조화 양식(RD3-2610-086, 22칸) 회귀 없음을 실측 확인.

**⚠️ `bodyFields` 를 `fields` 에 합치지 말 것.** `fields` 는 "새 기안의 **입력칸에 채워 넣을** 값"이라는
뜻이다. 본문이 자유 서식인 양식은 채워 넣을 칸 자체가 없으므로, 합치면 미리보기가 **채우지도 못할
칸을 채운다고 약속**한다. 대신 못 채운다는 사실과 원본 본문을 **미리보기에 같이 보여준다**
(js/47 `_apvRender` 경고 + `<pre>`, `approval_copy` 의 `notes`).

**남은 것** — 자유 서식 본문을 새 기안에 **써 넣는** 경로는 아직 없다(작성 화면의 에디터 구조 미조사).
지금은 읽어서 보여주기까지다.

### 8-0-2. 목록 표(행 클릭 칩) — 문서번호 칸과 열 너비 (2026-10-29)

- **문서번호는 결재가 끝나야 채번된다.** 진행중/임시저장 문서는 그룹웨어 화면의 문서번호 칸도
  비어 있다. 예전엔 비었을 때 `id:220640` 을 대신 찍었는데, 그 숫자를 문서번호로 착각해 조회가
  샜다(이 세션에서 실제로 났다). 이제 **`—` 로 두고 내부 id 는 툴팁**으로만 알린다. 행 클릭
  명령은 그대로 `i:<id>` 를 쓰므로 동작엔 영향이 없다.
- 열 너비는 `QA_ROW_CHIP_KINDS[].cols[].w`(데이터). **`w` 를 안 적은 열이 남는 폭을 가져간다** —
  제목처럼 길이를 모르는 열만 비워 둔다.
- ⚠️ 너비를 주려면 **`table-layout:fixed` + `box-sizing:border-box`** 가 같이 있어야 한다.
  fixed 가 없으면 브라우저가 내용에 맞춰 열을 다시 벌려 nowrap 글자가 옆 칸을 덮고,
  border-box 가 없으면 선언한 폭에 좌우 패딩이 **더해져** 표가 컨테이너를 넘친다(실측에서 둘 다 났다).

### 8-0-3. 자유 서식 본문을 **쓰는** 경로 — DEXT5 에디터 (2026-10-29 조사, 실측)

8-0-1 의 "남은 것"(자유 서식 본문을 새 기안에 써 넣기)을 조사한 결과. **쓸 수 있다.**

**작성 화면 구조** (`기안서`, formId=5138 deptId=245, `/app/approval/document/new/245/5138`)

| 확인한 것 | 값 |
|---|---|
| `editorForm_*` 개수 | **1개 — `editorForm_5`** (보기 화면엔 0개였다) |
| 그 칸의 정체 | `<iframe id="dext_frame_editorForm_5" src=".../dext5editor/pages/editor_release.html?ver=3.5.…">` |
| 에디터 | **DEXT5 3.5** — 전역 `window.DEXT5`, `Dext5editor`, `G_CURREDITOR` |
| 쓰기 API | `DEXT5.setBodyValue(html, 'editorForm_5')` (실제 시그니처 `(html, editorName, …)`) |
| 읽기 API | `DEXT5.getBodyValue('editorForm_5')` · 편집기 객체는 `DEXT5.getEditorByName(name)` |
| 새 기안의 초기 본문 | 빈 문단 하나(126자) |

즉 **8-0 의 "열 머리글/행 라벨로 역매핑" 방식이 통하지 않는 게 당연하다** — 이 양식의 본문은
입력칸들의 모음이 아니라 **에디터 하나**다. 채울 "칸"이 없으니 `fields` 로는 영원히 0개다.

**실측 검증(저장 안 함)** — 작성 화면에서 `setBodyValue` 로 표 HTML을 넣어 보고 되읽은 뒤
원래 값으로 되돌렸다: 본문 126자 → 280자, `<table>` 포함 확인, 복구 후 126자 일치.
`window.onbeforeunload` 는 등록돼 있지 않아 **작성 화면을 떠날 때 확인창이 안 뜬다**(실측).

**구현됨 (2026-10-29)**
1. `approval_read(..., with_html=True)` → `bodyHtml`(contentViewer DOM 의 `body.innerHTML`).
   ⚠️ 220640 기준 **43,930자** — 기본은 안 준다. 라우트는 `/gw/approval/read?withHtml=1`.
2. `approval_draft(..., body_html=...)` → `_DRAFT_JS` 4-b 단계가 `dext_frame_<id>` 가 붙어 있는
   `editorForm_*` 를 찾아 `DEXT5.setBodyValue` 로 넣고, **되읽어 확인**해 `log` 에 남긴다
   (`{field:'본문', id:'editorForm_5', len, ok}`). id 하드코딩 없음 — 양식마다 N 이 다르다.
3. `approval_copy(..., copy_body=True)` 가 둘을 잇는다(`/gw/approval/copy` 의 `copyBody`).
   본문이 들어갔는지/왜 못 들어갔는지는 **notes 로 항상 밝힌다** — 본문이 빈 기안이 제일 나쁘다.
4. 미리보기(js/47)는 "원본 그대로 들어갑니다" + 들어갈 내용 전부를 보여준다. 상신은 여전히 안 한다.

실측(dry_run, 저장 안 함): 220640 → 기안서(formId 5138) 작성 화면, 본문 43,930자 주입 →
에디터 44,043자·표 1개·"시제품 제작의뢰서 프로젝트 코드 G26LWTN …" 확인.

### ⚠️ 함정 두 개 (둘 다 실측으로 걸렸다)

**(1) 양식 이름은 화면에 없다 — 문서 API 로 받는다.**
문서번호가 없는 문서(진행중/임시저장)는 문서함을 docNum 으로 못 찾아 `meta` 가 비고, 그러면
"원본의 양식 이름을 알 수 없어" 복사가 **통째로 막힌다**. 사용자가 행 클릭으로 고른 문서가 딱
이 경우였다. 보기 화면 어디에도 양식 이름이 없다(head·docInfo 실측). 제목으로 문서함을 찾는
폴백도 **0건**이었다(제목에 `[`·`"`·`>` 가 섞여 있다). → CDP Network 로 관찰해 확정한
**`GET /api/approval/document/{id}`** 를 쓴다. `data.document` 에 `formName`·`docNum`·`title`·
`docStatusName` 이 있다. 이제 `approval_read` 가 항상 이걸로 `meta` 를 채운다.

**(2) 그 API 의 `docBodyContent` 를 본문으로 쓰면 안 된다.**
이름만 보면 "본문"이지만 실제로는 **다 그려진 문서 한 장**이다. 실측 비교(220640):

| | 길이 | `<table>` | `sign_member` | 문서번호·황정욱 |
|---|---|---|---|---|
| contentViewer DOM | 43,930 | 1 | 0 | 없음 |
| `docBodyContent` | 56,586 | 3 | 12 | 있음 |

처음에 `docBodyContent` 를 쓰도록 했더니 새 기안 본문에 **원본의 결재선 서명(황정욱·송승기…)과
원본 작성일·작성자**가 통째로 들어갔다(에디터에서 눈으로 확인). 그대로 상신됐으면 남의 서명이
박힌 문서가 올라간다. → 본문은 **contentViewer DOM** 에서 읽은 것만 쓴다.

⚠️ 작성 화면을 열면 **그 순간 서버가 문서 id 를 발급한다**(기존 주석 그대로).
저장을 안 하면 문서함엔 안 남지만, 필요 이상으로 열지 말 것.

### 8-0-4. 📝 본문 표의 **칸 값만 바꿔 넣기** (2026-11-09 신규)

8-0-3 은 본문을 **그대로 복사**하는 길이었다. 여기는 **값만 프로젝트 것으로 바꿔 넣는** 길이다.

#### 왜 필요했나 — 가장 많이 쓰는 양식이 기계의 사각지대였다

한 프로젝트(LNW Slim Slot iDeck 15.6", 전자결재 45건)를 전수로 훑어 보니, 개발3팀이 가장
자주 쓰는 `기안서[시제품 제작의뢰서]`(4회)가 이런 모양이었다 — **실측**:

| | 개수 | 내용 |
|---|---|---|
| `fields` | **5개** | 문서번호·작성일·작성자·작성부서·제목 — 전부 그룹웨어가 자동으로 넣는 값 |
| `bodyFields` | **30개** | 프로젝트코드·제품코드·모델명·BUYER·담당자 3명·주요자재 5종·광학·수량·일정 — **실제 내용 전부** |

그런데 js/47 은 `fields` 와 `subject` 만 보냈다. 즉 **이 양식을 작성하면 채워지는 칸이 0개**였다.
"채웠다"고 보고하면서 원본(지난 회차) 값이 그대로 결재선을 타고 올라가는 상태였다.

#### 한 벌 규칙 — `_BODY_PAIR_FN` (gw_bridge.py)

본문 표의 **라벨 칸 ↔ 값 칸 짝짓기**를 읽기(`_READ_JS`)와 쓰기(`_DRAFT_JS`)가 **같은 코드**로 쓴다.
모듈 로드 시 `/*__KPM_BODY_PAIR_FN__*/` 마커를 두 JS 에 치환해 끼워 넣는다(마커가 없으면 예외).

왜 묶었나: 두 벌로 두면 한쪽만 고치는 순간 **"읽을 때는 보이는데 쓸 때는 엉뚱한 칸에 들어가는"**
조용한 고장이 난다. 걸러내기만 각자 한다 —
- 읽기: 값이 **있는** 칸만(`bodyFields` 는 "값이 있는 칸"이다)
- 쓰기: **빈 칸도** 대상(원본에서 비어 있던 칸이 바로 채울 칸이다)

판정 근거(실측, RD3-2512-010 본문 45,136자):
- 이 표엔 `class=` 가 **0개** → subjectColumn/detailColumn 으로 못 가른다
- 라벨 칸은 inline **`background: rgb(242,242,242)`**, 값 칸은 배경 없음 → **배경색으로 가른다**
- 클래스에 안 기대므로 그룹웨어 스타일시트 없이도(오프스크린 div) 같은 판정이 나온다

#### ⚠️⚠️ 오프스크린 div 에 `visibility:hidden` 금지

쓰기는 `bodyHtml` 을 오프스크린 div 에 붙여 돌린다. 처음에
`position:absolute; left:-99999px; visibility:hidden` 으로 썼다가 **한 칸도 안 바뀌었다.**

원인: **숨긴 요소는 `innerText` 가 빈 문자열**이다(렌더된 글자만 돌려준다). 라벨·값 텍스트가 전부
`''` 이 되어 짝이 0개가 됐다. `getComputedStyle` 은 배경색을 멀쩡히 돌려주므로 배경 판정은
통과한다 — 그래서 **원인이 색인 줄 알고 엉뚱한 데를 볼 수 있다.** 화면 밖으로만 보낼 것
(`left:-99999px`). `display:none` 도 같은 이유로 안 된다.

이건 하네스가 잡았다(55건 중 9건 실패). 그 가드가 없으면 **조용히 아무 칸도 안 바뀐다.**

#### 가드 — 짝이 깨지면 쓰지 않는다

오프스크린에서 센 짝 수를 읽을 때 센 수(`bodyPairCount`)와 대조한다. 짝이 0개거나 기대치의
절반 미만이면 **아무 칸도 건드리지 않고** `log` 에 `{field:'본문칸', ok:false, why:…}` 를 남긴다.
엉뚱한 칸에 쓰는 것보다 안 쓰고 사실대로 말하는 쪽이 낫다.

#### 흐름

```
/gw/approval/read (with_html)  →  fields + bodyFields + bodyHtml + bodyPairCount
js/47  칸마다 값 결정(출처 표시) → 사람 승인
/gw/approval/copy  { fields, subject, bodyEdits }      ← 본문 표 칸은 bodyEdits 로
   gw_bridge: 오프스크린 div 에서 값 칸만 교체 → DEXT5.setBodyValue
/gw/approval/draft-fill { dryRun:false, reuseScreen:true }  ← 같은 화면을 다시 쓴다
```

⚠️ `bodyEdits` 는 **copy 단계에서만** 보낸다. 그다음 `draft-fill` 은 `reuseScreen` 이라 에디터에
이미 들어간 본문이 그대로 남는다 — `bodyHtml` 을 다시 보내면 안 된다.

⚠️ **바뀐 칸만** 보낸다. 안 바뀐 칸까지 보내면 같은 글자를 덮어쓰는 헛일이고, 못 찾은 라벨
경고만 늘어난다.

⚠️ 본문 칸을 `fields` 로 보내면 **"해당 칸 없음"** 으로 떨어지고, 실행 루프(APV_LOOP)가 그걸
메우려고 AI 를 불러 상한만 태운다. 반드시 갈라서 보낼 것.

### 8-0-5. 📛 양식 열쇠 — '기안서' 는 양식이 아니라 봉투다 (2026-11-09)

실측: 한 프로젝트의 `formName = '기안서'` 7건이 서로 **다른 세 종류**였다.

| 제목 | 실제 문서 | 건수 |
|---|---|---|
| `[시제품 제작의뢰서]…` | 본문 표 30칸 | 4 |
| `개발3팀_…_E2 BOM(비용)` / `…표준원가` | 전혀 다른 문서 | 3 |

`formName` 만 보면 셋이 한 덩어리가 되어, 시제품 제작의뢰서 매핑이 표준원가 문서에 적용된다.
→ 매핑 열쇠는 **양식 이름 + 제목 접두어**(`기안서[시제품 제작의뢰서]`).

- 카탈로그(js/52 `APPROVAL_DOC_TYPES`)에 `titlePrefix: ['시제품 제작의뢰서']` 를 적는다.
- `window._apvFormKey(formName, title)` 가 열쇠를 돌려준다. 접두어가 없는 양식은 **양식 이름 그대로**라
  기존 동작이 유지된다.
- ⚠️ **제목을 안 주면 접두어 항목을 고르지 않는다** — 접두어를 확인하지 못한 상태로 고르면
  '기안서' 전부가 시제품 매핑을 쓰게 된다.
- ⚠️ `_apvLatestDocOf` 도 접두어까지 본다 — 안 그러면 **틀로 표준원가 문서를 집는다.**

사내 관행이 이미 `[...]` 접두어를 붙인다(실측: 45건 중 20건).

### 8-0-6. 📜 선행 문서 참조 — `from:'doc'` (2026-11-09)

#### 값의 원본이 앱이 아닌 경우가 있다

| 종류 | 값 | 원본 |
|---|---|---|
| 앱이 원본 | 고객사·담당자·마일스톤·Customer SPEC·주요자재 | `meta`/`spec`/`summary`/`mat` |
| **문서가 원본** | 프로젝트코드·제품코드·자재코드(**채번**), FW ver·EDID·광학 실측값(**시험에서 확정**) | **`doc`** |
| 양식 고정값 | JIRA 구성요소·이슈유형 등 | 원본 유지 |

#### ⚠️⚠️ 작성 순서표를 박지 말 것 — 프로젝트마다 다르다 (실측)

| 문서 종류 | SLIM SLOT (45건) | OBSIDIAN (105건) | ICONIC (15건) |
|---|---|---|---|
| 개발 의뢰서 | **1위** | **6위** | 5위 |
| 프로젝트코드 등록 신청서 | **2위** | **7위** | **없음** |
| 샘플/시제품 의뢰서 | 4위 | **1위** | **1위** |
| 기안서[시제품 제작의뢰서] | 6위 | **24위** | 3위 |
| 개발 완료 보고서 | **23위** | **23위** | 없음 |

순서는 제각각이지만 **값의 참조 방향은 일정하다** — 제품코드를 채번한 문서가 몇 번째에 있든
그 코드를 쓰는 문서는 반드시 그 뒤다. 그래서 `ref` 는 **후보 목록**이고, 지금 이 프로젝트의
결재함에 **실제로 있는** 문서 중에서 고른다. 없으면 `fallback` 으로 내려간다
(선행 문서 → 앱 데이터 → 비움 + 사유). 안정적인 것은 **쌍**(시험 의뢰서→결과서,
출장 신청서→보고서)과 **끝**(개발 완료 보고서가 두 프로젝트 모두 23위)뿐이다.

#### ⚠️⚠️ 참조 문서는 **이 프로젝트 것만**

양식만 보고 "최근 문서"를 집으면 **남의 프로젝트 코드**가 그대로 결재선을 타고 올라간다 —
조용한 오답 중 최악이다. 그래서 먼저 프로젝트 키워드로 문서 목록을 거른다(`_apvProjectDocs`).

- 검색어 후보 순서: `projectMeta.메일키워드`(사람이 이 프로젝트를 가리키려고 적어 둔 칸이라
  가장 믿을 만하다) → 모델명 → KTK모델명 → 고객모델명 → 프로젝트명의 `>` 뒤쪽 → 프로젝트명
- **세 글자 미만은 쓰지 않는다** — 두 글자면 남의 프로젝트가 통째로 걸린다
- 걸리는 **첫 번째** 키워드의 목록을 쓰고, 그 목록을 모든 `ref` 조회에 재사용한다(왕복 1회)
- ⚠️ 후보가 하나도 없으면 **키워드 없이 전건 조회로 새지 않는다** — 그냥 폴백하고 사유를 화면에 적는다
  (하네스가 전건 조회 호출 수를 센다: 0건)

#### 비용

참조 문서 하나 읽기가 **실측 3~22초**다. 그래서 상한이 있다 — `window.APV_REF`
(`maxRefForms: 4`, `listLimit: 80`). 칸마다 읽지 않고 **작성 전에 한 번** 모아 읽는다
(`_apvPrefetchRefDocs`) — SAP 조회를 한 번만 하는 것과 같은 이유.

#### 부수 효과 — 채번 결과를 앱이 역으로 배울 수 있다

방향을 거꾸로 쓰면 제품코드 등록 신청서가 결재 완료된 뒤 거기서 `502469` 를 읽어
`projectMeta.KTKPN` 에 채울 수 있다. 지금은 사람이 Summary 탭에 손으로 옮겨 적는 값이다.
(아직 안 만들었다 — 다음 단계)

### 8-0-8. 📅 개발 계획 읽기 — 발의서·프로젝트코드 신청서 (2026-11-25)

새 프로젝트 마법사 2단계 🏢 버튼(js/28 `_npwDevPlanOpen`). **읽기 전용·AI 0회.**

| 양식 | 값이 있는 곳 | 읽는 것 |
|---|---|---|
| 프로젝트코드 등록 신청서 | 본문 표(`docBodyContent`) | 머리글 `Start End DR Start End DVR Start End PRA` 아래 줄 = Summary 9단계, 프로젝트 코드·명칭·고객사·과제리더·참여연구원·제품계층 |
| 연구개발과제 발의서 | **첨부 엑셀** `개발발의서_*.xlsx` 시트 `1. 발의서` | 기획 Start/Finish·Proto DR·DVR·PRA(변경 발의서는 **마지막 줄** = 변경 후), 프로젝트 코드·과제명·모델명·Buyer·과제리더 |

- ⚠️ 본문을 글자로 이어 붙여 자르지 말 것 — 빈 칸이 있으면 자리가 밀린다(Amusnet 은 `26.09.01` 한 칸뿐). **칸 단위**(colspan 펼침)로 읽는다.
- 📎 **그룹웨어 첨부 다운로드 경로가 생겼다** — 번들 문자열에서 확인: `api/approval/document/{docId}/download/{attachId}`
  (attachId = `document.attaches[].id`). 로그인된 탭 안 fetch → base64(`gw_bridge._gw_download_attach`). 8-0-7 의 "첨부 받는 경로 없음"은 이것으로 풀린다.
- ⚠️ 옛 발의서(2019, `제품개발 투자비용_*.xlsx` 만 첨부)는 일정 표가 없다 → 빈 채 사유(`note`)를 돌려준다.
- 실측 10건(2019~2026) 파서 확인 · 라우트는 `app.test_client()` 로 진짜 그룹웨어 · 마법사는 브라우저에서 미리보기→적용→완료→Summary 9칸까지(저장은 막고).

### 8-0-7. 지금 매핑된 양식 (2026-11-09)

12개 양식. 칸 이름은 **문서를 실제로 읽어** 받아 적었다(`APPROVAL_DOC_TYPES[].sampled`).

| 양식 | 근거 문서 | 비고 |
|---|---|---|
| 제품코드 등록 신청서 | RD3-2610-046 | 기존 |
| 원자재 승인 결과서 | RD3-2610-046 | 기존, 04h 전용 흐름 있음 |
| 프로젝트코드 등록 신청서 | RD3-2609-077 / RD3-2506-042 | 기존 |
| 원자재/반제품 코드등록신청서 | RD3-2609-050 / RD3-2601-053 | 기존 |
| 회로 원자재/PBA 코드 등록 신청서 | RD3-2609-074 | 기존 |
| DMS 등록 신청서 | RD3-2610-022 | 기존 |
| 개발품 자재상태 전환 요청서 | RD3-2609-084 | 기존 |
| **기안서[시제품 제작의뢰서]** | RD3-2604-016 / RD3-2512-010 | **본문 표 30칸** |
| **단계별 DR 회의록** | RD3-2606-023 | 시간·장소·내용은 비움 |
| **JIRA 프로젝트 등록 요청서** | RD3-2510-035 | 사실상 전부 자동 |
| **환경 대응 의뢰서** | RD3-2605-022 | 기한은 비움 |
| **신뢰성 시험 의뢰서** | RD3-2510-044 | 53칸 중 14칸만 프로젝트에서 |

**일부러 매핑하지 않은 양식 둘** — 모르는 척하지 않고 사유를 적어 둔다:

- `연구개발과제 발의서`(RD3-2506-066) — **본문·입력칸이 0개.** 내용 전부가 첨부
  (`설계입력기준서.docx` / `개발발의서.xlsx`)에 있다. 칸 채우기로는 할 수 있는 일이 없다.
  ⚠️ 그리고 **그룹웨어 첨부를 내려받는 경로가 없다**(`/gw/*` 전수 확인) — 첨부를 틀로 쓰려면
  그것부터 필요하다. 참고: 45건 중 **33건(73%)이 첨부를 갖고 첨부 총 69개**다.
- `개발 완료 보고서`(RD3-2608-011) — **리더가 라벨/값 짝을 잘못 읽는다**(실측:
  `16.51 = FRONT PARTS`, `Rev = 제품 기획`, `No = Sub Board`). 매핑을 적으면 **엉뚱한 칸에
  값이 들어간다.** `fields: null` 로 "모른다"고 표시해 뒀다 — 리더를 먼저 고칠 것.

#### 검증

`tests/approval-body-table.browser.js` — 앱을 열고 콘솔에서 `await __apvBodyTest()` (**55건**).

- 본문 표 짝짓기 규칙은 **`gw_bridge.py` 에서 읽어 와** 돌린다(하네스가 사본을 갖지 않는다)
- js/47 은 진짜다 — `_resolveOne`·`_apvPrefetchRefDocs`·`_apvApply`·미리보기 렌더까지 실제 경로
- 가짜는 바깥 경계 셋뿐: `fetch`(127.0.0.1:5000)·`_gwEnsureLogin`·`collectTabData`/토스트
  → **그룹웨어에 요청 0건, 기안 문서 0건**
- 픽스처는 **합성**이다 — 사내 문서 본문 HTML 을 저장소에 넣지 않는다(GitHub Pages 공개)
- 돌연변이 3종 확인: 제목 접두어 떼기 → 22건 실패 · `ref` 를 없는 양식으로 → 정확히 3건 실패
  (앱 값으로 내려감) · 키워드 없는 전건 조회 호출 수 → **0건**

⚠️ **확인 못 한 것**: 실제 그룹웨어 작성 화면에 값이 들어가는 것 자체. `/gw/approval/copy` 는
`dryRun` 이어도 **빈 기안 문서 id 를 발급**하므로 하네스가 부르지 않는다. 사람이 한 번 끝까지
눌러 봐야 한다. ⚠️ 그리고 **백엔드를 재시작해야** `bodyEdits` 가 먹는다(상시 프로세스).

### 8-0-8. 🅿️ 여기서 멈춤 — 별도 AI+AI 학습 트랙으로 (2026-11-09 사용자 결정 · ▶ 2026-12-09 재개 → 8-0-9)

사용자: *"그룹웨어는 더 많은 학습이 필요한 것 같다 / 별도 AI+AI 형태 학습으로 진행하고
우선순위는 다른 걸로 바꾸자."*

**이어서 더 만들지 말 것** — 요청이 올 때까지. 들어간 것은 그대로 쓸 수 있고 되돌릴 필요 없다.

#### 지금 상태

| | 상태 |
|---|---|
| 본문 표 칸 채우기(`bodyEdits`) | 들어감 · 하네스 통과 |
| 양식 열쇠(`_apvFormKey`, 제목 접두어) | 들어감 · 하네스 통과 |
| 선행 문서 참조(`from:'doc'`) | 들어감 · 하네스 통과 |
| 매핑 카탈로그 | 7 → **12개 양식** |
| 하네스 `tests/approval-body-table.browser.js` | **59/59** |
| **실제 작성 화면에 값이 들어가는 것** | ⚠️ **한 번도 확인 못 했다** |
| 백엔드 | ⚠️ **재시작 전엔 `bodyEdits` 가 안 먹는다** |

⚠️ 확인 못 한 이유: `/gw/approval/copy` 는 `dryRun` 이어도 **빈 기안 문서 id 를 발급**한다.
테스트로 함부로 부르면 쓰지도 않을 문서가 쌓인다(사고 문서 220176 과 같은 종류의 쓰레기).
그래서 하네스가 그 선을 넘지 않는다. **"된다"고 쓰지 말 것.**

#### 왜 학습이 더 필요한가 — 실측 근거

한 프로젝트(LNW Slim Slot iDeck 15.6") 전자결재 **45건 / 양식 22종**을 전수로 훑은 결과:

1. **칸을 읽을 수 있는 양식이 12종뿐이다.** 나머지는 구조가 달라 칸 단위 매핑이 안 된다.
2. **`연구개발과제 발의서`는 본문 칸이 0개다** — 내용이 전부 첨부
   (`설계입력기준서.docx` / `개발발의서.xlsx`)에 있다. 칸 채우기로는 할 수 있는 일이 없다.
3. **`개발 완료 보고서`는 리더가 라벨/값 짝을 잘못 읽는다**
   (`16.51 = FRONT PARTS`, `Rev = 제품 기획`). 매핑을 적으면 엉뚱한 칸에 들어간다.
4. **45건 중 33건(73%)이 첨부를 갖고 첨부가 총 69개**인데 **그룹웨어 첨부를 내려받는 경로가
   없다**(`/gw/*` 전수 확인). 과거 문서를 틀로 쓰는 길의 절반이 막혀 있다.
5. **양식마다 칸 이름을 사람이 문서를 읽어 받아 적어야 한다.** 추측으로 적으면 미리보기에서
   전부 '원본 기안'으로 떨어지는데 **사람은 매핑이 있는 줄 알고 그냥 넘긴다** — 이게 이 구조의
   근본 비용이고, 양식이 사내 97개라 손으로는 안 끝난다.

→ 5번이 "AI+AI 학습"이 필요한 지점이다. 칸 이름·매핑을 **사람이 한 벌씩 적는 대신**
문서를 읽어 스스로 제안하고, 그 제안을 **다른 쪽이 검증**하는 구조가 되어야 한다.
⚠️ 단 지금 설계의 불변식은 그대로 지킬 것 — **판정은 코드**, AI 는 **후보 중에서만** 고르고,
**상한이 있고**, **사람 승인 뒤에만** 적용되고, **상신은 하지 않는다**.

#### 재개할 때 먼저 읽을 곳

- 8-0-4 본문 표 칸 채우기(`_BODY_PAIR_FN` 한 벌 규칙 · `visibility:hidden` 함정)
- 8-0-5 양식 열쇠(= formName + 제목 접두어, '기안서' 는 봉투다)
- 8-0-6 선행 문서 참조(순서표를 박지 않는 이유 · 프로젝트 키워드 필터)
- 8-0-7 지금 매핑된 12개 양식과 **일부러 매핑 안 한 둘**
- 하네스: 앱 콘솔에서 `await __apvBodyTest()`

#### 먼저 해야 할 일 (재개 시)

1. **사람이 기안 하나를 끝까지** 눌러 본다(백엔드 재시작 후) — 위 "확인 못 한 것" 하나를 지운다.
2. **그룹웨어 첨부 다운로드 경로**를 만든다 — 4번 때문에 이게 없으면 절반이 막혀 있다.
3. `개발 완료 보고서` **리더 수정** — 3번. 고치기 전엔 그 양식 매핑을 적지 말 것.

### 8-0-9. 📚 양식 학습 — 지난 결재 문서에서 "칸 ← 앱 정보" 규칙을 배운다 (2026-12-09, 사용자 요청으로 재개)

사용자: *"전자결재를 프로젝트 앱 정보 반영해서 대신 작성 / 이미 작성된 전자결재 문서를 보면서 하나씩 에이전트 가능하도록."*
8-0-8 의 5번(칸 매핑을 사람이 양식마다 손으로 적어야 함)을 푸는 단계다. `js/104-approval-learn.js`, **AI 0회**.

| 단계 | 하는 일 |
|---|---|
| ① 문서 모으기 | 이 프로젝트 검색어 후보(`_apvProjectKeywords` — 메일키워드·모델명…)를 **전부** 써서 결재 목록을 합친다(`maxKeywords` 8). 실측 STELLAR32: 첫 검색어만 쓰면 5건, 합치면 **69건·29양식** |
| ② 읽기 | 양식마다 최근 `maxDocs`(2)건을 `/gw/approval/read` 로(읽기만, 한 건 약 15초) |
| ③ 맞대기 | 칸 값을 앱 사실(projectMeta·`>` 조각·담당자 쉼표 조각·Customer SPEC·Summary·주요자재·사용자)과 **글자로** — 들어 있으면 틀 `{meta:KTKPN}_{meta:KTK모델명}`, 모델 카드 값 전부면 `{models:KTKPN| / |asc}`, 값이 달라도 **칸 이름**이 같으면(`labelAlias` 데이터 · 고객 사양 라벨) 그 칸 |
| ④ 칸마다 결정 | 작성일과 같은 날짜 → 오늘 · 다른 날짜 → 비움 · □■·선택지 글 → 원본 유지 · 앱에 없는데 문서마다 다름 → 비움 · 같음 → 원본 유지 · 손 규칙 있음 → 손 규칙 |
| ⑤ 사람 승인 | `📚 양식 학습` 창에서 칸마다 체크 → `App_Config/ApprovalLearned.json`(팀 공용, 쓰기 직전 다시 읽음) |
| ⑥ 쓰기 | 배운 규칙은 `APPROVAL_FIELD_SOURCES` 에 `_learned` 로 얹힘(**손 규칙이 이긴다**) · 양식 카탈로그에도 올라 "인증추진 요청서 기안 작성해줘" 가 집는다 · 기안 작성은 **이 프로젝트의 그 양식 문서**를 먼저 틀로 |

- 새 규칙 종류 `from:'tpl'`(js/47 `_resolveOne` → js/104 `_apvResolveTpl`) — 틀의 앱 값이 **하나라도 없으면 비우고 이유**를 적는다(반쪽 값 금지, metaJoin 과 같은 원칙).
- ⚠️ **이 프로젝트 문서로만 배운다** — 남의 프로젝트 문서 값은 지금 앱 정보와 맞댈 수 없다(이름을 말한 양식이 이 프로젝트에 없으면 다른 양식을 대신 배우지 않는다).
- ⚠️ 칸이 없는 자유 서식(기안서[표준원가])은 배울 칸이 없다 — '다음 양식' 에서 건너뛰고 그렇다고 말한다. 봉투 '기안서'(제목 `[접두어]` 없음)도 건너뜀.
- ⚠️ 상신·임시저장은 그대로 사람 몫 — 학습 창의 `📝 이 양식으로 기안 미리보기` 도 js/47 미리보기까지만.
- 문답: `전자결재 학습 현황` · `<양식> 학습해줘` · `다음 양식 학습해줘` · AI 도구 `gw_approval_learn`(js/40, "어떤 기안을 대신 써 줄 수 있어?").
- 실측(STELLAR32): 샘플/시제품 의뢰서 → BUYER=고객사 첫 조각 · 제품 Code=모델 셋 · AD Board·Converter·해상도=고객 사양(지난 값 ADONIS-QHD → 지금 PEONY-4CH LVDS) · 날짜 2칸 비움 · 인증추진 요청서 → 적용모델·과제코드 · E.C.O → 42칸 중 비움 6·원본 유지 36.
- 검증 `node tests/approval-learn.test.js` 29/29(합성 프로젝트·문서, 진짜 js/52·47·104, 가짜는 fetch·DOM) · 돌연변이(칸 이름 맞대기 끔) → 26/29.
- ⚠️ 확인 못 한 것: 학습한 규칙으로 **실제 임시저장**까지(사람이 승인·저장을 눌러야 한다) · 저장 버튼 자체(사람 승인 단계라 내가 누르지 않았다 — 하네스에서만).
- 👤 **(같은 날 2차 사용자 요청 "내 이름으로 작성된 기안부터 훑어줘") 내 기안 모드** — 문답 `내 기안 훑어줘`/`내가 쓴 기안 학습해줘` → 내 기안함(box=draft 최근 `myLimit` 300건, 실측 전체 1,535건)을 양식별로(문서 수·주로 쓴 프로젝트). 문서마다 프로젝트는 제목을 색인 낱말(모델·파일 이름·고객사 조각·메일 키워드 4자 이상, 15% 넘는 프로젝트에 흔한 낱말 제외)과 맞대 정한다 — 동점·없음이면 '모름'(그 문서로는 안 배움). 학습은 열린 프로젝트 문서 먼저, 그다음 내 기안에서 **각 문서의 프로젝트 파일을 읽기만 해서 그 정보와** 맞댄다(`maxDocs` 3) — 여러 프로젝트에서 같은 틀이 나오면 '문서 N건 모두 같음'. 실측: 원자재 승인 결과서 38건은 제목이 자재 코드라 전부 프로젝트 모름(그 양식은 손 규칙이 이미 있음).
- 📄 **(같은 날 3차 사용자 요청 "문서처럼 기안과 똑같은 초안을 모달로") js/105 문서 모양 초안** — 기안 미리보기(js/47)가 열리면 옆에 `📄 초안 — 문서 모양` 창이 같이 열린다: 틀 문서의 그려진 HTML(`/gw/approval/body-html`, 그룹웨어 탭 안 옮김)을 sandbox iframe 에, 입력칸 자리(span[data-id=editorForm_N])는 같은 줄 왼쪽 라벨 칸으로 칸 이름을 찾고 본문 표 칸은 "왼쪽 라벨 + 지난 값" 으로 찾아 지금 값을 넣는다 — 노랑 = 바뀜 · 점선 = 사람이 적을 칸 · 파랑 = 새 기안 머리(문서번호 '상신 때 채번'·오늘·나·팀) · 결재선 표는 흐리게(지난 문서 것). 표 창에서 값을 고치면 따라 바뀜, 표 창 머리 `📄 문서 모양` 단추로 다시 엶, 보기 전용. 실측 인증추진 요청서: 자리 4칸 찾음·못 찾은 칸 0(스크린샷 확인). 끄기 `gantt_apv_docview_off=1`.
- 🗂 **(같은 날 4차 사용자 위임 "이어서 모든 양식 전부 학습해줘 / 퇴근") `모든 양식 학습해줘`** — 규칙 없는 양식(내 기안함 ∪ 이 프로젝트, 상한 `allMax` 40)을 차례로 학습해 **안전한 규칙만 자동 저장**: 값이 문서와 같았던 틀 · 칸 이름이 고객 사양 라벨과 같은 칸 · 오늘 · 작성자 · 날짜 비우기. **저장 안 함**(entry.review 에 보류): 문서마다 값이 달라 비우자는 제안 · 별칭으로만 맞은 프로젝트 칸(과제코드 = 프로젝트코드 같은 것). 저장 기록 `by: auto(…위임)`. 띄어쓰기만 다른 값('해당 사항 없음'/'해당사항 없음')은 같은 값으로 본다.
- 다음 후보: 프로젝트 여러 개에서 같은 양식을 배워 규칙을 합치기(지금은 한 프로젝트 기준) · 칸 이름 별칭(`labelAlias`)을 사람 교정에서 적립.

### 8-1. 주소록·알림·쪽지 (2026-10-22 신규, 전부 읽기)

| 도구(js/40) | 라우트 | 브릿지 |
|---|---|---|
| `gw_contacts` | `/gw/contacts?keyword&limit&page` | `contacts_search()` |
| `gw_notifications` | `/gw/notifications?category&limit` | `notifications()` |
| `gw_notes` | `/gw/notes?limit` | `notes()` |

04h에 전용 블록을 **만들지 않았다** — 조회는 도구 루프가 더 잘한다(js/32 주석의 규칙 ②).
그래서 `GW_CAPABILITIES`에도 넣지 않았다.

#### ⚠️ 이 셋에서 실제로 걸린 함정 (상세·근거는 `docs/groupware-endpoints.md`)

- **주소록 `keyword`는 `searchType=or`가 없으면 조용히 전건(375건)을 준다.** 0건이면 의심하지만
  전건은 "검색됐다"고 착각한다 — 메일 `keyWord` 사례보다 위험. 브릿지가 기본값으로 박아 뒀다.
- **쪽지는 POST JSON.** GET은 405, form-encoded는 `__go_note__` 외에 400. `keyWord`·`offset`은
  서버가 **무시**하므로 검색 인자를 아예 안 만들고 건수는 코드에서 자른다.
- **알림 카테고리는 쿼리가 아니라 경로**(`/api/my/noti/approval`). `unread`도 같은 자리의 값이다.
- **진입만으로는 세 모듈 다 호출이 0건**이다(화면이 비어 있거나 청크를 안 부른다) → 번들 추출
  + 직접 호출로 확정했다. "API가 없다"가 아니라 "아직 안 불렸다".
- **⚠️ `/http-bind/`·`/api/bosh/*`는 조사 중에도 기록하지 말 것** — 사내 메신저(XMPP) 채널이고
  요청 본문에 **SASL PLAIN 인증 토큰**이 실린다(2026-10-22 실측, 덤프에 들어와 즉시 폐기했다).
  조사 스크립트의 제외 목록에 넣어 둘 것.

### 현재 흐름
```
① SAP 자재 조회        Item Group No / Item Code / Model / Sub Description
② SAP 공급업체 조회     ZMM006 → LIFNR → ZMM005 → 상호/주소/전화
③ 이전 승인원 검색      /gw/approval/search → Revision History 결정
④ 부족하면 그때만       "승인원 표지(.docx) 있으면 첨부해주세요"
⑤ 확인 카드 → 임시저장  (상신은 사람이)
```

---

## 9. 캘린더 탭 (읽기)

`js/39-groupware-calendar.js` — Calendar 탭에서 **Gantt 일정 ↔ 그룹웨어 일정 전환**(겹쳐보기 아님).

⚠️ 겹쳐 놨더니 하루 칩 상한(월간 10개)을 그룹웨어 일정이 선점해 **간트 업무가 통째로 잘려나갔다**(같은 날 그룹웨어 12건이면 간트 0건). 한 번에 하나만 보여주면 자리 경쟁이 사라진다. 선택은 `localStorage.gantt_cal_source`.

### 9-1. 캘린더 일정 등록/삭제 (쓰기, 2026-10-26)

AI 문답 쓰기 도구 `gw_calendar_add`/`gw_calendar_delete`(`js/41`) — 다른 쓰기 도구와 같은 "초안 →
사람 확인 1회 → 자동 실행" 구조. payload는 추측이 아니라 **직접 테스트 일정 하나를 등록 →
CDP Network로 관찰 → 즉시 삭제**하며 확정했다(`gw_capture_write.py`, `docs/groupware-research-tools.md`
2절 그대로 — Aside/computer-use처럼 사람이 로그인해 둔 전용 크롬을 신뢰된 클릭으로 직접 조작).

```
POST /api/calendar/{calendarId}/event/
body: { attendees:[{id,name,email,position}], creator:{id,position,name}, type:'normal',
        visibility:'public', startTime, endTime(ISO+09:00), timeType:'timed'|'allday',
        recurrence:'', reminders:[], timeZoneOffset:'+09:00', calendarId, summary,
        location, description, assetReservationIds:[] }
→ 응답 data.id 가 새 일정의 eventId

DELETE /api/calendar/{calendarId}/event/{eventId}   (본문 없음)
```

- `gw_bridge.calendar_create_event()`/`calendar_delete_event()`가 이 두 엔드포인트를 감싼다.
- **참석자는 나 자신만** 들어간다(실측된 기본 동작 그대로) — 남을 참석자로 추가하는 건 아직
  지원하지 않는다. `session_info()`가 이제 `name`/`position`도 돌려준다(`/api/user/session`
  최상위 필드) — 참석자/작성자 칸에 필요해서 추가, 기존 호출부는 그대로 호환된다.
- `calendar_id` 생략 시 `calendars()` 목록의 첫 번째(화면에서도 그게 기본 선택값).
- 삭제는 **되돌릴 수 없다** — eventId/calendarId를 추측하지 말고 `gw_calendar_add`의 응답이나
  `gw_calendar`(읽기) 조회 결과에서 얻을 것.
- 검증: `app.test_client()`가 아니라 **별도 포트(5001)에 임시 인스턴스**를 띄워 실제 HTTP로
  라우트까지 확인했다(5000번 운영 프로세스는 건드리지 않음) — 사용자가 돌리는 프로세스를
  재시작해도 되는지 먼저 물어볼 것(예약 발송·SAP 작업 중일 수 있음).

---

## 10. 파일 맵

| 파일 | 역할 |
|---|---|
| `gw_bridge.py` | CDP 제어 + 내부 API 호출 + 기안 작성 + 표지 파싱 (설계·안전원칙은 파일 상단 주석) |
| `kortek_backend.py` | `/gw/status` `/gw/open` `/gw/login` `/gw/login-config` `/gw/calendars` `/gw/events` `/gw/calendar/event`(등록) `/gw/calendar/event/delete` `/gw/approval/forms` `/gw/approval/draft` `/gw/approval/search` `/gw/approval/parse-cover` `/gw/contacts` `/gw/notifications` `/gw/notes` |
| `js/39-groupware-calendar.js` | Calendar 탭 전환·상태 표시 |
| `js/32-sap-capabilities.js` | `GW_CAPABILITIES` 카탈로그 + `_gwCapKwHit` |
| `js/47-approval-compose.js` | 기존 기안을 틀로 삼아 작성 — `APPROVAL_FIELD_SOURCES`(칸→값 출처) + 미리보기 |
| `js/52-approval-doctypes.js` | **문서 종류 카탈로그** `APPROVAL_DOC_TYPES` + 양식 판정 + 틀 문서 찾기 (8-0 절) |
| `js/04h-...-3.js` | AI 문답 기안 로컬 명령 |
| `js/36-sap-login.js` | 🔑 모달 (SAP + 그룹웨어 자동 로그인 설정) |
| `gw_login_config.json` | DPAPI 암호화 비밀번호 — **.gitignore** |

---

## 11. 전수 조사 — 화면 지도와 진행 상황

### 전체 화면 수 (실측 2026-10-19)
`/resources/js/conf/routes.json`에 **앱 화면 라우트 352개**가 들어 있다. 이게 조사 대상의 전부다.
(이 파일을 먼저 받아 보면 "어디를 조사해야 하는지"를 화면 하나씩 뒤지지 않고 알 수 있다.)

| 모듈 | 화면 | 쓰기성 | 조사 |
|---|---:|---:|---|
| `approval` 전자결재 | 60 | 9 | 🟢 거의 완료(읽기 전부 + 번들 64경로) |
| `works` | 49 | 9 | 🟢 **읽기 완료**(제너릭 폼 엔진 1벌로 20여 개 앱 전부 — 2026-10-26). 쓰기는 앱마다 달라 미착수 |
| `ehr` 인사관리 | 29 | 0 | ⬜ (외부 `insa.kortek.co.kr`로 빠짐) |
| `board` 게시판 | 23 | 8 | 🟢 **읽기 완료 + 앱 이식 완료** |
| `noti` 알림 | 21 | 0 | 🟢 **읽기 완료 + 앱 이식 완료** |
| `community` | 21 | 7 | 🟢 **읽기 완료 + 앱 이식 완료**(`community_feed`/`community_list`, 2026-10-19 — 표 갱신 누락돼 있었음) |
| `contact` 주소록 | 21 | 10 | 🟢 **읽기 완료 + 앱 이식 완료** |
| `report` 보고 | 21 | 3 | 🟢 **읽기 완료 + 앱 이식 완료**(2026-10-26, 제출/반려 등 쓰기는 미착수) |
| `task`(ToDO+) | 18 | 5 | 🟢 **읽기 완료 + 앱 이식 완료**(2026-10-26, 칸반 보드. `/app/task`는 접근 제한 — 실제 메뉴는 `/app/todo`) |
| `calendar` 캘린더 | 14 | 3 | 🟢 읽기 완료 |
| `docs` 문서관리 | 14 | 5 | 🟢 **읽기 완료 + 앱 이식 완료**(`docs_waiting`, 2026-10-19 — 표 갱신 누락돼 있었음) |
| `asset` 예약 | 11 | 4 | 🟢 읽기 완료 + 쓰기 화면 구조 실측 |
| `survey` 설문 | 10 | 5 | 🟢 **읽기 완료 + 앱 이식 완료**(`surveys`, 2026-10-19 — 표 갱신 누락돼 있었음) |
| `sms` | 4 | 1 | ⬜ |
| `note` 쪽지 | 3 | 1 | 🟢 **읽기 완료 + 앱 이식 완료**(메일 폴더 `__go_note__`) |
| `mail` 메일 | **1** | 0 | 🟢 **읽기 완료 + 앱 이식 완료**(상세는 의도적으로 안 씀) |

> 📡 **모듈별 엔드포인트 목록은 `docs/groupware-endpoints.md`** — "관찰 확정"과 "번들 추출(미호출)"을 구분해 적어 뒀다.
>
> ⚠️ **모듈마다 iframe 여부가 다르다** — 메일(`iframe#mail-viewer`)과 자료실(`iframe#webfolder-viewer`)은
> iframe 안, 전자결재·게시판·커뮤니티·문서관리·예약·설문은 최상위. **조사 전에 먼저 확인**할 것.
>
> ⚠️ **진입만으로 아무 호출도 없는 모듈이 있다**(보고·주소록·Task) — 하위 메뉴를 고르기 전까지 비어 있다.
> "API가 없다"가 아니라 "아직 안 불렸다"는 뜻. `/app/todo`는 **`/app/report`로 리다이렉트**되기도 하고
> `/app/works`는 `/app/works/home/all`로 바뀐다 — 랜딩 URL(`location.href`)을 꼭 같이 기록할 것.
>
> ⚠️ **메일이 화면 1개인 이유**: 메일은 내부 SPA라 라우트가 `/app/mail` 하나뿐이고 폴더·읽기·쓰기 전환이 전부 그 안에서 일어난다. 그래서 **라우트 맵으로는 조사가 안 되고 UI 조작 관찰이 필수**다.

### 조사 방법 — 효과 순
1. **routes.json 받기** — 조사 대상 화면 전체를 한 번에 파악(위 표).
2. **화면 열고 Network 관찰** — 가장 확실. 읽기 API는 이걸로 거의 다 나온다.
3. **번들 추출 (`/api/` 문자열 긁기)** — 모듈 화면을 열어 지연 로딩이 끝난 뒤 긁으면 **그 모듈 전체**가 나온다.
   전자결재에서 JS 59개 → 경로 101개(approval 64개). 쓰기성 엔드포인트까지 **호출 없이** 목록화되는 게 핵심 장점.
   ⚠️ 번들 URL엔 `?rev=`가 붙는다 — 확장자 판정은 **`split('?')[0]`에만** 적용할 것. `endsWith('.js')`로 거르면 거의 다 놓친다(초기 실패 원인).
   ⚠️ 모듈 화면을 **열기 전에** 긁으면 아무것도 안 나온다(지연 로딩). 모듈별로 navigate → harvest 순.
4. **UI 조작 후 요청 본문 캡처** — 페이지·검색·필터 파라미터는 이 방법뿐. 번들 추출은 **경로는 주지만 파라미터 이름·허용값은 안 준다.**
   값 목록은 화면 `<select>`의 option에 들어 있는 경우가 많다(전자결재 `searchtype`/`duration` 확정 경로).

> 스크립트는 scratchpad에 — `gw_survey.py`(navigate+Network+DOM), `gw_act.py`(액션 목록 실행+본문 캡처),
> `gw_get2.py`(GET 응답 구조 축약), `gw_harvest.py`(번들 `/api/` 추출), `gw_formtree2.py`(jsTree BFS).
> ⚠️ Git Bash에서 `/app/...` 인자는 Windows 경로로 변환된다 → **`MSYS_NO_PATHCONV=1`** 필수.
> ⚠️ 콘솔 출력은 cp949라 한글이 깨진다 → **`PYTHONIOENCODING=utf-8`** + 결과는 UTF-8 파일로 쓰고 읽을 것.

### ⚠️ 엔드포인트마다 요청 형식이 다르다
같은 메일 모듈 안에서도 `message/count`는 **form-urlencoded**, `message/list`는 **JSON**이다.
한 모듈 안에서 형식이 통일돼 있다고 가정하지 말 것.

---

## 📌 아직 안 한 것 / 다음 거리

- **거의 완료** — 위 11절 표 참고. `community`/`docs`/`survey`는 2026-10-19에 이미 읽기+앱 이식까지
  끝나 있었는데 표 갱신이 빠져 있었다(2026-10-27 재확인·수정). 남은 것: `sms`(미조사, 4화면) +
  각 모듈의 "쓰기" 후속(works/report/asset 등, 표의 🟢 괄호 안 참고).
- **메일 다음 단계**: 메일 클릭 → 상세 조회 경로 캡처, 메일쓰기 창 열어 발송 폼 구조 확인.
- **전자결재 남은 것**: 쓰기(임시저장) REST 본문 미확인 — 지금은 UI 클릭으로 저장한다. 사용자가 실제로 저장할 때 캡처하면 된다.
- 서명·날짜 칸(`editorForm_6~17`) 매핑 — `Written by`/`Checked by` 앵커로 가능하나 미구현.
- 공급업체 표기 규칙(SAP 그대로 vs 표지 우선) 미결정.
- 쓰기는 전자결재 임시저장 하나뿐. 일정 등록·결재 상신은 **안전 설계 전까지 열지 않는다.**
- 전산팀에 OAuth 클라이언트 요청 시 이 문서의 API 목록이 요청 범위를 정하는 근거가 된다.

## 📧🔑 메일 서버 설정 ↔ 그룹웨어 자동 로그인 동기화 (2026-10-30)

사용자 요청: "이메일 서버 설정과 그룹웨어 자동 로그인이 같은 아이디 비밀번호를 사용하니까
그룹웨어 자동 로그인은 이메일 서버 설정 정보를 가져오면 될것 같음 / 반대로 그룹웨어 정보를
등록하면 이메일 서버 설정값도 동시 저장되고 반대도"

**전제를 먼저 실측으로 확인했다**(2026-10-30): 메일 `user`의 **'@' 앞부분이 그룹웨어 `user`와
정확히 일치**했다. **인사관리(kInsa)는 사번 10자리라 별개** — 여기에 섞지 말 것.

| | 저장 위치 | 암호화 | 공유 범위 |
|---|---|---|---|
| 메일 | `mail_config.json` | **평문** | `mail_secure.enc`로 Drive에 올라가 **팀 공용** |
| 그룹웨어 | `gw_login_config.json` | **DPAPI**(이 Windows 계정에만) | 이 PC만 |

### 동작

1. **읽기 폴백** — `gw_bridge.load_login_config()`는 그룹웨어 전용 설정이 없으면
   메일 설정에서 `{user: 메일아이디의 @앞, pw_plain: 메일 비밀번호}`를 만들어 쓴다.
   **파일을 새로 쓰지 않는다.** 비밀번호 꺼내기는 저장 방식과 무관하게 `cfg_password(cfg)` 하나로.
2. **메일 저장 → 그룹웨어** (`POST /config`) — `_sync_gw_from_mail()`이 DPAPI로 암호화해 저장.
3. **그룹웨어 저장 → 메일** (`POST /gw/login-config`) — `_sync_mail_from_gw()`가
   `<아이디>@<도메인>`으로 메일 `user`/`pass`를 덮는다. **host/port는 건드리지 않는다.**
   도메인은 ① 지금 메일 주소의 '@' 뒤 ② SMTP 호스트에서 메일 서버 접두어(`_MAIL_HOST_PREFIXES`,
   데이터)를 뗀 것 순으로 구한다(실측 `kmail.kortek.co.kr` → `kortek.co.kr`).
4. `GET /gw/login-config`가 `source`(`'gw'`|`'mail'`|`null`)를 돌려주고, 🔑 설정창은
   메일에서 온 경우 "· 메일 설정 사용 중"으로 구분해 보여준다(js/36).

### ⚠️⚠️ Drive 불러오기에는 **일부러 연결하지 않았다**

`/mail/decrypt`·`/all/decrypt`(Drive에서 설정 불러오기)는 그룹웨어 설정을 **건드리지 않는다.**
`mail_secure.enc`는 백업 폴더의 **팀 공용 파일 한 개**라 관리자("팀") 비밀번호를 아는 팀원
누구나 불러온다. 거기에 동기화를 붙이면 ① 한 사람의 그룹웨어 계정이 **팀원 PC마다 깔려**
남의 이름으로 자동 로그인되고 ② 비밀번호가 바뀐 뒤엔 여러 PC가 동시에 실패를 쌓아
**계정이 잠긴다**(그룹웨어가 잠기면 메일·전자결재까지 멈춘다 — 이 문서 맨 위 경고 참고).
동기화는 **그 PC에서 사람이 직접 저장할 때만** 일어난다.

### 검증 (2026-10-30, 설정 파일 백업 후 원복)

① gw 설정 있음 → `source='gw'` · ② 도메인 추정 `kortek.co.kr` · ③ gw 설정 치우면 `source='mail'`
+ 아이디가 메일 @앞부분과 일치 · ④ 브릿지 폴백이 같은 비밀번호를 돌려줌 ·
⑤ 메일 저장 → `syncedGroupware=true`에 gw 파일 생성 · ⑥ gw 저장 → `syncedMail=true`,
메일 user가 `<아이디>@kortek.co.kr`, **host/port 보존** · ⑦ `/mail/decrypt`는 동기화를 부르지 않음.

## 📋 전자결재 문서 → 프로젝트 배치 (js/75, 2026-11-24 1차)

요청: "전자결재 문서를 Email 가져오는 것처럼 가져와서 프로젝트에 배치 — 기안·결재·참조/열람·수신 문서함 모두 스캔 또는 매일 확인".
사용자 결정: **구성부터 하고 기능 확인하면서 다듬는다.**

### 흐름
1. 문서함 목록 — `/gw/approval/doclist?box=draft|approve|viewer` (기존 라우트, 읽기 전용). 임시저장(`tempsave`)은 제외.
2. 장부(`localStorage.gantt_apv_intake_v1`, 문서 id)에 없는 문서만. 첫 실행은 `backfillDays`(30일) 소급, 그보다 오래된 건 '본 것'으로만 적는다.
3. 메일 모양으로 바꿔 js/74 판정기에 넘긴다 — subject=문서 제목, body=양식·문서번호·기안부서, sender=기안자. **AI 0회.**
4. 확정 → 보관함 카드(`source: 📋 전자결재(문서함 → 프로젝트)`, `mailRaw.key = apv_<id>`, `mailRaw.approval={id,docNum,formName,status,url,…}`) + `_msAutoPlaceNewInboxItem`(자동등록 모드 문턱 그대로). 형제 모두 배치는 `_msRegisterToProjectTargets`.
   애매 → 보관함 대기(후보 붙음) · 후보 없음 → 카드 없이 장부에 `no_match`(휴가·공지성 결재가 보관함을 덮지 않게) · 제외 양식(`skipForms`) → `skip_form`.
5. 간트 행: 업무명 `[결재] 제목`, 시작일=기안일, 완료 문서는 상태 완료, 상세내용에 `[핵심내용]`·원문 링크·`[출처]`.

### 배경/수동
- 앱을 열고 90초 뒤, 그 뒤 120분마다 — **그룹웨어가 이미 로그인돼 있을 때만**(`/gw/status`). 배경에서 로그인을 걸지 않는다.
- 보관함 요약 줄 `📋 결재 가져오기` — 사람이 누르면 `_gwEnsureLogin`(1회 시도·재시도 금지) 후 스캔.
- 점검: `approvalIntakeLog()`(최근 50건), 다시 소급: `approvalIntakeReset()`(카드 열쇠로 중복은 계속 막힌다).

### 1차에서 안 한 것 (다듬을 거리)
- **수신 문서함** — 그 화면이 부르는 API 를 아직 CDP 로 관찰하지 못했다. 관찰 후 gw_bridge `_APPR_BOXES` + `APPROVAL_INTAKE.boxes` 에 한 줄씩.
- **본문 읽기** — `approval_read` 는 그룹웨어 탭을 문서로 이동시킨다(사람이 보던 화면이 바뀐다). 본문으로 판정을 높이려면 `GET /api/approval/document/{id}` 를 이동 없이 부르는 라우트가 필요(⚠️ `docBodyContent` 엔 결재선 서명까지 있다 — 판정용 텍스트만 뽑을 것).
- **상태 변경 반영** — 장부엔 최신 상태를 적지만 이미 넣은 간트 행(진행→완료/반려)은 아직 안 고친다.
- 실제 그룹웨어 문서로 판정 품질 미확인 — 제목에 모델명이 없는 결재는 `no_match` 로 많이 빠질 수 있다.

검증 `tests/approval-intake.browser.js` 18/18 (가짜: fetch `/gw/*`·`_msLoadProjectIndex`·`_msAutoRegisterToProject`·`_msRegisterToProjectTargets`·`isAutoRegisterEnabled`·보관함/장부 임시 키).

### 실문서 확인 (2026-11-24, 회사 PC · 실제 그룹웨어 · 실제 색인 24개 프로젝트, 쓰기 없이 판정만)
- 세 문서함 최근 40건씩 → 중복 빼고 116건: **자동 76 · 대기 13(+크기 가드로 내린 3) · 후보 없음 23** (제외 양식 0).
- 자동 판정 근거를 하나씩 봤다: `KASCADA43`·`Landmark 27.6`·`502459` 처럼 이상해 보인 것도 **그 프로젝트 키워드에 실제로 있어서** 맞았다.
- **진짜 오배치 3건은 전부 크기 어긋남** → 📐 크기 가드(`sizeGuard`): 제목 크기(23.8"·32TPR·75")가 대상 프로젝트 크기와 하나도 안 맞으면 자동 대신 대기.
  HORIZON 23.8" → HORIZON75 · KGI>32TPR → KGI 75 · KONAMI 75" → KGP-4(55"). 색인 크기는 반올림돼 있어(31.5" 모델이 32) 허용 오차 0.6.
- 후보 없음 23건 대부분은 `Customer Approval Sheet[133152]`(원자재 코드뿐)·AI 도구 구독 품의·교육 — 원자재 코드 → 프로젝트(BOM) 연결이 다음 거리.
- 🔗 원문 창: 결재 문서면 ".eml 없음" 안내 대신 `🔗 그룹웨어에서 열기` — `/gw/open-doc`(로그인된 전용 크롬에 새 탭, 실측으로 220872 열림). 백엔드 실패 시만 일반 새 탭 폴백(`approvalOpenInGw`, js/75).

### 측정: 원자재 코드 → 프로젝트 연결이 쓸 만한가 (2026-11-24, 쓰기 없음)
걱정: 공용 자재(나사·FFC·포장재)는 여러 제품 BOM 에 있어 혼선. 그래서 먼저 쟀다.
- 후보 없음 23건 중 제목에 6자리 원자재 코드가 있는 문서 **13건**(전부 원자재 승인 결과서·DMS 신청서).
- 저장된 BOM(`tabData.bomByUnit`·`elecBomByType`)이 있는 프로젝트는 **24개 중 10개**. BOM 코드 763개 중 **262개(34%)가 2개 이상 프로젝트에 공용** — 걱정은 숫자로도 맞다.
- 그런데 승인원 코드는 **13건 중 12건이 BOM 기준 정확히 한 프로젝트**(STELLAR32 9 · SHUFFLER 3), 1건은 코드 없음. 공용으로 빠진 건 0.
  새로 채번한 자재라 공용이 아니다. SHUFFLER 는 3.0"/4.3" 형제까지 갈랐다(133014→3.0" · 133015→4.3").
- ⚠️ **프로젝트 파일 전체**(메일 본문 포함)에서 찾으면 거의 다 '여러 곳' — 메일에 언급된 코드가 섞인다. **BOM 만** 근거로 써야 한다.
- 한계: BOM 이 없는 14개 프로젝트(AMUSNET·HORIZON·K27 등)의 승인원은 이 방법으로 못 잡는다(그 프로젝트에서 BOM 을 한 번 조회해 두면 잡힌다).

### 🧱 원자재 코드 연결 — 구현 (2026-11-24, 사용자 결정 "넣어줘")
- 판정기가 못 잡은 문서만. 제목의 6자리 원자재 코드(`1xxxxx`·`3xxxxx`, 데이터 `materialCodeRe`)를 **저장된 BOM**(`tabData.bomByUnit`·`elecBomByType`) 색인에서 찾는다.
- 규칙: 찾은 코드가 전부 **같은 한 프로젝트**일 때만 → 기안자가 그 프로젝트 `…담당자` 칸에 있으면 자동(`material_bom`), 없으면 대기(`material_bom_member`).
  공용 코드가 하나라도 섞이거나 코드끼리 다른 곳이면 **아무것도 안 만든다**(대기도 아님). 잡무 프로젝트(`MAIL_ROUTING_CATCHALL`)는 색인에서 뺀다.
- 색인은 실행당 1회, 프로젝트별 코드·담당자를 `gantt_apv_bom_codes_v1` 에 `updated_at` 과 함께 캐시 — 같으면 파일을 다시 안 읽는다. 읽기 실패는 캐시하지 않는다.
- 실데이터 미리보기(쓰기 없음): 코드 있는 13건 → **자동 12**(STELLAR32 9 · SHUFFLER 4.3" 2 · 3.0" 1) · BOM 에 없음 1. 기안자가 담당자 칸에 전부 있었다.
  담당자 칸에 `김충식.김태홍` 처럼 점으로 이은 값이 있어 `.` 도 구분자로 본다.
- 검증 `tests/approval-intake.browser.js` 28/28(7절 8건 — 가짜는 `gapi.client.drive.files.get` 경계) + 돌연변이(담당자 확인 끄기 → 7-3 만 실패).

### 📥 수신 문서함 — 추가 (2026-11-24)
- 주소는 **화면 코드에서** 찾았다(추측 아님) — 결재 목록 뷰의 `getBaseURL`: 개인 `approval/doclist/reception`, 부서 `approval/deptfolder/receive/<부서id>` + `/all|waiting`.
  정렬 열은 `receivedAt`(`document.draftedAt` 은 500). 부서 id 는 `/api/approval/side` 의 `deptFolders[].useReception`(개발3팀 = 245).
- gw_bridge: `box='reception'`(개인, `_APPR_BOXES` 에 추가 → `all` 에도 포함) · `box='deptreceive'`(내 부서들 합침, `depts` 반환). 응답에 `readable`·`receivedAt` 추가.
- ⚠️ **부서 수신함엔 나에게 열람 권한이 없는 문서가 섞인다** — 제목이 `열람권한이 없는 결재문서입니다.`, 기안자 `-`(실측 40건 중 읽을 수 있는 건 2건). js/75 는 이걸 건너뛰고 장부에도 안 적는다(나중에 열리면 그때 본다).
- 실측: 개인 수신함 1건 · 부서 수신함 읽을 수 있는 2건(`LNW Shuffler 4.3" … 선구매 요청서` · `LNW Landmark 18.5" … Z2 -> Z1`).
- ⚠️ **백엔드 재시작 뒤에 열린다**(상시 프로세스가 옛 gw_bridge 를 들고 있다). 그 전엔 옛 백엔드가 `box는 … 중 하나` 를 주고, js/75 가 이를 '백엔드 재시작 후 사용 가능' 으로 바꿔 드러낸다. 팀원 PC 는 `/self-update` 후 재시작.
- 검증: 실제 그룹웨어로 `approval_doclist` 직접 + `app.test_client()` 라우트 둘 다 · 하네스 30/30(수신·부서 수신 문서함, 가려진 문서 건너뛰기, 구버전 백엔드 문구).

### 🩹 자리 바로잡기 · 링크 한 줄로 (2026-11-24)
- 자동배치 자리 버그(js/14b, `2647ca8` 수정)로 첫 단계 머리 위에 들어간 자동 행은 **그 프로젝트를 열면 앱이 스스로** 제 단계에 날짜 순으로 옮긴다
  (`approvalRepairOpenProject`, js/75 — `populateTabData` 를 감싸 4초 뒤 1회). 메일 원문(`_mailRaw`)이나 `[출처]` 가 있는 행만 — 사람이 만든 행은 안 건드린다.
  ⚠️ 다른 프로젝트 파일을 스크립트로 고치지 않는 이유: 열어 둔 앱이 옛 값으로 되돌린다(2026-10-29). 고칠 게 없으면 아무것도 안 쓴다(멱등), Ctrl+Z 로 되돌림.
  대상(실측): KGP-4 · K27 · COSMIC UPRIGHT BTN · Intralot · AMUSNET 55C · 55J — 사람이 한 번씩 열어야 고쳐진다.
- 결재 행 상세내용의 `🔗 주소` 는 줄을 바꾸지 않고 `[핵심내용]` 문장 끝에(사용자 요청). 화면은 주소를 ⬇️ 링크로 그린다(js/04i).
  옛 행도 위 바로잡기가 같이 붙인다. ⚠️ 그 ⬇️ 는 **브라우저 새 탭**이라 그룹웨어 로그인이 필요할 수 있다 — 원문 창의 `🔗 그룹웨어에서 열기` 는 로그인된 전용 크롬으로 연다.
- 실데이터(메모리에서만): K27 5행·COSMIC 3행·AMUSNET 55C 7행 이동, 행 수 불변, 두 번째 실행 0건. 하네스 9절 4건 → 36/36.

### ✂️ 결재 업무명 줄이기 · 알림 쉬운 말 (2026-11-24 사용자 지적)
- 업무명이 `[결재] ` + 문서 제목 통째(최대 90자)라 카드 제목이 너무 길었다. 이제 `shortTitleOf`(js/75): 맨 앞 [양식 이름] 은 **끝말(의뢰서·요청서·신청서…)만 뗀 꼬리표**로 바꾸고(통째로 빼면 무슨 문서인지 모른다),
  끝의 판 번호(V00·REV00)를 떼고, `taskNameMax`(40, 데이터)를 넘으면 `…`. 전체 제목은 상세내용 `[출처]` 에 그대로 남는다. 실문서 평균 35자.
  예: `[결재] 개발품 자재상태 전환 · E2 -> E3_Amusnet 55FLAT /…` · `[결재] 신뢰성 시험 · LNW_SHUFFLER 4.3"`
- 이미 들어간 행도 프로젝트를 열 때 같은 바로잡기가 줄인다 — 이 기능이 만든 행(`_mailRaw.approval`)만, 실제로 짧아질 때만(실데이터 AMUSNET 55FLAT 20행).
- 바로잡기 알림·수정이력 문구를 쉬운 말로: `📋 맨 위에 잘못 들어가 있던 업무 N건을 날짜에 맞는 단계로 옮겼습니다 · 긴 결재 업무 이름 N건을 짧게 줄였습니다 · … — 되돌리려면 Ctrl+Z`.
- 하네스 40/40(9-5~9-8).
- (같은 날) 결재 업무엔 `＊AI📧` 표시를 안 붙인다 — 공용 행 조립(js/14b `buildMailTaskRow`)이 `r._approval` 이면 건너뛰고, 옛 행은 열 때 바로잡기가 뗀다. 그 표시에 기대는 판정은 없다(다른 곳은 전부 표시용으로 떼기만 한다).

### 🐛 K27 을 열어도 안 고쳐지던 것 · 회의록 결재가 14곳에 퍼진 것 (2026-11-24)
- 열 때 바로잡기가 **한 번도 안 돌았다** — 프로젝트 열기(js/04c)는 `populateTabData` 를 먼저 부르고 그 **뒤에** `currentDriveFileId` 를 바꾼다.
  훅이 그 순간 id 를 잡아 두니 늘 **이전 프로젝트 id** 였고 4초 뒤 "같은 프로젝트인가" 검사에서 건너뛰었다. → id 는 타이머가 울릴 때 읽는다.
  하네스 9절은 함수를 직접 불러 이걸 못 잡았다 → 10절이 **실제 열기 순서**(훅 먼저, id 나중)를 재현한다.
- 메일용 "공통 건(회의록·로드맵) → 고객사 프로젝트 전부"(js/74) 규칙 때문에 `[회의록] LNW>L7 Jackpot Wheel>31.5MVD(502582)…` 한 건이 LNW **14곳 전부**에 들어갔다(실측: 배치된 결재 169건 중 4곳 이상 퍼진 건 이 1건).
  → 결재 판정 동안만 그 규칙을 끈다(`noCommonFanout`, 메일 판정은 그대로) — 이제 이 문서는 L7 / Obsidian DW 31.5" 후보로 **대기**.
  → 이미 퍼진 행은 `cleanupPlacements`(데이터)로 열 때 뺀다 — L7 Jackpot Wheel 에만 남긴다.
- 하네스 44/44.

### 🧲 범용어 식별자 오배치(KGP-4) · 다시 판정 · 결재 전용 근거 제외 (2026-11-24)
- KGP-4 키워드의 `slim`·`1500R` 이 식별자로 잡혀 LNW Slim Slot 결재 4건·Amusnet 55J1500R 3건이 KGP-4 로 갔다(메일도 같은 판정).
  → js/74 `MAIL_ROUTING_STOPWORDS` 에 형태·곡률 낱말(`slim`·`narrow`·`1000r`~`4000r` 등), `MAIL_ROUTING_RULE_V` 2026-11-24f.
- 정리 목록(`cleanupPlacements`, 데이터)에 `fromIds`(그 프로젝트에서만 뺀다 — 사람이 다른 곳에 두면 안 건드림)와 `rejudge`(다음 가져오기 때 **한 번** 장부·옛 카드를 무시하고 다시 판정) 추가.
  KGP-4 오배치 8건 + 55C 소실로 사본 없이 사라진 결재 2건(`fromIds: []` = 어디서도 안 뺌).
- 결재엔 `customer_inch`(고객사 + 그 고객사 유일 인치) 근거로 자동 배치하지 않는다(`waitBases`, 대기) — LNW Slim Slot BTN 15.6" 이 COSMIC UPRIGHT BTN 15.6" 로 가던 것. 메일은 그대로.
- 실데이터 다시 판정(쓰기 없이): 55C 결재 2건 → 55C · Amusnet 55J 3건 → 55J · KONAMI 75" → 대기. 하네스 approval-intake 53/53, mail-routing 126/126.

## ⏳ 결재 대기함 (2026-12-07)

- `box=todo`(결재 대기) · `todoreception`(수신 대기) · `todoviewer`(참조/열람 대기) · `upcoming`(결재 예정) — doclist 가 아니라 `/api/approval/<box>/all`(예정함만 `/api/approval/upcoming`). 그룹웨어 `routes.json` 의 renderByTodo 등으로 확인.
- ⚠️ `property` 를 주면 500 — 서버 기본 정렬(긴급 먼저). 행에 `myTurn`(대기함 true, 예정함 false).
- 결재함(`approve`)엔 결재한 것·할 것이 섞여 AI 가 "내 차례" 를 오답했다 — 결재 대기는 `todo` 로 볼 것. 검증 `tests/test_approval_wait_boxes.py` (`--live` 는 조회만).

## 📋 기안 복사 — 여러 줄 표·체크박스 (2026-12-10 사용자 신고 "행 추가 안된 것 같은데")

- 실측(Customer Approval Sheet, RD3-2610-007 → 복사): 품목 4줄 중 **첫 줄만** 들어가고, 체크가 원본(New·가승인·P1)이 아니라 **새 양식 기본값(정식승인·H2)** 으로 남았다.
- 원인 ① 읽기가 같은 머리글 값을 한 번만 담았다(`fields` 는 평평한 사전). ② 보기 화면 체크박스는 `input` 이 아니라 `<span data-type="checkbox">` 이고 **꺼진 것은 style 에 display: none** — `checks` 는 input 만 봐서 늘 비었다.
- 구조(작성 화면 실측): 여러 줄 표 `table#dynamic_tableN`, 첫 줄 `tr.copyRow1`(칸 `editorForm_N`), [행추가] `#plusN`·[행삭제] `#minusN`(마지막 줄 지움), 둘째 줄부터 `tr.copiedRow` 이고 칸 id 는 **`<줄번호>_<칸번호>`**(`1_2` = 둘째 줄 Item Code, `1_8_정식승인`, 고르기 `1_13`). [행추가] 는 jQuery click 처리기라 페이지 안 `el.click()` 으로 된다(⚠️ CDP 진짜 마우스는 창이 다른 창에 가려지면 — `visibilityState: hidden` — 조용히 빗나갔다).
- 고침(gw_bridge): `_apv_rows_checks(docBodyContent)` 가 체크 켜짐/꺼짐(`checkIds`)과 줄(`repeat`)을 읽고(문서 API HTML — 화면 그리기와 무관), `_DRAFT_JS` 3-c(체크 정확히 — 끄기까지)·3-d([행추가] 를 줄 수만큼 누르고 줄마다 `N_칸`)·4-a(여러 줄 표 첫 줄은 원본 id 값 그대로 — 머리글 짝짓기가 "New Update (Rev:)" 를 Rev 칸에 넣었다) 로 채운다. 줄을 다 못 만들면 알림에 "남은 줄은 직접". 검증 `py -3.11 -X utf8 tests/test_approval_copy_rows.py` 9/9(합성 HTML, 가짜는 eval_in_gw·click_in_gw). ⚠️ 백엔드 재시작 뒤에 듣는다 · ✅ 실제 작성 화면에서 확인(2026-12-10, dryRun — 저장 안 함): RD3-2610-007 → 4줄(132993~132996)·체크 New·가승인·P1·Rev 빈칸 모두 원본대로.
- 🖊 **(같은 날 2차 사용자 신고 "서명이 없네") 서명란도** — Customer Approval Sheet 의 Checked/Reviewed/Approved by 칸은 그림이 아니라 **이름 글자 칸**(editorForm_9~11·15~17)과 **날짜 칸**(`data-type="calendar"`, 6~8·12~14)이다. 머리글 짝짓기가 날짜 칸에 'Kortek'·'Date : 2026-09-23' 을 넣고 이름 칸은 비웠다 → 원본 HTML 의 **모든 editorForm_* 글자·날짜·고르기 값을 id 그대로**(`firstRowVals`, `_DRAFT_JS` 3-e) 옮기고, 그런 값이 있으면 머리글 짝짓기 값(`src.fields`)은 쓰지 않는다(사람·앱이 준 `fields` 는 그 뒤에 덮어 이긴다). 실제 작성 화면 dryRun 으로 날짜·이름 6명·공급업체 정보·4줄·체크 모두 원본대로 확인.
- 📅 **(같은 날 3차 사용자 요청 "날짜도 당일 날짜로") 날짜 칸은 오늘로** — 원본 날짜 칸(`data-type="calendar"`, `calendarIds`)에 값이 있으면 오늘 날짜를 원본과 같은 모양(`2026-12-10(목)`)으로, 빈 날짜 칸은 그대로. 끄기 `/gw/approval/copy` `dateToday:false`(gw_bridge `date_today`). 알림에 "날짜 칸 N개를 오늘로". 실제 화면 dryRun 확인(RD3-2610-007 날짜 7칸).
- 🧾 **(같은 날 4차 사용자 신고 "결재선 복사가 안됨") 결재선도 원본대로** — 새 기안은 양식 기본 결재선이라 사람이 달랐다(실측: 합의 이선표(제품품질파트) → 김민균(부품품질파트)). 원본 결재선은 문서 API `data.apprFlow.activityGroups` 에서 읽고(`apprGroups`), `_DRAFT_JS` 4-z 가 화면의 문서 모델을 [결재 정보] 를 누를 때 잡아(`model.set({currentDocBodyContent})` — ⚠️ **첫 번째** 것만, 창이 같은 열쇠로 복제본을 만든다) 결재선 **복사본**을 고쳐 `model.set({apprFlow})` 한다. ⚠️⚠️ 같은 객체를 고쳐 다시 넣으면 Backbone 이 깊은 비교로 '안 바뀜' 으로 봐 화면이 결재선·서명 칸을 다시 그리지 않는다(화면은 `listenTo(model,'change', changeApprFlowAndDocInfo)`). 기안자는 지금 사람, 원본과 같은 사람은 새 기안의 그 줄을 그대로. 서버 쓰기 없음(새 기안은 `availableUpdateDocMetaInfo` 가 거짓). 끄기 `apprLine:false`. ⚠️ fixed 창(`.layer_approval_line`)은 `offsetParent` 가 늘 null — 보임은 `getClientRects().length`. 실제 화면 dryRun 확인(결재 박성준·합의 이선표 넣음, 김민균 뺌). ⚠️ 그룹웨어 전용 크롬엔 탭이 **하나**라 복사 시험이 사람이 쓰던 화면을 이동시킨다 — 시험 전에 물을 것.
