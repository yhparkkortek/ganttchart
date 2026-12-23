# -*- coding: utf-8 -*-
"""🏠 NAS 에 못 닿을 때 이 PC 의 사본(예: E:\\KORTEK_PM)으로 대신 읽고 쓴다 (2026-12-23 사용자 요청 — 연휴 자택근무).

켜는 법: 백엔드 폴더에 `nas_offline.json`(.gitignore) — {"mirror": "E:\\\\KORTEK_PM"}
  - 그 파일이 없으면 이 모듈은 **아무것도 안 한다**(팀원 PC 는 예전 그대로).
  - {"force": true} 를 더하면 NAS 에 닿아도 사본을 쓴다(회사에서 시험할 때). 파일은 매번 다시 읽어 재시작이 필요 없다.

지키는 것:
  ① 사본에 쓴 것은 **NAS 로 자동으로 올리지 않는다.** 바뀐 파일은 `<사본>_변경분/<시각>/…` 에 한 벌 더 남기고
     `<사본>_변경분/changes.jsonl` 에 적는다 — 복귀 뒤 무엇을 올릴지는 사람이 정한다.
  ② 화면이 열린 곳(NAS/사본)과 지금 쓰는 곳이 다르면 쓰기를 거절한다(`check_page`) —
     집에서 연 화면이 회사 복귀 뒤 옛 내용으로 NAS 를 덮어쓰는 것을 막는다.
  ③ **브라우저 요청에만** 듣는다. 배경 스레드(알람·브리핑·텔레그램)는 예전처럼 NAS 실패로 건너뛴다 —
     옛 사본으로 팀원에게 알림을 보내지 않게.
"""
import json
import os
import shutil
import socket
import threading
import time

import nas_dsm as _nd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(BASE_DIR, 'nas_offline.json')
# 판정 수치: 연결 시도 제한(초) · 결과를 믿는 시간(초) · 쓰던 중 이만큼 계속 안 닿아야 사본으로 넘어감(초)
POLICY = {'connectSec': 1.5, 'cacheSec': 10, 'downSec': 45}
DOC_FOLDER = '개발자료실'

_S = {'mode': None, 'at': 0.0, 'downSince': 0.0}
_L = threading.Lock()


def config():
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8-sig') as f:
            c = json.load(f) or {}
        m = str(c.get('mirror') or '').strip()
        if m and os.path.isdir(m):
            return {'mirror': os.path.abspath(m), 'force': bool(c.get('force'))}
    except Exception:
        pass
    return None


def _reachable():
    c = _nd.load_config() or {}
    if not c.get('host'):
        return False
    try:
        socket.create_connection((c['host'], int(c.get('port') or 5001)), timeout=POLICY['connectSec']).close()
        return True
    except OSError:
        return False


def is_local():
    """지금 사본을 쓰는가. 처음엔 바로 판정하고, NAS 를 쓰던 중이면 `downSec` 동안 계속 안 닿을 때만 넘어간다."""
    c = config()
    if not c:
        return False
    if c['force']:
        return True
    with _L:
        now = time.time()
        if _S['mode'] and now - _S['at'] < POLICY['cacheSec']:
            return _S['mode'] == 'local'
        ok = _reachable()
        if ok:
            _S.update(mode='nas', downSince=0.0)
        elif _S['mode'] == 'nas':
            _S['downSince'] = _S['downSince'] or now
            if now - _S['downSince'] >= POLICY['downSec']:
                _S['mode'] = 'local'
        else:
            _S['mode'] = 'local'
        _S['at'] = time.time()
        return _S['mode'] == 'local'


