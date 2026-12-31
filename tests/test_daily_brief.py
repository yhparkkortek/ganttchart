# -*- coding: utf-8 -*-
"""☀️ 아침 브리핑(백엔드, AI 없음) 하네스 — 2026-11-08

    python tests/test_daily_brief.py

⚠️ 가짜는 **바깥 경계에만** — NAS(`_nas()`)·텔레그램 발송(`send_telegram_msg`)·비근무일 판정
   (`_daily_nonworkday`, 날짜에 매이지 않게). 검사 대상은 `_daily_brief_tick` 이라는 **진짜 입구**다.
⚠️ 프로젝트 파일 픽스처는 **앱이 저장하는 모양 그대로**(`globalData` = `{data:[…], _level, _origT*, _담당구분,
   _calcStartTs, _calcPlanTs}`) — rowName 에 업무명을 넣는 식으로 계약을 흉내 내면 하네스가 거짓말한다(11-05 교훈).
⚠️ 실제 텔레그램으로 아무것도 보내지 않는다.
"""
import io
import json
import os
import sys
from datetime import datetime, timedelta

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

import kortek_backend as B  # noqa: E402

PASS = [0]
FAIL = [0]


def ok(name, cond, detail=''):
    if cond:
        PASS[0] += 1
        print('  OK   %s' % name)
    else:
        FAIL[0] += 1
        print('  FAIL %s%s' % (name, ('  — ' + str(detail)) if detail else ''))


class FakeNas(object):
    def __init__(self):
        self.files = {}
        self.fail_read = set()
        self.downloads = []

    def abs_path(self, rel, team=None):
        return '/ROOT/' + rel

    def download(self, path):
        rel = path.replace('/ROOT/', '')
        self.downloads.append(rel)
        if rel in self.fail_read:
            raise RuntimeError('권한 거부(403)')
        if rel not in self.files:
            raise RuntimeError('파일을 찾을 수 없습니다 (404)')
        v = self.files[rel]
        return v if isinstance(v, bytes) else v.encode('utf-8')

    def put(self, path, data):
        self.files[path.replace('/ROOT/', '')] = data.decode('utf-8')
        return {'ok': True}


NAS = FakeNas()
SENT = []
B._nas = lambda: NAS
B.send_telegram_msg = lambda msg, chat_id=None: (SENT.append((chat_id, msg)) or {'ok': True})
B.TELEGRAM_TOKEN = 'fake-token'
STATE = os.path.join(os.path.dirname(B.DAILY_TG_STATE), '_test_brief_state.json')
B.DAILY_TG_STATE = STATE
ME = 'saessak'
B.nas_dsm = type('X', (), {'load_config': staticmethod(lambda: {'user': ME})})
sys.modules['nas_dsm'] = B.nas_dsm
NONWORK = [False]
B._daily_nonworkday = lambda s: NONWORK[0]

TODAY = datetime.now(B.KST).date()
D = lambda n: TODAY + timedelta(days=n)                      # noqa: E731
YMD = lambda d: d.strftime('%Y-%m-%d')                       # noqa: E731


def ms(d):
    return int(datetime(d.year, d.month, d.day, tzinfo=B.KST).timestamp() * 1000)


ROSTER = [
    {'key': 'saessak', 'name': '김새싹', 'team': '개발3팀', 'tgChatId': '111', 'notifier': True, 'aliases': ['Y.Park']},
    {'key': 'kim', 'name': '김팀원', 'team': '개발3팀', 'tgChatId': '222'},
    {'key': 'nobot', 'name': '봇없음', 'team': '개발3팀'},
]


def row(level, name, disc, start, end, status='', content=''):
    # ⚠️ 상세내용 칸은 진짜 파일에 있는 칸이다 — '메일에서 들어온 행인가' 를 여기서 읽는다.
    #    빼 두면 그 판정이 하네스에서만 안 도는 **틀린 계약**이 된다.
    o = {'data': ['', name, YMD(start) if start else '', YMD(end) if end else '', status, content],
         '_level': level, '_담당구분': disc}
    o[['_origDev', '_origT1', '_origT2', '_origT3', '_origT4'][level]] = name
    if start:
        o['_calcStartTs'] = ms(start)
    if end:
        o['_calcPlanTs'] = ms(end)
    return o


