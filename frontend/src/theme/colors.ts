import { TaskPriority, TaskStatus } from '../types/todo';

export interface ColorPreset {
  id: string;
  name: string;
  hex: string;
  soft: string;
  border: string;
  glow: string;
  text: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { id: 'indigo',    name: 'Indigo',    hex: '#6366f1', soft: 'rgba(99, 102, 241, 0.16)',  border: 'rgba(99, 102, 241, 0.42)',  glow: 'rgba(99, 102, 241, 0.22)',  text: '#c7d2fe' },
  { id: 'celestial', name: 'Celestial', hex: '#38bdf8', soft: 'rgba(56, 189, 248, 0.15)',  border: 'rgba(56, 189, 248, 0.42)',  glow: 'rgba(56, 189, 248, 0.20)',  text: '#bae6fd' },
  { id: 'quantum',   name: 'Quantum',   hex: '#a855f7', soft: 'rgba(168, 85, 247, 0.15)',  border: 'rgba(168, 85, 247, 0.42)',  glow: 'rgba(168, 85, 247, 0.22)',  text: '#e9d5ff' },
  { id: 'emerald',   name: 'Aurora',    hex: '#34d399', soft: 'rgba(52, 211, 153, 0.14)',  border: 'rgba(52, 211, 153, 0.40)',  glow: 'rgba(52, 211, 153, 0.18)',  text: '#a7f3d0' },
  { id: 'solar',     name: 'Solar',     hex: '#f59e0b', soft: 'rgba(245, 158, 11, 0.15)',  border: 'rgba(245, 158, 11, 0.42)',  glow: 'rgba(245, 158, 11, 0.20)',  text: '#fde68a' },
  { id: 'nebula',    name: 'Nebula',    hex: '#ec4899', soft: 'rgba(236, 72, 153, 0.15)',  border: 'rgba(236, 72, 153, 0.42)',  glow: 'rgba(236, 72, 153, 0.20)',  text: '#fbcfe8' },
  { id: 'crimson',   name: 'Crimson',   hex: '#f43f5e', soft: 'rgba(244, 63, 94, 0.15)',   border: 'rgba(244, 63, 94, 0.42)',   glow: 'rgba(244, 63, 94, 0.20)',   text: '#fecdd3' },
  { id: 'teal',      name: 'Lagoon',    hex: '#2dd4bf', soft: 'rgba(45, 212, 191, 0.14)',  border: 'rgba(45, 212, 191, 0.40)',  glow: 'rgba(45, 212, 191, 0.18)',  text: '#99f6e4' },
  { id: 'tangerine', name: 'Mars',      hex: '#fb923c', soft: 'rgba(251, 146, 60, 0.15)',  border: 'rgba(251, 146, 60, 0.42)',  glow: 'rgba(251, 146, 60, 0.20)',  text: '#fed7aa' },
  { id: 'slate',     name: 'Asteroid',  hex: '#94a3b8', soft: 'rgba(148, 163, 184, 0.14)', border: 'rgba(148, 163, 184, 0.36)', glow: 'rgba(148, 163, 184, 0.14)', text: '#e2e8f0' },
];

export const getColor = (id?: string): ColorPreset =>
  COLOR_PRESETS.find((c) => c.id === id) || COLOR_PRESETS[0];

export interface TagColor {
  hex: string;
  bg: string;
  activeBg: string;
  border: string;
  text: string;
  glow: string;
}

