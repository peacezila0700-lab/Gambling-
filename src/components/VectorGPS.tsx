import React, { useState } from 'react';
import { CITY_ZONES } from '../data/worldZones';
import { ZoneId } from '../types/game';
import {
  CITY_LANDMARKS,
  CITY_ROAD_EW_ZS,
  CITY_ROAD_NS_XS,
  coastalHighwayX,
  VICTORY_ROUNDABOUT,
} from '../engine/cityCollisions';
import { StreetGigState, StreetGigType } from '../systems/streetMission';

interface VectorGPSProps {
  zone: ZoneId;
  playerX: number;
  playerZ: number;
  carX: number;
  carZ: number;
  inVehicle: boolean;
  isIndoors: boolean;
  headingRad: number;
  hasHelicopter: boolean;
  activeGig: StreetGigState | null;
  onBookTransit: (zoneId: ZoneId, mode: 'taxi' | 'helicopter') => void;
  onToggleHome: () => void;
  onStartStreetGig: (type: StreetGigType) => void;
  onCancelStreetGig: () => void;
}

export const VectorGPS: React.FC<VectorGPSProps> = ({
  zone,
  playerX,
  playerZ,
  carX,
  carZ,
  inVehicle,
  isIndoors,
  headingRad,
  hasHelicopter,
  activeGig,
  onBookTransit,
  onToggleHome,
  onStartStreetGig,
  onCancelStreetGig,
}) => {
  const [isTransitMenuOpen, setIsTransitMenuOpen] = useState(false);
  const [isGigMenuOpen, setIsGigMenuOpen] = useState(false);
  const activeZone = CITY_ZONES.find((z) => z.zoneId === zone) ?? CITY_ZONES[0];

  // Country-scale coordinate projection (shows full central metro, curved coast, roundabout & west mountain)
  const toMapX = (wx: number) => Math.max(3, Math.min(97, 56 + (wx / 620) * 42));
  const toMapY = (wz: number) => Math.max(3, Math.min(97, 50 + (wz / 560) * 44));

  const px = toMapX(playerX);
  const py = toMapY(playerZ);
  const cx = toMapX(carX);
  const cy = toMapY(carZ);
  const arrowDeg = 180 - (headingRad * 180) / Math.PI;

  const gx = activeGig ? toMapX(activeGig.targetX) : 0;
  const gy = activeGig ? toMapY(activeGig.targetZ) : 0;

  // Build SVG polyline for the curved Scenic Coastal Highway
  const coastalPoints = Array.from({ length: 13 }, (_, i) => {
    const z = -540 + i * 90;
    return `${toMapX(coastalHighwayX(z)).toFixed(1)},${toMapY(z).toFixed(1)}`;
  }).join(' ');

  return (
    <div
      className="absolute top-3 right-3 z-30 flex flex-col items-end gap-1.5 pointer-events-auto select-none"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        data-testid="vector-gps-radar"
        className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-[#090d16]/94 border border-white/25 shadow-xl overflow-hidden relative"
      >
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <rect x="0" y="0" width="100" height="100" fill="#0b1120" />
          {/* West Mountain Touge Highlands */}
          <path d="M 0 0 L 28 0 Q 22 45 27 100 L 0 100 Z" fill="#14532d" opacity="0.6" />
          {/* Golden Beach & Turquoise Ocean */}
          <path d="M 76 0 Q 82 50 75 100 L 84 100 Q 90 50 84 0 Z" fill="#c8a96e" opacity="0.58" />
          <path d="M 83 0 Q 89 50 83 100 L 100 100 L 100 0 Z" fill="#0891b2" opacity="0.72" />

          {/* Metro Road Network */}
          {CITY_ROAD_NS_XS.map((rx) => (
            <line
              key={`ns-${rx}`}
              x1={toMapX(rx)}
              y1="4"
              x2={toMapX(rx)}
              y2="96"
              stroke={rx === 0 ? '#64748b' : '#334155'}
              strokeWidth={rx === 0 ? '2.2' : '1.2'}
            />
          ))}
          {CITY_ROAD_EW_ZS.map((rz) => (
            <line
              key={`ew-${rz}`}
              x1="22"
              y1={toMapY(rz)}
              x2="80"
              y2={toMapY(rz)}
              stroke={rz === -140 ? '#38bdf8' : rz === 0 ? '#64748b' : '#334155'}
              strokeWidth={rz === -140 ? '2.1' : rz === 0 ? '2.2' : '1.2'}
            />
          ))}

          {/* Diagonal Sukhumvit-Rama 9 Boulevard */}
          <line
            x1={toMapX(-360)}
            y1={toMapY(-320)}
            x2={toMapX(140)}
            y2={toMapY(280)}
            stroke="#475569"
            strokeWidth="1.8"
          />

          {/* Curved Scenic Coastal Highway */}
          <polyline
            points={coastalPoints}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.6"
            opacity="0.85"
          />

          {/* Victory Monument Central Roundabout */}
          <circle
            cx={toMapX(VICTORY_ROUNDABOUT.x)}
            cy={toMapY(VICTORY_ROUNDABOUT.z)}
            r="4.2"
            fill="#0b1120"
            stroke="#94a3b8"
            strokeWidth="1.6"
          />

          {/* Physical City Landmarks (11 sculpted destinations) */}
          {CITY_LANDMARKS.map((lm) => (
            <rect
              key={lm.id}
              x={toMapX(lm.markerX) - 1.6}
              y={toMapY(lm.markerZ) - 1.6}
              width="3.2"
              height="3.2"
              rx="0.8"
              fill={lm.accentHex}
              opacity="0.96"
            />
          ))}

          {/* Active Street Gig GPS Route Line */}
          {activeGig && !isIndoors && (
            <>
              <line
                x1={px}
                y1={py}
                x2={gx}
                y2={gy}
                stroke="#facc15"
                strokeWidth="1.5"
                strokeDasharray="2.5 2"
              />
              <circle cx={gx} cy={gy} r="5.2" fill="none" stroke="#facc15" strokeWidth="1.1" opacity="0.65" />
              <circle cx={gx} cy={gy} r="2.9" fill="#fde047" stroke="#090d16" strokeWidth="0.8" />
            </>
          )}

          {/* Parked Car Marker when walking */}
          {!inVehicle && !isIndoors && (
            <rect
              x={cx - 2.4}
              y={cy - 2.4}
              width="4.8"
              height="4.8"
              rx="1.1"
              fill="#38bdf8"
              stroke="#ffffff"
              strokeWidth="0.8"
            />
          )}

          {/* Player Directional Arrow */}
          <g transform={`translate(${px}, ${py}) rotate(${arrowDeg})`}>
            <polygon points="0,-5.8 4.2,4.8 0,2.3 -4.2,4.8" fill="#34d399" stroke="#ffffff" strokeWidth="0.9" />
          </g>
        </svg>

        <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[9px] font-semibold text-white/85 pointer-events-none">
          <span className="truncate max-w-[76px]">{isIndoors ? 'ในวิลล่า 3D' : activeZone.shortTh}</span>
          <span className="font-mono-num text-cyan-300">GPS</span>
        </div>
      </div>

      {/* Enter/Exit 3D Condo / Villa (Triggers Lobby Concierge + Glass Elevator Cutscene!) */}
      <button
        type="button"
        data-testid="btn-toggle-home"
        onClick={onToggleHome}
        className={`min-h-[36px] px-3 py-1 rounded-xl font-bold text-xs shadow-lg border border-white/25 flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer ${
          isIndoors
            ? 'bg-rose-600 hover:bg-rose-500 text-white'
            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
        }`}
      >
        <span>{isIndoors ? '🌆' : '🏠'}</span>
        <span>{isIndoors ? 'ออกไปเมือง 3D' : 'เข้าบ้าน 3D'}</span>
      </button>

      {/* Street Gig Quick-Launcher */}
      {!isIndoors && (
        <button
          type="button"
          data-testid="btn-street-gig"
          onClick={() => {
            setIsTransitMenuOpen(false);
            setIsGigMenuOpen((prev) => !prev);
          }}
          className={`min-h-[36px] px-3 py-1 rounded-xl font-bold text-xs shadow-lg border flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer ${
            activeGig
              ? 'bg-amber-500 text-[#090d16] border-amber-200'
              : 'bg-amber-600/90 hover:bg-amber-500 text-white border-white/25'
          }`}
        >
          <span>🚕</span>
          <span>{activeGig ? 'กำลังรับงานขับส่ง' : 'รับงานขับส่ง ฿'}</span>
        </button>
      )}

      {isGigMenuOpen && !isIndoors && (
        <div
          data-testid="street-gig-menu"
          className="w-56 rounded-2xl bg-[#090d16]/96 border border-amber-400/35 shadow-2xl p-2 space-y-1.5"
        >
          <div className="px-2 py-1 text-[10px] font-bold text-amber-300 flex items-center justify-between border-b border-white/10">
            <span>เลือกงานวิ่งถนน Open-World</span>
            <span>เงินสดทันที</span>
          </div>
          {(
            [
              { type: 'taxi_vip' as StreetGigType, label: '🚕 แท็กซี่ VIP ส่งลูกค้า', pay: '฿3,500+' },
              { type: 'express_delivery' as StreetGigType, label: '🛵 ส่งอาหาร & พัสดุด่วน', pay: '฿2,800+' },
              { type: 'street_race' as StreetGigType, label: '🏁 สตรีทเรซเช็คพอยต์', pay: '฿5,500+' },
            ] as const
          ).map((item) => (
            <button
              key={item.type}
              type="button"
              data-testid={`start-gig-${item.type}`}
              onClick={() => {
                onStartStreetGig(item.type);
                setIsGigMenuOpen(false);
              }}
              className="w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-amber-500/20 text-white flex items-center justify-between cursor-pointer"
            >
              <span className="truncate">{item.label}</span>
              <span className="font-mono-num text-[10px] text-emerald-300 shrink-0">{item.pay}</span>
            </button>
          ))}
          {activeGig && (
            <button
              type="button"
              data-testid="cancel-gig-btn"
              onClick={() => {
                onCancelStreetGig();
                setIsGigMenuOpen(false);
              }}
              className="w-full px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-600/80 hover:bg-rose-500 text-white cursor-pointer"
            >
              ✕ ยกเลิกงานปัจจุบัน
            </button>
          )}
        </div>
      )}

      {/* GrabCar Taxi / Private Helicopter Transit (Replaces Magic Instant Warp!) */}
      <button
        type="button"
        data-testid="btn-taxi-transit"
        onClick={() => {
          setIsGigMenuOpen(false);
          setIsTransitMenuOpen((prev) => !prev);
        }}
        className="min-h-[36px] px-3 py-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-lg border border-white/25 flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
      >
        <span>{hasHelicopter ? '🚁' : '🚕'}</span>
        <span>{hasHelicopter ? 'เรียกแท็กซี่ / ฮ.' : 'เรียก GrabCar'}</span>
      </button>

      {isTransitMenuOpen && (
        <div
          data-testid="taxi-transit-menu"
          className="w-60 rounded-2xl bg-[#090d16]/96 border border-white/20 shadow-2xl p-2 space-y-1.5 max-h-[60vh] overflow-y-auto"
        >
          <div className="px-2 py-1 text-[10px] font-bold text-cyan-300 flex items-center justify-between border-b border-white/10">
            <span>เรียก GrabCar VIP / เฮลิคอปเตอร์</span>
            <span className="font-mono-num text-amber-300">฿120</span>
          </div>
          {CITY_ZONES.map((z) => {
            const isCurrent = !isIndoors && z.zoneId === zone;
            return (
              <div
                key={z.zoneId}
                className={`px-2 py-1.5 rounded-xl text-xs flex items-center justify-between gap-1.5 ${
                  isCurrent
                    ? 'bg-emerald-500/15 border border-emerald-400/35'
                    : 'bg-white/5 border border-white/8'
                }`}
              >
                <span className="truncate font-semibold text-white">{z.shortTh}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-testid={`taxi-go-${z.zoneId}`}
                    onClick={() => {
                      onBookTransit(z.zoneId, 'taxi');
                      setIsTransitMenuOpen(false);
                    }}
                    className="px-2 py-1 rounded-lg bg-cyan-500 text-[#090d16] text-[10px] font-extrabold cursor-pointer active:scale-95"
                  >
                    🚕 ไป
                  </button>
                  {hasHelicopter && (
                    <button
                      type="button"
                      data-testid={`heli-go-${z.zoneId}`}
                      onClick={() => {
                        onBookTransit(z.zoneId, 'helicopter');
                        setIsTransitMenuOpen(false);
                      }}
                      className="px-2 py-1 rounded-lg bg-amber-400 text-[#090d16] text-[10px] font-extrabold cursor-pointer active:scale-95"
                    >
                      🚁 บิน
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
