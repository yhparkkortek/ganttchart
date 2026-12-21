// 🧱 규격 부품의 진짜 모양 — 저절로 (2026-12-16 사용자 요청 "여전히 3D 부품은 정확하게 안 올라오는데 개선 방법 더 찾아줘")
//   칩 저항·콘덴서·SOT·SOIC·QFP·QFN·전해 콘덴서처럼 **규격이 정해진** 패키지는 KiCad 공식 3D 라이브러리(공개, CC-BY-SA + 설계 사용 예외)에 그 모양이 있다.
//   올리지 않아도 3D 화면을 열 때 받아서 상자 대신 세운다. 커넥터·잭·코일처럼 제조사마다 다른 것은 손대지 않는다 — 그건 3D 파일 등록(js/124·125).
//   · 고르는 법: 핀 수·간격·이름으로 후보를 추리고, **모형의 다리가 이 보드의 패드 위에 실제로 앉는지** 재서 맞을 때만 쓴다(안 맞으면 상자 그대로).
//   · 방향도 그때 정한다 — 네 방향 가운데 다리가 가장 잘 맞는 쪽, 같으면 1번 핀이 KiCad 규칙(왼쪽 위)과 맞는 쪽.
//   · 치수의 출처(규격 최대·BOM)는 그대로 둔다 — 모양만 바뀐다. 어림이던 것만 맞은 모형의 크기로 '규격'이 된다. 사람이 등록한 3D 가 늘 먼저다. 끄기 `gantt_pcb_std3d_off=1`.
(function () {
    'use strict';
    var P = window.PCB_STD3D = window.PCB_STD3D || {
        raw: 'https://raw.githubusercontent.com/KiCad/kicad-packages3D/', index: 'assets/pcb-std3d.json', cache: 'pcb-std3d-v1',
        tries: 5,            // 부품 하나에 받아 볼 후보 수
        pinMean: 0.4, pinMax: 0.8, footMax: 1.5,   // 패드 가운데 → 가장 가까운 다리(평균·최대) · 다리 → 가장 가까운 패드(최대) mm
        chip: { '0603': '0201_0603', '1005': '0402_1005', '1608': '0603_1608', '2012': '0805_2012', '3216': '1206_3216', '3225': '1210_3225', '4532': '1812_4532', '5025': '2010_5025', '6332': '2512_6332' },
        // 칩의 종류 — BOM 내역 앞머리 먼저, 없으면 부품 번호 앞글자
        chipOf: [{ re: '^\\s*LED', d: 'LED_SMD', p: 'LED' }, { re: '^\\s*(RES|R-?NET)', d: 'Resistor_SMD', p: 'R' }, { re: '^\\s*(MLCC|CAP)', d: 'Capacitor_SMD', p: 'C' }, { re: '^\\s*(BEAD|INDU|FLT|COIL|FUSE)', d: 'Inductor_SMD', p: 'L' }],
        refOf: { R: ['Resistor_SMD', 'R'], C: ['Capacitor_SMD', 'C'], L: ['Inductor_SMD', 'L'], FB: ['Inductor_SMD', 'L'], LED: ['LED_SMD', 'LED'] },
        two: [['SOD-?123', 'D_SOD-123'], ['SOD-?323', 'D_SOD-323'], ['SOD-?523', 'D_SOD-523'], ['DO-?214AC|\\bSMA\\b', 'D_SMA'], ['DO-?214AA|\\bSMB\\b', 'D_SMB'], ['DO-?214AB|\\bSMC\\b', 'D_SMC']],
        // 핀 수 → SOT 류(이름에 핀 수·크기가 안 적혀 있다)
        sot: { 3: ['SOT-23', 'SOT-323_SC-70', 'SC-59', 'TO-252-2', 'TO-263-2'], 4: ['SOT-223', 'SOT-143', 'SOT-89-3'], 5: ['SOT-23-5', 'SOT-353_SC-70-5', 'SOT-553'], 6: ['SOT-23-6', 'SOT-363_SC-70-6', 'SOT-563', 'SOT-666'], 8: ['SOT-23-8'] },
        // 이름에 핀 수·몸체·간격이 적힌 것 — over: 몸체 폭보다 패드 줄 사이가 얼마나 넓은가(대략)
        fam: [{ d: 'Package_SO', re: 'SOIC|SOP|\\bSO-?\\d', over: 1.5, so: 1 }, { d: 'Package_QFP', re: 'QFP', over: 1.5 }, { d: 'Package_DFN_QFN', re: 'QFN|DFN|MLF|LCC', over: -0.2 }, { d: 'Package_SON', re: 'SON', over: -0.2 }],
        dot: '#b9b8ae',      // 1번 핀 점 색
        not: '^\\s*(CON|JACK|SWC|SW\\b|X-?TAL|PCB|SOCKET)'
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };
    var idx = null, models = {};   // 이름 → { mm:[[color, Float32Array 삼각형]…], feet, h } | null
    var getText = async function (url) {   // 한 번 받은 것은 이 브라우저에 남긴다
        var c = null; try { c = window.caches ? await window.caches.open(P.cache) : null; var h = c && await c.match(url); if (h) return await h.text(); } catch (e) { c = null; }
        var r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
        if (c) { try { await c.put(url, r.clone()); } catch (e) { /* 자리가 없으면 다음에 다시 받는다 */ } }
        return await r.text();
    };
    // ── KiCad .wrl(StepUp 내보내기) → 색마다 삼각형(mm). 1 = 0.1 인치. 원점 = 풋프린트 가운데, 바닥 = 판 면 ──
    window._pcbWrlParse = function (text) {
        var mats = {}, out = {}, m, re = /DEF\s+(\S+)\s+Material\s*\{([^}]*)\}/g, K = 2.54;
        while ((m = re.exec(text))) { var dc = /diffuseColor\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)/.exec(m[2]); mats[m[1]] = dc ? '#' + [1, 2, 3].map(function (i) { return ('0' + Math.round(Math.min(1, Math.max(0, +dc[i])) * 255).toString(16)).slice(-2); }).join('') : '#888888'; }
        var rs = /coordIndex\s*\[([^\]]*)\][\s\S]*?point\s*\[([^\]]*)\][\s\S]*?material\s+USE\s+([^\s}]+)/g;
        while ((m = rs.exec(text))) {
            var pt = m[2].trim().split(/[\s,]+/).map(Number), ix = m[1].split(/[\s,]+/).filter(Boolean).map(Number), c = mats[m[3]] || '#888888', a = out[c] || (out[c] = []), f = [];
            ix.forEach(function (i) {
                if (i >= 0) { f.push(i); return; }
                for (var k = 1; k + 1 < f.length; k++) [f[0], f[k], f[k + 1]].forEach(function (q) { a.push(pt[q * 3] * K, pt[q * 3 + 1] * K, pt[q * 3 + 2] * K); });
                f = [];
            });
        }
        var mm = Object.keys(out).filter(function (c) { return out[c].length; }).map(function (c) { return [c, new Float32Array(out[c])]; }); if (!mm.length) return null;
        var lo = 1e9, hi = -1e9, seen = {}, feet = [];
        mm.forEach(function (x) { for (var i = 2; i < x[1].length; i += 3) { if (x[1][i] < lo) lo = x[1][i]; if (x[1][i] > hi) hi = x[1][i]; } });
        var foot = function (x, y) { var k = Math.round(x * 8) + ',' + Math.round(y * 8); if (!seen[k]) { seen[k] = 1; feet.push([x, y]); } };
        mm.forEach(function (x) { var v = x[1]; for (var i = 0; i < v.length; i += 9) {   // 바닥에 닿은 면 — 꼭짓점은 모서리에만 있어 변·가운데도 넣는다
            if (Math.max(v[i + 2], v[i + 5], v[i + 8]) > lo + 0.04) continue;
            for (var k = 0; k < 3; k++) { var a = i + k * 3, b = i + (k + 1) % 3 * 3; foot(v[a], v[a + 1]); foot((v[a] + v[b]) / 2, (v[a + 1] + v[b + 1]) / 2); } foot((v[i] + v[i + 3] + v[i + 6]) / 3, (v[i + 1] + v[i + 4] + v[i + 7]) / 3);
        } });
        var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; mm.forEach(function (x) { for (var i = 0; i < x[1].length; i += 3) { x0 = Math.min(x0, x[1][i]); x1 = Math.max(x1, x[1][i]); y0 = Math.min(y0, x[1][i + 1]); y1 = Math.max(y1, x[1][i + 1]); } });
        return isFinite(lo) && isFinite(hi) ? { mm: mm, feet: feet, lo: lo, h: hi, l: Math.max(x1 - x0, y1 - y0), w: Math.min(x1 - x0, y1 - y0) } : null;
    };
    // 후보 이름들 — part { foot, val, ref, pins:[{n,x,y}] }, desc = BOM 내역, dim = js/122 치수. 이름은 '폴더/이름'
    window._pcbStdNames = function (ix, part, desc, dim) {
        var D = ix.dirs, has = function (d, n) { return (D[d] || []).indexOf(n) >= 0 ? [d + '/' + n] : []; }, txt = String(desc || '') + ' ' + part.foot + ' ' + part.val, pins = part.pins, n = pins.length, out = [];
        if (n < 2 || new RegExp(P.not, 'i').test(desc || '')) return out;
        if (!desc && /^(J|CN|CON|SW|X|Y|TP|MH|FM)\d/i.test(part.ref)) return out;
        var xs = pins.map(function (p) { return p.x; }), ys = pins.map(function (p) { return p.y; }), W = Math.max.apply(null, xs) - Math.min.apply(null, xs), H = Math.max.apply(null, ys) - Math.min.apply(null, ys);
        if (n === 2) {
            if (dim && dim.can === 'smd') { var best = null; (D.Capacitor_SMD || []).forEach(function (x) { var m = /^CP_Elec_([\d.]+)x([\d.]+)$/.exec(x); if (!m || Math.abs(+m[1] - dim.dia) > 0.05) return; var e = Math.abs(+m[2] - (dim.h || 5.4)); if (e < 0.7 && (!best || e < best[0])) best = [e, x]; }); return best ? ['Capacitor_SMD/' + best[1]] : out; }
            if (dim && dim.can) return out;
            P.two.forEach(function (t) { if (new RegExp(t[0], 'i').test(txt)) out = out.concat(has('Diode_SMD', t[1])); }); if (out.length) return out;
            var cm = /(?:^|[,_ ])(0603|1005|1608|2012|3216|3225|4532|5025|6332)(?=[,_ ]|$)/.exec(String(desc || '')) || /(?:^|[^\d])(1005|1608|2012|3216|3225|4532|5025|6332)/.exec(part.foot + ' ' + part.val); if (!cm) return out;
            var ty = P.chipOf.filter(function (c) { return new RegExp(c.re, 'i').test(desc || ''); })[0], rf = !desc && P.refOf[(/^[A-Z]+/i.exec(part.ref) || [''])[0].toUpperCase()];
            return ty ? has(ty.d, ty.p + '_' + P.chip[cm[1]] + 'Metric') : rf ? has(rf[0], rf[1] + '_' + P.chip[cm[1]] + 'Metric') : out;
        }
        var pit = 1e9; for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) { var d = Math.hypot(xs[i] - xs[j], ys[i] - ys[j]); if (d > 0.1 && d < pit) pit = d; }
        (P.sot[n] || []).forEach(function (x) { out = out.concat(has('Package_TO_SOT_SMD', x)); });
        var lst = []; P.fam.forEach(function (f) {
            (D[f.d] || []).forEach(function (x) {
                var m = /-(\d+)(-1EP)?_([\d.]+)x([\d.]+)mm_P(?:itch)?([\d.]+)mm/.exec(x); if (!m || !(+m[1] === n || (m[2] && +m[1] === n - 1) || (!m[2] && +m[1] === n - 1)) || Math.abs(+m[5] - pit) > 0.04) return;
                var a = +m[3], b = +m[4], e;
                if (f.so) e = Math.min(Math.abs(a + f.over - W) + Math.max(0, H - b), Math.abs(a + f.over - H) + Math.max(0, W - b));
                else e = Math.min(Math.abs(a + f.over - W) + Math.abs(b + f.over - H), Math.abs(a + f.over - H) + Math.abs(b + f.over - W));
                if (dim && dim.xy === 'bom' && dim.l) e += Math.abs(Math.max(a, b) - dim.l) + Math.abs(Math.min(a, b) - dim.w);
                lst.push([e + (new RegExp(f.re, 'i').test(txt) ? 0 : 0.6) + (m[2] && +m[1] === n ? 0.1 : 0), f.d + '/' + x]);
            });
        });
        lst.sort(function (p, q) { return p[0] - q[0]; });
        return (n > 6 || /SO-?\d|SOP|DFN|QFN|SON/i.test(txt) ? lst.slice(0, P.tries).map(function (x) { return x[1]; }).concat(out) : out.concat(lst.slice(0, 2).map(function (x) { return x[1]; }))).slice(0, P.tries + 1);
    };
    // 다리가 패드에 앉는가 — 판 좌표의 패드와 네 방향으로 대 본다. → { e, a:각도(도) } | null. 아랫면은 좌우로 뒤집힌 모형
    window._pcbStdFit = function (md, part) {
        var n = part.pins.length, f = part.side === 'b' ? -1 : 1, P0 = part.pins.map(function (p) { return [p.x - part.mx, p.y - part.my]; }), span = 0.2; P0.forEach(function (p) { span = Math.max(span, Math.hypot(p[0], p[1])); });
        var two = n === 2 ? span : 0;   // 2핀은 단자가 몸통 전체라 크기에 견줘 본다
        var ep = n > 3 && n % 2 ? P0.map(function (p, i) { return Math.hypot(p[0], p[1]) < span * 0.25 ? i : -1; }).filter(function (i) { return i >= 0; }) : [], one = part.pins.map(function (p) { return String(p.n); }).indexOf('1'), best = null;
        for (var k = 0; k < 4; k++) {
            var a = (part.hasRot ? part.ori || 0 : 0) + k * 90, t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), ft = md.feet.map(function (q) { var x = q[0] * f; return [x * c - q[1] * s, x * s + q[1] * c]; });
            var near = function (p, L) { var d = 1e9; for (var i = 0; i < L.length; i++) { var z = Math.hypot(p[0] - L[i][0], p[1] - L[i][1]); if (z < d) d = z; } return d; };
            var sum = 0, mx = 0, cnt = 0; P0.forEach(function (p, i) { if (ep.indexOf(i) >= 0) return; var d = near(p, ft); sum += d; cnt++; if (d > mx) mx = d; });
            var bk = 0; ft.forEach(function (q) { if (ep.length && Math.hypot(q[0], q[1]) < span * 0.6) return; var d = near(q, P0); if (d > bk) bk = d; });
            if (sum / cnt > Math.max(P.pinMean, two * 0.45) || mx > Math.max(P.pinMax, two * 0.6) || bk > Math.max(P.footMax, two * 1.3)) continue;
            var e = sum / cnt; if (one >= 0) { var ex = -f * 0.7, ey = n === 2 ? 0 : 0.7, u = P0[one]; e += 0.02 * Math.hypot(u[0] / span - (ex * c - ey * s), u[1] / span - (ex * s + ey * c)); }
            if (!best || e < best.e - 1e-6) best = { e: e, a: a };
        }
        return best;
    };
    // 후보 가운데 고르기 — 이름(내역·데칼)에 적힌 패키지 먼저, 앞 후보(더 흔한 것)가 이기고 뒤 후보는 뚜렷이 더 맞을 때만
    window._pcbStdPick = function (cands, part, desc) {   // cands [{name, md}]
        var flat = function (s) { return String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''); }, txt = flat(String(desc || '') + ' ' + part.foot + ' ' + part.val), best = null;
        cands.forEach(function (c) {
            var f = c.md && window._pcbStdFit(c.md, part); if (!f) return;
            var fam = /^Package_TO_SOT/.test(c.name), e = f.e - (txt.indexOf(flat(c.name.split('/')[1].split('_')[0])) >= 0 ? 0.2 : 0); if (!best || e < best.e - (fam ? 0.15 : 0.05)) best = { e: e, f: f, name: c.name, md: c.md };
        });
        return best;
    };
    // 패드 자리 → 다리 달린 몸체(판 좌표, 가운데 원점). 핀이 네 변이나 두 변에 줄지어 있을 때만
    window._pcbLeadBody = function (q, p, h) {
        var P0 = Object.keys(q.pins || {}).filter(function (k) { return q.pins[k].x != null; }).map(function (k) { return [q.pins[k].x - p.mx, q.pins[k].y - p.my]; }); if (P0.length < 14) return null;
        var X = 0, Y = 0; P0.forEach(function (v) { X = Math.max(X, Math.abs(v[0])); Y = Math.max(Y, Math.abs(v[1])); });
        var L = [], R = [], T0 = [], B = [], odd = 0; P0.forEach(function (v) { var a = X - Math.abs(v[0]), b = Y - Math.abs(v[1]); if (a < 0.4 && a <= b) (v[0] > 0 ? R : L).push(v); else if (b < 0.4) (v[1] > 0 ? T0 : B).push(v); else odd++; }); if (odd > 1) return null;   // BGA 등은 그대로
        var sx = L.length && R.length, sy = T0.length && B.length; if (!sx && !sy) return null;
        var pit = 9; [L, R, T0, B].forEach(function (s, i) { var c = s.map(function (v) { return v[i < 2 ? 1 : 0]; }).sort(function (a, b) { return a - b; }); for (var k = 1; k < c.length; k++) if (c[k] - c[k - 1] > 0.1) pit = Math.min(pit, c[k] - c[k - 1]); }); if (pit > 1.5) return null;
        var H = h > 0.6 ? h : 1.6, bx = sx ? X - 0.85 : X + pit, by = sy ? Y - 0.85 : Y + pit, w = pit * 0.28, f = p.side === 'b' ? -1 : 1, body = [], lead = [], boxes = [];   // boxes = 📦 STEP 용 상자(모형 좌표) [x0,y0,z0,x1,y1,z1,다리?]
        var box = function (A, x0, y0, z0, x1, y1, z1) { boxes.push([x0, y0, z0, x1, y1, z1, A === lead ? 1 : 0]); var v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]; [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].forEach(function (t) { t.forEach(function (i) { A.push(v[i][0], v[i][1], v[i][2]); }); }); };
        box(body, -bx, -by, 0.1, bx, by, H);
        [[L, 0, -1], [R, 0, 1], [B, 1, -1], [T0, 1, 1]].forEach(function (s) { s[0].forEach(function (v) {
            var c = v[1 - s[1]] * (s[1] ? f : 1), e = s[1] ? by : bx, o = (s[1] ? Y : X) + 0.25, u = function (a0, a1, z0, z1) { var lo = Math.min(a0 * s[2], a1 * s[2]), hi = Math.max(a0 * s[2], a1 * s[2]); if (s[1]) box(lead, c - w, lo, z0, c + w, hi, z1); else box(lead, lo, c - w, z0, hi, c + w, z1); };
            u(e, e + 0.3, H * 0.45, H * 0.45 + 0.13); u(e + 0.2, e + 0.33, 0, H * 0.45 + 0.13); u(e + 0.2, o, 0, 0.13);
        }); });
        return { mm: [['#26272a', new Float32Array(body)], ['#d2d1c7', new Float32Array(lead)]], feet: [], h: H, boxes: boxes };
    };
    // ● 1번 핀 점 — 모형에 표시가 없을 때(앱이 세운 IC·SOT 류) 윗면의 1번 핀 쪽에 찍는다. x,y = 모형 좌표의 1번 핀
    window._pcbPin1Dot = function (md, x, y) {
        var b = [1e9, 1e9, -1e9, -1e9], has = false; md.mm.forEach(function (q) {
            var v = q[1], c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (var i = 0; i < v.length; i++) { c[i % 3] = Math.min(c[i % 3], v[i]); c[i % 3 + 3] = Math.max(c[i % 3 + 3], v[i]); if (i % 3 === 2 && v[i] > md.h - 0.02) { b = [Math.min(b[0], v[i - 2]), Math.min(b[1], v[i - 1]), Math.max(b[2], v[i - 2]), Math.max(b[3], v[i - 1])]; } }
            if (c[2] > md.h * 0.6 && Math.max(c[3] - c[0], c[4] - c[1]) < (md.l || 1e9) * 0.45) has = true;   // 이미 점이 있다
        });
        var w = b[2] - b[0], h = b[3] - b[1], s = Math.min(w, h); if (has || !(s > 0.5)) return md;
        var r = Math.max(0.1, Math.min(0.5, s * 0.06)), g = Math.min(s * 0.3, r * 2.2), px = Math.max(b[0] + g, Math.min(b[2] - g, x)), py = Math.max(b[1] + g, Math.min(b[3] - g, y)), z = md.h + 0.01, a = [];
        for (var k = 0; k < 20; k++) { var t = k * Math.PI / 10, u = (k + 1) * Math.PI / 10; a.push(px, py, z, px + r * Math.cos(t), py + r * Math.sin(t), z, px + r * Math.cos(u), py + r * Math.sin(u), z); }
        var o = {}; Object.keys(md).forEach(function (n) { if (n !== 'geo') o[n] = md[n]; }); o.mm = md.mm.concat([[P.dot, new Float32Array(a)]]); return o;
    };
    var model = function (name) {
        if (models[name] === undefined) models[name] = (async function () { try { var i = name.indexOf('/'); return window._pcbWrlParse(await getText(P.raw + idx.sha + '/' + name.slice(0, i) + '.3dshapes/' + encodeURIComponent(name.slice(i + 1)) + '.wrl')); } catch (e) { return null; } })();
        return models[name];
    };
    var basis = function (a, side) { var t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), f = side === 'b' ? -1 : 1; return { x: [c * f, s * f, 0], y: [-s, c, 0], z: [0, 0, f] }; };
    /** 3D 화면(js/115 mount)의 상자를 규격 모양으로 — info = 보드 자료(부품마다 pins·padList). 바꾼 부품 수를 돌려준다 */
    window._pcbStd3d = async function (m, info) {
        try { if (localStorage.getItem('gantt_pcb_std3d_off') === '1') return 0; } catch (e) { /* 무시 */ }
        if (!idx) { var r0 = await fetch(P.index); if (!r0.ok) throw new Error('HTTP ' + r0.status); idx = await r0.json(); }
        var T = null, got = m.std = {}, by = {}, THREE_OF = function () { return T || (T = { Geo: m.meshes[0].geometry.constructor }); };
        if (!m.meshes.length) return 0;
        m.meshes.forEach(function (o) {
            var u = o.userData, p = u.part, q = (info.parts || {})[p.ref]; if (!q || u.mark || u.conn || (u.box && u.box.m3d)) return;
            var pins = Object.keys(q.pins || {}).filter(function (k) { return q.pins[k] && q.pins[k].x != null; }).map(function (k) { return { n: k, x: q.pins[k].x, y: q.pins[k].y }; });
            if (!pins.length && q.padList) pins = q.padList.map(function (d, i) { return { n: 'p' + i, x: d[0], y: d[1] }; });
            var part = { ref: p.ref, foot: p.foot || '', val: p.val || '', pins: pins, mx: p.mx, my: p.my, ori: p.ori, hasRot: p.hasRot && !p.noRot, side: p.side }, names = window._pcbStdNames(idx, part, u.bom ? u.bom.desc : '', u.dim);
            if (names.length) { var k = names.join('|') + '|' + p.foot; (by[k] = by[k] || { names: names, ps: [], desc: u.bom ? u.bom.desc : '' }).ps.push(part); }
        });
        await Promise.all(Object.keys(by).map(async function (k) {
            var g = by[k], cs = []; for (var i = 0; i < g.names.length; i++) cs.push({ name: g.names[i], md: await model(g.names[i]) });
            var best = window._pcbStdPick(cs, g.ps[0], g.desc);
            if (best) g.ps.forEach(function (p) { var f = p === g.ps[0] ? best.f : window._pcbStdFit(best.md, p); if (f) got[p.ref] = { name: best.name, md: best.md, a: f.a, part: p }; });
        }));
        // 규격 모형이 없는 IC(핀 수가 특이한 QFP 등) — 이 보드의 패드 자리마다 다리를 세우고 몸체를 그 안에
        m.meshes.forEach(function (o) { var u = o.userData, p = u.part, q = (info.parts || {})[p.ref]; if (got[p.ref] || !q || u.conn || u.mark || (u.box && u.box.m3d) || !/^(IC|U)/i.test((u.bom && u.bom.desc) || p.ref)) return; var md = window._pcbLeadBody(q, p, u.box && u.box.h); if (md) got[p.ref] = { name: '', md: md, a: 0, part: { mx: p.mx, my: p.my, side: p.side } }; });
        // ● 1번 핀을 아는 IC 에 점 — 다리 5개부터(넷 아래 SOT 는 모양이 짝짝이라 방향이 보인다). 1번을 모르는 자료(거버만)는 짐작하지 않는다
        var dots = {}; Object.keys(got).forEach(function (ref) {
            var g = got[ref], q = info.parts[ref] || {}, K = Object.keys(q.pins || {}).filter(function (k) { return q.pins[k] && q.pins[k].x != null; }), one = ['1', '01', 'P1', 'PIN1'].filter(function (k) { return K.indexOf(k) >= 0; })[0]; if (!one || K.length < 5 || (g.name && !/^Package_TO_SOT/.test(g.name))) return;
            var b = basis(g.a, g.part.side), dx = q.pins[one].x - g.part.mx, dy = q.pins[one].y - g.part.my, x = dx * b.x[0] + dy * b.x[1], y = dx * b.y[0] + dy * b.y[1], k = g.name ? g.name + Math.round(x * 5) + ',' + Math.round(y * 5) : ref;
            g.md = dots[k] || (dots[k] = window._pcbPin1Dot(g.md, x, y));
        });
        var mats = {}, apply = m.stdApply = function () {
            m.meshes.forEach(function (o) {
                var u = o.userData, s = got[u.part.ref]; if (!s || (u.box && u.box.m3d)) return; var G = THREE_OF().Geo, base = Array.isArray(u.mat) ? u.mat[0] : u.mat;
                if (!s.md.geo) {   // 같은 모형은 한 벌만
                    var len = s.md.mm.reduce(function (n, x) { return n + x[1].length; }, 0), pos = new Float32Array(len), at = 0, B = new G(), A = o.geometry.attributes.position.constructor; while (Object.getPrototypeOf(B) && Object.getPrototypeOf(Object.getPrototypeOf(B)) && Object.getPrototypeOf(Object.getPrototypeOf(B)).setIndex) { G = Object.getPrototypeOf(G); B = new G(); }   // BoxGeometry 등의 바탕(BufferGeometry)
                    while (Object.getPrototypeOf(A).name && /Attribute$/.test(Object.getPrototypeOf(A).name)) A = Object.getPrototypeOf(A);
                    s.md.mm.forEach(function (x, i) { pos.set(x[1], at); B.addGroup(at / 3, x[1].length / 3, i); at += x[1].length; });
                    B.setAttribute('position', new A(pos, 3)); B.computeVertexNormals(); s.md.geo = B;
                }
                o.geometry = s.md.geo;
                u.mat = s.md.mm.map(function (x) { var k = x[0] + (u.ghost ? 'g' : ''); if (!mats[k]) { var c = base.clone(); c.color.set(x[0]); c.roughness = 0.6; c.metalness = 0.05; mats[k] = c; } return mats[k]; }); o.material = u.mat;
                var b = basis(s.a, s.part.side), M = o.matrix.clone(); M.set(b.x[0], b.y[0], b.z[0], 0, b.x[1], b.y[1], b.z[1], 0, b.x[2], b.y[2], b.z[2], 0, 0, 0, 0, 1);
                o.scale.set(1, 1, 1); o.quaternion.setFromRotationMatrix(M); o.position.set(s.part.mx, s.part.my, (s.part.side === 'b' ? -1 : 1) * m.board.th / 2); u.std = s.name || 'pads';
                if (s.name && u.dim && u.dim.src === 'est') { u.dim.src = 'pkg'; u.box.l = s.md.l; u.box.w = s.md.w; u.box.h = s.md.h; }   // 크기를 몰라 어림이던 것 — 맞은 규격 모형의 크기로(3D 파일이 필요 없다)
            });
        };
        apply(); return Object.keys(got).length;
    };
    // 📦 STEP 에도 같은 모양으로 — 원본 .step 을 받아 자리마다. → { subs:[{text, at}], refs:{번호:1}, fail }
    window._pcbStdSteps = async function (m) {
        var by = {}, out = { subs: [], refs: {}, fail: 0 }, ox = m.board.bbox[0], oy = m.board.bbox[1];
        m.meshes.forEach(function (o) { var u = o.userData, s = u.std && m.std && m.std[u.part.ref]; if (s && s.name && !u.ghost) (by[s.name] = by[s.name] || []).push([s, u]); });
        await Promise.all(Object.keys(by).map(async function (name) {
            try {
                var i = name.indexOf('/'), t = await getText(P.raw + idx.sha + '/' + name.slice(0, i) + '.3dshapes/' + encodeURIComponent(name.slice(i + 1)) + '.step');
                out.subs.push({ text: t, at: by[name].map(function (x) { var s = x[0], b = basis(s.a, s.part.side); return { name: s.part.ref + (x[1].bom ? ' ' + x[1].bom.code : ''), o: [s.part.mx - ox, s.part.my - oy, s.part.side === 'b' ? 0 : m.board.th], x: b.x, z: b.z }; }) });
                by[name].forEach(function (x) { out.refs[x[0].part.ref] = 1; });
            } catch (e) { out.fail++; }
        }));
        return out;
    };
})();
