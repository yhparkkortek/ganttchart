# -*- coding: utf-8 -*-
"""PADS Layout 이진 .pcb → PADS ASCII(.asc) — 이 PC 에 설치된 PADS Layout(COM)으로 내보낸다 (2026-12-15).

브라우저는 이진 .pcb 를 못 읽어 도면뷰어가 연결 프로그램으로만 열 수 있었다. 백엔드 `/doc/pads-asc` 가 32비트 파이썬으로
**별도 프로세스**로 부른다(pywin32 는 32비트 쪽에만 있다). 원본은 건드리지 않는다 — 부르는 쪽이 임시 사본을 넘긴다.

⚠️ PADS Layout 은 한 번에 하나만 뜬다. 사람이 이미 쓰고 있으면 그 창의 도면을 바꿔 버리므로 **아예 시작하지 않는다**(busy).
⚠️ 끝나거나 막히면 우리가 띄운 프로세스만 끈다(시작 전 목록과 비교).

사용: py -3-32 -I pads_to_asc.py <입력.pcb> <출력.asc>   ·  마지막 줄에 JSON 한 줄
"""
import json, os, subprocess, sys, threading, time

TIMEOUT = 150
# 그림에 쓰는 구역만: PCB 1 · TEXT 4 · LINES 8 · VIAS 32 · DECALS 64 · PARTTYPES 128 · PARTS 256 · CONNECTIONS 1024 · ROUTES 2048 · POUR 65536
# (전 구역(-1)이면 규칙·기타 구역을 쓰다 멈추는 일이 잦았다 — 실측 4번 중 2번)
SECTIONS = 1 | 4 | 8 | 32 | 64 | 128 | 256 | 1024 | 2048 | 65536


def pids():
    out = subprocess.run(['tasklist', '/FI', 'IMAGENAME eq powerpcb.exe', '/FO', 'CSV', '/NH'],
                         capture_output=True, creationflags=0x08000000).stdout.decode('mbcs', 'replace')
    return {int(l.split('","')[1]) for l in out.splitlines() if l.lower().startswith('"powerpcb.exe"')}


# 라이선스를 못 받으면 PADS 는 숨은 채로 안내 창(Licensing Note!)에서 멈춘다 — 전엔 2분 뒤 '시작 실패' 가 나고 화면은
# 'PADS 가 없다' 고 잘못 말했다(2026-12-16 실측: 설치는 돼 있고 라이선스 개수가 모두 사용 중이었다).
LICENSE_WORDS = ('licens', 'no license', '라이선스')
LICENSE_HOLD_SEC = 4            # 잠깐 떴다 사라지는 창은 안 센다


def is_license_note(title, texts):
    t = ' '.join([title or ''] + list(texts or [])).lower()
    return any(w in t for w in LICENSE_WORDS)


def license_dialog(ours):
    """우리가 띄운 PADS 에 라이선스 안내 창이 떠 있으면 True (읽기만 한다)."""
    import ctypes
    from ctypes import wintypes as w
    u = ctypes.windll.user32
    proc = ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    u.EnumWindows.argtypes = [proc, w.LPARAM]
    u.EnumChildWindows.argtypes = [w.HWND, proc, w.LPARAM]
    u.GetWindowTextW.argtypes = [w.HWND, w.LPWSTR, ctypes.c_int]
    u.GetClassNameW.argtypes = [w.HWND, w.LPWSTR, ctypes.c_int]
    u.GetWindowThreadProcessId.argtypes = [w.HWND, ctypes.POINTER(w.DWORD)]

    def read(fn, h):
        buf = ctypes.create_unicode_buffer(600)
        fn(h, buf, 600)
        return buf.value
    hit = []

    def top(h, _):
        pid = w.DWORD()
        u.GetWindowThreadProcessId(h, ctypes.byref(pid))
        if pid.value in ours and read(u.GetClassNameW, h) == '#32770':
            kids = []

            def kid(k, _2):
                kids.append(read(u.GetWindowTextW, k))
                return True
            u.EnumChildWindows(h, proc(kid), 0)
            if is_license_note(read(u.GetWindowTextW, h), kids):
                hit.append(h)
        return True
    u.EnumWindows(proc(top), 0)
    return bool(hit)


def installed():
    """PADS Layout 이 이 PC 에 등록돼 있나 — '없다' 와 '못 켰다' 를 가른다."""
    import winreg
    try:
        winreg.CloseKey(winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, 'PowerPCB.Application\\CLSID'))
        return True
    except OSError:
        return False


