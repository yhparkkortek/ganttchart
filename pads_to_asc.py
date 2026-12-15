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
        for _ in range(TIMEOUT * 2):
            time.sleep(0.5)
            if finished():
                time.sleep(1)
                kill_ours()
                done(ok=True, size=os.path.getsize(dst), sec=round(time.time() - t0, 1))
                os._exit(0)
        kill_ours()
        done(ok=False, code='timeout', error='PADS 변환이 %d초 안에 끝나지 않았습니다(라이선스 창이나 경고 창이 떴을 수 있습니다).' % TIMEOUT)
        os._exit(3)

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
            done(ok=False, code='no_pads', error='PADS Layout 을 시작하지 못했습니다: %s' % e)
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
