import { MESSAGE_TYPES, NEWTAB_COLLECTION_SLOTS, STORAGE_KEYS } from "../shared/constants.js";
import { displayUrl, sendRuntimeMessage, toNavigationUrl } from "../shared/tabs.js";
import { applyTheme, createToast, formatDateTime, qs } from "../shared/ui.js";

const MSG = MESSAGE_TYPES;
const { t } = ZenLocale;
const applyLanguage = ZenLocale.bind(document);
const collectionsPath = "../collections/collections.html";
const privateWindow = chrome.extension.inIncognitoContext;
const state = {
  settings: null,
  workspaces: [],
  activeWorkspaceId: "",
  tabs: [],
  recentTabs: [],
  collections: [],
  commands: []
};

const elements = {};
let toast;
let palette;
let revision = 0;
const actions = createZenTabActions({ state, request, notify: message => toast(message), refresh });

async function request(message) {
  const response = await sendRuntimeMessage(message);
  if (!response.ok) toast(response.error || "Action failed.");
  return response;
}

document.addEventListener("DOMContentLoaded", init);

async function init() {
  applyLanguage("auto");
  bindElements();
  toast = createToast(document.body);
  palette = createZenPalette({ elements, prefix: "", commands: () => state.commands, onError: toast });
  bindEvents();
  updateClock();
  qs("#searchInput").focus();
  await Promise.all([refresh(), loadCollections()]);
}

function bindElements() {
  for (const id of [
    "workspaceList",
    "createWorkspaceButton",
    "timeLine",
    "dateLine",
    "searchForm",
    "searchInput",
    "settingsButton",
    "paletteButton",
    "editShortcutsButton",
    "shortcutGrid",
    "savedBlock",
    "collectionList",
    "collectionHint",
    "recentList",
    "tabCountLabel",
    "palette",
    "paletteInput",
    "paletteList"
  ]) {
    elements[id] = qs(`#${id}`);
  }
}

function bindEvents() {
  elements.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    openInput(elements.searchInput.value);
  });

  elements.settingsButton.addEventListener("click", openOptions);
  elements.editShortcutsButton.addEventListener("click", openOptions);
  elements.paletteButton.addEventListener("click", palette.open);
  elements.createWorkspaceButton.addEventListener("click", createWorkspaceFromPrompt);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      updateClock();
      refresh();
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[STORAGE_KEYS.collectionIndex]) loadCollections();
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || document.hidden) return;
    if (message.type === MSG.openCommandPalette) {
      chrome.tabs.getCurrent().then(tab => {
        if (tab?.id === message.targetTabId) palette.open();
      });
    }
    if ([MSG.tabsChanged, MSG.stateChanged, MSG.settingsChanged].includes(message.type)) {
      refresh();
    }
  });
}

async function loadCollections() {
  if (privateWindow) return;
  try {
    const values = await chrome.storage.local.get(STORAGE_KEYS.collectionIndex);
    state.collections = values[STORAGE_KEYS.collectionIndex] || [];
    renderCollections();
    buildCommands();
    palette.render();
  } catch (error) {
    toast(error.message);
  }
}

function renderCollections() {
  if (privateWindow) return;
  elements.savedBlock.hidden = false;
  elements.collectionHint.hidden = state.collections.length > 0;
  elements.collectionList.replaceChildren();
  for (const entry of state.collections.slice(0, NEWTAB_COLLECTION_SLOTS)) {
    const link = document.createElement("a");
    link.className = "collection-link";
    link.href = collectionsPath + "#" + entry.id;
    link.classList.toggle("is-pinned", entry.pinned);
    link.title = entry.pinned ? t("Pinned") + " · " + entry.name : entry.name;
    const name = document.createElement("strong");
    name.textContent = entry.name;
    const count = document.createElement("span");
    count.textContent = t(entry.count === 1 ? "1 page" : "{count} pages", entry);
    link.append(name, count);
    elements.collectionList.append(link);
  }
}

async function refresh() {
  if (actions.deferRefresh()) return;
  const current = ++revision;
  const response = await sendRuntimeMessage({ type: MSG.getBootstrap });
  if (current !== revision || actions.deferRefresh()) return;
  if (!response.ok) {
    toast(response.error || "Unable to load Zentab state.");
    return;
  }

  const shortcutsChanged = JSON.stringify(state.settings?.shortcuts) !== JSON.stringify(response.settings.shortcuts);
  const languageChanged = applyLanguage(response.settings.language);
  const workspacesChanged = languageChanged || state.activeWorkspaceId !== response.activeWorkspaceId ||
    JSON.stringify(state.workspaces) !== JSON.stringify(response.workspaces);
  state.settings = response.settings;
  state.workspaces = response.workspaces || [];
  state.activeWorkspaceId = response.activeWorkspaceId;
  state.tabs = response.tabs || [];
  state.recentTabs = response.recentTabs || [];

  applyTheme(state.settings);
  if (languageChanged) {
    updateClock();
    renderCollections();
  }
  if (workspacesChanged) renderWorkspaces();
  if (shortcutsChanged) renderShortcuts();
  renderRecentTabs();
  buildCommands();
  palette.render();
}

