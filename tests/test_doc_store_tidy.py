# -*- coding: utf-8 -*-
"""🧹 자료실 정리 (2026-12-11) — `py -3 -X utf8 tests/test_doc_store_tidy.py`

① `/doc/list?nocreate=1` 은 없는 폴더를 **만들지 않는다**(예전엔 목록만 봐도 빈 폴더가 생겨 NAS 에
   빈 뼈대 폴더가 수백 개 쌓였다). 옛 호출(nocreate 없음)은 예전처럼 만든다.
② `mail_stage_dedupe` 는 프로젝트 폴더에 **같은 이름·같은 크기**가 있는 staging 사본만 지운다.

가짜는 저장소 위치 하나(`_docstore_load`·`_docstore_probe_root` → 임시 폴더)뿐 — 라우트는 진짜
`app.test_client()` 로 돈다. NAS·백엔드 프로세스가 필요 없다.
"""
import os
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

import kortek_backend as kb  # noqa: E402

OK = BAD = 0


def check(label, cond, detail=''):
    global OK, BAD
    OK += bool(cond)
    BAD += (not cond)
    print(('  OK   ' if cond else '  FAIL ') + label + (' · ' + str(detail) if detail != '' else ''))


root = tempfile.mkdtemp(prefix='doctidy_')
kb._docstore_load = lambda: {'root': root, 'folders': ['CUSTOMER', 'DOCUMENT']}
kb._docstore_probe_root = lambda r: (True, None)
c = kb.app.test_client()

