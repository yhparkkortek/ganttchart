// 📝 기안 초안 답이 양식·틀 문서·채울 칸·직접 적을 칸을 말하는지 — node tests/qa-compose-preview.test.js. 진짜 js/40·41, 자료는 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const w = { console, setTimeout: () => 0, addEventListener() {}, _t: k => k, localStorage: { getItem: () => null, setItem() {} }, document: { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [] } };
w.window = w; w.setInterval = () => 0; vm.createContext(w); ['40-qa-tool-router.js', '41-qa-write-tools.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), w));
w.APPROVAL_FIELD_SOURCES = { '샘플 의뢰서': { 제품: { from: 'meta' }, 고객: { from: 'meta' }, 수량: { from: 'blank' } } };
const steps = [{ result: { rows: [{ docNum: 'AB1-2608-004', formName: '샘플 의뢰서', title: '지난 의뢰서' }] } }];
const d = w._qaMakeWriteDraft('gw_approval_compose', { docNum: 'AB1-2608-004' }, { steps, question: '샘플 의뢰서 기안 준비해줘' }), t = w._qaWriteDraftText(d);
T(d.ok && /양식: \*\*샘플 의뢰서/.test(t) && /지난 의뢰서/.test(t), '양식과 틀 문서'); T(/채울 칸 2개: 제품, 고객/.test(t) && /직접 적으실 칸\*\* 1개: 수량/.test(t), '채울 칸과 직접 적을 칸');
T(/양식: \*\*샘플 의뢰서/.test(w._qaComposePreview({ docNum: 'AB1-9' }, [{ result: '- 다른 양식 1건 AB1-8\n- 샘플 의뢰서 3건 · 최근 AB1-9' }]).join()), '글로 온 조회 결과에서도 양식을 찾음');
T(/양식: \*\*샘플 의뢰서/.test(w._qaComposePreview({ docNum: 'ZZ-1' }, [], '샘플 의뢰서 기안 준비해줘').join()), '질문에 적힌 양식');
T(/아직 배우지 않았습니다/.test(w._qaComposePreview({ docNum: 'ZZ-1' }, []).join()), '모르는 양식은 모른다고 말함');
console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
