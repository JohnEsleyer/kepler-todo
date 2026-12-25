import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Project, Task } from '../../types/todo';
import { getColor, isoDateOffset } from '../../theme/colors';

interface MiniCalendarPopoverProps {
  isOpen: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  selectedDate: string; // YYYY-MM-DD
  projects: Project[];
  tasks: Task[];
  onSelectDate: (iso: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const POPOVER_WIDTH = 296;
const POPOVER_HEIGHT_EST = 356;
const VIEWPORT_PADDING = 10;
const GAP = 8;

function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseISO(iso: string): Date {
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return new Date(`${iso}T12:00:00`);
  }
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  return now;
}

export const MiniCalendarPopover: React.FC<MiniCalendarPopoverProps> = ({
  isOpen,
  anchorRef,
  selectedDate,
  projects,
  tasks,
  onSelectDate,
  onClose,
}) => {
  const popRef = useRef<HTMLDivElement>(null);
  const todayISO = isoDateOffset(0);
  const tomorrowISO = isoDateOffset(1);
  const in3DaysISO = isoDateOffset(3);
  const nextWeekISO = isoDateOffset(7);

  const [cursorYear, setCursorYear] = useState(() => parseISO(selectedDate).getFullYear());
  const [cursorMonth, setCursorMonth] = useState(() => parseISO(selectedDate).getMonth());
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.dueDate || t.status === 'done') continue;
      const arr = map.get(t.dueDate);
      if (arr) arr.push(t);
      else map.set(t.dueDate, [t]);
    }
    return map;
  }, [tasks]);

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(POPOVER_WIDTH, window.innerWidth - VIEWPORT_PADDING * 2);
    let left = rect.left;
    if (left + width > window.innerWidth - VIEWPORT_PADDING) {
      left = window.innerWidth - VIEWPORT_PADDING - width;
    }
    left = Math.max(VIEWPORT_PADDING, left);

    const spaceBelow = window.innerHeight - rect.bottom - GAP - VIEWPORT_PADDING;
    const top =
      spaceBelow < POPOVER_HEIGHT_EST && rect.top > spaceBelow
        ? Math.max(VIEWPORT_PADDING, rect.top - GAP - POPOVER_HEIGHT_EST)
        : rect.bottom + GAP;
    setPos({ left, top });
  }, [anchorRef]);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPos(null);
      return;
    }
    const d = parseISO(selectedDate);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
    reposition();
  }, [isOpen, selectedDate, reposition]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (popRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const onViewportChange = () => reposition();

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [isOpen, anchorRef, onClose, reposition]);

  const cells = useMemo(() => {
    const firstDay = new Date(cursorYear, cursorMonth, 1).getDay();
    const daysInMonth = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    const prevMonthDays = new Date(cursorYear, cursorMonth, 0).getDate();
    const list: Array<{ iso: string; day: number; inMonth: boolean }> = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      const d = new Date(cursorYear, cursorMonth - 1, prevMonthDays - i);
      list.push({ iso: toLocalISO(d), day: d.getDate(), inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(cursorYear, cursorMonth, day);
      list.push({ iso: toLocalISO(d), day, inMonth: true });
    }
    while (list.length < 42) {
      const next = list.length - (firstDay + daysInMonth) + 1;
      const d = new Date(cursorYear, cursorMonth + 1, next);
      list.push({ iso: toLocalISO(d), day: d.getDate(), inMonth: false });
    }
    return list;
  }, [cursorYear, cursorMonth]);

  if (!isOpen || !pos) return null;

  const monthLabel = new Date(cursorYear, cursorMonth, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const stepMonth = (delta: number) => {
    const next = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(next.getFullYear());
    setCursorMonth(next.getMonth());
  };

  const presets = [
    { label: 'Today', iso: todayISO },
    { label: 'Tomorrow', iso: tomorrowISO },
    { label: 'In 3 Days', iso: in3DaysISO },
    { label: 'Next Week', iso: nextWeekISO },
  ];

  const handleChoose = (iso: string) => {
    onSelectDate(iso);
    onClose();
  };

  return createPortal(
    <div
      ref={popRef}
      role="dialog"
      aria-label="Pick calendar date"
      style={{
        position: 'fixed',
        left: pos.left,
        top: pos.top,
        width: Math.min(POPOVER_WIDTH, window.innerWidth - VIEWPORT_PADDING * 2),
      }}
      className="animate-dropdown-in z-[420] rounded-2xl border border-slate-700 bg-[#0b0f19]/98 p-3 shadow-2xl shadow-black/85 backdrop-blur-xl"
    >
      {/* Month stepper */}
      <div className="mb-2.5 flex items-center justify-between px-0.5">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
          title="Previous month"
        >
          <ChevronLeft size={14} />
        </button>
        <span className="text-[12.5px] font-bold text-white">{monthLabel}</span>
        <button
          type="button"
          onClick={() => stepMonth(1)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
          title="Next month"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {/* Weekday headers */}
      <div className="mb-1 grid grid-cols-7 text-center text-[9.5px] font-bold uppercase tracking-wider text-slate-500">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((cell) => {
          const isToday = cell.iso === todayISO;
          const isSelected = cell.iso === selectedDate;
          const openTasks = tasksByDate.get(cell.iso) || [];
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => handleChoose(cell.iso)}
              className={`flex h-9 flex-col items-center justify-center gap-0.5 rounded-[10px] border text-[11.5px] font-semibold transition-all duration-100 ${
                isSelected
                  ? 'border-indigo-400 bg-indigo-600 text-white shadow-md shadow-indigo-950/60'
                  : isToday
                    ? 'border-indigo-500/45 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                    : cell.inMonth
                      ? 'border-transparent text-slate-300 hover:bg-slate-800 hover:text-white'
                      : 'border-transparent font-medium text-slate-600 hover:bg-slate-800/70 hover:text-slate-300'
              }`}
            >
              <span className="font-mono leading-none">{cell.day}</span>
              <span className="flex h-1 items-center gap-0.5">
                {openTasks.slice(0, 3).map((t) => {
                  const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                  const col = getColor(t.color || proj?.color || 'slate');
                  return (
                    <span
                      key={t.id}
                      className="h-1 w-1 rounded-full"
                      style={{ backgroundColor: isSelected ? 'rgba(255,255,255,0.88)' : col.hex }}
                    />
                  );
                })}
              </span>
            </button>
          );
        })}
      </div>

      {/* Quick jump presets */}
      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-800 pt-2.5">
        {presets.map((p) => {
          const active = selectedDate === p.iso;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => handleChoose(p.iso)}
              className={`rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition ${
                active
                  ? 'border-indigo-500/55 bg-indigo-500/20 text-indigo-100'
                  : 'border-slate-800 bg-[#070b14] text-slate-400 hover:border-slate-600 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
    </div>,
    document.body
  );
};
