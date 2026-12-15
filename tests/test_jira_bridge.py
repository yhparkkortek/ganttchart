# -*- coding: utf-8 -*-
"""JIRA(Kortek Issue Tracker) 연동의 잠금·조회·필드 매핑을 검증한다. (2026-11-11)

왜 — 이 서버(Jira 5.2.11, HTTP 전용)는 CAPTCHA/계정잠금 정책을 모른다. "모르면 안 한다"가
지켜지는지(401이나 CAPTCHA 헤더를 받으면 **그 자리에서 잠그고 다시 때리지 않는지**)가
가장 중요한 불변식이고, 그다음은 403(권한)을 계정 잠금과 혼동하지 않는지, 그리고
_shape_issue가 필드를 빠짐없이 옮기는지다.

가짜는 **requests.request 경계 하나뿐**(네트워크 호출 자체) — 잠금 판정·분기·이슈 모양
만들기는 전부 진짜 jira_bridge 코드가 돈다. save_config/delete_config는 **진짜 DPAPI**로
돈다(이 PC가 Windows라 가능 — NAS/SAP/그룹웨어 테스트와 같은 전제).

    python tests/test_jira_bridge.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import jira_bridge as jb  # noqa: E402

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

PASS, FAIL = [], []
_ORIG_AUTH = jb._auth  # stub_auth()가 갈아 끼우기 전의 진짜 함수 — [7]에서 되돌리는 데 쓴다


def check(name, cond, detail=''):
    (PASS if cond else FAIL).append(name)
    print(('  ok   ' if cond else '  FAIL ') + name + (('  — ' + str(detail)) if detail and not cond else ''))


class FakeResp(object):
    def __init__(self, status_code, body, headers=None):
        self.status_code = status_code
        self._body = body
        self.headers = headers or {}

    def json(self):
        return self._body

    @property
    def content(self):
        # 실제 requests.Response 흉내 — body가 이미 bytes면(다운로드 류) 그대로 돌려준다.
        return self._body if isinstance(self._body, bytes) else str(self._body).encode('utf-8')


def fresh():
    jb._BLOCKED['reason'] = None


def stub_auth(ok=True):
    """`_auth()`가 매번 파일/DPAPI를 거치지 않게 경계를 좁힌다 — 자격증명 유무만 흉내."""
    if ok:
        jb._auth = lambda: object()
    else:
        jb._auth = lambda: None


def arm(responses):
    """requests.request 호출마다 순서대로 이 응답들을 돌려준다. 호출 횟수도 같이 센다."""
    calls = {'n': 0}
    it = iter(responses)

    def fake(method, url, **kw):
        calls['n'] += 1
        return next(it)
    jb.requests.request = fake
    return calls


print('\n[1] 401 — 그 자리에서 잠그고, 다음 호출은 네트워크를 타지 않는다')
fresh(); stub_auth(True)
calls = arm([FakeResp(401, {'errorMessages': ['Login failed'], 'errors': {}})])
try:
    jb._request('GET', '/rest/api/2/myself')
    check('401이면 예외를 던진다', False)
except jb.JiraApiError as e:
    check('401 → JiraApiError', True)
    check('잠긴다', bool(jb._BLOCKED['reason']), jb._BLOCKED)
try:
    jb._request('GET', '/rest/api/2/myself')
except jb.JiraApiError:
    pass
check('두 번째 호출은 재시도하지 않는다(네트워크 1회만)', calls['n'] == 1, calls)

print('\n[2] CAPTCHA 헤더 — 401이 아니어도 바로 잠근다')
fresh(); stub_auth(True)
calls = arm([FakeResp(200, {}, headers={'X-Authentication-Denied-Reason': 'CAPTCHA_CHALLENGE'})])
try:
    jb._request('GET', '/rest/api/2/myself')
    check('CAPTCHA면 예외를 던진다', False)
except jb.JiraApiError as e:
    check('CAPTCHA 헤더 → 잠금', bool(jb._BLOCKED['reason']) and 'CAPTCHA' in str(e), str(e))

print('\n[3] 403(권한) — 계정 잠금과 무관, 다시 시도할 수 있다')
fresh(); stub_auth(True)
calls = arm([FakeResp(403, {'errorMessages': ['no perm'], 'errors': {}}),
             FakeResp(200, {'key': 'GABKJ-1', 'fields': {}})])
try:
    jb._request('GET', '/rest/api/2/issue/GABKJ-9')
    check('403이면 예외를 던진다', False)
except jb.JiraApiError:
    check('403 → 예외', True)
check('403은 잠그지 않는다', not jb._BLOCKED['reason'], jb._BLOCKED)
r = jb._request('GET', '/rest/api/2/issue/GABKJ-1')
check('잠기지 않았으니 다음 호출이 그대로 돈다', r.json().get('key') == 'GABKJ-1')

print('\n[4] 자격증명이 아예 없으면 네트워크를 타지 않는다')
fresh(); stub_auth(False)
calls = arm([])
try:
    jb._request('GET', '/rest/api/2/myself')
    check('계정 없으면 예외', False)
except jb.JiraApiError as e:
    check('계정 없음 메시지', '계정이 없습니다' in str(e), str(e))
check('네트워크 호출 0회', calls['n'] == 0, calls)

print('\n[5] _shape_issue — 필드를 빠짐없이 옮긴다')
raw = {
    'key': 'GABKJ-1',
    'fields': {
        'summary': 'Base,Cover 내측 절단면 날카로움',
        'description': '상세 설명',
        'status': {'name': '진행중', 'id': '3'},
        'assignee': {'displayName': '홍길동', 'name': 'hong'},
        'reporter': {'displayName': '김철수', 'name': 'kim'},
        'priority': {'name': 'High', 'id': '2'},
        'issuetype': {'name': 'Bug'},
        'created': '2026-11-01T09:00:00.000+0900',
        'updated': '2026-11-10T09:00:00.000+0900',
        'components': [{'name': 'MECH'}],
        'labels': ['urgent'],
        'comment': {'comments': [{'id': '55012', 'author': {'displayName': '박영희'}, 'body': '확인했습니다', 'created': '2026-11-10T10:00:00.000+0900'}]},
        'attachment': [{'filename': '온도별 휘도 내역.jpg', 'size': 42234, 'mimeType': 'image/jpeg',
                        'content': jb.JIRA_BASE + '/secure/attachment/39143/x.jpg',
                        'author': {'displayName': '홍철기'}, 'created': '2026-11-09T08:51:38.000+0900'}],
    }
}
shaped = jb._shape_issue(raw)
check('key', shaped['key'] == 'GABKJ-1')
check('url', shaped['url'] == jb.JIRA_BASE + '/browse/GABKJ-1', shaped['url'])
check('summary', shaped['summary'] == 'Base,Cover 내측 절단면 날카로움')
check('status', shaped['status'] == '진행중')
check('assignee(표시이름)', shaped['assignee'] == '홍길동')
check('assigneeName(아이디)', shaped['assigneeName'] == 'hong')
check('priority', shaped['priority'] == 'High' and shaped['priorityId'] == '2')
check('components', shaped['components'] == ['MECH'])
check('labels', shaped['labels'] == ['urgent'])
check('comments 1건', len(shaped['comments']) == 1 and shaped['comments'][0]['author'] == '박영희')
check('comments에 id가 실린다(수정/삭제가 가리킬 자원)', shaped['comments'][0]['id'] == '55012', shaped['comments'][0])
check('attachments 1건 — 댓글이 아니라 이슈에 붙는다', len(shaped['attachments']) == 1
      and shaped['attachments'][0]['filename'] == '온도별 휘도 내역.jpg'
      and shaped['attachments'][0]['url'] == jb.JIRA_BASE + '/secure/attachment/39143/x.jpg')

print('\n[5.5] fetch_attachment — 허용된 주소만, SSRF 방지')
fresh(); stub_auth(True)
try:
    jb.fetch_attachment('http://evil.example.com/steal')
    check('허용 안 된 주소는 거부한다', False)
except jb.JiraApiError as e:
    check('허용 안 된 주소 → 거부', '허용되지 않은' in str(e), str(e))
calls = arm([FakeResp(200, b'\xff\xd8\xff fake-jpeg-bytes', headers={'Content-Type': 'image/jpeg'})])
r = jb.fetch_attachment(jb.JIRA_BASE + '/secure/attachment/39143/x.jpg')
check('허용된 JIRA_BASE 주소는 통과', calls['n'] == 1 and r.json() == b'\xff\xd8\xff fake-jpeg-bytes', calls)

print('\n[6] search — total/issues를 그대로 옮긴다')
fresh(); stub_auth(True)
# search()가 이제 Milestone 커스텀 필드 id도 찾으려 하므로(아래 [13] 참고), 이 테스트의
# 관심사(total/issues 전달)와 무관한 그 조회가 끼어들지 않게 캐시를 미리 채워 둔다.
jb._FIELD_META_CACHE['id_by_name'] = {}
jb._FIELD_META_CACHE['ts'] = float('inf')
calls = arm([FakeResp(200, {'total': 2, 'issues': [raw, dict(raw, key='GABKJ-2')]})])
res = jb.search('project = GABKJ', 10)
check('total', res['total'] == 2, res)
check('issues 2건, key 보존', [i['key'] for i in res['issues']] == ['GABKJ-1', 'GABKJ-2'])

print('\n[7] verify_login — /rest/api/2/myself 가 아니라 /rest/api/2/user?username= 을 쓴다')
#    ⚠️⚠️ [2026-11-11 실환경 발견] /rest/api/2/myself 는 이 서버(2013년 빌드)에 없다 —
#    인증은 성공하는데(헤더에 X-Seraph-LoginReason: OK) 그 리소스가 404("null for uri")를
#    줘서 "로그인 실패"로 오판했다. 실측으로 /rest/api/2/user?username=<계정> 이 통하는
#    걸 확인하고 바꿨다 — 이 테스트는 **그 선택이 유지되는지**를 지킨다(되돌리면 실패).
fresh(); stub_auth(True)
_orig_cfg_path_v = jb._CFG_PATH
test_path_v = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_jira_login_config_test_verify.json')
jb._CFG_PATH = test_path_v
try:
    jb._write_cfg({'user': 'yhpark', 'pw_dpapi': 'x', 'verified': False})
    seen = {}

    def fake_verify(method, url, **kw):
        seen['method'] = method
        seen['url'] = url
        seen['params'] = kw.get('params')
        return FakeResp(200, {'name': 'yhpark', 'displayName': '박용훈'})
    jb.requests.request = fake_verify
    res = jb.verify_login()
    check('myself 를 안 부른다', '/rest/api/2/myself' not in seen['url'], seen['url'])
    check('/rest/api/2/user 를 부른다', seen['url'].endswith('/rest/api/2/user'), seen['url'])
    check('username 파라미터로 내 계정을 넘긴다', seen['params'] == {'username': 'yhpark'}, seen['params'])
    check('ok + displayName', res['ok'] is True and res['displayName'] == '박용훈', res)
    check('verified 플래그가 파일에 남는다', jb._cfg().get('verified') is True)
finally:
    jb._CFG_PATH = _orig_cfg_path_v
    if os.path.exists(test_path_v):
        os.remove(test_path_v)

print('\n[8] save_config/delete_config — 진짜 DPAPI 왕복 + 잠금 해제')
_orig_cfg_path = jb._CFG_PATH
test_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_jira_login_config_test.json')
jb._CFG_PATH = test_path
try:
    jb._BLOCKED['reason'] = '이전 잠금(테스트용)'
    jb.save_config('tester', 'sup3r-secret!')
    check('저장 후 잠금 해제', not jb._BLOCKED['reason'])
    c = jb._cfg()
    check('user 평문 저장', c.get('user') == 'tester')
    check('verified는 저장 직후 False', c.get('verified') is False)
    jb._auth = _ORIG_AUTH  # 원래 함수로 복구(stub 제거) — 진짜 DPAPI 복호화를 태운다
    auth = jb._auth()
    check('DPAPI 복호화 → 원래 비밀번호', auth is not None and auth.password == 'sup3r-secret!')
    jb.delete_config()
    check('삭제 후 파일 없음', not os.path.exists(test_path))
    check('삭제도 잠금을 푼다', not jb._BLOCKED['reason'])
finally:
    jb._CFG_PATH = _orig_cfg_path
    if os.path.exists(test_path):
        os.remove(test_path)

print('\n[9] list_projects/resolve_project_key — 이름이 아니라 key로 찾는다, 캐시도 돈다')
#    ⚠️⚠️ [2026-11-11] 프로젝트 "이름"에 특수문자·따옴표가 섞여 있다(실측: 'LNW>SHUFFLER 3.0"').
#    그래서 연결은 항상 key 로만 저장해야 한다 — resolve_project_key가 애매하면(0건·2건+)
#    **추측하지 않고 None** 을 돌려주는지가 이 테스트의 핵심.
fresh(); stub_auth(True)
jb._PROJECT_CACHE['list'] = None
jb._PROJECT_CACHE['ts'] = 0
_FAKE_PROJECTS = [
    {'key': 'GABKJ', 'name': 'LNW>SHUFFLER 3.0"'},
    {'key': 'GABJO', 'name': 'OBSIDIAN'},
    {'key': 'GABXY', 'name': 'OBSIDIAN LEGACY'},
    {'key': 'PAAEP', 'name': 'VALICY 23.8" TPR'},
]
calls = arm([FakeResp(200, _FAKE_PROJECTS)])
out = jb.list_projects()
check('흉내낸 4건 그대로', len(out) == 4 and out[0]['key'] == 'GABKJ', out)
check('이름의 특수문자도 그대로 보존', out[0]['name'] == 'LNW>SHUFFLER 3.0"', out[0])
out2 = jb.list_projects()
check('캐시 안에서는 네트워크를 다시 안 탄다', calls['n'] == 1, calls)
hits = jb.list_projects('shuffler')
check('q 필터 — 이름 부분일치(대소문자 무시)', [p['key'] for p in hits] == ['GABKJ'], hits)

check('resolve: 정확한 key → 그대로', jb.resolve_project_key('gabjo') == 'GABJO')
check('resolve: 이름 부분일치 1건 → key', jb.resolve_project_key('TPR') == 'PAAEP')
check('resolve: 이름에 2건 걸리면 → None(추측 안 함)', jb.resolve_project_key('OBSIDIAN') is None)
check('resolve: 좁히면 1건으로 풀린다', jb.resolve_project_key('LEGACY') == 'GABXY')
check('resolve: 일치 0건 → None(추측 안 함)', jb.resolve_project_key('없는프로젝트') is None)
check('resolve: 빈 입력 → None', jb.resolve_project_key('') is None)

print('\n[10] assignable_users — JIRA query= 를 안 믿고 우리가 직접 거른다')
#    ⚠️⚠️ [2026-11-11 실측] /rest/api/2/user/assignable/search 의 query 파라미터는 이
#    서버에서 조용히 무시된다("hong"·"yhpark" 로 각각 질의해도 똑같은 50명이 그대로 왔다).
#    그래서 전체를 받아 **우리가** 이름/아이디로 거른다.
fresh(); stub_auth(True)
_FAKE_USERS = [
    {'name': 'yhpark', 'displayName': '박용훈'},
    {'name': 'hck', 'displayName': '홍철기'},
    {'name': 'joshuatango', 'displayName': 'Aaron Joshua Tango'},
]
seen_au = {}


def fake_au(method, url, **kw):
    seen_au['url'] = url
    seen_au['params'] = kw.get('params')
    return FakeResp(200, _FAKE_USERS)


jb.requests.request = fake_au
all_users = jb.assignable_users('GABJQ-4')
check('issueKey 파라미터로 보낸다', seen_au['params'] == {'issueKey': 'GABJQ-4', 'maxResults': 500}, seen_au['params'])
check('전체 3건 그대로', len(all_users) == 3, all_users)
filtered = jb.assignable_users('GABJQ-4', 'park')
check('아이디로 거르기(1건)', [u['name'] for u in filtered] == ['yhpark'], filtered)
filtered2 = jb.assignable_users('GABJQ-4', '철기')
check('표시이름(한글)으로 거르기(1건)', [u['name'] for u in filtered2] == ['hck'], filtered2)
filtered3 = jb.assignable_users('GABJQ-4', '없는사람')
check('일치 0건이면 빈 목록', filtered3 == [], filtered3)

# 🆕 [2026-11-12] 새 이슈 생성 모달용 — 아직 이슈 키가 없으니 project로 묻는다
jb.requests.request = fake_au
proj_users = jb.assignable_users_for_project('GABJO')
check('project 파라미터로 보낸다(issueKey 아님)', seen_au['params'] == {'project': 'GABJO', 'maxResults': 500}, seen_au['params'])
check('project 기준도 같은 거르기 로직을 쓴다', [u['name'] for u in jb.assignable_users_for_project('GABJO', 'park')] == ['yhpark'])

print('\n[11] add_attachment — 올린 파일을 attachments 모양으로 돌려준다')
fresh(); stub_auth(True)
seen_up = {}


def fake_upload(method, url, **kw):
    seen_up['method'] = method
    seen_up['url'] = url
    seen_up['headers'] = kw.get('headers')
    seen_up['files'] = kw.get('files')
    return FakeResp(200, [{'filename': '측정데이터.xlsx', 'size': 1234, 'mimeType': 'application/vnd.ms-excel',
                           'content': jb.JIRA_BASE + '/secure/attachment/40000/x.xlsx',
                           'author': {'displayName': '박용훈'}, 'created': '2026-11-11T12:00:00.000+0900'}])


jb.requests.request = fake_upload
result = jb.add_attachment('GABJQ-4', '측정데이터.xlsx', b'fake-bytes', 'application/vnd.ms-excel')
check('POST 메서드', seen_up['method'] == 'POST')
check('attachments 엔드포인트', seen_up['url'].endswith('/rest/api/2/issue/GABJQ-4/attachments'), seen_up['url'])
check('X-Atlassian-Token 헤더 필수(옛 Jira XSRF 우회)', (seen_up['headers'] or {}).get('X-Atlassian-Token') == 'no-check', seen_up['headers'])
check('files에 파일을 실어 보낸다', seen_up['files'] is not None and 'file' in seen_up['files'], seen_up['files'])
check('결과가 attachments 모양(_shape_issue와 같은 키)', result[0]['filename'] == '측정데이터.xlsx' and result[0]['url'].startswith(jb.JIRA_BASE), result)

print('\n[11.5] add_attachment — 404면 X-Atlassian-Token 값을 nocheck(하이픈 없이)로 한 번 더 (2026-11-17 2차 실측)')
#    ⚠️ 1차 가설(키 대신 숫자 id)은 실측으로 틀렸음이 확인됐다 — 숫자 id(26721)로도 404가
#    그대로 났다. Atlassian 커뮤니티 사례로 다시 좁혀 보니, 이 XSRF 우회 헤더의 기대 값이
#    버전마다 다르다 — 최신은 `no-check`(하이픈 있음)이지만 오래된 빌드 일부는 하이픈 없는
#    `nocheck`을 기대하고, 그 경우 403이 아니라 **404**로 거부된 사례가 보고돼 있다.
fresh(); stub_auth(True)
seen_tokens = []


def fake_token_404_then_ok(method, url, **kw):
    tok = (kw.get('headers') or {}).get('X-Atlassian-Token')
    seen_tokens.append(tok)
    if tok == 'no-check':
        return FakeResp(404, {'errorMessages': [], 'errors': {}})
    return FakeResp(200, [{'filename': 'x.png', 'size': 10, 'mimeType': 'image/png',
                           'content': jb.JIRA_BASE + '/secure/attachment/1/x.png',
                           'author': {}, 'created': ''}])


jb.requests.request = fake_token_404_then_ok
result15 = jb.add_attachment('GABJO-14', 'x.png', b'bytes', 'image/png')
check('먼저 no-check(하이픈 있음, 최신 문서 값)으로 시도한다', seen_tokens[0] == 'no-check', seen_tokens)
check('404면 같은 키로 nocheck(하이픈 없이)을 한 번 더 시도한다', seen_tokens[1] == 'nocheck', seen_tokens)
check('그걸로 성공하면 정상 attachments 모양을 돌려준다', result15[0]['filename'] == 'x.png', result15)

# 둘 다 404면 원래 오류를 그대로 올린다(두 번째 시도가 진짜 원인을 가리지 않는다) + JIRA가
# 본문에 사유를 실어 보내면 그 메시지도 덧붙여진다(진단성 개선, 같은 날).
def fake_both_404(method, url, **kw):
    return FakeResp(404, {'errorMessages': ['첨부가 비활성화되어 있습니다.'], 'errors': {}})


jb.requests.request = fake_both_404
try:
    jb.add_attachment('GABJO-99', 'x.png', b'bytes', 'image/png')
    check('둘 다 404면 예외를 던진다', False)
except jb.JiraApiError as e:
    check('둘 다 안 되면 원래 404를 그대로 올린다(가리지 않는다)', '404' in str(e), str(e))
    check('JIRA가 본문에 실어 보낸 사유도 메시지에 담긴다', '첨부가 비활성화되어 있습니다' in str(e), str(e))

print('\n[11.6] edit_comment/delete_comment — 수정·삭제 (2026-11-17 사용자 요청)')
fresh(); stub_auth(True)
seen_edit = {}


def fake_edit(method, url, **kw):
    seen_edit['method'] = method
    seen_edit['url'] = url
    seen_edit['json'] = kw.get('json')
    return FakeResp(200, {'id': '55012', 'body': kw.get('json', {}).get('body')})


jb.requests.request = fake_edit
jb.edit_comment('GABJO-14', '55012', '수정된 내용')
check('PUT 메서드', seen_edit['method'] == 'PUT')
check('/comment/<id> 자원을 가리킨다', seen_edit['url'].endswith('/rest/api/2/issue/GABJO-14/comment/55012'), seen_edit['url'])
check('새 본문을 그대로 싣는다', seen_edit['json'] == {'body': '수정된 내용'}, seen_edit['json'])

seen_del = {}


def fake_delete(method, url, **kw):
    seen_del['method'] = method
    seen_del['url'] = url
    return FakeResp(204, None)


jb.requests.request = fake_delete
jb.delete_comment('GABJO-14', '55012')
check('DELETE 메서드', seen_del['method'] == 'DELETE')
check('/comment/<id> 자원을 가리킨다(삭제도 같은 자원)', seen_del['url'].endswith('/rest/api/2/issue/GABJO-14/comment/55012'), seen_del['url'])

# 본인 댓글이 아니거나 권한이 없으면 JIRA가 403을 준다 — 계정 잠금과 무관(위 [3]과 같은 원칙),
# 그대로 예외로 올라가야 한다(화면에서 "권한 없음"을 그대로 보여줄 수 있게).
jb.requests.request = lambda method, url, **kw: FakeResp(403, {'errorMessages': ['no perm'], 'errors': {}})
try:
    jb.edit_comment('GABJO-14', '55012', '수정')
    check('403이면 예외를 던진다(edit)', False)
except jb.JiraApiError:
    check('본인 댓글이 아니면 403 그대로 올라간다(edit)', True)
check('403은 계정을 잠그지 않는다', not jb._BLOCKED['reason'], jb._BLOCKED)
try:
    jb.delete_comment('GABJO-14', '55012')
    check('403이면 예외를 던진다(delete)', False)
except jb.JiraApiError:
    check('권한이 없으면 403 그대로 올라간다(delete)', True)

print('\n[11.7] delete_attachment — 첨부 삭제 (2026-12-15 사용자 요청)')
calls = []


def fake_att(method, url, **kw):
    calls.append((method, url))
    if method == 'GET':
        return FakeResp(200, {'key': 'GABKJ-5', 'fields': {'attachment': [{'id': '39143'}, {'id': '39144'}]}})
    return FakeResp(204, None)


jb.requests.request = fake_att
jb.delete_attachment('GABKJ-5', '39144')
check('이슈를 먼저 읽고 그 번호만 DELETE', [c[0] for c in calls] == ['GET', 'DELETE']
      and calls[1][1].endswith('/rest/api/2/attachment/39144'), calls)
calls.clear()
try:
    jb.delete_attachment('GABKJ-5', '99999')
    check('이 이슈에 없는 번호는 거부', False)
except jb.JiraApiError:
    check('이 이슈에 없는 번호는 거부 — DELETE 가 안 나간다', [c[0] for c in calls] == ['GET'], calls)
calls.clear()
try:
    jb.delete_attachment('GABKJ-5', '39144/../1')
    check('숫자가 아닌 번호는 거부', False)
except jb.JiraApiError:
    check('숫자가 아닌 번호는 거부 — 요청 0회', calls == [], calls)


def fake_att_403(method, url, **kw):
    return fake_att(method, url) if method == 'GET' else FakeResp(403, {'errorMessages': ['no perm'], 'errors': {}})


jb.requests.request = fake_att_403
try:
    jb.delete_attachment('GABKJ-5', '39144')
    check('권한이 없으면 예외', False)
except jb.JiraApiError:
    check('권한이 없으면 403 이 그대로 올라가고 계정은 안 잠긴다', not jb._BLOCKED['reason'], jb._BLOCKED)

print('\n[12] open_attachment_native — 받은 바이트를 임시 폴더에 쓰고 연다(os.startfile은 가짜)')
#    ⚠️ os.startfile은 실제로 창을 띄우므로 테스트에선 경계로 삼는다 — 그 앞(다운로드·파일쓰기·
#    경로 안전화)까지는 전부 진짜 코드로 돈다.
fresh(); stub_auth(True)
calls = arm([FakeResp(200, b'fake-image-bytes')])
seen_start = {}
_orig_startfile = getattr(jb.os, 'startfile', None)
jb.os.startfile = lambda p: seen_start.__setitem__('path', p)
try:
    fp = jb.open_attachment_native(jb.JIRA_BASE + '/secure/attachment/1/photo.jpg', '../../evil\\photo*.jpg')
    check('파일이 실제로 쓰였다', os.path.isfile(fp), fp)
    with open(fp, 'rb') as f:
        check('내용이 받은 바이트 그대로', f.read() == b'fake-image-bytes')
    check('경로 조각이 빠진 안전한 파일명', os.path.basename(fp) == 'photo_.jpg', fp)
    check('os.startfile이 그 경로로 불렸다', seen_start.get('path') == fp, seen_start)
finally:
    if _orig_startfile is not None:
        jb.os.startfile = _orig_startfile
    else:
        del jb.os.startfile
    try:
        if 'fp' in globals() and os.path.isfile(fp):
            os.remove(fp)
    except Exception:
        pass

print('\n[13] 구성 요소/해결책/Milestone — Milestone은 커스텀 필드라 이름으로 id를 찾아야 한다 (2026-11-12)')
#    ⚠️ components/resolution은 표준 필드라 FIELDS_DEFAULT에 그냥 적으면 되지만, Milestone은
#    이 인스턴스에만 있는 customfield_NNNNN이다 — /rest/api/2/field로 한 번 받아 이름으로
#    찾고(_field_id_by_name), 실패해도 핵심 조회(이슈 상세)는 막히지 않아야 한다.
fresh(); stub_auth(True)
jb._FIELD_META_CACHE['id_by_name'] = None
jb._FIELD_META_CACHE['ts'] = 0
_FAKE_FIELDS = [{'id': 'summary', 'name': 'Summary'}, {'id': 'customfield_10010', 'name': 'Milestone'}]
calls = arm([
    FakeResp(200, _FAKE_FIELDS),  # 1) /rest/api/2/field (get_issue 안에서 먼저 찾는다)
    FakeResp(200, {'key': 'GABJO-3', 'fields': {
        'summary': '[문의] 256Gray 계조별 일정간격으로 Bar처럼 보임',
        'resolution': {'name': 'Fixed'},
        'components': [{'name': 'S/W'}],
        'customfield_10010': {'value': 'ES'},
    }}),  # 2) /rest/api/2/issue/GABJO-3
])
issue = jb.get_issue('GABJO-3')
check('필드 정의 1회 + 이슈 조회 1회 = 네트워크 2회', calls['n'] == 2, calls)
check('resolution(표준 필드)', issue['resolution'] == 'Fixed', issue)
check('components(표준 필드)', issue['components'] == ['S/W'], issue)
check('milestone(커스텀 필드, dict value)', issue['milestone'] == 'ES', issue)

calls2 = arm([FakeResp(200, {'key': 'GABJO-4', 'fields': {'customfield_10010': {'value': 'PP'}}})])
issue2 = jb.get_issue('GABJO-4')
check('필드 정의는 캐시돼 재조회 안 함(두 번째 get_issue는 네트워크 1회만)', calls2['n'] == 1, calls2)
check('모델이 바뀌면 milestone 값도 그대로 따라온다', issue2['milestone'] == 'PP', issue2)

jb._FIELD_META_CACHE['id_by_name'] = None
jb._FIELD_META_CACHE['ts'] = 0
calls3 = arm([
    FakeResp(403, {'errorMessages': ['no perm'], 'errors': {}}),  # 필드 정의 조회 자체가 실패
    FakeResp(200, {'key': 'GABJO-5', 'fields': {'summary': '폴백'}}),
])
issue3 = jb.get_issue('GABJO-5')
check('필드 정의 조회가 실패해도 이슈 조회는 그대로 된다', issue3['summary'] == '폴백', issue3)
check('milestone은 모르니 빈 문자열(추측하지 않는다)', issue3['milestone'] == '', issue3)

# 📋 [2026-11-12 2차, 사용자 요청] 표(목록)에도 구성 요소/해결책/Milestone 열을 보여
# 달라고 해서 search()도 이 필드들을 요청하고 담아 돌려주게 바꿨다.
jb._FIELD_META_CACHE['id_by_name'] = None
jb._FIELD_META_CACHE['ts'] = 0
seen_search = {}


def fake_search(method, url, **kw):
    if url.endswith('/rest/api/2/field'):
        return FakeResp(200, _FAKE_FIELDS)
    seen_search['params'] = kw.get('params')
    return FakeResp(200, {'total': 1, 'issues': [{'key': 'GABJO-6', 'fields': {
        'summary': '목록', 'resolution': {'name': "Won't Fix"},
        'components': [{'name': 'H/W'}], 'customfield_10010': {'value': 'PP'},
    }}]})


jb.requests.request = fake_search
res13 = jb.search('project = GABJO', 10)
check('search도 fields 파라미터에 components/resolution/milestone 커스텀 필드를 싣는다',
      all(k in seen_search['params']['fields'] for k in ('components', 'resolution', 'customfield_10010')),
      seen_search)
check('search 결과에도 구성 요소/해결책/Milestone이 담긴다(표 열 추가)',
      res13['issues'][0]['components'] == ['H/W'] and res13['issues'][0]['resolution'] == "Won't Fix"
      and res13['issues'][0]['milestone'] == 'PP', res13['issues'][0])

calls4 = arm([FakeResp(200, {'total': 0, 'issues': []})])
jb.search('project = GABJO', 5)
check('필드 정의가 이미 캐시돼 있으면 search를 반복해도 다시 안 묻는다(네트워크 1회만)', calls4['n'] == 1, calls4)

print('\n[14] create_issue — 새 이슈(키) 생성 (2026-11-12, "제일 중요한 신규 이슈 생성 기능")')
fresh(); stub_auth(True)
# Milestone 조회는 이미 캐시돼 있다([13]에서 채워짐) — create_issue 안의 get_issue가
# 그 네트워크 호출까지 또 타면 아래 가짜 함수가 모르는 URL로 AssertionError를 낸다.
jb._FIELD_META_CACHE['id_by_name'] = {'summary': 'summary', 'milestone': 'customfield_10010'}
jb._FIELD_META_CACHE['ts'] = float('inf')

calls = arm([])
try:
    jb.create_issue('', '요약')
    check('프로젝트 코드 없으면 예외', False)
except jb.JiraApiError as e:
    check('프로젝트 코드 없음 → 거부(네트워크 안 탐)', '프로젝트 코드' in str(e) and calls['n'] == 0, str(e))
try:
    jb.create_issue('GABJO', '   ')
    check('요약 없으면 예외', False)
except jb.JiraApiError as e:
    check('요약 없음(공백만) → 거부', '요약' in str(e) and calls['n'] == 0, str(e))

seen_create = {}


def fake_create(method, url, **kw):
    if method == 'POST' and url.endswith('/rest/api/2/issue'):
        seen_create['json'] = kw.get('json')
        return FakeResp(201, {'id': '40001', 'key': 'GABJO-7'})
    if url.endswith('/rest/api/2/issue/GABJO-7'):
        return FakeResp(200, {'key': 'GABJO-7', 'fields': {'summary': '새 이슈', 'status': {'name': '열림'}}})
    raise AssertionError('예상하지 못한 호출: %s %s' % (method, url))


jb.requests.request = fake_create
issue = jb.create_issue('GABJO', '새 이슈', description='상세 설명', issuetype='버그',
                         priority='Major', assignee='yhpark', components=['S/W', 'H/W'])
fsent = seen_create['json']['fields']
check('project는 key로 보낸다', fsent['project'] == {'key': 'GABJO'}, fsent)
check('summary 그대로', fsent['summary'] == '새 이슈')
check('issuetype은 id 선조회 없이 이름으로', fsent['issuetype'] == {'name': '버그'}, fsent)
check('priority도 이름으로', fsent['priority'] == {'name': 'Major'}, fsent)
check('assignee는 username', fsent['assignee'] == {'name': 'yhpark'}, fsent)
check('components는 이름 배열', fsent['components'] == [{'name': 'S/W'}, {'name': 'H/W'}], fsent)
check('생성 직후 전체 이슈로 돌려준다(get_issue)', issue['key'] == 'GABJO-7' and issue['summary'] == '새 이슈', issue)

seen_min = {}


def fake_create_min(method, url, **kw):
    if method == 'POST' and url.endswith('/rest/api/2/issue'):
        seen_min['json'] = kw.get('json')
        return FakeResp(201, {'id': '40002', 'key': 'GABJO-8'})
    return FakeResp(200, {'key': 'GABJO-8', 'fields': {'summary': '최소 입력'}})


jb.requests.request = fake_create_min
jb.create_issue('GABJO', '최소 입력')
fmin = seen_min['json']['fields']
check('선택 필드를 안 주면 fields에도 아예 없다(빈 값으로 400을 유발하지 않는다)',
      'priority' not in fmin and 'assignee' not in fmin and 'components' not in fmin and 'description' not in fmin, fmin)
check('issuetype 기본값은 Task', fmin['issuetype'] == {'name': 'Task'}, fmin)

print('\n[15] list_issue_types/project_components — 생성 모달 선택지')
fresh(); stub_auth(True)
calls = arm([FakeResp(200, [
    {'id': '1', 'name': '버그', 'subtask': False},
    {'id': '2', 'name': '문의', 'subtask': False},
    {'id': '3', 'name': '하위 작업', 'subtask': True},
])])
types = jb.list_issue_types()
check('하위 작업(subtask)은 뺀다', [t['name'] for t in types] == ['버그', '문의'], types)

calls2 = arm([FakeResp(200, [{'id': '10', 'name': 'S/W'}, {'id': '11', 'name': 'H/W'}])])
comps = jb.project_components('GABJO')
check('프로젝트 구성 요소 목록', [c['name'] for c in comps] == ['S/W', 'H/W'], comps)

print('\n[11.7] search_users — 이름 일부로 사람 찾기 + search 가 보고자를 같이 받는다 (2026-11-24)')
fresh(); stub_auth(True)
seen_u = {}


def fake_users(method, url, **kw):
    seen_u['url'] = url
    seen_u['params'] = kw.get('params')
    # 서버가 엉뚱한 사람(gildong)까지 돌려줘도 우리가 한 번 더 거른다 · 끝 공백 이름(실측 '박강태 ')
    return FakeResp(200, [{'name': 'ktpark', 'displayName': '박강태 '},
                          {'name': 'yhpark', 'displayName': '박용훈'},
                          {'name': 'gildong', 'displayName': '홍길동'}])


jb.requests.request = fake_users
us = jb.search_users('박')
check('/rest/api/2/user/search 를 username 파라미터로 부른다',
      seen_u['url'].endswith('/rest/api/2/user/search') and seen_u['params'].get('username') == '박', seen_u)
check('받은 뒤 다시 거른다(홍길동 제외)', [u['name'] for u in us] == ['ktpark', 'yhpark'], us)
check('표시 이름 끝 공백을 지운다', us[0]['displayName'] == '박강태', us)
calls = arm([])
check('빈 검색어는 네트워크를 타지 않는다', jb.search_users('  ') == [] and calls['n'] == 0, calls)

seen_s = {}


def fake_search_fields(method, url, **kw):
    if url.endswith('/rest/api/2/field'):
        return FakeResp(200, [])
    seen_s['fields'] = (kw.get('params') or {}).get('fields', '')
    return FakeResp(200, {'total': 1, 'issues': [{'key': 'GABJO-1', 'fields': {'reporter': {'displayName': '홍철기', 'name': 'hong'}}}]})


jb.requests.request = fake_search_fields
res = jb.search('project = GABJO')
check('search 가 reporter 필드를 요청한다', 'reporter' in seen_s['fields'].split(','), seen_s)
check('search 가 comment 필드를 요청한다(미응답 판정)', 'comment' in seen_s['fields'].split(','), seen_s)
check('댓글 자리가 안 왔으면 모름(None)', res['issues'][0]['answered'] is None, res)
_cm = lambda *n: {'comments': [{'author': {'name': x}, 'body': '긴 글'} for x in n]}
_a, _r = {'name': 'kim'}, {'name': 'hong'}
check('댓글 없음 → 미응답', jb._answered({'assignee': _a, 'reporter': _r, 'comment': _cm()}) is False)
check('보고자 댓글만 → 미응답', jb._answered({'assignee': _a, 'reporter': _r, 'comment': _cm('hong')}) is False)
check('담당자 댓글 → 응답', jb._answered({'assignee': _a, 'reporter': _r, 'comment': _cm('hong', 'kim')}) is True)
check('담당자 없음 → 보고자 아닌 댓글이 응답', jb._answered({'reporter': _r, 'comment': _cm('lee')}) is True and jb._answered({'reporter': _r, 'comment': _cm('hong')}) is False)
check('보고자 표시 이름이 실린다', res['issues'][0]['reporter'] == '홍철기', res)

print('\n' + ('=' * 50))
print('PASS %d / FAIL %d' % (len(PASS), len(FAIL)))
if FAIL:
    print('실패:', FAIL)
    sys.exit(1)