def project_doc(rows, meta=None, m3=None):
    return {'globalData': [{'data': ['No', 'WBS', 'start', 'plan', 'status']}] + rows,
            'colIdx': {'no': 0, 'wbs': 1, 'start': 2, 'plan': 3, 'status': 4, 'content': 5},
            'projectMeta': meta or {}, 'tabData': {'projectMembers3': m3 or []}}


def reset(projects, state=None, roster=None):
    NAS.files.clear()
    NAS.fail_read.clear()
    del NAS.downloads[:]
    del SENT[:]
    B._BRIEF_CACHE.clear()
    NONWORK[0] = False
    NAS.files['App_Config/DailyReport/_roster.json'] = json.dumps({'members': roster or ROSTER}, ensure_ascii=False)
    idx = []
    for i, (fname, doc, extra) in enumerate(projects):
        e = {'file_name': fname, 'team': '개발3팀', 'updated_at': '2026-11-08T00:00:00', 'completed': False}
        e.update(extra or {})
        idx.append(e)
        if doc is not None:
            NAS.files['개발3팀/' + fname] = json.dumps(doc, ensure_ascii=False)
    NAS.files['App_Config/project_index.json'] = json.dumps({'projects': idx}, ensure_ascii=False)
    try:
        os.remove(STATE)
    except OSError:
        pass
    if state:
        with open(STATE, 'w', encoding='utf-8') as f:
            json.dump(state, f)


def my_msg():
    return [m for c, m in SENT if c == '111']


META = {'프로젝트담당자': '김새싹', 'HW담당자': '김팀원', 'FW담당자': '문씨앗,Y.Park', '기구담당자': '남'}
P1 = project_doc([
    row(0, 'NIMBUSA32', '', D(-30), D(30)),                        # 부모(리프 아님)
    row(1, '회로 설계 지연', 'HW', D(-10), D(-2)),                   # 김팀원 — 지연
    row(1, 'PM 오늘 마감', 'PM', D(-5), D(0)),                      # 나(PM) — 오늘 마감
    row(1, 'FW 이번 주', 'FW', D(1), D(3)),                        # 나(별칭 Y.Park, 쉼표 다중) — 이번 주
    row(1, 'PM 완료된 지연', 'PM', D(-9), D(-3), '완료'),            # 완료 — 제외
    row(1, '오늘 시작 기구', '기구', D(0), D(5)),                      # 남 — 제외
    row(1, 'PM 오늘 시작', 'PM, HW', D(0), D(9)),                    # 나+김 — 둘 다 오늘 시작
    row(1, '날짜 없음', 'PM', None, None),                           # 제외
    row(1, 'PM 먼 미래', 'PM', D(20), D(40)),                       # 7일 밖 — 제외
], META)

print('\n[1] 내 업무만 · 섹션 분류(지연/오늘 마감/오늘 시작/이번 주) · 리프·완료·날짜없음 제외')
reset([('ZED_NIMBUSA32.json', P1, None)])
r = B._daily_brief_tick(force=True)
ok('두 사람에게 발송(봇 없는 사람 제외)', sorted(r.get('sent') or []) == ['kim', 'saessak'], r)
m = my_msg()[0] if my_msg() else ''
ok('오늘 마감 — PM 오늘 마감', '오늘 마감' in m and 'PM 오늘 마감' in m, m)
ok('이번 주 — FW 이번 주(별칭 Y.Park, 쉼표 다중으로 잡힘)', 'FW 이번 주' in m, m)
# [2026-11-26] '오늘 시작'·'진행 중' 칸은 기본으로 끈다(showStartAndProgress) — 메일 행 노이즈의 주범이었다.
ok('오늘 시작 칸은 기본으로 없다', '오늘 시작' not in m, m)
ok('남의 지연(회로 설계)은 내 브리핑에 없다', '회로 설계 지연' not in m, m)
ok('완료·날짜 없음·7일 밖·부모 행은 없다', all(x not in m for x in ['PM 완료된 지연', '날짜 없음', 'PM 먼 미래', 'NIMBUSA32</i>']) and '• NIMBUSA32' not in m, m)
ok('내 지연 섹션은 없다(지연이 없으니까)', '지연(미완료)' not in m, m)
km = [x for c, x in SENT if c == '222'][0]
ok('김팀원 — 지연(회로 설계)만, 내 오늘 마감은 없다', '지연' in km and '회로 설계 지연' in km and 'PM 오늘 마감' not in km, km)
B.DAILY_BRIEF['showStartAndProgress'] = True
reset([('ZED_NIMBUSA32.json', P1, None)])
B._daily_brief_tick(force=True)
m1b = my_msg()[0] if my_msg() else ''
km1b = [x for c, x in SENT if c == '222'][0]
ok('스위치를 켜면 예전처럼 오늘 시작(나+김 둘 다)', 'PM 오늘 시작' in m1b and 'PM 오늘 시작' in km1b, m1b)
B.DAILY_BRIEF['showStartAndProgress'] = False
ok('프로젝트 이름이 붙는다', '[ZED_NIMBUSA32]' in m, m)

