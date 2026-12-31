/* 🔀 js/57-storage-adapter.js 의 **조용히 틀리기 쉬운 부분**만 단독 검증
   (node tests/storage-adapter.test.js)

왜 있나: 어댑터가 하는 일은 "Drive 말을 NAS 말로 옮기는 것"이다. 여기서 틀리면
  오류가 나는 게 아니라 **엉뚱한 파일을 읽거나 조건을 덜 걸고 전건을 돌려준다** —
  조용한 오답이고, 사람이 눈치채기까지 오래 걸린다. 그래서 번역기(id 인코딩·q 파서·
  multipart 파서·Drive 응답 모양)를 NAS 도 백엔드도 브라우저도 없이 여기서 돌린다.

⚠️ 이 검증이 통과해도 **앱이 NAS 로 돌아간다는 증거는 아니다.** 번역기만 본 것이다.
   연결부(fetch 가로채기 → 백엔드 라우트 → NAS)는 브라우저에서 돌려야 한다
   → tests/storage-adapter.browser.js
   (2026-10-29 칩 표 사고의 교훈: 렌더러만 돌려 보고 "된다"고 하면 안 된다)
*/
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILE = path.join(__dirname, '..', 'js', '57-storage-adapter.js');
const ROOT_ID = '1ldb3Bc7dNNSKKgmNviw43aCgrvxQG9bS';   // js/04a 의 SHARED_FOLDER_ID

let ok = 0, bad = 0;
function check(label, cond, detail) {
    if (cond) { ok++; console.log('  ✅ ' + label + (detail ? ' · ' + detail : '')); }
    else { bad++; console.log('  ❌ ' + label + (detail ? ' · ' + detail : '')); }
    return cond;
}
function eq(label, got, want) {
    const g = JSON.stringify(got), w = JSON.stringify(want);
    return check(label, g === w, g === w ? '' : 'got ' + g + ' / want ' + w);
}

// ── 어댑터를 샌드박스에서 불러온다. localStorage 가 없으니 플래그는 꺼진 상태로 뜬다
//    (= 순수 함수만 노출되고 fetch/gapi 는 건드리지 않는다. 그 자체가 첫 검증이다)
const sandbox = {
    window: {}, console,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    SHARED_FOLDER_ID: ROOT_ID,
    setInterval: () => { throw new Error('플래그가 꺼져 있는데 setInterval 을 걸었습니다'); },
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(FILE, 'utf8'), sandbox, { filename: FILE });

const SA = sandbox.window.STORAGE_ADAPTER;
const F = SA && SA._fn;

console.log('== ① 플래그 OFF — 아무것도 감싸지 않는다 ==');
check('STORAGE_ADAPTER 는 노출된다', !!SA, 'v' + (SA && SA.version));
check('installed=false', SA && SA.installed === false);
check('backend=drive', SA && SA.backend === 'drive', String(SA && SA.backend));
check('window.fetch 를 안 만들었다', sandbox.window.fetch === undefined);
check('window.gapi 를 안 만들었다', sandbox.window.gapi === undefined);
check('순수 함수는 쓸 수 있다', !!(F && F.parseQ));
if (!F) { console.log('\n통과 ' + ok + ' · 실패 ' + bad); process.exit(1); }

console.log('\n== ② id ↔ 경로 왕복 ==');
for (const rel of ['project.json', '개발3팀/한글 키-이름.json',
                   '_App_Config/AddressBook_Shared.json', 'Backups/개발1팀/백업_a.json']) {
    const id = F.idOf(rel, false);
    const back = F.relOf(id);
    check('왕복: ' + rel, back && back.rel === rel && back.isdir === false, id.slice(0, 28) + '…');
}
eq('빈 경로는 루트 id', F.idOf('', true), ROOT_ID);
eq('루트 id 는 빈 경로로', F.relOf(ROOT_ID), { rel: '', isdir: true });
check('폴더/파일 구분이 살아 있다', F.relOf(F.idOf('a/b', true)).isdir === true &&
      F.relOf(F.idOf('a/b', false)).isdir === false);
