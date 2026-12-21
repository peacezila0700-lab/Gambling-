import {
  CBD_BLOCK_SPACING_M,
  CBD_HALF_EXTENT_M,
  GpsWaypoint,
  OUTER_RING_MOTORWAY_RADIUS_M,
  SUBURB_BLOCK_SPACING_M,
  SUBURB_HALF_EXTENT_M,
  SUSPENSION_BRIDGES,
  TOLLWAY_EW,
  TOLLWAY_NS,
  getChaoPhrayaRiverCenterX,
  getChaoPhrayaRiverHalfWidth,
} from './megaWorldCore';

export type GpsManeuver = 'straight' | 'left' | 'right' | 'u_turn' | 'arrive' | 'bridge';

export interface GpsRoutePlan {
  waypoints: GpsWaypoint[];
  totalDistanceM: number;
  etaMinutes: number;
  nextTurnDistanceM: number;
  nextTurnManeuver: GpsManeuver;
  instructionTh: string;
  usesBridge: boolean;
}

/**
 * Pure road-network GPS pathfinder (zero Three.js imports).
 * Routes drivers along actual CBD/Suburban avenues, Victory Monument roundabout,
 * Chao Phraya suspension bridges, Marina Key bridge, West Highland strait bridge,
 * North Airport / South Circuit tollways, and outer ring motorways — avoiding open water!
 */
