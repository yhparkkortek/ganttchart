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
finally:
    shutil.rmtree(root, ignore_errors=True)

print('\n%s %d/%d 통과' % ('OK' if BAD == 0 else 'FAIL', OK, OK + BAD))
sys.exit(0 if BAD == 0 else 1)
