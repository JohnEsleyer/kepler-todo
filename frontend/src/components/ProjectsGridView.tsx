import React from 'react';
import { ChevronRight, Pin, Plus, Settings } from 'lucide-react';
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
    <div className="flex flex-col gap-2.5 pb-20">
      {filtered.map((p) => {
        const col = getColor(p.color);
        const pts = tasks.filter((t) => t.projectId === p.id);
        const done = pts.filter((t) => t.status === 'done').length;
        const active = pts.filter((t) => t.status === 'in_progress').length;
        const open = pts.length - done;
        const pct = pts.length ? Math.round((done / pts.length) * 100) : 0;

        return (
          <article
            key={p.id}
            onClick={() => onOpenProject(p.id)}
            className="group relative flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 pl-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/40 sm:gap-4 sm:px-5"
            style={{
              background: `linear-gradient(90deg, ${col.soft}, rgba(7,11,20,0.96) 48%)`,
              borderColor: col.border,
            }}
          >
            <span
              className="absolute bottom-0 left-0 top-0 w-[4px]"
              style={{ backgroundColor: col.hex }}
            />

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPickEmoji(p, e.currentTarget.getBoundingClientRect());
              }}
              className="font-emoji flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#020617]/60 text-xl transition hover:scale-110"
              title="Change project emoji"
            >
              {p.emoji}
            </button>

            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-bold text-white">{p.name}</h3>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {p.description || 'No description yet.'}
              </p>
            </div>

            <div className="hidden w-44 shrink-0 flex-col gap-1.5 md:flex lg:w-56">
              <div className="flex items-center justify-between font-mono text-[10.5px] text-slate-400">
                <span>{active} active · {open} open</span>
                <span>{pct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: col.hex }}
                />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              <span className="mr-1 rounded-md border border-slate-800/80 bg-[#020617]/70 px-2 py-0.5 font-mono text-[10px] text-slate-400 md:hidden">
                {pct}%
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePin(p);
                }}
                className={`rounded-lg p-1.5 transition hover:bg-white/10 ${
                  p.isPinned
                    ? 'text-amber-300'
                    : 'text-slate-500 opacity-0 group-hover:opacity-100 focus:opacity-100'
                }`}
                title={p.isPinned ? 'Unpin' : 'Pin'}
              >
                <Pin size={14} fill={p.isPinned ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEditProject(p);
                }}
                className="rounded-lg p-1.5 text-slate-500 opacity-0 transition hover:bg-white/10 hover:text-white focus:opacity-100 group-hover:opacity-100"
                title="Project settings"
              >
                <Settings size={14} />
              </button>
              <ChevronRight
                size={16}
                className="ml-0.5 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-slate-300"
              />
            </div>
          </article>
        );
      })}

      {filtered.length === 0 && q && (
        <div className="rounded-2xl border border-dashed border-slate-800 px-5 py-8 text-center text-xs text-slate-500">
          No projects match “{search.trim()}”.
        </div>
      )}

      <button
        type="button"
        onClick={onCreateProject}
        className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-dashed border-slate-700 bg-[#060913]/60 px-4 py-3.5 text-slate-400 transition-all duration-200 hover:border-indigo-500/70 hover:bg-indigo-600/10 hover:text-white"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f19]">
          <Plus size={16} />
        </span>
        <span className="text-xs font-semibold">New Project</span>
        <span className="hidden text-[11px] text-slate-500 sm:inline">Pick an emoji &amp; color</span>
      </button>
    </div>
  );
};
