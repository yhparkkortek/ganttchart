# -*- coding: utf-8 -*-
"""질문은 다른데 답이 (거의) 같은 경우를 찾는다 — AI 문답 점검용(2026-12-09).

왜: 문답 하나하나만 보면 맞아 보여도, "담당자별로·몇 개·우선순위 3개·전체 프로젝트" 같은
    다른 질문에 똑같은 표가 나가는 일이 있었다(질문의 앞부분만 보고 결정론 블록이 가로챔).
    답끼리 견줘 봐야 보인다.

입력: tools/ask-app-ai.py 결과를 모은 텍스트 파일들(`===== Q<n>: <질문>` 다음 줄부터 답).
쓰기: python -X utf8 tools/qa-same-answers.py 결과폴더_또는_파일들 [--min 0.85]
      접수 줄·[답한 탭 …] 꼬리는 빼고 비교한다. 오류 문구(시간 초과·키 없음)는 '같은 오류' 로 따로 묶는다.
"""
import difflib, glob, os, re, sys

def load(paths):
    files = []
    for p in paths:
        files += sorted(glob.glob(os.path.join(p, '*.txt')), key=os.path.getmtime) if os.path.isdir(p) else [p]
    items = []
    for f in files:
        t = open(f, encoding='utf-8', errors='replace').read()
        for blk in re.split(r'^===== Q\d+: ', t, flags=re.M)[1:]:
            q, _, a = blk.partition('\n')
            a = re.sub(r'^접수:.*$', '', a, flags=re.M)
            a = re.sub(r'\[답한 탭[^\]]*\]', '', a).strip()
            if len(a) >= 40:
                items.append((os.path.basename(f), q.strip(), a))
    return items

ERR = re.compile(r'^(시간 초과|ℹ️ 앱 알림: 먼저|⚠️ 저장 안 한 변경)')

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    mn = float(sys.argv[sys.argv.index('--min') + 1]) if '--min' in sys.argv else 0.85
    if '--min' in sys.argv: args.remove(sys.argv[sys.argv.index('--min') + 1])
    items = load(args or ['.'])
    print(len(items), '개 답')
    errs = [x for x in items if ERR.match(x[2])]
    if errs:
        print('\n[오류 답 — 질문 탓이 아니라 앱 상태]', len(errs), '건')
        for f, q, a in errs: print('  ', f, '|', q[:40], '→', a[:50])
    body = [x for x in items if not ERR.match(x[2])]
    hits = 0
    for i, (f, q, a) in enumerate(body):
        for f2, q2, a2 in body[:i]:
            if q2 == q: continue
            sm = difflib.SequenceMatcher(None, a[:1500], a2[:1500])
            if sm.quick_ratio() > mn and sm.ratio() > mn:
                hits += 1
                print(f'\n{sm.ratio():.2f}  「{q2}」({f2})\n      「{q}」({f})\n      답 첫 줄: {a.splitlines()[0][:90]}')
    print('\n같은 답 쌍:', hits)

if __name__ == '__main__':
    main()
