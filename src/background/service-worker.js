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
  removeWorkspace,
  workspaceById
} from "../shared/workspaces.js";

const MSG = MESSAGE_TYPES;
let broadcastTimer = 0;

chrome.runtime.onInstalled.addListener(() => {
  ensureDefaults()
    .then(() => reconcileTabs())
    .catch((error) => console.warn("[Zentab] install init failed:", error));
});

chrome.runtime.onStartup.addListener(() => {
  ensureDefaults()
    .then(() => reconcileTabs())
    .then(() => applyWorkspaceGroups())
    .catch((error) => console.warn("[Zentab] startup init failed:", error));
});

chrome.action.onClicked.addListener(() => {
  forwardToActiveSurface({ type: MSG.toggleSidebar });
});

chrome.commands.onCommand.addListener((command) => {
  handleCommand(command).catch((error) => {
    console.warn("[Zentab] command failed:", command, error);
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message || {}, sender)
    .then((response) => sendResponse(response))
    .catch((error) => {
      console.warn("[Zentab] message failed:", message, error);
      sendResponse({ ok: false, error: error.message || String(error) });
    });
  return true;
});

chrome.tabs.onCreated.addListener((tab) => {
  assignTabToActiveWorkspace(tab.id)
    .then(() => scheduleBroadcast())
    .catch((error) => console.warn("[Zentab] tab create handling failed:", error));
});

chrome.tabs.onRemoved.addListener((tabId) => {
  removeTabReferences(tabId)
    .then(() => scheduleBroadcast())
    .catch((error) => console.warn("[Zentab] tab remove handling failed:", error));
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
  if (changeInfo.title || changeInfo.url || changeInfo.favIconUrl || changeInfo.status) {
    scheduleBroadcast();
  }
});

chrome.tabs.onActivated.addListener(() => {
  scheduleBroadcast();
});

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
      return ok(await getBootstrap(sender));
    case MSG.getTabs:
      return ok({ tabs: await getTabsForSender(sender) });
    case MSG.activateTab:
      await activateTab(Number(message.tabId));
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
      await chromeCall(chrome.runtime, "openOptionsPage");
      return ok();
    case MSG.getCurrentTab:
      return ok({ tab: await getActiveTab(sender.tab?.windowId) });
    case MSG.updateSettings:
      return ok({ settings: await updateSettingsAndNotify(message.settings || {}) });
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
  return tabs
    .slice()
    .sort((a, b) => (a.index || 0) - (b.index || 0))
    .map(serializeTab);
}

async function getBootstrap(sender) {
  await reconcileTabs(sender?.tab?.windowId);
  const state = await getZenState();
  const tabs = await getTabsForSender(sender);
  const validIds = tabs.map((tab) => tab.id);
  const workspaces = hydrateWorkspaceTabs(state.workspaces, state.tabWorkspaceMap, validIds);
  const recentTabs = tabs
    .filter((tab) => tab.url && !tab.url.startsWith("chrome://"))
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))
    .slice(0, 8);

  return {
    settings: state.settings,
    workspaces,
    activeWorkspaceId: state.activeWorkspaceId,
    tabWorkspaceMap: state.tabWorkspaceMap,
    tabs,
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
    title: tab.title || tab.pendingUrl || tab.url || "Untitled",
    url: tab.url || tab.pendingUrl || "",
    favIconUrl: tab.favIconUrl || "",
    groupId: typeof tab.groupId === "number" ? tab.groupId : -1,
    lastAccessed: tab.lastAccessed || 0
  };
}

async function reconcileTabs(windowId) {
  const state = await ensureDefaults();
  const tabs = await tabsQuery({});
  const validTabIds = new Set(tabs.map((tab) => String(tab.id)));
  const tabWorkspaceMap = { ...state.tabWorkspaceMap };

  for (const tabId of Object.keys(tabWorkspaceMap)) {
    if (!validTabIds.has(String(tabId))) {
      delete tabWorkspaceMap[tabId];
    }
  }

  for (const tab of tabs) {
    if (!tab.id || tab.pinned) continue;
    if (!tabWorkspaceMap[String(tab.id)]) {
      tabWorkspaceMap[String(tab.id)] = state.activeWorkspaceId;
    }
  }

  const workspaces = hydrateWorkspaceTabs(state.workspaces, tabWorkspaceMap);
  await saveWorkspaceState(workspaces, state.activeWorkspaceId, tabWorkspaceMap);
}

async function assignTabToActiveWorkspace(tabId) {
  if (!tabId) return;
  const state = await getZenState();
  const tabWorkspaceMap = {
    ...state.tabWorkspaceMap,
    [String(tabId)]: state.activeWorkspaceId
  };
  const workspaces = hydrateWorkspaceTabs(state.workspaces, tabWorkspaceMap);
  await saveWorkspaceState(workspaces, state.activeWorkspaceId, tabWorkspaceMap);
}

async function removeTabReferences(tabId) {
  const state = await getZenState();
  const tabWorkspaceMap = { ...state.tabWorkspaceMap };
  delete tabWorkspaceMap[String(tabId)];
  const workspaces = hydrateWorkspaceTabs(state.workspaces, tabWorkspaceMap);
  await saveWorkspaceState(workspaces, state.activeWorkspaceId, tabWorkspaceMap);
}

async function activateTab(tabId) {
  if (!Number.isFinite(tabId)) return;
  const tab = await chromeCall(chrome.tabs, "get", tabId);
  if (tab?.windowId) {
    await chromeCall(chrome.windows, "update", tab.windowId, { focused: true }).catch(() => undefined);
  }
  await chromeCall(chrome.tabs, "update", tabId, { active: true });
}

async function closeTab(tabId) {
  if (!Number.isFinite(tabId)) return;
  await chromeCall(chrome.tabs, "remove", tabId);
}

