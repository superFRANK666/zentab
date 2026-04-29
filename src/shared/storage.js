import {
  DEFAULT_SETTINGS,
  DEFAULT_WORKSPACES,
  STORAGE_KEYS
} from "./constants.js";

export function createId(prefix = "id") {
  const random = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function storageGet(keys) {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get(keys, (result) => {
        const error = chrome.runtime.lastError;
        if (error) {
          console.warn("[Zentab] storage.get failed:", error.message);
          resolve({});
          return;
        }
        resolve(result || {});
      });
    } catch (error) {
      console.warn("[Zentab] storage.get exception:", error);
      resolve({});
    }
  });
}

export function storageSet(values) {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.set(values, () => {
        const error = chrome.runtime.lastError;
        if (error) {
          console.warn("[Zentab] storage.set failed:", error.message);
          resolve(false);
          return;
        }
        resolve(true);
      });
    } catch (error) {
      console.warn("[Zentab] storage.set exception:", error);
      resolve(false);
    }
  });
}

export function storageClear() {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.clear(() => {
        const error = chrome.runtime.lastError;
        if (error) {
          console.warn("[Zentab] storage.clear failed:", error.message);
          resolve(false);
          return;
        }
        resolve(true);
      });
    } catch (error) {
      console.warn("[Zentab] storage.clear exception:", error);
      resolve(false);
    }
  });
}

export function normalizeSettings(settings = {}) {
  const merged = {
    ...clone(DEFAULT_SETTINGS),
    ...(settings || {})
  };

  if (!Array.isArray(merged.shortcuts)) {
    merged.shortcuts = clone(DEFAULT_SETTINGS.shortcuts);
  }

  merged.shortcuts = merged.shortcuts
    .filter((item) => item && item.title && item.url)
    .map((item) => ({
      id: item.id || createId("shortcut"),
      title: String(item.title).slice(0, 48),
      url: String(item.url).trim()
    }));

  if (!["dark", "light", "system"].includes(merged.theme)) {
    merged.theme = "dark";
  }
  if (!["expanded", "collapsed", "auto"].includes(merged.sidebarMode)) {
    merged.sidebarMode = "expanded";
  }
  if (!/^#[0-9a-f]{6}$/i.test(merged.accent)) {
    merged.accent = DEFAULT_SETTINGS.accent;
  }

  merged.immersiveDefault = Boolean(merged.immersiveDefault);
  return merged;
}

export function normalizeWorkspaces(workspaces = []) {
  const source = Array.isArray(workspaces) && workspaces.length
    ? workspaces
    : clone(DEFAULT_WORKSPACES);

  return source.map((workspace, index) => ({
    id: workspace.id || createId("ws"),
    name: String(workspace.name || `Workspace ${index + 1}`).slice(0, 32),
    color: workspace.color || DEFAULT_WORKSPACES[index % DEFAULT_WORKSPACES.length].color || "grey",
    tabIds: Array.isArray(workspace.tabIds)
      ? workspace.tabIds.map((tabId) => Number(tabId)).filter(Number.isFinite)
      : [],
    createdAt: workspace.createdAt || Date.now() + index
  }));
}

export async function getZenState() {
  const values = await storageGet([
    STORAGE_KEYS.settings,
    STORAGE_KEYS.workspaces,
    STORAGE_KEYS.activeWorkspaceId,
    STORAGE_KEYS.tabWorkspaceMap
  ]);

  const settings = normalizeSettings(values[STORAGE_KEYS.settings]);
  const workspaces = normalizeWorkspaces(values[STORAGE_KEYS.workspaces]);
  const activeWorkspaceId = workspaces.some((workspace) => workspace.id === values[STORAGE_KEYS.activeWorkspaceId])
    ? values[STORAGE_KEYS.activeWorkspaceId]
    : workspaces[0].id;
  const tabWorkspaceMap = values[STORAGE_KEYS.tabWorkspaceMap] && typeof values[STORAGE_KEYS.tabWorkspaceMap] === "object"
    ? values[STORAGE_KEYS.tabWorkspaceMap]
    : {};

  return {
    settings,
    workspaces,
    activeWorkspaceId,
    tabWorkspaceMap
  };
}

export async function ensureDefaults() {
  const state = await getZenState();
  await storageSet({
    [STORAGE_KEYS.settings]: state.settings,
    [STORAGE_KEYS.workspaces]: state.workspaces,
    [STORAGE_KEYS.activeWorkspaceId]: state.activeWorkspaceId,
    [STORAGE_KEYS.tabWorkspaceMap]: state.tabWorkspaceMap
  });
  return state;
}

export async function updateSettingsPatch(patch) {
  const state = await getZenState();
  const settings = normalizeSettings({
    ...state.settings,
    ...(patch || {})
  });
  await storageSet({ [STORAGE_KEYS.settings]: settings });
  return settings;
}

export async function saveWorkspaceState(workspaces, activeWorkspaceId, tabWorkspaceMap) {
  const normalized = normalizeWorkspaces(workspaces);
  const active = normalized.some((workspace) => workspace.id === activeWorkspaceId)
    ? activeWorkspaceId
    : normalized[0]?.id;
  await storageSet({
    [STORAGE_KEYS.workspaces]: normalized,
    [STORAGE_KEYS.activeWorkspaceId]: active,
    [STORAGE_KEYS.tabWorkspaceMap]: tabWorkspaceMap || {}
  });
  return {
    workspaces: normalized,
    activeWorkspaceId: active,
    tabWorkspaceMap: tabWorkspaceMap || {}
  };
}

export async function resetZenState() {
  const settings = clone(DEFAULT_SETTINGS);
  const workspaces = clone(DEFAULT_WORKSPACES);
  const activeWorkspaceId = workspaces[0].id;
  await storageSet({
    [STORAGE_KEYS.settings]: settings,
    [STORAGE_KEYS.workspaces]: workspaces,
    [STORAGE_KEYS.activeWorkspaceId]: activeWorkspaceId,
    [STORAGE_KEYS.tabWorkspaceMap]: {}
  });
  return {
    settings,
    workspaces,
    activeWorkspaceId,
    tabWorkspaceMap: {}
  };
}
