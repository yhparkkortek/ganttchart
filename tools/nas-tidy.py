# -*- coding: utf-8 -*-
"""🧹 NAS 앱 폴더 정리 — 점검(기본) / 적용(--apply).  2026-12-11

돌리는 법(백엔드가 떠 있고 NAS 에 로그인돼 있어야 한다 — 백엔드 라우트만 쓴다, 따로 로그인 안 함):
    py -3 -I -X utf8 tools/nas-tidy.py            # 무엇을 할지만 보여준다
    py -3 -I -X utf8 tools/nas-tidy.py --apply    # 실제로 한다

하는 일 — 전부 "잃는 것이 없는" 것만:
  ① 자료실(개발자료실)의 **지금 없는 프로젝트 이름**의 폴더 중 **파일이 하나도 없는**(하위 전부 빈) 것 삭제
     — 하네스가 남긴 TESTPROJ·TP32·ACME 같은 뼈대, 이름이 바뀐 프로젝트의 빈 옛 폴더, 글자가 깨진 폴더.
     파일이 하나라도 있으면 **안 건드리고** 목록으로만 알린다(사람이 합칠 일).
  ② App_Config 에 손으로 남긴 색인·지도 백업(project_index.before-*·*.bak-*·zz_backup_*)을
     `App_Config/_bak/` 로 옮긴다(지우지 않는다). 쓴 크기를 확인한 뒤에만 원래 것을 지운다.
  ③ Backups 바로 아래 떨어진 프로젝트 백업(팀 폴더 밖)을 `Backups/<팀>/` 으로 옮긴다(팀은 색인에서).

⚠️ 사내 경로는 적지 않는다 — 전부 앱 루트 기준 상대경로(rel)다.
⚠️ 프로젝트 파일·설정 파일은 이 스크립트가 절대 건드리지 않는다.
"""
import base64, json, re, sys, urllib.parse, urllib.request

B = 'http://127.0.0.1:5000'
APPLY = '--apply' in sys.argv
DOCROOT = '개발자료실'
# 프로젝트 이름 단위로 하위 폴더를 쓰는 자료실 폴더(js/48·js/53·js/67 이 쓰는 이름 그대로)
PROJECT_BASES = ['DOCUMENT', 'CUSTOMER', 'SUMMARY', 'MC', 'ALARM&NOTICE', 'CALENDER', 'GANTT', 'REPORT', 'ADDRESS']
KEEP_ALWAYS = {'ETC'}           # 프로젝트를 안 연 상태의 기본 자리(js/67) — 폴더 자체는 둔다
CONFIG_BAK_RE = re.compile(r'^(project_index\.(before-|bak-|json\.bak-)|nas_id_map\.json\.bak-|zz_backup_|MailRouting_Shared\.before-)')
_BAD = '/:*?"<>|\\'


def get(path):
    with urllib.request.urlopen(B + path, timeout=300) as r:
        return json.load(r)


def post(path, body):
    req = urllib.request.Request(B + path, data=json.dumps(body).encode('utf-8'),
                                 headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode('utf-8', 'replace') or '{}')


def ls(rel):
    d = get('/nas/app/list?rel=' + urllib.parse.quote(rel))
    if not d.get('ok'):
        raise RuntimeError('%s — %s' % (rel, d.get('message')))
    return d.get('items') or d.get('files') or []


def count_files(rel, depth=0):
    """하위 전부의 파일 수(임시 폴더 .ganttput-* 는 파일이 있어도 쓰는 중일 수 있으니 '있음'으로 센다)."""
    n = 0
    for it in ls(rel):
        if it['isdir']:
            if depth > 8:
                return 10 ** 6            # 너무 깊으면 '있음'으로 — 판단 못 하면 안 지운다
            n += count_files(rel + '/' + it['name'], depth + 1)
        else:
            n += 1
    return n


def safe_seg(raw):
    return re.sub(' +', ' ', ''.join(' ' if c in _BAD else c for c in str(raw or ''))).strip()


def project_names():
    names = set()
    for it in ls(''):
        if not it['isdir'] or it['name'] in ('App_Config', 'Backups', 'MailBodies', 'Trash', 'TaskInbox_Backups',
                                             'Reference', 'address', 'Python_files', DOCROOT) or it['name'].startswith('.'):
            continue
        for f in ls(it['name']):
            if not f['isdir'] and f['name'].lower().endswith('.json'):
                names.add(safe_seg(f['name'][:-5]))
    return names


