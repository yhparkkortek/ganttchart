# 🔭 오픈소스 시너지 검토 (2026-10-19)

GitHub star 순위를 실측(`gh api repos/<owner>/<repo>`)해 100여 개 후보를 추린 뒤,
**이 앱의 실제 제약과 실제 약점**에 비춰 검토한 기록.

## 검토 기준 — star 수보다 이 3개가 먼저다

1. **번들러 없음 / 전역 스코프 / CDN `<script>`** — ESM 전용 패키지는 그대로 못 쓴다.
   `<script type="module">`로 받아 `window.X =`로 올리는 브리지가 필요하고, 그 스크립트는
   **비동기 로드라 로딩 순서 보장이 깨진다**(⚠️ 가장 중요한 규칙 위반). 후보마다 UMD/IIFE
   빌드 존재를 `curl -o /dev/null -w '%{http_code}'`로 실측했다.
2. **팀원 각자 개인 PC** — 백엔드가 안 떠 있을 수 있고, 수십 MB 모델 다운로드는 부담.
3. **최우선 방향(학습으로 업그레이드)** — "결정론 먼저, AI는 임계치 초과 시만"을 **더** 결정론
   쪽으로 밀어주는 것에 가점.

---

## ✅ Tier A — 도입 권장 (효과 큼 + 제약 충족)

### 1. pywinauto — 6,216★ (2026-10 활발)
**어디에**: `sap_bridge_32.py` (7,721줄)의 Windows 대화상자 자동화 전부.

지금은 `win32gui.EnumWindows` + `GetClassName == '#32770'` + `IsWindowVisible`/`IsIconic` +
`SendMessage(BM_CLICK)` + `WM_SETTEXT`를 **직접** 조립하고 있다. CLAUDE.md에 적힌 실패 이력이
전부 이 레이어다:

| 적어둔 실패 | pywinauto가 제공하는 것 |
|---|---|
| `저장(&S)` 니모닉 때문에 `== '저장'`이 빗나감 (`_norm_label`) | 컨트롤 텍스트 정규화 + `child_window(title_re=...)` |
| 최소화 창도 `IsWindowVisible`=True | `.is_visible()` / `.is_minimized()` 구분 |
| 파일이름 Edit을 y좌표로 찾다 검색 상자를 집음 | `control_type`/`auto_id` 기반 조회 |
| 주소줄(`ComboBoxEx32`)을 파일이름으로 오인 | 표준 `FileDialog` 래퍼 |
| ZMM019 인쇄 창이 `press()`를 블록 → 워치독 스레드 | `wait('ready', timeout=)` 상태 대기 |
| 트리 덤프 들여쓰기를 `GetParent`에서 뽑아야 했음 | `print_control_identifiers()` 내장 |

**가장 큰 이득은 덤프**다. `print_control_identifiers()`가 `/sap-dump-windows`를 대체하면서
**절대 식별자까지** 준다 — "새 SAP 화면은 녹화 매크로를 먼저 받을 것"이라고 적어둔 이유가
"덤프는 보이는 것만 준다"였는데, 그 격차를 메운다.

- 32비트 설치 OK — 순수 Python + `comtypes`, `py -3-32 -m pip install pywinauto`.
- **SAP GUI Scripting COM 경로는 건드리지 말 것.** 교체 대상은 `#32770` Windows 대화상자뿐.
- 점진 도입 가능: `_win_save_dialog_*` 한 함수부터. 실패 시 기존 `win32gui` 경로로 폴백.
- ⚠️ `kortek_backend.zip` 배포 + `kortek_backend.bat` 자동설치 목록에 추가해야 팀원 PC에서 동작.

### 2. es-hangul — 1,886★ (toss, 2026-08)
**어디에**: `js/26-gantt-search.js`, `js/22g-name-autocomplete.js`.

지금 검색은 전부 `String(v).toLowerCase().includes(kw)`, 이름 자동완성은
`p.name.indexOf(query) !== -1` — **한국어 앱인데 초성 검색이 없다.**

`ㅎㄱㄷ` → 홍길동, `ㅈㄱㅇ` → 전광판. Address Book + 자재그룹 618건 + 프로젝트명/모델명을
다루는 사내 앱에서 체감이 가장 큰 축소된 한 줄짜리 개선이다.

