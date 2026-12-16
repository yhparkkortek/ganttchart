// 🔓 [2026-12-17 사용자 요청] PADS Layout 원본(.pcb, 이진)을 PADS·라이선스·백엔드 없이 앱이 바로 읽는다.
//   파일 → PADS ASCII 글(js/115 `_pcbParsePads` 가 그대로 읽는다)이라 도면·연결도·3D·저장본이 모두 예전 길 그대로 돈다.
//   구조는 우리 보드를 PADS 가 내보낸 ASCII 와 맞대어 알아냈다(남의 코드 없음). 지금은 저장 형식 0x2020 만 —
//   ⚠️ 모르는 형식·검산 실패는 **그리지 않고 던진다**(부르는 쪽 js/94 가 PADS 변환 길로 간다). 틀린 그림을 보여 주는 것보다 낫다.
//   구조 설명·검증 숫자 → docs/pcb-viewer.md "PADS 원본을 직접 읽기". 검증 `node tests/pads-bin.test.js`
(function () {
    'use strict';
    var PADS_BIN = window.PADS_BIN = {
        versions: [0x2019, 0x2020, 0x2022, 0x2025, 0x2026, 0x2027],   // 정답(PADS 가 내보낸 글)과 대조했거나(19·20·25·27) 검산을 모두 통과한(22·26) 저장 형식만
        scale: 1.5e6, degScale: 1.8e6,   // 길이 1 mm · 각도 1° 의 값
        maxShift: 120000,             // 구역 49 뒤쪽이 밀리는 길이를 찾는 상한(바이트)
        minPinOk: 0.97, minLineOk: 0.99   // 검산 — 핀 자리 / 배선 짝이 이만큼은 맞아야 한다
    };
    // 구역 번호 → 한 줄 길이(바이트). 판마다 줄 끝에 칸이 조금씩 늘었다. 표와 다르면 모르는 형식이다
    //   node = 메모리에서 배선 점 한 줄의 길이(조각이 점을 주소로 가리킨다) · corner = 패드 표(4·5)에 모서리 칸이 하나 더 있다
    var R0 = { 4: 52, 5: 20, 8: 72, 10: 100, 11: 16, 12: 12, 13: 20, 14: 100, 15: 20, 16: 8, 17: 208, 21: 8, 22: 96, 23: 144, 24: 68, 26: 12, 52: 88, 53: 16, 54: 8, 55: 16, 59: 24, 60: 48, 62: 36, 64: 12 };
    var R1 = Object.assign({}, R0, { 4: 56, 5: 24, 15: 36, 21: 16 });
    var R2 = Object.assign({}, R1, { 4: 64, 10: 112, 11: 20, 14: 112, 17: 224, 22: 112, 23: 424, 59: 32, 60: 64, 62: 48 });
    var FORM = { 0x2019: { rec: R0, node: 72 }, 0x2020: { rec: R0, node: 72 }, 0x2022: { rec: R1, node: 72, corner: true }, 0x2025: { rec: R2, node: 88, corner: true }, 0x2026: { rec: R2, node: 88, corner: true }, 0x2027: { rec: R2, node: 88, corner: true } };
    var ITEM = { 0: 'LINES', 1: 'BOARD', 3: 'COPPER', 8: 'COPCUT', 10: 'KEEPOUT' };   // 2 = 부품 모양(데칼이 쓴다)
    var PIECE = { 0: 'OPEN', 1: 'CLOSED', 2: 'CIRCLE', 4: 'COPCLS', 5: 'COPCUT', 6: 'CIRCUT', 7: 'COPCIR', 10: 'KPTCLS', 11: 'KPTCIR', 12: 'ARWLN1', 13: 'ARWLN2', 14: 'ARWHD1', 15: 'ARWHD2', 16: 'EXTLN1', 17: 'EXTLN2', 18: 'BASPNT' };
    var SHAPE = ['OF', 'RF', 'R', 'S', 'A'];
    var fail = function (code, m) { var e = new Error('PADS ' + m); e.code = code; throw e; };

    window._padsBinVersion = function (u8) { return u8 && u8.length > 1200 && u8[0] === 0 && u8[1] === 0xFF ? u8[2] | u8[3] << 8 : 0; };
    window._padsBinToAscii = function (u8) {
        var ver = window._padsBinVersion(u8);
        var form = FORM[ver]; if (!form || PADS_BIN.versions.indexOf(ver) < 0) fail('version', '저장 형식 0x' + ver.toString(16) + ' 은 아직 못 읽습니다');
        var REC = form.rec, NS = form.node;
        var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), S = PADS_BIN.scale, shift = 0;
        var i32 = function (o) { return dv.getInt32(o, true); };
        // 디렉터리: 구역마다 (개수, 길이). 구역은 6바이트부터 차례로 이어진다
        var cnt = [0], len = [0], off = [0], o = 6, i, k;
        for (i = 1; i < 74; i++) { cnt[i] = i32(10 + 16 * i); len[i] = i32(14 + 16 * i); off[i] = o; o += len[i]; if (cnt[i] < 0 || len[i] < 0 || o > u8.length + 16) fail('dir', '파일 구조가 예상과 다릅니다(구역 ' + i + ')'); }
        Object.keys(REC).forEach(function (s) { if (cnt[s] && Math.floor(len[s] / cnt[s]) !== REC[s]) fail('rec', '파일 구조가 예상과 다릅니다(구역 ' + s + ')'); });
        var at = function (s, n, f) { return i32(off[s] + (s > 49 ? shift : 0) + n * REC[s] + f * 4); };
        var dec; try { dec = new TextDecoder('euc-kr'); } catch (e) { dec = new TextDecoder(); }
        var str = function (o2, n) { var e = o2; while (e < o2 + n && e < u8.length && u8[e]) e++; return dec.decode(u8.subarray(o2, e)).replace(/[\r\n]/g, ' ').trim(); };
        var name = function (s, n, f, w) { return str(off[s] + n * REC[s] + f, w).replace(/\s+/g, '_'); };
        var OX = i32(off[3] + 48), OY = i32(off[3] + 52);
        var f6 = function (v) { var r = Math.round(v * 1e5) / 1e5; return String(r === 0 ? 0 : r); };
        var X = function (v) { return f6((v - OX) / S); }, Y = function (v) { return f6((v - OY) / S); }, D = function (v) { return f6(v / S); }, A = function (v) { return f6(v / PADS_BIN.degScale); };

        // ── 배선 표의 자리: 구역 49 뒤는 길이가 안 적힌 덩어리만큼 밀린다 → 배선 조각의 주소가 모두 배선 점을 가리키는 자리를 찾는다
        var nSeg = cnt[59], nNode = cnt[60], base = -1;
        if (!cnt[61] && !cnt[62] && !cnt[64] && !cnt[52]) nSeg = nNode = 0;   // 부품만 놓고 배선은 아직 안 한 보드
        // 메모리 블록 표: [연결, 배선 조각, 배선 점, 이음] 순서의 묶음 넷 — 셋째가 배선 점. 큰 보드는 묶음마다 블록이 이어진다(셋째 칸 = 그 블록의 첫 줄 번호)
        var blk = [];
        for (i = 0, k = 0; i < cnt[26]; i++) { var s0b = at(26, i, 0), rw = (at(26, i, 1) - s0b) / NS, t0b = at(26, i, 2); if (t0b === 0) { if (++k > 3) break; if (k === 3) { blk.push([s0b, 0, rw]); base = s0b; } } else if (k === 3 && t0b === Math.round(blk[blk.length - 1][1] + blk[blk.length - 1][2])) blk.push([s0b, t0b, rw]); }
        if (blk.length && blk[blk.length - 1][1] + blk[blk.length - 1][2] < nNode) base = -1;
        if (nSeg && base < 0) fail('base', '배선 표를 못 찾았습니다');
        var nodeIx = function (a) { for (var q = 0; q < blk.length; q++) { var d = a - blk[q][0]; if (d >= 0 && d < blk[q][2] * NS) { if (d % NS) return -1; d = d / NS + blk[q][1]; return d < nNode ? d : -1; } } return -1; };
        if (nSeg) {
            var best = -1, bestOk = 0, lim = Math.min(PADS_BIN.maxShift, u8.length - off[60] - nNode * REC[60]);
            var tagOk = function (p) { var h = u8[p + 27], g0 = u8[p + 31]; return (h === 0 || h === 0x0E || h === 0x16) && (g0 === 0 || g0 === 0x17) && (u8[p + 34] | u8[p + 35] << 8) < 0x4000 && i32(p + 36) === 0 && i32(p + 40) === 0; };   // 배선 점 줄의 생김새(가리키는 것 · 넷/핀 · 뒤 빈칸)
            var score = function (sh, n) {
                var ok = 0, tot = 0, geo = 0, so = off[59] + sh, no = off[60] + sh, st = Math.max(1, Math.floor(nSeg / n));
                for (var q = 0; q < nSeg; q += st) {
                    var r = so + q * REC[59]; var ly = i32(r + 20); if (!(i32(r + 12) & 1) || ly < 0 || ly > 64) continue; tot++;
                    var a = nodeIx(i32(r + 4)), b = nodeIx(i32(r + 8)); if (a < 0 || b < 0) continue;
                    if (!tagOk(no + a * REC[60]) || !tagOk(no + b * REC[60])) continue;
                    ok++;
                    var dx = Math.abs(i32(no + a * REC[60]) - i32(no + b * REC[60])), dy = Math.abs(i32(no + a * REC[60] + 4) - i32(no + b * REC[60] + 4)); if (dx < 4 || dy < 4 || Math.abs(dx - dy) < 4) geo++;   // 배선은 거의 곧거나 45° — 줄이 어긋나면 이 비율이 무너진다
                }
                return ok > 2 && ok / tot > 0.5 ? geo * geo / tot : 0;
            };
            // 묶음(구역 62)마다 적힌 줄 수의 합 = 줄 표(구역 64)의 개수 — 어긋난 자리에선 절대 안 맞는다(사내 보드 500여 개로 확인)
            var sumOk = function (sh) { var t = 0, p0 = off[62] + sh + 20, R62 = REC[62]; if (p0 + (cnt[62] - 1) * R62 + 4 > u8.length) return false; for (var q = 0; q < cnt[62]; q++) { var v = i32(p0 + q * R62); if (v < 1 || (t += v) > cnt[64]) return false; } return t === cnt[64]; };
            for (var sh = 0; sh <= lim; sh++) {
                if (cnt[62] && !sumOk(sh)) continue;
                var s1 = score(sh, 2000) + (cnt[62] ? 1 : 0); if (s1 > bestOk) { bestOk = s1; best = sh; }
                if (cnt[62] > 8) break;   // 여러 묶음의 합이 맞으면 그 자리뿐이다
            }
            if (best < 0) fail('align', '배선 표의 자리를 못 맞췄습니다');
            shift = best;
        }

        var out = ['!PADS-POWERPCB-V9.5-METRIC! DESIGN DATABASE ASCII FILE 1.0', '', '*PCB*        GENERAL PARAMETERS OF THE PCB DESIGN', 'UNITS 1', ''];
        var P = function (s) { out.push(s); };
        // ── 글자
        P('*TEXT*'); P('');
        for (i = 0; i < cnt[8]; i++) {
            if (at(8, i, 12) || at(8, i, 13)) continue;   // 부품·치수에 딸린 글자
            var so = at(8, i, 11), sl = at(8, i, 14) >>> 16, tx = so >= 0 && so + sl <= len[9] ? str(off[9] + so, sl) : ''; if (!tx) continue;
            P([X(at(8, i, 2)), Y(at(8, i, 3)), A(at(8, i, 4)), at(8, i, 15) & 255, D(at(8, i, 0)), D(at(8, i, 1)), 'N', 'LEFT', 'DOWN', 0].join(' ')); P('Regular <PADS Stroke Font>'); P(tx);
        }
        // ── 도형(조각 · 꼭짓점 · 원호)
        var pieces = function (it) {
            var q = at(10, it, 19), c = at(10, it, 20), n = at(10, it, 23), res = [];
            for (var z = 0; z < n && q + z < cnt[11]; z++) {
                var nc = at(11, q + z, 1) & 0xffff, code = at(11, q + z, 2);
                var a0 = at(10, it, 21); res.push([PIECE[code & 255] || 'TAG', nc, D(at(11, q + z, 0)), 0, code >> 8 & 255].join(' '));
                for (var y = 0; y < nc && c < cnt[12]; y++, c++) {
                    var ar = at(12, c, 2), ln = D(at(12, c, 0)) + ' ' + D(at(12, c, 1));
                    if (ar >= 0 && (ar += a0) < cnt[13]) { var an = at(13, ar, 4); ln += ' ' + (an << 16 >> 16) + ' ' + (an >> 16) + ' ' + [0, 1, 2, 3].map(function (b) { return D(at(13, ar, b)); }).join(' '); }
                    res.push(ln);
                }
            }
            return res;
        };
        var nets = []; for (i = 0; i < cnt[23]; i++) nets.push(name(23, i, 32, 48));
        P(''); P('*LINES*'); P('');
        var itemName = function (n) { return name(10, n, 0, 40); };
        for (i = 0; i < cnt[10]; i++) { var ty = ITEM[at(10, i, 24)]; if (!ty) continue; var nt = at(10, i, 18); P([itemName(i) || 'DRW' + i, ty, X(at(10, i, 11)), Y(at(10, i, 12)), at(10, i, 23), 0].concat(ty === 'COPPER' && nt >= 0 && nets[nt] ? [nets[nt]] : []).join(' ')); pieces(i).forEach(P); P(''); }
        // ── 패드 스택 · 비아 · 부품 모양(데칼)
        var stack = function (h) {
            var f = []; for (var z = 0; z < 13; z++) f.push(at(4, h, z + (form.corner && z > 3 ? 1 : 0))); var cor = form.corner ? at(4, h, 4) : 0;
            var shp = SHAPE[f[6] >> 8 & 255] || 'R', dr = f[1] > 0 ? [D(f[1])] : [], np = f[8] & 2 ? ['N'] : [], rows = [], nl = f[6] >> 16 & 255;
            var fing = function (c, ln2, of2, an2) { return [A(an2), D(ln2), D(of2)]; };
            rows.push(['-2', D(f[0]), shp].concat(shp === 'OF' ? fing(0, f[2], f[3], f[4]) : shp === 'RF' ? fing(0, f[2], f[3], f[4]).concat([D(cor)]) : shp === 'S' ? [D(cor)] : shp === 'A' ? [D(f[2])] : []).concat(dr.length ? dr : ['0'], f[8] & 8 ? ['P', A(f[11]), D(f[10]), '0'] : [], np).join(' '));
            for (z = 1; z < nl; z++) { var L = f[5] + z - 1; if (L < 0 || L >= cnt[5]) break; var c5 = form.corner ? 1 : 0, cd = at(5, L, 4 + c5), lv = cd & 255, s2 = SHAPE[cd >> 8 & 255] || 'R'; rows.push([lv > 127 ? lv - 256 : lv, D(at(5, L, 0)), s2].concat(s2 === 'OF' || s2 === 'RF' ? [A(at(5, L, 3 + c5)), D(at(5, L, 1)), D(at(5, L, 2))] : s2 === 'S' ? ['0'] : []).join(' ')); }
            return { rows: rows, drill: f[1] };
        };
        var stacksOf = function (d) { var r = []; for (var z = 0; z < at(14, d, 22); z++) { var s0 = at(14, d, 11) + z; if (s0 >= 0 && s0 < cnt[16]) r.push([at(16, s0, 0), at(16, s0, 1)]); } return r; };
        var dName = []; for (i = 0; i < cnt[14]; i++) dName.push(name(14, i, 0, 40));
        // 비아 = 배선 점이 비아로 가리키는 모양(구역 14 앞쪽)
        var partDecal = {}, viaSet = {};
        for (i = 0; i < cnt[22]; i++) partDecal[at(22, i, 19)] = 1;
        for (i = 0; i < nNode; i++) if (at(60, i, 6) >>> 24 === 0x0E) viaSet[at(60, i, 6) & 0xffffff] = 1;
        P('*VIA*  ITEMS'); P('');
        Object.keys(viaSet).forEach(function (d) { if (d >= cnt[14]) return; var s0 = stacksOf(+d)[0]; if (!s0) return; var st = stack(s0[1]); P(dName[d] + ' ' + D(st.drill) + ' ' + st.rows.length); st.rows.forEach(P); P(''); });
        // 핀 이름(A1 · + − · A C …)은 부품 형식마다 있다(같은 모양이라도 다르다)
        var tStart = [0]; for (i = 0; i < cnt[17]; i++) tStart.push(tStart[i] + Math.max(0, at(17, i, 11)));   // 이름 표는 형식 순서대로 이어 붙어 있다
        var tNames = function (t) { var n = at(17, t, 11), s0 = tStart[t], r = []; if (n > 0 && s0 >= 0) for (var z = 0; z < n && s0 + z < cnt[21]; z++) r.push(str(off[21] + (s0 + z) * REC[21], REC[21])); return r; };
        var tPins = {}, typeOf = [], refs = [];
        for (i = 0; i < cnt[22]; i++) { refs.push(name(22, i, 0, 16)); typeOf.push(at(22, i, 18)); if (typeOf[i] >= 0 && typeOf[i] < cnt[17] && !tPins[typeOf[i]]) tPins[typeOf[i]] = tNames(typeOf[i]); }
        var tName = function (t) { return (t >= 0 && t < cnt[17] && name(17, t, 0, 40) || 'T').replace(/@/g, '_'); };
        P('*PARTDECAL*  ITEMS'); P('');
        Object.keys(partDecal).forEach(function (d) {
            d = +d; if (d < 0 || d >= cnt[14]) return;
            var it = at(14, d, 19), nt2 = at(14, d, 18), st2 = stacksOf(d), pcs = it >= 0 && it < cnt[10] && at(10, it, 24) === 2 ? pieces(it) : [];
            P([dName[d], 'M', 0, 0, pcs.length ? at(10, it, 23) : 0, nt2, st2.length, 0, 0].join(' ')); pcs.forEach(P);
            for (var z = 0; z < nt2; z++) { var t = at(14, d, 17) + z; P('T' + D(at(15, t, 0)) + ' ' + D(at(15, t, 1)) + ' ' + D(at(15, t, 2)) + ' ' + D(at(15, t, 3)) + ' ' + (z + 1)); }
            st2.forEach(function (s0) { var s3 = stack(s0[1]); P('PAD ' + s0[0] + ' ' + s3.rows.length); s3.rows.forEach(P); }); P('');
        });
        P('*PARTTYPE*'); P('');
        Object.keys(tPins).forEach(function (t) { var nn = tPins[t]; P(tName(+t) + ' X UND 0 0 ' + nn.length + ' 0 Y'); for (var z = 0; z < nn.length; z += 12) P(nn.slice(z, z + 12).join(' ')); P(''); });
        // ── 부품 배치
        P('*PART*'); P('');
        for (i = 0; i < cnt[22]; i++) if (refs[i]) P([refs[i], tName(typeOf[i]) + '@' + (dName[at(22, i, 19)] || ''), X(at(22, i, 4)), Y(at(22, i, 5)), A(at(22, i, 6)), 'U', at(22, i, 7) & 1 ? 'M' : 'N', 0, -1, 0, -1, 0].join(' '));
        // ── 넷: 연결 표의 사슬 끝이 넷 번호다
        var pinNet = {}, netPairs = nets.map(function () { return []; }), netOf = [], pinNm = function (p, n) { return refs[p] + '.' + ((tPins[typeOf[p]] || [])[n - 1] || n); };
        var chase = function (c) { var path = []; while (c >= 0 && c < cnt[24] && netOf[c] == null && path.length <= cnt[24]) { path.push(c); var nx = at(24, c, 12); if (nx < 0) { netOf[c] = -nx - 1; break; } c = nx; } var v = netOf[c]; path.forEach(function (z) { netOf[z] = v; }); return v; };
        for (i = 0; i < cnt[24]; i++) {
            var nw = chase(i), p1 = at(24, i, 6), p2 = at(24, i, 7); if (nw == null || !nets[nw] || !(p1 >= 0 && p1 < refs.length && p2 >= 0 && p2 < refs.length)) continue;
            netPairs[nw].push(pinNm(p1, at(24, i, 8)) + ' ' + pinNm(p2, at(24, i, 9))); pinNet[p1 + '.' + at(24, i, 8)] = nw; pinNet[p2 + '.' + at(24, i, 9)] = nw;
        }
        // ── 배선: 조각(양 끝 점·층) + 묶음(실제 꺾인 길·폭). 묶음의 양 끝 = 조각의 양 끝
        var par = new Int32Array(nNode), find = function (a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
        for (i = 0; i < nNode; i++) par[i] = i;
        var dead = function (q) { return (at(60, q, 8) & 255) === 4; };   // 상태 끝 바이트 4 = 지운 흔적(파일엔 남아 있다)
        var edges = [], map = new Map(), R0 = 40, key = function (x, y) { return x * 4194304 + y; };
        for (i = 0; i < nSeg; i++) {
            if (!(at(59, i, 3) & 1)) continue; var na = nodeIx(at(59, i, 1)), nb = nodeIx(at(59, i, 2)), ly = at(59, i, 5); if (na < 0 || nb < 0 || ly < 0 || ly > 64) continue;
            var ed = { a: na, b: nb, l: ly, w: at(59, i, 4) * 2, used: false, dead: dead(na) || dead(nb), ax: at(60, na, 0), ay: at(60, na, 1), bx: at(60, nb, 0), by: at(60, nb, 1) }; edges.push(ed); if (!ed.dead) par[find(na)] = find(nb);
            var kk = key(Math.round(ed.ax / R0), Math.round(ed.ay / R0)), k2 = key(Math.round(ed.bx / R0), Math.round(ed.by / R0));
            [kk, k2].forEach(function (z, zi) { if (zi && k2 === kk) return; var v = map.get(z); if (!v) map.set(z, v = []); v.push(ed); });
        }
        var near = function (x1, y1, x2, y2) { return Math.abs(x1 - x2) <= 60 && Math.abs(y1 - y2) <= 60; };
        var lookup = function (x1, y1, x2, y2) {
            var r = [], cx = Math.round(x1 / R0), cy = Math.round(y1 / R0);
            for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) (map.get(key(cx + dx, cy + dy)) || []).forEach(function (e) { if ((near(e.ax, e.ay, x1, y1) && near(e.bx, e.by, x2, y2)) || (near(e.bx, e.by, x1, y1) && near(e.ax, e.ay, x2, y2))) if (r.indexOf(e) < 0) r.push(e); });
            return r;
        };
        var bundles = [], ro = 0, lost = 0;
        for (i = 0; i < cnt[62]; i++) {
            var fl = at(62, i, 4), nr = at(62, i, 5), rows = []; if (nr < 1 || ro + nr > cnt[64]) break; for (k = 0; k < nr; k++) rows.push([at(64, ro + k, 0), at(64, ro + k, 1), at(64, ro + k, 2)]); ro += nr;
            if (fl & 4096 || !nr) continue;   // 배선이 아닌 테두리
            var arc = !!(fl & 256), f0 = rows[0], fz = rows[nr - 1], e1 = [f0[0], f0[1]], e2 = arc ? [fz[0], fz[1]] : [fz[2], fz[1]], c2 = [];
            lookup(e1[0], e1[1], e2[0], e2[1]).forEach(function (e) { c2.push({ e: e, sw: 0 }); });
            lookup(e1[1], e1[0], e2[1], e2[0]).forEach(function (e) { if (!c2.some(function (z) { return z.e === e; })) c2.push({ e: e, sw: 1 }); });
            if (!c2.length) { lost++; continue; }
            bundles.push({ rows: rows, arc: arc, w: at(62, i, 1) * 4, c: c2 });
        }
        if (i < cnt[62] || ro !== cnt[64]) fail('route', '배선 줄 수가 맞지 않습니다');
        if (bundles.length + lost && lost / (bundles.length + lost) > 1 - PADS_BIN.minLineOk) fail('route', '배선이 맞물리지 않습니다');
        // 같은 두 점을 여러 층이 잇는 곳 — 묶음은 층 순서로 적혀 있으니 앞뒤 사이의 층을 고른다
        var uniq = function (b) { var l = b.c[0].e.l; return b.c.every(function (z) { return z.e.l === l; }) ? l : -1; }, nxt = [], m = 99;
        for (i = bundles.length - 1; i >= 0; i--) { var u = uniq(bundles[i]); if (u >= 0) m = u; nxt[i] = m; }
        var byNet = nets.map(function () { return []; }), last = 0;
        bundles.forEach(function (b, q) {
            var c3 = b.c.filter(function (z) { return z.e.l >= last && z.e.l <= nxt[q]; }); if (!c3.length) c3 = b.c;
            var lv9 = c3.filter(function (z) { return !z.e.dead; }); if (lv9.length) c3 = lv9; var fr = c3.filter(function (z) { return !z.e.used; }); if (fr.length) c3 = fr; c3.sort(function (x, y) { return x.e.l - y.e.l; });
            var h = c3[0], u2 = uniq(b); if (u2 >= 0) last = Math.max(last, u2); h.e.used = true; b.e = h.e; b.sw = h.sw;
        });
        // 넷: 점에 적힌 넷 → 이어진 무리 전체
        var gNet = {}, vias = [];
        for (i = 0; i < nNode; i++) {
            if (dead(i)) continue;
            var a6 = at(60, i, 6), a7 = at(60, i, 7), nid = a7 >>> 24 === 0x17 ? a7 & 0xffffff : a6 >>> 24 === 0x16 ? pinNet[(a6 & 0xffffff) + '.' + a7] : null;
            if (nid != null && nets[nid]) { var gr = find(i); if (gNet[gr] == null) gNet[gr] = nid; }
            if (a6 >>> 24 === 0x0E && a7 >>> 24 === 0x17 && nets[a7 & 0xffffff]) vias.push([a7 & 0xffffff, at(60, i, 0), at(60, i, 1), dName[a6 & 0xffffff]]);
        }
        var put = function (e, ln) { if (e.dead) return; var g2 = gNet[find(e.a)]; if (g2 == null) return; byNet[g2].push.apply(byNet[g2], ln.concat([''])); };
        bundles.forEach(function (b) {
            var pt = function (p, q) { return b.sw ? X(q) + ' ' + Y(p) : X(p) + ' ' + Y(q); }, tl = ' ' + (b.e.l + 1) + ' ' + D(b.w) + ' 0', ln = [], r = b.rows;
            if (b.arc && r.length >= 4) {
                // 시작 · 원의 범위(작은 쪽 + 시작각) · 원의 범위(큰 쪽 + 벌어진 각) · 끝. 축이 뒤집힌 층은 도는 방향도 반대
                var da = r[2][2] * (b.sw ? 1 : -1), cx = (r[1][0] + r[2][0]) / 2, cy = (r[1][1] + r[2][1]) / 2;
                ln = [pt(r[0][0], r[0][1]) + tl, pt(cx, cy) + tl + ' ' + (da > 0 ? 'CCW' : 'CW'), pt(r[3][0], r[3][1]) + tl];
            } else r.forEach(function (z) { ln.push(pt(z[0], z[1]) + tl); if (z[2] !== z[0]) ln.push(pt(z[2], z[1]) + tl); });
            put(b.e, ln);
        });
        vias.forEach(function (v) { byNet[v[0]].push(X(v[1]) + ' ' + Y(v[2]) + ' 0 0.1 0 ' + v[3], ''); });
        P(''); P('*ROUTE*'); P('');
        nets.forEach(function (n, q) { if (!n || (!netPairs[q].length && !byNet[q].length)) return; P('*SIGNAL* ' + n + ' 0 -2'); netPairs[q].forEach(P); P(''); byNet[q].forEach(P); });
        // ── 동박 면
        P('*POUR*       POUR ITEMS'); P('');
        var base52 = off[52] + shift, pn = [], pu = function (r, f) { return at(52, r, f); }, own = function (r, f) { var v = pu(r, f), g3 = 0; while (v >= 0 && v < cnt[52] && g3++ < cnt[52]) v = pu(v, f); return v < 0 ? -v - 1 : -1; };
        for (i = 0; i < cnt[52]; i++) pn.push(str(base52 + 88 * i + 70, 18).replace(/\s+/g, '_'));
        var kindOf = function (r) { var f = u8[base52 + 88 * r + 68], q = pu(r, 0); return f & 32 ? 'POUROUT' : f & 8 ? 'HATOUT' : q >= 0 && q < cnt[53] && (at(53, q, 3) & 255) === 52 ? 'PADTHERM' : 'VOIDOUT'; };
        for (i = 0; i < cnt[52]; i++) {
            var kd = kindOf(i), q0 = pu(i, 0), c0 = pu(i, 1), a1 = pu(i, 2), np = pu(i, 16), bx = pu(i, 6), by = pu(i, 7), ow = kd === 'POUROUT' ? i : own(i, kd === 'HATOUT' ? 4 : kd === 'VOIDOUT' ? 3 : 5), nid2 = kd === 'POUROUT' ? pu(i, 3) : -1;
            if (kd === 'PADTHERM' && ow >= 0 && ow < cnt[52] && kindOf(ow) === 'HATOUT') ow = own(ow, 4);
            var abs = kd !== 'POUROUT'; if (ow < 0 || ow >= cnt[52] || np < 1 || np > 64) continue;
            P([pn[i], kd, abs ? f6(-OX / S) : X(bx), abs ? f6(-OY / S) : Y(by), np, 0, pn[ow], nets[nid2] || (kd === 'PADTHERM' ? '0' : '')].join(' '));
            for (k = 0; k < np; k++, q0++) {
                var nc2 = at(53, q0, 0), cd2 = at(53, q0, 3), pr = [], na2 = 0;
                for (var y2 = 0; y2 < nc2; y2++, c0++) { pr.push(D(at(54, c0, 0)) + ' ' + D(at(54, c0, 1))); while (kd !== 'PADTHERM' && a1 < cnt[55] && at(55, a1, 2) === y2 && na2 < at(53, q0, 1)) { var an2 = at(55, a1, 3); pr.push(D(at(55, a1, 0)) + ' ' + D(at(55, a1, 1)) + ' ' + (an2 << 16 >> 16) + ' ' + (an2 >> 16)); a1++; na2++; } }
                P([{ 50: 'POLY', 51: 'CIRCLE', 52: 'SEG' }[cd2 & 255] || 'POLY', nc2, na2, D(at(53, q0, 2)), cd2 >> 8 & 255].join(' ')); pr.forEach(P);
            }
            P('');
        }
        P('*END*     OF ASCII OUTPUT FILE');
        // ── 검산: 배선 점 표에 따로 적힌 핀 자리 = 부품 배치 + 데칼로 셈한 핀 자리
        var okP = 0, totP = 0;
        for (i = 0; i < nNode; i++) {
            var b6 = at(60, i, 6), p9 = at(60, i, 7); if (b6 >>> 24 !== 0x16 || dead(i) || p9 < 1 || p9 > 5000) continue; b6 &= 0xffffff; if (b6 >= cnt[22]) continue;
            var d9 = at(22, b6, 19); if (d9 < 0 || d9 >= cnt[14] || p9 > at(14, d9, 18)) continue;
            var t9 = at(14, d9, 17) + p9 - 1, mir = at(22, b6, 7) & 1, an9 = at(22, b6, 6) / PADS_BIN.degScale * Math.PI / 180 * (mir ? -1 : 1), lx = at(15, t9, 0) * (mir ? -1 : 1), ly9 = at(15, t9, 1);
            totP++; if (Math.hypot(at(22, b6, 4) + lx * Math.cos(an9) - ly9 * Math.sin(an9) - at(60, i, 0), at(22, b6, 5) + lx * Math.sin(an9) + ly9 * Math.cos(an9) - at(60, i, 1)) < 0.02 * S) okP++;
        }
        if (totP && okP / totP < PADS_BIN.minPinOk) fail('pins', '부품 핀 자리가 맞지 않습니다(' + okP + '/' + totP + ')');
        window._padsBinLast = { version: ver, shift: shift, pins: okP + '/' + totP, lines: bundles.length, lost: lost, of: cnt[62] };
        return out.join('\n');
    };
})();
