# -*- coding: utf-8 -*-
"""🏥 의료비 신청서 줄 검사 — 인사관리 없이 돈다(가짜는 창 열기·채우기 둘).  python tests/test_insa_medical.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import insa_write as iw
import kortek_backend as kb
n = ok = 0
def T(c, m):
    global n, ok
    n += 1; ok += bool(c)
    if not c: print('실패:', m)
R = dict(who='자녀', name='나래', start='2030-03-04', end='', place='달빛의원', item='피부과', cost='6,900')
rows, bad = iw.check_medical_rows([R])
T(not bad and rows[0]['code'] == '03' and rows[0]['cost'] == '6900' and rows[0]['end'] == '2030-03-04', '바른 줄')
for k, v in (('who', '이웃'), ('start', '2030-02-31'), ('end', '2030-03-01'), ('cost', '0'), ('cost', '많음'), ('place', '')):
    T(len(iw.check_medical_rows([dict(R, **{k: v})])[1]) == 1, '%s=%s 는 막는다' % (k, v))
called = []
iw.open_medical_form = lambda: called.append('open') or {'ok': True}
iw.fill_medical = lambda r, s, t: called.append(('fill', len(r), s)) or {'ok': True}
c = kb.app.test_client()
j = c.post('/insa/fill-medical', json={'rows': []}); T(j.status_code == 200 and not j.get_json()['ok'] and not called, '빈 줄이면 창도 안 연다')
j = c.post('/insa/fill-medical', json={'rows': [R, dict(R, cost='')]}); T(not j.get_json()['ok'] and not called, '하나라도 틀리면 안 채운다')
j = c.post('/insa/fill-medical', json={'rows': [R], 'subject': '화분'}); T(j.get_json()['ok'] and called == ['open', ('fill', 1, '화분')], '맞으면 연다')
src = open(iw.__file__, encoding='utf-8').read().split('def open_medical_form')[1]
T('insertBtn' not in src and '$.insert' not in src, '등록을 부르는 코드가 없다')
print('%d/%d' % (ok, n)); sys.exit(ok != n)
