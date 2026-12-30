import React, { useState } from 'react';
import { GameStats, HouseDecorThemeId, PlacedFurnitureItem, PlacedFurnitureKind } from '../types/game';
import type { MoodSummary } from '../systems/moodletsEngine';

export interface BuildCatalogItem {
  kind: PlacedFurnitureKind;
  nameTh: string;
  icon: string;
  priceThb: number;
  comfortBonus: number;
  securityBonus: number;
  descTh: string;
}

export const HOUSE_DECOR_THEMES: ReadonlyArray<{
  id: HouseDecorThemeId;
  label: string;
  swatch: string;
}> = [
  { id: 'warm_oak', label: 'Modern Warm Oak', swatch: '#d6bfa2' },
  { id: 'dark_marble', label: 'Dark Luxury Marble', swatch: '#334155' },
  { id: 'cyber_neon', label: 'Cyber Neon Loft', swatch: '#0284c7' },
  { id: 'muji_minimal', label: 'Japanese Muji', swatch: '#f4efe6' },
];

export const BUILD_FURNITURE_CATALOG: readonly BuildCatalogItem[] = [
  { kind: 'hidden_safe', nameTh: 'ตู้เซฟนิรภัยลับ', icon: '🔐', priceThb: 45000, comfortBonus: 2, securityBonus: 35, descTh: 'ซ่อนเงินสด/เงินเทาหนีการอายัดบัญชี' },
  { kind: 'cctv_system', nameTh: 'ระบบกล้อง CCTV 360°', icon: '📹', priceThb: 28000, comfortBonus: 3, securityBonus: 40, descTh: 'ลดความเสี่ยงโดนปล้น/แก๊งทวงหนี้บุกบ้าน' },
  { kind: 'bathtub_spa', nameTh: 'อ่างจากุซซี่สปา', icon: '🛁', priceThb: 65000, comfortBonus: 18, securityBonus: 0, descTh: 'ฟื้นความสะอาด+ความสบาย+ลดเครียดเต็มร้อย' },
  { kind: 'gym_rack', nameTh: 'โฮมยิม Power Rack', icon: '🏋️', priceThb: 52000, comfortBonus: 8, securityBonus: 0, descTh: 'ฝึกความฟิต สร้างกล้าม เพิ่มพลังชีวิต' },
  { kind: 'stove_pro', nameTh: 'เตาเชฟมืออาชีพ', icon: '🍳', priceThb: 38000, comfortBonus: 10, securityBonus: 0, descTh: 'ทำอาหารคุณภาพสูงที่บ้าน ลดค่ากิน' },
  { kind: 'dining_table', nameTh: 'โต๊ะอาหารไม้สัก', icon: '🍽️', priceThb: 22000, comfortBonus: 12, securityBonus: 0, descTh: 'นั่งทานอาหาร + เพิ่มความสุข' },
  { kind: 'sofa_lounge', nameTh: 'โซฟาหนังอิตาลี', icon: '🛋️', priceThb: 42000, comfortBonus: 16, securityBonus: 0, descTh: 'พักผ่อนเพิ่ม Comfort & Fun' },
  { kind: 'bed_modern', nameTh: 'เตียงนุ่ม King Suite', icon: '🛏️', priceThb: 58000, comfortBonus: 22, securityBonus: 0, descTh: 'นอนหลับฟื้น Energy ไวขึ้น' },
  { kind: 'pc_desk', nameTh: 'โต๊ะเกมมิ่ง RGB', icon: '🖥️', priceThb: 32000, comfortBonus: 10, securityBonus: 0, descTh: 'มุมทำงานสายเทค/สตรีมเมอร์' },
  { kind: 'tv_oled', nameTh: 'ทีวี 8K Home Cinema', icon: '📺', priceThb: 75000, comfortBonus: 20, securityBonus: 0, descTh: 'ดูหนังฟื้น Fun สูงสุด' },
  { kind: 'fridge_smart', nameTh: 'ตู้เย็น Smart AI', icon: '🧊', priceThb: 36000, comfortBonus: 8, securityBonus: 0, descTh: 'เก็บวัตถุดิบสดพร้อมกินตลอดเวลา' },
  { kind: 'plant_palm', nameTh: 'ต้นปาล์มมินิมอล', icon: '🌴', priceThb: 6500, comfortBonus: 6, securityBonus: 0, descTh: 'ตกแต่งห้องให้สดชื่นน่าอยู่' },
  { kind: 'wall_partition', nameTh: 'ผนังกั้นห้อง (ย้ายได้)', icon: '🧱', priceThb: 8500, comfortBonus: 5, securityBonus: 4, descTh: 'กั้นแบ่งโซนห้องจริง หมุน/ย้ายตำแหน่งอิสระ' },
  { kind: 'door_partition', nameTh: 'ผนังพร้อมประตูเปิด-ปิด', icon: '🚪', priceThb: 14000, comfortBonus: 8, securityBonus: 6, descTh: 'กั้นห้องพร้อมบานประตูสวิงเปิดอัตโนมัติเมื่อเดินเข้าใกล้' },
  { kind: 'arcade_cabinet', nameTh: 'ตู้เกมอาร์เคดเรโทร', icon: '🕹️', priceThb: 48000, comfortBonus: 14, securityBonus: 0, descTh: 'ตู้เกมนีออนจอ CRT ฟื้น Fun & ลดเครียด' },
  { kind: 'pool_table', nameTh: 'โต๊ะพูลสักหลาดเขียว', icon: '🎱', priceThb: 89000, comfortBonus: 18, securityBonus: 0, descTh: 'โต๊ะสนุ๊ก/พูลหรูประจำห้องนั่งเล่น' },
  { kind: 'mini_bar', nameTh: 'เคาน์เตอร์มินิบาร์ VIP', icon: '🍸', priceThb: 68000, comfortBonus: 15, securityBonus: 0, descTh: 'มินิบาร์หินอ่อนพร้อมไฟส่องขวดสุดหรู' },
  { kind: 'aquarium_wall', nameTh: 'ตู้ปลาทะเลติดผนัง', icon: '🐠', priceThb: 92000, comfortBonus: 20, securityBonus: 0, descTh: 'ตู้ปลานีออนสีฟ้าสร้างบรรยากาศผ่อนคลาย' },
  { kind: 'bookshelf_lux', nameTh: 'ชั้นหนังสือไม้โอ๊คสูง', icon: '📚', priceThb: 29000, comfortBonus: 10, securityBonus: 0, descTh: 'ชั้นหนังสือบิวท์อินแต่งบ้านสไตล์หรู' },
  { kind: 'floor_lamp_arc', nameTh: 'โคมไฟตั้งพื้นโค้ง', icon: '🪔', priceThb: 12500, comfortBonus: 8, securityBonus: 0, descTh: 'โคมไฟอาร์คทองเหลืองให้แสงอบอุ่น' },
  { kind: 'rug_persian', nameTh: 'พรมเปอร์เซียทอหรู', icon: '🧶', priceThb: 18500, comfortBonus: 9, securityBonus: 0, descTh: 'พรมทอเนื้อนุ่มปูกลางห้องเดินทับได้' },
  { kind: 'car_sim_rig', nameTh: 'ชุดซิมขับรถ F1 3 จอ', icon: '🏎️', priceThb: 115000, comfortBonus: 22, securityBonus: 0, descTh: 'เบาะบักเก็ต+พวงมาลัยไดเรกต์ไดรฟ์+3 จอโค้ง' },
];

