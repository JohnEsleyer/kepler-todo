import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Events } from '@wailsio/runtime';
import {
  AlertCircle,
  ArrowRightLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Columns3,
  FolderKanban,
  Inbox,
  LayoutList,
  Layers,
  Loader2,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Tag,
  X,
} from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { CalendarPanel } from './components/CalendarPanel';
import { CalendarView } from './components/CalendarView';
import { TaskListView } from './components/TaskListView';
import { KanbanBoardView } from './components/KanbanBoardView';
import { ProjectsGridView } from './components/ProjectsGridView';
import { TaskInspector } from './components/TaskInspector';
import { ProjectModal } from './components/modals/ProjectModal';
import { DeviceTransferModal } from './components/modals/DeviceTransferModal';
import { IncomingTransferModal } from './components/modals/IncomingTransferModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { EmojiPicker } from './components/ui/EmojiPicker';
import { Dropdown } from './components/ui/Dropdown';
import { ConfirmProvider, useConfirm } from './components/ui/ConfirmDialog';
import { LocalSyncAPI, TodoAPI } from './services/bridge';
import {
  IncomingTransferState,
  Project,
  SaveProjectInput,
  SaveTaskInput,
  Task,
  TaskStatus,
  WorkspaceSnapshot,
} from './types/todo';
import { getColor, getTagColor, isoDateOffset } from './theme/colors';
import { parseQuickAddInput } from './utils/quickAdd';

type GroupBy = 'status' | 'project' | 'priority' | 'due' | 'none';
type ViewMode = 'list' | 'board';

interface CalendarState {
  open: boolean;
  fullScreen: boolean;
  mode: 'pick' | 'browse';
  date: string;
  time: string;
  taskId: string | null;
  overlay: boolean;
}