check('Drive 의 남의 id 는 건드리지 않는다(null)', F.relOf('1AbCdEfGhIjKlMnOpQrStUv') === null);
check('빈 id 도 null', F.relOf('') === null);

console.log('\n== ②-2 🗺 옛 Drive id 지도 — 전환해도 저장된 id 가 그대로 통해야 한다 ==');
// ⚠️⚠️ 이게 이 기능의 전부다. 앱 데이터 안에 Drive 파일 id 가 **5,089곳** 박혀 있고
//    코드는 `drive_file_id === currentDriveFileId` 처럼 **같은지 비교**한다.
//    id 체계가 바뀌면 그 비교가 전부 빗나가고, 오류가 아니라 **조용히 안 맞는다.**
const OLD_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz01234';
const n = F.adoptIdMap({ version: 1, map: { [OLD_ID]: '개발3팀/ZED_27.0.json' } });
eq('지도 1건을 들였다', n, 1);
eq('옛 id 가 경로로 풀린다', F.relOf(OLD_ID), { rel: '개발3팀/ZED_27.0.json', isdir: false });
eq('그 경로는 **옛 id 를 그대로** 돌려준다', F.idOf('개발3팀/ZED_27.0.json', false), OLD_ID);
check('목록 항목에도 옛 id 가 실린다',
      F.toDriveFile({ name: 'ZED_27.0.json', isdir: false, size: 10 }, '개발3팀').id === OLD_ID);
check('지도에 없는 파일은 여전히 만든 id', F.idOf('개발3팀/다른.json', false).indexOf('nas_f_') === 0);
check('폴더는 지도를 안 탄다', F.idOf('개발3팀/ZED_27.0.json', true).indexOf('nas_d_') === 0);
check('지도에 없는 남의 Drive id 는 그대로 null', F.relOf('1ZZZzzzNotInTheMapAtAll999') === null);
// 🛡 [2026-11-09] **한 경로에 id 가 둘일 때 누가 이기는가** — 이게 "미지정" 재발의 뿌리였다.
//    `adoptIdMap` 은 마지막이 이기는데 `remapIdPath` 는 `moved[0]`(첫째)를 썼다. 그래서
//    이름이 바뀌는 순간 목록이 내놓는 id 가 뒤바뀌고, 색인 항목이 어느 live 파일과도 안 맞아
//    메일 파이프라인의 유령 정리가 **영구 삭제**했다(BASALTON 이 두 번 당했다).
const ID_A = '1cFKsmKKzepgOc9MYlD-JU70_wkLzgUKB';   // 색인이 들고 있던 쪽
const ID_B = '18ZViaZaoKN6i4cIQMRgC6DLWqZVCawHd';   // 데이터가 실제로 쓰는 쪽
F.adoptIdMap({ map: { [ID_A]: '개발3팀/ZED_27.0.json', [ID_B]: '개발3팀/ZED_27.0.json' } });
eq('별칭 둘 다 같은 경로로 풀린다', F.relOf(ID_A).rel, F.relOf(ID_B).rel);
const winner = F.idOf('개발3팀/ZED_27.0.json', false);
check('승자는 지도의 **마지막** id', winner === ID_B, winner);
check('진 쪽도 경로로는 풀린다(= 유령이 아니다)', F.relOf(ID_A) !== null);

