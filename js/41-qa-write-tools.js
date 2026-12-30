/* ✍️ [2026-10-19 신규] AI 문답 — 쓰기 도구 (사람 확인 1회 → 자동 실행)
 *
 * 왜 읽기와 **다른 파일/다른 경로**인가
 * ─────────────────────────────────────
 * `js/40-qa-tool-router.js`의 자율 루프는 **읽기만** 실행한다. 쓰기를 같은 루프에 넣으면
 * AI가 잘못 고른 순간 되돌릴 수 없는 일이 벌어진다(예약이 동료에게 보이고, 메일이 나가고,
 * 결재가 상신된다). 그래서 쓰기는 경로를 분리한다:
 *
 *   AI/코드가 **초안**을 만든다  →  확인 카드로 값을 그대로 보여준다  →  사람이 1회 누른다
 *                               →  그 다음은 **끝까지 자동**(임의 정지 없음)
 *
 * 이 순서는 앱의 기존 원칙과 같다 — 구매오더·자재 보관함이 "확인 1회 후 자동"이고,
 * 전자결재는 "임시저장까지만, 상신은 사람"이다(CLAUDE.md).
 *
 * 🔒 구조적 가드
 *  1. `_qaRunTool`(읽기 루프)은 `mode:'write'`를 **영구 거부**한다. 이 파일의 실행기는
 *     `_qaPendingWrite`에 들어 있는 **nonce**를 받아야만 돈다 — 루프가 위조할 수 없다.
 *  2. 초안은 **검증된 인자**만 담는다(읽기와 같은 `_qaValidateToolArgs`).
 *  3. `danger:'high'` 도구는 확인 문구에 사용자가 직접 입력해야 하는 말을 요구한다.
 *  4. 실행 결과·실패를 전부 기록한다(`_qaLogToolCall`).
 */
