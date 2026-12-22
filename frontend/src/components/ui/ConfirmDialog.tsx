import React, { createContext, useContext, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDanger?: boolean;
}

const ConfirmContext = createContext<((opts: ConfirmOptions) => Promise<boolean>) | null>(null);

export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<{ opts: ConfirmOptions; resolve: (v: boolean) => void } | null>(null);

  const confirm = (opts: ConfirmOptions) =>
    new Promise<boolean>((resolve) => setState({ opts, resolve }));

  const close = (val: boolean) => {
    state?.resolve(val);
    setState(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <div
          className="fixed inset-0 z-[260] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onMouseDown={(e) => e.target === e.currentTarget && close(false)}
        >
          <div className="animate-modal-pop w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-[#070b14] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <AlertTriangle size={17} className={state.opts.isDanger ? 'text-rose-400' : 'text-amber-400'} />
                <h3 className="text-sm font-bold text-white">{state.opts.title}</h3>
              </div>
              <button onClick={() => close(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
                <X size={15} />
              </button>
            </div>
            <p className="whitespace-pre-wrap px-5 py-4 text-xs leading-relaxed text-slate-300">
              {state.opts.message}
            </p>
            <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-[#060913] px-5 py-3">
              <button
                onClick={() => close(false)}
                className="rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                {state.opts.cancelText || 'Cancel'}
              </button>
              <button
                onClick={() => close(true)}
                className={`rounded-xl px-4 py-1.5 text-xs font-semibold text-white transition ${
                  state.opts.isDanger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-indigo-600 hover:bg-indigo-500'
                }`}
              >
                {state.opts.confirmText || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
};

export const useConfirm = () => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used inside ConfirmProvider');
  return ctx;
};
