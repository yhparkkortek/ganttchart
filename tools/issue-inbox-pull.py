"""🐛 버그/문제 기록 + 🤖 'AI 문답이 못 했다' 신호 — 새로 들어온 것만 뽑는다(NAS 는 읽기만).

NAS `Backups/SAP_Issues/issues_*.json` 을 로컬 백엔드(127.0.0.1:5000)를 거쳐 읽는다.

  ① 사람 기록(🐛·🧩·🏭·🚩) — docs/issue-inbox.md 표에 아직 없는 id 만, 한 건씩
  ② AI 가 못 했다/엉뚱했다 자동 신호(지원 안 함·도구 실패·재질문·👎 …) — 장부의
     `자동 신호 확인 시각:` 뒤에 생긴 것만, 같은 요청끼리 묶어 건수와 함께

    python -I -X utf8 tools/issue-inbox-pull.py            # 새 것만
    python -I -X utf8 tools/issue-inbox-pull.py --all      # 전부
    python -I -X utf8 tools/issue-inbox-pull.py --mark     # ② 를 다 봤다 — 장부의 확인 시각을 지금 본 마지막 시각으로

--mark 는 장부(docs/issue-inbox.md) 한 줄만 고친다. NAS 에는 아무것도 쓰지 않는다.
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
# js/30 AI_FAIL_KINDS 와 같은 목록(route_wrong 은 사람이 누르는 🚩 라 ① 로 간다)
AI_FAIL = {'sap_unsupported': '🏭 SAP 기능 없음', 'sap_needs_arg': '🏭 입력값 부족', 'chain_unsupported': '🔗 이어서 하기 미지원',
           'qa_tool_fail': '🛠 도구 실패', 'reask': '🔁 같은 질문 다시', 'user_thumbs_down': '👎 답변 불만', 'reroute': '🧭 분류 바꿈'}
LEDGER = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'issue-inbox.md')
MARK_RE = re.compile(r'(자동 신호 확인 시각:\s*`?)([0-9T:.\-Z]*)(`?)')


def _get(path, timeout=60):
    return urllib.request.urlopen(BACKEND + path, timeout=timeout).read()


def _question(e):
    p = e.get('params') or {}
    return (p.get('q') or e.get('question') or '').strip()


def _print_chat(chat, indent='  '):
    for m in chat or []:
        who = '🙋' if m.get('r') == 'u' else ('⚠️🤖' if m.get('err') else '🤖')
        t = (m.get('t') or '').replace('\n', '\n' + indent + '   ')
        print(f'{indent}{who} {t}')


def main():
    show_all = '--all' in sys.argv
    do_mark = '--mark' in sys.argv
    try:
        lst = json.loads(_get('/nas/app/list?rel=' + urllib.parse.quote(FOLDER), 30))
    except Exception as e:
        print('❌ 백엔드/NAS 목록 실패 — 백엔드가 떠 있고 NAS 에 로그인돼 있어야 합니다:', e)
        return 2
    if not lst.get('ok'):
        print('❌ NAS 목록 실패:', lst.get('message'))
        return 2
    ledger = open(LEDGER, encoding='utf-8').read() if os.path.exists(LEDGER) else ''
    known = set() if show_all else set(re.findall(r'ev_[0-9a-z]+_[0-9a-z]+', ledger))
    mm = MARK_RE.search(ledger)
    mark = '' if show_all or not mm else mm.group(2)

    human, auto, fails = [], [], []
    for it in lst.get('items', []):
        name = it.get('name') or ''
        if not name.startswith('issues_'):
            continue
        try:
            d = json.loads(_get('/nas/app/get?rel=' + urllib.parse.quote(FOLDER + '/' + name)).decode('utf-8'))
        except Exception as e:
            fails.append('%s: %s' % (name, e))
            continue
        for e in (d.get('events', []) if isinstance(d, dict) else d):
            k = e.get('kind')
            if k in HUMAN and e.get('id') not in known:
                human.append(e)
            elif k in AI_FAIL and (e.get('ts') or '') > mark:
                auto.append(e)

    human.sort(key=lambda e: e.get('ts') or '')
    print('#### ① 사람 기록 (🐛·🧩·🏭·🚩)')
    for e in human:
        p, r = e.get('params') or {}, e.get('result') or {}
        print('-----')
        print('id   :', e.get('id'))
        print('날짜 :', e.get('ts'), '| 누가:', e.get('user'), '| 종류:', e.get('kind'), '| 화면:', e.get('route') or p.get('tab') or '')
        print('내용 :', e.get('user_note') or r.get('errorRaw') or '(내용 없음)')
        if _question(e):
            print('질문 :', _question(e))
        if e.get('chat'):
            print('대화 :')
            _print_chat(e['chat'])
        elif p.get('lastQs'):
            print('직전 문답:', ' / '.join(p.get('lastQs')))
    print('=> 새 사람 기록 %d건' % len(human))

    # ② 같은 요청끼리 — 시그니처가 있으면 그것, 없으면 질문 글자(공백 정리)로 묶는다
    groups = {}
    for e in sorted(auto, key=lambda e: e.get('ts') or ''):
        p = e.get('params') or {}
        key = (e.get('kind'), p.get('sig') or re.sub(r'\s+', ' ', _question(e))[:80] or e.get('tool') or '?')
        g = groups.setdefault(key, {'n': 0, 'users': set(), 'first': e.get('ts'), 'last': e})
        g['n'] += 1
        g['users'].add(e.get('user') or '?')
        g['last'] = e
    print('\n#### ② AI 문답이 못 했다/엉뚱했다 (자동 신호, 확인 시각 %s 이후)' % (mark or '처음'))
    for (kind, _sig), g in sorted(groups.items(), key=lambda kv: -kv[1]['n']):
        e = g['last']
        print('-----')
        print('%s ×%d  (%s ~ %s, %s)' % (AI_FAIL.get(kind, kind), g['n'], (g['first'] or '')[:10], (e.get('ts') or '')[:10], ', '.join(sorted(g['users']))))
        print('질문 :', _question(e) or '(없음)')
        if e.get('tool'):
            print('도구 :', e.get('tool'), '| 오류:', (e.get('message') or '')[:200])
        p = e.get('params') or {}
        if p.get('caps'):
            print('비슷한 기존 기능:', p.get('caps'))
        if e.get('chat'):
            print('대화(마지막 1건) :')
            _print_chat(e['chat'])
    last_ts = max([e.get('ts') or '' for e in auto] or [mark])
    print('=> 자동 신호 %d건 / %d묶음 · 마지막 시각 %s' % (len(auto), len(groups), last_ts or '-'))

    if fails:
        print('⚠️ 읽지 못한 파일 %d개:' % len(fails))
        for f in fails:
            print('  ', f)

    if do_mark and last_ts and not show_all:
        if mm:
            ledger = ledger[:mm.start(2)] + last_ts + ledger[mm.end(2):]
        else:
            ledger = ledger.rstrip('\n') + '\n\n자동 신호 확인 시각: `%s`\n' % last_ts
        tmp = LEDGER + '.tmp'
        with open(tmp, 'w', encoding='utf-8', newline='') as f:
            f.write(ledger)
        os.replace(tmp, LEDGER)
        print('📝 장부의 자동 신호 확인 시각 →', last_ts)
    return 0


if __name__ == '__main__':
    sys.exit(main())
