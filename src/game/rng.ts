/**
 * Cryptographically strong PRNG (CSPRNG) + Synchronous HMAC-SHA256 Provably Fair Seed/Nonce tracker
 * used across all casino, slot, crash, and gacha engines.
 */

export interface ProvablyFairState {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  lastRollHex: string;
  previousServerSeed?: string;
  previousServerSeedHash?: string;
  previousClientSeed?: string;
  previousNonce?: number;
}

const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const H256_INIT = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
] as const;

const rotr = (v: number, n: number) => (v >>> n) | (v << (32 - n));

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
  }
  return new Uint8Array(bytes);
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const H = new Uint32Array(H256_INIT);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = dv.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = H[0], b = H[1], c = H[2], d = H[3];
    let e = H[4], f = H[5], g = H[6], h = H[7];

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e;
      e = (d + temp1) >>> 0;
      d = c; c = b; b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outDv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) outDv.setUint32(i * 4, H[i], false);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return s;
}

export function sha256Hex(input: string): string {
  return bytesToHex(sha256Bytes(utf8ToBytes(input)));
}

export function hmacSha256Hex(key: string, message: string): string {
  let keyBytes = utf8ToBytes(key);
  if (keyBytes.length > 64) {
    keyBytes = sha256Bytes(keyBytes);
  }
  const blockKey = new Uint8Array(64);
  blockKey.set(keyBytes);

  const oKeyPad = new Uint8Array(64);
  const iKeyPad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    oKeyPad[i] = blockKey[i] ^ 0x5c;
    iKeyPad[i] = blockKey[i] ^ 0x36;
  }

  const msgBytes = utf8ToBytes(message);
  const inner = new Uint8Array(64 + msgBytes.length);
  inner.set(iKeyPad);
  inner.set(msgBytes, 64);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(oKeyPad);
  outer.set(innerHash, 64);
  return bytesToHex(sha256Bytes(outer));
}

function generateCryptoHex(byteLength = 32): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint8Array(byteLength);
    globalThis.crypto.getRandomValues(arr);
    return bytesToHex(arr);
  }
  let out = '';
  for (let i = 0; i < byteLength; i++) {
    out += Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
  }
  return out;
}

/** Deterministic Provably Fair float in [0, 1) from HMAC-SHA256(serverSeed, `${clientSeed}:${nonce}:${cursor}`) */
export function provablyFairFloat(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  cursor = 0
): { value: number; digestHex: string } {
  const digestHex = hmacSha256Hex(serverSeed, `${clientSeed}:${nonce}:${cursor}`);
  // Use top 52 bits for exact IEEE-754 uniform float without precision loss
  const top52 = parseInt(digestHex.slice(0, 13), 16);
  return {
    value: top52 / 0x10000000000000,
    digestHex,
  };
}

export function verifyProvablyFairRoll(params: {
  serverSeed: string;
  expectedServerSeedHash?: string;
  clientSeed: string;
  nonce: number;
  cursor?: number;
}): {
  validSeedHash: boolean;
  serverSeedHash: string;
  digestHex: string;
  rollHex16: string;
  floatValue: number;
} {
  const serverSeedHash = sha256Hex(params.serverSeed);
  const validSeedHash = params.expectedServerSeedHash
    ? serverSeedHash.toLowerCase() === params.expectedServerSeedHash.toLowerCase()
    : true;
  const { value, digestHex } = provablyFairFloat(
    params.serverSeed,
    params.clientSeed,
    params.nonce,
    params.cursor ?? 0
  );
  return {
    validSeedHash,
    serverSeedHash,
    digestHex,
    rollHex16: digestHex.slice(0, 16),
    floatValue: value,
  };
}

let activeServerSeed = generateCryptoHex(32);

let pfState: ProvablyFairState = {
  serverSeedHash: sha256Hex(activeServerSeed),
  clientSeed: 'royal-player-seed-01',
  nonce: 0,
  lastRollHex: '0000000000000000',
};

/** Returns a Provably Fair uniform float in [0, 1) derived from active Server Seed + Client Seed + Nonce */
export function secureRandom(): number {
  pfState.nonce += 1;
  const { value, digestHex } = provablyFairFloat(activeServerSeed, pfState.clientSeed, pfState.nonce, 0);
  pfState.lastRollHex = digestHex.slice(0, 16);
  return value;
}

export function getProvablyFairState(): ProvablyFairState {
  return { ...pfState };
}

export function rotateProvablyFairSeed(newClientSeed?: string): ProvablyFairState {
  const previousServerSeed = activeServerSeed;
  const previousServerSeedHash = pfState.serverSeedHash;
  const previousClientSeed = pfState.clientSeed;
  const previousNonce = pfState.nonce;

  activeServerSeed = generateCryptoHex(32);
  const nextClient = newClientSeed?.trim() || `player-${generateCryptoHex(4)}`;
  pfState = {
    serverSeedHash: sha256Hex(activeServerSeed),
    clientSeed: nextClient,
    nonce: 0,
    lastRollHex: '0000000000000000',
    previousServerSeed,
    previousServerSeedHash,
    previousClientSeed,
    previousNonce,
  };
  return { ...pfState };
}
