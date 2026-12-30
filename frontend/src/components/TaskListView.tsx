import React, { useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Flag,
  Inbox,
  Star,
  Trash2,
} from 'lucide-react';
import { Project, Task } from '../types/todo';
import { formatDueLabel, getColor, getPriorityMeta, getStatusMeta, getTagColor, isoDateOffset, PRIORITY_META, STATUS_META } from '../theme/colors';
import { TaskCheckbox } from './ui/TaskCheckbox';

interface TaskListViewProps {
  tasks: Task[];
  projects: Project[];
  groupBy: 'status' | 'project' | 'priority' | 'due' | 'time' | 'none';
  activeView: string;
  selectedTaskId: string | null;
  collapsedGroups: Record<string, boolean>;
  onToggleGroup: (key: string) => void;
  onSelectTask: (taskId: string) => void;
  onToggleDone: (task: Task) => void;
  onToggleStar: (task: Task) => void;
  onPickDate: (task: Task) => void;
  onDeleteCompleted?: (tasks: Task[]) => void;
}

export const TaskListView: React.FC<TaskListViewProps> = ({
  tasks,
  projects,
  groupBy,
  activeView,
  selectedTaskId,
  collapsedGroups,
  onToggleGroup,
  onSelectTask,
  onToggleDone,
  onToggleStar,
  onPickDate,
  onDeleteCompleted,
}) => {
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const showProjectChip = !activeView.startsWith('proj:');
  const isCompletedView = activeView === 'completed';
  const activeTasks = isCompletedView ? tasks : tasks.filter((t) => t.status !== 'done');
  const completedTasks = isCompletedView ? [] : tasks.filter((t) => t.status === 'done');

  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-[#070b14] text-indigo-400">
          <CheckSquare size={26} />
        </div>
        <h3 className="mt-4 text-sm font-bold text-slate-200">All clear here</h3>
        <p className="mt-1 max-w-xs text-xs text-slate-500">
          Add a task above or adjust your filters to bring other items into view.
        </p>
      </div>
    );
  }

  let groups: Array<{ key: string; label: string; colorId: string; emoji?: string; items: Task[] }> = [];
  if (groupBy === 'none') {
    groups = activeTasks.length > 0 ? [{ key: 'all', label: 'Tasks', colorId: 'indigo', items: activeTasks }] : [];
  } else if (groupBy === 'status') {
    groups = STATUS_META.map((s) => ({
      key: `st-${s.id}`,
      label: s.label,
      colorId: s.color,
      items: activeTasks.filter((t) => t.status === s.id),
    })).filter((g) => g.items.length > 0);
  } else if (groupBy === 'priority') {
    groups = PRIORITY_META.map((p) => ({
      key: `pr-${p.id}`,
      label: p.label,
      colorId: p.color,
      items: activeTasks.filter((t) => t.priority === p.id),
    })).filter((g) => g.items.length > 0);
  } else if (groupBy === 'project') {
    groups = projects
      .map((p) => ({
        key: `pj-${p.id}`,
        label: p.name,
        colorId: p.color,
        emoji: p.emoji,
        items: activeTasks.filter((t) => t.projectId === p.id),
      }))
      .filter((g) => g.items.length > 0);
    const inbox = activeTasks.filter((t) => !t.projectId);
    if (inbox.length > 0) groups.push({ key: 'pj-inbox', label: 'Inbox', colorId: 'slate', items: inbox });
  } else if (groupBy === 'time') {
    const today = isoDateOffset(0);
    const bySchedule = (a: Task, b: Task) => {
      if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      const at = a.dueTime || '';
      const bt = b.dueTime || '';
      if (!at && bt) return -1;
      if (at && !bt) return 1;
      return at.localeCompare(bt);
    };
    groups = [
      { key: 'tm-over',  label: 'Overdue',   colorId: 'crimson', items: activeTasks.filter((t) => t.dueDate && t.dueDate < today).sort(bySchedule) },
      { key: 'tm-sched', label: 'Scheduled', colorId: 'teal',    items: activeTasks.filter((t) => (!t.dueDate || t.dueDate >= today) && !!t.dueTime).sort(bySchedule) },
      { key: 'tm-all',   label: 'Whole Day', colorId: 'solar',   items: activeTasks.filter((t) => (!t.dueDate || t.dueDate >= today) && !t.dueTime).sort(bySchedule) },
    ].filter((g) => g.items.length > 0);
  } else {
    const today = isoDateOffset(0);
    const bySchedule = (a: Task, b: Task) => {
      if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      const at = a.dueTime || '';
      const bt = b.dueTime || '';
      if (!at && bt) return -1;
      if (at && !bt) return 1;
      return at.localeCompare(bt);
    };
    groups = [
      { key: 'due-over',  label: 'Overdue',  colorId: 'crimson', items: activeTasks.filter((t) => t.dueDate && t.dueDate < today).sort(bySchedule) },
      { key: 'due-today', label: 'Today',    colorId: 'solar',   items: activeTasks.filter((t) => t.dueDate === today).sort(bySchedule) },
      { key: 'due-later', label: 'Upcoming', colorId: 'teal',    items: activeTasks.filter((t) => t.dueDate && t.dueDate > today).sort(bySchedule) },
      { key: 'due-none',  label: 'No Date',  colorId: 'slate',   items: activeTasks.filter((t) => !t.dueDate) },
    ].filter((g) => g.items.length > 0);
  }

  const renderTaskRow = (t: Task) => {
    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
    const col = getColor(t.color || proj?.color || 'slate');
    const prMeta = getPriorityMeta(t.priority);
    const prCol = getColor(prMeta.color);
    const stMeta = getStatusMeta(t.status);
    const due = formatDueLabel(t.dueDate, t.dueTime);
    const stDone = t.subtasks.filter((s) => s.done).length;
    const isDone = t.status === 'done';
    const isSelected = selectedTaskId === t.id;
    const normalizedNote = t.notes.trim().replace(/\s+/g, ' ');
    const notePreview = normalizedNote.length > 90 ? `${normalizedNote.slice(0, 90).trimEnd()}...` : normalizedNote;

    return (
      <div
        key={t.id}
        data-task-row={t.id}
        onClick={() => onSelectTask(t.id)}
        className={`group relative flex cursor-pointer items-center gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 transition-all duration-150 ${
          isSelected
            ? 'bg-[#111827] shadow-lg'
            : 'border-slate-800/85 bg-[#0b0f19]/80 hover:border-slate-700 hover:bg-[#0f172a]/90'
        } ${isDone ? 'opacity-65' : ''}`}
        style={{
          borderColor: isSelected ? col.hex : undefined,
        }}
      >
        {/* Colored left spine */}
        <span
          className="absolute bottom-0 left-0 top-0 w-[3.5px]"
          style={{ backgroundColor: col.hex }}
        />

        <TaskCheckbox
          checked={isDone}
          color={isDone ? '#34d399' : col.hex}
          onChange={() => onToggleDone(t)}
        />

        {t.emoji && (
          <span className="font-emoji text-base leading-none">{t.emoji}</span>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`truncate text-[13px] font-semibold transition-colors ${
                isDone ? 'text-slate-400 line-through' : 'text-slate-100'
              }`}
            >
              {t.title}
            </span>
          </div>
          {notePreview && (
            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-400">
              {notePreview}
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {showProjectChip && (
              <span
                className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: proj ? getColor(proj.color).soft : 'rgba(15,23,42,0.7)',
                  borderColor: proj ? getColor(proj.color).border : '#1e293b',
                  color: proj ? getColor(proj.color).text : '#94a3b8',
                }}
              >
                {proj ? (
                  <span className="font-emoji">{proj.emoji}</span>
                ) : (
                  <Inbox size={10} />
                )}
                <span>{proj ? proj.name : 'Inbox'}</span>
              </span>
            )}

            {groupBy !== 'status' && (
              <span className="rounded-md border border-slate-800 bg-[#020617]/70 px-1.5 py-0.5 text-[10px] text-slate-400">
                {stMeta.label}
              </span>
            )}

            <span
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium"
              style={{ backgroundColor: prCol.soft, borderColor: prCol.border, color: prCol.text }}
            >
              <Flag size={9} />
              {prMeta.label}
            </span>

            {due && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onPickDate(t); }}
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition hover:brightness-110 ${
                  due.tone === 'overdue'
                    ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                    : due.tone === 'today'
                      ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                      : 'border-slate-800 bg-[#020617]/70 text-slate-400'
                }`}
              >
                <CalendarDays size={9} />
                {due.text}
              </button>
            )}

            {t.subtasks.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#020617]/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                <CheckSquare size={9} />
                {stDone}/{t.subtasks.length}
              </span>
            )}

            {t.tags.slice(0, 3).map((tag) => {
              const tc = getTagColor(tag);
              return (
                <span
                  key={tag}
                  className="rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: tc.bg,
                    borderColor: tc.border,
                    color: tc.text,
                    boxShadow: `inset 0 0 0 1px ${tc.glow}`,
                  }}
                >
                  #{tag}
                </span>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onToggleStar(t); }}
          onMouseDown={(e) => e.preventDefault()}
          className={`rounded-lg p-1.5 transition hover:scale-110 ${
            t.starred ? 'text-amber-400 opacity-100' : 'text-slate-600 opacity-0 hover:text-slate-300 group-hover:opacity-100'
          }`}
          title="Star task"
        >
          <Star size={14} fill={t.starred ? 'currentColor' : 'none'} />
        </button>
      </div>
    );
  };

  return (
    <div className="pb-32">
      {isCompletedView && activeTasks.length > 0 && onDeleteCompleted && (
        <div className="mb-3 flex items-center justify-between gap-2 px-1">
          <span className="text-[11px] font-medium text-slate-500">
            {activeTasks.length} completed task{activeTasks.length === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            onClick={() => onDeleteCompleted(activeTasks)}
            className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20 active:scale-95"
            title="Delete all completed tasks"
          >
            <Trash2 size={12} />
            <span>Delete all</span>
          </button>
        </div>
      )}
      <div className="space-y-6">
      {groups.map((g) => {
        const gCol = getColor(g.colorId);
        const collapsed = !!collapsedGroups[g.key];

        return (
          <div key={g.key}>
            <button
              type="button"
              onClick={() => onToggleGroup(g.key)}
              className="mb-2 flex items-center gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-slate-800/40"
            >
              {collapsed ? <ChevronRight size={14} className="text-slate-500" /> : <ChevronDown size={14} className="text-slate-500" />}
              <span
                className="flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: gCol.soft, borderColor: gCol.border, color: gCol.text }}
              >
                {g.emoji && <span className="font-emoji">{g.emoji}</span>}
                <span>{g.label}</span>
              </span>
              <span className="rounded-md bg-[#0b0f19] px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                {g.items.length}
              </span>
            </button>

            {!collapsed && (
              <div className="space-y-1.5">
                {g.items.map(renderTaskRow)}
              </div>
            )}
          </div>
        );
      })}

      {!isCompletedView && completedTasks.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setCompletedExpanded((prev) => !prev)}
              className="flex items-center gap-2 rounded-lg px-2 py-1 text-left transition hover:bg-slate-800/40"
            >
              {completedExpanded ? <ChevronDown size={14} className="text-slate-500" /> : <ChevronRight size={14} className="text-slate-500" />}
              <span
                className="flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  color: '#34d399',
                }}
              >
                <span>Completed</span>
              </span>
              <span className="rounded-md bg-[#0b0f19] px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                {completedTasks.length}
              </span>
            </button>
            {onDeleteCompleted && (
              <button
                type="button"
                onClick={() => onDeleteCompleted(completedTasks)}
                className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[10.5px] font-semibold text-rose-300 transition hover:bg-rose-500/20 active:scale-95"
                title="Delete all completed tasks"
              >
                <Trash2 size={11} />
                <span>Delete all</span>
              </button>
            )}
          </div>

          {completedExpanded && (
            <div className="space-y-1.5">
              {completedTasks.map(renderTaskRow)}
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
