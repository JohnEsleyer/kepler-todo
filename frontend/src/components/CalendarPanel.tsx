import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Clock,
  Maximize2,
  Minimize2,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { Project, Task } from '../types/todo';
import { formatDueLabel, formatTimeLabel, getColor, isoDateOffset } from '../theme/colors';

interface CalendarPanelProps {
  isOpen: boolean;
  fullScreen: boolean;
  onToggleFullScreen: () => void;
  onClose?: () => void;
  selectedDate: string; // YYYY-MM-DD
  selectedTime?: string; // HH:MM or '' (whole day)
  mode: 'pick' | 'browse';
  pickerTitle?: string;
  projects: Project[];
  tasks: Task[];
  onSelectDate: (iso: string) => void;
  onSelectDateTime?: (iso: string, time: string) => void;
  onSelectTask?: (taskId: string) => void;
  onQuickAddOnDate?: (iso: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIME_PRESETS = [
  { label: '9 AM', value: '09:00' },
  { label: '12 PM', value: '12:00' },
  { label: '3 PM', value: '15:00' },
  { label: '6 PM', value: '18:00' },
  { label: '9 PM', value: '21:00' },
];

function toISO(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseInitial(dateISO: string): Date {
  if (dateISO && /^\d{4}-\d{2}-\d{2}$/.test(dateISO)) {
    return new Date(dateISO + 'T12:00:00');
  }
  return new Date();
}

function compareByDueTime(a: Task, b: Task): number {
  const at = a.dueTime || '';
  const bt = b.dueTime || '';
  if (!at && bt) return -1;
  if (at && !bt) return 1;
  return at.localeCompare(bt);
}

export const CalendarPanel: React.FC<CalendarPanelProps> = ({
  isOpen,
  fullScreen,
  onToggleFullScreen,
  onClose,
  selectedDate,
  selectedTime = '',
  mode,
  pickerTitle,
  projects,
  tasks,
  onSelectDate,
  onSelectDateTime,
  onSelectTask,
  onQuickAddOnDate,
}) => {
  const initialDate = useMemo(() => parseInitial(selectedDate), [selectedDate]);

  const [cursorYear, setCursorYear] = useState(initialDate.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(initialDate.getMonth());
  const [draftDate, setDraftDate] = useState(selectedDate);
  const [draftTime, setDraftTime] = useState(selectedTime);
  const todayISO = isoDateOffset(0);

  // Re-center the visible month whenever the panel opens or the selection jumps
  // (e.g. picking a date for a different task, or pressing "Today").
  useEffect(() => {
    if (!isOpen) return;
    setDraftDate(selectedDate);
    setDraftTime(selectedTime || '');
    const d = parseInitial(selectedDate);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
  }, [isOpen, selectedDate, selectedTime]);

  if (!isOpen) return null;

  const activeDate = mode === 'pick' ? draftDate : selectedDate;

  const commitPick = (iso: string, time: string) => {
    const cleanTime = iso ? time : '';
    if (onSelectDateTime) {
      onSelectDateTime(iso, cleanTime);
    } else {
      onSelectDate(iso);
    }
  };

  const firstDay = new Date(cursorYear, cursorMonth, 1).getDay();
  const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
  const prevMonthDays = new Date(cursorYear, cursorMonth, 0).getDate();

  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = firstDay - 1; i >= 0; i--) {
    const pm = cursorMonth === 0 ? 11 : cursorMonth - 1;
    const py = cursorMonth === 0 ? cursorYear - 1 : cursorYear;
    const d = prevMonthDays - i;
    cells.push({ iso: toISO(py, pm, d), day: d, inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ iso: toISO(cursorYear, cursorMonth, d), day: d, inMonth: true });
  }
  while (cells.length < 42) {
    const nm = cursorMonth === 11 ? 0 : cursorMonth + 1;
    const ny = cursorMonth === 11 ? cursorYear + 1 : cursorYear;
    const d = cells.length - (firstDay + daysInMonth) + 1;
    cells.push({ iso: toISO(ny, nm, d), day: d, inMonth: false });
  }

  const tasksByDate = new Map<string, Task[]>();
  tasks.forEach((t) => {
    if (!t.dueDate) return;
    const arr = tasksByDate.get(t.dueDate) || [];
    arr.push(t);
    tasksByDate.set(t.dueDate, arr);
  });
  tasksByDate.forEach((arr) => arr.sort(compareByDueTime));

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const monthLabel = new Date(cursorYear, cursorMonth, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const stepMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  const quickPresets = [
    { label: 'Today', iso: isoDateOffset(0), icon: Sun },
    { label: 'Tomorrow', iso: isoDateOffset(1), icon: CalendarDays },
    { label: 'In 3 Days', iso: isoDateOffset(3), icon: CalendarDays },
    { label: 'Next Week', iso: isoDateOffset(7), icon: CalendarDays },
    { label: 'No Date', iso: '', icon: CalendarOff },
  ];

  const handleCellClick = (iso: string) => {
    if (mode === 'pick') {
      setDraftDate(iso);
      const d = parseInitial(iso);
      setCursorYear(d.getFullYear());
      setCursorMonth(d.getMonth());
    } else {
      onSelectDate(iso);
    }
  };

  const handlePresetClick = (iso: string) => {
    if (mode === 'pick') {
      if (!iso) {
        commitPick('', '');
        return;
      }
      setDraftDate(iso);
      const d = parseInitial(iso);
      setCursorYear(d.getFullYear());
      setCursorMonth(d.getMonth());
    } else {
      onSelectDate(iso);
    }
  };

  const containerClass =
    mode === 'browse' && !onClose
      ? 'flex h-full w-full flex-col bg-[#030712]'
      : fullScreen
        ? 'animate-modal-pop fixed inset-0 z-[180] flex flex-col bg-[#030712]/98 backdrop-blur-xl'
        : 'animate-slide-right fixed bottom-0 right-0 top-11 z-[160] flex w-full max-w-[540px] flex-col border-l border-slate-800 bg-[#050811] shadow-2xl shadow-black/85';

  const activeDayTasks = activeDate ? tasksByDate.get(activeDate) || [] : [];
  const showChips = mode === 'browse' || fullScreen;
  const draftDueSummary = draftDate ? formatDueLabel(draftDate, draftTime) : null;

  return (
    <div className={containerClass}>
      {/* Calendar Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-[#070b14] px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
            <CalendarDays size={18} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">
              {pickerTitle || (mode === 'pick' ? 'Pick Due Date' : 'Schedule Calendar')}
            </h2>
            <p className="text-[11px] text-slate-400">
              {mode === 'pick'
                ? 'Choose a date and time (or Whole day), then save.'
                : 'Click any day to inspect or schedule tasks.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setCursorYear(now.getFullYear());
              setCursorMonth(now.getMonth());
              if (mode === 'pick') setDraftDate(todayISO);
              else onSelectDate(todayISO);
            }}
            className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            title="Previous month"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[130px] text-center text-xs font-bold text-white">{monthLabel}</span>
          <button
            type="button"
            onClick={() => stepMonth(1)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            title="Next month"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            onClick={onToggleFullScreen}
            className="ml-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            title={fullScreen ? 'Dock to right side' : 'Expand full screen'}
          >
            {fullScreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              title="Close calendar"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Quick Presets Bar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-800/70 bg-[#060913] px-5 py-2.5">
        {quickPresets.map((p) => {
          const Icon = p.icon;
          const active = activeDate === p.iso;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => handlePresetClick(p.iso)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all duration-150 active:scale-95 ${
                active
                  ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                  : 'border-slate-800 bg-[#0b0f19] text-slate-400 hover:border-slate-700 hover:text-white'
              }`}
            >
              <Icon size={12} />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>

      {/* Weekday Labels */}
      <div className="grid shrink-0 grid-cols-7 border-b border-slate-800/70 bg-[#050811] px-4 py-2 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>

      {/* Month Grid */}
      <div className="grid flex-1 grid-cols-7 grid-rows-6 gap-1.5 overflow-y-auto p-3.5">
        {cells.map((cell) => {
          const dayTasks = tasksByDate.get(cell.iso) || [];
          const isToday = cell.iso === todayISO;
          const isSelected = cell.iso === activeDate;
          const openTasks = dayTasks.filter((t) => t.status !== 'done');

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => handleCellClick(cell.iso)}
              onDoubleClick={() => {
                if (mode === 'pick') commitPick(cell.iso, draftTime);
              }}
              className={`group relative flex flex-col items-stretch overflow-hidden rounded-xl border p-2 text-left transition-all duration-150 ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-600/18 shadow-lg shadow-indigo-950/50'
                  : cell.inMonth
                    ? 'border-slate-800/80 bg-[#070b14] hover:border-slate-600 hover:bg-[#0b1220]'
                    : 'border-slate-900/60 bg-[#04070f]/60 opacity-45 hover:opacity-80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-xs font-semibold ${
                    isToday
                      ? 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/50'
                      : isSelected
                        ? 'text-indigo-200'
                        : 'text-slate-300'
                  }`}
                >
                  {cell.day}
                </span>
                {openTasks.length > 0 && (
                  <span className="rounded-md bg-slate-900/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-300">
                    {openTasks.length}
                  </span>
                )}
              </div>

              {showChips ? (
                <div className="mt-1.5 flex-1 space-y-1 overflow-hidden">
                  {dayTasks.slice(0, 3).map((t) => {
                    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                    const col = getColor(t.color || proj?.color || 'slate');
                    const timeStr = formatTimeLabel(t.dueTime);
                    return (
                      <div
                        key={t.id}
                        onClick={(e) => {
                          if (mode === 'browse' && onSelectTask) {
                            e.stopPropagation();
                            onSelectTask(t.id);
                          }
                        }}
                        className={`flex items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                          t.status === 'done' ? 'line-through opacity-50' : ''
                        }`}
                        style={{ backgroundColor: col.soft, borderColor: col.border, color: col.text }}
                      >
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: col.hex }} />
                        {timeStr && <span className="shrink-0 font-mono text-[9px] opacity-80">{timeStr}</span>}
                        <span className="truncate">{t.title}</span>
                      </div>
                    );
                  })}
                  {dayTasks.length > 3 && (
                    <span className="block px-1 font-mono text-[9px] text-slate-500">
                      +{dayTasks.length - 3} more
                    </span>
                  )}
                </div>
              ) : (
                <div className="mt-auto flex flex-wrap gap-1 pt-2">
                  {dayTasks.slice(0, 5).map((t) => {
                    const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                    const col = getColor(t.color || proj?.color || 'slate');
                    return (
                      <span
                        key={t.id}
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: col.hex, opacity: t.status === 'done' ? 0.35 : 1 }}
                      />
                    );
                  })}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Time of day & Save footer in pick mode */}
      {mode === 'pick' && (
        <div className="shrink-0 space-y-3 border-t border-slate-800 bg-[#060913] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Clock size={12} className="text-indigo-400" />
              Time
            </span>
            <button
              type="button"
              onClick={() => setDraftTime('')}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
                !draftTime
                  ? 'border-indigo-500/60 bg-indigo-500/20 text-indigo-100'
                  : 'border-slate-800 bg-[#0b0f19] text-slate-400 hover:border-slate-700 hover:text-white'
              }`}
            >
              Whole day
            </button>
            <input
              type="time"
              value={draftTime}
              onChange={(e) => {
                const next = e.target.value;
                setDraftTime(next);
                if (next && !draftDate) setDraftDate(todayISO);
              }}
              aria-label="Time of day"
              className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] outline-none transition ${
                draftTime
                  ? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-100 focus:border-indigo-400'
                  : 'border-slate-800 bg-[#0b0f19] text-slate-300 focus:border-indigo-500'
              }`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {TIME_PRESETS.map((preset) => {
              const active = draftTime === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setDraftTime(preset.value);
                    if (!draftDate) setDraftDate(todayISO);
                  }}
                  className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition active:scale-95 ${
                    active
                      ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                      : 'border-slate-800 bg-[#0b0f19] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="truncate font-mono text-[11px] text-slate-300">
              {draftDueSummary
                ? `${draftDueSummary.dateText} · ${draftDueSummary.timeText || 'Whole day'}`
                : 'No due date'}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:text-white"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={() => commitPick(draftDate, draftTime)}
                className="rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 active:scale-95"
              >
                Save Schedule
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Day Agenda Footer in browse mode */}
      {mode === 'browse' && selectedDate && (
        <div className="flex max-h-48 shrink-0 flex-col border-t border-slate-800 bg-[#060913] px-5 py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-200">
              {new Date(selectedDate + 'T12:00:00').toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
              <span className="ml-2 font-mono text-[10px] font-normal text-slate-500">
                {activeDayTasks.length} task{activeDayTasks.length === 1 ? '' : 's'}
              </span>
            </span>
            {onQuickAddOnDate && (
              <button
                type="button"
                onClick={() => onQuickAddOnDate(selectedDate)}
                className="flex items-center gap-1 rounded-lg bg-indigo-600/20 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 transition hover:bg-indigo-600/35"
              >
                <Plus size={12} /> Add on this day
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2 overflow-y-auto">
            {activeDayTasks.length === 0 ? (
              <span className="text-xs text-slate-500">No tasks scheduled for this date.</span>
            ) : (
              activeDayTasks.map((t) => {
                const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                const col = getColor(t.color || proj?.color || 'slate');
                const timeStr = formatTimeLabel(t.dueTime);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTask?.(t.id)}
                    className="flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition hover:brightness-110"
                    style={{ backgroundColor: col.soft, borderColor: col.border, color: col.text }}
                  >
                    {proj?.emoji && <span className="font-emoji">{proj.emoji}</span>}
                    {timeStr && (
                      <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px]">
                        {timeStr}
                      </span>
                    )}
                    <span className={t.status === 'done' ? 'line-through opacity-60' : ''}>{t.title}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