```js
// choseongIncludes('홍길동', 'ㅎㄱㄷ') === true
```
- ⚠️ **UMD 없음** (`dist/index.js`=CJS, `index.mjs`=ESM; `index.umd.js` 404 확인).
  → `<script type="module">import {choseongIncludes} from 'https://esm.sh/es-hangul@2.4.0';
  window.choseongIncludes = choseongIncludes;</script>` 브리지 필요.
  **비동기 로드이므로 호출부는 `window.choseongIncludes ? ... : fallbackIncludes(...)`로
  반드시 가드**할 것 — 없으면 로딩 레이스로 검색이 조용히 죽는다.
- 대안: 초성 변환만 필요하면 자체 구현 15줄(`0xAC00` 기반 `(code-0xAC00)/588`)로도 된다.
  es-hangul은 조사 처리(`josa`)·자모 분해까지 얹을 때 값어치가 생긴다.

### 3. oxlint — 23,108★ (2026-10 활발) — ✅ **2026-10-19 도입 완료**
**어디에**: `.claude/settings.json` PreToolUse 훅 (지금 `git commit` 뒤처짐만 막는 자리).

CLAUDE.md의 1순위 사고 유형이 **"리터럴 안 줄바꿈 하나로 파일 전체가 조용히 죽는다"** +
**"문법 오류가 없어 둘 다 조용히 넘어갔다"**다. 지금 방어선은 `node --check js/파일.js`
**수동 1개씩** 또는 브라우저 콘솔 일괄 파싱.

oxlint는 Rust 단일 바이너리, **zero-config**, 60,547줄 `js/*.js` 전체를 1초 이내 처리.
커밋 훅에 걸면 수동 단계가 사라진다.

**도입 결과 (실측)**:
- `.claude/hooks/precommit-oxlint.ps1` + `.claude/settings.json` PreToolUse 훅 + `.oxlintrc.json`.
- **63파일 0.6초**, 오류만 차단(경고는 통과). 미종료 템플릿 리터럴을 실제로 잡는 것 확인.
- ⚠️ **npx는 7.4초 — 커밋 훅으로 못 쓴다.** `node node_modules/oxlint/bin/oxlint`로 직접 호출해야
  0.6초. 그래서 개발 도구 전용 `package.json`(+`node_modules/` gitignore)을 두었다.
- ⚠️ **경고 427건 중 328건이 `no-unused-vars` 오탐** — 전역 스코프라 한 파일 안에선 모든 함수가
  "미사용"으로 보인다. 이 규칙을 끄지 않으면 훅을 쓸 수 없다. `no-useless-escape`(57),
  `no-unused-expressions`(18, `window.foo && window.foo()` 가드 관용구), `no-control-regex`(3,
  의도적 새니타이저)도 꺼서 **최종 경고 1건**으로 만들었다 — 남은 1건이 실제 버그다(아래).
- ⚠️ **PowerShell 훅의 한국어는 UTF-8 강제 필요** — 이 PC의 `[Console]::OutputEncoding`이
  cp949(ks_c_5601-1987)라서 그냥 두면 차단 메시지가 깨져 읽을 수 없다.
  `[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)`.
- 🐛 **첫 수확**: `js/04i-core-app-upload-utils-4.js`의 `rap-del` 키가 790행·806행에 **중복** —
  790행 핸들러가 완전히 죽어 있다(JS 객체 리터럴은 뒤가 이김).
- node v24.19.0 / npx 11.17.0 확인됨.
- 전역 스코프 교차 참조(함수가 사라져 NameError 나는 류)까지 잡으려면 ESLint `no-undef` +
  globals 목록 생성이 필요하다 — oxlint는 **문법/명백한 실수**까지가 현실적 범위.
  그래도 지금보다 확실히 낫고, 비용이 거의 0이다.
- 대안: Biome 25,974★ (포맷터 겸용이라 기존 코드 전체를 다시 쓸 위험 → **비권장**),
  ESLint 27,571★ (설정 비용 큼).

### 4. kiwipiepy — 408★ (bab2min, 2026-10 활발)
**어디에**: Phase 6 토픽 프로파일(`js/26`), Phase 8 오염 감지(`js/27`),
Phase 9 군집(`js/29`)의 "① 결정론적 키워드 추출 (AI 호출 없음)" 단계.

