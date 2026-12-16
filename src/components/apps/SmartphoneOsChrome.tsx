import React from 'react';
import { SmartphoneModelDef } from '../../data/phones';
import { SmartphoneOsProfile } from '../../systems/deviceOsEngine';

export type PhoneWallpaperId = 'bangkok_night' | 'miami_sunset' | 'obsidian_minimal' | 'emerald_aura';

export interface PhoneWallpaperDef {
  id: PhoneWallpaperId;
  labelTh: string;
  bgClass: string;
  swatchClass: string;
}

export const PHONE_WALLPAPERS: readonly PhoneWallpaperDef[] = [
  {
    id: 'bangkok_night',
    labelTh: 'กรุงเทพฯ ยามค่ำ',
    bgClass: 'bg-[radial-gradient(ellipse_at_top,#1b2c4e_0%,#0b1120_58%,#060912_100%)]',
    swatchClass: 'from-sky-500 via-indigo-700 to-slate-950',
  },
  {
    id: 'miami_sunset',
    labelTh: 'ไมอามี อัสดง',
    bgClass: 'bg-[radial-gradient(ellipse_at_top,#4a1d4f_0%,#1b132b_55%,#090a14_100%)]',
    swatchClass: 'from-amber-400 via-rose-500 to-purple-900',
  },
  {
    id: 'obsidian_minimal',
    labelTh: 'ออบซิเดียน เรียบหรู',
    bgClass: 'bg-[linear-gradient(180deg,#161b26_0%,#0b0e16_60%,#07090f_100%)]',
    swatchClass: 'from-slate-600 via-slate-800 to-black',
  },
  {
    id: 'emerald_aura',
    labelTh: 'มรกต สุขุมวิท',
    bgClass: 'bg-[radial-gradient(ellipse_at_top,#103f38_0%,#0a191c_58%,#060b10_100%)]',
    swatchClass: 'from-emerald-400 via-teal-700 to-slate-950',
  },
];

interface PhoneTopHardwareBarProps {
  day: number;
  hour: number;
  minute: number;
  batteryPct: number;
  activePhone: SmartphoneModelDef;
  profile: SmartphoneOsProfile;
  controlCenterOpen: boolean;
  silentMode: boolean;
  onToggleControlCenter: () => void;
  onLockPhone: () => void;
}

