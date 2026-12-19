import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

const DownloadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const SmartphoneIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
    <path d="M12 18h.01" />
  </svg>
);

const WifiOffIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="2" y1="2" x2="22" y2="22" />
    <path d="M8.5 16.5a5 5 0 0 1 7 0" />
    <path d="M2 8.82a15 15 0 0 1 4.17-2.65" />
    <path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76" />
    <path d="M16.85 11.25a10 10 0 0 1 2.22 1.68" />
    <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
    <line x1="12" y1="20" x2="12.01" y2="20" />
  </svg>
);

const CloseIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { canPromptInstall, isIOS, isInstalled, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canPromptInstall) {
      await promptInstall();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={handleClick}
        className={`flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/30 active:scale-95 cursor-pointer ${className}`}
        title="ติดตั้งเกมลงเครื่องเพื่อเล่นเต็มจอ 60 FPS แบบ Offline"
      >
        {isIOS ? <SmartphoneIcon className="h-3.5 w-3.5 shrink-0" /> : <DownloadIcon className="h-3.5 w-3.5 shrink-0" />}
        <span>{compact ? 'ติดตั้งลงเครื่อง' : 'ติดตั้งลงมือถือ / PC (เต็มจอ 60 FPS)'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-950 p-5 text-slate-100 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400">
                <SmartphoneIcon className="h-5 w-5" />
                <h3 className="text-base font-bold">วิธีติดตั้ง Bangkok Grand 3D ลงเครื่อง</h3>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่างวิธีติดตั้ง"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-300">
                <li className="rounded-lg bg-slate-900 p-2.5">
                  1. เปิดลิงก์เกมนี้ด้วย <strong className="text-white">Safari</strong> บน iPhone / iPad
                </li>
                <li className="rounded-lg bg-slate-900 p-2.5">
                  2. กดปุ่ม <strong className="text-sky-300">แชร์ (Share ⬆️)</strong> ที่แถบด้านล่าง
                </li>
                <li className="rounded-lg bg-slate-900 p-2.5">
                  3. เลือก <strong className="text-amber-300">“เพิ่มไปยังหน้าจอโฮม” (Add to Home Screen)</strong> เพื่อเล่นแบบเต็มจอและแคชโมเดล 3D ไว้ในเครื่อง
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-300">
                <li className="rounded-lg bg-slate-900 p-2.5">
                  1. เปิดผ่าน <strong className="text-white">Chrome / Edge</strong> (แนะนำโฮสต์บน GitHub Pages เพื่อเปิดเต็มจอไร้ iframe)
                </li>
                <li className="rounded-lg bg-slate-900 p-2.5">
                  2. กดปุ่มเมนู <strong className="text-sky-300">⋮</strong> มุมขวาบน แล้วเลือก <strong className="text-amber-300">“ติดตั้งแอป” (Install App)</strong>
                </li>
                <li className="rounded-lg bg-slate-900 p-2.5">
                  3. ตัวเกมจะแคชโมเดล GLB, HDRI และ Texture ไว้ในเครื่องทันที เปิดครั้งต่อไปโหลดไวและลื่น 60 FPS!
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              เข้าใจแล้ว
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed left-1/2 top-2 z-[110] flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-amber-500/40 bg-slate-950/95 px-3 py-1 text-xs font-semibold text-amber-300 shadow-lg">
      <WifiOffIcon className="h-3.5 w-3.5" />
      <span>โหมดออฟไลน์ — กำลังเล่นจากแคชในเครื่อง</span>
    </div>
  );
};
