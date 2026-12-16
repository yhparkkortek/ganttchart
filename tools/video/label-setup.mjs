// 라벨 장면 준비 — 승인원 찾기·미리보기는 예시 도안으로 답한다
import { docs } from './studio.mjs';
import { ART } from './demo-product.mjs';
export const labelRoutes = r => r === '/sap-label-search' ? { ok: true, matches: [{ name: '770951_LABEL RATING DEMO_REV00.xlsx', folder: '원자재승인원', path: 'C:/demo/770951.xlsx' }] }
    : r === '/sap-label-images' ? { ok: true, images: [{ inner: '', member: 'xl/media/image1.png', size: docs.get('tmp/label.png').length }], skipped: 0 }
    : r === '/sap-label-image-bytes' ? docs.get('tmp/label.png') : null;
export const labelArt = async S => { await S.png('tmp/label.png', ART.label); await S.png('tmp/product.png', ART.product); };
