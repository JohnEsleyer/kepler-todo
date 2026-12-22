import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Database,
  Download,
  HardDrive,
  Info,
  RotateCcw,
  Save,
  Settings,
  Wifi,
  X,
} from 'lucide-react';
import { LocalSyncAPI } from '../../services/bridge';
import { DiscoveredDevice } from '../../types/todo';

interface SettingsModalProps {
  isOpen: boolean;
  workspaceName: string;
  dbPath: string;
  taskCount: number;
  projectCount: number;
  onClose: () => void;
  onSaveWorkspaceName: (name: string) => Promise<void>;
  onOpenTransfer: () => void;
  onResetDemo: () => void;
  onExportJSON: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  workspaceName,
  dbPath,
  taskCount,
  projectCount,
  onClose,
  onSaveWorkspaceName,
  onOpenTransfer,
  onResetDemo,
  onExportJSON,
  onNotify,
}) => {
  const [name, setName] = useState(workspaceName);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [localInfo, setLocalInfo] = useState<DiscoveredDevice | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(workspaceName);
    setSaved(false);
    LocalSyncAPI.getLocalInfo().then(setLocalInfo).catch(() => setLocalInfo(null));
  }, [isOpen, workspaceName]);

  if (!isOpen) return null;

  const trimmed = name.trim();
  const dirty = trimmed !== workspaceName;

  const handleSave = async () => {
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      await onSaveWorkspaceName(trimmed);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1600);
    } catch (e) {
      onNotify(`${e}`.replace(/^Error:\s*/, ''), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[210] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="animate-modal-pop flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#070b14] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
              <Settings size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Settings</h2>
              <p className="text-[11px] text-slate-400">Workspace, LAN transfer, and local data</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white" title="Close settings">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Workspace */}
          <section>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <HardDrive size={12} />
              <span>Workspace</span>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b0f19] p-3.5">
              <label className="mb-1.5 block text-xs font-semibold text-slate-300">Workspace Name</label>
              <div className="flex items-center gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                  placeholder="Kepler-Main"
                  className="flex-1 rounded-xl border border-slate-700 bg-[#030712] px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  disabled={!dirty || !trimmed || saving}
                  onClick={handleSave}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
                    saved ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white hover:bg-indigo-500'
                  }`}
                >
                  {saved ? <Check size={13} /> : <Save size={13} />}
                  {saved ? 'Saved' : 'Save'}
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                LAN transfer only succeeds between devices that share the same workspace name.
              </p>
            </div>
          </section>

          {/* LAN Transfer */}
          <section>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Wifi size={12} />
              <span>LAN Transfer</span>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0b0f19] p-3.5">
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg border border-slate-800 bg-[#030712] px-3 py-2">
                  <p className="text-slate-500">Discovery (UDP)</p>
                  <p className="font-mono font-semibold text-slate-200">53328</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#030712] px-3 py-2">
                  <p className="text-slate-500">Transfer (HTTP)</p>
                  <p className="font-mono font-semibold text-slate-200">53329</p>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between rounded-lg border border-slate-800 bg-[#030712] px-3 py-2 text-[11px]">
                <span className="text-slate-500">This device</span>
                <span className="truncate pl-3 font-mono text-slate-300">
                  {localInfo ? `${localInfo.name} · ${localInfo.platform}` : 'Unavailable'}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenTransfer}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-600/15 px-3 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-600/25"
              >
                <ArrowRightLeft size={14} /> Open LAN Transfer
              </button>
            </div>
          </section>

          {/* Local Data */}
          <section>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Database size={12} />
              <span>Local Data</span>
            </div>
            <div className="space-y-2 rounded-xl border border-slate-800 bg-[#0b0f19] p-3.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Projects / Tasks</span>
                <span className="font-mono text-slate-300">{projectCount} / {taskCount}</span>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#030712] px-3 py-2">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">SQLite database</p>
                <p className="mt-0.5 break-all font-mono text-[10.5px] text-slate-400">{dbPath || '—'}</p>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={onExportJSON}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
                >
                  <Download size={13} /> Copy JSON Backup
                </button>
                <button
                  type="button"
                  onClick={onResetDemo}
                  className="flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
                >
                  <RotateCcw size={13} /> Restore Demo Data
                </button>
              </div>
            </div>
          </section>

          <div className="flex items-start gap-2 rounded-xl border border-slate-800/70 bg-[#060913] px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-500">
            <Info size={13} className="mt-0.5 shrink-0 text-slate-500" />
            <span>
              Kepler Todo v1.0 · Wails v3 · Go · SQLite (pure Go) · React. Data stays on this device unless you explicitly transfer it over the local network.
            </span>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-800 bg-[#060913] px-5 py-3">
          <button onClick={onClose} className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