print('\n[2] 어제 보고 여부 — 없으면 한 줄, 있으면 없다')
ok('어제 보고 없음 → 안내 줄', '어제 일일보고가 <b>없습니다</b>' in m, m)
yday = YMD(D(-1))
reset([('ZED_NIMBUSA32.json', P1, None)])
NAS.files[B._daily_rel(yday, 'saessak')] = json.dumps({'items': [{'name': 'x'}]})
B._daily_brief_tick(force=True)
ok('어제 보고 있음 → 그 줄 없음', '어제 일일보고' not in my_msg()[0], my_msg())

print('\n[3] 볼 게 없고 어제 보고도 있으면 안 보낸다(sendIfEmpty=False) · 어제 보고가 없으면 그것만이라도 보낸다')
EMPTY = project_doc([row(1, '남의 일', 'HW', D(0), D(0))], META)
reset([('X.json', EMPTY, None)])
NAS.files[B._daily_rel(yday, 'saessak')] = json.dumps({'items': [{'name': 'x'}]})
r = B._daily_brief_tick(force=True, only_key='saessak')
ok('발송 0 · empty 에 기록', not my_msg() and r.get('empty') == ['saessak'], r)
reset([('X.json', EMPTY, None)])
r = B._daily_brief_tick(force=True, only_key='saessak')
ok('어제 보고 없음 → "마감·지연 없음" + 보고 안내로 보낸다', len(my_msg()) == 1 and '없습니다' in my_msg()[0] and '마감·지연 업무는 없습니다' in my_msg()[0], my_msg())

print('\n[4] 모르면 안 보낸다 — 색인 실패 0건 · 파일 하나 실패는 본문에 밝힌다')
reset([('ZED_NIMBUSA32.json', P1, None)])
NAS.fail_read.add('App_Config/project_index.json')
r = B._daily_brief_tick(force=True)
ok('색인 실패 → ok False · 발송 0', r.get('ok') is False and not SENT, r)
reset([('ZED_NIMBUSA32.json', P1, None), ('BROKEN.json', None, None)])
B._daily_brief_tick(force=True, only_key='saessak')
ok('읽지 못한 프로젝트 1개를 본문에 적는다', len(my_msg()) == 1 and '프로젝트 1개를 읽지 못해' in my_msg()[0], my_msg())

print('\n[5] 관문 — 담당 PC·켜짐·근무일·시각·하루 한 번')
reset([('ZED_NIMBUSA32.json', P1, None)], state={'briefAt': '23:59'})
ok('시각 전이면 건너뜀', B._daily_brief_tick().get('skipped') == 'before-time')
reset([('ZED_NIMBUSA32.json', P1, None)], state={'briefAt': '00:00', 'briefEnabled': False})
ok('꺼져 있으면 건너뜀', B._daily_brief_tick().get('skipped') == 'disabled')
reset([('ZED_NIMBUSA32.json', P1, None)], state={'briefAt': '00:00'})
NONWORK[0] = True
ok('비근무일 건너뜀', B._daily_brief_tick().get('skipped') == 'non-workday')
NONWORK[0] = False
r1 = B._daily_brief_tick()
r2 = B._daily_brief_tick()
ok('자동 틱 — 보내고, 같은 날 두 번째는 대상 없음', sorted(r1.get('sent') or []) == ['kim', 'saessak'] and r2.get('skipped') == 'no-targets', (r1, r2))
with open(STATE, 'r', encoding='utf-8') as f:
    st = json.load(f)
