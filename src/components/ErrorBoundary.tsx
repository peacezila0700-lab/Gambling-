import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิดในระบบเกม',
    };
  }

  public override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[ErrorBoundary] Uncaught render error:', error, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleRecover = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public override render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    const isChunkLoadError = /dynamically imported module|Loading chunk|Importing a module script failed/i.test(
      this.state.errorMessage
    );
    return (
      <div
        role="alert"
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#090d16] text-slate-100 p-6"
      >
        <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-slate-900/95 p-6 shadow-2xl">
          <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
            Bangkok Grand Open-World 3D · Recovery
          </div>
          <h1 className="mt-2 text-xl font-bold text-white">
            {isChunkLoadError ? 'โหลดโมดูลเกมไม่สำเร็จชั่วคราว' : 'ระบบเกมตรวจพบข้อผิดพลาดชั่วคราว'}
          </h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            {isChunkLoadError
              ? 'การเชื่อมต่อสะดุดระหว่างโหลดหน้าจอเสริม ข้อมูลเซฟยังปลอดภัย 100% กรุณากดรีโหลดเกมเพื่อโหลดโมดูลใหม่ครับ'
              : 'ข้อมูลเซฟของคุณยังปลอดภัยอยู่ คุณสามารถลองกู้คืนหน้าจอทันทีหรือรีโหลดเกมใหม่ได้เลยครับ'}
          </p>
          {this.state.errorMessage && (
            <div className="mt-3 rounded-lg bg-slate-950/90 border border-slate-800 px-3 py-2 text-xs font-mono text-rose-300 break-words">
              {this.state.errorMessage}
            </div>
          )}
          <div className="mt-5 flex gap-2.5">
            {isChunkLoadError ? (
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition cursor-pointer"
              >
                รีโหลดเกมเพื่อแก้ไข
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={this.handleRecover}
                  className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 transition cursor-pointer"
                >
                  ลองกู้คืนหน้าจอ
                </button>
                <button
                  type="button"
                  onClick={this.handleReload}
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-100 hover:bg-slate-700 transition cursor-pointer"
                >
                  รีโหลดเกม
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }
}
