import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderKanban,
  Inbox,
  Maximize2,
  Minimize2,
  Plus,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { Project, Task, TaskStatus } from '../types/todo';
import { formatTimeLabel, getColor, getTagColor, isoDateOffset } from '../theme/colors';
import { parseQuickAddInput } from '../utils/quickAdd';
import { TaskCheckbox } from './ui/TaskCheckbox';
import { MiniCalendarPopover } from './ui/MiniCalendarPopover';
import { TaskListView } from './TaskListView';

type CalendarRange = 1 | 3 | 7;
type TaskScope = 'day' | 'with-overdue' | 'all';
type CalendarGroupBy = 'time' | 'status' | 'priority';

interface CalendarViewProps {
  selectedDate: string;
  projects: Project[];
  tasks: Task[];
  search?: string;
  selectedTaskId: string | null;
  collapsedGroups: Record<string, boolean>;
  fullScreen?: boolean;
  isOverlay?: boolean;
  onToggleFullScreen?: () => void;
  onClose?: () => void;
  onSelectDate: (iso: string) => void;
  onSelectTask: (taskId: string) => void;
  onToggleDone: (task: Task) => void;
  onToggleStar: (task: Task) => void;
  onToggleGroup: (key: string) => void;
  onPickDate: (task: Task) => void;
  onDeleteCompleted?: (tasks: Task[]) => void;
  onCreateTask: (opts: {
    title: string;
    projectId: string | null;
    dueDate?: string;
    dueTime?: string;
    status?: TaskStatus;
    starred?: boolean;
    tags?: string[];
    select?: boolean;
  }) => Promise<Task | null>;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface PositionedEvent {
  task: Task;
  startMin: number;
  endMin: number;
  col: number;
  totalCols: number;
}

const HOUR_HEIGHT = 54;
const DEFAULT_DURATION_MIN = 60;
const HOURS = Array.from({ length: 24 }, (_, i) => i);

function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDate(iso: string): Date {
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return new Date(`${iso}T12:00:00`);
  }
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d;
}