ok('lastFired 에 오늘 날짜', (st.get('briefLastFired') or {}).get('saessak') == YMD(TODAY), st)
other = [dict(m) for m in ROSTER]
other[0] = dict(other[0], notifier=False)
reset([('ZED_NIMBUSA32.json', P1, None)], state={'briefAt': '00:00'}, roster=other)
ok('담당 PC 가 아니면 자동 틱은 안 돈다', B._daily_brief_tick().get('skipped') == 'not-notifier')
ok('미리보기(force+only_key) 는 담당이 아니어도 나에게만', B._daily_brief_tick(force=True, only_key='saessak').get('sent') == ['saessak'] and len(SENT) == 1)

print('\n[6] 캐시 — updated_at 이 같으면 프로젝트 파일을 다시 안 내려받는다 · 완료 프로젝트는 안 읽는다')
reset([('ZED_NIMBUSA32.json', P1, None), ('DONE.json', P1, {'completed': True})])
B._daily_brief_tick(force=True, only_key='saessak')
n1 = NAS.downloads.count('개발3팀/ZED_NIMBUSA32.json')
B._daily_brief_tick(force=True, only_key='saessak')
n2 = NAS.downloads.count('개발3팀/ZED_NIMBUSA32.json')
ok('두 번째 틱은 내려받기 0', n1 == 1 and n2 == 1, (n1, n2))
ok('완료 프로젝트는 안 읽었다', 'DONE.json' not in ' '.join(NAS.downloads))

print('\n[7] 돌연변이 — 별칭표를 비우면 "기구" 담당이 빗나간다(하네스가 그 차이를 본다)')
META2 = {'기구담당자': '김새싹'}
P2 = project_doc([row(1, '기구 오늘 마감', '기구', D(-1), D(0))], META2)
reset([('P2.json', P2, None)])
B._daily_brief_tick(force=True, only_key='saessak')
ok('정상: 기구 → ME → 기구담당자 로 잡힌다', my_msg() and '기구 오늘 마감' in my_msg()[0], my_msg())
saved = dict(B.BRIEF_DISC_ALIAS)
B.BRIEF_DISC_ALIAS.clear()
reset([('P2.json', P2, None)])
B._daily_brief_tick(force=True, only_key='saessak')
ok('(돌연변이) 별칭 없이도 "기구" 는 BRIEF_ROLE_FIELD 에 직접 있어 잡힌다 — 표 두 개가 서로 보완', my_msg() and '기구 오늘 마감' in my_msg()[0], my_msg())
B.BRIEF_DISC_ALIAS.update(saved)
saved_rf = dict(B.BRIEF_ROLE_FIELD)
B.BRIEF_ROLE_FIELD.clear()
reset([('P2.json', P2, None)])
r = B._daily_brief_tick(force=True, only_key='saessak')
ok('(돌연변이) 역할표를 비우면 그 업무가 내 것으로 안 잡힌다(어제 보고 없음 안내만 간다)',
   my_msg() and '기구 오늘 마감' not in my_msg()[0] and '마감·지연 업무는 없습니다' in my_msg()[0], (r, my_msg()))
