// 🚨 일일보고 "자동 적립"이 엉뚱한 간트 업무를 담던 버그 (2026-11-30, 재발)
//
//     node tests/daily-accrue-rowname-collision.test.js
//
// 신고: "아무 것도 안 했는데 gantt 업무를 가져와서 일일 보고 자동 기입해버리는 버그 또 터졌음"
//        — 화면: 오늘(2026-11-30) 보고에 LNW_STELLAR32 프로젝트의 AWARD·SUBMIT QUOTE·
//        REVIEW QUOTE·CONFORMATION SPEC·Q&A·INITIAL SPEC(CUSTOMER) 6건이 '기간'엔 2~3월
//        날짜가 찍힌 채 저절로 담겨 있었다.
//
// 근본 원인: js/59 `dailyAccrueTouched`(프로젝트를 저장할 때마다 "오늘 내가 손댄 업무"를
//   changeLogs 에서 찾아 자동으로 담는 기능)는 `changeLogs[].rowName`을 **No. 칸 값**으로
//   믿고 `byNo[no]`로 그 행을 되찾는다. 그런데 범용 편집 기록기 `logChange`(js/04i, 거의
//   모든 칸 편집이 지나는 곳)는 **가상 스크롤로 화면 밖에 있는 행**(`<tr data-lazy>` 자리
//   표시, `.no-td` 가 없음)을 편집하면 No. 를 못 읽어 **그냥 배열 인덱스**를 rowName 으로
//   남겼다 — colName 은 '상태'·'핵심내용' 같은 평범한 값이라 기존 스킵 목록
//   (`DAILY_TOUCH_SKIP_COLS`, '행 조작'·'일정 재계산'·'일정 고정' 전용)에 안 걸린다.
//   그 인덱스가 **우연히 프로젝트의 작은 No. 값과 같으면**(보통 맨 처음 만든 업무들이
//   작은 번호다) `byNo` 가 전혀 안 건드린 그 업무를 "오늘 손댄 업무"로 오인해 담는다.
//
// 고친 내용:
//   1) `logChange` 가 No. 를 **데이터에서 먼저** 구한다(DOM 의 `.no-td` 보다 믿을 만하다 —
//      가상 스크롤에 안 걸린다). 그래도 못 구하면 인덱스로 때우되 `rowNameIsIndex:true` 로
//      표시한다(추측했다는 사실을 숨기지 않는다).
//   2) `scanOne`(js/59, 자동 적립의 판정부)이 colName 스킵 목록뿐 아니라
//      `rowNameIsIndex` 표시도 본다 — 어떤 colName 이든 상관없이 건너뛴다.
//
// 가짜는 없음(CLAUDE.md "고쳤다"의 정의) — `logChange`(js/04i)·`scanOne`(js/59) **둘 다
// 진짜 소스를 그대로** 자른다. DOM 은 최소 스텁(`document.querySelector`)만 — 가상 스크롤
// 자리표시(`<tr>` 는 있는데 `.no-td` 가 없음)와, 아예 못 찾는 경우(`null`)를 둘 다 본다.
'use strict';
const fs = require('fs');
const path = require('path');

let pass = 0, fail = 0;
function check(name, ok, why) {
    if (ok) { pass++; console.log('  ✅ ' + name); }
    else { fail++; console.log('  ❌ ' + name + (why ? ' — ' + why : '')); }
}

const SRC_04I = fs.readFileSync(path.join(__dirname, '..', 'js', '04i-core-app-upload-utils-4.js'), 'utf8');
const SRC_59 = fs.readFileSync(path.join(__dirname, '..', 'js', '59-daily-report.js'), 'utf8');

function logChangeSrc() {
    const s = SRC_04I.indexOf('function logChange(');
    const e = SRC_04I.indexOf('\n    }', s) + '\n    }'.length;
    return SRC_04I.slice(s, e);
}
function scanOneSrc() {
    const s = SRC_59.indexOf('function scanOne(');
    const e = SRC_59.indexOf('\n    }', SRC_59.indexOf('return out;', s)) + '\n    }'.length;
    return SRC_59.slice(s, e);
}

/** 매번 깨끗한 전역 환경 — logChange 와 scanOne 둘 다 window(=global) 를 거친다. */
function freshGlobals(opts) {
    global.window = global;
    global.DAILY_TOUCH_SKIP_COLS = ['행 조작', '일정 재계산', '일정 고정'];
    global.globalData = opts.rows;
    global.colIdx = opts.colIdx;
    global.changeLogs = [];
    global.currentUserName = '박용훈';
    global.document = { querySelector: opts.querySelector || function () { return null; } };
    // scanOne 이 바깥에서 쓰는 보조 함수 — 이 시나리오에서 쓰는 건 이 넷뿐이다(실제 js/59 의
    // myNames/rowName/catOf/isMine 과 같은 신호를 내지만, 명단·간트 전역을 끌어오지 않게 최소로 둔다).
    global.myNames = function () { return { '박용훈': 1 }; };
    global.rowName = function (row) { return row[opts.nameCol == null ? 1 : opts.nameCol]; };
    global.catOf = function () { return ''; };
    global.isMine = function () { return false; };
    // eval 로 선언한 function 은 이 함수의 지역 스코프에만 생겨서(Node 모듈 — 브라우저 전역
    //    스코프와 다르다) 호출부에서 안 보인다. 같은 eval 안에서 global 에 직접 걸어 둔다.
    eval(logChangeSrc() + '\nglobal.logChange = logChange;');
    eval(scanOneSrc() + '\nglobal.scanOne = scanOne;');
}

