import React from 'react';
import { Pin, Plus, Settings } from 'lucide-react';
import { Project, Task } from '../types/todo';
import { getColor } from '../theme/colors';

interface ProjectsGridViewProps {
  projects: Project[];
  tasks: Task[];
  search: string;
  onOpenProject: (id: string) => void;
  onCreateProject: () => void;
  onEditProject: (p: Project) => void;
  onTogglePin: (p: Project) => void;
  onPickEmoji: (p: Project, rect: DOMRect) => void;
}

export const ProjectsGridView: React.FC<ProjectsGridViewProps> = ({
  projects,
  tasks,
  search,
  onOpenProject,
  onCreateProject,
  onEditProject,
  onTogglePin,
  onPickEmoji,
}) => {
  const q = search.trim().toLowerCase();
  const filtered = projects.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
  );

  return (
    <div className="grid grid-cols-1 gap-4 pb-20 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {filtered.map((p) => {
        const col = getColor(p.color);
        const pts = tasks.filter((t) => t.projectId === p.id);
        const done = pts.filter((t) => t.status === 'done').length;
        const active = pts.filter((t) => t.status === 'in_progress').length;
        const pct = pts.length ? Math.round((done / pts.length) * 100) : 0;

        return (
          <article
            key={p.id}
            onClick={() => onOpenProject(p.id)}
            className="group relative flex min-h-[196px] cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border p-5 pl-6 transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl"
            style={{
              background: `linear-gradient(155deg, ${col.soft}, rgba(7,11,20,0.96) 65%)`,
              borderColor: col.border,
            }}
          >
            <span className="absolute bottom-0 left-0 top-0 w-[5px]" style={{ backgroundColor: col.hex }} />

            <div>
              <div className="flex items-start justify-between">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onPickEmoji(p, e.currentTarget.getBoundingClientRect()); }}
                  className="font-emoji flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-[#020617]/60 text-2xl transition hover:scale-110"
                  title="Change project emoji"
                >
                  {p.emoji}
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onTogglePin(p); }}
                    className={`rounded-lg p-1.5 transition hover:bg-white/10 ${p.isPinned ? 'text-amber-300' : 'text-slate-500 opacity-0 group-hover:opacity-100'}`}
                    title={p.isPinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin size={14} fill={p.isPinned ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onEditProject(p); }}
                    className="rounded-lg p-1.5 text-slate-500 opacity-0 transition hover:bg-white/10 hover:text-white group-hover:opacity-100"
                    title="Project settings"
                  >
                    <Settings size={14} />
                  </button>
                </div>
              </div>
              <h3 className="mt-4 text-[15px] font-bold text-white">{p.name}</h3>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                {p.description || 'No description yet.'}
              </p>
            </div>

            <div className="mt-5">
              <div className="mb-1.5 flex items-center justify-between font-mono text-[10.5px] text-slate-400">
                <span>{active} active · {pts.length - done} open</span>
                <span>{pct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: col.hex }}
                />
              </div>
            </div>
          </article>
        );
      })}

      <button
        type="button"
        onClick={onCreateProject}
        className="flex min-h-[196px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-700 bg-[#060913]/60 text-slate-400 transition-all duration-200 hover:-translate-y-1 hover:border-indigo-500/70 hover:bg-indigo-600/10 hover:text-white"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-800 bg-[#0b0f19]">
          <Plus size={20} />
        </div>
        <span className="text-xs font-semibold">New Project</span>
        <span className="text-[11px] text-slate-500">Pick an emoji & color</span>
      </button>
    </div>
  );
};
