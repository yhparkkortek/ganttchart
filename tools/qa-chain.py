# -*- coding: utf-8 -*-
"""🔗 연결 질문 자동 점검 — 앞 답을 보고 다음 질문을 스스로 이어 가며 이상한 답을 모은다 (2026-12-15 사용자 요청)

    py -3 tools/qa-chain.py --work <작업폴더> --count 12 --every 120 "첫 질문" ["다른 줄기 첫 질문" ...]

생각은 tau-bench·promptfoo simulated-user(MIT) 에서 — "가상 사용자가 답을 보고 다음을 묻고, 판정은 따로".
다른 점: 다음 질문도 판정도 **AI 를 안 쓴다**(무료 한도를 사람 몫으로 남긴다). 앱 쪽 답이 AI 를 쓰면 세어 --max-ai 에서 멈춘다.

 · 다음 질문: 답에 나온 것(JIRA 번호·#G·자재코드·사람 이름·메일 목록·표)마다 물을 말이 데이터(NEXT)에 있다
 · 같은 질문은 다시 안 묻는다: <작업폴더>/asked.txt (한 줄 한 질문 — 사람이 더해도 된다)
 · 판정(CHECKS): 오류·빈 부정·영어 답·예시 이름·너무 긴 답·없는 JIRA 번호 → <작업폴더>/chain-flags.md
 · 질문은 조회뿐이다 — 쓰기 말(등록·보내·바꿔…)이 든 질문은 보내지 않는다. 디버깅 전용 탭(?qabot=1)만 답한다
 ⚠️ 작업폴더에는 사내 답이 쌓인다 — 저장소 밖을 줄 것
"""
import argparse, io, json, os, re, subprocess, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
NEXT = [   # (이름, 답에서 찾을 것, 물을 말들 — {0} 에 찾은 값)
    ('jira', r'\b([A-Z]{4,6}-\d{1,4})\b(?!\.\d)', ['{0} 댓글 마지막에 뭐라고 했어', '{0} 담당자 누구고 언제 만들어졌어', '{0} 원인이 뭐였어', '그 이슈 지금 상태', '{0} 비슷한 이슈 다른 프로젝트에도 있었어', '{0} 어떻게 해결했어']),
    ('row', r'(#G\d+)', ['{0} 자세히', '{0} 메일 누가 보낸 거야', '{0} 누가 처리해야 해', '그 업무 언제까지야', '{0} 관련 JIRA 이슈 있어', '{0} 다음에 뭐 해야 해']),
    ('mat', r'(?<![\d.,#:/])((?!50)(?!2[4-7](?:0\d|1[0-2])[0-3]\d)\d{6})(?![\d.,_])', ['{0} 어느 제품에 들어가', '{0} 재고랑 단가', '그 자재 어느 업체 거야', '{0} 제조사 뭐야', '{0} 대신 쓸 만한 자재 있어', '{0} 관련 메일 있어']),
    ('who', r'(?<![가-힣])((?!고객|담당|업무|프로|협력|품질|구매|영업|개발|각각|전체|제품|보증|시험)[가-힣]{3})\s*(?:님|책임|선임|매니저|담당)', ['{0} 이번 주에 뭐 하고 있어', '{0} 막힌 일 있어', '{0} 맡은 프로젝트 뭐야', '{0} 다음 주 일정', '{0} 열린 JIRA 이슈', '{0} 어느 팀이야']),
    ('mails', r'^\s*2\.\s+\*\*', ['두 번째 메일 보낸 사람', '거기서 가장 최근 거 내용', '첫 번째 메일 자세히']),
    ('table', r'^\|.*\|\s*$', ['그 중 첫 번째 자세히', '위 표에서 마지막 줄은 뭐야', '그거 왜 그런 거야', '그 중 제일 급한 거', '담당자별로 나눠 줘', '이거 한 줄로 요약']),
]
WRITE = re.compile(r'등록|보내|발송|바꿔|변경해|삭제|지워|올려|예약|신청|상신|기안|작성|써\s*줘|추가해|켜줘|꺼줘|닫아')
DUMMY = ['홍길동', '김철수', '이영희', '김민수', '김영희', '박영수']


def body_of(raw):
    """접수 줄·[답한 탭] 줄을 뺀 답만"""
    return '\n'.join(l for l in raw.splitlines() if not re.match(r'^(접수:|\[답한 탭)', l)).strip()


def jira_missing(keys):
    out = []
    for k in keys[:6]:
        try:
            with urllib.request.urlopen('http://127.0.0.1:5000/jira/issue/' + urllib.parse.quote(k), timeout=25) as r:
                d = json.load(r)
            if d.get('ok') is False and not re.search('로그인|잠', str(d.get('message') or '')):
                out.append(k)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                out.append(k)
        except Exception:
            pass                    # 백엔드가 없거나 느리면 판정하지 않는다
    return out


