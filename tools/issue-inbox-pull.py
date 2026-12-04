"""🐛 버그/문제 기록 — 새로 들어온 사람 기록만 뽑는다(읽기 전용).

NAS `Backups/SAP_Issues/issues_*.json` 을 로컬 백엔드(127.0.0.1:5000)를 거쳐 읽고,
사람이 남긴 기록(🐛·🧩·🏭·🚩) 중 docs/issue-inbox.md 표에 아직 없는 id 만 출력한다.

    python -I -X utf8 tools/issue-inbox-pull.py            # 새 기록만
    python -I -X utf8 tools/issue-inbox-pull.py --all      # 전부

NAS 에는 아무것도 쓰지 않는다.
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request

BACKEND = 'http://127.0.0.1:5000'
FOLDER = 'Backups/SAP_Issues'
HUMAN = {'bug_report', 'feature_request', 'sap_feature_request', 'user_flag', 'route_wrong'}
LEDGER = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'issue-inbox.md')


def _get(path, timeout=60):
    return urllib.request.urlopen(BACKEND + path, timeout=timeout).read()


def main():
    show_all = '--all' in sys.argv
    try:
        lst = json.loads(_get('/nas/app/list?rel=' + urllib.parse.quote(FOLDER), 30))
    except Exception as e:
        print('❌ 백엔드/NAS 목록 실패 — 백엔드가 떠 있고 NAS 에 로그인돼 있어야 합니다:', e)
        return 2
    if not lst.get('ok'):
        print('❌ NAS 목록 실패:', lst.get('message'))
        return 2
    known = set()
    if not show_all and os.path.exists(LEDGER):
        known = set(re.findall(r'ev_[0-9a-z]+_[0-9a-z]+', open(LEDGER, encoding='utf-8').read()))
    rows, fails = [], []
    for it in lst.get('items', []):
        name = it.get('name') or ''
        if not name.startswith('issues_'):
            continue
        try:
            d = json.loads(_get('/nas/app/get?rel=' + urllib.parse.quote(FOLDER + '/' + name)).decode('utf-8'))
        except Exception as e:
            fails.append('%s: %s' % (name, e))
            continue
        evs = d.get('events', []) if isinstance(d, dict) else d
        for e in evs:
            if e.get('kind') in HUMAN and e.get('id') not in known:
                rows.append(e)
    rows.sort(key=lambda e: e.get('ts') or '')
    for e in rows:
        p = e.get('params') or {}
        r = e.get('result') or {}
        print('-----')
        print('id   :', e.get('id'))
        print('날짜 :', e.get('ts'), '| 누가:', e.get('user'), '| 종류:', e.get('kind'), '| 화면:', e.get('route') or p.get('tab') or '')
        print('내용 :', e.get('user_note') or r.get('errorRaw') or '(내용 없음)')
        if p.get('q'):
            print('질문 :', p.get('q'))
        if p.get('lastQs'):
            print('직전 문답:', ' / '.join(p.get('lastQs')))
    print('=====')
    print('새 기록 %d건%s' % (len(rows), ' (전체)' if show_all else ''))
    if fails:
        print('⚠️ 읽지 못한 파일 %d개:' % len(fails))
        for f in fails:
            print('  ', f)
    return 0


if __name__ == '__main__':
    sys.exit(main())