export function computeSmartRoadRoute(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  currentHeadingRad = 0,
  avgSpeedKmH = 78
): GpsRoutePlan {
  const directDist = Math.hypot(toX - fromX, toZ - fromZ);
  if (!Number.isFinite(directDist) || directDist < 32) {
    return {
      waypoints: [
        { x: fromX, z: fromZ },
        { x: toX, z: toZ },
      ],
      totalDistanceM: Math.max(0, Math.round(directDist)),
      etaMinutes: 0.1,
      nextTurnDistanceM: Math.max(0, Math.round(directDist)),
      nextTurnManeuver: 'arrive',
      instructionTh: 'ถึงจุดหมายปลายทางแล้ว',
      usesBridge: false,
    };
  }

  const pts: GpsWaypoint[] = [{ x: fromX, z: fromZ }];
  let usesBridge = false;

  const pushPt = (x: number, z: number) => {
    const prev = pts[pts.length - 1];
    if (Math.hypot(x - prev.x, z - prev.z) >= 8) {
      pts.push({ x, z });
    }
  };

  const snapRoad = (v: number, spacing: number, limit: number) =>
    Math.max(-limit, Math.min(limit, Math.round(v / spacing) * spacing));

  const gridSpacingFor = (x: number, z: number): number => {
    if (Math.abs(x) <= CBD_HALF_EXTENT_M && Math.abs(z) <= CBD_HALF_EXTENT_M) {
      return CBD_BLOCK_SPACING_M;
    }
    if (Math.abs(x) <= SUBURB_HALF_EXTENT_M && Math.abs(z) <= SUBURB_HALF_EXTENT_M) {
      return SUBURB_BLOCK_SPACING_M;
    }
    return 400;
  };

  // Detect river / strait crossings and insert exact bridge centerline approaches
  const riverAtFrom = getChaoPhrayaRiverCenterX(fromZ);
  const riverAtTo = getChaoPhrayaRiverCenterX(toZ);
  const fromWestOfRiver = fromX < riverAtFrom - 40 && Math.abs(fromZ) <= 6_500;
  const toWestOfRiver = toX < riverAtTo - 40 && Math.abs(toZ) <= 6_500;

  const fromMarina = Math.hypot(fromX - 1_900, fromZ - 1_200) < 620;
  const toMarina = Math.hypot(toX - 1_900, toZ - 1_200) < 620;

  const fromHighland = fromX < -6_600 && Math.abs(fromZ) < 3_500;
  const toHighland = toX < -6_600 && Math.abs(toZ) < 3_500;

  const fromNorthAirport = fromZ < -7_100;
  const toNorthAirport = toZ < -7_100;

  const fromSouthCircuit = fromZ > 7_100;
  const toSouthCircuit = toZ > 7_100;

  const appendGridLeg = (ax: number, az: number, bx: number, bz: number) => {
    const stepA = gridSpacingFor(ax, az);
    const stepB = gridSpacingFor(bx, bz);
    const limitA = stepA === CBD_BLOCK_SPACING_M ? CBD_HALF_EXTENT_M : SUBURB_HALF_EXTENT_M;
    const limitB = stepB === CBD_BLOCK_SPACING_M ? CBD_HALF_EXTENT_M : SUBURB_HALF_EXTENT_M;

    const rAx = snapRoad(ax, stepA, limitA);
    const rAz = snapRoad(az, stepA, limitA);
    const rBx = snapRoad(bx, stepB, limitB);
    const rBz = snapRoad(bz, stepB, limitB);

    // Move first to the nearest road line, follow avenue grid, exit cleanly to destination
    if (Math.abs(ax - rAx) <= Math.abs(az - rAz)) {
      pushPt(rAx, az);
      // Avoid routing right across Victory Monument island center (0,0)
      if (rAx === 0 && ((az < -45 && rBz > 45) || (az > 45 && rBz < -45))) {
        const s = rBz >= az ? 1 : -1;
        pushPt(0, -40 * s);
        pushPt(34, 0);
        pushPt(0, 40 * s);
      }
      pushPt(rAx, rBz);
      pushPt(rBx, rBz);
    } else {
      pushPt(ax, rAz);
      if (rAz === 0 && ((ax < -45 && rBx > 45) || (ax > 45 && rBx < -45))) {
        const s = rBx >= ax ? 1 : -1;
        pushPt(-40 * s, 0);
        pushPt(0, 34);
        pushPt(40 * s, 0);
      }
      pushPt(rBx, rAz);
      pushPt(rBx, rBz);
    }
    pushPt(bx, bz);
  };

  let curX = fromX;
  let curZ = fromZ;

  // Special bridge corridor routing when crossing island straits
  if (fromHighland !== toHighland) {
    usesBridge = true;
    const useEwToll = Math.abs(curZ - TOLLWAY_EW.z) < Math.abs(curZ) || Math.abs(toZ - TOLLWAY_EW.z) < Math.abs(toZ);
    const brZ = useEwToll ? TOLLWAY_EW.z : 0;
    const eastBank = -6_280;
    const westBank = -6_880;
    if (fromHighland) {
      appendGridLeg(curX, curZ, westBank, brZ);
      pushPt(eastBank, brZ);
      curX = eastBank;
      curZ = brZ;
    } else {
      appendGridLeg(curX, curZ, eastBank, brZ);
      pushPt(westBank, brZ);
      curX = westBank;
      curZ = brZ;
    }
  }

  if (fromNorthAirport !== toNorthAirport) {
    usesBridge = true;
    const brX = Math.abs(toX - TOLLWAY_NS.x) < 1_200 ? TOLLWAY_NS.x : 0;
    const southBank = -6_420;
    const northBank = -7_380;
    if (fromNorthAirport) {
      appendGridLeg(curX, curZ, brX, northBank);
      pushPt(brX, southBank);
      curX = brX;
      curZ = southBank;
    } else {
      appendGridLeg(curX, curZ, brX, southBank);
      pushPt(brX, northBank);
      curX = brX;
      curZ = northBank;
    }
  } else if (fromSouthCircuit !== toSouthCircuit) {
    usesBridge = true;
    const brX = Math.abs(toX - TOLLWAY_NS.x) < 1_200 ? TOLLWAY_NS.x : 0;
    const northBank = 6_420;
    const southBank = 7_380;
    if (fromSouthCircuit) {
      appendGridLeg(curX, curZ, brX, southBank);
      pushPt(brX, northBank);
      curX = brX;
      curZ = northBank;
    } else {
      appendGridLeg(curX, curZ, brX, northBank);
      pushPt(brX, southBank);
      curX = brX;
      curZ = southBank;
    }
  }

  if (fromMarina !== toMarina) {
    usesBridge = true;
    const marinaWestBank = 1_120;
    const marinaIslandEntry = 1_440;
    const bridgeZ = 1_200;
    if (fromMarina) {
      appendGridLeg(curX, curZ, marinaIslandEntry, bridgeZ);
      pushPt(marinaWestBank, bridgeZ);
      curX = marinaWestBank;
      curZ = bridgeZ;
    } else {
      appendGridLeg(curX, curZ, marinaWestBank, bridgeZ);
      pushPt(marinaIslandEntry, bridgeZ);
      curX = marinaIslandEntry;
      curZ = bridgeZ;
    }
  }

  // Chao Phraya River bridge selection (pick closest real suspension bridge along Z!)
  const curRiverCx = getChaoPhrayaRiverCenterX(curZ);
  const curRiverHw = getChaoPhrayaRiverHalfWidth(curZ);
  const curWest = curX < curRiverCx - 30 && Math.abs(curZ) <= 6_500;
  if (curWest !== toWestOfRiver && Math.abs(toZ) <= 6_500 && Math.abs(curZ) <= 6_500) {
    const ewBridges = SUSPENSION_BRIDGES.filter((b) => b.axis === 'ew' && Math.abs(b.spanEnd) < 1_200);
    if (ewBridges.length > 0) {
      let bestBr = ewBridges[0];
      let bestCost = Infinity;
      const midZ = (curZ + toZ) * 0.5;
      for (const br of ewBridges) {
        const cost = Math.abs(br.fixedCoord - midZ) + Math.abs(br.fixedCoord - curZ) * 0.25;
        if (cost < bestCost) {
          bestCost = cost;
          bestBr = br;
        }
      }
      usesBridge = true;
      const brZ = bestBr.fixedCoord;
      const westApproach = Math.min(bestBr.spanStart - bestBr.rampLen - 20, curRiverCx - curRiverHw - 40);
      const eastApproach = Math.max(bestBr.spanEnd + bestBr.rampLen + 20, curRiverCx + curRiverHw + 40);
      if (curWest) {
        appendGridLeg(curX, curZ, westApproach, brZ);
        pushPt(eastApproach, brZ);
        curX = eastApproach;
        curZ = brZ;
      } else {
        appendGridLeg(curX, curZ, eastApproach, brZ);
        pushPt(westApproach, brZ);
        curX = westApproach;
        curZ = brZ;
      }
    }
  }

  // Final leg along road grid — or outer motorway ring if far on perimeter
  const rTo = Math.hypot(toX, toZ);
  if (rTo > OUTER_RING_MOTORWAY_RADIUS_M - 300 && Math.abs(toX) > SUBURB_HALF_EXTENT_M && Math.abs(toZ) > SUBURB_HALF_EXTENT_M) {
    pushPt(toX, toZ);
  } else {
    appendGridLeg(curX, curZ, toX, toZ);
  }

  // Compute total driving distance along polyline
  let totalDistanceM = 0;
  for (let i = 1; i < pts.length; i++) {
    totalDistanceM += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }

  // Compute immediate turn-by-turn instruction in Thai
  let nextTurnDistanceM = Math.round(Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z));
  let nextTurnManeuver: GpsManeuver = usesBridge && pts.length <= 4 ? 'bridge' : 'straight';
  let instructionTh = usesBridge ? 'มุ่งหน้าข้ามสะพานตามแนวเส้นทาง' : 'ตรงไปตามถนน';

  if (pts.length >= 3) {
    const leg1Dx = pts[1].x - pts[0].x;
    const leg1Dz = pts[1].z - pts[0].z;
    const leg2Dx = pts[2].x - pts[1].x;
    const leg2Dz = pts[2].z - pts[1].z;
    const ang1 = Math.atan2(leg1Dx, leg1Dz);
    const ang2 = Math.atan2(leg2Dx, leg2Dz);
    let dAng = ((ang2 - ang1 + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (dAng < -Math.PI) dAng += Math.PI * 2;
    // In Three.js XZ (+X right, +Z forward from 0 heading): rotating heading negative turns RIGHT, positive turns LEFT
    if (nextTurnDistanceM < 28 && pts.length >= 3) {
      nextTurnDistanceM = Math.round(Math.hypot(pts[2].x - pts[1].x, pts[2].z - pts[1].z));
    }
    if (Math.abs(dAng) >= 0.45) {
      // Cross product in XZ plane: (leg1 x leg2).y = leg1Dz*leg2Dx - leg1Dx*leg2Dz
      // In top-down (+X right, +Z down), positive cross = left turn, negative = right turn
      const cross = leg1Dz * leg2Dx - leg1Dx * leg2Dz;
      if (Math.abs(dAng) > 2.4) {
        nextTurnManeuver = 'u_turn';
        instructionTh = `อีก ${nextTurnDistanceM} ม. กลับรถ`;
      } else if (cross > 0) {
        nextTurnManeuver = 'left';
        instructionTh = `อีก ${nextTurnDistanceM} ม. เลี้ยวซ้าย`;
      } else {
        nextTurnManeuver = 'right';
        instructionTh = `อีก ${nextTurnDistanceM} ม. เลี้ยวขวา`;
      }
    } else if (usesBridge) {
      nextTurnManeuver = 'bridge';
      instructionTh = `ตรงไป ${nextTurnDistanceM} ม. ข้ามสะพาน`;
    } else {
      instructionTh = `ตรงไป ${nextTurnDistanceM} ม.`;
    }
  } else {
    const targetAng = Math.atan2(toX - fromX, toZ - fromZ);
    let headingDiff = ((targetAng - currentHeadingRad + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
    if (totalDistanceM < 45) {
      nextTurnManeuver = 'arrive';
      instructionTh = 'ใกล้ถึงจุดหมายปลายทางแล้ว';
    } else if (Math.abs(headingDiff) > 2.2) {
      nextTurnManeuver = 'u_turn';
      instructionTh = `กลับรถและมุ่งหน้า ${Math.round(totalDistanceM)} ม.`;
    } else {
      instructionTh = `ตรงไปตามถนน ${Math.round(totalDistanceM)} ม.`;
    }
  }

  const speedMs = Math.max(10, avgSpeedKmH / 3.6);
  const etaMinutes = Math.max(0.1, Number(((totalDistanceM / speedMs) / 60).toFixed(1)));

  return {
    waypoints: pts,
    totalDistanceM: Math.round(totalDistanceM),
    etaMinutes,
    nextTurnDistanceM,
    nextTurnManeuver,
    instructionTh,
    usesBridge,
  };
}

/** Sample evenly spaced 3D marker positions along a GPS route polyline (for road chevrons!). */
export function sampleGpsRouteMarkers(
  waypoints: readonly GpsWaypoint[],
  spacingM = 18,
  maxMarkers = 42,
  fromX?: number,
  fromZ?: number,
  maxRangeM = 360
): Array<{ x: number; z: number; yaw: number }> {
  if (waypoints.length < 2) return [];
  const markers: Array<{ x: number; z: number; yaw: number }> = [];
  let carryDist = spacingM * 0.5;

  for (let i = 1; i < waypoints.length && markers.length < maxMarkers; i++) {
    const ax = waypoints[i - 1].x;
    const az = waypoints[i - 1].z;
    const bx = waypoints[i].x;
    const bz = waypoints[i].z;
    const dx = bx - ax;
    const dz = bz - az;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1) continue;
    const yaw = Math.atan2(dx, dz);

    let d = carryDist;
    while (d < segLen && markers.length < maxMarkers) {
      const mx = ax + (dx / segLen) * d;
      const mz = az + (dz / segLen) * d;
      if (fromX === undefined || fromZ === undefined || Math.hypot(mx - fromX, mz - fromZ) <= maxRangeM) {
        markers.push({ x: mx, z: mz, yaw });
      }
      d += spacingM;
    }
    carryDist = d - segLen;
  }
  return markers;
}
