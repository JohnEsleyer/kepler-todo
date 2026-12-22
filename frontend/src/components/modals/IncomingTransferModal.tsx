import React from 'react';
import { Check, CheckCircle2, Loader2, X, XCircle } from 'lucide-react';
import { IncomingTransferState } from '../../types/todo';

interface IncomingTransferModalProps {
  state: IncomingTransferState | null;
  onAccept: (id: string) => void;
  onRefuse: (id: string) => void;
  onDismiss: () => void;
}

const fmtBytes = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`);

export const IncomingTransferModal: React.FC<IncomingTransferModalProps> = ({
  state,
  onAccept,
  onRefuse,
  onDismiss,
}) => {
  if (!state) return null;
  const terminal = state.phase === 'done' || state.phase === 'refused' || state.phase === 'error';

  const title =
    state.phase === 'pending'
      ? 'Incoming LAN Transfer'
      : state.phase === 'done'
        ? 'Transfer Complete'
        : state.phase === 'refused'
          ? 'Transfer Refused'
          : state.phase === 'error'
            ? 'Transfer Failed'
            : 'Syncing Database...';

  return (
    <div className="fixed inset-0 z-[240] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="animate-modal-pop w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-[#070b14] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
          {state.phase === 'done' ? (
            <CheckCircle2 size={20} className="text-emerald-400" />
          ) : state.phase === 'refused' || state.phase === 'error' ? (
            <XCircle size={20} className="text-rose-400" />
          ) : (
            <Loader2 size={20} className="animate-spin text-indigo-400" />
          )}
          <div>
            <h2 className="text-sm font-bold text-white">{title}</h2>
            <p className="font-mono text-[10px] text-slate-400">{state.senderName} · {state.senderPlatform}</p>
          </div>
        </div>

        <div className="space-y-3 p-5 text-xs">
          <div className="space-y-1.5 rounded-xl border border-slate-800 bg-[#0b0f19] p-3">
            <div className="flex justify-between">
              <span className="text-slate-400">Workspace</span>
              <span className="font-mono font-semibold text-emerald-400">{state.workspaceName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Size</span>
              <span className="font-mono text-slate-200">{state.totalBytes > 0 ? fmtBytes(state.totalBytes) : 'Pending'}</span>
            </div>
            {state.receivedBytes > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-400">Received</span>
                <span className="font-mono text-slate-200">{fmtBytes(state.receivedBytes)}</span>
              </div>
            )}
          </div>

          {(state.phase === 'receiving' || state.phase === 'installing') && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-all duration-150 ${state.percent < 0 ? 'animate-pulse' : ''}`}
                  style={{ width: state.percent >= 0 ? `${Math.max(4, state.percent)}%` : '60%' }}
                />
              </div>
              {state.percent >= 0 && (
                <p className="mt-1 text-right font-mono text-[10px] text-slate-400">{state.percent}%</p>
              )}
            </div>
          )}

          <p className="leading-relaxed text-slate-300">{state.message}</p>
          {state.phase === 'pending' && (
            <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
              Accepting replaces all projects, tasks, and settings on this device with the sender&apos;s SQLite snapshot. The previous database is kept as a backup until the new one opens cleanly.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-800 bg-[#060913] px-5 py-3">
          {state.phase === 'pending' && (
            <>
              <button
                onClick={() => onRefuse(state.id)}
                className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-900/50"
              >
                <X size={13} /> Refuse
              </button>
              <button
                onClick={() => onAccept(state.id)}
                className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Check size={13} /> Accept &amp; Replace
              </button>
            </>
          )}
          {terminal && (
            <button
              onClick={onDismiss}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