// ⚠️ `remapIdPath` 는 설치돼야 도는 비공개 함수라 여기서 못 부른다 — 대신 **두 곳이 같은 규칙인지**를
//    소스로 본다(두 벌로 두면 또 갈라진다는 게 이 사고의 교훈이다).
{
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', '57-storage-adapter.js'), 'utf8');
  check('adoptIdMap 은 마지막이 이긴다', /_relToOldId\[rel\]\s*=\s*k;/.test(src));
  check('remapIdPath 도 **마지막**을 쓴다(moved[0] 이면 안 된다)',
        /_relToOldId\[newRel\]\s*=\s*moved\[moved\.length - 1\];/.test(src)
        && !/_relToOldId\[newRel\]\s*=\s*moved\[0\];/.test(src));
  // 🧹 이름 바꾸기는 "새로 쓰고 → 원본 지우기" 2단계다. 원본 삭제가 실패했는데 그냥 터져 나가면
  //    **새 이름 파일만 남고 지도는 옛 경로**를 가리켜 같은 프로젝트가 둘로 쪼개진다
  //    (실측 2026-11-09: 426행 파일이 두 이름으로 똑같이 남았고 새 쪽이 "미지정"으로 떴다).
  // 📍 꼬리표(담당자·팀·색)는 **경로**로도 찾아야 한다. id 는 한 경로에 둘이 걸려 승자가 바뀌고,
  //    이름은 사람이 `고객사>프로젝트명` 을 고칠 때마다 바뀐다(앱이 파일명을 다시 조립한다).
  //    실측 2026-11-09 13:59: 이름 바꾸기는 깨끗했는데 색인의 file_name 이 옛 이름이고 id 는
  //    진 쪽이라 **id 도 이름도 안 맞아** 또 "미지정"이 됐다.
  check('꼬리표를 **경로**로도 색인한다(loadIndexProps)', /map\['rel:'\s*\+\s*r\.rel\]/.test(src));
  check('꼬리표를 **경로**로도 되짚는다(attachAppProps)', /map\['rel:'\s*\+\s*rr\.rel\]/.test(src));
  // 🛑 **메일 파이프라인은 project_index 를 "유령 정리"로 되쓰지 않는다**(2026-11-09).
  //    그 되쓰기는 최적화였는데, 모든 PC·모든 탭에서 5분마다 돌아서 **하나만 낡아도**
  //    팀 전체 색인에서 항목이 사라졌다(실측: 지도·파일이 멀쩡한데 두 항목이 지워짐).
  //    지우는 건 한 번이면 되고 되살리는 건 사람 손이다 — 그 비대칭이면 자동 삭제는 안 둔다.
  {
    const mail = require('fs').readFileSync(
      require('path').join(__dirname, '..', 'js', '15b-mail-server-tab-1.js'), 'utf8');
    const _s = mail.indexOf('window._msLoadProjectIndex = async function');
    const blk = mail.slice(_s, mail.indexOf('_msBuildProjectMatchSection', _s) > _s
                               ? mail.indexOf('_msBuildProjectMatchSection', _s) : _s + 30000);
    check('유령 정리가 색인 파일을 PATCH 하지 않는다',
          !/upload\/drive\/v3\/files\/\$\{indexFileId\}/.test(blk), '되쓰기가 살아 있다');
    check('그래도 이번 매칭 목록에선 뺀다(오배치 방지)', /validProjects\s*=\s*kept/.test(blk));
    check('이름으로도 살려 준다(지도가 덜 옮겨졌을 때)', /liveNames\.has\(p\.file_name\)/.test(blk));
  }

  const ren = src.slice(src.indexOf('await writeRel(newRel'), src.indexOf("note('moved'"));
  check('이름 바꾸기: 삭제 실패를 그냥 흘리지 않는다(되돌리기가 있다)',
        /nas\/app\/delete[\s\S]*newRel/.test(ren) && /rolledback|rename-split/.test(ren), ren.length);
}

eq('지도를 비우면 원래대로', F.adoptIdMap({ map: {} }), 0);
check('비운 뒤엔 만든 id', F.idOf('개발3팀/ZED_27.0.json', false).indexOf('nas_f_') === 0);

console.log('\n== ③ 경로 가드 ==');
let threw = false;
try { F.normRel('../밖으로.json'); } catch (e) { threw = true; }
check('상위참조(..)는 거부', threw);
eq('슬래시/점 정리', F.normRel('/a//./b/'), 'a/b');
eq('역슬래시도 구분자로', F.normRel('a\\b'), 'a/b');
eq('joinRel 루트', F.joinRel('', 'x.json'), 'x.json');
eq('joinRel 하위', F.joinRel('개발3팀', 'x.json'), '개발3팀/x.json');