**star가 낮다고 건너뛸 후보가 아니다.** 비교군을 보면:
- KoNLPy 1,493★ — **2023-08 이후 푸시 없음 + JVM 필요** (팀원 PC 설치 부담).
- kiwipiepy는 C++ 코어 + 휠 배포, JVM 불필요, 활발히 유지보수 중. 실질적 현행 표준.

지금 Phase 9의 키워드 추출은 공백 토큰 기준이라 "전장품/전장품을/전장품의"가 다른 키로
갈린다. 형태소 분석이 들어가면 **AI 호출 없이** 군집 정확도가 오른다 —
"결정론 먼저, AI는 임계치 초과 시만"을 그대로 강화한다.
- 백엔드(64비트) 측 신규 엔드포인트로 두고, 프런트는 실패 시 기존 공백 토큰으로 폴백.
- ⚠️ 백엔드 미기동 PC에서도 동작해야 하므로 **필수 경로로 만들지 말 것.**

### 5. RapidFuzz — 4,170★ (2026-10 활발)
**어디에**: `_qaIntentSig`(`js/32-sap-capabilities.js:547`) 군집, Address Book 이름 중복.

현재 시그니처는 `불용어 제거 → sort → 상위 5개 join`으로 **완전일치 집합**이다.
"자재 재고 조회"와 "자재 재고 확인"은 다른 군집으로 갈라진다 — Phase 10이 보려는
"같은 종류 문제가 묶이는가"가 바로 여기서 새는 지점.

`token_set_ratio`로 **근접 시그니처를 2차 병합**하면 리포트 군집이 실제 문제 단위에 붙는다.
- 백엔드 64비트에만 설치(32비트 브릿지와 무관).
- JS만으로 하려면 `uFuzzy`(아래) 또는 자체 Levenshtein.

---

## 🟡 Tier B — 쓸 만하지만 작업량·판단 필요

| 라이브러리 | ★ | 어디에 / 판단 |
|---|---|---|
| **ECharts** | 67,539 | 주간 업무 보고 + Phase 10 이슈 리포트 대시보드. **전역 빌드 확인됨**(`echarts.min.js`) — 번들러 불필요. 지금 차트는 pptxgenjs 출력뿐이라 **화면용 차트가 없다**. 효과는 크지만 신규 UI라서 i18n(`_t`)·팔레트(`_cpApplyLive`)·모달 컨벤션 3종 대응 비용이 붙는다. |
| **Floating UI** | 32,753 | 필터 티어드롭 팝업(`js/10`)·모달 위치. UMD 확인됨. 지금 동작하므로 **새 팝업 만들 때만** 도입. |
| **uFuzzy** | 3,037 | 오타 허용 간트 검색. **IIFE 전역 빌드 확인됨** — Fuse.js(20,507★)는 7.x가 ESM 전용(`fuse.min.mjs`)이라 이 앱엔 uFuzzy가 더 맞다. es-hangul과 조합. |
| **tenacity** | 8,808 | 백엔드 재시도. Phase 4 재시도 엔진은 프런트(`js/25`)에 있고 백엔드엔 없다. ⚠️ **SAP 로그인·그룹웨어 로그인엔 절대 쓰지 말 것**(계정 잠금 — 재시도 금지 규칙). |
| **APScheduler** | 7,661 | `kortek_backend.py:1425`의 `while True` 스케줄러 루프. 지금 동작하고 요구가 단순해서 **교체 이득이 작다**. cron 표현식이 필요해질 때. |
| **DOMPurify** | 17,471 | **지금은 불필요.** 메일 원문/번역 렌더 경로(`js/14c:1375`, `1482`)를 확인했는데 `escapeHtml()`로 전부 escape 처리되어 있다. 메일 HTML을 **그대로 렌더하도록 바꿀 때만** 필요. |

---

## ❌ Tier C — 권장하지 않음 (star는 높지만 이 앱엔 안 맞음)

