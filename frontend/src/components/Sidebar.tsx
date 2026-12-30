import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  FolderKanban,
  Inbox,
  Layers,
  Pin,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  X,
} from 'lucide-react';
import { Project, Task } from '../types/todo';
import { getColor, getTagColor, isoDateOffset } from '../theme/colors';

interface SidebarProps {
  isOpen: boolean;
  isCompact: boolean;
  activeView: string;
  projects: Project[];
  tasks: Task[];
  onSelectView: (view: string) => void;
  onCollapse: () => void;
  onCreateProject: () => void;
  onEditProject: (project: Project) => void;
  onPickProjectEmoji: (project: Project, rect: DOMRect) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  isCompact,
  activeView,
  projects,
  tasks,
  onSelectView,
  onCollapse,
  onCreateProject,
  onEditProject,
  onPickProjectEmoji,
}) => {
  const [projectQuery, setProjectQuery] = useState('');

  const normalizedProjectQuery = projectQuery.trim().toLowerCase();
  const filteredProjects = useMemo(
    () =>
      normalizedProjectQuery
        ? projects.filter(
            (p) =>
              p.name.toLowerCase().includes(normalizedProjectQuery) ||
              p.description.toLowerCase().includes(normalizedProjectQuery)
          )
        : projects,
    [projects, normalizedProjectQuery]
  );

  if (!isOpen) return null;

  const today = isoDateOffset(0);
  const hasOverdue = tasks.some((t) => t.dueDate && t.dueDate < today && t.status !== 'done');
  const totalDone = tasks.filter((t) => t.status === 'done').length;

  const smartViews = [
    { id: 'projects',  label: 'Projects',   icon: FolderKanban, count: projects.length, color: 'indigo' },
    { id: 'today',     label: 'Today',      icon: Sun,          count: tasks.filter((t) => t.dueDate && t.dueDate <= today && t.status !== 'done').length, color: 'solar', alert: hasOverdue },
    { id: 'upcoming',  label: 'Calendar',   icon: CalendarDays, count: tasks.filter((t) => t.dueDate && t.status !== 'done').length, color: 'teal' },
    { id: 'inbox',     label: 'Inbox',      icon: Inbox,        count: tasks.filter((t) => !t.projectId && t.status !== 'done').length, color: 'slate' },
    { id: 'starred',   label: 'Starred',    icon: Star,         count: tasks.filter((t) => t.starred && t.status !== 'done').length, color: 'solar' },
    { id: 'all',       label: 'All Tasks',  icon: Layers,       count: tasks.filter((t) => t.status !== 'done').length, color: 'celestial' },
    { id: 'completed', label: 'Completed',  icon: CheckCircle2, count: totalDone, color: 'emerald' },
  ];

  const tagCounts: Record<string, number> = {};
  tasks.forEach((t) => t.tags.forEach((tag) => { tagCounts[tag] = (tagCounts[tag] || 0) + 1; }));
  const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);

  const pinnedProjects = filteredProjects.filter((p) => p.isPinned);
  const otherProjects = filteredProjects.filter((p) => !p.isPinned);

  const handleSelect = (view: string) => {
    onSelectView(view);
    if (isCompact) onCollapse();
  };

  const renderProjectRow = (p: Project) => {
    const col = getColor(p.color);
    const openCount = tasks.filter((t) => t.projectId === p.id && t.status !== 'done').length;
    const active = activeView === `proj:${p.id}`;

    return (
      <div
        key={p.id}
        onClick={() => handleSelect(`proj:${p.id}`)}
        className={`group relative flex cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-xl border px-2.5 py-2 text-xs font-medium transition-all duration-150 ${
          active ? 'text-white' : 'border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
        }`}
        style={active ? { backgroundColor: col.soft, borderColor: col.border } : undefined}
      >
        <span
          className="absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-r-full transition-opacity"
          style={{ backgroundColor: col.hex, opacity: active ? 1 : 0.65 }}
        />
        <div className="flex min-w-0 items-center gap-2 pl-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPickProjectEmoji(p, e.currentTarget.getBoundingClientRect());
            }}
            className="font-emoji flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-sm transition hover:scale-110 hover:bg-white/10"
            title="Change project emoji"
          >
            {p.emoji}
          </button>
          <span className="truncate">{p.name}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onEditProject(p); }}
            className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-white/10 hover:text-white group-hover:opacity-100"
            title="Project settings"
          >
            <Settings size={12} />
          </button>
          <span
            className={`min-w-[22px] rounded-md border px-1.5 py-0.5 text-center font-mono text-[10.5px] font-bold leading-none ${
              openCount === 0 ? 'border-slate-700/70 bg-slate-800/50 text-slate-400' : ''
            }`}
            style={
              openCount > 0
                ? {
                    backgroundColor: active ? `${col.hex}40` : `${col.hex}2b`,
                    borderColor: active ? col.hex : `${col.hex}88`,
                    color: active ? '#ffffff' : col.text,
                  }
                : undefined
            }
          >
            {openCount}
          </span>
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <aside
      className={`flex h-full w-64 shrink-0 select-none flex-col border-r border-slate-800/80 bg-[#060913] ${
        isCompact ? 'animate-slide-left relative z-40 shadow-2xl shadow-black/80' : ''
      }`}
    >
      {/* Sidebar header with explicit < collapse button */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800/70 px-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Layers size={14} className="text-indigo-400" />
          <span>Workspace</span>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white active:scale-95"
          title="Collapse sidebar"
        >
          <ChevronLeft size={15} />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-2.5 py-3">
        {/* Smart Views (Lucide icons only) */}
        <div>
          <p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Focus</p>
          <div className="space-y-0.5">
            {smartViews.map((v) => {
              const Icon = v.icon;
              const col = getColor(v.color);
              const active = activeView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelect(v.id)}
                  className={`relative flex w-full items-center justify-between rounded-xl border px-2.5 py-2 text-xs font-medium transition-all duration-150 ${
                    active ? 'text-white' : 'border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
                  }`}
                  style={active ? { backgroundColor: col.soft, borderColor: col.border } : undefined}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={15} style={{ color: active ? col.hex : undefined }} />
                    <span>{v.label}</span>
                  </span>
                  <span
                    className={`min-w-[22px] rounded-md border px-1.5 py-0.5 text-center font-mono text-[10.5px] font-bold leading-none ${
                      v.alert
                        ? 'border-rose-400/75 bg-rose-500/25 text-rose-100 shadow-sm shadow-rose-950/60'
                        : v.count === 0
                          ? 'border-slate-700/70 bg-slate-800/50 text-slate-400'
                          : ''
                    }`}
                    style={
                      !v.alert && v.count > 0
                        ? {
                            backgroundColor: active ? `${col.hex}40` : `${col.hex}2b`,
                            borderColor: active ? col.hex : `${col.hex}88`,
                            color: active ? '#ffffff' : col.text,
                          }
                        : undefined
                    }
                  >
                    {v.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Projects (with search + pinned group) */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Projects</span>
            <button
              type="button"
              onClick={onCreateProject}
              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              title="New Project"
            >
              <Plus size={13} />
            </button>
          </div>

          {projects.length > 0 && (
            <div className="relative mb-2 px-0.5">
              <Search size={12} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={projectQuery}
                onChange={(e) => setProjectQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && projectQuery) {
                    e.stopPropagation();
                    setProjectQuery('');
                  }
                }}
                placeholder="Search projects..."
                aria-label="Search projects"
                className="w-full rounded-lg border border-slate-800 bg-[#0b0f19] py-1.5 pl-7 pr-6 text-[11.5px] text-slate-200 outline-none transition placeholder:text-slate-500 focus:border-indigo-500/70"
              />
              {projectQuery && (
                <button
                  type="button"
                  onClick={() => setProjectQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:text-white"
                  title="Clear project search"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          )}

          {pinnedProjects.length > 0 && (
            <div className="mb-2.5">
              <div className="mb-1 flex items-center gap-1.5 px-2 text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
                <Pin size={9} />
                <span>Pinned</span>
              </div>
              <div className="space-y-0.5">{pinnedProjects.map(renderProjectRow)}</div>
            </div>
          )}

          <div className="space-y-0.5">
            {otherProjects.map(renderProjectRow)}
            {otherProjects.length === 0 && pinnedProjects.length === 0 && (
              <p className="px-2 py-2 text-[11px] text-slate-600">
                {projects.length === 0 ? 'No projects yet.' : `No projects match “${projectQuery.trim()}”.`}
              </p>
            )}
          </div>
        </div>

        {/* Color Tags */}
        {topTags.length > 0 && (
          <div>
            <p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Tags</p>
            <div className="flex flex-wrap gap-1.5 px-1.5">
              {topTags.map(([tag, count]) => {
                const tc = getTagColor(tag);
                const active = activeView === `tag:${tag}`;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleSelect(`tag:${tag}`)}
                    className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition hover:brightness-110"
                    style={{
                      backgroundColor: active ? tc.activeBg : tc.bg,
                      borderColor: tc.border,
                      color: tc.text,
                      boxShadow: active
                        ? `0 0 12px ${tc.glow}, inset 0 0 0 1px ${tc.glow}`
                        : `inset 0 0 0 1px ${tc.glow}`,
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tc.hex }} />
                    <span>{tag}</span>
                    <span
                      className="rounded bg-black/35 px-1 py-0.5 font-mono text-[10px] font-bold leading-none"
                      style={{ color: tc.text }}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex h-11 shrink-0 items-center border-t border-slate-800/70 bg-[#050811] px-3 text-[11px] text-slate-300">
        <span className="font-mono font-semibold">
          <span className="text-emerald-300">{totalDone}</span>
          <span className="text-slate-500">/</span>
          <span>{tasks.length}</span> done
        </span>
      </div>
    </aside>
  );

  // On small horizontal screens, float above the content and close when clicking the open right area
  if (isCompact) {
    return (
      <div className="fixed inset-0 top-11 z-40 flex">
        {sidebarContent}
        <div
          className="animate-fade-in flex-1 bg-black/50 backdrop-blur-[2px] transition-opacity"
          onClick={onCollapse}
          aria-label="Close sidebar"
        />
      </div>
    );
  }

  return sidebarContent;
};