# ══ 🔴 메일에서 들어온 행은 '지연' 으로 안 센다 (2026-11-09) ════════════════
#  실측: 날짜 지난 미완료 1,501건 중 **1,225건(82%)이 메일 행**이었다. 메일 행은
#  "고객이 단가를 물었다 — 8/24" 같은 **사건**이지 누가 끝내는 업무가 아니다.
# ⚠️ 바로 앞 돌연변이 시험이 BRIEF_ROLE_FIELD 를 비워 둔다 — 먼저 되돌리지 않으면
#    여기서 내 업무가 하나도 안 잡혀 **가짜 실패**가 난다(실제로 한 번 틀렸다).
B.BRIEF_ROLE_FIELD.update(saved_rf)
print('\n[9] 메일에서 들어온 행은 지연으로 세지 않는다')
MAIL = '[요청/문의] [고객 \u2192 김새싹]\n[핵심내용]단가 회신 요청\n[출처]x_2026-08-24_a@b.c'
PMAIL = project_doc([
    row(1, '밀린 메일 건', 'PM', D(-30), D(-20), '진행', MAIL),   # 메일 행 · 날짜 지남
    row(1, '밀린 내 업무', 'PM', D(-30), D(-20), '진행'),          # 사람이 적은 업무 · 날짜 지남
    row(1, '오늘 들어온 메일', 'PM', D(0), D(0), '진행', MAIL),    # 메일 행 · 오늘
], META)
reset([('MAILP.json', PMAIL, None)])
B._daily_brief_tick(force=True)
m9 = my_msg()[0] if my_msg() else ''
ok('메일 행은 지연에 안 든다', '밀린 메일 건' not in m9, m9[:260])
ok('사람이 적은 업무는 그대로 지연에 든다', '밀린 내 업무' in m9, m9[:260])
# [2026-11-26] 메일 행은 마감 칸에서도 뺀다 — 마감 날짜는 AI 가 정한 기간이지 메일이 온 날이 아니다.
#    이 행의 메일 발송일([출처])은 08-24 라 '새 메일' 칸에도 안 든다 = 어디에도 안 나온다.
ok('옛 메일 행은 오늘 마감에도 새 메일에도 없다', '오늘 들어온 메일' not in m9, m9[:300])

# 스위치를 끄면 예전처럼 — 지운 게 아니라 끈 것이다.
B.DAILY_BRIEF['skipMailRowsInLate'] = False
reset([('MAILP.json', PMAIL, None)])
B._daily_brief_tick(force=True)
m10 = my_msg()[0] if my_msg() else ''
ok('스위치를 끄면 메일 행도 지연에 든다', '밀린 메일 건' in m10, m10[:260])
B.DAILY_BRIEF['skipMailRowsInLate'] = True

# [2026-12-14 사용자 결정] 핀셋(`_알림`)을 켠 메일 행은 지연에 든다 (프런트 `_ganttMailSkipped` 와 같은 규칙)
_pin = row(1, '핀셋 켠 메일 건', 'PM', D(-30), D(-20), '진행', MAIL)
_pin['_알림'] = True
PPIN = project_doc([_pin, row(1, '핀셋 없는 메일 건', 'PM', D(-30), D(-20), '진행', MAIL)], META)
reset([('PINP.json', PPIN, None)])
B._daily_brief_tick(force=True)
m11 = my_msg()[0] if my_msg() else ''
ok('핀셋 켠 메일 행은 지연에 든다', '핀셋 켠 메일 건' in m11 and '핀셋 없는 메일 건' not in m11, m11[:260])

B.BRIEF_ROLE_FIELD.update(saved_rf)

# ══ 🔧 [2026-11-17] "브리핑은 오는데 업무 정리는 안 온다" — 기간이 길어서(끝나는 날이
#    오늘·이번 주 어디에도 안 걸리는) 지연·마감·시작·이번 주 어디에도 안 잡히는 업무를
#    "진행 중" 한 칸으로 따로 보여 준다. ════════════════════════════════════
print('\n[10] "진행 중" — 지연·마감·시작·이번 주 어디에도 안 걸리는 긴 기간 업무')
PLONG = project_doc([
    row(1, 'PM 긴 진행 업무', 'PM', D(-20), D(30)),     # 오늘이 기간 안 — 지연도 이번주도 아니다
    row(1, 'PM 오늘 마감', 'PM', D(-5), D(0)),           # 오늘 마감 — 진행 중엔 안 겹친다
], META)
B.DAILY_BRIEF['showStartAndProgress'] = True     # [2026-11-26] 기본 OFF — 켰을 때 예전처럼 도는지만 본다
reset([('LONG.json', PLONG, None)])
B._daily_brief_tick(force=True, only_key='saessak')
m10b = my_msg()[0] if my_msg() else ''
B.DAILY_BRIEF['showStartAndProgress'] = False
ok('긴 기간 업무가 "진행 중" 에 뜬다', '진행 중' in m10b and 'PM 긴 진행 업무' in m10b, m10b)
ok('오늘 마감인 업무는 "진행 중" 에 안 겹친다(이미 오늘 마감에 있다)',
   m10b.count('PM 오늘 마감') == 1, m10b)