| 라이브러리 | ★ | 안 되는 이유 |
|---|---|---|
| **litellm** | 61,514 | **이미 직접 만들었다.** `js/14a`에 프로바이더 폴백(`_aiTryProviderCandidates`)·쿨다운(`ai_provider_cooldown_v1`)·사용량 원장(`gantt_ai_usage_v1`)이 다 있다. litellm은 백엔드 라이브러리라 **AI 호출을 백엔드로 옮겨야** 하는데, 팀원 PC에 백엔드가 안 떠 있을 수 있다. 순손실. |
| **FullCalendar** | 20,698 | `js/24-calendar-tab.js` 교체 = 팔레트·i18n·WBS 회색계조·간트 연동을 다시 붙여야 함. |
| **frappe/gantt** | 6,145 | 간트 코어(`04d`)·일정 재계산(`recalculateSchedules`)·Undo 구조공유·`.no-td` 오버레이와 맞물려 있어 교체 비용이 이득을 압도. |
| **Tabulator / AG Grid** | 7,786 / 15,641 | 표가 체크박스 **행 객체 참조 Set**·배경 재렌더·오버레이에 깊게 의존. 재작성 규모. |
| **Yjs** | 22,950 | CRDT는 동기화 서버가 필요. 이 앱은 Drive JSON 통째 PATCH 모델. 저장 구조 변경은 "먼저 물어볼 것" 범주. |
| **immer** | 28,988 | v11에 **UMD 없음**(404 확인). `js/04e`가 이미 증분 구조 공유 스냅샷을 한다. |
| **transformers.js** | 16,352 | 브라우저 임베딩으로 군집 품질은 오르지만 **모델 수십 MB 다운로드** — 팀원 PC·사내망 부담. kiwipiepy+RapidFuzz가 훨씬 가볍게 같은 문제를 민다. |
| **tui.calendar** | 12,695 | **archived** (2024-06). |
| **tippy.js** | 12,236 | **archived** (2024-05). Floating UI가 후속. |
| **SheetJS** | 36,341 | 이미 `xlsx-js-style`(SheetJS 포크)을 쓰는 중. |
| **htmx / Alpine.js** | 49,577 / 31,981 | 번들러 없는 앱에 잘 맞는 건 사실이지만, 60,547줄을 선언형으로 옮기는 것은 대규모 리팩터링. |

---

## 권장 순서

1. ~~**oxlint 훅**~~ — ✅ 2026-10-19 도입 완료.
2. **es-hangul 초성 검색** — 체감 가장 큼, 변경 범위 작음(가드 필수).
3. **pywinauto 점진 도입** — `_win_save_dialog_*` 한 함수 + 폴백 유지. SAP 작업 중 가장 많이
   깨지는 레이어라 누적 이득이 크다.
4. **RapidFuzz 시그니처 2차 병합** — Phase 10 군집이 실제로 묶이게.
5. **kiwipiepy** — 4번으로 부족할 때.


---

## 📧 (2026-11-21 사용자 요청) shxntanu/email-classifier — ❌ Tier C, 도입 비권장

**실측**(README·pyproject·`src/llm.py` 읽음): 58★ · MIT · Python 3.12 · Barclays 해커톤(2024) 출품작.
구조는 **Haystack `InMemoryBM25Retriever(top_k=1)` 로 팀 계층 JSON(`src/data/rag.json`) 한 노드를 집어
프롬프트에 넣고 Ollama `qwen:4b` 가 팀 id 하나를 돌려주는 RAG** 다. Celery+RabbitMQ 큐, IMAP 10초 폴링,
SMTP 전달. 신뢰도·점수·다중 라벨 **없음**(id 한 개), 한국어 처리 없음(README 가 "번역 파이프라인" 을 제안만),
README 의 "피드백으로 재학습" 은 **코드가 없다**(정적 모델 + JSON). `except` 가 미정의 변수를 읽는 등 오류 처리도 약하다.

**우리 앱과 겹치는 부분**: 이미 더 많이 하고 있다 — 후보 목록(색인 12개+토픽 요약·단계·단서) → AI 1회 → 상/중/하 +
근거인용 검증 + 결정론 근거층. 저쪽은 그 중 "후보 1개를 BM25 로 뽑아 LLM 에 묻기" 단계만 있다.
**안 맞는 부분**: 브라우저 vanilla JS + 각자 PC Flask 구조에 RabbitMQ·Celery·Ollama(GPU 없는 팀원 PC 에서 4B 모델)를
얹는 건 운영 부담만 늘린다. 한국어 메일이 대부분인데 모델·프롬프트가 영어 전용.

