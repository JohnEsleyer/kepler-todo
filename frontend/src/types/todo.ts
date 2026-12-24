export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'review' | 'done';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';

export interface Project {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: string;
  isPinned: boolean;
  position: number;
  createdAt: number;
  updatedAt: number;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  done: boolean;
  position: number;
}

export interface Task {
  id: string;
  projectId: string | null;
  title: string;
  notes: string;
  emoji: string;
  color: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string; // YYYY-MM-DD or ''
  dueTime: string; // HH:MM (24h) or '' for whole day
  starred: boolean;
  tags: string[];
  position: number;
  createdAt: number;
  updatedAt: number;
  subtasks: Subtask[];
}

export interface WorkspaceSnapshot {
  workspaceName: string;
  dbPath: string;
  projects: Project[];
  tasks: Task[];
}

export interface SaveProjectInput {
  id: string;
  name: string;
  description: string;
  emoji: string;
  color: string;
  isPinned: boolean;
}

export interface SaveTaskInput {
  id: string;
  projectId: string | null;
  title: string;
  notes: string;
  emoji: string;
  color: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  dueTime: string;
  starred: boolean;
  tags: string[];
}

export interface DiscoveredDevice {
  id: string;
  name: string;
  platform: string;
  workspaceName: string;
  address: string;
  port: number;
  version: string;
}

export interface TransferResult {
  success: boolean;
  message: string;
  targetName: string;
  targetWorkspaceName: string;
  bytes: number;
}

export interface TransferProgress {
  phase: string;
  percent: number;
  message: string;
}

export interface IncomingTransferState {
  id: string;
  senderName: string;
  senderPlatform: string;
  workspaceName: string;
  phase: 'pending' | 'receiving' | 'installing' | 'done' | 'refused' | 'error';
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  message: string;
}
