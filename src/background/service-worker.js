import { changeLibrary, openCollections, restoreCollection } from "./collections.js";
import {
  MESSAGE_TYPES,
  NEWTAB_PATH,
  STORAGE_KEYS
} from "../shared/constants.js";
import {
  ensureDefaults,
  getZenState,
  resetZenState,
  saveWorkspaceState,
  storageSet,
  updateSettingsPatch
} from "../shared/storage.js";
import {
  createWorkspace,
  getNextWorkspaceId,
  hydrateWorkspaceTabs,
  removeWorkspace
} from "../shared/workspaces.js";

const MSG = MESSAGE_TYPES;
let broadcastTimer = 0;

// A single writer protects read-modify-write operations across extension surfaces.
let pending = Promise.resolve();
function enqueue(task) {
  const result = pending.then(task);
  pending = result.catch(error => console.warn("[Zentab]", error.message));
  return result;
}

chrome.runtime.onInstalled.addListener(() => enqueue(async () => {
  await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  await ensureDefaults();
  await reconcileTabs();
}));

chrome.runtime.onStartup.addListener(() => enqueue(async () => {
  await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  await reconcileTabs();
  await applyWorkspaceGroups();
}));

chrome.action.onClicked.addListener(() => {
  enqueue(() => forwardToActiveSurface({ type: MSG.toggleSidebar }));
});