export const PhoneTopHardwareBar: React.FC<PhoneTopHardwareBarProps> = ({
  day,
  hour,
  minute,
  batteryPct,
  activePhone,
  profile,
  controlCenterOpen,
  silentMode,
  onToggleControlCenter,
  onLockPhone,
}) => {
  const clockStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return (
    <div className="relative bg-black/75 border-b border-white/10 px-3.5 pt-2 pb-1.5 shrink-0">
      {/* Authentic Hardware Camera Cutout / Dynamic Island */}
      <div className="pointer-events-none absolute inset-x-0 top-1.5 flex justify-center">
        {profile.notchStyle === 'dynamic_island' && (
          <div className="w-24 h-4 rounded-full bg-black border border-white/10 flex items-center justify-end pr-2 shadow-inner">
            <span className="w-2 h-2 rounded-full bg-slate-800 ring-1 ring-sky-400/30" />
          </div>
        )}
        {profile.notchStyle === 'punch_hole' && (
          <div className="w-3.5 h-3.5 rounded-full bg-black border border-white/15 flex items-center justify-center">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-800" />
          </div>
        )}
        {profile.notchStyle === 'teardrop' && (
          <div className="w-7 h-3.5 rounded-b-xl bg-black border-x border-b border-white/10 flex items-center justify-center">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-800" />
          </div>
        )}
        {profile.notchStyle === 'luxury_bezel' && (
          <div className="w-20 h-3.5 rounded-full bg-gradient-to-r from-amber-700/40 via-amber-400/30 to-amber-700/40 border border-amber-300/40 flex items-center justify-center">
            <span className="text-[7px] font-bold tracking-widest text-amber-200 uppercase">VIP</span>
          </div>
        )}
        {profile.notchStyle === 'fold_bezel' && (
          <div className="w-4 h-4 rounded-full bg-black border border-sky-400/30 flex items-center justify-center">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-900" />
          </div>
        )}
      </div>

      {/* Status Telemetry Row */}
      <div className="flex items-center justify-between text-[11px] font-mono-num text-white/90">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-bold text-white">{clockStr}</span>
          <span className="text-[10px] text-white/55">D{day}</span>
          {silentMode && <span className="text-[10px] text-amber-300" title="โหมดเงียบ">🔕</span>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span data-testid="phone-status-badge" className="hidden xs:inline text-[10px] font-semibold text-cyan-200">
            {profile.osName} · {profile.refreshHz}Hz
          </span>
          <span className="text-[10px] text-white/75">{profile.signalLabel}</span>
          <span className={`text-[10px] font-bold ${batteryPct <= 25 ? 'text-rose-400' : 'text-emerald-300'}`}>
            {batteryPct}%
          </span>
          <button
            type="button"
            data-testid="phone-btn-control-center"
            aria-label="ศูนย์ควบคุมและสเปกมือถือ"
            onClick={onToggleControlCenter}
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
              controlCenterOpen
                ? 'bg-cyan-400 text-[#090d16]'
                : 'bg-white/10 hover:bg-white/20 text-white/85'
            }`}
          >
            ⚙ OS
          </button>
          <button
            type="button"
            data-testid="phone-btn-lock"
            aria-label="ล็อกหน้าจอมือถือ"
            onClick={onLockPhone}
            className="px-1.5 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[10px] text-white/80 cursor-pointer"
          >
            🔒
          </button>
        </div>
      </div>

      {/* Subtle OS & Model Subtitle */}
      <div className="mt-1 flex items-center justify-between text-[10px] text-white/55">
        <span className="truncate max-w-[60%]">
          {activePhone.brand} · {profile.osName} {profile.osVersion}
        </span>
        <span className="font-mono-num text-white/65">
          {profile.refreshHz}Hz · {profile.appLaunchDelayMs === 0 ? '0ms Instant' : `${profile.appLaunchDelayMs}ms`}
        </span>
      </div>
    </div>
  );
};

interface PhoneControlCenterDrawerProps {
  activePhone: SmartphoneModelDef;
  profile: SmartphoneOsProfile;
  wallpaperId: PhoneWallpaperId;
  silentMode: boolean;
  onSelectWallpaper: (id: PhoneWallpaperId) => void;
  onToggleSilent: () => void;
  onOpenPhoneShop: () => void;
  onOpenPcDesktop?: () => void;
  onClose: () => void;
}

export const PhoneControlCenterDrawer: React.FC<PhoneControlCenterDrawerProps> = ({
  activePhone,
  profile,
  wallpaperId,
  silentMode,
  onSelectWallpaper,
  onToggleSilent,
  onOpenPhoneShop,
  onOpenPcDesktop,
  onClose,
}) => {
  return (
    <div
      data-testid="phone-control-center"
      className="absolute inset-x-0 top-[54px] bottom-0 z-30 bg-[#070b14]/96 backdrop-blur-md p-3.5 overflow-y-auto space-y-3.5 border-t border-white/10"
    >
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-extrabold text-white">ศูนย์ควบคุม {profile.osName} {profile.osVersion}</div>
          <div className="text-[10px] text-slate-400">{activePhone.nameTh}</div>
        </div>
        <button
          type="button"
          data-testid="phone-control-center-close"
          onClick={onClose}
          className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer"
        >
          ปิด
        </button>
      </div>

      {/* Quick Control Tiles */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          data-testid="phone-cc-silent"
          onClick={onToggleSilent}
          className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
            silentMode
              ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
              : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
          }`}
        >
          <div className="text-xs font-bold">{silentMode ? '🔕 โหมดเงียบ: เปิด' : '🔔 เสียงแจ้งเตือน: เปิด'}</div>
          <div className="text-[10px] opacity-70">{profile.signalLabel} · Wi-Fi 7 เชื่อมต่อแล้ว</div>
        </button>

        {onOpenPcDesktop ? (
          <button
            type="button"
            data-testid="phone-cc-open-pc"
            onClick={() => {
              onClose();
              onOpenPcDesktop();
            }}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-left cursor-pointer"
          >
            <div className="text-xs font-bold">🖥️ รีโมตจอคอม OS</div>
            <div className="text-[10px] text-sky-300/75">เปิด BangkokOS เต็มจอ</div>
          </button>
        ) : (
          <div className="min-h-[44px] px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-slate-300">
            <div className="text-xs font-bold">📡 เครือข่าย {profile.signalLabel}</div>
            <div className="text-[10px] text-slate-400">ความหน่วงต่ำ 8ms</div>
          </div>
        )}
      </div>

      {/* Live Hardware & OS Telemetry Card */}
      <div className="p-3.5 rounded-2xl bg-[#101829] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white">สเปกฮาร์ดแวร์และประสิทธิภาพ OS</span>
          <span className="text-xs font-mono-num font-extrabold text-cyan-300">{profile.performanceScore}/100</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className={`h-full rounded-full ${
              profile.performanceScore >= 80
                ? 'bg-emerald-400'
                : profile.performanceScore >= 50
                ? 'bg-sky-400'
                : 'bg-amber-400'
            }`}
            style={{ width: `${profile.performanceScore}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-num text-slate-300">
          <div className="p-2 rounded-lg bg-black/35">
            <div className="text-[10px] text-slate-400">ชิปประมวลผล</div>
            <div className="font-bold text-white truncate">{profile.chipName}</div>
          </div>
          <div className="p-2 rounded-lg bg-black/35">
            <div className="text-[10px] text-slate-400">RAM / ความจุ</div>
            <div className="font-bold text-white">{profile.ramGb}GB / {profile.storageGb}GB</div>
          </div>
          <div className="p-2 rounded-lg bg-black/35">
            <div className="text-[10px] text-slate-400">ความไวเปิดแอป</div>
            <div className={profile.appLaunchDelayMs === 0 ? 'font-bold text-emerald-300' : 'font-bold text-amber-300'}>
              {profile.appLaunchDelayMs === 0 ? '0ms (ทันที)' : `${profile.appLaunchDelayMs}ms`}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-black/35">
            <div className="text-[10px] text-slate-400">กล้อง / สตรีมโบนัส</div>
            <div className="font-bold text-cyan-300">+{profile.streamBonusPct}%</div>
          </div>
        </div>
        <div className="text-[11px] text-slate-400">{profile.speedSummaryTh}</div>

        <button
          type="button"
          data-testid="phone-cc-upgrade-phone"
          onClick={onOpenPhoneShop}
          className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090d16] text-xs font-extrabold cursor-pointer"
        >
          📱 เปลี่ยน / อัปเกรดมือถือ (มี 100 รุ่นให้เลือก)
        </button>
      </div>

      {/* Wallpaper Picker */}
      <div className="p-3.5 rounded-2xl bg-[#101829] border border-white/10 space-y-2">
        <div className="text-xs font-bold text-white">วอลเปเปอร์หน้าจอโฮม</div>
        <div className="grid grid-cols-2 gap-2">
          {PHONE_WALLPAPERS.map((wp) => {
            const selected = wp.id === wallpaperId;
            return (
              <button
                key={wp.id}
                type="button"
                data-testid={`phone-wp-${wp.id}`}
                onClick={() => onSelectWallpaper(wp.id)}
                className={`min-h-[44px] p-2 rounded-xl border flex items-center gap-2 text-left cursor-pointer ${
                  selected
                    ? 'border-cyan-400 bg-cyan-500/15 text-white'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
                }`}
              >
                <span className={`w-6 h-6 rounded-lg bg-gradient-to-br ${wp.swatchClass} shrink-0 border border-white/20`} />
                <span className="text-[11px] font-semibold truncate">{wp.labelTh}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface PhoneLockScreenOverlayProps {
  day: number;
  hour: number;
  minute: number;
  activePhone: SmartphoneModelDef;
  profile: SmartphoneOsProfile;
  unreadSmsCount: number;
  pendingOrdersCount: number;
  cashThb: number;
  wallpaperClass: string;
  onUnlock: () => void;
}

export const PhoneLockScreenOverlay: React.FC<PhoneLockScreenOverlayProps> = ({
  day,
  hour,
  minute,
  activePhone,
  profile,
  unreadSmsCount,
  pendingOrdersCount,
  cashThb,
  wallpaperClass,
  onUnlock,
}) => {
  const clockStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return (
    <div
      data-testid="phone-lock-screen"
      className={`absolute inset-0 z-40 ${wallpaperClass} flex flex-col items-center justify-between p-6 text-center`}
    >
      <div className="pt-8 space-y-1">
        <div className="text-xs font-semibold text-white/70">
          Day {day} · {profile.osName} {profile.osVersion}
        </div>
        <div className="text-6xl font-black tracking-tight text-white font-mono-num">{clockStr}</div>
        <div className="text-[11px] text-cyan-200/80">{activePhone.nameTh}</div>
      </div>

      <div className="w-full space-y-2 text-left">
        <div className="p-3 rounded-2xl bg-black/45 border border-white/15 backdrop-blur-md">
          <div className="text-[10px] text-white/60">กระเป๋าเงินสด</div>
          <div className="text-sm font-extrabold font-mono-num text-emerald-300">
            ฿{cashThb.toLocaleString('th-TH')}
          </div>
        </div>
        {(unreadSmsCount > 0 || pendingOrdersCount > 0) && (
          <div className="p-3 rounded-2xl bg-black/45 border border-white/15 backdrop-blur-md space-y-1 text-xs text-white/90">
            {unreadSmsCount > 0 && <div>💬 ข้อความ SMS ใหม่ {unreadSmsCount} รายการ</div>}
            {pendingOrdersCount > 0 && <div>📦 พัสดุ SASOM กำลังจัดส่ง {pendingOrdersCount} ชิ้น</div>}
          </div>
        )}
      </div>

      <button
        type="button"
        data-testid="phone-btn-unlock"
        onClick={onUnlock}
        className="w-full min-h-[48px] py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-extrabold text-sm tracking-wide cursor-pointer"
      >
        🔓 แตะเพื่อปลดล็อกหน้าจอ
      </button>
    </div>
  );
};