console.log('\n== ④ Drive q 파싱 — 앱이 **실제로 쓰는** 질의들 ==');
const FOLDER = 'application/vnd.google-apps.folder';
const T = ROOT_ID, A = F.idOf('개발1팀', true), B = F.idOf('개발2팀', true);

let q = F.parseQ("mimeType='" + FOLDER + "' and '" + T + "' in parents and trashed=false");
eq('하위 폴더 조회(js/04b:461)', [q.mime, q.parents, q.name, q.unknown], [FOLDER, [T], null, []]);

q = F.parseQ("mimeType='application/json' and trashed=false and '" + T + "' in parents");
eq('프로젝트 파일 조회(js/04b:578)', [q.mime, q.parents, q.unknown], ['application/json', [T], []]);

q = F.parseQ("mimeType='" + FOLDER + "' and name='Backups' and trashed=false and '" + T + "' in parents");
eq('이름+종류+부모(js/04b:757)', [q.mime, q.name, q.parents, q.unknown], [FOLDER, 'Backups', [T], []]);

q = F.parseQ("name='project_index.json' and trashed=false and '" + T + "' in parents");
eq('이름+부모(js/04b:945)', [q.name, q.parents, q.mime, q.unknown],
   ['project_index.json', [T], null, []]);

q = F.parseQ("'" + T + "' in parents and trashed=false");
eq('부모만(js/04b:1012)', [q.parents, q.name, q.mime, q.unknown], [[T], null, null, []]);

q = F.parseQ("'" + T + "' in parents or '" + A + "' in parents or '" + B + "' in parents");
eq('부모 OR 묶음(js/04b:486)', [q.parents.length, q.parents[0] === T, q.unknown], [3, true, []]);

q = F.parseQ("name='한글 파일.json' and '" + A + "' in parents and trashed=false");
eq('한글 이름(js/22a:1156)', [q.name, q.parents, q.unknown], ['한글 파일.json', [A], []]);

q = F.parseQ("name='O\\'Brien.json' and '" + T + "' in parents");
eq("이름 안 따옴표 이스케이프", [q.name, q.unknown], ["O'Brien.json", []]);

q = F.parseQ("name='a and b or c.json' and '" + T + "' in parents");
eq('이름 안의 and/or 는 이름이다', [q.name, q.parents.length, q.unknown],
   ['a and b or c.json', 1, []]);

q = F.parseQ("mimeType!='" + FOLDER + "' and '" + T + "' in parents");
eq('mimeType 아님', [q.mimeNot, q.unknown], [FOLDER, []]);

console.log('\n   ⚠ 모르는 절은 **무시하지 않고 신고**한다 (무시하면 전건을 돌려주는 조용한 오답)');
q = F.parseQ("fullText contains 'x' and '" + T + "' in parents");
check('모르는 절을 unknown 에 담는다', q.unknown.length === 1, JSON.stringify(q.unknown));
eq('그래도 아는 절은 읽는다', q.parents, [T]);
// ⚠️ 신고 문구는 **사람이 읽을 수 있어야** 한다. 내부 자리표시(\u0000N\u0000)가 그대로
//    새어 나가 "fullText contains \u00000\u0000" 이라고 찍힌 적이 있다(2026-11-03 실측).
eq('신고 문구에 원래 글자가 보인다', q.unknown[0], "fullText contains 'x'");
check('내부 자리표시가 안 샌다', q.unknown[0].indexOf('\u0000') < 0);

console.log('\n== ⑤ multipart 업로드 본문 파싱 — 앱이 손으로 조립한 **그 모양** ==');
// js/04b backupToDrive 가 만드는 모양 그대로(앞에 \r\n 이 붙고, 머리글에 charset 이 있다)
const bd = 'backup_boundary';
const meta = { name: '백업_test.json', mimeType: 'application/json', parents: [A],
               appProperties: { themeColor: '#123456' } };
const content = JSON.stringify({ rows: [1, 2, 3], note: '한글' });
const body = '\r\n--' + bd + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
             JSON.stringify(meta) +
             '\r\n--' + bd + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + content +
             '\r\n--' + bd + '--';
