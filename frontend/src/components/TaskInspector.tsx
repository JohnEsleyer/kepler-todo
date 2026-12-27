import React, { useState } from 'react';
import {
  CalendarDays,
  Copy,
  Inbox,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Project, Task, TaskPriority, TaskStatus } from '../types/todo';
import { COLOR_PRESETS, formatDueLabel, getColor, getTagColor, PRIORITY_META, STATUS_META } from '../theme/colors';
import { TaskCheckbox } from './ui/TaskCheckbox';
import { Dropdown } from './ui/Dropdown';

interface TaskInspectorProps {
  task: Task | null;
  projects: Project[];
  onClose: () => void;
  onUpdate: (patch: Partial<Task>) => void;
  onPickEmoji: (rect: DOMRect) => void;
  onOpenCalendar: () => void;
  onAddSubtask: (title: string) => void;
  onToggleSubtask: (subtaskId: string, done: boolean) => void;
  onDeleteSubtask: (subtaskId: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const TaskInspector: React.FC<TaskInspectorProps> = ({
  task,
  projects,
  onClose,
  onUpdate,
  onPickEmoji,
  onOpenCalendar,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
  onDuplicate,
  onDelete,
}) => {
  const [newSubtask, setNewSubtask] = useState('');
  const [newTag, setNewTag] = useState('');

  if (!task) return null;

  const proj = projects.find((p) => p.id === task.projectId);
  const col = getColor(task.color || proj?.color || 'indigo');
  const due = formatDueLabel(task.dueDate, task.dueTime);
  const stDone = task.subtasks.filter((s) => s.done).length;
  const stPct = task.subtasks.length ? Math.round((stDone / task.subtasks.length) * 100) : 0;

  const submitSubtask = () => {
    const clean = newSubtask.trim();
    if (!clean) return;
    onAddSubtask(clean);
    setNewSubtask('');
  };

  return (
    <aside className="animate-slide-right flex w-full max-w-[380px] shrink-0 flex-col border-l border-slate-800 bg-[#070b14] lg:h-full max-lg:fixed max-lg:bottom-0 max-lg:right-0 max-lg:top-11 max-lg:z-30 max-lg:shadow-2xl max-lg:shadow-black/85">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-[#060913] px-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col.hex }} />
          <span>Task Details</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onUpdate({ starred: !task.starred })}
            className={`rounded-lg p-1.5 transition hover:bg-slate-800 ${task.starred ? 'text-amber-400' : 'text-slate-400'}`}
            title="Star task"
          >
            <Star size={14} fill={task.starred ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            title="Close details"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {/* Title + optional emoji */}
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            onClick={(e) => onPickEmoji(e.currentTarget.getBoundingClientRect())}
            className="font-emoji flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-[#0b0f19] text-lg transition hover:border-indigo-500/60"
            title="Set optional task emoji"
          >
            {task.emoji || <Plus size={14} className="text-slate-500" />}
          </button>
          <textarea
            rows={2}
            value={task.title}
            onChange={(e) => onUpdate({ title: e.target.value })}
            className="flex-1 resize-none rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold leading-snug text-white outline-none transition hover:bg-[#0b0f19] focus:border-slate-700 focus:bg-[#0b0f19]"
          />
        </div>

        {/* Notes (directly below title) */}
        <div>
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">Notes</p>
          <textarea
            rows={4}
            value={task.notes}
            onChange={(e) => onUpdate({ notes: e.target.value })}
            placeholder="Write details, context, or links..."
            className="w-full resize-y rounded-xl border border-slate-800 bg-[#0b0f19] p-3 text-xs leading-relaxed text-slate-300 outline-none focus:border-indigo-500"
          />
        </div>

        {/* Core fields */}
        <div className="grid grid-cols-[90px_1fr] items-center gap-2.5 rounded-xl border border-slate-800/80 bg-[#0b0f19]/60 p-3 text-xs">
          <span className="font-semibold text-slate-500">Project</span>
          <Dropdown
            value={task.projectId || ''}
            onChange={(next) => onUpdate({ projectId: next || null })}
            title="Project"
            ariaLabel="Project"
            options={[
              {
                value: '',
                label: 'Inbox',
                icon: <Inbox size={12} className="text-slate-400" />,
              },
              ...projects.map((p) => ({
                value: p.id,
                label: p.name,
                icon: (
                  <span className="font-emoji text-[13px] leading-none">{p.emoji}</span>
                ),
              })),
            ]}
          />

          <span className="font-semibold text-slate-500">Status</span>
          <Dropdown
            value={task.status}
            onChange={(next) => onUpdate({ status: next as TaskStatus })}
            title="Status"
            ariaLabel="Status"
            options={STATUS_META.map((s) => {
              const c = getColor(s.color);
              return {
                value: s.id,
                label: s.label,
                icon: <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.hex }} />,
              };
            })}
          />

          <span className="font-semibold text-slate-500">Priority</span>
          <Dropdown
            value={task.priority}
            onChange={(next) => onUpdate({ priority: next as TaskPriority })}
            title="Priority"
            ariaLabel="Priority"
            options={PRIORITY_META.map((p) => {
              const c = getColor(p.color);
              return {
                value: p.id,
                label: p.label,
                icon: <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: c.hex }} />,
              };
            })}
          />