function shiftISO(baseISO: string, days: number): string {
  const d = parseDate(baseISO);
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatHourLabel(h: number): string {
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

function layoutDayEvents(dayTasks: Task[]): PositionedEvent[] {
  const items: PositionedEvent[] = dayTasks
    .filter((t) => /^\d{2}:\d{2}$/.test(t.dueTime))
    .map((t) => {
      const startMin = timeToMinutes(t.dueTime);
      return {
        task: t,
        startMin,
        endMin: Math.min(24 * 60, startMin + DEFAULT_DURATION_MIN),
        col: 0,
        totalCols: 1,
      };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const clusters: PositionedEvent[][] = [];
  let current: PositionedEvent[] = [];
  let clusterEnd = -1;

  for (const item of items) {
    if (current.length === 0 || item.startMin < clusterEnd) {
      current.push(item);
      clusterEnd = Math.max(clusterEnd, item.endMin);
    } else {
      clusters.push(current);
      current = [item];
      clusterEnd = item.endMin;
    }
  }
  if (current.length > 0) clusters.push(current);

  for (const cluster of clusters) {
    const colEnds: number[] = [];
    for (const item of cluster) {
      let placed = -1;
      for (let c = 0; c < colEnds.length; c++) {
        if (colEnds[c] <= item.startMin) {
          placed = c;
          break;
        }
      }
      if (placed === -1) {
        placed = colEnds.length;
        colEnds.push(item.endMin);
      } else {
        colEnds[placed] = item.endMin;
      }
      item.col = placed;
    }
    const total = colEnds.length;
    for (const item of cluster) item.totalCols = total;
  }

  return items;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  selectedDate,
  projects,
  tasks,
  search = '',
  selectedTaskId,
  collapsedGroups,
  fullScreen = false,
  isOverlay = false,
  onToggleFullScreen,
  onClose,
  onSelectDate,
  onSelectTask,
  onToggleDone,
  onToggleStar,
  onToggleGroup,
  onPickDate,
  onDeleteCompleted,
  onCreateTask,
  onNotify,
}) => {
  const [range, setRange] = useState<CalendarRange>(1);
  const [scope, setScope] = useState<TaskScope>('day');
  const [groupBy, setGroupBy] = useState<CalendarGroupBy>('time');
  const [splitPct, setSplitPct] = useState<number>(54);
  const [expanded, setExpanded] = useState(false);
  const [allDayOpen, setAllDayOpen] = useState(true);
  const [miniOpen, setMiniOpen] = useState(false);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const [nowMinutes, setNowMinutes] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  // Quick-add state anchored to the bottom section
  const [quickAddText, setQuickAddText] = useState('');
  const [quickAddTime, setQuickAddTime] = useState('');
  const [showQuickTime, setShowQuickTime] = useState(false);
  const quickAddRef = useRef<HTMLInputElement>(null);
  const dateTriggerRef = useRef<HTMLButtonElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const gcalScrollRef = useRef<HTMLDivElement>(null);
  const lowerScrollRef = useRef<HTMLDivElement>(null);
  const pendingUpperScroll = useRef<number | null>(null);
  const pendingLowerScroll = useRef<number | null>(null);

  const todayISO = isoDateOffset(0);
  const tomorrowISO = isoDateOffset(1);
  const yesterdayISO = isoDateOffset(-1);

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const quickAddParsed = useMemo(
    () => parseQuickAddInput(quickAddText, projects),
    [quickAddText, projects]
  );
  const showQuickAddPreview =
    !!quickAddParsed.matchedProject ||
    quickAddParsed.explicitInbox ||
    quickAddParsed.tags.length > 0 ||
    !!quickAddParsed.unknownProject;

  // Keep the current-time line accurate every minute.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date();
      setNowMinutes(now.getHours() * 60 + now.getMinutes());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Timezone badge (e.g. GMT+2)
  const tzLabel = useMemo(() => {
    const offMin = -new Date().getTimezoneOffset();
    const sign = offMin >= 0 ? '+' : '-';
    const hh = Math.floor(Math.abs(offMin) / 60);
    return `GMT${sign}${hh}`;
  }, []);

  // Optional search filtering across both upper event cards and bottom list
  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter((t) => {
      if (
        t.title.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      ) {
        return true;
      }
      const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
      return !!proj && proj.name.toLowerCase().includes(q);
    });
  }, [tasks, search, projectMap]);

  const visibleDates = useMemo(() => {
    if (range === 1) return [selectedDate];
    if (range === 3) return [0, 1, 2].map((i) => shiftISO(selectedDate, i));
    const dt = parseDate(selectedDate);
    const sunday = shiftISO(selectedDate, -dt.getDay());
    return [0, 1, 2, 3, 4, 5, 6].map((i) => shiftISO(sunday, i));
  }, [range, selectedDate]);

  // Restore scroll positions after toggling task completion so neither pane jumps.
  useLayoutEffect(() => {
    if (pendingUpperScroll.current !== null && gcalScrollRef.current) {
      gcalScrollRef.current.scrollTop = pendingUpperScroll.current;
      pendingUpperScroll.current = null;
    }
    if (pendingLowerScroll.current !== null && lowerScrollRef.current) {
      lowerScrollRef.current.scrollTop = pendingLowerScroll.current;
      pendingLowerScroll.current = null;
    }
  }, [tasks]);

  // Auto-scroll timeline to first timed event (or current hour) only on date/range change.
  const tasksRef = useRef(filteredTasks);
  tasksRef.current = filteredTasks;
  useEffect(() => {
    const el = gcalScrollRef.current;
    if (!el) return;
    const timed = tasksRef.current.filter(
      (t) => visibleDates.includes(t.dueDate) && /^\d{2}:\d{2}$/.test(t.dueTime)
    );
    let targetHour = 8;
    if (timed.length > 0) {
      const earliest = Math.min(...timed.map((t) => timeToMinutes(t.dueTime)));
      targetHour = Math.max(0, Math.floor(earliest / 60) - 1);
    } else if (visibleDates.includes(todayISO)) {
      targetHour = Math.max(0, new Date().getHours() - 1);
    }
    el.scrollTop = targetHour * HOUR_HEIGHT;
  }, [visibleDates, todayISO]);

  const handleToggleDoneSafe = useCallback(
    (task: Task) => {
      pendingUpperScroll.current = gcalScrollRef.current?.scrollTop ?? null;
      pendingLowerScroll.current = lowerScrollRef.current?.scrollTop ?? null;
      onToggleDone(task);
    },
    [onToggleDone]
  );

  const handleSelectTaskFromCalendar = useCallback(
    (taskId: string) => {
      onSelectTask(taskId);
      const row = lowerScrollRef.current?.querySelector(`[data-task-row="${taskId}"]`);
      if (row instanceof HTMLElement) {
        row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    },
    [onSelectTask]
  );

  // Header label for active date / range
  const dateLabel = useMemo(() => {
    const sel = parseDate(selectedDate);
    if (range === 1) {
      return sel.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      });
    }
    const first = parseDate(visibleDates[0]);
    const last = parseDate(visibleDates[visibleDates.length - 1]);
    if (first.getMonth() === last.getMonth()) {
      return `${first.toLocaleDateString(undefined, { month: 'long' })} ${first.getDate()}–${last.getDate()}, ${last.getFullYear()}`;
    }
    return `${first.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }, [range, selectedDate, visibleDates]);

  const relativeTag = useMemo(() => {
    if (selectedDate === todayISO) {
      return {
        label: 'Today',
        cls: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
      };
    }
    if (selectedDate === tomorrowISO) {
      return {
        label: 'Tomorrow',
        cls: 'border-teal-500/40 bg-teal-500/15 text-teal-200',
      };
    }
    if (selectedDate === yesterdayISO) {
      return {
        label: 'Yesterday',
        cls: 'border-rose-500/35 bg-rose-500/15 text-rose-200',
      };
    }
    return null;
  }, [selectedDate, todayISO, tomorrowISO, yesterdayISO]);

  // Tasks for the bottom section
  const lowerTasks = useMemo(() => {
    if (scope === 'day') {
      return filteredTasks.filter((t) => t.dueDate === selectedDate);
    }
    if (scope === 'with-overdue') {
      return filteredTasks.filter(
        (t) =>
          !!t.dueDate &&
          (t.dueDate === selectedDate || (t.dueDate < todayISO && t.status !== 'done'))
      );
    }
    return filteredTasks.filter((t) => !!t.dueDate);
  }, [filteredTasks, scope, selectedDate, todayISO]);

  const lowerTitle = useMemo(() => {
    if (scope === 'all') return 'All Scheduled Tasks';
    const d = parseDate(selectedDate);
    if (scope === 'with-overdue') {
      return `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} + Overdue`;
    }
    return `Tasks for ${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
  }, [scope, selectedDate]);

  const qaDateLabel = useMemo(() => {
    if (selectedDate === todayISO) return 'Today';
    if (selectedDate === tomorrowISO) return 'Tomorrow';
    return parseDate(selectedDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }, [selectedDate, todayISO, tomorrowISO]);

  // Draggable splitter handlers
  const handleSplitterPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (expanded) return;
    setDraggingSplit(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handleSplitterPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSplit || !workspaceRef.current) return;
    const rect = workspaceRef.current.getBoundingClientRect();
    const pct = ((e.clientY - rect.top) / rect.height) * 100;
    setSplitPct(Math.max(26, Math.min(78, pct)));
  };
  const handleSplitterEnd = () => setDraggingSplit(false);

  // Quick-add submit
  const submitQuickAdd = async () => {
    const parsed = parseQuickAddInput(quickAddText, projects);
    if (!parsed.title) return;

    const projectId = parsed.matchedProject ? parsed.matchedProject.id : null;
    const cleanTime = showQuickTime || quickAddTime ? quickAddTime : '';

    setQuickAddText('');
    setQuickAddTime('');
    setShowQuickTime(false);

    const created = await onCreateTask({
      title: parsed.title,
      projectId,
      dueDate: selectedDate,
      dueTime: cleanTime,
      tags: parsed.tags.length > 0 ? parsed.tags : undefined,
    });
    if (!created) return;

    if (parsed.unknownProject) {
      onNotify(`No project matched "$${parsed.unknownProject}" — kept in title`, 'error');
    } else if (cleanTime) {
      onNotify(`Scheduled "${created.title}" at ${formatTimeLabel(cleanTime)}`);
      gcalScrollRef.current?.scrollTo({
        top: Math.max(0, (timeToMinutes(cleanTime) / 60 - 1) * HOUR_HEIGHT),
        behavior: 'smooth',
      });
    } else if (parsed.hasTokens) {
      const parts: string[] = [];
      if (parsed.matchedProject) parts.push(`Assigned to "${parsed.matchedProject.name}"`);
      else if (parsed.explicitInbox) parts.push('Assigned to Inbox');
      if (parsed.tags.length > 0) parts.push(parsed.tags.map((t) => `#${t}`).join(' '));
      onNotify(parts.join(' · '));
    }
  };

  const handleEmptySlotClick = (iso: string, hhmm: string) => {
    if (iso !== selectedDate) onSelectDate(iso);
    setQuickAddTime(hhmm);
    setShowQuickTime(true);
    if (expanded) setExpanded(false);
    window.requestAnimationFrame(() => quickAddRef.current?.focus());
    onNotify(`Quick-add time set to ${formatTimeLabel(hhmm)}`);
  };

  const colTemplate = `repeat(${visibleDates.length}, minmax(0, 1fr))`;

  const wrapperClass = isOverlay
    ? fullScreen
      ? 'animate-modal-pop fixed inset-0 z-[180] flex flex-col bg-[#030712]/98 backdrop-blur-xl'
      : 'animate-slide-right fixed bottom-0 right-0 top-11 z-[160] flex w-full max-w-[680px] flex-col border-l border-slate-800 bg-[#030712] shadow-2xl shadow-black/85'
    : 'flex h-full w-full flex-col overflow-hidden bg-[#030712]';

  const effectiveRange: CalendarRange = isOverlay && !fullScreen && range === 7 ? 3 : range;

  return (
    <div ref={workspaceRef} className={wrapperClass}>
      {/* ==================== UPPER SECTION: GOOGLE CALENDAR EVENTS CARD ==================== */}
      <section
        style={expanded ? undefined : { height: `${splitPct}%` }}
        className={`flex min-h-[210px] min-w-0 shrink-0 flex-col px-3 pt-3 sm:px-5 ${
          expanded ? 'h-full flex-1 pb-3' : 'max-h-[82%]'
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-[#070b14] shadow-2xl shadow-black/60">
          {/* Toolbar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#060913] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectDate(todayISO)}
                className={`h-[30px] rounded-lg border px-3 text-[11.5px] font-semibold transition active:scale-95 ${
                  selectedDate === todayISO
                    ? 'border-indigo-500/45 bg-indigo-500/15 text-indigo-200'
                    : 'border-slate-700 bg-slate-900/85 text-slate-200 hover:bg-slate-800 hover:text-white'
                }`}
              >
                Today
              </button>

              <div className="flex items-center gap-0.5 rounded-lg border border-slate-800 bg-[#0b0f19] p-0.5">
                <button
                  type="button"
                  onClick={() => onSelectDate(shiftISO(selectedDate, -effectiveRange))}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-white active:scale-95"
                  title="Previous"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDate(shiftISO(selectedDate, effectiveRange))}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-white active:scale-95"
                  title="Next"
                >
                  <ChevronRight size={15} />
                </button>
              </div>

              {/* Date Picker Trigger -> opens custom hovering MiniCalendarPopover */}
              <button
                ref={dateTriggerRef}
                type="button"
                onClick={() => setMiniOpen((v) => !v)}
                className={`flex h-[30px] min-w-0 items-center gap-1.5 rounded-[9px] border px-2.5 text-[13px] font-bold tracking-tight text-white transition sm:text-[14px] ${
                  miniOpen
                    ? 'border-indigo-500/55 bg-indigo-500/15'
                    : 'border-transparent hover:border-slate-700/80 hover:bg-slate-800/65'
                }`}
                title="Pick a date"
              >
                <CalendarDays size={14} className="shrink-0 text-teal-400" />
                <span className="truncate">{dateLabel}</span>
                {relativeTag && (
                  <span
                    className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider sm:inline-block ${relativeTag.cls}`}
                  >
                    {relativeTag.label}
                  </span>
                )}
                <ChevronDown
                  size={14}
                  className={`shrink-0 text-slate-500 transition-transform duration-200 ${
                    miniOpen ? 'rotate-180 text-indigo-300' : ''
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Range switcher: Day | 3-Day | Week */}
              <div className="flex items-center gap-0.5 rounded-[9px] border border-slate-800 bg-[#020617] p-0.5">
                {([
                  { val: 1, label: 'Day' },
                  { val: 3, label: '3-Day' },
                  { val: 7, label: 'Week' },
                ] as const).map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => {
                      if (opt.val === 7 && isOverlay && !fullScreen && onToggleFullScreen) {
                        onToggleFullScreen();
                      }
                      setRange(opt.val);
                    }}
                    className={`h-6 rounded-md px-2.5 text-[11px] font-semibold transition ${
                      effectiveRange === opt.val
                        ? 'bg-indigo-600/25 text-indigo-100 ring-1 ring-inset ring-indigo-500/45'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Expand upper calendar or fullscreen overlay toggle */}
              {isOverlay && onToggleFullScreen ? (
                <button
                  type="button"
                  onClick={onToggleFullScreen}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f19] text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  title={fullScreen ? 'Dock to right side' : 'Expand full screen'}
                >
                  {fullScreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f19] text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  title={expanded ? 'Show task list' : 'Expand calendar'}
                >
                  {expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>
              )}

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  title="Close calendar"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* Sticky Column Headers + All-day Band */}
          <div className="shrink-0 border-b border-slate-800 bg-[#060a14]">
            <div className="grid grid-cols-[58px_1fr]">
              <div className="flex items-end justify-end border-r border-slate-800/70 pb-1.5 pr-2 font-mono text-[9px] uppercase tracking-wider text-slate-600">
                {tzLabel}
              </div>
              <div className="grid" style={{ gridTemplateColumns: colTemplate }}>
                {visibleDates.map((iso) => {
                  const dt = parseDate(iso);
                  const isToday = iso === todayISO;
                  const isSel = iso === selectedDate;
                  const openCount = filteredTasks.filter(
                    (t) => t.dueDate === iso && t.status !== 'done'
                  ).length;
                  const wk = dt.toLocaleDateString(undefined, {
                    weekday: visibleDates.length === 7 ? 'short' : 'long',
                  });
                  const mo = dt.toLocaleDateString(undefined, { month: 'short' });

                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => onSelectDate(iso)}
                      className={`flex items-center gap-2 border-r border-slate-800/70 px-3 py-2 text-left transition last:border-r-0 ${
                        isSel ? 'bg-indigo-500/[0.08]' : 'hover:bg-slate-800/35'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[13px] font-bold ${
                          isToday
                            ? 'bg-indigo-500 text-white shadow-sm ring-[3px] ring-indigo-500/20'
                            : isSel
                              ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-inset ring-indigo-500/50'
                              : 'text-slate-200'
                        }`}
                      >
                        {dt.getDate()}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`truncate text-[10px] font-bold uppercase tracking-wider ${
                            isToday ? 'text-indigo-300' : 'text-slate-500'
                          }`}
                        >
                          {wk}
                        </div>
                        <div className="truncate text-[10.5px] text-slate-400">
                          {visibleDates.length === 7 ? `${openCount} open` : `${mo} · ${openCount} open`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* All-day events band (collapsible) */}
            <div className="border-t border-slate-800/60">
              <div className="grid grid-cols-[58px_1fr]">
                <button
                  type="button"
                  onClick={() => setAllDayOpen((v) => !v)}
                  aria-expanded={allDayOpen}
                  title={allDayOpen ? 'Collapse all-day events' : 'Expand all-day events'}
                  className={`flex items-center justify-end gap-1 border-r border-slate-800/70 px-1.5 py-1 text-[9.5px] font-semibold transition hover:text-slate-200 ${
                    allDayOpen ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  <ChevronDown
                    size={10}
                    className={`shrink-0 transition-transform duration-150 ${
                      allDayOpen ? '' : '-rotate-90'
                    }`}
                  />
                  <span>All day</span>
                </button>

                {allDayOpen ? (
                  <div className="grid" style={{ gridTemplateColumns: colTemplate }}>
                    {visibleDates.map((iso) => {
                      const allDay = filteredTasks.filter((t) => t.dueDate === iso && !t.dueTime);
                      return (
                        <div
                          key={iso}
                          className="flex min-w-0 flex-wrap items-center gap-1.5 border-r border-slate-800/70 px-2 py-1.5 last:border-r-0"
                        >
                          {allDay.length === 0 ? (
                            <span className="px-1 text-[10.5px] text-slate-600">
                              {visibleDates.length === 1 ? 'No all-day events' : '—'}
                            </span>
                          ) : (
                            allDay.map((t) => {
                              const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                              const col = getColor(t.color || proj?.color || 'slate');
                              const isDone = t.status === 'done';
                              const isSel = selectedTaskId === t.id;
                              const accent = isDone ? '#34d399' : col.hex;
                              return (
                                <div
                                  key={t.id}
                                  onClick={() => handleSelectTaskFromCalendar(t.id)}
                                  className={`relative flex max-w-full cursor-pointer items-center gap-1.5 overflow-hidden rounded-lg border py-1 pl-2.5 pr-2.5 text-[11px] font-semibold transition duration-150 hover:-translate-y-px hover:brightness-110 ${
                                    isDone ? 'line-through opacity-50' : ''
                                  }`}
                                  style={{
                                    backgroundColor: col.soft,
                                    borderColor: isSel ? accent : col.border,
                                    color: col.text,
                                    boxShadow: isSel ? `0 0 0 1px ${accent}` : undefined,
                                  }}
                                >
                                  <span
                                    className="absolute bottom-0 left-0 top-0 w-[3px]"
                                    style={{ backgroundColor: accent }}
                                  />
                                  <TaskCheckbox
                                    size="sm"
                                    checked={isDone}
                                    color={accent}
                                    onChange={() => handleToggleDoneSafe(t)}
                                  />
                                  {t.emoji && <span className="font-emoji shrink-0">{t.emoji}</span>}
                                  <span className="truncate">{t.title}</span>
                                </div>
                              );
                            })
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (() => {
                  const visibleAllDayCount = filteredTasks.filter(
                    (t) => visibleDates.includes(t.dueDate) && !t.dueTime
                  ).length;
                  return (
                    <button
                      type="button"
                      onClick={() => setAllDayOpen(true)}
                      className="flex min-w-0 items-center justify-between gap-2 px-2.5 py-1 text-left text-[10.5px] text-slate-500 transition hover:bg-slate-800/35 hover:text-slate-200"
                      title="Expand all-day events"
                    >
                      <span className="truncate">
                        {visibleAllDayCount === 0
                          ? 'No all-day events'
                          : `${visibleAllDayCount} all-day event${visibleAllDayCount === 1 ? '' : 's'}`}
                      </span>
                      <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-indigo-400">
                        Show
                      </span>
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>

          {/* Scrollable Hourly Timeline */}
          <div ref={gcalScrollRef} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-[#040812]">
            <div
              className="relative grid grid-cols-[58px_1fr]"
              style={{ height: `${24 * HOUR_HEIGHT}px` }}
            >
              {/* Time Gutter */}
              <div className="relative select-none border-r border-slate-800/70 bg-[#050811]/75 font-mono">
                {HOURS.map((h) => (
                  <div
                    key={h}
                    style={{ top: `${h * HOUR_HEIGHT}px` }}
                    className={`absolute right-2 whitespace-nowrap text-[9.5px] text-slate-500 ${
                      h === 0 ? 'translate-y-0.5' : '-translate-y-1/2'
                    }`}
                  >
                    {formatHourLabel(h)}
                  </div>
                ))}
              </div>

              {/* Day Columns */}
              <div className="relative grid h-full" style={{ gridTemplateColumns: colTemplate }}>
                {visibleDates.map((iso) => {
                  const isToday = iso === todayISO;
                  const isSel = iso === selectedDate;
                  const timedTasks = filteredTasks.filter((t) => t.dueDate === iso && t.dueTime);
                  const packed = layoutDayEvents(timedTasks);

                  return (
                    <div
                      key={iso}
                      className={`relative h-full border-r border-slate-800/70 last:border-r-0 ${
                        isSel ? 'bg-gradient-to-b from-indigo-500/[0.03] to-transparent' : ''
                      }`}
                    >
                      {/* Hour Slots */}
                      {HOURS.map((h) => {
                        const hhmm = `${String(h).padStart(2, '0')}:00`;
                        return (
                          <div
                            key={h}
                            onClick={() => handleEmptySlotClick(iso, hhmm)}
                            style={{ top: `${h * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
                            className="group absolute inset-x-0 cursor-pointer border-b border-slate-800/60 transition-colors hover:bg-indigo-500/[0.055]"
                          >
                            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-800/35" />
                            {visibleDates.length <= 3 && (
                              <span className="pointer-events-none absolute left-2.5 top-1 hidden text-[10px] font-semibold text-indigo-400 group-hover:inline-flex">
                                + Schedule {formatTimeLabel(hhmm)}
                              </span>
                            )}
                          </div>
                        );
                      })}

                      {/* Live Current Time Line */}
                      {isToday && (
                        <div
                          style={{ top: `${(nowMinutes / 60) * HOUR_HEIGHT}px` }}
                          className="pointer-events-none absolute inset-x-0 z-10 h-[2px] bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.65)]"
                        >
                          <span className="absolute -left-[5px] -top-[4px] h-2.5 w-2.5 rounded-full bg-rose-500 ring-[3px] ring-rose-500/25" />
                        </div>
                      )}

                      {/* Event Cards */}
                      {packed.map(({ task: t, startMin, endMin, col: ci, totalCols }) => {
                        const proj = t.projectId ? projectMap.get(t.projectId) : undefined;
                        const c = getColor(t.color || proj?.color || 'slate');
                        const isDone = t.status === 'done';
                        const isFocused = selectedTaskId === t.id;
                        const accent = isDone ? '#34d399' : c.hex;
                        const topPx = (startMin / 60) * HOUR_HEIGHT;
                        const heightPx = Math.max(42, ((endMin - startMin) / 60) * HOUR_HEIGHT - 2);
                        const widthPct = 100 / totalCols;
                        const leftPct = ci * widthPct;
                        const gap = totalCols > 1 ? 4 : 8;

                        return (
                          <div
                            key={t.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectTaskFromCalendar(t.id);
                            }}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                              left: `calc(${leftPct}% + 4px)`,
                              width: `calc(${widthPct}% - ${gap}px)`,
                              backgroundColor: c.soft,
                              borderColor: isFocused ? accent : c.border,
                              boxShadow: isFocused ? `0 0 0 1px ${accent}, 0 12px 26px -10px rgba(0,0,0,0.85)` : undefined,
                            }}
                            className={`absolute flex cursor-pointer flex-col justify-start gap-0.5 overflow-hidden rounded-[10px] border py-1.5 pl-3 pr-2.5 backdrop-blur-md transition duration-150 hover:z-20 hover:-translate-y-px hover:brightness-110 hover:shadow-xl hover:shadow-black/70 ${
                              isFocused ? 'z-20' : 'z-[5]'
                            } ${isDone ? 'opacity-50' : ''}`}
                          >
                            <span
                              className="absolute bottom-0 left-0 top-0 w-[3.5px]"
                              style={{ backgroundColor: accent }}
                            />
                            <div className="flex min-w-0 items-center gap-1.5">
                              <TaskCheckbox
                                size="sm"
                                checked={isDone}
                                color={accent}
                                onChange={() => handleToggleDoneSafe(t)}
                              />
                              {t.emoji && <span className="font-emoji shrink-0 text-[12px]">{t.emoji}</span>}
                              <span
                                className={`min-w-0 flex-1 truncate text-[12px] font-bold ${
                                  isDone ? 'text-slate-400 line-through' : 'text-white'
                                }`}
                              >
                                {t.title}
                              </span>
                              {t.starred && (
                                <Star size={11} className="shrink-0 text-amber-400" fill="currentColor" />
                              )}
                            </div>
                            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden pl-[22px] text-[10px] text-slate-200/80">
                              <span className="shrink-0 font-mono font-bold" style={{ color: c.text }}>
                                {formatTimeLabel(t.dueTime)}
                              </span>
                              {visibleDates.length < 7 && proj && (
                                <span className="inline-flex min-w-0 items-center gap-1 truncate opacity-90">
                                  <span className="font-emoji">{proj.emoji}</span>
                                  <span className="truncate">{proj.name}</span>
                                </span>
                              )}
                              {visibleDates.length === 1 && t.subtasks.length > 0 && (
                                <span className="shrink-0 font-mono opacity-75">
                                  {t.subtasks.filter((s) => s.done).length}/{t.subtasks.length}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== DRAGGABLE SPLIT DIVIDER ==================== */}
      {!expanded && (
        <div
          onPointerDown={handleSplitterPointerDown}
          onPointerMove={handleSplitterPointerMove}
          onPointerUp={handleSplitterEnd}
          onPointerCancel={handleSplitterEnd}
          onDoubleClick={() => setSplitPct(54)}
          title="Drag to resize · Double-click to reset"
          className="group relative z-10 flex h-3.5 shrink-0 cursor-row-resize select-none items-center justify-center"
        >
          <div
            className={`absolute inset-x-5 h-px transition-colors ${
              draggingSplit ? 'bg-indigo-500/50' : 'bg-slate-800/75 group-hover:bg-indigo-500/45'
            }`}
          />
          <div
            className={`relative h-[5px] rounded-full transition-all duration-150 ${
              draggingSplit
                ? 'w-16 bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.55)]'
                : 'w-11 bg-slate-700 group-hover:w-16 group-hover:bg-indigo-500'
            }`}
          />
        </div>
      )}

      {/* ==================== BOTTOM SECTION: TASK LIST (MATCHES OTHER SCREENS) ==================== */}
      {!expanded && (
        <section className="relative flex min-h-[150px] min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-0.5 sm:px-6">
            <div className="flex items-center gap-2">
              <h2 className="text-[12.5px] font-bold text-slate-200">{lowerTitle}</h2>
              <span className="rounded-md border border-slate-800 bg-[#020617]/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                {lowerTasks.length} task{lowerTasks.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Scope toggle */}
              <div className="flex items-center gap-0.5 rounded-[9px] border border-slate-800 bg-[#020617] p-0.5">
                {([
                  { id: 'day', label: 'This Day' },
                  { id: 'with-overdue', label: '+ Overdue' },
                  { id: 'all', label: 'All Scheduled' },
                ] as const).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setScope(s.id)}
                    className={`h-6 rounded-md px-2 text-[10.5px] font-semibold transition ${
                      scope === s.id
                        ? 'bg-indigo-600/25 text-indigo-100 ring-1 ring-inset ring-indigo-500/45'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Group toggle */}
              <div className="hidden items-center gap-0.5 rounded-[9px] border border-slate-800 bg-[#020617] p-0.5 sm:flex">
                {([
                  { id: 'time', label: 'Time' },
                  { id: 'status', label: 'Status' },
                  { id: 'priority', label: 'Priority' },
                ] as const).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGroupBy(g.id)}
                    className={`h-6 rounded-md px-2 text-[10.5px] font-semibold transition ${
                      groupBy === g.id
                        ? 'bg-indigo-600/25 text-indigo-100 ring-1 ring-inset ring-indigo-500/45'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div ref={lowerScrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
            <div className="mx-auto w-full max-w-6xl pt-1">
              <TaskListView
                tasks={lowerTasks}
                projects={projects}
                groupBy={groupBy}
                activeView="upcoming"
                selectedTaskId={selectedTaskId}
                collapsedGroups={collapsedGroups}
                onToggleGroup={onToggleGroup}
                onSelectTask={onSelectTask}
                onToggleDone={handleToggleDoneSafe}
                onToggleStar={onToggleStar}
                onPickDate={onPickDate}
                onDeleteCompleted={onDeleteCompleted}
              />
            </div>
          </div>

          {/* Floating quick-add bar anchored to selectedDate */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 bg-gradient-to-t from-[#030712] via-[#030712]/80 to-transparent px-4 pb-3.5 pt-6 sm:px-6">
            {showQuickAddPreview && (
              <div className="pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-1.5 px-1">
                {quickAddParsed.matchedProject && (() => {
                  const p = quickAddParsed.matchedProject;
                  const col = getColor(p.color);
                  return (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold shadow-sm backdrop-blur-md"
                      style={{ backgroundColor: col.soft, borderColor: col.border, color: col.text }}
                    >
                      {p.emoji ? <span className="font-emoji">{p.emoji}</span> : <FolderKanban size={10} />}
                      <span>{p.name}</span>
                    </span>
                  );
                })()}
                {quickAddParsed.explicitInbox && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-600/70 bg-slate-800/80 px-2 py-0.5 text-[10.5px] font-semibold text-slate-200 backdrop-blur-md">
                    <Inbox size={10} />
                    <span>Inbox</span>
                  </span>
                )}
                {quickAddParsed.tags.map((tag) => {
                  const tc = getTagColor(tag);
                  return (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold backdrop-blur-md"
                      style={{
                        backgroundColor: tc.bg,
                        borderColor: tc.border,
                        color: tc.text,
                        boxShadow: `0 0 8px ${tc.glow}, inset 0 0 0 1px ${tc.glow}`,
                      }}
                    >
                      <Tag size={9} />
                      <span>{tag}</span>
                    </span>
                  );
                })}
                {quickAddParsed.unknownProject && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium text-amber-200 backdrop-blur-md">
                    <AlertCircle size={10} />
                    <span>No project matched “${quickAddParsed.unknownProject}”</span>
                  </span>
                )}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitQuickAdd();
              }}
              className="pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-slate-700/80 bg-[#0b1120]/90 py-1.5 pl-3.5 pr-2 shadow-2xl shadow-black/80 backdrop-blur-xl transition-all duration-200 focus-within:border-indigo-500/80 focus-within:bg-[#0d1426]/95"
            >
              <Plus size={15} className="shrink-0 text-indigo-400" />
              <input
                ref={quickAddRef}
                value={quickAddText}
                onChange={(e) => setQuickAddText(e.target.value)}
                placeholder={`Add a task for ${qaDateLabel}... ($Project: #tag:)`}
                className="min-w-[130px] flex-1 bg-transparent py-1 text-[12.5px] text-white outline-none placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setMiniOpen(true)}
                className="flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[10.5px] font-semibold text-amber-200 transition hover:brightness-110"
                title="Change scheduled date"
              >
                <CalendarDays size={10} />
                {qaDateLabel}
              </button>
              {(showQuickTime || quickAddTime) && (
                <div className="flex shrink-0 items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-1.5 py-0.5">
                  <input
                    type="time"
                    value={quickAddTime}
                    onChange={(e) => setQuickAddTime(e.target.value)}
                    aria-label="Due time (empty for whole day)"
                    className="bg-transparent font-mono text-[10.5px] text-indigo-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setQuickAddTime('');
                      setShowQuickTime(false);
                    }}
                    className="rounded p-0.5 text-indigo-300/80 hover:text-white"
                    title="Whole day"
                  >
                    <X size={10} />
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowQuickTime((v) => !v)}
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition hover:bg-slate-800 hover:text-white ${
                  quickAddTime || showQuickTime ? 'text-indigo-300' : 'text-slate-400'
                }`}
                title="Set time of day (empty for whole day)"
              >
                <Clock size={14} />
              </button>
              <button
                type="submit"
                disabled={!quickAddParsed.title}
                className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-indigo-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
              >
                Add
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Custom hovering mini-calendar popover */}
      <MiniCalendarPopover
        isOpen={miniOpen}
        anchorRef={dateTriggerRef}
        selectedDate={selectedDate}
        projects={projects}
        tasks={tasks}
        onSelectDate={onSelectDate}
        onClose={() => setMiniOpen(false)}
      />
    </div>
  );
};
