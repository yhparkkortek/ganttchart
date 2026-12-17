// 🔌 3D 커넥터 모양 — BOM 내역에서 (2026-12-15 사용자 요청 "3D 에서 커넥터 정보는 못 가져와? BOM 을 활용하면 가능한 거 아닌가")
//   사내 자재 내역은 형식이 정해져 있다: `CON>D,NOR,SMW200-05,5P1MS,200` = DIP·일반·품번·5핀 1열 M 세움(S)/옆꽂이(R)·간격 2.00mm,
//   `JACK HDMI>S,A,AN,…` = 잭 종류. 그래서 종류·핀 수·열·간격·꽂는 방향까지 알고 그 모양을 그린다. BOM 이 없으면 부품·데칼 이름으로.
//   ⚠️ 제조사 STEP 이 아니라 규격으로 만든 모양이다 — 높이·깊이는 종류별 대표값(PCB_CONN.size/jack, 데이터).
(function () {
    'use strict';
    var C = window.PCB_CONN = window.PCB_CONN || {
        // 간격(mm) → 하우징 [높이, 깊이(옆꽂이), 깊이(세움)]
        size: [[0.6, 2.2, 5.5, 5], [1.1, 3.2, 5, 4], [1.3, 4.3, 6, 4.5], [1.6, 5, 6.5, 5], [2.1, 6.2, 8, 5], [2.6, 7.5, 9.5, 6.5], [3.1, 7.5, 10, 5.5], [4.3, 9.8, 13, 9.8], [99, 12, 15, 12]],
        // 잭 — 몸체 폭·깊이·높이(mm). shell = 금속 껍데기, dsub = 앞판+나사, ring = 동그란 구멍
        jack: {
            hdmi: { ko: 'HDMI', w: 15, d: 11.5, h: 6.2, shape: 'shell' }, dp: { ko: 'DisplayPort', w: 16.6, d: 13, h: 5.8, shape: 'shell' }, minidp: { ko: 'mini DP', w: 8, d: 8, h: 5, shape: 'shell' },
            usbc: { ko: 'USB-C', w: 9, d: 8, h: 3.3, shape: 'shell' }, usba: { ko: 'USB-A', w: 13.2, d: 14, h: 6.8, shape: 'shell' }, usbb: { ko: 'USB-B', w: 12, d: 16, h: 11, shape: 'shell' }, usbmini: { ko: 'USB mini', w: 7.7, d: 9.2, h: 4, shape: 'shell' }, usbmicro: { ko: 'USB micro', w: 7.5, d: 5.6, h: 2.6, shape: 'shell' },
            dvi: { ko: 'DVI', w: 39, d: 16, h: 13, shape: 'dsub', c: '#f3f0e6' }, vga: { ko: 'D-SUB 15(VGA)', w: 31, d: 17, h: 12.5, shape: 'dsub', c: '#2456b8' }, dsub9: { ko: 'D-SUB 9', w: 31, d: 17, h: 12.5, shape: 'dsub', c: '#26282b' },
            rj45: { ko: 'RJ45', w: 16, d: 18, h: 13.4, shape: 'rj' }, rj11: { ko: 'RJ11', w: 13.2, d: 16, h: 11.5, shape: 'rj' },
            din: { ko: 'DIN 잭', en: 'DIN jack', w: 14, d: 13, h: 12.5, shape: 'ring' }, dc: { ko: 'DC 잭', en: 'DC jack', w: 9, d: 14, h: 11, shape: 'ring' }, audio: { ko: '오디오 잭', en: 'Audio jack', w: 7, d: 12, h: 5.5, shape: 'ring' }
        },
        // 품번 → 잭 종류(사내에서 쓰는 것 — 이름에 종류가 안 적힌 부품)
        pnJack: [[/DS1091/i, 'dvi'], [/HD22-|47151-/i, 'hdmi'], [/62U020S/i, 'dp'], [/KUSB02/i, 'usbb'], [/N3312|DY9755/i, 'rj45'], [/DIN-422/i, 'din'], [/U4191/i, 'usbc']],
        // 글(BOM 내역 먼저, 없으면 부품·데칼 이름) → 잭 종류. 위에서부터
        jackRe: [
            ['minidp', /MINI[-_ ]?DP/i], ['hdmi', /HDMI/i], ['dvi', /\bDVI|CON[-_]?DVI|[-_]DVI/i], ['rj45', /RJ-?45/i], ['rj11', /RJ-?11|RJ-?12/i], ['dsub9', /D-?SUB[-_ ]?9|DB-?9|DSUB9/i], ['vga', /VGA|D-?SUB/i],
            ['usbc', /JACK USB>[^,]*,[^,]*,C\b|USB[-_ ]?(TYPE)?[-_ ]?C\b|USB3?[-_ ]?C[-_]/i], ['usbmicro', /MICRO[-_ ]?USB|USB[-_ ]?MICRO/i], ['usbmini', /USB[-_ ]?MINI|MINI[-_ ]?USB/i], ['usbb', /JACK USB>[^,]*,[^,]*,B\b|USB[-_ ]?B\b|USB07/i], ['usba', /USB/i],
            ['dp', /JACK DP|DISPLAY ?PORT|\bDP[-_ ](CONN|JACK|SINK|20)|(^|[\/_ ])DP_/i], ['din', /JACK DIN|DIN[-_ ]?(JACK|4|6|8)/i], ['dc', /JACK DC|DC[-_ ]?JACK/i], ['audio', /JACK (EAR|AUDIO|PHONE|AV)|EAR[-_ ]?JACK|PHONE[-_ ]?JACK/i]
        ],
        // BOM 이 없을 때 — 품번 꼴 → 간격·옆꽂이·종류(사내에서 쓰는 것)
        series: [
            { re: /12505WR|12507WR|12517WR/i, pitch: 1.25, right: true }, { re: /12505WS|12507WS/i, pitch: 1.25, right: false }, { re: /2001[0-9]WR|2002[0-9]WR|20037WR|SMAW200|S\d+B-PH/i, pitch: 2, right: true }, { re: /SMW200|2001[0-9]WS|20037WS|B\d+B-PH|35362/i, pitch: 2, right: false },
            { re: /SMAW250|S\d+B-XH/i, pitch: 2.5, right: true }, { re: /SMW250|B\d+B-XH|35020/i, pitch: 2.5, right: false }, { re: /SMAW420|5569/i, pitch: 4.2, right: true, rows: 2 }, { re: /SMW420|5566/i, pitch: 4.2, right: false, rows: 2 }, { re: /43045/i, pitch: 3, right: true, rows: 2 },
            { re: /10005HS|10022HS/i, pitch: 1, right: false, kind: 'ffc' }, { re: /10003HR|10008HR/i, pitch: 1, right: true, kind: 'ffc' }, { re: /12511HR/i, pitch: 1.25, right: true, kind: 'ffc' }, { re: /05005HS/i, pitch: 0.5, right: false, kind: 'ffc' },
            { re: /05002HR|05010HR|0\.5K-AS?-|FW0500|FH\d\d|TF31|DF19|\bFPC|\bFFC/i, pitch: 0.5, right: true, kind: 'ffc' }, { re: /HDR|HEADER|PIN_?HEAD|2\.54|SHF-|TSM-|TSW-/i, pitch: 2.54, right: false, kind: 'hdr' }
        ],
        color: { body: '#efe8d6', dark: '#24272b', shell: '#c6cbd1', gold: '#d8b04c', cavity: '#15171a', lock: '#5b4636', nut: '#e2b84e' }
    };
    var _t = function (ko, en) { return window._currentLang === 'en' ? en : ko; };

    // 부품 + BOM 줄 → 커넥터 규격. 커넥터가 아니면 null
    window._pcbConnSpec = function (part, bom) {
        var desc = String(bom && bom.desc || ''), name = String(part.val || '') + ' ' + String(part.foot || ''), m;
        if ((m = /^\s*CON[A-Z ]*>([DS])?[^,]*,([^,]*),([^,]*),(\d+)P(\d)([MF])([RS])(?:,\s*(\d{2,3}))?/i.exec(desc))) {
            var ser = C.series.filter(function (s) { return s.re.test(m[3]); })[0];
            return { src: 'bom', kind: /FFC|FPC/i.test(m[2]) || (ser && ser.kind === 'ffc') || (+m[8] === 50 && m[6].toUpperCase() === 'F') ? 'ffc' : /HDR/i.test(m[2]) ? 'hdr' : 'wafer', pn: m[3], pins: +m[4], rows: Math.max(1, +m[5]), male: m[6].toUpperCase() === 'M', right: m[7].toUpperCase() === 'R', pitch: m[8] && m[8].length === 3 ? +m[8] / 100 : ser ? ser.pitch : +m[4] >= 20 ? 0.5 : 2, smd: /S/i.test(m[1] || '') };
        }
        var isJack = /^\s*JACK\b/i.test(desc), txt = isJack ? desc : desc && /^\s*CON/i.test(desc) ? desc : name, jk = null;
        (txt === name ? [String(part.val || ''), String(part.foot || '')] : [txt]).some(function (z) { return C.jackRe.some(function (r) { if (r[1].test(z)) { jk = r[0]; return true; } return false; }); });   // 부품 이름 먼저, 데칼은 다른 부품 것을 빌려 쓰기도 한다(실측 DP 에 HDMI 데칼)
        if (!jk && isJack) C.jackRe.some(function (r) { if (r[1].test(name)) { jk = r[0]; return true; } return false; });
        if (!jk) C.pnJack.some(function (r) { if (r[0].test(txt) || r[0].test(name)) { jk = r[1]; return true; } return false; });
        if (jk) return { src: isJack ? 'bom' : 'name', kind: 'jack', jack: jk, right: !/,SR,/i.test(desc), pins: +((/,(\d+)P\b/.exec(desc) || [])[1] || part.pins || 0), pitch: 0, rows: 1 };
        var sr = C.series.filter(function (s) { return s.re.test(txt) || s.re.test(name); })[0];
        if (!sr) return null;
        var pn = /\d{5}-(\d\d)00\b/.exec(name) || /[-_](\d{1,2})(?=\D|$)/.exec(name.replace(/^.*?(?=\d{4,})/, '')) || /(\d+)P\b/i.exec(name), n = pn ? +pn[1] : 0;
        if (!(n >= 2) || (part.pins && n > part.pins + 1)) n = Math.max(2, part.pins || 2);
        var rows = sr.rows || (/R0?2P|HEADER2X|2X\d/i.test(name) ? 2 : 1), along = Math.max(part.w || 0, part.d || 0); if (rows === 1 && along && (n - 1) * sr.pitch > along * 1.45 && n % 2 === 0) rows = 2;   // 한 줄로는 패드 폭보다 훨씬 길면 두 줄
        return { src: 'name', kind: sr.kind || 'wafer', pins: n, rows: rows, male: true, right: sr.right, pitch: sr.pitch };
    };
    window._pcbConnLabel = function (s) {
        if (!s) return '';
        if (s.kind === 'jack') { var j = C.jack[s.jack]; return window._currentLang === 'en' ? (j.en || j.ko) : j.ko; }
        return (s.kind === 'ffc' ? 'FFC' : s.kind === 'hdr' ? _t('핀 헤더', 'Header') : _t('하네스 커넥터', 'Wafer')) + ' ' + s.pins + 'P' + (s.rows > 1 ? ' ' + s.rows + _t('열', ' rows') : '') + ' · ' + s.pitch.toFixed(2) + 'mm · ' + (s.right ? _t('옆꽂이', 'right angle') : _t('세움', 'vertical'));
    };

    // 거버 패드 → 옆꽂이 커넥터가 보는 쪽 [x,y]: 신호 핀 패드(같은 크기 여럿)는 뒤, 고정 패드(다른 크기 둘)는 앞. 모르면 null
    window._pcbConnMouth = function (pads) {
        var g = {}; (pads || []).forEach(function (p) { var k = Math.round(p[2] * 10) + 'x' + Math.round(p[3] * 10); (g[k] = g[k] || []).push(p); });
        var ks = Object.keys(g); if (ks.length !== 2) return null;
        var t = g[ks[0]].length === 2 ? g[ks[0]] : g[ks[1]], q = t === g[ks[0]] ? g[ks[1]] : g[ks[0]]; if (t.length !== 2) return null;
        if (q.length === 2) { if (q[0][2] * q[0][3] > t[0][2] * t[0][3]) { var z = q; q = t; t = z; } }   // 2핀 — 큰 쪽이 고정 패드
        var c = function (a, i) { return a.reduce(function (s, p) { return s + p[i]; }, 0) / a.length; }, x = c(t, 0) - c(q, 0), y = c(t, 1) - c(q, 1);
        return Math.max(Math.abs(x), Math.abs(y)) > 1 && Math.min(Math.abs(x), Math.abs(y)) < 0.3 ? (Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]) : null;
    };

    // 자리 — 어느 쪽을 보고 있나(옆꽂이는 가까운 판 가장자리 쪽), 폭·깊이·가운데
    //   part {x,y,w,d,padsOnly}, bb = 판 범위. 반환 { dir:[dx,dy](바깥), w, d, h, x, y }
    window._pcbConnPlace = function (part, s, bb, dm) {   // dm = 확정 치수(js/122): l 폭 · w 깊이 · h 높이 · f 핀 가운데→앞면
        var j = s.kind === 'jack' ? C.jack[s.jack] : null, sz = C.size.filter(function (z) { return s.pitch <= z[0]; })[0] || C.size[0];
        var per = Math.ceil(s.pins / (s.rows || 1)), w = j ? j.w : (per - 1) * s.pitch + (s.kind === 'hdr' ? s.pitch : s.kind === 'ffc' ? 6 : s.pitch * 1.2 + 2.6);
        var d = j ? j.d : s.kind === 'hdr' ? s.pitch * (s.rows || 1) : s.right || s.kind === 'ffc' ? sz[2] : sz[3] + ((s.rows || 1) - 1) * s.pitch, h = j ? j.h : s.kind === 'hdr' ? (s.male ? 2.5 : 8.5) : sz[1] + (s.right ? ((s.rows || 1) - 1) * s.pitch * 0.9 : 0);
        var e = [[1, 0, bb[2] - part.x], [-1, 0, part.x - bb[0]], [0, 1, bb[3] - part.y], [0, -1, part.y - bb[1]]];
        // 길쭉하면 긴 쪽이 폭 → 바깥은 짧은 쪽 방향 둘 가운데서. 네모에 가까우면 넷 가운데서
        var ratio = part.w / Math.max(part.d, 0.01), c = e; if (s.kind === 'hdr' && part.padsOnly && part.span && (part.span[0] > 1 || part.span[1] > 1)) ratio = part.span[0] / Math.max(part.span[1], 0.01);   // 핀 헤더 — 패드 가운데끼리의 폭(패드가 길면 외형이 네모처럼 보인다)
        if (!j || w / d > 1.6) { if (ratio > 1.25) c = [e[2], e[3]]; else if (ratio < 0.8) c = [e[0], e[1]]; else if (part.rot != null && part.hasRot) c = Math.round(part.rot / 90) % 2 ? [e[0], e[1]] : [e[2], e[3]]; }
        c = c.slice().sort(function (a, b) { return a[2] - b[2]; });
        // 옆꽂이는 핀이 뒤쪽에 있다 — 외형 가운데에서 핀 가운데를 뺀 쪽이 바깥(외형이 있는 PADS). 가장자리보다 확실한 단서
        if (s.right && part.pinC && !part.padsOnly) { var ox = part.x - part.pinC[0], oy = part.y - part.pinC[1], mx = Math.max(Math.abs(ox), Math.abs(oy)); if (mx > Math.min(part.w, part.d) * 0.12 && mx > 1.5 * Math.min(Math.abs(ox), Math.abs(oy))) c = [Math.abs(ox) > Math.abs(oy) ? (ox > 0 ? e[0] : e[1]) : (oy > 0 ? e[2] : e[3])]; }
        else if (s.right && s.kind === 'wafer' && part.mouth) c = e.filter(function (k) { return k[0] === part.mouth[0] && k[1] === part.mouth[1]; });   // 거버 — 고정 패드가 있는 쪽이 앞
        var o = c[0], along = o[0] !== 0 ? part.d : part.w, deep = o[0] !== 0 ? part.w : part.d;
        if (!part.padsOnly) { w = Math.min(Math.max(w, along * 0.85), along * 1.15); if (!j || deep < d * 1.5) d = Math.max(Math.min(d, deep * 1.2), deep * 0.8); }   // 외형이 있으면 그 크기에 맞춘다
        var x = part.x, y = part.y, edge = o[2], fx = dm && (dm.xy === 'fix' || dm.xy === 'apv');
        if (fx) { w = dm.l; d = dm.w; } if (dm && (dm.src === 'fix' || dm.src === 'apv') && dm.h) h = dm.h;
        var known = !!(dm && dm.h);
        if (dm && dm.f && part.pinC) { var fr = dm.f - d / 2; return { known: known, dir: [o[0], o[1]], w: w, d: d, h: h, x: o[0] ? part.pinC[0] + o[0] * fr : part.x, y: o[1] ? part.pinC[1] + o[1] * fr : part.y, edge: edge }; }
        if (s.right && s.kind !== 'ffc' && edge < d * 1.1) { var f = edge + (j ? 0.8 : 0.2) - d / 2; if (part.padsOnly || Math.abs(f) < d * 0.5) { x += o[0] * f; y += o[1] * f; } }   // 앞면이 판 가장자리에
        return { known: known, dir: [o[0], o[1]], w: w, d: d, h: h, x: x, y: y, edge: edge };
    };

    // 모양 → 조각 목록(가로 u · 바깥 v · 높이 z, 몸체 가운데 바닥이 원점). { b:[u0,v0,z0,u1,v1,z1], c } 또는 { r:[u,z,반지름,v0,v1], c }(v 방향 원기둥)
    window._pcbConnShape = function (s, pl) {
        var K = C.color, W = pl.w / 2, D = pl.d / 2, H = pl.h, out = [], bx = function (u0, v0, z0, u1, v1, z1, c) { if (u1 - u0 > 0.01 && v1 - v0 > 0.01 && z1 - z0 > 0.01) out.push({ b: [u0, v0, z0, u1, v1, z1], c: c }); }, cy = function (u, z, r, v0, v1, c) { out.push({ r: [u, z, r, v0, v1], c: c }); };
        var tube = function (t, c, u0, u1, z0, z1, v0, v1) { bx(u0, v0, z0, u1, v1, z0 + t, c); bx(u0, v0, z1 - t, u1, v1, z1, c); bx(u0, v0, z0 + t, u0 + t, v1, z1 - t, c); bx(u1 - t, v0, z0 + t, u1, v1, z1 - t, c); };
        var i, r, per = Math.max(1, Math.ceil(s.pins / (s.rows || 1))), pu = function (k) { return (k - (per - 1) / 2) * s.pitch; }, pw = Math.min(0.64, (s.pitch || 1) * 0.35);
        if (s.kind === 'jack') {
            var j = C.jack[s.jack];
            if (j.shape === 'shell') {
                tube(0.4, K.shell, -W, W, 0, H, -D, D); bx(-W + 0.4, -D, 0.4, W - 0.4, -D + D * 0.8, H - 0.4, K.cavity);
                bx(-W * 0.68, -D * 0.3, H * 0.42, W * 0.68, D * 0.78, H * (s.jack === 'usbb' ? 0.7 : 0.6), s.jack === 'usbb' || s.jack === 'usba' ? '#f2f2f2' : K.dark);
                for (i = 0; i < 7; i++) bx(-W * 0.58 + i * W * 0.19, -D * 0.2, H * (s.jack === 'usbb' ? 0.7 : 0.6), -W * 0.58 + i * W * 0.19 + W * 0.08, D * 0.7, H * (s.jack === 'usbb' ? 0.7 : 0.6) + 0.08, K.gold);
            } else if (j.shape === 'dsub') {
                bx(-W, D - 6.4, 0, W, D - 5.6, H, K.shell); bx(-W * 0.78, -D, 0, W * 0.78, D - 6.4, H * 0.92, K.dark);
                tube(0.5, K.shell, -W * 0.56, W * 0.56, H * 0.16, H * 0.84, D - 5.6, D); bx(-W * 0.52, D - 5.6, H * 0.2, W * 0.52, D - 1, H * 0.8, j.c);
                cy(-W * 0.82, H / 2, 2.3, D - 5.6, D - 0.6, K.nut); cy(W * 0.82, H / 2, 2.3, D - 5.6, D - 0.6, K.nut);
                var n = s.jack === 'dvi' ? 8 : 5; for (r = 0; r < (s.jack === 'dsub9' ? 2 : 3); r++) for (i = 0; i < n; i++) cy(-W * 0.4 + i * W * 0.8 / (n - 1), H * (0.34 + r * 0.16), 0.45, D - 1, D - 0.92, s.jack === 'dsub9' ? K.gold : K.cavity);
            } else if (j.shape === 'rj') {
                tube(0.8, K.shell, -W, W, 0, H, -D, D); bx(-W + 0.8, -D, 0.8, W - 0.8, -D * 0.3, H - 0.8, K.cavity); bx(-W + 0.8, D - 0.6, 0.8, W - 0.8, D, 2.6, K.dark); bx(-W + 0.8, D - 0.6, H - 3, W - 0.8, D, H - 0.8, K.dark);
                for (i = 0; i < 8; i++) bx((i - 3.5) * 1.02 - 0.2, -D * 0.3, H - 4, (i - 3.5) * 1.02 + 0.2, D - 1.2, H - 3.7, K.gold);
            } else {   // ring
                bx(-W, -D, 0, W, D - 2.5, H, K.dark); bx(-W, D - 2.5, 0, W, D, H, '#33373c');
                var R = Math.min(W, H / 2) * 0.82; cy(0, H / 2, R, D, D + 0.4, K.shell); cy(0, H / 2, R * 0.82, D + 0.4, D + 0.46, K.cavity);
                if (s.jack === 'din') [[-0.35, 0.3], [0.35, 0.3], [-0.35, -0.3], [0.35, -0.3]].forEach(function (q) { cy(q[0] * R, H / 2 + q[1] * R, R * 0.12, D + 0.46, D + 0.52, K.gold); }); else cy(0, H / 2, R * 0.2, D + 0.46, D + 0.9, K.gold);
            }
            return out;
        }
        if (s.kind === 'ffc') {
            bx(-W, -D, 0, W, D, H * 0.35, K.body); bx(-W, -D, H * 0.35, W, D * 0.2, H, K.body); bx(-W, -D, H * 0.35, -W + 1.2, D, H, K.body); bx(W - 1.2, -D, H * 0.35, W, D, H, K.body);
            bx(-W + 1.3, D * 0.2, H * 0.55, W - 1.3, D * 0.95, H * 0.98, K.lock);
            var st = Math.max(1, Math.ceil(per / 60)); for (i = 0; i < per; i += st) bx(pu(i) - s.pitch * 0.2, -D - 0.7, 0, pu(i) + s.pitch * 0.2, -D, 0.25, K.gold);
            return out;
        }
        if (s.kind === 'hdr') {
            var Hp = pl.known ? Math.min(2.54, H) : H, up = pl.known ? H : H + 6;   // 높이를 아는 핀 헤더는 핀 끝이 그 높이
            if (!s.male) Hp = H;
            bx(-W, -D, 0, W, D, Hp, K.dark);
            for (r = 0; r < s.rows; r++) for (i = 0; i < per; i++) {
                var v = (r - (s.rows - 1) / 2) * s.pitch;
                if (!s.male) bx(pu(i) - 0.45, v - 0.45, H, pu(i) + 0.45, v + 0.45, H + 0.04, K.cavity);
                else if (s.right) { bx(pu(i) - 0.32, v - 0.32, H, pu(i) + 0.32, v + 0.32, H + 1 + r, K.gold); bx(pu(i) - 0.32, v, H + 1 + r - 0.6, pu(i) + 0.32, D + 6.5, H + 1 + r, K.gold); }
                else bx(pu(i) - 0.32, v - 0.32, Hp, pu(i) + 0.32, v + 0.32, up, K.gold);
            }
            return out;
        }
        var t = Math.min(0.9, Math.max(0.5, H * 0.12));
        if (s.right) {   // 옆꽂이 — 앞(바깥)이 열린 상자 + 안쪽 핀
            var Hb = H - Math.min(0.35, H * 0.1);   // 잠금 턱까지가 높이 — 전체가 H 를 넘지 않게
            tube(t, K.body, -W, W, 0, Hb, -D, D); bx(-W + t, -D, t, W - t, -D + 1, Hb - t, K.body);
            for (r = 0; r < s.rows; r++) for (i = 0; i < per; i++) { var z = t + (Hb - 2 * t) * (r + 0.5) / s.rows; bx(pu(i) - pw / 2, -D + 1, z - pw / 2, pu(i) + pw / 2, D * 0.55, z + pw / 2, K.gold); }
            bx(-W * 0.35, D * 0.1, Hb, W * 0.35, D, H, K.body);
        } else {         // 세움 — 위가 열린 상자 + 선 핀
            bx(-W, -D, 0, W, D, 1, K.body); bx(-W, -D, 1, W, -D + t, H, K.body); bx(-W, D - t, 1, W, D, H * 0.8, K.body); bx(-W, -D + t, 1, -W + t, D - t, H, K.body); bx(W - t, -D + t, 1, W, D - t, H, K.body);
            for (r = 0; r < s.rows; r++) for (i = 0; i < per; i++) { var v2 = (r - (s.rows - 1) / 2) * s.pitch; bx(pu(i) - pw / 2, v2 - pw / 2, 1, pu(i) + pw / 2, v2 + pw / 2, H * 0.78, K.gold); }
        }
        return out;
    };
    // 🥫 전해 콘덴서 (2026-12-15 사용자 요청 "알루미늄 전해 캡인데 사각형으로 표시") — 표면실장형(네모 받침 + 은색 캔) · 리드형(원통) · 눕힌 것(누운 원통 + 다리)
    //   sx·sy = 판 위 크기, c = { type:'smd'|'radial'|'lie', dia, len(눕힌 것의 길이), pads(패드 자리 [u,v] — 눕힌 것의 리드가 들어갈 구멍), th(판 두께) }
    C.capLead = C.capLead || { dia: [[7, 0.5], [13, 0.6], [99, 0.8]], pitch: [[5.1, 2], [6.5, 2.5], [8.5, 3.5], [13, 5], [99, 7.5]], bend: 1, tail: 1.2 };   // 지름별 리드 굵기·간격(알루미늄 전해 일반 규격), 꺾는 반지름, 판 밑으로 나오는 길이
    window._pcbCapShape = function (c, sx, sy, h) {
        var K = C.color, out = [], R = Math.min(c.dia || Math.min(sx, sy), Math.min(sx, sy)) / 2, al = K.can || '#c9ced4', dk = K.dark;
        if (c.type === 'smd') {
            var hb = Math.min(1.1, h * 0.2), B = Math.min(sx, sy) / 2, ch = B * 0.22;
            out.push({ b: [-B, -B, 0, B, B - ch, hb], c: dk }, { b: [-B + ch, B - ch, 0, B - ch, B, hb], c: dk });   // 앞쪽(+) 두 모서리를 딴 받침
            out.push({ b: [-0.4, -B - 0.4, 0, 0.4, -B, 0.3], c: K.gold }, { b: [-0.4, B, 0, 0.4, B + 0.4, 0.3], c: K.gold });
            out.push({ z: [0, 0, R, hb, h], c: al }, { b: [-R * 0.62, -R * 0.75, h, R * 0.62, -R * 0.42, h + 0.02], c: dk });
        } else if (c.type === 'lie') {
            // 리드는 몸통 끝에서 눕혀 나와 패드 구멍 위에서 아래로 꺾여 판을 지난다 (2026-12-17 사용자 요청)
            var L = C.capLead, by = function (t) { return t.filter(function (x) { return R * 2 <= x[0]; })[0][1]; }, lr = by(L.dia) / 2, lp = by(L.pitch) / 2, br = Math.min(L.bend, R * 0.7);
            var v1 = sy / 2, v0 = v1 - Math.min(c.len || sy, sy), P = (c.pads || []).length === 2 ? c.pads.slice().sort(function (a, b) { return a[0] - b[0]; }) : [[-lp, -sy / 2 + 0.8], [lp, -sy / 2 + 0.8]];
            var need = Math.max(P[0][1], P[1][1]) + br + 0.3; if (v0 < need && need < v1 - R) v0 = need;   // 몸통이 구멍을 덮지 않게
            out.push({ r: [0, R, R, v0, v1], c: dk });
            P.forEach(function (p, i) {
                var u0 = P[1][0] - P[0][0] > 1 && Math.abs(p[0]) < R * 0.8 ? p[0] : (i ? lp : -lp), q = [[u0, v0 + 0.2, R], [u0, Math.max(v0 - 0.4, p[1] + br), R], [p[0], p[1] + br, R]], k;
                for (k = 1; k <= 5; k++) { var t = k / 5 * Math.PI / 2; q.push([p[0], p[1] + br * (1 - Math.sin(t)), R - br * (1 - Math.cos(t))]); }
                q.push([p[0], p[1], -(c.th || 1.6) - L.tail]); out.push({ t: q, w: lr, c: K.can || al });
            });
        } else out.push({ z: [0, 0, R, 0, h - 0.02], c: dk }, { z: [0, 0, R * 0.86, h - 0.02, h], c: al });
        return out;
    };
    // 조각 → three.js 메시 하나(색마다 묶음). 자리는 원점 — 부르는 쪽이 position 만 준다. side 'b' 면 아래로 자란다
    window._pcbConnGeo = function (T, shape, dir, side) {
        var by = {}, flip = side === 'b' ? -1 : 1, ux = dir[1], uy = -dir[0];   // u = 바깥을 볼 때 오른쪽
        var map = function (u, v, z) { return [ux * u + dir[0] * v, uy * u + dir[1] * v, z * flip]; }, det = flip;   // (u,v,z) 는 오른손 좌표 → 아랫면만 뒤집힘
        var quad = function (g, a, b, c, d, n) { var N = map(n[0], n[1], n[2]), q = [a, b, c, a, c, d]; if (det < 0) q = [a, c, b, a, d, c]; q.forEach(function (p) { var w = map(p[0], p[1], p[2]); g.p.push(w[0], w[1], w[2]); g.n.push(N[0], N[1], N[2]); }); };
        shape.forEach(function (o) {
            var g = by[o.c] || (by[o.c] = { p: [], n: [] });
            if (o.b) {
                var a = o.b[0], b = o.b[1], c = o.b[2], d = o.b[3], e = o.b[4], f = o.b[5];
                quad(g, [a, b, f], [d, b, f], [d, e, f], [a, e, f], [0, 0, 1]); quad(g, [a, e, c], [d, e, c], [d, b, c], [a, b, c], [0, 0, -1]);
                quad(g, [a, b, c], [d, b, c], [d, b, f], [a, b, f], [0, -1, 0]); quad(g, [d, e, c], [a, e, c], [a, e, f], [d, e, f], [0, 1, 0]);
                quad(g, [d, b, c], [d, e, c], [d, e, f], [d, b, f], [1, 0, 0]); quad(g, [a, e, c], [a, b, c], [a, b, f], [a, e, f], [-1, 0, 0]);
            } else if (o.t) {   // 굽은 철사 — 점 줄 [u, v, z], 반지름 w
                var tp = o.t.filter(function (a, i) { var b = o.t[i - 1]; return !i || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 1e-6; }), Nt = 10, nz = function (a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
                var dr = function (i) { var a = tp[Math.max(0, i - 1)], b = tp[Math.min(tp.length - 1, i + 1)]; return nz([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); };
                var ringAt = tp.map(function (p0, i) {   // 철사가 u 쪽으로 가지 않으므로 u 축을 기준으로 둘레를 잡는다
                    var d = dr(i), e1 = nz([1 - d[0] * d[0], -d[0] * d[1], -d[0] * d[2]]), e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
                    return function (k) { var t = k / Nt * Math.PI * 2, n = [0, 1, 2].map(function (j) { return e1[j] * Math.cos(t) + e2[j] * Math.sin(t); }); return { n: n, p: [0, 1, 2].map(function (j) { return p0[j] + n[j] * o.w; }) }; };
                });
                for (var ti = 1; ti < tp.length; ti++) for (var tk = 0; tk < Nt; tk++) quad(g, ringAt[ti - 1](tk).p, ringAt[ti - 1](tk + 1).p, ringAt[ti](tk + 1).p, ringAt[ti](tk).p, ringAt[ti](tk + 0.5).n);
                var te = tp.length - 1; for (tk = 0; tk < Nt; tk++) quad(g, tp[te], ringAt[te](tk).p, ringAt[te](tk + 1).p, tp[te], dr(te));
            } else if (o.g) {   // 세운 다각 기둥 — g = 반시계 방향 꼭짓점 [u, v], z = [z0, z1] (js/138)
                var gp = o.g, gz = o.z, gn = gp.length; for (var gk = 0; gk < gn; gk++) {
                    var g0 = gp[gk], g1 = gp[(gk + 1) % gn], gl = Math.hypot(g1[0] - g0[0], g1[1] - g0[1]) || 1; quad(g, [g0[0], g0[1], gz[0]], [g1[0], g1[1], gz[0]], [g1[0], g1[1], gz[1]], [g0[0], g0[1], gz[1]], [(g1[1] - g0[1]) / gl, -(g1[0] - g0[0]) / gl, 0]);
                    if (gk > 0 && gk < gn - 1) quad(g, [gp[0][0], gp[0][1], gz[1]], [g0[0], g0[1], gz[1]], [g1[0], g1[1], gz[1]], [gp[0][0], gp[0][1], gz[1]], [0, 0, 1]);
                }
            } else if (o.z) {   // 세운 원기둥 [u, v, 반지름, z0, z1]
                var zc = o.z, Nz = 28, Q = function (k, z) { var t = k / Nz * Math.PI * 2; return [zc[0] + zc[2] * Math.cos(t), zc[1] + zc[2] * Math.sin(t), z]; };
                for (var kz = 0; kz < Nz; kz++) { var mz = (kz + 0.5) / Nz * Math.PI * 2; quad(g, Q(kz, zc[3]), Q(kz + 1, zc[3]), Q(kz + 1, zc[4]), Q(kz, zc[4]), [Math.cos(mz), Math.sin(mz), 0]); quad(g, [zc[0], zc[1], zc[4]], Q(kz, zc[4]), Q(kz + 1, zc[4]), [zc[0], zc[1], zc[4]], [0, 0, 1]); }
            } else {
                var r = o.r, N = 18, P = function (k, v) { var t = k / N * Math.PI * 2; return [r[0] + r[2] * Math.cos(t), v, r[1] + r[2] * Math.sin(t)]; };
                for (var k = 0; k < N; k++) { var m = (k + 0.5) / N * Math.PI * 2; quad(g, P(k + 1, r[3]), P(k, r[3]), P(k, r[4]), P(k + 1, r[4]), [Math.cos(m), 0, Math.sin(m)]); quad(g, [r[0], r[4], r[1]], P(k + 1, r[4]), P(k, r[4]), [r[0], r[4], r[1]], [0, 1, 0]); }
            }
        });
        var pos = [], nor = [], geo = new T.BufferGeometry(), cols = Object.keys(by), at = 0;
        cols.forEach(function (c, i) { var g = by[c]; for (var k = 0; k < g.p.length; k++) { pos.push(g.p[k]); nor.push(g.n[k]); } geo.addGroup(at, g.p.length / 3, i); at += g.p.length / 3; });
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
        return { geo: geo, colors: cols };
    };
})();
