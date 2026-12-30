import { Call } from '@wailsio/runtime';
import {
  DiscoveredDevice,
  Project,
  SaveProjectInput,
  SaveTaskInput,
  Subtask,
  Task,
  TransferResult,
  WorkspaceSnapshot,
} from '../types/todo';

export const TodoAPI = {
  getSnapshot: async (): Promise<WorkspaceSnapshot> =>
    (await Call.ByName('keplertodo/services.TodoService.GetSnapshot')) as WorkspaceSnapshot,
  setWorkspaceName: async (name: string): Promise<string> =>
    (await Call.ByName('keplertodo/services.TodoService.SetWorkspaceName', name)) as string,
  saveProject: async (input: SaveProjectInput): Promise<Project> =>
    (await Call.ByName('keplertodo/services.TodoService.SaveProject', input)) as Project,
  deleteProject: async (projectId: string): Promise<void> => {
    await Call.ByName('keplertodo/services.TodoService.DeleteProject', projectId);
  },
  saveTask: async (input: SaveTaskInput): Promise<Task> =>
    (await Call.ByName('keplertodo/services.TodoService.SaveTask', input)) as Task,
  deleteTask: async (taskId: string): Promise<void> => {
    await Call.ByName('keplertodo/services.TodoService.DeleteTask', taskId);
  },
  deleteTasks: async (taskIds: string[]): Promise<void> => {
    await Call.ByName('keplertodo/services.TodoService.DeleteTasks', taskIds);
  },
  duplicateTask: async (taskId: string): Promise<Task> =>
    (await Call.ByName('keplertodo/services.TodoService.DuplicateTask', taskId)) as Task,
  addSubtask: async (taskId: string, title: string): Promise<Subtask> =>
    (await Call.ByName('keplertodo/services.TodoService.AddSubtask', taskId, title)) as Subtask,
  toggleSubtask: async (subtaskId: string, done: boolean): Promise<void> => {
    await Call.ByName('keplertodo/services.TodoService.ToggleSubtask', subtaskId, done);
  },
  deleteSubtask: async (subtaskId: string): Promise<void> => {
    await Call.ByName('keplertodo/services.TodoService.DeleteSubtask', subtaskId);
  },
  resetDemoData: async (): Promise<WorkspaceSnapshot> =>
    (await Call.ByName('keplertodo/services.TodoService.ResetDemoData')) as WorkspaceSnapshot,
  exportJSON: async (): Promise<string> =>
    (await Call.ByName('keplertodo/services.TodoService.ExportJSON')) as string,
};

export const LocalSyncAPI = {
  getLocalInfo: async (): Promise<DiscoveredDevice> =>
    (await Call.ByName('keplertodo/services.LocalSyncService.GetLocalInfo')) as DiscoveredDevice,
  discoverDevices: async (): Promise<DiscoveredDevice[]> =>
    (await Call.ByName('keplertodo/services.LocalSyncService.DiscoverDevices')) as DiscoveredDevice[],
  transferToDevice: async (host: string, port: number): Promise<TransferResult> =>
    (await Call.ByName('keplertodo/services.LocalSyncService.TransferToDevice', host, port)) as TransferResult,
  acceptIncomingTransfer: async (id: string): Promise<boolean> =>
    (await Call.ByName('keplertodo/services.LocalSyncService.AcceptIncomingTransfer', id)) as boolean,
  refuseIncomingTransfer: async (id: string): Promise<boolean> =>
    (await Call.ByName('keplertodo/services.LocalSyncService.RefuseIncomingTransfer', id)) as boolean,
};
