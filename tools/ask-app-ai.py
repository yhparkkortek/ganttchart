# -*- coding: utf-8 -*-
"""🤖 열린 앱의 AI 문답에 **밖에서** 묻는다 — 텔레그램 다리와 같은 큐를 쓴다 (2026-11-08)

    py -3 tools/ask-app-ai.py "999001 재고 확인해줘"
    py -3 tools/ask-app-ai.py --timeout 120 "이번 주 마감 업무"
    py -3 tools/ask-app-ai.py --reload          # 열린 앱 새로고침(새 코드 배포 뒤, 저장 안 한 변경이 있으면 거절)

어떻게: NAS `App_Config/TelegramAI/<내key>__cli<ts>.json` 에 요청(reply:'file')을 떨어뜨리고,
`answers/cli<ts>.json` 이 생길 때까지 기다려 출력한다. 답하는 건 **그 PC 에 열린 앱**(js/60)이다 —
앱이 꺼져 있으면 시간 초과로 끝난다(이 스크립트는 AI 를 직접 부르지 않는다. 키는 앱에만 있다).

왜 이 모양인가: AI 문답(로컬 명령·SAP·그룹웨어·도구 루프)은 전부 프런트에 있다. 그걸 파이썬으로
베끼지 않고, 어떤 도구(배치·엑셀 매크로·다른 스크립트)든 이 큐 한 곳으로 묻게 한다.
"""
import argparse
import io
import json
import os
import sys
import time

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

Q_DIR = 'App_Config/TelegramAI'          # kortek_backend.TG_AI_QUEUE_DIR / js/60 TG_QA_BRIDGE.dir 와 같다


def wait_reload(nas_dsm, rid, by, limit=240):
    """🔁 '새로고침합니다' 는 예고일 뿐이다 — 새 페이지가 떴다는 알림(answers/<id>__reload.json, js/60)을 기다려 확인한다 (2026-12-15)"""
    rel = '%s/answers/%s__reload.json' % (Q_DIR, rid)
    t0 = time.time()
    while time.time() - t0 < limit:
        time.sleep(3)
        try:
            j = json.loads(nas_dsm.download(nas_dsm.abs_path(rel)).decode('utf-8'))
        except Exception:
            continue
        b = j.get('by') or {}
        print('\n%s %s\n[탭 %s → %s · 도면뷰어 코드 v=%s]' % ('✅' if j.get('ok') else '⚠️', j.get('text') or '', by.get('tab', '?'), b.get('tab', '?'), b.get('js', '?')))
        try:
            nas_dsm.remove(nas_dsm.abs_path(rel), verify=False)
        except Exception:
            pass
        return 0 if j.get('ok') else 1
    print('\n⚠️ %d초 안에 새 페이지 알림이 없습니다 — 새로고침됐는지 확인 못 했습니다(이 알림이 없는 옛 코드 탭이면 F5 가 필요합니다).' % limit)
    return 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('question', nargs='?', default='')
    ap.add_argument('--open', default='', help='열린 앱에서 이 이름의 프로젝트를 연다(색인에서 하나만 맞을 때)')
    ap.add_argument('--reload', action='store_true',
                    help='열린 앱을 새로고침(저장 안 한 변경이 있으면 앱이 거절). 배포한 새 코드로 다시 확인할 때')
    ap.add_argument('--timeout', type=int, default=180)
    ap.add_argument('--tab', default='', help='이 탭(답 끝의 [답한 탭 X])만 처리하게 — 1분 지나면 아무 탭')
    ap.add_argument('--key', default='', help='내 계정 key(비우면 nas_login_config 의 user)')
    ap.add_argument('--human', action='store_true',
                    help='사람이 쓰는 탭에 보낸다(옛 동작). 기본은 디버깅 전용 탭(주소 ?qabot=1)만 — 사람 탭에 끼어들지 않게(2026-12-10)')
    a = ap.parse_args()

    import nas_dsm
    cfg = nas_dsm.load_config() or {}
    key = (a.key or cfg.get('user') or '').strip().lower()
    if not key:
        print('내 NAS 계정을 모른다 — nas_set_login.py 로 먼저 저장할 것')
        return 2
    if not nas_dsm.status().get('ok'):
        nas_dsm.login_once()
    rid = 'cli%d' % int(time.time() * 1000)
    rel = '%s/%s__%s.json' % (Q_DIR, key, rid)
    doc = {'id': rid, 'key': key, 'name': 'CLI', 'chatId': '', 'text': a.question,
           'via': 'cli', 'reply': 'file', 'at': time.strftime('%Y-%m-%dT%H:%M:%S')}
    if a.tab:
        doc['tab'] = a.tab.strip()
    if not a.human:
        doc['bot'] = True                 # js/60 — 디버깅 전용 탭(?qabot=1)만 받는다
    if a.open:
        doc['action'] = 'open'; doc['file'] = a.open      # js/60 TG_QA_ACTIONS.open
    elif a.reload:
        doc['action'] = 'reload'          # js/60 TG_QA_ACTIONS.reload
    elif not a.question:
        print('질문을 적거나 --reload 를 주세요')
        return 2
    nas_dsm.put(nas_dsm.abs_path(rel), json.dumps(doc, ensure_ascii=False).encode('utf-8'))
    ans_rel = '%s/answers/%s.json' % (Q_DIR, rid)
    print('접수: %s  (앱이 켜져 있어야 답합니다)' % rel)
    t0 = time.time()
    while time.time() - t0 < a.timeout:
        time.sleep(3)
        try:
            raw = nas_dsm.download(nas_dsm.abs_path(ans_rel))
        except Exception:
            continue
        try:
            j = json.loads(raw.decode('utf-8'))
        except Exception:
            continue
        print('\n' + str(j.get('text') or ''))
        by = j.get('by') or {}
        if by:      # 어느 탭·어느 판 코드가 답했나(탭이 둘이면 옛 코드가 답할 수 있다)
            print('\n[답한 탭 %s · 문답 코드 v=%s · 열린 시각 %s · %s]' % (by.get('tab', '?'), by.get('qaJs', '?'), by.get('loadedAt', '?'), by.get('page', '?')))
        try:
            nas_dsm.remove(nas_dsm.abs_path(ans_rel), verify=False)
        except Exception:
            pass
        if a.reload:
            return 1 if str(j.get('text') or '').startswith('⚠️') else wait_reload(nas_dsm, rid, by)
        return 0
    print('시간 초과(%ds) — 앱이 열려 있지 않거나 아직 처리 중입니다. 요청은 큐에 남아 있습니다(2시간 뒤 만료).' % a.timeout)
    if not a.human:
        print('  (디버깅 전용 탭 — 주소 끝에 ?qabot=1 을 붙여 연 탭 — 만 받습니다. 그 탭이 없으면 --human 으로 사람 탭에)')
    return 1


if __name__ == '__main__':
    sys.exit(main())
