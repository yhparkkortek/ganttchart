// 📬 고객 물음의 답을 편지함에서도 찾는지 — node tests/qa-asked-box.test.js. 진짜 js/109 의 함수, 메일은 지어낸 것.
const fs = require('fs'), path = require('path'), vm = require('vm');
let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const src = fs.readFileSync(path.join(__dirname, '..', 'js', '109-qa-followup.js'), 'utf8'), cut = re => { const m = re.exec(src); if (!m) throw new Error('못 찾음 ' + re); return m[0]; };
const w = {}; w.window = w; vm.createContext(w);
vm.runInContext(cut(/function sjKey\(s\)[^\n]*/) + '\n' + cut(/var THK = [^\n]*/) + '\n' + "function who9(s) { return String(s).replace(/<.*$/, '').trim(); }\n" + cut(/window\._qaIsOurs8 = [^\n]*/) + '\n' + cut(/window\._qaBoxReply8 = [^\n]*/) + '\nwindow.THK = THK;', w);
const t = 1e12, H = 36e5, L = [['Re: Sample shipment plan', 2, 'A <a@kortek.co.kr>'], ['Re: Sample shipment plan', 5, 'B <b@kortek.co.kr>'], ['Re: Sample shipment plan', -3, 'A <a@kortek.co.kr>'], ['Re: Other subject here', 1, 'A <a@kortek.co.kr>'], ['Re: Panel question', 1, 'C <c@client.example>']].map(x => ({ sj: x[0], k: w.THK(x[0]), t: t + x[1] * H, f: x[2] }));
T((w._qaBoxReply8(L, 'Sample shipment plan', t) || {}).t === t + 2 * H, '물음 뒤 우리가 보낸 첫 메일');
T(!w._qaBoxReply8(L, 'Panel question', t), '밖에서 다시 온 메일은 답이 아니다'); T(!w._qaBoxReply8(L, 'Sample shipment plan', t + 6 * H), '물음보다 앞선 메일은 답이 아니다');
T(!w._qaBoxReply8(null, 'Sample shipment plan', t) && !w._qaBoxReply8(L, 'RE:', t), '편지함을 못 읽거나 제목이 비면 답이라고 하지 않는다');
const B = [{ k: w.THK('Panel question'), t: t + H, f: 'Lee' }];
T(!!w._qaBoxReply8(B, 'Panel question', t, { lee: 1 }) && !w._qaBoxReply8(B, 'Panel question', t, { lee: 0 }) && !w._qaBoxReply8(B, 'Panel question', t, {}), '이름만 있으면 배운 이름이 사내일 때만 답');
console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
