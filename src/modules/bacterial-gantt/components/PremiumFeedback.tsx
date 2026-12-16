'use client';

import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

export type ToastVariant = 'success' | 'warning' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  title?: string;
  variant: ToastVariant;
}

interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
}

interface FeedbackContextValue {
  notify: (message: string, variant?: ToastVariant, title?: string) => void;
  confirmAction: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function useSequenciadorFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    return {
      notify: (message: string) => {
        if (typeof window !== 'undefined') console.info('[Sequenciador]', message);
      },
      confirmAction: async (options: ConfirmOptions) => {
        if (typeof window !== 'undefined') return window.confirm(`${options.title}\n\n${options.description}`);
        return false;
      }
    };
  }
  return ctx;
}

export function SequenciadorFeedbackProvider({
  tintedGlass,
  children
}: {
  tintedGlass: boolean;
  children: React.ReactNode;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const confirmResolverRef = useRef<((val: boolean) => void) | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const notify = useCallback((message: string, variant: ToastVariant = 'info', title?: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts(prev => [...prev.slice(-3), { id, message, variant, title }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4800);
  }, []);

  const confirmAction = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      confirmResolverRef.current = resolve;
      setConfirmState(options);
    });
  }, []);

  const handleResolveConfirm = (accepted: boolean) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    setConfirmState(null);
    if (resolver) resolver(accepted);
  };

  return (
    <FeedbackContext.Provider value={{ notify, confirmAction }}>
      {children}

      {/* Floating Toasts Stack */}
      {typeof document !== 'undefined' && toasts.length > 0 && createPortal(
        <div className="fixed top-5 right-5 z-[10020] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none font-sans">
          {toasts.map(t => {
            const isDark = tintedGlass;
            let icon = <Info size={16} className="text-cyan-400 shrink-0 mt-0.5" />;
            let accentBorder = isDark ? 'border-cyan-500/35' : 'border-cyan-300';
            if (t.variant === 'success') {
              icon = <CheckCircle2 size={16} className={isDark ? 'text-emerald-400 shrink-0 mt-0.5' : 'text-emerald-600 shrink-0 mt-0.5'} />;
              accentBorder = isDark ? 'border-emerald-500/40' : 'border-emerald-300';
            } else if (t.variant === 'warning') {
              icon = <AlertTriangle size={16} className={isDark ? 'text-amber-400 shrink-0 mt-0.5' : 'text-amber-600 shrink-0 mt-0.5'} />;
              accentBorder = isDark ? 'border-amber-500/40' : 'border-amber-300';
            } else if (t.variant === 'error') {
              icon = <XCircle size={16} className={isDark ? 'text-rose-400 shrink-0 mt-0.5' : 'text-rose-600 shrink-0 mt-0.5'} />;
              accentBorder = isDark ? 'border-rose-500/45' : 'border-rose-300';
            }

            return (
              <div
                key={t.id}
                className={`pointer-events-auto rounded-2xl border p-3.5 shadow-2xl backdrop-blur-2xl transition-all flex items-start gap-3 ${accentBorder} ${
                  isDark
                    ? 'bg-slate-900/92 text-slate-100 shadow-black/60'
                    : 'bg-white/95 text-slate-800 shadow-slate-900/15'
                }`}
              >
                {icon}
                <div className="flex-1 min-w-0">
                  {t.title && (
                    <p className={`text-xs font-extrabold tracking-tight mb-0.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {t.title}
                    </p>
                  )}
                  <p className={`text-xs leading-relaxed font-medium ${isDark ? 'text-slate-200' : 'text-slate-600'}`}>
                    {t.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
                    isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>,
        document.body
      )}

      {/* Glass Confirmation Modal */}
      {typeof document !== 'undefined' && confirmState && createPortal(
        <div className={`bacterial-gantt-portal ${tintedGlass ? 'aptis-mode-dark' : 'aptis-mode-light'}`}>
          <div className="fixed inset-0 z-[10030] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 font-sans">
            <div
              className={`rounded-3xl border shadow-2xl max-w-md w-full overflow-hidden transition-all ${
                tintedGlass
                  ? 'aptis-glass-modal text-slate-100 border-white/15'
                  : 'bg-white text-slate-900 border-slate-200'
              }`}
            >
              <div className={`px-6 py-4 border-b flex items-center justify-between ${tintedGlass ? 'border-white/10 bg-white/[0.03]' : 'border-slate-100 bg-slate-50/80'}`}>
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    confirmState.variant === 'danger'
                      ? (tintedGlass ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-rose-50 text-rose-600 border border-rose-200')
                      : confirmState.variant === 'warning'
                      ? (tintedGlass ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-amber-50 text-amber-600 border border-amber-200')
                      : (tintedGlass ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' : 'bg-indigo-50 text-indigo-600 border border-indigo-200')
                  }`}>
                    <AlertTriangle size={18} />
                  </div>
                  <h3 className={`text-sm font-extrabold tracking-tight ${tintedGlass ? 'text-white' : 'text-slate-900'}`}>
                    {confirmState.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleResolveConfirm(false)}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    tintedGlass ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="px-6 py-5">
                <p className={`text-xs leading-relaxed font-medium ${tintedGlass ? 'text-slate-300' : 'text-slate-600'}`}>
                  {confirmState.description}
                </p>
              </div>

              <div className={`px-6 py-4 border-t flex items-center justify-end gap-2.5 ${tintedGlass ? 'border-white/10 bg-white/[0.02]' : 'border-slate-100 bg-slate-50'}`}>
                <button
                  type="button"
                  onClick={() => handleResolveConfirm(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    tintedGlass
                      ? 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                      : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  {confirmState.cancelLabel || 'Cancelar'}
                </button>
                <button
                  type="button"
                  onClick={() => handleResolveConfirm(true)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all shadow-md cursor-pointer ${
                    confirmState.variant === 'danger'
                      ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/25'
                      : confirmState.variant === 'warning'
                      ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/25'
                      : 'bg-indigo-600 hover:bg-indigo-500 shadow-indigo-600/25'
                  }`}
                >
                  {confirmState.confirmLabel || 'Confirmar'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </FeedbackContext.Provider>
  );
}
