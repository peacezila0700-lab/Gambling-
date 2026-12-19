import { SurfaceType } from './cityCollisions';
import { MegaRoadQuery } from './megaWorldCore';

export interface HudSurfaceInfo {
  surfaceType: SurfaceType;
  surfaceLabelTh: string;
}

/**
 * Propagates full physical surface type from queryMegaRoadField into HUD telemetry & Thai labels.
 * Guarantees 1:1 parity between tire/audio surface physics and HUD readout across all biomes.
 */
export function mapMegaRoadToHudSurface(roadQ: MegaRoadQuery | null): HudSurfaceInfo {
  if (!roadQ) {
    return { surfaceType: 'concrete', surfaceLabelTh: 'พื้นในอาคาร' };
  }

  // Distinct road & laterite classes first
  if (roadQ.roadKind === 'laterite_track' || roadQ.surfaceType === 'laterite') {
    return { surfaceType: 'laterite', surfaceLabelTh: 'ถนนลูกรัง / กรวดอัดแน่น' };
  }
  if (roadQ.roadKind === 'tollway') {
    return { surfaceType: 'asphalt', surfaceLabelTh: 'ทางด่วนโทลล์เวย์' };
  }
  if (roadQ.roadKind === 'motorway') {
    return { surfaceType: 'asphalt', surfaceLabelTh: 'มอเตอร์เวย์วงแหวนรอบนอก' };
  }
  if (roadQ.roadKind === 'coastal_highway') {
    return { surfaceType: 'asphalt', surfaceLabelTh: 'ถนนเลียบชายทะเลรอบเกาะ' };
  }
  if (roadQ.roadKind === 'causeway') {
    return { surfaceType: 'asphalt', surfaceLabelTh: 'สะพานข้ามมหาสมุทร' };
  }
  if (roadQ.roadKind === 'roundabout') {
    return { surfaceType: 'asphalt', surfaceLabelTh: 'วงเวียนอนุสาวรีย์ชัยฯ' };
  }
  if (roadQ.onRoad) {
    if (roadQ.biome === 'highland') {
      return { surfaceType: 'mountain_road', surfaceLabelTh: 'ถนนลาดยางบนภูเขา' };
    }
    return { surfaceType: 'asphalt', surfaceLabelTh: 'ถนนลาดยาง' };
  }

  // Off-road physical surfaces
  switch (roadQ.surfaceType) {
    case 'water':
      return {
        surfaceType: 'deep_water',
        surfaceLabelTh: roadQ.biome === 'river' ? 'ผิวน้ำแม่น้ำเจ้าพระยา' : 'ผิวน้ำทะเล / ช่องแคบ',
      };
    case 'sand':
      return { surfaceType: 'sand', surfaceLabelTh: 'ชายหาดทราย' };
    case 'concrete':
      return roadQ.distToAsphaltEdge <= 4.5
        ? { surfaceType: 'sidewalk', surfaceLabelTh: 'ทางเท้า / ฟุตบาทคอนกรีต' }
        : { surfaceType: 'concrete', surfaceLabelTh: 'ลานคอนกรีต CBD' };
    case 'grass':
      return {
        surfaceType: 'grass',
        surfaceLabelTh: roadQ.biome === 'highland' ? 'พื้นดิน / ป่าเขา' : 'พื้นดิน / สนามหญ้า',
      };
    case 'asphalt':
    default:
      return { surfaceType: 'asphalt', surfaceLabelTh: 'ถนนลาดยาง' };
  }
}
