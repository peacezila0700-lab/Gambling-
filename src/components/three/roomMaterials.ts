import * as THREE from 'three';
import { HousingTier } from '../../sim/types';

export interface ProceduralTextures {
  woodColor: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  plasterColor: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  cityLuxury: THREE.CanvasTexture;
  cityAlley: THREE.CanvasTexture;
  monitorMain: THREE.CanvasTexture;
  monitorSide: THREE.CanvasTexture;
  monitorMainCanvas: HTMLCanvasElement;
  monitorSideCanvas: HTMLCanvasElement;
  phoneScreen: THREE.CanvasTexture;
  phoneCanvas: HTMLCanvasElement;
  debtNotice: THREE.CanvasTexture;
  dispose: () => void;
}

function makeWoodTextures(maxAniso: number): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#4a3222';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle architectural walnut grain planks
  for (let p = 0; p < 8; p += 1) {
    const y0 = p * 64;
    const tone = 56 + ((p * 17) % 18);
    ctx.fillStyle = `rgb(${tone + 18}, ${tone - 6}, ${tone - 22})`;
    ctx.fillRect(0, y0, 512, 62);
    ctx.fillStyle = 'rgba(20, 10, 5, 0.42)';
    ctx.fillRect(0, y0 + 62, 512, 2);

    for (let i = 0; i < 42; i += 1) {
      const gy = y0 + (i / 42) * 62;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(26, 14, 7, 0.22)' : 'rgba(130, 92, 62, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 64) {
        const wave = Math.sin(x * 0.015 + p * 1.3 + i * 0.4) * 2.2;
        ctx.lineTo(x, gy + wave);
      }
      ctx.stroke();
    }
  }

  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    const g = 112 + Math.floor(Math.sin(y * 0.45) * 18);
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(0, y, 256, 2);
  }
  for (let p = 0; p < 8; p += 1) {
    bctx.fillStyle = '#2a2a2a';
    bctx.fillRect(0, p * 32 + 31, 256, 1);
  }

  const color = new THREE.CanvasTexture(c);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;
  color.repeat.set(3, 3);
  color.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(b);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);

  return { color, bump };
}

