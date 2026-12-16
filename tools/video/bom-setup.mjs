// 부품배치 장면들이 같이 쓰는 준비 — 도면 그림과 3D 조립품을 가짜 자료실에 넣고 모델에 등록해 둔다
import { docs } from './studio.mjs';
import { ART, STEP_BYTES, demoMesh } from './demo-product.mjs';
const DIR = 'DOCUMENT/DEMO_SAMPLE_32.0/BOM 부품배치';
export async function placement(S, active, marks = []) {
    await S.png(DIR + '/demo_rear.png', ART.rear);
    docs.set(DIR + '/DEMO_32_ASSY.stp', STEP_BYTES); docs.set(DIR + '/DEMO_32_ASSY.stp.mesh.gz', demoMesh());
    const sheets = [
        { id: 'sDraw', title: 'DEMO 32 후면 배치도', cat: 'drawing', kind: 'image', file: { folder: DIR, name: 'demo_rear.png', orig: 'demo_rear.png', type: 'image/png', size: docs.get(DIR + '/demo_rear.png').length }, page: 1, marks },
        { id: 's3d', title: 'DEMO 32 ASSY', cat: 'model3d', kind: 'step', file: { folder: DIR, name: 'DEMO_32_ASSY.stp', orig: 'DEMO_32_ASSY.stp', type: '', size: STEP_BYTES.length }, page: 1, marks: [] }
    ];
    await S.ev(`tabData.bomPlacementByUnit = { UPPER: ${JSON.stringify({ sheets, active, skip: {} })} }; void 0`);
}