PNONE = project_doc([
    row(1, '7일 밖 먼 미래', 'PM', D(20), D(40)),
    row(1, '오늘 마감 하나는 있어야 발송된다', 'PM', D(-1), D(0)),   # 메시지가 실제로 가게만 둔다
], META)
reset([('FUTURE.json', PNONE, None)])
B._daily_brief_tick(force=True, only_key='saessak')
m10c = my_msg()[0] if my_msg() else ''
ok('메시지는 간다(아래 부재 확인이 "발송 자체가 없어서"가 아니게)', bool(m10c), m10c)
ok('아직 시작 안 한 업무는 "진행 중" 에 안 든다(오늘이 기간 밖)', '진행 중' not in m10c, m10c)

# ══ 🗺 [2026-11-17] 색인의 file_name 이 낡았어도(다른 PC 에서 고쳐 저장) drive_file_id 로
#    다시 풀어 읽는다 — 실측(2026-11-17): 개발3팀 28개 중 7개가 이 모양으로 "읽기 실패" 였다.
#    ════════════════════════════════════════════════════════════════════
print('\n[11] 색인 file_name 이 낡았어도 drive_file_id 로 다시 풀어 읽는다')
PRENAMED = project_doc([row(1, 'PM 이사간 업무 오늘 마감', 'PM', D(-5), D(0))], META)
reset([('ZED_NIMBUSA32.json', P1, None)])
# ⚠️ 색인엔 옛 이름(`OLD_NAME.json`)이 남아 있지만, 실제 파일은 이미 `NEW_NAME.json` 으로
#    저장돼 있다 — `nas_id_map.json` 만 그 사실을 안다.
NAS.files['개발3팀/NEW_NAME.json'] = json.dumps(PRENAMED, ensure_ascii=False)
idx = json.loads(NAS.files['App_Config/project_index.json'])
idx['projects'].append({'file_name': 'OLD_NAME.json', 'team': '개발3팀',
                         'updated_at': '2026-11-08T00:00:00', 'completed': False,
                         'drive_file_id': 'nas_f_renamed'})
NAS.files['App_Config/project_index.json'] = json.dumps(idx, ensure_ascii=False)
NAS.files['App_Config/nas_id_map.json'] = json.dumps({'map': {'nas_f_renamed': '개발3팀/NEW_NAME.json'}}, ensure_ascii=False)
r11 = B._daily_brief_tick(force=True, only_key='saessak')
m11 = my_msg()[-1] if my_msg() else ''
ok('옛 이름으로는 못 읽어도 id 로 다시 찾아 업무를 담는다', 'PM 이사간 업무 오늘 마감' in m11, m11)
ok('errors 로 세지 않는다(다시 찾아 읽었으니 실패가 아니다)', r11.get('projectsFailed', 0) == 0, r11)

# 👤 [2026-11-23] 담당자 직접 지정(`_담당자`)은 역할보다 먼저 — 프런트 js/59 isMine·js/62 와 같은 규칙.
_r1 = row(1, '직접 지정 업무', 'FW', TODAY, TODAY)
_r1['_담당자'] = '홍길동, 김철수'
_r2 = row(1, '역할 업무', 'FW', TODAY, TODAY)
_items = B._brief_scan_project(project_doc([_r1, _r2], meta={'FW담당자': '김새싹'}), 'P')
_by = {it['name']: it['who'] for it in _items}
ok('직접 지정이 있으면 그 이름만(역할 담당자는 빠진다)', _by.get('직접 지정 업무') == {'홍길동', '김철수'}, _by)
ok('직접 지정이 없으면 예전처럼 역할로', _by.get('역할 업무') == {'김새싹'}, _by)

