/* ============================================================================
   📔 일일 업무보고 — 1단계 (2026-11-04)
   설계: docs/daily-report-design.md  ← 왜 이렇게 만들었는지는 전부 거기에 있다

   1단계 범위
     · 내 하루치 쓰기/고치기 (공용 모달 — 어디서든 열린다)
     · 팀 하루 보기 + 미작성 표시 (사이드바 `daily` 탭)
     · AI 사다리 **1단**: 메일 분석이 이미 써 둔 `[핵심내용]`/`[To do]` 를 꺼내 초안을 채운다
       → **AI 호출 0회.** 비싼 추론은 메일이 들어올 때 이미 했다(실측: 메일 유래 행의
         99.7% 가 그 서식을 갖고 있다). 다시 추론할 게 아니라 꺼내 쓴다.
   1단계가 **안 하는 것**: AI 호출(2단) · 텔레그램 입력(3단) · 기간 조회 · 엑셀 · 주간보고 연동

   ⚠️ 저장은 **사람 × 날짜 = 파일 하나**다. 한 파일에 쓰는 사람이 한 명뿐이라
      "여러 사람이 같은 파일을 읽고-고쳐-통째로 쓰기"가 구조적으로 불가능하다
      (2026-11-04 project_index 유실 사고의 전제를 없앤다).
   ⚠️ 메일 유래 판정은 **표식(`_mailRaw`·`＊AI📧`·`_담당구분`)이 아니라 칸 내용**으로 한다 —
      같은 날 그 표식들이 실제로 전부 날아간 사고를 봤다(칸 내용만 살아남았다).
============================================================================ */
(function () {
    'use strict';

    var T = function (ko, en) { return window._t ? window._t(ko, en) : ko; };
    var esc = function (s) { return window.escapeHtml ? window.escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s); };
    // 💊 칩·드롭다운 모양은 앱 공용 한 벌(js/04a) — 그 파일 없이 도는 node 하네스에선 빈 스타일.
    function uiPill(on) { return window._uiPillStyle ? window._uiPillStyle(on) : ''; }
    function uiSel(a) { return window._uiSelectStyle ? window._uiSelectStyle(a) : ''; }
    var toast = function (m, k, ms) { if (window.showToast) window.showToast(m, k || 'info', ms || 4000); };

    // ══════════════════════════════════════════════════════════════════════
    // 1. 데이터(카탈로그) — 코드에 박지 않는 것
    // ══════════════════════════════════════════════════════════════════════

    /** 일 종류. `exempt`=true 면 그날은 보고할 일이 없다(3단계 미작성 알림에서도 면제). */
    window.DAILY_DAY_TYPES = window.DAILY_DAY_TYPES || [
        { key: 'work',     ko: '근무',  en: 'Work',     exempt: false },
        { key: 'leave',    ko: '휴가',  en: 'Leave',    exempt: true  },
        { key: 'half',     ko: '반차',  en: 'Half-day', exempt: false },
        { key: 'trip',     ko: '출장',  en: 'Trip',     exempt: true  },
        { key: 'training', ko: '교육',  en: 'Training', exempt: true  }
    ];

    /** 입력 칸. 늘리려면 여기 한 줄. `src`=auto 는 간트에서 초안이 채워지는 칸. */
    window.DAILY_FIELDS = window.DAILY_FIELDS || [
        // `itemKey` = **업무 하나**에서 쓰는 칸 이름(2026-11-05: 보고는 업무별로 쪼갰다).
        //  ⚠️ `done` 만 이름이 다르다 — 항목에 이미 `note` 로 들어가 있던 칸이라
        //     이름을 바꾸면 **옛 보고의 글이 통째로 안 보인다.**
        // 🔤 [2026-12-18 사용자 요청 "오늘 한 일 = 한일, 해야 할 일 = 할일 — 가려지지 않게"] 칸 이름을 짧게(쓰기 창 라벨 칸이 좁아 5글자가 잘렸다). 저장 열쇠(`itemKey`)는 그대로.
        { key: 'done',  itemKey: 'note',  ko: '한일',   en: 'Done',  src: 'auto',  rows: 3 },
        { key: 'next',  itemKey: 'next',  ko: '할일',   en: 'To do',       src: 'human', rows: 2 },
        { key: 'issue', itemKey: 'issue', ko: '막힌 일',      en: 'Blockers',    src: 'human', rows: 2 }
    ];

    window.DAILY_POLICY = window.DAILY_POLICY || {
        dueAt: '17:00',          // 3단계 알림이 쓸 마감 — 지금은 화면 안내에만 쓴다
        autoOpenModal: false,    // ⚠️ 켜면 프로젝트 목록 자동열기(STORAGE_POLICY)와 팝업이 겹친다
        draftKey: 'gantt_daily_draft_v1',
        keepMonths: 24,
        // 📎 첨부 — 한계값은 전부 여기(코드에 박지 않는다)
        fileMaxMB: 20,           // 한 파일 상한. 텔레그램 봇 내려받기도 20MB 가 천장이다
        filesMax: 12,            // 한 보고당 개수 상한
        imgMaxPx: 2000           // 사진은 긴 변을 이만큼으로 줄여 올린다(0 = 원본 그대로)
    };

    /**
     * 🗂 여러 프로젝트 훑기 — 한계값은 전부 여기(코드에 박지 않는다).
     *
     * ⚠️ 간트는 **지금 열린 프로젝트 하나**만 메모리에 있다. 그런데 사람은 여러 개를 맡는다
     *    (실측: 개발3팀 12건 중 5건이 한 사람 앞). 열린 것만 보면 나머지 업무가 **오류 없이**
     *    빠진다 — 사람은 "오늘 한 게 없네" 로 읽는다.
     * ⚠️ 싼 일이 아니다(실측 1.26MB·130ms/건, 팀 전체 22MB). 그래서
     *    ① 모달은 **열린 프로젝트로 먼저 그리고** 나머지는 뒤에서 채운다
     *    ② 파일마다 `updated_at` 로 캐시한다(안 바뀌었으면 다시 안 읽는다)
     *    ③ 한 건씩 차례로 읽는다(한꺼번에 던지면 NAS 가 느려진다).
     */
    window.DAILY_SCAN = window.DAILY_SCAN || {
        otherProjects: true,     // 끄면 지금까지처럼 열린 프로젝트만 본다
        maxProjects: 90,         // 한 번에 훑을 프로젝트 수 상한 (2026-12-15: 30 이라 진행 중 53개 중 22개가 프로젝트 현황에 말없이 안 나왔다)
        myTeamOnly: true,        // 남의 팀 폴더는 어차피 ACL 로 막힌다(407)
        skipCompleted: true,     // 끝난 프로젝트는 오늘 일이 없다
        // 🙋 **내가 들어 있는 프로젝트만** 후보로 쓴다.
        //   ⚠️ 색인의 `assignee`(프로젝트담당자)만 보면 내가 **HW담당자로만** 들어간 프로젝트를
        //      놓친다 — 색인엔 역할별 담당자가 없다. 그래서 파일을 열어 `projectMeta` 로도 본다.
        //      (실측: 개발3팀 12건 중 내가 든 건 5건, 전부 프로젝트담당자였다. 그래도 역할만
        //       맡은 경우를 색인으로는 알 수 없으므로 확인은 파일에서 한다.)
        //   ⚠️ 끄면 팀의 모든 프로젝트 업무가 후보에 뜬다(실측 170건 중 154건이 남의 일이었다).
        onlyMyProjects: true,
        maxCandidates: 80,       // 후보 목록에 한 번에 보일 수 상한(여러 프로젝트가 섞인다)
        // 📅 [2026-11-26 사용자 요청 "일일보고에 오늘 소팅된 업무가 많다 — 기간이 걸린 모든 업무가 아니라 **시작일(메일 수신일)만**"]
        //    후보에 드는 기준. 'start' = 그 날짜(기간이면 그 기간 안)에 **시작한** 업무만(기본). 'overlap' = 예전처럼 기간이 걸치기만 해도 든다.
        //    ⚠️ 메일에서 들어온 행은 시작일이 곧 메일 수신일이라 "그날 들어온 일" 이 된다. 시작일이 비어 있으면 완료일로 대신한다.
        matchBy: 'start'
    };

    window.DAILY_PATHS = window.DAILY_PATHS || {
        root: 'App_Config/DailyReport',
        roster: 'App_Config/DailyReport/_roster.json',
        // ⚠️⚠️ 월 폴더는 `2026_11` — **밑줄이다, 하이픈이 아니다.** 실측(2026-11-04):
        //    구버전 백엔드의 `nas_dsm.ensure_folder` 가 DSM 에 `name` 을 평문으로 보내서
        //    **숫자로 시작하는 폴더 이름이 거부된다**(`2026`·`202611`·`2026-11` 전부
        //    "파일 작업 인자가 잘못되었습니다", `2026_11`·`testfolder` 는 통과).
        //    게다가 `ensure_folder` 는 **이미 있는 폴더에도 매번 CreateFolder 를 부르고**
        //    DSM 이 414(이미 있음) 대신 인자 오류를 주므로, 한 번 만들어 둬도 계속 막힌다.
        //    → `nas_dsm.py` 는 고쳤지만(`name` 을 JSON 배열로) 그건 **백엔드 재시작 뒤**에 듣는다.
        //      밑줄 이름은 **고치기 전/후 둘 다** 되므로 재시작을 기다리지 않아도 된다.
        month: function (ymd) { return window.DAILY_PATHS.root + '/' + String(ymd).slice(0, 7).replace('-', '_'); },
        file: function (ymd, key) { return window.DAILY_PATHS.month(ymd) + '/' + ymd + '__' + key + '.json'; },
        // 📎 첨부 **바이트는 보고 JSON 밖**에 둔다 — 메일 원문을 밖으로 뺀 js/54 와 같은 이유다.
        //    JSON 에 base64 로 넣으면 한 사람 하루 파일이 수 MB 가 되고, 그만큼이
        //    "읽고‑고쳐‑통째로 쓰기" 한 번에 날아갈 양이 된다(2026-11-04 색인 유실의 모양).
        // ⚠️ 폴더 이름은 `files` — **글자로 시작한다.** 날짜로 폴더를 만들면
        //    위 월 폴더 주석의 그 함정(숫자로 시작하는 폴더는 DSM 이 거부)을 다시 밟는다.
        //    그래서 폴더는 한 달에 하나뿐이고, 파일 이름에 날짜·계정을 싣는다.
        filesDir: function (ymd) { return window.DAILY_PATHS.month(ymd) + '/files'; },
        fileRel: function (ymd, key, safeName) {
            return window.DAILY_PATHS.filesDir(ymd) + '/' + ymd + '__' + key + '__' + safeName;
        },
        /** NAS 가 받아들이는 이름으로 눕힌다. 확장자는 지킨다(종류 판정이 이름을 본다). */
        safeName: function (name) {
            var n = String(name || '').replace(/[\\/]+/g, '_').replace(/[\x00-\x1f]/g, '')
                      .replace(/["*:<>?|]/g, '_').replace(/^\.+/, '').trim();
            if (!n) n = 'file';
            if (n.length > 90) {                       // 긴 이름은 확장자를 살려 두고 자른다
                var dot = n.lastIndexOf('.');
                var ext = (dot > 0 && n.length - dot <= 12) ? n.slice(dot) : '';
                n = n.slice(0, 90 - ext.length) + ext;
            }
            return n;
        },
        parse: function (name) {            // `2026-11-04__yhpark.json` → {ymd, key}
            var m = String(name || '').match(/^(\d{4}-\d{2}-\d{2})__(.+)\.json$/);
            return m ? { ymd: m[1], key: m[2] } : null;
        }
    };

    // ══════════════════════════════════════════════════════════════════════
    // 2. 날짜 / 신원
    // ══════════════════════════════════════════════════════════════════════

    function ymd(d) {
        d = d || new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    // 요일 이름은 **데이터**로 — 코드에 한글만 박아 두면 영문 모드에서 `2026-11-05 (목)` 이 남는다.
    var DAY_NAMES = { ko: ['일', '월', '화', '수', '목', '금', '토'],
                      en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
    function dayLabel(s) {
        var d = new Date(s + 'T00:00:00');
        var names = DAY_NAMES[window._currentLang === 'en' ? 'en' : 'ko'];
        return s + ' (' + names[d.getDay()] + ')';
    }
    window._dailyYmd = ymd;

    /** `M/D` — 후보 카드에 짧게 기간을 보여줄 때만 쓴다(날짜 없으면 ''). */
    function md(ts) {
        if (!ts) return '';
        var d = new Date(ts);
        return (d.getMonth() + 1) + '/' + d.getDate();
    }

    // 🪪 NAS 계정 id — 파일 이름의 **유일한** 근거. 한 번 확인하면 들고 있는다.
    var _acct = null;

    /**
     * 파일 이름에 쓸 내 키 — **NAS 계정 id**. 모르면 **빈 문자열**(쓰지 않는다).
     *
     * ⚠️⚠️ [2026-11-05 실측 사고] 전엔 `window.currentUserName` 을 썼다. 그건 **표시용 이름**이라
     *   ① NAS 신원 확보가 늦거나 실패하면 `'비로그인 (로컬)'` 이 그대로 들어오고
     *   ② js/09 로 사람이 넣은 **한글 실명**('박용훈', '로컬 사용자 (PC)')이 들어온다.
     *   둘 다 아래 ascii 치환에서 **전부 깎여** 빈 문자열이 되고, 예전 코드는 그걸
     *   `'unknown'` 으로 떨어뜨렸다 → 파일이 `<날짜>__unknown.json` 하나가 되어
     *   **팀원 전원이 한 파일을 함께 쓴다.** 이 설계의 단 하나뿐인 불변식
     *   ("한 파일에 쓰는 사람은 한 명")이 조용히 깨지는 모양이고,
     *   그게 바로 11-04 에 `project_index.json` 을 날린 그 모양이다.
     *   → 근거는 `window._nasAccount`(js/57 이 `/nas/status` 에서 받아 드러낸다) 하나.
     *     **모르면 'unknown' 으로 떨어지지 않고 빈 값을 주고, 쓰기 쪽이 거부한다.**
     */
    /** 계정id 로 쓸 수 있게 눕힌다. ⚠️ 주소록에서 메일로 추정할 때도 **같은 함수**를 쓴다 —
     *  두 벌이면 `Y.Park` 과 `y-park` 처럼 갈라져 같은 사람이 두 줄로 보인다. */
    function keyClean(raw) {
        return String(raw || '').trim().toLowerCase()
            .replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
    }
    window._dailyKeyClean = keyClean;

    function myKey() {
        // 👤 [2026-11-09] 사람이 **고른** 신원이 맨 먼저다(js/64, 회의실 발표용 전환).
        //    ⚠️ 이 값이 일일보고 **파일 이름**을 정한다 — 잘못 두면 남의 파일에 쓴다.
        //       그래서 js/64 는 고른 사람을 헤더에 늘 띄우고, 안 골랐으면 그것도 띄운다.
        return keyClean(window._appUserKey || _acct || window._nasAccount || '');
    }
    window._dailyMyKey = myKey;

    /**
     * NAS 계정을 확보한다(1회·캐시). **쓰기·초안·화면 전에 반드시 await.**
     * 어댑터가 부팅 때 못 받았을 수 있다(백엔드가 그 순간 재시작 중이면 실제로 그렇다 — 실측).
     * 그래서 여기서 한 번 더 묻는다. 그래도 모르면 빈 문자열을 돌려준다(막는 건 부르는 쪽).
     */
    window.dailyEnsureIdentity = async function () {
        if (myKey()) return myKey();
        try {
            var r = await fetch('http://127.0.0.1:5000/nas/status?_cb=' + Date.now(), { cache: 'no-store' });
            var s = await r.json();
            if (s && s.ok && s.user) {
                _acct = String(s.user);
                if (!window._nasAccount) window._nasAccount = _acct;
            }
        } catch (e) {
            console.warn('[일일보고] 계정 확인 실패:', e.message);
        }
        return myKey();
    };

    /** 쓰기 직전 관문 — 계정을 모르면 **쓰지 않는다**. */
    function requireKey() {
        var k = myKey();
        if (!k) {
            throw new Error(T('내 계정을 알 수 없어 저장하지 않았습니다 — NAS 에 로그인됐는지 🔑 설정에서 확인하고 새로고침해주세요.',
                              'Not saved: your account is unknown. Check the NAS login (🔑 settings) and reload.'));
        }
        return k;
    }
    window._dailyRequireKey = requireKey;

    /** 📔 일일보고는 **NAS 에 직접** 쓴다(`window.nasAppFile` → `/nas/app/*`).
     *  그래서 따져야 할 건 "저장소 모드가 nas 인가"가 아니라 **그 길이 깔려 있는가**다.
     *
     *  ⚠️ [2026-11-06 사용자 신고 "미러에서 동작 안 한다"] 전엔 `_storageMode() !== 'nas'`
     *     로 막아 **미러 모드까지 같이** 막혔다. 미러는 쓰기가 Drive+NAS 라 `/nas/app/*` 가
     *     그대로 열려 있는데도(실측: 미러 모드에서 `window.nasAppFile` 이 살아 있다)
     *     토스트만 띄우고 모달이 안 열렸다. 정작 막아야 하는 건 **drive 모드**다 —
     *     거기선 js/57 이 `nasAppFile` 을 만들기 **전에** return 하므로(js/57 의 MODE 분기)
     *     부르는 순간 `undefined.get` 으로 터진다.
     *  ⚠️ "NAS 에 지금 닿는가"는 여기서 묻지 않는다 — `dailyEnsureIdentity()` 가
     *     `/nas/status` 의 `ok` 로 이미 가린다. 그래서 NAS 가 안 닿는 곳(집)에서는
     *     **여전히, 그러나 제 사유를 말하며**("내 계정을 알 수 없어…") 막힌다.
     */
    function storageReady() { return !!window.nasAppFile; }
    window._dailyStorageReady = storageReady;

    function storageWhyBlocked() {
        var m = (window._storageMode ? window._storageMode() : '');
        return m === 'drive'
            ? T('일일 노트는 사내 NAS 에 저장됩니다 — 지금은 ☁️ 구글 드라이브 모드라 쓸 수 없습니다.',
                'Daily report is stored on the in-house NAS — not available in Google Drive mode.')
            : T('일일 노트를 쓸 NAS 경로가 준비되지 않았습니다.',
                'The NAS path for the daily report is not ready.');
    }

    // ══ 📒 명단은 **주소록에서 저절로** 만들어진다 (2026-11-05 요청) ═══════════
    //  "팀원이 전부 기본으로 보여줘야 함" · "텔레그램 chat id 는 주소록에 이미 적었다".
    //  맞다 — 같은 값을 두 곳에 적게 하면 **한쪽은 반드시 낡는다.** 주소록이 원본이고
    //  `_roster.json` 은 **거기 없는 것만** 든다(📣 담당·사용 안 함·별칭·계정id 교정).
    //
    //  실측(2026-11-05, 실제 주소록 394명):
    //   ⚠️ 주소록은 **전사**다 — 부서로 거르지 않으면 남의 팀 380명이 전부 '미작성'으로 뜬다.
    //   ⚠️ 이름이 부서와 같은 행은 사람이 아니라 **그룹 메일 주소**다(`개발3팀`).
    //   ⚠️ 계정id 는 **메일 @ 앞부분**으로 본다 — 메일·그룹웨어가 같은 체계라는 건 이미
    //      확인된 전제이고(docs/groupware.md), NAS 계정도 같다(실측: 박용훈 → `yhpark`,
    //      이 PC 의 `window._nasAccount` 와 일치). **한 명으로 확인한 규칙**이므로,
    //      틀렸을 때 조용하지 않도록 하루 보기가 **명단에 없는 작성자도** 같이 보여 준다.
    window.DAILY_ROSTER_SRC = window.DAILY_ROSTER_SRC || {
        teamField: 'dept',          // 주소록의 부서 칸
        mailField: 'email',
        tgField: 'telegramId',      // 사람이 이미 적어 둔 텔레그램 chat id
        /** 사람이 아닌 행(그룹 주소)인가. */
        isGroupRow: function (p) {
            var n = String((p && p.name) || '').trim();
            var d = String((p && p.dept) || '').trim();
            return !n || (!!d && n === d);
        }
    };

    function addrRows() {
        var ab = (window.tabData && window.tabData.addressBook);
        if (!Array.isArray(ab) || !ab.length) {
            try { ab = (window.AddressBook && window.AddressBook.load) ? window.AddressBook.load() : []; }
            catch (e) { ab = []; }
        }
        return Array.isArray(ab) ? ab : [];
    }

    function keyFromMail(mail) {
        return keyClean(String(mail || '').split('@')[0]);
    }

    /** 내 팀 — 주소록에서 내 계정으로 찾는다. 못 찾으면 명단 파일에 적힌 값. */
    function myTeam(filed) {
        var k = myKey();
        if (k) {
            var rows = addrRows();
            for (var i = 0; i < rows.length; i++) {
                if (keyFromMail(rows[i] && rows[i][window.DAILY_ROSTER_SRC.mailField]) === k) {
                    return String(rows[i][window.DAILY_ROSTER_SRC.teamField] || '').trim();
                }
            }
        }
        var mine = (filed || []).filter(function (m) {
            return m && String(m.key || '').toLowerCase() === k;
        })[0];
        return (mine && String(mine.team || '').trim()) || '';
    }

    /** 주소록 → 우리 팀 사람들. 팀을 모르면 **아무도 안 넣는다**(전사 394명을 띄울 순 없다). */
    window.dailyRosterFromAddressBook = function (team) {
        var S = window.DAILY_ROSTER_SRC;
        var t = String(team || '').trim();
        if (!t) return [];
        var out = [];
        addrRows().forEach(function (p) {
            if (!p || S.isGroupRow(p)) return;
            if (String(p[S.teamField] || '').trim() !== t) return;
            var k = keyFromMail(p[S.mailField]);
            if (!k) return;                       // 메일이 없으면 파일 이름을 못 만든다
            out.push({
                key: k, name: String(p.name || '').trim(), team: t,
                aliases: [], tgChatId: String(p[S.tgField] || '').trim(),
                active: true, fromAddr: true
            });
        });
        return out;
    };

    /**
     * 명단 파일 + 주소록을 합친다.
     * ⚠️ **사람이 적은 값이 이긴다** — 파일에 있는 항목은 빈 칸만 주소록으로 채운다
     *    (📣·사용 안 함·별칭·교정한 계정id 를 덮으면 그 설정이 조용히 사라진다).
     */
    function mergeRoster(filed) {
        var out = (filed || []).map(function (m) { return Object.assign({}, m); });
        var byKey = {}, byName = {};
        out.forEach(function (m) {
            byKey[String(m.key || '').toLowerCase()] = m;
            var n = String(m.name || '').trim();
            if (n) byName[n] = m;
        });
        // 🪪 [2026-11-18 실측 — 김시윤] 계정id 는 "메일 @ 앞부분" 으로 **추정**한 값이라
        //    실제 NAS 로그인 계정과 다를 수 있다(실측: 주소록 메일은 ksy7390@…이지만 NAS
        //    로그인은 bykim — WriteLog 로 그가 자기 프로젝트(LNW_32.0.json, 프로젝트담당자
        //    "김시윤")를 사흘째 `bykim` 으로 저장하고 있는 게 확인됐다). 그래서 명단 파일의
        //    `key` 를 "bykim" 으로 **교정**해야 하는데, 교정 전엔 키만으로 매칭하면
        //    주소록이 매번 "ksy7390" 키로 **같은 사람을 또 추가**해 김시윤이 명단에 두 줄로
        //    보인다. → 이름이 이미 있으면 **키가 달라도** 같은 사람으로 보고 빈 칸만 채운다
        //    (키 교정이 끝난 뒤에도 주소록 자동반영이 중복을 안 만들게 하는 안전장치).
        window.dailyRosterFromAddressBook(myTeam(filed)).forEach(function (a) {
            var hit = byKey[a.key] || byName[String(a.name || '').trim()];
            if (!hit) { out.push(a); byKey[a.key] = a; if (a.name) byName[String(a.name).trim()] = a; return; }
            if (!String(hit.name || '').trim()) hit.name = a.name;
            if (!String(hit.team || '').trim()) hit.team = a.team;
            // 📱 [2026-11-26] 빈 텔레그램 ID 를 주소록에서 채웠으면 표식을 단다 — 표식이 없으면
            //    📣 PC 가 "더할 사람이 없다" 며 파일에 안 적어, 백엔드(파일만 본다)는 그 사람을 끝내 모른다.
            if (!String(hit.tgChatId || '').trim() && a.tgChatId) { hit.tgChatId = a.tgChatId; hit.tgFromAddr = true; }
        });
        return out;
    }

    // ── 명단(roster) — 계정 id ↔ 실명 ↔ 역할 별칭. **PM 한 명만 쓴다.** ─────────
    // ⚠️ 간트에는 담당자 열이 **아예 없다**(실측 12/12). 그래서 "이게 내 일인가"는
    //    역할(`_담당구분`) → `projectMeta.<역할>담당자` → 이 명단으로 잇는다.
    var _roster = null, _rosterRev = null;
    window.dailyLoadRoster = async function (force) {
        if (_roster && !force) return _roster;
        try {
            var o = await window.nasAppFile.get(window.DAILY_PATHS.roster, { json: true });
            _roster = mergeRoster((o && Array.isArray(o.members)) ? o.members : []);
            _rosterRev = (o && o.rev) || 0;
        } catch (e) {
            // 파일을 못 읽어도 **주소록만으로** 팀원을 보여 준다(화면이 비는 것보다 낫다).
            console.warn('[일일보고] 명단 조회 실패 — 주소록만으로 꾸립니다:', e.message);
            _roster = mergeRoster([]);
        }
        return _roster;
    };
    window._dailyRoster = function () { return _roster || []; };

    /**
     * 📣 담당 PC 에서만, 한 페이지에 한 번 — 주소록에서 새로 들어온 팀원을 **명단 파일에 적는다.**
     *
     * ⚠️ 화면은 합쳐서 바로 보이지만 **백엔드는 파일만 본다** — 안 적으면 그 사람이 텔레그램으로
     *    보낸 보고가 "등록되지 않은 chat_id" 로 버려지고, 미작성 알림도 안 간다.
     * ⚠️ 쓰는 PC 를 한 대로 묶는 이유: 팀 공용 파일에 여러 브라우저가 동시에 쓰는 것이 곧
     *    2026-11-04 색인 유실의 전제였다. 📣 는 정의상 한 대다.
     * ⚠️ **더하기만** 한다. rev 가 안 맞으면(남이 먼저 썼으면) 조용히 넘어간다 — 다음에 또 온다.
     */
    var _rosterSynced = false;
    window.dailyRosterSyncIfNotifier = async function () {
        if (_rosterSynced) return null;
        _rosterSynced = true;
        var list = _roster || [];
        var k = myKey();
        var mine = list.filter(function (m) { return String(m.key || '').toLowerCase() === k; })[0];
        if (!mine || !mine.notifier) return null;              // 📣 담당 PC 가 아니면 안 쓴다
        var added = list.filter(function (m) { return m && m.fromAddr; });
        var filled = list.filter(function (m) { return m && !m.fromAddr && m.tgFromAddr; });
        if (!added.length && !filled.length) return null;      // 더할 것도 채울 것도 없으면 안 쓴다
        try {
            var cur = await window.nasAppFile.get(window.DAILY_PATHS.roster, { json: true });
            if (cur && _rosterRev != null && (cur.rev || 0) !== _rosterRev) return null;
            var members = list.map(function (m) {
                var c = Object.assign({}, m);
                delete c.fromAddr; delete c.tgFromAddr;        // 파생 표식은 파일에 안 남긴다
                return c;
            });
            if (!members.length) return null;
            var doc = { members: members, rev: ((cur && cur.rev) || 0) + 1,
                        savedAt: new Date().toISOString(), by: k, fromAddressBook: true };
            await window.nasAppFile.put(window.DAILY_PATHS.roster, doc);
            _roster = members;
            _rosterRev = doc.rev;
            if (added.length) toast('👥 ' + T('주소록에서 팀원 ' + added.length + '명을 명단에 담았습니다.',
                            'Added ' + added.length + ' teammate(s) from the Address Book.'), 'info', 6000);
            if (filled.length) toast('📱 ' + T('주소록의 텔레그램 ID ' + filled.length + '건을 명단에 옮겼습니다.',
                            'Copied ' + filled.length + ' Telegram ID(s) from the Address Book to the roster.'), 'info', 6000);
            return doc;
        } catch (e) {
            console.warn('[일일보고] 명단 자동 반영 건너뜀:', e.message);
            return null;
        }
    };



    /** 내 명단 항목(없으면 계정 id 만 든 임시 항목). */
    function me() {
        var k = myKey();
        var hit = (_roster || []).filter(function (m) { return m && String(m.key || '').toLowerCase() === k; })[0];
        return hit || { key: k, name: '', aliases: [], team: '' };
    }

    /** 내 이름으로 볼 수 있는 모든 표기(실명·별칭·계정). 소문자 집합. */
    function myNames() {
        var m = me(), out = {};
        [m.key, m.name].concat(m.aliases || []).forEach(function (n) {
            n = String(n || '').trim().toLowerCase();
            if (n) out[n] = 1;
        });
        return out;
    }

    // ══════════════════════════════════════════════════════════════════════
    // 3. 메일 유래 내용 파서 — **칸 내용으로** 판정한다
    // ══════════════════════════════════════════════════════════════════════
    // ⚠️ `[문제점]`/`[대책]`/담당자 추출은 js/20(주간보고)이 **이미 하고 있다** —
    //    정규식을 베끼지 않고 그 전역 함수를 그대로 쓴다. 베끼면 메일 프롬프트 서식이
    //    바뀔 때 고친 쪽만 살고 나머지는 조용히 빈칸이 된다.
    // ⚡ [2026-12-02 시작 측정 18:50] 앱을 켠 첫 20초에 이 함수가 22,443번(합 0.6초) — Project Review 를 다시 그릴 때마다
    //    열린 프로젝트의 메일 칸 1,000여 개를, 프로젝트를 훑을 때마다 그 파일의 칸을 처음부터 다시 읽었다. 결과는 **칸 글자에만**
    //    달려 있으니(아래 wrExtractIssue 도 글자만 본다) 글자 → 결과를 기억한다. 돌려줄 땐 **복사본** — 부르는 쪽이 고쳐도 남이 안 본다.
    //    상한을 넘으면 통째로 비운다(다시 채우면 그만이다).
    var _mcpMemo = new Map(), _MCP_MAX = 20000;
    window._mailContentParse = function (content) {
        var s = String(content == null ? '' : content);
        var hit = _mcpMemo.get(s);
        if (hit) return Object.assign({}, hit);
        var r = _mailContentParseNow(s);
        if (_mcpMemo.size >= _MCP_MAX) _mcpMemo.clear();
        _mcpMemo.set(s, r);
        return Object.assign({}, r);
    };
    var _mailContentParseNow = function (s) {
        var pick = function (tag) {
            var m = s.match(new RegExp('\\[' + tag + '\\]([\\s\\S]*?)(?=\\n\\[|$)'));
            return m ? m[1].trim() : '';
        };
        var head = s.split('\n')[0] || '';
        var arrow = head.match(/\[([^\[\]]*?)\s*(?:→|->)\s*([^\[\]]*?)\]/);
        var iss = (typeof window.wrExtractIssue === 'function') ? window.wrExtractIssue(s) : { issue: '', fix: '' };
        return {
            isMail: s.indexOf('[출처]') !== -1 || s.indexOf('[핵심내용]') !== -1,
            type:   (head.match(/^\[([^\[\]]+)\]/) || [])[1] || '',
            from:   arrow ? arrow[1].trim() : '',
            to:     arrow ? arrow[2].trim() : '',
            core:   pick('핵심내용'),
            todo:   pick('To do'),
            source: pick('출처'),
            issue:  iss.issue || '',
            fix:    iss.fix || ''
        };
    };

    /** 지금 열린 프로젝트 이름. ⚠️ 파일 이름이라 `.json` 이 붙어 있다 — 사람에게 보일 땐 뗀다. */
    function projName() {
        var s = window.currentDriveFileName
             || (window.projectMeta && window.projectMeta.프로젝트명) || '';
        return String(s).replace(/\.json$/i, '').trim();
    }
    window._dailyProjName = projName;

    /** 간트 행의 업무 구분(HW·FW·ME…). ⚠️ `SAL`↔`영업` 처럼 같은 뜻 다른 글자가 섞여 있어
     *  반드시 `_normalizeWbsDiscipline` 을 거친다(js/04k, 별칭표도 거기 데이터). */
    function catOf(row) {
        var raw = (row && row._담당구분) || '';
        if (!raw && typeof window._extractDisciplineFromContent === 'function') {
            try { raw = window._extractDisciplineFromContent(row) || ''; } catch (e) { raw = ''; }
        }
        if (!raw) return '';
        return (typeof window._normalizeWbsDiscipline === 'function')
            ? String(window._normalizeWbsDiscipline(raw) || '').trim()
            : String(raw).trim();
    }

    /** 항목 한 줄 — **화면·엑셀이 같은 모양**을 쓰도록 한 곳에서 만든다. */
    function itemLine(it) {
        var cat = String((it && it.cat) || '').trim();
        var pj = String((it && it.project) || '').replace(/\.json$/i, '').trim();
        var s = '• ' + (cat ? '[' + cat + '] ' : '') + String((it && it.name) || '');
        if (pj) s += ' (' + pj + ')';
        if (it && it.note) s += ' — ' + it.note;
        return s;
    }
    window._dailyItemLine = itemLine;

    /** 보고 한 줄로 쓸 만큼만 — 첫 문장(또는 n자). */
    function oneLine(s, n) {
        s = String(s || '').replace(/\s+/g, ' ').trim();
        if (!s) return '';
        var cut = s.search(/[.。]\s|다\.\s|함\.\s/);
        if (cut > 12 && cut < (n || 120)) s = s.slice(0, cut + 1);
        return s.length > (n || 120) ? s.slice(0, n || 120) + '…' : s;
    }

    // ══════════════════════════════════════════════════════════════════════
    // 4. 자동 초안 (AI 사다리 1단 — 호출 0회)
    // ══════════════════════════════════════════════════════════════════════

    function rowName(row) {
        if (!row) return '';
        if (typeof window.wrTaskName === 'function') {
            var n = window.wrTaskName(row);
            if (n) return String(n).replace(/\s*＊AI📧?\s*$/, '').replace(/\s*＊AI\s*$/, '').trim();
        }
        var ci = window.colIdx || {};
        return (ci.wbs != null && ci.wbs !== -1 && row[ci.wbs]) ? String(row[ci.wbs]).trim() : '';
    }

    /**
     * 역할(`HW`·`PM`…) → 그 프로젝트의 담당자 이름.
     *
     * ⚠️ `_msResolveCategoryAssignee`(js/15b)는 **지금 열린 프로젝트**의 `window.projectMeta` 를
     *    읽는다 — 다른 프로젝트 파일을 훑을 땐 그걸 쓰면 **엉뚱한 사람**이 나온다. 그래서 역할→칸
     *    이름 카탈로그(`_MS_CATEGORY_FIELD_MAP`)만 빌려 쓰고 meta 는 인자로 받는다.
     */
    function catAssignee(cat, meta, members3) {
        var raw = String(cat || '').trim();
        if (!raw || raw === '미분류') return '';
        var fixed = (window._MS_CATEGORY_FIELD_MAP || {})[raw];
        if (fixed) {
            var nm = String((meta || {})[fixed.name] || '').trim();
            if (nm) return nm;
        }
        var ms = (members3 || []).filter(function (m) {
            return m && m.role && String(m.role).indexOf(raw) !== -1 && m.name;
        });
        var hit = ms.filter(function (m) { return /담당/.test(m.role); })[0] || ms[0];   // '영업 담당자' 가 '영업 팀장' 보다 먼저
        if (hit) return String(hit.name).trim();
        // 🐛 [2026-12-15 실측] 간트에는 짧은 코드(ME·SAL·TOOL)로 저장되는데 멤버 칸은 '기구담당자'·'영업 담당자' 라
        //    기구 868·영업 687행이 아무 이름과도 안 이어졌다 → 별칭표(js/04k)를 거꾸로 한 번 더 찾는다.
        if (raw.indexOf(',') !== -1) {
            return raw.split(',').map(function (x) { return catAssignee(x, meta, members3); })
                .filter(function (n, i, a) { return n && a.indexOf(n) === i; }).join(',');
        }
        var AL = window._WBS_DISCIPLINE_ALIASES || {};
        for (var long in AL) {
            if (AL[long] === raw && raw !== 'ETC' && raw !== 'LCM' && long !== raw) {
                var via = catAssignee(long, meta, members3);
                if (via) return via;
            }
        }
        return '';
    }

    // 🔗 다른 모듈(js/62 기간 요약)도 같은 규칙으로 담당자를 풀어야 한다 — 두 벌로 두면
    //    화면마다 다른 사람이 나온다.
    window._dailyCatAssignee = catAssignee;
    window._dailyCatOf = catOf;
    // 👤 [2026-12-07] AI 문답 "내가 맡은 막힌 일"(js/99)이 같은 판정을 쓰게 연다 — 두 벌이면 갈라진다.
    window._dailyIsMine = function (row, ctx) { return isMine(row, ctx); };
    window._dailyMyNames = function () { return myNames(); };
    window._dailyIsPerson = function (row, ctx, name) {
        var n = String(name || '').trim().toLowerCase(); if (!n) return false;
        var o = {}; for (var k in (ctx || {})) o[k] = ctx[k]; o.names = {}; o.names[n] = 1;
        return isMine(row, o);
    };   // js/99 '내 업무' 를 내 프로젝트 전부에서 찾을 때(색인의 담당자와 대조)

    /**
     * 상세내용에서 업무 담당자 — `[요청][보낸이 → 받는이]` 의 **받는이 중 사내 사람**.
     * 받는이에 사내 사람이 없으면(우리가 고객에게 보낸 메일) **보낸이 중 사내 사람**.
     * 사내 판정: 주소록 메일 주소에 `MAIL_ROUTING_SELF_ORG`(데이터, js/74) 단어가 있거나,
     * 주소록에 없지만 한글 이름(2~4자)이면 사내로 본다. 영문/외부 주소는 담당자로 안 쓴다.
     */
    var _psSelfOrg = function () { return (window.MAIL_ROUTING_SELF_ORG || ['kortek', '코텍']).map(function (w) { return String(w).toLowerCase(); }); };
    // 사람 이름이 아닌데 화살표 칸에 들어오는 말(데이터 — 늘면 여기 한 줄).
    window.PS_OWNER_SKIP = window.PS_OWNER_SKIP || ['고객', '고객사', '업체', '협력사', '담당자', '팀원', '전원', '각위', '관계자', '수신자', '발신자'];
    function isInternal(name) {
        var n = String(name || '').trim(); if (!n) return false;
        if (window.PS_OWNER_SKIP.indexOf(n) !== -1) return false;
        var e = window._addrFindByName ? window._addrFindByName(n) : null;
        if (e) {
            var em = String(e.email || '').toLowerCase();
            if (em) return _psSelfOrg().some(function (w) { return em.indexOf(w) !== -1; });
            return /^[가-힣]{2,4}$/.test(n);
        }
        return /^[가-힣]{2,4}$/.test(n);
    }
    function cleanName(n) {
        n = String(n || '').trim();
        if (window._addrStripTitleSuffix) n = window._addrStripTitleSuffix(n);
        return n.replace(/님$/, '').trim();
    }
    // ⚡ [2026-12-02 시작 측정 18:50] 첫 20초에 13,304번·합 1.1초(이름마다 직함 떼기·주소록 찾기) — 같은 [보낸이 → 받는이]
    //    글자가 메일 행마다·다시 그릴 때마다 되풀이된다. 답은 **받는이·보낸이 글자 + 주소록 + 사람 아닌 말 목록 + 회사 이름 단어**
    //    로만 정해지므로 그 넷이 같으면 지난 답을 쓴다. 주소록은 **지금 이 실행 덩어리 동안만** 같은 것으로 본다
    //    (js/22b `_afbIndex` 와 같은 규칙 — 다음 마이크로태스크엔 주소록 내용을 다시 읽어 서명을 새로 만든다).
    var _ownMemo = { sig: null, map: new Map() }, _ownBookSig = null;
    function _ownSig() {
        if (_ownBookSig != null) return _ownBookSig;
        var book = (window.tabData || {}).addressBook || [], parts = [];
        for (var i = 0; i < book.length; i++) { var b = book[i] || {}; parts.push((b.name || '') + '\u0002' + (b.nameEn || '') + '\u0002' + (b.email || '')); }
        _ownBookSig = parts.join('\u0003') + '\u0004' + (window.PS_OWNER_SKIP || []).join('\u0002') + '\u0004' + (window.MAIL_ROUTING_SELF_ORG || []).join('\u0002');
        Promise.resolve().then(function () { _ownBookSig = null; });
        return _ownBookSig;
    }
    function contentOwnerFrom(people, p) {
        var to = (people && people.receiver) || (p && p.to) || '', fr = (people && people.sender) || (p && p.from) || '';
        var sig = _ownSig();
        if (_ownMemo.sig !== sig) _ownMemo = { sig: sig, map: new Map() };
        var k = String(to) + '\u0001' + String(fr);
        var hit = _ownMemo.map.get(k);
        if (hit !== undefined) return hit;
        var r = contentOwnerFromNow(people, p);
        if (_ownMemo.map.size >= 20000) _ownMemo.map.clear();
        _ownMemo.map.set(k, r);
        return r;
    }
    function contentOwnerFromNow(people, p) {
        var split = function (s) { return (window._addrSplitNames ? window._addrSplitNames(s) : String(s || '').split(',')).map(cleanName).filter(Boolean); };
        var to = split((people && people.receiver) || (p && p.to)).filter(isInternal);
        if (to.length) return uniqN(to).join(', ');
        var fr = split((people && people.sender) || (p && p.from)).filter(isInternal);
        return fr.length ? uniqN(fr).join(', ') : '';
    }
    function uniqN(a) { var o = {}, r = []; a.forEach(function (x) { if (x && !o[x]) { o[x] = 1; r.push(x); } }); return r; }
    window._mailContentOwnerFrom = contentOwnerFrom;
    /** 칸 내용(문자열) → 업무 담당자 이름들('김종진, 박예빈') 또는 ''. js/62·isMine 이 쓴다. ⚠️ 백엔드 `_brief_content_owner` 가 사본. */
    window._mailContentOwner = function (content) {
        var c = String(content || '');
        if (!c) return '';
        var people = window._extractMailSenderReceiver ? window._extractMailSenderReceiver(c) : null;
        var p = window._mailContentParse ? window._mailContentParse(c) : null;
        return contentOwnerFrom(people, p);
    };

    /** `_담당구분` 으로 "이게 내 일인가"를 본다. 못 가리면 **제외하지 않고** false 만 돌려준다. */
    function isMine(row, ctx) {
        var names = (ctx && ctx.names) || myNames();   // [2026-12-08] AI 문답 "임희철 담당 업무" — 다른 사람 이름으로도 같은 판정
        if (!Object.keys(names).length) return false;
        // 👤 [2026-11-23] 담당자 직접 지정(`row._담당자`, js/04k setRowAssignee)이 있으면 그 이름이 **이긴다**(역할은 안 본다).
        var ov = row && row._담당자 ? String(row._담당자).trim() : '';
        if (ov) {
            var ovList = (typeof window._addrSplitNames === 'function') ? window._addrSplitNames(ov) : ov.split(',');
            for (var k = 0; k < ovList.length; k++) if (names[String(ovList[k] || '').trim().toLowerCase()]) return true;
            return false;
        }
        // 📧 [2026-11-24] 그다음은 **상세내용**의 `[요청][보낸이 → 받는이]` — 받는이(사내)가 그 일의 주인(js/62 와 같은 규칙).
        var ci0 = (ctx || {}).ci || {};
        var cown = (row && ci0.content != null && ci0.content !== -1) ? window._mailContentOwner(row[ci0.content]) : '';
        if (cown) {
            var cl = cown.split(',');
            for (var q = 0; q < cl.length; q++) if (names[String(cl[q] || '').trim().toLowerCase()]) return true;
            return false;
        }
        var disc = row && row._담당구분;
        if (!disc) {
            // 👔 [2026-12-08 사용자 결정 "PM 업무로 세줘"] 담당 구분이 빈 업무는 그 프로젝트 PM 의 것 —
            //    AI 문답(js/99)만 켠다(ctx.pmFallback). 일일보고 초안·아침 브리핑은 그대로(켜면 PM 에게 구분 없는 업무가 다 몰린다)
            if (ctx && ctx.pmFallback) {
                var pmName = String(((ctx.meta || {}).프로젝트담당자) || '').trim();
                var pl = pmName ? ((typeof window._addrSplitNames === 'function') ? window._addrSplitNames(pmName) : pmName.split(',')) : [];
                for (var pi = 0; pi < pl.length; pi++) if (names[String(pl[pi] || '').trim().toLowerCase()]) return true;
            }
            return false;
        }
        // ⚠️ `SAL` 과 `영업` 이 같이 있다(실측 362/26) — 정규화 전 비교는 조용히 빗나간다.
        var norm = (typeof window._normalizeWbsDiscipline === 'function')
            ? window._normalizeWbsDiscipline(disc) : disc;
        var cats = String(norm || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        for (var i = 0; i < cats.length; i++) {
            var who = { name: catAssignee(cats[i], (ctx || {}).meta, (ctx || {}).members3) };
            if (!who || !who.name) continue;
            // ⚠️ 담당자 칸은 `조익현,조재준` 처럼 **쉼표 다중**이다 — 쪼개서 비교한다.
            var list = (typeof window._addrSplitNames === 'function')
                ? window._addrSplitNames(who.name) : String(who.name).split(',');
            for (var j = 0; j < list.length; j++) {
                if (names[String(list[j] || '').trim().toLowerCase()]) return true;
            }
        }
        return false;
    }

    /**
     * 오늘 날짜가 걸린 리프 행 → 초안 후보. **한 프로젝트분.**
     *
     * `ctx` = { rows, ci, meta, members3, logs, project } — 열린 프로젝트든 NAS 에서 읽은
     * 파일이든 **같은 함수**로 훑는다. 두 벌로 두면 한쪽만 고쳐져 "열린 것만 맞는다" 가 된다.
     */
    // 📅 [2026-11-12 요청] "오늘" 만이 아니라 **기간**으로도 걸 수 있다 — `endDateStr` 생략 시
    //    예전과 완전히 같다(하루만). 둘 다 주면 [dateStr, endDateStr] 전체와 겹치는 업무를 담는다.
    function scanOne(ctx, dateStr, endDateStr) {
        var out = { mine: [], others: [], touched: [] };
        var gd = (ctx || {}).rows;
        var ci = (ctx || {}).ci || {};
        if (!Array.isArray(gd) || gd.length < 2) return out;
        var day = new Date((dateStr || ymd()) + 'T00:00:00').getTime();
        var dayEnd = new Date((endDateStr || dateStr || ymd()) + 'T00:00:00').getTime() + 86400000 - 1;
        var proj = ctx.project || '';
        var catByName = {};        // 업무명 → 구분
        var byNo = {};             // No. 칸 값 → 행 (변경이력이 남기는 게 이 값이다)
        var leafNo = {};           // No. 칸 값 → 리프 행인가 (그룹 머리글은 업무가 아니다)

        // No. 지도는 **전체 행**으로 만든다 — 손댄 업무가 오늘 일정이 아닐 수 있다.
        if (ci.no != null && ci.no !== -1) {
            for (var n0 = 1; n0 < gd.length; n0++) {
                var r0 = gd[n0];
                if (!r0) continue;
                var v0 = String(r0[ci.no] == null ? '' : r0[ci.no]).trim();
                if (v0 && !byNo[v0]) {
                    byNo[v0] = r0;
                    var l0 = (typeof r0._level === 'number') ? r0._level : 4;
                    var x0 = gd[n0 + 1];
                    leafNo[v0] = !(x0 && typeof x0._level === 'number' && x0._level > l0);
                }
            }
        }
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row) continue;
            var lvl = (typeof row._level === 'number') ? row._level : 4;
            var nx = gd[i + 1];
            var nlvl = (nx && typeof nx._level === 'number') ? nx._level : -1;
            if (nx && nlvl > lvl) continue;                       // 리프만
            // ⚠️ `_calcStartTs/_calcPlanTs` 는 저장 파일에도 들어 있다(실측) — 그래도 없을 때를
            //    대비해 날짜 **칸**으로 떨어진다(저장 때 그 칸에도 같은 값이 적힌다, js/04e).
            var s = row._calcStartTs, e = row._calcPlanTs;
            if (!s && ci.start != null && ci.start !== -1) s = tsOf(row[ci.start]);
            if (!e && ci.plan != null && ci.plan !== -1) e = tsOf(row[ci.plan]);
            if (!s && !e) continue;
            if ((window.DAILY_SCAN || {}).matchBy === 'overlap') { if (!((s || e) <= dayEnd && (e || s) >= day)) continue; }
            else { var sd = s || e; if (!(sd >= day && sd <= dayEnd)) continue; }   // 시작일만 — 진행 중이라 기간이 걸쳤을 뿐인 업무는 안 든다
            var nm = rowName(row);
            if (!nm) continue;
            if (!catByName[nm]) catByName[nm] = catOf(row);
            var content = (ci.content != null && ci.content !== -1) ? String(row[ci.content] || '') : '';
            var p = window._mailContentParse(content);
            var item = {
                idx: i, name: nm, project: proj, cat: catByName[nm] || '',
                status: (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '') : '',
                core: oneLine(p.core, 140),
                todo: oneLine(p.todo, 120),
                issue: p.issue ? oneLine(p.issue, 120) : '',
                isMail: p.isMail,
                // 📧 [2026-11-11 요청] "원문보기·아웃룩으로 열기" 를 이 보고에도 상속 —
                //    `row._mailRaw` 는 간트 어디서나 `showMailRawModal()` 하나로 여는 그 모양
                //    그대로(subject/sender/date/body2000/bodyRef/fileName), js/54 가 이미 2,000자로
                //    줄여 둔 버전이라 여기 담아도 새로 커지지 않는다. 그대로 넘긴다 — 흉내내지 않는다.
                mailRaw: row._mailRaw || null,
                // 🔴 '지연' 판정은 `_ganttIsOverdue`(js/04a) 한 곳에서 — 메일 행은 안 센다.
                late: (typeof window._ganttIsOverdue === 'function')
                    ? window._ganttIsOverdue(row, ci, day)
                    : !!(e && e < day && String((ci.status !== -1 && row[ci.status]) || '') !== '완료'),
                // 📅 [2026-11-17 요청] "이 업무가 왜 이 날짜에 뜨지?" — 예전엔 기간이 겹치기만 해도 후보로 들었다(진행 중인 업무도
                //    매일 다시 챙기라는 설계). **[2026-11-26] 시작일만 든다**(`DAILY_SCAN.matchBy`) — 그래도 기간은 화면에 같이 보여 준다.
                start: s || 0, end: e || 0
            };
            (isMine(row, ctx) ? out.mine : out.others).push(item);
        }

        // 🚨 [2026-11-05 신고] 자동 적립에 `8` `851` `849` `NO` `고객` 같은 게 담겼다.
        //    범인: **`changeLogs.rowName` 은 업무명이 아니다.** `logChange`(js/04i)가 거기에
        //    넣는 건 **No. 칸 값**(또는 그 칸의 글자)이고, 어떤 기록은 아예 **행 인덱스**를 넣는다
        //    (js/04g `rowName: rowIndex` · js/14d `rowName: pos` · js/04d `rowName: i`).
        //    그래서 그걸 업무명으로 믿은 옛 코드는 번호를 그대로 보고에 적었다.
        //    → **No. 로 보고 간트에서 되찾는다.** 못 찾으면 **담지 않는다**(추측하지 않는다).
        // 오늘(또는 그 기간) 내가 손댄 업무 — changeLogs 는 `toLocaleString('ko-KR')` 문자열이라
        // 날짜만 "YYYY. M. D." 접두어로 비교한다. 기간이면 그 안의 날짜 전부를 유효 접두어로 둔다
        // (너무 긴 범위를 실수로 주는 사고를 막기 위해 31일로 끊는다 — 그 이상은 추측하지 않는다).
        var logs = ctx.logs || [];
        var names = myNames();
        var seen = {};
        var stampOf = function (d) { return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.'; };
        var validStamps = {};
        var curD = new Date((dateStr || ymd()) + 'T00:00:00');
        var endD = new Date((endDateStr || dateStr || ymd()) + 'T00:00:00');
        for (var dcount = 0; curD.getTime() <= endD.getTime() && dcount < 31; dcount++) {
            validStamps[stampOf(curD)] = true;
            curD = new Date(curD.getTime() + 86400000);
        }
        for (var k = logs.length - 1; k >= 0 && out.touched.length < 40; k--) {
            var L = logs[k];
            var tm = L && String(L.time || '').match(/^(\d{4}\. \d{1,2}\. \d{1,2}\.)/);
            if (!tm || !validStamps[tm[1]]) continue;
            if (!names[String(L.userName || '').trim().toLowerCase()]) continue;
            // ⚠️ 행 자체를 만지는 기록은 `rowName` 에 **인덱스**가 들어온다 — 번호로 오인하면
            //    엉뚱한 업무를 담는다. 그 종류는 통째로 건너뛴다(`DAILY_TOUCH_SKIP_COLS`, 데이터).
            if (window.DAILY_TOUCH_SKIP_COLS.indexOf(String(L.colName || '').trim()) >= 0) continue;
            // 🚨 [2026-11-30 재발 수정] colName 스킵 목록은 "이 종류의 기록은 늘 인덱스다"를 미리
            //    안 경우에만 통하는 덧셈식 목록이다 — `logChange`(js/04i, 모든 일반 칸 편집이 지나는
            //    곳)는 **가상 스크롤로 화면 밖 행의 No. 칸을 못 읽으면** colName 과 무관하게 인덱스로
            //    때웠고, 그 colName(예 '상태'·'핵심내용')은 이 목록에 없어 그대로 샜다(신고: "아무
            //    것도 안 했는데 간트 업무를 가져와서 일일 보고 자동 기입"). 이제 `logChange` 가
            //    그 경우를 직접 표시해 주므로(`rowNameIsIndex`), colName 을 안 보고 그 표시만 믿는다
            //    — 더 안전하고, 새 기록 종류가 생겨도 이 목록을 또 늘릴 필요가 없다.
            if (L.rowNameIsIndex) continue;
            var no = String(L.rowName == null ? '' : L.rowName).trim();
            var hitRow = byNo[no];
            if (!hitRow) continue;                       // 간트에서 못 찾으면 담지 않는다
            // 🚨 [2026-11-24 신고] "DISPLAY MODULE*·PROCUREMENT·BLU* … 빈 업무 12줄이 계속 생긴다".
            //    상태 일괄 변경이 그룹 머리글(하위가 있는 행)까지 건드려 그 번호가 변경이력에 남았고,
            //    여기가 **리프만 보는 후보 목록과 달리** 모든 행을 업무로 받아 그룹 이름을 보고에 담았다.
            //    그룹 머리글은 업무가 아니다 — 후보(위 루프)와 같은 리프 규칙을 쓴다.
            if (!leafNo[no]) continue;
            var rn = rowName(hitRow);
            if (!rn || seen[rn]) continue;
            seen[rn] = 1;
            out.touched.push({ name: rn, project: proj, cat: catOf(hitRow),
                               col: String(L.colName || '') });
        }
        return out;
    }

    /** 'YYYY-MM-DD' / 'YYYY.MM.DD' → ts. 못 읽으면 0. */
    function tsOf(v) {
        var s = String(v == null ? '' : v).trim().replace(/[.\/]/g, '-');
        var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
        if (!m) return 0;
        return new Date(+m[1], +m[2] - 1, +m[3]).getTime();
    }

    /** 지금 열린 프로젝트 — 예전과 똑같이 메모리에서 바로.
     *  `endDateStr` 는 선택(기간으로 훑을 때만) — 생략하면 예전과 100% 같다(하루만). */
    // 🗂 업무 플래너 상황판(js/112)이 같은 "내 업무" 판정·계정·업무 이름을 쓴다 — 두 벌로 두지 않는다
    window._dailyIsMine = isMine; window._dailyRowName = rowName; window._dailyMyKey = myKey;

    window.dailyBuildDraft = function (dateStr, endDateStr) {
        return scanOne({
            rows: window.globalData,
            ci: window.colIdx || {},
            meta: window.projectMeta || {},
            members3: (window.tabData && window.tabData.projectMembers3) || [],
            logs: window.changeLogs || [],
            project: projName()
        }, dateStr, endDateStr);
    };

    // ══════════════════════════════════════════════════════════════════════
    // 4-2. 내가 맡은 **다른** 프로젝트도 훑는다 (NAS 파일에서, AI 호출 0회)
    // ══════════════════════════════════════════════════════════════════════

    /** 훑은 결과 — 화면이 열린 프로젝트 것과 합쳐 보여 준다. */
    var _other = { at: '', mine: [], others: [], done: 0, total: 0, busy: false, errs: [] };
    var _projCache = {};        // file_name|updated_at|date → {mine, others}
    window._dailyOtherScan = _other;

    /**
     * 🧹 훑어 둔 것을 전부 버린다 — **사람이 바뀌면**(js/64) 쓸 수 없는 결과다.
     * ⚠️ 안 버리면 앞사람 기준 목록이 그대로 보인다(오류는 안 난다 = 조용한 오답).
     */
    /** 🔄 파일 하나의 훑은 결과만 버린다 — 저장 뒤에 색인의 `updated_at` 이 안 바뀔 수 있어서(js/112 가 부른다) */
    window._dailyDropScan = function (fileName) {
        Object.keys(_projCache).forEach(function (k) { if (k.indexOf('|' + fileName + '|') >= 0) delete _projCache[k]; });
    };
    window._dailyResetScans = function () {
        _projCache = {};
        _other = { at: '', mine: [], others: [], done: 0, total: 0, kept: 0, busy: false, errs: [] };
        window._dailyOtherScan = _other;
        _carry = { at: '', raw: [], loading: false };
    };

    // ══════════════════════════════════════════════════════════════════════
    // 4-3. 📌 업무 연속성 — AI 호출 없음, 저장을 막지 않는 정보성 신호만
    // ══════════════════════════════════════════════════════════════════════
    // [2026-11-11 요청] "업무 개연성" 중 사용자가 고른 범위:
    //   A) 가장 최근 내 보고의 '해야 할 일' 이 오늘 안 담겼으면 칩으로 알려준다(이월 알림)
    //   B) "직접 추가" 로 적은 업무명이 오늘 간트 일정 어디에도 없으면 배지로 알려준다

    /** 가장 최근 작성된 내 보고의 '해야 할 일' 원본(오늘 담았는지 여부는 그리는 시점에 따로 가른다
     *  — 담고 빼는 걸 바로 반영하려면 **사람이 오늘 고친 항목과 매번 대조**해야지, 여기서 한 번만
     *  걸러 두면 안 된다). */
    var _carry = { at: '', raw: [], loading: false };

    /** 달력상 '어제'가 아니라 **가장 최근 존재하는 내 보고**를 찾는다 — 주말·휴가로 비는 날이
     *  흔하다. 최대 7일만 거슬러 올라간다(그보다 오래된 건 "이월" 이라 부르기엔 너무 늦다).
     *  ⚠️ 못 읽으면(네트워크 등) 더 거슬러 올라가지 않고 **조용히 포기한다** — 추측하지 않는다. */
    window._dailyEnsureCarryOver = async function (dateStr) {
        if (_carry.at === dateStr || _carry.loading) return;
        _carry.loading = true;
        var cur = new Date(dateStr + 'T00:00:00');
        var raw = [];
        for (var back = 1; back <= 7; back++) {
            var d = new Date(cur.getTime() - back * 86400000);
            var doc;
            try { doc = await window.dailyLoad(ymd(d)); } catch (e) { break; }
            if (doc && Array.isArray(doc.items) && doc.items.length) {
                raw = doc.items.filter(function (it) { return it && it.next && String(it.next).trim(); })
                               .map(function (it) { return { name: it.name, project: it.project, cat: it.cat || '', next: it.next }; });
                break;
            }
        }
        _carry = { at: dateStr, raw: raw, loading: false };
        window._dailyCarryRaw = raw;      // 🧪 `_dailyCand` 와 같은 이유로 노출 — 확인·시험용
        paintCands();
    };

    /** 이월 후보 — 오늘 이미 담았으면(이름 기준) 뺀다. 칩(`carryOverHtml`)과 담기(`_dailyAddCarryOver`)
     *  가 **같은 필터**를 써야 "보이는 칩 번호"와 "담기는 항목"이 어긋나지 않는다 — 두 벌로 두지 않는다. */
    function pendingCarryOver() {
        var todayNames = {};
        _doc.items.forEach(function (it) { if (it) todayNames[it.name] = 1; });
        // ↪ 이어지는 업무(원장)에 이미 올라온 업무는 이월 칩에서 뺀다 — 같은 업무가 두 번 나오지 않게
        return _carry.raw.filter(function (c) { return c && !todayNames[c.name] && !_ledgerOpenNames[c.name]; });
    }
    window._dailyPendingCarryOver = pendingCarryOver;   // 🧪 확인·시험용 — `_dailyCand` 와 같은 이유

    /** 이월 후보 칩. 클릭하면 바로 오늘 업무로 담는다. */
    function carryOverHtml() {
        var pend = pendingCarryOver();
        if (!pend.length) return '';
        return '<div style="margin-bottom:6px;">' + pend.map(function (c, i) {
            return '<span onclick="window._dailyAddCarryOver(' + i + ')" title="' +
                   esc(T('클릭하면 오늘 업무로 담습니다 — \'해야 할 일\': ', "Click to add as today's task — \"To do\": ") + c.next) +
                   // 💊 [2026-11-30 "표 위 칩 통일"] 공용 칩 한 벌(22px·둥글기 11·굵게) — 색만 주황 tone(이월이라는 표시). 전엔 24px·둥글기 12·보통
                   '" style="' + (window._uiPillStyle ? window._uiPillStyle(false, { color: '#8a5a00', bg: '#fff4e0' }) : '') + ' display:inline-block; margin:0 4px 4px 0;">↩️ ' +
                   esc(T('어제 적어둔 ', "Carried over: ")) + '\'' + esc(c.name) + '\' ' +
                   esc(T('오늘 없음', 'missing today')) + '</span>';
        }).join('') + '</div>';
    }

    // ══════════════════════════════════════════════════════════════════════
    // 📒 업무 원장(ledger) — 지속 업무 관리 (2026-12-18 사용자 요청)
    // ══════════════════════════════════════════════════════════════════════
    // "일일 노트가 당일로 끝나는 업무도 있고 지속되는 업무도 있는데, 지속되는 업무가 관리되지 못한다 — 상태(할일·한일·막힌일·결정요청)를
    //  노트에서 바꿔 종료할 수 있어야 하고, 실적 히스토리가 저장돼야 한다."
    //  · 노트 항목이 **자기 상태**(`it.status` — 간트와 같은 넷: 진행=할 일 · 지연=막힌 일 · 대기=결정·요청 · 완료=한 일)를 갖는다.
    //  · 내 노트를 저장할 때마다 **내 원장**(`App_Config/DailyLedger/<계정>.json`)에 그 날의 상태를 더한다 — 업무마다 날짜별 이력(`hist`).
    //    원본은 날짜별 노트 파일이라 원장은 언제든 다시 만들 수 있는 **파생 데이터**다. 쓰는 사람이 한 명(내 파일)이라 동시 쓰기 문제가 없다.
    //  · 쓰기 창의 `이어지는 업무` = 그 날 **이전**의 마지막 상태가 한 일(종료)이 아닌 업무. 상태를 골라 담으면 오늘 노트에 들어가고, 한 일로 담으면 종료다.
    //  · 상황판 모니터링은 `window._dailyLedgerGet()` 을 읽기만 하면 된다(2단계).
    //  ⚠️ 열린 프로젝트의 간트 행만 상태를 같이 바꾼다(`_dailyItemStatus`) — 다른 프로젝트 파일은 열어 둔 앱이 옛 값으로 되돌린다(2026-10-29).
    window.DAILY_LEDGER = window.DAILY_LEDGER || {
        enabled: true,
        dir: 'App_Config/DailyLedger',
        states: ['진행', '지연', '대기', '완료'],   // 간트 저장값(= 할 일 · 막힌 일 · 결정·요청 · 한 일)
        histMax: 60,                               // 업무 하나의 이력 상한
        memoMax: 80,                               // 이력 한 줄의 글자 상한
        showMax: 6,                                // 쓰기 창에 처음 보이는 개수
        staleDays: 5,                              // 할 일(진행)인데 이만큼 기록이 없으면 '정체'(상황판)
        cacheMs: 120000
    };
    function ledgerRel(k) { return window.DAILY_LEDGER.dir + '/' + k + '.json'; }
    function stOf(v) {
        var s = (window._rr && window._rr.koStatus) ? window._rr.koStatus(v) : String(v == null ? '' : v).trim();
        return window.DAILY_LEDGER.states.indexOf(s) >= 0 ? s : '진행';
    }
    function tkeyOf(it) {
        var pj = String((it && it.project) || '').replace(/\.json$/i, '').trim().toLowerCase();
        return pj + '|' + String((it && it.name) || '').replace(/\s+/g, ' ').trim().toLowerCase();
    }
    function dayDiff(a, b) { return Math.round((Date.parse(a + 'T00:00:00') - Date.parse(b + 'T00:00:00')) / 86400000); }
    function memoOf(it) {
        var t = String(it.issue || it.next || it.note || it.core || '').replace(/\s+/g, ' ').trim();
        var m = window.DAILY_LEDGER.memoMax;
        return t.length > m ? t.slice(0, m) + '…' : t;
    }
    /** 순수 함수 — 원장에 그 날 노트를 반영한 새 원장. 같은 날을 다시 저장하면 그 날 줄을 바꾸고, 그 날 노트에서 뺀 업무는 그 날 줄을 지운다. */
    window._dailyLedgerMerge = function (led, doc) {
        var P = window.DAILY_LEDGER, date = doc.date, seen = {};
        led = (led && led.tasks) ? led : { key: doc.key || '', rev: 0, tasks: {} };
        (doc.items || []).forEach(function (it) {
            if (!it || !String(it.name || '').trim()) return;
            var k = tkeyOf(it); seen[k] = 1;
            var e = led.tasks[k] || (led.tasks[k] = { name: it.name, project: it.project || '', cat: '', hist: [] });
            e.name = it.name; if (it.project) e.project = it.project; if (it.cat) e.cat = it.cat;
            var h = { d: date, st: stOf(it.status), m: memoOf(it) }, at = -1;
            e.hist.forEach(function (x, i) { if (x.d === date) at = i; });
            if (at >= 0) e.hist[at] = h; else e.hist.push(h);
        });
        Object.keys(led.tasks).forEach(function (k) {
            var e = led.tasks[k];
            if (!seen[k]) e.hist = e.hist.filter(function (h) { return h.d !== date; });
            if (!e.hist.length) { delete led.tasks[k]; return; }
            e.hist.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
            if (e.hist.length > P.histMax) e.hist = e.hist.slice(-P.histMax);
            var l = e.hist[e.hist.length - 1];
            e.first = e.hist[0].d; e.last = l.d; e.st = l.st; e.closed = l.st === '완료' ? l.d : '';
        });
        led.rev = (led.rev || 0) + 1; led.savedAt = new Date().toISOString();
        return led;
    };
    var _ledger = null;      // { key, at, doc }
    async function ledgerSync(doc) {
        var P = window.DAILY_LEDGER; if (!P.enabled) return;
        var k = requireKey(), rel = ledgerRel(k), cur;
        try { cur = await window.nasAppFile.get(rel, { json: true }); } catch (e) { cur = undefined; }
        if (cur === undefined) return;              // 지금 원장을 못 읽었으면 **쓰지 않는다** — 덮어쓰면 이력이 사라진다
        var next = window._dailyLedgerMerge(cur, doc); next.key = k;
        var r = await window.nasAppFile.put(rel, next);
        if (r && r.ok === false) throw new Error(r.message || '원장 쓰기 실패');
        _ledger = { key: k, at: Date.now(), doc: next };
    }
    /** 원장 읽기(읽기만). key 를 안 주면 내 것(2분 기억), 주면 그 사람 것(기억 안 함 — 상황판이 남의 상황판을 볼 때). 못 읽으면 null. */
    window._dailyLedgerGet = async function (force, key) {
        var me = myKey(); if (!me || !window.DAILY_LEDGER.enabled) return null;
        var k = key || me;
        if (k === me && !force && _ledger && _ledger.key === me && Date.now() - _ledger.at < window.DAILY_LEDGER.cacheMs) return _ledger.doc;
        try {
            var d = await window.nasAppFile.get(ledgerRel(k), { json: true });
            var doc = (d && d.tasks) ? d : { key: k, rev: 0, tasks: {} };
            if (k === me) _ledger = { key: me, at: Date.now(), doc: doc };
            return doc;
        } catch (e) { return null; }
    };
    /** 그 날 **이전**의 마지막 상태가 한 일이 아닌 업무(= 이어지는 업무). skip = 이미 그 날 노트에 있는 업무 열쇠. 막힘·결정 먼저, 오래된 것 먼저. */
    window._dailyLedgerOpen = function (led, date, skip, inclusive) {
        // inclusive = true 면 그 날 줄도 포함해 **그 날 기준 지금 상태**(상황판) — 아니면 그 날 **이전** 기준(쓰기 창의 이어지는 업무)
        var out = [], order = { '지연': 0, '대기': 1, '진행': 2 };
        Object.keys((led && led.tasks) || {}).forEach(function (k) {
            if (skip && skip[k]) return;
            var e = led.tasks[k], hs = (e.hist || []).filter(function (h) { return inclusive ? h.d <= date : h.d < date; });
            if (!hs.length) return;
            var l = hs[hs.length - 1]; if (l.st === '완료') return;
            var from = hs.length - 1;                   // 이번 열린 구간의 시작 — 마지막 '한 일' 뒤부터
            for (var i = hs.length - 1; i >= 0; i--) { if (hs[i].st === '완료') break; from = i; }
            out.push({ key: k, e: e, st: l.st, memo: l.m || '', days: dayDiff(date, hs[from].d) + 1, ago: dayDiff(date, l.d), hist: hs.slice(from) });
        });
        out.sort(function (a, b) { return (order[a.st] - order[b.st]) || (b.ago - a.ago) || (b.days - a.days); });
        return out;
    };
    var _openList = [], _openAll = false, _ledgerOpenNames = {};
    function openRowHtml(o, i) {
        var lab = window._ganttStatusLabel ? window._ganttStatusLabel(o.st) : o.st;
        var chip = '<span style="' + (window._ganttStatusChipStyle ? window._ganttStatusChipStyle(o.st) : '') + ' flex-shrink:0;">' + esc(lab) + '</span>';
        var opts = window.DAILY_LEDGER.states.slice().sort(function (a, b) { return ['진행', '지연', '대기', '완료'].indexOf(a) - ['진행', '지연', '대기', '완료'].indexOf(b); }).map(function (s) {
            return '<option value="' + s + '"' + (s === o.st ? ' selected' : '') + '>' + esc(window._ganttStatusLabel ? window._ganttStatusLabel(s) : s) + '</option>';
        }).join('');
        var tip = o.hist.map(function (h) { return h.d.slice(5) + ' ' + (window._ganttStatusLabel ? window._ganttStatusLabel(h.st) : h.st) + (h.m ? ' — ' + h.m : ''); }).join('\n');
        return '<div style="display:flex; align-items:center; gap:6px; padding:3px 0;' + (i ? ' border-top:1px solid var(--ui-cell-line, #e6ecf0);' : '') + '">' + chip +
            '<b style="color:#2c5f8a; font-size:12px; flex:0 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:36%;" title="' + esc(o.e.name) + '">' + esc(o.e.name) + '</b>' +
            '<span style="font-size:10.5px; color:#888; flex-shrink:0;" title="' + esc(String(o.e.project || '').replace(/\.json$/i, '')) + '">' + esc(String(o.e.project || '').replace(/\.json$/i, '').slice(0, 18)) + '</span>' +
            '<span style="font-size:10.5px; color:#b1432f; flex-shrink:0; cursor:help;" title="' + esc(tip) + '">' + esc(T(o.days + '일째 · 마지막 기록 ' + (o.ago <= 0 ? '오늘' : o.ago + '일 전'), 'Day ' + o.days + ' · last ' + o.ago + 'd ago')) + '</span>' +
            '<span style="font-size:11px; color:#777; flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(o.memo) + '">' + esc(o.memo) + '</span>' +
            '<select id="daily-open-st-' + i + '" title="' + esc(T('오늘 노트에 이 상태로 담습니다 — 한 일로 담으면 종료', 'Added with this status — Done closes the task')) + '" style="' + (window._ganttStatusChipStyle ? window._ganttStatusChipStyle(o.st) + ' height:20px; padding:0 3px;' : 'height:20px;') + ' font-size:11px; flex-shrink:0;" onchange="this.setAttribute(\'style\', window._ganttStatusChipStyle(this.value) + \' height:20px; padding:0 3px; font-size:11px; flex-shrink:0;\')">' + opts + '</select>' +
            '<button onclick="window._dailyAddOpen(' + i + ')" title="' + esc(T('오늘 노트에 담기', 'Add to today\'s note')) + '" style="flex-shrink:0; height:20px; padding:0 8px; border:none; background:#e0f5f7; color:#00707d; border-radius:5px; font-size:11px; font-weight:bold; cursor:pointer;">+ ' + esc(T('담기', 'Add')) + '</button>' +
            '</div>';
    }
    async function paintOpen() {
        if (!document.getElementById('daily-open') || !_doc) return;
        var led = await window._dailyLedgerGet();
        var host = document.getElementById('daily-open'); if (!host || !_doc) return;   // 그 사이 닫혔을 수 있다
        var skip = {}; _doc.items.forEach(function (it) { if (it) skip[tkeyOf(it)] = 1; });
        _openList = led ? window._dailyLedgerOpen(led, _date, skip) : [];
        _ledgerOpenNames = {}; _openList.forEach(function (o) { _ledgerOpenNames[o.e.name] = 1; });
        if (!_openList.length) { host.innerHTML = ''; return; }
        var max = window.DAILY_LEDGER.showMax, shown = _openAll ? _openList : _openList.slice(0, max);
        host.innerHTML = '<div style="margin-bottom:8px; padding:6px 10px; border:1px dashed var(--ui-cell-line, #cfd8e3); border-radius:7px; background:#fafcff;">' +
            '<div style="display:flex; align-items:center; gap:6px; margin-bottom:2px;"><span style="font-size:12px; font-weight:bold; color:#2c5f8a;">↪ ' + esc(T('이어지는 업무', 'Continuing tasks')) + ' ' + _openList.length + esc(T('건', '')) + '</span>' +
              '<span style="font-size:10.5px; color:#999;">' + esc(T('끝나지 않은 업무 — 상태를 고르고 담으면 오늘 노트에 들어갑니다(한 일로 담으면 종료)', 'Not closed yet — pick a status and add (Done closes it)')) + '</span></div>' +
            shown.map(openRowHtml).join('') +
            (_openList.length > max ? '<div style="padding-top:3px;"><a onclick="window._dailyOpenToggle()" style="font-size:11px; cursor:pointer;">' + esc(_openAll ? T('접기', 'Show less') : T('나머지 ' + (_openList.length - max) + '건 더 보기', 'Show ' + (_openList.length - max) + ' more')) + '</a></div>' : '') +
            '</div>';
        try { paintCands(); } catch (e) { /* 이월 칩 갱신 실패가 이어지는 업무를 막지는 않는다 */ }
    }
    // 📅 [2026-12-21 사용자 요청] 지속 업무를 노트에 담으면 기간 시작 = 지속 업무 시작일(이번 열린 구간의 첫 기록), 한 일로 담거나 바꾸면 끝 = 그 노트 날짜
    function ledgerStartD(hist, upto) {
        var hs = (hist || []).filter(function (h) { return !upto || h.d <= upto; }), from = '';
        for (var i = hs.length - 1; i >= 0; i--) { if (hs[i].st === '완료' && i < hs.length - 1) break; from = hs[i].d; }
        return from;
    }
    function dayTs(d) { return d ? Date.parse(d + 'T00:00:00') : 0; }
    function applyContPeriod(it, startD) {
        if (startD && !it.start) { it.start = dayTs(startD); it._contStart = true; }
        if (it.status === '완료') { if (it.start && (!it.end || it._endAuto)) { it.end = dayTs(_date); it._endAuto = true; } }
        else if (it._endAuto) { delete it.end; delete it._endAuto; }
    }
    window._dailyOpenToggle = function () { _openAll = !_openAll; paintOpen(); };
    window._dailyAddOpen = function (i) {
        var o = _openList[i]; if (!o) return;
        var sel = document.getElementById('daily-open-st-' + i), st = stOf(sel ? sel.value : o.st);
        var it = { name: o.e.name, project: o.e.project || '', cat: o.e.cat || '', note: '', status: st, carriedOver: true };
        if (o.memo && st !== '완료') { if (o.st === '지연') it.issue = o.memo; else it.next = o.memo; }   // 어제 적은 글을 이어서 — 고쳐 쓰면 된다
        applyContPeriod(it, (o.hist && o.hist[0] && o.hist[0].d) || '');
        _doc.items.push(it);
        saveDraftLocal(); render();
    };
    window._dailyTkey = tkeyOf;
    window._dailyDebugDoc = function () { return _doc; };   // 시험용 — 지금 쓰기 창의 노트(읽기만)
    /** 📒 상황판의 지속 업무를 누르면 — 오늘 노트 쓰기 창을 열고 그 업무를 (없으면 마지막 상태로) 담아 그 줄을 깜박인다. 거기서 현황 상자로 상태를 바꾸면 된다. */
    window.dailyOpenTask = async function (tkey) {
        var today = ymd(), m = document.getElementById('daily-modal');
        var shown = !!m && getComputedStyle(m).display !== 'none';
        if (shown && _date !== today) { await window._dailyWriteGo(today); if (_date !== today) return; }   // 저장 안 한 변경이 있으면 묻는다 — 아니오면 그대로
        else if (!shown) await window.dailyOpenModal(today);
        var led = await window._dailyLedgerGet(true), e = led && led.tasks && led.tasks[tkey];
        if (!e || !_doc) return;
        var at = -1; _doc.items.forEach(function (it, i) { if (at < 0 && tkeyOf(it) === tkey) at = i; });
        if (at < 0) {
            var l = e.hist[e.hist.length - 1], it2 = { name: e.name, project: e.project || '', cat: e.cat || '', note: '', status: l.st, carriedOver: true };
            if (l.m && l.st !== '완료') { if (l.st === '지연') it2.issue = l.m; else it2.next = l.m; }
            applyContPeriod(it2, ledgerStartD(e.hist, today));
            _doc.items.push(it2); at = _doc.items.length - 1; saveDraftLocal(); render();
        }
        if (window._uiBlink) window._uiBlink(function () { return document.querySelector('#daily-mine-tbl tr[data-daily-item="' + at + '"]'); });
    };
    /** 쓰기 창 표의 현황 상자 — 이 업무의 상태를 바꾼다. 열린 프로젝트의 간트 행이면 간트 상태도 같이(되돌리기 Ctrl+Z). */
    window._dailyItemStatus = function (i, v) {
        var it = _doc.items[i]; if (!it) return;
        it.status = stOf(v);
        var pj = String(it.project || '').replace(/\.json$/i, '').trim();
        var live = (pj && pj === projName()) ? liveRowOf(it) : null;
        if (!live) applyContPeriod(it, '');   // 간트 행이면 기간은 간트 것
        if (live && window._rr && window._rr.register && typeof window._rrStatus === 'function') {
            window._rrStatus(window._rr.register([live.idx]), it.status);
            toast(T('간트 상태도 \'' + (window._ganttStatusLabel ? window._ganttStatusLabel(it.status) : it.status) + '\' 로 바꿨습니다 (Ctrl+Z 로 되돌리기)', 'Gantt status changed too (Ctrl+Z to undo)'), 'info');
        }
        saveDraftLocal(); render();
    };
    // 💬 [2026-12-21 사용자 요청 "오늘 한 일인데 계속 진행 중이면"] 오늘 한 일을 적은 업무에 — 현황이 할 일이면 계속(내일 이어짐), 한 일이면 종료
    function stHintHtml(it, cur) {
        if (!it || !String(it.note || '').trim()) return '';
        var done = stOf(cur) === '완료';
        return '<span style="display:block; margin-top:2px; font-size:10px; line-height:1.2; color:' + (done ? '#888' : 'var(--ui-accent, #00707d)') + '; cursor:help;" title="' + esc(done
            ? T('현황이 한 일 — 이 업무는 오늘로 끝납니다(지속 업무 종료). 계속 진행이면 현황을 할 일로 두세요.', 'Done — this task ends today. Keep it as To do if it goes on.')
            : T('오늘 한 일을 적었어도 현황이 할 일이면 계속 진행 중입니다 — 내일 노트의 ↪ 이어지는 업무에 다시 올라옵니다. 끝났으면 현황을 한 일로 바꾸세요.', 'Still in progress — it comes back tomorrow. Switch to Done when it is finished.')) + '">'
            + esc(done ? T('■ 오늘 종료', '■ Ends today') : T('↪ 계속 · 내일 이어짐', '↪ Continues')) + '</span>';
    }
    function statusSelectHtml(i, cur) {
        var st = stOf(cur);
        var opts = ['진행', '지연', '대기', '완료'].map(function (s) {
            return '<option value="' + s + '"' + (s === st ? ' selected' : '') + ' style="background:#fff; color:#333; font-weight:normal;">' + esc(window._ganttStatusLabel ? window._ganttStatusLabel(s) : s) + '</option>';
        }).join('');
        return '<select onclick="event.stopPropagation()" onchange="window._dailyItemStatus(' + i + ', this.value)" title="' + esc(T('이 업무의 상태 — 한 일로 바꾸면 종료(열린 프로젝트면 간트도 완료)', 'Task status — Done closes it (and the Gantt row if the project is open)')) +
               '" style="' + (window._ganttStatusChipStyle ? window._ganttStatusChipStyle(st) + ' height:18px; padding:0 4px; text-align-last:center; appearance:none; -webkit-appearance:none;' : '') + ' max-width:70px; cursor:pointer;">' + opts + '</select>';
    }

    window._dailyAddCarryOver = function (i) {
        var c = pendingCarryOver()[i];
        if (!c) return;
        _doc.items.push({ name: c.name, project: c.project, cat: c.cat || '', note: c.next || '', carriedOver: true });
        saveDraftLocal(); render();
    };

    /** 오늘 간트에 걸린 업무 이름 전체(후보 필터링 전) — "직접 추가" 가 간트에 있는 이름인지
     *  확인용이다. candHtml() 의 `cand` 보다 넓다(그쪽은 인용할 말이 없는 후보를 뺀다) —
     *  여기선 "오늘 일정에 있는가"만 보면 된다. */
    function todayGanttNameSet() {
        var draft = window.dailyBuildDraft(_date);
        // ⚠️ [2026-11-12] `_other` 는 후보 목록의 **기간** 캐시와 같이 쓴다(candHtml 참고) — 사람이
        //    기간을 오늘이 아닌 쪽으로 넓혔으면 그 안엔 오늘 것이 아닌 업무도 섞여 있다. 그때는
        //    다른 프로젝트분을 빼고 **열린 프로젝트만**으로 판정한다(과소 판정이 과대 판정보다 낫다
        //    — "간트에 없음" 배지는 정보성 힌트일 뿐이라 가끔 못 잡는 게 엉뚱하게 뜨는 것보다 낫다).
        var o = (window._dailyOtherScan && window._dailyOtherScan.at === (_date + '|' + _date))
            ? window._dailyOtherScan : { mine: [], others: [] };
        var set = {};
        [].concat(draft.mine, draft.others, o.mine || [], o.others || []).forEach(function (c) {
            if (c && c.name) set[c.name] = 1;
        });
        return set;
    }

    /**
     * 내가 맡은 프로젝트 파일을 차례로 읽어 같은 규칙으로 훑는다.
     *
     * ⚠️ 기다리게 하지 않는다 — 모달은 열린 프로젝트로 이미 그려져 있고, 한 건 끝날 때마다
     *    **후보 목록만** 다시 그린다(`paintCands`). 모달 전체를 다시 그리면 사람이 치던
     *    글자에서 포커스가 날아간다.
     * ⚠️ 실패는 삼키지 않는다 — 못 읽은 프로젝트는 세어서 화면에 드러낸다. 조용히 빠지면
     *    "그 프로젝트 업무가 원래 없는 것" 과 구분할 방법이 없다.
     */
    // 📅 [2026-11-12 요청] `endDateStr` 는 선택 — 생략하면 예전과 100% 같다(하루만). 기간 캐시
    //    열쇠는 둘을 합친 문자열이라, 오늘-모드 캐시와 기간-모드 캐시가 서로 안 덮는다.
    window.dailyScanOtherProjects = async function (dateStr, force, endDateStr) {
        var S = window.DAILY_SCAN || {};
        if (!S.otherProjects) return _other;
        var date = dateStr || ymd();
        var endDate = endDateStr || date;
        var cacheKey = date + '|' + endDate;
        // 같은 기간을 이미 다 훑었거나(또는 지금 그 기간을 훑고 있으면) 그냥 돌려준다. `force` 는
        // "다시 훑어라"(파일 캐시는 그대로 쓰므로, 안 바뀐 프로젝트는 여전히 안 읽는다).
        // ⚠️ [2026-11-12] "뭔가 돌고 있나"(_other.busy)만으로 막으면 안 된다 — 모달을 열자마자
        //    기간을 "이번주"/"기간 설정"으로 바꾼 클릭이, 아직 "오늘" 스캔이 도는 중이라는
        //    이유로 조용히 무시된다(실제로 새 테스트가 바로 이 자리에서 잡았다). 그래서
        //    **다른** 기간이면 busy 여도 새로 시작하고, 끝난 뒤엔 `_other.at` 로 더 새 기간으로
        //    안 바뀌었는지 확인해서 — 바뀌었으면 그 결과로 지금 것을 덮지 않는다(늦게 끝난
        //    옛 스캔이 방금 시작한 새 스캔을 조용히 되돌리는 사고 방지).
        // ⚡ 끝난 훑기도 45초가 지나면 다시 훑는다 — 바뀐 파일만 읽으므로 거의 공짜다(파일 수정 시각 열쇠). 전엔 한 번 훑으면 새로고침 전까지 그대로였다.
        if (!force && _other.at === cacheKey && (_other.busy || (_other.total && _other.done >= _other.total && Date.now() - (_other.doneAt || 0) < 45000))) return _other;
        _other = { at: cacheKey, mine: [], others: [], done: 0, total: 0, kept: 0, busy: true, errs: [], t0: performance.now() };
        window._dailyOtherScan = _other;
        var r = await window.dailyScanMyProjects('draft|' + cacheKey, function (ctx) {
            var g = scanOne(ctx, date, endDate);
            // 📥 [2026-11-21] 한 프로젝트가 끝날 때마다 바로 담는다 — 전엔 **전부** 끝난 뒤에만 `_other.mine` 을 채워서,
            //    js/63 "오늘 보고 초안" 이 시간 안에 못 끝나면 다른 프로젝트 업무가 **0건** 으로 나갔다(머리글의 약속과 달랐다).
            if (_other.at === cacheKey && g) {
                _other.mine = _other.mine.concat(g.mine || []);
                _other.others = _other.others.concat(g.others || []);
            }
            return g;
        }, function (st) {
            if (_other.at !== cacheKey) return;   // 더 새 기간으로 바뀌었다 — 이 진행률은 버린다
            _other.done = st.done; _other.total = st.total; _other.kept = st.kept;
            paintCands();
        });
        if (_other.at !== cacheKey) return _other;   // 끝나기 전에 더 새 기간으로 바뀌었다 — 옛 결과로 덮지 않는다
        _other.mine = [];
        _other.others = [];
        r.results.forEach(function (g) {
            _other.mine = _other.mine.concat(g.mine);
            _other.others = _other.others.concat(g.others);
        });
        _other.total = r.total; _other.kept = r.kept; _other.errs = r.errs;
        _other.ms = r.ms; _other.reads = r.reads; _other.hits = r.hits; _other.listMs = r.listMs; _other.doneAt = Date.now();
        window._dailyScanLast = { ms: r.ms, reads: r.reads, hits: r.hits, listMs: r.listMs, total: r.total, at: new Date().toISOString() };   // 콘솔에서 `_dailyScanLast` 로 확인
        _other.busy = false;
        paintCands();
        return _other;
    };

    /**
     * 🔗 **공용** — 내가 맡은 프로젝트 파일을 차례로 읽어 `collect(ctx)` 를 먹인다.
     *
     * "어느 프로젝트가 내 것인가" 를 **여기 한 곳**에서만 정한다(js/59 초안·js/62 기간 요약이 같이 쓴다).
     * 두 벌로 두면 화면마다 다른 답이 나온다.
     *
     * @param tag     캐시 이름표 — 같은 파일이라도 쓰는 쪽이 다르면 결과가 다르다
     * @param collect (ctx) => 그 프로젝트분 결과. ctx = {rows, ci, meta, members3, logs, project, entry}
     * @param onStep  한 건 끝날 때마다 {done,total,kept} 로 부른다(화면 갱신용)
     * @param opts    (선택) `DAILY_SCAN` 의 일부 값을 **이 호출 한 번만** 덮어쓴다 — 전역을 건드리면
     *                동시에 도는 다른 호출(js/59 자신의 후보 스캔 등)까지 바뀐다. 지금은
     *                `onlyMyProjects:false` 하나만 쓴다(js/62 — PM 선택 전 개발팀 전체를 봐야 한다).
     * ⚠️ 한 건씩 **차례로** 읽는다(한꺼번에 던지면 NAS 가 느려진다).
     * ⚠️ 실패는 삼키지 않는다 — `errs` 로 올려 화면이 드러내게 한다.
     */
    window.dailyScanMyProjects = async function (tag, collect, onStep, opts) {
        var S = window.DAILY_SCAN || {};
        var ov = opts || {};
        var onlyMyProjects = (ov.onlyMyProjects != null) ? ov.onlyMyProjects : S.onlyMyProjects;
        var st = { results: [], total: 0, kept: 0, errs: [], entries: [], reads: 0, hits: 0, listMs: 0, ms: 0 };
        var _tAll = performance.now();
        // 🪪 ⚠️ 명단을 먼저 들인다. 없으면 `myNames()` 에 **계정id 하나**만 들어 있어서
        //    `iAmIn` 이 '박용훈' 같은 실명과 못 맞물리고 **모든 프로젝트를 건너뛴다**(실측:
        //    js/62 가 명단 없이 불렀더니 13개 전부 skip, 오류는 한 줄도 안 났다).
        //    여기서 챙기면 부르는 쪽이 저마다 기억하지 않아도 된다(이미 읽었으면 그대로 돌아온다).
        try { if (window.dailyLoadRoster) await window.dailyLoadRoster(); } catch (e) { /* 주소록만으로도 돈다 */ }
        try {
            // ⚠️ [2026-11-11] 색인을 통째로 다시 읽지 말고, js/15b 가 이미 **실시간 파일 목록과
            //    대조해 유령(이름이 바뀌거나 지워진 옛 줄)을 거른 결과**를 그대로 쓴다(5분 캐시,
            //    다른 화면과 공유). project_index.json 을 직접 읽으면 그 유령도 그대로 읽으려다
            //    실패해 "못 읽은 프로젝트"로 보고되는데, 실제로는 지워진 지 오래된 옛 파일명일
            //    뿐이다(실측: LNW_27.0.json·LNW_OBSIDIAN AGARAF_27.0.json — 둘 다 지금은
            //    LNW_OBSIDIAN27_DB_27.0.json 으로 이름이 바뀐 프로젝트의 옛 줄). 진짜 읽기 실패는
            //    여전히 `catch` 로 드러난다 — 유령만 미리 걷어낼 뿐 오류를 삼키지 않는다.
            var list;
            if (typeof window._msLoadProjectIndex === 'function') {
                list = await window._msLoadProjectIndex();
            } else {
                var idx = await window.nasAppFile.get('App_Config/project_index.json', { json: true });
                list = (idx && idx.projects) || [];
            }
            var myTeam = String(me().team || '').trim();
            var open = String(window.currentDriveFileName || '').replace(/\.json$/i, '').trim();
            // ⚠️⚠️ [2026-11-09 신고 "여러 개 열어놔서 에러인가?"] 열린 프로젝트를 **이름으로만**
            //    빼면 그 프로젝트가 **두 번** 담긴다 — 앱은 저장할 때 파일 이름을 다시 조립하므로
            //    (`고객_모델_인치`, js/04k) 열어 둔 파일 이름과 색인에 적힌 이름이 **다를 수 있다**.
            //    실제로 `LNW_21.0` 을 열어 둔 화면에 `ELECTRICAL* (LNW_POLED_21.0)` 이 같이 떠서
            //    같은 업무가 라벨만 다르게 두 줄로 보였다. → **id 로도 뺀다**(이름이 바뀌어도 같다).
            var openId = String(window.currentDriveFileId || '').trim();
            var todo = list.filter(function (p) {
                if (!p || !p.file_name) return false;
                if (S.skipCompleted && p.completed) return false;
                if (S.myTeamOnly && myTeam && String(p.team || '').trim() !== myTeam) return false;
                if (ov.only && ov.only.indexOf(String(p.file_name).replace(/\.json$/i, '').trim()) < 0) return false;   // 📁 상황판의 '고른 프로젝트만'(js/112)
                // 🔓 [2026-11-23] `includeOpen` — AI 요약(js/62)은 열린 프로젝트도 훑는다(겹치면 열린 쪽이 이긴다).
                //    빼 두면 나중에 다른 프로젝트를 열었을 때 이 프로젝트 업무가 통째로 비었다.
                if (ov.includeOpen) return true;
                if (openId && String(p.drive_file_id || '').trim() === openId) return false;
                return String(p.file_name).replace(/\.json$/i, '').trim() !== open;
            });
            // 🙋 [2026-12-15] 상한(maxProjects)에 걸릴 때 **내 프로젝트가 먼저** — 팀 프로젝트가 52개로 늘어 33번째인 내 것이 말없이 빠졌다
            var nm = myNames(), mineP = function (p) {
                return [p.assignee].concat(p.members || []).some(function (v) { return String(v || '').split(/[,.\/]/).some(function (x) { return nm[x.trim().toLowerCase()]; }); });
            };
            todo = todo.filter(mineP).concat(todo.filter(function (p) { return !mineP(p); })).slice(0, +S.maxProjects || 30);
            st.total = todo.length;
            if (onStep) onStep({ done: 0, total: st.total, kept: 0 });
            // ⚡ 팀 폴더 목록 1번으로 파일 수정 시각을 받는다 — 읽은 뒤 바뀐 파일만 다시 읽게 열쇠에 싣는다.
            var _tL = performance.now(), mt = {};
            try {
                var teamsSeen = {};
                todo.forEach(function (p) { teamsSeen[p.team || ''] = 1; });
                for (var tk in teamsSeen) {
                    var lst = await window.nasAppFile.list(tk);
                    (lst || []).forEach(function (it) { if (it && !it.isdir && it.mtime) mt[tk + '/' + it.name] = it.mtime + '.' + (it.size || 0); });
                }
            } catch (eL) { mt = {}; }
            st.listMs = Math.round(performance.now() - _tL);
            todo = todo.map(function (p) { var v = mt[(p.team || '') + '/' + p.file_name]; return v ? Object.assign({}, p, { _mt: v }) : p; });
            for (var i = 0; i < todo.length; i++) {
                var p = todo[i];
                try {
                    if (_projCache[scanKey(p, tag, onlyMyProjects)]) st.hits++; else st.reads++;
                    var got = await scanProjectFile(p, tag, collect, onlyMyProjects);
                    if (!got || !got._skipped) {
                        st.kept++;
                        st.results.push(got);
                        st.entries.push(p);
                    }
                } catch (e) {
                    st.errs.push(String(p.file_name) + ' — ' + e.message);
                    if (window._issueLog) {
                        try { window._issueLog({ domain: 'daily-report', kind: 'scan_project_failed',
                                                 result: { errorRaw: e.message, file: p.file_name } }); }
                        catch (e2) { /* 기록 실패가 훑기를 막지는 않는다 */ }
                    }
                }
                var _tS = performance.now();
                if (onStep) onStep({ done: i + 1, total: st.total, kept: st.kept });
                _dailyScanTime({ tag: tag, f: p.file_name, step: Math.round(performance.now() - _tS) });
            }
        } catch (e) {
            st.errs.push(T('프로젝트 목록을 못 읽었습니다: ', 'Could not read the project index: ') + e.message);
        }
        st.ms = Math.round(performance.now() - _tAll);
        return st;
    };

    /** 프로젝트 파일 한 개 — `updated_at` 이 그대로면 다시 안 읽는다.
     *  ⚠️ [2026-11-11] 색인(`project_index.json`)의 `file_name` 은 **낡을 수 있다** — 프로젝트를
     *     "고객사>프로젝트명" 등을 고쳐 저장하면 앱이 파일명을 다시 조립하는데, 그 저장이 일어난
     *     PC 가 아니면 색인의 `file_name` 이 옛 이름 그대로 남는다(`docs/nas-dsm.md`에 같은 모양의
     *     사고 다수). 그 옛 이름으로 바로 읽으면 404 → "내용을 읽지 못했습니다"로 조용히 빠진다.
     *     → id 로 지금 경로를 다시 풀어(`_storageRelOfId`, js/57·js/15b·js/66 과 같은 방법) 한 번 더
     *     시도한다. 그래도 없으면 **진짜** 못 읽은 것이다. */
    // ⏱ [2026-11-30 시작 측정] 다른 프로젝트 훑기 안쪽 단계 시간(행 복원·수집·화면 갱신) — 재기만 한다. 측정기(js/85)가 보고서에 싣는다.
    //    첫 30초 0.7~7초 멈춤이 이 훑기 중에 나는데 감싼 함수들(_mailContentParse·_deserialize…)은 합쳐도 1초 남짓이라 어디인지 몰랐다.
    function _dailyScanTime(o) { var a = window._dailyScanTimings = window._dailyScanTimings || []; if (a.length < 200) { o.at = Math.round(performance.now() / 100) / 10; a.push(o); } }
    // ⚡ [2026-12-21 사용자 신고 "보관함엔 보이는데 일일 노트엔 한참 뒤에야 들어온다"] 캐시 열쇠의 '바뀜' 표시를 **파일 수정 시각**으로.
    //    색인의 `updated_at` 은 앱에서 프로젝트를 **저장할 때만** 바뀐다 — 메일이 닫힌 프로젝트에 자동 배치될 때(헤드리스 쓰기)는 안 바뀌어서
    //    새로 들어온 업무가 있는데도 옛 훑기 결과를 계속 썼다. 폴더 목록 1번(수정 시각·크기)으로 바뀐 파일만 다시 읽는다.
    //    목록을 못 받으면 `_mt` 가 비어 예전 열쇠(updated_at) 그대로다.
    function scanKey(entry, tag, onlyMine) {
        // ⚠️ [2026-11-26] 후보 기준(`matchBy`)도 열쇠에 — 설정(js/84)에서 바꿨을 때 옛 기준으로 모은 후보를 재사용하면 안 된다.
        return tag + '|' + entry.file_name + '|' + (entry.updated_at || '') + '|' + (entry._mt || '') + '|' + (onlyMine ? '1' : '0') + '|' + ((window.DAILY_SCAN || {}).matchBy || 'start');
    }
    async function scanProjectFile(entry, tag, collect, onlyMyProjectsOverride) {
        var onlyMine = (onlyMyProjectsOverride != null) ? onlyMyProjectsOverride : (window.DAILY_SCAN || {}).onlyMyProjects;
        var key = scanKey(entry, tag, onlyMine);
        if (_projCache[key]) return _projCache[key];
        // ⚡ [2026-12-02 시작 측정] 같은 열쇠의 훑기가 **동시에** 두 번 돌았다(사람 전환 등으로 Project Review 훑기가 다시 시작되면
        //    앞의 것이 버려진 채 끝까지 돈다) — STELLAR32 사실 모으기 564ms 가 두 번씩, 첫 30초 멈춤 6.4초의 큰 몫.
        //    끝나기 전엔 **진행 중인 약속**을 캐시에 둬 두 번째 호출이 같은 결과를 기다린다. 실패하면 지운다(예전처럼 다음에 다시).
        var pending = scanProjectFileNow(entry, tag, collect, onlyMine, key);
        _projCache[key] = pending;
        pending.then(function (got) { if (_projCache[key] === pending) _projCache[key] = got; },
                     function () { if (_projCache[key] === pending) delete _projCache[key]; });
        return pending;
    }
    async function scanProjectFileNow(entry, tag, collect, onlyMine, key) {
        var rel = (entry.team ? entry.team + '/' : '') + entry.file_name;
        var d = await window.nasAppFile.get(rel, { json: true });
        if (!d) {
            var liveRel = (window._storageRelOfId && entry.drive_file_id) ? window._storageRelOfId(entry.drive_file_id) : '';
            if (liveRel && liveRel !== rel) {
                d = await window.nasAppFile.get(liveRel, { json: true });
                if (d) rel = liveRel;
            }
        }
        if (!d || !Array.isArray(d.globalData)) throw new Error(T('내용을 읽지 못했습니다', 'unreadable'));
        // 🙋 내가 든 프로젝트인가 — 색인의 담당자 **또는** 그 파일의 역할별 담당자.
        if (onlyMine && !iAmIn(entry, d)) {
            _projCache[key] = { _skipped: true };
            return _projCache[key];
        }
        var _t0 = performance.now();
        var rows = (typeof window._deserializeGlobalDataForMerge === 'function')
            ? window._deserializeGlobalDataForMerge(d.globalData) : null;
        if (!rows) throw new Error(T('행을 복원하지 못했습니다', 'cannot restore rows'));
        var _t1 = performance.now();
        var got = collect({
            rows: rows,
            ci: d.colIdx || {},
            meta: d.projectMeta || {},
            members3: (d.tabData && d.tabData.projectMembers3) || [],
            logs: [],                       // 다른 프로젝트의 "오늘 손댄 것"은 안 본다 — 내 기록이 아니다
            project: String(entry.file_name).replace(/\.json$/i, ''),
            entry: entry,
            // 🎫 그 프로젝트에 등록된 JIRA 코드 — 이슈 카드의 '이슈 고르기'가 쓴다(js/88)
            jiraKeys: window._jiraProjectKeysOf ? window._jiraProjectKeysOf((d.tabData || {}).jiraLinksByUnit) : []
        });
        _dailyScanTime({ tag: tag, f: entry.file_name, rows: rows.length, deser: Math.round(_t1 - _t0), collect: Math.round(performance.now() - _t1) });
        _projCache[key] = got;
        return got;
    }

    /** 이 프로젝트에 내가 들어 있는가 — 색인 담당자 또는 파일의 역할별 담당자/멤버-3. */
    function iAmIn(entry, doc) {
        var names = myNames();
        if (!Object.keys(names).length) return true;   // 내 이름을 모르면 **거르지 않는다**
        function hit(v) {
            var list = (typeof window._addrSplitNames === 'function')
                ? window._addrSplitNames(v) : String(v || '').split(',');
            return list.some(function (x) { return names[String(x || '').trim().toLowerCase()]; });
        }
        if (hit((entry || {}).assignee)) return true;
        var meta = (doc && doc.projectMeta) || {};
        for (var k in meta) {
            if (/담당자$/.test(k) && hit(meta[k])) return true;
        }
        var m3 = (doc && doc.tabData && doc.tabData.projectMembers3) || [];
        return m3.some(function (m) { return m && hit(m.name); });
    }

    // ══════════════════════════════════════════════════════════════════════
    // 5. 저장소 — 사람 × 날짜 파일 하나. 쓰는 사람은 **나 하나**.
    // ══════════════════════════════════════════════════════════════════════

    function emptyDoc(dateStr) {
        return { date: dateStr, key: myKey(), name: me().name || '', team: me().team || '',
                 dayType: 'work', items: [], files: [], next: '', issue: '', rev: 0, savedAt: '' };
    }

    window.dailyLoad = async function (dateStr, key) {
        var k = key || myKey();
        // ⚠️ 계정을 모르면 **경로를 만들지 않는다** — `…__.json` 을 읽으러 가면
        //    "없다"로 보이고, 그 뒤 저장이 빈 파일을 새로 만든다.
        if (!k) return null;
        var rel = window.DAILY_PATHS.file(dateStr, k);
        try {
            var o = await window.nasAppFile.get(rel, { json: true });
            if (!o) return null;
            if (!Array.isArray(o.items)) o.items = [];
            if (!Array.isArray(o.files)) o.files = [];
            return o;
        } catch (e) {
            console.warn('[일일보고] 읽기 실패:', rel, e.message);
            throw e;
        }
    };

    /**
     * 내 하루치를 쓴다.
     * ⚠️ 가드 둘 — ① `rev` 가 내가 본 값과 다르면 덮지 않는다(두 창/두 PC)
     *             ② 지금 내용이 있는데 **빈 것으로** 덮으려 하면 거부한다
     *   (project_index 를 0건으로 덮어 날린 그 사고와 같은 모양을 미리 막는다)
     */
    window.dailySave = async function (doc, opts) {
        // ⚠️ 이 함수는 **내 파일만** 쓴다(그게 이 설계의 불변식이다). 그래서 `doc.key` 를
        //    믿지 않고 덮어쓴다 — 옛 초안(localStorage)에 `'unknown'` 이 남아 있을 수 있다.
        var _k = requireKey();
        doc.key = _k;
        var rel = window.DAILY_PATHS.file(doc.date, _k);
        var cur = null;
        try { cur = await window.nasAppFile.get(rel, { json: true }); } catch (e) { cur = undefined; }
        if (cur === undefined) {
            throw new Error(T('지금 저장본을 읽지 못해 저장을 멈췄습니다 — 덮어쓰면 남은 내용이 사라질 수 있습니다.',
                              'Stopped: could not read the current file, so writing could lose content.'));
        }
        if (cur && (cur.rev || 0) !== (doc.rev || 0)) {
            var err = new Error(T('다른 창에서 먼저 저장했습니다 — 덮어쓰지 않고 최신본을 불러왔습니다.',
                                  'Another window saved first — reloaded instead of overwriting.'));
            err.conflict = cur;
            throw err;
        }
        // 📎 첨부도 내용이다 — 사진만 달아 둔 보고를 "번 것"으로 보면 못 지킨다.
        var hadContent = !!(cur && ((cur.items || []).length || (cur.files || []).length || cur.next || cur.issue));
        var hasContent = !!((doc.items || []).length || (doc.files || []).length || doc.next || doc.issue);
        var exempt = (window.DAILY_DAY_TYPES.filter(function (t) { return t.key === doc.dayType; })[0] || {}).exempt;
        if (hadContent && !hasContent && !exempt) {
            // 🗑️ [2026-11-09 신고] 보고를 **지우려고** 항목을 전부 뺀 사람이 여기서 막혔다.
            //    게다가 안내가 "하나씩 지워주세요" 였는데, 하나씩 지운 그 **마지막 상태**가 바로
            //    이 상태라 빠져나갈 길이 없었다.
            //    ⚠️ 가드는 남긴다 — 이건 `project_index` 를 0건으로 덮어 날린 사고와 같은 모양이고,
            //       막아야 하는 건 **사람이 비우지 않았는데 빈 것이 써지는** 경우(낡은 초안·배경 경로)다.
            //    → 가르는 기준은 **이 창에서 사람이 직접 비웠는가**(`_emptiedByUser`). 그 경우엔
            //       빈 껍데기를 쓰지 않고 **파일을 지운다** — 빈 보고를 남기면 하루 보기에서
            //       '작성함(내용 없음)' 으로 보여 "안 쓴 날" 과 구분이 안 된다.
            if (!opts || !opts.allowEmpty) {
                throw new Error(T('빈 내용으로 덮어쓰지 않았습니다 — 오늘 노트를 지우려면 이 창에서 항목을 모두 뺀 뒤 저장하세요.',
                                  'Did not overwrite with empty content — to delete today\'s report, remove all items here and save.'));
            }
            await window.nasAppFile.del(rel);
            try { await ledgerSync({ date: doc.date, items: [] }); } catch (e) { console.warn('[일일보고] 원장 갱신 실패:', e.message); }
            return { deleted: true, prev: cur };
        }
        // 📒 [2026-12-21 사용자 질문 "지속 업무에 42개가 올라온 이유"] 화면에 보이는 현황을 **그대로 저장**한다.
        //    상태를 안 고른 업무는 화면엔 간트 행의 현황(예: 한 일)이 보이는데 저장엔 아무것도 안 적혀, 원장이 그걸 '진행'(할 일)으로 읽었다 —
        //    간트에서 이미 끝난 업무 40건이 지속 업무에 열려 있었다. 열린 프로젝트의 간트 행이 있으면 그 현황, 없으면 화면 기본값('진행')과 같은 값.
        try {
            (doc.items || []).forEach(function (it) {
                if (!it || it.status) return;
                var pj = String(it.project || '').replace(/\.json$/i, '').trim();
                var live = (pj && pj === projName()) ? liveRowOf(it) : null;
                it.status = stOf(live ? live.status : '');
            });
        } catch (eSt) { /* 현황 채우기가 저장을 막지 않는다 */ }
        doc.rev = (doc.rev || 0) + 1;
        doc.savedAt = new Date().toISOString();
        doc.name = doc.name || me().name || '';
        doc.team = doc.team || me().team || '';
        var r = await window.nasAppFile.put(rel, doc);
        if (r && r.ok === false) throw new Error(r.message || 'NAS 쓰기 실패');
        // 📒 원장 — 실패해도 노트 저장은 이미 끝났다(원장은 노트에서 다시 만들 수 있는 파생 데이터)
        try { await ledgerSync(doc); } catch (e) { console.warn('[일일보고] 원장 갱신 실패:', e.message); if (window._issueLog) { try { window._issueLog({ domain: 'daily-report', kind: 'ledger_failed', result: { errorRaw: e.message } }); } catch (e2) { /* 무시 */ } } }
        try { localStorage.removeItem(window.DAILY_POLICY.draftKey); } catch (e) { /* 용량 문제는 무시 */ }
        return doc;
    };

    /** 그 날짜의 팀 전체 — 목록 1콜 + 필요한 파일만. */
    window.dailyLoadDay = async function (dateStr) {
        var items = await window.nasAppFile.list(window.DAILY_PATHS.month(dateStr));
        var mine = items.filter(function (it) {
            var p = window.DAILY_PATHS.parse(it && it.name);
            return p && p.ymd === dateStr;
        });
        var out = [];
        for (var i = 0; i < mine.length; i++) {
            var p = window.DAILY_PATHS.parse(mine[i].name);
            try {
                var doc = await window.dailyLoad(dateStr, p.key);
                if (doc) out.push(doc);
            } catch (e) { /* 한 사람 파일이 깨져도 나머지는 보여준다 */ }
        }
        return out;
    };

    // ══════════════════════════════════════════════════════════════════════
    // 6. 입력 모달
    // ══════════════════════════════════════════════════════════════════════

    var _doc = null, _date = null;
    // 🗑️ 지우기 — "이 창에서 사람이 비웠나" 와 "방금 지운 보고"(되돌리기용).
    var _emptiedByUser = false, _deleted = null;
    // 📒 후보 목록을 좁혀 둔 프로젝트(빈 값 = 전체). 창을 열 때마다 푼다 —
    //    좁혀 둔 채로 다시 열면 "업무가 없다" 로 보여 사람이 까닭을 모른다.
    var _candProj = '';
    var _candShowDone = false;   // ✅ 간트 상태가 완료인 후보도 보이게(기본은 숨김 — 회의에서 정리된 것)
    // 📅 [2026-11-12 요청] 기본은 "오늘" — 최근 기간 업무도 골라야 할 때가 있어 기간으로 넓힌다.
    var _candPeriod = { mode: 'today', start: '', end: '' };
    // 🔍 간트 후보 검색 — **디바운스 없음**. Enter/버튼으로만 적용(타이핑마다 다시 거르지 않는다,
    //    js/26 간트 내 검색과 같은 결정). 입력칸은 모달 정적 영역에 둔다 — 배경 스캔이 끝날 때마다
    //    `#daily-cand` 만 다시 그리는데, 그 안에 입력칸을 두면 타이핑 도중 갈아 끼워져 글자가 날아간다.
    var _candQuery = '';

    function saveDraftLocal() {
        if (!_doc) return;
        try {
            localStorage.setItem(window.DAILY_POLICY.draftKey, JSON.stringify({ at: Date.now(), doc: _doc }));
        } catch (e) { /* 저장소가 꽉 찬 건 js/34 🧹 가 다룬다 */ }
    }

    // 📅 [2026-12-17 사용자 요청 "어제 깜박했거나 출장으로 못 쓴 날을 쓸 수 있어야"] 쓰기 창 제목에 ◀ 날짜 ▶ + 달력.
    //    날짜를 옮기면 같은 열기 경로(`dailyOpenModal`)를 다시 탄다 — 그 날 파일 읽기·초안 합치기·후보 훑기가 전부 그대로 돈다.
    //    ⚠️ 초안(localStorage)은 한 벌뿐이라, 저장 안 한 변경이 있는 채로 옮기면 그 날 초안이 사라진다 → 그때만 한 번 묻는다.
    //       "저장 안 했는가" 는 NAS 에서 읽은 직후(또는 저장 직후) 모습(`_sig`)과 지금 모습을 글로 견줘 판정한다.
    var _sig = '';
    function sigOf(doc) {
        if (!doc) return '';
        try { return JSON.stringify({ t: doc.dayType, i: doc.items, f: doc.files, n: doc.next, s: doc.issue, a: doc.aiDone }); }
        catch (e) { return ''; }
    }
    window._dailyWriteGo = function (dateStr) {
        dateStr = String(dateStr || '').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || isNaN(Date.parse(dateStr + 'T00:00:00'))) return;
        if (dateStr === _date) return;
        if (_doc && _sig && sigOf(_doc) !== _sig &&
            !confirm(T('저장하지 않은 변경이 있습니다. ' + dateStr + ' 로 옮기면 지금 적은 내용이 사라집니다. 옮길까요?',
                       'You have unsaved changes. Moving to ' + dateStr + ' will discard them. Continue?'))) {
            render();   // 달력이 바꿔 둔 입력칸 값을 원래 날짜로 되돌린다
            return;
        }
        try { localStorage.removeItem(window.DAILY_POLICY.draftKey); } catch (e) { /* 용량 문제는 무시 */ }
        return window.dailyOpenModal(dateStr);
    };
    window._dailyWriteShift = function (n) {
        var d = new Date(_date + 'T00:00:00');
        d.setDate(d.getDate() + (+n || 0));
        return window._dailyWriteGo(ymd(d));
    };

    // ↩ [2026-12-23 사용자 요청 "일일 노트 창에도 돌아가기 버튼"] 쓰기·열람 창을 **어디서** 열었는지 기억한다(메일 원문 창과 같은 길, js/83).
    //    창 안에서 날짜를 옮기거나 열람 → 고치기로 넘어가도 처음 연 자리를 지킨다. 캘린더의 날짜 창에서 열었으면 그 날짜 창으로 돌아간다.
    var _noteOpener = null;
    function noteWinShown(id) { var m = document.getElementById(id); return !!m && getComputedStyle(m).display !== 'none'; }
    function rememberOpener() {
        var ev = window.event, el = ev && ev.target && ev.target.nodeType === 1 ? ev.target : null;
        if (el && el.closest('#daily-modal, #daily-view-modal')) return;                       // 창 안에서 누른 것
        var open = noteWinShown('daily-modal') || noteWinShown('daily-view-modal');
        if (open && !(el && el.closest('#app-main, #pv-modal'))) return;                       // 창이 부른 달력·확인창
        if (el && el.closest('#cal-day-popup-overlay')) { _noteOpener = { cal: window._calPopDate }; return; }
        _noteOpener = window._nav ? { ctx: window._nav.capture() } : null;
        var tr = _noteOpener && _noteOpener.ctx.row;
        _noteOpener && (_noteOpener.dbl = tr && tr.getAttribute ? tr.getAttribute('ondblclick') || '' : '');
    }
    window._dailyNoteBack = function (view) {
        var o = _noteOpener; _noteOpener = null;
        if (view) window.dailyCloseView(); else window.dailyCloseModal();
        if (!o) return;
        if (o.cal) {
            if (window._nav && window._nav.activeTab() !== 'calendar') window.switchTab('calendar');
            if (window.calDayClick) window.calDayClick(o.cal);
            return;
        }
        // 목록은 저절로 다시 그려진다(60초 갱신) — 누른 줄이 없어졌으면 같은 사람·날짜의 줄을 찾는다
        if (o.dbl && !document.contains(o.ctx.row)) {
            o.ctx.row = Array.prototype.filter.call(document.querySelectorAll('#tab-daily tr[ondblclick]'), function (r) { return r.getAttribute('ondblclick') === o.dbl; })[0] || null;
        }
        window._nav.restore(o.ctx);
    };
    function backBtnHtml(view) {
        return '<button data-note-back onclick="window._dailyNoteBack(' + (view ? 'true' : 'false') + ')" title="' + esc(view ? T('창을 닫고 연 자리로', 'Close and go back to where you opened this') : T('창을 닫고 연 자리로 — 적던 글은 초안으로 남습니다', 'Close and go back — your text is kept as a draft')) + '" '
             + 'onmouseover="this.style.background=\'#d6e6f5\'; this.style.borderColor=\'#7fb0dd\';" onmouseout="this.style.background=\'#e8f4fd\'; this.style.borderColor=\'#a5c8f0\';" '
             + 'style="padding:7px 14px; background:#e8f4fd; color:#1a4f7a; border:1px solid #a5c8f0; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; transition:background .15s, border-color .15s;">← ' + esc(T('돌아가기', 'Back')) + '</button>';
    }

    window.dailyOpenModal = async function (dateStr) {
        rememberOpener();
        if (!storageReady()) {
            toast(storageWhyBlocked(), 'warning', 7000);
            return;
        }
        _date = dateStr || ymd();
        _emptiedByUser = false;      // 날짜가 바뀌면 "사람이 비웠다" 는 표시도 처음부터
        _deleted = null;
        _candProj = '';              // 📒 프로젝트 좁히기도 풀고 연다(좁힌 채 열면 "없다" 로 보인다)
        try { window._ft.reset('daily-cand'); window._ft.reset('daily-mine'); } catch (e) { /* 표 정렬·필터도 처음부터 */ }
        _candShowDone = false; window._fdup.reset('daily-cand');   // 펼친 묶음은 닫는다(켬/끔은 그대로)
        _candPeriod = { mode: 'today', start: '', end: '' };
        _candQuery = '';
        // 🪪 계정을 모르면 쓸 파일이 정해지지 않는다 — 열기 전에 한 번 확보하고,
        //    그래도 모르면 **모달을 열지 않고** 왜 안 되는지 말한다.
        if (!await window.dailyEnsureIdentity()) {
            toast('⚠️ ' + T('내 계정을 알 수 없어 노트를 열 수 없습니다 — NAS 에 로그인됐는지 🔑 설정에서 확인하고 새로고침해주세요.',
                             'Cannot open: your account is unknown. Check the NAS login (🔑 settings) and reload.'), 'warning', 9000);
            return;
        }
        await window.dailyLoadRoster();
        try {
            _doc = await window.dailyLoad(_date) || emptyDoc(_date);
        } catch (e) {
            toast('⚠️ ' + e.message, 'error', 8000);
            return;
        }
        var nasSig = sigOf(_doc);   // 초안을 합치기 **전** 모습 — 이것과 달라지면 "저장 안 한 변경"
        // 로컬 초안이 더 최근이면 그걸 되살린다(창이 닫혀도 글이 안 날아가게)
        try {
            var d = JSON.parse(localStorage.getItem(window.DAILY_POLICY.draftKey) || 'null');
            if (d && d.doc && d.doc.date === _date && (!_doc.savedAt || Date.parse(_doc.savedAt) < d.at)) {
                // ⚠️⚠️ 초안으로 **통째로 바꾸지 않는다.** 초안은 이 브라우저가 마지막으로 본
                //    모습일 뿐이라, 그 사이 텔레그램으로 들어온 항목·사진이 저장 때 **조용히
                //    사라진다**(읽고-고쳐-통째로 쓰기 = 2026-11-04 색인 유실과 같은 모양).
                //    규칙: 사람이 친 글은 초안이 이기고, **NAS 에만 있는 것은 가져온다.**
                var fromNas = _doc;
                _doc = d.doc;
                _doc.rev = fromNas.rev || 0;                   // rev 는 NAS 기준(충돌 가드가 쓴다)
                _doc.savedAt = fromNas.savedAt || '';
                _doc.files = (fromNas.files || []).slice();    // 📎 바이트는 NAS 가 진실
                if (!Array.isArray(_doc.items)) _doc.items = [];
                var seen = {};
                _doc.items.forEach(function (it) { seen[String(it && it.name)] = 1; });
                (fromNas.items || []).forEach(function (it) {
                    if (!seen[String(it && it.name)]) { _doc.items.push(it); seen[String(it && it.name)] = 1; }
                });
                toast(T('저장 전 초안을 되살렸습니다(그 사이 들어온 내용도 같이 담았습니다).',
                        'Restored your unsaved draft (and merged anything that arrived meanwhile).'), 'info');
            }
        } catch (e) { /* 초안이 깨졌으면 무시 */ }
        await markMissing(_doc);   // 📎 참조가 가리키는 파일이 정말 있는가 (목록 1콜)
        _sig = nasSig;
        render();
        // 🗂 내가 맡은 **다른** 프로젝트는 뒤에서 채운다 — 기다리게 하지 않는다(await 안 함).
        //    끝날 때마다 후보 목록만 다시 그린다.
        try { window.dailyScanOtherProjects(_date); } catch (e) { /* 훑기 실패가 모달을 막지는 않는다 */ }
        try { window._dailyEnsureCarryOver(_date); } catch (e) { /* 이월 알림 실패가 모달을 막지는 않는다 */ }
        try { window._dailyFillJiraRef(); } catch (e) { /* JIRA 참고 칸 실패가 모달을 막지는 않는다 */ }
    };

    /** 🪐 [2026-11-17] 연결된 JIRA 프로젝트의 **오늘 변경된** 이슈를 참고용으로만 보여준다
     *  — items[]/저장에는 손 안 댄다(위 render() 주석 참고). 연결이 없거나 조회가 실패하면
     *  조용히 빈 칸으로 둔다(보고 작성 자체를 막지 않는다). */
    window._dailyFillJiraRef = async function () {
        if (typeof window._jiraProjectKeysOf !== 'function' || typeof window._jiraFetchIssuesByKeys !== 'function') return;
        var keys = window._jiraProjectKeysOf((window.tabData || {}).jiraLinksByUnit);
        if (!keys.length) return;
        var today = ymd();
        var r;
        try { r = await window._jiraFetchIssuesByKeys(keys, { updatedFrom: today, maxResults: 20 }); }
        catch (e) { return; }
        var el = document.getElementById('daily-jira-ref');   // 그 사이 모달이 닫혔을 수 있다
        if (!el || !r || !r.ok) return;
        var issues = (r.issues || []).filter(function (iss) { return String(iss.updated || '').slice(0, 10) === today; });
        if (!issues.length) return;
        el.innerHTML = '<div style="font-size:11px; color:#888; margin:2px 0 6px; padding:6px 8px; background:#fafcff; border:1px dashed #d6e6f2; border-radius:6px;">' +
            '🪐 ' + esc(T('오늘 변경된 연결 JIRA 이슈(참고용 — 노트에 직접 옮겨 적으세요): ',
                          'JIRA issues linked to this project, changed today (reference — copy into your report yourself): ')) +
            issues.map(function (iss) {
                return '<a href="' + esc(iss.url || '#') + '" target="_blank" rel="noopener" style="color:var(--ui-accent, #00707d);">' + esc(iss.key) + '</a> ' +
                       esc(iss.summary || '') + (iss.status ? ' <span style="color:#aaa;">(' + esc(iss.status) + ')</span>' : '');
            }).join(' · ') + '</div>';
    };

    /**
     * 후보 목록(간트에서 불러오기)만 그린다.
     *
     * ⚠️ 모달 전체를 다시 그리면 **사람이 치던 칸에서 포커스가 날아간다** — 다른 프로젝트는
     *    뒤에서 한 건씩 들어오므로, 바뀌는 건 이 목록뿐이다. 그래서 여기만 갈아 끼운다.
     */
    /** "이번주"/"지난주" 의 월요일 — **월~일 달력 주**(js/62 `weekStartsMonday` 와 같은 규칙 —
     *  롤링 7일 아님, 일요일이 그 주의 7번째 날). `weeksBack` 만큼 더 앞선 주로 민다. */
    function mondayOf(dateStr, weeksBack) {
        var b = new Date(dateStr + 'T00:00:00');
        var dow = b.getDay(), back = (dow + 6) % 7 + (weeksBack || 0) * 7;
        return new Date(b.getFullYear(), b.getMonth(), b.getDate() - back);
    }

    /** 기간 모드의 [시작,끝] — 거꾸로 골라도 바꿔 끼운다(js/62 와 같은 규칙). 오늘 모드거나
     *  시작일을 아직 안 골랐으면 그냥 오늘 하루. */
    function candRange() {
        if (_candPeriod.mode === 'yesterday') {
            var y = ymd(new Date(new Date(_date + 'T00:00:00').getTime() - 86400000));
            return { start: y, end: y };
        }
        if (_candPeriod.mode === 'week' || _candPeriod.mode === 'lastweek') {
            var mon = mondayOf(_date, _candPeriod.mode === 'lastweek' ? 1 : 0);
            var sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
            return { start: ymd(mon), end: ymd(sun) };
        }
        if (_candPeriod.mode !== 'range' || !_candPeriod.start) return { start: _date, end: _date };
        var s = _candPeriod.start, e = _candPeriod.end || _candPeriod.start;
        return s <= e ? { start: s, end: e } : { start: e, end: s };
    }

    function candHtml() {
        var rg = candRange();
        var draft = window.dailyBuildDraft(rg.start, rg.end);
        var o = window._dailyOtherScan || { mine: [], others: [], done: 0, total: 0, busy: false, errs: [] };
        var openName = projName();
        // 내 일을 먼저, 그 다음 그 외 — 프로젝트가 섞여도 "내 것" 이 위로 온다.
        var all = [].concat(draft.mine, o.mine || [], draft.others, o.others || []);
        var seen = {};
        var cand = all.filter(function (c) {
            if (!c || !c.name) return false;
            // ⚠️ [2026-11-11 요청] 내용(core/todo/issue)이 하나도 없으면 "오늘 한 일" 에 인용할
            //    말이 없다 — 업무 이름만 있는 후보는 담아도 빈칸이라 목록에서 아예 뺀다.
            if (!c.core && !c.todo && !c.issue) return false;
            var k = String(c.project || '') + '|' + c.name;
            if (seen[k]) return false;
            seen[k] = 1;
            // ⚠️⚠️ [2026-11-09] 이미 담은 업무는 뺀다 — 단 **프로젝트까지 같을 때만**.
            //    이름만 보면 `ELECTRICAL*`·`MECHANICAL*`·`BLU*` 처럼 **프로젝트마다 똑같이 쓰는
            //    이름**이 서로를 지운다: 한 프로젝트의 `ELECTRICAL*` 을 담는 순간 다른 프로젝트의
            //    `ELECTRICAL*` 이 목록에서 사라져 **영영 못 담는다**(실측으로 재현, 오류는 안 난다).
            //    담을 때는 이미 `project` 를 같이 싣고 있었다(`_dailyAdd`) — 거르는 쪽만 몰랐다.
            return !_doc.items.some(function (it) {
                // 🔗 같은 메일 묶음으로 담았으면 그때 같이 적어 둔 다른 프로젝트(alsoProjects)도 이미 담긴 것이다
                return it.name === c.name && (String(it.project || '') === String(c.project || '') || (it.alsoProjects || []).indexOf(String(c.project || '').trim()) >= 0);
            });
        });

        // 🔍 [2026-11-12 요청] 검색 — Enter/🔍 버튼으로 **적용된** 값만 본다(타이핑 중엔 안 거른다).
        if (_candQuery) {
            var q = _candQuery.toLowerCase();
            cand = cand.filter(function (c) {
                return ['name', 'core', 'todo', 'issue', 'project'].some(function (f) {
                    return c[f] && String(c[f]).toLowerCase().indexOf(q) !== -1;
                });
            });
        }

        // 📋 [2026-11-26 사용자 요청 "업무 내용을 도표로, 오름·내림 필터, 프로젝트 리뷰와 통일"]
        //    카드 목록 → **표**(공용 엔진 js/79 `_ft`, 프로젝트 리뷰의 근거 사실 목록과 같은 표).
        //    📒 프로젝트 고르기(전엔 상자 하나)도 이 표의 열 필터가 한다 — 고를 목록은 **거르기 전** 전체로 만든다(엔진이 그렇게 한다).
        //    ⚠️ `_dailyAdd(i)` 는 **화면에 그린 순서(정렬·필터 뒤)** 의 자리로 집는다 → `_dailyCand` = 엔진이 돌려준 view.
        var note = '';
        if (o.busy) {
            note = T('다른 프로젝트에서도 찾는 중… ', 'Scanning other projects… ') + o.done + ' / ' + o.total +
                   (o.t0 ? ' · ' + ((performance.now() - o.t0) / 1000).toFixed(1) + T('초', 's') : '');
        } else if (o.total) {
            // ⚠️ 열린 프로젝트가 **없을 수도 있다** — 무턱대고 +1 하면 안 본 것까지 셌다고 말한다.
            var n = (o.kept || 0) + (openName ? 1 : 0);
            note = T('내 프로젝트 ', 'Scanned ') + n + T('개에서 모았습니다 (팀 ', ' of my projects (team has ') +
                   o.total + T('개 확인)', ')') +
                   (o.ms != null ? ' · ' + (o.ms / 1000).toFixed(1) + T('초 (새로 읽음 ', 's (read ') + (o.reads || 0) + T(' · 그대로 ', ' · cached ') + (o.hits || 0) + ')' : '');
        }
        var errTxt = (o.errs && o.errs.length)
            ? '<div style="font-size:11px; color:#b1432f; margin-bottom:4px;">⚠️ ' +
              esc(T('못 읽은 프로젝트 ', 'Could not read ') + o.errs.length + T('개', '')) + ' — ' + esc(o.errs[0]) + '</div>'
            : '';
        var noteTxt = note ? '<span title="' + esc(note) + '" style="font-size:11px; color:#aaa; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:260px;">' + esc(note) + '</span>' : '';   // 🗜 한 줄 안(#daily-cand-bar)에

        var carryTxt = carryOverHtml();
        if (!cand.length) {
            window._dailyCand = [];
            _candBarHtml = noteTxt ? '<div style="display:flex; gap:4px; align-items:center;">' + noteTxt + '</div>' : '';
            return carryTxt + errTxt + '<div style="color:#aaa; font-size:11.5px;">' +
                   esc(T('오늘 날짜가 걸린 업무가 없습니다.', 'No tasks dated today.')) + pendingInboxHint() + '</div>';
        }
        var max = +(window.DAILY_SCAN || {}).maxCandidates || 80;
        // 🚩 [2026-11-26 사용자 요청 "회의하면서 정리된·관련 없는 업무를 숨김·삭제, 중요한 건 하이라이트, 간트에도 반영"]
        //    붉은 바(핀셋)·현황 상자·🗑️ 는 **지금 열린 프로젝트의 간트 행**에만 쓴다(js/80) — 다른 프로젝트 행은 눌러도 안 바뀐다(이유는 말풍선).
        //    현황이 '완료' 인 후보는 기본으로 숨긴다("완료 N건 숨김 — 보기").
        var gdNow = window.globalData || [];
        var candRows = function (c) {
            if (c.idx == null || String(c.project || '').trim() !== openName) return [];
            return (gdNow[c.idx] && rowName(gdNow[c.idx]) === c.name) ? [c.idx] : [];
        };
        var isDoneC = function (c) { return window._rr.isDone(candRows(c)[0], c.status); };
        var doneAll = cand.filter(isDoneC).length;
        if (!_candShowDone) cand = cand.filter(function (c) { return !isDoneC(c); });
        // 🔗≈ [2026-11-26 사용자 요청 "중복이 많다 — 1단계 같은 메일 묶기 · 2단계 비슷한 업무"] 공용 모듈(js/81 `_fdup`) — 프로젝트 리뷰 근거 사실 표와 같은 규칙.
        //    대표 줄 = 열린 프로젝트 행(간트 조작이 거기서만 된다). 담으면 한 건 + `alsoProjects`(addCand). 비슷한 업무는 **알리기만** — [＋ 모두 담기] 는 각각 한 건씩.
        window._dailyCandAll = cand;
        var dup = window._fdup.build('daily-cand', cand, {
            name: function (c) { return c.name; }, core: function (c) { return c.core; }, mail: function (c) { return c.mailRaw; }, project: function (c) { return c.project; },
            prefer: function (c) { return candRows(c).length > 0; },
            repaint: paintCands,
            addAll: function (rs) { rs.forEach(function (c) { addCand(c, true); }); render(); }
        });
        var engineRows = dup.rows;
        var doneChip = doneAll ? '<button onclick="window._dailyToggleDone()" title="' + esc(T('간트 상태가 완료인 업무 — 회의에서 정리된 것', 'Gantt status = Done')) + '" style="' + uiPill(_candShowDone) + '">✅ ' +
            esc(_candShowDone ? T('완료 ' + doneAll + '건 포함 중 — 숨기기', 'Done ' + doneAll + ' shown — hide') : T('완료 ' + doneAll + '건 숨김 — 보기', 'Done ' + doneAll + ' hidden — show')) + '</button>' : '';
        var dupChips = window._fdup.chipsHtml('daily-cand');
        var barPre = doneChip + dupChips + noteTxt;   // 🗜 [2026-11-30 "1행으로"] 완료 숨김·🔗≈ 칩·훑는 중 안내를 열 필터와 **같은 줄**(엔진 cfg.barPre)
        var cfg = {
            fixed: true,
            children: function (c) { return window._fdup.children('daily-cand', c); },
            childAttr: function (m) { return 'onclick="window._dailyAddC(' + m._cid + ')" title="' + esc(T('눌러서 이 프로젝트 것만 오늘 노트에 담기', 'Click to add only this project\'s task')) + '" style="cursor:pointer; background:#f6f9fb;"'; },
            // 기본 정렬 없음 — 내 일을 먼저 모은 순서(위에서 그렇게 합쳤다)를 깨지 않는다. 열 머리글을 눌렀을 때만 정렬한다.
            max: max,
            rowClass: function (c) { return candRows(c).some(function (ri) { return gdNow[ri] && gdNow[ri]._알림; }) ? 'rp-on' : ''; },   // 핀셋 켠 행은 간트처럼 옅게 물든다
            empty: T('보여 줄 업무가 없습니다 — 완료로 정리된 것은 위 칩에서 다시 볼 수 있습니다.', 'Nothing to show — Done items can be shown with the chip above.'),
            repaint: paintCands,
            rowAttr: function (c, i) { return 'onclick="window._dailyAdd(' + i + ')" title="' + esc(T('눌러서 오늘 노트에 담기', 'Click to add to today\'s note')) + '" style="cursor:pointer;"'; },
            cols: [
                // 🚩 붉은 바는 첫 칸(＋) 왼쪽 끝에 — 간트 No. 칸과 같은 구조(별도 칸·테두리 없이)
                { id: 'add', label: '', w: DTW.pin, align: 'center', tdCls: function () { return 'rp-cell rp-pad'; },
                  thHtml: function (view) { return window._rr.headHtml([].concat.apply([], view.map(candRows))); },   // 🚩 머리글 전체 바(간트 머리글 막대와 같음)
                  html: function (c) { return window._rr.barHtml(candRows(c)) + '<span style="color:#2c5f8a; font-weight:bold;">+</span>'; } },
                { id: 'cat', label: T('구분', 'Role'), w: DTW.cat, nowrap: true, sort: function (c) { return c.cat || '~'; }, opt: function (c) { return c._g ? c._g.members.map(function (m) { return m.cat || ''; }) : (c.cat || ''); },
                  html: function (c) { return catBadge(c.cat); } },
                { id: 'proj', label: T('프로젝트', 'Project'), w: DTW.proj, sort: function (c) { return String(c.project || '').trim(); }, opt: function (c) { return c._g ? c._g.projects : String(c.project || '').trim(); },
                  html: function (c, i, isChild) {
                      var pj = String(c.project || '').trim();
                      // 📒 어느 프로젝트 것인지 **언제나** 적는다(2026-11-09 신고) — 열린 프로젝트는 📂 로 구분만 해 준다.
                      var more = (!isChild && c._g && c._g.projects.length > 1) ? ' <span style="color:#888;" title="' + esc(c._g.projects.join('\n')) + '">' + esc(T('외 ' + (c._g.projects.length - 1), '+' + (c._g.projects.length - 1))) + '</span>' : '';
                      // 📂 = 지금 열린 프로젝트(프로젝트 리뷰 표의 📂 와 같은 말풍선) — 붉은 바·현황·삭제가 이 프로젝트 줄에서만 간트에 반영된다
                      return pj ? window._rr.projHtml(pj, pj === openName, T('지금 열린 프로젝트 — 붉은 바·현황·삭제가 간트에 바로 반영됩니다', 'Open project — red bar, status and delete apply to the Gantt right away'), more) : '';
                  } },
                { id: 'task', label: T('업무', 'Task'), w: DTW.task, sort: function (c) { return c.name || ''; }, html: function (c, i, isChild) {
                    return (isChild ? window._fdup.childMark(c) : '') + '<b style="color:#2c5f8a;">' + esc(c.name) + '</b>' + window._fdup.cellHtml('daily-cand', c, isChild) +
                        (c.mailRaw
                            ? ' <span onclick="event.stopPropagation(); window._dailyCandShowMailRawC(' + c._cid + ')" title="' + esc(T('메일 원문 보기 · 아웃룩으로 열기', 'View mail source · Open in Outlook')) + '" class="mail-chip">📧</span>'
                            : (c.isMail ? ' <span title="' + esc(T('메일 분석에서 온 업무', 'From mail analysis')) + '">📧</span>' : '')) +
                        (c.late ? ' <span style="color:#b1432f; font-size:10.5px;">' + esc(T('지연', 'late')) + '</span>' : '');
                } },
                { id: 'text', label: T('내용', 'Content'), sort: function (c) { return c.core || c.todo || c.issue || ''; }, html: function (c) {
                    return (c.core ? '<div style="color:#222;">' + esc(c.core) + '</div>' : '') +
                           (c.todo ? '<div style="color:#1971c2; margin-top:2px;">To do: ' + esc(c.todo) + '</div>' : '') +
                           (c.issue ? '<div style="color:#b1432f; margin-top:2px;">⚠️ ' + esc(c.issue) + '</div>' : '');
                } },
                // 📅 [2026-11-17 요청] "왜 이 날짜에 이 업무가 뜨지?" — 기간이 겹치기만 해도 후보로 든다(진행 중인 일도 매일 다시 챙기라는 설계).
                //    그 기간을 같이 보여 줘야 "오늘만의 일" 로 오인하지 않는다.
                { id: 'when', label: T('기간', 'Period'), w: DTW.when, nowrap: true, firstDir: -1, sort: function (c) { return c.start || 0; },
                  html: function (c) {
                      if (!c.start) return '';
                      return (c.end && md(c.start) !== md(c.end)) ? esc(md(c.start)) + '<br>~' + esc(md(c.end)) : esc(md(c.start));
                  } },
                { id: 'ops', label: T('현황·삭제', 'Status'), w: DTW.stat, nowrap: true, align: 'center',
                  opt:  function (c) { return window._rr.statusLabel(candRows(c), c.status); },    // ▾ 상태 필터(간트와 같은 이름)
                  sort: function (c) { return window._rr.statusOrder(candRows(c), c.status); },
                  html: function (c) { return window._rr.opsHtml(candRows(c), c.status, undefined, [c.project, c.name], { cols2: true }); } }
            ]
        };
        cfg.barPre = barPre;
        // 📦 [2026-12-01 업무 묶음 2단계] 묶음으로 거르기(칸 없이 상자만) — 묶음 대표 줄이면 안의 업무 전부
        if (window.wbFilterCol) cfg.filters = [window.wbFilterCol(function (c) { return (c._g ? c._g.members : [c]).map(function (m) { return [m.project, m.name]; }); }, 'daily-search-input')];
        var built = window._ft.build('daily-cand', cfg, engineRows);
        // ⚠️ 정렬·필터가 끝난 순서 그대로 — `_dailyAdd(i)`·`_dailyCandShowMailRaw(i)` 가 이 배열의 자리로 집는다.
        window._dailyCand = built.view;
        _candBarHtml = built.bar;   // 표 위 줄은 정적 줄 끝의 #daily-cand-bar 로(paintCandBar)
        return carryTxt + errTxt + built.table;
    }

    /** 📥 보관함에 아직 프로젝트에 **배치 안 된** 업무 수 — 간트 행이 되기 전이라 후보에 없다(2026-12-21 사용자 질문의 가장 큰 이유). 못 세면 0. */
    function pendingInboxCount() {
        try {
            if (!window.TaskInbox || typeof window.TaskInbox.load !== 'function') return 0;
            return (window.TaskInbox.load() || []).filter(function (it) { return it && it.status === '대기'; }).length;
        } catch (e) { return 0; }
    }
    function pendingInboxHint() {
        var n = pendingInboxCount();
        if (!n) return '';
        return ' · <span style="color:#b36b00;">' + esc(T('📥 보관함에 아직 프로젝트에 배치 안 된 업무 ', '📥 Task inbox has not-yet-placed tasks: ') + n + T('건 — 배치되면 여기에 나옵니다', '')) + '</span>' +
               ' <a href="javascript:void(0)" onclick="window.openTaskInbox && window.openTaskInbox()">' + esc(T('보관함 열기', 'Open inbox')) + '</a>';
    }
    var _quickBusy = false;
    /** ⚡ 최신 업무 받기 — 후보를 **지금 파일 기준으로** 다시 훑는다(색인 5분 캐시 버리고, 수정 시각이 바뀐 프로젝트만 다시 읽음). 시간·건수를 알린다. */
    window._dailyQuickFetch = async function (btn) {
        if (_quickBusy) return;
        if (_other && _other.busy) { toast(T('⏳ 이미 훑는 중입니다 — ', '⏳ Already scanning — ') + _other.done + ' / ' + _other.total, 'info'); return; }
        _quickBusy = true;
        var label = btn ? btn.innerHTML : '';
        if (btn) { btn.disabled = true; btn.textContent = T('⚡ 받는 중…', '⚡ Fetching…'); }
        try {
            window._projectIndexCache = { data: null, at: 0 };       // 색인 5분 캐시 — 방금 만든 프로젝트·바뀐 담당자도 보이게
            var rg = candRange();
            var o = await window.dailyScanOtherProjects(rg.start, true, rg.end);
            var n = (window._dailyCandAll || []).length, pend = pendingInboxCount();
            toast(T('⚡ 프로젝트 ', '⚡ ') + (o.total || 0) + T('개 확인 — 새로 읽음 ', ' projects — read ') + (o.reads || 0) + T(' · 그대로 ', ' · cached ') + (o.hits || 0) +
                  ' · ' + ((o.ms || 0) / 1000).toFixed(1) + T('초 · 후보 ', 's · candidates ') + n + T('건', '') +
                  (pend ? T(' · 보관함 배치 전 ', ' · inbox pending ') + pend + T('건', '') : ''), 'success', 6000);
        } catch (e) {
            toast(T('⚠️ 받기 실패: ', '⚠️ Fetch failed: ') + (e && e.message), 'error');
        } finally {
            _quickBusy = false;
            if (btn) { btn.disabled = false; btn.innerHTML = label; }
        }
    };

    var _candBarHtml = '';
    /** 후보 표 위 줄(완료 숨김·🔗≈·훑는 중·열 필터·건수)을 정적 줄 끝 #daily-cand-bar 에 — candHtml() 이 _candBarHtml 을 채운 뒤에 부른다. */
    function paintCandBar() {
        var b = document.getElementById('daily-cand-bar');
        if (!b) return;
        b.innerHTML = _candBarHtml;
        var d = b.firstElementChild;
        if (d && d.tagName === 'DIV') d.style.margin = '0';   // 엔진 줄의 아래 여백(6px)은 바깥 줄이 이미 갖고 있다
    }
    function paintCands() {
        var el = document.getElementById('daily-cand');
        if (el) { el.innerHTML = candHtml(); paintCandBar(); }
    }
    window._dailyRepaint = function () {
        if (_doc) { paintCands(); paintMine(); }
        var dp = document.getElementById('daily-day-tbl');
        if (dp && dp.offsetWidth) { window._dailySearchRerender = true; window.dailyRenderTab(); }
        var vt = document.getElementById('daily-view-tbl');   // 📖 열람 창 표도(붉은 바·현황이 간트를 따른다)
        if (vt && _viewDoc) vt.innerHTML = viewTableHtml(_viewDoc);
    };   // js/80 — 간트 현황·삭제·핀셋이 바뀌면 후보 목록도 다시
    window._dailyToggleDone = function () { _candShowDone = !_candShowDone; paintCands(); };

    /** 📒 후보 목록을 한 프로젝트로 좁힌다(빈 값 = 전체). 목록만 다시 그린다 — 모달 전체를
     *  다시 그리면 사람이 치던 칸에서 포커스가 날아간다. */
    window._dailySetCandProj = function (v) {
        _candProj = String(v || '').trim();
        window._ftSet('daily-cand', 'proj', _candProj);   // 표의 프로젝트 열 필터와 같은 것
    };

    /** 다른 프로젝트 스캔을 지금 기간으로 다시 돈다(캐시 열쇠가 다르면 `dailyScanOtherProjects`
     *  가 알아서 새로 훑는다 — 여기서 굳이 `_other` 를 손으로 비울 필요 없다). */
    function rescanCandPeriod() {
        var rg = candRange();
        try { window.dailyScanOtherProjects(rg.start, false, rg.end); } catch (e) { /* 모달을 막지 않는다 */ }
        paintCands();
    }

    // 📅 모드 전환(오늘 ↔ 기간)은 날짜 입력칸이 보이고/숨는 **레이아웃 변화**라 통째로 다시 그린다.
    //    (검색칸은 같은 정적 영역에 있어 모드 전환 중 타이핑하고 있었다면 같이 날아간다 — 드문
    //    동시 상황이라 감수한다, 다른 전체-재렌더 동작들과 같은 수준의 트레이드오프.)
    /** 📅 [2026-11-26] 후보 기준이 바뀌었을 때(설정 js/84) — 열려 있으면 지금 기간 그대로 다시 훑어 그린다. */
    window._dailyRescan = function () { if (_doc && document.getElementById('daily-modal') && document.getElementById('daily-modal').style.display !== 'none') { render(); rescanCandPeriod(); } };
    window._dailySetCandPeriodMode = function (mode) {
        var modes = ['range', 'week', 'yesterday', 'lastweek'];
        _candPeriod.mode = (modes.indexOf(mode) !== -1) ? mode : 'today';
        render();
        rescanCandPeriod();
    };
    window._dailySetCandPeriodDate = function (which, v) {
        if (which !== 'start' && which !== 'end') return;
        _candPeriod[which] = String(v || '').trim();
        if (_candPeriod.start) rescanCandPeriod(); else paintCands();
    };

    // 🔍 디바운스 없음 — Enter 나 버튼을 눌러야만 적용된다(js/26 간트 내 검색과 같은 결정,
    //    2026-11-11 사용자 지시: "지금 검색으로 실행"). 입력칸 값은 DOM 에서 직접 읽는다(정적
    //    영역이라 타이핑 중 다시 그려지지 않으므로 그 사이 값이 안전하다).
    function syncCandReset() {   // ↺ 는 검색어가 있을 때만 보인다
        var b = document.getElementById('daily-cand-search-reset');
        if (b) b.style.display = _candQuery ? '' : 'none';
    }
    window._dailyApplyCandSearch = function () {
        var el = document.getElementById('daily-cand-search');
        _candQuery = el ? el.value.trim() : '';
        syncCandReset();
        paintCands();
    };
    window._dailyClearCandSearch = function () {
        _candQuery = '';
        var el = document.getElementById('daily-cand-search');
        if (el) el.value = '';
        syncCandReset();
        paintCands();
    };


    // 📋 [2026-11-30 사용자 요청 "내 보고 쓰기 창 담은 업무 표도 동일하게"] 담은 업무를 카드 대신 **후보·열람 표와 같은 엔진·같은 열**로.
    //    쓰기 창이라 고칠 칸은 그대로 고칠 수 있다 — 구분(고르기) · 내용 칸 안의 오늘 한 일/해야 할 일/막힌 일 입력 · 첨부(사진 카드·고르기) · ✕ 빼기.
    //    ⚠️ 버튼·입력은 표의 정렬 순서가 아니라 **`_doc.items` 의 진짜 자리(r.i)** 로 부른다 — 정렬해도 엉뚱한 업무를 고치지 않게.
    //    ⚠️ 줄에 `data-daily-item` 을 단다 — 사진 끌어놓기가 이걸로 어느 업무인지 찾는다.
    // 📐 [2026-12-17 사용자 요청 "양쪽 도표 열 폭을 맞춰줘 — 프로젝트·업무 폭 절반, 줄어든 만큼 내용에"] 담은 업무 표와 간트 후보 표가 **같은 열 폭**(고정 배치) — 내용 열만 남는 폭을 다 받는다.
    //    ⚠️ 두 표의 열은 같은 일곱(＋/✕ · 구분 · 프로젝트 · 업무 · 내용 · 기간 · 현황) — 폭은 이 한 곳에서만 고친다.
    //    ⚠️ 첫 칸은 `rp-pad`(왼쪽 18px, 붉은 바 자리) + ✕ 18px + 오른쪽 여백이라 48px 아래로 줄이면 ✕ 가 옆 칸으로 넘친다, 구분 칸은 두 글자 선택상자(46px)+여백이라 62px(2026-12-17 실측, 전엔 TOOL 4글자 때문에 78px).
    var DTW = { pin: '48px', cat: '62px', proj: '92px', task: '100px', when: '56px', stat: '72px' };   // 기간은 두 줄(`12/17` · `~12/18`)이라 좁게
    // ☑ [2026-12-21 사용자 요청 "선택 삭제(선택 후 일괄 삭제) 기능이 필요한데"] 담은 업무 표의 줄 선택 → 한 번에 빼기.
    //    선택은 **항목 객체 참조**로 든다 — 번호로 들면 하나 빼는 순간 뒤 번호가 밀려 엉뚱한 줄이 선택된다. 새 문서를 읽으면 참조가 사라져 저절로 비워진다.
    var _mineSel = [], _mineView = [];
    function mineSelPrune() { _mineSel = _mineSel.filter(function (it) { return _doc && _doc.items.indexOf(it) >= 0; }); }
    function mineSelSync() {
        mineSelPrune();
        var b = document.getElementById('daily-mine-bulk'), n = _mineSel.length;
        if (b) { b.style.display = n ? '' : 'none'; b.textContent = '🗑️ ' + T('선택 삭제 ', 'Delete selected ') + n; }
        var all = document.getElementById('daily-mine-all');
        if (all) {
            var inView = _mineView.filter(function (i) { return _mineSel.indexOf(_doc.items[i]) >= 0; }).length;
            all.checked = !!_mineView.length && inView === _mineView.length;
            all.indeterminate = inView > 0 && inView < _mineView.length;
        }
    }
    window._dailyMineSel = function (i, on) {
        var it = _doc && _doc.items[i]; if (!it) return;
        var at = _mineSel.indexOf(it);
        if (on && at < 0) _mineSel.push(it); else if (!on && at >= 0) _mineSel.splice(at, 1);
        mineSelSync();
    };
    window._dailyMineAll = function (on) {      // 거르기·정렬로 지금 **보이는** 줄만
        _mineView.forEach(function (i) { var it = _doc.items[i]; if (!it) return; var at = _mineSel.indexOf(it); if (on && at < 0) _mineSel.push(it); else if (!on && at >= 0) _mineSel.splice(at, 1); });
        var tb = document.getElementById('daily-mine-tbl');
        if (tb) [].slice.call(tb.querySelectorAll('input[data-mine-sel]')).forEach(function (c) { c.checked = _mineSel.indexOf(_doc.items[+c.getAttribute('data-mine-sel')]) >= 0; });
        mineSelSync();
    };
    window._dailyMineBulkDrop = function () {
        mineSelPrune();
        var n = _mineSel.length; if (!n) return;
        if (n > 1 && !window.confirm(T('선택한 업무 ' + n + '건을 이 노트에서 뺍니다.\n(간트 일정·프로젝트 파일은 그대로입니다)', 'Remove ' + n + ' selected tasks from this note?\n(The Gantt and project files stay as they are)'))) return;
        _mineSel.forEach(function (it) { if (it && it.auto) dismissAuto(_date, it); });
        _doc.items = _doc.items.filter(function (it) { return _mineSel.indexOf(it) < 0; });
        _mineSel = []; _emptiedByUser = true; saveDraftLocal(); render();
        if (window.showToast) window.showToast(T('🗑️ ' + n + '건을 노트에서 뺐습니다', '🗑️ Removed ' + n + ' tasks from the note'), 'success');
    };
    function mineTableHtml(ganttNames) {
        mineSelPrune();
        var openName = projName(), gdNow = window.globalData || [];
        var rows = _doc.items.map(function (it, i) {
            var pj = String(it.project || '').replace(/\.json$/i, '').trim();
            var live = (pj && pj === openName) ? liveRowOf(it) : null;
            return { i: i, it: it, cat: it.cat || '', project: pj, name: it.name || '',
                     start: (live && live.start) || it.start || 0, end: (live && live.end) || it.end || 0,
                     status: live ? live.status : String(it.status || ''), rows: live ? [live.idx] : [] };
        });
        var inp = 'flex:1; min-width:0; padding:2px 6px; border:1px solid #e3e6ea; border-radius:4px; font-size:11.5px;';
        var cfg = {
            fixed: true,
            repaint: paintMine,
            rowAttr: function (r) { return 'data-daily-item="' + r.i + '"'; },
            rowClass: function (r) { return r.rows.some(function (ri) { return gdNow[ri] && gdNow[ri]._알림; }) ? 'rp-on' : ''; },
            cols: [
                // 후보 표 첫 칸의 + (담기) 자리에 ✕ (빼기) — 열 수를 후보 표와 같은 7칸으로
                { id: 'pin', label: '', w: DTW.pin, align: 'center', tdCls: function () { return 'rp-cell rp-pad'; },
                  thHtml: function (view) {
                      _mineView = view.map(function (r) { return r.i; });
                      var inV = view.filter(function (r) { return _mineSel.indexOf(r.it) >= 0; }).length;
                      return window._rr.headHtml([].concat.apply([], view.map(function (r) { return r.rows; }))) +
                          '<div style="text-align:center; margin-top:4px;"><input type="checkbox" id="daily-mine-all" onchange="window._dailyMineAll(this.checked)" title="' + esc(T('보이는 줄 전체 선택·해제', 'Select / clear all shown rows')) + '"' +
                          (view.length && inV === view.length ? ' checked' : '') + ' style="width:14px; height:14px; margin:0; cursor:pointer;"></div>';
                  },
                  html: function (r) {
                      return window._rr.barHtml(r.rows) + '<div style="display:flex; flex-direction:column; align-items:center; gap:6px;">' +
                          '<input type="checkbox" data-mine-sel="' + r.i + '" onchange="window._dailyMineSel(' + r.i + ', this.checked)"' + (_mineSel.indexOf(r.it) >= 0 ? ' checked' : '') +
                          ' title="' + esc(T('선택(여러 줄 골라 한 번에 빼기)', 'Select (remove several at once)')) + '" style="width:14px; height:14px; margin:0; cursor:pointer;">' +
                          '<button onclick="window._dailyDropItem(' + r.i + ')" title="' + esc(T('빼기', 'Remove')) + '" style="width:18px; height:18px; border:1px solid #eeb0ac; background:#fbe4e2; color:#b1432f; border-radius:4px; cursor:pointer; font-size:10px; line-height:1; padding:0;">✕</button></div>';
                  } },
                { id: 'cat', label: T('구분', 'Role'), w: DTW.cat, nowrap: true, sort: function (r) { return r.cat || '~'; }, opt: function (r) { return r.cat; },
                  html: function (r) { return catSelect(r.i, r.cat); } },
                { id: 'proj', label: T('프로젝트', 'Project'), w: DTW.proj, sort: function (r) { return r.project; }, opt: function (r) { return r.project; },
                  html: function (r) {
                      var also = r.it.alsoProjects && r.it.alsoProjects.length
                          ? ' <span title="' + esc(r.it.alsoProjects.join('\n')) + '" style="color:#888;">' + esc(T('외 ' + r.it.alsoProjects.length, '+' + r.it.alsoProjects.length)) + '</span>' : '';
                      return r.project ? window._rr.projHtml(r.project, r.project === openName, T('지금 열린 프로젝트 — 붉은 바가 간트에 바로 반영됩니다', 'Open project'), also) : '';
                  } },
                { id: 'task', label: T('업무', 'Task'), w: DTW.task, sort: function (r) { return r.name; }, html: function (r) {
                    var it = r.it;
                    return '<b style="color:#2c5f8a;">' + esc(it.name) + '</b>' +
                        (it.mailRaw ? ' <span onclick="event.stopPropagation(); window._dailyShowMailRaw(' + r.i + ')" title="' + esc(T('메일 원문 보기 · 아웃룩으로 열기', 'View mail source · Open in Outlook')) + '" class="mail-chip">📧</span>' : '') +
                        (it.manual && !ganttNames[it.name]
                            ? ' <span title="' + esc(T('직접 추가한 업무 이름이 오늘 간트 일정 어디에도 없습니다 — 오타이거나 다른 프로젝트일 수 있습니다.', 'This manually-typed name does not match any task on today\'s Gantt schedule.')) +
                              '" style="color:#a23b2e; font-size:10.5px;">⚠️ ' + esc(T('간트에 없음', 'Not on Gantt')) + '</span>' : '');
                } },
                { id: 'text', label: T('내용', 'Content'), sort: function (r) { return r.it.core || r.it.note || ''; }, html: function (r) {
                    var it = r.it;
                    return (it.core ? '<div style="color:#222; margin-bottom:3px;">' + esc(it.core) + '</div>' : '') +
                        window.DAILY_FIELDS.map(function (f) {
                            return '<div style="display:flex; align-items:center; gap:5px; margin-top:2px;">' +
                                '<span style="flex-shrink:0; width:40px; font-size:10.5px; text-align:right; white-space:nowrap; color:' + (f.key === 'issue' ? '#b1432f' : (f.key === 'next' ? '#1971c2' : '#8a8a8a')) + ';">' +
                                  esc(window._currentLang === 'en' ? f.en : f.ko) + '</span>' +
                                '<input size="1" value="' + esc(it[f.itemKey] || '') + '" oninput="window._dailyItemField(' + r.i + ', \'' + f.itemKey + '\', this.value)" style="' + inp + '">' +
                                // 📐 [2026-12-17] ↗️ 와 📎 사진·파일 은 막힌 일 줄 오른쪽 끝에 — 전엔 사진·파일 버튼이 따로 한 줄을 차지했다
                                (f.key === 'issue'
                                    ? '<button onclick="window.dailyPromoteIssue(' + r.i + ')" title="' + esc(T('이 막힌 일을 그 업무의 [문제점] 줄로 넣습니다 — 주간 정리 문제점 표에 올라옵니다', 'Writes this blocker into the task as a [문제점] line')) +
                                      '" style="flex-shrink:0; padding:1px 6px; border:1px solid #cfe3e5; background:#eef6f7; color:#2c5f8a; border-radius:4px; font-size:10.5px; cursor:pointer;">↗️</button>' + pickBtn(String(it.name || ''), true)
                                    : '') +
                                '</div>';
                        }).join('') +
                        filesHtml(it.name, 'cards');   // 📎 첨부 사진 카드(있을 때만)는 내용 칸 아래 — 열을 늘리지 않는다
                } },
                { id: 'when', label: T('기간', 'Period'), w: DTW.when, nowrap: true, firstDir: -1, sort: function (r) { return r.start || 0; },
                  html: function (r) {
                      var txt = !r.start ? '<span style="color:#ccc;">-</span>'
                          : ((r.end && md(r.start) !== md(r.end)) ? esc(md(r.start)) + '<br>~' + esc(md(r.end)) : esc(md(r.start)) + (!r.end && r.it._contStart ? '<br>~' : ''));   // 지속 업무가 아직 진행 중이면 끝이 열려 있다
                      // 📅 [2026-12-18 사용자 "직접 입력할 때 일정을 적는 란이 없네"] 간트 행이 없는 업무(직접 추가·기간 없는 업무)는 눌러서 기간을 적는다
                      if (r.rows.length || (r.it.start && !r.it.manual)) return txt;
                      return '<button type="button" class="daily-per-btn" data-i="' + r.i + '" onclick="window._dailyPickPeriod(' + r.i + ', this)" title="' + esc(T('눌러서 기간 고르기 — 시작 → 끝(하루면 같은 날을 두 번)', 'Pick a period — start, then end (same day twice for one day)')) + '" style="border:none; background:none; padding:0; font:inherit; color:inherit; cursor:pointer; text-align:center; line-height:1.3;">' + (r.start ? txt : '<span style="color:var(--ui-accent, #00707d);">📅</span>') + '</button>';
                  } },
                { id: 'stat', label: T('현황', 'Status'), w: DTW.stat, nowrap: true, align: 'center',
                  sort: function (r) { return window._ganttStatusLabel ? window._ganttStatusLabel(r.status) : r.status; },
                  opt: function (r) { return r.status ? (window._ganttStatusLabel ? window._ganttStatusLabel(r.status) : r.status) : ''; },
                  html: function (r) { return statusSelectHtml(r.i, r.status || r.it.status) + '<div id="daily-st-hint-' + r.i + '">' + stHintHtml(r.it, r.status || r.it.status) + '</div>'; } },
            ]
        };
        // 📐 [2026-12-14 사용자 "한줄보기 정렬"] 제목 `오늘 한 일` 과 거르기 상자를 한 줄에
        cfg.barPre = '<span data-mine-title style="font-size:12.5px; font-weight:bold; color:#333; margin-right:6px;">' + esc(T('오늘 한 일', 'Done today')) + '</span>' +
            '<button id="daily-mine-bulk" onclick="window._dailyMineBulkDrop()" style="' + window._uiBtnStyle('danger') + ' margin-right:6px;' + (_mineSel.length ? '' : ' display:none;') + '">🗑️ ' + esc(T('선택 삭제 ', 'Delete selected ')) + _mineSel.length + '</button>';
        return window._ft.build('daily-mine', cfg, rows).html;
    }
    function paintMine() {
        var el = document.getElementById('daily-mine-tbl');
        if (el && _doc) { el.innerHTML = mineTableHtml(todayGanttNameSet()); paintThumbs(); }
    }

    function render() {
        var wrap = document.getElementById('daily-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'daily-modal';
            wrap.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9400; pointer-events:none; background:none;';
            document.body.appendChild(wrap);
        }
        // 🐞 [2026-11-05 신고] 닫기가 `display:none` 으로 두고 가는데 `flex` 는 **처음 만들
        //    때만** 줬다 — 그래서 한 번 닫은 뒤로는 모달이 영영 안 보였다(DOM 엔 있는데).
        //    여는 건 render 하나뿐이니 **열 때마다 다시 켠다.**
        wrap.style.display = 'flex';
        var types = window.DAILY_DAY_TYPES.map(function (t) {
            var on = _doc.dayType === t.key;
            // 💊 [2026-11-23] AI 요약 기간 버튼과 같은 칩(js/04a `_uiPillStyle`).
            return '<button onclick="window._dailySetType(\'' + t.key + '\')" style="' + uiPill(on) + '">' +
                   esc(window._currentLang === 'en' ? t.en : t.ko) + '</button>';
        }).join('');

        var exempt = (window.DAILY_DAY_TYPES.filter(function (t) { return t.key === _doc.dayType; })[0] || {}).exempt;
        // 🪟 [2026-12-17 "헤더 모달 통일성"] 헤더 안 버튼은 'AI로 정리' 와 같은 팔레트 hex(#e0f5f7/#00707d, 호버 #a3d9e0 — js/21 이 테마색으로 바꿔 읽는다). 고정 파랑 금지.
        var wNavBtn = 'width:24px; height:24px; padding:0; border:none; border-radius:6px; background:#e0f5f7; color:#00707d; font-size:11px; cursor:pointer; transition:background .15s;';
        var wNavHov = ' onmouseover="this.style.background=\'#a3d9e0\';" onmouseout="this.style.background=\'#e0f5f7\';"';
        var isToday = _date === ymd();

        // 📌 [2026-11-11 요청] "직접 추가" 로 적은 업무명이 오늘 간트 일정 어디에도 없으면
        //    배지로 알려준다 — 저장을 막지 않는다(오타일 수도, 그냥 간트에 없는 업무일 수도 있다).
        var ganttNames = todayGanttNameSet();

        var chk = _doc.items.length
            ? '<div id="daily-mine-tbl">' + mineTableHtml(ganttNames) + '</div>'
            : '<div style="color:#aaa; font-size:12px;">' + esc(T('아래에서 골라 담거나 직접 추가하세요.', 'Pick below or add manually.')) + '</div>';


        wrap.innerHTML =
'<div id="daily-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(900px,94vw); max-height:90vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
  '<div id="daily-drag" style="flex-shrink:0; padding:13px 18px; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; cursor:grab; user-select:none;">' +
    // 📅 [2026-12-17 사용자 요청 "달력으로 선택"] 날짜를 누르면 공용 달력(`showGenericCalendar`)이 뜨고, 고르면 그 날 노트로 옮긴다. ◀ ▶ 는 하루씩.
    //    지난 날짜를 쓰는 중이면 `오늘` 칩이 생긴다. 입력칸은 읽기 전용 — 직접 치지 않고 달력으로만 고른다.
    '<span style="display:flex; align-items:center; gap:4px;">📔 ' + esc(T('일일 노트', 'Daily Notes')) + ' — ' +
      '<button onclick="window._dailyWriteShift(-1)" title="' + esc(T('하루 전', 'Previous day')) + '"' + wNavHov + ' style="' + wNavBtn + '">◀</button>' +
      '<input id="daily-write-date" readonly value="' + esc(_date) + '" onclick="window.showGenericCalendar(this)" onchange="window._dailyWriteGo(this.value)" ' +
        'title="' + esc(T('눌러서 달력으로 날짜 고르기', 'Click to pick a date')) + '" ' +
        'style="width:' + (window._currentLang === 'en' ? 104 : 112) + 'px; height:24px; box-sizing:border-box; padding:0 6px; text-align:center; border:1px solid #a3d9e0; border-radius:6px; background:#fff; color:#00707d; font-size:12.5px; font-weight:bold; cursor:pointer;">' +
      '<span style="font-weight:normal; font-size:11.5px; opacity:.8;">' + esc(DAY_NAMES[window._currentLang === 'en' ? 'en' : 'ko'][new Date(_date + 'T00:00:00').getDay()]) + '</span>' +
      '<button onclick="window._dailyWriteShift(1)" title="' + esc(T('하루 뒤', 'Next day')) + '"' + wNavHov + ' style="' + wNavBtn + '">▶</button>' +
      (_date !== ymd() ? '<button onclick="window._dailyWriteGo(\'' + ymd() + '\')" title="' + esc(T('오늘 노트로', 'Back to today')) + '"' + wNavHov + ' style="' + wNavBtn + ' width:auto; padding:0 8px; font-size:11px;">' + esc(T('오늘', 'Today')) + '</button>' : '') +
      (me().name ? ' <span style="font-weight:normal; font-size:11.5px; opacity:.8;">' + esc(me().name) + '</span>' : '') + '</span>' +
    // 🔧 [2026-11-11 요청] "AI로 정리" 를 헤더로 — 팔레트 공식(bg #e0f5f7 · 테두리 #a3d9e0 ·
    //    글자 #00707d, "+추가"/"저장" 버튼과 같은 조합)이라 테마를 바꾸면 같이 바뀐다.
    // 🐛 [2026-11-17] "테두리 없이"(border:none) + onmouseover/onmouseout 조합에서 한 번
    //    Chromium 실측 렌더 버그(computed style 은 옅은 하늘색인데 실제 화면만 짙은 남색)가
    //    나서, 그땐 호버 없이 "저장"/"+추가" 와 같은 정적 테두리(border:1px)로 되돌렸었다.
    // 🎨 [2026-11-18 사용자 요청 "테두리 삭제, 팔레트 호버 기능 통일화"] js/70 `btnSt`/`btnHover`
    //    와 같은 "테두리 없음 + hover 시 배경만 진해짐" 패턴으로 다시 바꾸고, 이번엔 같은 버그가
    //    재현되는지 **실제 스크린샷(정지·호버, 새 탭 포함)으로 픽셀을 직접 확인** — 재현 없음.
    '<div style="display:flex; align-items:center; gap:7px; flex-shrink:0;">' +
      '<button id="daily-ai-btn" onclick="window.dailyAiTidy()" title="' + esc(T('담은 업무를 정리한 문장으로 묶어 줍니다', 'Groups the picked tasks into tidy sentences')) + '"' +
        ' onmouseover="this.style.background=\'#a3d9e0\';" onmouseout="this.style.background=\'#e0f5f7\';"' +
        ' style="padding:5px 11px; border:none; background:#e0f5f7; color:#00707d; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; transition:background .15s;">🤖 ' + esc(T('AI로 정리', 'Tidy with AI')) + '</button>' +
      '<button onclick="window.dailyCloseModal()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1; flex-shrink:0;">✕</button>' +
    '</div>' +
  '</div>' +
  '<div style="flex:1; min-height:0; overflow-y:auto; padding:14px 17px; display:flex; flex-direction:column;">' +
    '<div style="flex-shrink:0;">' + deletedBandHtml() +
    // 📐 [2026-12-17 사용자 요청 "일 종류가 한 줄을 차지하지 않게"] 일 종류 칩 + 저장은 아래 `직접 추가` 줄 오른쪽으로 옮겼다(전엔 따로 한 줄).
    (exempt
      ? '<div style="padding:9px 12px; background:#f4f8fb; border:1px solid #d6e6f2; border-radius:7px; font-size:12px; color:#2c5f8a; margin-bottom:10px;">' +
        esc(T('이 날은 노트가 필수는 아닙니다 — 그래도 사유가 있으면 아래에서 업무로 등록할 수 있습니다.',
              'A report is optional for this day — but if there is something to note, you can still add it as a task below.')) + '</div>'
      : '') +
    (_doc.items.length ? '' : '<div style="font-size:12.5px; font-weight:bold; color:#333; margin-bottom:4px;">' + esc(isToday ? T('오늘 한 일', 'Done today') : T('이 날 한 일', 'Done on this day')) + '</div>') +   // 업무가 있으면 표의 거르기 줄에 같이(barPre)
    // 🔧 [2026-11-11 요청] 담은 업무가 많으면 이 목록이 끝없이 늘어나 아래(직접 추가·간트
    //    불러오기·후보 목록·저장 버튼)가 전부 멀리 밀렸다 — 3개 정도 보이는 높이로 고정하고
    //    그 안에서만 스크롤한다(모달 전체 스크롤과 별개). 카드 하나 125px(실측, 글 길이와
    //    무관 — input 은 줄바꿈 안 함) × 3 + 안쪽 패딩 14px, 440px 로 확정.
    // 🔧 [2026-11-11 3차 요청] "저장" 버튼은 위 "일 종류" 줄로 옮겼다 — 이 박스는 다시
    //    목록 전용 스크롤 영역 하나로.
    // 📏 [2026-11-26 사용자 요청 "빈 안내 상자를 아래 박스 높이와 통일(줄여줘)"] 업무가 하나도 없을 땐 안내 한 줄뿐이라 아래 `직접 추가` 줄(28px)과 같은 높이로 줄인다.
    //    높이는 한 값(`DAILY_ROW_H`, 위 `직접 추가` 입력칸·추가 버튼도 같은 값)에서 나온다 — 따로 적으면 한쪽만 고쳐 다시 어긋난다.
    '<div style="' + (_doc.items.length ? '' : 'border:1px solid #e8e8e8; border-radius:7px; ') + 'margin-bottom:6px; ' + (_doc.items.length
        ? 'max-height:420px; overflow-y:auto;'
        : 'height:' + DAILY_ROW_H + 'px; box-sizing:border-box; padding:0 10px; display:flex; align-items:center;') + '">' + chk + '</div>' +
    '<div id="daily-open"></div>' +
    // 🪐 [2026-11-17 사용자 요청] "JIRA 연동"의 일일보고 쪼각 — 연결된 JIRA 프로젝트가
    //    있으면 **참고용으로만** 보여준다(items[]에는 안 쓴다). 과거 "자동 적립이 No./851/
    //    고객을 담았다" 사고(2026-11-05)가 "행 인덱스/엉뚱한 값을 업무명으로 자동 저장"
    //    에서 났던 터라, JIRA 도 똑같이 자동 채우면 같은 종류 오염이 또 난다 — 그래서
    //    사람이 읽고 **직접 옮겨 적어야만** 보고에 들어간다(빈 상자로 안 둔다 — 연결 없으면
    //    아무것도 안 그린다, 아래 `_dailyFillJiraRef`). 연결 안 된 프로젝트가 대부분이라
    //    빈 칸을 늘 보여주면 "이게 뭐지"가 되므로 처음엔 비워 두고 뒤에서 채운다.
    '<div id="daily-jira-ref"></div>' +
    '<div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:12px;">' +
      '<span style="display:flex; gap:4px; align-items:center;"><span style="font-size:11px; color:#555; white-space:nowrap;">' + esc(T('일 종류', 'Day type')) + '</span>' + types + '</span>' +
      '<span style="display:inline-block; width:1px; height:16px; background:var(--ui-cell-line, #cfd8e3); margin:0 2px;"></span>' +
      '<input id="daily-manual" placeholder="' + esc(T('직접 추가 — 업무명', 'Add manually — task name')) + '" style="flex:1 1 120px; min-width:100px; height:' + DAILY_ROW_H + 'px; box-sizing:border-box; padding:0 8px; border:1px solid #ddd; border-radius:5px; font-size:12px;" onkeydown="if(event.key===\'Enter\'){window._dailyAddManual();}">' +
      '<button onclick="window._dailyAddManual()" style="height:' + DAILY_ROW_H + 'px; box-sizing:border-box; padding:0 12px; border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:5px; font-size:12px; font-weight:bold; cursor:pointer;">+ ' + esc(T('추가', 'Add')) + '</button>' +
      // 🔧 [2026-11-11 3차 요청] "저장" 버튼은 업무 목록 박스 밖 — 일 종류와 같은 줄, 오른쪽 끝.
      '<button id="daily-save-btn" class="daily-save-btn" onclick="window._dailySave()" style="margin-left:auto; height:' + DAILY_ROW_H + 'px;">✅ ' + esc(T('저장', 'Save')) + '</button>' +
    '</div>' +
    // 🗜 [2026-11-30 사용자 요청 "한 줄 띄고" — 두 줄: ① 간트에서 불러오기 | 기간 칩 | 업무 검색 🔍 ↺ ② 완료 숨김 · ≈ 비슷 · 훑는 중 · 열 필터 · 건수(#daily-cand-bar 가 한 줄을 다 쓴다)] 예전 '한 줄' — 이름표 · 기간 칩 · 업무 검색 · 🔍 ↺ (여기까지 정적: 타이핑이 안 날아간다)
    //    + #daily-cand-bar(배경 훑기가 다시 그리는 부분: 완료 숨김 · 🔗≈ 칩 · 훑는 중 안내 · 열 필터 · 건수). 폭이 모자라면 줄이 넘어간다(flex-wrap).
    '<div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">' +
      '<span style="font-size:11px; color:#888; white-space:nowrap; margin-right:2px;">' + esc(T('간트에서 불러오기', 'From Gantt')) + '</span>' +
      '<span style="display:inline-block; width:1px; height:16px; background:var(--ui-cell-line, #cfd8e3); margin:0 4px;"></span>' +   // | 구분선(사용자 요청 줄 모양: 간트에서 불러오기 | 기간 | 검색)
      // 💊 [2026-11-23 사용자 요청] 드롭다운 → AI 요약과 같은 칩 줄(전일·금일·전주·금주·기간설정). 칩·입력칸·버튼은 공용 22px 한 벌(js/04a) + 사이 4px
      [['yesterday', '어제', 'Yesterday'], ['today', '오늘', 'Today'], ['lastweek', '지난주', 'Last week'], ['week', '이번주', 'This week'], ['range', '📅 기간설정', '📅 Range']].map(function (m) {
          return '<button onclick="window._dailySetCandPeriodMode(\'' + m[0] + '\')" style="' + uiPill(_candPeriod.mode === m[0]) + '">' + esc(T(m[1], m[2])) + '</button>';
      }).join('') +
      (_candPeriod.mode === 'range'
        ? '<input type="date" value="' + esc(_candPeriod.start) + '" onchange="window._dailySetCandPeriodDate(\'start\', this.value)" style="' + window._uiInputStyle() + ' width:120px; padding:0 4px;">' +
          '<span style="color:#aaa; font-size:11px;">~</span>' +
          '<input type="date" value="' + esc(_candPeriod.end) + '" onchange="window._dailySetCandPeriodDate(\'end\', this.value)" style="' + window._uiInputStyle() + ' width:120px; padding:0 4px;">'
        : '') +
      // 📅 [2026-12-09 사용자 요청] 보고 업무 기준(시작일만 / 기간 포함)을 ⚙️ 설정에서 이 줄로 — 켜면 기간이 걸친 업무도(js/84)
      (window._rmChipHtml ? window._rmChipHtml('daily') : '') +
      '<span style="display:inline-block; width:1px; height:16px; background:var(--ui-cell-line, #cfd8e3); margin:0 4px;"></span>' +
      '<input id="daily-cand-search" value="' + esc(_candQuery) + '" placeholder="' + esc(T('업무 검색', 'Search tasks')) + '" ' +
        'onkeydown="if(event.key===\'Enter\'){window._dailyApplyCandSearch();}" ' +
        'style="' + window._uiInputStyle() + ' width:130px;">' +
      '<button onclick="window._dailyApplyCandSearch()" title="' + esc(T('지금 검색', 'Search now')) + '" style="' + window._uiBtnStyle('accent', true) + '">🔍</button>' +
      // 🐛 [2026-11-30] ↺ 는 늘 그려 두고 검색어 유무로 보이기만 바꾼다(syncCandReset)
      '<button id="daily-cand-search-reset" onclick="window._dailyClearCandSearch()" title="' + esc(T('검색 초기화', 'Reset search')) + '" style="' + window._uiBtnStyle('danger', true) + (_candQuery ? '' : ' display:none;') + '">↺</button>' +
      '<button id="daily-quick-btn" onclick="window._dailyQuickFetch(this)" title="' + esc(T('색인·프로젝트 파일을 지금 기준으로 다시 훑어 오늘 후보를 최신으로 받습니다. 바뀐 프로젝트만 다시 읽어 보통 몇 초면 끝납니다. (새 메일을 받아 분석하는 것은 업무 보관함의 📬 받기)', 'Re-scan the project files now so today\'s candidates are up to date. Only changed projects are re-read. (Fetching new mail is the 📬 button in the task inbox.)')) + '" class="daily-quick-btn" style="margin-left:auto;">' + esc(T('⚡ 최신 업무 받기', '⚡ Fetch latest')) + '</button>' +
      '<div id="daily-cand-bar" style="flex:1 1 100%; min-width:0; margin-top:2px;"></div>' +
    '</div>' +
    '</div>' +
    // 🔧 [2026-11-11 요청] 간트 업무 후보 목록은 **모달을 키운 만큼 같이 커진다** — 위아래는
    //    고정 높이(flex-shrink:0)로 두고 이 영역만 `flex:1` 로 남는 공간을 전부 가져간다.
    //    (전엔 `max-height:190px` 로 박아 둬서 모달을 크게 늘려도 후보 칸은 그대로였다.)
    '<div id="daily-cand" style="flex:1 1 auto; min-height:110px; overflow-y:auto; margin-bottom:14px;">' + candHtml() + '</div>' +
    '<div style="flex-shrink:0;">' +
    (_doc.aiDone
      ? '<div style="margin-bottom:10px;">' +
          '<div style="font-size:12.5px; font-weight:bold; color:#1971c2; margin-bottom:3px;">🤖 ' + esc(T('오늘 한 일 (AI 정리본 — 고쳐도 됩니다)', 'Done today (AI draft — editable)')) + '</div>' +
          '<textarea rows="4" oninput="window._dailyField(\'aiDone\', this.value)" style="width:100%; box-sizing:border-box; padding:7px 9px; border:1px solid #a5c8f0; background:#f7fbff; border-radius:6px; font-size:12px; font-family:inherit; resize:vertical;">' + esc(_doc.aiDone) + '</textarea>' +
        '</div>'
      : '') +
    legacyEtcHtml() +
    fileInputHtml() + filesHtml('') +
    '</div>' +
  '</div>' +
  '<div style="flex-shrink:0; padding:9px 17px; border-top:1px solid #eee; display:flex; justify-content:space-between; align-items:center;">' +
    backBtnHtml(false) +
    '<span style="font-size:11px; color:#999;">' + esc(_doc.savedAt ? T('마지막 저장 ', 'Saved ') + new Date(_doc.savedAt).toLocaleString('ko-KR') : T('아직 저장 안 됨', 'Not saved yet')) + '</span>' +
  '</div>' +
'</div>';

        paintThumbs();
        paintCandBar();   // 🗜 후보 표 위 줄(한 줄의 오른쪽 부분)
        paintOpen();      // ↪ 이어지는 업무(원장) — 읽는 동안 모달은 기다리지 않는다
        if (window._makeDraggable) window._makeDraggable('daily-box', 'daily-drag');
        if (window._bindClickToFront) window._bindClickToFront('daily-modal');
        if (window.bringModalToFront) window.bringModalToFront('daily-modal');
    }

    var DAILY_ROW_H = 28;   // 📏 보고 창의 입력 한 줄 높이(px) — 빈 목록 안내 상자·직접 추가 입력칸·추가 버튼이 같이 쓴다
    window.dailyCloseModal = function () {
        saveDraftLocal();
        // 📎 여기서 돌려주지 않으면 사진 blob 이 탭을 여닫는 동안 계속 샘는다.
        Object.keys(_fileUrls).forEach(function (r) {
            try { URL.revokeObjectURL(_fileUrls[r]); } catch (e) { /* 무시 */ }
            delete _fileUrls[r];
        });
        var m = document.getElementById('daily-modal');
        if (m) m.style.display = 'none';
    };
    /** ✏️ 내 보고 쓰기 버튼 — 안 열려 있으면 열고, **열려 있으면 닫는다**(2026-11-26 요청 "다시 누르면 모달 닫히도록").
     *  닫기는 ✕ 와 같은 경로(`dailyCloseModal`)라 초안 저장·사진 URL 반환이 똑같이 돈다. 열려 있는지는 **계산된 display** 로 본다(인라인 style 이 비어 있어도 맞게). */
    // 📌 [2026-11-30 사용자 요청 "일일 업무보고 모달 탭을 하단에 고정"] 하단 바에 늘 있는 바로가기 칩(js/19 `_taskbarLauncher`) —
    //    누르면 내 보고 쓰기 창을 여닫는다. 다른 고정 칩(AI 문답·분석·보관함)이 놓인 뒤에 붙는다(그 줄이 DOMContentLoaded+300ms 에 만들어진다).
    function dailyLauncherOpen() {
        var m = document.getElementById('daily-modal');
        return !!m && getComputedStyle(m).display !== 'none';
    }
    function dailyLauncherInit() {
        if (!window._taskbarLauncher) return;
        window._taskbarLauncher({ id: 'daily', label: T('일일 노트', 'Daily notes'), ti: 'notebook',
                                  isOpen: dailyLauncherOpen, toggle: function () { return window.dailyToggleModal(); } });
        // ↩ [2026-11-30 사용자 요청 "고정 해제"] 열람·명단·알림 확인·엑셀 출력 칩은 뺐다 — 하단 바에 늘 있는 건 내 보고 쓰기 하나(그 창들은 ∨ 로 보통 최소화)
        // 창이 다른 길(✕·헤더 버튼·다른 페이지로 가서 숨김)로 열리고 닫혀도 칩 화살표가 따라오게 — 창(#daily-modal)은 처음 열 때 생긴다
        var watch = function (m) {
            if (!m || m._mtlObs) return;
            m._mtlObs = new MutationObserver(window._dailyLauncherRefresh);
            m._mtlObs.observe(m, { attributes: true, attributeFilter: ['style', 'class'] });
        };
        var watchAll = function () { watch(document.getElementById('daily-modal')); };
        watchAll();
        new MutationObserver(watchAll).observe(document.body, { childList: true });
    }
    window._dailyLauncherRefresh = function () {
        ['mtl-daily'].forEach(function (id) { var c = document.getElementById(id); if (c && c._mtlRefresh) c._mtlRefresh(); });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(dailyLauncherInit, 450); });
    else setTimeout(dailyLauncherInit, 450);
    window.dailyToggleModal = function () {
        var m = document.getElementById('daily-modal');
        var shown = !!m && getComputedStyle(m).display !== 'none';
        if (shown) { window.dailyCloseModal(); return; }
        return window.dailyOpenModal();
    };
    window._dailySetType = function (k) { _doc.dayType = k; saveDraftLocal(); render(); };
    window._dailyNote = function (i, v) { if (_doc.items[i]) { _doc.items[i].note = v; saveDraftLocal(); } };
    /** 업무 하나의 칸(오늘 한 일·해야 할 일·막힌 일). 다시 그리지 **않는다** — 타이핑 중이다. */
    window._dailyItemField = function (i, key, v) {
        if (_doc.items[i]) {
            _doc.items[i][key] = v; saveDraftLocal();
            var h = key === 'note' && document.getElementById('daily-st-hint-' + i);   // 다시 그리지 않고 안내만 — 치던 칸의 포커스를 지킨다
            if (h) { var sel = h.parentNode && h.parentNode.querySelector('select'); h.innerHTML = stHintHtml(_doc.items[i], sel ? sel.value : _doc.items[i].status); }
        }
    };
    window._dailyItemCat = function (i, v) {
        if (_doc.items[i]) { _doc.items[i].cat = String(v || '').trim(); saveDraftLocal(); render(); }
    };
    window._dailyField = function (k, v) { _doc[k] = v; saveDraftLocal(); };
    // 🗑️ 사람이 **직접** 뺀 것만 표시한다 — 이 표시가 있어야 빈 저장(=지우기)이 통과한다.
    //    ⚠️ 낡은 초안이나 배경 경로가 비운 것은 이 표시를 못 얻는다(그래서 여전히 막힌다).
    window._dailyDropItem = function (i) {
        var gone = _doc.items[i];
        if (gone && gone.auto) dismissAuto(_date, gone);   // 자동으로 담긴 걸 뺐으면 다음 저장에 되살리지 않는다
        _doc.items.splice(i, 1); _emptiedByUser = true; saveDraftLocal(); render();
    };
    function addCand(c, noRender) {
        if (!c) return;
        var it = { name: c.name, project: c.project, cat: c.cat || '',
                   note: c.todo || '', fromMail: !!c.isMail, rowIdx: c.idx,
                   mailRaw: c.mailRaw || null };
        // 📋 [2026-11-30 "열람용도 동일하게"] 후보 표의 내용·기간·현황을 같이 적어 둔다(열람 창이 같은 칸을 보인다)
        if (c.core) it.core = c.core;
        if (c.start) it.start = c.start;
        if (c.end) it.end = c.end;
        if (c.status) it.status = c.status;
        // 🔗 같은 메일 묶음의 대표를 담으면 **한 건**으로 담고, 같이 묶여 있던 다른 프로젝트는 적어 둔다(그 프로젝트 후보도 이미 담긴 것으로 친다)
        var also = c._g ? c._g.projects.filter(function (p) { return p !== String(c.project || '').trim(); }) : [];
        if (also.length) it.alsoProjects = also;
        _doc.items.push(it);
        saveDraftLocal(); if (!noRender) render();
    }
    window._dailyAdd = function (i) { addCand((window._dailyCand || [])[i]); };
    window._dailyAddC = function (cid) { addCand((window._dailyCandAll || [])[cid]); };   // 펼친 묶음의 한 프로젝트 줄 — 그것만
    // 📧 [2026-11-11] 간트 다른 곳과 똑같이 `showMailRawModal()` 하나만 부른다 — 이 모달 전용
    //    팝업을 새로 만들지 않는다(그래야 "아웃룩으로 열기"도 그대로 딸려 온다).
    window._dailyShowMailRaw = function (i) {
        var it = _doc.items[i];
        if (it && it.mailRaw && window.showMailRawModal) window.showMailRawModal(it.mailRaw);
    };
    window._dailyCandShowMailRawC = function (cid) {
        var c = (window._dailyCandAll || [])[cid];
        if (c && c.mailRaw && window.showMailRawModal) window.showMailRawModal(c.mailRaw);
    };
    window._dailyCandShowMailRaw = function (i) {
        var c = (window._dailyCand || [])[i];
        if (c && c.mailRaw && window.showMailRawModal) window.showMailRawModal(c.mailRaw);
    };
    /** 📅 직접 추가한 업무의 기간 — 달력을 두 번 띄운다(시작 → 끝). 같은 날을 두 번 고르면 하루. 기간 없이 닫으면 그대로. */
    window._dailyPickPeriod = function (i, btn) {
        var it = _doc && _doc.items[i]; if (!it || !btn) return;
        btn.removeAttribute('data-start'); btn.value = '';
        btn.onchange = function () {
            var v = btn.value; if (!v) return;
            var a = btn.getAttribute('data-start');
            if (!a) {
                btn.setAttribute('data-start', v);
                setTimeout(function () {   // 달력이 이 change 뒤에 스스로 닫히므로 한 틱 뒤에 다시 연다
                    if (window.showGenericCalendar) window.showGenericCalendar(btn);
                    if (window.showToast) window.showToast(T('이제 끝 날짜를 고르세요 (하루면 같은 날)', 'Now pick the END date (same day for one day)'), 'info');
                }, 0);
                return;
            }
            btn.removeAttribute('data-start'); btn.onchange = null;
            var b = v; if (b < a) { var x = a; a = b; b = x; }
            it.start = Date.parse(a + 'T00:00:00'); it.end = Date.parse(b + 'T00:00:00'); delete it._endAuto; delete it._contStart;   // 사람이 고른 기간이 이긴다
            saveDraftLocal(); render();
        };
        if (window.showGenericCalendar) window.showGenericCalendar(btn);
        if (window.showToast) window.showToast(T('시작 날짜를 고르세요', 'Pick the START date'), 'info');
    };
    window._dailyAddManual = function () {
        var el = document.getElementById('daily-manual');
        var v = el ? el.value.trim() : '';
        if (!v) return;
        _doc.items.push({ name: v, project: projName(), cat: '', note: '', manual: true, status: '진행' });
        if (el) el.value = '';
        saveDraftLocal(); render();
    };
    window._dailySave = async function () {
        // 열린 프로젝트의 간트 행은 **지금 간트 상태**가 진실 — 저장 때 노트 항목 상태에 맞춘다(원장에 같은 값이 남게)
        try {
            var openN = projName();
            (_doc.items || []).forEach(function (it) {
                var pj = String((it && it.project) || '').replace(/\.json$/i, '').trim(), lv = (it && pj && pj === openN) ? liveRowOf(it) : null;
                if (lv && lv.status) it.status = stOf(lv.status);
            });
        } catch (e) { /* 맞추기 실패가 저장을 막지는 않는다 */ }
        var btn = document.getElementById('daily-save-btn');
        if (btn) { btn.disabled = true; btn.textContent = '⏳'; }
        try {
            var res = await window.dailySave(_doc, { allowEmpty: _emptiedByUser });
            if (res && res.deleted) {
                // ⚠️ 되돌릴 거리는 **지워지기 전 NAS 내용**(`res.prev`)이다 — 화면의 `_doc` 은
                //    사람이 방금 비운 **빈 것**이라, 그걸 담아 두면 되돌려도 빈 보고가 돌아온다
                //    (하네스가 바로 이걸 잡았다).
                _deleted = res.prev;
                _doc = emptyDoc(_date);
                _emptiedByUser = false;
                _sig = sigOf(_doc);
                toast('🗑️ ' + T(_date === ymd() ? '오늘 노트를 지웠습니다.' : _date + ' 노트를 지웠습니다.', 'Deleted the note for ' + _date + '.'), 'info', 6000);
            } else {
                _doc = res;
                _deleted = null;
                _emptiedByUser = false;
                _sig = sigOf(_doc);
                toast('✅ ' + T('일일 노트를 저장했습니다.', 'Daily notes saved.'), 'success');
            }
            render();
            if (document.getElementById('tab-daily') && document.getElementById('tab-daily').classList.contains('active')) {
                window.dailyRenderTab();
            }
        } catch (e) {
            if (e.conflict) { _doc = e.conflict; render(); }
            toast('⚠️ ' + e.message, 'warning', 9000);
            if (window._issueLog) {
                try { window._issueLog({ domain: 'daily-report', kind: 'save_failed', result: { errorRaw: e.message } }); }
                catch (e2) { /* 기록 실패가 저장을 막지는 않는다 */ }
            }
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = '✅ ' + T('저장', 'Save'); }
        }
    };

    // ══════════════════════════════════════════════════════════════════════
    // 6-B. 📎 사진·파일 첨부 — 바이트는 보고 JSON **밖**에
    // ══════════════════════════════════════════════════════════════════════
    // 보고엔 참조만 남기고 바이트는 `DAILY_PATHS.filesDir` 에 둔다(메일 원문을 밖으로
    // 뺀 js/54 와 같은 이유 — JSON 이 커지면 "읽고‑고쳐‑통째로 쓰기" 한 번에 날아갈 양이 커진다).
    //
    // ⚠️ 올리기는 **고른 즉시** 한다. 저장 버튼까지 들고 있으면 모달을 닫는 순간 사라진다.
    //    대신 "저장 안 한 보고 + 이미 올라간 바이트"가 잠깐 생긴다(고아 바이트).
    //    고아는 해롭지 않다 — 해로운 건 **참조가 가리키는 파일이 없는 쪽**이고, 그건
    //    조용한 거짓말이라 모달을 열 때 폴더 목록 1콜로 대조해 화면에 드러낸다(`missing`).

    /** 종류별 아이콘. 종류 판정은 js/42 `DOC_FILE_KINDS`(데이터) 하나만 쓴다. */
    var DAILY_FILE_ICONS = {
        image: '🖼️', pdf: '📕', excel: '📊', word: '📘', ppt: '📙', hwp: '📗',
        text: '📄', html: '🌐', archive: '🗜️', cad: '📐', media: '🎬', exe: '⛔'
    };
    var _fileUrls = {};          // rel → objectURL (다시 그릴 때 또 내려받지 않게)

    function fileKind(name) { return window._docKindOf ? window._docKindOf(name) : null; }
    function fileIcon(name) { var k = fileKind(name); return (k && DAILY_FILE_ICONS[k.k]) || '📎'; }
    function isImg(name) { var k = fileKind(name); return !!(k && k.k === 'image'); }

    function sizeTxt(n) {
        n = +n || 0;
        if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
        if (n >= 1024) return Math.round(n / 1024) + ' KB';
        return n + ' B';
    }

    function toB64(blob) {
        return new Promise(function (resolve, reject) {
            var fr = new FileReader();
            fr.onload = function () {
                var s = String(fr.result || '');
                var i = s.indexOf(',');                 // `data:…;base64,` 접두어를 뗀다
                resolve(i >= 0 ? s.slice(i + 1) : s);
            };
            fr.onerror = function () { reject(new Error(T('파일을 읽지 못했습니다', 'Could not read the file'))); };
            fr.readAsDataURL(blob);
        });
    }

    /**
     * 📐 **사진만** 줄인다 — 현장 사진은 긴 변 2000px 이면 보고용으로 충분하고,
     *    원본이면 8MB 사진 하나가 base64 11MB 로 올라가 사람이 그만큼 기다린다.
     * ⚠️ 문서(PDF·엑셀·도면)는 **건드리지 않는다** — 내용이 달라진다.
     * ⚠️ 줄여서 더 커지면(이미 압축된 jpg 등) 원본을 쓴다.
     */
    async function prepare(file) {
        var out = { blob: file, name: String(file.name || 'file') };
        var max = +window.DAILY_POLICY.imgMaxPx || 0;
        if (!max || !isImg(out.name) || /\.(svg|gif)$/i.test(out.name)) return out;
        var url = '';
        try {
            url = URL.createObjectURL(file);
            var img = await new Promise(function (res, rej) {
                var im = new Image();
                im.onload = function () { res(im); };
                im.onerror = function () { rej(new Error('이미지를 열지 못했습니다')); };
                im.src = url;
            });
            var w = img.naturalWidth, h = img.naturalHeight, lng = Math.max(w, h);
            if (!lng || lng <= max) return out;
            var r = max / lng;
            var cv = document.createElement('canvas');
            cv.width = Math.round(w * r);
            cv.height = Math.round(h * r);
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            var blob = await new Promise(function (res) { cv.toBlob(res, 'image/jpeg', 0.88); });
            if (blob && blob.size < file.size) {
                out.blob = blob;
                out.name = out.name.replace(/\.(png|bmp|tiff?|webp|heic|heif)$/i, '.jpg');
            }
        } catch (e) {
            console.warn('[일일보고] 사진 줄이기 실패 — 원본으로 올립니다:', e.message);
        } finally {
            if (url) { try { URL.revokeObjectURL(url); } catch (e2) { /* 무시 */ } }
        }
        return out;
    }

    /** 이 보고에서 안 쓰인 이름으로 — 겹치면 먼저 올린 사진이 조용히 덮인다. */
    function uniqueSafeName(files, rawName) {
        var base = window.DAILY_PATHS.safeName(rawName);
        var taken = {};
        (files || []).forEach(function (f) { if (f && f.safe) taken[f.safe] = 1; });
        if (!taken[base]) return base;
        var dot = base.lastIndexOf('.');
        var stem = dot > 0 ? base.slice(0, dot) : base;
        var ext = dot > 0 ? base.slice(dot) : '';
        for (var n = 2; n < 999; n++) {
            if (!taken[stem + '-' + n + ext]) return stem + '-' + n + ext;
        }
        return stem + '-' + Date.now() + ext;
    }

    /**
     * 참조가 가리키는 파일이 **정말 있는지** 폴더 목록 1콜로 대조한다.
     * ⚠️ 목록이 비면 **판정하지 않는다** — `nasAppFile.list` 는 권한 거부·오류를
     *    빈 배열로 돌려주므로(의도된 설계), 그걸 "없다"로 읽으면 멀쩡한 첨부가
     *    전부 ⚠️ 로 보인다("없음"과 "못 봄"을 섞지 말 것).
     */
    async function markMissing(doc) {
        if (!doc || !(doc.files || []).length) return doc;
        try {
            var items = await window.nasAppFile.list(window.DAILY_PATHS.filesDir(doc.date));
            if (!items || !items.length) return doc;
            var have = {};
            items.forEach(function (it) { if (it && it.name) have[it.name] = 1; });
            doc.files.forEach(function (f) {
                f.missing = !have[String(f.rel || '').split('/').pop()];
            });
        } catch (e) { /* 못 보면 아무 말도 안 한다 */ }
        return doc;
    }

    /** 고른 파일들을 올리고 참조를 담는다. 한 개가 실패해도 나머지는 올린다. */

    // ══ 업무 구분(HW·FW·ME…) ══════════════════════════════════════════════
    //  목록은 `window.WBS_DISCIPLINE_CATEGORIES`(js/04k, 데이터) 하나 — 여기 박지 않는다.
    //  ⚠️ 그 목록에 없는 값(옛 데이터·AI가 적은 값)이 와도 **지우지 않고** 선택지에 더한다.
    function catList(cur) {
        var base = (window.WBS_DISCIPLINE_CATEGORIES || []).slice();
        var c = String(cur || '').trim();
        if (c && base.indexOf(c) < 0) base.push(c);
        return base;
    }
    // 🔤 [2026-12-17 사용자 요청 "구분 드롭다운은 두 글자만 — TOOL 4글자 때문에 너비를 못 줄인다"] 표에는 **두 글자 약칭**만 보인다(전체 이름은 말풍선).
    //    약칭은 데이터 — 목록에 없는 긴 값(옛 데이터·AI 가 적은 값)은 앞 두 글자로. 저장값은 그대로(간트 담당구분과 같은 전체 이름).
    window.DAILY_CAT_SHORT = window.DAILY_CAT_SHORT || { TOOL: 'TL', BLU: 'BL', TSP: 'TS', LCM: 'LC', SAL: 'SA', ETC: 'ET' };
    function catShort(c) {
        c = String(c || '').trim();
        if (c.length <= 2) return c;
        return (window.DAILY_CAT_SHORT && window.DAILY_CAT_SHORT[c]) || c.slice(0, 2);
    }
    function catBadge(cat) {
        cat = String(cat || '').trim();
        if (!cat) return '';
        return '<span title="' + esc(cat) + '" style="display:inline-block; padding:0 5px; margin-right:4px; border-radius:3px; '
             + 'background:#eef2f6; color:#50616f; font-size:10px; font-weight:bold; vertical-align:middle;">'
             + esc(catShort(cat)) + '</span>';
    }
    function catSelect(i, cur) {
        var opts = ['<option value="" label="' + esc(T('구분', 'Cat.')) + '">' + esc(T('구분', 'Cat.')) + '</option>'];
        catList(cur).forEach(function (c) {
            // label = 닫힌 상자·목록에 보이는 글자(두 글자), 본문 = 전체 이름 — 상자 너비가 가장 긴 **보이는 글자**로 정해지므로 TOOL 이 너비를 잡아먹지 않는다
            opts.push('<option value="' + esc(c) + '" label="' + esc(catShort(c)) + '" title="' + esc(c) + '"' + (c === cur ? ' selected' : '') + '>' + esc(c) + '</option>');
        });
        return '<select onchange="window._dailyItemCat(' + i + ', this.value)" '
             + 'title="' + esc(T('업무 구분 — 간트차트의 담당구분과 같은 값입니다', 'Discipline — same values as the Gantt chart') + (cur ? ' · ' + cur : '')) + '" '
             + 'style="width:46px; padding:1px 0 1px 2px; border:1px solid ' + (cur ? '#a5c8f0' : '#ddd') + '; border-radius:4px; '
             + 'background:' + (cur ? '#eef6ff' : '#fff') + '; color:#50616f; font-size:10.5px;">'
             + opts.join('') + '</select>';
    }

    /**
     * 하루 보기 표에서 행을 **더블클릭** — 내 보고 쓰기를 연다(2026-11-05 요청).
     * ⚠️ 남의 행에서는 열지 않는다 — 한 파일에 쓰는 사람이 하나라는 게 이 설계의 불변식이고,
     *    열어 주면 "고칠 수 있다"고 약속하는 꼴이 된다. 대신 왜 안 되는지 말한다.
     */
    window._dailyRowDbl = function (key, dateStr) {
        var mine = String(key || '').toLowerCase() === String(myKey() || '').toLowerCase();
        var dRow = dateStr || window._dailyTabDate || ymd();   // 월 보기 줄은 그 줄의 날짜
        // 📖 [2026-11-30] 남의 행은 쓰기 대신 **열람 창**으로 — 고칠 수 없다는 건 열람 창이 '열람 전용' 으로 말한다
        if (!mine) { window.dailyOpenView(key, dRow); return; }
        window.dailyOpenModal(dRow);
    };

    // ══ 📖 열람 창 — 누구 보고든 **읽기만** (2026-11-30 사용자 요청) ═════════════════════════
    //    "작성·수정은 로그인한 본인만, 열람은 모두. 열람 창은 내 보고 쓰기와 따로 — 남이 눌러도 쓰기 창과 겹치지 않게."
    //    · 쓰기 창(#daily-modal)은 처음부터 **내 계정 파일만** 연다(dailyOpenModal 이 myKey() 로만 경로를 만든다) — 그건 그대로.
    //    · 이 창은 별도 DOM(#daily-view-modal)이고 입력칸이 하나도 없다 — 저장 경로를 아예 안 탄다.
    //    · 첨부·메일 원문은 **이 창 전용 배열**로 연다 — 표의 `_dailyDayFiles` 는 60초 자동 갱신 때 비워져
    //      열어 둔 창의 칩이 엉뚱한 파일을 가리키게 된다.
    window._dailyViewFiles = [];
    window._dailyViewMailRaw = [];
    // 📷 [2026-11-30 사용자 요청 "열람 창 첨부 사진 클릭하면 크게 보여줘"] 사진은 앱 안에서 크게 — 공용 라이트박스(js/22e
    //    `_openImageLightbox`, PARTS 사진과 같은 창: 끌기·‹ ›·←→·Esc). 같은 업무에 붙은 사진끼리 넘긴다.
    //    사진이 아니거나 그림을 못 받으면 예전처럼 연결 프로그램(dailyOpenRel).
    //    열람 창·쓰기 창이 같은 함수(`showPhotos`)를 쓴다 — 두 벌이면 한쪽만 고쳐진다.
    async function showPhotos(group, f) {
        if (!f || !isImg(f.name) || f.missing || !window._openImageLightbox) return false;
        var seen = {}, same = (group || []).filter(function (x) {
            if (!x || !isImg(x.name) || x.missing || seen[x.rel]) return false;
            seen[x.rel] = 1; return true;
        });
        try {
            var urls = await Promise.all(same.map(function (x) { return fileUrl(x.rel, x.name).catch(function () { return null; }); }));
            var imgs = [], start = 0;
            same.forEach(function (x, k) {
                if (!urls[k]) return;
                if (x.rel === f.rel) start = imgs.length;
                imgs.push({ data: urls[k], name: x.name });
            });
            if (!imgs.length) return false;
            window._openImageLightbox(imgs, start, f.name, function (ix) {
                var t = document.getElementById('ep-lightbox-title');
                if (t && imgs[ix]) t.textContent = '📷 ' + imgs[ix].name;
            });
            return true;
        } catch (e) { console.warn('[일일보고] 사진을 크게 못 보여 연결 프로그램으로 엽니다:', e.message); return false; }
    }
    window.dailyOpenViewFile = async function (i) {
        var all = window._dailyViewFiles || [], f = all[i];
        if (!f) return;
        if (f.grp && await showPhotos(all.filter(function (x) { return x.grp === f.grp; }), f)) return true;
        return window.dailyOpenRel(f.rel, f.name);
    };
    window.dailyOpenViewMailRaw = function (i) {
        var r = (window._dailyViewMailRaw || [])[i];
        if (r && window.showMailRawModal) window.showMailRawModal(r);
    };
    window.dailyCloseView = function () {
        var m = document.getElementById('daily-view-modal');
        if (m) m.style.display = 'none';
    };

    /** 누구 보고든 그 날 것을 읽기 전용 창으로. 하루 보기에서 막 읽은 것이 있으면 그걸 쓴다(NAS 를 또 안 읽는다). */
    window.dailyOpenView = async function (key, dateStr) {
        key = String(key || '').trim();
        if (!key) return;
        rememberOpener();
        var date = dateStr || window._dailyTabDate || ymd();
        var lk = key.toLowerCase();
        var cache = (_dailyDayCache && _dailyDayCache.date === date) ? _dailyDayCache : null;
        var d = cache ? ((cache.docs || []).filter(function (x) { return String((x && x.key) || '').toLowerCase() === lk; })[0] || null) : undefined;
        if (d === undefined) {
            try { d = await window.dailyLoad(date, key); }
            catch (e) { toast('⚠️ ' + T('노트를 읽지 못했습니다: ', 'Could not read the note: ') + e.message, 'error', 7000); return; }
        }
        var who = (cache && (cache.roster || []).filter(function (m) { return String(m.key || '').toLowerCase() === lk; })[0]) || null;
        var name = (d && d.name) || (who && who.name) || key;
        var mine = lk === String(myKey() || '').toLowerCase();
        renderView({ key: key, date: date, name: name, mine: mine, d: d });
    };


    // 📋 [2026-11-30 사용자 요청 "열람 정보 표시의 통일성"] 열람 창 표는 '간트에서 불러오기' 후보 표와 **같은 엔진·같은 칸 모양**
    //    (js/79 `_ft` — 구분 배지 · 프로젝트(📂=열린 프로젝트) · 업무 굵은 파랑 + 📧 · 내용 = 한 일 검정 / To do 파랑 / ⚠️ 막힌 일 빨강 + 첨부).
    //    정렬·열 필터도 같이 딸려 온다. 상태는 표 id 'daily-view' 에 모이고 창을 열 때마다 비운다.
    var _viewDoc = null;
    function liveRowOf(it) {
        var gd = window.globalData || [], ci = window.colIdx || {};
        var row = null, ri = -1;
        if (it.rowIdx != null && gd[it.rowIdx] && rowName(gd[it.rowIdx]) === it.name) { row = gd[it.rowIdx]; ri = it.rowIdx; }
        if (!row) for (var i = 1; i < gd.length; i++) { if (gd[i] && rowName(gd[i]) === it.name) { row = gd[i]; ri = i; break; } }
        if (!row) return null;
        var s = row._calcStartTs || 0, e = row._calcPlanTs || 0;
        return { idx: ri, start: s, end: e, status: (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '') : '' };
    }
    // 📖 [2026-11-30 사용자 요청 "열람 창도 내 보고 쓰기처럼 Detail 한 정보 모두 — 수정·삭제만 안 되게"]
    //    첨부는 쓰기 창과 같은 **사진 카드**(썸네일·파일 이름) — 지우기 ✕·업무 고르기·파일 고르기는 없다.
    //    번호는 열람 창 전용 배열(`_dailyViewFiles`) — 표가 다시 그려져도 제 파일을 연다.
    // 🔎 [2026-11-30 사용자 요청 "다른 사용자 일일 보고는 내 보고와 같이 자세하게 볼 수 없어?"]
    //    보고 파일엔 담을 때 적어 둔 것만 있다 — 오늘 이전에 담았거나 아직 새 앱이 아닌 PC 에서 담은 업무는
    //    핵심내용·기간·현황·메일 원문이 비어 있다. 그 업무의 **프로젝트 파일**(간트에서 불러오기와 같은 훑기 `scanProjectFile`)에서
    //    같은 업무를 찾아 채운다 — 화면에만 쓰고 남의 보고 파일엔 안 쓴다(쓰는 사람은 본인 하나).
    //    열린 프로젝트는 지금 간트(`liveRowOf`)가 이긴다. 프로젝트 파일은 `updated_at` 이 그대로면 다시 안 읽는다, 5분마다 새로 본다.
    var _pdState = {};                       // 프로젝트 → { at, byName, byIdx } | { at, loading:true }
    var PD_TTL = 5 * 60 * 1000;
    function projKeyOf(it) { return String((it && it.project) || '').replace(/\.json$/i, '').trim(); }
    function collectDetail(ctx) {
        var gd = (ctx && ctx.rows) || [], ci = (ctx && ctx.ci) || {}, byName = {}, byIdx = {};
        for (var i = 1; i < gd.length; i++) {
            var row = gd[i];
            if (!row) continue;
            var nm = rowName(row);
            if (!nm) continue;
            var s = row._calcStartTs, e = row._calcPlanTs;
            if (!s && ci.start != null && ci.start !== -1) s = tsOf(row[ci.start]);
            if (!e && ci.plan != null && ci.plan !== -1) e = tsOf(row[ci.plan]);
            var content = (ci.content != null && ci.content !== -1) ? String(row[ci.content] || '') : '';
            var p = window._mailContentParse ? window._mailContentParse(content) : {};
            var dt = { core: oneLine(p.core || '', 140), start: s || 0, end: e || 0,
                       status: (ci.status != null && ci.status !== -1) ? String(row[ci.status] || '') : '',
                       mailRaw: row._mailRaw || null };
            byIdx[i] = { name: nm, d: dt };
            if (!byName[nm]) byName[nm] = dt;
        }
        return { byName: byName, byIdx: byIdx };
    }
    function detailOf(it) {
        var st = _pdState[projKeyOf(it)];
        if (!st || !st.byName || !it) return null;
        var x = (it.rowIdx != null) ? st.byIdx[it.rowIdx] : null;
        if (x && x.name === it.name) return x.d;
        return st.byName[it.name] || null;
    }
    /** 아직 안 읽은(또는 5분 지난) 프로젝트만 읽는다. 새로 읽은 게 있으면 true — 부르는 쪽이 한 번 다시 그린다. */
    async function ensureProjDetails(items) {
        var open = projName(), now = Date.now(), want = {};
        (items || []).forEach(function (it) {
            var pj = projKeyOf(it);
            if (!pj || pj === open || !it || !it.name) return;
            var st = _pdState[pj];
            if (st && (st.loading || now - st.at < PD_TTL)) return;
            want[pj] = 1;
        });
        var pjs = Object.keys(want);
        if (!pjs.length) return false;
        pjs.forEach(function (pj) { _pdState[pj] = { at: now, loading: true }; });
        var list = [];
        try {
            list = (typeof window._msLoadProjectIndex === 'function') ? await window._msLoadProjectIndex()
                 : (((await window.nasAppFile.get('App_Config/project_index.json', { json: true })) || {}).projects || []);
        } catch (e) { list = []; }
        var changed = false;
        for (var i = 0; i < pjs.length; i++) {
            var pj = pjs[i];
            var entry = (list || []).filter(function (p) { return p && String(p.file_name || '').replace(/\.json$/i, '').trim() === pj; })[0];
            var st = { at: Date.now(), byName: {}, byIdx: {} };
            if (entry) {
                try {
                    var got = await scanProjectFile(entry, 'detail', collectDetail, false);
                    if (got && got.byName) { st.byName = got.byName; st.byIdx = got.byIdx; changed = true; }
                } catch (e) { console.warn('[일일보고] 업무 상세를 못 읽은 프로젝트:', pj, e.message); }
            }
            _pdState[pj] = st;
        }
        return changed;
    }
    window._dailyProjDetailState = _pdState;   // 진단용(읽기만)

    var _viewGrp = 0;   // 카드 묶음(한 업무의 사진들) — 크게 보기에서 ‹ › 로 넘길 범위
    function viewFileCards(list) {
        var grp = ++_viewGrp;
        return list.map(function (f) {
            var gi = window._dailyViewFiles.push({ rel: f.rel, name: f.name, grp: grp }) - 1;
            var th = isImg(f.name) && !f.missing
                ? '<div id="daily-vth-' + gi + '" data-vth="' + gi + '" style="width:100%; height:46px; border-radius:5px 5px 0 0; background:#f1f3f5 center/cover no-repeat; display:flex; align-items:center; justify-content:center; font-size:16px; color:#bbb;">🖼️</div>'
                : '<div style="width:100%; height:46px; border-radius:5px 5px 0 0; background:#f6f7f9; display:flex; align-items:center; justify-content:center; font-size:18px;">' + (f.missing ? '⚠️' : fileIcon(f.name)) + '</div>';
            return '<div onclick="window.dailyOpenViewFile(' + gi + ')" title="' + esc(f.name) + '" style="cursor:pointer; width:78px; border:1px solid #e4e7ea; border-radius:6px; overflow:hidden; background:#fff;">' + th +
                     '<div style="padding:3px 4px; font-size:9.5px; color:#333; line-height:1.2; word-break:break-all; max-height:22px; overflow:hidden;">' + esc(f.name) + '</div>' +
                   '</div>';
        }).join('');
    }
    function paintViewThumbs() {
        var host = document.getElementById('daily-view-body');
        if (!host) return;
        [].forEach.call(host.querySelectorAll('[data-vth]'), function (el) {
            if (el.getAttribute('data-done')) return;
            var f = window._dailyViewFiles[+el.getAttribute('data-vth')];
            if (!f) return;
            el.setAttribute('data-done', '1');
            fileUrl(f.rel, f.name).then(function (u) {
                if (u) { el.style.backgroundImage = 'url("' + u + '")'; el.textContent = ''; }
            }).catch(function () { /* 썸네일 하나 못 그려도 목록은 쓴다 */ });
        });
    }
    function viewTableHtml(d) {
        var openName = projName();
        var rows = (d.items || []).filter(function (it) { return it && it.name; }).map(function (it) {
            var pj = String(it.project || '').replace(/\.json$/i, '').trim();
            var live = (pj && pj === openName) ? liveRowOf(it) : null;   // 지금 열린 프로젝트면 간트의 지금 값
            var dt = live ? null : detailOf(it);                            // 아니면 그 프로젝트 파일의 값(ensureProjDetails)
            return { cat: it.cat || '', project: pj, name: it.name, also: it.alsoProjects || [],
                     mailRaw: it.mailRaw || (dt && dt.mailRaw) || null, core: String(it.core || (dt && dt.core) || '').trim(), note: String(it.note || '').trim(), next: String(it.next || '').trim(),
                     issue: String(it.issue || '').trim(), files: filesOf(d, it.name),
                     start: (live && live.start) || (dt && dt.start) || it.start || 0, end: (live && live.end) || (dt && dt.end) || it.end || 0,
                     status: live ? live.status : ((dt && dt.status) || String(it.status || '')),
                     rows: live ? [live.idx] : [] };
        });
        var chips = function (list) {
            return list.map(function (f) {
                var gi = window._dailyViewFiles.push({ rel: f.rel, name: f.name }) - 1;
                return '<span onclick="window.dailyOpenViewFile(' + gi + ')" title="' + esc(f.name) + '" style="cursor:pointer; margin:0 2px; font-size:13px;">' + fileIcon(f.name) + '</span>';
            }).join('');
        };
        var gdNow = window.globalData || [];
        var cfg = {
            empty: T('적은 업무가 없습니다.', 'No tasks.'),
            rowClass: function (r) { return r.rows.some(function (ri) { return gdNow[ri] && gdNow[ri]._알림; }) ? 'rp-on' : ''; },
            repaint: function () { var el = document.getElementById('daily-view-tbl'); if (el && _viewDoc) { el.innerHTML = viewTableHtml(_viewDoc); paintViewThumbs(); } },
            cols: [
                // 🚩 [2026-11-30 "열람 창 첫 칸에도 붉은 바"] 후보 표 첫 칸과 같은 바 — 열린 프로젝트 업무만 눌러진다(그 외는 이유 말풍선)
                { id: 'pin', label: '', w: '18px', align: 'center', tdCls: function () { return 'rp-cell rp-pad'; },
                  thHtml: function (view) { return window._rr.headHtml([].concat.apply([], view.map(function (r) { return r.rows; }))); },
                  html: function (r) { return window._rr.barHtml(r.rows); } },
                { id: 'cat', label: T('구분', 'Role'), w: '58px', nowrap: true, sort: function (r) { return r.cat || '~'; }, opt: function (r) { return r.cat; },
                  html: function (r) { return catBadge(r.cat); } },
                { id: 'proj', label: T('프로젝트', 'Project'), sort: function (r) { return r.project; }, opt: function (r) { return r.project; },
                  html: function (r) {
                      var also = r.also.length ? ' <span title="' + esc(r.also.join('\n')) + '" style="color:#888;">' + esc(T('외 ' + r.also.length, '+' + r.also.length)) + '</span>' : '';
                      return r.project ? window._rr.projHtml(r.project, r.project === openName, T('지금 열린 프로젝트', 'Open project'), also) : '';
                  } },
                { id: 'task', label: T('업무', 'Task'), w: '26%', sort: function (r) { return r.name; }, html: function (r) {
                    return '<b style="color:#2c5f8a;">' + esc(r.name) + '</b>' +
                        (r.mailRaw ? ' <span onclick="event.stopPropagation(); window.dailyOpenViewMailRaw(' + (window._dailyViewMailRaw.push(r.mailRaw) - 1) + ')" title="' +
                                     esc(T('메일 원문 보기 · 아웃룩으로 열기', 'View mail source · Open in Outlook')) + '" class="mail-chip">📧</span>' : '');
                } },
                // 📖 쓰기 창과 같은 칸 — 메일 핵심내용 + 한 일·해야 할 일·막힌 일(이름표 붙은 줄, 읽기 전용 글) + 사진 카드
                { id: 'text', label: T('내용', 'Content'), w: '46%', sort: function (r) { return r.core || r.note || r.next || r.issue; }, html: function (r) {
                    return (r.core ? '<div style="color:#222; margin-bottom:3px;">' + esc(r.core) + '</div>' : '') +
                        window.DAILY_FIELDS.map(function (f) {
                            var v = String(r[f.itemKey] || '').trim();
                            var col = f.key === 'issue' ? '#b1432f' : (f.key === 'next' ? '#1971c2' : '#222');
                            return '<div style="display:flex; align-items:flex-start; gap:5px; margin-top:2px;">' +
                                '<span style="flex-shrink:0; width:52px; font-size:10.5px; text-align:right; padding-top:1px; color:' + (f.key === 'issue' ? '#b1432f' : (f.key === 'next' ? '#1971c2' : '#8a8a8a')) + ';">' +
                                  esc(window._currentLang === 'en' ? f.en : f.ko) + '</span>' +
                                '<div class="daily-v-val" data-field="' + f.key + '" style="flex:1; min-width:0; white-space:pre-line; color:' + (v ? col : '#ccc') + ';">' + esc(v || '-') + '</div>' +
                                '</div>';
                        }).join('') +
                        (r.files.length ? '<div style="display:flex; flex-wrap:wrap; gap:5px; margin:4px 0 0 57px;">' + viewFileCards(r.files) + '</div>' : '');
                } },
                // 📋 후보 표와 같은 기간·현황 — 열람이라 현황은 읽기 전용 칩(간트와 같은 이름·색)
                { id: 'when', label: T('기간', 'Period'), w: '84px', nowrap: true, firstDir: -1, sort: function (r) { return r.start || 0; },
                  html: function (r) {
                      if (!r.start) return '<span style="color:#ccc;">-</span>';
                      return (r.end && md(r.start) !== md(r.end)) ? esc(md(r.start)) + '~' + esc(md(r.end)) : esc(md(r.start));
                  } },
                { id: 'stat', label: T('현황', 'Status'), w: '72px', nowrap: true, align: 'center',
                  sort: function (r) { return window._ganttStatusLabel ? window._ganttStatusLabel(r.status) : r.status; },
                  opt: function (r) { return r.status ? (window._ganttStatusLabel ? window._ganttStatusLabel(r.status) : r.status) : ''; },
                  html: function (r) { return (r.status && window._ganttStatusChipHtml) ? window._ganttStatusChipHtml(r.status) : '<span style="color:#ccc;">-</span>'; } }
            ]
        };
        return window._ft.build('daily-view', cfg, rows).html;
    }

    function renderView(v) {
        var wrap = document.getElementById('daily-view-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'daily-view-modal';
            wrap.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9390; pointer-events:none; background:none;';
            document.body.appendChild(wrap);
            if (window._bindClickToFront) window._bindClickToFront('daily-view-modal');
        }
        window._dailyViewFiles = [];
        window._dailyViewMailRaw = [];
        var d = v.d;
        _viewDoc = d;
        try { window._ft.reset('daily-view'); } catch (e) { /* 정렬·필터도 처음부터 */ }
        var td = 'padding:6px 8px; border:1px solid var(--ui-cell-line, #e3e6ea); vertical-align:top; font-size:12.5px;';
        var th = 'padding:10px 8px; border:1px solid var(--ui-cell-line, #cfe3e5); font-size:12.5px; font-weight:600; text-align:center; background:#eef6f7; color:#00707d;';
        var chips = function (list) {
            return list.map(function (f) {
                var gi = window._dailyViewFiles.push({ rel: f.rel, name: f.name }) - 1;
                return '<span onclick="window.dailyOpenViewFile(' + gi + ')" title="' + esc(f.name) + '" style="cursor:pointer; margin:0 2px; font-size:13px;">' + fileIcon(f.name) + '</span>';
            }).join('');
        };
        var body;
        if (!d) {
            body = '<div style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' +
                   esc(T('이 날은 아직 작성하지 않았습니다.', 'Not written for this day yet.')) + '</div>';
        } else {
            var typ = window.DAILY_DAY_TYPES.filter(function (x) { return x.key === d.dayType; })[0] || {};
            var typeTxt = (window._currentLang === 'en' ? typ.en : typ.ko) || '-';
            var when = d.savedAt ? new Date(d.savedAt).toLocaleString('ko-KR') : '';
            var items = (d.items || []).filter(function (it) { return it && it.name; });
            var etcTxt = [String(d.aiDone || '').trim(), String(d.next || '').trim(), String(d.issue || '').trim()].filter(Boolean).join('\n');
            var etcFiles = filesOf(d, '');
            var etc = (etcTxt || etcFiles.length)
                ? '<div style="margin-top:10px; padding:8px 10px; border:1px dashed #d9dee3; border-radius:6px; font-size:12.5px;">' +
                    '<div style="color:#888; font-size:11.5px; margin-bottom:4px;">' + esc(T('(기타) 업무에 안 붙은 글·첨부', '(other) text/files not tied to a task')) + '</div>' +
                    (etcTxt ? '<div style="white-space:pre-line; color:#333;">' + esc(etcTxt) + '</div>' : '') +
                    (etcFiles.length ? '<div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:5px;">' + viewFileCards(etcFiles) + '</div>' : '') +
                  '</div>'
                : '';
            body =
              '<div style="display:flex; gap:14px; flex-wrap:wrap; font-size:12.5px; color:#555; margin-bottom:10px;">' +
                '<span>' + esc(T('일 종류', 'Day type')) + ' <b style="color:#333;">' + esc(typeTxt) + '</b></span>' +
                (when ? '<span>' + esc(T('마지막 저장', 'Saved')) + ' ' + esc(when) + '</span>' : '') +
                '<span>' + esc(T('업무', 'Tasks')) + ' <b style="color:#333;">' + items.length + '</b></span>' +
              '</div>' +
              (items.length ? '<div id="daily-view-tbl">' + viewTableHtml(d) + '</div>'
                : '<div style="padding:16px 10px; text-align:center; color:#999; font-size:12.5px;">' + esc(T('적은 업무가 없습니다.', 'No tasks.')) + '</div>') +
              etc;
        }
        wrap.innerHTML =
'<div id="daily-view-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(900px,94vw); max-height:88vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
  '<div id="daily-view-drag" style="flex-shrink:0; padding:13px 18px; background:#e7f3ff; border-bottom:1px solid #a5c8f0; color:#1971c2; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; gap:8px; cursor:grab; user-select:none;">' +
    '<span>📖 ' + esc(T('일일 노트', 'Daily notes')) + ' — ' + esc(v.name) + ' · ' + esc(dayLabel(v.date)) +
      ' <span style="margin-left:6px; padding:1px 8px; border:1px solid currentColor; border-radius:8px; font-size:10.5px; font-weight:normal; opacity:.8;">' + esc(T('열람 전용', 'Read-only')) + '</span></span>' +
    '<span style="display:flex; gap:6px; align-items:center;">' +
      (v.mine ? '<button onclick="window.dailyCloseView(); window.dailyOpenModal(\'' + esc(v.date) + '\')" title="' + esc(T('내 노트라 고칠 수 있습니다', 'This is your note — you can edit it')) + '" style="height:28px; padding:0 10px; border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;">✏️ ' + esc(T('고치기', 'Edit')) + '</button>' : '') +
      '<button onclick="window.dailyCloseView()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button>' +
    '</span>' +
  '</div>' +
  '<div id="daily-view-body" style="flex:1; min-height:0; overflow-y:auto; padding:14px 18px;">' + body + '</div>' +
  '<div style="flex-shrink:0; padding:9px 17px; border-top:1px solid #eee;">' + backBtnHtml(true) + '</div>' +
'</div>';
        wrap.style.display = 'flex';      // 닫을 땐 none 이므로 열 때마다 켠다
        if (window._makeDraggable) window._makeDraggable('daily-view-box', 'daily-view-drag');
        if (window.bringModalToFront) window.bringModalToFront('daily-view-modal');
        paintViewThumbs();
        if (d) ensureProjDetails(d.items).then(function (ch) {
            if (!ch || _viewDoc !== d) return;
            var el = document.getElementById('daily-view-tbl');
            if (el) { el.innerHTML = viewTableHtml(d); paintViewThumbs(); }
        });
    }

    /** 모달이 열릴 때 부르는 그 함수 그대로 — 하네스도 이걸 부른다(두 벌로 두지 않는다). */
    window.dailyMarkMissingFiles = markMissing;

    /** `task` = 이 파일이 붙을 업무명(비면 보고 전체). ⚠️ 배열은 `_doc.files` 하나 그대로 —
     *  항목 안으로 옮기면 **옛 보고의 사진이 통째로 안 보인다**(꼬리표가 없는 게 곧 전체다). */
    window.dailyAttachFiles = async function (list, task) {
        if (!_doc) return;
        var files = [].slice.call(list || []).filter(Boolean);
        if (!files.length) return;
        var k;
        try { k = requireKey(); } catch (e) { toast('⚠️ ' + e.message, 'warning', 9000); return; }
        _doc.files = _doc.files || [];
        var maxN = +window.DAILY_POLICY.filesMax || 12;
        var maxB = (+window.DAILY_POLICY.fileMaxMB || 20) * 1048576;
        var added = 0, bad = [];
        toast('⏳ ' + T(files.length + '개 올리는 중…', 'Uploading ' + files.length + '…'), 'info', 3000);
        for (var i = 0; i < files.length; i++) {
            var f = files[i];
            if (_doc.files.length >= maxN) {
                bad.push(T('개수 상한 ' + maxN + '개를 넘겨 나머지는 올리지 않았습니다',
                           'Stopped at the limit of ' + maxN + ' files'));
                break;
            }
            if (f.size > maxB) {
                bad.push((f.name || '?') + ' — ' + T('한 파일 ' + window.DAILY_POLICY.fileMaxMB + 'MB 까지입니다',
                                                     'over the ' + window.DAILY_POLICY.fileMaxMB + 'MB limit'));
                continue;
            }
            try {
                var prep = await prepare(f);
                var safe = uniqueSafeName(_doc.files, prep.name);
                var rel = window.DAILY_PATHS.fileRel(_doc.date, k, safe);
                var res = await window.nasAppFile.putBytes(rel, await toB64(prep.blob));
                if (res && res.ok === false) throw new Error(res.message || 'NAS 쓰기 실패');
                _doc.files.push({ name: prep.name, safe: safe, rel: rel, size: prep.blob.size,
                                  task: String(task || ''),
                                  via: 'app', addedAt: new Date().toISOString() });
                added++;
            } catch (e) {
                bad.push((f.name || '?') + ' — ' + e.message);
                if (window._issueLog) {
                    try { window._issueLog({ domain: 'daily-report', kind: 'attach_failed', result: { errorRaw: e.message } }); }
                    catch (e2) { /* 기록 실패가 올리기를 막지는 않는다 */ }
                }
            }
        }
        if (added) { saveDraftLocal(); render(); }
        if (added && !bad.length) {
            toast('📎 ' + T(added + '개 올렸습니다 — 저장을 누르면 노트에 남습니다.',
                            added + ' uploaded — press Save to keep them in the report.'), 'success', 6000);
        } else if (bad.length) {
            toast((added ? '📎 ' + added + T('개만 올렸습니다. ', ' uploaded. ') : '⚠️ ') + bad.join(' / '), 'warning', 10000);
        }
    };

    /** 첨부 지우기 — 바이트를 **먼저** 지운다(거꾸로면 지웠다고 말한 사진이 NAS 에 남는다). */
    window.dailyDropFile = async function (i) {
        var f = (_doc && _doc.files || [])[i];
        if (!f) return;
        if (!f.missing) {
            try {
                await window.nasAppFile.del(f.rel);
            } catch (e) {
                toast('⚠️ ' + T('파일을 지우지 못했습니다: ', 'Could not delete the file: ') + e.message, 'warning', 9000);
                return;
            }
        }
        if (_fileUrls[f.rel]) {
            try { URL.revokeObjectURL(_fileUrls[f.rel]); } catch (e2) { /* 무시 */ }
            delete _fileUrls[f.rel];
        }
        _doc.files.splice(i, 1);
        _emptiedByUser = true;
        saveDraftLocal();
        render();
        toast(T('첨부를 지웠습니다 — 저장을 눌러야 노트에서도 빠집니다.',
                'Attachment deleted — press Save to update the report.'), 'info', 6000);
    };

    /** blob 에 **이름에서 뽑은 MIME** 을 달아 준다 — 이 값이 "보여줄지 받을지"를 가른다. */
    function typedBlob(blob, name) {
        var m = window._docMimeOf ? window._docMimeOf(name) : { mime: '' };
        if (!m.mime || blob.type === m.mime) return blob;
        try { return new Blob([blob], { type: m.mime }); } catch (e) { return blob; }
    }

    function revokeLater(u) {
        setTimeout(function () { try { URL.revokeObjectURL(u); } catch (e) { /* 무시 */ } }, 60000);
    }

    /** 썸네일용 — 캐시한다(모달을 닫을 때 한꺼번에 돌려준다). */
    async function fileUrl(rel, name) {
        if (_fileUrls[rel]) return _fileUrls[rel];
        var blob = await window.nasAppFile.getBlob(rel);
        if (!blob) return null;
        _fileUrls[rel] = URL.createObjectURL(typedBlob(blob, name));
        return _fileUrls[rel];
    }

    /**
     * 첨부 열기 — ① 연결 프로그램 → ② 새 탭 → ③ 이름 붙여 내려받기.
     *
     * ⚠️⚠️ ①이 기본인 이유(2026-11-05 실사용 신고): 브라우저로 여는 길은 `blob:` URL 이라
     *    **파일 이름이 실리지 않는다.** 그래서 사진을 눌렀더니 `242b6110-c875-…`(확장자 없음)로
     *    받아졌다 — 보려던 사람에게 "받기"가, 그것도 **못 여는 이름으로** 일어난 것이다.
     *    백엔드가 NAS 원본을 그 자리에서 열면 사진은 사진 뷰어, 엑셀은 엑셀로 간다.
     * ⚠️ ①이 안 되는 자리가 있다(Windows 아님·공유가 안 보임·구버전 백엔드) → ②로 내려온다.
     *    ②도 **볼 수 있는 종류만** 간다(`_docMimeOf().view`) — 못 보는 종류를 새 탭으로 보내면
     *    그게 바로 ①을 만들게 한 그 증상이다.
     * ⚠️ 이름을 실을 수 있는 자리는 ③ 하나뿐이다(`<a download>`).
     */
    window.dailyOpenRel = async function (rel, name) {
        try {
            var r = await window.nasAppFile.openNative(rel);
            if (r && r.ok !== false) {
                toast('🖥️ ' + T('연결 프로그램으로 열었습니다.', 'Opened in its app.'), 'success', 4000);
                return true;
            }
        } catch (e) {
            console.warn('[일일보고] 연결 프로그램으로 못 열어 브라우저로 돌립니다:', e.message);
        }
        var u = '';
        try {
            var blob = await window.nasAppFile.getBlob(rel);
            if (!blob) {
                toast('⚠️ ' + T('NAS 에 그 파일이 없습니다 — 올리는 중에 끊겼을 수 있습니다.',
                                 'That file is not on the NAS — the upload may have failed.'), 'warning', 8000);
                return false;
            }
            var m = window._docMimeOf ? window._docMimeOf(name) : { mime: '', view: false };
            u = URL.createObjectURL(typedBlob(blob, name));
            if (m.view) {
                var w = window.open(u, '_blank');
                if (w) { revokeLater(u); return true; }
            }
            var a = document.createElement('a');
            a.href = u;
            a.download = String(name || 'file');     // ← 이름이 붙는 유일한 자리
            document.body.appendChild(a);
            a.click();
            a.remove();
            toast('⬇️ ' + T((name || '파일') + ' 로 내려받았습니다.',
                             'Downloaded as ' + (name || 'file') + '.'), 'info', 6000);
            revokeLater(u);
            return false;
        } catch (e) {
            if (u) revokeLater(u);
            toast('⚠️ ' + e.message, 'error', 8000);
            return false;
        }
    };
    // 📷 [2026-11-30 사용자 요청 "내 보고 쓰기 창 사진도 크게 보여줘"] 열람 창과 같은 크게 보기 — 같은 업무(task 꼬리표)의 사진끼리 넘긴다.
    window.dailyOpenFile = async function (i) {
        var all = (_doc && _doc.files) || [], f = all[i];
        if (!f) return;
        var task = String(f.task || '');
        if (await showPhotos(all.filter(function (x) { return x && String(x.task || '') === task; }), f)) return true;
        return window.dailyOpenRel(f.rel, f.name);
    };
    /** 남의 보고 첨부 — 인덱스로만 받는다(파일 이름이 onclick 에 들어가지 않게). */
    // 📷 [2026-11-30 사용자 요청 "하루 보기 표 첨부 사진도 크게 보여줘"] 열람·쓰기 창과 같은 크게 보기(showPhotos) — 한 칸(그 업무)의 사진끼리 넘긴다.
    window.dailyOpenDayFile = async function (i) {
        var all = window._dailyDayFiles || [], f = all[i];
        if (!f) return;
        if (f.grp && await showPhotos(all.filter(function (x) { return x.grp === f.grp; }), f)) return true;
        return window.dailyOpenRel(f.rel, f.name);
    };
    // 📧 [2026-11-11 요청] 하루 보기 표에도 메일 원문보기를 — 모달 안 항목과 같은 이유로
    //    **인덱스로만** 받는다(`_dailyDayFiles` 와 같은 패턴). `showMailRawModal()` 하나만
    //    다시 부르므로 "아웃룩으로 열기" 도 그대로 딸려온다.
    window.dailyOpenDayMailRaw = function (i) {
        var r = (window._dailyDayMailRaw || [])[i];
        if (r && window.showMailRawModal) window.showMailRawModal(r);
    };

    /** 썸네일은 그린 **뒤에** 채운다 — 렌더를 막지 않는다. */
    function paintThumbs() {
        (_doc && _doc.files || []).forEach(function (f, i) {
            if (!isImg(f.name) || f.missing) return;
            var el = document.getElementById('daily-th-' + i);
            if (!el || el.getAttribute('data-done')) return;
            el.setAttribute('data-done', '1');
            fileUrl(f.rel, f.name).then(function (u) {
                if (u) { el.style.backgroundImage = 'url("' + u + '")'; el.textContent = ''; }
            }).catch(function () { /* 썸네일 하나 못 그려도 목록은 쓴다 */ });
        });
    }

    /**
     * 옛 보고의 **보고-단위** 해야 할 일·막힌 일.
     * [2026-11-05 요청] 칸을 업무마다로 옮겼으니 입력칸은 없앴다. 다만 **이미 적힌 글을
     * 안 보이게만 하면 지울 수도 없는 데이터**가 남는다 — 있을 때만 보여 주고 치울 수 있게 한다.
     */
    /** 🗑️ 방금 지운 보고를 되살릴 띠 — 이 창을 닫으면 사라진다(그래서 "방금" 만 된다). */
    function deletedBandHtml() {
        if (!_deleted) return '';
        var n = ((_deleted.items || []).length);
        return '<div style="margin:0 0 10px; padding:8px 10px; border:1px dashed #a5c8f0; background:#f2f8ff; border-radius:6px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">' +
                 '<span style="font-size:11.5px; color:#1a4f7a;">🗑️ ' +
                   esc(T('오늘 노트를 지웠습니다 (업무 ' + n + '건).', 'Deleted today\'s note (' + n + ' task(s)).')) + '</span>' +
                 '<button onclick="window.dailyUndoDelete()" style="padding:2px 9px; border:1px solid #a5c8f0; background:#e7f3ff; color:#1971c2; border-radius:5px; font-size:10.5px; font-weight:bold; cursor:pointer;">↩ ' +
                   esc(T('되돌리기', 'Undo')) + '</button>' +
               '</div>';
    }

    /**
     * 지운 보고를 그대로 다시 쓴다.
     * ⚠️ `rev` 는 손대지 않는다 — 파일이 없으니 `dailySave` 의 충돌 검사가 건너뛰고,
     *    빈 덮어쓰기 가드도 (지금 내용이 있으므로) 걸리지 않는다.
     */
    window.dailyUndoDelete = async function () {
        if (!_deleted) return;
        try {
            _doc = await window.dailySave(_deleted);
            _deleted = null;
            _emptiedByUser = false;
            toast('↩ ' + T('노트를 되살렸습니다.', 'Note restored.'), 'success');
            render();
            if (window.dailyRenderTab) window.dailyRenderTab();
        } catch (e) {
            toast('⚠️ ' + e.message, 'warning', 9000);
        }
    };

    function legacyEtcHtml() {
        var has = String(_doc.next || '').trim() || String(_doc.issue || '').trim();
        if (!has) return '';
        return '<div style="margin:10px 0; padding:8px 10px; border:1px dashed #d8c7a8; background:#fffaf0; border-radius:6px;">' +
                 '<div style="display:flex; align-items:center; gap:7px; margin-bottom:4px;">' +
                   '<span style="font-size:11.5px; font-weight:bold; color:#8a6d3b;">' +
                     esc(T('예전 방식으로 적힌 글 (업무에 안 붙음)', 'Older report-level text (not tied to a task)')) + '</span>' +
                   '<button onclick="window._dailyClearLegacyEtc()" style="padding:2px 8px; border:1px solid #eeb0ac; background:#fbe4e2; color:#b1432f; border-radius:5px; font-size:10.5px; cursor:pointer;">' +
                     esc(T('치우기', 'Clear')) + '</button>' +
                 '</div>' +
                 '<div style="font-size:11.5px; color:#6b5a3e; white-space:pre-line;">' +
                   esc([String(_doc.next || '').trim(), String(_doc.issue || '').trim()].filter(Boolean).join('\n')) +
                 '</div>' +
               '</div>';
    }
    window._dailyClearLegacyEtc = function () {
        _doc.next = ''; _doc.issue = '';
        saveDraftLocal(); render();
        toast(T('치웠습니다 — 저장을 눌러야 남습니다.', 'Cleared — press Save to keep it.'), 'info', 5000);
    };

    /** 모달 안 첨부 영역 HTML. 일 종류가 면제여도 보여준다(출장 사진 같은 게 있다). */
    /** 어느 업무로 담을지 기억해 두고 고르기 창을 연다. */
    window._dailyPickFiles = function (task) {
        window._dailyPickTask = String(task || '');
        var el = document.getElementById('daily-file-input');
        if (el) el.click();
    };

    /**
     * 📎 이 사진이 **어느 업무 것인지** 고르는 칸.
     * ⚠️ 텔레그램으로 온 사진은 어느 업무인지 알 길이 없어 "기타"로 들어온다
     *    (2026-11-05 신고: "텔레그램 알림 첨부 위치 수정되어야"). 사람이 한 번에 옮길 수 있게 한다.
     */
    function taskSelect(gi, cur) {
        var names = (_doc.items || []).map(function (x) { return String(x.name || ''); }).filter(Boolean);
        var c = String(cur || '');
        if (c && names.indexOf(c) < 0) names.push(c);     // 지워진 업무 것도 지우지 않는다
        return '<select onchange="window._dailyFileTask(' + gi + ', this.value)" ' +
            'title="' + esc(T('이 사진이 붙을 업무', 'Which task this file belongs to')) + '" ' +
            'style="width:100%; box-sizing:border-box; border:none; border-top:1px solid #eef1f4; ' +
            'background:#fafbfc; font-size:9.5px; color:#50616f; padding:1px 2px;">' +
            '<option value=""' + (c ? '' : ' selected') + '>' + esc(T('기타', 'Other')) + '</option>' +
            names.map(function (n) {
                return '<option value="' + esc(n) + '"' + (n === c ? ' selected' : '') + '>' +
                       esc(n.length > 14 ? n.slice(0, 14) + '…' : n) + '</option>';
            }).join('') + '</select>';
    }

    /** 사진을 다른 업무로 옮긴다 — 바이트는 그대로 두고 **꼬리표만** 바꾼다. */
    window._dailyFileTask = function (gi, task) {
        var f = (_doc && _doc.files || [])[gi];
        if (!f) return;
        f.task = String(task || '');
        saveDraftLocal();
        render();
        toast(T('첨부를 옮겼습니다 — 저장을 눌러야 남습니다.',
                'Moved the attachment — press Save to keep it.'), 'info', 5000);
    };

    /** 고르기 창은 **문서에 하나만** — 업무마다 만들면 id 가 겹쳐 늘 첫 번째만 열린다. */
    function fileInputHtml() {
        return '<input type="file" id="daily-file-input" multiple style="display:none;" ' +
               'onchange="window.dailyAttachFiles(this.files, window._dailyPickTask || \'\'); this.value=\'\';">';
    }

    /**
     * `task` 가 있으면 **그 업무에 붙은 것만**, 없으면 꼬리표 없는 것(보고 전체)만.
     * ⚠️ 카드의 인덱스는 **`_doc.files` 안의 진짜 자리**여야 한다 — 걸러 낸 목록의 번호를 쓰면
     *    두 번째 업무의 사진을 지울 때 **첫 번째 업무의 사진이 지워진다.**
     */
    function pickBtn(only, compact) {
        return '<button onclick="window._dailyPickFiles(' + JSON.stringify(only).replace(/"/g, '&quot;') + ')" ' +
               'style="flex-shrink:0; padding:' + (compact ? '1px 7px' : '4px 11px') + '; border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:5px; font-size:' + (compact ? '10.5px' : '11.5px') + '; font-weight:bold; cursor:pointer;">📎 ' +
               esc(compact ? T('사진·파일', 'Files') : T('파일 고르기', 'Add files')) + '</button>';
    }
    function filesHtml(task, compact) {
        var only = String(task || '');
        var all = _doc.files || [];
        var fl = [];
        all.forEach(function (f, gi) {
            if (String((f && f.task) || '') === only) fl.push({ f: f, gi: gi });
        });
        var w = compact ? 78 : 104;
        var h = compact ? 46 : 62;
        var cards = fl.map(function (x) {
            var f = x.f, gi = x.gi;
            var th = isImg(f.name) && !f.missing
                ? '<div id="daily-th-' + gi + '" style="width:100%; height:' + h + 'px; border-radius:5px 5px 0 0; background:#f1f3f5 center/cover no-repeat; display:flex; align-items:center; justify-content:center; font-size:16px; color:#bbb;">🖼️</div>'
                : '<div style="width:100%; height:' + h + 'px; border-radius:5px 5px 0 0; background:#f6f7f9; display:flex; align-items:center; justify-content:center; font-size:' + (compact ? 18 : 24) + 'px;">' + (f.missing ? '⚠️' : fileIcon(f.name)) + '</div>';
            return '<div style="width:' + w + 'px; border:1px solid ' + (f.missing ? '#eeb0ac' : '#e4e7ea') + '; border-radius:6px; overflow:hidden; background:#fff; position:relative;">' +
                     '<button onclick="window.dailyDropFile(' + gi + ')" title="' + esc(T('지우기', 'Delete')) + '" style="position:absolute; top:2px; right:2px; width:17px; height:17px; border:1px solid #eeb0ac; background:rgba(251,228,226,.95); color:#b1432f; border-radius:4px; cursor:pointer; font-size:9px; line-height:1; padding:0;">✕</button>' +
                     '<div onclick="window.dailyOpenFile(' + gi + ')" title="' + esc(f.name + (f.missing ? ' — ' + T('NAS 에 없습니다', 'missing on NAS') : '')) + '" style="cursor:pointer;">' + th +
                       '<div style="padding:3px 4px;">' +
                         '<div style="font-size:9.5px; color:#333; line-height:1.2; word-break:break-all; max-height:22px; overflow:hidden;">' + esc(f.name) + '</div>' +
                         (compact ? '' : '<div style="font-size:9.5px; color:#aaa; margin-top:1px;">' + esc(sizeTxt(f.size)) + (f.via === 'telegram' ? ' 📱' : '') + '</div>') +
                       '</div>' +
                     '</div>' +
                     taskSelect(gi, f.task) +
                   '</div>';
        }).join('');
        var pick = pickBtn(only, compact);
        // 📐 [2026-12-17 사용자 요청 "여기도 공간 활용해서 컴팩트하게"] 'cards' = 고르기 버튼은 부르는 쪽이 다른 줄에 달았다(막힌 일 줄 끝) — 사진이 있을 때만 카드 줄을 그린다.
        if (compact === 'cards') {
            return cards
                ? '<div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center; margin:3px 0 0 45px;">' + cards + '</div>'
                : '';
        }
        if (compact) {
            // 업무 카드 안 — 머리글·안내문 없이 한 줄로(카드가 길어지면 읽기 어렵다)
            return '<div style="display:flex; align-items:flex-start; gap:6px; margin-top:4px;">' +
                     '<span style="flex-shrink:0; width:58px;"></span>' +   // 칸 라벨과 줄 맞춤
                     '<div style="flex:1; min-width:0; display:flex; flex-wrap:wrap; gap:5px; align-items:center;">' +
                       pick + cards +
                     '</div>' +
                   '</div>';
        }
        // 🧹 [2026-11-05 요청] 보고-단위 "사진·파일 (업무에 안 붙는 것)" 칸은 없앤다 —
        //    파일은 **업무마다** 붙이는 게 맞고, 칸이 둘이면 같은 사진을 두 군데서 찾게 된다.
        //    ⚠️ 그래도 **꼬리표 없는 파일은 계속 생긴다** — 텔레그램으로 온 사진은 백엔드가
        //       어느 업무인지 알 길이 없고, 옛 보고에도 남아 있다. 칸을 통째로 지우면 그 사진이
        //       **보이지도 지워지지도 않는다** — 옛 글을 노란 띠로 남긴 것과 같은 이유로,
        //       **있을 때만** 띠로 보여 준다(업무를 고르거나 ✕ 로 지울 수 있게).
        //    └ 고르기 버튼도 안내문도 없다 — 새 파일은 업무 카드에서 붙이는 게 맞다.
        if (!fl.length) return '';
        return '<div style="margin:10px 0 0; padding:8px 10px; border:1px dashed #d8c7a8; background:#fffaf0; border-radius:6px;">' +
                 '<div style="font-size:11.5px; font-weight:bold; color:#8a6d3b; margin-bottom:6px;">📎 ' +
                   esc(T('아직 업무에 안 붙은 사진·파일 — 카드 아래 칸에서 업무를 골라 주세요',
                         'Photos & files not tied to a task yet — pick a task under each card')) + '</div>' +
                 '<div style="display:flex; flex-wrap:wrap; gap:7px;">' + cards + '</div>' +
               '</div>';
    }

    /**
     * 끌어다 놓기 · 붙여넣기.
     *
     * ⚠️⚠️ [2026-11-05 실측] 상자 **위**에 떨어뜨리면 잘 됐는데, **어두운 배경**에 떨어뜨리면
     *    보고는 0건이고 **앱 전역 드롭**(js/04f 의 `window 'drop'`)이 받아 그 사진을
     *    **간트 일정표 엑셀로 열려** 했다. 배경(`#daily-modal`)은 `pointer-events:none` 이라
     *    드래그 이벤트가 아예 거길 지나지 않는다 — 상자에만 걸어선 못 막는다.
     *    → 모달이 열려 있는 동안엔 **문서 capture 단계**에서 가로채 보고로 담는다.
     * ⚠️ 그래서 `preventDefault` 와 `stopPropagation` 을 **capture 에서** 건다 —
     *    bubble 로 가면 그땐 이미 전역이 받은 뒤다.
     * 📎 업무 카드 위에 떨어뜨리면 **그 업무에** 붙는다(`data-daily-item`).
     */
    function taskFromEvent(e) {
        var el = e && e.target;
        while (el && el !== document) {
            if (el.getAttribute && el.getAttribute('data-daily-item') != null) {
                var n = +el.getAttribute('data-daily-item');
                var it = (_doc && _doc.items || [])[n];
                return it ? String(it.name || '') : '';
            }
            el = el.parentNode;
        }
        return '';
    }

    function modalOpen() {
        var w = document.getElementById('daily-modal');
        return !!(w && w.style.display !== 'none' && !w.classList.contains('page-parked') && _doc);
    }
    // 🐛 [2026-12-14 사용자 신고 "드래그앤드롭 하면 엉뚱하게 일일 노트에 파일이 붙는다"] 아래 capture 듣기는 이 창이 열려 있으면
    //    문서 **어디에** 떨어뜨려도 가로챘다 — 회로·PCB 뷰어·PARTS 추가 창 같은 **다른 창 안**에 놓은 파일까지.
    //    다른 창(id 가 -box/-overlay/-modal 로 끝나는 틀) 안에 놓은 것은 그 창에 맡긴다. 배경(페이지)에 놓은 것은 예전처럼 여기로.
    function foreignTarget(e) {
        var el = e && e.target, dm = document.getElementById('daily-modal');
        if (dm && el && dm.contains(el)) return false;
        while (el && el !== document.body && el !== document) {
            if (el.id && /(-box|-overlay|-modal)$/.test(el.id)) return true;
            el = el.parentNode;
        }
        return false;
    }

    (function bindFileDropOnce() {
        document.addEventListener('dragover', function (e) {
            if (!modalOpen() || foreignTarget(e)) return;
            e.preventDefault();                       // 이걸 안 하면 drop 자체가 안 온다
        }, true);
        document.addEventListener('drop', function (e) {
            if (!modalOpen() || foreignTarget(e)) return;
            var fs = e.dataTransfer && e.dataTransfer.files;
            if (!fs || !fs.length) return;
            e.preventDefault();
            e.stopPropagation();                      // 전역(엑셀 열기)까지 가지 않게
            window.dailyAttachFiles(fs, taskFromEvent(e));
        }, true);
        document.addEventListener('paste', function (e) {
            if (!modalOpen() || foreignTarget(e)) return;
            // 📋 공용 헬퍼(js/73) — 엑셀·워드에서 글자를 복사하면 글자를 찍은 그림도 같이 와서
            //   여기 따로 있던 복사본이 그 그림을 첨부로 가로챘다(2026-12-03 신고). 글자가 있으면 빈 배열.
            var out = window._dzFilesFromClipboard ? window._dzFilesFromClipboard(e, 'capture') : [];
            if (!out.length) return;                  // 글자 붙여넣기는 그대로 입력칸으로
            e.preventDefault();
            e.stopPropagation();
            window.dailyAttachFiles(out, taskFromEvent(e));
        }, true);
    })();

    // ══════════════════════════════════════════════════════════════════════
    // 7. 팀 하루 보기 탭
    // ══════════════════════════════════════════════════════════════════════

    /** 행 자체를 만지는 기록 — `rowName` 에 **인덱스**가 들어와 번호로 오인된다. 데이터로 둔다. */
    window.DAILY_TOUCH_SKIP_COLS = window.DAILY_TOUCH_SKIP_COLS ||
        ['행 조작', '일정 재계산', '일정 고정'];

    /** 지금 필터에 걸리는 항목만. */
    function keepItems(items, personName) {
        var F = window._dailyFilter || {};
        var toks = dailySearchToks();
        return (items || []).filter(function (it) {
            if (F.cat && String((it && it.cat) || '') !== F.cat) return false;
            if (F.proj && String((it && it.project) || '').replace(/\.json$/i, '') !== F.proj) return false;
            if (toks.length && !window._searchMatchAll(dailyItemHay(it, personName), toks)) return false;
            return true;
        });
    }
    // 🔍 [2026-11-24 사용자 요청] 하루 보기 찾기 — 다른 페이지와 **같은 규칙**(js/04a: 낱말 AND·공백/기호 무시).
    //    한 업무 = 이름·구분·업무·프로젝트·오늘 한 일·해야 할 일·막힌 일. 낱말이 그 업무의 서로 다른 칸에
    //    있어도 걸린다("박용훈 harness" = 그 사람의 harness 업무). 사람 필터·프로젝트·구분 선택과 같이 걸린다.
    function dailySearchToks() {
        var q = (window._dailyFilter || {}).q;
        return (q && window._searchTokens) ? window._searchTokens(q) : [];
    }
    function dailyItemHay(it, personName) {
        it = it || {};
        return [personName || '', it.cat || '', it.name || '', String(it.project || '').replace(/\.json$/i, ''), it.core || '']
            .concat((window.DAILY_FIELDS || []).map(function (f) { return it[f.itemKey] || ''; }))
            .join(' \u0001 ');
    }
    window._dailySearchInternals = { keepItems: keepItems, hay: dailyItemHay };
    var _dailyDayCache = null;   // { date, roster, docs } — 하루 보기를 마지막으로 읽은 것(찾기 재그리기 전용)
    // 글자마다 NAS 를 다시 읽지 않는다 — 찾기로 다시 그릴 땐 방금 읽은 그 날 데이터를 그대로 쓴다
    //    (`_dailyDayCache`, dailyRenderTab 이 채운다).
    window.dailySearch = async function (v) {
        (window._dailyFilter || (window._dailyFilter = {})).q = String(v || '');
        window._dailySearchRerender = true;
        await window.dailyRenderTab();
    };
    // 🔍 [2026-11-24 "검색 UI 를 헤더로"] 헤더의 날짜 이동 묶음 오른쪽(✏️ 작성 앞)에 🔍 버튼(js/22b `_hdrFindWidget`).
    //    다시 그려지는 본문 밖이라 글자를 칠 때 커서가 날아가지 않는다.
    function dailyEnsureSearchWidget() {
        if (document.getElementById('daily-search-input') || !window._hdrFindWidget) return;
        var tab = document.getElementById('tab-daily');
        var hdr = tab ? tab.querySelector('.concept-header-box') : null;
        if (!hdr) return;
        var w = window._hdrFindWidget({ inputId: 'daily-search-input', countId: 'daily-search-count',
            ko: '🔍 찾기 — 이름·업무·프로젝트·내용', en: '🔍 Find — name, task, project, text',
            inputTitle: T('여러 낱말 가능 — 한 업무에 낱말이 모두 있으면 걸립니다', 'Several words OK — a task matches when all words appear in it') });
        var grp = hdr.querySelector(':scope > .btn-group');
        window._hdrFindMount(hdr, w.el, grp ? grp.nextElementSibling : null);
        w.input.value = (window._dailyFilter || {}).q || '';
        var t = null;
        w.input.oninput = function () { clearTimeout(t); var v = w.input.value; t = setTimeout(function () { window.dailySearch(v); }, 250); };
        w.input.onkeydown = function (e) { if (e.key === 'Escape' && w.input.value) { w.input.value = ''; window.dailySearch(''); } };
    }

    /**
     * "오늘 한 일" 칸 — 구분·업무·프로젝트를 **열로** 나눈다(2026-11-05 요청).
     * ⚠️ 전엔 `• [HW] 이름 (프로젝트)` 한 줄이라 구분이 글 안에 묻혔다.
     * ⚠️ 한 사람 행 안에 항목이 여럿이라 바깥 표에 열을 더할 수 없다 — **안에 작은 표**를 둔다.
     */
    /** 그 업무에 붙은 사진·파일. 꼬리표(`task`)로 가른다. */
    function filesOf(d, task) {
        return ((d && d.files) || []).filter(function (f) {
            return String((f && f.task) || '') === String(task || '');
        });
    }

    /**
     * "업무별 보고" 칸 — 한 업무가 **한 줄**이고 칸이 열로 갈린다.
     *   구분 | 업무(+프로젝트) | 오늘 한 일 | 해야 할 일 | 막힌 일 | 📎
     * ⚠️ 바깥 표에 열을 더할 수 없다(한 사람 행에 업무가 여럿) → **안에 표**를 둔다.
     * ⚠️ 머리글은 `DAILY_FIELDS`(데이터)에서 — 칸 이름을 바꿀 때 여기도 고치는 일이 없게.
     */
    function itemsCellUnused(d) {
        var ai = String((d && d.aiDone) || '').trim();
        var items = keepItems(d && d.items);
        var head = ai ? '<div style="white-space:pre-line; margin-bottom:' + (items.length ? '5px' : '0') + ';">' + esc(ai) + '</div>' : '';
        if (!items.length) return head || '';
        var th = 'padding:2px 5px; border:1px solid #e3eaef; background:#f3f7f9; font-size:10.5px; color:#2c5f8a; font-weight:normal;';
        var td = 'padding:3px 5px; border:1px solid #eef1f4; font-size:11.5px; vertical-align:top; white-space:pre-line;';
        var cols = window.DAILY_FIELDS;
        return head +
          '<table style="width:100%; border-collapse:collapse; table-layout:fixed;">' +
            '<colgroup><col style="width:42px;"><col style="width:26%;">' +
              cols.map(function () { return '<col>'; }).join('') +
              '<col style="width:66px;"></colgroup>' +
            '<thead><tr>' +
              '<th style="' + th + '">' + esc(T('구분', 'Cat.')) + '</th>' +
              '<th style="' + th + '">' + esc(T('업무', 'Task')) + '</th>' +
              cols.map(function (f) {
                  return '<th style="' + th + '">' + esc(window._currentLang === 'en' ? f.en : f.ko) + '</th>';
              }).join('') +
              '<th style="' + th + '">📎</th>' +
            '</tr></thead><tbody>' +
            items.map(function (it) {
                var pj = String((it && it.project) || '').replace(/\.json$/i, '');
                var fs = filesOf(d, it.name);
                return '<tr>' +
                  '<td class="daily-cat-cell" style="' + td + '">' + esc(it.cat || '-') + '</td>' +
                  '<td style="' + td + '"><b>' + esc(it.name) + '</b>' +
                    (pj ? '<div style="color:#9aa3ab; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="' + esc(pj) + '">' + esc(pj) + '</div>' : '') +
                  '</td>' +
                  cols.map(function (f) {
                      var v = String(it[f.itemKey] || '').trim();
                      return '<td style="' + td + (f.key === 'issue' && v ? ' background:#fffaf0;' : '') + '">' + esc(v || '-') + '</td>';
                  }).join('') +
                  '<td style="' + td + ' text-align:center;">' + (fs.length ? fileChips(fs) : '<span style="color:#ccc;">-</span>') + '</td>' +
                '</tr>';
            }).join('') +
          '</tbody></table>';
    }

    /** 파일 칩 — **인덱스로만** 연다(파일 이름이 onclick 속성에 들어가지 않게). */
    var _dayGrp = 0;   // 칸 묶음(한 업무의 첨부) — 크게 보기에서 넘길 범위
    function fileChips(list) {
        var grp = ++_dayGrp;
        return list.map(function (f) {
            var gi = window._dailyDayFiles.push({ rel: f.rel, name: f.name, grp: grp }) - 1;
            return '<span onclick="window.dailyOpenDayFile(' + gi + ')" title="' + esc(f.name) + '" ' +
                   'style="cursor:pointer; margin:0 1px; font-size:13px;">' + fileIcon(f.name) + '</span>';
        }).join('');
    }

    window.dailySetFilter = function (k, v) {
        (window._dailyFilter || (window._dailyFilter = {}))[k] = String(v || '');
        window.dailyRenderTab();
    };

    /** 필터 줄 — 고를 수 있는 값은 **그 날 실제로 있는 것만** 만든다(없는 선택지를 주지 않는다). */
    function filterBar(people, docs, tail) {
        var F = window._dailyFilter || {};
        var projs = {}, cats = {};
        (docs || []).forEach(function (d) {
            (d.items || []).forEach(function (it) {
                var pj = String((it && it.project) || '').replace(/\.json$/i, '').trim();
                if (pj) projs[pj] = 1;
                var c = String((it && it.cat) || '').trim();
                if (c) cats[c] = 1;
            });
        });
        function sel(key, label, opts, cur) {
            // 💬 [2026-11-30 "표 위 말풍선 통일"] 다른 페이지 드롭다운처럼 무엇을 거르는지 말풍선(전엔 없었다)
            var tip = { who: T('담당자', 'Person'), proj: T('프로젝트', 'Project'), cat: T('구분', 'Discipline') }[key] || '';
            return '<select onchange="window.dailySetFilter(\'' + key + '\', this.value)" title="' + esc(tip) + '" ' +
                'style="' + uiSel(!!cur) + ' max-width:150px;">' +   // 📐 2026-11-30 표 위 드롭다운 최대 폭 150px 한 벌(전엔 제한 없음)
                '<option value="">' + esc(label) + '</option>' +
                opts.map(function (o) {
                    return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
                }).join('') + '</select>';
        }
        var who = (people || []).map(function (p) { return [String(p.key || ''), String(p.name || p.key || '')]; });
        // 📐 [2026-11-30 "표 위 줄 통일"] 항목 사이 4px(프로젝트 목록·Project Review 와 같다), 앞의 🔍 표시는 뺐다
        //    (찾기는 헤더 🔍 검색으로 옮겼다 — 남아 있으면 검색칸처럼 보인다). 해제는 공용 ↺(danger).
        return '<div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">' +   // 📐 2026-11-30 표 위 줄 아래 6px 한 벌
            sel('who', T('담당자 전체', 'All people'), who, F.who || '') +
            ((F.day && window._dailyView === 'month')
                ? '<button data-daily-daychip onclick="window._dailyClearDay()" title="' + esc(T('날짜 거르기 풀기', 'Clear the day filter')) + '" style="' + window._uiPillStyle(true) + '">' + (+F.day.slice(5, 7)) + '/' + (+F.day.slice(8, 10)) + ' ✕</button>'
                : '') +
            sel('proj', T('프로젝트 전체', 'All projects'), Object.keys(projs).sort().map(function (k) { return [k, k]; }), F.proj || '') +
            sel('cat', T('구분 전체', 'All disciplines'), Object.keys(cats).sort().map(function (k) { return [k, k]; }), F.cat || '') +
            // 🔍 찾기칸은 헤더의 🔍 버튼으로 옮겼다(2026-11-24, dailyEnsureSearchWidget) — 여기선 해제만 같이
            ((F.who || F.proj || F.cat || F.q || (F.day && window._dailyView === 'month'))
                ? '<button onclick="window._dailyFilter={who:\'\',proj:\'\',cat:\'\',q:\'\'}; var _si=document.getElementById(\'daily-search-input\'); if(_si) _si.value=\'\'; window.dailyRenderTab();" ' +
                  'title="' + esc(T('필터 초기화', 'Reset filters')) + '" style="' + window._uiBtnStyle('danger', true) + '">↺</button>'
                : '') +
            (tail ? '<span data-daily-count style="margin-left:6px; font-size:11px; color:#888;">' + tail + '</span>' : '') +
        '</div>';
    }

    /** 하루 보기 표의 열 — **데이터 한 곳**. 칸 셋은 `DAILY_FIELDS` 에서 끌어온다. */
    var DAY_COLS = [
        { ko: '이름', en: 'Name', w: '78px' },
        { ko: '종류', en: 'Type', w: '50px' },
        { ko: '구분', en: 'Cat.', w: '46px' },
        { ko: '업무', en: 'Task', w: '20%' }
    ].concat(window.DAILY_FIELDS.map(function (f) { return { ko: f.ko, en: f.en, w: '' }; }))
     .concat([{ ko: '첨부', en: 'Files', w: '58px' }]);

    window._dailyTabDate = null;
    window._dailyView = 'month';     // 'day' | 'month' — 처음엔 월 보기(2026-12-04 사용자 요청)

    /** 일일 보기 ↔ 월 보기 */
    window.dailyToggleView = function () {
        window._dailyView = (window._dailyView === 'day') ? 'month' : 'day';
        window.dailyRenderTab();
    };

    /** 그 달 전체를 **목록 1콜**로 — 칸을 누를 때만 그 날 파일을 읽는다. */
    window.dailyLoadMonth = async function (dateStr) {
        var items = await window.nasAppFile.list(window.DAILY_PATHS.month(dateStr));
        var by = {};                                 // key → { ymd: true }
        items.forEach(function (it) {
            var p = window.DAILY_PATHS.parse(it && it.name);
            if (!p) return;
            (by[p.key] = by[p.key] || {})[p.ymd] = it.mtime || 1;
        });
        return by;
    };

    /**
     * 📋 [2026-11-30 사용자 요청 "월 보기 표도 동일하게" → 업무 표로] 그 달 보고 **내용**까지 — 목록 1콜(`dailyLoadMonth`) +
     *    파일마다 읽기. 같은 파일(이름·수정 시각이 같다)은 이 탭에서 한 번만 읽는다(`_monthDocMemo`) — 달을 오가거나 다시 그려도
     *    바뀐 파일만 다시 읽는다. 동시 읽기 수는 데이터(`DAILY_MONTH_LOAD.parallel`). 한 사람 파일이 깨져도 나머지는 보여 준다.
     */
    window.DAILY_MONTH_LOAD = window.DAILY_MONTH_LOAD || { parallel: 6 };
    var _monthDocMemo = {};
    window.dailyLoadMonthDocs = async function (dateStr, by) {
        by = by || await window.dailyLoadMonth(dateStr);
        var jobs = [];
        Object.keys(by || {}).forEach(function (k) {
            Object.keys(by[k] || {}).forEach(function (d) { jobs.push([k, d, by[k][d]]); });
        });
        var out = [], next = 0;
        async function worker() {
            while (next < jobs.length) {
                var j = jobs[next++], id = j[0] + '|' + j[1], memo = _monthDocMemo[id];
                if (memo && memo.m === j[2] && j[2] !== 1) { if (memo.doc) out.push(memo.doc); continue; }
                try {
                    var doc = await window.dailyLoad(j[1], j[0]);
                    if (doc) { if (!doc.date) doc.date = j[1]; if (!doc.key) doc.key = j[0]; }
                    _monthDocMemo[id] = { m: j[2], doc: doc || null };
                    if (doc) out.push(doc);
                } catch (e) { /* 한 사람 파일이 깨져도 나머지는 보여준다 */ }
            }
        }
        var n = Math.max(1, Math.min(+(window.DAILY_MONTH_LOAD.parallel) || 6, jobs.length || 1)), ws = [];
        for (var wi = 0; wi < n; wi++) ws.push(worker());
        await Promise.all(ws);
        return out;
    };

    function monthDays(dateStr) {
        var y = +dateStr.slice(0, 4), m = +dateStr.slice(5, 7);
        var n = new Date(y, m, 0).getDate(), out = [];
        for (var i = 1; i <= n; i++) {
            out.push(dateStr.slice(0, 8) + String(i).padStart(2, '0'));
        }
        return out;
    }
    /** 쉬는 날이면 칸을 비워 둔다 — 주말·공휴일을 "미작성"으로 칠하면 표가 빨갛기만 하다. */
    function offDay(s) {
        var w = new Date(s + 'T00:00:00').getDay();
        if (w === 0 || w === 6) return true;
        return !!(window.isHoliday && window.isHoliday(s));
    }
    window._dailyOffDay = offDay;

    // ── 📊 엑셀 출력 (1·2단계는 **출력만** — 되돌려 넣지 않는다) ─────────────
    // ⚠️ 되돌려 넣기를 만들면 **남의 하루 파일을 내 브라우저가 쓰게** 되어
    //    "한 파일에 쓰는 사람은 한 명" 불변식이 깨진다. 그래서 일부러 단방향이다.

    // ══ 📊 엑셀 출력 창 (2026-11-30 사용자 요청 "엑셀 출력 버튼도 모달 열고 닫기") ══════════════
    //    전엔 버튼이 창 없이 **누르는 즉시** 지금 보기(하루/월)대로 파일을 받았다. 이제 버튼은 이 창을 열고/닫기만,
    //    받기는 창 안 [📊 엑셀로 받기]. 범위(그 날 / 그 달)를 고를 수 있고 기본은 지금 보기다. 출력 내용은 그대로 dailyExportExcel 한 곳.
    window.dailyToggleExport = function () {
        var m = document.getElementById('daily-xlsx-modal');
        if (m && getComputedStyle(m).display !== 'none') { if (window._modalRaiseIfCovered('daily-xlsx-box', m.id)) return; m.style.display = 'none'; return; }
        renderExport();
    };
    window.dailyCloseExport = function () {
        var m = document.getElementById('daily-xlsx-modal');
        if (m) m.style.display = 'none';
    };
    window._dailyExportScope = null;
    window._dailyExportRun = async function () {
        var ok = await window.dailyExportExcel(window._dailyExportScope || (window._dailyView === 'month' ? 'month' : 'day'));
        if (ok) window.dailyCloseExport();
    };
    function renderExport() {
        var wrap = document.getElementById('daily-xlsx-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'daily-xlsx-modal';
            wrap.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9370; pointer-events:none; background:none;';
            document.body.appendChild(wrap);
            if (window._bindClickToFront) window._bindClickToFront('daily-xlsx-modal');
        }
        var date = window._dailyTabDate || ymd();
        var scope = window._dailyExportScope = (window._dailyView === 'month') ? 'month' : 'day';
        var monthTxt = T(date.slice(0, 4) + '년 ' + (+date.slice(5, 7)) + '월', date.slice(0, 7));
        var opt = function (v, title, sub) {
            return '<label style="display:flex; align-items:flex-start; gap:8px; padding:8px 10px; border:1px solid #dde3ea; border-radius:6px; margin-bottom:8px; cursor:pointer;">' +
                '<input type="radio" name="daily-xlsx-scope" value="' + v + '" ' + (scope === v ? 'checked ' : '') + 'onchange="window._dailyExportScope=this.value" style="margin-top:3px;">' +
                '<span><b style="font-size:12.5px;">' + esc(title) + '</b><br><span style="font-size:11.5px; color:#777;">' + esc(sub) + '</span></span></label>';
        };
        wrap.innerHTML =
'<div id="daily-xlsx-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(520px,94vw); max-height:88vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
  '<div id="daily-xlsx-drag" style="flex-shrink:0; padding:13px 18px; background:#e7f3ff; border-bottom:1px solid #a5c8f0; color:#1971c2; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; cursor:grab; user-select:none;">' +
    '<span>📊 ' + esc(T('엑셀 출력', 'Excel export')) + '</span>' +
    '<button onclick="window.dailyCloseExport()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button>' +
  '</div>' +
  '<div style="flex:1; min-height:0; overflow-y:auto; padding:14px 18px;">' +
    '<div style="font-size:12px; color:#555; margin-bottom:10px;">' + esc(T('받을 범위를 고르세요. 기준 날짜는 지금 보고 있는 날입니다(◀ ▶ 로 바꿉니다).', 'Pick the range. The base date is the day you are viewing (change it with ◀ ▶).')) + '</div>' +
    opt('day', T('일일 — ', 'Day — ') + dayLabel(date), T('그 날 모든 사람의 노트 · 한 업무가 한 줄(이름·종류·구분·업무·프로젝트·세 칸·첨부·작성 시각)', 'Everyone\'s note for that day · one task per row')) +
    opt('month', T('한 달 — ', 'Month — ') + monthTxt, T('그 달 사람별 작성 현황(O 작성 · X 미작성 · 쉬는 날은 빈칸)', 'Who wrote each day of that month (O / X, off-days blank)')) +
    '<div style="display:flex; justify-content:flex-end; margin-top:6px;">' +
      '<button onclick="window._dailyExportRun()" style="height:31px; padding:0 16px; border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:6px; font-size:13px; font-weight:bold; cursor:pointer;">📊 ' + esc(T('엑셀로 받기', 'Download Excel')) + '</button>' +
    '</div>' +
  '</div>' +
'</div>';
        wrap.style.display = 'flex';      // 닫을 땐 none 이므로 열 때마다 켠다
        if (window._makeDraggable) window._makeDraggable('daily-xlsx-box', 'daily-xlsx-drag');
        if (window.bringModalToFront) window.bringModalToFront('daily-xlsx-modal');
    }

    /** `scope` = 'day' | 'month' (없으면 지금 보기). 성공하면 true — 출력 창이 그걸 보고 닫는다. */
    window.dailyExportExcel = async function (scope) {
        var monthMode = scope ? scope === 'month' : window._dailyView === 'month';
        if (typeof XLSX === 'undefined') { toast(T('엑셀 라이브러리를 불러오지 못했습니다.', 'Excel library not loaded.'), 'error'); return; }
        var date = window._dailyTabDate || ymd();
        var en = window._currentLang === 'en';
        var wb = XLSX.utils.book_new();
        var filtered = false;
        try {
            // 📊 [2026-11-30 사용자 요청 "엑셀 출력도 표와 동일하게"] 화면 표가 만든 **같은 줄·같은 열**(정렬·필터·찾기 그대로).
            //    표 엔진의 줄(`_dailyTableSnap`)을 그대로 쓴다 — 엑셀용으로 줄을 따로 모으면 곧 화면과 갈라진다.
            //    화면이 다른 범위(하루↔한 달)면 그 범위로 표를 한 번 만들고 화면 보기는 되돌린다.
            var want = monthMode ? 'M:' + date.slice(0, 7) : date;
            var snap = window._dailyTableSnap;
            if (!snap || snap.key !== want) {
                var prevView = window._dailyView;
                window._dailyView = monthMode ? 'month' : 'day';
                try { await window.dailyRenderTab(); } finally { window._dailyView = prevView; }
                snap = window._dailyTableSnap;
                window.dailyRenderTab();   // 화면은 원래 보기로(기다리지 않는다)
            }
            if (!snap || snap.key !== want) throw new Error(T('표를 만들지 못했습니다.', 'Could not build the table.'));
            filtered = !!snap.filtered;
            var WK = en ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['일', '월', '화', '수', '목', '금', '토'];
            var hdr = [T('이름', 'Name')].concat(monthMode ? [T('날짜', 'Date')] : [])
                .concat([T('종류', 'Type'), T('구분', 'Role'), T('프로젝트', 'Project'), T('업무', 'Task'), T('내용', 'Content'),
                         T('기간', 'Period'), T('현황', 'Status'), T('첨부', 'Files')]);
            var aoa = [hdr], zb = [false];
            (snap.rows || []).forEach(function (r) {
                var dd = String(r.date || '');
                var dTxt = dd.length >= 10 ? dd + ' (' + WK[new Date(+dd.slice(0, 4), +dd.slice(5, 7) - 1, +dd.slice(8, 10)).getDay()] + ')' : '';
                var content = r.kind === 'etc' ? (r.etcTxt || '')
                    : r.kind === 'item' ? [r.core, r.note, r.next ? 'To do: ' + r.next : '', r.issue ? '⚠ ' + r.issue : ''].filter(Boolean).join('\n') : '';
                var period = (r.kind === 'item' && r.start) ? ((r.end && md(r.start) !== md(r.end)) ? md(r.start) + '~' + md(r.end) : md(r.start)) : '';
                var st = (r.kind === 'item' && r.status) ? (window._ganttStatusLabel ? window._ganttStatusLabel(r.status) : r.status) : '';
                aoa.push([r.who || r.key || ''].concat(monthMode ? [dTxt] : []).concat([
                    r.kind === 'none' ? T('미작성', 'Not written') : (r.typeTxt || ''),
                    r.kind === 'item' ? (r.cat || '') : '',
                    r.project || '',
                    r.kind === 'item' ? (r.name || '') : (r.kind === 'etc' ? T('(기타)', '(other)') : ''),
                    content, period, st,
                    (r.files || []).map(function (f) { return f.name; }).join(', ')]));
                zb.push(!!r._zb);
            });
            var ws = XLSX.utils.aoa_to_sheet(aoa);
            var widths = [11].concat(monthMode ? [14] : []).concat([7, 7, 20, 32, 50, 12, 8, 18]);
            ws['!cols'] = widths.map(function (w) { return { wch: w }; });
            // 🎨 화면과 같은 모양 — 머리글 띠·줄 색(같은 사람끼리 같은 색)·칸 선, 긴 글은 줄바꿈
            var role = function (k, fb) { try { return (window._cpXlsxRole && window._cpXlsxRole(k)) || fb; } catch (e) { return fb; } };
            var line = { style: 'thin', color: { rgb: role('border', 'CFE3E5') } };
            var box = { top: line, bottom: line, left: line, right: line };
            var nameCol = 0, contentCol = monthMode ? 6 : 5;
            for (var ri = 0; ri < aoa.length; ri++) {
                for (var ci = 0; ci < hdr.length; ci++) {
                    var ref = XLSX.utils.encode_cell({ r: ri, c: ci });
                    if (!ws[ref]) ws[ref] = { t: 's', v: '' };
                    ws[ref].s = ri === 0
                        ? { font: { bold: true, color: { rgb: role('darkText', '00707D') } }, fill: { patternType: 'solid', fgColor: { rgb: role('headerTint', 'EEF6F7') } },
                            alignment: { horizontal: 'center', vertical: 'center' }, border: box }
                        : { font: { bold: ci === nameCol || ci === contentCol - 1 }, border: box,
                            fill: zb[ri] ? { patternType: 'solid', fgColor: { rgb: role('zebraB', 'E8F2F3') } } : undefined,
                            alignment: { vertical: 'top', wrapText: ci === contentCol || ci === contentCol - 1, horizontal: (ci === nameCol || ci === 1 || hdr[ci] === T('현황', 'Status')) ? 'center' : 'left' } };
                }
            }
            ws['!freeze'] = { xSplit: 0, ySplit: 1 };
            XLSX.utils.book_append_sheet(wb, ws, monthMode ? (en ? 'Monthly' : '월간') : (en ? 'Daily' : '일일보고'));
            if (monthMode) {
                // 사람 × 날짜 작성 현황 — 화면에서 접어 둔 격자와 같은 것(둘째 시트)
                var by = snap.byM || {};
                var rosterX = snap.roster;
                var people = (rosterX && rosterX.length) ? rosterX.filter(function (m) { return m && m.active !== false; })
                                                        : Object.keys(by).map(function (k) { return { key: k, name: k }; });
                var days = monthDays(date);
                var head = [en ? 'Name' : '이름'].concat(days.map(function (d) { return +d.slice(8); }));
                var grid = [head].concat(people.map(function (p) {
                    return [p.name || p.key].concat(days.map(function (d) {
                        if (offDay(d)) return '';
                        return (by[p.key] && by[p.key][d]) ? 'O' : 'X';
                    }));
                }));
                var ws2 = XLSX.utils.aoa_to_sheet(grid);
                ws2['!cols'] = [{ wch: 12 }].concat(days.map(function () { return { wch: 3 }; }));
                XLSX.utils.book_append_sheet(wb, ws2, en ? 'Written' : '작성 현황');
            }
            var fn = (en ? 'DailyReport_' : '일일업무보고_') + (monthMode ? date.slice(0, 7) : date) + '.xlsx';
            XLSX.writeFile(wb, fn);
            toast('📊 ' + T(fn + ' 로 저장했습니다.', 'Saved as ' + fn) + (filtered ? T(' — 화면 필터·찾기가 걸린 그대로', ' — with the current filters') : ''), 'success');
            return true;
        } catch (e) {
            toast('⚠️ ' + T('엑셀 출력 실패: ', 'Excel export failed: ') + e.message, 'error', 8000);
        }
    };

    /** ◀ ▶ 📅오늘 — 하루 보기에선 **하루씩**, 월 보기에선 **한 달씩**(2026-11-26 요청 "월 보기에선 이전달·다음달이어야 함").
     *  월을 옮길 땐 같은 '일' 을 유지하되 그 달에 없으면 말일로(3/31 → 2월이면 2/28) — 하루 보기로 돌아왔을 때 엉뚱한 날이 아니게. */
    window.dailyShiftDay = function (n) {
        var cur = window._dailyTabDate || ymd();
        if (n === 0) window._dailyTabDate = ymd();
        else if (window._dailyView === 'month') {
            var y = +cur.slice(0, 4), m = +cur.slice(5, 7) - 1, day = +cur.slice(8, 10);
            var last = new Date(y, m + n + 1, 0).getDate();        // 옮긴 달의 말일
            window._dailyTabDate = ymd(new Date(y, m + n, Math.min(day, last)));
        } else {
            var d = new Date(cur + 'T00:00:00');
            d.setDate(d.getDate() + n); window._dailyTabDate = ymd(d);
        }
        window.dailyRenderTab();
    };

    // ══════════════════════════════════════════════════════════════════════
    // 7-D. [3단계] 비근무일 파일 — **앱이 써 주고 백엔드가 읽는다**
    // ══════════════════════════════════════════════════════════════════════
    // 백엔드는 `KOR_HOLIDAYS`(js/04d 안)를 모른다. 백엔드에 공휴일을 복사하면
    // ① 하드코딩이고 ② 두 벌이 갈라진다. 그래서 판정 **결과**만 내보낸다.
    // ⚠️ 백엔드는 이 파일이 없거나 `until` 이 지났으면 **알림을 안 보낸다**(안전쪽).
    var NONWORK_REL = 'App_Config/DailyReport/_nonworkdays.json';
    var NONWORK_AHEAD = 120;        // 넉넉히 넉 달

    window.dailyPublishNonWorkdays = async function (force) {
        if (!storageReady()) return null;
        if (!window.isHoliday) return null;
        var d = new Date(), days = [], until = '';
        for (var i = 0; i < NONWORK_AHEAD; i++) {
            var s = ymd(d);
            if (window.isHoliday(s)) days.push(s);     // 주말은 백엔드가 직접 판단한다
            until = s;
            d.setDate(d.getDate() + 1);
        }
        var doc = { days: days, until: until, savedAt: new Date().toISOString(), by: myKey() };
        try {
            var cur = await window.nasAppFile.get(NONWORK_REL, { json: true });
            // 내용이 같으면 안 쓴다 — 사람마다 앱을 열 때마다 NAS 에 쓸 이유가 없다.
            if (!force && cur && cur.until === doc.until &&
                JSON.stringify(cur.days || []) === JSON.stringify(days)) return cur;
            await window.nasAppFile.put(NONWORK_REL, doc);
            return doc;
        } catch (e) {
            console.warn('[일일보고] 비근무일 파일 발행 실패:', e.message);
            return null;
        }
    };

    // ══════════════════════════════════════════════════════════════════════
    // 7-E. [3단계] 명단(roster) 편집 — 알림·텔레그램 입력이 여기 매여 있다
    // ══════════════════════════════════════════════════════════════════════
    // ⚠️ 팀 공용 파일이라 **쓰는 사람이 여럿이 될 수 있는 유일한 자리**다.
    //    그래서 `rev` 로 막고, 빈 명단 덮어쓰기를 거부한다. 보통은 PM 혼자 만진다.
    window.dailyOpenRoster = async function () {
        if (!storageReady()) { toast(storageWhyBlocked(), 'warning'); return; }
        await window.dailyEnsureIdentity();   // 씨앗 행의 계정id 를 채우려면 먼저 알아야 한다
        await window.dailyLoadRoster(true);
        var list = (_roster || []).slice();
        if (!list.length) list = [{ key: myKey(), name: '', aliases: [], team: '', tgChatId: '', active: true, notifier: true }];
        window._dailyRosterDraft = JSON.parse(JSON.stringify(list));
        renderRoster();
    };

    /** 👥 명단 버튼 — 안 열려 있으면 열고 **열려 있으면 닫는다**(2026-11-26 요청 "명단 버튼도 모달 열고 닫기", 내 보고 쓰기 버튼과 같은 방식).
     *  닫기는 명단 모달의 ✕·[닫기] 와 같은 것(`display:none` — 고친 칸은 저장 전이면 버려진다, 그 둘과 동일). 열려 있는지는 계산된 display 로 본다. */
    window.dailyToggleRoster = function () {
        var m = document.getElementById('daily-roster-modal');
        if (m && getComputedStyle(m).display !== 'none') { if (window._modalRaiseIfCovered('daily-roster-box', m.id)) return; m.style.display = 'none'; return; }
        return window.dailyOpenRoster();
    };

    function renderRoster() {
        var wrap = document.getElementById('daily-roster-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'daily-roster-modal';
            wrap.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9450; pointer-events:none; background:none;';
            document.body.appendChild(wrap);
            if (window._bindClickToFront) window._bindClickToFront('daily-roster-modal');
        }
        // 🐞 보고 모달과 **같은 버그** — 닫기가 `display:none` 으로 두고 가므로 열 때마다 켠다.
        wrap.style.display = 'flex';
        var L = window._dailyRosterDraft || [];
        var rows = L.map(function (m, i) {
            var inp = function (k, ph, w) {
                return '<input value="' + esc(m[k] == null ? '' : m[k]) + '" placeholder="' + esc(ph) + '" oninput="window._dailyRosterSet(' + i + ',\'' + k + '\',this.value)" style="width:' + w + '; padding:4px 6px; border:1px solid #ddd; border-radius:4px; font-size:11.5px;">';
            };
            return '<tr>' +
              '<td style="padding:3px;">' + inp('key', T('계정id', 'Account id'), '90px') + '</td>' +
              '<td style="padding:3px;">' + inp('name', T('실명', 'Full name'), '80px') + '</td>' +
              '<td style="padding:3px;"><input value="' + esc((m.aliases || []).join(', ')) + '" placeholder="' + esc(T('별칭,별칭', 'alias,alias')) + '" oninput="window._dailyRosterSet(' + i + ',\'aliases\',this.value)" style="width:110px; padding:4px 6px; border:1px solid #ddd; border-radius:4px; font-size:11.5px;"></td>' +
              '<td style="padding:3px;">' + inp('team', T('팀', 'Team'), '72px') + '</td>' +
              '<td style="padding:3px;">' + inp('tgChatId', T('텔레그램 ID', 'Telegram ID'), '100px') + '</td>' +
              '<td style="padding:3px; text-align:center;"><input type="checkbox" ' + (m.active !== false ? 'checked' : '') + ' onchange="window._dailyRosterSet(' + i + ',\'active\',this.checked)"></td>' +
              '<td style="padding:3px; text-align:center;"><input type="radio" name="dr-notifier" ' + (m.notifier ? 'checked' : '') + ' onchange="window._dailyRosterNotifier(' + i + ')"></td>' +
              // ☀️👥 [2026-11-26] 아침 브리핑에 "팀원이 어제 적은 막힌 일" 을 받는 사람(팀장·파트장) — 백엔드 `briefTeam`
              '<td style="padding:3px; text-align:center;"><input type="checkbox" ' + (m.briefTeam ? 'checked' : '') + ' title="' + esc(T('아침 브리핑에 같은 팀원이 어제 적은 막힌 일을 같이 받습니다', 'Also receive teammates\' blockers in the morning brief')) + '" onchange="window._dailyRosterSet(' + i + ',\'briefTeam\',this.checked)"></td>' +
              '<td style="padding:3px;"><button onclick="window._dailyRosterDrop(' + i + ')" style="width:22px; height:22px; border:1px solid #eeb0ac; background:#fbe4e2; color:#b1432f; border-radius:4px; cursor:pointer; font-size:11px;">✕</button></td>' +
            '</tr>';
        }).join('');
        wrap.innerHTML =
'<div id="daily-roster-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(860px,95vw); max-height:88vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
 '<div id="daily-roster-drag" style="flex-shrink:0; padding:13px 18px; background:#fff8e6; border-bottom:1px solid #ffe08a; color:#7a5210; font-weight:bold; font-size:14px; align-items:center; border-radius:10px 10px 0 0; display:flex; justify-content:space-between; cursor:grab; user-select:none;">' +
   '<span>👥 ' + esc(T('일일 노트 명단 (팀 공용)', 'Daily notes roster (team-shared)')) + '</span>' +
   '<button onclick="document.getElementById(\'daily-roster-modal\').style.display=\'none\'" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1; flex-shrink:0;">✕</button></div>' +
 '<div style="flex:1; min-height:0; overflow:auto; padding:13px 17px;">' +
   '<div style="font-size:11.5px; color:#777; margin-bottom:8px; line-height:1.6;">' +
     '<b>' + esc(T('이 표에 누가 나오는지를 정하는 명단입니다.', 'This roster decides who appears in the table.')) + '</b> ' +
     esc(T('우리 팀 사람은 📒 주소록(부서·메일·텔레그램 ID)에서 저절로 채워집니다 — 여기선 📣 담당·사용 안 함·별칭처럼 주소록에 없는 것만 손봅니다.',
           'Teammates are filled in from the Address Book (dept / mail / Telegram ID) — set only what the Address Book cannot hold: 📣, off, aliases.')) + '<br>' +
     esc(T('여기 없는 사람은 \'미작성\' 으로도 안 보이고, 텔레그램으로 보내도 받아 주지 않습니다.',
           'People not listed never show as \'not written\', and their Telegram messages are ignored.')) + '<br>' +
     esc(T('· 계정id = NAS 로그인 계정(파일 이름에 쓰입니다) · 별칭은 간트 담당자 이름과 맞추는 데 씁니다',
           '· key = NAS login account (used in file names) · aliases match Gantt owner names')) + '<br>' +
     esc(T('· 📣 = 알림·텔레그램 수신을 담당할 PC 한 대. 반드시 한 명만 — 여러 대가 동시에 받으면 노트가 흩어집니다.',
           '· 📣 = the one PC that polls Telegram and sends reminders. Exactly one.')) + '</div>' +
   '<table style="border-collapse:collapse; font-size:11.5px;"><thead><tr style="background:#f4f6f8;">' +
     ['계정id|key', '실명|Name', '별칭|Aliases', '팀|Team', '텔레그램 ID|Telegram ID', '사용|On', '📣', '☀️팀|☀️Team', ''].map(function (h) {
        var p = h.split('|');
        return '<th style="padding:5px 6px; border:1px solid #e3e6ea; color:#2c5f8a;">' + esc(window._currentLang === 'en' ? (p[1] || p[0]) : p[0]) + '</th>';
     }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table>' +
   '<button onclick="window._dailyRosterAdd()" style="margin-top:8px; padding:5px 12px; border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:5px; font-size:12px; font-weight:bold; cursor:pointer;">+ ' + esc(T('사람 추가', 'Add person')) + '</button>' +
   // ☀️ [2026-11-08] 아침 브리핑 설정 — 판단·발송은 백엔드(`_daily_brief_tick`, 📣 담당 PC)가 한다.
   //    여기선 켜기·시각 저장(`/daily/config`)과 **내게만** 미리보기(`/daily/tick` brief+briefOnly)뿐.
   //    ⚠️ 미리보기는 반드시 내게만 — 확인 버튼이 팀 전원에게 브리핑을 쏘면 안 된다.
   '<div id="daily-brief-cfg" style="margin-top:14px; padding:10px 12px; border:1px dashed #a3d9e0; border-radius:6px; font-size:12px; color:#2c5f8a; display:flex; flex-wrap:wrap; gap:10px; align-items:center;">' +
     '<b>☀️ ' + esc(T('아침 브리핑', 'Morning brief')) + '</b>' +
     '<label style="display:flex; align-items:center; gap:4px; cursor:pointer;"><input type="checkbox" id="daily-brief-on"> ' + esc(T('켜기', 'On')) + '</label>' +
     '<label style="display:flex; align-items:center; gap:4px;">' + esc(T('시각', 'At')) + ' <input type="time" id="daily-brief-at" style="padding:2px 4px; border:1px solid #ccc; border-radius:4px; font-size:12px;"></label>' +
     '<button onclick="window._dailyBriefSave()" style="padding:4px 10px; border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:5px; font-size:11.5px; font-weight:bold; cursor:pointer;">' + esc(T('저장', 'Save')) + '</button>' +
     '<button onclick="window.dailyBriefPreview()" title="' + esc(T('지금 내 텔레그램으로 한 통 보내 봅니다(나에게만)', 'Send one to my Telegram now (me only)')) + '" style="padding:4px 10px; border:1px solid #f0d58c; background:#fff8e1; color:#8a6d00; border-radius:5px; font-size:11.5px; font-weight:bold; cursor:pointer;">📱 ' + esc(T('내게 미리보기', 'Preview to me')) + '</button>' +
     '<span id="daily-brief-note" style="flex-basis:100%; font-size:11px; color:#777;">' + esc(T('근무일 아침에 텔레그램으로 — 어제 내가 적은 해야 할 일·막힌 일 · 어제 이후 들어온 내 메일 업무(메일 발송일 기준) · 지연·오늘 마감·이번 주 마감(메일 행 제외). 표의 ☀️팀 을 켠 사람은 같은 팀원이 어제 적은 막힌 일도 받습니다. AI 는 쓰지 않습니다. 📣 담당 PC 의 백엔드가 보냅니다.',
                                                                                                 'On workdays via Telegram — my to-dos/blockers from yesterday\'s report · mail tasks received since yesterday · late / due today / due this week (mail rows excluded). People with ☀️Team checked also get teammates\' blockers. No AI. Sent by the 📣 PC\'s backend.')) + '</span>' +
   '</div>' +
   // 📋 [2026-11-21] 알림 채널 상태판 — 사용자: "매일 텔레그램 알람이 제대로 안 온다 / 정리가 안 된다".
   //    채널 5개(예약발송·새메일·텔레그램수신·미작성알림·브리핑)의 마지막 실행·결과·발송·오류를 **한 자리**에.
   //    값은 백엔드 `GET /notify/status`(이 PC 백엔드가 본 것) — 판단·발송은 여기서 하지 않는다.
   '<div id="daily-notify-status" style="margin-top:12px; padding:10px 12px; border:1px dashed #cfe3e5; border-radius:6px; font-size:12px; color:#333;">' +
     '<div style="display:flex; align-items:center; gap:8px; margin-bottom:6px;"><b style="color:#2c5f8a;">📋 ' + esc(T('알림 채널 상태판 (이 PC 백엔드 기준)', 'Notification channels (this PC\'s backend)')) + '</b>' +
       '<button onclick="window.dailyNotifyStatusLoad()" title="' + esc(T('다시 읽기', 'Reload')) + '" style="padding:2px 8px; border:1px solid #ccc; background:#fff; border-radius:4px; font-size:11px; cursor:pointer;">🔄</button>' +
       '<span style="font-size:11px; color:#888;">' + esc(T('"오늘 왜 안 왔나" 는 여기서 먼저 본다 — 채널마다 보내는 PC 가 다르다', 'Check here first when something did not arrive — channels are sent by different PCs')) + '</span></div>' +
     '<div id="daily-notify-status-body" style="font-size:11.5px; color:#777;">⏳ ' + esc(T('읽는 중…', 'Loading…')) + '</div>' +
   '</div>' +
 '</div>' +
 '<div style="flex-shrink:0; padding:10px 17px; border-top:1px solid #eee; display:flex; gap:8px; justify-content:flex-end;">' +
   '<button onclick="document.getElementById(\'daily-roster-modal\').style.display=\'none\'" style="padding:6px 14px; border:1px solid #ccc; background:#fff; color:#555; border-radius:6px; font-size:12.5px; cursor:pointer;">' + esc(T('닫기', 'Close')) + '</button>' +
   '<button onclick="window.dailySaveRoster()" style="padding:6px 20px; border:none; background:#e0f5f7; color:#00707d; border-radius:6px; font-size:12.5px; font-weight:bold; cursor:pointer;">✅ ' + esc(T('저장', 'Save')) + '</button>' +
 '</div></div>';
        wrap.style.display = 'flex';
        if (window._makeDraggable) window._makeDraggable('daily-roster-box', 'daily-roster-drag');
        if (window.bringModalToFront) window.bringModalToFront('daily-roster-modal');
        if (window.dailyBriefLoadConfig) window.dailyBriefLoadConfig();   // ☀️ 브리핑 설정 칸 채우기(백엔드에서)
        if (window.dailyNotifyStatusLoad) window.dailyNotifyStatusLoad();  // 📋 알림 채널 상태판
    }

    window._dailyRosterSet = function (i, k, v) {
        var m = window._dailyRosterDraft[i]; if (!m) return;
        m[k] = (k === 'aliases') ? String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean) : v;
    };
    window._dailyRosterNotifier = function (i) {
        window._dailyRosterDraft.forEach(function (m, j) { m.notifier = (i === j); });
    };
    window._dailyRosterAdd = function () {
        window._dailyRosterDraft.push({ key: '', name: '', aliases: [], team: '', tgChatId: '', active: true });
        renderRoster();
    };
    window._dailyRosterDrop = function (i) { window._dailyRosterDraft.splice(i, 1); renderRoster(); };

    window.dailySaveRoster = async function () {
        var list = (window._dailyRosterDraft || [])
            .filter(function (m) { return String(m.key || '').trim(); })
            .map(function (m) { var c = Object.assign({}, m); delete c.fromAddr; delete c.tgFromAddr; return c; });
        if (!list.length) { toast(T('계정id가 있는 사람이 한 명도 없습니다.', 'No one has a key.'), 'warning'); return; }
        if (list.filter(function (m) { return m.notifier; }).length > 1) {
            toast(T('📣 담당은 한 명만 고를 수 있습니다.', 'Only one 📣 notifier allowed.'), 'warning'); return;
        }
        try {
            var cur = await window.nasAppFile.get(window.DAILY_PATHS.roster, { json: true });
            // ⚠️ 빈 명단으로 덮어쓰기 금지 + rev 충돌 거부(이 파일만 여럿이 쓸 수 있다)
            if (cur && (cur.members || []).length && !list.length) throw new Error(T('빈 명단으로 덮을 수 없습니다.', 'Refusing to overwrite with an empty roster.'));
            if (cur && _rosterRev != null && (cur.rev || 0) !== _rosterRev) {
                _roster = cur.members || []; _rosterRev = cur.rev || 0;
                window._dailyRosterDraft = JSON.parse(JSON.stringify(_roster));
                renderRoster();
                throw new Error(T('다른 사람이 먼저 저장했습니다 — 최신본을 불러왔습니다. 다시 확인해주세요.',
                                  'Someone saved first — reloaded the latest. Please re-check.'));
            }
            var doc = { members: list, rev: ((cur && cur.rev) || 0) + 1, savedAt: new Date().toISOString(), by: myKey() };
            await window.nasAppFile.put(window.DAILY_PATHS.roster, doc);
            _roster = list; _rosterRev = doc.rev;
            document.getElementById('daily-roster-modal').style.display = 'none';
            toast('✅ ' + T('명단을 저장했습니다.', 'Roster saved.'), 'success');
            window.dailyRenderTab();
        } catch (e) {
            toast('⚠️ ' + e.message, 'warning', 8000);
        }
    };

    // 📅 [2026-12-04 사용자 "칸을 누르면 왜 보기가 바뀌나, 필터만 걸리면 되지"] 작성 현황 칸 = 월 보기 그대로,
    //    아래 표를 그 사람·그 날로 거른다. 같은 칸을 다시 누르면 해제. 기준 날짜도 그 날이 된다(하루 보기·내 보고 쓰기가 그 날).
    window._dailyGridPick = async function (key, d) {
        var F = window._dailyFilter || (window._dailyFilter = { who: '', proj: '', cat: '', q: '' });
        if (F.who === key && F.day === d) { F.who = ''; F.day = ''; }
        else { F.who = key; F.day = d; window._dailyTabDate = d; }
        var g = document.getElementById('daily-month-grid'), left = g ? g.scrollLeft : 0;
        window._dailySearchRerender = true;   // 방금 읽은 것으로 다시 그린다(NAS 안 읽음)
        await window.dailyRenderTab();
        g = document.getElementById('daily-month-grid');
        if (g) g.scrollLeft = left;
    };
    /** 👤 [2026-12-14 사용자 요청] 월 보기에서 **이름**을 누르면 그 사람의 그 달 업무 전부(다시 누르면 해제) */
    window._dailyGridName = async function (key) {
        var F = window._dailyFilter || (window._dailyFilter = { who: '', proj: '', cat: '', q: '' });
        F.who = (F.who === key && !F.day) ? '' : key;
        F.day = ''; F.whoAuto = false;
        var g = document.getElementById('daily-month-grid'), left = g ? g.scrollLeft : 0;
        window._dailySearchRerender = true;
        await window.dailyRenderTab();
        g = document.getElementById('daily-month-grid');
        if (g) g.scrollLeft = left;
    };
    /** 👤 [2026-12-14 사용자 요청] 노트를 열 때 담당자 거르기의 기본값 = 상황판의 사람(보통 나). 명단에 없으면 그릴 때 전체로 푼다 */
    window.dailyDefaultWho = function (key) {
        var F = window._dailyFilter || (window._dailyFilter = { who: '', proj: '', cat: '', q: '' });
        F.who = String(key || ''); F.day = ''; F.whoAuto = !!F.who;
    };
    window._dailyClearDay = function () {
        if (window._dailyFilter) window._dailyFilter.day = '';
        window._dailySearchRerender = true;
        window.dailyRenderTab();
    };


    // ══════════════════════════════════════════════════════════════════════
    // 7-F. 탭이 스스로 그려지게 + 자동 갱신
    // ══════════════════════════════════════════════════════════════════════

    // 🐞 [2026-11-05 신고] "처음엔 목록이 안 보이고 다른 페이지 갔다 오면 보인다."
    //    범인은 **로딩 순서**다 — 마지막 탭을 되살리는 js/23 의 IIFE 가 js/59 **보다 먼저**
    //    돌아서, 그 순간 `window.dailyOnTabShown` 이 아직 없었다(그래서 조용히 건너뛴다).
    //    파일 순서를 바꾸는 대신 **이 파일이 자기 탭이 이미 켜져 있는지 스스로 본다.**
    // ⚠️ 바로 그리면 NAS 로그인이 아직이라 "못 읽었다"가 뜬다 — 사람은 그걸 고장으로 읽는다.
    //    계정이 잡힐 때까지 짧게 몇 번만 기다린다(상한 있음).
    (function bootRenderIfActive() {
        var BOOT_TRIES = 4, BOOT_WAIT = 2000;
        async function go(n) {
            var panel = document.getElementById('tab-daily');
            if (!panel || !panel.classList.contains('active')) return;
            if (!storageReady()) return;
            var ok = false;
            try { ok = !!(await window.dailyEnsureIdentity()); } catch (e) { ok = false; }
            if (!ok && n < BOOT_TRIES) { setTimeout(function () { go(n + 1); }, BOOT_WAIT); return; }
            window.dailyOnTabShown();
        }
        function start() { setTimeout(function () { go(0); }, 900); }
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
        else start();
    })();

    // 🔄 자동 갱신 — 텔레그램으로 들어온 보고·나간 알림이 **탭을 다시 열지 않아도** 보이게.
    //    ⚠️ 통째로 다시 그리지 않는다: 그 달 폴더 **목록 1콜**로 서명을 만들어 **달라졌을 때만** 그린다
    //       (사람이 글을 쓰고 있는데 화면이 깜빡이면 그게 더 나쁘다).
    //    ⚠️ 탭이 안 보이면 **네트워크도 안 쓴다** — 배경 탭이 1분마다 NAS 를 두드릴 이유가 없다.
    //    주기는 백엔드 수신 틱과 같은 60초(`DAILY_POLL_MS`, 데이터).
    var DAILY_POLL_MS = 60000;
    var _pollTimer = null, _pollSig = null, _pollBusy = false, _pollSigDate = '';

    async function pollTick() {
        if (_pollBusy) return;
        var panel = document.getElementById('tab-daily');
        if (!panel || !panel.classList.contains('active')) return;
        if (!storageReady()) return;
        // [2026-12-04] 월 보기가 기본이 됐고 업무 표를 보여주므로 월 보기도 갱신한다(그 달 파일 목록 1콜은 같다)
        var month = window._dailyView === 'month';
        var date = window._dailyTabDate || ymd();
        var sigKey = month ? 'M:' + date.slice(0, 7) : date;
        _pollBusy = true;
        try {
            var items = await window.nasAppFile.list(window.DAILY_PATHS.month(date));
            var sig = (items || []).filter(function (it) {
                var p = window.DAILY_PATHS.parse(it && it.name);
                return p && (month || p.ymd === date);
            }).map(function (it) {
                return it.name + ':' + (it.size || '') + ':' + (it.mtime || '');
            }).sort().join('|');
            // ⚠️ [2026-11-21] 날짜를 옮긴 뒤(◀▶·달력 클릭) 첫 바퀴는 다른 날 파일 목록이라 서명이 반드시 다르다 —
            //    그걸 "갱신" 으로 보고 통째로 다시 그리며 토스트를 띄웠다(사람이 바꾼 걸 남이 바꾼 것처럼). 기준만 다시 잡는다.
            if (_pollSig === null || _pollSigDate !== sigKey) { _pollSig = sig; _pollSigDate = sigKey; return; }    // 첫 바퀴·날짜(달) 바뀜은 기준만 잡는다
            if (sig === _pollSig) return;
            _pollSig = sig;
            // 다시 그려도 보던 자리(아래 업무 표·작성 현황 옆 스크롤)는 그대로
            var tb = document.getElementById('daily-day-tbl'), gr = document.getElementById('daily-month-grid');
            var top = tb ? tb.scrollTop : 0, left = gr ? gr.scrollLeft : 0;
            await window.dailyRenderTab();
            tb = document.getElementById('daily-day-tbl'); gr = document.getElementById('daily-month-grid');
            if (tb) tb.scrollTop = top;
            if (gr) gr.scrollLeft = left;
            toast('🔄 ' + T('일일 노트가 갱신되었습니다.', 'Daily notes updated.'), 'info', 3500);
        } catch (e) {
            // 조용히 접는다 — 자동 갱신이 안 됐다고 화면을 어지럽히지 않는다(다음 바퀴에 또 본다).
            console.warn('[일일보고] 자동 갱신 건너뜀:', e.message);
        } finally {
            _pollBusy = false;
        }
    }

    /** 하네스·사람이 **60초를 기다리지 않고** 한 바퀴 돌려 보려고 드러낸다. */
    window._dailyPollTick = pollTick;

    /** 다음 바퀴에 무조건 다시 그리게 한다(저장·알림 확인 직후처럼 내가 바꾼 걸 알 때). */
    window._dailyPollReset = function () { _pollSig = null; };

    (function startPoll() {
        if (_pollTimer) return;
        _pollTimer = setInterval(pollTick, DAILY_POLL_MS);
    })();

    window.dailyOnTabShown = function () {
        if (!window._dailyTabDate) window._dailyTabDate = ymd();
        _pollSig = null;                 // 지금 그리니 다음 바퀴는 이 상태를 기준으로
        window.dailyRenderTab();
    };

    /** 알림·수신 담당 PC 에서 1회 확인(사람이 누를 때). 백엔드가 구버전이면 404 로 구분된다.
     *  ⚠️ 돌린 **결과를 화면에도 반영**한다 — 전엔 토스트만 띄우고 표는 그대로여서,
     *     방금 들어온 보고를 보려면 탭을 다시 열어야 했다. */
    // ☀️ [2026-11-08] 아침 브리핑 설정 읽기/저장/미리보기 — 판단·발송은 백엔드(`_daily_brief_tick`).
    window.dailyBriefLoadConfig = async function () {
        var on = document.getElementById('daily-brief-on'), at = document.getElementById('daily-brief-at');
        if (!on || !at) return;
        try {
            var r = await fetch('http://127.0.0.1:5000/daily/config?_cb=' + Date.now(), { cache: 'no-store' });
            if (r.status === 404) { on.disabled = at.disabled = true; var n0 = document.getElementById('daily-brief-note'); if (n0) n0.textContent = T('백엔드가 구버전입니다 — kortek_backend 를 재시작하면 이 설정이 생깁니다.', 'Backend is outdated — restart kortek_backend.'); return; }
            var j = await r.json();
            on.checked = ('briefEnabled' in j) ? !!j.briefEnabled : true;
            at.value = j.briefAt || '08:30';
            if (!j.isNotifier) {
                var n1 = document.getElementById('daily-brief-note');
                if (n1) n1.textContent += ' ' + T('(이 PC 는 📣 담당이 아니라 설정만 저장됩니다 — 보내는 건 담당 PC)', '(This PC is not the 📣 notifier — settings only.)');
            }
        } catch (e) {
            on.disabled = at.disabled = true;
        }
    };
    window._dailyBriefSave = async function () {
        var on = document.getElementById('daily-brief-on'), at = document.getElementById('daily-brief-at');
        if (!on || !at) return;
        try {
            var r = await fetch('http://127.0.0.1:5000/daily/config',
                { method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ briefEnabled: !!on.checked, briefAt: at.value || '08:30' }) });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            toast('☀️ ' + T('브리핑 설정을 저장했습니다 — ' + (on.checked ? (at.value || '08:30') + ' 에 보냅니다' : '꺼짐'),
                            'Brief settings saved'), 'info', 5000);
        } catch (e) {
            toast(T('저장하지 못했습니다 — 백엔드가 떠 있는지(재시작된 버전인지) 확인해주세요.', 'Could not save — is the backend running (and restarted)?'), 'warning', 8000);
        }
    };
    window.dailyBriefPreview = async function () {
        var key = await window.dailyEnsureIdentity();
        if (!key) { toast(T('내 계정을 알 수 없습니다 — NAS 로그인 후 새로고침', 'Unknown account — log in to NAS and reload'), 'warning', 7000); return; }
        try {
            var r = await fetch('http://127.0.0.1:5000/daily/tick',
                { method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ inbound: false, notify: false, brief: true, force: true, briefOnly: key }) });
            if (r.status === 404) { toast(T('백엔드가 구버전입니다 — kortek_backend 를 재시작해주세요.', 'Backend is outdated — restart kortek_backend.'), 'warning', 9000); return; }
            var j = await r.json(), b = j.brief || {};
            // ⚠️ [2026-11-21] 라우트 자체가 실패(HTTP 500·ok:false)해도 "보낼 내용이 없다" 로 읽혔다 — 먼저 가른다.
            if (!r.ok || !j || j.ok === false || !j.brief) { toast('⚠️ ' + T('백엔드가 브리핑을 돌리지 못했습니다', 'Backend could not run the brief') + ' (HTTP ' + r.status + (j && j.message ? ' · ' + j.message : '') + ')', 'warning', 9000); return; }
            if (b.ok === false) { toast('⚠️ ' + (b.message || T('실패', 'failed')), 'warning', 9000); return; }
            if ((b.sent || []).length) toast('📱 ' + T('내 텔레그램으로 브리핑을 보냈습니다', 'Brief sent to my Telegram') + (b.projectsFailed ? ' (' + T('읽지 못한 프로젝트 ', 'unreadable projects: ') + b.projectsFailed + ')' : ''), 'info', 8000);
            else toast(T('보낼 내용이 없거나(지연·마감 없음 + 어제 노트 있음) 명단에 내 텔레그램 ID 가 없습니다.', 'Nothing to send, or my Telegram ID is missing from the roster.') + (b.skipped ? ' [' + b.skipped + ']' : ''), 'info', 9000);
        } catch (e) {
            toast(T('백엔드에 연결하지 못했습니다.', 'Could not reach the backend.'), 'warning', 8000);
        }
    };


    // ══ 🔔 알림 확인 창 (2026-11-30 사용자 요청 "알림 확인 버튼도 모달 열고 닫기") ══════════════
    //    전엔 버튼이 창 없이 **누르는 즉시** 백엔드 알림 점검(`/daily/tick` force)을 돌렸다 — 📣 담당 PC 면
    //    미작성 알림이 실제로 나간다. 이제 버튼은 이 창을 **열고/닫기만** 하고, 돌리는 건 창 안 [▶ 지금 한 번 돌리기].
    //    상태판은 명단 창의 것과 **같은 함수**(dailyNotifyStatusLoad)가 두 곳에 같이 그린다(두 벌 금지).
    window.dailyToggleNotify = function () {
        var m = document.getElementById('daily-notify-modal');
        if (m && getComputedStyle(m).display !== 'none') { if (window._modalRaiseIfCovered('daily-notify-box', m.id)) return; m.style.display = 'none'; return; }
        renderNotify();
    };
    window.dailyCloseNotify = function () {
        var m = document.getElementById('daily-notify-modal');
        if (m) m.style.display = 'none';
    };
    function renderNotify() {
        var wrap = document.getElementById('daily-notify-modal');
        if (!wrap) {
            wrap = document.createElement('div');
            wrap.id = 'daily-notify-modal';
            wrap.style.cssText = 'display:flex; position:fixed; inset:0; z-index:9380; pointer-events:none; background:none;';
            document.body.appendChild(wrap);
            if (window._bindClickToFront) window._bindClickToFront('daily-notify-modal');
        }
        var btn = 'height:28px; padding:0 12px; border:1px solid #a3d9e0; background:#e0f5f7; color:#00707d; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer;';
        wrap.innerHTML =
'<div id="daily-notify-box" onclick="event.stopPropagation()" style="pointer-events:all; position:fixed; top:50%; left:50%; transform:translate(-50%,-50%); width:min(760px,94vw); max-height:88vh; display:flex; flex-direction:column; background:#fff; border-radius:10px; box-shadow:0 8px 32px rgba(0,0,0,.22); overflow:hidden;">' +
  '<div id="daily-notify-drag" style="flex-shrink:0; padding:13px 18px; background:#e7f3ff; border-bottom:1px solid #a5c8f0; color:#1971c2; font-weight:bold; font-size:14px; display:flex; justify-content:space-between; align-items:center; cursor:grab; user-select:none;">' +
    '<span>🔔 ' + esc(T('알림 확인', 'Notification check')) + '</span>' +
    '<button onclick="window.dailyCloseNotify()" style="background:var(--modal-icon-bg); border:1px solid var(--modal-icon-border); border-radius:6px; color:var(--modal-icon-text); width:28px; height:28px; cursor:pointer; font-size:16px; line-height:1;">✕</button>' +
  '</div>' +
  '<div style="flex:1; min-height:0; overflow-y:auto; padding:14px 18px;">' +
    '<div style="font-size:12px; color:#555; line-height:1.6; margin-bottom:10px;">' +
      esc(T('이 PC 백엔드가 보는 알림 채널 상태입니다. [▶ 지금 한 번 돌리기] 는 미작성 알림 발송·텔레그램으로 온 노트 받기를 지금 한 번 실행합니다 — 📣 담당 PC 에서만 실제로 보냅니다.',
            'Notification channels as this PC\'s backend sees them. [▶ Run once now] sends not-written reminders and pulls Telegram reports now — only the 📣 PC actually sends.')) +
    '</div>' +
    '<div style="display:flex; gap:6px; margin-bottom:10px;">' +
      '<button onclick="window.dailyNotifyTest()" style="' + btn + '">▶ ' + esc(T('지금 한 번 돌리기', 'Run once now')) + '</button>' +
      '<button onclick="window.dailyNotifyStatusLoad()" style="' + btn + '">🔄 ' + esc(T('상태 다시 읽기', 'Reload status')) + '</button>' +
    '</div>' +
    '<div id="daily-notify-modal-status" style="font-size:11.5px; color:#777;">⏳ ' + esc(T('읽는 중…', 'Loading…')) + '</div>' +
  '</div>' +
'</div>';
        wrap.style.display = 'flex';      // 닫을 땐 none 이므로 열 때마다 켠다
        if (window._makeDraggable) window._makeDraggable('daily-notify-box', 'daily-notify-drag');
        if (window.bringModalToFront) window.bringModalToFront('daily-notify-modal');
        if (window.dailyNotifyStatusLoad) window.dailyNotifyStatusLoad();
    }

    window.dailyNotifyTest = async function () {
        try {
            var r = await fetch('http://127.0.0.1:5000/daily/tick',
                { method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ force: true }) });
            if (r.status === 404) {
                toast(T('백엔드가 구버전입니다 — kortek_backend 를 재시작해주세요.',
                        'Backend is outdated — please restart kortek_backend.'), 'warning', 9000);
                return;
            }
            var j = await r.json();
            if (!r.ok || !j || j.ok === false) { toast('⚠️ ' + T('백엔드가 알림 확인을 돌리지 못했습니다', 'Backend could not run the check') + ' (HTTP ' + r.status + (j && j.message ? ' · ' + j.message : '') + ')', 'warning', 9000); return; }
            var n = (j.notify && j.notify.sent || []).length, h = (j.inbound && j.inbound.handled) || 0;
            var bad = [j.notify, j.inbound].filter(function (x) { return x && x.ok === false; }).map(function (x) { return x.message || 'ok:false'; });
            var skip = [j.notify, j.inbound].filter(function (x) { return x && x.skipped; }).map(function (x) { return _nsReason(x.skipped); });
            toast((bad.length ? '⚠️ ' : '📔 ') + T('알림 ' + n + '건 발송 · 수신 ' + h + '건 처리' +
                            (bad.length ? ' — ' + bad.join(' / ') : (skip.length ? ' — ' + skip.join(' / ') : '')),
                            'Sent ' + n + ' reminder(s), handled ' + h + ' inbound' + (bad.length ? ' — ' + bad.join(' / ') : '')), bad.length ? 'warning' : 'info', 9000);
            if (window.dailyNotifyStatusLoad) window.dailyNotifyStatusLoad();
            // 방금 들어온 보고가 **지금 표에 보이게** 한다(전엔 탭을 다시 열어야 했다).
            _pollSig = null;
            await window.dailyRenderTab();
        } catch (e) {
            toast(T('백엔드에 연결하지 못했습니다 — kortek_backend 가 떠 있는지 확인해주세요.',
                    'Could not reach the backend.'), 'warning', 8000);
        }
    };


    // ══════════════════════════════════════════════════════════════════════
    // 7-b. 📋 알림 채널 상태판 (2026-11-21) — 백엔드 `GET /notify/status` 를 그려 준다.
    //    ⚠️ 여기서 보내지도 판단하지도 않는다. 백엔드 틱이 돌려준 skip 사유를 **사람 말**로 바꿔 보여 주는 게 전부다.
    //    사유 어휘는 데이터(`DAILY_NOTIFY_REASONS`) — 백엔드가 새 사유를 내려 주면 한 줄 추가.
    // ══════════════════════════════════════════════════════════════════════
    window.DAILY_NOTIFY_REASONS = window.DAILY_NOTIFY_REASONS || {
        'not-notifier': ['이 PC 는 📣 담당이 아님 — 담당 PC 가 보냄', 'this PC is not the 📣 notifier'],
        'disabled':     ['꺼져 있음(설정에서 켤 수 있음)', 'disabled in settings'],
        'before-time':  ['아직 발송 시각 전', 'before send time'],
        'before-due':   ['아직 마감 시각 전', 'before due time'],
        'non-workday':  ['비근무일(주말·공휴일) — 안 보냄', 'non-workday'],
        'no-targets':   ['오늘 보낼 사람 없음(전원 발송됨·휴가·텔레그램 ID 없음)', 'no one to send to today'],
        'first-run':    ['처음 켜져 기준점만 잡음 — 다음 틱부터', 'first run: baseline only'],
        'interval':     ['확인 간격 대기 중', 'waiting for next interval'],
        'quiet':        ['조용한 시간 — 끝나면 모아서 보냄', 'quiet hours'],
    };
    function _nsReason(code) {
        var r = window.DAILY_NOTIFY_REASONS[code];
        return r ? T(r[0], r[1]) : String(code || '');
    }
    function _nsTime(iso) {
        if (!iso) return '—';
        var s = String(iso);
        return s.length >= 16 ? s.slice(5, 16).replace('T', ' ') : s;
    }
    /** 채널 한 줄의 "지금 상태" 글. 백엔드 lastResult/lastError 를 사람 말로. */
    function _nsState(ch, pc) {
        var cfg = ch.config || {}, lr = ch.lastResult, bits = [];
        if (cfg.requiresNotifier && pc && !pc.isNotifier) {
            bits.push('📣 ' + T('담당 PC 아님', 'not the 📣 PC') + ((pc.notifiers || []).length ? ' → ' + pc.notifiers.join(', ') : ' (' + T('📣 담당이 아무도 없음 — 명단에서 한 명 지정', 'nobody is 📣 — pick one in the roster') + ')'));
        }
        if (ch.key === 'mailWatch') {
            if (!cfg.enabled) bits.push(T('꺼짐', 'off'));
            else if (cfg.gwSession === false) bits.push('⚠️ ' + T('그룹웨어 로그인 필요(앱에서 1회)', 'groupware login needed'));
            if (cfg.lastError) bits.push('⚠️ ' + cfg.lastError);
        }
        if (ch.key === 'schedule') {
            bits.push(T('규칙 ' + cfg.rules + '개 · 오늘 ' + cfg.activeToday + '개', cfg.rules + ' rules · ' + cfg.activeToday + ' today'));
            var rc = (cfg.recent || [])[0];
            if (rc && rc.lastResult) {
                var r0 = rc.lastResult;
                if ((r0.errors || []).length) bits.push('⚠️ ' + rc.title + ': ' + r0.errors[0]);
                else if (r0.skipped) bits.push('⚠️ ' + rc.title + ': ' + r0.skipped);
            }
        }
        if (!lr) bits.push(T('아직 한 번도 안 돌았음(백엔드 시작 뒤 1분 안에 돈다)', 'not run yet'));
        else if (lr.ok === false) bits.push('⚠️ ' + (lr.message || lr.error || 'ok:false'));
        else if (lr.skipped) bits.push(_nsReason(lr.skipped));
        else {
            var n = Array.isArray(lr.sent) ? lr.sent.length : (typeof lr.sent === 'number' ? lr.sent : 0);
            if (n > 0) bits.push('✅ ' + T('보냄 ' + n + '건', 'sent ' + n));
            else if (lr.handled != null) bits.push('✅ ' + T('수신 ' + lr.handled + '건 처리', 'handled ' + lr.handled));
            else bits.push('✅ ' + T('확인함 — 보낼 것 없음', 'checked — nothing to send'));
        }
        return bits.join(' · ');
    }
    function _nsConfig(ch, pc) {
        var c = ch.config || {};
        if (ch.key === 'brief') return (c.enabled ? '☀️ ' + c.briefAt : T('꺼짐', 'off')) + ' · ' + T('오늘 ' + (c.firedToday || 0) + '명', (c.firedToday || 0) + ' today');
        if (ch.key === 'dailyRemind') return '⏰ ' + c.dueAt + ' · ' + T('오늘 ' + (c.firedToday || 0) + '명', (c.firedToday || 0) + ' today');
        if (ch.key === 'mailWatch') return (c.enabled ? T(c.intervalMin + '분마다', 'every ' + c.intervalMin + ' min') : T('꺼짐', 'off')) + (c.quietNow ? ' · 🌙' : '');
        if (ch.key === 'tgInbound') return c.primed ? T('수신 중(offset ' + c.offset + ')', 'listening') : T('기준점 전', 'not primed');
        if (ch.key === 'schedule') return T('이 PC 파일(schedule_rules.json)', 'this PC\'s file');
        return '';
    }
    window.dailyNotifyStatusLoad = async function () {
        // 📋 그리는 자리가 둘 — 명단 창 아래 상태판 · 🔔 알림 확인 창(2026-11-30). 열려 있는 곳에 같이 그린다.
        var targets = ['daily-notify-status-body', 'daily-notify-modal-status']
            .map(function (id) { return document.getElementById(id); }).filter(Boolean);
        if (!targets.length) return;
        var body = { set innerHTML(h) { targets.forEach(function (t) { t.innerHTML = h; }); } };
        var j;
        try {
            var r = await fetch('http://127.0.0.1:5000/notify/status?_cb=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
            if (r.status === 404) { body.innerHTML = '⚠️ ' + esc(T('백엔드가 구버전입니다 — kortek_backend 를 재시작하면 상태판이 생깁니다.', 'Backend is outdated — restart kortek_backend.')); return; }
            j = await r.json();
        } catch (e) {
            body.innerHTML = '⚠️ ' + esc(T('로컬 백엔드(kortek_backend.py)에 연결하지 못했습니다 — 이 PC 에선 어떤 알림도 나가지 않습니다.', 'Could not reach the local backend — this PC sends nothing.'));
            return;
        }
        if (!j || j.ok === false) { body.innerHTML = '⚠️ ' + esc((j && j.message) || T('상태를 읽지 못했습니다', 'could not read status')); return; }
        var pc = j.pc || {}, sch = j.scheduler || {};
        var pcLine = [
            (pc.isNotifier ? '📣 ' + T('이 PC 가 담당', 'this PC is 📣') : T('📣 담당: ', '📣: ') + ((pc.notifiers || []).join(', ') || T('없음!', 'none!'))),
            (pc.telegramToken ? '🤖 ' + T('봇 토큰 있음', 'bot token ok') : '⚠️ ' + T('봇 토큰 없음(메일·메신저 서버 설정)', 'no bot token')),
            (pc.nasOk ? '🗄️ NAS ' + T('연결', 'ok') : '⚠️ NAS ' + T('세션 없음', 'no session') + (pc.nasReason ? '(' + pc.nasReason + ')' : '')),
            (pc.rosterCount == null ? '👥 ' + T('명단 못 읽음', 'roster unreadable') : '👥 ' + T('명단 ' + pc.rosterCount + '명 · 텔레그램 ID ' + pc.rosterWithChat + '명', pc.rosterCount + ' people · ' + pc.rosterWithChat + ' with Telegram')),
            (pc.nonworkdayToday === true ? '🛌 ' + T('오늘은 비근무일', 'non-workday today') : ''),
            (sch.lastLoopAt ? '🔁 ' + T('스케줄러 마지막 바퀴 ', 'last loop ') + _nsTime(sch.lastLoopAt) : '⚠️ ' + T('스케줄러 미동작', 'scheduler not running')),
        ].filter(Boolean).map(esc).join(' · ');
        var rows = (j.channels || []).map(function (ch) {
            var st = _nsState(ch, pc), bad = /⚠️/.test(st);
            return '<tr>' +
              '<td style="padding:4px 6px; border:1px solid #e3e6ea; white-space:nowrap;" title="' + esc(ch.desc || '') + '">' + esc(ch.label) + '</td>' +
              '<td style="padding:4px 6px; border:1px solid #e3e6ea; color:' + (bad ? '#b1432f' : '#333') + ';">' + esc(st) + '</td>' +
              '<td style="padding:4px 6px; border:1px solid #e3e6ea; white-space:nowrap; color:#555;">' + esc(_nsTime(ch.lastSentAt)) + '</td>' +
              '<td style="padding:4px 6px; border:1px solid #e3e6ea; white-space:nowrap; color:#555;">' + esc(_nsTime(ch.lastRunAt)) + '</td>' +
              '<td style="padding:4px 6px; border:1px solid #e3e6ea; color:#555;">' + esc(_nsConfig(ch, pc)) + '</td>' +
            '</tr>';
        }).join('');
        body.innerHTML =
            '<div style="margin-bottom:6px; color:#555;">' + pcLine + '</div>' +
            '<table style="border-collapse:collapse; font-size:11.5px; width:100%;"><thead><tr style="background:#f4f6f8;">' +
            [['채널', 'Channel'], ['지금 상태', 'State'], ['마지막 발송', 'Last sent'], ['마지막 확인', 'Last check'], ['설정', 'Config']].map(function (h) {
                return '<th style="padding:4px 6px; border:1px solid #e3e6ea; color:#2c5f8a; text-align:center;">' + esc(T(h[0], h[1])) + '</th>';
            }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table>';
    };

    // ══════════════════════════════════════════════════════════════════════
    // 8. [4단계] AI 사다리 3단 — 주간보고 합류
    // ══════════════════════════════════════════════════════════════════════
    // 주간보고(js/20)는 지금 **간트 일정만** 보고 PPT 초안을 만든다. 그 주에 사람이
    // 실제로 적은 글(일일보고)을 같이 주면 훨씬 정확하다.
    // ⚠️ js/20 의 함수 시그니처를 **바꾸지 않는다** — `_wrFmtTasksForAi` 가 만든 글 뒤에
    //    덧붙이기만 한다(감싸기). 주간보고는 자기 계약을 그대로 유지한다.
    // ⚠️ 네트워크를 타므로 **미리 받아 둔 것만** 쓴다(동기 함수를 async 로 바꾸지 않는다).
    window._dailyWeekCache = { key: '', text: '' };

    /** 그 주(월~금) 일일보고를 한 덩어리 글로. 주간보고 모달을 열기 전에 받아 둔다. */
    window.dailyWeekDigest = async function (baseDate) {
        if (!storageReady()) return '';
        var d = new Date(baseDate || new Date());
        var day = d.getDay(), diff = (day === 0) ? -6 : (1 - day);
        var mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
        var dates = [];
        for (var i = 0; i < 5; i++) {
            var x = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
            dates.push(ymd(x));
        }
        // ⚠️ [2026-12-14] 프로젝트 보고서 초안이다 — 열린 프로젝트의 업무만 싣는다(예전엔 팀원의 **모든 프로젝트** 노트가
        //    AI 초안 재료로 들어가 다른 고객 내용이 섞일 수 있었다)
        var openPj = String(window.currentDriveFileName || '').replace(/\.json$/i, '').replace(/\s+/g, '').toLowerCase();
        var inPj = function (it) { return !openPj || String(it.project || '').replace(/\.json$/i, '').replace(/\s+/g, '').toLowerCase() === openPj; };
        var ck = dates[0] + '~' + dates[4] + '|' + openPj;
        if (window._dailyWeekCache.key === ck) return window._dailyWeekCache.text;
        var out = [];
        try {
            // 월 폴더가 걸칠 수 있다(월말 주) — 두 달 다 본다.
            var months = {}; dates.forEach(function (s) { months[window.DAILY_PATHS.month(s)] = 1; });
            var files = [];
            for (var mk in months) {
                if (!Object.prototype.hasOwnProperty.call(months, mk)) continue;
                var items = await window.nasAppFile.list(mk);
                items.forEach(function (it) {
                    var p = window.DAILY_PATHS.parse(it && it.name);
                    if (p && dates.indexOf(p.ymd) !== -1) files.push(p);
                });
            }
            for (var f = 0; f < files.length; f++) {
                var doc = await window.dailyLoad(files[f].ymd, files[f].key);
                if (!doc) continue;
                var its = (doc.items || []).filter(inPj);
                // 하루 통글(`aiDone`·`issue`)은 프로젝트를 가를 수 없어 프로젝트가 열려 있으면 안 싣는다
                var body = (!openPj && String(doc.aiDone || '').trim()) ||
                    its.map(function (it) { return '• ' + it.name + (it.note ? ' — ' + it.note : '') + (it.issue ? ' (막힘: ' + it.issue + ')' : ''); }).join('\n');
                var iss = openPj ? '' : doc.issue;
                if (!body && !iss) continue;
                out.push('[' + files[f].ymd + ' ' + (doc.name || files[f].key) + ']\n' + body +
                         (iss ? '\n  (이슈) ' + iss : ''));
            }
        } catch (e) {
            console.warn('[일일보고] 주간 묶기 실패:', e.message);
            return '';
        }
        var text = out.join('\n');
        window._dailyWeekCache = { key: ck, text: text };
        return text;
    };

    (function hookWeekly() {
        // 주간보고 PPT 미리보기를 열기 **직전에** 그 주 일일보고를 받아 두고,
        // AI 프롬프트에 들어갈 "이번 주 업무 목록" 뒤에 덧붙인다.
        var origPreview = window._wrShowAiPreviewModal;
        if (typeof origPreview !== 'function') return;     // js/20 이 없으면 아무것도 안 한다
        window._wrShowAiPreviewModal = async function (data, issueRows) {
            try {
                var digest = await window.dailyWeekDigest(window.wrBaseDate || new Date());
                if (digest) {
                    // `_wrFmtTasksForAi` 는 js/20 안의 지역 함수라 못 건드린다 —
                    // 대신 **데이터에 한 줄 더 실어** 그 함수가 그대로 받아 가게 한다.
                    data = Object.assign({}, data, {
                        thisList: (data.thisList || []).concat([{
                            idx: -1, row: {},
                            text: '— 이번 주 일일보고에 적힌 내용 —\n' + digest
                        }])
                    });
                    toast('📔 ' + T('이번 주 일일 노트를 주간 정리 초안에 같이 넣었습니다.',
                                    'Added this week\'s daily reports to the weekly draft.'), 'info', 5000);
                }
            } catch (e) { /* 합류 실패가 주간보고를 막으면 안 된다 */ }
            return origPreview.call(this, data, issueRows);
        };
    })();

    // ── 부팅 1회: 비근무일 목록을 올려 둔다(없으면 백엔드가 알림을 안 보낸다) ──
    setTimeout(function () {
        try { window.dailyPublishNonWorkdays(); } catch (e) { /* 부팅을 막지 않는다 */ }
    }, 8000);

    // ══════════════════════════════════════════════════════════════════════
    // 7-A. [2단계] AI 사다리 2단 — 다듬기. **사람이 누를 때만.**
    // ══════════════════════════════════════════════════════════════════════
    // ⚠️ 모달을 여는 것만으로는 절대 호출하지 않는다 — Phase 9 가 "모달 열 때마다"
    //    AI 를 내보내 하루 한도를 태운 적이 있다(2026-10-21). 버튼 클릭 한 번에 호출
    //    한 번뿐이라 하루 횟수 제한은 없다(2026-11-17 요청으로 해제).
    // ⚠️ 원문 전문을 싣지 않는다 — 이미 요약된 글([핵심내용])을 또 요약하는 건 한도만 먹는다.

    /** 1단 초안 → 보고 문장. 실패·키없음·쿨다운이면 **1단 결과를 그대로 둔다.** */
    window.dailyAiTidy = async function () {
        var btn = document.getElementById('daily-ai-btn');
        var key = window.getActiveAiKey ? window.getActiveAiKey() : null;
        if (!key) {
            toast(T('AI 키가 없습니다 — 간트에서 불러온 내용을 그대로 쓰세요.',
                    'No AI key — use the drafted items as they are.'), 'warning', 6000);
            return;
        }
        if (!(_doc.items || []).length && !_doc.next && !_doc.issue) {
            toast(T('정리할 내용이 없습니다 — 먼저 업무를 담아주세요.', 'Nothing to tidy yet.'), 'info');
            return;
        }
        if (btn) { btn.disabled = true; btn.textContent = '⏳ ' + T('정리 중…', 'Tidying…'); }

        var lines = (_doc.items || []).map(function (it, i) {
            return (i + 1) + '. ' + it.name + (it.project ? ' (' + it.project + ')' : '')
                 + (it.note ? '\n   조치: ' + String(it.note).slice(0, 160) : '');
        }).join('\n') || '(없음)';

        var prompt = '당신은 일일 업무보고 작성 어시스턴트입니다.\n'
            + '아래는 오늘 처리한 업무 목록입니다(메일 분석으로 자동 등록된 것 포함).\n\n'
            + '[오늘 한 일 후보]\n' + lines + '\n\n'
            + '[내일 할 일(사람이 적은 것)]\n' + (_doc.next || '(없음)') + '\n\n'
            + '[이슈(사람이 적은 것)]\n' + (_doc.issue || '(없음)') + '\n\n'
            + '규칙:\n'
            + '- 위 목록에 없는 업무/수치/날짜/사람 이름을 절대 만들지 마세요. 쓸 내용이 없으면 "해당 없음"이라고만 쓰세요.\n'
            + '- 비슷한 업무는 한 줄로 묶고, 보고 가치가 낮은 것은 생략하세요.\n'
            + '- 각 줄은 "• " 로 시작하고 한 줄에 한 문장. 프로젝트명이 있으면 괄호로 끝에 붙이세요.\n'
            + '- 수치·모델코드는 위 목록에 적힌 것만 그대로 인용하세요.\n'
            + '- 응답은 아래 구분자를 그대로 사용해 3개 구역으로만 구성하세요.\n\n'
            + '===오늘한일===\n===내일할일===\n===이슈===\n===끝===';
        if (window._currentLang === 'en') {
            prompt += '\n\n[Output language] Write the content in English. Keep the delimiters exactly as shown.';
        }

        try {
            var res = await window.callAiBackend(key, prompt, { feature: 'daily-report' });
            if (!res || !res.ok) throw (res && res.error) || new Error(T('AI 응답 오류', 'AI error'));
            var text = (window._extractGanttQaAiText ? window._extractGanttQaAiText(res) : '') ||
                       (res.data && res.data.result && res.data.result.candidates &&
                        res.data.result.candidates[0].content.parts[0].text) || '';
            var seg = function (a, b) {
                var m = text.match(new RegExp('===' + a + '===\\s*([\\s\\S]*?)(?====' + b + '===|===끝===)'));
                return m ? m[1].trim() : '';
            };
            var done = seg('오늘한일', '내일할일'), next = seg('내일할일', '이슈'), iss = seg('이슈', '끝');
            if (!done && !next && !iss) throw new Error(T('AI 응답을 알아볼 수 없습니다', 'Could not parse the AI response'));
            // ⚠️ 사람이 고칠 수 있게 **칸에 넣어 줄 뿐** 저장하지 않는다. 저장은 사람이 [저장] 을 누를 때.
            _doc.aiDone = done;
            if (next) _doc.next = next;
            if (iss) _doc.issue = iss;
            saveDraftLocal();
            render();
            toast('🤖 ' + T('AI가 정리했습니다 — 확인하고 고친 뒤 저장하세요.',
                            'AI tidied it — review, edit, then save.'), 'success', 6000);
        } catch (e) {
            // 1단 결과를 그대로 둔다 — 사다리의 아래 단은 항상 살아 있어야 한다.
            toast('⚠️ ' + T('AI 정리 실패 — 불러온 내용 그대로 쓰시면 됩니다. ', 'AI tidy failed — use the drafted items. ')
                  + (e && e.message ? e.message : ''), 'warning', 8000);
            if (window._issueLog) {
                try { window._issueLog({ domain: 'daily-report', kind: 'ai_tidy_failed', result: { errorRaw: String(e && e.message) } }); }
                catch (e2) { /* 기록 실패는 무시 */ }
            }
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = '🤖 ' + T('AI로 정리', 'Tidy with AI'); }
        }
    };

    // ══════════════════════════════════════════════════════════════════════
    // 7-B. [2단계] 이슈 → 업무 행에 반영 → **주간보고에 자동으로 뜬다**
    // ══════════════════════════════════════════════════════════════════════
    // 주간보고(js/20)는 content 의 `[문제점]`/`[대책]` 줄만 읽는다. 그러니 그 줄을 심으면
    // js/20 은 **한 줄도 안 고치고** 일일 이슈가 주간보고 문제점 표에 올라온다.
    /**
     * ↗️ 그 업무의 "막힌 일"을 간트 업무 행의 `[문제점]` 줄로 넣는다(주간보고가 그 줄을 읽는다).
     * [2026-11-05] 칸이 업무마다로 갈리면서 **어느 업무인지 고를 필요가 없어졌다** — 번호로 받는다.
     * ⚠️ 행은 **이름으로 다시 찾는다.** 인덱스는 정렬·추가로 움직이고, 2026-11-04 에 `_rowUid` 가
     *    통째로 바뀌는 것도 봤다.
     * ⚠️ `project` 로 거르지 않는다 — 저장되는 프로젝트 이름은 `.json` 을 뗀 모양이라
     *    `currentDriveFileName` 과 글자가 다르다(그걸로 거르면 **아무도 안 걸린다**).
     *    지금 열린 간트에서 같은 이름의 행을 찾는 것으로 충분하다.
     */
    window.dailyPromoteIssue = function (idx) {
        var it = (_doc && _doc.items || [])[idx];
        if (!it) { toast(T('어느 업무인지 알 수 없습니다.', 'No such task.'), 'info'); return; }
        var txt = String(it.issue || '').trim();
        if (!txt) { toast(T('이 업무의 「막힌 일」이 비어 있습니다.', 'This task has no blocker text.'), 'info'); return; }
        var gd = window.globalData, ci = window.colIdx || {};
        if (!Array.isArray(gd) || gd.length < 2 || ci.content == null || ci.content === -1) {
            toast(T('이 프로젝트를 먼저 열어주세요 — 이슈를 적을 업무 행이 필요합니다.',
                    'Open the project first — the issue needs a task row.'), 'warning', 7000);
            return;
        }
        var target = null, label = String(it.name || '');
        for (var i = 1; i < gd.length; i++) {
            if (gd[i] && rowName(gd[i]) === label) { target = gd[i]; break; }
        }
        if (!target) {
            toast(T('지금 열린 간트에서 「' + label + '」 행을 찾지 못했습니다 — 그 프로젝트를 열고 다시 눌러주세요.',
                    'Could not find a row named "' + label + '" in the open Gantt.'), 'warning', 8000);
            return;
        }
        it.promoted = true;
        var cur = String(target[ci.content] || '');
        if (cur.indexOf('[문제점]') !== -1) {
            toast(T('그 업무엔 이미 [문제점]이 적혀 있습니다 — 간트에서 직접 고쳐주세요.',
                    'That task already has an issue line — edit it in the Gantt.'), 'warning', 8000);
            return;
        }
        target[ci.content] = (cur ? cur.replace(/\s*$/, '') + '\n' : '') + '[문제점]' + txt.replace(/\n/g, ' ');
        if (window.changeLogs) {
            window.changeLogs.push({ time: new Date().toLocaleString('ko-KR'),
                userName: window.currentUserName || '', rowName: label, colName: '업무 상세내용',
                oldVal: '(없음)', newVal: '[문제점] 일일보고에서 반영' });
        }
        if (window.recalculateSchedules) window.recalculateSchedules();
        if (window.renderTable) window.renderTable();
        saveDraftLocal();
        toast('✅ ' + T('이슈를 「' + label + '」에 반영했습니다 — 주간 정리 문제점 표에 올라옵니다. 프로젝트를 저장해주세요.',
                        'Issue attached to "' + label + '" — it will appear in the Weekly Report. Please save the project.'), 'success', 9000);
    };

    // ══════════════════════════════════════════════════════════════════════
    // 7-C. [2단계] 프로젝트를 저장할 때 **오늘 내가 손댄 업무**를 자동 적립
    // ══════════════════════════════════════════════════════════════════════
    // 사람이 이미 하는 동작(저장)에 올라타므로, 프로젝트를 다시 열지 않아도
    // 크로스 프로젝트가 채워진다.
    // ⚠️ 저장을 **기다리게 하지 않고**, 실패를 **저장 실패로 올리지 않는다**(미러 모드 불변식과 같다).
    var _accrueAt = 0;
    var ACCRUE_GAP = 5 * 60 * 1000;      // 자동저장이 3분마다 돈다 — 매번 NAS 에 쓰지 않는다

    // 🗑 [2026-11-24 신고] 자동으로 담긴 업무를 ✕ 로 빼도 **다음 저장 때 되살아났다** — 적립은
    //    "오늘 변경이력"에서 매번 다시 계산하는데, 중복 검사가 지금 보고에 든 것만 봐서 빠진 건
    //    새것으로 보였다. 사람이 뺀 자동 항목은 날짜별로 기억해 다시 담지 않는다(이 PC 의 기억 —
    //    적립이 도는 곳이 그 PC 의 저장이라 같은 곳이다). 직접 담은 건 대상이 아니다.
    var DISMISSED_KEY = 'gantt_daily_dismissed_v1';
    function dismissKey(it) { return String(it.project || '') + '\u0001' + String(it.name || ''); }
    function dismissedOf(date) {
        try {
            var o = JSON.parse(localStorage.getItem(DISMISSED_KEY) || '{}');
            return (o && o[date]) || {};
        } catch (e) { return {}; }
    }
    function dismissAuto(date, it) {
        try {
            var o = JSON.parse(localStorage.getItem(DISMISSED_KEY) || '{}');
            (o[date] = o[date] || {})[dismissKey(it)] = 1;
            Object.keys(o).forEach(function (k) { if (k < date.slice(0, 8) + '01') delete o[k]; });
            localStorage.setItem(DISMISSED_KEY, JSON.stringify(o));
        } catch (e) { /* 저장소가 꽉 찬 건 js/34 가 다룬다 */ }
    }

    // 📔 [2026-12-11 사용자 요청 "확인된 정보를 일일 보고로 등록할까요? — 제안 칩"] AI 문답 쓰기 도구(daily_add_item, js/41)가 사람이 확인한 뒤에만 부른다.
    //    오늘 내 보고에 업무를 더한다 — 같은 이름이 이미 있으면 빈 칸만 채운다(사람이 쓴 글은 안 덮는다). 저장은 dailySave(빈 덮어쓰기·rev 가드 그대로)
    window.dailyAddItems = async function (list) {
        if (!storageReady()) throw new Error(T('저장소가 아직 준비되지 않았습니다', 'Storage not ready'));
        if (window.dailyEnsureIdentity) await window.dailyEnsureIdentity();
        var date = ymd();
        await window.dailyLoadRoster();
        var doc = await window.dailyLoad(date) || emptyDoc(date);
        doc.items = doc.items || [];
        var added = 0, filled = 0;
        (list || []).forEach(function (t) {
            if (!t || !t.name) return;
            var it = doc.items.find(function (x) { return x.name === t.name; });
            if (!it) { doc.items.push({ name: t.name, project: t.project || '', cat: t.cat || '', note: t.note || '', next: t.next || '', issue: t.issue || '' }); added++; return; }
            ['note', 'next', 'issue'].forEach(function (k) { if (t[k] && !String(it[k] || '').trim()) { it[k] = t[k]; filled++; } });
            delete it.auto;
        });
        if (!added && !filled) return { added: 0, filled: 0, date: date };
        await window.dailySave(doc);
        if (_doc && _doc.date === date) _doc = doc;
        return { added: added, filled: filled, date: date };
    };
    window.dailyAccrueTouched = async function (force) {
        if (!force && Date.now() - _accrueAt < ACCRUE_GAP) return;
        if (!storageReady()) return;
        _accrueAt = Date.now();
        var date = ymd();
        try {
            await window.dailyLoadRoster();
            var d = window.dailyBuildDraft(date);
            if (!d.touched.length) return;
            var doc = await window.dailyLoad(date) || emptyDoc(date);
            var have = {};
            (doc.items || []).forEach(function (it) { have[it.name] = 1; });
            var added = 0;
            var gone = dismissedOf(date);
            d.touched.forEach(function (t) {
                if (have[t.name]) return;
                if (gone[dismissKey(t)]) return;             // 사람이 뺀 자동 항목은 다시 안 담는다
                doc.items.push({ name: t.name, project: t.project, cat: t.cat || '', note: '', auto: true });
                have[t.name] = 1; added++;
            });
            if (!added) return;
            await window.dailySave(doc);
            if (_doc && _doc.date === date) _doc = doc;
            toast('📔 ' + T('오늘 손댄 업무 ' + added + '건을 일일 노트에 담았습니다.',
                            'Added ' + added + ' task(s) you touched today to your daily report.'), 'info', 5000);
        } catch (e) {
            // 조용히 접는다 — 프로젝트 저장을 방해하지 않는 게 더 중요하다.
            console.warn('[일일보고] 자동 적립 건너뜀:', e.message);
        }
    };

    (function hookSave() {
        var orig = window.saveToGoogleDrive;
        if (typeof orig !== 'function') return;          // 아직 없으면 그냥 안 건다
        window.saveToGoogleDrive = function () {
            var out = orig.apply(this, arguments);
            try {
                Promise.resolve(out).then(function (ok) {
                    if (ok !== false) setTimeout(function () { window.dailyAccrueTouched(); }, 1200);
                }).catch(function () { /* 저장 실패는 저장 쪽 문제다 */ });
            } catch (e) { /* 적립 때문에 저장이 깨지면 안 된다 */ }
            return out;
        };
    })();

    window.dailyRenderTab = async function () {
        var box = document.getElementById('daily-report-page');
        if (!box) return;
        dailyEnsureSearchWidget();
        var date = window._dailyTabDate || ymd();
        var lbl = document.getElementById('daily-day-label');
        var monthView = window._dailyView === 'month';
        box.classList.add('daily-split');   // 📌 하루·월 보기 모두: 위(필터·건수·V 격자) 고정, 아래 표만 스크롤(styles.css)
        // ◀ ▶ 라벨 — 월 보기에선 이전달·다음달(HTML 에 data-i18n 을 달지 않았다: i18n 맵이 HTML 라벨을 덮어쓴다. 언어를 바꾸면 이 탭이 다시 그려져 여기서 맞춘다)
        var pb = document.getElementById('daily-prev-btn'), nb = document.getElementById('daily-next-btn');
        if (pb) pb.textContent = monthView ? '◀ ' + T('이전달', 'Prev Month') : '◀ ' + T('이전날', 'Prev Day');
        if (nb) nb.textContent = monthView ? T('다음달', 'Next Month') + ' ▶' : T('다음날', 'Next Day') + ' ▶';
        if (lbl) {
            lbl.textContent = monthView ? T(date.slice(0, 4) + '년 ' + (+date.slice(5, 7)) + '월', date.slice(0, 7)) : dayLabel(date);
            // 🎨 [2026-11-25] 헤더 날짜 글자색 — 일·공휴일=빨강, 토=파랑, 평일은 원래 색(다른 페이지와 같은 규칙, 색은 styles.css/js/21)
            lbl.classList.remove('date-day-hol', 'date-day-sat');
            var dc = window._dateDayCls ? window._dateDayCls(date) : '';
            if (!monthView && (dc === 'date-day-hol' || dc === 'date-day-sat')) lbl.classList.add(dc);   // 월 보기 'N월' 은 그 날 요일 색을 안 입는다
        }
        // 🗓️ 보기 토글 버튼 라벨은 **js/59 가 맡는다** — 그래서 HTML 에 `data-i18n` 을 달지 않았다.
        //    (i18n 맵은 HTML 라벨을 덮어쓰므로, 맵에 맡기면 '하루 보기'가 다시 '월 보기'로 되돌아간다)
        //    ⚠️ 전엔 아무도 안 고쳐서 **월 보기로 바꿔도 버튼이 계속 '월 보기'** 였다.
        var rb = document.querySelector('[data-i18n="btn-daily-roster"]');
        if (rb) {
            rb.title = T('이 표에 나올 팀원 명단 — 누가 \'미작성\' 으로 보일지, 텔레그램으로 온 노트를 누구 것으로 담을지(chat_id)를 정합니다.',
                         'Team roster for this table — who shows as \'not written\', and whose report an incoming Telegram message belongs to (chat_id).');
        }
        var vb = document.getElementById('daily-view-btn');
        if (vb) {
            vb.textContent = (window._dailyView === 'month')
                ? '📅 ' + T('일일 보기', 'Day')
                : '🗓️ ' + T('팀 월 현황', 'Team month');
        }
        if (!storageReady()) {
            box.innerHTML = '<div style="padding:18px; color:#b1432f; font-size:13px;">' +
                esc(storageWhyBlocked()) + '</div>';
            return;
        }
        // 🔍 찾기로 다시 그리는 거면(같은 날·하루 보기) 방금 읽은 데이터를 그대로 쓴다 — 글자마다 NAS 를 안 읽게
        var cacheKey = monthView ? 'M:' + date.slice(0, 7) : date;
        var useCache = !!(window._dailySearchRerender && _dailyDayCache && _dailyDayCache.date === cacheKey);
        window._dailySearchRerender = false;
        if (!useCache) box.innerHTML = '<div style="padding:18px; color:#888; font-size:12.5px;">⏳ ' + esc(T('불러오는 중…', 'Loading…')) + '</div>';
        // 🪪 "내 보고"를 가리려면 내 계정을 알아야 한다. 부팅 때 못 받았을 수 있다(실측).
        await window.dailyEnsureIdentity();

        // ── 📋 [2026-11-30 사용자 요청 "월 보기 표도 동일하게" → 업무 표로] 월 보기도 하루 보기와 **같은 표**(날짜 열 하나 더).
        //    그 달 보고 파일을 읽는다(`dailyLoadMonthDocs` — 바뀐 파일만). 사람×날짜 작성 현황 격자는 표 위에 **접어서** 남긴다
        //    (누가 어느 날 안 썼는지는 격자가 한눈에 보인다 — 칸을 누르면 아래 표만 그 사람·그 날로 거른다).
        var roster, docs, byM = null;
        if (useCache) { roster = _dailyDayCache.roster; docs = _dailyDayCache.docs; byM = _dailyDayCache.byM || null; }
        else {
            try {
                roster = await window.dailyLoadRoster(true);
                window.dailyRosterSyncIfNotifier();   // 기다리지 않는다 — 화면은 이미 합쳐져 있다
                if (monthView) {
                    byM = await window.dailyLoadMonth(date);
                    docs = await window.dailyLoadMonthDocs(date, byM);
                } else {
                    docs = await window.dailyLoadDay(date);
                }
            } catch (e) {
                box.innerHTML = '<div style="padding:18px; color:#b1432f; font-size:13px;">⚠️ ' + esc(e.message) + '</div>';
                return;
            }
            _dailyDayCache = { date: cacheKey, roster: roster, docs: docs, byM: byM };
        }
        var monthGridBlock = '';
        var pickF = window._dailyFilter || {};
        if (monthView && pickF.day && pickF.day.slice(0, 7) !== date.slice(0, 7)) pickF.day = '';   // 다른 달로 넘어가면 날짜 거르기는 버린다
        var pickDay = monthView ? (pickF.day || '') : '';
        if (monthView) {
            var byKeyM = byM || {};
            var peopleM = (roster && roster.length) ? roster.filter(function (m) { return m && m.active !== false; })
                : Object.keys(byKeyM).map(function (k) { return { key: k, name: k }; });
            var daysM = monthDays(date);
            var gridOpen = window._dailyMonthGridOpen !== false;   // 기본은 펼침(2026-11-30 요청) — 접으면 false
            var gridHead = '<div style="margin:2px 0 6px;"><span onclick="window._dailyMonthGridOpen=(window._dailyMonthGridOpen===false); window._dailySearchRerender=true; window.dailyRenderTab();" ' +
                'style="cursor:pointer; font-size:12.5px; color:var(--ui-accent, #00707d); font-weight:600;" title="' +
                esc(T('누가 어느 날 노트를 썼는지 — 칸을 누르면 아래 표가 그 사람·그 날만 보입니다(다시 누르면 해제)', 'Who wrote on which day — click a cell to filter the table below (click again to clear)')) + '">' +
                (gridOpen ? '▾ ' : '▸ ') + esc(T('작성 현황 (사람 × 날짜)', 'Written status (person × day)')) + '</span></div>';
            var gridTbl = '';
            if (gridOpen) {
                var th = '<th style="padding:5px 7px; border:1px solid #cfe3e5; font-size:11.5px; color:#2c5f8a; white-space:nowrap;">' + esc(T('이름', 'Name')) + '</th>'
                    + daysM.map(function (d) {
                        // 🎨 판정은 공용 `window._dateDayCls`(js/04a) 한 곳 — 결과 이름(hol/sat/wk)만 이 표 클래스(daily-mdate-*)로 옮긴다.
                        var dcls = 'daily-mdate daily-mdate-' + ((window._dateDayCls ? window._dateDayCls(d) : '').replace('date-day-', '') || 'wk');
                        return '<th class="' + dcls + '" style="padding:4px 2px; border:1px solid #cfe3e5; font-size:10.5px; font-weight:bold; text-align:center;">' + (+d.slice(8)) + '</th>';
                    }).join('');
                var trsM = peopleM.map(function (p, pi) {
                    // 🦓 줄 색은 다른 표와 같은 흰색/팔레트 제브라(사람 단위). 작성함·주말 칸만 클래스로 제 색(styles.css·js/21)
                    var whoOn = !pickDay && String(pickF.who || '').toLowerCase() === String(p.key || '').toLowerCase();
                    return '<tr' + ((pi % 2) ? ' class="daily-mrow-b"' : '') + '><td data-daily-name="' + esc(p.key) + '"' + (whoOn ? ' data-picked' : '') + ' onclick="window._dailyGridName(\'' + esc(p.key) + '\')" title="' + esc(T((p.name || p.key) + ' 의 이 달 업무 전부(다시 누르면 해제)', 'All of this month for ' + (p.name || p.key))) + '" style="cursor:pointer; padding:5px 7px; border:1px solid #e3e6ea; font-size:12.5px; font-weight:bold; white-space:nowrap; color:var(--ui-accent, #00707d);' + (whoOn ? ' box-shadow:inset 0 0 0 2px var(--ui-accent, #00707d);' : '') + '">' + esc(p.name || p.key) + '</td>'
                        + daysM.map(function (d) {
                            var off = offDay(d), has = !!(byKeyM[p.key] && byKeyM[p.key][d]);
                            var cls = (!off && has) ? ' class="daily-mcell-has"' : '';
                            var mk = off ? '' : (has ? '✓' : '·');
                            var picked = pickDay === d && String(pickF.who || '') === String(p.key || '');
                            return '<td' + cls + ' data-daily-cell="' + esc(p.key) + '|' + d + '"' + (picked ? ' data-picked' : '') + ' onclick="window._dailyGridPick(\'' + esc(p.key) + '\', \'' + d + '\')" title="' + esc((p.name || p.key) + ' · ' + d) + '" style="cursor:pointer; text-align:center; padding:3px 0; border:1px solid #e3e6ea; font-size:11px; color:' + (has ? '#2f7d3a' : '#b1432f') + ';' + (picked ? ' box-shadow:inset 0 0 0 2px var(--ui-accent, #00707d);' : '') + '">' + mk + '</td>';
                        }).join('') + '</tr>';
                }).join('');
                gridTbl = '<div id="daily-month-grid" style="overflow-x:auto; margin-bottom:10px;"><table class="ui-line-tbl" style="border-collapse:collapse; table-layout:fixed; width:' + (84 + daysM.length * 28) + 'px;"><colgroup><col style="width:84px;">' + daysM.map(function () { return '<col style="width:28px;">'; }).join('') + '</colgroup><thead><tr style="background:#eef6f7;">' + th + '</tr></thead>' +
                    '<tbody>' + (trsM || '<tr><td style="padding:24px 10px; text-align:center; color:#999; font-size:12.5px;">' + esc(T('명단이 없습니다.', 'No roster.')) + '</td></tr>') + '</tbody></table></div>';
            }
            monthGridBlock = gridHead + gridTbl;
        }
        var byKey = {}, docsBy = {};   // 월 보기는 한 사람에게 보고가 여럿 — docsBy 가 전부, byKey 는 하루 보기용
        docs.forEach(function (d) { var k = String(d.key || '').toLowerCase(); byKey[k] = d; (docsBy[k] = docsBy[k] || []).push(d); });
        // 명단이 비어 있으면 **쓴 사람만** 보여준다 — 없는 명단을 "전원 미작성"으로 말하면 안 된다.
        var people = (roster && roster.length)
            ? roster.filter(function (m) { return m && m.active !== false; })
            : docs.map(function (d) { return { key: d.key, name: d.name || d.key, team: d.team || '' }; });
        // ⚠️ 계정id 는 주소록 메일에서 **추정**한 값이다(한 명으로만 확인한 규칙).
        //    틀리면 그 사람 보고가 '미작성'으로 남고 아무도 모른다 — 그래서 **명단에 없는
        //    작성자**를 뒤에 붙여, 보고를 쓴 사람이 화면에서 사라지는 일은 없게 한다.
        var known = {};
        people.forEach(function (m) { known[String(m.key || '').toLowerCase()] = 1; });
        docs.forEach(function (d) {
            var k = String(d.key || '').toLowerCase();
            if (k && !known[k]) {
                known[k] = 1;
                people.push({ key: d.key, name: (d.name || d.key) + ' *', team: d.team || '', _stray: true });
            }
        });

        // 📎 남의 보고 첨부는 **인덱스로만** 여다 — 파일 이름이 onclick 속으로
        //    들어가지 않게 한다(이름엔 따옴표·괄호가 섭일 수 있다).
        window._dailyDayFiles = [];
        window._dailyDayMailRaw = [];
        function dayChipsUnused(d) {
            var fl = (d && d.files) || [];
            if (!fl.length) return '';
            return '<div style="margin-top:5px; display:flex; flex-wrap:wrap; gap:4px;">' + fl.map(function (f) {
                var gi = window._dailyDayFiles.push({ rel: f.rel, name: f.name }) - 1;
                return '<span onclick="window.dailyOpenDayFile(' + gi + ')" title="' + esc(f.name) + '" '
                     + 'style="cursor:pointer; display:inline-block; max-width:160px; overflow:hidden; text-overflow:ellipsis; '
                     + 'white-space:nowrap; padding:1px 7px; border:1px solid #cfe3e5; background:#f2f9fa; color:#2c5f8a; '
                     + 'border-radius:9px; font-size:10.5px;">' + fileIcon(f.name) + ' ' + esc(f.name) + '</span>';
            }).join('') + '</div>';
        }

        var allPeople = people.slice();   // 선택지는 **필터 걸기 전** 목록에서 만든다
        // 🔍 필터 — 사람·프로젝트·구분. 비어 있으면 전부.
        var F = window._dailyFilter || (window._dailyFilter = { who: '', proj: '', cat: '', q: '' });
        if (F.whoAuto && F.who) {   // 기본값은 명단의 열쇠로 맞춘다 — 명단에 없으면(빈 표가 되므로) 전체
            var mine = allPeople.filter(function (p) { return String(p.key || '').toLowerCase() === F.who.toLowerCase(); })[0];
            F.who = mine ? String(mine.key) : '';
        }
        var itemFiltered = !!(F.proj || F.cat || F.q);
        var sToks = dailySearchToks();
        // (기타) 줄도 찾기에 걸리면 보인다 — 업무에 안 붙은 글이라 프로젝트·구분 선택에는 안 걸린다
        var etcHit = function (p, dd) {
            if (!sToks.length || F.proj || F.cat || !dd) return false;
            var t = [p.name || p.key || '', dd.aiDone || '', dd.next || '', dd.issue || ''].join(' \u0001 ');
            return window._searchMatchAll(t, sToks);
        };
        if (F.who) people = people.filter(function (p) { return String(p.key || '') === F.who; });
        if (itemFiltered) {
            people = people.filter(function (p) {
                return (docsBy[String(p.key || '').toLowerCase()] || []).some(function (dd) {
                    return keepItems(dd.items, p.name || p.key).length || etcHit(p, dd);
                });
            });
        }

        // 📋 [2026-11-30 사용자 요청 "하루 보기 표도 동일하게"] 후보·열람·내 보고 쓰기 표와 **같은 엔진(js/79)·같은 칸 모양**.
        //    업무 하나가 한 줄(이름·종류는 줄마다 — 정렬해도 누구 것인지 보이게), 미작성은 사람당 한 줄, 업무에 안 붙은 글은 (기타) 한 줄.
        //    ⚠️ 엔진의 열 필터는 안 쓴다 — 이 페이지 위에 담당자·프로젝트·구분 필터와 🔍 찾기가 이미 있다(두 벌이면 헷갈린다). 정렬만.
        //    ⚠️ 줄에 ondblclick(내 행=쓰기, 남의 행=열람)·이름 칸 클릭(열람)을 그대로 단다.
        var openNameD = projName(), gdNowD = window.globalData || [];
        var erows = [];
        var cleanD = function (v) { return String(v || '').trim(); };
        var pushDoc = function (p, d) {
            var base = { key: String(p.key || ''), who: p.name || p.key || '', date: String((d && d.date) || date) };
            if (!d) { erows.push(Object.assign({ kind: 'none', typeTxt: '', rows: [] }, base)); return; }
            var typ = window.DAILY_DAY_TYPES.filter(function (x) { return x.key === d.dayType; })[0] || {};
            var typeTxt = (window._currentLang === 'en' ? typ.en : typ.ko) || '';
            var items = keepItems(d.items, p.name || p.key);
            items.forEach(function (it) {
                var pj = String((it && it.project) || '').replace(/\.json$/i, '').trim();
                var live = (pj && pj === openNameD) ? liveRowOf(it) : null;
                var dt = live ? null : detailOf(it);   // 다른 프로젝트 업무 — 그 프로젝트 파일의 핵심내용·기간·현황·메일 원문
                erows.push(Object.assign({ kind: 'item', typeTxt: typeTxt, it: it, cat: it.cat || '', project: pj, name: it.name || '',
                    core: cleanD(it.core || (dt && dt.core)), note: cleanD(it.note), next: cleanD(it.next), issue: cleanD(it.issue), files: filesOf(d, it.name),
                    mailRaw: it.mailRaw || (dt && dt.mailRaw) || null,
                    start: (live && live.start) || (dt && dt.start) || it.start || 0, end: (live && live.end) || (dt && dt.end) || it.end || 0,
                    status: live ? live.status : ((dt && dt.status) || String(it.status || '')), rows: live ? [live.idx] : [] }, base));
            });
            var etcTxt = [cleanD(d.aiDone), cleanD(d.next), cleanD(d.issue)].filter(Boolean).join('\n');
            var etcFiles = filesOf(d, '');
            var hasEtc = !(window._dailyFilter && (window._dailyFilter.proj || window._dailyFilter.cat))
                      && !!(etcTxt || etcFiles.length)
                      && (!sToks.length || etcHit(p, d));
            if (hasEtc) erows.push(Object.assign({ kind: 'etc', typeTxt: typeTxt, etcTxt: etcTxt, files: etcFiles, rows: [] }, base));
            if (!items.length && !hasEtc) erows.push(Object.assign({ kind: 'type', typeTxt: typeTxt, rows: [] }, base));   // 일 종류만 적은 날(휴가 등)
        };
        if (monthView) {
            // 월 보기: 날짜 순 → 같은 날은 명단 순. 미작성 줄은 없다(위 작성 현황 격자가 말한다). 필터에 안 걸린 날은 뺀다.
            var ordM = {};
            people.forEach(function (p, i) { ordM[String(p.key || '').toLowerCase()] = i; });
            docs.filter(function (d) { return ordM.hasOwnProperty(String(d.key || '').toLowerCase()) && (!pickDay || String(d.date || '') === pickDay); })
                .sort(function (a, b) {
                    var da = String(a.date || ''), db = String(b.date || '');
                    return da < db ? -1 : da > db ? 1 : ordM[String(a.key || '').toLowerCase()] - ordM[String(b.key || '').toLowerCase()];
                })
                .forEach(function (d) {
                    var p = people[ordM[String(d.key || '').toLowerCase()]];
                    if (itemFiltered && !(keepItems(d.items, p.name || p.key).length || etcHit(p, d))) return;
                    pushDoc(p, d);
                });
        } else {
            people.forEach(function (p) { pushDoc(p, byKey[String(p.key || '').toLowerCase()]); });
        }
        var dash = '<span style="color:#ccc;">-</span>';
        var zbLast = null, zbOn = true;
        var dayCfg = {
            empty: (F.who || F.proj || F.cat || F.q || pickDay)
                ? T('조건에 맞는 업무가 없습니다 — 필터 해제로 전부 볼 수 있습니다.', 'No task matches — use Clear to see all.')
                : (monthView ? T('이 달에 작성된 노트가 없습니다.', 'No notes this month.') : T('이 날짜에 작성된 노트가 없습니다.', 'No notes for this date.')),
            repaint: function () { window._dailySearchRerender = true; window.dailyRenderTab(); },   // 정렬 — 방금 읽은 것으로 다시 그린다(NAS 안 읽음)
            rowAttr: function (r) {
                var mine = r.key.toLowerCase() === String(myKey() || '').toLowerCase();
                return 'ondblclick="window._dailyRowDbl(\'' + esc(r.key) + '\', \'' + esc(r.date) + '\')" style="cursor:pointer;" title="' +
                    esc(mine ? T('더블클릭하면 내 노트 쓰기가 열립니다 · 이름을 누르면 열람', 'Double-click to edit your note · click the name to view')
                             : T('더블클릭하거나 이름을 누르면 이 노트를 열람합니다(읽기 전용)', 'Double-click or click the name to view this note (read-only)')) + '"';
            },
            rowClass: function (r, i) {
                // 🦓 [2026-11-30 "제브라?"] 줄 색은 사람(월 보기는 날짜+사람) 단위로 번갈아 — 예전 하루 보기 표와 같다.
                //    ⚠️ 이 페이지는 칸(td)을 흰색으로 칠해서(styles.css `#daily-report-page tbody > tr > td`) 엔진의 줄 색(ft-zebra-b)이
                //       안 보인다 → 이 페이지 전용 `daily-zebra-b`(styles.css·js/21 두 곳에 이미 있다).
                var gk = monthView ? r.date + '|' + r.key : r.key;
                if (i === 0) { zbLast = null; zbOn = true; }
                if (gk !== zbLast) { zbOn = !zbOn; zbLast = gk; }
                r._zb = zbOn;   // 엑셀도 같은 줄 색
                var cls = zbOn ? 'daily-zebra-b' : '';
                if (r.kind === 'none') return (cls + ' daily-none-row').trim();
                return (cls + (r.rows.some(function (ri) { return gdNowD[ri] && gdNowD[ri]._알림; }) ? ' rp-on' : '')).trim();
            },
            cols: [
                { id: 'pin', label: '', w: '18px', align: 'center', tdCls: function () { return 'rp-cell rp-pad'; },
                  thHtml: function (view) { return window._rr.headHtml([].concat.apply([], view.map(function (r) { return r.rows; }))); },
                  html: function (r) { return r.kind === 'item' ? window._rr.barHtml(r.rows) : ''; } },
                { id: 'who', label: T('이름', 'Name'), w: '74px', nowrap: true, align: 'center', sort: function (r) { return r.who; },
                  html: function (r) {
                      return '<span onclick="event.stopPropagation(); window.dailyOpenView(\'' + esc(r.key) + '\', \'' + esc(r.date) + '\')" style="cursor:pointer; font-weight:bold; text-decoration:underline dotted;">' + esc(r.who) + '</span>';
                  } },
                { id: 'type', label: T('종류', 'Type'), w: '56px', nowrap: true, align: 'center', sort: function (r) { return r.kind === 'none' ? '~' : r.typeTxt; },
                  html: function (r) {
                      return r.kind === 'none' ? '<span class="daily-none-txt" style="font-weight:bold;">' + esc(T('미작성', 'Not written')) + '</span>' : esc(r.typeTxt);
                  } },
                { id: 'cat', label: T('구분', 'Role'), w: '58px', nowrap: true, sort: function (r) { return r.cat || '~'; },
                  html: function (r) { return r.kind === 'item' ? catBadge(r.cat) : ''; } },
                { id: 'proj', label: T('프로젝트', 'Project'), sort: function (r) { return r.project || ''; },
                  html: function (r) {
                      return r.project ? window._rr.projHtml(r.project, r.project === openNameD, T('지금 열린 프로젝트', 'Open project'), '') : '';
                  } },
                { id: 'task', label: T('업무', 'Task'), w: '24%', sort: function (r) { return r.name || ''; }, html: function (r) {
                    if (r.kind === 'etc') return '<span style="color:#888;">' + esc(T('(기타)', '(other)')) + '</span>';
                    if (r.kind !== 'item') return r.kind === 'type' ? dash : '';
                    var it = r.it;
                    // [2026-12-04 사용자 "카드 칩 버튼이랑 격치는 것"] 메일 칩과 카드 칩은 업무명 **아래 한 줄**에 나란히 — 글이나 서로를 덮지 않는다
                    var chips = (r.mailRaw ? '<span onclick="event.stopPropagation(); window.dailyOpenDayMailRaw(' + (window._dailyDayMailRaw.push(r.mailRaw) - 1) + ')" title="' +
                                      esc(T('메일 원문 보기 · 아웃룩으로 열기', 'View mail source · Open in Outlook')) + '" class="mail-chip">📧</span>' : '') +
                        (window.wbCellHtml ? window.wbCellHtml(r.project, it.name) : '') +
                        // ⏰ 손으로 적은 내 업무 — 간트 행이 없어 핀셋을 못 거니 여기서 알람(2026-12-14 사용자 요청)
                        ((window.openTaskReminder && it.manual && String(r.key).toLowerCase() === String(myKey()).toLowerCase())
                            ? '<span class="mail-chip" data-n="' + esc(it.name) + '" data-t="' + esc([r.core, r.note, r.next].filter(Boolean).join('\n')) + '" data-p="' + esc(r.project || '') + '" onclick="event.stopPropagation(); window.openTaskReminder(this.dataset.n, this.dataset.t, this.dataset.p)" title="' + esc(T('알람 걸기(나에게 메일·텔레그램)', 'Set a reminder')) + '">⏰</span>' : '');
                    return '<b style="color:#2c5f8a;">' + esc(it.name) + '</b>' + (chips ? '<div class="task-chips">' + chips + '</div>' : '');
                } },
                { id: 'text', label: T('내용', 'Content'), w: '34%', sort: function (r) { return r.core || r.note || r.etcTxt || ''; }, html: function (r) {
                    // 💬 [2026-12-14 사용자 요청] 두 줄만 보이고 전체는 말풍선 — 한 흐름(span + 줄바꿈)이어야 줄 자르기가 듣는다
                    var clamp = function (parts) {
                        var list = parts.filter(function (x) { return String(x[0] || '').trim(); })
                            .map(function (x) { return [String(x[0]).replace(/\n\s*\n/g, '\n').trim(), x[1]]; });
                        if (!list.length) return dash;
                        return '<div class="daily-clamp" title="' + esc(list.map(function (x) { return x[0]; }).join('\n')) + '">' +
                            list.map(function (x) { return '<span style="color:' + x[1] + ';">' + esc(x[0]) + '</span>'; }).join('\n') + '</div>';
                    };
                    if (r.kind === 'etc') return clamp([[r.etcTxt, '#333']]);
                    if (r.kind !== 'item') return '';
                    return clamp([[r.core, '#222'], [r.note, '#222'], [r.next ? 'To do: ' + r.next : '', '#1971c2'], [r.issue ? '⚠️ ' + r.issue : '', '#b1432f']]);
                } },
                { id: 'when', label: T('기간', 'Period'), w: '78px', nowrap: true, firstDir: -1, sort: function (r) { return r.start || 0; },
                  html: function (r) {
                      if (r.kind !== 'item') return '';
                      if (!r.start) return dash;
                      return (r.end && md(r.start) !== md(r.end)) ? esc(md(r.start)) + '~' + esc(md(r.end)) : esc(md(r.start));
                  } },
                { id: 'stat', label: T('현황', 'Status'), w: '66px', nowrap: true, align: 'center',
                  sort: function (r) { return window._ganttStatusLabel ? window._ganttStatusLabel(r.status) : (r.status || ''); },
                  html: function (r) { return r.kind !== 'item' ? '' : ((r.status && window._ganttStatusChipHtml) ? window._ganttStatusChipHtml(r.status) : dash); } },
                { id: 'files', label: T('첨부', 'Files'), w: '52px', nowrap: true, align: 'center', sort: function (r) { return (r.files || []).length; },
                  html: function (r) { return (r.files && r.files.length) ? fileChips(r.files) : ((r.kind === 'item' || r.kind === 'etc') ? dash : ''); } }
            ]
        };
        if (monthView) {   // 📅 월 보기만 — 이름 다음에 날짜(색은 다른 페이지와 같은 규칙 `_dateDayCls`)
            var WK = window._currentLang === 'en' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['일', '월', '화', '수', '목', '금', '토'];
            dayCfg.cols.splice(2, 0, { id: 'date', label: T('날짜', 'Date'), w: '74px', nowrap: true, align: 'center', sort: function (r) { return r.date; },
                html: function (r) {
                    var dd = String(r.date || ''); if (dd.length < 10) return '';
                    var wd = WK[new Date(+dd.slice(0, 4), +dd.slice(5, 7) - 1, +dd.slice(8, 10)).getDay()];
                    var dc = window._dateDayCls ? window._dateDayCls(dd) : '';
                    return '<span class="' + esc(dc) + '">' + (+dd.slice(5, 7)) + '/' + (+dd.slice(8, 10)) + ' (' + wd + ')</span>';
                } });
        }
        if (window.wbFilterCol) dayCfg.filters = [window.wbFilterCol(function (r) { return r.kind === 'item' ? [[r.project, r.it && r.it.name]] : []; }, 'daily-search-input')];   // 📦 묶음으로 거르기
        var dayBuilt = window._ft.build(monthView ? 'daily-month' : 'daily-day', dayCfg, erows);
        var dayTableHtml = dayBuilt.html;
        // 📊 [2026-11-30 "엑셀 출력도 표와 동일하게"] 엑셀이 **화면 표의 줄 그대로**(정렬·필터·찾기 포함) 쓰도록 남긴다
        window._dailyTableSnap = { key: cacheKey, rows: dayBuilt.view || erows, byM: byM, roster: roster,
                                   filtered: !!(F.who || F.proj || F.cat || F.q || pickDay) };

        var written = people.filter(function (p) { return byKey[String(p.key || '').toLowerCase()]; }).length;
        // 🔍 헤더 🔍 버튼에 보일 개수 — 걸린 업무 수(사람 수가 아니라)
        var _dsc = document.getElementById('daily-search-count');
        if (_dsc) {
            if (!sToks.length) _dsc.textContent = '';
            else {
                var _n = 0;
                people.forEach(function (p) { (docsBy[String(p.key || '').toLowerCase()] || []).forEach(function (dd) { _n += keepItems(dd.items, p.name || p.key).length; }); });
                _dsc.textContent = _n + T('건', '');
            }
        }
        box.innerHTML =
          filterBar(allPeople, docs,   // 📐 [2026-12-14 사용자 "한줄 보기"] 거르기 상자와 작성 수는 한 줄
            (monthView ? esc(T('이 달 노트 ', 'Notes this month ')) + '<b>' + docs.length + '</b>' + esc(T('건 · ', ' · ')) : '') +
            esc(T('작성 ', 'Written ')) + '<b>' + written + '</b> / ' + people.length +
            ((F.who || F.proj || F.cat || F.q || pickDay) ? ' <span style="color:var(--ui-accent, #00707d);">' + esc(T('(필터 적용 중)', '(filtered)')) + '</span>' : '') +
            (roster && roster.length ? '' : ' <span style="color:#b1432f;">' + esc(T('(명단 파일이 없어 쓴 사람만 보입니다)', '(no roster file — showing authors only)')) + '</span>')) +
          monthGridBlock +
          '<div id="daily-day-tbl">' + dayTableHtml + '</div>';
        // 🔎 다른 프로젝트 업무의 상세(핵심내용·기간·현황·메일 원문)를 그 프로젝트 파일에서 — 새로 읽은 게 있으면 방금 읽은 보고로 한 번 다시 그린다
        ensureProjDetails([].concat.apply([], (docs || []).map(function (dd) { return (dd && dd.items) || []; }))).then(function (ch) {
            if (ch && _dailyDayCache && _dailyDayCache.date === cacheKey && document.getElementById('daily-day-tbl')) {
                window._dailySearchRerender = true; window.dailyRenderTab();
            }
        });
        // 🔍 걸린 칸 강조 — 첨부 칸(마지막)은 파일 이름 칩이라 뺀다
        if (sToks.length) {
            Array.prototype.forEach.call(box.querySelectorAll('tbody tr'), function (tr) {
                Array.prototype.forEach.call(tr.cells, function (tdEl) {
                    if (tdEl.querySelector('span[onclick*="dailyOpenDayFile"]')) return;
                    if (tdEl.textContent && window._searchMatchAny(tdEl.textContent, sToks)) tdEl.classList.add('search-hit');
                });
            });
        }
    };
})();