function todayYmd() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// ── 시나리오 1: 신고 그대로 재현 — 화면 밖(가상 스크롤 자리표시) 행을 편집하면, 그 배열
//    인덱스가 우연히 다른 업무의 No. 값과 같을 때 그 "다른 업무"가 잘못 담긴다 ──
(function () {
    freshGlobals({
        rows: [
            ['No.', '업무', '상태'],
            ['1', 'AWARD', '진행'],
            ['2', 'SUBMIT QUOTE', '진행'],
            ['99', '전혀 무관한 다른 업무', '진행'],   // 배열 인덱스 3, 실제로 오늘 고친 행(화면 밖)
            ['4', 'CONFORMATION SPEC', '진행'],
            ['5', 'Q&A', '진행'],
            ['6', 'INITIAL SPEC(CUSTOMER)', '진행'],
            ['3', 'REVIEW QUOTE', '진행'],             // No.="3" — 안 건드렸는데 인덱스 3 과 우연히 같다
        ],
        colIdx: { no: 0 },
        // 가상 스크롤 자리표시: <tr> 은 있지만 .no-td 가 없다(화면 밖이라 안 그려짐)
        querySelector: function (sel) {
            return sel.indexOf('tr[data-row-index="3"]') !== -1 ? { querySelector: function () { return null; } } : null;
        }
    });
    window.logChange(3, 2, '대기', '진행');
    const out = window.scanOne({ rows: globalData, ci: colIdx, meta: {}, members3: [], logs: changeLogs, project: 'TEST' }, todayYmd());
    const names = out.touched.map(function (t) { return t.name; });
    check('실제로 고친 업무("전혀 무관한 다른 업무")가 담긴다', names.indexOf('전혀 무관한 다른 업무') !== -1);
    check('안 건드린 "REVIEW QUOTE"는 담기지 않는다(옛 버그 재현 금지)', names.indexOf('REVIEW QUOTE') === -1);
    check('rowName 이 배열 인덱스가 아니라 데이터의 진짜 No.("99")로 적힌다', changeLogs[0].rowName === '99');
    check('rowNameIsIndex 는 false(제대로 구했다는 뜻)', changeLogs[0].rowNameIsIndex === false);
})();

// ── 시나리오 2: No. 칸이 아예 없는 프로젝트(colIdx.no === -1) + DOM 에도 없음 — 정말
//    못 구하면 추측하지 않고 아무것도 안 담는다(CLAUDE.md "못 찾으면 담지 않는다") ──
(function () {
    freshGlobals({
        rows: [
            ['업무', '상태'],
            ['AWARD', '진행'],
            ['SUBMIT QUOTE', '진행'],
            ['REVIEW QUOTE', '진행'],   // 배열 인덱스 3, 실제로 오늘 고친 행
        ],
        colIdx: { no: -1 },
        nameCol: 0,
        querySelector: function () { return null; }
    });
    window.logChange(3, 1, '대기', '진행');
    check('No. 를 못 구하면 rowNameIsIndex=true 로 표시한다', changeLogs[0].rowNameIsIndex === true);
    const out = window.scanOne({ rows: globalData, ci: colIdx, meta: {}, members3: [], logs: changeLogs, project: 'TEST' }, todayYmd());
    check('정말 못 구했을 땐 아무 업무도 안 담는다(추측 금지)', out.touched.length === 0);
})();

// ── 시나리오 3: 화면 안에 있는(정상 DOM) 행 편집은 그대로 정확히 담긴다(동작 불변) ──
(function () {
    freshGlobals({
        rows: [
            ['No.', '업무', '상태'],
            ['1', 'AWARD', '진행'],
            ['7', '화면에 보이는 업무', '진행'],
        ],
        colIdx: { no: 0 },
        querySelector: function (sel) {
            if (sel.indexOf('tr[data-row-index="2"]') === -1) return null;
            return { querySelector: function (s2) {
                if (s2 !== '.no-td') return null;
                return { querySelector: function (s3) { return s3 === '.row-num-span' ? null : null; }, textContent: '7' };
            } };
        }
    });
    window.logChange(2, 2, '대기', '진행');
    check('화면에 있는 행은 DOM 에서 읽은 No.("7")를 그대로 쓴다', changeLogs[0].rowName === '7' && changeLogs[0].rowNameIsIndex === false);
    const out = window.scanOne({ rows: globalData, ci: colIdx, meta: {}, members3: [], logs: changeLogs, project: 'TEST' }, todayYmd());
    check('그 업무가 정확히 담긴다', out.touched.map(function (t) { return t.name; }).indexOf('화면에 보이는 업무') !== -1);
})();

console.log('\n통과 ' + pass + ' · 실패 ' + fail);
process.exitCode = fail ? 1 : 0;
