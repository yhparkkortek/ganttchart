# -*- coding: utf-8 -*-
"""🚦 SAP 작업 줄 세우기(kortek_backend.py `_run_sap_bridge`) — 동시에 들어온 SAP 요청이
겹치지 않고 들어온 순서대로 하나씩 돌며, 모두 답을 받는가.

  돌리는 법:  py -3 tests/test_sap_queue.py

  가짜는 SAP 을 실제로 부르는 경계 `_run_sap_bridge_now` 하나뿐(잠깐 자고 기록만 남긴다).
  줄 세우기·취소(/sap-cancel)·상태(/sap-queue)는 진짜 코드와 진짜 라우트로 돈다.
"""
import os
import sys
import threading
import time

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

PASS, FAIL = [], []


def check(name, cond, detail=''):
    (PASS if cond else FAIL).append(name)
    print(('  ok   ' if cond else '  FAIL ') + name + (('  — ' + str(detail)) if detail and not cond else ''))


def main():
    import kortek_backend as kb
    log, active, overlap = [], [0], [False]
    lk = threading.Lock()

    slot_unavail = [False]

    def fake_now(extra_args, timeout, log_prefix, env=None):
        slot = (env or {}).get('KORTEK_SAP_SLOT')
        if slot and slot_unavail[0]:
            return {'ok': False, 'slotUnavailable': True, 'error': 'BOM 전용 세션을 못 씀: 테스트'}, 200
        with lk:
            if not slot and extra_args[0] not in kb.SAP_QUEUE_POLICY['free']:
                active[0] += 1
                if active[0] > 1:
                    overlap[0] = True
            log.append(('slot' + str(slot or ''), extra_args[1] if len(extra_args) > 1 else ''))
            log.append(('start', extra_args[1] if len(extra_args) > 1 else extra_args[0]))
        time.sleep(float(extra_args[2]) if len(extra_args) > 2 else 0.2)
        with lk:
            if not slot and extra_args[0] not in kb.SAP_QUEUE_POLICY['free']:
                active[0] -= 1
            log.append(('end', extra_args[1] if len(extra_args) > 1 else extra_args[0]))
        return {'ok': True, 'who': extra_args[1] if len(extra_args) > 1 else ''}, 200

    kb._run_sap_bridge_now = fake_now
    c = kb.app.test_client()

    print('\n[1] 동시에 6건 — 겹치지 않고 들어온 순서대로, 모두 답을 받는다')
    res = {}

    def go(name, delay_start):
        time.sleep(delay_start)
        res[name] = kb._run_sap_bridge(['fetch_zmm009_material_list', name, '0.25'], 30, 'test')

    ths = [threading.Thread(target=go, args=('job%d' % i, i * 0.03)) for i in range(6)]
    [t.start() for t in ths]
    time.sleep(0.4)
    q = c.get('/sap-queue').get_json()
    check('/sap-queue 가 도는 것과 기다리는 것을 보여 준다', q['running'] == 'fetch_zmm009_material_list' and len(q['waiting']) >= 3, q)
    [t.join() for t in ths]
    check('6건 모두 답을 받았다', all(res.get('job%d' % i, ({}, 0))[0].get('ok') for i in range(6)), res)
    check('두 작업이 동시에 돈 적이 없다', not overlap[0])
    starts = [n for k, n in log if k == 'start']
    check('들어온 순서대로 돌았다', starts == ['job%d' % i for i in range(6)], starts)
    check('기다린 작업엔 queuedSec 가 실린다', res['job5'][0].get('queuedSec', 0) >= 1, res['job5'][0])
    check('첫 작업엔 queuedSec 가 없다', 'queuedSec' not in res['job0'][0], res['job0'][0])

    print('\n[2] 진단(덤프·화면 읽기)은 줄을 안 선다')
    log.clear()
    t = threading.Thread(target=lambda: kb._run_sap_bridge(['fetch_zmm009_material_list', 'long', '1.0'], 30, 'test'))
    t.start(); time.sleep(0.1)
    t0 = time.time()
    r = kb._run_sap_bridge(['dump_screen_tree', 'dump', '0.05'], 30, 'test')
    check('덤프는 앞 작업을 기다리지 않는다', r[0].get('ok') and time.time() - t0 < 0.5, time.time() - t0)
    t.join()

    print('\n[3] /sap-cancel — 기다리던 작업도 같이 멈추고, 그 뒤 새 작업은 정상')
    res.clear()

    def go2(name, d):
        time.sleep(d)
        res[name] = kb._run_sap_bridge(['fetch_zmm009_material_list', name, '0.6'], 30, 'test')
    ths = [threading.Thread(target=go2, args=('c%d' % i, i * 0.03)) for i in range(3)]
    [t.start() for t in ths]
    time.sleep(0.25)
    j = c.post('/sap-cancel').get_json()
    check('취소가 기다리던 작업 수를 알려 준다', j.get('dropped') == 2, j)
    [t.join() for t in ths]
    check('도는 중이던 첫 작업은 끝까지(가짜는 kill 대상이 없다)', res['c0'][0].get('ok'), res['c0'])
    check('기다리던 둘은 취소로 답한다', res['c1'][0].get('cancelled') and res['c2'][0].get('cancelled'), res)
    r = kb._run_sap_bridge(['fetch_zmm009_material_list', 'after', '0.05'], 30, 'test')
    check('취소 뒤 새 작업은 바로 돈다(줄이 멈추지 않음)', r[0].get('ok') and 'queuedSec' not in r[0], r)

    print('\n[4] 너무 오래 기다리면 돌리지 않고 이유를 말한다 — 그 뒤 줄은 이어진다')
    old = kb.SAP_QUEUE_POLICY['maxWaitSec']
    kb.SAP_QUEUE_POLICY['maxWaitSec'] = 0.3
    res.clear()
    ta = threading.Thread(target=lambda: res.__setitem__('a', kb._run_sap_bridge(['fetch_zmm009_material_list', 'a', '1.0'], 30, 'test')))
    ta.start(); time.sleep(0.05)
    rb = kb._run_sap_bridge(['fetch_zmm009_material_list', 'b', '0.05'], 30, 'test')
    check('기다림 상한을 넘긴 작업은 busy 로 답한다', rb[0].get('busy') and not rb[0].get('ok'), rb)
    kb.SAP_QUEUE_POLICY['maxWaitSec'] = old
    ta.join()
    rc = kb._run_sap_bridge(['fetch_zmm009_material_list', 'c', '0.05'], 30, 'test')
    check('건너뛴 표 때문에 줄이 멈추지 않는다', rc[0].get('ok') and 'queuedSec' not in rc[0], rc)

    print('\n[5] 🪟 BOM 전개는 전용 세션 칸에서 — 다른 작업과 동시에, 칸 수만큼')
    log.clear(); res.clear(); overlap[0] = False
    t0 = time.time()
    def run(name, act, d):
        time.sleep(d)
        res[name] = (kb._run_sap_bridge([act, name, '0.6'], 30, 'test'), time.time() - t0)
    ths = [threading.Thread(target=run, args=a) for a in
           [('serial', 'create_reservation', 0), ('bom1', 'fetch_bom', 0.02), ('bom2', 'fetch_bom', 0.04), ('bom3', 'fetch_bom', 0.06)]]
    [t.start() for t in ths]
    time.sleep(0.3)
    q = c.get('/sap-queue').get_json()
    check('/sap-queue 가 칸 두 개를 보여 주고 셋째는 기다린다', len(q.get('slots', {})) == 2 and q.get('slotWaiting') == 1, q)
    [t.join() for t in ths]
    check('예약과 BOM 두 개가 같이 돌았다(0.6초 일 3개가 ~0.6초에)', res['bom1'][1] < 1.0 and res['bom2'][1] < 1.0 and res['serial'][1] < 1.0, {k: round(v[1], 2) for k, v in res.items()})
    check('셋째 BOM 은 칸이 빌 때까지 기다렸다가 답한다', res['bom3'][0][0].get('ok') and 1.0 < res['bom3'][1] < 1.6 and res['bom3'][0][0].get('queuedSec', 0) >= 0.5 or res['bom3'][0][0].get('ok') and res['bom3'][1] > 1.0, res['bom3'])
    check('BOM 응답에 칸 번호가 실린다', res['bom1'][0][0].get('sapSlot') in (1, 2) and res['bom2'][0][0].get('sapSlot') in (1, 2) and res['bom1'][0][0]['sapSlot'] != res['bom2'][0][0]['sapSlot'], res)
    check('줄 쪽 작업은 칸 번호가 없다', 'sapSlot' not in res['serial'][0][0], res['serial'])

    print('\n[6] 전용 세션을 못 쓰면 첫 세션 줄로 다시 돈다')
    slot_unavail[0] = True
    log.clear()
    r = kb._run_sap_bridge(['fetch_bom', 'fb', '0.05'], 30, 'test')
    check('칸을 못 쓰면 줄에서 돌아 답한다', r[0].get('ok') and 'sapSlot' not in r[0] and ('slot', 'fb') in log, (r, log))
    slot_unavail[0] = False
    check('칸 자리는 모두 비었다', not kb._SAP_QUEUE['slotsBusy'], kb._SAP_QUEUE['slotsBusy'])

    print('\n결과: %d/%d 통과' % (len(PASS), len(PASS) + len(FAIL)))
    sys.exit(1 if FAIL else 0)


if __name__ == '__main__':
    main()
