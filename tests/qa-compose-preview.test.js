// 📝 기안 초안 답이 양식·틀 문서·채울 칸·직접 적을 칸을 말하는지 — node tests/qa-compose-preview.test.js. 진짜 js/40·41, 자료는 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const w = { console, setTimeout: () => 0, addEventListener() {}, _t: k => k, localStorage: { getItem: () => null, setItem() {} }, document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] } };
w.window = w; w.setInterval = () => 0; vm.createContext(w); ['40-qa-tool-router.js', '41-qa-write-tools.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), w));
{ const d = w._qaMakeWriteDraft('gw_mail_send', { subject: '화분 회의', body: '정한 것: [ ]' }, { steps: [], question: '메일 써줘' }), t = w._qaWriteDraftText(d); T(!d.ok && /정한 것: \[ \]/.test(t) && /받는 사람이 비어/.test(t) && !/필수 인자/.test(t) && !w._qaPendingWrite, '받는 사람을 모르면 글을 보이고 발송 확인은 걸지 않는다'); const e = w._qaWriteDraftText(w._qaMakeWriteDraft('gw_mail_send', { to: '[ ]', subject: '화분', body: '근거를 알려 주세요' }, { steps: [], question: '메일 써줘' })); T(/근거를 알려 주세요/.test(e) && !w._qaPendingWrite, '받는 사람을 [ ] 로 둬도 글을 보인다'); }
{ const mk = (q, to) => w._qaMakeWriteDraft('gw_mail_send', { to, subject: '화분', body: '화분 틀 수정 부탁' }, { steps: [{ rows: [{ email: to }] }], question: q, _resolved: { [to]: 1 } }), a = mk('화분 업체에 보낼 메일 써줘 — 지시', 'gu@kortek.co.kr'), t = w._qaWriteDraftText(a); T(!a.ok && /사내 분뿐이라/.test(t) && /화분 틀 수정/.test(t) && !w._qaPendingWrite, '업체에 보낼 메일인데 받는 사람이 사내뿐이면 걸지 않는다'); T(!w._qaToOutside9('업체 담당 구름 책임한테 메일 써줘') && w._qaToOutside9('협력사한테 보낼 메일 써줘') && !w._qaAllInside9('a@kortek.co.kr, b@x.example'), '사내 분께 쓰는 말과 가른다'); w._qaPendingWrite = null; }
{ const O = w._qaToOutside9; T(['업체에도 보낼 메일 써줘', '협력사한테도 보낼 메일', '업체 쪽에 보낼 메일', '제조사에 보낼 메일', '업체 메일 써줘', '고객님께 보낼 메일'].every(O), '밖으로 보내는 말을 넓게 알아듣는다');
  T(['구름 책임한테 업체에 요청할 도면 보내 달라고 메일 써줘', '구매팀에 업체에 보낼 조건 확인 메일 써줘', '팀장님께 고객에게 보낼 일정 보고 메일 써줘'].every(x => !O(x)), '사내 분께 쓰는 메일은 막지 않는다');
  const H = w._ganttQaHistory, P = '확인하려면 `발송`라고'; w._ganttQaHistory = [{ role: 'user', text: 'a' }, { role: 'ai', text: P }, { role: 'user', text: '발송' }]; const f1 = w._qaPhraseStale9('발송'); w._ganttQaHistory = [{ role: 'user', text: 'a' }, { role: 'ai', text: P }, { role: 'user', text: 'b' }, { role: 'ai', text: '다른 글' }, { role: 'user', text: '발송' }]; T(!f1 && w._qaPhraseStale9('발송'), '다른 이야기 뒤의 발송은 묵은 초안'); w._ganttQaHistory = H;
  w._qaPendingWrite = { id: 'gw_mail_send', args: { to: 'a@x.example' } }; const t = w._qaWriteDraftText(w._qaMakeWriteDraft('gw_mail_send', { to: '', subject: '흙', body: '흙을 보내 주세요' }, { steps: [], question: '메일' })); T(!w._qaPendingWrite && /거뒀습니다/.test(t), '새 글을 쓰면 앞 메일 초안을 거둔다'); }
w.APPROVAL_FIELD_SOURCES = { '샘플 의뢰서': { 제품: { from: 'meta' }, 고객: { from: 'meta' }, 수량: { from: 'blank' } } };
const steps = [{ result: { rows: [{ docNum: 'AB1-2608-004', formName: '샘플 의뢰서', title: '지난 의뢰서' }] } }];
const d = w._qaMakeWriteDraft('gw_approval_compose', { docNum: 'AB1-2608-004' }, { steps, question: '샘플 의뢰서 기안 준비해줘' }), t = w._qaWriteDraftText(d);
T(d.ok && /양식: \*\*샘플 의뢰서/.test(t) && /지난 의뢰서/.test(t), '양식과 틀 문서'); T(/채울 칸 2개: 제품, 고객/.test(t) && /직접 적으실 칸\*\* 1개: 수량/.test(t), '채울 칸과 직접 적을 칸');
T(/양식: \*\*샘플 의뢰서/.test(w._qaComposePreview({ docNum: 'AB1-9' }, [{ result: '- 다른 양식 1건 AB1-8\n- 샘플 의뢰서 3건 · 최근 AB1-9' }]).join()), '글로 온 조회 결과에서도 양식을 찾음');
T(/양식: \*\*샘플 의뢰서/.test(w._qaComposePreview({ docNum: 'ZZ-1' }, [], '샘플 의뢰서 기안 준비해줘').join()), '질문에 적힌 양식');
T(/아직 배우지 않았습니다/.test(w._qaComposePreview({ docNum: 'ZZ-1' }, []).join()), '모르는 양식은 모른다고 말함');
// ✉️ 메일 초안 — 이미 통과한 주소는 다음 초안에서도 알고, 업무 번호는 뺀다
const mk = (to, steps, q) => w._qaMakeWriteDraft('gw_mail_send', { to, subject: '#G12 확인', body: '- 관련: 간트 #G12 "가공"\n- 도면(#G3) 확인' }, { steps: steps || [], question: q || '초안 만들어줘' });
T(!mk('lee@parts.example').ok, '조회에 없는 주소는 막음'); const d1 = mk('kim@parts.example', [{ ok: true, data: { summary: '보낸 사람: <kim@parts.example>' } }]);
T(d1.ok && !/#G/.test(d1.args.subject + d1.args.body) && /관련: "가공"\n- 도면 확인/.test(d1.args.body), '나가는 글에서 업무 번호를 뺌'); T(mk('kim@parts.example').ok && !mk('lee@parts.example').ok, '통과한 주소는 다음 초안에서도 앎');
console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
