/* ============================================================================
 * 📂 [2026-11-30 사용자 요청] 저장한 파일을 연결 프로그램으로 바로 연다
 *    "파일 저장 및 열기 기능에서 연결 프로그램으로 열어줬으면 좋겠음" → 둘 다(저장 + NAS 열기)
 *
 *  앱이 만드는 엑셀·워드·PPT·PDF 는 그동안 **브라우저 다운로드**로만 떨어졌다(사람이 다운로드 줄을
 *  다시 눌러야 열렸다). 호출지점이 30곳이 넘어(XLSX.writeFile 8 · pptx.writeFile 4 · <a download> 11)
 *  하나씩 고치지 않고 **경계 셋만** 감싼다(js/57 저장소 어댑터와 같은 방식):
 *    ① XLSX.writeFile(wb, name)      ② PptxGenJS#writeFile({fileName})
 *    ③ <a download> 의 blob:/data: 클릭 (URL.createObjectURL 이 만든 Blob 을 기억해 둔다 —
 *       부르는 쪽이 click 직후 revoke 해도 바이트가 남아 있게)
 *  바이트는 로컬 백엔드 `/file/save-open` 으로 보내 **다운로드 폴더**에 쓰고 os.startfile 로 연다.
 *
 *  ⚠️ 저장이 막히면 안 된다 — 백엔드가 꺼졌거나 재시작 전(404)이면 **원래 다운로드**로 돌아간다.
 *  ⚠️ 대상 확장자는 데이터(`SAVE_OPEN_NATIVE.exts`) — JSON 백업 같은 건 그대로 내려받는다.
 *  ⚠️ 끄기: localStorage.gantt_save_native_off = '1'
 *  ⚠️ 이 파일은 xlsx·pptxgenjs 로드 **뒤**에 와야 한다(HTML 맨 끝 근처).
 * ========================================================================== */