**가져올 수 있는 생각 하나**: 라우팅을 **계층**(팀 → 하위 팀 → 사람)으로 푼다는 점. 2026-11-21 진단
(`docs/mail-distribution-audit-2026-11-21.md`)의 결론 — 오배송의 대부분이 **같은 가족 안의 형제 모델** 사이에서 난다 —
과 같은 방향이고, 그래서 재편안이 "프로젝트(가족) → 모델(제품구분자)" 두 단계 판정을 택했다. 그 생각은 코드 없이도
가져온 것이라 라이브러리 도입은 필요 없다.

---

## 📧 (2026-11-21, 사용자 요청 "참조할 만한 오픈소스 찾아봐") 메일 배분 쪽 GitHub 재조사

실측 기준: GitHub 페이지·README·일부 소스를 직접 읽음(2026-11-21). "last commit" 은 페이지 텍스트에 안 보여 대부분 미확인.

| 후보 | 실측 | 판정 | 가져올 것 |
|---|---|---|---|
| **In-Reply-To / References 헤더 (JWZ 스레딩)** — [FreeDiscovery/jwzthreading](https://github.com/FreeDiscovery/jwzthreading) 15★ BSD, Python 2.7/3.4+ | 알고리즘의 핵심은 두 헤더다. 우리 백엔드는 지금까지 Message-ID 도 헤더도 안 넘겼다 | ✅ **생각만, 라이브러리 없이** — `kortek_backend.py _mail_ref_keys` 가 `refs`(Message-ID 해시 목록)를 내리고 js/74 `threadTarget` 이 기록의 `key` 와 맞춘다(**같은 날 구현**). 제목 정규화 스레드는 폴백 | 진짜 스레드 연결 |
| **[alfonsrv/mail-parser-reply](https://github.com/alfonsrv/mail-parser-reply)** 86★ MIT Python | 언어별 regex dict(`MAIL_LANGUAGES`) — **`ko` 있음**(`…님이 작성하였습니다:`, 보낸사람/보낸날짜/받는사람/제목/참조 Outlook 머리, 감사합니다 서명, `-----Original Message-----` 공용). 다만 ko 는 "untested" 표시 | 🟡 **Tier B** — 백엔드 `/fetch-mail` 에서 **최신 답장만** 잘라 `body` 로 내리면 AI 본문 2,000자가 인용 체인 대신 새 글로 채워진다(인용 검증·식별자 매칭 둘 다 정확도 ↑). 한국어 패턴은 우리가 보강해 PR 가능 | 답장 본문 분리 |
| [zapier/email-reply-parser](https://github.com/zapier/email-reply-parser) 529★ MIT | GitHub Ruby 포트, **영어만** | ❌ | — |
| [mailgun/talon](https://github.com/mailgun/talon) 1.4k★ Apache | `extract_from_plain` 은 ML 없이 돈다(인용 분리), 서명은 ML(`talon[ml]` = scikit-learn). 한국어 언급 없음 | ❌ 무겁고 한국어 미확인 — mail-parser-reply 가 같은 자리에 더 맞다 | — |
| [gniewkob/mAIl](https://github.com/gniewkob/mAIl) 0★ | 규칙 먼저 → 애매할 때만 로컬 Ollama. 규칙은 **코드**(`rule_engine.py`), SQLite 상태, JSONL 감사로그. 학습은 **사람이 승인하는 패치**(`quality_learning_cli` 가 제안만) | ❌ 코드 도입 아님. **설계 일치 확인용** — 우리 CLAUDE.md "사람 승인 후 적용"·js/74 "결정론 먼저" 와 같은 결론을 독립적으로 낸 사례 | 없음 |
| [fjacquet/mailtag](https://github.com/fjacquet/mailtag) 2★ MIT, Python 3.13, **Apple MLX 전용** | 발신자/도메인 규칙(JSON) → nomic 임베딩 centroid → Gemma 2차 의견. 사람이 폴더로 옮기면 **발신자 규칙이 자동 생성**(2회 일치 뒤) | ❌ 플랫폼(Apple Silicon) 불일치 | 💡 "사람이 옮기면 발신자 규칙이 생긴다" — 우리 `MailRoutes` 기록의 `correct` 를 발신자 규칙으로 승격하는 다음 단계 아이디어 |
| [71/oktjs](https://github.com/71/oktjs) 4★ Apache | Open Korean Text JS 포트, 의존성 0, **index.js 3.22MB**, UMD 여부 미확인 | ❌ 3MB 를 매 로드마다 — 식별자 매칭엔 형태소가 필요 없다(정규화 substring + 경계 검사로 충분) | — |
| [toss/es-hangul](https://github.com/toss/es-hangul) 1.9k★ MIT | ESM(`dist/`), `getChoseong`·`josa` | 🟡 기존 Tier A 그대로(초성 검색) — 메일 배분과는 무관 | — |
| 한국어 임베딩 — [dragonkue/multilingual-e5-small-ko](https://huggingface.co/dragonkue/multilingual-e5-small-ko)(118M·dim 384·Apache, Ko 평균 NDCG 0.689) · KoEn-E5-Tiny 37M · [HiEmbed_base_onnx](https://huggingface.co/InSpaceAI/HiEmbed_base_onnx_v1)(한컴, Apache) | CPU 수치 없음. 모델이지 코드가 아님 | 🟡 **Tier B(보류)** — 쓸 자리는 하나: 접어 둔 Phase 9 군집 감지를 **AI 호출 0회**(로컬 임베딩 + 코사인)로 되살릴 때. 형제 모델 구별엔 못 쓴다(같은 어휘) | 미분류 묶기 |

**결론**: 코드로 들여올 것은 **mail-parser-reply 하나**(백엔드, 선택), 생각으로 들여온 것은 **JWZ 두 헤더**(이미 구현)와 **교정→발신자 규칙 승격**(다음). 한국어 형태소·임베딩은 지금 문제(형제 모델 구별)에 효과가 없어 보류.

---

## 🔌 (2026-12-14, 사용자 요청 "이 파트에 필요한 좋은 오픈소스 찾아서 보완") 회로·PCB 뷰어 쪽 GitHub 조사

실측 기준: `gh api` 로 저장소 정보·README·소스를 직접 읽음(2026-12-14). 대상은 js/115(거버·드릴·PADS → 도면뷰어 js/94).

| 후보 | 실측 | 판정 | 한 일 |
|---|---|---|---|
| [tracespace/tracespace](https://github.com/tracespace/tracespace) 958★ MIT — 거버·드릴 → 실물 같은 보드 SVG(pcb-stackup v4) | **작가가 무기한 중단 선언**(v5 사실상 종료, v4 는 남겨 둠). v4 는 Node 스트림 기반이라 번들러 없는 이 앱에선 esm.sh 폴리필에 기대야 한다 | ✅ (2026-12-15 사용자가 시험 허용) **실물 보기로 붙임** — esm.sh 변환판은 깨지고(`Class constructor`), unpkg `dist/pcb-stackup.min.js`(UMD)는 된다. 실측: Stellar Altium 거버 14층 0.34초·보기 좋음 / 사내 옛 PADS 거버는 그쪽 이름 추측이 전부 'drawing' 이라 빈 판, 우리 분류를 넘겨도 **외곽 레이어가 없어** 도면 테두리까지 판으로 그려 엉터리 → 외곽 있는 자료에만 단추 | ✅ **표만 가져옴**: `whats-that-gerber/lib/layer-types.js` 의 CAD 별 거버 이름 규칙(Eagle 구·CAM·OSH Park·PCBNG · OrCAD · gEDA · DipTrace · Altium 기구층)을 js/115 `PCB_LAYER_NAME_RULES`(데이터)로 옮겨 적음 — 코드는 안 가져옴, 출처·라이선스 주석. `LAYER_KINDS` 가 못 가린 이름만 본다. 확장자도 js/115 `VIEW_EXT`·js/94 `pcb` 종류에 같이 |
| [openscopeproject/InteractiveHtmlBom](https://github.com/openscopeproject/InteractiveHtmlBom) 4.7k★ MIT — KiCad·EasyEDA·Eagle·Allegro 플러그인(파이썬) | PCB 편집기 안에서 도는 플러그인이라 직접은 못 쓴다 | ✅ **생각만** — BOM 줄 ↔ 보드 부품 밝히기·넷 밝히기는 이미 같은 방식(js/94 `pcbSel`). **앞/뒤 보기**를 가져옴 | 도면뷰어 PCB 줄에 `윗면 · 아랫면 · 양면` (면이 있는 레이어만 바꾸고 페이스트·패드마스터·조립도는 처음 상태, `sheet.pcbSide`). ⚠️ iBOM 처럼 아랫면을 **거울로 뒤집지는 않는다**(핀·치수 좌표 계약이 늘 같은 방향이라) |
| [theacodes/kicanvas](https://github.com/theacodes/kicanvas) 1.2k★ MIT — KiCad `.kicad_pcb/.kicad_sch` 웹 뷰어 | 웹 컴포넌트. NAS `1.GAME` 조사에서 **KiCad 파일이 한 개도 없었다**(PADS·OrCAD·Altium 출력뿐) | ⏸ 필요해지면 — 회로도 뷰어로는 가장 좋은 후보지만 지금 회사 파일엔 쓸 곳이 없다 | — |
| [SunboX/altium-toolkit](https://github.com/SunboX/altium-toolkit) 14★ — 네이티브 Altium `.SchDoc/.PcbDoc` 를 브라우저에서 읽고 SVG 로 | **GPL-3.0-or-later**(상용 라이선스 별도), 2026-05 생성·활발, 별 적음 | ⚠️ **도입 전 사람 결정 필요** — Altium 원본 회로도를 연결 프로그램 없이 볼 수 있는 유일한 후보지만, 라이선스(공개 저장소에서 불러 쓰는 형태)와 성숙도를 판단해야 한다 | — |
| [OpenBoardView/OpenBoardView](https://github.com/OpenBoardView/OpenBoardView) 2.0k★ — 수리용 보드뷰(.brd/.bdv/.fz…) 네이티브 프로그램 | C++ 데스크톱. PADS `.pcb` 는 안 읽는다 | ❌ 앱에 못 넣음 — 보드뷰 파일을 받으면 **연결 프로그램 후보** | — |
| [firechip/pads-layout-parser](https://github.com/firechip/pads-layout-parser) 4★ — PADS ASCII 넷리스트 파서 | 넷리스트만, 별 적음 | ❌ js/115 가 이미 데칼·배치·넷·배선까지 읽는다 | — |
| [SunboX/gerber-toolkit](https://github.com/SunboX/gerber-toolkit)·kicad-toolkit 2★ | 같은 작가, GPL | ❌ | — |

**결론**: 들여온 것은 **거버 이름 표(tracespace, MIT — 데이터만)** 와 **앞/뒤 보기(iBOM — 생각만)**. 렌더러·파서 라이브러리는 들이지 않았다 —
tracespace 는 작가가 손을 놓았고 실제로 돌려 볼 수 없었으며, altium-toolkit 은 라이선스를 사람이 정해야 한다.
검증 `node tests/pcb-viewer.test.js` 56/56(이름 규칙 17종 — 표를 끄면 실패하는 것까지 확인) · `tests/pcb-viewer.html` 45/45 · bom-placement 214/214 · other-project 37/37.

## 🎓 AI 문답 학습 도구 조사 (2026-12-27)

사용자 요청 "학습을 위한 좋은 오픈 소스". 별·라이선스·최근 갱신은 그날 GitHub/npm 에서 직접 확인. 기준은 이 앱 제약(번들러 없음·팀원 PC 에 서버를 새로 안 깖·프롬프트는 사람 승인 뒤 적용).

| 도구 | 별·라이선스 | 무엇 | 판단 |
|---|---|---|---|
| [promptfoo](https://github.com/promptfoo/promptfoo) | 28.9k · MIT(2026-03 OpenAI 가 인수, 저장소는 MIT) | 질문·정답 표를 두고 프롬프트·모델을 바꿀 때마다 자동 채점 | 🟢 **1순위** — 개발 PC 에서만 쓰면 되고 앱에 넣을 게 없다. 깊은 답(js/142)의 프롬프트를 바꿀 때 전후 비교. 실제 자료가 든 시험 파일은 저장소 밖에 |
| [ace-agent/ace](https://github.com/ace-agent/ace) | 1.5k · Apache-2.0 (ICLR 2026) | 실패에서 교훈 한 줄을 뽑아 '작전 노트'에 더하기·빼기 | 🟢 생각만 — 우리 이슈 기록(Phase 10) → 교훈 후보 → 사람 승인 → 프롬프트 지침 한 줄. 코드는 안 들임(더하기만 하고 합치기는 약하다는 외부 리뷰) |
| [gepa](https://github.com/gepa-ai/gepa) · [DSPy](https://github.com/stanfordnlp/dspy) | 8.0k · 39.7k, MIT | 틀린 예를 읽고 프롬프트를 스스로 고침 | 🟡 나중 — 채점할 정답 묶음(위 promptfoo)이 먼저 있어야 한다. 파이썬 |
| [semantic-router](https://github.com/aurelio-labs/semantic-router) | 4.1k · MIT | 예시 질문과의 유사도로 길 고르기 | 🟢 생각만 들여옴 → `tools/qa-gap-finder.js`(아래). 파이썬 전용이라 코드는 못 씀 |
| [MiniSearch](https://github.com/lucaong/minisearch) | 6.3k · MIT · UMD 있음 | 브라우저 글 찾기(BM25) | 🟡 앱 자료 찾기(js/108)를 바꿀 만하지만 지금 병목이 아니다 |
| [transformers.js](https://github.com/huggingface/transformers.js) + e5-small | 16.5k · Apache-2.0 | 뜻으로 찾기(임베딩) | 🟡 보류 — 모델 118MB(8비트), 한국어 소형판도 38~150MB |
| [model2vec](https://github.com/MinishLab/model2vec) 다국어판 | 2.3k · MIT | 가벼운 임베딩 | ❌ 다국어 모델이 512MB |
| [Langfuse](https://github.com/langfuse/langfuse)·[Phoenix](https://github.com/Arize-ai/phoenix) | 39k · 12.8k | 호출 기록·평가 서버 | ❌ 서버를 따로 돌려야 하고 사내 메일이 그 서버에 쌓인다 |
| [mem0](https://github.com/mem0ai/mem0) | 71k · Apache-2.0 | 대화에서 사실을 기억 | ❌ 저장은 하지만 교정에서 배우지는 않는다. 우리는 이미 `WorkMemory` 가 있다 |

**실측 — 유사도로 길을 정해도 되나**: 쌓인 질문 3,042개(이름·숫자는 가림, 글자 2~3개 묶음 TF-IDF)에서 가장 비슷한 질문이 같은 답 함수로 가는 비율은 유사도 0.6↑ 68% · 0.7↑ 75% · **0.8↑ 80%**. 다섯에 하나가 틀리므로 **자동 판정엔 못 쓴다**. 대신 "비슷한 말은 바로 답하는데 이것만 AI 로 가는" 질문을 뽑는 데는 잘 듣는다(그날 11건 확인).

### 시중 에이전트의 학습법 (2026-12-27, 각 회사 글)

공통 고리: 실패 모으기 → 비슷한 것끼리 묶기 → 고칠 안 만들기 → **사람 승인** → 시험 통과 후 배포. 모델 자체를 다시 학습하는 곳은 Cursor 정도다.

| 제품 | 배우는 법 | 출처 |
|---|---|---|
| Cursor | 제안을 받았나 버렸나를 신호로 모델을 자주 다시 학습 | https://cursor.com/blog/tab-rl · https://cursor.com/blog/real-time-rl-for-composer |
| Intercom Fin | 못 푼 질문을 묶어 넣을 자료를 제안, 배포 전 모의 대화 | https://www.intercom.com/help/en/articles/8890980-how-to-optimize-fin |
| Decagon | 모의 대화로 틀린 곳을 찾아 고치고 사람이 승인 | https://decagon.ai/blog/autopilot |
| Sierra | 채점 AI 가 모든 대화를 검토 | https://sierra.ai/jp/blog/agent-monitoring |
| Devin | 지적에서 배울 내용을 제안, 사용자가 승인 | https://docs.devin.ai/product-guides/knowledge.md |
| Anthropic | 실제 실패로 평가 문제를 만든다 | https://anthropic.com/engineering/demystifying-evals-for-ai-agents |

우리에게 들인 것: 교훈 노트(Devin 방식)·자동 채점(Sierra 방식). 다음 후보: 낮은 점수 답을 자동으로 묶기, 정답을 정해 둔 시험 묶음.