def check(q, a):
    f, flat = [], re.sub(r'[\s*_`.\-]', '', a.split('---')[0])
    if not a or '시간 초과' in a[:60]: f.append('답 없음/시간 초과')
    if 'API 키를 입력' in a: f.append('AI 키 안내가 뜸')
    if '⚠️ 오류' in a or 'AI 요약은 실패' in a: f.append('오류')
    if '이 답은 보여 주지 않았습니다' in a: f.append('지어낸 답 차단됨')
    if len(flat) < 60 and re.search(r'없습니다|확인못|없음$', flat): f.append('빈 부정 — 정말 없는지 볼 것')
    if len(re.findall(r'[가-힣]', a)) < len(re.findall(r'[A-Za-z]', a)) * 0.15: f.append('영어 답')
    f += ['예시 이름 ' + n for n in DUMMY if n in a and n not in q]
    if len(a) > 6000: f.append('너무 긴 답(%d자)' % len(a))
    if re.search(r'\[\[\s*(NO_)?TOOL', a): f.append('내부 표시가 샘')
    miss = jira_missing(sorted(set(re.findall(r'\b[A-Z]{4,6}-\d{1,4}\b(?!\.\d)', a)) - set(re.findall(r'\b[A-Z]{4,6}-\d{1,4}\b', q))))
    if miss: f.append('없는 JIRA 번호 ' + ','.join(miss))
    return f


def follow(a, asked, used):
    """덜 쓴 종류부터, 안 물은 말만. 앞 답을 가리키는 말('그 …')은 답이 바로 앞이라 글자가 같아도 앞 답이 다르면 새 질문"""
    head = a.split('🛠 조회한 것')[0]
    cands = []
    for kind, rx, says in NEXT:
        m = re.search(rx, head, re.M)
        if not m: continue
        if kind == 'mails' and '전자결재' in a: continue      # 결재 문서 내용을 물으면 앱이 그룹웨어 화면을 옮긴다 — 사람이 쓰는 화면이라 안 묻는다
        v = m.group(1) if m.groups() else ''
        for s in says:
            if '{0}' in s and sum(x.endswith(s.replace('{0}', '')) for x in asked) >= 3: continue   # 같은 꼴은 통틀어 3번까지
            q = s.format(v)
            key = q if '{0}' in s else q + ' ← ' + re.sub(r'\s+', ' ', head)[:60]
            if key in asked or WRITE.search(q): continue
            if '{0}' not in s and used.get(s, 0): continue      # 앞 답을 가리키는 말은 한 회차에 한 번만('그 업무 언제까지야' 를 연달아 물었다)
            if '{0}' in s and any(set(q.split()) <= set(x.split()) for x in asked if v in x): continue      # 말 하나만 더 붙은 같은 질문
            cands.append((used.get(kind, 0), used.get(s, 0), kind, s, q, key))
    return min(cands)[2:] if cands else None


def main():
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    ap = argparse.ArgumentParser()
    ap.add_argument('seeds', nargs='+'); ap.add_argument('--work', required=True)
    ap.add_argument('--count', type=int, default=12); ap.add_argument('--every', type=int, default=120)
    ap.add_argument('--depth', type=int, default=4, help='한 줄기에서 이어 묻는 수'); ap.add_argument('--max-ai', type=int, default=2)
    a = ap.parse_args()
    if os.path.abspath(a.work).startswith(os.path.dirname(HERE) + os.sep):
        print('작업폴더는 저장소 밖으로 주세요(사내 답이 쌓입니다)'); return 2
    ap_, fp, lp = (os.path.join(a.work, n) for n in ('asked.txt', 'chain-flags.md', 'chain-log.md'))
    asked = set(open(ap_, encoding='utf-8').read().splitlines()) if os.path.exists(ap_) else set()
    used, ai, n, bad, quota = {}, 0, 0, 0, 0
    for k, seed in enumerate(a.seeds):
        if k and n and n < a.count and ai < a.max_ai: time.sleep(a.every)
        cur = ('seed', seed, seed, seed)
        for _ in range(a.depth):
            if n >= a.count or ai >= a.max_ai or quota >= 2 or not cur: break
            kind, tpl, q, key = cur
            if WRITE.search(q) or key in asked: print('건너뜀(이미 물음/쓰기 말): ' + q); break
            t0 = time.time()
            r = subprocess.run([sys.executable, os.path.join(HERE, 'ask-app-ai.py'), '--timeout', '200', q], capture_output=True)
            ans = body_of(r.stdout.decode('utf-8', 'replace')); n += 1
            free = 'AI 호출 0회' in ans or 'AI를 부르지 않고' in ans; ai += 0 if free else 1
            asked.add(key); used[kind] = used.get(kind, 0) + 1; used[tpl] = used.get(tpl, 0) + 1
            open(ap_, 'a', encoding='utf-8').write(key + '\n')
            if '할당량' in ans or '쿨다운' in ans: quota += 1            # AI 한도가 바닥이면 같은 실패만 쌓인다 — 두 번이면 그만
            fl = check(q, ans); bad += bool(fl)
            open(lp, 'a', encoding='utf-8').write('\n## %s  %s%s\n%s\n' % (time.strftime('%m-%d %H:%M'), q, '' if free else '  (AI)', ans))
            if fl: open(fp, 'a', encoding='utf-8').write('- %s **%s** — %s\n' % (time.strftime('%m-%d %H:%M'), q, ' · '.join(fl)))
            print('%2d %s%s %s%s' % (n, '  ' if kind == 'seed' else '↳ ', q, '' if free else '(AI)', '   ⚠ ' + ' · '.join(fl) if fl else ''), flush=True)
            cur = follow(ans, asked, used)
            if cur and n < a.count and ai < a.max_ai: time.sleep(max(0, a.every - (time.time() - t0)))
    print('끝: 질문 %d · AI 쓴 답 %d · 볼 것 %d' % (n, ai, bad) + (' — AI 한도가 떨어져 멈춤' if quota >= 2 else ' — AI 상한에서 멈춤' if ai >= a.max_ai else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main())
