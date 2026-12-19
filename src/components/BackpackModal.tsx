import React, { useMemo, useState } from 'react';
import { EquippedHandItem, GameState } from '../types/game';
import { BAG_ITEM_CATALOG, BagItemDef, getBagItemDef } from '../data/bagItems';

interface BackpackModalProps {
  state: GameState;
  onClose: () => void;
  onUseBagItem: (itemId: string) => void;
  onBuyBagItem: (itemId: string, qty: number) => void;
  onEquipHandItem: (item: EquippedHandItem) => void;
  onOpenTabletHub: () => void;
}

type BagFilter = 'all' | 'food_drink' | 'medicine' | 'gear';

export const BackpackModal: React.FC<BackpackModalProps> = ({
  state,
  onClose,
  onUseBagItem,
  onBuyBagItem,
  onEquipHandItem,
  onOpenTabletHub,
}) => {
  const [tab, setTab] = useState<'bag' | 'shop'>('bag');
  const [filter, setFilter] = useState<BagFilter>('all');

  const equipped = state.equippedHandItem ?? 'none';

  const matchesFilter = (cat: string): boolean => {
    if (filter === 'all') return true;
    if (filter === 'food_drink') return cat === 'food' || cat === 'drink';
    if (filter === 'medicine') return cat === 'medicine';
    return cat === 'tablet' || cat === 'weapon' || cat === 'misc';
  };

  const ownedItems = useMemo(() => {
    return (state.inventory ?? [])
      .filter((inv) => inv.qty > 0 && matchesFilter(inv.category))
      .map((inv) => ({
        inv,
        def: getBagItemDef(inv.itemId),
      }));
  }, [state.inventory, filter]);

  const shopItems = useMemo(() => {
    return BAG_ITEM_CATALOG.filter((item) => matchesFilter(item.category));
  }, [filter]);

  const totalCount = useMemo(
    () => (state.inventory ?? []).reduce((sum, it) => sum + Math.max(0, it.qty), 0),
    [state.inventory]
  );

  const renderHandLabel = (item: EquippedHandItem) => {
    if (item === 'tablet') return '📟 แท็บเล็ต SiamPad Pro';
    if (item === 'bat') return '🏏 ไม้เบสบอล';
    if (item === 'taser') return '⚡ เครื่องช็อตไฟฟ้า';
    if (item === 'katana') return '⚔️ ดาบคาตานะ';
    if (item === 'pistol') return '🔫 ปืนพกคอมแพค';
    return 'มือเปล่า';
  };

  const handleEquipClick = (def: BagItemDef) => {
    if (!def.handEquip) return;
    if (equipped === def.handEquip) {
      onEquipHandItem('none');
    } else {
      onEquipHandItem(def.handEquip);
    }
  };

  return (
    <div
      data-testid="backpack-modal"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2.5 sm:p-4 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-[#0b1120] border border-white/15 shadow-2xl flex flex-col overflow-hidden text-white">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-slate-950/90 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <span>🎒 กระเป๋าเป้พกพา</span>
              <span className="text-xs font-mono text-cyan-300">{totalCount} ชิ้น</span>
            </h2>
            <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
              <span>เงินสด: <strong className="text-emerald-400 font-mono">฿{state.cashThb.toLocaleString('th-TH')}</strong></span>
              <span>ถืออยู่ในมือ 3D: <strong className="text-amber-300">{renderHandLabel(equipped)}</strong></span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {equipped !== 'none' && (
              <button
                type="button"
                onClick={() => onEquipHandItem('none')}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold cursor-pointer"
              >
                เก็บของเข้ากระเป๋า
              </button>
            )}
            <button
              type="button"
              data-testid="backpack-close"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-rose-500/85 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Main Tabs + Category Filter */}
        <div className="px-4 pt-3 pb-2 border-b border-white/10 bg-slate-950/50 space-y-2 shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="backpack-tab-bag"
              onClick={() => setTab('bag')}
              className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                tab === 'bag'
                  ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                  : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
              }`}
            >
              🎒 ของในกระเป๋า ({totalCount})
            </button>
            <button
              type="button"
              data-testid="backpack-tab-shop"
              onClick={() => setTab('shop')}
              className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                tab === 'shop'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                  : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
              }`}
            >
              🛒 ซื้อเสบียง/ยา/อุปกรณ์ส่งด่วน 24 ชม.
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['food_drink', '🍱 อาหาร & น้ำ'],
                ['medicine', '💊 ยา & ปฐมพยาบาล'],
                ['gear', '📟 แท็บเล็ต & อาวุธ'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  filter === k
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {tab === 'bag' ? (
            ownedItems.length === 0 ? (
              <div className="py-10 text-center space-y-3 text-slate-400">
                <div className="text-3xl">🎒</div>
                <div className="text-sm font-bold text-slate-200">ยังไม่มีไอเทมในหมวดนี้</div>
                <button
                  type="button"
                  onClick={() => setTab('shop')}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  ไปซื้อเสบียง / แท็บเล็ต / ยาเข้ากระเป๋า
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ownedItems.map(({ inv, def }) => {
                  const isEquipped = Boolean(def?.handEquip && equipped === def.handEquip);
                  return (
                    <div
                      key={inv.itemId}
                      data-testid={`bag-item-${inv.itemId}`}
                      className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
                        isEquipped
                          ? 'bg-amber-950/35 border-amber-400/55'
                          : 'bg-slate-900/80 border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                            <span>{def?.icon ?? '📦'}</span>
                            <span className="truncate">{def?.nameTh ?? inv.nameTh}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {def?.descTh ?? 'ไอเทมพกพาในกระเป๋า'}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-white/10 font-mono text-[11px] font-bold text-cyan-300 shrink-0">
                          x{inv.qty}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(!def || def.consumable) && (
                          <button
                            type="button"
                            data-testid={`bag-use-${inv.itemId}`}
                            onClick={() => onUseBagItem(inv.itemId)}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                          >
                            ใช้งานทันที
                          </button>
                        )}
                        {def?.handEquip && (
                          <button
                            type="button"
                            data-testid={`bag-equip-${inv.itemId}`}
                            onClick={() => handleEquipClick(def)}
                            className={`flex-1 py-1.5 px-2.5 rounded-lg font-extrabold text-[11px] cursor-pointer ${
                              isEquipped
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                            }`}
                          >
                            {isEquipped ? '✓ ถืออยู่ในมือ 3D' : '✋ ถือในมือ 3D'}
                          </button>
                        )}
                        {def?.opensRemoteApps && (
                          <button
                            type="button"
                            data-testid="bag-open-tablet-hub"
                            onClick={() => {
                              onEquipHandItem('tablet');
                              onClose();
                              onOpenTabletHub();
                            }}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-extrabold text-[11px] cursor-pointer"
                          >
                            📈 เปิดจอแท็บเล็ต (หุ้น / พันธบัตร / ภาษี)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {shopItems.map((item) => {
                const ownedQty = (state.inventory ?? []).find((x) => x.itemId === item.itemId)?.qty ?? 0;
                const canAfford = state.cashThb >= item.priceThb;
                const nonStackOwned = !item.consumable && ownedQty > 0;
                return (
                  <div
                    key={item.itemId}
                    className="p-3 rounded-xl bg-slate-900/80 border border-white/10 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white truncate">
                          {item.icon} {item.nameTh}
                        </span>
                        <span className="text-xs font-mono font-extrabold text-amber-300 shrink-0">
                          ฿{item.priceThb.toLocaleString('th-TH')}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1">{item.descTh}</div>
                      {ownedQty > 0 && (
                        <div className="text-[10px] text-cyan-300 font-mono mt-1">ในกระเป๋ามีแล้ว {ownedQty} ชิ้น</div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`bag-buy-${item.itemId}`}
                        disabled={!canAfford || nonStackOwned}
                        onClick={() => onBuyBagItem(item.itemId, 1)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                      >
                        {nonStackOwned ? 'มีในกระเป๋าแล้ว ✓' : 'ซื้อใส่กระเป๋า +1'}
                      </button>
                      {item.consumable && (
                        <button
                          type="button"
                          disabled={state.cashThb < item.priceThb * 5}
                          onClick={() => onBuyBagItem(item.itemId, 5)}
                          className="py-1.5 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white font-bold text-[11px] cursor-pointer"
                        >
                          +5
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