async function createTabInWorkspace(url, workspaceId, windowId) {
  const state = await getZenState();
  const targetWorkspaceId = workspaceId || state.activeWorkspaceId;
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

async function openUrl(url, sender) {
  if (!url) return;
  if (sender.tab?.id) {
    await chromeCall(chrome.tabs, "update", sender.tab.id, { url });
    return;
  }
  await createTabInWorkspace(url);
}

async function updateSettingsAndNotify(patch) {
  const settings = await updateSettingsPatch(patch);
  await broadcastAll({ type: MSG.settingsChanged, settings });
  return settings;
}

async function resetEverything() {
  await resetZenState();
  await reconcileTabs();
  await applyWorkspaceGroups();
  const state = await getZenState();
  await broadcastAll({ type: MSG.stateChanged, ...state });
  return state;
}

async function createWorkspaceAndNotify(name, color) {
  const state = await getZenState();
  const workspace = createWorkspace(name || "New Workspace", color || "cyan");
  const workspaces = [...state.workspaces, workspace];
  const saved = await saveWorkspaceState(workspaces, state.activeWorkspaceId, state.tabWorkspaceMap);
  await applyWorkspaceGroups(saved.activeWorkspaceId);
  await broadcastAll({ type: MSG.stateChanged, ...saved });
  return saved;
}

async function renameWorkspaceAndNotify(workspaceId, name, color) {
  const state = await getZenState();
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
  await broadcastAll({ type: MSG.stateChanged, ...saved });
  return saved;
}

async function deleteWorkspaceAndNotify(workspaceId) {
  const state = await getZenState();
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
  await broadcastAll({ type: MSG.stateChanged, ...saved });
  return saved;
}

async function switchRelativeWorkspace(direction, windowId) {
  const state = await getZenState();
  const workspaceId = getNextWorkspaceId(state.workspaces, state.activeWorkspaceId, direction);
  return switchWorkspace(workspaceId, windowId);
}

async function switchWorkspace(workspaceId, windowId) {
  const state = await getZenState();
  const target = workspaceById(state.workspaces, workspaceId);
  if (!target?.id) return state;

  await storageSet({ [STORAGE_KEYS.activeWorkspaceId]: target.id });
  const targetTabs = await tabsForWorkspace(target.id, windowId);

  if (targetTabs.length > 0) {
    await activateTab(targetTabs[0].id).catch(() => undefined);
  } else {
    await createTabInWorkspace(chrome.runtime.getURL(NEWTAB_PATH), target.id, windowId);
  }

  await applyWorkspaceGroups(target.id, windowId);
  const nextState = await getZenState();
  await broadcastAll({ type: MSG.stateChanged, ...nextState });
  scheduleBroadcast();
  return nextState;
}

async function tabsForWorkspace(workspaceId, windowId) {
  const state = await getZenState();
  const query = windowId ? { windowId } : { lastFocusedWindow: true };
  const tabs = await tabsQuery(query);
  return tabs.filter((tab) => state.tabWorkspaceMap[String(tab.id)] === workspaceId && !tab.pinned);
}

async function applyWorkspaceGroups(activeWorkspaceIdOverride, windowId) {
  const state = await getZenState();
  const activeWorkspaceId = activeWorkspaceIdOverride || state.activeWorkspaceId;
  const query = windowId ? { windowId } : {};
  const tabs = await tabsQuery(query);
  const tabsByWindow = new Map();

  for (const tab of tabs) {
    if (!tab.id || tab.pinned || tab.url?.startsWith("chrome://")) continue;
    const workspaceId = state.tabWorkspaceMap[String(tab.id)];
    if (!workspaceId) continue;
    if (!tabsByWindow.has(tab.windowId)) tabsByWindow.set(tab.windowId, []);
    tabsByWindow.get(tab.windowId).push(tab);
  }

  for (const windowTabs of tabsByWindow.values()) {
    for (const workspace of state.workspaces) {
      const tabIds = windowTabs
        .filter((tab) => state.tabWorkspaceMap[String(tab.id)] === workspace.id)
        .map((tab) => tab.id);

      if (!tabIds.length) continue;

      try {
        const groupId = await chromeCall(chrome.tabs, "group", { tabIds });
        await chromeCall(chrome.tabGroups, "update", groupId, {
          title: workspace.name,
          color: workspace.color || "grey",
          collapsed: workspace.id !== activeWorkspaceId
        });
      } catch (error) {
        console.warn("[Zentab] grouping skipped:", error.message);
      }
    }
  }
}

async function forwardToActiveSurface(message) {
  const tab = await getActiveTab();
  chrome.runtime.sendMessage(message, () => void chrome.runtime.lastError);

  if (!tab?.id || !/^https?:\/\//i.test(tab.url || "")) return;

  try {
    await chromeCall(chrome.tabs, "sendMessage", tab.id, message);
  } catch {
    // Pages that cannot run content scripts simply ignore overlay commands.
  }
}

function scheduleBroadcast() {
  clearTimeout(broadcastTimer);
  broadcastTimer = setTimeout(() => {
    broadcastAll({ type: MSG.tabsChanged }).catch((error) => {
      console.warn("[Zentab] broadcast failed:", error);
    });
  }, 120);
}

async function broadcastAll(message) {
  chrome.runtime.sendMessage(message, () => void chrome.runtime.lastError);
  const tabs = await tabsQuery({});
  await Promise.all(tabs.map(async (tab) => {
    if (!tab.id || !/^https?:\/\//i.test(tab.url || "")) return;
    try {
      await chromeCall(chrome.tabs, "sendMessage", tab.id, message);
    } catch {
      // Some tabs may not have the content script yet.
    }
  }));
}