let mp = F.parseMultipart(body, 'multipart/related; boundary="' + bd + '"');
check('metadata 를 읽었다', mp && mp.meta && mp.meta.name === meta.name, mp && mp.meta && mp.meta.name);
eq('부모도 읽었다', mp.meta.parents, [A]);
eq('본문이 **한 글자도 안 틀리게** 나온다', mp.media, content);
check('base64 아님', mp.mediaIsB64 === false);

mp = F.parseMultipart(body, 'multipart/related; boundary=' + bd);   // 따옴표 없는 boundary
eq('따옴표 없는 boundary 도', mp.media, content);

const bodyB64 = '--X\r\nContent-Type: application/json\r\n\r\n{"name":"a.bin","parents":["' + A +
                '"]}\r\n--X\r\nContent-Type: application/octet-stream\r\n' +
                'Content-Transfer-Encoding: base64\r\n\r\nAAEC\r\n--X--';
mp = F.parseMultipart(bodyB64, 'multipart/related; boundary="X"');
check('base64 본문을 base64 로 표시', mp.mediaIsB64 === true, mp.media);
eq('base64 본문 그대로', mp.media, 'AAEC');
check('multipart 가 아니면 null', F.parseMultipart('x', 'application/json') === null);

console.log('\n== ⑥ NAS 목록 항목 → Drive 응답 모양 ==');
const df = F.toDriveFile({ name: 'project.json', isdir: false, size: 1234, mtime: 9762000000 },
                         '개발3팀');
eq('이름', df.name, 'project.json');
eq('mimeType', df.mimeType, 'application/json');
eq('부모 id 가 폴더 id', df.parents, [F.idOf('개발3팀', true)]);
eq('크기는 문자열(Drive 와 같게)', df.size, '1234');
check('modifiedTime 은 ISO', /^\d{4}-\d\d-\d\dT/.test(df.modifiedTime), df.modifiedTime);
check('id 가 경로로 되돌아간다', F.relOf(df.id).rel === '개발3팀/project.json');
eq('폴더는 폴더 mimeType', F.toDriveFile({ name: 'Backups', isdir: true }, '').mimeType, FOLDER);
check('폴더엔 size 가 없다', F.toDriveFile({ name: 'B', isdir: true }, '').size === undefined);
eq('.txt', F.mimeOf('a.txt', false), 'text/plain');
eq('.eml', F.mimeOf('a.eml', false), 'message/rfc822');
eq('.enc', F.mimeOf('mail_secure.enc', false), 'application/octet-stream');
eq('모르는 확장자', F.mimeOf('a.zzz', false), 'application/octet-stream');

console.log('\n== ⑦ 백업 파일 — 날짜·원본이름 (2026-11-05) ==');
// 복원 목록은 날짜를 `file.createdTime` 으로 찍는데 NAS 엔 그 값이 없어서
// 실측 502건이 전부 `Invalid Date` 였다(날짜 칸이 비어 보임).
// ⚠️ mtime 은 11-03 이사 때 전부 **복사 시각**으로 바뀌었다 — 그걸 쓰면 502건이
//    같은 날로 보인다. 진짜 백업 시각은 **파일 이름의 도장**뿐이다.
const BK = '백업_ZED_Digital Dial Back-Box Display_32.0_20261020_1029.json';
const dd = new Date(F.backupStampOf(BK));
eq('연', dd.getFullYear(), 2026);
eq('월', dd.getMonth() + 1, 10);
eq('일', dd.getDate(), 20);
eq('시', dd.getHours(), 10);
eq('분', dd.getMinutes(), 29);
eq('원본 이름을 되찾는다', F.backupOrigNameOf(BK),
   'ZED_Digital Dial Back-Box Display_32.0.json');
eq('백업이 아니면 빈 문자열', F.backupOrigNameOf('ZED_POLED_21.0.json'), '');
eq('도장 없는 이름은 빈 문자열', F.backupStampOf('project.json'), '');
const bf = F.toDriveFile({ name: BK, isdir: false, size: 10, mtime: 9762000000 }, 'Backups/개발3팀');
check('백업의 createdTime 은 **이름 기준**(복사 시각 mtime 이 아니다)',
      bf.createdTime.slice(0, 4) === '2026' && bf.createdTime !== bf.modifiedTime,
      { createdTime: bf.createdTime, modifiedTime: bf.modifiedTime });