try:
    print('== ① 목록은 보기만 ==')
    r = c.get('/doc/list?nocreate=1&folder=DOCUMENT/' + 'PROJ_X')
    j = r.get_json()
    check('없는 폴더는 빈 목록 + missing', r.status_code == 200 and j.get('missing') is True and j['files'] == [], j)
    check('🎯 폴더가 생기지 않았다', not os.path.exists(os.path.join(root, 'DOCUMENT', 'PROJ_X')))
    r = c.get('/doc/list?folder=DOCUMENT/' + 'PROJ_Y')
    check('옛 호출(nocreate 없음)은 예전처럼 만든다', os.path.isdir(os.path.join(root, 'DOCUMENT', 'PROJ_Y')))
    os.makedirs(os.path.join(root, 'DOCUMENT', 'PROJ_Z', 'SUB'))
    open(os.path.join(root, 'DOCUMENT', 'PROJ_Z', 'a.pdf'), 'wb').write(b'x' * 5)
    j = c.get('/doc/list?nocreate=1&folder=DOCUMENT/PROJ_Z').get_json()
    check('있는 폴더는 그대로 보인다(파일·하위 폴더)', [f['name'] for f in j['files']] == ['a.pdf']
          and [d['name'] for d in j['dirs']] == ['SUB'] and not j.get('missing'), j)

    print('\n== ② staging 중복 정리 ==')
    mail = os.path.join(root, kb.DOCSTORE_MAIL_DIR)
    st = os.path.join(mail, kb.DOCSTORE_MAIL_STAGE)
    pj = os.path.join(mail, 'LNW_STELLAR32_32.0')
    os.makedirs(st); os.makedirs(pj)
    W = lambda d, n, b: open(os.path.join(d, n), 'wb').write(b)
    W(pj, 'm1__aaaa.eml', b'111'); W(st, 'm1__aaaa.eml', b'111')        # 같은 이름·같은 크기 → 지움
    W(pj, 'm2__bbbb.eml', b'22'); W(st, 'm2__bbbb.eml', b'2222')        # 같은 이름·다른 크기 → 남김
    W(st, 'm3__cccc.eml', b'3')                                          # 아직 배치 안 됨 → 남김
    d = kb.mail_stage_dedupe(apply=False)
    check('미리보기: 1건만 대상', d['duplicates'] == 1 and d['deleted'] == 0, d)
    check('미리보기는 안 지운다', os.path.exists(os.path.join(st, 'm1__aaaa.eml')))
    j = c.post('/doc/mail-dedupe', json={'apply': True}).get_json()
    check('적용: 1건 삭제', j['deleted'] == 1, j)
    check('🎯 크기가 다른 같은 이름은 남긴다', os.path.exists(os.path.join(st, 'm2__bbbb.eml')))
    check('🎯 배치 안 된 메일은 남긴다', os.path.exists(os.path.join(st, 'm3__cccc.eml')))
    check('🎯 프로젝트 폴더 원본은 그대로', os.path.exists(os.path.join(pj, 'm1__aaaa.eml')))

    print('\n== ③ 고아 자동 정리(90일, 팀 보관함 기준) ==')
    import json, time, types
    old = time.time() - 100 * 86400
    names = {'alive_new__1111aaaa__kdeadbeef.eml': 'key',        # 새 꼴 — 열쇠로 살아 있음
             '20261022____ ___ x__2222bbbb.eml': 'file',          # 옛 꼴 — 머리에 '__' 포함, 파일명으로 살아 있음
             '20261023_A__3333cccc__k0000ffff.eml': 'file2',      # 새 꼴이지만 파일명으로 살아 있음
             'orphan__4444dddd.eml': None,                       # 고아 + 오래됨 → 지움
             'orphan_new__5555eeee__k12345678.eml': None}        # 고아(새 꼴) + 오래됨 → 지움
    for n in names:
        W(st, n, b'x'); os.utime(os.path.join(st, n), (old, old))
    W(st, 'fresh__6666ffff.eml', b'x')                           # 고아지만 최근 → 남김
    inbox = {'inbox': [{'mailRaw': {'fileName': 'alive_new.eml', 'key': 'deadbeef00112233'}},
                       {'mailRaw': {'fileName': '20261022____ ___ x.eml'}},
                       {'mailRaw': {'fileName': '20261023_A.eml'}}], 'deleted': [], 'savedAt': 'x'}
    fake = types.SimpleNamespace(
        abs_path=lambda rel, team=None: '/R/' + rel,
        list_folder=lambda path, **k: {'items': [{'name': 'TaskInbox_a.json', 'isdir': False, 'path': '/R/a'},
                                                  {'name': 'TaskInbox_empty.json', 'isdir': False, 'path': '/R/e'}]},
        download=lambda path, timeout=120: json.dumps(inbox).encode('utf-8') if path == '/R/a' else b'')
    kb._nas = lambda: fake
    r = kb.mail_stage_auto_gc()
    left = set(os.listdir(st))
    check('🎯 실측 모양 {inbox:[…]} 를 읽는다', r.get('keptAlive') == 3, r)
    check('🎯 새 이름 꼴(__k열쇠)도 열쇠로 살아 있다고 본다', 'alive_new__1111aaaa__kdeadbeef.eml' in left)
    check('🎯 머리에 __ 가 든 옛 꼴도 파일명으로 본다', '20261022____ ___ x__2222bbbb.eml' in left)
    check('새 꼴 + 파일명으로도 본다', '20261023_A__3333cccc__k0000ffff.eml' in left)
    check('고아 + 90일 지남은 지운다(두 꼴 다)', 'orphan__4444dddd.eml' not in left and 'orphan_new__5555eeee__k12345678.eml' not in left, sorted(left))
    check('최근 고아는 남긴다', 'fresh__6666ffff.eml' in left)
    W(st, 'orphan2__7777aaaa.eml', b'x'); os.utime(os.path.join(st, 'orphan2__7777aaaa.eml'), (old, old))
    fake.download = lambda path, timeout=120: b'{broken'
    r = kb.mail_stage_auto_gc()
    check('🎯 보관함을 못 읽으면 아무것도 안 지운다', r.get('skipped') == 'inbox-unreadable' and os.path.exists(os.path.join(st, 'orphan2__7777aaaa.eml')), r)
    fake.download = lambda path, timeout=120: b'{"inbox": []}'
    r = kb.mail_stage_auto_gc()
    check('🎯 팀 보관함이 통째로 비어 보이면 안 지운다', r.get('skipped') == 'inbox-empty' and os.path.exists(os.path.join(st, 'orphan2__7777aaaa.eml')), r)
finally:
    shutil.rmtree(root, ignore_errors=True)

print('\n%s %d/%d 통과' % ('OK' if BAD == 0 else 'FAIL', OK, OK + BAD))
sys.exit(0 if BAD == 0 else 1)