def done(**kw):
    print(json.dumps(kw, ensure_ascii=True), flush=True)


def main():
    src, dst = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
    before = pids()
    if before:
        done(ok=False, code='busy', error='PADS Layout 이 열려 있습니다 — 닫은 뒤 다시 시도하세요.')
        return 2

    def kill_ours():
        for p in pids() - before:
            subprocess.run(['taskkill', '/F', '/PID', str(p)], capture_output=True, creationflags=0x08000000)

    def finished():
        # 내보낸 파일의 맨 끝 줄은 *END* — 그 뒤에 뜨는 안내 창 때문에 호출이 안 돌아오는 일이 있어(실측 VX.1.2) 파일로 끝을 안다
        try:
            if os.path.getsize(dst) < 50:
                return False
            with open(dst, 'rb') as f:
                f.seek(-min(400, os.path.getsize(dst)), 2)
                return b'*END*' in f.read()
        except OSError:
            return False

    def watchdog():
        held = 0
        for i in range(TIMEOUT * 2):
            time.sleep(0.5)
            if i % 4 == 3:
                try:
                    held = held + 2 if license_dialog(pids() - before) else 0
                except Exception:
                    held = 0
                if held >= LICENSE_HOLD_SEC:
                    kill_ours()
                    done(ok=False, code='license', error='PADS 는 설치돼 있지만 라이선스를 받지 못해 변환하지 못했습니다 — 다른 PC 에 PADS Layout 이 켜져 있어 개수가 모두 사용 중이거나, 라이선스 서버에 연결되지 않은 것입니다. 안 쓰는 PC 의 PADS 를 닫은 뒤 다시 열어 주세요(안 되면 전산 담당자에게 확인).')
                    os._exit(8)
            if finished():
                time.sleep(1)
                kill_ours()
                done(ok=True, size=os.path.getsize(dst), sec=round(time.time() - t0, 1))
                os._exit(0)
        kill_ours()
        done(ok=False, code='timeout', error='PADS 변환이 %d초 안에 끝나지 않았습니다(라이선스 창이나 경고 창이 떴을 수 있습니다).' % TIMEOUT)
        os._exit(3)

    if not installed():
        done(ok=False, code='no_pads', error='이 PC 에 PADS Layout 이 없습니다.')
        return 4

    t0 = time.time()
    threading.Thread(target=watchdog, daemon=True).start()
    try:
        import pythoncom
        import win32com.client
    except ImportError:
        done(ok=False, code='no_pywin32', error='32비트 파이썬에 pywin32 가 없습니다 — kortek_backend.bat 을 한 번 다시 실행하세요.')
        return 7
    pythoncom.CoInitialize()
    app = doc = None
    try:
        try:
            app = win32com.client.Dispatch('PowerPCB.Application')
        except Exception as e:
            done(ok=False, code='start', error='PADS 는 설치돼 있지만 켜지지 않았습니다 — 잠시 뒤 다시 열거나, PADS Layout 을 직접 켜서 어떤 안내가 뜨는지 봐 주세요: %s' % e)
            return 4
        ver = ''
        try:
            ver = str(app.Version)
            app.Visible = False
        except Exception:
            pass
        app.OpenDocument(src)
        doc = app.ActiveDocument
        doc.ExportASCII(dst, SECTIONS, 0, 0)      # 지금 버전 · 속성 펼치지 않음
        # 호출이 돌아와도 마지막 조각은 PADS 를 닫아야 파일에 적히는 일이 있다(실측) → 먼저 닫고 확인
        try:
            doc.Saved = True
            app.Quit()
        except Exception:
            pass
        doc = app = None
        for _ in range(40):
            if finished():
                break
            time.sleep(0.5)
        if finished():
            time.sleep(3)                   # 감시 쪽이 성공을 알리고 끝낸다
            return 0
        done(ok=False, code='export', error='PADS 가 ASCII 를 다 만들지 못했습니다.', version=ver)
        return 5
    except Exception as e:
        done(ok=False, code='error', error='PADS 변환 오류: %s' % e)
        return 6
    finally:
        try:
            if doc is not None:
                doc.Saved = True            # '저장할까요?' 창이 안 뜨게
        except Exception:
            pass
        try:
            if app is not None:
                app.Quit()
        except Exception:
            pass
        doc = app = None
        for _ in range(20):
            if not (pids() - before):
                break
            time.sleep(0.25)
        else:
            kill_ours()


if __name__ == '__main__':
    sys.exit(main())
