# -*- coding: utf-8 -*-
"""🔌 /doc/pads-asc (PADS 원본 .pcb → ASCII) 검증 — 2026-12-15

가짜는 경계 둘: `_docstore_dir`(NAS 대신 임시 폴더) · PADS 를 부르는 subprocess.run(인자를 주면 진짜로).
쓰는 법: python -I -X utf8 tests/test_pads_asc_route.py [진짜.pcb]   — 진짜는 이 PC 의 PADS Layout 을 띄운다(약 30초)
"""
import json, os, shutil, subprocess, sys, tempfile, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import kortek_backend as kb  # noqa: E402

tmp = tempfile.mkdtemp(); kb._docstore_dir = lambda folder, *a, **k: (tmp, None)
kb._PADS_ASC_DIR = os.path.join(tmp, '_cache')
cli, ok, bad = kb.app.test_client(), 0, 0


def t(name, cond, extra=''):
    global ok, bad
    ok, bad = ok + bool(cond), bad + (not cond)
    print(('PASS ' if cond else 'FAIL ') + name, extra)


def put(name, data):
    with open(os.path.join(tmp, name), 'wb') as f:
        f.write(data)


def get(name):
    return cli.get('/doc/pads-asc', query_string={'folder': 'X', 'name': name})


real_run, calls = subprocess.run, []


class R:
    stderr = b''
    returncode = 0

    def __init__(self, rows):
        self.stdout = '\n'.join(json.dumps(r) for r in rows).encode()


def fake(rows, text=None):
    def run(cmd, **k):
        calls.append(cmd)
        if text is not None:
            with open(cmd[-1], 'wb') as f:
                f.write(text)
        return R(rows)
    kb.subprocess.run = run


put('a.pcb', b'\x00\xff\x19\x20' + b'x' * 50)
t('.pcb 아님 → 400', get('a.txt').status_code == 400)
t('없는 파일 → 404', get('none.pcb').status_code == 404)
fake([{'ok': False, 'code': 'busy', 'error': 'PADS Layout 이 열려 있습니다'}])
r = get('a.pcb'); t('사람이 PADS 사용 중 → 409', r.status_code == 409 and '열려' in r.get_json()['error'])
fake([{'ok': False, 'code': 'no_pads', 'error': 'x'}])
r = get('a.pcb'); t('PADS 없는 PC → 501 + 다른 길 안내', r.status_code == 501 and '.asc' in r.get_json()['error'])
fake([{'ok': False, 'code': 'license', 'error': 'PADS 는 설치돼 있지만 라이선스를 받지 못해'}])
r = get('a.pcb'); t('라이선스를 못 받음 → 없다고 하지 않고 그 이유를 그대로', r.status_code == 500 and '라이선스' in r.get_json()['error'] and 'Layout 이 없' not in r.get_json()['error'])
import importlib.util as _iu
_sp = _iu.spec_from_file_location('p2a', os.path.join(ROOT, 'pads_to_asc.py')); p2a = _iu.module_from_spec(_sp); _sp.loader.exec_module(p2a)
t('라이선스 안내 창 판정', p2a.is_license_note('Licensing Note!', ['No license was found for feature x']) and not p2a.is_license_note('PADS Layout', ['Opening file', 'OK']))
fake([{'ok': True}, {'ok': False, 'code': 'error'}], '!PADS-X!\n한글\n*END*'.encode('cp949'))
r = get('a.pcb'); t('성공(뒤에 오류 줄이 더 찍혀도) · 한글', r.status_code == 200 and '한글' in r.get_data(as_text=True))
t('원본이 아니라 임시 사본을 넘긴다', tmp not in calls[-1][-2].replace(kb._PADS_ASC_DIR, '') and calls[-1][-2].endswith('board.pcb'))
n = len(calls); get('a.pcb'); t('같은 파일은 다시 변환 안 함', len(calls) == n)
put('a2.pcb', b'\x00\xff\x19\x20' + b'x' * 50); get('a2.pcb'); t('이름이 달라도 내용이 같으면 다시 변환 안 함', len(calls) == n)
put('s1.pcb', b'\x00\xff\x20\x20' + b'y' * 50); put('s2.pcb', b'\x00\xff\x20\x20' + b'y' * 50); put('s3.pcb', b'\x00\xff\x20\x20' + b'z' * 50)
put('s1.pcb.padsview.txt', b'KORTEK_PADSVIEW v2 size=54\n!PADS-SIB!\n*POUR*\n*END*')
r = get('s2.pcb'); t('같은 폴더에 같은 내용의 변환본이 있으면 PADS 없이 그걸 쓴다', r.status_code == 200 and r.get_data(as_text=True).startswith('!PADS-SIB') and len(calls) == n)
get('s3.pcb'); t('크기만 같고 내용이 다르면 안 쓴다(변환기를 부른다)', len(calls) == n + 1); n = len(calls)
put('b.pcb', b'!PADS-POWERPCB-V9.5-MILS!\n*END*'); r = get('b.pcb')
t('확장자만 .pcb 인 ASCII 는 그대로', r.status_code == 200 and len(calls) == n)
kb.subprocess.run = real_run
if len(sys.argv) > 1:
    shutil.copyfile(sys.argv[1], os.path.join(tmp, 'real.pcb')); s = time.time(); r = get('real.pcb'); x = r.get_data(as_text=True)
    t('진짜 PADS 변환', r.status_code == 200 and x.startswith('!PADS-') and '*PART*' in x, '%d자 %.0f초 %s' % (len(x), time.time() - s, '' if r.status_code == 200 else x[:200]))
shutil.rmtree(tmp, ignore_errors=True)
print('%d/%d' % (ok, ok + bad), flush=True); os._exit(bad > 0)