(function () {
    'use strict';

    var BACKEND = 'http://127.0.0.1:5000';

    // ── 쓰기 도구 레지스트리 (데이터) ────────────────────────────────
    // ⚠️ `verified` 필드가 핵심이다:
    //    'live'    = 실제 호출로 동작 확인됨 → 사용 가능
    //    'pending' = 경로는 알지만 **요청 본문(payload) 미확정** → 실행 차단, 안내만
    //    번들 스캔은 method+경로까지만 준다. payload 필드 이름은 압축 코드가 변수로
    //    조립해서 안 나온다 — 한 번 실제로 관찰해 확정해야 'live'로 올린다.
    //    (추측으로 보내면 안 된다: 읽기에서도 추측 경로 12개가 전부 404였다.)
    window.QA_WRITE_TOOLS = window.QA_WRITE_TOOLS || [
        {
            id: 'gw_approval_tempsave', mode: 'write', verified: 'live', danger: 'low',
            title: '전자결재 기안 임시저장',
            desc: '결재 양식에 값을 채워 **임시저장**한다. 상신(결재요청)은 하지 않는다 — 사람이 내용을 보고 직접 누른다.',
            exec: 'approvalDraft',          // 전용 실행기(기존 /gw/approval/draft 흐름 재사용)
            undoNote: '임시저장함에서 삭제하면 된다(상신 전이라 아무에게도 안 보인다).'
        },
        {
            id: 'gw_approval_compose', mode: 'write', verified: 'live', danger: 'low',
            title: '기안 작성 (기존 기안 틀 + 지금 프로젝트 값)',
            desc: '기존 기안을 **틀로만** 쓰고, 값은 **지금 열린 프로젝트**(프로젝트코드·고객사·Customer SPEC 등)에서 채워 새 기안을 만든다. '
                + '"RD3-2610-050 참고해서 이번 프로젝트로 기안 써줘" 같은 요청이 이것이다. '
                + '원본 값을 **그대로** 복사하는 것은 gw_approval_copy 이고, 이 도구는 **지금 프로젝트에 맞게 바꿔** 채운다. '
                + '칸마다 값이 어디서 왔는지 보여주는 확인 화면이 뜨고, 사람이 승인해야 임시저장된다. 상신은 하지 않는다. '
                + '⚠️ (2026-10-28) 검색 결과에 docNum 없이 id:12345 만 보였다면 그 숫자를 docNum 에 넣지 말 것 — '
                + '그 문서는 아직 문서번호가 없다(임시저장/진행중). 그 숫자는 docId 에 넣어라.',
            exec: 'approvalCompose',
            params: [
                { name: 'docNum', type: 'text', max: 30, desc: '틀로 쓸 기존 문서번호 (예: RD3-2610-050). 검색 결과에 docNum이 비어 있으면 여기 쓰지 말 것' },
                { name: 'docId', type: 'text', max: 20, desc: '문서 id — docNum이 없을 때 쓴다(검색 결과의 id:숫자 값을 그대로)' }
            ],
            undoNote: '임시저장함에서 삭제하면 된다(상신 전이라 아무에게도 안 보인다).'
        },
        {
            id: 'gw_approval_copy', mode: 'write', verified: 'live', danger: 'low',
            title: '기안 복사 (같은 내용으로 새 기안)',
            desc: '문서번호를 주면 그 문서를 읽어 **같은 양식의 새 기안에 똑같이 채워 임시저장**한다. '
                + '상신은 하지 않는다 — 사람이 열어서 필요한 곳만 고치고 직접 올린다. '
                + '⚠️ 첨부파일은 가져오지 않는다(몇 건이었는지만 알려준다). '
                + '결재선은 새 기안의 기본값을 쓰고, 원본 결재선을 같이 보여주니 다르면 사람이 고친다. '
                + 'subject/fields 를 같이 주면 그 값이 원본을 덮는다. '
                + '⚠️ (2026-10-28) 검색 결과에 docNum 없이 id:12345 만 보였다면 그 숫자를 docNum 에 넣지 말 것 — '
                + '그 문서는 아직 문서번호가 없다(임시저장/진행중). 그 숫자는 docId 에 넣어라.',
            method: 'POST', path: '/gw/approval/copy',
            params: [
                { name: 'docNum', type: 'text', max: 30, desc: '복사할 원본 문서번호 (예: RD3-2610-050). 검색 결과에 docNum이 비어 있으면 여기 쓰지 말 것' },
                { name: 'docId', type: 'text', max: 20, desc: '문서 id — docNum이 없을 때 쓴다(검색 결과의 id:숫자 값을 그대로)' },
                { name: 'subject', type: 'text', max: 200, desc: '새 기안 제목 — 비우면 원본 제목 그대로' }
            ],
            undoNote: '임시저장함에서 삭제하면 된다(상신 전이라 아무에게도 안 보인다).'
        },
        {
            id: 'gw_asset_reserve', mode: 'write', verified: 'live', danger: 'medium',
            title: '회의실·차량 예약',
            desc: '자원을 지정 시간에 예약한다. **반드시 먼저 `gw_asset_free`(그 시간에 빈 방, 코드가 계산)로 확인한 뒤** '
                + '거기 나온 assetId·itemId 로 초안을 내라(예약 현황 목록은 이미 찬 방이라 빈 방으로 읽지 말 것). 참석자를 모르면 되물어라.',
            method: 'POST', path: '/gw/asset/reserve',
            params: [
                { name: 'assetId', type: 'int', min: 1, max: 99999, req: true, desc: '자원 id (gw_asset_list로 확인)' },
                { name: 'itemId', type: 'int', min: 1, max: 99999, req: true, desc: '세부 항목 id — 회의실 각 방/차량 각 대 (gw_asset_items로 확인)' },
                { name: 'date', type: 'date', req: true, desc: '날짜 YYYY-MM-DD' },
                { name: 'start', type: 'time', req: true, desc: '시작 HH:MM' },
                { name: 'end', type: 'time', req: true, desc: '종료 HH:MM' },
                { name: 'purpose', type: 'text', max: 80, req: true, desc: '목적(Purpose)' },
                // ⚠️ 비우면 그룹웨어 화면이 **조용히** 막는다(오류도 요청도 없음) — 실측 확인
                { name: 'attendee', type: 'text', max: 80, req: true, desc: '참석자(Attendee) — 필수. 모르면 지어내지 말고 사용자에게 물어라' }
            ],
            undoNote: '`gw_asset_cancel`로 바로 취소할 수 있다(그 전까지는 동료에게 보인다).'
        },
        {
            id: 'gw_asset_cancel', mode: 'write', verified: 'live', danger: 'low',
            title: '예약 취소',
            desc: '내가 만든 예약을 취소한다. 예약 id는 `gw_asset_reservations` 결과의 id.',
            method: 'POST', path: '/gw/asset/cancel',
            params: [
                { name: 'id', type: 'int', min: 1, max: 99999999, req: true, desc: '취소할 예약 id' }
            ],
            undoNote: '취소하면 되돌릴 수 없다(다시 예약해야 한다).'
        },
        {
            id: 'gw_calendar_add', mode: 'write', verified: 'live', danger: 'medium',
            title: '그룹웨어 일정 등록',
            desc: '사내 캘린더에 일정을 추가한다. start를 생략하면 종일 일정이 된다. '
                + '참석자는 나 자신만 들어간다(다른 사람 추가는 아직 지원 안 함 — 필요하면 등록 후 그룹웨어에서 직접 추가). '
                + 'calendarId를 모르면 생략 — 내 기본 캘린더로 들어간다.',
            method: 'POST', path: '/gw/calendar/event',
            params: [
                { name: 'title', type: 'text', max: 80, req: true, desc: '일정 제목' },
                { name: 'date', type: 'date', req: true, desc: '날짜(여러 날이면 첫날) YYYY-MM-DD' },
                { name: 'endDate', type: 'date', desc: '여러 날 종일 일정(출장·휴가)의 마지막 날 YYYY-MM-DD — end(시간)에 날짜를 넣지 말 것' },
                { name: 'start', type: 'time', desc: '시작 HH:MM (생략하면 종일)' },
                { name: 'end', type: 'time', desc: '종료 HH:MM (start 있으면 필수)' },
                { name: 'location', type: 'text', max: 80, desc: '장소' },
                { name: 'description', type: 'text', max: 500, desc: '상세내용' },
                { name: 'calendarId', type: 'int', min: 1, max: 99999, desc: '캘린더 id (생략하면 내 기본 캘린더)' }
            ],
            undoNote: '캘린더에서 삭제할 수 있다(gw_calendar_delete, eventId는 응답에 들어있다).'
        },
        {
            id: 'gw_calendar_delete', mode: 'write', verified: 'live', danger: 'medium',
            title: '그룹웨어 일정 삭제',
            desc: '캘린더 일정을 삭제한다. **되돌릴 수 없다.** eventId/calendarId는 gw_calendar_add 응답이나 '
                + 'gw_calendar(읽기) 조회 결과 각 줄의 `id:`/`calId:` 값을 **그대로 베껴 쓴다** — '
                + '목록의 순번(1., 2., …)이 아니다. 지울 대상이 여러 건이면 사람에게 어느 것인지 먼저 확인한다.',
            method: 'POST', path: '/gw/calendar/event/delete',
            params: [
                { name: 'calendarId', type: 'int', min: 1, max: 99999, req: true, desc: '캘린더 id' },
                { name: 'eventId', type: 'int', min: 1, max: 999999999, req: true, desc: '삭제할 일정 id' }
            ],
            undoNote: '없다. 삭제하면 되돌릴 수 없다.'
        },
        {
            id: 'gw_mail_send', mode: 'write', verified: 'live', danger: 'high',
            title: '그룹웨어 메일 발송',
            desc: '그룹웨어 로그인 세션으로 사내 웹메일을 보낸다(SMTP/POP3 설정과 무관 — Gantt 앱의 '
                + '기존 메일 발송과는 별개 경로). 서명은 자동으로 안 붙는다. to/cc/bcc는 이메일 주소만 '
                + '쉼표로 구분(이름 없이도 된다).',
            method: 'POST', path: '/gw/mail/send',
            params: [
                { name: 'to', type: 'text', max: 1500, req: true, desc: '수신자(쉼표 구분)' },
                { name: 'cc', type: 'text', max: 1500, desc: '참조' }   /* 300자면 열다섯 분에서 넘쳐 마지막 주소가 잘렸다. 백엔드는 길이를 자르지 않는다 */,
                { name: 'subject', type: 'text', max: 150, req: true, desc: '제목' },
                { name: 'body', type: 'text', max: 8000, req: true, desc: '본문(일반 텍스트)' }
            ],
            // ⚠️ 발송은 되돌릴 수 없다 — 확인 한 번으로 끝내지 않고 문구 입력을 요구한다
            confirmPhrase: '발송',
            undoNote: '없다. 보내면 되돌릴 수 없다.'
        },
        {
            id: 'gw_board_write', mode: 'write', verified: 'live', danger: 'high',
            title: '게시판 글 등록',
            desc: '사내 게시판에 글을 올린다 — **올리는 즉시 그 게시판을 보는 전사/부서원에게 공개된다.** '
                + '⚠️ 제목 칸이 따로 없다 — body(=content) 첫 줄이 목록에서 제목처럼 보인다. '
                + 'boardId를 모르면 gw_board_list(읽기)로 찾는다. 사람이 게시판을 명시하지 않으면 '
                + '추측해서 전사 게시판에 올리지 말고 반드시 물어라.',
            method: 'POST', path: '/gw/board/write',
            params: [
                { name: 'boardId', type: 'int', min: 1, max: 99999, req: true, desc: '게시판 id (gw_boards로 확인)' },
                { name: 'body', type: 'text', max: 8000, req: true, desc: '본문(첫 줄이 제목처럼 보임)' }
            ],
            confirmPhrase: '등록',
            undoNote: '본인 글은 gw_board_delete로 삭제할 수 있지만, 그 전까지는 전사/부서원에게 보인다.'
        },
        {
            id: 'gw_board_delete', mode: 'write', verified: 'live', danger: 'medium',
            title: '게시판 글 삭제',
            desc: '게시판 글을 삭제한다. **되돌릴 수 없다.** postId/boardId는 gw_board_write 응답이나 '
                + 'gw_board(읽기) 조회 결과의 id:/boardId: 값을 그대로 쓴다 — 추측 금지.',
            method: 'POST', path: '/gw/board/delete',
            params: [
                { name: 'boardId', type: 'int', min: 1, max: 99999, req: true, desc: '게시판 id' },
                { name: 'postId', type: 'int', min: 1, max: 999999999, req: true, desc: '삭제할 글 id' }
            ],
            undoNote: '없다. 삭제하면 되돌릴 수 없다.'
        },
        {
            // 📌 [2026-12-07 사용자 요청 "중요한 확인해야 하는 업무 알람 걸어줘"] 간트 핀셋 알람(No. 칸 막대)과 같은 데이터 row._알림 —
            //    알람 탭의 규칙(날짜·수신자)대로 나간다. 열린 프로젝트의 업무만, 사람이 확인한 뒤에만 바뀐다(Ctrl+Z 로 되돌림).
            id: 'gantt_pin_alarm', mode: 'write', verified: 'live', danger: 'low',
            exec: 'pinAlarm',
            title: '간트 업무 핀셋 알람 켜기/끄기',
            desc: '지금 열린 프로젝트 간트 업무(#G 번호)에 핀셋 알람을 켜거나 끈다 — 간트 No. 칸 막대와 같다. 켠 업무는 알람 탭 목록에 올라가고 '
                + '그 탭의 발송 규칙(날짜·수신자)대로 알린다. 번호는 조회 결과의 #G 번호를 **그대로** 쓴다(지어내지 말 것). 다른 프로젝트 업무는 안 된다.',
            params: [
                { name: 'rows', type: 'text', max: 200, req: true, desc: '#G 번호 목록(쉼표) 예: 1037,1040' },
                { name: 'on', type: 'text', max: 5, desc: 'on(기본) 또는 off' }
            ],
            undoNote: '간트에서 Ctrl+Z, 또는 No. 칸 막대를 다시 누르면 꺼진다.'
        },
        {
            // 💬 [2026-12-11 실측] "그 중 저온 노이즈 이슈에 진행 상황 묻는 댓글 초안 써줘" — 댓글 글만 써 주고 달 길이 없었다.
            //    JIRA 탭 상세 창의 [댓글 등록]과 같은 라우트(/jira/issue/<key>/comment). 사람이 확인한 뒤에만 단다(댓글은 JIRA 탭에서 고치고 지울 수 있다)
            id: 'jira_comment', mode: 'write', verified: 'live', danger: 'low',
            exec: 'jiraComment',
            title: 'JIRA 이슈에 댓글 달기',
            desc: 'JIRA 이슈(키 예 GABKD-8)에 댓글을 단다. 키는 조회 결과에 나온 것을 **그대로** 쓴다(지어내지 말 것). 본문은 사용자 요청 취지대로 짧고 정중하게.',
            params: [
                { name: 'key', type: 'text', max: 30, req: true, desc: 'JIRA 이슈 키 예 GABKD-8' },
                { name: 'body', type: 'text', max: 4000, req: true, desc: '댓글 본문(일반 텍스트)' }
            ],
            undoNote: 'JIRA 탭 ▸ 그 이슈 상세 창에서 댓글을 고치거나 지울 수 있다.'
        },
        {
            // 👤 [2026-12-12 실측] "GABJO-13 담당자 바꿔줘 조재준으로" — JIRA 담당자를 바꿀 도구가 없어 간트 업무로 샜다. JIRA 탭 상세 창의 저장과 같은 PUT
            id: 'jira_assign', mode: 'write', verified: 'live', danger: 'low',
            exec: 'jiraAssign',
            title: 'JIRA 이슈 담당자 바꾸기',
            desc: 'JIRA 이슈(키 예 GABJO-13)의 담당자를 사람 이름으로 바꾼다. 키는 질문·조회 결과의 것을 **그대로**, 이름은 사람이 말한 그대로(실행할 때 JIRA 사용자에서 정확히 한 명을 찾는다).',
            params: [
                { name: 'key', type: 'text', max: 30, req: true, desc: 'JIRA 이슈 키 예 GABJO-13' },
                { name: 'person', type: 'text', max: 40, req: true, desc: '새 담당자 이름 예 조재준' }
            ],
            undoNote: 'JIRA 탭 ▸ 그 이슈 상세 창에서 담당자를 다시 바꿀 수 있다.'
        },
        {
            // ✅ [2026-12-11 실측] "그 중 첫 번째 완료로 바꿔줘" — 상태를 바꿀 쓰기 도구가 없어 "간트에서 직접 바꾸라" 로 끝났다.
            //    간트 No. 칸 메뉴 '선택한 행 완료로' 와 같은 함수(setSelectedRowsStatus — 하위까지·기록 한 줄·Ctrl+Z). 열린 프로젝트만, 사람이 확인한 뒤에만
            id: 'gantt_set_status', mode: 'write', verified: 'live', danger: 'low',
            exec: 'setStatus',
            title: '간트 업무 상태 바꾸기',
            desc: '지금 열린 프로젝트 간트 업무(#G 번호)의 상태를 바꾼다 — 한 일(완료)·할 일(진행)·막힌 일(지연)·결정·요청(대기). 하위 업무도 같이 바뀐다. '
                + '번호는 조회 결과의 #G 번호를 **그대로** 쓴다(지어내지 말 것). 다른 프로젝트 업무는 안 된다.',
            params: [
                { name: 'rows', type: 'text', max: 200, req: true, desc: '#G 번호 목록(쉼표) 예: 842,1037' },
                { name: 'status', type: 'text', max: 10, req: true, desc: '완료/진행/지연/대기 또는 한 일/할 일/막힌 일/결정·요청' }
            ],
            undoNote: '간트에서 Ctrl+Z 로 되돌린다.'
        },
        {
            // 📔 [2026-12-11 사용자 요청 "확인된 정보를 일일 보고로 등록할까요?"] 오늘 내 일일보고에 간트 업무(#G)를 더한다 — 사람이 확인한 뒤에만
            id: 'daily_add_item', mode: 'write', verified: 'live', danger: 'low',
            exec: 'dailyAdd',
            title: '오늘 일일보고에 업무 넣기',
            desc: '지금 열린 프로젝트 간트 업무(#G 번호)를 오늘 내 일일보고에 넣는다. field 는 그 업무 내용을 적을 칸 — note(오늘 한 일)·next(해야 할 일)·issue(막힌 일), 기본 next. '
                + 'text 를 비우면 그 업무의 메일 분석 핵심 내용을 넣는다. 번호는 조회 결과의 #G 번호를 **그대로** 쓴다.',
            params: [
                { name: 'rows', type: 'text', max: 200, req: true, desc: '#G 번호 목록(쉼표) 예: 1043' },
                { name: 'field', type: 'text', max: 10, desc: 'note(한 일)/next(할 일)/issue(막힌 일), 기본 next' },
                { name: 'text', type: 'text', max: 500, desc: '칸에 적을 글(비우면 업무 핵심 내용)' }
            ],
            undoNote: '일일 보고 창(내 보고 쓰기)에서 그 항목을 고치거나 ✕ 로 뺀다.'
        },
        {
            // 🚚 [2026-12-11 사용자 요청] 다른 프로젝트 업무로 판정된 줄을 그 프로젝트로 옮기고 여기서 뺀다(js/100 과 같은 경로 — 옮기기 성공한 것만 뺀다, Ctrl+Z)
            id: 'gantt_move_foreign', mode: 'write', verified: 'live', danger: 'medium',
            exec: 'moveForeign',
            title: '다른 프로젝트 업무 옮기기',
            desc: '지금 열린 프로젝트 간트 업무(#G 번호) 중 메일 판정이 다른 프로젝트라고 하는 줄을 그 프로젝트로 옮기고 이 프로젝트에서 뺀다. 판정이 다른 프로젝트가 아니면 만들지 않는다.',
            params: [ { name: 'rows', type: 'text', max: 20, req: true, desc: '#G 번호 하나 예: 1043' } ],
            undoNote: '이 프로젝트에서는 Ctrl+Z 로 되돌린다(옮겨 간 프로젝트의 사본은 그 프로젝트를 열어 지운다).'
        },
        {
            // 🗑 [2026-12-11 사용자 요청] 필요 없는 업무 삭제 — 보고 화면 🗑 와 같은 동작(하위 업무까지, Ctrl+Z)
            id: 'gantt_delete_row', mode: 'write', verified: 'live', danger: 'medium',
            exec: 'deleteRow',
            title: '간트 업무 삭제',
            desc: '지금 열린 프로젝트 간트 업무(#G 번호)를 삭제한다(하위 업무까지). 번호는 조회 결과의 #G 를 그대로.',
            params: [ { name: 'rows', type: 'text', max: 200, req: true, desc: '#G 번호 목록(쉼표)' } ],
            undoNote: '간트에서 Ctrl+Z 로 되돌린다.'
        },
        {
            id: 'insa_fill_workplan', mode: 'write', verified: 'live', danger: 'low', requires: 'insa',
            title: '근무계획 수정 신청서 칸 채우기',
            desc: '인사관리 근무계획 수정 신청서를 열어 **칸만 채운다. [등록]은 누르지 않는다** — '
                + '사람이 화면을 보고 직접 누른다. '
                + '[여러 날이면 days] days 는 **최종적으로 이런 행들이 있어야 한다**는 목록이다 — '
                + '행 수를 여기에 맞춰 더하거나 지우므로, 하루 더 넣으려면 **기존 행까지 전부** 담아야 한다'
                + '(새 행만 보내면 기존 행이 지워진다). 기존 행은 `insa_workplan_form` 으로 먼저 읽어라. '
                + '한 날짜는 한 행뿐이다(같은 날짜를 두 번 주면 사이트가 막는다). '
                + '[시간] 변경 **후** 시간이고, 한쪽만 주면 다른 쪽은 그 날의 기존 계획시간을 유지한다. '
                + '분은 00/30만 받는다. '
                + '[식사유형] 화면이 점심·저녁 **둘 다** 요구하므로 한쪽만 주면 다른 쪽은 기존값을 유지한다. '
                + '사용자가 말하지 않은 식사유형·시간을 지어내지 마라.',
            method: 'POST', path: '/insa/fill-workplan',
            params: [
                { name: 'days', type: 'rows', max: 31,
                  desc: '여러 날: [{date:"YYYY-MM-DD", start:"HH:MM", end:"HH:MM", lunch:"식사", dinner:"식사", remark:""}, ...] '
                      + '— **최종 상태** 목록(기존 행 포함). 하루뿐이면 아래 date/end 를 써도 된다' },
                { name: 'date', type: 'date', desc: '근무일자 YYYY-MM-DD (하루짜리일 때. days 를 주면 생략)' },
                { name: 'start', type: 'time', desc: '변경 후 출근 HH:MM (생략하면 기존 계획 유지)' },
                { name: 'end', type: 'time', desc: '변경 후 퇴근 HH:MM (생략하면 기존 계획 유지)' },
                // 코드·이름 둘 다 받는다(화면 콤보에서 실제 값을 읽어 맞춘다 — 백엔드에서 처리)
                { name: 'lunch', type: 'text', max: 10, desc: '식사유형(점심): 식사·휴게·근무·해당없음' },
                { name: 'dinner', type: 'text', max: 10, desc: '식사유형(저녁): 식사·휴게·근무·해당없음' },
                { name: 'subject', type: 'text', max: 100, desc: '제목' },
                { name: 'content', type: 'text', max: 2000, desc: '신청 사유' },
                { name: 'remark', type: 'text', max: 200, desc: '비고' }
            ],
            undoNote: '등록을 누르기 전이라 아무에게도 안 간다 — 창을 닫거나 칸을 고치면 끝이다.'
        },
        {
            id: 'insa_fill_overtime', mode: 'write', verified: 'live', danger: 'low', requires: 'insa',
            title: '연장근무 신청서 칸 채우기',
            desc: '인사관리 연장근무 신청서를 열어 **칸만 채운다. [등록]은 누르지 않는다** — '
                + '사람이 화면을 보고 직접 누른다. 이 화면엔 제목/내용 칸이 없다(서버가 '
                + '"연장근무 신청서"로 고정해서 보낸다) — 사유가 필요하면 각 행의 remark 에 넣는다. '
                + '[여러 날이면 days] days 는 **최종적으로 이런 행들이 있어야 한다**는 목록이다 — '
                + '행 수를 여기에 맞춰 더하거나 지우므로, 하루 더 넣으려면 **기존 행까지 전부** 담아야 한다'
                + '(새 행만 보내면 기존 행이 지워진다). 기존 행은 `insa_overtime_form` 으로 먼저 읽어라. '
                + '한 날짜는 한 행뿐이다(같은 날짜를 두 번 주면 사이트가 막는다). '
                + '[시간] 변경 **후** 시간이고, 한쪽만 주면 다른 쪽은 그 날의 기존 계획시간을 유지한다. '
                + '분은 00/30만 받는다. '
                + '[식사유형] 화면이 점심·저녁 **둘 다** 요구하므로 한쪽만 주면 다른 쪽은 기존값을 유지한다. '
                + '사용자가 말하지 않은 식사유형·시간·사유를 지어내지 마라.',
            method: 'POST', path: '/insa/fill-overtime',
            params: [
                { name: 'days', type: 'rows', max: 31,
                  desc: '여러 날: [{date:"YYYY-MM-DD", start:"HH:MM", end:"HH:MM", lunch:"식사", dinner:"식사", remark:""}, ...] '
                      + '— **최종 상태** 목록(기존 행 포함). 하루뿐이면 아래 date/end 를 써도 된다' },
                { name: 'date', type: 'date', desc: '근무일자 YYYY-MM-DD (하루짜리일 때. days 를 주면 생략)' },
                { name: 'start', type: 'time', desc: '연장근무 시작 HH:MM (생략하면 기존 계획 유지)' },
                { name: 'end', type: 'time', desc: '연장근무 종료 HH:MM (생략하면 기존 계획 유지)' },
                { name: 'lunch', type: 'text', max: 10, desc: '식사유형(점심): 식사·휴게·근무·해당없음' },
                { name: 'dinner', type: 'text', max: 10, desc: '식사유형(저녁): 식사·휴게·근무·해당없음' },
                { name: 'remark', type: 'text', max: 200, desc: '연장근무 신청사유(행마다)' }
            ],
            undoNote: '등록을 누르기 전이라 아무에게도 안 간다 — 창을 닫거나 칸을 고치면 끝이다.'
        },
        {
            // 의료비 신청서 — 붙여 넣은 표는 js/111 이 코드로 읽어 초안을 만든다(AI 0회, 2026-12-30)
            id: 'insa_fill_medical', mode: 'write', verified: 'live', danger: 'low', requires: 'insa',
            title: '의료비 신청서 칸 채우기',
            desc: '인사관리 의료비 신청서를 열어 **칸만 채운다. [등록]은 누르지 않고 증빙서류도 붙이지 않는다.** '
                + '사용자가 적어 준 진료 내역만 넣는다 — 이름, 날짜, 병원, 금액을 지어내거나 합치지 마라. 빠진 칸이 있으면 되물어라.',
            method: 'POST', path: '/insa/fill-medical',
            params: [
                { name: 'rows', type: 'rows', max: 60, req: true,
                  desc: '[{who:"본인|배우자|자녀", name:"치료대상자", start:"YYYY-MM-DD", end:"YYYY-MM-DD", place:"치료장소", item:"진료과목", cost:숫자}, ...]' },
                { name: 'subject', type: 'text', max: 100, desc: '제목' }
            ],
            undoNote: '등록을 누르기 전이라 아무에게도 안 간다 — 창을 닫으면 끝이다.'
        }
    ];

    // 쓰기 의도 어휘 → 도구. **데이터로 관리**한다(코드 정규식 금지 — CLAUDE.md).
    //  ⚠️ 조회 어휘와 겹치지 않게 **동작 동사**로만 잡는다 —
    //     "예약 현황 보여줘"(조회)와 "회의실 예약해줘"(쓰기)가 갈려야 한다.
    window.GW_WRITE_INTENTS = window.GW_WRITE_INTENTS || [
        { tool: 'gw_asset_reserve',
          kw: ['회의실 예약해', '회의실 잡아', '회의실 예약 해', '차량 예약해', '예약해줘', '예약 해줘',
               '예약 잡아', '회의실 빌려'] },
        { tool: 'daily_add_item',
          kw: ['일일보고에 넣', '일일보고에 추가', '일일보고에 등록', '일일 보고에 넣', '일일 보고에 추가', '일일 보고로 등록', '일일보고로 등록'] },
        { tool: 'gantt_move_foreign', kw: ['다른 프로젝트로 옮겨', '프로젝트로 옮겨', '로 옮겨줘', '으로 옮겨줘'] },
        { tool: 'gantt_delete_row', kw: ['간트에서 삭제', '업무 삭제해', '업무 지워', '간트에서 지워'] },
        { tool: 'gw_calendar_add',
          kw: ['일정 등록해', '일정 추가해', '일정 넣어', '캘린더에 등록', '캘린더에 추가', '일정 잡아'] },
        { tool: 'gw_calendar_delete',
          kw: ['일정 삭제해', '일정 지워', '캘린더에서 삭제', '캘린더에서 지워', '일정 취소해'] },
        { tool: 'gw_mail_send',
          kw: ['그룹웨어로 메일 보내', '그룹웨어 메일 보내', '사내 메일 보내', '웹메일 보내'] },
        { tool: 'gw_board_write',
          kw: ['게시판에 올려', '게시판에 글', '게시판 글 등록', '공지 올려'] },
        { tool: 'gw_board_delete',
          kw: ['게시판 글 삭제', '게시판에서 삭제', '게시글 삭제해', '게시판 글 지워'] },
        // 인사관리 — "조회"와 갈리도록 **바꿔달라/신청해달라**는 동작 동사만 잡는다
        { tool: 'insa_fill_workplan',
          kw: ['근무계획 수정 신청', '근무시간 변경해', '퇴근시간 변경해', '출근시간 변경해',
               '퇴근 시간을', '근무계획 수정해', '근무시간 수정해', '근무계획 바꿔'] },
        { tool: 'insa_fill_overtime',
          kw: ['연장근무 신청해', '연장근무 신청서', '야근 신청해', '연장근무 올려줘', '연장근무 등록해'] }
    ];

    window._qaWriteToolById = function (id) {
        return (window.QA_WRITE_TOOLS || []).find(function (t) {
            return t.id === String(id || '').trim();
        }) || null;
    };

    // 시간(HH:MM) 검증 — 읽기 쪽 스키마에 없는 타입이라 여기서 보탠다
    var TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

    /** 📌 초안을 만들 때 어느 프로젝트의 어느 줄인지 적어 둔다 — 번호만 기억하면 확인하는 사이 메일이 배치돼 줄이 밀리거나 프로젝트를 바꿨을 때 다른 업무를 바꾸고 지운다(2026-12-29) */
    var kidsOf9 = function (gd, i) { var lv = gd[i]._level, n = 0; for (var j = i + 1; j < gd.length && gd[j] && gd[j]._level > lv; j++) n++; return n; };
    window._qaRowPin9 = function (list) {
        var gd = window.globalData || [], pm = window.projectMeta || {};
        return { file: window.currentDriveFileId || '', name: String(pm.프로젝트명 || pm.모델명 || ''), gd: gd, rows: list.map(function (i) { var r = gd[i]; if (!r) return null; if (!r._rowUid && window._newRowUid) r._rowUid = window._newRowUid(); return { ref: r, uid: r._rowUid || '', kids: kidsOf9(gd, i) }; }) };
    };
    /** 적어 둔 줄이 지금 몇 번인지. 프로젝트가 다르거나 줄이 없어졌으면 멈춘다 */
    window._qaRowUnpin9 = function (pin, del) {
        var gd = window.globalData || []; if (!pin) return { ok: false, message: '이 초안이 어느 줄의 것인지 알 수 없어 멈췄습니다. 다시 요청해 주세요.' };
        if ((window.currentDriveFileId || '') !== pin.file || (!pin.file && pin.gd !== gd && !pin.rows.some(function (x) { return x && gd.indexOf(x.ref) >= 0; }))) return { ok: false, message: '이 초안은 ' + (pin.name ? '"' + pin.name + '" ' : '다른 ') + '프로젝트 것이라 실행하지 않았습니다. 그 프로젝트를 열고 다시 요청해 주세요.' };
        var out = []; for (var k = 0; k < pin.rows.length; k++) { var x = pin.rows[k]; if (!x) return { ok: false, message: '초안의 줄을 찾지 못해 멈췄습니다. 다시 요청해 주세요.' }; var i = gd.indexOf(x.ref); if (i < 0 && x.uid) { var U = []; gd.forEach(function (r, j) { if (r && r._rowUid === x.uid) U.push(j); }); if (U.length === 1) i = U[0]; } if (i < 1) return { ok: false, message: '초안을 만든 뒤 그 업무가 지워졌거나 바뀌어 멈췄습니다. 다시 요청해 주세요.' }; if (del && kidsOf9(gd, i) !== x.kids) return { ok: false, message: '초안을 만든 뒤 그 아래 하위 업무 수가 달라져 지우지 않았습니다. 다시 요청해 주세요.' }; out.push(i); }
        return { ok: true, idx: out };
    };
    // #G 번호(= globalData 자리) → 열린 프로젝트의 실제 업무. 없는 번호·그룹 줄은 막는다(지어낸 번호로 엉뚱한 행이 켜지지 않게)
    function _qaPinResolve(list) {
        var gd = window.globalData || [], ci = window.colIdx || {};
        if (gd.length < 2) return { ok: false, message: '열린 프로젝트가 없습니다 — 프로젝트를 연 뒤 다시 요청해 주세요.' };
        var nums = String(list || '').split(/[^0-9]+/).filter(Boolean).map(function (x) { return parseInt(x, 10); });
        var seen = {}, idx = [], bad = [], lines = [];
        nums.forEach(function (n) {
            if (seen[n]) return; seen[n] = 1;
            var row = gd[n];
            if (!row || n < 1) { bad.push('#G' + n); return; }
            var nm = row._level === 0 ? row._origDev : (row['_origT' + row._level] || (ci.wbs >= 0 ? row[ci.wbs] : ''));
            idx.push(n);
            lines.push('#G' + n + ' ' + String(nm || '(이름 없음)').replace(/\s*＊AI📧?\s*$/, '') + (row._알림 ? ' (이미 켜짐)' : ''));
        });
        if (bad.length) return { ok: false, message: '지금 열린 프로젝트에 없는 번호입니다: ' + bad.join(', ') + ' — 업무를 먼저 조회해 #G 번호를 확인해 주세요.' };
        if (!idx.length) return { ok: false, message: '켤 업무 번호(#G)가 없습니다.' };
        if (idx.length > 50) return { ok: false, message: '한 번에 50건까지만 켭니다(' + idx.length + '건).' };
        return { ok: true, idx: idx, lines: lines };
    }

    function validateWriteArgs(tool, raw) {
        var given = (raw && typeof raw === 'object') ? raw : {};
        // 📅 [2026-12-08 실측] "12월 20~25일 출장" 을 AI 가 end(시간)=2026-12-25 로 줘서 '시간 형식 아님' 으로 날짜가 빠졌다
        //    → 시간 칸에 날짜가 오면 endDate(여러 날 종일)로 옮긴다
        if (tool && tool.id === 'gw_calendar_add') {
            given = Object.assign({}, given);
            ['end', 'start'].forEach(function (k) {
                var v = String(given[k] == null ? '' : given[k]).trim();
                if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { if (k === 'end' && !given.endDate) given.endDate = v; delete given[k]; }
            });
            if (!given.start) delete given.end;
        }
        // 시간 인자는 먼저 걸러 두고, 나머지는 읽기와 **같은 검증기**를 쓴다(중복 구현 방지)
        var times = {}, notes = [];
        (tool.params || []).forEach(function (p) {
            if (p.type !== 'time') return;
            var v = given[p.name];
            if (v === undefined || v === null || v === '') {
                if (p.req) notes.push('필수 인자 누락: ' + p.name);
                return;
            }
            var s = String(v).trim();
            if (!TIME_RE.test(s)) { notes.push('시간 형식(HH:MM)이 아님: ' + p.name + '=' + s); return; }
            times[p.name] = s.length === 4 ? '0' + s : s;
        });
        // 🐛 [2026-10-21 실사용 버그수정] 시간 인자를 **뺀 스키마**에 **원본 인자 전부**를 넘기고 있었다 —
        //    읽기 검증기는 스키마에 없는 키를 "무시된 인자"로 적으므로, 멀쩡히 적용된 end 를 두고
        //    "⚠️ 무시된 인자: end"가 초안에 붙었다(값은 아래에서 다시 합쳐지니 동작은 정상, 안내만 틀림).
        //    스키마에서 뺀 키는 넘기는 값에서도 빼야 짝이 맞는다. 진짜 모르는 키는 그대로 걸린다.
        // 🧩 [2026-10-21] `rows` 타입 — 행 목록(날짜마다 한 줄)처럼 **객체 배열**을 받는 인자.
        //    읽기 검증기는 스칼라만 다루므로 여기서 따로 본다. AI가 JSON 문자열로 줄 때도 받아준다.
        var rows = {};
        (tool.params || []).forEach(function (p) {
            if (p.type !== 'rows') return;
            var raw2 = given[p.name];
            if (raw2 === undefined || raw2 === null || raw2 === '') {
                if (p.req) notes.push('필수 인자 누락: ' + p.name);
                return;
            }
            if (typeof raw2 === 'string') {
                try { raw2 = JSON.parse(raw2); } catch (e) { notes.push('목록 형식이 아님: ' + p.name); return; }
            }
            if (!Array.isArray(raw2) || !raw2.length) { notes.push('목록 형식이 아님: ' + p.name); return; }
            if (raw2.length > (p.max || 30)) { notes.push(p.name + ' 가 너무 깁니다(최대 ' + (p.max || 30) + '개)'); return; }
            var bad = raw2.filter(function (r) { return !r || typeof r !== 'object' || Array.isArray(r); });
            if (bad.length) { notes.push(p.name + ' 의 각 항목은 객체여야 합니다'); return; }
            rows[p.name] = raw2;
        });
        var special = function (p) { return p.type === 'time' || p.type === 'rows'; };
        var shim = { params: (tool.params || []).filter(function (p) { return !special(p); }) };
        var rest = {};
        Object.keys(given).forEach(function (k) {
            var isSpecial = (tool.params || []).some(function (p) { return p.name === k && special(p); });
            if (!isSpecial) rest[k] = given[k];
        });
        var v = window._qaValidateToolArgs(shim, rest);
        if (v.error) return { error: v.error };
        var args = v.args || {};
        Object.keys(times).forEach(function (k) { args[k] = times[k]; });
        Object.keys(rows).forEach(function (k) { args[k] = rows[k]; });
        // 시간 필수 누락은 위에서 notes로 모았으니 여기서 에러로 승격
        var miss = notes.filter(function (n) { return n.indexOf('필수 인자 누락') === 0; });
        if (miss.length) return { error: miss.join(', ') };
        // ⚠️ 형식 오류로 **빠져버린** 필수 시간도 에러다 — 조용히 통과시키면
        //    사용자가 말한 것과 다른 시간으로 예약될 수 있다.
        var badTime = (tool.params || []).filter(function (p) {
            return p.type === 'time' && p.req && args[p.name] === undefined;
        }).map(function (p) { return p.name; });
        if (badTime.length) {
            return { error: '시간 형식(HH:MM)이 아닙니다: ' + badTime.join(', ')
                            + ' — 예: 14:00' };
        }
        if (args.endDate && args.date && String(args.endDate) < String(args.date)) return { error: '마지막 날이 첫날보다 빠릅니다: ' + args.date + ' → ' + args.endDate };
        if (args.endDate && args.start) return { error: '여러 날 일정은 종일로만 등록합니다 — 시간(start/end)을 빼 주세요.' };
        // 시작 < 종료
        if (args.start && args.end && args.start >= args.end) {
            return { error: '종료 시간이 시작 시간보다 빠르거나 같습니다: ' + args.start + ' → ' + args.end };
        }
        return { args: args, notes: (v.notes || []).concat(notes) };
    }

    window._qaValidateWriteArgs = validateWriteArgs;

    // ✉️ [2026-11-18 사용자 제보] "박용훈한테 메일 보내줘"가 실제로는 주소록에 없는
    //    `yhpark@daowin.com`으로 나갔다 — gw_mail_send 의 to/cc 는 AI가 **자유 텍스트로
    //    직접 쓴다**(위 프롬프트는 "조회 결과를 쓰라"고 말로만 지시할 뿐, 구조적으로 강제하지
    //    않는다). 그래서 AI가 이름과 비슷한 그럴듯한 주소를 지어내도 걸러낼 길이 없었다.
    //    → **이 턴에 실제로 조회한 결과(주소록·메일 목록)나 사용자가 직접 친 글에 글자 그대로
    //    나온 주소만** 화이트리스트로 인정한다. 그 밖의 주소는 사람에게 보내기 **전에** 막는다
    //    (발송 전 "발송" 확인 문구보다 더 앞선 관문 — 확인창까지 가면 사람이 봐도 지어낸 주소인지
    //    구분이 안 된다). `_psGround`(js/62, #G 근거 없는 AI 문장을 버리는 것)와 같은 철학.
    function _qaCollectKnownEmails(steps, question) {
        var EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;   // 문장 끝 마침표까지 주소로 읽어 질문에 적힌 주소를 없다고 막았다(2026-12-28)
        var known = {};
        (steps || []).forEach(function (s) {
            // [2026-12-07 실측] 앱 안 읽기 도구(qa_mail_context 등)는 표가 아니라 글(summary)로 준다 —
            //    거기 적힌 주소(메일 머리·주소록에서 찾은 것)도 조회 결과다. 안 보면 진짜 주소를 '지어냄'으로 막았다
            if (s && s.data && typeof s.data.summary === 'string') {
                var ms, rs = new RegExp(EMAIL_RE.source, 'g');
                while ((ms = rs.exec(s.data.summary)) !== null) known[ms[0].toLowerCase()] = true;
            }
            if (!s || !Array.isArray(s.rows)) return;
            s.rows.forEach(function (r) {
                if (!r || typeof r !== 'object') return;
                ['email', 'from', 'to', 'cc'].forEach(function (k) {
                    var v = r[k];
                    if (!v) return;
                    var m, re = new RegExp(EMAIL_RE.source, 'g');
                    while ((m = re.exec(String(v))) !== null) known[m[0].toLowerCase()] = true;
                });
            });
        });
        var m2, re2 = new RegExp(EMAIL_RE.source, 'g');
        while ((m2 = re2.exec(String(question || ''))) !== null) known[m2[0].toLowerCase()] = true;
        return known;
    }
    function _qaUnknownEmails(csv, known) {
        return String(csv || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean)
            .filter(function (addr) { var m = addr.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/); return !known[(m ? m[0] : addr).toLowerCase()]; });   // "Jun Kim <a@b>" 모양도 주소만 대조
    }
    // 📖 [2026-11-18 사용자 요청 "읽기 답변도 고쳐줘"] gw_mail_send(쓰기) 는 위에서 막았지만,
    //    **읽기 전용** 질문("주소록에서 박용훈 찾아줘")도 AI가 조회 결과와 다른 주소를 요약
    //    답변에 **그대로 지어내는** 걸 실측으로 확인했다 — 메일을 안 보내니 사고는 안 나지만,
    //    사람이 그 답을 믿고 다른 곳(메일 투두·연락처 등)에 옮겨 적으면 똑같이 위험하다.
    //    → 도구 루프의 **모든 최종 답변 문자열**(js/40 `_qaToolLoop`, 조기 반환·턴 소진 폴백
    //    두 군데 다)에 이 함수를 거쳐, 조회 결과·질문 원문 어디에도 없는 이메일 뒤에 경고를
    //    붙인다(지우지 않는다 — AI가 왜 그 주소를 썼는지 맥락이 사라지면 더 헷갈린다).
    window._qaCollectKnownEmails = _qaCollectKnownEmails;
    window._qaGroundEmailsInText = function (text, steps, question) {
        if (!text) return text;
        // 🔢 [2026-12-14 실측] "Amusnet 55Series TSP 입고 일정 지연 사유" 답에 '(#G)' — 번호 없는 간트 표시(메일 원문에서 찾은 근거라 행 번호가 없다)는 지운다
        text = String(text).replace(/\s*\(\s*#G\s*\)/g, '').replace(/#G(?![0-9])\s*/g, '');
        // 📅 [2026-12-14 실측] "Amusnet 55C TSP 입고 일정" 답이 '2025년 12월 15일(월)' — 자료엔 '12/15' 뿐인데 AI 가 연도·요일을 지어냈다(실제 2026-12-15 화).
        //    'YYYY년 M월 D일(요일)' 에서 그 연도가 조회 결과·질문에 없고 올해 같은 날이 오늘 ±120일 안이면 올해로 고치고, 요일은 늘 날짜로 다시 계산한다
        try {
            var srcTxt = ''; try { srcTxt = JSON.stringify(steps || []) + ' ' + String(question || ''); } catch (e1) { srcTxt = String(question || ''); }
            var now0 = new Date(), Y0 = now0.getFullYear(), WD = ['일', '월', '화', '수', '목', '금', '토'];
            text = text.replace(/(20\d\d)\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일(\s*\(\s*[일월화수목금토](요일)?\s*\))?/g, function (m0, y, mo, d, wdp) {
                var yy = +y, mm = +mo, dd = +d;
                if (yy !== Y0 && srcTxt.indexOf(String(yy)) < 0) {
                    var cand = new Date(Y0, mm - 1, dd);
                    if (Math.abs(cand - now0) < 120 * 86400000) yy = Y0;
                }
                var dt = new Date(yy, mm - 1, dd);
                if (dt.getMonth() !== mm - 1) return m0;
                return yy + '년 ' + mm + '월 ' + dd + '일' + (wdp ? '(' + WD[dt.getDay()] + ')' : '');
            });
        } catch (e0) { /* 날짜 고치기는 덧붙임 — 실패해도 원문 */ }
        var known = _qaCollectKnownEmails(steps, question); try { window._qaDirRows9().forEach(function (r) { ((r.f + ',' + r.t).toLowerCase().match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).forEach(function (e) { known[e] = true; }); }); } catch (e) { /* 조회 결과만으로 본다 */ }
        // [2026-12-27 실측] 앞 답에 나온 진짜 주소를 이어 묻기에서 '지어낸 주소' 라 했다 — 앞 답에서 표시 없이 지나간 주소는 안다(보여 주기만, 메일 보내기 허용 목록은 그대로)
        try { (typeof _ganttQaHistory !== 'undefined' ? _ganttQaHistory : []).slice(-8).forEach(function (h) { String((h && h.text) || '').replace(/([\w.+-]+@[\w-]+\.[\w-]+(?:\.[\w-]+)*)( \(⚠️)?/g, function (a, m1, bad) { if (!bad) known[m1.toLowerCase()] = true; return a; }); }); } catch (eH) { /* 앞 대화 없음 */ }
        var EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;   // 문장 끝 마침표까지 주소로 읽어 질문에 적힌 주소를 없다고 막았다(2026-12-28)
        return String(text).replace(EMAIL_RE, function (m) {
            return known[m.toLowerCase()] ? m
                : (m + window._t(' (⚠️조회 결과에 없음 — 지어낸 주소일 수 있음)',
                                  ' (⚠️not found in lookup results — may be fabricated)'));
        });
    };

    // ── 초안 만들기 (실행하지 않는다) ────────────────────────────────
    // AI가 `[[WRITE:id {json}]]`을 내놓거나 코드가 직접 부른다. 결과는 **확인 카드용 초안**.
    // `context` = { steps, question } — 메일 발송 수신자 화이트리스트 검증에만 쓰인다(선택값,
    // 안 넘기면 그 검증을 건너뛴다 — 코드가 직접 부르는 다른 자리를 깨뜨리지 않기 위해서다).
    /** 📝 [2026-12-28 실측] "샘플 의뢰서 기안 준비해줘" 의 초안이 문서번호 한 줄뿐이라 무엇이 채워지는지 알 수 없었다 → 어떤 양식·어느 문서를 틀로·앱이 채울 칸·직접 적을 칸 */
    function composePreview(args, steps, question) {
        var want = String((args || {}).docNum || ''), id = String((args || {}).docId || ''), hit = null, n = 0;
        (function walk(o, d) { if (hit || !o || typeof o !== 'object' || d > 7 || ++n > 6000) return; if (!Array.isArray(o) && ((want && String(o.docNum || o.recent || o.recentDocNum || '') === want) || (id && String(o.id || o.docId || '') === id))) { hit = o; return; } Object.keys(o).forEach(function (k) { walk(o[k], d + 1); }); })(steps || [], 0);
        var form = hit ? String(hit.formName || hit.form || hit.name || '') : '', title = hit ? String(hit.title || hit.subject || '') : '', cat = window.APPROVAL_FIELD_SOURCES || {};
        // 조회 결과가 글(표)로 올 때 — 그 문서번호가 적힌 줄의 양식 이름, 없으면 질문에 적힌 양식(이름이 긴 것부터: 짧은 이름이 긴 이름 안에 들어 있다)
        if (!form) {
            var F = Object.keys(cat).sort(function (a, b) { return b.length - a.length; }), txt = [], inIt = function (t) { return F.filter(function (f) { return t.indexOf(f) >= 0; })[0] || ''; };
            if (want) (function walkS(o, d) { if (typeof o === 'string') { if (o.indexOf(want) >= 0) txt.push(o); } else if (o && typeof o === 'object' && d < 7) Object.keys(o).forEach(function (k) { walkS(o[k], d + 1); }); })(steps || [], 0);
            txt.some(function (t) { return t.split('\n').some(function (l) { return l.indexOf(want) >= 0 && (form = inIt(l)); }); });
            if (!form && question) { var dt = window._apvDocTypeHit && window._apvDocTypeHit(String(question)); form = (dt && dt.form) || inIt(String(question)); }
        }
        var key = cat[form] ? form : window._apvFormKey && form ? window._apvFormKey(form, title) : '', map = cat[key] || null, L = [];
        if (form || key) L.push('양식: **' + (key || form) + '**');
        L.push('틀로 쓸 지난 문서: ' + (want || '문서 ' + id) + (title ? ' "' + title.slice(0, 60) + '"' : '') + ' — 값은 지금 열린 프로젝트 것으로 바꿉니다');
        if (map) {
            var A = Object.keys(map).filter(function (k) { return map[k] && map[k].from !== 'blank'; }), B = Object.keys(map).filter(function (k) { return map[k] && map[k].from === 'blank'; });
            if (A.length) L.push('앱이 채울 칸 ' + A.length + '개: ' + A.slice(0, 10).join(', ') + (A.length > 10 ? ' …' : '')); if (B.length) L.push('**직접 적으실 칸** ' + B.length + '개: ' + B.slice(0, 10).join(', ') + (B.length > 10 ? ' …' : ''));
            L.push('여기 없는 칸은 지난 문서의 글이 그대로 남으니 꼭 확인해 주세요');
        } else L.push('이 양식은 앱이 채울 칸을 아직 배우지 않았습니다 — 지난 문서의 글이 그대로 남으니 칸마다 확인해 주세요');
        L.push('누르면 기안 화면이 열립니다. 임시저장과 결재요청은 직접 누르셔야 합니다');
        return L;
    }
    window._qaComposePreview = composePreview;
    var _okAddr = { at: 0, m: {} };
    /** 행 번호를 지운 자리가 비어 "은 …", "과 ·입니다" 가 됐다 → 번호가 문장의 이름 노릇을 하면 그 업무 이름으로 바꾼다 */
    window._qaRowName9 = function (t) {
        var ci = typeof colIdx === 'undefined' ? {} : colIdx, nm = function (i) { var r = (window.globalData || [])[+i]; return r ? String((ci.wbs >= 0 && r[ci.wbs]) || r._origDev || (r._mailRaw || {}).subject || '').replace(/^＊AI📧\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 32) : ''; };
        return String(t).replace(/#G\d+\s*\(([^()#]{4,60})\)/g, '$1').replace(/#G(\d+)(?=\s*(?:은|는|이|가|을|를|과|와|의|도|에|입니다|및|[,·])(?:[\s.,]|$|\s*#G))/g, function (a, i) { var n = nm(i); return n ? "'" + n + "'" : a; });
    };
    window._qaDropRowNo9 = function (t) { return (window._qaRowName9 ? window._qaRowName9(t) : String(t)).replace(/(#G\d+)(?:\s*[·,\/~]\s*#?G?\d{3,4}(?![\d\/.%A-Za-z가-힣]))+/g, '$1').replace(/\s*\(\s*(?:간트\s*)?#G\d+\s*\)/g, '').replace(/(?:간트\s*)?#G\d+[ \t]*/g, ''); };
    /** ✍️ 영문 서명의 내 이름 — AI 가 철자를 지어냈다(2026-12-29 실측). 내가 보낸 메일의 짧은 줄에 되풀이된 'AB.Name' 모양을 쓴다. 다섯 번이 안 되면 손대지 않는다 */
    window._qaMyEnSign9 = function (gd) {
        var id = String(window._appUserKey || window._nasAccount || '').toLowerCase(), C = {}; if (!id) return '';
        (gd || window.globalData || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || String(m.sender || '').toLowerCase().indexOf(id + '@') < 0) return; var S = {}; String(m.body2000 || '').split('\n').forEach(function (l) { l = l.trim(); if (l.length > 40) return; var h = /(?:^|[\s(\/|])([A-Z]{1,3}\.\s?[A-Z][a-z]{1,12})(?=$|[\s)\/|,])/.exec(l); if (h) S[h[1]] = 1; }); Object.keys(S).forEach(function (k) { C[k] = (C[k] || 0) + 1; }); });
        var K = Object.keys(C).sort(function (a, b) { return C[b] - C[a]; }); return K[0] && C[K[0]] >= 5 && !(K[1] && C[K[1]] * 2 > C[K[0]]) ? K[0] : '';
    };
    window._qaFixEnSign9 = function (b, gd) { return String(b || '').replace(/((?:regards|sincerely|thank you|thanks)[,.]?\s*\n+\s*)([A-Z][A-Za-z-]+(?: [A-Z][A-Za-z-]+){1,2})(?=[ \t]*(?:\/[^\n]{0,20})?(?:\n|$))/i, function (a, h, nm) { var me = /kortek/i.test(nm) ? '' : window._qaMyEnSign9(gd); return me ? h + me : a; }).replace(/((?:regards|sincerely)[,.]?\s*\n+\s*)([가-힣]{2,4})(?=[ \t]*(?:\/[^\n]{0,20})?(?:\n|$))/i, function (a, h, nm) { var ko = (String(b).match(/[가-힣]/g) || []).length, me = nm === ((window.getActiveUserName && window.getActiveUserName()) || '') && ko < 40 ? window._qaMyEnSign9(gd) : ''; return me ? h + me : a; }); };
    /** 나가는 글 정리 — 서명 칸에 붙은 메모("… 메일 참조", 다른 사람 아이디)와 대괄호 안 긴 메모를 뺀다(10건 중 3건, 2026-12-28 실측) */
    window._qaCleanMail9 = function (body, name) {
        var t = String(body || '').replace(/(여부|는지|인지|언제인지)(를|가|은|는)?\s*\[[^\]\n]{2,14}\]/g, '$1$2').replace(/\[[^\]\n]{15,}\]/g, function (z) { if (!/메일|참조|기재|확인\s*후|대신/.test(z)) return z; var hd = z.slice(1, -1).split(/\s*[—:：,(\/]|\s-\s/)[0].trim(); return hd.length > 1 && hd.length <= 14 && !/메일|참조|대신/.test(hd) ? '[' + hd + ']' : '[ ]'; }), L = t.split('\n'), i = -1;
        if (name) L.forEach(function (l, n) { if (n > L.length - 8 && l.trim().indexOf(name) === 0 && l.trim().length < 40) i = n; });
        if (i < 0) return t; return L.slice(0, i + 1).concat(L.slice(i + 1).map(function (l) { var m = /^\s*\S+\s*\/\s*([\w.+-]+@[\w.-]+)\s*$/.exec(l); return m ? m[1] : l; }).filter(function (l) { return !/참조|대신|메일\s*(기준|확인|에서)|확인\s*(후|필요)/.test(l); })).join('\n').replace(/\s+$/, '');
    };
    window._qaOutSubject9 = function (t, body) { if (body && (String(body).match(/[가-힣]/g) || []).length < 20) { var sg = String(t || '').split(/\s*>\s*/), en = sg.filter(function (z) { return !/[가-힣]/.test(z); }).join(' > '); if (en.length > 9 && en !== t) t = en; } return String(t || '').replace(/\[[^\]]*(\d\s*팀|내부|사내|의견|회신\s*\d*)[^\]]*\]\s*/g, '').replace(/\s{2,}/g, ' ').trim() || String(t || ''); };
    /** 👔 "팀장님께" 는 AI 가 찾지 않고 코드가 정한다 — 앞 답에 든 옛 메일의 다른 부서 팀장을 받는 사람으로 넣었다(2026-12-28 실측). 주소록에서 내 부서의 팀장이 한 명일 때만 */
    window._qaMyLeader9 = function () {
        var A = []; try { A = (window.AddressBook && window.AddressBook.load && window.AddressBook.load()) || []; } catch (e) { A = []; } if (!A.length) A = (window.tabData && window.tabData.addressBook) || [];
        var me = String((window.getActiveUserName && window.getActiveUserName()) || ''), id = String(window._appUserKey || window._nasAccount || '').toLowerCase(), M = A.filter(function (p) { return p && p.dept && ((id && String(p.email || '').toLowerCase().split('@')[0] === id) || (!id && p.name === me)); }); if (M.length !== 1) return null;
        var L = A.filter(function (p) { return p && p.name && p.email && p.name !== p.dept && p.dept === M[0].dept && /(^|[\s\/,·])팀장($|[\s\/,·])/.test(String(p.title || '')); }); return L.length === 1 && L[0].email !== M[0].email ? { name: L[0].name, email: L[0].email, dept: L[0].dept } : null;
    };
    /** 사람이 친 말이 이름 없이 윗사람에게 보내라는 것인가 → 'leader'(내 팀장) · 'boss'(누구인지 모르는 윗사람) · '' */
    window._qaToBoss9 = function (q) {
        var u = window._qaUserAsked, t = String(u && Date.now() - u.at < 3e5 && u.q ? u.q : q || '').split(' — ')[0], m = /(\S+)?\s*(팀장|소장|부장|상사|임원|이사|대표|연구소장|본부장)(님)?\s*(께|한테|에게)/.exec(t); if (!m) return '';
        var p = String(m[1] || '').replace(/(님|의)$/, ''); if (p && !/^(우리|저희|내|제|우리팀|저희팀)$/.test(p) && (/(팀|실|부|센터|본부|사)$/.test(p) || (window._addrFindByName && window._addrFindByName(p)) || /[A-Za-z@]/.test(p))) return '';
        return m[2] === '팀장' || m[2] === '상사' ? 'leader' : 'boss';
    };
    /** "○○팀 팀장님께" → 그 부서의 팀장 한 명. 부서 칸은 "가팀,나팀" 처럼 묶여 있기도 하다. undefined = 부서를 안 댔다, null = 댔는데 한 명으로 안 정해진다 */
    window._qaBossOf9 = function (q) {
        var u = window._qaUserAsked, t = String(u && Date.now() - u.at < 3e5 && u.q ? u.q : q || '').split(' — ')[0], m = /([A-Za-z가-힣0-9]+(?:팀|실|부|센터|본부))\s*(?:의\s*)?(팀장|실장|부장|센터장|본부장|파트장)(님)?\s*(께|한테|에게)/.exec(t); if (!m) return undefined;
        var A = []; try { A = (window.AddressBook && window.AddressBook.load && window.AddressBook.load()) || []; } catch (e) { A = []; } if (!A.length) A = (window.tabData && window.tabData.addressBook) || [];
        var nz = function (x) { return String(x || '').replace(/\s+/g, ''); }, L = A.filter(function (p) { return p && p.name && p.email && p.name !== p.dept && String(p.dept || '').split(/[,\/]/).some(function (d) { return nz(d) === nz(m[1]); }) && String(p.title || '').split(/[\s\/,·]+/).indexOf(m[2]) >= 0; });
        return L.length === 1 ? { name: L[0].name, email: L[0].email, dept: m[1] } : null;
    };
    window._qaAskBoss9 = function () { return '✉️ 받는 분을 앱이 정하지 못했습니다(주소록에서 한 분으로 정해지지 않음). 누구에게 보낼지 이름으로 알려 주세요 — 예: "○○○ 팀장님께 보고할 메일 써줘". 사내 현황이 다른 분께 가지 않도록 초안을 만들지 않았습니다.'; };
    /** 사람이 친 말이 업체·협력사·고객에게 보내 달라는 것인가 — "업체 담당 ○○ 책임한테" 처럼 사내 사람을 부르면 아니다 */
    window._qaToOutside9 = function (q) {
        var s = String(q || '').split(' — ')[0], m = /(업체|협력사|공급사|제조사|벤더|고객사?|거래선|바이어)\s*(?:쪽|측|님)?\s*(?:(?:에게|한테|께|에|으?로)\s*도?\s*(?:보낼|보내|쓸|써|메일|답장|회신|요청|알리)|메일|글)/.exec(s); if (!m || /메일 초안 고치기/.test(s)) return false;
        return !/(책임|선임|매니저|수석|팀장|부장|이사|님|씨|팀|부서)\s*(에게|한테|께|에)|[가-힣]{2,4}(에게|한테|께)/.test(s.slice(0, m.index));   // "구매팀에 업체에 보낼 …" 은 사내로 가는 메일
    };
    window._qaAllInside9 = function (to) { var E = String(to || '').match(/[\w.+-]+@[\w.-]+/g) || []; return E.length > 0 && E.every(function (e) { return /@([\w-]+\.)*kortek\.(co\.kr|vn|com)$/i.test(e); }); };
    /** 본문 머리에서 부른 사람인데 받는 사람에 없는 이름 — "[가, 나]"·"■ 가 책임"·"1. 가 책임" 같은 줄만 본다 */
    window._qaMissTo9 = function (body, to, cc) {
        var A = []; try { A = (window.AddressBook && window.AddressBook.load && window.AddressBook.load()) || []; } catch (e) { A = []; } if (!A.length) return [];
        var box = (String(to || '') + ',' + String(cc || '')).toLowerCase(), me = String((window.getActiveUserName && window.getActiveUserName()) || ''), out = [], T = /\s*(책임매니저|책임|선임|매니저|수석|팀장|과장|부장|차장|대리|님)/g;
        String(body || '').split('\n').forEach(function (l) { var m = /^\s*(?:\[([^\]]{2,60})\]|[■▶●]\s*(.{2,50})$|\d+[.)]\s*([가-힣]{2,4}\s*(?:책임매니저|책임|선임|매니저|수석|팀장)))/.exec(l); if (!m) return; var h = m[1] || m[2] || m[3], N = h.replace(/\(.*?\)/g, '').split(/[,·、\/]| 및 |\s[—–-]\s/).map(function (x) { return x.replace(T, '').trim(); }).filter(function (x) { return /^[가-힣]{2,4}$/.test(x); }); if (!N.some(function (n) { return A.some(function (p) { return p && p.name === n; }); })) return;
            N.forEach(function (n) { if (n === me || out.indexOf(n) >= 0) return; var E = A.filter(function (p) { return p && p.name === n && p.email; }); if (!E.length && n.length === 2) return; /* '금형'·'영업' 같은 분야 이름 */ if (!E.some(function (p) { return box.indexOf(String(p.email).toLowerCase()) >= 0; })) out.push(n); }); });
        return out;
    };
    /** 고객에게 보내 달라는 말인가 — 사람이 방금 친 말이 있으면 그것만 본다 */
    window._qaToCustomer9 = function (q) {
        var u = window._qaUserAsked, t = u && Date.now() - u.at < 3e5 && u.q ? String(u.q) : String(q || '');
        /* 받는 곳을 영업·사내 부서로 말했으면 '고객한테 알려야 하는 거' 는 무엇에 대한 말이다(부서로 보내는 메일까지 막지 않는다) */ if (/(영업|구매|품질|생산|개발|제품보증|기구|회로|신뢰성)\S{0,4}?(팀|부|쪽)?\s*(에|에게|한테|께|으로)\s*(보낼\s*)?(메일|이메일|확인|부탁|요청|고객\s*(사)?\s*(에게|한테|께)\s*(알려|전달|안내|말해|통보))/.test(t)) return false;
        return /고객\s*(사)?\s*(한테|에게|께|에|쪽|측)|customer|바이어|buyer/i.test(t) && !/사내|팀장|우리\s*팀|담당자?\s*(한테|에게|께)/.test(t.split(/고객\s*(?:사)?\s*(?:한테|에게|께)/)[1] || '') && !/^(사내|팀장)/.test(t.trim());
    };
    /** 바로 앞 답(마지막 사람 말 뒤)에 이 확인 문구가 보이나 — 안 보이면 사람은 다른 글을 보고 있다 */
    window._qaPhraseStale9 = function (ph) {
        var H = (window._ganttQaHistory || []).slice(); while (H.length && H[H.length - 1].role === 'user') H.pop();
        for (var i = H.length - 1; i >= 0 && H[i].role !== 'user'; i--) if (String(H[i].text || '').indexOf('`' + ph + '`') >= 0) return false;
        return true;
    };
    /** 바로 앞 답이 그 초안(메일·간트)을 보여 준 답인가 */
    window._qaDraftShown9 = function (key, id) {
        var H = (window._ganttQaHistory || []).slice(); while (H.length && H[H.length - 1].role === 'user') H.pop();
        for (var i = H.length - 1; i >= 0 && H[i].role !== 'user'; i--) if (H[i][key] === id) return true;
        return false;
    };
    /** 📇 오간 메일의 주소와 글 — 초안을 만드는 자리에서 바로 볼 수 있게 모아 둔다(처음엔 열린 프로젝트와 보관함, 조금 뒤 전체) */
    var DIR9 = null;
    window._qaDirRows9 = function () {
        if (DIR9) return DIR9; var O = [], H = {}, add = function (m) { if (!m || m.approval || !m.sender) return; var k = String(m.date) + m.subject; if (H[k]) return; H[k] = 1; O.push({ d: m.date, f: String(m.sender), t: String(m.to || '') + ',' + String(m.cc || ''), x: (String(m.subject || '') + ' ' + String(m.body2000 || '')).toLowerCase() }); };
        (window.globalData || []).forEach(function (r) { add(r && r._mailRaw); }); try { var C = (window._qaCards ? window._qaCards() : window.TaskInbox.load()) || []; (Array.isArray(C) ? C : Object.keys(C).map(function (k) { return C[k]; })).forEach(function (c) { add(c && c.mailRaw); }); } catch (e) { /* 보관함 없이 */ }
        return O;
    };
    window._qaDirWarm9 = async function () { try { var g = await window._qaSourcesFor('모든 프로젝트 업무'), B = window._qaDirRows9().slice(), H = {}; B.forEach(function (o) { H[o.f + o.x.slice(0, 60)] = 1; }); ((g && g.srcs) || []).forEach(function (s) { (s.gd || []).forEach(function (r) { var m = r && r._mailRaw; if (!m || m.approval || !m.sender) return; var x = (String(m.subject || '') + ' ' + String(m.body2000 || '')).toLowerCase(), k = m.sender + x.slice(0, 60); if (H[k]) return; H[k] = 1; B.push({ d: m.date, f: String(m.sender), t: String(m.to || '') + ',' + String(m.cc || ''), x: x }); }); }); DIR9 = B; } catch (e) { /* 다음 기회 */ } };
    if (typeof setTimeout === 'function' && typeof document !== 'undefined') setTimeout(function () { window._qaDirWarm9(); }, 45000);
    window.QA_OUT_RISK9 = window.QA_OUT_RISK9 || { faults: [['불량', /불량|결함|defect/i], ['변색', /황변|변색|yellow/i], ['빛샘', /빛\s*샘|light\s*leak|bleed/i], ['얼룩·잔사', /무라|\bmura\b|잔사|residue|stain/i], ['밝기 저하', /휘도\s*(가\s*)?(저하|떨어)|(brightness|luminance)[^.]{0,30}(drop|decreas|lower|degrad|reduc)|(drop|decreas|degrad|reduc)[^.]{0,30}(brightness|luminance)/i], ['깨짐·녹음', /깨짐|파손|용융|crack|melt/i], ['시험 불합격', /불합격|\bfail(ed|ure|s)?\b/i]],
        skip: /^(고객|고객사|거래선|협력사|업체|공급사|제조사|벤더|담당|담당자|팀장|팀장님|우리|상대|그쪽|저쪽|거기|여기|모두|다들|팀|분|님|회사|메일|이번|다음|내일|오늘|주|달)$/ };
    /** 🚧 밖으로 나갈 초안의 위험 — 다른 회사 주소, 협력사 글의 고객 이름, 고객과 나눈 적 없는 문제와 사내 생산일. 이미 오간 이야기는 막지 않는다. rows: _qaDirRows9(), cust: { doms, names } */
    window._qaOutRisk9 = function (args, asked, rows, cust) {
        var E = (String(args.to || '').toLowerCase().match(/[\w.+-]+@[\w.-]+/g) || []), inn = function (e) { return /@([\w-]+\.)*kortek\./i.test(e); }, X = E.filter(function (e) { return !inn(e); }), out = []; if (!X.length) return out;
        var txt = String(args.subject || '') + ' \n ' + String(args.body || '').split(/\n[-_]{3,}|\nFrom\s*:/)[0], nz = function (z) { return String(z).toLowerCase().replace(/[^a-z0-9가-힣]/g, ''); }, dom = function (e) { return e.split('@')[1]; };
        var isC = function (e) { var h = dom(e).split('.')[0].replace(/[^a-z0-9]/g, ''); return cust.doms.indexOf(dom(e)) >= 0 || cust.names.some(function (n) { var k = nz(n); return k.length >= 3 && h.indexOf(k) >= 0; }); };
        /* 1. 말한 회사와 주소 */ var m = /([가-힣A-Za-z][가-힣A-Za-z0-9&]{1,14}?)\s*(?:쪽|측)?\s*(?:한테|에게|께|에)\s/.exec(String(asked || '').split(' — ')[0] + ' '), T = m && nz(m[1].replace(/(책임|선임|매니저|이사|부장|차장|과장|대표|님)+$/, ''));
        if (T && T.length >= 3 && !window.QA_OUT_RISK9.skip.test(m[1])) { var A = {}; rows.forEach(function (r) { csplit9(r.f + ',' + r.t).forEach(function (z) { var e = (/[\w.+-]+@[\w.-]+/.exec(z) || [''])[0].toLowerCase(); if (e && !inn(e) && nz(z.replace(e, '')).indexOf(T) >= 0) A[e] = 1; }); }); var K = Object.keys(A); if (K.length && !X.some(function (e) { return A[e] || K.some(function (k) { return dom(k) === dom(e) && !/^(gmail|naver|daum|hanmail|nate|qq|163|outlook|hotmail)\./.test(dom(e)); }); })) out.push('말씀하신 "' + m[1] + '" 의 주소는 ' + K.slice(0, 3).join(', ') + ' 로 보이는데 초안은 ' + X.join(', ') + ' 로 되어 있었습니다'); }
        /* 2. 협력사 글의 고객 이름 */ var V = X.filter(function (e) { return !isC(e); }); if (V.length) { var N = cust.names.filter(function (n) { return n.length >= 3 && !/kortek/i.test(n) && new RegExp('(^|[^A-Za-z])' + n.replace(/[^A-Za-z0-9가-힣 ]/g, '.') + '([^A-Za-z]|$)', 'i').test(txt); }).filter(function (n) { return !rows.some(function (r) { return inn(r.f.toLowerCase()) && V.some(function (e) { return r.t.toLowerCase().indexOf(e) >= 0; }) && r.x.indexOf(n.toLowerCase()) >= 0; }); }); if (N.length) out.push('협력사에 보내는 글에 고객 이름(' + N.slice(0, 3).join(', ') + ')이 있습니다. 전에 그 업체에 이 이름을 알린 메일은 찾지 못했습니다'); }
        /* 3. 고객과 나눈 적 없는 이야기 */ var CU = X.filter(isC); if (CU.length) { var ds = CU.map(dom), Tk = rows.filter(function (r) { return ds.some(function (d) { return (r.f + ',' + r.t).toLowerCase().indexOf('@' + d) >= 0; }); }).map(function (r) { return r.x; }); if (Tk.length) { var F = window.QA_OUT_RISK9.faults.filter(function (k) { return k[1].test(txt) && !Tk.some(function (x) { return k[1].test(x); }); }).map(function (k) { return k[0]; }); if (F.length) out.push('이 고객과 나눈 메일에서 찾지 못한 문제가 들어 있습니다: ' + F.join(', '));
            var P = []; txt.split(/(?<=[.!?])\s+|\n/).forEach(function (z) { if (/production|생산|양산/i.test(z)) (z.match(/\d{1,2}\/\d{1,2}/g) || []).forEach(function (d) { if (P.indexOf(d) < 0 && !Tk.some(function (x) { return x.split(/\n|(?<=[.!?])\s+/).some(function (l) { return l.indexOf(d) >= 0 && /production|생산|양산/.test(l); }); })) P.push(d); }); }); if (P.length) out.push('고객에게 알린 적 없는 생산 날짜(' + P.join(', ') + ')가 들어 있습니다'); } }
        return out;
    };
    /** 글로만 써 준 초안도 같은 눈으로 본다 — 주소가 없으니 누구에게 쓰는 글인지는 물음에서 읽는다. 앞쪽 메모와 뒤쪽 확인 칸은 빼고 제목부터 서명까지만 */
    window._qaProseRisk9 = function (q, t, rows, cust) {
        q = String(q || '').split(' — ')[0]; if (!/메일|답장|회신/.test(q)) return []; var v = /(협력사|업체|공급사|제조사|벤더)/.test(q), c = /고객|거래선|바이어/.test(q); if (v === c) return [];
        t = String(t || ''); var i = t.search(/제목\**\s*[:：]|subject\**\s*[:：]/i); if (i < 0) return []; t = t.slice(i).split(/\n\s*(?:-{3,}|#+\s|\**\s*(?:초안\s*밖|확인|보내기\s*전|말하지\s*않은|남은\s*메일))/)[0].replace(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/g, '$1/$2');
        var to = v ? 'x@vendor.invalid' : 'x@' + (cust.doms[0] || 'none.invalid'); return v ? window._qaOutRisk9({ to: to, body: t }, '', rows, cust) : window._qaOutRisk9({ to: cust.doms.map(function (d) { return 'x@' + d; }).join(','), body: t }, '', rows, cust);
    };
    /** 📇 물음에 적힌 이름의 주소 — 메일 머리의 이름과, "Hi ○○" 로 부르며 보낸 글의 첫 받는 사람(별명)에서. 안 주면 "주소를 못 찾았다" 거나 비슷한 이름으로 바꿨다 */
    /** 앱이 스스로 넣는 약속 — 지시문으로 막아도 '결과는 따로 보내겠다' 가 그대로 나왔다(2026-12-30 실측) → 찾아서 알린다. 고치는 것은 사람이 */
    window._qaVow9 = function (body) { return String(body || '').split(/(?<=[.!?])\s+|\n+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 6 && !/\?$/.test(x) && (/\b(will|shall|'ll)\s+(be\s+)?(\w+ly\s+)?(send|sent|share|shared|provide|provided|follow|submit|submitted|deliver|delivered|update|forward|forwarded|get\s+back)\b/i.test(x) && !/\b(you|your\s+team)\s+(will|shall)\b/i.test(x) || /(보내|공유해?|전달해?|회신|제출해?|알려|안내해?|송부해?)\s*(드리)?겠습니다|(별도로|따로|추후)\s*[^.]{0,14}(보내|공유|전달|송부|안내)[^.]{0,6}(예정|드리|하겠)/.test(x)); }).slice(0, 3).map(function (x) { return x.length > 90 ? x.slice(0, 90) + '…' : x; }); };
    window._qaIsSales9 = function (to, body) { var e = (/[\w.+-]+@[\w.-]+/.exec(String(to || '').toLowerCase()) || [''])[0]; return !!e && /고객[^\n]{0,40}(확인|문의|여쭤|소통|물어)/.test(String(body || '')) && ((window.tabData || {}).addressBook || []).some(function (a) { return a && String(a.email || '').trim().toLowerCase() === e && /영업/.test(a.dept || ''); }); };
    /** 주소 줄을 쉼표로 나눈다(< > 안의 쉼표는 두고) — 정규식 앞보기로 나누면 받는 분이 많은 메일에서 글자 수의 제곱만큼 걸렸다 */
    var csplit9 = function (t) { t = String(t || ''); var O = [], e = t.length, inn = false; for (var i = t.length - 1; i >= 0; i--) { var c = t.charCodeAt(i); if (c === 62) inn = true; else if (c === 60) inn = false; else if (c === 44 && !inn) { O.push(t.slice(i + 1, e)); e = i; } } O.push(t.slice(0, e)); return O.reverse(); };
    window._qaCsplit9 = csplit9;
    /** ⚡ 바깥 주소 목록을 한 번만 만든다 — 답장 초안마다 메일 3,000통을 이름 낱말 수만큼 다시 훑어 화면이 27초 멈췄다(2026-12-30 실측). 결과는 같다 */
    var AX9 = null, addrIx9 = function (rows) {
        if (AX9 && AX9.r === rows && AX9.n === rows.length) return AX9; var C = {}, H = {}, RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
        rows.forEach(function (r) {
            csplit9(r.f + ',' + r.t).forEach(function (z) { if (z.indexOf('@') < 0) return; var e = (RE.exec(z) || [''])[0].toLowerCase(); if (!e || /@([\w-]+\.)*kortek\./.test(e)) return; var k = e + '\n' + z.replace(/<[^>]*>/, '').toLowerCase(); C[k] = (C[k] || 0) + 1; });
            var hd = String(r.x || '').slice(0, 400), N = {}, m, R9 = /\b(?:hi|hello|dear)\s+([a-z0-9_]+)\b/g; while ((m = R9.exec(hd))) N[m[1]] = 1; var K = Object.keys(N); if (!K.length) return;
            var f = (String(r.t || '').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).filter(function (e) { return !/kortek\./i.test(e); })[0]; if (f) K.forEach(function (w) { H[w] = H[w] || Object.create(null); H[w][f.toLowerCase()] = (H[w][f.toLowerCase()] || 0) + 1; });
        });
        AX9 = { r: rows, n: rows.length, L: Object.keys(C).map(function (k) { var i = k.indexOf('\n'); return { e: k.slice(0, i), n: k.slice(i + 1), c: C[k] }; }), H: H }; return AX9;
    };
    window._qaAddrHint9 = function (q, rows) {
        var W = {}, O = []; (String(q || '').split(' — ')[0].match(/[A-Za-z]{3,}|[가-힣]{2,}/g) || []).forEach(function (w) { w = w.replace(/(한테|에게|께서|께|에|님|책임|매니저|팀장)+$/, '').toLowerCase(); if (w.length >= (/[가-힣]/.test(w) ? 2 : 3) && !/^(메일|답장|회신|부탁|요청|확인|고객|업체|협력사|샘플|입고|승인|구매팀|영업팀|개발팀|이사|대표|사장|상무|전무|부장|차장|과장|대리|선임|수석|실장|파트장|담당|담당자|연구원|언제|다시|the|for|mail)$/.test(w)) W[w] = 1; });
        Object.keys(W).forEach(function (w) { var ix = addrIx9(rows), ko = /[가-힣]/.test(w), re = ko ? null : new RegExp('(^|[^a-z])' + w + '([^a-z]|$)'), A = {}, G = /[a-z]/.test(w) && Object.prototype.hasOwnProperty.call(ix.H, w) ? ix.H[w] : {}; ix.L.forEach(function (z) { if (ko ? z.n.indexOf(w) >= 0 : re.test(z.n)) A[z.e] = (A[z.e] || 0) + z.c; });
            var top = function (o) { return Object.keys(o).sort(function (a, b) { return o[b] - o[a]; }); }, a = top(A), g = top(G); if (a.length && a.length <= 5) O.push('- ' + w + ': ' + a.slice(0, 3).map(function (e) { return e + ' (메일 ' + A[e] + '통)'; }).join(', ')); else if (!a.length && g.length && G[g[0]] >= 2 && (!g[1] || G[g[0]] >= 3 * G[g[1]])) O.push('- ' + w + ': ' + g[0] + ' (우리가 "Hi ' + w + '" 로 부르며 보낸 메일 ' + G[g[0]] + '통)'); });
        return O.length ? '[물음에 적힌 이름의 주소 — 앱에 있는 메일에서 찾은 것. 받는 사람은 이것을 먼저 써라]\n' + O.join('\n') : '';
    };
    /** 그 주소가 쓰는 이름들 — 편지함 목록에는 주소 없이 이름만 있어 새 답을 못 알아봤다 */
    window._qaAddrNames9 = function (E, rows) { var o = {}; rows.forEach(function (r) { csplit9(r.f + ',' + r.t).forEach(function (z) { var e = (/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(z) || [''])[0].toLowerCase(), n = z.replace(/<[^>]*>/, '').replace(/["']/g, '').trim().toLowerCase(); if (e && E.indexOf(e) >= 0 && n.length > 1 && n.indexOf('@') < 0) o[n] = 1; }); }); return Object.keys(o); };
    /** 승인을 부탁하는 글을 쓰기 전에 — 그 이야기를 고객이 이미 승인한 글이 있는지 찾는다. 있으면 재료에 싣는다 */
    window._qaCustOk9 = function (q, rows, cust) {
        q = String(q || '').split(' — ')[0]; if (!/(승인|컨펌|확정|approv)/i.test(q) || !/부탁|요청|달라|받/.test(q) || !/메일/.test(q)) return ''; var KE = window.QA_KO_EN9 || {}, X = { '라벨': 'label', '도면': 'drawing', '샘플': 'sample', '포장': 'pack', '로고': 'logo' };
        var W = (q.match(/[가-힣]{2,}|[A-Za-z]{3,}/g) || []).map(function (w) { return w.replace(/(은|는|이|가|을|를|에|로)$/, '').toLowerCase(); }).filter(function (w) { return w.length > 1 && !/^(승인|부탁|요청|메일|고객|고객한테|고객에게|써줘|작성|컨펌|확정|하는|해줘|만들어줘|초안|달라고|받아야)/.test(w); }), al = function (w) { return [w].concat(X[w] || [], KE[w] ? String(KE[w]).toLowerCase().split('|') : []); };
        var T = W.filter(function (w) { return X[w] || KE[w]; }); if (!T.length) return ''; var isC = function (f) { var e = (/@([\w.-]+)/.exec(f) || [])[1]; return e && cust.doms.indexOf(e.toLowerCase()) >= 0; };
        var L = rows.filter(function (r) { return isC(r.f); }).map(function (r) { var own = r.x.split(/\n\s*(?:from|보낸\s*사람)\s*:|-{3,}\s*original|\bon .{8,80} wrote:/)[0], z = own.split(/(?<=[.!?])\s+|\n+/).filter(function (l) { return /\bapprov|승인/.test(l) && !/not\s+approv|need|before|once|until|pending|please|wait|after|승인\s*(전|후|필요|부탁)/.test(l); }); z = z.filter(function (l) { return T.some(function (w) { return al(w).some(function (a) { return l.indexOf(a) >= 0; }); }); })[0] || z[0]; return z && T.some(function (w) { return al(w).some(function (a) { return own.indexOf(a) >= 0; }); }) ? { d: Date.parse(r.d) || 0, f: r.f.replace(/<[^>]*>/, '').replace(/"/g, '').trim(), z: z.trim().slice(0, 240), s: r.x.slice(0, 90) } : null; }).filter(Boolean).sort(function (a, b) { return b.d - a.d; }).slice(0, 5);
        return L.length ? '[고객이 이미 승인한다고 쓴 글 — 부탁하려는 것과 같은 제품·같은 것이면 초안을 쓰지 말고, 첫 줄에 "이미 승인받았습니다" 와 날짜·누가·무엇을 적어라. 일부만 승인됐으면 아직 안 된 것만 부탁하는 글을 써라]\n' + L.map(function (o) { var d = new Date(o.d); return '- ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + o.f + ': "' + o.z + '" (메일: ' + o.s + ')'; }).join('\n') : '';
    };
    window._qaOutCust9 = function () { var D = (window.QA_PROJECT_MAIL || {}).customerDomains || {}, d = [], n = {}; Object.keys(D).forEach(function (k) { n[k] = 1; d = d.concat(D[k]); }); var IX = (window._projectIndexCache || {}).data, P = Array.isArray(IX) ? IX : (IX && IX.projects) || []; P.concat([{ customer: (window.projectMeta || {}).고객사 }]).forEach(function (e) { var c = String((e && e.customer) || '').split('>')[0].trim(); if (c.length >= 3 && !/kortek|코텍|개발업무/i.test(c)) n[c] = 1; }); var K = Object.keys(n).map(function (x) { return x.toLowerCase().replace(/[^a-z0-9]/g, ''); }).filter(function (x) { return x.length >= 3; }), D9 = {}; d.forEach(function (x) { D9[String(x).toLowerCase()] = 1; }); window._qaDirRows9().forEach(function (r) { ((r.f + ',' + r.t).toLowerCase().match(/@[\w.-]+/g) || []).forEach(function (e) { var h = e.slice(1); if (!D9[h] && !/kortek/.test(h) && K.indexOf(h.split('.')[0].replace(/[^a-z0-9]/g, '')) >= 0) D9[h] = 1; }); }); return { doms: Object.keys(D9), names: Object.keys(n) }; };
    window._qaHideCard9 = function (t) { return String(t || '').replace(/(^|[^\d])\d{4}([-\s])[\d*]{4}\2[\d*]{4}\2[\d*]{4}(?!\d)/g, '$1[카드번호 가림]'); };
    window._qaMakeWriteDraft = function (id, rawArgs, context) {
        var tool = window._qaWriteToolById(id);
        if (!tool) return { ok: false, message: '없는 쓰기 도구입니다: ' + id };
        // 💳 붙여 온 원래 글에 카드 번호가 그대로 실렸다 — 밖으로 나갈 초안은 여기 한 곳에서 가린다
        if (rawArgs && window._qaHideCard9) { rawArgs = Object.assign({}, rawArgs); Object.keys(rawArgs).forEach(function (k) { if (typeof rawArgs[k] === 'string') rawArgs[k] = window._qaHideCard9(rawArgs[k]); }); }
        var v = validateWriteArgs(tool, rawArgs);
        if (tool.id === 'gw_mail_send' && rawArgs && rawArgs.body && /regards|sincerely|thank/i.test(rawArgs.body)) { var fx9 = window._qaFixEnSign9(rawArgs.body); if (fx9 !== rawArgs.body) { rawArgs = Object.assign({}, rawArgs, { body: fx9 }); v = validateWriteArgs(tool, rawArgs); } }
        // 받는 사람을 아직 모르는 메일 — 글을 버리고 오류만 보이지 않는다. 발송 확인은 걸지 않는다
        if (tool.id === 'gw_mail_send' && rawArgs && /^[\s,]*(\[[^\]@]*\][\s,]*)+$/.test(String(rawArgs.to || ''))) { rawArgs = Object.assign({}, rawArgs, { to: '' }); v = validateWriteArgs(tool, rawArgs); }
        // 업체·고객에게 보내 달라 했는데 받는 사람이 모두 사내면 발송 초안으로 걸지 않는다 — "발송" 한 마디로 엉뚱한 분께 나간다(2026-12-29 실측)
        var out9 = tool.id === 'gw_mail_send' && !v.error && rawArgs && window._qaToOutside9(context && context.question) && window._qaAllInside9(v.args.to); if (!out9 && tool.id === 'gw_mail_send' && !v.error && rawArgs && v.args.to && window._qaDeptWord9 && window._qaDeptWord9((context && context.question) || '') && !window._qaAllInside9(v.args.to)) out9 = true;   /* '영업에 메일' 인데 사외 주소면 걸지 않는다 — 사내 사정이 밖으로 나간다(2026-12-31 실측) */ if (out9) { rawArgs = Object.assign({}, rawArgs, { to: '' }); v = validateWriteArgs(tool, rawArgs); }
        var rk9 = []; if (tool.id === 'gw_mail_send' && !v.error) { try { var ua9 = window._qaUserAsked; rk9 = window._qaOutRisk9(v.args, ua9 && Date.now() - ua9.at < 3e5 && ua9.q || (context && context.question) || '', window._qaDirRows9(), window._qaOutCust9()); } catch (e) { rk9 = []; } if (rk9.length) { rawArgs = Object.assign({}, rawArgs, { to: '' }); v = validateWriteArgs(tool, rawArgs); } }
        if (v.error && tool.id === 'gw_mail_send' && /: to$/.test(v.error) && rawArgs && String(rawArgs.body || '').trim()) { var old9 = window._qaPendingWrite; if (old9 && old9.id === 'gw_mail_send') window._qaPendingWrite = null; else old9 = null; /* 새 글을 쓰기 시작했으면 앞 메일 초안은 거둔다 */ return { ok: false, letter: true, tool: tool, message: '✍️ **메일 글** — 받는 사람이 비어 있어 아직 보낼 수 없습니다\n\n- 제목: `' + String(rawArgs.subject || '[제목]').replace(/`/g, '') + '`\n- 본문:\n\n' + (window._qaDueFill9 ? window._qaDueFill9(rawArgs.body) : String(rawArgs.body)) + '\n\n' + (old9 ? '앞의 메일 초안(' + String((old9.args || {}).to || '').slice(0, 60) + ')은 거뒀습니다. ' : '') + (rk9.length ? '\n🚧 **보내기 전에 꼭 보세요** — 받는 사람을 비워 두었습니다.\n' + rk9.map(function (x) { return '- ' + x; }).join('\n') + '\n글을 고치시거나, 그대로 괜찮으면 ' : '') + (out9 ? '회사 밖으로 보낼 글인데 받는 사람이 사내 분뿐이라 비웠습니다. ' : '') + '받는 분을 말씀해 주시면(예: "○○ 님한테 보내줘") 발송 초안으로 바꿔 드립니다.' }; }
        if (v.error) return { ok: false, tool: tool, message: v.error };
        // 바로 앞이 글로 써 준 기안이면 카드를 만들지 않는다 — 앞 문서를 틀로 잡고 "지금 열린 프로젝트 값으로 바꿉니다" 라고 해 연장 기안의 날짜와 차수가 넘어가지 않았다(2026-12-30 실측)
        if (/^gw_approval_/.test(tool.id)) { var hs9 = (window._ganttQaHistory || []).filter(function (m) { return m && m.role === 'ai' && !m.pending && !m.rawHtml && String(m.text || '').trim(); }), lt9 = hs9.length ? String(hs9[hs9.length - 1].text) : '', uq9 = String((context && context.question) || (window._qaUserAsked || {}).q || '');
            if (/^\s*📄 \*\*[^\n]*기안 초안/.test(lt9) && !/\d{4}-\d{3}|틀로/.test(uq9)) return { ok: false, tool: tool, message: '위 초안은 앱이 대신 저장하지 못합니다. 그룹웨어에서 그 양식의 새 기안을 열어 붙여 넣고 임시저장해 주세요. ✏️ 표시한 날짜와 차수를 먼저 확인하세요.' }; }
        // 🚪 [2026-12-30 실측] 화면에 글로 보여 준 기안 뒤 "이거 임시저장해줘" 가 '(인자 없음)' 초안이 됐다 — 채울 값도 틀 문서도 없으면 빈 기안이 생긴다
        if (/^gw_approval_(tempsave|copy|compose)$/.test(tool.id) && !Object.keys(v.args || {}).some(function (k) { return String(v.args[k] == null ? '' : v.args[k]).trim(); }) && !Object.keys(rawArgs || {}).some(function (k) { return String(rawArgs[k] == null ? '' : rawArgs[k]).trim(); }))
            return { ok: false, tool: tool, message: '어느 문서를 틀로 쓸지와 채울 값이 없어 기안을 만들지 않았습니다. 화면의 글은 그룹웨어 작성 화면에 붙여 넣어 올리시거나, "RD3-2601-001 틀로 기안 써줘" 처럼 문서번호를 함께 말씀해 주세요.' };
        // 🚪 [2026-12-14 실측] "모레 오후 2시부터 4시까지 비어 있는 회의실" — 묻기만 했는데 AI 가 회의실 예약 초안(assetId 1)을 만들었다. 예약하라는 말이 없으면 예약 초안을 안 만든다
        if (tool.id === 'gw_asset_reserve' && context && context.question && !/예약\s*(해|하|좀|잡|걸|부탁)|잡아|잡을|잡자|등록\s*해|빌려|reserve|book/i.test(String(context.question)))
            return { ok: false, tool: tool, message: '예약하라는 말이 없어 초안을 만들지 않았습니다 — 빈 회의실만 알려 드립니다. 예약하려면 "OO 회의실 모레 14~16시 예약해줘" 처럼 말해 주세요.' };

        if (tool.id === 'gw_mail_send' && window._qaDueFill9 && /\[\[\s*마감표/.test(String(v.args.body || ''))) v.args.body = window._qaDueFill9(v.args.body);
        // [2026-12-07 실측] 전체 답장 초안의 참조(cc)에 내 주소가 들어갔다(지시해도 AI 가 안 뺐다) — 코드가 뺀다
        if (tool.id === 'gw_mail_send' && v.args.cc) {
            var meN = (window.getActiveUserName && window.getActiveUserName()) || '';
            var meE = meN && window._addrFindByName ? ((window._addrFindByName(meN) || {}).email || '') : '';
            if (meE) v.args.cc = String(v.args.cc).split(',').map(function (x) { return x.trim(); })
                .filter(function (x) { return x && x.toLowerCase() !== meE.toLowerCase(); }).join(', ');
        }
        if (tool.id === 'gw_mail_send' && context) {
            var bs9 = window._qaToBoss9(String(context.question || '')), bo9 = window._qaBossOf9(String(context.question || '')); if (bs9 && bo9 === undefined && window._qaAddrHint9(String(context.question || ''), window._qaDirRows9())) bs9 = null;   // 협력사의 "○○○ 이사님" 을 우리 상사로 읽고 초안을 버렸다
            if (bs9 || bo9 !== undefined) { var ld9 = bo9 !== undefined ? bo9 : bs9 === 'leader' ? window._qaMyLeader9() : null; if (ld9) { v.args.to = ld9.email; (context._resolved = context._resolved || {})[ld9.email.toLowerCase()] = 1; } else if (!/@/.test(String((window._qaUserAsked || {}).q || ''))) return { ok: false, tool: tool, message: window._qaAskBoss9() }; }
        }
        // 👥 [2026-12-14 실측] "그 이슈 담당자한테 확인 메일 초안" 의 참조에 메일 스레드 사람 13명이 통째로 들어갔다 —
        //    참조·전체 답장·모두에게를 말하지 않았으면 참조를 비운다(새로 쓰는 확인 메일은 그 사람에게만)
        if (tool.id === 'gw_mail_send' && context && v.args.cc && !/참조|cc\b|전체\s*(답장|회신)|모두(에게|한테)|다\s*같이|관련자/i.test(String(context.question || ''))) v.args.cc = '';
        // 🧾 [2026-12-14 실측] "그 이슈 담당자한테 확인 메일 초안" — 받는 사람에 주소가 아니라 'k' 가 들어가 "지어낸 주소" 경고로 끝났다.
        //    주소가 아닌 받는 사람은 조회 결과·질문에 나온 이름이고 주소록에 한 사람이면 그 주소로 바꾸고, 아니면 이름을 물어본다
        if (tool.id === 'gw_mail_send' && context) {
            var ctxTxt = ''; try { ctxTxt = JSON.stringify(context.steps || []) + ' ' + String(context.question || ''); } catch (e0) { ctxTxt = String(context.question || ''); }
            var unres = [];
            ['to', 'cc'].forEach(function (fk) {
                if (!v.args[fk]) return;
                v.args[fk] = String(v.args[fk]).split(/[,;]/).map(function (x) { return x.trim(); }).filter(Boolean).map(function (x) {
                    if (/@/.test(x)) return x;
                    var nm = x.replace(/\s*(님|씨|매니저|책임|선임|수석|팀장|과장|대리|사원|부장|차장)$/, '');
                    var hit = nm.length >= 2 && ctxTxt.indexOf(nm) >= 0 && window._addrFindByName ? window._addrFindByName(nm) : null;
                    if (hit && hit.email) { (context._resolved = context._resolved || {})[String(hit.email).toLowerCase()] = 1; return hit.email; }
                    if (fk === 'to') unres.push(x);
                    return '';
                }).filter(Boolean).join(', ');
            });
            if (unres.length || !v.args.to) {
                return { ok: false, tool: tool,
                    message: '✉️ 받는 사람을 정하지 못했습니다' + (unres.length ? '(' + unres.join(', ') + ')' : '')
                        + ' — 누구에게 보낼지 이름으로 알려 주세요(예: "조재준한테 확인 메일 초안 써줘"). 보내지 않았습니다.' };
            }
        }
        // 🏢 [2026-12-14 실측] "STELLAR UL 인증 진행 상황 **고객한테** 보낼 메일 초안" — 받는 사람이 포장 협력사(hanmail) 주소였다.
        //    '고객(사)한테·에게' 면 받는 사람 도메인이 그 프로젝트 고객사 이름을 담거나(js/99 QA_PROJECT_MAIL.customerDomains 와 같은 규칙) 막는다
        //    [2026-12-28 실측] 사내 부탁·팀장 보고도 앱이 덧붙인 지시문의 '고객에게' 때문에 막혔다 → 사람이 친 말로만 가리고, 사내·팀장에게 보내는 말이면 안 본다
        if (tool.id === 'gw_mail_send' && context && window._qaToCustomer9(String(context.question || ''))) {
            var pmK = window.projectMeta || {}, cuNm = String(pmK.고객사 || '').split('>')[0].trim(), cuTk = cuNm.toLowerCase().replace(/[^a-z0-9]/g, '');
            var cuDm = (((window.QA_PROJECT_MAIL || {}).customerDomains || {})[cuNm] || []).map(function (x) { return String(x).toLowerCase(); });
            var notCust = String(v.args.to || '').split(/[,;]/).map(function (x) { return x.trim(); }).filter(Boolean).filter(function (x) {
                var dmK = ((x.match(/@([A-Za-z0-9.-]+)/) || [])[1] || '').toLowerCase();
                // 고객 창구인 우리 영업 담당께 고객 확인을 부탁하는 글이면 막지 않는다(2026-12-30 실측 — 고객 담당자의 주소를 모를 때 갈 길이 없었다)
                if (window._qaIsSales9(x, String(v.args.body || ''))) return false;
                return !(dmK && ((cuTk.length >= 2 && dmK.replace(/[^a-z0-9]/g, '').indexOf(cuTk) >= 0) || cuDm.indexOf(dmK) >= 0));
            });
            if (notCust.length) {
                // 이 프로젝트 메일에서 고객사 도메인으로 보낸 사람(많이 보낸 순 5명) — 사람이 고를 수 있게 알려 준다
                var seenC = {};
                (window.globalData || []).forEach(function (r) {
                    var mr = r && r._mailRaw; if (!mr) return;
                    var sd = String(mr.sender || ''), em = (sd.match(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+)/) || []);
                    if (!em[0]) return; var d2 = em[1].toLowerCase();
                    if (!((cuTk.length >= 2 && d2.replace(/[^a-z0-9]/g, '').indexOf(cuTk) >= 0) || cuDm.indexOf(d2) >= 0)) return;
                    var nmC = sd.replace(/<[^>]*>/, '').replace(/["']/g, '').trim() || em[0];
                    var k2 = em[0].toLowerCase(); seenC[k2] = seenC[k2] || { n: 0, nm: nmC }; seenC[k2].n++;
                });
                var tops = Object.keys(seenC).sort(function (a, b) { return seenC[b].n - seenC[a].n; }).slice(0, 5).map(function (k2) { return seenC[k2].nm + (seenC[k2].nm.indexOf(k2) >= 0 ? '' : ' <' + k2 + '>') + ' (메일 ' + seenC[k2].n + '통)'; });
                return { ok: false, tool: tool,
                    message: '✉️ 고객사(' + (cuNm || '?') + ')에 보낼 메일인데 받는 사람 ' + notCust.join(', ') + ' 는 고객사 주소가 아닙니다 — 초안을 만들지 않았습니다.'
                        + (tops.length ? '\n이 프로젝트 메일에서 고객사 쪽으로 오간 사람: ' + tops.join(' · ') + '\n→ "' + Object.keys(seenC).sort(function (a, b) { return seenC[b].n - seenC[a].n; })[0] + ' 한테 … 메일 초안 써줘" 처럼 받는 사람 주소를 적어 주세요.'
                                       : '\n고객 담당자 이름이나 주소를 알려 주세요' + (cuNm ? '(고객사 메일은 보통 ' + cuTk + ' 이 든 도메인)' : '') + '.') };
            }
        }
        if (tool.id === 'gw_mail_send' && context) {
            var known = _qaCollectKnownEmails(context.steps, context.question);
            // 앱에 있는 메일에서 오간 주소는 지어낸 것이 아니다 — 물음에 이름만 적으면 조회가 없어 멀쩡한 글을 막았다
            try { window._qaDirRows9().forEach(function (r) { ((r.f + ',' + r.t).toLowerCase().match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).forEach(function (e) { known[e] = 1; }); }); } catch (e) { /* 조회 결과만으로 본다 */ }
            Object.keys(context._resolved || {}).forEach(function (k) { known[k] = 1; });   // 이름으로 주소록에서 푼 주소
            // [2026-12-28 실측] 방금 확인된 초안을 "이대로 다시" 라고 하니 그 주소를 모르는 주소라고 막았다 → 이미 통과한 초안의 주소는 30분 동안 안다
            if (_okAddr.at && Date.now() - _okAddr.at < 18e5) Object.keys(_okAddr.m).forEach(function (k) { known[k] = 1; });
            var bad = _qaUnknownEmails(v.args.to, known).concat(_qaUnknownEmails(v.args.cc, known));
            if (bad.length) {
                return { ok: false, tool: tool,
                    message: '⚠️ ' + bad.join(', ') + ' — 이 주소는 방금 조회 결과나 질문 어디에도 '
                        + '없습니다(AI가 지어냈을 수 있습니다). 주소록에서 다시 찾아달라고 하거나 '
                        + '정확한 주소를 알려주세요. 보내지 않았습니다.' };
            }
            _okAddr = { at: Date.now(), m: {} }; (String(v.args.to || '') + ' ' + String(v.args.cc || '')).toLowerCase().split(/[\s,;<>]+/).forEach(function (x) { if (/@/.test(x)) _okAddr.m[x] = 1; });
            // 앱 안에서만 쓰는 업무 번호는 받는 사람이 모른다 — 나가는 글에서 뺀다
            ['subject', 'body'].forEach(function (k) { if (v.args[k]) v.args[k] = window._qaDropRowNo9(v.args[k]); });
            // 바깥으로만 나가는 메일의 제목에서 사내 머리말([…팀 의견추가]·[내부])을 뺀다
            if (v.args.subject && !/@kortek\./i.test(String(v.args.to || ''))) v.args.subject = window._qaOutSubject9(v.args.subject, v.args.body);
            if (v.args.body) v.args.body = String(v.args.body).replace(/\[\s*(가능|불가능?|유상|무상|예|아니오|있음|없음|완료|미정|가능\s*여부|[^\]\n]{0,14}\s*(기재|입력|기입))\s*\]/g, '[ ]');   // 빈칸에 답처럼 보이는 말이 들어 있었다
            // 📭 보낼 때마다 반송된 주소 — 참조에서 빼고 뺐다고 적는다. 받는 사람 칸은 건드리지 않고 알리기만
            try { var dd9 = (window._pmAgent && window._pmAgent.deadAddrs && window._pmAgent.deadAddrs()) || []; if (dd9.length) { var cc0 = String(v.args.cc || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean), isD = function (x) { return dd9.some(function (d) { return x.toLowerCase().indexOf(String(d).toLowerCase()) >= 0; }); }, cut0 = cc0.filter(isD); if (cut0.length) { v.args.cc = cc0.filter(function (x) { return !isD(x); }).join(', '); context._dead9 = '참조에서 ' + cut0.join(', ') + ' 를 뺐습니다. 이 주소가 든 메일이 보낼 때마다 반송된 것으로 보입니다'; } else if (isD(String(v.args.to || ''))) context._dead9 = '받는 사람 가운데 전에 반송된 것으로 보이는 주소가 있습니다. 맞는지 보세요'; } } catch (e) { /* 알림만 못 함 */ }
            if (v.args.body) v.args.body = window._qaCleanMail9(v.args.body, window.getActiveUserName && window.getActiveUserName());
        }

        if (tool.exec === 'jiraAssign') {
            var ka = String(v.args.key || '').trim().toUpperCase();
            if (!/^[A-Z][A-Z0-9]{1,9}-\d+$/.test(ka)) return { ok: false, tool: tool, message: 'JIRA 이슈 키 모양이 아닙니다: ' + v.args.key };
            v.args.key = ka; v.args.person = String(v.args.person || '').replace(/(으로|로|에게|님|매니저|책임)$/, '').trim();
        }
        if (tool.exec === 'jiraComment') {
            var kj = String(v.args.key || '').trim().toUpperCase();
            if (!/^[A-Z][A-Z0-9]{1,9}-\d+$/.test(kj)) return { ok: false, tool: tool, message: 'JIRA 이슈 키 모양이 아닙니다: ' + v.args.key };
            v.args.key = kj;
        }
        if (tool.exec === 'setStatus') {
            var prS = _qaPinResolve(v.args.rows);
            if (!prS.ok) return { ok: false, tool: tool, message: prS.message };
            var stS = window._ganttStatusStore ? window._ganttStatusStore(v.args.status) : v.args.status;
            if (!/^(완료|진행|지연|대기)$/.test(String(stS || ''))) return { ok: false, tool: tool, message: '상태는 완료(한 일)·진행(할 일)·지연(막힌 일)·대기(결정·요청) 중 하나여야 합니다: ' + v.args.status };
            v.args.rows = prS.idx.join(','); v.args.status = stS;
            var pinPreview = prS.lines.map(function (l) { return l + ' → ' + (window._ganttStatusLabel ? window._ganttStatusLabel(stS) : stS); });
        }
        if (tool.exec === 'dailyAdd') {
            var prD = _qaPinResolve(v.args.rows);
            if (!prD.ok) return { ok: false, tool: tool, message: prD.message };
            var fd = String(v.args.field || '').toLowerCase();
            fd = /issue|막힌/.test(fd) ? 'issue' : /note|한\s*일|done/.test(fd) ? 'note' : 'next';
            v.args.rows = prD.idx.join(','); v.args.field = fd;
            var fLab = { note: '오늘 한 일', next: '해야 할 일', issue: '막힌 일' }[fd];
            var pinPreview = prD.lines.map(function (l) { return '📔 오늘 일일보고 ← ' + l + ' (' + fLab + ')'; });
        }
        if (tool.exec === 'moveForeign') {
            var prM = _qaPinResolve(v.args.rows);
            if (!prM.ok) return { ok: false, tool: tool, message: prM.message };
            if (prM.idx.length !== 1) return { ok: false, tool: tool, message: '옮기기는 한 번에 한 업무만 합니다.' };
            var vc = window._gfcVerdictCache || {}, vd = vc[prM.idx[0]];   // 판정은 비동기라 미리 구해 둔 것(js/109 가 업무를 보여 줄 때 구한다)
            if (vd === undefined) { if (window._gfcVerdictForRow) window._gfcVerdictForRow(prM.idx[0]); return { ok: false, tool: tool, message: '판정을 계산하고 있습니다 — 몇 초 뒤 같은 요청을 다시 보내 주세요.' }; }
            if (!vd) return { ok: false, tool: tool, message: '이 업무는 메일 판정상 다른 프로젝트 업무로 확정되지 않습니다(사람이 배치했거나·상태를 바꿨거나·두 곳 다 언급) — 옮기지 않습니다.' };
            v.args.rows = String(prM.idx[0]); v.args.key = vd.key; v.args.to = vd.target;
            var pinPreview = prM.lines.map(function (l) { return '🚚 ' + l + ' → ' + vd.target + ' (근거: ' + vd.basis + (vd.reason ? ' · ' + String(vd.reason).slice(0, 80) : '') + ')'; });
        }
        if (tool.exec === 'deleteRow') {
            var prX = _qaPinResolve(v.args.rows);
            if (!prX.ok) return { ok: false, tool: tool, message: prX.message };
            v.args.rows = prX.idx.join(',');
            var gX = window.globalData, nKids = 0;
            prX.idx.forEach(function (ri) { var lv = gX[ri]._level; for (var j = ri + 1; j < gX.length && gX[j] && gX[j]._level > lv; j++) nKids++; });
            var pinPreview = prX.lines.map(function (l) { return '🗑 ' + l; }).concat(nKids ? ['(하위 업무 ' + nKids + '개도 같이 지워집니다)'] : []);
        }
        if (tool.exec === 'pinAlarm') {
            var pr = _qaPinResolve(v.args.rows);
            if (!pr.ok) return { ok: false, tool: tool, message: pr.message };
            v.args.rows = pr.idx.join(',');
            v.args.on = (/^off$/i.test(String(v.args.on || ''))) ? 'off' : 'on';
            var pinPreview = pr.lines;
        }
        if (tool.exec === 'approvalCompose') var pinPreview = composePreview(v.args, context && context.steps, context && context.question);
        var nonce = 'w' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
        var draft = {
            ok: true, id: tool.id, tool: tool, args: v.args, notes: v.notes || [],
            nonce: nonce, blocked: (tool.verified !== 'live'), preview: (typeof pinPreview !== 'undefined' ? pinPreview : null),
            at: Date.now()
        };
        if (context && context._dead9) draft.notes = draft.notes.concat([context._dead9]);
        if (tool.id === 'gw_mail_send' && window._qaAwbNote9) { var an9 = window._qaAwbNote9(v.args.body); if (an9) draft.notes = draft.notes.concat([an9]); }
        if (/^(setStatus|dailyAdd|moveForeign|deleteRow|pinAlarm)$/.test(tool.exec || '')) draft.pin = window._qaRowPin9(String(v.args.rows).split(',').map(Number));
        window._qaPendingWrite = draft;      // 실행기는 이 nonce만 받아들인다
        return draft;
    };

    // 확인 카드에 보여줄 텍스트 — **값을 그대로** 보여준다(요약하지 않는다)
    window._qaWriteDraftText = function (draft) {
        if (draft && draft.letter) return draft.message;
        if (!draft || !draft.ok) return '⚠️ ' + ((draft && draft.message) || '초안을 만들지 못했습니다.');
        var t = draft.tool;
        var lines = ['✍️ **' + t.title + '** ' + window._t('초안', 'draft')];
        lines.push('');
        (t.params || []).forEach(function (p) {
            var v = draft.args[p.name];
            if (v === undefined || v === '') return;
            // 🐛 [2026-10-27 실사용 제보] rows 타입(days 등 객체 배열)을 그냥 문자열에 이어 붙이면
            //    JS가 배열을 통째로 toString() 해서 "[object Object]"만 보인다 — 사람이 확인해야
            //    할 초안 화면에서 실제로 뭐가 채워질지 안 보이는 상태였다. 배열/객체는 JSON으로 편다.
            var shown = (p.type === 'rows' || (v && typeof v === 'object'))
                      ? JSON.stringify(v) : v;
            lines.push('- ' + p.name + ': `' + shown + '`');
        });
        if (!Object.keys(draft.args).length) lines.push('- (인자 없음)');
        if (draft.preview && draft.preview.length) { lines.push(''); lines.push(t.exec === 'approvalCompose' ? '이렇게 준비합니다:' : '대상 업무:'); draft.preview.forEach(function (x) { lines.push('- ' + x); }); }
        if (draft.info) { lines.push(''); lines.push('📨 ' + draft.info); }
        if (draft.notes && draft.notes.length) {
            lines.push('');
            lines.push('⚠️ ' + draft.notes.join(' / '));
        }
        lines.push('');
        if (draft.blocked) {
            lines.push('🚧 ' + window._t('이 기능은 아직 **실행할 수 없습니다**.', 'This action is not executable yet.'));
            lines.push('> ' + (t.pendingWhy || '요청 본문이 미확정입니다.'));
        } else {
            if (t.id === 'gw_mail_send' && window._qaSentClaim9) { var sc9 = window._qaSentClaim9(draft.args.body); if (sc9) lines.push(sc9.trim()); }
            if (t.id === 'gw_mail_send') { var vw9 = window._qaVow9(draft.args.body); if (vw9.length) lines.push('⚠️ 이 초안에는 내가 하겠다고 하는 약속이 있습니다: ' + vw9.map(function (x) { return '"' + x + '"'; }).join(', ') + ' — 그럴 계획이 없으면 지우고 보내세요.'); }
            if (t.id === 'gw_mail_send' && window._qaAwayNote9) { var aw9 = window._qaAwayNote9(draft.args.to); if (aw9) lines.push(aw9); }
            if (t.id === 'gw_mail_send') { var ms9 = window._qaMissTo9(draft.args.body, draft.args.to, draft.args.cc); if (ms9.length) lines.push('⚠️ 본문에 이름이 있지만 받는 사람에는 없는 분: ' + ms9.join(', ') + ' — 주소를 확인해 주세요.'); }
            lines.push('되돌리기: ' + (t.undoNote || '정보 없음'));
            if (t.confirmPhrase) {
                lines.push('');
                lines.push('⚠️ ' + window._t('되돌릴 수 없는 작업입니다. 실행하려면 ', 'This cannot be undone. To proceed, type ')
                           + '`' + t.confirmPhrase + '`' + window._t('라고 입력해주세요.', '.'));
            }
        }
        return lines.join('\n');
    };

    // ── 실행 (nonce 필수) ────────────────────────────────────────────
    window._qaExecWriteDraft = async function (nonce, confirmText) {
        var d = window._qaPendingWrite;
        if (!d || !d.ok || d.nonce !== nonce) {
            return { ok: false, message: '확인 대상 초안을 찾지 못했습니다(이미 실행했거나 만료됨).' };
        }
        var t = d.tool;
        window._qaPendingWrite = null;                 // 재실행 방지 — 먼저 비운다
        if (t.verified !== 'live') {
            return { ok: false, id: t.id, message: '아직 실행할 수 없는 기능입니다: ' + (t.pendingWhy || '') };
        }
        if (t.confirmPhrase && String(confirmText || '').trim() !== t.confirmPhrase) {
            return { ok: false, id: t.id,
                     message: '확인 문구가 일치하지 않아 중단했습니다(필요: "' + t.confirmPhrase + '").' };
        }
        if (/^(setStatus|dailyAdd|moveForeign|deleteRow|pinAlarm)$/.test(t.exec || '')) { var up9 = window._qaRowUnpin9(d.pin, t.exec === 'deleteRow'); if (!up9.ok) return { ok: false, id: t.id, args: d.args, message: up9.message }; d.args = Object.assign({}, d.args, { rows: up9.idx.join(',') }); }
        // 로그인 선검사 — 읽기(js/40)와 같은 게이트를 쓴다. 끊겨 있으면 저장된 계정으로
        // **1회만** 자동 로그인한다(재시도 금지 가드는 게이트 안에 있다 — CLAUDE.md).
        var gate = (t.requires === 'insa') ? window._insaEnsureLogin
                 : (t.requires === 'gw') ? window._gwEnsureLogin : null;
        if (gate) {
            var g = await gate();
            if (!g || g.ok === false) {
                return { ok: false, id: t.id,
                         message: (g && g.message) || '로그인이 되어 있지 않아 중단했습니다.' };
            }
        }

        var r;
        try {
            if (t.exec === 'jiraAssign') {
                var du = await fetch('http://127.0.0.1:5000/jira/users?q=' + encodeURIComponent(d.args.person)).then(function (x) { return x.json(); }).catch(function () { return null; });
                var us = (du && Array.isArray(du.users)) ? du.users : [];
                var ex = us.filter(function (u) { return String(u.displayName || '').replace(/\s+/g, '') === d.args.person.replace(/\s+/g, '') || String(u.name || '') === d.args.person; });
                if (ex.length !== 1) r = { ok: false, id: t.id, args: d.args, message: 'JIRA 사용자에서 "' + d.args.person + '" 를 정확히 한 명으로 찾지 못했습니다(' + (ex.length ? ex.length + '명: ' + ex.map(function (u) { return u.displayName + '(' + u.name + ')'; }).join(', ') : (us.length ? '비슷한 이름 ' + us.slice(0, 5).map(function (u) { return u.displayName; }).join(', ') : '없음')) + ') — 바꾸지 않았습니다.' };
                else {
                    var dj2 = await fetch('http://127.0.0.1:5000/jira/issue/' + encodeURIComponent(d.args.key), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { assignee: { name: ex[0].name } } }) })
                        .then(function (x) { return x.json(); }).catch(function (e) { return { ok: false, message: String(e && e.message || e) }; });
                    r = (dj2 && dj2.ok !== false) ? { ok: true, id: t.id, args: d.args, data: { message: d.args.key + ' 담당자를 ' + ex[0].displayName + '(' + ex[0].name + ') 로 바꿨습니다.' } }
                        : { ok: false, id: t.id, args: d.args, message: (dj2 && dj2.message) || '담당자를 바꾸지 못했습니다.' };
                }
            } else if (t.exec === 'jiraComment') {
                var dj = await fetch('http://127.0.0.1:5000/jira/issue/' + encodeURIComponent(d.args.key) + '/comment', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: d.args.body })
                }).then(function (x) { return x.json(); }).catch(function (e) { return { ok: false, message: String(e && e.message || e) }; });
                r = (dj && dj.ok !== false) ? { ok: true, id: t.id, args: d.args, data: { message: d.args.key + ' 에 댓글을 달았습니다(JIRA 탭 상세 창에서 고치거나 지울 수 있습니다).' } }
                                            : { ok: false, id: t.id, args: d.args, message: (dj && dj.message) || '댓글을 달지 못했습니다.' };
            } else if (t.exec === 'moveForeign') {
                if (!window.ganttForeignCleanup) r = { ok: false, id: t.id, args: d.args, message: '옮기기 기능을 불러오지 못했습니다.' };
                else {
                    var ok0 = {}; ok0[d.args.key] = 1;
                    var resM = await window.ganttForeignCleanup({ force: true, onlyKeys: ok0 });
                    r = (resM && resM.removed) ? { ok: true, id: t.id, args: d.args, data: { message: d.args.to + ' 로 옮기고 이 프로젝트에서 뺐습니다(Ctrl+Z 로 되돌리기).' } }
                        : { ok: false, id: t.id, args: d.args, message: '옮기지 못했습니다' + (resM && resM.failed ? '(그 프로젝트에 쓰기 실패)' : (resM && resM.skipped ? ' — ' + Object.keys(resM.skipped).join(', ') : '')) + '.' };
                }
            } else if (t.exec === 'deleteRow') {
                var prX2 = _qaPinResolve(d.args.rows);
                if (!prX2.ok) r = { ok: false, id: t.id, args: d.args, message: prX2.message };
                else {
                    var g2 = window.globalData, del2 = {};
                    prX2.idx.forEach(function (ri) { del2[ri] = 1; var lv = g2[ri]._level; for (var j = ri + 1; j < g2.length && g2[j] && g2[j]._level > lv; j++) del2[j] = 1; });
                    var ix2 = Object.keys(del2).map(Number).sort(function (a2, b2) { return a2 - b2; });
                    for (var k2 = ix2.length - 1; k2 >= 0; k2--) g2.splice(ix2[k2], 1);
                    window._selectedRows = new Set();
                    if (typeof window.logChange === 'function') try { window.logChange(ix2[0], -1, '행 삭제', 'AI 문답에서 ' + ix2.length + '개 삭제'); } catch (e5) { /* 기록 실패 무시 */ }
                    if (window.recalculateSchedules) window.recalculateSchedules();
                    r = { ok: true, id: t.id, args: d.args, data: { message: '간트에서 ' + ix2.length + '개 행을 삭제했습니다(Ctrl+Z 로 되돌리기).' } };
                }
            } else if (t.exec === 'dailyAdd') {
                var prA = _qaPinResolve(d.args.rows);
                if (!prA.ok || !window.dailyAddItems) r = { ok: false, id: t.id, args: d.args, message: (prA && prA.message) || '일일보고 기능을 불러오지 못했습니다.' };
                else {
                    var ciA = window.colIdx || {}, pm = window.projectMeta || {};
                    var listA = prA.idx.map(function (i) {
                        var row = window.globalData[i], nm = window._qaRowNameOf ? window._qaRowNameOf(row, ciA) : String(i);
                        var c = ciA.content >= 0 ? String(row[ciA.content] || '') : '', tg = function (k) { var x = new RegExp('\\[' + k + '\\]\\s*([^\\[]+)').exec(c); return x ? x[1] : ''; }, mc = { core: tg('핵심내용'), todo: tg('To do'), problem: tg('문제점') };
                        var txt = d.args.text || (mc && (d.args.field === 'issue' ? (mc.problem || mc.core) : d.args.field === 'next' ? (mc.todo || mc.core) : mc.core)) || '';
                        var it = { name: nm, project: pm.프로젝트명 || pm.모델명 || '', cat: window._normalizeWbsDiscipline ? window._normalizeWbsDiscipline(row._담당구분 || '') : (row._담당구분 || '') };
                        it[d.args.field] = String(txt).replace(/\s+/g, ' ').trim().slice(0, 300);
                        return it;
                    });
                    try {
                        var rA = await window.dailyAddItems(listA);
                        r = { ok: true, id: t.id, args: d.args, data: { message: '오늘(' + rA.date + ') 일일보고에 ' + rA.added + '건을 넣었습니다' + (rA.filled ? ' · 빈 칸 ' + rA.filled + '개 채움' : '') + (rA.added || rA.filled ? '' : ' — 이미 같은 업무가 있고 칸도 차 있어 바꾼 것이 없습니다') + '(일일 보고 창에서 고칠 수 있습니다).' } };
                    } catch (eA) { r = { ok: false, id: t.id, args: d.args, message: '일일보고에 넣지 못했습니다: ' + (eA && eA.message || eA) }; }
                }
            } else if (t.exec === 'setStatus') {
                var pr3 = _qaPinResolve(d.args.rows);
                if (!pr3.ok || !window.setSelectedRowsStatus) r = { ok: false, id: t.id, args: d.args, message: (pr3 && pr3.message) || '상태 바꾸기 기능을 불러오지 못했습니다.' };
                else {
                    var keep = window._selectedRows;
                    window._selectedRows = new Set(pr3.idx);
                    var okS = false; try { okS = window.setSelectedRowsStatus(d.args.status); } finally { window._selectedRows = keep || new Set(); if (window.paintRowSelection) try { window.paintRowSelection(); } catch (e4) { /* 화면만 */ } }
                    r = okS ? { ok: true, id: t.id, args: d.args, data: { message: '상태를 ' + (window._ganttStatusLabel ? window._ganttStatusLabel(d.args.status) : d.args.status) + ' 로 바꿨습니다(하위 포함, Ctrl+Z 로 되돌리기).\n' + pr3.lines.join('\n') } }
                            : { ok: false, id: t.id, args: d.args, message: '이미 그 상태이거나 바꿀 수 없었습니다.' };
                }
            } else if (t.exec === 'pinAlarm') {
                var pr2 = _qaPinResolve(d.args.rows);
                if (!pr2.ok) r = { ok: false, id: t.id, args: d.args, message: pr2.message };
                else {
                    var onV = d.args.on !== 'off', gd = window.globalData;
                    pr2.idx.forEach(function (i) { gd[i]._알림 = onV; });
                    if (window.logChange) try { window.logChange(pr2.idx[0], -1, '알림 설정', (onV ? '알림 켜짐' : '알림 꺼짐') + ' (AI 문답 ' + pr2.idx.length + '건)'); } catch (e0) { /* 기록 실패는 무시 */ }
                    if (window.pushUndoSnapshot) try { window.pushUndoSnapshot(); } catch (e1) { /* 되돌리기 지점 실패 무시 */ }
                    pr2.idx.forEach(function (i) { if (window._patchPinRowDom) try { window._patchPinRowDom(i); } catch (e2) { /* 화면만 */ } });
                    if (window.applyFilters) try { window.applyFilters(); } catch (e3) { /* 화면만 */ }
                    var ap = document.getElementById('tab-alarm');
                    if (ap && ap.classList.contains('active') && window.renderAlarmTab) window.renderAlarmTab();
                    r = { ok: true, id: t.id, args: d.args, data: { message: '핀셋 알람 ' + (onV ? '켬' : '끔') + ' ' + pr2.idx.length + '건 — 알람 탭 규칙대로 알립니다.\n' + pr2.lines.join('\n') } };
                }
            } else if (t.exec === 'approvalDraft') {
                r = { ok: false, message: '이 도구는 기존 기안 흐름(04h)에서 실행합니다.' };
            } else if (t.exec === 'approvalCompose') {
                // ⚠️ 여기서 바로 쓰지 않는다 — **칸마다 출처를 보여주는 확인 화면**을 열고,
                //    사람이 눌러야 임시저장된다(js/46). 값이 틀린 채 결재선을 타고 올라가는 게 제일 위험하다.
                if (!window.apvComposeFrom) {
                    r = { ok: false, message: '기안 작성 기능을 불러오지 못했습니다(js/46).' };
                } else {
                    window.apvComposeFrom((d.args || {}).docNum, { docId: (d.args || {}).docId });
                    r = { ok: true, id: t.id, args: d.args,
                          data: { opened: true, message: '확인 화면을 열었습니다 — 칸을 확인하고 [이대로 임시저장]을 누르세요.' } };
                }
            } else {
                var res = await window._withTimeout(fetch(BACKEND + t.path, {
                    method: t.method || 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(d.args)
                }), 120000, '실행 시간 초과: ' + t.id);
                var j = await res.json();
                r = (j && j.ok !== false)
                    ? { ok: true, id: t.id, args: d.args, data: j }
                    : { ok: false, id: t.id, args: d.args, message: (j && j.message) || ('HTTP ' + res.status) };
            }
        } catch (e) {
            r = { ok: false, id: t.id, args: d.args, message: (e && e.message) ? e.message : String(e) };
        }
        if (window._qaLogToolCall) window._qaLogToolCall('[WRITE] ' + t.id, r);
        return r;
    };

    // AI가 내놓는 쓰기 제안 태그 — 읽기의 `[[TOOL:...]]`과 **구분**한다
    var WRITE_RE = /\[\[\s*WRITE\s*:\s*([A-Za-z0-9_]+)\s*(\{[\s\S]*?\})?\s*\]\]/g;

    window._qaParseWriteCalls = function (text) {
        var out = [], m;
        WRITE_RE.lastIndex = 0;
        while ((m = WRITE_RE.exec(String(text || '')))) {
            var args = {};
            if (m[2]) { try { args = JSON.parse(m[2]); } catch (e) { args = {}; } }
            out.push({ id: m[1], args: args });
            if (out.length >= 1) break;      // 쓰기는 한 턴에 **하나만**
        }
        return out;
    };

    // 프롬프트에 실을 쓰기 도구 설명 — 실행 가능한 것만 보여준다.
    // ⚠️ 'pending'은 AI에게 아예 알려주지 않는다. 제안해도 실행이 막혀 있어
    //    "해준다고 했는데 안 된다"는 경험만 만든다.
    window._qaWriteToolsSpec = function () {
        var usable = (window.QA_WRITE_TOOLS || []).filter(function (t) { return t.verified === 'live'; });
        if (!usable.length) return '';
        return usable.map(function (t) {
            var ps = (t.params || []).map(function (p) {
                return p.name + '(' + p.type + (p.req ? ', 필수' : '') + ') — ' + p.desc;
            });
            return '- `' + t.id + '` : ' + t.title + ' — ' + t.desc
                 + (ps.length ? '\n    인자: ' + ps.join(' / ') : '');
        }).join('\n');
    };

    // 사용자가 "뭘 쓸 수 있나" 물을 때 보여줄 현황(막힌 것도 사유와 함께 정직하게)
    window._qaWriteStatusText = function () {
        var rows = (window.QA_WRITE_TOOLS || []).map(function (t) {
            var mark = t.verified === 'live' ? '✅ 사용 가능' : '🚧 미확정';
            return '- ' + mark + ' **' + t.title + '**'
                 + (t.verified === 'live' ? '' : ' — ' + (t.pendingWhy || ''));
        });
        return rows.join('\n');
    };
})();
