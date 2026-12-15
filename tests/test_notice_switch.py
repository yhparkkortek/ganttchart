# 📢 공지 메일 전체 ON/OFF(/schedule/switch) + 스케줄러가 공지 규칙만 건너뛰는지 — py -3 -I -X utf8 tests/test_notice_switch.py
# 가짜는 _fire_rule(발송)·save_schedule_rules·스위치 파일 경로뿐, 라우트·틱은 진짜.
import sys, os, tempfile, json
sys.path.insert(0, sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import kortek_backend as kb
d = tempfile.mkdtemp()
kb.NOTIFY_SWITCH_FILE = os.path.join(d, 'sw.json')
kb.save_schedule_rules = lambda r: None
fired = []
kb._fire_rule = lambda r: fired.append(r['type']) or {}
from datetime import datetime
now = datetime.now(kb.KST); hm = now.strftime('%H:%M'); day = now.strftime('%Y-%m-%d')
def rule(t, rid):
    return {'id': rid, 'type': t, 'title': t, 'enabled': True, 'dateMode': 'range', 'startDate': day, 'endDate': day,
            'dayInterval': 1, 'hourStart': hm, 'hourEnd': hm, 'hourInterval': 1}
c = kb.app.test_client()
ok = 0; bad = 0
def chk(c_, l):
    global ok, bad
    print(('ok  ' if c_ else 'FAIL') + ' ' + l); ok += c_; bad += (not c_)
r = c.get('/schedule/switch').get_json(); chk(r['ok'] and r['notice'] is False, 'default OFF (no file) ' + str(r))
kb.SCHEDULE_RULES[:] = [rule('notice', 'n0'), rule('alarm', 'a0')]
kb._scheduler_tick(); chk(fired == [], 'default OFF sends nothing ' + str(fired))
r = c.post('/schedule/switch', json={'gantt': True}).get_json(); chk(r['gantt'] is True and r['notice'] is False and r['task'] is False and r['ganttSet'] is True, 'gantt on only ' + str(r))
kb.SCHEDULE_RULES[:] = [rule('notice', 'n00'), rule('alarm', 'a00'), dict(rule('notice', 'p00'), personal=True)]
fired.clear(); kb._scheduler_tick(); chk(fired == ['alarm'], 'gantt switch fires gantt rule only ' + str(fired))
fired.clear(); c.post('/schedule/switch', json={'gantt': False, 'task': True}); kb.SCHEDULE_RULES[:] = [rule('alarm', 'a01'), dict(rule('notice', 'p01'), personal=True)]
kb._scheduler_tick(); chk(fired == ['notice'] and kb.SCHEDULE_RULES[0].get('lastFiredBucket') is None, 'task switch fires personal rule only ' + str(fired))
c.post('/schedule/switch', json={'task': False, 'gantt': True}); fired.clear()
fired.clear(); r = c.post('/schedule/switch', json={'notice': True}).get_json(); chk(r['notice'] is True, 'POST on')
kb.SCHEDULE_RULES[:] = [rule('notice', 'n1'), rule('alarm', 'a1')]
kb._scheduler_tick(); chk(sorted(fired) == ['alarm', 'notice'], 'ON fires both ' + str(fired))
r = c.post('/schedule/switch', json={'notice': False}).get_json(); chk(r['notice'] is False, 'POST off')
chk(json.load(open(kb.NOTIFY_SWITCH_FILE, encoding='utf-8'))['notice'] is False, 'file saved')
fired.clear(); kb.SCHEDULE_RULES[:] = [rule('notice', 'n2'), rule('alarm', 'a2')]
kb._scheduler_tick(); chk(fired == ['alarm'], 'OFF skips notice only ' + str(fired))
chk(kb.SCHEDULE_RULES[0].get('lastFiredBucket') is None, 'skipped notice not marked fired')
r = c.post('/schedule/switch', json={}); chk(r.status_code == 400, 'missing value 400')
r = c.post('/schedule/switch', json={'notice': True}).get_json(); chk(r['notice'] is True, 'POST on')
fired.clear(); kb._scheduler_tick(); chk(fired == ['notice'], 'back ON fires notice (alarm already fired) ' + str(fired))
print(ok, '/', ok + bad)