function makePlasterTextures(maxAniso: number): { color: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2b2f38';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    const r = 4 + (i % 14);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.03)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const v = 108 + (i % 38);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(x, y, 4, 4);
  }

  const color = new THREE.CanvasTexture(c);
  color.colorSpace = THREE.SRGBColorSpace;
  color.wrapS = THREE.RepeatWrapping;
  color.wrapT = THREE.RepeatWrapping;
  color.repeat.set(2, 2);
  color.anisotropy = maxAniso;

  const bump = new THREE.CanvasTexture(b);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 2);

  return { color, bump };
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCityBackdrop(luxury: boolean, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  if (luxury) {
    sky.addColorStop(0, '#091224');
    sky.addColorStop(0.55, '#132542');
    sky.addColorStop(1, '#2a2232');
  } else {
    sky.addColorStop(0, '#101418');
    sky.addColorStop(0.6, '#1b2026');
    sky.addColorStop(1, '#262420');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle stars / city haze
  if (luxury) {
    ctx.fillStyle = 'rgba(255, 240, 210, 0.35)';
    for (let i = 0; i < 60; i += 1) {
      ctx.fillRect((i * 173) % 1024, (i * 59) % 180, 2, 2);
    }
  }

  // Skyline buildings
  const count = luxury ? 26 : 12;
  for (let i = 0; i < count; i += 1) {
    const w = luxury ? 34 + (i % 5) * 14 : 75 + (i % 3) * 35;
    const h = luxury ? 150 + ((i * 67) % 240) : 260 + ((i * 31) % 160);
    const x = i * (1024 / count);
    const y = 512 - h;
    ctx.fillStyle = luxury ? (i % 2 === 0 ? '#0d1522' : '#121d2f') : '#15181c';
    ctx.fillRect(x, y, w - 3, h);

    // Lit windows
    for (let wy = y + 12; wy < 500; wy += 16) {
      for (let wx = x + 6; wx < x + w - 10; wx += 11) {
        const hash = (wx * 13 + wy * 7 + i * 29) % 19;
        if (hash < (luxury ? 7 : 3)) {
          ctx.fillStyle =
            hash === 0
              ? 'rgba(245, 198, 108, 0.85)'
              : hash < 3
                ? 'rgba(180, 218, 255, 0.65)'
                : 'rgba(255, 224, 165, 0.45)';
          ctx.fillRect(wx, wy, 5, 7);
        }
      }
    }
  }

  // Horizon warm city glow
  const glow = ctx.createLinearGradient(0, 420, 0, 512);
  glow.addColorStop(0, 'rgba(212, 160, 74, 0)');
  glow.addColorStop(1, luxury ? 'rgba(212, 160, 74, 0.28)' : 'rgba(140, 110, 75, 0.14)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 420, 1024, 92);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeDebtNoticeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e7dfd1';
  ctx.fillRect(0, 0, 256, 320);

  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 34, 208, 54);
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OVERDUE', 128, 70);

  ctx.fillStyle = '#475569';
  for (let i = 0; i < 8; i += 1) {
    ctx.fillRect(28, 115 + i * 20, i % 3 === 0 ? 140 : 196, 7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function drawMonitorMainCanvas(
  canvas: HTMLCanvasElement,
  data: {
    cash: number;
    netWorth: number;
    debt: number;
    btcHistory: number[];
    housingTier: HousingTier;
  }
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0a0f16';
  ctx.fillRect(0, 0, w, h);

  // Subtle grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 42);
    ctx.lineTo(x, h - 32);
    ctx.stroke();
  }
  for (let y = 42; y < h - 32; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Top bar
  ctx.fillStyle = '#111824';
  ctx.fillRect(0, 0, w, 40);
  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('TERMINAL // MARKETS & CASINO OS', 16, 26);

  ctx.fillStyle = data.debt > 0 ? '#f87171' : '#34d399';
  ctx.textAlign = 'right';
  ctx.fillText(`NW $${Math.round(data.netWorth).toLocaleString('en-US')}`, w - 16, 26);
  ctx.textAlign = 'left';

  // Candlestick / line chart from BTC history
  const hist = data.btcHistory.length >= 2 ? data.btcHistory : [92000, 93500, 94200];
  const minP = Math.min(...hist) * 0.995;
  const maxP = Math.max(...hist) * 1.005;
  const span = Math.max(1, maxP - minP);
  const rising = hist[hist.length - 1] >= hist[0];

  ctx.strokeStyle = rising ? '#22c55e' : '#ef4444';
  ctx.lineWidth = 3;
  ctx.beginPath();
  hist.forEach((p, idx) => {
    const px = 24 + (idx / Math.max(1, hist.length - 1)) * (w - 48);
    const py = h - 56 - ((p - minP) / span) * (h - 120);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Gradient fill under line
  ctx.lineTo(w - 24, h - 42);
  ctx.lineTo(24, h - 42);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, 50, 0, h - 42);
  grad.addColorStop(0, rising ? 'rgba(34, 197, 94, 0.28)' : 'rgba(239, 68, 68, 0.28)');
  grad.addColorStop(1, 'rgba(10, 15, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fill();

  // Bottom quick stats strip
  ctx.fillStyle = '#0f1621';
  ctx.fillRect(0, h - 38, w, 38);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`CASH: $${Math.round(data.cash).toLocaleString('en-US')}`, 16, h - 14);
  ctx.fillStyle = data.debt > 0 ? '#f87171' : '#94a3b8';
  ctx.fillText(`DEBT: $${Math.round(data.debt).toLocaleString('en-US')}`, 230, h - 14);
}

export function drawMonitorSideCanvas(
  canvas: HTMLCanvasElement,
  data: { btcPrice: number; spyPrice: number; stress: number; unread: number }
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#0c1119';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#182230';
  ctx.fillRect(0, 0, w, 36);
  ctx.fillStyle = '#93c5fd';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('LIVE FEED', 14, 23);

  const rows = [
    { label: 'BTC-PERP', val: `$${Math.round(data.btcPrice).toLocaleString('en-US')}`, col: '#fbbf24' },
    { label: 'VOOX ETF', val: `$${data.spyPrice.toFixed(1)}`, col: '#34d399' },
    { label: 'POLYMARKET', val: 'LIVE BOOK', col: '#60a5fa' },
    { label: 'ROYAL 16', val: 'ONLINE', col: '#d4af37' },
    { label: 'STRESS', val: `${data.stress}%`, col: data.stress > 65 ? '#f87171' : '#cbd5e1' },
    { label: 'ALERTS', val: `${data.unread} NEW`, col: data.unread > 0 ? '#f97316' : '#64748b' },
  ];

  rows.forEach((r, i) => {
    const y = 66 + i * 54;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(12, y - 22, w - 24, 42);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px monospace';
    ctx.fillText(r.label, 20, y - 6);
    ctx.fillStyle = r.col;
    ctx.font = 'bold 15px monospace';
    ctx.fillText(r.val, 20, y + 12);
  });
}

export function drawPhoneCanvas(canvas: HTMLCanvasElement, unread: number, urgent: boolean): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = urgent ? '#2a0d12' : '#0f172a';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(urgent ? 'ALERT!' : 'LIFE', w / 2, 64);

  ctx.fillStyle = urgent ? '#ef4444' : '#38bdf8';
  ctx.fillRect(20, 92, w - 40, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`${unread} MSG`, w / 2, 123);
  ctx.textAlign = 'left';
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const wood = makeWoodTextures(maxAniso);
  const plaster = makePlasterTextures(maxAniso);
  const contactShadow = makeContactShadowTexture();
  const cityLuxury = makeCityBackdrop(true, maxAniso);
  const cityAlley = makeCityBackdrop(false, maxAniso);
  const debtNotice = makeDebtNoticeTexture(maxAniso);

  const monitorMainCanvas = document.createElement('canvas');
  monitorMainCanvas.width = 512;
  monitorMainCanvas.height = 300;
  drawMonitorMainCanvas(monitorMainCanvas, {
    cash: 25000,
    netWorth: 362500,
    debt: 0,
    btcHistory: [92400, 93100, 92800, 94200],
    housingTier: 3,
  });
  const monitorMain = new THREE.CanvasTexture(monitorMainCanvas);
  monitorMain.colorSpace = THREE.SRGBColorSpace;
  monitorMain.anisotropy = maxAniso;

  const monitorSideCanvas = document.createElement('canvas');
  monitorSideCanvas.width = 256;
  monitorSideCanvas.height = 400;
  drawMonitorSideCanvas(monitorSideCanvas, { btcPrice: 94200, spyPrice: 500, stress: 12, unread: 2 });
  const monitorSide = new THREE.CanvasTexture(monitorSideCanvas);
  monitorSide.colorSpace = THREE.SRGBColorSpace;
  monitorSide.anisotropy = maxAniso;

  const phoneCanvas = document.createElement('canvas');
  phoneCanvas.width = 160;
  phoneCanvas.height = 240;
  drawPhoneCanvas(phoneCanvas, 2, false);
  const phoneScreen = new THREE.CanvasTexture(phoneCanvas);
  phoneScreen.colorSpace = THREE.SRGBColorSpace;
  phoneScreen.anisotropy = maxAniso;

  return {
    woodColor: wood.color,
    woodBump: wood.bump,
    plasterColor: plaster.color,
    plasterBump: plaster.bump,
    contactShadow,
    cityLuxury,
    cityAlley,
    monitorMain,
    monitorSide,
    monitorMainCanvas,
    monitorSideCanvas,
    phoneScreen,
    phoneCanvas,
    debtNotice,
    dispose: () => {
      wood.color.dispose();
      wood.bump.dispose();
      plaster.color.dispose();
      plaster.bump.dispose();
      contactShadow.dispose();
      cityLuxury.dispose();
      cityAlley.dispose();
      monitorMain.dispose();
      monitorSide.dispose();
      phoneScreen.dispose();
      debtNotice.dispose();
    },
  };
}
