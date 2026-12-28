// 🔡 제목의 짧은 형제 이름('12F'·'12 C'·'C-Curved') — node tests/mail-short-sibs.test.js. 진짜 js/74 의 순수 함수, 제품은 지어낸 것
const fs = require('fs'), path = require('path'); let n = 0, bad = 0; const T = (c, m) => { c ? n++ : bad++; console.log((c ? '✅ ' : '❌ ') + m); };
const s = fs.readFileSync(path.join(__dirname, '../js/74-mail-routing.js'), 'utf8'), a = s.indexOf('    window._mailRouteShortSibs = '), w = {}; new Function('window', s.slice(a, s.indexOf('\n    };', a) + 7))(w);
const M = [{ model: 'PLANTER 12J-R15', keywords: ['PLANTER', '12J', 'ROUND'] }, { model: 'PLANTER 12C-R21', keywords: ['PLANTER', '12C', 'ROUND'] }, { model: 'PLANTER 12FLAT', keywords: ['PLANTER', '12F', 'FLAT'] }], S = t => w._mailRouteShortSibs(t, M).join();
T(S('Planter 12F 흙 바꾸기') === '2' && S('Planter > 12 C > 흙') === '1' && S('[Planter] 12inch C-Curved 흙') === '1', '적힌 형제 하나');
T(S('Planter 12C / 12J 흙') === '0,1' && S('Planter 12F & 12C2100R') === '1,2' && S('Planter_12C, 120F') === '1,2', '적힌 형제 여럿 · 붙은 숫자 · 0 이 낀 오타');
T(S('승인원 Flat, J Curved, C Curved 3종') === '0,1,2' && S('Planter flat 흙') === '' && S('Planter 12C flat cable') === '1', '이름으로 적힌 형제는 다른 형제가 적혔을 때만');
T(S('Planter 12" Flat & C & J curved 화분') === '0,1,2' && S('Planter 12F / 12C-R21 / 12J-R15 흙') === '0,1,2', '이어 적은 꼴 · 짧은 이름과 긴 이름이 섞임'); T(S('Planter 12 series 흙') === '' && S('Planter 312F') === '' && S('Planter 12Fit') === '', '없으면 그대로'); T(!w._mailRouteShortSibs('X 12F', [{ keywords: ['12F'] }, { keywords: ['12F'] }]).length, '두 형제가 같이 가진 말은 안 쓴다');
console.log(n + '/' + (n + bad)); process.exit(bad ? 1 : 0);