chrome.commands.onCommand.addListener((command) => {
  enqueue(() => handleCommand(command)).catch((error) => {
    console.warn("[Zentab] command failed:", command, error);
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  enqueue(() => handleMessage(message || {}, sender))
    .then((response) => sendResponse(response))
    .catch((error) => {
      sendResponse({ ok: false, error: error.message || String(error) });
    });
  return true;
});

// Coalesce bursts (window restores, bulk close) without delaying a workspace switch.
let reconcilePending = false;
function scheduleReconcile() {
  if (reconcilePending) return;
  reconcilePending = true;
  enqueue(async () => {
    reconcilePending = false;
    await reconcileTabs();
    scheduleBroadcast();
  });
}

chrome.tabs.onCreated.addListener(scheduleReconcile);
chrome.tabs.onRemoved.addListener(scheduleReconcile);
chrome.tabs.onAttached.addListener(scheduleReconcile);
chrome.tabs.onReplaced.addListener((added, removed) => enqueue(async () => {
  const state = await getZenState();
  const map = state.tabWorkspaceMap;
  map[added] = map[removed] || state.activeWorkspaceId;
  delete map[removed];
  await saveWorkspaceState(hydrateWorkspaceTabs(state.workspaces, map), state.activeWorkspaceId, map);
  scheduleBroadcast();
}));
chrome.tabs.onUpdated.addListener((_id, change) => {
  if ("pinned" in change) scheduleReconcile();
  else if ("title" in change || "url" in change || "groupId" in change) scheduleBroadcast();
});
chrome.tabs.onActivated.addListener(scheduleBroadcast);
chrome.tabs.onMoved.addListener(scheduleBroadcast);

async function handleCommand(command) {
  switch (command) {
    case "toggle-sidebar":
      await forwardToActiveSurface({ type: MSG.toggleSidebar });
      return;
    case "open-command-palette":
      await forwardToActiveSurface({ type: MSG.openCommandPalette });
      return;
    case "new-zen-tab":
      await createTabInWorkspace(chrome.runtime.getURL(NEWTAB_PATH));
      return;
    case "toggle-focus-mode":
      await forwardToActiveSurface({ type: MSG.toggleImmersive });
      return;
    default:
      console.warn("[Zentab] ignored unknown command:", command);
  }
}

async function handleMessage(message, sender) {
  switch (message.type) {
    case MSG.getBootstrap:
      return ok(await getBootstrap(sender, message.includeRecent));
    case MSG.openCollections: {
      const id = await openCollections(sender, message.captureCurrent, message);
      if (id != null) await activateWorkspaceTab(id);
      return ok({ reused: id != null });
    }
    case MSG.editCollection:
    case MSG.importCollections:
      return ok(await changeLibrary(message, sender));
    case MSG.restoreCollection: {
      const result = await restoreCollection(message, sender);
      if (result.activateId != null) await activateWorkspaceTab(result.activateId);
      if (result.opened) {
        await applyWorkspaceGroups(undefined, sender.tab.windowId, message.workspaceId);
        scheduleBroadcast();
      }
      return ok(result);
    }
    case MSG.moveTab:
      return ok(await moveTab(message.tabId, message.workspaceId, sender));
    case MSG.activateTab:
      await activateWorkspaceTab(Number(message.tabId));
      return ok();
    case MSG.closeTab:
      await closeTab(Number(message.tabId));
      return ok();
    case MSG.closeCurrentTab:
      await closeTab(sender.tab?.id);
      return ok();
    case MSG.newTab:
      return ok({ tab: await createTabInWorkspace(message.url || chrome.runtime.getURL(NEWTAB_PATH), message.workspaceId, sender.tab?.windowId) });
    case MSG.openUrl:
      await openUrl(message.url, sender);
      return ok();
    case MSG.openOptions:
      if (message.shortcuts && sender.tab) {
        const url = chrome.runtime.getURL("src/options/options.html");
        const tabs = await tabsQuery({ windowId: sender.tab.windowId });
        const existing = tabs.find(tab => tab.url?.split("#")[0] === url);
        if (existing) {
          await activateWorkspaceTab(existing.id);
          await chrome.runtime.sendMessage({ type: MSG.openOptions, targetTabId: existing.id, shortcuts: true }).catch(() => {});
        } else {
          await chrome.tabs.create({ windowId: sender.tab.windowId, url: url + "#shortcuts" });
        }
      } else await chromeCall(chrome.runtime, "openOptionsPage");
      return ok();
    case MSG.updateSettings:
      return ok({ settings: await updateSettingsAndNotify(message.settings || {}, message.previousShortcuts) });
    case MSG.resetAll:
      return ok(await resetEverything());
    case MSG.workspaceCreate:
      return ok(await createWorkspaceAndNotify(message.name, message.color));
    case MSG.workspaceRename:
      return ok(await renameWorkspaceAndNotify(message.workspaceId, message.name, message.color));
    case MSG.workspaceDelete:
      return ok(await deleteWorkspaceAndNotify(message.workspaceId));
    case MSG.workspaceSwitch:
      return ok(await switchWorkspace(message.workspaceId, sender.tab?.windowId));
    case MSG.workspaceNext:
      return ok(await switchRelativeWorkspace(1, sender.tab?.windowId));
    case MSG.workspacePrev:
      return ok(await switchRelativeWorkspace(-1, sender.tab?.windowId));
    default:
      return { ok: false, error: "Unknown Zentab message." };
  }
}

function ok(data = {}) {
  return { ok: true, ...data };
}

function chromeCall(api, method, ...args) {
  return new Promise((resolve, reject) => {
    try {
      api[method](...args, (result) => {
        const error = chrome.runtime.lastError;
        if (error) {
          reject(new Error(error.message));
          return;
        }
        resolve(result);
      });
    } catch (error) {
      reject(error);
    }
  });
}

async function tabsQuery(queryInfo) {
  return chromeCall(chrome.tabs, "query", queryInfo);
}

async function getActiveTab(windowId) {
  const query = windowId ? { active: true, windowId } : { active: true, lastFocusedWindow: true };
  const tabs = await tabsQuery(query);
  return tabs[0];
}

async function getTabsForSender(sender) {
  const query = sender?.tab?.windowId ? { windowId: sender.tab.windowId } : { lastFocusedWindow: true };
  const tabs = await tabsQuery(query);
  const owned = tabs.some(tab => tab.groupId >= 0) ? await managedGroupIds() : new Set();
  return tabs
    .slice()
    .sort((a, b) => (a.index || 0) - (b.index || 0))
    .map(tab => ({ ...serializeTab(tab), manualGroup: tab.groupId >= 0 && !owned.has(tab.groupId) }));
}

async function getBootstrap(sender, includeRecent) {
  const state = await getZenState();
  const tabs = await getTabsForSender(sender);
  const validIds = tabs.map((tab) => tab.id);
  const workspaces = hydrateWorkspaceTabs(state.workspaces, state.tabWorkspaceMap, validIds);
  const pages = includeRecent ? tabs.filter(tab => /^https?:/i.test(tab.url)) : [];
  const recentTabs = pages.sort((a, b) => b.lastAccessed - a.lastAccessed).slice(0, 8);

  return {
    settings: state.settings,
    workspaces,
    activeWorkspaceId: state.activeWorkspaceId,
    tabs,
    pageCount: pages.length,
    recentTabs
  };
}

function serializeTab(tab) {
  return {
    id: tab.id,
    windowId: tab.windowId,
    index: tab.index,
    active: Boolean(tab.active),
    pinned: Boolean(tab.pinned),
    incognito: Boolean(tab.incognito),
    pendingUrl: tab.pendingUrl || "",
    title: tab.title || tab.pendingUrl || tab.url || "Untitled",
    url: tab.url || tab.pendingUrl || "",
    groupId: typeof tab.groupId === "number" ? tab.groupId : -1,
    lastAccessed: tab.lastAccessed || 0
  };
}

async function reconcileTabs() {
  const state = await getZenState();
  const tabs = await tabsQuery({});
  const ids = new Set(state.workspaces.map(workspace => workspace.id));
  const map = {};
  for (const tab of tabs) {
    if (tab.id == null || tab.pinned) continue;
    const previous = state.tabWorkspaceMap[tab.id];
    map[tab.id] = ids.has(previous) ? previous : state.activeWorkspaceId;
  }
  if (JSON.stringify(map) === JSON.stringify(state.tabWorkspaceMap)) return;
  await saveWorkspaceState(hydrateWorkspaceTabs(state.workspaces, map), state.activeWorkspaceId, map);
}

async function managedGroupIds() {
  const { managedGroups = {} } = await chrome.storage.session.get("managedGroups");
  return new Set(Object.values(managedGroups));
}

async function moveTab(tabId, workspaceId, sender) {
  if (!sender.tab || !Number.isSafeInteger(tabId) || tabId < 0) throw new Error("Invalid tab.");
  const state = await getZenState();
  const workspace = state.workspaces.find(ws => ws.id === workspaceId);
  if (!workspace) throw new Error("Workspace unavailable.");
  const tab = await chrome.tabs.get(tabId);
  if (tab.windowId !== sender.tab.windowId) throw new Error("This tab moved to another window.");
  if (tab.pinned) throw new Error("Unpin this tab before moving it.");
  if (tab.groupId >= 0 && !(await managedGroupIds()).has(tab.groupId)) {
    throw new Error("Remove this tab from its Chrome group before moving it.");
  }
  const map = { ...state.tabWorkspaceMap, [tabId]: workspace.id };
  const activeId = tab.active ? workspace.id : state.activeWorkspaceId;
  await saveWorkspaceState(hydrateWorkspaceTabs(state.workspaces, map), activeId, map);
  await applyWorkspaceGroups(activeId, tab.windowId, tab.active ? undefined : workspace.id);
  await broadcastAll({ type: MSG.stateChanged });
  return { name: workspace.name };
}

async function activateWorkspaceTab(tabId) {
  const tab = await activateTab(tabId);
  const state = await getZenState();
  const workspaceId = state.tabWorkspaceMap[tabId];
  if (!tab.pinned && workspaceId && workspaceId !== state.activeWorkspaceId) {
    await storageSet({ [STORAGE_KEYS.activeWorkspaceId]: workspaceId });
    await applyWorkspaceGroups(workspaceId, tab.windowId);
    await broadcastAll({ type: MSG.stateChanged });
  }
}

async function activateTab(tabId) {
  if (!Number.isSafeInteger(tabId) || tabId < 0) throw new Error("Invalid tab.");
  const tab = await chromeCall(chrome.tabs, "get", tabId);
  if (tab?.windowId) {
    await chromeCall(chrome.windows, "update", tab.windowId, { focused: true }).catch(() => undefined);
  }
  return chromeCall(chrome.tabs, "update", tabId, { active: true });
}

async function closeTab(tabId) {
  if (!Number.isSafeInteger(tabId) || tabId < 0) throw new Error("Invalid tab.");
  await chromeCall(chrome.tabs, "remove", tabId);
}

async function createTabInWorkspace(url, workspaceId, windowId) {
  const state = await getZenState();
  const targetWorkspaceId = workspaceId || state.activeWorkspaceId;
  if (!state.workspaces.some(ws => ws.id === targetWorkspaceId)) throw new Error("Workspace unavailable.");
  validateNavigation(url);
  const createProperties = { url };
  if (windowId) createProperties.windowId = windowId;
  const tab = await chromeCall(chrome.tabs, "create", createProperties);
  const tabWorkspaceMap = {
    ...state.tabWorkspaceMap,
    [String(tab.id)]: targetWorkspaceId
  };
  const workspaces = hydrateWorkspaceTabs(state.workspaces, tabWorkspaceMap);
  await saveWorkspaceState(workspaces, state.activeWorkspaceId, tabWorkspaceMap);
  scheduleBroadcast();
  return serializeTab(tab);
}

function validateNavigation(url) {
  if (url === chrome.runtime.getURL(NEWTAB_PATH)) return;
  const parsed = new URL(url);
  if (!["http:", "https:", "file:", "chrome:", "edge:", "about:"].includes(parsed.protocol)) {
    throw new Error("Unsupported address.");
  }
}

async function openUrl(url, sender) {
  validateNavigation(url);
  if (sender.tab?.id) {
    await chromeCall(chrome.tabs, "update", sender.tab.id, { url });
    return;
  }
  await createTabInWorkspace(url);
}

async function updateSettingsAndNotify(patch, previousShortcuts) {
  const settings = await updateSettingsPatch(patch, previousShortcuts);
  await broadcastAll({ type: MSG.settingsChanged });
  return settings;
}

async function resetEverything() {
  await resetZenState();
  await reconcileTabs();
  await applyWorkspaceGroups();
  const state = await getZenState();
  await broadcastAll({ type: MSG.stateChanged });
  return state;
}

async function createWorkspaceAndNotify(name, color) {
  const state = await getZenState();
  const workspace = createWorkspace(name || "New Workspace", color || "cyan");
  const workspaces = [...state.workspaces, workspace];
  const saved = await saveWorkspaceState(workspaces, state.activeWorkspaceId, state.tabWorkspaceMap);
  await applyWorkspaceGroups(saved.activeWorkspaceId);
  await broadcastAll({ type: MSG.stateChanged });
  return saved;
}

async function renameWorkspaceAndNotify(workspaceId, name, color) {
  const state = await getZenState();
  if (!state.workspaces.some(ws => ws.id === workspaceId)) throw new Error("Workspace unavailable.");
  const workspaces = state.workspaces.map((workspace) => (
    workspace.id === workspaceId
      ? {
          ...workspace,
          name: String(name || workspace.name).slice(0, 32),
          color: color || workspace.color
        }
      : workspace
  ));
  const saved = await saveWorkspaceState(workspaces, state.activeWorkspaceId, state.tabWorkspaceMap);
  await applyWorkspaceGroups(saved.activeWorkspaceId);
  await broadcastAll({ type: MSG.stateChanged });
  return saved;
}

async function deleteWorkspaceAndNotify(workspaceId) {
  const state = await getZenState();
  if (state.workspaces.length <= 1) throw new Error("Keep at least one workspace.");
  if (!state.workspaces.some(ws => ws.id === workspaceId)) throw new Error("Workspace unavailable.");
  const { workspaces, activeWorkspaceId } = removeWorkspace(state.workspaces, workspaceId, state.activeWorkspaceId);
  const fallbackId = activeWorkspaceId || workspaces[0]?.id;
  const tabWorkspaceMap = { ...state.tabWorkspaceMap };

  for (const [tabId, assignedWorkspaceId] of Object.entries(tabWorkspaceMap)) {
    if (assignedWorkspaceId === workspaceId) {
      tabWorkspaceMap[tabId] = fallbackId;
    }
  }

  const hydrated = hydrateWorkspaceTabs(workspaces, tabWorkspaceMap);
  const saved = await saveWorkspaceState(hydrated, fallbackId, tabWorkspaceMap);
  await applyWorkspaceGroups(saved.activeWorkspaceId);
  await broadcastAll({ type: MSG.stateChanged });
  return saved;
}

async function switchRelativeWorkspace(direction, windowId) {
  const state = await getZenState();
  const workspaceId = getNextWorkspaceId(state.workspaces, state.activeWorkspaceId, direction);
  return switchWorkspace(workspaceId, windowId);
}

async function switchWorkspace(workspaceId, windowId) {
  const state = await getZenState();
  const target = state.workspaces.find(ws => ws.id === workspaceId);
  if (!target) throw new Error("Workspace unavailable.");

  const targetTabs = await tabsForWorkspace(target.id, windowId);

  if (targetTabs.length > 0) {
    const recent = targetTabs.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    await activateTab(recent.find(tab => tab.active)?.id ?? recent[0].id);
  } else {
    await createTabInWorkspace(chrome.runtime.getURL(NEWTAB_PATH), target.id, windowId);
  }

  await storageSet({ [STORAGE_KEYS.activeWorkspaceId]: target.id });
  await applyWorkspaceGroups(target.id, windowId);
  const nextState = await getZenState();
  await broadcastAll({ type: MSG.stateChanged });
  scheduleBroadcast();
  return nextState;
}

async function tabsForWorkspace(workspaceId, windowId) {
  const state = await getZenState();
  const query = windowId ? { windowId } : { lastFocusedWindow: true };
  const tabs = await tabsQuery(query);
  return tabs.filter((tab) => state.tabWorkspaceMap[String(tab.id)] === workspaceId && !tab.pinned);
}

async function applyWorkspaceGroups(activeWorkspaceIdOverride, windowId, onlyWorkspaceId) {
  const state = await getZenState();
  const activeWorkspaceId = activeWorkspaceIdOverride || state.activeWorkspaceId;
  const query = windowId ? { windowId } : {};
  const tabs = await tabsQuery(query);
  // Group IDs only identify a group during this browser session.
  const { managedGroups = {} } = await chrome.storage.session.get("managedGroups");
  const live = new Map((await chrome.tabGroups.query({})).map(group => [group.id, group]));
  for (const key of Object.keys(managedGroups)) {
    const group = live.get(managedGroups[key]);
    if (!group || !key.startsWith(group.windowId + "/")) delete managedGroups[key];
  }
  const owned = new Set(Object.values(managedGroups));
  const workspaces = new Map(state.workspaces.map(ws => [ws.id, ws]));
  const plans = new Map();

  // Each tab contributes to one group in its own window. Leave pinned tabs
  // and user-created groups untouched, including after session restoration.
  for (const tab of tabs) {
    if (tab.id == null || tab.pinned || (tab.groupId >= 0 && !owned.has(tab.groupId))) continue;
    const workspace = workspaces.get(state.tabWorkspaceMap[tab.id]);
    if (!workspace || (onlyWorkspaceId && workspace.id !== onlyWorkspaceId)) continue;
    const key = tab.windowId + "/" + workspace.id;
    if (!plans.has(key)) plans.set(key, {
      workspace, windowId: tab.windowId, missing: [], collapsed: workspace.id !== activeWorkspaceId
    });
    const plan = plans.get(key);
    if (tab.active) plan.collapsed = false;
    if (tab.groupId !== managedGroups[key]) plan.missing.push(tab.id);
  }

  for (const [key, { workspace, windowId, missing, collapsed }] of plans) {
    try {
      let groupId = managedGroups[key];
      if (missing.length) {
        const options = groupId == null ? { createProperties: { windowId } } : { groupId };
        groupId = await chrome.tabs.group({ ...options, tabIds: missing });
        managedGroups[key] = groupId;
      }
      const before = live.get(groupId);
      if (!missing.length && before?.title === workspace.name && before.color === workspace.color &&
          before.collapsed === collapsed) continue;
      await chrome.tabGroups.update(groupId, { title: workspace.name, color: workspace.color, collapsed });
    } catch (error) {
      console.warn("[Zentab] grouping skipped:", error.message);
    }
  }
  await chrome.storage.session.set({ managedGroups });
}

async function forwardToActiveSurface(message) {
  const tab = await getActiveTab();
  if (tab?.url?.startsWith(chrome.runtime.getURL("")) || tab?.url === "chrome://newtab/") {
    chrome.runtime.sendMessage({ ...message, targetTabId: tab.id }, () => void chrome.runtime.lastError);
    return;
  }
  if (!tab?.id || !/^https?:\/\//i.test(tab.url || "")) return;

  try {
    await chromeCall(chrome.tabs, "sendMessage", tab.id, message);
  } catch {
    // Pages that cannot run content scripts simply ignore overlay commands.
  }
}

function scheduleBroadcast() {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = 0;
    broadcastAll({ type: MSG.tabsChanged }).catch((error) => {
      console.warn("[Zentab] broadcast failed:", error);
    });
  }, 120);
}

async function broadcastAll(message) {
  const signal = { type: message.type };
  chrome.runtime.sendMessage(signal, () => void chrome.runtime.lastError);
  const tabs = await tabsQuery({ active: true });
  await Promise.all(tabs.map(async (tab) => {
    if (!tab.id || !/^https?:\/\//i.test(tab.url || "")) return;
    try {
      await chromeCall(chrome.tabs, "sendMessage", tab.id, signal);
    } catch {
      // Some tabs may not have the content script yet.
    }
  }));
}