interface InteriorBuildModalProps {
  isOpen: boolean;
  cashThb: number;
  safeCashThb: number;
  stats: GameStats;
  moodSummary?: MoodSummary;
  placedFurniture: PlacedFurnitureItem[];
  selectedId: string | null;
  interiorTheme?: HouseDecorThemeId;
  onChangeInteriorTheme?: (theme: HouseDecorThemeId) => void;
  onSelect: (id: string | null) => void;
  onBuyPlace: (item: BuildCatalogItem) => void;
  onMove: (id: string, dx: number, dz: number) => void;
  onRotate: (id: string) => void;
  onSell: (id: string) => void;
  onQuickHomeAction: (action: 'shower' | 'cook' | 'workout' | 'nap' | 'stash_safe' | 'withdraw_safe') => void;
  onSleepDay?: () => void;
  onClose: () => void;
}

export const InteriorBuildModal: React.FC<InteriorBuildModalProps> = ({
  isOpen,
  cashThb,
  safeCashThb,
  stats,
  moodSummary,
  placedFurniture,
  selectedId,
  interiorTheme = 'warm_oak',
  onChangeInteriorTheme,
  onSelect,
  onBuyPlace,
  onMove,
  onRotate,
  onSell,
  onQuickHomeAction,
  onSleepDay,
  onClose,
}) => {
  const [tab, setTab] = useState<'buy' | 'arrange' | 'sims'>('buy');
  if (!isOpen) return null;

  const selectedItem = placedFurniture.find((p) => p.id === selectedId) ?? null;
  const totalComfort = placedFurniture.reduce(
    (acc, p) => acc + (BUILD_FURNITURE_CATALOG.find((c) => c.kind === p.kind)?.comfortBonus ?? 0),
    0
  );
  const totalSecurity = Math.min(
    100,
    placedFurniture.reduce(
      (acc, p) => acc + (BUILD_FURNITURE_CATALOG.find((c) => c.kind === p.kind)?.securityBonus ?? 0),
      0
    )
  );
  const hasSafe = placedFurniture.some((p) => p.kind === 'hidden_safe');

  return (
    <div
      data-testid="interior-build-modal"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[96vw] max-w-4xl bg-[#090d16]/95 border border-cyan-400/35 rounded-2xl shadow-2xl p-3 text-slate-100"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
        <div className="flex items-center gap-2">
          <span className="text-base font-black text-cyan-300">🏠 The Sims Build &amp; Life Mode</span>
          <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono-num">
            เงินสด ฿{cashThb.toLocaleString('en-US')}
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200">
            สบาย +{totalComfort} • ปลอดภัย {totalSecurity}%
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {(['buy', 'arrange', 'sims'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                tab === t ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {t === 'buy' ? '🛒 ซื้อวาง 3D' : t === 'arrange' ? `📐 จัดห้อง (${placedFurniture.length})` : '🧬 ชีวิตในบ้าน'}
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-600/90 hover:bg-rose-500 text-white cursor-pointer"
          >
            ปิด
          </button>
        </div>
      </div>

      {onChangeInteriorTheme && (
        <div className="flex flex-wrap items-center gap-1.5 mb-2 pb-2 border-b border-white/10">
          <span className="text-[11px] font-bold text-slate-300 mr-1">🎨 ธีมผนัง &amp; พื้น:</span>
          {HOUSE_DECOR_THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              data-testid={`decor-theme-${theme.id}`}
              onClick={() => onChangeInteriorTheme(theme.id)}
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                interiorTheme === theme.id
                  ? 'border-cyan-300 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/10 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/30 inline-block"
                style={{ backgroundColor: theme.swatch }}
              />
              <span>{theme.label}</span>
            </button>
          ))}
        </div>
      )}

      {tab === 'buy' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
          {BUILD_FURNITURE_CATALOG.map((item) => {
            const canAfford = cashThb >= item.priceThb;
            return (
              <button
                key={item.kind}
                type="button"
                disabled={!canAfford}
                onClick={() => onBuyPlace(item)}
                className={`text-left p-2 rounded-xl border transition cursor-pointer ${
                  canAfford
                    ? 'bg-slate-900/90 border-white/15 hover:border-cyan-400/60'
                    : 'bg-slate-900/40 border-white/5 opacity-50 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    {item.icon} {item.nameTh}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{item.descTh}</div>
                <div className="flex items-center justify-between mt-1.5 text-[11px] font-mono-num">
                  <span className="text-amber-300 font-bold">฿{item.priceThb.toLocaleString('en-US')}</span>
                  <span className="text-cyan-300">+{item.comfortBonus} สบาย</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'arrange' && (
        <div className="flex flex-col sm:flex-row gap-3 items-start">
          <div className="flex-1 flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
            {placedFurniture.length === 0 ? (
              <div className="text-xs text-slate-400 py-4">ยังไม่ได้วางเฟอร์นิเจอร์ในห้อง ไปที่แท็บ "ซื้อวาง 3D" ได้เลย</div>
            ) : (
              placedFurniture.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelect(p.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    selectedId === p.id
                      ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                      : 'bg-slate-900 border-white/10 text-slate-300'
                  }`}
                >
                  {p.nameTh} ({p.x.toFixed(1)}, {p.z.toFixed(1)})
                </button>
              ))
            )}
          </div>
          {selectedItem && (
            <div className="w-full sm:w-64 bg-slate-900/95 border border-cyan-400/30 rounded-xl p-2.5 flex flex-col gap-2">
              <div className="text-xs font-bold text-cyan-200">กำลังขยับ: {selectedItem.nameTh}</div>
              <div className="grid grid-cols-3 gap-1">
                <div />
                <button type="button" onClick={() => onMove(selectedItem.id, 0, -0.5)} className="py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer">▲</button>
                <div />
                <button type="button" onClick={() => onMove(selectedItem.id, -0.5, 0)} className="py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer">◀</button>
                <button type="button" onClick={() => onRotate(selectedItem.id)} className="py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-xs font-bold cursor-pointer">↻ 90°</button>
                <button type="button" onClick={() => onMove(selectedItem.id, 0.5, 0)} className="py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer">▶</button>
                <div />
                <button type="button" onClick={() => onMove(selectedItem.id, 0, 0.5)} className="py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer">▼</button>
                <div />
              </div>
              <button
                type="button"
                onClick={() => onSell(selectedItem.id)}
                className="w-full py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
              >
                ขายคืน (ได้ ฿{Math.round(selectedItem.costThb * 0.7).toLocaleString('en-US')})
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'sims' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-2">
            {moodSummary && (
              <div
                data-testid="interior-mood-summary"
                className={`rounded-xl border px-2.5 py-2 flex flex-col gap-1.5 ${moodSummary.badgeClass}`}
              >
                <div className="flex items-center justify-between text-[11px] font-extrabold">
                  <span>
                    {moodSummary.icon} อารมณ์ตอนนี้: {moodSummary.labelTh}
                  </span>
                  <span className="font-mono-num text-[10px] opacity-85">
                    งาน x{moodSummary.careerPerfMult.toFixed(2)} · ฝึก x{moodSummary.trainingMult.toFixed(2)}
                  </span>
                </div>
                {moodSummary.activeMoodlets.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {moodSummary.activeMoodlets.slice(0, 4).map((m) => (
                      <span
                        key={m.id}
                        title={m.reasonTh}
                        className="px-1.5 py-0.5 rounded bg-black/35 border border-white/15 text-[10px] font-semibold"
                      >
                        {m.icon} {m.titleTh}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {[
                ['⚡ พลังงาน', stats.energy],
                ['🍜 อิ่มท้อง', stats.hunger],
                ['🧼 ความสะอาด', stats.hygiene ?? 82],
                ['🚽 ขับถ่าย', stats.bladder ?? 85],
                ['🗣️ สังคม', stats.social ?? 75],
                ['🎮 ความสนุก', stats.fun ?? 78],
                ['🛋️ ความสบาย', stats.comfort ?? 80],
                ['💪 ความฟิต', stats.fitness ?? 55],
              ].map(([label, val]) => (
                <div key={String(label)} className="bg-slate-900/90 rounded-lg p-1.5 border border-white/10">
                  <div className="flex justify-between text-[10px] mb-1">
                    <span>{label}</span>
                    <span className="font-mono-num font-bold text-cyan-300">{Math.round(Number(val))}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                    <div
                      className={`h-full ${Number(val) < 30 ? 'bg-rose-500' : Number(val) < 60 ? 'bg-amber-400' : 'bg-emerald-400'}`}
                      style={{ width: `${Math.max(0, Math.min(100, Number(val)))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => onQuickHomeAction('shower')} className="py-2 px-2 rounded-lg bg-sky-600/85 hover:bg-sky-500 text-xs font-bold cursor-pointer">
                🚿 อาบน้ำ &amp; เข้าห้องน้ำ
              </button>
              <button type="button" onClick={() => onQuickHomeAction('cook')} className="py-2 px-2 rounded-lg bg-amber-600/85 hover:bg-amber-500 text-xs font-bold cursor-pointer">
                🍳 ทำอาหารกินเอง (-฿120)
              </button>
              <button type="button" onClick={() => onQuickHomeAction('workout')} className="py-2 px-2 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-xs font-bold cursor-pointer">
                🏋️ ออกกำลังกายเพิ่มฟิต
              </button>
              <button type="button" onClick={() => onQuickHomeAction('nap')} className="py-2 px-2 rounded-lg bg-indigo-600/85 hover:bg-indigo-500 text-xs font-bold cursor-pointer">
                😴 งีบพักเอาแรง (+35⚡)
              </button>
            </div>
            {onSleepDay && (
              <button
                type="button"
                data-testid="home-btn-sleep-day"
                onClick={onSleepDay}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-amber-500 hover:brightness-110 text-white text-xs font-extrabold shadow-lg cursor-pointer active:scale-[0.99]"
              >
                🌙 นอนหลับข้ามวัน (เช้าวันใหม่ + เหตุการณ์ชีวิต BitLife)
              </button>
            )}
            <div className="bg-slate-900/90 border border-amber-400/25 rounded-lg p-2 flex items-center justify-between gap-2">
              <div className="text-[11px]">
                <div className="font-bold text-amber-300">🔐 ตู้เซฟลับในบ้าน: ฿{safeCashThb.toLocaleString('en-US')}</div>
                <div className="text-[10px] text-slate-400">
                  {hasSafe ? 'ปลอดอายัดบัญชีแม้ติดหนี้/โดนตำรวจจับ' : 'ซื้อวาง "ตู้เซฟนิรภัยลับ" ก่อนใช้งาน'}
                </div>
              </div>
              {hasSafe && (
                <div className="flex gap-1">
                  <button type="button" onClick={() => onQuickHomeAction('stash_safe')} className="px-2 py-1 rounded bg-amber-500 text-slate-950 text-[10px] font-black cursor-pointer">
                    เก็บ +50k
                  </button>
                  <button type="button" onClick={() => onQuickHomeAction('withdraw_safe')} className="px-2 py-1 rounded bg-slate-700 text-white text-[10px] font-bold cursor-pointer">
                    ถอน
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
