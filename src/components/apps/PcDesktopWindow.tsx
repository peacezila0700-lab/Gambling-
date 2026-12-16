import React, { useRef } from 'react';

export interface DesktopWindowState {
  id: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

interface PcDesktopWindowProps {
  win: DesktopWindowState;
  title: string;
  icon: string;
  ramMb: number;
  isFocused: boolean;
  boundsRef: React.RefObject<HTMLDivElement | null>;
  onFocus: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onMove: (x: number, y: number) => void;
  children: React.ReactNode;
}

export const PcDesktopWindow: React.FC<PcDesktopWindowProps> = ({
  win,
  title,
  icon,
  ramMb,
  isFocused,
  boundsRef,
  onFocus,
  onMinimize,
  onToggleMaximize,
  onClose,
  onMove,
  children,
}) => {
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  if (!win.isOpen || win.isMinimized) return null;

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus();
    if (win.isMaximized) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
    };
  };

  const handleTitlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const bounds = boundsRef.current?.getBoundingClientRect();
    const maxW = bounds ? Math.max(120, bounds.width - 260) : 760;
    const maxH = bounds ? Math.max(80, bounds.height - 120) : 440;
    const nextX = Math.max(8, Math.min(maxW, dragRef.current.origX + dx));
    const nextY = Math.max(8, Math.min(maxH, dragRef.current.origY + dy));
    onMove(nextX, nextY);
  };

  const handleTitlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const style: React.CSSProperties = win.isMaximized
    ? { left: 8, top: 8, right: 8, bottom: 8, zIndex: win.zIndex }
    : {
        left: win.x,
        top: win.y,
        width: `min(${win.width}px, calc(100% - 16px))`,
        height: `min(${win.height}px, calc(100% - 16px))`,
        zIndex: win.zIndex,
      };

  return (
    <section
      data-testid={`pc-window-${win.id}`}
      aria-label={title}
      onPointerDown={onFocus}
      style={style}
      className={`absolute flex flex-col rounded-xl overflow-hidden bg-[#0c1220]/96 backdrop-blur-md shadow-2xl transition-shadow ${
        isFocused
          ? 'border border-sky-400/55 ring-1 ring-sky-400/20'
          : 'border border-white/15 opacity-95'
      }`}
    >
      {/* Draggable OS Window Title Bar */}
      <div
        onPointerDown={handleTitlePointerDown}
        onPointerMove={handleTitlePointerMove}
        onPointerUp={handleTitlePointerUp}
        onDoubleClick={onToggleMaximize}
        className={`h-10 px-3 flex items-center justify-between gap-2 shrink-0 border-b border-white/10 ${
          isFocused ? 'bg-[#131d33]' : 'bg-[#0f1626]'
        } ${win.isMaximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm shrink-0">{icon}</span>
          <span className="text-xs font-bold text-slate-100 truncate">{title}</span>
          <span className="hidden sm:inline text-[10px] font-mono tabular-nums text-slate-400">
            · {ramMb} MB
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid={`pc-win-min-${win.id}`}
            aria-label={`ย่อหน้าต่าง ${title}`}
            onClick={onMinimize}
            className="w-7 h-7 rounded-md hover:bg-white/10 text-slate-300 hover:text-white text-xs font-bold flex items-center justify-center cursor-pointer"
          >
            —
          </button>
          <button
            type="button"
            data-testid={`pc-win-max-${win.id}`}
            aria-label={win.isMaximized ? `คืนขนาดหน้าต่าง ${title}` : `ขยายเต็มจอ ${title}`}
            onClick={onToggleMaximize}
            className="w-7 h-7 rounded-md hover:bg-white/10 text-slate-300 hover:text-white text-[11px] font-bold flex items-center justify-center cursor-pointer"
          >
            {win.isMaximized ? '❐' : '□'}
          </button>
          <button
            type="button"
            data-testid={`pc-win-close-${win.id}`}
            aria-label={`ปิดหน้าต่าง ${title}`}
            onClick={onClose}
            className="w-7 h-7 rounded-md hover:bg-rose-500 text-slate-300 hover:text-white text-xs font-bold flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Scrollable Window Client Area */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">{children}</div>
    </section>
  );
};