          <span className="font-semibold text-slate-500">Due Date</span>
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenCalendar}
              className="flex min-w-0 flex-1 items-center justify-between rounded-lg border border-slate-800 bg-[#030712] px-2.5 py-1.5 text-xs text-slate-200 transition hover:border-indigo-500/60"
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                <CalendarDays size={12} className="shrink-0 text-indigo-400" />
                <span className="truncate">
                  {due ? `${due.dateText} (${task.dueDate})` : task.dueDate ? task.dueDate : 'Pick date...'}
                </span>
              </span>
            </button>
            {task.dueDate && (
              <button
                type="button"
                onClick={() => onUpdate({ dueDate: '', dueTime: '' })}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-[#030712] text-slate-500 transition hover:border-rose-500/40 hover:text-rose-300"
                title="Clear due date"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {task.dueDate && (
            <>
              <span className="font-semibold text-slate-500">Time</span>
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdate({ dueTime: '' })}
                  className={`shrink-0 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                    !task.dueTime
                      ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                      : 'border-slate-800 bg-[#030712] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  Whole day
                </button>
                <input
                  type="time"
                  value={task.dueTime}
                  onChange={(e) => onUpdate({ dueTime: e.target.value })}
                  aria-label="Scheduled time of day"
                  className={`min-w-0 flex-1 rounded-lg border px-2 py-1 font-mono text-[11px] outline-none transition ${
                    task.dueTime
                      ? 'border-indigo-500/50 bg-indigo-500/10 text-indigo-100 focus:border-indigo-400'
                      : 'border-slate-800 bg-[#030712] text-slate-400 focus:border-indigo-500'
                  }`}
                />
              </div>
            </>
          )}
        </div>

        {/* Color override */}
        <div>
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <span>Color Override</span>
            <span className="font-mono text-[10px] font-normal normal-case">
              {task.color ? getColor(task.color).name : 'Project default'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onUpdate({ color: '' })}
              className={`flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-slate-600 bg-[#0b0f19] text-slate-400 transition hover:scale-110 ${
                !task.color ? 'ring-2 ring-white' : ''
              }`}
              title="Use project color"
            >
              <RotateCcw size={10} />
            </button>
            {COLOR_PRESETS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onUpdate({ color: c.id })}
                className={`h-6 w-6 rounded-full transition hover:scale-110 ${
                  task.color === c.id ? 'ring-2 ring-white ring-offset-2 ring-offset-[#070b14]' : ''
                }`}
                style={{ backgroundColor: c.hex }}
                title={c.name}
              />
            ))}
          </div>
        </div>

        {/* Tags */}
        <div>
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Tags</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {task.tags.map((tag) => {
              const tc = getTagColor(tag);
              return (
                <span
                  key={tag}
                  className="flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: tc.bg,
                    borderColor: tc.border,
                    color: tc.text,
                    boxShadow: `0 0 10px ${tc.glow}, inset 0 0 0 1px ${tc.glow}`,
                  }}
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => onUpdate({ tags: task.tags.filter((x) => x !== tag) })}
                    className="opacity-70 transition hover:opacity-100"
                    style={{ color: tc.text }}
                  >
                    <X size={10} />
                  </button>
                </span>
              );
            })}
            <input
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const clean = newTag.trim().toLowerCase().replace(/^#/, '');
                  if (clean && !task.tags.includes(clean)) onUpdate({ tags: [...task.tags, clean] });
                  setNewTag('');
                }
              }}
              placeholder="+ tag"
              className="w-20 rounded-full border border-slate-800 bg-[#0b0f19] px-2.5 py-0.5 text-[11px] outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Subtasks */}
        <div>
          <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <span>Subtasks</span>
            <span className="font-mono">{stDone}/{task.subtasks.length}</span>
          </div>
          {task.subtasks.length > 0 && (
            <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div className="h-full rounded-full transition-all duration-300" style={{ width: `${stPct}%`, backgroundColor: col.hex }} />
            </div>
          )}
          <div className="space-y-1.5">
            {task.subtasks.map((st) => (
              <div
                key={st.id}
                className="flex items-center gap-2.5 rounded-xl border border-slate-800/80 bg-[#0b0f19] px-2.5 py-2 text-xs"
              >
                <TaskCheckbox
                  size="sm"
                  checked={st.done}
                  color={st.done ? '#34d399' : col.hex}
                  onChange={() => onToggleSubtask(st.id, !st.done)}
                />
                <span className={`flex-1 ${st.done ? 'text-slate-500 line-through' : 'text-slate-200'}`}>
                  {st.title}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteSubtask(st.id)}
                  className="text-slate-600 transition hover:text-rose-400"
                  title="Delete subtask"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5">
            <input
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitSubtask()}
              placeholder="Add subtask..."
              className="flex-1 rounded-xl border border-slate-800 bg-[#0b0f19] px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
            />
            <button
              type="button"
              onClick={submitSubtask}
              className="rounded-xl border border-slate-700 bg-slate-800 px-2.5 text-slate-200 transition hover:bg-slate-700"
              title="Add subtask"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-slate-800 bg-[#060913] px-4 py-3">
        <button
          type="button"
          onClick={onDelete}
          className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
        >
          <Trash2 size={13} /> Delete
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
        >
          <Copy size={13} /> Duplicate
        </button>
      </div>
    </aside>
  );
};
