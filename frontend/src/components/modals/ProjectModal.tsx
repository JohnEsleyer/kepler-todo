import React, { useEffect, useState } from 'react';
import { Check, Pin, Trash2, X } from 'lucide-react';
import { Project, SaveProjectInput } from '../../types/todo';
import { COLOR_PRESETS, getColor } from '../../theme/colors';

interface ProjectModalProps {
  isOpen: boolean;
  project: Project | null;
  onClose: () => void;
  onSave: (input: SaveProjectInput) => void;
  onDelete?: (project: Project) => void;
  onPickEmoji: (rect: DOMRect, cb: (emoji: string) => void) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  project,
  onClose,
  onSave,
  onDelete,
  onPickEmoji,
}) => {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [emoji, setEmoji] = useState('🚀');
  const [color, setColor] = useState('indigo');
  const [isPinned, setIsPinned] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(project?.name || '');
    setDesc(project?.description || '');
    setEmoji(project?.emoji || '🚀');
    setColor(project?.color || 'indigo');
    setIsPinned(!!project?.isPinned);
  }, [isOpen, project]);

  if (!isOpen) return null;
  const col = getColor(color);

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="animate-modal-pop w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-[#070b14] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-sm font-bold text-white">{project ? 'Edit Project' : 'New Project'}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Live Preview */}
          <div
            className="relative flex items-center gap-3 overflow-hidden rounded-xl border p-3.5 pl-4"
            style={{ backgroundColor: col.soft, borderColor: col.border }}
          >
            <span className="absolute bottom-0 left-0 top-0 w-1" style={{ backgroundColor: col.hex }} />
            <button
              type="button"
              onClick={(e) => onPickEmoji(e.currentTarget.getBoundingClientRect(), setEmoji)}
              className="font-emoji flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#020617]/60 text-2xl transition hover:scale-105"
              title="Pick project emoji"
            >
              {emoji}
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">{name.trim() || 'Untitled Project'}</p>
              <p className="truncate text-[11px] text-slate-300/80">{desc.trim() || 'Click the emoji to customize icon'}</p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Project Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && name.trim()) {
                  onSave({ id: project?.id || '', name: name.trim(), description: desc.trim(), emoji, color, isPinned });
                  onClose();
                }
              }}
              placeholder="e.g. Kepler Android"
              className="w-full rounded-xl border border-slate-700 bg-[#0b0f19] px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Description</label>
            <input
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Short summary..."
              className="w-full rounded-xl border border-slate-700 bg-[#0b0f19] px-3.5 py-2 text-xs text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold text-slate-300">Color Theme</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.id)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full transition hover:scale-110 ${
                    color === c.id ? 'ring-2 ring-white ring-offset-2 ring-offset-[#070b14]' : ''
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                >
                  {color === c.id && <Check size={13} className="text-[#030712]" strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsPinned((v) => !v)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              isPinned ? 'border-amber-500/40 bg-amber-500/15 text-amber-200' : 'border-slate-800 bg-[#0b0f19] text-slate-400 hover:text-white'
            }`}
          >
            <Pin size={13} fill={isPinned ? 'currentColor' : 'none'} />
            <span>{isPinned ? 'Pinned to top of sidebar' : 'Pin project to sidebar'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 bg-[#060913] px-5 py-3">
          {project && onDelete ? (
            <button
              type="button"
              onClick={() => { onDelete(project); onClose(); }}
              className="flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-rose-400 transition hover:bg-rose-950/40"
            >
              <Trash2 size={13} /> Delete
            </button>
          ) : <div />}

          <div className="flex items-center gap-2">
            <button onClick={onClose} className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white">
              Cancel
            </button>
            <button
              onClick={() => {
                if (!name.trim()) return;
                onSave({ id: project?.id || '', name: name.trim(), description: desc.trim(), emoji, color, isPinned });
                onClose();
              }}
              className="rounded-xl px-4 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
              style={{ backgroundColor: col.hex }}
            >
              Save Project
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
