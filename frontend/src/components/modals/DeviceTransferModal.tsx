import React, { useCallback, useEffect, useState } from 'react';
import { Events } from '@wailsio/runtime';
import { ArrowRightLeft, CheckCircle2, Loader2, Monitor, RefreshCw, Smartphone, Wifi, X } from 'lucide-react';
import { DiscoveredDevice, TransferProgress } from '../../types/todo';
import { LocalSyncAPI } from '../../services/bridge';
import { useConfirm } from '../ui/ConfirmDialog';

interface DeviceTransferModalProps {
  isOpen: boolean;
  workspaceName: string;
  onClose: () => void;
  onComplete: () => void;
}

export const DeviceTransferModal: React.FC<DeviceTransferModalProps> = ({
  isOpen,
  workspaceName,
  onClose,
  onComplete,
}) => {
  const confirm = useConfirm();
  const [localInfo, setLocalInfo] = useState<DiscoveredDevice | null>(null);
  const [devices, setDevices] = useState<DiscoveredDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [selected, setSelected] = useState<DiscoveredDevice | null>(null);
  const [transferring, setTransferring] = useState(false);
  const [progress, setProgress] = useState<TransferProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const scan = useCallback(async () => {
    setScanning(true);
    setError(null);
    try {
      const [info, list] = await Promise.all([
        LocalSyncAPI.getLocalInfo(),
        LocalSyncAPI.discoverDevices(),
      ]);
      setLocalInfo(info);
      setDevices(list || []);
    } catch (e) {
      setError(`${e}`);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setSelected(null);
    setError(null);
    setSuccess(null);
    setProgress(null);
    setTransferring(false);
    scan();
    const off = Events.On('sync:progress', (ev: any) => {
      const payload = (Array.isArray(ev?.data) ? ev.data[0] : ev?.data) as TransferProgress | undefined;
      if (payload) setProgress(payload);
    });
    return () => { if (typeof off === 'function') off(); };
  }, [isOpen, scan]);

  if (!isOpen) return null;

  const handleTransfer = async () => {
    if (!selected || transferring) return;
    const mismatch = selected.workspaceName !== workspaceName;
    const ok = await confirm({
      title: mismatch ? 'Workspace Name Mismatch' : 'Replace Remote Database',
      message: mismatch
        ? `Both devices must share the same workspace name for a transfer to succeed.\n\nThis device: "${workspaceName}"\nTarget: "${selected.workspaceName}"\n\nRename one of the workspaces in Settings first.`
        : `Send your SQLite database to "${selected.name}"?\n\nAll tasks and projects on the target device will be replaced atomically after the receiver approves.`,
      confirmText: mismatch ? 'Try Anyway' : 'Send & Replace',
      isDanger: !mismatch,
    });
    if (!ok) return;

    setTransferring(true);
    setError(null);
    setSuccess(null);
    setProgress(null);
    try {
      const res = await LocalSyncAPI.transferToDevice(selected.address, selected.port || 53329);
      setSuccess(res.message);
      onComplete();
    } catch (e) {
      setError(`${e}`.replace(/^Error:\s*/, ''));
    } finally {
      setTransferring(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="animate-modal-pop flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#070b14] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-300">
              <ArrowRightLeft size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">LAN Transfer</h2>
              <p className="text-[11px] text-slate-400">Direct device-to-device SQLite sync (ports 53328 / 53329)</p>
            </div>
          </div>
          <button disabled={transferring} onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex items-center justify-between rounded-xl border border-indigo-500/25 bg-indigo-500/5 p-3.5">
            <div className="flex items-center gap-2.5">
              <Monitor size={16} className="text-indigo-300" />
              <div>
                <p className="text-xs font-semibold text-white">{localInfo?.name || 'This Device'}</p>
                <p className="font-mono text-[10px] text-slate-500">{localInfo?.platform || ''}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wider text-slate-500">Workspace</p>
              <p className="font-mono text-xs font-semibold text-indigo-300">{workspaceName}</p>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">Nearby Devices</span>
              <button
                onClick={scan}
                disabled={scanning || transferring}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                {scanning ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                {scanning ? 'Scanning...' : 'Rescan'}
              </button>
            </div>
            <div className="space-y-2">
              {devices.map((d) => {
                const isSel = selected?.id === d.id;
                const mismatch = d.workspaceName !== workspaceName;
                const isPhone = /android|ios/i.test(d.platform);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelected(d)}
                    disabled={transferring}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition disabled:opacity-60 ${
                      isSel ? 'border-indigo-500/60 bg-indigo-600/15' : 'border-slate-800 bg-[#0b0f19] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-800 text-slate-300">
                        {isPhone ? <Smartphone size={17} /> : <Monitor size={17} />}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white">{d.name}</p>
                        <p className="font-mono text-[10px] text-slate-500">{d.address}:{d.port} · {d.platform}</p>
                      </div>
                    </div>
                    <span className={`font-mono text-[11px] font-semibold ${mismatch ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {d.workspaceName}
                    </span>
                  </button>
                );
              })}
              {!scanning && devices.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center">
                  <Wifi size={20} className="mx-auto mb-2 text-slate-600" />
                  <p className="text-xs font-semibold text-slate-400">No nearby Kepler Todo devices found</p>
                  <p className="mt-1 text-[11px] text-slate-500">Make sure both devices are on the same Wi-Fi and open.</p>
                </div>
              )}
            </div>
          </div>

          {progress && (
            <div className="rounded-xl border border-slate-800 bg-[#0b0f19] p-3.5">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-semibold capitalize text-indigo-300">{progress.phase}</span>
                <span className="font-mono text-slate-400">{Math.max(0, progress.percent)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-all duration-300" style={{ width: `${Math.max(3, progress.percent)}%` }} />
              </div>
              <p className="mt-2 text-[11px] text-slate-400">{progress.message}</p>
            </div>
          )}

          {error && <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">{error}</div>}
          {success && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <CheckCircle2 size={14} /> {success}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-[#060913] px-5 py-3">
          <button disabled={transferring} onClick={onClose} className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white disabled:opacity-40">
            Close
          </button>
          <button
            disabled={!selected || transferring}
            onClick={handleTransfer}
            className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            {transferring ? <Loader2 size={13} className="animate-spin" /> : <ArrowRightLeft size={13} />}
            {transferring ? 'Transferring...' : 'Transfer State'}
          </button>
        </div>
      </div>
    </div>
  );
};
