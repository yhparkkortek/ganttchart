import { runScene } from './studio.mjs';
const row = (n, sub) => `#tab-gantt tbody tr||${n}||${sub}`;
await runScene({
    no: '4-1',
    setup: S => S.ev(`globalData.forEach(r => { if (r) r._wbsCollapsed = false; }); renderTable(globalData); applyFilters(); void 0`),
    acts: [
        [[.42, S => S.click(row('PROTO A', '.wbs-cell span'))], [.78, S => S.click(row('PROTO A', '.wbs-cell span'))]],
        [[.02, S => S.zoom(row('AD 보드 2차 제작', '.date-clickable'), 1.8)], [.18, S => S.click(row('AD 보드 2차 제작', '.date-clickable'))], [.5, S => S.click('#calendar-popup *||7')]],
        [[.0, S => S.zoom(row('터치 감도 조정', '.status-select'), 1.8)], [.3, S => S.box(row('커넥터 공급 일정 확인', '.status-select'), row('신뢰성 시험 계획 승인', '.status-select'))], [.62, async S => { await S.box(); await S.select(row('터치 감도 조정', '.status-select'), '지연'); }]],
        [[.0, S => S.zoom(row('금형 수정 검토', '.row-pin-bar'), 1.8)], [.22, S => S.click(row('금형 수정 검토', '.row-pin-bar'))], [.6, S => S.box(row('커넥터 공급 일정 확인', '.row-pin-bar'))]],
        [[.0, async S => { await S.box(); await S.zoom(row('조립 순서 확인', '.wbs-cell'), 1.7); }], [.14, S => S.click(row('조립 순서 확인', '.wbs-cell'))], [.42, S => S.click('#rap-add')], [.78, async S => { await S.key('Escape', 'Escape', 27); await S.ev(`document.getElementById('row-action-popup').style.display='none'; void 0`); await S.key('z', 'KeyZ', 90, 2); }]],
        [[.0, S => S.zoom()], [.14, S => S.click('#tab-gantt button||오늘')], [.5, S => S.click('#tab-gantt button||AI검색')], [.64, async S => { await S.type('커넥터'); await S.key('Enter', 'Enter', 13); await S.zoom(row('커넥터 변경 검토', '.wbs-cell'), 1.5); }]],
        [[.0, async S => { await S.zoom(); await S.click(row('커넥터 변경 검토', 'td:last-child')); }], [.3, S => S.click(row('커넥터 변경 검토', 'button||원문'))], [.5, S => S.zoom('body *||제목: [SAMPLE 32]', 1.5)]]
    ]
});