interface EmojiPickerState {
  anchorRect: DOMRect;
  onSelect: (emoji: string) => void;
  onClear?: () => void;
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

const COMPACT_QUERY = '(max-width: 900px)';

function taskToInput(t: Task): SaveTaskInput {
  return {
    id: t.id,
    projectId: t.projectId,
    title: t.title,
    notes: t.notes,
    emoji: t.emoji,
    color: t.color,
    status: t.status,
    priority: t.priority,
    dueDate: t.dueDate,
    dueTime: t.dueTime,
    starred: t.starred,
    tags: t.tags,
  };
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea fallback (webviews may deny the async clipboard).
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

const TodoApp: React.FC = () => {
  const confirm = useConfirm();

  // ------------------------------------------------------------------ Data
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const projects = useMemo(() => snapshot?.projects ?? [], [snapshot]);
  const tasks = useMemo(() => snapshot?.tasks ?? [], [snapshot]);
  const tasksRef = useRef<Task[]>(tasks);
  tasksRef.current = tasks;

  const refresh = useCallback(async () => {
    try {
      const snap = await TodoAPI.getSnapshot();
      setSnapshot(snap);
      setLoadError(null);
    } catch (e) {
      setLoadError(`${e}`.replace(/^Error:\s*/, ''));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // ------------------------------------------------------------------ Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastSeq = useRef(0);
  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = ++toastSeq.current;
    setToasts((cur) => [...cur.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((cur) => cur.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  // ------------------------------------------------------------ UI / Layout
  const [isCompact, setIsCompact] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia(COMPACT_QUERY).matches : false
  );
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? !window.matchMedia(COMPACT_QUERY).matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia(COMPACT_QUERY);
    const onChange = () => {
      const compact = mq.matches;
      setIsCompact(compact);
      // Wide -> narrow: tuck the sidebar away. Narrow -> wide: show it docked.
      setSidebarOpen(!compact);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [activeView, setActiveView] = useState('today');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [groupBy, setGroupBy] = useState<GroupBy>('status');
  const [search, setSearch] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const [projectModal, setProjectModal] = useState<{ open: boolean; project: Project | null }>({
    open: false,
    project: null,
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [incoming, setIncoming] = useState<IncomingTransferState | null>(null);
  const [emojiPicker, setEmojiPicker] = useState<EmojiPickerState | null>(null);

  // ---------------------------------------------------------------- Calendar
  const [browseDate, setBrowseDate] = useState(() => isoDateOffset(0));
  const [calendar, setCalendar] = useState<CalendarState | null>(null);

  // -------------------------------------------------------------- Quick add
  const [quickAddText, setQuickAddText] = useState('');
  const [quickAddDue, setQuickAddDue] = useState('');
  const [quickAddTime, setQuickAddTime] = useState('');
  const [showQuickTime, setShowQuickTime] = useState(false);
  const quickAddRef = useRef<HTMLInputElement>(null);
  const quickAddParsed = useMemo(
    () => parseQuickAddInput(quickAddText, projects),
    [quickAddText, projects]
  );
  const showQuickAddPreview =
    !!quickAddParsed.matchedProject ||
    quickAddParsed.explicitInbox ||
    quickAddParsed.tags.length > 0 ||
    !!quickAddParsed.unknownProject;

  // ------------------------------------------------------- Scroll handling
  const scrollRef = useRef<HTMLElement>(null);
  const pendingScrollTop = useRef<number | null>(null);
  const pendingSaveTimers = useRef<Map<string, number>>(new Map());

  useLayoutEffect(() => {
    // Restore the previous scroll offset after a checkbox toggle commits, so
    // completing a task never makes the list jump or scroll on its own.
    if (pendingScrollTop.current !== null && scrollRef.current) {
      scrollRef.current.scrollTop = pendingScrollTop.current;
      pendingScrollTop.current = null;
    }
  }, [tasks]);

  // ------------------------------------------------------------- Event bus
  useEffect(() => {
    const offRefreshed = Events.On('data:refreshed', () => {
      refresh();
    });
    const offIncoming = Events.On('sync:incoming', (ev: any) => {
      const payload = (Array.isArray(ev?.data) ? ev.data[0] : ev?.data) as IncomingTransferState | undefined;
      if (!payload) return;
      setIncoming(payload);
      if (payload.phase === 'done') refresh();
    });
    return () => {
      if (typeof offRefreshed === 'function') offRefreshed();
      if (typeof offIncoming === 'function') offIncoming();
    };
  }, [refresh]);

  // Auto-dismiss a successful incoming transfer after a few seconds.
  useEffect(() => {
    if (!incoming || incoming.phase !== 'done') return;
    const id = incoming.id;
    const timer = window.setTimeout(() => {
      setIncoming((cur) => (cur && cur.id === id && cur.phase === 'done' ? null : cur));
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [incoming]);

  // Clear any pending debounce timers on unmount.
  useEffect(() => {
    const timers = pendingSaveTimers.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  // ------------------------------------------------------ Task persistence
  const clearPendingSave = useCallback((taskId: string) => {
    const timer = pendingSaveTimers.current.get(taskId);
    if (timer) {
      window.clearTimeout(timer);
      pendingSaveTimers.current.delete(taskId);
    }
  }, []);

  const scheduleSave = useCallback(
    (taskId: string) => {
      const existing = pendingSaveTimers.current.get(taskId);
      if (existing) window.clearTimeout(existing);
      const timer = window.setTimeout(async () => {
        pendingSaveTimers.current.delete(taskId);
        const latest = tasksRef.current.find((t) => t.id === taskId);
        if (!latest) return;
        if (!latest.title.trim()) return; // Never persist an empty title.
        try {
          const saved = await TodoAPI.saveTask(taskToInput(latest));
          // Reconcile with the server copy unless a newer edit is queued.
          if (!pendingSaveTimers.current.has(taskId)) {
            setSnapshot((cur) =>
              cur ? { ...cur, tasks: cur.tasks.map((t) => (t.id === taskId ? saved : t)) } : cur
            );
          }
        } catch (e) {
          notify(`Could not save task: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
          refresh();
        }
      }, 350);
      pendingSaveTimers.current.set(taskId, timer);
    },
    [notify, refresh]
  );

  const patchTask = useCallback(
    (taskId: string, patch: Partial<Task>) => {
      setSnapshot((cur) =>
        cur ? { ...cur, tasks: cur.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) } : cur
      );
      scheduleSave(taskId);
    },
    [scheduleSave]
  );

  const toggleDone = useCallback(
    (task: Task) => {
      // Capture the scroll offset synchronously; the layout effect restores it
      // right after React commits the optimistic update.
      pendingScrollTop.current = scrollRef.current ? scrollRef.current.scrollTop : null;
      const nextStatus: TaskStatus = task.status === 'done' ? 'todo' : 'done';
      patchTask(task.id, { status: nextStatus });
    },
    [patchTask]
  );

  const toggleStar = useCallback(
    (task: Task) => {
      patchTask(task.id, { starred: !task.starred });
    },
    [patchTask]
  );

  const moveTaskStatus = useCallback(
    (task: Task, status: TaskStatus) => {
      if (status === 'done') {
        pendingScrollTop.current = scrollRef.current ? scrollRef.current.scrollTop : null;
      }
      patchTask(task.id, { status });
    },
    [patchTask]
  );

  // --------------------------------------------------------------- Projects
  const patchProject = useCallback(
    async (project: Project, patch: Partial<Project>) => {
      const next = { ...project, ...patch };
      setSnapshot((cur) =>
        cur ? { ...cur, projects: cur.projects.map((p) => (p.id === project.id ? next : p)) } : cur
      );
      try {
        await TodoAPI.saveProject({
          id: next.id,
          name: next.name,
          description: next.description,
          emoji: next.emoji,
          color: next.color,
          isPinned: next.isPinned,
        });
      } catch (e) {
        notify(`Could not update project: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
        refresh();
      }
    },
    [notify, refresh]
  );

  const handleSaveProject = useCallback(
    async (input: SaveProjectInput) => {
      try {
        const saved = await TodoAPI.saveProject(input);
        await refresh();
        notify(input.id ? 'Project updated' : 'Project created');
        if (!input.id) setActiveView(`proj:${saved.id}`);
      } catch (e) {
        notify(`Could not save project: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
      }
    },
    [notify, refresh]
  );

  const handleDeleteProject = useCallback(
    async (project: Project) => {
      const ok = await confirm({
        title: 'Delete Project',
        message: `Delete "${project.name}"?\n\nIts tasks are kept and moved to Inbox.`,
        confirmText: 'Delete Project',
        isDanger: true,
      });
      if (!ok) return;
      try {
        await TodoAPI.deleteProject(project.id);
        setActiveView((cur) => (cur === `proj:${project.id}` ? 'inbox' : cur));
        await refresh();
        notify('Project deleted · tasks moved to Inbox');
      } catch (e) {
        notify(`Could not delete project: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
      }
    },
    [confirm, notify, refresh]
  );

  // ------------------------------------------------------------------ Tasks
  const createTask = useCallback(
    async (opts: {
      title: string;
      projectId: string | null;
      dueDate?: string;
      dueTime?: string;
      status?: TaskStatus;
      starred?: boolean;
      tags?: string[];
      select?: boolean;
    }): Promise<Task | null> => {
      const title = opts.title.trim();
      if (!title) return null;
      const dueDate = opts.dueDate ?? '';
      try {
        const created = await TodoAPI.saveTask({
          id: '',
          projectId: opts.projectId,
          title,
          notes: '',
          emoji: '',
          color: '',
          status: opts.status ?? 'todo',
          priority: 'medium',
          dueDate,
          dueTime: dueDate ? (opts.dueTime ?? '') : '',
          starred: opts.starred ?? false,
          tags: opts.tags ?? [],
        });
        setSnapshot((cur) =>
          cur ? { ...cur, tasks: [created, ...cur.tasks.filter((t) => t.id !== created.id)] } : cur
        );
        if (opts.select) setSelectedTaskId(created.id);
        return created;
      } catch (e) {
        notify(`Could not add task: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
        return null;
      }
    },
    [notify]
  );

  const handleDeleteTask = useCallback(
    async (task: Task) => {
      const ok = await confirm({
        title: 'Delete Task',
        message: `Delete "${task.title}"?\n\nThis also removes its subtasks.`,
        confirmText: 'Delete Task',
        isDanger: true,
      });
      if (!ok) return;
      clearPendingSave(task.id);
      try {
        await TodoAPI.deleteTask(task.id);
        setSnapshot((cur) => (cur ? { ...cur, tasks: cur.tasks.filter((t) => t.id !== task.id) } : cur));
        setSelectedTaskId((cur) => (cur === task.id ? null : cur));
        setCalendar((cur) => (cur && cur.taskId === task.id ? null : cur));
        notify('Task deleted');
      } catch (e) {
        notify(`Could not delete task: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
      }
    },
    [clearPendingSave, confirm, notify]
  );

  const handleDeleteCompletedTasks = useCallback(
    async (completedList: Task[]) => {
      if (completedList.length === 0) return;
      const count = completedList.length;
      const ok = await confirm({
        title: 'Delete Completed Tasks',
        message: `Delete ${count} completed task${count === 1 ? '' : 's'}?\n\nThis also removes their subtasks and cannot be undone.`,
        confirmText: `Delete All (${count})`,
        isDanger: true,
      });
      if (!ok) return;
      const ids = completedList.map((t) => t.id);
      const idSet = new Set(ids);
      ids.forEach((id) => clearPendingSave(id));
      try {
        await TodoAPI.deleteTasks(ids);
        setSnapshot((cur) => (cur ? { ...cur, tasks: cur.tasks.filter((t) => !idSet.has(t.id)) } : cur));
        setSelectedTaskId((cur) => (cur && idSet.has(cur) ? null : cur));
        setCalendar((cur) => (cur && cur.taskId && idSet.has(cur.taskId) ? null : cur));
        notify(`Deleted ${count} completed task${count === 1 ? '' : 's'}`);
      } catch (e) {
        notify(`Could not delete completed tasks: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
      }
    },
    [clearPendingSave, confirm, notify]
  );

  const handleDuplicateTask = useCallback(
    async (task: Task) => {
      try {
        const copy = await TodoAPI.duplicateTask(task.id);
        setSnapshot((cur) => (cur ? { ...cur, tasks: [copy, ...cur.tasks] } : cur));
        setSelectedTaskId(copy.id);
        notify('Task duplicated');
      } catch (e) {
        notify(`Could not duplicate task: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
      }
    },
    [notify]
  );

  const handleAddSubtask = useCallback(
    async (taskId: string, title: string) => {
      try {
        const sub = await TodoAPI.addSubtask(taskId, title);
        setSnapshot((cur) =>
          cur
            ? {
                ...cur,
                tasks: cur.tasks.map((t) =>
                  t.id === taskId ? { ...t, subtasks: [...t.subtasks, sub] } : t
                ),
              }
            : cur
        );
      } catch (e) {
        notify(`Could not add subtask: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
      }
    },
    [notify]
  );

  const handleToggleSubtask = useCallback(
    async (taskId: string, subtaskId: string, done: boolean) => {
      setSnapshot((cur) =>
        cur
          ? {
              ...cur,
              tasks: cur.tasks.map((t) =>
                t.id === taskId
                  ? { ...t, subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done } : s)) }
                  : t
              ),
            }
          : cur
      );
      try {
        await TodoAPI.toggleSubtask(subtaskId, done);
      } catch (e) {
        notify(`Could not update subtask: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
        refresh();
      }
    },
    [notify, refresh]
  );

  const handleDeleteSubtask = useCallback(
    async (taskId: string, subtaskId: string) => {
      setSnapshot((cur) =>
        cur
          ? {
              ...cur,
              tasks: cur.tasks.map((t) =>
                t.id === taskId ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) } : t
              ),
            }
          : cur
      );
      try {
        await TodoAPI.deleteSubtask(subtaskId);
      } catch (e) {
        notify(`Could not delete subtask: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
        refresh();
      }
    },
    [notify, refresh]
  );

  // ------------------------------------------------------------- Navigation
  const handleSelectView = useCallback((view: string) => {
    setActiveView(view);
    setCalendar(null);
    setQuickAddText('');
    setQuickAddDue('');
    setQuickAddTime('');
    setShowQuickTime(false);
  }, []);

  const toggleGroup = useCallback((key: string) => {
    setCollapsedGroups((cur) => ({ ...cur, [key]: !cur[key] }));
  }, []);

  // -------------------------------------------------- Calendar interactions
  const openDatePicker = useCallback((task: Task) => {
    setCalendar({
      open: true,
      fullScreen: false,
      mode: 'pick',
      date: task.dueDate || isoDateOffset(0),
      time: task.dueTime || '',
      taskId: task.id,
      overlay: true,
    });
  }, []);

  const openBrowseOverlay = useCallback(() => {
    setCalendar({
      open: true,
      fullScreen: false,
      mode: 'browse',
      date: browseDate,
      time: '',
      taskId: null,
      overlay: true,
    });
  }, [browseDate]);

  const handleCalendarSelectDate = useCallback(
    (iso: string) => {
      if (!calendar) return;
      if (calendar.mode === 'pick' && calendar.taskId) {
        patchTask(calendar.taskId, { dueDate: iso, ...(iso ? {} : { dueTime: '' }) });
        setCalendar(null);
        notify(iso ? 'Due date updated' : 'Due date cleared');
      } else {
        setBrowseDate(iso);
        setCalendar((cur) => (cur ? { ...cur, date: iso, time: '' } : cur));
      }
    },
    [calendar, notify, patchTask]
  );

  const handleCalendarSelectDateTime = useCallback(
    (iso: string, time: string) => {
      if (!calendar) return;
      if (calendar.mode === 'pick' && calendar.taskId) {
        const cleanTime = iso ? time : '';
        patchTask(calendar.taskId, { dueDate: iso, dueTime: cleanTime });
        setCalendar(null);
        notify(
          !iso
            ? 'Due date cleared'
            : cleanTime
              ? 'Due date & time updated'
              : 'Due date set (whole day)'
        );
      } else {
        setBrowseDate(iso);
        setCalendar((cur) => (cur ? { ...cur, date: iso, time: '' } : cur));
      }
    },
    [calendar, notify, patchTask]
  );

  const currentProjectId = useCallback((): string | null => {
    return activeView.startsWith('proj:') ? activeView.slice(5) : null;
  }, [activeView]);

  const handleQuickAddOnDate = useCallback(
    async (iso: string) => {
      const created = await createTask({
        title: 'New task',
        projectId: currentProjectId(),
        dueDate: iso,
        dueTime: '',
        select: true,
      });
      if (created) setCalendar(null);
    },
    [createTask, currentProjectId]
  );

  // -------------------------------------------------------------- Quick add
  const submitQuickAdd = useCallback(async () => {
    const parsed = parseQuickAddInput(quickAddText, projects);
    if (!parsed.title) return;

    const projectId = parsed.matchedProject
      ? parsed.matchedProject.id
      : parsed.explicitInbox
        ? null
        : currentProjectId();

    const extras: {
      projectId: string | null;
      dueDate?: string;
      dueTime?: string;
      starred?: boolean;
      tags?: string[];
    } = { projectId };

    if (activeView === 'today') extras.dueDate = quickAddDue || isoDateOffset(0);
    else if (quickAddDue) extras.dueDate = quickAddDue;
    if (extras.dueDate && quickAddTime) extras.dueTime = quickAddTime;
    if (activeView === 'starred') extras.starred = true;

    const mergedTags = [...parsed.tags];
    if (activeView.startsWith('tag:')) {
      const viewTag = activeView.slice(4);
      if (!mergedTags.includes(viewTag)) mergedTags.push(viewTag);
    }
    if (mergedTags.length > 0) extras.tags = mergedTags;

    setQuickAddText('');
    setQuickAddDue('');
    setQuickAddTime('');
    setShowQuickTime(false);

    const created = await createTask({ title: parsed.title, ...extras });
    if (!created) return;

    if (parsed.unknownProject) {
      notify(`No project matched "$${parsed.unknownProject}" — kept in title`, 'error');
    } else if (parsed.hasTokens) {
      const parts: string[] = [];
      if (parsed.matchedProject) parts.push(`Assigned to "${parsed.matchedProject.name}"`);
      else if (parsed.explicitInbox) parts.push('Assigned to Inbox');
      if (parsed.tags.length > 0) parts.push(parsed.tags.map((t) => `#${t}`).join(' '));
      notify(parts.join(' · '));
    }
  }, [activeView, createTask, currentProjectId, notify, projects, quickAddDue, quickAddText, quickAddTime]);

  const handleNewTask = useCallback(() => {
    const wantsQuickAdd = activeView !== 'projects' && activeView !== 'upcoming';
    if (wantsQuickAdd && quickAddRef.current) {
      quickAddRef.current.focus();
      return;
    }
    setCalendar(null);
    createTask({
      title: 'New task',
      projectId: currentProjectId(),
      dueDate: activeView === 'today' ? isoDateOffset(0) : '',
      select: true,
    });
  }, [activeView, createTask, currentProjectId]);

  const handleQuickAddStatus = useCallback(
    (status: TaskStatus) => {
      createTask({ title: 'New task', projectId: currentProjectId(), status, select: true });
    },
    [createTask, currentProjectId]
  );

  // ------------------------------------------------------------- Emoji flow
  const pickProjectEmoji = useCallback(
    (project: Project, rect: DOMRect) => {
      setEmojiPicker({
        anchorRect: rect,
        onSelect: (emoji) => patchProject(project, { emoji }),
      });
    },
    [patchProject]
  );

  const pickTaskEmoji = useCallback(
    (task: Task, rect: DOMRect) => {
      setEmojiPicker({
        anchorRect: rect,
        onSelect: (emoji) => patchTask(task.id, { emoji }),
        onClear: () => patchTask(task.id, { emoji: '' }),
      });
    },
    [patchTask]
  );

  // ------------------------------------------------------ Settings actions
  const handleSaveWorkspaceName = useCallback(
    async (name: string) => {
      const saved = await TodoAPI.setWorkspaceName(name);
      setSnapshot((cur) => (cur ? { ...cur, workspaceName: saved } : cur));
      notify(`Workspace renamed to "${saved}"`);
    },
    [notify]
  );

  const handleResetDemo = useCallback(async () => {
    const ok = await confirm({
      title: 'Restore Demo Data',
      message: 'This deletes all current projects, tasks, and subtasks, then restores the sample workspace.\n\nThis cannot be undone.',
      confirmText: 'Restore Demo Data',
      isDanger: true,
    });
    if (!ok) return;
    pendingSaveTimers.current.forEach((t) => window.clearTimeout(t));
    pendingSaveTimers.current.clear();
    try {
      const snap = await TodoAPI.resetDemoData();
      setSnapshot(snap);
      setSelectedTaskId(null);
      setCalendar(null);
      setActiveView('today');
      setSettingsOpen(false);
      notify('Demo data restored');
    } catch (e) {
      notify(`Could not restore demo data: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
    }
  }, [confirm, notify]);

  const handleExportJSON = useCallback(async () => {
    try {
      const json = await TodoAPI.exportJSON();
      const ok = await copyToClipboard(json);
      notify(ok ? 'JSON backup copied to clipboard' : 'Could not access the clipboard', ok ? 'success' : 'error');
    } catch (e) {
      notify(`Could not export JSON: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
    }
  }, [notify]);

  // ----------------------------------------------------- Incoming transfer
  const handleAcceptIncoming = useCallback(
    async (id: string) => {
      try {
        const ok = await LocalSyncAPI.acceptIncomingTransfer(id);
        if (!ok) notify('This transfer is no longer pending', 'error');
      } catch (e) {
        notify(`Could not accept transfer: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
      }
    },
    [notify]
  );

  const handleRefuseIncoming = useCallback(
    async (id: string) => {
      try {
        await LocalSyncAPI.refuseIncomingTransfer(id);
      } catch (e) {
        notify(`Could not refuse transfer: ${`${e}`.replace(/^Error:\s*/, '')}`, 'error');
      }
    },
    [notify]
  );

  // ---------------------------------------------------------- Derived data
  const viewTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const today = isoDateOffset(0);
    let list = tasks;

    if (activeView === 'today') {
      list = tasks.filter((t) => t.dueDate && t.dueDate <= today);
    } else if (activeView === 'inbox') {
      list = tasks.filter((t) => !t.projectId);
    } else if (activeView === 'starred') {
      list = tasks.filter((t) => t.starred);
    } else if (activeView === 'completed') {
      list = tasks.filter((t) => t.status === 'done');
    } else if (activeView.startsWith('proj:')) {
      const pid = activeView.slice(5);
      list = tasks.filter((t) => t.projectId === pid);
    } else if (activeView.startsWith('tag:')) {
      const tag = activeView.slice(4);
      list = tasks.filter((t) => t.tags.includes(tag));
    }

    if (q) {
      list = list.filter((t) => {
        if (
          t.title.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q))
        ) {
          return true;
        }
        const proj = t.projectId ? projects.find((p) => p.id === t.projectId) : undefined;
        return !!proj && proj.name.toLowerCase().includes(q);
      });
    }

    if (activeView === 'completed') {
      list = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return list;
  }, [tasks, projects, activeView, search]);

  const viewMeta = useMemo((): {
    title: string;
    Icon: React.ComponentType<{ size?: number | string; className?: string; style?: React.CSSProperties }>;
    color: string;
    emoji: string;
  } => {
    if (activeView === 'projects') return { title: 'Projects', Icon: FolderKanban, color: 'indigo', emoji: '' };
    if (activeView === 'today') return { title: 'Today', Icon: Sun, color: 'solar', emoji: '' };
    if (activeView === 'upcoming') return { title: 'Calendar', Icon: CalendarDays, color: 'teal', emoji: '' };
    if (activeView === 'inbox') return { title: 'Inbox', Icon: Inbox, color: 'slate', emoji: '' };
    if (activeView === 'starred') return { title: 'Starred', Icon: Star, color: 'solar', emoji: '' };
    if (activeView === 'completed') return { title: 'Completed', Icon: CheckCircle2, color: 'emerald', emoji: '' };
    if (activeView.startsWith('proj:')) {
      const proj = projects.find((p) => p.id === activeView.slice(5));
      return {
        title: proj?.name ?? 'Project',
        Icon: FolderKanban,
        color: proj?.color ?? 'indigo',
        emoji: proj?.emoji ?? '',
      };
    }
    if (activeView.startsWith('tag:')) {
      return { title: `#${activeView.slice(4)}`, Icon: Tag, color: 'quantum', emoji: '' };
    }
    return { title: 'All Tasks', Icon: Layers, color: 'celestial', emoji: '' };
  }, [activeView, projects]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  const metaColor = getColor(viewMeta.color);

  const countLabel = useMemo(() => {
    if (activeView === 'projects') {
      const q = search.trim().toLowerCase();
      const n = projects.filter(
        (p) => !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
      ).length;
      return `${n} project${n === 1 ? '' : 's'}`;
    }
    if (activeView === 'upcoming') {
      const n = tasks.filter((t) => t.dueDate && t.status !== 'done').length;
      return `${n} scheduled`;
    }
    return `${viewTasks.length} task${viewTasks.length === 1 ? '' : 's'}`;
  }, [activeView, projects, search, tasks, viewTasks.length]);

  const calendarTask = calendar?.taskId ? tasks.find((t) => t.id === calendar.taskId) ?? null : null;

  // ----------------------------------------------------------------- Render
  if (loading) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#030712] text-slate-400">
        <Loader2 size={22} className="animate-spin text-indigo-400" />
        <p className="text-xs font-medium">Loading workspace...</p>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#030712] px-6 text-center">
        <AlertCircle size={24} className="text-rose-400" />
        <p className="text-sm font-semibold text-slate-200">Could not load your workspace</p>
        <p className="max-w-sm break-words text-xs text-slate-500">{loadError || 'The backend service did not respond.'}</p>
        <button
          onClick={() => {
            setLoading(true);
            refresh();
          }}
          className="mt-1 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
        >
          Retry
        </button>
      </div>
    );
  }

  const isTaskView = activeView !== 'projects' && activeView !== 'upcoming';
  const listBoardVisible = activeView !== 'projects' && activeView !== 'upcoming';
  const quickAddPlaceholder = activeView.startsWith('proj:')
    ? `Add a task to ${viewMeta.title}... ($Project: #tag:)`
    : activeView === 'today'
      ? 'Add a task for today... ($Project: #tag:)'
      : activeView === 'inbox'
        ? 'Add a task to Inbox... ($Project: #tag:)'
        : activeView.startsWith('tag:')
          ? `Add a task tagged #${activeView.slice(4)}... ($Project: #tag:)`
          : 'Add a task... ($Project: #tag:)';

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#030712] text-slate-100">
      <Sidebar
        isOpen={sidebarOpen}
        isCompact={isCompact}
        activeView={activeView}
        projects={projects}
        tasks={tasks}
        onSelectView={handleSelectView}
        onCollapse={() => setSidebarOpen(false)}
        onCreateProject={() => setProjectModal({ open: true, project: null })}
        onEditProject={(p) => setProjectModal({ open: true, project: p })}
        onPickProjectEmoji={pickProjectEmoji}
      />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-800/80 bg-[#050811] px-3">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white active:scale-95"
              title="Open sidebar"
            >
              <PanelLeftOpen size={16} />
            </button>
          )}

          <div className="flex min-w-0 items-center gap-2">
            {viewMeta.emoji ? (
              <span className="font-emoji flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-base" style={{ backgroundColor: metaColor.soft }}>
                {viewMeta.emoji}
              </span>
            ) : (
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                style={{ backgroundColor: metaColor.soft, color: metaColor.hex }}
              >
                <viewMeta.Icon size={14} />
              </span>
            )}
            <h1 className="truncate text-[13px] font-bold text-white">{viewMeta.title}</h1>
            <span className="hidden shrink-0 rounded-md border border-slate-800 bg-[#020617]/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:inline-block">
              {countLabel}
            </span>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Search */}
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setSearch('')}
                placeholder="Search..."
                className="w-24 rounded-lg border border-slate-800 bg-[#0b0f19] py-1 pl-7 pr-6 text-[11.5px] text-slate-200 outline-none transition-all duration-200 placeholder:text-slate-500 focus:w-36 focus:border-indigo-500/70 sm:w-32 sm:focus:w-48 md:w-44 md:focus:w-60"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:text-white"
                  title="Clear search"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            {/* Group by */}
            {listBoardVisible && viewMode === 'list' && (
              <div className="hidden w-[128px] lg:block">
                <Dropdown
                  value={groupBy}
                  onChange={(next) => setGroupBy(next as GroupBy)}
                  title="Group tasks by"
                  ariaLabel="Group tasks by"
                  className="bg-[#0b0f19] py-1 text-[11px] text-slate-300"
                  options={[
                    { value: 'status', label: 'Group: Status' },
                    { value: 'priority', label: 'Group: Priority' },
                    { value: 'project', label: 'Group: Project' },
                    { value: 'due', label: 'Group: Due Date' },
                    { value: 'none', label: 'Group: None' },
                  ]}
                />
              </div>
            )}

            {/* List / Board toggle */}
            {listBoardVisible && (
              <div className="flex items-center rounded-lg border border-slate-800 bg-[#0b0f19] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="List view"
                  className={`rounded-md p-1.5 transition ${
                    viewMode === 'list' ? 'bg-indigo-600/25 text-indigo-200' : 'text-slate-500 hover:text-slate-200'
                  }`}
                >
                  <LayoutList size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('board')}
                  title="Board view"
                  className={`rounded-md p-1.5 transition ${
                    viewMode === 'board' ? 'bg-indigo-600/25 text-indigo-200' : 'text-slate-500 hover:text-slate-200'
                  }`}
                >
                  <Columns3 size={14} />
                </button>
              </div>
            )}

            {/* New task */}
            <button
              type="button"
              onClick={handleNewTask}
              title="New task"
              className="flex h-7 items-center gap-1 rounded-lg bg-indigo-600 px-2 text-[11px] font-semibold text-white transition hover:bg-indigo-500 active:scale-95 sm:px-2.5"
            >
              <Plus size={14} />
              <span className="hidden md:inline">New Task</span>
            </button>

            <span className="mx-0.5 hidden h-5 w-px bg-slate-800 sm:block" />

            {/* Calendar overlay */}
            <button
              type="button"
              onClick={openBrowseOverlay}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white active:scale-95"
              title="Open calendar"
            >
              <CalendarDays size={15} />
            </button>

            {/* LAN transfer */}
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white active:scale-95"
              title="LAN Transfer"
            >
              <ArrowRightLeft size={15} />
            </button>

            {/* Settings */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white active:scale-95"
              title="Settings"
            >
              <Settings size={15} />
            </button>
          </div>
        </header>

        {/* Content + inspector */}
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            <section
              ref={scrollRef}
              className={`min-w-0 flex-1 ${activeView === 'upcoming' ? 'overflow-hidden' : 'overflow-y-auto'}`}
            >
              {activeView === 'upcoming' ? (
                <CalendarView
                  selectedDate={browseDate}
                  projects={projects}
                  tasks={tasks}
                  search={search}
                  selectedTaskId={selectedTaskId}
                  collapsedGroups={collapsedGroups}
                  onSelectDate={setBrowseDate}
                  onSelectTask={setSelectedTaskId}
                  onToggleDone={toggleDone}
                  onToggleStar={toggleStar}
                  onToggleGroup={toggleGroup}
                  onPickDate={openDatePicker}
                  onDeleteCompleted={handleDeleteCompletedTasks}
                  onCreateTask={createTask}
                  onNotify={notify}
                />
              ) : (
                <div key={activeView} className="animate-view-enter mx-auto w-full max-w-6xl px-4 py-5 sm:px-6">
                  {activeView === 'projects' ? (
                    <ProjectsGridView
                      projects={projects}
                      tasks={tasks}
                      search={search}
                      onOpenProject={(id) => setActiveView(`proj:${id}`)}
                      onCreateProject={() => setProjectModal({ open: true, project: null })}
                      onEditProject={(p) => setProjectModal({ open: true, project: p })}
                      onTogglePin={(p) => patchProject(p, { isPinned: !p.isPinned })}
                      onPickEmoji={pickProjectEmoji}
                    />
                  ) : viewMode === 'board' ? (
                    <KanbanBoardView
                      tasks={viewTasks}
                      projects={projects}
                      activeView={activeView}
                      selectedTaskId={selectedTaskId}
                      onSelectTask={setSelectedTaskId}
                      onToggleDone={toggleDone}
                      onToggleStar={toggleStar}
                      onMoveStatus={moveTaskStatus}
                      onQuickAddStatus={handleQuickAddStatus}
                    />
                  ) : (
                    <TaskListView
                      tasks={viewTasks}
                      projects={projects}
                      groupBy={groupBy}
                      activeView={activeView}
                      selectedTaskId={selectedTaskId}
                      collapsedGroups={collapsedGroups}
                      onToggleGroup={toggleGroup}
                      onSelectTask={setSelectedTaskId}
                      onToggleDone={toggleDone}
                      onToggleStar={toggleStar}
                      onPickDate={openDatePicker}
                      onDeleteCompleted={handleDeleteCompletedTasks}
                    />
                  )}
                </div>
              )}
            </section>

            {/* Fixed hovering quick add bar */}
            {isTaskView && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 bg-gradient-to-t from-[#030712] via-[#030712]/75 to-transparent px-4 pb-4 pt-6 sm:px-6">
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
                  className="pointer-events-auto flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-2xl border border-slate-700/80 bg-[#0b1120]/90 py-2 pl-4 pr-2 shadow-2xl shadow-black/80 backdrop-blur-xl transition-all duration-200 focus-within:border-indigo-500/80 focus-within:bg-[#0d1426]/95 focus-within:shadow-indigo-950/50"
                >
                  <Plus size={16} className="shrink-0 text-indigo-400" />
                  <input
                    ref={quickAddRef}
                    value={quickAddText}
                    onChange={(e) => setQuickAddText(e.target.value)}
                    placeholder={quickAddPlaceholder}
                    className="min-w-[140px] flex-1 bg-transparent py-1 text-[13px] text-white outline-none placeholder:text-slate-400"
                  />
                  {quickAddDue && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddDue('');
                        setQuickAddTime('');
                        setShowQuickTime(false);
                      }}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[10.5px] font-medium text-amber-200 transition hover:brightness-110"
                      title="Remove due date"
                    >
                      <CalendarDays size={10} />
                      {quickAddDue === isoDateOffset(0) ? 'Today' : quickAddDue}
                      <X size={10} />
                    </button>
                  )}
                  {(showQuickTime || quickAddTime) && (
                    <div className="flex shrink-0 items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-1.5 py-0.5">
                      <input
                        type="time"
                        value={quickAddTime}
                        onChange={(e) => {
                          const v = e.target.value;
                          setQuickAddTime(v);
                          if (v && !quickAddDue) setQuickAddDue(isoDateOffset(0));
                        }}
                        aria-label="Due time (empty for whole day)"
                        title="Time of day (leave empty for whole day)"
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
                    onClick={(e) => {
                      if (quickAddDue) {
                        setQuickAddDue('');
                        setQuickAddTime('');
                        setShowQuickTime(false);
                      } else {
                        setQuickAddDue(isoDateOffset(0));
                      }
                      quickAddRef.current?.focus();
                      e.preventDefault();
                    }}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition hover:bg-slate-800 hover:text-white ${
                      quickAddDue ? 'text-amber-300' : 'text-slate-400'
                    }`}
                    title={quickAddDue ? 'Clear due date' : 'Set due date to today'}
                  >
                    <CalendarDays size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      const next = !showQuickTime;
                      setShowQuickTime(next);
                      if (next && !quickAddDue && activeView !== 'today') {
                        setQuickAddDue(isoDateOffset(0));
                      }
                      e.preventDefault();
                    }}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition hover:bg-slate-800 hover:text-white ${
                      quickAddTime || showQuickTime ? 'text-indigo-300' : 'text-slate-400'
                    }`}
                    title="Set time of day (or leave empty for whole day)"
                  >
                    <Clock size={14} />
                  </button>
                  <button
                    type="submit"
                    disabled={!quickAddParsed.title}
                    className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-indigo-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    Add
                  </button>
                </form>
              </div>
            )}
          </div>

          {selectedTask && (
            <TaskInspector
              task={selectedTask}
              projects={projects}
              onClose={() => setSelectedTaskId(null)}
              onUpdate={(patch) => patchTask(selectedTask.id, patch)}
              onPickEmoji={(rect) => pickTaskEmoji(selectedTask, rect)}
              onOpenCalendar={() => openDatePicker(selectedTask)}
              onAddSubtask={(title) => handleAddSubtask(selectedTask.id, title)}
              onToggleSubtask={(subtaskId, done) => handleToggleSubtask(selectedTask.id, subtaskId, done)}
              onDeleteSubtask={(subtaskId) => handleDeleteSubtask(selectedTask.id, subtaskId)}
              onDuplicate={() => handleDuplicateTask(selectedTask)}
              onDelete={() => handleDeleteTask(selectedTask)}
            />
          )}
        </div>
      </main>

      {/* Calendar overlay: Google Calendar split view for browsing, month/time picker for tasks */}
      {calendar?.open && calendar.overlay && calendar.mode === 'browse' && (
        <CalendarView
          isOverlay
          fullScreen={calendar.fullScreen}
          onToggleFullScreen={() =>
            setCalendar((cur) => (cur ? { ...cur, fullScreen: !cur.fullScreen } : cur))
          }
          onClose={() => setCalendar(null)}
          selectedDate={browseDate}
          projects={projects}
          tasks={tasks}
          search={search}
          selectedTaskId={selectedTaskId}
          collapsedGroups={collapsedGroups}
          onSelectDate={setBrowseDate}
          onSelectTask={(id) => setSelectedTaskId(id)}
          onToggleDone={toggleDone}
          onToggleStar={toggleStar}
          onToggleGroup={toggleGroup}
          onPickDate={openDatePicker}
          onDeleteCompleted={handleDeleteCompletedTasks}
          onCreateTask={createTask}
          onNotify={notify}
        />
      )}
      {calendar?.open && calendar.overlay && calendar.mode === 'pick' && (
        <CalendarPanel
          isOpen
          fullScreen={calendar.fullScreen}
          onToggleFullScreen={() =>
            setCalendar((cur) => (cur ? { ...cur, fullScreen: !cur.fullScreen } : cur))
          }
          onClose={() => setCalendar(null)}
          selectedDate={calendar.date}
          selectedTime={calendar.time}
          mode="pick"
          pickerTitle={calendarTask ? `Pick schedule · ${calendarTask.title}` : 'Pick schedule'}
          projects={projects}
          tasks={tasks}
          onSelectDate={handleCalendarSelectDate}
          onSelectDateTime={handleCalendarSelectDateTime}
          onSelectTask={(id) => {
            setSelectedTaskId(id);
            setCalendar(null);
          }}
          onQuickAddOnDate={handleQuickAddOnDate}
        />
      )}

      {/* Project create / edit modal */}
      <ProjectModal
        isOpen={projectModal.open}
        project={projectModal.project}
        onClose={() => setProjectModal({ open: false, project: null })}
        onSave={handleSaveProject}
        onDelete={handleDeleteProject}
        onPickEmoji={(rect, cb) => setEmojiPicker({ anchorRect: rect, onSelect: cb })}
      />

      {/* Settings */}
      <SettingsModal
        isOpen={settingsOpen}
        workspaceName={snapshot.workspaceName}
        dbPath={snapshot.dbPath}
        taskCount={tasks.length}
        projectCount={projects.length}
        onClose={() => setSettingsOpen(false)}
        onSaveWorkspaceName={handleSaveWorkspaceName}
        onOpenTransfer={() => {
          setSettingsOpen(false);
          setTransferOpen(true);
        }}
        onResetDemo={handleResetDemo}
        onExportJSON={handleExportJSON}
        onNotify={notify}
      />

      {/* Outgoing LAN transfer */}
      <DeviceTransferModal
        isOpen={transferOpen}
        workspaceName={snapshot.workspaceName}
        onClose={() => setTransferOpen(false)}
        onComplete={refresh}
      />

      {/* Incoming LAN transfer approval / progress */}
      <IncomingTransferModal
        state={incoming}
        onAccept={handleAcceptIncoming}
        onRefuse={handleRefuseIncoming}
        onDismiss={() => setIncoming(null)}
      />

      {/* User-defined emoji picker (projects + optional task icons only) */}
      <EmojiPicker
        isOpen={!!emojiPicker}
        anchorRect={emojiPicker?.anchorRect ?? null}
        onSelect={(emoji) => emojiPicker?.onSelect(emoji)}
        onClear={emojiPicker?.onClear}
        onClose={() => setEmojiPicker(null)}
      />

      {/* Toasts */}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[320] flex flex-col items-end gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-toast-in flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-2xl shadow-black/60 backdrop-blur-md ${
              t.tone === 'error'
                ? 'border-rose-500/40 bg-[#1a0a10]/95 text-rose-200'
                : 'border-emerald-500/35 bg-[#07130f]/95 text-emerald-100'
            }`}
          >
            {t.tone === 'error' ? <AlertCircle size={14} className="text-rose-400" /> : <CheckCircle2 size={14} className="text-emerald-400" />}
            <span className="max-w-[280px]">{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const App: React.FC = () => (
  <ConfirmProvider>
    <TodoApp />
  </ConfirmProvider>
);

export default App;
