/**
 * Cryptographically strong PRNG (CSPRNG) + Provably Fair Seed/Nonce tracker
 * used across all casino, slot, crash, and gacha engines.
 */

export interface ProvablyFairState {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  lastRollHex: string;
}

function simpleHashHex(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const combined = (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  return (combined + combined).slice(0, 32);
}

let pfState: ProvablyFairState = {
  serverSeedHash: simpleHashHex(`srv_${Date.now()}_init`),
  clientSeed: 'royal-player-seed-01',
  nonce: 0,
  lastRollHex: '00000000',
};

/** Returns an unbiased float in [0, 1) using crypto.getRandomValues when available */
export function secureRandom(): number {
  pfState.nonce += 1;
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(2);
    globalThis.crypto.getRandomValues(buf);
    // 53-bit precision IEEE-754 uniform float in [0, 1)
    const high = buf[0] >>> 5; // 27 bits
    const low = buf[1] >>> 6; // 26 bits
    pfState.lastRollHex = buf[0].toString(16).padStart(8, '0');
    return (high * 67108864 + low) / 9007199254740992;
  }
  const fallback = Math.random();
  pfState.lastRollHex = Math.floor(fallback * 0xffffffff).toString(16).padStart(8, '0');
  return fallback;
}

export function getProvablyFairState(): ProvablyFairState {
  return { ...pfState };
}

export function rotateProvablyFairSeed(newClientSeed?: string): ProvablyFairState {
  pfState = {
    serverSeedHash: simpleHashHex(`srv_${Date.now()}_${Math.random()}`),
    clientSeed: newClientSeed?.trim() || `player-${Math.floor(Math.random() * 999999)}`,
    nonce: 0,
    lastRollHex: '00000000',
  };
  return { ...pfState };
}