def check_page(src):
    """화면이 연 곳(src: 'nas'|'local'|'')과 지금 쓰는 곳이 다르면 거절 이유, 맞으면 None."""
    if not config():
        return None
    cur = 'local' if is_local() else 'nas'
    if src not in ('nas', 'local'):          # 표시가 없는 화면(옛 코드) — NAS 에서 연 것으로 본다. NAS 를 쓰는 중이면 예전처럼 통과
        src = 'nas'
    if src == cur:
        return None
    return ('NAS 연결 상태가 바뀌었습니다(이 화면은 %s 에서 열렸고 지금은 %s) — 섞이지 않게 저장을 멈췄습니다. 새로고침해 주세요.'
            % (('이 PC 사본', 'NAS') if src == 'local' else ('NAS', '이 PC 사본')))


def doc_root():
    c = config()
    return os.path.join(c['mirror'], DOC_FOLDER) if c else ''


class LocalNas(object):
    """`nas_dsm` 과 같은 이름·같은 반환 모양. 여기 없는 것(경로 계산·설정 읽기)은 nas_dsm 것을 그대로 쓴다."""

    def __getattr__(self, k):
        if k in ('save_config', 'clear_config', 'set_roots', 'list_shares', 'writable_candidates', 'find_app_folder', 'logout', '_call', '_upload'):
            def no(*a, **kw):
                raise RuntimeError('NAS 에 닿지 않아 이 PC 사본을 쓰는 중이라 할 수 없습니다.')
            return no
        return getattr(_nd, k)

    # ── 경로 ──
    def _fp(self, path):
        root, team = _nd.roots()
        p = str(path or '').replace(chr(92), '/').rstrip('/')
        base = config()['mirror']
        for r in (root, team):
            if p == r or p.startswith(r + '/'):
                rel = _nd._norm_rel(p[len(r):])       # '..' 은 여기서 거부된다
                if ':' in rel:
                    raise ValueError('경로에 쓸 수 없는 글자입니다: %s' % rel)
                return os.path.join(base, *rel.split('/')) if rel else base
        raise RuntimeError('사본에는 앱 폴더만 있습니다: %s' % path)

    def unc_of(self, path):
        return self._fp(path)

    # ── 상태 ──
    def status(self):
        c = _nd.load_config() or {}
        return {'ok': True, 'configured': True, 'offline': True, 'user': c.get('user') or '', 'host': c.get('host') or '',
                'port': c.get('port'), 'https': c.get('https'), 'budget': _nd.login_budget(), 'mirrorAt': mirror_at(),
                'message': 'NAS 에 닿지 않아 이 PC 의 사본을 씁니다.'}

    def login_once(self, otp=None):
        return {'ok': True, 'result': 'already', 'offline': True, 'user': (_nd.load_config() or {}).get('user') or '',
                'message': '이 PC 사본을 쓰는 중입니다.'}

    def login_with(self, user, password, otp=None, save=False):
        me = str((_nd.load_config() or {}).get('user') or '')
        if str(user).strip().lower() != me.lower():
            return {'ok': False, 'result': 'offline', 'message': 'NAS 에 닿지 않아 다른 계정으로 바꿀 수 없습니다(이 PC 에 저장된 계정만).'}
        return self.login_once()

    # ── 읽기 ──
    def _item(self, path, fp):
        st = os.stat(fp)
        d = os.path.isdir(fp)
        return {'name': os.path.basename(fp), 'path': path, 'isdir': d, 'size': None if d else st.st_size,
                'mtime': int(st.st_mtime), 'perm': None}

    def list_folder(self, path, limit=1000, max_items=20000):
        fp = self._fp(path)
        if not os.path.isdir(fp):
            raise RuntimeError('그 경로에 폴더가 없습니다: %s' % path)
        p = str(path).rstrip('/')
        out = [self._item(p + '/' + n, os.path.join(fp, n)) for n in sorted(os.listdir(fp)) if not n.endswith('.kpmtmp')]
        return {'path': path, 'count': len(out), 'items': out, 'total': len(out)}

    def path_info(self, paths):
        out = []
        for p in ([paths] if isinstance(paths, str) else paths):
            fp = self._fp(p)
            if os.path.exists(fp):
                out.append(self._item(p, fp))
        return out

    def exists(self, path):
        return os.path.exists(self._fp(path))

    def download(self, path, timeout=120):
        fp = self._fp(path)
        if not os.path.isfile(fp):
            raise RuntimeError('그 경로에 파일이 없습니다: %s' % path)
        with open(fp, 'rb') as f:
            return f.read()

    # ── 쓰기 ──
    def ensure_folder(self, path, cache=True):
        os.makedirs(self._fp(path), exist_ok=True)
        return str(path).rstrip('/')

    def put(self, path, data, atomic=True):
        if isinstance(data, str):
            data = data.encode('utf-8')
        fp = self._fp(path)
        os.makedirs(os.path.dirname(fp), exist_ok=True)
        tmp = '%s.%d.%d.kpmtmp' % (fp, os.getpid(), threading.get_ident())
        with open(tmp, 'wb') as f:
            f.write(data)
        os.replace(tmp, fp)
        self._note('put', fp)
        return {'ok': True, 'path': path, 'bytes': len(data), 'atomic': True, 'offline': True}

    def remove(self, path, verify=True):
        fp = self._fp(path)
        if fp == config()['mirror']:
            raise RuntimeError('사본 전체는 지울 수 없습니다.')
        self._note('delete', fp)
        if os.path.isdir(fp):
            shutil.rmtree(fp)
        elif os.path.exists(fp):
            os.remove(fp)
        return {'ok': True, 'path': path, 'verified': True, 'offline': True}

    def rename(self, path, new_name):
        new_name = str(new_name).strip()
        if not new_name or '/' in new_name or chr(92) in new_name or new_name in ('.', '..') or ':' in new_name:
            raise ValueError('새 이름에 경로 구분자를 넣을 수 없습니다: %s' % new_name)
        fp = self._fp(path)
        dest = os.path.join(os.path.dirname(fp), new_name)
        if os.path.exists(dest) and os.path.normcase(dest) != os.path.normcase(fp):
            raise RuntimeError('같은 이름이 이미 있습니다: %s' % new_name)
        os.rename(fp, dest)
        self._note('rename', dest, was=fp)
        return str(path).rstrip('/').rsplit('/', 1)[0] + '/' + new_name

    def cleanup_tmpdirs(self, folder, stale_sec=600):
        return {'removed': [], 'kept': []}

    def _note(self, op, fp, was=None):
        """바뀐 것을 사본 옆에 한 벌 더 — 복귀 뒤 사람이 고를 수 있게. 실패해도 저장은 막지 않는다."""
        try:
            m = config()['mirror']
            side = m + '_변경분'
            rel = os.path.relpath(fp, m)
            os.makedirs(side, exist_ok=True)
            row = {'at': time.strftime('%Y-%m-%d %H:%M:%S'), 'op': op, 'rel': rel.replace(chr(92), '/')}
            if was:
                row['was'] = os.path.relpath(was, m).replace(chr(92), '/')
            if os.path.isfile(fp):
                d = os.path.join(side, time.strftime('%Y%m%d'), rel)
                os.makedirs(os.path.dirname(d), exist_ok=True)
                shutil.copy2(fp, d)                 # 하루에 파일당 마지막 것 하나(자동 저장마다 쌓지 않게)
            with open(os.path.join(side, 'changes.jsonl'), 'a', encoding='utf-8') as f:
                f.write(json.dumps(row, ensure_ascii=False) + '\n')
        except Exception as e:
            print('[NAS 사본] 변경 기록 실패: %s' % e)


def mirror_at():
    """사본을 마지막으로 받은 때(tools/nas-mirror.ps1 이 적는다)."""
    try:
        with open(os.path.join(config()['mirror'] + '_변경분', 'mirror_at.txt'), 'r', encoding='utf-8-sig') as f:
            return f.read().strip()
    except Exception:
        return ''


LOCAL = LocalNas()