# 📧 [2026-11-24] 상세내용 `[요청][보낸이 → 받는이]` 의 받는이(사내)가 역할보다 먼저 — js/59 `_mailContentOwner` 사본.
#    가짜는 주소록 경계(_load_address_book) 하나.
_real_book = B._load_address_book
B._load_address_book = lambda force=False: [
    {'name': '한물뿌', 'email': 'jj@kortek.co.kr'},
    {'name': 'Mike', 'nameEn': 'Mike', 'email': 'mike@customer.com'},
]
try:
    NL = chr(10)
    _c1 = row(1, '검토요청 업무', 'HW', TODAY, TODAY, content='[검토요청][김새싹 → 한물뿌, 윤떡잎책임] 2026-11-23' + NL + '[핵심내용]x' + NL + '[출처]y')
    _c2 = row(1, '고객에게 회신', 'HW', TODAY, TODAY, content='[회신][김새싹 → Mike]' + NL + '[핵심내용]x')
    _c3 = row(1, '고객만 적힌 줄', 'HW', TODAY, TODAY, content='[문의][고객 → Mike]' + NL + '[핵심내용]x')
    _c4 = row(1, '직접 지정이 이김', 'HW', TODAY, TODAY, content='[검토요청][김새싹 → 한물뿌]' + NL + '[핵심내용]x')
    _c4['_담당자'] = '홍길동'
    _items2 = B._brief_scan_project(project_doc([_c1, _c2, _c3, _c4], meta={'HW담당자': '문씨앗,강덩굴'}), 'P')
    _by2 = {it['name']: it['who'] for it in _items2}
    ok('상세내용 받는이(사내, 직함 뗌)가 담당자 — 역할 담당자는 빠진다', _by2.get('검토요청 업무') == {'한물뿌', '윤떡잎'}, _by2)
    ok('받는이가 외부면 보낸이(사내)', _by2.get('고객에게 회신') == {'김새싹'}, _by2)
    ok('사람이 안 잡히면 예전처럼 역할로', _by2.get('고객만 적힌 줄') == {'문씨앗', '강덩굴'}, _by2)
    ok('직접 지정이 상세내용보다 먼저', _by2.get('직접 지정이 이김') == {'홍길동'}, _by2)
finally:
    B._load_address_book = _real_book

# ══ ☀️ [2026-11-26] 새 구성 — 어제 보고·팀 막힌 일·새 메일(발송일 기준)·마감(메일 행 제외) ════════
print('\n[13] 새 구성 — 📔 어제 보고 · 👥 팀 막힌 일 · 📨 새 메일 · 진짜 마감')
SRC_NEW = '[요청/문의] [고객 \u2192 김새싹]\n[핵심내용]샘플 수량 확인 요청\n[To do]수량 회신\n[출처]x_%s_a@b.c' % YMD(D(-1))
SRC_WKD = '[공유] [고객 \u2192 김새싹]\n[핵심내용]일정 공유\n[출처]x_%s 09:12_a@b.c' % D(-1).strftime('%d %b %Y')
SRC_OLD = '[요청/문의] [고객 \u2192 김새싹]\n[핵심내용]옛 건\n[To do]옛 할 일\n[출처]x_%s_a@b.c' % YMD(D(-20))
PNEW = project_doc([
    row(1, '샘플 수량 메일', 'PM', D(-1), D(5), '진행', SRC_NEW),     # 어제 온 메일 · 마감은 이번 주
    row(1, '영문 날짜 메일', 'PM', D(-1), D(0), '진행', SRC_WKD),     # 어제 온 메일([출처] 영문 날짜) · 마감 오늘
    row(1, '옛 메일 진행중', 'PM', D(-20), D(3), '진행', SRC_OLD),     # 20일 전 메일 · 기간이 오늘에 걸침
    row(1, '사람 업무 이번주', 'PM', D(-3), D(2)),                      # 진짜 업무 · 이번 주 마감
], META)
ROSTER2 = [dict(ROSTER[0], briefTeam=True), ROSTER[1], ROSTER[2],
           {'key': 'other', 'name': '타팀원', 'team': '개발1팀', 'tgChatId': '333'}]
reset([('NEW.json', PNEW, None)], roster=ROSTER2)
NAS.files[B._daily_rel(yday, 'saessak')] = json.dumps({'items': [
    {'name': '승인원 정리', 'project': 'ZED_NIMBUSA32.json', 'note': '정리함', 'next': '고객 회신 확인', 'issue': ''},
    {'name': '샘플 출하', 'project': 'ZED_BASALTON', 'next': '', 'issue': '포장재 입고 지연'}]}, ensure_ascii=False)
NAS.files[B._daily_rel(yday, 'kim')] = json.dumps({'items': [
    {'name': '회로 검토', 'project': 'P', 'issue': '부품 단종 — 대체품 필요'},
    {'name': '문제 없는 일', 'project': 'P', 'next': '계속'}]}, ensure_ascii=False)