const TAG_PALETTE: TagColor[] = [
  { hex: '#818cf8', bg: 'rgba(99, 102, 241, 0.24)',  activeBg: 'rgba(99, 102, 241, 0.38)',  border: 'rgba(129, 140, 248, 0.85)', text: '#e0e7ff', glow: 'rgba(99, 102, 241, 0.35)' },
  { hex: '#38bdf8', bg: 'rgba(14, 165, 233, 0.24)', activeBg: 'rgba(14, 165, 233, 0.38)', border: 'rgba(56, 189, 248, 0.85)',  text: '#e0f2fe', glow: 'rgba(14, 165, 233, 0.35)' },
  { hex: '#c084fc', bg: 'rgba(168, 85, 247, 0.24)', activeBg: 'rgba(168, 85, 247, 0.38)', border: 'rgba(192, 132, 252, 0.85)', text: '#f3e8ff', glow: 'rgba(168, 85, 247, 0.35)' },
  { hex: '#34d399', bg: 'rgba(16, 185, 129, 0.24)', activeBg: 'rgba(16, 185, 129, 0.38)', border: 'rgba(52, 211, 153, 0.85)',  text: '#d1fae5', glow: 'rgba(16, 185, 129, 0.35)' },
  { hex: '#fbbf24', bg: 'rgba(245, 158, 11, 0.24)', activeBg: 'rgba(245, 158, 11, 0.38)', border: 'rgba(251, 191, 36, 0.85)',  text: '#fef3c7', glow: 'rgba(245, 158, 11, 0.35)' },
  { hex: '#f472b6', bg: 'rgba(236, 72, 153, 0.24)', activeBg: 'rgba(236, 72, 153, 0.38)', border: 'rgba(244, 114, 182, 0.85)', text: '#fce7f3', glow: 'rgba(236, 72, 153, 0.35)' },
  { hex: '#fb7185', bg: 'rgba(244, 63, 94, 0.24)',  activeBg: 'rgba(244, 63, 94, 0.38)',  border: 'rgba(251, 113, 133, 0.85)', text: '#ffe4e6', glow: 'rgba(244, 63, 94, 0.35)' },
  { hex: '#2dd4bf', bg: 'rgba(20, 184, 166, 0.24)', activeBg: 'rgba(20, 184, 166, 0.38)', border: 'rgba(45, 212, 191, 0.85)',  text: '#ccfbf1', glow: 'rgba(20, 184, 166, 0.35)' },
  { hex: '#fb923c', bg: 'rgba(249, 115, 22, 0.24)', activeBg: 'rgba(249, 115, 22, 0.38)', border: 'rgba(251, 146, 60, 0.85)',  text: '#ffedd5', glow: 'rgba(249, 115, 22, 0.35)' },
  { hex: '#a3e635', bg: 'rgba(132, 204, 22, 0.22)', activeBg: 'rgba(132, 204, 22, 0.36)', border: 'rgba(163, 230, 53, 0.85)',  text: '#ecfccb', glow: 'rgba(132, 204, 22, 0.32)' },
];

export const getTagColor = (tag: string): TagColor => {
  const normalized = tag.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) | 0;
  }
  return TAG_PALETTE[Math.abs(hash) % TAG_PALETTE.length];
};

export const STATUS_META: Array<{ id: TaskStatus; label: string; color: string }> = [
  { id: 'backlog',     label: 'Backlog',     color: 'slate' },
  { id: 'todo',        label: 'To Do',       color: 'celestial' },
  { id: 'in_progress', label: 'In Progress', color: 'indigo' },
  { id: 'review',      label: 'Review',      color: 'quantum' },
  { id: 'done',        label: 'Done',        color: 'emerald' },
];

export const getStatusMeta = (id: TaskStatus) =>
  STATUS_META.find((s) => s.id === id) || STATUS_META[1];

export const PRIORITY_META: Array<{ id: TaskPriority; label: string; color: string; rank: number }> = [
  { id: 'urgent', label: 'Urgent', color: 'crimson',   rank: 0 },
  { id: 'high',   label: 'High',   color: 'solar',     rank: 1 },
  { id: 'medium', label: 'Medium', color: 'celestial', rank: 2 },
  { id: 'low',    label: 'Low',    color: 'slate',     rank: 3 },
];

export const getPriorityMeta = (id: TaskPriority) =>
  PRIORITY_META.find((p) => p.id === id) || PRIORITY_META[2];

export function isoDateOffset(days = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatTimeLabel(hhmm?: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return '';
  const [hStr, mStr] = hhmm.split(':');
  const dt = new Date();
  dt.setHours(Number(hStr), Number(mStr), 0, 0);
  return dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatDueLabel(
  iso: string,
  time?: string
): { text: string; dateText: string; timeText: string; tone: 'overdue' | 'today' | 'normal' } | null {
  if (!iso) return null;
  const today = isoDateOffset(0);
  const tomorrow = isoDateOffset(1);
  const yesterday = isoDateOffset(-1);
  let dateText: string;
  let tone: 'overdue' | 'today' | 'normal';
  if (iso === today) {
    dateText = 'Today';
    tone = 'today';
  } else if (iso === tomorrow) {
    dateText = 'Tomorrow';
    tone = 'normal';
  } else if (iso === yesterday) {
    dateText = 'Yesterday';
    tone = 'overdue';
  } else {
    const dt = new Date(iso + 'T12:00:00');
    dateText = dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    tone = iso < today ? 'overdue' : 'normal';
  }
  const timeText = formatTimeLabel(time);
  return {
    text: timeText ? `${dateText} · ${timeText}` : dateText,
    dateText,
    timeText,
    tone,
  };
}
