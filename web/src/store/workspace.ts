import { createSignal, createMemo } from 'solid-js';
import {
  Workspace,
  CurrentWorkspaceData,
  getWorkspaces,
  getCurrentWorkspace,
  createWorkspace as apiCreateWorkspace,
  joinWorkspace as apiJoinWorkspace,
  regenerateJoinCode as apiRegenerateJoinCode,
  removeWorkspaceMember as apiRemoveWorkspaceMember,
  invalidateDataCache,
  invalidateMasterCache,
} from '../api';

const ACTIVE_WS_KEY = 'active_workspace_id';

const [workspaces, setWorkspaces] = createSignal<Workspace[]>([]);
const [currentWorkspaceData, setCurrentWorkspaceData] = createSignal<CurrentWorkspaceData | null>(null);
const [activeWorkspaceId, setActiveWorkspaceIdState] = createSignal<string>(
  typeof localStorage !== 'undefined' ? localStorage.getItem(ACTIVE_WS_KEY) || '' : ''
);
const [isLoading, setIsLoading] = createSignal<boolean>(false);

export const activeWorkspace = createMemo(() => {
  const current = currentWorkspaceData()?.workspace;
  if (current) return current;
  const list = workspaces();
  const id = activeWorkspaceId();
  if (id) {
    const found = list.find((w) => w.id === id);
    if (found) return found;
  }
  return list[0] || null;
});

export const workspaceMembers = createMemo(() => {
  return currentWorkspaceData()?.members || [];
});

export const isWorkspaceOwner = createMemo(() => {
  const ws = activeWorkspace();
  return ws?.role === 'owner';
});

export async function refreshWorkspaces() {
  setIsLoading(true);
  try {
    const initialActiveId = activeWorkspaceId();
    const [list, prefetchedCurrent] = await Promise.all([
      getWorkspaces(),
      initialActiveId ? getCurrentWorkspace().catch(() => null) : Promise.resolve(null),
    ]);
    setWorkspaces(list);

    let activeId = initialActiveId;
    const isValid = activeId && list.some((w) => w.id === activeId);
    if (!isValid) {
      if (list.length > 0) {
        activeId = list[0].id;
        setActiveWorkspaceId(activeId);
      } else {
        activeId = '';
      }
    }

    if (activeId) {
      if (isValid && prefetchedCurrent) {
        setCurrentWorkspaceData(prefetchedCurrent);
      } else {
        const current = await getCurrentWorkspace();
        setCurrentWorkspaceData(current);
      }
    }
  } catch (err) {
    console.error('Failed to load workspaces:', err);
  } finally {
    setIsLoading(false);
  }
}

export function setActiveWorkspaceId(id: string) {
  setActiveWorkspaceIdState(id);
  invalidateDataCache();
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(ACTIVE_WS_KEY, id);
  }
}

export function clearWorkspaceState() {
  setWorkspaces([]);
  setCurrentWorkspaceData(null);
  setActiveWorkspaceIdState('');
  invalidateDataCache();
  invalidateMasterCache();
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(ACTIVE_WS_KEY);
  }
}

export async function switchWorkspace(id: string) {
  setActiveWorkspaceId(id);
  try {
    const current = await getCurrentWorkspace();
    setCurrentWorkspaceData(current);
  } catch (err) {
    console.error('Failed to switch workspace:', err);
  }
}

export async function createNewWorkspace(nama: string) {
  const ws = await apiCreateWorkspace({ nama });
  setActiveWorkspaceId(ws.id);
  await refreshWorkspaces();
  return ws;
}

export async function joinWorkspaceByCode(code: string) {
  const ws = await apiJoinWorkspace(code);
  setActiveWorkspaceId(ws.id);
  await refreshWorkspaces();
  return ws;
}

export async function regenerateCode() {
  const res = await apiRegenerateJoinCode();
  const current = currentWorkspaceData();
  if (current) {
    setCurrentWorkspaceData({
      ...current,
      join_code: res.join_code,
      workspace: {
        ...current.workspace,
        join_code: res.join_code,
      },
    });
  }
  return res.join_code;
}

export async function removeMember(userId: string) {
  const ws = activeWorkspace();
  if (!ws) return;
  await apiRemoveWorkspaceMember(ws.id, userId);
  const current = await getCurrentWorkspace();
  setCurrentWorkspaceData(current);
}

export {
  workspaces,
  currentWorkspaceData,
  activeWorkspaceId,
  isLoading,
};