const pf = F.toDriveFile({ name: 'project.json', isdir: false, mtime: 9762000000 }, '개발3팀');
eq('보통 파일은 mtime 을 물려받는다', pf.createdTime, pf.modifiedTime);

// 🆔 [2026-11-23] 이름이 바뀌어도 id 가 그대로 — 경로형 id(nas_f_)도 지도에 별칭으로 따라간다
F.adoptIdMap({ version: 1, map: { 'DRV1': '개발3팀/OLD_DRIVE.json' } });
const nasOld = F.idOf('개발3팀/ZED_SPRINKLE_04.3.json', false);
check('경로형 id 는 nas_f_ 로 시작', /^nas_f_/.test(nasOld), nasOld);
F.aliasOnRename('개발3팀/ZED_SPRINKLE_04.3.json', '개발3팀/ZED_SPRINKLE 4.3_04.3.json');
eq('이름 바꾼 뒤 옛 nas_f_ id 는 새 경로로 풀린다', (F.relOf(nasOld) || {}).rel, '개발3팀/ZED_SPRINKLE 4.3_04.3.json');
eq('새 경로의 대표 id 는 옛 id 그대로(Drive 처럼 안 바뀐다)', F.idOf('개발3팀/ZED_SPRINKLE 4.3_04.3.json', false), nasOld);
F.aliasOnRename('개발3팀/ZED_SPRINKLE 4.3_04.3.json', '개발3팀/ZED_SPRINKLE43.json');
eq('한 번 더 바꿔도(연쇄) 옛 id 가 따라간다', (F.relOf(nasOld) || {}).rel, '개발3팀/ZED_SPRINKLE43.json');
eq('연쇄 뒤에도 대표 id 그대로', F.idOf('개발3팀/ZED_SPRINKLE43.json', false), nasOld);
F.aliasOnRename('개발3팀/OLD_DRIVE.json', '개발3팀/NEW_DRIVE.json');
eq('Drive id 프로젝트는 Drive id 가 대표로 남는다(nas 별칭을 새로 만들지 않는다)', F.idOf('개발3팀/NEW_DRIVE.json', false), 'DRV1');
eq('Drive id 도 새 경로로 풀린다', (F.relOf('DRV1') || {}).rel, '개발3팀/NEW_DRIVE.json');

// 🪢 [2026-11-25 실측 — SLIM CRATE 이 ZED.json / ZED_SLIM CRATE IDECK.json 두 파일로 갈라짐]
//    옛 이름 파일이 목록에 다시 "보이기만" 해서는 별칭을 지우지 않는다. 이 탭이 그 이름으로 **만들었을 때만** 지운다.
const slimOld = F.idOf('개발3팀/ZED.json', false);
F.aliasOnRename('개발3팀/ZED.json', '개발3팀/ZED_SLIM CRATE IDECK.json');
F.toDriveFile({ name: 'ZED.json', isdir: false, mtime: 9795517441 }, '개발3팀');
eq('목록에 옛 이름 파일이 보여도 옛 id 는 새 파일로 풀린다', (F.relOf(slimOld) || {}).rel, '개발3팀/ZED_SLIM CRATE IDECK.json');
F.toDriveFile({ name: 'ZED.json', isdir: false, mtime: 9795517441 }, '개발3팀', { created: true });
eq('이 탭이 그 이름으로 만들면 별칭을 푼다(보관함 yhpark 파일 경우)', (F.relOf(slimOld) || {}).rel, '개발3팀/ZED.json');

console.log('\n통과 ' + ok + ' · 실패 ' + bad);
console.log('⚠ 번역기만 검증했다. 앱이 NAS 로 저장하는지는 브라우저에서 확인해야 한다' +
            ' (tests/storage-adapter.browser.js).');
process.exit(bad ? 1 : 0);
