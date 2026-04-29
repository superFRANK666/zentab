import { TAB_GROUP_COLORS } from "./constants.js";
import { createId } from "./storage.js";

export function createWorkspace(name = "New Workspace", color = "cyan") {
  return {
    id: createId("ws"),
    name: String(name || "New Workspace").slice(0, 32),
    color: TAB_GROUP_COLORS.includes(color) ? color : "cyan",
    tabIds: [],
    createdAt: Date.now()
  };
}

export function getNextWorkspaceId(workspaces, activeWorkspaceId, direction = 1) {
  if (!Array.isArray(workspaces) || workspaces.length === 0) return undefined;
  const currentIndex = Math.max(0, workspaces.findIndex((workspace) => workspace.id === activeWorkspaceId));
  const nextIndex = (currentIndex + direction + workspaces.length) % workspaces.length;
  return workspaces[nextIndex].id;
}

export function workspaceById(workspaces, id) {
  return workspaces.find((workspace) => workspace.id === id) || workspaces[0];
}

export function removeWorkspace(workspaces, workspaceId, fallbackId) {
  const targetIndex = workspaces.findIndex((workspace) => workspace.id === workspaceId);
  if (targetIndex < 0 || workspaces.length <= 1) {
    return {
      workspaces,
      activeWorkspaceId: fallbackId || workspaces[0]?.id
    };
  }

  const removed = workspaces[targetIndex];
  const nextWorkspaces = workspaces.filter((workspace) => workspace.id !== workspaceId);
  const activeWorkspaceId = fallbackId && fallbackId !== removed.id
    ? fallbackId
    : nextWorkspaces[Math.max(0, targetIndex - 1)]?.id || nextWorkspaces[0]?.id;

  return {
    workspaces: nextWorkspaces,
    activeWorkspaceId
  };
}

export function hydrateWorkspaceTabs(workspaces, tabWorkspaceMap, validTabIds = []) {
  const valid = new Set(validTabIds.map((tabId) => String(tabId)));
  return workspaces.map((workspace) => ({
    ...workspace,
    tabIds: Object.entries(tabWorkspaceMap || {})
      .filter(([tabId, workspaceId]) => workspaceId === workspace.id && (!valid.size || valid.has(String(tabId))))
      .map(([tabId]) => Number(tabId))
      .filter(Number.isFinite)
  }));
}