NAS.files[B._daily_rel(yday, 'other')] = json.dumps({'items': [{'name': '남의 팀 일', 'issue': '다른 팀 막힘'}]}, ensure_ascii=False)
B._daily_brief_tick(force=True)
m13 = my_msg()[0] if my_msg() else ''
ok('📔 어제 적은 해야 할 일(업무·프로젝트·글)', '어제(' in m13 and '고객 회신 확인' in m13 and '[ZED_NIMBUSA32]' in m13 and '승인원 정리' in m13, m13)
ok('⛔ 어제 적은 막힌 일', '막힌 일' in m13 and '포장재 입고 지연' in m13, m13)
ok('👥 팀 막힌 일 — 같은 팀 김팀원 것만', '팀원이 어제 적은 막힌 일' in m13 and '김팀원' in m13 and '부품 단종' in m13, m13)
ok('👥 다른 팀·막힘 없는 항목은 안 든다', '다른 팀 막힘' not in m13 and '문제 없는 일' not in m13, m13)
ok('📨 어제 온 메일 업무 + To do', '들어온 메일 업무' in m13 and '샘플 수량 메일' in m13 and 'To do: 수량 회신' in m13, m13)
ok('📨 [출처] 영문 날짜(25 Nov 2026)도 읽는다 · To do 없으면 핵심내용', '영문 날짜 메일' in m13 and '일정 공유' in m13, m13)
ok('20일 전 메일 행은 어디에도 없다(기간이 오늘에 걸쳐도)', '옛 메일 진행중' not in m13, m13)
ok('메일 행은 마감 칸에 중복으로 안 나온다', m13.count('샘플 수량 메일') == 1 and m13.count('영문 날짜 메일') == 1, m13)
ok('진짜 업무는 이번 주 마감에', '이번 주 마감' in m13 and '사람 업무 이번주' in m13, m13)
ok('어제 보고가 있으니 "없습니다" 줄은 없다', '어제 일일보고가 <b>없습니다</b>' not in m13, m13)
km13 = [x for c, x in SENT if c == '222'][0]
ok('👥 briefTeam 안 켠 김팀원에겐 팀 칸이 없다', '팀원이 어제 적은 막힌 일' not in km13, km13)
ok('👥 김팀원 자기 막힌 일은 자기 칸에', '부품 단종' in km13 and '어제 적은 막힌 일' in km13, km13)
om = [x for c, x in SENT if c == '333']
ok('타팀원 — 자기 막힌 일만', om and '다른 팀 막힘' in om[0] and '부품 단종' not in om[0], om)

# 팀원 보고 읽기가 실패하면(권한 등) 그 사람 몫만 빠지고 브리핑은 간다
reset([('NEW.json', PNEW, None)], roster=ROSTER2)
NAS.fail_read.add(B._daily_rel(yday, 'kim'))
B._daily_brief_tick(force=True, only_key='saessak')
m13b = my_msg()[0] if my_msg() else ''
ok('팀원 보고 읽기 실패 → 그 사람만 빠지고 발송', bool(m13b) and '부품 단종' not in m13b, m13b)

# 볼 게 어제 보고뿐이어도 보낸다(할 일이 있으니까)
reset([('X.json', EMPTY, None)])
NAS.files[B._daily_rel(yday, 'saessak')] = json.dumps({'items': [{'name': 'a', 'next': '이어서 할 것'}]}, ensure_ascii=False)
B._daily_brief_tick(force=True, only_key='saessak')
ok('어제 적은 할 일만 있어도 발송', len(my_msg()) == 1 and '이어서 할 것' in my_msg()[0], my_msg())
# 옛 보고-단위 next/issue 도 읽는다
reset([('X.json', EMPTY, None)])
NAS.files[B._daily_rel(yday, 'saessak')] = json.dumps({'next': '옛 서식 할 일', 'issue': '옛 서식 막힘'}, ensure_ascii=False)
B._daily_brief_tick(force=True, only_key='saessak')
ok('옛 서식(보고-단위 next/issue)도 읽는다', my_msg() and '옛 서식 할 일' in my_msg()[0] and '옛 서식 막힘' in my_msg()[0], my_msg())

try:
    os.remove(STATE)
except OSError:
    pass
print('\n결과: %d/%d 통과' % (PASS[0], PASS[0] + FAIL[0]))
sys.exit(1 if FAIL[0] else 0)
