import { COLLECTIONS_PATH, MESSAGE_TYPES, STORAGE_KEYS } from "../shared/constants.js";
import {
  collectionIndex,
  editCollection,
  getCollection,
  importCollections,
  planRestore,
  restoreLinks,
  selectedLinks,
  validateLibrary
} from "../shared/collections.js";
import { getZenState, saveWorkspaceState, storageGet, storageSet } from "../shared/storage.js";
import { hydrateWorkspaceTabs } from "../shared/workspaces.js";

export async function openCollections(sender, captureCurrent, { route = "", reuseOnly = false } = {}) {
  if (!sender.tab || sender.tab.incognito) throw new Error("Collections require a regular window.");
  const windowId = sender.tab.windowId;
  const url = new URL(chrome.runtime.getURL(COLLECTIONS_PATH));
  // Capture always has its own draft and source tab. Browse may reuse an
  // existing view, without replacing an open editor or another window.
  if (!captureCurrent && route !== "save") {
    const tabs = await chrome.tabs.query({ windowId });
    for (const tab of tabs) {
      if (tab.incognito || (tab.pendingUrl || tab.url)?.split("#")[0] !== url.href) continue;
      if (route) {
        const ready = await chrome.runtime.sendMessage({
          type: MESSAGE_TYPES.showCollection, targetTabId: tab.id, route
        }).catch(() => false);
        if (!ready) continue;
      }
      return tab.id;
    }
  }
  if (reuseOnly) return;
  if (captureCurrent) url.hash = "tab=" + sender.tab.id;
  await chrome.tabs.create({ windowId, url: url.href });
}

// Only the extension's dedicated library page can write or restore saved URLs.
// Content scripts can open the library but never receive its contents.
async function readLibrary(sender) {
  if (!sender.tab || sender.tab.incognito ||
      sender.url?.split("#")[0] !== chrome.runtime.getURL(COLLECTIONS_PATH)) {
    throw new Error("Open Collections in a regular window.");
  }
  const data = await storageGet(STORAGE_KEYS.collections);
  return validateLibrary(data[STORAGE_KEYS.collections] ?? []);
}

export async function changeLibrary(message, sender) {
  const entries = await readLibrary(sender);
  let next;
  let added = 0;
  if (message.type === MESSAGE_TYPES.importCollections) {
    const result = importCollections(entries, message.text);
    next = result.entries;
    added = result.added.length;
    if (!added) return { added };
  } else {
    const { action } = message;
    let links;
    if (["create", "append"].includes(action.kind)) {
      const tabs = await chrome.tabs.query({ windowId: sender.tab.windowId });
      links = selectedLinks(action.selection, tabs);
    }
    next = editCollection(entries, action, links);
  }
  await storageSet({
    [STORAGE_KEYS.collections]: next,
    [STORAGE_KEYS.collectionIndex]: collectionIndex(next)
  });
  return { firstId: next[0]?.id, added };
}

export async function restoreCollection(message, sender) {
  const entry = getCollection(await readLibrary(sender), message);
  const { workspaceId, url } = message;
  const state = await getZenState();
  if (!state.workspaces.some(item => item.id === workspaceId)) throw new Error("Workspace unavailable.");
  const windowId = sender.tab.windowId;
  const links = restoreLinks(entry, message);
  const tabs = await chrome.tabs.query({ windowId });
  const { next, existing, remaining } = planRestore(links, tabs);
  const created = [];
  // Keep creation ordered and bounded. Navigation continues independently in
  // Chrome, so a slow or offline site never blocks this queue.
  for (const page of next) {
    try {
      const tab = await chrome.tabs.create({ active: false, url: page, windowId });
      created.push({ id: tab.id, url: page });
    } catch {
      // Keep successful tabs, report failures, and allow another attempt.
    }
  }
  if (created.length) {
    const map = { ...state.tabWorkspaceMap };
    for (const { id } of created) map[id] = workspaceId;
    try {
      await saveWorkspaceState(hydrateWorkspaceTabs(state.workspaces, map), state.activeWorkspaceId, map);
    } catch {
      throw new Error("Tabs opened, but their workspace could not be saved.");
    }
  }
  return {
    opened: created.length,
    created,
    failed: next.length - created.length,
    skipped: existing.length,
    remaining,
    activateId: url === undefined ? null : existing[0] ?? created[0]?.id
  };
}
