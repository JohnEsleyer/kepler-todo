import React, { useState } from 'react';
import { CalendarDays, CheckSquare, Flag, Plus, Star } from 'lucide-react';
import { Project, Task, TaskStatus } from '../types/todo';
import { formatDueLabel, getColor, getPriorityMeta, STATUS_META } from '../theme/colors';
import { TaskCheckbox } from './ui/TaskCheckbox';

interface KanbanBoardViewProps {
  tasks: Task[];
  projects: Project[];
  activeView: string;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
  onToggleDone: (task: Task) => void;
  onToggleStar: (task: Task) => void;
  onMoveStatus: (task: Task, status: TaskStatus) => void;
  onQuickAddStatus: (status: TaskStatus) => void;
}

export const KanbanBoardView: React.FC<KanbanBoardViewProps> = ({
  tasks,
  projects,
  activeView,
  selectedTaskId,
  onSelectTask,
  onToggleDone,
  onToggleStar,
  onMoveStatus,
  onQuickAddStatus,
}) => {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<TaskStatus | null>(null);
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  return (
    <div className="flex min-h-full items-start gap-4 overflow-x-auto pb-28">
      {STATUS_META.map((st) => {
        const sCol = getColor(st.color);
        const items = tasks.filter((t) => t.status === st.id);
        const isOver = overStatus === st.id;

        return (
          <div
            key={st.id}
            onDragOver={(e) => { e.preventDefault(); setOverStatus(st.id); }}
            onDragLeave={() => setOverStatus((cur) => (cur === st.id ? null : cur))}
            onDrop={(e) => {
              e.preventDefault();
              setOverStatus(null);
              const task = tasks.find((t) => t.id === dragId);
              if (task && task.status !== st.id) onMoveStatus(task, st.id);
              setDragId(null);
            }}
            className="flex max-h-[calc(100vh-240px)] w-72 shrink-0 flex-col gap-2.5 rounded-2xl border bg-[#060913]/90 p-3 transition-all duration-150"
            style={{
              borderColor: isOver ? sCol.hex : '#1e293b',
              boxShadow: isOver ? `inset 0 0 0 1px ${sCol.hex}` : undefined,
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-800/70 pb-2">
              <span
                className="rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: sCol.soft, borderColor: sCol.border, color: sCol.text }}
              >
                {st.label}
              </span>
              <span className="rounded-md bg-[#020617] px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                {items.length}
              </span>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
              {items.map((t) => {
                const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                const col = getColor(t.color || proj?.color || 'slate');
                const prMeta = getPriorityMeta(t.priority);
                const prCol = getColor(prMeta.color);
                const due = formatDueLabel(t.dueDate, t.dueTime);
                const isDone = t.status === 'done';

                return (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDragId(t.id)}
                    onDragEnd={() => { setDragId(null); setOverStatus(null); }}
                    onClick={() => onSelectTask(t.id)}
                    className={`relative cursor-grab overflow-hidden rounded-xl border bg-[#0b0f19] p-3 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg active:cursor-grabbing ${
                      dragId === t.id ? 'opacity-40 scale-95' : ''
                    } ${isDone ? 'opacity-60' : ''}`}
                    style={{ borderColor: selectedTaskId === t.id ? col.hex : '#1e293b' }}
                  >
                    <span className="absolute bottom-0 left-0 top-0 w-[3.5px]" style={{ backgroundColor: col.hex }} />
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <TaskCheckbox
                          size="sm"
                          checked={isDone}
                          color={isDone ? '#34d399' : col.hex}
                          onChange={() => onToggleDone(t)}
                        />
                        {t.emoji && <span className="font-emoji text-sm">{t.emoji}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onToggleStar(t); }}
                        onMouseDown={(e) => e.preventDefault()}
                        className={t.starred ? 'text-amber-400' : 'text-slate-600 hover:text-slate-300'}
                      >
                        <Star size={13} fill={t.starred ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <p className={`text-xs font-semibold leading-relaxed ${isDone ? 'text-slate-400 line-through' : 'text-slate-100'}`}>
                      {t.title}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {!activeView.startsWith('proj:') && proj && (
                        <span
                          className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px]"
                          style={{ backgroundColor: getColor(proj.color).soft, borderColor: getColor(proj.color).border, color: getColor(proj.color).text }}
                        >
                          <span className="font-emoji">{proj.emoji}</span> {proj.name}
                        </span>
                      )}
                      <span
                        className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px]"
                        style={{ backgroundColor: prCol.soft, borderColor: prCol.border, color: prCol.text }}
                      >
                        <Flag size={9} /> {prMeta.label}
                      </span>
                      {due && (
                        <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] ${
                          due.tone === 'overdue' ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                          : due.tone === 'today' ? 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                          : 'border-slate-800 bg-[#020617]/70 text-slate-400'
                        }`}>
                          <CalendarDays size={9} /> {due.text}
                        </span>
                      )}
                      {t.subtasks.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#020617]/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          <CheckSquare size={9} /> {t.subtasks.filter((x) => x.done).length}/{t.subtasks.length}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onQuickAddStatus(st.id)}
              className="flex w-full items-center gap-1.5 rounded-xl border border-dashed border-slate-800 px-2.5 py-1.5 text-xs text-slate-500 transition hover:border-slate-600 hover:bg-slate-800/40 hover:text-slate-200"
            >
              <Plus size={13} /> Add task
            </button>
          </div>
        );
      })}
    </div>
  );
};