let clockTimer;
function updateClock() {
  clearTimeout(clockTimer);
  if (document.hidden) return;
  clockTimer = setTimeout(updateClock, 60000 - Date.now() % 60000);
  const parts = formatDateTime(new Date());
  elements.timeLine.textContent = parts.time;
  elements.dateLine.textContent = parts.date;
}

function renderWorkspaces() {
  const active = state.workspaces.find(ws => ws.id === state.activeWorkspaceId);
  qs("#workspaceSummary").textContent = active ? t("{name} · {count} in workspace", { name: active.name, count: active.tabIds.length }) : "";
  elements.workspaceList.replaceChildren();

  for (const workspace of state.workspaces) {
    const button = document.createElement("button");
    button.className = "workspace-dot";
    button.type = "button";
    button.title = workspace.name;
    button.setAttribute("aria-label", workspace.name);
    button.setAttribute("aria-pressed", workspace.id === state.activeWorkspaceId);
    button.textContent = Array.from(workspace.name)[0].toUpperCase();
    button.classList.toggle("is-active", workspace.id === state.activeWorkspaceId);
    actions.bindTarget(button, workspace);
    button.addEventListener("click", () => request({ type: MSG.workspaceSwitch, workspaceId: workspace.id }));
    elements.workspaceList.append(button);
  }
}

function renderShortcuts() {
  elements.shortcutGrid.replaceChildren();
  const shortcuts = state.settings?.shortcuts || [];

  for (const shortcut of shortcuts) {
    const button = document.createElement("button");
    button.className = "shortcut";
    button.type = "button";
    button.addEventListener("click", () => openInput(shortcut.url));

    const title = document.createElement("strong");
    title.textContent = shortcut.title;
    const url = document.createElement("span");
    url.textContent = displayUrl(shortcut.url);
    button.append(title, url);
    elements.shortcutGrid.append(button);
  }
}

function renderRecentTabs() {
  const tabs = state.recentTabs;
  elements.recentList.replaceChildren();
  elements.tabCountLabel.textContent = t("{count} open", { count: state.tabs.length });

  for (const tab of tabs.slice(0, 8)) {
    const button = document.createElement("button");
    button.className = "recent-item";
    button.type = "button";
    button.addEventListener("click", async () => {
      if (tab.id) await request({ type: MSG.activateTab, tabId: tab.id });
    });

    const img = zenTabIcon(tab);
    const copy = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = tab.title || "Untitled";
    const url = document.createElement("span");
    url.textContent = displayUrl(tab.url || "");
    copy.append(title, url);

    button.append(img, copy);
    const row = document.createElement("div");
    row.className = "recent-row";
    const move = actions.bindSource(button, tab);
    row.append(button);
    if (move) row.append(move);
    elements.recentList.append(row);
  }

  if (!tabs.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = t("No recent tabs yet.");
    elements.recentList.append(empty);
  }
}

function buildCommands() {
  const collectionCommands = privateWindow ? [] : [
    {
      title: t("Save tabs…"),
      subtitle: t("Choose pages from this window"),
      keywords: "collection save 保存 标签集",
      run: () => location.assign(collectionsPath + "#save")
    },
    {
      title: t("Open collections"),
      subtitle: t("Browse saved pages"),
      keywords: "collection library 标签集",
      run: () => location.assign(collectionsPath)
    },
    ...state.collections.map(entry => ({
      title: entry.name,
      subtitle: t("Collections") + " · " + t(entry.count === 1 ? "1 page" : "{count} pages", entry),
      keywords: "collection 标签集",
      run: () => location.assign(collectionsPath + "#" + entry.id)
    }))
  ];
  state.commands = [
    {
      id: "new-tab",
      title: t("New tab"),
      subtitle: t("Open a new Zentab page"),
      keywords: "tab create",
      run: () => request({ type: MSG.newTab })
    },
    {
      id: "close-tab",
      title: t("Close current tab"),
      subtitle: t("Close this Zentab tab"),
      keywords: "tab close",
      run: () => request({ type: MSG.closeCurrentTab })
    },
    {
      id: "copy-url",
      title: t("Copy current URL"),
      subtitle: t("Copy the active tab address"),
      keywords: "clipboard url",
      run: copyCurrentUrl
    },
    {
      id: "settings",
      title: t("Open settings"),
      subtitle: t("Theme, shortcuts, workspaces"),
      keywords: "options preferences",
      run: openOptions
    },
    ...collectionCommands,
    ...actions.commands(),
    ...zenTabCommands(state.tabs, tabId => request({ type: MSG.activateTab, tabId }))
  ];
}

async function openInput(value) {
  if (!value.trim()) return;
  const url = toNavigationUrl(value, state.settings?.searchEngine);
  await request({ type: MSG.openUrl, url });
}

async function openOptions() {
  await request({ type: MSG.openOptions });
}

async function createWorkspaceFromPrompt() {
  const name = window.prompt(t("Workspace name"), t("New Workspace"))?.trim();
  if (!name) return;
  await request({ type: MSG.workspaceCreate, name });
  await refresh();
}

async function copyCurrentUrl() {
  const response = await request({ type: MSG.getCurrentTab });
  const url = response.tab?.url || location.href;
  await navigator.clipboard.writeText(url);
  toast("URL copied.");
}