(function () {
    'use strict';
    if (window._saveOpenNativeInstalled) return;
    window._saveOpenNativeInstalled = true;

    window.SAVE_OPEN_NATIVE = window.SAVE_OPEN_NATIVE || {
        api: 'http://127.0.0.1:5000/file/save-open',
        exts: ['xlsx', 'xlsm', 'xls', 'csv', 'docx', 'doc', 'pptx', 'ppt', 'pdf', 'ics', 'hwp', 'hwpx', 'txt', 'png', 'jpg', 'jpeg'],
        timeoutMs: 30000
    };
    var P = window.SAVE_OPEN_NATIVE;

    function _t(ko, en) { return (typeof window._t === 'function') ? window._t(ko, en) : ko; }
    function toast(msg, kind, ms) { if (typeof window.showToast === 'function') window.showToast(msg, kind || 'info', ms); }
    function isOff() { try { return localStorage.getItem('gantt_save_native_off') === '1'; } catch (e) { return false; } }
    function extOf(name) { var m = /\.([a-z0-9]+)$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }
    function wanted(name) { return !isOff() && P.exts.indexOf(extOf(name)) >= 0; }

    function b64OfBuffer(buf) {
        var bytes = new Uint8Array(buf), out = '', CH = 0x8000;
        for (var i = 0; i < bytes.length; i += CH) out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
        return btoa(out);
    }

    /** 바이트를 백엔드로 — 다운로드 폴더에 저장 + 연결 프로그램으로 열기. 실패하면 throw. */
    window._saveOpenNative = async function (name, data) {
        var buf;
        if (data instanceof ArrayBuffer) buf = data;
        else if (ArrayBuffer.isView(data)) buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
        else if (data && typeof data.arrayBuffer === 'function') buf = await data.arrayBuffer();
        else throw new Error('bytes?');
        var ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
        var tm = ctrl ? setTimeout(function () { ctrl.abort(); }, P.timeoutMs) : 0;
        var res, j;
        try {
            res = await fetch(P.api, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fileName: name, dataBase64: b64OfBuffer(buf) }),
                signal: ctrl ? ctrl.signal : undefined
            });
        } finally { if (tm) clearTimeout(tm); }
        if (res.status === 404) throw new Error('outdated');   // 백엔드 재시작 전
        try { j = await res.json(); } catch (e) { j = null; }
        if (!res.ok || !j || !j.ok) throw new Error((j && j.error) || ('HTTP ' + res.status));
        if (j.opened) {
            toast('📂 ' + _t('"' + j.name + '" 저장 후 연결 프로그램으로 열었습니다 (다운로드 폴더)',
                             'Saved "' + j.name + '" to Downloads and opened it'), 'success', 5000);
        } else {
            toast('💾 ' + _t('"' + j.name + '" 다운로드 폴더에 저장했습니다 — 열지는 못했습니다: ',
                             'Saved "' + j.name + '" to Downloads — could not open: ') + (j.openError || ''), 'warning', 8000);
        }
        return j;
    };

    function fellBack(e) {
        // 백엔드가 없거나 옛 버전이면 조용히(경고 한 번만) 원래 다운로드로 — 저장은 막지 않는다.
        if (!fellBack._warned) {
            fellBack._warned = true;
            console.warn('[연결 프로그램 열기] 원래 다운로드로 돌립니다:', e && e.message);
            if (e && e.message === 'outdated') {
                toast('ℹ️ ' + _t('백엔드를 재시작하면 저장한 파일이 연결 프로그램으로 바로 열립니다 — 이번엔 내려받기만 합니다.',
                                 'Restart the backend to open saved files in their app — downloading for now.'), 'info', 7000);
            }
        }
    }

    // ── ③ <a download> : Blob 을 기억해 둔다 ─────────────────────────────
    var _blobs = new Map();
    var _origCreate = URL.createObjectURL;
    URL.createObjectURL = function (obj) {
        var u = _origCreate.apply(URL, arguments);
        try { if (obj instanceof Blob) { _blobs.set(u, obj); if (_blobs.size > 200) _blobs.delete(_blobs.keys().next().value); } } catch (e) { /* noop */ }
        return u;
    };
    var _origRevoke = URL.revokeObjectURL;
    URL.revokeObjectURL = function (u) {
        // 늦게 지운다 — 클릭 직후 revoke 해도 우리가 바이트를 보내는 동안은 남아 있어야 한다.
        setTimeout(function () { _blobs.delete(u); }, 60000);
        return _origRevoke.apply(URL, arguments);
    };
    function dataUrlToBlob(u) {
        var m = /^data:([^;,]*)(;base64)?,(.*)$/i.exec(u);
        if (!m) return null;
        var bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i) & 0xff;
        return new Blob([arr], { type: m[1] || 'application/octet-stream' });
    }

    var _origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        var a = this, name = a.getAttribute('download'), href = a.href || '';
        if (a._saveNativeBypass || !name || !wanted(name) || !/^(blob:|data:)/i.test(href)) return _origClick.apply(a, arguments);
        var blob = /^blob:/i.test(href) ? _blobs.get(href) : dataUrlToBlob(href);
        if (!blob) return _origClick.apply(a, arguments);
        // 실패하면 그 Blob 으로 새 주소를 만들어 원래 다운로드를 한다(부르는 쪽 주소는 이미 지워졌을 수 있다).
        window._saveOpenNative(name, blob).catch(function (e) { fellBack(e); plainDownload(name, blob); });
    };
    /** 원래 브라우저 다운로드 — 우리 감싸기를 거치지 않는다(돌아오면 백엔드를 또 부른다). */
    function plainDownload(name, data) {
        var blob = (data instanceof Blob) ? data : new Blob([data]);
        var u = _origCreate.call(URL, blob), b = document.createElement('a');
        b.href = u; b.download = name; b._saveNativeBypass = true;
        document.body.appendChild(b); _origClick.call(b); b.remove();
        setTimeout(function () { _origRevoke.call(URL, u); }, 30000);
    }

    // ── ① XLSX.writeFile ──────────────────────────────────────────────────
    function wrapXlsx(X) {
        if (!X || X._saveNativeWrapped || typeof X.writeFile !== 'function' || typeof X.write !== 'function') return;
        X._saveNativeWrapped = true;
        var orig = X.writeFile;
        X.writeFile = function (wb, filename, opts) {
            if (!wanted(filename)) return orig.apply(X, arguments);
            var args = arguments, buf;
            try {
                var o = Object.assign({}, opts || {}, { type: 'array' });
                if (!o.bookType) o.bookType = extOf(filename) || 'xlsx';
                buf = X.write(wb, o);
            } catch (e) { return orig.apply(X, args); }
            window._saveOpenNative(filename, buf).catch(function (e) { fellBack(e); plainDownload(filename, buf); });
        };
    }
    wrapXlsx(window.XLSX);

    // ── ② PptxGenJS#writeFile ─────────────────────────────────────────────
    function wrapPptx(C) {
        if (!C || !C.prototype || C.prototype._saveNativeWrapped || typeof C.prototype.writeFile !== 'function') return;
        C.prototype._saveNativeWrapped = true;
        var orig = C.prototype.writeFile;
        C.prototype.writeFile = async function (props) {
            var self = this, args = arguments;
            var name = (props && typeof props === 'object') ? (props.fileName || 'Presentation.pptx') : (props || 'Presentation.pptx');
            if (!/\.pptx$/i.test(name)) name += '.pptx';
            if (!wanted(name) || typeof self.write !== 'function') return orig.apply(self, args);
            var buf;
            try { buf = await self.write({ outputType: 'arraybuffer' }); } catch (e) { return orig.apply(self, args); }
            try { await window._saveOpenNative(name, buf); }
            catch (e) { fellBack(e); plainDownload(name, buf); }
            return name;
        };
    }
    wrapPptx(window.PptxGenJS);
})();