def main():
    projects = project_names()
    print('지금 있는 프로젝트 %d개' % len(projects))
    plan_del, keep_busy = [], []
    for base in PROJECT_BASES:
        rel = DOCROOT + '/' + base
        try:
            subs = [x for x in ls(rel) if x['isdir'] and not x['name'].startswith(('.', '_'))]
        except Exception as e:
            print('  (건너뜀) %s — %s' % (rel, e)); continue
        for sd in subs:
            nm = sd['name']
            if nm in projects or nm in KEEP_ALWAYS:
                continue
            n = count_files(rel + '/' + nm)
            (plan_del if n == 0 else keep_busy).append((rel + '/' + nm, n))
    # DOCUMENT/ETC 안 시험용 빈 폴더
    try:
        for x in ls(DOCROOT + '/DOCUMENT/ETC'):
            if x['isdir'] and x['name'].startswith('zz_') and count_files(DOCROOT + '/DOCUMENT/ETC/' + x['name']) == 0:
                plan_del.append((DOCROOT + '/DOCUMENT/ETC/' + x['name'], 0))
    except Exception:
        pass

    print('\n① 지울 빈 폴더(없는 프로젝트 이름 · 파일 0개) %d개' % len(plan_del))
    for r, _ in plan_del:
        print('   - ' + r)
    print('   ↳ 파일이 있어 남긴 것(사람이 볼 일) %d개' % len(keep_busy))
    for r, n in keep_busy:
        print('   · %s  (파일 %d)' % (r, n))

    cfg_bak = [x for x in ls('App_Config') if not x['isdir'] and CONFIG_BAK_RE.match(x['name'])]
    print('\n② App_Config 손 백업 → App_Config/_bak/ : %d개' % len(cfg_bak))

    idx = json.loads(base64.b64decode(get_b64('App_Config/project_index.json')).decode('utf-8'))
    team_of = {}
    for p in idx.get('projects', []):
        fn = str(p.get('file_name') or '')
        if fn and p.get('team'):
            team_of[fn[:-5] if fn.endswith('.json') else fn] = p['team']
    stray = []
    for x in ls('Backups'):
        m = re.match(r'^백업_(.+)_\d{8}_\d{4}\.json$', x['name']) if not x['isdir'] else None
        if m and team_of.get(m.group(1)):
            stray.append((x['name'], team_of[m.group(1)]))
    print('\n③ Backups 바로 아래 떨어진 백업 → 팀 폴더 : %d개' % len(stray))
    for n, t in stray:
        print('   - %s → Backups/%s/' % (n, t))

    if not APPLY:
        print('\n(점검만 했습니다 — 적용하려면 --apply)')
        return
    errs = []
    for r, _ in plan_del:
        if count_files(r) != 0:                  # 지우기 직전에 한 번 더 — 그 사이 누가 올렸을 수 있다
            print('   ! 건너뜀(그 사이 파일 생김) ' + r); continue
        res = post('/nas/app/delete', {'rel': r})
        if not res.get('ok', True) or res.get('message'):
            errs.append('삭제 %s — %s' % (r, res.get('message')))
    for x in cfg_bak:
        move(('App_Config/' + x['name']), 'App_Config/_bak/' + x['name'], x.get('size'), errs)
    for n, t in stray:
        move('Backups/' + n, 'Backups/%s/%s' % (t, n), None, errs)
    print('\n적용 끝 — 실패 %d건' % len(errs))
    for e in errs:
        print('   ! ' + e)


def get_b64(rel):
    with urllib.request.urlopen(B + '/nas/app/get?rel=' + urllib.parse.quote(rel), timeout=300) as r:
        return base64.b64encode(r.read())


def move(src, dst, size, errs):
    raw = base64.b64decode(get_b64(src))
    if size is not None and len(raw) != size:
        errs.append('옮기기 %s — 받은 크기가 다름(%s≠%s), 안 옮김' % (src, len(raw), size)); return
    res = post('/nas/app/put', {'rel': dst, 'b64': base64.b64encode(raw).decode('ascii')})
    if not res.get('ok'):
        errs.append('옮기기 %s — 쓰기 실패 %s' % (src, res.get('message'))); return
    if int(res.get('bytes') or -1) != len(raw):
        errs.append('옮기기 %s — 쓴 크기 확인 실패, 원본 남김' % src); return
    d = post('/nas/app/delete', {'rel': src})
    if d.get('message') and not d.get('ok', True):
        errs.append('옮긴 뒤 원본 삭제 실패 %s — %s' % (src, d.get('message')))


if __name__ == '__main__':
    main()
