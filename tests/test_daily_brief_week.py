# -*- coding: utf-8 -*-
"""☀️ 아침 브리핑 2026-12-07 추가 칸 — 막힌 일·결정 대기(간트 상태)·월요일 지난주 돌아보기. 가짜는 보관함 건수 하나.
    py -3 tests/test_daily_brief_week.py"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from datetime import date
import kortek_backend as kb
kb._tg_pending_counts = lambda k: {}
mon = date(2026, 12, 7)
def it(name, st, s=None, e=None, mail=False, md=None, issue=''):
    return {'name': name, 'project': 'P', 'start': s, 'end': e, 'status': st, 'who': {'saessak'}, 'mail': mail, 'mailDate': md, 'todo': '', 'core': '', 'issue': issue}
items = [it('막힘업무', '지연', e=date(2026,12,20)), it('결정건', '대기', e=date(2026,12,20)),
         it('메일문제', '진행', s=date(2026,12,2), mail=True, md=date(2026,12,2), issue='빛샘 발생'),
         it('닫은일', '완료', e=date(2026,12,3))]
t = kb._brief_text_for({'key': 'saessak', 'name': '김새싹'}, items, mon, [], True)
ok = all(w in t for w in ['막힌 일(간트 상태)', '막힘업무', '결정·요청 대기', '결정건', '지난주(11/30~12/06) 돌아보기', '완료로 닫은 업무 1건', '빛샘 발생'])
t2 = kb._brief_text_for({'key': 'saessak', 'name': '김새싹'}, items, date(2026,12,8), [], True)
ok2 = '돌아보기' not in t2
print('월요일 섹션', 'OK' if ok else 'FAIL'); print('화요일엔 지난주 없음', 'OK' if ok2 else 'FAIL')
if not ok: print(t)
