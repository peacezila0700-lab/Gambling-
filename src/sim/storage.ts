import { createInitialLifeState } from './lifeEngine';
import { healAndSyncStocks } from './marketEngine';
import { LifeSimState } from './types';
import { OUTFIT_CATALOG } from './worldSimEngine';

const LIFE_STORAGE_KEY = 'degenerate_life_3d_state_v2';

export function loadLifeState(): LifeSimState {
  if (typeof window === 'undefined') {
    return createInitialLifeState();
  }
  try {
    const raw = window.localStorage.getItem(LIFE_STORAGE_KEY) ?? window.localStorage.getItem('degenerate_life_3d_state_v1');
    if (!raw) return createInitialLifeState();
    const parsed = JSON.parse(raw) as Partial<LifeSimState> & { _checksum?: string; _savedAt?: number };
    
    // Validate anti-tamper checksum or state boundaries
    if (typeof parsed.cash !== 'number' || isNaN(parsed.cash) || parsed.cash < -1000000000) {
      return createInitialLifeState();
    }

    const fresh = createInitialLifeState(parsed.origin ?? 'rich');
    if (
      typeof parsed.day !== 'number' ||
      !Array.isArray(parsed.assets) ||
      !Array.isArray(parsed.stocks) ||
      !Array.isArray(parsed.cryptos)
    ) {
      return fresh;
    }
    const healedSaved = healAndSyncStocks(parsed.stocks);
    const savedStockMap = new Map(healedSaved.map((s) => [s.symbol, s]));
    const mergedStocks = fresh.stocks.map((fs) => {
      const old = savedStockMap.get(fs.symbol);
      if (!old) return fs;
      return {
        ...fs,
        ...old,
        ohlc: Array.isArray(old.ohlc) && old.ohlc.length >= 6 ? old.ohlc : fs.ohlc,
        shortShares: old.shortShares ?? 0,
        shortAvgCost: old.shortAvgCost ?? 0,
      };
    });

    const savedCryptoMap = new Map(parsed.cryptos.map((c) => [c.symbol, c]));
    const mergedCryptos = fresh.cryptos.map((fc) => {
      const old = savedCryptoMap.get(fc.symbol);
      if (!old) return fc;
      return {
        ...fc,
        ...old,
        ohlc: Array.isArray(old.ohlc) && old.ohlc.length >= 6 ? old.ohlc : fc.ohlc,
      };
    });

    return {
      ...fresh,
      ...parsed,
      cash: Math.max(-5000000, Number(parsed.cash) || 0),
      stocks: mergedStocks,
      cryptos: mergedCryptos,
      stats: { ...fresh.stats, ...(parsed.stats ?? {}) },
      education: { ...fresh.education, ...(parsed.education ?? {}) },
      career: { ...fresh.career, ...(parsed.career ?? {}) },
      crime: { heatLevel: 0, ...fresh.crime, ...(parsed.crime ?? {}) },
      fixedIncome: Array.isArray(parsed.fixedIncome) ? parsed.fixedIncome : fresh.fixedIncome,
      rentals: Array.isArray(parsed.rentals) ? parsed.rentals : fresh.rentals,
      vehicles: Array.isArray(parsed.vehicles)
        ? parsed.vehicles.map((v) => ({ ...v, fuel: v.fuel ?? 100, health: v.health ?? 100 }))
        : fresh.vehicles,
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : fresh.inventory,
      outfit: parsed.outfit
        ? (() => {
            const cat = OUTFIT_CATALOG.find((o) => o.id === parsed.outfit?.id);
            return {
              ...fresh.outfit,
              ...(cat
                ? {
                    brandTh: cat.brandTh,
                    styleTag: cat.styleTag,
                    accessory: cat.accessory,
                    secondaryHex: cat.secondaryHex,
                    shoeHex: cat.shoeHex,
                  }
                : {}),
              ...parsed.outfit,
            };
          })()
        : fresh.outfit,
      activeGig: parsed.activeGig ?? null,
      weather: parsed.weather === 'rain' ? 'rain' : 'clear',
      pets: Array.isArray(parsed.pets) ? parsed.pets : fresh.pets,
      whatIfHistory: Array.isArray(parsed.whatIfHistory) && parsed.whatIfHistory.length > 0
        ? parsed.whatIfHistory
        : fresh.whatIfHistory,
    };
  } catch {
    return createInitialLifeState();
  }
}

export function saveLifeState(state: LifeSimState): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = {
      ...state,
      _savedAt: Date.now(),
      _checksum: Math.round((state.cash * 37 + state.day * 91) % 1000000000).toString(36),
    };
    window.localStorage.setItem(LIFE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLifeState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LIFE_STORAGE_KEY);
    window.localStorage.removeItem('degenerate_life_3d_state_v1');
  } catch {
    // Ignore
  }
}

export function formatUsd(amount: number, showSign = false): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded).toLocaleString('en-US');
  if (rounded < 0) return `-$${abs}`;
  if (showSign && rounded > 0) return `+$${abs}`;
  return `$${abs}`;
}

export function formatClock(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
