# -*- coding: utf-8 -*-
"""⏰ 업무 알람(personal) 예약 규칙 — `py -3 tests/test_schedule_personal.py`
진짜 /schedule 라우트와 _scheduler_tick. 가짜는 경계 넷(규칙 파일 쓰기·메일·텔레그램·공지 스위치)."""
import os
import sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import kortek_backend as kb  # noqa: E402

sent, results = [], []
kb.save_schedule_rules = lambda rules: None
kb._send_mail_core = lambda to, subject, body: (sent.append(('mail', to, subject)) or True, '', None)
kb.send_telegram_msg = lambda text, chat: (sent.append(('tg', chat, text)) or {'ok': True})
import tempfile  # noqa: E402
kb.NOTIFY_SWITCH_FILE = os.path.join(tempfile.mkdtemp(), 'sw.json')   # 진짜 스위치 파일은 안 건드린다


def switches(**kw):
    kb.save_notify_switch(dict(kw))


switches()                                  # 모두 OFF(기본값)
kb.SCHEDULE_RULES[:] = []


def check(cond, label):
    results.append(bool(cond))
    print(('ok   ' if cond else 'FAIL ') + label)


now = datetime.now(kb.KST)
base = {'type': 'notice', 'message': '내용', 'dateMode': 'specific', 'specificDates': [now.strftime('%Y-%m-%d')],
        'hourStart': now.strftime('%H:%M'), 'hourEnd': now.strftime('%H:%M'), 'hourInterval': 1,
        'recipients': [{'name': '나', 'email': 'me@example.com', 'emailOn': True, 'telegramId': '1', 'tgOn': True}]}
c = kb.app.test_client()
a = c.post('/schedule', json=dict(base, title='업무 알람', personal=True)).get_json()
b = c.post('/schedule', json=dict(base, title='팀 공지')).get_json()
check(a['ok'] and a['personal'] is True and b['personal'] is False, '저장 응답에 personal')
check([r['personal'] for r in kb.SCHEDULE_RULES] == [True, False], '규칙에 personal 이 남는다')
kb._scheduler_tick()
check(not sent, '스위치가 모두 OFF 면 업무 알람도 안 나간다')
switches(task=True)
kb._scheduler_tick()
mails = [s for s in sent if s[0] == 'mail']
tgs = [s for s in sent if s[0] == 'tg']
check(len(mails) == 1 and mails[0][2] == '[업무 알람] 업무 알람', '업무 알람 스위치만 ON — 업무 알람만 나간다 — %s' % [m[2] for m in mails])
check(len(tgs) == 1 and tgs[0][2].startswith('⏰'), '텔레그램은 ⏰')
del sent[:]
kb._scheduler_tick()
check(not sent, '같은 시각엔 다시 안 보낸다')
switches(task=True, notice=True)
kb._scheduler_tick()
check([s[2] for s in sent if s[0] == 'mail'] == ['[예약 발송] 팀 공지'], '공지 메일을 켜면 공지는 예전대로')
print('%d/%d' % (sum(results), len(results)))
sys.exit(0 if all(results) else 1)
